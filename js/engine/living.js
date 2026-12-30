// Brief diversions for existing visitors. Never roll encounters or extend a lifetime.
(function(P){
  const point=s=>[s.lon,s.lat],geo=P.PartnerPlay;
  function nature(enc){
    const n=enc.nature?.name||enc.nature;
    if(['Jolly','Naive','Hasty','Impish'].includes(n))return 'playful';
    if(['Brave','Adamant','Naughty','Rash'].includes(n))return 'bold';
    if(['Relaxed','Calm','Gentle','Mild','Modest'].includes(n))return 'gentle';
    if(['Timid','Lonely','Quiet','Bashful'].includes(n))return 'shy';
    return 'neutral';
  }
  function ready(s,now){
    const e=s.encounter;
    return !s.living&&!(s.breakUntil>now)&&!s.playGreeting&&!s.paint&&!s.isOverheadFlock&&!s.isMigration&&
      !s.teleportingOut&&!s.emergeFrom&&!s.isTerritorial&&!s.carryingBall&&!e.fieldMove&&!e.landmarkId&&!e.lesson&&!e.rage&&
      ![50,51,143,235,352].includes(e.speciesId)&&['idle','moving'].includes(s.moveState)&&
      !(s.departAt&&s.departAt-now<15000);
  }
  const pick=(arr,rng)=>arr[Math.floor(rng()*arr.length)];
  function social(s,peer,rng){
    const traits=[nature(s.encounter),nature(peer.encounter)];
    const choices=['greet','groom','play','rest','rival'];
    if(traits.includes('gentle'))choices.push('groom','rest','groom');
    if(traits.includes('playful'))choices.push('play','play','greet');
    if(traits.includes('bold'))choices.push('rival','rival');
    if(traits.includes('shy'))choices.push('rest','greet');
    return pick(choices.filter(k=>s.lastAct!==k&&peer.lastAct!==k),rng);
  }
  function drinkChance(env){
    const raining=env.rainMm>0||['rain','snow','storm'].includes(env.weather)||env.thunderstorm;
    const desert=env.biome==='desert';
    const dry=!raining&&((env.humidity!=null&&env.humidity<=40)||env.tempC>=30||env.weather==='clear');
    return desert&&dry ? .88 : desert ? .75 : dry ? .63 : .32;
  }
  function schedule(all,assets,env,now,water,blocked,rng=Math.random){
    if(all.some(x=>x.living))return;
    const pool=all.filter(s=>ready(s,now));
    if(!pool.length)return;
    const s=pick(pool,rng),origin=point(s),wet=water(origin);
    if(wet==null)return;
    const allowed=p=>!blocked(p)&&water(p)===wet;
    const clear=dest=>[.25,.5,.75,1].every(t=>allowed(geo.lerp(origin,dest,t)));
    function begin(who,kind,to,peer,follow=false){
      who.living={kind,to,peer:peer?.id,follow,until:now+(kind==='rest'||kind==='shelter'?11800:8800)};
      who.breakUntil=now+30000+rng()*50000;who.lastAct=kind;
    }
    // Choose a shoreline visit before social play in dry conditions. Never invent water.
    const chance=drinkChance(env),thirsty=chance>.4;
    const drink=()=>{
      const edge=geo.findShore(origin,true,water,()=>true,thirsty?16:8);
      if(!edge||!clear(edge.near))return false;
      begin(s,'drink',edge.near);
      return true;
    };
    const canDrink=!wet&&s.lastAct!=='drink'&&(env.nearWater||env.onWater||thirsty);
    if(canDrink&&thirsty&&rng()<chance&&drink())return;
    const candidates=pool.filter(p=>p!==s&&geo.distance(origin,point(p))<19);
    if(candidates.length&&rng()<(nature(s.encounter)==='shy' ? .25 : .64)){
      const b=pick(candidates,rng),dest=point(b);
      if(clear(dest)){
        const kind=social(s,b,rng),middle=geo.lerp(origin,dest,.5);
        begin(s,kind,middle,b,true);begin(b,kind,middle,s);
        return;
      }
    }
    if(wet)return;
    const sites=assets.filter(a=>!a.used&&['berry_tree','headbutt_tree','cut_bush'].includes(a.kind)&&geo.distance(origin,point(a))<13);
    if(canDrink&&!thirsty&&rng()<chance&&drink())return;
    if(!sites.length)return;
    const site=pick(sites,rng),rain=env.rainMm>0||env.weather==='rain'||env.thunderstorm;
    const kind=rain?'shelter':site.kind==='berry_tree'?'sniff':'rest';
    if(kind!==s.lastAct&&clear(point(site)))begin(s,kind,point(site));
  }
  function step(s,all,now,dt,allowed){
    const a=s.living;
    if(!a)return false;
    const peer=a.peer!=null&&all.find(x=>x.id===a.peer);
    const stop=()=>{delete s.living;return false};
    if(now>=a.until||!['moving','idle'].includes(s.moveState)||s.playGreeting||
      (a.peer!=null&&peer?.living?.peer!==s.id))return stop();
    const left=a.until-now,playing=a.kind==='play'&&left<4900;
    let to=a.to;
    if(playing){
      const phase=(4900-left)/1100-(a.follow?1.5:0);
      to=geo.offset(a.to,3.7,phase);
    }
    const from=point(s),d=geo.distance(from,to);
    const gap=playing ? .25 : peer ? 1.6 : a.kind==='drink' ? .2 : 1.9;
    const face=d>gap?to:peer?point(peer):to;
    s.headingRad=Math.atan2((face[0]-s.lon)*Math.cos(s.lat*Math.PI/180),face[1]-s.lat);
    a.moving=d>gap+.02;
    if(a.moving){
      const p=geo.lerp(from,to,Math.min(d-gap,(playing?4.5:2.6)*dt)/d);
      if(playing&&!(a.nextCheck>now)){
        if(!allowed(p))return stop();
        a.nextCheck=now+320;
      }
      [s.lon,s.lat]=p;
    }
    return true;
  }
  // A wake stays where it was made. Project the old foot position again
  // as the camera pivots and split the spray around the current sprite.
  function splash(map,point,scale,now,moving,state){
    const period=moving?370:1550;
    const wakes=state.wakes??=[];
    while(wakes.length&&now-wakes[0].time>=665)wakes.shift();
    if(!state.lastSplash||now-state.lastSplash>=period){
      state.lastSplash=now;
      wakes.push({point:[...point],time:now,moving});
    }
    if(!wakes.length)return null;
    const foot=map.project(point),height=map.getCanvas().clientHeight||innerHeight;
    const angle=map.getPitch()*Math.PI/180;
    const middle=map.project(map.getCenter()).y;
    const tilt=y=>Math.max(.14,Math.cos(angle)+(y-middle)*Math.sin(angle)/(1.5*height));
    const waves=wakes.map(w=>{
      const p=map.project(w.point),t=(now-w.time)/665,k=scale*tilt(p.y)/tilt(foot.y);
      return {x:p.x-foot.x,y:p.y-foot.y,k,t,r:k*(10+16*t),pitch:tilt(p.y),moving:w.moving};
    });
    return (ctx,x,y,front,ratio=1)=>{
      ctx.save();ctx.translate(x,y);ctx.scale(1/ratio,1/ratio);
      for(const w of waves){
        const {t,r,pitch,k}=w;
        ctx.globalAlpha=.83*(1-t);
        ctx.strokeStyle='#c2f6ff';ctx.lineWidth=Math.max(1,1.6*k);
        ctx.save();ctx.beginPath();ctx.rect(-600,front?0:-600,1200,600);ctx.clip();
        ctx.beginPath();ctx.ellipse(w.x,w.y,r,r*pitch,0,0,Math.PI*2);ctx.stroke();ctx.restore();
        for(let i=0;i<10;i++){
          const a=i*.62832+.21-map.getBearing()*Math.PI/180;
          const z=w.y+Math.sin(a)*r*pitch;
          if((z>=0)!==front)continue;
          const lift=k*(w.moving?15:8)*(1+i%3*.25)*4*t*(1-t);
          ctx.fillStyle=i%3?'#efffff':'#59b9ec';
          const size=Math.max(1,Math.round(k*(front?3:2)));
          ctx.fillRect(Math.round(w.x+Math.cos(a)*r),Math.round(z-lift),size,size);
        }
      }
      ctx.restore();
    };
  }
  P.Living={drinkChance,splash,nature,schedule,step,social};
})(window.PokeEco);
