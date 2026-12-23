/* ==========================================================================
 * Pokémon Eco — FireRed GBA Visual Assets & OpenStreetMap Vector Style
 * 1. Authentic Pokémon FireRed / LeafGreen (GBA) OpenStreetMap Vector Style
 *    powered by OpenFreeMap (100% OSM detail, free, zero API key, CORS *).
 * 2. Crisp Pixel-Art Sprites rendered natively on offscreen canvases:
 *    - Red (Player): 4-direction × 3-frame animated GBA walking sprite
 *    - 8 Interactive Field Move World Assets:
 *      Headbutt Tree, Cut Bush, Rock Smash Boulder, Water Ripples (animated),
 *      Overworld Item Poké Ball, Berry Trees (Razz & Pinap + Soil/Sprout/Flower),
 *      Dig Dirt Patch, and Sweet Scent Pollen Clouds (animated).
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  // --- 1. Pokémon FireRed GBA OpenStreetMap Vector Style (+ Optional AWS Terrarium 3D Hills + Subtle Physical Height Palette!) ---
  function createFireRedMapStyle(timeOfDay, enableTerrain, elevationM) {
    const t = timeOfDay || 'day';
    const elev = typeof elevationM === 'number' ? elevationM : 0;
    // Subtle physical-map elevation gradient: lowland lush green -> highland olive -> rocky tan -> alpine slate!
    const bgColor = elev >= 2600 ? '#b6b0a2'
      : elev >= 1600 ? '#a8b082'
      : elev >= 800 ? '#92be70'
      : '#88d068';
    const urbanColor = elev >= 2600 ? '#c4beb2'
      : elev >= 1600 ? '#b8be94'
      : elev >= 800 ? '#a4c882'
      : '#a0d878';
    const skyColors = t === 'night'
      ? { sky: '#0f172a', horizon: '#1e293b', fog: '#1e293b' }
      : (t === 'dusk' || t === 'dawn')
        ? { sky: '#f97316', horizon: '#fed7aa', fog: '#fed7aa' }
        : { sky: '#38bdf8', horizon: '#bae6fd', fog: '#bae6fd' };

    const sources = {
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet'
      }
    };
    if (enableTerrain) {
      sources.terrarium = {
        type: 'raster-dem',
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 14
      };
    }

    const styleObj = {
      version: 8,
      name: 'Pokemon FireRed GBA (OpenStreetMap)',
      // Leave WebGL sky transparent so #sky-backdrop (z:0) and .sky-celestial-canvas (z:5 — Stars, Sun, Moon, 3D Clouds)
      // render cleanly BEHIND the 3D ground plane, 3D terrain hills, 3D buildings, and all sprites!
      sources: sources,
      layers: [
        // Base Kanto Route Grass (subtle physical-map elevation tint!)
        {
          id: 'fr-background',
          type: 'background',
          paint: { 'background-color': bgColor }
        },
        // Urban / Town Ground (Pallet / Cerulean / Celadon turf)
        {
          id: 'fr-landuse-urban',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landuse',
          filter: ['in', 'class', 'residential', 'suburb', 'neighbourhood', 'quarter'],
          paint: { 'fill-color': urbanColor }
        },
        {
          id: 'fr-landuse-plaza',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landuse',
          filter: ['in', 'class', 'commercial', 'retail', 'industrial', 'school', 'university', 'hospital', 'railway'],
          paint: { 'fill-color': '#d0ccb8' }
        },
        // Landcover: Grass, Viridian Woods, Sand, Wetland, Ice, Rock
        {
          id: 'fr-landcover-grass',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landcover',
          filter: ['in', 'class', 'grass', 'meadow'],
          paint: { 'fill-color': '#68c050' }
        },
        {
          id: 'fr-park',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'park',
          paint: { 'fill-color': '#58b048', 'fill-outline-color': '#307828' }
        },
        {
          id: 'fr-landuse-park',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landuse',
          filter: ['in', 'class', 'park', 'garden', 'nature_reserve', 'recreation_ground', 'golf_course', 'golf'],
          paint: { 'fill-color': '#58b048', 'fill-outline-color': '#307828' }
        },
        // Draw maintained grounds above broad park and meadow polygons.
        ...[
          ['cemetery',['cemetery'],'#789870'],
          ['farmland',['farmland','orchard','vineyard'],'#c8d868'],
          ['pitch',['pitch','stadium','playground','track','sports_centre','recreation_ground','golf_course','golf'],'#589b55']
        ].map(([kind,classes,color])=>({
          id:'fr-landuse-'+kind,type:'fill',source:'openmaptiles','source-layer':'landuse',
          filter:['in','class',...classes],paint:{'fill-color':color}
        })),
        {
          id: 'fr-landcover-wood',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landcover',
          filter: ['==', 'class', 'wood'],
          paint: { 'fill-color': '#388838', 'fill-outline-color': '#205820' }
        },
        {
          id: 'fr-landcover-wetland',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landcover',
          filter: ['==', 'class', 'wetland'],
          paint: { 'fill-color': '#509878' }
        },
        {
          id: 'fr-landcover-sand',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landcover',
          filter: ['==', 'class', 'sand'],
          paint: { 'fill-color': '#f0d888', 'fill-outline-color': '#c8a858' }
        },
        {
          id: 'fr-landcover-rock',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landcover',
          filter: ['==', 'class', 'rock'],
          paint: { 'fill-color': '#a89070' }
        },
        {
          id: 'fr-landcover-ice',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landcover',
          filter: ['==', 'class', 'ice'],
          paint: { 'fill-color': '#d8f4ff', 'fill-outline-color': '#88c8e8' }
        },
        // A plain base keeps water queries and the map working while the atlas loads.
        {id:'fr-water',type:'fill',source:'openmaptiles','source-layer':'water',
          paint:{'fill-color':'#4898f8'}},
        ...Object.entries({
          lake:['!in','class','ocean','sea','river','canal','pond','basin'],
          ocean:['in','class','ocean','sea'],
          river:['in','class','river','canal'],
          pond:['in','class','pond','basin']
        }).map(([kind,filter])=>({
          id:'fr-waves-'+kind,type:'fill',source:'openmaptiles','source-layer':'water',
          filter,paint:{'fill-antialias':false,'fill-opacity':0.98}
        })),
        {id:'fr-water-shore',type:'line',source:'openmaptiles','source-layer':'water',
          layout:{'line-cap':'butt','line-join':'bevel'},
          paint:{'line-color':'#f2fdff','line-opacity':.75,
            'line-width':['interpolate',['linear'],['zoom'],13,2,17,5,20,8]}},
        {
          id: 'fr-waterway',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'waterway',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#4898f8',
            'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2, 16, 7]
          }
        },
        // Aeroways
        {
          id: 'fr-aeroway',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'aeroway',
          paint: { 'fill-color': '#c0bcb0' }
        },
        // Footways & Route Dirt Paths (FireRed Route 1 Sandy Tan!)
        {
          id: 'fr-path-casing',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          filter: ['all', ['!=', 'brunnel', 'bridge'], ['in', 'class', 'path', 'track']],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#a88850',
            'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 17, 7]
          }
        },
        {
          id: 'fr-path-fill',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          filter: ['all', ['!=', 'brunnel', 'bridge'], ['in', 'class', 'path', 'track']],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#ecd498',
            'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1.2, 17, 4.8]
          }
        },
        // Town & Route Roads (Crisp Kanto Stone/Cobble with Pixel Borders)
        {
          id: 'fr-road-casing',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          filter: ['all', ['!=', 'brunnel', 'bridge'], ['in', 'class', 'service', 'minor', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway']],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#686058',
            'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2.5, 16, 12, 18, 22]
          }
        },
        {
          id: 'fr-road-minor',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          filter: ['all', ['!=', 'brunnel', 'bridge'], ['in', 'class', 'service', 'minor', 'tertiary']],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#e8e0c8',
            'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.5, 16, 9, 18, 18]
          }
        },
        {
          id: 'fr-road-major',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          filter: ['all', ['!=', 'brunnel', 'bridge'], ['in', 'class', 'secondary', 'primary', 'trunk', 'motorway']],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#f0e4b8',
            'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2, 16, 10.5, 18, 20]
          }
        },
        // Railways (Classic Kanto Track)
        {
          id: 'fr-rail',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          filter: ['==', 'class', 'rail'],
          paint: {
            'line-color': '#605850',
            'line-width': 2.5,
            'line-dasharray': [2, 2]
          }
        },
        // Bridges (Iconic FireRed Silence Bridge / Cycling Road Warm Planks!)
        {
          id: 'fr-bridge-casing',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          filter: ['==', 'brunnel', 'bridge'],
          layout: { 'line-cap': 'butt', 'line-join': 'round' },
          paint: {
            'line-color': '#603c18',
            'line-width': ['interpolate', ['linear'], ['zoom'], 13, 5, 17, 16]
          }
        },
        {
          id: 'fr-bridge-fill',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'transportation',
          filter: ['==', 'brunnel', 'bridge'],
          layout: { 'line-cap': 'butt', 'line-join': 'round' },
          paint: {
            'line-color': '#e0b868',
            'line-width': ['interpolate', ['linear'], ['zoom'], 13, 3, 17, 12]
          }
        },
        // Buildings: Subtle Footprint + Semi-Transparent 3D FireRed Terracotta Extrusions!
        {
          id: 'fr-building-shadow',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'building',
          paint: {
            'fill-color': '#385830',
            'fill-opacity': 0.30,
            'fill-translate': [2, 2]
          }
        },
        {
          id: 'fr-building',
          type: 'fill-extrusion',
          source: 'openmaptiles',
          'source-layer': 'building',
          paint: {
            'fill-extrusion-color': '#d86858',
            'fill-extrusion-height': buildingHeight(),
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.48,
            'fill-extrusion-vertical-gradient': true
          }
        }
      ]
    };
    if (enableTerrain) {
      // Gentle 0.85x exaggeration keeps mountains readable & prevents extreme peaks from blocking Red!
      styleObj.terrain = { source: 'terrarium', exaggeration: 0.85 };
    }
    return styleObj;
  }

  // --- 2. Pixel-Art Sprite Drawing Helper ---
  // Draws a compact ASCII pixel matrix onto an offscreen canvas and returns a PNG data URL
  const dataUrlCache = {};

  function renderPixelGrid(grid, palette, scale) {
    const s = scale || 2;
    const h = grid.length;
    const w = grid[0].length;
    const c = document.createElement('canvas');
    c.width = w * s;
    c.height = h * s;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < h; y++) {
      const row = grid[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const col = palette[ch];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x * s, y * s, s, s);
      }
    }
    return c.toDataURL('image/png');
  }

  function cachedGrid(key, grid, palette, scale) {
    if (!dataUrlCache[key]) {
      dataUrlCache[key] = renderPixelGrid(grid, palette, scale);
    }
    return dataUrlCache[key];
  }

  // --- 3. FireRed Red (Player) 4-Direction × 3-Frame Animated Pixel Sprite ---
  const RED_PAL = {
    K: '#181818', // dark pixel outline & hair
    R: '#e03028', // FireRed crimson cap & jacket
    r: '#a01818', // dark red shade
    W: '#f8f8f8', // cap white front, collar & sleeve trim
    S: '#f8c898', // skin
    s: '#d89868', // skin shade
    B: '#3868c8', // blue jeans
    b: '#204088', // dark jeans shade
    P: '#905828', // backpack / brown strap
    p: '#603818', // dark brown
    O: 'rgba(0,0,0,0.28)' // shadow
  };

  const RED_SPRITES = {
    down: [
      // stand
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '..KRRWWWWRRK..',
        '..KRRRRRRRRK..',
        '..KKSKKKKSSK..',
        '..KSKSSSKSSK..',
        '..KSSSSSSSSK..',
        '...KWWKKWWK...',
        '..KRRWWWWWRK..',
        '.KSRRRWWRRRSK.',
        '.KSRRRRRRRRSK.',
        '..KrrRRRRrrK..',
        '...KBBBBBBK...',
        '...KBBKBBBK...',
        '...KbbKbbbK...',
        '...KRRKRRRK...',
        '..OOKKKKKKOO..'
      ],
      // walk step 1
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '..KRRWWWWRRK..',
        '..KRRRRRRRRK..',
        '..KKSKKKKSSK..',
        '..KSKSSSKSSK..',
        '..KSSSSSSSSK..',
        '...KWWKKWWK...',
        '..KRRWWWWWRK..',
        '.KSRRRWWRRRSK.',
        '..KRRRRRRRRK..',
        '...KBBBBBBK...',
        '..KBBBK.KBBK..',
        '..KRRRK.KbbK..',
        '..KKKK..KKK...',
        '....OOOOOO....',
        '..............'
      ],
      // walk step 2
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '..KRRWWWWRRK..',
        '..KRRRRRRRRK..',
        '..KKSKKKKSSK..',
        '..KSKSSSKSSK..',
        '..KSSSSSSSSK..',
        '...KWWKKWWK...',
        '..KRRWWWWWRK..',
        '.KSRRRWWRRRSK.',
        '..KRRRRRRRRK..',
        '...KBBBBBBK...',
        '..KBBK.KBBBK..',
        '..KbbK.KRRRK..',
        '...KKK..KKKK..',
        '....OOOOOO....',
        '..............'
      ]
    ],
    up: [
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '..KRRRRRRRRK..',
        '..KrrRRRRrrK..',
        '..KKKKKKKKKK..',
        '..KKKKKKKKKK..',
        '...KKKKKKKK...',
        '..KRRPPPPPRK..',
        '.KRRPPppPPPRK.',
        '.KSRPPppPPPSK.',
        '.KSRPPPPPPPSK.',
        '..KrrRRRRrrK..',
        '...KBBBBBBK...',
        '...KBBKBBBK...',
        '...KbbKbbbK...',
        '...KRRKRRRK...',
        '..OOKKKKKKOO..'
      ],
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '..KRRRRRRRRK..',
        '..KrrRRRRrrK..',
        '..KKKKKKKKKK..',
        '..KKKKKKKKKK..',
        '...KKKKKKKK...',
        '..KRRPPPPPRK..',
        '.KRRPPppPPPRK.',
        '.KSRPPppPPPSK.',
        '..KRPPPPPPPK..',
        '...KBBBBBBK...',
        '..KBBBK.KBBK..',
        '..KRRRK.KbbK..',
        '..KKKK..KKK...',
        '....OOOOOO....',
        '..............'
      ],
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '..KRRRRRRRRK..',
        '..KrrRRRRrrK..',
        '..KKKKKKKKKK..',
        '..KKKKKKKKKK..',
        '...KKKKKKKK...',
        '..KRRPPPPPRK..',
        '.KRRPPppPPPRK.',
        '.KSRPPppPPPSK.',
        '..KRPPPPPPPK..',
        '...KBBBBBBK...',
        '..KBBK.KBBBK..',
        '..KbbK.KRRRK..',
        '...KKK..KKKK..',
        '....OOOOOO....',
        '..............'
      ]
    ],
    left: [
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '.KKWWWRRRRRK..',
        '..KRRRRRRRRK..',
        '...KSSKKKKKK..',
        '..KSKSSKKKK...',
        '...KSSSSKK....',
        '....KWWKPPK...',
        '...KRRRWPPPK..',
        '...KRRRWRPPK..',
        '...KSRRRPPPK..',
        '....KrrRRrK...',
        '....KBBBBK....',
        '....KBBBBK....',
        '....KbbbbK....',
        '...KRRRRK.....',
        '...OOKKKKOO...'
      ],
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '.KKWWWRRRRRK..',
        '..KRRRRRRRRK..',
        '...KSSKKKKKK..',
        '..KSKSSKKKK...',
        '...KSSSSKK....',
        '....KWWKPPK...',
        '...KRRRWPPPK..',
        '..KSRRRWPPPK..',
        '...KRRRRPPPK..',
        '....KBBBBK....',
        '...KBBK.KBBK..',
        '..KRRK..KbbK..',
        '..KKK....KKK..',
        '....OOOOOO....',
        '..............'
      ],
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '.KKWWWRRRRRK..',
        '..KRRRRRRRRK..',
        '...KSSKKKKKK..',
        '..KSKSSKKKK...',
        '...KSSSSKK....',
        '....KWWKPPK...',
        '...KRRRWPPPK..',
        '....KRRWPPPK..',
        '...KRRRSKPPK..',
        '....KBBBBK....',
        '...KBBK.KBBK..',
        '...KbbK.KRRK..',
        '...KKK...KKK..',
        '....OOOOOO....',
        '..............'
      ]
    ],
    right: [
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '..KRRRRRWWWKK.',
        '..KRRRRRRRRK..',
        '..KKKKKKSSK...',
        '...KKKKSSKSK..',
        '....KKSSSSK...',
        '...KPPKWWK....',
        '..KPPPWWRRRK..',
        '..KPPRWRRRK...',
        '..KPPPRRRSK...',
        '...KrRRrrK....',
        '....KBBBBK....',
        '....KBBBBK....',
        '....KbbbbK....',
        '.....KRRRRK...',
        '...OOKKKKOO...'
      ],
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '..KRRRRRWWWKK.',
        '..KRRRRRRRRK..',
        '..KKKKKKSSK...',
        '...KKKKSSKSK..',
        '....KKSSSSK...',
        '...KPPKWWK....',
        '..KPPPWWRRRK..',
        '..KPPPWWRRRSK.',
        '..KPPPRRRRK...',
        '....KBBBBK....',
        '..KBBK.KBBK...',
        '..KbbK..KRRK..',
        '..KKK....KKK..',
        '....OOOOOO....',
        '..............'
      ],
      [
        '....KKKKKK....',
        '...KRRRRRRK...',
        '..KRRRRRWWWKK.',
        '..KRRRRRRRRK..',
        '..KKKKKKSSK...',
        '...KKKKSSKSK..',
        '....KKSSSSK...',
        '...KPPKWWK....',
        '..KPPPWWRRRK..',
        '..KPPPWWRRK...',
        '..KPPKSRRRK...',
        '....KBBBBK....',
        '..KBBK.KBBK...',
        '..KRRK.KbbK...',
        '..KKK...KKK...',
        '....OOOOOO....',
        '..............'
      ]
    ]
  };

  function getRedSpriteUrl(dir, frameIdx) {
    const d = RED_SPRITES[dir] ? dir : 'down';
    const f = frameIdx % RED_SPRITES[d].length;
    return cachedGrid('red_' + d + '_' + f, RED_SPRITES[d][f], RED_PAL, 2);
  }

  // --- 4. All 8 FireRed GBA Interactive World Assets ---
  const WORLD_PAL = {
    K: '#182018', // dark crisp outline
    G: '#389030', // mid forest green
    g: '#206020', // dark green shade
    L: '#70c848', // bright leafy green
    H: '#a0e868', // highlight lime
    T: '#885830', // tree trunk / wood brown
    t: '#583818', // dark brown shade
    D: '#c08848', // soft dirt light
    d: '#906030', // soft dirt dark
    R: '#e03028', // Poké Ball red / Razz berry red
    r: '#a01818', // deep red
    W: '#f8f8f8', // white gleam / foam
    B: '#4898f8', // water blue
    C: '#98e0ff', // water ripple cyan
    A: '#989088', // boulder stone mid
    a: '#686058', // boulder stone dark
    E: '#c8c0b0', // boulder highlight
    Y: '#f8d030', // Pinap gold / pollen gold
    y: '#c89818', // Pinap shade
    P: '#f890b8', // pollen pink
    O: 'rgba(0,0,0,0.28)'
  };

  // 1) Headbutt Tree (FireRed Kanto lush tree)
  const TREE_GRID = [
    '.....KKKKKK.....',
    '...KKHLLLLLKK...',
    '..KHLGGGGGGGLK..',
    '.KHLGGLLLLGGGLK.',
    '.KLGGLHLLHGGLGK.',
    'KLLGGGGGGGGGGLLK',
    'KLGGggGGGGggGGLK',
    'KgGGGGGGGGGGGGgK',
    '.KggGGGGGGGGggK.',
    '..KgggGGGGgggK..',
    '...KKggTTggKK...',
    '.....KTTTTK.....',
    '.....KTttTK.....',
    '.....KTTTTK.....',
    '....OKTttTKO....',
    '...OOOKKKKOOO...'
  ];

  // 3) Rock Smash Cracked Boulder
  const ROCK_GRID = [
    '....KKKKKKKK....',
    '..KKEEEAAAaAKK..',
    '.KEEEAAKAAAAaaK.',
    'KEEAACKKAAAaaaAK',
    'KEAAAKAAAaKaaaAK',
    'KAAaKKAAaKKaaaaK',
    'KAaaAAaKKAAaaaAK',
    '.KaaaKKAAAaaaaK.',
    '..KaaAAAAAAaaK..',
    '...KKKKKKKKKK...',
    '..OOOKKKKKKOOO..'
  ];

  // 4) Overworld Item Poké Ball
  const ITEM_BALL_GRID = [
    '...KKKKKK...',
    '..KRRRRRRK..',
    '.KRRWWRRRRK.',
    '.KRRWWRRRRK.',
    'KRRRRRRRRRRK',
    'KKKKKWWKKKKK',
    'KWWWWKKWWWWK',
    '.KWWWWWWWWK.',
    '.KWWaaaaWWK.',
    '..KKKKKKKK..',
    '..OOKKKKOO..'
  ];

  // 5) Dig Loose Dirt Patch
  const DIG_PATCH_GRID = [
    '....KKKKKKKK....',
    '..KKDDDDDDDDKK..',
    '.KDDdDDDDDDdDDK.',
    'KDDdDDdDDdDDdDDK',
    'KDDDDdDDDDdDDDDK',
    'KddDDDDddDDDDddK',
    '.KdddDDDDDDdddK.',
    '..KKddddddddKK..',
    '....KKKKKKKK....'
  ];

  // 6) Water Ripples (3 animated frames!)
  const RIPPLE_FRAMES = [
    [
      '................',
      '.....CCCCCC.....',
      '...CCWWWWWWCC...',
      '..CWW......WWC..',
      '...CCWWWWWWCC...',
      '.....CCCCCC.....',
      '................'
    ],
    [
      '....CCCCCCCC....',
      '..CCWWWWWWWWCC..',
      '.CWW..CCCC..WWC.',
      'CW...CWWWWC...WC',
      '.CWW..CCCC..WWC.',
      '..CCWWWWWWWWCC..',
      '....CCCCCCCC....'
    ],
    [
      '..CCCCCCCCCCCC..',
      '.CWW........WWC.',
      'CW...CCCCCC...WC',
      'CW..CWW..WWC..WC',
      'CW...CCCCCC...WC',
      '.CWW........WWC.',
      '..CCCCCCCCCCCC..'
    ]
  ];

  // 8) Sweet Scent Pollen Cloud (2 animated frames!)
  const POLLEN_FRAMES = [
    [
      '....YY....PP....',
      '..YYYYY..PPPP...',
      '.YYWWYYYYPPWWPP.',
      '..YYYYPPPPPYY...',
      '....PPPPWWPPP...',
      '..PPYYPPPPYYPP..',
      '...YYYY..YYYY...',
      '.....YY....PP...'
    ],
    [
      '..PP....YY......',
      '.PPPP..YYYYY....',
      'PPWWPPYYWWYYYY..',
      '..YYPPPPPYYYY...',
      '..PPPWWPPPP.....',
      'PPYYPPPPYYPP....',
      '..YYYY..YYYY....',
      '....PP....YY....'
    ]
  ];

  // Rain Puddles (animated raindrop ripples) & Ocean Shoreline Waves (saltwater coasts only!)
  const PUDDLE_PAL = { 'A': '#60a5fa', 'B': '#3b82f6', 'W': '#e0f2fe', 'D': '#1d4ed8' };
  const PUDDLE_FRAMES = [
    [
      '....BBBBBB......',
      '..BBAAAAAABB....',
      '.BAAAWAWAAAAB...',
      '.BAAAWWWAAAAB...',
      '..BBAAAAAABB....',
      '....DDDDDD......'
    ],
    [
      '....BBBBBB......',
      '..BBAAWAAABB....',
      '.BAAWAAAWAAAB...',
      '.BAAAWAWAAAAB...',
      '..BBAAAAAABB....',
      '....DDDDDD......'
    ]
  ];
  const WAVE_PAL = { 'W': '#f0f9ff', 'C': '#bae6fd', 'B': '#38bdf8' };
  const WAVE_FRAMES = [
    [
      '....WWWWWW......',
      '..WWCCCCCCWW....',
      '.WCCBBBBBBCCW...',
      '..BBBBBBBBBB....'
    ],
    [
      '..WWWWWWWWWW....',
      '.WCCCCCCCCCCW...',
      '..BBBBBBBBBB....',
      '................'
    ],
    [
      '................',
      '...WWWWWWWW.....',
      '..WCCCCCCCCW....',
      '...BBBBBBBB.....'
    ]
  ];
  const EXCLAM_PAL = { 'K': '#182018', 'W': '#ffffff', 'R': '#e03028' };
  const EXCLAM_GRID = [
    '..KKKKKKKK..',
    '.KWWWWWWWWK.',
    'KWWWRRWWWWWK',
    'KWWWRRWWWWWK',
    'KWWWRRWWWWWK',
    'KWWWRRWWWWWK',
    'KWWWWWWWWWWK',
    'KWWWRRWWWWWK',
    '.KWWWWWWWWK.',
    '..KKKWWKKK..',
    '....KWWK....',
    '.....KK.....'
  ];

  // Authentic GBA FireRed Poké Center Landmark Building Sprite (Red roof, white Poké Ball emblem, glowing doors)
  const PC_PAL = {
    'K': '#182018', 'R': '#d83028', 'r': '#981818', 'P': '#f86858',
    'W': '#f8f8f0', 'g': '#d0d8e0', 'B': '#3898f8', 'b': '#1858a8', 'Y': '#f8d848'
  };
  const POKE_CENTER_GRID = [
    '....KKKKKKKKKKKKKKKK....',
    '..KKPPPPPPPPPPPPPPPPKK..',
    '.KRRRRRRKKWWWWKKRRRRRRK.',
    'KRRRRRRKWWWRRWWWKRRRRRRK',
    'KRRRRRRKRRKKKKRRKRRRRRRK',
    'KrrrrrrKWWKWWKWWKrrrrrrK',
    'KrrrrrrrKKWWWWKKrrrrrrrK',
    'KKKKKKKKKKKKKKKKKKKKKKKK',
    '.KWWWWWWWWWWWWWWWWWWWWK.',
    '.KWWBBBWKKKKKKKKWBBBWWK.',
    '.KWWBbBWKBBKKBBKWbBBWWK.',
    '.KWWBbBWKBbKKbBKWbBBWWK.',
    '.KWWgGGWKbBKKBbKWGggWWK.',
    '.KWWWWWWKBBKKBBKWWWWWWK.',
    '.KggggggKYYKKYYKggggggK.',
    '.KKKKKKKKKKKKKKKKKKKKKK.'
  ];

  // Original 16px field icons. Inventory keys remain compatible with earlier saves.
  const blukGrid = [
    '...........kkk..','......kk..kglk..','.....klgkkggk...','......kgdggkkk..',
    '....kkkdddggglk.','...kHHbkkbkkkk..','..kHbbbkHbbbk...','..kbbbsbbbbbsk..',
    '...ksskbbsssk...','..kHbbskkkbk....','..kbbbkHbbbsk...','...ksskbbbssk...',
    '....kkbkkssk....','.....kbbskk.....','......ksk.......','.......k........'
  ];
  const sitrusGrid = [
    '.........kk.....','...kkkk.kdk.....','...klggkdkkkk...', '....kggggggglk..',
    '.....kkddkkkk...','....kHHbyyyykk..','...kHHbyyyybysk.','..kHbyyyybbbyyk.',
    '..kbyyybbyybyyk.','..kyyybbyyyyysk.','..kyybyyyybyssk.','...kyyybbbyssk..',
    '....kyyyysssk...','.....kssssk.....','......kkkk......','................'
  ];
  const shellGrid = [
    '......kkkk......','.....kHHHHk.....','....kHHHHbbk....','...kHHHHbyybk...',
    '...kHHHHbyybk...','..kHbbHHHbbbsk..','..kbyybHHHHHsk..','.kHbyybHHHHHssk.',
    '.kHHbbHHHbbHssk.','.kHHHHHHbyybssk.','.kHHHHHHbyybssk.','.ksHbbHHHbbsssk.',
    '..ksyybHHHsssk..','...kbbssssssk...','....kkkkkkkk....','................'
  ];
  function getItemIconUrl(itemId) {
    itemId=({aim_berry:'pinap_berry',chef_bait:'poffin',fishing_lure:'poke_ball',fishing_lure_pack:'poke_ball'})[itemId]||itemId;
    if (PokeEco.LocalItemIcons?.[itemId]) return PokeEco.LocalItemIcons[itemId];
    if (itemId === 'fishing_lure_pack') itemId = 'fishing_lure';
    const leaf = { k: '#342440', H: '#fffce2', g: '#7cc54b', d: '#327741', l: '#d6f889' };
    if (itemId === 'silver_berry') return cachedGrid(itemId, blukGrid,
      { ...leaf, b: '#8084ed', s: '#5348a0' }, 2);
    if (itemId === 'golden_berry') return cachedGrid(itemId, sitrusGrid,
      { ...leaf, y: '#ffd155', b: '#eda142', s: '#b86236' }, 2);
    if (itemId && itemId.startsWith('shell_')) {
      const [b, y] = itemId === 'shell_Large' ? ['#ae5c24','#ffc24b'] :
        itemId === 'shell_Medium' ? ['#375894','#62bbd7'] : ['#327741','#86cc66'];
      return cachedGrid(itemId, shellGrid, { ...leaf, b, y, s: '#c1ac94' }, 2);
    }
    const b = PokeEco.FireRedAssetsBundle;
    if (b && b.items && b.items[itemId]) return b.items[itemId];
    return '';
  }

  function getWorldAssetUrl(kind, subType, frameIdx) {
    const ow = PokeEco.FireRedAssetsBundle && PokeEco.FireRedAssetsBundle.overworld;
    if (kind === 'cut_bush') return seasonalTrees.cut_bush || 'assets/field/cuttable_tree.png';
    if (kind === 'smash_rock' && ow && ow.smash_rock) return ow.smash_rock;
    if (kind === 'item_ball' && ow && ow.item_ball) return ow.item_ball;
    if (kind === 'poke_center') return cachedGrid('ast_poke_center', POKE_CENTER_GRID, PC_PAL, 2);
    if (kind === 'exclam') return cachedGrid('ast_exclam', EXCLAM_GRID, EXCLAM_PAL, 2);
    if (kind === 'rain_puddle') {
      const f = (frameIdx || 0) % PUDDLE_FRAMES.length;
      return cachedGrid('ast_puddle_' + f, PUDDLE_FRAMES[f], PUDDLE_PAL, 2);
    }
    if (kind === 'ocean_wave') {
      const f = (frameIdx || 0) % WAVE_FRAMES.length;
      return cachedGrid('ast_wave_' + f, WAVE_FRAMES[f], WAVE_PAL, 2);
    }
    if (kind === 'headbutt_tree') return seasonalTrees.headbutt_tree || cachedGrid('ast_tree', TREE_GRID, WORLD_PAL, 2);
    if (kind === 'smash_rock') return cachedGrid('ast_rock', ROCK_GRID, WORLD_PAL, 2);
    if (kind === 'item_ball') return cachedGrid('ast_ball', ITEM_BALL_GRID, WORLD_PAL, 2);
    if (kind === 'dig_patch') return cachedGrid('ast_dig', DIG_PATCH_GRID, WORLD_PAL, 2);
    if (kind === 'water_ripple') {
      const f = (frameIdx || 0) % RIPPLE_FRAMES.length;
      return cachedGrid('ast_rip_' + f, RIPPLE_FRAMES[f], WORLD_PAL, 2);
    }
    if (kind === 'pollen_cloud') {
      const f = (frameIdx || 0) % POLLEN_FRAMES.length;
      return cachedGrid('ast_pollen_' + f, POLLEN_FRAMES[f], WORLD_PAL, 2);
    }
    if (kind === 'berry_tree') {
      // Use a leafy, unfruited frame for both crops. The Pinap sheet starts with a bare stalk.
      if (subType === 'soil') return 'assets/field/dirt_pile.png';
      return subType === 'sprout' ? 'assets/field/sprout.png' : 'assets/field/razz.png';
    }
    return cachedGrid('ast_ball', ITEM_BALL_GRID, WORLD_PAL, 2);
  }

  // --- Official pret/pokefirered Red Overworld Sprite Renderer (Normal / Run / Bike / Surf) ---
  const redSheetImgs = {};
  function getOfficialRedSheet(mode) {
    const bundle = PokeEco.RedSpritesBundle;
    if (!bundle || !bundle[mode]) return null;
    if (!redSheetImgs[mode]) {
      const rec = { ready: false, img: new Image(), meta: bundle[mode] };
      rec.img.onload = function () { rec.ready = true; };
      rec.img.src = bundle[mode].dataUrl;
      redSheetImgs[mode] = rec;
    }
    return redSheetImgs[mode];
  }

  function drawOfficialRedSprite(canvas, dir, stepIdx, mode, nowMs, gender, fishingFrame) {
    if (!canvas) return false;
    const useMode = mode || 'normal';
    const isGirl = gender === 'girl';
    const baseKey = useMode === 'surf_fish' ? 'fish' : useMode;
    const sheetKey = isGirl ? ('green_' + baseKey) : baseKey;
    // Have the mounted pose decoded before stepping onto water.
    if(useMode==='normal')getOfficialRedSheet(isGirl?'green_surf':'surf');
    const fallbackKey = isGirl ? 'green_normal' : 'normal';
    const rec = getOfficialRedSheet(sheetKey) || getOfficialRedSheet(baseKey) || getOfficialRedSheet(fallbackKey) || getOfficialRedSheet('normal');
    if (!rec || !rec.ready) return false;

    const ctx = canvas.getContext('2d');
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = false;

    const d = dir || 'down';
    const step = stepIdx || 0; // 0=stand, 1=step1, 2=step2
    const nowT = nowMs || Date.now();
    const bobFrame = Math.floor(nowT / 360) % 2;
    let fw = 16;
    const fh = 32;
    let frameIndex = 0;
    let flipX = false;

    if (useMode === 'surf') {
      // Official FireRed red_surf.png (288x32 = 9 frames of 32x32):
      // 0 & 1 = Facing DOWN, 2 & 3 = Facing UP, 4 & 5 = Facing LEFT (flip horizontally for RIGHT)!
      fw = 32;
      if (d === 'down') frameIndex = 0 + bobFrame;
      else if (d === 'up') frameIndex = 2 + bobFrame;
      else if (d === 'left') frameIndex = 4 + bobFrame;
      else { frameIndex = 4 + bobFrame; flipX = true; }
    } else if (useMode === 'bike') {
      fw = 32;
      if (d === 'down') frameIndex = step === 0 ? 0 : (step === 1 ? 3 : 4);
      else if (d === 'up') frameIndex = step === 0 ? 1 : (step === 1 ? 5 : 6);
      else if (d === 'left') frameIndex = step === 0 ? 2 : (step === 1 ? 7 : 8);
      else { frameIndex = step === 0 ? 2 : (step === 1 ? 7 : 8); flipX = true; }
    } else if (useMode === 'run') {
      fw = 16;
      if (d === 'down') frameIndex = 3 + step;
      else if (d === 'up') frameIndex = 6 + step;
      else if (d === 'left') frameIndex = 9 + step;
      else { frameIndex = 9 + step; flipX = true; }
    } else {
      fw = 16;
      if (d === 'down') frameIndex = step === 0 ? 0 : (step === 1 ? 3 : 4);
      else if (d === 'up') frameIndex = step === 0 ? 1 : (step === 1 ? 5 : 6);
      else if (d === 'left') frameIndex = step === 0 ? 2 : (step === 1 ? 7 : 8);
      else { frameIndex = step === 0 ? 2 : (step === 1 ? 7 : 8); flipX = true; }
    }

    const maxCols = Math.max(1, Math.floor(rec.img.naturalWidth / fw));
    frameIndex = frameIndex % maxCols;

    // Exact INTEGER 2x pixel scale -> 100% crisp GBA pixels! Pulled snugly onto shadow/ground (zero floating gap!)
    const scale = 2;
    const dw = fw * scale;
    const dh = fh * scale;
    const dx = Math.round((cw - dw) / 2);
    const isSurfingAny = useMode === 'surf' || useMode === 'surf_fish';
    const waveBob = isSurfingAny ? Math.round(Math.sin(nowT / 260) * 2) : 0;
    const dy = Math.round(ch - dh - 1 + waveBob);

    if (useMode === 'fish' || useMode === 'surf_fish') {
      fw = 32;
      const fdw = 32 * scale;
      const fdx = Math.round((cw - fdw) / 2);

      // Fishing from the same Surf mount used on the field.
      if (useMode === 'surf_fish') {
        const blobRec = getOfficialRedSheet('surf_blob');
        if (blobRec && blobRec.ready) {
          // surf_blob.png (192x32 = 6 frames of 32x32): 0-1 DOWN, 2-3 UP, 4-5 LEFT (flip for RIGHT)
          const bIdx = (d === 'down' ? 0 : d === 'up' ? 2 : 4) + bobFrame;
          ctx.save();
          if (d === 'right') {
            ctx.translate(cw, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(blobRec.img, bIdx * 32, 0, 32, 32, cw - fdx - fdw, dy, fdw, dh);
          } else {
            ctx.drawImage(blobRec.img, bIdx * 32, 0, 32, 32, fdx, dy, fdw, dh);
          }
          ctx.restore();
        }
      }

      // Official pret/pokefirered red_fish.png (384x32 = 12 frames of 32x32):
      // 0-3 = Facing LEFT (flip for RIGHT), 4-7 = Facing UP, 8-11 = Facing DOWN; frames +2/+3 hold the rod cast!
      const fBase = d === 'down' ? 8 : d === 'up' ? 4 : 0;
      const fMax = Math.max(1, Math.floor(rec.img.naturalWidth / 32));
      const rodAnim = Math.floor(nowT / 420) % 2;
      const fUse = (fBase + (fishingFrame ?? (2 + rodAnim))) % fMax;
      const fishDy = useMode === 'surf_fish' ? (dy - 6) : dy;
      ctx.save();
      if (d === 'right') {
        ctx.translate(cw, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(rec.img, fUse * 32, 0, 32, fh, cw - fdx - fdw, fishDy, fdw, dh);
      } else {
        ctx.drawImage(rec.img, fUse * 32, 0, 32, fh, fdx, fishDy, fdw, dh);
      }
      ctx.restore();
      return true;
    }

    if (useMode !== 'surf') {
      // Crisp 2x2 pixel-art shadow snugly directly beneath Red's shoes!
      const px = 2;
      const rx = useMode === 'bike' ? 8 : 5;
      const ry = 2;
      const gcx = Math.round(cw / (2 * px));
      const gcy = Math.round((ch - 5) / px);
      for (let gy = gcy - ry; gy <= gcy + ry; gy++) {
        for (let gx = gcx - rx; gx <= gcx + rx; gx++) {
          const nd = Math.pow((gx - gcx) / rx, 2) + Math.pow((gy - gcy) / ry, 2);
          if (nd <= 1.0) {
            ctx.fillStyle = nd <= 0.5 ? 'rgba(15, 23, 42, 0.36)' : 'rgba(15, 23, 42, 0.20)';
            ctx.fillRect(gx * px, gy * px, px, px);
          }
        }
      }
    }

    ctx.save();
    if (flipX) {
      ctx.translate(cw, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(rec.img, frameIndex * fw, 0, fw, fh, cw - dx - dw, dy, dw, dh);
    } else {
      ctx.drawImage(rec.img, frameIndex * fw, 0, fw, fh, dx, dy, dw, dh);
    }
    ctx.restore();
    return true;
  }

  // Assemble a larger repeat from the four original 16px grass quadrants.
  // A fixed seed keeps the pattern continuous when panning or reloading.
  function grassPattern(img,size) {
    const c=document.createElement('canvas');
    c.width=c.height=size;
    const ctx=c.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    let seed=579;
    for(let y=0;y<c.height;y+=16) for(let x=0;x<c.width;x+=16) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const variant=seed>>>30;
      ctx.save();
      ctx.translate(x+8,y+8);
      ctx.scale(seed&0x20000?-1:1,1);
      ctx.rotate(((seed>>>24)&3)*Math.PI/2);
      ctx.drawImage(img,(variant%2)*16,(variant>>1)*16,16,16,-8,-8,16,16);
      ctx.restore();
    }
    return ctx.getImageData(0,0,c.width,c.height);
  }
  // Distance to the closest dry pixel on a merged water mask. Working on the
  // union avoids lines along tile cuts, and preserves islands and narrow inlets.
  function shadeShallows(frame,rgb,reach){
    const {width:w,height:h,data}=frame,dist=new Uint8Array(w*h);
    const limit=Math.round(reach*3);
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
      if(data[i*4+3]<128)continue;
      let v=limit;
      if(x)v=Math.min(v,dist[i-1]+3);
      if(y){
        v=Math.min(v,dist[i-w]+3);
        if(x)v=Math.min(v,dist[i-w-1]+4);
        if(x<w-1)v=Math.min(v,dist[i-w+1]+4);
      }
      dist[i]=v;
    }
    let visible=false;
    for(let y=h-1,i=dist.length-1;y>=0;y--)for(let x=w-1;x>=0;x--,i--){
      const k=i*4;
      data[k+3]=0;
      let v=dist[i];
      if(!v)continue;
      if(x<w-1)v=Math.min(v,dist[i+1]+3);
      if(y<h-1){
        v=Math.min(v,dist[i+w]+3);
        if(x)v=Math.min(v,dist[i+w-1]+4);
        if(x<w-1)v=Math.min(v,dist[i+w+1]+4);
      }
      dist[i]=v;
      if(v>=limit)continue;
      // Feather the outer fifth of the local overlay before it reaches the horizon.
      const edge=Math.min(1,Math.min(x,y,w-x-1,h-y-1)/(Math.min(w,h)*.18));
      const fade=edge*edge*(3-2*edge);
      data[k]=rgb[0];data[k+1]=rgb[1];data[k+2]=rgb[2];
      const t=v/limit;
      data[k+3]=Math.round(187*(1-t*t*(3-2*t))*fade);
      visible=true;
    }
    return visible;
  }

  const shoreMaps=new WeakMap();
  function installShallows(map){
    if(shoreMaps.has(map))return shoreMaps.get(map)();
    // Keep the canvas non-power-of-two. MapLibre 4.7 samples missing mipmaps
    // as opaque black on some GPUs when the canvas is 512 x 512.
    const size=766,half=size/2,metres=2,id='fr-shallows';
    let canvas,last,timer,dirty=true;
    function draw(){
      timer=null;
      if(!map.getLayer('fr-water') || map.getZoom()>18.6)return;
      const {lng,lat}=map.getCenter();
      const scale=40075017*Math.cos(lat*Math.PI/180)/360/metres;
      if(!dirty && last && Math.abs(last.lng-lng)*scale<90 && Math.abs(last.lat-lat)*111320/metres<90)return;
      last={lng,lat};dirty=false;
      const features=map.querySourceFeatures('openmaptiles',{sourceLayer:'water'});
      const existing=map.getSource(id);
      if(!features.length && !existing)return;
      if(!canvas){
        canvas=document.createElement('canvas');
        canvas.width=canvas.height=size;
      }
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.clearRect(0,0,size,size);
      for(const feature of features){
        const g=feature.geometry;
        if(g.type!=='Polygon' && g.type!=='MultiPolygon')continue;
        for(const polygon of g.type==='Polygon'?[g.coordinates]:g.coordinates){
          ctx.beginPath();
          for(const ring of polygon){
            for(let i=0;i<ring.length;i++){
              const [x,y]=ring[i];
              const px=half+(x-lng-360*Math.round((x-lng)/360))*scale,py=half+(lat-y)*111320/metres;
              if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
            }
            ctx.closePath();
          }
          ctx.fill('evenodd');
        }
      }
      const frame=ctx.getImageData(0,0,size,size);
      const {shallow}=PokeEco.Grass.waterColors(PokeEco.Grass.current().lat);
      const visible=shadeShallows(frame,shallow,38/metres);
      if(!visible){
        if(existing)map.setLayoutProperty(id,'visibility','none');
        return;
      }
      ctx.putImageData(frame,0,0);
      const dx=half/scale,dy=half*metres/111320;
      const coordinates=[[lng-dx,lat+dy],[lng+dx,lat+dy],[lng+dx,lat-dy],[lng-dx,lat-dy]];
      if(existing){
        map.setLayoutProperty(id,'visibility','visible');
        existing.setCoordinates(coordinates);
        existing.play();
        map.once('render',()=>existing.pause());
      }else{
        map.addSource(id,{type:'canvas',canvas,coordinates,animate:false});
        map.addLayer({id,type:'raster',source:id,paint:{'raster-fade-duration':0}},'fr-water-shore');
      }
    }
    // Rebuild on tile arrivals and long walks, never on individual camera frames.
    function schedule(){
      if(!timer)timer=setTimeout(draw,220);
    }
    function refresh(){dirty=true;schedule();}
    map.on('sourcedata',e=>{if(e.sourceId==='openmaptiles' && e.tile && e.tile.state==='loaded')refresh();});
    map.on('moveend',schedule);
    map.on('remove',()=>clearTimeout(timer));
    shoreMaps.set(map,refresh);
    schedule();
  }

  // OpenMapTiles may identify a small pond only as a lake.
  const waves={
    lake:  {id:'fr-tex-water', row:0,size:32,contrast:.77,fps:3.6},
    ocean: {id:'fr-tex-sea',   row:0,size:48,contrast:1.22,fps:5},
    pond:  {id:'fr-tex-pond',  row:0,size:24,contrast:.44,fps:2.4},
    river: {id:'fr-tex-river', row:1,size:32,contrast:.85,fps:4.5},
    stream:{id:'fr-current',   row:2,size:16,contrast:.85,fps:4.5}
  };
  const waterMaps=new WeakMap();
  function waterFps(kind,env){
    const wind=Math.max(Number(env?.windKmh)||0,(Number(env?.windGustKmh)||0)*.6);
    return waves[kind].fps+Math.min(1,wind/45)*(kind==='pond'? .6:1);
  }
  // MapLibre wraps this narrow white strip along the polygon's actual edge.
  // Keep the centre unbroken and let small pixel crests move along the bank.
  function foamStrip(phase){
    const strip=new ImageData(64,4);
    for(let x=0;x<64;x++){
      const a=Math.sin(Math.PI*x/8+phase), b=Math.sin(Math.PI*x/16-phase);
      for(let y=0;y<4;y++){
        const i=(64*y+x)*4;
        const alpha=[a+b>1.15?190:0,a+b>-.5?242:145,230,b-a>.65?170:0][y];
        strip.data.set([245,254,255,alpha],i);
      }
    }
    return strip;
  }
  function installWaterFrames(map,palette,atlas){
    const anim={frames:{},next:{},index:{},check:0,foam:0,crest:0};
    anim.strips=Array.from({length:8},(_,i)=>foamStrip(i*Math.PI/4));
    if(map.hasImage('fr-foam'))map.updateImage('fr-foam',anim.strips[0]);
    else map.addImage('fr-foam',anim.strips[0]);
    map.setPaintProperty('fr-water-shore','line-pattern','fr-foam');
    const canvas=document.createElement('canvas');
    for(const [kind,{id,row,size,contrast}] of Object.entries(waves)){
      canvas.width=canvas.height=size;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.imageSmoothingEnabled=false;
      const frames=anim.frames[kind]=[];
      for(let n=0;n<8;n++){
        ctx.clearRect(0,0,size,size);
        ctx.drawImage(atlas,16*n,16*row,16,16,0,0,size,size);
        frames.push(PokeEco.Grass.tintWater(ctx.getImageData(0,0,size,size),palette.lat,contrast));
      }
      if(kind==='stream'){
        if(map.hasImage(id))map.updateImage(id,frames[0]);
        else map.addImage(id,frames[0]);
        map.setPaintProperty('fr-waterway','line-pattern',id);
      }else installPattern(map,{id,layers:['fr-waves-'+kind]},frames[0]);
      anim.next[kind]=anim.index[kind]=0;
    }
    waterMaps.set(map,anim);
  }

  function tickWater(map,visible,reduce,env,now=Date.now()){
    const anim=waterMaps.get(map);
    if(!visible || reduce || !anim || !map.getLayer('fr-waves-lake') || !map.hasImage('fr-tex-water'))return;
    if(now>=anim.check){
      anim.check=now+950;
      const layers=['fr-waves-lake','fr-waves-ocean','fr-waves-pond','fr-waves-river','fr-waterway'];
      anim.visible=new Set(map.queryRenderedFeatures({layers}).map(f=>
        f.layer.id==='fr-waterway'?'stream':f.layer.id.slice('fr-waves-'.length)));
    }
    let changed=false;
    for(const kind of anim.visible){
      if(now<anim.next[kind])continue;
      const period=1000/waterFps(kind,env);
      anim.next[kind]=(now-anim.next[kind]>period?now:anim.next[kind])+period;
      const {id}=waves[kind];
      anim.index[kind]=(anim.index[kind]+1)%8;
      const frame=anim.frames[kind][anim.index[kind]];
      if(kind==='stream')map.updateImage(id,frame);
      else for(let z=15;z<=23;z++)map.updateImage(z===18?id:id+'-'+z,frame);
      changed=true;
    }
    if(changed){
      if(now>=anim.foam && (anim.visible.size>1 || !anim.visible.has('stream'))){
        anim.foam=now+310;
        anim.crest=(anim.crest+1)%anim.strips.length;
        map.updateImage('fr-foam',anim.strips[anim.crest]);
      }
      map.triggerRepaint();
    }
  }

  // --- Official pret/pokefirered Grass, Concrete & Water Seamless MapLibre Textures (NOT applied to buildings!) ---
  const seasonalSources=new Map();
  function textureSource(url){
    if(!seasonalSources.has(url)){
      const img=new Image();
      img.src=url;
      seasonalSources.set(url,img.decode().then(()=>img));
    }
    return seasonalSources.get(url);
  }
  // MapLibre repeats patterns at each integer zoom. Give each stop the
  // same pixels with a different display ratio so the repeat covers the same
  // ground through pinches and encounter zooms. Nothing uploads on camera moves.
  function installPattern(map,spec,frame){
    const pattern=['step',['zoom'],spec.id+'-15'];
    for(let z=15;z<=23;z++){
      const id=z===18?spec.id:spec.id+'-'+z;
      if(z>15)pattern.push(z,id);
      if(map.hasImage(id))map.updateImage(id,frame);
      else map.addImage(id,frame,{pixelRatio:2**(18-z)});
    }
    for(const lid of spec.layers){
      const layer=map.getLayer(lid);
      if(!layer)continue;
      const property=layer.type==='background'?'background-pattern':'fill-pattern';
      if(!map.getPaintProperty(lid,property))map.setPaintProperty(lid,property,pattern);
    }
  }

  function springFlowers(ctx,bloom,strength){
    const tile=document.createElement('canvas');
    tile.width=tile.height=16;
    const pen=tile.getContext('2d');
    pen.drawImage(bloom,0,0);
    const raw=pen.getImageData(0,0,16,16),d=raw.data;
    for(let i=0;i<d.length;i+=4)if(!d[i]&&!d[i+1]&&!d[i+2])d[i+3]=0;
    pen.putImageData(raw,0,0);
    // Repeat a seeded meadow, so flowers stay put through seasonal repaints.
    let seed=364;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const points=[];
    ctx.save();
    ctx.globalAlpha=.88*strength;
    for(let i=0;i<6;i++){
      let x,y;
      for(let tries=0;tries<24;tries++){
        x=50+Math.floor(random()*(ctx.canvas.width-100));
        y=50+Math.floor(random()*(ctx.canvas.height-100));
        if(points.every(([a,b])=>Math.hypot(x-a,y-b)>88))break;
      }
      points.push([x,y]);
      const angle=random()*2*Math.PI;
      for(let j=0;j<(i===2?3:1);j++){
        const size=20+2*Math.floor(random()*3);
        ctx.save();
        ctx.translate(x+(j?Math.round(32*Math.cos(angle+j*2)):0),
          y+(j?Math.round(32*Math.sin(angle+j*2)):0));
        ctx.rotate(Math.floor(random()*8)*Math.PI/4);
        ctx.drawImage(tile,-size/2,-size/2,size,size);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // Reuse the same recolored sheet for field markers, close-ups and Cut frames.
  const seasonalTrees={};
  async function paintTrees(){
    const palette=PokeEco.Grass.current();
    if(!palette)return;
    const sources={cut_bush:'assets/field/cuttable_tree.png',headbutt_tree:cachedGrid('ast_tree',TREE_GRID,WORLD_PAL,2),
      leaf:'assets/field/cut_grass.png'};
    for(const [kind,url] of Object.entries(sources)){
      const img=await textureSource(url);
      if(palette!==PokeEco.Grass.current())return;
      const canvas=document.createElement('canvas');
      canvas.width=img.width;canvas.height=img.height;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(img,0,0);
      ctx.putImageData(PokeEco.Grass.tint(ctx.getImageData(0,0,img.width,img.height),palette),0,0);
      const src=canvas.toDataURL();
      seasonalTrees[kind]=src;
      if(kind!=='headbutt_tree')document.documentElement.style.setProperty(kind==='leaf'?'--season-leaf':'--season-cut','url("'+src+'")');
      for(const el of document.querySelectorAll('img[data-field-kind="'+kind+'"]'))el.src=src;
    }
  }
  if(typeof document!=='undefined')document.addEventListener('grasspalette',()=>{
    paintTrees().catch(err=>console.warn('Field tree palette unavailable',err));
  });

  async function paintTexture(map,spec,palette){
    const flowers=spec.flowers && palette.w[0]>0;
    const [img,bloom]=await Promise.all([textureSource(spec.url),
      flowers?textureSource('assets/field/spring-flower.png').catch(()=>null):null]);
    if(!map.getLayer('fr-background') || (spec.modifier && palette!==PokeEco.Grass.current()))return;
    if(spec.modifier==='water')return installWaterFrames(map,palette,img);
    const canvas=document.createElement('canvas');
    canvas.width=spec.size || img.width;
    canvas.height=spec.size || img.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingEnabled=false;
    if(spec.size)ctx.putImageData(grassPattern(img,spec.size),0,0);
    else ctx.drawImage(img,0,0);
    const pixels=()=>ctx.getImageData(0,0,canvas.width,canvas.height);
    if(spec.modifier==='grass'){
      ctx.putImageData(PokeEco.Grass.tint(pixels(),palette,spec.shade),0,0);
      if(bloom)springFlowers(ctx,bloom,palette.w[0]);
    }
    installPattern(map,spec,pixels());
  }

  function applyFireRedTexturesToMap(map,refresh=false) {
    const ow=PokeEco.FireRedAssetsBundle?.overworld;
    const palette=PokeEco.Grass.current();
    if(!map || !ow || !palette || !map.getLayer('fr-background'))return;
    const {shallow,deep}=PokeEco.Grass.waterColors(palette.lat);
    map.setPaintProperty('fr-water','fill-color','rgb('+deep.join(',')+')');
    map.setPaintProperty('fr-waterway','line-color','rgb('+deep.map((v,i)=>Math.round((v+shallow[i])/2)).join(',')+')');
    installShallows(map);
    const specs=[
      {id:'fr-tex-grass',modifier:'grass',size:512,flowers:true,url:ow.tex_grass,layers:['fr-landcover-grass','fr-park','fr-landuse-park']},
      {id:'fr-tex-lawn',modifier:'grass',size:128,url:ow.tex_grass,layers:['fr-background','fr-landuse-urban']},
      {id:'fr-tex-turf',modifier:'grass',shade:.82,url:ow.tex_grass,layers:['fr-landuse-pitch']},
      {id:'fr-tex-cemetery',modifier:'grass',shade:.72,url:ow.tex_grass,layers:['fr-landuse-cemetery']},
      {id:'fr-tex-farmland',modifier:'grass',shade:1.09,url:ow.tex_grass,layers:['fr-landuse-farmland']},
      {id:'fr-tex-woods',modifier:'grass',url:ow.tex_woods,layers:['fr-landcover-wood']},
      {id:'fr-tex-wetland',modifier:'grass',url:ow.tex_wetland,layers:['fr-landcover-wetland']},
      {id:'fr-tex-water',modifier:'water',url:'assets/field/water-frames.png'},
      {id:'fr-tex-sand',url:ow.tex_sand,layers:['fr-landcover-sand']},
      {id:'fr-tex-concrete',url:ow.tex_concrete,layers:['fr-landuse-plaza']},
      {id:'fr-tex-rock',url:ow.tex_rock,layers:['fr-landcover-rock']},
      {id:'fr-tex-airport',url:ow.tex_airport,layers:['fr-aeroway']}
    ];
    for(const spec of specs){
      if(!spec.url || (refresh?!spec.modifier:map.hasImage(spec.id)))continue;
      paintTexture(map,spec,palette).catch(err=>console.warn('Map texture unavailable',spec.id,err));
    }
  }

  // --- Official pret/pokefirered Traveling NPC Overworld Sprites (Nurse Joy, Fossil Maniac, Chef, Caretaker) ---
  const npcImgCacheMap = {};
  const visitorSheets = {
    chef:'assets/field/chef.png', caretaker:'assets/field/caretaker.png',
    fossil_maniac:'assets/field/fossil_maniac.png'
  };
  function drawOfficialNpcSprite(canvas, npcKey, frameIdx) {
    if (!canvas) return false;
    const key = npcKey || 'nurse';
    const ow = PokeEco.FireRedAssetsBundle && PokeEco.FireRedAssetsBundle.overworld;
    const sheet = visitorSheets[key] || ow?.[key];
    if (!sheet) return false;
    let rec = npcImgCacheMap[key];
    if (!rec) {
      rec = { img: new Image(), ready: false };
      rec.img.onload = function () { rec.ready = true; };
      rec.img.src = sheet;
      npcImgCacheMap[key] = rec;
    }
    if (!rec.ready) return false;
    const ctx = canvas.getContext('2d');
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = false;
    const px = 2;
    const gcx = Math.round(cw / (2 * px));
    const gcy = Math.round((ch - 5) / px);
    for (let gy = gcy - 2; gy <= gcy + 2; gy++) {
      for (let gx = gcx - 5; gx <= gcx + 5; gx++) {
        const nd = Math.pow((gx - gcx) / 5, 2) + Math.pow((gy - gcy) / 2, 2);
        if (nd <= 1.0) {
          ctx.fillStyle = nd <= 0.5 ? 'rgba(15, 23, 42, 0.36)' : 'rgba(15, 23, 42, 0.20)';
          ctx.fillRect(gx * px, gy * px, px, px);
        }
      }
    }
    const fw = 16;
    const fh = rec.img.naturalHeight || 32;
    const cols = Math.max(1, Math.floor(rec.img.naturalWidth / fw));
    // Nurse frame 3 is a bow. Mirror the left pose for right-facing greetings.
    const flip = key === 'nurse' && frameIdx === 3;
    const fUse = flip ? 2 : (frameIdx || 0) % cols;
    const dw = fw * 2;
    const dh = fh * 2;
    const dx = Math.round((cw - dw) / 2);
    const dy = Math.round(ch - dh - 2);
    ctx.save();
    if (flip) { ctx.translate(cw,0); ctx.scale(-1,1); }
    ctx.drawImage(rec.img, fUse * fw, 0, fw, fh, dx, dy, dw, dh);
    ctx.restore();
    return true;
  }

  function drawOfficialNurseSprite(canvas, frameIdx) {
    return drawOfficialNpcSprite(canvas, 'nurse', frameIdx);
  }

  // Helper to wrap any raster tile URL into a clean MapLibre GL style (supports 3D pitch too!)
  function createRasterMapStyle(tilesArr, attribution, maxzoom) {
    return {
      version: 8,
      sources: {
        rasterSrc: {
          type: 'raster',
          tiles: tilesArr,
          tileSize: 256,
          maxzoom: maxzoom || 19,
          attribution: attribution || ''
        }
      },
      layers: [
        { id: 'raster-layer', type: 'raster', source: 'rasterSrc' }
      ]
    };
  }

  // Inject Official pret/pokefirered 9-slice UI Window Borders as global CSS variables on load!
  function injectFireRedUiFrames() {
    const ow = PokeEco.FireRedAssetsBundle && PokeEco.FireRedAssetsBundle.overworld;
    if (!ow || !document.documentElement) return;
    if (ow.ui_frame_std) {
      document.documentElement.style.setProperty('--fr-frame-std', 'url("' + ow.ui_frame_std + '")');
    }
    if (ow.ui_frame_blue) {
      document.documentElement.style.setProperty('--fr-frame-blue', 'url("' + ow.ui_frame_blue + '")');
    }
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectFireRedUiFrames);
    else injectFireRedUiFrames();
  }

  function buildingHeight(lon,lat) {
    const base=['min',26,['*',.55,['coalesce',['get','render_height'],['get','height'],8]]];
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return base;
    const metres=['distance',{type:'Point',coordinates:[lon,lat]}];
    return ['*',base,['interpolate',['linear'],metres,65,1,180,1.07,380,1.20]];
  }

  PokeEco.GbaAssets = {
    shadeShallows,
    buildingHeight,
    createFireRedMapStyle: createFireRedMapStyle,
    createRasterMapStyle: createRasterMapStyle,
    waterFps, tickWater, applyFireRedTexturesToMap,
    injectFireRedUiFrames: injectFireRedUiFrames,
    getRedSpriteUrl: getRedSpriteUrl,
    drawOfficialRedSprite: drawOfficialRedSprite,
    drawOfficialNpcSprite: drawOfficialNpcSprite,
    drawOfficialNurseSprite: drawOfficialNurseSprite,
    getWorldAssetUrl: getWorldAssetUrl,
    getItemIconUrl: getItemIconUrl
  };
})(window);
