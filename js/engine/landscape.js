(function (global) {
  'use strict';
  const {requestAnimationFrame,cancelAnimationFrame}=window.PokeEco?.clock || window;
  // Atmospheric perspective only. This layer never requests elevation tiles.
  // Visibility is independent of spawn lifetime. Distance is measured in
  // ground metres so zooming in can't reveal the far bank through the fog.
  function fogRange(weather,coastal,flash){
    if(weather!=='fog'&&!coastal)return null;
    return flash ? {near:68,far:145} : coastal ? {near:18,far:78} : {near:25,far:95};
  }
  function visibility(m,range){
    if(!range||m<=range.near)return 1;
    if(m>=range.far)return 0;
    const u=(m-range.near)/(range.far-range.near);
    return 1-u*u*(3-2*u);
  }
  function attach(map, options) {
    const haze = document.createElement('div');
    haze.className = 'distance-haze';
    haze.hidden = true;
    map.getCanvas().after(haze);
    const veil=document.createElement('canvas');
    veil.className='ground-fog';
    veil.setAttribute('aria-hidden','true');
    haze.after(veil);
    let frame,last,fogKey,image;
    function drawFog(range,time,anchor,pitch,height){
      const width=map.getContainer().clientWidth;
      if(!range||!width||!height){
        veil.classList.remove('visible');
        return;
      }
      const center=map.getCenter(),pad=map.getPadding();
      const eye=anchor?map.project([anchor.lon,anchor.lat]):map.project(center);
      const cx=(width+pad.left-pad.right)/2,cy=(height+pad.top-pad.bottom)/2;
      const scale=40075016.686*Math.cos(center.lat*Math.PI/180)/(512*2**map.getZoom());
      const key=[width,height,Math.round(eye.x),Math.round(eye.y),cx,cy,pitch,scale.toPrecision(5),range.near,range.far,time].join('|');
      if(key!==fogKey){
        const ctx=veil.getContext('2d');
        if(!ctx)return;
        // Small cached alpha mask below the markers. Invert the pitched
        // ground projection once per row, without any map tile queries.
        const w=Math.min(144,Math.ceil(width/6)),h=Math.min(160,Math.ceil(height/6));
        if(!image||image.width!==w||image.height!==h){
          veil.width=w;veil.height=h;image=ctx.createImageData(w,h);
        }
        const cos=Math.cos(pitch),slope=Math.tan(pitch)/(1.5*height);
        const step=y=>scale/Math.max(.001,1+(y-cy)*slope);
        const x0=(eye.x-cx)*step(eye.y),y0=(eye.y-cy)*step(eye.y)/cos;
        const tint=time==='night'?[63,82,111]:time==='dawn'||time==='dusk'?[178,190,209]:[214,227,235];
        const data=image.data;
        for(let j=0,k=0;j<h;j++){
          const y=(j+.5)*height/h,s=step(y),dy=(y-cy)*s/cos-y0;
          for(let i=0;i<w;i++){
            const dx=((i+.5)*width/w-cx)*s-x0;
            const fog=1-visibility(Math.sqrt(dx*dx+dy*dy),range);
            data[k++]=tint[0];data[k++]=tint[1];data[k++]=tint[2];data[k++]=Math.round(252*fog);
          }
        }
        ctx.putImageData(image,0,0);
        fogKey=key;
      }
      veil.classList.add('visible');
    }
    function draw() {
      frame = null;
      const { time, fog, visible, anchor } = options();
      const pitch = map.getPitch() * Math.PI / 180;
      const height = map.getContainer().clientHeight;
      drawFog(visible&&fog,time,anchor,pitch,height);
      haze.hidden = !visible || !height || pitch < 0.4;
      if (haze.hidden) return;
      const pad = map.getPadding();
      const cy = 0.5 + (pad.top - pad.bottom) / (2 * height);
      const metresPerPixel = 40075016.686 * Math.cos(map.getCenter().lat * Math.PI / 180) / (512 * 2 ** map.getZoom());
      const focal = 1.5 * height * metresPerPixel;
      const horizon = Math.max(0, cy - 1.5 / Math.tan(pitch));
      const near = Math.max(horizon + 0.01, cy - 187.5 * Math.cos(pitch) / (focal + 125 * Math.sin(pitch)));
      const tint = time === 'night' ? '43,76,133' : time === 'dawn' || time === 'dusk' ? '120,147,205' : '139,193,244';
      const gradient = 'linear-gradient(transparent ' + (horizon * 100).toFixed(1) + '%, rgba(' +
        tint + ',' + (fog ? 0.78 : 0.54) + ') ' + (horizon * 100 + 0.4).toFixed(1) +
        '%, transparent ' + (near * 100).toFixed(1) + '%)';
      if (gradient !== last) haze.style.background = last = gradient;
    }
    function update() { if (!frame) frame = requestAnimationFrame(draw); }
    map.on('move', update);
    map.on('resize', update);
    map.once('remove', () => { cancelAnimationFrame(frame); haze.remove();veil.remove(); });
    update();
    return { update };
  }
  global.PokeEco.Landscape = { attach, fogRange, visibility };
})(window);
