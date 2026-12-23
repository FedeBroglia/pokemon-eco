// Generate a grass palette at location lock. Developer previews are visual only.
(function(P){
  'use strict';
  const names=['Spring','Summer','Autumn','Winter'];
  const smooth=t=>t*t*(3-2*t);
  const blend=(a,b,t)=>a+(b-a)*t;
  const clamp=x=>Math.max(0,Math.min(1,x));
  function palette(day,lat,force){
    const fixed=names.indexOf(force);
    const phase=((day-80)/365*4+(lat<0?2:0)+4)%4;
    const base=Math.floor(phase),t=smooth(phase-base);
    const weights=[0,0,0,0];
    weights[base]=1-t;
    weights[(base+1)%4]=t;
    const a=Math.abs(lat),edge=a<35?1:3;
    const bias=smooth(clamp(a<35?(35-a)/15:(a-55)/15));
    const w=weights.map((x,i)=>fixed>=0?Number(i===fixed):blend(x,Number(i===edge),bias));
    return {day,lat,w,key:w.join('/'),name:names[w.indexOf(Math.max(...w))]};
  }
  // Convert only vegetation hues. Keep water, stone, flowers and transparent pixels intact.
  function tint(frame,{w},shade=1,hueShift=0){
    const d=frame.data,cache=new Map();
    const [spring,summer,fall,winter]=w;
    for(let i=0;i<d.length;i+=4){
      const r=d[i],g=d[i+1],b=d[i+2];
      if(!d[i+3]||g<=b+6||g<r-5||g-Math.min(r,b)<9)continue;
      const key=(r<<16)|(g<<8)|b;
      let rgb=cache.get(key);
      if(!rgb){
        const low=Math.min(r,b),high=Math.max(g,r),delta=high-low;
        const hue=high===g?120+60*(b-r)/delta:60*(g-b)/delta;
        if(hue<55||hue>160)continue;
        const l0=(high+low)/510;
        const h=(hue+hueShift*(1-.7*fall)-6*spring-10*summer+(43-hue)*fall+(140+14*l0-hue)*winter)/60;
        const l=clamp(shade*(l0*(1-.09*winter)+.096*winter-.027*fall-.015*summer));
        const saturation=clamp(delta/(255*(1-Math.abs(2*l0-1)))*(1+.15*spring+.25*summer-.38*winter)+.12*fall);
        const c=(1-Math.abs(2*l-1))*saturation,x=c*(1-Math.abs(h%2-1));
        rgb=(h<1?[c,x,0]:h<2?[x,c,0]:[0,c,x]).map(v=>Math.round(255*(v+l-c/2)));
        cache.set(key,rgb);
      }
      d[i]=rgb[0];d[i+1]=rgb[1];d[i+2]=rgb[2];
    }
    return frame;
  }
  // Water uses latitude alone. Preserve both light and dark wave pixels in the supplied tile.
  function waterColors(lat){
    const cold=smooth(clamp((Math.abs(lat)-18)/48));
    const mix=(warm,cool)=>warm.map((v,i)=>Math.round(blend(v,cool[i],cold)));
    return {deep:mix([20,159,198],[41,78,162]),shallow:mix([92,209,244],[104,194,239])};
  }
  function tintWater(frame,lat,contrast=1){
    const {deep}=waterColors(lat),d=frame.data;
    for(let i=0;i<d.length;i+=4){
      if(!d[i+3])continue;
      const light=(d[i+1]-123)/25*contrast;
      d[i]=deep[0]+light*12;
      d[i+1]=deep[1]+light*22;
      d[i+2]=deep[2]+light*15;
    }
    return frame;
  }
  let session,preview,buttonFrame;
  function current(){return preview||session;}
  function change(value,refresh){
    preview=value;
    document.dispatchEvent(new Event('grasspalette'));
    refresh?.();
  }
  function localPalette(lat,lon,offset){
    const now=new Date();
    const seconds=P.WorldApi?.getLocalTimeInfo(now,offset,lon).offsetSec ?? -now.getTimezoneOffset()*60;
    const local=new Date(+now+seconds*1000);
    const day=1+Math.floor((+local-Date.UTC(local.getUTCFullYear(),0,1))/86400000);
    return palette(day,lat);
  }
  function start(latitude,longitude){
    if(session)return;
    session=localPalette(latitude,longitude);
    document.dispatchEvent(new Event('grasspalette'));
    if(!preview)sync();
  }
  const $=id=>document.getElementById(id);
  function sync(){
    if(!$('grass-day'))return;
    $('grass-day').value=session?.day||80;
    $('grass-lat').value=Math.abs(session?.lat||0);
    $('grass-hemi').value=session?.lat<0?'-1':'1';
    $('grass-preset').value='auto';
    label();
  }
  function label(){
    const p=current();
    $('grass-readout').textContent=p?(preview?'Preview':'Local')+' · '+p.name+' · Day '+p.day+' · '+Math.abs(p.lat).toFixed(1)+'°'+(p.lat<0?'S':'N'):'Waiting for location';
  }
  function bind(refresh,allowed,position){
    sync();
    const reset=()=>{
      cancelAnimationFrame(buttonFrame);
      const here=position?.();
      if(Number.isFinite(here?.lat))session=localPalette(here.lat,here.lon,here.offset);
      if(preview || session)change(null,refresh);
      sync();
    };
    function update(e){
      if(!allowed())return;
      const preset=$('grass-preset');
      if(e.target!==preset)preset.value='date';
      if(preset.value==='auto')return reset();
      cancelAnimationFrame(buttonFrame);
      buttonFrame=requestAnimationFrame(()=>{
        if(!allowed())return;
        change(palette(+$('grass-day').value,$('grass-lat').value*$('grass-hemi').value,preset.value),refresh);
        label();
      });
    }
    for(const id of ['grass-preset','grass-day','grass-hemi','grass-lat'])$(id).oninput=update;
    $('grass-reset').onclick=reset;
    return reset;
  }
  P.Grass={palette,tint,waterColors,tintWater,current,start,bind};
})(window.PokeEco);
