// Local Ruby/Sapphire effect sheets and palettes selected in the motion preview.
// Battle resolution owns the clock. Wait for visible effects before showing the next action.
(function(P){
'use strict';
const {requestAnimationFrame,cancelAnimationFrame,performance,setTimeout}=P.clock||window;
const still=()=>P.shortMotion||matchMedia('(prefers-reduced-motion:reduce)').matches;
const byId=id=>document.getElementById(id);
const sprite=player=>byId(player?'enc-partner-back':'enc-wild-sprite');
const types=[["Normal","135","084"],
["Fire","brn","034"],
["Water","262","042"],
["Grass","109","117"],
["Electric","036","011"],
["Ice","141_0","185"],
["Fighting","055","079"],
["Poison","151","psn"],
["Ground","158","114"],
["Flying","009","154"],
["Psychic","196","137"],
["Bug","095","189"],
["Rock","114","257"],
["Ghost","176","193"],
["Dragon","204","232"],
["Dark","104","171"],
["Steel","154","208"],
["Fairy","241","210"]];

const travels=(name,category)=>['Normal','Electric','Fighting','Dark'].includes(name)?category===1:category===0;

const sheets=new Map();
function load(id){
  if(!sheets.has(id)){
    const img=new Image();
    img.src='assets/battle-effects/'+id+'.png';
    img.onerror=()=>sheets.delete(id);
    sheets.set(id,img);
  }
  return sheets.get(id);
}
let warmed=false;
function warm(){
  if(warmed)return;
  warmed=true;
  for(const id of [...types.flatMap(t=>t.slice(1)),'300-stat','070','106','028','123','251','par','frz','slp','122','029','confusion','heal','shield'])load(id);
}
let ctx;
const mix=(a,b,u)=>a+(b-a)*u;
const clamp=v=>Math.max(0,Math.min(1,v));
const segment=(u,from,to)=>clamp((u-from)/(to-from));
const arc=u=>Math.sin(Math.PI*clamp(u));

function draw(id,x,y,size,frame=0,angle=0,alpha=1,tint=''){
  if(alpha<=.01||size<1)return;
  const img=load(id);
  if(!img.naturalWidth)return;
  const width=id==='208'?32:img.width,height=Math.min(width,img.height);
  const horizontal=img.width>width,count=horizontal?img.width/width:img.height/height;
  ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.rotate(angle);ctx.globalAlpha=clamp(alpha);
  if(tint)ctx.filter=tint;
  const span=Math.round(size);
  const offset=Math.floor(frame%count)*(horizontal?width:height);
  ctx.drawImage(img,horizontal?offset:0,horizontal?0:offset,width,height,-Math.round(span/2),-Math.round(span*height/width/2),span,Math.round(span*height/width));
  ctx.restore();
}
function scatter(id,x,y,t,n,r,size,tint='',spin=0){
  for(let j=0;j<n;j++){
    const a=2*Math.PI*j/n+spin*t,dist=r*Math.sqrt(t);
    draw(id,x+Math.cos(a)*dist,y+Math.sin(a)*dist*.72,size*(1-t*.65),j+t*4,a+1,arc(t)**.5,tint);
  }
}
function hit(name,id,x,y,t,dir){
  const pulse=arc(t)**.55,f=t*4.99;
  switch(name){
    case 'Dark':
      for(let j=0;j<2;j++)draw(id,x,y+(j?1:-1)*(1-pulse)*21,63,j,0,pulse);
      break;
    case 'Rock':
      for(let j=-2;j<=2;j++){
        const q=segment(t,Math.abs(j)*.055,1);
        draw(id,x+j*(10+q*7),y+24-arc(q)*(48-7*Math.abs(j)),40-6*Math.abs(j),q*4.9,j*.24,arc(q)**.45);
      }break;
    case 'Ground':
      for(let j=-2;j<=2;j++){
        const q=segment(t,.06*Math.abs(j),1);
        draw(id,x+j*(10+q*9),y+20-arc(q)*(46-7*Math.abs(j)),31-4*Math.abs(j),Math.abs(j),q*j,arc(q)**.4)
      }break;
    case 'Fairy':case 'Poison':case 'Water':
      draw(id,x,y,63*pulse,f,0,pulse,'');
      scatter(name==='Fairy'?'241':id,x,y,t,7,50,22,'',1.2);break;
    case 'Bug':case 'Flying':
      for(let j=-1;j<=1;j+=2)draw(id,x+j*(t-.5)*28,y,82,f,j*.69,pulse);break;
    case 'Electric':case 'Grass':case 'Fire':
      draw(id,x,y,86,f,0,pulse);
      draw(id,x,y,64,f+1,Math.PI,pulse);break;
    case 'Psychic':
      for(let j=0;j<3;j++)draw(id,x,y,71,f,j*2.1+t*3,pulse,'hue-rotate(275deg)');break;
    case 'Steel':
      for(let i=0;i<6;i++){
        const theta=i*Math.PI/3+t*.35,radius=45*(1-pulse)+12;
        draw(id,x+Math.cos(theta)*radius,y+Math.sin(theta)*radius,40,t*3.99,theta,pulse);
      }break;
    case 'Ice':draw(id,x,y,61,Math.min(4,f),0,pulse);scatter('070',x,y,t,8,45,21);break;
    default:draw(id,x+(t-.5)*24*dir,y,66*pulse,f,0,pulse);
  }
  if(['Normal','Steel','Fighting','Rock','Dragon','Bug','Dark','Ghost'].includes(name))
    scatter('106',x,y,segment(t,.2,1),7,50,17,'',.5);
}
// Flight passes behind the near battler. Bursts are painted on the recipient's plane.
function special(name,id,x,y,X,Y,u,player){
  const depth=v=>player?1.06-.29*v:.77+.29*v;
  if(name==='Dragon'){
    const q=segment(u,.09,.63);
    for(let i=2;i>=0;i--){
      const v=clamp(q-i*.087);
      draw(id,mix(x,X,v),mix(y,Y,v)-16*arc(v),(65-i*12)*depth(v),0,Math.atan2(Y-y,X-x)+.78,(1-i*.3)*Math.min(1,v*6)*(1-segment(u,.62,.82)),'hue-rotate(255deg)');
    }
    return;
  }
  const count=['Flying','Ghost','Fighting','Psychic','Dark'].includes(name)?1:name==='Electric'?12:5;
  const dir=X>x?1:-1,slope=Math.atan2(Y-y,X-x);
  for(let i=0;i<count;i++){
    if(name==='Electric'){
      const a=i/count,b=(i+1)/count;
      const wobble=j=>Math.sin(j*2.6+Math.floor(u*12))*7;
      const y1=mix(y,Y,a)+wobble(i),y2=mix(y,Y,b)+wobble(i+1);
      draw(id,mix(x,X,(a+b)/2),(y1+y2)/2,26*depth(a),u*15+i,Math.atan2(y2-y1,(X-x)/count)-Math.PI/2,arc(segment(u,.12+a*.26,.67+a*.09))**.4);
      continue;
    }
    const v=segment(u,.12+i*.048,.555+i*.043),wave=arc(v);
    if(!wave||v===1)continue;
    let px=mix(x,X,v),py=mix(y,Y,v),angle=0,size=count===1?54:25,frame=v*6+i,tint='';
    const off=(i-2)*wave;
    switch(name){
      case 'Ground':py+=wave*37+Math.sin(v*13)*7;frame=1;size=22+wave*13;break;
      case 'Rock':py-=(26+i*5)*wave;angle=v*6;frame=i;size=27;break;
      case 'Water':angle=slope-Math.PI/2;size=35+(4-i)*3;py+=Math.sin(v*6+i)*wave*11;break;
      case 'Grass':py+=off*14;angle=v*8*dir;break;
      case 'Fire':py+=off*7;size=28+v*13;angle=slope+Math.PI/2;break;
      case 'Normal':frame=0;py+=off*6;size=13+(4-i)*3;tint='grayscale(1)';break;
      case 'Poison':frame=3;py-=wave*(18+i*7);angle=0;size=30;break;
      case 'Dark':case 'Ghost':case 'Psychic':
        angle=v*5;size=24+wave*29;py-=wave*14;if(name==='Psychic')tint='sepia(1) saturate(5) hue-rotate(255deg)';break;
      case 'Fighting':frame=2*Math.floor(v*2.99);size=34+wave*13;draw(id,px,py,(size+12)*depth(v),frame+1,0,wave);break;
      case 'Flying':size=58+v*12;py+=wave*13;break;
      case 'Bug':frame=2;angle=slope+.8;size=26;py+=off*14;break;
      case 'Fairy':py+=off*13;size=37;tint='hue-rotate(180deg)';break;
      case 'Ice':angle=v*4;py+=off*9;break;
      case 'Steel':angle=slope;size=42;py+=off*7;break;
    }
    draw(id,px,py,size*depth(v),frame,angle,Math.min(1,wave*4),tint);
  }
}
function impact(name,id,X,Y,u){
  if(name==='Dragon')return scatter('070',X,Y,segment(u,.52,.91),8,43,24,'',1);
  const t=segment(u,.51,.95);
  if(name==='Electric')draw('036',X,Y,74,t*7,0,arc(t));
  else scatter(name==='Grass'?id:name==='Water'?'028':name==='Fire'?'034':name==='Poison'?'psn':'070',X,Y,t,8,43,24,'',1);
}
// Ruby/Sapphire stat_tilemap_1 and _2 repeat the first and second
// 4 x 4 tile blocks of masks/stat.png. Use the supplied stat2 / stat4 palettes.
const statPatterns=new Map();
function statPattern(down){
  if(statPatterns.has(down))return statPatterns.get(down);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
  const g=canvas.getContext('2d');
  g.drawImage(sheets.get('300-stat'),down?0:32,0,32,32,0,0,32,32);
  const image=g.getImageData(0,0,32,32),d=image.data;
  const ramp=[0,255,222,189,156,115,74,32,0];
  const pal=down?[[0,0,0],[255,255,255],[189,255,255],[123,255,255],[57,255,255],[57,205,238],[57,156,230],[57,106,213],[65,57,205]]:
    [[0,0,0],[255,255,255],[255,255,189],[255,255,123],[255,255,57],[255,189,41],[255,131,32],[255,65,16],[255,8,8]];
  for(let k=0;k<d.length;k+=4){
    const index=ramp.lastIndexOf(d[k]);
    d.set(pal[index],k);
    d[k+3]=index===4?48:255;
  }
  g.putImageData(image,0,0);
  const uri=canvas.toDataURL();statPatterns.set(down,uri);return uri;
}

function shared(name,id,x,y,X,Y,t){
  const a=arc(t)**.45;
  if(name==='Absorption'){
    for(let i=0;i<9;i++){
      const v=segment(t,.03+i*.033,.65+i*.032);
      draw('251',mix(X,x,v),mix(Y,y,v)+Math.sin(v*5+i*2)*arc(v)*32,12+(i%3)*3,0,0,arc(v)**.45)
    }
    return;
  }
  if(id==='heal')draw(id,X,Y,84,t*7.99,0,a);
  else if(id==='shield'){
    draw(id,X+(x<X?-1:1)*33,Y+3,76,0,0,.54*a);
  }else if(id==='slp'){
    for(let j=0;j<3;j++){
      const q=segment(t,j*.16,.68+j*.16);
      draw(id,X+33+q*18,Y-9-36*q,16+q*12,0,-.22,arc(q));
    }
  }else if(id==='confusion'){
    for(let j=0;j<3;j++){
      const z=j*2.094+t*7;draw(id,X+Math.cos(z)*37,Y-38+Math.sin(z)*7,21,t*10,0,a);
    }
  }else if(id==='frz'){
    // Only the intact first frame. Hold it between loops until the status changes.
    draw(id,X,Y+1,125,0,0,.53+.04*Math.sin(t*Math.PI*2));
  }else if(id==='122'){
    for(let i=0;i<5;i++){
      const q=segment(t,i*.073,.69+i*.073);
      const px=X+(i%2?-1:1)*(24+i*3)+Math.sin(q*6+i)*4,py=Y+17-q*49;
      draw('123',px,py,16,2,0,arc(q)**.45);
      draw(id,px,py-8,16+q*13,Math.floor(q*3),q*.4,.85*arc(q));
    }
  }else if(id==='029'){
    for(let i=0;i<6;i++){
      const q=segment(t,i*.065,.62+i*.065);
      draw(id,X+[-20,12,23,-6,-26,17][i]+Math.sin(q*5+i)*5,Y+26-q*41,27+i%3*6,q*4.99,0,arc(q)**.45);
    }
  }else if(id==='par'){
    for(let j=-1;j<=1;j++){
      const q=segment(t,(j+1)*.09,.82+(j+1)*.09);
      draw(id,X+j*22,Y+8-q*18,43,q*12,j*.4,arc(q)**.5);
    }
  }
}


const jobs=new Set();
let frame;
function remove(job){
  jobs.delete(job);job.node.remove();
}
function clear(){
  for(const job of jobs)remove(job);
  if(frame)cancelAnimationFrame(frame);
  frame=null;
}
function animate(now){
  frame=null;
  for(const job of jobs){
    if(!job.node.isConnected||now>=job.end){remove(job);continue}
    if(now<job.start)continue;
    const t=still()?.44:clamp((now-job.start)/(job.end-job.start));
    job.paint(t);
  }
  if(jobs.size)frame=requestAnimationFrame(animate);
}
function add(node,paint,ms,delay,kind){
  const start=performance.now()+delay;
  if(still())ms=Math.min(ms,330);
  node.className='move-overlay';node.dataset.motion=kind;node.setAttribute('aria-hidden','true');
  byId('enc-stage').append(node);
  jobs.add({node,paint,start,end:start+ms});
  if(!frame)frame=requestAnimationFrame(animate);
}
// Work in stage coordinates. A contained GIF may have empty space above or beside it.
function bounds(img,stage){
  const r=img.getBoundingClientRect(),ratio=(img.naturalWidth||1)/(img.naturalHeight||1);
  const w=Math.min(r.width,r.height*ratio),h=w/ratio;
  const x=r.left-stage.left+r.width/2,y=r.top-stage.top+r.height/2;
  return {x,y,w,h};
}
function statWave(player,down,delay){
  const aura=document.createElement('div'),img=sprite(player);
  const sheet=load('300-stat');
  aura.dataset.plane=player?'near':'far';
  add(aura,t=>{
    if(!sheet.naturalWidth||!img.naturalWidth)return;
    const {x,y,w,h}=bounds(img,byId('enc-stage').getBoundingClientRect());
    if(!aura.style.backgroundImage){
      aura.style.backgroundImage='url("'+statPattern(down)+'")';
      aura.style.maskImage='url("'+img.src+'")';
    }
    Object.assign(aura.style,{left:(x-w/2)+'px',top:(y-h/2)+'px',width:w+'px',height:h+'px',
      backgroundPositionY:Math.round((down?1:-1)*t*w*1.5)+'px',opacity:.78*Math.min(1,t*6,(1-t)*5)});
  },820,delay,down?'down':'up');
}
function play(player,fx){
  if(fx.miss||!fx.effect||!['special','physical'].includes(fx.category))return;
  const type=types.find(row=>row[0]===fx.type)||types[0];
  const category=Number(fx.category==='special'),id=type[1+category];
  const name=type[0],travel=travels(name,category),canvas=document.createElement('canvas');
  const source=sprite(player),target=sprite(!player);
  const motion=fx.drain?'drain':name+'-'+fx.category;
  const duration=fx.drain?1160:travel?920:640;
  P.SoundFx?.playEffect(fx.drain?'attack_drain':'attack_'+name.toLowerCase()+'_'+fx.category,.38,still()?330:duration);
  function layer(canvas,plane,burst){
    canvas.dataset.plane=plane;
    add(canvas,t=>{
      if(burst&&t<.5&&!still())return;
      const rect=byId('enc-stage').getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      const a=bounds(source,rect),b=bounds(target,rect);
      const k=Math.min(2,Math.max(1,rect.width/320));
      const width=Math.ceil(rect.width/k),height=Math.ceil(rect.height/k);
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
      ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,width,height);
      const x=a.x/k,y=a.y/k,X=b.x/k,Y=b.y/k;
      const dx=X-x,dy=Y-y,d=Math.hypot(dx,dy);
      // Projectiles travel from the near edge of one sprite to the other.
      // Local bursts stay centered on the recipient, including close camera views.
      const edge=unit=>Math.min(.29,Math.min(unit.w,unit.h)*.32/(k*(d||1)));
      const start=edge(a),end=1-edge(b);
      if(burst){
        if(fx.drain){
          const f=segment(t,.54,1);
          draw('heal',x,y,82,f*7.99,0,arc(f));
        }else impact(name,id,X,Y,t);
      }else if(fx.drain)shared('Absorption','251',x,y,X,Y,t);
      else if(travel)special(name,id,x+dx*start,y+dy*start,x+dx*end,y+dy*end,t,player);
      else{
        const radius=Math.min(65,Math.max(18,d*.44),Math.max(32,Math.max(b.w,b.h)*.56/k));
        ctx.save();ctx.translate(X,Y);ctx.scale(radius/65,radius/65);
        hit(name,id,0,0,segment(t,.18,.84),player?1:-1);
        ctx.restore();
      }
    },duration,0,motion);
  }
  const recipient=(fx.drain?player:!player)?'near':'far';
  if(travel||fx.drain){
    layer(canvas,'between',false);
    layer(document.createElement('canvas'),recipient,true);
  }else layer(canvas,recipient,false);
  return fx.drain?160:travel?480:206;
}
const responses={heal:'heal',shield:'shield',confusion:'confusion'};
function respond(player,kind,delay){
  if(kind==='up'||kind==='down')return statWave(player,kind==='down',delay);
  const canvas=document.createElement('canvas'),id=responses[kind];
  canvas.dataset.plane=player?'near':'far';
  canvas.width=canvas.height=160;
  add(canvas,t=>{
    const stage=byId('enc-stage').getBoundingClientRect(),b=bounds(sprite(player),stage);
    const edge=Math.max(140,Math.min(286,stage.width*.63));
    Object.assign(canvas.style,{left:b.x-edge/2+'px',top:b.y-edge/2+'px',width:edge+'px',height:edge+'px'});
    ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,160,160);
    shared(kind,id,player?160:0,80,80,80,t);
  },820,delay,kind);
}
const conditions={PAR:'par',BRN:'029',PSN:'122',FRZ:'frz',SLP:'slp'};
function condition(holder,status){
  const id=conditions[status];
  if(!id)return;
  const node=document.createElement('canvas');
  node.width=node.height=160;node.className='status-motes';node.dataset.effect=status;
  node.setAttribute('aria-hidden','true');holder.append(node);
  const target=sprite(holder.id==='enc-partner-observer'),start=performance.now();
  load(id);if(id==='122')load('123');
  function paint(){
    if(!node.isConnected||byId('encounter-box').hidden){node.remove();return}
    const quiet=still(),ms=(performance.now()-start)%2400;
    const t=quiet?.45:id==='frz'?ms/2400:clamp(ms/1480);
    if(target.naturalWidth&&load(id).naturalWidth){
      const r=holder.getBoundingClientRect(),b=bounds(target,r);
      const edge=Math.max(130,Math.min(320,Math.max(b.w,b.h)*(id==='frz'?1.42:1.08)));
      Object.assign(node.style,{left:b.x-edge/2+'px',top:b.y-edge/2+'px',width:edge+'px',height:edge+'px'});
      ctx=node.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,160,160);
      if(t<1)shared(status,id,0,80,80,80,t);
    }
    setTimeout(paint,quiet?360:id==='frz'?120:55);
  }
  requestAnimationFrame(paint);
}
function remaining(minimum){
  let delay=minimum;
  const now=performance.now();
  for(const job of jobs)delay=Math.max(delay,job.end-now+35);
  return delay;
}
// Timeouts and animation frames can run in either order on a slow device.
// Wait for the renderer to actually retire the last overlay.
function afterEffects(minimum,done){
  function settle(){
    if(jobs.size)requestAnimationFrame(settle);
    else done();
  }
  setTimeout(settle,remaining(minimum));
}
P.moveEffects={afterEffects,remaining,warm,play,respond,condition,clear};
})(window.PokeEco);
