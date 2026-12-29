const test=require('node:test');
const assert=require('node:assert/strict');
global.window={PokeEco:{}};
require('../js/ui/noticeQueue.js');

function fixture(){
  let time=0,blocked=false,visible;
  const clock={setTimeout(){},clearTimeout(){}};
  const queue=window.PokeEco.createNoticeQueue({clock,capacity:1,now:()=>time,blocked:()=>blocked,
    show(n,dismiss){
      assert(!visible,'notifications cannot overlap');
      visible={...n,dismiss};
      return ()=>{visible=null};
    }});
  return {queue,get visible(){return visible},tick(ms){time+=ms;queue.pump()},
    block(value){blocked=value;queue.pump()}};
}
test('mission alerts survive five minutes off the field and resume with time to read',()=>{
  const f=fixture();
  f.block(true);f.queue.send({key:'research',duration:2000,hold:true});
  f.tick(300000);assert(!f.visible);
  f.block(false);assert.equal(f.visible.key,'research');
  f.tick(1850);f.block(true);f.tick(300000);assert(!f.visible);
  f.block(false);f.tick(2999);assert.equal(f.visible.key,'research');
  f.tick(2);assert(!f.visible);
});
test('ambient notices yield to gameplay, with one visible at a time',()=>{
  const f=fixture(),q=f.queue;
  q.send({key:'song',priority:0});
  q.send({key:'place',priority:1});
  q.send({key:'item',priority:3});
  assert.equal(f.visible.key,'item');
  q.send({key:'progress',priority:2});
  q.send({key:'complete',priority:4});
  f.visible.dismiss();
  assert.equal(f.visible.key,'complete');
  f.tick(3001);assert.equal(f.visible.key,'progress');
  f.tick(3001);assert.equal(f.visible.key,'place');
  q.cancel('song');f.tick(3001);assert(!f.visible);
});
test('replaced notices, delayed progress and expired tracks cannot overwrite completion',()=>{
  const f=fixture(),q=f.queue;
  q.send({key:'a',msg:'1/2'});
  const previous=f.visible.dismiss;
  q.send({key:'a',msg:'2/2',priority:4});
  previous();
  assert.equal(f.visible.msg,'2/2');
  f.block(true);assert(!f.visible);
  q.send({key:'a',msg:'1/2'});
  q.send({key:'song',ttl:500});
  f.tick(1200);f.block(false);assert.equal(f.visible.msg,'2/2');
  f.visible.dismiss();assert(!f.visible);
});
test('queued goal updates coalesce, and old alerts clear on save changes',()=>{
  const f=fixture(),q=f.queue;
  f.block(true);
  for(let i=0;i<9;i++)q.send({key:'goal',msg:i});
  f.block(false);assert.equal(f.visible.msg,8);
  q.reset();f.tick(500);assert(!f.visible);
});

test('three visible rows, queued overflow, staggered expiry and stale dismissal safety',()=>{
  let time=0;
  const visible=new Map();
  const q=window.PokeEco.createNoticeQueue({clock:{setTimeout(){},clearTimeout(){}},now:()=>time,
    blocked:()=>false,show(n,dismiss){visible.set(n.key,{n,dismiss});return()=>visible.delete(n.key)}});
  for(const key of ['a','b','c','d','e'])q.send({key});
  assert.deepEqual([...visible.keys()],['a','b','c']);
  time=3000;q.pump();assert.deepEqual([...visible.keys()],['b','c','d']);
  time=3400;q.pump();assert.deepEqual([...visible.keys()],['c','d','e']);
  const stale=visible.get('c').dismiss;
  q.send({key:'c',priority:4,msg:'Done'});stale();
  assert.equal(visible.get('c').n.msg,'Done');assert.equal(visible.size,3);
  q.reset();assert.equal(visible.size,0);
});
