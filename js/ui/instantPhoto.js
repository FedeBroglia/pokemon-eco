// The caption and stickers are flattened only when exporting, never into the source image.
(function(P){
  function edit(pic,tray,link,inventory,details,motion){
    const original=document.createElement('canvas'),w=original.width=pic.width,h=original.height=pic.height;
    original.getContext('2d').drawImage(pic,0,0);
    const unit=w/360,edge=Math.ceil(14*unit);
    pic.width=w+edge*2;pic.height=h+edge+Math.ceil(62*unit);
    const c=pic.getContext('2d');c.imageSmoothingEnabled=false;
    const stickers=[],buttons=[],counts=new Map();
    let active,drag,gold=false;
    function paint(exporting=true){
      c.fillStyle='#fffdf5';c.fillRect(0,0,pic.width,pic.height);c.drawImage(original,edge,edge);
      if(gold){c.strokeStyle='#cc9734';c.lineWidth=4*unit;c.strokeRect(edge,edge,w,h)}
      c.save();c.beginPath();c.rect(edge,edge,w,h);c.clip();
      for(const t of stickers){
        c.save();c.translate(t.x,t.y);c.rotate(t.angle);
        c.drawImage(t.img,-t.size/2,-t.size/2,t.size,t.size);
        if(!exporting&&t===active){c.lineWidth=2*unit;c.strokeStyle='#fcffed';c.strokeRect(-t.size/2,-t.size/2,t.size,t.size)}
        c.restore();
      }
      c.restore();
      const shown=details.filter(d=>d.input.checked);
      c.textAlign='center';c.fillStyle='#1c4250';c.font=23*unit+'px PokemonBW, sans-serif';
      const middle=pic.width/2,base=edge+h;
      const place=shown.find(d=>d.place),line=shown.filter(d=>!d.place).map(d=>d.text).join('   ·   ');
      if(line)c.fillText(line,middle,base+unit*(place?25:38),w);
      if(place)c.fillText(place.text,middle,base+(line?49:38)*unit,w);
      if(exporting)link.href=pic.toDataURL('image/png');
    }
    tray.append(pic);pic.style.touchAction='none';
    const row=document.createElement('div'),bar=document.createElement('div');
    row.className='pg-stickers';bar.className='pg-stickers';
    const update=()=>{
      for(const b of buttons){
        const left=counts.get(b.title)-stickers.filter(t=>t.name===b.title).length;
        b.disabled=!left;b.lastChild.textContent='×'+left;
      }
      bar.hidden=!active;
      if(active)bar.setAttribute('aria-label',active.name);
      paint();
    };
    for(const t of inventory)if(t.icon)counts.set(t.name,1+(counts.get(t.name)||0));
    for(const [name] of counts){
      const b=document.createElement('button'),img=new Image();
      b.title=img.alt=name;img.src=inventory.find(t=>t.name===name).icon;
      b.append(img,document.createElement('span'));buttons.push(b);row.append(b);
      b.onclick=()=>{
        if(!img.naturalWidth||b.disabled)return;
        active={name,img,x:pic.width/2+w*.08*(stickers.length%3-1),y:edge+h*.5,size:w*.22,angle:0};
        stickers.push(active);update();
      };
    }
    for(const [text,label,action] of [
      ['↶','Rotate left',t=>t.angle-=Math.PI/12],['↷','Rotate right',t=>t.angle+=Math.PI/12],
      ['−','Smaller',t=>t.size=Math.max(w*.07,t.size/1.2)],['+','Larger',t=>t.size=Math.min(w*.8,t.size*1.2)],
      ['Remove','Remove sticker',t=>{stickers.splice(stickers.indexOf(t),1);active=stickers.at(-1)}]
    ]){
      const b=document.createElement('button');b.textContent=text;b.title=label;b.setAttribute('aria-label',label);
      b.onclick=()=>{if(active){action(active);update()}};bar.append(b);
    }
    if(buttons.length)tray.append(row,bar);
    function point(e){
      const r=pic.getBoundingClientRect(),k=Math.min(r.width/pic.width,r.height/pic.height);
      return [(e.clientX-r.left-r.width/2)/k+pic.width/2,(e.clientY-r.top-r.height/2)/k+pic.height/2];
    }
    function tick(now){
      if(!drag||!pic.isConnected)return;
      const d=drag,dt=Math.min(.035,Math.max(.004,(now-d.time)/1000));
      d.time=now;
      d.spin+=(-44*d.swing-7*d.spin)*dt;
      d.swing=motion?Math.max(-.84,Math.min(.84,d.swing+d.spin*dt)):0;
      const a=d.swing;
      active.x=d.x+Math.cos(a)*d.dx-Math.sin(a)*d.dy;
      active.y=d.y+Math.sin(a)*d.dx+Math.cos(a)*d.dy;
      active.angle=d.angle+a;
      paint(false);d.frame=requestAnimationFrame(tick);
    }
    pic.onpointerdown=e=>{
      if(drag||!e.isPrimary)return;
      const [x,y]=point(e);
      active=stickers.slice().reverse().find(t=>Math.hypot(t.x-x,t.y-y)<Math.max(t.size*.62,28*unit));
      if(!active){update();return}
      stickers.push(...stickers.splice(stickers.indexOf(active),1));
      pic.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x,y,dx:active.x-x,dy:active.y-y,angle:active.angle,time:performance.now(),spin:0,swing:0};
      tick(drag.time);
    };
    pic.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      const [x,y]=point(e);
      drag.spin=Math.max(-8,Math.min(8,drag.spin+(x-drag.x)/unit*.065));
      drag.x=x;drag.y=y;
    };
    pic.onlostpointercapture=()=>{
      if(!drag)return;
      cancelAnimationFrame(drag.frame);
      active.angle=drag.angle;
      active.x=Math.max(edge,Math.min(edge+w,drag.x+drag.dx));
      active.y=Math.max(edge,Math.min(edge+h,drag.y+drag.dy));
      drag=null;update();
    };
    update();
    return frame=>{gold=frame;paint()};
  }
  P.InstantPhoto={edit};
})(window.PokeEco);
