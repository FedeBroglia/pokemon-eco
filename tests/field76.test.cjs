const test=require('node:test'), assert=require('node:assert/strict');
global.window=global;for(const name of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData','data/skyCalendar','engine/storage','engine/missions','engine/combat','engine/worldApi','engine/fieldRules','engine/ecology','engine/oak','engine/fieldJobs','engine/progression','data/kanto','engine/idleModes','engine/journey','engine/nests','engine/opening','engine/grass','engine/gbaAssets','engine/missionLog'])require('../js/'+name);const {Kanto:k,Ecology:E,Data:D}=PokeEco;
const {Abilities:A,Combat:C,FieldRules:F,Missions:M,MissionLog:L,Storage:S}=PokeEco;
const unit=(id,ability,level=30)=>C.createBattleUnit({speciesId:id,level,ability},true);
const hit=(a,d,id,fx={})=>C.executeSingleAction(a,d,{id,pp:8},fx);
function fixed(value,fn){const rng=Math.random;try{Math.random=()=>value;return fn()}finally{Math.random=rng}}
const env={biome:'forest',badges:0,weather:'clear',movement:'walking',time:'day',tempC:22,osmTags:[]};
test('Stripe sighting persists before Sabrina and the scope is a single claim',()=>{
 const s=S.createDefaultSave();s.started=true;PokeEco.Opening.attach(s,true);s.opening.stage='free';
 assert(E.computeSpawnTable(env).rows.some(r=>r.species.id===352));
 s.sawStripe=true;s.journey.count=5;assert(!M.checkStripe(s));
 s.journey.count=6;assert(M.checkStripe(s));assert(!M.checkStripe(s));
 for(let i=0;i<3;i++)M.recordEvent(s,'catch',{types:['Normal']});
 assert(L.ready(s).some(r=>r.id===M.stripeStudy));assert(L.claim(s,M.stripeStudy));
 assert(!L.claim(s,M.stripeStudy));assert.equal(s.bag.devon_scope,1);assert(!M.checkStripe(s));
});
test('Paint route needs a single connected dry path and never enters the ordinary draw',()=>{
 const origin=[0,0],paths=[{points:[origin,[0,.00032],[0,.00065]]}];
 assert(!F.paintRoute(paths,origin,()=>null));
 assert(!F.paintRoute(paths,origin,(lat,lon)=>lon<.00025||lon>.00043));
 assert(F.paintRoute(paths,origin,()=>true).length>=12);
 assert(!F.paintRoute(paths.map(p=>({points:p.points.slice(0,2)})),origin,()=>true));
 assert(F.blockedInWild(235));assert.equal(E.createSpecialEncounter(235,env,'paint','paint').fieldSource,'paint');
});
test('Only Excellent reels remove misses with each rod and bait choice',()=>{
 for(const rod of ['old_rod','good_rod','super_rod'])for(const chefBait of [true,false]){
   fixed(0,()=>assert.equal(E.rollFishingOutcome(rod,{...env,chefBait},.78).type,'nothing'));
   for(let i=0;i<200;i++){
     const r=E.rollFishingOutcome(rod,{...env,chefBait,biome:'freshwater'},.79);
     assert.notEqual(r.type,'nothing');if(chefBait||r.type==='encounter')assert(r.encounter);
   }
 }
});
test('Restoration level and post-research fossils are independent of badge level',()=>{
 const s={fieldJobHistory:{fossil_maniac:[{id:'fossil_maniac_19'}]}};
 for(const it of D.FOSSILS)assert.equal(E.createRevivedFossilPokemon(it.revivesTo,env).level,5);
 fixed(.01,()=>{
  const rolls=()=>[E.rollDigOutcome(env,null,s),E.rollRockSmashOutcome(env,s)];
  assert(rolls().every(x=>x.type==='coins'));
  s.fieldJobHistory.fossil_maniac.push({id:'fossil_maniac_20'});
  assert(rolls().every(x=>x.item?.category==='fossil'&&x.qty===1));
 });
});
test('Regional visitors, affinity and weighted Fishermen keep other options',()=>{
 assert.equal(E.companion(52,[],()=>0),202);assert.equal(E.companion(202,[],()=>0),52);
 const pool=(time,localHour)=>F.trainerPool({...env,time,localHour},[],true,true);
 for(const t of ['dawn','night','dusk','day']){
   const p=pool(t,7);assert(p.fisherman>pool('day',12).fisherman);assert(p.swimmer>0);
   assert(Math.abs(Object.values(p).reduce((a,b)=>a+b,0)-1)<1e-6);
 }
 const table=E.computeSpawnTable({...env,osmTags:['botanical'],recentActivities:{harvest:Date.now()}});
 assert(table.rows.some(r=>r.reasons.some(t=>t.startsWith('Botanical garden'))&&r.reasons.some(t=>t.startsWith('Recent activity'))));
});
test('Weather, speed and entry effects expire without editing the map or party species',()=>{
 const p=unit(7,'Drizzle'),f=unit(25,'Swift Swim (Hidden)'),b={playerUnit:p,foeUnit:f};
 const before=C.getEffectiveSpeed(f);A.enter(b,env);assert.equal(C.getEffectiveSpeed(f),2*before);
 for(let i=0;i<5;i++)C.finishTurn(p,f);
 assert.equal(C.getEffectiveSpeed(f),before);assert.equal(env.weather,'clear');
 p.mon.ability='Intimidate';f.mon.ability='Defiant';A.enter(b,env,p);assert.equal(f.stages.atk,1);
 p.mon.ability='Neutralizing Gas';assert(!A.has(f,'Defiant'));
 p.mon.ability='Trace';A.enter(b,env,p);assert(A.has(p,'Defiant'));assert.equal(p.mon.ability,'Trace');
});
test('Status reflection, pressure, disabled attacks and switching',()=>fixed(.2,()=>{
 const p=unit(25,'Static'),f=unit(1,'Magic Bounce');
 hit(p,f,'sleep_powder');assert.equal(p.mon.status,'SLP');p.mon.status=null;
 const m={id:'scratch',pp:3};f.mon.ability='Pressure';C.executeSingleAction(p,f,m);assert.equal(m.pp,1);
 p.mon.moves=[m];p.disabled='scratch';assert.equal(C.actionSlots(p)[0].id,'struggle');
 f.mon.ability='Arena Trap';assert(A.trapped(p,f));p.mon.ability='Levitate';assert(!A.trapped(p,f));
 p.mon.status='BRN';p.mon.ability='Natural Cure';A.leave(p);assert(!p.mon.status);
}));
test('Absorption, immunities, Sturdy, gas and Mold Breaker are reflected in damage',()=>fixed(.2,()=>{
 const a=unit(6,'Blaze',80),d=unit(1,'Water Absorb',10);d.mon.hp=2;
 hit(a,d,'water_gun');assert(d.mon.hp>2);
 d.mon.ability='Sturdy';d.mon.hp=d.mon.maxHp;hit(a,d,'flamethrower');assert.equal(d.mon.hp,1);
 d.mon.hp=d.mon.maxHp;a.mon.ability='Mold Breaker';hit(a,d,'flamethrower');assert.equal(d.mon.hp,0);
 const shed=unit(292,'Wonder Guard');assert.equal(C.attackEffect('Water',shed),0);assert(C.attackEffect('Water',shed,a)>0);
}));
test('Battle-wide smoke check covers every ability in the current species data',()=>{
 const list=new Set(D.SPECIES_LIST.flatMap(s=>s.abilities.map(a=>a.name)));
 assert.equal(list.size,151);
 for(const name of list){
   const p=unit(25,name),f=unit(1,'Overgrow');A.enter({playerUnit:p,foeUnit:f},env);
   hit(p,f,'quick_attack');hit(f,p,'vine_whip');C.finishTurn(p,f);
   assert([p,f].every(u=>u.mon.hp>=0&&u.mon.hp<=u.mon.maxHp&&Number.isFinite(C.getEffectiveSpeed(u))),name);
 }
});
test('Field anger is temporary and calms only on a win, once per spawn',()=>{
 const save={bag:{}},e={speciesId:19,level:7};
 assert(!F.enragedRoll(save,e,100,()=>0));
 save.bag.old_rod=1;assert(F.enragedRoll(save,e,100,()=>0));
 e.rage='field';const m=C.createWildBattleMon(e);
 assert(!F.calm(save,e,100));m.hp=0;
 assert(F.calm(save,e,100));assert.equal(m.hp,Math.ceil(m.maxHp/4));assert(!e.rage);
 assert(!F.calm(save,e,200));assert.equal(save.calmSpawnUntil,300100);
 assert(!F.enragedRoll(save,e,900099,()=>0));assert(F.enragedRoll(save,e,900100,()=>0));
});
test('Power, ability prevention, held berries and temporary battle effects',()=>fixed(.2,()=>{
 const p=unit(107,'Iron Fist'),f=unit(1,'Thick Fat'),b={playerUnit:p,foeUnit:f};
 A.enter(b,env);
 assert.equal(A.damage(p,f,PokeEco.CombatData.MOVES.fire_punch,2),.6);
 f.mon.ability='Damp';hit(p,f,'explosion');assert.equal(p.mon.hp,p.mon.maxHp);
 f.mon.ability='Suction Cups';let fx={};hit(p,f,'roar',fx);assert(!fx.roar);
 f.mon.ability='Unnerve';p.item=p.mon.heldItem='golden_berry';p.mon.hp=2;
 C.finishTurn(p,f);assert.equal(p.mon.hp,2);
 f.mon.ability='Truant';C.finishTurn(p,f);assert(p.mon.hp>2);assert(!p.mon.heldItem);
 f.mon.ability='Static';hit(f,p,'reflect');assert.equal(f.screen,5);
 p.mon.ability='Infiltrator';assert.equal(A.damage(p,f,PokeEco.CombatData.MOVES.tackle,1),1);
}));
test('All battle moves resolve against all 151 ability names without invalid HP',()=>fixed(.2,()=>{
 const names=new Set(D.SPECIES_LIST.flatMap(s=>s.abilities.map(a=>a.name)));
 for(const ability of names)for(const id of Object.keys(PokeEco.CombatData.MOVES)){
   const p=unit(19,ability),f=unit(25,ability);
   A.enter({playerUnit:p,foeUnit:f},env);
   if(id==='struggle')p.mon.moves.forEach(m=>m.pp=0);
   hit(p,f,id);C.finishTurn(p,f);
   assert([p,f].every(u=>Number.isInteger(u.mon.hp)&&u.mon.hp>=0&&u.mon.hp<=u.mon.maxHp),ability+' '+id);
 }
}));
