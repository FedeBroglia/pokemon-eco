/* ==========================================================================
 * Pokémon Eco — Phase 5: Unified Idle Modes & Shared Offline Route Simulator
 * Zero background GPS polling, zero server required, zero OS push alerts!
 *
 * Modes (only 1 active at a time with strict active-session locking):
 *  1. auto_catch  — Auto-Catch (shared daily timer, custom ball caps, Safari Ball 1.9× buff, escapes add Pity)
 *  2. trail_hike  — Trail & Hike Mode (Free, min 15m, Top 3 Rarest manual "Trail Discoveries" + pickups)
 *  3. gym_workout — Gym / Workout Mode (Free, 15–90m, 1-Pokémon concentrated XP + physical item)
 *  4. study_focus — Study & Focus Mode (Free, 25/50/90m, Field Research + Partner Friendship + quiet visitor)
 *  5. cafe_meal   — Café & Meal Mode (2×/day, optional 1 Berry, SOLE 6-Party Friendship mode + Chef + food visitor)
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
      desc: 'For walks and hikes only. Vehicle travel won’t count. Save a checkpoint before turning back or halfway around a loop. Keep up to three encounters.'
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
      desc: 'Train one Pokémon to earn XP. Partners also gain friendship.'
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
    garden:{id:'garden',name:'Secret Base',kind:'stationary',icon:'razz_berry',minDurationMinutes:120,defaultTargetMinutes:120,maxDurationMinutes:1440,dailyLimit:1,
      costNote:'Once daily · 2 hours or more',desc:'Leave the game to furnish your tree hideout. Your team will move in over time. After 8 hours away in one visit, a rare guest may be waiting for you!'}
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
  const lessons=[
    ['trail_hike',3,'As often as you like'],['cafe_meal',5,'Twice a day'],
    ['study_focus',8,'As often as you like'],['gym_workout',12,'Once a day'],
    ['social',16,'Once a day'],['garden',20,'Once a day'],['auto_catch',25,'120 minutes a day']
  ];
  const unlocked=(s,id)=>!!s.idleUnlocks?.includes(id);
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
    return [
      MODE_META.auto_catch,
      MODE_META.trail_hike,
      MODE_META.gym_workout,
      MODE_META.study_focus,
      MODE_META.cafe_meal,MODE_META.social,MODE_META.garden
    ];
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
        modeId: 'cafe_meal',
        title: 'Prof. Oak',
        body: '"Hey! It seems like you\'re near a café — do you want to start Café & Meal Mode?"'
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
        modeId: 'study_focus',
        title: 'Prof. Oak',
        body: '"Hey! Seems like a quiet study spot — do you want to start Study & Focus Mode?"'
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
    const encCount = Math.min(count, session.attemptLimit ?? 18);

    const generated = [];
    for (let k = 0; k < encCount; k++) {
      const sEnv = sampleEnvs[k % sampleEnvs.length];
      if(PokeEco.Journey)sEnv.badges=state.journey?.count||0;
      const table = Ecology.computeSpawnTable(sEnv,session.walk?new Date(session.walk.finished):new Date());
      if (!table || !table.rows || !table.rows.length) continue;
      sEnv.partyLevel = Ecology.partyLevel(state.party);
      const enc = Ecology.createEncounterFromTable(table, sEnv, state.catchCombo,false,session.walk?.finished);
      if (enc) {
        enc.wildBehavior = Ecology.rollWildBehavior(sEnv, 'idle');
        if(enc.speciesId===369&&!PokeEco.Missions?.canMeetRelicanth?.(state))continue;
        if(session.walk?.points)enc.routeIndex=Math.round((k%sampleEnvs.length)*(session.walk.points.length-1)/Math.max(1,sampleEnvs.length-1));
        enc.routeEnv = sEnv;
        generated.push(enc);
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
    const elapsedMin = session.claimedMs != null ? Math.round(session.claimedMs / 60000)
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
      manualEncounters: [], // Top 3 Trail Discoveries or Study/Café Visitor ready for 1-tap manual catch!
      spawnChefNpc: false,
      highlights: []
    };

    const partner = PokeEco.Storage.partner(state) || (state.party && state.party[0]) || null;

    // 1. AUTO-CATCH (FIELD BRACELET)
    if(modeId==='garden'||modeId==='social'){
      const garden=modeId==='garden';
      const id=garden?'pinap_berry':'poffin', qty=garden?5:1;
      state.bag[id]=(state.bag[id]||0)+qty;
      result.itemsEarned.push({id,qty,name:Data.ITEMS[id].name});
      if(garden)state.gardenBlooms=(state.gardenBlooms||0)+1;
      else result.highlights.push('Your partner saved you a treat from the picnic!');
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
      // Rank route spawns by rarity (Shiny / Ultra-Rare / lowest spawnPercent) -> pick Top 3 Rarest as manual "Trail Discoveries"!
      const tierRank = { ultra_rare: 4, rare: 3, uncommon: 2, common: 1, abundant: 0 };
      const ranked = sim.encounters.slice().sort(function (a, b) {
        const sA = (a.shiny ? 100 : 0) + ((tierRank[a.species.rarityTier] || 0) * 10) + (a.species.stage * 3) - (a.spawnPercent || 10);
        const sB = (b.shiny ? 100 : 0) + ((tierRank[b.species.rarityTier] || 0) * 10) + (b.species.stage * 3) - (b.spawnPercent || 10);
        return sB - sA;
      });
      const seenSp = {};
      for (let r = 0; r < ranked.length && result.manualEncounters.length < 3; r++) {
        const cand = ranked[r];
        if (seenSp[cand.speciesId] && ranked.length > 3) continue;
        seenSp[cand.speciesId] = true;
        cand.wildBehavior = 'spotted along the trail';
        result.manualEncounters.push(cand);
      }

      // Trail pickups. Existing eggs still receive the distance bonus.
      const berryQty = 2 + Math.floor(elapsedMin / 20);
      state.bag.razz_berry = (state.bag.razz_berry || 0) + berryQty;
      result.itemsEarned.push({ id: 'razz_berry', name: 'Razz Berry', qty: berryQty });
      const ballQty = 2 + Math.floor(elapsedMin / 25);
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
        const mult = trainee.heldItem === 'lucky_egg' ? 1.5 : 1.0;
        const finalXp = Math.round(xpGain * mult);
        trainee.xp = (trainee.xp || 0) + finalXp;
        let lvUps = 0;
        while (trainee.level < 100 && trainee.xp >= Ecology.xpForNextLevel(trainee.level)) {
          trainee.xp -= Ecology.xpForNextLevel(trainee.level);
          trainee.level += 1;
          lvUps++;
        }
        if (lvUps) PokeEco.Progression.reportLevel(state, trainee, trainee.level - lvUps);
        result.xpSummary.push(tName + ' completed a ' + minsCapped + 'm workout: +' + finalXp + ' XP' + (lvUps > 0 ? (' (Leveled up to Lv.' + trainee.level + '!)') : '') + '.');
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
