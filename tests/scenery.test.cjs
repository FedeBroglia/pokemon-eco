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
  assert.equal(panorama({...survey,biome:'park',localBuildingCount:33}), 'city');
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
