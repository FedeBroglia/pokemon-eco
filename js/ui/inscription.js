// One inscription in the original 192 × 144 coordinate system. Clip its
// silhouettes only after laying out the complete phrase, even for one piece.
(function(P){
'use strict';
const W=192,H=144,Z=4,forms={},rect={x:22,y:26,w:152,h:95};
const bitmaps=new Map();
function image(name){
  if(!bitmaps.has(name)){
    const im=new Image();im.src='assets/unown/'+name+'.png';
    bitmaps.set(name,im.decode().then(()=>im).catch(error=>{bitmaps.delete(name);throw error}));
  }
  return bitmaps.get(name);
}
async function read(name){
  const im=await image(name);
  const c=document.createElement('canvas');c.width=im.width;c.height=im.height;
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);
  return {im,rgba:g.getImageData(0,0,c.width,c.height).data}
}

async function prepare(text){
  const alphabet=[...new Set(text.replace(/\s/g,''))].filter(ch=>!forms[ch]);
  await Promise.all(alphabet.map(async ch=>{
    const {im,rgba}=await read(ch.toLowerCase());
    let left=im.width,top=im.height,right=0,bottom=0;
    for(let k=0;k<im.width*im.height;k++)if(rgba[k*4+3]){
      const x=k%im.width,y=k/im.width|0;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    const silhouette=document.createElement('canvas');
    silhouette.width=im.width;silhouette.height=im.height;
    const g=silhouette.getContext('2d',{willReadFrequently:true}),mask=g.createImageData(im.width,im.height);
    for(let k=3;k<rgba.length;k+=4)mask.data[k]=rgba[k]?255:0;
    g.putImageData(mask,0,0);
    forms[ch]={im:silhouette,left,top,w:right-left+1,h:bottom-top+1};
  }));
}
function width(line,scale,gap){
  return [...line].reduce((sum,ch,i)=>sum+(ch===' '?13:forms[ch].w)*scale+(i?gap:0),0);
}
function layout(text,rect,limit){
  let paragraph=text.split('\n').map(s=>s.trim()).filter(Boolean);
  if(!paragraph.length)return {rows:[],scale:0,gap:0};
  const gap=1;
  for(let sz=Math.max(1,Math.round(40*Z*limit));sz>=1;sz--){
    const scale=sz/(40*Z),rows=[];
    const spacing=Math.min(gap,scale*12);
    for(const p of paragraph){
      let row='';
      for(const word of p.split(' ')){
        const next=row?row+' '+word:word;
        if(row&&width(next,scale,spacing)>rect.w){rows.push(row);row=word}
        else row=next;
      }
      rows.push(row);
    }
    const rowHeight=rows.map(row=>Math.max(...[...row].map(ch=>forms[ch]?.h||0))*scale);
    const total=rowHeight.reduce((sum,n)=>sum+n,0)+2*(rows.length-1);
    if(total<=rect.h&&rows.every(r=>width(r,scale,spacing)<=rect.w))return {rows,scale,gap:spacing,rowHeight,total};
  }
  return null;
}

const layer=document.createElement('canvas');layer.width=W*Z;layer.height=H*Z;
function carve(plan,rect){
  const ctx=layer.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;
  ctx.clearRect(0,0,layer.width,layer.height);
  if(!plan?.rows.length)return;

  let y=rect.y+(rect.h-plan.total)/2;
  plan.rows.forEach((row,i)=>{
    const ht=plan.rowHeight[i],scale=plan.scale;
    let x=rect.x+(rect.w-width(row,scale,plan.gap))/2;
    for(const ch of row){
      const f=forms[ch];
      if(f){
        const dx=Math.round(x*Z),dy=Math.round((y+(ht-f.h*scale)/2)*Z);
        const args=[f.im,f.left,f.top,f.w,f.h,dx,dy,Math.round(f.w*scale*Z),Math.round(f.h*scale*Z)];
        ctx.drawImage(...args);
      }
      x+=(f?f.w:13)*scale+plan.gap;
    }
    y+=ht+2;
  });
}
P.inscribedStone=function(host,count,words){
  const text=words.join(' '),canvas=document.createElement('canvas');
  canvas.width=W*Z;canvas.height=H*Z;canvas.className='inscribed-stone';
  canvas.setAttribute('role','img');host.append(canvas);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingEnabled=false;
  let whole=false,revision=0;
  async function render(){
    const request=++revision;
    canvas.setAttribute('aria-label',whole?'Intact inscription':count+' of 6 fragments recovered');
    const files=whole?['tablet-full']:Array.from({length:count},(_,i)=>i+1);
    try{
      const [stones]=await Promise.all([Promise.all(files.map(id=>image('tablet/'+id))),prepare(text)]);
      if(request!==revision)return;
      const fit=layout(text,rect,1.14);
      carve(layout(text,rect,fit.scale*.94),rect);
      ctx.clearRect(0,0,canvas.width,canvas.height);
      for(const stone of stones)ctx.drawImage(stone,0,0,canvas.width,canvas.height);
      ctx.save();ctx.globalCompositeOperation='source-atop';ctx.drawImage(layer,0,0);ctx.restore();
      canvas.dataset.pieces=whole?'whole':String(count);
    }catch{
      if(request!==revision)return;
      canvas.hidden=true;
      const retry=document.createElement('button');retry.type='button';retry.textContent='Reload inscription';
      retry.onclick=()=>{retry.remove();canvas.hidden=false;render()};host.append(retry);
    }
  }
  if(count===6){
    const toggle=document.createElement('button');toggle.type='button';toggle.className='ruin-erase';
    toggle.textContent='Fit the pieces together';
    toggle.onclick=async()=>{
      toggle.disabled=true;whole=!whole;await render();
      toggle.textContent=whole?'Show the cracks':'Fit the pieces together';toggle.disabled=false;
    };
    host.append(toggle);
  }else{
    const hint=document.createElement('p');
    hint.textContent=count?count+' of 6 pieces':'Look for markings near rocks and dig sites.';
    host.append(hint);canvas.hidden=!count;
  }
  if(count)render();
};
})(window.PokeEco);
