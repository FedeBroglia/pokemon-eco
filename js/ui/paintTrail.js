// Pixel brush stamps for Smeargle. One small image per shape in the map atlas.
// Paths remain the authoritative route. Decorative droplets never add waypoints.
(function(P){
  'use strict';
  const ink={d:[19,105,67,255],g:[25,165,78,255],l:[75,206,86,255],h:[194,253,151,255]};
  const strokes=[
    [
      '....gg.................',
      '....dd.....gg..........',
      '..........glgd.....g...',
      '......gg..ggd..........',
      '..g....gggggggg........',
      '...gggllhhllllggggggg..',
      '.ggllhhllllgggggg......',
      'ggggllllggggggggggggggg',
      '.gggggggggggggggggdd...',
      '..ddggggggggggdddd.....',
      '....dgggggdddd...ggg...',
      '.....dgggd.............',
      '..gg..dgd.....glg......',
      '..dd..........gdd......',
      '..........g............'
    ],[
      '...............g.......',
      '......g................',
      '.............gg........',
      '............glgd.......',
      '....gg.....ggggd...g...',
      '......ggggglhhllgg.....',
      '..gggggllllllgggggggg..',
      'ggggggggggggggggggggggg',
      '...ddddggggggggggdd....',
      '.ggggg...ddggggdd..gg..',
      '.........g..ddd........',
      '....glg................',
      '....gdd...........g....'
    ]
  ];
  function stamp(rows){
    const width=rows[0].length,height=rows.length,data=new Uint8ClampedArray(width*height*4);
    rows.forEach((row,y)=>[...row].forEach((pixel,x)=>{
      if(ink[pixel])data.set(ink[pixel],4*(width*y+x));
    }));
    return {width,height,data};
  }
  function install(map){
    strokes.forEach((rows,i)=>{
      const id='paint-swipe-'+i;
      if(!map.hasImage(id))map.addImage(id,stamp(rows));
    });
    const source='eco-paint-route',filter=['==','kind','paint'];
    map.addSource(source,{type:'geojson',data:{type:'FeatureCollection',features:[]}});
    for(const [id,color,pad] of [['eco-paint-rim','#146c46',1.6],['eco-paint','#19a54e',0]]){
      map.addLayer({id,type:'line',source,filter,layout:{'line-cap':'round','line-join':'round'},
        paint:{'line-color':color,'line-width':['+',['get','width'],pad]}});
    }
    map.addLayer({id:'eco-paint-flecks',source,type:'symbol',filter:['==','kind','daub'],
      layout:{'icon-image':['get','brush'],'icon-pitch-alignment':'map','icon-rotation-alignment':'map',
        'icon-rotate':['get','angle'],'icon-size':['interpolate',['linear'],['zoom'],16,.58,18.6,['get','size'],20,2.2],
        'icon-allow-overlap':true,'icon-ignore-placement':true,'icon-padding':0}});
  }
  function features(path){
    const marks=[];
    for(let i=1;i<path.length;i++){
      const [y,x]=path[i-1],[v,u]=path[i];
      const t=.5+.5*Math.cos(i*.59);
      // Deterministic variation keeps the same paint in place across map refreshes.
      const wiggle=Math.sin(i*4.13),width=5.4-3.2*t+wiggle;
      marks.push({type:'Feature',properties:{kind:'paint',width},
        geometry:{type:'LineString',coordinates:[[x,y],[u,v]]}});
      if(i%5===3)continue;
      const angle=Math.atan2(y-v,(u-x)*Math.cos(y*Math.PI/180))*180/Math.PI;
      const f=.46+.28*Math.cos(i*1.6);
      marks.push({type:'Feature',properties:{kind:'daub',brush:'paint-swipe-'+(i%2),
        size:1.65-.62*t+.35*wiggle,angle:angle+wiggle*9+(i%4<2?180:0)},
        geometry:{type:'Point',coordinates:[x+(u-x)*f,y+(v-y)*f]}});
    }
    return marks;
  }
  // Don't rebuild several hundred metres of static artwork on every footstep.
  const displayed=new WeakMap();
  const fading=new WeakMap();
  function opacity(map,value,duration){
    for(const id of ['eco-paint-rim','eco-paint','eco-paint-flecks']){
      if(!map.getLayer(id))continue;
      const property=id==='eco-paint-flecks'?'icon-opacity':'line-opacity';
      map.setPaintProperty(id,property+'-transition',{duration,delay:0});
      map.setPaintProperty(id,property,value);
    }
  }
  function fade(map,path){
    const source=map?.getSource('eco-paint-route');
    if(!source||displayed.get(source)!==path||fading.has(source))return;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return sync(map);
    opacity(map,0,820);
    fading.set(source,setTimeout(()=>{
      fading.delete(source);
      if(map.getSource('eco-paint-route')===source&&displayed.get(source)===path)sync(map);
    },930));
  }
  function sync(map,spawn){
    const source=map?.getSource('eco-paint-route');
    if(!source||displayed.get(source)===spawn?.paint)return;
    // An overlay refresh must neither truncate the fade nor erase a new trail.
    if(fading.has(source)){
      if(!spawn)return;
      clearTimeout(fading.get(source));fading.delete(source);
    }
    if(spawn&&map.getPaintProperty?.('eco-paint','line-opacity')===0)opacity(map,1,0);
    source.setData({type:'FeatureCollection',features:spawn?features(spawn.paint):[]});
    displayed.set(source,spawn?.paint);
  }
  P.PaintTrail={install,features,sync,fade};
})(window.PokeEco);
