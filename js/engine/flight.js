(function(P){
  // HM02 compatibility in the project's FireRed and Black/White learnsets.
  const carriers=new Set([6,16,17,18,21,22,41,42,83,84,85,142,144,145,146,149,151,163,164,169,176,178,198,225,227,249,250,276,277,278,279,329,330,333,334,357,373,380,381,384]);
  const canFly=mon=>!!mon&&mon.hp>0&&carriers.has(mon.speciesId);
  // Species, airborne sprite sheet, then relative weights by altitude.
  const birds=[
    [6,'Shoot',0,0,0.06], // Charizard
    [12,'Shoot',18,0,0], // Butterfree
    [15,'Hover',12,0,0], // Beedrill
    [16,'Shoot',28,0,0], // Pidgey
    [17,'Shoot',0,10,0], // Pidgeotto
    [18,'Shoot',0,0,9], // Pidgeot
    [21,'Hover',15,17,0], // Spearow
    [22,'Hover',0,7,11], // Fearow
    [41,'Shoot',12,0,0], // Zubat
    [42,'Hover',0,7,0], // Golbat
    [49,'Shoot',6,0,0], // Venomoth
    [164,'Shoot',0,7,0], // Noctowl
    [169,'Shoot',0,0,1.2], // Crobat
    [178,'Shoot',0,2,0], // Xatu
    [193,'Shoot',5,0,0], // Yanma
    [198,'Shoot',0,5,0], // Murkrow
    [227,'Shoot',0,0,1.35], // Skarmory
    [267,'Shoot',9,0,0], // Beautifly
    [269,'Shoot',9,0,0], // Dustox
    [276,'Shoot',0,24,0], // Taillow
    [277,'Shoot',0,8,15], // Swellow
    [278,'Hover',0,18,14], // Wingull
    [279,'Shoot',0,4,10], // Pelipper
    [284,'Hover',3,0,0], // Masquerain
    [314,'Hover',4,0,0], // Illumise
    [329,'Shoot',0,0.45,0], // Vibrava
    [330,'Shoot',0,0,0.09], // Flygon
    [333,'Hover',0,0,30], // Swablu
    [334,'Hover',0,0,1.35], // Altaria
    [357,'Hover',0,0.32,0], // Tropius
    [373,'Shoot',0,0,0.035], // Salamence
    [165,'Hover',6,0,0], [166,'Hover',3,0,0], [313,'Charge',4,0,0],
    [177,'Hover',3,0,0], [187,'Shoot',6,3,0], [188,'Shoot',0,4,0],
    [189,'Hover',0,2,4], [225,'Float',0,1,0], [83,'Charge',2,0,0],
    [207,'Float',2,2,0], [81,'Shoot',5,0,0], [82,'Shoot',0,4,0],
    [351,'Shoot',3,3,3], [358,'Shoot',0,1,1], [338,'Shoot',0,0,2],
    [337,'Shoot',0,0,2], [148,'Charge',0,0,.065], [149,'Shoot',0,0,.012]
  ];
  const animations=new Map(birds.map(([id,clip])=>[id,clip]));
  // Delibird's supplied shiny collection has no Float sheet.
  const clip=(id,shiny)=>id===225&&shiny?'Shoot':animations.get(id);
  const trees=e=>['forest','mountain'].includes(e.biome);
  const wind=e=>e.windKmh>=18||e.weather==='windy';
  const gusts=e=>e.windKmh>=30||e.windGustKmh>=45;
  const water=e=>e.nearWater||e.onWater||['saltwater','freshwater'].includes(e.biome);
  const ocean=e=>e.biome==='saltwater'&&(e.onWater||!e.nearWater);
  const storm=e=>e.thunderstorm||e.weather==='storm';
  const power=e=>e.osmTags?.includes('power');
  const morning=e=>e.time==='dawn'||e.time==='morning'||(e.time==='day'&&e.hour<11);
  const habitats={
    165:[morning,'in the early morning'],
    166:[e=>morning(e)||e.time==='dusk','around dawn or dusk'],
    313:[e=>e.time==='night'&&e.humidity>=70,'on humid nights'],
    177:[trees,'over forests and mountains'],
    187:[wind,'on windy days'],188:[wind,'on windy days'],189:[gusts,'in strong winds'],
    225:[e=>e.tempC<=8||e.weather==='snow','in cold weather'],
    83:[e=>['grassland','farmland'].includes(e.biome),'over open fields'],
    207:[e=>['mountain','desert','volcanic'].includes(e.biome)||e.humidity<=40,'over mountains or dry ground'],
    81:[e=>power(e)||['city','industrial','urban'].includes(e.biome)||storm(e),'over cities, near power stations or around thunderclouds'],
    82:[storm,'during thunderstorms'],
    351:[e=>e.weatherChangedAt>0&&Math.abs((e.now??Date.now())-e.weatherChangedAt)<900000,'just after the weather changes'],
    358:[e=>e.biome==='mountain'||e.elevationM>=1200,'over mountains'],
    338:[e=>e.time==='day'||e.time==='dawn','in daylight'],
    337:[e=>e.time==='night'||e.time==='dusk','after sunset'],
    148:[water,'near water'],149:[e=>e.badges>=8,'after your eighth Badge']
  };
  function pool(env,tier,potential=false){
    const out=[];
    for(const row of birds){
      const id=row[0],sp=P.Data.SPECIES_BY_ID[id];
      if(!row[tier+2]||!sp||sp.evolutionOnly||P.FieldRules.blockedInWild(id))continue;
      if(id===149?!(env.badges>=8):!P.Ecology.eligibleWild(sp,env))continue;
      if([373,330,6].includes(id)&&env.badges<7)continue;
      if(!potential&&habitats[id]&&!habitats[id][0](env))continue;
      const nocturnal=[41,42,49,164,169,198,269,314].includes(id);
      let weight=row[tier+2]*(nocturnal?(env.time==='night'?2.2:.24):1);
      if([278,279].includes(id))weight*=ocean(env)?4:water(env)?1.6:1;
      if([81,82].includes(id)&&storm(env))weight*=power(env)?4:3;
      if([16,21,276].includes(id)&&env.time==='dawn')weight*=1.6;
      out.push({id,weight});
    }
    return out;
  }
  // A passing group consumes the current layer's free slots. Never multiply rare rolls.
  function formation(env,tier,capacity,rng=Math.random){
    const list=pool(env,tier),available=id=>list.some(row=>row.id===id);
    const group=(ids,shape)=>({ids:ids.slice(0,capacity),shape});
    if(capacity<2)return null;
    if(available(334)&&available(333)&&rng()<.035)return group([333,334],'pair');
    if(storm(env)&&rng()<.55){
      const id=[81,82].find(available);
      if(id)return group([id,id,id],'storm');
    }
    const seeds=[187,188,189].filter(available);
    if(seeds.length&&rng()<.52)return group(Array.from({length:4},(_,i)=>seeds[i%seeds.length]),'drift');
    const night=env.time==='night'&&rng()<.8;
    const preferred=night?[41,42,198]:ocean(env)?[278,279]:[];
    const standard=[16,17,18,21,22,276,277,278,279,333,12,41];
    const ids=preferred.some(available)?preferred:standard;
    const id=roll(list.filter(r=>ids.includes(r.id)),rng);
    if(!id)return null;
    const leader=({16:17,21:22,276:277,278:279,41:42})[id];
    const members=Array(5).fill(id);
    if(leader&&available(leader)&&rng()<.22)members[0]=leader;
    return group(members,night&&preferred.includes(id)?'swarm':rng()<.65?'vee':'line');
  }
  function spacing(shape,i){
    const rank=Math.ceil(i/2),side=i%2?1:-1;
    if(shape==='vee')return [-rank*15,side*rank*17,0];
    if(shape==='line')return [-i*15,i*6,0];
    if(shape==='pair')return [-i*15,i*13,0];
    return [-i*12,side*rank*10,Math.sin(i*2)*6];
  }
  function roll(list,rng=Math.random){
    let value=rng()*list.reduce((n,v)=>n+v.weight,0);
    for(const entry of list)if((value-=entry.weight)<0)return entry.id;
    return list.at(-1)?.id;
  }
  const tiers=[{label:'Low',height:58},{label:'Middle',height:112},{label:'High',height:166}];
  // An orbit around the rider with a fixed boom. As the rider climbs the
  // ground intersection moves forward, while the camera only travels up.
  function camera(point,height,pitch,bearing,w,h){
    const r=pitch*Math.PI/180,sin=Math.sin(r),cos=Math.cos(r),angle=bearing*Math.PI/180;
    const focal=h*1.5,boom=285;
    const center=P.PartnerPlay.offset(point,height*Math.tan(r),angle);
    const zoom=Math.log2(focal/(boom+height/cos)*40075016*Math.cos(center[1]*Math.PI/180)/512);
    const project=(side,ahead,z)=>{
      const rise=z-height,depth=boom+ahead*sin-rise*cos;
      const k=focal/Math.max(1,depth);
      return {x:w/2+side*k,y:h/2-(ahead*cos+rise*sin)*k,k,depth};
    };
    return {center,zoom,pitch,bearing,project,sin,cos,angle,focal,boom,w,h,height};
  }
  const unlocked=s=>!!s?.devMode||s?.journey?.count>=7;
  const visitWait=12*60*60*1000;
  function visitSeconds(s,remaining,now){
    if(!unlocked(s)||s.visitAgainAt>now)return 0;
    return Math.max(0,Math.min(60,Math.floor(remaining)));
  }
  function clue(sp,env){
    if(!animations.has(sp.id)||(!env.devMode&&!(env.badges>=7)))return '';
    const bands=['just above the treetops','at middle height','high above the clouds']
      .filter((_,i)=>pool(env,i,true).some(r=>r.id===sp.id));
    return bands.length?'If your partner can use Fly, watch for a drifting cloud. I’ve spotted '+sp.name+' '+bands.join(' and ')+(habitats[sp.id]?' '+habitats[sp.id][1]:'')+'!':'';
  }
  function move(pt,x,y,dt){
    const length=Math.max(1,Math.hypot(x,y));
    return P.PartnerPlay.offset(pt,35*dt*Math.hypot(x,y)/length,Math.atan2(x,-y));
  }
  P.Sky={clip,camera,spacing,formation,storm,unlocked,visitSeconds,visitWait,pool,roll,tiers,canFly,move,clue,animations};
})(window.PokeEco);
