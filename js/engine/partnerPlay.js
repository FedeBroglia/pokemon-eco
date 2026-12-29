(function(P){
  'use strict';
  function training(memory,date,activity,level,nextXp){
    if(level>=100||!['pet','scratch','return','eat','spin','greet','sniff'].includes(activity))return 0;
    // Freeze today's allowance at the first activity, even across a level-up.
    if(memory.practice?.date!==date)memory.practice={date,budget:Math.floor(nextXp*.05),done:[]};
    const {budget,done}=memory.practice;
    if(done.length>=5||done.includes(activity))return 0;
    const before=Math.ceil(done.length*budget/5);
    done.push(activity);
    return Math.ceil(done.length*budget/5)-before;
  }
  function search(daily,patch,random=Math.random){
    if(patch.searched)return;
    patch.searched=true;
    if((daily.grassFinds||0)>=3||random()>=.28)return;
    daily.grassFinds=(daily.grassFinds||0)+1;
    return ['razz_berry','nanab_berry','pinap_berry','potion'][Math.floor(random()*4)];
  }
  function depth(y,npc=false){return 100+2*Math.round(Math.max(0,y)*4)+(npc?1:0)}
  // Longitude is scaled locally. Play distances are only a few dozen metres.
  function xy(point){return Array.isArray(point)?point:[point.lng,point.lat]}
  function distance(a,b){
    const [x,y]=xy(a),[u,v]=xy(b);
    const dx=u-x-360*Math.round((u-x)/360);
    return Math.hypot(dx*Math.cos(y*Math.PI/180),v-y)*111320;
  }
  function lerp(a,b,t){
    const [x,y]=xy(a),[u,v]=xy(b);
    return [x+(u-x-360*Math.round((u-x)/360))*t,y+(v-y)*t];
  }
  function offset(origin,meters,angle){
    const [x,y]=xy(origin);
    return [x+Math.sin(angle)*meters/(111320*Math.cos(y*Math.PI/180)),y+Math.cos(angle)*meters/111320];
  }
  // A short acceleration and braking phase keeps the middle of a trip steady.
  function travel(t){
    const ramp=.15;
    if(t<ramp)return t*t/(2*ramp*(1-ramp));
    if(t>1-ramp)return 1-travel(1-t);
    return (t-ramp/2)/(1-ramp);
  }
  function duration(meters,speed=5.2){
    // Ease up to a full run over the first 12 metres of requested distance.
    const fraction=Math.min(1,Math.max(0,(meters-2)/10));
    const pace=speed*1.5*(.52+.48*fraction);
    return Math.max(650,1000*meters/(.85*pace));
  }
  // A legal destination is not enough when a stream or headland cuts across
  // the path. Check a proposed straight leg once, without any network requests.
  function canTravel(from,to,wet,water){
    const steps=Math.max(1,Math.ceil(distance(from,to)));
    if(water(to)!==wet)return false;
    for(let i=1;i<steps;i++)if(water(lerp(from,to,i/steps))!==wet)return false;
    return true;
  }
  function findShore(from,wantWater,water,allowed,reach=16){
    // Find the first crossing in a direction, even when a small island or
    // narrow peninsula separates two points of the same terrain.
    for(const r of [...[2,4,8,12,16,20].filter(d=>d<reach),reach]){
      for(let i=0;i<8;i++){
        const end=offset(from,r,i*Math.PI/4);
        if(!allowed(end)||water(end)!==wantWater)continue;
        let last=from;
        for(let d=1;d<=r;d++){
          const p=lerp(from,end,d/r);
          if(water(p)===wantWater)return {near:last,far:p};
          last=p;
        }
      }
    }
  }
  // A stable roll keeps familiar trainers recognizable across visits and reloads.
  function greeting(mon,t){
    const key=[mon.uid??mon.speciesId,t.kind,t.name||t.id].join('|');
    let seed=2166136261;
    for(const ch of key)seed=Math.imul(seed^ch.charCodeAt(0),16777619);
    return (seed>>>0)%6;
  }
  // Approach from the nearer flank so a head-on walk does not hide the
  // visitor at the shallow Play camera angle. Try the opposite bank-side
  // offset if the preferred side would leave the partner's terrain.
  function approach(from,target,bearing,gap,allowed){
    const right=bearing*Math.PI/180+Math.PI/2;
    const side=distance(from,offset(target,gap,right))<distance(from,offset(target,gap,right+Math.PI))?1:-1;
    for(const turn of [0,.58,-.58,Math.PI,Math.PI+.58,Math.PI-.58]){
      const pt=offset(target,gap,right+(side===1?0:Math.PI)+turn);
      if(allowed(pt))return pt;
    }
    if(distance(from,target)>=gap){
      const pt=lerp(target,from,gap/distance(from,target));
      if(allowed(pt))return pt;
    }
  }
  function sway(seconds){
    return .10*Math.sin(1.57*seconds)+.046*Math.sin(2.79*seconds)+.021*Math.sin(4.6*seconds);
  }
  P.PartnerPlay={approach,sway,greeting,training,search,depth,distance,offset,lerp,travel,duration,canTravel,findShore};
})(window.PokeEco);
