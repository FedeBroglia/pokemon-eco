// UTC peaks calculated offline with Astronomy Engine 2.1.19 (Seasons,
// SearchGlobalSolarEclipse, SearchLunarEclipse, GeoMoon). No runtime dependency.
// Lunar columns after the label are penumbral and total half-durations in seconds,
// then geocentric sublunar latitude and east longitude at peak, in degrees.
// Catalogs: https://eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html
// https://eclipse.gsfc.nasa.gov/SEcat5/SE2001-2100.html
(function (global) {
  const PokeEco = global.PokeEco = global.PokeEco || {};
  PokeEco.skyCalendar = [
    ["2026-02-17T12:11:53Z","Solar Eclipse"],
    ["2026-03-03T11:33:40Z","Lunar Eclipse",10178,1782,6.401,-170.617],
    ["2026-03-20T14:45:36Z","Equinox (March)"],
    ["2026-06-21T08:25:00Z","Solstice (June)"],
    ["2026-08-12T17:45:46Z","Solar Eclipse"],
    ["2026-08-28T04:12:49Z","Lunar Eclipse",10153,0,-9.301,296.916],
    ["2026-09-23T00:05:38Z","Equinox (September)"],
    ["2026-12-21T20:50:22Z","Solstice (December)"],
    ["2027-02-06T15:59:32Z","Solar Eclipse"],
    ["2027-02-20T23:12:44Z","Lunar Eclipse",7252,0,9.788,14.753],
    ["2027-03-20T20:24:43Z","Equinox (March)"],
    ["2027-06-21T14:10:33Z","Solstice (June)"],
    ["2027-07-18T16:02:54Z","Lunar Eclipse",761,0,-22.34,121.267],
    ["2027-08-02T10:06:34Z","Solar Eclipse"],
    ["2027-08-17T07:13:44Z","Lunar Eclipse",6586,0,-12.411,252.108],
    ["2027-09-23T06:01:18Z","Equinox (September)"],
    ["2027-12-22T02:42:18Z","Solstice (December)"],
    ["2028-01-12T04:13:00Z","Lunar Eclipse",7544,0,22.688,-60.985],
    ["2028-01-26T15:07:42Z","Solar Eclipse"],
    ["2028-03-20T02:17:01Z","Equinox (March)"],
    ["2028-06-20T20:01:42Z","Solstice (June)"],
    ["2028-07-06T18:19:38Z","Lunar Eclipse",9343,0,-23.288,86.487],
    ["2028-07-22T02:55:24Z","Solar Eclipse"],
    ["2028-09-22T11:45:24Z","Equinox (September)"],
    ["2028-12-21T08:20:05Z","Solstice (December)"],
    ["2028-12-31T16:51:54Z","Lunar Eclipse",10107,2168,23.327,-252.084],
    ["2029-01-14T17:12:28Z","Solar Eclipse"],
    ["2029-03-20T08:01:40Z","Equinox (March)"],
    ["2029-06-12T04:04:55Z","Solar Eclipse"],
    ["2029-06-21T01:48:17Z","Solstice (June)"],
    ["2029-06-26T03:22:06Z","Lunar Eclipse",10074,3075,-23.335,-49.814],
    ["2029-07-11T15:36:03Z","Solar Eclipse"],
    ["2029-09-22T17:37:49Z","Equinox (September)"],
    ["2029-12-05T15:02:39Z","Solar Eclipse"],
    ["2029-12-20T22:41:54Z","Lunar Eclipse",10760,1648,23.085,18.968],
    ["2029-12-21T14:14:10Z","Solstice (December)"],
    ["2030-03-20T13:51:42Z","Equinox (March)"],
    ["2030-06-01T06:27:58Z","Solar Eclipse"],
    ["2030-06-15T18:33:14Z","Lunar Eclipse",8367,0,-22.563,81.791],
    ["2030-06-21T07:31:13Z","Solstice (June)"],
    ["2030-09-22T23:27:13Z","Equinox (September)"],
    ["2030-11-25T06:50:19Z","Solar Eclipse"],
    ["2030-12-09T22:27:32Z","Lunar Eclipse",8403,0,21.917,21.234],
    ["2030-12-21T20:09:35Z","Solstice (December)"],
    ["2031-03-20T19:40:51Z","Equinox (March)"],
    ["2031-05-07T03:50:47Z","Lunar Eclipse",7145,0,-17.792,-58.763],
    ["2031-05-21T07:14:49Z","Solar Eclipse"],
    ["2031-06-05T11:44:03Z","Lunar Eclipse",2915,0,-21.054,183.643],
    ["2031-06-21T13:17:00Z","Solstice (June)"],
    ["2031-09-23T05:15:17Z","Equinox (September)"],
    ["2031-10-30T07:45:19Z","Lunar Eclipse",6981,0,14.831,-120.691],
    ["2031-11-14T21:06:12Z","Solar Eclipse"],
    ["2031-12-22T01:55:47Z","Solstice (December)"],
    ["2032-03-20T01:21:49Z","Equinox (March)"],
    ["2032-04-25T15:13:29Z","Lunar Eclipse",10294,1998,-13.835,131.011],
    ["2032-05-09T13:25:23Z","Solar Eclipse"],
    ["2032-06-20T19:08:38Z","Solstice (June)"],
    ["2032-09-22T11:10:54Z","Equinox (September)"],
    ["2032-10-18T19:02:22Z","Lunar Eclipse",9482,1451,10.425,-289.467],
    ["2032-11-03T05:32:53Z","Solar Eclipse"],
    ["2032-12-21T07:56:03Z","Solstice (December)"],
    ["2033-03-20T07:22:58Z","Equinox (March)"],
    ["2033-03-30T18:01:16Z","Solar Eclipse"],
    ["2033-04-14T19:12:31Z","Lunar Eclipse",10856,1517,-9.386,72.001],
    ["2033-06-21T01:00:57Z","Solstice (June)"],
    ["2033-09-22T16:51:43Z","Equinox (September)"],
    ["2033-09-23T13:53:11Z","Solar Eclipse"],
    ["2033-10-08T10:55:02Z","Lunar Eclipse",9397,2386,5.81,-166.807],
    ["2033-12-21T13:45:28Z","Solstice (December)"],
    ["2034-03-20T10:17:27Z","Solar Eclipse"],
    ["2034-03-20T13:17:21Z","Equinox (March)"],
    ["2034-04-03T19:05:34Z","Lunar Eclipse",7988,0,-4.595,74.693],
    ["2034-06-21T06:44:18Z","Solstice (June)"],
    ["2034-09-12T16:18:03Z","Solar Eclipse"],
    ["2034-09-22T22:39:46Z","Equinox (September)"],
    ["2034-09-28T02:46:19Z","Lunar Eclipse",7483,0,1.05,-43.582],
    ["2034-12-21T19:34:09Z","Solstice (December)"],
    ["2035-02-22T09:04:43Z","Lunar Eclipse",7695,0,9.229,-133.091],
    ["2035-03-09T23:04:31Z","Solar Eclipse"],
    ["2035-03-20T19:03:20Z","Equinox (March)"],
    ["2035-06-21T12:32:54Z","Solstice (June)"],
    ["2035-08-19T01:10:55Z","Lunar Eclipse",8720,0,-12.028,-17],
    ["2035-09-02T01:55:23Z","Solar Eclipse"],
    ["2035-09-23T04:38:58Z","Equinox (September)"],
    ["2035-12-22T01:30:53Z","Solstice (December)"]
  ].map(([utc, label, penumbra, total, lat, lon]) => ({
    peak: Date.parse(utc), label, penumbra, total, lat, lon
  }));

  // Annual tables and radiant positions https://www.imo.net/files/meteor-shower/cal2027.pdf
  // and cal2026.pdf. Date-only maxima use the whole UT day as a game window.
  const showers=[
    ['Quadrantids',230,49,'2027-01-04T03:25Z'],
    ['Eta Aquariids',338,-1,'2027-05-06T09:00Z'],
    ['Southern Delta Aquariids',340,-16,'2026-07-31','2027-07-31'],
    ['Perseids',48,58,'2026-08-13T03:00Z','2027-08-13T09:00Z'],
    ['Leonids',152,22,'2026-11-17T23:45Z','2027-11-18T06:00Z'],
    ['Geminids',112,33,'2026-12-14T14:00Z','2027-12-14T20:00Z']
  ].flatMap(([name,ra,dec,...dates])=>dates.map(utc=>({name,ra,dec,
    peak:Date.parse(utc)+(utc.length===10?43200000:0),hours:utc.length===10?24:18})));
  // 2028–35 estimates at the solar longitude of each 2027 IMO peak.
  for(const [name,...dates] of [
  [
    "Quadrantids",
    "2028-01-04",
    "2029-01-03",
    "2030-01-03",
    "2031-01-04",
    "2032-01-04",
    "2033-01-03",
    "2034-01-03",
    "2035-01-04"
  ],
  [
    "Eta Aquariids",
    "2028-05-05",
    "2029-05-05",
    "2030-05-06",
    "2031-05-06",
    "2032-05-05",
    "2033-05-05",
    "2034-05-06",
    "2035-05-06"
  ],
  [
    "Southern Delta Aquariids",
    "2028-07-30",
    "2029-07-30",
    "2030-07-31",
    "2031-07-31",
    "2032-07-30",
    "2033-07-30",
    "2034-07-31",
    "2035-07-31"
  ],
  [
    "Perseids",
    "2028-08-12",
    "2029-08-12",
    "2030-08-13",
    "2031-08-13",
    "2032-08-12",
    "2033-08-12",
    "2034-08-13",
    "2035-08-13"
  ],
  [
    "Leonids",
    "2028-11-17",
    "2029-11-17",
    "2030-11-17",
    "2031-11-18",
    "2032-11-17",
    "2033-11-17",
    "2034-11-17",
    "2035-11-18"
  ],
  [
    "Geminids",
    "2028-12-14",
    "2029-12-14",
    "2030-12-14",
    "2031-12-14",
    "2032-12-14",
    "2033-12-14",
    "2034-12-14",
    "2035-12-14"
  ]
]){
    const parent=showers.find(s=>s.name===name);
    for(const date of dates)showers.push({...parent,peak:Date.parse(date)+43200000,hours:24,estimated:true});
  }
  function visible(s,env,t){
    const r=Math.PI/180;
    const angle=280.46061837+360.98564736629*(t/86400000-10957.5)+env.lon-s.ra;
    return Math.sin(env.lat*r)*Math.sin(s.dec*r)+Math.cos(env.lat*r)*Math.cos(s.dec*r)*Math.cos(angle*r)>0;
  }
  function active(env,t=Date.now()){
    if(env.conditionPreview?.calendar)return env.conditionPreview.id==='meteor'?previewShower:null;
    return env.time==='night'&&showers.find(s=>Math.abs(t-s.peak)<s.hours*3600000&&visible(s,env,t));
  }
  // Gameplay spans three local dates. Only active() controls the sky rendering.
  const localOffset=(env,t)=>(env.utcOffsetSec??PokeEco.WorldApi?.getLocalTimeInfo(new Date(t),null,env.lon)?.offsetSec??0)*1000;
  const previewShower={name:'Meteor shower',dec:0,d:0};
  function spawnShower(env,t=Date.now()){
    if(env.conditionPreview?.calendar)return env.conditionPreview.id==='meteor'?previewShower:null;
    const offset=localOffset(env,t);
    const day=ms=>Math.floor((ms+offset)/86400000);
    return env.time==='night' && showers.find(s=>Math.abs(day(t)-day(s.peak))<=1 && Math.abs(env.lat-s.dec)<90);
  }
  const migrations={
    spring:[187,315,177,191,69,43],summer:[313,314,120,170,214,213],
    autumn:[285,216,198,46,273,204],winter:[220,361,215,225,86,363]
  };
  // One local calendar drives the briefing and the wildlife. Never use the
  // wider visitor windows to decide whether an eclipse or meteor is visible.
  function calendar(env,t=Date.now()){
    const sim=env.conditionPreview;
    if(sim?.calendar){
      if(sim.id==='meteor')return {shower:previewShower};
      if(sim.season){
        const season=sim.season.toLowerCase();
        return {season,turn:{label:sim.id,d:0},migration:migrations[season]};
      }
      if(['solar','lunar','blood'].includes(sim.id))return {eclipse:{label:sim.id==='solar'?'Solar Eclipse':'Lunar Eclipse',d:0}};
      return ['valentine','christmas','halloween'].includes(sim.id)?{[sim.id]:{d:0}}:{};
    }
    const offset=localOffset(env,t);
    const day=ms=>Math.floor((ms+offset)/86400000);
    const date=new Date(+t+offset),year=date.getUTCFullYear();
    const delta=ms=>day(ms)-day(t);
    const c={};
    for(const e of PokeEco.skyCalendar){
      const d=delta(e.peak);
      if(Math.abs(d)>3)continue;
      if(/Solstice|Equinox/.test(e.label)){
        const north=['spring','summer','autumn','winter'];
        const i=['March','June','September','December'].findIndex(m=>e.label.includes(m));
        c.season=north[(i+(env.lat<0?2:0))%4];
        c.migration=migrations[c.season];c.turn={...e,d};
      }else if(Math.abs(d)<=1)c.eclipse={...e,d};
    }
    const shower=showers.find(s=>Math.abs(delta(s.peak))<=1);
    if(shower)c.shower={...shower,d:delta(shower.peak)};
    for(const [key,month,n] of [['valentine',1,14],['halloween',9,31],['christmas',11,25]]){
      const d=Date.UTC(year,month,n)/86400000-day(t);
      if(Math.abs(d)<=1)c[key]={d};
    }
    return c;
  }
  function timing(name,d){
    return name+(d===1?' is tomorrow':d===-1?' was yesterday':' is today');
  }
  function report(env,t=Date.now()){
    if(env.conditionPreview?.calendar)return 'Developer preview · '+env.conditionPreview.label;
    const c=calendar(env,t),notes=[];
    if(c.turn){
      const solar=c.turn.label.includes('Solstice');
      if(Math.abs(c.turn.d)<=1)notes.push(timing('The '+c.season+(solar?' solstice':' equinox'),c.turn.d)+
        (solar?'. Watch for '+(c.season==='summer'?'Solrock':'Lunatone')+' on land.':'. Watch for Solrock and Lunatone on land.'));
      notes.push('The '+c.season+' migration '+(c.turn.d===3?'is starting':c.turn.d===-3?'ends today':'is underway')+
        '! Look for '+({spring:'Hoppip and Roselia',summer:'Volbeat and Illumise at night',autumn:'Shroomish and Seedot',winter:'Swinub and Snorunt'})[c.season]+' in their usual habitats.');
    }
    if(c.eclipse){
      const solar=c.eclipse.label.startsWith('Solar');
      notes.push(timing('The global '+c.eclipse.label.toLowerCase()+' peak',c.eclipse.d)+'. Visibility depends on location. '+
        (solar?'Look for Solrock and unusual daytime visitors.':'Look for Lunatone and Ghost types at night.'));
    }
    if(c.shower){
      notes.push(timing('The '+c.shower.name+(c.shower.estimated?' estimated peak':' peak'),c.shower.d)+'. '+
        (Math.abs(env.lat-c.shower.dec)<90?'Look for Clefairy, Solrock and Lunatone at night.':'This shower stays below our horizon.'));
    }
    if(c.valentine)notes.push(timing('Valentine’s Day',c.valentine.d)+'. Fairy types and pink Pokémon are gathering.');
    if(c.halloween)notes.push(timing('Halloween',c.halloween.d)+'. Ghost types are out in force!');
    if(c.christmas)notes.push(timing('Christmas',c.christmas.d)+'. Watch for Delibird!');
    return notes.join(' ');
  }
  PokeEco.Meteors={showers,active,spawnShower,report,calendar,timing};
})(window);
