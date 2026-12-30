const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
global.window=global;
for(const file of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData',
  'engine/storage','engine/combat','engine/ecology','engine/gbaAssets','ui/moveEffects']){
  require('../js/'+file);
}
const {Combat:C,GbaAssets:A}=PokeEco;
const asset=name=>path.join(__dirname,'..',name);
function dimensions(file){
  const png=fs.readFileSync(asset(file));
  assert.equal(png.toString('ascii',1,4),'PNG');
  return [png.readUInt32BE(16),png.readUInt32BE(20)];
}
test('The new sheet supplies 32 native cells, with hooks shared only by the pack',()=>{
  const dir='assets/eco-icons/';
  const names=fs.readdirSync(asset(dir)).filter(s=>s.endsWith('.png'));
  assert.equal(names.length,32);
  for(const name of names)assert.deepEqual(dimensions(dir+name),[32,32]);
  const singles=['aim_berry','silver_berry','golden_berry','chef_bait','poffin','fishing_lure','research_trowel'];
  const paths=singles.map(id=>A.getItemIconUrl(id));
  assert.equal(new Set(paths).size,singles.length);
  for(const file of paths)assert.ok(file.startsWith(dir)&&fs.existsSync(asset(file)));
  assert.equal(A.getItemIconUrl('fishing_lure_pack'),A.getItemIconUrl('fishing_lure'));
  assert.equal(A.getWorldAssetUrl('berry_tree','pinap_berry'),dir+'pinap_plant.png');
  assert.notEqual(A.getWorldAssetUrl('berry_tree','razz_berry'),dir+'pinap_plant.png');
});
test('The six original cracks share the full stone coordinate system',()=>{
  for(const id of [1,2,3,4,5,6,'tablet-full'])assert.deepEqual(dimensions('assets/unown/tablet/'+id+'.png'),[192,144]);
});
test('Battle feedback uses the effective type and restores energy only on a real drain',()=>{
  const unit=id=>C.createBattleUnit(C.createWildBattleMon({speciesId:id,level:25}),false);
  const use=(a,d,id)=>{
    const fx={};
    C.executeSingleAction(a,d,{id,pp:5},fx);
    return fx;
  };
  const a=unit(43);
  a.mon.ability='No Guard';
  a.mon.hp=1;
  const fx=use(a,unit(54),'mega_drain');
  assert.equal(fx.type,'Grass');
  assert.equal(fx.category,'special');
  assert.ok(fx.drain&&a.mon.hp>1);
  a.mon.hp=a.mon.maxHp;
  assert.ok(!use(a,unit(54),'mega_drain').drain);
  a.mon.ability='Normalize';
  assert.equal(use(a,unit(54),'mega_drain').type,'Normal');
});
test('Misses and immunities do not start a hit animation',()=>{
  const fx={type:'Normal',category:'physical'};
  // No DOM in this test. A visual hit would attempt to allocate a canvas.
  PokeEco.moveEffects.play(true,{...fx,effect:1,miss:true});
  PokeEco.moveEffects.play(false,{...fx,effect:0});
});
