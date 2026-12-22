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
  const paused=id=>[352,235,290,291,292].includes(Number(id));
  const blockedInWild=id=>paused(id) || eggOnly(id) || reserved(id);
  function reserved(id) {
    const sp = P.Data.SPECIES_BY_ID[id];
    return !!(siteFor(id) || sp?.stage === 0 || sp?.legendary || sp?.mythical || sp?.ultraBeast);
  }

  // Only called after the existing periodic trainer roll succeeds. Services have a separate roll.
  const classes = [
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
    const weights=classes.map(c=>({...c,w:c.weight(ctx)}));
    const pools={};
    for(const group of ['water','land']) {
      const groupRows=weights.filter(c=>c.group===group);
      const total=groupRows.reduce((n,c)=>n+c.w,0);
      const share=shore ? (group==='water' ? .9 : .1) : group==='water'?0:1;
      for(const c of groupRows) pools[c.kind]=share*c.w/Math.max(1,total);
    }
    return pools;
  }
  function chooseTrainer(pool,roll=Math.random()) {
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
  P.FieldRules={paused,eggOnly,blockedInWild,generationOf,matchesGeneration,sites,siteFor,reserved,landmarkMatches,frozenSummit,trainerPool,chooseTrainer};
})(window.PokeEco);
