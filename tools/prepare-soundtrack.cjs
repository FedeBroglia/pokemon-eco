// node tools/prepare-soundtrack.cjs [directory containing the locally prepared MP3s]
const fs = require('node:fs');
const path = require('node:path');
global.window = {};
require('../js/data/musicMap.js');
const source = path.resolve(process.argv[2] || path.join(__dirname,'../public/assets/music'));
const target = path.resolve(__dirname, '../assets/audio/music');
const manifest = JSON.parse(fs.readFileSync(path.join(source,'loop-points.json'),'utf8'));
const files = new Set(Object.values(window.PokeEco.musicMap).flatMap(s => s.tracks.map(t => t.file).filter(Boolean)));
for (const song of window.PokeEco.reservedMusic) files.add(song.file);
const selected = {};
for (const file of [...files].sort()) {
  if (!manifest[file] || !file.endsWith('.mp3') || file !== path.basename(file)) throw Error('Check track ' + file);
  fs.accessSync(path.join(source,file));
  selected[file] = manifest[file];
}
fs.mkdirSync(target, {recursive:true});
for (const file of files) fs.copyFileSync(path.join(source,file),path.join(target,file));
fs.writeFileSync(path.join(target,'loop-points.json'), JSON.stringify(selected,null,2)+'\n');
console.log(files.size + ' selected recordings prepared');
