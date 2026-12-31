// Run from the project root with node --test tests/field.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const moduleName of [
  'data/pokeapi_bundle', 'data/regions','data/gen1', 'data/combatData', 'data/skyCalendar',
  'engine/storage', 'engine/partnerMotion', 'engine/missions', 'engine/combat', 'engine/worldApi', 'engine/fieldRules', 'engine/ecology', 'engine/distanceService', 'data/kanto', 'engine/journey', 'engine/idleModes', 'engine/oak', 'engine/fieldJobs','engine/progression', 'engine/landscape', 'ui/inbox'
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

test('short rests leave fainted party members and their partner at zero HP', () => {
  const party = ['bench', 'partner'].map(uid => ({ uid, hp: 0, speciesId: 1, level: 10, status: 'SLP' }));
  const s = { party, partnerUid: 'partner', started: true, lastHpRegenTs: 1000 };
  Combat.applyPassiveHpRegen(s, 3601000);
  assert.deepEqual(party.map(m => m.hp), [0, 0]);
  Combat.applyPassiveHpRegen(s, 36001000);
  assert.equal(party[0].hp, party[0].maxHp);
});

test('a park changes density without a species boost or rotation', () => {
  const dry = table('park').map(r => [r.species.id, r.weight]);
  for (const parkName of ['Central Park', 'Charles Park', '']) {
    assert.deepEqual(table('park', [], { parkDensity: true, parkName }).map(r => [r.species.id, r.weight]), dry);
  }
});

test('park polygons use containment, with reserve, regional and national tags', () => {
  const nodes = [[0,0],[0,1],[1,1],[1,0]].map(([lat,lon],id) => ({ type: 'node', id:id+1, lat, lon }));
  const classify = (tags,lat) => WorldApi.classifyOsmElements(
    [...nodes, {type:'way', id:5, nodes:[1,2,3,4,1], tags}], lat, 0.5).parkDensity;
  for (const tags of [{leisure:'park'}, {leisure:'nature_reserve'}, {boundary:'national_park'},
      {boundary:'regional_park'}, {boundary:'protected_area', protect_class:'2'}]) {
    assert.equal(classify(tags, 0.5), true);
    assert.equal(classify(tags, -0.00001), false);
  }
  assert.equal(classify({leisure:'garden'}, 0.5), false);
  assert.equal(classify({boundary:'protected_area', protect_class:'22'}, 0.5), false);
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

test('Trail rewards leave existing eggs intact and never roll a new egg', () => {
  const state = PokeEco.Storage.createDefaultSave();
  const env = {lat: 1, lon: 1, biome: 'park', osmTags: [], time: 'day', weather: 'clear'};
  const egg = Ecology.createRandomEgg(env);
  state.eggs = [egg];
  const originalRandom = Math.random;
  try {
    Math.random = () => 0.2; // Previously qualified for the 30% bonus.
    const result = PokeEco.IdleModes.resolveSession(
      {modeId: 'trail_hike', simulatedMinOverride: 30}, env, env, state);
    assert.equal(state.eggs.length, 1);
    assert.equal(state.eggs[0].eggId, egg.eggId);
    assert.ok(result.itemsEarned.some(item => item.id === 'poke_ball'));
  } finally { Math.random = originalRandom; }
});

test('legacy egg timers, walking bonus and Chef keys', () => {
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

test('Party Finds only award small supplies and cash across all nature pools', () => {
  const random = Math.random;
  try {
    for (const nature of ['Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Relaxed', 'Impish', 'Lax',
      'Timid', 'Hasty', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Rash', 'Calm', 'Gentle',
      'Sassy', 'Careful', 'Hardy', 'Docile', 'Serious', 'Bashful', 'Quirky']) {
      for (let i = 0; i < 20; i++) {
        let calls = 0;
        // Pick a slot, then force any rare find to pass its rarity check.
        Math.random = () => ++calls === 2 ? (i + 0.5) / 20 : 0.95;
        const [find] = Ecology.rollForagingPackage([{ speciesId: 1, nature }]).finds;
        if (find.kind === 'coins') assert.ok(find.qty <= 40);
        else {
          assert.equal(find.kind, 'item');
          assert.equal(find.qty, 1);
          assert.ok(['poke_ball','potion','razz_berry','pinap_berry','fishing_lure'].includes(find.id));
          assert.ok(Data.ITEMS[find.id]);
        }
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

test('ground loot includes potions and small cash awards', () => {
  const originalRandom = Math.random;
  try {
    const roll = (tier, second) => {
      const rolls = [tier, second];
      Math.random = () => rolls.shift() ?? 0.5;
      return Ecology.rollGroundItemBall({started:true,battleKit:true});
    };
    assert.equal(roll(0.39).item.id, 'poke_ball');
    assert.equal(roll(0.40).item.id, 'potion');
    assert.equal(roll(0.599).item.id, 'potion');
    assert.equal(roll(0.60, 0).coins, 20);
    assert.equal(roll(0.799, 0.999).coins, 80);
    const counts = {};
    for (let n=0; n<4000; n++) {
      const id=roll((n+0.5)/4000,0)?.item?.id;
      counts[id]=(counts[id] || 0)+1;
    }
    assert.equal(counts.sun_stone,5);
    assert.equal(counts.linking_cord,10);
    assert.equal(roll(0.9425,0.4).item.id,'moon_stone');
    assert.equal(roll(0.9425,0.999).item.id,'kings_rock');
    assert.equal(roll(0.94375).item.id,'potion');
  } finally { Math.random = originalRandom; }
});

test('bracelet charges only elapsed time, caps long sessions and rolls over at local midnight', () => {
  const idle = PokeEco.IdleModes;
  const start = new Date(2026, 11, 19, 10).getTime();
  const daily = {};
  const session = { modeId: 'auto_catch', startedAt: start, braceletLimitMs: idle.braceletRemaining(daily) };
  idle.settleBracelet(session, daily, start + 1000);
  assert.equal(idle.braceletRemaining(daily), 7200000 - 1000);
  const second = { ...session, startedAt:start + 1000, braceletLimitMs:idle.braceletRemaining(daily) };
  idle.settleBracelet(second, daily, start + 30 * 60000);
  assert.equal(idle.braceletRemaining(daily), 90 * 60000);
  const last = { ...session, startedAt:start + 30 * 60000, braceletLimitMs:idle.braceletRemaining(daily) };
  idle.settleBracelet(last, daily, start + 5 * 3600000);
  assert.equal(idle.braceletRemaining(daily), 0);
  const fresh = {};
  const midnight = new Date(2026, 11, 20).getTime();
  idle.settleBracelet({ ...session, startedAt: midnight - 60000, claimedMs: 120000 }, fresh, midnight + 60000);
  assert.equal(fresh.braceletUsedMs, 60000);
  assert.equal(fresh.braceletClaimsMs, 60000);
  assert.equal(idle.braceletAttempts({claimedMs:1800000}) + idle.braceletAttempts({braceletPriorMs:1800000, claimedMs:5400000}), 18);
});

test('Radar can refresh the briefing without any daily mail or changes to rewards', () => {
  const oak=PokeEco.Oak;
  assert.equal(oak.ensureBriefing,undefined);
  const env={weather:'rain',tempC:14,parkDensity:true};
  assert.match(oak.briefing(env,true),/Water/);
  assert.match(oak.briefing({...env,weather:'clear'},true),/Fire/);
  for (const sp of Data.SPECIES_LIST) assert.ok(oak.where(sp, []).join(' ').includes(sp.name));
  assert.match(oak.where(Data.SPECIES_BY_ID[129], [{species:{id:129},percent:1}])[0], /good spot/);
});

test('Revive targets a fainted teammate once and potions heal conscious teammates', () => {
  const mon = {hp:0, maxHp:51, status:'SLP'};
  const bag = {revive:2, potion:2};
  assert.ok(!Combat.useMedicine(mon, Data.ITEMS.potion, bag));
  assert.ok(Combat.useMedicine(mon, Data.ITEMS.revive, bag));
  assert.equal(mon.hp,25);
  assert.equal(mon.status,null);
  assert.ok(!Combat.useMedicine(mon, Data.ITEMS.revive, bag));
  assert.ok(Combat.useMedicine(mon, Data.ITEMS.potion, bag));
  assert.equal(mon.hp,45);
  assert.deepEqual(bag, {revive:1,potion:1});
});

const { Progression } = PokeEco;
function dexSave(n) {
  const save = PokeEco.Storage.createDefaultSave();
  save.started = true;
  save.pokedollars = 100000;
  for (let id = 1; id <= n; id++) save.pokedex[id] = { seen: true, caught: true, count: 9 };
  save.pokedex[n + 1] = { seen: true, caught: false };
  return save;
}

test('Mart milestones use registered species, regardless of duplicates, seen entries or transfers', () => {
  for (const [id, threshold] of Object.entries(Progression.stock)) {
    if (typeof threshold !== 'number') continue;
    const save = dexSave(threshold);
    assert.equal(Progression.caught(save), threshold);
    assert.ok(Progression.purchase(save, id, 1), id);
    if (threshold) assert.equal(Progression.purchase(dexSave(threshold - 1), id, 1), null, id);
  }
  const full = dexSave(151);
  for (const id of [...Data.POKE_BALL_IDS.slice(3), ...Object.keys(Progression.rods),
    'linking_cord', 'fire_stone', 'dome_fossil', 'lucky_egg', ...Data.TREASURES.map(t => t.id)]) {
    assert.equal(Progression.purchase(full, id, 1), null, id);
  }
  assert.equal(full.pokedollars, 100000);
});

test('Premier Balls are one per ten regular balls per order, with no invalid charges', () => {
  const save = dexSave(70);
  for (const qty of [0, 1.5, -1, NaN, 100]) assert.equal(Progression.purchase(save, 'poke_ball', qty), null);
  assert.equal(Progression.purchase(save, 'poke_ball', 9).bonus, 0);
  assert.equal(Progression.purchase(save, 'poke_ball', 21).bonus, 2);
  assert.equal(Progression.purchase(save, 'great_ball', 10).bonus, 0);
  assert.equal(save.bag.premier_ball, 2);
  assert.equal(save.pokedollars, 88000);
  assert.equal(Progression.purchase(save, 'ultra_ball', 99), null);
  assert.equal(save.pokedollars, 88000);
});

test('Fisherman requires a battle contact, distinct Water species and total entries for each rod', () => {
  const save = dexSave(0);
  const register = id => PokeEco.Storage.recordDex(save, id, { caught: true });
  const npc = { kind: 'fisherman', name: 'Sam' };
  register(1);
  assert.equal(Progression.mission(save, 'fisherman'), null);
  assert.equal(Progression.claimRod(save, 'old_rod'), false);
  assert.equal(Progression.meet(save, npc, false), false);
  assert.ok(Progression.meet(save, npc, true));
  assert.equal(Progression.meet(save, npc), false);
  assert.equal(Progression.claimRod(save, 'old_rod'), false);
  register(7);
  assert.equal(Progression.claimRod(save, 'good_rod'), false);
  const lures = save.bag.fishing_lure;
  assert.ok(Progression.claimRod(save, 'old_rod'));
  assert.equal(save.bag.fishing_lure, lures + 5);
  assert.equal(Progression.claimRod(save, 'old_rod'), false);
  register(7); register(8); register(9);
  assert.equal(Progression.mission(save, 'fisherman').count, 3);
  assert.equal(Progression.claimRod(save, 'good_rod'), false);
  const waters=Data.SPECIES_LIST.filter(sp=>sp.types.includes('Water')).map(sp=>sp.id);
  const land=Data.SPECIES_LIST.filter(sp=>!sp.types.includes('Water')).map(sp=>sp.id);
  const practice=(count,great)=>{for(let n=0;n<count;n++)Progression.rodPractice(save,true,n<great?1:0);};
  waters.slice(0,19).forEach(register);
  land.slice(0,29).forEach(register);
  practice(24,14);
  assert.equal(Progression.claimRod(save,'good_rod'),false);
  register(waters[19]);register(land[29]);
  assert.equal(Progression.claimRod(save,'good_rod'),false);
  practice(1,1);
  assert.ok(Progression.claimRod(save,'good_rod'));
  assert.equal(save.bag.fishing_lure,lures+10+8); // Two hook milestones before Good Rod
  land.slice(30,65).forEach(register);
  waters.slice(20,34).forEach(register);
  practice(49,29);
  assert.equal(Progression.claimRod(save,'super_rod'),false);
  register(waters[34]);
  assert.equal(Progression.claimRod(save,'super_rod'),false);
  practice(1,1);
  assert.ok(Progression.claimRod(save,'super_rod'));
  assert.equal(Progression.nextRod(save), undefined);
  assert.equal(save.bag.fishing_lure, lures + 15 + 28); // Five per rod and four per ten hooks within each survey
  assert.equal(save.pokedollars, 100000);
});

function readInvites(s){
  Progression.deliverContacts(s,Infinity);
  for(const m of s.pokenavInbox)if(m.starts)PokeEco.Mail.markRead(s,m);
}
test('Bug requests start after meeting the trainer, persist and pay once', t => {
  t.mock.method(Math,'random',()=>0);
  const s=dexSave(12);
  assert.equal(Progression.claimSurvey(s),false);
  Progression.meet(s,{kind:'bug_catcher',name:'Ali'});
  const j=Progression.mission(s,'bug_catcher');
  assert.equal(j.key,'species');
  assert.deepEqual(Progression.mission(JSON.parse(JSON.stringify(s)),'bug_catcher'),j);
  PokeEco.Storage.recordDex(s,j.species,{caught:true});
  assert.equal(Progression.claimSurvey(s,j.id),false);
  PokeEco.Storage.recordDex(s,j.species,{caught:true,wild:true});
  assert.equal(s.fieldJobs.bug_catcher.count,0);
  readInvites(s);
  PokeEco.Storage.recordDex(s,j.species,{caught:true,wild:true});
  const balls=s.bag.poke_ball||0;
  assert.equal(Progression.claimSurvey(s,j.id),true);
  assert.equal(Progression.claimSurvey(s,j.id),false);
  assert.equal(s.bag.poke_ball,balls+j.items.poke_ball);
  assert.equal(s.fieldJobs.bug_catcher,null);
  assert.equal(PokeEco.FieldJobs.start(s,'bug_catcher'),false);
  s.jobWait.bug_catcher.due=Date.now()-1;
  assert.ok(PokeEco.FieldJobs.start(s,'bug_catcher'));
  assert.notEqual(Progression.mission(s,'bug_catcher').key,j.key);
});

test('Oak pays once per unlock across repeat catches, catch-up, inbox cleanup and reload', () => {
  const save = dexSave(19);
  const register = (id, caught) => PokeEco.Storage.recordDex(save, id, { caught });
  register(20, false);
  assert.ok(!save.bag.antidote);
  register(20, true); register(20, true);
  assert.equal(save.bag.antidote, 1);
  assert.equal(save.pokenavInbox.filter(m => m.id === 'gift_antidote').length, 1);
  const old = dexSave(200);
  const lures = old.bag.fishing_lure;
  assert.ok(Progression.sync(old));
  assert.equal(old.bag.fishing_lure, lures);
  assert.equal(old.pokenavInbox.length,1);
  assert.equal(old.pokenavInbox[0].attachments.length, Object.values(Progression.stock).filter(n => n > 0).length);
  old.bag.max_potion = 0;
  old.pokenavInbox = [];
  assert.equal(Progression.sync(old), false);
  assert.equal(old.bag.max_potion, 0);
  const loaded = JSON.parse(JSON.stringify(old));
  assert.equal(Progression.sync(loaded), false);
  assert.equal(loaded.pokenavInbox.length, 0);
  loaded.bag.old_rod = 1;
  assert.equal(Progression.purchase(loaded, 'fishing_lure_pack', 2).cost, 1000);
  assert.equal(loaded.bag.fishing_lure, lures + 10);
  assert.ok(!loaded.bag.fishing_lure_pack);
});

test('specialized cures require the right status and Max Potion never revives', () => {
  for (const [id, status] of Object.entries({ antidote: 'PSN', awakening: 'SLP', paralyze_heal: 'PAR' })) {
    const mon = { hp: 10, maxHp: 40, status: 'BRN' }, bag = { [id]: 1 };
    assert.equal(Combat.useMedicine(mon, Data.ITEMS[id], bag), false);
    mon.status = status;
    assert.ok(Combat.useMedicine(mon, Data.ITEMS[id], bag));
    assert.equal(mon.status, null);
    assert.equal(bag[id], 0);
  }
  const mon = {hp:0,maxHp:230,status:'PAR'}, bag = {max_potion:1};
  assert.equal(Combat.useMedicine(mon, Data.ITEMS.max_potion, bag), false);
  mon.hp = 1;
  assert.ok(Combat.useMedicine(mon, Data.ITEMS.max_potion, bag));
  assert.equal(mon.hp, 230);
  assert.equal(mon.status, 'PAR');
});

test('new biome finds are sell-only and no treasure sells for over 900', () => {
  const save = dexSave(151);
  assert.equal(Data.TREASURES.filter(t=>!t.hiddenFind).length, 12);
  assert.equal(Data.TREASURES_BY_ID.ancient_scale.hiddenFind,true);
  for (const item of Data.TREASURES) {
    assert.ok(item.sell > 0 && item.sell <= 900);
    assert.ok(item.biomes.length);
    assert.equal(Progression.canBuy(save, item.id), false);
  }
});

test('Oak groups each species into at most three short messages', () => {
  for (const sp of Data.SPECIES_LIST) {
    const pages = PokeEco.Oak.where(sp, []);
    assert.ok(pages.length >= 1 && pages.length <= 3, sp.name);
    for (const line of pages) assert.doesNotMatch(line, /encounter pool|undefined|NaN/i);
  }
});
test('the first completed wild or trainer battle unlocks both medicines on wins and losses', () => {
  for (const mode of ['trainer','wild']) for (const result of ['win','loss']) {
    const save = dexSave(90);
    Progression.sync(save);
    for (const id of ['revive','potion']) {
      assert.equal(save.bag[id], 0);
      assert.equal(Progression.purchase(save, id, 1), null);
    }
    assert.equal(Progression.finishBattle(save, mode, 'forfeit'), false);
    assert.ok(Progression.finishBattle(save, mode, result));
    const restored = JSON.parse(JSON.stringify(save));
    assert.equal(Progression.finishBattle(restored, mode, 'win'), false);
    for (const id of ['revive','potion']) {
      assert.equal(restored.bag[id], id==='potion'?5:4);
      assert.ok(Progression.purchase(restored, id, 1));
    }
    assert.equal(restored.pokenavInbox.filter(m => m.id === 'oak_battle_kit').length, 1);
  }
});

test('Oak searches names and dex numbers and gives species-specific field advice', () => {
  const { Oak } = PokeEco;
  assert.equal(Oak.search('abRa')[0].id, 63);
  assert.equal(Oak.search('#063')[0].id, 63);
  assert.equal(Oak.search('131')[0].name, 'Lapras');
  assert.equal(Oak.search('mr mime')[0].id, 122);
  const answer = id => Oak.where(Data.SPECIES_BY_ID[id], []).join(' ');
  for (const hint of [/Friday/, /rain/, /snow/, /piers/, /coastal waters/]) assert.match(answer(131), hint);
  for (const hint of [/stand still/i, /libraries/, /windy/]) assert.match(answer(63), hint);
  assert.match(answer(143), /bridge/);
  assert.match(answer(92), /Blood Moon/);
  assert.match(answer(35), /full moon/i);
  assert.match(answer(132), /disguise|transformation/);
  assert.doesNotMatch(answer(150), /try|windy/i);
});

test('rare species, local rarities, shiny and extreme-size Pokémon cannot carry a ball', () => {
  const normal = { species: Data.SPECIES_BY_ID[19], spawnPercent: 6 };
  assert.ok(Ecology.canCarryBall(normal));
  for (const species of Data.SPECIES_LIST.filter(sp => ['rare','ultra_rare'].includes(sp.rarityTier))) {
    assert.equal(Ecology.canCarryBall({ ...normal, species }), false, species.name);
  }
  for (const patch of [{shiny:true}, {size:{isUltraRare:true}}, {spawnPercent:0.4}]) {
    assert.equal(Ecology.canCarryBall({ ...normal, ...patch }), false);
  }
});

test('latitude boosts and suppresses warm and cold species symmetrically and keeps habitat gates', () => {
  const weight = (id, biome, lat) => row(table(biome, [], { lat,sourceMode:'Manual Override' }), id)?.weight;
  for (const [id, biome, hot] of [[37, 'park', true], [124, 'glacier', false]]) {
    const equator = weight(id, biome, 0);
    const pole = weight(id, biome, 90);
    assert.ok(hot ? equator > pole : equator < pole);
    assert.equal(pole, weight(id, biome, -90));
    const base = weight(id, biome, null);
    for (const lat of [0, 22.5, 45, 67.5, 90]) {
      const blend=Math.min(1,Math.max(0,(lat-20)/35));
      const expected = hot ? 1.25 - blend/2 : 0.75 + blend/2;
      assert.ok(Math.abs(weight(id, biome, lat) / base - expected) < 1e-6);
      assert.equal(weight(id, biome, lat), weight(id, biome, -lat));
    }
    assert.match(PokeEco.Oak.where(Data.SPECIES_BY_ID[id], []).join(' '), hot ? /equator/ : /pole/);
  }
  assert.equal(row(table('city', [], { lat: 90 }), 131), undefined);
});

test('Oak knows all four regional homes and distinguishes Legendary and Mythical species', () => {
  const answer = id => PokeEco.Oak.where(Data.SPECIES_BY_ID[id], [])[0];
  for (const id of [83,115,122,128]) {
    assert.ok(answer(id).includes(Ecology.checkRegionalHome(id, 0, 0).region));
    assert.match(answer(id), /elsewhere/);
  }
  for (const id of [144,145,146,150]) assert.match(answer(id), /Legendary/);
  assert.match(answer(151), /Mythical/);
  assert.doesNotMatch(answer(151), /birthday|anniversary/i);
  for (const birthdayActive of [true, false]) for (const anniversaryActive of [true, false])
    assert.equal(row(table('park', [], { birthdayActive, anniversaryActive }), 151), undefined);
});

test('returning from a wild battle to catch gives just one first battle kit', () => {
  const save = dexSave(1);
  assert.equal(Progression.finishBattle(save, 'trainer', 'caught'), false);
  assert.ok(Progression.finishBattle(save, 'wild', 'caught'));
  assert.equal(Progression.finishBattle(save, 'wild', 'caught'), false);
  assert.equal(Progression.finishBattle(save, 'trainer', 'win'), false);
  assert.equal(save.bag.potion, 5);
  assert.equal(save.bag.revive, 4);
});

test('Oak sends habitat first and keeps all follow-ups with one saved question', () => {
  const sp = PokeEco.Data.SPECIES_BY_ID[16];
  const replies = PokeEco.Oak.where(sp, [{species:sp, percent:1}]);
  assert.match(replies[0], /Pidgey.*parks/);
  assert.match(replies[1], /lookouts/);
  const save = { pokenavInbox:[] };
  PokeEco.Mail.recordExchange(save, 'oak', 'Professor Oak', 'Where?', replies);
  const mail = JSON.parse(JSON.stringify(save)).pokenavInbox;
  assert.equal(mail.length, 1);
  assert.deepEqual([...mail[0].leadReplies, mail[0].body], replies);
});

test('individual mail survives reordering, chat trimming and reload with unclaimed gifts', () => {
  const { Mail } = PokeEco;
  const gift = { sender:'Professor Oak', reward:{ potion:1 }, read:false };
  const other = { contact:'fisherman', read:false };
  const selected = { sender:'Professor Oak', read:false };
  const save = { pokenavInbox:[selected, gift] };
  save.pokenavInbox.unshift(other);
  assert.ok(Mail.markRead(save, selected));
  assert.equal(Mail.markRead(save, selected), false);
  assert.equal(Mail.markRead(save, { ...gift }), false);
  for (let i=0; i<20; i++) Mail.recordExchange(save, 'oak', 'Professor Oak', 'Question', String(i));
  const mail = JSON.parse(JSON.stringify(save)).pokenavInbox;
  assert.equal(mail.length, 18);
  assert.deepEqual(mail.filter(m => !m.read).map(Mail.contactOf), ['fisherman','oak']);
  assert.equal(mail.at(-1).reward.potion, 1);
  assert.equal(Mail.contactOf({ sender:'Traveling Caretaker' }), 'caretaker');
  assert.equal(Mail.contactOf({ id:'birthday_partner_2026' }), 'partner');
  assert.equal(Mail.contactOf({ sender:'Former NPC' }), 'archive');
});

test('first rod opens both Mart lure formats and old rod owners keep access', () => {
  for (const n of [1,12,151]) {
    const save = dexSave(n);
    Progression.sync(save);
    assert.equal(save.bag.fishing_lure, 0);
    for (const id of ['fishing_lure','fishing_lure_pack']) assert.equal(Progression.purchase(save, id, 1), null);
    save.bag.good_rod = 1;
    for (const id of ['fishing_lure','fishing_lure_pack']) assert.ok(Progression.purchase(save, id, 1));
  }
  const save = dexSave(0);
  PokeEco.Storage.recordDex(save, 7, {caught:true});
  Progression.meet(save, {kind:'fisherman',name:'Lee'},true);
  assert.ok(Progression.claimRod(save,'old_rod'));
  assert.ok(Progression.canBuy(save,'fishing_lure_pack'));
  assert.equal(save.pokenavInbox.filter(m => m.id === 'oak_rod_stock').length, 1);
});

test('insufficient funds send one Oak tip per day even on repeated quantity edits', () => {
  const save = dexSave(1);
  assert.ok(Progression.moneyTip(save));
  assert.ok(!Progression.moneyTip(save));
  const tip = save.pokenavInbox[0];
  tip.read = true;
  assert.ok(!Progression.moneyTip(save));
  assert.match(tip.body, /Transfer.*win trainer battles.*sell treasures/);
});

test('level reports identify newly unlocked moves, once per level and Pokémon', () => {
  const save = dexSave(1);
  const mon = {uid:'one',speciesId:19,level:20,nickname:'Benny'};
  assert.ok(Progression.reportLevel(save, mon, 19));
  assert.ok(!Progression.reportLevel(save, mon, 19));
  assert.ok(!Progression.reportLevel(save, mon, 20));
  assert.match(save.notificationHistory[0].msg, /Benny.*20.*Hyper Fang/);
  assert.ok(Progression.reportLevel(save, {...mon,uid:'two'},19));
  const trainee = {uid:'gym',speciesId:19,level:19,xp:Ecology.xpForNextLevel(19)-1};
  save.party = [trainee];
  PokeEco.IdleModes.resolveSession({modeId:'gym_workout', claimedMs:900000},null,{},save);
  assert.equal(trainee.level,20);
  assert.match(save.notificationHistory[0].msg, /Rattata.*Hyper Fang/);
});

test('current capture modifiers still use sleep ×2 and paralysis, burn and poison ×1.5', () => {
  for (const [status, mult] of Object.entries({SLP:2, PAR:1.5, BRN:1.5, PSN:1.5, FRZ:2})) {
    assert.equal(Combat.computeWildCatchBonus({combatState:{status}}).mult, mult);
  }
});

test('completed mission replies survive normal chat history trimming', () => {
  const save = dexSave(1);
  const talk = (text, extra) => PokeEco.Mail.recordExchange(save, 'fisherman', 'Fisherman Lee', 'Question', text, extra);
  talk('Take the Old Rod.', { completed:'old_rod' });
  for (let i=0; i<20; i++) talk(String(i));
  assert.equal(save.pokenavInbox.length, 16);
  assert.equal(save.pokenavInbox.at(-1).completed, 'old_rod');
});

test('a thread clears only that contact, including older reports sent by Oak', () => {
  const s = {pokenavInbox:[{sender:'Professor Oak'}, {contact:'oak'}, {sender:'Professor Oak',levelReport:true}, {contact:'chef'}]};
  assert.ok(PokeEco.Mail.readThread(s,'oak'));
  assert.deepEqual(s.pokenavInbox.map(m=>!!m.read),[true,true,false,false]);
  assert.equal(PokeEco.Mail.contactOf(s.pokenavInbox[2]),'reports');
  assert.ok(PokeEco.Mail.readThread(s,'reports'));
  assert.ok(!s.pokenavInbox[3].read);
});

test('friendship is qualitative, ancient lessons have prerequisites and Oak recognizes catches', () => {
  const s = {};
  const tips = [5,70,150,210,255].map(friendship=>PokeEco.Oak.friendship({speciesId:1,friendship}).join(' '));
  assert.equal(new Set(tips).size,5);
  for (const tip of tips) assert.doesNotMatch(tip,/\d/);
  for(let i=0;i<9;i++) assert.ok(PokeEco.Mail.fossilLesson(s).every(Boolean));
  assert.equal(s.fossilLessons[0],138);
  assert.equal(new Set(s.fossilLessons).size,9);
  for(const id of [138,345,347]) assert.ok(s.fossilLessons.indexOf(id)<s.fossilLessons.indexOf(id+1));
  assert.ok(s.fossilLessons.indexOf(140)<s.fossilLessons.indexOf(141));
  assert.match(PokeEco.Oak.where(Data.SPECIES_BY_ID[19],[],true)[0],/A Rattata!.*registered/);
});

test('Oak suggests ordinary duplicates and preserves one stable winner in top ties', () => {
  const box = Array.from({length:15},(_,i)=>({uid:String(i),speciesId:19,level:i+1}));
  box[0].favorite=true; box[1].shiny=true; box[2].heldItem='everstone'; box[3].nickname='Scout';
  box[4].sizeCode='TINY ★'; box[5].isStarter=true; box[6].ivs={hp:31};box[7].level=15;
  const s = {box,party:[],partnerUid:'8'};
  const ids = f=>PokeEco.Storage.boxView(s,f).suggestions.map(m=>m.uid);
  const picks=ids({});
  assert.equal(picks.length,7);
  assert.equal(picks.includes('7')+picks.includes('14'),1);
  assert.deepEqual(picks.filter(x=>!['7','14'].includes(x)),['6','9','10','11','12','13']);
  assert.deepEqual(ids({}),picks);
  assert.deepEqual(ids({query:'#019',max:11,order:'level',type:'Normal',flags:['duplicate']}),['10','9','6']);
  assert.deepEqual(ids({type:'Water'}),[]);
  assert.deepEqual(ids({generation:'2'}),[]);
  assert.deepEqual(ids({generation:'1'}),ids({}));
  assert.equal(s.box.length,15);
});

test('starter, first Water catch and repeated registration paths stay independent', () => {
  const s=PokeEco.Storage.createDefaultSave();
  s.started=true;
  const give=(id,opts)=>PokeEco.Storage.recordDex(s,id,{caught:true,...opts});
  give(7,{starter:true});
  assert.ok(!s.firstWaterCatch);
  PokeEco.Progression.meet(s,{kind:'fisherman',name:'Lee'},true);
  assert.ok(!PokeEco.Progression.claimRod(s,'old_rod'));
  give(7,{wild:true});
  assert.equal(s.firstWaterCatch,7);
  assert.ok(PokeEco.Progression.claimRod(s,'old_rod'));
  give(8,{});give(19,{wild:true});
  assert.deepEqual(s.pendingDiscoveries,[7,8,19]);
  for(const id of ['antidote','awakening','paralyze_heal']) {
    assert.equal(Progression.canBuy(s,id),false);
    assert.equal(Progression.canBuy(dexSave(19),id),false);
    assert.equal(Progression.canBuy(dexSave(20),id),true);
  }
});

test('sleep study advances in order with one reward per save', () => {
  const s=PokeEco.Storage.createDefaultSave(), m=PokeEco.Missions;
  const inst=m.startMission(s,m.sleepStudy);
  const record=(id,night=true,asleep=true)=>m.recordWildCatch(s,{wildBehavior:asleep?'sleeping':'idle'},Data.SPECIES_BY_ID[id],{time:night?'night':'day'});
  record(19);record(39);
  assert.deepEqual(inst.progress,{research:1,night:0,sleep:0});
  assert.ok(!m.advanceStage(s,m.sleepStudy,0));
  record(16);record(21);record(19);
  assert.equal(inst.progress.night,0);
  assert.equal(m.advanceStage(s,m.sleepStudy,1),false);
  assert.ok(m.advanceStage(s,m.sleepStudy,0));
  assert.equal(m.advanceStage(s,m.sleepStudy,0),false);
  for(let i=0;i<6;i++)record(19);
  assert.ok(m.advanceStage(s,m.sleepStudy,1));
  assert.ok(!m.claimMissionReward(s,m.sleepStudy));
  record(19,false,false); for(let i=0;i<4;i++)record(19);
  assert.ok(!m.claimMissionReward(s,m.sleepStudy));
  m.recordWildCatch(s,{combatState:{status:'SLP'}},Data.SPECIES_BY_ID[16],{time:'day'});
  assert.equal(s.pokenavInbox.filter(x=>x.missionId===m.sleepStudy).length,3);
  assert.ok(!JSON.stringify(s.pokenavInbox).includes('Flute'));
  assert.ok(m.claimMissionReward(s,m.sleepStudy));
  assert.equal(s.bag.poke_flute,1);
  assert.equal(m.startMission(s,m.sleepStudy),null);
  assert.equal(m.claimMissionReward(s,m.sleepStudy),null);
});

test('shoreline checks the catch position against bank segments, even after cache reuse', () => {
  const {banks} = WorldApi.classifyOsmElements([
    {type:'node',id:1,lat:0,lon:-.01}, {type:'node',id:2,lat:0,lon:.01},
    {type:'way',id:3,nodes:[1,2],tags:{natural:'coastline'}}
  ],0,0);
  assert.equal(banks.length,1);
  const find = (m,more={}) => Ecology.computeEcologicalFieldStamps(null,{lat:m/111320,lon:0,banks,nearWater:true,time:'night',moon:'waxing_crescent',weather:'cloudy',biome:'city',...more});
  assert.ok(find(99).includes('Shoreline Encounter'));
  assert.ok(!find(101).includes('Shoreline Encounter'));
  assert.ok(!find(1,{banks:[]}).includes('Shoreline Encounter'));
  for(const label of ['Night','Waxing Crescent Moon Encounter','Overcast Encounter','City Habitat']) {
    if(label==='Night') assert.ok(find(1).some(l=>['Night','Midnight'].includes(l)));
    else assert.ok(find(1).includes(label));
  }
});

test('field pairs, evolved wild floors and weather windows', () => {
  assert.equal(Ecology.companion(79,[],()=>.1),90);
  assert.equal(Ecology.companion(79,[],()=>.9),null);
  assert.equal(Ecology.companion(46,[],()=>0),null);
  assert.equal(Ecology.evolutionFloor(149),55);
  assert.equal(Ecology.evolutionFloor(65),30);
  assert.ok(Ecology.createSpecialEncounter(6,{partyLevel:1}).level>=36);
  const dawn = table('park',[],{time:'dawn'});
  assert.ok(row(dawn,16).reasons.some(s=>s.includes('Dawn chorus')));
  const damp = elapsed=>table('forest',[],{lastRainAt:Date.now()-elapsed}).some(r=>r.reasons.some(s=>s.includes('After rain')));
  assert.ok(damp(3600000));
  assert.ok(!damp(7300000));
});

test('paralysis rolls one small-ring hold and Ice Beam freezes non-Ice targets', () => {
  assert.equal(Combat.ringPause('SLP'),null);
  assert.equal(Combat.ringPause('PAR',()=>.9),null);
  assert.deepEqual(Combat.ringPause('PAR',()=>.5),{scale:.35,duration:1500});
  const unit=id=>Combat.createBattleUnit(Combat.createWildBattleMon({speciesId:id,level:40}),false);
  const user=unit(131),target=unit(143),immune=unit(87);
  const rand=Math.random;
  try {
    Math.random=()=>.07;
    Combat.executeSingleAction(user,target,{id:'ice_beam',pp:5});
    assert.equal(target.mon.status,'FRZ');
    Combat.executeSingleAction(user,immune,{id:'ice_beam',pp:5});
    assert.ok(!immune.mon.status);
    Math.random=()=>.6;
    assert.match(Combat.executeSingleAction(target,user,{id:'tackle',pp:1})[0],/frozen/);
  } finally {Math.random=rand;}
});

test('All opens with Field Gear first and Full Heal needs 115 entries',()=>{
  assert.deepEqual(Object.keys(PokeEco.Progression.pockets).slice(0,2),['all','field']);
  for (const n of [10,40,85,114,115]) assert.equal(PokeEco.Progression.canBuy(dexSave(n),'full_heal'), n>=115);
});
test('season peaks switch hemispheres and blend continuously across calendar boundaries',()=>{
  const blend=(lat,day)=>Ecology.seasonBlend({lat,utcOffsetSec:0},new Date(day));
  assert.equal(blend(42,'2026-01-17')[0][0],'Winter');
  assert.deepEqual(blend(42,'2026-01-17'),blend(-42,'2026-07-17'));
  const a=blend(42,'2026-03-01'),b=blend(42,'2026-02-28');
  assert.ok(a[0][1]>0 && a[0][1]<1 && Math.abs(a[0][1]-b[0][1])<0.02);
  assert.equal(a[0][1]+a[1][1],1);
});
test('closest lake bank works right beside the player and respects the shoreline limit',()=>{
  const edge=WorldApi.nearestBank(0,0,[[1,2,3,4],[0.00003,-1,0.00003,1]]);
  assert.ok(edge.distance>3 && edge.distance<4);
  assert.equal(edge.lon,0);
  assert.equal(WorldApi.nearestBank(0,0,[[0.001,-1,0.001,1]]),null);
});
test('Oak field facts rotate through all topics before repeating',()=>{
  const s={};
  const topics=Object.keys(PokeEco.Oak.phenomena);
  const seen=topics.map(()=>PokeEco.Oak.phenomenon(s).join(' '));
  assert.equal(new Set(seen).size,topics.length);
  assert.notEqual(PokeEco.Oak.phenomenon(s).join(' '),seen.at(-1));
});
test('older sleep surveys retain the active objective and catches',()=>{
  const old={id:PokeEco.Missions.sleepStudy, progress:{research:1,night:2,sleep:0}};
  assert.equal(PokeEco.Missions.stageOf(old).index,1);
  assert.equal(old.progress.night,2);
});

test('content registry links species, moves, evolution targets and Mart entries',()=>{
  const {CombatData,Oak,Progression}=PokeEco;
  assert.equal(new Set(Data.SPECIES_LIST.map(sp=>sp.id)).size,Data.SPECIES_LIST.length);
  for (const sp of Data.SPECIES_LIST) {
    assert.equal(Data.SPECIES_BY_ID[sp.id],sp);
    assert.ok(Oak.search('#'+sp.id).includes(sp),sp.name);
    for (const evo of [sp.evo].flat().filter(Boolean)) assert.ok(Data.SPECIES_BY_ID[evo.to],sp.name);
    for (const level of [1,20,50,100]) {
      const moves=CombatData.getLevelUpMoves(sp,level);
      assert.ok(moves.length>0 && moves.length<=4,sp.name);
      for (const move of moves) assert.ok(CombatData.MOVES[move.id],move.id);
    }
  }
  for (const [id,item] of Object.entries(Data.ITEMS)) assert.equal(item.id,id);
  for (const [id,gate] of Object.entries(Progression.stock)) {
    assert.ok(Data.ITEMS[id]?.price>0,id);
    assert.ok(['rod','battle'].includes(gate) || Number.isInteger(gate) && gate>=0,id);
  }
  for (const id of Object.keys(Progression.rods)) {
    assert.ok(Data.ITEMS[id] && Progression.waterGoals[id]>0,id);
    assert.equal(Progression.stock[id],undefined,id);
  }
});

test('moves never auto-replace a full set, preserve benched PP, and survive reload and evolution',()=>{
  let mon={uid:'friend',speciesId:19,level:19};
  Combat.ensureCombatState(mon);
  const old=mon.moves.map(m=>m.id);
  mon.moves[0].pp=0;
  mon.level=20;
  const s=dexSave(1);
  PokeEco.Progression.reportLevel(s,mon,19);
  assert.equal(s.notificationHistory[0].monUid,'friend');
  assert.deepEqual(mon.moves.map(m=>m.id),old);
  assert.ok(Combat.swapMove(mon,'hyper_fang',0));
  assert.equal(Combat.swapMove(mon,'solar_beam',0),false);
  mon=JSON.parse(JSON.stringify(mon));
  mon.speciesId=20;
  Combat.ensureCombatState(mon);
  assert.ok(Combat.swapMove(mon,old[0],2));
  assert.equal(mon.moves[2].pp,0);
  assert.ok(Combat.swapMove(mon,old[0],3));
  assert.equal(new Set(mon.moves.map(m=>m.id)).size,4);
  Combat.healPokemonFull(mon);
  assert.equal(mon.moves[3].pp,mon.moves[3].maxPp);
});
test('legacy IV fields are inert and Honey Lure unlocks at 100',()=>{
  const mon={speciesId:25,level:80};
  assert.deepEqual(Combat.calcStats(mon),Combat.calcStats({...mon,ivs:{hp:31,atk:1,def:31}}));
  const p=PokeEco.Progression;
  for(const n of [15,30,39,40,60,69,70,99,100]) assert.equal(p.canBuy(dexSave(n),'honey_lure'),n>=100);
  const s=dexSave(100);
  p.sync(s);
  p.sync(s);
  assert.equal(s.pokenavInbox.filter(m=>m.attachments?.some(a=>a.item==='honey_lure')).length,1);
  const previous=dexSave(39);
  previous.bag.honey_lure=2;
  p.sync(previous);
  assert.equal(previous.bag.honey_lure,2);
  assert.equal(p.purchase(previous,'honey_lure',1),null);
});
test('caretaker training scales at check-in without walking and preserves old bookings',()=>{
  for (const [level, xp] of [[3,518],[20,1130],[50,4325],[100,0]]) {
    const state=PokeEco.Storage.createDefaultSave();
    const stay=state.caretakerStay={mon:{level,xp:0},trainingXp:Ecology.caretakerXp(level),returnAt:Date.now()+3600000};
    if (level===20) DistanceService.recordDistanceWalked(state,8000,'gps');
    assert.equal(stay.walkedMeters,undefined);
    assert.equal(Ecology.applyCaretakerTraining(stay),xp);
    assert.deepEqual(stay.mon,level===3 ? {level:6,xp:140} : {level,xp});
  }
  assert.equal(Ecology.applyCaretakerTraining({mon:{level:20},walkedMeters:1600}),2000);
  assert.equal(Ecology.applyCaretakerTraining({mon:{level:20},walkedMeters:0}),1130);
  const legacy={mon:{level:40},gainLevels:2};
  Ecology.applyCaretakerTraining(legacy);
  assert.equal(legacy.mon.level,42);
});
test('stone evolutions require level 16 and consume the item only on success',()=>{
  for (const [speciesId,level,item] of [[25,5,'thunder_stone'],[90,6,'water_stone'],[102,3,'leaf_stone']]){
    const mon={speciesId,level};
    assert.equal(Ecology.getEvolutionOptions(mon,{},{}).some(o=>o.ready),false);
    const bag={[item]:1};
    for (const n of [level,15]){
      mon.level=n;
      const route=Ecology.getEvolutionOptions(mon,bag,{}).find(o=>o.consumeItemId===item);
      assert.equal(route.ready,false);
      assert.match(route.missing.join(' '),/Lv.16/);
      assert.equal(Ecology.evolvePokemonInstance(mon,route.toId,bag,item),null);
      assert.equal(bag[item],1);
    }
    mon.level=16;
    assert.ok(!Ecology.getEvolutionOptions(mon,{},{}).some(o=>o.ready));
    const opt=Ecology.getEvolutionOptions(mon,bag,{}).find(o=>o.ready);
    assert.ok(opt);
    assert.ok(Ecology.evolvePokemonInstance(mon,opt.toId,bag,opt.consumeItemId));
    assert.equal(bag[item],0);
  }
});
test('fossil specimens cycle independently from the ancient species notebook',()=>{
  const s={};
  const items=Array.from({length:6},()=>PokeEco.Mail.specimen(s).item);
  assert.deepEqual(items,['helix_fossil','dome_fossil','root_fossil','claw_fossil','old_amber','helix_fossil']);
  assert.equal(s.fossilLessons,undefined);
});

test('only move unlocks create mail, with optional replacement when the active set is full',()=>{
  const s=dexSave(1);
  const m={speciesId:19,uid:'party-member',level:19};
  s.party.push(m);
  Combat.ensureCombatState(m);
  for (const level of [20,21]) {
    m.level=level;
    Progression.reportLevel(s,m,level-1);
  }
  assert.equal(s.pokenavInbox.length,1);
  assert.equal(s.pokenavInbox[0].moveReport,true);
  assert.equal(s.pokenavInbox[0].read,false);
  assert.match(s.pokenavInbox[0].body,/teach Rattata Hyper Fang/);
  const [ordinary,unlocked]=s.notificationHistory;
  assert.match(ordinary.msg,/Lv. 21!/);
  assert.equal(Progression.reviewTarget(s,ordinary),null);
  assert.equal(Progression.reviewTarget(s,unlocked),m);
  assert.deepEqual(unlocked.newMoveIds,['hyper_fang']);
  Combat.swapMove(m,'hyper_fang',0);
  assert.equal(Progression.reviewTarget(s,unlocked),null);
  const small={speciesId:19,uid:'starter',level:1};
  s.party.push(small);
  Combat.ensureCombatState(small);
  const before=small.moves.length;
  small.level=7;
  Progression.reportLevel(s,small,1);
  assert.ok(small.moves.length>before);
  assert.match(s.pokenavInbox[0].body,/Rattata learned/);
  assert.equal(Progression.reviewTarget(s,s.notificationHistory[0]),null);
});
test('offshore supplies respect rod eligibility and the rare tail',t=>{
  const s=dexSave(0);
  let roll=.66;
  t.mock.method(Math,'random',()=>roll);
  const loot=()=>Ecology.rollGroundItemBall(s,true).item.id;
  assert.equal(loot(),'poke_ball');
  s.bag.old_rod=1;
  assert.equal(loot(),'fishing_lure');
  roll=.31;assert.equal(loot(),'poke_ball');s.battleKit=true;
  for(const [r,id] of [[.31,'potion'],[.90,'net_ball'],[.93,'dive_ball'],[.941,'prism_scale']]){
    roll=r;
    assert.equal(loot(),id);
  }
});
test('fossil specimens use shared item text and leave the species a mystery',()=>{
  const state={};
  for(const item of Data.FOSSILS) {
    const specimen=PokeEco.Mail.specimen(state);
    assert.equal(specimen.item,item.id);
    assert.deepEqual(specimen.lines,[item.desc]);
    assert.doesNotMatch(item.desc,/Omanyte|Kabuto|Aerodactyl/);
    assert.ok(Data.SPECIES_BY_ID[item.revivesTo]);
    assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname,'..',item.art)));
  }
});

test('all registered species ship battle, portrait, cry and field variants',()=>{
  const fs=require('node:fs'), path=require('node:path');
  const read=url=>fs.readFileSync(path.join(__dirname,'..',url));
  require('../js/data/pmd_anims_bundle.js');
  require('../js/engine/pmdSprites.js');
  const pmd=PokeEco.PmdSprites;
  for(const {id} of Data.SPECIES_LIST){
    for(const version of ['legacy','latest']){
      const cry=read('assets/cries/'+version+'/'+id+'.ogg');
      // The supplied latest Pikachu cry contains MPEG frames despite the .ogg extension.
      if (id===25 && version==='latest') assert.equal(cry.readUInt16BE(0),0xfffb);
      else assert.equal(cry.toString('ascii',0,4),'OggS');
    }
    for(const shiny of [false,true]){
      assert.ok(read(Data.getFallbackSpriteUrl(id,shiny)).length>0);
      for(const back of [false,true]){
        assert.equal(read(Data.getGen5AnimatedUrl(id,shiny,back)).toString('ascii',0,3),'GIF');
      }
      const actions=[['Walk'],['Idle'],['Sleep'],['Hop','Idle','Walk'],['Sleep','EventSleep','Idle','Walk']];
      if(pmd.OVERHEAD_FLIGHT_ANIMS[id]) actions.push(pmd.OVERHEAD_FLIGHT_ANIMS[id]);
      for(const prefs of actions){
        const spec=pmd.resolveAnimSpec(id,prefs);
        const url=pmd.getSheetUrl(id,spec.fileAnimName,shiny);
        const png=read(url);
        assert.equal(png.readUInt32BE(16),spec.w*spec.durations.length,url);
        assert.equal(png.readUInt32BE(20)%spec.h,0,url);
      }
    }
  }
});

test('fossil chat and inventory share the 24px FireRed icons',()=>{
  require('../js/data/localItems.js');
  const fs=require('node:fs'), path=require('node:path');
  for(const url of Object.values(PokeEco.LocalItemIcons)){
    assert.ok(fs.existsSync(path.join(__dirname,'..',url)),url);
  }
  for(const item of Data.FOSSILS){
    assert.equal(PokeEco.LocalItemIcons[item.id],item.art);
    const icon=fs.readFileSync(path.join(__dirname,'..',item.art));
    assert.equal(icon.readUInt32BE(16),24);
    assert.equal(icon.readUInt32BE(20),24);
    assert.ok(icon.includes('tRNS'));
  }
});

test('partner sets its own pace, pauses nearby and catches up after a large jump',()=>{
  const M=111320, player={lat:0,lon:0,speedMs:1.5};
  const step=PokeEco.PartnerMotion.advance;
  const start={lat:-20/M,lon:0};
  const walk=step(start,player,100);
  assert.ok(Math.abs(walk.lat*M+19.61)<1e-6);
  const advanceAt=gap=>step({...start,lat:-gap/M,following:true},player,100).lat*M+gap;
  assert.ok(advanceAt(12)<advanceAt(20)&&advanceAt(20)<advanceAt(26)&&advanceAt(26)<advanceAt(31));
  const run=step(start,{...player,speedMs:10},100);
  assert.ok(run.lat*M>=-19 && run.lat*M<-18);
  assert.equal(step({...start,lat:-12/M},{...player,speedMs:10},100).moving,false);
  const half=step(start,player,50);
  assert.ok(Math.abs(step(half,player,50).lat-walk.lat)<1e-10);
  const idle=step({lat:-13/M,lon:0},player,100);
  assert.equal(idle.moving,false);
  assert.equal(step({...idle,following:true},player,100).moving,true);
  const jump=step({lat:-110/M,lon:0},player,100);
  assert.ok(jump.teleported && Math.abs(jump.lat*M+27)<0.01);
  let tail=jump;
  for(let i=0;i<100;i++)tail=step(tail,player,100);
  assert.equal(tail.moving,false);
  assert.ok(Math.abs(tail.lat*M+10)<0.01);
  const overlap=step(player,player,0);
  assert.ok(Math.hypot(overlap.lat,overlap.lon)*M>=1.99);
});

test('partner can pass the trainer to fetch an item and return without landing on the trainer',()=>{
  const step=PokeEco.PartnerMotion.advance;
  const M=111320, player={lat:0,lon:0}, item={lat:35/M,lon:0};
  let pos={lat:-14/M,lon:0};
  for(let i=0;i<90;i++) {
    pos=step(pos,player,33,item);
    assert.ok(Math.hypot(pos.lat,pos.lon)*M>=1.99);
  }
  assert.ok(Math.abs(pos.lat-item.lat)*M<1);
  for(let i=0;i<70;i++)pos=step(pos,player,33,{...player,returning:true});
  const gap=Math.hypot(pos.lat,pos.lon)*M;
  assert.ok(gap>4 && gap<=5.2);
});

test('encounter foregrounds use valid transparent FireRed tiles and select the tapped surface',()=>{
  require('../js/ui/encounterScene.js');
  require('../js/data/encounterTerrain.js');
  const {terrainAt}=PokeEco.EncounterScene;
  const map={getLayer:()=>false};
  for (const [biome,expected] of Object.entries({forest:'longgrass',park:'grass',mountain:'mountain',
      freshwater:'pond',saltwater:'water',beach:'sand',cave:'cave'})){
    assert.equal(terrainAt(map,[1,2],biome),expected);
    const data=PokeEco.EncounterTerrain[expected];
    const png=Buffer.from(data.image.split(',')[1],'base64');
    const layout=Buffer.from(data.layout,'base64');
    assert.equal(layout.length,32*14*2);
    assert.ok(png.includes('tRNS'));
    const tiles=png.readUInt32BE(16)*png.readUInt32BE(20)/64;
    for(let i=0;i<layout.length;i+=2)assert.ok((layout.readUInt16LE(i)&1023)<tiles);
  }
  const lake={getLayer:id=>id==='fr-water',project:p=>p,queryRenderedFeatures:pt=>{
    assert.deepEqual(pt,[30,35]);
    return [{layer:{id:'fr-water'}}];
  }};
  assert.equal(terrainAt(lake,[30,35],'park'),'water');
  assert.equal(terrainAt(lake,[30,35],'cave'),'cave');
});

test('all four treasure icons and recipe icons are available locally',()=>{
  require('../js/data/localItems.js');
  for (const id of ['heart_scale','shoal_salt','pretty_wing','red_shard','floral_bait','tidal_bait','lunar_incense','poffin']){
    assert.ok(PokeEco.LocalItemIcons[id]?.startsWith('assets/items/'),id);
  }
});

test('auto chooses a healthy counter, conserves a winning turn and avoids a lethal switch', () => {
  const unit = id => Combat.createBattleUnit({speciesId:id,level:20},true);
  const grass = unit(1), water = unit(7), fire = unit(4);
  const party = [grass.mon, water.mon];
  assert.equal(Combat.chooseAiSwitch(party,grass,fire,false),1);
  assert.equal(Combat.chooseAiSwitch(party,water,fire,false),-1);
  water.mon.hp=1;
  assert.equal(Combat.chooseAiSwitch(party,grass,fire,false),-1);
  water.mon.hp=0;
  assert.equal(Combat.chooseAiSwitch(party,grass,fire,true),-1);
  const other = unit(7);
  assert.equal(Combat.chooseAiSwitch([...party,other.mon],grass,fire,true),2);
  fire.mon.hp=1;
  grass.stages.spe=6;
  assert.equal(Combat.chooseAiSwitch([...party,other.mon],grass,fire,false),-1);
});

test('Exp. Share scales by square root, excludes fainted and capped reserves and respects OFF', () => {
  const save=PokeEco.Storage.createDefaultSave();
  assert.equal(save.battleExpShare,true);
  const lead={level:18,hp:22}, bench={level:9,hp:1}, foe={level:19,speciesId:19};
  const party=[bench,lead,{level:21,hp:0},{level:100,hp:12}];
  for (const trainer of [false,true]) {
    const xp=Combat.calculateVictoryXp(foe,trainer);
    assert.deepEqual(Combat.victoryAwards(party,lead,foe,trainer,true),[{mon:bench,xp:Math.round(xp/Math.sqrt(2))},{mon:lead,xp:Math.round(xp/Math.sqrt(2))}]);
    assert.deepEqual(Combat.victoryAwards(party,lead,foe,trainer,false),[{mon:lead,xp}]);
    const half=Math.round(Math.floor(xp/2)/Math.sqrt(2));
    assert.deepEqual(Combat.victoryAwards(party,lead,foe,trainer,true,true),[{mon:bench,xp:half},{mon:lead,xp:half}]);
  }
});

test('idle reminders pause across modes and daily resets for two hours', () => {
  const save=PokeEco.Storage.createDefaultSave(), modes=PokeEco.IdleModes;
  save.started=true;
  assert.equal(modes.SUGGESTION_PAUSE,7200000);
  assert.ok(modes.detectSuggestedMode({osmTags:['gym']},save));
  save.idleSuggestionAfter=Date.now()+modes.SUGGESTION_PAUSE;
  save.daily={};
  assert.equal(modes.detectSuggestedMode({osmTags:['cafe']},save),null);
  save.idleSuggestionAfter=Date.now()-1;
  assert.ok(modes.detectSuggestedMode({osmTags:['cafe']},save));
});

test('pre-share saves default to sharing and keep their setting and reminder time on reload', () => {
  const storage = global.localStorage;
  const old = PokeEco.Storage.createDefaultSave();
  delete old.battleExpShare;
  delete old.idleSuggestionAfter;
  let raw = JSON.stringify(old);
  global.localStorage = { getItem: () => raw, setItem: (_,value) => { raw=value; } };
  try {
    const loaded = PokeEco.Storage.load();
    assert.equal(loaded.battleExpShare,true);
    assert.equal(loaded.idleSuggestionAfter,0);
    loaded.battleExpShare = false;
    loaded.idleSuggestionAfter = Date.now()+3600000;
    PokeEco.Storage.save(loaded);
    const reloaded = PokeEco.Storage.load();
    assert.equal(reloaded.battleExpShare,false);
    assert.equal(reloaded.idleSuggestionAfter,loaded.idleSuggestionAfter);
  } finally {
    if (storage === undefined) delete global.localStorage;
    else global.localStorage = storage;
  }
});

test('directional sheets, reactions and battle UI tiles have the expected frame sizes', () => {
  const fs = require('node:fs');
  function tile(id,w,h) {
    const buf = fs.readFileSync(__dirname+'/../assets/field/'+id+'.png');
    assert.equal(buf.readUInt32BE(16),w,id);
    assert.equal(buf.readUInt32BE(20),h,id);
  }
  tile('fisherman',144,32);
  for (const name of ['chef','caretaker','fossil_maniac']) tile(name,64,32);
  for (const name of ['alert','question','favorite','smile','up','note']) tile(name,16,16);
  tile('heart',8,8);
  tile('pokenav',32,32);
  tile('bag',64,64);
  for (const name of ['frz','brn','slp','par','psn']) tile('status-'+name,24,8);
  for (const type of 'bug dark dragon electric fight fire flying ghost grass ground ice normal poison psychic rock steel water'.split(' ')) tile('type-'+type,32,16);
});

test('evolution readiness follows individuals in Party and PC across saves and item changes', () => {
  const report = PokeEco.Progression.reportEvolutions;
  const save=PokeEco.Storage.createDefaultSave();
  save.started=true;
  const starter={speciesId:1,uid:'starter',level:15};
  save.party=[starter];
  save.box=[{speciesId:25,uid:'first',level:16},{speciesId:25,uid:'second',level:17}];
  save.bag.thunder_stone=0;
  const env={time:'day'};
  const messages=s=>s.pokenavInbox.filter(m=>m.evolutionReport);
  assert.equal(report(save,env),false);
  starter.level=16;
  assert.ok(report(save,env));
  assert.equal(messages(save)[0].monUid,'starter');
  assert.match(messages(save)[0].body,/Ivysaur/);
  save.bag.thunder_stone=1;
  assert.ok(report(save,env));
  assert.equal(messages(save).length,3);
  assert.equal(save.bag.thunder_stone,1);
  assert.ok(messages(save).every(m=>m.contact==='reports' && !m.read));
  const next=JSON.parse(JSON.stringify(save));
  next.party.push(next.box.shift());
  assert.equal(report(next,env),false);
  assert.equal(messages(next).length,3);
  Ecology.evolvePokemonInstance(next.party[1],26,next.bag,'thunder_stone');
  assert.ok(report(next,env));
  assert.deepEqual(messages(next).map(m=>m.monUid),['starter']);
  next.bag.thunder_stone++;
  assert.ok(report(next,env));
  assert.equal(messages(next)[0].monUid,'second');
  next.box=[];
  assert.ok(report(next,env));
  assert.equal(messages(next).length,1);
});

test('a split evolution produces one report and only newly unlocked paths alert again',()=>{
  const save=PokeEco.Storage.createDefaultSave();
  save.started=true;
  save.box=[{speciesId:133,uid:'eevee',level:20}];
  Object.assign(save.bag,{water_stone:1,thunder_stone:0,fire_stone:1});
  const scan=()=>PokeEco.Progression.reportEvolutions(save,{time:'day'});
  const messages=()=>save.pokenavInbox.filter(m=>m.evolutionReport);
  assert.ok(scan());
  assert.equal(messages().length,1);
  assert.match(messages()[0].body,/Vaporeon/);
  assert.match(messages()[0].body,/Flareon/);
  messages()[0].read=true;
  save.bag.fire_stone=0;
  scan();
  assert.ok(messages()[0].read);
  assert.doesNotMatch(messages()[0].body,/Flareon/);
  save.bag.thunder_stone=1;
  scan();
  assert.equal(messages().length,1);
  assert.equal(messages()[0].read,false);
  assert.match(messages()[0].body,/Jolteon/);
  assert.equal(scan(),false);
});

test('Oak gives the incoming evolution requirements for every registered and unknown species',()=>{
  const answer=(id,known)=>PokeEco.Oak.where(Data.SPECIES_BY_ID[id],[],known).join(' ');
  for (const parent of Data.SPECIES_LIST) for(const route of [parent.evo].flat().filter(Boolean)) {
    for (const known of [true,false]) {
      const message=answer(route.to,known);
      if(PokeEco.FieldRules.paused(route.to)){assert.match(message,/keeping out of sight/);continue;}
      assert.ok(message.includes('evolve '+parent.name+' into '),message);
      if (route.level) assert.ok(message.includes('level '+route.level),message);
      if (route.stone) {assert.match(message,/level 16/);assert.ok(message.includes(Data.ITEMS[route.stone+'_stone'].name),message);}
      if (route.trade) assert.match(message,/Linking Cord/);
    }
  }
  assert.match(answer(134),/Eevee into Vaporeon at level 16 or higher with a Water Stone/);
  assert.doesNotMatch(answer(134),/Fire Stone/);
  assert.match(answer(65),/Kadabra.*Linking Cord/);
  assert.doesNotMatch(answer(1),/also evolve/);
});

test('frozen summit favors Jynx but keeps reserved species absent and aquatic odds stable',()=>{
  const climate={tempC:-10,weather:'snow',elevationM:6000};
  climate.snowDepthM=1;
  const summit=table('mountain',[],climate);
  const {frozenSummit}=PokeEco.FieldRules;
  let base;
  try {
    PokeEco.FieldRules.frozenSummit=()=>false;
    base=table('mountain',[],climate);
  } finally { PokeEco.FieldRules.frozenSummit=frozenSummit; }
  assert.ok(row(summit,124).percent>row(base,124).percent);
  assert.equal(row(summit,144), undefined);
  for (const id of [144,87,91,131]) assert.ok(Math.abs((row(summit,id)?.percent||0)-(row(base,id)?.percent||0))<1e-8,id);
});
test('trainer selection leaves unsuitable rolls empty and reserves shoreline weight for Water trainers',()=>{
  const {trainerPool,chooseTrainer}=PokeEco.FieldRules;
  const bugs=[{species:Data.SPECIES_BY_ID[10],percent:24}];
  const shore=trainerPool({},bugs,true,true);
  assert.equal(chooseTrainer(shore,.899),'fisherman');
  assert.equal(chooseTrainer(shore,.901),'bug_catcher');
  assert.equal(chooseTrainer(trainerPool({},bugs,false,true),.5),'bug_catcher');
  assert.equal(chooseTrainer(trainerPool({},[],false,true)),null);
  assert.equal(chooseTrainer(trainerPool({},[],true,false)),null);
});
test('delayed trainer messages persist and deliver only once',()=>{
  const p=PokeEco.Progression,s=dexSave(1),now=Date.now();
  p.meet(s,{kind:'fisherman',name:'Pat'},true);
  const restored=JSON.parse(JSON.stringify(s));
  assert.equal(p.deliverContacts(restored,now+29999),false);
  assert.equal(p.deliverContacts(restored,now+31000),true);
  assert.equal(p.deliverContacts(restored,now+32000),false);
  assert.equal(restored.pokenavInbox.filter(m=>m.id==='met_fisherman').length,1);
});
test('all mapped sites are preview only, even in severe weather and forced encounters',()=>{
  const {sites,reserved}=PokeEco.FieldRules;
  assert.equal(new Set(sites.map(s=>s.id)).size,61);
  for(const site of sites) {
    assert.ok(Math.abs(site.lat)<=90 && Math.abs(site.lon)<=180 && site.radius>0);
    assert.ok(site.preview && reserved(site.id));
    const sp=Data.SPECIES_BY_ID[site.id];
    if(!sp) continue;
    assert.match(PokeEco.Oak.where(sp,[]).join(' '),/future/);
    assert.equal(Ecology.createSpecialEncounter(sp.id,{}),null);
    for (const biome of ['mountain','glacier','volcanic','city']) {
      const t=table(biome,[],{weather:'snow',thunderstorm:true,tempC:biome==='volcanic'?45:-15,snowDepthM:1});
      assert.equal(row(t,sp.id),undefined);
    }
  }
  assert.match(PokeEco.Oak.where(Data.SPECIES_BY_ID[151],[]).join(' '),/Amazon/);
  const {landmarkMatches}=PokeEco.FieldRules;
  assert.deepEqual(landmarkMatches("mEw").map(site=>site.id),[151,150]);
  assert.equal(landmarkMatches('MEW')[0].preview,true);
  assert.equal(landmarkMatches('Ho oh')[0].id,250);
  assert.equal(landmarkMatches('Zapdos')[0].id,145);
  assert.deepEqual(landmarkMatches("Paris"),[]);
});

test('catch accounting retains the actual XP earned by each eligible Pokémon, respecting Lucky Egg and level cap',()=>{
  const members=[{uid:'a',speciesId:1,level:50,xp:0},{uid:'b',speciesId:25,nickname:'Spark',level:48,xp:0,heldItem:'lucky_egg'},
    {uid:'c',speciesId:4,level:100,xp:0}];
  const reward=Ecology.awardSharedCatchXp(members,{level:12},null,{partnerUid:'a',firstThrow:true});
  assert.deepEqual(reward.awards,[{name:'Bulbasaur',xp:members[0].xp},{name:'Spark',xp:members[1].xp}]);
  assert.equal(members[0].xp,Math.round(reward.gained/Math.sqrt(2)));
  assert.equal(members[1].xp,Math.round(members[0].xp*1.5));
  assert.equal(members[2].xp,0);
});

test('generation boundaries and search restrict results without changing the catalog',()=>{
  const {generationOf,matchesGeneration}=PokeEco.FieldRules;
  assert.deepEqual([151,152,251,252,386,387].map(generationOf),[1,2,2,3,3,4]);
  assert.ok(matchesGeneration(251,'2') && matchesGeneration(252,''));
  assert.equal(PokeEco.Oak.search('Pikachu','1')[0].id,25);
  assert.deepEqual(PokeEco.Oak.search('Pikachu','2'),[]);
  assert.equal(PokeEco.Oak.search('').length,Data.SPECIES_LIST.length);
});

test('existing Oak receipts keep purchases available without duplicate gifts',()=>{
  const s = dexSave(20);
  s.dexGifts={great_ball:true,super_potion:true};
  assert.ok(Progression.canBuy(s,'great_ball'));
  assert.match(Progression.nextUnlock(s), /Super Repel/);
  Progression.sync(s);
  assert.ok(!s.pokenavInbox.some(m=>m.id==='gift_great_ball'));
  assert.ok(Progression.purchase(s,'great_ball',1));
  assert.ok(!Progression.canBuy(s,'ultra_ball'));
});
test('Nurse visits no longer distribute daily supplies',()=>{
  assert.equal(Progression.carePack,undefined);
  assert.equal(Progression.canBuy(dexSave(1),'revive'),false);
});








test('Old notebook progress carries over, including evolved species and completed high-count pages', () => {
  const s=dexSave(11);
  s.contacts={bug_catcher:'Ali'};
  Progression.sync(s);
  readInvites(s);
  assert.equal(s.fieldJobs.bug_catcher.count,2);
  PokeEco.Storage.recordDex(s,12,{caught:true});
  assert.ok(Progression.claimSurvey(s));
  const old=dexSave(386);
  Object.assign(old,{contacts:s.contacts,bugSurveyPage:20,bugSurveyCatches:30});
  Progression.sync(old);
  readInvites(old);
  const job=Progression.mission(old,'bug_catcher');
  assert.ok(job.ready && job.items.poke_ball>=63 && job.items.lure_ball);
  assert.ok(Progression.claimSurvey(old,job.id));
  assert.equal(old.fieldJobs.bug_catcher,null);
  assert.equal(PokeEco.FieldJobs.start(old,'bug_catcher'),false);
  old.jobWait.bug_catcher.due=Date.now()-1;
  assert.ok(PokeEco.FieldJobs.start(old,'bug_catcher'));
  assert.equal(old.fieldJobs.bug_catcher.number,22);
});

test('Bug notebook counts only qualifying sizes, HMs and species and always pays a surplus', t=>{
  t.mock.method(Math,'random',()=>.999);
  const s=dexSave(0);
  Progression.meet(s,{kind:'bug_catcher',name:'Sam'});
  const add=(id,size,move)=>PokeEco.FieldJobs.record(s,'catch',{id,size,move});
  for(const [key,size,move] of [['large','XL'],['small','XS'],['tree',null,'cut'],['tree',null,'headbutt']]) {
  readInvites(s);
    const j=s.fieldJobs.bug_catcher;
    Object.assign(j,{key,need:1});
    add(1,size,move);add(10,'M','rock_smash');
    assert.equal(j.count,0);
    add(10,size,move);
    assert.ok(Progression.claimSurvey(s,j.id));
  assert.equal(s.fieldJobs.bug_catcher,null);
  assert.equal(PokeEco.FieldJobs.start(s,'bug_catcher'),false);
  s.jobWait.bug_catcher.due=Date.now()-1;
  assert.ok(PokeEco.FieldJobs.start(s,'bug_catcher'));
  }
  for(let i=0;i<24;i++){
  readInvites(s);
    const j=s.fieldJobs.bug_catcher;
    assert.ok(j.items.poke_ball>=2*j.need+3 && j.items.lure_ball);
    for(let k=0;k<j.need;k++) add(10+k%3);
    assert.ok(Progression.claimSurvey(s,j.id));
  assert.equal(s.fieldJobs.bug_catcher,null);
  assert.equal(PokeEco.FieldJobs.start(s,'bug_catcher'),false);
  s.jobWait.bug_catcher.due=Date.now()-1;
  assert.ok(PokeEco.FieldJobs.start(s,'bug_catcher'));
  }
});

test('Nursery tracks paired catches, gender, friendship and hatching and holds eggs if full', t=>{
  t.mock.method(Math,'random',()=>.38);
  const s=dexSave(0);
  s.contacts={caretaker:'Lia'};
  const {start,record,claim,friendship}=PokeEco.FieldJobs;
  start(s,'caretaker');
  readInvites(s);
  const job=()=>s.fieldJobs.caretaker;
  const take=()=>{
    if(!claim(s,'caretaker',job().id))return false;
    assert.equal(job(),null);
    s.jobWait.caretaker.due=Date.now()-1;
    const next=start(s,'caretaker');readInvites(s);return next;
  };
  Object.assign(job(),{key:'pair',need:2});
  for(const id of [1,2,1]) record(s,'catch',{id});
  s.eggs=Array(6).fill({});
  assert.equal(take(),false);
  s.eggs.pop();
  assert.ok(take());
  assert.ok(s.eggs[5].candidates.length);
  assert.equal(s.eggs[5].speciesId,null);
  Object.assign(job(),{key:'genders',need:2});
  for(const gender of ['♂','♂',''])record(s,'catch',{id:1,gender});
  assert.equal(take(),false);
  record(s,'catch',{id:1,gender:'♀'});
  assert.ok(take());
  assert.equal(s.bag.lucky_egg,1);
  Object.assign(job(),{key:'friend',need:1});
  friendship(s,{uid:1,friendship:10});
  friendship(s,{uid:2,friendship:50});
  assert.equal(take(),false);
  friendship(s,{uid:2,friendship:51});
  assert.ok(take());
  for(const key of ['baby','hatch']){
    Object.assign(job(),{key,need:1});
    record(s,'catch',{id:1});
    assert.equal(take(),false);
    record(s,'hatch',{id:172});
    assert.ok(take());
  }
});

test('Fossil digs require four fresh stages each, grant one specimen and unlock the Relicanth lead',()=>{
  const s=dexSave(386);
  s.contacts={fossil_maniac:'Sam'};
  Progression.sync(s);
  const {record,current,claim}=PokeEco.FieldJobs;
  const role='fossil_maniac';
  for(const fossil of ['helix_fossil','dome_fossil','root_fossil','claw_fossil','old_amber']){
    for(const id of [7,74,27,0]){
  readInvites(s);
      const j=current(s,role);
      assert.equal(j.count,0);
      assert.equal(claim(s,role,j.id),false);
      const options=Data.SPECIES_LIST.filter(sp=>sp.types.some(type=>type.toLowerCase()===j.key));
      for(let i=0;i<j.need;i++) record(s,id?'catch':'smash',{id:id?options[i].id:0});
      assert.ok(claim(s,role,j.id));
      assert.equal(claim(s,role,j.id),false);
    }
    assert.equal(s.bag[fossil],1);
    assert.equal(s.fossilVisits.length,s.fieldJobHistory.fossil_maniac.length/4);
    assert.equal(s.fossilVisits.at(-1),s.fieldJobHistory.fossil_maniac[0].id);
    if(fossil==='claw_fossil') assert.equal(s.relicanthSurvey,true);
  }
  Progression.sync(s);
  assert.equal(current(s,role),null);
});

test('New trainer classes have habitats, distinct parties and delayed contacts',()=>{
  const {trainerPool}=PokeEco.FieldRules;
  for(const [kind,biome] of Object.entries({hiker:'mountain',swimmer:'beach',breeder:'park',bird_keeper:'forest',ace_trainer:'city'})){
    assert.ok(trainerPool({biome},[],kind==='swimmer',true)[kind]>0);
    const team=Combat.createTrainerTeam([{level:28}],kind);
    assert.equal(new Set(team.map(m=>m.speciesId)).size,3);
    const s=dexSave(1);
    assert.ok(Progression.meet(s,{kind,name:'Jo'},true));
    assert.equal(Progression.meet(s,{kind,name:'Jo'},true),false);
    assert.equal(Progression.deliverContacts(s,Date.now()),false);
    assert.ok(Progression.deliverContacts(s,Date.now()+31000));
    assert.equal(s.pokenavInbox.filter(m=>m.contact===kind).length,1);
  }
});

test('water uses separate pond, lake, river and sea rates, with wind but no rain override',()=>{
  require('../js/engine/gbaAssets.js');
  const {waterFps,tickWater,createFireRedMapStyle}=PokeEco.GbaAssets;
  assert(waterFps('pond')<waterFps('lake'));
  assert(waterFps('lake')<waterFps('river'));
  assert(waterFps('river')<waterFps('ocean'));
  for(const kind of ['pond','lake','ocean','river','stream']){
    assert(waterFps(kind,{windKmh:30})>waterFps(kind));
    assert(waterFps(kind,{windGustKmh:150})<=6);
    assert.equal(waterFps(kind,{rainMm:30}),waterFps(kind));
  }
  const style=createFireRedMapStyle('day',false,0);
  assert.equal(style.layers.filter(l=>l.id.startsWith('fr-waves-')).length,4);
  const {readFileSync}=require('node:fs');
  const atlas=readFileSync(require.resolve('../assets/field/water-frames.png'));
  assert.equal(atlas.readUInt32BE(16),8*16);
  assert.equal(atlas.readUInt32BE(20),3*16);
  tickWater({},false,false);
  tickWater({},true,true);
});
test('berry growth sheets have indexed transparency and intact 16-pixel frames',()=>{
  const fs=require('node:fs');
  for(const [sheet,frames] of [['razz',6],['sprout',2],['dirt_pile',1]]){
    const bytes=fs.readFileSync(__dirname+'/../assets/field/'+sheet+'.png');
    assert.ok(bytes.includes('tRNS'));
    assert.equal(bytes.readUInt32BE(16),frames*16);
  }
});

test('seasonal meteorites follow local noon, moon and the hemisphere',()=>{
  const sightings=(lat,astroEvent,time,hour,moon='new')=>Ecology.computeSpawnTable({
    biome:'mountain',osmTags:[],lat,lon:0,utcOffsetSec:0,time,moon,weather:'clear',astroEvent
  },new Date(Date.UTC(2026,5,21,hour))).rows;
  for(const sign of [-1,1]) {
    const lat=sign*40;
    const summer=sign===1?'Solstice (June)':'Solstice (December)';
    const winter=sign===1?'Solstice (December)':'Solstice (June)';
    const reasons=(id,...opts)=>row(sightings(lat,...opts),id).reasons.join(' ');
    assert.match(reasons(338,summer,'day',12),/Summer solstice ×8.*Midday ×2.5/);
    assert.doesNotMatch(reasons(338,winter,'day',15),/Summer solstice|Midday/);
    assert.match(reasons(337,winter,'night',23,'full'),/Winter solstice ×8.*Full moon ×4/);
    assert.doesNotMatch(reasons(337,summer,'night',23),/Winter solstice|Full moon/);
    assert.match(reasons(337,winter,'day',12),/visiting beyond/);
    assert.equal(row(sightings(lat,null,'day',12),337),undefined);
  }
});
test('unread badge groups messages by sender and idle hints belong to reports',()=>{
  const m=PokeEco.Mail,save={pokenavInbox:[{sender:'Professor Oak'},{sender:'Professor Oak'},{idleMode:'study_focus',sender:'Professor Oak'},{contact:'reports'},{contact:'chef',read:true}]};
  assert.equal(m.unreadChats(save.pokenavInbox),2);
  m.readThread(save,'oak');
  assert.equal(m.unreadChats(save.pokenavInbox),1);
  assert.equal(save.pokenavInbox[2].read,undefined);
});
test('Oak attaches the correct item pictures to new unlocks and the first battle kit',()=>{
  const save=PokeEco.Storage.createDefaultSave();
  save.started=true;
  for(let i=1;i<=20;i++)save.pokedex[i]={caught:1};
  PokeEco.Progression.sync(save);
  for(const item of ['awakening','antidote','paralyze_heal'])
    assert.ok(save.pokenavInbox.some(m=>m.attachments?.some(a=>a.item===item)));
  PokeEco.Progression.finishBattle(save,'wild','caught');
  assert.deepEqual(save.pokenavInbox.find(m=>m.id==='oak_battle_kit').itemPhotos,['potion','revive']);
});

test('first visits, partner messages and trainer scaling respect save choices',()=>{
  const save=PokeEco.Storage.createDefaultSave();
  assert.equal(save.locationSignPrefs.landmarks,false);
  assert.equal(save.fieldBattles,true);
  save.started=true;
  const mon={speciesId:1,uid:'bond',level:6,friendship:139};
  assert.equal(Progression.friendshipNews(save,mon),false);
  assert.equal(mon.caretakerBond,undefined);
  save.party=[mon];
  Ecology.introduceFriendship(save,'Care');
  Progression.friendshipNews(save,mon);
  assert.ok(!save.pokenavInbox.some(m=>m.body.includes('field battle')));
  mon.friendship=140;
  assert.ok(Progression.friendshipNews(save,mon));
  assert.equal(save.pokenavInbox[0].contact,'caretaker');
  assert.match(save.pokenavInbox[0].body,/field battle/);
  assert.equal(Progression.friendshipNews(save,mon),false);
  save.fieldBattles=false;
  mon.friendship=255;
  assert.ok(Progression.friendshipNews(save,mon));
  assert.equal(save.fieldBattles,false);
  assert.equal(save.pokenavInbox[0].contact,'caretaker');
  const fisher=Combat.createTrainerTeam([mon],'fisherman',true);
  assert.equal(fisher.length,1);
  assert.equal(fisher[0].level,3);
  assert.ok(Combat.trainerLevel([mon],'ace_trainer')>Combat.trainerLevel([mon],'fisherman'));
  assert.ok(Combat.trainerLevel([{level:50}],'fisherman')>Combat.trainerLevel([mon],'fisherman'));
  assert.equal(Combat.trainerLevel([{level:100}],'ace_trainer',2),100);
});

test('the solstice window spans three local dates in both hemispheres',()=>{
  const peak=new Date('2026-12-21T12:00:00Z').getTime();
  for(const offset of [-1,0,1]){
    const t=peak+offset*86400000;
    assert.match(WorldApi.getAstronomicalEvent(new Date(t),40,0,0),/Solstice/);
    for(const lat of [-40,40])assert.match(PokeEco.Meteors.report({lat,utcOffsetSec:0},t),lat>0?/winter solstice/:/summer solstice/);
  }
  for(const offset of [-2,2])assert.doesNotMatch(String(WorldApi.getAstronomicalEvent(new Date(peak+offset*86400000),40,0,0)),/Solstice/);
});

test('generalist water species have no pole or equator bonus',()=>{
  for(const id of [54,55,118,119,129,130])assert.equal(Ecology.climatePreference(Data.SPECIES_BY_ID[id]),null);
  assert.equal(Ecology.climatePreference(Data.SPECIES_BY_ID[87]),'polar');
  assert.equal(Ecology.climatePreference(Data.SPECIES_BY_ID[222]),'tropical');
});

test('deferred nursery eggs preserve the baby pool and the selected timer',t=>{
  t.mock.method(Math,'random',()=>.5);
  const egg=Ecology.createRandomEgg({areaName:'Daycare'},true);
  assert.equal(egg.speciesId,null);
  assert.equal(egg.totalHours,4);
  assert.ok(egg.candidates.every(id=>PokeEco.FieldRules.eggOnly(id)));
  assert.ok(Ecology.createRandomEgg({}).speciesId);
});

test('a swimming pool does not make a city behave like a lake',()=>{
  const water=(biome,tags)=>table(biome,tags,{badges:0,lat:20,lon:0,tempC:22})
    .filter(r=>r.species.types.includes('Water')).reduce((n,r)=>n+r.percent,0);
  assert.ok(water('city',['swimming_pool'])<water('freshwater',[])/3);
});

test('one contact can wait for a follow-up without blocking another one',()=>{
  const s=dexSave(0);
  s.contacts={caretaker:'Care',bug_catcher:'Ben'};
  PokeEco.FieldJobs.start(s,'bug_catcher');
  readInvites(s);
  const j=s.fieldJobs.bug_catcher;
  j.count=j.need;
  assert.ok(PokeEco.FieldJobs.claim(s,'bug_catcher',j.id));
  const restored=JSON.parse(JSON.stringify(s));
  assert.equal(PokeEco.FieldJobs.start(restored,'bug_catcher'),false);
  assert.ok(PokeEco.FieldJobs.start(restored,'caretaker'));
  restored.jobWait.bug_catcher.due=1;
  assert.ok(PokeEco.FieldJobs.start(restored,'bug_catcher'));
  assert.equal(PokeEco.FieldJobs.start(restored,'bug_catcher'),false);
});

test('first friendship gain waits for a conversation and cannot be banked repeatedly',()=>{
  const s=dexSave(2),mon={uid:'starter',speciesId:1,friendship:70};
  s.party=[mon];s.partnerUid=mon.uid;
  assert.equal(Ecology.gainFriendship(s,mon,2),false);
  Ecology.gainFriendship(s,mon,50);
  assert.equal(mon.friendship,70);
  assert.equal(s.bondIntro.points,2);
  assert.ok(Ecology.introduceFriendship(s,'Care'));
  assert.equal(mon.friendship,72);
  assert.equal(s.contacts.caretaker,'Care');
  assert.equal(Ecology.introduceFriendship(s,'Care'),false);
  assert.ok(Ecology.gainFriendship(s,mon,1));
  assert.equal(mon.friendship,73);
});

test('sidequest cap counts Castform, excludes story missions and resumes saved progress',()=>{
  const s=dexSave(10),jobs=PokeEco.FieldJobs;
  s.battleKit=true;
  s.contacts={chef:'Sam',caretaker:'Care',bug_catcher:'Ben',fossil_maniac:'Lee'};
  assert.ok(PokeEco.Missions.observeCastform(s,{id:351,form:'rain'}));
  assert.ok(jobs.start(s,'chef'));
  assert.ok(jobs.start(s,'bug_catcher'));
  assert.equal(jobs.start(s,'caretaker'),false);
  assert.ok(jobs.start(s,'fossil_maniac'));
  assert.equal(jobs.sideCount(s),3);
  const extra={id:'extra',role:'caretaker',key:'fairy',count:1,need:2};
  s.fieldJobs.caretaker=extra;
  jobs.balance(s);
  assert.equal(jobs.current(s,'caretaker'),null);
  assert.equal(jobs.sideCount(s),3);
  readInvites(s);
  const j=s.fieldJobs.chef;
  j.count=j.need;
  assert.ok(jobs.claim(s,'chef',j.id));
  assert.equal(jobs.current(s,'caretaker').count,1);
  assert.equal(jobs.sideCount(s),3);
  assert.ok(PokeEco.Missions.observeCastform(s,{id:351,form:'snow'}));
});

test('idle lessons require a claim in sequence and honor old session history',()=>{
  const idle=PokeEco.IdleModes,s=dexSave(2);
  assert.equal(idle.learn(s,'trail_hike'),false);
  s.pokedex[3].caught=true;
  assert.ok(idle.learn(s,'trail_hike'));
  assert.equal(idle.learn(s,'trail_hike'),false);
  assert.equal(idle.nextLesson(s).modeId,'garden');
  const all=dexSave(25);
  assert.deepEqual(idle.getModeList().map(m=>m.id),['trail_hike','garden','gym_workout']);
  for(let i=0;i<3;i++){
    const next=idle.nextLesson(all);
    assert.ok(idle.frequency(next.modeId));
    assert.ok(idle.learn(all,next.modeId));
  }
  assert.equal(idle.nextLesson(all),null);
  const old=global.localStorage;
  try{
    delete s.idleUnlocks;delete s.friendshipIntroduced;
    s.contacts.caretaker='Ann';
    s.familiarModes=[{id:'study_focus'}];
    s.activeIdleSession={modeId:'trail_hike'};
    global.localStorage={getItem:()=>JSON.stringify(s)};
    const migrated=PokeEco.Storage.load();
    assert.ok(migrated.friendshipIntroduced);
    assert.ok(idle.unlocked(migrated,'study_focus'));
    assert.ok(idle.unlocked(migrated,'trail_hike'));
  }finally{
    if(old===undefined)delete global.localStorage;else global.localStorage=old;
  }
});

require('../js/engine/opening.js');
const {Opening}=PokeEco;

test('new and migrated openings keep their separate inventories and one read receipt',()=>{
  const s=dexSave(1);
  Opening.attach(s,true);
  assert.equal(s.bag.poke_ball,0);
  Opening.tick(s,4.9);
  assert.equal(s.pokenavInbox.length,0);
  Opening.tick(s,.1);
  assert.equal(s.opening.stage,'mail');
  Opening.tick(s,20);
  assert.equal(s.pokenavInbox.length,1);
  const [m]=s.pokenavInbox;
  assert.equal(m.assignment,'dex_main');
  Progression.openMission(s,m);
  Progression.openMission(s,m);
  assert.equal(s.bag.poke_ball,15);
  assert.equal(s.bag.razz_berry,1);
  Opening.tick(s,4);
  assert.equal(s.opening.stage,'sent');
  Opening.tick(s,1);
  assert.equal(s.opening.stage,'pidgey');
  assert.equal(Progression.finishBattle(s,'wild','caught'),false);
  assert.equal(s.bag.revive,0);
  const existing=dexSave(80);
  existing.bag.poke_ball=123;existing.bag.super_rod=1;
  Opening.attach(existing);
  assert.equal(Opening.guided(existing),false);
  assert.equal(existing.bag.poke_ball,123);
  assert.equal(existing.bag.super_rod,1);
  assert.equal(Progression.canBuy(existing,'revive'),true);
  assert.equal(PokeEco.FieldJobs.start(existing,'oak'),false);
});
test('first visitor ordering, whole-party exception, guaranteed rescue and one medical gift',()=>{
  const s=dexSave(2);
  Opening.attach(s);
  s.party=[{hp:1},{hp:3}];s.fisherIntroPending=true;
  Opening.tick(s,9);assert.equal(Opening.visitor(s),undefined);
  Opening.tick(s,1);s.opening.current=Opening.visitor(s);
  assert.equal(s.opening.current,'fisherman');
  s.party[0].hp=0;Opening.health(s);
  assert.equal(Opening.visitor(s),'fisherman');
  s.party[1].hp=0;Opening.health(s);
  assert.equal(Opening.visitor(s),'nurse_joy');
  assert.equal(s.bag.potion,0);
  s.party.forEach(p=>p.hp=10);
  assert.equal(Opening.healed(s,'Joy').kit,true);
  assert.equal(Opening.visitor(s),'fisherman');
  s.party.forEach(p=>p.hp=0);
  Opening.health(s,()=>.9);
  Opening.health(s,()=>{throw Error('reroll');});
  assert.equal(s.opening.nurse,'rescue');
  s.party[0].hp=5;Opening.health(s);
  s.party[0].hp=0;Opening.health(s,()=>.1);
  assert.equal(s.opening.nurse,'rescue');
  assert.equal(Opening.healed(s,'Joy').kit,false);
  assert.equal(s.bag.potion,5);assert.equal(s.bag.revive,4);
});
test('regional certificates include reserved Pokémon and are awarded once',()=>{
  const s=dexSave(150);
  Opening.attach(s);
  assert.equal(Opening.certificates(s),false);
  s.pokedex[151].caught=true;
  assert.equal(Opening.certificates(s),true);
  assert.equal(Opening.certificates(s),false);
  assert.ok(s.surveys.regional_Kanto);
  assert.equal(s.pokenavInbox.filter(m=>m.id==='regional_Kanto').length,1);
});
test('Oak sends one early Everstone even with an independent stone in the Bag',()=>{
  for(const speciesId of [1,25,90]){
    const s=dexSave(2);
    Opening.attach(s,true);Opening.stage(s,'free');
    s.bag.everstone=1;
    const mon={uid:'a',level:14,speciesId};
    s.party=[mon];s.partnerUid='a';
    Progression.reportEvolutions(s,{time:'day'});
    assert.equal(s.bag.everstone,1);
    mon.level=15;Progression.reportEvolutions(s,{time:'day'});
    assert.equal(s.bag.everstone,2);
    mon.level=16;Progression.reportEvolutions(s,{time:'day'});
    assert.equal(s.bag.everstone,2);
    assert.equal(s.pokenavInbox.filter(m=>m.id==='oak_everstone').length,1);
  }
});

test('every starter has a usable damaging move in the opening',()=>{
  for(const id of [1,4,7,152,155,158,252,255,258]){
    const mon=Ecology.createStarterPokemon(id,{time:'day'});
    Combat.ensureCombatState(mon);
    assert.ok(mon.moves.some(m=>m.pp>0&&PokeEco.CombatData.MOVES[m.id]?.power>0));
  }
});
test('persistent visitors fade by distance and relocate at 110 metres',()=>{
  assert.equal(Opening.storyRange,110);
  assert.deepEqual([0,50,85,97.5,110,125].map(Opening.storyOpacity),[1,1,1,.5,0,0]);
});

test('catch and send-out sheets keep the chosen ball, transparent palette and three usable frames',()=>{
  require('../js/ui/ballFx.js');
  const fs=require('node:fs'),z=require('node:zlib');
  const read=file=>fs.readFileSync(__dirname+'/../'+file);
  const img={classList:{toggle(_,sheet){img.sheet=sheet;}},getAttribute(){return img.src;}};
  let count=0;
  for(const key of [...Data.POKE_BALL_IDS,'razz_berry']){
    const fallback='assets/items/'+key+'.png';
    PokeEco.ballFx.setBall(img,key,fallback);
    if(!img.sheet){
      assert.equal(img.src,fallback);
      continue;
    }
    count++;
    assert.equal(img.src,'assets/ball-fx/'+key.replace(/_ball$/,'')+'.png');
    const png=read(img.src);
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[24],png[25]],[16,48,4,3]);
    assert.ok(png.indexOf('tRNS')>0 && png[png.indexOf('tRNS')+4]===0);
    const pos=png.indexOf('IDAT');
    const strip=z.inflateSync(png.subarray(pos+4,pos+4+png.readUInt32BE(pos-4)));
    const frames=[0,1,2].map(i=>strip.subarray(i*144,(i+1)*144).toString('hex'));
    assert.equal(new Set(frames).size,3,key);
    assert.ok(frames.every(frame=>/[1-9a-f]/.test(frame)),key);
  }
  assert.equal(count,12);
  for(const [name,w,h] of [['gold',16,112],['light',32,16]]){
    const png=read('assets/ball-fx/'+name+'.png');
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[w,h]);
    assert.ok(png.includes('tRNS'));
  }
});

test('random finds retain one in four nonstandard balls without rerolling other items', () => {
  for (const id of Data.POKE_BALL_IDS.filter(id => id !== 'poke_ball')) {
    const loot = [.125, .375, .625, .875].map(r => Ecology.foundItemId(id, () => r));
    assert.deepEqual(loot, ['poke_ball', 'poke_ball', 'poke_ball', id]);
  }
  for (const id of ['poke_ball', 'razz_berry', 'potion', 'moon_stone', 'fishing_lure']) {
    assert.equal(Ecology.foundItemId(id, () => assert.fail('unexpected reroll')), id);
  }
});

test('land, guarded and offshore ball drops use the same scarcity rule', t => {
  const s = dexSave(100);
  const rolls = [];
  t.mock.method(Math, 'random', () => rolls.shift() ?? assert.fail('unexpected RNG'));
  for (const [offshore, path, id] of [
    [false, [.85, .5], 'great_ball'], [false, [.96, .01], 'ultra_ball'],
    [true, [.86], 'great_ball'], [true, [.91], 'net_ball'], [true, [.935], 'dive_ball']
  ]) {
    for (const chance of [.74, .75]) {
      rolls.push(...path, chance);
      const loot = Ecology.rollGroundItemBall(s, offshore);
      assert.equal(loot.item.id, chance < .75 ? 'poke_ball' : id);
      assert.equal(loot.qty, 1);
      assert.equal(rolls.length, 0);
    }
  }
  for (let i = 0; i < 40; i++) {
    const get = () => Ecology.getHiddenItemForCell(0, i / 100);
    assert.deepEqual(get(), get());
  }
});

test('Elixirs refill active PP only, at full HP, and never spend on a wasted dose',()=>{
  const m=Combat.createWildBattleMon({speciesId:25,level:22});
  const item=Data.ITEMS.elixir,bag={elixir:2};
  assert.equal(PokeEco.Progression.canBuy({started:true,battleKit:false},'elixir'),false);
  assert.equal(PokeEco.Progression.canBuy({started:true,battleKit:true},'elixir'),true);
  assert(!Combat.useMedicine(m,item,bag));
  const [a,b]=m.moves;
  a.pp=0;b.pp-=2;
  const gain=Math.min(a.maxPp,10)+2;
  assert.equal(Combat.ppRecovery(m,item),gain);
  const hp=m.hp;m.hp=0;
  assert(!Combat.useMedicine(m,item,bag));
  assert.equal(bag.elixir,2);
  m.hp=hp;
  assert(Combat.useMedicine(m,item,bag));
  assert.equal(bag.elixir,1);
  assert.equal(m.hp,hp);
  assert.equal(a.pp,gain-2);
  assert.equal(m.moveBook[a.id],a.pp);
  assert.equal(b.pp,b.maxPp);
  a.pp=0;
  assert(Combat.useMedicine(m,item,bag));
  assert(!Combat.useMedicine(m,item,bag));
  assert.equal(bag.elixir,0);
});

test('a transformed Ditto recovers copied PP only, capped at five',()=>{
  const unit=id=>Combat.createBattleUnit(Combat.createWildBattleMon({speciesId:id,level:23}),true);
  const d=unit(132);
  assert(Combat.imposter(d,unit(25)));
  const saved=JSON.stringify(d.mon);
  d.copiedMoves[0].pp=0;
  assert(Combat.useMedicine(d.mon,Data.ITEMS.elixir,{elixir:1},d));
  assert.equal(d.copiedMoves[0].pp,5);
  assert.equal(JSON.stringify(d.mon),saved);
});

test('Struggle is forced only when every move is unusable, including status moves',()=>{
  const unit=id=>Combat.createBattleUnit(Combat.createWildBattleMon({speciesId:id,level:15}),true);
  const player=unit(16),ghost=unit(92);
  player.mon.moves=[{id:'tackle',pp:0,maxPp:35},{id:'growl',pp:1,maxPp:40}];
  assert(!Combat.actionSlots(player).some(s=>s.id==='struggle'));
  const status=Combat.chooseAiMove(player,ghost);
  assert.equal(status.id,'growl');
  assert.deepEqual(Combat.executeSingleAction(player,ghost,{id:'struggle',pp:1}),[]);
  Combat.executeSingleAction(player,ghost,status);
  assert.equal(status.pp,0);
  assert.deepEqual(Combat.actionSlots(player).map(m=>m.id),['struggle']);
  const picked=Combat.chooseAiMove(player,ghost);
  assert.equal(picked.id,'struggle');
  assert.equal(PokeEco.CombatData.MOVES[picked.id].power,50);
  const before=ghost.mon.hp;
  Combat.executeSingleAction(player,ghost,picked);
  assert(ghost.mon.hp<before);
  assert.equal(player.mon.moves[0].pp,0);
  assert(!player.mon.moves.some(m=>m.id==='struggle'));
  Combat.healPartyFull([player.mon]);
  assert(!Combat.actionSlots(player).some(s=>s.id==='struggle'));
});
test('modern Struggle recoil rounds max HP, can faint the user, and never applies on a skipped action',()=>{
  const battle=id=>Combat.createBattleUnit(Combat.createWildBattleMon({speciesId:id,level:35}),true);
  for(const [maxHp,cost] of [[1,1],[201,50],[202,51],[203,51]]){
    const user=battle(16),target=battle(292);
    for(const m of user.mon.moves)m.pp=0;
    user.mon.hp=user.mon.maxHp=maxHp;
    user.mon.status='SLP';user.sleepTurns=1;
    const forced=Combat.chooseAiMove(user,target);
    Combat.executeSingleAction(user,target,forced);
    assert.equal(user.mon.hp,maxHp);
    target.mon.hp=1;
    assert.match(Combat.executeSingleAction(user,target,forced).join(' '),/recoil/);
    assert.equal(target.mon.hp,0);
    assert.equal(user.mon.hp,maxHp-cost);
  }
});
test('a full rest counts as a recovery even when only PP was missing',()=>{
  const m=Combat.createWildBattleMon({speciesId:25,level:20});
  m.moves[0].pp=0;
  const s={started:true,lastHpRegenTs:1000,party:[],box:[m]};
  assert(Combat.applyPassiveHpRegen(s,1000+8*3600000).healedAny);
  assert.equal(m.moves[0].pp,m.moves[0].maxPp);
});

test('three local calendar dates for both equinoxes and meteor bonuses without changing sky visibility',()=>{
  const day=86400000;
  for(const offset of [-39600,50400]){
    for(const event of PokeEco.skyCalendar.filter(e=>e.label.startsWith('Equinox'))){
      for(const shift of [-2,-1,0,1,2]){
        const t=new Date(event.peak+shift*day);
        const astroEvent=WorldApi.getAstronomicalEvent(t,0,0,offset);
        const rows=Ecology.computeSpawnTable({badges:0,biome:'city',lat:0,lon:0,utcOffsetSec:offset,astroEvent},t).rows;
        assert.equal(!!row(rows,337)?.reasons.some(r=>r.includes('visiting beyond')),Math.abs(shift)<=1);
        if(!/Eclipse|Blood Moon/.test(astroEvent))assert.equal(astroEvent===event.label,Math.abs(shift)<=1);
      }
    }
  }
  const sky=PokeEco.Meteors,t=Date.parse('2027-08-13T09:00Z'),env={time:'night',lat:60,lon:0,utcOffsetSec:0};
  for(const i of [-1,0,1])assert.equal(sky.spawnShower(env,t+i*day).name,'Perseids');
  assert(!sky.active(env,t+day));assert(!sky.spawnShower(env,t+2*day));
  assert(!sky.spawnShower({...env,time:'day'},t));
});
test('personal spawn windows cross New Year separately from exact birthday greetings',()=>{
  for(const i of [-2,-1,0,1,2]){
    const d=new Date(2027,0,1+i,12);
    const e={time:'day',biome:'city',trainerBirthday:'01-01',journeyStart:'2026-01-01'};
    const tags=row(Ecology.computeSpawnTable(e,d).rows,25).reasons.join(' ');
    assert.equal(/Birthday/.test(tags),Math.abs(i)<=1);
    assert.equal(/Anniversary/.test(tags),Math.abs(i)<=1);
    assert.equal(WorldApi.isPlayerBirthday(e.trainerBirthday,d),i===0);
  }
});
test('Ghost species benefit on adjacent nights without claiming the Moon is eclipsed',()=>{
  for(const shift of [-2,-1,0,1,2]){
    const d=new Date(Date.parse('2029-06-26T03:22:06Z')+shift*86400000);
    const env={time:'night',biome:'city',lat:-31,lon:-64,utcOffsetSec:-10800};
    const tags=row(Ecology.computeSpawnTable(env,d).rows,92).reasons.join(' ');
    assert.equal(/Blood Moon window/.test(tags),Math.abs(shift)<=1);
    assert.equal(WorldApi.getAstronomicalEvent(d,-31,-64,-10800)==='Blood Moon',shift===0);
  }
});

test('Field props shrink with projected distance and stay bounded during close-up fishing',()=>{
  const {propScale}=PokeEco.FieldRules;
  for(const kind of ['item_ball','water_ripple','cut_bush','smash_rock','dig_patch']){
    const widths=[1.5,3,6,9,30].map(n=>propScale(kind,n));
    assert(widths.every((w,i)=>w>0&&(!i||w>widths[i-1])));
    assert(widths[0]<widths[2]*.5);
    assert(widths[4]<=widths[2]*1.5);
  }
  assert.equal(Math.round(38*propScale('item_ball',6)),43);
  assert(40*propScale('smash_rock',50)<65);
});

test('Secret Base merges short breaks and grants a single set of time-based rewards',()=>{
  const idle=PokeEco.IdleModes;
  for(const old of ['study_focus','social','cafe_meal'])assert.ok(idle.unlocked({idleUnlocks:[old]},'garden'));
  for(const mins of [14,15,25,30,119,120]){
    const save=PokeEco.Storage.createDefaultSave();
    save.party=[Ecology.createStarterPokemon(25,{})];
    const result=idle.resolveSession({modeId:'garden',gardenAwayMs:mins*60000},null,{},save);
    assert.equal(result.xpSummary.length,Number(mins>=15));
    assert.equal(save.baseFieldNotes||0,Number(mins>=25));
    assert.equal(result.itemsEarned.some(i=>i.id==='poffin'),mins>=30);
    assert.equal(result.itemsEarned.some(i=>i.id==='pinap_berry'),mins>=120);
  }
});
test('Workout shares training across fit party members and can still focus on one',()=>{
  for(const shareXP of [true,false]){
    const save=PokeEco.Storage.createDefaultSave();
    save.party=[25,7,1].map(id=>Ecology.createStarterPokemon(id,{}));
    save.party[2].hp=0;
    const result=PokeEco.IdleModes.resolveSession({modeId:'gym_workout',claimedMs:900000,config:{shareXP,trainUid:save.party[0].uid}},null,{},save);
    assert.equal(result.xpSummary.length,shareXP?2:1);
    assert.match(result.xpSummary[0],shareXP?/85 XP/:/120 XP/);
  }
});
test('Long trails expand capacity and keep a locally eligible rare discovery',()=>{
  const env={lat:40,lon:1,biome:'forest',osmTags:['forest'],time:'day',weather:'clear',tempC:20};
  for(const meters of [3000,5000,10000,21000]){
    const s=PokeEco.Storage.createDefaultSave();
    s.party=[Ecology.createStarterPokemon(25,{})];s.journey={count:8};
    const walk={meters,finished:Date.UTC(2026,5,9),checkpoints:3,points:[env,env,env]};
    const found=PokeEco.IdleModes.resolveSession({modeId:'trail_hike',startCoords:env,startEnvSnapshot:env,walk},env,env,s).manualEncounters;
    assert.ok(found.length>0&&found.length<=Math.min(meters/1000,12));
    assert.equal(found.length,new Set(found.map(x=>x.speciesId)).size);
    assert.ok(found.every(x=>x.routeIndex>=0&&x.routeIndex<3));
    assert.equal(found.some(x=>x.trailRare&&x.spawnPercent<=.5),meters>=10000);
  }
});

test('AI Heal uses a matching medicine before Full Heal, even at full HP',()=>{
  for(const [status,id] of Object.entries({PSN:'antidote',SLP:'awakening',PAR:'paralyze_heal',BRN:'burn_heal',FRZ:'ice_heal'})){
    const mon={hp:50,maxHp:50,status},bag={[id]:1,full_heal:1};
    assert.equal(Combat.chooseAiHealingItem(mon,bag),id);
    assert.equal(Combat.useMedicine(mon,Data.ITEMS[id],bag),true);
    assert.equal(mon.status,null);
    assert.equal(bag[id],0);
    assert.equal(Combat.chooseAiHealingItem(mon,bag),null);
    mon.status=status;
    assert.equal(Combat.chooseAiHealingItem(mon,bag),'full_heal');
  }
});

test('Gym Leader medicines are finite, per battle, and restricted to later leaders',()=>{
  for(const index of [0,1,2,3,4,5,6,7]){
    assert.deepEqual(Combat.leaderSupplies({index,final:false}),{});
    const match={index,final:true};
    const bag=Combat.leaderSupplies(match);
    assert.deepEqual(bag,index<3?{}:index<6?{super_potion:1}:{hyper_potion:2});
    assert.notEqual(bag,Combat.leaderSupplies(match));
  }
});

test('Blocked moves, misses and status interruptions have distinct combat cues',()=>{
  const unit=id=>Combat.createBattleUnit(Combat.createWildBattleMon({speciesId:id,level:20}),true);
  const run=(a,d,id)=>{
    const fx={};
    Combat.executeSingleAction(a,d,{id,pp:5},fx);
    return fx;
  };
  const random=Math.random;
  try{
    Math.random=()=>.1;
    const a=unit(25),d=unit(27);
    const hp=d.mon.hp;
    assert.equal(run(a,d,'thunder_shock').blocked,true);
    assert.equal(d.mon.hp,hp);
    d.mon.ability='Soundproof';
    assert.equal(run(a,d,'growl').blocked,true);
    d.mon.ability='Clear Body';
    assert.equal(run(a,d,'growl').blocked,true);
    assert.equal(run(a,d,'tackle').blocked,undefined);
    Math.random=()=>.999;
    const miss=run(a,d,'sing');
    assert.equal(miss.miss,true);
    assert.equal(miss.blocked,undefined);
    a.mon.status='FRZ';
    assert.equal(run(a,d,'tackle').stoppedBy,'frz');
    a.mon.status='SLP';a.sleepTurns=2;
    assert.equal(run(a,d,'tackle').stoppedBy,'slp');
    Math.random=()=>.1;
    a.mon.status='PAR';
    assert.equal(run(a,d,'tackle').stoppedBy,'par');
    a.mon.status=null;a.confusion=3;
    assert.equal(run(a,d,'tackle').stoppedBy,'confusion');
  }finally{Math.random=random}
});

test('Coincident pins separate without changing projections or moving fixed anchors',()=>{
  const resolve=PokeEco.FieldRules.separatePins;
  const a={x:32,y:17,r:16},b={...a},far={x:200,y:20,r:16};
  resolve([a,far,b]);
  assert.deepEqual([a.dx,b.dx,far.dx,a.x,b.x],[-16,16,0,32,32]);
  a.fixed=true;
  resolve([a,b]);
  assert.deepEqual([a.dx,b.dx],[0,32]);
  b.y+=50;
  resolve([a,b]);
  assert.equal(b.dx,0);
  assert.equal(b.dy,0);
});

test('Partner errands ease into and out of the same one-second run',()=>{
  const {advance,easeTravel}=PokeEco.PartnerMotion;
  const player={lat:0,lon:0};
  let mon={lat:10/111320,lon:0};
  const task={lat:40.38/111320,lon:0,reach:2.38,leg:{}};
  const steps=[];
  for(let n=1;n<=10;n++){
    const next=advance(mon,player,100,task);
    steps.push((next.lat-mon.lat)*111320);
    mon=next;
    assert.ok(Math.abs(mon.lat*111320-10-28*easeTravel(n/10))<.001);
  }
  assert.ok(steps[0]<steps[4]&&steps[9]<steps[5]);
  assert.ok(Math.abs(mon.lat*111320-38)<.001);
});

test('Catch combo boosts eligible species progressively up to 20, never creating a missing row',()=>{
  const opts={badges:3,biome:'city',weather:'clear',time:'day',osmTags:[],lat:45,lon:0};
  const get=(count,id=19)=>Ecology.computeSpawnTable({...opts,catchCombo:{activeSpeciesId:id,count}},new Date('2026-06-04T12:00Z')).rows;
  const chance=n=>row(get(n),19).percent;
  assert.ok(chance(0)<chance(1)&&chance(1)<chance(2)&&chance(2)<chance(20));
  assert.equal(chance(20),chance(100));
  assert.equal(Ecology.comboWeight(10),1.5);
  assert.equal(Ecology.comboWeight(20),2);
  assert.equal(row(get(20,150),150),undefined);
  assert.equal(row(get(20,150),19).percent,chance(0));
});

test('Throw timing preview uses the same capture bonuses, precision berry and caps',()=>{
  const timing=(scale,berry=null,ball='poke_ball',base=.2)=>
    Ecology.timedCatchChance(base,ball,berry,Ecology.throwQuality(scale,ball));
  assert.deepEqual([1,.85,.6,.34].map(x=>Math.round(100*timing(x))),[20,23,28,35]);
  assert.equal(Math.round(100*timing(.34,'aim_berry')),91);
  assert.equal(timing(.34,null,'poke_ball',.8),.99);
  assert.equal(timing(1,null,'master_ball'),1);
});

test('A charging Pokémon stays inside challenge range but off the player after GPS overlap',()=>{
  const {charge,keepChargeGap}=PokeEco.FieldRules;
  const player={lat:40.77,lon:-73.97},s={...player,headingRad:Math.PI/2};
  const distance=()=>WorldApi.haversineMeters(s.lat,s.lon,player.lat,player.lon);
  assert.ok(keepChargeGap(s,player));
  assert.ok(s.lon<player.lon);
  assert.ok(Math.abs(distance()-charge.stop)<.02);
  assert.ok(distance()<charge.range);
  assert.equal(keepChargeGap(s,player),false);
  s.lat=player.lat+0.0001;
  assert.equal(keepChargeGap(s,player),false);
  assert.ok(distance()>charge.range);
  s.lat=player.lat+1/111320;s.lon=player.lon;
  assert.ok(keepChargeGap(s,player));
  assert.ok(s.lat>player.lat);
  assert.ok(Math.abs(distance()-charge.stop)<.02);
});
