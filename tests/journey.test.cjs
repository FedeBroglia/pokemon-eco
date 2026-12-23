const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;for(const name of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData','data/skyCalendar','engine/storage','engine/missions','engine/combat','engine/worldApi','engine/fieldRules','engine/ecology','engine/oak','engine/fieldJobs','engine/progression']) require('../js/'+name);
const {Data,Ecology:E,Combat}=PokeEco;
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
  function receive(s){for(const m of s.pokenavInbox)if(m.starts)P.openMission(s,m);}
test('Eight gyms require active minutes, fresh travel goals, training and unique wins',()=>{
  const s=trainer(),j=J.init(s);
  s.activeIdleSession={};J.tick(s,4000);assert.equal(j.seconds,0);
  delete s.activeIdleSession;
  for(let n=0;n<8;n++){
    if(!n){
      s.contacts={fisherman:'Jon'};
      s.bag.old_rod=1;
      assert(J.begin(s));
    }else{
      j.seconds=3598;
      assert.equal(J.tick(s,1),false);
      for(let i=0;i<3;i++)J.record(s,'wild');
      J.record(s,'field','same');J.record(s,'field','same');
      assert(!J.tick(s,1));
      J.record(s,'field','other');
      assert(J.tick(s,1));
    }
    assert.equal(J.view(s).match.intro,true);
    assert(J.greet(s,J.view(s).match));
    receive(s);
    for(const student of J.leaders[n][4]){
      if(!n){
        assert.equal(J.view(s).match,undefined);
      for(let i=0;i<3;i++)J.record(s,'wild',i+1);
      assert.equal(J.view(s).match,undefined);
      receive(s);
      }
      const match=J.view(s).match;
      assert.equal(match.name,student[0]);
      assert(J.win(s,match));assert(!J.win(s,match));
      receive(s);
    }
    for(const [key,num] of J.leaders[n][3])for(let k=0;k<num;k++)J.record(s,key,k+1);
    if(!n)receive(s);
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
  const rat=Data.SPECIES_BY_ID[19];
  assert.equal(E.fieldLevel(rat,{badges:8},false,false,()=>.99999),19);
  assert(E.fieldLevel(rat,{badges:8},false,false,()=>.6)<19);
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

test('Brock starts after the Fisherman and a trainer victory, with six distinct read-gated steps',()=>{
  const s=trainer(), j=J.init(s),O=PokeEco.Opening;
  O.attach(s);
  j.seconds=99999;
  assert(!J.tick(s,1));assert(!J.begin(s));
  s.contacts={fisherman:'Jon'};s.bag.old_rod=1;
  assert(J.begin(s));assert(!J.begin(s));
  assert.equal(O.visitor(s),'leader_0');
  const intro=J.currentMatch(s);
  assert.match(intro.story,/Oak/);assert(J.greet(s,intro));
  assert.equal(s.contacts.leader_0,'Brock');
  assert(!s.pokenavInbox.some(m=>m.brockInvite));
  J.record(s,'wild');assert.deepEqual(j.stats,{});
  receive(s);
  for(let i=0;i<3;i++)J.record(s,'wild','one');
  assert(!J.currentMatch(s));receive(s);
  const cam=J.currentMatch(s);
  assert.equal(cam.name,'Cam');assert(!O.visitor(s));
  assert(J.win(s,cam));assert(!J.win(s,cam));
  receive(s);
  for(let i=0;i<3;i++)J.record(s,'wild','one');
  assert(!J.currentMatch(s));assert.equal(j.step,2);
  J.record(s,'trainer','other');receive(s);
  const leah=J.currentMatch(s);assert.equal(leah.name,'Leah');
  assert(J.win(s,leah));J.record(s,'effective');receive(s);
  for(let i=0;i<4;i++)J.record(s,'effective');
  assert.equal(j.step,4);J.record(s,'effective');assert(!J.currentMatch(s));receive(s);
  assert.equal(O.visitor(s),'leader_0');
  const leader=J.currentMatch(s);
  assert(leader.final);assert(J.win(s,leader));assert(!J.win(s,leader));
  assert.equal(s.pokenavInbox.filter(m=>m.gymStep!=null).length,6);
  assert(!J.tick(s,5000));assert(!J.currentMatch(s));
  const [k]=J.honors(JSON.parse(JSON.stringify(s)));
  assert.equal(k.slots.length,8);assert.equal(k.slots.filter(x=>x.earned).length,1);
  assert.equal(k.slots[0].award.team[0].id,1);assert.equal(k.slots[0].badge,'Boulder');
  const old={journey:{count:1,history:[{name:'Brock',badge:'Boulder',date:'old'}]}};
  assert.equal(J.honors(old)[0].slots[0].award.date,'old');
});
test('badge curves retain early levels, raise the mean and keep ceiling levels uncommon',()=>{
  let last=0;
  for(const [badges,[,,max]] of J.bands.entries()){
    const levels=Array.from({length:5000},(_,i)=>E.fieldLevel(Data.SPECIES_BY_ID[131],{badges},false,false,()=>(i+.5)/5000));
    assert.equal(Math.min(...levels),2);assert.equal(Math.max(...levels),max);
    const mean=levels.reduce((a,b)=>a+b)/levels.length;
    assert(mean>last);last=mean;
    assert(levels.filter(l=>l===max).length<levels.length*.04);
    assert(levels.filter(l=>l===2).length<levels.filter(l=>l===Math.round(mean)).length);
  }
});
test('friendship only starts with the visitor after 30 field seconds and daily treats follow the trainer',()=>{
  const s=trainer(),O=PokeEco.Opening,m=s.party[0],friend=m.friendship;
  s.opening={version:1,stage:'free',field:40};s.bondIntro={uid:m.uid,points:40};s.walkFriendMeters=500;
  O.attach(s);assert(!s.bondIntro);assert.equal(s.walkFriendMeters,0);
  E.gainFriendship(s,m,1);assert(!s.bondIntro);
  s.opening.careAt=s.opening.field+30;
  O.tick(s,29);E.gainFriendship(s,m,1);assert(!s.bondIntro);
  O.tick(s,1);assert(!O.visitor(s));
  E.gainFriendship(s,m,1);assert.equal(O.visitor(s),'caretaker');
  assert.equal(m.friendship,friend);
  E.startBond(s);E.startBond(s);assert.equal(m.friendship,friend+1);
  E.introduceFriendship(s,'May');
  assert.equal(m.friendship,friend+1);
  s.bag.nanab_berry=6;s.bag.poffin=6;
  for(const id of ['nanab_berry','poffin']){
    for(let i=0;i<3;i++)assert(E.feedPartner(s,m,id,s.daily));
    assert(!E.feedPartner(s,m,id,s.daily));assert.equal(s.bag[id],3);
  }
  assert.equal(s.bondHeart,m.uid);
  const other={uid:'second',friendship:90};
  s.partnerUid=other.uid;
  assert(!E.feedPartner(s,other,'nanab_berry',s.daily));
  assert(E.feedPartner(s,other,'nanab_berry',{}));
});
test('each stay returns its own Pokémon once, including a legacy stay',()=>{
  const s=trainer(),S=PokeEco.Storage;
  s.caretakerStay={mon:{uid:'first'},startedAt:10,returned:true};
  S.careStays(s).push({mon:{uid:'second'},returned:true},{mon:{uid:'third'}});
  const m={careUid:'second'};
  assert.equal(S.welcomeHome(s,m).uid,'second');assert(!S.welcomeHome(s,m));
  assert(!S.welcomeHome(s,{careUid:'third'}));
  assert.equal(S.welcomeHome(s,{id:'caretaker_ret_10'}).uid,'first');
  assert.equal(S.careStays(s).length,1);
});
test('season palettes reverse across hemispheres, stay stable at the extremes and preserve non-grass pixels',()=>{
  const {palette,tint}=PokeEco.Grass;
  assert.equal(palette(80,42).name,'Spring');
  assert.equal(palette(80,-42).name,'Autumn');
  assert.equal(palette(172,-42).name,'Winter');
  for(let d=1;d<=366;d++){
    assert.equal(palette(d,-14).w[1],1);
    assert.equal(palette(d,70).w[3],1);
    const now=palette(d,40).w,next=palette(d%366+1,40).w;
    assert(now.every((w,i)=>Math.abs(w-next[i])<.025));
  }
  const raw=[110,200,92,255,0,110,220,255,186,140,72,255,0,255,0,0];
  const colors=['Spring','Summer','Autumn','Winter'].map(season=>{
    const {data}=tint({data:Uint8ClampedArray.from(raw)},palette(1,0,season));
    assert.deepEqual([...data.slice(4)],raw.slice(4));return [...data.slice(0,3)];
  });
  assert.equal(new Set(colors.map(String)).size,4);
  assert(colors[2][0]>colors[2][1]);
  assert(colors[3][1]-colors[3][2]<colors[0][1]-colors[0][2]);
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
  let bursts=0;
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../js/ui/nestScene.js'),'utf8'),{
    window:{PokeEco:ns,setTimeout(){}},matchMedia:()=>({matches:false}),Image:class {decode(){return new Promise(()=>{})}}
  });
  const style={getPropertyValue:k=>style[k],setProperty:(k,v)=>style[k]=v};
  for(const ppm of [4,12]){
    const map={getBearing:()=>90,project:([x,y])=>({x:-y*111320*ppm})};
    ns.NestScene.sizeTuft(map,{style},0,0);
    assert.equal(+style['--tuft-scale']*32,7*ppm);
  }
  const site={lat:-34,lon:-58}, taps=[],live=new Set(),active=new Set();
  const group=ns.NestScene.place(site,(lat,lon,html,{onClick})=>{
    taps.push(onClick);
    const key=[lat,lon].join(',');
    live.add(key);
    const el={querySelector:()=>({style:{setProperty(){}}}),firstElementChild:{setAttribute(){},insertAdjacentHTML(){bursts++}},
      classList:{add:()=>active.add(key)}};
    return {remove:()=>live.delete(key),getElement:()=>el};
  },(target,patch)=>{assert.equal(target,site);assert.equal(patch,group)});
  assert.equal(live.size,7);assert.equal(active.size,0);
  assert.equal(new Set(taps).size,1);
  group.rustle(8000);assert.equal(bursts,0);
  taps[6]();group.activate();assert.equal(active.size,7);
  site.active=true;site.left=5;
  group.rustle(1000);assert.equal(bursts,0);
  group.rustle(7000);assert.equal(bursts,1);
  group.rustle(8000);assert.equal(bursts,2);
  site.left=0;group.rustle(8000);assert.equal(bursts,2);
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

test('spring flowers attract eligible Pokémon in the local spring only',()=>{
  function boosted(lat,month,badges=8){
    const env={biome:'park',weather:'clear',time:'day',lat,lon:0,utcOffsetSec:0,badges};
    const table=E.computeSpawnTable(env,new Date('2026-'+month+'-16T12:00Z'));
    return table.rows.filter(row=>row.reasons.some(v=>v.startsWith('Spring flowers and scents'))).map(row=>row.species.id);
  }
  const north=boosted(42,'04'),south=boosted(-42,'10');
  for(const id of [43,69,152,191,267,315]){
    assert(north.includes(id) && south.includes(id));
    assert(E.habitatClues(Data.SPECIES_BY_ID[id]).join(' ').includes('in spring'));
  }
  assert(!north.includes(19));
  assert(!boosted(42,'04',0).includes(3));
  for(const [lat,month] of [[0,'04'],[75,'04'],[-42,'04'],[42,'10']])assert.deepEqual(boosted(lat,month),[]);
});

test('sports turf has a distinct shade in all seasons and water changes with latitude',()=>{
  const {palette,tint,tintWater,waterColors}=PokeEco.Grass;
  const surface=(s,shade)=>tint({data:new Uint8ClampedArray([115,205,164,255])},palette(1,42,s),shade).data;
  const seasons=['Spring','Summer','Autumn','Winter'];
  for(const s of seasons)assert.notDeepEqual(surface(s,.82),surface(s,1));
  assert.equal(new Set(seasons.map(s=>String(surface(s,.82)))).size,4);
  assert.deepEqual(waterColors(-42),waterColors(42));
  assert(waterColors(0).deep[1]>waterColors(45).deep[1]);
  assert(waterColors(45).deep[1]>waterColors(70).deep[1]);
  for(const lat of [0,45,80]){
    const {deep,shallow}=waterColors(lat);
    assert(shallow[1]>deep[1]);
    const {data}=tintWater({data:new Uint8ClampedArray([74,123,222,255,74,148,222,255])},lat);
    assert.deepEqual(Array.from(data.slice(0,3)),deep);
    assert(data[5]>data[1]);
  }
});

test('shallow water fades within 22 metres on both sides of an island, never on land or across open water',()=>{
  const {shadeShallows}=PokeEco.GbaAssets;
  const width=180,height=120,frame={width,height,data:new Uint8ClampedArray(width*height*4)};
  const alpha=(x,y=60)=>frame.data[(y*width+x)*4+3];
  const reach=22/1.25;
  frame.data.fill(255);
  assert.equal(shadeShallows(frame,[101,212,222],reach),false);
  frame.data.fill(255);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(x<43 || (x>=88&&x<=93&&y>=58&&y<=62))frame.data[(y*width+x)*4+3]=0;
  }
  assert.equal(shadeShallows(frame,[101,212,222],reach),true);
  assert.equal(alpha(42),0);
  assert(alpha(43)>alpha(53) && alpha(53)>0);
  assert.equal(alpha(61),0);
  assert.equal(alpha(90),0);
  assert(alpha(87)>0 && alpha(94)>0 && alpha(90,63)>0);
  assert.equal(alpha(113),0);
});

test('winter turf stays green, trees keep their bark, and foam sits over water without darkening grass',()=>{
  const G=PokeEco.Grass;
  const pixels=()=>({data:Uint8ClampedArray.from([115,205,164,255,56,144,48,255,136,88,48,255])});
  const summer=G.tint(pixels(),G.palette(172,43,'Summer')).data;
  const winter=G.tint(pixels(),G.palette(1,43,'Winter')).data;
  assert(winter[1]>winter[2] && winter[2]>winter[0]);
  assert(winter[1]-winter[0]>30 && winter[1]-winter[0]<summer[1]-summer[0]);
  assert.notDeepEqual(winter.slice(4,7),summer.slice(4,7));
  assert.deepEqual(winter.slice(8),pixels().data.slice(8));
  const layers=PokeEco.GbaAssets.createFireRedMapStyle('day',false,0).layers.map(l=>l.id);
  assert(!layers.includes('fr-grass-bank'));
  assert(layers.indexOf('fr-water-shore')>layers.indexOf('fr-waves-lake'));
  const spring=G.tint(pixels(),G.palette(100,43,'Spring')).data;
  assert(spring[1]-spring[0]>90 && spring[1]-spring[0]<summer[1]-summer[0]);
  assert.deepEqual(spring.slice(8),pixels().data.slice(8));
});

test('Nurse visit fee scales every other badge and stops at eight',()=>{
  assert.equal(P.nurseFee({}),2000);
  assert.deepEqual(Array.from({length:10},(_,count)=>P.nurseFee({journey:{count}})),
    [2000,2000,2500,2500,3000,3000,3500,3500,4000,4000]);
});

test('trainer losses are capped, charged once, and leave wild encounters free',()=>{
  const battle={mode:'trainer',foeTeam:[{level:8},{level:12}],trainerNpc:{gym:{final:false}}};
  const s={pokedollars:10000};
  assert.deepEqual(Combat.trainerPrize(battle.foeTeam),{coins:300,balls:3});
  assert.equal(Combat.trainerPenalty(s,battle),150);
  assert.equal(Combat.trainerPenalty(s,{...battle,mode:'wild'}),0);
  battle.trainerNpc.gym.final=true;
  assert.equal(Combat.trainerPenalty(s,battle),300);
  s.pokedollars=997;
  assert.equal(Combat.settleTrainerLoss(s,battle),99);
  Combat.settleTrainerLoss(s,battle);
  assert.equal(s.pokedollars,898);
  assert.equal(Combat.trainerPenalty({pokedollars:9},battle),0);
});

test('Pewter trainees have separate sheets with nine directional frames',()=>{
  const fs=require('node:fs'),path=require('node:path');
  const sheets=['camper','picnicker'].map(name=>fs.readFileSync(path.join(__dirname,'../assets/field/pewter_'+name+'.png')));
  for(const sheet of sheets){
    assert.equal(sheet.readUInt32BE(16),9*16);
    assert.equal(sheet.readUInt32BE(20),32);
  }
  assert(!sheets[0].equals(sheets[1]));
});

test('shore crests advance into water and fade without crossing islands, land or the deep-water limit',()=>{
  const {shadeShallows,rippleStrength}=PokeEco.GbaAssets;
  const width=130,height=80,frame={width,height,data:new Uint8ClampedArray(width*height*4)};
  for(let y=0;y<height;y++)for(let x=25;x<width;x++){
    if(x!==80)frame.data[4*(y*width+x)+3]=255;
  }
  const bands=Array.from({length:36},()=>[]);
  shadeShallows(frame,[60,180,240],19,bands);
  const pixel=x=>4*(40*width+x);
  assert(bands[3].includes(pixel(25)) && bands[6].includes(pixel(26)));
  assert(bands[3].includes(pixel(79)) && bands[3].includes(pixel(81)));
  const wet=bands.flat();
  for(const x of [20,24,50,80,110])assert(!wet.includes(pixel(x)));
  assert(rippleStrength(3,3/18)>rippleStrength(21,3/18));
  assert(rippleStrength(6,6/18)>rippleStrength(3,6/18));
  assert.equal(rippleStrength(36,0),0);
  assert.equal(rippleStrength(12,0),0);
});

test('regional terrain keeps city, desert, stone and vegetation rules separate',()=>{
  require('../js/data/desertAreas.js');
  const {groundSignals,createFireRedMapStyle}=PokeEco.GbaAssets;
  const point=c=>({properties:{class:c}});
  assert.deepEqual(groundSignals(['natural=hot_spring (1)','natural=scrub (2)','natural=bare_rock (1)']),
    {volcano:false,city:false,desert:false});
  assert.equal(groundSignals(['natural=dune (1)']).desert,false);
  assert.equal(groundSignals(['natural=desert (1)'],[],[],0,true).desert,true);
  assert.equal(groundSignals(['natural=volcano (1)']).volcano,true);
  assert.equal(groundSignals([],[point('volcano')]).volcano,true);
  assert.equal(groundSignals([],[],[point('city')]).city,true);
  assert.equal(groundSignals([],[],[],25).city,true);
  const style=createFireRedMapStyle('day',false,0);
  const ids=style.layers.map(l=>l.id);
  assert(style.sources['regional-deserts'].data.features.some(f=>f.properties.name.includes('ATACAMA')));
  for(const id of ['fr-cover-park','fr-landcover-grass','fr-cover-crops','fr-landcover-wood','fr-water','fr-road-major']){
    assert(ids.indexOf(id)>ids.indexOf('fr-desert'));
  }
  assert(!ids.includes('fr-city-base'));
  assert(ids.indexOf('fr-cover-crops')<ids.indexOf('fr-vineyard-landcover'));
  assert.equal(new Set(ids).size,ids.length);
});

test('an actual desert polygon contains the survey point, a nearby dune does not replace grass',()=>{
  const nodes=[[0,0],[0,1],[1,1],[1,0]].map(([lat,lon],i)=>({type:'node',lat,lon,id:i+1}));
  const area={type:'way',id:10,nodes:[1,2,3,4,1],tags:{natural:'desert'}};
  const survey=(lat,tags)=>PokeEco.WorldApi.classifyOsmElements([...nodes,{...area,tags}],lat,.5);
  assert.equal(survey(.5,area.tags).insideDesert,true);
  assert.equal(survey(1.2,area.tags).insideDesert,false);
  assert.equal(survey(.5,{natural:'dune'}).insideDesert,false);
  assert.equal(survey(.5,{building:'apartments'}).localBuildingCount,1);
});

test('paths, roads and bridge decks keep their width on the ground through combat zooms',()=>{
  const layers=PokeEco.GbaAssets.createFireRedMapStyle('day',false,0).layers;
  for(const l of layers.filter(l=>/^fr-(path|road|bridge|pier)-/.test(l.id))){
    const [op,curve,input,z1,w1,z2,w2]=l.paint['line-width'];
    assert.equal(op,'interpolate');
    assert.deepEqual(curve,['exponential',2]);
    assert.deepEqual(input,['zoom']);
    assert(z1<=14 && z2>=22);
    assert.equal(w1/2**z1,w2/2**z2,l.id);
  }
  const layer=id=>layers.find(l=>l.id===id);
  assert(!layer('fr-landuse-pitch').filter.includes('playground'));
  assert.deepEqual(layer('fr-clay').filter,['==','class','track']);
  for(const id of ['fr-water','fr-road-minor','fr-building']){
    assert(layers.indexOf(layer('fr-snow-cover'))<layers.indexOf(layer(id)));
  }
});

test('upright flowers keep the same ground coordinates across cell boundaries',()=>{
  const cells=PokeEco.GbaAssets.bloomCells;
  const a=cells(800.91,991.1),b=cells(801.02,991.1);
  assert.equal(new Set(a.map(c=>c.id)).size,81);
  const common=a.filter(c=>b.some(k=>k.id===c.id));
  assert.equal(common.length,72);
  for(const point of common){
    const other=b.find(k=>k.id===point.id);
    assert.equal(point.u,other.u);
    assert.equal(point.v,other.v);
    assert.equal(point.size,other.size);
  }
});

test('surface weather recovers dry roads, caps snow and skips unchanged paints',()=>{
  const G=PokeEco.GbaAssets,layer={},paints=new Map();
  let remove,writes=0;
  const map={getLayer:()=>layer,on:(type,fn)=>{if(type==='remove')remove=fn},
    setPaintProperty:(id,prop,v)=>{writes++;paints.set(id,v)}};
  G.updateGround(map,{weather:'rain'});
  remove();
  const wet=paints.get('fr-road-major'),first=writes;
  G.updateSurfaceWeather(map,{weather:'rain'});
  assert.equal(writes,first);
  G.updateSurfaceWeather(map,{weather:'snow',snowDepthM:10});
  assert.notEqual(paints.get('fr-road-major'),wet);
  assert.equal(paints.get('fr-snow-cover'),.52);
  G.updateSurfaceWeather(map,{weather:'sunny'});
  assert.equal(paints.get('fr-snow-cover'),0);
});

test('mapped gardens and rose beds keep paths, playgrounds and water clear',()=>{
  const layers=PokeEco.GbaAssets.createFireRedMapStyle('day',false,0).layers;
  for(const [name,source,key] of [['fr-garden-landuse','landuse','garden'],['fr-garden-landcover','landcover','garden'],['fr-flowerbeds','landcover','flowerbed']]){
    const i=layers.findIndex(l=>l.id===name);
    assert.equal(layers[i]['source-layer'],source);
    assert.deepEqual(layers[i].filter,['==',source==='landuse'?'class':'subclass',key]);
    assert(i>layers.findIndex(l=>l.id==='fr-cover-park'));
    for(const id of ['fr-play-sand','fr-water','fr-path-fill'])assert(i<layers.findIndex(l=>l.id===id));
  }
  assert(!layers.some(l=>/windows|horizon/.test(l.id)));
});

test('close flowers fade smoothly between 30 and 45 metres',()=>{
  const {bloomVisibility}=PokeEco.GbaAssets;
  assert.deepEqual([0,30,37.5,45,90].map(bloomVisibility),[0,0,.5,1,1]);
  for(let m=30;m<45;m+=.25)assert(bloomVisibility(m)<bloomVisibility(m+.25));
});
