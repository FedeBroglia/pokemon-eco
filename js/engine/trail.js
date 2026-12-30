// Shared by the full app and the offline checkpoint page. Only the game grants rewards.
(function(P){
  'use strict';
  const prefix='eco.trail.v1.',key=id=>prefix+id;
  const save=()=>JSON.parse(localStorage.getItem('pokemon_eco_save_v1')||'{}');
  const session=s=>s.activeIdleSession?.trailId?s.activeIdleSession:s.savedTrail;
  const read=id=>JSON.parse(localStorage.getItem(key(id))||'null');
  const remove=id=>localStorage.removeItem(key(id));
  function write(t){
    localStorage.setItem(key(t.id),JSON.stringify(t));
    if(read(t.id)?.revision!==t.revision)throw Error('Please check your device storage.');
    return t;
  }
  function fix(){
    return new Promise((resolve,reject)=>{
      const fail=()=>reject(Error('No reliable GPS fix. Your last checkpoint is safe. Try again in open sky.'));
      if(!navigator.geolocation)return fail();
      navigator.geolocation.getCurrentPosition(({coords:c,timestamp})=>{
        if(!Number.isFinite(c.accuracy)||c.accuracy>65||Date.now()-timestamp>30000)return fail();
        resolve({lat:c.latitude,lon:c.longitude,accuracy:c.accuracy,at:timestamp});
      },fail,{enableHighAccuracy:true,maximumAge:0,timeout:12000});
    });
  }
  function checkpoint(t,p,gap=false){
    if(!t.points)return;
    const points=t.points.slice();
    const prev=points.at(-1);
    // Thin a long recording while preserving breaks and the reward counters.
    if(points.length>=768){
      t.points=points.filter((v,i)=>i%2===0||i===points.length-1).map((v,i)=>i&&points[i*2-1]?.gap?{...v,gap:true}:v);
    }else t.points=points;
    t.points.push({lat:p.lat,lon:p.lon,...(gap&&prev?{gap:true}:{})});
  }
  function start(p,id=crypto.randomUUID(),record=false){
    return write({id,...(record?{points:[{lat:p.lat,lon:p.lon}]}:{}),last:p,phase:'active',revision:0,meters:0,checkpoints:1,elapsed:0,since:Date.now(),saved:Date.now()});
  }
  function distance(a,b){
    const rad=Math.PI/180,x=(b.lat-a.lat)*rad,y=(b.lon-a.lon)*rad;
    return 12742000*Math.asin(Math.min(1,Math.sqrt(Math.sin(x/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(y/2)**2)));
  }
  // Base curve fitted on 46 mapped hikes. Sparse check-ins receive a second
  // allowance proportional to sqrt(segment / total measured length). With N
  // equal legs that term falls as 1/sqrt(N). No route history is required.
  const bends=[[0,0],[50,.065],[100,.105],[250,.18],[500,.18],[1000,.185],[2000,.21],[5000,.24],[10000,.32]];
  function curveAllowance(m){
    for(let i=1;i<bends.length;i++){
      const [a,x]=bends[i-1],[b,y]=bends[i];
      if(m<=b)return x+(y-x)*(m-a)/(b-a);
    }
    return .32;
  }
  function addStretch(t,next,m,dt){
    // Keep prior versions' credited distance. Neither pauses nor rejected
    // movement contribute a leg. Cap both allowances by the same speed limit.
    const limit=dt/300;
    const base=Math.min(limit,m*(1+curveAllowance(m)));
    const extra=Math.min(limit-base,.41*m*Math.min(1,m/600));
    next.rawMeters=(t.rawMeters??t.meters)+Math.round(m);
    next.measured=(t.measured??0)+m;
    next.baseCredit=(t.baseCredit??(t.meters+(t.fraction||0)))+base;
    next.sparseCredit=(t.sparseCredit??0)+extra*Math.sqrt(m);
    next.meters=Math.round(next.baseCredit+next.sparseCredit/Math.sqrt(next.measured));
    delete next.fraction;
  }
  const elapsed=(t,now=Date.now())=>t.elapsed+(t.phase==='active'?Math.max(0,now-t.since):0);
  function step(t,action,p,now=Date.now()){
    if(!t||t.phase==='pending'||(action==='resume'?t.phase!=='paused':t.phase!=='active'&&action!=='finish'))throw Error('Hike changed. Open it again.');
    const next={...t,revision:t.revision+1,saved:now,notice:''};
    if(action==='resume'){
      if(!p)throw Error('Wait for a GPS fix to continue.');
      checkpoint(next,p,true);
      return {...next,phase:'active',last:p,since:now,checkpoints:t.checkpoints+1};
    }
    if(p&&t.phase==='active'&&p.at>t.last.at){
      const m=distance(t.last,p),dt=p.at-t.last.at;
      if(m>Math.max(20,p.accuracy+t.last.accuracy)){
        if(m>dt/300)next.notice='Vehicle-speed stretch skipped. Tracking resumes here.';
        else addStretch(t,next,m,dt);
        checkpoint(next,p,m>dt/300);
        next.last=p;next.checkpoints++;
      }
    }
    if(action==='pause'||action==='finish'){
      next.elapsed=elapsed(t,now);
      next.phase=action==='pause'?'paused':'pending';
      if(action==='finish'){
        if(next.elapsed<900000||(next.rawMeters??next.meters)<120)throw Error('You need 15 minutes and 120 m of recorded movement. On a return walk, save a checkpoint before turning back.');
        next.finished=now;
      }
    }
    return next;
  }
  function change(t,action,p){
    const run=()=>{
      if(session(save())?.trailId!==t.id||read(t.id)?.revision!==t.revision)throw Error('Hike updated elsewhere. Check your latest checkpoint.');
      return write(step(t,action,p));
    };
    return navigator.locks?navigator.locks.request('eco-hike',run):run();
  }
  async function capture(t,action){
    let p;
    if(t.phase==='active'||action==='resume'){
      try{p=await fix()}catch(error){
        if(!['finish','pause'].includes(action)||!confirm(error.message+' '+(action==='finish'?'Finish':'Pause')+' at your last checkpoint?'))throw error;
      }
    }
    return change(t,action,p);
  }
  const km=t=>(t.rawMeters!=null?'≈ ':'')+(t.meters/1000).toFixed(2)+' km';
  const summary=t=>km(t)+' · '+Math.floor(elapsed(t)/60000)+' min · Saved '+new Date(t.saved).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  P.Trail={save,session,read,remove,fix,start,step,change,capture,elapsed,km,summary,distance,curveAllowance};
})(window.PokeEco ||= {});
