const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = { PokeEco: {} };
require('../js/data/musicMap.js');
require('../js/engine/bgmManager.js');

function fixture() {
  const events = [], starts = [], loads = [], timers = new Map();
  let ms = 0, sequence = 0;
  const clock = {
    setTimeout(fn, duration) {
      timers.set(++sequence, { at: ms + duration, fn });
      return sequence;
    },
    clearTimeout(id) { timers.delete(id); }
  };
  const audio = {
    async load(ctx, url) { loads.push(url); return url; },
    play(ctx, output, file, offset, fade) {
      const start = ms;
      starts.push({ file, offset, fade });
      return { stop: () => offset + (ms - start) / 1000 };
    }
  };
  const player = window.PokeEco.createMusicPlayer({}, {}, info => events.push(info),
    { clock, audio, now: () => ms, random: () => .5 });
  async function tick(interval) {
    const end = ms + interval;
    while (timers.size) {
      const [id, next] = [...timers].sort((a,b) => a[1].at - b[1].at)[0];
      if (next.at > end) break;
      timers.delete(id);
      ms = next.at;
      await next.fn();
    }
    ms = end;
  }
  return { player, audio, starts, events, tick, loads, timers };
}
const scene = (key, ...titles) => ({
  key, category: key === 'field' ? 'environment' : 'situation',
  tracks: titles.map(url => ({ url, title: url }))
});
const field = scene('field', 'first', 'second');
const popup = scene('chef', 'kitchen');

test('NPC menus and visibility pauses retain playhead and 5–8 minute countdown', async () => {
  const { player, events, starts, tick, timers } = fixture();
  await player.setScenes([field], true);
  const first = starts[0].file;
  assert.equal(events.at(-1).announce, true);
  await tick(140000);
  await player.setScenes([field,popup],true);
  assert.equal(events.at(-1).announce, false);
  assert.equal(timers.size, 0);
  await tick(8000);
  await player.setScenes([field,popup,scene('other','details')],true);
  await tick(400000);
  await player.setScenes([field,popup],true);
  assert.equal(starts.at(-1).offset, 8);
  await player.setScenes([field],true);
  assert.equal(starts.at(-1).offset, 140);
  assert.equal(events.at(-1).announce, false);
  await player.setScenes([field],false);
  await tick(600000);
  await player.setScenes([field],true);
  await tick(249999);
  assert.equal(starts.at(-1).file,first);
  await tick(1);
  assert.notEqual(starts.at(-1).file,first);
  assert.ok(starts.at(-1).fade >= .6 && starts.at(-1).fade <= 1.2);
  assert.equal(events.at(-1).announce, true);
  await tick(300000);
  await player.previousTrack();
  assert.equal(starts.at(-1).file, first);
  await tick(91000);
  assert.equal(starts.at(-1).file, first);
  await player.nextTrack();
  assert.notEqual(starts.at(-1).file, first);
});

test('one theme per battle, cycle by encounter identity, hold defeat until the summary closes', async () => {
  const { player, events, starts, tick } = fixture();
  const battle = { ...scene('trainer_battle','a','b','c'), perEncounter: true, token: {} };
  await player.setScenes([field,battle],true);
  await player.nextTrack();
  await tick(900000);
  await player.setScenes([field,{...battle}],true);
  assert.deepEqual(starts.map(s=>s.file),['a']);
  assert.equal(events.at(-1).canSkip, false);
  await player.setScenes([field,{...battle,token:{}}],true);
  assert.equal(starts.at(-1).file,'b');
  await player.setScenes([field,{...scene('defeat'),quiet:true}],true);
  await tick(70000);
  assert.equal(events.at(-1).playing,false);
  await player.setScenes([field],true);
  assert.equal(events.at(-1).playing,true);
  await player.setScenes([field,popup],true);
  assert.equal(starts.at(-1).file,'kitchen');
});

test('matching file continues, four-entry cache evicts least recently used recording', async () => {
  const { player, starts, loads } = fixture();
  for (const f of 'aabcdaeb') await player.setScenes([scene('item'+f,f)],true);
  assert.deepEqual(starts.map(s=>s.file),[...'abcdaeb']);
  assert.deepEqual(loads,[...'abcdeb']);
});

test('late decode cannot replace a newer scene', async () => {
  const { player, audio, starts } = fixture();
  let finish;
  audio.load = (_, url) => url === 'kitchen' ? new Promise(resolve => {finish = resolve;}) : url;
  const first = player.setScenes([field,popup],true);
  await player.setScenes([field],true);
  finish('kitchen');
  await first;
  assert.equal(starts.length, 1);
  assert.notEqual(starts[0].file,'kitchen');
});

test('mixed soundtrack, ocean Surf arrangements and trainer selection', () => {
  const map = window.PokeEco.musicMap;
  assert.equal(Object.values(map).filter(v => v.category === 'environment').length,15);
  assert.deepEqual(map.saltwater.tracks.filter(t=>t.title==='Surf').map(t=>t.game).sort(), ['FRLG','HGSS','RSE']);
  assert.equal(map.trainer_battle.tracks.length,4);
  assert.ok(!map.industrial.tracks.some(t=>t.title==='Pokémon Network Center'));
  assert.ok(map.trainer_battle.perEncounter && map.encounter.perEncounter);
  assert.equal(map.oak_intro.tracks[0].title,'Introductions');
  const songs = Object.values(map).flatMap(v=>v.tracks);
  const selected = [...new Set(songs.concat(window.PokeEco.reservedMusic).map(t=>t.file).filter(Boolean))].sort();
  const manifest = require('../assets/audio/music/loop-points.json');
  assert.deepEqual(selected,Object.keys(manifest).sort());
  assert.ok(map.park.tracks.some(t=>t.title==='National Park'));
  assert.ok(map.park.tracks.every(t=>/^(National Park|Route )/.test(t.title)));
  assert.ok(!songs.some(s=>window.PokeEco.reservedMusic.some(t=>s.file && s.file===t.file)));
  assert.ok(!map.biking && !map.mart && !map.storage && !map.idle_select && !map.idle_results);
  assert.ok(map.evolved.oneShot && map.trail_hike);
  assert.ok(!songs.some(t=>t.title==='Cycling'));
  assert.ok(songs.every(t=>t.title && t.title!=='Epilogue'));
});

test('welcome, NPC introductions and encounters start without fading in', async () => {
  const { player, starts } = fixture();
  await player.setScenes([scene('oak_intro','welcome')],true);
  assert.equal(starts.at(-1).fade,0);
  for (const key of ['nurse_joy','chef','caretaker','fossil_maniac','bug_intro','fish_intro','swimmer_intro','ace_trainer_intro','hiker_intro','breeder_intro','bird_keeper_intro','oak_field']) {
    await player.setScenes([field,scene(key,key)],true);
    assert.equal(starts.at(-1).fade,0);
  }
  const battle = { ...scene('encounter','a','b'), perEncounter:true };
  await player.setScenes([field,battle],true);
  assert.equal(starts.at(-1).fade,0);
  await player.setScenes([field],true);
  assert.ok(starts.at(-1).fade >= .6);
});

test('all field songs get a turn before a repeat, including return visits', async () => {
  const { player, starts, tick } = fixture();
  const city = scene('field','a','b','c','d');
  await player.setScenes([city],true);
  await tick(390000);
  await player.setScenes([popup],true);
  await player.setScenes([city],true);
  await tick(390000);
  assert.equal(new Set(starts.map(row=>row.file).filter(file=>file!=='kitchen')).size,4);
  const previous = starts.at(-1).file;
  await tick(390000);
  assert.notEqual(starts.at(-1).file,previous);
});

test('duplicate cues do not extend a celebration, evolution finishes first, new battles take priority', async () => {
  const { player, audio, events, tick } = fixture();
  let finish;
  const play = audio.play;
  audio.play = (...args) => { if (args[5]) finish=args[5]; return play(...args); };
  await player.setScenes([field],true);
  await player.cue(scene('wild_win','win'),12000);
  await tick(1500);
  await player.cue(scene('wild_win','win'),12000);
  await tick(10499);
  assert.equal(events.at(-1).key,'wild_win');
  await tick(1);
  assert.equal(events.at(-1).key,'field');
  await player.cue({...scene('evolved','congratulations'),oneShot:true});
  await player.cue(scene('wild_win','win'),12000);
  assert.equal(events.at(-1).key,'evolved');
  await finish();
  assert.equal(events.at(-1).key,'wild_win');
  await player.setScenes([field,scene('encounter','battle')],true);
  await tick(15000);
  assert.equal(events.at(-1).key,'encounter');
  await player.setScenes([field],true);
  assert.equal(events.at(-1).key,'field');
});

test('travel needs continuous presence and cancels a switch during the loop wait',()=>{
  const choose=window.PokeEco.travelMusic();
  let time=0;
  function stay(key,seconds,expected,loop=60000) {
    for(let i=0;i<seconds;i++) assert.equal(choose(key,(time++)*1000,loop),expected);
  }
  stay('city',5,'city');
  stay('surfing',3,'city');
  stay('city',1,'city');
  stay('park',35,'city');
  stay('forest',39,'city',0);
  stay('city',5,'city');
  stay('park',75,'city');
  stay('park',1,'park');
  stay('city',32,'park',2000);
  stay('city',1,'city');
});

test('catch victory lasts only while open, defeat pauses until return and restores the previous field offset',async()=>{
  const {player,starts,events,tick}=fixture();
  const battle={...scene('encounter','battle'),perEncounter:true};
  const loss={...scene('defeat'),quiet:true};
  await player.setScenes([field],true);
  await tick(2300);
  const original=starts.at(-1).file;
  await player.setScenes([field,battle],true);
  await player.setScenes([field,scene('wild_win','won')],true);
  await tick(18000);
  assert.equal(events.at(-1).key,'wild_win');
  await player.setScenes([field],true);
  assert.equal(starts.at(-1).offset,2.3);
  await tick(1000);
  await player.setScenes([field,battle],true);
  await player.setScenes([field,loss],true);
  assert.equal(events.at(-1).playing,false);
  await tick(300);
  await player.setScenes([field],true);
  assert.equal(starts.at(-1).file,original);
  assert.equal(starts.at(-1).offset,3.3);
  assert.ok(starts.at(-1).fade>0);
});

test('manual pause persists through refreshes and resumes the same track and playhead',async()=>{
  const {player,tick,starts,events,timers}=fixture();
  await player.setScenes([field],true);
  await tick(12345);
  await player.togglePause();
  await player.setScenes([field],true);
  await player.cue(scene('event','reward'),3000);
  await tick(600000);
  assert.equal(starts.length,1);
  assert.equal(timers.size,0);
  assert.ok(events.at(-1).paused && !events.at(-1).playing);
  await player.togglePause();
  assert.equal(starts.at(-1).offset,12.345);
  assert.equal(starts.at(-1).file,starts[0].file);
  assert.ok(events.at(-1).playing && !events.at(-1).paused);
});

test('Trainer preloading shares a pending request and leaves the playlist cursor untouched until battle',async()=>{
  const {player,starts,loads,audio}=fixture();
  const challenge={...scene('trainer_battle','a','b'),perEncounter:true};
  await player.setScenes([field],true);
  const waiting=new Map();
  audio.load=(_,url)=>new Promise(resolve=>{loads.push(url);waiting.set(url,()=>resolve(url))});
  player.prepare(scene('encounter','wild'));
  player.prepare(scene('evolved','cue'));
  player.prepare(challenge);
  player.prepare(challenge);
  assert.deepEqual(loads.slice(1),['wild','cue','a']);
  assert.equal(starts.length,1);
  const playing=player.setScenes([field,{...challenge,token:{}}],true);
  for(const finish of waiting.values())finish();
  await playing;
  assert.deepEqual(starts.at(-1),{file:'a',offset:0,fade:0});
  assert.equal(loads.filter(url=>url==='a').length,1);
  await player.setScenes([field],true);
  player.prepare(challenge);
  assert.equal(loads.at(-1),'b');
  waiting.get('b')();
});
