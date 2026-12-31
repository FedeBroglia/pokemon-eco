/* ==========================================================================
 * Pokémon Eco — Local Save System, Trainer Profile & Pokémon Storage
 * Persists Trainer Username, Party (up to 6), PC Box (unlimited), Bag,
 * Pokédex Seen/Caught/Size records, and supports 1-click JSON Backup.
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});
  const SAVE_KEY = 'pokemon_eco_save_v1';
  const OVERRIDES_KEY = 'pokemon_eco_species_overrides_v1';

  function loadSpeciesOverrides() {
    try {
      const raw = global.localStorage.getItem(OVERRIDES_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveSpeciesOverrides(map) {
    try {
      global.localStorage.setItem(OVERRIDES_KEY, JSON.stringify(map || {}));
      return true;
    } catch (e) {
      return false;
    }
  }

  function applySpeciesOverrides(overrides) {
    const map = overrides || loadSpeciesOverrides();
    PokeEco.Data.SPECIES_LIST.forEach(function (sp) {
      const def = PokeEco.Data.SPECIES_DEFAULTS_BY_ID[sp.id];
      const ov = map[String(sp.id)] || null;
      sp.stage = ov && typeof ov.stage === 'number' ? ov.stage : def.stage;
      sp.rarityTier = ov && ov.rarityTier ? ov.rarityTier : def.rarityTier;
      sp.catchRate = ov && typeof ov.catchRate === 'number' ? ov.catchRate : def.catchRate;
      sp.biomes = ov && Array.isArray(ov.biomes) ? ov.biomes.slice() : def.biomes.slice();
      sp.osm = ov && Array.isArray(ov.osm) ? ov.osm.slice() : def.osm.slice();
      sp.time = ov && 'time' in ov ? ov.time : def.time;
      sp.moon = ov && 'moon' in ov ? ov.moon : def.moon;
      sp.temp = ov && 'temp' in ov ? ov.temp : def.temp;
      sp.behavior = ov && 'behavior' in ov ? ov.behavior : def.behavior;
      sp.escapeBehavior = ov && ov.escapeBehavior ? ov.escapeBehavior : def.escapeBehavior;
      sp.traits = ov && Array.isArray(ov.traits) ? ov.traits.slice() : def.traits.slice();
      sp.dig = sp.traits.indexOf('dig_capable') !== -1;
      sp.canBeDitto = ov && typeof ov.canBeDitto === 'boolean' ? ov.canBeDitto : def.canBeDitto;
      sp.weightMult = ov && typeof ov.weightMult === 'number' ? ov.weightMult : def.weightMult;
    });
    return map;
  }

  function exportSpeciesOverridesJson() {
    const map = loadSpeciesOverrides();
    const blob = new Blob([JSON.stringify(map, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pokemon-eco-species-config-' + getTodayKey() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function makeUid() {
    return 'pk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function getTodayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  const DEFAULT_LOCATION_SIGN_PREFS = {
    enabled: true,
    water: true,
    city: true,
    neighborhood: true,
    parks: true,
    mountains: true,
    landmarks: false,
    regions: true
  };

  function createDefaultSave() {
    const today = getTodayKey();
    return {
      version: 1,
      xpCurve: 2,
      started: false,
      friendshipIntroduced: false,
      idleUnlocks: [],
      trainerName: '',
      gender: 'boy',
      birthday: '',
      startedDate: today,
      startedAtIso: new Date().toISOString(),
      createdAt: today,
      pokedollars: 0,
      autoBattleAllowHealing: null,
      battleExpShare: true,
      idleSuggestionAfter: 0,
      party: [],
      box: [],
      partnerUid: null,
      fieldBattles: true, // Legacy permission only. The active switch belongs to one partner.
      fieldBattlePartner: null,
      pokedex: {},
      bag: {
        poke_ball: 15,
        great_ball: 0,
        ultra_ball: 0,
        premier_ball: 0,
        quick_ball: 0,
        timer_ball: 0,
        repeat_ball: 0,
        nest_ball: 0,
        net_ball: 0,
        dusk_ball: 0,
        dive_ball: 0,
        fast_ball: 0,
        heavy_ball: 0,
        moon_ball: 0,
        lure_ball: 0,
        love_ball: 0,
        level_ball: 0,
        nanab_berry: 0,
        luxury_ball: 0,
        heal_ball: 0,
        safari_ball: 0,
        master_ball: 0,
        razz_berry: 0,
        pinap_berry: 0,
        fire_stone: 0,
        water_stone: 0,
        thunder_stone: 0,
        leaf_stone: 0,
        moon_stone: 0,
        linking_cord: 0,
        honey_lure: 0,
        fishing_lure: 0,
        repel: 0,
        potion: 0,
        elixir: 0, rare_candy: 0,
        super_potion: 0,
        antidote: 0,
        awakening: 0,
        paralyze_heal: 0, burn_heal: 0, ice_heal: 0,
        super_repel: 0,
        max_potion: 0,
        hyper_potion: 0,
        full_heal: 0,
        revive: 0,
        old_rod: 0,
        good_rod: 0,
        super_rod: 0,
        helix_fossil: 0,
        dome_fossil: 0,
        old_amber: 0
      },
      battleKit: false,
      treasures: {},
      souvenirs: [],
      plantedBerries: [],
      foundHiddenCells: [],
      clearedTileAssets: [],
      lastPokeCenterHealAt: 0,
      lastPokeCenterGiftDate: '',
      flashCooldownUntil: 0,
      lastNurseSpawnAt: 0,
      nurseVisitDate: today,
      nurseVisitsToday: 0,
      lastFossilManiacSpawnAt: 0,
      fossilManiacDate: today,
      fossilManiacVisitsToday: 0,
      walkFriendMeters: 0,
      partnerPickupDate: today,
      partnerPickupsToday: 0,
      daily: {
        date: today,
        digsUsed: 0,
        cutsUsed: 0,
        rockSmashesUsed: 0,
        headbuttsUsed: 0,
        sweetScentsUsed: 0,
        flashesUsed: 0,
        braceletUsedMs: 0,
        cafeModesUsed: 0,
        partnerTreatsUsed: 0,
        dismissedIdleSuggests: []
      },
      lureUntil: 0,
      repelUntil: 0,
      devMode: false,
      allowMapTeleport: false,
      locationSignPrefs: Object.assign({}, DEFAULT_LOCATION_SIGN_PREFS),
      distance: {
        totalDistanceMeters: 0,
        dailyDistanceMeters: 0,
        dailyDate: today,
        eggDistanceRemainderMeters: 0
      },
      eggs: [],
      pokenavInbox: [],
      contacts: {},
      dexGifts: {},
      bugSurveyComplete: false,
      notificationHistory: [],
      pendingEvents: [],
      persistedSpawns: [],
      postEncounterCooldownUntil: 0,
      lastBirthdayGiftYear: 0,
      lastLat: null,
      lastLon: null,
      speciesPity: {},
      catchCombo: { activeSpeciesId: null, count: 0 },
      activeAttraction: null,
      foragingPackages: [],
      lastActiveAppTs: Date.now(),
      caretakerStay: null,
      careStays: [],
      activeIdleSession: null,
      idleCompletedCount: 0,
      missions: {
        active: [],
        completed: [],
        available: []
      },
      stats: {
        encountersTotal: 0,
        totalCatches: 0,
        shinyCatches: 0,
        dittoCatches: 0,
        ultraRareSizeCatches: 0,
        escapesTotal: 0,
        digsTotal: 0,
        distanceMeters: 0,
        steps: 0,
        unchartedFinds: 0,
        speedProfile: {
          peakSpeedKmh: 0,
          distanceByBandM: { walking: 0, running: 0, cycling: 0, transit: 0 },
          timeByBandSec: { still: 0, walking: 0, running: 0, cycling: 0, transit: 0 },
          recentSamples: []
        }
      },
      exploredTiles: []
    };
  }

  function getJourneyStats(state, nowDate) {
    const now = nowDate || new Date();
    const startStr = (state && state.startedDate) || getTodayKey();
    const parts = startStr.split('-').map(Number);
    const startDate = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : now;
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const daysPlayed = Math.max(0, Math.floor((todayMidnight.getTime() - startDate.getTime()) / 86400000));
    const yearsCompleted = Math.floor(daysPlayed / 365);
    const sameMonthDay = (now.getMonth() === startDate.getMonth()) && (now.getDate() === startDate.getDate());
    const isAnniversaryDay = yearsCompleted >= 1 && sameMonthDay;

    let milestone = 'Day ' + (daysPlayed + 1);
    if (yearsCompleted >= 1) milestone = yearsCompleted + '-Year Veteran (Day ' + (daysPlayed + 1) + ')';
    else if (daysPlayed >= 100) milestone = '100-Day Veteran (Day ' + (daysPlayed + 1) + ')';
    else if (daysPlayed >= 30) milestone = '30-Day Explorer (Day ' + (daysPlayed + 1) + ')';

    return {
      startedDate: startStr,
      daysPlayed: daysPlayed,
      yearsCompleted: yearsCompleted,
      isAnniversaryDay: isAnniversaryDay,
      milestone: milestone
    };
  }

  function load() {
    try {
      const raw = global.localStorage.getItem(SAVE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw);
      const base = createDefaultSave();
      const merged = Object.assign({}, base, parsed);
      // Honor only saved vouchers. Completed requests no longer generate any.
      merged.supplyVouchers=Number.isSafeInteger(parsed.supplyVouchers)&&parsed.supplyVouchers>0?parsed.supplyVouchers:0;
    delete merged.cryTrail;
    delete merged.cryDate;
      if (!parsed.startedDate) merged.startedDate = getTodayKey();
      if (!parsed.startedAtIso) merged.startedAtIso = new Date().toISOString();
      merged.bag = Object.assign({}, base.bag, parsed.bag || {});
      merged.treasures = Object.assign({}, base.treasures, parsed.treasures || {});
      merged.daily = Object.assign({}, base.daily, parsed.daily || {});
      if (merged.daily.date !== getTodayKey()) {
        merged.daily = {
          date: getTodayKey(),
          digsUsed: 0,
          cutsUsed: 0,
          rockSmashesUsed: 0,
          headbuttsUsed: 0,
          sweetScentsUsed: 0,
          flashesUsed: 0,
          braceletUsedMs: 0,
          cafeModesUsed: 0,
          partnerTreatsUsed: 0,
          dismissedIdleSuggests: []
        };
      } else if (!Array.isArray(merged.daily.dismissedIdleSuggests)) {
        merged.daily.dismissedIdleSuggests = [];
      }
      if (typeof merged.repelUntil !== 'number') merged.repelUntil = 0;
      if (typeof merged.devMode !== 'boolean') merged.devMode = false;
      if (typeof merged.allowMapTeleport !== 'boolean') merged.allowMapTeleport = false;
      merged.locationSignPrefs = Object.assign({}, DEFAULT_LOCATION_SIGN_PREFS, parsed.locationSignPrefs || {});
      merged.distance = Object.assign({}, base.distance, parsed.distance || {});
      if (merged.distance.dailyDate !== getTodayKey()) {
        merged.distance.dailyDate = getTodayKey();
        merged.distance.dailyDistanceMeters = 0;
      }
      if (!Array.isArray(merged.eggs)) merged.eggs = [];
      if (!Array.isArray(merged.pokenavInbox)) merged.pokenavInbox = [];
      // Retire the old chat format without replaying past level-ups.
      const oldReports=merged.pokenavInbox.filter(m=>m?.levelReport);
      if(oldReports.length){
        merged.pokenavInbox=merged.pokenavInbox.filter(m=>!m?.levelReport);
        const history=merged.notificationHistory ||= [];
        for(const report of oldReports) for(const row of report.team||[report]){
          history.push({variant:'level',ts:report.created||0,msg:row.body,monUid:row.monUid,newMoveIds:row.newMoveIds});
        }
        merged.notificationHistory=history.sort((a,b)=>b.ts-a.ts).slice(0,40);
      }
      if (!Array.isArray(merged.notificationHistory)) merged.notificationHistory = [];
      if (!Array.isArray(merged.pendingEvents)) merged.pendingEvents = [];
      if (!Array.isArray(merged.persistedSpawns)) merged.persistedSpawns = [];
      if (typeof merged.postEncounterCooldownUntil !== 'number') merged.postEncounterCooldownUntil = 0;
      if (typeof merged.lastBirthdayGiftYear !== 'number') merged.lastBirthdayGiftYear = 0;
      if (typeof merged.lastLat !== 'number') merged.lastLat = null;
      if (typeof merged.lastLon !== 'number') merged.lastLon = null;
      if (!merged.speciesPity || typeof merged.speciesPity !== 'object') merged.speciesPity = {};
      if (!merged.catchCombo || typeof merged.catchCombo !== 'object') {
        merged.catchCombo = { activeSpeciesId: null, count: 0 };
      }
      if (!merged.activeAttraction || typeof merged.activeAttraction !== 'object') merged.activeAttraction = null;
      if (!Array.isArray(merged.foragingPackages)) merged.foragingPackages = [];
      // Older saves may have rolled a fossil before the player claimed Party Finds.
      // Change only pending rewards, leaving owned fossils and other finds untouched.
      for (const pkg of merged.foragingPackages) {
        if (!pkg || !Array.isArray(pkg.finds)) continue;
        for (const find of pkg.finds) {
          const item = find && PokeEco.Data.ITEMS[find.id];
          if (item && item.category === 'fossil') {
            find.kind = 'item';
            find.id = 'poke_ball';
            find.qty = 1;
          }
        }
      }
      if (typeof merged.lastActiveAppTs !== 'number') merged.lastActiveAppTs = Date.now();
      if (merged.gender !== 'boy' && merged.gender !== 'girl') merged.gender = 'boy';
      if (!merged.missions || typeof merged.missions !== 'object') {
        merged.missions = { active: [], completed: [], available: [] };
      } else {
        if (!Array.isArray(merged.missions.active)) merged.missions.active = [];
        if (!Array.isArray(merged.missions.completed)) merged.missions.completed = [];
        if (!Array.isArray(merged.missions.available)) merged.missions.available = [];
      }
      if (!merged.caretakerStay || typeof merged.caretakerStay !== 'object') merged.caretakerStay = null;
      if(!Array.isArray(merged.careStays))merged.careStays=[];
      merged.careStays=merged.careStays.filter(stay=>stay?.mon);
      if (!merged.activeIdleSession || typeof merged.activeIdleSession !== 'object' || !merged.activeIdleSession.modeId) {
        merged.activeIdleSession = null;
      }
      merged.stats = Object.assign({}, base.stats, parsed.stats || {});
      const spBase = base.stats.speedProfile;
      const spParsed = (parsed.stats && parsed.stats.speedProfile) || {};
      merged.stats.speedProfile = {
        peakSpeedKmh: spParsed.peakSpeedKmh || 0,
        distanceByBandM: Object.assign({}, spBase.distanceByBandM, spParsed.distanceByBandM || {}),
        timeByBandSec: Object.assign({}, spBase.timeByBandSec, spParsed.timeByBandSec || {}),
        recentSamples: Array.isArray(spParsed.recentSamples) ? spParsed.recentSamples.slice(-60) : []
      };
      if (!Array.isArray(merged.party)) merged.party = [];
      if (!Array.isArray(merged.box)) merged.box = [];
      if (!Array.isArray(merged.exploredTiles)) merged.exploredTiles = [];
      if (!Array.isArray(merged.souvenirs)) merged.souvenirs = [];
      if (typeof merged.lastPokeCenterHealAt !== 'number') merged.lastPokeCenterHealAt = 0;
      if (typeof merged.lastPokeCenterGiftDate !== 'string') merged.lastPokeCenterGiftDate = '';
      if (typeof merged.flashCooldownUntil !== 'number') merged.flashCooldownUntil = 0;
      if (typeof merged.lastNurseSpawnAt !== 'number') merged.lastNurseSpawnAt = 0;
      if (typeof merged.walkFriendMeters !== 'number') merged.walkFriendMeters = 0;
      if (merged.nurseVisitDate !== getTodayKey()) {
        merged.nurseVisitDate = getTodayKey();
        merged.nurseVisitsToday = 0;
      }
      if (merged.partnerPickupDate !== getTodayKey()) {
        merged.partnerPickupDate = getTodayKey();
        merged.partnerPickupsToday = 0;
      }
      if (!Array.isArray(merged.plantedBerries)) merged.plantedBerries = [];
      if (!Array.isArray(merged.foundHiddenCells)) merged.foundHiddenCells = [];
      if (!Array.isArray(merged.clearedTileAssets)) merged.clearedTileAssets = [];
      if (!merged.pokedex || typeof merged.pokedex !== 'object') merged.pokedex = {};

      // Auto-migrate existing saves so the Starter Pokémon is always tagged isStarter + starred by default!
      const allMons = merged.party.concat(merged.box);
      if (parsed.xpCurve !== 2) {
        for (const mon of [...allMons, merged.caretakerStay?.mon,...merged.careStays.map(x=>x.mon)]) {
          if (!mon?.level || !mon.xp) continue;
          const oldBar = Math.floor(75 + mon.level ** 2 * 8.5);
          const newBar = PokeEco.Ecology.xpForNextLevel(mon.level);
          mon.xp = mon.level >= 100 ? 0 : Math.min(newBar-1,Math.round(mon.xp * newBar / oldBar));
        }
        merged.xpCurve = 2;
      }
      // A saved farewell won't reopen on reload. Start its delay on return.
      if (!Array.isArray(merged.pendingContacts)) merged.pendingContacts=[];
      for (const message of merged.pendingContacts) {
        if (message.afterFarewell) {
          delete message.afterFarewell;
          message.due = Date.now() + PokeEco.Progression.CONTACT_DELAY_MS;
        }
      }
      if (allMons.length > 0 && !allMons.some(function (m) { return m && m.isStarter; })) {
        const starterGuess = allMons.find(function (m) {
          return m && (m.caughtArea === 'Starter Choice' || m.caughtArea === 'Starter Lab' || m.note === 'Starter Pokémon');
        }) || merged.party[0] || allMons[0];
        if (starterGuess) {
          starterGuess.isStarter = true;
          if (typeof starterGuess.favorite !== 'boolean') starterGuess.favorite = true;
        }
      }
      for (const m of allMons) {
        if (!m?.isStarter) continue;
        const d = merged.pokedex?.[m.speciesId];
        if (d && !d.wildCaught && d.count === 1 && !allMons.some(other => other !== m && other.speciesId === m.speciesId)) d.starterOnly = true;
      }
      // Keep earned bonds, Caretaker contacts and previously used activities on upgrades.
      if (parsed.friendshipIntroduced == null) {
        merged.friendshipIntroduced=!!(merged.contacts?.caretaker || merged.caretakerStay || merged.careStays.length ||
          merged.fieldJobs?.caretaker || merged.fieldJobHistory?.caretaker?.length);
      }
      merged.pokenavInbox=merged.pokenavInbox.filter(m=>m && !m.idleMode &&
        (merged.friendshipIntroduced || !String(m.id).startsWith('bond_')));
      if(!Array.isArray(parsed.idleUnlocks)){
        const used=(merged.familiarModes||[]).map(p=>p.id);
        used.push(merged.activeIdleSession?.modeId);
        for(const key of Object.keys(parsed.daily||{}))if(key.endsWith('Done')&&parsed.daily[key])used.push(key.slice(0,-4));
        if(parsed.daily?.braceletUsedMs)used.push('auto_catch');
        if(parsed.daily?.cafeModesUsed)used.push('cafe_meal');
        merged.idleUnlocks=[...new Set(used.filter(Boolean))];
      }
      PokeEco.FieldJobs?.balance(merged);
      return merged;
    } catch (e) {
      console.warn('Save load failed, resetting to default:', e);
      return createDefaultSave();
    }
  }

  function save(state) {
    // A notification error must never prevent a player's progress from saving.
    try { PokeEco.Storage.beforeSave?.(state); }
    catch (error) { console.warn('Could not update evolution reports',error); }
    try {
      global.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.error('Save write failed:', e);
      return false;
    }
  }

  function reset() {
    try { global.localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
    return createDefaultSave();
  }

  function recordDex(state, speciesId, opts) {
    const o = opts || {};
    const entry = state.pokedex[speciesId] || {
      seen: false,
      caught: false,
      count: 0,
      minHeightM: null,
      maxHeightM: null,
      shinySeen: false,
      shinyCaught: false
    };
    entry.seen = true;
    if (o.shiny) entry.shinySeen = true;
    if (o.caught) {
      if(speciesId===201&&/^[A-Z]$/.test(o.form)){
        entry.lastLetter=o.form;
        (entry.letters??={})[o.form]=!!(entry.letters[o.form]||o.shiny);
      }
      if(!entry.caught&&!o.silentStarter)PokeEco.Journey?.record(state,'dex');
      if (!entry.caught && !o.silentStarter) (state.pendingDiscoveries ||= []).push(speciesId);
      if (o.starter) entry.starterOnly = true;
      if (o.wild) {
        entry.starterOnly = false;
        entry.wildCaught = true;
        const sp = PokeEco.Data.SPECIES_BY_ID[speciesId];
        PokeEco.FieldJobs?.record(state,'catch',{id:speciesId,size:o.sizeCode,move:o.move,gender:o.gender});
        if (sp?.types.includes('Water') && !state.firstWaterCatch && !state.bag?.old_rod && !state.bag?.good_rod && !state.bag?.super_rod) {
          state.firstWaterCatch = speciesId;
          state.fisherIntroPending = true;
        }
      }
      entry.caught = true;
      entry.count = (entry.count || 0) + 1;
      if (o.shiny) entry.shinyCaught = true;
      if (typeof o.heightMeters === 'number') {
        entry.minHeightM = entry.minHeightM === null ? o.heightMeters : Math.min(entry.minHeightM, o.heightMeters);
        entry.maxHeightM = entry.maxHeightM === null ? o.heightMeters : Math.max(entry.maxHeightM, o.heightMeters);
      }
      if (Array.isArray(o.fieldStamps) && o.fieldStamps.length) {
        if (!Array.isArray(entry.fieldStamps)) entry.fieldStamps = [];
        o.fieldStamps.forEach(function (st) {
          if (st && entry.fieldStamps.indexOf(st) === -1) entry.fieldStamps.push(st);
        });
      }
    }
    state.pokedex[speciesId] = entry;
    if (o.caught && entry.count === 1) {
      if (!o.wild) PokeEco.FieldJobs?.record(state,'registration',{id:speciesId});
      PokeEco.Progression?.sync(state);
    }
  }

  function partner(state){
    if(!state.partnerUid)return state.party?.[0]||null;
    const find=m=>m.uid===state.partnerUid;
    return state.party?.find(find)||state.box?.find(find)||state.party?.[0]||null;
  }

  function addCaughtPokemon(state, mon) {
    if (state.party.length < 6) {
      state.party.push(mon);
      return 'Party';
    }
    state.box.push(mon);
    return 'PC Box';
  }

  function moveToBox(state, uid) {
    if (state.party.length <= 1) return false;
    const idx = state.party.findIndex(function (m) { return m.uid === uid; });
    if (idx === -1) return false;
    const mon = state.party.splice(idx, 1)[0];
    state.box.push(mon);
    save(state);
    return true;
  }

  function moveToParty(state, uid) {
    if (state.party.length >= 6) return false;
    const idx = state.box.findIndex(function (m) { return m.uid === uid; });
    if (idx === -1) return false;
    const mon = state.box.splice(idx, 1)[0];
    state.party.push(mon);
    save(state);
    return true;
  }

  function releasePokemon(state, uid, fromParty) {
    if (fromParty) {
      if (state.party.length <= 1) return false;
      const idx = state.party.findIndex(function (m) { return m.uid === uid; });
      if (idx === -1) return false;
      if (state.party[idx].isStarter || state.party[idx].favorite) return false;
      state.party.splice(idx, 1);
      if (state.partnerUid === uid && state.party.length) state.partnerUid = state.party[0].uid;
    } else {
      const idx = state.box.findIndex(function (m) { return m.uid === uid; });
      if (idx === -1) return false;
      if (state.box[idx].isStarter || state.box[idx].favorite) return false;
      state.box.splice(idx, 1);
      if(state.partnerUid===uid)state.partnerUid=state.party[0]?.uid||null;
    }
    save(state);
    return true;
  }

  function exportJson(state) {
    const safeName = (state.trainerName || 'trainer').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pokemon-eco-' + safeName + '-' + getTodayKey() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function importJson(text) {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.party)) {
      throw new Error('Invalid Pokémon Eco save file.');
    }
    save(parsed);
    return load();
  }

  const ASSET_RATES_KEY = 'pokemon_eco_world_asset_rates_v4';

  const DEFAULT_WORLD_ASSET_RATES = {
    tileChancePct: 42,     // % of 100m tiles with ≥1 static land object
    tileDoublePct: 12,     // % of 100m tiles with 2 static land objects
    item_ball: 6.5,        // Ground Poké Balls noticeably more common to spot!
    headbutt_tree: 2.0,
    cut_bush: 1.5,
    smash_rock: 2.2,
    razz_berry_tree: 1.3,
    pinap_berry_tree: 1.0,
    dig_patch: 1.4,
    water_ripple_max: 2
  };

  function loadWorldAssetRates() {
    try {
      const raw = global.localStorage.getItem(ASSET_RATES_KEY);
      if (!raw) return Object.assign({}, DEFAULT_WORLD_ASSET_RATES);
      const parsed = JSON.parse(raw);
      return Object.assign({}, DEFAULT_WORLD_ASSET_RATES, parsed || {});
    } catch (e) {
      return Object.assign({}, DEFAULT_WORLD_ASSET_RATES);
    }
  }

  function saveWorldAssetRates(rates) {
    try {
      global.localStorage.setItem(ASSET_RATES_KEY, JSON.stringify(rates || DEFAULT_WORLD_ASSET_RATES));
      return true;
    } catch (e) {
      return false;
    }
  }

  // A save-stable random ordering prevents ties reshuffling during review.
  function tieOrder(mon) {
    let n=2166136261;
    for(const ch of String(mon.uid)) n=Math.imul(n^ch.charCodeAt(0),16777619);
    return n>>>0;
  }
  function boxView(state, f = {}, env) {
    const data = PokeEco.Data.SPECIES_BY_ID;
    const counts = {}, best = {};
    for (const mon of [...state.party, ...state.box]) {
      const id = mon.speciesId;
      counts[id] = (counts[id] || 0) + 1;
      const keep=best[id];
      if (!keep || mon.level>keep.level || (mon.level===keep.level && !state.party.includes(keep) &&
          tieOrder(mon)<tieOrder(keep))) best[id]=mon;
    }
    const query = (f.query || '').toLowerCase().trim().replace(/^#?0+(?=\d)/,'').replace(/^#/,'');
    const specialSize = m => m.isUltraRareSize || /huge|tiny/i.test(m.sizeCode);
    const safe = (m,sp) => m!==best[sp.id] && m.uid!==best[sp.id].uid && !m.isStarter && !m.favorite && !m.nickname && !m.shiny &&
      !specialSize(m) && !m.heldItem && !m.everstoneEvolved && !m.statOverrideSpeciesId && m.uid !== state.partnerUid &&
      sp.stage !== 0 && !['rare','ultra_rare'].includes(sp.rarityTier) && !sp.traits.includes('fossil_revival_only') &&
      !m.fieldStamps?.some(t => /egg|true-to-self|event/i.test(t)) && !m.isEvent && !m.isGift &&
      !(m.friendship >= 140);
    const matches = m => {
      const sp = data[m.speciesId];
      if (!sp || !PokeEco.FieldRules.matchesGeneration(m.speciesId, f.generation) || (query && ![sp.name,m.nickname,m.caughtPlaceName,m.caughtArea,...(m.fieldStamps||[])].some(s=>s?.toLowerCase().includes(query)) && String(sp.id) !== query)) return false;
      if (f.type && !sp.types.includes(f.type) || f.rarity && sp.rarityTier !== f.rarity) return false;
      if (f.min && m.level < +f.min || f.max && m.level > +f.max) return false;
      if (f.size && (m.sizeCode || 'M') !== f.size) return false;
      return (f.flags || []).every(flag => {
        switch (flag) {
          case 'duplicate': return counts[sp.id] > 1;
          case 'named': return !!m.nickname;
          case 'special': return specialSize(m);
          case 'fainted': return m.hp === 0;
          case 'evolves': return !!sp.evo;
          case 'ready': return PokeEco.Ecology.getEvolutionOptions(m,state.bag,env).some(e=>e.ready);
          case 'suggested': return safe(m,sp);
          default: return !!m[flag];
        }
      });
    };
    const visible = state.box.filter(matches);
    const sorters = { level:(a,b)=>b.level-a.level, low:(a,b)=>a.level-b.level,
      dex:(a,b)=>a.speciesId-b.speciesId, name:(a,b)=>data[a.speciesId].name.localeCompare(data[b.speciesId].name),
      friendship:(a,b)=>(b.friendship??70)-(a.friendship??70), height:(a,b)=>b.heightMeters-a.heightMeters };
    if (f.order === 'recent') visible.reverse();
    else if (sorters[f.order]) visible.sort(sorters[f.order]);
    const party = state.party.filter(m=>!(f.flags || []).includes('suggested') && matches(m));
    return { party, visible, suggestions:visible.filter(m => safe(m,data[m.speciesId])) };
  }

  function careStays(s){
    const list=s.careStays??=[];
    if(s.caretakerStay?.mon){
      if(!list.some(x=>x.mon.uid===s.caretakerStay.mon.uid))list.push(s.caretakerStay);
      s.caretakerStay=null;
    }
    return list;
  }
  function welcomeHome(s,message){
    const list=careStays(s);
    const index=list.findIndex(stay=>stay.returned && (message.careUid?
      stay.mon.uid===message.careUid : message.id==='caretaker_ret_'+stay.startedAt));
    if(index<0 || message.claimed)return;
    const [{mon}]=list.splice(index,1);
    message.claimed=true;
    return mon;
  }

  PokeEco.Storage = {
    partner,
    careStays,welcomeHome,
    boxView,
    makeUid: makeUid,
    getTodayKey: getTodayKey,
    getJourneyStats: getJourneyStats,
    createDefaultSave: createDefaultSave,
    load: load,
    save: save,
    reset: reset,
    recordDex: recordDex,
    addCaughtPokemon: addCaughtPokemon,
    moveToBox: moveToBox,
    moveToParty: moveToParty,
    releasePokemon: releasePokemon,
    exportJson: exportJson,
    importJson: importJson,
    loadSpeciesOverrides: loadSpeciesOverrides,
    saveSpeciesOverrides: saveSpeciesOverrides,
    applySpeciesOverrides: applySpeciesOverrides,
    exportSpeciesOverridesJson: exportSpeciesOverridesJson,
    DEFAULT_WORLD_ASSET_RATES: DEFAULT_WORLD_ASSET_RATES,
    loadWorldAssetRates: loadWorldAssetRates,
    saveWorldAssetRates: saveWorldAssetRates
  };
})(window);
