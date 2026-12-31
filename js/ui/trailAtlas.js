(function(P){
  'use strict';
  const W=960,H=720;
  function locations(entry){
    const [lon,lat]=entry.origin,units=111320*Math.cos(lat*Math.PI/180);
    return entry.points.map(([x,y,gap])=>[lon+x/units,lat+y/111320,gap]);
  }
  const colors={Poppy:'#c93b38',Ocean:'#1664bd',Teal:'#007568',Violet:'#743bba',Berry:'#bf216d',Amber:'#cf7500',Slate:'#263e50'};
  const defaults={count:false,dots:false,line:'dots',color:colors.Poppy,angle:'auto',grain:30,saturation:65,weather:true,particles:true};
  const radians=Math.PI/180;
  function random(seed){
    return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  }
  function project(x,y,deg){
    const a=deg*radians;
    return [Math.cos(a)*x+Math.sin(a)*y,Math.cos(a)*y-Math.sin(a)*x];
  }
  // Use every fix, not just the two opposite corners of the GPS bounds.
  // A slender track reads best horizontally, even if a diagonal could fill more space.
  function framing(pts,angle='auto'){
    let best;
    function consider(deg){
      const a=deg*radians,c=Math.cos(a),s=Math.sin(a);
      let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
      for(const [x,y] of pts){
        const u=x*c+y*s,v=y*c-x*s;
        l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v);
      }
      const w=r-l,h=b-t,span=Math.max(w/752,h/460,1e-12);
      const score=span*(1+.24*h/(w+h||1))+.000001*span*Math.abs(deg);
      if(!best||score<best.score){
        best={score,deg,span,center:project((l+r)/2,(t+b)/2,-deg)};
      }
    }
    if(angle==='auto'){
      const dx=pts.at(-1)[0]-pts[0][0],dy=pts.at(-1)[1]-pts[0][1];
      const linear=pts.every(([x,y])=>Math.abs((x-pts[0][0])*dy-(y-pts[0][1])*dx)<=(dx*dx+dy*dy)*.10);
      if(linear&&(dx||dy))consider(Math.atan2(dy,dx)/radians);
      else for(let d=-90;d<90;d++)consider(d);
    }else consider(Number(angle));
    return best;
  }
  function loop(entry){
    const [x,y]=entry.points[0],[u,v]=entry.points.at(-1);
    return Math.hypot(u-x,v-y)<=5;
  }
  function view(entry,angle){
    const geo=!!entry.origin;
    const pts=geo?locations(entry).map(([lon,lat])=>[(lon+180)/360,
      (1-Math.asinh(Math.tan(Math.max(-85,Math.min(85,lat))*radians))/Math.PI)/2]):
      entry.points.map(([x,y])=>[x,-y]);
    const fit=framing(pts,angle);
    if(loop(entry)&&entry.points.every(([x,y])=>Math.hypot(x-entry.points[0][0],y-entry.points[0][1])<=5)){
      const diameter=Math.max(100,(entry.meters||0)/Math.PI);
      fit.span=diameter/440/(geo?40075017*Math.cos(entry.origin[1]*radians):1);
      if(angle==='auto')fit.deg=0;
    }
    const zoom=Math.min(18,Math.log2(1/(512*fit.span)));
    const scale=geo?512*2**zoom:1/fit.span;
    const shift=project(0,-26,-fit.deg);
    const [x,y]=fit.center.map((v,i)=>v+shift[i]/scale);
    const center=[360*x-180,Math.atan(Math.sinh(Math.PI*(1-2*y)))/radians];
    const pins=pts.map(([u,v],i)=>{
      const [a,b]=project((u-x)*scale,(v-y)*scale,fit.deg);
      return [W/2+a,H/2+b,entry.points[i][2]];
    });
    return {center,zoom,bearing:fit.deg,pins};
  }
  function route(ctx,points,opts,closed,mask=false){
    const ink=opts.color||colors.Poppy;
    if(closed){
      // A round trip gets a single location pin unless a recorded track is requested.
      ctx.beginPath();ctx.arc(points[0][0],points[0][1],11,0,Math.PI*2);
      ctx.fillStyle=ink;ctx.fill();ctx.strokeStyle='#fffefa';ctx.lineWidth=3;ctx.stroke();
      return;
    }
    ctx.beginPath();ctx.lineCap=ctx.lineJoin='round';
    points.forEach(([x,y,gap],i)=>{
      if(!i||gap){ctx.moveTo(x,y);return}
      const b=points[i-1],single=(i<2||b[2])&&(!points[i+1]||points[i+1][2]);
      if(single){
        const dx=x-b[0],dy=y-b[1];
        ctx.quadraticCurveTo((b[0]+x)/2+dy*.24,(b[1]+y)/2-dx*.24,x,y);
      }else{
        const a=i<2||b[2]?b:points[i-2],d=points[i+1]&&!points[i+1][2]?points[i+1]:points[i];
        ctx.bezierCurveTo(b[0]+(x-a[0])*.12,b[1]+(y-a[1])*.12,x-(d[0]-b[0])*.12,y-(d[1]-b[1])*.12,x,y);
      }
    });
    const dotted=opts.line==='dots',dash=opts.line==='dash';
    if(!mask)ctx.setLineDash(dotted?[.1,15]:dash?[17,14]:[]);
    const layers=dotted?[['#fffefa',11],[ink,7]]:
      opts.line==='ink'?[['#fffefa',8],[ink,5]]:[['#173e43',10],['#fff1cf',8],[ink,5]];
    for(const [color,width] of layers){ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()}
    ctx.setLineDash([]);
    const joined=closed||Math.hypot(points[0][0]-points.at(-1)[0],points[0][1]-points.at(-1)[1])<8;
    points.forEach(([x,y],i)=>{
      const end=i===0||i===points.length-1;
      if(!opts.dots&&!end)return;
      ctx.beginPath();ctx.arc(x,y,end?i&&joined?6:10:Math.max(1.8,Math.min(4,470/points.length)),0,Math.PI*2);
      ctx.fillStyle=i===0?'#1c8b80':end?ink:'#fff3ce';ctx.fill();
      ctx.strokeStyle=end?'#fff8dc':ink;ctx.lineWidth=end?2.5:1.3;ctx.stroke();
    });
  }
  // Soften the terrain separately. Share the weather wash with the sprite layer.
  function condition(sky){
    return sky.monsoon?'storm':sky.fog?'fog':sky.dust?'dust':sky.weather;
  }
  function paper(c,entry,opts){
    const area=c.getImageData(0,0,W,H).data;
    if(opts.grain<100){
      const low=document.createElement('canvas');low.width=W/3;low.height=H/3;
      const g=low.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c.canvas,0,0,low.width,low.height);
      const smooth=document.createElement('canvas');smooth.width=W;smooth.height=H;
      const ink=smooth.getContext('2d');ink.drawImage(low,0,0,W,H);
      const shade=ink.getImageData(0,0,W,H),d=shade.data;
      // Preserve roads, shores and other strong edges while muting grass speckles.
      for(let k=0;k<area.length;k+=4){
        const diff=Math.abs(d[k]-area[k])+Math.abs(d[k+1]-area[k+1])+Math.abs(d[k+2]-area[k+2]);
        const blend=Math.max(0,Math.min(1,(155-diff)/85))*(1-opts.grain/100);
        for(let j=k;j<k+3;j++)d[j]=area[j]+(d[j]-area[j])*blend;
      }
      c.putImageData(shade,0,0);
    }
    if(opts.saturation!==100){
      const src=document.createElement('canvas');src.width=W;src.height=H;
      src.getContext('2d').drawImage(c.canvas,0,0);
      c.save();c.filter='saturate('+opts.saturation+'%)';c.drawImage(src,0,0);c.restore();
    }
    if(!opts.weather||!entry.scene)return {area};
    const sky=entry.scene,tint=document.createElement('canvas');
    tint.width=W;tint.height=H;
    const t=tint.getContext('2d');
    function wash(top,base){
      const g=t.createLinearGradient(0,0,0,H);g.addColorStop(0,top);g.addColorStop(1,base);
      t.fillStyle=g;t.fillRect(0,0,W,H);
    }
    const time={dawn:['#f7a79233','#ffebac1c'],dusk:['#6434813a','#ff9c4237'],night:['#0b1c5070','#192c565e']};
    const weather={clear:['#fff5b514','#fff7ee1a'],partly_cloudy:['#52719b10','#f5fadd08'],
      cloudy:['#48597230','#c4c9cd18'],rain:['#11285759','#50669048'],storm:['#08173c8b','#233b6660'],
      fog:['#e1edf04b','#dde7e732'],snow:['#dceafa43','#ffffff34'],dust:['#ac602066','#f8bc6b73'],
      windy:['#699cb330','#c5e5da26']};
    const kind=condition(sky);
    const twilightDust=kind==='dust'&&(sky.time==='dawn'||sky.time==='dusk');
    if(kind==='partly_cloudy'||kind==='cloudy'){
      const noise=P.WeatherOverlay.cloudNoise,overcast=kind==='cloudy';
      const a=c.canvas.bearing*radians,cs=Math.cos(a)*.009,sn=Math.sin(a)*.009;
      const [lon,lat]=entry.origin||[0,0];
      t.fillStyle='#172b50';
      for(let y=0;y<H;y+=4)for(let x=0;x<W;x+=4){
        const u=x-W/2,v=y-H/2;
        const n=noise(lon+u*cs-v*sn,lat+v*cs+u*sn);
        const shadow=Math.max(0,Math.min(1,(n-(overcast ? .36:.51))*5));
        if(shadow){t.globalAlpha=shadow*(overcast ? .26:.21);t.fillRect(x,y,4,4)}
      }
    }
    t.globalAlpha=twilightDust ? .62:1;
    if(weather[kind])wash(...weather[kind]);
    t.globalAlpha=1;
    if(time[sky.time])wash(...time[sky.time]);
    c.drawImage(tint,0,0);
    if(!opts.particles)return {area,tint};
    c.save();
    c.globalAlpha=twilightDust ? .62:1;
    const rng=random(705+Math.round(entry.meters));
    for(let i=0;i<260;i++){
      const x=Math.floor(rng()*W),y=Math.floor(rng()*H);
      if(kind==='rain'||kind==='storm'){
        c.fillStyle=i%4?'#d4ecff43':'#f4ffff70';
        for(let j=0;j<(kind==='rain'?3:5);j++)c.fillRect(x-j*2,y+j*4,2,4);
      }else if(kind==='snow'&&i<185){
        c.fillStyle='#ffffff9c';c.fillRect(x,y,i%2?3:5,i%2?3:5);
        if(i%7===0){c.fillRect(x-3,y,11,3);c.fillRect(x+1,y-4,3,11)}
      }else if(i<40&&['fog','windy','dust'].includes(kind)){
        const wind=kind==='windy'||kind==='dust';
        c.fillStyle=wind?kind==='dust'?'#ffeb9d9c':'#ffffff92':'#ffffff10';
        c.fillRect(x,y,Math.floor((.4+rng())*(wind?65:199)),wind?2:6);
        if(!wind)c.fillRect(x+22,y-6,79,6);
      }
    }
    c.restore();
    return {area,tint};
  }
  const minSize=84,padding=10,minRadius=minSize/2+padding;
  function placeMon(mask,area,base,occ,source,m,seed,cap){
    const water=P.Data.SPECIES_BY_ID[m.id]?.types.includes('Water');
    if(!base||!source)return;
    const rng=random(seed);
    let best,score=-Infinity;
    // Find a large clear square near this discovery, then grow it until
    // the next increase would hit the ink, another sprite or the margin.
    // If the local search fails, scan all remaining gaps before repacking.
    for(let i=0;i<560+80*60;i++){
      if(i===560&&best)break;
      const angle=rng()*Math.PI*2,radius=42+rng()*235;
      const x=i>=560?((i-560)%80)*12:Math.round(i<460?base[0]+Math.cos(angle)*radius:rng()*W);
      const y=i>=560?Math.floor((i-560)/80)*12:Math.round(i<460?base[1]+Math.sin(angle)*radius:rng()*H);
      let max=Math.min(cap/2+padding,x-8,W-8-x,y-82,H-30-y);
      for(const t of occ)max=Math.min(max,Math.max(Math.abs(t.x-x),Math.abs(t.y-y))-t.r);
      if(max<minRadius)continue;
      let lo=0,hi=Math.floor(max);
      while(lo<hi){
        const r=(lo+hi+1)>>1;
        if(mask(x-r,y-r,x+r,y+r))hi=r-1;
        else lo=r;
      }
      if(lo<minRadius)continue;
      const dist=Math.hypot(base[0]-x,base[1]-y);
      let lake=0;
      for(const [dx,dy] of [[0,0],[12,0],[-12,0],[0,-12],[0,12]]){
        const k=4*((y+dy)*W+x+dx);
        if(area[k+2]>area[k]+23&&area[k+2]>area[k+1]+5)lake++;
      }
      const candidate=lo*3.1-dist*.63+(water?lake*41:-lake*18)+rng()*8;
      if(candidate>score){best={x,y,r:lo,size:2*(lo-padding),source};score=candidate}
    }
    if(best)occ.push(best);
  }
  function drawMon(ctx,{x,y,size,source}){
    ctx.save();ctx.shadowColor='#132c3260';ctx.shadowOffsetY=3;ctx.shadowBlur=3;
    ctx.drawImage(source,x-size/2,y-size/2,size,size);ctx.restore();
  }
  function overlays(pic,entry,show,points,imgs,opts){
    const c=pic.getContext('2d');
    c.imageSmoothingEnabled=false;
    const {area,tint}=paper(c,entry,opts);
    const stencil=document.createElement('canvas');stencil.width=W;stencil.height=H;
    const pin=loop(entry)&&!(opts.showLoop&&points.length>2);
    const mc=stencil.getContext('2d');
    route(mc,points,opts,pin,true);route(c,points,opts,pin);
    const pixels=mc.getImageData(0,0,W,H).data,sum=new Int32Array(W*H);
    for(let y=0;y<H;y++){
      let line=0;
      for(let x=0;x<W;x++){
        const k=y*W+x;line+=pixels[k*4+3]?1:0;sum[k]=line+(sum[k-W]||0);
      }
    }
    const mask=(l,t,r,b)=>sum[b*W+r]+sum[t*W+l]-sum[t*W+r]-sum[b*W+l];
    let occ=[];
    const n=imgs.filter(Boolean).length,cap=Math.max(minSize,Math.min(210,Math.round(430/Math.sqrt(n||1))));
    for(const size of new Set([cap,Math.min(112,cap),minSize])){
      const attempt=[];
      entry.sightings.forEach((m,i)=>{
        const base=points[m.index]||points[Math.floor((i+.5)*points.length/entry.sightings.length)];
        placeMon(mask,area,base,attempt,imgs[i],m,(entry.seed||317)+i*137+m.id,size);
      });
      if(attempt.length>occ.length)occ=attempt;
      if(occ.length===n)break;
    }
    pic.spriteSizes=occ.map(m=>m.size);
    // Reuse the route stencil now that the collision mask has been indexed.
    const sprites=mc;
    sprites.clearRect(0,0,W,H);sprites.imageSmoothingEnabled=false;
    for(const m of occ)drawMon(sprites,m);
    if(tint){
      sprites.globalCompositeOperation='source-atop';
      sprites.globalAlpha=.32;
      sprites.drawImage(tint,0,0);
    }
    c.drawImage(stencil,0,0);
    c.fillStyle='#173e43ec';c.beginPath();c.roundRect(18,16,W-36,64,15);c.fill();
    c.fillStyle='#fff9db';c.font='34px PokemonBW, sans-serif';c.fillText(show&&entry.place?entry.place:'Trail & Hike',36,56,485);
    c.textAlign='right';c.font='25px PokemonBW, sans-serif';
    if(pin){
      if(Number.isFinite(entry.elevation))c.fillText('Elevation '+Math.round(entry.elevation)+' m',W-36,55,390);
    }else c.fillText([entry.date,(entry.meters/1000).toFixed(2)+' km',opts.count&&points.length+' checkpoints'].filter(Boolean).join('   ·   '),W-36,55,390);
    if(!pin&&points.length===2&&!points[1][2]){
      c.fillStyle='#173e43ea';c.fillRect(0,H-26,178,26);
      c.font='18px PokemonBW, sans-serif';c.fillStyle='white';
      c.fillText('Estimated route',161,H-8,148);
    }
    c.fillStyle='#173e43ea';c.fillRect(W-326,H-26,326,26);
    c.fillStyle='white';c.font='18px PokemonBW, sans-serif';c.fillText(entry.origin?'© OpenStreetMap contributors · OpenFreeMap':'Route sketch · No location saved',W-10,H-8,310);
    return occ.length;
  }
  function cropped(img){
    const a=document.createElement('canvas'),w=a.width=img.naturalWidth,h=a.height=img.naturalHeight;
    const c=a.getContext('2d');c.drawImage(img,0,0);
    const px=c.getImageData(0,0,w,h).data;
    let l=w,r=0,t=h,b=0;
    for(let i=3;i<px.length;i+=4)if(px[i]>12){
      const x=(i>>2)%w,y=Math.floor(i/(4*w));
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    }
    const side=Math.max(r-l,b-t)+1;
    if(side<=0)return img;
    a.width=a.height=side;
    c.drawImage(img,Math.round((side-l-r-1)/2),Math.round((side-b-t-1)/2));
    return a;
  }
  const cache=new Map();
  async function render(entry,show,settings){
    const opts={...defaults,...settings},camera=view(entry,opts.angle);
    const pic=document.createElement('canvas');pic.width=W;pic.height=H;
    const c=pic.getContext('2d');
    const imgs=entry.sightings.map(async m=>{
      const img=new Image();img.src=P.Data.getFallbackSpriteUrl(m.id,m.shiny,m.form);
      try{await img.decode();return cropped(img)}catch{return null}
    });
    const font=document.fonts.load('24px PokemonBW');
    if(!entry.origin){
      c.fillStyle='#d7eccd';c.fillRect(0,0,W,H);
    }else{
      const key=JSON.stringify([camera.center,camera.zoom,camera.bearing,entry.elevation]);
      let land=cache.get(key);
      if(!land){
        land=await background(entry,camera);
        if(cache.size>=3)cache.delete(cache.keys().next().value);
        cache.set(key,land);
      }
      c.drawImage(land,0,0);
    }
    await font;
    pic.bearing=camera.bearing;
    pic.drawn=overlays(pic,entry,show,camera.pins,await Promise.all(imgs),opts);
    // Print the border into the saved PNG as well as the sliding preview.
    // Fit the whole sheet inside it so attribution and corner labels stay intact.
    const paper=document.createElement('canvas');
    paper.width=W;paper.height=H;
    const frame=paper.getContext('2d');
    frame.fillStyle='#fff';frame.fillRect(0,0,W,H);
    frame.drawImage(pic,12,9,W-24,H-18);
    return Object.assign(paper,{bearing:pic.bearing,drawn:pic.drawn,spriteSizes:pic.spriteSizes});
  }
  async function background(entry,{center,zoom,bearing}){
    if(!window.maplibregl)throw Error('The map library is unavailable.');
    const div=document.createElement('div');
    div.style.cssText='position:fixed;left:-2000px;top:0;width:960px;height:720px;pointer-events:none';
    document.body.append(div);
    let map,timer;
    try{
      P.Grass.start(entry.origin[1],entry.origin[0]);
      const style=P.GbaAssets.createFireRedMapStyle('day',false,entry.elevation||0);
      map=new maplibregl.Map({container:div,interactive:false,preserveDrawingBuffer:true,pixelRatio:1,
        attributionControl:false,style,center,zoom,bearing});
      await new Promise((resolve,reject)=>{
        timer=setTimeout(()=>reject(Error('Map timed out. Check the connection and try again.')),22000);
        map.once('load',()=>{
          try{P.GbaAssets.applyFireRedTexturesToMap(map,false,{stillWater:true})}catch(e){console.warn(e)}
          setTimeout(()=>{if(!map)return;map.once('idle',resolve);map.triggerRepaint()},420);
        });
      });
      if(!map.querySourceFeatures('openmaptiles',{sourceLayer:'water'}).length&&
         !map.queryRenderedFeatures().some(f=>f.source==='openmaptiles'))throw Error('No map tiles available for this area.');
      const land=document.createElement('canvas');land.width=W;land.height=H;
      land.getContext('2d').drawImage(map.getCanvas(),0,0,W,H);
      return land;
    }finally{clearTimeout(timer);map?.remove();map=null;div.remove()}
  }
  P.TrailAtlas={condition,colors,draw:render,sketch:render,locations,view,loop,route};
})(window.PokeEco);
