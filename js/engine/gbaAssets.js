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
        {
          id: 'fr-landuse-cemetery',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landuse',
          filter: ['==', 'class', 'cemetery'],
          paint: { 'fill-color': '#789870' }
        },
        {
          id: 'fr-landuse-farmland',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landuse',
          filter: ['in', 'class', 'farmland', 'orchard', 'vineyard'],
          paint: { 'fill-color': '#c8d868' }
        },
        {
          id: 'fr-landuse-pitch',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landuse',
          filter: ['in', 'class', 'pitch', 'stadium', 'playground', 'track'],
          paint: { 'fill-color': '#68c050', 'fill-outline-color': '#387828' }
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
        // Water (Cerulean / Route 21 FireRed Sapphire Water + Light Shoreline Trim)
        {
          id: 'fr-water-shore',
          type: 'line',
          source: 'openmaptiles',
          'source-layer': 'water',
          paint: { 'line-color': '#2860b0', 'line-width': 3.5 }
        },
        {
          id: 'fr-water',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'water',
          paint: { 'fill-color': '#4898f8', 'fill-outline-color': '#88d0ff' }
        },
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
    if (kind === 'cut_bush') return 'assets/field/cuttable_tree.png';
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
    if (kind === 'headbutt_tree') return cachedGrid('ast_tree', TREE_GRID, WORLD_PAL, 2);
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

      // If fishing WHILE surfing, render white wake + official FireRed Surf Pokémon (surf_blob.png) underneath Red!
      if (useMode === 'surf_fish') {
        const t = nowT / 320;
        const rx = 20 + Math.round(Math.sin(t) * 2);
        const ripY = Math.round(ch - 14 + waveBob);
        ctx.save();
        ctx.fillStyle = 'rgba(24, 68, 136, 0.34)';
        ctx.beginPath();
        ctx.ellipse(cw / 2, ripY + 1, rx + 2, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(224, 248, 255, 0.92)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cw / 2, ripY, rx, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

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

    if (useMode === 'surf') {
      // Animated FireRed surf wake ripples hugged tightly right beneath Red's surfing sprite!
      const t = nowT / 320;
      const rx = 20 + Math.round(Math.sin(t) * 2);
      const ripY = Math.round(ch - 14 + waveBob);
      ctx.save();
      ctx.fillStyle = 'rgba(24, 68, 136, 0.34)';
      ctx.beginPath();
      ctx.ellipse(cw / 2, ripY + 1, rx + 2, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 248, 255, 0.92)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cw / 2, ripY, rx, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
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

  // A second fill uses the same local, repeating tile at a slightly different
  // scale. MapLibre blends the opacity natively, with no per-frame uploads.
  // Assemble a larger repeat from the four original 16px grass quadrants.
  // A fixed seed keeps the pattern continuous when panning or reloading.
  function grassPattern(img) {
    const c=document.createElement('canvas');
    c.width=c.height=256;
    const ctx=c.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    let seed=579;
    for(let y=0;y<c.height;y+=16) for(let x=0;x<c.width;x+=16) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const variant=seed>>>30;
      ctx.save();
      ctx.translate(x+8,y+8);
      ctx.scale(seed&0x20000?-1:1,1);
      ctx.drawImage(img,(variant%2)*16,(variant>>1)*16,16,16,-8,-8,16,16);
      ctx.restore();
    }
    return ctx.getImageData(0,0,c.width,c.height);
  }
  function installWater(map, img) {
    if (!map.getLayer('fr-water') || map.getLayer('fr-water-glint')) return;
    // Scale the supplied wave pattern by 25%. Crossfade in the renderer
    // so the CPU never needs to upload a new texture on each frame.
    if (!map.hasImage('fr-water-small')) map.addImage('fr-water-small', img, {pixelRatio:1.25});
    map.addLayer({
      id:'fr-water-glint',type:'fill',source:'openmaptiles','source-layer':'water',
      paint:{'fill-pattern':'fr-water-small','fill-opacity':0,'fill-antialias':false,
        'fill-opacity-transition':{duration:1750, delay:0}}
    }, 'fr-waterway');
  }
  function tickWater(map, visible, reduce) {
    if (!map?.getLayer('fr-water-glint')) return;
    const opacity=map.getPaintProperty('fr-water-glint','fill-opacity');
    if (!visible || reduce) {
      if (opacity) map.setPaintProperty('fr-water-glint','fill-opacity',0);
      return;
    }
    if (!map.queryRenderedFeatures({layers:['fr-water']}).length) return;
    map.setPaintProperty('fr-water-glint','fill-opacity',opacity ? 0 : .92);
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
  function paintGrass(spec,map,apply){
    const palette=PokeEco.Grass.current();
    if(!palette)return;
    const flower=spec.id==='fr-tex-grass'&&palette.w[0]>0;
    Promise.all([textureSource(spec.url),flower?textureSource('assets/field/spring-flower.png').catch(()=>null):null])
    .then(([img,bloom])=>{
      if(palette!==PokeEco.Grass.current())return;
      const canvas=document.createElement('canvas');
      const ground=spec.id==='fr-tex-grass';
      canvas.width=ground?256:img.width;
      canvas.height=ground?256:img.height;
      const ctx=canvas.getContext('2d');
      ctx.imageSmoothingEnabled=false;
      if(ground)ctx.putImageData(grassPattern(img),0,0);
      else ctx.drawImage(img,0,0);
      const frame=PokeEco.Grass.tint(ctx.getImageData(0,0,canvas.width,canvas.height),palette);
      if(bloom){
        ctx.putImageData(frame,0,0);
        const tile=document.createElement('canvas');
        tile.width=tile.height=16;
        const pen=tile.getContext('2d');
        pen.drawImage(bloom,0,0);
        const raw=pen.getImageData(0,0,16,16),d=raw.data;
        for(let i=0;i<d.length;i+=4)if(!d[i]&&!d[i+1]&&!d[i+2])d[i+3]=0;
        pen.putImageData(raw,0,0);
        let seed=422;
        for(let y=0;y<256;y+=16)for(let x=0;x<256;x+=16){
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          if(seed/4294967296<.045){
            ctx.globalAlpha=palette.w[0];
            ctx.drawImage(tile,x,y);
          }
        }
        frame.data.set(ctx.getImageData(0,0,256,256).data);
      }
      if(map.hasImage(spec.id))map.updateImage(spec.id,frame);
      else map.addImage(spec.id,frame,{pixelRatio:1});
      apply();
    }).catch(err=>console.warn('Grass texture unavailable',spec.id,err));
  }

  function applyFireRedTexturesToMap(map,refreshGrass=false) {
    if (!map) return;
    const ow = PokeEco.FireRedAssetsBundle && PokeEco.FireRedAssetsBundle.overworld;
    if (!ow) return;
    const texSpecs = [
      { id: 'fr-tex-grass', seasonalModifier:'grass', url: ow.tex_grass, layers: ['fr-background', 'fr-landuse-urban', 'fr-landcover-grass', 'fr-park', 'fr-landuse-park'] },
      { id: 'fr-tex-concrete', url: ow.tex_concrete, layers: ['fr-landuse-plaza'] },
      { id: 'fr-tex-water', url: ow.tex_water, layers: ['fr-water'] },
      { id: 'fr-tex-sand', url: ow.tex_sand, layers: ['fr-landcover-sand', 'fr-landuse-farmland'] },
      { id: 'fr-tex-woods', seasonalModifier:'grass', url: ow.tex_woods, layers: ['fr-landcover-wood'] },
      { id: 'fr-tex-rock', url: ow.tex_rock, layers: ['fr-landcover-rock'] },
      { id: 'fr-tex-wetland', seasonalModifier:'grass', url: ow.tex_wetland, layers: ['fr-landcover-wetland'] },
      { id: 'fr-tex-airport', url: ow.tex_airport, layers: ['fr-aeroway'] }
    ];
    texSpecs.forEach(function (spec) {
      if (!spec.url) return;
      const grass=spec.seasonalModifier==='grass';
      if(refreshGrass&&!grass)return;
      function applyToLayers() {
        spec.layers.forEach(function (lid) {
          try {
            if (!map.getLayer(lid)) return;
            const lyr = map.getLayer(lid);
            if (lyr.type === 'background') {
              map.setPaintProperty(lid, 'background-pattern', spec.id);
            } else if (lyr.type === 'fill') {
              map.setPaintProperty(lid, 'fill-pattern', spec.id);
            }
          } catch (e) { /* layer optional */ }
        });
      }
      if(grass && (refreshGrass || !map.hasImage(spec.id)))return paintGrass(spec,map,applyToLayers);
      if (map.hasImage && map.hasImage(spec.id)) {
        applyToLayers();
        return;
      }
      const img = new Image();
      img.onload = function () {
        try {
          if (map && typeof map.addImage === 'function' && !map.hasImage(spec.id)) {
            map.addImage(spec.id, img, { pixelRatio: 1 });
          }
          applyToLayers();
          if (spec.id==='fr-tex-water') installWater(map,img);
        } catch (e) { /* ignore if style changed */ }
      };
      img.src = spec.url;
    });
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
    buildingHeight,
    createFireRedMapStyle: createFireRedMapStyle,
    createRasterMapStyle: createRasterMapStyle,
    tickWater, applyFireRedTexturesToMap,
    injectFireRedUiFrames: injectFireRedUiFrames,
    getRedSpriteUrl: getRedSpriteUrl,
    drawOfficialRedSprite: drawOfficialRedSprite,
    drawOfficialNpcSprite: drawOfficialNpcSprite,
    drawOfficialNurseSprite: drawOfficialNurseSprite,
    getWorldAssetUrl: getWorldAssetUrl,
    getItemIconUrl: getItemIconUrl
  };
})(window);
