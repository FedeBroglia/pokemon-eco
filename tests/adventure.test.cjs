const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window=global;
for (const module of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData',
  'engine/storage','engine/combat','engine/ecology','engine/fieldReturn','engine/fieldJobs','engine/progression',
  'ui/battleMotion','ui/fieldMoves']) require('../js/'+module+'.js');
const {FieldReturn,FieldMoves,Ecology,Progression,Data,battleMotion}=PokeEco;

test('rolls use elapsed minutes once, with five minutes maximum',()=>{
  const base=900000;
  for (const [away,n] of [[0,0],[19000,0],[59999,0],[60000,1],[129000,2],[9999999,5]]) {
    const now=base+away;
    const arrival=PokeEco.arrivals(base,now);
    assert.equal(arrival.count,n);
    assert.equal(PokeEco.arrivals(arrival.cursor,now).count,0);
    assert.equal(now-arrival.cursor,away%60000);
  }
});

test('one report follows one individual through evolution, even with two identical Eevee',()=>{
  const s=PokeEco.Storage.createDefaultSave();
  s.started=true;
  s.party=['left','right'].map(uid=>({speciesId:133,uid,friendship:80,level:20}));
  s.bag.water_stone=2;
  const scan=()=>Progression.reportEvolutions(s,{time:'day'});
  scan();
  const a=s.party[0];
  assert.ok(Ecology.evolvePokemonInstance(a,134,s.bag,'water_stone'));
  Progression.completeEvolution(s,a,133,134);
  scan();
  const old=s.pokenavInbox.find(m=>m.monUid==='left');
  assert.ok(old.read && !old.evolutionReport);
  assert.equal(old.completedEvolution.toId,134);
  assert.ok(s.pokenavInbox.some(m=>m.monUid==='right' && m.evolutionReport));
  assert.equal(s.bag.water_stone,1);
  const newSave=JSON.parse(JSON.stringify(s));
  Progression.reportEvolutions(newSave,{time:'day'});
  assert.equal(newSave.pokenavInbox.filter(m=>m.completedEvolution).length,1);
});

test('an already eligible next stage gets a separate active card',()=>{
  const s=PokeEco.Storage.createDefaultSave();
  s.started=true;
  const m={speciesId:1,level:36,uid:'plant'};
  s.party=[m];
  Progression.reportEvolutions(s,{});
  assert.ok(Ecology.evolvePokemonInstance(m,2,s.bag));
  Progression.completeEvolution(s,m,1,2);
  Progression.reportEvolutions(s,{});
  assert.ok(s.pokenavInbox.some(msg=>msg.completedEvolution));
  assert.ok(s.pokenavInbox.some(msg=>msg.evolutionReport));
  assert.deepEqual(m.evolutionNotice,[3]);
});

test('learners use their individual daily charges without borrowing from the PC',()=>{
  const cut=FieldMoves.moves.cut_bush;
  const member=(uid,friendship)=>({uid,friendship,speciesId:Data.FIELD_MOVE_LEARNERS.cut[0]});
  const first=member('first',0),other=member('second',100),box=member('PC',255);
  const daily={fieldUses:{}};
  assert.equal(FieldMoves.remaining(first,cut,daily),1);
  assert.equal(FieldMoves.remaining(other,cut,daily),2);
  assert.equal(FieldMoves.remaining(box,cut,daily),3);
  FieldMoves.spend(first,cut,daily);
  assert.equal(FieldMoves.pick([first,other],first,cut,daily),other);
  assert.equal(FieldMoves.pick([first,other],box,cut,daily),other);
  assert.equal(FieldMoves.pick([],box,cut,daily),null);
  assert.equal(FieldMoves.remaining(first,cut,daily),0);
  assert.equal(FieldMoves.remaining(first,cut,{}),1);
});

test('wild evolution ancestry separates early insects, stone users and late dragons',()=>{
  for (const [id,min] of [[12,10],[267,10],[59,24],[91,24],[272,30],[65,30],[149,55]]) {
    assert.equal(Ecology.evolutionFloor(id),min,Data.SPECIES_BY_ID[id].name);
  }
});

test('special introductions combine traits and skip average individuals',()=>{
  assert.deepEqual(battleMotion.traits({size:{code:'M'}}),[]);
  for(const code of ['XS','XXS','XL','XXL','TINY ★','HUGE ★'])
    assert.equal(battleMotion.traits({shiny:true,size:{code}},true).length,2);
});

test('only meaningful rare sightings alert the partner',()=>{
  const signal=(tier,chance,natural=true,shiny=false)=>FieldReturn.rareSignal(
    {species:{rarityTier:tier},spawnPercent:chance,shiny},natural);
  assert.ok(signal('rare',.3));
  assert.ok(!signal('rare',.31));
  assert.ok(!signal('common',.01));
  assert.ok(!signal('rare',.02,false));
  assert.ok(signal('ultra_rare',2));
  assert.ok(signal('common',25,false,true));
});

test('good casts reduce empty hooks without bypassing them',()=>{
  const random=Math.random;
  try {
    Math.random=()=>.12;
    assert.equal(Ecology.rollFishingOutcome('old_rod',{},0).type,'nothing');
    assert.notEqual(Ecology.rollFishingOutcome('old_rod',{},1).type,'nothing');
    Math.random=()=>.01;
    assert.notEqual(Ecology.rollFishingOutcome('old_rod',{},1).type,'nothing');
  } finally {Math.random=random;}
});

test('leaders alone get no label, while individual size affects both battle sprites',()=>{
  assert.deepEqual(battleMotion.traits({size:{code:'M'}},true),[]);
  const sp=Data.SPECIES_BY_ID[133];
  const mon=PokeEco.Combat.createWildBattleMon({speciesId:133,level:7,size:{code:'XL'}});
  assert.equal(mon.sizeCode,'XL');
  for(const back of [true,false]){
    const sizes=['TINY ★','XXS','XS','M','XL','XXL','HUGE ★'].map(code=>battleMotion.spriteScale(sp,code,back));
    assert.ok(sizes.slice(1).every((x,i)=>x>sizes[i]));
  }
});
