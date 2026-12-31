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

test('Move completion waits for the renderer even when a timer beats the final frame',()=>{
  const frames=[],timers=[];
  const clock={
    performance:{now:()=>0},requestAnimationFrame:fn=>frames.push(fn),
    setTimeout:(fn,ms)=>timers.push({fn,ms})
  };
  const stage={append(node){node.isConnected=true}};
  const document={
    getElementById:()=>stage,
    createElement:()=>({dataset:{},setAttribute(){},remove(){this.isConnected=false}})
  };
  const PokeEco={clock};
  require('node:vm').runInNewContext(fs.readFileSync(asset('js/ui/moveEffects.js'),'utf8'),{
    window:{PokeEco},document,matchMedia:()=>({matches:false})
  });
  const effects=PokeEco.moveEffects;
  effects.play(true,{category:'special',type:'Electric',effect:1});
  effects.respond(false,'heal',240);
  let finished=0;
  effects.afterEffects(420,()=>finished++);
  assert.equal(timers.length,1);
  assert(timers[0].ms>=1060);
  timers[0].fn();
  assert.equal(finished,0);
  for(const render of frames.splice(0))render(1100);
  assert.equal(finished,1);
});

test('Travel stays behind the partner in both directions, with bursts on their recipient',()=>{
  const planes=[],stage={append(node){planes.push(node.dataset.plane)}};
  const PokeEco={clock:{performance:{now:()=>0},requestAnimationFrame:()=>1}};
  const document={getElementById:()=>stage,createElement:()=>({dataset:{},setAttribute(){}})};
  require('node:vm').runInNewContext(fs.readFileSync(asset('js/ui/moveEffects.js'),'utf8'),{
    window:{PokeEco},document,matchMedia:()=>({matches:false})
  });
  const shot={type:'Electric',category:'special',effect:1};
  const fx=PokeEco.moveEffects;
  for(const player of [true,false]){
    fx.play(player,shot);
    assert.deepEqual(planes.splice(0),['between',player?'far':'near']);
    fx.play(player,{...shot,type:'Grass',drain:10});
    assert.deepEqual(planes.splice(0),['between',player?'near':'far']);
    fx.play(player,{...shot,category:'physical'});
    assert.deepEqual(planes.splice(0),[player?'far':'near']);
  }
});


test('Stat changes wait for impact, group matching directions and stop when battle ends',()=>{
  const history=[],timers=[];
  const PokeEco={
    clock:{setTimeout:(fn,ms)=>timers.push({fn,ms})},
    SoundFx:{playEffect:k=>history.push('audio '+k)},
    moveEffects:{
      respond:(player,k)=>history.push((player?'near ':'far ')+k),
      afterEffects:(ms,fn)=>timers.push({fn,ms})
    }
  };
  require('node:vm').runInNewContext(fs.readFileSync(asset('js/ui/battleMotion.js'),'utf8'),{
    window:{PokeEco},matchMedia:()=>({matches:false})
  });
  const motion=PokeEco.battleMotion,unit={mon:{hp:10},stages:{def:0,spe:0,spa:0}};
  const before=motion.snapshot(unit),queue=[];
  motion.collectStats(before,false,queue);
  assert.equal(queue.length,0);
  Object.assign(unit.stages,{def:-1,spe:2,spa:1});
  motion.collectStats(before,false,queue);
  assert.deepEqual(queue.map(c=>c.kind),['down','up']);
  assert.deepEqual(history,[]);
  let active=true;
  motion.impactThenStats('hit',queue,()=>active,()=>history.push('done'));
  assert.deepEqual(history,['audio hit']);
  assert.ok(timers[0].ms>350);
  timers.shift().fn();
  assert.deepEqual(history.slice(1),['far down','audio down']);
  timers.shift().fn();
  assert.deepEqual(history.slice(-2),['far up','audio up']);
  timers.shift().fn();
  assert.equal(history.at(-1),'done');
  motion.impactThenStats('hit',queue,()=>active,()=>history.push('stale'));
  active=false;
  timers.shift().fn();
  assert.equal(history.at(-1),'audio hit');
  unit.mon.hp=0;
  const fainted=[];
  motion.collectStats(before,false,fainted);
  assert.equal(fainted.length,0);
});
