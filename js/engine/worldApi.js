/* ==========================================================================
 * Pokémon Eco — Real-World Data Layer
 * GPS, Open-Meteo Forecast (weather, UV, snow depth, rain mm, gusts, soil),
 * Open-Meteo Air Quality (pollen & dust/PM10), Overpass OSM (15 biomes +
 * 44 POI tag hooks), Lunar/Solstice Astronomy & Device Charging detection.
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});
  const OSM_CACHE_KEY = 'pokemon_eco_osm_cache_v10';
  const WEATHER_CACHE_KEY = 'pokemon_eco_weather_cache_v5';

  // Live API & Mobile Data Telemetry
  const telemetry = {
    weatherApiCalls: 0,
    weatherCacheHits: 0,
    osmApiCalls: 0,
    osmCacheHits: 0,
    estimatedBytes: 0
  };

  function getTelemetry() {
    return Object.assign({}, telemetry, {
      estimatedKb: +(telemetry.estimatedBytes / 1024).toFixed(1)
    });
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = Math.PI / 180;
    const dLat = (lat2 - lat1) * toRad;
    const dLon = (lon2 - lon1) * toRad;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function getGridCellBounds(lat, lon) {
    const latStep = 0.0009; // ~100m
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const lonStep = 0.0009 / cosLat;
    const gx = Math.floor(lat / latStep);
    const gy = Math.floor(lon / lonStep);
    return {
      id: gx + ':' + gy,
      south: gx * latStep,
      north: (gx + 1) * latStep,
      west: gy * lonStep,
      east: (gy + 1) * lonStep
    };
  }

  // Coarse ~2 km weather cache cell (0.02 deg)
  function getWeatherCellId(lat, lon) {
    return Math.floor(lat / 0.02) + ':' + Math.floor(lon / 0.02);
  }

  function getGridCell(lat, lon) {
    const latStep = 0.0009; // ~100m
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const lonStep = 0.0009 / cosLat;
    const gx = Math.floor(lat / latStep);
    const gy = Math.floor(lon / lonStep);
    return { gx: gx, gy: gy, id: gx + ':' + gy };
  }

  function getMoonPhase(date) {
    const d = date || new Date();
    const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14, 0);
    const synodicDays = 29.53058867;
    const daysSince = (d.getTime() - knownNewMoon) / 86400000;
    let ageDays = daysSince % synodicDays;
    if (ageDays < 0) ageDays += synodicDays;
    const cycle = ageDays / synodicDays;
    const illuminationPct = Math.round((1 - Math.cos(cycle * 2 * Math.PI)) * 50);

    // Exact 3-Day (±1.5 days) Full Moon & New Moon Windows (zero single-night FOMO!)
    const fullPeakDays = synodicDays * 0.5;
    const distFromFull = ageDays - fullPeakDays; // -1.5 .. +1.5 -> Night 1, 2, 3
    let distFromNew = ageDays;
    if (distFromNew > synodicDays * 0.5) distFromNew -= synodicDays; // -1.5 .. +1.5 -> Night 1, 2, 3

    let id = 'waning_crescent';
    let name = 'Waning Crescent';
    let windowNight = 0;
    let windowLabel = '';

    if (Math.abs(distFromNew) <= 1.5) {
      id = 'new';
      name = 'New Moon';
      windowNight = Math.min(3, Math.max(1, Math.floor(distFromNew + 1.5) + 1));
      windowLabel = 'New Moon Window — Night ' + windowNight + ' of 3';
    } else if (Math.abs(distFromFull) <= 1.5) {
      id = 'full';
      name = 'Full Moon';
      windowNight = Math.min(3, Math.max(1, Math.floor(distFromFull + 1.5) + 1));
      windowLabel = 'Full Moon Window — Night ' + windowNight + ' of 3';
    } else if (cycle < 0.21) {
      id = 'waxing_crescent'; name = 'Waxing Crescent';
    } else if (cycle < 0.30) {
      id = 'first_quarter'; name = 'First Quarter';
    } else if (cycle < 0.50) {
      id = 'waxing_gibbous'; name = 'Waxing Gibbous';
    } else if (cycle < 0.71) {
      id = 'waning_gibbous'; name = 'Waning Gibbous';
    } else if (cycle < 0.80) {
      id = 'last_quarter'; name = 'Last Quarter';
    }

    return {
      id: id,
      name: name,
      cycle: cycle,
      ageDays: +ageDays.toFixed(2),
      illuminationPct: illuminationPct,
      windowNight: windowNight,
      estimatedPeak:windowNight?+d-(id==='full'?distFromFull:distFromNew)*86400000:null,
      windowLabel: windowLabel
    };
  }

  function getSeason(date, lat) {
    const d = date || new Date();
    const m = d.getMonth();
    const south = typeof lat === 'number' && lat < 0;
    if (m >= 2 && m <= 4) return south ? 'Autumn' : 'Spring';
    if (m >= 5 && m <= 7) return south ? 'Winter' : 'Summer';
    if (m >= 8 && m <= 10) return south ? 'Spring' : 'Autumn';
    return south ? 'Summer' : 'Winter';
  }

  function getAstronomicalEvent(date, lat, lon, utcOffsetSec) {
    const d = date || new Date();
    const offset = Number.isFinite(utcOffsetSec) ? utcOffsetSec : -d.getTimezoneOffset() * 60;
    const localDay = ms => Math.floor((ms + offset * 1000) / 86400000);
    const now = d.getTime();
    let calendarEvent = null;
    for (const event of PokeEco.skyCalendar || []) {
      if (event.penumbra) {
        const seconds = (now - event.peak) / 1000;
        if (Math.abs(seconds) > event.penumbra || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        // Approximate the Moon's motion across Earth during the eclipse.
        // Leave a degree at the geometric horizon for lunar parallax.
        const rad = Math.PI / 180;
        const hour = (lon - event.lon + seconds * 14.5 / 3600) * rad;
        const altitudeSin = Math.sin(lat * rad) * Math.sin(event.lat * rad) +
          Math.cos(lat * rad) * Math.cos(event.lat * rad) * Math.cos(hour);
        if (altitudeSin <= Math.sin(rad)) continue;
        return event.total && Math.abs(seconds) <= event.total ? 'Blood Moon' : event.label;
      }
      // Solar dates are global calendar notes only, without a local visibility claim.
      if (Math.abs(localDay(now)-localDay(event.peak)) <= (/solstice|equinox/i.test(event.label)?1:0)) calendarEvent = event.label;
    }
    if (calendarEvent || (d.getUTCFullYear() >= 2026 && d.getUTCFullYear() <= 2035)) return calendarEvent;
    // Retain the original seasonal fallback outside the table.
    const m = d.getMonth() + 1;
    const day = d.getDate();
    if (m === 3 && day >= 19 && day <= 22) return 'Equinox (March)';
    if (m === 6 && day >= 20 && day <= 22) return 'Solstice (June)';
    if (m === 9 && day >= 21 && day <= 24) return 'Equinox (September)';
    if (m === 12 && day >= 20 && day <= 23) return 'Solstice (December)';
    return null;
  }

  function isPlayerBirthday(birthdayMmDd, date) {
    if (!birthdayMmDd) return false;
    const d = date || new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return birthdayMmDd.trim() === (mm + '-' + dd);
  }

  // Uses target location's real UTC offset (from Open-Meteo or longitude fallback) so teleporting to Tokyo/London/NY uses THAT city's true time of day!
  function getLocalTimeInfo(date, utcOffsetSec, lon) {
    const now = date || new Date();
    const offSec = (typeof utcOffsetSec === 'number' && !isNaN(utcOffsetSec))
      ? utcOffsetSec
      : (typeof lon === 'number' && !isNaN(lon) ? Math.round(lon / 15) * 3600 : (-now.getTimezoneOffset() * 60));
    const localD = new Date(now.getTime() + offSec * 1000);
    const hours = localD.getUTCHours();
    const minutes = localD.getUTCMinutes();
    const str = String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0');
    return { offsetSec: offSec, hours: hours, minutes: minutes, mins: hours * 60 + minutes, timeStr: str };
  }

  function parseIsoClockMins(isoStr) {
    if (!isoStr || typeof isoStr !== 'string') return null;
    const m = isoStr.match(/T(\d{2}):(\d{2})/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function getTimeOfDay(date, sunriseIso, sunsetIso, utcOffsetSec, lon) {
    const info = getLocalTimeInfo(date, utcOffsetSec, lon);
    const mins = info.mins;

    let riseMins = 6 * 60 + 30;
    let setMins = 19 * 60 + 0;
    const parsedRise = parseIsoClockMins(sunriseIso);
    const parsedSet = parseIsoClockMins(sunsetIso);
    if (parsedRise !== null && parsedSet !== null) {
      riseMins = parsedRise;
      setMins = parsedSet;
    }

    if (mins >= riseMins - 45 && mins <= riseMins + 45) return 'dawn';
    if (mins > riseMins + 45 && mins < setMins - 45) return 'day';
    if (mins >= setMins - 45 && mins <= setMins + 45) return 'dusk';
    return 'night';
  }

  // Real-world Solar & Lunar sky position (altitude & compass azimuth) + exact Moon phase for any lat/lon!
  function getSolarLunarSkyState(date, lat, lon, utcOffsetSec) {
    const d = date || new Date();
    const latDeg = typeof lat === 'number' ? lat : 40.78;
    const lonDeg = typeof lon === 'number' ? lon : -73.97;
    const rad = Math.PI / 180;

    // Day of year & solar declination (NOAA approximation)
    const startYear = Date.UTC(d.getUTCFullYear(), 0, 1);
    const doy = (d.getTime() - startYear) / 86400000;
    const utcHours = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
    const declDeg = -23.44 * Math.cos(rad * (360 / 365) * (doy + 10));
    const solarLocalH = (utcHours + lonDeg / 15 + 24) % 24;
    const haDeg = (solarLocalH - 12) * 15; // Hour angle: negative morning (East), positive afternoon (West)

    const sinAlt = Math.sin(latDeg * rad) * Math.sin(declDeg * rad) +
                   Math.cos(latDeg * rad) * Math.cos(declDeg * rad) * Math.cos(haDeg * rad);
    const sunAltDeg = Math.asin(Math.max(-1, Math.min(1, sinAlt))) / rad;

    const cosAz = (Math.sin(declDeg * rad) - Math.sin(latDeg * rad) * sinAlt) /
                  Math.max(0.001, Math.cos(latDeg * rad) * Math.cos(sunAltDeg * rad));
    let sunAzDeg = Math.acos(Math.max(-1, Math.min(1, cosAz))) / rad;
    if (haDeg > 0) sunAzDeg = 360 - sunAzDeg;

    // Moon position derived from live synodic elongation east of the Sun!
    const moon = getMoonPhase(d);
    const moonHourAngleDeg = haDeg - moon.cycle * 360;
    const moonDeclDeg = declDeg * Math.cos(moon.cycle * 2 * Math.PI) * 0.85;
    const sinMAlt = Math.sin(latDeg * rad) * Math.sin(moonDeclDeg * rad) +
                    Math.cos(latDeg * rad) * Math.cos(moonDeclDeg * rad) * Math.cos(moonHourAngleDeg * rad);
    const moonAltDeg = Math.asin(Math.max(-1, Math.min(1, sinMAlt))) / rad;
    const cosMAz = (Math.sin(moonDeclDeg * rad) - Math.sin(latDeg * rad) * sinMAlt) /
                   Math.max(0.001, Math.cos(latDeg * rad) * Math.cos(moonAltDeg * rad));
    let moonAzDeg = Math.acos(Math.max(-1, Math.min(1, cosMAz))) / rad;
    const normMHa = ((moonHourAngleDeg % 360) + 540) % 360 - 180;
    if (normMHa > 0) moonAzDeg = 360 - moonAzDeg;

    const localInfo = getLocalTimeInfo(d, utcOffsetSec, lonDeg);
    return {
      sunAltDeg: sunAltDeg,
      sunAzDeg: sunAzDeg,
      moonAltDeg: moonAltDeg,
      moonAzDeg: moonAzDeg,
      moonCycle: moon.cycle,
      moonIllum: moon.illuminationPct,
      localTimeStr: localInfo.timeStr
    };
  }

  function mapWmoToWeather(code, windKmh) {
    const thunderstorm = code === 95 || code === 96 || code === 99;
    if (code === 71 || code === 73 || code === 75 || code === 77 || code === 85 || code === 86) {
      return { id: 'snow', label: 'Snow', thunderstorm: false };
    }
    if (thunderstorm || (code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
      return { id: 'rain', label: thunderstorm ? 'Rain (Thunderstorm)' : 'Rain', thunderstorm: thunderstorm };
    }
    if (code === 45 || code === 48) {
      return { id: 'fog', label: 'Fog', thunderstorm: false };
    }
    if (windKmh >= 24) {
      return { id: 'windy', label: 'Windy', thunderstorm: false };
    }
    if (code === 3) {
      return { id: 'cloudy', label: 'Cloudy', thunderstorm: false };
    }
    if (code === 1 || code === 2) {
      return { id: 'partly_cloudy', label: 'Partly Cloudy', thunderstorm: false };
    }
    return { id: 'clear', label: 'Sunny / Clear', thunderstorm: false };
  }

  function detectDeviceCharging() {
    if (!navigator || typeof navigator.getBattery !== 'function') {
      return Promise.resolve({ supported: false, charging: false });
    }
    return navigator.getBattery()
      .then(function (bat) {
        return { supported: true, charging: !!bat.charging, level: Math.round((bat.level || 0) * 100) };
      })
      .catch(function () {
        return { supported: false, charging: false };
      });
  }

  // --- Exact Local 90m Copernicus Terrain Elevation (Open-Meteo Elevation API, Cached 30m per 100m Cell!) ---
  const ELEV_CACHE_KEY = 'pokemon_eco_elev_cache_v1';
  function fetchTerrainElevation(lat, lon) {
    const cellKey = getGridCell(lat, lon).id;
    try {
      const cache = JSON.parse(global.localStorage.getItem(ELEV_CACHE_KEY) || '{}');
      if (cache[cellKey] && typeof cache[cellKey].m === 'number' && (Date.now() - cache[cellKey].ts) < 30 * 60 * 1000) {
        return Promise.resolve(cache[cellKey].m);
      }
    } catch (e) { /* ignore */ }
    const url =
      'https://api.open-meteo.com/v1/elevation?latitude=' + lat.toFixed(4) +
      '&longitude=' + lon.toFixed(4);
    return fetch(url)
      .then(function (r) { if (!r.ok) throw new Error('Elevation HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        if (j && Array.isArray(j.elevation) && typeof j.elevation[0] === 'number') {
          const val = Math.round(j.elevation[0]);
          try {
            const cache = JSON.parse(global.localStorage.getItem(ELEV_CACHE_KEY) || '{}');
            const keys = Object.keys(cache);
            if (keys.length > 60) delete cache[keys[0]];
            cache[cellKey] = { m: val, ts: Date.now() };
            global.localStorage.setItem(ELEV_CACHE_KEY, JSON.stringify(cache));
          } catch (e) { /* ignore */ }
          return val;
        }
        return null;
      })
      .catch(function () { return null; });
  }

  // --- Open-Meteo Forecast + Air Quality (Free, No Key, ~2km / 30-Min Cache to Minimize API Calls!) ---
  const inFlight = new Map();
  function reuseRequest(key,request) {
    if(!inFlight.has(key)){
      const task=Promise.resolve().then(request).finally(()=>inFlight.delete(key));
      inFlight.set(key,task);
    }
    return inFlight.get(key);
  }
  // Game habitat cues, never a real flood or weather warning.
  function regionalWeather(e,date=new Date()){
    const preview=e.conditionPreview?.region;
    if(preview){
      const flags={fog:false,dust:false,monsoon:false,highWater:false};
      const names={fog:'Coastal fog',dust:'Blowing dust',monsoon:'Monsoon rains',highWater:'High water'};
      return {...flags,[preview]:true,labels:[names[preview]]};
    }
    const tags=e.osmTags||[], b=e.biome;
    const coastal=b==='beach'||b==='saltwater'||tags.includes('lighthouse')||tags.includes('coastline');
    const inland=!coastal&&(b==='freshwater'||b==='wetland'||tags.includes('pond_river'));
    const rain=e.rainHistory||[], total=rain.reduce((a,v)=>a+v,0);
    const month=new Date(+date+1000*getLocalTimeInfo(date,e.utcOffsetSec,e.lon).offsetSec).getUTCMonth()+1;
    const {lat,lon}=e;
    const wetBelt=month>=6&&month<=9?
      (lat>=6&&lat<=31&&lon>=68&&lon<=110)||(lat>=7&&lat<=18&&lon>=-17&&lon<=30)||(lat>=20&&lat<=34&&lon>=-114&&lon<=-103):
      (month>=11||month<=3)&&((lat>=-23&&lat<=-10&&lon>=119&&lon<=146)||(lat>=-23&&lat<=-6&&lon>=-68&&lon<=-42));
    const monsoon=!!(wetBelt&&e.humidity>=75&&e.tempC>=19&&e.weather==='rain'&&total>=32&&rain.filter(v=>v>=5).length>=2);
    const highWater=!!(inland&&total>=65&&rain[0]>=10&&e.soilMoisture>=.3&&e.tempC>3);
    const fog=coastal&&e.weather==='fog';
    const dust=!coastal&&!inland&&!e.onWater&&e.humidity<48&&e.dust>=65&&e.windKmh>=25&&
      !['rain','snow','fog'].includes(e.weather)&&!(e.rainMm>0);
    const labels=[fog&&'Coastal fog',dust&&'Blowing dust',monsoon&&'Monsoon rains',highWater&&'High water'].filter(Boolean);
    return {fog,dust,monsoon,highWater,labels};
  }

  function fetchLiveWeather(lat,lon){
    return reuseRequest('weather:'+getWeatherCellId(lat,lon),()=>requestWeather(lat,lon));
  }
  function requestWeather(lat, lon) {
    const wCellId = getWeatherCellId(lat, lon);
    try {
      const cached = JSON.parse(global.localStorage.getItem(WEATHER_CACHE_KEY) || 'null');
      if (cached && cached.cellId === wCellId && Date.now() - cached.ts < 30 * 60 * 1000) {
        telemetry.weatherCacheHits += 1;
        const copy = Object.assign({}, cached.data);
        copy.source = 'Open-Meteo Cached (30m · ~2km cell)';
        return fetchTerrainElevation(lat, lon).then(function (elev) {
          if (typeof elev === 'number') copy.elevationM = elev;
          return copy;
        });
      }
    } catch (e) { /* ignore */ }

    telemetry.weatherApiCalls += 1;
    telemetry.estimatedBytes += 2600;

    const forecastUrl =
      'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(4) +
      '&longitude=' + lon.toFixed(4) +
      '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,rain,snowfall,precipitation' +
      '&hourly=uv_index,snow_depth,soil_moisture_0_to_1cm,rain' +
      '&daily=sunrise,sunset&timezone=auto&forecast_days=1&past_days=3';

    const airUrl =
      'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + lat.toFixed(4) +
      '&longitude=' + lon.toFixed(4) +
      '&current=pm10,dust,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen&timezone=auto';

    const pForecast = fetch(forecastUrl).then(function (r) {
      if (!r.ok) throw new Error('Open-Meteo HTTP ' + r.status);
      return r.json();
    });

    const pAir = fetch(airUrl)
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });

    return Promise.all([pForecast, pAir])
      .then(function (pair) {
        const json = pair[0] || {};
        const airJson = pair[1] || {};
        const cur = json.current || {};
        const hourly = json.hourly || {};
        const daily = json.daily || {};
        const airCur = airJson.current || {};

        const utcOffsetSec = typeof json.utc_offset_seconds === 'number' ? json.utc_offset_seconds : Math.round(lon / 15) * 3600;
        const localInfo = getLocalTimeInfo(new Date(), utcOffsetSec, lon);
        const hourIdx = Math.max(0,(hourly.time?.length||hourly.rain?.length||24)-24)+localInfo.hours;
        // Use completed hours only. Missing history must not look like sustained rainfall.
        const rainHistory=[1,2,3].map(n=>{
          const end=hourIdx-24*(n-1);
          if(end<24||!hourly.rain)return 0;
          return hourly.rain.slice(end-24,end).reduce((a,v)=>a+(Number(v)||0),0);
        });
        const uvVal = hourly.uv_index && typeof hourly.uv_index[hourIdx] === 'number' ? Math.round(hourly.uv_index[hourIdx] * 10) / 10 : 0;
        const snowDepthM = hourly.snow_depth && typeof hourly.snow_depth[hourIdx] === 'number' ? Math.round(hourly.snow_depth[hourIdx] * 100) / 100 : 0;
        const soilMoisture = hourly.soil_moisture_0_to_1cm && typeof hourly.soil_moisture_0_to_1cm[hourIdx] === 'number' ? Math.round(hourly.soil_moisture_0_to_1cm[hourIdx] * 100) / 100 : 0.2;

        const pollenSum = ['alder_pollen', 'birch_pollen', 'grass_pollen', 'mugwort_pollen', 'olive_pollen', 'ragweed_pollen'].reduce(function (acc, k) {
          return acc + (typeof airCur[k] === 'number' ? airCur[k] : 0);
        }, 0);

        const w = mapWmoToWeather(cur.weather_code || 0, cur.wind_speed_10m || 0);
        const data = {
          weather: w.id, rainHistory,
          lastRainAt: (() => {
            const hour = Date.now() - (localInfo.minutes*60000);
            for (let i=1; i<=2; i++) if (hourly.rain?.[hourIdx-i] > 0) return hour - (i-1)*3600000;
            return 0;
          })(),
          weatherLabel: w.label,
          wmoCode: cur.weather_code,
          thunderstorm: w.thunderstorm,
          tempC: typeof cur.temperature_2m === 'number' ? Math.round(cur.temperature_2m * 10) / 10 : 20,
          humidity: typeof cur.relative_humidity_2m === 'number' ? Math.round(cur.relative_humidity_2m) : 55,
          windFromDeg: cur.wind_direction_10m,
          windKmh: typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : 8,
          windGustKmh: typeof cur.wind_gusts_10m === 'number' ? Math.round(cur.wind_gusts_10m) : 12,
          cloudCoverPct: typeof cur.cloud_cover === 'number' ? Math.round(cur.cloud_cover) : 30,
          rainMm: typeof cur.precipitation === 'number' ? Math.round(cur.precipitation * 10) / 10 : (typeof cur.rain === 'number' ? cur.rain : 0),
          snowDepthM: snowDepthM,
          uvIndex: uvVal,
          soilMoisture: soilMoisture,
          pollen: Math.round(pollenSum),
          pm10: typeof airCur.pm10 === 'number' ? Math.round(airCur.pm10) : 12,
          dust: typeof airCur.dust === 'number' ? Math.round(airCur.dust) : 5,
          elevationM: typeof json.elevation === 'number' ? Math.round(json.elevation) : 40,
          sunrise: daily.sunrise?.at(-1) || null,
          sunset: daily.sunset?.at(-1) || null,
          utcOffsetSec: utcOffsetSec,
          source: 'Open-Meteo Live + Air Quality'
        };

        try {
          global.localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({ cellId: wCellId, ts: Date.now(), data: data }));
        } catch (e) { /* ignore */ }
        return data;
      })
      .catch(function (err) {
        return {
          weather: 'partly_cloudy',
          weatherLabel: 'Partly Cloudy',
          wmoCode: null,
          thunderstorm: false,
          tempC: 20,
          humidity: 55,
          windKmh: 10,
          windGustKmh: 14,
          cloudCoverPct: 35,
          rainMm: 0,
          snowDepthM: 0,
          uvIndex: 3,
          soilMoisture: 0.22,
          pollen: 10,
          pm10: 15,
          dust: 5,
          elevationM: 50,
          sunrise: null,
          sunset: null,
          utcOffsetSec: Math.round(lon / 15) * 3600,
          source: 'Offline Fallback (' + err.message + ')'
        };
      });
  }

  // --- Overpass OSM Biome (15 Biomes) & 44 Tag Hooks ---
  function loadOsmCache() {
    try { return JSON.parse(global.localStorage.getItem(OSM_CACHE_KEY) || '{}'); }
    catch (e) { return {}; }
  }

  function saveOsmCache(cache) {
    try {
      const keys = Object.keys(cache);
      if (keys.length > 60) {
        keys.sort(function (a, b) { return (cache[a].ts || 0) - (cache[b].ts || 0); });
        for (let i = 0; i < keys.length - 40; i++) delete cache[keys[i]];
      }
      global.localStorage.setItem(OSM_CACHE_KEY, JSON.stringify(cache));
    } catch (e) { /* ignore */ }
  }

  // --- Geometric Helpers for Exact Point-in-Water Polygon & River Proximity Detection ---
  function pointInRing(lat, lon, ring) {
    if (!ring || ring.length < 3) return false;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const yi = ring[i][0], xi = ring[i][1];
      const yj = ring[j][0], xj = ring[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function nearestOnSegment(lat, lon, aLat, aLon, bLat, bLon) {
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const px = lon * cosLat, py = lat;
    const ax = aLon * cosLat, ay = aLat;
    const bx = bLon * cosLat, by = bLat;
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    }
    const projLat = aLat + t * (bLat - aLat);
    const projLon = aLon + t * (bLon - aLon);
    return {lat:projLat, lon:projLon, distance:haversineMeters(lat, lon, projLat, projLon)};
  }

  function pointToSegmentMeters(lat, lon, ...coords) {
    return nearestOnSegment(lat, lon, ...coords).distance;
  }

  function nearestBank(lat, lon, banks) {
    let nearest = null;
    for (const edge of banks || []) {
      const point = nearestOnSegment(lat,lon,...edge);
      if (point.distance <= 100 && (!nearest || point.distance < nearest.distance)) nearest = point;
    }
    return nearest;
  }

  function minDistanceToWayMeters(lat, lon, coords) {
    if (!coords || coords.length < 2) return Infinity;
    let best = Infinity;
    for (let i = 0; i < coords.length - 1; i++) {
      const d = pointToSegmentMeters(lat, lon, coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1]);
      if (d < best) best = d;
    }
    return best;
  }

  // Stitch open OSM way segments from multipolygon relations into closed coordinate rings
  function stitchWaysToRings(wayNodeLists, nodeMap) {
    const rings = [];
    const open = [];
    wayNodeLists.forEach(function (ids) {
      if (!ids || ids.length < 2) return;
      if (ids.length >= 4 && ids[0] === ids[ids.length - 1]) {
        rings.push(ids);
      } else {
        open.push(ids.slice());
      }
    });

    while (open.length > 0) {
      let cur = open.shift();
      let merged = true;
      while (merged && cur[0] !== cur[cur.length - 1]) {
        merged = false;
        const head = cur[0];
        const tail = cur[cur.length - 1];
        for (let i = 0; i < open.length; i++) {
          const seg = open[i];
          const sHead = seg[0];
          const sTail = seg[seg.length - 1];
          if (tail === sHead) {
            cur = cur.concat(seg.slice(1));
            open.splice(i, 1);
            merged = true;
            break;
          } else if (tail === sTail) {
            cur = cur.concat(seg.slice(0, -1).reverse());
            open.splice(i, 1);
            merged = true;
            break;
          } else if (head === sTail) {
            cur = seg.slice(0, -1).concat(cur);
            open.splice(i, 1);
            merged = true;
            break;
          } else if (head === sHead) {
            cur = seg.slice(1).reverse().concat(cur);
            open.splice(i, 1);
            merged = true;
            break;
          }
        }
      }
      if (cur.length >= 4 && cur[0] === cur[cur.length - 1]) {
        rings.push(cur);
      }
    }

    return rings.map(function (idList) {
      const pts = [];
      for (let i = 0; i < idList.length; i++) {
        const pt = nodeMap[idList[i]];
        if (pt) pts.push(pt);
      }
      return pts;
    }).filter(function (pts) { return pts.length >= 4; });
  }

  function getWaterKindFromTags(t) {
    if (!t) return null;
    if (
      t.water === 'sea' || t.water === 'ocean' || t.water === 'lagoon' || t.water === 'tidal' ||
      t.natural === 'bay' || t.natural === 'strait' || t.natural === 'reef' || t.natural === 'estuary' ||
      t.place === 'sea' || t.place === 'ocean'
    ) {
      return 'saltwater';
    }
    if (
      t.natural === 'water' || t.water ||
      t.waterway === 'riverbank' ||
      t.landuse === 'reservoir' || t.landuse === 'basin'
    ) {
      return 'freshwater';
    }
    return null;
  }

  function classifyOsmElements(elements, lat, lon, sourceLabel) {
    const biomeScores = {
      park: 0, forest: 0, freshwater: 0, saltwater: 0, grassland: 0,
      city: 1, beach: 0, mountain: 0, wetland: 0, cave: 0,
      desert: 0, farmland: 0, industrial: 0, glacier: 0, volcanic: 0
    };
    const osmTags = {};
    const rawTagsSet = {};
    let localBuildingCount=0,insideDesert=false;
    let nearWater = false;
    let onWater = false;
    let onWaterType = null;
    let onWaterName = null;
    let onBridge = false;
    let bridgeName = null;
    const bridgePoints = [];
    const banks = [];
    const pokeCenterCandidates = [];
    let parkName = null;
    let parkDensity = false;
    const nestAreas=[];
    const trails=[],rivers=[],paintPaths=[];
    function rememberNestArea(el,kind='habitat'){
      let outer=[],holes=[];
      if(el.type==='way' && el.nodes?.length>=4 && el.nodes[0]===el.nodes.at(-1)){
        const points=el.nodes.map(id=>nodeMap[id]);
        if(points.every(Boolean))outer=[points];
      }else if(el.type==='relation' && el.members){
        const rings=inner=>stitchWaysToRings(el.members.filter(m=>m.type==='way' &&
          (m.role==='inner')===inner && wayMap[m.ref]).map(m=>wayMap[m.ref].nodes),nodeMap);
        outer=rings(false);holes=rings(true);
      }
      if(outer.length)nestAreas.push({outer,holes,kind});
    }
    function insidePark(el) {
      if (!hasPoint) return true;
      if (el.type === 'way' && el.nodes && el.nodes.length >= 4 && el.nodes[0] === el.nodes[el.nodes.length - 1]) {
        const pts = el.nodes.map(id => nodeMap[id]);
        if (pts.every(Boolean)) return pointInRing(lat, lon, pts);
      }
      if (el.type === 'relation' && el.members) {
        const rings = inner => stitchWaysToRings(el.members
          .filter(m => m.type === 'way' && (m.role === 'inner') === inner && wayMap[m.ref])
          .map(m => wayMap[m.ref].nodes), nodeMap);
        const outside = rings(false);
        if (outside.length) return outside.some(p => pointInRing(lat, lon, p)) &&
          !rings(true).some(p => pointInRing(lat, lon, p));
      }
      // The Overpass fallback may return only a bounding box.
      const b = el.bounds;
      if (b) return lat >= b.minlat && lat <= b.maxlat && lon >= b.minlon && lon <= b.maxlon;
      return el.type === 'node' && nearEntrance(el, 45);
    }
    // The OSM query covers several blocks. Keep the underground effect local.
    function nearEntrance(el, radius) {
      if (!hasPoint) return true;
      if (el.type === 'node' && Number.isFinite(el.lat)) return haversineMeters(lat, lon, el.lat, el.lon) <= radius;
      if (Array.isArray(el.nodes)) {
        const points = el.nodes.map(id => nodeMap[id]).filter(Boolean);
        if (points.length >= 2) return minDistanceToWayMeters(lat, lon, points) <= radius;
      }
      const b = el.bounds;
      return !!b && haversineMeters(lat, lon, Math.max(b.minlat, Math.min(b.maxlat, lat)),
        Math.max(b.minlon, Math.min(b.maxlon, lon))) <= radius;
    }
    // Only the immediate site changes the encounter pool, not every landmark
    // returned by a multi-block map query. Respect holes in mapped complexes.
    let heritageName='',heritageRank=-1;
    function heritage(el,ruin) {
      const b=el.bounds;
      const rings=inner=>stitchWaysToRings(el.members.filter(m=>m.type==='way'&&
        (m.role==='inner')===inner&&wayMap[m.ref]).map(m=>wayMap[m.ref].nodes),nodeMap);
      const path=el.nodes?.map(id=>nodeMap[id]);
      const polygon=path?.length>=4&&path.every(Boolean)&&el.nodes[0]===el.nodes.at(-1);
      const outer=polygon?[path]:el.members?rings(false):[];
      const holes=el.members?rings(true):[];
      if(hasPoint&&holes.some(r=>pointInRing(lat,lon,r)))return;
      const inside=insidePark(el);
      if(!inside && !(outer.length?outer.some(r=>minDistanceToWayMeters(lat,lon,r)<=45):nearEntrance(el,45)))return;
      const area=r=>{
        const [a,o]=r[0];
        return Math.abs(r.reduce((sum,[y,x],i)=>{
          const [v,u]=r[(i+1)%r.length];
          return sum+(x-o)*(v-a)-(u-o)*(y-a);
        },0))*0.5*111320**2*Math.cos(a*Math.PI/180);
      };
      const size=outer.length?outer.reduce((n,r)=>n+area(r),0)-holes.reduce((n,r)=>n+area(r),0):
        b?haversineMeters(b.minlat,b.minlon,b.maxlat,b.minlon)*haversineMeters(b.minlat,b.minlon,b.minlat,b.maxlon):0;
      osmTags[ruin?'ruins':'museum']=true;
      if(ruin&&size>=10000)osmTags.large_ruins=true;
      const rank=(inside?10:0)+(ruin?2:0)+(size>=10000?1:0);
      if(el.tags.name&&rank>heritageRank){heritageName=el.tags.name;heritageRank=rank}
    }
    let areaName = null, localName='';

    // Index node coordinates & ways so we can run exact Point-in-Polygon water checks
    const nodeMap = {};
    const wayMap = {};
    (elements || []).forEach(function (el) {
      if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
        nodeMap[el.id] = [el.lat, el.lon];
      } else if (el.type === 'way' && Array.isArray(el.nodes)) {
        wayMap[el.id] = el;
      }
    });

    const hasPoint = typeof lat === 'number' && typeof lon === 'number';

    function recordRaw(k, v) {
      if (v) rawTagsSet[k + '=' + v] = (rawTagsSet[k + '=' + v] || 0) + 1;
    }

    const inspectKeys = [
      'natural', 'leisure', 'landuse', 'waterway', 'water', 'amenity',
      'tourism', 'historic', 'power', 'man_made', 'railway', 'public_transport',
      'shop', 'aeroway', 'sport', 'barrier', 'bridge', 'tunnel', 'boundary'
    ];

    (elements || []).forEach(function (el) {
      const t = el.tags || {};
      const hasTags = Object.keys(t).length > 0;
      if (!hasTags) return;

      if(t.natural==='desert' && insidePark(el))insideDesert=true;
      if(t.building && t.building!=='no')localBuildingCount++;
      inspectKeys.forEach(function (k) {
        if (t[k]) recordRaw(k, t[k]);
      });

      if(!localName&&t.name&&(t.leisure==='park'||t.natural||t.landuse||t.tourism||t.railway)&&
          t.tourism!=='museum'&&insidePark(el))localName=t.name;
      if (!areaName && t.name && t.tourism!=='museum' && (t.leisure === 'park' || t.natural || t.landuse || t.tourism || t.railway)) {
        areaName = t.name;
      }

      // --- Exact Point-in-Polygon Check for Water Bodies (Lakes, Reservoirs, Riverbanks, Bays) ---
      const waterKind = getWaterKindFromTags(t);
      const publicAccess=![t.access,t.foot].some(v=>['private','no'].includes(v));
      if(publicAccess && hasPoint && el.type==='way' && el.nodes &&
        ['path','footway','cycleway','bridleway'].includes(t.highway) && t.footway!=='sidewalk'){
        for(let i=1;i<el.nodes.length && (trails.length<512||paintPaths.length<150);i++){
          const a=nodeMap[el.nodes[i-1]],b=nodeMap[el.nodes[i]];
          if(a&&b&&trails.length<512&&pointToSegmentMeters(lat,lon,...a,...b)<240)trails.push([...a,...b]);
          // Keep connected runs on a single pedestrian way. Never bridge missing geometry.
          if(!['path','footway'].includes(t.highway)||t.bridge||t.tunnel||t.ford||t.construction||
             [t.access,t.foot].some(v=>v&&!['yes','designated','public','permissive'].includes(v)))continue;
          if(!a||!b||pointToSegmentMeters(lat,lon,...a,...b)>500||paintPaths.length>=150)continue;
          const prev=paintPaths.at(-1);
          if(prev?.way===el.id&&prev.end===i-1){prev.points.push(b);prev.end=i;}
          else paintPaths.push({way:el.id,end:i,points:[a,b]});
        }
      }
      // Preserve actual bank segments, not a distance from the original cache center.
      if (hasPoint && (waterKind || t.natural === 'coastline' || ['river','canal','stream'].includes(t.waterway))) {
        const ways = el.type === 'relation' ? (el.members || []).filter(m=>m.type==='way').map(m=>wayMap[m.ref]) : [el];
        for (const way of ways) {
          const ids = way?.nodes || [];
          for (let i=1; i<ids.length && banks.length<512; i++) {
            const a = nodeMap[ids[i-1]], b = nodeMap[ids[i]];
            if (a && b && pointToSegmentMeters(lat,lon,...a,...b) <= 210){
              banks.push([...a,...b]);
              if(['river','riverbank','stream','canal'].includes(t.waterway)||['river','canal'].includes(t.water))rivers.push([...a,...b]);
            }
          }
        }
      }
      if (hasPoint && waterKind) {
        if (el.type === 'way' && Array.isArray(el.nodes) && el.nodes.length >= 4 && el.nodes[0] === el.nodes[el.nodes.length - 1]) {
          const pts = [];
          for (let i = 0; i < el.nodes.length; i++) {
            if (nodeMap[el.nodes[i]]) pts.push(nodeMap[el.nodes[i]]);
          }
          if (pts.length >= 4 && pointInRing(lat, lon, pts)) {
            onWater = true;
            onWaterType = waterKind;
            if (t.name) onWaterName = t.name;
          }
        } else if (el.type === 'relation' && Array.isArray(el.members)) {
          const outerLists = [];
          const innerLists = [];
          el.members.forEach(function (m) {
            if (m.type === 'way' && wayMap[m.ref]) {
              if (m.role === 'inner') innerLists.push(wayMap[m.ref].nodes);
              else outerLists.push(wayMap[m.ref].nodes);
            }
          });
          const outerRings = stitchWaysToRings(outerLists, nodeMap);
          const innerRings = stitchWaysToRings(innerLists, nodeMap);
          const inOuter = outerRings.some(function (r) { return pointInRing(lat, lon, r); });
          const inInner = innerRings.some(function (r) { return pointInRing(lat, lon, r); });
          if (inOuter && !inInner) {
            onWater = true;
            onWaterType = waterKind;
            if (t.name) onWaterName = t.name;
          }
        } else if (el.bounds && lat >= el.bounds.minlat && lat <= el.bounds.maxlat && lon >= el.bounds.minlon && lon <= el.bounds.maxlon) {
          // Overpass fallback bounding-box containment check
          onWater = true;
          onWaterType = waterKind;
          if (t.name) onWaterName = t.name;
        }
      }

      // Check standing directly over a linear river / canal centerline (within 15m)
      if (hasPoint && el.type === 'way' && (t.waterway === 'river' || t.waterway === 'canal') && Array.isArray(el.nodes)) {
        const pts = [];
        for (let i = 0; i < el.nodes.length; i++) {
          if (nodeMap[el.nodes[i]]) pts.push(nodeMap[el.nodes[i]]);
        }
        const distM = minDistanceToWayMeters(lat, lon, pts);
        if (distM <= 15) {
          onWater = true;
          onWaterType = 'freshwater';
          if (t.name) onWaterName = t.name;
        }
      }

      // OSM specification: natural=coastline ALWAYS has land on the LEFT and sea/ocean on the RIGHT!
      if (hasPoint && !onWater && el.type === 'way' && t.natural === 'coastline' && Array.isArray(el.nodes)) {
        const pts = [];
        for (let i = 0; i < el.nodes.length; i++) {
          if (nodeMap[el.nodes[i]]) pts.push(nodeMap[el.nodes[i]]);
        }
        if (pts.length >= 2) {
          let bestDist = Infinity;
          let bestCross = 0;
          const cosL = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
          for (let i = 0; i < pts.length - 1; i++) {
            const d = pointToSegmentMeters(lat, lon, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
            if (d < bestDist) {
              bestDist = d;
              const vx = (pts[i + 1][1] - pts[i][1]) * cosL;
              const vy = pts[i + 1][0] - pts[i][0];
              const wx = (lon - pts[i][1]) * cosL;
              const wy = lat - pts[i][0];
              bestCross = vx * wy - vy * wx; // < 0 means right-hand side = ocean/sea!
            }
          }
          if (bestDist <= 220 && bestCross < 0) {
            onWater = true;
            onWaterType = 'saltwater';
            if (t.name) onWaterName = t.name;
          }
        }
      }

      // Detect ANY mapped bridge span / roadway / suspension / viaduct / bridge area polygon!
      const isBridgeEl = (t.bridge && t.bridge !== 'no') || t.man_made === 'bridge' || !!t.bridge_structure;
      if (isBridgeEl) {
        osmTags.bridge = true;
        if (!bridgeName && t.name) bridgeName = t.name;
        if (hasPoint && el.type === 'way' && Array.isArray(el.nodes) && el.nodes.length >= 2) {
          const bPts = [];
          for (let i = 0; i < el.nodes.length; i++) {
            if (nodeMap[el.nodes[i]]) bPts.push(nodeMap[el.nodes[i]]);
          }
          if (bPts.length >= 4 && el.nodes[0] === el.nodes[el.nodes.length - 1] && pointInRing(lat, lon, bPts)) {
            onBridge = true;
            if (t.name) bridgeName = t.name;
          } else if (bPts.length >= 2 && minDistanceToWayMeters(lat, lon, bPts) <= 55) {
            onBridge = true;
            if (t.name) bridgeName = t.name;
          }
          // Sample exact points directly along the bridge roadway so Snorlax spawns RIGHT ON the bridge!
          if (bPts.length >= 2 && bridgePoints.length < 28) {
            for (let k = 0; k < bPts.length - 1 && bridgePoints.length < 28; k++) {
              const a = bPts[k], b = bPts[k + 1];
              const midLat = (a[0] + b[0]) / 2;
              const midLon = (a[1] + b[1]) / 2;
              if (haversineMeters(lat, lon, midLat, midLon) <= 130) {
                bridgePoints.push([midLat, midLon]);
              }
            }
          }
        }
      }

      const parkTag = ['park', 'nature_reserve', 'regional_park', 'national_park'].includes(t.leisure) ||
        ['national_park', 'regional_park', 'nature_reserve'].includes(t.boundary) ||
        (t.boundary === 'protected_area' && (!t.protect_class || Number(t.protect_class) <= 6));
      const openHabitat=parkTag || ['garden','golf_course','recreation_ground','arboretum','botanical_garden','wildlife_sanctuary'].includes(t.leisure) ||
        ['botanical','arboretum'].includes(t['garden:type']) || ['camp_site','zoo','wildlife_sanctuary'].includes(t.tourism) ||
        ['recreation_ground','orchard'].includes(t.landuse) || t.natural==='beach' || t.boundary==='wildlife_sanctuary';
      const lawn=['grass','meadow'].includes(t.landuse)||t.natural==='grassland'||t.landcover==='grass';
      if(openHabitat || lawn || t.amenity==='university'){
        rememberNestArea(el,!publicAccess?'restricted':openHabitat?'habitat':lawn?'lawn':'campus');
      }
      if (parkTag && insidePark(el)) {
        parkDensity = true;
        if (t.name) parkName = localName = t.name;
      }

      // --- 15 Biome Classifications ---
      if (t.natural === 'wood' || t.landuse === 'forest') biomeScores.forest += 6;
      if (t.leisure === 'park' || t.leisure === 'garden' || t.leisure === 'nature_reserve') {
        biomeScores.park += 6;
        if (!parkName && t.name) parkName = t.name;
      }
      if (t.natural === 'bay' || t.natural === 'strait' || t.natural === 'reef' || t.natural === 'coastline' || t.place === 'sea' || t.place === 'ocean' || t.natural === 'estuary') {
        biomeScores.saltwater += 5;
        nearWater = true;
      }
      if (t.natural === 'water' || t.waterway || t.water || t.landuse === 'reservoir' || t.landuse === 'basin') {
        nearWater = true;
        if (t.water === 'sea' || t.water === 'ocean' || t.water === 'lagoon' || t.water === 'tidal') {
          biomeScores.saltwater += 5;
        } else {
          // Nearby water contributes a mild score + nearWater Shoreline boost;
          // actually standing IN the water triggers onWater (+100) below!
          biomeScores.freshwater += 3;
        }
      }
      if (t.natural === 'wetland') { biomeScores.wetland += 9; nearWater = true; }
      if (t.natural === 'beach' || t.natural === 'sand') { biomeScores.beach += 10; nearWater = true; }
      if (t.natural === 'peak' || t.natural === 'cliff' || t.natural === 'ridge') biomeScores.mountain += 8;
      if (t.natural === 'cave_entrance' && nearEntrance(el, 100)) { biomeScores.cave = Math.max(biomeScores.cave, 40); osmTags.cave_entrance = true; }
      if (t.natural === 'desert' || t.natural === 'scrub' || t.natural === 'heath' || t.natural === 'dune' || t.natural === 'bare_rock') {
        biomeScores.desert += 7;
      }
      if (t.landuse === 'farmland' || t.landuse === 'farmyard' || t.landuse === 'pasture') biomeScores.farmland += 6;
      if (t.landuse === 'industrial' || t.landuse === 'quarry' || t.man_made === 'mineshaft') biomeScores.industrial += 7;
      if (t.natural === 'glacier' || t.natural === 'fell' || t.natural === 'tundra') biomeScores.glacier += 10;
      if (t.natural === 'volcano' || t.natural === 'hot_spring' || t.natural === 'geyser') biomeScores.volcanic += 10;
      if (t.landuse === 'meadow' || t.landuse === 'grass' || t.natural === 'grassland') biomeScores.grassland += 5;
      // Cap ambient city score at 4 so nearby rivers, oceans, beaches & parks are never outvoted by houses!
      if (t.landuse === 'residential' || t.landuse === 'commercial' || t.building) {
        biomeScores.city = Math.min(4, biomeScores.city + 1);
      }

      // --- 44 OSM Hotspot Tag Hooks ---
      if (t.natural === 'tree') osmTags.tree = true;
      if (t.natural === 'tree_row' || t.barrier === 'hedge') osmTags.hedge_row = true;
      if (t.natural === 'spring' || t.amenity === 'fountain') { osmTags.fountain = true; nearWater = true; }
      if (t.natural === 'water' || t.water === 'pond' || t.water === 'lake' || t.water === 'reservoir' || t.water === 'river' || t.water === 'canal' || t.waterway === 'river' || t.waterway === 'riverbank' || t.waterway === 'stream' || t.waterway === 'canal' || t.landuse === 'reservoir') { osmTags.pond_river = true; nearWater = true; }
      if (t.waterway === 'waterfall') { osmTags.waterfall = true; nearWater = true; }
      if (t.landuse === 'orchard' || t.landuse === 'vineyard') osmTags.orchard = true;
      if (t.leisure === 'garden' || t.shop === 'florist') osmTags.garden = true;
      if (t.landuse === 'quarry' || t.man_made === 'mineshaft') osmTags.quarry = true;
      if (t.natural === 'hot_spring' || t.natural === 'geyser' || t.natural === 'volcano') osmTags.hot_spring = true;
      if ((t.bridge && t.bridge !== 'no') || t.man_made === 'bridge' || t.bridge_structure) osmTags.bridge = true;
      if (t.tourism === 'viewpoint' || t.historic === 'monument') osmTags.viewpoint = true;
      if (t.landuse === 'cemetery' || t.amenity === 'grave_yard') osmTags.cemetery = true;
      if (t.historic === 'ruins' || t.historic === 'archaeological_site'||t.ruins==='yes') heritage(el,true);
      if (t.amenity === 'place_of_worship' || t.historic === 'castle') osmTags.place_of_worship = true;
      if (t.tourism === 'museum') heritage(el,false);
      if(t.amenity==='place_of_worship'||['temple','church'].includes(t.building))osmTags.worship=true;
      if(['arboretum','botanical_garden'].includes(t.leisure)||['botanical','arboretum'].includes(t['garden:type']))osmTags.botanical=true;
      if (t.tourism === 'zoo') osmTags.zoo = true;
      if (t.tourism === 'aquarium') osmTags.aquarium = true;
      if (t.amenity === 'library' || t.shop === 'books' || t.amenity === 'university') osmTags.library = true;
      if (t.amenity === 'school' || t.amenity === 'college') osmTags.school = true;
      if (['substation','tower','plant','generator','transformer','line','minor_line'].includes(t.power) && nearEntrance(el,150)) osmTags.power = true;
      if (t.landuse === 'industrial') osmTags.industrial = true;
      if (t.shop === 'electronics' || t.amenity === 'charging_station') osmTags.electronics = true;
      if (t.leisure === 'pitch' || t.leisure === 'fitness_centre') osmTags.pitch = true;
      if (t.leisure === 'golf_course' || t.leisure === 'stadium') osmTags.golf_stadium = true;
      if (t.leisure === 'swimming_pool' || t.sport === 'swimming') osmTags.swimming_pool = true;
      if (t.amenity === 'hospital' || t.amenity === 'pharmacy') osmTags.hospital = true;
      if (t.amenity === 'veterinary' || t.shop === 'pet') osmTags.pet_vet = true;

      // Extract Real-World Poké Centers (hospitals, clinics, pharmacies, libraries, community centers, townhalls, fountains)
      const pcAmenity = t.amenity === 'hospital' || t.amenity === 'clinic' || t.amenity === 'pharmacy' ||
        t.amenity === 'library' || t.amenity === 'community_centre' || t.amenity === 'townhall' ||
        t.amenity === 'veterinary' || t.amenity === 'fountain' || t.tourism === 'museum';
      if (pcAmenity) {
        let pLat = null;
        let pLon = null;
        if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
          pLat = el.lat;
          pLon = el.lon;
        } else if (el.type === 'way' && Array.isArray(el.nodes) && el.nodes.length) {
          let sLat = 0, sLon = 0, cnt = 0;
          for (let ni = 0; ni < el.nodes.length; ni++) {
            const np = nodeMap[el.nodes[ni]];
            if (np) { sLat += np[0]; sLon += np[1]; cnt++; }
          }
          if (cnt > 0) { pLat = sLat / cnt; pLon = sLon / cnt; }
        }
        if (pLat !== null && pLon !== null) {
          pokeCenterCandidates.push({
            id: 'pc_' + el.type + '_' + el.id,
            name: t.name || (t.amenity ? (t.amenity.replace(/_/g, ' ') + ' Poké Center') : 'Poké Center'),
            kind: t.amenity || t.tourism || 'landmark',
            lat: pLat,
            lon: pLon
          });
        }
      }
      if (t.amenity === 'fire_station') osmTags.fire_station = true;
      if (t.amenity === 'police') osmTags.police = true;
      if (t.amenity === 'post_office') osmTags.post_office = true;
      if (t.amenity === 'cafe' || t.shop === 'bakery' || t.amenity === 'marketplace') osmTags.cafe = true;
      if (t.amenity === 'restaurant' || t.amenity === 'fast_food' || t.amenity === 'ice_cream') osmTags.restaurant = true;
      if (t.amenity === 'vending_machine') osmTags.vending_machine = true;
      if (t.man_made === 'pier' || t.leisure === 'marina') osmTags.pier = true;
      if (t.man_made === 'lighthouse' || t.man_made === 'water_tower') osmTags.lighthouse = true;
      if (t.railway === 'station' || t.railway === 'level_crossing' || t.public_transport === 'station' || t.amenity === 'bus_station') osmTags.railway_station = true;
      if (t.aeroway === 'aerodrome' || t.aeroway === 'helipad') osmTags.aerodrome = true;
      if (t.tunnel === 'yes' && !t.waterway && nearEntrance(el, 65)) {
        biomeScores.cave = Math.max(biomeScores.cave, 26);
        osmTags.tunnel = true;
      }
      if (t.amenity === 'bench') osmTags.bench = true;
      if (t.leisure === 'dog_park' || t.leisure === 'playground') osmTags.dog_park = true;
      if (t.amenity === 'cinema' || t.amenity === 'theatre') osmTags.cinema = true;
      if (t.amenity === 'recycling' || t.amenity === 'waste_basket') osmTags.recycling = true;
      if (t.amenity === 'clock') osmTags.clock = true;
    });

    // If you are standing ON a bridge spanning over water (e.g., Brooklyn Bridge over the East River),
    // you are on the bridge deck — keep nearWater=true for the river below, keep roadway/city deck biome,
    // and never lock the bridge into underwater-only spawns!
    if (onBridge) {
      if (onWater) {
        onWater = false;
        nearWater = true;
      }
      biomeScores.city = Math.max(biomeScores.city, 14);
      if (bridgeName) areaName = bridgeName;
    }

    // Standing directly INSIDE a mapped lake/reservoir/river/ocean ALWAYS wins over surrounding land tags!
    if (onWater && onWaterType) {
      biomeScores[onWaterType] = (biomeScores[onWaterType] || 0) + 100;
      nearWater = true;
      if (onWaterType === 'freshwater') osmTags.pond_river = true;
      if (onWaterName) areaName = onWaterName;
      else if (!areaName) areaName = onWaterType === 'saltwater' ? 'Open Saltwater' : 'Open Freshwater';
    }

    let bestBiome = 'city';
    let bestScore = -1;
    Object.keys(biomeScores).forEach(function (b) {
      if (biomeScores[b] > bestScore) {
        bestScore = biomeScores[b];
        bestBiome = b;
      }
    });

    const rawOsmTags = Object.keys(rawTagsSet).sort(function (a, b) {
      return rawTagsSet[b] - rawTagsSet[a];
    }).map(function (k) {
      return k + ' (' + rawTagsSet[k] + ')';
    });

    // Deduplicate Poké Centers so landmarks are nicely spaced (>=45m apart, max 4 nearby)
    const pokeCenters = [];
    if (hasPoint) {
      pokeCenterCandidates.sort(function (a, b) {
        return haversineMeters(lat, lon, a.lat, a.lon) - haversineMeters(lat, lon, b.lat, b.lon);
      });
    }
    for (let i = 0; i < pokeCenterCandidates.length && pokeCenters.length < 4; i++) {
      const c = pokeCenterCandidates[i];
      const tooClose = pokeCenters.some(function (ex) {
        return haversineMeters(ex.lat, ex.lon, c.lat, c.lon) < 45;
      });
      if (!tooClose) pokeCenters.push(c);
    }

    return {
      biome: bestBiome,
      localBuildingCount, insideDesert,
      biomeScores: biomeScores,
      onWater: onWater,
      onBridge: onBridge,
      paintPaths,bridgeName: bridgeName,
      bridgePoints: bridgePoints, banks,
      pokeCenters: pokeCenters,
      nearWater: nearWater,
      osmTags: Object.keys(osmTags),
      rawOsmTags: rawOsmTags,
      nestAreas:trails.length ? nestAreas.concat({kind:'trails',trails,rivers}) : nestAreas,
      parkDensity: parkDensity,
      parkName: parkName,
      localName:heritageName||bridgeName||localName,
      areaName: heritageName || localName || areaName || (parkName ? parkName : 'Unnamed Area'),
      source: sourceLabel || 'OpenStreetMap Live'
    };
  }

  function fetchOsmMapJson(lat, lon, radiusDeg) {
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const dLat = radiusDeg;
    const dLon = radiusDeg / cosLat;
    // OSM 0.6 map.json bbox order: minLon,minLat,maxLon,maxLat
    const bbox =
      (lon - dLon).toFixed(5) + ',' + (lat - dLat).toFixed(5) + ',' +
      (lon + dLon).toFixed(5) + ',' + (lat + dLat).toFixed(5);
    const url = 'https://api.openstreetmap.org/api/0.6/map.json?bbox=' + bbox;

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(function () { controller.abort(); }, 10000) : null;

    return fetch(url, {
      headers: { 'Accept': 'application/json' },
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      if (!res.ok) {
        const e = new Error('OSM Map API HTTP ' + res.status);
        e.status = res.status;
        throw e;
      }
      return res.json();
    }, function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  function cachedHabitat(lat,lon){
    const entry=Object.values(loadOsmCache()).find(c=>c.habitatVersion===5&&Date.now()-c.ts<7*86400000&&haversineMeters(lat,lon,c.lat,c.lon)<=65);
    if(!entry)return null;
    const {biome,osmTags,nearWater,areaName,localName}=entry.data;
    return {biome,osmTags:osmTags||[],nearWater,areaName,localName};
  }
  function fetchOsmBiome(lat,lon){
    const key='osm:'+Math.round(lat*3000)+':'+Math.round(lon*3000);
    return reuseRequest(key,()=>requestBiome(lat,lon));
  }
  function requestBiome(lat, lon) {
    const cache = loadOsmCache();
    const now = Date.now();
    const maxAge = 7 * 24 * 60 * 60 * 1000;
    const cellKey = Math.round(lat * 1500) + ':' + Math.round(lon * 1500); // ~65m precision key

    // 1. 65m Neighborhood Bubble reuse (saves ~90% of calls while staying accurate when stepping onto a lake/shore!)
    const keys = Object.keys(cache);
    for (let i = 0; i < keys.length; i++) {
      const entry = cache[keys[i]];
      if (entry && entry.habitatVersion === 5 && entry.lat !== undefined && entry.lon !== undefined && now - entry.ts < maxAge) {
        if (haversineMeters(lat, lon, entry.lat, entry.lon) <= 65) {
          telemetry.osmCacheHits += 1;
          const copy = Object.assign({}, entry.data);
          copy.source = 'OSM Cached (within 65m)';
          return Promise.resolve(copy);
        }
      }
    }

    telemetry.osmApiCalls += 1;
    telemetry.estimatedBytes += 18000;

    // Primary: Official OpenStreetMap 0.6 Map API (~220m radius — fast ~1.3s, full polygon coords, CORS-friendly!)
    // Auto-shrinks to ~110m if ultra-dense city center exceeds 50k nodes (HTTP 400); expands to ~650m if empty open water!
    function tryPrimaryOsmApi() {
      return fetchOsmMapJson(lat, lon, 0.0020)
        .then(function (json) {
          const els = (json && json.elements) || [];
          // If standing in the middle of a huge lake/bay (>220m from shore), try one wider 650m sweep
          if (els.length <= 5) {
            return fetchOsmMapJson(lat, lon, 0.0060)
              .then(function (wider) {
                return { elements: (wider && wider.elements) || els, source: 'OpenStreetMap Live API (Wide)' };
              })
              .catch(function () {
                return { elements: els, source: 'OpenStreetMap Live API' };
              });
          }
          return { elements: els, source: 'OpenStreetMap Live API' };
        })
        .catch(function (err) {
          if (err && err.status === 400) {
            // Ultra-dense skyscraper block: retry with tighter ~110m radius
            return fetchOsmMapJson(lat, lon, 0.0010).then(function (json) {
              return { elements: (json && json.elements) || [], source: 'OpenStreetMap Live API (Dense)' };
            });
          }
          throw err;
        });
    }

    // Secondary Fallback: Overpass API (if api.openstreetmap.org is ever unavailable)
    function tryOverpassFallback() {
      const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
      const dLat = 0.0018, dLon = 0.0018 / cosLat;
      const dwLat = 0.0038, dwLon = 0.0038 / cosLat;
      const b =
        (lat - dLat).toFixed(5) + ',' + (lon - dLon).toFixed(5) + ',' +
        (lat + dLat).toFixed(5) + ',' + (lon + dLon).toFixed(5);
      const bw =
        (lat - dwLat).toFixed(5) + ',' + (lon - dwLon).toFixed(5) + ',' +
        (lat + dwLat).toFixed(5) + ',' + (lon + dwLon).toFixed(5);
      const query =
        '[out:json][timeout:10];(' +
        'nwr["tunnel"="yes"](' + b + ');nwr["waterway"](' + bw + ');nwr["water"](' + bw + ');nwr["natural"](' + bw + ');' +
        'nwr["boundary"~"^(national_park|nature_reserve|regional_park|protected_area)$"](' + b + ');nwr["leisure"](' + b + ');nwr["landuse"](' + b + ');nwr["amenity"](' + b + ');' +
        'nwr["tourism"](' + b + ');nwr["historic"](' + b + ');nwr["ruins"="yes"](' + b + ');nwr["power"](' + b + ');' +
        'nwr["man_made"](' + b + ');nwr["shop"](' + b + ');nwr["railway"](' + b + ');' +
        ');out tags bb;';

      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(function () { controller.abort(); }, 9000) : null;

      return fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: 'data=' + encodeURIComponent(query),
        signal: controller ? controller.signal : undefined
      }).then(function (res) {
        if (timer) clearTimeout(timer);
        if (!res.ok) throw new Error('Overpass HTTP ' + res.status);
        return res.json();
      }, function (err) {
        if (timer) clearTimeout(timer);
        throw err;
      }).then(function (json) {
        return { elements: (json && json.elements) || [], source: 'OpenStreetMap Overpass Fallback' };
      });
    }

    return tryPrimaryOsmApi()
      .catch(function () { return tryOverpassFallback(); })
      .then(function (pack) {
        const result = classifyOsmElements(pack.elements, lat, lon, pack.source);
        cache[cellKey] = { ts: Date.now(), lat: lat, lon: lon, data: result, habitatVersion: 5 };
        saveOsmCache(cache);
        return result;
      })
      .catch(function (err) {
        return {
          biome: 'park',
          biomeScores: { park: 1 },
          onWater: false,
          nearWater: false,
          osmTags: ['tree', 'bench'],
          rawOsmTags: ['OSM fetch failed — showing offline fallback park'],
          parkDensity: false,
          parkName: null,
          areaName: 'Offline Fallback (OSM unreachable)',
          source: 'Offline Fallback (' + err.message + ')'
        };
      });
  }

  function searchPlaceName(query) {
    const q = String(query || '').trim();
    if (!q) return Promise.resolve([]);

    const nomUrl =
      'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=' +
      encodeURIComponent(q);

    return fetch(nomUrl, { headers: { 'Accept': 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('Nominatim HTTP ' + res.status);
        return res.json();
      })
      .then(function (items) {
        if (!Array.isArray(items)) return [];
        return items.map(function (it) {
          return {
            name: it.display_name || q,
            shortName: (it.name || (it.display_name || q).split(',')[0]).trim(),
            lat: parseFloat(it.lat),
            lon: parseFloat(it.lon),
            type: [it.class, it.type].filter(Boolean).join('='),
            source: 'Nominatim'
          };
        }).filter(function (r) { return !isNaN(r.lat) && !isNaN(r.lon); });
      })
      .catch(function () {
        const omUrl =
          'https://geocoding-api.open-meteo.com/v1/search?count=5&language=en&format=json&name=' +
          encodeURIComponent(q);
        return fetch(omUrl)
          .then(function (res) {
            if (!res.ok) throw new Error('Open-Meteo Geo HTTP ' + res.status);
            return res.json();
          })
          .then(function (json) {
            const list = (json && json.results) || [];
            return list.map(function (it) {
              const parts = [it.name, it.admin1, it.country].filter(Boolean);
              return {
                name: parts.join(', '),
                shortName: it.name,
                lat: it.latitude,
                lon: it.longitude,
                type: it.feature_code || 'place',
                source: 'Open-Meteo Geo'
              };
            });
          });
      });
  }

  // --- Free IP Geolocation Fallback (when file:// blocks browser GPS) ---
  function fetchApproxIpLocation() {
    return fetch('https://ipwho.is/')
      .then(function (r) { if (!r.ok) throw new Error('ipwho HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        if (!d || d.success === false || typeof d.latitude !== 'number') throw new Error('ipwho invalid');
        return {
          lat: d.latitude,
          lon: d.longitude,
          label: [d.city, d.region, d.country].filter(Boolean).join(', '),
          source: 'IP Approx (ipwho.is)'
        };
      })
      .catch(function () {
        return fetch('https://get.geojs.io/v1/ip/geo.json')
          .then(function (r) { if (!r.ok) throw new Error('geojs HTTP ' + r.status); return r.json(); })
          .then(function (d) {
            return {
              lat: parseFloat(d.latitude),
              lon: parseFloat(d.longitude),
              label: [d.city, d.region, d.country].filter(Boolean).join(', '),
              source: 'IP Approx (geojs.io)'
            };
          });
      });
  }

  // --- Universal Ocean, Sea, Lake & River Detection via CORS-Enabled Map Tile Sampling ---
  // Esri World Street Map renders ALL water bodies (oceans, seas, lakes, reservoirs, rivers)
  // in exact RGB(191, 217, 242) with Access-Control-Allow-Origin: * — works even in open ocean
  // or huge lakes where OSM has zero nodes nearby!
  function isEsriWaterPixel(r, g, b) {
    // Matches both coastal/inland Esri water RGB(191,217,242) and deeper open-ocean Esri blue shades!
    const nearClassic = (
      Math.abs(r - 191) <= 22 &&
      Math.abs(g - 217) <= 22 &&
      Math.abs(b - 242) <= 22 &&
      (b - r) >= 24 &&
      (b - g) >= 10
    );
    const deepOceanBlue = (
      r >= 115 && r <= 205 &&
      g >= 155 && g <= 230 &&
      b >= 195 && b <= 255 &&
      (b - r) >= 26 &&
      (b - g) >= 10
    );
    return nearClassic || deepOceanBlue;
  }

  function isBlankNoDataEsriTile(data) {
    // Esri zoom-14 deep-ocean tiles without detailed tiles return solid gray/tan (~RGB 204,204,204 or 230,230,230)
    if (!data || data.length < 16) return false;
    const r0 = data[0], g0 = data[1], b0 = data[2];
    if (Math.abs(r0 - g0) > 6 || Math.abs(g0 - b0) > 6) return false;
    if (r0 < 185 || r0 > 248) return false;
    const sampleOffsets = [0, 64, 128, 192, 250];
    for (let i = 0; i < sampleOffsets.length; i++) {
      const idx = (sampleOffsets[i] * 256 + sampleOffsets[i]) * 4;
      if (Math.abs(data[idx] - r0) > 8 || Math.abs(data[idx + 1] - g0) > 8 || Math.abs(data[idx + 2] - b0) > 8) {
        return false;
      }
    }
    return true;
  }

  // Cached Esri zoom-14 tile ImageData for instant 0ms water-pixel checks on world assets!
  const waterTileDataCache = {};

  function latLonToTilePixel(lat, lon, zoom) {
    const z = zoom || 14;
    const n = Math.pow(2, z);
    const latRad = (lat * Math.PI) / 180;
    const xf = ((lon + 180) / 360) * n;
    const yf = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    const tx = Math.floor(xf);
    const ty = Math.floor(yf);
    const px = Math.min(255, Math.max(0, Math.floor((xf - tx) * 256)));
    const py = Math.min(255, Math.max(0, Math.floor((yf - ty) * 256)));
    return { z: z, tx: tx, ty: ty, px: px, py: py, key: z + '/' + ty + '/' + tx };
  }

  // Synchronous instant check (returns true=water, false=land, null=tile not cached yet)
  function isPointOnWaterSync(lat, lon) {
    const tp = latLonToTilePixel(lat, lon, 14);
    const data = waterTileDataCache[tp.key];
    if (!data) return null;
    const idx = (tp.py * 256 + tp.px) * 4;
    return isEsriWaterPixel(data[idx], data[idx + 1], data[idx + 2]);
  }

  function detectWaterFromMapTile(lat, lon, zoomOverride) {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      return Promise.resolve({ checked: false, onWater: false, nearWater: false });
    }
    const useZoom = zoomOverride || 14;
    const tp = latLonToTilePixel(lat, lon, useZoom);
    const zoom = tp.z, tx = tp.tx, ty = tp.ty, px = tp.px, py = tp.py;

    const url = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/' + zoom + '/' + ty + '/' + tx;

    return new Promise(function (resolve) {
      function analyzeTileData(data) {
        function isWaterAt(x, y) {
          const cx = Math.min(255, Math.max(0, Math.round(x)));
          const cy = Math.min(255, Math.max(0, Math.round(y)));
          const idx = (cy * 256 + cx) * 4;
          return isEsriWaterPixel(data[idx], data[idx + 1], data[idx + 2]);
        }

        const centerHit = isWaterAt(px, py);
        let patchHits = 0;
        let patchTotal = 0;
        for (let dx = -4; dx <= 4; dx += 2) {
          for (let dy = -4; dy <= 4; dy += 2) {
            patchTotal += 1;
            if (isWaterAt(px + dx, py + dy)) patchHits += 1;
          }
        }
        const onWater = centerHit || (patchHits >= 12);

        let ringHits = 0;
        const radii = [10, 20];
        for (let rIdx = 0; rIdx < radii.length; rIdx++) {
          const rad = radii[rIdx];
          for (let k = 0; k < 16; k++) {
            const ang = (k / 16) * Math.PI * 2;
            const sx = px + Math.cos(ang) * rad;
            const sy = py + Math.sin(ang) * rad;
            if (sx >= 0 && sx <= 255 && sy >= 0 && sy <= 255 && isWaterAt(sx, sy)) {
              ringHits += 1;
            }
          }
        }
        const nearWater = onWater || ringHits >= 2;
        return { checked: true, onWater: onWater, nearWater: nearWater, patchHits: patchHits, patchTotal: patchTotal, ringHits: ringHits };
      }

      if (waterTileDataCache[tp.key]) {
        const cachedRes = analyzeTileData(waterTileDataCache[tp.key]);
        if (!cachedRes.onWater && useZoom === 14 && isBlankNoDataEsriTile(waterTileDataCache[tp.key])) {
          detectWaterFromMapTile(lat, lon, 7).then(resolve);
          return;
        }
        resolve(cachedRes);
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      let done = false;
      const timer = setTimeout(function () {
        if (done) return;
        done = true;
        resolve({ checked: false, onWater: false, nearWater: false, reason: 'tile timeout' });
      }, 6000);

      img.onload = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 256;
          canvas.height = 256;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, 256, 256);
          const data = ctx.getImageData(0, 0, 256, 256).data;
          // Deep ocean tiles at zoom 14 often return blank Esri "Map data not available" gray tiles -> fall back to zoom 7!
          if (useZoom === 14 && isBlankNoDataEsriTile(data)) {
            detectWaterFromMapTile(lat, lon, 7).then(resolve);
            return;
          }
          // Keep cache tidy (up to 16 recent tiles)
          const cKeys = Object.keys(waterTileDataCache);
          if (cKeys.length > 16) delete waterTileDataCache[cKeys[0]];
          waterTileDataCache[tp.key] = data;
          resolve(analyzeTileData(data));
        } catch (err) {
          resolve({ checked: false, onWater: false, nearWater: false, reason: err.message });
        }
      };

      img.onerror = function () {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (useZoom === 14) {
          detectWaterFromMapTile(lat, lon, 7).then(resolve);
          return;
        }
        resolve({ checked: false, onWater: false, nearWater: false, reason: 'tile load error' });
      };

      img.src = url;
    });
  }

  // --- Classic FireRed Location Signboard: Global Ocean/Sea Lookup + Cached Nominatim Reverse Geocode ---
  const PLACE_CACHE_KEY = 'pokemon_eco_reverse_place_v1';
  const placeMemCache = {};

  function rememberPlace(key, entry) {
    placeMemCache[key] = entry;
    const keys = Object.keys(placeMemCache);
    if (keys.length > 64) delete placeMemCache[keys[0]];
  }

  function loadPlaceCache() {
    try { return JSON.parse(global.localStorage.getItem(PLACE_CACHE_KEY) || '{}'); }
    catch (e) { return {}; }
  }

  function savePlaceCache(cache) {
    try {
      const keys = Object.keys(cache);
      if (keys.length > 60) {
        keys.sort(function (a, b) { return (cache[a].ts || 0) - (cache[b].ts || 0); });
        for (let i = 0; i < keys.length - 45; i++) delete cache[keys[i]];
      }
      global.localStorage.setItem(PLACE_CACHE_KEY, JSON.stringify(cache));
    } catch (e) { /* ignore */ }
  }

  function getOceanNameForCoords(lat, lon) {
    // Major enclosed seas first
    if (lat >= 30 && lat <= 46 && lon >= -6 && lon <= 37) return { title: 'Mediterranean Sea', subtitle: 'Open Sea' };
    if (lat >= 9 && lat <= 23 && lon >= -88 && lon <= -60) return { title: 'Caribbean Sea', subtitle: 'Open Sea' };
    if (lat >= 18 && lat <= 31 && lon >= -98 && lon <= -80) return { title: 'Gulf of Mexico', subtitle: 'Open Sea' };
    if (lat >= 41 && lat <= 47 && lon >= 27 && lon <= 42) return { title: 'Black Sea', subtitle: 'Open Sea' };
    if (lat >= 12 && lat <= 30 && lon >= 32 && lon <= 44) return { title: 'Red Sea', subtitle: 'Open Sea' };
    if (lat >= 53 && lat <= 66 && lon >= 10 && lon <= 30) return { title: 'Baltic Sea', subtitle: 'Open Sea' };
    if (lat >= 51 && lat <= 61 && lon >= -4 && lon <= 9) return { title: 'North Sea', subtitle: 'Open Sea' };
    if (lat >= 33 && lat <= 52 && lon >= 127 && lon <= 142) return { title: 'Sea of Japan', subtitle: 'Open Sea' };
    if (lat >= 2 && lat <= 24 && lon >= 105 && lon <= 121) return { title: 'South China Sea', subtitle: 'Open Sea' };
    if (lat >= -37 && lat <= -33.5 && lon >= -59 && lon <= -54.5) return { title: 'Río de la Plata', subtitle: 'Estuary' };
    if (lat >= -46 && lat <= -30 && lon >= 149 && lon <= 174) return { title: 'Tasman Sea', subtitle: 'Open Sea' };
    if (lat >= -26 && lat <= -9 && lon >= 142 && lon <= 168) return { title: 'Coral Sea', subtitle: 'Open Sea' };
    if (lat >= 5 && lat <= 25 && lon >= 50 && lon <= 76) return { title: 'Arabian Sea', subtitle: 'Open Sea' };
    if (lat >= 5 && lat <= 23 && lon >= 80 && lon <= 98) return { title: 'Bay of Bengal', subtitle: 'Open Sea' };
    // Polar oceans
    if (lat >= 66) return { title: 'Arctic Ocean', subtitle: 'Open Ocean' };
    if (lat <= -60) return { title: 'Southern Ocean', subtitle: 'Open Ocean' };
    // Indian Ocean
    if (lon >= 20 && lon <= 147 && lat < 30 && lat > -60) {
      if (lon < 120 || lat < -10) return { title: 'Indian Ocean', subtitle: 'Open Ocean' };
    }
    // Atlantic Ocean (roughly -70..20 in South, -80..15 in North)
    const inAtlantic = (lat >= 0 && lon >= -82 && lon <= 15) || (lat < 0 && lon >= -70 && lon <= 20);
    if (inAtlantic) {
      return { title: lat < -5 ? 'South Atlantic Ocean' : 'Atlantic Ocean', subtitle: 'Open Ocean' };
    }
    // Pacific Ocean
    return { title: 'Pacific Ocean', subtitle: 'Open Ocean' };
  }

  function fetchReversePlace(lat, lon) {
    const cellKey = Math.round(lat / 0.004) + ':' + Math.round(lon / 0.004); // ~450m cell cache
    const now = Date.now();
    if (placeMemCache[cellKey] && (now - placeMemCache[cellKey].ts) < 24 * 3600000) {
      return Promise.resolve(placeMemCache[cellKey].data);
    }
    const stored = loadPlaceCache();
    if (stored[cellKey] && (now - stored[cellKey].ts) < 24 * 3600000) {
      rememberPlace(cellKey, stored[cellKey]);
      return Promise.resolve(stored[cellKey].data);
    }

    const url =
      'https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' +
      lat.toFixed(5) + '&lon=' + lon.toFixed(5) + '&zoom=16&addressdetails=1';

    return fetch(url, { headers: { 'Accept': 'application/json' } })
      .then(function (res) {
        if (!res.ok) return null;
        return res.json();
      })
      .then(function (json) {
        const addr = (json && json.address) || {};
        const parsed = {
          neighborhood: (addr.neighbourhood || addr.suburb || addr.quarter || addr.borough || addr.city_district || '').trim(),
          city: (addr.city || addr.town || addr.village || addr.municipality || addr.hamlet || '').trim(),
          state: (addr.state || addr.province || addr.region || addr.county || '').trim(),
          country: (addr.country || '').trim(),
          waterName: (addr.ocean || addr.sea || addr.bay || addr.water || '').trim()
        };
        const entry = { ts: now, data: parsed };
        rememberPlace(cellKey, entry);
        stored[cellKey] = entry;
        savePlaceCache(stored);
        return parsed;
      })
      .catch(function () {
        return null;
      });
  }

  function isGenericAreaName(name) {
    if (!name) return true;
    const s = String(name).trim().toLowerCase();
    if (!s || s.length < 2) return true;
    return (
      s === 'unnamed area' ||
      s === 'manual test park' ||
      s.indexOf('offline fallback') === 0 ||
      s.indexOf('open ocean') === 0 ||
      s.indexOf('open lake') === 0 ||
      s.indexOf('area ') === 0
    );
  }

  function resolveLocationSign(lat, lon, osmResult, revPlace, prefs) {
    const cfg = Object.assign({
      enabled: true,
      water: true,
      city: true,
      neighborhood: true,
      parks: true,
      mountains: true,
      landmarks: true,
      regions: true
    }, prefs || {});
    if (!cfg.enabled) return null;

    const o = osmResult || {};
    const p = revPlace || {};
    const biome = o.biome || 'park';
    const tags = Array.isArray(o.osmTags) ? o.osmTags : [];
    const city = p.city || '';
    const nbhd = p.neighborhood || '';
    const state = p.state || '';
    const country = p.country || '';

    function buildSub(parts) {
      const seen = {};
      const out = [];
      for (let i = 0; i < parts.length; i++) {
        const v = String(parts[i] || '').trim();
        if (!v) continue;
        const low = v.toLowerCase();
        if (seen[low]) continue;
        seen[low] = true;
        out.push(v);
      }
      return out.join(', ');
    }

    // 1. Named Bridges, Airports, Museums & Special Landmarks (toggled by cfg.landmarks)
    const isLandmarkTag = o.onBridge ||
      tags.indexOf('airport') !== -1 ||
      tags.indexOf('museum') !== -1 ||
      tags.indexOf('lighthouse') !== -1 ||
      tags.indexOf('stadium') !== -1;
    if (cfg.landmarks && isLandmarkTag && !isGenericAreaName(o.areaName)) {
      return { title: o.areaName, subtitle: buildSub([city || state, country]), theme: 'landmark', category: 'landmarks' };
    }

    // 2. Named Parks, Forests, Wetlands & Nature Reserves (toggled by cfg.parks)
    if (cfg.parks && !isGenericAreaName(o.parkName) && (biome === 'park' || biome === 'forest' || biome === 'wetland')) {
      return { title: o.parkName, subtitle: buildSub([city || state, country]), theme: 'nature', category: 'parks' };
    }
    if (cfg.parks && !isGenericAreaName(o.areaName) && (biome === 'park' || biome === 'forest' || biome === 'wetland')) {
      return { title: o.areaName, subtitle: buildSub([city || state, country]), theme: 'nature', category: 'parks' };
    }

    // 3. Named Mountains, Caves, Glaciers, Volcanoes & Deserts (toggled by cfg.mountains)
    const isMountainBiome = biome === 'mountain' || biome === 'cave' || biome === 'glacier' || biome === 'volcanic' || biome === 'desert';
    if (cfg.mountains && isMountainBiome && !isGenericAreaName(o.areaName)) {
      return { title: o.areaName, subtitle: buildSub([city || state, country]), theme: 'mountain', category: 'mountains' };
    }

    // 4. Named Water Bodies, Beaches, Oceans & Seas (toggled by cfg.water)
    const isWaterZone = biome === 'beach' || biome === 'freshwater' || biome === 'saltwater';
    if (cfg.water && isWaterZone && !isGenericAreaName(o.areaName)) {
      return { title: o.areaName, subtitle: buildSub([city || state, country]), theme: 'water', category: 'water' };
    }
    if (cfg.water && o.onWater && (biome === 'saltwater' || !city)) {
      if (p.waterName && !isGenericAreaName(p.waterName)) {
        return { title: p.waterName, subtitle: buildSub([state, country]) || 'Open Water', theme: 'water', category: 'water' };
      }
      const oc = getOceanNameForCoords(lat, lon);
      return { title: oc.title, subtitle: oc.subtitle, theme: 'water', category: 'water' };
    }

    // 5. Neighborhood / Suburb / District (toggled by cfg.neighborhood)
    if (cfg.neighborhood && nbhd && nbhd.toLowerCase() !== city.toLowerCase()) {
      return { title: nbhd, subtitle: buildSub([city || state, country]), theme: 'urban', category: 'neighborhood' };
    }

    // 6. City / Town / Village (toggled by cfg.city)
    if (cfg.city && city) {
      const subParts = (state && state.toLowerCase() !== city.toLowerCase()) ? [state, country] : [country];
      return { title: city, subtitle: buildSub(subParts), theme: 'urban', category: 'city' };
    }

    // 7. Province / State & Country (toggled by cfg.regions)
    if (cfg.regions && state) {
      return { title: state, subtitle: country || 'Region', theme: 'region', category: 'regions' };
    }
    if (cfg.regions && country) {
      return { title: country, subtitle: 'Exploration Zone', theme: 'region', category: 'regions' };
    }

    // 8. Final Water Fallback if on water & cfg.water enabled
    if (cfg.water && o.onWater) {
      const oc2 = getOceanNameForCoords(lat, lon);
      return { title: oc2.title, subtitle: oc2.subtitle, theme: 'water', category: 'water' };
    }
    return null;
  }

  PokeEco.WorldApi = {
    pointInRing,pointToSegmentMeters,
    getGridCell: getGridCell,
    getGridCellBounds: getGridCellBounds,
    haversineMeters: haversineMeters,
    nearestBank,
    byShore: (lat,lon,banks) => Number.isFinite(lat) && Number.isFinite(lon) && !!banks?.some(b => pointToSegmentMeters(lat,lon,...b) <= 100),
    regionalWeather, getTelemetry: getTelemetry, cachedHabitat,
    getMoonPhase: getMoonPhase,
    getSeason: getSeason,
    getAstronomicalEvent: getAstronomicalEvent,
    isPlayerBirthday: isPlayerBirthday,
    getTimeOfDay: getTimeOfDay,
    getLocalTimeInfo: getLocalTimeInfo,
    getSolarLunarSkyState: getSolarLunarSkyState,
    mapWmoToWeather: mapWmoToWeather,
    detectDeviceCharging: detectDeviceCharging,
    fetchLiveWeather: fetchLiveWeather,
    fetchTerrainElevation: fetchTerrainElevation,
    classifyOsmElements,
    fetchOsmBiome: fetchOsmBiome,
    detectWaterFromMapTile: detectWaterFromMapTile,
    isPointOnWaterSync: isPointOnWaterSync,
    searchPlaceName: searchPlaceName,
    fetchApproxIpLocation: fetchApproxIpLocation,
    getOceanNameForCoords: getOceanNameForCoords,
    fetchReversePlace: fetchReversePlace,
    resolveLocationSign: resolveLocationSign
  };
})(window);
