/* ==========================================================================
 * Pokémon Eco — Phase 5: Unified Idle Modes & Shared Offline Route Simulator
 * Zero background GPS polling, zero server required, zero OS push alerts!
 *
 * Trail, Workout and Secret Base share a session lock. Older modes are claim-only.
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  // Allowed general Poké Balls inside Auto-Catch (NO conditional/type balls & NO Master Ball!)
  const AUTO_CATCH_ALLOWED_BALLS = [
    'poke_ball',
    'great_ball',
    'ultra_ball',
    'safari_ball',
    'premier_ball',
    'luxury_ball',
    'heal_ball'
  ];

  const MODE_META = {
    auto_catch: {
      id: 'auto_catch',
      name: 'Auto-Catch',
      icon: 'silph_scope',
      kind: 'walking',
      minDurationMinutes: 5,
      defaultTargetMinutes: 30,
      maxDurationMinutes: 120,
      dailyLimit: 0,
      costNote: '120 min per day',
      desc: 'Auto-catch as you walk. Safari Balls get a 1.9× boost.'
    },
    trail_hike: {
      id: 'trail_hike',
      name: 'Trail & Hike',
      icon: 'power_anklet',
      kind: 'walking',
      minDurationMinutes: 15,
      defaultTargetMinutes: 45,
      maxDurationMinutes: 120,
      dailyLimit: 0,
      costNote: 'Free · Min 15 min',
      desc: 'For walks and hikes only. Vehicle travel won’t count. Save a checkpoint before turning back or halfway around a loop. Save up to 12 encounters. Walk 10 km for a rare discovery where available.'
    },
    gym_workout: {
      id: 'gym_workout',
      name: 'Workout',
      icon: 'power_weight',
      kind: 'stationary',
      minDurationMinutes: 15,
      defaultTargetMinutes: 45,
      maxDurationMinutes: 90,
      dailyLimit: 0,
      costNote: 'Free · 15–90 min',
      desc: 'Train solo or share XP with your party. Partners also gain friendship.'
    },
    study_focus: {
      id: 'study_focus',
      name: 'Study',
      icon: 'rule_book',
      kind: 'stationary',
      minDurationMinutes: 25,
      defaultTargetMinutes: 25,
      maxDurationMinutes: 90,
      dailyLimit: 0,
      costNote: 'Free · 25 / 50 / 90 min',
      desc: 'Make research progress and meet a quiet visitor.'
    },
    cafe_meal: {
      id: 'cafe_meal',
      name: 'Café',
      icon: 'tea',
      kind: 'stationary',
      minDurationMinutes: 15,
      defaultTargetMinutes: 30,
      maxDurationMinutes: 60,
      dailyLimit: 2,
      costNote: '2×/day · Optional 1× Berry',
      desc: 'Share XP and friendship with your party. A chef and a visitor will stop by.'
    },
    social:{id:'social',name:'Friends',kind:'stationary',icon:'poffin',minDurationMinutes:30,defaultTargetMinutes:30,maxDurationMinutes:60,dailyLimit:1,
      costNote:'Once daily · 30 min',desc:'Enjoy time with friends while your partner gathers a picnic treat.'},
    garden:{id:'garden',name:'Secret Base',kind:'stationary',icon:'razz_berry',minDurationMinutes:15,defaultTargetMinutes:120,maxDurationMinutes:1440,dailyLimit:1,
      costNote:'Once daily · 15 min or more',desc:'Time away brings a shared meal, field notes and picnic treats. Your garden blooms in two hours. After 8 hours away in one visit, a rare guest may be waiting for you!'}
  };

  const STUDY_VISITORS = [63,96,137,122,280,287,307,358]; // Abra, Drowzee, Porygon, Mr. Mime
  const CAFE_VISITORS = [52,143,39,133,179,183,190,209,241,287,300,315];  // Meowth, Snorlax, Jigglypuff, Eevee

  // Sessions carry their starting allowance, so reopening the game cannot extend a run.
  const BRACELET_MS = MODE_META.auto_catch.maxDurationMinutes * 60000;
  function braceletRemaining(daily) {
    return Math.max(0, BRACELET_MS - Math.max(0, Number(daily.braceletUsedMs) || 0));
  }

  function braceletElapsed(session, now) {
    const limit = session.braceletLimitMs ?? BRACELET_MS;
    return Math.max(0, Math.min(limit, now - session.startedAt));
  }

  function braceletAttempts(session) {
    // Prorate the old 18-attempt maximum across claims. Keep fractional progress.
    const used = session.braceletPriorMs || 0;
    const earned = ms => Math.ceil(18 * ms / BRACELET_MS);
    return earned(used + session.claimedMs) - earned(used);
  }

  function settleBracelet(session, daily, now) {
    if (session.modeId !== 'auto_catch' || session.unlimited) return;
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    const end = session.startedAt + braceletElapsed(session, now);
    const todayMs = Math.max(0, end - Math.max(session.startedAt, midnight.getTime()));
    daily.braceletUsedMs = Math.min(BRACELET_MS, (daily.braceletUsedMs || 0) + todayMs);
    if (session.claimedMs != null) daily.braceletClaimsMs = (daily.braceletClaimsMs || 0) + todayMs;
  }

  // A single main mission is available at a time. Review the activity before unlocking it.
  // Retired modes can finish sessions saved by previous releases.
  const lessons=[
    ['trail_hike',3,'As often as you like'],['garden',5,'Once a day'],['gym_workout',12,'Once a day']
  ];
  const unlocked=(s,id)=>!!s.idleUnlocks?.some(k=>k===id||id==='garden'&&['cafe_meal','study_focus','social'].includes(k));
  const frequency=id=>lessons.find(row=>row[0]===id)?.[2];
  function nextLesson(s){
    if(s?.opening)return null;
    const row=lessons.find(([id])=>!unlocked(s,id));
    if(!row || !s.started)return null;
    const [id,goal,limit]=row,mode=MODE_META[id],count=PokeEco.Progression.caught(s);
    return {id:'idle_'+id,modeId:id,title:'Field lesson · '+mode.name,
      detail:'Register '+goal+' different species. '+mode.desc+' '+limit+'.',
      ready:count>=goal,progress:Math.min(count,goal)+'/'+goal+' species'};
  }
  function learn(s,id){
    const lesson=nextLesson(s);
    if(!lesson?.ready||lesson.modeId!==id)return false;
    (s.idleUnlocks??=[]).push(id);
    return true;
  }

  function getModeList() {
    return lessons.map(([id])=>MODE_META[id]);
  }

  // Smart In-App Context Suggestion (Zero OS push alerts — checks current OSM biome & tags when standing still!)
  const SUGGESTION_PAUSE = 2 * 60 * 60 * 1000;
  function detectSuggestedMode(env, state) {
    if (state?.idleSuggestionAfter > Date.now()) return null;
    if (!env || !state || !state.started || state.activeIdleSession) return null;
    const tags = Array.isArray(env.osmTags) ? env.osmTags : [];
    const has = function (k) { return tags.indexOf(k) !== -1; };
    const b = env.biome || '';
    const daily = state.daily || {};

    if ((has('cafe') || has('restaurant') || has('bakery')) && (daily.cafeModesUsed || 0) < 2) {
      return {
        modeId: 'garden',
        title: 'Prof. Oak',
        body: '"Hey! It seems like you\'re near a café — do you want to share a meal at your Secret Base?"'
      };
    }
    if (has('gym') || has('sports_centre') || has('pitch') || has('stadium')) {
      return {
        modeId: 'gym_workout',
        title: 'Prof. Oak',
        body: '"Hey! It looks like you\'re near a gym — do you want to start Workout Mode?"'
      };
    }
    if (has('library') || has('university') || has('school') || has('bookshop')) {
      return {
        modeId: 'garden',
        title: 'Prof. Oak',
        body: '"Hey! Seems like a quiet study spot — do you want to study at your Secret Base?"'
      };
    }
    if (b === 'park' || b === 'forest' || b === 'mountain' || b === 'beach' || b === 'grassland' || has('trail') || has('nature_reserve')) {
      return {
        modeId: 'trail_hike',
        title: 'Prof. Oak',
        body: '"Hey! Looks like a lovely park or trail — do you want to start Trail & Hike Mode?"'
      };
    }
    return null;
  }

  // --- Phase 5.1: Shared Offline Route & Spawn Simulation Engine ---
  // Calculates winding distance (+25% curve factor + loop-walk baseline fallback), interpolates 3–5 sample points
  // along the route, builds ecological encounters with 0 background GPS polling, and records distance for Eggs!
  function simulateOfflineWalkingRoute(session, endCoords, envNow, state) {
    const WorldApi = PokeEco.WorldApi;
    const Ecology = PokeEco.Ecology;
    const DistanceService = PokeEco.DistanceService;

    const startLat = session.startCoords ? session.startCoords.lat : (envNow.lat || 0);
    const startLon = session.startCoords ? session.startCoords.lon : (envNow.lon || 0);
    const endLat = (endCoords && typeof endCoords.lat === 'number') ? endCoords.lat : startLat;
    const endLon = (endCoords && typeof endCoords.lon === 'number') ? endCoords.lon : startLon;

    const rawElapsedMin = Math.max(1, (Date.now() - (session.startedAt || Date.now())) / 60000);
    const elapsedMin = session.modeId === 'auto_catch' && session.claimedMs != null
      ? session.claimedMs / 60000
      : Math.min(120, Math.max(session.simulatedMinOverride || 0, rawElapsedMin));

    let straightM = 0;
    if (WorldApi && typeof WorldApi.haversineMeters === 'function') {
      straightM = WorldApi.haversineMeters(startLat, startLon, endLat, endLon);
    }

    // An endpoint average is a lower bound. Only exclude clearly fast trips.
    // Auto-Catch shares this helper but is independent of hiking.
    if(!session.walk&&session.modeId==='trail_hike'&&straightM>200*Math.max(rawElapsedMin,session.simulatedMinOverride||0)){
      return {elapsedMin:Math.round(elapsedMin),simulatedMeters:0,routeStyle:'Vehicle travel excluded',
        eggMinutesReduced:0,encounters:[],tooFast:true};
    }
    // Apply +25% winding factor for point-to-point walks; if loop walk (<120m net displacement), estimate via elapsed time!
    let simulatedMeters = 0;
    let routeStyle = 'Point-to-Point (+25% winding)';
    if(session.walk){
      simulatedMeters=session.walk.meters;
      routeStyle=session.walk.checkpoints+' checkpoints'+(session.walk.rawMeters!=null?' · curve estimate included':'');
    }else if (straightM >= 120) {
      simulatedMeters = Math.round(Math.min(18000, straightM * 1.25));
    } else {
      // Loop walk / park circuit baseline (~65m/min leisurely stroll, capped at 90m)
      simulatedMeters = Math.round(Math.min(90, elapsedMin) * 65);
      routeStyle = 'Loop Walk Estimate';
    }

    // Feed calculated meters directly into universal DistanceService -> accelerates Mystery Eggs (100m = -5 min)!
    let distResult = { eggMinutesReduced: 0, eggCount: 0 };
    if (DistanceService && typeof DistanceService.recordDistanceWalked === 'function' && simulatedMeters > 0) {
      distResult = DistanceService.recordDistanceWalked(state, simulatedMeters, 'idle_' + session.modeId);
    }

    // Interpolate 3 to 5 sample points along start -> end using cached 100m OSM cells if available
    const sampleCount = simulatedMeters >= 1200 ? 5 : simulatedMeters >= 450 ? 4 : 3;
    const sampleEnvs = [];
    for (let i = 0; i < sampleCount; i++) {
      const frac = sampleCount === 1 ? 0 : (i / (sampleCount - 1));
      const stop = session.walk?.points;
      const mark = stop?.[Math.round(frac*(stop.length-1))];
      const sLat = mark?.lat ?? (startLat + (endLat - startLat) * frac);
      const sLon = mark?.lon ?? (startLon + (endLon - startLon) * frac);
      const sampleEnv = Object.assign({},session.walk?session.startEnvSnapshot:envNow,{lat:sLat,lon:sLon});
      // Reuse cached OSM biome/tags from session start or current env cleanly (zero extra Overpass hammering!)
      const cached=WorldApi.cachedHabitat?.(sLat,sLon);
      if(cached)Object.assign(sampleEnv,cached);
      if (i === 0 && session.startEnvSnapshot) {
        sampleEnv.biome = session.startEnvSnapshot.biome || envNow.biome;
        sampleEnv.osmTags = Array.isArray(session.startEnvSnapshot.osmTags) ? session.startEnvSnapshot.osmTags.slice() : (envNow.osmTags || []);
        sampleEnv.nearWater = !!session.startEnvSnapshot.nearWater;
        sampleEnv.areaName = session.startEnvSnapshot.areaName || envNow.areaName;
        sampleEnv.localName=session.startEnvSnapshot.localName;
        sampleEnv.locality=session.startEnvSnapshot.locality;
      }
      sampleEnvs.push(sampleEnv);
    }

    // Generate plausible encounter pool (~1 encounter per ~4 min or ~150m, capped at 18)
    const countByTime = Math.floor(elapsedMin / 4);
    const countByDist = Math.floor(simulatedMeters / 150);
    const count = Math.max(3, Math.min(18, Math.max(countByTime, countByDist)));
    // Short sessions must not multiply the previous daily ceiling of 18 attempts.
    const trailRolls=Math.max(3, Math.min(18,countByDist), Math.floor(simulatedMeters/250));
    const encCount=session.walk?Math.min(100,trailRolls):Math.min(count,session.attemptLimit??18);
    const generated=[],rare=[];
    const pools=sampleEnvs.map((area,i)=>{
      if(PokeEco.Journey)area.badges=state.journey?.count||0;
      area.partyLevel=Ecology.partyLevel(state.party);
      const table=Ecology.computeSpawnTable(area,session.walk?new Date(session.walk.finished):new Date());
      if(session.walk&&simulatedMeters>=10000){
        for(const row of table?.rows||[]){
          if(row.percent>0&&row.percent<=.5&&['rare','ultra_rare'].includes(row.species.rarityTier))rare.push({row,i});
        }
      }
      return table;
    });
    function discover(i,table,guaranteed=false){
      if(!table?.rows?.length)return false;
      const area=sampleEnvs[i],enc=Ecology.createEncounterFromTable(table,area,state.catchCombo,false,session.walk?.finished);
      if(!enc||enc.speciesId===369&&!PokeEco.Missions?.canMeetRelicanth?.(state))return false;
      enc.wildBehavior=Ecology.rollWildBehavior(area,'idle');
      if(session.walk?.points?.length)enc.routeIndex=Math.round(i*(session.walk.points.length-1)/(pools.length-1));
      enc.routeEnv=area;
      if(guaranteed)enc.trailRare=true;
      generated.push(enc);
      return true;
    }
    for(let k=0;k<encCount;k++)discover(k%pools.length,pools[k%pools.length]);
    // Draw only from the actual habitats and keep the usual eligibility gates.
    if(rare.length){
      const ultra=simulatedMeters>=21000?rare.filter(({row})=>row.percent<=.25&&row.species.rarityTier==='ultra_rare'):[];
      for(const choices of [ultra,rare]){
        let found=false;
        while(choices.length&&!found){
          const [{row,i}]=choices.splice(Math.floor(Math.random()*choices.length),1);
          found=discover(i,{rows:[row],totalWeight:row.weight},true);
        }
        if(found)break;
      }
    }
    return {
      elapsedMin: Math.round(elapsedMin),
      simulatedMeters: simulatedMeters,
      routeStyle: routeStyle,
      eggMinutesReduced: distResult.eggMinutesReduced || 0,
      encounters: generated
    };
  }

  // Pick next available allowed Poké Ball respecting optional per-ball caps in Auto-Catch
  function pickNextAutoCatchBall(state, cfg, spentMap) {
    const caps = (cfg && cfg.ballCaps) || null;
    for (let i = 0; i < AUTO_CATCH_ALLOWED_BALLS.length; i++) {
      const bid = AUTO_CATCH_ALLOWED_BALLS[i];
      const owned = (state.bag && state.bag[bid]) || 0;
      if (owned <= 0) continue;
      if (caps) {
        const capVal = caps[bid];
        if (typeof capVal === 'number') {
          if (capVal <= 0) continue;
          if ((spentMap[bid] || 0) >= capVal) continue;
        }
      }
      return bid;
    }
    return null;
  }

  // --- Resolve Any Completed Idle Mode Session ---
  function resolveSession(session, endCoords, envNow, state) {
    const Data = PokeEco.Data;
    const Ecology = PokeEco.Ecology;
    const Storage = PokeEco.Storage;
    const modeId = session.modeId;
    const meta = MODE_META[modeId] || MODE_META.trail_hike;
    const now = Date.now();
    const rawElapsedMin = Math.max(1, (now - (session.startedAt || now)) / 60000);
    const elapsedMin = modeId==='garden'&&session.gardenAwayMs!=null&&!session.simulatedMinOverride ? Math.floor(session.gardenAwayMs/60000) : session.claimedMs != null ? Math.round(session.claimedMs / 60000)
      : Math.round(Math.min(meta.maxDurationMinutes || 120, Math.max(session.simulatedMinOverride || 0, rawElapsedMin)));

    const result = {
      modeId: modeId,
      modeName: meta.name,
      icon: meta.icon,
      elapsedMin: elapsedMin,
      simulatedMeters: 0,
      eggMinutesReduced: 0,
      caughtMons: [],
      escapedCount: 0,
      ballsSpent: {},
      coinsEarned: 0,
      itemsEarned: [],
      xpSummary: [],
      friendshipNote: '',
      manualEncounters: [], // Saved trail discoveries or a visitor.
      spawnChefNpc: false,
      highlights: []
    };

    const partner = PokeEco.Storage.partner(state) || (state.party && state.party[0]) || null;

    const team=(state.party||[]).filter(m=>m.level<100&&m.hp!==0);
    function grantXP(mon,amount){
      if(!mon||mon.level>=100||mon.hp===0)return;
      const before=mon.level, gain=Math.round(amount*(mon.heldItem==='lucky_egg'?1.5:1));
      mon.xp=(mon.xp||0)+gain;
      while(mon.level<100&&mon.xp>=Ecology.xpForNextLevel(mon.level)){
        mon.xp-=Ecology.xpForNextLevel(mon.level++);
      }
      if(before<mon.level){
        PokeEco.Combat?.ensureCombatState(mon);
        PokeEco.Progression.reportLevel(state,mon,before);
      }
      result.xpSummary.push((mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name)+' +'+gain+' XP'+(mon.level>before?' · Lv. '+mon.level:''));
    }
    if(modeId==='garden'||modeId==='social'){
      function give(id,qty){
        state.bag[id]=(state.bag[id]||0)+qty;
        result.itemsEarned.push({id,qty,name:Data.ITEMS[id].name});
      }
      if(modeId==='garden'){
        if(elapsedMin<15)return result;
        for(const m of state.party||[]){
          grantXP(m,Math.min(60,elapsedMin));
          Ecology.gainFriendship(state,m,2);
        }
        result.friendshipNote='Your party shared a meal together.';
        if(elapsedMin>=25){
          state.baseFieldNotes=(state.baseFieldNotes||0)+1;
          result.highlights.push('Field notes complete · '+state.baseFieldNotes+' study sessions');
        }
        if(elapsedMin>=120){
          give('pinap_berry',5);
          state.gardenBlooms=(state.gardenBlooms||0)+1;
        }
      }
      if(modeId==='social'||elapsedMin>=30){
        give('poffin',1);
        result.highlights.push('Your partner saved you a treat from the picnic!');
      }
      return result;
    }
    if (modeId === 'auto_catch') {
      const sim = simulateOfflineWalkingRoute(session, endCoords, envNow, state);
      result.simulatedMeters = sim.simulatedMeters;
      result.eggMinutesReduced = sim.eggMinutesReduced;
      result.highlights.push('Simulated Route: ' + (sim.simulatedMeters / 1000).toFixed(2) + ' km (' + sim.routeStyle + ')');
      if (sim.eggMinutesReduced > 0) {
        result.highlights.push('Mystery Eggs accelerated by -' + sim.eggMinutesReduced + ' min!');
      }

      const spent = {};
      let totalXp = 0;
    const escaped=[];
      for (let i = 0; i < sim.encounters.length; i++) {
        let enc = sim.encounters[i];
        if (enc.speciesId === 143 || enc.speciesId === 352) continue; // Require a flute or a manual reveal.
        const bid = pickNextAutoCatchBall(state, session.config, spent);
        if (!bid) {
          result.highlights.push('Auto-Catch stopped early: reached Ball cap or ran out of allowed Balls.');
          break;
        }
        state.bag[bid] = Math.max(0, (state.bag[bid] || 0) - 1);
        spent[bid] = (spent[bid] || 0) + 1;

        const pityPct = (state.speciesPity && state.speciesPity[enc.speciesId]) || 0;
        const info = Ecology.computeCatchBallInfo(enc, bid, null, {
          env: enc.routeEnv || envNow,
          pokedex: state.pokedex,
          partner: partner,
          pityPct: pityPct,
          catchCombo: state.catchCombo
        });
        // Exclusive Auto-Catch Safari Ball 1.9× Catch Buff!
        let chance = info.chance;
        if (bid === 'safari_ball') {
          chance = Math.min(0.95, chance * 1.9);
        }
        if (Math.random() < chance) {
          if (!state.speciesPity) state.speciesPity = {};
          state.speciesPity[enc.speciesId] = 0;
          const disguise=Ecology.resolveDisguise(enc);
          const sp=disguise?global.PokeEco.Data.SPECIES_BY_ID[132]:enc.species;
          if(disguise){
            enc={...enc,species:sp,speciesId:sp.id,ability:'Imposter',gender:Ecology.rollGender(sp.genderRate),size:Ecology.rollSizeVariation(sp.heightDm)};
            state.stats.dittoCatches=(state.stats.dittoCatches||0)+1;
          }
          const fieldStamps = Ecology.computeEcologicalFieldStamps(enc, enc.routeEnv || envNow);
          const mon = {
            uid: Storage.makeUid(),
            speciesId: sp.id,form:enc.form,
            nickname: '',
            level: enc.level,
            xp: 0,
            friendship: typeof sp.baseHappiness === 'number' ? sp.baseHappiness : 70,
            gender: enc.gender,
            ability: enc.ability,
            caughtBall: bid,
            shiny: enc.shiny,
            sizeCode: enc.size.code,
            sizeLabel: enc.size.label,
            sizeDeltaPct: enc.size.deltaPct,
            sizeMult: enc.size.multiplier,
            baseHeightM: enc.size.baseHeightM,
            heightMeters: enc.size.actualHeightM,
            isUltraRareSize: enc.size.isUltraRare,
            nature: enc.nature.name,
            natureEffect: enc.nature.effectText,
            characteristic: enc.characteristic,
            caughtAt: new Date().toLocaleDateString(),
            caughtArea: (enc.routeEnv && enc.routeEnv.areaName) || envNow.areaName || 'Auto-Catch Route',
            caughtPlaceName: (enc.routeEnv && enc.routeEnv.areaName) || envNow.areaName || 'the wild',
            caughtSpecies:sp.name,caughtRegion:(enc.routeEnv||envNow).catchRegion||'',caughtCountry:(enc.routeEnv||envNow).catchCountry||'',
            caughtBehavior: 'caught via Auto-Catch',
            caughtBiome: (enc.routeEnv && enc.routeEnv.biome) || envNow.biome,
            caughtWeather: envNow.weatherLabel,
            caughtTempC: envNow.tempC,
            caughtMoon: envNow.moonName,
            fieldStamps: fieldStamps,
            heldItem: null,
            note: 'Caught hands-free in Auto-Catch Mode!'
          };
          const prior=state.party.map(m=>m.level);
          const earned=Ecology.awardSharedCatchXp(state.party,enc,null,{
            save:state,partnerUid:state.partnerUid,catchCombo:state.catchCombo,
            isNew:!state.pokedex?.[sp.id]?.caught
          });
          totalXp+=earned.awards.reduce((sum,a)=>sum+a.xp,0);
          state.party.forEach((m,i)=>{
            if(m.level>prior[i]){
              PokeEco.Combat.ensureCombatState(m);
              PokeEco.Progression.reportLevel(state,m,prior[i]);
            }
          });
          Storage.addCaughtPokemon(state, mon);
          global.PokeEco.Missions?.recordWildCatch(state, enc, sp, enc.routeEnv || envNow, mon.shiny);
          Storage.recordDex(state, sp.id, { caught: true, form:enc.form, wild:true, sizeCode:mon.sizeCode, gender:mon.gender, shiny: mon.shiny, heightMeters: mon.heightMeters, fieldStamps: fieldStamps });
          state.stats.totalCatches = (state.stats.totalCatches || 0) + 1;
          if (mon.shiny) state.stats.shinyCatches = (state.stats.shinyCatches || 0) + 1;
          result.caughtMons.push({ speciesId: sp.id, name: sp.name, level: mon.level, shiny: mon.shiny, ballId: bid });
        } else {
          result.escapedCount += 1;
        escaped.push(enc.species.name);
          if (!state.speciesPity) state.speciesPity = {};
          state.speciesPity[enc.speciesId] = Math.min(50, (state.speciesPity[enc.speciesId] || 0) + 1);
          state.stats.escapesTotal = (state.stats.escapesTotal || 0) + 1;
        }
      }
      result.ballsSpent = spent;
      if (totalXp > 0) result.xpSummary.push('Partner & Party gained +' + totalXp + ' XP across ' + result.caughtMons.length + ' catches.');
      result.highlights.push('Encountered '+(result.caughtMons.length+escaped.length)+' · Escaped '+(escaped.join(', ')||'none'));
      return result;
    }

    // 2. TRAIL & HIKE MODE
    if (modeId === 'trail_hike') {
      const sim = simulateOfflineWalkingRoute(session, endCoords, envNow, state);
      result.simulatedMeters = sim.simulatedMeters;
      result.eggMinutesReduced = sim.eggMinutesReduced;
      if(sim.tooFast){
        result.highlights.push('That trip was faster than walking pace. Vehicle travel does not count toward a hike.');
        return result;
      }
      result.highlights.push('Trail Distance: ' + (sim.simulatedMeters / 1000).toFixed(2) + ' km (' + sim.routeStyle + ')');
      if (sim.eggMinutesReduced > 0) {
        result.highlights.push('Mystery Eggs accelerated by -' + sim.eggMinutesReduced + ' min!');
      }

      result.highlights.push('Spotted '+sim.encounters.length+' Pokémon along the trail.');
      const limit=Math.min(12,Math.max(3,Math.floor(sim.simulatedMeters/1000)));
      const tierRank = { ultra_rare: 4, rare: 3, uncommon: 2, common: 1, abundant: 0 };
      const ranked = sim.encounters.slice().sort(function (a, b) {
        const sA = (a.shiny ? 100 : 0) + ((tierRank[a.species.rarityTier] || 0) * 10) + (a.species.stage * 3) - (a.spawnPercent || 10);
        const sB = (b.shiny ? 100 : 0) + ((tierRank[b.species.rarityTier] || 0) * 10) + (b.species.stage * 3) - (b.spawnPercent || 10);
        return Number(!!b.trailRare)-Number(!!a.trailRare)||sB-sA;
      });
      // A guaranteed encounter should never hide a shiny of the same species.
      const seenSp = {};
      for (let r = 0; r < ranked.length && result.manualEncounters.length < limit; r++) {
        const cand = ranked[r];
        if(seenSp[cand.speciesId]){
          if(cand.shiny&&!seenSp[cand.speciesId].shiny)Object.assign(seenSp[cand.speciesId],cand,{wildBehavior:seenSp[cand.speciesId].wildBehavior});
          continue;
        }
        seenSp[cand.speciesId] = cand;
        cand.wildBehavior = cand.trailRare?'Rare trail discovery':'Spotted along the trail';
        result.manualEncounters.push(cand);
      }

      // Trail pickups. Existing eggs still receive the distance bonus.
      const berryQty = 2 + Math.min(6,Math.floor(sim.simulatedMeters/1000));
      state.bag.razz_berry = (state.bag.razz_berry || 0) + berryQty;
      result.itemsEarned.push({ id: 'razz_berry', name: 'Razz Berry', qty: berryQty });
      const ballQty = 2 + Math.min(4,Math.floor(sim.simulatedMeters/1500));
      state.bag.poke_ball = (state.bag.poke_ball || 0) + ballQty;
      result.itemsEarned.push({ id: 'poke_ball', name: 'Poké Ball', qty: ballQty });
      return result;
    }

    // 3. GYM / WORKOUT MODE
    if (modeId === 'gym_workout') {
      const targetUid = session.config && session.config.trainUid;
      const trainee = (state.party || []).find(function (m) { return m.uid === targetUid; }) || partner;
      const minsCapped = Math.min(90, Math.max(15, elapsedMin));

      const xpGain = Math.round(minsCapped * 8);
      if (trainee) {
        trainee.workouts=(trainee.workouts||0)+1;
        const spT = Data.SPECIES_BY_ID[trainee.speciesId];
        const tName = trainee.nickname || (spT ? spT.name : 'Your Pokémon');
        const share=session.config?.shareXP??(state.battleExpShare!==false);
        const recipients=share?[...new Set([...team,trainee])].filter(m=>m.level<100&&m.hp!==0):[trainee];
        for(const m of recipients)grantXP(m,xpGain/Math.sqrt(recipients.length));
        // Partner-only Friendship rule (slow, meaningful multi-week bond)
        if (partner && trainee.uid === partner.uid) {
          const fMult = trainee.heldItem === 'soothe_bell' ? 1.3 : 1.0;
          const fGain = Math.round((2 + Math.floor(minsCapped / 30)) * fMult);
          if(Ecology.gainFriendship(state,trainee,fGain))
            result.friendshipNote = tName + ' grew closer to you during training!';
        }
      }
      const dropPool = minsCapped >= 45 ? ['great_ball', 'focus_band', 'poke_ball'] : ['poke_ball', 'razz_berry'];
      const dropId = PokeEco.Ecology.foundItemId(dropPool[Math.floor(Math.random() * dropPool.length)]);
      const dropQty = dropId === 'focus_band' ? 1 : 2;
      state.bag[dropId] = (state.bag[dropId] || 0) + dropQty;
      result.itemsEarned.push({ id: dropId, name: (Data.ITEMS[dropId] && Data.ITEMS[dropId].name) || dropId, qty: dropQty });
      if (Math.random()<.25) {
        const team = [288,296,307];
        const visitor = Ecology.createSpecialEncounter(team[Math.floor(Math.random()*team.length)],envNow,'Training partner');
        if (visitor) result.manualEncounters.push(visitor);
      }
      return result;
    }

    // 4. STUDY & FOCUS MODE
    if (modeId === 'study_focus') {
      const minsCapped = Math.min(90, Math.max(25, elapsedMin));
      if (partner) {
        const spP = Data.SPECIES_BY_ID[partner.speciesId];
        const pName = partner.nickname || (spP ? spP.name : 'Your Partner');
        const fMult = partner.heldItem === 'soothe_bell' ? 1.3 : 1.0;
        const fGain = Math.round((1 + Math.floor(minsCapped / 35)) * fMult);
        if(Ecology.gainFriendship(state,partner,fGain))
          result.friendshipNote = pName + ' enjoyed sitting quietly by your side.';
      }
      const researchBalls = minsCapped >= 50 ? 3 : 2;
      state.bag.poke_ball = (state.bag.poke_ball || 0) + researchBalls;
      result.itemsEarned.push({ id: 'poke_ball', name: 'Poké Ball', qty: researchBalls });
      state.studyNotes=(state.studyNotes||0)+(minsCapped>=50?2:1);
      result.highlights.push('Field notes · '+state.studyNotes+' toward your Pokédex research.');
      // Quiet Visitor (Abra, Drowzee, Porygon, Mr. Mime)!
      const visId = STUDY_VISITORS[Math.floor(Math.random() * STUDY_VISITORS.length)];
      const visEnc = Ecology.createSpecialEncounter(visId, envNow, 'Attracted by your calm Study & Focus session');
      if (visEnc) {
        visEnc.wildBehavior = 'watching quietly while you studied';
        result.manualEncounters.push(visEnc);
      }
      return result;
    }

    // 5. CAFÉ & MEAL MODE (SOLE mode granting Friendship to ALL 6 Party Pokémon + Traveling Chef + Food Visitor! No XP/cash!)
    if (modeId === 'cafe_meal') {
      const usedBerry = !!(session.config && session.config.usedBerryId);
      const baseFriend = usedBerry ? 5 : 3;
      const party = state.party || [];
      party.forEach(function (mon) {
        const before=mon.level;
        mon.xp=(mon.xp||0)+elapsedMin;
        while(mon.level<100&&mon.xp>=Ecology.xpForNextLevel(mon.level)){
          mon.xp-=Ecology.xpForNextLevel(mon.level++);
        }
        if(before!==mon.level){PokeEco.Combat.ensureCombatState(mon);PokeEco.Progression.reportLevel(state,mon,before);}
        const fMult = mon.heldItem === 'soothe_bell' ? 1.3 : 1.0;
          Ecology.gainFriendship(state,mon,Math.round(baseFriend*fMult));
      });
      result.xpSummary.push('Your party shared the meal! +'+elapsedMin+' XP each.');
        if(state.friendshipIntroduced!==false) result.friendshipNote = 'Your team grew closer over a warm meal.';
      if(!state.opening||state.contacts?.chef){
        result.spawnChefNpc = true;
        result.highlights.push('A Traveling Chef noticed your meal and set up nearby on the map!');
      }
      const visitors=state.opening&&state.journey?.count<3?CAFE_VISITORS.filter(id=>id!==143):CAFE_VISITORS;
      const foodVisId = visitors[Math.floor(Math.random() * visitors.length)];
      const foodEnc = Ecology.createSpecialEncounter(foodVisId, envNow, 'Lured by the aroma of your Café & Meal session');
      if (foodEnc) {
        foodEnc.wildBehavior = 'drawn in by the smell of food';
        result.manualEncounters.push(foodEnc);
      }
      return result;
    }

    return result;
  }

  PokeEco.IdleModes = {
    AUTO_CATCH_ALLOWED_BALLS: AUTO_CATCH_ALLOWED_BALLS,
    MODE_META: MODE_META,
    braceletRemaining, braceletElapsed, braceletAttempts, settleBracelet,
    nextLesson, unlocked, frequency, learn,
    getModeList: getModeList,
    SUGGESTION_PAUSE, detectSuggestedMode: detectSuggestedMode,
    simulateOfflineWalkingRoute: simulateOfflineWalkingRoute,
    resolveSession: resolveSession
  };
})(window);
