const test=require('node:test');
const assert=require('node:assert/strict');
global.window={PokeEco:{}};
require('../js/ui/noticeQueue.js');

function fixture(){
  let time=0,blocked=false,visible;
  const clock={setTimeout(){},clearTimeout(){}};
  const queue=window.PokeEco.createNoticeQueue({clock,now:()=>time,blocked:()=>blocked,
    show(n,dismiss){
      assert(!visible,'notifications cannot overlap');
      visible={...n,dismiss};
      return ()=>{visible=null};
    }});
  return {queue,get visible(){return visible},tick(ms){time+=ms;queue.pump()},
    block(value){blocked=value;queue.pump()}};
}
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
