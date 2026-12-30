(function(P){
  'use strict';
  const {SPECIES_BY_ID:species}=P.Data, {family,eggs}=P.NurseryData;
  const stats=['hp','atk','def','spa','spd','spe'];
  const tasks=[
    ['A Good Match','Register a compatible pair',1,'Nursery access, Sea Incense and Lax Incense',['sea_incense','lax_incense'],
      'Hello! I’m opening a Nursery. Would you help me find two Pokémon that get along? Open Nursery here in our chat to introduce a pair. They can keep travelling with you.'],
    ['The First Footsteps','Walk 1 km with a Nursery Egg or its hatchling and hatch it',1,'Family keepsake',[],
      'I’m curious about a little one’s first journey. Take an Egg along for a kilometre. If it hatches early, finish the walk with it in your party.'],
    ['Like Parent, Like Child','Hatch a Pokémon with an Egg Move',1,'Everstone',['everstone'],
      'Sometimes a hatchling knows a move its parents use. Check a pair’s Egg Moves in the Nursery before you set off. Can you show me one?'],
    ['A Family Resemblance','Raise hatchlings to 140 friendship',2,'Family photograph',[],
      'How are the little ones settling in? Spend time with two hatchlings. I’ll take their picture together when they feel at home.'],
    ['Tangled Threads','Record Nursery hatches',3,'Destiny Knot',['destiny_knot'],
      'We’ve learned so much about Pokémon families. Could you help me finish three family records? Each Nursery hatch adds a page.']
  ];
  function book(s){return s.nursery??={stage:0,records:[],meters:0}}
  const roster=s=>[...(s.party||[]),...(s.box||[])].filter(Boolean);
  function compatible(a,b){
    if(!a||!b||a===b||!a.uid||!b.uid||a.uid===b.uid)return false;
    for(const mon of [a,b]){
      const sp=species[mon.speciesId];
      if(!sp?.eggGroups?.length||sp.legendary||sp.mythical||[30,31].includes(sp.id)||sp.eggGroups.some(g=>/^no.egg|undiscovered/i.test(g)))return false;
    }
    if([a,b].some(m=>m.speciesId===132))return a.speciesId!==b.speciesId;
    return ['♀','♂'].includes(a.gender)&&['♀','♂'].includes(b.gender)&&a.gender!==b.gender&&
      species[a.speciesId].eggGroups.some(g=>species[b.speciesId].eggGroups.includes(g));
  }
  function options(a,b){
    if(!compatible(a,b))return [];
    const base=family[([a,b].find(m=>m.speciesId!==132&&(m.gender==='♀'||[a,b].some(d=>d.speciesId===132)))).speciesId];
    if([29,32].includes(base))return [29,32];
    if([313,314].includes(base))return [313,314];
    if(base===298&&![a,b].some(m=>m.heldItem==='sea_incense'))return [183];
    if(base===360&&![a,b].some(m=>m.heldItem==='lax_incense'))return [202];
    return [base];
  }
  function moves(a,b,id){
    return [...new Set([a,b].flatMap(p=>(p.moves||[]).map(m=>m.id)).filter(m=>eggs[id]?.includes(m)))].slice(-4);
  }
  function pair(s){
    const list=roster(s);
    return (s.nursery?.parents||[]).map(uid=>list.find(m=>m.uid===uid));
  }
  function register(s,a,b){
    const n=book(s),list=roster(s);
    if(!compatible(a,b)||!list.includes(a)||!list.includes(b)||(!n.stage&&(!s.journey?.requests?.caretaker?.nursery||P.Progression.waiting(s,s.journey.requests.caretaker.id))))return false;
    if(!n.parents?.includes(a.uid)||!n.parents?.includes(b.uid))n.meters=0;
    n.parents=[a.uid,b.uid];sync(s);return true;
  }
  const pick=(list,rng)=>list[Math.floor(rng()*list.length)];
  const parentValue=(m,key)=>m.family?(m.ivs?.[key]??15):15;
  function egg(a,b,rng=Math.random){
    const ids=options(a,b);
    if(!ids.length)return null;
    const id=pick(ids,rng),parents=[a,b],keys=[...stats],ivs={};
    const count=parents.some(m=>m.heldItem==='destiny_knot')?5:3;
    for(let i=0;i<count;i++){
      const key=keys.splice(Math.floor(rng()*keys.length),1)[0];
      ivs[key]=parentValue(pick(parents,rng),key);
    }
    for(const key of keys)ivs[key]=Math.floor(rng()*32);
    const stones=parents.filter(m=>m.heldItem==='everstone'&&m.nature);
    return {speciesId:id,eggId:'kin_'+P.Storage.makeUid(),eggSize:'Small',group:'Nursery',rarityTier:'common',
      totalHours:4,originArea:'Caretaker’s Nursery',bonusMinutesReduced:0,
      family:{parents:parents.map(m=>({id:m.speciesId,name:m.nickname||species[m.speciesId].name})),moves:moves(a,b,id),
        nature:stones.length?pick(stones,rng).nature:null,ivs,walked:0}};
  }
  function walk(s,meters,rng=Math.random){
    const n=s.nursery;
    if(!n?.stage||!Number.isFinite(meters)||meters<=0)return;
    for(const e of s.eggs||[])if(e.family)e.family.walked+=meters;
    for(const m of s.party||[])if(m?.family&&!n.firstWalk){
      m.family.walked+=meters;
      if(m.family.walked>=1000)n.firstWalk=true;
    }
    sync(s);
    if(n.waiting||!n.parents)return;
    const [a,b]=pair(s);
    if(!compatible(a,b)){n.meters=0;n.parents=null;return}
    n.meters+=meters;
    while(n.meters>=500){
      n.meters-=500;
      if(rng()<(a.speciesId===b.speciesId ? .5 : .2)){
        n.waiting=egg(a,b,rng);n.meters=0;
        P.Progression.addMessage(s,n.waiting.eggId,s.contacts.caretaker,'An Egg!','Hello! There’s an Egg waiting for you. Open Nursery in our chat when you have room for it.',{contact:'caretaker'});
        break;
      }
    }
  }
  function collect(s){
    const n=book(s);
    if(!n.waiting||(s.eggs??=[]).length>=6)return false;
    const createdAt=Date.now();
    s.eggs.push({...n.waiting,createdAt,hatchAt:createdAt+14400000});
    delete n.waiting;return true;
  }
  function hatch(s,e,m){
    if(!e.family)return;
    const n=book(s),f=e.family;
    m.ivs=f.ivs;m.family={walked:f.walked};
    if(f.nature){
      m.nature=f.nature;
      m.natureEffect=P.Data.NATURES_DETAIL.find(x=>x.name===m.nature)?.effectText||'';
    }
    P.Combat.ensureCombatState(m);
    for(const id of f.moves){
      const pp=P.CombatData.MOVES[id].pp;
      m.moveBook[id]=pp;
      m.moves=[...m.moves.filter(x=>x.id!==id),{id,pp,maxPp:pp}].slice(-4);
    }
    if(f.moves.length){m.manualMoves=true;n.inherited=true}
    if(f.walked>=1000)n.firstWalk=true;
    n.hatches=(n.hatches||0)+1;
    n.records.unshift({uid:m.uid,id:m.speciesId,shiny:m.shiny,parents:f.parents,date:m.caughtAt,place:m.caughtPlaceName,moves:f.moves});
    if(n.records.length>40)n.records.pop();
    n.first??=n.records[0];sync(s);
  }
  function offer(s,manual=false){
    const j=s.journey;
    if(!s.contacts?.caretaker||!j?.unlocks?.eggs||j?.version!==6||j.requests.caretaker||!s.opening||P.FieldJobs.sideCount(s)>=3)return false;
    const n=book(s),t=tasks[n.stage];
    if(!t||(!manual&&(n.invited===n.stage||Date.now()<(n.next||0))))return false;
    n.invited=n.stage;
    const [title,condition,count,customReward,items,message]=t,id='favor_'+(++j.serial);
    j.requests.caretaker={id,title,nursery:true,customReward,message,thanks:'Thank you! You’ve earned '+customReward+'.',
      goal:{type:'nursery',count,condition},stats:{},seen:[],reward:{cash:0,items:items.map(item=>({item,qty:1}))}};
    P.Progression.addMessage(s,id,s.contacts.caretaker,title,message,{contact:'caretaker',assignment:id,starts:id});
    return true;
  }
  function sync(s){
    const q=s.journey?.requests?.caretaker,n=s.nursery;
    if(!q?.nursery||q.done||!n||P.Progression.waiting(s,q.id))return;
    const raised=n.stage===3?roster(s).filter(m=>m.family&&m.friendship>=140):[];
    const done=[!!n.parents,n.firstWalk,n.inherited,raised.length,n.hatches][n.stage];
    q.stats.nursery=Math.min(q.goal.count,Number(done||0));
    if(q.stats.nursery===q.goal.count){
      q.done=true;
      if(n.stage===3)n.portrait=raised.slice(0,2).map(m=>({id:m.speciesId,shiny:m.shiny,name:m.nickname||species[m.speciesId].name}));
      P.Journey.record(s,'side');
    }
  }
  function finish(s){const n=book(s);n.stage++;n.next=Date.now()+180000}
  P.Nursery={book,roster,compatible,options,moves,pair,register,egg,walk,collect,hatch,offer,sync,finish,tasks};
})(window.PokeEco);
