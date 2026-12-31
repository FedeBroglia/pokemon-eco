// All stars are previews. No landmark species can be rolled by a wild encounter source.
(function(P){
  const sites = [
    {"id":380,"name":"Latias","country":"Italy","place":"Rialto Bridge, Venice","lat":45.438,"lon":12.3359,"radius":700,"preview":true,"provisional":true},
    {"id":381,"name":"Latios","country":"Italy","place":"Punta della Dogana, Venice","lat":45.431,"lon":12.3367,"radius":700,"preview":true,"provisional":true},
    {"id":803,"name":"Poipole","country":"Singapore","place":"Gardens by the Bay, Supertree Grove","lat":1.2816,"lon":103.8636,"radius":700,"preview":true,"provisional":true},
    {"id":804,"name":"Naganadel","country":"Singapore","place":"Helix Bridge, Marina Bay","lat":1.2878,"lon":103.8617,"radius":700,"preview":true,"provisional":true},
    {"id":251,"name":"Celebi","country":"Japan","place":"Shiratani Unsuikyo, Yakushima","lat":30.379,"lon":130.574,"radius":700,"preview":true,"provisional":true},
    {"id":385,"name":"Jirachi","country":"Japan","place":"Sendai, Tanabata festival area","lat":38.261,"lon":140.875,"radius":700,"preview":true,"provisional":true},
    {"id":386,"name":"Deoxys","country":"United States","place":"Meteor Crater Visitor Center, Arizona","lat":35.027,"lon":-111.023,"radius":700,"preview":true,"provisional":true},
    {"id":646,"name":"Kyurem","country":"Antarctica","place":"Antarctic Peninsula","lat":-63.4,"lon":-57,"radius":700,"preview":true},
    {"id":641,"name":"Tornadus","country":"Argentina","place":"El Chaltén, Patagonia (Mount Fitz Roy viewpoint)","lat":-49.30028,"lon":-72.92019,"radius":700,"preview":true},
    {"id":806,"name":"Blacephalon","country":"Australia","place":"New South Wales (Quarry Wharf, likely near Moruya)","lat":-35.91148,"lon":150.1321,"radius":700,"preview":true},
    {"id":382,"name":"Kyogre","country":"Australia","place":"Cairns, Queensland (Reef Fleet Terminal)","lat":-16.922,"lon":145.781,"radius":700,"preview":true},
    {"id":894,"name":"Regieleki","country":"Australia","place":"Launceston, Tasmania (Duck Reach Power Station)","lat":-41.447,"lon":147.11,"radius":700,"preview":true},
    {"id":793,"name":"Nihilego","country":"Bermuda or Cayman Islands","place":"Crystal Caves (Hamilton Parish, Bermuda, or North Side, Grand Cayman)","lat":32.34956,"lon":-64.71337,"radius":700,"preview":true},
    {"id":488,"name":"Cresselia","country":"Canada","place":"Jasper, Alberta (Jasper Visitor Information Centre)","lat":52.877,"lon":-118.082,"radius":700,"preview":true},
    {"id":243,"name":"Raikou","country":"Canada / United States","place":"Niagara Falls (Ontario–New York border)","lat":43.081,"lon":-79.075,"radius":700,"preview":true},
    {"id":792,"name":"Lunala","country":"Chile","place":"San Pedro de Atacama (Valle de la Luna)","lat":-22.91,"lon":-68.29,"radius":700,"preview":true},
    {"id":788,"name":"Tapu Fini","country":"Cook Islands","place":"Arutanga, Aitutaki (Aitutaki Tourism Centre)","lat":-21.207,"lon":-159.801,"radius":700,"preview":true},
    {"id":795,"name":"Pheromosa","country":"Costa Rica","place":"Dulce Nombre, Cartago (Lankester Botanical Garden)","lat":9.839,"lon":-83.89,"radius":700,"preview":true},
    {"id":791,"name":"Solgaleo","country":"Croatia","place":"Zadar (Greeting to the Sun)","lat":44.117,"lon":15.22,"radius":700,"preview":true},
    {"id":805,"name":"Stakataka","country":"Egypt","place":"Luxor (Luxor Temple)","lat":25.699,"lon":32.64,"radius":700,"preview":true},
    {"id":144,"name":"Articuno","country":"France","place":"Chamonix (Aiguille du Midi)","lat":45.87867,"lon":6.88737,"radius":600,"preview":true},
    {"id":644,"name":"Zekrom","country":"Germany","place":"Black Forest, Baden-Württemberg","lat":48,"lon":8,"radius":700,"preview":true},
    {"id":484,"name":"Palkia","country":"Greece","place":"Delphi (Temple of Apollo)","lat":38.482,"lon":22.501,"radius":700,"preview":true},
    {"id":486,"name":"Regigigas","country":"Iceland","place":"Bláskógabyggð (Thingvellir National Park)","lat":64.256,"lon":-21.13,"radius":700,"preview":true},
    {"id":245,"name":"Suicune","country":"India","place":"Kochi, Kerala (Kochi Water Metro)","lat":9.97,"lon":76.29,"radius":700,"preview":true},
    {"id":895,"name":"Regidrago","country":"Indonesia","place":"Labuan Bajo, Flores (harbor gateway)","lat":-8.49,"lon":119.875,"radius":700,"preview":true},
    {"id":643,"name":"Reshiram","country":"Indonesia","place":"Near Ciwidey, West Java (Kawah Putih crater lake)","lat":-7.166,"lon":107.402,"radius":700,"preview":true},
    {"id":244,"name":"Entei","country":"Italy","place":"Near Nicolosi, Sicily (Silvestri Craters on Mount Etna)","lat":37.699,"lon":15.001,"radius":700,"preview":true},
    {"id":487,"name":"Giratina","country":"Italy","place":"Cerveteri (Banditaccia Necropolis)","lat":42.006,"lon":12.099,"radius":700,"preview":true},
    {"id":797,"name":"Celesteela","country":"Japan","place":"Arashiyama, Kyoto (bamboo forest path)","lat":35.017,"lon":135.671,"radius":700,"preview":true},
    {"id":250,"name":"Ho-Oh","country":"Japan","place":"Uji, Kyoto Prefecture (Uji Park)","lat":34.886,"lon":135.81,"radius":700,"preview":true},
    {"id":798,"name":"Kartana","country":"Japan","place":"Echizen, Fukui Prefecture (Echizen Washi Village)","lat":35.903,"lon":136.18,"radius":700,"preview":true},
    {"id":787,"name":"Tapu Bulu","country":"Japan","place":"Yakushima, Kagoshima Prefecture (Kigen Sugi cedar)","lat":30.358,"lon":130.593,"radius":700,"preview":true},
    {"id":786,"name":"Tapu Lele","country":"Maldives","place":"Malé (Sultan Park)","lat":4.176,"lon":73.509,"radius":700,"preview":true},
    {"id":379,"name":"Registeel","country":"Mexico","place":"Monterrey (Parque Fundidora)","lat":25.678,"lon":-100.284,"radius":700,"preview":true},
    {"id":640,"name":"Virizion","country":"Mongolia","place":"Kharkhorin (Kharakhorum Museum)","lat":47.198,"lon":102.83,"radius":700,"preview":true},
    {"id":638,"name":"Cobalion","country":"Morocco","place":"Aït Benhaddou, near Ouarzazate","lat":31.048,"lon":-7.13,"radius":700,"preview":true},
    {"id":717,"name":"Yveltal","country":"Namibia","place":"Sossusvlei area (Deadvlei viewing area)","lat":-24.758,"lon":15.29,"radius":700,"preview":true},
    {"id":384,"name":"Rayquaza","country":"Nepal","place":"Nagarkot (Nagarkot View Tower)","lat":27.69217,"lon":85.5199,"radius":700,"preview":true},
    {"id":378,"name":"Regice","country":"Norway","place":"Near Longyearbyen, Svalbard","lat":78.22,"lon":15.64,"radius":700,"preview":true},
    {"id":799,"name":"Guzzlord","country":"Portugal","place":"Furnas, São Miguel, Azores (volcanic vents by Lagoa das Furnas)","lat":37.773,"lon":-25.305,"radius":700,"preview":true},
    {"id":249,"name":"Lugia","country":"Portugal","place":"Nazaré (Praia do Norte / Sítio da Nazaré)","lat":39.61,"lon":-9.086,"radius":700,"preview":true},
    {"id":796,"name":"Xurkitree","country":"Singapore","place":"Singapore (Supertree Grove at Gardens by the Bay)","lat":1.282,"lon":103.864,"radius":700,"preview":true},
    {"id":481,"name":"Mesprit","country":"Slovenia","place":"Bled (Lake Bled)","lat":46.368,"lon":14.094,"radius":700,"preview":true},
    {"id":146,"name":"Moltres","country":"South Korea","place":"Seogwipo, Jeju Island (Yeongsil Trail on Hallasan)","lat":33.3402,"lon":126.4792,"radius":1800,"preview":true},
    {"id":485,"name":"Heatran","country":"Spain","place":"Haría, Lanzarote (Cueva de los Verdes)","lat":29.161,"lon":-13.438,"radius":700,"preview":true},
    {"id":639,"name":"Terrakion","country":"Spain","place":"Antequera, Málaga province (El Torcal de Antequera)","lat":36.953,"lon":-4.545,"radius":700,"preview":true},
    {"id":716,"name":"Xerneas","country":"Sweden","place":"Gamla Uppsala (Site of the Sacred Tree at Uppsala — Yggdrasil lore; custom swap from Angel Oak, South Carolina)","lat":59.8995,"lon":17.6319,"radius":700,"preview":true},
    {"id":642,"name":"Thundurus","country":"Switzerland","place":"Schwägalp (Säntis cable car base station)","lat":47.2561,"lon":9.3182,"radius":700,"preview":true},
    {"id":480,"name":"Uxie","country":"Taiwan","place":"Yuchi Township, Nantou County (Sun Moon Lake)","lat":23.865,"lon":120.915,"radius":700,"preview":true},
    {"id":800,"name":"Necrozma","country":"Turkey","place":"Kaymaklı, Cappadocia (Kaymaklı Underground City)","lat":38.46,"lon":34.752,"radius":700,"preview":true},
    {"id":483,"name":"Dialga","country":"United Kingdom","place":"Greenwich, London (Royal Observatory)","lat":51.478,"lon":-0.0015,"radius":700,"preview":true},
    {"id":377,"name":"Regirock","country":"United Kingdom","place":"Near Bushmills, Northern Ireland (Giant's Causeway)","lat":55.234,"lon":-6.515,"radius":700,"preview":true},
    {"id":482,"name":"Azelf","country":"United States","place":"Rim Village, Oregon (Crater Lake Rim Visitor Center)","lat":42.91,"lon":-122.14,"radius":700,"preview":true},
    {"id":794,"name":"Buzzwole","country":"United States","place":"Los Angeles, California (Venice Beach)","lat":33.985,"lon":-118.47,"radius":700,"preview":true},
    {"id":383,"name":"Groudon","country":"United States","place":"Yellowstone National Park, Wyoming","lat":44.46,"lon":-110.828,"radius":700,"preview":true},
    {"id":645,"name":"Landorus","country":"United States","place":"Near Strong City, Kansas (Spring Hill Ranch)","lat":38.43,"lon":-96.561,"radius":700,"preview":true},
    {"id":150,"name":"Mewtwo","country":"United States","place":"New York City, New York (Times Square)","lat":40.758,"lon":-73.9855,"radius":700,"preview":true},
    {"id":785,"name":"Tapu Koko","country":"United States","place":"Honolulu, Hawaii (Tantalus Lookout)","lat":21.332,"lon":-157.82,"radius":700,"preview":true},
    {"id":145,"name":"Zapdos","country":"United States","place":"Near Boulder City, Nevada (Hoover Dam, Nevada–Arizona border)","lat":36.01609,"lon":-114.73804,"radius":700,"preview":true},
    {"id":151,"name":"Mew","country":"Brazil","place":"Amazon rainforest, near the Museu da Amazônia in Manaus","lat":-3.00719,"lon":-59.93985,"radius":2500,"preview":true}
  ];
  const frozenSummit = e => e.elevationM >= 3000 && e.tempC <= 0 && (e.snowDepthM >= .02 || e.biome === 'glacier');
  const byId = new Map(sites.map(site => [site.id,site]));
  const siteFor = id => byId.get(Number(id));
  const eggOnly=id=>P.Data.hooks['Baby egg'].includes(Number(id));
  const metres=(a,b)=>P.WorldApi.haversineMeters(...a,...b);
  function paintRoute(paths,origin,dry){
    // Join only shared map nodes. Never connect two paths just because they run close together.
    const graph=new Map(),nodes=new Map();
    function node(p){
      const k=p.join(',');
      if(!nodes.has(k)){nodes.set(k,p);graph.set(p,new Set());}
      return nodes.get(k);
    }
    for(const {points} of paths){
      for(let i=1;i<points.length&&graph.size<4096;i++){
        const a=node(points[i-1]),b=node(points[i]);
        const length=metres(a,b);
        if(!length||length>750)continue;
        const n=Math.ceil(length/6);
        let prev=a;
        for(let j=1;j<=n;j++){
          const q=j===n?b:a.map((v,k)=>v+(b[k]-v)*j/n);
          if(j!==n)graph.set(q,new Set());
          graph.get(prev).add(q);graph.get(q).add(prev);prev=q;
        }
      }
    }
    const starts=[...graph.keys()].filter(p=>metres(origin,p)<=36).sort((a,b)=>metres(origin,a)-metres(origin,b));
    const checked=new Map();
    const safe=p=>{
      if(!checked.has(p))checked.set(p,dry(...p)===true);
      return checked.get(p);
    };
    // Search the existing pedestrian network in both directions from a nearby point.
    // The player can discover a route midway along it.
    for(const root of starts.slice(0,5)){
      if(!safe(root))continue;
      const seen=new Set([root]),queue=[{p:root,path:[root],length:0}],arms=[];
      for(let i=0;i<queue.length&&i<1400;i++){
        const {p,path,length}=queue[i];
        for(const next of graph.get(p)){
          if(seen.has(next))continue;
          seen.add(next);
          const d=length+metres(p,next);
          if(d>440||!safe(next))continue;
          const arm={p:next,path:[...path,next],length:d};
          queue.push(arm);
          if(d>=340&&metres(root,next)>315)return arm.path;
          for(const other of arms){
            if(other.path[1]===arm.path[1]||d+other.length<340||d+other.length>440)continue;
            if(metres(other.p,next)>315)return other.path.slice(1).reverse().concat(arm.path);
          }
          if((d>30&&graph.get(next).size!==2)||arm.path.length%4===0)arms.push(arm);
        }
      }
    }
  }
  function nearPaint(path,point,range){
    return path.some(p=>metres(p,point)<=range);
  }
  // Decide once at discovery. -1 keeps both ends open until the first arrival.
  function paintDestination(path,origin){
    const last=path.length-1;
    if(metres(origin,path[0])<=50)return last;
    if(metres(origin,path[last])<=50)return 0;
    return -1;
  }
  function reachPaint(s,point){
    if(!s.paint||s.paintDone)return;
    for(const i of [0,s.paint.length-1]){
      if(s.paintEnd>=0&&i!==s.paintEnd)continue;
      if(metres(point,s.paint[i])<=45){
        s.paintEnd=i;
        s.paintDone=true;
        return s.paint[i];
      }
    }
  }
  // Reserved for future missions that require actually following the path.
  function followPaint(s,point){
    // Credit nearby sections, not a prescribed sequence of taps or exact GPS fixes.
    // Walking back over a section never increases coverage.
    const path=s.paint;
    if(!path||s.paintDone)return;
    const marks=s.paintCoverage??=Array(path.length).fill(false);
    let count=0;
    for(let i=0;i<path.length;i++){
      if(!marks[i]&&metres(path[i],point)<=24)marks[i]=true;
      if(marks[i])count++;
    }
    if(count<path.length*.8)return;
    const last=path.length-1;
    for(const i of [0,last]){
      if(marks[last-i]&&metres(point,path[i])<=45){
        s.paintDone=true;
        return path[i];
      }
    }
  }
  const paused=(id,source)=>Number(id)===235&&source!=='paint';
  const blockedInWild=(id,source)=>paused(id,source)||eggOnly(id)||reserved(id)||[291,292].includes(+id)||(+id===290&&source!=='dig');
  function reserved(id) {
    const sp = P.Data.SPECIES_BY_ID[id];
    return !!(siteFor(id) || sp?.stage === 0 || sp?.legendary || sp?.mythical || sp?.ultraBeast);
  }

  // Only called after the existing periodic trainer roll succeeds. Services have a separate roll.
  // Visiting challengers never become contacts. Task keys are for future in-person requests.
  const visitors=Object.fromEntries([
    ["biker","Biker",1,"city industrial grassland","cycling",[88,109,77,81],[89,110,78,82],"streak","Taking a break too? My team likes a battle between rides.","You took the lead and held it.","Time to get back on the road!"],
    ["ranger","Pokémon Ranger",1,"forest wetland mountain","explore",[58,263,261,252],[59,264,262,254],"different","Hello there! I’m finishing my patrol. How about a friendly match?","Your team works well together.","I’ll check the far end of the trail. Safe travels!"],
    ["aroma_lady","Aroma Lady",-1,"park forest farmland","harvest",[43,69,315,187],[45,71,315,189],"harvest","Hello! My Pokémon followed the scent of berries here. Care for a battle?","That was worth stopping for!","I’ll leave you to enjoy the flowers."],
    ["jogger","Jogger",-1,"park city grassland","running",[19,84,161,263],[20,85,162,264],"wild","Hey! I’ve finished my lap. Could we squeeze in a battle?","You set quite a pace!","I’m off to cool down. See you around!"],
    ["triathlete","Triathlete",1,"beach grassland park","mixed",[60,276,309,54],[61,277,310,55],"finish","Hi! My team has been practicing for the relay. Will you test us?","Your finish was especially strong.","Back to training for us!"],
    ["sailor","Sailor",0,"beach wetland","fish",[72,66,278,98],[73,67,279,99],"hook","Ahoy! We’ve got a little time ashore. Fancy a match?","You kept your footing through all that!","I’d better get back to the crew.","gym_sailor"],
    ["black_belt","Black Belt",2,"mountain city cave","wins",[66,56,296,307],[67,57,297,308],"stronger","Hello, Trainer. Would you spar with us? We’re working on our timing.","You read our moves well.","Thank you for the lesson.","gym_black_belt"],
    ["channeler","Channeler",0,"forest cave wetland","night",[92,200,355,353],[93,200,356,354],"night","Hello. Did you hear that little laugh? My Ghost Pokémon are eager for a match.","They’ve had their fun now.","Enjoy the rest of your walk.","gym_channeler"],
    ["psychic","Psychic",1,"city park mountain","still",[63,96,177,280],[64,97,178,281],"status","Good to meet you. I had a feeling I’d find a Trainer here. Shall we battle?","I didn’t see that last move coming!","Let’s see where the path takes us next."]
  ].map(([kind,name,offset,terrain,action,early,late,task,hello,bye,leave,sheet=kind])=>
    [kind,{name,offset,terrain:terrain.split(' '),action,early,late,task,hello,bye,leave,sheet,visitor:true}]));
  function activityTrainer(activity,shore,now=Date.now()){
    const recent=k=>activity[k]>now-180000;
    if(recent('cycling')&&recent('running'))return 'triathlete';
    return Object.keys(visitors).find(k=>recent(visitors[k].action)&&(k!=='sailor'||shore));
  }
  const classes = [
    ...Object.entries(visitors).map(([kind,v])=>({kind,group:kind==='sailor'?'water':'land',
      weight:({env,shore})=>kind==='sailor' ? (shore && !env.onWater && env.biome ? .65 : 0) : v.terrain.includes(env.biome) ? .22 : 0})),
    {kind:'fisherman', group:'water', weight: ctx => ctx.fishing && ctx.shore ? 1 : 0},
    {kind:'swimmer', group:'water', weight: c=>c.shore && c.env.biome ? (c.env.onWater ? 3 : .7) : 0},
    {kind:'bug_catcher', group:'land', weight: ctx => ctx.bugs > 0 ? Math.min(1,ctx.bugs/12) : 0},
    {kind:'hiker',group:'land',weight:c=>['cave','mountain','volcanic','desert','glacier','alpine'].includes(c.env.biome) ? 1.5 : c.env.elevationM>700 ? .4 : 0},
    {kind:'breeder',group:'land',weight:c=>['park','farmland','grassland'].includes(c.env.biome) ? .65 : c.env.osmTags?.includes('garden') ? .5 : 0},
    {kind:'bird_keeper',group:'land',weight:c=>['park','forest','grassland','wetland','beach','farmland'].includes(c.env.biome) ? (c.env.time==='night' ? .08:.5) : 0},
    {kind:'ace_trainer',group:'land',weight:c=>c.env.biome ? (['city','industrial'].includes(c.env.biome) ? .7 : .16) : 0}
  ];
  function trainerPool(env,rows,shore,fishing) {
    const bugs=(rows||[]).reduce((sum,r)=>sum+(r.species.types.includes('Bug') ? r.percent : 0),0);
    const ctx={env,bugs,shore,fishing};
    const morning=env.time==='day' && env.localHour<10;
    const twilight=['dawn','dusk'].includes(env.time);
    const rain=['rain','thunderstorm','storm'].includes(env.weather);
    const night=env.time==='night',clear=['clear','partly_cloudy'].includes(env.weather);
    const preference={fisherman:(twilight||morning?5:night?4:1)*(rain?1.4:1),
      swimmer:1,channeler:night?4:1,psychic:env.weather==='fog'?3:1,
      bird_keeper:morning||env.time==='dawn'?3:1,hiker:clear?2:1,biker:clear?2:1,
      bug_catcher:rain?2:1,aroma_lady:rain?2.5:1,sailor:env.weather==='windy'?3:1};
    const weights=classes.map(c=>({...c,w:c.weight(ctx)*(preference[c.kind]||1)}));
    const pools={};
    for(const group of ['water','land']) {
      const groupRows=weights.filter(c=>c.group===group);
      const total=groupRows.reduce((n,c)=>n+c.w,0);
      const share=shore ? (group==='water' ? .9 : .1) : group==='water'?0:1;
      for(const c of groupRows) pools[c.kind]=share*c.w/Math.max(1,total);
    }
    return pools;
  }
  function chooseTrainer(pool,roll=Math.random(),previous) {
    // Move 75% of the last victor's class weight to other eligible visitors.
    // Preserve the total probability (including the possibility of no visitor).
    if(previous&&pool[previous]){
      const rest=Object.values(pool).reduce((n,w)=>n+w,0)-pool[previous];
      if(rest>1e-8){
        const extra=pool[previous]*.75/rest;
        pool=Object.fromEntries(Object.entries(pool).map(([id,w])=>[id,w*(id===previous ? .25:1+extra)]));
      }
    }
    for(const [key,p] of Object.entries(pool)) if((roll-=p)<0) return key;
    return null;
  }
  function landmarkMatches(input) {
    const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
    const query = normalize(input);
    if (query.length < 2) return [];
    return sites.filter(site=>normalize(site.name).startsWith(query))
      .sort((a,b)=>Number(normalize(b.name)===query)-Number(normalize(a.name)===query));
  }

  const generationEnds = [151,251,386,493,649,721,809,905,1025];
  function generationOf(id) {
    return id > 0 ? generationEnds.findIndex(end => id <= end) + 1 : 0;
  }
  function matchesGeneration(id, generation) {
    return !generation || generationOf(id) === Number(generation);
  }
  // About six screen pixels per ground metre at normal close zoom.
  // Compress distant props slightly for legibility. At cinematic zooms
  // approach a soft limit so a nearby pickup cannot dominate the frame.
  function propScale(kind,pixelsPerMetre){
    const near=kind==='item_ball'?1.14:kind==='water_ripple'?1.32:1.04;
    const distanceScale=Math.max(0,pixelsPerMetre)/6;
    return near*(distanceScale<=1?distanceScale**.68:
      1+.5*(1-Math.exp(-1.36*(distanceScale-1))));
  }
  function pickupOpacity(d,start,end){
    const x=Math.min(1,Math.max(0,(d-start)/(end-start)));
    if(x<=.5)return 1;
    const t=Math.min(1,(x-.5)*3);
    return x<5/6 ? 1-.35*t*t*(3-2*t) : .65*6*(1-x);
  }
  function stepAway(s,dt,now){
    const fleeing=s.moveState==='fleeing';
    if(fleeing&&s.phaseUntil<=now||s.departAt&&s.departAt<=now)return false;
    s.dirtyPosition=false;
    if(s.moveState==='idle'&&s.phaseUntil<now&&!s.isBridgeSnorlax&&!s.encounter?.fieldMove&&!s.isTerritorial){
      s.moveState='moving';s.phaseUntil=now+1800;
      s.headingRad=(s.headingRad||0)+Math.PI*.79;
    }
    if(!['moving','fleeing','departing'].includes(s.moveState))return true;
    if(s.moveState==='moving'&&!s.isMigration&&s.phaseUntil<now){s.moveState='idle';s.phaseUntil=now+4000;return true;}
    const step=dt*(fleeing?Math.max(8.5,(s.speedMs||2.4)*4):s.speedMs||1.8);
    s.lat+=Math.cos(s.headingRad||0)*step/111320;
    s.lon+=Math.sin(s.headingRad||0)*step/(111320*Math.max(.2,Math.cos(s.lat*Math.PI/180)));
    s.dirtyPosition=true;
    return true;
  }
  const hotheads=new Set([19,161,261,263,56,209,39,23,52,58,66,74,111,183,216,228,288,304,309,322,335,336]);
  function enragedRoll(save,enc,now,random=Math.random){
    return !!save.bag.old_rod && now>=(save.rageNext||0)&&now>=(save.repelUntil||0)&&
      hotheads.has(enc.speciesId)&&random()<.005;
  }
  function calm(save,enc,now){
    if(enc?.rage!=='field'||enc.combatState?.hp!==0)return false;
    delete enc.rage;
    enc.calmed=true;
    enc.wildBehavior='idling';
    const m=enc.combatState;
    m.status=null;
    m.hp=Math.max(1,Math.ceil(m.maxHp*.25));
    save.calmSpawnUntil=now+300000;
    save.rageNext=now+900000;
    return true;
  }
  // Resolve only visual overlaps. Never feed an offset back into a GPS coordinate.
  function separatePins(pins){
    let maxRadius=0;
    for(const pin of pins){
      pin.dx=pin.dy=0;
      maxRadius=Math.max(maxRadius,pin.r);
    }
    const byX=(a,b)=>a.x+a.dx-b.x-b.dx;
    const shift=(pin,x,y)=>{
      const dx=pin.dx+x,dy=pin.dy+y;
      const scale=Math.min(1,Math.min(32,pin.r*2)/(Math.hypot(dx,dy)||1));
      pin.dx=dx*scale;pin.dy=dy*scale;
    };
    for(let pass=0;pass<3;pass++){
      pins.sort(byX);
      let moved=false;
      for(let i=0;i<pins.length;i++){
        const a=pins[i];
        for(let j=i+1;j<pins.length;j++){
          const b=pins[j],gap=a.r+b.r;
          const x=b.x+b.dx-a.x-a.dx;
          if(x>a.r+maxRadius)break;
          const y=b.y+b.dy-a.y-a.dy;
          if((a.fixed&&b.fixed)||Math.abs(y)>=gap)continue;
          const d=Math.hypot(x,y);
          if(d>=gap-.1)continue;
          const move=(gap-d)/(a.fixed||b.fixed?1:2);
          // Equal centres need a deterministic push, even if both are stationary.
          const dx=d?move*x/d:move,dy=d?move*y/d:0;
          if(!a.fixed)shift(a,-dx,-dy);
          if(!b.fixed)shift(b,dx,dy);
          moved=true;
        }
      }
      if(!moved)break;
    }
  }
  // A charge can reach battle range without ever targeting the trainer's feet.
  const charge={stop:4,range:6};
  function keepChargeGap(s,player){
    const east=111320*Math.max(.2,Math.cos(player.lat*Math.PI/180));
    const x=(s.lon-player.lon)*east,y=(s.lat-player.lat)*111320;
    const distance=Math.hypot(x,y);
    if(distance>=charge.stop-.0001)return false;
    // A GPS update can drop the player exactly on a chaser. Back it up
    // along its last approach rather than choosing a new direction each tick.
    const angle=distance>.01?Math.atan2(x,y):(s.headingRad||0)+Math.PI;
    s.lon=player.lon+Math.sin(angle)*charge.stop/east;
    s.lat=player.lat+Math.cos(angle)*charge.stop/111320;
    return true;
  }
  P.FieldRules={charge,keepChargeGap,separatePins,enragedRoll,calm,paintRoute,nearPaint,paintDestination,reachPaint,followPaint,stepAway,visitors,activityTrainer,propScale,pickupOpacity,paused,eggOnly,blockedInWild,generationOf,matchesGeneration,sites,siteFor,reserved,landmarkMatches,frozenSummit,trainerPool,chooseTrainer};
})(window.PokeEco);
