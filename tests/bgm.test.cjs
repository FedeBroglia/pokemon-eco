// node --test tests/bgm.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

global.window = global;
global.document = { baseURI: 'https://example.org/eco/' };
const points = { loopStart: 2.125, loopEnd: 10.5 };
global.fetch = async url => ({
  ok: true,
  json: async () => ({ 'Poké #1.mp3': points, 'bad.mp3': { ...points, loopEnd: 90 } }),
  arrayBuffer: async () => new ArrayBuffer(0)
});
require('../js/engine/bgm.js');
const { Bgm } = PokeEco;

function context() {
  const sources = [];
  return {
    sources, currentTime: 0,
    decodeAudioData: async () => ({ duration: 20 }),
    createGain: () => ({ connect() {}, disconnect() {} }),
    createBufferSource() {
      const node = {
        connect() {}, disconnect() {},
        start(time, offset) { this.offset = offset; },
        stop() { this.onended(); }
      };
      sources.push(node);
      return node;
    }
  };
}

test('play intro once, wrap a paused position, and jump with a fresh source', async () => {
  const ac = context();
  const track = await Bgm.load(ac, Bgm.path('Poké #1.mp3') + '?v=3');
  const first = Bgm.play(ac, {}, track, 0, 0, () => assert.fail('stop advanced playlist'));
  const source = ac.sources[0];
  assert.equal(source.loop, true);
  assert.equal(source.loopStart, points.loopStart);
  assert.equal(source.loopEnd, points.loopEnd);
  assert.equal(source.offset, 0);
  ac.currentTime = points.loopEnd + 1;
  assert.equal(first.stop(), points.loopStart + 1);
  Bgm.play(ac, {}, track, points.loopEnd - 3);
  assert.equal(ac.sources[1].offset, 7.5);
  assert.equal(ac.sources[1].buffer, source.buffer);
});

test('loop the whole file for absent points and reject invalid intervals', async () => {
  await assert.rejects(Bgm.load(context(), Bgm.path('bad.mp3')), /Invalid loop/);
  const ac = context();
  Bgm.play(ac, {}, await Bgm.load(ac, Bgm.path('missing.mp3')));
  assert.equal(ac.sources[0].loop, true);
});

test('every installed MP3 has a valid loop interval', () => {
  const dir = path.join(__dirname, '../assets/audio/music');
  const map = JSON.parse(fs.readFileSync(path.join(dir, 'loop-points.json'), 'utf8'));
  const installed = fs.readdirSync(dir).filter(name => /\.mp3$/i.test(name));
  assert.deepEqual(installed.sort(),Object.keys(map).sort());
  for (const [name, {loopStart, loopEnd}] of Object.entries(map)) {
    assert.ok(Number.isFinite(loopStart) && Number.isFinite(loopEnd) &&
      loopStart >= 0 && loopEnd > loopStart, name);
  }
});
