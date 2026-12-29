const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const name of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData','data/skyCalendar',
  'engine/storage','engine/missions','engine/combat','engine/worldApi','engine/fieldRules','engine/ecology',
  'engine/oak','engine/fieldJobs','engine/progression','data/kanto','engine/idleModes','engine/journey','engine/nests','engine/opening']) require('../js/'+name);
const {Ecology:E,WorldApi:W,Data,FieldRules:F,Journey:J,Oak}=PokeEco;
const mon=id=>Data.SPECIES_BY_ID[id];
const time=Date.UTC(2026,9,14,15);
const place={badges:0,biome:'park',osmTags:[],lat:-31,lon:-64,time:'day',weather:'clear',tempC:22};
const table=e=>E.computeSpawnTable({...place,...e},new Date(time)).rows;
const share=(rows,pred)=>rows.reduce((s,x)=>s+(pred(x.species)?x.percent:0),0);
test('all regional stages use valid wild species and preserve caps, late evolutions and egg exclusions',()=>{
  assert.equal(E.arrival.size,339);
  for(const [id,b] of E.arrival){
    assert(!F.blockedInWild(id)&&!mon(id).evolutionOnly);
    assert(b>=0&&b<=9);
  }
  assert.deepEqual(J.bands.map(b=>b[2]),[8,12,16,21,26,31,36,42,50]);
  for(const [id,min,baby] of [[25,5,172],[35,8,173],[39,5,174],[183,6,298]]){
    assert(F.eggOnly(baby)&&F.blockedInWild(baby));
    assert.equal(E.evolutionFloor(id),min);
    assert(E.eligibleWild(mon(id),place));
    assert(E.fieldLevel(mon(id),place,false,false,()=>0)>=min);
  }
  for(const id of [149,248])assert(!E.eligibleWild(mon(id),{badges:8}));
  assert(!E.eligibleWild(mon(143),{badges:2}));
  assert.equal(E.progressionWeight(mon(129),place),1);
  assert.equal(E.progressionWeight(mon(371),place),.0035);
  assert.equal(E.progressionWeight(mon(371),{...place,biome:'mountain',osmTags:['viewpoint']},2),.03);
  assert.equal(E.progressionWeight(mon(16),{badges:8}),.85);
  assert.equal(E.progressionWeight(mon(17),{badges:8}),.9*1.75);
  assert.equal(E.progressionWeight(mon(3),{badges:7}),1.5);
});
test('ordinary tables retain a diverse normalized pool and the holiday exception',()=>{
  for(const biome of ['park','city','saltwater','mountain','glacier','volcanic','cave','industrial']){
    for(const badges of [0,3,7,8]){
      const rows=table({biome,badges,osmTags:['power'],fieldEvent:{kind:'electric'}});
      assert(rows.length>3);
      assert(Math.abs(share(rows,()=>true)-100)<1e-6);
      assert(rows.every(x=>x.percent<=28.000001&&x.percent>0));
    }
  }
  const holiday=E.computeSpawnTable(place,new Date('2026-12-24T15:00Z'));
  assert.equal(Math.round(holiday.rows.find(x=>x.species.id===225).percent),20);
});
test('weather phenomena work before Brock, obey time and distance, and reserve dragons for Giovanni',()=>{
  const possible=e=>E.fieldEvents({...place,...e},new Date(time)).map(o=>o[0]);
  assert(possible({}).includes('bloom'));
  assert(!possible({weather:'rain'}).includes('bloom'));
  assert(possible({time:'night',humidity:82}).includes('fireflies'));
  assert(possible({biome:'beach',windGustKmh:32}).includes('upwelling'));
  assert(possible({biome:'forest',lastRainAt:time-60000}).includes('spores'));
  assert(!possible({biome:'forest',lastRainAt:time-7300000}).includes('spores'));
  assert(possible({thunderstorm:true}).includes('electric'));
  assert(!possible({badges:7,biome:'mountain'}).includes('dragons'));
  assert(possible({badges:8,biome:'mountain'}).includes('dragons'));
  const rows=table(place),ev=E.nextEvent(place,rows,time,0,()=>0);
  assert.equal(ev.kind,'outbreak');
  assert(E.eventActive(ev,place,time));
  assert(!E.eventActive(ev,{...place,lat:-30},time));
  assert(!E.eventActive(ev,place,ev.until));
  assert.equal(E.nextEvent(place,rows,time,time-5000000,()=>0),null);
  assert(share(table({fieldEvent:ev}),m=>m.id===ev.id)>share(rows,m=>m.id===ev.id));
  for(const id of Object.keys(E.phenomena))assert(Oak.phenomena[id==='bloom'?'pollination':id==='electric'?'electrical':id]);
  assert(!E.phenomena.congregation&&!E.phenomena.massEvolution);
});
test('power sites continuously attract Electric types, independent of thunderstorms',()=>{
  const tag=lat=>W.classifyOsmElements([{id:1,type:'node',lat,lon:-64,tags:{power:'substation'}}],-31,-64,'Test').osmTags;
  assert(tag(-31.0003).includes('power'));
  assert(!tag(-31.02).includes('power'));
  const pct=e=>share(table({biome:'city',...e}),s=>s.types.includes('Electric'));
  assert(pct({osmTags:['power']})>pct({})*2);
  assert(pct({fieldEvent:{kind:'electric'},thunderstorm:true})>pct({}));
});
test('tree encounters use the expanded pools, sleeping outcomes and only legal levels',()=>{
  assert.equal(new Set(E.treePools.cut.flat()).size,39);
  assert.equal(new Set(E.treePools.headbutt.flat()).size,50);
  for(const id of Object.values(E.treePools).flat(2))assert(!F.blockedInWild(id));
  assert(E.treeSleep(mon(287),place,()=>.79));
  assert(!E.treeSleep(mon(287),place,()=>.81));
  assert(E.treeSleep(mon(163),place,()=>.63));
  assert(!E.treeSleep(mon(163),{time:'night'},()=>.05));
  assert.equal(E.nestPick([10,371],0,()=>.8),10);
  assert.equal(E.nestPick([10,371],8,()=>.8),371);
});
test('rare migrations require the final badges, suitable terrain and legal group levels',()=>{
  const rows=[{species:mon(333)},{species:mon(371)}],roll=(badges,rng)=>E.migrationGroup({biome:'mountain',badges},rows,()=>rng);
  assert.equal(roll(6,0),null);
  assert.equal(roll(7,.13),null);
  assert.equal(roll(7,.05).evoId,334);
  assert.equal(roll(8,.02).evoId,372);
  assert.equal(roll(8,.24).evoId,334);
  assert.equal(roll(8,.26),null);
  const pair=E.migrationGroup({biome:'saltwater',badges:8},[{species:mon(226)}],()=>.1);
  assert.equal(pair.count,2);
  for(const [id,other] of [[79,90],[226,223],[311,312],[335,336],[313,314]]){
    assert.equal(E.companion(id,[{species:mon(other),weight:1}],()=>0),other);
    assert(!E.companion(id,[{species:mon(other),weight:1}],()=>.9));
  }
});

test('calendar visitors cross normal habitat, hours and badge restrictions without overriding exclusions',()=>{
  for(const badges of [0,8])for(const lat of [32,-32])for(const time of ['day','night'])for(const biome of ['city','forest','volcanic','mountain','glacier']){
    for(const astroEvent of ['Solstice (June)','Solstice (December)','Equinox (March)','Equinox (September)']){
      const rows=table({badges,lat,time,biome,astroEvent});
      const moon=share(rows,s=>s.id===337),sun=share(rows,s=>s.id===338);
      assert(moon>1 && sun>1 && moon+sun<13);
      if(astroEvent.startsWith('Solstice'))assert.equal(sun>moon,astroEvent.includes('June')===(lat>0));
      else assert(Math.abs(sun-moon)<1.5);
      assert(Math.abs(share(rows,()=>true)-100)<1e-6);
    }
  }
  const astroEvent='Equinox (March)';
  assert(!table({time:'day'}).some(r=>r.species.id===337));
  assert(!table({biome:'saltwater',onWater:true,astroEvent}).some(r=>r.reasons.join().includes('visiting beyond')));
  const old=mon(338).weightMult;
  try{
    mon(338).weightMult=0;
    assert(!table({astroEvent}).some(r=>r.species.id===338));
  }finally{mon(338).weightMult=old}
});

test('Fire shares rise through cool, warm and heatwave temperatures without the old 30°C cliff',()=>{
  const fire=sp=>sp.types.includes('Fire');
  for(const biome of ['city','park','forest','grassland','mountain','desert','volcanic']){
    for(const badges of [0,3,8]){
      let prev=0;
      for(const tempC of [0,4,5,10,12,13,20,21,22,23,24,25,27,29,30,30.01,31,32,35,40]){
        const rows=table({biome,badges,tempC});
        const current=share(rows,fire);
        assert(current>=prev-1e-6,[biome,badges,tempC,prev,current].join(' '));
        if(tempC===30.01)assert(current-prev<.1);
        assert(Math.abs(share(rows,()=>true)-100)<1e-6);
        prev=current;
      }
    }
  }
  assert.equal(share(table({biome:'glacier',tempC:38}),fire),0);
  assert(!table({biome:'city',tempC:40}).some(r=>[146,240,244,250].includes(r.species.id)));
});
