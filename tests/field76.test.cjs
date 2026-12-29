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
 const m=s.missions.active.find(m=>m.id===M.stripeStudy);
 assert(!L.claim(s,m.id,2));assert(L.claim(s,m.id,0));assert(!L.claim(s,m.id,0));
 M.recordEvent(s,'catch',{speciesId:16,types:['Normal']});
 const saved=JSON.parse(JSON.stringify(s));
 M.recordEvent(saved,'catch',{speciesId:16,types:['Normal']});
 assert.equal(saved.missions.active[0].progress.samples,1);
 for(const id of [16,16,19,20,21,39,52])M.recordEvent(s,'catch',{speciesId:id,types:['Normal']});
 assert.equal(m.progress.samples,6);assert(L.claim(s,m.id,1));
 for(const id of [1,2,3,43])M.recordEvent(s,'catch',{speciesId:id,types:['Grass']});
 assert(L.claim(s,m.id,2));
 M.recordWildCatch(s,{battled:true},D.SPECIES_BY_ID[19],env,false);
 assert(!m.progress.movement);
 for(let n=0;n<5;n++)M.recordWildCatch(s,{},D.SPECIES_BY_ID[19],env,false);
 assert(L.ready(s).some(r=>r.id===M.stripeStudy+'_3'));assert(L.claim(s,m.id,3));
 assert(!L.claim(s,m.id,3));assert.equal(s.bag.devon_scope,1);assert(!M.checkStripe(s));
});
test('Older Scope completions stay ready to claim',()=>{
 const s=S.createDefaultSave();s.started=true;
 const m=M.startMission(s,M.stripeStudy);delete m.stage;m.progress={stripe:1,samples:3};
 assert(M.isMissionComplete(m));assert(L.claim(s,m.id,3));assert.equal(s.bag.devon_scope,1);
});
test('Sleep study arrives once after two minutes, without touching Snorlax',()=>{
 const s=S.createDefaultSave();s.started=true;s.journey={count:2,seconds:400};
 assert(!M.checkSleep(s));s.journey={count:3,seconds:119};assert(!M.checkSleep(s));
 s.journey.seconds++;assert(M.checkSleep(s));assert(!M.checkSleep(s));
 assert(s.missions.active.some(m=>m.id===M.sleepStudy));
 assert(s.pokenavInbox.some(m=>m.id==='oak_sleep_study'&&m.body.includes('bridge')));
 assert(M.checkSleep({...s,missions:{active:[],completed:[]},bag:{poke_flute:1}})===false);
 assert(E.computeSpawnTable({...env,biome:'park',osmTags:['bridge']}).rows.some(r=>r.species.id===143&&r.percent>0));
});
test('Enraged odds and aquatic visitors',()=>{
 const s={bag:{old_rod:1}},e={speciesId:19};
 assert(F.enragedRoll(s,e,10,()=>.00499));assert(!F.enragedRoll(s,e,10,()=>.005));
 const pool=(tempC,shore=true,weather='clear')=>F.trainerPool({...env,tempC,weather},[],shore,true);
 assert.equal(pool(1).swimmer,pool(40).swimmer);
 assert(pool(10,true,'windy').sailor>pool(10).sailor);assert.equal(pool(10,false).sailor,0);
});
test('Ancient observations require live specimens and single claims, never transfers',()=>{
 const s=S.createDefaultSave(),J=PokeEco.FieldJobs;s.started=true;
 s.box=[{speciesId:139},{speciesId:141},{speciesId:346},{speciesId:348}];s.party=[];
 assert(!J.showAncient(s,139));s.fieldJobHistory={fossil_maniac:[{id:'fossil_maniac_20'}]};
 assert(!J.showAncient(s,142));let i=0;
 for(const m of s.box){
   assert(J.showAncient(s,m.speciesId));assert(!J.showAncient(s,m.speciesId));
   assert(L.claim(s,'ancient_notes',i));assert(!L.claim(s,'ancient_notes',i++));
 }
 assert.equal(s.box.length,4);assert.equal(s.bag.rare_candy,8);assert(!J.fossilStudy(s));
});
test('Smeargle accepts either direction with GPS drift, a gap, or a backtrack and waits before arrival',()=>{
 const at=m=>[0,m/111320],paths=[{points:[at(0),at(205)]},{points:[at(404),at(205)]}];
 const path=F.paintRoute(paths,at(183),()=>true);
 assert(path);
 assert(!F.paintRoute([{points:[at(0),at(205)]},{points:[at(404),at(225)]}],at(183),()=>true));
 assert(!F.paintRoute([{points:[at(0),at(180)]}],at(0),()=>true));
 for(const forward of [true,false]){
   const walk=forward?path:[...path].reverse(),s={paint:path};
   let finish;
   for(let i=0;i<walk.length;i+=3){
     if(i===18||i===21)continue;
     if(i===15)F.followPaint(s,walk[6]);
     finish=F.followPaint(s,[14/111320,walk[i][1]]);
     if(finish){
       assert.equal(finish,walk.at(-1));
       assert(i<walk.length-2);
       assert(PokeEco.WorldApi.haversineMeters(...finish,...walk[i])<=45);
       break;
     }
   }
   assert(finish);assert(s.paintDone);assert(!F.followPaint(s,walk.at(-1)));
 }
 const skip={paint:path};
 for(let i=0;i<80;i++)assert(!F.followPaint(skip,i%2?path[0]:path.at(-1)));
 assert(!skip.paintDone);
});
test('Paint route needs a single connected dry path and never enters the ordinary draw',()=>{
 const origin=[0,0],paths=[{points:[origin,[0,.00032],[0,.0038]]}];
 assert(!F.paintRoute(paths,origin,()=>null));
 assert(!F.paintRoute(paths,origin,(lat,lon)=>lon<.00025||lon>.00043));
 const route=F.paintRoute(paths,origin,()=>true);
 assert(PokeEco.WorldApi.haversineMeters(...route[0],...route.at(-1))>310);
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

test('Paint decorates the mapped route without changing its points or drifting between frames',()=>{
 require('../js/ui/paintTrail');
 const images=new Map(),layers=[];
 const map={addSource(){},hasImage:id=>images.has(id),addImage:(id,stamp)=>images.set(id,stamp),addLayer:l=>layers.push(l)};
 const {install,features}=PokeEco.PaintTrail;
 install(map);
 assert.equal(images.size,2);
 for(const {width,height,data} of images.values()){
   assert.equal(data.length,width*height*4);
   assert(data.includes(0)&&data.includes(255));
 }
 const path=[[35,10],[35.00001,10],[35.00002,10.00001],[35.00003,10.00001]];
 const updates=[],source={setData:data=>updates.push(data)};
 map.getSource=()=>source;
 PokeEco.PaintTrail.sync(map,{paint:path});
 PokeEco.PaintTrail.sync(map,{paint:path});
 PokeEco.PaintTrail.sync(map);
 assert.equal(updates.length,2);assert(!updates[1].features.length);
 const marks=features(path);
 assert.deepEqual(features(path),marks);
 assert.deepEqual(marks.filter(m=>m.properties.kind==='paint').map(m=>m.geometry.coordinates),
  path.slice(1).map((_,i)=>path.slice(i,i+2).map(([lat,lon])=>[lon,lat])));
 const daubs=marks.filter(m=>m.properties.kind==='daub');
 assert(daubs.length&&daubs.every(m=>images.has(m.properties.brush)&&Number.isFinite(m.properties.angle)));
 assert.equal(layers.at(-1).id,'eco-paint-flecks');
});

test('Smeargle trails require both reports after Blaine and honor completed saves',()=>{
 const s=S.createDefaultSave();s.started=true;PokeEco.Opening.attach(s,true);s.opening.stage='free';
 s.journey.count=6;s.journey.seconds=900;assert(!M.checkPaint(s));assert(!M.paintUnlocked(s));
 s.journey.count=7;s.journey.seconds=119;assert(!M.checkPaint(s));
 s.journey.seconds++;assert(M.checkPaint(s));assert(!M.checkPaint(s));
 for(const id of [1,1,10,13,19])M.recordWildCatch(s,{},D.SPECIES_BY_ID[id],env,false);
 assert(!L.claim(s,M.paintStudy,0));
 M.recordWildCatch(s,{},D.SPECIES_BY_ID[43],env,false);
 assert(L.claim(s,M.paintStudy,0));
 const saved=JSON.parse(JSON.stringify(s));
 for(let i=0;i<5;i++)M.recordWildCatch(saved,{battled:i===0},D.SPECIES_BY_ID[19],env,false);
 assert(!L.claim(saved,M.paintStudy,1));
 M.recordWildCatch(saved,{},D.SPECIES_BY_ID[19],env,false);
 assert(!M.paintUnlocked(saved));assert(L.claim(saved,M.paintStudy,1));
 assert(M.paintUnlocked(saved));assert(!M.checkPaint(saved));assert(!L.claim(saved,M.paintStudy,1));
 const late=S.createDefaultSave();late.started=true;late.journey={count:8,seconds:0};
 assert(M.checkPaint(late));
});
