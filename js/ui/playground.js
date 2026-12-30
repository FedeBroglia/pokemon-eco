// The live map owns the ground. This layer only draws the partner, toy and reactions.
(function(P){
  'use strict';
  const rules=P.PartnerPlay;
  const {performance,requestAnimationFrame,cancelAnimationFrame}=P.clock||window;
  const ease=t=>t*t*(3-2*t);
  const range=(a,b)=>mix(a,b,Math.random());
  function temperament(nature){
    const group=({
      lively:['Jolly','Hasty','Naive','Brave','Adamant','Rash'],
      quiet:['Timid','Bashful','Gentle','Careful','Calm','Modest'],
      sleepy:['Relaxed','Lax','Quiet','Docile','Mild'],
      curious:['Impish','Bold','Sassy','Naughty','Quirky']
    });
    const kind=Object.keys(group).find(key=>group[key].includes(nature))||'steady';
    const [pace,rest,sniff,hop]={
      lively:[.83,.05,.35,.38],quiet:[1.18,.16,.26,.08],
      sleepy:[1.32,.38,.24,.08],curious:[.96,.07,.62,.14],steady:[1,.14,.32,.19]
    }[kind];
    return {pace,rest,sniff,hop};
  }
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const image=url=>Object.assign(new Image(),{src:url,alt:''});
  const heartURL='assets/field/heart.png';
  function open(options){
    if(document.getElementById('playground'))return;
    const {mon,name,cry,close,save,food,feed,preview,map,scene,point,fieldId=mon.speciesId}=options;
    const root=document.createElement('dialog');
    root.id='playground';
    root.setAttribute('aria-label','Partner Playground');
    root.innerHTML=`
      <canvas class="pg-field" aria-label="Pet your partner or tap a nearby visitor"></canvas>
      <button class="pg-exit"></button>
      <button class="pg-gift" aria-label="Take the present" hidden><img alt="" src="assets/playground/gift.svg"></button>
      <span class="pg-snooze" hidden>Zzz</span>
      <button class="pg-wish" hidden></button>
      <div class="pg-panel">
        <section class="pg-tray" hidden></section>
        <div class="pg-note" role="status"></div>
        <div class="pg-tools">
          <button data-act="fetch"><i class="pg-toy"></i>Fetch</button>
          <button data-act="eat"><img src="assets/items/razz_berry.png" alt="">Treat</button>
          <button data-act="spin"><svg viewBox="0 0 24 24"><path d="M20 8a9 9 0 1 0 0 9M20 3v6h-6"/></svg>Spin</button>
          <button data-act="journal"><svg viewBox="0 0 24 24"><path d="M4 3h16v18H4zM8 3v18M11 8h6M11 12h4"/></svg>Diary</button>
          <button data-act="photo"><svg viewBox="0 0 24 24"><path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/></svg>Photo</button>
        </div>
      </div>`;
    const el=q=>root.querySelector(q),canvas=el('canvas');
    // A modal always paints above the map. Keep its hit surface transparent.
    // The partner itself lives beside the other depth-sorted field markers.
    const layer=map?.getCanvasContainer();
    const actor=layer?document.createElement('canvas'):canvas;
    if(layer){actor.className='pg-actor';layer.append(actor)}
    const tuft=new Image();
    if(layer)tuft.src=getComputedStyle(document.documentElement).getPropertyValue('--grass-tuft').trim().slice(4,-1).replace(/["']/g,'');
    const c=actor.getContext('2d');
    const sprite=Object.assign(document.createElement('canvas'),{width:160,height:200});
    const heart=new Image(),backdrop=preview?P.practiceBackdrop(options.blooms):null;
    // Tint the white field glyph so it stands out against bright ground.
    const pink=Object.assign(document.createElement('canvas'),{width:24,height:24});
    heart.onload=()=>{
      const ink=pink.getContext('2d');ink.imageSmoothingEnabled=false;
      ink.drawImage(heart,0,0,24,24);ink.globalCompositeOperation='source-atop';
      ink.fillStyle='rgba(255,62,108,.81)';ink.fillRect(0,0,24,24);
    };
    heart.src=heartURL;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const resting=mon.hp===0,memories=mon.playground??={},particles=[];
    const wish=el('.pg-wish'),tray=el('.pg-tray'),exit=el('.pg-exit');
    const say=text=>el('.pg-note').textContent=text;
    const toys=[...new Map((options.toys||[]).filter(t=>t?.name&&t.icon).map(t=>[t.name,t])).values()];
    const greeting=resting?name+' is resting. Try a gentle pat.':toys.length?'Stroke '+name+' or tap the ground to play fetch.':'Stroke '+name+' or say hello to a visitor.';
    if(!toys.length)el('[data-act=fetch]').remove();
    else el('.pg-toy').replaceWith(image(toys[0].icon));
    for(const t of toys)if(t.icon)t.img=image(t.icon);
    const field=options.field,personality=temperament(mon.nature);
    const parcel=el('.pg-gift'),snooze=el('.pg-snooze');
    let sleeping=!!options.asleep&&!resting,nudges=0,nudgeAt=-Infinity,awakeAt=performance.now();
    let freeAt=awakeAt,ambient,baseHeading=options.heading??Math.PI;
    let reaction,delay=0,pivot,flightAnim,offerUntil=0;
    const patches=[];
    const reward=(activity,patch)=>{
      const result=field?.reward(activity,memories,patch);
      if(result)say(result.startsWith('+')?el('.pg-note').textContent+'  '+result:result);
    };
    const holding=()=>!!field?.holding();
    const hint=()=>holding()?'Tap '+name+' to open your present.':sleeping?'Nudge '+name+' twice to wake up.':greeting;
    let selected=toys[0],gesture,target,delivery,photoId=0,flight,returning;
    canvas.tabIndex=0;
    canvas.onkeydown=e=>{
      if((e.key==='Enter'||e.key===' ')&&ready&&mode==='idle'){e.preventDefault();pet()}
    };
    const tools=[...root.querySelectorAll('[data-act]')];
    const startScale=options.marker?.getElement()?.querySelector('canvas')?.getBoundingClientRect().width/160||.55;
    let w,h,bounds,zoom,hit,raf,last=-100,ready=false,armed=false,stroke,foodImg,goal,visitPath,leg;
    let mode='idle',started=0,lift=0,lastStroke=0,want='pet',showAt=0,granted=false;
    const entered=performance.now();
    exit.textContent=preview?'Switch':'×';
    exit.setAttribute('aria-label',preview?'Switch partner':'Back to map');
    exit.onclick=()=>root.close();
    say(hint());
    function sync(){
      for(const btn of tools){
        const key=btn.dataset.act;
        btn.disabled=key!=='photo'&&key!=='journal'&&(!ready||mode!=='idle'||resting||sleeping||holding());
        btn.setAttribute('aria-pressed',String((key==='fetch'&&armed)||tray.dataset.action===key));
      }
      if(mode!=='idle'||armed||!tray.hidden||sleeping||holding())wish.hidden=true;
    }
    const place=options.place;
    if(place){
      const visits=memories.visits??=[];
      let here=visits.find(v=>v.place===place);
      if(!here){here={place,count:0};visits.push(here)}
      if(here.day!==P.Storage.getTodayKey()){
        here.day=P.Storage.getTodayKey();here.count++;
        visits.sort((a,b)=>b.count-a.count);visits.splice(16);save();
      }
    }
    function journal(){
      sheet('journal',name+'’s memories');
      const lines=[];
      if(memories.visits?.length)lines.push('Favorite play spot · '+memories.visits[0].place);
      if(memories.longestHike)lines.push('Longest hike · '+(memories.longestHike/1000).toFixed(2)+' km');
      for(const [leader,date] of Object.entries(memories.wins||{}))lines.push('Beat '+leader+' together · '+date);
      for(const m of memories.met||[])lines.push('Met '+m.species+' · '+m.place+' · '+m.day);
      for(const gift of options.owner?.souvenirs||[]){
        if(gift.foundByUid===mon.uid)lines.push('Found '+gift.name+' · '+gift.area+' · '+gift.date);
      }
      for(const visit of memories.garden||[])lines.push(visit.note+' · '+visit.date);
      for(const text of lines.length?lines:['Go exploring together to make memories.']){
        const row=document.createElement('div');row.textContent=text;tray.append(row);
      }
    }
    function remember(key){
      mon.playground=memories;
      memories[key]=(memories[key]||0)+1;
      save();
    }
    function requestNext(previous){
      const choices=['pet','spin'];
      if(toys.length)choices.push('fetch');
      if(!resting&&food().some(i=>i.available))choices.push('eat');
      const next=choices.filter(x=>x!==previous);
      want=resting?'pet':next[Math.floor(Math.random()*next.length)];
      const action=el('[data-act="'+want+'"]');
      wish.replaceChildren(want==='pet'?pink:action.firstElementChild.cloneNode(true));
      wish.setAttribute('aria-label',name+' wants '+({pet:'a pat',fetch:'to play fetch',spin:'to spin',eat:'a treat'})[want]);
      showAt=performance.now()+range(6900,11500);
      offerUntil=showAt+4800;
      freeAt=performance.now()+range(13500,26000)*personality.pace;
    }
    function reset(){
      armed=false;photoId++;
      tray.hidden=true;tray.replaceChildren();delete tray.dataset.action;
      say(hint());sync();
    }
    function sheet(key,title){
      reset();tray.hidden=false;tray.dataset.action=key;
      const label=document.createElement('strong'),back=document.createElement('button');
      label.textContent=title;back.textContent='×';back.setAttribute('aria-label','Dismiss');back.onclick=reset;
      tray.append(label,back);sync();
    }
    function act(key,text,pitch){
      settleIdle();
      reset();started=performance.now();mode=key;
      delay=['visit','fetch','spin'].includes(key)?range(320,710)*personality.pace:0;
      granted=key===want&&started>=showAt;
      say(text);sync();
      if(pitch&&!resting)cry(pitch);
    }
    function sparkle(x,y,count){
      if(reduced)return;
      for(let i=0;i<count;i++){
        if(particles.length>=28)particles.shift();
        particles.push({x,y,dx:Math.random()*94-47,dy:40+Math.random()*65,
          born:performance.now(),heart:i%3===0});
      }
    }
    function nudge(){
      const now=performance.now();
      if(now-nudgeAt<220)return;
      if(now-nudgeAt>6000)nudges=0;
      nudgeAt=now;
      if(++nudges<2){say(name+' stirs. One more gentle nudge…');return}
      sleeping=false;options.sleep?.(false);awakeAt=now;nudges=0;
      act('wake',name+' wakes up and stretches!',.89);
    }
    function receive(){
      if(mode!=='idle'||!holding())return;
      const text=field.claim();
      if(!text)return;
      parcel.hidden=true;act('gift',text,1.12);sparkle(hit.x,hit.y-hit.height,12);
    }
    parcel.onclick=receive;
    function pet(x=hit.x,y=hit.y-hit.height*.62){
      if(holding())return receive();
      if(sleeping)return nudge();
      if(mode==='idle'){
        act('pet',resting?name+' settles in.':name+' leans into your hand.',.94);
        if(!resting){remember('pats');P.SoundFx?.playEffect('stroke',.24)}
      }
      lastStroke=performance.now();
      sparkle(x,y,5);
    }
    function arm(t){
      reset();selected=t;armed=true;
      say('Tap the ground to throw the '+t.name.toLowerCase()+'.');sync();
    }
    function pickToy(){
      sheet('fetch','Play fetch');
      for(const t of toys){
        const btn=document.createElement('button');
        btn.append(t.img.cloneNode(),t.name);
        btn.onclick=()=>arm(t);
        tray.append(btn);
      }
      say('Your partner will bring it back.');
    }
    function toss(x,y){
      if(!selected)return;
      settleIdle();
      goal=ground(x,y);
      if(map&&rules.distance(anchor,goal)>28)return say('Try a little closer so '+name+' can reach it.');
      if(!reachable(goal))return blocked();
      // Ballistic flight in seconds, with a different coefficient of restitution
      // for the soft ball, the branch and the harder keepsakes.
      const range=Math.hypot(x-hit.x,y-hit.y);
      const air=clamp(.48+range*.00072,.48,.92);
      const rebound=selected.icon.includes('branch')?.13:.24;
      const span=air*(1+rebound+rebound**2+rebound**3);
      flight={air,span,rebound};
      leg=Math.max(1000*span+180,map?rules.duration(rules.distance(anchor,goal)):1300+range*5);
      returning=null;target=null;delivery=null;
      act('fetch','Go get it, '+name+'!',1.05);
    }
    function visit(other){
      settleIdle();
      const reason=field.check(other);
      if(reason)return say(reason);
      reaction=null;target=other;returning=null;delivery=null;
      goal=[other.lon,other.lat];
      const metres=rules.distance(anchor,goal);
      if(metres>(other.encounter?70:35))return say('That’s a bit far for '+name+'.');
      if(field.water(goal)!==swimming)return blocked();
      const gap=other.encounter||field.trainer(other)?5:other.kind==='item_ball'?2.6:4;
      const stopAt=rules.approach(anchor,goal,map.getBearing(),gap,reachable);
      if(!stopAt)return blocked();
      visitPath={other,face:goal,dest:stopAt};
      leg=rules.duration(rules.distance(anchor,stopAt));
      act('visit',other.encounter||field.trainer(other)?name+' goes to say hello.':name+' takes a closer look.',1.02);
    }
    function projectile(age,home,dest){
      const {air,span,rebound}=flight;
      const sec=age/1000;
      let t=sec,period=air;
      for(let i=0;i<3&&t>period;i++){t-=period;period*=rebound}
      // Height = v0*t - g*t²/2 with v0 chosen for this flight time.
      const z=4.905*t*Math.max(0,period-t);
      const u=clamp(sec/span);
      const distance=1-(1-u)**1.55;
      const startY=h-100;
      const perspective=clamp(1+(dest.y-startY)/h,.36,1.15);
      const progress=distance/(distance+perspective*(1-distance));
      const x=mix(home.x,dest.x,progress),ground=mix(startY,dest.y,progress);
      const size=mix(1.42,clamp(1+(dest.y-home.y)/h,.45,1.22),progress);
      const high=z*Math.min(h*.22,180)*size;
      c.fillStyle='rgba(17,39,50,'+(.28/(1+z*3))+')';
      c.beginPath();c.ellipse(x,ground,13*size,4*size,0,0,2*Math.PI);c.fill();
      return {x,y:ground-11*size-high,ground,size,spin:u*11};
    }
    function treats(){
      sheet('eat','Choose a treat');
      const items=food();
      for(const item of items){
        const btn=document.createElement('button'),im=image(item.icon);
        btn.disabled=!item.available;
        btn.append(im,item.label+' ×'+item.qty);
        btn.onclick=()=>{
          if(!root.open||mode!=='idle'||!feed(item.id)){reset();return say('No more treats for now.')}
          foodImg=im;act('eat',name+' enjoyed the '+item.label+'!',1.10);
          memories.treats??={};memories.treats[item.id]=(memories.treats[item.id]||0)+1;
          remember('snacks');
        };
        tray.append(btn);
      }
      const note=document.createElement('small');
      note.textContent=items.length?options.remaining():'Look for berries on trees or at the Mart.';
      tray.append(note);
    }
    function photo(){
      // Snapshot the exact press frame. The map must be copied in its next
      // render callback since WebGL does not preserve the drawing buffer.
      const id=++photoId;
      const freeze=document.createElement('canvas'),pic=document.createElement('canvas');
      freeze.width=pic.width=w;freeze.height=pic.height=h;
      const ctx=pic.getContext('2d'),fg=freeze.getContext('2d');
      fg.imageSmoothingEnabled=false;
      if(map){
        const sky=getComputedStyle(document.querySelector('#sky-backdrop'));
        const gradient=ctx.createLinearGradient(0,0,0,h);
        for(const [stop,key] of [[0,'top'],[.48,'mid'],[1,'low']]){
          ctx.fillStyle=sky.getPropertyValue('--sky-'+key).trim()||'#9cdefb';
          gradient.addColorStop(stop,ctx.fillStyle);
        }
        ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
        const drawNode=node=>{
          if(!node.width||!node.height||node.tagName==='IMG'&&!node.naturalWidth)return;
          const rect=node.getBoundingClientRect();
          if(!rect.width||!rect.height||rect.right<0||rect.bottom<0||rect.left>w||rect.top>h)return;
          const style=getComputedStyle(node);
          if(style.visibility==='hidden')return;
          fg.globalAlpha=Number(style.opacity)*Number(getComputedStyle(node.parentElement).opacity);
          fg.drawImage(node,rect.left,rect.top,rect.width,rect.height);fg.globalAlpha=1;
        };
        document.querySelectorAll('#sky-horizon canvas, .sky-celestial-canvas').forEach(drawNode);
        const markers=[actor,...map.getContainer().querySelectorAll('.maplibregl-marker:not(.pg-original),.pg-patch')];
        markers.sort((a,b)=>Number(a.style.zIndex)-Number(b.style.zIndex));
        for(const marker of markers){
          if(marker===actor){fg.drawImage(actor,0,0);continue}
          if(tuft.naturalWidth&&marker.matches('.pg-patch,.maplibregl-marker:has(.nest-patch)')){
            const r=(marker.querySelector('.nest-patch')||marker).getBoundingClientRect();
            if(r.width&&r.height)fg.drawImage(tuft,r.left,r.top,r.width,r.height);
          }
          marker.querySelectorAll('img,canvas').forEach(drawNode);
        }
      }
      else fg.drawImage(canvas,0,0);
      function capture(){
        if(!root.open||photoId!==id)return;
        try{
          if(map){
            const ground=map.getCanvas();
            ctx.save();
            ctx.filter=getComputedStyle(ground).filter||'none';
            ctx.drawImage(ground,0,0,pic.width,pic.height);
            ctx.restore();
            // WebGL snapshots omit the CSS layers used by the field.
            for(const id of ['weather-palette-shader','elevation-tint-overlay']){
              const layer=document.getElementById(id);
              if(!layer)continue;
              const css=getComputedStyle(layer),colors=css.backgroundImage.match(/rgba?\([^)]+\)/g);
              if(!colors||!Number(css.opacity))continue;
              ctx.save();
              ctx.globalAlpha=Number(css.opacity);
              ctx.globalCompositeOperation=css.mixBlendMode==='normal'?'source-over':css.mixBlendMode;
              const shade=ctx.createLinearGradient(0,0,0,pic.height);
              colors.forEach((color,i)=>shade.addColorStop(i/Math.max(1,colors.length-1),color));
              ctx.fillStyle=shade;ctx.fillRect(0,0,pic.width,pic.height);ctx.restore();
            }
          }
          ctx.drawImage(freeze,0,0);
          const link=document.createElement('a');
          link.href=pic.toDataURL('image/png');link.download=name+'-play.png';
          link.textContent='Save PNG';
          sheet('photo','Field photo');
          const original=document.createElement('canvas');
          original.width=pic.width;original.height=pic.height;
          original.getContext('2d').drawImage(pic,0,0);
          const details=[],owner=options.owner;
          let gold=false,drag;
          const stickers=[];
          function previewPhoto(exportPNG=true){
            ctx.drawImage(original,0,0);
            for(const {img,x,y} of stickers){
              const size=pic.width*.15;
              ctx.drawImage(img,x-size/2,y-size/2,size,size);
            }
            const label=details.filter(d=>d.input.checked).map(d=>d.text).join('  ·  ');
            const unit=pic.width/360;
            if(label){
              ctx.fillStyle='#0a2338bc';ctx.fillRect(0,pic.height-39*unit,pic.width,39*unit);
              ctx.fillStyle='white';ctx.textAlign='center';ctx.font=19*unit+'px PokemonBW, Garden, sans-serif';
              ctx.fillText(label,pic.width/2,pic.height-15*unit,pic.width-32*unit);
            }
            if(gold){
              ctx.strokeStyle='#f7c961';ctx.lineWidth=12*unit;ctx.strokeRect(0,0,pic.width,pic.height);
              ctx.fillStyle='#fff3b3';
              for(const x of [13*unit,pic.width-13*unit])for(const y of [13*unit,pic.height-13*unit]){
                ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillRect(-5*unit,-5*unit,10*unit,10*unit);ctx.restore();
              }
            }
            if(exportPNG)link.href=pic.toDataURL('image/png');
          }
          tray.append(pic);
          if(toys.length){
            const picker=document.createElement('div'),undo=document.createElement('button');
            picker.className='pg-stickers';undo.textContent='Undo sticker';
            undo.onclick=()=>{stickers.pop();previewPhoto()};
            picker.append(undo);
            for(const toy of toys){
              const add=document.createElement('button'),img=new Image();
              add.title=img.alt=toy.name;img.src=toy.icon;img.width=26;
              add.append(img);picker.append(add);
              add.onclick=()=>{
                if(!img.naturalWidth)return;
                stickers.push({img,x:pic.width/2,y:pic.height/2});previewPhoto();
                say('Drag your keepsake anywhere on the photo.');
              };
            }
            tray.append(picker);
            function position(e){
              const box=pic.getBoundingClientRect(),scale=Math.min(box.width/pic.width,box.height/pic.height);
              return {x:(e.clientX-box.left-box.width/2)/scale+pic.width/2,y:(e.clientY-box.top-box.height/2)/scale+pic.height/2};
            }
            pic.style.touchAction='none';
            pic.onpointerdown=e=>{
              const {x,y}=position(e);
              drag=stickers.slice().reverse().find(t=>Math.hypot(x-t.x,y-t.y)<.11*pic.width);
              if(drag)pic.setPointerCapture(e.pointerId);
            };
            pic.onpointermove=e=>{
              if(!drag)return;
              const {x,y}=position(e);
              drag.x=Math.max(0,Math.min(pic.width,x));drag.y=Math.max(0,Math.min(pic.height,y));
              previewPhoto(false);
            };
            pic.onlostpointercapture=()=>{drag=null;previewPhoto()};
          }
          for(const [caption,text] of [['Partner',name+' Lv. '+mon.level],['Date',new Date().toLocaleDateString()],['Place',place]]){
            if(!text)continue;
            const input=document.createElement('input'),label=document.createElement('label');
            input.type='checkbox';input.onchange=previewPhoto;label.append(input,caption);tray.append(label);details.push({input,text});
          }
          if(owner){
            const frame=document.createElement('button');
            function caption(){frame.textContent=owner.goldFrame?(gold?'Remove gold frame':'Use gold frame'):'Unlock gold frame · ₽15,000'}
            caption();frame.disabled=!owner.goldFrame&&owner.pokedollars<15000;
            frame.onclick=()=>{
              if(!owner.goldFrame){
                if(owner.pokedollars<15000||!options.valid()||!confirm('Unlock the gold frame for all your partner photos for ₽15,000?'))return;
                owner.pokedollars-=15000;owner.goldFrame=true;save();options.refresh?.();
              }
              gold=!gold;caption();previewPhoto();
            };
            tray.append(frame);
          }
          tray.append(link);
          say('Your photo is ready.');
        }catch{say('Couldn’t take a picture here. Try again.')}
      }
      if(map){map.once('render',capture);map.triggerRepaint()}else capture();
    }
    function choose(key){
      if(key==='journal')return journal();
      if(key==='photo')return photo();
      if(!ready||mode!=='idle'||sleeping||holding())return;
      settleIdle();
      if(tray.dataset.action===key||armed&&key==='fetch')return reset();
      reset();
      if(key==='pet'){say('Stroke '+name+' gently or scratch back and forth.');showAt=performance.now()+3000}
      else if(key==='fetch'&&toys.length>1)pickToy();
      else if(resting)return;
      else if(key==='eat')treats();
      else if(key==='spin')act('spin',name+' twirls around!',1.2);
      else if(selected)arm(selected);
    }
    for(const btn of tools)btn.onclick=()=>choose(btn.dataset.act);
    wish.onclick=()=>choose(want);
    const touching=(x,y)=>Math.abs(x-hit.x)<Math.max(23,hit.width*.57+9)&&y>hit.y-Math.max(30,hit.height+12)&&y<hit.y+14;
    canvas.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      if(!tray.hidden)return reset();
      if(!ready||mode!=='idle')return;
      const {clientX:x,clientY:y}=e;
      const other=field&&!armed&&!sleeping&&!holding()&&!resting?field.hit(x,y):null;
      const above=other&&+other.marker.getElement().style.zIndex>+actor.style.zIndex;
      if(touching(x,y)&&!above){
        stroke=e.pointerId;canvas.setPointerCapture(stroke);
        gesture={x,y,dx:0,dy:0,turned:0,last:performance.now()};
        pet(x,y);
      }else if(!resting&&!sleeping&&!holding()){
        if(y<75||y>el('.pg-panel').getBoundingClientRect().top-10)return;
        if(other)return visit(other);
        if(!armed){
          const patch=patches.find(p=>{const r=p.node.getBoundingClientRect();
            return x>=r.left-6&&x<=r.right+6&&y>=r.top-6&&y<=r.bottom+6});
          if(patch)return sniffGrass(patch);
        }
        if(!selected)return;
        if(field&&y<bounds.top+field.horizon()+28)return say('Aim for the ground below the horizon.');
        if(preview&&y<h*.39)return say('Aim for the grass below the fence.');
        toss(x,y);
      }
    };
    canvas.onpointermove=e=>{
      if(e.pointerId!==stroke||!['pet','scratch'].includes(mode)||!touching(e.clientX,e.clientY))return;
      const now=performance.now(),dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
      if(Math.hypot(dx,dy)<8)return;
      if(now-gesture.last>420)gesture.turned=0;
      else if(dx*gesture.dx+dy*gesture.dy<0)gesture.turned++;
      Object.assign(gesture,{x:e.clientX,y:e.clientY,dx,dy,last:now});
      if(gesture.turned>=2&&mode==='pet'&&!resting){
        mode='scratch';say('That’s the spot! '+name+' loves the scratches.');
        cry(1.14);remember('scratches');P.SoundFx?.playEffect('scratch',.28);
      }
      if(now-lastStroke>65)pet(e.clientX,e.clientY);
    };
    canvas.onlostpointercapture=()=>{stroke=null};
    root.stepBack=()=>{if(!tray.hidden||armed)reset();else root.close()};
    root.oncancel=e=>{e.preventDefault();root.stepBack()};
    function resize(){
      pivot=null;
      bounds=(map?.getContainer()||canvas).getBoundingClientRect();
      w=canvas.width=canvas.clientWidth;h=canvas.height=canvas.clientHeight;
      if(layer){
        actor.width=w;actor.height=h;
        actor.style.left=-bounds.left+'px';actor.style.top=-bounds.top+'px';
      }
      zoom=null;c.imageSmoothingEnabled=false;
    }
    function screen(pt){
      if(!map)return {x:pt[0]*w,y:pt[1]*h};
      const p=map.project(pt);
      return {x:p.x+bounds.left,y:p.y+bounds.top};
    }
    function drawParticles(now){
      for(let i=particles.length-1;i>=0;i--){
        const p=particles[i],t=(now-p.born)/900;
        if(t>=1){particles.splice(i,1);continue}
        const x=Math.round(p.x+p.dx*t),y=Math.round(p.y-p.dy*t);
        c.globalAlpha=clamp((1-t)*2);
        if(p.heart&&heart.naturalWidth)c.drawImage(pink,x-10,y-10,21,21);
        else{
          c.fillStyle=i%2?'#ffda53':'#fffde5';
          c.fillRect(x-5,y-1,11,3);c.fillRect(x-1,y-5,3,11);
        }
      }
      c.globalAlpha=1;
    }
    const center=point||[.5,.58],origin=field?.origin||center;
    let anchor=center,carrying=false;
    function ground(x,y){
      if(!map)return [x/w,y/h];
      const ll=map.unproject([x-bounds.left,y-bounds.top]);
      return [ll.lng,ll.lat];
    }
    function placeGrass(p){
      const pos=map.project(p.dest),style=p.node.style;
      style.left=pos.x+'px';style.top=pos.y+'px';
      const size=P.NestScene.projectedWidth(map,...p.dest,pos,3.4);
      style.width=style.height=size+'px';
      style.zIndex=String(rules.depth(pos.y));
    }
    function plantGrass(home){
      const count=1+Math.floor(Math.random()*4);
      for(let i=0;i<20&&patches.length<count;i++){
        const x=range(w*.1,w*.9),y=range(h*.395,h*.74);
        if(Math.hypot(x-home.x,y-home.y)<72||patches.some(p=>Math.hypot(x-p.x,y-p.y)<85))continue;
        const dest=ground(x,y);
        if(rules.distance(center,dest)>16||rules.distance(origin,dest)>24||!reachable(dest)||
          field.hit(x,y)||field.hit(x,y-36))continue;
        const node=document.createElement('div');
        node.className='pg-patch';
        node.innerHTML='<span></span>';
        if(Math.random()<.5)node.firstChild.style.scale='-1 1';
        layer.append(node);
        const p={x,y,node,dest};
        patches.push(p);placeGrass(p);
        if(!reduced)node.animate([{opacity:0},{opacity:1}],{duration:520});
      }
    }
    function rustle(p,now){
      if(reduced||now<(p.nextBurst||0))return;
      p.nextBurst=now+1150;
      p.node.insertAdjacentHTML('beforeend',P.NestScene.leafBurst);
      const burst=p.node.lastElementChild;
      setTimeout(()=>burst.remove(),1000);
      p.node.firstChild.animate([{rotate:'0deg'},{rotate:'-12deg'},{rotate:'12deg'},{rotate:'0deg'}],{duration:380,iterations:2});
    }
    function sniffGrass(p){
      if(mode!=='idle'||!tray.hidden||sleeping||holding()||resting)return;
      settleIdle();reset();wish.hidden=true;
      // Leave space for the partner's face beside the tuft.
      const pos=screen(p.dest);
      const side=pos.x>w/2?-1:1;
      const beside=ground(pos.x+side*Math.min(48,p.node.offsetWidth*.6),pos.y+4);
      if(swimming||!reachable(p.dest))return blocked();
      startWalk('sniff',rules.distance(origin,beside)<=24&&reachable(beside)?beside:p.dest,performance.now(),p);
      say(name+' follows a scent through the grass…');
    }
    function nap(){
      sleeping=true;nudges=0;options.sleep?.(true);wish.hidden=true;sync();say(hint());
    }
    function settleIdle(){
      if(ambient&&hit){
        anchor=foot;
        if(ambient.kind==='shore'){
          swimming=field.aquatic&&field.water(anchor);nextProbe=0;
        }
      }
      ambient=null;

      freeAt=performance.now()+range(13000,24000)*personality.pace;
    }
    let swimming=false,nextProbe=0,foot=center,lastPan=0,lastVisit;
    function reachable(to){
      return !field||rules.canTravel(anchor,to,swimming,field.water);
    }
    function blocked(){
      say(swimming?'Choose a spot '+name+' can reach in the water.':'Try a spot '+name+' can reach on dry land.');
    }
    function inRange(p){
      const pos=screen(p);
      return rules.distance(origin,p)<=24&&pos.y>=h*.32&&pos.y<=h*.77&&
        (!reduced||pos.x>35&&pos.x<w-35);
    }
    function seekHabitat(now){
      if(!field||now<nextProbe||swimming)return false;
      nextProbe=now+7500;
      const wet=field.water(anchor);
      if(wet===field.aquatic){swimming=wet;return false}
      const shore=rules.findShore(anchor,field.aquatic,field.water,inRange,24);
      if(!shore)return false;
      let dest=shore.far;
      for(let i=1;i<=2;i++){
        const inside=rules.lerp(shore.near,shore.far,1+i);
        if(!inRange(inside)||field.water(inside)!==field.aquatic)break;
        dest=inside;
      }
      startWalk('shore',dest,now);
      say(name+(field.aquatic?' heads for a swim.':' heads for dry land.'));
      return true;
    }
    // Rotate around the camera's ground projection, tracking the actual feet
    // rather than looking ahead to the destination. Includes both return legs.
    function follow(now){
      if(!map||!ready||!root.open||reduced)return;
      const focal=bounds.height*1.5,cy=(bounds.height+map.getPadding().top)/2;
      const pitch=map.getPitch()*Math.PI/180;
      if(!pivot)pivot=map.unproject([bounds.width/2,cy+focal*Math.tan(pitch)]);
      const p=map.project(foot),elapsed=Math.min(85,now-lastPan);
      lastPan=now;
      const delta=Math.atan2(p.x-bounds.width/2,focal*Math.sin(pitch)-(p.y-cy)*Math.cos(pitch))*180/Math.PI;
      // The offset is relative to the subject, so it never accumulates.
      const drift=armed||stroke!=null||!tray.hidden||mode==='pet'||mode==='scratch'?
        0:rules.sway((now-entered)/1000);
      const turn=(delta+drift)*(1-Math.exp(-elapsed/205));
      if(Math.abs(turn)<.009)return;
      map.easeTo({around:pivot,bearing:map.getBearing()+turn,duration:0});
    }
    function startWalk(kind,dest,at,grass){
      const duration=map?rules.duration(rules.distance(anchor,dest),3.1/personality.pace):2400;
      ambient={kind,dest,at,grass,duration,until:duration+range(2400,3900)};
      wish.hidden=true;
    }
    function lookText(){
      const weather=field?.weather()||{};
      if(weather.temp<8)return name+' feels a little chilly.';
      if(weather.sky==='rain')return name+' is listening to the rain.';
      if(weather.sky==='snow')return name+' watches the snow drift down.';
      if(weather.sky==='windy')return name+' turns to feel the breeze.';
      if(weather.sky==='fog')return name+' peers into the mist.';
      if(weather.night)return name+' is gazing at the night sky.';
      if(weather.clouds>38||weather.sky==='cloudy'||weather.sky==='partly_cloudy')return name+' is watching the clouds.';
      if(weather.sky==='clear'||weather.sky==='sunny')return name+' is enjoying the sunshine.';
      return name+' is looking toward the horizon.';
    }
    function idlePlan(now,home){
      const roll=Math.random();
      if(now-awakeAt>55000&&roll<personality.rest){nap();return}
      wish.hidden=true;
      if(!reduced&&flightAnim&&Math.random()<.24){
        ambient={kind:'fly',at:now,until:5400};
        say(name+' takes a short flight.');return;
      }
      const drinkChance=field?.weather()?.drinkChance??.32;
      if(field&&!swimming&&!field.aquatic&&Math.random()<drinkChance&&!field.water(anchor)){
        const shore=rules.findShore(anchor,true,field.water,inRange,drinkChance>.4?14:6);
        if(shore){
          startWalk('drink',shore.near,now);ambient.face=shore.far;
          say(name+' heads to the water.');return;
        }
      }
      if(field){
        const outOfView=p=>{const x=screen(p).x;return x<30||x>w-30};
        // A scent outside the view is especially interesting. Only look at
        // existing visitors, and leave pickups for deliberate interactions.
        const spots=[...field.neighbors(),...field.curiosity()].flatMap(other=>{
          const pt=[other.lon,other.lat],d=rules.distance(anchor,pt);
          if(d<3||d>30||!inRange(pt))return [];
          const score=Math.random()*(outOfView(pt)?4:1)*(other===lastVisit ? .12 : 1);
          return [{other,pt,score}];
        }).sort((a,b)=>b.score-a.score);
        if(Math.random()<.54+personality.sniff*.46){
          for(const {other,pt} of spots.slice(0,6)){
            if(field.water(pt)!==swimming)continue;
            const dest=rules.approach(anchor,pt,map.getBearing(),other.encounter?5:4,p=>inRange(p)&&reachable(p));
            if(!dest)continue;
            startWalk('inspect',dest,now);ambient.other=lastVisit=other;ambient.face=pt;
            say(other.encounter?name+' is curious about '+other.encounter.species.name+'.':name+' spotted something nearby.');
            return;
          }
        }
        if(roll<.54+personality.sniff*.52){
          const explore=Math.random()<.7;
          for(let i=0;i<14;i++){
            const dest=rules.offset(origin,range(5,24),Math.random()*2*Math.PI);
            if(!inRange(dest)||rules.distance(anchor,dest)<3||explore&&i<9&&!outOfView(dest)||!reachable(dest))continue;
            startWalk('sniff',dest,now);say(name+' caught a scent.');return;
          }
        }
      }
      const hop=Math.random()<personality.hop;
      ambient={kind:hop?'hop':'look',at:now,until:range(3200,6400),heading:Math.round(range(-2,2))*Math.PI/4};
      say(hop?name+' is feeling playful.':lookText());
    }
    // A wild visitor can wander several metres during a long walk. Keep the
    // chosen side, validate any new route, then ease toward the new stop.
    function trackVisitor(path,now,remaining){
      const t=path.other;
      if(!t?.encounter||!field.active(t)||!['idle','moving','curious'].includes(t.moveState))return;
      if(path.adjust){
        const f=clamp((now-path.adjust.at)/300);
        path.dest=rules.lerp(path.adjust.from,path.adjust.to,ease(f));
        if(f===1)delete path.adjust;
      }
      const pt=[t.lon,t.lat];
      if(remaining<=1150&&rules.distance(path.face,pt)<4&&!path.greeting){
        path.greeting=true;
        t.playGreeting={until:now+remaining+200,heading:t.headingRad};
      }
      if(path.adjust||remaining<310||now<(path.checkAt||0)||rules.distance(path.face,pt)<.55)return;
      path.checkAt=now+330;
      const next=[path.dest[0]+pt[0]-path.face[0],path.dest[1]+pt[1]-path.face[1]];
      if(rules.distance(anchor,pt)>70||path===ambient&&!inRange(next)||
        field.water(pt)!==swimming||!reachable(next)||!rules.canTravel(path.dest,next,swimming,field.water))return;
      path.adjust={from:path.dest,to:next,at:now};
      path.face=pt;
    }
    function idlePose(now,home){
      const a=ambient,age=now-a.at,t=clamp(age/a.until);
      let x=home.x,y=home.y,heading=a.heading??baseHeading,tilt=0,lift=0,walking=false,flying=false;
      if(a.dest){
        if(!a.arrived)trackVisitor(a,now,a.duration-age);
        const to=screen(a.dest),f=rules.travel(clamp(age/a.duration));
        foot=rules.lerp(anchor,a.dest,f);
        const pos=screen(foot);
        x=pos.x;y=pos.y;
        heading=Math.atan2(to.x-home.x,home.y-to.y);
        walking=f<1;
        if(!walking){
          if(a.face){
            const dir=screen(a.face);
            heading=Math.atan2(dir.x-x,y-dir.y);
          }
          if(a.grass)heading=screen(a.grass.dest).x>x?Math.PI/2:-Math.PI/2;
          if(!a.arrived){
            a.arrived=true;
            if(a.kind==='shore'){
              swimming=field.aquatic;
              say(name+(swimming?' is enjoying the water.':' found a dry spot.'));
            }else if(a.other){
              const t=a.other;
              if(!field.active(t)||rules.distance(a.face,[t.lon,t.lat])>4)say(name+' looks around.');
              else if(t.encounter&&field.neighbors().includes(t)){
                const reply=field.interact(t);
                say(reply.text);
                if(reply.mood)paired(t,reply.mood,Math.sign(screen(a.face).x-x)||1,now);
                a.happy=reply.hearts;
              }else say(name+' takes a closer look.');
            }else if(a.grass){
              rustle(a.grass,now);say(name+' rustles the grass!');
              reward('sniff',a.grass);
            }else if(a.kind==='drink')say(name+' took a sip of water.');
          }
          if(a.happy)lift=10*Math.sin(Math.PI*clamp((age-a.duration)/650));
          tilt=Math.sin((age-a.duration)*.008)*.11;
        }
      }else if(a.kind==='hop')lift=11*Math.sin(clamp((t-.23)/.29)*Math.PI);
      else if(a.kind==='fly'){
        flying=true;lift=Math.sin(t*Math.PI)*Math.min(82,h*.11);
      }
      if(t===1){
        if(a.dest)anchor=a.dest;
        ambient=null;baseHeading=heading;requestNext();
      }
      return {x,y,heading,tilt,lift,walking,flying};
    }
    function paired(t,mood,direction,now,gesture){
      if(t.encounter){
        const species=P.Data.SPECIES_BY_ID[t.encounter.speciesId]?.name;
        const met=memories.met??=[],day=P.Storage.getTodayKey();
        if(species&&!met.some(m=>m.species===species&&m.day===day)){
          met.unshift({species,place:place||'Out exploring',day});met.splice(12);save();
        }
      }
      const node=t.marker?.getElement()?.querySelector('.wild-sprite-canvas,.trainer-npc-sprite');
      const picks={happy:['bounce','bounce','nuzzle','bow'],wary:['flinch','retreat','flinch'],curious:['bow','peek','bounce'],sleep:['bow']};
      const pool=picks[mood],kind=gesture||pool[Math.floor(Math.random()*pool.length)];
      reaction={kind,direction,start:now};
      if(!node||mood==='sleep')return;
      if(t.encounter)t.playGreeting={heading:-direction*Math.PI/2,until:now+1900};
      if(reduced)return;
      const movement={bounce:[0,-11],nuzzle:[-7*direction,0],bow:[0,3],peek:[-4*direction,-3],flinch:[4*direction,-5],retreat:[8*direction,0]}[kind];
      const [dx,dy]=movement;
      const k=kind==='bounce'?2:1;
      reaction.motion=node.animate([{translate:'0 0',rotate:'0deg'},
        {translate:dx+'px '+dy+'px',rotate:(kind==='bow'?-direction*10:0)+'deg'},
        {translate:'0 0',rotate:'0deg'}],{delay:380,duration:800/k,iterations:k,easing:'ease-in-out'});
    }
    function draw(now){
      if(!root.open)return;
      raf=requestAnimationFrame(draw);
      if(document.hidden||now-last<(ready&&mode==='idle'&&!ambient&&!particles.length?57:28))return;
      if(options.valid&&!options.valid())return root.close();
      last=now;
      const home=screen(anchor),age=now-started,arrival=reduced?1:clamp((now-entered)/780);
      c.clearRect(0,0,w,h);
      if(backdrop){
        const width=Math.max(w,h*1.045)*(1+arrival*.08);
        c.drawImage(backdrop,(w-width)/2,0,width,h*1.08);
      }
      let x=home.x,y=home.y,heading=baseHeading,tilt=0,toy,anim=resting||sleeping?'Sleep':'Idle',done=false;
      lift=0;foot=anchor;
      if(mode==='idle'&&ready&&tray.hidden&&!armed&&!resting&&!sleeping&&!holding()){
        if(!ambient&&!stroke&&!seekHabitat(now)&&now>=freeAt)idlePlan(now,home);
        if(ambient){
          const pose=idlePose(now,home);
          x=pose.x;y=pose.y;heading=pose.heading;tilt=pose.tilt||0;lift=pose.lift||0;
          if(pose.walking)anim='Walk';
          if(pose.flying)anim=flightAnim;
        }
      }
      if(sleeping&&now-nudgeAt<500)tilt=.08*Math.sin((now-nudgeAt)*.016);
      if(mode==='fetch'||mode==='visit'){
        const visiting=mode==='visit';
        if(visiting&&!returning)trackVisitor(visitPath,now,delay+leg-age);
        const stopAt=visitPath?.dest;
        const dest=screen(visiting?visitPath.face:goal);
        const social=visiting&&(target.encounter||field.trainer(target));
        const start=visiting?delay:delay+300,wait=social?2250:visiting?1020:840;
        const out=rules.travel(clamp((age-start)/leg)),back=rules.travel(clamp((age-start-leg-wait)/leg));
        const along=out-back;
        foot=rules.lerp(anchor,visiting?stopAt:goal,along);
        const step=screen(foot);
        x=step.x;y=step.y;
        const turning=clamp((age-start-leg)/wait);
        const end=visiting?screen(stopAt):dest;
        const facing=Math.atan2(end.x-home.x,home.y-end.y);
        const look=visiting&&out===1?Math.atan2(dest.x-end.x,end.y-dest.y):facing;
        const turn=facing+Math.PI-look;
        heading=age<delay*.46?baseHeading:look+ease(clamp((turning-.75)/.25))*Math.atan2(Math.sin(turn),Math.cos(turn));
        if((age>start&&out<1)||back>0){
          anim='Walk';lift=1.7*Math.abs(Math.sin(age/139));
        }
        if(out===1&&!returning&&(!visiting||target.kind!=='headbutt_tree'||turning>=.25)){
          returning=true;
          if(visiting){
            const pt=[target.lon,target.lat];
            const reply=rules.distance(visitPath.face,pt)>4||field.water(pt)!==swimming?
              {text:'It moved away before '+name+' got there.'}:field.interact(target);
            say(reply.text);cry(reply.pitch||1.09);
            if(reply.mood){paired(target,reply.mood,Math.sign(dest.x-x)||1,now,reply.gesture);reward('greet')}
            if(reply.hearts)sparkle(x,y-hit.height,8);
            if(reply.gift)carrying=true;
            if(reply.icon)delivery={img:image(reply.icon)};
          }
        }
        if(visiting&&reaction&&out===1&&back===0){
          const {kind,direction,start}=reaction;
          const t=clamp((now-start)/1100),pulse=Math.sin(Math.PI*t);
          if(kind==='bounce')lift=12*Math.abs(Math.sin(2*Math.PI*t));
          else if(kind==='bow')tilt=direction*.22*pulse;
          else if(kind==='flinch'||kind==='retreat'){
            x-=direction*13*pulse;lift=kind==='flinch'?6*pulse:0;
          }else {x+=direction*(kind==='nuzzle'?10:5)*pulse;tilt=.08*direction*pulse}
        }
        if(visiting&&out===1&&target.kind==='headbutt_tree'&&turning<.55){
          const lunge=Math.sin(Math.PI*turning/.55);
          x+=Math.sign(dest.x-x)*15*lunge;tilt=Math.sign(dest.x-x)*.25*lunge;
        }
        if(out<1&&!visiting&&age>=delay)toy=projectile(age-delay,home,dest);
        if(out===1&&(!visiting||delivery)){
          const take=clamp(turning*2.7);
          toy={x:mix(dest.x,x+Math.sin(heading)*hit.width*.41,take),
            y:mix(dest.y-8,y-lift-hit.height*.35,take),behind:turning<.4||Math.cos(heading)>.05};
        }
        if(back===1){
          if(visiting){done=true;target=null;visitPath=null;carrying=false;if(holding())say(hint())}
          else{
            mode='return';started=now;cry(1.16);remember('games');P.SoundFx?.playEffect('fetch_jump',.32);
            say(name+' brought it back!');
          }
        }
      }else if(mode==='return'){
        heading=Math.PI;
        // A proud little hop, then a deliberate set-down and a quiet fade.
        lift=Math.sin(Math.PI*clamp((age-340)/560))*12;
        const drop=ease(clamp((age-1100)/520));
        tilt=.12*Math.sin(drop*Math.PI);
        toy={drop};done=age>3280;
      }else if(mode==='wake'||mode==='gift'){
        tilt=.1*Math.sin(age/250);
        lift=8*Math.sin(Math.PI*clamp((age-400)/560));done=age>1750;
      }else if(mode==='pet'||mode==='scratch'){
        tilt=mode==='scratch'?Math.sin(age/70)*.055:Math.sin(age/164)*.08;
        done=now-lastStroke>930;
      }else if(mode==='spin'){
        const f=clamp((age-delay)/1540);
        heading=Math.PI+2*Math.PI*ease(f);
        lift=12*Math.sin(Math.PI*f);
        anim=age>delay?'Walk':'Idle';done=age>delay+1900;
      }else if(mode==='eat'){
        lift=age>670?Math.abs(Math.sin(Math.PI*clamp((age-670)/1030)*2))*8:0;
        done=age>2280;
      }
      const frame=P.PmdSprites.drawSpriteFrame(sprite,{speciesId:fieldId,form:mon.form,shiny:!!mon.shiny,headingRad:heading,
        noShadow:true,animPrefs:anim==='Sleep'?['Sleep','EventSleep','Idle','Walk']:[anim,'Idle','Walk'],
        elapsedMs:reduced?0:(mode==='idle'?now:age)*(anim==='Walk'?.77:.86),elevationMode:'grounded'});
      if(!frame&&!hit){
        if(now-entered>4800)say('Couldn’t load your partner. Close Play and try again.');
        return;
      }
      if(!field&&frame&&!zoom)zoom=Math.min(4,Math.min(150,w*.36,h*.22)/Math.max(26,frame.width,frame.foot-frame.top));
      const scale=field?field.scale(y-bounds.top):mix(startScale,zoom||1,1-(1-arrival)**3)*clamp(1+(y-home.y)/h*1.6,.42,1.25);
      if(!ready&&arrival===1&&frame&&(!map||!map.isMoving())){
        ready=true;requestNext();sync();
        const available=P.PmdSprites.getAvailableAnims(fieldId);
        flightAnim=(P.PmdSprites.OVERHEAD_FLIGHT_ANIMS[fieldId]||[]).find(a=>!['Walk','Idle'].includes(a)&&available.includes(a));
        if(flightAnim)P.PmdSprites.preloadAnimation(fieldId,!!mon.shiny,flightAnim);
        if(field){
          swimming=field.aquatic&&field.water(anchor);
          if(!sleeping&&!holding()&&!resting)seekHabitat(now);
          if(!swimming&&!ambient&&field.grass()&&Math.random()<.68)plantGrass(home);
        }
      }
      follow(now);
      if(reduced){lift=0;tilt=0}
      const height=frame?(frame.foot-frame.top)*scale:hit.height;
      hit={x,y,height,width:frame?frame.width*scale:hit.width};
      if(layer)actor.style.zIndex=String(rules.depth(y-bounds.top));
      if(anim==='Walk')for(const p of patches){
        const at=screen(p.dest);
        if(Math.hypot(x-at.x,y-at.y)<26)rustle(p,now);
      }
      c.save();c.translate(Math.round(x),Math.round(y));c.scale(scale,scale);
      if(!swimming)P.PmdSprites.drawShadow(c,0,0,frame?.shadowRadius||14);
      c.restore();
      const wake=swimming&&!reduced&&map?P.Living.splash(map,foot,scale,now,anim==='Walk',actor):null;
      wake?.(c,x,y,false);
      function drawToy(){
        const f=toy.drop||0;
        const prop=delivery||selected;
        const size=toy.size||clamp(scale*.42,.38,1.05);
        c.save();
        if(toy.drop!=null)c.globalAlpha=clamp((3280-age)/880);
        c.translate(toy.x??x,toy.y??(y-lift+mix(-height*.36,16*size,f)));
        c.rotate(toy.spin||0);
        c.scale(size,size);
        if(prop.img?.naturalWidth)c.drawImage(prop.img,-18,-18,36,36);
        c.restore();
      }
      const behind=toy&&(toy.behind||toy.ground<y);
      if(behind)drawToy();
      c.save();c.translate(Math.round(x),Math.round(y-lift));c.rotate(tilt);
      c.scale(scale,scale*(reduced?1:sleeping?1+.042*Math.sin(now/760):1+.017*Math.sin(now/340)));
      c.drawImage(sprite,-80,-188);c.restore();
      wake?.(c,x,y,true);
      if(toy&&!behind)drawToy();
      if(mode==='eat'&&foodImg.naturalWidth){
        const size=Math.round(45*(1-clamp((age-450)/280)));
        if(size)c.drawImage(foodImg,x-size/2,y-height*.29-size*.4,size,size);
      }
      drawParticles(now);
      if(done){
        if(!resting)reward(mode);
        baseHeading=heading;
        reaction=null;
        if(granted||mode==='eat'||mode==='spin')sparkle(x,y-height,granted?16:6);
        requestNext(mode==='return'?'fetch':mode);mode='idle';sync();
      }
      parcel.hidden=!((holding()||carrying)&&tray.hidden);
      parcel.disabled=mode!=='idle';
      snooze.hidden=!(sleeping||resting);
      for(const tag of [parcel,snooze])if(!tag.hidden){
        tag.style.left=Math.round(x)+'px';
        tag.style.top=Math.round(y-height-lift-9)+'px';
      }
      if(!wish.hidden&&now>=offerUntil){wish.hidden=true;say(hint())}
      if(ready&&mode==='idle'&&!ambient&&!sleeping&&!resting&&!holding()&&tray.hidden&&!armed&&now>=showAt&&now<offerUntil){
        if(wish.hidden)say(wish.getAttribute('aria-label')+'!');
        wish.style.left=Math.round(x)+'px';
        wish.style.top=Math.max(64,Math.round(y-height-20))+'px';wish.hidden=false;
      }
    }
    function followGrass(){for(const p of patches)placeGrass(p)}
    map?.on('move',followGrass);
    document.body.append(root);
    root.addEventListener('close',()=>{
      cancelAnimationFrame(raf);
      window.removeEventListener('resize',resize);
      map?.off('move',followGrass);
      reaction?.motion?.cancel();
      if(layer)actor.remove();
      for(const p of patches){
        if(reduced){p.node.remove();continue}
        const follow=()=>placeGrass(p);
        map.on('move',follow);
        p.node.animate([{opacity:1},{opacity:0}],{duration:430,fill:'forwards'}).finished.finally(()=>{
          map.off('move',follow);p.node.remove();
        });
      }
      options.marker?.getElement()?.classList.remove('pg-original');
      options.trainer?.getElement()?.classList.remove('pg-original');
      P.clock?.placeControl?.();
      scene?.endAction();
      root.remove();close();
    },{once:true});
    options.marker?.getElement()?.classList.add('pg-original');
    options.trainer?.getElement()?.classList.add('pg-original');
    root.showModal();P.clock?.placeControl?.();root.focus({preventScroll:true});sync();
    if(scene&&!scene.action({lon:point[0],lat:point[1]},options.biome,root,false))return root.close();
    resize();window.addEventListener('resize',resize);
    P.PmdSprites.preloadCommonAnims(fieldId,!!mon.shiny);
    raf=requestAnimationFrame(draw);
  }
  P.Playground={open};
})(window.PokeEco);
