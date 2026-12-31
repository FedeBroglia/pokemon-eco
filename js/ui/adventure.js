// Local keepsakes. Recording an illustrated trail saves one map origin plus relative checkpoint offsets.
(function(P){
  'use strict';
  const day=()=>P.Storage.getTodayKey();
  const catalog=s=>s.adventure??={recent:[],records:{}};
  function add(s,entry){
    const a=catalog(s);
    a.recent.unshift({date:day(),...entry});
    // Keep maps available when photos or garden pages push them out of Recent.
    const archive=r=>{
      (a.atlas??=[]).unshift({...r});
    };
    if(a.recent[48]?.points)archive(a.recent[48]);
    a.recent.length=Math.min(a.recent.length,48);
    let maps=0;
    for(const r of a.recent)if(r.points&&++maps>12){archive(r);delete r.points;delete r.origin}
    if(a.atlas)a.atlas.length=Math.min(a.atlas.length,48-Math.min(maps,12));
  }
  function fishingSize(id,height,code){
    if(code==='M')return 'typical';
    if(['TINY ★','XXS','XS'].includes(code))return 'small';
    if(['XL','XXL','HUGE ★'].includes(code))return 'large';
    // Older journal pages only have the measurement.
    const ratio=height/(P.Data.SPECIES_BY_ID[id].heightDm/10);
    return ratio<.92?'small':ratio>=1.08?'large':'typical';
  }
  // Freeze the fishing scene at capture. Do not retain GPS fixes or query live weather on export.
  function catchScene(env){
    const clean=value=>{
      const name=typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
      if(/^(?:unnamed area|manual\b|offline fallback|open (?:ocean|lake|freshwater|saltwater)|area \d|unknown\b)/i.test(name)||
        /[-+]?\d{1,3}\.\d+\s*[,/ ]\s*[-+]?\d{1,3}\.\d+/.test(name))return '';
      return name;
    };
    const site=[env.localName,env.areaName,env.waterName,env.parkName].map(clean).find(Boolean);
    const names=[];
    for(const part of [site,env.locality,env.catchRegion,env.catchCountry].map(clean)){
      if(part&&!names.some(n=>n.toLowerCase()===part.toLowerCase()))names.push(part);
      if(names.length===2)break;
    }
    const conditions=P.WorldApi?.regionalWeather?.(env)||{};
    const scene={time:env.time,weather:env.thunderstorm?'storm':env.weather};
    if(names.length)scene.place=names.join(', ');
    for(const key of ['fog','dust','monsoon','highWater'])if(conditions[key])scene[key]=true;
    return scene;
  }
  function fish(s,id,size,shiny,env){
    const book=catalog(s),height=size.actualHeightM,previous=book.records[id];
    const record=!previous||height>previous.height;
    const entry={kind:'fish',id,height,shiny,record,gender:s.gender,date:day(),size:fishingSize(id,height,size.code)};
    if(env)entry.scene=catchScene(env);
    if(record)book.records[id]=entry;
    add(s,entry);
    return record;
  }
  // Save only distinct combinations actually observed during this walk.
  // No coordinates, forecast extrapolation or synthetic weather history.
  function rememberSky(session,env){
    if(!session?.trailId||!session.config?.recordRoute||!env?.time||!env.weather||
       env.sourceMode==='Manual Override'||/^Offline/i.test(env.weatherSource||''))return false;
    const scene=catchScene(env);
    delete scene.place;
    const skies=session.skies??=[];
    if(skies.some(s=>s.time===scene.time&&P.TrailAtlas.condition(s)===P.TrailAtlas.condition(scene)))return false;
    skies.push(scene);
    return true;
  }
  function hike(s,t,res,env={},skies){
    const entry={kind:'trail',meters:t.meters,minutes:Math.floor(t.elapsed/60000),
      sightings:res.manualEncounters.map(e=>({id:e.speciesId,index:e.routeIndex,shiny:e.shiny}))};
    if(t.points?.length>1){
      entry.season=env?.season;
      if(t.walkId){
        entry.walkId=t.walkId;entry.date=t.date;
        entry.sightings.forEach((m,i)=>m.caught=res.manualEncounters[i].caught);
      }
      entry.scene=catchScene(env||{});
      entry.place=entry.scene.place;delete entry.scene.place;
      if(skies?.length){
        entry.skies=skies.slice();
        entry.scene=entry.skies[0];
      }else if(skies)delete entry.scene;
      const first=t.points[0],scale=111320*Math.cos(first.lat*Math.PI/180);
      entry.origin=[first.lon,first.lat];entry.elevation=env?.elevationM;
      entry.points=t.points.map(v=>[Math.round((((v.lon-first.lon+540)%360)-180)*scale),Math.round((v.lat-first.lat)*111320),+!!v.gap]);
    }
    add(s,entry);
  }
  // Each finished session adds to the room. Encounters depend on this outing
  // alone. Previewing the room never rolls or grants rewards.
  const prizes=['Pretty flowers','Blue mat','Wooden desk','Pikachu doll','Lapras doll','Pokémon posters','Red and blue chairs','Mudkip doll','Treecko doll','Torchic doll','Snorlax doll','Sparkle mat','Note mats','Potted trees','Poké Ball cushion'];
  const guests=[16,43,52,187,161,263,283,300,311,312,315,333,25,183];
  const rare=[133,280,302,303,358,359],veryRare=[246,371,374];
  function company(s,minutes,seed){
    const roster=(s.party||[]).slice(0,6),pet=P.Storage.partner(s);
    const team=[pet,...roster.filter(m=>m&&m!==pet)].filter(Boolean)
      .slice(0,1+Math.floor(minutes/180));
    const used=new Set(team.map(m=>m.speciesId));
    const candidates=guests.filter(id=>!used.has(id));
    const visitors=[];
    const turn=Math.floor(minutes/120);
    for(let n=0;n<Math.min(3,turn);n++)visitors.push(candidates[(seed+turn-n)%candidates.length]);
    return {team,visitors};
  }
  function garden(s,minutes,pet,session={},env={}){
    const base=s.baseGarden??={minutes:Math.max(0,(s.gardenBlooms||1)-1)*120};
    const prior=base.minutes;
    base.minutes+=minutes;
    base.seed=Math.floor((session.baseStartedAt||session.startedAt||Date.now())/1000);
    const items=prizes.slice(Math.floor(prior/240),Math.floor(base.minutes/240));
    const {visitors}=company(s,base.minutes,base.seed);
    if(minutes>=480&&!s.baseVisitor){
      const pick=minutes>=960&&s.journey?.count>=6&&Math.random()<.25?veryRare:rare;
      const id=pick[Math.floor(Math.random()*pick.length)];
      const enc=P.Ecology.createSpecialEncounter(id,{...env,badges:s.journey?.count||0,partyLevel:P.Ecology.partyLevel(s.party)},'A visitor to your Secret Base');
      if(enc&&enc.speciesId===id){
        enc.wildBehavior='Visiting your Secret Base';
        // Keep the rolled encounter until opened, even across a reload.
        s.baseVisitor=enc;
      }
    }
    const name=id=>P.Data.SPECIES_BY_ID[id].name;
    const note=[pet?(pet.nickname||name(pet.speciesId))+' spent time at the Secret Base.':'Your Secret Base grew.',
      visitors.length?name(visitors[0])+' came to visit.':'',items.length?'New decorations · '+items.join(', '):'',
      s.baseVisitor?name(s.baseVisitor.speciesId)+' is waiting to meet you!':''].filter(Boolean).join(' ');
    if(pet){
      const memories=(pet.playground??={}).garden??=[];
      memories.unshift({date:day(),minutes,note});memories.splice(10);
    }
    add(s,{kind:'garden',id:pet?.speciesId,note,minutes,newDecor:items.length>0});
    return note;
  }
  const image=async url=>{
    const img=new Image();img.src=url;
    try{await img.decode();return img}catch{return null}
  };
  const sprite=(id,shiny)=>image(P.Data.getFallbackSpriteUrl(id,!!shiny));
  const el=(tag,text,cls)=>{
    const node=document.createElement(tag);if(text)node.textContent=text;
    if(cls)node.className=cls;return node;
  };
  const canvas=(w,h)=>Object.assign(el('canvas'),{width:w,height:h});
  function paint(c,x,y,w,h,color){
    c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function label(c,str,x,y,size=11,color='#fffbec'){
    c.fillStyle=color;c.font='bold '+size+'px sans-serif';c.fillText(str,x,y,298);
  }
  function bounds(tc){
    const img=tc.canvas;
    let l=img.width,r=0,t=img.height,b=0;
    const pixels=tc.getImageData(0,0,img.width,img.height).data;
    for(let i=3;i<pixels.length;i+=4)if(pixels[i]>60){
      const col=(i>>2)%img.width,row=Math.floor((i>>2)/img.width);
      l=Math.min(l,col);r=Math.max(r,col);t=Math.min(t,row);b=Math.max(b,row);
    }
    return {l,t,w:Math.max(0,r-l+1),h:Math.max(0,b-t+1)};
  }
  function drawMon(c,img,x,y,size){
    if(!img)return;
    const temp=canvas(img.width,img.height),tc=temp.getContext('2d');
    tc.drawImage(img,0,0);
    const {l,t,w,h}=bounds(tc);
    if(!w||!h)return;
    const k=size/Math.max(w,h);
    c.drawImage(temp,l,t,w,h,Math.round(x-w*k/2),Math.round(y-h*k),Math.round(w*k),Math.round(h*k));
  }
  function grass(c){
    paint(c,0,0,320,200,'#abd67c');
    for(let i=0;i<260;i++){
      const x=(i*139)%322,y=(i*i*17+i*7)%198;
      paint(c,x,y,3,2,i%2?'#91c46c':'#c1e58b');
    }
  }
  function tree(c,x,y){
    paint(c,x-2,y-7,5,10,'#916044');
    for(const [w,d] of [[18,2],[24,6],[20,11],[14,16],[8,20]]){
      paint(c,x-w/2,y-5-d,w,6,'#316954');paint(c,x-w/2+2,y-7-d,w-4,5,d<10?'#449866':'#69b95c');
    }
    paint(c,x-4,y-25,5,3,'#aadd65');
  }
  async function baseMon(id,shiny,form){
    if(id===201&&form)return image(P.Data.getGen5AnimatedUrl(id,shiny,false,form));
    const spec=P.PmdSprites?.resolveAnimSpec(id,['Idle','Walk']);
    if(spec){
      const sheet=await image(P.PmdSprites.getSheetUrl(id,spec.fileAnimName,!!shiny));
      if(sheet){
        const pose=canvas(spec.w,spec.h);
        pose.getContext('2d').drawImage(sheet,0,0);
        return pose;
      }
    }
    return sprite(id,shiny);
  }
  // Stable keys keep paired decorations individually movable across saves.
  // key, unlock, atlas x/y, width/height, layer (0 mat, 1 furniture, 2 tabletop), doll
  const pieces=[
    ['flowers',1,4,26,2,2],['blooms',1,4,26,2,2],['mat',2,5,23,3,3,0],
    ['desk',3,3,18,3,2],['pikachu',4,0,0,1,1,2,1],['lapras',5,0,0,2,2,1,2],
    ['poster',6,4,35,2,1],['print',6,6,35,2,1],['red',7,5,4,1,2],['blue',7,7,4,1,2],
    ['mudkip',8,0,0,1,1,2,3],['treecko',9,0,0,1,1,2,4],['torchic',10,0,0,1,1,2,5],
    ['snorlax',11,0,0,2,2,1,6],['sparkle',12,0,12,1,1,0],
    ...Array.from({length:6},(_,i)=>['note'+i,13,i,15,1,1,0]),
    ['tree',14,0,30,2,2],['plant',14,0,30,2,2],['cushion',15,7,17,1,1]
  ].map(([key,level,u,v,w,h,layer=1,doll])=>({key,level,u,v,w,h,layer,doll,name:prizes[level-1]}));
  // Append reward sets so the original unlocks and saved tile positions remain valid.
  // Each entry is a separate object even when multiple items arrive together.
  const sets=[
    ['Flower garden',['redPlant',0,26,1,2],['leafPlant',2,26,1,2],['bouquet',0,28,2,2,1,[0,2,0,1]]],
    ['Water mat',['waterMat',2,8,3,3,0]],
    ['Small chairs',['pinkSeat',0,23],['ballSeat',1,23],['orangeSeat',2,23],['blueSeat',0,24]],
    ['Bird statue',['bird',2,16,1,2]],
    ['Trainer posters',['restPrint',4,36,2],['skyPrint',6,36,2],['duoPrint',4,37,2]],
    ['Brick desk',['brickDesk',0,20,3,3]],
    ['Balloon set',['redBalloon',0,39],['blueBalloon',4,39],['yellowBalloon',0,40]],
    ['Star mat',['starMat',5,8,3,3,0]],
    ['Woodland seats',['leafSeat',1,24],['woodSeat',2,24],['stump',1,25],['stoneSeat',2,25]],
    ['Round topiary',['topiary',4,28,2,2,1,[4,6,4,5]]],
    ['Pattern mats',['arrowMat',1,12,1,1,0],['spiralMat',2,12,1,1,0]],
    ['Metal desk',['metalDesk',0,18,3,2]],
    ['Trainers’ pennants',...Array.from({length:5},(_,i)=>['flag'+i,i,38])],
    ['Heart mat',['heartMat',3,32,3,3,0]],
    ['Block set',['redBlock',5,4,1,2],['yellowBlock',6,4,1,2],['blueBlock',7,4,1,2]],
    ['Trophy stands',['silver',6,26,1,2],['gold',6,37,1,2]],
    ['Wood mat',['woodMat',1,35,3,3,0]],
    ['Tentside seats',['brickSeat',0,25],['tableSeat',7,16]],
    ['Fissure mat',['fissureMat',0,32,3,3,0]],
    ['Stone ornament',['stoneFigure',0,16,2,2]],
    ['Garden lights',['redLight',1,39],['blueLight',5,39],['yellowLight',1,40]],
    ['Long desk',['longDesk',4,21,3,2]],
    ['Workshop monitors',['darkScreen',4,30],['lightScreen',5,30],['pinkScreen',6,30]],
    ['Sand mat',['sandMat',6,32,3,3,0]],
    ['Tall grass',['grassPatch',6,18,2,2,0]],
    ['Wooden boardwalk',['plank',4,6,1,2,0],['plank2',4,6,1,2,0],['plank3',4,6,1,2,0]]
  ];
  for(const [name,...items] of sets){
    const level=prizes.push(name);
    for(const [key,u,v,w=1,h=1,layer=1,columns] of items)pieces.push({key,level,u,v,w,h,layer,columns,name});
  }
  const isDesk=p=>p.key==='desk'||p.key.endsWith('Desk');
  let roomArt;
  // The source alternates floor and wall variants. Match each plant with
  // the correctly oriented canopy and base, then remove the floor behind it.
  function pieceSprite(atlas,p){
    const {w,h,u,v}=p,cutout=canvas(16*w,16*h),c=cutout.getContext('2d');
    c.drawImage(atlas,64,0,16,16,0,0,16,16);
    const floor=c.getImageData(0,0,16,16).data;
    c.clearRect(0,0,16,16);
    const columns=p.level===1?[4,4,4,4]:p.level===14?[0,2,0,1]:p.columns;
    for(let i=0;i<w*h;i++){
      const a=i%w,b=Math.floor(i/w);
      const col=columns?.[i]??(u+a);
      // The sand mat wraps onto the next strip in the atlas.
      c.drawImage(atlas,(col%8)*16,(v+b+(col>=8?h:0))*16,16,16,a*16,b*16,16,16);
    }
    const pixels=c.getImageData(0,0,cutout.width,cutout.height),data=pixels.data;
    for(let y=0;y<cutout.height;y++)for(let x=0;x<cutout.width;x++){
      const i=(cutout.width*y+x)*4,j=(16*(y%16)+x%16)*4;
      if(data[i]===floor[j]&&data[i+1]===floor[j+1]&&data[i+2]===floor[j+2])data[i+3]=0;
    }
    c.putImageData(pixels,0,0);
    return cutout;
  }
  function loadRoom(){
    return roomArt??=Promise.all(['tree','pikachu','big_lapras','mudkip','treecko','torchic','big_snorlax'].map(async (a,i)=>{
      const img=await image('assets/secret-base/'+a+'.png');
      if(!img)throw Error('Missing '+a);
      if(!i)return img;
      const cutout=canvas(img.width,img.height),c=cutout.getContext('2d');
      c.drawImage(img,0,0);
      const pixels=c.getImageData(0,0,img.width,img.height),d=pixels.data;
      for(let j=0;j<d.length;j+=4)if(d[j]===115&&d[j+1]===197&&d[j+2]===164)d[j+3]=0;
      c.putImageData(pixels,0,0);
      return cutout;
    })).then(tiles=>{
      tiles.art=new Map(pieces.map(p=>[p.key,p.doll?tiles[p.doll]:pieceSprite(tiles[0],p)]));
      return tiles;
    }).catch(err=>{roomArt=null;throw err});
  }
  function drawPiece(c,tiles,p,x,y){
    c.drawImage(tiles.art.get(p.key),16*x,16*y);
  }
  function overlap(x,y,w,h,[a,b],p){
    return x<a+p.w&&x+w>a&&y<b+p.h&&y+h>b;
  }
  function fits(layout,p,x,y){
    const {w,h}=p;
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<1||y<1||x+w>19||y+h>10||
       (x===1&&y<=2&&y+h>2))return false;
    return !pieces.some(q=>q!==p&&layout[q.key]&&
      (q.layer===p.layer||q.layer&&p.layer&&!isDesk(q)&&!isDesk(p))&&
      overlap(x,y,w,h,layout[q.key],q));
  }
  // Earlier test builds saved a scale and turn. Keep original positions
  // where possible and return any displaced furniture to the storage tray.
  function roomLayout(saved={}){
    const layout={};
    for(const p of pieces){
      if(!saved[p.key])continue;
      const [x,y]=saved[p.key];
      if(fits(layout,p,x,y))layout[p.key]=[x,y];
    }
    return layout;
  }
  async function editRoom(modal,pic,state,redraw){
    const tiles=await loadRoom();
    if(!modal.open||modal.classList.contains('editing'))return;
    const count=Math.floor((state.baseGarden?.minutes??(state.gardenBlooms||0)*120)/240);
    const available=pieces.filter(p=>p.level<=count);
    let layout=roomLayout(state.baseGarden?.layout),page=0,drag=null,selected=null;
    const history=[],perPage=10;
    const panel=el('section',null,'room-editor'),msg=el('p'),tray=el('div',null,'room-tray');
    const bar=el('div',null,'room-pager'),title=el('strong'),buttons=el('div',null,'room-controls');
    const ghost=canvas(48,48);
    ghost.className='room-ghost';ghost.hidden=true;
    // Pointer movement accelerates a damped pendulum. Only the lifted
    // artwork rotates. The tile under the pointer is always the drop target.
    const target=el('div',null,'room-target');
    target.hidden=true;
    const still=state.reduceMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame=0;
    function stopSwing(){
      cancelAnimationFrame(frame);frame=0;
      ghost.style.transform='';ghost.hidden=true;target.hidden=true;
    }
    function lift(d,length){
      let time=performance.now(),px=d.x,py=d.y,vx=0,vy=0,angle=0,speed=0;
      function tick(now){
        if(!modal.open||drag!==d)return stopSwing();
        const dt=Math.max(1/240,Math.min(.05,(now-time)/1000));
        time=now;
        const velocity=(v,delta)=>v+(Math.min(1050,Math.max(-1050,delta/dt))-v)*(1-Math.exp(-28*dt));
        const nextX=velocity(vx,d.pointerX-px),nextY=velocity(vy,d.pointerY-py);
        // Screen y increases downwards. A rightward tug initially leaves
        // the load to the left of the pivot (positive CSS rotation).
        const kick=(nextX-vx)*Math.cos(angle)-(nextY-vy)*Math.sin(angle);
        speed+=.52*kick/length;
        vx=nextX;vy=nextY;px=d.pointerX;py=d.pointerY;
        const steps=Math.ceil(dt*120),step=dt/steps;
        for(let i=0;i<steps;i++){
          speed-=step*(4600/length*Math.sin(angle)+6.7*speed);
          angle+=step*speed;
          if(Math.abs(angle)>.68){angle=Math.sign(angle)*.68;speed*=.18}
        }
        ghost.style.transform='rotate('+angle+'rad)';
        frame=requestAnimationFrame(tick);
      }
      frame=requestAnimationFrame(tick);
    }

    msg.setAttribute('role','status');
    function button(parent,text,fn,label=text){
      const b=el('button',text,parent===buttons?'primary-btn':'');
      b.type='button';b.setAttribute('aria-label',label);b.onclick=()=>{if(!drag)fn()};parent.append(b);return b;
    }
    const prev=button(bar,'‹',()=>{page--;show()},'Previous decorations');
    bar.append(title);
    const next=button(bar,'›',()=>{page++;show()},'More decorations');
    const undo=button(buttons,'Undo',()=>{layout=history.pop();show()});
    const tools=el('div',null,'room-store');tools.hidden=true;
    panel.prepend(tools);
    button(tools,'Store',()=>{if(selected)place(selected,null)});
    const listeners=new AbortController();
    const done=()=>{
      stopSwing();listeners.abort();panel.remove();target.remove();ghost.remove();modal.classList.remove('editing');redraw();
    };
    button(buttons,'Cancel',done);
    button(buttons,'Save room',()=>{
      const old=state.baseGarden;
      state.baseGarden={minutes:(state.gardenBlooms||0)*120,...old,layout};
      if(!P.Storage.save(state)){state.baseGarden=old;msg.textContent='Couldn’t save. Free some space and try again.';return}
      done();
    });
    function stacks(){
      const groups=new Map();
      for(const p of available){
        if(layout[p.key])continue;
        const id=p.doll?'doll'+p.doll:p.level===13?'notes':[p.u,p.v,p.w,p.h,p.layer].join('.');
        if(!groups.has(id))groups.set(id,[]);
        groups.get(id).push(p);
      }
      return [...groups.values()];
    }
    function show(note){
      selected=null;tools.hidden=true;
      const stored=stacks();
      const pages=Math.max(1,Math.ceil(stored.length/perPage));
      page=Math.max(0,Math.min(page,pages-1));
      title.textContent='Storage'+(pages>1?' · '+(page+1)+' / '+pages:'');
      prev.disabled=!page;next.disabled=page>=pages-1;undo.disabled=!history.length;
      msg.textContent=note||(!available.length?'Earn your first decoration after four hours away.':'Drag into the room or back into storage.');
      tray.replaceChildren();
      for(const stack of stored.slice(page*perPage,(page+1)*perPage)){
        const p=stack[0];
        const b=el('button'),icon=canvas(48,48);
        b.type='button';b.dataset.key=p.key;b.title=p.name;b.setAttribute('aria-label',p.name);
        drawPiece(icon.getContext('2d'),tiles,p,(3-p.w)/2,(3-p.h)/2);
        b.append(icon);
        if(stack.length>1)b.append(el('small','×'+stack.length));
        tray.append(b);
        b.onclick=()=>{if(!drag)select(p)};
      }
      if(!stored.length)tray.append(el('span',available.length?'Drop decorations here to put them away.':'Your decorations will appear here.'));
      redraw({layout});
    }
    function select(p){
      selected=selected===p?null:p;
      tools.hidden=!selected||!layout[selected.key];
      for(const b of tray.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.key===selected?.key));
      msg.textContent=selected?selected.name+' · Tap a spot in the room.':'Drag into the room or back into storage.';
      redraw({layout,selected});
    }
    function place(p,x,y){
      if(x!=null&&!fits(layout,p,x,y)){show('That space is taken or too small. Try another spot.');return}
      history.push({...layout});
      if(x==null){delete layout[p.key];page=Math.floor(stacks().findIndex(group=>group.includes(p))/perPage)}
      else layout[p.key]=[x,y];
      show();
    }
    const within=(r,e)=>e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom;
    function at(e){
      const r=pic.getBoundingClientRect(),unit=r.width/20;
      return {u:(e.clientX-r.left)/unit,v:(e.clientY-r.top)/unit,r,unit};
    }
    function down(e){
      if(drag||!e.isPrimary||e.button!==0)return;
      const source=e.target.closest('.room-tray button');
      if(!source&&e.target!==pic)return;
      const {u,v}=at(e);
      const p=source?available.find(q=>q.key===source.dataset.key):
        available.filter(q=>layout[q.key]&&overlap(Math.floor(u),Math.floor(v),1,1,layout[q.key],q))
          .sort((a,b)=>b.layer-a.layer)[0];
      if(!p&&!selected)return;
      e.preventDefault();
      modal.setPointerCapture(e.pointerId);
      drag={p,source,id:e.pointerId,x:e.clientX,y:e.clientY,
        dx:source?p.w/2:p?u-layout[p.key][0]:0,dy:source?p.h/2:p?v-layout[p.key][1]:0};
    }
    function move(e){
      if(!drag||e.pointerId!==drag.id||!drag.p)return;
      const {p,source}=drag,box=p;
      if(!drag.moving){
        if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
        drag.moving=true;
        const draft={...layout};delete draft[p.key];redraw({layout:draft});
        source?.classList.add('dragging');
        ghost.width=box.w*16;ghost.height=box.h*16;
        drawPiece(ghost.getContext('2d'),tiles,p,0,0);ghost.hidden=false;
      }
      const {u,v,unit,r}=at(e),over=within(r,e)&&v<10.5,storage=!source&&within(panel.getBoundingClientRect(),e);
      const x=source?Math.max(1,Math.min(19-p.w,Math.round(u-drag.dx))):Math.round(u-drag.dx);
      const y=source?Math.max(1,Math.min(10-p.h,Math.round(v-drag.dy))):Math.round(v-drag.dy);
      const ok=over&&fits(layout,p,x,y);
      drag.target=over?[x,y]:null;drag.store=storage;
      const hang=!still;
      ghost.style.transformOrigin=drag.dx*unit+'px '+drag.dy*unit+'px';
      drag.pointerX=e.clientX;drag.pointerY=e.clientY;
      const size={width:box.w*unit+'px',height:box.h*unit+'px'};
      target.hidden=!over;
      target.dataset.drop=ok?'valid':'invalid';
      if(over)Object.assign(target.style,{...size,left:r.left+x*unit+'px',top:r.top+y*unit+'px'});
      Object.assign(ghost.style,{...size,
        left:(hang?e.clientX-drag.dx*unit:r.left+(over?x:u-drag.dx)*unit)+'px',
        top:(hang?e.clientY-drag.dy*unit:r.top+(over?y:v-drag.dy)*unit)+'px'});
      if(hang&&!frame)lift(drag,18+p.h*unit*.48);
      tray.classList.toggle('receiving',storage);
      msg.textContent=storage?'Release to put away.':over&&!ok?'Choose a clear spot.':p.name;
    }
    function end(e){
      if(!drag||e.pointerId!==drag.id)return;
      const released=e.type==='pointerup';
      if(released)move(e);
      const {p,source,moving,target,store}=drag;
      drag=null;stopSwing();tray.classList.remove('receiving');
      if(!released)return show();
      if(moving){
        if(store)return place(p,null);
        return target?place(p,...target):show();
      }
      if(!source&&p)select(p);
      else if(!source&&selected){
        const {u,v}=at(e);place(selected,Math.floor(u),Math.floor(v));
      }else if(p)select(p);
    }
    for(const [event,fn] of Object.entries({pointerdown:down,pointermove:move,pointerup:end,pointercancel:end,lostpointercapture:end})){
      modal.addEventListener(event,fn,{signal:listeners.signal});
    }
    modal.addEventListener('close',stopSwing,{signal:listeners.signal});
    panel.append(msg,bar,tray,buttons);modal.append(panel,target,ghost);modal.classList.add('editing');
    show();
  }
  async function gardenPic(c,s,extra=0,edit=null){
    const base=s.baseGarden||{},minutes=(base.minutes??(s.gardenBlooms||0)*120)+extra;
    const seed=extra?Math.floor((s.activeIdleSession?.startedAt||0)/1000):base.seed||0;
    const {team,visitors}=company(s,minutes,seed);
    const count=Math.floor(minutes/240);
    const layout=edit?.layout||roomLayout(base.layout);
    const special=s.baseVisitor?.speciesId;
    const mons=[...team.map(m=>[m.speciesId,m.shiny,m.form]),...visitors.map(id=>[id,false])];
    if(special)mons.push([special,s.baseVisitor?.shiny]);
    const [tiles,poses]=await Promise.all([loadRoom(),edit?[]:Promise.all(mons.map(m=>baseMon(...m)))]);
    if(!tiles[0])throw Error('Missing tree interior');
    const tile=(x,y,a,b,w=1,h=1)=>c.drawImage(tiles[0],x*16,y*16,w*16,h*16,a*16,b*16,w*16,h*16);
    c.imageSmoothingEnabled=false;
    paint(c,0,0,320,200,'#245c3a');
    for(let y=0;y<10;y++)for(let x=0;x<20;x++){
      const col=x===0?1:x===19?3:2;
      if(!y)tile(col,0,x,y);
      else if(!x||x===19)tile(col,1,x,y);
      else tile(4,0,x,y);
    }
    for(let x=0;x<20;x++)tile(x===0?1:x===19?3:2,2,x,10);
    for(const x of [9,10])tile(4,1,x,10);
    tile(4,4,1,2);
    if(edit)for(let i=1;i<19;i++)for(let j=1;j<10;j++){
      if((i+j)%2)paint(c,16*i,16*j,16,16,'#fff8cd36');
      paint(c,16*i,16*j,1,1,'#54413899');
    }
    const placed=pieces.filter(p=>p.level<=count&&layout[p.key]).sort((a,b)=>a.layer-b.layer);
    for(const p of placed){
      const [x,y]=layout[p.key];
      drawPiece(c,tiles,p,...layout[p.key]);
      if(edit?.selected===p){c.strokeStyle='#fff';c.strokeRect(x*16+.5,y*16+.5,p.w*16-1,p.h*16-1)}
    }
    const spots=[[160,99],[106,106],[214,106],[112,142],[207,142],[160,58],[61,57]].slice(0,team.length);
    spots.push(...[[56,101],[254,97],[199,58]].slice(0,visitors.length));
    if(special)spots.push([160,144]);
    const occupied=[];
    for(let i=0;i<poses.length;i++){
      const [a,b]=spots[i];
      const fullSize=mons[i][0]===131||mons[i][0]===161; // Lapras and Sentret
      const size=Math.round((i===0||i>=team.length+visitors.length?30:25)*(fullSize?1:.5));
      let x=a,y=b,best=Infinity;
      for(let u=32;u<=288;u+=8)for(let v=48;v<=156;v+=8){
        const cost=(a-u)**2+(b-v)**2;
        if(cost>=best||occupied.some(([i,j,s])=>Math.abs(u-i)<(s+size)/2+3&&v>j-s-2&&j>v-size-2)||
          placed.some(p=>p.layer&&overlap((u-size/2)/16,(v-size)/16,size/16,size/16,layout[p.key],p)))continue;
        x=u;y=v;best=cost;
      }
      occupied.push([x,y,size]);
      const radius=fullSize?10:5;
      paint(c,x-radius,y-2,radius*2,3,'#52321455');
      paint(c,x-radius+2,y-3,radius*2-4,5,'#52321444');
      drawMon(c,poses[i],x,y,size);
    }
    paint(c,0,176,320,24,'#163e3f');
    // A plant in the room footer grows throughout the current visit.
    const growth=extra||s.adventure?.recent?.find(e=>e.kind==='garden')?.minutes||0;
    const size=growth>=120?22:growth>=30?16:10;
    c.drawImage(tiles.art.get('flowers'),305-size/2,199-size,size,size);
    label(c,'Secret Base   ·   '+Math.floor(minutes/60)+' h   ·   '+Math.min(count,prizes.length)+'/'+prizes.length+' sets',10,192);
  }
  function printOptions(modal,entry,onChange){
    const settings={},drawer=el('details',null,'map-print'),form=el('fieldset');
    drawer.append(el('summary','Map options'),form);
    modal.append(drawer);
    const atlas=P.TrailAtlas,closed=atlas.loop(entry),lineControls=[];
    function updateControls(){
      for(const field of lineControls)field.disabled=closed&&!settings.showLoop;
      if(form.elements.particles)form.elements.particles.disabled=!settings.weather;
    }
    function setting(key,title,values,initial){
      const label=el('label',title),field=el(values?'select':'input');
      if(values){
        for(const [text,value] of values)field.add(new Option(text,value));
        field.value=initial;
      }else{
        field.type='checkbox';field.checked=initial;
      }
      settings[key]=initial;
      field.name=key;
      if(key==='sky')label.classList.add('map-section');
      if(['dots','line','count'].includes(key))lineControls.push(field);
      field.onchange=()=>{
        settings[key]=values?field.value:field.checked;
        updateControls();
        onChange();
      };
      label.append(field);form.append(label);
    }
    setting('line','Line',[['Ribbon','ribbon'],['Dashes','dash'],['Dots','dots'],['Ink','ink']],'dots');
    setting('color','Route color',Object.entries(atlas.colors),atlas.colors.Poppy);
    if(closed&&entry.points.length>2)setting('showLoop','Show recorded loop',null,false);
    setting('count','Checkpoint count',null,false);
    setting('dots','Checkpoint dots',null,false);
    const skies=entry.skies?.length?entry.skies:entry.scene?[entry.scene]:[];
    if(skies.length){
      const title=s=>String(s||'').replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
      const options=skies.map((sky,i)=>[[title(atlas.condition(sky)),title(sky.time)].filter(Boolean).join(' · '),i]);
      if(options.length>1)setting('sky','Along the trail',options,0);
      else form.append(el('strong',options[0][0],'map-section'));
      setting('weather','Filter',null,true);
      setting('particles','Particles',null,true);
    }
    function slider(key,title,initial){
      const label=el('label',title),field=el('input'),value=el('span',initial+'%','map-value');
      field.type='range';field.min=0;field.max=100;field.value=settings[key]=initial;
      field.setAttribute('aria-label',title);
      field.oninput=()=>{value.textContent=field.value+'%'};
      field.onchange=()=>{settings[key]=Number(field.value);onChange()};
      label.append(value,field);form.append(label);
    }
    slider('grain','Texture',30);
    slider('saturation','Saturation',65);
    const picks=entry.sightings.map(()=>true);
    if(picks.length)form.append(el('strong','Discoveries to show','map-section'));
    entry.sightings.forEach((m,i)=>{
      const label=el('label',null,'map-choice'),box=el('input'),icon=el('img');
      box.type='checkbox';box.checked=true;
      icon.src=P.Data.getFallbackSpriteUrl(m.id,m.shiny,m.form);icon.alt='';
      const name=P.Data.SPECIES_BY_ID[m.id]?.name||'#'+m.id;
      label.append(box,icon,el('span',(m.shiny?'★ ':'')+name));form.append(label);
      box.onchange=()=>{picks[i]=box.checked;onChange()};
    });
    updateControls();
    // Keep the original checkpoint indices and journal intact when hiding sightings.
    function selected(){
      return {...entry,scene:skies[settings.sky||0],sightings:entry.sightings.filter((_,i)=>picks[i])};
    }
    return {settings,form,selected};
  }
  function paintCatch(c,img,r){
    const temp=canvas(img.naturalWidth,img.naturalHeight),tc=temp.getContext('2d');
    tc.drawImage(img,0,0);
    const {l,t,w,h}=bounds(tc);
    if(!w||!h)throw Error('Empty catch sprite');
    // Identical to the studio. Frame by size class and label the actual specimen.
    // Unexpected catches (including a disguised Ditto) fall back to a hand-sized grip.
    const variant=r.size||fishingSize(r.id,r.height);
    const [x,y,angle,span]=P.FishingPoses?.[r.id]?.[variant]||[191,160,0,95];
    const k=span/Math.max(w,h);
    c.save();
    c.translate(x,y);c.rotate(angle*Math.PI/180);
    c.drawImage(temp,l,t,w,h,-w*k/2,-h*k/2,w*k,h*k);
    c.restore();
  }
  // Render at the art's native resolution so particles stay on the same pixel grid.
  function catchBackground(c,scene,r){
    const sky=r.scene;
    if(!sky){c.drawImage(scene,0,0);return}
    const {time,weather}=sky;
    const layer=canvas(scene.naturalWidth,scene.naturalHeight),g=layer.getContext('2d');
    const {width:w,height:h}=layer;
    g.drawImage(scene,0,0);
    const wash=(top,horizon,bottom)=>{
      const grad=g.createLinearGradient(0,0,0,h);
      grad.addColorStop(0,top);grad.addColorStop(.43,horizon);grad.addColorStop(1,bottom);
      g.fillStyle=grad;g.fillRect(0,0,w,h);
    };
    // Tint the sky and its reflection, leaving the trainer, fish and hands untouched.
    if(time==='dawn')wash('#8375b79c','#ffaf697d','#f68b6638');
    if(time==='dusk')wash('#522882c9','#ff6c35ac','#69224c80');
    if(time==='night')wash('#071338fa','#243972d4','#0c1832bc');
    const rain=weather==='rain'||weather==='storm'||sky.monsoon;
    const fog=weather==='fog'||sky.fog;
    const gray=weather==='cloudy'||weather==='snow';
    if(weather==='partly_cloudy')wash('#54759a4d','#8daca022','#6072a51c');
    if(gray)wash('#45516f9e','#999dad69','#5156734d');
    if(rain)wash('#0e1b39c8','#4155837b','#2c3f6060');
    if(weather==='storm')wash('#090f2daa','#36335052','#15254155');
    if(fog)wash('#8ba5b87a',time==='night'?'#849bb0a0':'#e6f2eff0','#bdd2d428');
    if(sky.dust)wash('#ac602078','#f8bc6b92','#78381735');
    // A saved catch has the same flecks and ripples on every reprint.
    let seed=r.id*8191+Math.round(r.height*1000);
    const roll=n=>Math.floor(((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*n);
    const dot=(x,y,width,height,color)=>paint(g,x,y,width,height,color);
    if(time==='night'&&!rain&&!fog&&!gray&&!sky.dust){
      for(let i=0;i<(weather==='partly_cloudy'?25:70);i++){
        const x=roll(w),y=roll(83);
        dot(x,y,1,1,'#fffad8e0');
        if(i%13===0){dot(x-1,y,3,1,'#c5edffa0');dot(x,y-1,1,3,'#fffbd4a0')}
      }
    }
    if(rain||sky.highWater){
      for(let i=0;i<(sky.highWater?85:36);i++){
        const x=roll(w),y=128+roll(58),span=sky.highWater?12+roll(10):3+roll(6);
        dot(x,y,span,1,'#d6f6ff99');dot(x+2,y-2,span-2,1,'#e6faff66');
      }
    }
    if(rain){
      const strong=sky.monsoon||weather==='storm';
      for(let i=0;i<(strong?260:145);i++){
        const x=roll(w),y=roll(h);
        for(let k=0,n=2+roll(3);k<n;k++)dot(x-k*(strong?2:1),y+k*3,1,3,i%3?'#d5eeff57':'#effaff9e');
      }
    }else if(weather==='snow'){
      for(let i=0;i<195;i++){
        const x=roll(w),y=roll(h),s=1+roll(2);
        dot(x,y,s,s,'#ffffffcf');
        if(i%8===0){dot(x-1,y,4,2,'#f4ffffce');dot(x,y-1,2,4,'#ffffffd9')}
      }
    }else if(fog||weather==='windy'||sky.dust){
      for(let i=0;i<36;i++){
        const x=roll(w),y=roll(146),span=10+roll(34);
        if(fog)dot(x,y+22,span*3,2+roll(5),'#ffffff1c');
        else{
          dot(x,y,span,1,sky.dust?'#ffcb7ac0':'#ffffee9c');
          dot(x+span,y-1,5,1,'#ffffff70');
        }
      }
    }
    c.drawImage(layer,0,0);
  }
  function photoLocation(c,r,left){
    if(!r.scene?.place)return;
    c.save();
    const maxWidth=434-left;
    c.font='18px PokemonBW, sans-serif';
    let name=r.scene.place;
    if(c.measureText(name).width>maxWidth-31){
      const letters=Array.from(name);
      while(letters.length&&c.measureText(letters.join('')+'…').width>maxWidth-31)letters.pop();
      name=letters.join('').trimEnd()+'…';
    }
    const width=Math.ceil(c.measureText(name).width)+31,x=434-width;
    paint(c,x,240,width,28,'#143345e8');
    // A small pixel pin. Text stays in the same game face as the record badge.
    for(const [i,run] of [6,10,10,10,10,10,8,6,4,2].entries())
      paint(c,x+13-run/2,248+i+(i>6?1:0),run,i===6?2:1,'#95e4d7');
    paint(c,x+11,250,4,3,'#143345');
    c.fillStyle='#fffbed';c.fillText(name,x+23,259);
    c.restore();
  }
  async function portrait(c,r,showLocation=true){
    const gender=r.gender==='girl'?'girl':'boy';
    const layer=id=>image('assets/fishing-keepsakes/'+id+'.png?v=hands3');
    const [scene,person,hands,fish]=await Promise.all([
      layer('scene-base'),layer(gender),layer(gender+'-hands'),sprite(r.id,r.shiny)
    ]);
    if(!scene||!person||!hands||!fish)throw Error('Missing catch artwork');
    catchBackground(c,scene,r);
    c.drawImage(person,0,0);
    paintCatch(c,fish,r);
    c.drawImage(hands,0,0);
    // Keep the photographer's original frame, with the record on the pier.
    await document.fonts?.load('19px PokemonBW');
    c.save();
    c.font='19px PokemonBW, sans-serif';
    const caption=(r.shiny?'★ ':'')+P.Data.SPECIES_BY_ID[r.id].name+'  ·  '+r.height.toFixed(2)+' m';
    const detail=(r.record?'New record!  ·  ':'')+r.date;
    const nameWidth=c.measureText(caption).width;
    c.font='16px PokemonBW, sans-serif';
    const width=Math.ceil(Math.max(nameWidth,c.measureText(detail).width))+20;
    c.font='19px PokemonBW, sans-serif';
    paint(c,10,225,width,43,'#143345e8');
    paint(c,10,225,3,43,r.record?'#ffcc65':'#95dcd4');
    c.fillStyle='#fffbed';c.fillText(caption,21,244);
    c.fillStyle=r.record?'#ffdc82':'#b7ecea';c.font='16px PokemonBW, sans-serif';c.fillText(detail,21,261);
    c.restore();
    if(showLocation)photoLocation(c,r,18+width);
  }
  function view(r,state,startEditing=false,takePhoto=false){
    const modal=el('dialog',null,'adventure-dialog'),pic=r.kind==='fish'?canvas(1332,834):r.kind==='trail'?canvas(960,720):canvas(960,600),ctx=pic.getContext('2d');
    const save=el('a','Save PNG','primary-btn'),close=el('button','Close','primary-btn');
    let includePlace;
    if(r.kind==='fish'){
      modal.classList.add('fish-photo');
      modal.setAttribute('aria-label','Fishing photo · '+P.Data.SPECIES_BY_ID[r.id].name);
      pic.setAttribute('aria-label',P.Data.SPECIES_BY_ID[r.id].name+' · '+r.height.toFixed(2)+' m');
    }
    if(r.origin)modal.append(el('small','Map data © OpenStreetMap contributors · OpenFreeMap'));
    modal.append(pic);
    const print=r.kind==='trail'?printOptions(modal,r,()=>redraw()):null;
    const place=r.kind==='trail'?r.place:r.scene?.place;
    if(place){
      const choice=el('label',null,'fish-place');
      includePlace=el('input');includePlace.type='checkbox';includePlace.checked=true;
      includePlace.onchange=()=>{save.hidden=true;includePlace.disabled=true;redraw()};
      choice.append(includePlace,el('span','Show location · '+place));
      modal.append(choice);
    }
    modal.append(save,close);close.onclick=()=>modal.close();save.hidden=true;
    modal.onclose=()=>modal.remove();document.body.append(modal);modal.showModal();
    if(takePhoto)P.PrintMotion.flash();
    if(print)pic.style.visibility='hidden';
    ctx.scale(3,3);ctx.imageSmoothingEnabled=false;
    let version=0;
    const edit=el('button','Decorate','primary-btn');
    const error=el('p');modal.append(error);error.hidden=true;
    function waitForPrint(waiting){
      if(!print)return;
      print.form.disabled=waiting;
      if(includePlace)includePlace.disabled=waiting;
      save.hidden=waiting;
    }
    function redraw(draft){
      const v=++version;
      waitForPrint(true);error.hidden=true;
      const draw=r.kind==='fish'?portrait(ctx,r,includePlace?.checked):print?P.TrailAtlas.draw(print.selected(),includePlace?.checked,print.settings):gardenPic(ctx,state,0,draft);
      draw.then(result=>{
        if(!modal.open||v!==version||draft)return;
        if(print){
          ctx.drawImage(result,0,0,320,240);waitForPrint(false);
          if(pic.style.visibility==='hidden'){pic.style.visibility='';P.PrintMotion.slide(pic)}
          const wanted=print.selected().sightings.length;
          if(result.drawn<wanted){
            error.hidden=false;error.textContent=result.drawn+' of '+wanted+' discoveries fit. Try selecting fewer Pokémon.';
          }
        }
        if(includePlace)includePlace.disabled=false;
        save.href=pic.toDataURL('image/png');save.download=(r.kind==='fish'?'fishing-'+P.Data.SPECIES_BY_ID[r.id].name+'-'+r.height.toFixed(2)+'m':r.kind)+'-'+r.date+'.png';save.hidden=false;
        if(r.kind==='garden'){
          edit.disabled=false;
          if(startEditing){startEditing=false;edit.click()}
        }
      }).catch(()=>{
        if(!modal.open||v!==version)return;
        waitForPrint(false);save.hidden=true;
        error.hidden=false;error.textContent='Couldn’t load this keepsake. Check your connection and reopen it.';
      });
    }
    if(r.kind==='garden'){
      modal.classList.add('room');modal.insertBefore(edit,save);edit.disabled=true;
      edit.onclick=()=>editRoom(modal,pic,state,redraw);
    }
    redraw();
  }
  function maps(s){
    const a=catalog(s);
    return [...a.recent.filter(r=>r.points),...(a.atlas||[])];
  }
  function exploration(s,host,onClear){
    const drawer=el('details',null,'eco-fold exploration-atlas');
    const entries=maps(s),groups=new Map();
    for(const r of entries){
      const key=r.place||'Local walks';
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(r);
    }
    drawer.append(el('summary','Exploration atlas · '+entries.length+(entries.length===1?' map':' maps')));
    const label=el('label'),toggle=el('input');
    toggle.type='checkbox';toggle.checked=s.autoWalks!==false;
    toggle.onchange=()=>{
      if(toggle.checked)s.autoWalks=true;
      else P.Walks.disable(s);
      P.Storage.save(s);
    };
    label.append(toggle,' Map my walks while I play');
    drawer.append(label,el('p','PokéNav picks one walk from yesterday. Walk for at least 15 minutes and 1 km with GPS. Turning this off clears pending routes. The latest 48 maps stay in your save.'));
    for(const [name,rows] of groups){
      const section=el('details',null,'eco-fold'),ids=new Set(rows.flatMap(r=>r.sightings.map(m=>m.id)));
      section.append(el('summary',name+' · '+rows.length+(rows.length===1?' visit · ':' visits · ')+ids.size+' species'));
      for(const r of rows){
        const row=el('button', [r.date,r.season?.replace(/^./,c=>c.toUpperCase()),r.walkId?'Walk':'Hike',(r.meters/1000).toFixed(2)+' km  ›'].filter(Boolean).join(' · '),'journal-entry');
        const list=r.sightings.map(m=>(m.shiny?'★ ':'')+(P.Data.SPECIES_BY_ID[m.id]?.name||'#'+m.id)+(m.caught?' (caught)':''));
        if(list.length)row.append(el('small',list.join(' · ')));
        row.onclick=()=>view(r,s);
        section.append(row);
      }
      drawer.append(section);
    }
    if(entries.length){
      const clear=el('button','Clear saved maps');
      clear.onclick=()=>{
        if(!confirm('Remove all routes from the atlas and journal? Exported pictures will stay on your device.'))return;
        const a=catalog(s);
        a.atlas=[];a.recent=a.recent.filter(r=>!r.points);
        P.Storage.save(s);
        if(onClear)onClear();
        else {host.replaceChildren();journal(s,host)}
      };
      drawer.append(clear);
    }
    host.append(drawer);
  }
  function journal(s,host,onClear){
    const book=catalog(s);
    function group(title,rows){
      const section=el('details',null,'eco-fold');
      section.append(el('summary',title));host.append(section);
      if(!rows.length)section.append(el('p','Your discoveries will appear here.'));
      for(const r of rows){
        const info=r.kind==='fish'?P.Data.SPECIES_BY_ID[r.id].name+' · '+r.height.toFixed(2)+' m'+(r.shiny?' ★':'')+(r.scene?.place?' · '+r.scene.place:''):
          r.kind==='trail'?(r.walkId?'Walk · ':'Trail · ')+(r.meters/1000).toFixed(2)+' km':r.note;
        const page=r.kind==='fish'||r.points;
        const row=el(page?'button':'p',r.date+' · '+info+(page?'  ›':''),'journal-entry');
        if(page)row.onclick=()=>view(r,s);section.append(row);
      }
    }
    if(s.baseGarden||s.gardenBlooms||s.idleUnlocks?.includes('garden')||s.devMode){
      const open=el('button','Visit Secret Base','primary-btn');open.onclick=()=>view({kind:'garden',date:day()},s);host.append(open);
      const list=prizes.slice(0,Math.floor((s.baseGarden?.minutes??(s.gardenBlooms||0)*120)/240));
      const decor=el('details',null,'eco-fold');
      decor.append(el('summary','Decoration sets · '+list.length+'/'+prizes.length),el('p',list.join(' · ')||'Your first decoration arrives after 4 hours away.'));
      host.append(decor);
    }
    exploration(s,host,onClear);
    group('Fishing records',Object.values(book.records).sort((a,b)=>b.height-a.height));
    group('Adventure journal',book.recent);
    const partner=P.Storage.partner(s);
    if(partner?.playground?.garden?.length)group('Secret Base memories · '+(partner.nickname||P.Data.SPECIES_BY_ID[partner.speciesId].name),partner.playground.garden);
  }
  P.Adventure={catchScene,maps,rememberSky,company,fish,fishingSize,portrait,hike,garden,journal,view,gardenPic};
})(window.PokeEco);
