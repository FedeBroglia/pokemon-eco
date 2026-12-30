// Sky lighting is independent of the wider wildlife calendar.
(function(P,A){
  P.Data && (P.Data.ITEMS.meteorite_fragment={id:'meteorite_fragment',name:'Meteorite Fragment',icon:'assets/items/stone_plate.png',price:0,category:'gear',desc:'A piece of fallen sky. Keep it for future research.'});
  const rad=Math.PI/180;
  function phase(env,t=Date.now()){
    const preview=env.conditionPreview;
    if(preview){
      const id=preview.id,p=preview.phase??0;
      if(['solar','blood','lunar','meteor'].includes(id))return {id,copper:id==="blood"?1-Math.abs(p):0,strength:1-Math.abs(p),dx:2*p,dy:0,radius:1.03};
      return null;
    }
    const e=P.skyCalendar.find(e=>e.label.includes('Eclipse')&&Math.abs(t-e.peak)<(e.penumbra||21600)*1000);
    if(!e||!Number.isFinite(env.lat)||!Number.isFinite(env.lon)||!A)return null;
    const obs=new A.Observer(env.lat,env.lon,0),d=new Date(t);
    const position=body=>{
      const q=A.Equator(body,d,obs,true,true);
      const h=A.Horizon(d,obs,q.ra,q.dec);
      return {az:h.azimuth,alt:h.altitude,r:Math.asin((body==='Sun'?695700:1737.4)/(149597870.7*q.dist))/rad};
    };
    const m=position('Moon');
    if(e.penumbra){
      if(m.alt<=0)return null;
      const dt=Math.abs(t-e.peak)/1000,deep=e.total&&dt<=e.total;
      return {id:deep?'blood':'lunar',strength:Math.cos(dt/e.penumbra*Math.PI/2),
        copper:deep?Math.min(1,(e.total-dt)/90):0,moon:m};
    }
    const s=position('Sun');
    if(s.alt<=0)return null;
    const dx=(((m.az-s.az+540)%360)-180)*Math.cos(s.alt*rad)/s.r,dy=(s.alt-m.alt)/s.r;
    const radius=m.r/s.r,dist=Math.hypot(dx,dy);
    if(dist>=1+radius)return null;
    return {id:'solar',dx,dy,radius,strength:Math.min(1,(1+radius-dist)/2),sun:s};
  }
  function sample(layer){
    const now=Date.now(),key=[Math.floor(now/5000),layer.lat,layer.lon,layer.conditionPreview?.id,layer.conditionPreview?.phase].join('/');
    if(layer.skyKey!==key){layer.skyLight=phase(layer,now);layer.skyKey=key}
    return layer.skyLight;
  }
  function tint(c,w,h,layer,event){
    if(!event)return;
    const {id,strength}=event,solar=id==='solar',blood=id==='blood',meteor=id==='meteor';
    const y=Math.max(0,Math.floor((layer.horizonFraction||0)*h));
    c.save();c.globalAlpha=strength;
    const g=c.createLinearGradient(0,0,0,h);
    const color=solar?'rgba(15,25,72,.59)':blood?'rgba('+Math.round(90+70*event.copper)+','+Math.round(135-79*event.copper)+','+Math.round(202-168*event.copper)+',.23)':meteor?'rgba(54,44,125,.12)':'rgba(90,135,202,.21)';
    g.addColorStop(0,solar?'rgba(15,25,72,.06)':color);g.addColorStop(Math.max(.01,y/h),solar?'rgba(251,196,151,.15)':color);
    g.addColorStop(Math.min(1,y/h+.1),color);g.addColorStop(1,color);
    c.fillStyle=g;c.fillRect(0,0,w,h);
    if(!solar&&!meteor){
      const map=layer.groundMap;
      if(map?.getLayer?.('fr-water')){
        if(!layer.glints||layer.tick%15===1){
          layer.glints=[];
          for(let i=1;i<=22;i++){
            const x=w*(i*7%23)/23,py=y+(h-y)*(i*11%23)/23;
            if(map.queryRenderedFeatures([x,py],{layers:['fr-water']}).length)layer.glints.push([x,py]);
          }
        }
        for(const [x,py] of layer.glints){
          c.fillStyle=blood?'#f88c5a66':'#bddeff66';
          c.fillRect(x,py,10+Math.sin(layer.tick*.07+x)*6,2);
        }
      }
    }
    c.restore();
  }
  P.SkyLight={phase,sample,tint};
})(window.PokeEco,window.Astronomy);
