// Keep type names in save data, search, native options and accessible image labels.
(function (P) {
  'use strict';
  const supported = new Set('Normal Fire Water Grass Electric Ice Fighting Poison Ground Flying Psychic Bug Rock Ghost Dragon Dark Steel'.split(' '));
  const all = [...supported,'Fairy'].join('|');
  // Recognize explicit type references, including lists, without touching
  // names such as Bug Catcher, Water Stone or Fire Blast.
  const mention = new RegExp('\\b('+all+')(?=(?:(?:, | and | or | / )(?:'+all+'))*(?:-| )(?:types?|species|Pokémon)\\b)', 'g');

  function icon(name) {
    if(name==='Fairy'){
      // The supplied type sheet predates Fairy.
      const tag=document.createElement('span');
      tag.className='type-fairy-label';tag.textContent=name;
      return tag;
    }
    if (!supported.has(name)) return document.createTextNode(name);
    const image = document.createElement('img');
    image.className = 'type-icon';
    image.alt = image.title = name;
    const key = name === 'Fighting' ? 'fight' : name.toLowerCase();
    image.src = 'assets/field/type-' + key + '.png';
    return image;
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
  P.TypeIcons = {icon,html,inText};
})(window.PokeEco);
