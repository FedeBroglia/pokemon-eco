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
  function receive(s){P.deliverContacts(s,Date.now()+3100);for(const m of s.pokenavInbox)if(m.starts)P.openMission(s,m);}
const O=PokeEco.Opening;
function minutes(s,n){ for(let i=0;i<n*30;i++)J.tick(s,2,()=>.999); }
function invitation(){
  const s=trainer();O.attach(s);
  s.activeIdleSession={};minutes(s,5);assert.equal(s.journey.seconds,0);delete s.activeIdleSession;
  minutes(s,2);J.record(s,'wild');assert.deepEqual(s.journey.stats,{});
  receive(s);J.record(s,'trainer');J.record(s,'walk',{amount:1000});return s;
}
function next(s){
  const card=J.view(s);assert.ok(card.ready,JSON.stringify(card));
  const money=s.pokedollars;assert(J.advance(s,card.key));assert(s.pokedollars>money);
  const paid=s.pokedollars;assert(!J.advance(s,card.key));assert.equal(s.pokedollars,paid);
}
test('Full Kanto League, 8 badges, 16 trainees, 7 fresh checklists, read gates and single payouts',()=>{
  let s=invitation();next(s);
  const k=PokeEco.Kanto;
  for(const [idx,gym] of k.gyms.entries()){
    const role='leader_'+idx;
    if(idx){
      assert.equal(s.journey.phase,'road');assert.deepEqual(s.journey.stats,{});
      receive(s);
      assert(J.chooseRoute(s,J.view(s).key,'primary'));
      for(const t of gym.road.goals){
        if(t.type==='walk'){J.record(s,'walk',{amount:t.count});continue}
        for(let i=0;i<t.count;i++){
          J.record(s,t.type,{id:t.type==='catch'?1:i});
          if(t.type==='field')J.record(s,t.type,{id:i});
        }
      }
      next(s);
    }
    assert.equal(O.visitor(s),role);
    const intro=J.currentMatch(s);
    assert(!J.win(s,intro));assert(J.greet(s,intro));assert(!J.greet(s,intro));
    for(const [i,step] of gym.steps.entries()){
      assert(!s.contacts[role]);assert(P.waiting(s,'kanto'));assert(!J.currentMatch(s));
      receive(s);
      if(step.team){
        const match=J.currentMatch(s);assert.equal(match.name,step.opponent);
        assert.equal(match.final,i===5);assert(!J.advance(s,J.view(s).key));
        for(const [n,m] of match.roster.entries()){
          assert(Data.SPECIES_BY_ID[m[0]]);
          assert.equal(Combat.trainerLevel([{level:10},{level:20}],role,n,match.bonus),17+idx+(i===1?0:i===3?1:3)+Math.min(n,2));
        }
        s.party[0].hp=1;s.party[0].status='PAR';
        const paidBefore=s.pokedollars;
        assert(J.win(s,match));assert(!J.win(s,match));
        if(match.final){
          assert(s.party[0].hp>1);assert(!s.party[0].status);
          assert(s.pokedollars>paidBefore);
        }else assert.equal(s.party[0].hp,1);
        assert(s.pendingContacts.some(m=>m.id.startsWith('league_paid_')&&m.due>Date.now()+1000));
        assert(!s.pokenavInbox.some(m=>m.id==='oak_materials'));
        continue;
      }
      const {type,count,condition}=step.goal;
      if(J.view(s).choice?.select)assert(J.chooseRoute(s,J.view(s).key,'primary'));
      if(type==='quiz'){
        const q=J.question(s);assert.match(J.answer(s,q.index,q.choices.findIndex(c=>c!==k.questions[q.index][2])),/Try/);
        assert.equal(s.journey.stats.quiz,undefined);assert.notEqual(J.question(s).index,q.index);
      }
      if(type==='streak'){J.record(s,'throw',{grade:3});J.record(s,'throw',{grade:1});assert.equal(s.journey.stats.streak,0);}
      if(type==='peaceful')J.record(s,'catch',{id:1,battled:true});
      if(type==='trained'){s.box=Array.from({length:5},(_,i)=>({level:35,uid:String(i)}));s.careStays=[{mon:s.box[0]}];assert(!J.view(s).ready);s.party[0].level=36;}
      else for(let n=0;n<count;n++){
        assert(!J.view(s).ready);
        switch(type){
          case 'typed':J.record(s,'catch',{id:({Water:7,Rock:74,Grass:1,Poison:1})[condition]});break;
          case 'size':case 'peaceful':J.record(s,'catch',{id:1,size:'XL'});break;
          case 'useMove':J.record(s,'hit',{move:condition});break;
          case 'typedWin':case 'evolvedWin':case 'moveWin':J.record(s,'victory',{id:type==='typedWin'?63:2,move:condition});break;
          case 'streak':J.record(s,'throw',{grade:2});break;
          case 'quiz':{
            const q=J.question(s);
            assert.match(J.answer(s,q.index,q.choices.indexOf(k.questions[q.index][2])),/^Correct/);
            s=JSON.parse(JSON.stringify(s));break;
          }
          default:J.record(s,type);
        }
      }
      next(s);
    }
    assert.equal(s.contacts[role],gym.name);
    assert.equal(s.journey.count,idx+1);
  }
  assert.equal(s.bag.master_ball,1);
  s.bag.master_ball=0;
  J.migrate(s);assert.equal(s.bag.master_ball,0);
  delete s.journey.masterAward; // a completed save from before this update
  J.migrate(s);J.migrate(s);assert.equal(s.bag.master_ball,1);
  assert(J.view(s).completed);assert(!J.currentMatch(s));assert(!J.question(s));
  const [kanto]=J.honors(s);
  assert.equal(kanto.slots.filter(x=>x.earned).length,8);
  assert.equal(kanto.slots[0].award.team[0].id,1);
});
test('Tutorial is excluded and pre-League badges, old training and history survive migration',()=>{
  const s=trainer();O.attach(s,true);minutes(s,10);J.record(s,'wild');assert(!J.view(s));
  O.stage(s,'free');minutes(s,1);assert(!J.view(s));minutes(s,1);assert(P.waiting(s,'kanto'));
  const old=trainer();old.journey={count:1,history:[{name:'Brock',badge:'Boulder',date:'old'}]};O.attach(old);
  assert.equal(J.honors(old)[0].slots[0].award.date,'old');assert.equal(old.contacts.leader_0,'Brock');
  assert.equal(old.journey.phase,'road');minutes(old,3);const mail=old.pokenavInbox.find(m=>m.leagueIdle);
  assert(mail);P.openMission(old,mail);assert(old.idleUnlocks.length);
  const active=trainer();active.journey={count:0,active:true,met:true,step:4,stats:{effective:3}};
  O.attach(active);receive(active);assert.match(J.view(active).progress,/3\/8/);
});
test('Requests share a clock, use three slots, respect mail and pay once',()=>{
  const s=trainer();s.journey={count:3};O.attach(s);receive(s);s.contacts.bug_catcher='Cal';
  const j=s.journey;
  for(const pool of PokeEco.Kanto.pools)for(const r of pool.rewards)assert(Data.ITEMS[r.item],r.item);
  assert(!J.offer(s,'leader_0'));minutes(s,5);assert(J.canRequest(s,'leader_0'));
  assert(J.offer(s,'bug_catcher',()=>0));assert(!J.offer(s,'leader_0'));
  const q=j.requests.bug_catcher;J.record(s,'catch',{id:10});assert.deepEqual(q.stats,{});
  receive(s);for(let n=0;n<q.goal.count;n++)J.record(s,'catch',{id:10});assert(q.done);
  assert.equal(j.stats.side,1);
  for(const i of [0,1,2]){minutes(s,5);assert.equal(J.offer(s,'leader_'+i,()=>0),i<2);}
  const money=s.pokedollars;assert(J.resolve(s,'bug_catcher',q.id));assert(!J.resolve(s,'bug_catcher',q.id));
  assert.equal(s.pokedollars,money+q.reward.cash);
  assert(!J.resolve(s,'leader_0',j.requests.leader_0.id,true));receive(s);
  assert(J.resolve(s,'leader_0',j.requests.leader_0.id,true));assert.equal(s.pokedollars,money+q.reward.cash);
});
test('Road objectives count distinct field objects, late saves can substitute catches, offers roll only during free play',()=>{
  const s=trainer();s.journey={count:1};
  for(const sp of Data.SPECIES_LIST)if(!PokeEco.FieldRules.reserved(sp.id))s.pokedex[sp.id]={caught:true};
  O.attach(s);receive(s);
  assert.match(J.view(s).progress,/Different catches/);
  for(const id of [1,1,2]){J.record(s,'catch',{id});J.record(s,'field',{id});}
  assert.deepEqual(s.journey.stats,{catch:3,field:2,dex:2});
  const q=s.journey.requests;
  for(let i=0;i<97;i++)J.tick(s,2,()=>0);
  assert.equal(Object.keys(q).length,0);J.tick(s,1,()=>.999);assert(q.leader_0);
  assert.equal(q.leader_0.goal.type,'finish');
  assert(!J.resolve(s,'leader_0',q.leader_0.id,true));
  receive(s);assert(J.resolve(s,'leader_0',q.leader_0.id,true));J.tick(s,2,()=>0);
  assert.equal(Object.keys(q).length,0);assert(!J.canRequest(s,'leader_0'));
});
test('Unlocks keep the Chef and Snorlax out of early café visits, expose fossil research, then open sleep research',()=>{
  const s=trainer();s.journey={count:2};O.attach(s);receive(s);
  const role='fossil_maniac';
  minutes(s,4);assert(!O.visitor(s));minutes(s,1);assert.equal(O.visitor(s),role);
  s.contacts[role]='Lee';assert(F.start(s,role));receive(s);
  for(let i=0;i<6;i++)F.record(s,'catch',{id:7});
  assert.equal(F.current(s,role).count,1);
  for(const id of [54,60,72,79])F.record(s,'catch',{id});
  const job=F.current(s,role);assert(job.ready);assert(F.claim(s,role,job.id));
  assert.equal(F.current(s,role).key,'rock');
  assert(E.createSpecialEncounter(143,{badges:0}));
  const cafe=PokeEco.IdleModes.resolveSession({modeId:'cafe_meal',claimedMs:900000},null,{},s);
  assert(!cafe.spawnChefNpc);assert(!cafe.manualEncounters.some(e=>e.speciesId===143));
  s.journey.count=3;assert.equal(E.createSpecialEncounter(143,{badges:3}).speciesId,143);
  const study=M.startMission(s,M.sleepStudy);M.recordEvent(s,'catch',{vocal:true});assert.equal(study.progress.research,1);
  J.record(s,'harvest');assert(!O.visitor(s));s.journey.count=4;J.record(s,'harvest');assert.equal(O.visitor(s),'chef');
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
  assert(qty>=16&&qty<=22);
  assert(!N.tick(n,1,5000,true,()=>true));assert(N.feed(s,n,'razz_berry',1));assert(!N.feed(s,n,'razz_berry',1));
  assert(!N.tick(n,2,3000,false,()=>true));assert.equal(n.delay,1500);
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

test('A stranded party has a guaranteed rescue, plus one emergency pack per save',()=>{
  const s=trainer();O.attach(s);
  s.contacts={nurse_joy:'Nurse Joy'};
  s.bag={};s.pokedollars=0;s.party[0].hp=0;
  O.health(s,()=>.99);
  assert.equal(P.fieldAid(s),true);
  assert.equal(s.bag.poke_ball,3);
  assert.equal(O.visitor(s),'nurse_joy');
  s.bag.poke_ball=0;s.opening.nurse=null;
  assert.equal(P.fieldAid(s),true);
  assert.equal(O.visitor(s),'nurse_joy');
  assert.equal(s.bag.poke_ball,0);
  assert.equal(P.transferValue({level:1}),Data.ITEMS.poke_ball.price);
});

test('Water catches and the first rod invitation survive interrupted departures and reloads',()=>{
  const s=trainer();O.attach(s);
  s.pokedex[7].starterOnly=true;
  assert.equal(P.repairFishing(s),false);
  s.pokedex[129]={caught:true,wildCaught:true};
  assert.ok(P.repairFishing(s));
  O.tick(s,10);
  assert.equal(O.visitor(s),'fisherman');
  assert.ok(P.meet(s,{kind:'fisherman',name:'Rob'},true));
  assert.ok(P.claimRod(s,'old_rod'));
  P.queueContact(s,'first_rod','Rob','Survey','Try it!',{contact:'fisherman',starts:'good_rod'});
  s.pendingContacts[0].afterFarewell='gone';
  P.repairFishing(s);
  assert.ok(P.deliverContacts(s,Date.now()+31000));
  assert.equal(s.pokenavInbox.filter(m=>m.starts==='good_rod').length,1);
  assert.ok(P.waiting(s,'good_rod'));
  s.pokenavInbox.find(m=>m.id==='first_rod').read=true;
  P.repairFishing(s);
  assert.ok(!P.waiting(s,'good_rod'));
  assert.equal(P.mission(s,'fisherman').id,'good_rod');
});

test('Ditto borrows moves and stats only for the current battle unit',()=>{
  const mon=id=>Combat.createWildBattleMon({speciesId:id,level:13});
  const ditto=Combat.createBattleUnit(mon(132),true),foe=Combat.createBattleUnit(mon(25),false);
  const before=JSON.stringify(ditto.mon);
  const moves=JSON.stringify(foe.mon.moves);
  assert.ok(Combat.imposter(ditto,foe));
  assert.equal(ditto.species.id,25);
  assert.equal(ditto.stats.maxHp,ditto.mon.maxHp);
  assert.equal(ditto.stats.spa,foe.stats.spa);
  assert.equal(Combat.battleMoves(ditto)[0].pp,5);
  Combat.battleMoves(ditto)[0].pp--;
  assert.equal(JSON.stringify(foe.mon.moves),moves);
  assert.equal(JSON.stringify(ditto.mon),before);
  assert.equal(Combat.createBattleUnit(ditto.mon,true).species.id,132);
  const enc={species:Data.SPECIES_BY_ID[60],disguise:undefined};
  const random=Math.random;
  try{Math.random=()=>0;assert.equal(E.resolveDisguise(enc).actualSpeciesId,132);}
  finally{Math.random=random;}
  assert.equal(E.resolveDisguise(enc).actualSpeciesId,132);
});

test('Leader training lets Onix take a normal Water Gun from Mudkip without losing type weaknesses',()=>{
  const random=Math.random;
  try{
    Math.random=()=>.7;
    const lead=Combat.createWildBattleMon({speciesId:258,level:9});
    const leader=PokeEco.Kanto.gyms[0].steps.at(-1);
    const mon=Combat.gymOpponent([lead],1,leader.bonus,leader.team[1].species,true);
    assert.ok(mon.maxHp>Combat.gymOpponent([lead],1,leader.bonus,95,false).maxHp);
    const fx={};
    Combat.executeSingleAction(Combat.createBattleUnit(lead,true),Combat.createBattleUnit(mon,false),{id:'water_gun',pp:5},fx);
    assert.equal(fx.effect,4);
    assert.ok(mon.hp>0&&mon.hp<mon.maxHp/2);
  }finally{Math.random=random;}
});

test('Water animation clips to the player, retains islands and excludes distant polygons',()=>{
  const square=(r,x=0)=>[[x-r,-r],[x+r,-r],[x+r,r],[x-r,r],[x-r,-r]];
  const lake={geometry:{type:'MultiPolygon',coordinates:[[square(.1),square(.0001)],[square(.005,.02)]]},properties:{class:'lake'}};
  const {features}=PokeEco.GbaAssets.localWater([lake],{lat:0,lon:0});
  assert.equal(features.length,1);
  const [outer,island]=features[0].geometry.coordinates;
  const hole=square(.0001);
  assert.equal(island.length,hole.length);
  assert.ok(island.every(([x,y],i)=>Math.hypot(x-hole[i][0],y-hole[i][1])<1e-10));
  const {waveRange}=PokeEco.GbaAssets;
  assert.equal(waveRange,520);
  assert.ok(outer.every(([x,y])=>Math.hypot(x,y)*111320<=waveRange/Math.cos(Math.PI/8)+1e-6));
  assert.deepEqual(outer[0],outer.at(-1));
});

test('Farewell supplies are unique and a wiped team with balls still gets medical help',()=>{
  const s=trainer();O.attach(s,true);s.bag={poke_ball:13};
  for(let i=0;i<2;i++){O.stage(s,'farewell');O.stage(s,'free');}
  assert.equal(s.bag.poke_ball,18);
  s.party[0].hp=0;s.pokedollars=200;
  assert(P.fieldAid(s));assert.equal(s.opening.nurse,'intro');assert(!P.fieldAid(s));
  assert.equal(s.bag.poke_ball,18);
});
test('Sidequests never grant vouchers, old balances remain spendable and trades protect the last specimen',()=>{
  let s=invitation();s.bag={leaf_stone:3};s.pokedollars=4000;
  for(let i=1;i<=10;i++)s.pokedex[i]={caught:true};
  s.journey.count=1;assert.equal(P.researchBalance(s),0);
  for(let i=1;i<=3;i++){
    const q={id:'test_'+i,goal:{type:'wild',count:3},done:true,thanks:'Good job!',reward:{cash:50,items:[]}};
    s.journey.requests.bug_catcher=q;
    assert(J.resolve(s,'bug_catcher',q.id));
    assert(!J.resolve(s,'bug_catcher',q.id));
    assert.equal(P.researchBalance(s),0);
  }
  assert.equal(s.pokedollars,4150);
  const old=global.localStorage;
  try {
    global.localStorage={getItem:()=>JSON.stringify(s)};
    assert.equal(P.researchBalance(PokeEco.Storage.load()),0);
    s.supplyVouchers=1;
    s=PokeEco.Storage.load();
    assert.equal(P.researchBalance(s),1);
  }finally{if(old===undefined)delete global.localStorage;else global.localStorage=old;}
  assert(P.exchangeMaterial(s,'linking_cord','',P.materialCost(s,'')));
  s=JSON.parse(JSON.stringify(s));assert.equal(P.researchBalance(s),0);
  assert(P.exchangeMaterial(s,'fire_stone','leaf_stone',P.materialCost(s,'leaf_stone')));
  assert.equal(s.bag.leaf_stone,1);assert.equal(s.pokedollars,4150);
  s.bag.leaf_stone++;assert.equal(P.materialCost(s,'leaf_stone'),null);
  s.journey.count=4;const quote=P.materialCost(s,'leaf_stone');
  assert(P.exchangeMaterial(s,'moon_stone','leaf_stone',quote));
  assert(!P.exchangeMaterial(s,'moon_stone','leaf_stone',quote));
  assert.equal(s.pokedollars,1150);assert.equal(s.bag.leaf_stone,1);
  assert.equal(P.researchBalance(s),0);
});
test('Three simultaneous Care Centre stays have separate offers and only one offer per stay',()=>{
  const s=invitation();s.journey.count=5;
  for(const uid of ['a','b','c']){
    const stay={mon:{speciesId:1,uid},returned:true,eggEligible:true,startedAt:1000};
    assert(P.nurseryOffer(s,stay));assert(!P.nurseryOffer(s,stay));
  }
  assert.equal(s.pokenavInbox.filter(m=>m.nurseryEgg).length,3);
  const m=s.party[0];assert.equal(P.carePrice(s,m,true)-P.carePrice(s,m),3000);
});
test('League guests and cumulative goals respect assignment and completion',()=>{
  const s=invitation();next(s);J.greet(s,J.currentMatch(s));
  const j=s.journey;j.step=2;
  assert(!J.trainingEncounter(s,{biome:'park'},()=>0));receive(s);
  assert(!J.trainingEncounter(s,{onWater:true},()=>0));
  assert(J.trainingEncounter(s,{biome:'park'},()=>0));
  j.count=5;j.step=2;j.stats={};j.practice=0;
  assert(J.chooseRoute(s,J.view(s).key,'alternate'));
  for(let i=0;i<19;i++){J.record(s,'throw',{grade:2});J.record(s,'throw',{grade:0});}
  assert(!J.view(s).ready);J.record(s,'throw',{grade:3});assert(J.view(s).ready);
  assert.equal(j.practice,20);
});
test('Misty is possible inland and duplicate catches count only once on the alternate road',()=>{
  const s=invitation();next(s);J.greet(s,J.currentMatch(s));receive(s);
  const j=s.journey;Object.assign(j,{count:1,step:2,stats:{}});
  assert(J.chooseRoute(s,J.view(s).key,'land'));
  for(let i=0;i<16;i++)J.record(s,'feed');
  assert(J.view(s).ready);Object.assign(j,{phase:'road',alerted:false,stats:{},roadSpecies:[],route:null});
  assert(J.chooseRoute(s,J.view(s).key,'alternate'));
  for(const id of [1,1,4,7,19])J.record(s,'catch',{id});
  assert(!j.stats.dex);J.record(s,'catch',{id:16});assert.equal(j.stats.dex,3);
});

test('Gym Leaders keep their planned attacks and balanced levels when rebuilt',()=>{
  for(const g of PokeEco.Kanto.gyms){
    const step=g.steps[5];
    for(const [index,{species,moves}] of step.team.entries()){
      const mon=Combat.gymOpponent([{level:23}],index,step.bonus,species,true);
      Combat.ensureCombatState(mon);
      assert.deepEqual(mon.moves.map(m=>m.id),moves);
      assert.equal(mon.level,23+step.training.offset+(index?step.training.aceStep:0));
      assert.equal(mon.gymHpFactor,step.training.hp);
    }
  }
});
test('Field encounters keep Nincada exclusive to Dig and Pichu exclusive to eggs',()=>{
  const rng=Math.random;
  let seed=4342;
  try{
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(const badges of [0,3,8]){
      const env={badges,partyLevel:8,biome:'mountain',weather:'clear',time:'day',tempC:23,osmTags:['peak'],humidity:80};
      for(const roll of [E.rollDigOutcome,E.rollHeadbuttOutcome,E.rollCutOutcome,E.rollRockSmashOutcome]){
        let valid=0;
        for(let i=0;i<250;i++){
          const out=roll(env);
          if(out.type!=='encounter')continue;
          assert(out.encounter);assert.notEqual(172,out.encounter.speciesId);if(out.encounter.speciesId===290)assert.equal(roll,E.rollDigOutcome);valid++;
        }
        assert(valid>0);
      }
    }
  }finally{Math.random=rng}
});

test('Oak supplies survive jumping directly over the fifth registration without repeat claims',()=>{
  const s=trainer();O.attach(s,true);O.stage(s,'farewell');O.stage(s,'free');
  s.pokedex[8]={caught:true};
  P.sync(s);P.sync(s);
  assert.equal(s.bag.poke_ball,10);
});

test('Every full defeat calls Joy and costs more than forfeiting, without charging twice',()=>{
  for(const mode of ['trainer','wild'])for(const final of [false,true])for(const cash of [0,1,201,50000]){
    const s=trainer();O.attach(s);s.contacts.nurse_joy='Joy';s.pokedollars=cash;
    s.bag.revive=9;s.bag.poke_ball=9;s.party[0].hp=0;s.opening.wiped=true;
    assert(O.health(s));assert.equal(O.visitor(s),'nurse_joy');
    const b={mode,trainerNpc:mode==='trainer'?{gym:{final}}:null,foeTeam:[{level:23}]};
    const exit=Combat.trainerPenalty(s,b);
    const cost=Combat.settleTrainerLoss(s,b,true);
    assert(cash?cost>exit:!cost);assert.equal(Combat.settleTrainerLoss(s,b,true),cost);
    assert.equal(s.pokedollars,cash-cost);assert(s.pokedollars>=0);
    O.healed(s,'Joy');s.party[0].hp=10;O.health(s);s.party[0].hp=0;
    O.health(s);assert.equal(O.visitor(s),'nurse_joy');
  }
});
test('Kanto leaders can issue original goals as independent repeatable requests',()=>{
  const {gyms,pools}=PokeEco.Kanto;
  for(const [i,g] of gyms.entries()){
    const tasks=pools[i+1].tasks;
    for(const {goal} of g.steps)if(goal?.alternative||goal?.type==='evolvedWin'){
      const target=tasks.find(t=>t.type===goal.type&&t.count===(goal.type==='evolvedWin'?14:goal.count));
      assert(target?.weight>0,g.name+' '+goal.type);assert(!target.alternative);
    }
  }
  const s=invitation(),j=s.journey;
  Object.assign(j,{count:2,phase:'task',step:0,sideClock:1000});
  s.contacts.leader_1='Misty';
  assert(J.offer(s,'leader_1',()=>.9999));const q=j.requests.leader_1;
  assert.equal(q.goal.type,'excellentCast');receive(s);
  for(let i=0;i<25;i++)J.record(s,'throw',{grade:3});assert(!q.done);
  for(let i=0;i<6;i++)J.record(s,'excellentCast');assert(q.done);
});
test('Permanent training pass is optional, post-League, single purchase and leaves base fee intact',()=>{
  const s=invitation();s.pokedollars=P.carePassPrice;s.journey.count=7;
  assert(!P.buyCarePass(s));s.journey.count=8;s.pokedollars--;assert(!P.buyCarePass(s));
  s.pokedollars++;assert(P.buyCarePass(s));assert.equal(s.pokedollars,0);
  const loaded=JSON.parse(JSON.stringify(s));loaded.pokedollars=50000;
  assert(!P.buyCarePass(loaded));assert.equal(loaded.pokedollars,50000);
  assert.equal(P.carePrice(loaded,s.party[0],true),P.carePrice(loaded,s.party[0]));
});

test('only a defeated trainer party gets an instant rescue, one charge and one welcome kit',()=>{
  const s=trainer();O.attach(s);s.opening.kit=false;s.pokedollars=4500;
  const b={mode:'trainer',foeTeam:[{level:10}],trainerNpc:{}};
  const before=s.pokedollars,penalty=Combat.wipePenalty(s,b);
  s.bag.potion=0;s.bag.revive=0;
  s.party.push(E.createStarterPokemon(7,{}));
  Combat.healPartyFull(s.party);s.party[0].hp=0;assert(!O.rescueTrainer(s,b,'Nurse Joy'));
  for(const m of s.party){m.hp=0;m.status='PSN';m.moves[0].pp=0}
  assert(!O.rescueTrainer(s,{mode:'wild'},'Nurse Joy'));
  assert.equal(s.pokedollars,before);
  const r=O.rescueTrainer(s,b,'Nurse Joy');
  assert(r.first&&r.kit&&r.paid===penalty&&penalty>0);
  assert(s.party.every(m=>m.hp===m.maxHp&&m.moves[0].pp===m.moves[0].maxPp&&!m.status));
  assert.equal(s.contacts.nurse_joy,'Nurse Joy');
  assert.equal(s.pokedollars,before-penalty);
  assert(!s.opening.nurse&&!s.opening.wiped);
  for(const m of s.party)m.hp=0;
  assert(!O.rescueTrainer(s,b,'Nurse Joy'));
  assert.equal(s.pokedollars,before-penalty);
  const again=O.rescueTrainer(s,{mode:'trainer',foeTeam:b.foeTeam,trainerNpc:{}},'Nurse Joy');
  assert(!again.first&&!again.kit);
  assert.equal(s.bag.revive,4);assert.equal(s.bag.potion,5);
});

test('progress popups count real gains, including alternatives, without crediting the skipped route',()=>{
  const s=invitation(), j=s.journey;
  Object.assign(j,{count:1,phase:'task',step:2,stats:{},practice:0,alerted:false});
  const goal=PokeEco.Kanto.gyms[1].steps[2].goal;
  const take=()=>P.missionCounters(s);
  let before=take();
  assert.deepEqual(P.missionGains(null,before),[]);
  assert.deepEqual(P.missionGains(before,take()),[]);
  assert(J.chooseRoute(s,J.view(s).key,'land'));
  j.practice=goal.alternative.count-1;
  before=take();
  J.record(s,goal.alternative.event,{grade:3});
  const result=P.missionGains(before,take());
  assert.equal(result.length,1);assert.equal(result[0][1].label,goal.alternative.label);
  assert.equal(result[0][1].value,goal.alternative.count);
  before=take();next(s);
  assert.deepEqual(P.missionGains(before,take()),[]);
  s.contacts.fisherman='Rob';s.bag.old_rod=1;
  before=take();s.rodLog={good_rod:{landed:1,casts:1}};
  assert.deepEqual(P.missionGains(before,take()).map(([id])=>id),['good_rod_hook','good_rod_cast']);
  before=take();s.pokedex[55]={caught:true};
  const changes=P.missionGains(before,take()).map(([id])=>id);
  assert(changes.includes('dex_main')&&changes.includes('good_rod_water'));
});

test('nest cadence stays within bounds and failed releases keep the remaining stock',()=>{
  const n={active:true,left:10,delay:40000,expires:7200000};
  assert(!N.tick(n,7000,7000,true,()=>true));
  assert(!N.tick(n,18000,1000,true,()=>false));
  assert.equal(n.left,10);
  assert(N.tick(n,19000,1000,true,()=>true));
  assert(n.delay>=5000&&n.delay<=8000);
  assert.equal(n.left,9);
});

test('Caretaker celebrates the individual partner before the benefit and keeps one mail per milestone',()=>{
  const s=trainer(),m=s.party[0];
  s.friendshipIntroduced=true;s.contacts.caretaker='Mia';m.nickname='Pip';
  for(const [level,description] of [[80,/Cut/],[140,/field battle/],[200,/bounce/],[255,/gifts/]]){
    m.friendship=level;
    assert(P.friendshipNews(s,m));
    const msg=s.pokenavInbox[0];
    assert.equal(msg.contact,'caretaker');assert.equal(msg.sender,'Mia');
    assert(msg.leadReplies[0].includes('Pip'));
    assert.match(msg.body,description);
    assert(!P.friendshipNews(s,m));
  }
  assert.match(s.pokenavInbox[0].leadReplies[0],/best friends/);
});
test('league starts after two minutes of free field time and waits for the invitation to be read',()=>{
  const s=trainer();O.attach(s,true);
  s.opening.stage='bird';
  for(let i=0;i<70;i++)O.tick(s,2);
  assert.equal(s.journey.seconds,0);
  s.opening.stage='free';
  for(let i=0;i<59;i++)O.tick(s,2);
  assert.equal(s.journey.phase,'waiting');
  O.tick(s,2);assert.equal(s.journey.phase,'start');
  J.record(s,'wild');assert(!J.view(s).ready);
  receive(s);
  const old=P.missionCounters(s);
  J.record(s,'wild');assert(!J.view(s).ready);
  J.record(s,'walk',{amount:1000});assert(J.view(s).ready);
  assert.equal(P.missionGains(old,P.missionCounters(s))[0][1].finish,'League step complete');
});

test('a full nest rotates older visitors and runs dry while the player stands still',()=>{
  for(const rng of [()=>0,()=>.9999]){
    const n={id:'a',left:22,expires:5000},save=trainer();save.bag.razz_berry=1;
    assert(N.feed(save,n,'razz_berry',0));
    const field=Array.from({length:5},()=>({encounter:{},createdAt:0}));
    let releases=0;
    for(let now=1500;now<=180000;now+=1500){
      N.tick(n,now,1500,true,()=>{
        const slot=N.room(n.id,field,5,now);
        if(!slot.available)return false;
        if(slot.replace){
          assert(now-slot.replace.createdAt>=30000);
          assert(!slot.replace.encounter.shiny);
          field.splice(field.indexOf(slot.replace),1);
        }
        field.push({encounter:{nestId:n.id,shiny:!releases},createdAt:now});
        releases++;
        return true;
      },rng);
      if(now===4500)assert.equal(releases,3);
      assert(field.length<=11);
    }
    assert.equal(releases,22);
    assert.equal(n.left,0);
    assert.equal(field.filter(s=>!s.encounter.nestId).length,5);
    assert(field.some(s=>s.encounter.shiny));
  }
});

test('Brock sends one field guide request after the Idle upgrade with no fast repeats',()=>{
  let s=trainer();s.journey={count:1};O.attach(s);receive(s);
  minutes(s,3);
  assert(s.pokenavInbox.some(m=>m.leagueIdle));
  assert.equal(J.requestWait(s),15);
  assert(!J.offer(s,'leader_0'));
  s.activeIdleSession={};minutes(s,8);delete s.activeIdleSession;
  s=JSON.parse(JSON.stringify(s));
  for(let i=0;i<15;i++)J.tick(s,1,()=>.99);
  const j=s.journey,q=j.requests.leader_0;
  assert(q);assert.equal(j.serial,1);
  J.record(s,'victory',{uid:'starter'});assert.deepEqual(q.stats,{});
  receive(s);
  for(const uid of ['starter','starter'])J.record(s,'victory',{uid});
  assert(!q.done);assert.equal(q.stats.finish,1);
  J.record(s,'victory',{uid:'pidgey'});assert(q.done);
  assert.equal(j.stats.side,1);
  assert(J.resolve(s,'leader_0',q.id));assert(!J.resolve(s,'leader_0',q.id));
  minutes(s,4);assert(!J.offer(s,'leader_0'));
  minutes(s,1);assert(J.offer(s,'leader_0',()=>0));
  assert.notEqual(j.requests.leader_0.goal.type,'finish');
});
test('Brock respects a recent request and all his repeatable tasks have a working event and message',()=>{
  const s=trainer();s.journey={count:1};O.attach(s);receive(s);
  s.journey.serial=1;
  minutes(s,4);assert(!s.journey.requests.leader_0);
  minutes(s,1);assert(s.journey.requests.leader_0);
  const pool=PokeEco.Kanto.pools[1];
  for(const goal of pool.tasks){
    const test=structuredClone(s);
    const q=test.journey.requests.leader_0;
    q.goal=goal;receive(test);
    assert(goal.message && goal.thanks && J.describe(goal));
    for(let i=0;i<goal.count;i++){
      const ev={size:'catch',typed:'catch',finish:'victory',typedWin:'victory',moveWin:'victory',useMove:'hit'}[goal.type]||goal.type;
      J.record(test,ev,{id:goal.type==='field'?i:74,size:'XL',uid:'test'+i,move:'Rock'});
    }
    assert(q.done,goal.type);
  }
});

test('Misty waits for a choice, preserves it across reloads and only credits the chosen route',()=>{
  for(const step of [2,4])for(const route of ['fish','land']){
    const s=invitation(),j=s.journey;
    Object.assign(j,{count:1,phase:'task',step,alerted:false,stats:{},practice:0});
    const goal=PokeEco.Kanto.gyms[1].steps[step].goal;
    const land=step===2?'feed':'throw';
    const card=J.view(s);assert(card.choice.select);
    J.record(s,goal.type);J.record(s,land,{grade:3});
    assert.equal(j.practice,0);assert.deepEqual(j.stats,{});
    assert(!J.chooseRoute(s,'expired',route));
    assert(J.chooseRoute(s,card.key,route));assert(!J.chooseRoute(s,card.key,'land'));
    const saved=JSON.parse(JSON.stringify(s));
    assert(!J.view(saved).choice);
    J.record(saved,goal.type);J.record(saved,land,{grade:3});
    assert.equal(saved.journey.practice,route==='land'?1:0);
    assert.equal(saved.journey.stats[goal.type]||0,route==='fish'?1:0);
    for(let i=1;i<(route==='fish'?goal.count:goal.alternative.count);i++)J.record(saved,route==='fish'?goal.type:land,{grade:3});
    assert(J.view(saved).ready);next(saved);
    assert(!J.chooseRoute(saved,card.key,'fish'));
  }
});
test('Rare Candy is an outside-battle, single-level item, never sold, consumed once',()=>{
  const s=trainer(),m=s.party[0],item=Data.ITEMS.rare_candy;
  assert(!P.canBuy(s,item.id));
  m.level=99;m.xp=90;s.bag.rare_candy=2;
  assert(!Combat.useMedicine(m,item,s.bag,{mon:m}));
  assert(Combat.useMedicine(m,item,s.bag));assert.equal(m.level,100);assert.equal(m.xp,0);
  assert(!Combat.useMedicine(m,item,s.bag));assert.equal(s.bag.rare_candy,1);
  const old=Math.random;
  try{Math.random=()=>.3995;assert.equal(E.rollGroundItemBall(s).item.id,item.id);
    assert.notEqual(E.rollGroundItemBall(s,true).item?.id,item.id);
  }finally{Math.random=old}
  const a=invitation();a.journey.count=1;a.journey.seconds=200;a.contacts.leader_0='Brock';
  assert(J.offer(a,'leader_0',()=>0));const q=a.journey.requests.leader_0;
  assert(q.reward.items.find(g=>g.item===item.id));receive(a);q.done=true;
  J.resolve(a,'leader_0',q.id);J.resolve(a,'leader_0',q.id);
  assert.equal(a.bag.rare_candy,1);
});
test('a fast endpoint trip grants no hiking loot or distance',()=>{
  const s=trainer(),startCoords={lat:0,lon:0};
  const r=PokeEco.IdleModes.resolveSession({modeId:'trail_hike',startCoords,simulatedMinOverride:30},{lat:1,lon:0},{biome:'park'},s);
  assert.equal(r.simulatedMeters,0);assert.equal(r.manualEncounters.length+r.itemsEarned.length,0);
  assert.match(r.highlights[0],/Vehicle/);
});
test('migration, astronomy and holiday windows share the local date, but do not simulate a sky event',()=>{
  const sky=PokeEco.Meteors,env={lat:42,lon:0,utcOffsetSec:0,biome:'park',weather:'clear',time:'day',badges:0,osmTags:[]};
  const t=Date.parse('2026-03-20T12:00Z');
  for(let d=-4;d<=4;d++){
    const date=t+86400000*d;
    assert.equal(sky.calendar(env,date).season,Math.abs(d)<=3?'spring':undefined);
    assert.equal(sky.calendar({...env,lat:-42},date).season,Math.abs(d)<=3?'autumn':undefined);
    if(Math.abs(d)<=1)assert(sky.report(env,date).includes(['tomorrow','today','yesterday'][d+1]));
  }
  const rows=(date,time='day')=>E.computeSpawnTable({...env,time},new Date(date)).rows;
  for(const [day,pattern] of [['2026-02-14',/Valentine/],['2026-10-31',/Halloween/]]){
    for(let d=-2;d<=2;d++){
      const r=rows(Date.parse(day)+86400000*d).filter(r=>pattern.test(r.reasons.join()));
      assert.equal(r.reduce((n,r)=>n+r.percent,0)>25,Math.abs(d)<=1);
    }
  }
  for(const [day,time,id] of [['2026-08-12','day',338],['2026-03-03','night',337],['2027-08-13','night',35]]){
    const visitors=rows(day,time);assert(visitors.some(r=>r.species.id===id&&/eclipse window|Perseids/.test(r.reasons.join())));
  }
  assert.match(sky.report(env,Date.parse('2027-08-12')),/Perseids peak is tomorrow/);
  assert.match(sky.report(env,Date.parse('2027-08-14')),/Perseids peak was yesterday/);
  assert.match(sky.report({...env,utcOffsetSec:-36000},Date.parse('2027-08-13T01:00Z')),/Perseids peak is today/);
});

test('Friday-only Lapras follows the map date for Super Rod catches and natural spawns',()=>{
  const date=new Date('2026-10-16T01:00Z');
  for(const [zone,friday] of [[-3,false],[0,true],[10,true]]){
    const env={biome:'saltwater',onWater:true,osmTags:[],tempC:8,time:'day',utcOffsetSec:zone*3600,badges:8};
    assert.equal(E.fishingPool('super_rod',env,+date).some(([id])=>id===131),friday);
    assert.equal(E.computeSpawnTable(env,date).rows.some(r=>r.species.id===131),friday);
  }
});

test('Misty and Sabrina two-route exercises wait for a selection and keep old partial progress',()=>{
  let exercises=0;
  for(const [count,gym] of PokeEco.Kanto.gyms.entries())for(const [step,entry] of gym.steps.entries()){
    if(!entry.goal?.alternative)continue;
    exercises++;
    const s=invitation(),j=s.journey,t=entry.goal,a=t.alternative;
    Object.assign(j,{count,step,phase:'task',stats:{[t.type]:1},practice:1,alerted:false,route:null});
    const event=a.event==='accurate'?'throw':a.event==='peaceful'?'catch':a.event;
    const params={id:19,grade:3,battled:false};
    J.record(s,event,params);
    assert.equal(j.practice,1);assert.equal(j.stats[t.type],1);
    const card=J.view(s);assert.equal(card.choice.routes.length,2);
    assert(J.chooseRoute(s,card.key,'alternate'));assert(!J.chooseRoute(s,card.key,'primary'));
    for(let i=2;i<a.count;i++)J.record(s,event,params);
    assert.equal(j.stats[t.type],1);assert(!J.view(s).ready);
    J.record(s,event,params);assert(J.view(s).ready);assert(!J.view(s).choice);
    next(s);assert.equal(j.route,null);
  }
  assert.equal(exercises,3);
});
test('Each road leaves the rest of the checklist open, preserves saved routes and handles dex exhaustion',()=>{
  for(let count=1;count<=7;count++){
    const s=invitation(),j=s.journey;
    Object.assign(j,{count,step:-1,phase:'road',stats:{},roadSpecies:[],alerted:false,route:null,useDistinct:false});
    J.record(s,'dex');J.record(s,'catch',{id:1});
    assert.equal(j.stats.catch,1);assert(!j.stats.dex);assert.deepEqual(j.roadSpecies,[]);
    const card=J.view(s);
    const primary=structuredClone(s);
    assert(J.chooseRoute(primary,card.key,'primary'));J.record(primary,'catch',{id:4});
    assert.deepEqual(primary.journey.roadSpecies,[]);J.record(primary,'dex');assert.equal(primary.journey.stats.dex,1);
    for(const sp of Data.SPECIES_LIST)s.pokedex[sp.id]={caught:true};
    assert(J.view(s).choice.unavailable);assert(!J.chooseRoute(s,card.key,'primary'));
    assert(J.chooseRoute(s,card.key,'alternate'));J.record(s,'dex');assert(!j.stats.dex);
    const target=count===3?30:count+4;
    for(let i=1;i<target;i++)J.record(s,'catch',{id:i});
    J.record(s,'catch',{id:1});
    assert(!j.stats.dex);
    J.record(s,'catch',{id:target});
    assert.equal(j.stats.dex,count+2);assert(!J.view(s).choice);
  }
});
test('Legacy Study and Café routes keep saved work and never start another job',()=>{
  for(const [role,key,event,mode,prior] of [['chef','cafe','harvest','cafe_meal','harvests'],['oak','study','catch','study_focus','samples']]){
    const s=trainer();s.contacts[role]=role;
    const j={id:role+'_test',key,count:0,need:1,role,detail:'Choose',reward:'Gift',[prior]:1};
    s.fieldJobs={[role]:j};const primary=structuredClone(s);
    F.record(s,event,{id:16});assert.equal(j[prior],1);
    assert(F.chooseRoute(s,role,j.id,1));assert.equal(j.count,1);
    assert(!F.chooseRoute(s,role,j.id,0));
    const finish=x=>F.record(x,key==='study'?'idle':'cafe',{mode});
    finish(s);assert.equal(j.count,1);
    F.record(s,event,{id:16});F.record(s,event,{id:16});assert(F.current(s,role).ready);
    assert(F.chooseRoute(primary,role,j.id,0));finish(primary);assert(F.current(primary,role).ready);
  }
});
test('Equal square-root XP across sizes 1 to 6 for wins and catches, with no solo penalty',()=>{
  const foe={speciesId:19,level:20};
  for(let n=1;n<=6;n++){
    const party=Array.from({length:n},(_,i)=>({uid:'p'+i,level:45,hp:1,speciesId:1,xp:0}));
    const wins=Combat.victoryAwards(party,party[0],foe,false,true);
    assert.equal(wins.length,n);
    assert(wins.every(r=>r.xp===Math.round(Combat.calculateVictoryXp(foe,false)/Math.sqrt(n))));
    const xp=E.awardSharedCatchXp(party,foe,null,{});
    assert(party.every(m=>m.xp===Math.round(xp.gained/Math.sqrt(n))));
    const solo=E.awardSharedCatchXp(party,foe,null,{save:{battleExpShare:false}});
    assert.equal(solo.awards.length,1);assert.equal(solo.awards[0].xp,solo.gained);
  }
});

test('Fixed gym exercises keep completion, translate progress and require no route click',()=>{
  for(const [count,type,n,old,previous,alt] of [[2,'wild',20,'level',12,20],[3,'feed',18,'harvest',12,18],
    [3,'peaceful',16,'nest',4,16],[4,'status',15,'status',15,30],[6,'size',12,'size',12,40],[7,'stronger',30,'stronger',20,50]]){
    const step=PokeEco.Kanto.gyms[count].steps.findIndex(e=>e.goal?.type===type);
    assert(step>=0);
    const s=invitation(),j=s.journey;
    Object.assign(j,{count,step,phase:'task',fixedExercise:false,route:'alternate',practice:alt/2,stats:{},alerted:false});
    J.migrate(s);assert(!J.view(s).choice);assert.equal(j.stats[type],Math.floor(n/2));
    J.migrate(s);assert.equal(j.stats[type],Math.floor(n/2));
    while(j.stats[type]<n){
      const before=j.stats[type];
      J.record(s,['peaceful','size'].includes(type)?'catch':type,{id:1,battled:false,size:'XS'});
      assert.equal(j.stats[type],before+1);
    }
    assert(J.view(s).ready);
    Object.assign(j,{stats:{[old]:previous},fixedExercise:false,practice:0,route:'primary'});
    J.migrate(s);assert(J.view(s).ready);
  }
});
test('Regional conditions distinguish marine fog, dust, sustained wet seasons and high freshwater',()=>{
  const classify=PokeEco.WorldApi.regionalWeather, date=new Date('2026-07-07T12:00Z');
  const land={lat:18,lon:73,biome:'park',weather:'fog',humidity:85,tempC:26,badges:3,osmTags:[]};
  assert(!classify(land,date).fog);
  const coast={...land,biome:'beach'},dust={...land,weather:'windy',dust:90,windKmh:32,humidity:20,biome:'desert'};
  assert(classify(coast,date).fog);assert(classify(dust,date).dust);assert(!classify({...dust,humidity:80},date).dust);
  const wet={...land,biome:'wetland',weather:'rain',rainHistory:[31,22,18],soilMoisture:.4};
  assert(classify(wet,date).monsoon&&classify(wet,date).highWater);
  assert(!classify({...wet,rainHistory:[75,0,0]},date).monsoon);
  assert(!classify(wet,new Date('2026-02-10')).monsoon);
  assert(!classify({...wet,biome:'city'},date).highWater);
  for(const e of [wet,coast,dust])for(const label of classify(e,date).labels){
    assert(E.computeSpawnTable(e,date).rows.some(r=>r.reasons.some(reason=>reason.startsWith(label))),label);
  }
});
test('Passing visitors share a single event-only bonus and respect open water',()=>{
  const env={lat:41,lon:0,biome:'city',badges:0,weather:'clear',time:'day',osmTags:[]};
  const guests=(date,e=env)=>E.computeSpawnTable(e,new Date(date+'T12:00Z')).rows.filter(r=>r.reasons.some(v=>v.startsWith('Passing seasonal')));
  assert(guests('2026-03-20').length>0);
  assert(!guests('2026-03-26').length);
  assert(!guests('2026-03-20',{...env,onWater:true,biome:'saltwater'}).length);
});
require('../js/engine/trail');
test('Checkpoint hikes reject jitter and cars, retain loops and exclude pauses',()=>{
  const T=PokeEco.Trail,point=(lat,min)=>({lat,lon:0,at:min*60000,accuracy:5});
  let t={phase:'active',since:0,elapsed:0,meters:0,last:point(0,0),revision:0,checkpoints:1};
  t=T.step(t,'save',point(.00006,1));assert.equal(t.meters,0);
  t=T.step(t,'save',point(.01,15));assert.equal(t.rawMeters,1112);assert.equal(t.meters,1777);
  t=T.step(t,'pause',point(0,30),1800000);assert.equal(t.rawMeters,2224);assert.equal(t.meters,3286);
  t=T.step(t,'resume',point(.2,90),5400000);
  t=T.step(t,'finish',point(.3,95),5700000);
  assert.equal(t.rawMeters,2224);assert.equal(t.meters,3286);assert.equal(t.elapsed,2100000);assert.equal(t.phase,'pending');
  assert.throws(()=>T.step(t,'resume',point(0,100)));
  const s=trainer(),r=PokeEco.IdleModes.resolveSession({modeId:'trail_hike',startedAt:Date.now()-t.elapsed,startCoords:point(0,0),walk:t,startEnvSnapshot:{biome:'park'}},t.last,{},s);
  assert.equal(r.simulatedMeters,3286);assert(r.manualEncounters.length<=3);
});

test('Three days of wet history do not shift current daylight or UV to an earlier date',async()=>{
  const original=global.fetch;
  try{
    global.fetch=async url=>({ok:true,json:async()=>url.includes('air-quality')?{}:{
      utc_offset_seconds:0,current:{weather_code:61,relative_humidity_2m:85},
      hourly:{rain:Array(96).fill(1),uv_index:[...Array(72).fill(1),...Array(24).fill(7)]},
      daily:{sunrise:['old','old','old','today-am'],sunset:['old','old','old','today-pm']}
    }});
    const w=await PokeEco.WorldApi.fetchLiveWeather(18.93,72.84);
    assert.equal(w.uvIndex,7);assert.equal(w.sunrise,'today-am');assert.equal(w.sunset,'today-pm');
    assert.deepEqual(w.rainHistory,[24,24,24]);
  }finally{global.fetch=original}
});

require('../js/engine/conditions');
test('Every field preset produces an eligible table and leaves source values untouched',()=>{
  const base={lat:35,lon:140,weather:'rain',biome:'city',badges:4,osmTags:[],time:'day',season:'Winter'};
  const original=JSON.stringify(base), date=new Date('2026-04-11T06:00Z');
  const C=PokeEco.Conditions;
  for(const id of Object.keys(C.choices)){
    const env={...base,...C.patch(id,base,{},+date)};
    const table=E.computeSpawnTable(env,date);
    assert(table.rows.length>0&&table.totalWeight>0,id);
    assert(!table.rows.some(r=>PokeEco.FieldRules.blockedInWild(r.species.id)),id);
    if(env.conditionPreview.region)assert.equal(table.derived.regionalWeather.length,1,id);
    if(id==='chorus')assert(table.rows.some(r=>r.reasons.includes('Dawn chorus ×2')));
    if(id==='meteor')assert(PokeEco.Meteors.active(env,+date));
    if(id==='blood')assert.equal(env.astroEvent,'Blood Moon');
    if(id==='full')assert.equal(env.moonIlluminationPct,100);
    if(id==='heat')assert(table.derived.heatwave);
    if(id==='deepFreeze')assert(table.derived.coldSnap);
    if(id==='Solstice (June)')assert.equal(PokeEco.Meteors.calendar(env,+date).season,'summer');
  }
  assert.equal(C.patch('Solstice (June)',{lat:-31}).season,'Winter');
  assert.equal(C.patch('downpour',base,{tempC:0,rainMm:6}).tempC,0);
  assert.equal(JSON.stringify(base),original);
});
test('Rod difficulty keeps Old Rod and reduced motion accessible and rewards accurate casts',()=>{
  const roll=(rod,accuracy,n=0,reduce=false)=>E.fishingPattern(rod,accuracy,reduce,()=>n);
  assert.equal(roll('old_rod',0).double,false);
  assert.deepEqual(['old_rod','good_rod','super_rod'].map(rod=>roll(rod,0).windowMs),[3200,2800,2400]);
  assert(roll('good_rod',0,.09).double);assert(!roll('good_rod',0,.10).double);
  assert(roll('super_rod',0,.19).double);assert(!roll('super_rod',0,.2).double);
  assert(roll('super_rod',1).windowMs>roll('super_rod',0).windowMs);
  assert.deepEqual(roll('super_rod',0,0,true),{windowMs:4200,double:false});
  const original=Math.random;
  try{
    for(let i=0;i<100;i++){
      const rolls=[.99,(i+.5)/100];Math.random=()=>rolls.length?rolls.shift():original();
      const catchResult=E.rollFishingOutcome('old_rod',{biome:'freshwater',chefBait:true,badges:0},.8);
      assert.equal(catchResult.type,'encounter');
    }
    Math.random=()=>0;
    assert.notEqual(E.rollFishingOutcome('old_rod',{chefBait:true},.8).type,'nothing');
  }finally{Math.random=original}
});

test('Hike correction follows each accepted GPS chord and carries over long walks',()=>{
  const T=PokeEco.Trail;
  assert.deepEqual([50,100,250,500,1000,42000].map(T.curveAllowance),[.065,.105,.18,.18,.185,.32]);
  const fix=(m,at)=>({lat:m/6371000*180/Math.PI,lon:0,accuracy:6,at});
  let t={phase:'active',since:0,elapsed:0,meters:0,last:fix(0,0),revision:0,checkpoints:1};
  for(let i=1;i<=1000;i++)t=T.step(t,'save',fix(i*50,i*60000),i*60000);
  assert.equal(t.rawMeters,50000);assert.equal(t.meters,53304);
  t=T.step(t,'finish',fix(51000,61000000),61000000);
  assert.equal(t.rawMeters,51000);assert.equal(t.meters,54546);
  const old={phase:'active',since:0,elapsed:0,meters:300,last:fix(0,0),revision:0,checkpoints:2};
  assert.equal(T.step(old,'save',fix(100,100000)).meters,417);
  assert.equal(T.step(old,'save',fix(100,30000)).meters,400);
  assert.throws(()=>T.step({...old,meters:0},'finish',fix(115,900000),900000),/120 m/);
});
test('Fishing false dips are limited to two with a quieter reduced motion setting',()=>{
  const hist=[0,0,0,0];
  for(let i=0;i<100;i++)hist[E.fishingNibbles(false,()=>(i+.5)/100)]++;
  assert.deepEqual(hist,[50,40,10,0]);
  assert.equal(E.fishingNibbles(true,()=>.99),1);
});

test('Checkpoint density and measured trail length both affect the allowance',()=>{
  const T=PokeEco.Trail;
  const at=m=>({lat:0,lon:m/6371000*180/Math.PI,accuracy:7,at:m*1000});
  const walk=(total,legs)=>{
    let t={phase:'active',since:0,elapsed:0,meters:0,last:at(0),revision:0,checkpoints:1};
    for(let i=1;i<=legs;i++){
      const fix=at(i*total/legs);
      const next=T.step(JSON.parse(JSON.stringify(t)),'save',fix,fix.at);
      assert(next.meters>=t.meters);
      t=next;
    }
    return t;
  };
  assert.equal(walk(1000,1).meters,1595);
  assert.equal(walk(4000,4).meters,5560);
  assert.equal(walk(10000,1).meters,17300);
  assert(walk(10000,10).meters<walk(10000,2).meters);
  const stationary=walk(0,1);
  assert.throws(()=>T.step(stationary,'finish',at(0),3600000),/turning back/);
});

require('../js/engine/landscape');
test('Fog limits sight without altering spawns and Flash opens the view',()=>{
  const {fogRange,visibility}=PokeEco.Landscape;
  const coast=fogRange('fog',true),plain=fogRange('fog',false);
  assert.equal(visibility(500,fogRange('clear',false)),1);
  for(const range of [plain,coast]){
    assert.equal(visibility(15,range),1);
    assert.equal(visibility((range.near+range.far)/2,range),.5);
    assert.equal(visibility(range.far,range),0);
    assert.equal(visibility(150,range),0);
  }
  assert(visibility(60,plain)>visibility(60,coast));
  assert(visibility(100,fogRange('fog',true,true))>0);
});
test('Dawn chorus has local audio for an empty map and varies its call spacing',()=>{
  const files=require('node:fs'),path=require('node:path');
  const birds=new Set();
  let prev=0;
  for(let i=0;i<100;i++){
    const c=E.dawnCall([],prev,false,()=>i/100);
    assert.notEqual(c.id,prev);
    assert(c.wait>=950&&c.wait<=6200);
    assert(c.volume>0&&c.volume<.17);
    assert(files.existsSync(path.join(__dirname,'../assets/cries/legacy',c.id+'.ogg')));
    birds.add(c.id);prev=c.id;
  }
  assert(birds.size>=12);
  assert.equal(E.dawnCall([16],17,false,()=>0).id,16);
  assert.equal(E.dawnCall([],16,true,()=>0).answer,false);
});

test('Breakout poison matches battle poison and cannot damage unrelated statuses',()=>{
  for(const maxHp of [5,8,17,80,131]){
    const mon={hp:maxHp,maxHp,status:'PSN'}, battle={...mon};
    const loss=Combat.applyPoisonTick(mon);
    Combat.applyEndOfTurnStatus({mon:battle,name:'Wild'});
    assert.equal(loss,Math.max(1,Math.floor(maxHp/8)));
    assert.equal(mon.hp,battle.hp);
    mon.hp=1;
    assert.equal(Combat.applyPoisonTick(mon),1);
    assert.equal(Combat.applyPoisonTick(mon),0);
    assert.equal(mon.hp,0);
  }
  for(const status of ['BRN','SLP','FRZ','PAR',null]){
    const mon={hp:5,maxHp:16,status};
    assert.equal(Combat.applyPoisonTick(mon),0);
    assert.equal(mon.hp,5);
  }
  assert.equal(Combat.applyPoisonTick(undefined),0);
});

test('Mega Drain heals from actual HP lost, capped at missing HP',()=>{
  const attacker=Combat.createBattleUnit(Combat.createWildBattleMon({speciesId:43,level:38}),true);
  const defender=Combat.createBattleUnit(Combat.createWildBattleMon({speciesId:74,level:10}),false);
  for(const [left,missing,expected] of [[4,20,2],[1,20,1],[7,20,3],[12,1,1],[12,0,0]]){
    defender.mon.hp=left;
    attacker.mon.hp=attacker.mon.maxHp-missing;
    const before=attacker.mon.hp;
    const logs=Combat.executeSingleAction(attacker,defender,{id:'mega_drain',pp:5});
    assert.equal(defender.mon.hp,0);
    assert.equal(attacker.mon.hp-before,expected);
    assert.equal(logs.some(l=>l.includes('drained '+expected+' HP')),expected>0);
    if(!expected)assert.ok(!logs.some(l=>l.includes('drained')));
  }
});

test('Animated water blends into deep water without painting land or losing shallow color',()=>{
  const {shadeShallows,fadeWater,waveOpacity,waveRange}=PokeEco.GbaAssets;
  assert.equal(waveOpacity(165),1);
  assert.equal(waveOpacity((170+waveRange)/2),.5);
  assert.equal(waveOpacity(waveRange),0);
  for(let x=1;x<=waveRange+10;x++)assert(waveOpacity(x)<=waveOpacity(x-1));
  const width=620,height=9,data=new Uint8ClampedArray(width*height*4);
  const coverage=new Uint8Array(width*height),deep=[20,159,198],shallow=[92,209,244];
  const water={frame:{width,height,data},coverage,deep,shallow};
  for(let i=3;i<data.length;i+=4)data[i]=255;
  const pixel=x=>(4*width+x)*4;
  data[pixel(110)+3]=0;
  shadeShallows(water.frame,shallow,10,[],coverage);
  const bank=data.slice(pixel(111),pixel(111)+4);
  fadeWater(water,0,4,1);
  assert.equal(data[pixel(110)+3],0);
  assert.deepEqual(data.slice(pixel(111),pixel(111)+4),bank);
  assert.equal(data[pixel(160)+3],0);
  assert.equal(data[pixel(345)+3],128);
  assert.deepEqual([...data.slice(pixel(520),pixel(520)+4)],[...deep,255]);
  fadeWater(water,500,4,1);
  assert.equal(data[pixel(110)+3],0);
  assert.equal(data[pixel(520)+3],0);
  assert(data[pixel(111)+3]>bank[3]);
});

test('Horizon tint follows the visible sky and leaves dawn, dusk and rural nights alone',()=>{
  require('../js/engine/weatherFx.js');
  const calls=[],ctx={createLinearGradient(x,y,w,h){
    return {addColorStop(i,c){if(i===1)calls.push(c)}};
  },fillRect(x,y,w,h){assert.equal(h,92)}};
  const tint=PokeEco.WeatherOverlay.tintHorizon;
  for(const time of ['dawn','dusk','night'])tint(ctx,390,92,time,false);
  tint(ctx,390,92,'dusk',true);tint(ctx,390,0,'day',false);
  assert.deepEqual(calls,[]);
  tint(ctx,390,92,'day',false);tint(ctx,390,92,'day',true);tint(ctx,390,92,'night',true);
  assert.match(calls[0],/10,38,80/);
  assert.match(calls[1],/255,217,121/);
  assert.match(calls[2],/255,217,121/);
});

test('themed requests store the bonus once and cover every evolution material',()=>{
  const seen=new Set();
  for(const pool of PokeEco.Kanto.pools){
    const role=pool.id.replace('gym','leader_');
    for(const roll of [0,.05,.09999,.10,.999]){
      const s=invitation(),j=s.journey;
      j.count=8;j.seconds=600;j.sideClock=600;s.contacts[role]=pool.id;
      assert(J.offer(s,role,()=>roll));
      const q=j.requests[role];
      const bonus=q.reward.items.filter(i=>P.materials.includes(i.item));
      if(roll>=.10){assert.equal(bonus.length,0);continue;}
      assert.equal(bonus.length,1);
      const id=bonus[0].item;
      assert(Data.ITEMS[id]);seen.add(id);
      receive(s);q.done=true;
      const restored=JSON.parse(JSON.stringify(s)),before=restored.bag[id]||0;
      assert(J.resolve(restored,role,q.id));assert(!J.resolve(restored,role,q.id));
      assert.equal(restored.bag[id],before+1);
    }
  }
  assert.deepEqual([...seen].sort(),P.materials.slice().sort());
});
test('material slots follow terrain and water, without changing result kinds',()=>{
  const old=Math.random;
  function draw(fn,...rolls){Math.random=()=>rolls.shift()??0;return fn().item.id;}
  try{
    const rock=env=>draw(()=>E.rollRockSmashOutcome(env),.4,.01,0);
    const dig=env=>draw(()=>E.rollDigOutcome(env),.4,.9,.01,0);
    const fish=biome=>draw(()=>E.rollFishingOutcome('old_rod',{biome}),.9,.1,.9,.02,.99);
    assert.equal(rock({biome:'volcanic'}),'fire_stone');
    assert.equal(rock({osmTags:['power']}),'thunder_stone');
    assert.equal(rock({nearWater:true}),'water_stone');
    assert.equal(dig({biome:'forest'}),'leaf_stone');
    assert.equal(dig({biome:'industrial'}),'up_grade');
    assert.equal(dig({biome:'mountain'}),'moon_stone');
    assert.equal(fish('freshwater'),'dragon_scale');
    assert.equal(fish('saltwater'),'deep_sea_scale');
    assert.equal(draw(()=>E.rollGroundItemBall({},true),.941),'prism_scale');
  }finally{Math.random=old;}
});

test('Celadon tracks 30 distinct catches, preserves finished routes and leaves five new entries as the other option',()=>{
  const s=invitation(),j=s.journey;
  Object.assign(j,{count:3,phase:'road',step:-1,stats:{},seen:[],roadSpecies:[],alerted:false,route:null,useDistinct:false});
  const card=J.view(s);
  assert.match(card.choice.routes[0],/0\/5$/);
  assert.match(card.choice.routes[1],/0\/30$/);
  const old=structuredClone(s);
  Object.assign(old.journey,{route:'alternate',stats:{dex:5},roadSpecies:[1,2,3,4,5,6,7]});
  assert.equal(J.view(old).objectives.find(o=>o.type==='distinct').count,7);
  j.useDistinct=true;
  const previous=structuredClone(s);
  previous.journey.stats.dex=5;
  J.migrate(previous);
  assert.equal(J.view(previous).objectives.find(o=>o.type==='distinct').count,5);
  J.migrate(s);
  for(let n=1;n<=29;n++)J.record(s,'catch',{id:n});
  assert.equal(J.view(s).objectives.find(o=>o.type==='distinct').count,30);
  assert.equal(j.stats.dex,29);
  J.record(s,'catch',{id:30});assert.equal(j.stats.dex,30);
});
