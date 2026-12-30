/* ==========================================================================
 * Pokémon Eco — PMDCollab SpriteCollab Animated Sprite Engine
 * Renders 8-directional animated pixel sprites (Walk, Idle, Sleep, Hop,
 * Wake, Hurt, Attack, etc.) using exact AnimData.xml frame timings.
 * Source: https://github.com/PMDCollab/SpriteCollab (sprites.pmdcollab.org)
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});
  const BASE_URL = 'assets/ground/';
  // Official PMDCollab flying / wing-flapping / hovering animations per species (NEVER walking-on-feet in the sky!)
  const OVERHEAD_FLIGHT_ANIMS = {
    6:   ['Charge', 'Hover', 'Float', 'Walk'],   // Charizard horizontal soaring glide
    12:  ['Hover', 'Float', 'Walk', 'Idle'],     // Butterfree fluttering overhead
    15:  ['Charge', 'Hover', 'Float', 'Walk'],   // Beedrill buzzing flight
    16:  ['Hover', 'Charge', 'Float', 'Walk'],   // Pidgey soaring flight
    17:  ['Hover', 'Charge', 'Float', 'Walk'],   // Pidgeotto soaring flight
    18:  ['Shoot', 'Charge', 'Hover', 'Walk'],   // Pidgeot full wing-flap flight
    21:  ['Hover', 'Charge', 'Float', 'Walk'],   // Spearow swooping flight
    22:  ['Hover', 'Charge', 'Float', 'Walk'],   // Fearow gliding flight
    41:  ['Hover', 'Float', 'Walk', 'Idle'],     // Zubat flapping flight
    42:  ['Hover', 'Float', 'Walk', 'Idle'],     // Golbat flapping flight
    49:  ['Hover', 'Float', 'Walk', 'Idle'],     // Venomoth moth flight
    63:  ['Idle', 'Walk'],                       // Abra levitating meditation glide
    81:  ['Hover', 'Float', 'Walk', 'Idle'],     // Magnemite levitating glide
    82:  ['Hover', 'Float', 'Walk', 'Idle'],     // Magneton levitating glide
    83:  ['Hover', 'Charge', 'Float', 'Walk'],   // Farfetch'd wing flight
    92:  ['Hover', 'Float', 'Walk', 'Idle'],     // Gastly floating drift
    93:  ['Hover', 'Float', 'Walk', 'Idle'],     // Haunter floating drift
    109: ['Hover', 'Float', 'Walk', 'Idle'],     // Koffing floating drift
    110: ['Hover', 'Float', 'Walk', 'Idle'],     // Weezing floating drift
    121: ['Hover', 'Float', 'Walk', 'Idle'],     // Starmie spinning levitation
    123: ['Charge', 'Hover', 'Float', 'Walk'],   // Scyther high-speed wing glide
    137: ['Hover', 'Float', 'Walk', 'Idle'],     // Porygon levitating glide
    142: ['Hover', 'Charge', 'Float', 'Walk'],   // Aerodactyl soaring flight
    144: ['Hover', 'Charge', 'Float', 'Walk'],   // Articuno sky glide
    145: ['Hover', 'Charge', 'Float', 'Walk'],   // Zapdos sky glide
    146: ['Hover', 'Charge', 'Float', 'Walk'],   // Moltres sky glide
    148: ['Walk', 'Idle'],                       // No flight sheet. Use Dragonair’s travelling cycle.
    149: ['Special0', 'Charge', 'Hover', 'Walk'], // Dragonite sky wing-beat flight
    150: ['Hover', 'Float', 'Charge', 'Walk'],   // Mewtwo psychic levitation
    151: ['Hover', 'Float', 'Walk', 'Idle']      // Mew playful levitation
  };

  Object.assign(PokeEco.PmdAnimsBundle, PokeEco.Regions.anims);
  for (const id of PokeEco.Regions.hooks['Flying migration'])
    if (id !== 225) OVERHEAD_FLIGHT_ANIMS[id] = ['Hover','Float','Fly','Walk']; // Shiny Delibird lacks Float.
  const TICK_MS = 1000 / 60; // PMD animations run at 60 FPS ticks

  // In-memory Image cache: key = "id:anim:shiny" -> { state: 'loading'|'ok'|'err', img, rows, cols, footOffsets }
  // Keep hot sheets (partner, nearby spawns) and release old travel encounters.
  const sheetCache = new Map();
  const MAX_SHEETS = 80;

  // Measures the exact lowest non-transparent pixel inside each row of a PMD sprite sheet
  // so grounded walking Pokémon sit flush on their shadow with zero empty-padding gap!
  function measureFrameBounds(img, frameW, frameH, rows, cols) {
    const offsets = [], tops = [], widths=[];
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      const w = c.width;

      for (let r = 0; r < rows; r++) {
        let lowestYInFrame = -1;
        const rowTop = r * frameH;
        const rowBot = Math.min(c.height, rowTop + frameH);
        const maxColX = Math.min(w, cols * frameW);
        for (let y = rowBot - 1; y >= rowTop; y--) {
          let found = false;
          for (let x = 0; x < maxColX; x++) {
            if (data[(y * w + x) * 4 + 3] > 20) {
              found = true;
              break;
            }
          }
          if (found) {
            lowestYInFrame = y - rowTop;
            break;
          }
        }
        // Cache the top of each pose while the sheet is already in memory.
        for (let col = 0; col < cols; col++) {
          const left = col * frameW;
          let top = 0;
          scan: for (let y = rowTop; y < rowBot; y++) {
            for (let x = left; x < left + frameW; x++) {
              if (data[(y*w+x)*4+3] > 20) {
                top = y - rowTop;
                break scan;
              }
            }
          }
          tops.push(top);
          let half=0;
          for(let y=rowTop+top;y<rowBot;y++)for(let x=0;x<frameW;x++){
            if(data[(y*w+left+x)*4+3]>20)half=Math.max(half,Math.abs(x+.5-frameW/2)+.5);
          }
          widths.push(half*2);
        }
        // Pixels of transparent padding below the sprite's feet in this row
        const padBottom = lowestYInFrame >= 0 ? (frameH - 1 - lowestYInFrame) : 0;
        offsets.push(padBottom);
      }
    } catch (e) {
      for (let r = 0; r < rows; r++) offsets.push(0);
    }
    return {footPadByRow:offsets, topByFrame:tops,widthByFrame:widths};
  }

  function pad4(id) {
    return String(id).padStart(4, '0');
  }

  function getSpeciesAnimData(speciesId) {
    const bundle = PokeEco.PmdAnimsBundle || {};
    return bundle[String(speciesId)] || null;
  }

  function getAvailableAnims(speciesId) {
    const entry = getSpeciesAnimData(speciesId);
    if (!entry || !entry.anims) return [];
    return Object.keys(entry.anims);
  }

  // These supplied shiny sheets omit Eat. Keep their own palette during field behavior.
  const noShinyEat=new Set([26,132,161,171,191,203,225,274,327,346,361]);
  function resolveAnimSpec(speciesId, preferredList, shiny=false) {
    const entry = getSpeciesAnimData(speciesId);
    const prefs = Array.isArray(preferredList) ? preferredList : [preferredList];
    const fallbacks = prefs.concat(['Idle', 'Walk', 'Sleep']);

    if (!entry || !entry.anims) {
      return {
        animName: 'Walk',
        fileAnimName: 'Walk',
        w: 32,
        h: 32,
        durations: [8, 8, 8, 8],
        totalMs: 32 * TICK_MS,
        shadow: 1
      };
    }

    for (let i = 0; i < fallbacks.length; i++) {
      const want = fallbacks[i];
      if (!want || !entry.anims[want]) continue;
      let fileAnim = want;
      let raw = entry.anims[want];
      if (raw.copyOf && entry.anims[raw.copyOf]) {
        fileAnim = raw.copyOf;
        raw = entry.anims[raw.copyOf];
      }
      if(shiny && fileAnim==='Eat' && noShinyEat.has(Number(speciesId))) continue;
      if (raw && raw.w && raw.h) {
        const durs = Array.isArray(raw.d) && raw.d.length ? raw.d : [10];
        let totalTicks = 0;
        for (let k = 0; k < durs.length; k++) totalTicks += Math.max(1, durs[k]);
        return {
          animName: want,
          fileAnimName: fileAnim,
          w: raw.w,
          h: raw.h,
          durations: durs,
          totalMs: totalTicks * TICK_MS,
          shadow: entry.shadow || 1
        };
      }
    }

    // Last resort: pick first real animation in the bundle
    const keys = Object.keys(entry.anims);
    for (let j = 0; j < keys.length; j++) {
      const k = keys[j];
      const r = entry.anims[k];
      if (r && r.w && r.h) {
        const durs = Array.isArray(r.d) && r.d.length ? r.d : [10];
        let totalTicks = 0;
        for (let m = 0; m < durs.length; m++) totalTicks += Math.max(1, durs[m]);
        return {
          animName: k,
          fileAnimName: k,
          w: r.w,
          h: r.h,
          durations: durs,
          totalMs: totalTicks * TICK_MS,
          shadow: entry.shadow || 1
        };
      }
    }

    return null;
  }

  function getSheetUrl(speciesId, fileAnimName, shiny) {
    const p = pad4(speciesId);
    if (shiny) {
      return BASE_URL + p + (p.includes('/') ? '/0001/' : '/0000/0001/') + fileAnimName + '-Anim.png';
    }
    return BASE_URL + p + '/' + fileAnimName + '-Anim.png';
  }

  function getOrLoadSheet(speciesId, fileAnimName, shiny, frameW, frameH,stripe=false) {
    const key = (stripe?'stripe:':'')+speciesId + ':' + fileAnimName + ':' + (shiny ? '1' : '0');
    const hit = sheetCache.get(key);
    if (hit) {
      sheetCache.delete(key);
      sheetCache.set(key, hit);
      return hit;
    }

    const record = { state: 'loading', img: null, rows: 1, cols: 1, onReady: [] };
    if (sheetCache.size >= MAX_SHEETS) sheetCache.delete(sheetCache.keys().next().value);
    sheetCache.set(key, record);

    const img = new Image();
    img.crossOrigin = 'anonymous';

    let triedFallback = false;
    img.onload = function () {
      record.state = 'ok';
      record.img = img;
      record.cols = Math.max(1, Math.round(img.naturalWidth / (frameW || 32)));
      record.rows = Math.max(1, Math.round(img.naturalHeight / (frameH || 32)));
      Object.assign(record, measureFrameBounds(img, frameW || 32, frameH || 32, record.rows, record.cols));
      for (const paint of record.onReady.splice(0)) paint();
    };
    img.onerror = function () {
      if (shiny && !triedFallback) {
        // Fallback to non-shiny PMD sprite sheet if shiny sheet is missing
        triedFallback = true;
        img.src = getSheetUrl(speciesId, fileAnimName, false);
        return;
      }
      record.state = 'err';
      record.onReady.length = 0;
    };

    img.src = stripe?'assets/field/stripe-'+(fileAnimName==='Walk'?'Walking':'Idle')+'.png':getSheetUrl(speciesId, fileAnimName, shiny);
    return record;
  }

  // Use a single south-facing pose. Trim the transparent margins only once
  // per sheet, so a tiny species remains legible next to a larger one.
  function showPartyPortrait(fallback, speciesId, shiny) {
    const spec=resolveAnimSpec(speciesId,['Idle','Walk']);
    if (!spec) return;
    const sheet=getOrLoadSheet(speciesId,spec.fileAnimName,!!shiny,spec.w,spec.h);
    function paint() {
      if (!fallback.parentElement) return;
      const canvas=document.createElement('canvas');
      canvas.setAttribute('aria-hidden','true');
      const ctx=canvas.getContext('2d');
      if (!sheet.portrait) {
        canvas.width=spec.w;
        canvas.height=spec.h;
        ctx.drawImage(sheet.img,0,0);
        const pixels=ctx.getImageData(0,0,spec.w,spec.h).data;
        let left=spec.w,top=spec.h,right=-1,bottom=-1;
        for(let y=0;y<spec.h;y++) for(let x=0;x<spec.w;x++){
          if(pixels[(y*spec.w+x)*4+3]<=20) continue;
          left=Math.min(left,x);right=Math.max(right,x);
          top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
        if(right<0) return;
        sheet.portrait=[left,top,right-left+1,bottom-top+1];
      }
      const [x,y,w,h]=sheet.portrait;
      canvas.width=w;canvas.height=h;
      ctx.drawImage(sheet.img,x,y,w,h,0,0,w,h);
      fallback.replaceWith(canvas);
    }
    if(sheet.state==='ok') paint();
    else if(sheet.state==='loading') sheet.onReady.push(paint);
  }

  // Maps map heading radians (0=N, PI/2=E, PI=S, 3PI/2=W) to PMDCollab 8-dir rows:
  // 0=S, 1=SE, 2=E, 3=NE, 4=N, 5=NW, 6=W, 7=SW
  function headingRadToPmdRow(headingRad, rowCount) {
    if (!rowCount || rowCount <= 1) return 0;
    const deg = (((headingRad || 0) * 180 / Math.PI) % 360 + 360) % 360;
    const dir8 = Math.round(((180 - deg + 360) % 360) / 45) % 8;
    if (rowCount >= 8) return dir8;
    return dir8 % rowCount;
  }

  function pickFrameIndex(durations, elapsedMs) {
    if (!durations || !durations.length) return 0;
    let totalTicks = 0;
    for (let i = 0; i < durations.length; i++) totalTicks += Math.max(1, durations[i]);
    if (totalTicks <= 0) return 0;
    const tick = (elapsedMs / TICK_MS) % totalTicks;
    let acc = 0;
    for (let i = 0; i < durations.length; i++) {
      acc += Math.max(1, durations[i]);
      if (tick < acc) return i;
    }
    return durations.length - 1;
  }

  // Draws one crisp pixel-art frame onto the given <canvas> element
  const lastPaint = new WeakMap();
  function drawShadow(ctx,cw,shadowCy,baseRxPx,shadowPulse=1,isBurrowed=false,liftPx=0){
    // Draw crisp integer 2×2 pixel-art oval shadow (matching the encounter screen!)
    const px = 2;
    const rx = Math.max(4, Math.round(baseRxPx * shadowPulse));
    const ry = Math.max(2, Math.round(rx * (isBurrowed ? 0.24 : 0.34)));
    const gridCx = Math.round(cw / (2 * px));
    const gridCy = Math.round((isBurrowed ? (shadowCy + 6) : shadowCy) / px);
    const coreA = isBurrowed ? 0.22 : (liftPx > 0 ? 0.24 : 0.34);
    const rimA = isBurrowed ? 0.11 : (liftPx > 0 ? 0.13 : 0.19);
    for (let gy = gridCy - ry; gy <= gridCy + ry; gy++) {
      for (let gx = gridCx - rx; gx <= gridCx + rx; gx++) {
        const ndx = (gx - gridCx) / rx;
        const ndy = (gy - gridCy) / ry;
        const d2 = ndx * ndx + ndy * ndy;
        if (d2 <= 1.0) {
          ctx.fillStyle = d2 <= 0.52
            ? ('rgba(15, 23, 42, ' + coreA + ')')
            : ('rgba(15, 23, 42, ' + rimA + ')');
          ctx.fillRect(gx * px, gy * px, px, px);
        }
      }
    }

  }

  const glyphs=new Map();
  function drawGlyph(canvas,opts){
    const url=PokeEco.Data.getGen5AnimatedUrl(201,opts.shiny,false,opts.form);
    if(!glyphs.has(url)){
      const img=new Image();img.src=url;glyphs.set(url,img);
    }
    const img=glyphs.get(url);
    if(!img.naturalWidth)return false;
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    lastPaint.delete(canvas);c.clearRect(0,0,w,h);c.imageSmoothingEnabled=false;
    const y=h-12,lift=opts.animPrefs?.[0]==='Sleep'?0:8+Math.round(2*Math.sin((opts.elapsedMs||0)/400));
    if(!opts.noShadow)drawShadow(c,w,y,10,.9,false,lift);
    c.drawImage(img,Math.round((w-64)/2),y-52-lift);
    return {top:y-42-lift,width:34,foot:y-lift,shadowRadius:10,animUsed:'Idle',fileAnimUsed:'Idle',rows:1,cols:1};
  }
  function drawSpriteFrame(canvas, opts) {
    if (!canvas || !opts) return false;
    if(opts.speciesId===201&&/^[A-Z]$/.test(opts.form))return drawGlyph(canvas,opts);
    // Both supplied stripe sheets use the 32x40 Walk grid. The normal Idle
    // sheet is 32x48. Hold a walking pose at rest to keep the mask exact.
    const spec = resolveAnimSpec(opts.speciesId, opts.stripe ? ['Walk'] : opts.animPrefs || ['Idle', 'Walk'], opts.shiny);
    if (!spec || (opts.flightOnly&&(!opts.animPrefs.includes(spec.animName)||['Walk','Idle','Sleep'].includes(spec.fileAnimName)))) return false;

    const sheetName=opts.stripe&&opts.animPrefs?.[0]!=='Walk'?'Idle':spec.fileAnimName;
    const sheet = getOrLoadSheet(opts.speciesId, sheetName, !opts.stripe&&!!opts.shiny, spec.w, spec.h,opts.stripe);
    if (sheet.state !== 'ok' || !sheet.img) return false;

    const body=opts.stripe?getOrLoadSheet(352,'Walk',!!opts.shiny,spec.w,spec.h):sheet;
    if(body.state!=='ok')return false;
    const ctx = canvas.getContext('2d');
    const cw = canvas.width;
    const ch = canvas.height;
    // PMD 'Idle' sheets are playful emotes/hops that loop every ~0.8s by default.
    // Extending frame 0's calm rest pause to ~3.5s makes standing Pokémon stand calmly
    // and only do an occasional cute idle emote/hop instead of jumping non-stop!
    let effDurations = spec.durations;
    if (spec.animName === 'Idle' && spec.durations && spec.durations.length >= 2) {
      effDurations = spec.durations.slice();
      effDurations[0] = Math.max(effDurations[0], 210); // ~3.5s calm standing between idle emotes
    }

    const frameIdx = opts.stripe&&opts.animPrefs?.[0]!=='Walk'?0:pickFrameIndex(effDurations, opts.elapsedMs || 0) % sheet.cols;
    const rowIdx = headingRadToPmdRow(opts.headingRad, sheet.rows);

    // Only reuse a still grounded frame. Animated lift, shiny effects and
    // burrowing must keep painting even when the same source frame repeats.
    const asleep=['Sleep','EventSleep'].includes(opts.animPrefs?.[0]);
    const steady = opts.elevationMode==='grounded' && !opts.shiny && !opts.noShadow && !asleep && !opts.animatedSurface;
    const old = lastPaint.get(canvas);
    if (steady && old && old.sheet===sheet && old.frame===frameIdx && old.row===rowIdx &&
        old.cw===cw && old.ch===ch && old.result.animUsed===spec.animName) return old.result;
    ctx.clearRect(0,0,cw,ch);
    ctx.imageSmoothingEnabled=false;
    if (!steady && old) lastPaint.delete(canvas);
    const sx = frameIdx * spec.w;
    const sy = rowIdx * spec.h;

    // Exact INTEGER 2× pixel scale on the canvas (1 source pixel = exact 2×2 square!)
    // Eliminates ALL non-integer nearest-neighbor pixel stretching / mixels!
    // (Ultra-Rare HUGE/TINY size scaling is handled cleanly at the CSS pin level.)
    const scale = 2;
    const dw = spec.w * scale;
    const dh = spec.h * scale;
    const dx = Math.round((cw - dw) / 2);

    // Shadow anchor sits near the bottom of the 160×200 canvas — exact integer 2px pixel-art shadow!
    const shadowCy = ch - 12;
    const baseRxPx = Math.max(5, Math.min(20, Math.round(spec.w * 0.30) + (spec.shadow === 2 ? 3 : spec.shadow === 0 ? -2 : 0)));

    // Compensate for transparent bottom padding inside the PMD frame so feet touch the shadow!
    const rawFootPad = (body.footPadByRow && typeof body.footPadByRow[rowIdx] === 'number')
      ? body.footPadByRow[rowIdx]
      : 0;
    const scaledFootPad = rawFootPad * scale;

    // Grounded walkers (including Pidgey, Spearow, Magikarp!) sit directly ON their pixel shadow (0px lift);
    // True flyers & swimmers hover cleanly OVER their shadow with bobbing synced to shadow pulse!
    let liftPx = 0;
    const phase = (opts.elapsedMs || 0) / 1000;
    let shadowPulse = 1.0;
    const isBurrowed = opts.elevationMode === 'burrowed';
    if (opts.elevationMode === 'high_flying') {
      // Overhead soaring bird flocks flying HIGH across the sky with small drifting ground shadows far below!
      const s = Math.sin(phase * 4.5);
      liftPx = 68 + s * 5.0;
      shadowPulse = 0.42 - s * 0.05;
    } else if (opts.elevationMode === 'flying') {
      const s = Math.sin(phase * 3.0);
      liftPx = 11 + s * 2.5;
      shadowPulse = 0.84 - s * 0.10;
    } else if (opts.elevationMode === 'swimming') {
      const s = Math.sin(phase * 2.2);
      liftPx = 7 + s * 1.6;
      shadowPulse = 0.90 - s * 0.06;
    } else if (isBurrowed) {
      // Diglett & Dugtrio poke straight out of the earth — sit ~10px lower right in the ground!
      liftPx = -10;
      shadowPulse = 0.92;
    } else if (spec.animName === 'Walk' || spec.animName === 'Hop') {
      shadowPulse = 1.0 + Math.sin(phase * 7.5) * 0.06;
    } else {
      shadowPulse = 1.0 + Math.sin(phase * 2.6) * 0.03;
    }

    const targetFootY = shadowCy - liftPx + (liftPx === 0 ? 2 : 0);
    const dy = Math.round(targetFootY - dh + scaledFootPad);

    if(!opts.noShadow&&!opts.stripe)drawShadow(ctx,cw,shadowCy,baseRxPx,shadowPulse,isBurrowed,liftPx);

    // Compress around the grounded feet, leaving the pixel shadow stationary.
    const breath=asleep&&!globalThis.document?.body?.classList?.contains('eco-still')?
      Math.round(dh*.027*(1+Math.sin((opts.elapsedMs||0)/715))):0;
    opts.waterWake?.(ctx,cw/2,shadowCy,false,opts.surfaceScale);
    ctx.drawImage(sheet.img, sx, sy, spec.w, spec.h, dx, dy+breath, dw, dh-breath);
    opts.waterWake?.(ctx,cw/2,shadowCy,true,opts.surfaceScale);

    // Animated golden pixel sparkles around SHINY Pokémon in the overworld!
    if (!opts.stripe&&opts.shiny) {
      const tSec = Date.now() / 1000;
      const sprMidY = Math.round(dy + dh * 0.48);
      for (let s = 0; s < 4; s++) {
        const a = tSec * 2.6 + s * (Math.PI / 2);
        const twinkle = Math.sin(tSec * 6.5 + s * 1.9);
        if (twinkle < -0.15) continue;
        const ox = Math.round((cw / 2 + Math.cos(a) * (rx * 2 + 8)) / 2) * 2;
        const oy = Math.round((sprMidY + Math.sin(a) * 16) / 2) * 2;
        ctx.fillStyle = twinkle > 0.45 ? '#fffbeb' : '#fde047';
        ctx.fillRect(ox, oy, 2, 2);
        if (twinkle > 0.35) {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(ox - 2, oy, 2, 2);
          ctx.fillRect(ox + 2, oy, 2, 2);
          ctx.fillRect(ox, oy - 2, 2, 2);
          ctx.fillRect(ox, oy + 2, 2, 2);
        }
      }
    }

    const top = dy + (sheet.topByFrame[rowIdx * sheet.cols + frameIdx] || 0) * scale;
    // Store the exact pose that was painted, including the camera bearing.
    if(opts.stripe)canvas.revealBody=out=>{
      const c=out.getContext('2d');
      c.imageSmoothingEnabled=false;
      c.drawImage(body.img,sx,sy,spec.w,spec.h,dx,dy,dw,dh);
    };
    const result={ top, shadowRadius:baseRxPx, width:Math.min(cw,(sheet.widthByFrame?.[rowIdx*sheet.cols+frameIdx]||spec.w)*scale),foot:targetFootY, animUsed: spec.animName, fileAnimUsed: spec.fileAnimName, rows: sheet.rows, cols: sheet.cols };
    if (steady) lastPaint.set(canvas,{sheet,frame:frameIdx,row:rowIdx,cw,ch,result});
    return result;
  }

  // Preload common animations for a species (Walk, Idle, Sleep) so transitions are instant!
  function preloadAnimation(speciesId, shiny, name) {
    const spec = resolveAnimSpec(speciesId, [name], shiny);
    if (spec) getOrLoadSheet(speciesId, spec.fileAnimName, !!shiny, spec.w, spec.h);
    return spec;
  }

  function preloadCommonAnims(speciesId, shiny) {
    ['Walk', 'Idle', 'Sleep'].forEach(name => preloadAnimation(speciesId, shiny, name));
  }

  PokeEco.PmdSprites = {
    OVERHEAD_FLIGHT_ANIMS,
    BASE_URL,
    getSpeciesAnimData: getSpeciesAnimData,
    getAvailableAnims: getAvailableAnims,
    resolveAnimSpec: resolveAnimSpec,
    getSheetUrl: getSheetUrl,
    headingRadToPmdRow: headingRadToPmdRow,
    showPartyPortrait,
    drawShadow,drawSpriteFrame,
    preloadAnimation,
    preloadCommonAnims: preloadCommonAnims
  };
})(window);
