/* ==========================================================================
 * Pokémon Eco — Phase 5: Unified Idle Modes & Shared Offline Route Simulator
 * Zero background GPS polling, zero server required, zero OS push alerts!
 *
 * Modes (only 1 active at a time with strict active-session locking):
 *  1. auto_catch  — Field Bracelet (1×/day, custom ball caps, Safari Ball 1.9× buff, escapes add Pity)
 *  2. trail_hike  — Trail & Hike Mode (Free, min 15m, Top 3 Rarest manual "Trail Discoveries" + pickups)
 *  3. gym_workout — Gym / Workout Mode (Free, 15–90m, 1-Pokémon concentrated XP + physical item)
 *  4. study_focus — Study & Focus Mode (Free, 25/50/90m, Field Research + Partner Friendship + quiet visitor)
 *  5. cafe_meal   — Café & Meal Mode (2×/day, optional 1 Berry, SOLE 6-Party Friendship mode + Chef + food visitor)
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  // Allowed general Poké Balls inside Auto-Catch Field Bracelet (NO conditional/type balls & NO Master Ball!)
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
      name: 'Auto-Catch (Field Bracelet)',
      icon: '⌚',
      kind: 'walking',
      minDurationMinutes: 5,
      defaultTargetMinutes: 30,
      maxDurationMinutes: 120,
      dailyLimit: 1,
      costNote: '1×/day · Uses chosen general Poké Balls (Safari Ball gets 1.9× exclusive buff!)',
      desc: 'Pocket your phone while walking. Simulates your route when you return, auto-catches Pokémon with your selected Balls (Safari Ball boosted 1.9×!), builds Pity on escapes, and accelerates Mystery Eggs!'
    },
    trail_hike: {
      id: 'trail_hike',
      name: 'Trail & Hike Mode',
      icon: '🥾',
      kind: 'walking',
      minDurationMinutes: 15,
      defaultTargetMinutes: 45,
      maxDurationMinutes: 120,
      dailyLimit: 0,
      costNote: 'Free · Min 15 min',
      desc: 'Explore parks, trails, beaches, or hills hands-free. Tracks simulated route distance for Mystery Eggs, gathers trail pickups, and saves the Top 3 Rarest Pokémon along your route as manual catch encounters!'
    },
    gym_workout: {
      id: 'gym_workout',
      name: 'Gym / Workout Mode',
      icon: '🏋️',
      kind: 'stationary',
      minDurationMinutes: 15,
      defaultTargetMinutes: 45,
      maxDurationMinutes: 90,
      dailyLimit: 0,
      costNote: 'Free · 15–90 min',
      desc: 'Train 1 chosen Party Pokémon while you work out. Grants concentrated XP to that Pokémon, Partner Friendship (only if training your Partner), and a physical training reward.'
    },
    study_focus: {
      id: 'study_focus',
      name: 'Study & Focus Mode',
      icon: '📚',
      kind: 'stationary',
      minDurationMinutes: 25,
      defaultTargetMinutes: 25,
      maxDurationMinutes: 90,
      dailyLimit: 0,
      costNote: 'Free · 25 / 50 / 90 min',
      desc: 'Put your phone away for deep focus. Earns Field Research progress, Partner-only Friendship, and attracts a quiet visitor (Abra, Drowzee, Porygon, or Mr. Mime) waiting to meet you!'
    },
    cafe_meal: {
      id: 'cafe_meal',
      name: 'Café & Meal Mode',
      icon: '☕',
      kind: 'stationary',
      minDurationMinutes: 15,
      defaultTargetMinutes: 30,
      maxDurationMinutes: 60,
      dailyLimit: 2,
      costNote: '2×/day · Optional 1× Berry',
      desc: 'Relax over a meal! The ONLY mode that grants Friendship to ALL 6 Party Pokémon, plus Shared XP, an automatic Traveling Chef visit nearby, and a food-loving visitor (Meowth, Snorlax, Jigglypuff, or Eevee)!'
    }
  };

  const STUDY_VISITORS = [63, 96, 137, 122]; // Abra, Drowzee, Porygon, Mr. Mime
  const CAFE_VISITORS = [52, 143, 39, 133];  // Meowth, Snorlax, Jigglypuff, Eevee

  function getModeList() {
    return [
      MODE_META.auto_catch,
      MODE_META.trail_hike,
      MODE_META.gym_workout,
      MODE_META.study_focus,
      MODE_META.cafe_meal
    ];
  }

  // Smart In-App Context Suggestion (Zero OS push alerts — checks current OSM biome & tags when standing still!)
  function detectSuggestedMode(env, state) {
    if (!env || !state || !state.started || state.activeIdleSession) return null;
    const tags = Array.isArray(env.osmTags) ? env.osmTags : [];
    const has = function (k) { return tags.indexOf(k) !== -1; };
    const b = env.biome || '';
    const daily = state.daily || {};

    if ((has('cafe') || has('restaurant') || has('bakery')) && (daily.cafeModesUsed || 0) < 2) {
      return {
        modeId: 'cafe_meal',
        title: 'Near a Café or Eatery — Try Café & Meal Mode!',
        body: 'Share a meal to boost Friendship for all 6 Party Pokémon and summon the Traveling Chef.'
      };
    }
    if (has('gym') || has('sports_centre') || has('pitch') || has('stadium')) {
      return {
        modeId: 'gym_workout',
        title: 'Near a Gym or Sports Area — Try Workout Mode!',
        body: 'Lock in a 15–90m session for concentrated 1-Pokémon XP and physical training drops.'
      };
    }
    if (has('library') || has('university') || has('school') || has('bookshop')) {
      return {
        modeId: 'study_focus',
        title: 'Quiet Study Spot — Try Study & Focus Mode!',
        body: 'Set a 25/50/90m focus block to attract quiet Pokémon like Abra, Drowzee, or Porygon.'
      };
    }
    if (b === 'park' || b === 'forest' || b === 'mountain' || b === 'beach' || b === 'grassland' || has('trail') || has('nature_reserve')) {
      return {
        modeId: 'trail_hike',
        title: 'Great Trail Spot — Try Trail & Hike Mode!',
        body: 'Pocket your phone and explore hands-free to uncover Top 3 Rarest Trail Discoveries & hatch Eggs faster.'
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
    const elapsedMin = Math.min(120, Math.max(session.simulatedMinOverride || 0, rawElapsedMin));

    let straightM = 0;
    if (WorldApi && typeof WorldApi.haversineMeters === 'function') {
      straightM = WorldApi.haversineMeters(startLat, startLon, endLat, endLon);
    }

    // Apply +25% winding factor for point-to-point walks; if loop walk (<120m net displacement), estimate via elapsed time!
    let simulatedMeters = 0;
    let routeStyle = 'Point-to-Point (+25% winding)';
    if (straightM >= 120) {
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
      const sLat = startLat + (endLat - startLat) * frac;
      const sLon = startLon + (endLon - startLon) * frac;
      const sampleEnv = Object.assign({}, envNow, { lat: sLat, lon: sLon });
      // Reuse cached OSM biome/tags from session start or current env cleanly (zero extra Overpass hammering!)
      if (i === 0 && session.startEnvSnapshot) {
        sampleEnv.biome = session.startEnvSnapshot.biome || envNow.biome;
        sampleEnv.osmTags = Array.isArray(session.startEnvSnapshot.osmTags) ? session.startEnvSnapshot.osmTags.slice() : (envNow.osmTags || []);
        sampleEnv.nearWater = !!session.startEnvSnapshot.nearWater;
        sampleEnv.areaName = session.startEnvSnapshot.areaName || envNow.areaName;
      }
      sampleEnvs.push(sampleEnv);
    }

    // Generate plausible encounter pool (~1 encounter per ~4 min or ~150m, capped at 18)
    const countByTime = Math.floor(elapsedMin / 4);
    const countByDist = Math.floor(simulatedMeters / 150);
    const encCount = Math.max(3, Math.min(18, Math.max(countByTime, countByDist)));

    const generated = [];
    for (let k = 0; k < encCount; k++) {
      const sEnv = sampleEnvs[k % sampleEnvs.length];
      const table = Ecology.computeSpawnTable(sEnv);
      if (!table || !table.rows || !table.rows.length) continue;
      const enc = Ecology.createEncounterFromTable(table, sEnv, state.catchCombo);
      if (enc) {
        enc.wildBehavior = Ecology.rollWildBehavior(sEnv, 'idle');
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
    const elapsedMin = Math.round(Math.min(meta.maxDurationMinutes || 120, Math.max(session.simulatedMinOverride || 0, rawElapsedMin)));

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

    const partner = (state.party || []).find(function (m) { return m.uid === state.partnerUid; }) || (state.party && state.party[0]) || null;

    // 1. AUTO-CATCH (FIELD BRACELET)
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
      for (let i = 0; i < sim.encounters.length; i++) {
        const enc = sim.encounters[i];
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
        // Exclusive Field Bracelet Safari Ball 1.9× Catch Buff!
        let chance = info.chance;
        if (bid === 'safari_ball') {
          chance = Math.min(0.95, chance * 1.9);
        }
        if (Math.random() < chance) {
          if (!state.speciesPity) state.speciesPity = {};
          state.speciesPity[enc.speciesId] = 0;
          const sp = enc.species;
          const fieldStamps = Ecology.computeEcologicalFieldStamps(enc, enc.routeEnv || envNow);
          const mon = {
            uid: Storage.makeUid(),
            speciesId: sp.id,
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
            caughtBehavior: 'caught via Field Bracelet',
            caughtBiome: (enc.routeEnv && enc.routeEnv.biome) || envNow.biome,
            caughtWeather: envNow.weatherLabel,
            caughtTempC: envNow.tempC,
            caughtMoon: envNow.moonName,
            fieldStamps: fieldStamps,
            ivs: enc.ivs || null,
            heldItem: null,
            note: 'Caught hands-free in Auto-Catch Mode!'
          };
          Storage.addCaughtPokemon(state, mon);
          Storage.recordDex(state, sp.id, { caught: true, shiny: mon.shiny, heightMeters: mon.heightMeters, fieldStamps: fieldStamps });
          state.stats.totalCatches = (state.stats.totalCatches || 0) + 1;
          if (mon.shiny) state.stats.shinyCatches = (state.stats.shinyCatches || 0) + 1;
          const coins = 50 + enc.level * 4;
          state.pokedollars = (state.pokedollars || 0) + coins;
          result.coinsEarned += coins;
          const xpRes = Ecology.awardSharedCatchXp(state.party, enc, null, { partnerUid: state.partnerUid, catchCombo: state.catchCombo });
          totalXp += (xpRes.gained || 0);
          result.caughtMons.push({ speciesId: sp.id, name: sp.name, level: mon.level, shiny: mon.shiny, ballId: bid });
        } else {
          result.escapedCount += 1;
          if (!state.speciesPity) state.speciesPity = {};
          state.speciesPity[enc.speciesId] = Math.min(50, (state.speciesPity[enc.speciesId] || 0) + 1);
          state.stats.escapesTotal = (state.stats.escapesTotal || 0) + 1;
        }
      }
      result.ballsSpent = spent;
      if (totalXp > 0) result.xpSummary.push('Partner & Party gained +' + totalXp + ' XP across ' + result.caughtMons.length + ' catches.');
      if (result.escapedCount > 0) result.highlights.push(result.escapedCount + ' Pokémon escaped — each added +1% persistent Species Familiarity!');
      return result;
    }

    // 2. TRAIL & HIKE MODE
    if (modeId === 'trail_hike') {
      const sim = simulateOfflineWalkingRoute(session, endCoords, envNow, state);
      result.simulatedMeters = sim.simulatedMeters;
      result.eggMinutesReduced = sim.eggMinutesReduced;
      result.highlights.push('Trail Distance: ' + (sim.simulatedMeters / 1000).toFixed(2) + ' km (' + sim.routeStyle + ')');
      if (sim.eggMinutesReduced > 0) {
        result.highlights.push('Mystery Eggs accelerated by -' + sim.eggMinutesReduced + ' min!');
      }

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

      // Trail Pickups (Berries, Poké Balls, Lures + small chance of Mystery Egg!)
      const berryQty = 2 + Math.floor(elapsedMin / 20);
      state.bag.razz_berry = (state.bag.razz_berry || 0) + berryQty;
      result.itemsEarned.push({ id: 'razz_berry', name: 'Razz Berry', qty: berryQty });
      const ballQty = 2 + Math.floor(elapsedMin / 25);
      state.bag.poke_ball = (state.bag.poke_ball || 0) + ballQty;
      result.itemsEarned.push({ id: 'poke_ball', name: 'Poké Ball', qty: ballQty });
      if (elapsedMin >= 25 && Math.random() < 0.30 && (!Array.isArray(state.eggs) || state.eggs.length < 6)) {
        const egg = Ecology.createRandomEgg(envNow);
        if (!Array.isArray(state.eggs)) state.eggs = [];
        state.eggs.push(egg);
        result.highlights.push('Trail Discovery: Found a ' + egg.rarityTier.toUpperCase() + ' Mystery Egg (' + egg.totalHours + 'h)!');
      }
      return result;
    }

    // 3. GYM / WORKOUT MODE
    if (modeId === 'gym_workout') {
      const targetUid = session.config && session.config.trainUid;
      const trainee = (state.party || []).find(function (m) { return m.uid === targetUid; }) || partner;
      const minsCapped = Math.min(90, Math.max(15, elapsedMin));
      const xpGain = Math.round(minsCapped * 14);
      if (trainee) {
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
        result.xpSummary.push(tName + ' completed a ' + minsCapped + 'm workout: +' + finalXp + ' XP' + (lvUps > 0 ? (' (Leveled up to Lv.' + trainee.level + '!)') : '') + '.');
        // Partner-only Friendship rule (paced so 255 ♥ takes ~1 week+ of active play)
        if (partner && trainee.uid === partner.uid) {
          const fMult = trainee.heldItem === 'soothe_bell' ? 1.5 : 1.0;
          const fGain = Math.round((4 + Math.floor(minsCapped / 20)) * fMult);
          trainee.friendship = Math.min(255, (trainee.friendship || 70) + fGain);
          result.friendshipNote = tName + ' gained +' + fGain + ' ♥ Partner Friendship from training together!';
        }
      }
      const coinBonus = 150 + minsCapped * 4;
      state.pokedollars = (state.pokedollars || 0) + coinBonus;
      result.coinsEarned = coinBonus;
      const dropPool = minsCapped >= 45 ? ['great_ball', 'focus_band', 'poke_ball'] : ['poke_ball', 'razz_berry'];
      const dropId = dropPool[Math.floor(Math.random() * dropPool.length)];
      const dropQty = dropId === 'focus_band' ? 1 : 2;
      state.bag[dropId] = (state.bag[dropId] || 0) + dropQty;
      result.itemsEarned.push({ id: dropId, name: (Data.ITEMS[dropId] && Data.ITEMS[dropId].name) || dropId, qty: dropQty });
      return result;
    }

    // 4. STUDY & FOCUS MODE
    if (modeId === 'study_focus') {
      const minsCapped = Math.min(90, Math.max(25, elapsedMin));
      if (partner) {
        const spP = Data.SPECIES_BY_ID[partner.speciesId];
        const pName = partner.nickname || (spP ? spP.name : 'Your Partner');
        const fMult = partner.heldItem === 'soothe_bell' ? 1.5 : 1.0;
        const fGain = Math.round((3 + Math.floor(minsCapped / 25)) * fMult);
        partner.friendship = Math.min(255, (partner.friendship || 70) + fGain);
        result.friendshipNote = pName + ' sat quietly by your side (+' + fGain + ' ♥ Partner Friendship).';
      }
      const coinBonus = 120 + minsCapped * 3;
      state.pokedollars = (state.pokedollars || 0) + coinBonus;
      result.coinsEarned = coinBonus;
      const researchBalls = minsCapped >= 50 ? 3 : 2;
      state.bag.poke_ball = (state.bag.poke_ball || 0) + researchBalls;
      result.itemsEarned.push({ id: 'poke_ball', name: 'Poké Ball', qty: researchBalls });
      result.highlights.push('Field Research focus block complete (' + minsCapped + ' min)!');
      // Quiet Visitor (Abra, Drowzee, Porygon, Mr. Mime)!
      const visId = STUDY_VISITORS[Math.floor(Math.random() * STUDY_VISITORS.length)];
      const visEnc = Ecology.createSpecialEncounter(visId, envNow, 'Attracted by your calm Study & Focus session');
      if (visEnc) {
        visEnc.wildBehavior = 'watching quietly while you studied';
        result.manualEncounters.push(visEnc);
      }
      return result;
    }

    // 5. CAFÉ & MEAL MODE (SOLE mode granting Friendship to ALL 6 Party Pokémon + Traveling Chef + Food Visitor!)
    if (modeId === 'cafe_meal') {
      const usedBerry = !!(session.config && session.config.usedBerryId);
      const baseFriend = usedBerry ? 10 : 6;
      const party = state.party || [];
      let leveled = [];
      const sharedXp = usedBerry ? 160 : 110;
      party.forEach(function (mon) {
        const fMult = mon.heldItem === 'soothe_bell' ? 1.5 : 1.0;
        mon.friendship = Math.min(255, (mon.friendship || 70) + Math.round(baseFriend * fMult));
        const xMult = mon.heldItem === 'lucky_egg' ? 1.5 : 1.0;
        mon.xp = (mon.xp || 0) + Math.round(sharedXp * xMult);
        while (mon.level < 100 && mon.xp >= Ecology.xpForNextLevel(mon.level)) {
          mon.xp -= Ecology.xpForNextLevel(mon.level);
          mon.level += 1;
          const spM = Data.SPECIES_BY_ID[mon.speciesId];
          leveled.push((mon.nickname || (spM ? spM.name : 'Pokémon')) + ' → Lv.' + mon.level);
        }
      });
      result.friendshipNote = 'All ' + party.length + ' Party Pokémon shared a warm meal (+' + baseFriend + ' ♥ Friendship to EVERY Party member!)';
      result.xpSummary.push('Shared Meal XP: +' + sharedXp + ' XP to all ' + party.length + ' Party Pokémon' + (leveled.length ? (' (' + leveled.join(', ') + ')') : '') + '.');
      result.spawnChefNpc = true;
      result.highlights.push('A Traveling Chef noticed your meal and set up nearby on the map!');
      const foodVisId = CAFE_VISITORS[Math.floor(Math.random() * CAFE_VISITORS.length)];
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
    getModeList: getModeList,
    detectSuggestedMode: detectSuggestedMode,
    simulateOfflineWalkingRoute: simulateOfflineWalkingRoute,
    resolveSession: resolveSession
  };
})(window);
