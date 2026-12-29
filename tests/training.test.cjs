const test=require('node:test'), assert=require('node:assert/strict');
global.window=global;for(const name of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData','data/skyCalendar','engine/storage','engine/missions','engine/combat','engine/worldApi','engine/fieldRules','engine/ecology','engine/oak','engine/fieldJobs','engine/progression','data/kanto','engine/distanceService','engine/idleModes','data/technicalMachines','engine/training','engine/journey','engine/nests','engine/opening','engine/grass','engine/gbaAssets','engine/missionLog'])require('../js/'+name);const {Kanto:k,Ecology:E,Data:D}=PokeEco;
const {Abilities:A,Combat:C,FieldRules:F,Missions:M,MissionLog:L,Storage:S}=PokeEco;
const unit=(id,ability,level=30)=>C.createBattleUnit({speciesId:id,level,ability},true);
const hit=(a,d,id,fx={})=>C.executeSingleAction(a,d,{id,pp:8},fx);
function fixed(value,fn){const rng=Math.random;try{Math.random=()=>value;return fn()}finally{Math.random=rng}}

const {Training:T,Journey:J,DistanceService:dist}=PokeEco;
function player(){
  const s=S.createDefaultSave();s.started=true;
  s.party=[E.createStarterPokemon(1,{})];PokeEco.Opening.attach(s);
  J.migrate(s);Object.assign(s.journey,{phase:'start',step:-1,count:0,stats:{},requests:{}});
  return s;
}
test('Kanto awards eight different discs with badge claims and restores each once on old saves',()=>{
  const s=player();
  assert.equal(T.machines.length,19);
  for(const [i,gym] of k.gyms.entries()){
    const t=T.machines[i];
    assert.deepEqual(gym.steps.at(-1).reward.items.filter(r=>r.item===t.id),[{item:t.id,qty:1}]);
    s.journey.count=i+1;
    J.migrate(s);J.migrate(s);
    assert.equal(s.bag[t.id],1);
    assert(!s.bag[T.machines[i+1].id]);
  }
  for(const tm of T.machines){
    assert(tm.learners.size>0);
    assert(PokeEco.CombatData.MOVES[tm.move]);
    assert(require('node:fs').existsSync(require('node:path').join(__dirname,'..',tm.icon)));
  }
});
test('rare sidequest discs never duplicate other offers, badges or owned TMs',()=>{
  const s=player(),a={},b={},c={};
  T.bonus(s,a,()=>.00999);
  assert.deepEqual(a,{tm02:1});
  s.journey.requests.jo={reward:{items:[{item:'tm02',qty:1}]}};
  T.bonus(s,b,()=>.00999);assert.deepEqual(b,{tm05:1});
  T.bonus(s,c,()=>.01);assert.equal(c.leftovers,1);
  for(const tm of T.machines.slice(8))s.bag[tm.id]=1;
  const none={};T.bonus(s,none,()=>0);assert.deepEqual(none,{});
});
test('party and box learn the same reusable TM, without overwriting a move or refilling PP',()=>{
  const s=player(),a={speciesId:7,level:35},b={speciesId:8,level:30},fish={speciesId:129,level:12};
  s.party=[a,fish];s.box=[b];assert(!T.teach(s,a,'tm03'));s.bag.tm03=1;
  assert(!T.teach(s,fish,'tm03'));assert(!T.teach(s,{...a},'tm03'));
  C.ensureCombatState(a);const before=structuredClone(a.moves);
  assert(T.teach(s,a,'tm03'));assert(T.teach(s,b,'tm03'));assert.equal(s.bag.tm03,1);
  assert(!T.teach(s,a,'tm03'));assert.deepEqual(a.moves,before);
  assert(C.swapMove(a,'water_pulse',0));a.moves[0].pp=2;
  assert(C.benchMove(a,'water_pulse'));a.level++;C.ensureCombatState(a);
  assert.equal(a.moves.length,3);assert(C.swapMove(a,'water_pulse',3));
  assert.equal(a.moves[3].pp,2);assert.equal(s.bag.tm03,1);
  while(a.moves.length>1)assert(C.benchMove(a,a.moves[0].id));
  assert(!C.benchMove(a,'water_pulse'));
});
test('single held slot, swap and take without duplicating items',()=>{
  const s=player(),m=s.party[0];s.bag.charcoal=s.bag.magnet=s.bag.tm03=1;
  assert(T.equip(s,m,'charcoal'));assert.equal(s.bag.charcoal,0);
  assert(!T.equip(s,m,'tm03'));assert(!T.equip(s,m,'shell_bell'));assert.equal(m.heldItem,'charcoal');
  assert(T.equip(s,m,'magnet'));assert.equal(s.bag.charcoal,1);assert.equal(s.bag.magnet,0);
  assert(T.equip(s,m,null));assert(!T.equip(s,m,null));assert.equal(s.bag.magnet,1);
});
test('battle items apply in combat, held berries respect Unnerve and are consumed once',()=>{
  const a=unit(25,'Static'),d=unit(7,'Torrent');
  a.mon.heldItem='amulet_coin';const b={playerUnit:C.createBattleUnit(a.mon,true),foeUnit:d};A.enter(b);
  assert(b.amuletCoin);const p=b.playerUnit;
  const m=PokeEco.CombatData.MOVES.shock_wave,normal=A.damage(p,d,m,2);
  p.item='magnet';assert.equal(A.damage(p,d,m,2),normal*1.2);
  p.item='leftovers';p.mon.hp=5;A.end(p);assert.equal(p.mon.hp,5+Math.floor(p.mon.maxHp/16));
  p.item='shell_bell';p.mon.hp=5;A.after(p,d,m,24,false,[]);assert.equal(p.mon.hp,8);
  p.item=p.mon.heldItem='oran_berry';d.mon.ability='Unnerve';A.end(p);assert.equal(p.mon.hp,8);
  d.mon.ability='Torrent';A.end(p);A.end(p);assert.equal(p.mon.hp,18);assert.equal(p.mon.heldItem,null);
  p.item=p.mon.heldItem='lum_berry';p.mon.status='PSN';A.end(p);assert.equal(p.mon.status,null);assert.equal(p.item,null);
});
test('Gym techniques have their battle effects',()=>fixed(.5,()=>{
  const a=unit(65,'Inner Focus'),d=unit(143,'Thick Fat');
  hit(a,d,'calm_mind');assert.equal(a.stages.spa,1);assert.equal(a.stages.spd,1);
  hit(a,d,'rock_tomb');assert.equal(d.stages.spe,-1);
  hit(a,d,'toxic');assert.equal(d.mon.status,'PSN');C.applyEndOfTurnStatus(d);assert.equal(d.toxicTurn,2);
}));
test('Eight progressively longer walks, live and claimed hikes count, high speed, idling and duplicate claims do not',()=>{
  const s=player(),j=s.journey;
  assert.deepEqual([k.start,...k.gyms.slice(1).map(g=>g.road)].map(t=>t.goals.find(g=>g.type==='walk').count),[1000,3000,5000,7000,9000,11000,13000,15000]);
  const move=(m,source,speed)=>dist.recordDistanceWalked(s,m,source,speed);
  J.record(s,'wild');assert(!J.view(s).ready);
  move(500,'live_gps',12);move(800,'joystick',5);move(500,'idle_auto_catch');move(500,'teleport',1);
  assert(!j.stats.walk);
  move(40.5,'live_gps',1.3);move(9.5,'joystick',2);assert.equal(j.stats.walk,50);
  s.activeIdleSession={trailId:'test',walk:{phase:'paused',id:'test',meters:180}};
  move(50,'live_gps',1);move(180,'idle_trail_hike');assert.equal(j.stats.walk,50);
  s.activeIdleSession.walk.phase='pending';
  move(180,'idle_trail_hike');move(180,'idle_trail_hike');assert.equal(j.stats.walk,230);
  s.activeIdleSession=null;move(769,'live_gps',1.2);assert(!J.view(s).ready);
  move(2,'live_gps',1.2);assert(J.view(s).ready);assert.equal(j.stats.walk,1000);
});
test('a ready checklist from an old save stays claimable',()=>{
  const s=player();s.journey.stats={win:1};s.journey.alerted=true;
  J.migrate(s);assert(J.view(s).ready);
});

test('higher exploration goals keep partial metres and protect old unclaimed completions',()=>{
  const s=player(),j=s.journey;
  j.stats={win:1,walk:250};J.migrate(s);
  assert.equal(j.stats.walk,250);assert(!J.view(s).ready);
  j.alerted=true;J.migrate(s);assert(J.view(s).ready);
  assert.equal(j.stats.walk,1000);
  Object.assign(j,{phase:'road',count:7,alerted:false,stats:{walk:4000}});
  J.migrate(s);assert.equal(j.stats.walk,4000);
  J.record(s,'walk',{amount:11000});assert.equal(j.stats.walk,15000);
});
test('finishing a Gym and claiming its receipt adds one TM and starts the next walk from zero',()=>{
  const s=player();
  for(const [i,gym] of k.gyms.entries()){
    const j=s.journey;
    Object.assign(j,{phase:'task',step:5,stats:{},alerted:false});
    const match=J.currentMatch(s),tm=T.machines[i].id;
    assert(match.final);J.win(s,match);
    assert(!s.bag[tm]);
    const receipt=J.view(s);
    assert(receipt.ready);assert(L.claim(s,'kanto',receipt.key));
    assert.equal(s.bag[tm],1);assert(!L.claim(s,'kanto',receipt.key));
    assert.equal(j.count,i+1);assert(!j.stats.walk);
  }
});
test('offline checkpoint settlement credits the filtered hike, ignoring a car leg and a paused leg',()=>{
  require('../js/engine/trail');
  const s=player(),{Trail,IdleModes}=PokeEco;
  const point=(metres,seconds)=>({lat:35+metres/111320,lon:10,accuracy:4,at:seconds*1000});
  const now=Date.now(),p=point(0,0);
  let t={phase:'active',id:'trail',revision:0,meters:0,checkpoints:1,elapsed:0,since:0,last:p};
  t=Trail.step(t,'checkpoint',point(600,30),30000);
  assert.equal(t.meters,0);
  t=Trail.step(t,'pause',point(700,480),480000);
  const paused=t.meters;
  t=Trail.step(t,'resume',point(1200,600),600000);
  assert.equal(t.meters,paused);
  t=Trail.step(t,'finish',point(1400,1350),1350000);
  Object.assign(s.journey,{phase:'road',count:2,step:-1,roadSpecies:[]});
  const session=s.activeIdleSession={modeId:'trail_hike',trailId:'trail',walk:t,startCoords:p,
    startedAt:now-t.elapsed,startEnvSnapshot:{biome:'park',weather:'clear',time:'day'},attemptLimit:0};
  const result=IdleModes.resolveSession(session,t.last,session.startEnvSnapshot,s);
  assert(t.meters>=290&&t.meters<500);
  assert.equal(result.simulatedMeters,t.meters);
  assert.equal(s.journey.stats.walk,t.meters);
});
