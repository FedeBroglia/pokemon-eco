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
  // Anchor widths at zoom 17. One zoom level doubles the projected ground scale.
  const groundWidth=px=>['interpolate',['exponential',2],['zoom'],0,px/131072,24,px*128];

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
      'near-water':{type:'geojson',maxzoom:17,tolerance:.25,data:{type:'FeatureCollection',features:[]}},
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

    sources['regional-deserts']={type:'geojson',maxzoom:9,data:PokeEco.desertAreas||{type:'FeatureCollection',features:[]}};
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
        // A protected-area boundary doesn't guarantee a grassy surface. Let
        // regional ground cover it before drawing explicitly mapped lawns.
        {id:'fr-park',type:'fill',source:'openmaptiles','source-layer':'park',
          paint:{'fill-color':'#58b048','fill-outline-color':'#307828'}},
        {id:'fr-desert',type:'fill',source:'regional-deserts',paint:{'fill-color':'#e9ce90'}},
        ...['sand','basalt'].map(key=>({
          id:'fr-'+key+'-base',type:'background',paint:{'background-opacity':0,
            'background-opacity-transition':{duration:950,delay:0}}
        })),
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
          filter: ['in', 'class', 'commercial', 'retail', 'industrial', 'school', 'college', 'university', 'hospital', 'railway'],
          paint: { 'fill-color': '#d0ccb8' }
        },
        {id:'fr-warm-paving',type:'fill',source:'openmaptiles','source-layer':'landuse',
          filter:['in','class','commercial','retail','hospital','school','college','university'],
          paint:{'fill-color':'#c08352','fill-opacity':.24}},
        {id:'fr-factory-yard',type:'fill',source:'openmaptiles','source-layer':'landuse',
          filter:['in','class','industrial','railway'],
          paint:{'fill-color':['match',['get','class'],'railway','#908779','#89959e'],'fill-opacity':.58}},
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
          id: 'fr-landuse-park',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landuse',
          filter: ['in', 'class', 'park', 'garden', 'nature_reserve', 'recreation_ground', 'golf_course', 'golf'],
          paint: { 'fill-color': '#58b048', 'fill-outline-color': '#307828' }
        },
        // Many OpenMapTiles parks and courses are grass subtypes rather than
        // landuse polygons. Keep the underlying grass for habitat queries.
        {
          id:'fr-cover-park',type:'fill',source:'openmaptiles','source-layer':'landcover',
          filter:['in','subclass','park','garden','nature_reserve','recreation_ground','village_green'],
          paint:{'fill-color':'#58b048'}
        },
        ...['landcover','landuse'].map(sourceLayer=>({
          id:'fr-'+sourceLayer+'-golf',type:'fill',source:'openmaptiles','source-layer':sourceLayer,
          filter:['in',sourceLayer==='landcover'?'subclass':'class','golf_course','golf'],
          paint:{'fill-color':'#7bc970'}
        })),
        // Dedicated garden lawns and beds sit below paths, pitches and play sand.
        ...['landcover','landuse'].map(layer=>({
          id:'fr-garden-'+layer,type:'fill',source:'openmaptiles','source-layer':layer,
          filter:['==',layer==='landcover'?'subclass':'class','garden'],
          paint:{'fill-color':'#34883e','fill-opacity':.7}
        })),
        {id:'fr-flowerbeds',type:'fill',source:'openmaptiles','source-layer':'landcover',
          filter:['==','subclass','flowerbed'],paint:{'fill-color':'#ce7468','fill-opacity':.9}},
        {id:'fr-cover-crops',type:'fill',source:'openmaptiles','source-layer':'landcover',
          filter:['in','class','farmland','vineyard','orchard'],paint:{'fill-color':'#c8d868'}},
        // Draw maintained grounds above broad park and meadow polygons.
        ...[
          ['cemetery',['cemetery'],'#789870'],
          ['farmland',['farmland','orchard','vineyard'],'#c8d868'],
          ['pitch',['pitch','stadium','sports_centre'],'#589b55']
        ].map(([kind,classes,color])=>({
          id:'fr-landuse-'+kind,type:'fill',source:'openmaptiles','source-layer':'landuse',
          filter:['in','class',...classes],paint:{'fill-color':color}
        })),
        {id:'fr-playground',type:'fill',source:'openmaptiles','source-layer':'landuse',
          filter:['==','class','playground'],paint:{'fill-color':'#ecd09b'}},
        {id:'fr-play-sand',type:'fill',source:'openmaptiles','source-layer':'landuse',
          filter:['==','class','playground'],paint:{'fill-color':'#ecd09b','fill-opacity':.65}},
        {id:'fr-clay',type:'fill',source:'openmaptiles','source-layer':'landuse',
          filter:['==','class','track'],paint:{'fill-color':'#ba6549','fill-opacity':.95}},
        ...['landuse','landcover'].map(src=>({
          id:'fr-vineyard-'+src,type:'fill',source:'openmaptiles','source-layer':src,
          filter:['any',['==','class','vineyard'],['==','subclass','vineyard']],
          paint:{'fill-color':'#70862c','fill-opacity':.675}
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
        // Only tint mapped cover. Keep rock below the volcanic overlay.
        {id:'fr-stone-chips',type:'fill',source:'openmaptiles','source-layer':'landcover',
          filter:['==','subclass','scree'],paint:{'fill-color':'#786455','fill-opacity':.43}},
        {id:'fr-basalt',type:'fill',source:'openmaptiles','source-layer':'landcover',
          filter:['==','class','rock'],paint:{'fill-color':'#3b3540','fill-opacity':0}},
        {id:'fr-scree',type:'fill',source:'openmaptiles','source-layer':'landcover',
          filter:['==','subclass','scree'],paint:{'fill-color':'#c3866a','fill-opacity':0}},
        {
          id: 'fr-landcover-ice',
          type: 'fill',
          source: 'openmaptiles',
          'source-layer': 'landcover',
          filter: ['==', 'class', 'ice'],
          paint: { 'fill-color': '#d8f4ff', 'fill-outline-color': '#88c8e8' }
        },
        ...['landcover','landuse'].map(src=>({
          id:'fr-orchard-'+src,type:'fill',source:'openmaptiles','source-layer':src,
          filter:['any',['==','class','orchard'],['==','subclass','orchard']],
          paint:{'fill-color':'#6c9636','fill-opacity':.78}
        })),
        ...[['scrub','#bd9d5e',.82],['wetland','#62775e',.59],['heath','#9eae4a',.66],
          ['glacier','#b1e4fc',.8],['beach','#ffdf9e',.52]].map(([kind,color,opacity])=>({
            id:'fr-cover-'+kind,type:'fill',source:'openmaptiles','source-layer':'landcover',
            filter:['any',['==','class',kind],['==','subclass',kind]],
            paint:{'fill-color':color,'fill-opacity':opacity}
          })),
        {id:'fr-snow-cover',type:'background',paint:{'background-color':'#eff8ff','background-opacity':0}},
        // A plain base keeps water queries and the map working while the atlas loads.
        {id:'fr-water',type:'fill',source:'openmaptiles','source-layer':'water',
          paint:{'fill-color':'#4898f8'}},
        ...Object.entries({
          lake:['!in','class','ocean','sea','river','canal','pond','basin'],
          ocean:['in','class','ocean','sea'],
          river:['in','class','river','canal'],
          pond:['in','class','pond','basin']
        }).map(([kind,filter])=>({
          id:'fr-waves-'+kind,type:'fill',source:'near-water',
          filter,paint:{'fill-antialias':false,'fill-opacity':0.98}
        })),
        {id:'fr-water-shore',type:'line',source:'openmaptiles','source-layer':'water',
          layout:{'line-cap':'butt','line-join':'bevel'},
          paint:{'line-color':'#f2fdff','line-opacity':.75,
            'line-width':['interpolate',['linear'],['zoom'],13,2.6,17,6.5,20,10]}},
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
            'line-width': groundWidth(7)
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
            'line-width': groundWidth(4.8)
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
            'line-width': groundWidth(17)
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
            'line-width': groundWidth(13.5)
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
            'line-width': groundWidth(15.25)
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
        ...[['edge','#915e39',8],['deck','#dba773',5]].map(([kind,color,width])=>({
          id:'fr-pier-'+kind,type:'line',source:'openmaptiles','source-layer':'transportation',
          filter:['==','class','pier'],paint:{'line-color':color,'line-width':groundWidth(width)}
        })),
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
            'line-width': groundWidth(16)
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
            'line-color': '#c59b71',
            'line-width': groundWidth(12)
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
            'fill-extrusion-opacity-transition': {duration:0},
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
    if(itemId==='forked_branch'||itemId==='polished_stone')return 'assets/playground/'+itemId+'.svg';
    const disc=PokeEco.Training?.machine(itemId);
    if(disc)return disc.icon;
    const icon=PokeEco.Data?.ITEMS?.[itemId]?.icon;
    if(icon?.startsWith('assets/items/'))return icon;
    if(itemId==='devon_scope')return 'assets/items/silph_scope.png';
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
    // Ground the visible mount at the marker, not its transparent padding.
    const bottomRow = useMode==='surf_fish' ? (d==='up'?29:27) : (frameIndex===5?28:27);
    const dy = isSurfingAny ? ch-(bottomRow+1)*scale : ch-dh-1;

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
  function grassPattern(img,size,seed) {
    const c=document.createElement('canvas');
    c.width=c.height=size;
    const ctx=c.getContext('2d');
    ctx.imageSmoothingEnabled=false;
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
  function shadeShallows(frame,rgb,reach,bands,coverage){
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
      if(coverage)coverage[i]=1; // zero is land, one is deep water
      if(v>=limit)continue;
      // Feather the outer fifth of the local overlay before it reaches the horizon.
      const edge=Math.min(1,Math.min(x,y,w-x-1,h-y-1)/(Math.min(w,h)*.18));
      const fade=edge*edge*(3-2*edge);
      data[k]=rgb[0];data[k+1]=rgb[1];data[k+2]=rgb[2];
      const t=v/limit;
      data[k+3]=Math.round(187*(1-t*t*(3-2*t))*fade);
      if(coverage)coverage[i]+=data[k+3];
      // Save only near-shore water pixels. The distance field stays fixed as waves advance.
      if(bands && v<bands.length)bands[v].push(k);
      visible=true;
    }
    return visible;
  }

  // Each distance step is 2/3 of a metre. Two crests travel across the first
  // 24 m of water, following the shore around bays and islands in either direction.
  function rippleStrength(distance,phase){
    const delta=Math.abs((distance%18)/18-phase);
    const width=Math.min(delta,1-delta)*18;
    const crest=.5+.5*Math.cos(Math.PI*Math.min(1,width/3));
    return .60*crest*Math.max(0,1-distance/36);
  }

  // The deep water fill stays on the original vector source. Clip just the
  // animated layer to a local octagon, including lakes larger than the viewport.
  // 520 m plus the corners and 180 m of recentering fits the 766 m half-mask.
  const fullWaves=170,waveRange=520;
  function waveOpacity(distance){
    if(distance<=fullWaves)return 1;
    if(distance>=waveRange)return 0;
    const t=(distance-fullWaves)/(waveRange-fullWaves);
    return 1-t*t*(3-2*t);
  }
  // Composite a flat deep-water tint over the animated pattern, underneath
  // the shallows. Only update it when the cached water mask or anchor changes.
  function fadeWater(water,cx,cy,metres){
    const {frame,coverage,shallow,deep,motion}=water;
    const {width:w,height:h,data:d}=frame;
    const start2=(fullWaves/metres)**2,end2=(waveRange/metres)**2;
    const border2=end2*1.19; // Include the corners of the clipped octagon.
    const [dr,dg,db]=deep,[sr,sg,sb]=shallow;
    for(let y=0,i=0;y<h;y++){
      const dy2=(y-cy)**2;
      for(let x=0;x<w;x++,i++){
        if(!coverage[i])continue;
        const k=i*4,a=coverage[i]-1,r2=(x-cx)**2+dy2;
        if(r2<=start2||r2>border2){
          if(motion)motion[i]=r2<=start2?255:0;
          d[k+3]=a;
          if(a){d[k]=sr;d[k+1]=sg;d[k+2]=sb}
          continue;
        }
        const wgt=r2>=end2?0:waveOpacity(Math.sqrt(r2)*metres);
        if(motion)motion[i]=Math.round(wgt*255);
        if(!a){
          d[k]=dr;d[k+1]=dg;d[k+2]=db;d[k+3]=255*(1-wgt);
          continue;
        }
        const alpha=255-(255-a)*wgt,mix=a/alpha;
        d[k]=dr+(sr-dr)*mix;
        d[k+1]=dg+(sg-dg)*mix;
        d[k+2]=db+(sb-db)*mix;
        d[k+3]=alpha;
      }
    }
  }
  function localWater(features,{lat,lon}){
    const sx=111320*Math.max(.01,Math.cos(lat*Math.PI/180));
    const planes=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
    function clip(ring){
      let pts=ring.map(([x,y])=>[(x-lon-360*Math.round((x-lon)/360))*sx,(y-lat)*111320]);
      for(const [a,b] of planes){
        if(pts.length<3)return [];
        const limit=waveRange*(a&&b?Math.SQRT2:1);
        const distance=p=>a*p[0]+b*p[1]-limit;
        let prev=pts.at(-1),d=distance(prev);
        const next=[];
        for(const pt of pts){
          const e=distance(pt);
          if((e>0)!==(d>0)){
            const t=d/(d-e);
            next.push([prev[0]+(pt[0]-prev[0])*t,prev[1]+(pt[1]-prev[1])*t]);
          }
          if(e<=0)next.push(pt);
          prev=pt;d=e;
        }
        pts=next;
      }
      if(pts.length<3)return [];
      const out=pts.map(([x,y])=>[lon+x/sx,lat+y/111320]);
      if(out[0][0]!==out.at(-1)[0]||out[0][1]!==out.at(-1)[1])out.push(out[0]);
      return out.length>=4?out:[];
    }
    const clipped=[];
    for(const {geometry:g,properties} of features){
      for(const rings of g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]){
        const outer=clip(rings[0]);
        if(outer.length)clipped.push({type:'Feature',properties:{class:properties?.class||'lake'},
          geometry:{type:'Polygon',coordinates:[outer,...rings.slice(1).map(clip).filter(r=>r.length)]}});
      }
    }
    return {type:'FeatureCollection',features:clipped};
  }
  const shoreMaps=new WeakMap();
  function installShallows(map){
    if(shoreMaps.has(map))return shoreMaps.get(map).refresh();
    // Keep the canvas non-power-of-two. MapLibre 4.7 samples missing mipmaps
    // as opaque black on some GPUs when the canvas is 512 x 512.
    const size=766,half=size/2,metres=2,id='fr-shallows';
    let canvas,mask,last,timer,dirty=true,emptyChecks=0,waiting=false;
    let water,nextFrame=0,phase=0,waveCenter,anchor;
    function awayFrom(origin,player){
      const dLon=player.lon-(origin.lng??origin.lon);
      return Math.hypot(player.lat-origin.lat,(dLon-360*Math.round(dLon/360))*Math.cos(player.lat*Math.PI/180))*111320;
    }
    function locate(player){
      if(!Number.isFinite(player?.lat)||!Number.isFinite(player?.lon))return;
      anchor=player;
      if(!waveCenter||awayFrom(waveCenter,player)>22)schedule();
    }
    function tintRipple(){
      const {frame,bands,coverage,shallow,deep,motion}=water;
      const d=frame.data;
      for(let v=3;v<bands.length;v++){
        const strength=rippleStrength(v,phase/18);
        if(!strength && !rippleStrength(v,(phase+17)%18/18))continue;
        for(const k of bands[v]){
          const i=k/4,w=motion[i]/255,crest=strength*w;
          const a=(coverage[i]-1)*(1+.35*crest),alpha=255-(255-a)*w;
          if(!alpha){d[k+3]=0;continue}
          const mix=a/alpha;
          d[k]=deep[0]+(shallow[0]+(248-shallow[0])*crest-deep[0])*mix;
          d[k+1]=deep[1]+(shallow[1]+(254-shallow[1])*crest-deep[1])*mix;
          d[k+2]=deep[2]+(shallow[2]+(255-shallow[2])*crest-deep[2])*mix;
          d[k+3]=alpha;
        }
      }
    }
    function selectBands(cx,cy){
      const {allBands,motion}=water;
      fadeWater(water,cx,cy,metres);
      water.bands=allBands.map(row=>row.filter(k=>motion[k/4]>0));
      // Track the actual crest extent independently of rendered layer queries.
      // A zoom can hide the vector edge while water is still visible in frame.
      let left=size,right=-1,top=size,bottom=-1;
      for(const row of water.bands)for(const k of row){
        const x=(k/4)%size,y=Math.floor(k/4/size);
        left=Math.min(left,x);right=Math.max(right,x);
        top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      water.active=right>=0;
      if(water.active){
        const dy=metres/111320,dx=dy/Math.cos(last.lat*Math.PI/180);
        water.bounds=[last.lng+(left-half-1)*dx,last.lat+(half-bottom-1)*dy,
          last.lng+(right-half+1)*dx,last.lat+(half-top+1)*dy];
      }
      tintRipple();
    }
    function ripple(now){
      if(!water?.active || now<nextFrame)return;
      nextFrame=now+185;
      const source=map.getSource(id);
      if(!source||!map.getLayer(id))return;
      const view=map.getBounds(),[west,south,east,north]=water.bounds;
      const wrap=360*Math.round((view.getCenter().lng-last.lng)/360);
      if(view.getNorth()<south||view.getSouth()>north||view.getEast()<west+wrap||view.getWest()>east+wrap)return;
      phase=(phase+1)%18;
      tintRipple();
      water.ctx.putImageData(water.frame,0,0);
      source.play();
      map.once('render',()=>source.pause());
    }
    function draw(){
      timer=null;
      if(!map.getLayer('fr-water') || !map.getSource('openmaptiles'))return;
      // Keep the previous mask playing through tile changes. Retry on idle
      // even when the last source event arrived before the tiles were ready.
      waiting=!map.isSourceLoaded('openmaptiles');
      if(waiting){schedule(900);return;}
      const center=map.getCenter();
      // Keep the distance grid stationary while nearby tiles change LOD.
      const player=anchor||{lat:center.lat,lon:center.lng};
      const shifted=!last||awayFrom(last,player)>180;
      const moved=!waveCenter||awayFrom(waveCenter,player)>22;
      if(!dirty&&!shifted&&!moved)return;
      const wavesOnly=!dirty&&!shifted;
      const features=map.querySourceFeatures('openmaptiles',{sourceLayer:'water'});
      // MapLibre may report a loaded source between retiring one zoom's
      // tiles and exposing the next. Do not publish an empty intermediate mask.
      if(!features.length&&water&&!shifted){
        if(map.isZooming()||emptyChecks<4){
          if(!map.isZooming())emptyChecks++;
          dirty=true;
          schedule(440);
          return;
        }
        if(map.queryRenderedFeatures({layers:['fr-water']}).length){
          schedule(1500);
          return;
        }
      }
      emptyChecks=0;
      if(shifted)last={lat:player.lat,lng:player.lon};
      dirty=false;
      const {lng,lat}=last;
      const scale=40075017*Math.cos(lat*Math.PI/180)/360/metres;
      waveCenter={lat:player.lat,lon:player.lon};
      map.getSource('near-water')?.setData(localWater(features,waveCenter));
      const existing=map.getSource(id);
      const delta=waveCenter.lon-lng;
      const cx=half+(delta-360*Math.round(delta/360))*scale,cy=half+(lat-waveCenter.lat)*111320/metres;
      if(wavesOnly){
        if(water&&existing){
          selectBands(cx,cy);
          water.ctx.putImageData(water.frame,0,0);
          existing.play();
          map.once('render',()=>existing.pause());
        }
        return;
      }
      if(!features.length && !existing)return;
      if(!canvas){
        canvas=document.createElement('canvas');
        mask=document.createElement('canvas');
        mask.width=mask.height=canvas.width=canvas.height=size;
      }
      // Never clear the canvas MapLibre is displaying while rebuilding the mask.
      const ctx=mask.getContext('2d',{willReadFrequently:true});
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
      const {shallow,deep}=PokeEco.Grass.waterColors(PokeEco.Grass.current().lat);
      const bands=Array.from({length:36},()=>[]);
      const coverage=new Uint8Array(size*size);
      shadeShallows(frame,shallow,38/metres,bands,coverage);
      // The open ocean also needs the fade even when no coast is in view.
      if(!coverage.some(Boolean)){
        water=null;
        if(existing)map.setLayoutProperty(id,'visibility','none');
        return;
      }
      water={frame,ctx:canvas.getContext('2d'),shallow,deep,coverage,allBands:bands,
        motion:bands.some(row=>row.length)?new Uint8Array(size*size):null};
      selectBands(cx,cy);
      water.ctx.putImageData(frame,0,0);
      const dx=half/scale,dy=half*metres/111320;
      const coordinates=[[lng-dx,lat+dy],[lng+dx,lat+dy],[lng+dx,lat-dy],[lng-dx,lat-dy]];
      if(existing){
        const resuming=map.getLayoutProperty(id,'visibility')==='none';
        if(resuming)map.setLayoutProperty(id,'visibility','visible');
        if(shifted || resuming)existing.setCoordinates(coordinates);
        existing.play();
        map.once('render',()=>existing.pause());
      }else{
        map.addSource(id,{type:'canvas',canvas,coordinates,animate:false});
        map.addLayer({id,type:'raster',source:id,paint:{'raster-fade-duration':0}},'fr-water-shore');
      }
    }
    // Rebuild on tile arrivals and long walks, never on individual camera frames.
    function schedule(delay=220){
      if(!timer)timer=setTimeout(draw,delay);
    }
    function refresh(){dirty=true;schedule();}
    map.on('sourcedata',e=>{
      if(e.sourceId==='openmaptiles' && (e.isSourceLoaded || e.tile?.state==='loaded'))refresh();
    });
    map.on('zoomend',refresh);
    map.on('moveend',()=>schedule());
    map.on('idle',()=>{if(waiting)schedule();});
    map.on('style.load',refresh);
    map.on('webglcontextrestored',refresh);
    map.on('remove',()=>clearTimeout(timer));
    shoreMaps.set(map,{refresh,ripple,locate});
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

  function tickWater(map,visible,reduce,env,now=Date.now(),player){
    const shore=visible&&shoreMaps.get(map);
    if(shore){
      shore.locate(player);
      if(!reduce)shore.ripple(now);
    }
    const anim=waterMaps.get(map);
    if(!visible || reduce || !anim || !map.getLayer('fr-waves-lake') || !map.hasImage('fr-tex-water'))return;
    if(now>=anim.check){
      anim.check=now+950;
      const layers=['fr-water','fr-waves-lake','fr-waves-ocean','fr-waves-pond','fr-waves-river','fr-waterway','fr-water-shore'];
      const ids=new Set(map.queryRenderedFeatures({layers}).map(f=>f.layer.id));
      anim.nearShore=ids.has('fr-water-shore')&&[...ids].some(id=>id.startsWith('fr-waves-'));
      anim.visible=Object.keys(waves).filter(kind=>ids.has(kind==='stream'?'fr-waterway':'fr-waves-'+kind));
    }
    let changed=false;
    for(const kind of anim.visible){
      if(now<anim.next[kind])continue;
      const period=1000/waterFps(kind,env);
      anim.next[kind]=(now-anim.next[kind]>period?now:anim.next[kind])+period;
      const {id}=waves[kind];
      anim.index[kind]=(anim.index[kind]+1)%8;
      const frame=anim.frames[kind][anim.index[kind]];
      if(kind==='stream'){if(map.hasImage(id))map.updateImage(id,frame)}
      else{
        // Only the active zoom and its two blend neighbours are sampled.
        const z=Math.floor(map.getZoom());
        for(let i=Math.max(15,z-1);i<=Math.min(23,z+1);i++){
          const key=i===18?id:id+'-'+i;
          if(map.hasImage(key))map.updateImage(key,frame);
        }
      }
      changed=true;
    }
    if(now>=anim.foam && anim.nearShore && map.hasImage('fr-foam')){
      anim.foam=now+310;
      anim.crest=(anim.crest+1)%anim.strips.length;
      map.updateImage('fr-foam',anim.strips[anim.crest]);
      changed=true;
    }
    if(changed)map.triggerRepaint();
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
  const patternsByMap=new WeakMap();
  function installPattern(map,spec,frame,repair=false){
    let cache=patternsByMap.get(map);
    if(!cache){
      cache=new Map();
      patternsByMap.set(map,cache);
      // A style reload can keep images but drop layer bindings, or vice versa.
      // Repair from the local frames without decoding or recoloring the atlas.
      const restore=()=>{
        if(!map.getLayer('fr-background'))return;
        for(const {spec,frame} of cache.values())installPattern(map,spec,frame,true);
        const anim=waterMaps.get(map);
        if(!anim)return;
        anim.check=0;
        for(const [layer,id,pixels] of [
          ['fr-water-shore','fr-foam',anim.strips[anim.crest]],
          ['fr-waterway','fr-current',anim.frames.stream[anim.index.stream]]
        ]){
          if(!map.getLayer(layer))continue;
          if(!map.hasImage(id))map.addImage(id,pixels);
          if(!map.getPaintProperty(layer,'line-pattern'))map.setPaintProperty(layer,'line-pattern',id);
        }
      };
      map.on('zoomend',restore);
      map.on('style.load',restore);
      map.on('webglcontextrestored',restore);
      map.on('styleimagemissing',({id})=>{
        const base=id.replace(/-\d+$/,'');
        const item=cache.get(base);
        const z=base===id?18:Number(id.slice(-2));
        if(item && z>=15 && z<=23 && !map.hasImage(id))
          map.addImage(id,item.frame,{pixelRatio:2**(18-z)});
      });
    }
    if(!repair)cache.set(spec.id,{spec,frame});
    const pattern=['step',['zoom'],spec.id+'-15'];
    for(let z=15;z<=23;z++){
      const id=z===18?spec.id:spec.id+'-'+z;
      if(z>15)pattern.push(z,id);
      if(map.hasImage(id)){if(!repair)map.updateImage(id,frame);}
      else map.addImage(id,frame,{pixelRatio:2**(18-z)});
    }
    for(const lid of spec.layers){
      const layer=map.getLayer(lid);
      if(!layer)continue;
      const property=layer.type==='background'?'background-pattern':'fill-pattern';
      if(!map.getPaintProperty(lid,property))map.setPaintProperty(lid,property,pattern);
    }
  }

  // Stable, jittered cells in normalized Mercator space. Only inspect a small
  // neighbourhood after movement, never in the map's render loop.
  function bloomCells(x,y){
    const cells=[];
    for(let i=Math.floor(x)-4;i<=Math.floor(x)+4;i++){
      for(let j=Math.floor(y)-4;j<=Math.floor(y)+4;j++){
        let seed=Math.imul(i,73856093)^Math.imul(j,19349663);
        const rand=()=>((seed=Math.imul(seed^(seed>>>16),0x45d9f3b)>>>0)/4294967296);
        const u=i+.12+.76*rand(),v=j+.12+.76*rand();
        cells.push({id:i+'/'+j,u,v,d:(u-x)**2+(v-y)**2,size:14+Math.floor(rand()*6),phase:rand()});
      }
    }
    return cells.sort((a,b)=>a.d-b.d);
  }
  const bloomMaps=new WeakMap();
  // Player distance is independent of camera position and perspective.
  function bloomVisibility(metres){
    const t=Math.max(0,Math.min(1,(metres-30)/15));
    return t*t*(3-2*t);
  }
  function fadeBloom(meadow,pin){
    const p=pin.getLngLat();
    const metres=meadow.lat==null?Infinity:111320*Math.hypot(
      p.lat-meadow.lat,(p.lng-meadow.lon)*meadow.longitudeScale);
    const img=pin.getElement().firstChild;
    const opacity=String(Math.round(100*meadow.strength*bloomVisibility(metres))/100);
    if(img.style.opacity!==opacity)img.style.opacity=opacity;
  }
  function setFlowerPosition(map,lat,lon){
    const meadow=bloomMaps.get(map);
    if(!meadow||!Number.isFinite(lat)||!Number.isFinite(lon))return;
    if(meadow.lat!=null && Math.hypot(lat-meadow.lat,(lon-meadow.lon)*meadow.longitudeScale)<.000002)return;
    meadow.lat=lat;meadow.lon=lon;meadow.longitudeScale=Math.cos(lat*Math.PI/180);
    for(const pin of meadow.pins.values())fadeBloom(meadow,pin);
  }
  function springFlowers(map,palette){
    const lib=global.maplibregl;
    if(!lib?.MercatorCoordinate || !map.on)return;
    let meadow=bloomMaps.get(map);
    if(!meadow){
      const pins=new Map(),cellsPerWorld=524288;
      meadow={strength:0,pins};
      bloomMaps.set(map,meadow);
      const clear=()=>{for(const marker of pins.values())marker.remove();pins.clear()};
      const refresh=()=>{
        meadow.timer=null;
        const zoom=map.getZoom();
        if(!meadow.strength || zoom<14.25){clear();return}
        if(!meadow.url || !map.getLayer('fr-background') || !map.getSource('openmaptiles'))return;
        const pos=lib.MercatorCoordinate.fromLngLat(map.getCenter());
        const x=pos.x*cellsPerWorld,y=pos.y*cellsPerWorld;
        const terrain=terrainMaps.get(map);
        const grassDefault=!terrain?.dry && !terrain?.volcano;
        const lawn=/^fr-(landuse-urban|landcover-grass|cover-park|garden-landcover|garden-landuse|landuse-park|landuse-pitch|landuse-cemetery|landuse-farmland|cover-crops|orchard-landcover|orchard-landuse|vineyard-landcover|vineyard-landuse|landcover-golf|landuse-golf)$/;
        // Keep accepted ground positions until they leave the padded viewport.
        // New camera angles, feature order and unfinished tiles must not evict them.
        const canvas=map.getCanvas(),width=canvas.clientWidth,height=canvas.clientHeight;
        if(!width||!height)return;
        const ready=map.isSourceLoaded('openmaptiles');
        const paving=['fr-landuse-plaza','fr-warm-paving','fr-factory-yard','fr-aeroway'];
        let queries=0;
        for(const [key,pin] of pins){
          const p=map.project(pin.getLngLat());
          if(p.x<-28||p.y<-28||p.x>width+28||p.y>height+50){
            pin.remove();pins.delete(key);
          }else{
            if(ready && meadow.recheck){
              queries++;
              const top=map.queryRenderedFeatures(p).find(f=>f.layer.id.startsWith('fr-'));
              if(top && paving.includes(top.layer.id)){pin.remove();pins.delete(key);continue}
            }
            fadeBloom(meadow,pin);
          }
        }
        if(!ready)return;
        meadow.recheck=false;
        if(zoom<14.5 || pins.size>=18)return;
        for(const cell of bloomCells(x,y)){
          if(pins.size>=18 || queries>=36)break;
          if(pins.has(cell.id))continue;
          const point=new lib.MercatorCoordinate(cell.u/cellsPerWorld,cell.v/cellsPerWorld).toLngLat();
          const p=map.project(point);
          if(p.x<0||p.y<0||p.x>canvas.clientWidth||p.y>canvas.clientHeight)continue;
          queries++;
          // Test the footprint of the whole flower, including its lean over a path.
          const size=cell.size*Math.max(.45,Math.min(2.4,2**((map.getZoom()-17.5)*.72)));
          const box=[[p.x-size*.58,p.y-size],[p.x+size*.58,p.y+2]];
          const hits=map.queryRenderedFeatures(box);
          const hit=hits.find(f=>f.layer.id.startsWith('fr-'));
          if(hits.some(f=>paving.includes(f.layer.id)) &&
             !lawn.test(map.queryRenderedFeatures(p).find(f=>f.layer.id.startsWith('fr-'))?.layer.id))continue;
          const grassy=hit && hit.layer.id!=='fr-park' ? lawn.test(hit.layer.id) : grassDefault;
          if(!grassy)continue;
          const el=document.createElement('div'),img=document.createElement('img');
          el.className='spring-bloom';
          img.alt='';img.src=meadow.url;img.width=cell.size;
          img.style.setProperty('--wind-phase',(-cell.phase*3)+'s');
          el.appendChild(img);
          const pin=new lib.Marker({element:el,anchor:'bottom',pitchAlignment:'viewport'}).setLngLat(point).addTo(map);
          pins.set(cell.id,pin);
          fadeBloom(meadow,pin);
        }
      };
      meadow.schedule=()=>{
        if(!meadow.timer && (meadow.strength||pins.size))meadow.timer=setTimeout(refresh,350);
      };
      map.on('moveend',()=>{
        if(!meadow.strength)return;
        const center=map.getCenter(),view=[map.getZoom(),map.getBearing(),map.getPitch()].join('/');
        if(meadow.view===view && center.distanceTo(meadow.center)<15)return;
        meadow.center=center;meadow.view=view;
        meadow.schedule();
      });
      map.on('sourcedata',e=>{
        if(e.sourceId==='openmaptiles' && (e.isSourceLoaded || e.tile?.state==='loaded')){
          meadow.recheck=true;meadow.schedule();
        }
      });
      map.on('style.load',()=>{if(!map.getLayer('fr-background'))clear()});
      map.on('remove',()=>{clearTimeout(meadow.timer);meadow.removed=true;clear()});
    }
    meadow.strength=palette.w[0]>.03?palette.w[0]:0;
    if(!meadow.strength || meadow.url){meadow.schedule();return}
    if(!meadow.loading)meadow.loading=textureSource('assets/field/spring-flower.png').then(bloom=>{
      if(meadow.removed)return;
      const tile=document.createElement('canvas');
      tile.width=tile.height=16;
      const pen=tile.getContext('2d');
      pen.drawImage(bloom,0,0);
      const raw=pen.getImageData(0,0,16,16),d=raw.data;
      for(let i=0;i<d.length;i+=4)if(!d[i]&&!d[i+1]&&!d[i+2])d[i+3]=0;
      pen.putImageData(raw,0,0);
      meadow.url=tile.toDataURL();meadow.schedule();
    }).catch(()=>{meadow.loading=null});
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
    const img=await textureSource(spec.url);
    if(!map.getLayer('fr-background') || (spec.modifier && palette!==PokeEco.Grass.current()))return;
    if(spec.modifier==='water')return installWaterFrames(map,palette,img);
    const canvas=document.createElement('canvas');
    canvas.width=spec.size || img.width;
    canvas.height=spec.size || img.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingEnabled=false;
    if(spec.size)ctx.putImageData(grassPattern(img,spec.size,spec.seed),0,0);
    else ctx.drawImage(img,0,0);
    const pixels=()=>ctx.getImageData(0,0,canvas.width,canvas.height);
    if(spec.modifier==='grass'){
      ctx.putImageData(PokeEco.Grass.tint(pixels(),palette,spec.shade,spec.hue),0,0);
    }
    installPattern(map,spec,pixels());
  }

  // Reuse loaded map tiles and the last local OSM survey. Never paint from
  // the encounter biome alone (a hot spring and a volcano share one biome).
  const terrainMaps=new WeakMap();
  function groundSignals(tags=[],peaks=[],places=[],buildings=0,insideDesert=false){
    const volcano=tags.some(t=>/^natural=volcano(?: |$)/.test(t)) || peaks.some(f=>f.properties?.class==='volcano');
    const desert=insideDesert && tags.some(t=>/^natural=desert(?: |$)/.test(t));
    const city=buildings>=25 || places.some(f=>f.properties?.class==='city');
    return {volcano,desert,city};
  }
  function paintPavement(map,state){
    const wet=state.wet;
    const colors={
      'fr-path-fill':state.dry?(wet?'#99613e':'#bf8342'):(wet?'#b29e81':'#ecd498'),
      'fr-road-minor':wet?'#a3afb5':'#e8e0c8',
      'fr-road-major':wet?'#b9b9b2':'#f0e4b8',
      'fr-road-casing':wet?'#505760':'#686058'
    };
    for(const [id,color] of Object.entries(colors))map.setPaintProperty(id,'line-color',color);
  }

  function updateSurfaceWeather(map,env){
    const state=terrainMaps.get(map);
    if(!state || !map.getLayer('fr-snow-cover'))return;
    const wet=env.weather==='rain'||!!env.thunderstorm;
    const snow=Math.min(.52,Math.max(env.weather==='snow' ? .2:0,Math.sqrt(Math.max(0,env.snowDepthM||0))*.7));
    const layer=map.getLayer('fr-snow-cover');
    if(state.weatherLayer!==layer||wet!==state.wet){
      state.wet=wet;
      paintPavement(map,state);
    }
    if(state.weatherLayer!==layer||state.snow!==snow){
      state.snow=snow;
      map.setPaintProperty('fr-snow-cover','background-opacity',snow);
    }
    state.weatherLayer=layer;
  }

  function updateGround(map,env){
    if(!map?.getLayer?.('fr-sand-base'))return;
    let state=terrainMaps.get(map);
    if(!state){
      state={timer:null};
      terrainMaps.set(map,state);
      const schedule=()=>{
        if(!state.timer)state.timer=setTimeout(()=>{
          state.timer=null;
          if(!map.getLayer('fr-sand-base'))return;
          const center=map.getCenter();
          const near=(a,b,m)=>Math.hypot((a-center.lng)*Math.cos(center.lat*Math.PI/180),b-center.lat)*111320<m;
          const points=(layer,range)=>map.querySourceFeatures('openmaptiles',{sourceLayer:layer})
            .filter(f=>['city','volcano'].includes(f.properties.class) && f.geometry.type==='Point' && near(...f.geometry.coordinates,range));
          for(const p of points('mountain_peak',4000)){
            if(p.properties.class==='volcano')state.peak=p;
          }
          const peak=state.peak;
          const survey=state.survey;
          const local=survey && near(survey.lon,survey.lat,700);
          const {city,volcano,desert}=groundSignals(local?survey.tags:[],
            peak && near(...peak.geometry.coordinates,4000)?[peak]:[],points('place',1450),local?survey.buildings:0,local && survey.insideDesert);
          const dry=desert||!!map.queryRenderedFeatures(map.project(center),{layers:['fr-desert']}).length;
          const key=[city,volcano,desert,dry].join('/');
          const base=map.getLayer('fr-sand-base');
          if(state.key===key && state.base===base)return;
          state.key=key;state.base=base;
          const opacity=(id,value,kind='fill')=>map.setPaintProperty(id,kind+'-opacity',value);
          opacity('fr-sand-base',desert?1:0,'background');
          opacity('fr-basalt-base',volcano?1:0,'background');
          opacity('fr-basalt',volcano? .62:0);
          opacity('fr-scree',volcano? .34:0);
          state.dry=dry && !city;state.city=city;state.volcano=volcano;
          bloomMaps.get(map)?.schedule();
          paintPavement(map,state);
        },360);
      };
      state.schedule=schedule;
      map.on('sourcedata',e=>{
        if(e.tile && (e.sourceId==='openmaptiles'||e.sourceId==='regional-deserts') && e.tile.state==='loaded')schedule();
      });
      map.on('moveend',()=>{
        const c=map.getCenter();
        if(state.last && Math.hypot(c.lat-state.last.lat,c.lng-state.last.lng)<.001)return;
        state.last=c;schedule();
      });
      map.on('remove',()=>clearTimeout(state.timer));
      schedule();
    }
    if(env){
      updateSurfaceWeather(map,env);
      if(state.survey?.tags===env.rawOsmTags)return;
      state.survey={lat:env.lat,lon:env.lon,tags:env.rawOsmTags,buildings:env.localBuildingCount,insideDesert:env.insideDesert};
      state.schedule();
    }
  }

  function applyFireRedTexturesToMap(map,refresh=false) {
    const ow=PokeEco.FireRedAssetsBundle?.overworld;
    const palette=PokeEco.Grass.current();
    if(!map || !ow || !palette || !map.getLayer('fr-background'))return;
    const {shallow,deep}=PokeEco.Grass.waterColors(palette.lat);
    map.setPaintProperty('fr-water','fill-color','rgb('+deep.join(',')+')');
    map.setPaintProperty('fr-waterway','line-color','rgb('+deep.map((v,i)=>Math.round((v+shallow[i])/2)).join(',')+')');
    installShallows(map);
    updateGround(map);
    springFlowers(map,palette);
    const specs=[
    // Flowers are upright markers, separate from the rotating grass pattern.
      // Keep residential lawns a little cooler and lighter through the seasons.
      ...[
        ['grass',512,579,1,0,['fr-background','fr-landcover-grass']],
        ['residential',256,652,1.045,6,['fr-landuse-urban']],
        ['park',384,712,.90,-8,['fr-park','fr-landuse-park','fr-cover-park']],
        ['golf',384,348,.95,-18,['fr-landcover-golf','fr-landuse-golf']],
        ['turf',384,841,.82,0,['fr-landuse-pitch']],
        ['cemetery',256,907,.72,0,['fr-landuse-cemetery']],
        ['farmland',384,125,1.09,0,['fr-landuse-farmland','fr-cover-crops']]
      ].map(([key,size,seed,shade,hue,layers])=>({
        id:'fr-tex-'+key,modifier:'grass',url:ow.tex_grass,size,seed,shade,hue,layers
      })),
      {id:'fr-tex-woods',modifier:'grass',url:ow.tex_woods,layers:['fr-landcover-wood']},
      {id:'fr-tex-wetland',modifier:'grass',url:ow.tex_wetland,layers:['fr-landcover-wetland']},
      {id:'fr-tex-water',modifier:'water',url:'assets/field/water-frames.png'},
      {id:'fr-tex-sand',url:ow.tex_sand,layers:['fr-landcover-sand','fr-desert','fr-sand-base','fr-playground']},
      {id:'fr-tex-concrete',url:ow.tex_concrete,layers:['fr-landuse-plaza']},
      {id:'fr-tex-rock',url:ow.tex_rock,layers:['fr-landcover-rock','fr-basalt-base']},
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
    shadeShallows, rippleStrength, localWater, waveOpacity, waveRange, fadeWater, groundSignals, updateGround,
    inCity:map=>!!terrainMaps.get(map)?.city,
    nearbyVolcano:map=>!!terrainMaps.get(map)?.volcano,
    buildingHeight,
    createFireRedMapStyle: createFireRedMapStyle,
    createRasterMapStyle: createRasterMapStyle,
    waterFps, tickWater, applyFireRedTexturesToMap, updateSurfaceWeather, bloomCells, bloomVisibility, setFlowerPosition,
    injectFireRedUiFrames: injectFireRedUiFrames,
    getRedSpriteUrl: getRedSpriteUrl,
    drawOfficialRedSprite: drawOfficialRedSprite,
    drawOfficialNpcSprite: drawOfficialNpcSprite,
    drawOfficialNurseSprite: drawOfficialNurseSprite,
    getWorldAssetUrl: getWorldAssetUrl,
    getItemIconUrl: getItemIconUrl
  };
})(window);
