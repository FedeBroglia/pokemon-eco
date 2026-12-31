// The existing encounter UI sits above the live field. This module only owns
// the camera, temporary layer visibility and the foreground during the cut.
(function (P) {
  'use strict';
  const {setTimeout,clearTimeout,requestAnimationFrame,cancelAnimationFrame,performance}=window.PokeEco?.clock || window;
  const overlayIds = ['fr-building','eco-explored-fill','eco-radius-line','eco-trail-line','eco-footsteps','eco-flash-grad','eco-paint','eco-paint-rim','eco-paint-flecks'];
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

  function foreground(name, accent) {
    const strip = strips[name];
    if (!strip) return null;
    const wipe = document.createElement('div');
    wipe.className = 'enc-foreground';
    wipe.dataset.terrain = name;
    wipe.setAttribute('aria-hidden','true');
    for (let i=0; i<2; i++) {
      const layer = i && strips[accent] || strip;
      const band = document.createElement('canvas');
      band.width = layer.canvas.width;
      band.height = layer.canvas.height - layer.top;
      band.getContext('2d').drawImage(layer.canvas,0,-layer.top);
      if (layer !== strip) band.className='accent-strip';
      wipe.appendChild(band);
    }
    return wipe;
  }

  function create({getMap, getReturnPoint, getPlayerMarker, onRestore}) {
    const box = document.getElementById('encounter-box');
    const stage = document.getElementById('enc-stage');
    const ball = document.getElementById('enc-catch-ball-stage');
    const fishingBox = document.getElementById('fishing-minigame');
    const field = document.getElementById('tab-play');
    let current = null;
    function mask(s) {
      const map = s.map;
      if(s.action?.id==='playground')return;
      for (const id of overlayIds) {
        if (s.paint && id.startsWith('eco-paint'))continue;
        if (!map.getLayer(id)) continue;
        const old = map.getLayoutProperty(id,'visibility');
        s.undo.push(() => map.setLayoutProperty(id,'visibility',old ?? 'visible'));
        map.setLayoutProperty(id,'visibility','none');
      }
      // Keep ground footprints. The scenery layer clears the camera corridor.
      P.FieldScenery?.focus(map,s.point);
      s.undo.push(()=>P.FieldScenery?.focus(map,null));
    }

    // Keep the opponent pinned to the shadow. Each slow arc eases to rest
    // before the next one, without changing the screen-space throw targets.
    function scheduleArc(s, delay) {
      if(s.action?.id==='playground')return;
      clearTimeout(s.arc);
      if ((s.fishing && !s.projectLine) || reduced() || document.hidden || s.focus || s.leaving) return;
      s.arc = setTimeout(() => {
        if (s !== current || s.leaving || reduced() || document.hidden || s.focus) return;
        if(s.map.isMoving()||s.landing||s.handoffPending)return scheduleArc(s,160);
        s.side = -(s.side || (Math.random() < .5 ? 1 : -1));
        frame(s, 5100 + Math.random()*2600, true);
      }, delay);
    }
    // The ball and map share the throw zoom. Project the encounter's ground
    // point in unscaled map pixels and let the image wobble around its foot.
    function pinBall(s) {
      if (s !== current || s.leaving || ball.hidden) return;
      const {x,y} = s.map.project(s.point);
      ball.style.setProperty('--ball-ground', x + 'px, ' + y + 'px');
      if (s.focus) document.body.style.setProperty('--catch-anchor',x+'px '+y+'px');
    }
    // Keep both native markers in view. The camera faces along the cast and
    // the line follows their projected positions throughout the ease.
    function fishingFrame(s,duration,drift) {
      const player=s.angler.getLngLat();
      const [lon,lat]=s.point;
      const cos=Math.cos(player.lat*Math.PI/180);
      const dx=((lon-player.lng+540)%360-180)*cos, dy=lat-player.lat;
      const distance=Math.max(.5,111320*Math.hypot(dx,dy));
      const bearing=Math.atan2(dx,dy)*180/Math.PI+(drift?s.side*(2.4+Math.random()*1.7):0);
      const h=field.clientHeight;
      const pitch=55;
      const zoom=Math.log2(40075017*cos*h*.94/(512*distance))+(drift?s.side*(.025+Math.random()*.045):0);
      if(!drift)s.castZoom=Math.min(22,zoom);
      s.map.easeTo({center:player,zoom:Math.min(22,zoom),bearing,pitch,
        padding:{top:h*.43,bottom:0,left:0,right:0}, duration:reduced()?0:duration,
        ...(drift?{easing:t=>(1-Math.cos(Math.PI*t))/2}:{})});
      scheduleArc(s,duration+300);
      s.projectLine();
    }
    function attachFishing(s) {
      s.angler=getPlayerMarker?.();
      if(!s.angler || !s.marker) return;
      const el=s.angler.getElement();
      const actor=el.querySelector('.red-player-canvas');
      const initial=actor?.getBoundingClientRect().width||76;
      el.classList.add('fishing-angler');
      s.marker.classList.add('fishing-spot');
      fishingBox.classList.add('on-map');
      const line=document.createElement('canvas');
      line.className='cast-line';
      line.setAttribute('aria-hidden','true');
      fishingBox.prepend(line);
      const ctx=line.getContext('2d');
      s.projectLine=()=>{
        const a=s.map.project(s.angler.getLngLat()), b=s.map.project(s.point);
        const span=(s.castZoom??s.home.zoom)-s.home.zoom;
        const mix=Math.abs(span)>.02?Math.max(0,Math.min(1,(s.map.getZoom()-s.home.zoom)/span)):0;
        const width=initial+(Math.min(.4*field.clientWidth,.21*field.clientHeight,178)-initial)*mix;
        el.style.setProperty('--angler-width',width.toFixed(2)+'px');
        const style=fishingBox.style;
        style.setProperty('--spot-x',b.x+'px');
        style.setProperty('--spot-y',b.y+'px');
        // Integer steps at one third resolution avoid smoothed diagonal strokes.
        const w=field.clientWidth,h=field.clientHeight;
        if(line.width!==Math.ceil(w/3)) line.width=Math.ceil(w/3);
        if(line.height!==Math.ceil(h/3)) line.height=Math.ceil(h/3);
        ctx.clearRect(0,0,line.width,line.height);
        const x=a.x/3, y=(a.y-width*(fishingBox.classList.contains('from-surf') ? .86 : .75))/3;
      if(s.castStart==null)return;
      const t=reduced()?1:Math.min(1,Math.max(0,(performance.now()-s.castStart-95)/510));
      // Project both endpoints on every frame, including during camera drift.
      const lift=Math.min(118,h*.16)*4*t*(1-t);
      const tipX=x*3,tipY=y*3;
      const now=performance.now(),age=Math.max(0,now-s.castStart-605);
      const phase=fishingBox.dataset.phase;
      if(phase!==s.floatPhase){s.floatSince=now;s.floatPhase=phase;}
      const pull=phase==='bite',peck=phase==='nibble',strong=pull&&fishingBox.dataset.strong==='true';
      const elapsed=now-s.floatSince;
      const dip=pull?Math.min(1,elapsed/195):peck?.46*Math.sin(Math.PI*Math.min(1,elapsed/430)):0;
      const calm=reduced();
      const drift=calm?0:Math.min(1,age/4800)*8/Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
      const bob=calm?0:2*Math.sin(age*.004)*(1-dip);
      const offsetX=(tipX-b.x)*(1-t)+(b.x-a.x)*drift;
      const offsetY=(tipY-b.y)*(1-t)-lift-8*t+(b.y-a.y)*drift+bob+(calm?(pull?7:0):dip*8);
      style.setProperty('--dip',Math.round((calm?(pull?1:0):dip)*52)+'%');
      if(!calm&&(pull||peck)&&elapsed<600){
        for(let i=0;i<(strong?16:peck?3:5);i++){
          const u=(elapsed-(i%4)*42)/410;
          if(u<=0||u>=1)continue;
          ctx.fillStyle=i%3?'#afebff':'#fff';
          const px=(b.x+offsetX)/3+(i%2?-1:1)*(2+u*(4+i%7));
          const py=(b.y+offsetY+5)/3-(strong?8+i%5:4)*4*u*(1-u);
          ctx.fillRect(Math.round(px),Math.round(py),1,1);
        }
      }
      style.setProperty('--flight-x',Math.round(offsetX)+'px');
      style.setProperty('--flight-y',Math.round(offsetY)+'px');
      const dx=(b.x+offsetX)/3-x,dy=(b.y+offsetY)/3-y;
      const steps=Math.min(1000,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))));
        for(let i=0;i<=steps && steps>0;i++){
          const t=i/steps, px=Math.round(x+t*dx),py=Math.round(y+t*dy+3*t*(1-t));
          ctx.fillStyle='#18395999';ctx.fillRect(px+1,py,1,1);
          ctx.fillStyle='#f5ffed';ctx.fillRect(px,py,1,1);
        }
      };
      s.map.on('move',s.projectLine);
      s.detach=()=>{
      cancelAnimationFrame(s.castFrame);
      fishingBox.style.removeProperty('--dip');
      fishingBox.style.removeProperty('--flight-x');
      fishingBox.style.removeProperty('--flight-y');
        s.map.off('move',s.projectLine);
        line.remove();
        el.classList.remove('fishing-angler');
        el.style.removeProperty('--angler-width');
        s.marker.classList.remove('fishing-spot');
        fishingBox.classList.remove('on-map');
        s.detach=null;
      };
    }
  function mapBattleRise(height){
    // Reserve the command deck and the health panel below the opponent's feet.
    return innerWidth>innerHeight ? 68 : Math.max(68,Math.min(126,Math.round(390-height*.46)));
  }
    function frame(s, duration, drift = false) {
      // Keep the ground steady so a tap always lands where the player aimed.
      if (s.action?.id === 'playground') {
        s.map.easeTo({center:s.point,zoom:Math.min(s.map.getMaxZoom(),Math.max(20.05,s.home.zoom+1.9)),
          bearing:s.home.bearing,pitch:Math.min(77,s.map.getMaxPitch?.()??85),
          padding:{top:Math.round(field.clientHeight*.14),bottom:0,left:0,right:0},
          duration:reduced()?0:duration});
        return;
      }
      if(s.fishing && s.projectLine) return fishingFrame(s,duration,drift);
      const {map, battle} = s;
      if(s.speaker){
        const card=s.overlay.firstElementChild?.getBoundingClientRect();
        const reserved=Math.min(field.clientHeight*.48,card?.height||field.clientHeight*.28);
        const zoom=Math.log2(40075017*Math.cos(s.point[1]*Math.PI/180)*field.clientWidth/(512*23));
        map.easeTo({center:s.point,zoom:Math.min(21,Math.max(s.home.zoom+.8,zoom)),
          bearing:s.home.bearing,pitch:Math.min(57,s.home.pitch),
          padding:{top:Math.min(125,field.clientHeight*.17),bottom:reserved,left:0,right:0},
          duration:reduced()?0:duration});
        return;
      }
      if(s.tufts){
        // Fit the original 17 m patch with space at both sides, including on narrow screens.
        const pixelsPerMetre=Math.min(field.clientWidth/29,field.clientHeight/23);
        const zoom=Math.log2(40075017*Math.cos(s.point[1]*Math.PI/180)*pixelsPerMetre/512);
        map.easeTo({center:s.point,zoom:Math.min(21,Math.max(s.home.zoom,zoom)),
          pitch:Math.min(57,s.home.pitch),bearing:s.home.bearing,
          padding:{top:0,bottom:field.clientHeight*.10,left:0,right:0},duration:reduced()?0:duration});
        return;
      }
      const pin = document.getElementById('enc-wild-center');
      // The shadow expands about a fixed center even as sprites finish loading.
      // Match the encounter's ground contact, including the existing CSS
      // shift into the upper-right battle position. Never move the hit zones.
      const h = s.fishing || s.action ? field.clientHeight : stage.clientHeight;
      // The sprite is hidden during shakes and the result. Its zero layout
      // height must never pull the camera away from the landing spot.
      let base = 0;
      if (!s.fishing && !s.action) {
        s.pinHeight = pin.offsetHeight || s.pinHeight || parseFloat(getComputedStyle(pin).height);
        base = s.pinHeight/2 - parseFloat(getComputedStyle(pin).getPropertyValue('--foot-offset'));
      }
      const x = s.action && battle ? Math.min(field.clientWidth*.19,140) : battle ? 56 : 0;
    const rise=mapBattleRise(stage.clientHeight || h);
    stage.style.setProperty('--opponent-y',-rise+'px');
      const y = s.action ? h*(battle ? -.035 : .025) : s.fishing ? -h*.06 : h*0.04 + (battle ? base*0.84 - rise : base);
      const padding = {top:Math.max(0,2*y),bottom:Math.max(0,-2*y),left:2*x,right:0};
      const arc = drift ? s.side * (.65 + Math.random()*1.45) : 0;
      const zoom = (s.air?s.home.zoom+1.05:Math.max(20.05,s.home.zoom+1.9)) + (drift ? (Math.random()-.5)*.09 : 0);
      s.drifting=drift;
      const destination={center:s.point,zoom:Math.min(zoom,map.getMaxZoom()),padding,
        pitch:s.air?Math.min(70,s.home.pitch+5):s.home.pitch===0?0:Math.min(map.getMaxPitch?.()??85,Math.max(s.home.pitch,battle?77:75)),
        bearing:s.home.bearing+arc};
      if(!drift&&!s.action&&!s.fishing){
        // A stopped ease can emit moveend halfway to the target. Never let
        // the long idle drift or a size close-up finish that movement.
        const landing=s.landing={destination}, deadline=performance.now()+duration+350;
        function settle(){
          if(current!==s||s.leaving||s.landing!==landing)return;
          if(document.hidden||(map.isMoving()&&performance.now()<deadline))return requestAnimationFrame(settle);
          if(map.isMoving())map.stop();
          const c=map.getCenter(),target=destination.center;
          if(Math.abs(map.getZoom()-destination.zoom)>.01||Math.abs(map.getPitch()-destination.pitch)>.1||
             Math.abs(c.lat-target[1])>1e-6||Math.abs(c.lng-target[0])>1e-6)map.jumpTo(destination);
          requestAnimationFrame(()=>{
            if(current===s&&s.landing===landing&&!s.leaving)s.landing=null;
          });
        }
        requestAnimationFrame(settle);
      }
      map.easeTo({...destination,duration:reduced()?0:duration,
        ...(drift ? {easing:t => (1-Math.cos(Math.PI*t))/2} : {})});
      scheduleArc(s, duration + 320);
    }
    function arrive(s,name,accent,hooked=false){
      if(reduced())return;
      stage.inert=true;
      s.marker?.classList.add('encounter-target');
      s.hideMarker=setTimeout(()=>s.marker?.classList.remove('encounter-target'),380);
      s.wipe=foreground(name,accent);
      if(s.wipe)s.overlay.appendChild(s.wipe);
      s.overlay.classList.add('enc-arriving');
      s.overlay.classList.toggle('enc-hooked',hooked);
      s.intro=setTimeout(()=>finishIntro(s),900);
    }
    function finishIntro(s) {
      clearTimeout(s.intro);
      clearTimeout(s.hideMarker);
      s.wipe?.remove();
      s.marker?.classList.remove('encounter-target');
      s.overlay.classList.remove('enc-arriving','enc-hooked');
      stage.inert = false;
    }
    function restore(s) {
      if (current !== s) return;
      clearTimeout(s.exit);
      clearTimeout(s.arc);
      if (s.leaving && !s.speaker && s.action?.id!=='playground' && !s.tufts && !reduced() && !document.hidden) {
        field.classList.add('enc-restored');
        s.fade = setTimeout(() => field.classList.remove('enc-restored'),300);
      }
      field.classList.remove('enc-returning');
      s.detach?.();
      s.map.off('moveend',s.done);
      s.map.off('resize',s.resize);
      s.map.off('move',s.pinBall);
      ball.style.removeProperty('--ball-ground');
      document.body.style.removeProperty('--catch-anchor');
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
      clearTimeout(s.arc);
      finishIntro(s);
      document.body.classList.remove('enc-throw-focus');
      s.map.stop();
      const point = getReturnPoint() || s.home.center;
      const far = Array.isArray(point) && P.WorldApi.haversineMeters(s.point[1],s.point[0],point[1],point[0]) > 250;
      const duration = reduced() || document.hidden || far ? 0 : 610;
      if (duration && !s.speaker && !s.fishing && !s.tufts && !['wake-scene','playground'].includes(s.action?.id)) field.classList.add('enc-returning');
      s.map.once('moveend',s.done);
      s.exit = setTimeout(s.done,duration+160);
      s.map.easeTo({...s.home,center:point,duration});
    }
    function sync() {
      const s = current;
      if (!s || s.leaving) return;
      if (s.fishing) {
        if (fishingBox.hidden) leave();
        return;
      }
      if (s.action) return;
      if (box.hidden) return leave();
      const focus = stage.classList.contains('catch-focus');
      document.body.classList.toggle('enc-throw-focus',focus);
      const pinned = !ball.hidden;
      if (s.pinned !== pinned) {
        s.pinned = pinned;
        if (s.pinned) {
          s.map.on('move',s.pinBall);
          pinBall(s);
        } else {
          s.map.off('move',s.pinBall);
          ball.style.removeProperty('--ball-ground');
          // Keep the focal point through the zoom out. It is cleared on scene exit.
        }
      }
      if (focus !== s.focus) {
        s.focus = focus;
        if (focus) {
          clearTimeout(s.arc);
          s.map.stop();
          pinBall(s);
        } else scheduleArc(s,700);
      }
      const battle = stage.classList.contains('in-battle-mode');
      if (battle !== s.battle) {
        s.battle = battle;
        frame(s,590);
      }
    }
    document.addEventListener('visibilitychange', () => {
      if (!current || current.leaving) return;
      if (document.hidden) {
        clearTimeout(current.arc);
        current.map.stop();
      } else frame(current,0);
    });
    const observer = new MutationObserver(sync);
    observer.observe(box,{attributes:true,attributeFilter:['hidden']});
    observer.observe(fishingBox,{attributes:true,attributeFilter:['hidden']});
    observer.observe(ball,{attributes:true,attributeFilter:['hidden']});
    observer.observe(stage,{attributes:true,attributeFilter:['class']});

    function endObservation(s){
      if(!s.observing)return;
      s.observing=false;
      document.body.classList.remove('field-observing');
      s.marker?.classList.remove('field-object-copy');
      field.querySelectorAll('.field-occluder').forEach(el=>el.classList.remove('field-occluder'));
    }
    // Small, screen-space exclusion zones. No extra map layers or spawn rolls.
    function clearView(){
      const s=current;
      if(!s?.observing||s.leaving)return;
      const ids=s.tufts?[]:s.fishing?['cast-ring','fishing-float','fishing-alert','fishing-drop']:['move-target','move-ring','move-partner','move-drop'];
      const rects=ids.map(id=>document.getElementById(id)?.getBoundingClientRect()).filter(b=>b?.width&&b.height);
      const viewport=field.getBoundingClientRect();
      if(s.tufts){
        // Recalculate the whole patch only when the nest camera moves.
        if(!s.patchBounds){
          const parts=s.tufts.map(({marker})=>marker.getElement().firstElementChild.getBoundingClientRect());
          s.patchBounds={left:Math.min(...parts.map(b=>b.left)),right:Math.max(...parts.map(b=>b.right)),
            top:Math.min(...parts.map(b=>b.top)),bottom:Math.max(...parts.map(b=>b.bottom))};
        }
        rects.push(s.patchBounds);
      }
      if(s.fishing){
        const point=s.map.project(s.point);
        const x=viewport.left+point.x,y=viewport.top+point.y;
        const a=s.angler&&s.map.project(s.angler.getLngLat());
        const ax=viewport.left+(a?.x??point.x),ay=viewport.top+(a?.y??point.y);
        rects.push({left:Math.min(x,ax)-46,right:Math.max(x,ax)+46,top:Math.min(y-70,ay-120),bottom:Math.max(y+32,ay+15)});
      }
      return (el,pt,ratio)=>{
        if(el===s.marker||el.classList.contains('fishing-angler')||el.classList.contains('nest-focus'))return;
        const cx=pt.x+viewport.left,cy=pt.y+viewport.top;
        const width=ratio*43,height=ratio*(el.querySelector('.is-overhead-flyer')?230:125);
        const blocked=rects.some(b=>cx+width>b.left-12&&cx-width<b.right+12&&cy>b.top-12&&cy-height<b.bottom+12);
        el.classList.toggle('field-occluder',blocked);
      };
    }
    function enter(target, biome, battle = false, fishing = false, action = null) {
      const overlay = action || (fishing ? fishingBox : box);
      const map = getMap();
      if (!map || !field.clientHeight || overlay.hidden || !Number.isFinite(target?.lat) || !Number.isFinite(target.lon)) return;
      if (map.getCanvas().width === 0 || !map.getStyle()?.layers?.length) return;
      // A hooked encounter inherits the fishing camera and the original
      // return position. No trip to the overworld between reel and catch.
      if (current?.fishing && !current.leaving && !fishing &&
          current.point[0] === target.lon && current.point[1] === target.lat) {
        current.detach?.();
        clearTimeout(current.arc);
        endObservation(current);
        current.fishing = false;
        current.overlay = box;
        current.marker = null;
        current.projectLine = null;
        current.battle = battle;
        arrive(current,'water',null,true);
        frame(current,520);
        return true;
      }
      // A conversation may hand the camera directly to a trainer battle or service.
      const inherited=current?.speaker?current.home:null;
      if (current) {
        const previous = current.home;
        restore(current);
        if(!inherited)map.jumpTo(previous);
      }
      field.classList.remove('enc-restored');
      const point = [target.lon,target.lat];
      map.stop();
      const home = inherited||{center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),
        bearing:map.getBearing(),padding:map.getPadding()};
      const s = current = {map,point,home,battle,speaker:!!target.speaker,air:!!target.encounter?.airborne,action,overlay,fishing,paint:!!target.paint||target.encounter?.speciesId===235,focus:false,pinned:false,maxZoom:map.getMaxZoom(),undo:[],marker:target.marker?.getElement()};
      s.done = () => restore(s);
      s.pinBall = () => pinBall(s);
      s.resize = () => { if (current === s && !s.leaving) frame(s,0); };
      try {
        const name = target.fromFishing ? 'water' : terrainAt(map,point,biome);
        mask(s);
        map.setMaxZoom(Math.max(fishing?22:21,s.maxZoom));
        if (fishing) attachFishing(s);
        if(s.speaker){
          s.marker.classList.add('speaking-npc');
          action.classList.add('speaker-dialogue');
          const watch=new MutationObserver(()=>{
            if(current===s&&action.hidden)leave();
          });
          watch.observe(action,{attributes:true,attributeFilter:['hidden']});
          s.undo.push(()=>{
            watch.disconnect();
            s.marker.classList.remove('speaking-npc');
            action.classList.remove('speaker-dialogue');
          });
        }else if(target.tufts){
          s.tufts=target.tufts;
          const elements=s.tufts.map(({marker})=>marker.getElement());
          const resizeTufts=()=>{
            s.patchBounds=null;
            for(const {marker,lon,lat} of s.tufts)P.NestScene.sizeTuft(map,marker.getElement(),lon,lat);
          };
          for(const el of elements)el.classList.add('nest-focus');
          resizeTufts();
          map.on('move',resizeTufts);
          const ready=()=>{s.approaching=false};
          s.approaching=!reduced();
          map.once('moveend',ready);
          s.undo.push(()=>{
            map.off('moveend',ready);
            map.off('move',resizeTufts);
            for(const el of elements)el.classList.remove('nest-focus');
          });
        }else if (action) {
          const place = () => {
            const {x,y} = map.project(point);
            action.style.setProperty('--target-x', x+'px');
            action.style.setProperty('--target-y', y+'px');
          };
          map.on('move', place);
          s.detach = () => map.off('move', place);
          place();
        }
        map.on('resize',s.resize);
        window.PokeEco.notices?.pump();
        if(!s.speaker)document.body.classList.add('field-encounter');
        if(fishing||s.tufts||action?.id==='field-move'){
          s.observing=true;
          document.body.classList.add('field-observing');
          if(!fishing)s.marker?.classList.add('field-object-copy');
          s.undo.push(()=>endObservation(s));
        }
        if(action?.id==='playground'){
          document.body.classList.add('field-playing');
          s.undo.push(()=>document.body.classList.remove('field-playing'));
        }
        if (!reduced() && !s.speaker && !s.air && !fishing && !s.tufts && !['scope-view','wake-scene','playground'].includes(action?.id)) {
          const types=target.encounter?.species?.types || [];
          const water=types.includes('Water');
          const accent = !['water','pond'].includes(name) && water ? (biome==='freshwater'?'pond':'water') :
            types.includes('Rock') && name==='grass'?'mountain': types.includes('Bug') && name==='grass'?'longgrass':null;
          arrive(s,name,accent,!!target.fromFishing);
        }
        frame(s,780);
        return true;
      } catch (error) {
        // Keep the ordinary encounter backdrop usable if the map is unavailable.
        console.warn('Encounter scenery unavailable',error);
        map.jumpTo(home);
        restore(s);
      }
    }
    function closeUp(duration) {
      const s=current;
      if(!s || s.leaving || reduced()) return;
      clearTimeout(s.arc);
      s.map.easeTo({zoom:Math.min(s.map.getMaxZoom(),s.map.getZoom()+.22),duration:300});
      setTimeout(()=>{if(current===s && !s.leaving) frame(s,300);},duration-300);
    }
    // Camera duration is not a readiness signal on a busy frame or a slow device.
    // Wait until the last positioning move and any foreground wipe have finished.
    function whenFramed(run){
      const s=current;
      function check(){
        if(!s){run();return}
        if(current!==s||s.leaving)return;
        if(s.landing||s.handoffPending||s.overlay.classList.contains('enc-arriving') || (!s.drifting && s.map.isMoving())){
          requestAnimationFrame(check);
          return;
        }
        run();
      }
      requestAnimationFrame(check);
    }
    return {enter,closeUp,whenFramed,clearView,
      get observing(){return !!current?.observing&&!current.leaving;},
      cast(){
        const s=current;
        if(!s?.fishing||!s.projectLine)return;
        cancelAnimationFrame(s.castFrame);
        s.floatPhase=null;s.castStart=performance.now();
        function animate(){
          if(current!==s||!s.fishing||s.leaving||!s.detach)return;
          const now=performance.now();
          if(fishingBox.dataset.phase==='ready'){
            s.castStart=null;s.projectLine();return;
          }
          if(now-s.castStart<605||s.floatPhase!==fishingBox.dataset.phase||now-(s.drawnAt||0)>=40){
            s.projectLine();s.drawnAt=now;
          }
          s.castFrame=requestAnimationFrame(animate);
        }
        animate();
      },
      handoff(fromTree=false){
        const s=current;
        if(!s?.action||s.leaving)return false;
        endObservation(s);
        const fieldUI=s.action;
        const tree=fromTree && fieldUI.querySelector('#move-object')?.getBoundingClientRect();
        s.action=null;s.overlay=box;s.battle=false;s.handoffPending=true;
        if(!tree){s.detach?.();s.detach=null;}
        // Keep the original tree on its geographic anchor while the camera
        // settles. The real encounter sprite makes the drop exactly once.
        requestAnimationFrame(()=>{
          if(current!==s || s.leaving || box.hidden){
            fieldUI.hidden=true;
            if(current===s&&!s.leaving)leave();
            return;
          }
          if(tree){
            const pin=document.getElementById('enc-wild-center');
            const end=pin.getBoundingClientRect();
            const x=tree.left+tree.width/2-end.left-end.width/2;
            const y=Math.min(-64,tree.top+tree.height*.14-end.top-end.height/2);
            const fade=fieldUI.animate([{opacity:1},{opacity:0}],{duration:430,fill:'forwards'});
            const detach=s.detach;
            s.detach=()=>{
              detach?.();
              fieldUI.hidden=true;
              fade.cancel();
              s.detach=null;
            };
            fade.onfinish=()=>s.detach?.();
            pin.animate([
              {translate:x+'px '+y+'px',scale:'.48',opacity:0},
              {translate:x*.65+'px '+(y-14)+'px',scale:'.7',opacity:1,offset:.27},
              {translate:'0 0',scale:'1',offset:.73},
              {translate:'0 -10px',offset:.86},
              {translate:'0 0'}
            ],{duration:650,easing:'ease-in-out'});
          }
          s.handoffPending=false;
          frame(s,tree?620:260);
        });
        return true;
      },
      get approachingNest(){return !!current?.approaching;},
      speak(marker,overlay){
        if(!marker?.getElement()?.isConnected||overlay.hidden||current&&!current.speaker)return;
        if(current?.marker===marker.getElement()&&current.overlay===overlay&&!current.leaving)return;
        const {lat,lng}=marker.getLngLat();
        return enter({marker,lat,lon:lng,speaker:true},'park',false,false,overlay);
      },
      action: (target,biome,overlay,battle=true) => enter(target,biome,battle,false,overlay),
      endAction: () => { if (current?.action) leave(); },
      fish: target => enter(target,'freshwater',false,true), get leaving(){return !!current?.leaving;}, get fishing(){return !!current?.fishing;}, get active(){return !!current;}};
  }
  P.EncounterScene = {create,terrainAt};
})(window.PokeEco);
