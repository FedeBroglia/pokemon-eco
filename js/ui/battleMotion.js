// Decode the existing battle GIF on demand. Keep only the current frame and stop
// immediately when the status clears, the sprite changes or the battle ends.
(function(P) {
  'use strict';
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
  P.battleMotion={update, clear(){for(const img of sessions.keys())stop(img);}};
})(window.PokeEco);
