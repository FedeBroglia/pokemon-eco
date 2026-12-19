(function (global) {
  'use strict';
  // Reuse the Terrarium source at regional resolution. No changes to MapLibre
  // ground geometry, hit tests, buildings or sprite coordinates.
  const zoom = 11;
  const world = 256 * 2 ** zoom;
  const rad = Math.PI / 180;
  function origin(lat, lon) {
    lat = Math.max(-85, Math.min(85, lat));
    return {
      x: world * (lon + 180) / 360,
      y: world * (0.5 - Math.asinh(Math.tan(lat * rad)) / (2 * Math.PI)),
      scale: 40075016.686 * Math.cos(lat * rad) / world
    };
  }
  function rise(d, delta) {
    const t = Math.max(0, Math.min(1, (d - 200) / 450));
    return t * t * (3 - 2 * t) * Math.max(-0.08 * d, Math.min(0.16 * d, delta));
  }
  function heights(rgb) {
    const result = new Float32Array(rgb.length / 4);
    for (let i = 0; i < result.length; i++) {
      result[i] = rgb[i*4] * 256 + rgb[i*4+1] + rgb[i*4+2] / 256 - 32768;
    }
    return result;
  }
  async function loadTile(key, signal) {
    const url = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + zoom + '/' + key + '.png';
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Elevation unavailable');
    const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
    try {
      const tmp = document.createElement('canvas');
      tmp.width = tmp.height = 256;
      const ctx = tmp.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return heights(ctx.getImageData(0, 0, 256, 256).data);
    } finally { image.close(); }
  }

  function attach(map, options, warn) {
    const canvas = document.createElement('canvas');
    const haze = document.createElement('div');
    canvas.className = 'distant-relief';
    haze.className = 'distance-haze';
    canvas.hidden = haze.hidden = true;
    map.getCanvas().after(canvas, haze);
    const tiles = new Map(), pending = new Map(), failed = new Map();
    let needed = new Set(), timer, last = 0, retry, lastCamera, lastTint, frame;
    const ctx = canvas.getContext('2d');
    function stop() {
      clearTimeout(retry);
      clearTimeout(timer);
      timer = null;
      for (const req of pending.values()) req.abort();
      pending.clear();
      canvas.hidden = true;
      lastCamera = null;
    }
    async function request(key) {
      const controller = new AbortController();
      pending.set(key, controller);
      const deadline = setTimeout(() => controller.abort(), 10000);
      try {
        const tile = await loadTile(key, controller.signal);
        if (pending.get(key) !== controller) return;
        tiles.set(key, tile);
        if (tiles.size > 9) tiles.delete(tiles.keys().next().value);
      } catch (_) {
        if (pending.get(key) !== controller) return;
        if (!failed.size) warn('Hills unavailable. Keeping the map flat where needed.');
        failed.set(key, Date.now() + 90000);
      } finally {
        clearTimeout(deadline);
        if (pending.get(key) === controller) {
          pending.delete(key);
          lastCamera = null;
          update();
        }
      }
    }
    // Discover tiles along visible rays only, and keep at most two in flight.
    function schedule() {
      clearTimeout(retry);
      for (const [key, time] of failed) {
        if (time <= Date.now() || !needed.has(key)) failed.delete(key);
      }
      for (const [key, req] of pending) {
        if (!needed.has(key)) { pending.delete(key); req.abort(); }
      }
      for (const key of needed) {
        if (tiles.has(key)) {
          const tile = tiles.get(key);
          tiles.delete(key);
          tiles.set(key, tile);
        } else if (pending.size < 2 && !pending.has(key) && !failed.has(key)) request(key);
      }
      if (failed.size) retry = setTimeout(() => { lastCamera = null; update(); }, 91000);
    }
    // Neighbouring samples nearly always share a tile. Avoid a string key
    // allocation and two collection lookups for each point on every ray.
    let tileX, tileY, currentTile;
    function sample(x, y) {
      const ix = Math.floor(x), iy = Math.floor(y);
      const tx = (ix >> 8) & 2047, ty = iy >> 8;
      if (tx !== tileX || ty !== tileY) {
        const key = tx + '/' + ty;
        // Very wide polar views may span more tiles than the cache can hold.
        if (needed.size >= 9 && !needed.has(key)) return NaN;
        tileX = tx;
        tileY = ty;
        needed.add(key);
        currentTile = tiles.get(key);
      }
      const tile = currentTile;
      if (!tile) return NaN;
      const i = (iy & 255) * 256 + (ix & 255);
      const j = (ix & 255) === 255 ? i : i + 1;
      const k = (iy & 255) === 255 ? 0 : 256;
      const a = tile[i] + (x - ix) * (tile[j] - tile[i]);
      const b = tile[i+k] + (x - ix) * (tile[j+k] - tile[i+k]);
      return a + (y - iy) * (b - a);
    }
    function draw() {
      timer = null;
      last = performance.now();
      const { visible, enabled, time, fog } = options();
      const pitch = map.getPitch() * rad;
      if (!visible || document.hidden || pitch < 0.4) {
        haze.hidden = true;
        stop();
        return;
      }
      const el = map.getContainer(), width = el.clientWidth, height = el.clientHeight;
      if (!height || !width) return;
      const { lat, lng } = map.getCenter();
      const pos = origin(lat, lng);
      const bearing = map.getBearing() * rad;
      const z = map.getZoom();
      const pad = map.getPadding();
      const cy = 0.5 + (pad.top - pad.bottom) / (2 * height);
      const s = Math.sin(pitch), c = Math.cos(pitch);
      const focal = 1.5 * height * pos.scale * 2 ** (zoom - z - 1); // metres
      const horizon = Math.max(0, cy - 1.5 * c / s);
      const near = Math.max(horizon + 0.01, cy - 1.5 * 125 * c / (focal + 125 * s));
      const night = time === 'night', twilight = time === 'dawn' || time === 'dusk';
      const tint = night ? '43,76,133' : twilight ? '120,147,205' : '139,193,244';
      const gradient = 'linear-gradient(transparent ' + (horizon * 100) + '%, rgba(' +
        tint + ',' + (fog ? 0.78 : 0.54) + ') ' + (horizon * 100 + 0.4) +
        '%, transparent ' + (near * 100) + '%)';
      haze.hidden = false;
      if (lastTint !== gradient) haze.style.background = lastTint = gradient;
      if (!enabled || !ctx || near < 0.02) { stop(); return; }
      // Ignore sub-pixel GPS jitter on a low resolution distant layer.
      const metresPerWorldPixel = 40075016.686 / world;
      const camera = [width, height, cy, z, pitch, Math.round(bearing * 400), time,
        Math.round(pos.x * metresPerWorldPixel), Math.round(pos.y * metresPerWorldPixel)].join(',');
      if (camera === lastCamera) return;
      lastCamera = camera;
      needed = new Set();
      tileX = tileY = currentTile = null;
      const base = sample(pos.x, pos.y);
      if (!Number.isFinite(base)) { canvas.hidden = true; schedule(); return; }
      const w = Math.min(180, Math.ceil(width / 2)), h = Math.min(384, Math.ceil(height / 2));
      if (!frame || canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        frame = ctx.createImageData(w, h);
      }
      const pixels = frame.data;
      pixels.fill(0);
      const sin = Math.sin(bearing), cos = Math.cos(bearing);
      const light = night ? 0.34 : twilight ? 0.72 : 1;
      // Front-to-back projection. Only draw terrain above the previous ridge.
      for (let x = 0; x < w; x++) {
        const ray = ((x + 0.5) / w - 0.5) * width / (1.5 * height);
        let top = Math.max(0, Math.round(h * (cy - 1.5 * 200*c / (focal + 200*s)))), prev = 0;
        for (let d = 200; d <= 3200 && top > 0; d *= 1.055) {
          const side = ray * (focal + d * s);
          const alt = sample(pos.x + (d * sin + side * cos) / pos.scale,
            pos.y - (d * cos - side * sin) / pos.scale);
          const dz = Number.isFinite(alt) ? rise(d, alt - base) : 0;
          const y = Math.max(0, Math.round(h * (cy - 1.5 * (d*c + dz*s) / (focal + d*s - dz*c))));
          const shade = Math.max(-24, Math.min(24, (dz - prev) * 220 / d));
          prev = dz;
          if (y >= top) continue;
          const far = d / 3200;
          const alpha = Math.min(235, Math.abs(dz) * 6) * Math.min(1, (1 - far) * 6);
          if (alpha > 1) {
            const r = (74 + 88 * far - shade) * light;
            const g = (148 + 46 * far - shade) * light;
            const b = (132 + 99 * far - shade) * light + (night ? 28 : 0);
            for (let row = y; row < top; row++) {
              const i = (row * w + x) * 4;
              pixels[i] = r; pixels[i+1] = g; pixels[i+2] = b; pixels[i+3] = alpha;
            }
          }
          top = y;
        }
      }
      ctx.putImageData(frame, 0, 0);
      canvas.hidden = false;
      schedule();
    }
    function update() {
      if (!timer) timer = setTimeout(draw, Math.max(0, last + 66 - performance.now()));
    }
    map.on('move', update);
    map.on('resize', update);
    document.addEventListener('visibilitychange', update);
    map.once('remove', () => {
      document.removeEventListener('visibilitychange', update);
      stop();
      tiles.clear();
      currentTile = null;
      canvas.remove();
      haze.remove();
    });
    update();
    return { update };
  }
  global.PokeEco.Landscape = { attach, origin, heights, rise };
})(window);
