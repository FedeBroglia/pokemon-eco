// Node 22+. From the project root run node tools/import-assets.cjs "<Downloaded assets>"
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { crc32 } = require('node:zlib');
const assert = require('node:assert/strict');
if (!process.argv[2]) throw Error('Supply the Downloaded assets folder');
const root = path.resolve(process.argv[2]);
process.chdir(path.resolve(__dirname, '..'));
global.window = global;
for (const mod of ['data/pokeapi_bundle','data/regions','data/gen1','data/pmd_anims_bundle','engine/pmdSprites'])
  require('../js/' + mod);
const { Data, PmdSprites } = PokeEco;
const sprites = root+'/pokeapi-selected/sprites';
const battle = sprites+'/pokemon/versions/generation-v/black-white/animated/';
const pmd = root+'/pmd-sprites';
const items = root+'/firered-textures/graphics/items';
const read = file => fs.readFileSync(file,'utf8').trim().replace(/\r/g,'');
function put(dest, bytes) {
  fs.mkdirSync(path.dirname(dest), { recursive:true });
  fs.writeFileSync(dest, bytes);
}

// The supplied static PNG set has no shiny folder. Keep the first encoded frame
// of the corresponding shiny GIF for motionless catches and compact portraits.
function firstFrame(gif) {
  assert.match(gif.toString('ascii',0,6), /^GIF8[79]a$/);
  const table = flag => flag & 128 ? 3 * (2 << (flag & 7)) : 0;
  let i = 13 + table(gif[10]);
  while (i < gif.length) {
    const block = gif[i++];
    if (block === 0x21) i++; // extension label
    else if (block === 0x2c) i += 10 + table(gif[i+8]); // descriptor, palette and LZW code size
    else throw Error('Unexpected GIF block '+block);
    while (gif[i]) i += 1 + gif[i];
    i++;
    if (block === 0x2c) return Buffer.concat([gif.subarray(0,i),Buffer.from([0x3b])]);
  }
  throw Error('Missing GIF frame');
}

const artists = new Map(read(pmd+'/credit_names.txt').split('\n').slice(1).map(row => {
  const [name,key,contact] = row.split('\t');
  return [key, [name || key, /^https?:/.test(contact) ? contact : ''].filter(Boolean).join(' ')];
}));
const credits = ['PMDCollab / SpriteCollab, https://github.com/PMDCollab/SpriteCollab',
  'Unmodified field sheets. CC BY-NC 4.0. See LICENSE.md.',''];
let sheets = 0;
const forms = ['sunny','rainy','snowy'];
for (const {id} of [...Data.SPECIES_LIST, ...forms.map((_,i)=>({id:'0351/000'+(i+1)}))]) {
  const form = typeof id === 'string';
  const fileId = form ? '351-'+forms[Number(id.slice(-1))-1] : id;
  if (!form) for (const variant of ['legacy','latest']) {
    const file = variant+'/'+id+'.ogg';
    put('assets/cries/'+file,fs.readFileSync(root+'/pokemon-cries/cries/pokemon/'+file));
  }
  const poses = [['Walk'],['Idle'],['Sleep'],['Eat','Idle','Walk'],['Hop','Idle','Walk'],['Sleep','EventSleep','Idle','Walk']];
  if (PmdSprites.OVERHEAD_FLIGHT_ANIMS[id]) poses.push(PmdSprites.OVERHEAD_FLIGHT_ANIMS[id]);
  for (const shiny of [false,true]) {
    for (const back of [false,true]) {
      const file = (back ? 'back/' : '') + (shiny ? 'shiny/' : '') + fileId+'.gif';
      const gif = fs.readFileSync(battle+file);
      put('assets/battle/'+file,gif);
      if (!back && !form) put(Data.getFallbackSpriteUrl(id,shiny), shiny ? firstFrame(gif) :
        fs.readFileSync(sprites+'/pokemon/'+id+'.png'));
    }
    const dir = String(id).padStart(4,'0') + (shiny ? (form ? '/0001' : '/0000/0001') : '');
    const source = pmd+'/sprite/'+dir;
    const names = new Set();
    for (const prefs of poses) {
      const spec = PmdSprites.resolveAnimSpec(id,prefs,shiny);
      const name = spec.fileAnimName;
      if (names.has(name)) continue;
      const file = dir+'/'+name+'-Anim.png';
      const bytes = fs.readFileSync(pmd+'/sprite/'+file);
      assert.equal(bytes.readUInt32BE(16),spec.w*spec.durations.length,file);
      assert.equal(bytes.readUInt32BE(20)%spec.h,0,file);
      put('assets/ground/'+file,bytes);
      names.add(name);
      sheets++;
    }
    const authors = read(source+'/credits.txt').split('\n').map(row=>row.split('\t')[1]).filter(Boolean);
    credits.push(dir+'  '+[...new Set(authors.map(key=>artists.get(key)||key))].join(', '));
  }
}
put('assets/ground/CREDITS.txt',credits.join('\n')+'\n');
for (const [source,dest] of [['pmd-sprites/LICENSE.md','ground/LICENSE.md'],
  ['pokeapi-selected/LICENCE.txt','battle/LICENCE.txt'],['pokemon-cries/LICENSE','cries/LICENSE']]) {
  put('assets/'+dest,read(root+'/'+source)+'\n');
}

for (const name of ['helix-fossil','root-fossil','claw-fossil'])
  put('assets/specimens/'+name.replaceAll('-','_')+'.png',fs.readFileSync(sprites+'/items/underground/'+name+'.png'));
for (const name of ['unown-report','stone-plate','devon-scope'])
  put('assets/items/'+name.replaceAll('-','_')+'.png',fs.readFileSync(sprites+'/items/'+name+'.png'));

// FireRed reuses a few indexed sheets with different palettes for each item.
// Preserve the supplied artwork, transparency and compressed pixel data.
const shared = { super_potion:'large_potion', hyper_potion:'large_potion', max_potion:'large_potion',
  awakening:'status_heal', paralyze_heal:'status_heal', super_repel:'repel' };
function fireRed(id) {
  const bytes = fs.readFileSync(items+'/icons/'+(shared[id]||id)+'.png');
  if (!shared[id]) return bytes;
  const palette = Buffer.from(read(items+'/icon_palettes/'+id+'.pal').split('\n').slice(3)
    .flatMap(line => line.trim().split(/\s+/).map(Number)));
  const offset = bytes.indexOf('PLTE');
  assert.equal(bytes.readUInt32BE(offset-4),palette.length,id);
  palette.copy(bytes,offset+4);
  bytes.writeUInt32BE(crc32(bytes.subarray(offset,offset+4+palette.length)),offset+4+palette.length);
  return bytes;
}
function transparentSheet(file) {
  // Palette entry zero is transparent on GBA. The raw indexed sheet
  // omits tRNS, so declare it without re-encoding any pixel data.
  let png = fs.readFileSync(file);
  assert.equal(png[25],3);
  if (!png.includes('tRNS')) {
    const alpha = Buffer.alloc(13);
    alpha.writeUInt32BE(1);
    alpha.write('tRNS',4);
    alpha.writeUInt32BE(crc32(alpha.subarray(4,9)),9);
    const palette = png.indexOf('PLTE');
    const end = palette + png.readUInt32BE(palette-4) + 8;
    png = Buffer.concat([png.subarray(0,end),alpha,png.subarray(end)]);
  }
  return png;
}
const garden = root+'/ruby-sapphire-assets/graphics/object_events/pics/berry_trees/';
for (const name of ['razz','sprout','dirt_pile']) {
  put('assets/field/'+name+'.png',transparentSheet(garden+name+'.png'));
}

// Pinap shares the Iapapa sheet in RSE. Use frame 4 for ripe fruit.
const gfx = root+'/ruby-sapphire-assets/graphics/';
for (const [id,source] of Object.entries({
  pinap_tree:'object_events/pics/berry_trees/iapapa',
  breakable_rock:'object_events/pics/misc/breakable_rock',
  cuttable_tree:'object_events/pics/misc/cuttable_tree',
  cut_grass:'field_effect_objects/pics/cut_grass',
  dust:'field_effect_objects/pics/dust'
})) put('assets/field/'+id+'.png',transparentSheet(gfx+source+'.png'));
for(const name of ['swimmer_m','hiker','picnicker','camper','man_5'])
  put('assets/field/'+name+'.png',transparentSheet(gfx+'object_events/pics/people/'+name+'.png'));

// FireRed encounter foregrounds. Each 32 x 14 layout references 8 px tiles
// in the matching indexed PNG. Keep the original tiles and flip flags intact.
const terrain = {};
for (const name of ['grass','longgrass','water','pond','sand','mountain','cave']) {
  const base = root+'/firered-textures/graphics/battle_terrain/'+name+'/anim.';
  const png = transparentSheet(base+'png');
  const layout = fs.readFileSync(base+'bin');
  assert.equal(layout.length,32*14*2);
  const tiles = png.readUInt32BE(16)*png.readUInt32BE(20)/64;
  for (let i=0;i<layout.length;i+=2) assert.ok((layout.readUInt16LE(i)&1023)<tiles);
  terrain[name] = {image:'data:image/png;base64,'+png.toString('base64'),layout:layout.toString('base64')};
}
put('js/data/encounterTerrain.js','// Generated by tools/import-assets.cjs\nwindow.PokeEco.EncounterTerrain = '+
    JSON.stringify(terrain,null,2)+';\n');

// Where an activity or local recipe lacks dedicated art, use the supplied
// equipment, case or incense with the closest meaning.
const aliases = { poffin:'poffin_case', floral_bait:'rose_incense', tidal_bait:'wave_incense', lunar_incense:'odd_incense',
  silver_berry:'bluk_berry', golden_berry:'sitrus_berry', seashell:'shoal_shell',
  fishing_lure:'poke_ball', fishing_lure_pack:'super_lure', honey_lure:'honey' };
const icons = {};
const fieldIcons = ['forage_bag','loot_sack','rule_book','tea','power_weight','town_map',
  'scanner','air_mail','coin_case','power_anklet','vs_seeker','silph_scope'];
for (const key of [...Object.keys(Data.ITEMS), ...Data.TREASURES.map(t=>t.id), ...fieldIcons]) {
  const id = aliases[key] || key;
  const other = sprites+'/items/'+id.replaceAll('_','-')+'.png';
  const dest = 'assets/items/'+id+'.png';
  if (shared[id] || fs.existsSync(items+'/icons/'+id+'.png')) put(dest,fireRed(id));
  else if (fs.existsSync(other)) put(dest,fs.readFileSync(other));
  else continue; // Keep existing art for game-specific items without a supplied icon.
  icons[key] = dest;
}
put('js/data/localItems.js', '// Generated by tools/import-assets.cjs\nwindow.PokeEco.LocalItemIcons = '+
    JSON.stringify(icons,null,2)+';\n');
console.log(Data.SPECIES_LIST.length+' species, '+sheets+' field sheets, '+Object.keys(icons).length+' item icons');
console.log('Existing custom or fallback icons:',Object.keys(Data.ITEMS).filter(id=>!icons[id]).join(', '));
