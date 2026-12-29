(function(P){
  'use strict';
  const W=240,H=230;
  const makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
  const image=url=>{const im=new Image();im.src=url;return im};
  const floor=Math.floor,round=Math.round;
  function brush(c){
    function rect(x,y,w,h,t){c.fillStyle=t;c.fillRect(round(x),round(y),round(w),round(h))}
    function oval(x,y,rx,ry,t){
      for(let i=-ry;i<=ry;i++){
        const r=Math.round(rx*Math.sqrt(1-i*i/(ry*ry)));
        rect(x-r,y+i,2*r+1,1,t);
      }
    }
    function flower(x,y,hue){
      rect(x,y,1,5,'#298356');rect(x-2,y+2,2,1,'#31845c');rect(x+1,y+1,2,1,'#55a54b');
      rect(x-1,y-2,3,5,hue);rect(x-2,y-1,5,3,hue);rect(x,y,1,1,'#ea952a');
      rect(x-1,y-2,2,1,'#fff9cb');
    }
    return {rect,oval,flower};
  }
  function landscape(blooms){
    const sheet=makeCanvas(W,H),c=sheet.getContext('2d'),{rect,oval,flower}=brush(c);
    let seed=122;
    function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return floor(n*seed/4294967296)}
    for(let i=0;i<8;i++)rect(0,i*10,W,10,['#68c4ed','#74cef0','#7dd4f4','#84daf5','#91e0f5','#a7e8f7','#b8ebf5','#d8f6f4'][i]);
    function cloud(x,y,w){
      for(const [dy,color] of [[3,'#c7eef6'],[0,'#fffef0']]){
        rect(x,y+dy,w,2,color);
        for(const [r,h] of [[.16,.05],[.34,.11],[.54,.16],[.72,.09],[.84,.04]])
          oval(x+w*r,y+dy-1,round(w*.12),round(w*h),color);
      }
    }
    cloud(4,33,65);cloud(128,18,42);cloud(174,40,62);cloud(77,50,26);
    for(let x=0;x<W;x+=2){
      const y=64+8*Math.sin(x*.05)+4*Math.cos(x*.13);
      rect(x,y,2,45,'#75c9c0');rect(x,y,2,4,'#91d7c1');
      rect(x,76+9*Math.sin(x*.037-1),2,40,'#55af99');
    }
    for(let x=0;x<W;x+=5){
      const y=84+round(5*Math.sin(x*.052))+rand(4);
      oval(x,y,8,rand(6)+5,'#39967e');oval(x,y-1,6,4,'#5bb66b');
    }
    rect(0,91,W,139,'#8acd65');
    for(let x=0;x<W;x++)rect(x,113+5*Math.sin(x*.051),1,129,'#aae170');
    for(let i=0;i<500;i++){
      const x=rand(W),y=95+rand(140);
      rect(x,y,rand(4)+1,1,y<115?'#72bd63':(i%2?'#98d869':'#bde974'));
    }
    for(let i=0;i<75;i++){
      const x=rand(W),y=121+rand(108);
      rect(x,y,3,1,'#78c662');rect(x-1,y-1,1,1,'#78c662');rect(x+3,y-2,1,2,'#83c758');
    }
    // Pale garden fence behind the clearing.
    for(const y of [91,99]){
      rect(0,y,W,5,'#976045');rect(0,y,W,3,'#eab676');rect(0,y,W,1,'#ffe4a3');
    }
    for(let i=0;i<13;i++){
      const x=i*20+8;
      rect(x,86,6,21,'#995541');rect(x+1,86,4,19,'#ffca84');rect(x+1,85,4,2,'#ffe2a3');rect(x+1,88,1,16,'#ffeaaa');
      rect(x+2,92,2,1,'#a86347');rect(x+2,100,2,1,'#a86347');
    }
    function tree(x,y,r){
      oval(x,y+2,r,6,'#71ba5a');rect(x-6,y-37,13,37,'#65463e');rect(x-5,y-28,8,27,'#975742');rect(x-4,y-19,3,17,'#ce814e');
      rect(x-9,y-3,6,4,'#7e4a40');rect(x+4,y-3,5,4,'#7e4a40');
      for(const [a,b,f] of [[0,0,1],[-.56,.38,.58],[.53,.38,.63],[.08,.47,.62],[0,-.36,.72]]){
        const xx=x+a*r,yy=y-22-r+b*r,n=round(r*f);
        oval(xx,yy,n,n,'#1a6857');oval(xx,yy-4,n-1,n-2,'#288854');
        oval(xx-2,yy-7,n-4,n-4,'#51aa4b');oval(xx-4,yy-10,n-6,n-6,'#80c94c');
        for(let i=0;i<n;i++){
          const dx=rand(n*1.6)-n*.8,dy=rand(n)-n*.75;
          const t=dy<0?'#b2df59':'#469c47';
          rect(xx+dx,yy+dy-5,3,2,t);rect(xx+dx+2,yy+dy-6,2,1,t);
        }
      }
    }
    tree(37,107,22);tree(194,108,21);tree(1,125,36);tree(232,128,35);
    for(let i=0;i<13;i++){
      const x=i%2?rand(65):W-rand(60),y=114+rand(16);
      oval(x,y,11,6,'#3c995a');oval(x,y-4,10,6,'#64ba4e');oval(x-2,y-7,6,3,'#9cd652');
    }
    for(let i=0;i<31;i++){
      const x=rand(W);if(x>66&&x<174)continue;
      flower(x,115+rand(32),['#fff9ed','#ff9094','#ffe352'][i%3]);
    }
    // Pond and reeds.
    oval(25,180,55,17,'#76ba54');oval(25,179,54,15,'#fff2b2');oval(25,178,53,14,'#63d8db');
    oval(22,175,52,11,'#3eb7d0');oval(22,173,46,8,'#369ac1');
    for(let i=0;i<12;i++)rect(rand(59),170+rand(12),rand(6)+2,1,'#95f1e3');
    for(const x of [10,34,47]){
      const y=174+rand(8);oval(x,y,6,2,'#308c62');oval(x,y-1,6,2,'#80ca50');
      if(x===34)flower(x,y-3,'#ff95b4');
    }
    for(const [x,y] of [[8,157],[65,196],[21,195],[230,168],[210,147],[179,179]]){
      for(let i=0;i<8;i++)rect(x+rand(12),y-rand(6),2,5,'#409f56');
    }
    // A garden bed shows the partner's six most recent blooms.
    rect(168,154,63,16,'#925940');rect(170,155,59,10,'#744435');rect(168,164,63,5,'#d7894c');
    rect(168,164,63,1,'#ffce73');rect(172,166,54,1,'#ad663a');
    for(let i=0;i<6;i++){
      const x=175+i*10;
      rect(x,155,2,8,'#559849');rect(x-3,157,4,2,'#8ad04c');rect(x+2,155,3,2,'#a5ce4c');
      if(i<blooms){
        oval(x,150,4,4,'#d76958');
        const color=['#ff98b0','#ffe267','#bfa4ff','#fffde9'][i%4];
        oval(x,149,4,4,color);oval(x,149,2,2,'#f7ac2b');rect(x-1,148,2,1,'#fff5aa');
      }
    }
    for(let i=0;i<55;i++){
      const x=rand(W),y=225+7*Math.sin(x*.048)+rand(8);
      oval(x,y,13,10,'#358c51');oval(x,y-3,9,6,'#5bb548');
      if(i%2)flower(x,y-10,['#ff8294','#fff5db','#ffda44'][i%3]);
    }
    return sheet;
  }
  P.practiceBackdrop=landscape;
})(window.PokeEco);
