const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;
global.PokeEco={Regions:{roster:[]},Storage:{getTodayKey:()=>'2027-01-01'},Progression:{
  addMessage(s,id,sender,title,body,extra){s.mail.push({id,...extra});return true}
}};
for(const file of ['engine/trail','ui/adventure','engine/walks','engine/discoveries','data/combatData','data/moveDescriptions'])require('../js/'+file);
const {Walks:W,Adventure:A,Discoveries:D}=PokeEco;
const minute=60000,midnight=+new Date(2027,0,1),state=()=>({started:true,mail:[]});
function walk(s,start,n,delta=.0006){
  for(let i=0;i<=n;i++){
    const at=start+i*minute;
    W.sample(s,{at,lat:10+i*delta,lon:4,accuracy:5,speed:1.2},{localName:'Bay',time:'day',weather:'clear',season:'summer'});
    if(i===3)W.sight(s,25,true,true,at);
  }
}
test('send only the longest walk once tomorrow, waiting 30 minutes even across New Year and reload',()=>{
  const s=state();
  walk(s,midnight-6*3600000,30);
  walk(s,midnight-22*minute,18);
  W.update(s,midnight-1);
  assert.equal(s.mail.length,0);
  const restored=JSON.parse(JSON.stringify(s));
  W.update(restored,midnight+25*minute);
  assert.equal(restored.mail.length,0);
  W.update(restored,midnight+26*minute);
  W.update(restored,midnight+480*minute);
  assert.equal(restored.mail.length,1);
  const [r]=A.maps(restored);
  assert.equal(r.walkId,restored.mail[0].walkId);
  assert.equal(r.date,'2026-12-31');
  assert.equal(r.minutes,30);
  assert.equal(r.points.length,31);
  assert.equal(r.season,'summer');
  assert.equal(r.sightings[0].caught,true);
  assert.equal(r.skies.length,1);
  assert.equal(r.sightings[0].index,3);
});
test('short separate walks, speed jumps and poor GPS never combine into a map',()=>{
  const s=state();
  walk(s,midnight-80*minute,12);
  walk(s,midnight-60*minute,12);
  W.sample(s,{at:midnight-47*minute,lat:11,lon:4,accuracy:4,speed:9},{});
  assert(!s.currentWalk);
  W.sample(s,{at:midnight-45*minute,lat:11,lon:4,accuracy:65,speed:1},{});
  assert(!s.currentWalk);
  W.update(s,midnight+60*minute);
  assert.equal(s.mail.length,0);
});
test('manual hike has priority, suspended hikes block recording, opt-out clears drafts and old walks expire',()=>{
  for(const mode of ['hike','disable','late']){
    const s=state();
    walk(s,midnight-90*minute,25);
    if(mode==='hike'){
      W.cancel(s);s.savedTrail={trailId:'x'};
      walk(s,midnight-60*minute,25);
      assert(!s.currentWalk);delete s.savedTrail;
    }
    if(mode==='disable'){W.finish(s);W.disable(s);assert(!s.walkCandidates)}
    W.update(s,midnight+(mode==='late'?1500:60)*minute);
    assert.equal(s.mail.length,0);
  }
});
test('atlas survives photo churn and caps retained routes at 48',()=>{
  const s=state();
  for(let i=0;i<52;i++)A.hike(s,{points:[{lat:1,lon:2},{lat:1.1,lon:2}],elapsed:60000,meters:i},{manualEncounters:[]});
  for(let i=0;i<60;i++)A.fish(s,129,{actualHeightM:1,code:'M'},false);
  assert.deepEqual(A.maps(s).map(r=>r.meters),Array.from({length:48},(_,i)=>51-i));
});
test('every combat move including TMs has readable English text',()=>{
  for(const m of Object.values(PokeEco.CombatData.MOVES))assert.ok(m.description?.length>10,m.id);
});
test('magnets only return items, preserve special sites, and one find yields only one treasure',()=>{
  const data=ids=>Object.fromEntries(ids.split(' ').map(id=>[id,{id,name:id}]));
  PokeEco.Data={ITEMS:data('sealed_find poke_ball great_ball ultra_ball'),TREASURES_BY_ID:data('ancient_scale nugget relic_coin mineral')};
  for(let n=0;n<100;n++){
    const drop=D.magnet(.75,()=>n/100);
    assert.ok(drop.item||drop.treasure);
    assert(!drop.encounter);
  }
  const s={bag:{sealed_find:1},treasures:{}};
  for(const move of ['dig','rock_smash']){
    assert.equal(D.uncover({type:'coins'},move,()=>0).item.id,'sealed_find');
    assert.equal(D.uncover({type:'encounter'},move,()=>0).type,'encounter');
  }
  assert.equal(D.clean(s,()=>.99).id,'ancient_scale');
  assert(!D.clean(s));
  assert.deepEqual(s.treasures,{ancient_scale:1});
});
