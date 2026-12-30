const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = global;
for (const name of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData','data/skyCalendar',
  'data/pmd_anims_bundle','engine/pmdSprites','engine/storage','engine/missions','engine/combat',
  'engine/worldApi','engine/fieldRules','engine/ecology','engine/oak','engine/fieldJobs','engine/progression']) require('../js/'+name);
const { Data, Combat, CombatData, Ecology, FieldRules, Oak, Missions, Storage, PmdSprites } = PokeEco;
const byId=Data.SPECIES_BY_ID;
const env={biome:'park',weather:'clear',time:'day',lat:39,lon:-79};
const mon=(id,extra={})=>({...Ecology.createStarterPokemon(id,env),isStarter:false,...extra});
function exists(file) {
  assert.ok(fs.statSync(path.join(__dirname,'..',file)).size>0,file);
}

test('386 unique species with all battle views, playable moves, field sheets and cries',()=>{
  assert.equal(Data.SPECIES_LIST.length,386);
  for (let id=152;id<=386;id++) {
    const sp=byId[id];
    assert.ok(sp.name && sp.genus && sp.types.length && sp.abilities.length);
    assert.deepEqual(CombatData.BASE_STATS[id],Object.values(sp.stats));
    assert.ok(CombatData.getLevelUpMoves(sp,5).some(m=>CombatData.MOVES[m.id].power>0),sp.name);
    assert.ok(Oak.where(sp,[]).join('').includes(sp.name));
    for (const variant of ['latest','legacy']) exists('assets/cries/'+variant+'/'+id+'.ogg');
    for (const shiny of [true,false]) {
      exists(Data.getFallbackSpriteUrl(id,shiny));
      for (const back of [true,false]) exists(Data.getGen5AnimatedUrl(id,shiny,back));
      for (const prefs of [['Walk'],['Idle'],['Sleep'],['Hop','Idle'],PmdSprites.OVERHEAD_FLIGHT_ANIMS[id]].filter(Boolean)) {
        exists(PmdSprites.getSheetUrl(id,PmdSprites.resolveAnimSpec(id,prefs).fileAnimName,shiny));
      }
    }
  }
  assert.deepEqual([1,2,3].map(g=>Oak.search('',g).length),[151,100,135]);
});

test('Caretaker has a complete multiframe Hop sheet for every field form and shiny variant',()=>{
  for(const id of Object.keys(PokeEco.PmdAnimsBundle)){
    const hop=PmdSprites.resolveAnimSpec(id,['Hop']);
    assert.equal(hop.animName,'Hop',id);
    assert.ok(hop.durations.length>1 && hop.totalMs>0,id);
    for(const shiny of [false,true]){
      const file=PmdSprites.getSheetUrl(id,hop.fileAnimName,shiny);
      const png=fs.readFileSync(path.join(__dirname,'..',file));
      assert.equal(png.readUInt32BE(16),hop.w*hop.durations.length,file);
      assert.equal(png.readUInt32BE(20)%hop.h,0,file);
    }
  }
});

test('360 habitat scenarios cover exactly the 200 wild additions and their migrations',()=>{
  const wild=new Set(), migration=new Set();
  for(const biome of Object.keys(Ecology.BIOME_META))
    for(const time of ['day','night','dawn','dusk'])
      for(const weather of ['rain','clear','snow','windy','fog','cloudy']){
        const local={...env,biome,time,weather,tempC:weather==='snow'?-3:22,osmTags:biome==='cave'?['ruins']:[],elevationM:biome==='mountain'?4000:100};
        const {rows,totalWeight}=Ecology.computeSpawnTable(local);
        assert.ok(Number.isFinite(totalWeight)&&totalWeight>0);
        for (const {species:s} of rows) {
          assert.ok(!FieldRules.reserved(s.id) && !s.evolutionOnly && !s.traits.includes('fossil_revival_only'));
          if (s.id>151) wild.add(s.id);
        }
        for(const m of Ecology.migrationCandidates(rows,local)){
          migration.add(m.speciesId);
          if(m.evoId) migration.add(m.evoId);
        }
      }
  assert.equal(wild.size,200);
  for(const id of [235,290,291,292])assert.ok(!wild.has(id)&&FieldRules.blockedInWild(id));
  assert.ok(wild.has(352));
  assert.ok(Ecology.createSpecialEncounter(352,env));
  assert.equal(FieldRules.paused(352),false);
  assert.equal(byId[352].name,'Kecleon');
  for(const id of Data.hooks['Baby egg']) {
    assert.equal(wild.has(id),false);
    for(const mode of ['Idle visitor','Companion']) assert.ok(!Data.hooks[mode].includes(id));
    assert.ok(!migration.has(id));
    assert.equal(Ecology.createSpecialEncounter(id,env),null);
    assert.match(Oak.where(byId[id],[]).join(' '),/Egg/);
    assert.equal(FieldRules.reserved(id),false);
  }
  for(const k of ['Water migration','Flying migration','Land migration'])
    for(const id of Data.hooks[k]) assert.ok(migration.has(id),byId[id].name);
  for(const k of ['Star only','Evolution only','Fossil research'])
    for(const id of Data.hooks[k]) assert.equal(Ecology.createSpecialEncounter(id,env),null);
  for (const [biome,blocked] of [['freshwater',[319,320,321,369]],['saltwater',[318,339,349]],['glacier',[339,349]]]) {
    const rows=Ecology.computeSpawnTable({...env,biome}).rows;
    assert.ok(!rows.some(r=>blocked.includes(r.species.id)));
  }
});

test('Delibird visits on three local Christmas dates, including summer, and spares caves and open water',()=>{
  const share=(stamp,off,biome='city',tempC=34)=>{
    const table=Ecology.computeSpawnTable({...env,biome,lat:-31,weather:'clear',tempC,utcOffsetSec:off},new Date(stamp));
    assert.ok(Math.abs(table.rows.reduce((sum,r)=>sum+r.percent,0)-100)<1e-6);
    const bird=table.rows.find(r=>r.species.id===225);
    return bird?.reasons.some(reason=>reason.startsWith('Christmas deliveries'))?bird.percent:0;
  };
  for(const day of [24,25,26]){
    for(const biome of ['city','park','mountain','glacier'])
      assert.ok(Math.abs(share('2026-12-'+day+'T12:00Z',0,biome,biome==='glacier'?-7:34)-20)<1e-6);
    for(const biome of ['cave','freshwater','saltwater']) assert.equal(share('2026-12-'+day+'T12:00Z',0,biome),0);
  }
  assert.equal(share('2026-12-24T01:00Z',-7200),0);
  assert.equal(share('2026-12-26T23:30Z',7200),0);
  assert.equal(share('2026-12-27T12:00Z',0),0);
  assert.ok(Math.abs(share('2026-12-26T00:30Z',-7200)-20)<1e-6);
});

test('Warm Delibird sightings are capped and cannot create a migration outside Christmas',()=>{
  const local={...env,biome:'mountain',elevationM:2600,tempC:18,utcOffsetSec:0};
  const table=overrides=>Ecology.computeSpawnTable({...local,...overrides},new Date('2026-12-27T12:00Z')).rows;
  const bird=rows=>rows.find(r=>r.species.id===225);
  const warm=table({});
  assert.ok(bird(warm).percent<=.02000001 && bird(warm).percent>0);
  assert.ok(!Ecology.migrationCandidates(warm,local).some(m=>m.speciesId===225));
  for(const weather of [{weather:'snow'},{tempC:0},{lat:-62},{lat:60}]){
    assert.ok(!bird(table(weather)).noMigration);
    assert.ok(Ecology.migrationCandidates(table(weather),{...local,...weather}).some(m=>m.speciesId===225));
  }
});

test('every incoming evolution branch has a target, method, item data and an Oak hint',()=>{
  for(const [id,rules] of Object.entries(PokeEco.Regions.rules)){
    for(const rule of rules){
      assert.ok(byId[rule.to]);
      assert.ok(Ecology.evolutionClues(byId[rule.to]).join(' ').includes(byId[id].name));
      for(const item of [rule.held,rule.item,rule.stone && rule.stone+'_stone'].filter(Boolean)) {
        assert.ok(Data.ITEMS[item]);
        assert.ok(!PokeEco.Progression.stock[item]);
      }
    }
  }
  const ready=(m,local=env)=>Ecology.getEvolutionOptions(m,{},local).filter(o=>o.ready).map(o=>o.toId);
  const eevee=mon(133,{friendship:220});
  assert.deepEqual(ready(eevee),[196]);
  assert.deepEqual(ready(eevee,{...env,time:'night'}),[197]);
  for(const [nature,id] of [['Lonely',106],['Bold',107],['Hardy',237]])
    assert.deepEqual(ready(mon(236,{nature,level:20})),[id]);
  const worm=mon(265,{level:7});
  assert.equal(ready(worm).length,1);
  assert.deepEqual(ready(JSON.parse(JSON.stringify(worm))),ready(worm));
});

test('held trades require both items, consume once and never spend on invalid attempts',()=>{
  for(const [from,to,item] of [[61,186,'kings_rock'],[79,199,'kings_rock'],[95,208,'metal_coat'],[123,212,'metal_coat'],
    [117,230,'dragon_scale'],[137,233,'up_grade'],[366,367,'deep_sea_tooth'],[366,368,'deep_sea_scale']]){
    const m=mon(from),bag={linking_cord:2};
    const evolve=()=>Ecology.evolvePokemonInstance(m,to,bag,'linking_cord');
    assert.equal(evolve(),null);
    assert.equal(bag.linking_cord,2);
    m.heldItem=item;
    assert.equal(evolve().toId,to);
    assert.equal(m.heldItem,null);
    assert.equal(evolve(),null);
    assert.equal(bag.linking_cord,1);
  }
});

test('Nincada only grants one one-HP Shedinja with an open party slot and a regular ball',()=>{
  for(const [count,balls,bonus] of [[6,1,0],[1,0,0],[5,2,1]]){
    const save=Storage.createDefaultSave(),m=mon(290,{level:20});
    save.party=[m,...Array.from({length:count-1},()=>mon(25))];
    save.bag.poke_ball=balls;
    const evolve=()=>Ecology.evolvePokemonInstance(m,291,save.bag,null,save,env);
    assert.equal(evolve().toId,291);
    assert.equal(evolve(),null);
    assert.equal(save.party.length,count+bonus);
    assert.equal(save.bag.poke_ball,balls-bonus);
    if(bonus) {
      const shell=save.party.at(-1);
      assert.ok(save.pokedex[292].caught && shell.speciesId===292);
      shell.level=75;
      Combat.healPokemonFull(shell);
      assert.equal(shell.maxHp,1);
      const attacker=Combat.createBattleUnit(mon(4,{level:50}),true);
      const defender=Combat.createBattleUnit(shell,false);
      Combat.executeSingleAction(attacker,defender,{id:'water_gun',pp:10});
      assert.equal(shell.hp,1);
      Combat.executeSingleAction(attacker,defender,{id:'ember',pp:10});
      assert.equal(shell.hp,0);
    }
  }
});

test('Forecast changes one species, with four battle and ground forms and one research reward',()=>{
  const state=Storage.createDefaultSave();state.started=true;
  for(const [weather,type] of [['cloudy','Normal'],['rain','Water'],['snow','Ice'],['clear','Fire']]){
    const s=Data.weatherSpecies(351,{...env,weather});
    assert.deepEqual(s.types,[type]);
    assert.equal(s.id,351);
    for (const shiny of [false,true]) {
      for(const back of [false,true]) exists(Data.getGen5AnimatedUrl(351,shiny,back,s.form));
      exists(PmdSprites.getSheetUrl(s.fieldId||351,'Walk',shiny));
    }
    Missions.observeCastform(state,s);
    for(const m of state.pokenavInbox)if(m.starts)PokeEco.Progression.openMission(state,m);
    assert.equal(Missions.observeCastform(state,s),false);
  }
  assert.equal(state.missions.active.length,1);
  assert.equal(Missions.claimMissionReward(state,Missions.forecastStudy,'sun_stone').reward.items.sun_stone,1);
  assert.equal(Missions.claimMissionReward(state,Missions.forecastStudy),null);
  assert.equal(Missions.observeCastform(state,byId[351]),false);
  assert.deepEqual(byId[351].types,['Normal']);
});

test('older trainers keep starters, equipment, PC identifiers and egg contents across a save cycle',()=>{
  const trainer=Storage.createDefaultSave();
  trainer.started=true;
  trainer.party=[mon(25,{isStarter:true})];
  trainer.box=[mon(133)];
  trainer.bag.super_rod=1;
  trainer.eggs=[{speciesId:37,hatchAt:1234}];
  trainer.pokedex[25]={caught:true,count:1};
  let raw=JSON.stringify(trainer);
  global.localStorage={getItem:()=>raw,setItem:(_,v)=>{raw=v}};
  try {
    const s=Storage.load();
    s.box.push(mon(252));
    Storage.save(s);
    const restored=Storage.load();
    assert.equal(restored.party[0].uid,trainer.party[0].uid);
    assert.equal(restored.box[0].uid,trainer.box[0].uid);
    assert.equal(restored.box[1].speciesId,252);
    assert.equal(restored.bag.super_rod,1);
    assert.equal(restored.eggs[0].speciesId,37);
    assert.ok(restored.pokedex[25].caught);
  } finally {delete global.localStorage}
});

test('new eggs favor babies without changing the three hatch timers', t => {
  const babies = new Set([172,173,174,175,236,238,239,240,298,360]);
  const timers = {4:0,10:0,24:0};
  let babyCount = 0;
  const roll = t.mock.method(Math, 'random', () => 0);
  for (let i=0; i<100; i++) {
    roll.mock.mockImplementationOnce(() => (i+.5)/100);
    const egg = Ecology.createRandomEgg(env);
    timers[egg.totalHours]++;
    if (babies.has(egg.speciesId)) babyCount++;
  }
  assert.equal(babyCount,60);
  assert.deepEqual(timers,{4:65,10:30,24:5});
});

test('species yields, trainer bonus, level bars and catch rewards',()=>{
  for(const sp of Data.SPECIES_LIST) {
    const target={speciesId:sp.id,level:20};
    const expected=Math.round(1.35*Math.round(sp.baseXp*20/9.5*1.2));
    assert.equal(Combat.calculateVictoryXp(target,false),expected,sp.name);
    assert.equal(Combat.calculateVictoryXp(target,true),Math.round(expected*1.5),sp.name);
  }
  for(let l=1;l<100;l++) assert.equal(Ecology.xpForNextLevel(l),2*((l+1)**3-l**3));
  const gain=(level,options)=>Ecology.awardSharedCatchXp([],{level,speciesId:19},null,options).gained;
  assert.deepEqual([20,40,60,100].map(l=>gain(l)),[31,43,84,165]);
  assert.equal(gain(60,{firstThrow:true,isNew:true,throwGrade:'EXCELLENT'}),151);
});
test('legacy XP moves once, retaining levels, owned Kecleon, daycare and delayed messages',()=>{
  const old=global.localStorage;
  const store=new Map();
  global.localStorage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)};
  try {
    const state=Storage.createDefaultSave();
    delete state.xpCurve;
    const member=(uid)=>({uid,level:20,xp:1737,speciesId:352});
    state.party=[member('lead')]; state.box=[member('pc')];
    state.caretakerStay={mon:member('care'),trainingXp:1368};
    state.pokedex[352]={seen:true,caught:true};
    state.pendingContacts=[{id:'met_hiker',sender:'Hiker',body:'Hi',due:0,afterFarewell:'visitor'}];
    assert.equal(PokeEco.Progression.deliverContacts(state,Date.now()+100000),false);
    const start=Date.now();
    const migrated=Storage.importJson(JSON.stringify(state));
    Storage.save(migrated);
    const saved=Storage.load();
    for (const m of [saved.party[0],saved.box[0],saved.caretakerStay.mon]) {
      assert.equal(m.level,20);
      assert.equal(m.xp,1261);
      assert.equal(m.speciesId,352);
    }
    assert.ok(saved.pokedex[352].caught);
    assert.equal(saved.caretakerStay.trainingXp,1368);
    assert.equal(PokeEco.Progression.deliverContacts(saved,start+29999),false);
    assert.equal(PokeEco.Progression.deliverContacts(saved,Date.now()+30001),true);
    assert.equal(PokeEco.Progression.deliverContacts(saved,Date.now()+30002),false);
  } finally { global.localStorage=old; }
});

test('Field activity selects a real sheet in the correct palette for every form',()=>{
  for(const id of Object.keys(PokeEco.PmdAnimsBundle)){
    for(const shiny of [false,true]){
      const spec=PmdSprites.resolveAnimSpec(id,['Eat','Idle','Walk'],shiny);
      const file=PmdSprites.getSheetUrl(id,spec.fileAnimName,shiny);
      const png=fs.readFileSync(path.join(__dirname,'..',file));
      assert.equal(png.readUInt32BE(16),spec.w*spec.durations.length,file);
      assert.equal(png.readUInt32BE(20)%spec.h,0,file);
    }
  }
});
