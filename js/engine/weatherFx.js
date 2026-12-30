/* ==========================================================================
 * Pokémon Eco — Live GBA Weather, Real Sun/Moon & 3D Pixel-Art Noise Clouds
 * - Real-world Sun position & Phase-Accurate Pixel-Art Moon synced to camera
 *   compass bearing & pitch for whatever city/location you teleport to!
 * - Procedural FBM Value-Noise Clouds projected onto a 3D perspective sky
 *   plane in crisp pixel art (follows camera rotation & pitch!).
 * - Pixel-art Rain, Thunderstorm Lightning, Snow, Sunbeams, Wind Leaves & Fog.
 * ========================================================================== */
(function (global) {
  'use strict';
  const {setInterval}=window.PokeEco?.clock || window;

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  // --- Tileable 2D FBM Value Noise for Realistic Pixel-Art Clouds ---
  const NOISE_N = 64;
  const NOISE_GRID = new Float32Array(NOISE_N * NOISE_N);
  (function initNoise() {
    let seed = 133742;
    for (let i = 0; i < NOISE_N * NOISE_N; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      NOISE_GRID[i] = (seed & 0xffff) / 65535;
    }
  })();

  function sampleTileNoise(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % NOISE_N) + NOISE_N) % NOISE_N;
    const y0 = ((yi % NOISE_N) + NOISE_N) % NOISE_N;
    const x1 = (x0 + 1) % NOISE_N;
    const y1 = (y0 + 1) % NOISE_N;
    const n00 = NOISE_GRID[y0 * NOISE_N + x0];
    const n10 = NOISE_GRID[y0 * NOISE_N + x1];
    const n01 = NOISE_GRID[y1 * NOISE_N + x0];
    const n11 = NOISE_GRID[y1 * NOISE_N + x1];
    const nx0 = n00 + (n10 - n00) * u;
    const nx1 = n01 + (n11 - n01) * u;
    return nx0 + (nx1 - nx0) * v;
  }

  function fbmCloud(x, y) {
    let val = 0;
    let amp = 0.54;
    let freq = 1;
    for (let o = 0; o < 4; o++) {
      val += amp * sampleTileNoise(x * freq, y * freq);
      freq *= 2;
      amp *= 0.48;
    }
    return val;
  }

  function wrapAngle180(deg) {
    let a = ((deg % 360) + 540) % 360 - 180;
    return a;
  }

  function WeatherOverlay(containerEl) {
    this.container = containerEl;
    this.skyCanvas = null;
    this.skyCtx = null;
    this.shadowCanvas = null;
    this.shadowCtx = null;
    this.canvas = null;
    this.ctx = null;
    this.weather = 'partly_cloudy';
    this.thunderstorm = false;
    this.time = 'day';
    this.season = 'Spring';
    this.rainMm = 0;
    this.windKmh = 8;
    this.cloudCoverPct = 35;
    this.lat = 40.78;
    this.lon = -73.97;
    this.utcOffsetSec = null;
    this.bearingDeg = 0;
    this.pitchDeg = 60;
    this.topPadPx = 0;
    this.particles = [];
    this.splashes = [];
    this.stars = [];
    this.flashAlpha = 0;
    this.nextFlashAt = 0;
    this.timerId = null;
    this.tick = 0;
    this.cloudDriftX = 0;
    this.cloudDriftZ = 0;

    for (let i = 0; i < 96; i++) {
      this.stars.push({
        az: (i * 137.5) % 360,
        alt: 1 + Math.abs((Math.sin(i * 43.17) * 43758.54) % 16),
        phase: (i * 0.7) % (Math.PI * 2),
        big: i % 5 === 0
      });
    }

    if (containerEl) this._init();
  }

  WeatherOverlay.prototype._init = function () {
    // 1. Sky Celestial & 3D Pixel-Art Cloud Canvas (sits strictly BEHIND MapLibre ground/buildings at z:5!)
    const sc = document.createElement('canvas');
    sc.className = 'sky-celestial-canvas';
    this.container.appendChild(sc);
    this.skyCanvas = sc;
    this.skyCtx = sc.getContext('2d');

    // 1b. Ground Cloud Shadow Canvas (casts soft drifting pixel-art cloud shadows onto the tilted map at z:14, BELOW sprites!)
    const shc = document.createElement('canvas');
    shc.className = 'cloud-shadow-canvas';
    this.container.appendChild(shc);
    this.shadowCanvas = shc;
    this.shadowCtx = shc.getContext('2d');

    // 2. Foreground Weather FX Canvas (Rain, Snow, Wind Leaves, Fog, Lightning)
    const c = document.createElement('canvas');
    c.className = 'weather-fx-canvas';
    this.container.appendChild(c);
    this.canvas = c;
    this.ctx = c.getContext('2d');

    this._resize();
    this._seedParticles();

    const self = this;
    global.addEventListener('resize', function () { self._resize(); });
    this.timerId = setInterval(function () {
      if (document.hidden || self.container.hidden || (self.isPaused && self.isPaused())) return;
      self._step();
    }, 40); // ~25 FPS crisp GBA weather & 3D pixel clouds
  };

  WeatherOverlay.prototype._resize = function () {
    if (!this.canvas || !this.container) return;
    const w = Math.max(200, this.container.clientWidth || 400);
    const h = Math.max(180, this.container.clientHeight || 300);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    // Crisp pixelated internal resolution (1/3 scale upscaled nearest-neighbor) for Sun, Moon & 3D FBM Clouds!
    const sw = Math.max(96, Math.round(w / 3));
    const sh = Math.max(64, Math.round(h / 3));
    if (this.skyCanvas && (this.skyCanvas.width !== sw || this.skyCanvas.height !== sh)) {
      this.skyCanvas.width = sw;
      this.skyCanvas.height = sh;
    }
    if (this.shadowCanvas && (this.shadowCanvas.width !== sw || this.shadowCanvas.height !== sh)) {
      this.shadowRows=null;
      this.shadowCanvas.width = sw;
      this.shadowCanvas.height = sh;
    }
  };

  WeatherOverlay.prototype.setCamera = function (bearingDeg, pitchDeg, topPadPx, map) {
    if(map) {
      this.groundMap=map;
      this.shadowRows=null;
    }
    this.bearingDeg = typeof bearingDeg === 'number' ? bearingDeg : 0;
    this.pitchDeg = typeof pitchDeg === 'number' ? pitchDeg : 60;
    if (typeof topPadPx === 'number') this.topPadPx = topPadPx;
  };

  WeatherOverlay.prototype.setEnv = function (env) {
    if (!env) return;
    this.field=env;
    this.regional=PokeEco.WorldApi?.regionalWeather?.(env);
    this.citySky=env.biome==='city'||env.biome==='urban';
    this.conditionPreview=env.conditionPreview;
    const nextW = env.weather || 'partly_cloudy';
    const nextT = !!env.thunderstorm;
    const changed = nextW !== this.weather || nextT !== this.thunderstorm;
    this.weather = nextW;
    this.thunderstorm = nextT;
    this.time = env.time || 'day';
    this.bloodMoon = env.astroEvent === 'Blood Moon';
    this.season = env.season || 'Spring';
    this.rainMm = env.rainMm || 0;
    this.windKmh = env.windKmh || 8;
    this.flashActive = !!env.flashActive;
    this.cloudCoverPct = typeof env.cloudCoverPct === 'number' ? env.cloudCoverPct : 35;
    if (typeof env.lat === 'number') this.lat = env.lat;
    if (typeof env.lon === 'number') this.lon = env.lon;
    if (typeof env.utcOffsetSec === 'number') this.utcOffsetSec = env.utcOffsetSec;
    if (changed) {
      this._seedParticles();
      if (this.thunderstorm) this.nextFlashAt = Date.now() + 2500 + Math.random() * 4000;
    }
  };

  WeatherOverlay.prototype._seedParticles = function () {
    this._resize();
    const w = this.canvas ? this.canvas.width : 400;
    const h = this.canvas ? this.canvas.height : 300;
    this.particles = [];
    this.splashes = [];

    if (this.weather === 'rain') {
      const count = this.thunderstorm ? 95 : (this.rainMm >= 4 ? 80 : 58);
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: Math.random() * (w + 80),
          y: Math.random() * h,
          len: 8 + Math.floor(Math.random() * 7),
          vy: 7 + Math.random() * 5,
          vx: -2.5 - Math.random() * 1.5
        });
      }
    } else if (this.weather === 'snow') {
      for (let i = 0; i < 65; i++) {
        this.particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          sz: Math.random() < 0.45 ? 3 : 2,
          vy: 0.7 + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2
        });
      }
    } else if (this.weather === 'windy') {
      for (let i = 0; i < 22; i++) {
        this.particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: 3.4 + Math.random() * 2.8,
          vy: 0.4 + Math.random() * 0.9,
          phase: Math.random() * Math.PI * 2,
          isLeaf: i < 14
        });
      }
    } else if (this.weather === 'fog') {
      for (let i = 0; i < 8; i++) {
        this.particles.push({
          x: Math.random() * w,
          y: (i / 8) * h + Math.random() * 20,
          bw: 150 + Math.random() * 180,
          bh: 28 + Math.random() * 34,
          vx: 0.35 + Math.random() * 0.45
        });
      }
    } else if (this.weather === 'clear') {
      for (let i = 0; i < 18; i++) {
        this.particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          phase: Math.random() * Math.PI * 2,
          vx: 0.25 + Math.random() * 0.35,
          vy: -0.15 + Math.random() * 0.3
        });
      }
    }
  };

  // Draws crisp pixel-art Sun, Phase-Accurate Moon, Stars & 3D Perspective FBM Noise Clouds!
  // Project onto the sky canvas so the tint stops at the moving horizon,
  // underneath clouds, stars and scenery. Keep sunrise and sunset untouched.
  function tintHorizon(ctx,width,height,time,city){
    if(height<3||!(time==='day'||(time==='night'&&city)))return;
    const color=city?'255,217,121':'10,38,80';
    const opacity=city ? (time==='night' ? .145 : .16) : .18;
    const band=ctx.createLinearGradient(0,height*(city ? .56 : .4),0,height);
    band.addColorStop(0,'rgba('+color+',0)');
    band.addColorStop(.55,'rgba('+color+','+opacity*.27+')');
    band.addColorStop(1,'rgba('+color+','+opacity+')');
    ctx.fillStyle=band;
    ctx.fillRect(0,0,width,height);
  }
  WeatherOverlay.tintHorizon=tintHorizon;
  WeatherOverlay.prototype._renderSkyAnd3dClouds = function () {
    if (!this.skyCtx || !this.skyCanvas) return;
    const ctx = this.skyCtx;
    const sw = this.skyCanvas.width;
    const sh = this.skyCanvas.height;
    ctx.clearRect(0, 0, sw, sh);
    ctx.imageSmoothingEnabled = false;
    if (this.shadowCtx && this.shadowCanvas) {
      this.shadowCtx.clearRect(0, 0, sw, sh);
      this.shadowCtx.imageSmoothingEnabled = false;
    }

    const pitch = this.pitchDeg || 0;
    // Exact MapLibre GL projective WebGL horizon calculation (vertical FOV = 36.87 deg)!
    // Guarantees Sun, Moon, Stars & 3D Clouds NEVER overlap the tilted ground plane!
    const halfFovRad = (36.87 / 2) * (Math.PI / 180);
    const focalPx = sh / (2 * Math.tan(halfFovRad));
    const padSh = (this.topPadPx || 0) / 3;
    const centerY = (sh + padSh) * 0.5;
    const trueHorizonY = centerY - focalPx * Math.tan(((90 - pitch) * Math.PI) / 180);
    const horizonY = trueHorizonY <= 2 ? 0 : Math.min(Math.round(sh * 0.55), Math.round(trueHorizonY + 4));

    this.horizonFraction=horizonY/sh;
    // Strictly clip ALL sky elements (Stars, Sun, Moon, 3D Clouds) ABOVE the true horizon line!
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, sw, horizonY);
    ctx.clip();

    const WorldApi = PokeEco.WorldApi;
    const astro = (WorldApi && WorldApi.getSolarLunarSkyState)
      ? WorldApi.getSolarLunarSkyState(new Date(), this.lat, this.lon, this.utcOffsetSec)
      : { sunAltDeg: 35, sunAzDeg: 180, moonAltDeg: -20, moonAzDeg: 0, moonCycle: 0.5, moonIllum: 100 };

    const event=PokeEco.SkyLight?.sample(this);
    if(event?.sun)Object.assign(astro,{sunAltDeg:event.sun.alt,sunAzDeg:event.sun.az,moonAltDeg:-90});
    if(event?.moon)Object.assign(astro,{moonAltDeg:event.moon.alt,moonAzDeg:event.moon.az,moonCycle:.5});
    const preview=this.conditionPreview;
    if(preview?.time){
      // Keep the sample sun or moon above the horizon even from the wrong time zone.
      const dark=this.time==='night';
      astro.sunAltDeg=dark?-20:this.time==='day'?10:3;
      astro.sunAzDeg=this.bearingDeg+16;
      astro.moonAltDeg=dark?7:-20;
      astro.moonAzDeg=this.bearingDeg-12;
      if(preview.cycle!=null)astro.moonCycle=preview.cycle;
    }
    tintHorizon(ctx,sw,horizonY,this.time,this.citySky||PokeEco.GbaAssets?.inCity?.(this.groundMap));
    // Shade the sky before painting the Sun, so the corona keeps its white rim.
    if(event?.id==='solar'){
      const shadow=ctx.createLinearGradient(0,0,0,horizonY);
      shadow.addColorStop(0,'rgba(9,16,55,'+(.58*event.strength)+')');
      shadow.addColorStop(1,'rgba(66,48,79,'+(.12*event.strength)+')');
      ctx.fillStyle=shadow;ctx.fillRect(0,0,sw,horizonY);
    }
    // 1. Twinkling Pixel Stars at Night (when not heavily overcast)
    if (this.time === 'night' && this.weather !== 'rain' && this.weather !== 'cloudy') {
      if(PokeEco.Meteors?.active(this)){
        ctx.fillStyle='rgba(67,52,154,.24)';ctx.fillRect(0,0,sw,horizonY);
        if(!global.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
          const clock=Date.now(),period=preview?.id==='meteor'?2500:17000,n=Math.floor(clock/period),p=clock%period/900;
          if(p<1){
            // Draw earlier positions on the same ray as the moving head.
            const dx=(n%2===0?1:-1)*sw*.27,dy=horizonY*.7;
            const steps=Math.max(1,Math.abs(dx),dy),tail=Math.min(Math.ceil(steps*p),n%4===0?32:20);
            const x0=sw*(.32+(n*17%37)/100),y0=horizonY*.08;
            for(let i=tail;i>=0;i--){
              const u=p-i/steps;
              ctx.fillStyle='rgba(226,243,255,'+((1-i/(tail+1))*Math.sin(p*Math.PI))+')';
              ctx.fillRect(Math.round(x0+dx*u),Math.round(y0+dy*u),2,i<3||n%4===0?2:1);
            }
          }
        }
      }
      for (let i = 0; i < this.stars.length; i++) {
        const st = this.stars[i];
        const dAz = wrapAngle180(st.az - this.bearingDeg);
        if (Math.abs(dAz) > 62) continue;
        const sx = Math.round((0.5 + dAz / 110) * sw);
        const sy = Math.round(horizonY - (st.alt / 18) * horizonY);
        if (sy < 1 || sy >= horizonY - 2) continue;
        const tw = 0.78 + 0.22 * Math.sin(this.tick * 0.14 + st.phase);
        ctx.fillStyle = 'rgba(241, 245, 255, ' + tw.toFixed(2) + ')';
        ctx.fillRect(sx, sy, st.big ? 2 : 1, 1);
      }
    }

    // 2. Real-World Pixel-Art Sun (true azimuth & altitude — naturally sets UNDER the true clipped horizon!)
    if (astro.sunAltDeg > -4 && this.time !== 'night') {
      const dAz = wrapAngle180(astro.sunAzDeg - this.bearingDeg);
      if (Math.abs(dAz) <= 68) {
        const sx = Math.round((0.5 + dAz / 115) * sw);
        const sy = Math.round(horizonY - focalPx * Math.tan((astro.sunAltDeg * Math.PI) / 180));
        const isLow = astro.sunAltDeg < 14 || this.time === 'dawn' || this.time === 'dusk';
        const r = isLow ? 8 : 7;

        for (let py = -r - 4; py <= r + 4; py++) {
          for (let px = -r - 4; px <= r + 4; px++) {
            const dist = Math.hypot(px, py);
            if (dist <= r + 4 && dist > r) {
              const corona=event?.id==='solar'?event.strength:0;
              const glow=(1-(dist-r)/5)*(.45+.55*corona);
              ctx.fillStyle='rgba(255,255,250,'+glow+')';
              ctx.fillRect(sx + px, sy + py, 1, 1);
            } else if (dist <= r) {
              ctx.fillStyle = event?.id==='solar'&&Math.hypot(px/r-event.dx,py/r-event.dy)<=event.radius?'#282943':dist <= r * .8 ? '#ffffff' : (isLow ? '#fff3da' : '#fffff5');
              ctx.fillRect(sx + px, sy + py, 1, 1);
            }
          }
        }
      }
    }

    // 3. Real-World Phase-Accurate Pixel-Art Moon (sets cleanly under the true clipped horizon!)
    if (astro.moonAltDeg > -4) {
      const dAz = wrapAngle180(astro.moonAzDeg - this.bearingDeg);
      if (Math.abs(dAz) <= 68) {
        const mx = Math.round((0.5 + dAz / 115) * sw);
        const my = Math.round(horizonY - focalPx * Math.tan((astro.moonAltDeg * Math.PI) / 180));
        const r = 7;
        const phase = astro.moonCycle; // 0=New, 0.25=FirstQ, 0.5=Full, 0.75=LastQ
        const isDay = this.time === 'day';
        const baseAlpha = isDay ? 0.42 : 0.96;

        // Exact 3D spherical terminator math for true Moon phase rendering!
        const phaseAngle = phase * Math.PI * 2;
        const sunDirX = Math.sin(phaseAngle);
        const sunDirZ = -Math.cos(phaseAngle);

        for (let py = -r; py <= r; py++) {
          for (let px = -r; px <= r; px++) {
            const nx = px / r;
            const ny = py / r;
            const r2 = nx * nx + ny * ny;
            if (r2 > 1.0) continue;
            const nz = Math.sqrt(Math.max(0, 1 - r2));
            const lit = (nx * sunDirX + nz * sunDirZ) > -0.04;
            if (lit) {
              // Subtle pixel moon craters
              const crater = ((px * 3 + py * 5) & 7) === 0;
              ctx.fillStyle = event?.id==='blood' ? 'rgba('+Math.round((crater?81:115)+(crater?107:135)*event.copper)+','+Math.round((crater?100:136)-(crater?27:5)*event.copper)+','+Math.round((crater?127:179)-(crater?69:94)*event.copper)+','+baseAlpha+')' : event?.id==='lunar'&&px<r*(event.strength*2-1)?(crater?'#51647f':'#7388b3'):crater
                ? ('rgba(203, 213, 225, ' + baseAlpha.toFixed(2) + ')')
                : ('rgba(248, 250, 252, ' + baseAlpha.toFixed(2) + ')');
              ctx.fillRect(mx + px, my + py, 1, 1);
            } else if (!isDay) {
              ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
              ctx.fillRect(mx + px, my + py, 1, 1);
            }
          }
        }
      }
    }

    // 4. Realistic 3D Perspective Pixel-Art FBM Noise Clouds!
    // Coverage threshold tuned by real weather & cloudCoverPct
    let coverage = this.cloudCoverPct / 100;
    if (this.weather === 'clear') coverage = Math.min(coverage, 0.22);
    else if (this.weather === 'partly_cloudy') coverage = Math.max(coverage, 0.44);
    else if (this.weather === 'cloudy') coverage = Math.max(coverage, 0.72);
    else if (this.weather === 'rain' || this.weather === 'snow') coverage = Math.max(coverage, 0.84);
    if (coverage < 0.14) {
      ctx.restore();
      return;
    }

    // Realistic wind-driven cloud speed: nearly still in calm air (<10 km/h), brisk in strong winds (>25 km/h)!
    const windSpd = Math.max(0, this.windKmh || 0);
    const windStep = windSpd < 6 ? 0.0004 : (0.0005 + Math.pow(windSpd / 35, 1.45) * 0.0055);
    this.cloudDriftX += windStep;
    this.cloudDriftZ += windStep * 0.32;

    const thresh = 0.69 - coverage * 0.34;
    const bearingRad = (this.bearingDeg * Math.PI) / 180;
    const cosB = Math.cos(bearingRad);
    const sinB = Math.sin(bearingRad);

    // Cloud palette reacts to live Time of Day & Storminess!
    const isStorm = this.weather === 'rain' || this.thunderstorm;
    let hiCol, midCol, loCol;
    if (this.time === 'night') {
      hiCol = isStorm ? [51, 65, 85] : [100, 116, 139];
      midCol = isStorm ? [30, 41, 59] : [51, 65, 85];
      loCol = [15, 23, 42];
    } else if (this.time === 'dawn' || this.time === 'dusk') {
      hiCol = isStorm ? [180, 140, 130] : [255, 237, 213];
      midCol = isStorm ? [120, 95, 100] : [251, 146, 60];
      loCol = [154, 52, 18];
    } else if (isStorm) {
      hiCol = [148, 163, 184];
      midCol = [100, 116, 139];
      loCol = [71, 85, 105];
    } else {
      hiCol = [255, 255, 255];
      midCol = [226, 232, 240];
      loCol = [148, 163, 184];
    }

    // Project every 2x2 pixel block strictly into the UPPER sky cloud ceiling (exact MapLibre camera basis!)
    // Fixed rotation sign: worldE = camX*cosB + camZ*sinB, worldN = -camX*sinB + camZ*cosB so clouds stay 100% STATIC in world space when rotating!
    const step = 2;
    const maxCloudY = Math.max(0, horizonY - 2);
    for (let py = 0; py < maxCloudY; py += step) {
      const elevRad = Math.atan((horizonY - py) / focalPx);
      if (elevRad <= 0.015) continue;
      // Exact 3D ray-plane intersection with high cloud deck!
      const planeDepth = 2.6 / Math.tan(elevRad);
      const edgeFade = Math.min(1, elevRad * 10.0);

      for (let px = 0; px < sw; px += step) {
        const screenX = (px - sw * 0.5) / focalPx;
        const wx0 = screenX * planeDepth * 0.38;
        const wz0 = planeDepth * 0.38;
        const wx = wx0 * cosB + wz0 * sinB + this.cloudDriftX;
        const wz = -wx0 * sinB + wz0 * cosB + this.cloudDriftZ;

        const n = fbmCloud(wx * 0.48, wz * 0.48);
        if (n <= thresh) continue;

        const density = Math.min(1, (n - thresh) / Math.max(0.12, 0.92 - thresh));
        const alpha = Math.min(0.86, density * 0.90 * edgeFade);
        if (alpha < 0.12) continue;

        const c = density > 0.62 ? hiCol : density > 0.30 ? midCol : loCol;
        ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + alpha.toFixed(2) + ')';
        ctx.fillRect(px, py, step, step);
      }
    }
    ctx.restore();

    // 5. Cast Soft Pixel-Art Cloud Shadows onto the Tilted Ground Plane (below horizon, z:14, synced to the sky clouds!)
    if (this.shadowCtx && this.time !== 'night' && coverage >= 0.22 && this.weather !== 'fog') {
      const sctx = this.shadowCtx;
      const gStep = 3;
      const startGy = horizonY ? horizonY + 2 : 0;
      const maxShadowA = this.weather === 'rain' ? 0.18 : 0.28;
      // Unproject two endpoints once per scan line. Under a pitched, flat map,
      // Mercator coordinates vary linearly across that row. Camera changes
      // invalidate it. Cloud drift alone doesn't require a new projection.
      const map=this.groundMap;
      if(!map) return;
      const rows=this.shadowRows ||= [];
      const project=(x,y)=>{
        const p=map.unproject([x*this.canvas.width/sw,y*this.canvas.height/sh]);
        return [p.lng/360*40075017/92,Math.asinh(Math.tan(p.lat*Math.PI/180))/(2*Math.PI)*40075017/92];
      };
      for (let py = startGy; py < sh; py += gStep) {
        const depRad = Math.atan((py - trueHorizonY) / focalPx);
        if (depRad <= 0.03) continue;
        const gDepth = 1.75 / Math.tan(depRad);
        if (gDepth > 18) continue;
        const distFade = Math.min(1, depRad * 5.0) * Math.max(0, 1 - gDepth / 18);
        if (distFade < 0.08) continue;

        if(!rows[py]) {
          const [x,z]=project(0,py), [right,end]=project(sw,py);
          rows[py]={x,z,dx:(right-x)/sw,dz:(end-z)/sw};
        }
        const row=rows[py];
        for (let px = 0; px < sw; px += gStep) {
          const wx = row.x + px*row.dx + this.cloudDriftX;
          const wz = row.z + px*row.dz + this.cloudDriftZ;
          const n = fbmCloud(wx * .48, wz * .48);
          if (n <= thresh + 0.04) continue;
          const density = Math.min(1, (n - thresh - 0.04) / Math.max(0.14, 0.90 - thresh));
          const sa = density * maxShadowA * distFade;
          if (sa < 0.025) continue;
          sctx.fillStyle = 'rgba(15, 28, 52, ' + sa.toFixed(2) + ')';
          sctx.fillRect(px, py, gStep, gStep);
        }
      }
    }
  };

  // Small pixel masks are rasterized once per effect, then reused on the
  // existing weather canvas. No new animation loop, map layers or requests.
  const strips={};
  function tile(name,rows,color){
    if(strips[name])return strips[name];
    const c=document.createElement('canvas');
    c.width=Math.max(...rows.map(s=>s.length)); c.height=rows.length;
    const ctx=c.getContext('2d');
    ctx.fillStyle=color;
    rows.forEach((row,y)=>[...row].forEach((v,x)=>{if(v!==' '){ctx.globalAlpha=+v/9;ctx.fillRect(x,y,1,1);}}));
    return strips[name]=c;
  }
  function regionalLayer(ctx,w,h,t,r){
    if(!r?.labels.length)return;
    ctx.save();
    function sweep(sprite,n,size,speed,dy,alpha,low=false){
      for(let i=0;i<n;i++){
        const width=sprite.width*size;
        const x=(i*137+t*speed)%(w+width)-width;
        const y=((i*71+t*dy)%(low?h*.29:h))+(low?h*.71:0);
        ctx.globalAlpha=alpha*(.7+.3*Math.sin(.05*t+i));
        ctx.drawImage(sprite,Math.round(x),Math.round(y),width,sprite.height*size);
      }
    }
    if(r.fog)sweep(tile('mist',['      2334      12','   23466666544554321','123566777776655443321',' 1233321     22332'],'#c4f3fb'),7,Math.max(3,Math.round(w/40)),.44,0,.23);
    if(r.dust){
      ctx.fillStyle='rgba(196,125,50,.11)';ctx.fillRect(0,0,w,h);
      sweep(tile('sand',['   24    5','1   36789','  3     3  6'],'#eab769'),26,2,3.7,.27,.66);
    }
    if(r.monsoon)sweep(tile('sheets',['   3   3','  5    5','  8   6',' 6    9',' 3   6','     3'],'#94ddff'),42,2,1,6,.6);
    if(r.highWater)sweep(tile('foam',['   4      4','  797    797','85   5885   58','    323333'],'#93e9f5'),8,2,.7,0,.5,true);
    ctx.restore();
  }
  // Reuse the weather canvas. At most two world positions are projected per frame.
  function fieldHints(layer,ctx,w,h,t){
    const e=layer.field;
    if(!e||PokeEco.shortMotion)return;
    const event=e.fieldEvent?.kind, water=e.onWater||['saltwater','freshwater'].includes(e.biome);
    const horizon=Math.round(h*(layer.horizonFraction||0));
    ctx.save();
    if(e.tempC>=30&&e.time!=='night'&&horizon>12){
      // Offset narrow strips of the existing sky, no framebuffer readback.
      const sky=layer.skyCanvas;
      if(sky?.width)for(let i=0;i<5;i++){
        const y=horizon-12+2*i;
        ctx.globalAlpha=.36;
        ctx.drawImage(sky,0,y*sky.height/h,sky.width,2*sky.height/h,Math.round(2*Math.sin(t*.12+i)),y,w,2);
      }
    }
    if(e.weather!=='rain'&&!e.thunderstorm&&!e.rainMm&&e.lastRainAt<=Date.now()&&Date.now()-e.lastRainAt<7200000){
      ctx.fillStyle='#b5edff';ctx.globalAlpha=.55;
      for(let i=0;i<3;i++){
        const phase=t+139*i;
        ctx.fillRect((i*197+Math.floor(phase/390)*113+71)%w,Math.floor((phase%390)*h/120),2,6);
      }
    }
    if(e.elevationM>=1000||water||event==='upwelling'){
      const air=e.elevationM>=1000&&!water;
      ctx.fillStyle=air?'#ffffff':'#94ecff';
      for(let i=0;i<3;i++){
        const x=Math.round((t*(air?2.6:.48)+167*i)%(w+65))-65;
        const y=Math.floor(h*(air?.36+i*.09:.61+i*.1));
        ctx.globalAlpha=(air?.28:event==='upwelling'?.48:.21)*(.6+.4*Math.sin(i+t*.038));
        for(let k=0;k<6;k++)ctx.fillRect(x+8*k,y+Math.round(Math.sin(k*.7+t*.05)*2),8,air?1:2);
      }
    }
    if(!water&&layer.groundMap?.project&&Number.isFinite(e.lat)&&Number.isFinite(e.lon)){
      const power=event==='electric'||(e.osmTags?.includes('power')&&
        e.rawOsmTags?.some(tag=>/power=(substation|plant|generator|transformer)\b/.test(tag)));
      for(let i=0;i<2;i++){
        const p=(t+i*381)%760;
        if(p>16||!(power||e.soilMoisture>=.32))continue;
        const a=Math.floor((t+i*381)/760)*2.4+i;
        const pt=layer.groundMap.project([e.lon+.00026*Math.sin(a),e.lat+.00026*Math.cos(a)]);
        const x=Math.round(pt.x),y=Math.round(pt.y);
        if(y<horizon)continue;
        ctx.globalAlpha=.8*Math.sin(Math.PI*p/16);
        ctx.fillStyle=power?'#ffca45':'#cbf6ff';
        if(power)for(let k=0;k<5;k++)ctx.fillRect(x+(k%3)*2,y-2*k,3,2);
        if(power)ctx.fillRect(x-3,y,8,2);else ctx.fillRect(x-2,y,5,1);
      }
    }
    if(!water&&e.time==='night'&&!e.thunderstorm&&event!=='fireflies'&&
        ['park','forest','grassland','wetland','garden'].includes(e.biome)){
      ctx.fillStyle='#fff7a2';
      for(let i=0;i<7;i++){
        const x=Math.round(w*(.07+.14*i)+13*Math.sin(t*.015+i*4));
        const y=Math.round(h*(.55+(i*7%9)*.043)+9*Math.cos(t*.023+i));
        ctx.globalAlpha=Math.max(0,Math.sin(t*.03+i*8))*.75;
        ctx.fillRect(x,y,2,2);ctx.globalAlpha*=.18;ctx.fillRect(x-2,y-2,6,6);
      }
    }
    if(['bloom','spores','fireflies','dragons','outbreak'].includes(event)){
      ctx.fillStyle=({bloom:'#ffdc59',fireflies:'#ecff84',spores:'#eff9c7',dragons:'#c2b6ff',outbreak:'#bad783'})[event];
      for(let i=0;i<9;i++){
        ctx.globalAlpha=Math.max(0,Math.sin(t*.046+i))*.74;
        const x=Math.round((i*83+t*.27)%w), y=Math.round(h*(.48+(i*7%11)*.04)+Math.sin(t*.03+i)*13);
        ctx.fillRect(x,y,event==='outbreak'?6:3,3);
      }
    }
    ctx.restore();
  }
  WeatherOverlay.prototype._step = function () {
    if (!this.ctx || !this.canvas) return;
    if (this.tick % 25 === 0) this._resize();
    this.tick += 1;

    // Always render Sun, Phase-Accurate Moon & 3D Pixel-Art FBM Clouds in the sky!
    // Sky noise is expensive. Refresh promptly on rotation, less often when steady.
    if (this.tick % 3 === 1 || this.lastBearing !== this.bearingDeg || this.lastPitch !== this.pitchDeg) {
      this.lastBearing = this.bearingDeg;
      this.lastPitch = this.pitchDeg;
      this._renderSkyAnd3dClouds();
    }

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    regionalLayer(ctx,w,h,this.tick,this.regional);
    fieldHints(this,ctx,w,h,this.tick);
    PokeEco.SkyLight?.tint(ctx,w,h,this,PokeEco.SkyLight.sample(this));

    if (this.weather === 'rain') {
      ctx.fillStyle = this.thunderstorm ? 'rgba(20, 35, 65, 0.16)' : 'rgba(30, 55, 95, 0.09)';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = this.thunderstorm ? 'rgba(210, 238, 255, 0.85)' : 'rgba(185, 228, 255, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.moveTo(Math.round(p.x), Math.round(p.y));
        ctx.lineTo(Math.round(p.x + p.vx * 1.6), Math.round(p.y + p.len));
        p.x += p.vx;
        p.y += p.vy;
        if (p.y > h) {
          if (Math.random() < 0.25 && this.splashes.length < 18) {
            this.splashes.push({ x: p.x, y: h - 4 - Math.random() * (h * 0.75), life: 6 });
          }
          p.y = -12;
          p.x = Math.random() * (w + 90);
        } else if (p.x < -20) {
          p.x = w + 20;
        }
      }
      ctx.stroke();

      for (let s = this.splashes.length - 1; s >= 0; s--) {
        const sp = this.splashes[s];
        const r = (7 - sp.life) * 1.4;
        ctx.strokeStyle = 'rgba(220, 244, 255, ' + (sp.life / 8).toFixed(2) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(Math.round(sp.x), Math.round(sp.y), r, r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
        sp.life -= 1;
        if (sp.life <= 0) this.splashes.splice(s, 1);
      }

      if (this.thunderstorm) {
        if(document.body.classList.contains('field-encounter') || document.getElementById('encounter-box')?.hidden===false){this.flashAlpha=0;return;}
        const now = Date.now();
        if (now >= this.nextFlashAt) {
          this.flashAlpha = 0.65;
          this.nextFlashAt = now + 3500 + Math.random() * 5500;
        }
        if (this.flashAlpha > 0.02) {
          ctx.fillStyle = 'rgba(255, 255, 255, ' + this.flashAlpha.toFixed(2) + ')';
          ctx.fillRect(0, 0, w, h);
          this.flashAlpha *= 0.74;
        }
      }
      return;
    }

    if (this.weather === 'snow') {
      ctx.fillStyle = 'rgba(220, 240, 255, 0.025)';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const sway = Math.sin(this.tick * 0.06 + p.phase) * 0.9;
        p.x += sway;
        p.y += p.vy;
        if (p.y > h + 4) { p.y = -4; p.x = Math.random() * w; }
        if (p.x < -4) p.x = w + 4;
        if (p.x > w + 4) p.x = -4;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.sz, p.sz);
      }
      return;
    }

    if (this.weather === 'windy') {
      const leafColor = this.season === 'Autumn' ? '#d97706' : this.season === 'Spring' ? '#f472b6' : '#4ade80';
      const leafShade = this.season === 'Autumn' ? '#92400e' : this.season === 'Spring' ? '#be185d' : '#15803d';
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.x += p.vx;
        p.y += p.vy + Math.sin(this.tick * 0.12 + p.phase) * 0.9;
        if (p.x > w + 24) { p.x = -24; p.y = Math.random() * h; }
        if (p.y > h + 10) p.y = -6;
        if (p.isLeaf) {
          ctx.fillStyle = leafShade;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), 5, 3);
          ctx.fillStyle = leafColor;
          ctx.fillRect(Math.round(p.x) + 1, Math.round(p.y), 3, 2);
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
          ctx.fillRect(Math.round(p.x), Math.round(p.y), 18, 1);
        }
      }
      return;
    }

    if (this.weather === 'fog') {
      // Cache a soft, drifting wisp above the distance-based ground layer.
      if(!this.mistStamp){
        const stamp=document.createElement('canvas');
        stamp.width=stamp.height=64;
        const brush=stamp.getContext('2d'),falloff=brush.createRadialGradient(32,32,0,32,32,32);
        falloff.addColorStop(0,'rgba(229,241,249,.19)');
        falloff.addColorStop(1,'rgba(229,241,249,0)');
        brush.fillStyle=falloff;brush.fillRect(0,0,64,64);
        this.mistStamp=stamp;
      }
      ctx.save();
      ctx.globalAlpha=(this.flashActive?.42:1)*(this.time==='night'?.45:1);
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.x += p.vx;
        if (p.x > w) p.x = -p.bw;
        ctx.drawImage(this.mistStamp,Math.round(p.x),Math.round(p.y-p.bh/2),Math.round(p.bw),Math.round(p.bh*1.6));
      }
      ctx.restore();
      return;
    }

    if (this.weather === 'clear' && this.time !== 'night') {
      const grad = ctx.createLinearGradient(0, 0, w * 0.55, h * 0.65);
      grad.addColorStop(0, 'rgba(255, 245, 180, 0.16)');
      grad.addColorStop(1, 'rgba(255, 245, 180, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x > w + 6) p.x = -6;
        if (p.y < -6) p.y = h + 6;
        if (p.y > h + 6) p.y = -6;
        const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(this.tick * 0.08 + p.phase));
        ctx.fillStyle = 'rgba(255, 250, 200, ' + alpha.toFixed(2) + ')';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
      }
    }
  };

  WeatherOverlay.cloudNoise=fbmCloud;
  PokeEco.WeatherOverlay = WeatherOverlay;
})(window);
