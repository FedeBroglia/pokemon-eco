// Bounded replay of the same opportunities the visible map uses.
// No location history, timers, save writes or encounters in this module.
(function (P) {
  'use strict';
  function interval(config,empty,lure,flash,random=Math.random) {
    const min=Math.max(4000,Math.round((config.spawnMinSec || 18)*1000));
    const max=Math.max(min+2000,Math.round((config.spawnMaxSec || 34)*1000));
    return empty ? 4500+Math.floor(random()*2500)
      : Math.round((min+random()*(max-min))*(lure ? .58:flash ? .72:1));
  }
  function eligible(empty,lure,flash,park,random=Math.random) {
    return empty || lure || flash || random() < (park ? .85:.65);
  }
  function nextRipple(sea,random=Math.random) {
    return sea ? 12000+random()*6000 : 12000+random()*8000;
  }
  function rippleRoll(sea,random=Math.random) {
    return random() < (sea ? .80:.78);
  }
  // Map tiles sometimes label a swimming pool simply as water. Check the
  // area of each separate polygon in local metres. Never combine neighbours.
  function fishableWater(feature,rings){
    const props=feature.properties||{};
    const tags=[props.class,props.subclass,props.leisure,props.water,props.type];
    if(tags.some(t=>/^(swimming[ _-]?pool|pool|paddling_pool|fountain|hot_tub)$/i.test(t)))return false;
    if(tags.some(t=>['ocean','sea','river','canal','stream'].includes(t)))return true;
    const g=feature.geometry;
    if(!rings){
      if(g.type==='MultiPolygon')return g.coordinates.some(p=>fishableWater(feature,p));
      if(g.type!=='Polygon')return ['LineString','MultiLineString'].includes(g.type);
      rings=g.coordinates;
    }
    if(!rings[0]?.length)return false;
    const [x,y]=rings[0][0],scale=111320*111320*Math.cos(y*Math.PI/180)/2;
    let area=0;
    for(const [i,ring] of rings.entries()){
      let twice=0;
      for(let a=0,b=ring.length-1;a<ring.length;b=a++){
        twice+=(ring[b][0]-x)*(ring[a][1]-y)-(ring[a][0]-x)*(ring[b][1]-y);
      }
      area+=(i?-1:1)*Math.abs(twice)*scale;
    }
    return area>=400;
  }
  // Sample spans of actual water in metres. A location near a pond can
  // still be classified as city or park. Scan clipped rows including holes.
  function fishingCandidates(features,lat,lon,radius=90,random=Math.random){
    const sx=111320*Math.max(.01,Math.cos(lat*Math.PI/180)),sy=111320;
    const points=[];
    function add(x,y,water){
      const d=Math.hypot(x,y);
      if(d>=8 && d<=radius)points.push({lat:lat+y/sy,lon:lon+x/sx,water});
    }
    for(const f of features){
      if(points.length>=160)break;
      const {type,coordinates}=f.geometry;
      const water=['ocean','sea'].includes(f.properties?.class)?'saltwater':'freshwater';
      if(type==='LineString'||type==='MultiLineString'){
        if(!fishableWater(f))continue;
        for(const line of type==='LineString'?[coordinates]:coordinates){
          for(let i=1;i<line.length && points.length<160;i++){
            const [a,b]=line[i-1],x=(a-lon)*sx,y=(b-lat)*sy;
            const dx=(line[i][0]-a)*sx,dy=(line[i][1]-b)*sy;
            const length=Math.hypot(dx,dy);
            if(!length)continue;
            const t=-(x*dx+y*dy)/length;
            for(const offset of [0,-24,24,-52,52]){
              const u=Math.min(1,Math.max(0,(t+offset)/length));
              add(x+u*dx,y+u*dy,water);
            }
          }
        }
        continue;
      }
      if(type!=='Polygon'&&type!=='MultiPolygon')continue;
      for(const rings of type==='Polygon'?[coordinates]:coordinates){
        if(!rings[0]?.length || points.length>=160 || !fishableWater(f,rings))continue;
        let low=radius,high=-radius;
        for(const [,v] of rings[0]){
          const y=(v-lat)*sy;
          low=Math.min(low,y);high=Math.max(high,y);
        }
        low=Math.max(-radius,low);high=Math.min(radius,high);
        if(high-low<4)continue;
        const rows=Math.min(17,Math.max(3,Math.ceil((high-low)/9)));
        for(let row=0;row<rows && points.length<160;row++){
          const y=low+(high-low)*(row+.5)/rows;
          const cuts=[],reach=Math.sqrt(radius*radius-y*y);
          for(const ring of rings){
            for(let i=0,j=ring.length-1;i<ring.length;j=i++){
              const [a,b]=ring[j],[c,d]=ring[i],v=(b-lat)*sy,w=(d-lat)*sy;
              if((v>y)!==(w>y))cuts.push(((a-lon)+(c-a)*(y-v)/(w-v))*sx);
            }
          }
          cuts.sort((a,b)=>a-b);
          for(let i=1;i<cuts.length;i+=2){
            const left=Math.max(-reach,cuts[i-1]+2),right=Math.min(reach,cuts[i]-2);
            if(left>=right)continue;
            add((left+right)/2,y,water);
            if(right-left>12){
              add(left+(right-left)*(.1+random()*.3),y,water);
              add(right-(right-left)*(.1+random()*.3),y,water);
            }
          }
        }
      }
    }
    for(let i=points.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [points[i],points[j]]=[points[j],points[i]];
    }
    return points;
  }
  function population(options,random=Math.random) {
    const {away,now,config,count,cap,park,lureUntil,flashUntil,cooldown,water,sea,rippleSlots}=options;
    const result={ages:[],ripples:[]};
    if (!Number.isFinite(away) || away<20000) return result;
    const start=now-Math.min(away,300000);
    let t=start;
    // In an empty field there is normally a fast retry. The first return roll
    // instead uses a normal arrival window, so a short absence can be quiet.
    while (count+result.ages.length<cap && t<now) {
      const lure=t<lureUntil, flash=t<flashUntil;
      t+=interval(config,false,lure,flash,random);
      if (t>now || t<cooldown || !eligible(false,lure,flash,park,random)) continue;
      const min=Math.max(30000,(config.stayMinMin||5)*60000);
      const max=Math.max(min+15000,(config.stayMaxMin||8)*60000);
      const lifetime=min+Math.floor(random()*(max-min));
      if (t+lifetime>now) result.ages.push({age:now-t,remaining:t+lifetime-now});
    }
    // Only waves that would still be visible matter.
    t=start;
    while (water && result.ripples.length<rippleSlots && (t+=nextRipple(sea,random))<=now) {
      if (rippleRoll(sea,random)) {
        const left=t+42000+Math.floor(random()*14000)-now;
        if(left>0) result.ripples.push(left);
      }
    }
    return result;
  }

  // Prefer the nearer edge of the player's path. Keep the same side for
  // head-on approaches so small changes in GPS heading don't flip the turn.
  function avoidance(east,north,bearing,side) {
    const distance=Math.hypot(east,north);
    const along=east*Math.sin(bearing)+north*Math.cos(bearing);
    const across=east*Math.cos(bearing)-north*Math.sin(bearing);
    if(distance>=22 && !(along>=0 && along<32 && Math.abs(across)<13)) return null;
    const sign=side || (across<0?-1:1);
    const outward=Math.max(1,distance);
    const lateral=along>0?1.2:.45;
    return {side:sign,heading:Math.atan2(east/outward+sign*lateral*Math.cos(bearing),
      north/outward-sign*lateral*Math.sin(bearing))};
  }

  // Use the same bounded time window as wild encounters. Keep the next roll
  // across reloads so quick exits never buy another attempt.
  function arrivals(last,now) {
    const elapsed=Math.max(0,now-last);
    const count=Math.floor(Math.min(elapsed,300000)/60000);
    return { count, cursor:now-elapsed%60000 };
  }
  P.arrivals=arrivals;
  function rareSignal(enc,natural) {
    const tier=enc.species.rarityTier;
    return !!(enc.shiny || enc.size?.isUltraRare || tier==='ultra_rare' ||
      (natural && tier==='rare' && enc.spawnPercent>0 && enc.spawnPercent<=.3));
  }
  P.FieldReturn={fishableWater,fishingCandidates,interval,eligible,nextRipple,rippleRoll,population,avoidance,rareSignal};
})(window.PokeEco);
