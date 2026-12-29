const test=require('node:test'),assert=require('node:assert/strict');
global.window=global;
global.PokeEco={};
require('../js/engine/partnerPlay');
require('../js/engine/worldApi');
require('../js/engine/fieldRules');
const {PartnerPlay:P,FieldRules:F}=PokeEco;
test('Practice rewards five different activities, no repeat XP, even across level changes and reloads',()=>{
  let memory={},xp=0;
  for(const activity of ['pet','pet','scratch','spin','return','eat','sniff','greet']){
    xp+=P.training(memory,'today',activity,xp?6:5,xp?254:182);
    memory=JSON.parse(JSON.stringify(memory));
  }
  assert.equal(xp,9);
  assert.equal(P.training(memory,'tomorrow','spin',6,254),3);
  assert.equal(P.training(memory,'tomorrow','eat',100,60000),0);
});
test('A tuft rolls once and the daily item cap survives switching partners',()=>{
  const day={},patch={};
  assert.equal(P.search(day,patch,()=>.9),undefined);
  assert.equal(P.search(day,patch,()=>0),undefined);
  for(let i=0;i<3;i++)assert.equal(P.search(day,{},()=>0),'razz_berry');
  assert.equal(P.search({...day},{},()=>0),undefined);
});
test('Short trips ease up to a run with 1.5 times the old peak speed',()=>{
  const a=[179.99999,65],b=P.offset(a,15,Math.PI/2);
  assert.ok(Math.abs(P.distance(a,b)-15)<1e-6);
  assert.ok(Math.abs(P.distance(a,P.lerp(a,b,.5))-7.5)<1e-6);
  assert.ok(P.duration(3)/3>P.duration(8)/8);
  assert.ok(P.duration(8)/8>P.duration(15)/15);
  const sec=P.duration(15)/1000;
  assert.ok(Math.abs(15/(sec*.85)-7.8)<.001);
  for(let i=0;i<100;i++){
    const speed=(P.travel((i+1)/100)-P.travel(i/100))*1500/sec;
    assert.ok(speed>=0&&speed<=7.80001);
  }
  assert.equal(P.travel(1),1);
  assert.ok(P.depth(330,true)<P.depth(331));
});
const path=Array.from({length:61},(_,i)=>[i*6/111320,0]);
test('Discovering a paint trail at one end selects the opposite end without a traversal check',()=>{
  for(const [from,to] of [[0,60],[60,0]]){
    const s=JSON.parse(JSON.stringify({paint:path,paintEnd:F.paintDestination(path,path[from])}));
    assert.equal(s.paintEnd,to);
    assert.equal(F.reachPaint(s,path[from]),undefined);
    assert.deepEqual(F.reachPaint(s,path[to]),path[to]);
    assert.equal(F.reachPaint(s,path[to]),undefined);
  }
});
test('Mid-trail discovery accepts either end once, including an off-path approach',()=>{
  for(const i of [0,60]){
    const s={paint:path,paintEnd:F.paintDestination(path,path[30])};
    assert.equal(s.paintEnd,-1);
    assert.equal(F.reachPaint(s,path[30]),undefined);
    assert.equal(F.reachPaint(s,[path[i][0],40/111320]),path[i]);
    assert.equal(F.reachPaint(s,path[60-i]),undefined);
    assert.equal(s.paintCoverage,undefined);
  }
});

test('Play checks the whole route and finds a safe stopping point on either bank',()=>{
  const from=[0,0],at=m=>P.offset(from,m,0);
  const river=p=>p[1]*111320>3.3&&p[1]*111320<9;
  assert.equal(P.canTravel(from,at(2),false,river),true);
  assert.equal(P.canTravel(from,at(11),false,river),false);
  assert.equal(P.canTravel(at(4),at(8),true,river),true);
  assert.equal(P.canTravel(at(5),at(12),true,river),false);
  assert.equal(P.canTravel(from,at(11),true,p=>!river(p)),false);
  assert.equal(P.findShore(from,true,()=>false,()=>true),undefined);
  const shore=P.findShore(from,true,river,()=>true);
  assert.ok(!river(shore.near)&&river(shore.far));
  assert.ok(P.distance(shore.near,shore.far)<1.01);
});
test('Same trainer and partner pair keep a greeting across reloads and remounts',()=>{
  const m={uid:'starter'},t={kind:'hiker',name:'Lee'};
  assert.equal(P.greeting(m,t),P.greeting({...m},{...t,id:'remounted'}));
  assert.equal(new Set(Array.from({length:60},(_,i)=>P.greeting(m,{...t,name:'Lee'+i}))).size,6);
});

test('Visits stop beside the target in world space even on long, close and head-on walks',()=>{
  const target=[10,35];
  for(const bearing of [0,45,90,180,259]){
    for(const length of [1,5,35,68]){
      const from=P.offset(target,length,(bearing+180)*Math.PI/180);
      const pt=P.approach(from,target,bearing,5,()=>true);
      assert.ok(Math.abs(P.distance(target,pt)-5)<.002);
      assert.ok(Math.abs(P.distance(from,pt)-Math.hypot(length,5))<.002);
    }
  }
  const start=P.offset(target,18,Math.PI);
  assert.ok(P.approach(start,target,0,4,pt=>pt[0]<10)[0]<10);
  assert.equal(P.approach(start,target,0,4,()=>false),undefined);
});
test('Handheld movement stays subtle without drift over a long play session',()=>{
  const values=Array.from({length:12001},(_,i)=>P.sway(i/10));
  assert.ok(Math.max(...values)<.17&&Math.min(...values)>-.17);
  assert.ok(Math.max(...values)>.1&&Math.min(...values)<-.1);
});
