// Decode the existing battle GIF on demand. Keep only the current frame and stop
// immediately when the status clears, the sprite changes or the battle ends.
(function(P) {
  'use strict';
  const {setTimeout,clearTimeout}=window.PokeEco?.clock || window;
  const sessions = new Map();
  function stop(img) {
    const task=sessions.get(img);
    if (!task) return;
    sessions.delete(img);
    task.cancel.abort();
    clearTimeout(task.timer);
    task.decoder?.close();
    task.canvas.remove();
    img.classList.remove('condition-source','condition-fallback');
  }

  function update(img,status) {
    const rate = {SLP:0.18,PAR:0.24,FRZ:0.1}[status];
    const src=img.src;
    const current=sessions.get(img);
    if (!rate || !src) return stop(img);
    if (current && current.src===src && current.rate===rate) return;
    stop(img);
    const task={src,rate,canvas:document.createElement('canvas'),cancel:new AbortController()};
    sessions.set(img,task);
    const live=()=>sessions.get(img)===task;
    const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
    function paint(frame,w,h) {
      const c=task.canvas;
      if (c.width!==w || c.height!==h) { c.width=w; c.height=h; }
      const ctx=c.getContext('2d');
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(frame,0,0);
      if (!c.isConnected) {
        c.setAttribute('aria-hidden','true');
        c.className='condition-frame';
        img.after(c);
        img.classList.add('condition-source');
      }
      const css=getComputedStyle(img);
      Object.assign(c.style,{left:img.offsetLeft+'px',top:img.offsetTop+'px',
        width:img.offsetWidth+'px',height:img.offsetHeight+'px',transform:css.transform,
        transformOrigin:css.transformOrigin,filter:css.filter});
    }
    async function run() {
      await img.decode();
      if (!live() || img.src!==src) return;
      paint(img,img.naturalWidth,img.naturalHeight);
      if(reduced) return;
      task.canvas.classList.add('condition-fallback');
      if (!window.ImageDecoder || !src.endsWith('.gif')) return;
      const res=await fetch(src,{signal:task.cancel.signal,cache:'force-cache'});
      if (!res.ok) return;
      const data=await res.arrayBuffer();
      if (!live()) return;
      const decoder=task.decoder=new ImageDecoder({data,type:'image/gif'});
      await decoder.tracks.ready;
      const count=decoder.tracks.selectedTrack.frameCount;
      if (count<2) return;
      let index=0;
      async function next() {
        if (!live()) return;
        if (document.hidden) { task.timer=setTimeout(next,600); return; }
        try {
          const {image}=await decoder.decode({frameIndex:index});
          try {
            if(!live()) return;
            task.canvas.classList.remove('condition-fallback');
            paint(image,image.displayWidth,image.displayHeight);
            index=(index+1)%count;
            task.timer=setTimeout(next,Math.max(40,(image.duration || 100000)/1000)/rate);
          } finally { image.close(); }
        } catch { if(live()) task.canvas.classList.add('condition-fallback'); }
      }
      next();
    }
    run().catch(()=>{ if (live() && !task.canvas.isConnected) stop(img); });
  }
  function spriteScale(sp,code,back=false) {
    const height = (sp?.heightDm || 8) / 10;
    const base = height<=.4 ? 1.75 : height<=.75 ? 1.98 : height<=1.25 ? 2.2 : height<=2 ? 2.42 : 2.62;
    const factor = {'TINY ★':.54,XXS:.60,XS:.8,XL:1.2,XXL:1.4,'HUGE ★':1.48}[code] || 1;
    // Keep the largest sprites clear of the HUD on small screens.
    return +Math.min(back ? 3.09 : 3.9, Math.max(0.70,base*factor*(back ? .79 : 1))).toFixed(2);
  }
  function traits(enc) {
    const label={XS:'small',XXS:'very small','TINY ★':'tiny',XL:'big',XXL:'very big','HUGE ★':'huge'}[enc.size?.code];
    return [enc.shiny && 'It’s shiny!',label && 'It’s '+label+'!'].filter(Boolean);
  }
  function attack(player,fx) {
    if(fx.stoppedBy){
      P.SoundFx?.playEffect(fx.stoppedBy,.32);
      if(fx.stoppedBy==='confusion')P.moveEffects.respond(player,'confusion',0);
      return null;
    }
    const source=document.getElementById(player?'enc-partner-observer':'enc-wild-center');
    const target=document.getElementById(player?'enc-wild-center':'enc-partner-observer');
    const still=P.shortMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dx=player?1:-1;
    const impact=P.moveEffects.play(player,fx)||125;
    const physical=fx.category==='physical';
    if(!still) source.animate([
      {translate:'0 0'},{translate:(-5*dx)+'px '+(4*dx)+'px',offset:.23},
      {translate:(dx*(physical?22:8))+'px '+(-dx*(physical?15:6))+'px',offset:.47},{translate:'0 0'}
    ],{duration:280,easing:'ease-out'});
    const sound=fx.miss?'miss':!fx.effect?'status':fx.effect>1?'strong':fx.effect<1?'weak':'hit';
    const hit=!fx.miss&&fx.effect>0;
    if(fx.blocked||fx.reflected){
      P.SoundFx?.playEffect('block',.4);
      P.moveEffects.respond(!player,'shield',0);
      return null;
    }
    if(!hit&&!fx.hasFeedback)P.SoundFx?.playEffect(sound,.28);
    if(still || (!fx.miss && !fx.effect))return hit?sound:null;
    if(!fx.miss && fx.effect){
      const d=(fx.critical?3:physical?2:1)*dx;
      document.getElementById('enc-stage')?.animate([
        {translate:'0 0'},{translate:d+'px -1px'},{translate:-d+'px 1px'},
        {translate:d*.5+'px 0'},{translate:'0 0'}
      ],{delay:impact,duration:145,easing:'ease-out'});
    }
    const kick=fx.miss?-23:fx.critical?18:9;
    target.animate([{translate:'0 0',filter:'none'},
      {translate:(kick*dx)+'px '+(-kick*dx/2)+'px',filter:fx.miss?'none':'brightness(2)'},
      {translate:'0 0',filter:'none'}],{delay:impact-25,duration:195});
    return hit?sound:null;
  }
  function snapshot(unit){
    return {unit,mon:unit.mon,hp:unit.mon.hp,status:unit.mon.status,screen:unit.screen||0,stages:{...unit.stages},confused:!!unit.confusion};
  }
  // One wave per direction and battler, even if two stats rise together.
  function collectStats(mark,player,queue){
    const {unit,mon}=mark;
    if(unit.mon!==mon||!mon.hp)return;
    const directions=new Set();
    for(const [key,n] of Object.entries(unit.stages)){
      const delta=n-(mark.stages[key]||0);
      if(delta)directions.add(delta>0?'up':'down');
    }
    for(const kind of directions)queue.push({kind,player,mon});
    return directions.size;
  }
  function playStats(queue,valid,done){
    let i=0;
    function step(){
      if(!valid())return;
      const event=queue[i++];
      if(!event)return done();
      if(!event.mon.hp)return step();
      const ms=P.shortMotion||matchMedia('(prefers-reduced-motion: reduce)').matches?420:865;
      P.moveEffects.respond(event.player,event.kind,0);
      P.SoundFx?.playEffect(event.kind,.34,ms-15);
      P.moveEffects.afterEffects(ms,step);
    }
    step();
  }
  // Let the health bar finish its 350 ms slide before the stat wave begins.
  function impactThenStats(hit,queue,valid,done){
    const pause=hit?480:0;
    if(hit)P.SoundFx?.playEffect(hit,.54,queue.length?pause-20:undefined);
    if(!queue.length)return done();
    if(pause)setTimeout(()=>playStats(queue,valid,done),pause);
    else playStats(queue,valid,done);
  }
  function feedback(mark,player,absorbed=false,queue){
    const {unit,mon}=mark;
    if(unit.mon!==mon||!mon.hp)return;
    const applied=mon.status!==mark.status&&['PAR','PSN','BRN','FRZ','SLP'].includes(mon.status);
    if(applied)
      P.SoundFx?.playEffect(mon.status.toLowerCase(),.32);
    const holder=document.getElementById(player?'enc-partner-observer':'enc-wild-center');
    if(!holder)return applied;
    const effects=new Set();
    if(mon.hp>mark.hp)effects.add('heal');
    if(unit.screen>mark.screen)effects.add('shield');
    if(unit.confusion&&!mark.confused)effects.add('confusion');
    const stats=queue||[];
    const changed=collectStats(mark,player,stats);
    if(!queue&&changed)playStats(stats,()=>unit.mon===mon,()=>{});
    let i=0;
    for(const name of effects){
      P.SoundFx?.playEffect(name==='heal'?'heal_move':name,.28);
      if(!absorbed||name!=='heal')P.moveEffects.respond(player,name,80+i++*145);
    }
    return applied||changed>0||effects.size>0;
  }
  P.battleMotion={collectStats,playStats,impactThenStats,snapshot,feedback,attack,traits,spriteScale,update, clear(){P.moveEffects.clear();for(const img of sessions.keys())stop(img);}};
})(window.PokeEco);
