const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
global.PokeEco = {};
require('../js/engine/worldApi.js');
require('../js/engine/fieldScenery.js');
const {holdScene, panorama, lightLevel, facades} = PokeEco.FieldScenery;

test('horizons use local surveys and keep open water clear', () => {
  const survey = {osmSource:'OSM', biome:'forest'};
  assert.equal(panorama({...survey,osmSource:'offline'}), null);
  assert.equal(panorama(survey), 'forest');
  assert.equal(panorama(survey,true), 'volcano');
  assert.equal(panorama({...survey,elevationM:1500}), 'mountain');
  assert.equal(panorama({...survey,biome:'saltwater',localBuildingCount:33}), 'clear');
  assert.equal(panorama({...survey,biome:'park',localBuildingCount:33}), 'clear');
});

test('a crossing needs 30 continuous seconds outside encounters', () => {
  const select = holdScene();
  assert.equal(select('city',0),'city');
  for(let s=1;s<=29;s++)assert.equal(select('forest',s*1000),'city');
  assert.equal(select('forest',30000,true),'city');
  assert.equal(select('forest',31000),'city');
  assert.equal(select(null,32000),'city');
  assert.equal(select('forest',33000),'city');
  for(let s=90;s<120;s++)assert.equal(select('forest',s*1000),'city');
  assert.equal(select('forest',120000),'forest');
  assert.equal(select('mountain',120001,false,true),'mountain');
});

test('window occupancy follows local sunset and sunrise', () => {
  const env={time:'night',sunrise:'2026-12-24T06:00',sunset:'2026-12-23T18:00',utcOffsetSec:-10800};
  const at = hour => lightLevel(env,new Date(Date.UTC(2026,11,23,hour+3)));
  for(const [hour,n] of [[12,0],[18,.25],[21,.7],[24,.4],[27,.12],[30,0]]){
    assert.ok(Math.abs(at(hour)-n)<.00001, 'hour '+hour+' got '+at(hour));
  }
});

test('windows start at five metres and roofs block light without glowing', () => {
  const f={properties:{render_height:30},geometry:{type:'Polygon',coordinates:[[[0,0],[10,0],[10,10],[0,10],[0,0]]]}};
  const origin={x:0,y:0,meterInMercatorCoordinateUnits:()=>1};
  const vertices=facades([f,f],origin,([x,y])=>({x,y}),require('../js/vendor/earcut/dist/earcut.min.js'));
  assert.equal(vertices.length,30*7);
  for(let i=0;i<vertices.length;i+=7){
    if(i<6*7)assert.ok(vertices[i+6]<0);
    else {
      assert.ok(vertices[i+6]>=0);
      assert.ok(Math.abs(vertices[i+2]-vertices[i+4]*3.35-5)<.001);
    }
  }
});

test('a long building fades by its closest wall, including interiors and courtyards', () => {
  const {footprintDistance}=PokeEco.FieldScenery;
  const block=[0,0,100,0,100,100,0,100];
  const d=(x,y)=>footprintDistance(block,[],x,y);
  assert.equal(d(50,-30),30);
  assert.equal(d(50,50),0);
  assert.equal(d(50,0),0);
  assert.equal(d(-18,-24),30);
  const courtyard=[...block,10,10,90,10,90,90,10,90];
  assert.equal(footprintDistance(courtyard,[4],50,50),40);
  assert.equal(footprintDistance(courtyard,[4],5,50),0);
});

test('a city clears the horizon while other terrain keeps its silhouette', () => {
  for(const [biome,key] of [['city','clear'],['industrial','clear'],['forest','forest'],['mountain','mountain'],['volcanic','volcano']])
    assert.equal(panorama({biome,sourceMode:'Manual Override'}),key);
});

test('a building shares one fade range across its roof, walls and windows', () => {
  const feature=x=>({properties:{height:30},geometry:{type:'Polygon',coordinates:[[[x,0],[x+10,0],[x+10,10],[x,10],[x,0]]]}});
  const groups=[];
  const origin={x:0,y:0,meterInMercatorCoordinateUnits:()=>1};
  const data=facades([feature(20),feature(45)],origin,([x,y])=>({x,y}),require('../js/vendor/earcut/dist/earcut.min.js'),groups);
  assert.deepEqual(groups.map(g=>[g.from,g.to]),[[0,30],[30,60]]);
  assert.equal(data.length,groups[1].to*7);
});

test('batched city features prioritise nearby buildings regardless of tile order', () => {
  const polygons=[70,40,8].map(x=>[[[x,0],[x+8,0],[x+8,8],[x,8],[x,0]]]);
  const tile={properties:{height:25},geometry:{type:'MultiPolygon',coordinates:polygons}};
  const origin={x:0,y:0,meterInMercatorCoordinateUnits:()=>1},groups=[];
  facades([tile],origin,([x,y])=>({x,y}),require('../js/vendor/earcut/dist/earcut.min.js'),groups);
  assert.deepEqual(groups.map(g=>g.xy[0]),[8,40,70]);
});

test('building cutoff is independent of flower fading and has a smooth shoulder',()=>{
  const {buildingOpacity}=PokeEco.FieldScenery;
  for(const d of [0,30,99,100])assert.equal(buildingOpacity(d),0);
  assert.equal(buildingOpacity(132.5),.5);
  assert.equal(buildingOpacity(165),1);
  assert(buildingOpacity(101)<.001);
  assert(buildingOpacity(164)>.999);
});

test('a close-up clears remote camera and target buildings, including a wall across the sight line',()=>{
  const {clearance,buildingOpacity}=PokeEco.FieldScenery;
  const origin={x:0,y:0,meterInMercatorCoordinateUnits:()=>1},groups=[];
  const polygons=[[350,-4,360,4],[490,-200,510,200],[650,15,670,30],[500,180,520,195]]
    .map(([x,y,r,b])=>[[[x,y],[r,y],[r,b],[x,b],[x,y]]]);
  facades([{properties:{height:22},geometry:{type:'MultiPolygon',coordinates:polygons}}],
    origin,([x,y])=>({x,y}),require('../js/vendor/earcut/dist/earcut.min.js'),groups);
  const camera={ax:300,ay:0,bx:700,by:0};
  assert.equal(groups.length,4);
  for(const g of groups){
    assert.equal(buildingOpacity(clearance(g,0,0)),1);
    assert.equal(buildingOpacity(clearance(g,0,0,camera)),g.cy>170?1:0);
  }
});
