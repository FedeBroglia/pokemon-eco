const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const name of [
  'data/pokeapi_bundle', 'data/regions', 'data/gen1', 'data/combatData', 'data/skyCalendar',
  'engine/storage', 'engine/missions', 'engine/combat', 'engine/worldApi', 'engine/fieldRules', 'engine/ecology'
]) require('../js/' + name);

const { Data, Ecology } = PokeEco;
const family = id => Ecology.evolutionFamily(Data.SPECIES_BY_ID[id]);

test('Dex shows the complete Eevee family even when opened from a branch', () => {
  const rows = family(134);
  assert.deepEqual(rows.map(row => row.species.id), [133, 134, 135, 136, 196, 197]);
  assert.ok(rows[0].routes.some(route => route.includes('Water Stone') && route.includes('Lv. 16')));
  assert.ok(rows[0].routes.some(route => route.includes('High friendship')));
  assert.deepEqual(rows, family(133));
});

test('Dex orders later-generation babies first and has no unrelated species', () => {
  assert.deepEqual(family(26).map(row => row.species.id), [172, 25, 26]);
  assert.deepEqual(family(132).map(row => row.species.id), [132]);
});

test('Breakouts always wake sleeping Pokémon. Passive wake checks respect the 5% boundary and leave freeze intact',()=>{
  const {wakeDuringCapture}=PokeEco.Combat;
  const mon={status:'SLP'};
  assert.equal(wakeDuringCapture(mon,false,()=>.05),false);
  assert.equal(wakeDuringCapture(mon,false,()=>.049),true);
  assert.equal(mon.status,null);
  mon.status='SLP';
  assert.equal(wakeDuringCapture(mon,true,()=>1),true);
  mon.status='FRZ';
  assert.equal(wakeDuringCapture(mon,true),false);
  assert.equal(mon.status,'FRZ');
});
