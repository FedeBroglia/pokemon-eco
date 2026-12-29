// Keep type names in save data, search, native options and accessible image labels.
(function (P) {
  'use strict';
  // Fill, top edge and optional short label. Game data retains full names.
  const types={
    Normal:['#acac7b','#dedec5'],Fire:['#f68331','#ffd531'],Water:['#6a94f6','#9cdede'],
    Grass:['#7bcd52','#c5ff62'],Electric:['#ffd531','#ffff7b','ELECTR'],Ice:['#9cdede','#d5ffee'],
    Fighting:['#c53129','#f68331','FIGHT'],Poison:['#a441a4','#de83bd'],Ground:['#e6c56a','#ffff7b'],
    Flying:['#ac94f6','#cdc5ff'],Psychic:['#ff5a8b','#ff9cbd','PSYCH'],Bug:['#acbd20','#dee631'],
    Rock:['#bda439','#e6c56a'],Ghost:['#735a9c','#ac94f6'],Dragon:['#7339ff','#bda4ff'],
    Dark:['#735a4a','#acac7b'],Steel:['#bdbdd5','#dedec5'],Fairy:['#e779ac','#ffb9d9']
  };
  const conditions={
    BRN:['#e67352','#ffad84','Burn'],FRZ:['#8bb4e6','#c1e9ff','Freeze'],
    PAR:['#bdbd18','#eff257','Paralysis'],PSN:['#c562c5','#f09ae8','Poison'],
    SLP:['#a4a48b','#dadac4','Sleep']
  };
  const all=Object.keys(types).join('|');
  // Recognize explicit type references, including lists, without touching
  // names such as Bug Catcher, Water Stone or Fire Blast.
  const mention = new RegExp('\\b('+all+')(?=(?:(?:, | and | or | / )(?:'+all+'))*(?:-| )(?:types?|species|Pokémon)\\b)', 'g');

  function tag(label,title,palette,kind){
    const node=document.createElement('span');
    node.className='eco-tag '+kind;
    node.style.setProperty('--tag-fill',palette[0]);
    node.style.setProperty('--tag-light',palette[1]);
    node.title=title;
    node.setAttribute('role','img');
    node.setAttribute('aria-label',title);
    node.textContent=label;
    return node;
  }
  function icon(name){
    if(!Object.hasOwn(types,name))return document.createTextNode(name);
    const palette=types[name];
    return tag(palette[2]||name.toUpperCase(),name,palette,'eco-type');
  }
  function status(code){
    if(!Object.hasOwn(conditions,code))return document.createTextNode(code||'');
    const palette=conditions[code];
    return tag(code,palette[2],palette,'eco-condition');
  }
  const cache = new Map();
  function html(names) {
    return names.map(name => {
      if (!cache.has(name)) {
        const span = document.createElement('span');
        span.append(icon(name));
        cache.set(name,span.innerHTML);
      }
      return cache.get(name);
    }).join(' ');
  }
  function inText(node) {
    const text = node.textContent;
    let end = 0;
    const parts = [];
    for (const match of text.matchAll(mention)) {
      parts.push(text.slice(end,match.index),icon(match[0]));
      end = match.index + match[0].length;
    }
    if (end) node.replaceChildren(...parts,text.slice(end));
    return node;
  }
  P.TypeIcons = {icon,html,inText,status};
})(window.PokeEco);
