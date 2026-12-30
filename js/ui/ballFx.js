// The supplied Ruby/Sapphire ball sheets use closed, half-open and open frames.
// Keep battle state and catch outcomes independent of visual animation callbacks.
(function(P){
  'use strict';
  const sheets=new Set('poke great ultra master safari dive net nest timer repeat premier luxury'.split(' '));
  const root='assets/ball-fx/';
  const reduced=()=>P.shortMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const id=s=>document.getElementById(s);
  const tracked=new WeakMap();

  function setBall(img,key,fallback){
    const type=key?.replace(/_ball$/,'');
    if(img.dataset)img.dataset.ballType=type||'poke';
    const sheet=sheets.has(type);
    img.classList.toggle('ball-sheet',sheet);
    const url=sheet ? root+type+'.png' : fallback;
    if(img.getAttribute('src')!==url)img.src=url;
  }

  function layer(host,x,y){
    const el=document.createElement('span');
    el.className='ball-effect';
    el.setAttribute('aria-hidden','true');
    el.style.left=x;
    el.style.top=y;
    host.append(el);
    return el;
  }

  // Two alternating hues, spread, height, and lift for each ball's release.
  const bursts={
    great:[208,355,1.1,.8,5],ultra:[42,52,1.23,1.16,6],master:[278,315,1.3,1.28,8],
    safari:[90,55,.94,1,7],dive:[192,211,.73,.85,30],net:[163,201,1.26,.74,0],
    nest:[94,69,.85,.73,12],timer:[8,35,1,1,0],repeat:[28,4,1.13,.84,2],
    premier:[353,42,.9,1.17,3],luxury:[42,25,1,.7,18],quick:[201,53,1.36,.64,4],
    dusk:[276,119,1.15,1,3],fast:[36,8,1.42,.58,3],heavy:[216,200,1.08,.48,-12],
    moon:[215,51,.71,1.24,12],lure:[177,196,.91,.74,17],love:[328,347,.8,.84,14],
    level:[27,50,.7,1.22,12],heal:[322,193,.72,.69,19]
  };
  function sparks(el,success=false,delay=0,inward=false,type){
    const burst=bursts[type];
    // Each point has its own path and sprite clock. Gold arcs are reserved for a catch.
    const arcs=success ? [[-58,-40],[0,-76],[58,-40],[-27,-23],[30,-26]] :
      [[-44,-16],[40,12],[-10,-48],[32,-33],[-28,25],[-1,39]];
    arcs.forEach(([x,y],i)=>{
      const gold=success&&i<3;
      const point=document.createElement('i');
      point.className=gold?'ball-gold':'ball-light';
      if(burst&&!gold){
        const hue=burst[i%2];
        point.style.filter='brightness(0) saturate(100%) invert(84%) sepia(98%) saturate(1750%) hue-rotate('+(hue-50)+'deg) drop-shadow(0 0 3px hsl('+hue+' 90% 80%))';
        x*=burst[2];y=y*burst[3]-burst[4];
      }
      el.append(point);
      const ms=success?470:280;
      const start=delay+(i%3)*20;
      const end='translate('+x+'px,'+y+'px)';
      if(reduced()){
        point.style.backgroundPosition=gold?'0 33.333%':'100% 0';
        point.style.transform=end;
        return;
      }
      point.animate([
        {transform:'translate(0,0) scale(.35)',opacity:0},
        {transform:'translate('+x*.82+'px,'+(y-7)+'px)',opacity:1,offset:.46},
        {transform:end,opacity:1,offset:.72},
        {transform:'translate('+x*1.08+'px,'+(y+8)+'px) scale(.6)',opacity:0}
      ],{duration:ms,delay:start,fill:'both',direction:inward?'reverse':'normal'});
      const frames=gold?[0,1,2,2,2,3,4,5,6]:[0,1,1,0];
      point.animate(frames.map(n=>({
        backgroundPosition:gold?'0 '+(100*n/6)+'%':(100*n)+'% 0',easing:'steps(1,end)'
      })),{duration:ms,delay:start,fill:'both'});
    });
  }

  function hinges(img,delay,duration,close){
    if(!img.classList.contains('ball-sheet'))return;
    const easing='steps(1,end)';
    img.animate([{objectPosition:'50% 0%',easing},{objectPosition:'50% 50%',offset:.22,easing},
      {objectPosition:'50% 100%',offset:.45},{objectPosition:'50% 100%'}],
      {duration,delay,direction:close?'alternate':'normal',iterations:close?2:1,fill:'backwards'});
  }

  function clear(img){
    const old=tracked.get(img);
    if(!old)return;
    tracked.delete(img);
    old.motion.cancel();
    old.el.remove();
    img.parentElement?.classList.remove('ball-materializing');
  }

  // Anchor the effect to the same actor as the shadow, including during camera moves.
  function send(img,key,delay=0,recall=false,oak=false){
    clear(img);
    if(reduced())return 0;
    const host=img.parentElement;
    const back=img.id==='enc-partner-back';
    const x=oak ? img.offsetLeft+img.offsetWidth/2+'px' : '50%';
    const el=layer(host,x,oak?'calc(100% - 40px)':'calc(100% - 60px)');
    const orb=new Image();
    orb.alt='';
    setBall(orb,key,P.GbaAssets.getItemIconUrl(key));
    el.append(orb);
    const ms=recall?290:480;
    const from=oak?'-82px,-57px':back?'-84px,46px':'87px,-50px';
    orb.animate([
      {transform:'translate('+from+') rotate(-270deg) scale(.55)',opacity:0},
      {transform:'translate(0,-38px) rotate(-65deg)',opacity:1,offset:.24},
      {transform:'translate(0,0)',opacity:1,offset:.38},
      {opacity:1,offset:.56},{opacity:0,offset:.71},{opacity:0}
    ],{duration:ms,delay,fill:'both',direction:recall?'reverse':'normal'});
    hinges(orb,delay+ms*.31,ms*.39,false);
    sparks(el,false,delay+(recall?0:145),recall,orb.dataset.ballType);
    const motion=img.animate([
      {opacity:0,scale:'.04',filter:'brightness(0) invert(1)'},
      {opacity:0,scale:'.04',filter:'brightness(0) invert(1)',offset:.4},
      {opacity:1,scale:'.52',filter:'brightness(0) invert(1)',offset:.58},
      {opacity:1,scale:'1.05',filter:'brightness(1.4)',offset:.85},
      {opacity:1,scale:'1',filter:'none'}
    ],{duration:ms,delay,fill:'both',direction:recall?'reverse':'normal'});
    host.classList.add('ball-materializing');
    tracked.set(img,{motion,el});
    motion.onfinish=()=>{if(!recall && tracked.get(img)?.motion===motion)clear(img);};
    return ms+delay;
  }

  function absorb(orb,mon){
    if(reduced())return 0;
    const stage=orb.parentElement;
    const ground=orb.getBoundingClientRect();
    const aim=id('enc-target-outer').getBoundingClientRect();
    const dx=aim.width?aim.left+aim.width/2-ground.left-ground.width/2:0;
    const dy=aim.height?Math.min(-34,aim.top+aim.height/2-ground.top-ground.height/2):-76;
    const el=layer(stage,'calc(50% + '+dx+'px)','calc(50% + '+dy+'px)');
    sparks(el,false,0,true,orb.dataset.ballType);
    hinges(orb,0,150,true);
    orb.animate([{translate:dx+'px '+dy+'px'},{translate:'0 -76px'}],{duration:310,easing:'ease-in'});
    mon.animate([{opacity:1,scale:1},{filter:'brightness(0) invert(1)',offset:.32},
      {opacity:0,scale:.03,translate:dx+'px '+(dy+20)+'px',filter:'brightness(0) invert(1)'}],
      {duration:310,easing:'ease-in',fill:'forwards',id:'absorption'});
    return 310;
  }

  function resetCatch(){
    id('enc-stage').classList.remove('catch-absorbing');
    id('enc-catch-ball-stage').querySelectorAll('.ball-effect').forEach(el=>el.remove());
    for(const img of [id('enc-wild-sprite'),id('enc-catch-ball-img')]){
      for(const a of img.getAnimations())if(a.id==='absorption'||img.id==='enc-catch-ball-img')a.cancel();
    }
  }

  function success(){
    const el=layer(id('enc-catch-ball-stage'),'50%','28%');
    sparks(el,true,0,false,id('enc-catch-ball-img')?.dataset.ballType);
    el.animate([{opacity:1,offset:.8},{opacity:0}],{duration:530,fill:'forwards'}).onfinish=()=>el.remove();
  }
  function pop(orb){
    if(reduced())return 0;
    hinges(orb,0,150,false);
    return 150;
  }
  function reappear(img){
    if(reduced())return;
    const el=layer(img.parentElement,'50%','calc(100% - 40px)');
    sparks(el,false,0,false,id('enc-catch-ball-img')?.dataset.ballType);
    img.animate([{opacity:0,scale:.1,filter:'brightness(0) invert(1)'},
      {opacity:1,scale:1.06,filter:'brightness(1.6)',offset:.72},
      {opacity:1,scale:1,filter:'none'}],350).onfinish=()=>el.remove();
  }
  P.ballFx={reappear,pop,setBall,send,clear,absorb,resetCatch,success,reduced};
})(window.PokeEco);
