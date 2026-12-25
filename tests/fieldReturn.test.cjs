const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;
for(const f of ['data/pokeapi_bundle','data/regions','data/gen1','engine/fieldReturn','engine/ecology'])
  require('../js/'+f+'.js');
const {FieldReturn:F,Ecology:E,Data}=PokeEco;
const base={config:{},away:300000,now:900000,count:0,cap:5,park:false,water:true,sea:true,rippleSlots:2};
test('a brief visit cannot generate a roll, a 30s absence need not pay out',()=>{
  for(const away of [-1,0,5000,19999])assert.deepEqual(F.population({...base,away},()=>assert.fail()),{ages:[],ripples:[]});
  assert.equal(F.population({...base,away:30000},()=>.99).ages.length,0);
  assert.equal(F.population({...base,away:30000},()=>.5).ages.length,1);
});
test('bounded field replay uses live intervals, caps, expiry, lure, park and cooldown rules',()=>{
  const run=(o={},rng=()=>.5)=>F.population({...base,...o},rng);
  assert.equal(F.interval({},false,false,false,()=>.5),26000);
  assert.equal(F.interval({},false,true,false,()=>.5),15080);
  assert.deepEqual(run(),run({away:1200000}));
  assert.equal(run().ages.length,5);
  assert.equal(run({count:4}).ages.length,1);
  assert.equal(run({count:5}).ages.length,0);
  assert.equal(run({cooldown:base.now+3000}).ages.length,0);
  assert.equal(run({away:30000,park:true},()=>.7).ages.length,1);
  assert.equal(run({away:30000,park:false},()=>.7).ages.length,0);
  assert.equal(run({rippleSlots:1}).ripples.length,1);
  assert.equal(run({water:false}).ripples.length,0);
  assert(run().ripples.every(left=>left>0 && left<=56000));
  assert.equal(run({config:{stayMinMin:.5,stayMaxMin:.75}}).ages.length,1);
});

test('freshwater rolls more often, without changing the ocean clock or the cap',()=>{
  assert.equal(F.nextRipple(false,()=>.5),16000);
  assert.equal(F.nextRipple(true,()=>.5),15000);
  assert(F.rippleRoll(false,()=>.77));
  assert(!F.rippleRoll(false,()=>.78));
  assert(F.rippleRoll(true,()=>.79));
  assert(!F.rippleRoll(true,()=>.8));
  assert.equal(F.population({...base,sea:false},()=>.5).ripples.length,2);
  assert.equal(F.population({...base,sea:false,rippleSlots:0},()=>.5).ripples.length,0);
});

test('pond and lake sampling respects banks, islands and distance from the player',()=>{
  const pt=(x,y)=>[x/111320,y/111320];
  const rect=(x,y,w,h)=>[pt(x,y),pt(x+w,y),pt(x+w,y+h),pt(x,y+h),pt(x,y)];
  const lake=[rect(-70,-55,95,125),rect(-50,-30,40,70)];
  const pond=[rect(48,10,23,21)];
  const features=[{geometry:{type:'MultiPolygon',coordinates:[lake,pond,[rect(200,0,50,50)]]},properties:{class:'lake'}}];
  const samples=F.fishingCandidates(features,0,0,90,()=>.5);
  assert(samples.some(p=>p.lon*111320>48));
  assert(samples.some(p=>p.lon<0));
  for(const {lat,lon,water} of samples){
    const [x,y]=[lon*111320,lat*111320];
    assert.equal(water,'freshwater');
    assert(Math.hypot(x,y)>=7.99 && Math.hypot(x,y)<=90.01);
    assert(!(x>-50 && x< -10 && y>-30 && y<40));
    if(x>25)assert(x>=48 && x<=71 && y>=10 && y<=31);
  }
  assert.deepEqual(F.fishingCandidates([],0,0),[]);
});

test('open sea and a narrow river crossing the viewport both supply fishing candidates',()=>{
  const candidates=(kind,type,coordinates)=>F.fishingCandidates([{properties:{class:kind},geometry:{type,coordinates}}],0,0);
  const river=candidates('river','LineString',[[-1,0],[1,0]]);
  assert(river.length && river.every(p=>p.lat===0 && p.water==='freshwater'));
  const sea=candidates('ocean','Polygon',[[[-1,-1],[-1,1],[1,1],[1,-1],[-1,-1]]]);
  assert(sea.length && sea.every(p=>p.water==='saltwater'));
});
test('Repel steps sideways for a head-on approach and leaves distant spawns alone',()=>{
  assert.equal(F.avoidance(0,40,0),null);
  assert.equal(F.avoidance(0,-30,0),null);
  const right=F.avoidance(0,12,0);
  assert(Math.sin(right.heading)>.5);
  assert.equal(F.avoidance(-.1,12,0,right.side).side,right.side);
  assert(Math.sin(F.avoidance(-8,0,0).heading)<0);
  assert(Number.isFinite(F.avoidance(0,0,Math.PI/2).heading));
});
test('better rods always retain the basic fish and open deeper species',()=>{
  for(const biome of ['beach','freshwater']) {
    const pool=rod=>E.fishingPool(rod,{biome,time:'night',tempC:10});
    const old=pool('old_rod'),good=pool('good_rod'),superRod=pool('super_rod');
    const ids=arr=>arr.map(x=>x[0]);
    assert.equal(old.find(x=>x[0]===129)[1]/old.reduce((n,x)=>n+x[1],0),.72);
    assert(ids(old).every(id=>ids(good).includes(id)));
    assert(ids(good).every(id=>ids(superRod).includes(id)));
    const mid=biome==='beach'?223:318, deep=biome==='beach'?366:340;
    assert(!ids(old).includes(mid) && ids(good).includes(mid));
    assert(!ids(good).includes(deep) && ids(superRod).includes(deep));
    for(const [id,weight] of superRod)assert(Data.SPECIES_BY_ID[id] && weight>0);
  }
});
test('early routes tighten slightly and harder targets stay difficult',()=>{
  const odds=(id,firstCatch)=>E.computeCatchBallInfo({species:Data.SPECIES_BY_ID[id],level:5},'poke_ball',null,{firstCatch}).chance;
  for(const id of [10,16,19,163,265,276])assert(Math.abs(odds(id,false)/odds(id,true)-.90)<1e-6);
  assert.equal(odds(133,false),odds(133,true));
  assert(odds(280,false)<odds(280,true));
});

test('Eevee keeps all stone choices and swaps only the friendship branch as daylight changes',()=>{
  const bag={water_stone:1,thunder_stone:1,fire_stone:1};
  const ready=(time,friendship,level=16)=>E.getEvolutionOptions({speciesId:133,friendship,level},bag,{time})
    .filter(o=>o.ready).map(o=>o.toId);
  for (const time of ['day','dawn','dusk','night']) {
    assert.deepEqual(ready(time,159,15),[]);
    assert.deepEqual(ready(time,160,15),[['dawn','day'].includes(time)?196:197]);
    assert.deepEqual(ready(time,159),[134,135,136]);
    assert.deepEqual(ready(time,160),[134,135,136,['dawn','day'].includes(time)?196:197]);
  }
});

test('Fishing ignores small isolated water, even next to lakes, and tagged swimming pools of any size',()=>{
  const box=(x,w)=>[[x,0],[x+w,0],[x+w,w],[x,w],[x,0]].map(([x,y])=>[x/111320,y/111320]);
  const shape=(properties,...rings)=>({properties,geometry:{type:'MultiPolygon',coordinates:rings.map(r=>[r])}});
  assert.equal(F.fishingCandidates([shape({leisure:'swimming_pool'},box(8,50))],0,0).length,0);
  assert.equal(F.fishingCandidates([shape({},box(8,15),box(30,15))],0,0).length,0);
  const samples=F.fishingCandidates([shape({},box(8,15),box(30,30))],0,0);
  assert(samples.length>0);assert(samples.every(p=>p.lon*111320>=30));
});
