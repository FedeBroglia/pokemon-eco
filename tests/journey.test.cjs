const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;for(const name of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData','data/skyCalendar','engine/storage','engine/missions','engine/combat','engine/worldApi','engine/fieldRules','engine/ecology','engine/oak','engine/fieldJobs','engine/progression']) require('../js/'+name);
const {Data,Ecology:E,Combat}=PokeEco;
require('../js/engine/journey.js');
require('../js/engine/nests.js');
const {Journey:J,Nests:N,Missions:M,FieldJobs:F,Progression:P}=PokeEco;
function trainer(){
  const s=PokeEco.Storage.createDefaultSave();
  s.started=true;s.battleKit=true;
  for(const id of [1,4,7,16,19])s.pokedex[id]={caught:true};
  s.party=[E.createStarterPokemon(1,{})];s.partnerUid=s.party[0].uid;
  return s;
}
  function receive(s){for(const m of s.pokenavInbox)if(m.starts)P.openMission(s,m);}
test('Eight gyms require active minutes, fresh travel goals, training and unique wins',()=>{
  const s=trainer(),j=J.init(s);
  s.activeIdleSession={};J.tick(s,4000);assert.equal(j.seconds,0);
  delete s.activeIdleSession;
  for(let n=0;n<8;n++){
    j.seconds=n?3598:598;
    assert.equal(J.tick(s,1),false);
    if(n){
      for(let i=0;i<3;i++)J.record(s,'wild');
      J.record(s,'field','same');J.record(s,'field','same');
      assert(!J.tick(s,1));
      J.record(s,'field','other');
    }
    assert(J.tick(s,1));
    assert.equal(J.view(s).match.intro,true);
    assert(J.greet(s,J.view(s).match));
    receive(s);
    for(const student of J.leaders[n][4]){
      if(!n){
        assert.equal(J.view(s).match,undefined);
        if(!j.trainee)J.record(s,'wild');
        else {
          J.record(s,'level');
          assert.equal(J.view(s).match,undefined);
          for(let i=0;i<90;i++)J.tick(s,2);
        }
      }
      const match=J.view(s).match;
      assert.equal(match.name,student[0]);
      assert(J.win(s,match));assert(!J.win(s,match));
      receive(s);
    }
    for(const [key,num] of J.leaders[n][3])for(let k=0;k<num;k++)J.record(s,key,k+1);
    if(!n)for(let i=0;i<30;i++)J.tick(s,2);
    const lead=J.view(s).match;assert(lead.final);
    for(const [speciesId,level] of lead.roster)assert(Combat.createWildBattleMon({speciesId,level}).hp>0);
    assert(J.win(s,lead));assert(!J.win(s,lead));assert.equal(j.count,n+1);
    assert.deepEqual(j.stats,{});assert.equal(j.seconds,0);
  }
  assert.equal(j.history.length,8);assert(J.view(s).completed);
});
test('wild ceiling and evolved floors hold across levels, habitats and rods',()=>{
  for(const [badges,[,,max]] of J.bands.entries()){
    for(const biome of ['park','beach','saltwater','freshwater','city','mountain']){
      const env={badges,partyLevel:99,lat:0,lon:10,weather:'clear',time:'day',biome};
      for(const {species:sp} of E.computeSpawnTable(env).rows){
        const level=E.fieldLevel(sp,env,true,true,()=>.999);
        assert(level<=max&&level>=E.evolutionFloor(sp.id));
      }
      for(const [id] of E.fishingPool('super_rod',env))assert(E.evolutionFloor(id)<=max);
    }
  }
  assert(E.eligibleWild(Data.SPECIES_BY_ID[11],{badges:0}));
  assert(!E.eligibleWild(Data.SPECIES_BY_ID[12],{badges:0}));
  assert(E.eligibleWild(Data.SPECIES_BY_ID[12],{badges:1}));
  assert(!E.eligibleWild(Data.SPECIES_BY_ID[363],{biome:'freshwater'}));
  assert.equal(E.fieldLevel(Data.SPECIES_BY_ID[19],{badges:8},false,false,()=>.6),19);
});
test('ocean latitude is symmetric and warm and cold affinities are opposite',()=>{
  const at=lat=>Object.fromEntries(E.fishingPool('good_rod',{biome:'saltwater',lat}));
  assert.deepEqual(at(-60),at(60));assert(at(60)[363]>at(0)[363]);assert(at(0)[222]>at(60)[222]);
  assert.equal(E.climatePreference(Data.SPECIES_BY_ID[86]),'polar');
  assert.equal(E.climatePreference(Data.SPECIES_BY_ID[370]),'tropical');
});
test('Castform study cannot double pay, repeats only on a new successful day',()=>{
  const s=trainer(),observe=form=>M.observeCastform(s,{id:351,form});
  observe('normal');observe('rain');assert(!M.claimMissionReward(s,M.forecastStudy,'sun_stone'));receive(s);observe('rain');
  assert(!M.claimMissionReward(s,M.forecastStudy,'fire_stone'));
  assert(M.claimMissionReward(s,M.forecastStudy,'moon_stone'));
  assert(!M.claimMissionReward(s,M.forecastStudy,'sun_stone'));
  assert(!observe('sun'));
  s.forecastRollDay='yesterday';const random=Math.random;
  try{Math.random=()=>.05;assert(observe('sun'));receive(s);assert(observe('snow'));}
  finally{Math.random=random;}
  assert(M.claimMissionReward(s,M.forecastStudy,'sun_stone'));
  assert.equal(s.bag.moon_stone,1);assert.equal(s.bag.sun_stone,1);
});
test('nest tile odds and 150 m buffer apply to discoveries and saved sites',()=>{
  assert.equal(N.tileRoll,.30);
  assert.equal(N.spacing,150);
  const center={lat:-31,lon:-64};
  const day='2026-12-22', s=trainer();
  const at=m=>({...center,id:'site-'+m,day,left:5,lat:center.lat+m/111195});
  N.discover(s,[at(0)],day,1);
  N.discover(s,[at(149),at(151)],day,2);
  assert.deepEqual(Object.keys(s.nestHistory),['site-0','site-151']);
  const rolls=new Set();
  for(let i=0;i<200;i++)N.sites(center,'day-'+i,p=>{rolls.add(p.id);return false});
  // Several points can be checked within a successful tile, but only one roll.
  const eligible=rolls.size;
  const ratio=eligible/(200*Math.PI*4.5**2);
  assert.ok(ratio>.28&&ratio<.32,ratio);
});
test('every nest food has a real Bag entry and can only activate once',()=>{
  for(const id of N.berries){
    const s=trainer(),n={left:6,expires:1000};
    assert.equal(Data.ITEMS[id].category,'berry');
    s.bag[id]=2;
    assert.equal(N.feed(s,n,id,1000),false);
    assert.equal(N.feed(s,n,id,0),true);
    assert.equal(N.feed(s,n,id,1),false);
    assert.equal(s.bag[id],1);
  }
});
test('nest sample is repeatable, spaced and only interrupted by visibility or expiry',()=>{
  const center={lat:-31,lon:-64},get=()=>N.sites(center,'2026-12-22',()=>true);
  const spots=get();assert.deepEqual(get(),spots);assert(spots.length);
  for(const a of spots)for(const b of spots)if(a!==b)assert(PokeEco.WorldApi.haversineMeters(a.lat,a.lon,b.lat,b.lon)>=150);
  for(const id of Object.values(N.pools).flat()){
    assert.equal(E.evolutionFloor(id),1);assert(!PokeEco.FieldRules.eggOnly(id));
    assert(E.createSpecialEncounter(id,{badges:0}));
  }
  for(const id of [1,4,7,152,155,158,252,255,258,147])assert(N.pools.rare.includes(id));
  const s=trainer();s.bag.razz_berry=1;
  N.discover(s,spots,'2026-12-22',0);
  const n=s.nestHistory[spots[0].id],qty=n.left;
  assert(qty>=5&&qty<=10);
  assert(!N.tick(n,1,5000,true,()=>true));assert(N.feed(s,n,'razz_berry',1));assert(!N.feed(s,n,'razz_berry',1));
  assert(!N.tick(n,2,3000,false,()=>true));assert.equal(n.delay,2500);
  assert(!N.tick(n,4000,3000,true,()=>false));assert.equal(n.left,qty);
  while(n.left)assert(N.tick(n,40000,50000,true,()=>true));
  N.discover(s,spots,'2026-12-22',40000);assert.equal(s.nestHistory[n.id].left,0);
  assert(!N.tick({...n,left:1},7200001,50000,true,()=>true));
});
test('rare choices rotate peers only and remain stable within a view',()=>{
  const rows=[1,2,3,4,5].map(id=>({species:{id},weight:id===5?.01:1}));
  const picks=E.rareSample(rows,[],()=>1,()=>.99);
  assert.deepEqual(picks.map(r=>r.species.id),[4,3,2]);
  assert.deepEqual(picks,E.rareSample(rows,[4,3,2],()=>1,()=>0));
});
test('Everstone gifts are per trainer, bound evolution follows two levels without a registration',()=>{
  const s=trainer(),m=s.party[0];m.level=16;P.reportEvolutions(s,{});
  assert.equal(s.bag.everstone,1);s.bag.everstone=0;
  m.everstoneEvolved=true;m.statOverrideSpeciesId=1;m.level=34;P.reportEvolutions(s,{});
  assert.equal(m.statOverrideSpeciesId,3);assert.equal(m.speciesId,1);assert(!s.pokedex[3]);
  const other=E.createStarterPokemon(4,{});other.level=18;s.party.push(other);s.partnerUid=other.uid;
  P.reportEvolutions(s,{});assert.equal(s.bag.everstone,0);
});
test('a rage task persists and requires the exact target',()=>{
  const s=trainer();F.start(s,'oak');
  receive(s);
  Object.assign(s.fieldJobs.oak,{key:'pacify',species:19,need:1,count:0});
  const id=F.current(s,'oak').id;
  F.record(s,'pacify',{job:id,id:21});F.record(s,'catch',{id:19});assert(!F.claim(s,'oak',id));
  F.record(s,'pacify',{job:id,id:19});assert(F.claim(s,'oak',id));assert(!F.claim(s,'oak',id));
});
test('meteor visibility uses local sky and verified calendar years only',()=>{
  const sky=PokeEco.Meteors,t=Date.parse('2027-08-13T09:00Z'),env={time:'night',lat:60,lon:0};
  assert.equal(sky.active(env,t).name,'Perseids');assert(!sky.active({...env,lat:-60},t));
  assert(!sky.active({...env,time:'day'},t));assert(!sky.active(env,Date.parse('2030-08-13T09:00Z')));
  assert.match(sky.report(env,t),/Perseids/);
  assert.match(sky.report(env,Date.parse('2026-06-21')),/summer solstice/);
  assert.match(sky.report(env,Date.parse('2026-08-12')),/solar eclipse/);
});

test('Brock requires a fresh wild victory, then a fresh level and practice after Cam',()=>{
  const s=trainer(),j=J.init(s);
  j.seconds=599;J.record(s,'wild');J.tick(s,1);
  const intro=J.view(s).match;
  assert.match(intro.story,/Oak/);
  J.greet(s,intro);
  assert.equal(J.view(s).match,undefined);
  J.record(s,'wild');assert.equal(J.view(s).match,undefined);receive(s);
  J.record(s,'wild');J.record(s,'level');
  const cam=J.view(s).match;
  assert.equal(cam.name,'Cam');J.win(s,cam);
  assert(!J.win(s,cam));
  receive(s);
  s.activeIdleSession={};J.tick(s,2);delete s.activeIdleSession;
  assert.equal(j.practiceLeft,180);
  for(let i=0;i<90;i++)J.tick(s,2);
  assert.equal(J.view(s).match,undefined);
  J.record(s,'level');
  assert.equal(J.view(JSON.parse(JSON.stringify(s))).match.name,'Leah');
});

test('a territorial visitor skirts the nest once and reaches a player on the far side',()=>{
  for(const offset of [-3,0,3]){
    let x=offset,y=-13,side=0;
    for(let i=0;i<300&&y<18;i++){
      const turn=N.pursuit(-x,20-y,-x,-y,side);
      if(side && turn.side)assert.equal(side,turn.side);
      side=turn.side;
      x+=.4*Math.sin(turn.heading);
      y+=.4*Math.cos(turn.heading);
      assert.ok(Math.hypot(x,y)>=N.clearance);
    }
    assert.ok(y>=18);
  }
  assert.equal(N.pursuit(0,16,0,15).side,0);
  assert.equal(N.pursuit(0,20,23,10).side,0);
});
test('Nest habitat accepts secondary park layers and mapped boundaries, excluding water and holes',()=>{
  const square=r=>[[-r,-r],[r,-r],[r,r],[-r,r],[-r,-r]];
  const areas=[{outer:[square(2)],holes:[square(.5)]}],p={lat:1,lon:0};
  assert(N.habitat(p,[{layer:{id:'fr-landuse-park'}}]));
  assert(N.habitat(p,[],areas));
  assert(!N.habitat({lat:0,lon:0},[],areas));
  assert(!N.habitat(p,[{layer:{id:'fr-water'}}],areas));
  assert(!N.habitat(p,[{layer:{id:'fr-building'}}],areas));
});

test('New habitats use actual boundaries, lawns and walkable corridors',()=>{
  const nodes=[[-.001,-.001],[-.001,.001],[.001,.001],[.001,-.001],[0,-.001],[0,.001],[.0003,-.001],[.0003,.001]]
    .map(([lat,lon],id)=>({type:'node',id:id+1,lat,lon}));
  const habitat=(tags,p={lat:0,lon:0},features=[])=>{
    const ways=tags.map((tags,i)=>({type:'way',id:20+i,tags,
      nodes:tags.highway?[5,6]:tags.waterway?[7,8]:[1,2,3,4,1]}));
    const areas=PokeEco.WorldApi.classifyOsmElements([...nodes,...ways],0,0,'test').nestAreas;
    return N.habitat(p,features,areas);
  };
  for(const tags of [{leisure:'garden','garden:type':'botanical'},{leisure:'arboretum'},
    {tourism:'camp_site'},{landuse:'orchard'},{tourism:'zoo'},{leisure:'wildlife_sanctuary'},{leisure:'golf_course'}]){
    assert(habitat([tags]));
    assert(!habitat([tags],{lat:0,lon:.002}));
    assert(!habitat([{...tags,access:'private'}]));
    assert(!habitat([tags],undefined,[{layer:{id:'fr-water'}}]));
  }
  const campus={amenity:'university'},grass={landuse:'grass'},path={highway:'path'},meadow={landuse:'meadow'};
  assert(habitat([campus,grass]));
  assert(!habitat([campus]));
  assert(!habitat([grass]));
  assert(habitat([meadow,path]));
  assert(!habitat([meadow,{...path,foot:'no'}]));
  assert(!habitat([meadow,path],{lat:.0006,lon:0}));
  assert(habitat([path,{waterway:'river'}]));
  assert(!habitat([path]));
  assert(!habitat([{waterway:'river'}]));
});

test('Seven independent grass anchors share one interaction and despawn together',()=>{
  const ns={};
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../js/ui/nestScene.js'),'utf8'),{
    window:{PokeEco:ns},Image:class {decode(){return new Promise(()=>{})}}
  });
  const site={lat:-34,lon:-58}, taps=[],live=new Set(),active=new Set();
  const group=ns.NestScene.place(site,(lat,lon,html,{onClick})=>{
    taps.push(onClick);
    const key=[lat,lon].join(',');
    live.add(key);
    const el={querySelector:()=>({style:{setProperty(){}}}),firstElementChild:{setAttribute(){}},
      classList:{add:()=>active.add(key)}};
    return {remove:()=>live.delete(key),getElement:()=>el};
  },(target,patch)=>{assert.equal(target,site);assert.equal(patch,group)});
  assert.equal(live.size,7);assert.equal(active.size,0);
  assert.equal(new Set(taps).size,1);
  taps[6]();group.activate();assert.equal(active.size,7);
  group.remove();assert.equal(live.size,0);
});

test('Dev pause preserves remaining delays without replaying missed ticks',()=>{
  let time=0,id=0;
  const events=new Map(),host={performance:{now:()=>time},
    setTimeout(fn,ms){events.set(++id,{fn,ms});return id;},
    clearTimeout(key){events.delete(key);}};
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../js/engine/gameClock.js'),'utf8'),{window:host});
  const clock=host.PokeEco.clock;
  let count=0;
  clock.setTimeout(()=>count++,500);
  time=300;clock.pause();time+=90000;
  assert.equal(clock.performance.now(),300);assert.equal(events.size,0);
  const skip=clock.setInterval(()=>count++,10);clock.clearInterval(skip);
  assert.equal(clock.resume(),90000);assert.equal(events.size,1);
  const [job]=events.values();
  assert.equal(job.ms,200);time+=200;job.fn();assert.equal(count,1);
});
