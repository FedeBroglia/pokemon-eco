// Field scenery uses existing surveys and map geometry only.
(function(P){
  'use strict';
  const clock=P.clock||window;
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  const heights=[.94,1.13,.88,1.03,1.16,.96,1.08,.83];
  const colors={city:'#7895b2',mountain:'#7891bc',forest:'#5e938b',volcano:'#987d91'};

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
    if(['city','industrial'].includes(biome)||(!manual && (env.localBuildingCount>=25||env.biomeScores?.city>=14)))return 'city';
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
      c.width=width;c.height=Math.ceil(th*1.16);
      const g=c.getContext('2d');g.imageSmoothingEnabled=false;
      for(let x=-(offset%tw),i=Math.floor(offset/tw);x<width;x+=tw,i++){
        const height=key==='city'?Math.round(th*heights[i%8]):th;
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
  // A single nearby mesh serves as its own occlusion mask. Roof triangles
  // write depth only, so windows cannot shine through roofs or nearer walls.
  function facades(features,origin,project,triangulate){
    const packed=[],ids=new Set(),scale=origin.meterInMercatorCoordinateUnits();
    for(const f of features){
      const p=f.properties,base=Math.max(0,+p.render_min_height||0);
      const roof=Math.min(26,.55*Number(p.render_height??p.height??8));
      if(!Number.isFinite(roof)||roof<=base)continue;
      const geom=f.geometry;
      if(!['Polygon','MultiPolygon'].includes(geom.type))continue;
      for(const rings of geom.type==='Polygon'?[geom.coordinates]:geom.coordinates){
        if(!rings[0]?.length || rings[0].length>512)continue;
        const first=project(rings[0][0]),marker=[first.x,first.y,roof,base,rings[0].length].join('/');
        if(ids.has(marker))continue;
        ids.add(marker);
        const xy=[],holes=[];
        let distance=Infinity;
        for(const ring of rings){
          if(ring.length<4)continue;
          if(xy.length)holes.push(xy.length/2);
          for(let i=0;i<ring.length-1;i++){
            const pt=project(ring[i]),x=(pt.x-origin.x)/scale,y=(pt.y-origin.y)/scale;
            distance=Math.min(distance,Math.hypot(x,y));
            xy.push(x,y);
          }
        }
        if(distance>275 || xy.length<6 || xy.length>1600)continue;
        const high=roof*(1+.07*smoothLinear((distance-65)/115)+.13*smoothLinear((distance-180)/200));
        const seed=Math.abs((Math.round(first.x*1e7)*37+Math.round(first.y*1e7)*113)%8191);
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
            const s=cols&&limit>0?seed+i*11:-1;
            add(i,base,0,s);add(j,base,cols,s);add(j,high,cols,s);
            add(i,base,0,s);add(j,high,cols,s);add(i,high,0,s);
          }
          begin=end;
        }
        if(packed.length>=7*30000)return new Float32Array(packed);
      }
    }
    return new Float32Array(packed);
  }
  const smoothLinear=x=>Math.max(0,Math.min(1,x));
  const vertex=`#version 300 es
    layout(location=0) in vec3 pos;
    layout(location=1) in vec4 windowData;
    uniform mat4 view;
    out vec4 pane;
    void main(){gl_Position=view*vec4(pos,1.);pane=windowData;}`;
  const fragment=`#version 300 es
    precision highp float;
    in vec4 pane;
    uniform float amount,seconds;
    uniform bool depthOnly;
    out vec4 color;
    float noise1(float n){
      vec3 p=fract(vec3(n)*vec3(.1031,.1030,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    void main(){
      if(depthOnly){color=vec4(0.);return;}
      vec2 uv=fract(pane.xy);
      if(pane.w<0.||pane.y<0.||pane.y>=pane.z||abs(uv.x-.5)>.24||uv.y>.49)discard;
      float key=pane.w+floor(pane.x)*71.+floor(pane.y)*331.;
      float on=smoothstep(-.0225,.0225,amount-noise1(key));
      if(on<=0.)discard;
      float t=seconds/(11.5+17.6*noise1(key+1.))+noise1(key+2.);
      float r=key+floor(t)*157.;
      float x=(fract(t)-.36*noise1(r+3.))/(.26+.36*noise1(r+4.));
      float dip=smoothstep(0.,.4,min(x,1.-x));
      float alpha=on*(1.-.75*dip)*(.64+.24*noise1(key+5.))*(uv.y<.10?.73:1.);
      float tint=noise1(key+6.);
      vec3 light=tint<.12?vec3(.74,.88,1.):tint<.45?vec3(1.,.73,.39):vec3(1.,.92,.64);
      color=vec4(light*alpha,alpha);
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
    let previousView,nextCheck=0,nextFrame=0,lastFilter,amount=0,seconds=0;
    const matrix=new Float32Array(16);
    const layer={id,type:'custom',renderingMode:'3d',
      onAdd(m,gl){
        if(!gl.createVertexArray){failed=true;return}
        try{program=lightProgram(gl)}catch(e){console.warn('Window lighting unavailable',e);failed=true;return}
        vao=gl.createVertexArray();buf=gl.createBuffer();
        gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
        gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);
        gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);
        gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);
        uniform={};
        for(const name of ['view','depthOnly','amount','seconds'])uniform[name]=gl.getUniformLocation(program,name);
        dirty=true;count=0;
      },
      onRemove(m,gl){
        if(vao)gl.deleteVertexArray(vao);
        if(buf)gl.deleteBuffer(buf);
        if(program)gl.deleteProgram(program);
        program=buf=vao=null;count=0;
      },
      render(gl,projection){
        if(!program||!amount||!origin)return;
        if(layer.vertices){
          gl.bindBuffer(gl.ARRAY_BUFFER,buf);
          gl.bufferData(gl.ARRAY_BUFFER,layer.vertices,gl.DYNAMIC_DRAW);
          count=layer.vertices.length/7;layer.vertices=null;
        }
        if(!count)return;
        // Translate in double precision before uploading to avoid GPS jitter.
        const scale=origin.meterInMercatorCoordinateUnits();
        for(let i=0;i<12;i++)matrix[i]=projection[i]*scale;
        for(let i=0;i<4;i++)matrix[12+i]=projection[i]*origin.x+projection[i+4]*origin.y+projection[i+12];
        gl.useProgram(program);gl.bindVertexArray(vao);
        gl.uniformMatrix4fv(uniform.view,false,matrix);
        gl.uniform1f(uniform.amount,amount);gl.uniform1f(uniform.seconds,seconds);
        gl.uniform1i(uniform.depthOnly,1);gl.colorMask(false,false,false,false);
        gl.drawArrays(gl.TRIANGLES,0,count);
        gl.colorMask(true,true,true,true);gl.uniform1i(uniform.depthOnly,0);
        gl.drawArrays(gl.TRIANGLES,0,count);
        gl.bindVertexArray(null);
      }
    };
    map.on('sourcedata',e=>{if(e.sourceId==='openmaptiles' && e.tile?.state==='loaded')dirty=true});
    map.on('style.load',()=>{dirty=true;previousView=null;count=0});
    map.on('webglcontextrestored',()=>{dirty=true;nextCheck=0});
    return (env,now,reduce,heightOrigin,terrain)=>{
      if(failed||!window.earcut)return;
      const active=map.getLayer('fr-building')&&!terrain&&env.time!=='day';
      const level=active?lightLevel(env,new Date()):0;
      if(!level){
        if(amount){amount=0;map.triggerRepaint()}
        return;
      }
      const changed=level!==amount;
      amount=level;
      if(!map.getLayer(id))map.addLayer(layer);
      if(!program)return;
      const filter=JSON.stringify(map.getFilter('fr-building'));
      if(lastFilter!==filter){
        count=0;layer.vertices=null;lastFilter=filter;dirty=true;nextCheck=0;
      }
      if(now>=nextCheck){
        const center=map.getCenter(),bearing=map.getBearing(),pitch=map.getPitch(),zoom=map.getZoom();
        const last=previousView;
        if(!last || last.center.distanceTo(center)>26 || last.heightOrigin!==heightOrigin ||
           Math.abs(bearing-last.bearing)>22 || Math.abs(pitch-last.pitch)>12 || Math.abs(zoom-last.zoom)>.65)dirty=true;
        nextCheck=now+450;
        if(dirty && map.isSourceLoaded('openmaptiles')){
          const h=map.getContainer().clientHeight,w=map.getContainer().clientWidth;
          // Exclude the far horizon where windows are subpixel.
          const top=Math.max(0,h*(.5-1.275/Math.tan(pitch*Math.PI/180))+(map.getPadding().top-map.getPadding().bottom)/2);
          const rows=map.queryRenderedFeatures([[0,top],[w,h]],{layers:['fr-building']});
          origin=Merc.fromLngLat(heightOrigin?[heightOrigin.lon,heightOrigin.lat]:center);
          layer.vertices=facades(rows,origin,v=>Merc.fromLngLat(v),window.earcut);
          previousView={center,bearing,pitch,zoom,heightOrigin};
          dirty=false;nextCheck=now+1400;
          map.triggerRepaint();
        }
      }
      if(changed || (count && !reduce && now>=nextFrame)){
        seconds=reduce?0:now/1000;nextFrame=now+180;map.triggerRepaint();
      }
    };
  }
  function attach(map){
    const sky=horizon(map),windows=cityLayer(map);
    let next=0;
    return (env,locked,reduce,heightOrigin,terrain)=>{
      const now=clock.performance.now();
      if(now<next)return;
      next=now+120;
      sky(env,now,locked,reduce);
      windows(env,now,reduce,heightOrigin,terrain);
    };
  }
  P.FieldScenery={attach,holdScene,panorama,occupancy,lightLevel,facades};
})(window.PokeEco);
