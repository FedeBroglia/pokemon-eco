// Run from the project root with node --test tests/field.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const moduleName of [
  'data/pokeapi_bundle', 'data/gen1', 'data/combatData', 'data/skyCalendar',
  'engine/storage', 'engine/combat', 'engine/worldApi', 'engine/ecology', 'engine/distanceService'
]) require('../js/' + moduleName + '.js');

const { Ecology, Combat, WorldApi, Data, DistanceService } = PokeEco;
const table = (biome, osmTags = [], extra = {}) =>
  Ecology.computeSpawnTable({ biome, osmTags, time: 'day', weather: 'clear', ...extra }).rows;
const row = (rows, id) => rows.find(r => r.species.id === id);

test('restaurant tags do not sell seafood as habitat, including with a nearby pond', () => {
  const inland = table('city', ['restaurant']);
  assert.equal(row(inland, 129), undefined);
  const pond = table('city', ['pond_river']);
  const mixed = table('city', ['pond_river', 'restaurant']);
  for (const id of [83, 90, 98, 122, 129]) {
    assert.ok(!Data.SPECIES_BY_ID[id].osm.includes('restaurant'));
    assert.equal(row(mixed, id)?.weight, row(pond, id)?.weight);
  }
  assert.ok(row(mixed, 129).weight > 0);
  assert.ok(row(inland, 52).reasons.join(' ').includes('restaurant'));
});

test('a nearby tunnel shifts the daytime pool without unlocking fossils or drowning out water', () => {
  const nodes = [{ type: 'node', lat: 0, lon: -0.001, id: 1 }, { type: 'node', lat: 0, lon: 0.001, id: 2 }];
  const way = { type: 'way', nodes: [1, 2], tags: { tunnel: 'yes' } };
  const near = WorldApi.classifyOsmElements([...nodes, way], 0.0001, 0);
  const far = WorldApi.classifyOsmElements([...nodes, way], 0.004, 0);
  assert.equal(near.biome, 'cave');
  assert.ok(!far.osmTags.includes('tunnel'));
  const cave = table(near.biome, near.osmTags);
  assert.ok(row(cave, 41).percent > row(table('city'), 41).percent);
  assert.ok(row(cave, 27).weight > row(table('city'), 27).weight);
  assert.equal(row(cave, 138), undefined);
  assert.equal(row(table('freshwater', ['tunnel']), 74)?.weight, row(table('freshwater'), 74)?.weight);
  const mouth = { type: 'node', lat: 0, lon: 0, tags: { natural: 'cave_entrance' } };
  assert.equal(WorldApi.classifyOsmElements([mouth], 0, 0).biome, 'cave');
});

test('evolved starters remain scarce, even with stacking, and tables normalize', () => {
  for (const [biome, id] of [['forest', 2], ['volcanic', 5], ['freshwater', 8]]) {
    const rows = table(biome, [], { uncharted: true, tempC: 32 });
    const entry = row(rows, id);
    assert.ok(entry.percent > 0 && entry.percent <= 1.000001);
    assert.ok(entry.reasons.some(s => s.includes('Native evolved starter')));
    assert.ok(Math.abs(rows.reduce((sum, r) => sum + r.percent, 0) - 100) < 1e-8);
  }
});

test('median scaling, strong encounters and leader bands respect level bounds', () => {
  const party = [100, 19, 21, 1].map(level => ({ level }));
  assert.equal(Ecology.partyLevel(party), 20);
  assert.equal(Ecology.wildLevel(20, false, false, () => 0.5), 20);
  assert.equal(Ecology.wildLevel(20, true, false, () => 0.5), 21);
  assert.equal(Ecology.wildLevel(20, false, true, () => 0.5), 25);
  assert.equal(Ecology.wildLevel(20, false, true, () => 0), 29);
  assert.equal(Ecology.wildLevel(20, false, false, () => 0), 26);
  assert.equal(Ecology.wildLevel(1, false, false, () => 0.1), 1);
  assert.equal(Ecology.wildLevel(99, true, true, () => 0), 100);
  const special = Ecology.createSpecialEncounter(19, { partyLevel: 60 }, 'Test');
  assert.ok(special.level >= 58 && special.level <= 71);
});

test('only the partner gets 1 HP, and short rests do not revive others', () => {
  const party = ['bench', 'partner'].map(uid => ({ uid, hp: 0, speciesId: 1, level: 10, status: 'SLP' }));
  const s = { party, partnerUid: 'partner', started: true, lastHpRegenTs: 1000 };
  assert.equal(Combat.recoverPartner(s), true);
  assert.deepEqual(party.map(m => m.hp), [0, 1]);
  assert.equal(party[1].status, null);
  assert.equal(Combat.recoverPartner(s), false);
  Combat.applyPassiveHpRegen(s, 3601000);
  assert.equal(party[0].hp, 0);
  Combat.applyPassiveHpRegen(s, 36001000);
  assert.equal(party[0].hp, party[0].maxHp);
});

test('the 14-day window is stable up to the UTC boundary', () => {
  const first = Ecology.nestWindow(Date.now());
  assert.equal(first.end - first.start, 14 * 86400000);
  assert.equal(Ecology.nestWindow(first.end - 1).index, first.index);
  assert.equal(Ecology.nestWindow(first.end).index, first.index + 1);
  assert.equal(Ecology.getParkNestSpeciesId('Park'), Ecology.getParkNestSpeciesId('Park'));
  assert.equal(Ecology.getParkNestSpeciesId(''), null);
});

test('Blood Moon requires totality and a locally visible Moon', () => {
  const at = new Date('2029-06-26T03:22:06Z');
  const visible = WorldApi.getAstronomicalEvent(at, -31, -64, -10800);
  assert.equal(visible, 'Blood Moon');
  assert.notEqual(WorldApi.getAstronomicalEvent(at, 31, 116, 28800), visible);
  assert.notEqual(WorldApi.getAstronomicalEvent(at), visible);
  assert.equal(WorldApi.getAstronomicalEvent(new Date(+at + 3600000), -31, -64), 'Lunar Eclipse');
  assert.equal(WorldApi.getAstronomicalEvent(new Date('2027-08-02T12:00Z'), 0, 0, 0), 'Solar Eclipse');
  assert.equal(PokeEco.skyCalendar.filter(e => e.total).length, 8);
  const event = PokeEco.skyCalendar.find(e => e.label === 'Equinox (March)');
  assert.equal(WorldApi.getAstronomicalEvent(new Date(event.peak), 0, 0, 50400), event.label);
  const ghost = (astroEvent) => row(table('city', [], { time: 'night', moon: 'full', astroEvent }), 92);
  assert.equal(ghost(visible).weight, ghost(null).weight * 4);
});

test('new egg timers, walking bonus, legacy eggs and Chef keys', () => {
  const random = Math.random;
  try {
    for (const [roll, size, hours] of [[0.5, 'Small', 4], [0.2, 'Medium', 10], [0.01, 'Large', 24]]) {
      Math.random = () => roll;
      const egg = Ecology.createRandomEgg({});
      assert.equal(egg.eggSize, size);
      assert.equal(egg.totalHours, hours);
      assert.ok(Math.abs(egg.hatchAt - egg.createdAt - hours * 3600000) < 100);
      const old = { hatchAt: Date.now() + 3600000 };
      const deadline = old.hatchAt;
      DistanceService.recordDistanceWalked({ eggs: [egg, old] }, 100, 'live_gps');
      assert.equal(egg.bonusMinutesReduced, 5);
      assert.equal(old.hatchAt, deadline - 300000);
    }
  } finally { Math.random = random; }
  assert.equal(typeof Ecology.rollCharacteristic, 'function');
  assert.equal(Data.ITEMS.silver_berry.name, 'Bluk Berry');
  assert.equal(Data.ITEMS.golden_berry.name, 'Sitrus Berry');
});

test('Party Finds cannot roll fossils, including every Attack nature and pool slot', () => {
  const random = Math.random;
  try {
    for (const nature of ['Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Timid', 'Modest', 'Calm', 'Hardy']) {
      for (let i = 0; i < 20; i++) {
        let calls = 0;
        // Pick a slot, then force any rare find to pass its rarity check.
        Math.random = () => ++calls === 2 ? (i + 0.5) / 20 : 0.95;
        const [find] = Ecology.rollForagingPackage([{ speciesId: 1, nature }]).finds;
        assert.notEqual(Data.ITEMS[find.id]?.category, 'fossil');
      }
    }
  } finally { Math.random = random; }
});

test('Rock Smash converts all three former fossil slots to coins without raising stone odds', () => {
  const random = Math.random;
  try {
    for (const first of [0.12, 0.19, 0.29999]) {
      for (const second of [0.1, 0.5, 0.9]) {
        const rolls = [first, second];
        Math.random = () => rolls.shift() ?? 0.5;
        const result = Ecology.rollRockSmashOutcome({});
        assert.equal(result.type, 'coins');
        assert.ok(result.coins >= 20 && result.coins <= 60);
      }
    }
    const rolls = [0.30, 0.1, 0.5];
    Math.random = () => rolls.shift() ?? 0.5;
    assert.equal(Ecology.rollRockSmashOutcome({}).item.category, 'stone');
    assert.equal(Ecology.rollRockSmashOutcome({}).type, 'treasure');
  } finally { Math.random = random; }
});

test('unclaimed legacy fossils convert once on load, preserving the bag and other finds', () => {
  const storage = global.localStorage;
  const save = PokeEco.Storage.createDefaultSave();
  const ids = ['dome_fossil', 'helix_fossil', 'old_amber'];
  ids.forEach(id => { save.bag[id] = 2; });
  const finds = ids.concat('potion').map(id => ({ kind: 'item', id, qty: 1, finderName: 'Test' }));
  save.foragingPackages = [{ finds }];
  let raw = JSON.stringify(save);
  global.localStorage = { getItem: () => raw, setItem: (_, value) => { raw = value; } };
  try {
    const migrated = PokeEco.Storage.load();
    assert.deepEqual(migrated.foragingPackages[0].finds.map(f => f.id), ['poke_ball', 'poke_ball', 'poke_ball', 'potion']);
    ids.forEach(id => assert.equal(migrated.bag[id], 2));
    PokeEco.Storage.save(migrated);
    assert.deepEqual(PokeEco.Storage.load().foragingPackages, migrated.foragingPackages);
  } finally {
    if (storage === undefined) delete global.localStorage;
    else global.localStorage = storage;
  }
});

test('exact park name and global fortnight reproduce the same nest in any visit order', () => {
  const now = Date.now;
  const nest = name => Data.SPECIES_BY_ID[Ecology.getParkNestSpeciesId(name)].name;
  try {
    Date.now = () => Date.parse('2026-12-17T00:00:00Z');
    assert.equal(nest('Central Park'), 'Krabby');
    assert.equal(nest('Charles Park'), 'Squirtle');
    Date.now = () => Date.parse('2026-12-30T23:59:59Z');
    assert.equal(nest('Charles Park'), 'Squirtle');
    assert.equal(nest('Central Park'), 'Krabby');
    Date.now = () => Date.parse('2026-12-31T00:00:00Z');
    assert.equal(nest('Central Park'), 'Voltorb');
    assert.equal(nest('Charles Park'), 'Pikachu');
  } finally { Date.now = now; }
});
