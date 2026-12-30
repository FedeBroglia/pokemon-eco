const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;global.PokeEco={};
require('../js/ui/trailAtlas');
require('../js/data/trailSamples');
const A=PokeEco.TrailAtlas;

test('Fit a northbound hike horizontally and allow a manual north-up print',()=>{
  const entry={origin:[-74,40],points:[[0,0],[0,600],[0,1200]],meters:1200};
  const auto=A.view(entry,'auto'),north=A.view(entry,0);
  assert(Math.abs(auto.pins[0][1]-auto.pins[2][1])<.001);
  assert(auto.pins[2][0]>auto.pins[0][0]+700);
  assert(north.pins[2][1]<north.pins[0][1]);
  assert(Math.abs(north.pins[2][0]-north.pins[0][0])<.001);
});
test('Print margins hold for the mapped samples under automatic and manual rotation',()=>{
  for(const {route,name} of trailSamples){
    const [,lon,lat]=route[0],origin=[lon,lat];
    const points=route.map(([,x,y])=>[(x-lon)*111320*Math.cos(lat*Math.PI/180),(y-lat)*111320]);
    for(const angle of ['auto',0,-38,90,180]){
      const {pins}=A.view({origin,points,meters:route.at(-1)[0]},angle);
      for(const [x,y] of pins)assert(x>=103&&x<=857&&y>=155&&y<=617,name+' '+angle);
    }
  }
});
test('Two different fixes get a curved estimate. A shared endpoint gets a dot. Pauses split the path.',()=>{
  function draw(points){
    const entry={points,meters:1500},calls=[];
    const ctx=new Proxy({}, {get:(_,k)=>(...args)=>calls.push([k,...args])});
    A.route(ctx,A.view(entry,'auto').pins,{dots:false},A.loop(entry));
    return calls;
  }
  const arc=draw([[0,0],[1500,0]]).find(([k])=>k==='quadraticCurveTo');
  assert(arc);assert(Math.abs(arc[2]-arc[4])>10);
  const round=draw([[0,0],[0,0]]);
  for(const calls of [round,draw([[0,0],[1000,600],[3,4]])]){
    assert.equal(calls.filter(([k])=>k==='arc').length,1);
    assert(!calls.some(([k])=>k.endsWith('CurveTo')));
  }
  assert(!A.loop({points:[[0,0],[70,0]],meters:10000}));
  assert.equal(A.view({points:[[0,0],[0,0]],meters:2000},'auto').pins[0][0],480);
  assert(trailSamples.every(s=>Number.isFinite(s.elevation)));
  assert(!draw([[0,0],[1500,0,1]]).some(([k])=>k.endsWith('CurveTo')));
});
test('Checkpoint dots can be hidden without removing endpoints or changing the route',()=>{
  const points=[[120,200],[440,245],[750,280]];
  for(const line of ['dots','dash','ink','ribbon']){
    const counts=[true,false].map(dots=>{
      let dotsDrawn=0;
      const ctx=new Proxy({}, {get:(_,k)=>()=>{if(k==='arc')dotsDrawn++}});
      A.route(ctx,points,{dots,line},false);
      return dotsDrawn;
    });
    assert.deepEqual(counts,[3,2]);
  }
});
