// Nests share the field camera and capture Bag. Only the final throw spends a berry.
(function(P) {
  'use strict';
  const {setTimeout,clearTimeout}=window.PokeEco?.clock || window;
  const sheet=new Image();
  sheet.src='assets/field/tall_grass.png';

  // The second 16x16 frame is the upright tuft. The GBA palette uses
  // the top-left colour for transparency. Decode it just once for all nests.
  sheet.decode().then(()=>{
    const sprite=document.createElement('canvas');
    sprite.width=sprite.height=16;
    const ctx=sprite.getContext('2d');
    ctx.drawImage(sheet,16,0,16,16,0,0,16,16);
    const frame=ctx.getImageData(0,0,16,16), pixels=frame.data;
    for(let i=0;i<pixels.length;i+=4){
      if(pixels[i]===pixels[0]&&pixels[i+1]===pixels[1]&&pixels[i+2]===pixels[2])pixels[i+3]=0;
    }
    function paint(){
      const copy=new ImageData(new Uint8ClampedArray(pixels),16,16);
      const palette=P.Grass?.current();
      ctx.putImageData(palette?P.Grass.tint(copy,palette):copy,0,0);
      document.documentElement.style.setProperty('--grass-tuft','url("'+sprite.toDataURL()+'")');
    }
    paint();
    document.addEventListener('grasspalette',paint);
  }).catch(()=>console.warn('Tall grass sprite unavailable'));

  // Offsets in metres. Each tuft has its own ground anchor, perspective and
  // depth order. Only the centre is a tab stop. Every tuft opens the same nest.
  const offsets=[[0,0],[-8.4,1.2],[8.2,-.9],[-4.7,8.4],[4,7.6],[-3.5,-7.7],[5.3,-8.6]];
  const leafBurst='<div class="wild-spawn-leaves" aria-hidden="true">'+
    [1,2,3,4,5].map(i=>'<span class="spawn-leaf lf-'+i+'"></span>').join('')+'</div>';
  function scatterLeaves(group,indices=[0,3,6]){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    // Reuse the land-spawn burst, spread across the patch.
    for(const index of indices){
      const tuft=group.parts[index].marker.getElement().firstElementChild;
      tuft.insertAdjacentHTML('beforeend',leafBurst);
      const burst=tuft.lastElementChild;
      setTimeout(()=>burst.remove(),930);
    }
  }
  function sway(tuft){
    tuft.style.setProperty('--sway-time',(2+Math.random()*2.5)+'s');
    tuft.style.setProperty('--sway-phase',(-Math.random()*4)+'s');
  }
  function place(n,makeMarker,interact){
    let leafDelay=4000+Math.random()*3500;
    const group={
      // Only advance on visible field ticks. No independent timers per nest.
      rustle(ms){
        if(n.active){
          const label=group.getElement().querySelector('.nest-clock');
          if(label)label.textContent=n.left+' left · '+Math.max(1,Math.ceil((n.expires-Date.now())/60000))+' min';
        }
        if(!n.active || n.left<=0 || (leafDelay-=ms)>0)return;
        leafDelay=4000+Math.random()*3500;
        scatterLeaves(group,[Math.floor(Math.random()*parts.length)]);
      },
      getElement:()=>parts[0].marker.getElement(),
      remove:()=>parts.forEach(p=>p.marker.remove()),
      activate:()=>parts.forEach(({marker},index)=>{
        const el=marker.getElement();
        el.classList.add('nest-active');
        if(!index&&!el.querySelector('.nest-clock')){
          const label=document.createElement('span');
          label.className='nest-clock';
          label.style.cssText='position:absolute;bottom:110%;left:50%;transform:translateX(-50%);background:#184d42ed;color:white;border-radius:6px;padding:2px 5px;font:600 12px system-ui;white-space:nowrap;pointer-events:none';
          el.append(label);
        }
        el.inert=true;
        el.firstElementChild.disabled=true;
        el.firstElementChild.setAttribute('aria-label','Rustling grass nest');
      })
    };
    const onClick=()=>{if(!n.active)interact(n,group);};
    const parts=group.parts=offsets.map(([x,y],i)=>{
      const lat=n.lat+y/111320,lon=n.lon+x/(111320*Math.max(.01,Math.cos(n.lat*Math.PI/180)));
      const html='<button type="button" class="nest-patch" aria-label="Grass nest"'+(i?' tabindex="-1"':'')+'><i></i></button>';
      const marker=makeMarker(lat,lon,html,{onClick});
      const tuft=marker.getElement().querySelector('i');
      if(i%2)tuft.style.scale='-1 1';
      sway(tuft);
      return {lat,lon,marker};
    });
    if(n.active)group.activate();
    return group;
  }

  function create(camera){
    const $=id=>document.getElementById(id);
    const overlay=$('nest-scene'),bag=$('nest-bag');
    const options=$('nest-options'),toss=$('nest-throw'),hint=$('nest-hint');
    const back=$('nest-back'),reopen=$('nest-reopen');
    let session;
    function toggleBag(open){
      bag.hidden=!open;
      reopen.setAttribute('aria-expanded',String(open));
      const choice=options.querySelector('button')||$('nest-dismiss');
      (open?choice:toss.hidden?reopen:toss).focus({preventScroll:true});
    }
    function close(){
      const s=session;
      if(!s)return;
      session=null;
      clearTimeout(s.timer);
      s.flight?.cancel();
      overlay.hidden=bag.hidden=true;
      if(s.spent && !s.activated)s.marker.activate();
      camera.endAction();
      s.focus?.focus({preventScroll:true});
    }
    function cancel(){
      if(!session||session.spent)return;
      if(!bag.hidden)toggleBag(false);
      else close();
    }
    function open(n,marker,biome,choices,feed){
      if(camera.active||session)return;
      session={marker,feed,focus:document.activeElement};
      back.disabled=false;
      reopen.hidden=false;
      toss.classList.remove('is-flying');
      toss.hidden=true;
      hint.textContent='Use a berry to lure Pokémon out.';
      options.innerHTML=choices||'<span class="help-text">Pick a berry from a berry tree and try again.</span>';
      overlay.hidden=false;
      if(!camera.action({lat:n.lat,lon:n.lon,tufts:marker.parts},biome,overlay,false))return close();
      toggleBag(true);
    }
    options.onclick=event=>{
      const choice=event.target.closest('[data-berry]');
      if(!choice||!session||session.spent)return;
      const id=session.id=choice.dataset.berry;
      toss.querySelector('img').src=P.GbaAssets.getItemIconUrl(id);
      toss.querySelector('span').textContent=P.Data.ITEMS[id].name;
      toss.setAttribute('aria-label','Throw '+P.Data.ITEMS[id].name);
      hint.textContent='Tap to throw';
      toss.hidden=false;
      toggleBag(false);
    };
    toss.onclick=()=>{
      const s=session;
      if(!s?.id||s.spent||!bag.hidden||camera.approachingNest)return;
      if(!s.feed(s.id)){
        toss.hidden=reopen.hidden=true;
        hint.textContent='The grass has gone quiet.';
        s.timer=setTimeout(close,1200);
        return;
      }
      s.spent=true;
      back.disabled=reopen.hidden=true;
      hint.textContent='';
      const a=toss.getBoundingClientRect(),b=s.marker.getElement().querySelector('i').getBoundingClientRect();
      const x=b.left+b.width/2-a.left-a.width/2,y=b.top+b.height*.66-a.top-a.height/2;
      P.SoundFx?.playEffect?.('fish_cast',.22);
      toss.classList.add('is-flying');
      function arrive(){
        if(session!==s)return;
        toss.hidden=true;
        s.marker.activate();
        s.activated=true;
        P.SoundFx?.playFieldMove('nest_rustle');
        scatterLeaves(s.marker);
        hint.textContent='The grass is rustling!';
        s.timer=setTimeout(close,950);
      }
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)return arrive();
      s.flight=toss.animate([
        {transform:'translate(0,0)'},
        {transform:'translate('+x/2+'px,'+(y-65)+'px) scale(.72)',offset:.62},
        {transform:'translate('+x+'px,'+y+'px) scale(.22)',opacity:0}
      ],{duration:525,easing:'ease-out'});
      s.flight.onfinish=arrive;
    };
    back.onclick=close;
    reopen.onclick=()=>toggleBag(true);
    $('nest-dismiss').onclick=()=>toggleBag(false);
    overlay.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel();}
      if(e.key!=='Tab')return;
      const controls=[...overlay.querySelectorAll('button:enabled')].filter(el=>el.getClientRects().length);
      const index=controls.indexOf(document.activeElement);
      e.preventDefault();
      controls[(index+controls.length+(e.shiftKey?-1:1))%controls.length]?.focus();
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&session)close();});
    return {open,cancel,get active(){return !!session;}};
  }
  // One tuft spans seven metres across the ground at its own anchor. Project
  // perpendicular to the view so pitch foreshortens the patch, not each blade.
  function projectedWidth(map,lon,lat,at,metres){
    const angle=map.getBearing()*Math.PI/180;
    const edge=map.project([lon+metres*Math.cos(angle)/(111320*Math.cos(lat*Math.PI/180)),
      lat-metres*Math.sin(angle)/111320]);
    return Math.abs(edge.x-at.x);
  }
  function sizeTuft(map,el,lon,lat,at=map.project([lon,lat])){
    const scale=(projectedWidth(map,lon,lat,at,7)/32).toFixed(3);
    if(el.style.getPropertyValue('--tuft-scale')!==scale)el.style.setProperty('--tuft-scale',scale);
  }
  P.NestScene={place,create,leafBurst,sizeTuft,projectedWidth};
})(window.PokeEco);
