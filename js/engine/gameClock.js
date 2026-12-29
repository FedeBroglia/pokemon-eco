// Gameplay uses a local clock. Browser timers, network timeouts and the device
// calendar remain native. A paused task never fires or builds up missed ticks.
(function(P,host){
  'use strict';
  const tasks=new Map();
  let next=0, frozen=null, offset=0;
  const now=()=> (frozen??host.performance.now())-offset;
  function arm(task){
    if(frozen!=null)return;
    const run=()=>{
      if(!tasks.has(task.id)||frozen!=null)return;
      if(task.repeat){
        task.due=now()+task.ms;
        arm(task);
      }else tasks.delete(task.id);
      if(task.frame)task.fn(now());
      else task.fn(...task.args);
    };
    task.handle=task.frame?host.requestAnimationFrame(run):host.setTimeout(run,Math.max(0,task.due-now()));
  }
  function schedule(fn,delay,repeat,frame,args){
    const ms=Math.max(0,Number(delay)||0);
    const task={id:++next,fn,ms,repeat,frame,args,due:now()+ms};
    tasks.set(next,task);arm(task);
    return next;
  }
  function stop(task){
    if(task.frame)host.cancelAnimationFrame(task.handle);
    else host.clearTimeout(task.handle);
  }
  function clear(id){
    const task=tasks.get(id);
    if(task){stop(task);tasks.delete(id);}
  }
  const clock=P.clock={
    performance:{now},
    get paused(){return frozen!=null;},
    setTimeout:(fn,ms,...args)=>schedule(fn,ms,false,false,args),
    setInterval:(fn,ms,...args)=>schedule(fn,ms,true,false,args),
    requestAnimationFrame:fn=>schedule(fn,0,false,true),
    clearTimeout:clear,clearInterval:clear,cancelAnimationFrame:clear,
    pause(){
      if(clock.paused)return;
      frozen=host.performance.now();
      tasks.forEach(stop);
    },
    resume(){
      if(!clock.paused)return 0;
      const elapsed=host.performance.now()-frozen;
      offset+=elapsed;frozen=null;
      tasks.forEach(arm);
      return elapsed;
    }
  };

  function setup(){
    const control=document.getElementById('dev-pause');
    const shade=document.getElementById('dev-freeze');
    let animations=[];
    function place(){
      const dialog=document.querySelector('dialog[open]:modal');
      const owner=dialog||document.body;
      if(control.parentElement!==owner)owner.append(shade,control);
      if(control.showPopover && !control.matches(':popover-open'))control.showPopover();
    }
    // Dynamic modal scenes mount after setup. Move the real pause controls
    // into the top layer on open, and return them before removing the scene.
    clock.placeControl=place;
    for(const dlg of document.querySelectorAll('dialog'))new MutationObserver(place).observe(dlg,{attributes:true,attributeFilter:['open']});
    place();
    const toggle=()=>{
      const pause=!clock.paused;
      if(pause){
        clock.pause();
        animations=document.getAnimations().filter(a=>a.playState==='running');
        for(const a of animations)a.pause();
        P.SoundFx?.pauseGameAudio(true);
        P.onGamePause?.();
      }else{
        const ms=clock.resume();
        P.onGameResume?.(ms);
        for(const a of animations)if(a.playState==='paused')a.play();
        animations=[];
        P.SoundFx?.pauseGameAudio(false);
      }
      for(const type of blocked) {
        if(pause)host.addEventListener(type,intercept,{capture:true,passive:false});
        else host.removeEventListener(type,intercept,true);
      }
      shade.hidden=!pause;
      control.setAttribute('aria-label',pause?'Resume game':'Pause game');
      control.setAttribute('aria-pressed',String(pause));
      control.textContent=pause?'▶':'Ⅱ';
      document.body.classList.toggle('game-paused',pause);
    };
    const intercept=e=>{
      if(e.target===control){
        if(e.type==='click'){e.preventDefault();e.stopImmediatePropagation();toggle();}
        return;
      }
      if(!clock.paused)return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const blocked=['pointerdown','pointermove','pointerup','wheel','touchstart','touchmove','touchend','keydown','keyup','contextmenu','cancel'];
    host.addEventListener('click',intercept,true);
  }
  if(host.document)host.addEventListener('DOMContentLoaded',setup);
})(window.PokeEco=window.PokeEco||{},window);
