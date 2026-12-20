// The existing encounter UI sits above the live field. This module only owns
// the camera, temporary layer visibility and the foreground during the cut.
(function (P) {
  'use strict';
  const overlayIds = ['eco-explored-fill','eco-radius-line','eco-trail-line','eco-surf-trail','eco-footsteps','eco-flash-grad'];
  const buildings = ['fr-building','fr-building-shadow'];
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function terrainAt(map, point, biome) {
    const terrain = { freshwater:'pond', saltwater:'water', wetland:'pond', beach:'sand',
      desert:'sand', cave:'cave', mountain:'mountain', volcanic:'mountain', alpine:'mountain',
      forest:'longgrass', rainforest:'longgrass', grassland:'longgrass' };
    if (biome === 'cave') return 'cave';
    const surface = {'fr-water':biome === 'freshwater' ? 'pond' : 'water',
      'fr-landcover-wood':'longgrass','fr-landcover-sand':'sand','fr-landcover-rock':'mountain',
      'fr-landcover-grass':'grass','fr-landuse-park':'grass','fr-park':'grass'};
    const layers = Object.keys(surface).filter(id => map.getLayer(id));
    if (layers.length) {
      const hit = map.queryRenderedFeatures(map.project(point),{layers})[0];
      if (hit) return surface[hit.layer.id];
    }
    return terrain[biome] || 'grass';
  }

  // Decode the supplied GBA tile layout once. The upper bits encode flips
  // and palette selection. The PNGs already carry their own palette.
  const strips = {};
  function loadStrip(name, data) {
    const img = new Image();
    img.onload = () => {
      const raw = atob(data.layout);
      const cols = img.width / 8;
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 112;
      const ctx = canvas.getContext('2d');
      let top = canvas.height;
      for (let i=0; i<raw.length/2; i++) {
        const tile = raw.charCodeAt(i*2) | (raw.charCodeAt(i*2+1)<<8);
        const id = tile & 1023;
        if (!id) continue;
        const x = (i%32)*8, y = Math.floor(i/32)*8;
        top = Math.min(top,y);
        ctx.setTransform(tile&1024 ? -1 : 1,0,0,tile&2048 ? -1 : 1,x+4,y+4);
        ctx.drawImage(img,id%cols*8,Math.floor(id/cols)*8,8,8,-4,-4,8,8);
      }
      if (top < canvas.height) strips[name] = {canvas,top};
    };
    img.src = data.image;
  }
  for (const [name,data] of Object.entries(P.EncounterTerrain || {})) loadStrip(name,data);

  function foreground(name) {
    const strip = strips[name];
    if (!strip) return null;
    const wipe = document.createElement('div');
    wipe.className = 'enc-foreground';
    wipe.dataset.terrain = name;
    wipe.setAttribute('aria-hidden','true');
    for (let i=0; i<2; i++) {
      const band = document.createElement('canvas');
      band.width = strip.canvas.width;
      band.height = strip.canvas.height - strip.top;
      band.getContext('2d').drawImage(strip.canvas,0,-strip.top);
      wipe.appendChild(band);
    }
    return wipe;
  }

  function create({getMap, getReturnPoint, onRestore}) {
    const box = document.getElementById('encounter-box');
    const stage = document.getElementById('enc-stage');
    const field = document.getElementById('tab-play');
    let current = null;
    function mask(s) {
      const map = s.map;
      for (const id of overlayIds) {
        if (!map.getLayer(id)) continue;
        const old = map.getLayoutProperty(id,'visibility');
        s.undo.push(() => map.setLayoutProperty(id,'visibility',old ?? 'visible'));
        map.setLayoutProperty(id,'visibility','none');
      }
      // Filter complete footprints by distance, including ones that straddle
      // the edge of the clearing. The rest of the skyline stays in the scene.
      const outside = ['>=',['distance',{type:'Point',coordinates:s.point}],32];
      for (const id of buildings) {
        if (!map.getLayer(id)) continue;
        const old = map.getFilter(id);
        s.undo.push(() => map.setFilter(id,old || null));
        map.setFilter(id,old ? ['all',old,outside] : outside);
      }
    }

    function frame(s, duration) {
      const {map, battle} = s;
      const pin = document.getElementById('enc-wild-center');
      const shadow = document.getElementById('enc-wild-shadow');
      // Match the encounter's ground contact, including the existing CSS
      // shift into the upper-right battle position. Never move the hit zones.
      const h = stage.clientHeight;
      const base = pin.offsetHeight/2 - 8 - shadow.offsetHeight/2;
      const x = battle ? 56 : 0;
      const y = h*0.04 + (battle ? base*0.84 - 68 : base);
      const padding = {top:Math.max(0,2*y),bottom:Math.max(0,-2*y),left:2*x,right:0};
      map.easeTo({center:s.point, zoom:Math.max(20, s.home.zoom+1.9), padding,
        pitch:s.home.pitch, bearing:s.home.bearing, duration:reduced()?0:duration});
    }
    function finishIntro(s) {
      clearTimeout(s.intro);
      s.wipe?.remove();
      s.marker?.classList.remove('encounter-target');
      box.classList.remove('enc-arriving');
      stage.inert = false;
    }
    function restore(s) {
      if (current !== s) return;
      clearTimeout(s.exit);
      s.map.off('moveend',s.done);
      s.map.off('resize',s.resize);
      finishIntro(s);
      for (const undo of s.undo) {
        try { undo(); } catch (_) { /* The map style was replaced. */ }
      }
      s.map.setMaxZoom(s.maxZoom);
      document.body.classList.remove('field-encounter','enc-throw-focus');
      current = null;
      onRestore();
    }
    function leave() {
      const s = current;
      if (!s || s.leaving) return;
      s.leaving = true;
      finishIntro(s);
      document.body.classList.remove('enc-throw-focus');
      s.map.stop();
      const point = getReturnPoint() || s.home.center;
      const far = Array.isArray(point) && P.WorldApi.haversineMeters(s.point[1],s.point[0],point[1],point[0]) > 250;
      const duration = reduced() || document.hidden || far ? 0 : 460;
      s.map.once('moveend',s.done);
      s.exit = setTimeout(s.done,duration+160);
      s.map.easeTo({...s.home,center:point,duration});
    }
    function sync() {
      const s = current;
      if (!s || s.leaving) return;
      if (box.hidden) return leave();
      document.body.classList.toggle('enc-throw-focus',stage.classList.contains('catch-focus'));
      const battle = stage.classList.contains('in-battle-mode');
      if (battle !== s.battle) {
        s.battle = battle;
        frame(s,590);
      }
    }
    const observer = new MutationObserver(sync);
    observer.observe(box,{attributes:true,attributeFilter:['hidden']});
    observer.observe(stage,{attributes:true,attributeFilter:['class']});

    function enter(target, biome, battle = false) {
      const map = getMap();
      if (!map || !field.clientHeight || box.hidden || !Number.isFinite(target?.lat) || !Number.isFinite(target.lon)) return;
      if (map.getCanvas().width === 0 || !map.getStyle()?.layers?.length) return;
      if (current) restore(current);
      const point = [target.lon,target.lat];
      map.stop();
      const home = {center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),
        bearing:map.getBearing(),padding:map.getPadding()};
      const s = current = {map,point,home,battle,maxZoom:map.getMaxZoom(),undo:[],marker:target.marker?.getElement()};
      s.done = () => restore(s);
      s.resize = () => { if (current === s && !s.leaving) frame(s,0); };
      try {
        const name = terrainAt(map,point,biome);
        mask(s);
        map.setMaxZoom(Math.max(21,s.maxZoom));
        map.on('resize',s.resize);
        document.getElementById('toast-stack')?.replaceChildren();
        document.body.classList.add('field-encounter');
        if (!reduced()) {
          stage.inert = true;
          s.marker?.classList.add('encounter-target');
          s.wipe = foreground(name);
          if (s.wipe) box.appendChild(s.wipe);
          box.classList.add('enc-arriving');
          s.intro = setTimeout(() => finishIntro(s),900);
        }
        frame(s,780);
      } catch (error) {
        // Keep the ordinary encounter backdrop usable if the map is unavailable.
        console.warn('Encounter scenery unavailable',error);
        map.jumpTo(home);
        restore(s);
      }
    }
    return {enter, get active(){return !!current;}};
  }
  P.EncounterScene = {create,terrainAt};
})(window.PokeEco);
