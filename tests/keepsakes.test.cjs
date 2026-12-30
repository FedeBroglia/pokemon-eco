const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
global.window=global;
global.PokeEco={};
require('../js/data/keepsakes');
require('../js/engine/gbaAssets');
const {Keepsakes:K,GbaAssets:G}=PokeEco;

test('Each gift has dedicated transparent art even in saves with a borrowed icon',()=>{
  assert.equal(K.gifts.length,17);
  const urls=new Set();
  for(const gift of K.gifts){
    const legacy={name:gift.name,icon:'leaf_stone'};
    const url=G.getItemIconUrl(K.icon(legacy));
    assert.equal(url,'assets/keepsakes/'+gift.icon+'.png');
    urls.add(url);
    const file=fs.readFileSync(path.join(__dirname,'..',url));
    assert.equal(file.readUInt32BE(16),32);
    assert.equal(file.readUInt32BE(20),32);
    assert.equal(file[25],6);
  }
  assert.equal(urls.size,17);
  assert.equal(K.icon({name:'Unknown keepsake',icon:'pearl'}),'pearl');
  assert.equal(K.url('leaf_stone'),'');
});

test('Keepsake artwork preserves existing regional gifts and both 15% rolls',()=>{
  for(const gift of K.gifts.filter(g=>g.place)){
    assert.equal(K.pick(gift.place,.149).icon,'forked_branch');
    assert.equal(K.pick(gift.place,.15).icon,'polished_stone');
    assert.equal(K.pick(gift.place,.3),gift);
  }
  assert.equal(K.pick('unknown',.9).icon,'four_leaf_clover');
});
