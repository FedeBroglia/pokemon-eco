const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;for(const name of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData','data/skyCalendar','engine/storage','engine/missions','engine/combat','engine/worldApi','engine/fieldRules','engine/ecology','engine/oak','engine/fieldJobs','engine/progression']) require('../js/'+name);
const {Data,Ecology:E,Combat}=PokeEco;
require('../js/data/kanto.js');
require('../js/engine/idleModes.js');
require('../js/engine/journey.js');
require('../js/engine/nests.js');
require('../js/engine/opening.js');
require('../js/engine/grass.js');
require('../js/engine/gbaAssets.js');
const {Journey:J,Nests:N,Missions:M,FieldJobs:F,Progression:P}=PokeEco;
function trainer(){
  const s=PokeEco.Storage.createDefaultSave();
  s.started=true;s.battleKit=true;
  for(const id of [1,4,7,16,19])s.pokedex[id]={caught:true};
  s.party=[E.createStarterPokemon(1,{})];s.partnerUid=s.party[0].uid;
  return s;
}
require('../js/engine/missionLog');
const {MissionLog:L,Opening:O,Kanto:K}=PokeEco;

require('../js/data/technicalMachines');
require('../js/engine/training');
require('../js/data/nurseryData');
require('../js/engine/nursery');
require('../js/engine/distanceService');
global.Astronomy=require('../js/engine/astronomy.browser.min');
require('../js/engine/skyLight');
const {Nursery:A,SkyLight:sky}=PokeEco;
const parent=(id,gender,extra={})=>({...E.createStarterPokemon(id,{}),gender,...extra});
function player(){
  const s=trainer();O.attach(s);L.migrate(s);
  Object.assign(s.opening,{phase:'done',done:true});
  J.migrate(s);s.journey.unlocks.eggs=true;s.contacts.caretaker='Caretaker';return s;
}
test('Nursery compatibility, split families, Ditto, babies and incense',()=>{
  const f=id=>parent(id,'♀'),m=id=>parent(id,'♂'),ditto=f(132);
  assert.deepEqual(A.options(f(25),m(19)),[172]);
  assert.deepEqual(A.options(f(25),f(25)),[]);
  assert.deepEqual(A.options(f(1),m(25)),[]);
  assert.deepEqual(A.options(ditto,m(132)),[]);
  assert.deepEqual(A.options(ditto,m(172)),[]);
  assert.deepEqual(A.options(ditto,m(144)),[]);
  assert.deepEqual(A.options(ditto,parent(82,'')),[81]);
  assert.deepEqual(A.options(ditto,f(29)),[29,32]);
  assert.deepEqual(A.options(ditto,m(313)),[313,314]);
  assert.deepEqual(A.options(ditto,f(184)),[183]);
  assert.deepEqual(A.options({...ditto,heldItem:'sea_incense'},f(184)),[298]);
  assert.deepEqual(A.options(ditto,m(202)),[202]);
  assert.deepEqual(A.options(ditto,{...m(202),heldItem:'lax_incense'}),[360]);
});
test('Caretaker optional chain, 500 m checks, one waiting Egg, inheritance and receipts',()=>{
  const s=player(),a=parent(1,'♀',{heldItem:'everstone',nature:'Modest',moves:[{id:'giga_drain'}]}),
    b=parent(1,'♂',{heldItem:'destiny_knot',moves:[{id:'sludge'}]});
  s.party=[a,b];s.partnerUid=a.uid;
  function accept(){
    assert(A.offer(s,true));const m=s.pokenavInbox.find(m=>m.sideInvite&&m.contact==='caretaker');
    assert(m);assert(L.respond(s,m,true));A.sync(s);
  }
  function claim(){
    const q=s.journey.requests.caretaker;A.sync(s);assert(q.done,q.title);
    assert(L.claim(s,q.id,'caretaker'));assert(!L.claim(s,q.id,'caretaker'));
  }
  assert(!A.register(s,a,b));
  accept();assert(A.register(s,a,b));claim();assert.equal(s.bag.sea_incense,1);
  accept();
  for(let i=0;i<3;i++){
    A.walk(s,499,()=>0);assert(!s.nursery.waiting);
    A.walk(s,1,()=>0);const id=s.nursery.waiting.eggId;
    A.walk(s,2000,()=>0);assert.equal(s.nursery.waiting.eggId,id);
    assert(A.collect(s));assert(!A.collect(s));
    const m=parent(1,'♀',{level:1,friendship:140});
    if(i===0)A.walk(s,1000,()=>1);
    A.hatch(s,s.eggs.shift(),m);s.party.push(m);
    assert.equal(m.nature,'Modest');assert.equal(Object.values(m.ivs).filter(n=>n===15).length,5);
    for(const id of ['sludge','giga_drain'])assert(m.moves.some(t=>t.id===id));
    if(i===0){claim();accept();claim();accept()}
    if(i===1){claim();accept()}
    if(i===2)claim();
  }
  assert.equal(s.nursery.stage,5);assert.equal(s.nursery.portrait.length,2);
  assert.equal(s.bag.destiny_knot,1);assert(!A.offer(s,true));
});
test('Declining a Nursery invitation does not auto-renew or count as a new accepted quest',()=>{
  const s=player();assert(A.offer(s));const msg=s.pokenavInbox.find(m=>m.sideInvite);
  const before=s.missionLog.newQuestSerial;
  assert(L.respond(s,msg,false));assert(!A.offer(s));assert.equal(s.missionLog.newQuestSerial,before);
  assert(A.offer(s,true));assert(L.respond(s,s.pokenavInbox.find(m=>m.sideInvite),true));
  const serial=s.missionLog.newQuestSerial;assert(serial>0);
  L.record(s,'Old receipt','test');assert.equal(s.missionLog.newQuestSerial,serial);
});
test('Eclipse lighting uses local horizon, apparent overlap and totality',()=>{
  const t=Date.parse('2026-08-12T17:48Z');
  const local=sky.phase({lat:64.14,lon:-21.94},t);
  assert.equal(local.id,'solar');assert(local.strength>.97);
  assert.equal(sky.phase({lat:-35,lon:102},t),null);
  const eclipse=PokeEco.skyCalendar.find(e=>e.total),env={lat:eclipse.lat,lon:eclipse.lon};
  assert.equal(sky.phase(env,eclipse.peak).id,'blood');
  assert.equal(sky.phase(env,eclipse.peak+(eclipse.total+60)*1000).id,'lunar');
  assert.equal(sky.phase(env,eclipse.peak+86400000),null);
});

test('Nursery GPS checks wait for the Care Centre lesson and ignore fast movement and duplicate settlements',()=>{
  const s=player(),walk=PokeEco.DistanceService.recordDistanceWalked;
  delete s.journey.unlocks.eggs;
  assert(!A.offer(s,true));
  s.journey.unlocks.eggs=true;
  s.party=[parent(1,'♀'),parent(1,'♂')];
  A.book(s).stage=1;
  A.register(s,...s.party);
  walk(s,100,'live_gps',1);
  walk(s,250,'live_gps',20);
  walk(s,250,'joystick',1);
  assert.equal(s.nursery.meters,100);
  s.activeIdleSession={trailId:'trip',walk:{meters:200,id:'trip',phase:'pending'}};
  walk(s,200,'idle_trail_hike');walk(s,200,'idle_trail_hike');
  assert.equal(s.nursery.meters,300);
  s.party.pop();A.walk(s,300);
  assert(!s.nursery.parents);assert(!s.nursery.waiting);
});
test('Field partner runs safe turns on copies without spending live HP or PP',()=>{
  const a=parent(6,'♀');a.level=90;Combat.ensureCombatState(a);
  const foe=E.createSpecialEncounter(10,{badges:0,partyLevel:2,biome:'park',weather:'clear',time:'day'},'Test');
  const prior=JSON.stringify([a,foe]);
  let turns;
  for(let i=0;i<30&&!turns;i++)turns=J.fieldDuel(a,foe);
  assert.ok(turns?.[0]?.player);assert.ok(turns.length<=3);assert.equal(JSON.stringify([a,foe]),prior);
});
