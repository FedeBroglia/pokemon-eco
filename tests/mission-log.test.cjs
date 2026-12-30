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
function player(){
  const s=trainer();O.attach(s);L.migrate(s);return s;
}
test('Survey counts three changes, gives one timed lead, then tracks Castform separately',()=>{
  const s=player(),env={weather:'rain',tempC:18};
  Object.assign(s.journey,{count:1,serial:1,sideClock:300});
  const now=Date.now();
  assert(M.sampleWeather(s,env,now));
  assert(!M.sampleWeather(s,{weather:'clear'},now+120000));
  assert(L.respond(s,s.pokenavInbox.find(m=>m.starts===M.climateSurvey),true));
  const m=s.missions.active.find(m=>m.id===M.climateSurvey);
  const sky=(weather,minutes,extra)=>M.sampleWeather(s,{weather,...extra},now+60000*minutes);
  assert.equal(m.progress.samples,0);
  assert(!sky('clear',.99));
  assert(!sky('rain',1,{tempC:31}));
  assert(!sky('rain',5));
  assert(!sky('partly_cloudy',6,{weatherSource:'Offline Fallback (no connection)'}));
  assert(!sky('clear',7,{sourceMode:'Manual Override'}));
  M.recordEvent(s,'weather_sample',{amount:3});
  assert.equal(m.progress.samples,0);
  assert(sky('partly_cloudy',8));
  assert(!sky('clear',8));
  assert(!sky('partly_cloudy',9));
  assert(sky('clear',10));
  assert(!L.claim(s,M.climateSurvey));
  assert(sky('rain',11));
  assert.equal(m.progress.samples,3);
  assert(L.ready(s).some(m=>m.id===M.climateSurvey));
  assert(L.claim(s,M.climateSurvey));
  assert(s.castformUntil>=now+600000&&s.castformUntil<=Date.now()+600000);
  assert(!L.claim(s,M.climateSurvey));
  assert(!M.sampleWeather(s,env,now+3600000));
  assert(M.observeCastform(s,{id:351,form:'rain'}));
  assert(L.respond(s,s.pokenavInbox.find(m=>m.starts===M.forecastStudy),true));
  assert(M.observeCastform(s,{id:351,form:'normal'}));
  assert(L.ready(s).some(m=>m.id===M.forecastStudy));
  assert(M.claimMissionReward(s,M.forecastStudy,'sun_stone'));
});
test('Visitor teams scale with the party and use available sheets',()=>{
  for(const [kind,v] of Object.entries(PokeEco.FieldRules.visitors)){
    assert(require('node:fs').existsSync(require('node:path').join(__dirname,'../assets/field',v.sheet+'.png')));
    for(const level of [8,42]){
      const team=Combat.createTrainerTeam([{level}],kind);
      assert.equal(team.length,level===8?2:3);
      team.forEach((mon,i)=>{
        assert(v[level===8?'early':'late'].includes(mon.speciesId));
        assert.equal(mon.level,level+v.offset+i);
      });
    }
  }
});
test('Pairing respects habitat and item visibility lasts to the edge',()=>{
  const R=PokeEco.FieldRules;
  for(const [a,b] of [[23,109],[109,23],[24,110],[110,24]]){
    assert.equal(E.companion(a,[{species:Data.SPECIES_BY_ID[b],weight:1}],()=>0),b);
    assert.equal(E.companion(a,[],()=>0),null);
  }
  assert.equal(R.pickupOpacity(125,95,155),1);
  assert(Math.abs(R.pickupOpacity(145,95,155)-.65)<1e-6);
  assert.equal(R.pickupOpacity(155,95,155),0);
  assert(!R.stepAway({moveState:'fleeing',phaseUntil:10},1,11));
});
test('Nincada is Dig only and Wonder Guard checks all attack types',()=>{
  const R=PokeEco.FieldRules;
  for(const id of [290,291,292])assert(R.blockedInWild(id));
  assert(!R.blockedInWild(290,'dig'));
  assert.equal(E.createSpecialEncounter(290,{badges:0},'Found','dig')?.speciesId,290);
  const target=Combat.createBattleUnit(Combat.createWildBattleMon({speciesId:292,level:40}),true);
  assert.equal(target.mon.hp,1);
  for(const type of new Set(Object.values(PokeEco.CombatData.MOVES).map(m=>m.type))){
    const hits=!type||['Fire','Flying','Rock','Ghost','Dark'].includes(type);
    assert.equal(Combat.attackEffect(type,target)>0,hits,type);
  }
  const user=Combat.createBattleUnit(Combat.createWildBattleMon({speciesId:4,level:40}),true);
  const hit=id=>Combat.executeSingleAction(user,target,{id,pp:8});
  hit('water_gun');assert.equal(target.mon.hp,1);
  hit('ember');assert.equal(target.mon.hp,0);
});
function flush(s){
  P.deliverContacts(s,Date.now()+3100);
  assert(!s.pokenavInbox.some(m=>m.starts||m.completed||m.assignment));
}
function claimLeague(s){
  const card=J.view(s),cash=s.pokedollars;
  assert(card.ready,card.title);
  assert(L.ready(s).some(r=>r.id===card.key));
  assert(L.claim(s,'kanto',card.key));assert(!L.claim(s,'kanto',card.key));
  assert.equal(s.pokedollars,cash+card.reward.cash);
}
test('All League exercises and battle receipts progress without opening a conversation',()=>{
  const s=player();
  for(let i=0;i<60;i++)J.tick(s,2,()=>.999);
  flush(s);
  J.record(s,'wild');J.record(s,'walk',{amount:1000});claimLeague(s);
  for(const [i,gym] of K.gyms.entries()){
    if(i){
      assert(J.chooseRoute(s,J.view(s).key,'primary'));
      for(const t of gym.road.goals){
        if(t.type==='walk'){J.record(s,'walk',{amount:t.count});continue}
        for(let n=0;n<t.count;n++)J.record(s,t.type,{id:n});
      }
      claimLeague(s);
    }
    assert.equal(s.journey.phase,'visit');
    assert(J.greet(s,J.currentMatch(s)));
    for(const [index,step] of gym.steps.entries()){
      flush(s);
      assert.equal(s.journey.step,index);
      if(step.team){
        const b=J.currentMatch(s);
        assert.equal(b.name,step.opponent);
        const earned=s.pokedollars;
        assert(J.win(s,b));assert(!J.win(s,b));
        assert.equal(s.pokedollars,earned);
        assert.equal(s.journey.count,i);assert.equal(s.journey.step,index);
        assert(!J.currentMatch(s));claimLeague(s);
        flush(s);
        continue;
      }
      const {type,count}=step.goal;
      if(J.view(s).choice?.select)assert(J.chooseRoute(s,J.view(s).key,'primary'));
      if(type==='trained')s.box=Array.from({length:6},(_,i)=>({level:35,uid:String(i)}));
      else for(let n=0;n<count;n++){
        if(type==='quiz'){
          const q=J.question(s);
          J.answer(s,q.index,q.choices.indexOf(K.questions[q.index][2]));
        }else J.record(s,type);
      }
      const before=s.pokedollars;
      claimLeague(s);
      assert.equal(s.pokedollars,before+step.reward.cash,step.title);
    }
  }
  assert.equal(s.journey.count,8);assert.equal(s.bag.master_ball,1);
  assert.equal(s.missionLog.results.length,40);
  assert.equal(s.missionLog.results[0].id,'kanto_complete');
  assert.equal(s.missionLog.results.filter(r=>r.items.some(t=>t.item==='master_ball')).length,1);
});
test('A sidequest waits for chat acceptance and settles once, even across reloads',()=>{
  const s=player();
  s.contacts.bug_catcher='Cam';s.journey.sideClock=500;
  assert(J.offer(s,'bug_catcher',()=>.2));
  const q=s.journey.requests.bug_catcher,before=s.pokedollars;
  const offer=s.pokenavInbox.find(m=>m.starts===q.id);
  assert(offer.sideInvite);
  P.openMission(s,offer);
  offer.read=true;
  assert(P.waiting(s,q.id));
  J.record(s,q.goal.type);
  assert.deepEqual(q.stats,{});
  assert(!L.previews(s,'bug_catcher').some(m=>m.id===q.id));
  const copy=structuredClone(s);L.migrate(copy);
  assert(L.respond(copy,copy.pokenavInbox.find(m=>m.starts===q.id),false));
  assert(!copy.journey.requests.bug_catcher);
  assert(L.respond(s,offer,true));
  assert(!L.respond(s,offer,true));
  assert(!P.waiting(s,q.id));
  for(let i=0;i<q.goal.count;i++)J.record(s,q.goal.type);
  assert.equal(s.pokedollars,before);
  assert(L.previews(s,'bug_catcher').some(m=>m.id===q.id));
  const restored=JSON.parse(JSON.stringify(s));
  L.migrate(restored);assert.equal(restored.pokedollars,before);
  assert(L.claim(restored,q.id,'bug_catcher'));
  assert(!L.claim(restored,q.id,'bug_catcher'));
  assert(!restored.journey.requests.bug_catcher);
  assert.equal(restored.pokedollars,before+q.reward.cash);
  assert.equal(restored.missionLog.results[0].cash,q.reward.cash);
  assert.equal(restored.missionLog.results.length,1);
});
test('Old inbox assignments start once, pending deliveries and ordinary mail stay intact',()=>{
  const s=trainer();O.attach(s);
  s.pokenavInbox=[{id:'personal',sender:'Oak'},{id:'oak_assignment',starts:'dex_main'},
    {id:'league_paid_old',body:'Received ₽1,500.',title:'Old reward'},
    {id:'invite',starts:'good_rod'}];
  s.missionMail={good_rod:'invite',dex_main:'oak_assignment'};
  P.queueContact(s,'later','Oak','Later','...', {starts:'later_request'},20000);
  const before=s.pokedollars;
  L.migrate(s);L.migrate(s);
  assert.deepEqual(s.pokenavInbox.map(m=>m.id),['personal','oak_assignment']);
  assert(!P.waiting(s,'good_rod'));assert(P.waiting(s,'later_request'));
  assert(P.waiting(s,'dex_main'));assert.equal(s.missionLog.results[0].cash,1500);
  assert.equal(before,s.pokedollars);
  P.deliverContacts(s,Date.now()+21000);assert(!P.waiting(s,'later_request'));
});
test('Research advances and grants the Flute once, fossils move to their next clue',()=>{
  const s=player();
  s.journey.unlocks.fossil=true;s.contacts.fossil_maniac='Maniac';
  assert(F.start(s,'fossil_maniac'));
  const job=s.fieldJobs.fossil_maniac;
  job.count=job.need;assert(L.claim(s,job.id,'fossil_maniac'));assert(!L.claim(s,job.id,'fossil_maniac'));
  assert.notEqual(s.fieldJobs.fossil_maniac.id,job.id);
  assert(!P.waiting(s,s.fieldJobs.fossil_maniac.id));
  const m=M.startMission(s,M.sleepStudy);
  for(const t of M.getDefinition(m.id).steps){
    assert.equal(M.stageOf(m).step.id,t.id);
    m.progress[t.id]=t.target;const index=M.stageOf(m).index;
    assert(L.claim(s,m.id,index));assert(!L.claim(s,m.id,index));
  }
  assert.equal(s.bag.poke_flute,1);
  assert(s.missions.completed.includes(m.id));
});
test('A pending fishing survey waits for delivery, then grants its rod and five lures exactly once',()=>{
  const s=player();
  s.contacts.fisherman='Robby';s.bag.old_rod=1;
  for(const sp of Data.SPECIES_LIST)s.pokedex[sp.id]={caught:true};
  s.rodLog={good_rod:{landed:25,casts:15}};
  const lures=s.bag.fishing_lure||0;
  P.queueContact(s,'first_rod','Robby','Your first rod','Survey',{starts:'good_rod',completed:'old_rod'});
  assert(!L.claim(s,'good_rod'));assert(!s.bag.good_rod);
  P.deliverContacts(s,Date.now()+31000);
  assert(!s.bag.good_rod);assert(L.claim(s,'good_rod'));assert(!L.claim(s,'good_rod'));
  assert.equal(s.bag.good_rod,1);
  assert.equal(s.bag.fishing_lure,lures+5);
  assert.equal(P.mission(s,'fisherman').id,'super_rod');
  assert.equal(s.missionLog.results[0].id,'claimed_good_rod');
});
test('Pokédex milestone previews include every pending item at the same threshold',()=>{
  const s=player();
  assert.deepEqual(P.nextDexGift(s).items.map(i=>i.item),['antidote','awakening','paralyze_heal']);
  for(let n=1;n<=30;n++)s.pokedex[n]={caught:true};
  assert.deepEqual(P.nextDexGift(s),{goal:40,items:[{item:'super_potion',qty:1}]});
  s.dexGifts={super_potion:true};assert.equal(P.nextDexGift(s).goal,70);
});
test('A Gym win survives reload, pays once and retains the winning team at the time of battle',()=>{
  const s=player();
  Object.assign(s.journey,{count:0,phase:'task',step:5});
  const battle=J.currentMatch(s),cash=s.pokedollars;
  s.party[0].hp=1;assert(J.win(s,battle));assert(s.party[0].hp>1);
  const copy=JSON.parse(JSON.stringify(s));O.attach(copy);L.migrate(copy);
  assert.equal(copy.journey.count,0);assert.equal(copy.pokedollars,cash);
  assert(!J.currentMatch(copy));assert(!J.win(copy,battle));
  assert.equal(L.previews(copy,'reports')[0].detail,'Brock · Defeat Brock');
  copy.party[0].level=42;
  claimLeague(copy);assert.equal(copy.journey.count,1);
  assert.equal(copy.journey.history[0].team[0].level,s.party[0].level);
  assert.equal(L.previews(copy,'leader_0')[0].detail,'On the road to Cerulean');
});

test('All nine starters use the same shiny boundary as a single ordinary encounter',()=>{
  const rand=Math.random;
  try{
    const env={biome:'park',time:'day',weather:'clear',badges:0};
    const table={rows:[{species:Data.SPECIES_BY_ID[16],weight:1,percent:100,reasons:[]}],totalWeight:1};
    assert.equal(E.SHINY_DENOMINATOR,4096);
    for(const n of [4096,128]){
      E.setDebugOdds({shinyDenom:n});
      for(const [roll,expected] of [[.999/n,true],[1/n,false]]){
        Math.random=()=>roll;
        assert.equal(E.createEncounterFromTable(table,env).shiny,expected);
        for(const id of [1,4,7,152,155,158,252,255,258]){
          assert.equal(E.createStarterPokemon(id,env).shiny,expected);
        }
      }
    }
  }finally{Math.random=rand;E.setDebugOdds({shinyDenom:4096});}
});

test('All 24 Gym opponents remember losses and give claim instructions before leaving',()=>{
  for(const [i,gym] of K.gyms.entries()){
    assert(gym.topics.length>=2&&gym.greeting);
    for(const [step,entry] of gym.steps.entries()){
      if(!entry.team)continue;
      let s=player();
      Object.assign(s.journey,{phase:'task',count:i,step,stats:{}});
      const original=J.currentMatch(s);
      assert.equal(original.story,entry.text);
      assert(!J.lostMatch(s,{id:'obsolete'}));
      assert(J.lostMatch(s,original));
      s=JSON.parse(JSON.stringify(s));
      const retry=J.currentMatch(s);
      assert.equal(retry.story,entry.retry);
      assert.notEqual(retry.story,original.story);
      assert.deepEqual(retry.roster,original.roster);
      assert.match(J.win(s,retry),/Missions/);
      assert(!s.journey.retryKey);
      assert.equal(s.journey.step,step);
      claimLeague(s);
    }
  }
});

test('Regular contacts join the same sidequest scheduler after Boulder, without displacing Brock',()=>{
  for(const role of Object.keys(P.trainers)){
    const s=player(),j=s.journey;
    j.sideClock=j.seconds=600;
    if(P.trainers[role].visitor){
      assert(!P.meet(s,{kind:role,name:'Visitor'},true));
      assert(!s.contacts[role]);continue;
    }
    s.contacts[role]=P.trainers[role].name;
    assert(!J.offer(s,role));
    j.count=1;
    s.contacts.leader_0='Brock';
    j.phase='road';j.unlocks.idle=true;
    J.tick(s,1,()=>0);
    assert(j.requests.leader_0);
    assert(!J.offer(s,role));
    j.sideClock=300;
    assert(J.offer(s,role,()=>0));
    const q=j.requests[role];
    assert(L.respond(s,s.pokenavInbox.find(m=>m.starts===q.id),true));
    assert(q.message&&q.thanks&&q.reward.cash>0);
    assert.equal(L.previews(s,role)[0].id,q.id);
    assert(!J.offer(s,role));
    j.sideClock=300;
    s.contacts.bug_catcher='Bug Catcher';
    assert(J.offer(s,'bug_catcher'));
    j.sideClock=300;j.count=2;s.contacts.leader_1='Misty';
    assert(!J.offer(s,'leader_1'));
  }
});

test('Every repeatable request can progress via field or battle events and pays only once',()=>{
  for(const pool of K.pools)for(const goal of pool.tasks){
    const s=player(),j=s.journey,role=pool.id.replace('gym','leader_');
    Object.assign(j,{count:8,phase:'done',sideClock:999,seconds:999});
    s.contacts[role]=pool.name;
    assert(J.offer(s,role,()=>.5));
    const q=j.requests[role];
    assert(L.respond(s,s.pokenavInbox.find(m=>m.starts===q.id),true));
    q.goal=goal;
    const c=goal.condition,type=goal.type;
    assert(J.describe(goal));
    const tag=c.replace(/^XL |^XS or XL /,'').split(' or ')[0];
    const species=Data.SPECIES_LIST.filter(sp=>sp.types.includes(tag));
    const action={typed:'catch',different:'catch',species:'catch',size:'catch',source:'catch',night:'catch',peaceful:'catch',
      useMove:'hit',finish:'victory',typedWin:'victory',moveWin:'victory',evolvedWin:'victory',streak:'throw'}[type]||type;
    if(type==='streak'&&c==='Excellent'){
      J.record(s,'throw',{grade:3});J.record(s,'throw',{grade:2});
      assert.equal(q.stats.streak,0);
    }
    for(let i=0;i<goal.count;i++){
      const id=type==='field'?'rock_'+i:type==='source'?10:type==='evolvedWin'?18:
        type==='species'?Data.SPECIES_LIST.find(sp=>sp.name===c.split(', ')[0]).id:
        species[type==='different'?i:0]?.id||16;
      J.record(s,action,{id,uid:'mon'+i,size:'XL',move:c,source:'headbutt',night:true,battled:false,grade:3});
    }
    assert(q.done,pool.id+' '+JSON.stringify(goal));
    assert(L.claim(s,q.id,role));assert(!L.claim(s,q.id,role));
  }
});

test('Every Gym introduces its specialty and both trainees have supplied nine-frame field art',()=>{
  const fs=require('node:fs'),path=require('node:path');
  const types=['Rock','Water','Electric','Grass','Poison','Psychic','Fire','Ground'];
  for(const [i,g] of K.gyms.entries()){
    const s=player();
    Object.assign(s.journey,{phase:'visit',count:i,step:-1});
    const pages=J.currentMatch(s).story.split('\n');
    assert(pages[1].includes(types[i]),g.name);
    const trainers=g.steps.filter(step=>step.kind==='trainer');
    assert.equal(new Set(trainers.map(step=>step.fieldSprite)).size,2);
    for(const t of trainers){
      assert.match(t.fieldSprite,/^(gym_|pewter_)/);
      for(const sheet of [t.fieldSprite,t.waterSprite].filter(Boolean)){
        const png=fs.readFileSync(path.join(__dirname,'../assets/field',sheet+'.png'));
        assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[144,32],sheet);
      }
    }
  }
});

test('Existing unclaimed weather surveys discard repeated snapshots and survive reloading',()=>{
  for(const [history,changes] of [[['partly_cloudy','partly_cloudy','partly_cloudy'],0],
    [['rain','rain','clear'],1],[['rain','clear','rain'],2]]){
    const s=player();
    s.journey.count=1;
    const m=M.startMission(s,M.climateSurvey);
    m.readings=history.map((weather,i)=>({weather,temp:31,at:100000+i*60000}));
    m.progress.samples=3;
    L.migrate(s);
    assert.equal(m.progress.samples,changes);
    assert(!L.claim(s,m.id));
    const saved=JSON.parse(JSON.stringify(s));
    L.migrate(saved);
    assert(!M.sampleWeather(saved,{weather:history.at(-1)},300000));
    assert(M.sampleWeather(saved,{weather:'snow'},300000));
    assert.equal(saved.missions.active.find(x=>x.id===m.id).progress.samples,changes+1);
  }
});

test('Automatic requests survive a reload and a waiting Gym challenge without manual requests',()=>{
  let s=player();
  Object.assign(s.journey,{phase:'visit',count:2,unlocks:{idle:true,fossil:true}});
  delete s.journey.contactRosterChecked;
  assert(J.currentMatch(s));
  for(let n=0;n<151;n++)J.tick(s,2,()=>.999);
  assert.deepEqual(s.journey.requests,{});
  s=JSON.parse(JSON.stringify(s));
  for(let n=0;n<88;n++)J.tick(s,2,()=>0);
  assert.equal(s.journey.serial,0);
  J.tick(s,2,()=>0);
  const q=s.journey.requests.leader_0;
  assert(q);
  assert(L.respond(s,s.pokenavInbox.find(m=>m.starts===q.id),true));
  assert.deepEqual(s.missionLog.latestRequest,{id:q.id,sender:'Brock'});
  assert.equal(L.previews(s,'leader_0').some(r=>r.id===q.id),true);
  assert(J.currentMatch(s));
  assert(J.resolve(s,'leader_0',q.id,true));
  for(let n=0;n<150;n++)J.tick(s,2,()=>0);
  assert(s.journey.requests.leader_1);
});
test('Normal gameplay time advances requests, delivery waits for map and respects capacity after the League',()=>{
  const s=player(),j=s.journey;
  Object.assign(j,{phase:'done',count:8,masterAward:true,unlocks:{idle:true,fly:true,fossil:true}});
  s.activeIdleSession={};
  J.elapseRequests(s,2);assert.equal(j.sideClock,0);delete s.activeIdleSession;
  for(let n=0;n<250;n++)J.elapseRequests(s,2);
  assert.equal(j.serial,0);
  J.tick(s,0,()=>.999);
  assert.equal(j.serial,1);
  for(const minutes of [14,22]){
    const before=j.serial;
    for(let n=0;n<minutes*30-1;n++)J.tick(s,2,()=>.999);
    assert.equal(j.serial,before);
    J.tick(s,2,()=>.999);
    assert.equal(j.serial,before+1);
  }
  for(let n=0;n<900;n++)J.tick(s,2,()=>0);
  assert.equal(Object.keys(j.requests).length,3);
  assert.equal(j.serial,3);
});
test('Every contact trainer is represented, including the Fisherman alongside rod research',()=>{
  const regular=Object.keys(P.roles).filter(role=>!P.trainers[role]?.visitor);
  assert.deepEqual(J.sideRoles.slice().sort(),[...regular,...K.gyms.map((_,i)=>'leader_'+i)].sort());
  const s=player(),j=s.journey;
  s.contacts.fisherman='Fisherman Robby';s.bag.old_rod=1;
  Object.assign(j,{phase:'road',count:2,sideClock:480,rollClock:480,unlocks:{idle:true}});
  J.tick(s,1,()=>.999);
  assert(j.requests.fisherman);
  assert(L.respond(s,s.pokenavInbox.find(m=>m.starts===j.requests.fisherman.id),true));
  const rows=L.previews(s,'fisherman');
  assert(rows.some(r=>r.id===j.requests.fisherman.id));
  assert(rows.some(r=>r.id==='good_rod'));
});

test('The shelved Fly prototype never issues an invitation and preserves old mail privately',()=>{
  for(const devMode of [false,true]){
    const s=player(),j=s.journey;
    s.devMode=devMode;
    Object.assign(j,{count:7,phase:'road',unlocks:{idle:true,fossil:true}});
    J.tick(s,2,()=>.999);
    assert(!K.unlocks[6].enabled);
    assert(!j.unlocks.fly);
    assert(!s.pokenavInbox.some(m=>m.id==='oak_fly'));
    const prior={id:'oak_fly',read:false};
    s.pokenavInbox.push(prior,{id:'keep_me'});
    j.unlocks.fly=true;
    J.migrate(s);J.migrate(s);
    assert.equal(j.savedFlightInvite,prior);
    assert(!s.pokenavInbox.includes(prior));
    assert(s.pokenavInbox.some(m=>m.id==='keep_me'));
    assert.equal(j.count,7);
  }
});

test('Relicanth study counts distinct species, then successful fishing, with manual stage claims',()=>{
  const s=player();
  assert(!M.canMeetRelicanth(s));assert(!M.checkRelic(s));
  s.fieldJobHistory={fossil_maniac:[{id:'fossil_maniac_16'}]};
  assert(M.checkRelic(s));assert(!M.checkRelic(s));
  const caught=id=>M.recordEvent(s,'catch',{speciesId:id,types:Data.SPECIES_BY_ID[id].types});
  for(const id of [74,7,7,7,54,60,72])caught(id);
  assert(!L.claim(s,M.relicStudy,0));caught(79);
  assert(L.claim(s,M.relicStudy,0));
  for(const id of [74,95,111])caught(id);
  assert(L.claim(s,M.relicStudy,1));assert(!M.canMeetRelicanth(s));
  for(let i=0;i<5;i++)M.recordEvent(s,'land_fish',{speciesId:129});
  assert(L.claim(s,M.relicStudy,2));assert(M.canMeetRelicanth(s));assert(s.relicanthSurvey);
  assert(!L.claim(s,M.relicStudy,2));assert(!M.checkRelic(s));
});
test('Maniac only returns at random after all five fossil restorations',()=>{
  const s=player(),f=Data.FOSSILS[0];
  s.fieldJobHistory={fossil_maniac:[{id:'fossil_maniac_4'}]};s.bag[f.id]=1;
  assert(F.researchFossils(s).includes(f));assert(!F.fossilVisitor(s));
  s.fieldJobHistory.fossil_maniac.push({id:'fossil_maniac_20'});
  assert(!F.fossilVisitor(s));
  for(const it of Data.FOSSILS)s.pokedex[it.revivesTo]={caught:true};
  assert(F.fossilVisitor(s));assert(!F.researchFossils(s).length);
});

require('../js/ui/adventure');
test('Journal keeps personal bests, saves only opted-in route shapes, and remembers each partner',()=>{
  const s=player(),A=PokeEco.Adventure;
  assert(A.fish(s,129,{actualHeightM:1},false));
  assert(!A.fish(s,129,{actualHeightM:.5},true));
  assert.equal(s.adventure.records[129].height,1);
  const walk={elapsed:1800000,meters:1800};
  A.hike(s,walk,{manualEncounters:[]});
  assert(!s.adventure.recent[0].points);
  walk.points=[{lat:25,lon:179.999},{lat:25,lon:-179.999,gap:true}];
  for(let i=0;i<15;i++)A.hike(s,walk,{manualEncounters:[]});
  assert.equal(s.adventure.recent.filter(r=>r.points).length,12);
  assert.deepEqual(s.adventure.recent[0].points,[[0,0,0],[202,0,1]]);
  assert(!JSON.stringify(s.adventure).includes('"lat"'));
  A.garden(s,120,s.party[0]);A.garden(s,120,s.party[0]);
  assert.equal(s.baseGarden.minutes,240);
  assert.equal(s.party[0].playground.garden.length,2);
  assert.match(s.adventure.recent[0].note,/Pretty flowers/);
});
test('Beating a trainer makes a repeat less likely without changing population density',()=>{
  const pick=PokeEco.FieldRules.chooseTrainer, pool={hiker:.2,swimmer:.2};
  assert.equal(pick(pool,.1),'hiker');
  assert.equal(pick(pool,.1,'hiker'),'swimmer');
  assert.equal(pick(pool,.41,'hiker'),null);
  assert.equal(pick({swimmer:.2},.1,'swimmer'),'swimmer');
  assert.deepEqual(pool,{hiker:.2,swimmer:.2});
});

test('Moving Letters waits for Koga, banks fragments, requires both translations and unlocks roaming',()=>{
  const s=player(),id=M.symbolStudy;
  Object.assign(s.journey,{count:5,seconds:179});
  assert(!M.checkSymbols(s));s.journey.seconds++;assert(M.checkSymbols(s));
  assert(!M.checkSymbols(s));
  const inst=M.fieldStudy(s),site={id:'rock',kind:'smash_rock'};
  assert(!M.readInscription(s,inst,'DIG'));
  assert(!M.markSite(inst,{id:'bush',kind:'cut_bush'},{}));
  assert(M.markSite(inst,site,{},()=>1));
  assert(M.inspectSite(s,site,true));
  assert(!M.inspectSite(s,site,true));
  assert(!M.readInscription(s,inst,'door'));
  assert(M.readInscription(s,inst,'Dig!'));
  assert(L.claim(s,id,0));assert.equal(inst.progress.fragments,1);
  const a={id:'a',kind:'dig_patch'},b={id:'b',kind:'smash_rock'};
  assert(!M.markSite(inst,a,{},()=>.8));
  assert(!M.markSite(inst,a,{},()=>0));
  assert(M.markSite(inst,b,{},()=>1));
  assert(M.inspectSite(s,b,true));
  assert(!M.markSite(inst,site,{},()=>0));
  for(let i=0;i<4;i++){
    const next={id:'piece'+i,kind:'dig_patch'};
    assert(M.markSite(inst,next,{osmTags:['ruins']},()=>.8));
    assert(M.inspectSite(s,next,true));
  }
  assert(!M.fieldStudy(s));assert(L.claim(s,id,1));
  assert(!M.readInscription(s,inst,'STONE'));
  assert(M.readInscription(s,inst,'The first word woke the world.'));
  assert(L.claim(s,id,2));assert(!M.symbolRoll(s,{},()=>0));
  assert(M.readInscription(s,inst,'echo'));assert(L.claim(s,id,3));
  assert(!L.claim(s,id,3));assert(M.symbolRoll(s,{},()=>1));
});
test('Older four-step Moving Letters saves finish their original puzzles',()=>{
  const s=player(),id=M.symbolStudy;
  s.journey.count=5;s.journey.seconds=179;
  assert(!M.checkSymbols(s));assert(!M.symbolRoll(s,{},()=>0));
  s.journey.seconds++;
  s.missions.active.push({id,stage:0,storyVersion:2,progress:{eyes:0,still:0,word:0,echo:0}});
  assert(!M.fieldStudy(s));assert(!M.checkSymbols(s));
  M.recordEvent(s,'decode_letters',{word:'LOOK'});
  for(const speciesId of [1,1,4,7,16,19,20,21])M.recordEvent(s,'catch',{speciesId,gentle:true});
  assert(!L.claim(s,id,0));M.recordEvent(s,'catch',{speciesId:22});
  assert(L.claim(s,id,0));
  M.recordEvent(s,'catch',{gentle:false,amount:4});assert(!L.claim(s,id,1));
  M.recordEvent(s,'catch',{gentle:true,amount:6});assert(L.claim(s,id,1));
  M.recordEvent(s,'decode_letters',{word:'LOOP'});assert(!L.claim(s,id,2));
  M.recordEvent(s,'decode_letters',{word:'STONE'});assert(L.claim(s,id,2));
  assert(!M.symbolRoll(s,{},()=>0));
  M.recordEvent(s,'decode_letters',{word:'ECHO'});assert(L.claim(s,id,3));
  assert(!M.symbolRoll(s,{onWater:true}));assert(M.symbolRoll(s,{},()=>1));
  delete s.symbolLead;assert(!M.symbolRoll(s,{time:'day'},()=>.004));
  assert(M.symbolRoll(s,{time:'night'},()=>.004));assert(!M.checkSymbols(s));
});
test('Base visitors respect a single stay, wait across claims and remain wild-capable species',()=>{
  const A=PokeEco.Adventure,s=player(),pet=s.party[0];
  assert.equal(A.company(s,0,5).visitors.length,0);
  A.garden(s,479,pet);A.garden(s,120,pet);assert(!s.baseVisitor);
  A.garden(s,480,pet);assert(s.baseVisitor);
  const first=s.baseVisitor;A.garden(s,960,pet);
  assert.equal(s.baseVisitor,first);
  for(const id of [133,280,302,303,358,359,246,371,374]){
    const e=E.createSpecialEncounter(id,{badges:6,partyLevel:32,biome:'park'});
    assert.equal(e.speciesId,id);assert(!e.species.evolutionOnly&&!PokeEco.FieldRules.blockedInWild(id));
  }
  for(let i=0;i<5;i++)s.party.push(E.createStarterPokemon(7,{}));
  assert.equal(A.company(s,900,7).team.length,6);
  assert.equal(A.company(s,900,7).visitors.length,3);
});

test('Old inscriptions retain claimed stages and a pending reward',()=>{
  const s=player(),id=M.symbolStudy;
  s.missions.active.push({id,stage:2,progress:{eyes:5,still:4,word:1}});
  assert(L.claim(s,id,3));assert(s.symbolLead);
});
test('Place initials are fixed for encounters, party and Pokédex, including accents and articles',()=>{
  for(const [areaName,form] of [['The Abbey','A'],['La Ñusta','N'],['Los Árboles','A'],['El Bosque','B'],['Las Huellas','H'],['L’Église','E'],['Theodore Park','T']]){
    const enc=E.createSpecialEncounter(201,{areaName,badges:5,biome:'park'});
    assert.equal(enc.form,form);assert.equal(enc.species.form,form);
    assert.equal(Combat.createBattleUnit(Combat.createWildBattleMon(enc),false).species.form,form);
    const s=player();
    PokeEco.Storage.recordDex(s,201,{form,caught:true});assert.equal(s.pokedex[201].lastLetter,form);
    assert.equal(Data.getGen5AnimatedUrl(201,true,true,form),'assets/unown/'+form.toLowerCase()+'-back-shiny.png');
  }
  assert.equal(E.unownLetter({areaName:'Unnamed Area',locality:'La Paz'}),'P');
  assert(!Data.SPECIES_BY_ID[201].form);
});
test('Heritage encounters are local and the mapped footprint changes the pool',()=>{
  const site={type:'way',tags:{historic:'archaeological_site',name:'El Portal'},nodes:[1,2,3,4,1]};
  const classify=(scale,lat)=>PokeEco.WorldApi.classifyOsmElements([site,...[[0,0],[0,1],[1,1],[1,0]].map(([x,y],i)=>({type:'node',id:i+1,lat:x*scale,lon:y*scale}))],lat,.0001);
  const small=classify(.0004,.0002),large=classify(.002,.0002),far=classify(.002,.005);
  assert.equal(large.areaName,'El Portal');assert(large.osmTags.includes('large_ruins'));
  assert(!small.osmTags.includes('large_ruins')&&small.osmTags.includes('ruins'));
  assert(!far.osmTags.includes('ruins'));
  const chance=(osmTags,onWater=false)=>E.computeSpawnTable({osmTags,onWater,time:'night',biome:'urban',weather:'clear',tempC:21,badges:5},new Date(2026,4,12)).rows.find(r=>r.species.id===201)?.percent||0;
  assert.equal(chance(far.osmTags),0);assert.equal(chance(large.osmTags,true),0);
  assert(chance(['museum'])>0);assert(chance(large.osmTags)>chance(small.osmTags));
});

test('Fishing Studio has 150 placements and measures a strict record per species',()=>{
  require('../js/data/fishingPoses');
  const s=player(),A=PokeEco.Adventure;
  assert.equal(Object.keys(PokeEco.FishingPoses).length,50);
  for(const sizes of Object.values(PokeEco.FishingPoses)){
    for(const size of ['small','typical','large']){
      assert.equal(sizes[size].length,4);assert(sizes[size].every(Number.isFinite));assert(sizes[size][3]>0);
    }
  }
  assert(PokeEco.FishingPoses[130].large[0]<0);
  for(const [code,expected] of [['TINY ★','small'],['XXS','small'],['XS','small'],['M','typical'],['XL','large'],['XXL','large'],['HUGE ★','large']]){
    assert.equal(A.fishingSize(129,.9,code),expected);
  }
  assert.equal(A.fishingSize(129,.8),'small');
  assert(A.fish(s,129,{actualHeightM:.95},false));
  assert(!A.fish(s,129,{actualHeightM:.95},true));
  assert(!A.fish(s,129,{actualHeightM:.79},false));
  assert(A.fish(s,90,{actualHeightM:.26},false));
  assert(A.fish(s,129,{actualHeightM:1.06},true));
  assert.equal(s.adventure.records[129].height,1.06);
  assert.equal(s.adventure.records[90].height,.26);
  assert.equal(s.adventure.recent[0].size,'large');
  assert.equal(s.adventure.recent.length,5);
});

test('Fishing keepsakes save original conditions, with no coordinates or references to live weather',()=>{
  const s=player(),A=PokeEco.Adventure;
  const env={localName:'Lago Azul',areaName:'Another spot',locality:'San Martín',catchCountry:'Argentina',
    time:'dusk',weather:'rain',thunderstorm:true,lat:18.12345,lon:-45.321,conditionPreview:{region:'highWater'}};
  A.fish(s,129,{actualHeightM:.95},false,env);
  Object.assign(env,{localName:'New place',weather:'clear',thunderstorm:false,time:'day',conditionPreview:null});
  A.fish(s,129,{actualHeightM:.9},false,env);
  const {records,recent}=JSON.parse(JSON.stringify(s.adventure));
  assert.deepEqual(records[129].scene,{place:'Lago Azul, San Martín',time:'dusk',weather:'storm',highWater:true});
  assert.deepEqual(recent[1].scene,records[129].scene);
  assert.deepEqual(recent[0].scene,{place:'New place, San Martín',time:'day',weather:'clear'});
});
test('Fishing photo location skips unnamed areas, duplicate place names and GPS placeholders',()=>{
  const s=player(),A=PokeEco.Adventure;
  function spot(env){
    A.fish(s,129,{actualHeightM:1},false,env);
    return s.adventure.recent[0].scene?.place;
  }
  assert.equal(spot({areaName:'Unnamed Area',locality:'Valencia',catchRegion:'Valencia',catchCountry:'Spain'}),'Valencia, Spain');
  assert.equal(spot({areaName:'Open Lake / Freshwater',waterName:'Lago Verde'}),'Lago Verde');
  assert.equal(spot({areaName:'Offline Fallback (OSM unreachable)',locality:'-32.9395, -60.6710'}),undefined);
  assert.equal(spot({areaName:'Manual Test Park'}),undefined);
  assert.equal(spot(),undefined);
});
