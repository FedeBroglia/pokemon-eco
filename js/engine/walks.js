// Use accepted GPS anchors from the existing watcher, never render-frame glides.
// Independent of XP, rewards, walking credit and the offline Trail recorder.
(function(P){
  'use strict';
  const minute=60000;
  function day(at,offset=0){
    const d=new Date(at);
    d.setDate(d.getDate()+offset);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  const blocked=s=>s.autoWalks===false||!s.started||s.activeIdleSession||s.savedTrail;
  function finish(s){
    const w=s.currentWalk;
    if(!w)return false;
    delete s.currentWalk;
    if(w.meters>=1000&&w.last.at-w.start>=15*minute&&w.points.length>=6){
      const date=day(w.last.at);
      // Only the best outing per end date is needed. Do not join separate trips.
      const days=s.walkCandidates??={};
      if(!days[date]||days[date].meters<w.meters)days[date]=w;
      s.walkLastEnd??={};
      s.walkLastEnd[date]=w.last.at;
    }
    return true;
  }
  function cancel(s){
    delete s.currentWalk;
  }
  function disable(s){
    s.autoWalks=false;
    cancel(s);
    delete s.walkCandidates;
    delete s.walkLastEnd;
  }
  function sample(s,p,env){
    if(blocked(s)){cancel(s);return false}
    if(!Number.isFinite(p.accuracy)||p.accuracy>35||![p.lat,p.lon,p.at].every(Number.isFinite))return false;
    if(p.speed>10/3)return finish(s);
    let w=s.currentWalk;
    if(w&&p.at-w.last.at>=5*minute){finish(s);w=null}
    if(w){
      const dt=p.at-w.last.at;
      if(dt<=0)return false;
      const m=P.Trail.distance(w.last,p);
      if(m<=Math.max(20,w.last.accuracy+p.accuracy))return false;
      if(m>dt/300||m>300){finish(s);w=null}
      else w.meters+=m;
    }
    if(!w){
      w=s.currentWalk={start:p.at,meters:0,points:[],sightings:[],skies:[],season:env.season,elevation:env.elevationM};
    }
    if(w.points.length>=512){
      w.points=w.points.filter((v,i)=>i%2===0);
      for(const e of w.sightings)e.index=Math.floor(e.index/2);
    }
    w.points.push({lat:p.lat,lon:p.lon});
    w.last=p;
    const scene=P.Adventure.catchScene(env);
    w.place ||= scene.place;
    delete scene.place;
    if(scene.time&&scene.weather&&w.skies.length<12&&!w.skies.some(a=>JSON.stringify(a)===JSON.stringify(scene)))w.skies.push(scene);
    return true;
  }
  function sight(s,id,shiny,caught=false,now=Date.now()){
    const w=s.currentWalk;
    if(blocked(s)||!w||now-w.last.at>=5*minute||!id)return;
    const prior=w.sightings.find(m=>m.id===id);
    if(prior&&(!caught||prior.caught)&&(!shiny||prior.shiny))return;
    const m=prior||{id};
    m.index=w.points.length-1;
    m.shiny=!!(m.shiny||shiny);m.caught=!!(m.caught||caught);
    if(!prior&&w.sightings.length<386)w.sightings.push(m);
  }
  function update(s,now=Date.now()){
    if(blocked(s))return false;
    let changed=false;
    if(s.currentWalk&&now-s.currentWalk.last.at>=5*minute)changed=finish(s);
    if(!s.walkCandidates)return changed;
    const yesterday=day(now,-1),today=day(now);
    for(const d of Object.keys(s.walkCandidates))if(d!==today&&d!==yesterday){
      delete s.walkCandidates[d];delete s.walkLastEnd[d];changed=true;
    }
    const w=s.walkCandidates[yesterday];
    if(!w||s.lastWalkReport===today||now-s.walkLastEnd[yesterday]<30*minute)return changed;
    const id='walk_'+yesterday;
    const distance=(w.meters/1000).toFixed(2)+' km';
    const message='Yesterday you walked '+distance+(w.place?' around '+w.place:'')+'. I made a map of our walk! Want to see it?';
    if(P.Progression.addMessage(s,id,'PokéNav Reports','A Walk to Remember',message,{contact:'reports',walkId:id})){
      P.Adventure.hike(s,{...w,elapsed:w.last.at-w.start,walkId:id,date:yesterday},
        {manualEncounters:w.sightings.map(m=>({speciesId:m.id,routeIndex:m.index,shiny:m.shiny,caught:m.caught}))},
        {localName:w.place,elevationM:w.elevation,season:w.season},w.skies);
    }
    s.lastWalkReport=today;
    delete s.walkCandidates[yesterday];delete s.walkLastEnd[yesterday];
    return true;
  }
  P.Walks={sample,finish,cancel,disable,sight,update};
})(window.PokeEco);
