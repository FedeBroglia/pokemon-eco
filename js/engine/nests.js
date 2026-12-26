(function(P){
  'use strict';
  // No climate, current spawn weights or player's party in the daily nest roll.
  const pools={
    familiar:[10,13,16,19,21,23,27,29,32,41,43,46,48,50,52,54,56,60,69,74,84,98,129,161,163,165,167,177,187,191,194,261,263,265,270,273,276,278,283,285,293,316],
    distinctive:[37,58,63,66,77,79,81,90,92,96,100,102,104,111,116,118,120,170,179,190,193,198,200,203,204,207,209,216,220,222,228,231,234,280,287,296,300,304,307,309,311,312,313,314,315,322,325,328,331,333,339,341,353,355,361],
    rare:[1,4,7,133,147,152,155,158,214,215,227,246,252,255,258,302,303,359,371,374]
  };
  function random(key){
    let a=2166136261;
    for(const c of key)a=Math.imul(a^c.charCodeAt(0),16777619);
    return function(){
      let t=a+=0x6D2B79F5;
      t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);
      return ((t^t>>>14)>>>0)/4294967296;
    };
  }
  const spacing=150, tileRoll=.30;
  const berries=['razz_berry','pinap_berry','silver_berry','golden_berry','aim_berry'];
  const distance=(a,b)=>P.WorldApi.haversineMeters(a.lat,a.lon,b.lat,b.lon);
  function habitat(point,features,areas=[],beach=false){
    if(features.some(f=>['fr-water','fr-waterway','fr-building'].includes(f.layer.id)))return false;
    let habitat=features.some(f=>['fr-park','fr-landuse-park'].includes(f.layer.id) ||
      (f.layer.id==='fr-landcover-sand'&&(beach||f.properties?.subclass==='beach')));
    let lawn=features.some(f=>f.layer.id==='fr-landcover-grass'), campus=false, paths;
    const inside=ring=>P.WorldApi.pointInRing(point.lat,point.lon,ring);
    for(const area of areas){
      if(area.kind==='trails'){paths=area;continue;}
      if(!area.outer.some(inside)||area.holes.some(inside))continue;
      if(area.kind==='restricted')return false;
      if(area.kind==='campus')campus=true;
      else if(area.kind==='lawn')lawn=true;
      else habitat=true;
    }
    if(habitat || (campus&&lawn))return true;
    // A walkable riverside corridor, or a trail through a meadow.
    if(!paths||(!lawn&&!paths.rivers.length))return false;
    const near=(edges,meters)=>edges.some(edge=>P.WorldApi.pointToSegmentMeters(point.lat,point.lon,...edge)<=meters);
    return near(paths.trails,22) && (lawn||near(paths.rivers,45));
  }
  function sites(center,day,eligible,badges){
    const y=Math.floor(center.lat*1113.2),sites=[];
    for(let row=y-5;row<=y+5;row++){
      const scale=Math.cos((row+.5)/1113.2*Math.PI/180)*1113.2;
      if(scale<1)continue;
      const x=Math.floor(center.lon*scale);
      for(let col=x-5;col<=x+5;col++){
        const id=day+'_'+row+'_'+col,r=random(id);
        if(r()>=tileRoll)continue;
        const site={id,day,lat:(row+r())/1113.2,lon:(col+r())/scale,rank:r()};
        if(distance(center,site)>450)continue;
        // Preserve the tile's single roll. A site near a boundary has a few
        // deterministic alternate positions inside that same 100 m square.
        if(!eligible(site)){
          const alt=random(id+'_position');
          let found=false;
          for(let i=0;i<3;i++){
            site.lat=(row+alt())/1113.2;site.lon=(col+alt())/scale;
            if(eligible(site)){found=true;break;}
          }
          if(!found)continue;
        }
        const roll=r(),tier=roll<.70?'familiar':roll<.98?'distinctive':'rare';
        const pool=pools[tier];
        site.species=badges==null?pool[Math.floor(r()*pool.length)]:P.Ecology.nestPick(pool,badges,r);
        site.tier=tier;
        site.left=16+Math.floor(r()*7);
        sites.push(site);
      }
    }
    return sites.filter(p=>distance(center,p)<=200&&!sites.some(q=>q.rank>p.rank&&distance(p,q)<spacing));
  }
  function discover(save,candidates,day,now){
    const history=save.nestHistory||={};
    let changed=false;
    for(const [id,n] of Object.entries(history)){
      if(n.day!==day&&(!n.left||n.expires<=now)){delete history[id];changed=true;}
    }
    for(const p of candidates){
      if(history[p.id]||Object.values(history).some(n=>n.id!=='dev'&&(n.day===day||n.left&&n.expires>now)&&distance(p,n)<spacing))continue;
      history[p.id]={...p,active:false,expires:now+7200000};changed=true;
    }
    return changed;
  }
  function feed(save,n,berry,now){
    if(!n||!n.left||now>=n.expires||n.active||!berries.includes(berry)||!(save.bag[berry]>0))return false;
    save.bag[berry]--;n.active=true;n.delay=1500;n.burst=2;
    // Give even a newly activated older patch enough time to finish.
    n.expires=Math.max(n.expires,now+180000);
    return true;
  }
  // Six visitors per patch, with shared headroom for overlapping patches.
  // Rotate only nest visitors and only when a replacement is actually ready.
  function room(id,spawns,fieldCap,now){
    const visitors=spawns.filter(s=>s.encounter?.nestId);
    const own=visitors.filter(s=>s.encounter.nestId===id);
    if(own.length<6&&spawns.length<fieldCap+8)return {available:true};
    const candidates=own.length>=6?own:visitors;
    let oldest;
    for(const s of candidates){
      if(s.encounter.shiny||s.cooldownUntil>now||now-s.createdAt<30000)continue;
      if(!oldest||s.createdAt<oldest.createdAt)oldest=s;
    }
    return {available:!!oldest,replace:oldest};
  }
  function tick(n,now,elapsed,visible,emit,rng=Math.random){
    if(!visible||!n.active||!n.left||now>=n.expires)return false;
    n.delay=Math.max(0,Math.min(n.delay??0,8000)-elapsed);
    if(n.delay||!emit(n))return false;
    n.left--;
    if(n.burst>0){n.burst--;n.delay=1500}
    else n.delay=5000+Math.floor(rng()*3001);
    return true;
  }
  // Local east/north metres measured from a pursuing Pokémon. Look ahead
  // along the entire segment so the chaser turns before it hits the grass.
  const clearance=12;
  function pursuit(east,north,grassEast,grassNorth,side=0){
    const direct=Math.atan2(east,north);
    const remaining=Math.hypot(east,north);
    const distance=Math.hypot(grassEast,grassNorth);
    const along=(east*grassEast+north*grassNorth)/remaining;
    // If the player is standing in the patch, allow the final approach.
    if(!remaining || along<=0 || along>=remaining ||
       Math.hypot(east-grassEast,north-grassNorth)<=clearance ||
       Math.abs(east*grassNorth-north*grassEast)/remaining>=clearance){
      return {heading:direct,side:0};
    }
    const center=Math.atan2(grassEast,grassNorth);
    const turn=side || (Math.sin(direct-center)<0?-1:1);
    const tangent=Math.asin(Math.min(1,(clearance+1)/distance));
    return {heading:center+turn*tangent,side:turn};
  }
  P.Nests={room,clearance,pursuit,habitat,spacing,tileRoll,berries,pools,sites,discover,feed,tick};
})(window.PokeEco);
