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
  function visible(s,env,t){
    const r=Math.PI/180;
    const angle=280.46061837+360.98564736629*(t/86400000-10957.5)+env.lon-s.ra;
    return Math.sin(env.lat*r)*Math.sin(s.dec*r)+Math.cos(env.lat*r)*Math.cos(s.dec*r)*Math.cos(angle*r)>0;
  }
  function active(env,t=Date.now()){
    return env.time==='night'&&showers.find(s=>Math.abs(t-s.peak)<s.hours*3600000&&visible(s,env,t));
  }
  function report(env,t=Date.now()){
    const day=ms=>Math.floor((ms+(env.utcOffsetSec||0)*1000)/86400000);
    const today=s=>day(s.peak)===day(t);
    const notes=[];
    for(const {label,peak} of PokeEco.skyCalendar.filter(s=>today(s)||(s.label.includes('Solstice')&&Math.abs(day(s.peak)-day(t))===1))){
      if(label.includes('Equinox'))notes.push('It’s the equinox! The Sun crosses the equator today. Day and night are nearly equal.');
      if(label.includes('Solstice')){
        const summer=label.includes('June')===(env.lat>=0);
        if(!today({peak}))notes.push('The '+(summer?'summer':'winter')+' solstice is '+(peak<t?'just past':'tomorrow')+'. Keep an eye out for '+(summer?'Solrock':'Lunatone')+' while the days are near their '+(summer?'longest':'shortest')+'.');
        else notes.push('It’s the '+(summer?'summer':'winter')+' solstice! Our hemisphere has its '+(summer?'longest':'shortest')+' day. Watch for '+(summer?'Solrock':'Lunatone')+'.');
      }
      if(label.includes('Solar'))notes.push('There’s a solar eclipse today! The Moon passes between Earth and the Sun. Only some places are in its shadow.');
      if(label.includes('Lunar'))notes.push('A lunar eclipse today! Earth’s shadow falls on the Moon. Where the Moon is above the horizon, it may look darker.');
    }
    for(const s of showers.filter(today))notes.push('The '+s.name+' peak today! Earth passes through a trail of dust. Those tiny grains light up as shooting stars.'+
      (Math.abs(env.lat-s.dec)<90?' Look for Clefairy near a clear night sky.':' This shower stays below our horizon.'));
    return notes.join(' ');
  }
  PokeEco.Meteors={showers,active,report};
})(window);
