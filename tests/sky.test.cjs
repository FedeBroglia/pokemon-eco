const test=require('node:test'),assert=require('node:assert/strict');
global.window=global;
for(const module of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData','data/skyCalendar',
  'engine/storage','engine/missions','engine/combat','engine/worldApi','engine/fieldRules','engine/ecology',
  'engine/fieldJobs','engine/progression','data/kanto','engine/journey','engine/partnerPlay','engine/flight','engine/living'])require('../js/'+module);
const {Sky,Living,Storage,PartnerPlay:geo,Ecology,Data}=PokeEco;
test('Storage partners can walk without joining the battle party',()=>{
  const s={party:[{uid:'a'}],box:[{uid:'b',speciesId:16,hp:4}],partnerUid:'b'};
  assert.equal(Storage.partner(s),s.box[0]);
  assert(Sky.canFly(Storage.partner(s)));
  assert(!Sky.canFly({...Storage.partner(s),hp:0}));
  assert(!Sky.canFly({speciesId:1,hp:100}));
  assert.equal(s.party.length,1);
  assert.equal(s.party[0].uid,'a');
});
test('Full-stick speed is capped, including diagonals, without touching the player fix',()=>{
  const p=[11,37];
  for(const [x,y] of [[1,0],[0,-1],[1,-1]]){
    assert(Math.abs(geo.distance(p,Sky.move(p,x,y,1))-35)<.05);
  }
  assert.deepEqual(p,[11,37]);
});
test('Fly and visits unlock together at Blaine, with a developer bypass and a shared cooldown',()=>{
  for(const count of [0,3,6,7,8])for(const devMode of [false,true]){
    const s={journey:{count,phase:'training'},devMode},enabled=count>=7||devMode;
    assert.equal(Sky.unlocked(s),enabled);
    assert.equal(Sky.visitSeconds(s,120,0),enabled?60:0);
    assert.equal(Sky.visitSeconds(s,20.9,0),enabled?20:0);
    assert.equal(Sky.visitSeconds(s,.9,0),0);
    s.visitAgainAt=Sky.visitWait;
    assert.equal(Sky.visitSeconds(s,60,12*3600000-1),0);
    assert.equal(Sky.visitSeconds(s,60,12*3600000),enabled?60:0);
  }
});
test('Every airborne species has a flight clip for both variants and matching Oak advice',()=>{
  const fs=require('node:fs'),path=require('node:path');
  require('../js/data/pmd_anims_bundle');require('../js/engine/pmdSprites');
  const sprites=PokeEco.PmdSprites;
  for(const [id,name] of Sky.animations){
    const spec=sprites.resolveAnimSpec(id,[name]);
    assert.equal(spec.animName,name,String(id));
    assert(!['Walk','Idle','Sleep'].includes(spec.fileAnimName));
    for(const shiny of [true,false]){
      const file=sprites.getSheetUrl(id,sprites.resolveAnimSpec(id,[Sky.clip(id,shiny)]).fileAnimName,shiny);
      assert(fs.existsSync(path.join(__dirname,'..',file)),file);
    }
    const sp=Data.SPECIES_BY_ID[id];
    assert.equal(Sky.clue(sp,{badges:6}),'');
    const advice=Sky.clue(sp,{badges:8});
    for(const [tier,label] of ['treetops','middle height','above the clouds'].entries()){
      assert.equal(advice.includes(label),Sky.pool({badges:8},tier,true).some(r=>r.id===id),sp.name);
    }
  }
});
test('Aerial encounters respect wild restrictions with rare final forms below 0.25% combined',()=>{
  for(const badges of [0,1,3,6,7,8])for(const time of ['day','night'])for(const level of [0,1,2]){
    const env={badges,time},list=Sky.pool(env,level);
    let rare=0,total=0;
    for(const {weight,id} of list){
      const sp=Data.SPECIES_BY_ID[id];
      assert(Ecology.eligibleWild(sp,env)||(sp.id===149&&badges===8));
      assert(!PokeEco.FieldRules.blockedInWild(id));
      if([6,330,373,149].includes(id))rare+=weight;
      total+=weight;
    }
    assert(total>0);
    assert(rare/total<.0025);
    if(badges<7)assert.equal(rare,0);
  }
});
const wild=(id,meters,nature='Calm')=>({id,lat:0,lon:meters/111320,moveState:'idle',departAt:90000,
  encounter:{speciesId:16,nature:{name:nature}}});
test('A shared activity preserves expiry, ends on interruption and avoids repeats',()=>{
  const a=wild(1,0),b=wild(2,10),all=[a,b];
  a.lastAct='rest';b.lastAct='groom';
  Living.schedule(all,[],{},1000,()=>false,()=>false,()=>0);
  assert.equal(a.living.peer,2);
  assert.equal(a.living.kind,b.living.kind);
  assert(!['rest','groom'].includes(a.living.kind));
  assert(Living.step(a,all,1200,.1,()=>true));
  assert(a.lon>0);
  b.moveState='fleeing';
  assert(!Living.step(b,all,1500,.1,()=>true));
  assert(!Living.step(a,all,1600,.1,()=>true));
  assert.equal(a.departAt,90000);
  assert.equal(all.length,2);
});
test('Ground activities respond to weather and shoreline while leaving assets alone',()=>{
  const tree={kind:'berry_tree',lon:4/111320,lat:0};
  for(const rain of [0,1]){
    const s=wild(1,0);
    Living.schedule([s],[tree],{rainMm:rain},0,()=>false,()=>false,()=>0);
    assert.equal(s.living.kind,rain?'shelter':'sniff');
    assert(!tree.used);
  }
  const s=wild(1,0);
  Living.schedule([s],[],{nearWater:true},0,([x,y])=>y>3/111320,()=>false,()=>0);
  assert.equal(s.living.kind,'drink');
  assert(s.living.to[1]<=3/111320);
});

test('Dry weather and desert partners seek real shorelines more often',()=>{
  const dry={humidity:32},desert={biome:'desert'};
  assert(Living.drinkChance(dry)>Living.drinkChance({}));
  assert(Living.drinkChance(desert)>Living.drinkChance({}));
  assert(Living.drinkChance({...dry,...desert})>Living.drinkChance(desert));
  for(const env of [dry,desert,{}]){
    const s=wild(1,0);
    Living.schedule([s],[],env,0,([,y])=>y>10/111320,()=>false,()=>.5);
    assert.equal(s.living?.kind,env.biome||env.humidity?'drink':undefined);
    const stranded=wild(2,2);
    Living.schedule([stranded],[],env,0,()=>false,()=>false,()=>0);
    assert.equal(stranded.living,undefined);
  }
});
test('Swimming wakes stay behind at their original map coordinates, respond to pitch and expire',()=>{
  const map={project:([x,y])=>({x,y}),getCanvas:()=>({clientHeight:680}),getPitch:()=>60,getCenter:()=>[0,0],getBearing:()=>0};
  const state={},circles=[];
  const c=new Proxy({ellipse:(...args)=>circles.push(args)},{get:(o,k)=>o[k]||(()=>{})});
  Living.splash(map,[10,20],1,100,true,state);
  const wake=Living.splash(map,[18,20],1,240,true,state);
  wake(c,0,0,true);wake(c,0,0,false);
  assert.equal(circles.length,2);
  assert.equal(circles[0][0],-8);
  assert(circles[0][2]>circles[0][3]);
  assert.equal(Living.splash(map,[18,20],1,800,false,state),null);
});

test('Climbing vertically keeps the lens over the same ground while the view shifts forward',()=>{
  for(const pitch of [42,65,73]){
    let prev=0;
    for(const {height} of Sky.tiers){
      const c=Sky.camera([0,0],height,pitch,0,400,800);
      const focusNorth=c.center[1]*111320;
      const range=c.focal*40075016*Math.cos(c.center[1]*Math.PI/180)/512/2**c.zoom;
      assert(Math.abs(focusNorth-range*c.sin+c.boom*c.sin)<1);
      assert.equal(c.project(0,0,height).y,400);
      assert(c.project(0,-50,height).k>c.project(0,50,height).k);
      const groundY=c.project(0,0,0).y;
      assert(groundY>prev);prev=groundY;
    }
  }
});
test('Flocks match the sky and fit free slots',()=>{
  const env={time:'day',badges:8};
  const group=(e,t=0,n=5)=>Sky.formation({...env,...e},t,n,()=>0);
  assert.equal(group({},0,1),null);
  assert.equal(group({}).shape,'vee');
  assert.deepEqual(group({weather:'storm'},1,2).ids,[82,82]);
  assert.deepEqual(group({windKmh:35},1,3).ids,[187,188,189]);
  assert.deepEqual(group({time:'night'},0).ids,[41,41,41,41,41]);
  assert.deepEqual(group({},2).ids,[333,334]);
  assert(group({biome:'saltwater',onWater:true},1).ids.every(id=>[278,279].includes(id)));
  const chance=(env,id)=>Sky.pool({badges:8,...env},1).find(r=>r.id===id).weight;
  assert.equal(chance({biome:'saltwater',onWater:true},279),chance({},279)*4);
});
test('Air encounter conditions and the sky-only Dragonite exception',()=>{
  const has=(id,t,env)=>Sky.pool({badges:8,...env},t).some(r=>r.id===id);
  for(const [id,t,env] of [[313,0,{time:'night',humidity:75}],[177,0,{biome:'forest'}],
    [225,1,{tempC:5}],[82,1,{thunderstorm:true}],[351,2,{weatherChangedAt:1,now:1000}],
    [148,2,{nearWater:true}],[338,2,{time:'day'}],[337,2,{time:'night'}]]){
    assert(!has(id,t,{}));assert(has(id,t,env));
  }
  assert(!has(149,2,{badges:7}));assert(has(149,2,{badges:8}));
  assert(!Ecology.eligibleWild(Data.SPECIES_BY_ID[149],{badges:8}));
  assert.equal(Ecology.createSpecialEncounter(149,{badges:8},'Airborne encounter','sky').level,55);
});
