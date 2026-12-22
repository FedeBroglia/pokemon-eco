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
    ctx.putImageData(frame,0,0);
    document.documentElement.style.setProperty('--grass-tuft','url("'+sprite.toDataURL()+'")');
  }).catch(()=>console.warn('Tall grass sprite unavailable'));

  function plant(patch){
    if(patch.childElementCount)return;
    for(const count of [3,4]){
      const row=document.createElement('span');
      row.className='grass-row';
      for(let i=0;i<count;i++){
        const tuft=document.createElement('i');
        tuft.style.setProperty('--sway-time',(2+Math.random()*2.5)+'s');
        tuft.style.setProperty('--sway-phase',(-Math.random()*4)+'s');
        row.append(tuft);
      }
      patch.append(row);
    }
  }

  function create(camera){
    const $=id=>document.getElementById(id);
    const overlay=$('nest-scene'),patch=$('nest-grass'),bag=$('nest-bag');
    const options=$('nest-options'),toss=$('nest-throw'),hint=$('nest-hint');
    const back=$('nest-back'),reopen=$('nest-reopen');
    let session;
    plant(patch);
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
      camera.endAction();
      if(s.spent){
        s.marker.getElement().classList.add('nest-active');
        s.marker.getElement().firstElementChild.setAttribute('aria-label','Rustling grass nest');
      }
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
      patch.classList.remove('nest-active');
      back.disabled=false;
      reopen.hidden=false;
      toss.classList.remove('is-flying');
      toss.hidden=true;
      hint.textContent='Use a berry to lure Pokémon out.';
      options.innerHTML=choices||'<span class="help-text">Pick a berry from a berry tree and try again.</span>';
      overlay.hidden=false;
      if(!camera.action({lat:n.lat,lon:n.lon,marker},biome,overlay,false))return close();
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
      if(!s?.id||s.spent||!bag.hidden||overlay.classList.contains('enc-arriving'))return;
      if(!s.feed(s.id)){
        toss.hidden=reopen.hidden=true;
        hint.textContent='The grass has gone quiet.';
        s.timer=setTimeout(close,1200);
        return;
      }
      s.spent=true;
      back.disabled=reopen.hidden=true;
      hint.textContent='';
      const a=toss.getBoundingClientRect(),b=patch.getBoundingClientRect();
      const x=b.left+b.width/2-a.left-a.width/2,y=b.top+b.height*.66-a.top-a.height/2;
      toss.classList.add('is-flying');
      function arrive(){
        if(session!==s)return;
        toss.hidden=true;
        patch.classList.add('nest-active');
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
  P.NestScene={plant,create};
})(window.PokeEco);
