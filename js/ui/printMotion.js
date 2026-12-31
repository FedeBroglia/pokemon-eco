// Screen-only effects. Never draw the flash or motion into the exported PNG.
(function(P){
  const quiet=()=>P.shortMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prints=new WeakMap();
  let active;
  function flash(){
    if(active?.isConnected)return;
    P.SoundFx?.playEffect('shutter',.52);
    if(quiet())return;
    const pane=active=document.createElement('div');
    pane.setAttribute('aria-hidden','true');
    pane.style.cssText='position:fixed;inset:0;width:100%;height:100%;padding:0;margin:0;border:0;pointer-events:none;background:white;z-index:2147483647';
    const host=document.querySelector('dialog[open]')||document.body;
    host.append(pane);
    if(pane.showPopover){pane.popover='manual';pane.showPopover()}
    const a=pane.animate([{opacity:.95},{opacity:.9,offset:.11},{opacity:0}],{duration:420,easing:'ease-out',fill:'forwards'});
    a.finished.then(()=>pane.remove(),()=>pane.remove());
  }
  function slide(page){
    prints.get(page)?.cancel();
    if(quiet())return;
    const distance=Math.ceil(page.getBoundingClientRect().right)+45;
    const a=page.animate([
      {transform:'translate(-'+distance+'px,5%) rotate(-11deg)'},
      {transform:'translate(0,0) rotate(0deg)'}
    ],{duration:610,easing:'cubic-bezier(.1,.63,.38,.9)'});
    prints.set(page,a);
  }
  P.PrintMotion={flash,slide};
})(window.PokeEco);
