(function(P){
  const S=P.Sky,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function create(h){
    let stage='',point,map,home,mon,level,remaining,nextSpawn,nextFlock,last,stick,cloud,preview;
    let nextCloud=Date.now()+45000,visitors=[],x=0,y=0,heading=Math.PI/2;
    const root=document.createElement('section');
    root.id='sky-flight';root.hidden=true;
    root.innerHTML=`<div class="air-glow"></div><div class="air-shadows"><i class="flight-shadow rider-shadow"></i></div><canvas class="air-deck"></canvas><div class="air-dust"></div>
      <div class="air-flock"></div>
      <div class="air-rider"><canvas width="160" height="200"></canvas><canvas width="80" height="80"></canvas></div>
      <div class="air-hud"><div class="air-clock"><span></span><strong></strong><button>Land</button></div>
        <button class="air-stop" hidden>Visit</button><div class="air-controls"><button aria-label="Fly lower">▼</button>
        <div class="air-stick" aria-label="Steer" role="group" tabindex="0"><i></i></div>
        <button aria-label="Fly higher">▲</button></div></div>
      <div class="air-prompt"><p></p><button>Yes</button><button>No</button></div>`;
    document.body.append(root);
    const el=q=>root.querySelector(q),prompt=el('.air-prompt'),pad=el('.air-stick'),knob=el('.air-stick i');
    const [down,up]=root.querySelectorAll('.air-controls button'),rider=el('.air-rider');
    const [bird,player]=rider.children;
    const quiet=()=>h.state().reduceMotion||matchMedia('(prefers-reduced-motion:reduce)').matches;
    const here=()=>[h.position().lon,h.position().lat];
    const duration=ms=>quiet()?0:ms;
    function phase(value){
      stage=value;root.dataset.stage=value;root.hidden=!value||value==='encounter';
      document.body.classList.toggle('sky-meeting',value==='encounter'&&!visit);
      document.body.classList.toggle('in-flight',!!value&&value!=='encounter'&&value!=='visit');
    }
    function sprite(canvas,id,angle,time,shiny=false){
      const p=P.PmdSprites;
      p.drawSpriteFrame(canvas,{speciesId:id,flightOnly:true,animPrefs:[S.clip(typeof id==='string'?351:id,shiny)],
        noShadow:true,shiny,headingRad:angle,elapsedMs:time,elevationMode:'grounded'});
    }
    const mountImage=new Image();
    const flySheet=document.createElement('canvas');
    mountImage.onload=()=>{
      flySheet.width=mountImage.width;flySheet.height=mountImage.height;
      const c=flySheet.getContext('2d');
      c.drawImage(mountImage,0,0);
      const pixels=c.getImageData(0,0,flySheet.width,flySheet.height),data=pixels.data;
      // GBA sprite sheets reserve the first palette color for transparency.
      for(let i=0;i<data.length;i+=4)if(data[i]===data[0]&&data[i+1]===data[1]&&data[i+2]===data[2])data[i+3]=0;
      c.putImageData(pixels,0,0);
    };
    mountImage.src='assets/field/fly-bird.png';
    const directions={};
    // Register optional 32px fly-up and fly-down images after the rider artwork arrives.
    for(const [key,url] of Object.entries(P.flyBirdFrames||{})){
      const img=new Image();
      img.onload=()=>{directions[key]=img};
      img.src=url;
    }
    function mount(now,standing=false){
      const dir=Math.abs(Math.sin(heading))>.55?(Math.sin(heading)>0?'right':'left'):(Math.cos(heading)>0?'up':'down');
      const c=bird.getContext('2d');
      c.clearRect(0,0,160,200);c.imageSmoothingEnabled=false;
      c.save();c.translate(80,160);
      if(dir==='right')c.scale(-1,1);
      const sheet=directions[dir]||flySheet;
      if(sheet!==flySheet||mountImage.naturalWidth)c.drawImage(sheet,-32,-32,64,64);
      c.restore();
      P.GbaAssets.drawOfficialRedSprite(player,standing||directions[dir]?dir:Math.sin(heading)<0?'left':'right',0,standing?'normal':'fly',now,h.state().gender);
    }
    let pending=false;
    function requestCloud(){
      if(stage||!h.state()?.devMode)return;
      pending=true;
      if(!h.map())h.notice('Waiting for a map location. Your Fly cloud is queued.');
      tick(Date.now());
    }
    function clearCloud(){
      if(!cloud)return;
      cloud.map.off('move',positionCloud);
      cloud.map.getContainer().classList.remove('cloud-focus');
      cancelAnimationFrame(cloud.frame);
      cloud.marker.remove();cloud=null;
    }
    function positionCloud(){
      if(!cloud)return;
      const {map,position,button,shadow}=cloud;
      const pixel=map.project(position),height=map.getCanvas().clientHeight;
      const unit=P.NestScene.projectedWidth(map,...position,pixel,1);
      const scale=Math.min(1.55,Math.max(.32,unit/3.4));
      const lift=Math.min(height*.22,unit*38*Math.max(.4,Math.sin(map.getPitch()*Math.PI/180)));
      button.style.transform='translate(-50%,-100%) translateY(-'+lift+'px) scale('+scale+')';
      shadow.style.transform='translate(-50%,-50%) scale('+scale+','+scale*Math.max(.28,Math.cos(map.getPitch()*Math.PI/180))+')';
      cloud.marker.getElement().style.zIndex=String(P.PartnerPlay.depth(pixel.y));
    }
    // The path is fixed in map coordinates. Rotating the camera never re-aims it.
    function drift(now=performance.now()){
      if(!cloud||stage)return;
      const free=!document.hidden&&cloud.free;
      const delta=Math.min(100,Math.max(0,now-cloud.last));
      cloud.last=now;
      if(free)cloud.elapsed+=delta;
      const t=cloud.elapsed/25000;
      if(t>=1)return clearCloud();
      if(free||!cloud.position){
        cloud.position=P.PartnerPlay.lerp(cloud.start,cloud.end,quiet() ? .5 : t);
        cloud.marker.setLngLat(cloud.position);positionCloud();
      }
      cloud.frame=requestAnimationFrame(drift);
    }
    function tick(now,force=false){
      if(stage)return;
      const state=h.state(),user=h.partner();
      if(force&&state.devMode)pending=true;
      if(!state?.devMode)pending=false;
      if(!S.unlocked(state)||!state?.started||cloud&&cloud.map!==h.map()){
        clearCloud();return;
      }
      const free=h.available();
      if(cloud){
        cloud.free=free;
        cloud.button.disabled=!free;
        if(!free||!pending)return;
        clearCloud();
      }
      if(!free||!user||(!pending&&(now<nextCloud||!S.canFly(user))))return;
      const m=h.map(),{clientWidth:w,clientHeight:hgt}=m.getCanvas();
      if(!w||!hgt)return;
      const reverse=Math.random()<.5;
      const edge=(right,y)=>{
        const p=m.unproject([right?w+36:-36,hgt*y]);
        return [p.lng,p.lat];
      };
      const skew=(Math.random()-.5)*.12;
      const start=edge(reverse,.70+skew),end=edge(!reverse,.70-skew);
      const marker=h.marker(start[1],start[0],'<div class="cloud-pin"><span></span><button id="fly-wisp" aria-label="Investigate a passing cloud"><i></i></button></div>',{});
      const host=marker.getElement(),button=host.querySelector('button');
      host.classList.add('cloud-marker');
      cloud={map:m,marker,button,shadow:host.querySelector('span'),start,end,last:performance.now(),elapsed:0,free:true,preview:pending&&!S.canFly(user)};
      pending=false;nextCloud=now+150000+Math.random()*90000;
      button.onclick=event=>{event.stopPropagation();inspect()};m.on('move',positionCloud);drift();
    }
    let heldControls=[];
    function holdControls(){
      heldControls=['scrollZoom','boxZoom','doubleClickZoom','dragPan','dragRotate','keyboard','touchPitch','touchZoomRotate']
        .map(key=>map[key]).filter(control=>control?.isEnabled());
      for(const control of heldControls)control.disable();
    }
    function releaseControls(){
      for(const control of heldControls)control.enable();
      heldControls=[];
    }
    async function inspect(){
      if(stage||!cloud||!S.unlocked(h.state())||!h.available()||(!S.canFly(h.partner())&&!cloud.preview))return;
      preview=cloud.preview;
      mon=h.partner();map=h.map();map.stop();holdControls();
      const overlays=(map.getStyle().layers||[]).filter(l=>l.source==='eco-overlays')
        .map(l=>[l.id,map.getLayoutProperty(l.id,'visibility')||'visible']);
      for(const [id] of overlays)map.setLayoutProperty(id,'visibility','none');
      home={overlays,center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing(),padding:map.getPadding()};
      const focus=cloud.position;
      point=here();phase('focus');cloud.button.disabled=true;
      cloud.map.getContainer().classList.add('cloud-focus');
      map.easeTo({center:focus,zoom:Math.min(home.zoom+.45,map.getMaxZoom()),duration:duration(600)});
      await delay(duration(600));
      prompt.querySelector('p').textContent='Would you like '+(mon.nickname||P.Data.SPECIES_BY_ID[mon.speciesId].name)+' to use Fly?';
      phase('ask');
    }
    function restore(){
      map.stop();map.setMinZoom(home.minZoom??map.getMinZoom());
      const {overlays,minZoom,...camera}=home;
      for(const [id,value] of overlays)if(map.getLayer(id))map.setLayoutProperty(id,'visibility',value);
      if(visit){h.endVisit();visit=false}
      point=null;phase('');releaseControls();h.restore();map.jumpTo({...camera,center:here()});
      clearCloud();el('.air-flock').replaceChildren();visitors=[];
      nextCloud=Date.now()+160000+Math.random()*90000;
    }
    prompt.lastElementChild.onclick=restore;
    prompt.querySelector('button').onclick=()=>{
      if(stage!=='ask')return;
      if(!S.unlocked(h.state())||mon!==h.partner()||(!S.canFly(mon)&&!(preview&&h.state().devMode)))return restore();
      clearCloud();phase('banner');
      map.easeTo({center:here(),duration:duration(480)});
      h.use(mon,takeoff);
    };
    async function takeoff(){
      phase('launch');heading=Math.PI/2;
      rider.hidden=false;
      const start=performance.now();
      function animate(t){
        if(stage!=='launch')return;
        mount(t,t-start<700);requestAnimationFrame(animate);
      }
      animate(start);
      point=here();home.minZoom=map.getMinZoom();map.setMaxBounds(null);map.setMinZoom(Math.min(home.minZoom,14));
      pitch=65;bearing=map.getBearing();skyEnv=null;view=null;deckAt=0;
      // Settle behind the rider during pickup, before the vertical ascent.
      const base=perspective(0);
      map.easeTo({center:base.center,zoom:base.zoom,pitch,bearing,padding:{top:0,left:0,right:0,bottom:0},duration:duration(1430),easing:smooth});
      await delay(duration(1450));
      point=here();launchAt=point;
      visit=false;level=null;visited.clear();change=null;stopBtn.hidden=true;landBtn.textContent="Land";
      remaining=120;nextSpawn=5;nextFlock=12+Math.random()*9;last=performance.now();
      phase('air');altitude(0);mount(last);requestAnimationFrame(frame);
    }
    let change=null,visit=false,endsAt=0;
    let pitch=65,bearing=0,view=null,weatherAt=0,skyEnv,deckAt=0;
    const visited=new Set(),dust=el('.air-dust'),deck=el('.air-deck'),shade=el('.rider-shadow');
    const particles=Array.from({length:54},(_,i)=>{
      const node=document.createElement('i');dust.append(node);
      return {node,side:Math.sin(i*41)*105,ahead:Math.cos(i*37)*145-38,lift:i*.618%1};
    });
    const smooth=t=>t*t*(3-2*t);
    function altitude(n){
      if(stage!=='air'||!S.tiers[n]||change||n===level)return;
      const prior=level;
      level=n;root.dataset.level=n;
      down.disabled=up.disabled=true;
      el('.air-clock span').textContent=S.tiers[n].label+' sky';
      const ms=duration(prior==null?1750:3050);
      change={start:performance.now(),ms,from:prior==null?0:S.tiers[prior].height,launch:prior==null};
      if(!visited.has(n)){
        visited.add(n);
        spawn(false,true);spawn(false,true);
      }
    }
    function perspective(height){
      const c=map.getCanvas();
      return S.camera(point,height,pitch,bearing,c.clientWidth,c.clientHeight);
    }
    function orient(dx,dy){
      if(stage!=='air'||change?.launch)return;
      bearing+=dx*.39;pitch=Math.min(73,Math.max(42,pitch+dy*.16));
    }
    function transition(now){
      const target=S.tiers[level].height;
      if(!change)return target;
      const t=change.ms?Math.min(1,Math.max(0,(now-change.start)/change.ms)):1;
      const f=smooth(t),speed=4*t*(1-t),z=change.from+(target-change.from)*f;
      dust.style.opacity=String(speed*.82);
      if(t<1&&!quiet()){
        const c=perspective(z);
        for(const mote of particles){
          const at=mote.lift*260+Math.min(target,change.from)-125;
          const a=c.project(mote.side,mote.ahead,at);
          const b=c.project(mote.side,mote.ahead,at+speed*(target-change.from)*.027);
          mote.node.style.transform='translate('+a.x+'px,'+a.y+'px) rotate('+Math.atan2(b.y-a.y,b.x-a.x)+'rad) scaleX('+Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)/2)+')';
        }
      }
      if(t===1){change=null;down.disabled=level===0;up.disabled=level===2}
      return z;
    }
    function shadow(node,pos,z,c){
      const fade=Math.max(0,Math.min(1,(100-c.height)/39,(91-z)/30));
      node.hidden=!fade;
      if(!fade)return;
      const at=map.project(pos),scale=Math.min(2,at.y>0?P.NestScene.projectedWidth(map,...pos,at,1)*.4:0);
      node.style.cssText='left:'+at.x+'px;top:'+at.y+'px;opacity:'+fade+';transform:translate(-50%,-50%) scale('+scale+','+scale*c.cos+') rotate('+(-c.angle)+'rad)';
    }
    // Intersect pixel rays with a cloud plane below the player. The same fBm
    // sampler as the overworld sky keeps wisps tied to the map during turns.
    function clouds(c,now){
      const above=c.height-76;
      deck.hidden=above<=0;
      if(deck.hidden)return;
      deck.style.opacity=String(Math.min(.78,above/68));
      if(now<deckAt)return;
      deckAt=now+100;
      const noise=P.WeatherOverlay.cloudNoise;
      const w=Math.min(176,Math.ceil(c.w/5)),h=Math.min(180,Math.ceil(c.h/5));
      if(deck.width!==w||deck.height!==h){deck.width=w;deck.height=h}
      const ctx=deck.getContext('2d'),e=hEnv(),dark=e.time==='night'||S.storm(e);
      ctx.clearRect(0,0,w,h);
      const opacity=Math.min(.78,.64-(e.cloudCoverPct??25)*.002);
      const cos=Math.cos(c.angle),sin=Math.sin(c.angle);
      const east=(point[0]-launchAt[0])*111320*Math.cos(point[1]*Math.PI/180),north=(point[1]-launchAt[1])*111320;
      const wind=(quiet()?0:now*.001)*Math.min(12,(e.windKmh||10)/3.6),dir=windAngle(e);
      const baseX=east-wind*Math.sin(dir),baseY=north-wind*Math.cos(dir);
      for(let j=0;j<h;j++){
        const v=(.5-j/h)/1.5,d=c.cos-v*c.sin;
        if(d<.12)continue;
        const range=(above+c.boom*c.cos)/d,forward=range*(c.sin+v*c.cos)-c.boom*c.sin;
        for(let i=0;i<w;i++){
          const side=(i/w-.5)*c.w*range/c.focal;
          const n=noise((baseX+forward*sin+side*cos)/118,(baseY+forward*cos-side*sin)/118);
          if(n<opacity)continue;
          ctx.globalAlpha=Math.min(.94,(n-opacity)*6)*Math.min(1,(d-.12)*5);
          ctx.fillStyle=dark?(n>opacity+.13?'#a2b8d3':'#506488'):(n>opacity+.13?'#fff':'#cde5f7');
          ctx.fillRect(i,j,1,1);
        }
      }
    }
    let launchAt;
    const windAngle=e=>((e.windFromDeg??250)+180)*Math.PI/180;
    function hEnv(){
      if(!skyEnv||performance.now()>weatherAt){
        const [lon,lat]=point,original=h.env(),water=h.water(lat,lon);
        const site=P.WorldApi.cachedHabitat(lat,lon);
        const terrain=h.terrain(lat,lon);
        const distant=P.PartnerPlay.distance(point,launchAt)>150;
        const biome=water?(site?.biome==='saltwater'||original.biome==='saltwater'||terrain==='saltwater'?'saltwater':'freshwater'):
          site?.biome||(distant?terrain:original.biome);
        skyEnv={...original,lat,lon,biome,osmTags:site?.osmTags||(distant?[]:original.osmTags),onWater:!!water,nearWater:!!(water||site?.nearWater||(!distant&&original.nearWater)),
          hour:P.WorldApi.getLocalTimeInfo(new Date(),original.utcOffsetSec,lon).hours,
          badges:h.state().journey?.count||0};
        weatherAt=performance.now()+1500;
      }
      return skyEnv;
    }
    down.onclick=()=>altitude(level-1);up.onclick=()=>altitude(level+1);
    function steer(dx,dy){
      const mag=Math.max(1,Math.hypot(dx,dy));x=dx/mag;y=dy/mag;
      knob.style.transform='translate('+x*36+'px,'+y*36+'px)';
      if(x||y)heading=Math.atan2(x,-y);
    }
    function release(){stick=null;steer(0,0)}
    pad.onpointerdown=e=>{stick=e.pointerId;pad.setPointerCapture(stick);pad.onpointermove(e)};
    pad.onpointermove=e=>{
      if(stick!==e.pointerId)return;
      const r=pad.getBoundingClientRect();steer((e.clientX-r.left-r.width/2)/40,(e.clientY-r.top-r.height/2)/40);
    };
    pad.onlostpointercapture=release;
    pad.onpointerup=pad.onpointercancel=release;
    pad.onkeydown=e=>{
      const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowRight:[1,0],ArrowLeft:[-1,0]}[e.key];
      if(dir){e.preventDefault();steer(...dir)}
    };
    pad.onkeyup=pad.onblur=release;
    window.addEventListener('keydown',e=>{
      if(!stage||stage==='encounter'||stage==='visit'&&h.visitBusy())return;
      if(e.key==='Escape'){
        e.preventDefault();e.stopImmediatePropagation();
        if(stage==='ask')restore();
        else if(stage==='air'||stage==='visit')land();
      }
    },true);
    window.addEventListener('blur',release);
    // Generate a single small, soft-edged thunderhead per electric group.
    // It travels with the middle member and never captures clicks.
    function thunderhead(){
      const node=document.createElement('canvas'),ctx=node.getContext('2d');
      node.width=64;node.height=28;node.className='air-thunderhead';
      const start=Math.random()*150;
      for(let y=0;y<28;y++)for(let x=0;x<64;x++){
        const edge=Math.hypot((x-32)/32,(y-14)/14);
        const n=P.WeatherOverlay.cloudNoise(start+x/19,y/14)-edge*.5;
        if(n<.08)continue;
        ctx.globalAlpha=Math.min(.85,(n-.08)*5);
        ctx.fillStyle=n>.36?'#acbdd5':n>.21?'#7689ad':'#465981';
        ctx.fillRect(x,y,1,1);
      }
      el('.air-flock').prepend(node);return node;
    }
    function spawn(flock,initial=false){
      const env=hEnv(),group=visitors.filter(v=>v.level===level);
      const plan=flock?S.formation(env,level,8-group.length):{ids:[S.roll(S.pool(env,level))],shape:'solo'};
      if(!plan?.ids[0])return;
      const angle=bearing*Math.PI/180,side=angle+Math.PI/2;
      const c=map.getCanvas(),aspect=c.clientWidth/c.clientHeight;
      const wind=plan.shape==='drift',sign=Math.random()<.5?1:-1;
      const direction=wind?windAngle(env):angle+sign*Math.PI/2+(Math.random()-.5)*.75;
      const speed=wind?Math.max(4,Math.min(11,(env.windKmh||18)/3.6)):flock?8:3.8;
      const offset=P.PartnerPlay.offset;
      const mid=offset(point,initial?(group.length?26:88):30+Math.random()*68,angle);
      const start=initial?offset(mid,(group.length?1:-1)*Math.min(60,aspect*43),side):
        offset(mid,-Math.min(135,aspect*108+6),direction);
      plan.ids.forEach((id,i)=>{
        const enc=P.Ecology.createSpecialEncounter(id,env,flock?'Passing migration':'Airborne encounter','sky');
        if(!enc||enc.speciesId!==id||enc.disguise)return;
        const btn=document.createElement('button'),canvas=document.createElement('canvas');
        btn.setAttribute('aria-label','Encounter '+P.Data.SPECIES_BY_ID[id].name);
        btn.dataset.formation=plan.shape;
        canvas.width=160;canvas.height=200;btn.append(canvas);el('.air-flock').append(btn);
        const dark=document.createElement('i');dark.className='flight-shadow';el('.air-shadows').append(dark);
        const [along,across,dz]=S.spacing(plan.shape,i);
        const pos=offset(offset(start,along,direction),across,direction+Math.PI/2);
        const mist=plan.shape==='storm'&&i===1?thunderhead():null;
        const v={btn,canvas,enc,mist,dir:direction,pos,level,age:0,speed,dark,delay:i*.68,flock,
          z:S.tiers[level].height+dz+(flock?0:Math.random()*12-6)};
        btn.onclick=()=>meet(v);visitors.push(v);
      });
    }
    function flyBy(v,dt,c,now){
      v.age+=dt;
      v.pos=P.PartnerPlay.offset(v.pos,dt*v.speed,v.dir);
      const east=((v.pos[0]-point[0]+540)%360-180)*111320*Math.cos(point[1]*Math.PI/180);
      const north=(v.pos[1]-point[1])*111320;
      const ahead=east*Math.sin(c.angle)+north*Math.cos(c.angle);
      const side=east*Math.cos(c.angle)-north*Math.sin(c.angle);
      if(v.age>38||Math.hypot(east,north)>295){v.btn.remove();v.dark.remove();v.mist?.remove();return false}
      const z=v.z+(quiet()?0:Math.sin(v.age*2+v.delay)*1.65);
      const p=c.project(side,ahead,z),size=Math.max(.34,Math.min(1.6,285/p.depth));
      const opacity=Math.max(0,Math.min(1,(54-Math.abs(c.height-S.tiers[v.level].height))/15,v.age*3,(38-v.age)*2));
      v.btn.hidden=!opacity||p.depth<40||p.x< -70||p.x>c.w+70||p.y< -50||p.y>c.h+50;
      if(v.mist){
        v.mist.hidden=!opacity||p.depth<40;
        v.mist.style.cssText='left:'+p.x+'px;top:'+p.y+'px;opacity:'+opacity+';transform:translate(-50%,-70%) scale('+size+')';
      }
      shadow(v.dark,v.pos,z,c);
      if(v.btn.hidden)return true;
      v.btn.disabled=!!change;
      v.btn.style.cssText='left:'+p.x+'px;top:'+p.y+'px;opacity:'+opacity+';transform:translate(-50%,-50%) scale('+size+');z-index:'+Math.round(1000-p.depth);
      sprite(v.canvas,v.enc.species.fieldId||v.enc.speciesId,v.dir-c.angle,now+v.delay*250,v.enc.shiny);
      return true;
    }
    function meet(v){
      if(stage!=='air'||change||!visitors.includes(v)||v.level!==level||h.busy())return;
      release();map.stop();
      v.enc.origin={lon:v.pos[0],lat:v.pos[1]};v.enc.airborne=true;
      v.btn.remove();v.dark.remove();v.mist?.remove();visitors.splice(visitors.indexOf(v),1);
      phase('encounter');h.encounter(v.enc);
    }
    const clock=el('.air-clock'),landBtn=clock.querySelector('button'),stopBtn=el('.air-stop');
    function cleanup(){
      for(const v of visitors){v.btn.remove();v.dark.remove();v.mist?.remove()}
      visitors=[];change=null;dust.style.opacity='0';
    }
    async function land(stop=false){
      if(stage!=='air'&&stage!=='visit'||stage==='visit'&&h.visitBusy())return;
      const seconds=stop&&S.visitSeconds(h.state(),remaining,Date.now());
      if(stop&&!seconds)return;
      release();cleanup();rider.hidden=visit;phase('land');
      const fade=document.createElement('div');fade.className='air-black';
      if(!seconds){
        if(quiet())fade.style.animation='none';
        document.body.append(fade);
      }
      if(!visit){
        const start=performance.now(),ms=duration(seconds?850:1100),from=view?.height??S.tiers[level].height;
        await new Promise(resolve=>{
          function descend(now){
            const t=ms?Math.min(1,Math.max(0,(now-start)/ms)):1;
            const c=perspective(from*(1-smooth(t)));
            map.jumpTo({center:c.center,zoom:c.zoom,pitch,bearing});
            if(t<1)requestAnimationFrame(descend);else resolve();
          }
          descend(start);
        });
        if(seconds){
          map.easeTo({center:point,pitch:home.pitch,zoom:home.zoom,padding:home.padding,duration:duration(510)});
          await delay(duration(520));
        }
      }else await delay(duration(1150));
      if(seconds){
        const state=h.state(),old=state.visitAgainAt;
        state.visitAgainAt=Date.now()+S.visitWait;
        if(!P.Storage.save(state)){
          state.visitAgainAt=old;restore();h.notice('Couldn’t save the visit. Please check device storage.');return;
        }
        visit=true;endsAt=Date.now()+seconds*1000;
        remaining=seconds;nextSpawn=0;last=performance.now();
        phase('visit');releaseControls();
        for(const [id,value] of home.overlays)if(map.getLayer(id))map.setLayoutProperty(id,'visibility',value);
        map.setMinZoom(home.minZoom);
        try {weatherAt=0;h.beginVisit(point,hEnv())}
        catch(error){
          state.visitAgainAt=old;P.Storage.save(state);restore();
          h.notice('Couldn’t start this visit. You can try again.');console.error(error);return;
        }
        landBtn.textContent='Return';el('.air-clock span').textContent='Visit';
        stopBtn.hidden=true;requestAnimationFrame(frame);
        return;
      }
      restore();fade.style.animation='none';fade.style.opacity=0;setTimeout(()=>fade.remove(),450);
    }
    landBtn.onclick=()=>land();stopBtn.onclick=()=>land(true);
    function frame(now){
      if(!['air','encounter','visit'].includes(stage))return;
      requestAnimationFrame(frame);
      if(stage==='encounter'){
        last=now;
        if(!h.busy()){phase('air');view=null}
        return;
      }
      if(now-last<32)return;
      const elapsed=(now-last)/1000,dt=Math.min(.25,elapsed);last=now;
      remaining=visit?(endsAt-Date.now())/1000:remaining-elapsed;
      if(visit)root.hidden=h.visitBusy();
      if(remaining<=0){
        if(!visit||!root.hidden)land();
        return;
      }
      const seconds=Math.ceil(remaining);
      el('.air-clock strong').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
      if(visit)return;
      const alt=transition(now),angle=bearing*Math.PI/180;
      const allowance=S.visitSeconds(h.state(),remaining,Date.now());
      stopBtn.hidden=!allowance||!!change;
      if(!stopBtn.hidden)stopBtn.textContent='Visit · '+allowance+'s · Once per 12h';
      if((x||y)&&!change?.launch){
        const cos=Math.cos(angle),sin=Math.sin(angle);
        point=S.move(point,x*cos-y*sin,x*sin+y*cos,dt);
        point[0]=(point[0]+540)%360-180;point[1]=Math.max(-85,Math.min(85,point[1]));
      }
      const c=perspective(alt);
      if(!view||view.height!==alt||view.pitch!==pitch||view.bearing!==bearing||view.w!==c.w||view.h!==c.h||x||y){
        map.jumpTo({center:c.center,zoom:c.zoom,bearing,pitch});
      }
      view=c;
      mount(now);clouds(c,now);shadow(shade,point,alt,c);
      nextSpawn-=dt;nextFlock-=dt;
      const count=visitors.filter(v=>v.level===level).length;
      if(!change&&nextFlock<=0&&count<=5){spawn(true);nextFlock=29+Math.random()*18}
      if(!change&&nextSpawn<=0&&count<5){spawn(false);nextSpawn=count<2?2:5+Math.random()*3}
      visitors=visitors.filter(v=>flyBy(v,dt,c,now));
    }
    return {tick,requestCloud,orient,get moving(){return !!change},get active(){return !!stage&&stage!=='visit'},
      get point(){return stage==='visit'?null:point},get stage(){return stage}};
  }
  P.Flight={create};
})(window.PokeEco);
