// Developer-only environment patches. Keep the real coordinates, clock, badges
// and service responses intact. Only the applied values are copied into the field.
(function(P){
  'use strict';
  const skyTurns=['Equinox (March)','Solstice (June)','Equinox (September)','Solstice (December)'];
  const seasons=['Spring','Summer','Autumn','Winter'];
  const moons=['new','waxing_crescent','first_quarter','waxing_gibbous','full','waning_gibbous','last_quarter','waning_crescent'];
  const groups={
    'Weather':{
      clear:['Clear skies'],partly_cloudy:['Partly cloudy'],cloudy:['Overcast'],windy:['Windy'],
      rain:['Rain',{rainMm:2}],downpour:['Heavy downpour',{weather:'rain',rainMm:12}],
      storm:['Thunderstorm',{weather:'rain',thunderstorm:true,rainMm:8,windKmh:32,windGustKmh:54}],
      snow:['Snow',{tempC:-3,snowDepthM:.2}],fog:['Fog'],gusts:['Strong gusts',{weather:'windy',windKmh:55,windGustKmh:85}],
      afterRain:['After rain',{weather:'partly_cloudy',soilMoisture:.45,humidity:81}],
      change:['Sudden weather change',{weather:'rain',rainMm:3}]
    },
    'Temperature and ground':{
      deepFreeze:['Extreme cold · −25 °C',{tempC:-25,snowDepthM:.4}],cold:['Cold snap · 2 °C',{tempC:2}],
      cool:['Cool day · 10 °C',{tempC:10,time:'day'}],warm:['Warm day · 27 °C',{tempC:27,time:'day'}],
      heat:['Heat wave · 41 °C',{tempC:41,time:'day',humidity:29,uvIndex:10}],
      humid:['Extreme humidity',{humidity:99}],uv:['High UV',{uvIndex:11,time:'day'}],
      shade:['Low UV',{uvIndex:1,time:'day',weather:'cloudy'}],pollen:['High pollen',{pollen:75}],
      snowpack:['Snow on the ground',{tempC:1,snowDepthM:.45}],
      damp:['Damp ground',{soilMoisture:.46}],smog:['Smog',{pm10:102,dust:37,weather:'cloudy'}]
    },
    'Regional weather':{
      coastal:['Coastal fog',{weather:'fog',region:'fog'}],
      sand:['Dust storm',{weather:'windy',windKmh:46,windGustKmh:65,humidity:21,dust:132,pm10:145,region:'dust'}],
      monsoon:['Monsoon rains',{weather:'rain',tempC:29,rainMm:13,humidity:96,rainHistory:[25,13,15],region:'monsoon'}],
      flood:['High water / flooding',{weather:'rain',rainMm:5,soilMoisture:.48,rainHistory:[41,27,25],region:'highWater'}]
    },
    'Time and wildlife':{
      dawn:['Dawn',{time:'dawn'}],chorus:['Dawn chorus',{time:'dawn'}],day:['Day',{time:'day'}],
      noon:['Midday',{time:'day',uvIndex:8}],dusk:['Dusk',{time:'dusk'}],night:['Night',{time:'night'}]
    },
    'Seasons':Object.fromEntries(seasons.map(s=>[s,[s,{season:s}]])),
    'Moon phases':Object.fromEntries(moons.map(m=>[m,[m.replaceAll('_',' ')+' moon',{time:'night',moon:m}]])),
    'Astronomy':{
      solar:['Solar eclipse',{time:'day',moon:'new',astroEvent:'Solar Eclipse'}],
      lunar:['Lunar eclipse',{time:'night',moon:'full',astroEvent:'Lunar Eclipse'}],
      blood:['Blood Moon',{time:'night',moon:'full',astroEvent:'Blood Moon'}],
      meteor:['Meteor shower',{time:'night'}],
      ...Object.fromEntries(skyTurns.map(s=>[s,[s,{astroEvent:s}]]))
    },
    'Calendar visitors':{
      valentine:['Valentine’s Day'],halloween:['Halloween',{time:'night'}],christmas:['Christmas',{tempC:4}],
      birthday:['Trainer birthday',{birthdayActive:true}],anniversary:['Journey anniversary',{anniversaryActive:true}],
      friday:['Friday · Lapras']
    }
  };
  const choices=Object.assign({},...Object.values(groups));
  const codes={clear:0,partly_cloudy:2,cloudy:3,windy:2,rain:63,snow:73,fog:45};
  const keys='weather weatherLabel weatherSource wmoCode tempC rainMm cloudCoverPct thunderstorm snowDepthM humidity windKmh windFromDeg windGustKmh uvIndex soilMoisture pollen pm10 dust rainHistory lastRainAt'.split(' ');
  const clock='time moon moonName moonWindowLabel moonIlluminationPct season astroEvent birthdayActive anniversaryActive'.split(' ');
  const snapshot=(o,fields=keys)=>Object.fromEntries(fields.map(k=>[k,o[k]]));
  function patch(id,base,custom={},now=Date.now()){
    const [label,v={}]=choices[id],{region,...props}=v;
    const weather=props.weather||(id in codes?id:'clear');
    const rainy=weather==='rain',wet=rainy||weather==='fog';
    const turn=skyTurns.indexOf(v.astroEvent);
    const season=v.season||(turn<0?null:seasons[(turn+(base.lat<0?2:0))%4]);
    const result={
      weather,weatherSource:'Simulation',weatherLabel:label,wmoCode:v.thunderstorm?95:codes[weather],
      tempC:20,rainMm:0,rainHistory:[],windKmh:weather==='windy'?45:10,windGustKmh:weather==='windy'?60:14,
      cloudCoverPct:weather==='clear'?0:weather==='partly_cloudy'?40:weather==='windy'?35:95,
      thunderstorm:false,humidity:wet?94:55,snowDepthM:0,uvIndex:4,soilMoisture:.2,pollen:0,dust:4,pm10:10,
      lastRainAt:id==='afterRain'?now-1800000:0,weatherChangedAt:id==='change'?now:0,
      ...props,...custom
    };
    if(result.rainMm>0&&weather!=='rain'){result.weather='rain';result.wmoCode=63;result.cloudCoverPct=95;}
    if(season)result.season=season;
    const lunar=moons.indexOf(v.moon);
    if(lunar>=0){
      result.moonName=v.moon.replaceAll('_',' ')+' moon';result.moonWindowLabel='';
      result.moonIlluminationPct=Math.round(50-50*Math.cos(lunar*Math.PI/4));
    }
    const calendar=turn>=0||!!v.astroEvent||id==='meteor'||id in groups['Calendar visitors']||lunar>=0;
    if(calendar&&!v.astroEvent)result.astroEvent=null;
    result.conditionPreview={id,label,region,season,calendar,time:result.time,cycle:lunar<0?null:lunar/8};
    return result;
  }
  P.Conditions={groups,choices,clock,snapshot,patch};
})(window.PokeEco);
