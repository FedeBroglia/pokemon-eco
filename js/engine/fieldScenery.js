// Field scenery uses existing surveys and map geometry only.
(function(P){
  'use strict';
  const clock=P.clock||window;
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  const colors={mountain:'#7891bc',forest:'#5e938b',volcano:'#987d91'};

  function panorama(env,peak=false){
    const manual=env.sourceMode==='Manual Override';
    if(manual && env.rawOsmTags?.[0]?.startsWith('(Manual override — search'))return null;
    if(!manual && (!env.osmSource || /offline|failed|unreachable/i.test(env.osmSource)))return null;
    const {biome}=env;
    if(biome==='saltwater'||biome==='beach')return 'clear';
    if(manual?biome==='volcanic':peak||env.rawOsmTags?.some(tag=>/^natural=volcano\b/.test(tag)))return 'volcano';
    if(['mountain','glacier'].includes(biome)||(!manual && (env.elevationM>=1400 ||
        env.rawOsmTags?.some(tag=>/^natural=(ridge|peak|hill)\b/.test(tag)))))return 'mountain';
    if(biome==='forest')return 'forest';
    if(['city','industrial'].includes(biome)||(!manual && (env.localBuildingCount>=25||env.biomeScores?.city>=14)))return 'clear';
    if(!manual && env.biomeScores?.forest>=6)return 'forest';
    return 'clear';
  }

  function holdScene(){
    let shown,pending,since,last;
    return (key,now,locked=false,manual=false)=>{
      if(locked||!key){pending=null;return shown}
      if(!shown||manual){shown=key;pending=null}
      if(last!=null && now-last>3000)pending=null;
      last=now;
      if(key===shown)pending=null;
      else if(key!==pending){pending=key;since=now}
      else if(now-since>=30000){shown=key;pending=null}
      return shown;
    };
  }

  function horizon(map){
    const root=document.getElementById('sky-horizon');
    const strips={},hold=holdScene();
    let current='clear',previous='clear',start=0,frame=0,pausedAt=null;
    const layers=[0,1].map(()=>{
      const canvas=document.createElement('canvas');
      root.appendChild(canvas);
      return canvas;
    });
    for(const key of Object.keys(colors)){
      const img=new Image();
      img.onload=()=>{
        const c=document.createElement('canvas');
        c.width=img.width;c.height=img.height;
        const ctx=c.getContext('2d');
        ctx.drawImage(img,0,0);ctx.globalCompositeOperation='source-in';
        const grad=ctx.createLinearGradient(0,0,0,c.height);
        grad.addColorStop(0,colors[key]);grad.addColorStop(1,'#abc9dd');
        ctx.fillStyle=grad;ctx.fillRect(0,0,c.width,c.height);
        strips[key]=c;
      };
      img.src='assets/field/horizon-'+key+'.png';
    }
    function drawStrip(c,key,opacity,w,h){
      const strip=strips[key];
      c.hidden=!strip||!opacity;
      if(c.hidden)return;
      c.style.opacity=opacity;
      const th=Math.round(h*.12),tw=th*4,width=Math.min(w,1920);
      const offset=Math.round((((map.getBearing()%360)+360)%360)/360*tw*8);
      const id=[key,width,th,offset].join('/');
      if(c.dataset.key===id)return;
      c.dataset.key=id;
      c.width=width;c.height=th;
      const g=c.getContext('2d');g.imageSmoothingEnabled=false;
      for(let x=-(offset%tw),i=Math.floor(offset/tw);x<width;x+=tw,i++){
        const height=th;
        g.save();
        g.translate(x+(i%2?tw:0),c.height-height);
        if(i%2)g.scale(-1,1);
        g.drawImage(strip,0,0,tw,height);g.restore();
      }
    }
    function paint(){
      frame=0;
      const h=map.getContainer().clientHeight,w=map.getContainer().clientWidth;
      const pad=map.getPadding(),pitch=map.getPitch()*Math.PI/180;
      // MapLibre clips the ground at 85% of the perspective horizon distance.
      const y=Math.round((h+pad.top-pad.bottom)/2-1.275*h/Math.tan(pitch));
      const t=smooth(((pausedAt??clock.performance.now())-start)/2500);
      if(t>=1)previous='clear';
      root.hidden=!h||!w||y<=0||(current==='clear'&&previous==='clear');
      if(root.hidden)return;
      root.style.height=(y+2)+'px';
      drawStrip(layers[0],previous,1-t,w,h);
      drawStrip(layers[1],current,t,w,h);
      if(t<1 && pausedAt==null)update();
    }
    function update(){if(!frame)frame=clock.requestAnimationFrame(paint)}
    function tick(env,now,locked,reduce){
      const manual=env.sourceMode==='Manual Override';
      const key=hold(panorama(env,P.GbaAssets.nearbyVolcano(map)),now,locked,manual);
      if(locked && pausedAt==null)pausedAt=now;
      if(!locked && pausedAt!=null){start+=now-pausedAt;pausedAt=null;update()}
      if(root.dataset.light!==env.time)root.dataset.light=env.time;
      if(key && key!==current && (strips[key]||key==='clear')){
        previous=current;current=key;start=now-(reduce?2500:0);update();
      }
    }
    map.on('move',update);map.on('resize',update);
    map.once('remove',()=>{clock.cancelAnimationFrame(frame);layers.forEach(c=>c.remove())});
    update();
    return tick;
  }

  const schedule=[[18,.25],[20,.70],[21,.70],[24,.40],[27,.12],[29,.24],[30,0]];
  function occupancy(hour){
    for(let i=1;i<schedule.length;i++){
      const [a,x]=schedule[i-1],[b,y]=schedule[i];
      if(hour<=b)return x+(y-x)*smooth((hour-a)/(b-a));
    }
    return 0;
  }
  function lightLevel(env,date){
    if(env.time==='day')return 0;
    if(env.sourceMode==='Manual Override')return {night:.70,dusk:.25,dawn:.12}[env.time]||0;
    const mins=P.WorldApi.getLocalTimeInfo(date,env.utcOffsetSec,env.lon).mins;
    function clockTime(iso,fallback){
      const m=iso?.match(/T(\d\d):(\d\d)/);
      return m?+m[1]*60+ +m[2]:fallback;
    }
    const rise=clockTime(env.sunrise,390),set=clockTime(env.sunset,1140);
    if(mins>=rise && mins<set)return .25*smooth((mins-set+45)/45);
    // Keep midnight fixed while the two halves of the night follow the sun.
    return occupancy(mins>=set?18+6*(mins-set)/(1440-set):24+6*mins/Math.max(1,rise));
  }
  // Find the closest edge, including interior courtyards. Use one opacity
  // for the whole building so a long roof never splits across the fade.
  function footprintDistance(xy,holes,x,y){
    let d2=Infinity,inside=false,start=0;
    for(const end of [...holes,xy.length/2]){
      for(let i=start,j=end-1;i<end;j=i++){
        const ax=xy[2*j]-x,ay=xy[2*j+1]-y,bx=xy[2*i]-x,by=xy[2*i+1]-y;
        const dx=bx-ax,dy=by-ay;
        if((ay>0)!==(by>0) && ax-ay*dx/dy>0)inside=!inside;
        const t=smoothLinear(-(ax*dx+ay*dy)/(dx*dx+dy*dy||1));
        d2=Math.min(d2,(ax+dx*t)**2+(ay+dy*t)**2);
      }
      start=end;
    }
    return inside?0:Math.sqrt(d2);
  }
  // Buildings fade over a wider band than flowers. Every wall, window and
  // roof of the same footprint receives one opacity.
  const buildingOpacity=metres=>smooth((metres-100)/65);
  const views=new WeakMap();
  function focus(map,point){
    if(point)views.set(map,point);
    else views.delete(map);
    map.triggerRepaint();
  }
  function clearance(group,x,y,camera){
    const {xy,holes,cx,cy,radius}=group;
    const distance=(u,v)=>Math.abs(cx-u)>165+radius || Math.abs(cy-v)>165+radius
      ? Infinity : footprintDistance(xy,holes,u,v);
    let d=distance(x,y);
    if(!camera || d<=100)return d;
    const {ax,ay,bx,by}=camera,dx=bx-ax,dy=by-ay;
    const length2=dx*dx+dy*dy || 1;
    const t=smoothLinear(((cx-ax)*dx+(cy-ay)*dy)/length2);
    if(Math.abs(cx-ax-dx*t)>165+radius || Math.abs(cy-ay-dy*t)>165+radius)return d;
    // Endpoints against the footprint, corners against the camera segment,
    // plus intersections with long walls that straddle the whole segment.
    d=Math.min(d,distance(ax,ay),distance(bx,by));
    if(d<=100)return d;
    let start=0;
    for(const end of [...holes,xy.length/2]){
      for(let i=start,j=end-1;i<end;j=i++){
        const u=xy[i*2]-ax,v=xy[i*2+1]-ay;
        const p=(u*dx+v*dy)/length2,cross=u*dy-v*dx;
        if(p>0 && p<1)d=Math.min(d,Math.abs(cross)/Math.sqrt(length2));
        if(d<=100)return d;
        const du=xy[j*2]-xy[i*2],dv=xy[j*2+1]-xy[i*2+1];
        const fraction=cross/(dv*dx-du*dy);
        if(fraction>0 && fraction<1){
          const along=p+fraction*(du*dx+dv*dy)/length2;
          if(along>=0 && along<=1)return 0;
        }
      }
      start=end;
    }
    return d;
  }
  function* assembleFacades(features,origin,project,triangulate,groups=[]){
    const packed=[],ids=new Set(),scale=origin.meterInMercatorCoordinateUnits();
    // Vector tiles can batch a whole neighbourhood into one MultiPolygon.
    // Prioritise nearby footprints before the mobile geometry limit is applied.
    const candidates=[];
    for(const f of features){
      yield;
      const p=f.properties,base=Math.max(0,+p.render_min_height||0);
      const roof=Math.min(26,.55*Number(p.render_height??p.height??8));
      if(!Number.isFinite(roof)||roof<=base)continue;
      const geom=f.geometry;
      if(!['Polygon','MultiPolygon'].includes(geom.type))continue;
      for(const rings of geom.type==='Polygon'?[geom.coordinates]:geom.coordinates){
        if(!rings[0]?.length || rings[0].length>512)continue;
        const first=project(rings[0][0]);
        const d2=(first.x-origin.x)**2+(first.y-origin.y)**2;
        candidates.push({rings,first,roof,base,d2});
        if(candidates.length%128===0)yield;
      }
    }
    candidates.sort((a,b)=>a.d2-b.d2);
    for(const {rings,first,roof,base} of candidates){
      yield;
      const marker=[first.x,first.y,roof,base,rings[0].length].join('/');
      if(ids.has(marker))continue;
      ids.add(marker);
      const xy=[],holes=[];
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
      for(const ring of rings){
        if(ring.length<4)continue;
        if(xy.length)holes.push(xy.length/2);
        for(let i=0;i<ring.length-1;i++){
          const pt=project(ring[i]),x=(pt.x-origin.x)/scale,y=(pt.y-origin.y)/scale;
          xy.push(x,y);
          left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
      }
      if(xy.length<6 || xy.length>1600)continue;
      const distance=footprintDistance(xy,holes,0,0);
      const high=roof*(1+.07*smoothLinear((distance-65)/115)+.13*smoothLinear((distance-180)/200));
      const seed=Math.abs((Math.round(first.x*1e7)*37+Math.round(first.y*1e7)*113)%8191);
      const from=packed.length/7;
      const start=Math.max(5,base+.55);
      // Attribute layout is x,y,z / window column, row, row limit, seed.
      const limit=Math.floor((high-start-2.25)/3.35)+1;
      const add=(i,z,u,s)=>packed.push(xy[2*i],xy[2*i+1],z,u,(z-start)/3.35,limit,s);
      for(const i of triangulate(xy,holes))add(i,high,-1,-1);
      let begin=0;
      for(const end of [...holes,xy.length/2]){
        for(let i=begin;i<end;i++){
          const j=i+1===end?begin:i+1;
          const cols=Math.floor(Math.hypot(xy[i*2]-xy[j*2],xy[i*2+1]-xy[j*2+1])/3.65);
          const s=distance<275&&cols&&limit>0?seed+i*11:-1;
          add(i,base,0,s);add(j,base,cols,s);add(j,high,cols,s);
          add(i,base,0,s);add(j,high,cols,s);add(i,high,0,s);
        }
        begin=end;
      }
      groups.push({xy,holes,from,to:packed.length/7,cx:(left+right)/2,cy:(top+bottom)/2,
        radius:Math.max(right-left,bottom-top)/2});
      if(packed.length>=7*60000)break;
    }
    return new Float32Array(packed);
  }
  function facades(...args){
    const work=assembleFacades(...args);
    let step;
    do{step=work.next()}while(!step.done);
    return step.value;
  }
  const smoothLinear=x=>Math.max(0,Math.min(1,x));
  const vertex=`#version 300 es
    layout(location=0) in vec3 pos;
    layout(location=1) in vec4 windowData;
    uniform mat4 view;
    layout(location=2) in float opacity;
    out vec4 pane;
    out vec3 world;
    flat out float visibility;
    void main(){gl_Position=view*vec4(pos,1.);pane=windowData;world=pos;visibility=opacity;}`;
  const fragment=`#version 300 es
    precision highp float;
    in vec4 pane;
    in vec3 world;
    flat in float visibility;
    uniform float amount,seconds;
    uniform bool depthOnly;
    out vec4 color;
    float noise1(float n){
      vec3 p=fract(vec3(n)*vec3(.1031,.1030,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    void main(){
      if(visibility<=0.)discard;
      if(depthOnly){color=vec4(0.);return;}
      // Walls and windows share a single fragment, so even grazing angles
      // never require two coplanar translucent surfaces to win a depth test.
      vec3 n=normalize(cross(dFdx(world),dFdy(world)));
      float shade=abs(n.z)>.5?1.02:.78+.16*dot(n.xy,vec2(.8,.6))+.05*clamp(world.z/15.,0.,1.);
      color=vec4(vec3(.85,.412,.345)*shade,1.)*(.48*visibility);
      vec2 uv=fract(pane.xy);
      if(amount<=0.||pane.w<0.||pane.y<0.||pane.y>=pane.z)return;
      vec2 aa=max(.001*vec2(1.),fwidth(pane.xy)*.55);
      vec2 edge=1.-smoothstep(vec2(.24,.245)-aa,vec2(.24,.245)+aa,abs(uv-vec2(.5,.245)));
      float coverage=edge.x*edge.y*(1.-smoothstep(.55,1.05,max(aa.x,aa.y)));
      if(coverage<=0.)return;
      float key=pane.w+floor(pane.x)*71.+floor(pane.y)*331.;
      float on=smoothstep(-.0225,.0225,amount-noise1(key));
      if(on<=0.)return;
      float t=seconds/(11.5+17.6*noise1(key+1.))+noise1(key+2.);
      float r=key+floor(t)*157.;
      float x=(fract(t)-.36*noise1(r+3.))/(.26+.36*noise1(r+4.));
      float dip=smoothstep(0.,.4,min(x,1.-x));
      float alpha=on*(1.-.75*dip)*(.64+.24*noise1(key+5.))*(uv.y<.10?.73:1.);
      float tint=noise1(key+6.);
      vec3 light=tint<.12?vec3(.74,.88,1.):tint<.45?vec3(1.,.73,.39):vec3(1.,.92,.64);
      color=(color*(1.-alpha*coverage)+vec4(light,1.)*(alpha*coverage*visibility));
    }`;

  function lightProgram(gl){
    const program=gl.createProgram();
    for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    return program;
  }

  function cityLayer(map){
    const id='eco-night-windows',Merc=window.maplibregl.MercatorCoordinate;
    let program,vao,buf,uniform,origin,count=0,dirty=true,failed=false;
    let fallbackOrigin=null;
    let fadeBuf,groups=[],fades,player,enabled=false;
    let lastAnchor,viewKey,restoring=0;
    let job=null;
    let previousView,nextCheck=0,nextFrame=0,lastFilter,amount=0,seconds=0;
    const matrix=new Float32Array(16);
    const layer={id,type:'custom',renderingMode:'3d',
      onAdd(m,gl){
        if(!gl.createVertexArray){failed=true;return}
        try{program=lightProgram(gl)}catch(e){console.warn('Building effects unavailable',e);failed=true;return}
        vao=gl.createVertexArray();buf=gl.createBuffer();
        gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
        gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);
        gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);
        fadeBuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,fadeBuf);
        gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,1,gl.UNSIGNED_BYTE,true,0,0);
        gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);
        uniform={};
        for(const name of ['view','depthOnly','amount','seconds'])uniform[name]=gl.getUniformLocation(program,name);
        dirty=true;count=0;layer.vertices=null;enabled=false;
      },
      onRemove(m,gl){
        if(vao)gl.deleteVertexArray(vao);
        if(buf)gl.deleteBuffer(buf);
        if(fadeBuf)gl.deleteBuffer(fadeBuf);
        if(program)gl.deleteProgram(program);
        program=buf=vao=null;count=0;
      },
      render(gl,projection){
        if(!program||!enabled||!origin)return;
        updateFade(lastAnchor);
        if(layer.vertices){
          gl.bindBuffer(gl.ARRAY_BUFFER,buf);
          gl.bufferData(gl.ARRAY_BUFFER,layer.vertices,gl.DYNAMIC_DRAW);
          count=layer.vertices.length/7;layer.vertices=null;
        }
        if(!count)return;
        if(layer.uploadFade){
          gl.bindBuffer(gl.ARRAY_BUFFER,fadeBuf);
          gl.bufferData(gl.ARRAY_BUFFER,fades,gl.DYNAMIC_DRAW);
          layer.uploadFade=false;
        }
        // Translate in double precision before uploading to avoid GPS jitter.
        const scale=origin.meterInMercatorCoordinateUnits();
        for(let i=0;i<12;i++)matrix[i]=projection[i]*scale;
        for(let i=0;i<4;i++)matrix[12+i]=projection[i]*origin.x+projection[i+4]*origin.y+projection[i+12];
        gl.useProgram(program);gl.bindVertexArray(vao);
        gl.uniformMatrix4fv(uniform.view,false,matrix);
        gl.uniform1f(uniform.amount,amount);gl.uniform1f(uniform.seconds,seconds);
        gl.depthMask(true);gl.depthFunc(gl.LEQUAL);
        gl.uniform1i(uniform.depthOnly,1);gl.colorMask(false,false,false,false);
        gl.drawArrays(gl.TRIANGLES,0,count);
        gl.colorMask(true,true,true,true);gl.uniform1i(uniform.depthOnly,0);
        gl.depthMask(false);gl.depthFunc(gl.EQUAL);
        gl.drawArrays(gl.TRIANGLES,0,count);
        gl.depthFunc(gl.LEQUAL);gl.depthMask(true);
        gl.bindVertexArray(null);
      }
    };
    map.on('sourcedata',e=>{if(e.sourceId==='openmaptiles' && e.tile?.state==='loaded')dirty=true});
    map.on('style.load',()=>{job=null;fallbackOrigin=null;dirty=true;previousView=null;count=0});
    map.on('webglcontextrestored',()=>{dirty=true;nextCheck=0});
    function useMesh(on){
      if(on===enabled)return;
      enabled=on;
      if(map.getLayer('fr-building'))map.setPaintProperty('fr-building','fill-extrusion-opacity',on?0:.48);
    }
    // Yield expensive tile decoding and triangulation between frames. Keep the
    // previous mesh visible until the next complete set is ready to swap in.
    function prepare(rows,pivot,view){
      const basis=Merc.fromLngLat(pivot?[pivot.lon,pivot.lat]:view.center);
      const ranges=[];
      const work=job=assembleFacades(rows,basis,v=>Merc.fromLngLat(v),window.earcut,ranges);
      function tick(){
        if(job!==work || !program)return;
        const deadline=window.performance.now()+4;
        let step;
        do {step=work.next()}while(!step.done && window.performance.now()<deadline);
        if(!step.done){clock.requestAnimationFrame(tick);return}
        job=null;
        origin=basis;groups=ranges;player=null;
        layer.vertices=step.value;
        fades=new Uint8Array(layer.vertices.length/7).fill(255);
        layer.uploadFade=true;
        previousView=view;
        useMesh(true);
        updateFade(lastAnchor||pivot);
        map.triggerRepaint();
      }
      clock.requestAnimationFrame(tick);
    }
    function updateFade(anchor){
      if(!origin || !groups.length || !anchor)return;
      const target=views.get(map),center=target&&map.getCenter();
      const key=target&&[...target,center.lng,center.lat,map.getBearing(),map.getPitch(),map.getZoom(),map.getContainer().clientHeight].join('/');
      const now=clock.performance.now();
      if(!target && viewKey)restoring=now+450;
      if(!restoring && key===viewKey && player?.lat===anchor.lat && player?.lon===anchor.lon)return;
      viewKey=key;
      player={lat:anchor.lat,lon:anchor.lon};
      const here=Merc.fromLngLat([anchor.lon,anchor.lat]),scale=origin.meterInMercatorCoordinateUnits();
      const x=(here.x-origin.x)/scale,y=(here.y-origin.y)/scale;
      let camera=null;
      if(target){
        const a=Merc.fromLngLat(center),b=Merc.fromLngLat(target),angle=map.getBearing()*Math.PI/180;
        const behind=1.5*map.getContainer().clientHeight*Math.sin(map.getPitch()*Math.PI/180)/(512*2**map.getZoom()*scale);
        camera={ax:(a.x-origin.x)/scale-behind*Math.sin(angle),ay:(a.y-origin.y)/scale+behind*Math.cos(angle),
          bx:(b.x-origin.x)/scale,by:(b.y-origin.y)/scale};
        restoring=0;
      }
      for(const group of groups){
        const {from,to}=group;
        let opacity=Math.round(255*buildingOpacity(clearance(group,x,y,camera)));
        if(restoring){
          group.startFade??=fades[from];
          opacity=Math.round(group.startFade+(opacity-group.startFade)*smooth(1-(restoring-now)/450));
        }else group.startFade=null;
        if(fades[from]!==opacity){fades.fill(opacity,from,to);layer.uploadFade=true}
      }
      if(now>=restoring)restoring=0;
      if(layer.uploadFade||restoring)map.triggerRepaint();
    }
    return (env,now,reduce,heightOrigin,terrain,walker)=>{
      if(!map.getLayer('fr-building')){job=null;dirty=true;return}
      lastAnchor=walker||heightOrigin;
      if(terrain||failed||!window.earcut){
        job=null;useMesh(false);dirty=true;
        // The native extrusion layer is hidden by the encounter mask.
        // The independent footprint layer remains visible throughout.
        if(walker && (!fallbackOrigin ||
          P.WorldApi.haversineMeters(walker.lat,walker.lon,fallbackOrigin.lat,fallbackOrigin.lon)>3)){
          fallbackOrigin={lat:walker.lat,lon:walker.lon};
          map.setFilter('fr-building',['>',['distance',{type:'Point',coordinates:[walker.lon,walker.lat]}],100]);
        }
        return;
      }
      if(fallbackOrigin){map.setFilter('fr-building',null);fallbackOrigin=null}
      const level=lightLevel(env,new Date()),changed=level!==amount;
      amount=level;
      if(!map.getLayer(id))map.addLayer(layer);
      if(!program)return;
      // The native layer would otherwise flash through the clearance while
      // the first mesh is being assembled on a busy tile.
      useMesh(true);
      const filter=JSON.stringify(map.getFilter('fr-building'));
      if(lastFilter!==filter){
        job=null;lastFilter=filter;dirty=true;nextCheck=0;
      }
      if(!job && now>=nextCheck){
        const center=map.getCenter(),bearing=map.getBearing(),pitch=map.getPitch(),zoom=map.getZoom();
        const last=previousView;
        if(!last || last.center.distanceTo(center)>20 || last.heightOrigin!==heightOrigin || (walker && last.player && last.player.distanceTo(new window.maplibregl.LngLat(walker.lon,walker.lat))>25) ||
          Math.abs(bearing-last.bearing)>14 || Math.abs(pitch-last.pitch)>9 || Math.abs(zoom-last.zoom)>.4)dirty=true;
        nextCheck=now+280;
        if(dirty && (map.isSourceLoaded('openmaptiles') || !previousView)){
          const h=map.getContainer().clientHeight,w=map.getContainer().clientWidth;
          const top=Math.max(0,h*(.5-1.275/Math.tan(pitch*Math.PI/180))+(map.getPadding().top-map.getPadding().bottom)/2);
          const rows=map.queryRenderedFeatures([[-100,Math.max(0,top-30)],[w+100,h+160]],{layers:['fr-building-shadow']});
          const pivot=walker||heightOrigin;
          dirty=false;nextCheck=now+650;
          prepare(rows,pivot,{center,bearing,pitch,zoom,heightOrigin,
            player:pivot&&new window.maplibregl.LngLat(pivot.lon,pivot.lat)});
        }
      }
      updateFade(walker||heightOrigin);
      if(changed || (amount && count && !reduce && now>=nextFrame)){
        seconds=reduce?0:now/1000;nextFrame=now+180;map.triggerRepaint();
      }
    };
  }
  function attach(map){
    const sky=horizon(map),windows=cityLayer(map);
    let next=0;
    return (env,locked,reduce,heightOrigin,terrain,walker)=>{
      const now=clock.performance.now();
      if(now<next)return;
      next=now+120;
      sky(env,now,locked,reduce);
      windows(env,now,reduce,heightOrigin,terrain,walker);
    };
  }
  P.FieldScenery={focus,buildingOpacity,clearance,attach,holdScene,panorama,occupancy,lightLevel,facades,footprintDistance};
})(window.PokeEco);
