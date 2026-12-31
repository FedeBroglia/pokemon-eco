/* ==========================================================================
 * Pokémon Eco — V0.3.6 Controller
 * 15 Biomes · 44 OSM Tags · Open-Meteo + Air Quality + Calendar + Device
 * Full Species & Tag Editor (Escape Behaviors + 15 Peculiarities)
 * ========================================================================== */
(function (global) {
  'use strict';
  const {setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame,cancelAnimationFrame,performance}=window.PokeEco?.clock || window;

  const PokeEco = global.PokeEco;
  PokeEco.onGamePause=()=>{
    if(walker){walker.keysDown={};walker.joyX=walker.joyY=0;}
    map?.stop?.();
  };
  PokeEco.onGameResume=elapsed=>{
    const since=Date.now()-elapsed;
    function shift(obj,keys){
      if(obj)for(const k of keys)if(Number.isFinite(obj[k])&&obj[k]>=since)obj[k]+=elapsed;
    }
    for(const obj of [...mapSpawns,...worldAssets,...trainerNpcs,...pokeCenterMarkers.map(p=>p.data)])
      shift(obj,['departAt','alertUntil','phaseUntil','cooldownUntil','expiresAt','nextMoveAt']);
    for(const nest of Object.values(state.nestHistory||{}))shift(nest,['expires']);
    for(const egg of state.eggs||[])shift(egg,['hatchAt']);
    for(const msg of state.pendingContacts||[])shift(msg,['due']);
    for(const job of Object.values(state.jobWait||{}))shift(job,['due']);
    shift(state,['repelUntil','lureUntil','calmSpawnUntil','rageNext','postEncounterCooldownUntil']);
    for(const stay of Storage.careStays(state))shift(stay,['returnAt']);
    if(state.activeIdleSession)state.activeIdleSession.startedAt+=elapsed;
    if(fishingSession?.castAt)fishingSession.castAt+=elapsed;
    if(firstWildAt>since)firstWildAt+=elapsed;
    if(postEncounterCooldownUntil>since)postEncounterCooldownUntil+=elapsed;
    if(flashUntil>since)flashUntil+=elapsed;
    if(sweetScentUntil>since)sweetScentUntil+=elapsed;
    lastNestFrame=0;
    if(nextVisitorCheck)nextVisitorCheck+=elapsed;
  };
  const Data = PokeEco.Data;
  const TypeIcons = PokeEco.TypeIcons;
  const Storage = PokeEco.Storage;
  const DistanceService = PokeEco.DistanceService;
  const WorldApi = PokeEco.WorldApi;
  const GbaAssets = PokeEco.GbaAssets;
  const BallFx=PokeEco.ballFx;
  const PmdSprites = PokeEco.PmdSprites;
  const SoundFx = PokeEco.SoundFx;
  const Ecology = PokeEco.Ecology;
  const IdleModes = PokeEco.IdleModes;
  const Missions = PokeEco.Missions;
  const CombatData = PokeEco.CombatData;
  const Combat = PokeEco.Combat;

  const DEBUG_CONFIG_KEY = 'pokeeco_debug_tuning_v4';
  const DEFAULT_DEBUG_CONFIG = {
    maxMapSpawns: 5,
    spawnMinSec: 18,
    spawnMaxSec: 34,
    postEncounterCooldownSec: 10,
    stayMinMin: 5.0,
    stayMaxMin: 8.0,
    spawnRingMinM: 28,
    spawnRingMaxM: 76,
    fadeStartM: 95,
    fadeEndM: 155,
    flashRadiusM: 128,
    flashBonusCap: 3,
    hitRadiusM: 18,
    minSeparationM: 10.0,
    flockSpeedMs: 22,
    wildSpeedMult: 1.0,
    stillnessSec: 65,
    startupGraceSec: 3.5,
    shinyDenom: 4096,
    dittoDenom: 128
  };

  let debugConfig = Object.assign({}, DEFAULT_DEBUG_CONFIG);
  try {
    const rawDbg = localStorage.getItem(DEBUG_CONFIG_KEY);
    if (rawDbg) {
      const parsedDbg = JSON.parse(rawDbg);
      if (parsedDbg && typeof parsedDbg === 'object') {
        Object.keys(DEFAULT_DEBUG_CONFIG).forEach(function (k) {
          if (typeof parsedDbg[k] === 'number' && !isNaN(parsedDbg[k])) {
            debugConfig[k] = parsedDbg[k];
          }
        });
      }
    }
  } catch (e) { /* ignore */ }

  function saveDebugConfig() {
    try { localStorage.setItem(DEBUG_CONFIG_KEY, JSON.stringify(debugConfig)); } catch (e) { /* ignore */ }
  }

  function applyDebugConfigToEngine() {
    if (Ecology && Ecology.setDebugOdds) {
      Ecology.setDebugOdds({ shinyDenom: debugConfig.shinyDenom, dittoDenom: debugConfig.dittoDenom });
    }
    updateMapSpawnCounter();
    if (map) {
      updateMapOverlayGeoJson();
      updateSpriteDepthSorting();
    }
  }

  function isFlashAllowedNow() {
    return env.time === 'night' || env.weather === 'fog';
  }

  function isFlashActiveNow() {
    return !!(env.flashActive && isFlashAllowedNow() && Date.now() < flashUntil);
  }

  function getEffectiveSpawnCap() {
    const now = Date.now();
    const baseCap = Math.max(1, Math.round(debugConfig.maxMapSpawns || 5));
    const lureBonus = now < (state.lureUntil || 0) ? 2 : 0;
    const flashBonus = isFlashActiveNow()
      ? Math.max(0, Math.round(debugConfig.flashBonusCap || 3))
      : 0;
    return baseCap + (state.calmSpawnUntil>now?1:0) + lureBonus + flashBonus + (env.parkDensity ? 2 : 0);
  }

  let spawnGraceUntil = Date.now() + Math.max(0, (debugConfig.startupGraceSec || 4) * 1000);
  let postEncounterCooldownUntil = 0;
  let mapBoundsAnchorLat = null;
  let mapBoundsAnchorLon = null;
  let activePokenavTab = 'radar';
  let activityTargetCount = 3;
  let activityWaveNextAt = Date.now() + 50000;
  let lastMusicSyncTs = 0;
  let stillnessAccumSec = 0;
  let lastStillnessSpawnAt = 0;
  const Progression = PokeEco.Progression;
  let activeMartCat = 'all';
  let activeBagCat = 'all';
  let boxViewMode = 'grouped'; // 'grouped' | 'all'
  let boxExpandedSpeciesId = null;
  let boxTransferMode = false;
  let beforeSelection = 'grouped';
  let groupScroll = 0;
  function leaveSpeciesGroup() {
    boxExpandedSpeciesId=null;
    renderStorage();
    window.scrollTo(0,groupScroll);
  }
  function endTransfer() {
    boxTransferMode=false;
    boxSelectedUids={};
    boxViewMode=beforeSelection;
    renderStorage();
  }
  let boxSelectedUids = {};
  const pageOffsets=new Map();
  let tabBackStack = [];
  let dexReturnTab = null;
  let dexDiscoveryTimerId = null;
  let quickBuyBallId = 'poke_ball';
  let activeFossilNpc = null;

  let fieldReady = false;
  const FIELD_DRAWERS = ['play-tools-drawer', 'area-info-popup', 'audio-mixer-popover'];
  function closeDrawers(except) {
    FIELD_DRAWERS.forEach(id => {
      const el = $(id);
      if (el && el !== except && !el.hidden) el.hidden = true;
    });
  }

  const UNIVERSAL_BACK_MODAL_IDS = [
    'partner-actions',
    'quick-buy-ball-modal',
    'mart-detail',
    'medicine-picker',
    'trainer-challenge-modal',
    'dex-detail-modal',
    'storage-mon-modal',
    'debug-tuning-modal',
    'sign-prefs-modal',
    'music-config-modal',
    'idle-summary-modal',
    'pokecenter-modal',
    'fossil-modal',
    'chef-modal',
    'caretaker-modal',
    'play-tools-drawer',
    'audio-mixer-popover',
    'area-info-popup'
  ];

  function getTopOpenBackModalId() {
    for (let i = 0; i < UNIVERSAL_BACK_MODAL_IDS.length; i++) {
      const id = UNIVERSAL_BACK_MODAL_IDS[i];
      const el = $(id);
      if (el && !el.hidden) return id;
    }
    return null;
  }

  const encounterSheets = ['enc-berries-drawer','enc-balls-drawer','enc-details-drawer'];
  const battleSheets = ['battle-menu-moves','battle-menu-bag','battle-menu-pkmn'];
  let backListening = false;
  let unwinding = false;

  function canStepBack() {
    if($('playground')?.open||!$('wake-scene').hidden)return true;
    if(state?.activeIdleSession?.trailId)return true;
    if (nestScene.active || fieldMoves.active || fishingSession || getTopOpenBackModalId()) return true;
    if (!$('encounter-box').hidden) {
      if (continueSummary) return true;
      return activeBattle ? !activeBattle.forcedSwitch && battleSheets.some(id => !$(id).hidden)
        : encounterSheets.some(id => !$(id).hidden);
    }
    return activeTab !== 'play' && $('setup-panel').hidden && $('evo-modal').hidden;
  }

  // A single transient entry protects nested views. The map itself never traps Back.
  function syncPhoneBack() {
    if (!backListening || unwinding) return;
    try {
      const guarded = history.state?.ecoMenu === true;
      if (canStepBack() && !guarded) history.pushState({ ecoMenu: true }, '');
      else if (!canStepBack() && guarded) {
        unwinding = true;
        history.back();
      }
    } catch (err) {
      unwinding = false;
      backListening = false;
    }
  }

  function initPhoneBack() {
    if (!global.history?.pushState) return;
    backListening = true;
    global.addEventListener('popstate', () => {
      if (!backListening) return;
      if (!unwinding && !history.state?.ecoMenu && canStepBack()) handleUniversalBack();
      unwinding = false;
      syncPhoneBack();
    });
    const sync = new MutationObserver(syncPhoneBack);
    for (const id of [...encounterSheets, ...battleSheets, 'wake-scene','nest-scene','nest-bag','field-move', 'fishing-minigame']) {
      sync.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
    }
    syncPhoneBack();
  }

  function syncUniversalBackButton() {
    syncPhoneBack();
    const btn = $('btn-global-back-to-play');
    if (!btn) return;
    const oakOpen = $('setup-panel') && !$('setup-panel').hidden;
    const forageOpen = $('forage-popup-banner') && !$('forage-popup-banner').hidden;
    const qbOpen = $('quick-buy-ball-modal') && !$('quick-buy-ball-modal').hidden;
    const encOpen = $('encounter-box') && !$('encounter-box').hidden;
    const topModal = getTopOpenBackModalId();

    let show = false;
    if (careScene || activeEncounter?.lesson || oakOpen || !$('idle-lock-overlay').hidden) {
      show = false;
    } else if (forageOpen) {
      show = true;
    } else if (activeBattle) {
      show = !activeBattle.forcedSwitch && !activeBattle.ended;
    } else if (qbOpen) {
      show = true;
    } else if (encOpen) {
      show = encounterSheets.some(id=>!$(id).hidden);
    } else if (fishingSession || topModal || activeTab !== 'play') {
      show = true;
    }
    if(topModal==='pokecenter-modal' && $('btn-pc-heal').disabled)show=false;
    btn.hidden = !show;
    btn.title=activeBattle && !battleSheets.some(id=>!$(id).hidden)?'Leave battle':forageOpen?'Collect and close':'Back';
    if(!activeBattle&&!encOpen&&show)btn.title='Close';
    btn.setAttribute('aria-label',btn.title);
    document.body.classList.toggle('has-universal-back', show);
    $('btn-toggle-tools').setAttribute('aria-expanded', String(!$('play-tools-drawer').hidden));
    const pnavOpen = $('area-info-popup') && !$('area-info-popup').hidden;
    if ($('btn-fab-pokenav')) {
      $('btn-fab-pokenav').hidden = !!pnavOpen;
    }
  }

  function handleUniversalBack() {
    const inspect=document.querySelector("dialog.bag-inspect[open]");
    if(inspect){inspect.close();return true;}
    const keepsake=document.querySelector('dialog.adventure-dialog[open]:not(.room)');
    if(keepsake){keepsake.close();return}
    if($('playground')?.open)return $('playground').stepBack();
    if(!$('wake-scene').hidden){
      if(!$('wake-close').hidden)$('wake-close').click();
      return;
    }
    if(state?.activeIdleSession?.trailId)return trailAction('pause');
    if(careScene||activeEncounter?.lesson)return;
    if ($('return-note').open) return $('return-note').close();
    if (nestScene.active) return nestScene.cancel();
    if (fieldMoves.active) return fieldMoves.cancel();
    if (fishingSession) return cancelFishingMinigame();
    if (!$('forage-popup-banner').hidden) return $('btn-forage-popup-collect').click();
    if ($('storage-choice').open) return $('storage-choice').close();
    if ($('box-panel').open) return $('box-panel').close();
    const topModal = getTopOpenBackModalId();
    if (topModal) {
      if(topModal==='audio-mixer-popover'){
        $('audio-mixer-popover').hidden=true;
        $('play-tools-drawer').hidden=false;
        openSettings(true);return;
      }
      if(topModal==='pokecenter-modal' && $('btn-pc-heal').disabled)return;
      if(topModal==='play-tools-drawer'&&!$('settings-home').hidden)return openSettings(false);
      if (topModal === 'area-info-popup' && activePokenavTab === 'inbox' && inboxUI.back()) return;
      if (topModal === 'area-info-popup' && activePokenavTab === 'idle' &&
          !$('pokenav-idle-list').classList.contains('mode-grid')) {
        renderPokenavIdleModes();
        return;
      }
      if (topModal === 'dex-detail-modal') {
        if (inboxUI.inDex() && inboxUI.back()) return;
        if (dexDiscoveryTimerId) { clearTimeout(dexDiscoveryTimerId); dexDiscoveryTimerId = null; }
        if ($('dex-detail-modal')) $('dex-detail-modal').hidden = true;
        if (dexReturnTab) {
          const previous = dexReturnTab;
          dexReturnTab = null;
          switchTab(previous, { fromBack: true });
        }
      } else {
        const el = $(topModal);
        if (el) el.hidden = true;
        if (topModal === 'trainer-challenge-modal' && pendingFarewell) pendingFarewell();
        if (topModal === 'trainer-challenge-modal' && pendingChallengeNpc) {
          pendingChallengeNpc.declined = true;
          pendingChallengeNpc.state = 'idle';
          pendingChallengeNpc = null;
        }
        if (topModal === 'play-tools-drawer' && $('btn-toggle-tools')) {
          $('btn-toggle-tools').textContent = 'Menu';
        }
        if (topModal === 'music-config-modal') syncActiveMusicContext();
      }
      syncUniversalBackButton();
      return;
    }
    if (!$('encounter-box').hidden) {
      if (continueSummary) $('btn-battle-summary-ok').click();
      else if (activeBattle && !activeBattle.forcedSwitch && !activeBattle.ended) {
        if (!$('battle-menu-bag').hidden && $('battle-bag-list').querySelector('.battle-targets')) renderBattleBagMenu();
        else if (activeBattle.nextFoe!=null)sendNextTrainerMon(activeBattle);
        else if (battleSheets.some(id=>!$(id).hidden)) showBattleSubmenu('main');
        else if(activeBattle.mode==='wild' && !activeBattle.exitWarned) {
          activeBattle.exitWarned=true;
          setBattleLog('Leave this battle? Tap × again to run.');
        } else $('btn-bat-run').click();
      }
      else if (!activeBattle) encounterSheets.forEach(id => { $(id).hidden = true; });
      return;
    }
    if (activeTab === 'storage' && teamPage===1 && boxTransferMode) return endTransfer();
    if (activeTab === 'storage' && teamPage===1 && boxExpandedSpeciesId && boxViewMode === 'grouped') {
      leaveSpeciesGroup();
      return;
    }
    if (activeTab !== 'play') {
      if(tabBackStack.length<=1)return backToMenu();
      const prevTab = tabBackStack.length ? tabBackStack.pop() : 'play';
      switchTab(prevTab || 'play', { fromBack: true });
    }
  }

  function revealNextEgg(){
    if(encounterScene.active||fishingSession||fieldMoves.active)return;
    const entry=state?.hatchQueue?.[0];
    if(!entry||!$('setup-panel').hidden||document.querySelector('dialog[open]')||isCatchScreenActive()||state.activeIdleSession)return;
    const mon=[...state.party,...state.box].find(m=>m.uid===entry.uid);
    if(!mon){state.hatchQueue.shift();Storage.save(state);return;}
    showHatch({eggSize:entry.size},Data.SPECIES_BY_ID[mon.speciesId],mon.shiny,entry.dest,true);
  }
  function presentDiscoveries() {
    if(state?.hatchQueue?.length)return revealNextEgg();
    if ($('return-note').open || returnSummary.length || reconciling || !state?.started || !state.pendingDiscoveries?.length || getTopOpenBackModalId() || state.activeIdleSession ||
        ['setup-panel','evo-modal','idle-lock-overlay','forage-popup-banner','encounter-box'].some(id => !$(id).hidden) ||
        $('egg-hatch-dialog').open) return;
    const id = state.pendingDiscoveries.shift();
    if(id===16&&state.opening?.stage==='register')Opening.stage(state,'farewell');
    const returnTab = activeTab === 'pokedex' ? null : activeTab;
    if (returnTab) switchTab('pokedex', {fromBack:true});
    openPokedexDetail(id, { isNewDiscovery:true, returnTab, skipFanfare:celebratedCatches.delete(id) });
    Storage.save(state);
  }

  function initUniversalBackObserver() {
    $('egg-hatch-dialog').addEventListener('close',()=>syncActiveMusicContext());
    for(const dlg of document.querySelectorAll('dialog')) {
      if (['return-note','egg-hatch-dialog'].includes(dlg.id)) continue;
      const close=document.createElement('button');
      close.type='button'; close.className='dialog-dismiss'; close.textContent='×';
      close.setAttribute('aria-label','Close'); close.onclick=()=>dlg.close();
      dlg.append(close);
    }
    const watchIds = UNIVERSAL_BACK_MODAL_IDS.concat([...encounterSheets,...battleSheets,'encounter-box', 'setup-panel', 'forage-popup-banner', 'evo-modal', 'idle-lock-overlay']);
    document.addEventListener('click', function (event) {
      const top = getTopOpenBackModalId();
      if (top === 'storage-mon-modal' && $('storage-choice').open && $('storage-choice').contains(event.target)) return;
      // Block the underlying HUD while a full-screen flow owns input.
      const owner = ['setup-panel', 'evo-modal', 'idle-lock-overlay', 'forage-popup-banner', 'encounter-box']
        .find(id => $(id) && !$(id).hidden);
      if (event.target.closest('#btn-global-back-to-play,dialog[open],#toast-stack')) return;
      if (owner && top !== 'quick-buy-ball-modal' && !$(owner).contains(event.target)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!top || $(top).contains(event.target) || event.target.closest('#btn-global-back-to-play')) return;
      if (FIELD_DRAWERS.includes(top)) {
        if (event.target.closest('#btn-toggle-tools, #btn-audio-menu, #btn-fab-pokenav')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        handleUniversalBack();
        return;
      }
      // A tap through a transparent edge must never activate the underlying HUD.
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !$('egg-hatch-dialog').open && canStepBack()) {
        event.preventDefault();
        handleUniversalBack();
      }
    });
    if (typeof MutationObserver === 'function') {
      const obs = new MutationObserver(function (changes) {
        const opened = changes.slice().reverse().find(change => !change.target.hidden);
        if (opened) closeDrawers(opened.target);
        if (state?.pendingDiscoveries?.length) presentDiscoveries();
        if (!getTopOpenBackModalId() && state.foragingPackages && state.foragingPackages.length &&
            changes.some(c => c.target.hidden && c.target.id !== 'forage-popup-banner')) syncForagePouchButton();
        syncUniversalBackButton();
      });
      watchIds.forEach(function (id) {
        const el = $(id);
        if (el) obs.observe(el, { attributes: true, attributeFilter: ['hidden'] });
      });
    }
    syncUniversalBackButton();
  }
  let evoAnimTimers = [];
  let pinching=false;
  let customZoomTarget = null;
  if (Ecology && Ecology.setDebugOdds) {
    Ecology.setDebugOdds({ shinyDenom: debugConfig.shinyDenom, dittoDenom: debugConfig.dittoDenom });
  }

  let speciesOverrides = Storage.applySpeciesOverrides();
  let worldAssetRates = Storage.loadWorldAssetRates();
  let state = Storage.load();
  const Opening=PokeEco.Opening;
  let careScene=false;
  let resetGrass;
  Opening.attach(state);
  const MissionLog=PokeEco.MissionLog;
  MissionLog.migrate(state);
  let knownMail = new Set((state.pokenavInbox||[]).map(m=>m.id));
  const nowInit = new Date();
  const initialMoon = WorldApi.getMoonPhase(nowInit);
  postEncounterCooldownUntil = Math.min(state.postEncounterCooldownUntil || 0, Date.now() + 25000);

  // Universal Distance Service subscriber: Partner-only walking Friendship (+1 friendship per 1,600m, ×1.5 in favorite env, ×1.3 with Soothe Bell!)
  // Slow, rewarding progression so reaching full Friendship (255 friendship) feels genuinely earned!
  if (DistanceService && typeof DistanceService.subscribe === 'function') {
    DistanceService.subscribe(function (evt, st) {
      if (!st || !st.started) return;
      if(!Ecology.friendshipEligible(st))return;
      const partner = getLeadPartner();
      if (!partner) return;
      const favMood = Ecology.isPartnerInFavoriteEnv(partner, env);
      let mult = favMood.happy ? 1.5 : 1.0;
      if (partner.heldItem === 'soothe_bell') mult *= 1.3;
      st.walkFriendMeters = (st.walkFriendMeters || 0) + evt.addedMeters * mult;
      if (st.walkFriendMeters >= 1600) {
        const pts = Math.floor(st.walkFriendMeters / 1600);
        st.walkFriendMeters -= pts * 1600;
        Ecology.gainFriendship(st,partner,pts);
        syncFieldMoveControls();
      }
    });
  }

  let badgePreview=null, eventPreview=null, eventClock=0, eventCheck=0;
  const env = {
    get partyLevel() { return Ecology.partyLevel(state.party); },
    get badges() {return (state?.devMode?badgePreview:null)??state?.journey?.count??0;},
    sourceMode: 'Manual Override',
    lat: null,
    lon: null,
    gridCell: '—',
    biome: 'park',
    areaName: 'Manual Test Park',
    parkName: 'Manual Test Park',
    weather: 'partly_cloudy',
    weatherLabel: 'Partly Cloudy',
    wmoCode: null,
    weatherSource: 'Manual',
    thunderstorm: false,
    tempC: 20,
    humidity: 55,
    windKmh: 8,
    windGustKmh: 12,
    cloudCoverPct: 30,
    rainMm: 0,
    snowDepthM: 0,
    uvIndex: 3,
    soilMoisture: 0.22,
    pollen: 10,
    pm10: 14,
    dust: 5,
    elevationM: 40,
    sunrise: null,
    sunset: null,
    time: WorldApi.getTimeOfDay(nowInit),
    moon: initialMoon.id,
    moonName: initialMoon.name,
    moonWindowLabel: initialMoon.windowLabel || '',
    moonIlluminationPct: initialMoon.illuminationPct,
    season: WorldApi.getSeason(nowInit, null),
    astroEvent: WorldApi.getAstronomicalEvent(nowInit),
    deviceCharging: false,
    batteryInfo: 'Unknown',
    birthdayActive: WorldApi.isPlayerBirthday(state.birthday, nowInit),
    anniversaryActive: Storage.getJourneyStats(state, nowInit).isAnniversaryDay,
    daysPlayed: Storage.getJourneyStats(state, nowInit).daysPlayed,
    osmTags: ['tree', 'bench'],
    rawOsmTags: ['(Manual override — search a place name or use Live GPS to inspect live OSM tags)'],
    osmSource: 'Manual',
    biomeScores: null,
    onWater: false,
    onBridge: false,
    bridgePoints: [],
    waterSource: 'Manual',
    movement: 'walking',
    nearWater: false,
    uncharted: false,
    incense: false
  };

  let lastTableResult = null;
  let activeEncounter = null;
  let encounterLocked = false;
  let catchCloseTimerId = null;
  let catchSummaryOpen = false;
  let continueSummary = null;
  const celebratedCatches = new Set();
  let encAttacking = false;
  let encAttackTimerId = null;
  let encAttackEndTimerId = null;
  let activeBerry = null;
  let selectedThrowBerryId = null;
  let activePartnerRareAlert = null;
  const lastRareSignal=new Map();
  let nextPartnerSighting = 0;
  let travelBearing = 0;
  let selectedBallId = 'poke_ball';
  let pogoRingScale = 1.0;
  let pogoRingTimerId = null;
  let pogoThrowing = false;
  let activeTab = 'play';
  let selectedEditorId = 1;
  let dexFilter = 'all';

  // Walker Engine & Leaflet Map Window state
  let walker = null;
  let map = null,flight;
  const encounterScene = PokeEco.EncounterScene.create({
    getMap: () => activeTab === 'play' ? map : null,
    getPlayerMarker:()=>mapMarker,
    getReturnPoint: () => flight?.active?null:(camConfig.locked && walker ? [walker.lon, walker.lat] : null),
    onRestore() {
      if(flight?.active)return;
      if (walker) {
        updateMapBoundsAround(walker.lat, walker.lon, false);
        if (camConfig.locked) map.setCenter([walker.lon, walker.lat]);
      }
      updateSpriteDepthSorting();
    }
  });
  const fieldMoves = PokeEco.FieldMoves.create(encounterScene,playHmCutIn);
  const nestScene=PokeEco.NestScene.create(encounterScene);
  let landscape,fieldScenery,heightOrigin,fieldFog=null;
  let mapTileLayer = null;
  let mapMarker = null;
  let partnerMarker = null;
  let mapRadiusCircle = null;
  let mapTrailLine = null;
  let mapTileLayers = {};
  let lastFetchedCellId = null;
  let lastTileId = null;
  let waterRippleTimerId = null;
  let fractionalMetersBuffer = 0;
  let speedSaveAccumSec = 0;
  let lastSampleLogTs = 0;

  // FireRed Red (Player) & Following Partner state
  let redDir = 'down';
  let redStepToggle = 0;
  let redLastLat = null;
  let redLastLon = null;
  let redLastMoveTs = 0;
  let redLastStepTs = 0;
  let lastPartnerVisualKey = '';
  let lastPartnerHop = 0, partnerExcited = false;
  let partnerFollowing = false;
  let partnerLeg=null;
  let partnerLastStep = 0;
  let partnerLat = null;
  let partnerLon = null;
  let partnerTargetLat = null;
  let partnerTargetLon = null;
  let partnerHeadingRad = Math.PI;
  let partnerState = 'idle';
  let partnerStateChangedAt = Date.now();
  let partnerAnimStartedAt = Date.now();
  let partnerEmoteUntil = 0;
  let partnerEmoteSymbol = 'heart';
  let weatherOverlay = null;

  // Interactive FireRed GBA World Assets (Trees, Cut Bushes, Rocks, Ripples, Item Balls, Berry Trees, Dig Patches) & Pollen Clouds
  let worldAssets = [];
  let pollenClouds = [];
  let sweetScentUntil = 0;
  let itemfinderRingCoords = null;
  let exploredCellFeatures = [];
  const exploredCellIdsSeen = {};
  // The save keeps its JSON array. Rebuild the index only after importing/resetting.
  let indexedTiles = null;
  let exploredIndex;
  let assetAnimFrame = 0;
  let lastAssetAnimTs = 0;

  // Native MapLibre GL 3D Pokémon GO Camera Config (Live-tunable in Dev Panel!)
  const camConfig = {
    tilt25d: true,
    locked: true,
    pixelMap: true,
    terrain3d: false,
    pitch: 60,
    horizonPct: 24,
    fogDistM: 210
  };

  let prevWalkerLat = null;
  let prevWalkerLon = null;
  let redIsFishing = false;
  let fishingSession = null;
  let flashUntil = 0;
  let hmCutInTimerId = null, scopeBusy=false;


  // Traveling Nurse Joy, Weather Migrations, Partner Fetch & In-World Partner Ability AI, Fading Footsteps/Bike Trail
  let pokeCenterMarkers = [];
  let activePokeCenter = null;
  let activeMigration = null;
  let lastAutoMigrationAt = 0;
  let partnerPickupAnim = resumePartnerGift();
  function resumePartnerGift() {
    const gift = state.partnerGift;
    return gift ? {...gift, phase:gift.phase==='waiting'?'waiting':'returning'} : null;
  }
  function fieldFind(asset){
    if(asset.subType==='meteorite_fragment')return {kind:'item',item:Data.ITEMS.meteorite_fragment,qty:1};
    return Ecology.rollGroundItemBall(state,asset.offshore,env);
  }
  function carryFieldBall(asset,name,inPlay=false){
    const found=fieldFind(asset);
    const coins=found.kind==='coins'?found.coins:0;
    const contents=coins?'₽'+coins.toLocaleString():found.qty+'× '+found.item.name;
    beginPartnerGift({phase:inPlay?'waiting':'returning',delivery:{
      manual:inPlay||getLeadPartner()?.friendship<255,coins,icon:found.item?.id,qty:found.qty,message:name+' brought you '+contents+'!'
    }});
    asset.used=true;
    removeWorldAsset(asset);
  }
  function claimFieldBall(inPlay=false){
    const task=partnerPickupAnim;
    if(task?.phase!=='waiting'||!task.delivery?.manual)return;
    const {message,coins,icon,qty}=task.delivery;
    partnerPickupAnim=null;
    delete state.partnerGift;
    if(coins)state.pokedollars+=coins;
    else state.bag[icon]=(state.bag[icon]||0)+qty;
    Storage.save(state);
    renderProfileUI();
    syncFieldMoveControls();
    SoundFx?.playFieldMove('item_pickup');
    if(!inPlay)showToast(message,'partner',icon,{key:'partner-activity'});
    return message;
  }
  function beginPartnerGift(task) {
    partnerAbilityTarget = partnerAutoGatherTarget = activePartnerRareAlert = null;
    state.partnerGift = partnerPickupAnim = task;
    Storage.save(state);
  }
  let partnerAbilityTarget = null;
  let partnerAutoGatherTarget = null;
  let lastAutoPickupCheckAt = 0;
  let catchShakeTimers = [];
  let fadingTrailPts = []; // { lat, lon, ts, mode: 'walk' | 'bike' | 'break', side: -1 | 1 }
  let stepFootSide = 1;

  // Species whose PMD walk animations are grounded (walking/standing/flopping on the ground, NOT hovering above their shadow!)
  const BURROWED_OVERWORLD_IDS = [50, 51]; // Diglett, Dugtrio (poking straight out of the earth!)
  const GROUNDED_OVERWORLD_IDS = [
    7, 8, 9, 16, 21, 54, 55, 60, 61, 62, 79, 80, 83, 84, 85, 98, 99, 129, 134, 138, 139, 140, 141, 163, 164, 165, 177, 198, 225, 276
  ];
  const TRUE_HOVER_SPRITE_IDS = [49, 81, 82, 92, 93, 109, 110, 121, 137, 151];

  // Expanded Living Overworld Ecology Behaviors (common enough to clearly observe in everyday play!)
  const FLOCK_SPECIES_IDS = [16, 21, 128]; // Pidgey, Spearow, Tauros
  const SHY_FLEE_SPECIES_IDS = [16, 21, 37, 63, 77, 84, 113, 128, 133]; // Pidgey, Spearow, Vulpix, Abra, Ponyta, Chansey, Tauros, Eevee
  const CURIOUS_SPECIES_IDS = [...Data.hooks["Oak starter"], 1, 4, 7, 10, 12, 25, 35, 37, 39, 43, 52, 54, 58, 60, 69, 77, 133]; // Starters, Caterpie, Butterfree, Pikachu, Clefairy, Vulpix, Jigglypuff, Oddish, Meowth, Psyduck, Growlithe, Poliwag, Bellsprout, Ponyta, Eevee
  const TERRITORIAL_SPECIES_IDS = [13, 15, 19, 20, 22, 23, 24, 32, 56, 57, 66, 72, 74, 98, 100, 109, 111, 127, 130]; // Weedle, Beedrill, Rattata, Raticate, Fearow, Ekans, Arbok, Nidoran♂, Mankey, Primeape, Machop, Tentacool, Geodude, Krabby, Voltorb, Koffing, Rhyhorn, Pinsir, Gyarados
  function temperament(id){
    return TERRITORIAL_SPECIES_IDS.includes(id)?1:SHY_FLEE_SPECIES_IDS.includes(id) ? .1 : .4;
  }
  const SENTINEL_HERD_IDS = [29, 32, 77, 128]; // Nidoran♀, Nidoran♂, Ponyta, Tauros (grazing herd + guaranteed LARGE sentinel!)
  const LIGHT_MOTH_IDS = [12, 41, 48, 49, 81, 92, 100]; // Butterfree, Zubat, Venonat, Venomoth, Magnemite, Gastly, Voltorb
  const PREDATOR_IDS = [17, 18, 22, 23, 24, 52]; // Pidgeotto, Pidgeot, Fearow, Ekans, Arbok, Meowth (item-curious)
  const PREY_IDS = [10, 13, 19, 46]; // Caterpie, Weedle, Rattata, Paras
  const OVERHEAD_FLOCK_IDS = [16, 17, 21, 22, 41];
  // ALL Gen 1 Flying-capable & Levitating Pokémon (universal 30% chance to spawn flying overhead when solo,
  // or 30% chance for a migratory/flock group to be a passing overhead flying group!).
  // Excludes flightless birds (Doduo #84, Dodrio #85) and sea-bound Gyarados (#130).
  const FLYING_OR_LEVITATING_IDS = [
    6, 12, 15, 16, 17, 18, 21, 22, 41, 42, 49, 63, 81, 82, 83,
    92, 93, 109, 110, 121, 123, 137, 142, 144, 145, 146, 148, 149, 150, 151
  ];
  function isFlyingOrLevitatingSpecies(sp) {
    if (!sp) return false;
    if (sp.id===164||sp.id===165)return false;
    if (sp.id > 151) return !!OVERHEAD_FLIGHT_ANIMS[sp.id];
    if (sp.id === 84 || sp.id === 85 || sp.id === 130) return false;
    if (FLYING_OR_LEVITATING_IDS.indexOf(sp.id) !== -1) return true;
    return Array.isArray(sp.types) && sp.types.indexOf('Flying') !== -1;
  }

  const OVERHEAD_FLIGHT_ANIMS = PmdSprites.OVERHEAD_FLIGHT_ANIMS;

  const Keepsakes=PokeEco.Keepsakes;

  function getOverworldElevationMode(sp, onWaterNow) {
    if (!sp) return 'grounded';
    if (sp.id === 17) return 'grounded'; // Pidgeotto walks except in overhead flocks.
    if (BURROWED_OVERWORLD_IDS.indexOf(sp.id) !== -1) return 'burrowed';
    if (GROUNDED_OVERWORLD_IDS.indexOf(sp.id) !== -1) return 'grounded';
    const isFly = sp.types.indexOf('Flying') !== -1 || TRUE_HOVER_SPRITE_IDS.indexOf(sp.id) !== -1;
    if (isFly) return 'flying';
    const isSwim = (Array.isArray(sp.traits) && sp.traits.indexOf('swimming_only') !== -1);
    return isSwim ? 'swimming' : 'grounded';
  }

  function fieldIndicator(name, size = 18) {
    if (name === 'heart') return '<span class="field-heart" role="img" aria-label="Friendship" style="font-size:'+size+'px"></span>';
    const labels = {alert:'!',question:'?',smile:'Happy',favorite:'Favorite',up:'Ready to evolve'};
    if (!Object.hasOwn(labels,name)) return '';
    return '<img class="field-indicator" src="assets/field/'+name+'.png" alt="'+labels[name]+'" width="'+size+'" height="'+size+'">';
  }

  function idleModeIcon(mode,size){
    return '<img class="item-mini-ico" src="assets/eco-icons/'+mode.id+'.png" alt="" width="'+size+'" height="'+size+'">';
  }

  function itemIconImg(itemId, sizePx) {
    if (!GbaAssets || !GbaAssets.getItemIconUrl) return '';
    const src = GbaAssets.getItemIconUrl(itemId);
    if (!src) return '';
    const st = sizePx ? (' style="width:' + sizePx + 'px; height:' + sizePx + 'px;"') : '';
    return '<img class="item-mini-ico" src="' + src + '" alt=""' + st + ' />';
  }

  // Live Wild Map Spawns (RNG Spawner + Speed-Based Living Movement + PMD Animated Sprites)
  let mapSpawns = [];
  let mapSpawnTimerId = null;
  let mapMoveTimerId = null;
  let mapSpriteAnimTimerId = null;
  const MAX_MAP_SPAWNS = 6;
  const MAP_SPAWN_MIN_LIFE_MS = 300000; // 5 minutes before naturally walking away
  const MAP_SPAWN_MAX_LIFE_MS = 480000; // 8 minutes max before naturally walking away
  const MAP_HIT_RADIUS_M = 18;     // Walk within 18m to trigger encounter!

  const MAP_TILE_PROVIDERS = {
    esri_street: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      opts: { maxZoom: 19, attribution: 'Tiles &copy; Esri' }
    },
    osm_fr: {
      url: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
      opts: { subdomains: 'abc', maxZoom: 19, attribution: '&copy; OpenStreetMap France &amp; OSM contributors' }
    },
    opentopo: {
      url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
      opts: { subdomains: 'abc', maxZoom: 17, attribution: '&copy; OpenStreetMap &copy; OpenTopoMap' }
    },
    esri_topo: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
      opts: { maxZoom: 19, attribution: 'Tiles &copy; Esri' }
    },
    esri_imagery: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      opts: { maxZoom: 19, attribution: 'Tiles &copy; Esri' }
    }
  };

  function $(id) { return document.getElementById(id); }

  function normalizeAccentedUpper(s) {
    return String(s || '')
      .replace(/Á/g, 'á')
      .replace(/É/g, 'é')
      .replace(/Í/g, 'í')
      .replace(/Ó/g, 'ó')
      .replace(/Ú/g, 'ú')
      .replace(/Ü/g, 'ü');
  }

  function escapeHtml(s) {
    return normalizeAccentedUpper(s).replace(/(?![♂♀])\p{Extended_Pictographic}\uFE0F?/gu, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function setStatus(msg) {
    const sl = $('status-line');
    if (sl) sl.textContent = msg;
  }

  function positionToastStack(){
    const stack=$('toast-stack');
    const field=document.querySelector('.page-header')?.getBoundingClientRect().bottom||0;
    const hud=$('encounter-box').hidden?0:$('enc-stage').querySelector('.enc-top-bar').getBoundingClientRect().bottom;
    stack.style.top=Math.max(58,field+6,hud+6)+'px';
  }
  window.addEventListener('resize',positionToastStack);
  const notices=PokeEco.notices=PokeEco.createNoticeQueue({
    clock:PokeEco.clock||window,now:()=>performance.now(),
    blocked:n=>document.hidden||!!state?.activeIdleSession||!state?.started||!fieldReady||isAnyUiOverlayOpen()||!!getTopOpenBackModalId()||!!fishingSession||!!careScene||!!encounterScene.active||!!document.querySelector('dialog[open]')||
      (n.league&&(activeBattle?.ended||trainerVictory||!$('trainer-challenge-modal').hidden||Date.now()<Math.max(leagueAfterDialogue,n.after)))||
      $('enc-stage').matches('.catch-absorbing,.catch-focus,.catch-result,.spotlighting')||
      $('encounter-box').classList.contains('enc-arriving')||
      (n.board&&(activeTab!=='play'||!!fishingSession||!!state.activeIdleSession))||
      (!n.allowInEncounter&&isCatchScreenActive())||!!activeEncounter?.lesson,
    show(n,dismiss){
      positionToastStack();
      const stack=$('toast-stack');
      const motion=!state?.reduceMotion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
      function mounted(node,remove){
        const fade=motion&&node.animate([{opacity:1},{opacity:0}],{
          duration:Math.min(260,n.duration),delay:Math.max(0,n.until-performance.now()-260),fill:'forwards'});
        return ()=>{
          if(fade)fade.cancel();
          const moved=motion?[...stack.children].filter(v=>v!==node).map(v=>[v,v.offsetTop]):[];
          remove();
          for(const [v,y] of moved)if(y!==v.offsetTop)v.animate([
            {transform:'translateY('+(y-v.offsetTop)+'px)'},{transform:'translateY(0)'}],{duration:200,easing:'ease-out'});
        };
      }
      if(n.board){
        const el=$(n.board);
        stack.append(el);
        el.hidden=false;
        el.classList.add('is-visible');
        el.tabIndex=0;el.setAttribute('role','button');
        el.onclick=e=>{e.stopPropagation();dismiss();if(n.key==='song')$('btn-audio-menu').click();else togglePokenavPopup('radar');};
        el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click();}};
        return mounted(el,()=>{el.hidden=true;el.classList.remove('is-visible');el.onclick=null;el.onkeydown=null;document.body.append(el)});
      }
      const el=document.createElement('div');
      el.className='toast-msg'+(n.variant?' toast-'+n.variant:'');
      if(n.item){
        const url=GbaAssets?.getItemIconUrl(n.item);
        if(url){
          const img=document.createElement('img');
          img.className='toast-item-ico';img.alt='';img.src=url;el.append(img);
        }
      }
      const copy=document.createElement('span');
      copy.className='toast-body-text';
      if(n.heading){
        const title=document.createElement('strong');
        title.textContent=n.heading;
        copy.append(title);
      }
      copy.append(document.createTextNode(n.msg));
      const close=document.createElement('button');
      close.className='toast-close-btn';close.type='button';
      close.setAttribute('aria-label','Dismiss');close.textContent='✕';
      el.append(copy,close);
      if(n.notice)addMoveShortcut(el,n.notice);
      if(!n.heading)TypeIcons.inText(copy);
      const go=()=>{
        if(n.mission){
          togglePokenavPopup('missions');
          missionBoard.focus(n.mission);
        }else if(n.item)switchTab('bag');
        else if(n.variant==='level'||n.variant==='partner')switchTab('storage');
        else if(n.variant==='migration'||n.variant==='encounter')togglePokenavPopup('radar');
        else if(n.variant==='message')togglePokenavPopup('inbox');
        else {
          switchTab('trainer');
          const history=$('pokenav-notif-history');
          if(history){history.closest('details').open=true;history.scrollIntoView({block:'center'});}
        }
        dismiss();
      };
      close.onclick=e=>{e.stopPropagation();dismiss();};
      copy.tabIndex=0;copy.setAttribute('role','button');
      copy.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}};
      el.style.cursor='pointer';
      el.onclick=e=>{if(!e.target.closest('button'))go();};
      stack.append(el);
      if(!n.resume&&!n.quiet&&state?.alerts?.chime!==false)SoundFx?.playEffect(n.variant==='accomplished'?'achievement':'message',n.variant==='accomplished'?.38:.22);
      return mounted(el,()=>el.remove());
    }
  });
  document.addEventListener('visibilitychange',notices.pump);
  // Freeze a newly visible row immediately, even for a quick menu visit.
  const noticeGate=new MutationObserver(()=>notices.pump());
  for(const id of [...UNIVERSAL_BACK_MODAL_IDS,'encounter-box','fishing-minigame','return-note','idle-lock-overlay']){
    const node=$(id);
    if(node)noticeGate.observe(node,{attributes:true,attributeFilter:['hidden']});
  }
  function addMoveShortcut(container, notice) {
    if(notice.group){
      const check=document.createElement('button');check.type='button';check.textContent='Review';
      check.onclick=()=>{if(!activeBattle&&!isCatchScreenActive()){
        switchTab('trainer');$('pokenav-notif-history').closest('details').open=true;
        $('pokenav-notif-history').scrollIntoView({block:'center'});
      }};
      container.append(check);return;
    }
    if(!Progression.reviewTarget(state,notice)) return;
    const view=document.createElement('button');
    view.type='button';
    view.className='view-level-moves';
    view.textContent='View moves';
    view.onclick=()=>{
      const mon=Progression.reviewTarget(state,notice);
      if(!mon || activeBattle || isCatchScreenActive()) return;
      inboxUI.close();
      closeDrawers();
      switchTab('storage');
      openStorageMonModal(mon,state.party.includes(mon));
      selectMemberPage(1);
      $('move-editor').scrollIntoView({block:'center'});
    };
    container.insertBefore(view,container.querySelector('.toast-close-btn'));
  }

  function displayLevelNotice() {
    const pending=state.notificationHistory?.filter(h=>h.variant==='level' && h.pending)||[];
    const notice=pending[0];
    if(!notice || document.hidden || isAnyUiOverlayOpen() || getTopOpenBackModalId() || $('toast-stack').childElementCount>=3) return;
    pending.forEach(h=>delete h.pending);
    Storage.save(state);
    if(pending.length===1)return showToast(notice.msg,'level',null,{notice});
    const count=new Set(pending.map(h=>h.monUid)).size;
    showToast(count>1?count+' Pokémon leveled up!':pending.length+' level-ups!', 'level',null,{notice:{group:true}});
  }

  function askGame(message,value,mode,icon){
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');
      dialog.className='eco-dialog';
      const form=document.createElement('form');
      form.method='dialog';
      const copy=document.createElement('strong');
      copy.textContent=message;
      if(icon)copy.insertAdjacentHTML('afterbegin',itemIconImg(icon,32)+' ');
      form.append(copy);
      let input;
      if(value!==undefined){
        input=document.createElement('input');
        input.setAttribute('aria-label',message);
        if(mode==='birthday'){
          input.placeholder='MM-DD';input.inputMode='numeric';input.maxLength=5;
          input.pattern='(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])';
          input.value=value;input.required=true;
          input.oninput=()=>{
            const digits=input.value.replace(/[^0-9]/g,'');
            input.value=digits.length>2?digits.slice(0,2)+'-'+digits.slice(2,4):digits;
            const day=new Date('2000-'+input.value+'T00:00Z');
            input.setCustomValidity(input.value.length===5&&(!Number.isFinite(+day)||day.toISOString().slice(5,10)!==input.value)?'Check the month and day.':'');
          };
        }else input.value=value;
        form.append(input);
      }
      const actions=mode==='forfeit'?['Forfeit','Keep battling']:
        mode==='choice'?['Allow','No healing']:['Confirm','Cancel'];
      for(const [v,label] of [['yes',actions[0]],['no',actions[1]]]){
        const b=document.createElement('button');b.value=v;b.textContent=label;
        if(v==='yes')b.className='primary-btn';else b.formNoValidate=true;
        form.append(b);
      }
      dialog.append(form);document.body.append(dialog);
      dialog.onclose=()=>{
        const yes=dialog.returnValue==='yes';
        dialog.remove();
        resolve(input?yes?(input.value):null:
          mode==='choice'&&(!dialog.returnValue||dialog.returnValue==='cancel')?null:yes);
      };
      dialog.showModal();
      (input||form.lastChild).focus();
    });
  }
  let counterSnapshot;
  let progressOwner, progressFrame, missionSerial=0, pendingClaims=new Set();
  function queueMissionProgress(save){
    if(save!==state||progressFrame)return;
    progressFrame=requestAnimationFrame(()=>{
      progressFrame=0;
      refreshMissionProgress();
    });
  }
  function refreshMissionProgress(){
    if(progressOwner&&progressOwner!==state)notices.reset();
    const log=state.missionLog;
    const changed=progressOwner===state && log?.serial>missionSerial;
    const result=log?.results[0]?.serial>missionSerial?log.results[0]:null;
    missionSerial=log?.serial||0;
    const available=MissionLog.ready(state);
    const fresh=progressOwner===state?available.filter(item=>!pendingClaims.has(item.id)):[];
    const nextClaims=new Set(available.map(item=>item.id));
    for(const id of pendingClaims)if(!nextClaims.has(id))notices.cancel('claim:'+id);
    pendingClaims=nextClaims;
    const counters=Progression.missionCounters(state);
    const gains=progressOwner===state?Progression.missionGains(counterSnapshot,counters):[];
    counterSnapshot=counters;
    progressOwner=state;
    const targetFor=key=>{
      const rod=key.match(/^(old|good|super)_rod/);
      if(rod)return rod[0];
      const study=state.missions?.active?.find(m=>key===m.id||key.startsWith(m.id+'_'));
      if(study)return study.id;
      if(Object.values(state.fieldJobs||{}).some(job=>job?.id===key))return key;
      if(Object.values(state.journey?.requests||{}).some(q=>q?.id===key))return key;
      if(key==='badges'||/^(trainees|road|task|start|visit|intro|battle)_/.test(key)||key===Journey.view(state)?.key)return 'kanto';
      return key;
    };
    if(fresh.length&&state.alerts?.progress!==false){
      for(const item of fresh)notices.clearGoals(targetFor(item.id));
      for(const item of fresh)notices.send({key:'claim:'+item.id,mission:targetFor(item.id),hold:true,heading:'✓ Ready in Missions',msg:item.title,
        variant:'accomplished',allowInEncounter:true,league:true,after:Date.now()+1200,priority:4,duration:4800,ttl:300000});
    }else if(changed && !result && log.seen<log.serial){
      const invite=!result&&log.latestRequest;
      notices.send({key:invite?'request:'+invite.id:'mission-log',mission:result?'completed':invite?.id||'active',hold:true,
        heading:result?'✓ Mission update':invite?'New sidequest':'New mission',
        msg:invite?'You accepted '+invite.sender+'’s request.':(result?.title||log.latest||'Check Missions'),priority:4,variant:result?'accomplished':'progress',
        allowInEncounter:true,league:true,after:Date.now()+1200,duration:4600,ttl:300000});
    }
    if(state.alerts?.progress===false)return;
    const complete=new Set(available.map(item=>targetFor(item.id)));
    for(const [key,row] of gains){
      const mission=targetFor(key);
      if(complete.has(mission))continue;
      // A first catch can advance three registration counters. Prefer the specific objective.
      if(row.value<row.target){
        if(key==='dex_main'&&gains.some(([id])=>/^(old|good|super)_rod_(dex|water)$/.test(id)))continue;
        if(key===mission+'_dex'&&gains.some(([id])=>id===mission+'_water'))continue;
      }
      const study=state.missions?.active?.find(m=>m.id===mission);
      const job=Object.values(state.fieldJobs||{}).find(j=>j?.id===mission);
      const role=Object.keys(state.journey?.requests||{}).find(k=>state.journey.requests[k]?.id===mission);
      const title=Progression.rods[mission]?Data.ITEMS[mission].name:
        mission==='kanto'?'Kanto League':mission==='dex_main'?'Complete the Pokédex':
        study?Missions.getDefinition(mission)?.title:job?.title||(role&&state.contacts?.[role]?state.contacts[role]+' · Sidequest':'Mission progress');
      const label=key.endsWith('_water')&&Progression.rods[mission]?'Register Water species':key===mission+'_dex'?'Register species':row.label;
      const done=row.value>=row.target;
      notices.send({key:'goal:'+key,mission,hold:true,heading:(done?'✓ ':'')+(title||'Mission progress'),
        msg:label+' · '+row.value+'/'+row.target,priority:done?3:2,variant:done?'accomplished':'progress',
        duration:4500,ttl:180000});
    }
  }
  function showToast(msg, variant, itemIconId, opts) {
    if (!msg) return;
    // Queue-driven notices already have their own history.
    if (state && !opts?.notice) {
      if (!Array.isArray(state.notificationHistory)) state.notificationHistory = [];
      state.notificationHistory.unshift({
        ts: Date.now(),
        msg: String(msg),
        variant: variant || ''
      });
      if (state.notificationHistory.length > 40) state.notificationHistory.length = 40;
      if (state.started) Storage.save(state);
      if (activeTab==='trainer') {
        renderNotificationHistory();
      }
      if(!state.battleKit&&['partner','encounter'].includes(variant)&&!itemIconId&&
          !/battle|nest|hatch/i.test(msg)&&Date.now()<(state.calmUntil||0))return;
      if(!state.battleKit&&['partner','encounter'].includes(variant))state.calmUntil=Date.now()+30000;
    }

    if (state?.alerts?.[variant] === false) return;
    const urgent=opts?.allowInEncounter;
    const level=variant==='level';
    notices.send({key:opts?.key||opts?.notice||variant+'|'+msg,hold:true,variant,msg:String(msg),item:itemIconId,
      notice:opts?.notice,quiet:level,allowInEncounter:urgent,
      priority:urgent?5:variant==='accomplished'?4:level?1:itemIconId||variant==='migration'?3:2,
      duration:level?4000:4700,ttl:level?60000:16000});
  }

  function updatePlayHudBadge() {
    const el = $('play-env-badge');
    if (!el) return;
    if (!fieldReady) { el.textContent = 'Waiting for GPS'; return; }
    const bName = (Ecology.BIOME_META[env.biome] && Ecology.BIOME_META[env.biome].name) || env.biome;
    const localClk = WorldApi.getLocalTimeInfo(new Date(), env.utcOffsetSec, env.lon).timeStr;
    el.textContent = bName + ' · ' + env.weatherLabel + ' ' + env.tempC + '°C · ' + localClk +
      (env.parkDensity ? ' · More encounters' : '');
  }

  function formatDeltaPct(pct) {
    const sign = pct > 0 ? '+' : '';
    return sign + pct.toFixed(1) + '%';
  }

  function formatShortTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function getCaughtCount() { return Progression.caught(state); }

  let lastOverlayUpdateTs = 0;

  function applyFieldIcons() {
    // Use the same local sprite sheets as the field and inventory. Keep text accessible.
    const icons = {
      'tab-storage-btn': 'poke_ball',
      'btn-forage-pouch': 'forage_bag',
      'btn-toggle-dev-mode': 'heavy_ball', 'btn-dev-forage': 'tiny_mushroom'
    };
    function apply(id, url) {
      const el = $(id);
      if (!el || !url) return;
      el.classList.add('field-icon');
      el.style.setProperty('--field-icon', 'url("' + new URL(url,document.baseURI).href + '")');
    }
    for (const id of Object.keys(icons)) apply(id, GbaAssets.getItemIconUrl(icons[id]));
    const controls={'tab-mart-btn':'mart','btn-live-gps':'gps','btn-open-sign-prefs':'signs','btn-relock-gps':'recenter',
      'btn-battle-auto':'auto_battle','btn-battle-ai-heal':'auto_heal','btn-enc-flee':'flee','btn-open-music-config':'music','idle-mute':'mute'};
    for(const [id,icon] of Object.entries(controls))apply(id,'assets/eco-icons/'+icon+'.png');
    apply('tab-bag-btn','assets/field/bag.png');
    apply('tab-pokedex-btn','assets/field/red-device.png');

    const portraits = PokeEco.RedSpritesBundle || {};
    apply('btn-dev-oak-intro', portraits.oak_portrait?.dataUrl);
  }

  const {Journey}=PokeEco;
  let rareChoice=[];
  function gymVisitor(match,persistent){
    if(!match || !walker || !map)return;
    const pt=persistent?storyPoint():npcLandPoint(26,52)||storyPoint();
    if(!pt)return;
    const kind=persistent?'leader_'+match.index:gymUniform(match);
    return mountTrainer({id:'gym_'+match.id,kind,name:match.name,gym:match,
      lat:pt.lat,lon:pt.lon,facingRad:0,dir:'down',state:'idle',stepPhase:0,stepAccum:0,
      storyVisit:persistent,declined:persistent,createdAt:Date.now(),greeting:[match.story],
      team:match.roster.map(([speciesId,level])=>Combat.createWildBattleMon({speciesId,level}))},false);
  }
  function meetLeagueTrainer(expected){
    const match=Journey.currentMatch(state);
    if(!match||match.id!==expected.id)return missionBoard.render();
    if(!walker||!map||activeBattle||activeEncounter)return showToast('Return to the map before meeting '+match.name+'.');
    closeDrawers();
    syncUniversalBackButton();
    if(!match.intro&&partyWipedOut())return showToast('Heal a Pokémon before challenging '+match.name+'.');
    let npc=trainerNpcs.find(n=>n.gym?.id===match.id&&!n.defeated);
    if(npc&&outOfReach(npc)){removeTrainerNpc(npc.id);npc=null}
    npc??=gymVisitor(match,match.intro||match.final);
    if(!npc)return showToast('Move to an open spot, then try again from Missions.');
    npc.missionVisit=true;
    npc.visitWalk=0;
    SoundFx?.prepareMusic('trainer_battle');
  }
  // Resolve the current League art when mounting, including visitors saved before a uniform change.
  const gymStudents=PokeEco.Kanto.gyms.flatMap(g=>g.steps.filter(t=>t.kind==='trainer'));
  const gymSheets=new Set(gymStudents.flatMap(t=>[t.fieldSprite,t.waterSprite]).filter(Boolean));
  function gymUniform(match,point){
    const gym=PokeEco.Kanto.gyms[match.index];
    const entry=gym?.steps.find(t=>t.kind==='trainer'&&t.opponent===match.name);
    if(entry?.waterSprite && point &&
       (isPointOnRenderedWater(point.lat,point.lon,true)??WorldApi.isPointOnWaterSync(point.lat,point.lon))){
      return entry.waterSprite;
    }
    return entry?.fieldSprite || 'pewter_camper';
  }
  function swimmingTrainer(npc){
    return npc.kind==='swimmer'||npc.kind==='gym_swimmer_m_water';
  }
  function gymStudent(){
    const match=Journey.currentMatch(state);
    if(match&&!match.intro&&!match.final)return match;
  }
  function checkGymTrainers(o){
    const match=gymStudent();
    for(const n of [...trainerNpcs]){
      if(n.storyVisit||n.firstCatch||n.defeated||n.state==='retreating')continue;
      if((match && n.gym?.id!==match.id)||(!match&&n.gym))removeTrainerNpc(n.id);
    }
    const visitor=Opening.visitor(state);
    if(!match || (visitor&&!['fossil_maniac','chef'].includes(visitor)) || trainerNpcs.length){
      delete o.studentSince;
      return;
    }
    o.studentSince??=o.field;
    if(o.field-o.studentSince>=8 && gymVisitor(match,false))delete o.studentSince;
  }
  const Conditions=PokeEco.Conditions;
  let simulation=null,localForecast=null,clockBefore=null,changeBefore;
  const weatherSnapshot=Conditions.snapshot;
  const adjustments={'dev-temp':'tempC','dev-rain':'rainMm','dev-humidity':'humidity','dev-wind':'windKmh'};
  function updatePreviewClock(){
    if(!simulation)return;
    clockBefore=Conditions.snapshot(env,Conditions.clock);
    applySimulation();
  }
  function previewSeason(value){
    if(!value)return resetGrass?.();
    const preset=$('grass-preset');
    preset.value=value;
    preset.dispatchEvent(new Event('input'));
  }
  function applySimulation(){
    if(!simulation||!state.devMode)return;
    const {id,custom,at}=simulation;
    Object.assign(env,localForecast,clockBefore,Conditions.patch(id,env,custom,at));
    const preview=env.conditionPreview;
    $('dev-conditions-state').textContent='Preview · '+preview.label+' · '+env.time+' · '+env.season+' · '+env.tempC+' °C · '+env.rainMm+' mm · '+env.humidity+'% · '+env.windKmh+' km/h';
  }
  function clearSimulation(){
    if(simulation){
      Object.assign(env,localForecast,clockBefore,{weatherChangedAt:changeBefore});
      if(env.conditionPreview?.season)resetGrass?.();
      delete env.conditionPreview;
      lastWeatherSample=env.weather;
    }
    simulation=clockBefore=localForecast=null;
    $('dev-conditions-state').textContent='Local conditions';
    for(const key of Object.keys(adjustments))$(key).value='';
  }
  function resetSimulation(){
    clearSimulation();
    syncControlsFromEnv();recomputeAndRender();
  }
  function bindConditions(){
    const select=$('dev-climate');
    for(const [group,choices] of Object.entries(Conditions.groups)){
      const opt=document.createElement('optgroup');opt.label=group;
      for(const [id,[label]] of Object.entries(choices))opt.append(new Option(label,id));
      select.append(opt);
    }
    select.onchange=()=>{for(const k of Object.keys(adjustments))$(k).value=''};
    $('dev-weather-apply').onclick=()=>{
      if(!state.devMode)return;
      const custom={};
      for(const [k,field] of Object.entries(adjustments)){
        const input=$(k);
        if(!input.checkValidity())return input.reportValidity();
        if(input.value!=='')custom[field]=input.valueAsNumber;
      }
      if(!simulation){
        localForecast=weatherSnapshot(env);clockBefore=Conditions.snapshot(env,Conditions.clock);
        changeBefore=env.weatherChangedAt;
      }
      const lastSeason=env.conditionPreview?.season;
      simulation={id:select.value,custom,at:Date.now()};
      applySimulation();
      if(lastSeason!==env.conditionPreview.season)previewSeason(env.conditionPreview.season);
      syncControlsFromEnv();recomputeAndRender();
      if(simulation.id==='chorus')tickDawnChorus(Date.now(),true);
    };
    $('dev-weather-reset').onclick=resetSimulation;
  }
  function resetFieldPreview(){
    badgePreview=eventPreview=null;
    $('dev-badges').value=$('dev-event').value='';
    recomputeAndRender();
  }
  function localEvent(now){
    const current=state?.devMode&&eventPreview||state?.localPhenomenon;
    return Ecology.eventActive(current,env,now)?current:null;
  }
  function tickEcology(dt){
    if(!lastTableResult||!fieldReady||!Number.isFinite(env.lat)||!Number.isFinite(env.lon))return;
    eventCheck+=dt;eventClock+=dt;
    if(eventCheck<1)return;
    eventCheck=0;
    const now=Date.now();
    if(eventPreview?.until<=now)eventPreview=null;
    if(env.fieldEvent!==localEvent(now))recomputeAndRender();
    if(eventClock<60)return;
    eventClock=0;
    if(env.fieldEvent||eventPreview||badgePreview!=null||simulation||!$('ctrl-auto-spawn-map').checked)return;
    const next=Ecology.nextEvent(env,lastTableResult.rows,now,state.lastPhenomenonAt);
    if(next){
      state.localPhenomenon=next;
      state.lastPhenomenonAt=now;
      Storage.save(state);
      recomputeAndRender();
    }
  }
  // A contact nearby is free. Only charge for travel after placement succeeds.
  function nearbyContact(kind){
    return [...trainerNpcs,...pokeCenterMarkers.map(p=>p.data)].find(n=>
      n.kind===kind&&!n.leaving&&!n.defeated&&!n.helped&&n.state!=='retreating');
  }
  const VISIT_FEE=500;
  PokeEco.visitFee=kind=>kind==='caretaker'||nearbyContact(kind)?0:kind==='nurse_joy'?Progression.nurseFee(state):VISIT_FEE;
  PokeEco.nurseAvailability=()=>{
    if(state.opening.nurse||nearbyContact('nurse_joy'))return 'I’m already nearby. Tap me on the map to heal your team.';
    const wait=(state.visitUntil?.nurse_joy||0)-Date.now();
    return wait>0?'I’m on another call. Try again in '+Math.ceil(wait/60000)+' minutes.':'';
  };
  PokeEco.meetContact=function(kind,quotedFee){
    if(kind==='fossil_maniac')return false;
    if(kind==='caretaker' && state.contacts?.caretaker && state.friendshipIntroduced){
      if(!fieldReady||!walker||!map)return showToast('Choose a location first.');
      if(!nearbyContact(kind)){
        const pt=npcLandPoint(26,52), now=Date.now();
        if(!pt)return showToast('Find dry ground nearby before calling the Caretaker.');
        mountVisitor({id:'care_'+now,kind,spriteKey:kind,name:state.contacts[kind],
          lat:pt.lat,lon:pt.lon,visitWalk:0,expiresAt:now+600000});
        (state.visitUntil??={})[kind]=now+600000;
        Storage.save(state);
      }
      $('area-info-popup').hidden=true;
      return true;
    }
    if(kind!=='nurse_joy'||!state.contacts?.nurse_joy)return false;
    if(!fieldReady||!walker||!map)return showToast('Choose a location first.');
    const unavailable=PokeEco.nurseAvailability();
    if(unavailable)return showToast(unavailable);
    const fee=PokeEco.visitFee(kind);
    if(quotedFee!==fee)return showToast('Check the current price before booking.');
    if(state.pokedollars<fee)return showToast('No visit booked. You’ll need ₽'+fee.toLocaleString()+'.');
    if(!npcLandPoint(26,52))return showToast('Find dry ground nearby before calling the nurse.');
    // Store the visit with the debit. A reload must restore the same visit without a second charge.
    state.pokedollars-=fee;
    (state.visitUntil??={})[kind]=Date.now()+3*3600000;
    state.opening.nurse='paid';
    state.opening.nurse_joyName=state.contacts.nurse_joy;
    Storage.save(state);
    $('area-info-popup').hidden=true;
    showToast('Meet '+state.contacts.nurse_joy+' on the map.','partner');
    return true;
  };
  function init() {
    const quick=$('quick-motion');
    quick.checked=PokeEco.shortMotion=!!state.shortMotion;
    quick.onchange=()=>{PokeEco.shortMotion=state.shortMotion=quick.checked;Storage.save(state);};
    bindConditions();
    const badgeSelect=$('dev-badges'), eventSelect=$('dev-event');
    for(let i=0;i<=8;i++)badgeSelect.add(new Option(i+' badge'+(i===1?'':'s'),i));
    for(const [key,v] of Object.entries(Ecology.phenomena))eventSelect.add(new Option(v.name,key));
    $('dev-ecology-apply').onclick=()=>{
      if(!state.devMode)return;
      badgePreview=badgeSelect.value===''?null:Number(badgeSelect.value);
      eventPreview=null;
      recomputeAndRender();
      if(eventSelect.value){
        const sim={...env,fieldEvent:null};
        eventPreview=Ecology.rollEvent(sim,Ecology.computeSpawnTable(sim).rows,Date.now(),Math.random,eventSelect.value);
        if(!eventPreview)return showToast(eventSelect.value==='dragons'?'Simulate eight badges to preview dragons.':'No local outbreak candidates.');
        recomputeAndRender();
      }
      showToast('Wild encounters now use '+env.badges+' badges. League progress is unchanged.');
    };
    $('dev-ecology-reset').onclick=resetFieldPreview;
    resetGrass=PokeEco.Grass.bind(()=>{
      if(map && fieldReady && $('ctrl-map-tiles').value==='firered_osm'){
        GbaAssets.applyFireRedTexturesToMap(map,true);
        if(walker)GbaAssets.setFlowerPosition(map,walker.lat,walker.lon);
      }
    },()=>state.devMode,()=>fieldReady&&walker?{lat:walker.lat,lon:walker.lon,offset:env.utcOffsetSec}:null);

    if(navigator.getBattery)navigator.getBattery().then(battery=>{
      battery.addEventListener('chargingchange',()=>{
        env.deviceCharging=battery.charging;$('ctrl-charging').checked=battery.charging;
        recomputeAndRender();
      });
    }).catch(()=>{});
    document.addEventListener('click',event=>{
      const control=event.target.closest('button,[role="tab"]');
      if (!control || control.disabled || control.closest('#encounter-box,#fishing-minigame,#field-move-game,#map-window,.maplibregl-marker')) return;
      SoundFx?.playEffect('menu',.21);
    },true);
    // Align newly mounted indicators to the same document clock.
    document.addEventListener('animationstart',event=>{
      if(event.animationName!=='nav-notice')return;
      for(const a of event.target.getAnimations()){
        if(a.animationName==='nav-notice' && a.startTime!==0)a.startTime=0;
      }
    });
    refreshMissionProgress();
    PokeEco.onMissionEvent=queueMissionProgress;
    let refreshRewards=0;
    Storage.beforeSave = save => {
      if(save===state&&Opening.guided(save))return;
      queueMissionProgress(save);
      if(save===state && !refreshRewards)refreshRewards=requestAnimationFrame(()=>{
        refreshRewards=0;
        missionBoard.syncRewards();
      });
      if(save===state) PokeEco.FieldJobs.friendship(save,getLeadPartner());
      if(save===state && Progression.friendshipNews(save,getLeadPartner())) queueMicrotask(syncPokenavUnreadBadge);
      if (save === state && Progression.reportEvolutions(save,env)) queueMicrotask(syncPokenavUnreadBadge);
    };
    for (const id of ['enc-wild-sprite','enc-partner-back','oak-showcase-img','oak-starter-sprite','oak-portrait-img','oak-player-preview-img']) {
      $(id).addEventListener('load',e=>{e.target.classList.remove('waiting-for-sprite');alignFeet(e.target);});
    }
    applyFieldIcons();
    bindPockets();
    $('party-exp-share').onclick = () => {
      state.battleExpShare = state.battleExpShare === false;
      Storage.save(state);
      syncExpShare();
    };
    // Avoid broken-image placeholders when field sprites are temporarily offline.
    document.addEventListener('error', function (event) {
      const img = event.target;
      if (!(img instanceof HTMLImageElement) || !img.closest('#tab-storage,#area-info-popup,#btn-fab-pokenav,#tab-pokedex')) return;
      if (/^assets\/(pokemon|battle)\//.test(img.getAttribute('src'))) {
        img.onerror = null;
        img.src = GbaAssets.getItemIconUrl('poke_ball');
      }
    }, true);
    if ($('ctrl-mystery-pins')) $('ctrl-mystery-pins').checked = false;
    $('ctrl-tile-grid').checked = false;
    buildBiomeOptions();
    buildOsmCheckboxes();
    buildEditorStaticControls();
    syncControlsFromEnv();
    bindEvents();
    renderProfileUI();
    recomputeAndRender();
    renderEditorList();
    loadSpeciesIntoEditor(selectedEditorId);
    initWalkerAndMap();
    initUniversalBackObserver();
    initPhoneBack();
    applyDevModeUi();
    resumeField(true);
    // A short restart can skip reconciliation and the map clock may still be waiting on GPS.
    if(returnSummary.length)showReturnNote();
    onTrailOpen();
    const checkOffline=async()=>{trailReady=await checkTrailCache()};
    checkOffline();
    navigator.serviceWorker?.addEventListener('controllerchange',checkOffline);
    global.addEventListener('online',restoreTrail);
    global.addEventListener('offline',restoreTrail);
    // A visible hike can collect bends without requiring a tap. Never wake a hidden app.
    global.setInterval(async()=>{
      if(document.hidden||PokeEco.clock.paused||trailBusy||!state?.activeIdleSession?.trailId)return;
      const t=trailRecord();
      if(!t||t.phase!=='active'||Date.now()-t.saved<55000)return;
      try{
        const p=await Trail.fix();
        if(!document.hidden&&!trailBusy&&Trail.distance(p,t.last)>Math.max(20,t.last.accuracy+p.accuracy)){
          const next=await Trail.change(t,'save',p);
          trailStatus=next.notice||'Checkpoint saved.';
        }
      }catch{/* A manual save reports failed fixes. Quiet retries keep the last good point. */}
    },60000);
    $('trail-discard').onclick=async()=>{
      if(trailBusy||!await askGame('Discard this hike and all of its progress?'))return;
      const id=Trail.session(state)?.trailId;
      if(!id)return;
      const previous=Trail.session(state);
      state.savedTrail=state.activeIdleSession=null;
      if(!Storage.save(state)){state.savedTrail=previous;return showToast('Unable to clear your saved hike.')}
      Trail.remove(id);syncIdleLockOverlay();
    };
    // Mail can arrive while GPS is waiting, without a running map loop.
    setInterval(deliverReadyMail,500);
    $('return-close').onclick=()=>{
      // This is a receipt. Items and money were already credited during reconciliation.
      delete state.awayReceipts;
      returnSummary=[];
      Storage.save(state);
      $('return-note').close();
    };
    $('return-note').onclose=()=>{ $('return-note').hidden=true; };

    // Auto-detect device battery charging state if browser supports it
    WorldApi.detectDeviceCharging().then(function (bat) {
      if (bat.supported) {
        env.deviceCharging = bat.charging;
        env.batteryInfo = (bat.charging ? 'Charging' : 'On Battery') + ' (' + bat.level + '%)';
        $('ctrl-charging').checked = env.deviceCharging;
        recomputeAndRender();
      } else {
        env.batteryInfo = 'Manual toggle (Battery API unavailable)';
      }
    });

    setStatus(
      'V0.3.6 Ready — 15 Biomes, 44 OSM Tags, 15 Editable Species Traits, Open-Meteo + Air Quality + Calendar + Device signals.'
    );
  }

  function buildBiomeOptions() {
    const sel = $('ctrl-biome');
    sel.innerHTML = '';
    Object.keys(Ecology.BIOME_META).forEach(function (k) {
      const b = Ecology.BIOME_META[k];
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = b.name + ' (' + b.osmHint + ')';
      sel.appendChild(opt);
    });
  }

  function buildOsmCheckboxes() {
    const box = $('osm-checkboxes');
    box.innerHTML = '';
    Ecology.OSM_HOOK_DEFINITIONS.forEach(function (def) {
      const label = document.createElement('label');
      label.setAttribute('data-filter', (def.id + ' ' + def.osm + ' ' + def.desc).toLowerCase());
      label.innerHTML =
        '<input type="checkbox" value="' + def.id + '" />' +
        '<span><code class="mono">' + escapeHtml(def.osm) + '</code> — ' + escapeHtml(def.desc) + '</span>';
      label.querySelector('input').addEventListener('change', applyManualControls);
      box.appendChild(label);
    });
  }

  function buildEditorStaticControls() {
    // Escape behavior dropdown
    const escSel = $('ed-escape');
    escSel.innerHTML = '';
    Ecology.ESCAPE_BEHAVIOR_DEFINITIONS.forEach(function (d) {
      const opt = document.createElement('option');
      opt.value = d.id;
      opt.textContent = d.label;
      escSel.appendChild(opt);
    });

    // Special traits checkboxes
    const trBox = $('ed-traits');
    trBox.innerHTML = '';
    Ecology.TRAIT_DEFINITIONS.forEach(function (tr) {
      const label = document.createElement('label');
      label.innerHTML =
        '<input type="checkbox" value="' + tr.id + '" />' +
        '<span><strong>' + escapeHtml(tr.label) + '</strong> — ' + escapeHtml(tr.desc) + '</span>';
      label.querySelector('input').addEventListener('change', saveEditorChanges);
      trBox.appendChild(label);
    });

    // All 15 Biomes checkboxes
    const biomeBox = $('ed-biomes');
    biomeBox.innerHTML = '';
    Object.keys(Ecology.BIOME_META).forEach(function (k) {
      const b = Ecology.BIOME_META[k];
      const label = document.createElement('label');
      label.innerHTML = '<input type="checkbox" value="' + k + '" /> <span>' + escapeHtml(b.name) + '</span>';
      label.querySelector('input').addEventListener('change', saveEditorChanges);
      biomeBox.appendChild(label);
    });

    // All 44 OSM tags checkboxes
    const osmBox = $('ed-osm');
    osmBox.innerHTML = '';
    Ecology.OSM_HOOK_DEFINITIONS.forEach(function (def) {
      const label = document.createElement('label');
      label.setAttribute('data-filter', (def.id + ' ' + def.osm + ' ' + def.desc).toLowerCase());
      label.innerHTML =
        '<input type="checkbox" value="' + def.id + '" />' +
        '<span><code class="mono">' + escapeHtml(def.osm) + '</code> — ' + escapeHtml(def.desc) + '</span>';
      label.querySelector('input').addEventListener('change', saveEditorChanges);
      osmBox.appendChild(label);
    });
  }

  function filterCheckboxContainer(containerId, query) {
    const q = (query || '').trim().toLowerCase();
    $(containerId).querySelectorAll('label').forEach(function (lbl) {
      const hay = lbl.getAttribute('data-filter') || '';
      lbl.style.display = (!q || hay.indexOf(q) !== -1) ? '' : 'none';
    });
  }

  function syncControlsFromEnv() {
    $('ctrl-biome').value = env.biome;
    $('ctrl-weather').value = env.weather;
    $('ctrl-time').value = env.time;
    $('ctrl-moon').value = env.moon;
    $('ctrl-temp').value = env.tempC;
    $('ctrl-humidity').value = env.humidity;
    $('ctrl-elevation').value = env.elevationM;
    $('ctrl-season').value = env.season;
    $('ctrl-movement').value = env.movement;
    $('ctrl-near-water').checked = !!env.nearWater;
    $('ctrl-thunderstorm').checked = !!env.thunderstorm;
    $('ctrl-uncharted').checked = !!env.uncharted;
    $('ctrl-incense').checked = !!env.incense;
    $('ctrl-charging').checked = !!env.deviceCharging;
    $('ctrl-birthday').checked = !!env.birthdayActive;
    $('ctrl-anniversary').checked = !!env.anniversaryActive;

    $('ctrl-uv').value = env.uvIndex;
    $('ctrl-snow-depth').value = env.snowDepthM;
    $('ctrl-rain-mm').value = env.rainMm;
    $('ctrl-gusts').value = env.windGustKmh;
    $('ctrl-cloud').value = env.cloudCoverPct;
    $('ctrl-soil').value = env.soilMoisture;
    $('ctrl-pollen').value = env.pollen;
    $('ctrl-pm10').value = env.pm10;
    $('ctrl-astro').value = env.astroEvent || '';

    $('osm-checkboxes').querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
      cb.checked = env.osmTags.indexOf(cb.value) !== -1;
    });
  }

  // Both conversations and the opening sequence share a single cancellable text reveal.
  const dialogue = new WeakMap();
  function say(el, text, done) {
    const old = dialogue.get(el);
    if (old) clearTimeout(old.timer);
    const oak = el.id === 'oak-dialogue-text';
    const chars = Array.from(text);
    const reducedMotion = state.reduceMotion||global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cursor = 0;
    const line = { timer: 0, finish() {
      if (dialogue.get(el) !== line) return;
      clearTimeout(line.timer);
      dialogue.delete(el);
      el.textContent = text;
      if(careScene && text.includes('♥')){
        const [before,after]=text.split('♥');
        const icon=document.createElement('span');
        icon.innerHTML=fieldIndicator('heart',18);
        el.replaceChildren(before,icon,after);
      }
      if (done) done();
    }};
    el.setAttribute('aria-label', text);
    dialogue.set(el, line);
    function tick() {
      if (cursor >= chars.length || reducedMotion) return line.finish();
      el.textContent = chars.slice(0, ++cursor).join('');
      line.timer = setTimeout(tick, oak ? /[.!?…]/.test(chars[cursor-1]) ? 330 : 43 : 22);
    }
    el.textContent = '';
    if (oak && oakIntroState.step===0 && !reducedMotion) line.timer=setTimeout(tick,2300);
    else tick();
  }

  function reveal(el) {
    const line = dialogue.get(el);
    if (!line) return false;
    line.finish();
    return true;
  }

  const inboxUI = PokeEco.createInbox({
    evolutionOptions:mon=>Ecology.getEvolutionOptions(mon,state.bag,env), itemIconImg,
    getState: () => state, getEnvironment:()=>env, getRows: () => lastTableResult?.rows || [], getPartner: getLeadPartner,
    trainerFrame: renderTrainerFrame, updateBadge: syncPokenavUnreadBadge, showToast,
    refreshProfile() {
      renderProfileUI();
      if (activeTab === 'storage' || activeTab === 'bag') renderStorage();
    },
    showMission(id) { switchPokenavTab('missions'); missionBoard.focus(id); },
    showIdle(mode) { switchPokenavTab('idle'); renderPokenavIdleModes(mode); },
    showContacts() {
      if (dexDiscoveryTimerId) clearTimeout(dexDiscoveryTimerId);
      dexReturnTab = null;
      $('dex-detail-modal').hidden = true;
      switchTab('play');
      togglePokenavPopup('inbox');
    },
    openMoves(uid) {
      const mon=[...state.party,...state.box].find(p=>p.uid===uid);
      if(!mon||activeBattle||isCatchScreenActive())return;
      inboxUI.close();
      closeDrawers();
      switchTab('storage');
      openStorageMonModal(mon,state.party.includes(mon));
      selectMemberPage(1);
      $('move-editor').scrollIntoView({block:'center'});
    },
    openEvolution(uid) {
      const mon = [...state.party,...state.box].find(m => m.uid===uid);
      if (!mon || activeBattle || !Ecology.getEvolutionOptions(mon,state.bag,env).some(o=>o.ready)) {
        showToast('This evolution is no longer available.');
        return;
      }
      inboxUI.close();
      closeDrawers();
      switchTab('storage');
      openStorageMonModal(mon,state.party.includes(mon));
      const target = $('st-modal-actions').querySelector('[data-evolve]');
      target?.scrollIntoView({block:'center'});
    },
  });
  const missionBoard=PokeEco.createMissionBoard({
    getState:()=>state, itemIconImg, openMaterials:inboxUI.openMaterials,
    showOffer(role){switchPokenavTab('inbox');inboxUI.open(role,null,false)},
    updateBadge:syncPokenavUnreadBadge, refreshProfile:renderProfileUI, meet:meetLeagueTrainer, badgeEarned:()=>{if(map&&walker)recomputeAndRender()}
  });

  function talk(el, pages, done) {
    clearTimeout(dialogue.get(el)?.timer);
    dialogue.delete(el);
    let index = 0;
    function advance() {
      if (reveal(el) || index === pages.length) return;
      const page = pages[index++];
      say(el, page, () => {
        if (index === pages.length && done) done();
      });
    }
    el.onclick = advance;
    advance();
  }

  const services = {
    nurse_joy: ['Nurse Joy', 'Let me guess. Long walk? Bring everyone over and I’ll get those tired little feet moving again.', 'Check party', openPokeCenterModal],
    fossil_maniac: ['Fossil Maniac', 'See these little ridges? That’s how you spot a shell in the rock. Have you got a fossil I could look at?', 'Show fossils', openFossilManiacModal],
    chef: ['Traveling Chef', 'Just in time! My pan’s hot. Got any berries we can turn into a treat?', 'See recipes', openChefModal],
    caretaker: ['Traveling Caretaker', 'I’ve got a sunny patch of grass and a spare day. Would one of your friends like to stay with me?', 'See care options', openCaretakerModal]
  };

  function showDexProgress(box) {
    box.replaceChildren();
    function row(text) {
      const el = document.createElement('strong');
      el.textContent = text;
      box.appendChild(el);
    }
    row(Progression.nextUnlock(state));
    if (Opening.guided(state))row('Catch Pidgey to unlock Potions, Revives and Elixirs.');
    // Research progress lives here. Trainer and rod objectives live in Missions.

  }


  // Selection is transient. Rebuilding a panel must not change the tab the player chose.
  let teamPage=0, selling=false, selectedMember=null, memberPage=0;
  function tabSelection(id,index){
    Array.from($(id).children).forEach((btn,i)=>btn.setAttribute('aria-pressed',String(index===i)));
  }
  function bindSelection(id,choose){
    Array.from($(id).children).forEach((btn,i)=>btn.onclick=()=>choose(i));
  }
  function showTeam(page){
    const eggs=!!state.eggs?.length;
    const box=state.box.length>0 || state.party.length>1 || state.stats.totalCatches>0 || !!state.opening?.partyTip;
    $('team-tabs').children[1].hidden=!box;
    $('team-tabs').children[2].hidden=!eggs;
    teamPage=(!eggs&&page===2)||(!box&&page===1)?0:page;
    tabSelection('team-tabs',teamPage);
    $('party-drop-panel').hidden=teamPage!==0;
    $('box-drop-panel').hidden=teamPage!==1;
    $('storage-eggs-panel').hidden=teamPage!==2;
    const dist=state.distance?.eggDistanceRemainderMeters||0;
    $('egg-walk').textContent=Math.floor(dist)+' / 100 m walked · Every 100 m takes 5 minutes off hatch time.';
  }
  function openSettings(show){
    $('settings-home').hidden=!show;
    $('view-tabs').hidden=show;
    $('settings-back').hidden=!show;
    $('drawer-title').textContent=show?'SETTINGS':'MENU';
    $('play-tools-drawer').scrollTop=0;
    if(show)renderNotificationHistory();
  }
  function backToMenu(){
    const dev=['ecology','editor'].includes(activeTab);
    if(tabBackStack.length>1)return handleUniversalBack();
    switchTab('play');
    $('play-tools-drawer').hidden=false;
    openSettings(dev);
    syncUniversalBackButton();
  }
  function selectMemberPage(i){
    memberPage=i;
    tabSelection('member-tabs',i);
    $('storage-mon-modal').dataset.page=i;
    $('member-scroll').scrollTop=0;
  }
  function bindInterface(){
    $('btn-settings').onclick=()=>openSettings(true);
    $('settings-back').onclick=()=>openSettings(false);
    $('page-back').onclick=backToMenu;
    $('member-back').onclick=handleUniversalBack;
    const summary=$('storage-mon-modal');
    function browse(direction){
      const list=state.party.includes(selectedMember)?state.party:state.box;
      const i=list.indexOf(selectedMember);
      if(i<0||list.length<2||summary.hidden)return;
      const page=memberPage;
      openStorageMonModal(list[(i+direction+list.length)%list.length],list===state.party);
      selectMemberPage(page);
    }
    $('member-prev').onclick=()=>browse(-1);
    $('member-next').onclick=()=>browse(1);
    let touch;
    summary.addEventListener('pointerdown',e=>{
      touch=e.isPrimary&&e.button===0&&!e.target.closest('button,select,input,textarea,a,#move-editor,[draggable=true]')?
        {id:e.pointerId,x:e.clientX,y:e.clientY}:null;
    });
    summary.addEventListener('pointercancel',()=>{touch=null});
    summary.addEventListener('pointerup',e=>{
      const start=touch;touch=null;
      if(!start||start.id!==e.pointerId)return;
      const dx=e.clientX-start.x,dy=e.clientY-start.y;
      if(Math.abs(dx)>Math.max(45,Math.abs(dy)*1.7))browse(dx<0?1:-1);
    });
    $('order-back').onclick=handleUniversalBack;
    $('wild-default').onchange=e=>{
      state.wildDefault=e.target.value;
      Storage.save(state);
    };
    $('reduce-motion').onchange=e=>{
      state.reduceMotion=e.target.checked;
      document.body.classList.toggle('eco-still',state.reduceMotion);
      Storage.save(state);
    };
    bindSelection('team-tabs',i=>{
      if(i!==1 && boxTransferMode)endTransfer();
      showTeam(i);
    });
    bindSelection('shop-tabs',i=>{selling=!!i;renderMart()});
    bindSelection('member-tabs',selectMemberPage);
    bindSelection('entry-tabs',i=>{
      tabSelection('entry-tabs',i);
      $('dex-detail-modal').dataset.page=i;
      $('dex-detail-modal').querySelector('.dex-detail-card').scrollTop=0;
    });
    $('auto-switch').onchange=e=>{
      state.allowAiSwitch=e.target.checked;
      Storage.save(state);
    };
    setInterval(updateEffects,1000);
  }
  function updateEffects(){
    const box=$('field-effects');
    if(!state?.started||Opening.guided(state)||activeTab!=='play'||!fieldReady||activeEncounter||activeBattle||isAnyUiOverlayOpen()||getTopOpenBackModalId()){
      box.hidden=true;return;
    }
    const now=Date.now(),combo=state.catchCombo;
    const gps=!state.devMode&&walker&&(!walker.gpsActive?'GPS off':poorFix?'Weak GPS':'');
    const entries=[['calm','Calm',state.calmSpawnUntil],['repel','Repel',state.repelUntil],['honey_lure','Honey Lure',state.lureUntil],
      [env.activeAttraction?.itemId,env.activeAttraction?.name||'Bait',env.activeAttraction?.expiresAt]].filter(e=>e[2]>now);
    const name=combo?.count>1&&Data.SPECIES_BY_ID[combo.activeSpeciesId]?.name;
    const signature=JSON.stringify([entries,name,combo?.count,gps]);
    box.hidden=!entries.length&&!name&&!gps;
    function updateCountdown(el){
      const seconds=Math.max(0,Math.ceil((state.calmSpawnUntil-now)/1000));
      el.textContent='Calm '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    }
    if(signature===box.dataset.signature){
      const timer=box.querySelector('.calm-countdown');
      if(timer)updateCountdown(timer);
      return;
    }
    box.dataset.signature=signature;
    box.replaceChildren();
    for(const [key,title,until] of entries){
      const b=document.createElement('button');
      b.title=title;b.type='button';b.setAttribute('aria-label',title+' time remaining');
      if(Data.ITEMS[key])b.innerHTML=itemIconImg(key,24);
      else b.textContent=title;
      b.onclick=()=>showToast(title+' · '+Math.max(0,Math.ceil((until-Date.now())/60000))+' min left');
      if(key==='calm'){
        b.className='calm-countdown';
        updateCountdown(b);
        b.onclick=()=>showToast('Calm surroundings · More Pokémon can appear, and they arrive sooner.');
      }
      box.append(b);
    }
    if(gps){
      const b=document.createElement('button');b.textContent=gps;
      b.onclick=()=>{$('play-tools-drawer').hidden=false;openSettings(true);$('btn-live-gps').closest('details').open=true;};
      box.append(b);
    }
    if(name){
      const b=document.createElement('button');b.textContent=name+' ×'+combo.count;
      b.onclick=()=>togglePokenavPopup('radar');box.append(b);
    }
  }

  function bindEvents() {
    bindInterface();
    const actions=$('partner-actions');
    actions.addEventListener('click',e=>{
      if(e.target===actions)handleUniversalBack();
    });
    $('partner-interact').addEventListener('click',()=>{
      actions.hidden=true;
      syncUniversalBackButton();
      handlePartnerClick();
    });
    $('partner-battle').onclick=()=>{
      actions.hidden=true;
      syncUniversalBackButton();
      toggleFieldBattle(getLeadPartner());
    };
    $('partner-play').onclick=()=>{
      actions.hidden=true;
      const mon=getLeadPartner(),owner=state;
      if(!mon||state.activeIdleSession||(!state.friendshipIntroduced&&!state.devMode))return;
      const current=()=>owner===state&&mon===getLeadPartner();
      const portions=()=>{
        const d=ensureTodayDaily();
        return [3-(d.partnerBerries??d.partnerTreatsUsed??0),3-(d.partnerPoffins||0)];
      };
      if(!map||encounterScene.active||![partnerLon,partnerLat].every(Number.isFinite))return;
      PokeEco.Playground.open({
        map,scene:encounterScene,biome:env.biome,point:[partnerLon,partnerLat],marker:partnerMarker,
        trainer:mapMarker,asleep:partnerState==='sleep',heading:worldHeadingToScreenHeading(partnerLat,partnerLon,partnerHeadingRad),
        sleep(value){
          if(!current())return;
          partnerState=value?'sleep':'idle';
          partnerAnimStartedAt=partnerStateChangedAt=Date.now();
        },
        owner:state,refresh:renderProfileUI,place:env.areaName||env.biome,field:playField(mon),toys:(state.souvenirs||[]).map(s=>({name:s.name,
          icon:GbaAssets.getItemIconUrl(Keepsakes.icon(s))||GbaAssets.getItemIconUrl('pearl')})),
        fieldId:mon.speciesId===351?(Data.weatherSpecies(351,env).fieldId||351):mon.speciesId,valid:current,
        mon,name:mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name,night:env.time==='night',
        cry:pitch=>SoundFx?.playCry(mon.speciesId,{volume:.32,pitch}),
        save(){if(current())Storage.save(state)},
        feed:id=>current()&&(mon.friendship??70)<255&&Ecology.feedPartner(state,mon,id,ensureTodayDaily()),
        remaining(){
          if(!state.friendshipIntroduced)return 'Meet the Caretaker to offer treats.';
          if(mon.friendship>=255)return 'Your partner is already at maximum friendship.';
          const [b,p]=portions();return b+' berries and '+p+' Poffins left today';
        },
        food(){
          const [b,p]=portions();
          return Ecology.partnerTreats.filter(id=>state.bag[id]>0).map(id=>({
            id,label:Data.ITEMS[id].name,qty:state.bag[id],icon:GbaAssets.getItemIconUrl(id),
            available:state.friendshipIntroduced&&(mon.friendship??70)<255&&(id==='poffin'?p:b)>0
          }));
        },
        close(){fieldReturnGrace=Date.now()+1800;syncUniversalBackButton();syncPhoneBack()}
      });
      syncUniversalBackButton();syncPhoneBack();
    };
    $('partner-switch').addEventListener('click',()=>{
      actions.hidden=true;
      syncUniversalBackButton();
      const current=getLeadPartner();
      const list=[...state.party,...state.box].filter(m=>m!==current);
      if(!list.length)return;
      const dialog=$('storage-choice'),options=$('choice-options');
      storageChoice('Switch Partner',[]);
      const search=document.createElement('input');
      search.type='search';search.placeholder='Search by name or species';
      search.className='partner-search';
      options.before(search);
      dialog.addEventListener('close',()=>search.remove(),{once:true});
      function page(offset=0){
        const text=search.value.trim().toLowerCase();
        const found=list.filter(m=>(Data.SPECIES_BY_ID[m.speciesId].name+' '+(m.nickname||'')).toLowerCase().includes(text));
        options.replaceChildren();
        function add(text,fn){
          const b=document.createElement('button');b.type='button';b.textContent=text;
          b.onclick=fn;options.append(b);return b;
        }
        if(offset)add('← Previous',()=>page(offset-12));
        if(offset+12<found.length)add('More partners →',()=>page(offset+12));
        if(!found.length)options.textContent='No partners found.';
        for(const m of found.slice(offset,offset+12)){
          Combat.ensureCombatState(m);
          const b=add((m.nickname||Data.SPECIES_BY_ID[m.speciesId].name)+' · Lv. '+m.level+
            ' · '+(state.party.includes(m)?'Party':'Storage')+' · '+m.hp+'/'+m.maxHp+' HP',()=>{
              if(!dialog.open)return;
              dialog.close();setWalkingPartner(m);
            });
          const img=new Image();img.alt='';img.src=Data.getFallbackSpriteUrl(m.speciesId,m.shiny,m.form);
          b.prepend(img);
        }
        dialog.scrollTop=0;
      }
      search.oninput=()=>page();page();
    });
    $('partner-flash').addEventListener('click',()=>{
      actions.hidden=true;
      syncUniversalBackButton();
      if(partnerCanFlash())handleFieldFlash(false);
    });
    function attachClear(input,select){
      const clear=document.createElement('button');
      clear.type='button';clear.textContent='Clear filters';clear.className='clear-search';
      const update=()=>{clear.hidden=!(input.value||select?.value);};
      input.after(clear);update();
      input.addEventListener('input',update);select?.addEventListener('change',update);
      clear.onclick=()=>{if(select)select.value='';input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));update();input.focus();};
    }
    attachClear($('oak-search'));
    const generations = new Set(Data.SPECIES_LIST.map(sp => PokeEco.FieldRules.generationOf(sp.id)));
    document.querySelectorAll('select[data-generation]').forEach(select => {
      if(!['stars-generation','box-generation'].includes(select.id)){
        const input=$(select.id.replace('generation','search'));
        if(input)attachClear(input,select);
      }
      const stars = select.id === 'stars-generation';
      const availableGenerations = stars
        ? new Set(PokeEco.FieldRules.sites.map(site=>PokeEco.FieldRules.generationOf(site.id))) : generations;
      select.add(new Option(stars ? 'Search places or Pokémon' : 'All generations', ''));
      if (stars) select.add(new Option('Browse all stars','all'));
      ['Kanto','Johto','Hoenn','Sinnoh','Unova','Kalos','Alola','Galar','Paldea'].forEach((name,i) => {
        const available = availableGenerations.has(i+1);
        if (!available && i >= 3) return;
        const option = new Option('Gen ' + (i+1) + ' · ' + name + (available ? '' : ' (soon)'), i+1);
        option.disabled = !available;
        select.add(option);
      });
    });
    $('stars-generation').onchange = () => {
      placeRequest++;
      $('input-place').value = '';
      showLandmarks('');
    };
    $('dex-generation').onchange = renderPokedex;
    $('editor-generation').onchange = renderEditorList;
    $('spawn-generation').onchange = renderSpawnTable;
    $('dev-species-generation').onchange = filterSpawns;
    bindMusicPlayer();
    $('btn-trainer-decline').onclick = handleUniversalBack;
    $('oak-dialogue-text').onclick = () => {
      if(reveal($('oak-dialogue-text'))) return;
      if(!$('btn-oak-next').hidden) advanceOakIntroStep();
    };
    document.querySelectorAll('#view-tabs .tab-btn[data-tab], #dev-tabs .tab-btn[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const t = btn.getAttribute('data-tab');
        if (t) switchTab(t);
      });
    });

    // Setup, Professor Oak Interactive Intro & Profile
    $('btn-oak-next').onclick = $('oak-dialogue-text').onclick;
    const resizeIntro = () => {
      const panel=$('setup-panel'), viewport=window.visualViewport;
      panel.style.height=(viewport?.height || innerHeight)+'px';
      panel.style.top=(viewport?.offsetTop || 0)+'px';
      panel.classList.toggle('compact-intro',(viewport?.height || innerHeight)<540);
    };
    resizeIntro();
    window.visualViewport?.addEventListener('resize',resizeIntro);
    window.visualViewport?.addEventListener('scroll',resizeIntro);
    window.addEventListener('resize',resizeIntro);
    const detail=$('dex-detail-modal');
    const blockBehindEntry=event=>{
      if(!detail.hidden && !detail.contains(event.target) && event.cancelable) event.preventDefault();
    };
    new MutationObserver(()=>{
      for(const type of ['wheel','touchmove']){
        if(detail.hidden)document.removeEventListener(type,blockBehindEntry);
        else document.addEventListener(type,blockBehindEntry,{passive:false});
      }
    }).observe(detail,{attributes:true,attributeFilter:['hidden']});
    if ($('btn-oak-identity-next')) $('btn-oak-identity-next').addEventListener('click', advanceOakIntroStep);
    if ($('btn-oak-confirm-starter')) $('btn-oak-confirm-starter').addEventListener('click', confirmOakStarterChoice);
    if ($('btn-oak-replay-close')) {
      $('btn-oak-replay-close').addEventListener('click', function () {
        closeOakIntroOverlay();
      });
    }
    if ($('oak-pick-boy')) $('oak-pick-boy').addEventListener('click', function () { selectOakGender('boy'); });
    if ($('oak-pick-girl')) $('oak-pick-girl').addEventListener('click', function () { selectOakGender('girl'); });
    if ($('setup-username')) {
      $('setup-username').addEventListener('input', syncOakIdentityValidation);
      $('setup-username').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          if ($('btn-oak-identity-next') && !$('btn-oak-identity-next').disabled) advanceOakIntroStep();
        }
      });
    }
    if ($('oak-bday-month')) $('oak-bday-month').addEventListener('change', syncOakIdentityValidation);
    if ($('oak-bday-day')) $('oak-bday-day').addEventListener('change', syncOakIdentityValidation);
    if ($('btn-dev-oak-intro')) {
      $('btn-dev-oak-intro').addEventListener('click', function () {
        if ($('play-tools-drawer')) $('play-tools-drawer').hidden = true;
        startOakIntro(true);
      });
    }
    if ($('btn-toggle-gender')) {
      $('btn-toggle-gender').addEventListener('click', function () {
        if (!state.devMode) return;
        state.gender = state.gender === 'girl' ? 'boy' : 'girl';
        Storage.save(state);
        renderProfileUI();
        updateRedSpriteDom(Date.now());
        showToast('Switched Trainer sprite to ' + (state.gender === 'girl' ? 'Girl (Leaf)' : 'Boy (Red)') + '!');
      });
    }
    $('btn-setup-import').addEventListener('click', function () { $('file-import-save').click(); });
    $('btn-rename-trainer').addEventListener('click', handleRenameTrainer);
    $('btn-set-birthday').addEventListener('click', handleSetBirthday);
    $('btn-export-save').addEventListener('click', function () {
      Storage.exportJson(state);
      setStatus('Exported local save backup (.json).');
    });
    $('btn-import-save').addEventListener('click', function () { $('file-import-save').click(); });
    $('file-import-save').addEventListener('change', handleImportFile);
    $('btn-reset-save').addEventListener('click', handleResetSave);
    $('btn-restock-test').addEventListener('click', handleTestRestock);

    // Core & Extra Ecology manual controls
    [
      'ctrl-biome', 'ctrl-weather', 'ctrl-time', 'ctrl-moon',
      'ctrl-temp', 'ctrl-humidity', 'ctrl-elevation', 'ctrl-season', 'ctrl-movement',
      'ctrl-near-water', 'ctrl-thunderstorm', 'ctrl-uncharted', 'ctrl-incense', 'ctrl-charging', 'ctrl-birthday', 'ctrl-anniversary',
      'ctrl-uv', 'ctrl-snow-depth', 'ctrl-rain-mm', 'ctrl-gusts', 'ctrl-cloud',
      'ctrl-soil', 'ctrl-pollen', 'ctrl-pm10', 'ctrl-astro'
    ].forEach(function (id) {
      $(id).addEventListener('change', applyManualControls);
    });

    $('osm-filter').addEventListener('input', function () {
      filterCheckboxContainer('osm-checkboxes', $('osm-filter').value);
    });
    $('btn-clear-osm').addEventListener('click', function () {
      $('osm-checkboxes').querySelectorAll('input[type="checkbox"]').forEach(function (cb) { cb.checked = false; });
      applyManualControls();
    });

    $('btn-reset-now').addEventListener('click', function () {
      if(simulation)resetSimulation();
      const now = new Date();
      const moon = WorldApi.getMoonPhase(now);
      env.time = WorldApi.getTimeOfDay(now, env.sunrise, env.sunset);
      env.moon = moon.id;
      env.moonName = moon.name;
      env.moonWindowLabel = moon.windowLabel || '';
      env.moonIlluminationPct = moon.illuminationPct;
      env.season = WorldApi.getSeason(now, env.lat);
      env.astroEvent = WorldApi.getAstronomicalEvent(now, env.lat, env.lon, env.utcOffsetSec);
      env.birthdayActive = WorldApi.isPlayerBirthday(state.birthday, now);
      WorldApi.detectDeviceCharging().then(function (bat) {
        if (bat.supported) {
          env.deviceCharging = bat.charging;
          env.batteryInfo = (bat.charging ? 'Charging' : 'On Battery') + ' (' + bat.level + '%)';
        }
        syncControlsFromEnv();
        recomputeAndRender();
        setStatus('Synced Clock, Moon (' + moon.name + '), Season (' + env.season + '), Solstice/Equinox & Battery state.');
      });
    });

    $('btn-live-gps').addEventListener('click', toggleLiveGps);
    $('btn-relock-gps').addEventListener('click', function () {
      if (!walker) return;
      // The fresh gps-initial callback refreshes weather and habitat at the new fix.
      walker.startLiveGps();
      $('btn-live-gps').textContent = 'Stop GPS';
      showToast('Refreshing location and area…');
    });
    $('btn-toggle-tilt').addEventListener('click', function () {
      camConfig.tilt25d = !camConfig.tilt25d;
      const ps = $('tab-play');
      if (ps) ps.classList.toggle('view-25d', camConfig.tilt25d);
      $('btn-toggle-tilt').textContent = camConfig.tilt25d ? '2.5D: ON' : '2.5D: OFF';
      $('btn-toggle-tilt').classList.toggle('primary-btn', camConfig.tilt25d);
      applyCameraPerspective(true);
    });
    if ($('btn-toggle-cam-lock')) {
      $('btn-toggle-cam-lock').addEventListener('click', function () {
        camConfig.locked = !camConfig.locked;
        updateCameraLockState(true);
      });
    }
    if ($('btn-toggle-pixel-map')) {
      $('btn-toggle-pixel-map').addEventListener('click', function () {
        camConfig.pixelMap = !camConfig.pixelMap;
        applyPixelMapFilter();
      });
    }
    $('btn-toggle-terrain').onclick = () => {
      const enabled = camConfig.terrain3d = !camConfig.terrain3d;
      const button = $('btn-toggle-terrain');
      button.textContent = enabled ? '3D Hills: ON' : '3D Hills: OFF';
      button.setAttribute('aria-pressed', String(enabled));
      button.classList.toggle('primary-btn', enabled);
      setMapTileLayer($('ctrl-map-tiles')?.value || 'firered_osm');
    };
    if ($('btn-trigger-pickup')) {
      $('btn-trigger-pickup').addEventListener('click', function () { startPartnerSouvenirPickup(true); });
    }
    if(PokeEco.Kanto.unlocks[6].enabled && PokeEco.Flight){
      flight=PokeEco.Flight.create({
        state:()=>state,position:()=>walker,map:()=>map,partner:getLeadPartner,env:()=>env,
        marker:createGlMarker,
        beginVisit:beginFlightVisit,endVisit:endFlightVisit,
        visitBusy:()=>isAnyUiOverlayOpen()||!!(encounterScene.active||activeEncounter||activeBattle||fieldMoves.active||nestScene.active||fieldDuel||partnerPickupAnim||getTopOpenBackModalId()||document.querySelector('dialog[open]')),
        water:(lat,lon)=>npcWater({lat,lon}),
        terrain(lat,lon){
          const features=map.queryRenderedFeatures(map.project([lon,lat]));
          const tags=features.map(f=>[f.layer.id,f.properties?.class,f.properties?.subclass].join(' ')).join(' ');
          for(const [pattern,name] of [[/ocean|sea_water/,'saltwater'],[/forest|wood/,'forest'],[/park|garden/,'park'],[/beach/,'beach'],
            [/wetland/,'wetland'],[/farm/,'farmland'],[/industrial/,'industrial'],[/building|residential|commercial/,'city']]){
            if(pattern.test(tags))return name;
          }
          return 'grassland';
        },
        available:()=>!!(map&&fieldReady&&walker&&state?.started&&(state.devMode||!Opening.guided(state))&&!isAnyUiOverlayOpen()&&
          !fishingSession&&!careScene&&!encounterScene.active&&!activeEncounter&&!activeBattle&&!fieldDuel&&!partnerPickupAnim),
        busy:()=>!!(activeEncounter||activeBattle||encounterLocked||encounterScene.active||isCatchScreenActive()||document.querySelector('dialog[open]')),
        use:(mon,done)=>playHmCutIn('fly','Fly',done,mon),
        restore(){updateMapBoundsAround(walker.lat,walker.lon,true);fieldReturnGrace=Date.now()+2000;updateSpriteDepthSorting()},
        notice:showToast,encounter:enc=>startSpecialEncounter(enc,enc.airborne?'A wild Pokémon flies alongside you!':'A wild Pokémon appeared!')
      });
      $('btn-trigger-flight')?.addEventListener('click',()=>{
        if(!state.devMode)return;
        closeDrawers();
        switchTab('play');
        flight.requestCloud();
      });
    }
    if ($('btn-trigger-migration')) {
      $('btn-trigger-migration').addEventListener('click', function () { triggerWeatherMigration(true); });
    }
    if ($('btn-spawn-npc')) {
      $('btn-spawn-npc').addEventListener('click', function () {
        const kind = ($('ctrl-spawn-npc') && $('ctrl-spawn-npc').value) || 'bug_catcher';
        if (Progression.roles[kind]) spawnTrainerNpc(true, kind);
        else if (kind === 'fossil_maniac') spawnTravelingFossilManiac(true);
        else if (kind === 'chef') spawnTravelingChef(true);
        else if (kind === 'caretaker') spawnTravelingCaretaker(true);
        else spawnTravelingNurseJoy(true);
      });
    }
    bindBattleAndTrainerEvents();
    if ($('btn-dev-add-friendship')) {
      $('btn-dev-add-friendship').addEventListener('click', function () {
        const pMon = getLeadPartner();
        if (!state.started || !pMon) { showToast('Create your Trainer Profile first!'); return; }
        const spP = Data.SPECIES_BY_ID[pMon.speciesId];
        const pName = pMon.nickname || (spP ? spP.name : 'Your Partner');
        const gained=Ecology.gainFriendship(state,pMon,50);
        Storage.save(state);
        if (activeTab === 'storage' || activeTab === 'bag') renderStorage();
        syncFieldMoveControls();
        showToast(!gained ? "Friendship unavailable or already at maximum." : pName + ' gained 50 friendship (' + pMon.friendship + '/255)!', 'partner');
      });
    }
    $('trail-checkpoint').onclick=()=>trailAction('save');
    $('trail-banner').onclick=async()=>{
      if(!trailRecord()){
        if(await askGame('The checkpoint file is missing. Clear this hike without claiming?')){
          state.savedTrail=state.activeIdleSession=null;Storage.save(state);syncIdleLockOverlay();
        }
        return;
      }
      if(isCatchScreenActive()||fishingSession||getTopOpenBackModalId()||activeTab!=='play')return showToast('Return to the map to manage your hike.');
      if(trailRecord().phase==='paused')return trailAction('resume');
      if(!navigator.onLine)return showToast('Your hike is saved. Reconnect to collect your rewards.');
      return trailAction('claim');
    };
    if ($('btn-idle-finish')) {
      $('btn-idle-finish').addEventListener('click', function () { if(state.activeIdleSession?.trailId)return trailAction('finish');finishIdleSession(false); });
    }
    if ($('btn-idle-dev-finish')) {
      $('btn-idle-dev-finish').addEventListener('click', function () { if(!state.activeIdleSession?.trailId)finishIdleSession(true); });
    }
    if ($('btn-idle-cancel')) {
      $('btn-idle-cancel').addEventListener('click', cancelIdleSession);
    }
    if ($('btn-close-idle-summary')) {
      $('btn-close-idle-summary').addEventListener('click', function () {
        if ($('idle-summary-modal')) $('idle-summary-modal').hidden = true;
      });
    }
    if ($('btn-dev-forage')) {
      $('btn-dev-forage').addEventListener('click', function () {
        if (!state.started || !state.party.length) { showToast('Create your Trainer Profile first!'); return; }
        const pkg = Ecology.rollForagingPackage(state.party);
        if (pkg) {
          if (!Array.isArray(state.foragingPackages)) state.foragingPackages = [];
          state.foragingPackages.push(pkg);
          Storage.save(state);
          syncForagePouchButton();
        }
      });
    }
    if ($('btn-forage-pouch')) {
      $('btn-forage-pouch').addEventListener('click', collectAllForagingPackages);
    }
    if ($('btn-forage-popup-collect')) {
      $('btn-forage-popup-collect').addEventListener('click', collectAllForagingPackages);
    }
    if ($('btn-global-back-to-play')) {
      $('btn-global-back-to-play').addEventListener('click', () => {
        const top=getTopOpenBackModalId();
        if(top==='play-tools-drawer')openSettings(false);
        if(top==='audio-mixer-popover'){$(top).hidden=true;return;}
        if(top==='area-info-popup'){inboxUI.close();$('area-info-popup').hidden=true;return;}
        if(['storage-mon-modal','mart-detail','medicine-picker','dex-detail-modal'].includes(top)&&
            activeTab!=='play'&&!activeEncounter&&!activeBattle&&!dexReturnTab&&!inboxUI.inDex()&&
            !dexDiscoveryTimerId&&!Opening.guided(state)){
          $(top).hidden=true;
          switchTab('play');return;
        }
        if(!top && activeTab!=='play'&&!activeBattle&&!activeEncounter&&!continueSummary){
          if(boxTransferMode)endTransfer();
          switchTab('play');return;
        }
        handleUniversalBack();
      });
    }
    for(const group of ['inbox','partner','encounter','level','progress','chime']) {
      $('notify-'+group).onchange=e=>{
        (state.alerts ||= {})[group]=e.target.checked;
        Storage.save(state);
        syncPokenavUnreadBadge();
      };
    }
    if ($('btn-clear-notif-history')) {
      $('btn-clear-notif-history').addEventListener('click', function () {
        if (!state) return;
        state.notificationHistory = [];
        Storage.save(state);
        renderNotificationHistory();
      });
    }
    if ($('btn-qb-close')) {
      $('btn-qb-close').addEventListener('click', function () {
        if ($('quick-buy-ball-modal')) $('quick-buy-ball-modal').hidden = true;
      });
    }
    if ($('btn-qb-cancel')) {
      $('btn-qb-cancel').addEventListener('click', function () {
        if ($('quick-buy-ball-modal')) $('quick-buy-ball-modal').hidden = true;
      });
    }
    if ($('btn-qb-minus')) {
      $('btn-qb-minus').addEventListener('click', function () {
        const inp = $('qb-qty-input');
        if (!inp) return;
        inp.value = String(Math.max(1, (parseInt(inp.value, 10) || 1) - 1));
        syncQuickBuyBallUi();
      });
    }
    if ($('btn-qb-plus')) {
      $('btn-qb-plus').addEventListener('click', function () {
        const inp = $('qb-qty-input');
        if (!inp) return;
        inp.value = String(Math.min(99, (parseInt(inp.value, 10) || 1) + 1));
        syncQuickBuyBallUi();
      });
    }
    if ($('qb-qty-input')) {
      $('qb-qty-input').addEventListener('input', syncQuickBuyBallUi);
    }
    if ($('btn-qb-confirm')) {
      $('btn-qb-confirm').addEventListener('click', confirmQuickBuyBall);
    }
    if ($('btn-close-chef')) {
      $('btn-close-chef').addEventListener('click', function () { if ($('chef-modal')) $('chef-modal').hidden = true; });
    }
    if ($('btn-close-caretaker')) {
      $('btn-close-caretaker').addEventListener('click', function () { if ($('caretaker-modal')) $('caretaker-modal').hidden = true; });
    }
    if ($('btn-audio-menu') && $('audio-mixer-popover')) {
      const aBtn = $('btn-audio-menu');
      const aPop = $('audio-mixer-popover');
      const mBtn = $('btn-toggle-sound');
      const master=$('ctrl-vol-master');
      master.oninput=()=>{
        SoundFx.setVolume('master',Number(master.value)/100);
        $('val-vol-master').textContent=master.value+'%';
      };
      const sMusic = $('ctrl-vol-music');
      const sCry = $('ctrl-vol-cry');
      const sSfx = $('ctrl-vol-sfx');

      const syncAudioUi = function () {
        const cfg = SoundFx ? SoundFx.getSettings() : { muted: false, musicVol: 0, cryVol: 0.75, sfxVol: 0.75 };
        master.value=Math.round((cfg.masterVol??1)*100);
        $('val-vol-master').textContent=master.value+'%';
        aBtn.textContent = 'Sound';
        aBtn.setAttribute('aria-label', cfg.muted ? 'Sound, muted' : 'Sound, on');
        aBtn.classList.toggle('is-muted', !!cfg.muted);
        if (mBtn) mBtn.textContent = cfg.muted ? 'Unmute All' : 'Mute All';
        if (sMusic) sMusic.value = String(Math.round(cfg.musicVol * 100));
        if (sCry) sCry.value = String(Math.round(cfg.cryVol * 100));
        if (sSfx) sSfx.value = String(Math.round(cfg.sfxVol * 100));
        if ($('val-vol-music')) $('val-vol-music').textContent = Math.round(cfg.musicVol * 100) + '%';
        if ($('val-vol-cry')) $('val-vol-cry').textContent = Math.round(cfg.cryVol * 100) + '%';
        if ($('val-vol-sfx')) $('val-vol-sfx').textContent = Math.round(cfg.sfxVol * 100) + '%';
      };
      syncAudioUi();

      aBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (SoundFx) SoundFx.unlock();
        aPop.hidden = !aPop.hidden;
        if (!aPop.hidden) syncAudioUi();
      });
      aPop.addEventListener('click', function (ev) { ev.stopPropagation(); });
      document.addEventListener('click', function () {
        if (!aPop.hidden) aPop.hidden = true;
      });
      if (mBtn) {
        mBtn.addEventListener('click', function () {
          if (SoundFx) SoundFx.toggleMute();
          syncAudioUi();
        });
      }
      if (sMusic) {
        sMusic.addEventListener('input', function () {
          if (SoundFx) SoundFx.setVolume('music', Number(sMusic.value) / 100);
          syncAudioUi();
        });
      }
      if (sCry) {
        sCry.addEventListener('input', function () {
          if (SoundFx) SoundFx.setVolume('cry', Number(sCry.value) / 100);
          syncAudioUi();
        });
      }
      if (sSfx) {
        sSfx.addEventListener('input', function () {
          if (SoundFx) SoundFx.setVolume('sfx', Number(sSfx.value) / 100);
          syncAudioUi();
        });
      }
      if ($('btn-open-music-config')) {
        $('btn-open-music-config').addEventListener('click', function () {
          aPop.hidden = true;
          openMusicConfigModal();
        });
      }
    }
    if ($('btn-close-music-config')) {
      $('btn-close-music-config').addEventListener('click', function () {
        if ($('music-config-modal')) $('music-config-modal').hidden = true;
      });
    }
    if ($('btn-done-music-config')) {
      $('btn-done-music-config').addEventListener('click', function () {
        if ($('music-config-modal')) $('music-config-modal').hidden = true;
      });
    }
    if ($('btn-reset-music-config')) {
      $('btn-reset-music-config').addEventListener('click', function () {
        if (SoundFx) SoundFx.resetMusicAssignments();
        openMusicConfigModal();
        showToast('Restored the original playlists.');
      });
    }
    if ($('btn-open-sign-prefs')) {
      $('btn-open-sign-prefs').addEventListener('click', openSignPrefsModal);
    }
    if ($('btn-close-sign-prefs')) {
      $('btn-close-sign-prefs').addEventListener('click', function () {
        if ($('sign-prefs-modal')) $('sign-prefs-modal').hidden = true;
      });
    }
    if ($('btn-reset-sign-prefs')) {
      $('btn-reset-sign-prefs').addEventListener('click', function () {
        state.locationSignPrefs = {
          enabled: true, water: true, city: true, neighborhood: true,
          parks: true, mountains: true, landmarks: true, regions: true
        };
        Storage.save(state);
        openSignPrefsModal();
        showToast('Enabled all Location Signboard categories.');
      });
    }
    if ($('btn-preview-sign-now')) {
      $('btn-preview-sign-now').addEventListener('click', function () {
        if ($('sign-prefs-modal')) $('sign-prefs-modal').hidden = true;
        if (!WorldApi.resolveLocationSign) return;
        const pLat = walker ? walker.lat : (env.lat || 0);
        const pLon = walker ? walker.lon : (env.lon || 0);
        const sign = WorldApi.resolveLocationSign(pLat, pLon, lastOsmForSign || env, lastRevPlaceForSign, getLocationSignPrefs());
        if (sign) {
          showLocationSignboard(sign, { forceShow: true });
        } else {
          showToast('No Location Signboard matches your current spot with these filters.');
        }
      });
    }
    if ($('btn-open-debug-menu')) {
      $('btn-open-debug-menu').addEventListener('click', openDebugTuningModal);
    }
    if ($('btn-close-debug-menu')) {
      $('btn-close-debug-menu').addEventListener('click', function () {
        if ($('debug-tuning-modal')) $('debug-tuning-modal').hidden = true;
      });
    }
    if ($('btn-done-debug-menu')) {
      $('btn-done-debug-menu').addEventListener('click', function () {
        saveDebugConfig();
        applyDebugConfigToEngine();
        if ($('debug-tuning-modal')) $('debug-tuning-modal').hidden = true;
        showToast('Saved live Debug & Gameplay Tuning values!');
      });
    }
    if ($('btn-reset-debug-menu')) {
      $('btn-reset-debug-menu').addEventListener('click', function () {
        debugConfig = Object.assign({}, DEFAULT_DEBUG_CONFIG);
        saveDebugConfig();
        applyDebugConfigToEngine();
        openDebugTuningModal();
        showToast('Reset all Debug Tuning values to defaults.');
      });
    }
    if ($('btn-close-fossil')) {
      $('btn-close-fossil').addEventListener('click', function () {
        if ($('fossil-modal')) $('fossil-modal').hidden = true;
      });
    }
    if ($('btn-close-evo')) {
      $('btn-close-evo').addEventListener('click', function () {
        clearEvoAnimTimers();
        if ($('evo-modal')) $('evo-modal').hidden = true;
      });
    }
    if ($('mart-cat-bar')) {
      $('mart-cat-bar').addEventListener('click', function (ev) {
        const btn = ev.target.closest('button[data-mart-cat]');
        if (!btn) return;
        activeMartCat = btn.getAttribute('data-mart-cat') || 'all';
        Array.prototype.forEach.call($('mart-cat-bar').querySelectorAll('button[data-mart-cat]'), function (b) {
          b.classList.toggle('primary-btn', b === btn);
        });
        renderMart();
      });
    }
    if ($('storage-bag-cats')) {
      $('storage-bag-cats').addEventListener('click', function (ev) {
        const btn = ev.target.closest('button[data-bag-cat]');
        if (!btn) return;
        activeBagCat = btn.getAttribute('data-bag-cat') || 'all';
        Array.prototype.forEach.call($('storage-bag-cats').querySelectorAll('button[data-bag-cat]'), function (b) {
          b.classList.toggle('primary-btn', b === btn);
        });
        renderStorage();
      });
    }
    if ($('btn-box-view-grouped')) {
      $('btn-box-view-grouped').addEventListener('click', function () {
        boxViewMode = 'grouped';
        boxExpandedSpeciesId = null;
        renderStorage();
      });
    }
    if ($('btn-box-view-all')) {
      $('btn-box-view-all').addEventListener('click', function () {
        boxViewMode = 'all';
        boxExpandedSpeciesId = null;
        renderStorage();
      });
    }
    $('box-filter-open').onclick=()=>{
      $('btn-box-view-grouped').disabled=boxTransferMode;
      $('box-panel').showModal();
    };
    $('box-filter-done').onclick=()=>$('box-panel').close();
    const filters = $('box-filters');
    filters.onsubmit = e => e.preventDefault();
    for (const type of [...new Set(Data.SPECIES_LIST.flatMap(s=>s.types))].sort()) filters.elements.type.add(new Option(type,type));
    for (const [id,title] of Object.entries({ duplicate:'Duplicates', shiny:'Shiny', favorite:'Starred', named:'Named',
      special:'Huge or tiny', heldItem:'Holding item', fainted:'Fainted', evolves:'Has evolution', ready:'Ready to evolve', suggested:'Oak’s picks' })) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox'; input.name = 'flags'; input.value = id;
      label.append(input, title);
      filters.querySelector('.box-criteria').append(label);
    }
    function refreshFilters() {
      boxSelectedUids = {};
      boxExpandedSpeciesId = null;
      renderStorage();
    }
    filters.oninput = refreshFilters;
    filters.onreset = () => setTimeout(refreshFilters,0);
    $('smart-transfer').onclick = () => {
      const picks = currentBoxView().suggestions;
      if (!picks.length) return showToast('Oak found no spare duplicates in this view.');
      boxSelectedUids = Object.fromEntries(picks.map(m => [m.uid,true]));
      boxTransferMode = true;
      if (!boxExpandedSpeciesId) boxViewMode = 'all';
      renderStorage();
      showToast('Oak picked '+picks.length+' weaker duplicates. Review before sending.');
    };
    if ($('btn-box-transfer-mode')) {
      $('btn-box-transfer-mode').addEventListener('click', function () {
        beforeSelection=boxViewMode;
        boxTransferMode = true;
        boxSelectedUids = {};
        if (boxTransferMode && boxViewMode === 'grouped' && !boxExpandedSpeciesId) {
          boxViewMode = 'all';
        }
        renderStorage();
      });
    }
    if ($('btn-box-transfer-cancel')) {
      $('btn-box-transfer-cancel').addEventListener('click', endTransfer);
    }
    if ($('btn-box-transfer-confirm')) {
      $('btn-box-transfer-confirm').addEventListener('click', async function () {
        const uids = Object.keys(boxSelectedUids).filter(function (u) { return !!boxSelectedUids[u]; });
        if (!uids.length) return;
        if (await transferPokemonToOak(uids)) endTransfer();
      });
    }
    if ($('btn-close-pokecenter')) {
      $('btn-close-pokecenter').addEventListener('click', function () {
        if ($('pokecenter-modal')) $('pokecenter-modal').hidden = true;
      });
    }
    if ($('btn-pc-heal')) $('btn-pc-heal').addEventListener('click', handlePokeCenterHeal);

    if ($('btn-close-dex-detail')) {
      $('btn-close-dex-detail').addEventListener('click', function () {
        if (inboxUI.inDex() && inboxUI.back()) return;
        if (dexDiscoveryTimerId) { clearTimeout(dexDiscoveryTimerId); dexDiscoveryTimerId = null; }
        if ($('dex-detail-modal')) $('dex-detail-modal').hidden = true;
        if (dexReturnTab) {
          const previous = dexReturnTab;
          dexReturnTab = null;
          switchTab(previous, { fromBack: true });
        }
      });
    }
    if ($('btn-close-st-modal')) {
      $('btn-close-st-modal').addEventListener('click', function () {
        if ($('storage-mon-modal')) $('storage-mon-modal').hidden = true;
      });
    }
    if ($('btn-field-flash')) {
      $('btn-field-flash').addEventListener('click', function () { handleFieldFlash(true); });
    }
    $('fishing-minigame').addEventListener('click', e => {
      const session = fishingSession;
      if (!session) return;
      if(e.target.closest('#add-bait'))return;

      if (session.phase === 'ready' && e.target.closest('#btn-fishing-reel')) return castFishingLine(session);
      handleFishingReelClick();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && !PokeEco.clock.paused) cancelFishingMinigame(); });
    window.addEventListener('pagehide', () => cancelFishingMinigame());
    window.addEventListener('blur', () => !PokeEco.clock.paused && cancelFishingMinigame());
    if ($('btn-fab-pokenav')) {
      $('btn-fab-pokenav').addEventListener('click', function () {
        togglePokenavPopup();
      });
    }
    if ($('btn-close-area-info')) {
      $('btn-close-area-info').addEventListener('click', function () {
        if ($('area-info-popup')) $('area-info-popup').hidden = true;
      });
    }
    if ($('pokenav-tabs')) {
      $('pokenav-tabs').querySelectorAll('.pokenav-tab-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          switchPokenavTab(btn.getAttribute('data-pnav') || 'radar');
        });
      });
    }
    if ($('btn-toggle-dev-mode')) {
      $('btn-toggle-dev-mode').addEventListener('click', function () {
        state.devMode = !state.devMode;
        if (!state.devMode) state.allowMapTeleport = false;
      if(!state.devMode&&simulation)resetSimulation();
      if(!state.devMode){resetGrass();resetFieldPreview();}
        Storage.save(state);
        applyDevModeUi();
        showToast(state.devMode ? 'Developer Mode enabled — Dev tools & Joystick unlocked.' : 'Returned to clean Player Mode!', 'partner');
      });
    }
    if ($('ctrl-allow-teleport')) {
      $('ctrl-allow-teleport').checked = !!state.allowMapTeleport;
      $('ctrl-allow-teleport').addEventListener('change', function () {
        state.allowMapTeleport = !!$('ctrl-allow-teleport').checked;
        Storage.save(state);
        showToast(state.allowMapTeleport ? 'Map Tap-to-Teleport ENABLED (Dev).' : 'Map Tap-to-Teleport disabled.');
      });
    }
    if ($('ctrl-cam-pitch')) {
      $('ctrl-cam-pitch').addEventListener('input', function () {
        camConfig.pitch = Number($('ctrl-cam-pitch').value) || 60;
        if ($('val-cam-pitch')) $('val-cam-pitch').textContent = String(camConfig.pitch);
        applyCameraPerspective(false);
      });
    }
    if ($('ctrl-cam-horizon')) {
      $('ctrl-cam-horizon').addEventListener('input', function () {
        camConfig.horizonPct = Number($('ctrl-cam-horizon').value) || 30;
        if ($('val-cam-horizon')) $('val-cam-horizon').textContent = String(camConfig.horizonPct);
        applyCameraPerspective(false);
      });
    }
    if ($('ctrl-cam-fog')) {
      $('ctrl-cam-fog').addEventListener('input', function () {
        camConfig.fogDistM = Number($('ctrl-cam-fog').value) || 210;
        if ($('val-cam-fog')) $('val-cam-fog').textContent = String(camConfig.fogDistM);
        applyCameraPerspective(false);
      });
    }
    $('btn-toggle-search').addEventListener('click', function () {
      const d = $('play-search-drawer');
      if (d) d.hidden = !d.hidden;
    });
    $('btn-toggle-joy').addEventListener('click', function () {
      const w = $('joy-wrap');
      if (!w) return;
      w.hidden = !w.hidden;
      $('btn-toggle-joy').textContent = w.hidden ? 'Show Joystick' : 'Hide Joystick';
    });
    $('btn-toggle-tools').addEventListener('click', function () {
      if(Opening.guided(state))return showToast('Finish your first catch with Professor Oak to open the menu.');
      const d = $('play-tools-drawer');
      if (!d) return;
      d.hidden = !d.hidden;
      if (!d.hidden) { openSettings(false); $('tab-storage-btn').focus({ preventScroll: true }); }
      $('btn-toggle-tools').textContent = 'Menu';
    });
    if ($('btn-close-tools-drawer')) {
      $('btn-close-tools-drawer').addEventListener('click', function () {
        if ($('play-tools-drawer')) $('play-tools-drawer').hidden = true;
        if ($('btn-toggle-tools')) $('btn-toggle-tools').textContent = 'Menu';
      });
    }

    // Full-Screen Catching Screen Slide-Up Drawers (Berries, Poké Balls & Details)
    function closeEncDrawers() {
      if ($('enc-berries-drawer')) $('enc-berries-drawer').hidden = true;
      if ($('enc-balls-drawer')) $('enc-balls-drawer').hidden = true;
      if ($('enc-details-drawer')) $('enc-details-drawer').hidden = true;
    }
    if ($('btn-toggle-enc-berries')) {
      $('btn-toggle-enc-berries').addEventListener('click', function () {
        if (!activeEncounter || encounterLocked || pogoThrowing) return;
        const d = $('enc-berries-drawer');
        if (!d) return;
        const willOpen = d.hidden;
        closeEncDrawers();
        if (willOpen) renderEncounterControls();
        d.hidden = !willOpen;
      });
    }
    if ($('btn-close-enc-berries')) $('btn-close-enc-berries').addEventListener('click', closeEncDrawers);
    if ($('btn-toggle-enc-balls')) {
      $('btn-toggle-enc-balls').addEventListener('click', function () {
        if (!activeEncounter || encounterLocked || pogoThrowing) return;
        const d = $('enc-balls-drawer');
        if (!d) return;
        const willOpen = d.hidden;
        closeEncDrawers();
        if (willOpen) renderEncounterControls();
        d.hidden = !willOpen;
      });
    }
    if ($('btn-close-enc-balls')) $('btn-close-enc-balls').addEventListener('click', closeEncDrawers);
    if ($('btn-toggle-enc-details')) {
      $('btn-toggle-enc-details').addEventListener('click', function () {
        const d = $('enc-details-drawer');
        if (!d) return;
        const willOpen = d.hidden;
        closeEncDrawers();
        d.hidden = !willOpen;
      });
    }
    if ($('btn-close-enc-details')) $('btn-close-enc-details').addEventListener('click', closeEncDrawers);
    $('btn-search-place').addEventListener('click', handleSearchPlace);
    $('input-place').addEventListener('input', () => {
      placeRequest++;
      showLandmarks($('input-place').value.trim());
    });
    $('input-place').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); handleSearchPlace(); }
    });
    $('btn-fetch-coords').addEventListener('click', fetchForManualCoords);
    $('spawn-search').addEventListener('input', renderSpawnTable);

    // Virtual Joystick speed, map tiles & quick actions
    function syncJoySpeedFromSelect() {
      if (walker && $('ctrl-joy-speed')) {
        walker.setJoystickSpeed($('ctrl-joy-speed').value);
        updateRedSpriteDom(Date.now());
      }
    }
    $('ctrl-joy-speed').addEventListener('change', syncJoySpeedFromSelect);
    $('ctrl-joy-speed').addEventListener('input', syncJoySpeedFromSelect);
    $('ctrl-map-tiles').addEventListener('change', function () {
      setMapTileLayer($('ctrl-map-tiles').value);
    });
    $('btn-spawn-map-now').addEventListener('click', function () {
      spawnWildOnMap(true);
    });
    const devSpSel = $('ctrl-dev-spawn-species');
    const spawnSearch = $('dev-species-search');
    function filterSpawns() {
      const matches = PokeEco.Oak.search(spawnSearch.value,$('dev-species-generation').value).filter(sp=>!PokeEco.FieldRules.blockedInWild(sp.id) && !sp.evolutionOnly && !sp.traits.includes('fossil_revival_only'));
      devSpSel.replaceChildren(...matches.map(sp => new Option('#' + String(sp.id).padStart(3,'0') + ' ' + sp.name,sp.id)));
      if (!matches.length) devSpSel.add(new Option('No matches',''));
      $('btn-spawn-specific').disabled = !matches.length;
    }
    spawnSearch.oninput = filterSpawns;
    filterSpawns();
    if ($('btn-spawn-specific')) {
      $('btn-spawn-specific').addEventListener('click', function () {
        const spId = Number(devSpSel.value);
        const sp = Data.SPECIES_BY_ID[spId];
        if (!sp) return;
        spawnWildOnMap(true, null, { speciesId: spId, allowSoloOverhead: true, reason: 'Dev Selected Spawn' });
      });
    }
    $('btn-field-dig').addEventListener('click', function () { previewDig(); });
    $('medicine-back').onclick = handleUniversalBack;

    $('btn-dev-paint').onclick=spawnTestPaint;
    $('btn-spawn-asset').addEventListener('click', handleSpawnObjectOnDemand);
    $('btn-clear-assets').addEventListener('click', function () {
      clearWorldAssets(true);
      if(state.nestHistory?.dev){delete state.nestHistory.dev;nestMarkers.get('dev')?.remove();nestMarkers.delete('dev');Storage.save(state);}
      setFieldLog('Cleared wild map objects.');
    });
    $('ctrl-tile-grid').addEventListener('change', updateMapOverlayGeoJson);
    $('ctrl-mystery-pins').addEventListener('change', function () {
      refreshAllMapSpawnPins();
    });

    // Pokédex filter & search
    document.querySelectorAll('.dex-filter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        dexFilter = btn.getAttribute('data-dex-filter');
        $('dex-filters').open=false;
        document.querySelectorAll('.dex-filter-btn').forEach(function (b) { b.classList.remove('primary-btn'); });
        btn.classList.add('primary-btn');
        renderPokedex();
      });
    });
    $('dex-search').addEventListener('input', renderPokedex);

    // Encounter controls
    $('btn-sim-encounter').addEventListener('click', handleSimulateEncounter);
    $('btn-enc-flee').addEventListener('click', function () {
      if (catchSummaryOpen || (encounterLocked && activeEncounter)) return;
      stopPogoRingLoop();
      clearCatchShakeTimers();
      pogoThrowing = false;
      selectedThrowBerryId = null;
      if ($('enc-catch-ball-stage')) $('enc-catch-ball-stage').hidden = true;
      resetThrowBallElement();
      if (catchCloseTimerId) {
        clearTimeout(catchCloseTimerId);
        catchCloseTimerId = null;
      }
      encounterLocked = false;
      if ($('enc-catch-banner')) $('enc-catch-banner').hidden = true;
      if (!activeEncounter) {
        $('encounter-box').hidden = true;
        syncActiveMusicContext();
        return;
      }
      const name = activeEncounter.species.name;
      // Running away does NOT instantly vanish the Pokémon — it bolts away quickly on the map, then despawns!
      if (activeEncounter.mapSpawnId) {
        const fledSpawn = mapSpawns.find(function (s) { return s && s.id === activeEncounter.mapSpawnId; });
        if (fledSpawn) {
          const nowF = Date.now();
          if (walker) {
            const cosF = Math.max(0.2, Math.cos((walker.lat * Math.PI) / 180));
            fledSpawn.headingRad = Math.atan2((fledSpawn.lon - walker.lon) * cosF, fledSpawn.lat - walker.lat);
          }
          fledSpawn.moveState = 'fleeing';
          fledSpawn.animStartedAt = nowF;
          fledSpawn.alertUntil = nowF + 2400;
          fledSpawn.phaseUntil = nowF + 16000;
          fledSpawn.cooldownUntil = nowF + 20000;
        }
      }
      activeEncounter = null;
      activeBerry = null;
      $('encounter-box').hidden = true;
      markEncounterFinished();
      syncActiveMusicContext();
      setStatus('Got away from wild ' + name + ' — it bolted away!');
      showToast('Got away safely! Wild ' + name + ' is running away.');
    });

    // Pokémon GO-Style Interactive Circle Throw (Click or Drag-Flick Upward!)
    bindPogoThrowCircle();

    // Item & World Object Spawn Rate Editor in Tab 6
    Object.keys(Storage.DEFAULT_WORLD_ASSET_RATES).forEach(function (k) {
      const inp = $('rate-' + k);
      if (inp) inp.addEventListener('change', saveItemRatesFromEditor);
    });
    if ($('btn-reset-item-rates')) {
      $('btn-reset-item-rates').addEventListener('click', function () {
        worldAssetRates = Object.assign({}, Storage.DEFAULT_WORLD_ASSET_RATES);
        Storage.saveWorldAssetRates(worldAssetRates);
        loadItemRatesIntoEditor();
        if (walker) populateWorldAssetsAround(walker.lat, walker.lon, true);
        showToast('Reset Overworld Item & Object spawn rates to defaults.');
      });
    }

    // Species & Tag Editor controls
    $('editor-search').addEventListener('input', renderEditorList);
    $('ed-osm-filter').addEventListener('input', function () {
      filterCheckboxContainer('ed-osm', $('ed-osm-filter').value);
    });
    ['ed-stage', 'ed-rarity-tier', 'ed-weight-mult', 'ed-catch-rate', 'ed-escape', 'ed-time', 'ed-moon', 'ed-temp', 'ed-behavior', 'ed-can-ditto'].forEach(function (id) {
      $(id).addEventListener('change', saveEditorChanges);
    });
    if ($('btn-save-species-now')) {
      $('btn-save-species-now').addEventListener('click', function () {
        saveEditorChanges();
        const badge = $('ed-save-badge');
        if (badge) badge.textContent = 'Saved permanently (' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ')';
        showToast('Species & Tag changes saved permanently to browser storage!');
      });
    }
    $('btn-reset-one-species').addEventListener('click', resetCurrentEditorSpecies);
    $('btn-reset-all-species').addEventListener('click', resetAllSpeciesOverrides);
    $('btn-export-species').addEventListener('click', function () {
      Storage.exportSpeciesOverridesJson();
      setStatus('Exported custom Species & Tag overrides (.json).');
    });
    $('btn-import-species').addEventListener('click', function () { $('file-import-species').click(); });
    $('file-import-species').addEventListener('change', handleImportSpeciesConfig);
  }

  function switchTab(tab, opts) {
    if (!tab || !document.getElementById('tab-' + tab)) return;
    if (!(opts && opts.fromBack) && activeTab && activeTab !== tab) {
      if (tab === 'play') {
        tabBackStack = [];
      } else if (tabBackStack[tabBackStack.length - 1] !== activeTab) {
        tabBackStack.push(activeTab);
        if (tabBackStack.length > 10) tabBackStack.shift();
      }
    }
    if(tab==='storage'&&activeTab!==tab&&!opts?.fromBack)teamPage=0;
    if(tab==='mart'&&activeTab!==tab&&!opts?.fromBack){selling=false;activeMartCat='all';}
    if (tab === 'bag' && activeTab !== tab && !opts?.fromBack) {
      activeBagCat = 'all';
      for (const btn of $('storage-bag-cats').querySelectorAll('[data-bag-cat]')) {
        btn.classList.toggle('primary-btn',btn.dataset.bagCat === activeBagCat);
      }
    }
    if(activeTab!==tab){
      if(activeTab==='storage'&&boxTransferMode)endTransfer();
      closeDrawers();
      if(!opts?.fromBack)pageOffsets.set(activeTab,global.scrollY);
    }
    activeTab = tab;
    notices.pump();
    landscape?.update();
    document.body.classList.toggle('play-mode', tab === 'play');
    document.querySelectorAll('#view-tabs .tab-btn[data-tab], #dev-tabs .tab-btn[data-tab]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    $('tab-play').hidden = tab !== 'play';
    $('tab-ecology').hidden = tab !== 'ecology';
    $('tab-storage').hidden = tab !== 'storage';
    $('tab-bag').hidden = tab !== 'bag';
    $('tab-trainer').hidden = tab !== 'trainer';
    $('screen-title').textContent = {
      play: 'Pokémon Eco', storage: 'Pokémon', bag: 'Item Bag', trainer: 'Trainer',
      ecology: 'Ecology', editor: 'Species Editor', mart: 'Poké Mart', pokedex: 'Pokédex'
    }[tab];
    $('tab-pokedex').hidden = tab !== 'pokedex';
    $('tab-mart').hidden = tab !== 'mart';
    $('tab-editor').hidden = tab !== 'editor';
    if (tab === 'ecology' && lastTableResult) { renderFactorsSummary(lastTableResult.derived); renderSpawnTable(); }
    if (tab === 'storage') renderStorage();
    if (tab === 'bag') renderItemBag();
    if (tab === 'trainer') renderTrainerStats();
    if (tab === 'pokedex') renderPokedex();
    if (tab === 'mart') renderMart();
    if (tab === 'editor') {
      renderEditorList();
      loadSpeciesIntoEditor(selectedEditorId);
      loadItemRatesIntoEditor();
    }
    if (tab === 'play' && map) {
      setTimeout(function () { map.resize(); applyCameraPerspective(false); }, 60);
    }
    syncForagePouchButton();
    syncUniversalBackButton();
    syncActiveMusicContext();
    global.scrollTo(0,opts?.fromBack?pageOffsets.get(tab)||0:0);
    if (tab === 'play') $('btn-toggle-tools').focus({ preventScroll: true });
    else $('btn-global-back-to-play').focus({ preventScroll: true });
  }

  // --- Phase 6.1: Full-Screen Interactive Professor Oak Intro (2.5D Camera Stage + Official FireRed Sprites) ---
  const OAK_STARTER_IDS = [1,4,7,25, ...Data.hooks['Oak starter']];
  const oakImages=new Map();
  function prepareStarters(){
    for(const id of OAK_STARTER_IDS){
      if(oakImages.has(id))continue;
      const image=new Image();image.src=Data.getGen5AnimatedUrl(id,false,false);
      oakImages.set(id,image);image.decode?.().catch(()=>{});
    }
  }
  function showOakSpecies(img,id){
    const src=Data.getGen5AnimatedUrl(id,false,false);
    img.style.visibility='hidden';img.hidden=false;
    img.onload=()=>{img.style.visibility='';alignFeet(img);};
    img.onerror=()=>{img.onerror=null;img.src=Data.getFallbackSpriteUrl(id,false);};
    img.src=src;
    if(img.complete&&img.naturalWidth)img.onload();
  }
  const OAK_SHOWCASE_POOL = [25, 35, 37, 39, 52, 54, 58, 60, 63, 77, 104, 133, 147, 16, 43, 12];
  let oakIntroState = {
    open: false,
    replayMode: false,
    step: 0,
    showcaseId: 133,
    gender: '',
    name: '',
    birthday: '',
    inspectedStarterId: null,
    chosenStarterId: null
  };

  function populateOakBirthdaySelects() {
    const mSel = $('oak-bday-month');
    const dSel = $('oak-bday-day');
    if (mSel && mSel.options.length === 0) {
      const months = ['Month...', '01 - Jan', '02 - Feb', '03 - Mar', '04 - Apr', '05 - May', '06 - Jun', '07 - Jul', '08 - Aug', '09 - Sep', '10 - Oct', '11 - Nov', '12 - Dec'];
      months.forEach(function (lbl, idx) {
        const o = document.createElement('option');
        o.value = idx === 0 ? '' : String(idx).padStart(2, '0');
        o.textContent = lbl;
        mSel.appendChild(o);
      });
    }
    if (dSel && dSel.options.length === 0) {
      const o0 = document.createElement('option');
      o0.value = '';
      o0.textContent = 'Day...';
      dSel.appendChild(o0);
      for (let d = 1; d <= 31; d++) {
        const o = document.createElement('option');
        o.value = String(d).padStart(2, '0');
        o.textContent = String(d).padStart(2, '0');
        dSel.appendChild(o);
      }
    }
  }

  function selectOakGender(g) {
    oakIntroState.gender = g === 'girl' ? 'girl' : 'boy';
    if ($('oak-pick-boy')) $('oak-pick-boy').classList.toggle('is-selected', oakIntroState.gender === 'boy');
    if ($('oak-pick-girl')) $('oak-pick-girl').classList.toggle('is-selected', oakIntroState.gender === 'girl');
    syncOakIdentityValidation();
  }

  function syncOakIdentityValidation() {
    const step = oakIntroState.step;
    const month = Number($('oak-bday-month').value);
    const day = Number($('oak-bday-day').value);
    // February 29 is valid even though we don't collect the player's birth year.
    const invalidDay = month && day && day > new Date(2000, month, 0).getDate();
    const valid = step === 1 ? !!$('setup-username').value.trim()
      : step === 2 ? ['boy','girl'].includes(oakIntroState.gender)
      : step === 3 && month && day && !invalidDay;
    $('btn-oak-identity-next').disabled = !valid;
    const hint = $('oak-identity-hint');
    hint.hidden = step !== 3 || !invalidDay;
    hint.textContent = hint.hidden ? '' : 'Choose a day in that month.';
    return !!valid;
  }

  function buildOakPokeballTable() {
    const table = $('oak-pokeball-table');
    if (!table) return;
    table.innerHTML = '';
    const ballUrl = (GbaAssets && GbaAssets.getItemIconUrl) ? GbaAssets.getItemIconUrl('poke_ball') : '';
    OAK_STARTER_IDS.forEach(function (spId, idx) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'oak-ball-slot' + (oakIntroState.inspectedStarterId === spId ? ' is-selected' : '');
      btn.setAttribute('data-starter-id', String(spId));
      btn.innerHTML = (ballUrl ? ('<img src="' + ballUrl + '" alt="Poké Ball" />') : '<span style="font-size:28px;"></span>') +
        '<span>' + Data.SPECIES_BY_ID[spId].name + '</span>';
      btn.addEventListener('click', function () {
        inspectOakPokeball(spId);
      });
      table.appendChild(btn);
    });
  }

  function inspectOakPokeball(spId) {
    const sp = Data.SPECIES_BY_ID[spId];
    if (!sp) return;
    oakIntroState.inspectedStarterId = spId;
    document.querySelectorAll('#oak-pokeball-table .oak-ball-slot').forEach(function (el) {
      el.classList.toggle('is-selected', Number(el.getAttribute('data-starter-id')) === spId);
    });
    const prev = $('oak-starter-preview');
    const spr = $('oak-starter-sprite');
    const nm = $('oak-starter-name');
    const mt = $('oak-starter-meta');
    const btn = $('btn-oak-confirm-starter');
    if (prev && spr && nm && mt && btn) {
      showOakSpecies(spr,sp.id);
      nm.textContent = '#' + String(sp.id).padStart(3, '0') + ' ' + sp.name;
      mt.innerHTML = TypeIcons.html(sp.types) + ' · Avg ' + (sp.heightDm / 10).toFixed(1) + ' m';
      btn.textContent = 'Choose ' + sp.name + '!';
      prev.hidden = false;
      const stageSprite=$('oak-showcase-img');

      showOakSpecies(stageSprite,sp.id);
      stageSprite.alt=sp.name;
      const quick=matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(!quick) {
      stageSprite.animate([{opacity:0,scale:'.65'},{opacity:1,scale:'1.08'},{opacity:1,scale:'1'}],
        {duration:360,fill:'backwards'});
      }
    }
    if (SoundFx) SoundFx.playCry(sp.id, { volume: 0.42, pitchSpread: 0.04 });
    if ($('oak-dialogue-text')) {
      say($('oak-dialogue-text'), 'Ah, ' + sp.name + '! Would you like to take ' + sp.name + ' along as your partner?');
    }
  }

  async function fadeOakScene(next) {
    const panel = $('setup-panel'), stage = $('oak-25d-stage');
    if (panel.inert) return;
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel.inert = true;
    try {
      if (animate) await stage.animate([{opacity:1},{opacity:0}],200).finished;
      if (!oakIntroState.open) return;
      oakIntroState.step=next;
      renderOakIntroStep();
      if (animate) await stage.animate([{opacity:0},{opacity:1}],280).finished;
    } finally {
      panel.inert = false;
    }
  }

  function confirmOakStarterChoice() {
    if (!oakIntroState.inspectedStarterId) return;
    oakIntroState.chosenStarterId = oakIntroState.inspectedStarterId;
    fadeOakScene(6);
  }

  function startOakIntro(isReplayPreview) {
    const panel = $('setup-panel');
    if (!panel) return;
    populateOakBirthdaySelects();
    const bundle = PokeEco.RedSpritesBundle || {};
    if ($('oak-portrait-img') && bundle.oak_portrait) $('oak-portrait-img').src = bundle.oak_portrait.dataUrl;
    if ($('oak-boy-img') && bundle.red_portrait) $('oak-boy-img').src = bundle.red_portrait.dataUrl;
    if ($('oak-girl-img') && bundle.leaf_portrait) $('oak-girl-img').src = bundle.leaf_portrait.dataUrl;

    const showcaseId = OAK_SHOWCASE_POOL[Math.floor(Math.random() * OAK_SHOWCASE_POOL.length)];
    oakIntroState = {
      open: true,
      replayMode: !!isReplayPreview,
      step: 0,
      showcaseId: showcaseId,
      gender: isReplayPreview ? (state.gender || 'boy') : '',
      name: isReplayPreview ? (state.trainerName || '') : '',
      birthday: isReplayPreview ? (state.birthday || '') : '',
      inspectedStarterId: null,
      chosenStarterId: null
    };
    if ($('setup-username')) $('setup-username').value = oakIntroState.name;
    if ($('oak-bday-month') && $('oak-bday-day')) {
      const bParts = (oakIntroState.birthday || '').split('-');
      $('oak-bday-month').value = bParts.length === 2 ? bParts[0] : '';
      $('oak-bday-day').value = bParts.length === 2 ? bParts[1] : '';
    }
    if ($('oak-pick-boy')) $('oak-pick-boy').classList.toggle('is-selected', oakIntroState.gender === 'boy');
    if ($('oak-pick-girl')) $('oak-pick-girl').classList.toggle('is-selected', oakIntroState.gender === 'girl');
    if ($('btn-oak-replay-close')) $('btn-oak-replay-close').hidden = !isReplayPreview;
    if ($('oak-starter-preview')) $('oak-starter-preview').hidden = true;

    $('intro-music').hidden = SoundFx.getSettings().musicVol > 0 || SoundFx.isMuted();
    panel.hidden = false;
    syncActiveMusicContext();
    if (SoundFx.getSettings().musicVol > 0) SoundFx.unlock();
    renderOakIntroStep();
  }

  function closeOakIntroOverlay() {
    oakIntroState.open = false;
    if ($('setup-panel')) $('setup-panel').hidden = true;
    syncActiveMusicContext();
  }

  function renderOakIntroStep() {
    const st = oakIntroState.step;
    const stage = $('oak-25d-stage');
    if(st===0)prepareStarters();
    BallFx.clear($('oak-showcase-img'));
    clearTimeout(oakIntroState.releaseTimer);
    stage.querySelector('.oak-device')?.remove();
    if (stage) stage.className = 'oak-25d-stage step-' + st;

    const oakImg = $('oak-portrait-img');
    const showImg = $('oak-showcase-img');
    const playerImg = $('oak-player-preview-img');
    const idCard = $('oak-identity-card');
    const starterCard = $('oak-starter-card');
    const dlg = $('oak-dialogue-text');
    const nextBtn = $('btn-oak-next');
    const bundle = PokeEco.RedSpritesBundle || {};

    if (oakImg) oakImg.hidden = st===5;
    if (showImg) showImg.hidden = true;
    if (playerImg) playerImg.hidden = true;
    if (idCard) idCard.hidden = true;
    if (starterCard) starterCard.hidden = true;
    if (nextBtn) {
      nextBtn.hidden = false;
      nextBtn.textContent = 'Next';
    }

    requestAnimationFrame(()=>['oak-showcase-img','oak-portrait-img','oak-player-preview-img'].forEach(id=>alignFeet($(id))));
    if (st === 0) {
      if (dlg) say(dlg, 'Hello there! Welcome to the world of Pokémon. I’m Professor Oak.');
    } else if (st >= 1 && st <= 3) {
      idCard.hidden = true;
      nextBtn.hidden = true;
      $('oak-name').hidden = st !== 1;
      $('oak-appearance').hidden = st !== 2;
      $('oak-birthday').hidden = st !== 3;
      $('btn-setup-import').hidden = st !== 1 || oakIntroState.replayMode;
      $('oak-question').textContent = ['','Your name','Your appearance','Your birthday'][st];
      say(dlg, st === 1 ? 'First things first! What’s your name?'
        : st === 2 ? 'Nice to meet you, ' + oakIntroState.name + '! What do you look like?'
          : 'And when’s your birthday? I’ll mark it on my calendar!',()=>{
            if(oakIntroState.step!==st) return;
            idCard.hidden=false;
            if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
              idCard.animate([{opacity:0,translate:'0 9px'},{opacity:1,translate:'0 0'}],260);
            if(st===1) $('setup-username').focus({preventScroll:true});
          });
      syncOakIdentityValidation();
    } else if (st === 4) {
      const spS = Data.SPECIES_BY_ID[oakIntroState.showcaseId] || Data.SPECIES_BY_ID[25];
      if (showImg && spS) {
        showOakSpecies(showImg,spS.id);
        const duration=BallFx.send(showImg,'poke_ball',0,false,true);
        if(duration)SoundFx?.playBallThrow();
        const greet=()=>{
          if(oakIntroState.step!==4||oakIntroState.showcaseId!==spS.id)return;
          SoundFx?.playEffect('release',.33);
          SoundFx?.playCry(spS.id,{volume:.44,pitchSpread:.04,delayMs:135});
        };
        if(duration)oakIntroState.releaseTimer=setTimeout(greet,190);else greet();
      }
      if (dlg) {
        say(dlg, 'Every Trainer starts with a partner. My ' + spS.name + ' and I go way back! I’ve brought Pokémon from Kanto, Johto and Hoenn for you to meet. Choose the one you’d like to travel with.');
      }
    } else if (st === 5) {
      if (starterCard) starterCard.hidden = false;
      if (nextBtn) nextBtn.hidden = true;
      buildOakPokeballTable();
      if (dlg) say(dlg, 'Time to meet your partner, ' + oakIntroState.name + '! Tap a Poké Ball to see who’s inside.');
    } else if (st === 6) {
      const spC = Data.SPECIES_BY_ID[oakIntroState.chosenStarterId || 1];
      if (playerImg) {
        const pEntry = oakIntroState.gender === 'girl' ? bundle.leaf_portrait : bundle.red_portrait;
        if (pEntry) {
          playerImg.src = pEntry.dataUrl;
          playerImg.hidden = false;
        }
      }
      if (showImg && spC) {
        showOakSpecies(showImg,spC.id);
      }

      if (dlg) {
        say(dlg,'You and '+spC.name+' are ready! Before you go, I have two things for you.');
      }
    } else if(st===7||st===8){
      const dex=st===7,device=document.createElement('img');
      device.className='oak-device'; device.alt=dex?'Pokédex':'PokéNav';
      device.src=dex?'assets/field/red-device.png':'assets/field/pokenav.png';
      stage.querySelector('.oak-platform-anchor').append(device);
      say(dlg,dex?'This is your Pokédex. It remembers every Pokémon you see. Catch one to fill in its entry!':
        'This is your PokéNav. Check RADAR for nearby Pokémon, INBOX for messages and MISSIONS for tasks and rewards. I’ll contact you there when you step outside!');
      if(!dex)nextBtn.textContent=oakIntroState.replayMode?'Return to World':'Begin Journey!';
    }
  }

  function advanceOakIntroStep() {
    const st = oakIntroState.step;
    if (st < 5) {
      if (st >= 1 && st <= 3 && !syncOakIdentityValidation()) return;
      if (st === 1) oakIntroState.name = $('setup-username').value.trim().slice(0,24);
      if (st === 3) oakIntroState.birthday = $('oak-bday-month').value + '-' + $('oak-bday-day').value;
      if (st===4) return fadeOakScene(5);
      oakIntroState.step++;
      renderOakIntroStep();
    } else if(st===6||st===7){oakIntroState.step++;renderOakIntroStep();} else if(st===8){
      if ($('oak-curtain')) return;
      const curtain=document.createElement('div');
      curtain.id='oak-curtain';
      document.body.append(curtain);
      const still=state.reduceMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;
      curtain.animate([{opacity:0},{opacity:1}],still?0:470).finished.then(()=>{
        try { finishIntro(); }
        finally {
          curtain.animate([{opacity:1},{opacity:0}],{duration:still?0:1450,delay:still?0:180,fill:'both'})
            .finished.then(()=>curtain.remove());
        }
      });
    }
  }

  function finishIntro() {
      if (oakIntroState.replayMode && state && state.started) {
        state.gender = oakIntroState.gender || state.gender || 'boy';
        Storage.save(state);
        closeOakIntroOverlay();
        renderProfileUI();
        updateRedSpriteDom(Date.now());
        showToast('Professor Oak Intro preview complete! Trainer sprite: ' + (state.gender === 'girl' ? 'Girl (Leaf)' : 'Boy (Red)') + '.');
        return;
      }
      handleCreateProfile({
        name: oakIntroState.name,
        gender: oakIntroState.gender,
        birthday: oakIntroState.birthday,
        starterId: oakIntroState.chosenStarterId || 1
      });

  }

  // --- Profile, Starter, Birthday & Save Backup ---
  function handleCreateProfile(oakDraft) {
    const d = oakDraft || {};
    const name = String(d.name || ($('setup-username') && $('setup-username').value) || '').trim();
    const gender = d.gender === 'girl' ? 'girl' : 'boy';
    const bday = String(d.birthday || '').trim();
    const starterId = Number(d.starterId) || 1;
    if (!name || !/^\d{2}-\d{2}$/.test(bday)) {
      syncOakIdentityValidation();
      return;
    }
    const starter = Ecology.createStarterPokemon(starterId, env);

    state = Storage.createDefaultSave();
      partnerPickupAnim = resumePartnerGift();
    state.started = true;
    Opening.attach(state,true);
    state.trainerName = name;
    state.gender = gender;
    state.birthday = bday;
    state.startedDate = Storage.getTodayKey();
    state.startedAtIso = new Date().toISOString();
    state.createdAt = state.startedDate;
    state.party = [starter];
    state.partnerUid = starter.uid;
    Storage.recordDex(state, starter.speciesId, {
      caught: true,
      silentStarter: true, starter: true, shiny: starter.shiny,
      heightMeters: starter.heightMeters
    });
    Storage.save(state);
    closeOakIntroOverlay();

    const jStats = Storage.getJourneyStats(state, new Date());
    env.birthdayActive = WorldApi.isPlayerBirthday(state.birthday, new Date());
    env.anniversaryActive = jStats.isAnniversaryDay;
    env.daysPlayed = jStats.daysPlayed;
    syncControlsFromEnv();
    renderProfileUI();
    renderStorage();
    recomputeAndRender();
    updateRedSpriteDom(Date.now());

    const sp = Data.SPECIES_BY_ID[starter.speciesId];
    firstWildAt=fieldStart();
    refreshPartnerSpriteNow();
    // Show the FireRed Location Signboard right as the player begins their journey!
    if (lastResolvedSign) {
      showLocationSignboard(lastResolvedSign, { forceShow: true });
    }

  }

  async function handleRenameTrainer() {
    if(!state?.devMode)return;
    const next = await askGame('Enter new Trainer Username:', state.trainerName || '');
    if (next === null) return;
    const trimmed = next.trim();
    if (!trimmed) return;
    state.trainerName = trimmed.slice(0, 24);
    Storage.save(state);
    renderProfileUI();
    setStatus('Updated Trainer Username to "' + state.trainerName + '".');
  }

  async function handleSetBirthday() {
    if(!state?.devMode)return;
    const next=await askGame('When is your birthday?',state.birthday||'','birthday');
    if (next === null) return;
    const trimmed = next.trim();
    if (trimmed && !/^\d{2}-\d{2}$/.test(trimmed)) {
      setStatus('Birthday must be in MM-DD format (e.g. 07-14).');
      return;
    }
    state.birthday = trimmed;
    Storage.save(state);
    env.birthdayActive = WorldApi.isPlayerBirthday(state.birthday, new Date());
    syncControlsFromEnv();
    renderProfileUI();
    recomputeAndRender();
    setStatus(trimmed ? 'Saved Birthday (' + trimmed + ').' : 'Cleared saved Birthday.');
  }

  function handleImportFile(ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        state = Storage.importJson(String(reader.result));
        Opening.attach(state);
        MissionLog.migrate(state);
        knownMail = new Set((state.pokenavInbox||[]).map(m=>m.id));
      partnerPickupAnim = resumePartnerGift();
        pendingReturn=null; returnSummary=[]; delete state.fieldAwaySince; delete state.awayMail;
        processPendingEventsOnOpen();
        env.birthdayActive = WorldApi.isPlayerBirthday(state.birthday, new Date());
        syncControlsFromEnv();
        renderProfileUI();
        renderStorage();
        recomputeAndRender();
        setStatus('Imported save for trainer "' + (state.trainerName || 'Unknown') + '".');
      } catch (err) {
        setStatus('Import failed: ' + err.message);
      }
    };
    reader.readAsText(file);
    ev.target.value = '';
  }

  async function handleResetSave() {
    if (!await askGame('Delete local save data for "' + state.trainerName + '"? Export a backup first if you want to keep it.')) return;
    // Reset before pagehide so pending saves cannot serialize the previous
    // map. A new document discards its timers, marker layers and queued NPCs.
    hasHydratedSpawns=queuedSpawnSave=false;
    firstWildAt=Infinity;
    if(Trail.session(state))Trail.remove(Trail.session(state).trailId);
    state=Storage.reset();
    global.location.reload();
  }

  function handleTestRestock() {
    Data.POKE_BALL_IDS.forEach(function (id) {
      if (id === 'poke_ball') state.bag[id] = Math.max(state.bag[id] || 0, 25);
      else if (id === 'great_ball') state.bag[id] = Math.max(state.bag[id] || 0, 10);
      else if (id === 'master_ball') state.bag[id] = Math.max(state.bag[id] || 0, 1);
      else state.bag[id] = Math.max(state.bag[id] || 0, 5);
    });
    state.bag.razz_berry = Math.max(state.bag.razz_berry || 0, 10);
    state.bag.pinap_berry = Math.max(state.bag.pinap_berry || 0, 5);
    state.bag.fishing_lure = Math.max(state.bag.fishing_lure || 0, 10);
    state.bag.repel = Math.max(state.bag.repel || 0, 5);
    ['fire_stone', 'water_stone', 'thunder_stone', 'leaf_stone', 'moon_stone', 'sun_stone', 'prism_scale', 'up_grade', 'metal_coat', 'kings_rock', 'dragon_scale', 'deep_sea_scale', 'deep_sea_tooth', 'linking_cord'].forEach(function (id) {
      state.bag[id] = Math.max(state.bag[id] || 0, 2);
    });
    Storage.save(state);
    renderStorage();
    syncFieldMoveControls();
    if (activeEncounter) renderEncounterControls();
    setStatus('Refilled all 21 Poké Ball types, Berries, Fishing Hooks, Repels, Evolution Stones, and Linking Cords.');
  }

  function renderProfileUI() {
    syncPokenavUnreadBadge();
    const hasProfile = !!(state.started && state.trainerName);
    if (!hasProfile) {
      if (!oakIntroState.open) startOakIntro(false);
    } else if (!oakIntroState.replayMode) {
      $('setup-panel').hidden = true;
      oakIntroState.open = false;
    }
    $('trainer-bar').hidden = !hasProfile;
    const look = state.gender === 'girl' ? ['green_normal', 'leaf_portrait'] : ['normal', 'red_portrait'];
    const sprites = PokeEco.RedSpritesBundle;
    const trainerIcon = $('tab-trainer-btn');
    trainerIcon.textContent = state.trainerName || 'Trainer';
    if (trainerIcon.dataset.sheet !== look[0] && sprites?.[look[0]] && sprites[look[1]]) {
      trainerIcon.dataset.sheet = look[0];
      trainerIcon.classList.add('field-icon');
      trainerIcon.style.setProperty('--field-icon', 'url("' + sprites[look[0]].dataUrl + '")');
      $('trainer-portrait').src = sprites[look[1]].dataUrl;
    }

    $('auto-switch').checked=state.allowAiSwitch!==false;
    $('wild-default').value=state.wildDefault==='battle'?'battle':'catch';
    $('reduce-motion').checked=!!state.reduceMotion;
    document.body.classList.toggle('eco-still',!!state.reduceMotion);
    const overrideCount = Object.keys(speciesOverrides).length;
    $('tab-editor-btn').textContent = 'Species Editor' + (overrideCount ? ' (' + overrideCount + ' edited)' : '');

    // Update Dig button charges
    const maxDigs = Ecology.getMaxDailyDigs(state.party);
    const digsLeft = Math.max(0, maxDigs - ((state.daily && state.daily.digsUsed) || 0));
    $('btn-field-dig').textContent = 'Use Dig (' + digsLeft + '/' + maxDigs + ')';
    $('btn-field-dig').disabled = !hasProfile || digsLeft <= 0;

    if (hasProfile) {
      const j = Storage.getJourneyStats(state, new Date());
      $('trainer-summary').innerHTML =
        '<strong>Trainer:</strong> ' + escapeHtml(state.trainerName) +
        ' (' + (state.gender === 'girl' ? 'Leaf' : 'Red') + (state.birthday ? ' · Bday ' + escapeHtml(state.birthday) : '') + ')' +
        ' · <strong>Started</strong> ' + escapeHtml(j.startedDate) + ' (' + escapeHtml(j.milestone) + ')';
    }
  }

  // --- World Data & Manual Overrides ---
  function applyManualControls() {
    if(simulation)clearSimulation();
    // A pending location response must not overwrite the player's manual test.
    locationRequest++;
    clearTimeout(movementRefreshTimer);
    movementRefreshTimer = null;
    env.sourceMode = 'Manual Override';
    env.biome = $('ctrl-biome').value;
    env.weather = $('ctrl-weather').value;
    env.thunderstorm = $('ctrl-thunderstorm').checked;
    if (env.thunderstorm && env.weather !== 'rain') {
      env.weather = 'rain';
      $('ctrl-weather').value = 'rain';
    }
    const wb = Ecology.WEATHER_BOOSTS[env.weather] || Ecology.WEATHER_BOOSTS.partly_cloudy;
    env.weatherLabel = env.thunderstorm ? 'Rain (Thunderstorm)' : wb.label;
    env.weatherSource = 'Manual';
    env.time = $('ctrl-time').value;
    env.moon = $('ctrl-moon').value;
    const moonNames = {
      new: ['New Moon', 0], waxing_crescent: ['Waxing Crescent', 25],
      first_quarter: ['First Quarter', 50], waxing_gibbous: ['Waxing Gibbous', 75],
      full: ['Full Moon', 100], waning_gibbous: ['Waning Gibbous', 75],
      last_quarter: ['Last Quarter', 50], waning_crescent: ['Waning Crescent', 25]
    };
    const mn = moonNames[env.moon] || ['Unknown', 50];
    env.moonName = mn[0];
    env.moonIlluminationPct = mn[1];
    env.tempC = Number($('ctrl-temp').value); if (isNaN(env.tempC)) env.tempC = 20;
    env.humidity = Number($('ctrl-humidity').value); if (isNaN(env.humidity)) env.humidity = 55;
    env.elevationM = Number($('ctrl-elevation').value); if (isNaN(env.elevationM)) env.elevationM = 40;
    env.season = $('ctrl-season').value;
    env.movement = $('ctrl-movement').value;
    env.nearWater = $('ctrl-near-water').checked;
    env.uncharted = $('ctrl-uncharted').checked;
    env.incense = $('ctrl-incense').checked;
    env.deviceCharging = $('ctrl-charging').checked;
    env.birthdayActive = $('ctrl-birthday').checked;
    env.anniversaryActive = $('ctrl-anniversary').checked;

    env.uvIndex = Number($('ctrl-uv').value) || 0;
    env.snowDepthM = Number($('ctrl-snow-depth').value) || 0;
    env.rainMm = Number($('ctrl-rain-mm').value) || 0;
    env.windGustKmh = Number($('ctrl-gusts').value) || 0;
    env.cloudCoverPct = Number($('ctrl-cloud').value) || 0;
    env.soilMoisture = Number($('ctrl-soil').value) || 0;
    env.pollen = Number($('ctrl-pollen').value) || 0;
    env.pm10 = Number($('ctrl-pm10').value) || 0;
    env.dust = Math.round(env.pm10 * 0.5);
    env.astroEvent = $('ctrl-astro').value || null;

    const checkedOsm = [];
    $('osm-checkboxes').querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) {
      checkedOsm.push(cb.value);
    });
    env.osmTags = checkedOsm;
    env.osmSource = 'Manual';
    env.biomeScores = null;
    env.onBridge = checkedOsm.indexOf('bridge') !== -1;
    env.onWater = env.biome === 'freshwater' || env.biome === 'saltwater';
    env.waterSource = env.onBridge && env.nearWater
      ? 'ON BRIDGE over Water (Manual)'
      : env.onWater ? 'ON WATER (Manual Biome)' : env.nearWater ? 'Near Water (Manual Override)' : 'Dry Inland (Manual Override)';
    env.localName='';env.locality='';
    env.catchRegion=env.catchCountry=env.waterName='';
    env.areaName = 'Manual ' + Ecology.BIOME_META[env.biome].name;
    env.parkDensity = env.biome === 'park';
    env.parkName = env.biome === 'park' ? 'Manual Test Park' : null;
    env.rawOsmTags = checkedOsm.length
      ? checkedOsm.map(function (id) { return (Ecology.OSM_BY_ID[id] ? Ecology.OSM_BY_ID[id].osm : id) + ' (manual)'; })
      : ['None selected'];

    recomputeAndRender();
  }

  // --- Periodic Environment Auto-Refresh (Clock/Moon every 60s offline; Weather every 20m) ---
  function startPeriodicEnvRefresh() {
    // 1. Offline astronomical/time check every 60 seconds (0 bytes!)
    setInterval(function () {
      if (document.hidden) return;
      const now = new Date();
      if (env.sourceMode === 'Manual Override') return;
      const nextTime = WorldApi.getTimeOfDay(now, env.sunrise, env.sunset, env.utcOffsetSec, env.lon);
      const nextMoon = WorldApi.getMoonPhase(now);
      const nextSeason = WorldApi.getSeason(now, env.lat);
      const nextAstro = WorldApi.getAstronomicalEvent(now, env.lat, env.lon, env.utcOffsetSec);
      const nextBday = WorldApi.isPlayerBirthday(state.birthday, now);
      const j = Storage.getJourneyStats(state, now);

      const rainExpired = env.lastRainAt && Date.now() - env.lastRainAt > 7200000;
      if (rainExpired) env.lastRainAt = 0;
      const changed = rainExpired || env.calendarKey!==calendarKey(now) ||
        nextTime !== env.time ||
        nextMoon.id !== env.moon || nextMoon.windowLabel !== env.moonWindowLabel ||
        (env.weatherChangedAt && now-env.weatherChangedAt>=15*60000) ||
        nextSeason !== env.season ||
        nextAstro !== env.astroEvent ||
        nextBday !== env.birthdayActive ||
        j.isAnniversaryDay !== env.anniversaryActive;

      if (changed) {
        env.time = nextTime;
        recordHikeSky();
        env.moon = nextMoon.id;
        env.moonName = nextMoon.name;
        env.moonWindowLabel = nextMoon.windowLabel || '';
        env.moonIlluminationPct = nextMoon.illuminationPct;
        env.season = nextSeason;
        env.astroEvent = nextAstro;
        env.birthdayActive = nextBday;
        env.anniversaryActive = j.isAnniversaryDay;
        env.daysPlayed = j.daysPlayed;
        updatePreviewClock();
        syncControlsFromEnv();
        recomputeAndRender();
        setStatus('Auto-synced clock/astronomy (' + nextTime.toUpperCase() + ' · ' + nextMoon.name + ').');
      }
      syncFieldMoveControls();
    }, 60 * 1000);

    // 2. Periodic Weather & Air Quality refresh every 30 minutes (minimizes API calls & data usage!)
    setInterval(function () {
      if (document.hidden || env.lat === null || env.lon === null || env.sourceMode === 'Manual Override') return;
      WorldApi.fetchLiveWeather(env.lat, env.lon).then(function (w) {
        env.lastRainAt = w.lastRainAt || 0;
        env.weather = w.weather;
        env.weatherLabel = w.weatherLabel;
        env.wmoCode = w.wmoCode;
        env.weatherSource = w.source;
        env.thunderstorm = w.thunderstorm;
        env.tempC = w.tempC;
        env.humidity = w.humidity;
        env.windFromDeg=w.windFromDeg;env.windKmh = w.windKmh;
        env.windGustKmh = w.windGustKmh;
        env.cloudCoverPct = w.cloudCoverPct;
        env.rainMm = w.rainMm;
        env.snowDepthM = w.snowDepthM;
        env.uvIndex = w.uvIndex;
        env.soilMoisture = w.soilMoisture;
        env.pollen = w.pollen;
        env.pm10 = w.pm10;
        env.dust = w.dust;
        env.rainHistory = w.rainHistory||[];
        env.sunrise = w.sunrise;
        env.sunset = w.sunset;
        localForecast=weatherSnapshot(env);applySimulation();
        recordHikeSky();
        syncControlsFromEnv();
        recomputeAndRender();
        if (walker) renderWalkerTelemetry(walker.getSnapshot('Periodic weather refreshed (30m cache · no map tiles fetched)'));
      });
    }, 30 * 60 * 1000);
  }

  // --- Smart Anti-Jitter Walker, Virtual Joystick & MapLibre 3D Map Window ---
  function initWalkerAndMap() {
    walker = new PokeEco.WalkerEngine({
      onPositionUpdate: handleWalkerPosition,
      onWalkFix:fix=>{
        if(!fieldReady||trip||simulation||document.hidden||Opening.guided(state))return;
        if(PokeEco.Walks.sample(state,fix,env))Storage.save(state);
      },
      onSpeedTick: handleWalkerSpeedTick,
      onTelemetry: renderWalkerTelemetry,
      onGpsError: handleInitialGpsFallback,
      onGpsStateChange: function (isOn, autoDisabled) {
        if ($('btn-live-gps')) $('btn-live-gps').textContent = isOn ? 'Stop Live GPS' : 'Start GPS';
        if (!isOn && autoDisabled) {
          setStatus('Live GPS paused automatically while using Dev controls.');
        }
      },
      getCameraBearing: function () { return map ? map.getBearing() : 0; }
    });
    // Start walker directly at the player's last persisted real coordinates so reloads restore nearby spawns cleanly!
    if (typeof state.lastLat === 'number' && typeof state.lastLon === 'number') {
      walker.lat = state.lastLat;
      walker.lon = state.lastLon;
      walker.anchorLat = state.lastLat;
      walker.anchorLon = state.lastLon;
      walker.trail = [[state.lastLat, state.lastLon]];
      prevWalkerLat = state.lastLat;
      prevWalkerLon = state.lastLon;
    }
    if ($('ctrl-joy-speed')) {
      walker.setJoystickSpeed($('ctrl-joy-speed').value);
    }
    $('retry-location').addEventListener('click', requestLocation);
    requestLocation();
  }

  function requestLocation() {
    $('location-message').textContent = 'Allow location access to explore nearby.';
    $('retry-location').hidden = true;
    if (walker.startLiveGps()) $('btn-live-gps').textContent = 'Stop GPS';
  }

  // --- Clean Situation > Biome Multi-Track Crossfading BGM Context Resolver ---
  const stableMusic = PokeEco.travelMusic();
  let silentRescue=null;
  function syncActiveMusicContext(enteringEncounter = false) {
    if (!SoundFx) return;
    const scenes = [];
    const showing = id => $(id) && !$(id).hidden;
    const push = (key, token) => {
      if (Object.hasOwn(PokeEco.musicMap, key) && scenes.at(-1)?.key !== key) scenes.push({ key, token });
    };
    if (fieldReady && state?.started) {
      const biome = ({ urban:'city', alpine:'mountain', rainforest:'forest', water:'freshwater', tundra:'glacier' })[env.biome] || env.biome;
      const field = PokeEco.musicMap[biome]?.category === 'environment' ? biome : 'grassland';
      const travel = biome !== 'saltwater' && getRedSpriteMode().startsWith('surf') ? 'surfing' : field;
      const stable = stableMusic(travel,performance.now(),SoundFx.untilLoop());
      if (stable==='surfing') push(field);
      push(stable);
    }
    if(silentRescue===state&&silentRescue){
      scenes.push({key:'defeat'});
      return SoundFx.setMusicContext(scenes);
    }
    if (trainerVictory) {
      // Keep the very same scene alive across summary, farewell, and contact confirmation.
      push('trainer_win',trainerVictory);
    } else if (state?.started) {
      if (showing('fishing-minigame')) push('fishing');
      // A silent partner reaction still belongs to the Caretaker's conversation.
      if (careScene) push('caretaker');
      else if (showing('trainer-challenge-modal')) push($('trainer-challenge-modal').dataset.music);
      for (const [id, key] of [['pokecenter','nurse_joy'], ['fossil','fossil_maniac'], ['chef','chef'],
          ['caretaker','caretaker'], ['evo','evolution']]) {
        if (showing(id + '-modal') && !(key==='evolution' && $('evo-modal').dataset.finished)) push(key);
      }
      if ($('egg-hatch-dialog').open && !$('egg-hatch-dialog').dataset.finished) push('hatch');
      if (enteringEncounter === true || showing('encounter-box')) {
        const wild = activeBattle?.wildEncounter || activeEncounter;
        if (catchSummaryOpen) push('wild_win');
        else if (activeBattle?.musicOutcome === 'win') push(activeBattle.mode === 'trainer' ? 'trainer_win' : 'wild_win');
        else if (activeBattle?.musicOutcome === 'loss' && activeBattle.mode === 'trainer') scenes.push({key:'defeat'});
        else if (activeBattle?.mode === 'trainer') push('trainer_battle', activeBattle);
        else if (wild) {
          const id = Number(wild.speciesId || wild.species?.id);
          push(id === 151 ? 'mew' : id === 150 ? 'mewtwo' :
            [144,145,146].includes(id) || wild.species?.legendary ? 'legendary' : 'encounter', wild);
        }
      }
    }
    if (showing('setup-panel')) push('oak_intro');
    if (state?.activeIdleSession) push(state.activeIdleSession.modeId);
    SoundFx.setMusicContext(scenes);
  }

  function bindMusicPlayer() {
    const banner = $('song-signboard');
    const toggle = $('show-song-popup'), title = $('playing-title');
    let extended = false;
    for (const id of ['popup-prev','popup-next']) $(id).onclick = event => {
      event.stopPropagation();
      extended = true;
      if (id === 'popup-next') SoundFx.nextTrack(); else SoundFx.previousTrack();
    };
    $('idle-mute').onclick = () => {
      const btn = $('idle-mute'), muted = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(muted));
      btn.textContent = muted ? 'Unmute' : 'Mute';
      SoundFx.setIdleMuted(muted);
    };
    function clearBanner(){notices.cancel('song')}
    toggle.checked = SoundFx.getSettings().showSongPopup;
    toggle.onchange = () => {
      SoundFx.setSongPopup(toggle.checked);
      if (!toggle.checked) clearBanner();
    };
    $('music-toggle').onclick = SoundFx.toggleMusicPause;
    $('music-prev').onclick = SoundFx.previousTrack;
    $('music-next').onclick = SoundFx.nextTrack;
    $('intro-music').hidden = SoundFx.getSettings().musicVol > 0 || SoundFx.isMuted();
    $('intro-music').onclick = () => {
      SoundFx.setVolume('music', .3);
      $('intro-music').hidden = true;
    };
    global.addEventListener('musicchange', ({ detail: info }) => {
      const track = info.track;
      const label = track && (track.title + (track.game ? ' · ' + track.game : ''));
      title.textContent = info.quiet ? 'A moment of quiet' : info.unavailable ? 'Track unavailable' :
        info.playing ? label : SoundFx.isMuted() || !SoundFx.getSettings().musicVol ? 'Music off' :
        track ? 'Paused' : 'No song playing';
      $('music-toggle').disabled = !track || !!info.unavailable || SoundFx.isMuted() || !SoundFx.getSettings().musicVol;
      $('music-toggle').textContent = info.paused ? 'Play' : 'Pause';
      $('music-prev').disabled = $('music-next').disabled = !info.canSkip;
      $('popup-next').disabled = $('popup-prev').disabled = !info.canSkip;
      if (info.playing && (info.category==='environment' || info.key==='surfing')) SoundFx.prepareMusic('encounter');
      const trigger = PokeEco.musicMap[info.key];
      const reason = trigger?.category === 'environment' ? 'Biome · ' + trigger.label : trigger?.label;
      $('music-trigger').textContent = info.quiet ? 'Team defeated · field music resumes on return' :
        reason ? reason + ' (' + info.key + ') · ' + info.reason + (info.total > 1 ? ' · ' + info.number + '/' + info.total : '') :
        'Waiting for a music trigger';
      if (!info.playing || info.category !== 'environment' || info.announce) clearBanner();
      if (info.playing && info.category === 'environment' && info.announce && SoundFx.getSettings().showSongPopup) {
        $('song-name').textContent=label;
        notices.send({key:'song',hold:true,board:banner.id,priority:0,duration:extended?8000:5200,ttl:14000});
        extended=false;
      }
    });
    const changes = new MutationObserver(syncActiveMusicContext);
    for (const id of ['setup-panel','evo-modal','idle-lock-overlay','encounter-box','battle-summary-panel',
        'egg-hatch-dialog','fishing-minigame','trainer-challenge-modal','pokecenter-modal','fossil-modal',
        'chef-modal','caretaker-modal']) {
      if ($(id)) changes.observe($(id), {attributes: true, attributeFilter: ['open','hidden']});
    }
    syncActiveMusicContext();
  }

  function openMusicConfigModal() {
    const modal = $('music-config-modal');
    const list = $('music-config-list');
    if (!modal || !list || !SoundFx) return;
    const library = $('music-library');
    if (!library.children.length) PokeEco.Bgm.library().then(points => {
      library.replaceChildren(...Object.keys(points).map(name => {
        const option = document.createElement('option');
        option.label = name;
        option.value = PokeEco.Bgm.path(name);
        return option;
      }));
    });
    const assigns = SoundFx.getMusicAssignments();
    const opts = SoundFx.MUSIC_TRACK_OPTIONS || [];
    const slots = SoundFx.MUSIC_SLOTS || [];
    list.innerHTML = '';

    let lastGroup = '';
    slots.forEach(function (slot) {
      if (slot.group !== lastGroup) {
        lastGroup = slot.group;
        const h = document.createElement('div');
        h.className = 'music-group-title';
        h.textContent = slot.group;
        list.appendChild(h);
      }
      const cur = assigns[slot.key] || { track: 'playlist', customUrl: '' };
      const tracks = SoundFx.parseTrackPlaylist ? SoundFx.parseTrackPlaylist(cur.customUrl) : [];
      const row = document.createElement('div');
      row.className = 'music-slot-row';

      const lbl = document.createElement('div');
      lbl.className = 'music-slot-label';
      lbl.innerHTML = escapeHtml(slot.label) + (tracks.length > 1 ? (' <span style="font-size:11px; color:#2563eb;">(' + tracks.length + ' tracks · crossfade)</span>') : '');

      const sel = document.createElement('select');
      sel.className = 'music-slot-select';
      opts.forEach(function (o) {
        const op = document.createElement('option');
        op.value = o.id;
        op.textContent = o.label;
        if (o.id === cur.track) op.selected = true;
        sel.appendChild(op);
      });

      const urlIn = document.createElement('input');
      urlIn.type = 'text';
      urlIn.className = 'music-slot-url';
      urlIn.setAttribute('list', 'music-library');
      urlIn.placeholder = PokeEco.musicMap[slot.id].tracks.map(t => t.title).join(', ');
      urlIn.value = cur.customUrl || '';

      sel.addEventListener('change', function () {
        SoundFx.setMusicAssignment(slot.key, sel.value, urlIn.value);
        syncActiveMusicContext();
      });
      urlIn.addEventListener('change', function () {
        SoundFx.setMusicAssignment(slot.key, sel.value, urlIn.value);
        const newTracks = SoundFx.parseTrackPlaylist ? SoundFx.parseTrackPlaylist(urlIn.value) : [];
        lbl.innerHTML = escapeHtml(slot.label) + (newTracks.length > 1 ? (' <span style="font-size:11px; color:#2563eb;">(' + newTracks.length + ' tracks · crossfade)</span>') : '');
        syncActiveMusicContext();
      });

      row.appendChild(lbl);
      row.appendChild(sel);
      row.appendChild(urlIn);
      list.appendChild(row);
    });
    modal.hidden = false;
  }

  // --- General Live Debug & Gameplay Tuning Menu (No Hardcoding Needed!) ---
  const DEBUG_FIELD_SPECS = [
    { key: 'maxMapSpawns',    label: 'Max Wild Pokémon On Screen',      min: 1,  max: 20,    step: 1 },
    { key: 'spawnMinSec',     label: 'Auto-Spawn Min Delay (sec)',      min: 4,  max: 90,    step: 1 },
    { key: 'spawnMaxSec',     label: 'Auto-Spawn Max Delay (sec)',      min: 6,  max: 140,   step: 1 },
    { key: 'postEncounterCooldownSec', label: 'Post-Catch Spawn Cooldown (sec)', min: 0, max: 90, step: 2 },
    { key: 'stayMinMin',      label: 'Wild Stay Min Before Walk-Away (min)', min: 0.5, max: 30, step: 0.5 },
    { key: 'stayMaxMin',      label: 'Wild Stay Max Before Walk-Away (min)', min: 1,   max: 45, step: 0.5 },
    { key: 'spawnRingMinM',   label: 'Spawn Ring Min Distance (m)',     min: 12, max: 80,    step: 2 },
    { key: 'spawnRingMaxM',   label: 'Spawn Ring Max Distance (m)',     min: 25, max: 140,   step: 2 },
    { key: 'fadeStartM',      label: 'Fade-Out Start Distance (m)',     min: 25, max: 140,   step: 5 },
    { key: 'fadeEndM',        label: 'Fully Invisible Distance (m)',    min: 45, max: 200,   step: 5 },
    { key: 'flashRadiusM',    label: 'Flash Expanded Light Radius (m)', min: 50, max: 180,   step: 4 },
    { key: 'flashBonusCap',   label: 'Flash Bonus Wild Cap (+N)',       min: 0,  max: 10,    step: 1 },
    { key: 'hitRadiusM',      label: 'Walk-Into Encounter Radius (m)',  min: 8,  max: 35,    step: 1 },
    { key: 'minSeparationM',  label: 'Min Separation Between Pokémon (m)', min: 3, max: 25,  step: 0.5 },
    { key: 'flockSpeedMs',    label: 'Overhead Flock Speed (m/s)',      min: 6,  max: 50,    step: 1 },
    { key: 'wildSpeedMult',   label: 'Wild Walk Speed Multiplier (×)',  min: 0.2, max: 4.0,  step: 0.1 },
    { key: 'stillnessSec',    label: 'Stillness Encounter Wait (sec)',  min: 8,  max: 180,   step: 2 },
    { key: 'startupGraceSec', label: 'Startup Spawn Grace Delay (sec)', min: 0,  max: 20,    step: 1 },
    { key: 'shinyDenom',      label: 'Shiny Odds Denominator (1 in N)', min: 1,  max: 8192,  step: 1 },
    { key: 'dittoDenom',      label: 'Ditto Disguise Odds (1 in N)',    min: 1,  max: 1024,  step: 1 }
  ];

  function openDebugTuningModal() {
    const modal = $('debug-tuning-modal');
    const grid = $('debug-tuning-grid');
    if (!modal || !grid) return;
    grid.innerHTML = '';

    DEBUG_FIELD_SPECS.forEach(function (spec) {
      const wrap = document.createElement('label');
      wrap.className = 'debug-field-row';
      const span = document.createElement('span');
      span.textContent = spec.label;
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.min = String(spec.min);
      inp.max = String(spec.max);
      inp.step = String(spec.step);
      inp.value = String(debugConfig[spec.key]);
      inp.addEventListener('input', function () {
        const val = Number(inp.value);
        if (!isNaN(val) && val >= spec.min && val <= spec.max) {
          debugConfig[spec.key] = val;
          saveDebugConfig();
          applyDebugConfigToEngine();
        }
      });
      wrap.appendChild(span);
      wrap.appendChild(inp);
      grid.appendChild(wrap);
    });
    modal.hidden = false;
  }

  // --- Reliable Wild Spawner + Wide Smooth Fade/Despawn Distances ---
  function getFadeDistancesNow() {
    const flashOnNow = isFlashActiveNow();
    const transit = walker && walker.pace === 'transit';
    const baseFadeStart = Math.max(30, (debugConfig.fadeStartM || 95) - (transit ? 15 : 0));
    const baseFadeEnd = Math.max(baseFadeStart + 25, (debugConfig.fadeEndM || 155) - (transit ? 20 : 0));
    const flRadius = Math.max(60, debugConfig.flashRadiusM || 128);
    return {
      flashOnNow: flashOnNow,
      flRadius: flRadius,
      fadeStartM: flashOnNow ? Math.max(baseFadeStart + 35, flRadius + 4) : baseFadeStart,
      fadeEndM: flashOnNow ? Math.max(baseFadeEnd + 40, flRadius + 68) : baseFadeEnd
    };
  }

  // --- Clean Gameplay Mode vs. Developer Mode & Pull-Only PokéNav Inbox ---
  function applyDevModeUi() {
    const isDev = !!(state && state.devMode);
    document.body.classList.toggle('dev-mode', isDev);
    if (!isDev) $('ctrl-tile-grid').checked = false;
    if (map && fieldReady) updateMapOverlayGeoJson();
    if (!isDev && (activeTab === 'ecology' || activeTab === 'editor')) {
      switchTab('play');
    }
    const toggleBtn = $('btn-toggle-dev-mode');
    if (toggleBtn) {
      toggleBtn.textContent = isDev ? 'Return to Player Mode' : 'Enable Developer Mode';
      toggleBtn.classList.toggle('is-dev', isDev);
    }
    if ($('ctrl-allow-teleport')) {
      $('ctrl-allow-teleport').checked = !!(isDev && state.allowMapTeleport);
    }
  }


  function deliverReadyMail(){
    if(!state?.pendingContacts?.length||document.hidden||activeBattle||trainerVictory||
      isCatchScreenActive()||Opening.guided(state)||!$('trainer-challenge-modal').hidden)return;
    if(!Progression.deliverContacts(state))return;
    Storage.save(state);
    syncPokenavUnreadBadge();
    if(!$('area-info-popup').hidden){
      if(activePokenavTab==='inbox')renderPokenavInbox();
      if(activePokenavTab==='missions')renderPokenavMissions();
    }
  }

  function syncPokenavUnreadBadge() {
    if(state.journey?.unlocks?.idle&&state.idleUnlocks?.length)$('pokenav-tabs').querySelector('[data-pnav="idle"]').hidden=false;
    const unread = (state.pokenavInbox||[]).filter(m=>m && !m.read);
    document.body.classList.toggle('oak-waiting',state.opening?.stage==='mail');
    const arrived = unread.filter(m=>!knownMail.has(m.id));
    knownMail = new Set((state.pokenavInbox||[]).map(m=>m.id));
    for (const message of arrived.reverse()) {
      if (!inboxUI.receive(message) && state.alerts?.inbox!==false&&state.alerts?.chime!==false) SoundFx?.playEffect('message',.28);
    }
    if (arrived.some(m=>m.read)) return;
    renderPokenavNearbyPreview(unread);
    const badge = $('pokenav-inbox-count');
    if (badge) {
      badge.hidden = unread.length===0;
      badge.textContent = String(PokeEco.Mail.unreadChats(unread));
    }

  }

  function queuePendingEvent(evt) {
    if (!state || !evt || !evt.id) return;
    if (!Array.isArray(state.pendingEvents)) state.pendingEvents = [];
    if (state.pendingEvents.some(function (e) { return e.id === evt.id; })) return;
    state.pendingEvents.push(evt);
    Storage.save(state);
  }

  // Pull-Only Delivery: evaluates ready timestamped messages & Birthday gifts ONLY when the player opens the app!
  // Resolve real save events once. Only the visible map gets a short
  // population simulation. Never replay the player's route or elapsed battles.
  let pendingReturn=null, returnSummary=[];
  let surroundingsLoaded=false, nextVisitorCheck=0, lastVisitorPoint=null;
  // The location fix and the starter choice can arrive in either order.
  // Start the full delay at the later event, including on a slow GPS fix.
  function fieldStart(){
    $('map-window').classList.add('player-only');
    return Date.now()+Math.max(5000,Math.round((debugConfig.startupGraceSec||0)*1000));
  }
  function readyForField(now){
    if(!fieldReady||!state.started||now<firstWildAt)return false;
    if($('map-window').classList.contains('player-only')){
      $('map-window').classList.remove('player-only');
      populateWorldAssetsAround(walker.lat,walker.lon,true);
      updateVisitors(true);
    }
    return true;
  }
  let firstWildAt=Infinity, reconciling=false;
  function snapshotSurroundings() {
    if(trip||!surroundingsLoaded || !walker || !state.started) return;
    const now=Date.now();
    const live=n=>!n.storyVisit && !n.used && !n.leaving && !n.helped && !n.defeated && n.state!=='retreating' &&
      (!n.expiresAt || n.expiresAt>now);
    const plain=({marker,...data})=>data;
    const siteStudy=Missions.fieldStudy(state);
    const items=worldAssets.filter(a=>live(a) && !a.plantedId && !a.linkedEncounter &&
      (a.staticId || siteStudy?.sites?.[a.id]===true || a.kind==='water_ripple' || a.kind==='item_ball')).slice(0,64)
      .map(({id,staticId,kind,subType,offshore,water,lat,lon,expiresAt})=>({id,staticId,kind,subType,offshore,water,lat,lon,expiresAt}));
    state.surroundings={lat:walker.lat,lon:walker.lon,cursor:nextVisitorCheck,items,
      trainers:trainerNpcs.filter(live).map(plain),visitors:pokeCenterMarkers.map(p=>p.data).filter(live).map(plain)};
  }
  function restoreSurroundings(lat,lon) {
    if(Opening.guided(state))return;
    if(surroundingsLoaded || !state.started) return;
    surroundingsLoaded=true;
    const saved=state.surroundings,now=Date.now();
    nextVisitorCheck=now;
    const near=n=>WorldApi.haversineMeters(lat,lon,n.lat,n.lon)<260;
    if(!saved || !near(saved)) return;
    nextVisitorCheck=Math.min(now,saved.cursor||now);
    lastVisitorPoint={lat,lon};
    const live=n=>near(n) && n.expiresAt>now;
    for(const n of saved.visitors.filter(live)) if(!n.storyVisit&&(n.kind==="nurse_joy"&&state.contacts?.nurse_joy||state.visitUntil?.[n.kind]>now))mountVisitor({...n});
    for(const n of saved.trainers.filter(live)){
      if(n.firstCatch || n.storyVisit || (n.gym?.id||null)!==(gymStudent()?.id||null))continue;
      mountTrainer({...n},false);
    }
    const week='@'+Math.floor(now/604800000)+'_';
    for(const it of saved.items) {
      if(!near(it) || it.expiresAt<=now && it.expiresAt!=null ||
        (it.staticId && (!it.staticId.includes(week) || state.clearedTileAssets?.includes(it.staticId)))) continue;
      if(it.offshore && it.staticId && !keepOffshoreSupply(it.staticId))continue;
      if(staleRipple(it,lat,lon,now))continue;
      if(!worldAssets.some(a=>a.id===it.id)) addWorldAssetMarker({...it});
    }
  }
  function acknowledgeVisitor(npc){
    if(npc.id && npc.kind!=='chef' && !npc.storySeen){
      npc.storySeen=true;
      const marker=npc.marker||pokeCenterMarkers.find(p=>p.data===npc)?.marker;
      marker?.getElement()?.querySelector('.visitor-sign')?.remove();
      scheduleSpawnSave();
    }
  }
  function visitorSign(npc){
    if(npc.storySeen)return '';
    if(npc.kind==='chef')return '<span class="visitor-sign vendor" aria-label="Shop">₽</span>';
    if(npc.storyVisit || npc.firstCatch || npc.gym || (npc.kind==='caretaker'&&!state.friendshipIntroduced) || (npc.kind==='fossil_maniac'&&!state.contacts?.fossil_maniac))
      return '<img class="visitor-sign" alt="!" src="assets/field/alert.png">';
    return '';
  }
  function mountVisitor(npcData) {
    if(!npcData.storyVisit&&!npcData.helped&&npcWater(npcData)!==false){
      const pt=npcLandPoint(26,52);
      if(!pt)return;
      Object.assign(npcData,pt);
    }
    npcData.expiresAt ??= Date.now()+600000;
    const html='<div class="nurse-npc-pin" title="'+escapeHtml(npcData.name)+'">'+
      visitorSign(npcData)+
      '<canvas class="nurse-npc-canvas" width="52" height="72"></canvas></div>';
    const marker=createGlMarker(npcData.lat,npcData.lon,html,{zIndex:120,flat:false,onClick:()=>greetTraveler(npcData)});
    pokeCenterMarkers.push({id:npcData.id,data:npcData,marker});
    scheduleSpawnSave();
  }
  function updateVisitors(moved=false) {
    if(Opening.guided(state))return;
    if(Date.now()<firstWildAt || !surroundingsLoaded || !walker || !state.started || !lastTableResult?.rows.length) return;
    const now=Date.now(), here={lat:walker.lat,lon:walker.lon};
    const plan=PokeEco.arrivals(nextVisitorCheck,now);
    const fresh=moved && (!lastVisitorPoint || WorldApi.haversineMeters(here.lat,here.lon,lastVisitorPoint.lat,lastVisitorPoint.lon)>100);
    if(!fresh && !plan.count) return;
    nextVisitorCheck=fresh?now:plan.cursor;
    lastVisitorPoint=here;
    for(const npc of [...trainerNpcs]) if(npc.expiresAt<=now && npc.state==='idle' && npc!==pendingChallengeNpc) removeTrainerNpc(npc.id);
    for(const {data:n} of [...pokeCenterMarkers]) if(n.expiresAt<=now && !n.leaving) if(isAnyUiOverlayOpen()) n.expiresAt=now+30000; else departVisitor(n.id);
    for(const item of [...worldAssets]) if(item.kind==='item_ball' && item.expiresAt<=now && item.expiresAt!=null) removeWorldAsset(item);
    for(let i=0;i<(fresh?1:plan.count);i++) {
      rollVisitors(here);
      // Transient finds are additional to the weekly tiles. Never refill a cleared slot.
      if(!fresh && Math.random()<.12 && !worldAssets.some(a=>a.kind==='item_ball' && !a.staticId)) {
        const a=spawnOneWorldAsset(here.lat,here.lon,'item_ball');
        if(a) a.expiresAt=now+300000-(plan.count-i-1)*60000;
      }
    }
    scheduleSpawnSave();
  }
  const recentActions=new WeakMap();
  function recent(){
    if(!recentActions.has(state))recentActions.set(state,{});
    return recentActions.get(state);
  }
  function recognize(npc){
    const a=recent(),key={fisherman:'bigFish',breeder:'bond',ace_trainer:'wins',hiker:'climb'}[npc.kind];
    if(!key||!a[key]||Date.now()-a[key]>1800000)return;
    delete a[key];
    return {bigFish:'Hello again! That last catch of yours was enormous. Care to try your luck against my team?',
      bond:'Hi there! I can see how much your partner trusts you. Would you show me how you battle together?',
      wins:'Three wins in a row! I’d love a chance to break that streak. Ready for a battle?',
      climb:'Hello up there! That was quite a climb. Have you got enough energy left for a friendly battle?'}[key];
  }
  function rollVisitors(here) {
    if(Opening.guided(state)||(Opening.visitor(state) && !Journey.currentMatch(state)?.final)||(!state.bag.old_rod&&!state.contacts?.fisherman&&state.opening?.field<900))return;
    const trainee=gymStudent();
    if(trainee){
      if(!trainerNpcs.length && Math.random()<.85)gymVisitor(trainee,false);
      return;
    }
      // Swimming trainers can be met from either side of the shoreline.
      if (env.onWater && !trainerNpcs.some(n=>!n.gym?.final) && Math.random()<.32) {
        const pool=PokeEco.FieldRules.trainerPool({...env,localHour:WorldApi.getLocalTimeInfo(new Date(),env.utcOffsetSec,env.lon).hours},lastTableResult?.rows,true,false);
        if(PokeEco.FieldRules.chooseTrainer(pool)==='swimmer') spawnTrainerNpc(false,'swimmer');
      }
      if (!env.onWater) {
        const nearWalkPath = (env.osmTags || []).some(function (t) {
          return t === 'trail' || t === 'park' || t === 'forest' || t === 'garden' || t === 'bench';
        }) || env.biome === 'park' || env.biome === 'forest' || env.biome === 'grassland';
        const shore = env.nearWater || WorldApi.byShore(here.lat,here.lon,env.banks) || ['beach','water','freshwater','saltwater','wetland'].includes(env.biome) ||
          (env.osmTags || []).some(tag => ['pier','pond_river','waterfall','bridge'].includes(tag));
        const trainerChance = shore ? 0.24 : nearWalkPath ? 0.16 : 0.08;
        if (Math.random() < trainerChance && !trainerNpcs.some(n=>!n.gym?.final)) {
          const fishing=!!(state.contacts?.fisherman || state.bag.old_rod);
          const pool=PokeEco.FieldRules.trainerPool(env,lastTableResult?.rows,shore,fishing);
          const a=recent(),now=Date.now();
          const match=now>(a.cooldown||0)&&PokeEco.FieldRules.activityTrainer(a,shore,now);
          const previous=state.lastDefeatedClass;
          const bias=match&&match!==previous&&Math.random()<(match==='channeler' ? .12 : .38);
          const kind=bias?match:PokeEco.FieldRules.chooseTrainer(pool,Math.random(),previous);
          if(match&&kind===match)a.cooldown=now+180000;
          if(kind && !(kind==='fisherman' && state.fisherIntroPending)) spawnTrainerNpc(false,kind);
        }
        if(state.contacts?.chef&&Math.random()<.025)spawnTravelingChef(false);
        if(state.contacts?.fossil_maniac&&PokeEco.FieldJobs.fossilVisitor(state)&&Math.random()<.02)spawnTravelingFossilManiac(false);
        if(state.contacts?.nurse_joy&&!partyWipedOut()&&Math.random()<.015)spawnTravelingNurseJoy(false);
      }
  }
  function rememberDeparture() {
    if(PokeEco.clock.paused)return;
    if (!state?.started || state.fieldAwaySince) return;
    state.lastActiveAppTs = state.fieldAwaySince = Date.now();
    state.awayMail=(state.pokenavInbox||[]).map(m=>m.id);
    if (hasHydratedSpawns) savePersistedSpawns();
    else { snapshotSurroundings(); Storage.save(state); }
    // A visible report stays open across a quick app switch.
  }

  function resumeField(boot=false) {
    if(boot&&Array.isArray(state.awayReceipts))returnSummary=state.awayReceipts.slice();
    if(Opening.guided(state)){lastOpeningTick=Date.now();delete state.fieldAwaySince;delete state.awayMail;return;}
    if (!state?.started) return processPendingEventsOnOpen();
    if (!boot && !state.fieldAwaySince) return;
    const now=Date.now();
    if(!boot)cleanupExpiredMapSpawns(true);
    const since=state.fieldAwaySince || state.lastActiveAppTs || now;
    const away=Math.max(0,now-since);
    const before=new Set(state.awayMail || (state.pokenavInbox||[]).map(m=>m.id));
    delete state.fieldAwaySince;
    delete state.awayMail;
    const resting=state.activeIdleSession;
    if(resting?.modeId==='garden'&&since){
      resting.gardenAwayMs=(resting.gardenAwayMs||0)+Math.max(0,now-Math.max(since,resting.startedAt));
    }
    if(!activeBattle&&!trainerVictory&&!isCatchScreenActive())Progression.deliverContacts(state,now);
    reconciling=true;
    processPendingEventsOnOpen();
    if(!state.hatchQueue?.length && away<20000 && !state.eggs?.some(e=>e.hatchAt<=now && e.hatchAt>=since) && !Storage.careStays(state).some(stay=>stay.returned)) {
      reconciling=false;
      Storage.save(state);
      return;
    }
    const notes=[];
    const night=new Date(since+away/2);
    if(away>=8.5*3600000 && away<=16*3600000 && night.getHours()<7&&state.restDate!==Storage.getTodayKey()){
      state.restDate=Storage.getTodayKey();
      state.bag.razz_berry=(state.bag.razz_berry||0)+2;
      section('A good night’s rest',{item:'razz_berry',label:'Two Razz Berries from your partner'});
    }
    function section(title,...rows){notes.push({title,rows})}
    const portrait=mon=>({speciesId:mon.speciesId,shiny:!!mon.shiny,form:mon.form});
    // Idle sessions settle only through Finish, including after a cold start.
    const pkgs=state.foragingPackages||[];
    if (pkgs.length) {
      const finds=pkgs.flatMap(pkg=>pkg.finds||[]).map(f=>{
        const label=Data.ITEMS[f.id]?.name || Data.TREASURES_BY_ID?.[f.id]?.name || f.label || f.id;
        const coins=f.kind==='coins';
        return {item:coins?null:f.id,label:(f.finderName||f.monName||'Partner')+' · '+
          (coins?'₽'+(f.qty||100):(f.qty||1)+' × '+label)};
      });
      collectAllForagingPackages(true);
      if(finds.length) section('Party finds',...finds);
    }
    const babies=[];
    for(const egg of [...(state.eggs||[])]) {
      if (egg.hatchAt>Date.now()) continue;
      const hatched=hatchEggNow(egg.eggId,true);
      if(hatched)(state.hatchQueue??=[]).push({uid:hatched.mon.uid,size:egg.eggSize,dest:hatched.dest});
      if(hatched) babies.push({...portrait(hatched.mon),label:(hatched.mon.shiny?'Shiny ':'')+
        hatched.name+' · Lv. 1 · '+hatched.dest});
    }
    if(babies.length) section('Hatched',...babies);
    for(const message of state.pokenavInbox.filter(m=>m.caretakerReturn&&!m.claimed)){
      const mon=Storage.welcomeHome(state,message);
      if(!mon)continue;
      const dest=Storage.addCaughtPokemon(state,mon);
      section('Back from the Caretaker',{sender:'caretaker',...portrait(mon),label:(mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name)+
        ' · Lv. '+mon.level+' · '+dest});
    }
    const messages=state.pokenavInbox.filter(m=>!m.read && !before.has(m.id));
    if(messages.length) {
      const senders=new Map();
      for(const msg of messages) senders.set(msg.sender,(senders.get(msg.sender)||0)+1);
      section('New messages',...[...senders].map(([sender,n])=>({
        sender:PokeEco.Mail.contactOf(messages.find(m=>m.sender===sender)),label:(sender||'PokéNav')+' × '+n
      })));
    }
    if(notes.length){
      (state.awayReceipts??=[]).push(...notes);
      returnSummary=$('return-note').open?notes:state.awayReceipts.slice();
    }
    Storage.save(state);
    reconciling=false;
    if(notes.length) { renderProfileUI(); syncPokenavUnreadBadge(); showReturnNote(); }
    pendingReturn={away,now,after:now+900};
  }

  function settleFieldReturn(now) {
    if (!pendingReturn || document.hidden || !fieldReady || !map || !walker || !lastTableResult?.rows.length ||
        now<firstWildAt || !hasHydratedSpawns || now<pendingReturn.after || encounterScene.active || isCatchScreenActive()) return;
    if (state.activeIdleSession) return;
    if (!maySimulateField()) return;
    const visit=pendingReturn;
    pendingReturn=null;
    // Do not backfill a second session after the player spent time in a menu.
    mapSpawns=mapSpawns.filter(s=>{
      if (!s.departAt || s.departAt>now || s.encounter.landmarkId) return true;
      s.marker?.remove();
      return false;
    });
    cleanupExpiredMapSpawns();
    let kept=0;
    worldAssets=worldAssets.filter(a=>{
      if (a.kind!=='water_ripple') return true;
      if (a.expiresAt && a.expiresAt<=now) { a.marker?.remove(); return false; }
      kept++; return true;
    });
    const cap=getEffectiveSpawnCap();
    const plan=PokeEco.FieldReturn.population({...visit,config:debugConfig,
      cap:$('ctrl-auto-spawn-map')?.checked===false?0:cap,count:mapSpawns.length,
      park:env.parkDensity,lureUntil:state.lureUntil,flashUntil:isFlashActiveNow()?flashUntil:0,
      cooldown:postEncounterCooldownUntil,sea:openSea(),rippleSlots:rippleLimit()-kept,
      water:!!map && rippleLimit()>kept});
    for (const {age,remaining} of plan.ages) {
      if(mapSpawns.length>=cap) break;
      const spawn=spawnWildOnMap(false,null,{returnVisit:true,silentCry:true,isOverheadFlock:false});
      if (!spawn) continue;
      spawn.createdAt=now-Math.min(age,BURROWED_OVERWORLD_IDS.includes(spawn.encounter.speciesId)?10000:age);
      spawn.departAt=now+remaining;
    }
    for (const life of plan.ripples) {
      const spot=spawnOneWorldAsset(walker.lat,walker.lon,'water_ripple');
      if(spot) spot.expiresAt=now+life;
    }
    savePersistedSpawns();
    showReturnNote();
  }

  function showReturnNote() {
    if(state.activeIdleSession||!$('idle-summary-modal').hidden||!$('area-info-popup').hidden)return;
    if(encounterScene.active||fishingSession||fieldMoves.active)return;
    if(state.hatchQueue?.length)return revealNextEgg();
    if (!returnSummary.length || isCatchScreenActive() || document.querySelector('dialog[open]:not(#return-note)')) return;
    const panel=$('return-note');
    const copy=$('return-copy');
    if(!panel.open) copy.replaceChildren();
    for(const {title,rows} of returnSummary){
      const section=document.createElement('section'),heading=document.createElement('h3');
      heading.textContent=title;section.append(heading);
      for(const row of rows){
        const line=document.createElement('div'),label=document.createElement('span');
        line.className='reward-row';label.textContent=row.label;
        if(row.sender){
          const tag=document.createElement('span');tag.className='return-sender';tag.dataset.sender=row.sender;line.append(tag);
        }
        if(row.speciesId||row.item){
          const icon=new Image(32,32);icon.alt='';
          const src=row.speciesId?Data.getFallbackSpriteUrl(row.speciesId,row.shiny,row.form):GbaAssets.getItemIconUrl(row.item);
          if(src){icon.src=src;line.append(icon)}
        }
        line.append(label);section.append(line);
      }
      copy.append(section);
    }
    for (const icon of copy.querySelectorAll('[data-sender]:empty')) inboxUI.portrait(icon,icon.dataset.sender);
    if(activeIdleSummaryEncounters.length) {
      renderIdleEncounters(activeIdleSummaryEncounters,copy,panel);
      activeIdleSummaryEncounters=[];
    }
    returnSummary=[];
    panel.hidden=false;
    if (!panel.open) panel.showModal();
    copy.scrollTop=0;
  }

  function processPendingEventsOnOpen() {
    if(state?.started && !Opening.guided(state)){settleCare();}
    if (Opening.guided(state) || state?.opening?.field<300 || !state || !state.started) {
      syncPokenavUnreadBadge();
      if(state?.activeIdleSession)syncIdleLockOverlay();
      return;
    }
    const now = Date.now();
    let changed = false;
    // Give existing service contacts one stable name on their first visit after the update.
    for (const [kind, [oldName]] of Object.entries(services)) {
      if (state.contacts?.[kind] === oldName) {
        state.contacts[kind] = travelerName(kind);
        changed = true;
      }
    }
    // Natural HP Healing Over Time (8+ hours offline heals ALL Pokémon to 100% HP & cures status!)
    if (Combat && Combat.applyPassiveHpRegen) {
      const regen = Combat.applyPassiveHpRegen(state, now);
      if (regen.healedAny) changed = true;
    }
    if (!Array.isArray(state.pendingEvents)) state.pendingEvents = [];
    if (!Array.isArray(state.pokenavInbox)) state.pokenavInbox = [];

    state.pokenavInbox = state.pokenavInbox.filter(m => m && !String(m.id).startsWith('park_nests_') &&
      !m.idleMode);
    if (Progression.sync(state)) changed = true;
    if (Progression.reportEvolutions(state,env)) changed = true;
    const stillPending = [];
    state.pendingEvents.forEach(function (ev) {
      if (ev && (ev.unlockAt || 0) <= now) {
        if (!state.pokenavInbox.some(function (m) { return m.id === ev.id; })) {
          state.pokenavInbox.unshift({
            id: ev.id,
            sender: ev.sender || 'PokéNav',
            title: ev.title || 'New Message',
            body: ev.body || '',
            reward: ev.reward || null,
            claimed: false,
            date: Storage.getTodayKey(),
            read: false
          });
          changed = true;
        }
      } else if (ev) {
        stillPending.push(ev);
      }
    });
    state.pendingEvents = stillPending;

    // Birthday Presents from BOTH Professor Oak AND your Partner Pokémon (delivered silently to PokéNav Inbox!)
    const curYear = new Date().getFullYear();
    if (env.birthdayActive && state.lastBirthdayGiftYear !== curYear) {
      state.lastBirthdayGiftYear = curYear;
      const partner = getLeadPartner();
      const pName = partner ? (partner.nickname || (Data.SPECIES_BY_ID[partner.speciesId] && Data.SPECIES_BY_ID[partner.speciesId].name) || 'Your Partner') : 'Your Partner';
      state.pokenavInbox.unshift({
        id: 'birthday_oak_' + curYear,
        sender: 'Professor Oak',
        title: 'Happy Birthday, ' + (state.trainerName || 'Trainer') + '!',
        body: 'Congratulations on another wonderful year of Pokémon research! I sent over a little birthday supply pack: 5× Ultra Ball, 1× Poffin, and ₽1,000.',
        reward: { ultra_ball: 5, poffin: 1, pokedollars: 1000 },
        claimed: false,
        date: Storage.getTodayKey(),
        read: false
      });
      state.pokenavInbox.unshift({
        id: 'birthday_partner_' + curYear,
        sender: pName,
        title: pName + ' wrapped a Birthday Present for you!',
        body: pName + ' danced excitedly and nudged a hand-picked bundle into your hands: 3× Razz Berry and 1× Poffin!',
        reward: { razz_berry: 3, poffin: 1 },
        claimed: false,
        date: Storage.getTodayKey(),
        read: false
      });
      changed = true;
    }

    // Phase 4: Nature-Based 6-Slot Party Foraging (every 3+ hours away while offline -> 1-tap Party Finds pouch!)
    if (!Array.isArray(state.foragingPackages)) state.foragingPackages = [];
    const lastActive = state.lastActiveAppTs || now;
    const awayMs = now - lastActive;
    if (awayMs >= 3 * 3600000 && state.party && state.party.length > 0) {
      const numPkgs = Math.min(3, Math.floor(awayMs / (3 * 3600000)));
      for (let fp = 0; fp < numPkgs; fp++) {
        const pkg = Ecology.rollForagingPackage(state.party);
        if (pkg) state.foragingPackages.push(pkg);
      }
      changed = true;
    }
    state.lastActiveAppTs = now;

    if (changed) Storage.save(state);
    syncPokenavUnreadBadge();
    syncForagePouchButton();
    syncIdleLockOverlay();
    if (!$('area-info-popup').hidden && activePokenavTab==='inbox')renderPokenavInbox();
  }

  function settleCare(){
    const now=Date.now();
    let changed=false;
    // Phase 4: Traveling Caretaker 24-Hour Paid Stay Return (quietly waits inside PokéNav Inbox!)
    for(const stay of Storage.careStays(state)){
      if(stay.returned){if(Progression.nurseryOffer(state,stay))changed=true;continue;}
      if(now<stay.returnAt)continue;
      stay.returned = true;
      const mon = stay.mon;
      if (mon) {
        const before = mon.level || 5;
        const xp = Ecology.applyCaretakerTraining(stay);
        Progression.nurseryOffer(state,stay);
        const sp = Data.SPECIES_BY_ID[mon.speciesId];
        const mName = mon.nickname || (sp ? sp.name : 'Your Pokémon');
        Progression.reportLevel(state,mon,before);
        state.pokenavInbox.unshift({
          id:'caretaker_ret_'+stay.startedAt+'_'+mon.uid,careUid:mon.uid,
          sender: state.contacts?.caretaker || 'Traveling Caretaker', contact: 'caretaker',
          title: mName + ' is Ready to Come Home!',
          body: mName + ' is ready to come home!' + (stay.gainLevels ? '' : ' Our training earned ' + xp.toLocaleString() + ' XP.'),
          caretakerReturn: true,
          claimed: false,
          date: Storage.getTodayKey(),
          read: false
        });
        changed = true;
      }
    }

    if(changed){
      Storage.save(state);
      syncPokenavUnreadBadge();
    }
    if ($('area-info-popup') && !$('area-info-popup').hidden && activePokenavTab === 'inbox') {
      renderPokenavInbox();
    }
  }

  function syncForagePouchButton() {
    const btn = $('btn-forage-pouch');
    const pop = $('forage-popup-banner');
    const copy = $('forage-popup-copy');
    const pkgs = (state && Array.isArray(state.foragingPackages)) ? state.foragingPackages : [];
    // Keep legacy top-left floating button hidden; centered modal must be collected to dismiss
    if (btn) btn.hidden = true;
    if (!pop) return;
    if (!pkgs.length || !state || !state.started || activeTab !== 'play' || isCatchScreenActive() || state.activeIdleSession || getTopOpenBackModalId()) {
      pop.hidden = true;
      syncUniversalBackButton();
      return;
    }
    if (copy) {
      const lines = [];
      pkgs.forEach(function (pkg) {
        if (!pkg || !Array.isArray(pkg.finds)) return;
        pkg.finds.forEach(function (f) {
          const who = f.finderName || f.monName || 'Partner';
          const nat = f.finderNature || f.nature || 'Hardy';
          const qty = f.qty || 1;
          if (f.kind === 'coins') {
            lines.push('<div><strong>' + escapeHtml(who) + '</strong> (' + escapeHtml(nat) + '): +₽' + qty.toLocaleString() + '</div>');
          } else if (f.kind === 'treasure' && f.id) {
            const tName = (Data.TREASURES_BY_ID && Data.TREASURES_BY_ID[f.id] && Data.TREASURES_BY_ID[f.id].name) || f.label || f.id;
            lines.push('<div><strong>' + escapeHtml(who) + '</strong> (' + escapeHtml(nat) + '): ' + qty + '× ' + escapeHtml(tName) + '</div>');
          } else if (f.id) {
            const iName = (Data.ITEMS && Data.ITEMS[f.id] && Data.ITEMS[f.id].name) || f.label || f.id;
            lines.push('<div><strong>' + escapeHtml(who) + '</strong> (' + escapeHtml(nat) + '): ' + qty + '× ' + escapeHtml(iName) + '</div>');
          }
        });
      });
      copy.innerHTML =
        '<strong>Party Finds Ready!</strong><br/>' +
        'Your Party found <strong>' + pkgs.length + ' package' + (pkgs.length > 1 ? 's' : '') + '</strong> while you were away!' +
        (lines.length ? ('<div class="forage-finds-list">' + lines.join('') + '</div>') : '');
    }
    pop.hidden = false;
    syncUniversalBackButton();
  }

  function collectAllForagingPackages(quiet=false) {
    if (!state || !state.started) return;
    const pkgs = Array.isArray(state.foragingPackages) ? state.foragingPackages : [];
    if (!pkgs.length) {
      syncForagePouchButton();
      return;
    }
    pkgs.forEach(function (pkg) {
      if (!pkg || !Array.isArray(pkg.finds)) return;
      pkg.finds.forEach(function (f) {
        const qty = f.qty || 1;
        if (f.kind === 'coins') {
          state.pokedollars = (state.pokedollars || 0) + (f.qty || 100);
        } else if (f.kind === 'treasure' && f.id) {
          state.treasures[f.id] = (state.treasures[f.id] || 0) + qty;
        } else if (f.id) {
          state.bag[f.id] = (state.bag[f.id] || 0) + qty;
        }
      });
    });
    state.foragingPackages = [];
    // The return path saves the credit and its receipt together below.
    if(!quiet||!reconciling)Storage.save(state);
    if (quiet) { syncForagePouchButton(); return; }
    syncForagePouchButton();
    renderProfileUI();
    if (activeTab === 'storage' || activeTab === 'bag') renderStorage();
    if (activeTab === 'mart') renderMart();
    if (SoundFx && SoundFx.playSpawnChime) SoundFx.playSpawnChime({ volume: 0.7 });
  }

  function togglePokenavPopup(forceTab) {
    const pop = $('area-info-popup');
    if (!pop) return;
    if (!fieldReady) return;
    if (forceTab) {
      pop.hidden = false;
      switchPokenavTab(forceTab);
      return;
    }
    pop.hidden = !pop.hidden;
    if (!pop.hidden) {
      switchPokenavTab('radar');
    }
  }

  function renderPokenavMissions() {
    const list = $('pokenav-missions-list');
    if (!list) return;
    if (!Missions || !state || !state.started) {
      list.innerHTML = '<div class="help-text">Start your journey with Professor Oak to unlock PokéNav Missions!</div>';
      return;
    }
    missionBoard.render();
  }

  function switchPokenavTab(tab) {
    const idleAvailable=IdleModes.getModeList().some(m=>IdleModes.unlocked(state,m.id));
    $('pokenav-tabs').querySelector('[data-pnav="idle"]').hidden=!idleAvailable;
    if(tab==='idle'&&!idleAvailable)tab='radar';
    if(tab==='radar')rareChoice=[];
    if (!inboxUI.inDex()) inboxUI.close();
    activePokenavTab = tab || 'radar';
    $('area-info-popup').scrollTop = 0;
    if ($('pokenav-tabs')) {
      $('pokenav-tabs').querySelectorAll('.pokenav-tab-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-pnav') === activePokenavTab);
      });
    }
    if ($('pnav-panel-radar')) $('pnav-panel-radar').hidden = activePokenavTab !== 'radar';
    if ($('pnav-panel-idle')) $('pnav-panel-idle').hidden = activePokenavTab !== 'idle';
    if ($('pnav-panel-missions')) $('pnav-panel-missions').hidden = activePokenavTab !== 'missions';
    if ($('pnav-panel-inbox')) $('pnav-panel-inbox').hidden = activePokenavTab !== 'inbox';

    if (activePokenavTab === 'radar') renderAreaInfoPopup();
    else if (activePokenavTab === 'idle') renderPokenavIdleModes();
    else if (activePokenavTab === 'missions') missionBoard.render(true);
    else if (activePokenavTab === 'inbox') renderPokenavInbox();

  }

  // Idle lessons and one active session at a time.
  let idleLockTickerId = null;
  let activeIdleSummaryEncounters = [];

  function braceletClock(ms) {
    const seconds = Math.ceil(ms / 1000);
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }

  function renderPokenavIdleModes(selected) {
    const box = $('pokenav-idle-list');
    if (!box || !IdleModes) return;
    if (!state || !state.started) {
      box.innerHTML = '<div class="help-text">Create your Trainer Profile first to start hands-free Idle Modes!</div>';
      return;
    }
    const daily = ensureTodayDaily();
    const modes = IdleModes.getModeList().filter(m=>IdleModes.unlocked(state,m.id));
    if(!modes.some(m=>m.id===selected))selected=null;
    box.innerHTML = '';

    box.scrollTop = 0;
    box.classList.toggle('mode-grid', !selected);
    if(!selected){
      const lesson=IdleModes.nextLesson(state);
      const info=document.createElement('div');
      info.className='idle-mode-card idle-lesson';
      info.textContent='Start an activity, put your phone away and return to collect the results. Only one activity can run at a time.';
      if(!modes.length&&!lesson)info.textContent='There are no idle activities available yet.';
      box.append(info);
      if(state.trailDiscoveries?.length){
        const review=document.createElement('button');
        review.className='primary-btn idle-lesson';
        review.textContent='Trail discoveries · '+state.trailDiscoveries.length;
        review.onclick=()=>{
          $('idle-summary-title').textContent='Trail discoveries';
          $('idle-summary-body').replaceChildren();
          $('idle-summary-modal').hidden=false;
          trailPage();
        };
        box.append(review);
      }
      if(lesson){
        const card=document.createElement('div');
        card.className='idle-mode-card idle-lesson';
        const title=document.createElement('strong');
        title.textContent=lesson.title;
        card.append(title,document.createElement('br'),lesson.detail,document.createElement('br'),lesson.progress);
        if(lesson.ready){
          const learn=document.createElement('button');
          learn.textContent='Unlock '+IdleModes.MODE_META[lesson.modeId].name;
          learn.className='primary-btn new-content';
          learn.onclick=()=>{
            if(IdleModes.learn(state,lesson.modeId)) Storage.save(state);
            renderPokenavIdleModes(lesson.modeId);
          };
          card.append(learn);
        }
        box.append(card);
      }
    }
    modes.forEach(function (m) {
      if (!selected) {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.dataset.mode = m.id;
        tile.innerHTML = idleModeIcon(m, 38) + '<strong>' + escapeHtml(m.name) + '</strong>';
        const rate=document.createElement('small');
        const benefit={auto_catch:'Catch while walking',trail_hike:'Find supplies and encounters',gym_workout:'Train solo or share XP',study_focus:'Research and friendship',cafe_meal:'Grow closer over a meal',garden:'Grow a garden while you’re away',social:'Gather a picnic treat'};
        const info=document.createElement('span');
        info.textContent=benefit[m.id]||m.desc;
        tile.append(info);
        const used=!state.devMode&&(['garden','social','gym_workout'].includes(m.id)&&daily[m.id+'Done']||
          m.id==='auto_catch'&&!IdleModes.braceletRemaining(daily)||m.id==='cafe_meal'&&daily.cafeModesUsed>=2);
        rate.textContent=used?'Available tomorrow':m.minDurationMinutes+' min · '+IdleModes.frequency(m.id);
        tile.append(rate);
        tile.addEventListener('click', () => renderPokenavIdleModes(m.id));
        box.appendChild(tile);
        return;
      }
      if (selected !== m.id) return;
      const back = document.createElement('button');
      back.type = 'button';
      back.textContent = '‹ All modes';
      back.addEventListener('click', () => renderPokenavIdleModes());
      box.appendChild(back);
      const card = document.createElement('div');
      card.className = 'idle-mode-card';

      let dailyLocked = false;
      let limitBadge = ['social','garden'].includes(m.id)?m.costNote:IdleModes.frequency(m.id)+' · '+m.costNote;
      if (m.id === 'auto_catch') {
        const left = IdleModes.braceletRemaining(daily);
        dailyLocked = !state.devMode && left <= 0;
        limitBadge = state.devMode ? 'Unlimited in developer mode'
          : braceletClock(left) + ' left today · ' + (left < 300000 ? 'Use the remaining time' : '5 min minimum');
      } else if (m.id === 'cafe_meal') {
        const used = daily.cafeModesUsed || 0;
        dailyLocked = used >= 2;
        limitBadge = (2 - used) + ' meals left today · 15 min minimum';
      } else if(!state.devMode && ['garden','social','gym_workout'].includes(m.id) && daily[m.id+'Done']){
        dailyLocked=true;
        limitBadge='Once a day · Available again tomorrow';
      }

      card.innerHTML =
        '<div class="idle-mode-head">' +
          '<strong>' + idleModeIcon(m, 26) + ' ' + escapeHtml(m.name) + '</strong>' +
        '</div>' +
        '<div class="idle-mode-cost">' + escapeHtml(limitBadge) + '</div>' +
        '<div class="idle-mode-desc">' + escapeHtml(m.desc) + '</div>';
      if(!state.friendshipIntroduced && ['garden','gym_workout'].includes(m.id)){
        const hint=document.createElement('div');
        hint.textContent='Meet the Caretaker before earning friendship.';
        card.append(hint);
      }

      // Per-mode configuration UI
      const cfgWrap = document.createElement('div');
      cfgWrap.className = 'idle-config-row';

      let getConfig = function () { return {}; };
      let targetMins = m.defaultTargetMinutes;

      if (m.id === 'auto_catch') {
        const capToggle = document.createElement('label');
        capToggle.innerHTML = '<input type="checkbox" class="ac-use-caps" /> Limit balls by type';
        cfgWrap.appendChild(capToggle);
        const capsGrid = document.createElement('div');
        capsGrid.className = 'idle-ball-caps';
        capsGrid.hidden = true;
        const capInputs = {};
        IdleModes.AUTO_CATCH_ALLOWED_BALLS.forEach(function (bid) {
          const it = Data.ITEMS[bid];
          const owned = (state.bag && state.bag[bid]) || 0;
          const row = document.createElement('div');
          row.className = 'idle-ball-cap-row';
          row.innerHTML = '<span>' + escapeHtml((it ? it.name : bid).replace(' Ball', '')) + ' (' + owned + ')</span>';
          const inp = document.createElement('input');
          inp.type = 'number';
          inp.min = '0';
          inp.max = String(owned);
          inp.value = String(owned);
          capInputs[bid] = inp;
          row.appendChild(inp);
          capsGrid.appendChild(row);
        });
        capToggle.querySelector('input').addEventListener('change', function (ev) {
          capsGrid.hidden = !ev.target.checked;
        });
        card.appendChild(cfgWrap);
        card.appendChild(capsGrid);
        getConfig = function () {
          const useCaps = capToggle.querySelector('input').checked;
          if (!useCaps) return { ballCaps: null };
          const ballCaps = {};
          Object.keys(capInputs).forEach(function (bid) {
            ballCaps[bid] = Math.max(0, parseInt(capInputs[bid].value, 10) || 0);
          });
          return { ballCaps: ballCaps };
        };
      } else if (m.id === 'gym_workout') {
        const sel = document.createElement('select');
        (state.party || []).forEach(function (mon) {
          const sp = Data.SPECIES_BY_ID[mon.speciesId];
          const opt = document.createElement('option');
          opt.value = mon.uid;
          opt.textContent = (mon.nickname || (sp ? sp.name : 'Pokémon')) + ' (Lv.' + mon.level + (mon.uid === state.partnerUid ? ' · Partner' : '') + ')';
          sel.appendChild(opt);
        });
        cfgWrap.innerHTML = '<span>Train:</span>';
        cfgWrap.appendChild(sel);
        card.appendChild(cfgWrap);
        const label=document.createElement('label'),share=document.createElement('input');
        share.type='checkbox';share.checked=state.battleExpShare!==false;
        label.append(share,' Exp. Share · train the whole party');
        card.append(label);
        getConfig=()=>({trainUid:sel.value,shareXP:share.checked});
      } else if (m.id === 'study_focus') {
        const selD = document.createElement('select');
        [25, 50, 90].forEach(function (mins) {
          const opt = document.createElement('option');
          opt.value = String(mins);
          opt.textContent = mins + ' min Focus Block';
          selD.appendChild(opt);
        });
        cfgWrap.innerHTML = '<span>Timer:</span>';
        cfgWrap.appendChild(selD);
        card.appendChild(cfgWrap);
        getConfig = function () {
          targetMins = Number(selD.value) || 25;
          return { focusMinutes: targetMins };
        };
      } else if (m.id === 'cafe_meal') {
        const hasRazz = (state.bag && state.bag.razz_berry) || 0;
        const hasPinap = (state.bag && state.bag.pinap_berry) || 0;
        const selB = document.createElement('select');
        selB.innerHTML = !state.friendshipIntroduced ? '<option value="">Meet the Caretaker to share berries</option>' :
          '<option value="">No Berry (Standard meal)</option>' +
          (hasRazz > 0 ? ('<option value="razz_berry">Spend 1× Razz Berry (own ' + hasRazz + ')</option>') : '') +
          (hasPinap > 0 ? ('<option value="pinap_berry">Spend 1× Pinap Berry (own ' + hasPinap + ')</option>') : '');
        cfgWrap.appendChild(selB);
        card.appendChild(cfgWrap);
        getConfig = function () { return { usedBerryId: selB.value || null }; };
      }

      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = dailyLocked ? '' : 'primary-btn';
      startBtn.disabled = dailyLocked || !!state.activeIdleSession || !!state.savedTrail;
      if(state.savedTrail){
        card.append('Finish your saved hike before starting another activity.');
        if(m.id==='trail_hike'&&trailRecord()?.phase==='paused'){
          const finish=document.createElement('button');
          finish.textContent='Finish paused hike';
          finish.onclick=()=>{ $('area-info-popup').hidden=true;trailAction('finish') };
          card.append(finish);
        }
      }
      let routeChoice;
      if(m.id==='trail_hike'){
        const label=document.createElement('label');
        routeChoice=document.createElement('input');
        routeChoice.type='checkbox';
        label.append(routeChoice,' Keep my GPS route on this device for a map. Viewing it loads online map tiles. The exported route may reveal my location.');
        card.append(label);
        const note=document.createElement('p');card.append(note);
        note.textContent='Checking offline availability…';
        checkTrailCache().then(ok=>{trailReady=ok;note.textContent=ok?'✓ Ready offline · Open the game at turns to save distance.':'Offline access unverified. Stay connected until ready.'});
      }
      startBtn.textContent = dailyLocked ? 'Available tomorrow' : ('Start ' + m.name);
      startBtn.addEventListener('click', function () {
        const cfg = getConfig()||{};
        if(routeChoice)cfg.recordRoute=routeChoice.checked;
        startIdleSession(m.id, cfg, targetMins);
      });
      card.appendChild(startBtn);
      box.appendChild(card);
    });
  }

  const Trail=PokeEco.Trail;
  let trailBusy=false,trailStatus='',trailReady=false;
  async function checkTrailCache(){
    const worker=navigator.serviceWorker?.controller;
    if(!worker)return false;
    const channel=new MessageChannel();
    return new Promise(resolve=>{
      const end=ok=>{clearTimeout(timer);channel.port1.close();resolve(ok)};
      const timer=setTimeout(()=>end(false),2500);
      channel.port1.onmessage=e=>end(e.data===true);
      worker.postMessage('check-trail',[channel.port2]);
    });
  }
  function recordHikeSky(){
    const session=state?.activeIdleSession;
    if(!session?.trailId||simulation||trailRecord()?.phase!=='active')return;
    if(PokeEco.Adventure.rememberSky(session,env))Storage.save(state);
  }
  function trailRecord(){
    try{return Trail.read(Trail.session(state)?.trailId)}catch{return null}
  }
  function restoreTrail(){
    const sess=Trail.session(state),t=trailRecord();
    const bar=$('trail-banner');
    bar.hidden=true;
    if(!sess||state.activeIdleSession&&!state.activeIdleSession.trailId)return;
    if(!t){
      state.savedTrail=sess;state.activeIdleSession=null;
      bar.hidden=false;bar.textContent='Checkpoint unavailable · End hike';
      return;
    }
    if(t.phase==='active'){
      state.activeIdleSession=sess;state.savedTrail=null;
    }else{
      state.savedTrail=sess;state.activeIdleSession=null;
      bar.hidden=false;
      bar.textContent=Trail.km(t)+' · '+(t.phase==='paused'?'Continue hike':navigator.onLine?'Claim hike rewards':'Hike saved offline');
    }
  }
  function onTrailOpen(){
    if(!Trail.session(state))return;
    restoreTrail();
    if(trailRecord()?.phase==='active')trailAction('save');
    syncIdleLockOverlay();
  }
  async function claimHike(){
    const t=trailRecord(),session=state.savedTrail;
    if(!navigator.onLine||!session||t?.phase!=='pending')return;
    const run=()=>{
      if(Trail.session(Trail.save())?.trailId!==t.id||Trail.read(t.id)?.phase!=='pending')throw Error('Hike already processed. Reopen the game.');
      const before=JSON.stringify(state);
      try{
        state.activeIdleSession={...session,walk:t,startedAt:Date.now()-t.elapsed};
        state.savedTrail=null;
        const hiker=getLeadPartner();
        if(hiker){
          const book=hiker.playground??={};
          book.longestHike=Math.max(book.longestHike||0,t.meters);
        }
        const result=finishIdleSession(false,true);
        if(result){
          PokeEco.Adventure.hike(state,t,result,session.startEnvSnapshot,session.skies);
          const finds=result.manualEncounters.map(({species,routeEnv,...enc},i)=>({...enc,trailKey:t.id+'-'+i}));
          state.trailDiscoveries=finds.concat(state.trailDiscoveries||[]);
        }
        if(!result||!Storage.save(state))throw Error('Unable to save rewards. Free some device storage and try again.');
        Trail.remove(t.id);
        syncIdleLockOverlay();renderProfileUI();openIdleSummaryModal(result);
      }catch(error){
        if(Trail.session(Trail.save())?.trailId===t.id)state=JSON.parse(before);
        throw error;
      }
    };
    return navigator.locks?navigator.locks.request('eco-hike',run):run();
  }
  async function trailAction(action){
    if(trailBusy)return;
    const t=trailRecord();
    if(!t)return;
    trailBusy=true;
    try{
      if(action==='pause'&&!await askGame('Pause your hike and return to the map? Travel during the break won’t count.'))return;
      if(action==='finish'&&!await askGame('Finish your hike here? Your discoveries will be saved until you claim them.'))return;
      if(action==='claim')return await claimHike();
      trailStatus='Checking GPS…';
      const next=await Trail.capture(t,action);
      trailStatus=next.notice||(navigator.onLine?'Checkpoint saved.':'Your PokéNav saved your progress offline.');
      restoreTrail();
      if(action==='resume')recordHikeSky();
      Storage.save(state);
      if(next.phase==='pending')showToast(navigator.onLine?'Hike saved. Tap Claim hike rewards when ready.':'Your PokéNav saved this hike. Claim your rewards when you’re back online.');
    }catch(e){trailStatus=e.message;if(!state.activeIdleSession)showToast(e.message)}
    finally{trailBusy=false;syncIdleLockOverlay()}
  }

  async function startIdleSession(modeId, config, targetMinutesOverride) {
    if(trip)return showToast('Return from your visit before starting an Idle Mode.');
    if (!state || !state.started || !IdleModes) return;
    if (state.activeIdleSession) {
      syncIdleLockOverlay();
      return;
    }
    const meta = IdleModes.MODE_META[modeId];
    if(!IdleModes.getModeList().includes(meta)||!IdleModes.unlocked(state,modeId))return;
    const daily = ensureTodayDaily();
    if(!state.devMode&&['garden','social','gym_workout'].includes(modeId)&&daily[modeId+'Done'])
      return showToast('You’ve finished this activity for today.');
    const timed = modeId === 'auto_catch' && !state.devMode;
    const remaining = timed ? IdleModes.braceletRemaining(daily) : null;
    if (timed && remaining <= 0) {
      showToast('Auto-Catch time resets at midnight.');
      return;
    }
    if (modeId === 'cafe_meal' && (daily.cafeModesUsed || 0) >= 2) {
      showToast('Café & Meal Mode daily limit reached (2/2).');
      return;
    }
    if(state.savedTrail||trailBusy)return;
    if (modeId === 'auto_catch') {
      const anyAllowed = IdleModes.AUTO_CATCH_ALLOWED_BALLS.some(function (b) { return (state.bag[b] || 0) > 0; });
      if (!anyAllowed) {
        showToast('You need a general Poké Ball for Auto-Catch.');
        return;
      }
      if (config?.ballCaps && !IdleModes.AUTO_CATCH_ALLOWED_BALLS.some(id => config.ballCaps[id] && state.bag[id])) {
        showToast('Allow at least one ball you own.');
        return;
      }
    }
    if (modeId === 'cafe_meal') {
      if (config && config.usedBerryId && (state.bag[config.usedBerryId] || 0) > 0) {
        state.bag[config.usedBerryId] -= 1;
      } else if (config) {
        config.usedBerryId = null;
      }
      daily.cafeModesUsed = (daily.cafeModesUsed || 0) + 1;
    }

    let hike;
    if(modeId==='trail_hike'){
      trailBusy=true;
      try{
        const owner=state;
        showToast('Checking GPS for the start of your hike…');
        const point=await Trail.fix();
        if(owner!==state||state.activeIdleSession||state.savedTrail||$('area-info-popup').hidden)return;
        hike=Trail.start(point,undefined,!!config?.recordRoute);
        trailStatus='Open the game at turns or save a checkpoint. Vehicle travel won’t count.';
      }catch(e){return showToast('Hike did not start. '+e.message)}
      finally{trailBusy=false}
    }
    const startLat = hike?hike.last.lat:walker ? walker.lat : (env.lat || 0);
    const startLon = hike?hike.last.lon:walker ? walker.lon : (env.lon || 0);
    const targetMin = targetMinutesOverride || meta.defaultTargetMinutes;

    state.activeIdleSession = {
      modeId: modeId,trailId:hike?.id,
      startedAt: Date.now(),
      minDurationMinutes: timed ? Math.min(meta.minDurationMinutes, remaining / 60000) : meta.minDurationMinutes,
      braceletLimitMs: remaining,
      braceletPriorMs: timed ? daily.braceletClaimsMs || 0 : 0,
      unlimited: !!state.devMode,
      targetDurationMinutes: targetMin,
      startCoords: { lat: startLat, lon: startLon },
      startEnvSnapshot: {
        biome: env.biome,
        osmTags: (env.osmTags || []).slice(),localName:env.localName,locality:env.locality,
        nearWater: !!env.nearWater,
        areaName: env.areaName || ''
      },
      config: config || {}
    };
    if(hike&&hike.points){
      state.activeIdleSession.skies=[];
      if(!simulation)PokeEco.Adventure.rememberSky(state.activeIdleSession,env);
    }
    if(hike)Object.assign(state.activeIdleSession.startEnvSnapshot, Object.fromEntries(
      ['season','weather','thunderstorm','tempC','humidity','time','utcOffsetSec','rainHistory','windKmh','soilMoisture','dust','elevationM'].map(k=>[k,env[k]])));
    const interruptedWalk=state.currentWalk;
    if(hike)PokeEco.Walks.cancel(state);
    else PokeEco.Walks.finish(state);
    if(!Storage.save(state)){if(hike){Trail.remove(hike.id);state.currentWalk=interruptedWalk;}state.activeIdleSession=null;return showToast('Session could not be saved. Check device storage.')}
    if ($('area-info-popup')) $('area-info-popup').hidden = true;
    syncIdleLockOverlay();
  }

  function syncIdleLockOverlay() {
    const overlay = $('idle-lock-overlay');
    restoreTrail();
    const hiking=!!state?.activeIdleSession?.trailId;
    overlay.toggleAttribute('data-hike',hiking);
    $('trail-checkpoint').hidden=!hiking;
    $('trail-discard').hidden=!hiking;
    $('btn-idle-cancel').textContent=hiking?'Close hike':'Cancel Session';
    $('btn-idle-finish').textContent=hiking?'Finish & claim later':'End & Claim Results';
    if (!overlay || !IdleModes) return;
    if (idleLockTickerId) {
      clearInterval(idleLockTickerId);
      idleLockTickerId = null;
    }
    const sess = state && state.activeIdleSession;
    if (!sess) {
      overlay.hidden = true;
      SoundFx.setIdleMuted(false);
      $('idle-mute').textContent='Mute';
      $('idle-mute').setAttribute('aria-pressed','false');
      return;
    }
    const meta = IdleModes.MODE_META[sess.modeId] || IdleModes.MODE_META.trail_hike;
    if ($('idle-lock-icon')) $('idle-lock-icon').innerHTML = idleModeIcon(meta, 48);
    const pet=state.party.find(p=>p.uid===sess.config?.trainUid)||getLeadPartner();
    const companions=sess.modeId==='social'||sess.modeId==='cafe_meal'?state.party:pet?[pet]:[];
    $('idle-lock-icon').dataset.scene=sess.modeId;
    $('idle-lock-icon').innerHTML=companions.map(m=>'<img class="activity-mon" alt="" src="'+Data.getGen5AnimatedUrl(m.speciesId,m.shiny,false,m.form)+'">').join('')+
      (sess.modeId==='garden'?itemIconImg('razz_berry',36)+' Garden · '+(state.gardenBlooms||0):'');
    if(sess.modeId==='garden'){
      const pic=document.createElement('canvas');
      pic.width=640;pic.height=400;
      const ctx=pic.getContext('2d');ctx.scale(2,2);ctx.imageSmoothingEnabled=false;
      $('idle-lock-icon').replaceChildren(pic);
      PokeEco.Adventure.gardenPic(ctx,state,Math.floor((sess.gardenAwayMs||0)/60000)).catch(()=>pic.remove());
    }
    if ($('idle-lock-title')) $('idle-lock-title').textContent = meta.name;

    function updateTick() {
      const sNow = state && state.activeIdleSession;
      if (!sNow) { overlay.hidden = true; return; }
      if(sNow.trailId){
        const t=trailRecord();
        $('idle-lock-title').textContent='Trail & Hike';
        $('idle-lock-timer').textContent=t?Trail.summary(t):'Checkpoint unavailable';
        $('idle-lock-msg').textContent=trailStatus;
        $('idle-lock-meta').textContent=(trailReady?'✓ Ready offline':'Offline access unverified')+' · 120 m and 15 min minimum';
        $('btn-idle-finish').disabled=trailBusy||!t||Trail.elapsed(t)<900000;
        $('trail-checkpoint').disabled=trailBusy;
        return;
      }
      const timed = sNow.modeId === 'auto_catch' && !sNow.unlimited;
      const elapsedMs = sNow.modeId==='garden'?(sNow.gardenAwayMs||0):timed ? IdleModes.braceletElapsed(sNow, Date.now()) : Math.max(0, Date.now() - sNow.startedAt);
      const elapsedSec = Math.floor(elapsedMs / 1000);
      const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
      const ss = String(elapsedSec % 60).padStart(2, '0');
      const minNeedSec = Math.round((sNow.minDurationMinutes || 15) * 60000) / 1000;
      const remMin = Math.max(0, Math.ceil((minNeedSec - elapsedMs / 1000) / 60));
      if ($('idle-lock-timer')) $('idle-lock-timer').textContent = mm + ':' + ss + ' elapsed';
      if ($('idle-lock-msg')) {
        $('idle-lock-msg').textContent = elapsedMs < minNeedSec * 1000
          ? 'Claim in ' + remMin + ' min. You can close the app.'
          : 'Ready to claim.';
      }
      if ($('idle-lock-meta')) {
        $('idle-lock-meta').textContent = sNow.modeId==='garden'?'Time away · Meal 15 min · Study 25 min · Picnic 30 min · Bloom 2 h · Décor 4 h · Rare guest 8 h' : timed
          ? braceletClock((sNow.braceletLimitMs ?? 7200000) - elapsedMs) + ' left · Attempts: ' +
            IdleModes.braceletAttempts({ braceletPriorMs: sNow.braceletPriorMs, claimedMs: elapsedMs })
          : 'Target · ' + (sNow.targetDurationMinutes || 30) + ' min';
      }
      if ($('btn-idle-finish')) {
        $('btn-idle-finish').disabled = elapsedMs < minNeedSec * 1000;
      }
    }

    overlay.hidden = false;
    updateTick();
    idleLockTickerId = setInterval(updateTick, 1000);
  }

  function finishIdleSession(devSimulateFull,report=false) {
    if (!state || !state.activeIdleSession || !IdleModes) return;
    const sess = Object.assign({}, state.activeIdleSession);
    if(sess.modeId==='garden'&&!devSimulateFull){
      if(!(sess.gardenAwayMs>=IdleModes.MODE_META.garden.minDurationMinutes*60000))return showToast('Let your garden grow with the game closed.');
      sess.baseStartedAt=sess.startedAt;
      sess.startedAt=Date.now()-sess.gardenAwayMs;
    }
    if (devSimulateFull) {
      sess.simulatedMinOverride = sess.targetDurationMinutes || 30;
    }
    const endCoords = sess.walk?.last || (walker ? { lat: walker.lat, lon: walker.lon } : sess.startCoords);
    const now = Date.now();
    const daily = ensureTodayDaily();
    if (sess.modeId === 'auto_catch' && !sess.unlimited) {
      sess.claimedMs = IdleModes.braceletElapsed(sess, now);
      if (sess.claimedMs < Math.round(sess.minDurationMinutes * 60000)) return;
      sess.attemptLimit = IdleModes.braceletAttempts(sess);
    }
    const res = IdleModes.resolveSession(sess, endCoords, env, state);
    if(sess.modeId==='garden'){
      const minutes=devSimulateFull?res.elapsedMin:Math.floor(sess.gardenAwayMs/60000);
      res.elapsedMin=minutes;
      res.highlights.push(PokeEco.Adventure.garden(state,minutes,getLeadPartner(),sess,env));
    }
    daily[sess.modeId+'Done']=true;
    const key=idleArea(sess.startCoords||endCoords||env);
    state.familiarModes=[{key,id:sess.modeId},...(state.familiarModes||[]).filter(p=>p.key!==key)].slice(0,40);
    PokeEco.FieldJobs.record(state,'idle',{mode:sess.modeId,minutes:res.elapsedMin});
    IdleModes.settleBracelet(sess, daily, now);
    state.activeIdleSession = null;
    state.idleCompletedCount = (state.idleCompletedCount || 0) + 1;
    if(['garden','cafe_meal'].includes(sess.modeId))PokeEco.FieldJobs.record(state,'cafe');
    if(sess.walk)return res;
    Storage.save(state);
    syncIdleLockOverlay();
    renderProfileUI();
    if (activeTab === 'storage' || activeTab === 'bag') renderStorage();
    if (res.spawnChefNpc) spawnTravelingChef(true);
    if (report) return res;
    openIdleSummaryModal(res);
  }

  async function cancelIdleSession() {
    if (!state || !state.activeIdleSession) return;
    const session = state.activeIdleSession;
    if(session.trailId)return trailAction('pause');
    if (!await askGame(session.modeId === 'auto_catch' && !session.unlimited
      ? 'Cancel without rewards? Only elapsed time is used.'
      : 'Stop early? This session will end without rewards and won’t use a daily completion.')) return;
    IdleModes.settleBracelet(session, ensureTodayDaily(), Date.now());
    state.activeIdleSession = null;
    Storage.save(state);
    syncIdleLockOverlay();
    showToast('Idle Mode session canceled.');
  }

  function openIdleSummaryModal(res) {
    const modal = $('idle-summary-modal');
    const title = $('idle-summary-title');
    const body = $('idle-summary-body');
    const encBox = $('idle-summary-encounters');
    if (!modal || !body || !encBox) return;

    if (title) title.innerHTML = itemIconImg(res.icon, 28) + ' ' + escapeHtml(res.modeName) + ' Complete!';
    body.innerHTML=idleRewardLines(res);
    const page=state.adventure?.recent?.[0];
    SoundFx?.playEffect(res.modeId==='garden'&&page?.newDecor?'base_decor':'idle_reward',.36);
    if((res.modeId==='trail_hike'&&page?.points)||(res.modeId==='garden'&&page?.kind==='garden')){
      const open=document.createElement('button');open.className='primary-btn';
      open.textContent=page.points?'View trail map':'Visit Secret Base';
      open.onclick=()=>PokeEco.Adventure.view(page,state);body.append(open);
    }
    encBox.replaceChildren();
    if(res.modeId==='garden'&&state.baseVisitor)addBaseVisitorButton(encBox);
    if(res.modeId==='trail_hike'&&state.trailDiscoveries?.length)trailPage();
    else renderIdleEncounters(res.manualEncounters||[],encBox,modal,res.modeName);
    modal.hidden=false;
  }

  function idleRewardLines(res) {
    const lines = [];
    lines.push('<strong>Session Duration:</strong> ' + res.elapsedMin + ' min');
    if (res.simulatedMeters > 0) {
      lines.push('<strong>Walked Distance:</strong> ' + (res.simulatedMeters / 1000).toFixed(2) + ' km' + (res.eggMinutesReduced > 0 ? (' (Eggs -' + res.eggMinutesReduced + ' min!)') : ''));
    }
    if (res.caughtMons && res.caughtMons.length) {
      lines.push('<strong>Auto-Caught (' + res.caughtMons.length + '):</strong> ' +
        res.caughtMons.map(function (c) { return (c.shiny ? '★ ' : '') + c.name + ' Lv.' + c.level; }).join(', '));
    }
    if (res.coinsEarned > 0) lines.push('<strong>Earned:</strong> +₽' + res.coinsEarned.toLocaleString());
    if (res.itemsEarned && res.itemsEarned.length) {
      lines.push('<strong>Items Found:</strong> ' + res.itemsEarned.map(function (it) { return it.qty + '× ' + it.name; }).join(', '));
    }
    if (res.xpSummary && res.xpSummary.length) {
      res.xpSummary.forEach(function (x) { lines.push(escapeHtml(x)); });
    }
    if (res.friendshipNote) lines.push('<strong>' + fieldIndicator('heart', 20) + escapeHtml(res.friendshipNote) + '</strong>');
    if (res.highlights && res.highlights.length) {
      res.highlights.forEach(function (h) { lines.push('• ' + escapeHtml(h)); });
    }
    return lines.join('<br/>');
  }

  function trailPage(page=0){
    const saved=state.trailDiscoveries,box=$('idle-summary-encounters'),size=4;
    box.replaceChildren();
    const count=Math.ceil(saved.length/size);
    if(count>1){
      for(const step of [-1,1]){
        const b=document.createElement('button');
        b.className='primary-btn';b.disabled=page+step<0||page+step>=count;
        b.textContent=step<0?'‹ Previous':'Next ›';
        b.onclick=()=>trailPage(page+step);
        box.append(b);
      }
      box.append(' '+(page+1)+' / '+count);
    }
    const rows=saved.slice(page*size,(page+1)*size).map(enc=>({...enc,species:Data.SPECIES_BY_ID[enc.speciesId]}));
    renderIdleEncounters(rows,box,$('idle-summary-modal'),'Trail & Hike');
  }
  function renderIdleEncounters(encounters,encBox,modal,modeName='your idle session') {
    if(encounters.length) {
      const hdr=document.createElement('h3');
      hdr.textContent=encounters[0].trailKey?'Saved · '+state.trailDiscoveries.length+' remaining':'Nearby Pokémon';
      encBox.append(hdr);
      encounters.forEach(function (enc) {
        const sp = enc.species;
        const row = document.createElement('div');
        row.className = 'idle-manual-enc-row';
        row.innerHTML =
          '<div class="idle-manual-enc-left">' +
            '<img src="' + Data.getFallbackSpriteUrl(sp.id, !!enc.shiny,enc.form) + '" alt="" />' +
            '<div><strong>' + (enc.shiny ? '★ ' : '') + escapeHtml(sp.name) + '</strong> Lv.' + enc.level + '<br/><span class="modifiers-cell">' + escapeHtml(enc.wildBehavior || 'Waiting for you!') + '</span></div>' +
          '</div>';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'primary-btn';
        btn.textContent = 'Encounter!';
        btn.addEventListener('click', function () {
          if(enc.trailKey){
            if(activeEncounter||encounterLocked||state.activeIdleSession)return;
            const saved=state.trailDiscoveries;
            state.trailDiscoveries=saved.filter(v=>v.trailKey!==enc.trailKey);
            if(saved.length===state.trailDiscoveries.length)return;
            if(!Storage.save(state)){
              state.trailDiscoveries=saved;
              btn.textContent='Storage full · retry';return;
            }
            $('area-info-popup').hidden=true;
            switchTab('play');
          }
          btn.disabled = true;
          btn.textContent = 'Met';
        if(modal.open) modal.close();
        modal.hidden=true;
        startSpecialEncounter(enc,'Met during '+modeName+'!',null);
        });
        row.appendChild(btn);
        encBox.appendChild(row);
      });
    }
  }

  function idleArea(p){return Math.round(p.lat*250)+'/'+Math.round(p.lon*250);}


  function renderNotificationHistory() {
    const box = $('pokenav-notif-history');
    if (!box) return;
    for(const group of ['inbox','partner','encounter','level','progress','chime']) $('notify-'+group).checked=state.alerts?.[group]!==false;
    const hist = (state && Array.isArray(state.notificationHistory)) ? state.notificationHistory : [];
    if (!hist.length) {
      box.innerHTML = '<div class="help-text" style="margin:4px 0;">No recent notifications recorded yet.</div>';
      return;
    }
    box.innerHTML = hist.map(function (h) {
      const tStr = h.ts ? new Date(h.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
      return '<div class="notif-hist-item">' +
        '<span class="notif-hist-time">' + escapeHtml(tStr) + '</span>' +
        '<span>' + escapeHtml(h.msg || '') + '</span>' +
      '</div>';
    }).join('');
    hist.forEach((h,i)=>{if(h.variant==='level') addMoveShortcut(box.children[i],h);});
  }

  function renderPokenavInbox() {
    renderNotificationHistory();
    syncPokenavUnreadBadge();
    inboxUI.render();
  }

  function renderPokenavJournal() {
    const box = $('pokenav-journal-body');
    if (!box) return;
    $('region-log').replaceChildren();
    for(const [region,first,last] of [['Kanto',1,151],['Johto',152,251],['Hoenn',252,386]]){
      const count=Data.SPECIES_LIST.filter(sp=>sp.id>=first&&sp.id<=last&&state.pokedex[sp.id]?.caught).length;
      const line=document.createElement('p');
      line.textContent=region+' · '+count+' / '+(last-first+1);
      const meter=document.createElement('progress');
      meter.value=count;meter.max=last-first+1;meter.setAttribute('aria-label',region);
      line.append(meter);$('region-log').append(line);
    }
    const dist = (state && state.distance) || { totalDistanceMeters: 0, dailyDistanceMeters: 0, eggDistanceRemainderMeters: 0 };
    const stats=state.stats;
    const log=Object.values(state.rodLog||{}).reduce((n,r)=>n+(r.landed||0),0);
    box.innerHTML='<div class="eco-metrics">'+[
      ['Today',(dist.dailyDistanceMeters/1000).toFixed(1)+' km'],
      ['All time',(dist.totalDistanceMeters/1000).toFixed(1)+' km'],
      ['Caught',stats.totalCatches||0],['Species',getCaughtCount()+'/386'],
      ['Battles won',stats.battlesWon||0],['Hooked',stats.hooked??log]
    ].map(([k,v])=>'<span>'+k+'<strong>'+escapeHtml(String(v))+'</strong></span>').join('')+'</div>';
    PokeEco.Adventure.journal(state,box,renderPokenavJournal);
    if(state.baseVisitor)addBaseVisitorButton(box);
  }

  function addBaseVisitorButton(box){
    const enc=state.baseVisitor;
    const btn=document.createElement('button');
    btn.className='primary-btn';btn.textContent='Meet '+enc.species.name+' at your base';
    btn.onclick=()=>{
      if(state.baseVisitor!==enc||state.activeIdleSession||activeEncounter||activeBattle||encounterLocked||!fieldReady)return;
      $('idle-summary-modal').hidden=true;
      closeDrawers();switchTab('play');
      startSpecialEncounter(enc,'A visitor from your Secret Base!');
      if(activeEncounter===enc){
        delete state.baseVisitor;
        Storage.save(state);renderPokenavJournal();
      }
    };
    box.append(btn);
  }

  // --- Persistent Overworld Spawn Memory (Anti-Reload Abuse — Guarded Against Pre-Hydration Wipe!) ---
  let hasHydratedSpawns = false;

  // One write per synchronous wave of spawns or removals. Exits still flush immediately.
  let queuedSpawnSave=false;
  function scheduleSpawnSave() {
    if (queuedSpawnSave) return;
    queuedSpawnSave=true;
    queueMicrotask(()=>{if(queuedSpawnSave) savePersistedSpawns();});
  }
  function savePersistedSpawns() {
    queuedSpawnSave=false;
    if(trip)return;
    if (!state || !state.started || !hasHydratedSpawns) return;
    const now = Date.now();
    snapshotSurroundings();
    state.postEncounterCooldownUntil = postEncounterCooldownUntil || 0;
    state.persistedSpawns = mapSpawns
      .filter(function (s) {
        return s && !s.testPaint && !s.encounter?.lesson && !s.encounter?.landmarkId && !s.isMigration && !s.isOverheadFlock && !s.teleportingOut && (!s.departAt || s.departAt > now);
      })
      // Keep newly revealed field opponents when an area is already full.
      .sort((a,b) => Number(!!b.paint)-Number(!!a.paint)||Number(!!b.encounter?.fieldMove)-Number(!!a.encounter?.fieldMove))
      .slice(0, 12)
      .map(function (s) {
        const e = s.encounter;
        return {
          id: s.id,
          lat: s.lat,
          lon: s.lon,
          homeLat: s.homeLat,
          homeLon: s.homeLon,
          createdAt: s.createdAt,
          departAt: s.departAt,
          ...(s.paint?{paint:s.paint,paintEnd:s.paintEnd,paintDone:!!s.paintDone}:{}),
          moveState: s.moveState === 'fleeing' ? 'idle' : s.moveState,
          headingRad: s.headingRad,
          isBridgeSnorlax: !!s.isBridgeSnorlax,
          isSentinel: !!s.isSentinel,
          isLeader:!!s.isLeader,
          isShy: !!s.isShy,
          isTerritorial: !!s.isTerritorial,
          isCurious: !!s.isCurious,
      drawnToFlash:!!s.drawnToFlash,
      lightReleased:!!s.lightReleased,
          encounter: {
            speciesId: e.speciesId, form:e.form, disguise:e.disguise,
            nestId:e.nestId, calmed:e.calmed, rage:e.rage,leadUid:e.leadUid,
            combatState:e.calmed||e.rage==='field'?e.combatState:undefined,
            revealed: !!e.revealed,
            guardedLoot: e.guardedLoot,
            fieldMove: !!e.fieldMove,
            fieldSource: e.fieldSource,
            level: e.level,
            shiny: !!e.shiny,
            gender: e.gender,
            ability: e.ability,
            nature: e.nature,
            characteristic: e.characteristic,
            size: e.size,
            spawnPercent: e.spawnPercent,
            spawnWeight: e.spawnWeight,
            reasons: e.reasons,
            weatherBoost: !!e.weatherBoost
          }
        };
      });
    Storage.save(state);
  }

  function restorePersistedSpawns() {
    if(Opening.guided(state))return;
    if (Date.now()<firstWildAt) return 0;
    hasHydratedSpawns = true;
    if (!state || !state.started || !Array.isArray(state.persistedSpawns) || !state.persistedSpawns.length || !walker || !map) return 0;
    const now = Date.now();
    let restored = 0;
    const existingIds = {};
    mapSpawns.forEach(function (m) { if (m && m.id) existingIds[m.id] = true; });
    state.persistedSpawns.forEach(function (ps) {
      if (!ps || !ps.encounter || !ps.encounter.speciesId || PokeEco.FieldRules.blockedInWild(ps.encounter.speciesId,ps.encounter.fieldSource)) return;
      if(ps.encounter.speciesId===235&&(!Array.isArray(ps.paint)||ps.paint.length<2))return;
      if (ps.id && existingIds[ps.id]) return;
      if (ps.departAt && now >= ps.departAt) return;
      const dist = WorldApi.haversineMeters(walker.lat, walker.lon, ps.lat, ps.lon);
      if (dist > 220&&!(ps.paint&&!ps.paintDone&&nearArtist(ps.paint,[walker.lat,walker.lon]))) return;
      const sp = Data.SPECIES_BY_ID[ps.encounter.speciesId];
      if (!sp || sp.evolutionOnly || sp.traits.includes('fossil_revival_only')) return;
      const enc = Object.assign({}, ps.encounter, { species: sp });
      if(sp.id===201){enc.form ||= Ecology.unownLetter(env);enc.species={...sp,form:enc.form}}
        if(!ps.paint&&!Ecology.eligibleWild(sp,env))return;
        if(enc.level>Journey.bands[env.badges][2]||enc.level<Ecology.evolutionFloor(sp.id))enc.level=Ecology.fieldLevel(sp,env);
      if (!Ecology.canCarryBall(enc)) delete enc.guardedLoot;
      const sizeScale = (enc.size && enc.size.code === 'HUGE ★') ? 1.24
        : (enc.size && enc.size.code === 'XXL') ? 1.12
        : (enc.size && enc.size.code === 'TINY ★') ? 0.78
        : (enc.size && enc.size.code === 'XXS') ? 0.90
        : 1.0;
      const spawnObj = {
        id: ps.id || ('sp_r_' + Date.now() + '_' + restored),
        lat: ps.lat,
        lon: ps.lon,
        homeLat: ps.homeLat || ps.lat,
        homeLon: ps.homeLon || ps.lon,
        speedMs: Math.max(0.8, ((sp.baseSpeed || 50) / 55) * 1.4),
        isSleepy: sp.id === 143 || sp.id === 79 || sp.id === 63,
        isOutOfHoursSleeper: false,
        isBridgeSnorlax: !!ps.isBridgeSnorlax,
        isShy: !!ps.isShy,
        isSentinel: !!ps.isSentinel,
        isLeader:!!ps.isLeader,
        isTerritorial: !!ps.isTerritorial,
        isCurious: !!ps.isCurious,
        drawnToFlash:!!ps.drawnToFlash,lightReleased:!!ps.lightReleased,isLightMoth:!ps.lightReleased&&LIGHT_MOTH_IDS.includes(sp.id),
        isOverheadFlock: false,
        isMigration: false,
        groupId: null,
        sleepProb: enc.fieldMove ? 0 : 0.04,
        idleProb: 0.44,
        sizeScale: sizeScale,
        elevationMode: ps.moveState === 'sleeping' ? 'grounded' : getOverworldElevationMode(sp, env.onWater),
        moveState: sp.id === 143 ? 'sleeping' : ps.moveState || 'idle',
        headingRad: typeof ps.headingRad === 'number' ? ps.headingRad : (Math.random() * Math.PI * 2),
        animStartedAt: now,
        alertUntil: 0,
        phaseUntil: now + 3500 + Math.floor(Math.random() * 4500),
        departAt: ps.departAt || (now + 300000),
        ...(ps.paint?{paint:ps.paint,paintEnd:ps.paintEnd??-1,paintDone:ps.paintDone}:{}),
        encounter: enc,
        createdAt: ps.createdAt || (now - 10000),
        cooldownUntil: 0,
        marker: null
      };
      enc.mapSpawnId = spawnObj.id;
      const marker = createGlMarker(spawnObj.lat, spawnObj.lon, buildSpawnPinHtml(spawnObj), {
        zIndex: 100,
        flat: false,
        onClick: function () { triggerMapSpawnEncounter(spawnObj, 'clicked on map'); }
      });
      spawnObj.marker = marker;
      if(spawnObj.paint&&!spawnObj.paintDone)marker.getElement().classList.add('paint-hidden');
      mapSpawns.push(spawnObj);

      restored++;
    });
    PokeEco.PaintTrail.sync(map,mapSpawns.find(s=>s.paint));
    updateMapSpawnCounter();
    return restored;
  }

  function isGameStarted() {
    return !!(state && state.started && state.trainerName);
  }

  function isCatchScreenActive() {
    return !!(nestScene.active || fieldMoves.active || activeEncounter || encounterLocked || activeBattle || ($('encounter-box') && !$('encounter-box').hidden));
  }

  function maySimulateField() {
    return !flight?.active && !scopeBusy && !isCatchScreenActive() && !state.activeIdleSession && !fishingSession && !encounterScene.active &&
      $('setup-panel').hidden && $('evo-modal').hidden && $('wake-scene').hidden && $('return-note').hidden;
  }

  function isAnyUiOverlayOpen() {
    if(flight?.active)return true;
    if (scopeBusy || $('playground')?.open || hmCutInTimerId || $('storage-choice').open) return true;
    if (document.getElementById('trainer-rescue')?.open) return true;
    if (!$('return-note').hidden) return true;
    if (!$('wake-scene').hidden) return true;
    if (state && state.activeIdleSession) return true;
    if (activeTab !== 'play' || isCatchScreenActive()) return true;
    const uiIds = [
      'trainer-challenge-modal',
      'play-tools-drawer',
      'pokecenter-modal',
      'fossil-modal',
      'chef-modal',
      'caretaker-modal',
      'idle-lock-overlay',
      'idle-summary-modal',
      'area-info-popup',
      'music-config-modal',
      'sign-prefs-modal',
      'debug-tuning-modal',
      'evo-modal',
      'fishing-minigame',
      'quick-buy-ball-modal',
      'forage-popup-banner',
      'setup-panel',
      'audio-mixer-popover'
    ];
    for (let i = 0; i < uiIds.length; i++) {
      const el = $(uiIds[i]);
      if (el && !el.hidden) return true;
    }
    return false;
  }

  function markEncounterFinished() {
    const nowM = Date.now();
    const cdSec = Math.max(0, typeof debugConfig.postEncounterCooldownSec === 'number' ? debugConfig.postEncounterCooldownSec : 22);
    postEncounterCooldownUntil = nowM + cdSec * 1000;
    // Keep footsteps/bike tracks recorded during the encounter freshly visible upon returning to the map!
    if (fadingTrailPts.length) {
      fadingTrailPts.forEach(function (pt) {
        if (nowM - pt.ts < 120000) pt.ts = nowM;
      });
      updateMapOverlayGeoJson();
    }
    renderPokenavNearbyPreview();
    savePersistedSpawns();
  }

  function startMapSpawner() {
    spawnGraceUntil=firstWildAt;
    const graceMs=Math.max(0,firstWildAt-Date.now());

    // Restore persisted wild Pokémon right away so reloading NEVER rerolls spawns!
    let restoredCount=0;
    if(state.started) setTimeout(()=>{
      if(!document.hidden && !hasHydratedSpawns) restoredCount=restorePersistedSpawns();
    },graceMs);

    // Gently seed 1–2 initial wild Pokémon whenever none were restored (retries cleanly if an overlay was open at boot!)
    setTimeout(function () {
      if (!isGameStarted() || (isAnyUiOverlayOpen()&&!$('playground')?.open)) return;
      cleanupExpiredMapSpawns();
      if (pendingReturn || !hasHydratedSpawns || restoredCount > 0 || Date.now() < postEncounterCooldownUntil) return;
      if ((!$('ctrl-auto-spawn-map') || $('ctrl-auto-spawn-map').checked) && mapSpawns.length < 1) {
        spawnWildOnMap(false);
      }
    }, graceMs + 250);

    function scheduleNext() {
      const nowS = Date.now();
      const lureActive = nowS < (state.lureUntil || 0);
      const flashBoost = isFlashActiveNow();
      const delayMs=(state.calmSpawnUntil>nowS ? .7 : 1)*PokeEco.FieldReturn.interval(debugConfig,!mapSpawns.length,lureActive,flashBoost);
      mapSpawnTimerId = setTimeout(function () {
        cleanupExpiredMapSpawns();
        const nowCheck = Date.now();
        const cap = getEffectiveSpawnCap();
        const autoOn = !$('ctrl-auto-spawn-map') || $('ctrl-auto-spawn-map').checked;
        if (!pendingReturn && isGameStarted() && !document.hidden && nowCheck >= spawnGraceUntil && (mapSpawns.length === 0 || nowCheck >= postEncounterCooldownUntil) && backgroundFieldAllowed() && autoOn && mapSpawns.length < cap) {
          // Always spawn when map is empty (0 Pokémon); relaxed 65% pacing once 1+ Pokémon are already present!
          if (PokeEco.FieldReturn.eligible(!mapSpawns.length,lureActive,flashBoost,env.parkDensity)) {
            spawnWildOnMap(false);
          }
        }
        scheduleNext();
      }, delayMs);
    }
    scheduleNext();
    startMapMovementLoop();
    startMapSpriteAnimLoop();
    startDynamicRippleLoop();
  }

  // Dynamic spots coexist with static items. Ordinary spots left far behind
  // should not consume the budget for a different stretch of water.
  function staleRipple(a,lat,lon,now){
    return a.kind==='water_ripple' && a!==fishingSession?.asset &&
      (a.expiresAt && a.expiresAt<=now || !a.linkedEncounter && WorldApi.haversineMeters(lat,lon,a.lat,a.lon)>120);
  }
  function openSea() {
    return env.biome==='saltwater' && !env.onBridge;
  }
  function rippleLimit() {
    if(state.opening&&!equippedRod()&&!state.devMode)return 0;
    const cap=worldAssetRates?.water_ripple_max ?? 2;
    return Math.min(10,Math.max(0,Math.floor(cap))+(openSea() && cap>0 ? 1 : 0)+(env.fieldEvent?.kind==='upwelling' && cap>0 ? 2 : 0));
  }
  function startDynamicRippleLoop() {
    if (waterRippleTimerId) clearTimeout(waterRippleTimerId);
    function tickRipple() {
      const delayMs = PokeEco.FieldReturn.nextRipple(openSea())*(env.fieldEvent?.kind==='upwelling'?.55:1);
      waterRippleTimerId = setTimeout(function () {
        const now = Date.now();
        // Always prune expired dynamic ripples (and enforce strict cap if any extras ever exist)
        const keep = [];
        let keptRipples = 0;
        const maxRipples = rippleLimit();
        worldAssets.forEach(function (a) {
          if (a.kind === 'water_ripple') {
            if (a === fishingSession?.asset) { keptRipples++; keep.push(a); return; }
            if ((walker && staleRipple(a,walker.lat,walker.lon,now)) || keptRipples >= maxRipples) {
              if (a.marker) a.marker.remove();
            } else {
              keptRipples++;
              keep.push(a);
            }
          } else {
            keep.push(a);
          }
        });
        worldAssets = keep;

        // Check the rendered map even when the surrounding biome is dry.
        if (!document.hidden && walker && map && !encounterScene.active && !pendingReturn &&
            keptRipples<maxRipples && PokeEco.FieldReturn.rippleRoll(openSea())) {
          const rip = spawnOneWorldAsset(walker.lat, walker.lon, 'water_ripple');
          if (rip) rip.expiresAt = now + 42000 + Math.floor(Math.random() * 14000);
        }
        tickRipple();
      }, delayMs);
    }
    tickRipple();
  }

  const waterMotion=matchMedia('(prefers-reduced-motion: reduce)');
  function startMapSpriteAnimLoop() {
    if (mapSpriteAnimTimerId) clearInterval(mapSpriteAnimTimerId);
    mapSpriteAnimTimerId = setInterval(function () {
      if(document.hidden || PokeEco.clock.paused)return;
      const now=Date.now();
      if(map && activeTab==='play' && !state.activeIdleSession){
        // The mounted player remains visible behind field popups. Keep the
        // sheet and bob animation independent of wild and partner simulation.
        if(mapMarker && (!encounterScene.active || fishingSession)){
          if(redLastMoveTs && now-redLastMoveTs>360)redStepToggle=0;
          updateRedSpriteDom(now);
        }
        GbaAssets.tickWater(map,true,waterMotion.matches,env,Date.now(),walker);
        fieldScenery?.(env,encounterScene.active||nestScene.active||!!activeEncounter||!!fishingSession||fieldMoves.active,waterMotion.matches,heightOrigin,camConfig.terrain3d,walker);
      }
      if(now<firstWildAt)return;
      const playing=$('playground')?.open;
      if(careScene || !PmdSprites || (isAnyUiOverlayOpen() && !playing && !encounterScene.observing && !fishingSession && !fieldMoves.active))return;
      if(!playing && !encounterScene.observing && state.started && !fieldMoves.active && !fishingSession) displayLevelNotice();
      const mysteryOn = $('ctrl-mystery-pins') && $('ctrl-mystery-pins').checked;

      // 2. Move and animate the following partner.
      if(!encounterScene.observing)stepAndRenderPartnerSprite(now);

      // 3. Animate Water Ripples, Pollen Clouds, Fading Footsteps & Live Context Music (~320ms tick)
      if (now - lastAssetAnimTs >= 320) {
        lastAssetAnimTs = now;
        assetAnimFrame = (assetAnimFrame + 1) % 6;
        animateWorldAssetsAndPollen(now);
        if(assetAnimFrame%2===0)refreshInscribedSites(Date.now());
        if (fadingTrailPts.length && assetAnimFrame % 3 === 0) {
          updateMapOverlayGeoJson();
        }
        if (now - lastMusicSyncTs >= 500) {
          lastMusicSyncTs = now;
          syncActiveMusicContext();
        }
      }

      // 4. Depth-sort all upright sprites by screen Y (closer to camera = always drawn in front!)
      updateSpriteDepthSorting();

      // 4b. Render Official pret/pokefirered Traveling NPCs (Nurse Joy & Fossil Maniac — same height as Red!)
      for (let ni = 0; ni < pokeCenterMarkers.length; ni++) {
        const npc = pokeCenterMarkers[ni];
        if (!npc || !npc.marker) continue;
        const nel = npc.marker.getElement();
        if (!nel || nel.style.display === 'none') continue;
        const nc = nel.querySelector('.nurse-npc-canvas');
        if (nc && GbaAssets && GbaAssets.drawOfficialNpcSprite) {
          const key = npc.data?.spriteKey || 'nurse';
          paintVisitor(npc.data, nc, key);
        }
      }

      // 5. Animate Wild Map Pokémon Sprites
      if (mysteryOn || !mapSpawns.length) return;
      for (let i = 0; i < mapSpawns.length; i++) {
        const s = mapSpawns[i];
        if (!s.marker) continue;
        const el = s.marker.getElement();
        if (!el || el.style.display === 'none') continue;
        const canvas = s.spriteEl===el && s.spriteCanvas?.isConnected ? s.spriteCanvas : el.querySelector('.wild-sprite-canvas');
        s.spriteCanvas=canvas; s.spriteEl=el;
        if (!canvas) continue;

        let animPrefs = ['Idle', 'Walk'];
        // Prefer a species-specific flight cycle when the sheet provides one.
        const orbit=s.encounter.speciesId===278&&s.orbitUntil>now;
        if(s.encounter.speciesId===278)el.firstElementChild?.classList.toggle('is-overhead-flyer',!!(orbit||s.isOverheadFlock));
        if (s.isOverheadFlock||orbit) animPrefs = OVERHEAD_FLIGHT_ANIMS[s.encounter.speciesId] || ['Hover', 'Float', 'Charge', 'Walk', 'Idle'];
        else if (s.moveState === 'sleeping') animPrefs = ['Sleep', 'EventSleep', 'Idle', 'Walk'];
        else if (s.moveState === 'hopping') animPrefs = ['Hop', 'Idle', 'Walk'];
        else if (s.moveState === 'moving' || s.moveState === 'fleeing' || s.moveState === 'departing' || s.moveState === 'chasing' || s.moveState === 'curious') animPrefs = ['Walk', 'Idle'];

        const act=s.living&&!s.living.moving?s.living.kind:'';
        if(s.living)animPrefs=s.living.moving?['Walk','Idle']:
          ['rest','shelter'].includes(act)?['Sleep','Idle','Walk']:
          ['groom','sniff','drink'].includes(act)?['Eat','Idle','Walk']:['Idle','Walk'];
        if(fieldDuel===s&&duelPose)animPrefs=[duelPose.foe,'Idle','Walk'];
        if(canvas.dataset.activity!==act)canvas.dataset.activity=act;
        const CRAB_SIDEWAYS_IDS = [98, 99]; // Krabby & Kingler (extensible to all future crab-like species!)
        const isCrabWalking = CRAB_SIDEWAYS_IDS.indexOf(s.encounter.speciesId) !== -1 &&
          (s.moveState === 'moving' || s.moveState === 'fleeing' || s.moveState === 'departing' || s.moveState === 'chasing' || s.moveState === 'curious');
        const pose=s.screenPose;
        if (!pose || pose.revision!==viewRevision || pose.heading!==s.headingRad || pose.lon!==s.lon || pose.lat!==s.lat) {
          s.screenPose={revision:viewRevision,heading:s.headingRad,lat:s.lat,lon:s.lon,
            angle:worldHeadingToScreenHeading(s.lat,s.lon,s.headingRad)};
        }
        let sprScreenHead = s.screenPose.angle;
        if (isCrabWalking) sprScreenHead += Math.PI / 2;
        if(s.playGreeting){
          if(playing&&s.playGreeting.until>performance.now()&&s.moveState!=='sleeping'){
            sprScreenHead=s.playGreeting.heading;
            animPrefs=['Idle','Walk'];
          }else delete s.playGreeting;
        }

        const frame=PmdSprites.drawSpriteFrame(canvas, {
          speciesId: s.encounter.speciesId===351 ? Data.weatherSpecies(351,env).fieldId || 351 : s.encounter.speciesId,
          form:s.encounter.form, stripe:s.encounter.speciesId===352&&!s.encounter.revealed,
          animPrefs: s.encounter.speciesId===352&&!s.encounter.revealed?[s.moveState==='moving'?'Walk':'Idle']:animPrefs,
          shiny: !!s.encounter.shiny,
          headingRad: sprScreenHead,
          elapsedMs: now - (fieldDuel===s&&duelPose?duelPose.at:s.animStartedAt || s.createdAt),
          sizeScale: s.sizeScale || 1.0,
          elevationMode: s.isOverheadFlock||orbit ? 'high_flying' : (s.moveState === 'sleeping' ? 'grounded' : (s.elevationMode || 'grounded'))
        });
      const bubble=(s.carryingBall||s.encounter.guardedLoot)&&el.querySelector('.wild-loot-bubble');
      if(frame && bubble){
        const bottom=canvas.height-frame.top+6+'px';
        if(bubble&&bubble.style.bottom!==bottom)bubble.style.bottom=bottom;
      }
      if(s.encounter.lesson && frame){
        const sign=el.querySelector('.visitor-sign');
        if(sign){
          const bottom=canvas.height-frame.top+4+'px';
          if(sign.style.bottom!==bottom)sign.style.bottom=bottom;
          if(sign.hidden)sign.hidden=false;
        }
      }

        const alertEl = el.querySelector('.wild-alert');
        // Only display a question during the approach. Loot takes priority.
        const showingLoot=bubble&&!bubble.hidden;
        const curious=!showingLoot&&s.moveState==='curious';
        if(alertEl&&frame&&curious){
          const bottom=canvas.height-frame.top+8+'px';
          if(alertEl.style.bottom!==bottom)alertEl.style.bottom=bottom;
        }else if(alertEl?.style.bottom)alertEl.style.bottom='';
        const alertState=playing&&s.moveState==='chasing'?'calm':showingLoot?'loot':s.moveState==='fleeing'&&now>=(s.alertUntil||0)?'idle':curious?'curious':s.moveState;
        if (alertEl && (s.lastAlert!==alertEl || s.lastAlertState!==alertState)) {
          s.lastAlert=alertEl; s.lastAlertState=alertState;
          if(showingLoot)alertEl.hidden=true;
          else if (s.moveState === 'fleeing' && now < (s.alertUntil || 0)) {
            alertEl.hidden = false;
            alertEl.innerHTML='<img src="assets/field/alert.png" alt="!">';
            alertEl.className = 'wild-alert';
          } else if (!playing && s.moveState === 'chasing') {
            alertEl.hidden = false;
            alertEl.innerHTML='<img src="assets/field/alert.png" alt="!">';
            alertEl.className = 'wild-alert alert-aggro';
          } else if (curious) {
            alertEl.hidden = false;
            alertEl.textContent = '?';
            alertEl.className = 'wild-alert alert-curious';
          } else {
            alertEl.hidden = true;
          }
        }

        const zzz = el.querySelector('.wild-zzz');
        if (zzz) {
          if (showingLoot || s.moveState !== 'sleeping') {
            if (!zzz.hidden) zzz.hidden = true;
          } else {
            const zStep = Math.floor((now - (s.animStartedAt || 0)) / 480) % 4;
            if (zStep === 3) {
              zzz.hidden = true;
            } else {
              zzz.hidden = false;
              zzz.textContent = zStep === 0 ? 'z' : zStep === 1 ? 'zZ' : 'zZz';
            }
          }
        }
      }
    }, 65);
  }

  // Projects world heading (0=North, +PI/2=East) directly into screen space so sprites ALWAYS face
  // the exact direction they are visibly walking/flying on screen (at any camera rotation or tilt!).
  function worldHeadingToScreenHeading(lat, lon, worldRad) {
    if (!map || typeof map.project !== 'function' || lat == null || lon == null) return worldRad || 0;
    try {
      const cosL = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
      const d = 0.00012;
      const p0 = map.project([lon, lat]);
      const p1 = map.project([lon + (Math.sin(worldRad || 0) * d) / cosL, lat + Math.cos(worldRad || 0) * d]);
      const sdx = p1.x - p0.x;
      const sdy = -(p1.y - p0.y); // invert screen Y so +sdy = screen UP
      if (Math.hypot(sdx, sdy) < 0.0001) return worldRad || 0;
      return Math.atan2(sdx, sdy);
    } catch (e) {
      return worldRad || 0;
    }
  }

  // Ensures random non-aggressive wild Pokémon NEVER pick a heading pointing directly toward Red!
  function pickSafeWanderHeading(s, cosLatS) {
    let h = Math.random() * Math.PI * 2;
    const distFromHome = WorldApi.haversineMeters(s.homeLat, s.homeLon, s.lat, s.lon);
    if (distFromHome > 72) {
      const dy = s.homeLat - s.lat;
      const dx = (s.homeLon - s.lon) * cosLatS;
      h = Math.atan2(dx, dy) + (Math.random() - 0.5) * 0.9;
    }
    if (walker) {
      const distRed = WorldApi.haversineMeters(walker.lat, walker.lon, s.lat, s.lon);
      if (distRed < 55) {
        const toRedAng = Math.atan2((walker.lon - s.lon) * cosLatS, walker.lat - s.lat);
        const diff = Math.atan2(Math.sin(h - toRedAng), Math.cos(h - toRedAng));
        if (Math.abs(diff) < 1.25) {
          // Steer cleanly tangent or away from Red (never walk straight into the player!)
          const awayAng = toRedAng + Math.PI;
          h = awayAng + (Math.random() - 0.5) * 1.4;
        }
      }
    }
    return h;
  }

  // Abra signature escape: flashes with a psychic Teleport shimmer and vanishes instead of running!
  function teleportWildAbraOut(spawnObj, customMsg) {
    if (!spawnObj || spawnObj.teleportingOut) return;
    spawnObj.teleportingOut = true;
    spawnObj.moveState = 'idle';
    if (SoundFx) SoundFx.playTeleport();
    if (spawnObj.marker) {
      const el = spawnObj.marker.getElement();
      const pin = el ? el.firstElementChild : null;
      if (pin) pin.classList.add('wild-teleporting');
    }
    showToast(customMsg || 'Wild Abra sensed danger and used Teleport!');
    setTimeout(function () {
      removeMapSpawn(spawnObj.id);
    }, 480);
  }

  // Silky 50ms (20 FPS) real-delta-time movement loop so flying flocks glide smoothly with ZERO stutter!
  // Only keep markers for the current viewport. Refresh on travel and after encounters.
  const siteMarkers = new Map();
  let fieldCheckAt = 0;

  function fieldAssists(now){
    if(!state.opening)for(const [role,wait] of Object.entries(state.jobWait||{})){
      if(wait.due<=now&&PokeEco.FieldJobs.start(state,role)){
        Storage.save(state);syncPokenavUnreadBadge();
      }
    }
    const buddy=getLeadPartner();
    if(buddy?.friendship>=255&&buddy.hp>0&&!partnerPickupAnim&&!fieldDuel&&!fieldMoves.active){
      const daily=ensureTodayDaily();
      if(!daily.bondAid){
        const hurt=state.party.find(m=>m.hp>0&&m.hp<m.maxHp*.5);
        if(hurt){
          daily.bondAid=true;
          hurt.hp=Math.min(hurt.maxHp,hurt.hp+Math.ceil(hurt.maxHp*.25));
          Storage.save(state);
          showToast((buddy.nickname||Data.SPECIES_BY_ID[buddy.speciesId].name)+' helped the team recover some HP!','partner',null,{key:'partner-activity'});
        }
      }
    }

  }
  function syncSites() {
    if(Opening.guided(state))return;
    if (!map || !walker || !fieldReady || !state.started || encounterScene.active) return;
    const bounds=map.getBounds();
    const rules=PokeEco.FieldRules;
    for(const site of rules.sites) {
      // At a steep pitch getBounds can omit the foreground near the player.
      const dist=WorldApi.haversineMeters(walker.lat,walker.lon,site.lat,site.lon);
      const inside=dist<=site.radius || bounds.contains([site.lon,site.lat]);
      const marked=siteMarkers.get(site.id);
      if (!inside && marked) { marked.remove(); siteMarkers.delete(site.id); }
      if (inside && !marked) {
        const marker=createGlMarker(site.lat,site.lon,'<button class="legend-site" aria-label="'+escapeHtml(site.name)+' · future encounter">★</button>',{
          zIndex:65,onClick:()=>showToast(site.name+' will appear here in a future update. · '+site.place)
        });
        siteMarkers.set(site.id,marker);
      }
    }
  }


  const nestMarkers=new Map();
  let nestCheck=0,nestCenter,nestDay,lastNestFrame=0;
  let nestAreas=[],paintPaths=[];
  function paintRouteHere(){
    return PokeEco.FieldRules.paintRoute(paintPaths,[walker.lat,walker.lon],
      (lat,lon)=>WorldApi.isPointOnWaterSync(lat,lon)!==true&&isPointOnRenderedWater(lat,lon,false)!==true);
  }
  function nearArtist(path,point){
    // Allow a detour well outside the painted path. An unfinished route occupies
    // one local slot until expiry or until the entire area is left behind.
    return PokeEco.FieldRules.nearPaint([path[0],path.at(-1)],point,500);
  }
  function tickPaint(s,now,distToRed,despawnRadiusM){
    if(now>=s.departAt){removeMapSpawn(s.id);return;}
    if(!s.paintDone&&walker&&now>=(s.paintCheckAt||0)){
      s.paintCheckAt=now+350;
      const point=[walker.lat,walker.lon],end=PokeEco.FieldRules.reachPaint(s,point);
      if(end){
        [s.lat,s.lon]=end;
        s.homeLat=s.lat;s.homeLon=s.lon;
        s.marker?.setLngLat([s.lon,s.lat]);
        s.marker?.getElement()?.classList.remove('paint-hidden');
        s.departAt=Math.max(s.departAt,now+180000);
        scheduleSpawnSave();updateSpriteDepthSorting();
        showToast('Smeargle is waiting at the end of the paint trail!');
      }else if(!nearArtist(s.paint,point))removeMapSpawn(s.id);
      else if(!s.paintTip&&PokeEco.FieldRules.nearPaint([s.paint[0],s.paint.at(-1)],point,18)){
        s.paintTip=true;
        showToast('Try the other end of the paint trail!');
      }
    }else if(s.paintDone&&walker&&distToRed>=despawnRadiusM)removeMapSpawn(s.id);
  }
  function spawnTestPaint(){
    if(!state.devMode||!walker)return;
    if(Opening.guided(state))return showToast('Finish the opening first.');
    if(!fieldReady)walker.teleportTo(walker.lat,walker.lon,true,true);
    if(!map||!fieldReady)return showToast('Wait for the map to finish loading.');
    $('play-tools-drawer').hidden=$('area-info-popup').hidden=true;
    if(activeTab!=='play')switchTab('play');
    if(mapSpawns.some(s=>s.paint&&!s.testPaint))return showToast('There’s already a paint trail nearby.');
    const mapped=paintRouteHere();
    // Synthetic routes only appear in the developer preview. Never alter the
    // natural roll, its cooldown, or an in-progress wild discovery.
    const line=mapped||Array.from({length:65},(_,i)=>[
      walker.lat+(i*6+2)/111320,walker.lon+(12*Math.sin(i*.17)+6)/(111320*Math.max(.01,Math.cos(walker.lat*Math.PI/180)))]);
    const artist=Ecology.createSpecialEncounter(235,env,'Smeargle preview','paint');
    if(!artist)return showToast('Smeargle is unavailable.');
    for(const s of [...mapSpawns])if(s.testPaint)removeMapSpawn(s.id);
    const [lat,lon]=line.at(-1);
    if(!spawnWildOnMap(true,null,{lat,lon,encounter:artist,paint:line,testPaint:true,forcedState:'idle'}))
      showToast('Try again once the map is ready.');
  }
  function spawnTestNest(){
    if(!state.devMode || !walker)return;
    // A deliberate developer action can use the saved or simulated walker
    // position even if the user declined GPS. Do not request another fix.
    if(!fieldReady)walker.teleportTo(walker.lat,walker.lon,true,true);
    if(!map)return showToast('Map unavailable. Reconnect to load it.');
    $('play-tools-drawer').hidden=true;
    $('area-info-popup').hidden=true;
    if(activeTab!=='play')switchTab('play');
    const p=randomPointAround(walker.lat,walker.lon,9,16,true);
    const pool=PokeEco.Nests.pools.familiar;
    (state.nestHistory??={}).dev={lat:p.lat,lon:p.lon,id:'dev',day:Storage.getTodayKey(),tier:'familiar',
      species:pool[Math.floor(Math.random()*pool.length)],left:19,active:false,expires:Date.now()+7200000};
    nestMarkers.get('dev')?.remove();nestMarkers.delete('dev');
    Storage.save(state);
    updateNests(Date.now());
    showToast('Test nest nearby. Offer a berry to activate it.');
  }
  function nestEligibility(){
    const layers=['fr-park','fr-landuse-park','fr-landcover-grass','fr-landcover-sand','fr-water','fr-waterway','fr-building'].filter(id=>map.getLayer(id));
    return p=>{
      const pt=map.project([p.lon,p.lat]),canvas=map.getCanvas();
      const onScreen=pt.x>=0&&pt.x<=canvas.clientWidth&&pt.y>=0&&pt.y<=canvas.clientHeight;
      const features=layers.length && onScreen?map.queryRenderedFeatures(pt,{layers}):[];
      return PokeEco.Nests.habitat(p,features,nestAreas,env.biome==='beach');
    };
  }
  function berryChoices(ids,used=null){
    return ids.filter(id=>state.bag[id]>0 || used===id).map(id=>{
      const it=Data.ITEMS[id],qty=state.bag[id]||0;
      const text=used===id?'Active: '+it.name:'Use '+it.name+' ('+qty+')';
      return '<button type="button" data-berry="'+id+'" '+(used||!qty?'disabled':'')+'>'+
        itemIconImg(id)+escapeHtml(text)+'</button>';
    }).join('');
  }
  function chooseNest(n,marker){
    if(n.active||isAnyUiOverlayOpen()||!maySimulateField()||n.expires<=Date.now()||state.nestHistory?.[n.id]!==n)return;
    const options=berryChoices(PokeEco.Nests.berries);
    if(!options)return showToast('You need a berry. Pick one from a berry tree or visit the Mart.');
    if(!state.nestExplained){
      state.nestExplained=true;Storage.save(state);
      return fieldDialogue({},'Professor Oak',['A whole family is hiding in that grass! Toss them a berry and stay nearby. They’ll take turns peeking out until the grass goes still.'],'Choose a berry',()=>chooseNest(n,marker));
    }
    nestScene.open(n,marker,env.biome,options,id=>{
      if(state.nestHistory?.[n.id]!==n||!PokeEco.Nests.feed(state,n,id,Date.now()))return false;
      Journey.record(state,'nest');Journey.record(state,'field',{id:n.id});
      Storage.save(state);
      renderProfileUI();
      return true;
    });
  }
  function updateNests(now){
    if(Opening.guided(state))return;
    if(!map||!walker||!fieldReady||!maySimulateField())return;
    const day=Storage.getTodayKey(),N=PokeEco.Nests;
    const distance=n=>WorldApi.haversineMeters(walker.lat,walker.lon,n.lat,n.lon);
    const range=getFadeDistancesNow().fadeEndM;
    const visible=n=>distance(n)<range && isPointVisibleInMapViewport(n.lat,n.lon);
    let dirty=false;
    if(state.nestHistory?.dev&&(!state.devMode||state.nestHistory.dev.expires<=now))delete state.nestHistory.dev;
    if(now>=firstWildAt && (!nestCenter||distance(nestCenter)>25||now>nestCheck||day!==nestDay)){
      nestCenter={lat:walker.lat,lon:walker.lon};nestDay=day;nestCheck=now+20000;
      const candidates=N.sites(nestCenter,day,nestEligibility(),env.badges).filter(visible);
      dirty=N.discover(state,candidates,day,now);
    }
    const history=state.nestHistory||{};
    const elapsed=now-lastNestFrame<2500?now-lastNestFrame:0;
    lastNestFrame=now;
    // Pan and zoom only cull individual tufts. Keep the group until the player leaves the area.
    const nearby=n=>n&&n.left>0&&n.expires>now&&distance(n)<range+N.clearance;
    for(const [id,m] of nestMarkers)if(!nearby(history[id])){m.remove();nestMarkers.delete(id);}
    for(const n of Object.values(history)){
      if(!nearby(n))continue;
      if(!visible(n)){
        const group=nestMarkers.get(n.id);
        if(group)group.inView=false;
        continue;
      }
      if(!nestMarkers.has(n.id)){
        nestMarkers.set(n.id,PokeEco.NestScene.place(n,createGlMarker,chooseNest));
        updateSpriteDepthSorting();
        if(n.id!=='dev'&&!state.nestNotified){
          state.nestNotified=true;
          if(!state.nestExplained&&!state.nestAreas?.seen?.length)showToast('Pokémon are nesting here!');
          dirty=true;
        }
      }
      const group=nestMarkers.get(n.id);
      const onScreenMs=group.inView?elapsed:0;
      group.inView=true;
      group.rustle(onScreenMs);
      if(N.tick(n,now,onScreenMs,true,()=>{
        const slot=N.room(n.id,mapSpawns,getEffectiveSpawnCap(),now);
        if(!slot.available)return false;
        const p=randomPointAround(n.lat,n.lon,1,3);
        if(!p||n.id!=='dev'&&isPointOnRenderedWater(p.lat,p.lon))return false;
        const enc=Ecology.createSpecialEncounter(n.species,env,'Grass nest');
        if(!enc)return false;
        enc.nestId=n.id;
        const visitor=spawnWildOnMap(false,null,{encounter:enc,lat:p.lat,lon:p.lon,forcedState:'idle',isOverheadFlock:false});
        if(!visitor)return false;
        visitor.emergeFrom={lat:n.lat,lon:n.lon};
        if(slot.replace)removeMapSpawn(slot.replace.id,true);
        return true;
      })){
        dirty=true;
        if(!n.left){
          nestMarkers.get(n.id).remove();nestMarkers.delete(n.id);

        }
      }
    }
    if(dirty)Storage.save(state);
  }
  // Only count time on a playable, unobstructed field. A suspended tab never accrues a backlog.
  let lastOpeningTick=0, storyCheck=0, lastCheckpoint=0;
  function tickOpening(now){
    const o=state?.opening;
    const dt=now-lastOpeningTick>1000?0:Math.max(0,(now-lastOpeningTick)/1000);
    lastOpeningTick=now;
    if(!state?.started)return true;
    if(careScene||!fieldReady||!walker||!map||!maySimulateField()||isAnyUiOverlayOpen()||
        PokeEco.clock.paused||document.hidden||getTopOpenBackModalId()){
      if(fieldReady&&walker&&map&&!PokeEco.clock.paused&&!document.hidden)Journey.elapseRequests(state,dt);
      return !!o&&Opening.guided(state);
    }
    if(!o||!Opening.guided(state)){
      tickEcology(dt);
      const a=recent(),pace=walker.pace;
      a.paceSeconds=a.pace===pace?(a.paceSeconds||0)+dt:0;a.pace=pace;
      if(a.paceSeconds>=20&&['cycling','running','still'].includes(pace))a[pace]=now;
      if(env.time==='night')a.night=now;
      if(Number.isFinite(env.elevationM)){
        a.baseElevation??=env.elevationM;
        if(env.elevationM-a.baseElevation>=100){a.climb=now;a.baseElevation=env.elevationM;}
      }
      const partner=getLeadPartner();
      if(partner&&state.friendshipIntroduced){
        if(a.buddy===partner.uid&&partner.friendship>a.friendship)a.bond=now;
        a.buddy=partner.uid;a.friendship=partner.friendship;
      }
    }
    if(!o)return false;
    if(Opening.tick(state,dt)){
      Storage.save(state);
      syncPokenavUnreadBadge();
    }
    if(o.stage==='mail'&&!o.navTip&&o.seconds>=12){
      o.navTip=true;
      showToast('Open the blinking PokéNav, then INBOX → Professor Oak.');
    }
    if(o.stage==='pidgey'&&global.maplibregl&&now>=storyCheck){
      storyCheck=now+400;
      let bird=mapSpawns.find(s=>s.encounter.lesson);
      if(bird&&outOfReach(bird)){removeMapSpawn(bird.id);bird=null;}
      if(!bird){
        const enc=o.bird ||= Ecology.createSpecialEncounter(16,env,'First catch');
        enc.shiny=false;enc.lesson=true;enc.level=3;enc.size.code='NORMAL';enc.size.deltaPct=0;
        enc.size.actualHeightM=enc.species.heightDm/10;enc.size.isUltraRare=false;
        const pt=storyPoint();
        bird=spawnWildOnMap(true,null,{encounter:enc,lat:pt.lat,lon:pt.lon,forcedState:'idle'});
        if(bird){
          bird.carryingBall=false;
          const pin=bird.marker?.getElement()?.querySelector('.wild-sprite-pin');
          revealStory(pin);
          Storage.save(state);
        }
      }
      if(bird&&!o.tapped&&!o.hinted&&o.seconds>=16){
        o.hinted=true;Storage.save(state);
        fieldDialogue({},'Professor Oak',['Well, look at that! A wild Pidgey! Tap it to get a closer look.'],'Got it!',()=>{});
      }
    }
    if(o.stage==='register'){
      if(!state.pendingDiscoveries?.includes(16))(state.pendingDiscoveries||=[]).unshift(16);
      presentDiscoveries();
    }
    if(o.stage==='farewell'){
      requiredDialogue('Professor Oak',['Two entries already! Here are five more Poké Balls. I’ll send five more when you reach five species.',
        'If you ever need me, send me a message on your PokéNav. Good luck, '+state.trainerName+'!'],'Explore',()=>{
        Opening.stage(state,'free');state.battleKit=true;delete o.bird;
        hasHydratedSpawns=true;postEncounterCooldownUntil=0;firstWildAt=Date.now()+1000;
        Storage.save(state);renderProfileUI();
        populateWorldAssetsAround(walker.lat,walker.lon,true);
      });
    }
    if(Opening.guided(state))return true;
    if(now>=storyCheck){
      storyCheck=now+500;
      if(Opening.health(state))Storage.save(state);
      const alreadySupplied=state.emergencyBalls;
      if(Progression.fieldAid(state)){
        Storage.save(state);renderProfileUI();syncPokenavUnreadBadge();
        showToast(alreadySupplied||!state.emergencyBalls?'Nurse Joy is nearby.':'Oak sent supplies. Check your PokéNav.');
      }
      tickStoryVisitor(o);
      checkGymTrainers(o);
      if(now>=lastCheckpoint+15000){
        lastCheckpoint=now;
        if(state.careStays?.some(stay=>!stay.returned && stay.returnAt<=now))settleCare();
        if(!o.legacy&&o.field>=300&&!o.released){o.released=true;processPendingEventsOnOpen();}
        Storage.save(state);
      }
    }
    return false;
  }
  // Resolve the actual placement, even on a mixed land/water viewport.
  // A loading vector tile cannot confirm dry land. Bridges count as land.
  function npcWater({lat,lon}){
    const wet=isPointOnRenderedWater(lat,lon,false);
    if(wet===true)return true;
    if(wet===false&&(!map.getSource?.('openmaptiles')||map.isSourceLoaded?.('openmaptiles')!==false))return false;
    return WorldApi.isPointOnWaterSync(lat,lon);
  }
  function npcLandPoint(min,max){
    for(let i=0;i<28;i++){
      const p=randomPointAround(walker.lat,walker.lon,min,max);
      if(isPointVisibleInMapViewport(p.lat,p.lon)&&npcWater(p)===false&&!isPointOnBuilding(p.lat,p.lon))return p;
    }
    return null;
  }
  function storyPoint(){
    const dry=npcLandPoint(38,52);
    if(dry)return dry;
    for(let i=0;i<8;i++){
      const p=randomPointAround(walker.lat,walker.lon,38,52,true);
      if(isPointVisibleInMapViewport(p.lat,p.lon)&&!isPointOnBuilding(p.lat,p.lon))return p;
    }
    const c=map.project([walker.lon,walker.lat]);
    const p=map.unproject([c.x,Math.max(c.y-75,getMinGroundHorizonY()+36)]);
    return {lat:p.lat,lon:p.lng};
  }
  function outOfReach(n){
    return WorldApi.haversineMeters(walker.lat,walker.lon,n.lat,n.lon)>=Opening.storyRange;
  }
  function revealStory(pin){
    if(pin&&!matchMedia('(prefers-reduced-motion: reduce)').matches)pin.animate([{opacity:0},{opacity:1}],670);
  }
  function tickStoryVisitor(o){
    if(trainerNpcs.some(n=>n.defeated && n.state==='retreating'))return;
    const kind=Opening.visitor(state);
    for(const n of [...trainerNpcs,...pokeCenterMarkers.map(p=>p.data)]){
      if(n.missionVisit&&n.gym?.id===Journey.currentMatch(state)?.id)continue;
      if(!n.storyVisit||n.defeated||n.leaving||n.helped)continue;
      if(n.kind!==kind||outOfReach(n)||(n.gym&&n.gym.id!==Journey.currentMatch(state)?.id)){
        if(n.team)removeTrainerNpc(n.id);else removeNurseNpc(n.id);
      }
    }
    if(o.current!==kind){o.current=kind;Storage.save(state);}
    if(!kind)return;
    let n=nearbyContact(kind);
    if(!n){
      if(kind==='fisherman')n=spawnTrainerNpc(false,kind,true);
      else if(kind.startsWith('leader_'))n=gymVisitor(Journey.currentMatch(state),true);
      else{
        const pt=kind==='nurse_joy'&&o.nurse==='paid'&&!o.wiped?npcLandPoint(26,52):storyPoint();
        if(!pt)return;
        const name=o[kind+'Name'] ||= travelerName(kind);
        n={id:kind+'_story',kind,storyVisit:true,spriteKey:kind==='nurse_joy'?'nurse':kind,
          lat:pt.lat,lon:pt.lon,name};
        mountVisitor(n);
      }
    }
    if(!n||n.storyMounted)return;
    if(kind==='fisherman'&&state.fisherIntroPending){
      n.firstCatch=Data.SPECIES_BY_ID[state.firstWaterCatch]?.name;
      n.greeting=null;
    }
    if(kind==='caretaker')Ecology.startBond(state);
    n.storyVisit=true;n.storyMounted=true;n.declined=true;n.expiresAt=Number.MAX_SAFE_INTEGER;
    const pin=(n.marker||pokeCenterMarkers.find(p=>p.data===n)?.marker)?.getElement().firstElementChild;
    if(pin&&!pin.querySelector('.visitor-sign'))pin.insertAdjacentHTML('afterbegin',visitorSign(n));
    revealStory(pin);
    Storage.save(state);
  }

  // A checkpoint describes the next action. Throw animations themselves are transient.
  function lessonAction(){
    if(!activeEncounter?.lesson||activeBattle?.busy||encounterLocked||pogoThrowing)return null;
    if(activeBattle){
      if(state.opening.hit)return ['#btn-bat-catch','At 2 HP, Pidgey will be easier to catch. Tap CATCH.'];
      if(!$('battle-menu-moves').hidden)return ['.lesson-move','Use this attack to weaken Pidgey.'];
      return ['#btn-bat-fight','Tap FIGHT to choose an attack.'];
    }
    if(activeBerry)return ['#enc-throw-ball','Green! Pidgey is unlikely to run now. Throw another Poké Ball!'];
    if(selectedThrowBerryId)return ['#enc-throw-ball','Tap the berry to toss it to Pidgey.'];
    if(!$('enc-balls-drawer').hidden)return ['#enc-berries [data-berry="razz_berry"]','Pick your Razz Berry.'];
    if(state.opening.hit)return ['#btn-toggle-enc-balls','Orange means it might still escape. Open your BAG for a treat.'];
    if(state.opening.broke)return ['#btn-enc-switch-battle','It broke free! Tap FIGHT.'];
    return ['#enc-throw-ball','A red ring means a tough catch. Tap the Poké Ball to throw it.'];
  }
  function coachCatch(){
    const box=$('encounter-box'),hint=$('lesson-hint');
    const next=lessonAction(), target=next&&box.querySelector(next[0]);
    const before=box.querySelector('.lesson-target');
    if(before!==target){
      before?.classList.remove('lesson-target','new-content');
      target?.classList.add('lesson-target','new-content');
    }
    box.classList.toggle('guided-catch',!!activeEncounter?.lesson);
    hint.hidden=!target;
    const line=$('lesson-line');
    if(target&&line.textContent!==next[1])line.textContent=next[1];
  }
  for(const event of ['pointerdown','click','keydown'])document.addEventListener(event,e=>{
    if(!activeEncounter?.lesson||$('encounter-box').hidden||e.key==='Tab')return;
    const next=lessonAction();
    if(next&&e.target.closest?.(next[0]))return;
    e.preventDefault();e.stopImmediatePropagation();
  },true);

  let nextChorus=0,lastSinger=null,chorusReply=false;
  function tickDawnChorus(now,preview=false){
    if(env.time!=='dawn'){
      nextChorus=0;chorusReply=false;
      return;
    }
    if(!SoundFx||document.hidden||(!preview&&now<nextChorus))return;
    const near=mapSpawns.filter(s=>s.moveState!=='sleeping').map(s=>s.encounter.speciesId);
    const call=Ecology.dawnCall(near,lastSinger,chorusReply);
    lastSinger=call.id;chorusReply=call.answer;nextChorus=now+call.wait;
    SoundFx.playCry(call.id,{volume:call.volume});
  }

  let passiveLast=0,fieldReturnGrace=0;
  function engaged(s){
    return s.encounter.lesson||s.encounter.landmarkId||s.id===activeEncounter?.mapSpawnId||
      s.id===activeBattle?.wildEncounter?.mapSpawnId||s.encounter===activeEncounter||s.encounter===activeBattle?.wildEncounter;
  }
  function backgroundFieldAllowed(){
    return fieldReady&&walker&&map&&isGameStarted()&&!Opening.guided(state)&&!document.hidden&&
      !PokeEco.clock.paused&&!state.activeIdleSession&&!pendingReturn&&!careScene&&
      $('setup-panel').hidden&&$('return-note').hidden&&$('wake-scene').hidden;
  }
  // Reuse the existing field tick and spawn scheduler. Never run collisions or earn rewards here.
  function passiveField(now){
    if(!backgroundFieldAllowed()){passiveLast=0;return;}
    if(!passiveLast){passiveLast=now;return;}
    if(now-passiveLast<750)return;
    const dt=Math.min(1.25,(now-passiveLast)/1000);passiveLast=now;
    for(const s of [...mapSpawns]){
      if(engaged(s)||s.teleportingOut)continue;
      if(s.paint){
        if(!s.paintDone)tickPaint(s,now,Infinity,Infinity);
        continue;
      }
      if(!PokeEco.FieldRules.stepAway(s,dt,now)){removeMapSpawn(s.id);continue;}
      if(s.dirtyPosition)s.marker?.setLngLat([s.lon,s.lat]);
    }
    cleanupExpiredMapSpawns();
  }
  function playAlong(s,now,dt,d,cos){
    if(!walker||d>75||s.encounter.nestId||s.encounter.fieldMove||s.isMigration||
      s.isTerritorial||!['moving','idle','curious'].includes(s.moveState)||now<state.repelUntil)return false;
    const id=s.encounter.speciesId;
    const circle=id===278&&recent().fish>now-90000;
    const follow=id===77&&walker.pace==='cycling'||id===276&&walker.pace==='running';
    if(!circle&&!follow)return false;
    if(!s.playUntil)s.playUntil=now+(circle?17000:8500);
    if(now>=s.playUntil)return false;
    const angle=Math.atan2((walker.lon-s.lon)*cos,walker.lat-s.lat);
    const bearing=circle?angle+Math.PI/2-Math.atan((d-24)/12):angle+(id===77?.65:.12);
    if(circle)s.orbitUntil=Math.min(s.playUntil,now+160);
    const step=dt*(circle?44:Math.max(0,Math.min(10,(d-16)*.55)));
    if(!step)return false;
    s.moveState='moving';s.headingRad=bearing;s.phaseUntil=now+500;
    s.lat+=Math.cos(bearing)*step/111320;s.lon+=Math.sin(bearing)*step/(111320*cos);
    s.marker?.setLngLat([s.lon,s.lat]);return true;
  }
  function startMapMovementLoop() {
    if (mapMoveTimerId) clearInterval(mapMoveTimerId);
    let lastTickTs = Date.now();
    let collisionCheckAccum = 0,nextLiving=0;
    const wet=([lon,lat])=>npcWater({lat,lon});
    const blocked=([lon,lat])=>isPointOnBuilding(lat,lon);
    mapMoveTimerId = setInterval(function () {
      const now = Date.now();
      const dtSec = Math.min(0.12, Math.max(0.015, (now - lastTickTs) / 1000));
      lastTickTs = now;
      if (document.hidden||flight?.active){lastOpeningTick=now;return;}
      if(flight&&now>=(flight.checkAt||0)){
        flight.checkAt=now+120;
        flight.tick(now);
      }
      if(activeEncounter?.lesson||$('encounter-box').classList.contains('guided-catch'))coachCatch();
      if(!readyForField(now)){lastOpeningTick=now;return;}
      if(tickOpening(now))return;
      if(careScene)return;
      if (!hasHydratedSpawns && state.started && now>=firstWildAt) restorePersistedSpawns();
      if(returnSummary.length||state.hatchQueue?.length) showReturnNote();
      if (pendingReturn) settleFieldReturn(now);
      const inPlay=!!$('playground')?.open;
      const playing=inPlay||encounterScene.observing;
      if (!playing&&(isAnyUiOverlayOpen()||fishingSession||encounterScene.active)){passiveField(now);return;}
      if (playing&&!backgroundFieldAllowed())return;
      if(passiveLast){passiveLast=0;fieldReturnGrace=now+1800;updateSpriteDepthSorting();}
      if (!playing&&state?.pendingDiscoveries?.length) { presentDiscoveries(); return; }
      tickDepartures(dtSec);
      if (!playing&&now>=fieldCheckAt) {
        if(!simulation&&!trip&&PokeEco.Walks.update(state,Date.now())){
          Storage.save(state);syncPokenavUnreadBadge();
        }
        updateVisitors();
        const history=recent();
        const key=['fish','wins','harvest','cut','smash','running','cycling','night','climb','still','explore','bond'].filter(x=>history[x]>now-180000).join('.');
        if(key!==history.boostKey){
          history.boostKey=key;
          if(lastTableResult&&!simulation)recomputeAndRender();
        }
        if(!simulation&&!Opening.guided(state)&&(Missions.checkSleep(state)||Missions.checkStripe(state)||Missions.checkPaint(state)||Missions.checkRelic(state)||Missions.checkSymbols(state)||Missions.sampleWeather(state,env,now))){
          Storage.save(state);syncPokenavUnreadBadge();queueMissionProgress(state);
        }

        fieldCheckAt=now+1500;
        syncSites();
        updateNests(now);
        const stranded=partyWipedOut() && !state.bag.revive && !state.bag.max_revive &&
          state.pokedollars<Data.ITEMS.revive.price && !state.box.some(mon=>mon.hp>0);
        if (!stranded) state.stuckSince=0;
        else if (!state.stuckSince) state.stuckSince=now;
        else if (now-state.stuckSince>=300000 && now-(state.lastRescue||0)>=86400000) {
          state.stuckSince=0;
          state.lastRescue=now;
          state.bag.revive=1;
          Storage.save(state);
          showToast('An emergency Revive arrived. Open your Bag to help a Pokémon.');
        }
      }

      tickTrainerNpcs(dtSec, now,playing);
      tickDawnChorus(now);
      if (!mapSpawns.length) return;
      if(now>=nextLiving&&map&&!(now<state.repelUntil)&&!Opening.guided(state)){
        nextLiving=now+6000+Math.random()*5500;
        PokeEco.Living.schedule(mapSpawns,worldAssets,env,now,wet,blocked);
      }
      let anyMoved = false;
      const patches=[];
      for(const id of nestMarkers.keys()){
        const site=state.nestHistory?.[id];if(site)patches.push(site);
      }

      const fadeInfo = getFadeDistancesNow();
      const flashIsOn = fadeInfo.flashOnNow;
      const despawnRadiusM = fadeInfo.fadeEndM; // Exact match: the moment a Pokémon fades completely invisible, it despawns!
      const spdMult = Math.max(0.2, debugConfig.wildSpeedMult || 1.0);

      for (let i = mapSpawns.length - 1; i >= 0; i--) {
        const s = mapSpawns[i];
        if (!s || fieldDuel===s || s.teleportingOut || s.encounter.landmarkId) continue;
        const sid = s.encounter.speciesId;
        if(s.living&&(now<state.repelUntil||s.emergeFrom||s.playGreeting||s.living.until<=now))delete s.living;
        const cosLatS = Math.max(0.2, Math.cos((s.lat * Math.PI) / 180));
        const distToRed = walker ? WorldApi.haversineMeters(walker.lat, walker.lon, s.lat, s.lon) : 999;
        const redSpd = walker ? (walker.speedMs || 0) : 0;

        // 0. Ambush / Burrowing Diglett & Dugtrio dive back underground if left untouched for ~26s!
        if (BURROWED_OVERWORLD_IDS.indexOf(sid) !== -1 && (now - s.createdAt) > 26000) {
          removeMapSpawn(s.id);
          continue;
        }

        if(s.paint){tickPaint(s,now,distToRed,despawnRadiusM);continue;}
        // Keep the saved temperament intact. Cancel an existing pursuit and
        // prevent new charges while the partner is out playing.
        if(inPlay&&s.moveState==='chasing'){
          s.moveState='idle';s.phaseUntil=now+1100;s.animStartedAt=now;
          delete s.challengeAt;
        }
        if(playing&&s.playGreeting?.until>performance.now()&&distToRed<despawnRadiusM&&
           !(s.departAt&&s.departAt<now)&&['moving','idle','curious'].includes(s.moveState))continue;
        // 0a. Despawn immediately once any wild Pokémon reaches the full-invisibility edge (never linger invisibly!)
        // (Give freshly spawned migrations a 3.5s entry grace in case they start right near the edge.)
        if (walker && distToRed >= despawnRadiusM && (!s.isMigration || (now - s.createdAt) > 3500)) {
          removeMapSpawn(s.id);
          continue;
        }

        if (sid === 352 && !s.encounter.revealed) {
          if(s.departAt&&now>=s.departAt){removeMapSpawn(s.id);continue;}
          if(now>=s.phaseUntil){
            s.moveState=s.moveState==='moving'?'idle':'moving';
            s.phaseUntil=now+(s.moveState==='moving'?1500:6500);
            s.headingRad=Math.atan2((s.homeLon-s.lon)*cosLatS,s.homeLat-s.lat)+(Math.random()-.5)*2;
          }
          if(s.moveState==='moving'){
            s.lat+=Math.cos(s.headingRad)*dtSec/111320;s.lon+=Math.sin(s.headingRad)*dtSec/(111320*cosLatS);
            s.marker?.setLngLat([s.lon,s.lat]);anyMoved=true;
          }
          continue;
        }
        if (sid === 143) {
          if(!$('wake-scene').hidden)continue;
          s.moveState = 'sleeping';
          if (s.departAt && now >= s.departAt) removeMapSpawn(s.id);
          continue;
        }
        // 0b. Natural 5–8 Min Lifetime Departure: walk steadily AWAY from Red with added speed, fade out & despawn!
        if (!s.isOverheadFlock && !s.isMigration && s.moveState !== 'fleeing' && s.moveState !== 'departing' && s.departAt && now >= s.departAt) {
          s.moveState = 'departing';
          s.animStartedAt = now;
          if (walker) {
            const dyA = s.lat - walker.lat;
            const dxA = (s.lon - walker.lon) * cosLatS;
            s.headingRad = Math.atan2(dxA, dyA) + (Math.random() - 0.5) * 0.25;
          }
        }

        if (s.moveState === 'departing') {
          if (walker) {
            const dyA = s.lat - walker.lat;
            const dxA = (s.lon - walker.lon) * cosLatS;
            const awayAng = Math.atan2(dxA, dyA);
            const diffA = Math.atan2(Math.sin(s.headingRad - awayAng), Math.cos(s.headingRad - awayAng));
            if (Math.abs(diffA) > 0.7) s.headingRad = awayAng;
          }
          const depSpd = Math.max(2.6, (s.speedMs || 1.8) * 1.45);
          const stepM = depSpd * dtSec;
          s.lat += (Math.cos(s.headingRad) * stepM) / 111320;
          s.lon += (Math.sin(s.headingRad) * stepM) / (111320 * cosLatS);
          if (s.marker) s.marker.setLngLat([s.lon, s.lat]);
          anyMoved = true;
          if (walker && (WorldApi.haversineMeters(walker.lat, walker.lon, s.lat, s.lon) > despawnRadiusM || now > (s.departAt + 65000))) {
            removeMapSpawn(s.id);
          }
          continue;
        }

        // Make newly emerged visitors walk clear of the tufts. Other ground
        // Pokémon turn away at the edge, including after a patch comes into view.
        if((s.emergeFrom||patches.length)&&!s.isOverheadFlock && !s.isMigration && !['fleeing','sleeping','chasing'].includes(s.moveState)){
          if(s.emergeFrom&&WorldApi.haversineMeters(s.emergeFrom.lat,s.emergeFrom.lon,s.lat,s.lon)>=PokeEco.Nests.clearance+1)delete s.emergeFrom;
          const patch=s.emergeFrom||patches.find(n=>Math.abs(n.lat-s.lat)<.00012 && WorldApi.haversineMeters(n.lat,n.lon,s.lat,s.lon)<PokeEco.Nests.clearance);
          if(patch){
            const heading=Math.atan2((s.lon-patch.lon)*cosLatS,s.lat-patch.lat);
            const step=Math.min(1,dtSec*4.8);
            s.headingRad=heading;s.moveState='moving';s.phaseUntil=now+900;
            s.lat+=Math.cos(heading)*step/111320;
            s.lon+=Math.sin(heading)*step/(111320*cosLatS);
            s.marker?.setLngLat([s.lon,s.lat]);anyMoved=true;continue;
          }
        }
        if(!inPlay&&s.encounter.rage==='field'&&!['departing','fleeing'].includes(s.moveState)){
          if(!s.turnAt||now>s.turnAt){
            const dx=(s.homeLon-s.lon)*cosLatS,dy=s.homeLat-s.lat;
            s.headingRad=Math.hypot(dx,dy)*111320>9?Math.atan2(dx,dy):Math.random()*Math.PI*2;
            s.turnAt=now+450+Math.random()*700;
          }
          const step=Math.min(1,dtSec*4.2);
          s.lat+=Math.cos(s.headingRad)*step/111320;s.lon+=Math.sin(s.headingRad)*step/(111320*cosLatS);
          s.marker?.setLngLat([s.lon,s.lat]);anyMoved=true;continue;
        }
        // Repel only changes movement on the map. Anchored sleepers and
        // airborne groups stay in place or follow their normal routes.
        if (walker && now < state.repelUntil && !s.isOverheadFlock && s.moveState!=='sleeping') {
          if(s.moveState==='chasing' || s.moveState==='curious') {
            s.moveState='idle'; s.alertUntil=0; s.phaseUntil=now+1000;
          }
          const steer=distToRed<36 && PokeEco.FieldReturn.avoidance(
            (s.lon-walker.lon)*111320*cosLatS,(s.lat-walker.lat)*111320,travelBearing,s.repelSide);
          if (steer) {
            s.repelSide=steer.side;
            s.headingRad=steer.heading;
            s.moveState='moving';
            s.phaseUntil=now+250;
            const step=Math.min(10,Math.max(4,redSpd+2))*dtSec;
            s.lat+=Math.cos(s.headingRad)*step/111320;
            s.lon+=Math.sin(s.headingRad)*step/(111320*cosLatS);
            s.marker?.setLngLat([s.lon,s.lat]);
            anyMoved=true;
            continue;
          }
          s.repelSide=0;
        }
        // 1. Shy / Sentinel Herd Startle Check: rushing (>= 2.1 m/s within 38m) spooks the Pokémon & its entire group!
        // Abra Teleports immediately instead of running!
        if (walker && (s.isShy || s.isSentinel) && s.moveState !== 'fleeing' && !s.isOverheadFlock) {
          const triggerDist = s.isSentinel ? 44 : 36;
          if (distToRed <= triggerDist && redSpd >= 2.1) {
            if (sid === 63) {
              teleportWildAbraOut(s, 'Startled Abra used Teleport and vanished!');
              continue;
            }
            const spookTargets = s.groupId
              ? mapSpawns.filter(function (m) { return m.groupId === s.groupId; })
              : [s];
            spookTargets.forEach(function (t) {
              if (t.encounter && t.encounter.speciesId === 63) {
                teleportWildAbraOut(t, 'Startled Abra used Teleport and vanished!');
                return;
              }
              t.moveState = 'fleeing';
              t.animStartedAt = now;
              t.alertUntil = now + 2600;
              t.phaseUntil = now + 13000;
              const dyAway = t.lat - walker.lat;
              const dxAway = (t.lon - walker.lon) * cosLatS;
              t.headingRad = Math.atan2(dxAway, dyAway) + (Math.random() - 0.5) * 0.28;
            });
            showToast((s.isSentinel ? 'The large ' + s.encounter.species.name + ' sentinel sounded the alarm! ' : 'Startled ' + s.encounter.species.name + (spookTargets.length > 1 ? ' group! ' : '! ')) + 'Catch them fast before they vanish!');
          }
        }

        if(s.living&&PokeEco.Living.step(s,mapSpawns,now,dtSec,p=>!blocked(p)&&wet(p)===wet([s.lon,s.lat]))){
          if(s.living.moving){s.marker?.setLngLat([s.lon,s.lat]);anyMoved=true}
          continue;
        }
        // 2. Fleeing Pokémon bolt away quickly (4× speed!), dynamically ducking into an interactive hiding spot or despawning!
        if (s.moveState === 'fleeing') {
          const fleeSpeed = Math.max(8.5, (s.speedMs || 2.4) * 4.0);
          const stepM = fleeSpeed * dtSec;
          s.lat += (Math.cos(s.headingRad) * stepM) / 111320;
          s.lon += (Math.sin(s.headingRad) * stepM) / (111320 * cosLatS);
          if (s.marker) s.marker.setLngLat([s.lon, s.lat]);
          anyMoved = true;
          const fleeDist = walker ? WorldApi.haversineMeters(walker.lat, walker.lon, s.lat, s.lon) : 0;
          if (!s.hidTried && fleeDist >= 42 && fleeDist < despawnRadiusM - 15 && now - (s.animStartedAt || 0) >= 2200) {
            s.hidTried = true;
            if (spawnDynamicEscapeHideAsset(s)) {
              removeMapSpawn(s.id);
              continue;
            }
          }
          if (walker && (fleeDist >= despawnRadiusM || now >= s.phaseUntil)) {
            if (!s.hidTried) spawnDynamicEscapeHideAsset(s);
            removeMapSpawn(s.id);
          }
          continue;
        }

        // 3. Weather Migrations, Overhead Flyers & Walking Stampedes (Smooth 20 FPS Glide, NEVER walk into player!)
        if ((s.isMigration || s.isOverheadFlock || s.isStampede) && s.moveState === 'moving') {
          // Grounded non-aggressive migration/stampede members smoothly veer around Red so they NEVER collide into you!
          if (!s.isOverheadFlock && !s.isTerritorial && walker && distToRed < 24) {
            const toRedM = Math.atan2((walker.lon - s.lon) * cosLatS, walker.lat - s.lat);
            const diffM = Math.atan2(Math.sin(s.headingRad - toRedM), Math.cos(s.headingRad - toRedM));
            if (Math.abs(diffM) < 1.25) {
              s.headingRad = toRedM + (diffM >= 0 ? 1.55 : -1.55);
            }
          }
          // Overhead flocks soar fast; solo overhead flyers glide smoothly (~12–18 m/s); walking stampedes bolt at ~1.6× natural speed!
          const migSpd = s.isOverheadFlock
            ? (s.groupId ? (debugConfig.flockSpeedMs || 22.0) : Math.max(11.5, Math.min(18.5, (s.speedMs || 3.4) * 3.8)))
            : s.isStampede
              ? Math.max(5.4, (s.speedMs || 3.2) * 1.65 * spdMult)
              : Math.max(3.4, (s.speedMs || 2.6) * spdMult);
          const stepM = migSpd * dtSec;
          s.lat += (Math.cos(s.headingRad) * stepM) / 111320;
          s.lon += (Math.sin(s.headingRad) * stepM) / (111320 * cosLatS);
          if (s.marker) s.marker.setLngLat([s.lon, s.lat]);
          anyMoved = true;
          if (walker && WorldApi.haversineMeters(walker.lat, walker.lon, s.lat, s.lon) >= despawnRadiusM && (now - s.createdAt) > 3500) {
            removeMapSpawn(s.id);
          }
          continue;
        }

        // 4. Territorial chasers stop within challenge range.
        if (!inPlay && walker && s.isTerritorial && s.moveState !== 'sleeping' && !(now < (state.repelUntil || 0))) {
          if ((s.encounter.fieldMove || distToRed <= 46) && redSpd < 4.5) {
            if (s.moveState !== 'chasing') {
              s.moveState = 'chasing';
              s.animStartedAt = now;
              showToast('A territorial ' + s.encounter.species.name + ' spotted you and is charging!');
            }
            // Field-move opponents challenge the player but leave the decision to them.
            if (s.encounter.fieldMove && distToRed < 14) continue;
            const dyC = walker.lat - s.lat;
            const dxC = (walker.lon - s.lon) * cosLatS;
            s.headingRad = Math.atan2(dxC, dyC);
            let steering=false;
            for(const nest of patches){
              if(Math.abs(nest.lat-s.lat)>.0007)continue;
              const turn=PokeEco.Nests.pursuit(dxC*111320,dyC*111320,
                (nest.lon-s.lon)*cosLatS*111320,(nest.lat-s.lat)*111320,
                s.skirtNest===nest.id?s.skirtSide:0);
              if(!turn.side)continue;
              s.headingRad=turn.heading;
              s.skirtNest=nest.id;
              s.skirtSide=turn.side;
              steering=true;
              break;
            }
            if(!steering)s.skirtSide=0;
            const chaseSpd = Math.max(4.0, (s.speedMs || 2.2) * 1.45);
            const stepM=Math.min(Math.max(0,distToRed-PokeEco.FieldRules.charge.stop),chaseSpd*dtSec);
            s.lat += Math.cos(s.headingRad)*stepM/111320;
            s.lon += Math.sin(s.headingRad)*stepM/(111320*cosLatS);
            if (s.marker) s.marker.setLngLat([s.lon, s.lat]);
            anyMoved = true;
            continue;
          } else if (s.moveState === 'chasing' && (distToRed > 58 || redSpd >= 4.5)) {
            s.moveState = 'idle';
            s.phaseUntil = now + 2500;
          }
        }

        // 5. Nocturnal Light-Moths drift gently near the Flash glow, stopping outside Red's collision ring (>= 25m)!
        if (walker && !(now < state.repelUntil) && (flashIsOn || s.drawnToFlash) && s.isLightMoth && s.moveState !== 'sleeping' && distToRed > 25 && distToRed < 125) {
          const dyL = walker.lat - s.lat;
          const dxL = (walker.lon - s.lon) * cosLatS;
          s.headingRad = Math.atan2(dxL, dyL);
          s.moveState = 'moving';
          const driftSpd = Math.max(2.0, (s.speedMs || 1.8) * 0.85);
          s.lat += (Math.cos(s.headingRad) * driftSpd * dtSec) / 111320;
          s.lon += (Math.sin(s.headingRad) * driftSpd * dtSec) / (111320 * cosLatS);
          if (s.marker) s.marker.setLngLat([s.lon, s.lat]);
          anyMoved = true;
          continue;
        }

        if(playAlong(s,now,dtSec,distToRed,cosLatS)){anyMoved=true;continue;}
        // 6. Curious / Friendly Pokémon approach calmly and stop respectfully at >= 23m (NEVER bump into Red!)
        if (walker && !(now < state.repelUntil) && s.isCurious && s.moveState !== 'sleeping' && distToRed <= (env.movement==='still'&&env.osmTags?.includes('bench')?75:s.moveState==='curious'?63:58) && redSpd < (s.moveState==='curious'?3.1:2.6)) {
          if (s.moveState !== 'curious') {
            s.moveState = 'curious';
            s.animStartedAt = now;
          }
          const dyQ = walker.lat - s.lat;
          const dxQ = (walker.lon - s.lon) * cosLatS;
          s.headingRad = Math.atan2(dxQ, dyQ);
          // One approach per individual. isCurious also persists on reload.
          if(distToRed<=23.1){
            s.isCurious=false;
            s.moveState='moving';
            s.headingRad=pickSafeWanderHeading(s,cosLatS);
            s.phaseUntil=now+2000+Math.random()*2600;
            s.animStartedAt=now;
            scheduleSpawnSave();
            continue;
          }
          const curSpd = Math.min((distToRed-23)/dtSec,Math.max(1.6, (s.speedMs || 1.6) * 0.75));
          s.lat += (Math.cos(s.headingRad) * curSpd * dtSec) / 111320;
          s.lon += (Math.sin(s.headingRad) * curSpd * dtSec) / (111320 * cosLatS);
          if (s.marker) s.marker.setLngLat([s.lon, s.lat]);
          anyMoved = true;
          continue;
        } else if (s.moveState === 'curious') {
          s.moveState = 'idle';
          s.phaseUntil = now + 2200;
        }

        // 7. Mini-Ecosystem Predator/Prey & Meowth Item-Curiosity!
        if (s.moveState === 'moving' && PREDATOR_IDS.indexOf(sid) !== -1) {
          if (sid === 52) {
            const nearBall = worldAssets.find(function (a) {
              return a.kind === 'item_ball' && WorldApi.haversineMeters(s.lat, s.lon, a.lat, a.lon) < 42;
            });
            if (nearBall) {
              s.headingRad = Math.atan2((nearBall.lon - s.lon) * cosLatS, nearBall.lat - s.lat);
            }
          } else if(!inPlay) {
            const nearPrey = mapSpawns.find(function (p) {
              return p !== s && PREY_IDS.indexOf(p.encounter.speciesId) !== -1 && WorldApi.haversineMeters(s.lat, s.lon, p.lat, p.lon) < 38;
            });
            if (nearPrey) {
              s.headingRad = Math.atan2((nearPrey.lon - s.lon) * cosLatS, nearPrey.lat - s.lat);
              nearPrey.moveState = 'moving';
              nearPrey.headingRad = Math.atan2((nearPrey.lon - s.lon) * cosLatS, nearPrey.lat - s.lat);
              nearPrey.phaseUntil = now + 2200;
            }
          }
        }

        if (now >= s.phaseUntil) {
          let nextState = 'moving';
          if (s.moveState === 'sleeping') {
            const stayAsleepProb = s.isBridgeSnorlax ? 0.99 : (s.isOutOfHoursSleeper ? 0.92 : (s.isSleepy ? 0.72 : 0.35));
            if (Math.random() < stayAsleepProb) {
              nextState = 'sleeping';
            } else {
              nextState = (s.isShy && distToRed < 32 && redSpd > 0.8) ? 'fleeing' : (Math.random() < 0.65 ? 'idle' : 'moving');
            }
          } else {
            const roll = Math.random();
            const napRollProb = (env.time === 'day' && !s.isOutOfHoursSleeper && !s.isSleepy && !s.isBridgeSnorlax)
              ? 0.006
              : s.sleepProb;
            if (roll < napRollProb && !s.isSentinel && !s.encounter.fieldMove && !s.encounter.rage) {
              nextState = 'sleeping';
            } else if (roll < napRollProb + s.idleProb) {
              nextState = (Math.random() < 0.16 && !s.isSleepy) ? 'hopping' : 'idle';
            }
          }

          if (nextState !== s.moveState) {
            const wokeUp = s.moveState === 'sleeping' && nextState !== 'sleeping';
            if (wokeUp && nextState === 'fleeing' && sid === 63) {
              teleportWildAbraOut(s, 'The sleeping Abra woke up startled and used Teleport!');
              continue;
            }
            s.moveState = nextState;
            s.animStartedAt = now;
            if (nextState === 'fleeing' && walker) {
              s.alertUntil = now + 2200;
              s.headingRad = Math.atan2((s.lon - walker.lon) * cosLatS, s.lat - walker.lat);
              showToast(s.encounter.species.name + ' woke up startled and bolted away!');
            } else if (wokeUp) {
              showToast(s.encounter.species.name + ' just woke up!');
            }
          }

          if (nextState === 'fleeing') {
            s.phaseUntil = now + 9500;
          } else if (nextState === 'sleeping') {
            s.phaseUntil = (s.isOutOfHoursSleeper || s.isBridgeSnorlax || s.isSleepy)
              ? (now + 32000 + Math.floor(Math.random() * 42000))
              : (now + 8000 + Math.floor(Math.random() * 8000));
          } else if (nextState === 'hopping') {
            s.phaseUntil = now + (1100 + Math.floor(Math.random() * 900));
          } else if (nextState === 'idle') {
            s.phaseUntil = now + (2400 + Math.floor(Math.random() * 4400));
          } else {
            s.phaseUntil = now + (1800 + Math.floor(Math.random() * 4200));
            s.headingRad = pickSafeWanderHeading(s, cosLatS);
          }
        }

        if (s.moveState === 'moving' && s.speedMs > 0) {
          // Continuously guard so random wandering NEVER walks directly into the player!
          if (walker && distToRed < 42) {
            const toRedAng = Math.atan2((walker.lon - s.lon) * cosLatS, walker.lat - s.lat);
            const diffR = Math.atan2(Math.sin(s.headingRad - toRedAng), Math.cos(s.headingRad - toRedAng));
            if (Math.abs(diffR) < 1.15) {
              s.headingRad = toRedAng + (diffR >= 0 ? 1.55 : -1.55);
            }
          }
          const stepM = s.speedMs * spdMult * dtSec;
          s.lat += (Math.cos(s.headingRad) * stepM) / 111320;
          s.lon += (Math.sin(s.headingRad) * stepM) / (111320 * cosLatS);
          if (s.marker) s.marker.setLngLat([s.lon, s.lat]);
          anyMoved = true;
        }
      }

      // Soft Pokémon-to-Pokémon Separation: keep every pair of non-overhead wild Pokémon cleanly separated!
      const minSepM = Math.max(3, debugConfig.minSeparationM || 9.5);
      for (let a = 0; a < mapSpawns.length; a++) {
        const p1 = mapSpawns[a];
        if (!p1 || p1.paint || p1.encounter.speciesId === 143 || p1.isOverheadFlock || p1.teleportingOut) continue;
        for (let b = a + 1; b < mapSpawns.length; b++) {
          const p2 = mapSpawns[b];
          if (!p2 || p2.paint || p2.encounter.speciesId === 143 || p2.isOverheadFlock || p2.teleportingOut) continue;
          if(p1.living?.peer===p2.id)continue;
          const dPair = WorldApi.haversineMeters(p1.lat, p1.lon, p2.lat, p2.lon);
          if (dPair < minSepM) {
            const cosP = Math.max(0.2, Math.cos((p1.lat * Math.PI) / 180));
            let ang = (dPair > 0.15)
              ? Math.atan2((p2.lon - p1.lon) * cosP, p2.lat - p1.lat)
              : ((a * 1.7 + b * 2.3) % (Math.PI * 2));
            const pushM = Math.min(0.65, (minSepM - dPair) * 0.25) * (dtSec / 0.05);
            const dLatP = (Math.cos(ang) * pushM) / 111320;
            const dLonP = (Math.sin(ang) * pushM) / (111320 * cosP);
            p1.lat -= dLatP; p1.lon -= dLonP;
            p2.lat += dLatP; p2.lon += dLonP;
            if (p1.marker) p1.marker.setLngLat([p1.lon, p1.lat]);
            if (p2.marker) p2.marker.setLngLat([p2.lon, p2.lat]);
          }
        }
      }

      // Resolve the minimum gap after pair separation and player GPS changes.
      // Keep polling a stationary challenge through its 300 ms warning hop.
      let nearbyChaser=false;
      if(walker&&!inPlay)for(const s of mapSpawns){
        if(!s?.isTerritorial||s.moveState!=='chasing'||s.isOverheadFlock||s===fieldDuel||s.encounter.fieldMove)continue;
        nearbyChaser=true;
        if(PokeEco.FieldRules.keepChargeGap(s,walker))s.marker?.setLngLat([s.lon,s.lat]);
      }
      collisionCheckAccum += dtSec;
      if (!playing && (anyMoved||nearbyChaser) && walker && collisionCheckAccum >= 0.22) {
        collisionCheckAccum = 0;
        checkMapSpawnCollisions(walker.lat, walker.lon);
      }
    }, 50);
  }

  function getMinGroundHorizonY() {
    if (!map) return 0;
    const canvasEl = map.getCanvas ? map.getCanvas() : null;
    const viewH = (canvasEl && canvasEl.clientHeight) || global.innerHeight || 600;
    const pitch = map.getPitch ? map.getPitch() : 0;
    const halfFovRad = (36.87 / 2) * (Math.PI / 180);
    const focalPx = viewH / (2 * Math.tan(halfFovRad));
    const centerY = (viewH + getCurrentCameraTopPadPx()) * 0.5;
    const horizonPx = pitch > 10 ? (centerY - focalPx * Math.tan(((90 - pitch) * Math.PI) / 180)) : -999;
    return Math.max(0, horizonPx + 14);
  }

  function isPointVisibleInMapViewport(lat, lon) {
    if (!map || typeof map.project !== 'function') return true;
    try {
      const c = map.getCanvas ? map.getCanvas() : null;
      if (!c) return true;
      const w = c.clientWidth || global.innerWidth || 800;
      const h = c.clientHeight || global.innerHeight || 600;
      const pt = map.project([lon, lat]);
      const minVisY = Math.max(Math.round(h * 0.24), Math.round(getMinGroundHorizonY() + 14));
      return pt.x >= 32 && pt.x <= (w - 32) && pt.y >= minVisY && pt.y <= (h - 68);
    } catch (e) {
      return true;
    }
  }

  function randomPointAround(lat, lon, minM, maxM, preferVisible) {
    const fadeInfo = getFadeDistancesNow();
    const safeMaxM = Math.max(minM + 6, Math.min(maxM, fadeInfo.fadeStartM - 4));
    let fallback = null;
    const tries = preferVisible ? 20 : 1;
    for (let i = 0; i < tries; i++) {
      const dist = minM + Math.random() * (safeMaxM - minM);
      const angle = Math.random() * Math.PI * 2;
      const dLat = (Math.cos(angle) * dist) / 111320;
      const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
      const dLon = (Math.sin(angle) * dist) / (111320 * cosLat);
      const cand = { lat: lat + dLat, lon: lon + dLon, distM: Math.round(dist) };
      if (!fallback) fallback = cand;
      if (!preferVisible || isPointVisibleInMapViewport(cand.lat, cand.lon)) {
        return cand;
      }
    }
    // Guaranteed in-vision screen-space fallback BELOW the horizon line so spawns NEVER cull hidden on mobile portrait!
    if (preferVisible && map && typeof map.unproject === 'function') {
      try {
        const c = map.getCanvas ? map.getCanvas() : null;
        const w = (c && c.clientWidth) || global.innerWidth || 800;
        const h = (c && c.clientHeight) || global.innerHeight || 600;
        const topY = Math.max(h * 0.28, getMinGroundHorizonY() + 20);
        const spanY = Math.max(40, (h - 90) - topY);
        for (let k = 0; k < 14; k++) {
          const sx = w * (0.14 + Math.random() * 0.72);
          const sy = topY + Math.random() * spanY;
          const ll = map.unproject([sx, sy]);
          const dU = WorldApi.haversineMeters(lat, lon, ll.lat, ll.lng);
          if (dU >= minM && dU <= safeMaxM) {
            return { lat: ll.lat, lon: ll.lng, distM: Math.round(dU) };
          }
        }
      } catch (e) { /* fall through */ }
    }
    return fallback;
  }

  function buildSpawnPinHtml(spawnObj) {
    const enc = spawnObj.encounter;
    const mystery = $('ctrl-mystery-pins').checked;

    if (mystery || !PmdSprites) {
      const classes = ['wild-pin'];
      if (!mystery && enc.shiny) classes.push('shiny');
      if (!mystery && enc.size && enc.size.isUltraRare) classes.push('ultra-size');

      let label = '?';
      if (!mystery) {
        label = (enc.shiny ? '★ ' : '') + enc.species.name;
        if (enc.size && enc.size.isUltraRare) label += ' [' + enc.size.code.replace(' ★', '') + ']';
      } else if (enc.shiny) {
        label = '? ★';
      }
      return '<div class="' + classes.join(' ') + '">' + escapeHtml(label) + '</div>';
    }

    // Animated PMDCollab pixel-art sprite pin + Elastic Stretch-Jump & Context Particles (Leaves / Clouds / Water Drops!)
    const wrapClasses = ['wild-sprite-pin'];
    if(enc.rage)wrapClasses.push('angry-mon');
    if (enc.speciesId===352 && !enc.revealed) wrapClasses.push('camouflaged');
    if (enc.shiny) wrapClasses.push('shiny');
    if (enc.size && enc.size.isUltraRare) wrapClasses.push('ultra-size');
    if (spawnObj.isOverheadFlock) wrapClasses.push('is-overhead-flyer');
    const isFreshArrival = (Date.now() - (spawnObj.createdAt || 0) < 950);
    if (isFreshArrival) wrapClasses.push('wild-spawning-in');

    const zzzHidden = spawnObj.moveState === 'sleeping' ? '' : ' hidden';
    const starHtml = enc.shiny&&!(enc.speciesId===352&&!enc.revealed) ? '<span class="wild-shiny-star">★</span>' : '';
    const isSwimmingMon = !!(spawnObj.elevationMode === 'floating' || env.onWater || (enc.species && enc.species.types && enc.species.types.indexOf('Water') !== -1 && (env.nearWater || spawnObj.isMigration)));
    let particleHtml = '';
    if (isFreshArrival&&enc.speciesId!==352&&!spawnObj.paint) {
      if (spawnObj.isOverheadFlock) {
        // Flying migration: puffy little clouds popping out!
        particleHtml = '<div class="wild-spawn-leaves">' +
          '<span class="spawn-leaf is-cloud lf-1"></span>' +
          '<span class="spawn-leaf is-cloud lf-2"></span>' +
          '<span class="spawn-leaf is-cloud lf-3"></span>' +
          '<span class="spawn-leaf is-cloud lf-4"></span>' +
          '<span class="spawn-leaf is-cloud lf-5"></span>' +
        '</div>';
      } else if (spawnObj.isMigration && isSwimmingMon) {
        // Swimming water migration: puffy spray clouds + water droplets!
        particleHtml = '<div class="wild-spawn-leaves">' +
          '<span class="spawn-leaf is-cloud lf-1"></span>' +
          '<span class="spawn-leaf is-water lf-2"></span>' +
          '<span class="spawn-leaf is-cloud lf-3"></span>' +
          '<span class="spawn-leaf is-water lf-4"></span>' +
          '<span class="spawn-leaf is-water lf-5"></span>' +
        '</div>';
      } else if (isSwimmingMon) {
        // Swimming Pokémon: crisp water droplets!
        particleHtml = waterBurst;
      } else {
        // Land Pokémon: rustling green leaves!
        particleHtml = PokeEco.NestScene.leafBurst;
      }
    }
    const owBallUrl = (spawnObj.carryingBall || enc.guardedLoot) && GbaAssets?.getWorldAssetUrl('item_ball');
    const carriedBallHtml = owBallUrl
      ? '<span class="wild-loot-bubble"><img src="'+owBallUrl+'" alt="Carrying an item"></span>'
      : '';
    const sizeStyle = ' style="--size-scale:' + (spawnObj.sizeScale || 1.0) + ';"';
    return '<div class="' + wrapClasses.join(' ') + '"' + sizeStyle + '>' +
      starHtml +
      (spawnObj.encounter.lesson&&!state.opening.tapped?'<img hidden class="visitor-sign" alt="!" src="assets/field/alert.png">':'') +
      '<span class="wild-zzz"' + zzzHidden + '>zZz</span>' +
      '<span class="wild-alert" hidden>!</span>' +
      carriedBallHtml + particleHtml +
      '<canvas class="wild-sprite-canvas" width="160" height="200"></canvas>' +
      '<div class="sprite-hitbox"></div>' +
    '</div>';
  }

  function refreshAllMapSpawnPins() {
    if (!map) return;
    mapSpawns.forEach(function (s) {
      if (s.marker && s.marker.getElement()) {
        s.marker.getElement().innerHTML = buildSpawnPinHtml(s);
      }
    });
  }

  function updateMapSpawnCounter() {
    const count=$('map-spawn-count'),cap=$('map-spawn-cap'),limit=String(getEffectiveSpawnCap());
    if (count && count.textContent!==String(mapSpawns.length)) count.textContent=String(mapSpawns.length);
    if (cap && cap.textContent!==limit) cap.textContent=limit;
  }

  function removeMapSpawn(spawnId,fade=false) {
    const idx = mapSpawns.findIndex(function (s) { return s.id === spawnId; });
    if (idx === -1) return;
    const item = mapSpawns.splice(idx, 1)[0];
    if(fade&&item.marker&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const el=item.marker.getElement();
      el.inert=true;
      el.animate([{opacity:1},{opacity:0}],{duration:500,fill:'forwards'});
      setTimeout(()=>item.marker.remove(),510);
    }else item.marker?.remove();
    if(item.paint)PokeEco.PaintTrail.fade(map,item.paint);
    updateMapSpawnCounter();
    scheduleSpawnSave();
  }

  function clearAllMapSpawns() {
    mapSpawns.forEach(function (s) {
      if (s.marker) s.marker.remove();
    });
    mapSpawns = [];
    PokeEco.PaintTrail.sync(map);
    updateMapSpawnCounter();
  }

  function cleanupExpiredMapSpawns(resuming=false) {
    const now = Date.now();
    const fadeEndM = getFadeDistancesNow().fadeEndM;
    const live=encounterScene.observing||$('playground')?.open;
    const departureGrace=resuming||(!live&&isAnyUiOverlayOpen())?0:95000;
    const keep = [];
    mapSpawns.forEach(function (s) {
      if(engaged(s)){keep.push(s);return;}
      const hardExpired = s.departAt ? (now > s.departAt + departureGrace) : (now - s.createdAt > MAP_SPAWN_MAX_LIFE_MS + 95000);
      const dist = walker ? WorldApi.haversineMeters(walker.lat, walker.lon, s.lat, s.lon) : 0;
      const following=s.paint&&!s.paintDone&&walker&&nearArtist(s.paint,[walker.lat,walker.lon]);
      const fullyFadedOut = walker && !following && dist >= fadeEndM && (!s.isMigration || (now - s.createdAt) > 3500);
      if (hardExpired || fullyFadedOut) {
        if (s.marker) s.marker.remove();
      } else {
        keep.push(s);
      }
    });
    const lostPaint=mapSpawns.some(s=>s.paint&&!keep.includes(s));
    mapSpawns = keep;
    if(lostPaint)PokeEco.PaintTrail.sync(map);
    updateMapSpawnCounter();
  }

  function isFarEnoughFromOtherSpawns(lat, lon, minGapM) {
    const gap = minGapM || 10;
    for (let i = 0; i < mapSpawns.length; i++) {
      const m = mapSpawns[i];
      if (!m || m.isOverheadFlock) continue;
      if (WorldApi.haversineMeters(lat, lon, m.lat, m.lon) < gap) return false;
    }
    return true;
  }

  function spawnWildOnMap(userTriggered, tileBounds, customOpts) {
    if(Opening.guided(state)&&!customOpts?.encounter?.lesson)return null;
    if (!fieldReady || Date.now()<firstWildAt) return;
    if (!walker) return null;
    const opts = customOpts || null;
    if (!opts && (!lastTableResult || !lastTableResult.rows.length)) return null;
    cleanupExpiredMapSpawns();
    const baseEffCap = getEffectiveSpawnCap() + (opts?.fieldMove ? 3 : 0);
    const isGroupOrMig = !!(opts && (opts.isMigration || opts.groupId));
    // Strict on-screen limit: automatic spawns wait until an existing Pokémon despawns to open a slot!
    if (!opts?.landmarkId && !userTriggered && !isGroupOrMig && !opts?.encounter && mapSpawns.length >= baseEffCap) {
      return null;
    }
    const hardCap = isGroupOrMig ? (baseEffCap + 5) : (userTriggered ? (baseEffCap + 2) : baseEffCap);
    if (mapSpawns.length >= hardCap && !opts?.landmarkId && !opts?.encounter) {
      if (userTriggered) removeMapSpawn(mapSpawns[0].id);
      else return null;
    }

    let ordinary=false;
    let enc = null;
    if (opts?.encounter) enc = opts.encounter;
    else if (opts && opts.speciesId) {
      const sp = Data.SPECIES_BY_ID[opts.speciesId];
      if (!sp) return null;
      enc = Ecology.createEncounterFromTable({
        rows: [{ species: sp, weight: 10, percent: 100, reasons: [opts.reason || 'Flock / Migration'], weatherBoost: false }],
        totalWeight: 10
      }, env, state.catchCombo, opts.isLeader);
    } else {
      if(forecastUntil>Date.now()&&!mapSpawns.some(s=>s.encounter?.speciesId===351)){
        forecastUntil=0;state.lastForecastRoll=Date.now();
        const study=state.missions?.active?.find(m=>m.id===Missions.forecastStudy);
        if(Math.random()<(study?.forms?.length===1 ? .3 : .2))enc=Ecology.createSpecialEncounter(351,env,'Weather change');
      }
      if(!enc&&state.castformUntil>Date.now()&&!env.onWater&&!['freshwater','saltwater'].includes(env.biome)&&
          !mapSpawns.some(s=>s.encounter?.speciesId===351)&&Math.random()<.07)
        enc=Ecology.createSpecialEncounter(351,env,'Weather research');
      enc ||= Journey.trainingEncounter(state,env);
      if(!enc&&!opts&&!userTriggered&&Missions.paintUnlocked(state)&&paintPaths.length&&!env.onWater&&!mapSpawns.some(s=>s.paint)&&
          Date.now()>(state.nextPaint||0)&&Math.random()<.015){
        const line=paintRouteHere();
        if(line){
          const artist=Ecology.createSpecialEncounter(235,env,'Follow the paint','paint');
          if(artist){
            const [lat,lon]=line.at(-1);
            return spawnWildOnMap(false,null,{lat,lon,encounter:artist,paint:line,forcedState:'idle'});
          }
        }
      }
      if(!enc&&!opts&&!userTriggered&&!mapSpawns.some(s=>s.encounter?.speciesId===201)&&Missions.symbolRoll(state,env))
        enc=Ecology.createSpecialEncounter(201,env,'The Moving Letters');
      ordinary=!enc&&!opts&&!userTriggered;
      enc ||= Ecology.createEncounterFromTable(lastTableResult, env, state.catchCombo);
    }
    if (!enc || PokeEco.FieldRules.blockedInWild(enc.speciesId,enc.fieldSource)) return null;

    let pt;
    const isBridgeSnorlax =
      !opts &&
      Array.isArray(enc.species.traits) &&
      enc.species.traits.indexOf('sleeping_blocker') !== -1 &&
      Array.isArray(env.bridgePoints) &&
      env.bridgePoints.length > 0;
    const willBeGroupLead = !opts && (FLOCK_SPECIES_IDS.indexOf(enc.speciesId) !== -1 || SENTINEL_HERD_IDS.indexOf(enc.speciesId) !== -1);

    if (opts && typeof opts.lat === 'number' && typeof opts.lon === 'number') {
      pt = { lat: opts.lat, lon: opts.lon, distM: Math.round(WorldApi.haversineMeters(walker.lat, walker.lon, opts.lat, opts.lon)) };
    } else if (isBridgeSnorlax) {
      // Spawn Snorlax RIGHT ON TOP OF the mapped bridge roadway (never directly on top of Red!)
      let chosen = null;
      for (let t = 0; t < 16; t++) {
        const bp = env.bridgePoints[Math.floor(Math.random() * env.bridgePoints.length)];
        const jitterLat = ((Math.random() - 0.5) * 4) / 111320;
        const cosL = Math.max(0.2, Math.cos((bp[0] * Math.PI) / 180));
        const jitterLon = ((Math.random() - 0.5) * 4) / (111320 * cosL);
        const bLat = bp[0] + jitterLat;
        const bLon = bp[1] + jitterLon;
        const dM = WorldApi.haversineMeters(walker.lat, walker.lon, bLat, bLon);
        if (dM >= 32) { chosen = { lat: bLat, lon: bLon, distM: Math.round(dM) }; break; }
      }
      pt = chosen || randomPointAround(walker.lat, walker.lon, 34, 74);
    } else if (willBeGroupLead) {
      // Herds & Flocks spawn visibly in front/around your camera (38–78m, never behind the bottom edge or on top of Red!)
      pt = randomPointAround(walker.lat, walker.lon, 38, 78, true);
    } else if (tileBounds) {
      let chosen = null;
      const minR = Math.max(16, debugConfig.spawnRingMinM || 28);
      const maxR = Math.max(minR + 18, debugConfig.spawnRingMaxM || 76);
      for (let t = 0; t < 16; t++) {
        const pLat = tileBounds.south + (0.12 + Math.random() * 0.76) * (tileBounds.north - tileBounds.south);
        const pLon = tileBounds.west + (0.12 + Math.random() * 0.76) * (tileBounds.east - tileBounds.west);
        const dM = WorldApi.haversineMeters(walker.lat, walker.lon, pLat, pLon);
        if (dM >= minR && dM <= maxR + 14 && isPointVisibleInMapViewport(pLat, pLon)) { chosen = { lat: pLat, lon: pLon, distM: Math.round(dM) }; break; }
      }
      pt = chosen || randomPointAround(walker.lat, walker.lon, minR, maxR, true);
    } else {
      // Comfortable wide spawn ring (28–76m normally, up to 112m with Flash!) — prefers visible camera view so spawns don't hide off-screen!
      const flashActiveSpawn = !!(env.flashActive && env.time === 'night' && Date.now() < flashUntil);
      const minRing = Math.max(16, debugConfig.spawnRingMinM || 28);
      const maxRing = flashActiveSpawn ? Math.max(96, (debugConfig.flashRadiusM || 128) - 12) : Math.max(minRing + 16, debugConfig.spawnRingMaxM || 76);
      const sepM = Math.max(3, debugConfig.minSeparationM || 10.0);
      let picked = null;
      for (let tries = 0; tries < 14; tries++) {
        const cand = randomPointAround(walker.lat, walker.lon, minRing, maxRing, tries < 10);
        if (isFarEnoughFromOtherSpawns(cand.lat, cand.lon, sepM)) { picked = cand; break; }
      }
      pt = picked || randomPointAround(walker.lat, walker.lon, minRing, maxRing, true);
    }
    const id = 'msp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    if (opts?.landmarkId) enc.landmarkId=opts.landmarkId;
    enc.mapSpawnId = id;
    if(pt && !enc.nestId && !opts?.isOverheadFlock && !opts?.landmarkId && !opts?.fieldMove){
      for(const id of nestMarkers.keys()){
        const nest=state.nestHistory?.[id];
        if(nest&&WorldApi.haversineMeters(pt.lat,pt.lon,nest.lat,nest.lon)<PokeEco.Nests.clearance)return null;
      }
    }
    if (opts?.fieldMove) enc.fieldMove = true;

    const baseSpeed = (enc.species.stats && typeof enc.species.stats.speed === 'number') ? enc.species.stats.speed : 50;
    const speedMs = +((0.25 + Math.pow(Math.max(5, Math.min(160, baseSpeed)) / 150, 1.35) * 3.55) * 2.0).toFixed(2);
    const isSnorlaxSleeper = Array.isArray(enc.species.traits) && enc.species.traits.indexOf('sleeping_blocker') !== -1;
    const isChronicNapper = [287,289].includes(enc.speciesId) || enc.speciesId === 63 || enc.speciesId === 79 || enc.speciesId === 39 || enc.speciesId === 96;
    const isNocturnalSpecies =
      enc.species.time === 'night' || enc.species.time === 'dusk' ||
      (Array.isArray(enc.species.traits) && enc.species.traits.indexOf('strictly_nocturnal') !== -1);
    const isDaytimeSpecies =
      enc.species.time === 'day' || enc.species.time === 'dawn' ||
      (Array.isArray(enc.species.traits) && enc.species.traits.indexOf('strictly_diurnal') !== -1);
    const isNightNow = env.time === 'night' || env.time === 'dusk';
    const isDayNow = env.time === 'day' || env.time === 'dawn';

    // Only genuinely strictly-nocturnal species nap during the day, and daytime species rarely nap at night!
    // (Prevents spam-spawning from feeling filled with sleeping Pokémon!)
    const isOutOfHoursSleeper = (isNightNow && isDaytimeSpecies && Math.random() < 0.35) ||
      (isDayNow && isNocturnalSpecies && Math.random() < 0.65);
    const isSleepy = isOutOfHoursSleeper || isSnorlaxSleeper || isChronicNapper;
    const isQuick = baseSpeed >= 95 || enc.species.behavior === 'runner';
    const isShy = SHY_FLEE_SPECIES_IDS.indexOf(enc.speciesId) !== -1 || enc.species.behavior === 'shy';

    let sleepProb;
    if (isBridgeSnorlax) {
      sleepProb = 0.99;
    } else if (isNightNow && isNocturnalSpecies) {
      sleepProb = 0;
    } else if (isOutOfHoursSleeper) {
      sleepProb = 0.90;
    } else if (isSnorlaxSleeper) {
      sleepProb = 0.65;
    } else if (isChronicNapper) {
      sleepProb = 0.25;
    } else if (isDayNow) {
      sleepProb = 0.01;
    } else {
      sleepProb = 0.025;
    }

    if(env.fieldEvent?.kind==='spores'&&!opts)sleepProb=Math.min(1,sleepProb+.08);
    const idleProb = isBridgeSnorlax ? 0.01 : isOutOfHoursSleeper ? 0.03 : isSnorlaxSleeper ? 0.16 : isSleepy ? 0.42 : isQuick ? 0.22 : 0.37;
    const initRoll = Math.random();
    if(ordinary&&!willBeGroupLead&&!env.onWater&&!isFlyingOrLevitatingSpecies(enc.species)&&!mapSpawns.some(s=>s.encounter.rage==='field')&&
       !partyWipedOut()&&PokeEco.FieldRules.enragedRoll(state,enc,Date.now()))
      enc.rage='field';
    const startState = enc.rage==='field'?'moving':enc.speciesId === 143 ? 'sleeping' : (opts && opts.forcedState)
      ? opts.forcedState
      : ((isOutOfHoursSleeper || isBridgeSnorlax)
          ? 'sleeping'
          : (initRoll < sleepProb ? 'sleeping' : initRoll < (sleepProb + idleProb) ? 'idle' : 'moving'));

    let sizeScale = 1.0;
    if (enc.size) {
      if (enc.size.code === 'HUGE ★') sizeScale = 1.28;
      else if (enc.size.code === 'XXL') sizeScale = 1.12;
      else if (enc.size.code === 'TINY ★') sizeScale = 0.78;
      else if (enc.size.code === 'XXS') sizeScale = 0.88;
    }

    const elevationMode = getOverworldElevationMode(enc.species, env.onWater);
    const canFlyOrLevitate = isFlyingOrLevitatingSpecies(enc.species);
    const isNaturalFlock = !opts && FLOCK_SPECIES_IDS.indexOf(enc.speciesId) !== -1;
    const isHerdSentinelLead = !opts && SENTINEL_HERD_IDS.indexOf(enc.speciesId) !== -1;
    const isNaturalGroupLead = isNaturalFlock || isHerdSentinelLead;
    if(isNaturalGroupLead)enc.level=Ecology.fieldLevel(enc.species,env,enc.weatherBoost,true);
    const groupId = (opts && opts.groupId) ? opts.groupId : (isNaturalGroupLead ? ('grp_' + id) : null);

    // Universal 30% Rule for Passing Groups & Solo Overhead Flyers:
    // - Natural flying/levitating flock (Pidgey, Spearow): 30% chance to spawn as a passing OVERHEAD flying group!
    // - Natural walking herd (Tauros, Ponyta, Nidorans): 30% chance to spawn as a brisk passing STAMPEDE!
    // - ANY solo flying-capable or levitating Pokémon (including Dragonite, Charizard, Pidgeot, Zubat, Magnemite, Gastly, etc.):
    //   clean universal 30% chance to spawn flying overhead!
    const isNaturalOverheadGroup = isNaturalGroupLead && canFlyOrLevitate && Math.random() < (env.time === 'dawn' ? 0.55 : 0.30);
    const isNaturalStampedeGroup = isNaturalGroupLead && !canFlyOrLevitate && Math.random() < 0.30;
    const canRollSoloOverhead = (!opts || !!opts.allowSoloOverhead) && !isNaturalGroupLead && canFlyOrLevitate && !isBridgeSnorlax;
    const isSoloOverheadFlyer = canRollSoloOverhead && Math.random() < 0.30;
    const effectiveOverhead = (opts && typeof opts.isOverheadFlock === 'boolean')
      ? (opts.isOverheadFlock && canFlyOrLevitate)
      : (isNaturalOverheadGroup || isSoloOverheadFlyer);
    const effectiveStampede = !effectiveOverhead && (!!(opts && opts.isStampede) || isNaturalStampedeGroup);

    // Grazing Herd Sentinel: guaranteed LARGE (XXL or HUGE ★) awake lookout watching over non-stampeding grazing herds!
    const isSentinel = (isHerdSentinelLead && !effectiveStampede) || !!(opts && opts.isSentinel);
    if (isSentinel && enc.size) {
      const makeHuge = Math.random() < 0.35;
      enc.size.code = makeHuge ? 'HUGE ★' : 'XXL';
      enc.size.label = makeHuge ? 'Ultra-Rare HUGE Sentinel' : 'Large Herd Sentinel';
      enc.size.isUltraRare = makeHuge;
      enc.size.deltaPct = makeHuge ? 34 : 20;
      enc.size.multiplier = makeHuge ? 1.34 : 1.20;
      enc.size.actualHeightM = +(enc.size.baseHeightM * enc.size.multiplier).toFixed(2);
      sizeScale = makeHuge ? 1.30 : 1.18;
    }

    let naturalFlyHeading = null;
    if (isSoloOverheadFlyer || isNaturalOverheadGroup || isNaturalStampedeGroup) {
      naturalFlyHeading = Math.random() * Math.PI * 2;
      const startAngleF = naturalFlyHeading + Math.PI;
      const sideSignF = Math.random() < 0.5 ? 1 : -1;
      const perpAngleF = naturalFlyHeading + sideSignF * (Math.PI / 2);
      const lateralMF = isNaturalStampedeGroup ? (26 + Math.random() * 14) : (14 + Math.random() * 18);
      const startDistMF = isSoloOverheadFlyer ? 74 : 78;
      const cosLF = Math.max(0.2, Math.cos((walker.lat * Math.PI) / 180));
      const fLat = walker.lat + (Math.cos(startAngleF) * startDistMF + Math.cos(perpAngleF) * lateralMF) / 111320;
      const fLon = walker.lon + (Math.sin(startAngleF) * startDistMF + Math.sin(perpAngleF) * lateralMF) / (111320 * cosLF);
      pt = { lat: fLat, lon: fLon, distM: Math.round(WorldApi.haversineMeters(walker.lat, walker.lon, fLat, fLon)) };
    }

    // Phase 3+: Partner Silhouette Speech Bubble for BOTH Rare Discoveries AND Unregistered (Uncaught) Nearby Pokémon!
    const isUnregistered = !!(state.started && !(state.pokedex && state.pokedex[enc.speciesId] && state.pokedex[enc.speciesId].caught));
    const isRareDiscovery = !!(enc.shiny || (enc.size && enc.size.isUltraRare) ||
      (enc.species && enc.species.rarityTier === 'ultra_rare') ||
      (!opts && typeof enc.spawnPercent === 'number' && enc.spawnPercent < 1.2));
    const partnerNotice = PokeEco.FieldReturn.rareSignal(enc,!opts);
    if (partnerNotice && !opts && !effectiveOverhead && !effectiveStampede && !isBridgeSnorlax && pt && pt.distM > 50) {
      const visPt = randomPointAround(walker.lat, walker.lon, 24, 48, true);
      if (visPt) pt = visPt;
    }

    if (PmdSprites) {
      PmdSprites.preloadCommonAnims(enc.speciesId, !!enc.shiny);
      if (effectiveOverhead && OVERHEAD_FLIGHT_ANIMS[enc.speciesId]) {
        // Trigger immediate preload of the true sky-flight animation sheet!
        const tmpC = document.createElement('canvas');
        tmpC.width = 4; tmpC.height = 4;
        PmdSprites.drawSpriteFrame(tmpC, { speciesId: enc.speciesId, animPrefs: OVERHEAD_FLIGHT_ANIMS[enc.speciesId], shiny: !!enc.shiny, headingRad: 0, elapsedMs: 0 });
      }
    }

    const nowTs = Date.now();
    const initSleepDur = (isOutOfHoursSleeper || isBridgeSnorlax || isSleepy)
      ? (32000 + Math.floor(Math.random() * 40000))
      : (8000 + Math.floor(Math.random() * 8000));
    const stayMinMs = Math.max(30000, Math.round((debugConfig.stayMinMin || 5) * 60000));
    const stayMaxMs = Math.max(stayMinMs + 15000, Math.round((debugConfig.stayMaxMin || 8) * 60000));
    // Rare Overhead Flyer Carrying a Poké Ball (~14% of solo overhead flyers): tap once to make it drop the ball, tap again to catch!
    const mayCarry = enc.speciesId!==352&&!enc.lesson&&!enc.rage&&!enc.nestId&&!isRareDiscovery && Ecology.canCarryBall(enc);
    if (!mayCarry) delete enc.guardedLoot;
    const carryingBall = mayCarry && effectiveOverhead && !(opts && opts.isMigration) && !isNaturalOverheadGroup && Math.random() < 0.14;
    // Wild Pokémon Guarding a Poké Ball Item (~12% of grounded non-migration spawns): indicated by a bubble on the map, awarded on catch or defeat.
    if (mayCarry && !effectiveOverhead && !effectiveStampede && !(opts && opts.isMigration) && !enc.guardedLoot && Math.random() < 0.12) {
      enc.guardedLoot = Ecology.rollGroundItemBall(state,false,env);
    }

    const spawnObj = {
      id: id,
      lat: pt.lat,
      lon: pt.lon,
      homeLat: pt.lat,
      homeLon: pt.lon,
      baseSpeed: baseSpeed,
      speedMs: speedMs,
      isBridgeSnorlax: isBridgeSnorlax,
      isOutOfHoursSleeper: isOutOfHoursSleeper,
      isSleepy: isSleepy,
      isShy: !enc.fieldMove && isShy,
      isCurious: !enc.fieldMove && (CURIOUS_SPECIES_IDS.includes(enc.speciesId) ||
        (PokeEco.Living.nature(enc)==='playful'&&Math.random()<.22)),
      isTerritorial: !!enc.fieldMove || temperament(enc.speciesId)>
        ({bold:.65,gentle:.79,shy:.85}[PokeEco.Living.nature(enc)]??.7),
      isLightMoth: !enc.fieldMove && LIGHT_MOTH_IDS.indexOf(enc.speciesId) !== -1,
      drawnToFlash:isFlashActiveNow()&&LIGHT_MOTH_IDS.includes(enc.speciesId),
      isLeader:isNaturalGroupLead || !!opts?.isLeader,
      isSentinel: isSentinel,
      isOverheadFlock: effectiveOverhead,
      carryingBall: carryingBall,
      isStampede: effectiveStampede,
      isMigration: !!(opts && opts.isMigration) || isSoloOverheadFlyer || isNaturalOverheadGroup || isNaturalStampedeGroup,
      groupId: groupId,
      sleepProb: enc.fieldMove ? 0 : sleepProb,
      idleProb: idleProb,
      sizeScale: sizeScale,
      elevationMode: elevationMode,
      moveState: (effectiveOverhead || effectiveStampede) ? 'moving' : (isSentinel ? 'idle' : startState),
      headingRad: naturalFlyHeading !== null ? naturalFlyHeading : ((opts && typeof opts.headingRad === 'number') ? opts.headingRad : (Math.random() * Math.PI * 2)),
      animStartedAt: nowTs,
      alertUntil: 0,
      phaseUntil: nowTs + (startState === 'sleeping' && !isSentinel ? initSleepDur : (2000 + Math.floor(Math.random() * 4000))),
      departAt: nowTs + stayMinMs + Math.floor(Math.random() * (stayMaxMs - stayMinMs)),
      encounter: enc,
      createdAt: nowTs,
      cooldownUntil: 0,
      marker: null
    };

    if(opts?.paint){
      spawnObj.paint=opts.paint;
      spawnObj.paintEnd=PokeEco.FieldRules.paintDestination(opts.paint,[walker.lat,walker.lon]);
      spawnObj.departAt=nowTs+20*60000;
      if(opts.testPaint)spawnObj.testPaint=true;
      else state.nextPaint=nowTs+600000;
    }
    if (map && typeof global.maplibregl !== 'undefined') {
      const marker = createGlMarker(pt.lat, pt.lon, buildSpawnPinHtml(spawnObj), {
        zIndex: 100,
        flat: false,
        onClick: function () { triggerMapSpawnEncounter(spawnObj, 'clicked on map'); }
      });
      spawnObj.marker = marker;
      // Clean up temporary spawn-in bounce & leaf burst DOM after animation finishes
      setTimeout(function () {
        const elM = marker.getElement();
        if (!elM) return;
        const pinM = elM.querySelector('.wild-sprite-pin');
        if (pinM) pinM.classList.remove('wild-spawning-in');
        const lf = elM.querySelector('.wild-spawn-leaves');
        if (lf) lf.remove();
      }, 880);
    }

    mapSpawns.push(spawnObj);
    if(enc.speciesId===201&&state.symbolLead&&!opts&&!userTriggered)delete state.symbolLead;
    if(spawnObj.paint){
      spawnObj.marker?.getElement()?.classList.add('paint-hidden');
      updateMapOverlayGeoJson();
      const clue=spawnObj.paintEnd<0?'Check either end to find the artist.':'Look for the artist at the other end.';
      showToast((opts?.testPaint?'Smeargle preview · ':'A trail of green paint! ')+clue);
    }
    if(enc.rage==='field'&&ordinary){
      enc.disguise=null;
      state.rageNext=Date.now()+15*60000;Storage.save(state);
      showToast('An enraged '+enc.species.name+' is nearby! Battle it to help it calm down.');
    }
    updateSpriteDepthSorting();
    updateMapSpawnCounter();
    if(enc.lesson)return spawnObj;
    if (!opts?.returnVisit && !spawnObj.isMigration && !spawnObj.isOverheadFlock) scheduleSpawnSave();

    // Phase 3+: Overhead Flyer / Stampede / Partner Rare-Spawn Notifications
    if (isNaturalStampedeGroup && state.started && activeTab === 'play' && !isAnyUiOverlayOpen()) {
      showToast('Watch out! A ' + enc.species.name + ' stampede is racing through the area — tap them as they run past!', 'encounter');
    } else if (isNaturalOverheadGroup && state.started && activeTab === 'play' && !isAnyUiOverlayOpen()) {
      showToast('A flock of ' + enc.species.name + ' is flying overhead — tap them as they pass!', 'encounter');
    } else if (!partnerPickupAnim && partnerNotice && !opts?.returnVisit && Date.now() >= (lastRareSignal.get(enc.speciesId)||0) + 600000 && Date.now() >= nextPartnerSighting && state.started && activeTab === 'play' && !isAnyUiOverlayOpen() && !(opts && opts.silentCry)) {
      const pMon = getLeadPartner();
      if (pMon) {
        const cosPR = Math.max(0.2, Math.cos((walker.lat * Math.PI) / 180));
        partnerHeadingRad = Math.atan2((pt.lon - walker.lon) * cosPR, pt.lat - walker.lat);
        // The bubble checks registration when drawn, including repeated taps.
        nextPartnerSighting = Date.now() + 30000;
        lastRareSignal.set(enc.speciesId,Date.now());
        activePartnerRareAlert = {
          spawnId: spawnObj.id,
          speciesId: enc.speciesId,
          isRare: isRareDiscovery,
          bubbleUntil: Date.now() + 9500,
          expiresAt: Date.now() + 25000
        };

      }
    }

    // Flock / Grazing Herd spawning: Pidgey, Spearow, Tauros, Ponyta & Nidorans naturally appear in groups of 2–4!
    // If rolled as an Overhead Flying Group OR a Walking Stampede, companions fly/run together along the same heading!
    if (isNaturalFlock || isHerdSentinelLead) {
      const companions = 1 + Math.floor(Math.random() * 3); // 1 to 3 extra members (total 2–4)
      const herdCryIds = [enc.speciesId];
      for (let c = 0; c < companions; c++) {
        let cpt = null;
        if (isNaturalOverheadGroup || isNaturalStampedeGroup) {
          cpt = randomPointAround(pt.lat, pt.lon, 5, 16);
        } else {
          for (let tries = 0; tries < 14; tries++) {
            const cand = randomPointAround(pt.lat, pt.lon, 10, 24);
            if (WorldApi.haversineMeters(walker.lat, walker.lon, cand.lat, cand.lon) >= 32 && isFarEnoughFromOtherSpawns(cand.lat, cand.lon, 10)) {
              cpt = cand;
              break;
            }
          }
          if (!cpt) cpt = randomPointAround(pt.lat, pt.lon, 10, 20);
        }
        herdCryIds.push(enc.speciesId);
        spawnWildOnMap(false, null, {
          speciesId: enc.speciesId,
          lat: cpt.lat,
          lon: cpt.lon,
          groupId: groupId,
          silentCry: true,
          isMigration: isNaturalOverheadGroup || isNaturalStampedeGroup,
          isOverheadFlock: isNaturalOverheadGroup,
          isStampede: isNaturalStampedeGroup,
          headingRad: (naturalFlyHeading !== null) ? (naturalFlyHeading + (Math.random() - 0.5) * 0.14) : undefined,
          forcedState: (isNaturalOverheadGroup || isNaturalStampedeGroup)
            ? 'moving'
            : (isHerdSentinelLead ? (Math.random() < 0.45 ? 'sleeping' : 'idle') : (startState === 'sleeping' ? 'sleeping' : null)),
          reason: isNaturalStampedeGroup
            ? (enc.species.name + ' Stampede')
            : isNaturalOverheadGroup
              ? (enc.species.name + ' Overhead Flock')
              : (isHerdSentinelLead ? (enc.species.name + ' Grazing Herd') : (enc.species.name + ' Flock'))
        });
      }
      if (SoundFx && !isAnyUiOverlayOpen()) {
      SoundFx.playHerdSpawnChimes(herdCryIds.length, 0.85);
      }
    } else if (SoundFx && !isAnyUiOverlayOpen() && !opts?.silentCry) {
      const distVol = Math.max(0.45, Math.min(1.0, 1.0 - (pt.distM || 35) * 0.005));
      SoundFx.playSpawnChime({volume:isAnyUiOverlayOpen() ? .35 : distVol});
    }

    if (userTriggered) {
      const mystery = $('ctrl-mystery-pins').checked;
      setStatus('Spawned ' + (mystery ? 'a mysterious Pokémon' : enc.species.name + (isNaturalFlock ? ' flock' : '')) + ' on the map (' + pt.distM + 'm away). Walk into it or click it!');
    }
    if (!opts && enc.speciesId!==352 && !enc.rage && !effectiveOverhead && !effectiveStampede && mapSpawns.length < baseEffCap) {
      const other = Ecology.companion(enc.speciesId,lastTableResult.rows);
      if (other) {
        const nearby = randomPointAround(pt.lat,pt.lon,11,18);
        spawnWildOnMap(false,null,{speciesId:other,lat:nearby.lat,lon:nearby.lon,
          reason:'Alongside '+enc.species.name, silentCry:true, isOverheadFlock:false});
      }
    }
    return spawnObj;
  }

  function checkMapSpawnCollisions(lat, lon) {
    if(Opening.guided(state))return;
    // Never pop up wild map encounters before Trainer Profile is created or while ANY UI/modal (Nurse Joy, PokéNav, etc.) is open!
    if (!isGameStarted() || isAnyUiOverlayOpen() || !mapSpawns.length) return;
    const now = Date.now();
    // Repel: lets Red walk straight through wild Pokémon without triggering automatic encounters!
    if (now<fieldReturnGrace||now < (state.repelUntil || 0)) return;
    const hitR = Math.max(6, debugConfig.hitRadiusM || MAP_HIT_RADIUS_M);
    for (let i = 0; i < mapSpawns.length; i++) {
      const s = mapSpawns[i];
      if (!s || s.encounter?.rage==='field' || (s.encounter?.speciesId===352 && !s.encounter.revealed) || s.encounter?.speciesId === 143 || s.encounter?.fieldMove || s.isOverheadFlock || s.orbitUntil>now || s.teleportingOut) continue; // Field moves require a tap. Overhead flying flocks NEVER trigger walk-into encounters — click them!
      if (s.paint || now < (s.cooldownUntil || 0)) continue;
      if (now - (s.createdAt || 0) < 2200) continue; // Brief spawn grace so newly appeared Pokémon never ambush instantly!
      const dist = WorldApi.haversineMeters(lat, lon, s.lat, s.lon);
      const charging=s.isTerritorial&&s.moveState!=='sleeping'&&s.moveState!=='fleeing';
      if(charging&&dist>PokeEco.FieldRules.charge.range){
        delete s.challengeAt;
        continue;
      }
      if (dist <= hitR) {
        if(charging&&PokeEco.FieldRules.keepChargeGap(s,{lat,lon}))s.marker?.setLngLat([s.lon,s.lat]);
        if(charging&&!s.challengeAt){
          s.challengeAt=now+300;
          s.marker?.getElement().querySelector('canvas')?.animate([{translate:'0 0'},{translate:'0 -9px'},{translate:'0 0'}],280);
          continue;
        }
        if(s.challengeAt>now)continue;
        triggerMapSpawnEncounter(s, charging?'challenged by a territorial Pokémon':'walked within ' + Math.round(dist) + 'm',false,false,charging);
        return;
      }
    }
  }

  async function blendFieldPose(view){
    // Interpolate the encounter pose from the final field pose while the
    // camera finishes its handoff, including tall and narrow screens.
    const timing={duration:420,easing:'ease-in-out'};
    const target=$('enc-wild-center'),end=target.getBoundingClientRect();
    const from=view.firstElementChild?.getBoundingClientRect();
    const dx=from?from.left+from.width*.5-end.left-end.width*.5:0;
    const dy=from?from.top+from.height*.84-end.top-end.height*.5:0;
    target.animate([{opacity:0,translate:dx+'px '+dy+'px',scale:'.74'},{opacity:1,translate:'0 0',scale:'1'}],timing);
    view.animate([{translate:'0 0'},{translate:(-dx)+'px '+(-dy)+'px'}],timing);
    await view.animate([{opacity:1},{opacity:0}],timing).finished;
  }

  async function inspectFieldPokemon(spawn) {
    const stripe=spawn.encounter.speciesId===352;
    const scene=$('wake-scene'), actor=$('wake-actor');
    // Use a fresh pose cache when revisiting the same sleeper.
    const previous=actor.querySelector('canvas'), canvas=previous.cloneNode(false);
    const hint=$('wake-hint'), flute=$('wake-flute'), close=$('wake-close');
    const sleep=actor.querySelector('.wild-zzz'), status=$('wake-status');
    if(!scene.hidden)return;
    const originalHint=hint.firstChild.nodeValue;
    const originalLabel=scene.getAttribute('aria-label');
    if(stripe){
      scene.setAttribute('aria-label','A strange stripe');
      hint.firstChild.nodeValue='An invisible Pokémon is hiding here! Maybe there’s a way to see it. Your PokéNav recorded the sighting. ';
    }
    previous.replaceWith(canvas);
    const owner=state, enc=spawn.encounter;
    const valid=()=>owner===state && mapSpawns.includes(spawn) && activeTab==='play' && !activeBattle && !activeEncounter;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const source=spawn.marker?.getElement()?.querySelector('.wild-sprite-canvas');
    const initial=(source?.getBoundingClientRect().width||160)/160;
    const scale=Math.min(2.5,innerWidth/145,innerHeight/195);
    let focused=false,handed=false,playing=false,standing=false,frameId,start=performance.now();
    const notes=[];
    function pose(){
      const frame=PmdSprites.drawSpriteFrame(canvas,{speciesId:enc.speciesId,stripe,shiny:!!enc.shiny,
        headingRad:stripe?(spawn.screenPose?.angle??Math.PI):Math.PI,elapsedMs:reduced?0:performance.now()-start,
        animPrefs:stripe?['Idle']:standing?['Idle','Walk']:['Sleep'],elevationMode:'grounded'});
      if(frame&&!standing)sleep.style.bottom=(canvas.height-frame.top+3)+'px';
      frameId=requestAnimationFrame(pose);
    }
    function prompt(button){
      close.hidden=button.hidden=false;
      button.focus({preventScroll:true});
      return new Promise(resolve=>{
        function finish(ok){
          button.onclick=close.onclick=null;
          button.hidden=close.hidden=true;
          resolve(ok);
        }
        button.onclick=()=>finish(true);
        close.onclick=()=>finish(false);
      });
    }
    if(stripe){
      state.sawStripe=true;Missions.checkStripe(state);Storage.save(state);syncPokenavUnreadBadge();
    }else if(!state.sawSleeper){state.sawSleeper=true;Storage.save(state);}
    PmdSprites.preloadCommonAnims(enc.speciesId,!!enc.shiny);
    if(!stripe&&state.bag.poke_flute){
      SoundFx?.prepareFlute();
      const preload=new Image();
      preload.src=Data.getGen5AnimatedUrl(143,!!enc.shiny,false);
    }
    if(source)canvas.getContext('2d').drawImage(source,0,0,160,200);
    scene.style.removeProperty('--target-x');
    scene.style.removeProperty('--target-y');
    sleep.hidden=stripe;scene.hidden=false;
    actor.style.scale=String(scale);
    try{
      pose();
      focused=!!encounterScene.action(spawn,enc.lockedBiome,scene,false);
      if(focused){
        if(!reduced)actor.animate([{scale:initial},{scale}],{duration:780,easing:'ease-in-out'});
        await new Promise(done=>encounterScene.whenFramed(done));
      }
      if(!valid())return;
      if(!await prompt(hint)||stripe||!valid()||!state.bag.poke_flute)return;
      if(!await prompt(flute)||!valid()||!state.bag.poke_flute)return;
      await new Promise(done=>playHmCutIn('poke_flute','Poké Flute',done,null));
      if(!valid())return;
      playing=true;
      SoundFx?.duckMusic(true);
      if(PokeEco.musicNoteUrl&&!reduced){
        for(let i=0;i<3;i++){
          const note=document.createElement('img');
          note.className='flute-note';
          note.alt='';
          note.style.left=(22+i*25)+'%';
          note.style.animationDelay=(i*.45)+'s';
          note.src=PokeEco.musicNoteUrl;
          actor.append(note);
          notes.push(note);
        }
      }
      await SoundFx?.playFieldMove('poke_flute');
      await wait(1400);
      if(!valid())return;
      standing=true;
      sleep.hidden=true;
      start=performance.now();
      status.textContent='Snorlax woke up!';
      status.hidden=false;
      if(!reduced)canvas.animate([{scale:'1.08 .8'},{scale:'.97 1.06'},{scale:'1'}],{duration:380});
      SoundFx?.playCry(143,{volume:.4});
      await wait(1050);
      if(!valid())return;
      status.hidden=scene.hidden=true;
      handed=focused&&encounterScene.handoff();
      triggerMapSpawnEncounter(spawn,'flute',true,handed);
      if(activeEncounter===enc&&!reduced){
        scene.hidden=false;
        await blendFieldPose(scene);
      }
    }finally{
      if(playing)SoundFx?.duckMusic(false);
      notes.forEach(n=>n.remove());
      if(focused&&!handed){
        encounterScene.endAction();
        if(!reduced&&!document.hidden&&valid()){
          await actor.animate([{scale},{scale:initial}],{duration:580,easing:'ease-in-out'}).finished;
        }
      }
      cancelAnimationFrame(frameId);
      scene.hidden=hint.hidden=close.hidden=flute.hidden=status.hidden=true;
      hint.firstChild.nodeValue=originalHint;
      scene.setAttribute('aria-label',originalLabel);
      syncPhoneBack();
    }
  }

  async function revealKecleon(spawn) {
    if(scopeBusy)return;
    scopeBusy=true;
    const owner=state,enc=spawn.encounter;
    const stillHere=()=>state===owner && activeTab==='play' && !activeEncounter && !activeBattle;
    const view=document.createElement('div');
    view.id='scope-view';
    const source=spawn.marker?.getElement()?.querySelector('.wild-sprite-canvas');
    const pin=source?.closest('.wild-sprite-pin');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let focused=false,handed=false;
    const preload=new Image();
    preload.src=Data.getGen5AnimatedUrl(352,!!enc.shiny,false);
    try{
      document.body.append(view);
      await new Promise(done=>playHmCutIn('devon_scope','Devon Scope',done,null));
      if(!stillHere())return;
      if(source?.revealBody&&source.isConnected){
        const rect=source.getBoundingClientRect();
        const sprite=document.createElement('div');
        const stripe=source.cloneNode(false),body=source.cloneNode(false);
        stripe.className=body.className='';
        stripe.getContext('2d').drawImage(source,0,0);
        source.revealBody(body);
        sprite.append(stripe,body);
        body.style.opacity='0';
        sprite.style.width=rect.width+'px';
        sprite.style.height=rect.height+'px';
        view.append(sprite);
        view.style.setProperty('--target-x',rect.left+rect.width/2+'px');
        view.style.setProperty('--target-y',rect.bottom-rect.height*.05+'px');
        pin.style.visibility='hidden';
        focused=!!encounterScene.action(spawn,enc.lockedBiome,view,false);
        const factor=Math.max(1,Math.min(4,innerWidth*.85/Math.max(rect.width,1)));
        const timing={duration:reduced?150:1000,fill:'forwards',easing:'ease-in-out'};
        sprite.animate([{scale:1},{scale:reduced?1:factor}],timing);
        await body.animate([{opacity:0},{opacity:0,offset:.26},{opacity:1}],timing).finished;
        if(!stillHere())return;
      }
      enc.revealed=true;
      savePersistedSpawns();
      handed=focused&&encounterScene.handoff();
      scopeBusy=false;
      triggerMapSpawnEncounter(spawn,'Devon Scope',false,handed);
      if(activeEncounter===enc&&!reduced){
        await blendFieldPose(view);
      }
    }finally{
      if(focused&&!handed)encounterScene.endAction();
      if(pin)pin.style.visibility='';
      view.remove();
      scopeBusy=false;
    }
  }

  function triggerMapSpawnEncounter(spawnObj, triggerReason, awake=false,scopeHandoff=false,challenge=false) {
    if (!isGameStarted() || scopeBusy || isAnyUiOverlayOpen()) return;
    if(fieldDuel||hmCutInTimerId||encounterScene.observing)return;
    if(!$('partner-actions').hidden){
      $('partner-actions').hidden=true;
      syncUniversalBackButton();syncPhoneBack();
    }
    if(spawnObj.paint&&!spawnObj.paintDone)return;
    if(spawnObj.encounter.speciesId===369&&!Missions.canMeetRelicanth(state)){
      if(triggerReason==='clicked on map'){
        Missions.checkRelic(state);
        showToast(state.missions.active.some(m=>m.id===Missions.relicStudy)?
          'It dives out of reach. Finish Beneath the Ancient Sea to follow it.':'An ancient Pokémon slipped below the surface. Ask the Fossil Maniac about the Claw Fossil.');
      }
      return;
    }
    if(spawnObj.encounter.rage==='field'){
      if(triggerReason!=='clicked on map')return;
      if(partyWipedOut())return showToast('Heal a Pokémon before challenging it.');
      awake=true;
    }
    if (Date.now() < state.repelUntil && !awake && triggerReason !== 'clicked on map') return;
    if (spawnObj.encounter.speciesId===352 && !spawnObj.encounter.revealed) {
      if(!state.bag.devon_scope)return inspectFieldPokemon(spawnObj);
      revealKecleon(spawnObj);
      return;
    }
    // Overhead flyer carrying a Poké Ball: 1st tap drops the Poké Ball onto the ground; 2nd tap starts the capture encounter!
    if (spawnObj.carryingBall) {
      spawnObj.carryingBall = false;
      const mEl = spawnObj.marker && spawnObj.marker.getElement ? spawnObj.marker.getElement() : null;
      const cbImg = mEl ? mEl.querySelector('.wild-loot-bubble') : null;
      if (cbImg && cbImg.parentNode) cbImg.parentNode.removeChild(cbImg);
      const dropAsset = {
        id: 'wa_drop_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        kind: 'item_ball',
        subType: null,
        lat: spawnObj.lat,
        lon: spawnObj.lon,
        createdAt: Date.now(),
        marker: null
      };
      addWorldAssetMarker(dropAsset);
      if (SoundFx && SoundFx.playSpawnChime) SoundFx.playSpawnChime({ volume: 0.78 });
      showToast(spawnObj.encounter.species.name + ' dropped a Poké Ball onto the ground! Tap it again while flying to catch it!', 'partner', 'poke_ball');
      return;
    }
    const enc = spawnObj.encounter;
    if (enc.speciesId === 143 && (!awake || !state.bag.poke_flute)) return inspectFieldPokemon(spawnObj);
    const wasSleeping = !enc.rage&&(spawnObj.moveState === 'sleeping'||enc.speciesId===143);
    if (wasSleeping && enc.speciesId !== 143) Combat.createWildBattleMon(enc).status = 'SLP';
    enc.wildBehavior = enc.speciesId === 143 ? 'woken by the Poké Flute' : enc.fieldMove && !wasSleeping ? 'attacking' : Ecology.rollWildBehavior(env, spawnObj.moveState);
    if ((enc.calmed||Date.now()<state.repelUntil) && enc.wildBehavior==='attacking') enc.wildBehavior='idling';
    if(enc.lesson){
      spawnObj.marker?.getElement()?.querySelector('.visitor-sign')?.remove();
      state.opening.tapped=true;
      enc.wildBehavior='idling';selectedBallId='poke_ball';
      if(state.opening.hit)Combat.createWildBattleMon(enc).hp=2;
    }
    if (wasSleeping) {
      spawnObj.moveState = 'idle';
      spawnObj.animStartedAt = Date.now();
    }

    if(!simulation&&!trip)PokeEco.Walks.sight(state,enc.speciesId,enc.shiny);
    if(enc.speciesId===351)enc.species=Data.weatherSpecies(351,env);
    activeEncounter = enc;
    activeBerry=enc.lesson&&state.opening.fed?'razz_berry':null;
    syncActiveMusicContext(true);

    if (state.started) {
      state.stats.encountersTotal += 1;
      if(!Ecology.resolveDisguise(enc))Storage.recordDex(state, enc.speciesId, { seen: true, shiny: enc.shiny });
      if (Missions.observeCastform(state,enc.species)) syncPokenavUnreadBadge();
      Storage.save(state);
      renderProfileUI();
    }

    let arrival;
    if (wasSleeping) {
      const bits = [];
      if (enc.shiny) bits.push('It is SHINY!');
      if (enc.size && enc.size.code === 'HUGE ★') bits.push('It is HUGE!');
      else if (enc.size && enc.size.code === 'TINY ★') bits.push('It is TINY!');
      arrival = enc.speciesId === 143 ? 'You played the Poké Flute. Snorlax woke up!' : enc.species.name + ' is fast asleep!' + (bits.length ? ' ' + bits.join(' ') : '');
    } else {
      arrival = Ecology.buildEncounterArrivalText(enc);
    }
    if (!awake && SoundFx && !immobile()) SoundFx.playCry(enc.speciesId, { volume: 0.40, pitchSpread: 0.06 });
    renderActiveEncounter(arrival, 'Choose a Berry or throw a Poké Ball!');
    if(!scopeHandoff)encounterScene.enter(spawnObj,enc.lockedBiome);
    const preferBattle=(challenge||state.wildDefault==='battle')&&!enc.calmed&&!enc.lesson&&!awake&&Combat.getFirstHealthyPartyIndex(state.party)>=0;
    if(enc.lesson)coachCatch();
    else spotlightWild(enc,(awake&&enc.speciesId!==143)||preferBattle?startWildBattleFromCatch:null);
    setStatus('Map Encounter (' + triggerReason + '): ' + arrival);
  }

  function handleInitialGpsFallback(err) {
    if (fieldReady) {
      // Clear the field if the player revokes access during play.
      if (err && err.code === 1) global.location.reload();
      return;
    }
    $('location-message').textContent = err && err.code === 1
      ? 'Allow location in your browser settings, then try again.'
      : 'Waiting for a location fix. Check your GPS and try again.';
    $('retry-location').hidden = false;
  }

  function setFieldLog(msg) {
    const el = $('field-move-log');
    if (el) { el.textContent = msg; TypeIcons.inText(el); }
    if (msg) showToast(msg);
  }

  function ensureTodayDaily() {
    const today = Storage.getTodayKey();
    if (!state.daily || state.daily.date !== today) {
      state.daily = {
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
      };
    }
    if (!Array.isArray(state.daily.dismissedIdleSuggests)) {
      state.daily.dismissedIdleSuggests = [];
    }
    return state.daily;
  }

  function handleUseRepel(id) {
    const strong = id === 'super_repel';
    id = strong ? 'super_repel' : 'repel';
    if (!state.started) {
      setFieldLog('Create your Trainer Profile first to use Repel!');
      return;
    }
    const now = Date.now();
    if (now < (state.repelUntil || 0)) {
      const mins = Math.ceil((state.repelUntil - now) / 60000);
      setFieldLog('Repel is already active (' + mins + 'm left) — wild Pokémon will keep their distance.');
      return;
    }
    if ((state.bag[id] || 0) <= 0) {
      setFieldLog('Out of Repel! Buy more in the Online Poké Mart (₽350) or find them in overworld Poké Balls.');
      return;
    }
    state.bag[id] -= 1;
    state.repelUntil = now + (strong ? 120 : 30) * 60000;
    Storage.save(state);
    syncFieldMoveControls();
    renderProfileUI();
    if (activeTab === 'mart') renderMart();
    showToast(Data.ITEMS[id].name + ' active for ' + (strong ? '2 hours.' : '30 minutes.'));
  }

  const RODS = ['old_rod', 'good_rod', 'super_rod'];
  function equippedRod() {
    return RODS.slice().reverse().find(id => state.bag[id] > 0);
  }

  function syncFieldMoveControls() {
    if(!$('partner-actions').hidden)$('partner-flash').hidden=!partnerCanFlash();
    const daily = ensureTodayDaily();
    const partner = getLeadPartner();
    const total=move=>state.party.reduce((n,m)=>n+PokeEco.FieldMoves.remaining(m,move,daily),0);
    if ($('hud-field-charges')) $('hud-field-charges').textContent =
      ['Hooks '+(state.bag?.fishing_lure||0),...Object.values(PokeEco.FieldMoves.moves).map(move=>move.label+' '+total(move))].join(' · ');
    const flMo=Ecology.getPartnerMoStatus(findPartyLearnerForMove('flash'),'flash');

    if($('btn-field-dig')) {
      $('btn-field-dig').textContent='Dig (Dev)';
      $('btn-field-dig').disabled=!state.started || env.onWater || ['freshwater','saltwater'].includes(env.biome);
    }

    if ($('btn-field-flash')) {
      const nowFl = Date.now();
      if (isFlashActiveNow()) {
        const minsFl = Math.max(1, Math.ceil((flashUntil - nowFl) / 60000));
        $('btn-field-flash').textContent = 'Flash: ' + minsFl + 'm';
        $('btn-field-flash').classList.add('primary-btn');
      } else if (nowFl < (state.flashCooldownUntil || 0)) {
        const cdMins = Math.max(1, Math.ceil((state.flashCooldownUntil - nowFl) / 60000));
        $('btn-field-flash').textContent = 'Flash (' + cdMins + 'm cd)';
        $('btn-field-flash').classList.remove('primary-btn');
      } else {
        $('btn-field-flash').textContent = flMo.unlocked ? 'Flash (5m)' : (flMo.canLearn ? 'Flash' : 'Flash (Partner)');
        $('btn-field-flash').classList.remove('primary-btn');
      }
    }

  }

  function fieldOpponent(enc, source, partner) {
    if (!walker || !fieldReady || (!enc && !lastTableResult?.rows.length)) return;
    const pt = source || randomPointAround(walker.lat, walker.lon, 22, 36, true);
    if (!pt) return;
    if(enc&&partner)enc.leadUid=partner.uid;
    if(enc) enc.fieldSource=({cut_bush:'cut',headbutt_tree:'headbutt',smash_rock:'rock_smash',dig_patch:'dig'})[source?.kind]||enc.fieldSource;
    if(!enc&&partner&&lastTableResult) {
      enc=Ecology.createEncounterFromTable(lastTableResult,env,state.catchCombo);
      if(!enc)return;
      enc.leadUid=partner.uid;
    }
    return spawnWildOnMap(false, null, { encounter: enc, fieldMove: true, lat: pt.lat, lon: pt.lon,
      forcedState: enc.treeAsleep?'sleeping':'chasing', isOverheadFlock: false });
  }

  function startSpecialEncounter(enc, reasonText, abilityPartner, source) {
    if(enc?.speciesId===369&&!PokeEco.Missions.canMeetRelicanth(state))return;
    if (!enc || PokeEco.FieldRules.blockedInWild(enc.speciesId,enc.fieldSource) || enc.species?.evolutionOnly || enc.species?.traits?.includes('fossil_revival_only')) return;
    if (enc.speciesId === 352 && !enc.revealed) {
      spawnWildOnMap(false,null,{encounter:enc,forcedState:'idle'});
      showToast('A faint red stripe appeared on the map…');
      return;
    }
    if (enc?.speciesId === 143) {
      spawnWildOnMap(false,null,{ encounter:enc, forcedState:'sleeping' });
      showToast('A sleeping Snorlax is nearby. Tap it on the map.');
      return;
    }
    if (abilityPartner || source) {
      if (fieldOpponent(enc, source, abilityPartner)) showToast(reasonText + ' Tap the Pokémon to challenge it.');
      return;
    }
    if (!enc || activeEncounter || encounterLocked) return;
    if(enc.treeAsleep)Combat.createWildBattleMon(enc).status='SLP';
    if (enc.speciesId===351) enc.species=Data.weatherSpecies(351,env);
    activeEncounter = enc;
    activeBerry = null;
    syncActiveMusicContext(true);
    if (state.started) {
      state.stats.encountersTotal += 1;
      if(!Ecology.resolveDisguise(enc))Storage.recordDex(state, enc.speciesId, { seen: true, shiny: enc.shiny });
      if (Missions.observeCastform(state,enc.species)) syncPokenavUnreadBadge();
      Storage.save(state);
      renderProfileUI();
    }
    const arrival = Ecology.buildEncounterArrivalText(enc);
    if (state.devMode) showToast((reasonText ? reasonText + ' ' : '') + arrival, 'encounter');
    renderActiveEncounter(arrival, reasonText || 'Special Field Move encounter! Choose a Berry or throw a Poké Ball.');
    const origin = enc.origin || (walker && randomPointAround(walker.lat,walker.lon,10,18,true));
    if (origin && (!encounterScene.active || encounterScene.leaving || encounterScene.fishing)) encounterScene.enter({...origin,encounter:enc}, enc.lockedBiome || env.biome);
    spotlightWild(enc);
    setStatus(reasonText + ' ' + arrival);
  }

  function buildRedHtml() {
    return '<div class="red-player-pin">' +
      '<canvas class="red-player-canvas" width="76" height="78"></canvas>' +
    '</div>';
  }

  // Checks MapLibre's live rendered vector water layers ('fr-water' / 'fr-waterway') while excluding bridges!
  // requireDeepInside=true checks a ±7px cross so Water Ripples ALWAYS spawn cleanly INSIDE the visible blue water!
  function isPointOnRenderedWater(lat, lon, requireDeepInside) {
    if (!map || typeof map.project !== 'function' || typeof map.queryRenderedFeatures !== 'function') return null;
    try {
      const waterLayers = [];
      if (map.getLayer('fr-water')) waterLayers.push('fr-water');
      if (map.getLayer('fr-waterway')) waterLayers.push('fr-waterway');
      if (!waterLayers.length) return null;

      const bridgeLayers = [];
      if (map.getLayer('fr-bridge-fill')) bridgeLayers.push('fr-bridge-fill');
      if (map.getLayer('fr-bridge-casing')) bridgeLayers.push('fr-bridge-casing');

      const el = map.getCanvas();
      const pt = map.project([lon, lat]);
      if (!el || pt.x < 4 || pt.y < 4 || pt.x > el.clientWidth - 4 || pt.y > el.clientHeight - 4) return null;

      if (bridgeLayers.length) {
        const bHits = map.queryRenderedFeatures([[pt.x - 4, pt.y - 4], [pt.x + 4, pt.y + 4]], { layers: bridgeLayers });
        if (bHits && bHits.length > 0) return false;
      }

      const centerHits = map.queryRenderedFeatures([pt.x, pt.y], { layers: waterLayers });
      if (!centerHits || !centerHits.length) return false;

      if (requireDeepInside) {
        const offsets = [[-7, 0], [7, 0], [0, -7], [0, 7]];
        for (let i = 0; i < offsets.length; i++) {
          const ox = pt.x + offsets[i][0];
          const oy = pt.y + offsets[i][1];
          const h = map.queryRenderedFeatures([ox, oy], { layers: waterLayers });
          if (!h || !h.length) return false;
          if (bridgeLayers.length) {
            const bh = map.queryRenderedFeatures([ox, oy], { layers: bridgeLayers });
            if (bh && bh.length > 0) return false;
          }
        }
      }
      return true;
    } catch (e) {
      return null;
    }
  }

  // Probe the player's feet, not the larger placement margin used for fishing
  // spots. A bridge wins only on its deck. A missing tile is not proof of land.
  const surfProbe={lat:null,lon:null,at:-Infinity,wet:false,confirmed:-Infinity};
  function isPlayerOnWaterLive(instantSnap=false) {
    if(!walker)return !!env.onWater&&!env.onBridge;
    const {lat,lon}=walker,now=performance.now();
    const same=surfProbe.lat===lat && surfProbe.lon===lon;
    if(!instantSnap && same && now-surfProbe.at<100)return surfProbe.wet;
    let wet=null;
    if(map?.getLayer?.('fr-water')){
      const pt=map.project([lon,lat]),canvas=map.getCanvas();
      if(pt.x>=0 && pt.y>=0 && pt.x<canvas.clientWidth && pt.y<canvas.clientHeight){
        const layers=['fr-bridge-fill','fr-water','fr-waterway','fr-waves-lake','fr-waves-ocean',
          'fr-waves-pond','fr-waves-river'].filter(id=>map.getLayer(id));
        const hits=map.queryRenderedFeatures([pt.x,pt.y],{layers});
        if(hits.some(f=>f.layer.id==='fr-bridge-fill'))wet=false;
        else if(hits.length)wet=true;
        else if(map.isSourceLoaded?.('openmaptiles')!==false){
          // A newly loaded tile can briefly return no features during a
          // style change. Do not drop a rider to the walking pose for one frame.
          const recentlyWet=!instantSnap && surfProbe.wet && now-surfProbe.confirmed<300 &&
            WorldApi.haversineMeters(lat,lon,surfProbe.lat,surfProbe.lon)<5;
          if(!recentlyWet)wet=WorldApi.isPointOnWaterSync?.(lat,lon)===true && !env.onBridge;
        }
      }
    }
    if(wet===null){
      const water=WorldApi.isPointOnWaterSync?.(lat,lon);
      const close=surfProbe.lat!=null && WorldApi.haversineMeters(lat,lon,surfProbe.lat,surfProbe.lon)<30;
      const recentSurf=close && surfProbe.wet && now-surfProbe.confirmed<1600;
      wet=recentSurf || (!env.onBridge && (water ?? env.onWater));
    }else surfProbe.confirmed=now;
    Object.assign(surfProbe,{lat,lon,at:now,wet:!!wet});
    return surfProbe.wet;
  }

  // Accumulate one continuous fast stretch. Ignore teleports and GPS corrections.
  const cycling={metres:0,last:0};
  function updateCycling(pos,moved){
    const now=performance.now();
    if(!walker||!state.started||/teleport|initial|refine|reanchor/.test(pos.source)||now-cycling.last>3000){
      cycling.metres=0;
      if(!walker||!state.started||/teleport|initial|refine|reanchor/.test(pos.source))return;
    }
    if(!(moved>0))return;
    const fast=walker.speedMs>=4 || ['cycling','transit'].includes(walker.pace) ||
      (pos.source==='joystick'&&walker.joySpeedMs>=5);
    cycling.metres=fast?Math.min(30,cycling.metres+moved):0;
    cycling.last=now;
  }
  function getRedSpriteMode() {
    if (redIsFishing) return isPlayerOnWaterLive() ? 'surf_fish' : 'fish';
    if (isPlayerOnWaterLive()) return 'surf';
    if (walker) {
      const spd = walker.speedMs || 0;
      const joySpd = walker.joySpeedMs || 1.45;
      if (cycling.metres>=30 && performance.now()-cycling.last<3000 && (walker.pace === 'cycling' || walker.pace === 'transit' || spd >= 4.0 || (joySpd >= 5.0 && performance.now()-cycling.last<420))) return 'bike';
      if (walker.pace === 'running' || spd >= 1.9 || (joySpd >= 2.8 && redStepToggle !== 0)) return 'run';
    }
    return 'normal';
  }

  function faceFishingSpot(asset) {
    if (!walker || !asset || !Number.isFinite(asset.lat) || !Number.isFinite(asset.lon)) return;
    const bearing = Math.atan2((asset.lon-walker.lon)*Math.cos(walker.lat*Math.PI/180), asset.lat-walker.lat);
    redDir = headingRadToDir4(worldHeadingToScreenHeading(walker.lat,walker.lon,bearing));
  }

  function updateRedSpriteDom(nowMs) {
    if (redIsFishing && fishingSession) faceFishingSpot(fishingSession.asset);
    if (!mapMarker || !GbaAssets) return;
    const el = mapMarker.getElement();
    if (!el) return;
    const canvas = el.querySelector('.red-player-canvas');
    if (canvas) {
      const s=fishingSession;
      const pose=s ? (!s.castAt ? 0 : s.reduce ? 3 : Math.min(3,Math.floor((Date.now()-s.castAt)/110))) : undefined;
      const mode=s ? (s.surfing?'surf_fish':'fish') : getRedSpriteMode();
      canvas.classList.toggle('surfing',mode==='surf'||mode==='surf_fish');
      GbaAssets.drawOfficialRedSprite(canvas,redDir,redStepToggle,mode,s?.reduce ? 1 : nowMs || Date.now(),state.gender || 'boy',pose);
    }
  }

  function getLeadPartner() {
    return state ? Storage.partner(state) : null;
  }

  function refreshPartnerSpriteNow() {
    lastPartnerVisualKey = '';
    const partner = getLeadPartner();
    if (partner && PmdSprites) {
      PmdSprites.preloadCommonAnims(partner.speciesId, !!partner.shiny);
    }
    if (partnerMarker) {
      const el = partnerMarker.getElement();
      const canvas = el ? el.querySelector('.partner-sprite-canvas') : null;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    partnerAnimStartedAt = Date.now();
    stepAndRenderPartnerSprite(Date.now());
  }

  function buildPartnerHtml() {
    return '<div class="partner-sprite-pin" title="Click to talk to your Partner Pokémon!">' +
      '<div class="partner-rare-bubble" hidden title="Your Partner spotted something rare!"><img class="partner-rare-bubble-sil" alt="" /></div>' +
      '<span class="partner-emote" hidden></span>' +
      '<span class="duel-icon"><img alt="Battling" src="assets/eco-icons/auto_battle.png"></span>' +
      '<img class="partner-parcel" src="assets/playground/gift.svg" alt="Present" hidden>' +
      '<button type="button" class="bond-heart" aria-label="Growing closer" hidden>'+fieldIndicator('heart',30)+'</button>'+
      '<canvas class="partner-sprite-canvas wild-sprite-canvas" width="160" height="200"></canvas>' +
      '<div class="sprite-hitbox"></div>' +
    '</div>';
  }

  // HGSS-style Partner Pokémon Mood & Environment Reaction (rotates naturally every ~15 minutes or on environment change!)
  function getPartnerReaction(partner) {
    const sp = Data.SPECIES_BY_ID[partner.speciesId];
    const name = partner.nickname || (sp ? sp.name : 'Your partner');
    const types = sp ? sp.types : [];
    const nature = partner.nature || 'Hardy';
    const b = env.biome || 'park';
    const w = env.weather || 'partly_cloudy';
    const pool = [];

    // Status reactions
    if (partnerState === 'sleep') {
      return { symbol: 'zZz', text: name + ' is fast asleep... It let out a tiny peaceful snore! (Click again to wake it up.)' };
    }
    if ((partner.friendship || 70) >= 160) {
      pool.push({ symbol: 'heart', text: name + ' nudged you affectionately — it looks really happy to travel with you!' });
    }
    if (walker && (walker.pace === 'running' || walker.pace === 'cycling')) {
      pool.push({ symbol: '♪', text: name + ' is racing happily right behind you with wind in its face!' });
    } else if (walker && walker.stillSeconds >= 10) {
      pool.push({ symbol: '…', text: name + ' looks a little sleepy and let out a cute yawn.' });
    }

    // Environment & Type reactions
    if (b === 'beach') {
      pool.push({ symbol: '♪', text: name + ' is enjoying the beach and poking curiously at the warm sand!' });
    }
    if ((b === 'freshwater' || b === 'saltwater' || env.nearWater) && types.indexOf('Water') !== -1) {
      pool.push({ symbol: 'heart', text: name + ' is splashing happily near the water!' });
    } else if (env.onWater) {
      pool.push({ symbol: '♪', text: name + ' is gazing out across the sparkling ripples!' });
    }
    if (env.onBridge) {
      pool.push({ symbol: '!', text: name + ' is peering excitedly over the edge of the bridge!' });
    }
    if ((b === 'park' || b === 'forest') && (types.indexOf('Grass') !== -1 || types.indexOf('Bug') !== -1)) {
      pool.push({ symbol: 'heart', text: name + ' is happily sniffing the fresh green leaves and flowers!' });
    } else if (b === 'park' || b === 'forest') {
      pool.push({ symbol: '♪', text: name + ' is enjoying the shade and rustling grass!' });
    }
    if (w === 'rain' && types.indexOf('Fire') !== -1) {
      pool.push({ symbol: '!', text: name + ' is huddling close to stay dry in the rain!' });
    } else if (w === 'rain' && types.indexOf('Water') !== -1) {
      pool.push({ symbol: 'heart', text: name + ' is dancing joyfully in the live rainfall!' });
    } else if (w === 'rain') {
      pool.push({ symbol: '♪', text: name + ' is catching raindrops and shaking off its head!' });
    }
    if (w === 'clear' && env.time !== 'night') {
      pool.push({ symbol: 'heart', text: name + ' is basking warmly in the bright sunshine!' });
    }
    if (w === 'snow' || env.tempC < 5) {
      pool.push({ symbol: '♪', text: types.indexOf('Ice') !== -1 ? (name + ' is thrilled by the chilly air!') : (name + ' shivers gently in the cold and leans closer to you.') });
    }
    if (env.time === 'night') {
      pool.push({ symbol: '♪', text: env.moon === 'full' ? (name + ' is staring in awe at the bright Full Moon!') : (name + ' is gazing peacefully up at the night sky.') });
    }
    if (env.elevationM >= 1000) {
      pool.push({ symbol: '!', text: name + ' looks energized by the crisp high-mountain air!' });
    }

    // Nature reactions
    if (['Jolly', 'Naive', 'Hasty', 'Timid'].indexOf(nature) !== -1) {
      pool.push({ symbol: '♪', text: name + ' (' + nature + ') is bouncing with playful curiosity!' });
    } else if (['Brave', 'Adamant', 'Bold', 'Impish', 'Naughty'].indexOf(nature) !== -1) {
      pool.push({ symbol: '!', text: name + ' (' + nature + ') puffed out its chest proudly to watch over you!' });
    } else if (['Relaxed', 'Calm', 'Gentle', 'Quiet', 'Sassy'].indexOf(nature) !== -1) {
      pool.push({ symbol: 'heart', text: name + ' (' + nature + ') is taking in the scenery at a calm, content pace.' });
    } else {
      pool.push({ symbol: 'heart', text: name + ' (' + nature + ') looked up at you with bright, trusting eyes!' });
    }

    // Stable 15-minute window hash so message stays consistent for ~15 min and rotates naturally!
    const bucket15m = Math.floor(Date.now() / (15 * 60 * 1000));
    const seed = partner.uid + '::' + bucket15m + '::' + b + '::' + w + '::' + env.time;
    let h = 0;
    for (let i = 0; i < seed.length; i++) {
      h = ((h << 5) - h) + seed.charCodeAt(i);
      h |= 0;
    }
    return pool[Math.abs(h) % pool.length];
  }

  PokeEco.meetAngry=function(job){
    const current=PokeEco.FieldJobs.current(state,'oak');
    if(!fieldReady||!walker||current?.key!=='pacify'||current.id!==job.id||current.ready)return;
    $('area-info-popup').hidden=true;
    const old=mapSpawns.find(s=>s.encounter.rage===job.id);
    const enc=old?.encounter||current.target||Ecology.createSpecialEncounter(job.species,env,'Field research');
    if(enc?.combatState){delete enc.combatState;}
    if(!enc)return;
    enc.rage=job.id;
    state.fieldJobs.oak.target=enc;
    if(old)removeMapSpawn(old.id);
    const p=randomPointAround(walker.lat,walker.lon,14,23,true);
    if(!p)return;
    spawnWildOnMap(false,null,{encounter:enc,lat:p.lat,lon:p.lon,forcedState:'idle',isOverheadFlock:false});
    Storage.save(state);
    showToast('Look for the angry '+enc.species.name+' nearby.');
  };
  let fieldDuel=false;
  function safeFieldTarget(mon,s){
    const e=s.encounter;
    return !s.paint&&e.speciesId!==352&&(mon.friendship??70)>=Progression.BOND_BATTLE&&mon.hp>=mon.maxHp*.65&&!mon.status&&mon.level<100&&e.level<mon.level&&
      state.pokedex[e.speciesId]?.caught&&['abundant','common'].includes(e.species.rarityTier)&&
      !e.shiny&&!e.rage&&!e.nestId&&!e.fieldMove&&!e.guardedLoot&&!e.landmarkId&&
      !s.isLeader&&!s.groupId&&!s.carryingBall&&!s.isMigration&&!s.isOverheadFlock&&!s.isSentinel&&
      !e.lesson&&!e.fieldSource&&!s.teleportingOut&&(!e.size||['M','NORMAL'].includes(e.size.code))&&['idle','moving','walking','wandering'].includes(s.moveState)&&
      s.marker&&isPointVisibleInMapViewport(s.lat,s.lon)&&WorldApi.haversineMeters(walker.lat,walker.lon,s.lat,s.lon)<=65;
  }
  let nextFieldBattle=0,duelPose=null;
  const battling=mon=>!!mon?.uid&&state.fieldBattlePartner===mon.uid;
  function fieldLimit(mon){
    if((mon.friendship??70)<Progression.BOND_BATTLE)return 'Grow closer before trying field battles.';
    if(mon.status||mon.hp<mon.maxHp*.65)return 'Heal your partner before a field battle.';
    if(mon.level>=100)return 'Your partner has finished training.';
  }
  function toggleFieldBattle(mon){
    if(!mon)return;
    const enable=!battling(mon);
    if(enable&&fieldLimit(mon))return showToast(fieldLimit(mon));
    state.fieldBattlePartner=enable?mon.uid:null;
    nextFieldBattle=0;
    Storage.save(state);
    if(enable)tryPartnerBattle(mon);
    showToast(enable?'Battle on · Looking for safe opponents nearby.':'Partner battles off.','partner');
  }
  function tryPartnerBattle(mon){
    if(!battling(mon)||fieldDuel||!partnerMarker||partnerPickupAnim||!maySimulateField()||
      !fieldReady||Opening.guided(state)||document.hidden||isAnyUiOverlayOpen()||activeTab!=='play'||
      partnerLat==null||Date.now()<firstWildAt||PokeEco.clock.paused)return;
    nextFieldBattle=Date.now()+1800;
    if(fieldLimit(mon))return;
    if(partnerState==='sleep'){
      partnerState='idle';partnerAnimStartedAt=partnerStateChangedAt=Date.now();
      lastPartnerHop=Date.now();nextFieldBattle=Date.now()+500;
      partnerMarker.getElement().querySelector('canvas')?.animate([{translate:'0 0'},{translate:'0 -7px'},{translate:'0 0'}],{duration:420});
      return;
    }
    const distance=s=>WorldApi.haversineMeters(partnerLat,partnerLon,s.lat,s.lon);
    const nearby=mapSpawns.filter(s=>safeFieldTarget(mon,s)).sort((a,b)=>distance(a)-distance(b));
    let turns;
    const s=nearby.find(spawn=>(turns=Journey.fieldDuel(mon,spawn.encounter)));
    if(s)runFieldDuel(mon,s,turns);
  }
  function poseDuel(action,foe='Idle'){
    duelPose={action,foe,at:Date.now()};
  }
  function drawDuel(mon,now){
    if(!duelPose)return;
    const el=partnerMarker.getElement(),canvas=el.querySelector('canvas');
    const frame=PmdSprites.drawSpriteFrame(canvas,{
      speciesId:mon.speciesId,form:mon.form,shiny:!!mon.shiny,
      headingRad:worldHeadingToScreenHeading(partnerLat,partnerLon,partnerHeadingRad),
      animPrefs:[duelPose.action,'Walk','Idle'],elapsedMs:now-duelPose.at,sizeScale:1,
      elevationMode:getOverworldElevationMode(Data.SPECIES_BY_ID[mon.speciesId],env.onWater)
    });
    if(frame)el.querySelector('.duel-icon').style.bottom=(canvas.height-frame.top+6)+'px';
  }
  async function runFieldDuel(mon,s,turns){
    const hero=partnerMarker.getElement(),enemy=s.marker.getElement().querySelector('canvas');
    if(!hero||!enemy)return;
    fieldDuel=s;
    const start=[partnerLon,partnerLat],cos=Math.cos(partnerLat*Math.PI/180);
    const valid=()=>battling(mon)&&!document.hidden&&getLeadPartner()===mon&&mapSpawns.includes(s)&&
      !partnerPickupAnim&&!isAnyUiOverlayOpen()&&maySimulateField()&&safeFieldTarget(mon,s);
    const fast=PokeEco.shortMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const walk=(to,back=false)=>new Promise(resolve=>{
      const x=partnerLon,y=partnerLat,dx=to[0]-x,dy=to[1]-y;
      const duration=fast?0:Math.min(1650,Math.max(480,Math.hypot(dx*cos,dy)*111320*40));
      const at=performance.now();
      partnerHeadingRad=Math.atan2(dx*cos,dy);poseDuel('Walk');
      function step(){
        if(document.hidden||(!back&&!valid()))return resolve();
        const t=duration?Math.min(1,(performance.now()-at)/duration):1;
        const u=PokeEco.PartnerMotion.easeTravel(t);
        partnerLon=x+dx*u;partnerLat=y+dy*u;
        partnerMarker.setLngLat([partnerLon,partnerLat]);updateSpriteDepthSorting();
        if(t>=1)resolve();else requestAnimationFrame(step);
      }
      step();
    });
    hero.classList.add('in-duel');
    try{
      const dest=map.project([s.lon,s.lat]),from=map.project(start);
      const sign=dest.x>=from.x?1:-1;
      // Choose the outside flank when the player would cover the approach.
      const trainer=map.project([walker.lon,walker.lat]);
      const side=Math.hypot(dest.x-sign*42-trainer.x,dest.y-trainer.y)<54?-sign:sign;
      const edge=map.unproject([dest.x-side*42,dest.y]);
      await walk([edge.lng,edge.lat]);
      if(!valid())return;
      partnerHeadingRad=Math.atan2((s.lon-partnerLon)*cos,s.lat-partnerLat);
      s.headingRad=partnerHeadingRad+Math.PI;
      for(const turn of turns){
        if(!valid())return;
        const actor=turn.player?hero.querySelector('canvas'):enemy,other=turn.player?enemy:hero.querySelector('canvas');
        const offset=(turn.player?1:-1)*side*14;
        poseDuel(turn.player?'Attack':'Idle',turn.player?'Idle':'Attack');
        if(!fast)await actor.animate([{translate:'0 0'},{translate:offset+'px -8px'},{translate:'0 0'}],{duration:340}).finished;
        if(!valid())return;
        poseDuel(turn.player?'Idle':'Hurt',turn.player?'Hurt':'Idle');
        SoundFx?.playEffect('hit',.38);
        await other.animate([{filter:'brightness(1)'},{filter:'brightness(2.4)'},{filter:'brightness(1)'}],fast?0:220).finished;
      }
      await enemy.animate([{translate:'0 0'},{translate:(side*14)+'px -6px'},{opacity:0}],{duration:fast?0:440}).finished;
      if(!valid())return;
      const awards=Combat.victoryAwards(state.party.includes(mon)?state.party:[...state.party,mon],mon,s.encounter,false,state.battleExpShare!==false,true);
      removeMapSpawn(s.id);
      for(const award of awards)applyBattleXp(award.mon,award.xp);
      savePersistedSpawns();Storage.save(state);
      showToast(s.encounter.species.name+' defeated'+(awards.length?' · +'+awards[0].xp+' XP'+(awards.length>1?' each':''):''));
      poseDuel('Hop');if(!fast)await wait(500);
    }finally{
      try{if(!document.hidden)await walk(start,true)}
      finally{
        hero.classList.remove('in-duel');duelPose=null;fieldDuel=false;
        partnerLastStep=Date.now();nextFieldBattle=partnerLastStep+5000;
      }
    }
  }
  function partnerCanFlash(){
    if(!state.started || Opening.guided(state) || partnerPickupAnim || !isFlashAllowedNow() ||
       isFlashActiveNow() || Date.now()<(state.flashCooldownUntil||0))return false;
    const user=findPartyLearnerForMove('flash');
    return !!user && user.hp>0 && Ecology.getPartnerMoStatus(user,'flash').unlocked &&
      PokeEco.FieldMoves.remaining(user,fieldRule('flash'),ensureTodayDaily())>0;
  }

  function setWalkingPartner(mon){
    if((!state.party.includes(mon)&&!state.box.includes(mon))||mon===getLeadPartner())return;
    if(fieldDuel||partnerPickupAnim){
      showToast('Wait for your partner to finish first.');
      return;
    }
    partnerAbilityTarget=partnerAutoGatherTarget=activePartnerRareAlert=null;
    Combat.ensureCombatState(mon);
    state.fieldBattlePartner=null;
    state.partnerUid=mon.uid;
    Storage.save(state);
    renderStorage();
    refreshPartnerSpriteNow();
    syncFieldMoveControls();
    showToast((mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name)+' is now following you!', 'partner');
  }

  // Play uses live field objects. Recheck the target at contact since a wild
  // Pokémon can move away and a field pickup can expire while the partner runs.
  // Keep the shore geometry that was visible before the Play zoom. It lets
  // a partner check a route to an offscreen point without fetching map tiles.
  function playTerrain(){
    const layers=['fr-water','fr-waterway','fr-bridge-fill'].filter(id=>map.getLayer(id));
    const shapes=[];
    if(layers.length){
      const center=map.project([walker.lon,walker.lat]);
      const radius=Math.max(40,PokeEco.NestScene.projectedWidth(map,walker.lon,walker.lat,center,55));
      const area=[[center.x-radius,center.y-radius],[center.x+radius,center.y+radius]];
      for(const feature of map.queryRenderedFeatures(area,{layers})){
        const {type,coordinates}=feature.geometry,wet=feature.layer.id!=='fr-bridge-fill';
        const polygon=type.endsWith('Polygon');
        if(!polygon&&!type.endsWith('LineString'))continue;
        for(const part of type.startsWith('Multi')?coordinates:[coordinates]){
          const rings=(polygon?part:[part]).map(r=>r.map(([x,y])=>[y,x]));
          shapes.push({wet,polygon,rings});
        }
      }
      shapes.sort((a,b)=>Number(a.wet)-Number(b.wet));
    }
    return ([lon,lat])=>{
      const visible=isPointOnRenderedWater(lat,lon,false);
      if(visible!=null)return visible;
      for(const {wet,polygon,rings} of shapes){
        if(polygon){
          if(WorldApi.pointInRing(lat,lon,rings[0])&&!rings.some((r,i)=>i&&WorldApi.pointInRing(lat,lon,r)))return wet;
        }else{
          const line=rings[0];
          for(let i=1;i<line.length;i++){
            if(WorldApi.pointToSegmentMeters(lat,lon,...line[i-1],...line[i])<1.5)return wet;
          }
        }
      }
      return WorldApi.isPointOnWaterSync(lat,lon)??(!!env.onWater&&!env.onBridge);
    };
  }

  function playField(mon){
    const name=mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name;
    const trainer=t=>trainerNpcs.includes(t);
    const here=t=>!t.used&&!t.teleportingOut&&(t.encounter?mapSpawns.includes(t):trainer(t)||worldAssets.includes(t));
    function hit(x,y){
      let best=null,depth=-Infinity;
      for(const t of [...mapSpawns,...worldAssets,...trainerNpcs]){
        if(!t.marker||t.used||t.teleportingOut||t.isOverheadFlock)continue;
        if(!t.encounter&&!trainer(t)&&!['item_ball','berry_tree','headbutt_tree'].includes(t.kind))continue;
        if(t.encounter?.speciesId===352&&!t.encounter.revealed)continue;
        const el=t.marker.getElement();
        const tag=el.querySelector(t.encounter?'.sprite-hitbox':trainer(t)?'.trainer-npc-sprite':'.world-asset-img');
        if(!tag||!tag.getClientRects().length||getComputedStyle(tag).visibility==='hidden'||
          Number(getComputedStyle(el.firstElementChild).opacity)<.05)continue;
        const r=tag.getBoundingClientRect();
        if(x<r.left-5||x>r.right+5||y<r.top-5||y>r.bottom+5)continue;
        if(Number(el.style.zIndex)>depth){best=t;depth=Number(el.style.zIndex)}
      }
      return best;
    }
    function check(t){
      if(t.encounter&&['departing','fleeing'].includes(t.moveState))return 'It’s already on its way.';
      if(!here(t))return 'It’s gone now.';
      if(trainer(t))return t.state==='retreating'?'That Trainer is leaving.':'';
      if(t.encounter)return '';
      if(t.kind==='berry_tree'&&!['razz_berry','pinap_berry'].includes(t.subType))return 'The berries aren’t ripe yet.';
      if(t.kind==='item_ball'&&partnerPickupAnim)return name+' is already bringing you something.';
      if(t.kind==='item_ball'&&t.partnerSkipped)return 'That Poké Ball moved! Take a closer look yourself.';
      if(t.kind==='headbutt_tree'){
        if(partnerPickupAnim)return name+' is already bringing you something.';
        if(!Ecology.getPartnerMoStatus(mon,'headbutt').canLearn)return name+' can’t use Headbutt.';
        return PokeEco.FieldMoves.check(PokeEco.FieldMoves.moves[t.kind],mon,ensureTodayDaily(),env);
      }
      return '';
    }
    function interact(t){
      const reason=check(t);
      if(reason)return {text:reason};
      if(trainer(t)){
        const visitor=t.name||'The Trainer';
        const [text,mood,gesture,pitch]=[
          [name+' bounds up to '+visitor+' for a pat!','happy','bounce',1.14],
          [name+' peeks around '+visitor+' to inspect their bag.','curious','peek',1.02],
          [name+' gives '+visitor+' a little bow.','curious','bow',1.06],
          [name+' nuzzles '+visitor+'’s hand.','happy','nuzzle',1.12],
          [name+' hangs back. '+visitor+' gives it a little space.','wary','retreat',.92],
          [visitor+' waves and '+name+' jumps for joy!','happy','bounce',1.19]
        ][PokeEco.PartnerPlay.greeting(mon,t)];
        return {text,mood,gesture,hearts:mood==='happy',pitch};
      }
      if(t.encounter){
        if(t.moveState==='sleeping')return {text:name+' quietly watches '+t.encounter.species.name+' sleep.',mood:'sleep',pitch:.85};
        const wild=t.encounter.species, own=Data.SPECIES_BY_ID[mon.speciesId].types;
        if(wild.types.some(type=>Combat.getTypeEffectiveness(type,own)>1))
          return {text:name+' is a little wary of '+wild.name+'.',pitch:.85,mood:'wary'};
        if(wild.types.some(type=>own.includes(type)))
          return {text:name+' and '+wild.name+' hit it off!',hearts:true,pitch:1.19,mood:'happy'};
        return {text:name+' is curious about '+wild.name+'!',pitch:1.04,mood:'curious'};
      }
      if(t.kind==='headbutt_tree'){
        const result=useFieldObject(t,true,true);
        return {text:result?.encounter?'Something jumped out of the tree!':result?.text||name+' checked the tree.'};
      }
      if(t.kind==='berry_tree'){
        collectFieldBerries(t);
        return {text:name+' picked some berries!',icon:GbaAssets.getItemIconUrl(t.subType)};
      }
      if(t.subType!=='meteorite_fragment'&&Math.random()<.04){
        t.partnerSkipped=true;
        return {text:'That Poké Ball moved! '+name+' backed away.',pitch:.84};
      }
      carryFieldBall(t,name,true);
      return {text:name+' found something!',gift:true};
    }
    return {hit,check,interact,trainer,horizon:getMinGroundHorizonY,origin:[walker.lon,walker.lat],
      aquatic:Data.SPECIES_BY_ID[mon.speciesId].types.includes('Water'),
      water:playTerrain(),
      neighbors:()=>mapSpawns.filter(s=>s.marker&&!s.paint&&!s.teleportingOut&&!s.isOverheadFlock&&
        !s.isMigration&&!(s.orbitUntil>Date.now())&&!s.encounter.lesson&&s.encounter.speciesId!==143&&
        (s.encounter.speciesId!==352||s.encounter.revealed)&&
        ['idle','moving','curious'].includes(s.moveState)),
      weather:()=>({drinkChance:PokeEco.Living.drinkChance(env),temp:env.tempC,sky:env.weather,night:env.time==='night',clouds:env.cloudCoverPct}),
      reward(activity,memory,patch){
        if(getLeadPartner()!==mon||mon.hp<=0)return '';
        const item=patch&&PokeEco.PartnerPlay.search(ensureTodayDaily(),patch);
        const xp=PokeEco.PartnerPlay.training(memory,Storage.getTodayKey(),activity,mon.level,Ecology.xpForNextLevel(mon.level));
        if(!item&&!xp)return '';
        mon.playground=memory;
        if(xp)applyBattleXp(mon,xp);
        if(item)state.bag[item]=(state.bag[item]||0)+1;
        Storage.save(state);
        if(item)syncFieldMoveControls();
        return [item&&name+' found a '+Data.ITEMS[item].name+'!',xp&&'+'+xp+' XP'].filter(Boolean).join('  ');
      },
      grass:()=>!env.onWater&&!['saltwater','freshwater','glacier','desert','cave'].includes(env.biome),
      holding:()=>!!partnerPickupAnim?.delivery?.manual&&partnerPickupAnim.phase==='waiting',
      claim:()=>claimFieldBall(true),
      active:t=>here(t)&&!['fleeing','departing'].includes(t.moveState),
      curiosity:()=>worldAssets.filter(t=>!t.used&&['berry_tree','headbutt_tree','item_ball','cut_bush'].includes(t.kind)),
      scale(y){
        // Match the local field pin, including depth relative to the trainer.
        const el=map.getCanvas(),height=el.clientHeight,zoom=Math.max(.45,Math.min(2.4,2**((map.getZoom()-17.5)*.72)));
        const z=fieldPerspective(y,height,map.getPitch(),(height+getCurrentCameraTopPadPx())/2,
          walker?map.project([walker.lon,walker.lat]).y:height/2);
        return .78*zoom*z;
      }
    };
  }

  function openPartnerActions(){
    if(fieldDuel)return battling(getLeadPartner())&&toggleFieldBattle(getLeadPartner());
    if(Opening.guided(state)||isAnyUiOverlayOpen()||!getLeadPartner())return;
    const on=battling(getLeadPartner());
    $('partner-battle').textContent=on?'STOP BATTLE':'BATTLE';
    $('partner-battle').setAttribute('aria-pressed',String(on));
    if(claimFieldBall())return;
    const anchor=partnerMarker?.getElement().querySelector('.sprite-hitbox');
    if(!anchor)return;
    const actions=$('partner-actions'), panel=actions.firstElementChild;
    $('partner-play').hidden=!state.friendshipIntroduced&&!state.devMode;
    $('partner-switch').disabled=state.party.length+state.box.length<2;
    $('partner-flash').hidden=!partnerCanFlash();
    actions.hidden=false;
    const {left,top,width,bottom}=anchor.getBoundingClientRect();
    const x=left+(width-panel.offsetWidth)/2;
    const y=top-panel.offsetHeight-10;
    panel.style.left=Math.max(8,Math.min(x,innerWidth-panel.offsetWidth-8))+'px';
    panel.style.top=Math.min(y<60?bottom+10:y,innerHeight-panel.offsetHeight-12)+'px';
    syncUniversalBackButton();
    $('partner-interact').focus({preventScroll:true});
  }

  function handlePartnerClick() {
    if(Opening.guided(state))return;
    const partner = getLeadPartner();
    if (!partner) return;
    if(fieldDuel)return;
    if (SoundFx) SoundFx.playCry(partner.speciesId, { volume: 0.38, pitchSpread: 0.065 });
    if (partnerPickupAnim) return;
    // 2. If Partner ran over to a nearby interactive Rock/Bush/Tree/Dirt Patch to prompt an MO, clicking Partner uses it!
    if (partnerAbilityTarget && partnerAbilityTarget.asset) {
      const targetAsset = partnerAbilityTarget.asset;
      partnerAbilityTarget = null;
      interactWithWorldAsset(targetAsset);
      return;
    }
    // 2b. If Partner recently spotted a nearby rare Pokémon still on the map, show the alert again.
    const nowAlert = Date.now();
    if (activePartnerRareAlert && nowAlert < activePartnerRareAlert.expiresAt && walker) {
      const targetRare = mapSpawns.find(function (ms) { return ms && ms.id === activePartnerRareAlert.spawnId; });
      if (targetRare) {
        const cosPA = Math.max(0.2, Math.cos((walker.lat * Math.PI) / 180));
        partnerHeadingRad = Math.atan2((targetRare.lon - walker.lon) * cosPA, targetRare.lat - walker.lat);
        activePartnerRareAlert.bubbleUntil = nowAlert + 7500;

        return;
      }
      activePartnerRareAlert = null;
    }
    const now = Date.now();
    const wasSleeping = partnerState === 'sleep';
    const reaction = getPartnerReaction(partner);
    if (wasSleeping) {
      const sp = Data.SPECIES_BY_ID[partner.speciesId];
      const name = partner.nickname || (sp ? sp.name : 'Your partner');
      partnerState = 'idle';
      partnerStateChangedAt = now;
      partnerAnimStartedAt = now;
      partnerEmoteSymbol = '!';
      partnerEmoteUntil = now + 1800;
      showToast(name + ' just woke up and stretched happily!', 'partner',null,{key:'partner-activity'});
      return;
    }
    partnerEmoteSymbol = reaction.symbol || 'smile';
    partnerEmoteUntil = now + 2200;
    partnerAnimStartedAt = now;
    showToast(reaction.text, 'partner',null,{key:'partner-activity'});
    setStatus(reaction.text);
  }

  // Rare Partner Souvenir Pickup & Full Go-Fetch Overworld Animation (1–2×/day naturally + instant test trigger!)
  function startPartnerSouvenirPickup(isManual) {
    if (!walker || !partnerMarker) return;
    const partner = getLeadPartner();
    if (!partner) {
      if (isManual) showToast('Create your Trainer Profile first so your Partner can find souvenirs!');
      return;
    }
    if (partnerPickupAnim || fieldMoves.active) {
      if (isManual) showToast('Your Partner is already running to pick something up!');
      return;
    }
    const today = Storage.getTodayKey();
    if (state.partnerPickupDate !== today) {
      state.partnerPickupDate = today;
      state.partnerPickupsToday = 0;
    }
    if (!isManual && (state.partnerPickupsToday || 0) >= 2) return;

    const pt = findEnvironmentPoint(walker.lat, walker.lon, false, 24, 42) || randomPointAround(walker.lat, walker.lon, 24, 38);
    const bKey = env.biome || 'park';
    const souv=Keepsakes.pick(bKey,Math.random());
    const sp = Data.SPECIES_BY_ID[partner.speciesId];
    const pName = partner.nickname || (sp ? sp.name : 'Your Partner');

    beginPartnerGift({
      phase: 'going',
      targetLat: pt.lat,
      targetLon: pt.lon,
      searchUntil: 0,
      souvenir: souv,partnerUid:partner.uid,
      biome: bKey,
      partnerName: pName
    });
    partnerTargetLat = pt.lat;
    partnerTargetLon = pt.lon;
    partnerEmoteSymbol = '!';
    partnerEmoteUntil = Date.now() + 1800;
  }

  function completePartnerSouvenirPickup() {
    if (!partnerPickupAnim) return;
    const p = partnerPickupAnim;
    partnerPickupAnim = null;
    delete state.partnerGift;
    const partner = getLeadPartner();
    if (partner) {
      Ecology.gainFriendship(state,partner,1);
    }
    const today = Storage.getTodayKey();
    state.partnerPickupDate = today;
    state.partnerPickupsToday = (state.partnerPickupsToday || 0) + 1;

    // Balanced Partner Fetch: ~88% brings 1 single item (or 1 Souvenir), ~12% rare multi-item Present!
    let msg = '';
    let toastIco = 'razz_berry';
    const roll = Math.random();
    if (roll < 0.35) {
      if (!Array.isArray(state.souvenirs)) state.souvenirs = [];
      state.souvenirs.push({
        name: p.souvenir.name,
        icon: Keepsakes.icon(p.souvenir),
        desc: p.souvenir.desc,
        biome: p.biome,
        area: env.areaName || 'Unknown Area',
        foundBy: p.partnerName,foundByUid:p.partnerUid||partner?.uid,
        date: today
      });
      state.bag.razz_berry = (state.bag.razz_berry || 0) + 1;
      msg = p.partnerName + ' brought you ' + p.souvenir.name + ' & 1× Razz Berry!';
      toastIco = Keepsakes.icon(p.souvenir);
    } else if (roll < 0.88) {
      const singles = ['poke_ball', 'poke_ball', 'razz_berry', 'pinap_berry', 'great_ball', 'fishing_lure'];
      const pickedId = Ecology.foundItemId(singles[Math.floor(Math.random() * singles.length)]);
      state.bag[pickedId] = (state.bag[pickedId] || 0) + 1;
      toastIco = pickedId;
      msg = p.partnerName + ' found 1× ' + Data.ITEMS[pickedId].name + ' for you!';
    } else {
      const rareBundles = [
        [{ id: 'great_ball', qty: 2 }, { id: 'razz_berry', qty: 1 }],
        [{ id: 'poke_ball', qty: 2 }, { id: 'pinap_berry', qty: 1 }],
        [{ id: 'ultra_ball', qty: 1 }, { id: 'fishing_lure', qty: 1 }]
      ];
      const chosen = rareBundles[Math.floor(Math.random() * rareBundles.length)].map(b=>({...b,id:Ecology.foundItemId(b.id)}));
      const parts = chosen.map(function (b) {
        state.bag[b.id] = (state.bag[b.id] || 0) + b.qty;
        return b.qty + '× ' + Data.ITEMS[b.id].name;
      });
      toastIco = chosen[0].id;
      msg = 'Lucky find! ' + p.partnerName + ' brought a rare bundle: ' + parts.join(' + ') + '!';
    }

    Storage.save(state);
    renderProfileUI();
    syncFieldMoveControls();
    if (activeTab === 'storage' || activeTab === 'bag') renderStorage();

    partnerEmoteSymbol = 'heart';
    partnerEmoteUntil = Date.now() + 2400;
    SoundFx?.playFieldMove('item_pickup');
    setStatus(msg);
    showToast(msg, 'partner', toastIco,{key:'partner-activity'});
  }

  // Use elapsed time so the partner moves at the same pace across frame rates.
  function stepAndRenderPartnerSprite(now) {
    if(now<firstWildAt)return;
    if(!fieldDuel&&state.fieldBattlePartner&&now>=nextFieldBattle)tryPartnerBattle(getLeadPartner());
    if(fieldDuel)return drawDuel(getLeadPartner(),now);
    if ($('playground')?.open) return;
    if (!partnerMarker || !PmdSprites) return;
    const partner = getLeadPartner();
    const el = partnerMarker.getElement();
    if (!el) return;
    const canvas = el.querySelector('.partner-sprite-canvas');
    if (!canvas) return;
    if (!partner) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      lastPartnerVisualKey = '';
      return;
    }

    const pKey = partner.uid + ':' + partner.speciesId + ':' + (partner.shiny ? '1' : '0');
    if (pKey !== lastPartnerVisualKey) {
      lastPartnerVisualKey = pKey;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      PmdSprites.preloadCommonAnims(partner.speciesId, !!partner.shiny);
      partnerAnimStartedAt = now;
    }

    if (!walker || partnerLat === null) return;
    if(partner.friendship>=255&&partnerPickupAnim?.phase==='waiting')claimFieldBall();
    // Abandon a distant search after a large GPS jump, keeping any existing reward.
    if ((partnerPickupAnim?.phase === 'going' || partnerPickupAnim?.phase === 'searching') &&
        WorldApi.haversineMeters(walker.lat,walker.lon,partnerPickupAnim.targetLat,partnerPickupAnim.targetLon) > PokeEco.PartnerMotion.teleportAt) {
      partnerPickupAnim.phase = 'returning';
    }

    // One errand at a time. Hand over the find automatically at the player.
    if (partnerPickupAnim) {
      if (partnerPickupAnim.phase === 'going') {
        partnerTargetLat = partnerPickupAnim.targetLat;
        partnerTargetLon = partnerPickupAnim.targetLon;
        const dSpot = WorldApi.haversineMeters(partnerLat, partnerLon, partnerTargetLat, partnerTargetLon);
        if (dSpot <= 2.6) {
          partnerPickupAnim.phase = 'searching';
          partnerPickupAnim.searchUntil = now + 950;
          partnerEmoteSymbol = '?';
          partnerEmoteUntil = now + 1000;
        }
      } else if (partnerPickupAnim.phase === 'searching') {
        if (now >= partnerPickupAnim.searchUntil) {
          partnerPickupAnim.phase = 'returning';
          partnerEmoteSymbol = 'premier_ball';
          partnerEmoteUntil = now + 8000;
        }
      } else if (partnerPickupAnim.phase === 'returning') {
        partnerTargetLat = walker.lat;
        partnerTargetLon = walker.lon;
        const dRed = WorldApi.haversineMeters(partnerLat, partnerLon, walker.lat, walker.lon);
        if (dRed <= 5.2 && !isCatchScreenActive() && !document.hidden) {
          if (partnerPickupAnim.delivery?.manual&&partner.friendship<255) {
            partnerPickupAnim.phase='waiting';
            state.partnerGift=partnerPickupAnim;
            Storage.save(state);
          } else if (partnerPickupAnim.delivery) {
            const {message,icon,berries,coins,qty} = partnerPickupAnim.delivery;
            if (coins) state.pokedollars+=coins;
            if (qty && icon) state.bag[icon]=(state.bag[icon]||0)+qty;
            partnerPickupAnim = null;
            delete state.partnerGift;
            Storage.save(state);
            renderProfileUI();
            syncFieldMoveControls();
            if (activeTab==='storage' || activeTab==='bag') renderStorage();
            partnerEmoteSymbol = 'heart';
            partnerEmoteUntil = now + 2200;
            if (berries) SoundFx?.playFieldMove('berry_pick');
            else SoundFx?.playFieldMove('item_pickup');
            setFieldLog(message);
            showToast(message,'partner',icon,{key:'partner-activity'});
          } else {
            completePartnerSouvenirPickup();
          }
        }
      }
    }

    // 3. Organic In-World Partner Field Ability AI: if your Partner can perform Cut/Smash/Headbutt/Dig on a nearby object (<45m)
    // AND the action is NOT on cooldown, Partner sprints beside it and hops happily (NO "!" exclamation mark!).
    const ASSET_TO_MO = PokeEco.FieldMoves.moves;
    const dailyNow = ensureTodayDaily();
    function isMoOnCooldown(moInfo) {
      if (!moInfo) return true;
      return !isFullFriendship && !PokeEco.FieldMoves.remaining(partner,moInfo,dailyNow);
    }
    const isFullFriendship = (partner.friendship || 0) >= 255;
    if (!Opening.guided(state)&&!partnerPickupAnim && walker && state.started && !fieldMoves.active) {
      // 3a. FULL FRIENDSHIP (255 friendship) ALWAYS picks up nearby Wild Berry Trees & Ground Item Poké Balls automatically!
      if (isFullFriendship && activeTab === 'play' && !isAnyUiOverlayOpen()) {
        if (partnerAutoGatherTarget) {
          const stillThere = worldAssets.indexOf(partnerAutoGatherTarget) !== -1;
          const dFromRed = stillThere ? WorldApi.haversineMeters(walker.lat, walker.lon, partnerAutoGatherTarget.lat, partnerAutoGatherTarget.lon) : 999;
          if (!stillThere || dFromRed > 52 || partnerAutoGatherTarget.partnerSkipped) {
            partnerAutoGatherTarget = null;
          }
        }
        if (!partnerAutoGatherTarget) {
          let bestG = null;
          let bestGDist = 45;
          for (let gi = 0; gi < worldAssets.length; gi++) {
            const ga = worldAssets[gi];
            if (!ga || ga.partnerSkipped) continue;
            if (ga.kind !== 'berry_tree' && ga.kind !== 'item_ball') continue;
            const gd = WorldApi.haversineMeters(walker.lat, walker.lon, ga.lat, ga.lon);
            if (gd < bestGDist) {
              bestGDist = gd;
              bestG = ga;
            }
          }
          if (bestG) partnerAutoGatherTarget = bestG;
        }
      } else {
        partnerAutoGatherTarget = null;
      }

      if (partnerAutoGatherTarget) {
        partnerAbilityTarget = null;
        const ga = partnerAutoGatherTarget;
        const cosG = Math.max(0.2, Math.cos((ga.lat * Math.PI) / 180));
        partnerTargetLat = ga.lat - (3.8 / 111320);
        partnerTargetLon = ga.lon - (3.8 / (111320 * cosG));
        const dPartnerToStand = WorldApi.haversineMeters(partnerLat, partnerLon, partnerTargetLat, partnerTargetLon);
        // Wait until Partner visually arrives right beside the object (+ brief 180ms pickup beat) BEFORE removing it & firing the toast!
        if (dPartnerToStand <= 2.4) {
          if (!ga._partnerArrivedAt) {
            ga._partnerArrivedAt = now;
          }
          if (now - ga._partnerArrivedAt >= 180) {
            partnerAutoGatherTarget = null;
            const pSpG = Data.SPECIES_BY_ID[partner.speciesId];
            const pNameG = partner.nickname || (pSpG ? pSpG.name : 'Your Partner');
            if (ga.kind === 'berry_tree') {
              collectFieldBerries(ga,true);
            } else if (ga.kind === 'item_ball') {
              if (ga.subType!=='meteorite_fragment'&&Math.random() < 0.04) {
                ga.partnerSkipped = true;
                partnerEmoteSymbol = '!';
                partnerEmoteUntil = now + 2400;
                showToast(pNameG + ' sniffed a Poké Ball on the ground and jumped back — it moved!', 'partner',null,{key:'partner-activity'});
              } else {
                carryFieldBall(ga,pNameG);
              }
            }
          }
        }
      } else {
        // 3b. Field Move Objects (Cut / Rock Smash / Headbutt / Dig):
        // At Full Friendship (255 friendship), Partner OCCASIONALLY (~30%) performs the field move automatically on arrival!
        if (partnerAbilityTarget) {
          const stillExists = !partnerAbilityTarget.asset.used && worldAssets.indexOf(partnerAbilityTarget.asset) !== -1;
          const dPlayer = stillExists ? WorldApi.haversineMeters(walker.lat, walker.lon, partnerAbilityTarget.asset.lat, partnerAbilityTarget.asset.lon) : 999;
          const moCheck = Ecology.getPartnerMoStatus(partner, partnerAbilityTarget.moveKey);
          const moInfoCur = ASSET_TO_MO[partnerAbilityTarget.asset.kind];
          if (!stillExists || dPlayer > 52 || !moCheck.unlocked || isMoOnCooldown(moInfoCur)) {
            partnerAbilityTarget = null;
          }
        }
        if (!partnerAbilityTarget) {
          let best = null;
          let bestDist = 45;
          for (let ai = 0; ai < worldAssets.length; ai++) {
            const a = worldAssets[ai];
            if (a.kind === 'dig_patch' && (env.onWater || env.biome === 'freshwater' || env.biome === 'saltwater')) continue;
            const moInfo = ASSET_TO_MO[a.kind];
            if (a.used || !moInfo || isMoOnCooldown(moInfo)) continue;
            const moSt = Ecology.getPartnerMoStatus(partner, moInfo.key);
            if (!moSt.unlocked) continue;
            const d = WorldApi.haversineMeters(walker.lat, walker.lon, a.lat, a.lon);
            if (d < bestDist) {
              bestDist = d;
              best = { asset: a, moveKey: moInfo.key, moveLabel: moInfo.label };
            }
          }
          if (best) partnerAbilityTarget = best;
        }
        if (partnerAbilityTarget) {
          const moAsset = partnerAbilityTarget.asset;
          const cosA = Math.max(0.2, Math.cos((moAsset.lat * Math.PI) / 180));
          partnerTargetLat = moAsset.lat - (5.2 / 111320);
          partnerTargetLon = moAsset.lon - (5.5 / (111320 * cosA));
          if (isFullFriendship && !encounterScene.active && !moAsset.partnerAutoMoRolled && activeTab === 'play' && !isAnyUiOverlayOpen()) {
            const dPartnerToMo = WorldApi.haversineMeters(partnerLat, partnerLon, partnerTargetLat, partnerTargetLon);
            if (dPartnerToMo <= 2.4) {
              moAsset.partnerAutoMoRolled = true;
              if (Math.random() < 0.30) {
                partnerAbilityTarget = null;
                interactWithWorldAsset(moAsset, true);
              }
            }
          }
        }
      }
    } else if (partnerPickupAnim) {
      partnerAbilityTarget = null;
      partnerAutoGatherTarget = null;
    }

    const phase = partnerPickupAnim?.phase;
    const onErrand = phase === 'going' || phase === 'returning' || partnerAbilityTarget || partnerAutoGatherTarget;
    const job=partnerPickupAnim||partnerAbilityTarget||partnerAutoGatherTarget;
    if(!onErrand)partnerLeg=null;
    else if(partnerLeg?.job!==job||partnerLeg.phase!==phase)partnerLeg={job,phase};
    const task=onErrand?{lat:partnerTargetLat,lon:partnerTargetLon,returning:phase==='returning',
      reach:phase==='returning'?5.18:phase==='going'?2.58:2.38,leg:partnerLeg}:null;
    const elapsed = phase === 'searching' ? 0 : now - partnerLastStep;
    partnerLastStep = now;
    const step = PokeEco.PartnerMotion.advance(
      {lat:partnerLat, lon:partnerLon, following:partnerFollowing}, walker, elapsed, task);
    partnerFollowing = step.following;
    const isGliding = step.moving;
    if (isGliding || step.teleported) {
      partnerLat = step.lat;
      partnerLon = step.lon;
      if (step.heading !== undefined) partnerHeadingRad = step.heading;
      partnerMarker.setLngLat([partnerLon, partnerLat]);
    }

    const sp = Data.SPECIES_BY_ID[partner.speciesId];
    if (!sp) return;
    const stillMs = redLastMoveTs ? (now - redLastMoveTs) : 0;

    // Hysteresis prevents flickering between Walk & Idle (smooth, calm animations!)
    let targetState = partnerState;
    if (isGliding) {
      targetState = 'walk';
    } else if (partnerState === 'walk' && now - partnerStateChangedAt > 420) {
      targetState = 'idle';
    } else if (partnerState === 'idle' && stillMs > 18000 && now-partnerStateChangedAt>18000 && !partnerAbilityTarget && !partnerPickupAnim) {
      targetState = 'sleep';
    } else if (partnerState === 'sleep' && (stillMs < 1000 || partnerAbilityTarget)) {
      targetState = 'idle';
    }

    if (targetState !== partnerState) {
      partnerState = targetState;
      partnerStateChangedAt = now;
      partnerAnimStartedAt = now;
    }

    // Reveal the species in the partner alert as soon as it is registered.
    const rareBubbleEl = el.querySelector('.partner-rare-bubble');
    const rareBubbleSil = el.querySelector('.partner-rare-bubble-sil');
    const rareStillOnMap = !!(!partnerPickupAnim && activePartnerRareAlert && now < activePartnerRareAlert.bubbleUntil &&
      mapSpawns.some(function (ms) { return ms && ms.id === activePartnerRareAlert.spawnId; }));
    if (rareBubbleEl) {
      rareBubbleEl.hidden = !rareStillOnMap;
      if (rareStillOnMap && rareBubbleSil) {
        const id = activePartnerRareAlert.speciesId;
        const registered = !!state.pokedex?.[id]?.caught;
        rareBubbleSil.classList.toggle('registered', registered);
        if (rareBubbleSil.dataset.sid !== String(id)) {
          rareBubbleSil.dataset.sid = String(id);
          rareBubbleSil.src = Data.getFallbackSpriteUrl(id, false);
        }
        const label = registered ? Data.SPECIES_BY_ID[id].name : 'Unknown Pokémon';
        if (rareBubbleSil.alt !== label) rareBubbleSil.alt = label;
      }
    }

    // Partner hops happily beside a matching world object WITHOUT any "!" exclamation mark!
    const abilityReady = !!(partnerAbilityTarget && !isGliding);
    const parcel=el.querySelector('.partner-parcel');
    const hasParcel=!!partnerPickupAnim?.delivery?.manual;
    if(parcel)parcel.hidden=!hasParcel;
    const emoteActive = !hasParcel && !rareStillOnMap && now < partnerEmoteUntil;
    const emoteEl = el.querySelector('.partner-emote');
    if (emoteEl) {
      emoteEl.hidden = !emoteActive;
      emoteEl.classList.remove('ability-prompt');
      if (emoteActive) {
        if (emoteEl.dataset.symbol !== partnerEmoteSymbol) {
          emoteEl.dataset.symbol = partnerEmoteSymbol;
          const indicator = {'!':'alert','?':'question'}[partnerEmoteSymbol] || partnerEmoteSymbol;
          emoteEl.innerHTML = fieldIndicator(indicator, 24) || itemIconImg(partnerEmoteSymbol, 22) || escapeHtml(partnerEmoteSymbol);
        }
      }
    }


    const excited = abilityReady || emoteActive || rareStillOnMap;
    if (excited && !partnerExcited && now - lastPartnerHop > 18000) lastPartnerHop = now;
    partnerExcited = excited;
    const hopping = excited && now - lastPartnerHop < 620;
    const animPrefs = hopping
      ? ['Hop', 'Idle', 'Walk']
      : partnerState === 'walk'
        ? ['Walk', 'Idle']
        : partnerState === 'sleep'
          ? ['Sleep', 'EventSleep', 'Idle', 'Walk']
          : ['Idle', 'Walk'];

    const elevMode = partnerState === 'sleep' ? 'grounded' : getOverworldElevationMode(sp, env.onWater);

    if(!(el.waterCheck>now)){
      el.waterCheck=now+350;
      el.inWater=sp.types.includes('Water')&&npcWater({lat:partnerLat,lon:partnerLon})===true;
    }
    const wet=el.inWater&&!state.reduceMotion;
    const surfaceScale=wet?(canvas.getBoundingClientRect().width/canvas.width||1):1;
    const partnerFrame = PmdSprites.drawSpriteFrame(canvas, {
      form:partner.form,animatedSurface:el.inWater,noShadow:el.inWater,surfaceScale,
      waterWake:wet?PokeEco.Living.splash(map,[partnerLon,partnerLat],surfaceScale,now,isGliding,el):null,
      speciesId: sp.id===351 ? Data.weatherSpecies(351,env).fieldId || 351 : sp.id,
      animPrefs: animPrefs,
      shiny: !!partner.shiny,
      headingRad: worldHeadingToScreenHeading(partnerLat, partnerLon, partnerHeadingRad),
      elapsedMs: now - (hopping ? lastPartnerHop : partnerAnimStartedAt),
      sizeScale: 1.0,
      elevationMode: elevMode
    });
    if(partnerFrame){
      if(parcel&&hasParcel)parcel.style.bottom=(canvas.height-partnerFrame.top+9)+'px';
      const heart=el.querySelector('.bond-heart');
      if(heart)heart.style.bottom=(canvas.height-partnerFrame.top+13)+'px';
      if(state.bondHeart && !hasParcel && !careScene && activeTab==='play' && !isAnyUiOverlayOpen() && !isCatchScreenActive()){
        if(state.bondHeart===partner.uid)showBondHeart(partner);
        delete state.bondHeart;
      }
      const hit=el.querySelector('.sprite-hitbox');
      if(hit){hit.style.width=Math.max(44,partnerFrame.width)+'px';
        hit.style.height=Math.max(44,partnerFrame.foot-partnerFrame.top)+'px';
        hit.style.bottom=Math.max(0,canvas.height-partnerFrame.foot)+'px';}
    }
    if (rareStillOnMap && rareBubbleEl && partnerFrame) {
      const bottom = (canvas.height - partnerFrame.top + 13) + 'px';
      if (rareBubbleEl.style.bottom !== bottom) rareBubbleEl.style.bottom = bottom;
    }
  }

  function updatePartnerFollow(lat, lon) {
    if (!partnerMarker || partnerLat !== null) return;
    const partner = getLeadPartner();
    if (partner && PmdSprites) PmdSprites.preloadCommonAnims(partner.speciesId, !!partner.shiny);
    const cosLat = Math.max(0.01, Math.cos(lat * Math.PI / 180));
    partnerLat = lat - 10 / 111320;
    partnerLon = lon - 4 / (111320 * cosLat);
    partnerLastStep = Date.now();
    partnerHeadingRad = 0;
    partnerMarker.setLngLat([partnerLon, partnerLat]);
  }

  // --- Interactive FireRed GBA World Assets (Rare, Environmentally Accurate & On-Demand!) ---
  function clearWorldAssets(includePlanted) {
    const keep = [];
    worldAssets.forEach(function (a) {
      if (a===fieldMoves.asset || a===fishingSession?.asset || (!includePlanted && a.plantedId)) {
        keep.push(a);
      } else {
        if (a.marker) a.marker.remove();
      }
    });
    worldAssets = keep;
  }

  function clearPollenClouds() {
    pollenClouds.forEach(function (c) {
      if (c.marker) c.marker.remove();
    });
    pollenClouds = [];
  }

  function getPlantedBerryStage(pb, now) {
    const isRain = env.weather === 'rain' || (env.rainMm || 0) > 0;
    const elapsedMs = (now - pb.plantedAt) + (pb.wateredBonusMs || 0);
    const effectiveMs = isRain ? elapsedMs * 2.0 : elapsedMs;
    const growTotalMs = 180000; // 3 min dry · 90s when watered or raining!
    const pct = Math.min(1, effectiveMs / growTotalMs);
    if (pct >= 1) return { stage: 'fruiting', subType: pb.berryId, pct: 100 };
    if (pct >= 0.45) return { stage: 'flower', subType: 'flower', pct: Math.round(pct * 100) };
    return { stage: 'sprout', subType: 'sprout', pct: Math.round(pct * 100) };
  }

  // A minority of Cut targets are a guaranteed encounter, stable across tile reloads.
  function mimicBush(asset) {
    if (asset.kind!=='cut_bush' || asset.linkedEncounter) return false;
    const cell=Math.round(asset.lat*1e5)*37+Math.round(asset.lon*1e5)*17;
    return Math.abs(cell)%18===1;
  }

  function buildWorldAssetHtml(asset) {
    if (asset.kind === 'shadow_hide') {
      const tipS = escapeHtml('Eerie Shadow Wisp — Use Flash to flush out what is hiding inside!');
      return '<div class="world-asset-pin shadow-hide-pin" title="' + tipS + '"><div class="shadow-hide-orb">' + itemIconImg('dusk_ball', 26) + '</div></div>';
    }
    const url = asset.subType==='meteorite_fragment'?Data.ITEMS.meteorite_fragment.icon:GbaAssets ? GbaAssets.getWorldAssetUrl(asset.kind, asset.subType, assetAnimFrame) : '';
    const sz = asset.kind === 'item_ball' ? 38
      : asset.kind === 'headbutt_tree' ? 48
      : asset.kind === 'water_ripple' ? 46
      : asset.kind === 'rain_puddle' ? 38
      : asset.kind === 'ocean_wave' ? 50
      : 40;
    let flatClass = (asset.kind === 'water_ripple' || asset.kind === 'dig_patch' || asset.kind === 'rain_puddle' || asset.kind === 'ocean_wave') ? ' asset-flat' : '';
    const titles = {
      headbutt_tree: asset.linkedEncounter ? 'Rustling Tree — A startled Pokémon is hiding here! Use Headbutt!' : 'Headbutt Tree — Click to Headbutt!',
      cut_bush: asset.linkedEncounter ? 'Shaking Bush — A startled Pokémon darted inside! Use Cut!' : 'Cut-Plant — Click to use Cut!',
      smash_rock: asset.linkedEncounter ? 'Trembling Boulder — A startled Pokémon hid inside! Use Rock Smash!' : 'Cracked Boulder — Click to use Rock Smash!',
      water_ripple: asset.linkedEncounter ? 'Splashing Ripple — A startled Pokémon dove in here! Cast your Rod!' : 'Water Ripples — Click to cast your Fishing Rod!',
      item_ball: asset.subType==='meteorite_fragment'?'Meteorite Fragment':'Overworld Poké Ball — Click to pick up item!',
      dig_patch: asset.linkedEncounter ? 'Fresh Burrow — A startled Pokémon dug underground! Use Dig!' : 'Soft Dirt Patch — Click to use Dig!',
      rain_puddle: 'Rain Puddle',
      ocean_wave: 'Ocean Surf Wave'
    };
    if (asset.kind==='cut_bush') flatClass+=' cut-sapling';
    if (mimicBush(asset)) {
      flatClass += ' mimic-bush';
      titles.cut_bush = 'An unusually stiff sapling. Try Cut!';
    }
    if (asset.kind === 'berry_tree') {
      const fruit = ['razz_berry','pinap_berry'].includes(asset.subType) ? asset.subType : '';
      const stage = fruit || (['sprout','flower'].includes(asset.subType) ? asset.subType : 'soil');
      const label = fruit ? 'Pick ' + Data.ITEMS[fruit].name : 'Growing berries';
      return '<div class="world-asset-pin berry-plant" data-stage="' + stage + '" title="' + label +
        '"><img class="world-asset-img" src="' + url + '" alt="' + label + '">' +
        '</div>';
    }
    const tip = escapeHtml(titles[asset.kind] || 'Interactive Map Object');
    return '<div class="world-asset-pin' + flatClass + '" title="' + tip + '"><img data-field-kind="' + escapeHtml(asset.kind) + '" class="world-asset-img" src="' + url + '" style="width:' + sz + 'px; height:auto;" /></div>';
  }

  function addWorldAssetMarker(asset) {
    if (!map || typeof global.maplibregl === 'undefined') return;
    // Flat pins use a centre anchor. Fishing ripples project their own ground footprint.
    // Trees, Cut-Plants, Rocks, Berries, Shadow Wisps & Poké Balls stand UPRIGHT 2D (pitchAlignment:'viewport')!
    const isFlat = asset.kind === 'water_ripple' || asset.kind === 'dig_patch' || asset.kind === 'rain_puddle' || asset.kind === 'ocean_wave';
    const isAmbient = asset.kind === 'rain_puddle' || asset.kind === 'ocean_wave';
    const m = createGlMarker(asset.lat, asset.lon, buildWorldAssetHtml(asset), {
      zIndex: isFlat ? 5 : 20,
      flat: isFlat,
      projectRipple:asset.kind==='water_ripple',
      onClick: isAmbient ? null : function () { interactWithWorldAsset(asset); }
    });
    asset.marker = m;
    // Immediately apply distance-fade opacity BEFORE first paint so newly spawned objects beyond visual range NEVER flicker!
    const elInit = m && m.getElement ? m.getElement() : null;
    if(asset.kind==='water_ripple'&&elInit)elInit.classList.add('fishable-ripple');
    if (elInit && walker) {
      const fadeNow = getFadeDistancesNow();
      const dInit = WorldApi.haversineMeters(walker.lat, walker.lon, asset.lat, asset.lon);
      // Keep opacity on the same child that depth sorting updates as we approach.
      const pickup=['item_ball','berry_tree','dig_patch'].includes(asset.kind);
      const initOp=pickup?PokeEco.FieldRules.pickupOpacity(dInit,fadeNow.fadeStartM,fadeNow.fadeEndM):
        Math.max(0,Math.min(1,(fadeNow.fadeEndM-dInit)/(fadeNow.fadeEndM-fadeNow.fadeStartM)));
      if(elInit.firstElementChild)elInit.firstElementChild.style.opacity=String(initOp);
      if(dInit>=fadeNow.fadeEndM)elInit.style.display='none';
    }
    worldAssets.push(asset);
    if(asset.kind==='dig_patch'||asset.kind==='smash_rock'){
      const study=Missions.fieldStudy(state);
      if(study)Missions.markSite(study,asset,env);
    }
  }

  // Phase 3: Dynamic Hiding-Object Escape Chains — very occasionally (~12%) a startled fleeing Pokémon ducks into cover!
  function spawnDynamicEscapeHideAsset(spawnObj) {
    if (!map || !spawnObj || !spawnObj.encounter || !spawnObj.encounter.species) return false;
    if (Math.random() >= 0.12) return false; // Really rare (~12%) so most fleeing Pokémon simply bolt away normally!
    const sp = spawnObj.encounter.species;
    const types = sp.types || [];
    const now = Date.now();
    let kind = null;
    let pt = { lat: spawnObj.lat, lon: spawnObj.lon };
    let msg = '';

    if (types.indexOf('Water') !== -1) {
      const wPt = findEnvironmentPoint(spawnObj.lat, spawnObj.lon, true, 4, 34);
      if (wPt && fishingWaterAt(wPt.lat,wPt.lon)) {
        kind = 'water_ripple';
        pt = wPt;
        msg = 'Startled ' + sp.name + ' splashed into the water — fish that ripple to catch it!';
      }
    } else if (types.indexOf('Ghost') !== -1 && (env.time === 'night' || env.time === 'dusk' || env.weather === 'fog')) {
      kind = 'shadow_hide';
      msg = 'Startled ' + sp.name + ' phased into the shadows — use Flash to flush it out!';
    } else if (types.indexOf('Ground') !== -1 || types.indexOf('Rock') !== -1) {
      kind = types.indexOf('Ground') !== -1 ? 'dig_patch' : 'smash_rock';
      msg = 'Startled ' + sp.name + (kind === 'dig_patch' ? ' burrowed into a fresh dirt patch — use Dig!' : ' tucked behind a boulder — use Rock Smash!');
    } else if (types.indexOf('Grass') !== -1 || types.indexOf('Bug') !== -1 || types.indexOf('Flying') !== -1) {
      kind = Math.random() < 0.55 ? 'headbutt_tree' : 'cut_bush';
      msg = 'Startled ' + sp.name + (kind === 'headbutt_tree' ? ' fluttered into a rustling tree — use Headbutt!' : ' ducked into a shaking bush — use Cut!');
    }

    if (!kind) return false;
    const linkedEnc = Object.assign({}, spawnObj.encounter);
    linkedEnc.mapSpawnId = null;
    linkedEnc.wildBehavior = 'hiding in cover';
    const hideAsset = {
      id: 'hide_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 5),
      kind: kind,
      subType: null,
      lat: pt.lat,
      lon: pt.lon,
      linkedEncounter: linkedEnc,
      expiresAt: now + 180000, // 3 minutes to follow up on the fleeing Pokémon!
      marker: null
    };
    addWorldAssetMarker(hideAsset);
    if (msg && activeTab === 'play' && !isCatchScreenActive()) showToast(msg);
    return true;
  }

  // Checks MapLibre's flat 2D building ground footprint ('fr-building-shadow' at height=0) so tilted 3D walls NEVER cause false hits!
  function isPointOnBuilding(lat, lon) {
    if (!map || typeof map.project !== 'function' || typeof map.queryRenderedFeatures !== 'function') return false;
    try {
      const layerId = map.getLayer('fr-building-shadow') ? 'fr-building-shadow' : null;
      if (!layerId) return false;
      const pt = map.project([lon, lat]);
      const el = map.getCanvas();
      if (!el || pt.x < 0 || pt.y < 0 || pt.x > el.clientWidth || pt.y > el.clientHeight) return false;
      const hits = map.queryRenderedFeatures(
        [[pt.x - 4, pt.y - 4], [pt.x + 4, pt.y + 4]],
        { layers: [layerId] }
      );
      return !!(hits && hits.length > 0);
    } catch (e) {
      return false;
    }
  }

  // Validate in world space. A fixed 7 px screen margin can span most of a
  // pond behind a tilted camera. A mapped stream can be a single centreline.
  function fishingWaterAt(lat,lon){
    if(!map?.getLayer('fr-water'))return WorldApi.isPointOnWaterSync?.(lat,lon);
    const layers=['fr-water','fr-waterway','fr-bridge-fill'].filter(id=>map.getLayer(id));
    const sx=111320*Math.max(.01,Math.cos(lat*Math.PI/180));
    for(const [x,y] of [[0,0],[2,0],[-2,0],[0,2],[0,-2]]){
      const pt=map.project([lon+x/sx,lat+y/111320]);
      const hits=map.queryRenderedFeatures(pt,{layers});
      if(hits.some(f=>f.layer.id==='fr-bridge-fill'))return false;
      if(!x&&!y&&!hits.some(f=>f.layer.id!=='fr-bridge-fill'&&PokeEco.FieldReturn.fishableWater(f)))return false;
      if(!hits.some(f=>f.layer.id==='fr-water')){
        if(!x && !y && hits.some(f=>f.layer.id==='fr-waterway'))return true;
        return false;
      }
    }
    return true;
  }
  function findFishingSpot(lat,lon){
    if(!map)return null;
    const radius=Math.min(90,getFadeDistancesNow().fadeStartM-2);
    const layers=['fr-water','fr-waterway'].filter(id=>map.getLayer(id));
    if(!layers.length)return null;
    const water=map.queryRenderedFeatures({layers});
    if(!water.length)return null;
    const candidates=PokeEco.FieldReturn.fishingCandidates(water,lat,lon,radius);
    const other=worldAssets.filter(a=>a.kind==='water_ripple');
    let checks=0;
    for(const pt of candidates){
      if(!isPointVisibleInMapViewport(pt.lat,pt.lon))continue;
      if(other.some(a=>WorldApi.haversineMeters(pt.lat,pt.lon,a.lat,a.lon)<18))continue;
      if(fishingWaterAt(pt.lat,pt.lon))return pt;
      if(++checks>=12)break;
    }
    return null;
  }
  function findEnvironmentPoint(lat, lon, wantWater, minM, maxM) {
    for (let attempt = 0; attempt < 64; attempt++) {
      const pt = randomPointAround(lat, lon, minM || 20, maxM || 110);
      const renderedW = isPointOnRenderedWater(pt.lat, pt.lon, !!wantWater);
      if (wantWater) {
        if (renderedW === true) return pt;
        if (renderedW === false) continue;
        // Fallback for non-vector raster map styles
        const isW = WorldApi.isPointOnWaterSync ? WorldApi.isPointOnWaterSync(pt.lat, pt.lon) : null;
        if (isW === true) return pt;
        // An unknown point may lie across the bank. Require confirmed water.
      } else {
        if (renderedW === true) continue;
        if (isPointOnBuilding(pt.lat, pt.lon)) continue;
        const isW = WorldApi.isPointOnWaterSync ? WorldApi.isPointOnWaterSync(pt.lat, pt.lon) : null;
        if (isW === false || renderedW === false) return pt;
        if (isW === null && !env.onWater) return pt;
      }
    }
    return null;
  }

  // Strictly biome- & environment-appropriate asset pool!
  // Static land assets (trees, bushes, rocks, berries, dig patches, Poké Balls) are fixed per 100m tile;
  // Water Ripples are dynamic and spawn/fade separately on top of water!
  function getEligibleAssetSpecsForEnv(includeWaterRipples) {
    const b = env.biome || 'park';
    const tags = env.osmTags || [];
    const hasTag = function (t) { return tags.indexOf(t) !== -1; };
    const isOnOpenWater = !env.onBridge && !!(env.onWater);
    const nearW = !!(env.nearWater || isOnOpenWater || b === 'beach' || b === 'wetland');
    const isGreen = b === 'park' || b === 'rainforest' || b === 'forest' || b === 'grassland' || b === 'farmland' || b === 'wetland' || hasTag('tree') || hasTag('garden') || hasTag('orchard') || hasTag('hedge_row');
    const isRocky = b === 'mountain' || b === 'cave' || b === 'desert' || b === 'beach' || b === 'industrial' || b === 'volcanic' || env.elevationM >= 1000 || hasTag('quarry') || hasTag('cave_entrance');
    const isSoftGround = !isOnOpenWater && (b !== 'city' || hasTag('garden') || hasTag('pitch') || hasTag('tree') || hasTag('dog_park'));

    const r = worldAssetRates || Storage.DEFAULT_WORLD_ASSET_RATES;
    const specs = [];
    if (includeWaterRipples && nearW) specs.push({ kind: 'water_ripple', wantWater: true, weight: isOnOpenWater ? 10 : 5 });
    // On open ocean / lakes: ONLY Water Ripples & floating Item Poké Balls — NEVER soft dirt Dig patches, trees, shrubs, or rocks!
    if (isOnOpenWater) {
      if ((r.item_ball || 0) > 0) specs.push({ kind: 'item_ball', wantWater: true, weight: Math.max(1, r.item_ball * 0.7) });
      return specs;
    }
    if ((r.item_ball || 0) > 0) specs.push({ kind: 'item_ball', wantWater: false, weight: r.item_ball });
    if (isGreen) {
      // Cut-Plants & Headbutt Trees are MUCH more common in Forests (×2.8) and Humid Rainforests (×3.6)!
      const isForest = b === 'forest' || hasTag('tree') || hasTag('orchard') || hasTag('hedge_row');
      const isRainforest = isForest && ((env.humidity || 0) >= 75 || env.weather === 'rain');
      const treeBoost = isRainforest ? 3.6 : (b === 'forest' ? 2.8 : (isForest ? 1.8 : 1.0));
      if ((r.headbutt_tree || 0) > 0) specs.push({ kind: 'headbutt_tree', wantWater: false, weight: r.headbutt_tree * treeBoost });
      if ((r.cut_bush || 0) > 0) specs.push({ kind: 'cut_bush', wantWater: false, weight: r.cut_bush * treeBoost });
      const berryBoost = hasTag('orchard') || hasTag('garden') ? 3.5 : (isForest || b === 'rainforest' ? 3 : 2.3);
      if ((r.razz_berry_tree || 0) > 0) specs.push({ kind: 'berry_tree', subType: 'razz_berry', wantWater: false, weight: r.razz_berry_tree * berryBoost });
      if ((r.pinap_berry_tree || 0) > 0) specs.push({ kind: 'berry_tree', subType: 'pinap_berry', wantWater: false, weight: r.pinap_berry_tree * berryBoost });
    }
    if ((isRocky||nearW) && (r.smash_rock || 0) > 0) {
      specs.push({ kind: 'smash_rock', wantWater: false, weight: r.smash_rock*(isRocky?1:.33) });
    }
    if (isSoftGround && (r.dig_patch || 0) > 0) {
      specs.push({ kind: 'dig_patch', wantWater: false, weight: r.dig_patch });
    }
    return specs;
  }

  function hashTileSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0);
  }

  function spawnOneWorldAsset(lat, lon, requestedKind) {
    if(Date.now()<firstWildAt)return null;
    if(Opening.guided(state))return;
    if (!map || !GbaAssets) return null;
    let spec = null;

    if (!requestedKind || requestedKind === 'auto') {
      const pool = getEligibleAssetSpecsForEnv(true);
      if (!pool.length) return null;
      let total = 0;
      pool.forEach(function (p) { total += p.weight; });
      let r = Math.random() * total;
      for (let i = 0; i < pool.length; i++) {
        r -= pool[i].weight;
        if (r <= 0) { spec = pool[i]; break; }
      }
      if (!spec) spec = pool[0];
    } else if (requestedKind === 'berry_tree') {
      spec = { kind: 'berry_tree', subType: Math.random() < 0.55 ? 'razz_berry' : 'pinap_berry', wantWater: false };
    } else if (requestedKind === 'water_ripple') {
      spec = { kind: 'water_ripple', wantWater: true };
    } else if (requestedKind === 'item_ball') {
      const onW = !env.onBridge && !!(env.onWater || env.biome === 'freshwater' || env.biome === 'saltwater');
      const shower=!onW&&PokeEco.Meteors?.active(env);
      const fragment=!onW&&Data.ITEMS.meteorite_fragment&&Math.random()<(shower?.name ? .25 : .004);
      spec = { kind: 'item_ball', wantWater: onW,subType:fragment?'meteorite_fragment':null };
    } else if (requestedKind === 'dig_patch' && !env.onBridge && (env.onWater || env.biome === 'freshwater' || env.biome === 'saltwater')) {
      return null;
    } else {
      spec = { kind: requestedKind, wantWater: false };
    }

    const pt = spec.kind==='water_ripple' ? findFishingSpot(lat,lon) :
      findEnvironmentPoint(lat,lon,!!spec.wantWater,20,108);
    if (!pt) return null;

    const asset = {
      id: 'ast_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      kind: spec.kind, offshore:spec.kind==='item_ball' && spec.wantWater && openSea(),
      subType: spec.subType || null,
      lat: pt.lat,
      lon: pt.lon,
      water:pt.water,buildingVerified:spec.kind==='water_ripple',
      expiresAt: spec.kind === 'water_ripple' ? (Date.now() + 50000) : null,
      marker: null
    };
    addWorldAssetMarker(asset);
    return asset;
  }

  function handleSpawnObjectOnDemand() {
    if($('ctrl-spawn-asset-type')?.value==='nest')return spawnTestNest();
    if (!walker || !map) return;
    const req = ($('ctrl-spawn-asset-type') && $('ctrl-spawn-asset-type').value) || 'auto';
    const created = spawnOneWorldAsset(walker.lat, walker.lon, req);
    if (!created) {
      const msg = req === 'water_ripple'
        ? 'No water detected within 110m — Water Ripples can only spawn on top of water!'
        : 'Could not find a matching ' + (env.onWater ? 'land' : 'terrain') + ' spot nearby for that object.';
      setFieldLog(msg);
      setStatus(msg);
      return;
    }
    const labels = {
      headbutt_tree: 'Headbutt Tree',
      cut_bush: 'Cut-Plant',
      smash_rock: 'Rock Smash Boulder',
      water_ripple: 'Water Ripple (on water)',
      item_ball: 'Overworld Item Poké Ball',
      dig_patch: 'Dig Dirt Patch',
      berry_tree: created.subType === 'soil' ? 'Empty Berry Soil' : 'Wild Berry Tree'
    };
    const msg = 'Spawned 1× ' + (labels[created.kind] || created.kind) + ' on the map!';
    setFieldLog(msg);
    setStatus(msg);
  }

  // One possible supply per offshore tile. Use the same weekly roll for
  // newly visited tiles and saved items so reopening never rerolls loot.
  function keepOffshoreSupply(id){
    return id.endsWith('_0') && hashTileSeed(id+'_sea')>=0x100000000*.80;
  }
  function materializeStaticTile(gx, gy, refLat) {
    const latStep = 0.0009;
    const cosLat = Math.max(0.2, Math.cos((refLat * Math.PI) / 180));
    const lonStep = 0.0009 / cosLat;
    const south = gx * latStep;
    const west = gy * lonStep;
    const week = Math.floor(Date.now() / (7 * 86400000));
    const tileKey = gx + ':' + gy + '@' + week;

    const h0 = hashTileSeed('tile_' + tileKey);
    const r = worldAssetRates || Storage.DEFAULT_WORLD_ASSET_RATES;
    const chanceAny = Math.max(0, Math.min(100, Number(r.tileChancePct) || 0)) / 100;
    const chanceDouble = Math.max(0, Math.min(chanceAny * 100, Number(r.tileDoublePct) || 0)) / 100;
    const countRoll = (h0 % 100) / 100;
    const count = countRoll >= chanceAny ? 0 : (countRoll < chanceDouble ? 2 : 1);
    if (count === 0) return;

    const pool = getEligibleAssetSpecsForEnv(false); // static land objects only!
    if (!pool.length) return;
    let totalW = 0;
    pool.forEach(function (p) { totalW += p.weight; });

    for (let slot = 0; slot < count; slot++) {
      const staticId = 'st_' + tileKey + '_' + slot;
      if ((state.clearedTileAssets || []).indexOf(staticId) !== -1) continue;
      if (worldAssets.some(function (a) { return a.staticId === staticId; })) continue;

      const hKind = hashTileSeed(staticId + '_kind');
      let r = ((hKind % 1000) / 1000) * totalW;
      let spec = pool[0];
      for (let i = 0; i < pool.length; i++) {
        r -= pool[i].weight;
        if (r <= 0) { spec = pool[i]; break; }
      }

      // With only one kind of object in the ocean pool, reducing its
      // relative weight would do nothing. Thin the weekly slots instead.
      const offshore=spec.kind==='item_ball' && spec.wantWater && openSea();
      if(offshore && !keepOffshoreSupply(staticId))continue;
      // Pick a deterministic spot inside the tile — land objects NEVER on water/buildings; ocean item balls on water!
      let aLat = null;
      let aLon = null;
      for (let retry = 0; retry < 12; retry++) {
        const hLat = hashTileSeed(staticId + '_lat_' + retry);
        const hLon = hashTileSeed(staticId + '_lon_' + retry);
        const candLat = south + (0.12 + ((hLat % 1000) / 1000) * 0.76) * latStep;
        const candLon = west + (0.12 + ((hLon % 1000) / 1000) * 0.76) * lonStep;
        const isW = WorldApi.isPointOnWaterSync ? WorldApi.isPointOnWaterSync(candLat, candLon) : null;
        if (spec.wantWater) {
          if (isW === false) continue;
        } else {
          if (isW === true || (isW === null && (env.onWater || env.biome === 'freshwater' || env.biome === 'saltwater'))) continue;
          if (isPointOnBuilding(candLat, candLon)) continue;
        }
        aLat = candLat;
        aLon = candLon;
        break;
      }
      if (aLat === null) continue;

      addWorldAssetMarker({
        id: staticId,
        staticId: staticId, offshore,
        kind: spec.kind,
        subType: spec.subType || null,
        lat: aLat,
        lon: aLon,
        marker: null
      });
    }
  }

  // When entering a new 100m tile (or arriving after a teleport/boot with 0 spawns), populate 1–2 waiting wild Pokémon!
  function populateTileWildPokemon(lat, lon, forceSeed) {
    if (!isGameStarted() || isAnyUiOverlayOpen() || !walker || !lastTableResult || !lastTableResult.rows.length) return;
    if (!forceSeed && Date.now() < postEncounterCooldownUntil) return;
    if ($('ctrl-auto-spawn-map') && !$('ctrl-auto-spawn-map').checked) return;
    const bounds = WorldApi.getGridCellBounds(lat, lon);
    // Guarantee at least 1 spawn when the map is empty (or forceSeed after teleport); ~55% organic chance on subsequent tiles!
    if (!forceSeed && mapSpawns.length > 0 && Math.random() > (env.parkDensity ? 0.75 : 0.55)) return;
    const count = (forceSeed || mapSpawns.length === 0) ? (Math.random() < 0.65 ? 1 : 2) : (Math.random() < 0.72 ? 1 : 2);
    const cap = getEffectiveSpawnCap();
    for (let i = 0; i < count; i++) {
      if (mapSpawns.length < cap) {
        spawnWildOnMap(false, bounds);
      }
    }
  }

  // Remove distant live markers only. Never mark a field item as collected.
  function pruneTravelers(lat, lon) {
    const radius = Math.max(220, getFadeDistancesNow().fadeEndM + 30);
    for (let i = pokeCenterMarkers.length - 1; i >= 0; i--) {
      const npc = pokeCenterMarkers[i];
      if (WorldApi.haversineMeters(lat, lon, npc.data.lat, npc.data.lon) > radius) removeNurseNpc(npc.id);
    }
    for (let i = trainerNpcs.length - 1; i >= 0; i--) {
      const npc = trainerNpcs[i];
      if (npc === pendingChallengeNpc || (activeBattle && activeBattle.trainerNpc === npc)) continue;
      if (WorldApi.haversineMeters(lat, lon, npc.lat, npc.lon) > radius) removeTrainerNpc(npc.id);
    }
  }

  let lastTransitAssetsAt = -Infinity;
  let transitAssetsTimer = null;
  function refreshMovementAssets() {
    const delay = 2500 - (performance.now() - lastTransitAssetsAt);
    if (walker.pace === 'transit' && delay > 0) {
      if (transitAssetsTimer === null) {
        transitAssetsTimer = setTimeout(function () {
          transitAssetsTimer = null;
          if (walker && !state.activeIdleSession) refreshMovementAssets();
        }, Math.ceil(delay));
      }
      return;
    }
    populateWorldAssetsAround(walker.lat, walker.lon, false);
  }
  function populateWorldAssetsAround(lat, lon, forceReset) {
    if($('map-window').classList.contains('player-only')||!state.started||Opening.guided(state))return;
    if (!map || !GbaAssets) return;
    clearTimeout(transitAssetsTimer);
    transitAssetsTimer = null;
    lastTransitAssetsAt = performance.now();
    pruneTravelers(lat, lon);
    if (forceReset && (!surroundingsLoaded || !state.started)) clearWorldAssets(false);
    else {
      const keep = [];
      worldAssets.forEach(function (a) {
        if (a!==fieldMoves.asset && a!==fishingSession?.asset && !a.plantedId &&
            (staleRipple(a,lat,lon,Date.now()) || WorldApi.haversineMeters(lat,lon,a.lat,a.lon)>260)) {
          if (a.marker) a.marker.remove();
        } else {
          keep.push(a);
        }
      });
      worldAssets = keep;
    }

    restoreSurroundings(lat,lon);
    // Materialize deterministic pre-existing static objects in this 100m tile & immediate 3x3 neighbor tiles!
    const c = WorldApi.getGridCell(lat, lon);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        materializeStaticTile(c.gx + dx, c.gy + dy, lat);
      }
    }

    // Seed when entering a new stretch of water, independently of NPC visits.
    const activeRipples = worldAssets.filter(a=>a.kind==='water_ripple').length;
    const seedCount=Math.min(rippleLimit(),openSea()?2:1);
    for(let n=activeRipples;!pendingReturn && !encounterScene.active && n<seedCount;n++){
      const rip = spawnOneWorldAsset(lat, lon, 'water_ripple');
      if (!rip) break;
      rip.expiresAt = Date.now() + 50000;
    }

    syncAmbientWeatherAssets(lat, lon);
  }

  // Cleans up any legacy Rain Puddles or Ocean Waves (both removed per design feedback!)
  function syncAmbientWeatherAssets(lat, lon) {
    if (!map || !GbaAssets) return;
    const keep = [];
    worldAssets.forEach(function (a) {
      if (a.kind === 'rain_puddle' || a.kind === 'ocean_wave') {
        if (a.marker) a.marker.remove();
        return;
      }
      keep.push(a);
    });
    worldAssets = keep;
  }

  function animateFieldObject(asset) {
    const marker=asset.marker;
    const pin=marker?.getElement?.()?.querySelector('.world-asset-pin');
    asset.used=true;
    if(pin && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      asset.marker=null;
      pin.parentElement.style.pointerEvents='none';
      pin.classList.add('field-impact',asset.kind);
      const rock=asset.kind==='smash_rock';
      if(asset.kind!=='headbutt_tree'){
        const frames=document.createElement('span');
        frames.className='breaking-frames';
        pin.append(frames);
      }
      for(let i=0;i<(rock?3:7);i++){
        const particle=document.createElement('i');
        particle.style.setProperty('--dx',(i-(rock?1:3))*(rock?20:11)+'px');
        particle.style.setProperty('--dy',(-16-(i%3)*9)+'px');
        particle.style.animationDelay=(150+i*32)+'ms';
        pin.append(particle);
      }
      setTimeout(()=>marker.remove(),1100);
    }
    removeWorldAsset(asset);
  }

  function removeWorldAsset(asset) {
    if (asset.staticId && state.started) {
      if (!Array.isArray(state.clearedTileAssets)) state.clearedTileAssets = [];
      if (state.clearedTileAssets.indexOf(asset.staticId) === -1) {
        state.clearedTileAssets.push(asset.staticId);
        if (state.clearedTileAssets.length > 300) state.clearedTileAssets.shift();
        Storage.save(state);
      }
    }

    const idx = worldAssets.indexOf(asset);
    if (idx !== -1) worldAssets.splice(idx, 1);
    if (asset.marker) asset.marker.remove();
  }

  // Reuse the existing map objects and their depth, visibility and removal lifecycle.
  function refreshInscribedSites(now){
    if(!walker||!map||!state.started||Opening.guided(state))return;
    const inst=Missions.fieldStudy(state);
    const tease=(state.journey?.count===4||(state.journey?.count===5&&state.journey.seconds<180))&&
      !inst&&!state.missions?.completed?.includes(Missions.symbolStudy)&&
      !state.missions?.active?.some(m=>m.id===Missions.symbolStudy);
    let local=false;
    function update(a){
      if(!['smash_rock','dig_patch'].includes(a.kind)||a.linkedEncounter||a.used)return;
      const pin=a.marker?.getElement()?.firstElementChild;
      if(!pin)return;
      const distance=WorldApi.haversineMeters(walker.lat,walker.lon,a.lat,a.lon);
      const faint=tease&&hashTileSeed(a.staticId||a.id)%8===0;
      const marked=inst&&distance<145&&Missions.markSite(inst,a,env);
      if(marked&&distance<110)local=true;
      let ring=pin.querySelector('.ruin-marks');
      if(!marked&&!faint){ring?.remove();return}
      if(!ring){
        ring=document.createElement('span');
        ring.className='ruin-marks';
        ring.setAttribute('aria-hidden','true');
        for(const letter of 'DIG'){
          const img=new Image();
          img.src=Data.getGen5AnimatedUrl(201,false,false,letter);
          img.alt='';
          ring.append(img);
        }
        pin.append(ring);
      }
      ring.classList.toggle('traceable',!!marked);
      ring.style.opacity=marked?'.77':String(.18*Math.max(0,Math.min(1,(distance-12)/23)));
      if(faint&&!state.sawInscriptions&&distance>24&&distance<100){
        const p=map.project([a.lon,a.lat]),canvas=map.getCanvas();
        if(p.x>0&&p.x<canvas.clientWidth&&p.y>0&&p.y<canvas.clientHeight)state.sawInscriptions=true;
      }
    }
    worldAssets.forEach(update);
    // Towns and some other land habitats can lack both kinds of site.
    if(!inst||local||env.onWater||['freshwater','saltwater'].includes(env.biome)||
       encounterScene.active||fieldMoves.active||fishingSession||now<(inst.nextSiteAt||0))return;
    inst.nextSiteAt=now+15000;
    const canDig=state.party.some(mon=>Ecology.getPartnerMoStatus(mon,'dig').unlocked);
    const canSmash=state.party.some(mon=>Ecology.getPartnerMoStatus(mon,'rock_smash').unlocked);
    const rock=canSmash&&(!canDig||inst.progress.fragments%2);
    const a=spawnOneWorldAsset(walker.lat,walker.lon,rock?'smash_rock':'dig_patch');
    if(a){
      (inst.sites??={})[a.id]=true;
      inst.assignedFirst=true;
      inst.lastMiss=false;
      inst.nextSiteAt=now+90000;
      update(a);
      snapshotSurroundings();
      Storage.save(state);
    }
  }

  function recoverInscription(asset){
    if(!Missions.inspectSite(state,asset,true))return;
    asset.marker?.getElement()?.querySelector('.ruin-marks')?.remove();
    const m=state.missions.active.find(m=>m.id===Missions.symbolStudy);
    const n=m.progress.fragments;
    syncPokenavUnreadBadge();
    showToast('Inscribed fragment · '+n+'/6'+(m.stage===0?' · Check The Moving Letters in Missions.':''));
    Storage.save(state);
  }

  async function examineInscription(asset){
    const study=Missions.fieldStudy(state);
    if(!study||study.sites?.[asset.staticId||asset.id]!==true)return false;
    if(!study.traced){
      Missions.inspectSite(state,asset);
      Storage.save(state);
      showToast('Three marks copied! Read them in The Moving Letters in Missions.');
      return true;
    }
    const move=PokeEco.FieldMoves.moves[asset.kind];
    const learner=findPartyLearnerForMove(move.key);
    if(learner&&Ecology.getPartnerMoStatus(learner,move.key).unlocked)return false;
    const ok=await askGame('No one on your team knows '+move.label+'. Borrow the curator’s trowel to lift just the inscribed fragment?',undefined,undefined,'research_trowel');
    if(ok&&study===Missions.fieldStudy(state)&&!asset.used&&worldAssets.includes(asset)){
      SoundFx?.playFieldMove('dig');
      recoverInscription(asset);
    }
    return true;
  }

  function animateWorldAssetsAndPollen(now) {
    if (!GbaAssets) return;
    worldAssets.forEach(function (a) {
      if (!a.marker || !(a.kind==='water_ripple' || a.kind==='rain_puddle' || a.kind==='ocean_wave' || (a.kind==='berry_tree' && a.plantedId))) return;
      const el = a.marker.getElement();
      if (!el) return;
      const img = el.querySelector('.world-asset-img');
      if (!img) return;
      if (a.kind === 'water_ripple') {
        img.src = GbaAssets.getWorldAssetUrl('water_ripple', null, assetAnimFrame);
      } else if (a.kind === 'rain_puddle') {
        img.src = GbaAssets.getWorldAssetUrl('rain_puddle', null, assetAnimFrame % 2);
      } else if (a.kind === 'ocean_wave') {
        img.src = GbaAssets.getWorldAssetUrl('ocean_wave', null, assetAnimFrame % 3);
      } else if (a.kind === 'berry_tree' && a.plantedId) {
        const pb = (state.plantedBerries || []).find(function (p) { return p.id === a.plantedId; });
        if (pb) {
          const st = getPlantedBerryStage(pb, now);
          if (st.subType !== a.subType) {
            a.subType = st.subType;
            img.closest('.berry-plant').outerHTML = buildWorldAssetHtml(a);
          }
        }
      }
    });

    // Animate swirling Sweet Scent Pollen Clouds around Red!
    if (pollenClouds.length) {
      if (now >= sweetScentUntil) {
        clearPollenClouds();
      } else if (walker) {
        const cosLat = Math.max(0.2, Math.cos((walker.lat * Math.PI) / 180));
        pollenClouds.forEach(function (c, idx) {
          const ang = (now / 1400) + (idx * (Math.PI * 2 / pollenClouds.length));
          const radM = 18 + (idx % 2) * 14;
          const pLat = walker.lat + (Math.cos(ang) * radM) / 111320;
          const pLon = walker.lon + (Math.sin(ang) * radM) / (111320 * cosLat);
          c.marker.setLngLat([pLon, pLat]);
          const el = c.marker.getElement();
          const img = el ? el.querySelector('img') : null;
          if (img) img.src = GbaAssets.getWorldAssetUrl('pollen_cloud', null, (assetAnimFrame + idx) % 2);
        });
      }
    }
  }

  function fieldRule(key) {
    return Object.values(PokeEco.FieldMoves.moves).find(m=>m.key===key) ||
      {key,dailyField:key==='flash'?'flashesUsed':'sweetScentsUsed'};
  }
  function findPartyLearnerForMove(moveKey) {
    const daily=ensureTodayDaily(), lead=getLeadPartner();
    if(!daily.fieldUses) {
      daily.fieldUses={};
      if(lead?.uid) {
        const counts=daily.fieldUses[lead.uid]={};
        for(const key of Object.keys(Ecology.PARTNER_MO_FRIENDSHIP)) counts[key]=daily[fieldRule(key).dailyField]||0;
      }
    }
    const available = partnerPickupAnim ? state.party.filter(mon=>mon!==lead)
      : lead&&!state.party.includes(lead)?[...state.party,lead]:state.party;
    return PokeEco.FieldMoves.pick(available,lead,fieldRule(moveKey),daily);
  }

  function playHmCutIn(moveKey, moveLabel, onComplete, userMon=findPartyLearnerForMove(moveKey)) {
    const banner = $('hm-cutin-banner');
    const spr = $('hm-cutin-sprite');
    const txt = $('hm-cutin-text');
    const sp = userMon ? Data.SPECIES_BY_ID[userMon.speciesId] : null;
    const scope = moveKey==='devon_scope'||moveKey==='poke_flute';
    const monName = scope ? state.trainerName||'Trainer' : userMon ? (userMon.nickname || (sp ? sp.name : 'Partner')) : 'Your Pokémon';

    if (!banner || !spr || !txt || (!userMon&&!scope)) {
      if (onComplete) onComplete();
      return;
    }
    if (hmCutInTimerId) return;
    spr.onerror = function () {
      this.onerror = null;
      if(!scope)this.src = Data.getFallbackSpriteUrl(userMon.speciesId,!!userMon.shiny,userMon.form);
    };
    document.body.append(banner);
    spr.alt=scope?moveLabel:monName;
    banner.classList.toggle('flute-cutin',moveKey==='poke_flute');
    spr.src = moveKey==='poke_flute'?'assets/items/poke_flute.png':scope?GbaAssets.getItemIconUrl(moveKey):Data.getGen5AnimatedUrl(userMon.speciesId, !!userMon.shiny, false);
    txt.textContent = monName + (scope?' used the ':' used ') + moveLabel + '!';
    banner.hidden = false;
    banner.style.animation = 'none';
    void banner.offsetWidth;
    banner.style.animation = '';
    if(moveKey==='devon_scope')SoundFx?.playFieldMove(moveKey);
    if (SoundFx && !scope) {
      SoundFx.playFieldMove(moveKey);
      SoundFx.playCry(userMon.speciesId, { delayMs: 200, volume: 0.34, pitchSpread: 0.06 });
    }

    hmCutInTimerId = setTimeout(function () {
      banner.hidden = true;
      hmCutInTimerId = null;
      if (onComplete) onComplete();
    }, matchMedia('(prefers-reduced-motion: reduce)').matches?650:1650);
  }

  function cancelFishingMinigame(msg) {
    if (!fishingSession) return;
    clearTimeout(fishingSession.landing);
    clearTimeout(fishingSession.timer);
    clearInterval(fishingSession.animation);
    if(fishingSession.asset.expiresAt) fishingSession.asset.expiresAt=Math.max(fishingSession.asset.expiresAt,Date.now()+7000);
    if(mapMarker && walker) mapMarker.setLngLat([walker.lon,walker.lat]);
    fishingSession = null;
    redIsFishing = false;
    $('fishing-minigame').hidden = true;
    $('fishing-drop').hidden=true;
    $('fishing-drop').replaceChildren();
    syncUniversalBackButton();
    updateRedSpriteDom(Date.now());
    syncActiveMusicContext();
    if (msg) setFieldLog(msg);
  }

  function fishingPhase(phase, text, button) {
    const session = fishingSession;
    session.phase = phase;
    $('fishing-minigame').dataset.phase = phase;
    $('fishing-status-text').textContent = text;
    $('btn-fishing-reel').textContent = button;
    const toggle=$('switch-hook');
    toggle.hidden=phase!=='ready'||session.fixed||session.recast||session.offer||!state.bag.magnet_hook;
    toggle.textContent=session.magnet?'Regular':'Magnet ×'+(state.bag.magnet_hook||0);
    toggle.setAttribute('aria-pressed',String(!!session.magnet));
    $('add-bait').hidden = session.magnet || phase !== 'ready' || session.fixed || session.offer || !(state.bag.chef_bait>0);
    $('btn-fishing-reel').disabled = false;
    $('btn-fishing-reel').classList.toggle('wide-action',button.length>9);
    const hook=session.magnet?'magnet_hook':'fishing_lure';
    $('fishing-bait').src=GbaAssets.getItemIconUrl(hook);
    $('fishing-stock').textContent = state.bag[hook] || 0;
  }

  function startFishingMinigame(asset, rodId) {
    if (fishingSession || isCatchScreenActive()) return;
    if(!state.opening.fishingTip){
      state.opening.fishingTip=true;Storage.save(state);
      return fieldDialogue({},state.contacts?.fisherman||'Fisherman',['An Excellent cast always brings up a Pokémon or treasure if you reel in on time. Watch the float! When you see the exclamation mark, tap to reel in. Pulled too soon? Cast again with the same hook and bait.'],'Cast',()=>startFishingMinigame(asset,rodId));
    }
    for(const key of ['fish_cast','fish_land','fish_bite','fish_splash','miss'])SoundFx?.primeEffect?.(key);
    faceFishingSpot(asset);
    const session = fishingSession = {
      asset, rodId, water:asset.water || env.biome, surfing:isPlayerOnWaterLive(),
      reduce:matchMedia('(prefers-reduced-motion: reduce)').matches
    };
    redIsFishing = true;
    updateRedSpriteDom(Date.now());
    $('fishing-minigame').classList.toggle('from-surf',session.surfing);
    $('fishing-rod-name').textContent = Data.ITEMS[rodId].name;
    $('fishing-rod').src = GbaAssets.getItemIconUrl(rodId);
    $('fishing-bait').src=GbaAssets.getItemIconUrl('fishing_lure');
    $('fishing-float').src=GbaAssets.getItemIconUrl('poke_ball');
    $('fishing-minigame').hidden = false;
    syncUniversalBackButton();
    const bait=$('add-bait');
    bait.setAttribute('aria-pressed','false');
    const fixed=asset.linkedEncounter||(state.relicanthSurvey&&Missions.canMeetRelicanth(state)&&rodId==='super_rod'&&['beach','saltwater'].includes(session.water));
    session.fixed=!!fixed;
    $('switch-hook').onclick=ev=>{
      ev.stopPropagation();
      if(session.phase!=='ready'||fixed||session.recast||session.offer||!state.bag.magnet_hook)return;
      session.magnet=!session.magnet;
      session.bait=false;
      bait.setAttribute('aria-pressed','false');
      bait.textContent=label();
      fishingPhase('ready',session.magnet?'Magnet Hook · Items only':'Fishing Hook','Cast');
    };
    const label=()=>'Bait ×'+(state.bag.chef_bait||0);
    bait.textContent=label();
    bait.onclick=ev=>{
      ev.stopPropagation();
      if(session.phase!=='ready'||fixed||!state.bag.chef_bait)return;
      session.bait=!session.bait;
      bait.setAttribute('aria-pressed',String(session.bait));
      bait.textContent=session.bait?'Bait ready':label();
      $('fishing-status-text').textContent=session.bait?'One bait per cast. No coins or items. An Excellent cast guarantees a bite.':'';
    };
    fishingPhase('ready','','Cast');
    session.aimAt=performance.now();
    encounterScene.fish(asset);
    syncActiveMusicContext();
    const paint = () => {
      const scale=session.reduce?.58:1-Math.floor((performance.now()-session.aimAt)/40)%43*.02;
      session.accuracy=(1-scale)/.84;
      PokeEco.FieldMoves.paintRing($('cast-ring-inner'),scale,.16);
      if($('fishing-minigame').classList.contains('on-map')) {
        updateRedSpriteDom(Date.now());
        return;
      }
      const frame = session.reduce ? 0 : Math.floor(Date.now()/230)%3;
      const wave = GbaAssets.getWorldAssetUrl('water_ripple',null,frame);
      if ($('fishing-waves').src !== wave) $('fishing-waves').src = wave;
      const elapsed = Date.now() - session.castAt;
      const pose = !session.castAt ? 0 : session.reduce ? 3 : Math.min(3,Math.floor(elapsed/110));
      GbaAssets.drawOfficialRedSprite($('fishing-player'),'up',0,session.surfing?'surf_fish':'fish',
        session.reduce ? 1 : Date.now(),state.gender,pose);
    };
    paint();
    session.animation = setInterval(paint,40);
  }

  function castFishingLine(session) {
    if (session !== fishingSession || session.phase !== 'ready') return;
    if(!state.bag[session.rodId]) return cancelFishingMinigame('Check your rod.');
    if(session.magnet&&!session.recast&&!state.bag.magnet_hook)return cancelFishingMinigame('Out of Magnet Hooks.');
    if (!session.magnet && !session.recast && !(state.bag.fishing_lure>0)) {
      const price=Data.ITEMS.fishing_lure.price;
      if(!session.offer) {
        session.offer=true;
        return fishingPhase('ready','Out of hooks · Wallet ₽'+state.pokedollars,'Buy 1 · ₽'+price);
      }
      const order=Progression.purchase(state,'fishing_lure',1);
      if(!order) {
        showMoneyTip();
        return fishingPhase('ready','You need ₽'+Math.max(0,price-state.pokedollars)+' more.','Buy 1 · ₽'+price);
      }
      session.offer=false;
      Storage.save(state);
      renderProfileUI();
      return fishingPhase('ready','One hook added!','Cast');
    }
    session.castQuality=session.accuracy || 0;
    session.bait=!!session.bait && state.bag.chef_bait>0;
    if(session.bait)state.bag.chef_bait--;

    // A ripple is reserved from the tap through cancellation or retrieval.
    session.castAt = Date.now();
    session.ignoreUntil=performance.now()+350;
    const size=1-session.castQuality*.84;
    const grade=throwGrade(size);
    // A retry uses the same hook. Award cast credit at most once per grade threshold.
    if(!session.recast)state.bag[session.magnet?'magnet_hook':'fishing_lure']--;
    if(grade==='EXCELLENT!'&&!session.excellentCredit){
      Journey.record(state,'excellentCast');session.excellentCredit=true;
    }
    if((grade==='EXCELLENT!'||grade==='GREAT!')&&!session.greatCredit){
      Journey.record(state,'great');session.greatCredit=true;
    }
    if(grade)impactText(grade,null,true);
    fishingPhase('waiting','Watch for the !','Wait');
    encounterScene.cast();
    Storage.save(state);
    syncFieldMoveControls();
    SoundFx?.playFieldMove('fish_cast');
    session.landing=setTimeout(()=>{
      if(fishingSession===session&&session.phase==='waiting')SoundFx?.playFieldMove('fish_land');
    },session.reduce?0:605);
    const pattern=Ecology.fishingPattern(session.rodId,session.castQuality,session.reduce);
    let nibbles = Ecology.fishingNibbles(session.reduce);
    function after(ms, fn) {
      session.timer = setTimeout(() => {
        if (fishingSession === session) fn();
      },ms);
    }
    function tug() {
      if (nibbles-- > 0) {
        fishingPhase('nibble','Just a nibble…','Wait');
        after(430, () => {
          fishingPhase('waiting','Watch the float…','Wait');
          after(650 + Math.random()*800, tug);
        });
        return;
      }
      // Decide once, on the true bite. Neither the second pull nor reeling rerolls the catch.
      if(!session.outcome){
        const {asset,rodId}=session;
        session.relic=state.relicanthSurvey&&Missions.canMeetRelicanth(state)&&!asset.linkedEncounter&&rodId==='super_rod'&&['beach','saltwater'].includes(session.water);
        session.outcome=asset.linkedEncounter?{encounter:asset.linkedEncounter}:session.relic
          ? {encounter:Ecology.createSpecialEncounter(369,env,'A living fossil!')}
          : session.magnet?PokeEco.Discoveries.magnet(session.castQuality)
          : Ecology.rollFishingOutcome(rodId,{...env,biome:session.water,chefBait:session.bait,lockRelicanth:!Missions.canMeetRelicanth(state)},session.castQuality);
      }
      $('fishing-minigame').dataset.strong=String(!!session.outcome.encounter);
      if(pattern.double&&!session.hooked){
        session.pullAgain=()=>{
          clearTimeout(session.timer);session.pullAgain=null;session.hooked=true;
          session.ignoreUntil=performance.now()+350;
          fishingPhase('waiting','Hooked! Wait for the next !','Wait');
          after(850+Math.random()*850,tug);
        };
      }
      fishingPhase('bite',session.hooked?'Now! Reel it in!':session.pullAgain?'Strong bite! Tap to hook!':'A bite! Tap anywhere!',session.pullAgain?'Hook!':'Reel in!');
      SoundFx?.playFieldMove('fish_bite');
      after(pattern.windowMs, () => {
        SoundFx?.playFieldMove('fish_miss');
        removeWorldAsset(session.asset);
        cancelFishingMinigame('It slipped off the hook!');
        showToast('It slipped off the hook!');
        if(!state.fishMissAdvice&&state.contacts?.fisherman){
          state.fishMissAdvice=true;
          Progression.addMessage(state,'fish_advice',state.contacts.fisherman,'That was close!','I saw that one slip away! Wait for the ! above the float, then tap quickly. Sometimes you’ll need to hook it first and wait for a second !',{contact:'fisherman'});
          Storage.save(state);syncPokenavUnreadBadge();
        }
      });
    }
    after(1450 + Math.random()*1250, tug);
  }

  const waterBurst='<div class="wild-spawn-leaves" aria-hidden="true">'+
    [1,2,3,4,5].map(i=>'<span class="spawn-leaf is-water lf-'+i+'"></span>').join('')+'</div>';
  function splashOnArrival(enc){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    encounterScene.whenFramed(()=>{
      if(enc!==activeEncounter || activeBattle || $('encounter-box').hidden)return;
      const pin=$('enc-wild-center');
      pin.querySelectorAll('.hook-splash').forEach(node=>node.remove());
      pin.insertAdjacentHTML('beforeend',waterBurst);
      const burst=pin.lastElementChild;
      burst.classList.add('hook-splash','splash-back');
      const front=burst.cloneNode(false);
      front.classList.remove('splash-back');
      front.append(burst.children[1],burst.children[3]);
      pin.append(front);
      const ring=document.createElement('img');
      ring.src=GbaAssets.getWorldAssetUrl('water_ripple',null,1);
      ring.alt='';
      burst.append(ring);
      ring.animate([{transform:'translate(-50%,-50%) scale(.3)',opacity:1},
        {transform:'translate(-50%,-50%) scale(1.5)',opacity:0}],620);
      setTimeout(()=>{burst.remove();front.remove()},950);
    });
  }
  function splashAt(asset){
    if(!map||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const marker=createGlMarker(asset.lat,asset.lon,'<img width="68" alt="" src="'+GbaAssets.getWorldAssetUrl('water_ripple',null,1)+'">',{flat:true,zIndex:99});
    marker.getElement().firstElementChild.animate([{scale:'.35'},{scale:'1.6',opacity:0}],500);
    setTimeout(()=>marker.remove(),510);
  }
  function showFishingDrop(session,reward) {
    // The catch is credited synchronously. This pause only holds the camera for the reveal.
    clearTimeout(session.timer);
    fishingPhase('reward',reward.text||'You reeled something in!','Done');
    const drop=$('fishing-drop'),item=reward.item||reward.treasure;
    drop.replaceChildren();
    drop.className=reward.type;
    if(item){
      const img=new Image();
      img.alt=item.name;
      const icon=GbaAssets.getItemIconUrl(item.id);
      if(icon){img.src=icon;drop.append(img);}
      else drop.textContent=item.name;
    }else drop.textContent='+'+reward.coins.toLocaleString()+'₽';
    drop.hidden=false;
    SoundFx?.playFieldMove('fish_reward');
    session.timer=setTimeout(()=>{if(fishingSession===session)cancelFishingMinigame()},1250);
  }
  function handleFishingReelClick() {
    const session = fishingSession;
    if (!session) return;
    if(session.phase==='waiting'||session.phase==='nibble'){
      if(performance.now()<session.ignoreUntil)return;
      session.outcome=null;
      session.recast=true;
      clearTimeout(session.landing);
      clearTimeout(session.timer);
      session.pullAgain=null;
      session.hooked=false;
      session.castAt=0;
      session.aimAt=performance.now();
      if(session.bait){
        state.bag.chef_bait++;
        Storage.save(state);
      }
      SoundFx?.playFieldMove('fish_miss');
      return fishingPhase('ready',session.bait?'Too soon! Hook and bait saved.':'Too soon! Use the same hook.','Recast');
    }
    if(session.phase==='reward')return cancelFishingMinigame();
    if(session.phase!=='bite')return;
    if(session.pullAgain)return session.pullAgain();
    const {asset,rodId,relic,outcome:res}=session;
    clearTimeout(session.landing);
    if(res.encounter||['item','coins','treasure'].includes(res.type))SoundFx?.playFieldMove('fish_splash');
    if(['item','coins','treasure'].includes(res.type))showFishingDrop(session,res);
    else cancelFishingMinigame();
    removeWorldAsset(asset);
    if(relic && res.encounter) {state.relicanthSurvey=false; Storage.save(state);}
    if(res.encounter){
      const prior=state.stats.hooked??Object.values(state.rodLog||{}).reduce((n,r)=>n+(r.landed||0),0);
      state.stats.hooked=prior+1;
      recent().fish=Date.now();
      res.encounter.fromFishing=true;
      Missions.recordEvent(state,'land_fish',{speciesId:res.encounter.speciesId});
    }
    Progression.rodPractice(state,!!res.encounter,session.castQuality);
    if(res.encounter)Journey.record(state,'hook');
    Storage.save(state);
    if(res.encounter||res.type!=='nothing')splashAt(asset);
    if(res.encounter||res.type!=='nothing')Journey.record(state,'field',{id:asset.id});
    if (res.type === 'nothing') {
      if (SoundFx) SoundFx.playFieldMove('fish_miss');
      res.text = 'The hook came up empty!';
      showToast(res.text);
      setStatus(res.text);
    } else if (res.type === 'coins') {
      state.pokedollars += res.coins;
      Storage.save(state);
      renderProfileUI();
      showToast(res.text);
      setStatus(res.text);
    } else if (res.type === 'item' && res.item) {
      state.bag[res.item.id] = (state.bag[res.item.id] || 0) + (res.qty || 1);
      Storage.save(state);
      renderProfileUI();
      syncFieldMoveControls();
      showToast(res.text, null, res.item.id);
      setStatus(res.text);
    } else if (res.type === 'treasure' && res.treasure) {
      state.treasures[res.treasure.id] = (state.treasures[res.treasure.id] || 0) + 1;
      Storage.save(state);
      renderProfileUI();
      if (activeTab === 'mart') renderMart();
      showToast(res.text, null, res.treasure.id);
      setStatus(res.text);
    } else if (res.encounter) {
      if(res.encounter.speciesId===79&&Math.random()<.25){
        const pt=findEnvironmentPoint(asset.lat,asset.lon,true,3,12);
        if(pt)spawnWildOnMap(false,null,{...pt,speciesId:90,reason:'Following Slowpoke'});
      }
      res.encounter.origin = {lat:asset.lat,lon:asset.lon,fromFishing:true};
      startSpecialEncounter(res.encounter, 'Reeled in with ' + Data.ITEMS[rodId].name + ' (' + (state.bag.fishing_lure || 0) + ' hooks left)!', null);
      splashOnArrival(res.encounter);
    }
  }

  // Nighttime & Foggy Partner MO "Flash": 5 minutes duration, 2-hour cooldown (Dev button activates instantly!)
  function handleFieldFlash(devInstant) {
    const partner=findPartyLearnerForMove('flash');
    if (!devInstant) {
      if (!state.started) {
        setFieldLog('Create your Trainer Profile first to use Flash!');
        return;
      }
      if (!isFlashAllowedNow()) {
        setFieldLog('Flash can only be used at Nighttime or during Foggy weather.');
        return;
      }
      if (!partner || !PokeEco.FieldMoves.remaining(partner,fieldRule('flash'),ensureTodayDaily()))
        return setFieldLog('You need a rested Pokémon that knows Flash.');
      const mo = Ecology.getPartnerMoStatus(partner, 'flash');
      if (!mo.unlocked) {
        setFieldLog(mo.reason);
        return;
      }
      const now = Date.now();
      if (now < (state.flashCooldownUntil || 0)) {
        const mins = Math.max(1, Math.ceil((state.flashCooldownUntil - now) / 60000));
        const pSpF = partner ? Data.SPECIES_BY_ID[partner.speciesId] : null;
        const pNameF = (partner && (partner.nickname || (pSpF && pSpF.name))) || 'Your Pokémon';
        setFieldLog(pNameF + ' is tired from using Flash — try again in ' + mins + ' min!');
        return;
      }
      PokeEco.FieldMoves.spend(partner,fieldRule('flash'),ensureTodayDaily());
      state.flashCooldownUntil = now + 2 * 3600000;
      Storage.save(state);
    } else if (!isFlashAllowedNow()) {
      // Dev button switches to night briefly so the 3D Flash halo is immediately visible!
      env.time = 'night';
      if ($('ctrl-time')) $('ctrl-time').value = 'night';
    }
    playHmCutIn('flash', 'Flash', function () {
      const nowFl = Date.now();
      flashUntil = nowFl + 5 * 60 * 1000; // 5-minute warm 78m 3D light gradient!
      env.flashActive = true;
      recomputeAndRender();
      updateMapOverlayGeoJson();

      // Flash instantly wakes every sleeping wild Pokémon within 112m — Abra teleports out, and aggressive species/natures charge!
      let wokeCount = 0;
      let aggroNames = [];
      if (walker) {
        mapSpawns.forEach(function (s) {
          if (s.moveState !== 'sleeping' || s.encounter?.speciesId === 143) return;
          const d = WorldApi.haversineMeters(walker.lat, walker.lon, s.lat, s.lon);
          if (d <= 112) {
            wokeCount++;
            if (s.encounter && s.encounter.speciesId === 63) {
              teleportWildAbraOut(s, 'The bright Flash woke Abra — it used Teleport and vanished!');
              return;
            }
            const natureName = s.encounter && s.encounter.nature ? s.encounter.nature.name : '';
            const goesAggro = !(nowFl < state.repelUntil) && Ecology.shouldWakeUpAggressive(s.encounter && s.encounter.species, natureName, true);
            s.animStartedAt = nowFl;
            if (goesAggro) {
              s.isTerritorial = true;
              s.moveState = 'chasing';
              aggroNames.push(s.encounter.species.name);
            } else {
              s.moveState = 'idle';
              s.phaseUntil = nowFl + 6000;
            }
            if (SoundFx && s.encounter) {
              SoundFx.playCry(s.encounter.speciesId, { delayMs: wokeCount * 160, volume: 0.32, pitchSpread: 0.08 });
            }
          }
        });
      }

      // Phase 3: Flush out any Ghost Pokémon hiding inside nearby Shadow Wisps!
      let flushedGhosts = [];
      if (walker) {
        const shadowHits = worldAssets.filter(function (a) {
          return a && a.kind === 'shadow_hide' && WorldApi.haversineMeters(walker.lat, walker.lon, a.lat, a.lon) <= 112;
        });
        shadowHits.forEach(function (a) {
          removeWorldAsset(a);
          if (a.linkedEncounter && a.linkedEncounter.species) {
            flushedGhosts.push(a.linkedEncounter.species.name);
            fieldOpponent(a.linkedEncounter, a, partner);
          }
        });
      }

    for(let i=0;i<3;i++)fieldOpponent(null,null,partner);


      updateSpriteDepthSorting();
      let flMsg = 'Flash lit up an expanded 112m radius around you for 5 min! More wild Pokémon are emerging around the glow!';
      if (flushedGhosts.length) {
        flMsg = 'Flash pierced the shadows and flushed out ' + flushedGhosts.join(', ') + '!';
      } else if (aggroNames.length) {
        flMsg = 'The bright Flash startled ' + aggroNames.join(', ') + ' awake — they look furious and are charging at you!';
      } else if (wokeCount > 0) {
        flMsg = 'The bright Flash expanded your visibility radius and instantly woke up ' + wokeCount + ' sleeping Pokémon nearby!';
      }
      setFieldLog(flMsg);
    },partner);
  }

  function useFieldObject(asset, automatic, requested=false) {
    const move = PokeEco.FieldMoves.moves[asset.kind];
    if (automatic && partnerPickupAnim) return;
    const partner = automatic ? getLeadPartner() : findPartyLearnerForMove(move.key);
    if(!partner) return setFieldLog('Bring a Pokémon that can use '+move.label+'.');
    const free=automatic&&!requested&&(partner.friendship||0)>=255;
    const reason = PokeEco.FieldMoves.check(move,partner,ensureTodayDaily(),env,free);
    if (reason) return setFieldLog(reason);
    if(!automatic&&!state.opening.hmTip){
      state.opening.hmTip=true;Storage.save(state);
      return fieldDialogue({},'Professor Oak',['Your Pokémon can clear obstacles with field moves. Tap the obstacle a few times to see what’s hiding there!'],'Try it',()=>useFieldObject(asset,false));
    }
    function finish() {
      const daily = ensureTodayDaily();
      if (asset.used || !worldAssets.includes(asset) || (!state.party.includes(partner)&&partner!==getLeadPartner()) ||
          PokeEco.FieldMoves.check(move,partner,daily,env,free)) return;
      if(move.key==='cut'||move.key==='rock_smash')recent()[move.key==='cut'?'cut':'smash']=Date.now();
      const study=Missions.fieldStudy(state);
      const result = PokeEco.FieldMoves.resolve(asset,state,daily,env,lastTableResult,mimicBush,partner,free);
      if(study&&result)recoverInscription(asset);
      Journey.record(state,'field',{id:asset.id});
      if(move.key==='rock_smash')Journey.record(state,'smash');
      if(move.key==='dig')Journey.record(state,'dig');
      if (partnerAbilityTarget?.asset === asset) partnerAbilityTarget = null;
      if (result.encounter) {
        const enc=result.encounter;
        enc.leadUid=partner.uid;
        if(automatic){startSpecialEncounter(result.encounter, move.label + ' revealed ' + result.encounter.species.name + '!', partner, asset);}
        else{
          enc.origin={lat:asset.lat,lon:asset.lon};
          enc.fieldSource=move.key;
          enc.fieldMove=true;
          result.capture=()=>startSpecialEncounter(enc,move.label+' revealed '+enc.species.name+'!');
        }
      } else if (result.text) {
        setStatus(result.text);
        showToast(result.text,null,result.item?.id || result.treasure?.id);
      }
      if (automatic && ['cut','rock_smash'].includes(move.key)) animateFieldObject(asset);
      else removeWorldAsset(asset);
      if (!asset.staticId) Storage.save(state);
      renderProfileUI();
      syncFieldMoveControls();
      return result;
    }
    if (automatic) {
      // Automatic partner work stays in the field and cannot seize the camera.
      const result=finish();
      if (result) SoundFx?.playFieldMove(move.key);
      return result;
    } else if (!fieldMoves.begin(asset,partner,env.biome,finish)) {
      setFieldLog('Wait for the map to finish loading, then try again.');
    } else {
      // A manual attempt takes priority even when the player later backs out.
      asset.partnerAutoMoRolled = true;
    }
  }

  async function interactWithWorldAsset(asset, automatic = false) {
    if (fishingSession || isCatchScreenActive() || asset.used || hmCutInTimerId) return;
    if (!state.started) {
      setFieldLog('Create your Trainer Profile first to use Field Moves & collect items!');
      setStatus('Create your Trainer Profile first to use Field Moves.');
      return;
    }

    if (asset.kind === 'shadow_hide') {
      setFieldLog('An eerie shadow is pulsing here! Use Flash (Night or Fog) to flush out the hiding Ghost Pokémon!');
      return;
    }

    if(!automatic&&['smash_rock','dig_patch'].includes(asset.kind)&&await examineInscription(asset))return;
    if (PokeEco.FieldMoves.moves[asset.kind]) return useFieldObject(asset,automatic);

    if (asset.kind === 'water_ripple') {
      // Placement already validated the water. Tile clipping or a zoom
      // change must not invalidate a visible ripple at interaction time.
      faceFishingSpot(asset);
      updateRedSpriteDom(Date.now());
      const rodId = equippedRod();
      if (!rodId) {
        const tip='Catch a wild Water type, then beat the Fisherman to earn a rod.';
        setFieldLog(tip);
        showToast(tip);
        return;
      }
      startFishingMinigame(asset, rodId);
      return;
    }

    if (asset.kind === 'item_ball') {
      removeWorldAsset(asset);
      // 4% rare Ambush Camouflage: Voltorb (82%) or Electrode (18%)!
      if (asset.subType!=='meteorite_fragment'&&Math.random() < 0.04) {
        const ambushId = Math.random() < 0.18 ? 101 : 100;
        const enc = Ecology.createSpecialEncounter(ambushId, env, 'Disguised as an Overworld Poké Ball!');
        if (enc) {
          startSpecialEncounter(enc, 'Whoa! That Poké Ball moved — it was a camouflaged ' + enc.species.name + '!', null);
          return;
        }
      }
      awardFieldBall(asset);
      return;
    }

    if (asset.kind === 'berry_tree') {
      collectFieldBerries(asset);
    }
  }

  function awardFieldBall(asset) {
      const found=fieldFind(asset);
      let msg = '';
      let icoId = null;
      if (found.kind === 'coins') {
        state.pokedollars += found.coins;
        msg = 'Found ₽' + found.coins.toLocaleString() + '!';
      } else {
        state.bag[found.item.id] = (state.bag[found.item.id] || 0) + found.qty;
        msg = 'Found ' + found.qty + '× ' + found.item.name + '!';
        icoId = found.item.id;
      }
      Storage.save(state);
      renderProfileUI();
      syncFieldMoveControls();
      if (activeTab === 'mart') renderMart();
      SoundFx?.playFieldMove('item_pickup');
      showToast(msg, null, icoId);
      setStatus(msg);
      return msg;
  }

  function collectFieldBerries(asset, byPartner=false) {
    if(asset.used || !['pinap_berry','razz_berry'].includes(asset.subType)) return;
    asset.used=true;
    Journey.record(state,'harvest');Journey.record(state,'field',{id:asset.id});
    recent().harvest=Date.now();
    PokeEco.FieldJobs.record(state,'harvest');
    const id=asset.subType, qty=2+Math.floor(Math.random()*2);
    if (!byPartner) state.bag[id]=(state.bag[id]||0)+qty;
    const marker=asset.marker;
    const img=marker?.getElement?.()?.querySelector('.berry-plant img');
    if(img && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      asset.marker=null;
      img.classList.add('harvested');
      setTimeout(()=>marker.remove(),520);
    }
    removeWorldAsset(asset);
    Storage.save(state);
    renderProfileUI();
    syncFieldMoveControls();

    const msg=qty+' '+Data.ITEMS[id].name.replace(/Berry$/,'Berries')+' collected!';
    if (byPartner) {
      beginPartnerGift({phase:'returning',delivery:{message:msg,icon:id,berries:true,qty}});
      return;
    }
    SoundFx?.playFieldMove('berry_pick');
    setFieldLog(msg);
    setStatus(msg);
  }



  function bearingToCompass(lat1, lon1, lat2, lon2) {
    const cosLat = Math.max(0.2, Math.cos((lat1 * Math.PI) / 180));
    const dy = lat2 - lat1;
    const dx = (lon2 - lon1) * cosLat;
    const deg = ((Math.atan2(dx, dy) * 180 / Math.PI) + 360) % 360;
    const dirs = ['North', 'North-East', 'East', 'South-East', 'South', 'South-West', 'West', 'North-West'];
    return dirs[Math.round(deg / 45) % 8];
  }

  function handleItemfinder() {
    if (!walker || !map) return;
    if (!state.started) {
      setFieldLog('Create your Trainer Profile first to use the Itemfinder!');
      return;
    }

    // Visual GBA Itemfinder radar pulse around Red (native GeoJSON circle on the 3D ground!)
    itemfinderRingCoords = makeGeoCircleCoords(walker.lat, walker.lon, 26, 36);
    updateMapOverlayGeoJson();
    setTimeout(function () {
      itemfinderRingCoords = null;
      updateMapOverlayGeoJson();
    }, 1800);

    const hidden = Ecology.getHiddenItemForCell(walker.lat, walker.lon);
    if ((state.foundHiddenCells || []).indexOf(hidden.cellKey) !== -1) {
      const msg = 'Itemfinder: No reaction in this 150m sector — you already found this week\'s hidden item here! Walk to a new sector.';
      setFieldLog(msg);
      setStatus(msg);
      return;
    }

    const distM = Math.round(WorldApi.haversineMeters(walker.lat, walker.lon, hidden.lat, hidden.lon));
    if (distM <= 24) {
      state.foundHiddenCells.push(hidden.cellKey);
      let rewardText = '';
      if (hidden.reward.kind === 'treasure') {
        state.treasures[hidden.reward.treasure.id] = (state.treasures[hidden.reward.treasure.id] || 0) + 1;
        state.pokedollars += hidden.reward.coins || 0;
        rewardText = hidden.reward.treasure.name + ' + ₽' + (hidden.reward.coins || 0);
      } else {
        state.bag[hidden.reward.item.id] = (state.bag[hidden.reward.item.id] || 0) + hidden.reward.qty;
        rewardText = hidden.reward.qty + '× ' + hidden.reward.item.name;
      }
      Storage.save(state);
      renderProfileUI();
      syncFieldMoveControls();
      if (activeTab === 'mart') renderMart();
      const msg = 'Itemfinder BINGO! Found hidden ' + rewardText + ' right under your feet!';
      setFieldLog(msg);
      setStatus(msg);
      return;
    }

    const dir = bearingToCompass(walker.lat, walker.lon, hidden.lat, hidden.lon);
    const strength = distM <= 45 ? 'reacting STRONGLY' : distM <= 85 ? 'pinging steadily' : 'detecting a faint signal';
    const msg = 'Itemfinder is ' + strength + '! Hidden item ~' + distM + 'm to the ' + dir + ' (walk within 24m and ping again).';
    setFieldLog(msg);
    setStatus(msg);
  }

  // --- Native MapLibre GL JS 3D Perspective Map Engine ---
  function createGlMarker(lat, lon, htmlStr, opts) {
    const o = opts || {};
    const el = document.createElement('div');
    el.innerHTML = htmlStr;
    el.style.zIndex = String(o.zIndex || 20);
    if (typeof o.onClick === 'function') {
      el.addEventListener('click', function (ev) {
        ev.stopPropagation();
        o.onClick(ev);
      });
    }
    const isFlat = !!o.flat;
    return new global.maplibregl.Marker({
      element: el,
      anchor: isFlat ? 'center' : 'bottom',
      pitchAlignment: isFlat&&!o.projectRipple ? 'map' : 'viewport',
      rotationAlignment: isFlat&&!o.projectRipple ? 'map' : 'viewport',
      occludedOpacity: 1 // Prevents MapLibre 3D Terrain from making sprites semi-transparent!
    }).setLngLat([lon, lat]).addTo(map);
  }

  // Traveling Nurse Joy NPCs (official pret/pokefirered sprite — VERY rare: max 1–2×/day with 3-hour gap, strictly on dry land!)

  function partyWipedOut() {
    return state.party.length > 0 && state.party.every(mon => mon.hp === 0);
  }

  function spawnTravelingNurseJoy(isManual) {
    if (!map || !walker) return;
    const today = Storage.getTodayKey();
    const now = Date.now();
    if (state.nurseVisitDate !== today) {
      state.nurseVisitDate = today;
      state.nurseVisitsToday = 0;
    }
    if (!isManual && partyWipedOut()) {
      if (pokeCenterMarkers.some(pc => pc.data.kind === 'nurse_joy' && !pc.data.helped)) return;
    } else if (!isManual) {
      if ((state.nurseVisitsToday || 0) >= 2) return;
      if (now - (state.lastNurseSpawnAt || 0) < 3 * 3600000) return; // At least 3 hours between natural Nurse Joy sightings!
      if (pokeCenterMarkers.length >= 1) return;
    }

    const pt = npcLandPoint(26,64);
    if (!pt) {
      if (isManual) showToast('No open dry ground nearby for a nurse — move onto land first!');
      return;
    }
    state.lastNurseSpawnAt = now;
    Storage.save(state);
    const npcData = {
      id: 'nurse_' + Date.now(),
      kind: 'nurse_joy',
      spriteKey: 'nurse',
      name: travelerName('nurse_joy'),
      lat: pt.lat,
      lon: pt.lon,
      helped: false
    };
    mountVisitor(npcData);
    // One roll per visit. Leave the normal local population and limits intact.
    if (Math.random() < .01) {
      const spot = findEnvironmentPoint(pt.lat,pt.lon,false,5,9);
      if (spot) spawnWildOnMap(false,null,{speciesId:113,lat:spot.lat,lon:spot.lon,reason:'Visiting Nurse Joy'});
    }
    if (isManual) showToast(npcData.name + ' is nearby. Stop for healing.', 'partner');
  }

  // The initial introduction is scripted. Later field visits follow all five restorations.
  function spawnTravelingFossilManiac(isManual) {
    if (!map || !walker) return;
    if(!isManual&&!PokeEco.FieldJobs.fossilVisitor(state))return;
    if(nearbyContact('fossil_maniac'))return;
    const pt = npcLandPoint(28,66);
    if (!pt) {
      if (isManual) showToast('No open dry ground nearby for the Fossil Maniac — move onto land first!');
      return;
    }

    const npcData = {
      id: 'fossil_' + Date.now(),
      kind: 'fossil_maniac',
      spriteKey: 'fossil_maniac',
      name: travelerName('fossil_maniac'),
      lat: pt.lat,
      lon: pt.lon,
      revived: false
    };
    mountVisitor(npcData);
    if (isManual) showToast('The Traveling Fossil Maniac appeared nearby! Click him to revive an ancient Fossil.', 'partner');
  }

  PokeEco.restoreResearchFossil=()=>{
    if(!PokeEco.FieldJobs.researchFossils(state).length)return;
    closeDrawers();
    openFossilManiacModal({name:state.contacts.fossil_maniac,remote:true});
  };
  function openFossilManiacModal(npc) {
    activeFossilNpc = npc;
    const modal = $('fossil-modal');
    queueMicrotask(()=>{if(modal&&!modal.hidden)focusNpc(npc,modal)});
    if (npc?.name) $('fossil-modal-title').textContent = npc.name;
    const body = $('fossil-modal-body');
    const grid = $('fossil-choice-grid');
    if (!modal || !body || !grid) return;

    const totalFossils = Data.FOSSILS.reduce((sum,item)=>sum+(state.bag[item.id] || 0),0);

    body.innerHTML =
      (totalFossils > 0
        ? 'Choose <strong>one fossil</strong> to restore this visit. I can help with another next time we meet.'
        : escapeHtml(state.fieldJobs?.fossil_maniac?.detail || 'No fossils in your Bag yet.'));

    grid.innerHTML = '';
    if(npc.remote)body.textContent='Choose a specimen for the lab. I’ll send your Pokémon back as soon as it’s ready.';
    const job=!npc.remote&&PokeEco.FieldJobs.fossilStudy(state);
    if(job){
      if(!totalFossils)body.textContent='';
      const notes=document.createElement('p');
      notes.textContent=job.ready?'Thank you! Collect your research reward in Missions.':
        job.available.length?'I can examine one of these Pokémon. You’ll keep it with you.':
        'I’m still looking for '+job.missing.map(id=>Data.SPECIES_BY_ID[id].name).join(', ')+'. Bring one along next time!';
      body.append(notes);
      if(!job.ready)for(const id of job.available){
        const btn=document.createElement('button');
        btn.type='button';btn.className='primary-btn';
        btn.textContent='Show '+Data.SPECIES_BY_ID[id].name;
        btn.onclick=()=>{
          if(modal.hidden||activeFossilNpc!==npc||!PokeEco.FieldJobs.showAncient(state,id))return;
          Storage.save(state);syncPokenavUnreadBadge();queueMissionProgress(state);
          openFossilManiacModal(npc);
        };
        grid.append(btn);
      }
    }
    Data.FOSSILS.forEach(function (it) {
      if(npc.remote&&!PokeEco.FieldJobs.researchFossils(state).includes(it))return;
      const fid = it.id;
      const qty = (state.bag && state.bag[fid]) || 0;
      if(!qty&&(totalFossils||job))return;
      const card = document.createElement('div');
      card.className = 'fossil-choice-card' + (qty <= 0 ? ' is-empty' : '');
      card.innerHTML = fossilDetails(it,qty);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = qty > 0 ? 'primary-btn' : '';
      btn.textContent = qty > 0 ? 'Revive' : 'None owned';
      btn.disabled = !state.started || qty <= 0 || !!npc.revived;
      btn.addEventListener('click', function () { handleReviveFossil(fid); });
      card.appendChild(btn);
      grid.appendChild(card);
    });

    modal.hidden = false;
  }

  async function handleReviveFossil(fossilId) {
    if (!state.started || !activeFossilNpc || activeFossilNpc.revived) return;
    const it = Data.ITEMS[fossilId];
    if (!it || !it.revivesTo || (state.bag[fossilId] || 0) <= 0) return;

    const visitor=activeFossilNpc,owner=state;
    if(!await askGame('Restore one '+it.name+'?'+(visitor.remote?'':' I can restore one specimen per visit.')))return;
    if(visitor.remote&&!PokeEco.FieldJobs.researchFossils(state).includes(it))return;
    if(owner!==state||visitor!==activeFossilNpc||visitor.revived||!(state.bag[fossilId]>0))return;
    const mon = Ecology.createRevivedFossilPokemon(it.revivesTo, env);
    if (!mon) return;
    state.bag[fossilId] -= 1;
    activeFossilNpc.revived = true;
    state.fossilVisits?.shift();
    const sp = Data.SPECIES_BY_ID[mon.speciesId];
    const dest = Storage.addCaughtPokemon(state, mon);
    Storage.recordDex(state, mon.speciesId, { caught: true, shiny: mon.shiny, heightMeters: mon.heightMeters });
    state.stats.totalCatches = (state.stats.totalCatches || 0) + 1;
    if (mon.shiny) state.stats.shinyCatches = (state.stats.shinyCatches || 0) + 1;
    Storage.save(state);

    if (SoundFx) {
      SoundFx.playFossilRevive();
      SoundFx.playCry(mon.speciesId, { delayMs: 650, volume: 0.44, pitchSpread: 0.05 });
    }

    const npcId = activeFossilNpc.id;
    activeFossilNpc = null;
    if ($('fossil-modal')) $('fossil-modal').hidden = true;
    if(!visitor.remote)departVisitor(npcId);
    renderProfileUI();
    if (activeTab === 'storage' || activeTab === 'bag') renderStorage();
    showToast(
      'Success!! The Fossil Maniac revived your ' + it.name + ' into a Lv.' + mon.level + ' ' + (mon.shiny ? '★ SHINY ' : '') + sp.name + ' (' + dest + ')!'+(visitor.remote?'':' He packed up his gear and headed onward.'),
      'partner',
      fossilId
    );
  }

  function fadeDeparture(marker,seconds) {
    const el=marker?.getElement();
    if (el) {
      el.style.pointerEvents='none';
      // MapLibre owns marker opacity. Fade a child independently of distance sorting.
      const pin=el.firstElementChild;
      if(pin)pin.style.setProperty('--leaving',String(Math.max(0,Math.min(1,(1.05-seconds)/.85))));
    }
    return seconds>=1.05;
  }

  function departVisitor(id) {
    const data=pokeCenterMarkers.find(pc=>pc.id===id)?.data;
    if(!data || !walker) return removeNurseNpc(id);
    data.leaving=true;
    scheduleSpawnSave();
    data.lookAtPlayer=false;
    data.exitHeading=Math.atan2((data.lon-walker.lon)*Math.cos(data.lat*Math.PI/180),data.lat-walker.lat);
    data.exitTime=0;
  }
  function walkVisit(n,marker,dt){
    if(!walker||!marker)return;
    const el=marker.getElement(),sprite=el.querySelector('.trainer-npc-sprite,canvas');
    if(!n.visitWalk){
      el.style.visibility='';
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        el.firstElementChild?.animate([{opacity:0},{opacity:1}],550);
    }
    n.visitWalk+=dt;
    const cos=Math.max(.1,Math.cos(walker.lat*Math.PI/180));
    const angle=Math.atan2((walker.lon-n.lon)*cos,walker.lat-n.lat);
    const dist=WorldApi.haversineMeters(walker.lat,walker.lon,n.lat,n.lon);
    const step=Math.min(dist-8,Math.max(11,dist*.7)*dt);
    const lat=n.lat+Math.cos(angle)*step/111320;
    const lon=n.lon+Math.sin(angle)*step/(111320*cos);
    const water=npcWater({lat,lon});
    const stop=step<.1 || n.visitWalk>8 || water!==swimmingTrainer(n);
    if(!stop){n.lat=lat;n.lon=lon;marker.setLngLat([lon,lat]);}
    n.facingRad=angle;
    if(n.team){
      n.state='idle';
      renderTrainerFrame(sprite,headingRadToDir4(worldHeadingToScreenHeading(n.lat,n.lon,angle)),
        stop?0:1+Math.floor(n.visitWalk*7)%2);
    }else{
      paintVisitor(n,sprite,n.spriteKey);
      if(sprite)sprite.style.translate=stop?'':('0 '+Math.round(-3*Math.abs(Math.sin(n.visitWalk*13)))+'px');
    }
    if(stop){
      delete n.visitWalk;scheduleSpawnSave();
      if(n.missionVisit){
        delete n.missionVisit;
        if(!isAnyUiOverlayOpen()&&n.gym?.id===Journey.currentMatch(state)?.id)openTrainerChallengeModal(n);
      }
    }
    updateSpriteDepthSorting();
  }
  function tickDepartures(dt) {
    for(const {id,marker,data:n} of [...pokeCenterMarkers]) {
      if(n.visitWalk!=null && !n.leaving){walkVisit(n,marker,dt);continue;}
      if (!n.leaving) continue;
      n.exitTime+=dt;
      n.lat+=Math.cos(n.exitHeading)*dt*10/111320;
      n.lon+=Math.sin(n.exitHeading)*dt*10/(111320*Math.max(.1,Math.cos(n.lat*Math.PI/180)));
      marker.setLngLat([n.lon,n.lat]);
      const el=marker.getElement(), canvas=el.querySelector('canvas');
      paintVisitor(n,canvas,n.spriteKey);
      if(canvas) canvas.style.translate='0 '+Math.round(-3*Math.abs(Math.sin(n.exitTime*13)))+'px';
      const xy=map.project([n.lon,n.lat]);

      if(fadeDeparture(marker,n.exitTime)||xy.x < -40||xy.y < -40||xy.x>innerWidth+40||xy.y>innerHeight+80) removeNurseNpc(id);
    }
  }
  function removeNurseNpc(id) {
    const idx = pokeCenterMarkers.findIndex(function (p) { return p.id === id; });
    if (idx !== -1) {
      if (pokeCenterMarkers[idx].marker) pokeCenterMarkers[idx].marker.remove();
      pokeCenterMarkers.splice(idx, 1);
    }
  }

  function openPokeCenterModal(npc) {
    if (!npc || npc.leaving || npc.helped) return;
    activePokeCenter = npc;
    const modal = $('pokecenter-modal');
    queueMicrotask(()=>{if(modal&&!modal.hidden)focusNpc(npc,modal)});
    const title = $('pc-modal-title');
    const body = $('pc-modal-body');
    const healBtn = $('btn-pc-heal');

    if (!modal || !body) return;

    const today = Storage.getTodayKey();


    if (title) title.textContent = npc.name;
    body.textContent = 'Heal your party and recharge Cut, Rock Smash, Headbutt and Dig.';
    const party=document.createElement('div');
    party.className='nurse-preview';
    for(const mon of state.party.slice(0,6)) {
      const tile=partyTile(mon,false);
      tile.disabled=true;
      if (mon.hp===0) tile.querySelector('small').textContent='Fainted';
      party.append(tile);
    }
    body.append(party);

    if (healBtn) {
      healBtn.disabled = !state.started || !!npc.helped;
      healBtn.textContent = npc.helped ? 'Already Helped You!' : 'Recharge Field Skills & Heal Party';
    }




    modal.hidden = false;
  }

  function handlePokeCenterHeal() {
    if (!state.started || !activePokeCenter) return;
    if (activePokeCenter.helped) {
      showToast(activePokeCenter.name + ' has already helped you here!');
      return;
    }
    activePokeCenter.helped = true;
    const today = Storage.getTodayKey();
    state.nurseVisitDate = today;
    state.nurseVisitsToday = (state.nurseVisitsToday || 0) + 1;
    state.lastPokeCenterHealAt = Date.now();
    // Strictly recharge daily field skills (NO Friendship incentive — Friendship is earned via walking & Café Mode!)
    const daily = ensureTodayDaily();
    daily.cutsUsed = 0;
    daily.rockSmashesUsed = 0;
    daily.headbuttsUsed = 0;
    daily.digsUsed = 0;
    daily.sweetScentsUsed = 0;
    daily.flashesUsed=0;
    daily.fieldUses={};
    if (Combat && Combat.healPartyFull) Combat.healPartyFull(state.party);
    const welcome=Opening.healed(state,activePokeCenter.name);
    state.opening.nextStory=state.opening.field+4;
    Storage.save(state);
    renderProfileUI();
    syncFieldMoveControls();
    if (SoundFx) SoundFx.playHealJingle();
    const visit=activePokeCenter;
    activePokeCenter=null;
    $('btn-pc-heal').disabled=true;
    syncUniversalBackButton();
    const preview=$('pc-modal-body').querySelector('.nurse-preview');
    preview?.querySelectorAll('.party-tile').forEach((tile,i)=>{
      const bar=tile.querySelector('.party-health i'), mon=state.party[i];
      bar.style.width='100%';
      bar.style.background='#17955a';
      tile.querySelector('.party-health + span').textContent=mon.hp+'/'+mon.maxHp+' HP';
      tile.querySelector('small').textContent='Lv. '+mon.level;
    });

    setTimeout(()=>{
      if(activePokeCenter)return;
      $('pokecenter-modal').hidden=true;
      const done=()=>finishContact(visit.name,welcome.first,()=>departVisitor(visit.id));
      if(welcome.first||welcome.kit){
        const pages=["There we go! Everyone's feeling much better."];
        if(welcome.kit)pages.push(
          'A Revive will help a fainted Pokémon back onto its feet. A Potion will restore some of its health.',
          "Take a few with you. You never know when you'll need them!"
        );
        pages.push('If your whole party faints, call me on your PokéNav. Emergency visits cost ₽11,000 when I’m available.');
        requiredDialogue(visit.name,pages,'Thanks!',done);
      }else done();
    },920);
  }















  // --- Phase 4: Traveling Chef NPC (Berries + Mandatory ₽ Cooking Fee -> Poffins, Bluk and Sitrus Berries) ---
  function spawnTravelingChef(isManual) {
    if (!map || !walker) return;
    if (!isManual && pokeCenterMarkers.some(function (p) { return p.data && p.data.kind === 'chef'; })) return;
    const pt = npcLandPoint(26,66);
    if (!pt) {
      if (isManual) showToast('No open dry ground nearby for the Traveling Chef — move onto land first!');
      return;
    }
    const npcData = {
      id: 'chef_' + Date.now(),
      kind: 'chef',
      spriteKey: 'chef',
      name: travelerName('chef'),
      lat: pt.lat,
      lon: pt.lon
    };
    mountVisitor(npcData);
    if (isManual) showToast('A Traveling Chef set up a skillet nearby! Bring Berries & ₽ to cook Poffins & rare Berries.', 'partner');
  }

  function openChefModal(npc) {
    const modal = $('chef-modal');
    queueMicrotask(()=>{if(modal&&!modal.hidden)focusNpc(npc,modal)});
    if (npc?.name) $('chef-modal-title').textContent = npc.name;
    const body = $('chef-modal-body');
    const grid = $('chef-recipe-grid');
    if (!modal || !body || !grid) return;

    const razz = (state.bag && state.bag.razz_berry) || 0;
    const pinap = (state.bag && state.bag.pinap_berry) || 0;
    const totalBerries = razz + pinap;
    const coins = state.pokedollars || 0;

    $('chef-balance').textContent = '₽'+coins.toLocaleString();
    body.textContent = razz + ' Razz · ' + pinap + ' Pinap';

    grid.innerHTML = '';
    const checkout=$('chef-cook');
    checkout.disabled=true;
    checkout.textContent='Choose a recipe';
    checkout.onclick=null;
    (Data.CHEF_RECIPES || []).forEach(function (rec) {
      const outId = rec.id || rec.outputId;
      const outName = rec.name || rec.label || outId;
      const berriesReq = rec.berriesRequired || rec.berriesNeeded || 3;
      const feeCoins = typeof rec.costPokedollars === 'number' ? rec.costPokedollars : (rec.feeCoins || 200);
      const outItem = Data.ITEMS[outId] || { name: outName, desc: rec.desc };
      const hasMixed = !rec.requireMixed || (razz >= 1 && pinap >= 1);
      const hasBerries = totalBerries >= berriesReq && hasMixed;
      const hasCoins = coins >= feeCoins;
      const canCook = state.started && hasBerries && hasCoins;
      const missingBits = [];
      if (!hasBerries) {
        missingBits.push(rec.requireMixed ? ('Need ' + berriesReq + ' mixed Razz+Pinap') : ('Need ' + berriesReq + ' Berries'));
      }
      if (!hasCoins) missingBits.push('Need ₽' + feeCoins.toLocaleString());

      const card = document.createElement('button');
      card.className = 'shop-item' + (canCook ? '' : ' locked') + (hasCoins?'':' unaffordable');
      card.type = 'button';
      card.innerHTML = itemIconImg(outId,42)+'<strong>'+escapeHtml(outName)+'</strong><small>'+
        berriesReq+(rec.requireMixed?' mixed':'')+' berries</small><span>₽'+feeCoins+'</span>';
      card.onclick = () => {
        for(const tile of grid.children)tile.setAttribute('aria-pressed',String(tile===card));
        body.textContent = outName+' ×'+(state.bag[outId]||0)+' · '+(outItem.desc||rec.desc||'')+' '+
          (canCook ? '' : missingBits.join(' · '));
        checkout.textContent='Cook · ₽'+feeCoins;
        checkout.disabled=!canCook;
        checkout.onclick=cook;
      };
      function cook() {
        if (!state.started) return;
        const rNow = state.bag.razz_berry || 0;
        const pNow = state.bag.pinap_berry || 0;
        if ((rNow + pNow) < berriesReq || (rec.requireMixed && (rNow < 1 || pNow < 1)) || (state.pokedollars || 0) < feeCoins) return;
        let rem = berriesReq;
        if (rec.requireMixed) {
          state.bag.razz_berry -= 1;
          state.bag.pinap_berry -= 1;
          rem -= 2;
        }
        while (rem > 0) {
          if ((state.bag.razz_berry || 0) >= (state.bag.pinap_berry || 0) && (state.bag.razz_berry || 0) > 0) {
            state.bag.razz_berry -= 1;
          } else if ((state.bag.pinap_berry || 0) > 0) {
            state.bag.pinap_berry -= 1;
          } else break;
          rem -= 1;
        }
        state.pokedollars -= feeCoins;
        state.bag[outId] = (state.bag[outId] || 0) + (rec.outputQty || 1);
        Storage.save(state);
        renderProfileUI();
        if (activeTab === 'storage' || activeTab === 'bag') renderStorage();
        if (SoundFx && SoundFx.playSpawnChime) SoundFx.playSpawnChime({ volume: 0.7 });
        showToast('The Traveling Chef cooked 1× ' + outItem.name + '! (-' + berriesReq + ' Berries, -₽' + feeCoins + ')', 'partner', outId);
        openChefModal(npc);
      }
      grid.appendChild(card);
    });
    modal.hidden = false;
  }

  // --- Phase 4: Traveling Caretaker NPC (24-Hour Paid Stay -> Quiet PokéNav Inbox Return) ---
  function showBondHeart(mon,lesson=false){
    const el=partnerMarker?.getElement(), heart=el?.querySelector('.bond-heart');
    if(!heart)return;
    const name=mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name;
    heart.setAttribute('aria-label',name+' is becoming closer to you!');
    heart.hidden=false;
    const pin=heart.parentElement;
    pin.classList.add('show-bond');
    clearTimeout(heart.fadeTimer);
    const duration=lesson?1900:4000;
    const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
    heart.getAnimations().forEach(a=>a.cancel());
    heart.animate(quiet?[{opacity:1},{opacity:1}]:[
      {opacity:0,translate:'0 6px'},{opacity:1,translate:'0 0',offset:.12},
      {scale:1.13,offset:.33},{scale:1,offset:.5},{opacity:1,offset:.8},{opacity:0,translate:'0 -5px'}
    ],duration);
    heart.fadeTimer=setTimeout(()=>{heart.hidden=true;pin.classList.remove('show-bond');},duration);
  }
  function introduceCaretaker(npc){
    const mon=getLeadPartner();
    if(!mon || careScene)return;
    const name=mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name;
    careScene=true;
    const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const speciesId=mon.speciesId===351 ? Data.weatherSpecies(351,env).fieldId || 351 : mon.speciesId;
    const pose={speciesId,shiny:!!mon.shiny,elevationMode:getOverworldElevationMode(Data.SPECIES_BY_ID[mon.speciesId],env.onWater)};
    // Load just this partner’s Hop sheet while the Caretaker is speaking.
    const hop=quiet?null:PmdSprites.preloadAnimation(speciesId,pose.shiny,'Hop');
    const page=(lines,action,next)=>fieldDialogue(npc,npc.name,lines,action,next);
    const scene=(first,done)=>{
      const shield=document.createElement('dialog');
      shield.className='care-shield';
      shield.oncancel=e=>e.preventDefault();
      document.body.append(shield);
      shield.showModal();
      const canvas=partnerMarker?.getElement()?.querySelector('.partner-sprite-canvas');
      let heading=partnerHeadingRad;
      if(partnerLat!=null && partnerLon!=null && walker && map){
        if(first)map.easeTo({center:[(walker.lon+partnerLon)/2,(walker.lat+partnerLat)/2],duration:quiet?0:400});
        heading=Math.atan2((walker.lon-partnerLon)*Math.cos(partnerLat*Math.PI/180),walker.lat-partnerLat);
      }
      const headingRad=worldHeadingToScreenHeading(partnerLat,partnerLon,heading);
      const paint=(anim,elapsedMs=0)=>PmdSprites.drawSpriteFrame(canvas,{...pose,headingRad,animPrefs:[anim],elapsedMs});
      paint('Idle');
      const finish=()=>{
        paint('Idle');
        if(first)setTimeout(()=>showBondHeart(mon,true),100);
        setTimeout(()=>{shield.close();shield.remove();done();},first?2220:540);
      };
      // The Hop frames already include the arc. Leave the canvas and shadow on the ground.
      const hops=first?2:3;
      setTimeout(()=>{
        if(first)SoundFx?.playCry(mon.speciesId,{volume:.42});
        if(!canvas || hop?.animName!=='Hop')return setTimeout(finish,200);
        const beat=Math.max(500,hop.totalMs+80);
        const waitStart=performance.now();
        let started;
        function frame(now){
          if(!shield.open)return;
          if(started===undefined){
            if(!paint('Hop')){
              if(now-waitStart>1200)return finish();
              return requestAnimationFrame(frame);
            }
            started=now;
          }else{
            const elapsed=now-started;
            if(elapsed>=beat*hops)return finish();
            const phase=elapsed%beat;
            if(phase<hop.totalMs)paint('Hop',phase);
            else paint('Idle');
          }
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      },quiet?0:first?410:240);
    };
    page(['Oh, just a moment! Did you notice the way '+name+' looked at you?',
      'I know that look. I think someone’s starting to trust you!'],'Next',()=>scene(true,()=>{
      page(['See that little ♥? It means your Pokémon is growing fonder of you.',
        'Where are my manners? I’m '+npc.name.replace(/^Caretaker /,'')+', the Traveling Caretaker.'],'Next',()=>scene(false,()=>{
        page(['Well, aren’t you an energetic little thing!',
          'It’s the little things that matter. Take '+name+' on your adventures and share a berry once in a while.',
          'I run a little Care Centre. I can look after three Pokémon at a time and help them grow stronger while you’re away.',
          'Send me a message on your PokéNav and I’ll come meet you. I’d love to hear how you two get along!'],
          'Thank you!',()=>{
            const firstContact=!state.contacts?.caretaker;
            Ecology.introduceFriendship(state,npc.name);
            state.opening.nextStory=state.opening.field+4;
            careScene=false;
            Storage.save(state);syncPokenavUnreadBadge();syncFieldMoveControls();
            finishContact(npc.name,firstContact,()=>departVisitor(npc.id));
          });
      }));
    }));
  }

  function spawnTravelingCaretaker(isManual) {
    if (!map || !walker) return;
    if (!isManual && pokeCenterMarkers.some(function (p) { return p.data && p.data.kind === 'caretaker'; })) return;
    const pt = npcLandPoint(state.friendshipIntroduced?28:10,state.friendshipIntroduced?68:20);
    if (!pt) {
      if (isManual) showToast('No open dry ground nearby for the Traveling Caretaker — move onto land first!');
      return;
    }
    const npcData = {
      id: 'caretaker_' + Date.now(),
      kind: 'caretaker',
      spriteKey: 'caretaker',
      name: travelerName('caretaker'),
      lat: pt.lat,
      lon: pt.lon
    };
    mountVisitor(npcData);
    if(!state.friendshipIntroduced)showToast('The Traveling Caretaker is here! Tap her to learn about friendship.','partner');
    if (isManual) showToast('The Traveling Caretaker is nearby!', 'partner');
  }

  function openCaretakerModal(npc,intensive=false) {
    if(state.journey?.count>=5&&!state.journey.unlocks.eggs){
      state.journey.unlocks.eggs=true;
      Progression.addMessage(state,'nursery_lesson',state.contacts.caretaker,'Care Centre eggs',PokeEco.Kanto.unlocks[4].text+' Ask me about the Nursery in this chat if you’d like to introduce two of your Pokémon.',{contact:'caretaker'});
      Storage.save(state);syncPokenavUnreadBadge();
    }
    const modal = $('caretaker-modal');
    queueMicrotask(()=>{if(modal&&!modal.hidden)focusNpc(npc,modal)});
    $('caretaker-modal-title').textContent = npc?.name || 'Traveling Caretaker';
    $('caretaker-balance').textContent = '₽'+(state.pokedollars || 0).toLocaleString();
    const body = $('caretaker-modal-body');
    const grid = $('caretaker-choice-grid');
    if (!modal || !body || !grid) return;
    grid.innerHTML = '';
    const send = $('caretaker-send');
    send.hidden = send.disabled = true;
    send.textContent = 'Send';
    send.onclick = null;

    const stays=Storage.careStays(state);
    body.textContent='I’ll bring your Pokémon back in 24 hours. We’ll train together while you’re away!';
    const slots=document.createElement('div');
    slots.className='care-slots';
    slots.setAttribute('aria-label','Care Centre');
    grid.appendChild(slots);
    for(let i=0;i<3;i++){
      const slot=document.createElement('div'),stay=stays[i];
      slots.append(slot);
      if(!stay){slot.textContent='Open spot';continue;}
      const m=stay.mon, mins=Math.ceil(Math.max(0,stay.returnAt-Date.now())/60000);
      const pic=new Image(44,44);
      pic.alt='';pic.src=Data.getFallbackSpriteUrl(m.speciesId,!!m.shiny,m.form);
      const line=document.createElement('small');
      line.textContent=stay.returned?'Ready · Inbox':Math.floor(mins/60)+'h '+mins%60+'m';
      slot.append(pic,m.nickname||Data.SPECIES_BY_ID[m.speciesId].name,line);
      if(state.devMode && !stay.returned){
        const fast=document.createElement('button');
        fast.textContent='Finish stay';
        fast.onclick=()=>{stay.returnAt=Date.now()-1;settleCare();openCaretakerModal(npc);};
        slot.append(fast);
      }
    }
    if(stays.length>=3){
      body.textContent='All three places are full. I’ll let you know when it’s time to welcome someone home!';
      modal.hidden=false;return;
    }

    const candidates = [];
    if (state.party.length > 1) {
      state.party.forEach(function (m) {
        if (m.uid !== state.partnerUid) candidates.push({ mon: m, fromParty: true });
      });
    }
    state.box.forEach(function (m) { if(m.uid!==state.partnerUid)candidates.push({ mon: m, fromParty: false }); });

    if (!candidates.length) {
      body.innerHTML = '<div class="help-text">Catch at least one extra Pokémon (besides your active Partner) before boarding!</div>';
      modal.hidden = false;
      return;
    }

    let selected = null;
    send.hidden = false;
    if(state.journey?.count>=5){
      const label=document.createElement('label'), extra=document.createElement('input');
      extra.type='checkbox';
      extra.checked=intensive;
      extra.onchange=()=>openCaretakerModal(npc,extra.checked);
      label.style.gridColumn='1 / -1';
      label.append(extra,state.carePass?' Intensive training · double XP (pass active)':' Intensive training · double XP (+₽'+Progression.intensiveFee.toLocaleString()+')');
      grid.append(label);
      if(state.journey.count>=8&&!state.carePass){
        const pass=document.createElement('button');
        pass.type='button';
        pass.className='care-pass';
        const price=Progression.carePassPrice;
        pass.textContent='Permanent training pass · ₽'+price.toLocaleString()+' · Waives the extra fee for double XP';
        pass.disabled=state.pokedollars<price;
        pass.onclick=async()=>{
          const buyer=state;
          const ok=await askGame('Buy a permanent training pass for ₽'+price.toLocaleString()+'? You’ll only pay the regular stay fee for intensive training.');
          if(!ok||buyer!==state||modal.hidden||!pass.isConnected||!Progression.buyCarePass(state))return;
          Storage.save(state);renderProfileUI();openCaretakerModal(npc,intensive);
          showToast('Intensive training is now included in every stay!');
        };
        grid.appendChild(pass);
      }
    }
    candidates.forEach(function (entry) {
      const m = entry.mon;
      const sp = Data.SPECIES_BY_ID[m.speciesId];
      const fee=Progression.carePrice(state,m,intensive);
      const name = m.nickname || sp.name;
      const card = document.createElement('button');
      card.type='button';
      card.className='shop-item';
      card.disabled=m.level>=100 || state.pokedollars<fee;
      card.classList.toggle('unaffordable',state.pokedollars<fee);
      const img=document.createElement('img');
      img.alt=''; img.loading='lazy'; img.width=60; img.height=60;
      img.src=Data.getFallbackSpriteUrl(m.speciesId,!!m.shiny,m.form);
      const price=document.createElement('span');
      price.textContent=m.level>=100 ? 'Fully trained' : '₽'+fee;
      const detail=document.createElement('small');
      detail.textContent=(entry.fromParty?'Party':'PC')+' · Lv. '+m.level;
      card.append(img,name,detail,price);
      card.setAttribute('aria-pressed','false');
      card.onclick = () => {
        selected?.card.setAttribute('aria-pressed','false');
        selected = {entry,card,fee};
        card.setAttribute('aria-pressed','true');
        send.textContent = 'Send ' + name + ' · ₽' + fee;
        send.disabled = false;
      };
      grid.appendChild(card);
    });
    send.onclick = () => {
      if (!selected || modal.hidden || Storage.careStays(state).length>=3 || !state.started) return;
      const {entry,fee} = selected;
      const m = entry.mon;
      if (fee!==Progression.carePrice(state,m,intensive) || state.pokedollars < fee || m.level>=100 || m.uid===state.partnerUid ||
          (entry.fromParty && state.party.length<=1)) return;
      const arr = entry.fromParty ? state.party : state.box;
      const idx = arr.findIndex(function (x) { return x.uid === m.uid; });
      if (idx === -1) return;
      send.disabled = true;
      const removed = arr.splice(idx, 1)[0];
      state.pokedollars -= fee;
      const nowTs = Date.now();
      stays.push({
        mon: removed,
        eggEligible:!!state.journey?.unlocks?.eggs,
        startedAt: nowTs,
        returnAt: nowTs + 24 * 3600000,
        trainingXp: Ecology.caretakerXp(removed.level)*(intensive?2:1),
        feePaid: fee,
        returned: false
      });
      Storage.save(state);
      renderProfileUI();
      if (activeTab === 'storage' || activeTab === 'bag') renderStorage();
      if(stays.length<3)openCaretakerModal(npc);
      else{
        modal.hidden=true;
        if(npc?.id)departVisitor(npc.id);
      }
      showToast((removed.nickname || Data.SPECIES_BY_ID[removed.speciesId].name) + ' boarded with the Caretaker for 24 hours (-₽' + fee + ')!', 'partner');
    };
    modal.hidden = false;
  }

  // Diverse Randomized Weather & Biome Migrations (includes Water Magikarp Schools, Overhead Flying Bird Flocks & Rare Evolved Leaders!)
  function pickMigrationForEnv() {
    const candidates = [];
    const nearOrOnWater = !!(env.onWater || env.nearWater || env.biome === 'freshwater' || env.biome === 'saltwater' || env.biome === 'beach');
    if (nearOrOnWater) {
      candidates.push({ speciesId: 129, evoId: 130, title: 'Magikarp School Splashing Through the Water!', count: 5, wantWater: true, overhead: false });
      candidates.push({ speciesId: 60, evoId: 61, title: 'Poliwag Shoal Gliding Along the Shore!', count: 4, wantWater: false, overhead: false });
      candidates.push({ speciesId: 98, evoId: 99, title: 'Krabby Scuttle Crossing the Shoreline!', count: 4, wantWater: false, overhead: false });
    }
    if (env.weather === 'rain' || env.thunderstorm) {
      candidates.push({ speciesId: 60, evoId: 61, title: 'Rainy Poliwag Migration!', count: 4, wantWater: false, overhead: false });
      candidates.push({ speciesId: 98, evoId: 99, title: 'Rainy Krabby Scuttle!', count: 4, wantWater: false, overhead: false });
      candidates.push({ speciesId: 54, evoId: 55, title: 'Rainy Psyduck Waddle!', count: 4, wantWater: false, overhead: false });
    }
    if (env.weather === 'windy') {
      candidates.push({ speciesId: 16, evoId: 17, title: 'Overhead Pidgey Flock Soaring Across the Sky!', count: 5, wantWater: false, overhead: true });
      candidates.push({ speciesId: 21, evoId: 22, title: 'Overhead Spearow Flock Swooping Through!', count: 5, wantWater: false, overhead: true });
      candidates.push({ speciesId: 12, evoId: null, title: 'Windy Butterfree Drift Overhead!', count: 4, wantWater: false, overhead: true });
    }
    if (env.weather === 'snow') {
      candidates.push({ speciesId: 86, evoId: 87, title: 'Snowy Seel Drift!', count: 4, wantWater: false, overhead: false });
      candidates.push({ speciesId: 90, evoId: 91, title: 'Frosty Shellder Migration!', count: 4, wantWater: false, overhead: false });
    }
    if (env.time === 'night' || env.weather === 'fog') {
      candidates.push({ speciesId: 41, evoId: 42, title: 'Nocturnal Zubat Swarm Overhead!', count: 5, wantWater: false, overhead: true });
      candidates.push({ speciesId: 48, evoId: 49, title: 'Nighttime Venonat Flutter!', count: 4, wantWater: false, overhead: false });
      candidates.push({ speciesId: 92, evoId: 93, title: 'Misty Gastly Drift!', count: 4, wantWater: false, overhead: false });
    }
    if (!env.onWater) {
      if (env.biome === 'city' || env.biome === 'industrial') {
        candidates.push({ speciesId: 81, evoId: 82, title: 'City Magnemite Surge Drifting Down the Street!', count: 4, wantWater: false, overhead: false });
        candidates.push({ speciesId: 19, evoId: 20, title: 'Urban Rattata Pack Scurrying Across Town!', count: 5, wantWater: false, overhead: false });
      }
      if (env.biome === 'grassland' || env.biome === 'farmland' || env.biome === 'park' || env.biome === 'forest') {
        candidates.push({ speciesId: 128, evoId: null, title: 'Tauros Herd Stampede!', count: 4, wantWater: false, overhead: false });
        candidates.push({ speciesId: 77, evoId: 78, title: 'Galloping Ponyta Herd!', count: 4, wantWater: false, overhead: false });
        candidates.push({ speciesId: 84, evoId: 85, title: 'Running Doduo Flock!', count: 4, wantWater: false, overhead: false });
        candidates.push({ speciesId: 19, evoId: 20, title: 'Rattata Pack Racing Through the Brush!', count: 5, wantWater: false, overhead: false });
      }
      // Always allow soaring overhead bird flocks on land!
      candidates.push({ speciesId: 16, evoId: 17, title: 'Overhead Pidgey Flock Flying Over You!', count: 5, wantWater: false, overhead: true });
      candidates.push({ speciesId: 21, evoId: 22, title: 'Overhead Spearow Flock Flying Over You!', count: 5, wantWater: false, overhead: true });
    }
    if (!candidates.length) {
      return { speciesId: 16, evoId: 17, title: 'Overhead Pidgey Flock Flying Over You!', count: 5, wantWater: false, overhead: true };
    }
    const rows=lastTableResult?.rows||[];
    const unusual=Ecology.migrationGroup(env,rows);
    if(unusual)return unusual;
    const regional = Ecology.migrationCandidates(rows,env);
    if (regional.length && Math.random()<.55) return Ecology.migrationPick(regional,env);
    const birds = env.time === 'dawn' && candidates.filter(m=>m.overhead);
    if (birds?.length && Math.random()<.7) return Ecology.migrationPick(birds,env);
    return Ecology.migrationPick(candidates,env)||Ecology.migrationPick(regional,env);
  }

  function triggerWeatherMigration(userTriggered) {
    if (!walker || !map) return;
    const mig = pickMigrationForEnv();
    if(!mig)return;
    const leadSp = Data.SPECIES_BY_ID[mig.speciesId];
    const migCanFly = isFlyingOrLevitatingSpecies(leadSp);
    // Strict 30% Rule for Migratory Groups:
    // - Flying / Levitating groups: 30% chance to be a Passing Overhead Flying Group (70% lower-altitude foraging flock)!
    // - Walking groups (Tauros, Ponyta, Rattata, Doduo, etc.): NEVER overhead; 30% chance to be a fast Passing Stampede!
    const isPassingOverhead = migCanFly && Math.random() < (env.time === 'dawn' ? .65 : .30);
    const isWalkingStampede = !migCanFly && !mig.wantWater && Math.random() < 0.30;
    const displayTitle = mig.front!=null ? mig.title : isPassingOverhead
      ? ('Passing Overhead ' + (leadSp ? leadSp.name : 'Flying') + ' Migration!')
      : isWalkingStampede
        ? ((leadSp ? leadSp.name : 'Wild') + ' Stampede Running Through the Area!')
        : mig.title;
    activeMigration = { title: displayTitle, expiresAt: Date.now() + 55000 };
    if ($('migration-banner')) $('migration-banner').hidden = true;
    const travelHeading = Math.random() * Math.PI * 2;
    const startAngle = travelHeading + Math.PI;
    // Offset migration path laterally by 24–34m so herds & flocks pass SCENICALLY beside Red instead of running straight into you!
    const sideSign = Math.random() < 0.5 ? 1 : -1;
    const perpAngle = travelHeading + sideSign * (Math.PI / 2);
    const lateralM = isPassingOverhead ? (18 + Math.random() * 16) : (28 + Math.random() * 14);
    const startDistM = Math.min(108, Math.max(68, getFadeDistancesNow().fadeEndM - 35));
    const cosLat = Math.max(0.2, Math.cos((walker.lat * Math.PI) / 180));
    let baseLat = walker.lat + (Math.cos(startAngle) * startDistM + Math.cos(perpAngle) * lateralM) / 111320;
    let baseLon = walker.lon + (Math.sin(startAngle) * startDistM + Math.sin(perpAngle) * lateralM) / (111320 * cosLat);
    if (mig.wantWater) {
      const wPt = findEnvironmentPoint(walker.lat, walker.lon, true, 22, 62);
      if (wPt) { baseLat = wPt.lat; baseLon = wPt.lon; }
      else if (mig.speciesId>151 && !env.onWater) { activeMigration=null; return; }
    }
    const migGroup = 'mig_' + Date.now();
    const leaderChance=env.badges>=8?.40:env.badges>=7?.28:.18;
    const hasEvoLeader = mig.front==null && mig.evoId && Ecology.eligibleWild(Data.SPECIES_BY_ID[mig.evoId],env) &&
      !PokeEco.FieldRules.blockedInWild(mig.evoId) && Math.random()<leaderChance;
    const migCryIds = [];
    for (let i = 0; i < mig.count; i++) {
      const off = randomPointAround(baseLat, baseLon, 4, 18);
      const useId = (i<(mig.front||0) || i===0 && hasEvoLeader) ? mig.evoId : mig.speciesId;
      const member=spawnWildOnMap(false, null, {
        speciesId: useId,
        lat: off.lat,
        lon: off.lon,
        groupId: migGroup,
        isLeader: i === 0,
        silentCry: true,
        forcedState: 'moving',
        isMigration: true,
        isOverheadFlock: isPassingOverhead,
        isStampede: isWalkingStampede,
        headingRad: travelHeading + (Math.random() - 0.5) * 0.14,
        reason: displayTitle
      });
      if(member)migCryIds.push(useId);
    }
    if(!migCryIds.length){activeMigration=null;return;}
    if (SoundFx && activeTab === 'play' && !isCatchScreenActive()) SoundFx.playHerdSpawnChimes(migCryIds.length, 0.90);
    showToast('★ ' + displayTitle + (hasEvoLeader ? ' (Led by an evolved Pokémon!)' : '') + ' Click them as they pass!', 'migration');
    setTimeout(function () {
      if (activeMigration && Date.now() >= activeMigration.expiresAt) {
        activeMigration = null;
      }
    }, 56000);
  }

  function makeGeoCircleCoords(lat, lon, radiusM, segments) {
    const pts = [];
    const n = segments || 40;
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    for (let i = 0; i <= n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const pLat = lat + (Math.cos(ang) * radiusM) / 111320;
      const pLon = lon + (Math.sin(ang) * radiusM) / (111320 * cosLat);
      pts.push([pLon, pLat]);
    }
    return [pts];
  }

  function ensureMapOverlays() {
    if (!map) return;
    try {
      if (!map.getStyle()) return;
      if (!map.getSource('eco-overlays')) {
        map.addSource('eco-overlays', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });
        map.addLayer({
          id: 'eco-explored-fill',
          type: 'fill',
          source: 'eco-overlays',
          filter: ['==', 'kind', 'explored'],
          paint: { 'fill-color': '#4caf50', 'fill-opacity': 0.08, 'fill-outline-color': '#2e7d32' }
        });
        map.addLayer({
          id: 'eco-radius-line',
          type: 'line',
          source: 'eco-overlays',
          filter: ['==', 'kind', 'radius'],
          paint: { 'line-color': '#204820', 'line-width': 1.5, 'line-dasharray': [3, 3], 'line-opacity': 0.5 }
        });
        map.addLayer({
          id: 'eco-trail-line',
          type: 'line',
          source: 'eco-overlays',
          filter: ['==', 'kind', 'bike_trail'],
          paint: { 'line-color': '#334155', 'line-width': 3.5, 'line-dasharray': [2, 2.5], 'line-opacity': 0.68 }
        });
        PokeEco.PaintTrail.install(map);
        PokeEco.PaintTrail.sync(map,mapSpawns.find(s=>s.paint));
        // Fading pixel-style footsteps left behind when walking/running (disappear naturally after ~24s!)
        map.addLayer({
          id: 'eco-footsteps',
          type: 'circle',
          source: 'eco-overlays',
          filter: ['==', 'kind', 'footstep'],
          paint: {
          'circle-radius': ['interpolate',['exponential',2],['zoom'],14,.37,17.5,4.2,18.5,5.4],
            'circle-color': '#3f2e1d',
          'circle-stroke-width': ['interpolate',['exponential',2],['zoom'],14,.09,17.5,1,18.5,1.2],
          'circle-stroke-opacity': ['get', 'opacity'],
            'circle-stroke-color': 'rgba(255, 255, 255, 0.38)',
            'circle-opacity': ['get', 'opacity'],
            'circle-pitch-alignment': 'map'
          }
        });
        // Smooth 7-Band 3D Map-Locked Radial Gradient Flash Halo (tilts in 3D & scales with zoom — ZERO hard circle edges!)
        map.addLayer({
          id: 'eco-flash-grad',
          type: 'fill',
          source: 'eco-overlays',
          filter: ['==', 'kind', 'flash_grad'],
          paint: {
            'fill-color': ['get', 'color'],
            'fill-opacity': ['get', 'opacity']
          }
        });
      }
      if (GbaAssets && GbaAssets.applyFireRedTexturesToMap) {
        const curProvider = ($('ctrl-map-tiles') && $('ctrl-map-tiles').value) || 'firered_osm';
        if (curProvider === 'firered_osm') {
          GbaAssets.applyFireRedTexturesToMap(map);
          if(walker)GbaAssets.setFlowerPosition(map,walker.lat,walker.lon);
          GbaAssets.updateGround(map,env);
        }
      }
      updateMapOverlayGeoJson();
    } catch (e) { /* retry on next style/load tick */ }
  }

  function updateMapOverlayGeoJson() {
    if (!map || !walker) return;
    if (!map.getSource('eco-overlays')) {
      ensureMapOverlays();
    }
    const src = map.getSource('eco-overlays');
    if (!src) return;
    const now = Date.now();
    // Pause pruning during catch encounters so footsteps walked while catching stay fully visible when you return to the map!
    if (!isCatchScreenActive()) {
      fadingTrailPts = fadingTrailPts.filter(function (p) { return (now - p.ts) < 32000; });
    }

    const features = state.devMode && $('ctrl-tile-grid').checked ? exploredCellFeatures.slice() : [];
    features.push({
      type: 'Feature',
      properties: { kind: 'radius' },
      geometry: { type: 'Polygon', coordinates: makeGeoCircleCoords(walker.lat, walker.lon, 180, 48) }
    });

    // Only dry-land movement leaves tracks. Surf uses short-lived water sprites.
    let curBikeSeg = [];
    let prevBikePt = null;
    for (let i = 0; i < fadingTrailPts.length; i++) {
      const p = fadingTrailPts[i];
      const ageFrac = Math.max(0, 1 - (now - p.ts) / 32000);
      if (p.mode === 'bike') {
        if (prevBikePt && WorldApi.haversineMeters(prevBikePt.lat, prevBikePt.lon, p.lat, p.lon) > 55) {
          if (curBikeSeg.length >= 2) {
            features.push({ type: 'Feature', properties: { kind: 'bike_trail' }, geometry: { type: 'LineString', coordinates: curBikeSeg } });
          }
          curBikeSeg = [];
        }
        curBikeSeg.push([p.lon, p.lat]);
        prevBikePt = p;
      } else {
        if (curBikeSeg.length >= 2) {
          features.push({ type: 'Feature', properties: { kind: 'bike_trail' }, geometry: { type: 'LineString', coordinates: curBikeSeg } });
        }
        curBikeSeg = [];
        prevBikePt = null;
        if (p.mode==='walk' && ageFrac > 0.04) {
          features.push({
            type: 'Feature',
            properties: { kind: 'footstep', opacity: +(ageFrac * 0.576).toFixed(3) },
            geometry: { type: 'Point', coordinates: [p.lon, p.lat] }
          });
        }
      }
    }
    if (curBikeSeg.length >= 2) {
      features.push({
        type: 'Feature',
        properties: { kind: 'bike_trail' },
        geometry: { type: 'LineString', coordinates: curBikeSeg }
      });
    }

    // Smooth 7-Band 3D Ground-Locked Golden Flash Gradient (scaled live by Debug Tuning flashRadiusM!)
    if (env.flashActive && env.time === 'night' && now < flashUntil) {
      const flR = Math.max(50, debugConfig.flashRadiusM || 112);
      const gradBands = [
        { r: flR * 1.00, op: 0.05, col: '#fde047' },
        { r: flR * 0.84, op: 0.07, col: '#fde047' },
        { r: flR * 0.68, op: 0.09, col: '#fef08a' },
        { r: flR * 0.52, op: 0.11, col: '#fef08a' },
        { r: flR * 0.38, op: 0.12, col: '#fef9c3' },
        { r: flR * 0.25, op: 0.14, col: '#fffbeb' },
        { r: flR * 0.14, op: 0.16, col: '#ffffff' }
      ];
      for (let gi = 0; gi < gradBands.length; gi++) {
        const gb = gradBands[gi];
        features.push({
          type: 'Feature',
          properties: { kind: 'flash_grad', opacity: gb.op, color: gb.col },
          geometry: { type: 'Polygon', coordinates: makeGeoCircleCoords(walker.lat, walker.lon, gb.r, 44) }
        });
      }
    }
    PokeEco.PaintTrail.sync(map,mapSpawns.find(s=>s.paint));
    src.setData({ type: 'FeatureCollection', features: features });
  }

  // Dynamically syncs the curved upper horizon — kept crisp & high so nearby 3D buildings stand tall OVER the horizon sky!
  function updateLiveHorizonForPitch() {
    const ps = $('tab-play');
    if (!ps) return;
    const livePitch = (map && typeof map.getPitch === 'function') ? map.getPitch() : (camConfig.tilt25d ? camConfig.pitch : 0);
    if (!camConfig.tilt25d || livePitch <= 24) {
      ps.style.setProperty('--horizon-opacity', '0');
      return;
    }
    const op = Math.min(0.85, (livePitch - 24) / 26);
    const pitchDelta = livePitch - camConfig.pitch;
    // Keep CSS curtain strictly at the very top rim (4%..18%) so MapLibre's native WebGL sky behind nearby 3D buildings shows cleanly!
    const effH = Math.max(4, Math.min(18, Math.round(camConfig.horizonPct * 0.55) + pitchDelta * 0.22));
    const fogSpan = Math.round(4 + ((camConfig.fogDistM - 80) / 270) * 5);
    const rSky = Math.max(88, Math.min(98, ((132 - effH) / 118) * 100));
    const rFog = Math.max(83, rSky - 3);
    const rClear = Math.max(76, rSky - fogSpan);

    ps.style.setProperty('--horizon-opacity', op.toFixed(2));
    ps.style.setProperty('--horizon-sky', rSky.toFixed(1) + '%');
    ps.style.setProperty('--horizon-fog', rFog.toFixed(1) + '%');
    ps.style.setProperty('--horizon-clear', rClear.toFixed(1) + '%');
  }

  function applyPixelMapFilter() {
    const mw = $('map-window');
    if (mw) mw.classList.toggle('pixel-map', !!camConfig.pixelMap);
    const btn = $('btn-toggle-pixel-map');
    if (btn) {
      btn.textContent = camConfig.pixelMap ? 'Pixel Map: ON' : 'Pixel Map: OFF';
      btn.classList.toggle('primary-btn', !!camConfig.pixelMap);
    }
    if (map && typeof map.setPixelRatio === 'function') {
      map.setPixelRatio(camConfig.pixelMap ? 0.42 : (global.devicePixelRatio || 1));
    }
  }

  // True 3D depth sorting + Unified Smooth Distance Fade-Out on EVERYTHING (Pokémon, Objects/Items, AND NPCs!) + Flash Glow!
  let depthFrame = 0;
  function updateSpriteDepthSorting() {
    const live=encounterScene.observing||$('playground')?.open||encounterScene.leaving;
    if (!live&&(encounterScene.active||isCatchScreenActive())) return;
    if (flight?.active || depthFrame || document.hidden || activeTab !== 'play') return;
    depthFrame = requestAnimationFrame(function () {
      depthFrame = 0;
      sortVisibleSprites();
    });
  }

  // Static objects and resting Pokémon share a projection until either endpoint
  // or the camera changes. Weak keys let unloaded markers leave the cache.
  const markerLayout = new WeakMap();
  let viewRevision=0, lastViewKey='';
  function fieldPerspective(y,height,pitch,center,playerY){
    const slope=Math.tan(pitch*Math.PI/180)*2*Math.tan(36.87*Math.PI/360)/height;
    const reference=Math.max(.25,1+(playerY-center)*slope);
    return Math.min(1.38,Math.max(.4,(1+(y-center)*slope)/reference));
  }
  let nudgedPins=new Set();
  function spaceFieldPins(){
    const pins=[],next=new Set();
    const now=Date.now(),zoom=2**((map.getZoom()-17.5)*.72);
    function include(marker,radius,fixed=false){
      const layout=markerLayout.get(marker);
      if(!layout?.point||layout.version!==viewRevision)return;
      const {point,ratio,el}=layout;
      if(el.dataset.inMist==='hidden'||el.hidden||el.style.visibility==='hidden')return;
      pins.push({el,fixed,x:point.x,y:point.y,r:Math.max(10,Math.min(30,radius*ratio*zoom))});
    }
    // Keep staged camera shots, nests, formations and scripted targets at their anchors.
    if(!encounterScene.active&&!$('playground')?.open&&!nestScene.active){
      include(mapMarker,17,true);
      if(!fieldDuel&&!partnerPickupAnim)include(partnerMarker,16,true);
      for(const npc of trainerNpcs)include(npc?.marker,17,true);
      for(const pc of pokeCenterMarkers)include(pc?.marker,17,true);
      for(const s of mapSpawns){
        const e=s?.encounter;
        if(!e||s===fieldDuel||s.isOverheadFlock||s.isMigration||s.isStampede||s.isSentinel||
           s.groupId||s.isLeader||s.paint||s.teleportingOut||s.orbitUntil>now||
           e.lesson||e.nestId||e.fieldMove||e.fieldSource||e.landmarkId)continue;
        include(s.marker,16);
      }
      for(const a of worldAssets){
        if(!a||a===partnerAutoGatherTarget||a===partnerAbilityTarget?.asset||a.used||
           !['item_ball','berry_tree','cut_bush','headbutt_tree','smash_rock','dig_patch'].includes(a.kind))continue;
        include(a.marker,a.kind==='item_ball'?12:17);
      }
      PokeEco.FieldRules.separatePins(pins);
      for(const {el,fixed,dx,dy} of pins){
        if(fixed||Math.hypot(dx,dy)<.5)continue;
        const offset=Math.round(dx)+'px'+(Math.round(dy)?' '+Math.round(dy)+'px':'');
        if(el.style.translate!==offset)el.style.translate=offset;
        if(!nudgedPins.has(el))el.classList.add('field-nudge');
        next.add(el);
      }
    }
    for(const el of nudgedPins)if(!next.has(el))el.style.translate='';
    nudgedPins=next;
  }
  function sortVisibleSprites() {
    if (!map || typeof map.project !== 'function') return;
    const canvasEl = map.getCanvas ? map.getCanvas() : null;
    const viewH = (canvasEl && canvasEl.clientHeight) || global.innerHeight || 600;
    const viewW = (canvasEl && canvasEl.clientWidth) || global.innerWidth || 400;
    const pitch = map.getPitch ? map.getPitch() : 0;
    const halfFovRad = (36.87 / 2) * (Math.PI / 180);
    const focalPx = viewH / (2 * Math.tan(halfFovRad));
    const centerY = (viewH + getCurrentCameraTopPadPx()) * 0.5;
    const horizonPx = pitch > 10 ? (centerY - focalPx * Math.tan(((90 - pitch) * Math.PI) / 180)) : -999;
    const minGroundY = Math.max(0, horizonPx + 14);
    const fadeInfo = getFadeDistancesNow();
    const flashOnNow = fadeInfo.flashOnNow;
    const flRadius = fadeInfo.flRadius;
    const wildFadeStartM = fadeInfo.fadeStartM;
    const wildFadeEndM = fadeInfo.fadeEndM;

    function applyFlashLightToEl(innerEl, distM) {
      if (!innerEl) return;
      if (flashOnNow && distM <= (flRadius + 4)) {
        const strength = Math.max(0, 1 - distM / (flRadius + 4));
        const bright = (1.08 + strength * 0.44).toFixed(2);
        const next = 'brightness(' + bright + ')';
        if (innerEl.style.filter !== next) innerEl.style.filter = next;
      } else if (innerEl.style.filter) {
        innerEl.style.filter = '';
      }
    }

    function computeSmoothFade(distM, pickup) {
      if(pickup)return PokeEco.FieldRules.pickupOpacity(distM,wildFadeStartM,wildFadeEndM);
      if (distM <= wildFadeStartM) return 1;
      if (distM >= wildFadeEndM) return 0;
      return Math.max(0.03, 1 - (distM - wildFadeStartM) / Math.max(1, wildFadeEndM - wildFadeStartM));
    }

    const protect=encounterScene.clearView();
    const center=map.getCenter();
    const viewKey=[center.lng,center.lat,map.getZoom(),pitch,map.getBearing(),centerY,viewW,viewH,
      walker?.lon,walker?.lat,flashOnNow,flRadius,wildFadeStartM,wildFadeEndM,fieldFog?.far].join('|');
    if (viewKey!==lastViewKey) { lastViewKey=viewKey; viewRevision++; }
    // Relative projected ground scale at each marker's feet. Use the same
    // pitch and focal length as the horizon, anchored at the player's row.
    const playerY = walker ? map.project([walker.lon,walker.lat]).y : centerY;
    function sortMarker(m, lon, lat, cullFar, allowSky, smoothFade, flat, story=false, pickup=false) {
      if (!m) return;
      const cached=markerLayout.get(m);
      if(cached && cached.version===viewRevision && cached.lon===lon && cached.lat===lat &&
         cached.story===story && cached.allowSky===allowSky && cached.child===cached.el.firstElementChild) {
        if(protect && cached.point)protect(cached.el,cached.point,cached.ratio);
        return;
      }
      const el = m && m.getElement();
      if (!el) return;
      const layout={version:viewRevision,lon,lat,allowSky,story,el,child:el.firstElementChild};
      markerLayout.set(m,layout);
      const dist = walker ? WorldApi.haversineMeters(walker.lat, walker.lon, lat, lon) : 0;
      const pt = cullFar && dist >= (story ? Opening.storyRange : wildFadeEndM) ? null : map.project([lon, lat]);
      const hidden = cullFar && (!pt || (!allowSky && pt.y < minGroundY) ||
        pt.x < -100 || pt.x > viewW + 100 || pt.y < -100 || pt.y > viewH + 180);
      if(cullFar){
        const visibility=PokeEco.Landscape.visibility(dist,fieldFog);
        if(fieldFog||el.hasAttribute('data-in-mist')){
          el.setAttribute('data-in-mist',visibility===0?'hidden':'visible');
          el.style.setProperty('--fog-visibility',visibility.toFixed(3));
        }
      }
      const display = hidden ? 'none' : '';
      if (el.style.display !== display) el.style.display = display;
      if (hidden) return;
      if(el.classList.contains('fishable-ripple')){
        el.style.visibility='';
        el.style.pointerEvents='auto';
      }
      const pin = el.firstElementChild;
      if(pin?.classList.contains('nest-patch'))PokeEco.NestScene.sizeTuft(map,el,lon,lat,pt);
      if(pin?.classList.contains('world-asset-pin')){
        // Upright props use the same projected metre as grass. Map-aligned
        // sprites already receive the pitch correction from MapLibre.
        const kind=pin.firstElementChild?.dataset.fieldKind;
        const ripple=kind==='water_ripple';
        const ambient=kind==='rain_puddle'||kind==='ocean_wave';
        const scale=ambient?Math.max(.28,2**(map.getZoom()-17.5)*.82):
          PokeEco.FieldRules.propScale(kind,PokeEco.NestScene.projectedWidth(map,lon,lat,pt,1));
        pin.style.setProperty('--map-zoom-scale',scale.toFixed(3));
        pin.style.setProperty('--perspective','1');
        if(!ambient)pin.style.setProperty('--tap-size',(44/Math.max(.01,scale)).toFixed(1)+'px');
        if(ripple){
          const angle=pitch*Math.PI/180;
          const tilt=Math.cos(angle)+(pt.y-centerY)*Math.sin(angle)/focalPx;
          pin.firstElementChild.style.transform='scaleY('+Math.max(.72,Math.min(1,tilt)).toFixed(3)+')';
        }
      }
      const fade=story ? Opening.storyOpacity(dist) : smoothFade ? computeSmoothFade(dist,pickup) : 1;
      if (smoothFade && pin) {
        const opacity = String(+fade.toFixed(2));
        if(pickup)el.style.pointerEvents=fade<=.04?'none':'auto';
        if (!pin.matches('.trainer-npc-pin,.nurse-npc-pin') && pin.style.opacity !== opacity) pin.style.opacity = opacity;
      }
      applyFlashLightToEl(pin, dist);
      const ratio = fieldPerspective(pt.y,viewH,pitch,centerY,playerY);
      layout.point=pt;layout.ratio=ratio;
      protect?.(el,pt,ratio);
      const perspective = ratio.toFixed(3);
      if (el.style.getPropertyValue('--perspective') !== perspective)
        el.style.setProperty('--perspective',perspective);
      // Use the projected foot line, accounting for the canvas margin under a creature.
      const feet = pt.y - (pin?.matches('.wild-sprite-pin,.partner-sprite-pin') ? 12 * ratio : 0);
      const npc = pin?.matches('.trainer-npc-pin,.nurse-npc-pin');
      if(npc){
        const margin=Math.min(pt.x,viewW-pt.x,pt.y-minGroundY,viewH-pt.y);
        const edgeFade=Math.max(0,Math.min(1,margin/Math.min(84,viewW*.22)));
        pin.style.setProperty('--distance-fade',String(edgeFade*fade));
      }
      const z = flat ? '15' : String(PokeEco.PartnerPlay.depth(feet,npc));
      if (el.style.zIndex !== z) el.style.zIndex = z;
    }
    if (mapMarker && walker) sortMarker(mapMarker, walker.lon, walker.lat, false, true, false);
    for(const group of nestMarkers.values()){
      for(const {marker,lon,lat} of group.parts)sortMarker(marker,lon,lat,true,false,true);
    }
    for (const npc of trainerNpcs) {
      if (npc && npc.marker) sortMarker(npc.marker, npc.lon, npc.lat, true, false, true, false, !!npc.storyVisit);
    }
    if (partnerMarker && partnerLat !== null && partnerLon !== null){
      sortMarker(partnerMarker,partnerLon,partnerLat,false,true,false);
    }
    for (let i = 0; i < mapSpawns.length; i++) {
      const s = mapSpawns[i];
      if (s && s.marker) sortMarker(s.marker, s.lon, s.lat, true, !!s.isOverheadFlock, true, false, !!s.encounter.lesson);
    }
    for (const a of worldAssets) {
      if (!a || !a.marker) continue;
      const flat = a.kind === 'water_ripple' || a.kind === 'dig_patch' || a.kind === 'rain_puddle' || a.kind === 'ocean_wave';
      sortMarker(a.marker,a.lon,a.lat,true,false,true,flat,false,['item_ball','berry_tree','dig_patch'].includes(a.kind));
    }
    for (let i = 0; i < pollenClouds.length; i++) {
      const c = pollenClouds[i];
      if (c && c.marker && c.marker.getLngLat) {
        const ll = c.marker.getLngLat();
        sortMarker(c.marker, ll.lng, ll.lat, true, true, true);
      }
    }
    for (let i = 0; i < pokeCenterMarkers.length; i++) {
      const pc = pokeCenterMarkers[i];
      if (pc && pc.marker && pc.data) sortMarker(pc.marker, pc.data.lon, pc.data.lat, true, false, true, false, !!pc.data.storyVisit);
    }
    spaceFieldPins();
  }

  function updateCameraLockState(recenterNow) {
    const btn = $('btn-toggle-cam-lock');
    if (btn) {
      btn.textContent = camConfig.locked ? 'Camera: Locked' : 'Camera: Free';
      btn.classList.toggle('primary-btn', camConfig.locked);
    }
    if (!map) return;
    if (camConfig.locked) {
      if (map.dragPan) map.dragPan.disable();
      // Disable MapLibre's default cursor-anchored scrollZoom so our custom centered wheel handler ALWAYS zooms cleanly around Red!
      if (map.scrollZoom) map.scrollZoom.disable();
      map.touchZoomRotate?.disable();
      map.touchPitch?.disable();
      if (map.doubleClickZoom) map.doubleClickZoom.disable();
      if (!flight?.active && recenterNow && walker && !encounterScene.active) {
        map.easeTo({ center: [walker.lon, walker.lat], duration: 220 });
      }
    } else {
      if (map.dragPan) map.dragPan.enable();
      if (map.scrollZoom) map.scrollZoom.enable();
      map.touchZoomRotate?.disable();
      map.touchPitch?.disable();
      if (map.doubleClickZoom) map.doubleClickZoom.enable();
    }
  }

  function getCurrentCameraTopPadPx() {
    if (map && map.getPadding) return map.getPadding().top;
    const ps = $('tab-play');
    const viewH = (ps && ps.clientHeight) || global.innerHeight || 600;
    return camConfig.tilt25d ? Math.round(viewH * (camConfig.horizonPct + 4) / 100) : 0;
  }

  function updateMapSkyAndFog() {
    landscape?.update();
    updateLiveHorizonForPitch();
    if (!map) return;
    if (weatherOverlay && typeof weatherOverlay.setCamera === 'function') {
      weatherOverlay.setCamera(map.getBearing(), map.getPitch(), getCurrentCameraTopPadPx(),map);
    }
    try {
      const t = env.time || 'day';
      const w = env.weather || 'partly_cloudy';
      const isStorm = w === 'rain' || !!env.thunderstorm;
      const isOvercast = w === 'cloudy' || w === 'fog' || w === 'snow';
      let skyPal;
      if (t === 'night') {
        skyPal = isStorm
          ? { sky: '#090d16', horizon: '#1e293b', fog: '#1e293b' }
          : { sky: '#0b1437', horizon: '#1e293b', fog: '#1e293b' };
      } else if (t === 'dawn' || t === 'dusk') {
        // Choose once per local date and weather band, never per camera move.
        const day=Math.floor((Date.now()+(env.utcOffsetSec||0)*1000)/86400000);
        const variant=Math.abs(Math.floor(Math.sin(day*19.7)*1e5))%3;
        const colors=t==='dawn'
          ? isStorm?['#48576f','#d1abb1','#efcfbd']:isOvercast?['#8195aa','#ebc5b0','#f6dec3']:
            [['#819bd2','#ffcba2','#fff1c2'],['#a398cd','#ffb999','#ffedbb'],['#73abc9','#ffd7ac','#fff3cf']][variant]
          : isStorm?['#423951','#b37491','#d59992']:isOvercast?['#625981','#d184a1','#ecae9a']:
            [['#583b89','#dd77b7','#ffbd92'],['#824977','#fa8d73','#ffd185'],['#493779','#b47bd2','#faa3a3']][variant];
        skyPal={sky:colors[0],horizon:colors[1],fog:colors[2]};
      } else if (env.thunderstorm) {
        skyPal = { sky: '#1e293b', horizon: '#475569', fog: '#64748b' };
      } else if (w === 'rain') {
        skyPal = { sky: '#334155', horizon: '#64748b', fog: '#94a3b8' };
      } else if (w === 'snow' || w === 'fog') {
        skyPal = { sky: '#94a3b8', horizon: '#cbd5e1', fog: '#e2e8f0' };
      } else if (isOvercast) {
        skyPal = { sky: '#64748b', horizon: '#cbd5e1', fog: '#cbd5e1' };
      } else {
        skyPal = { sky: '#0284c7', horizon: '#7dd3fc', fog: '#bae6fd' };
      }

      // Keep MapLibre's WebGL sky transparent (no opaque sky quad!) so #sky-backdrop (z:0) and
      // .sky-celestial-canvas (z:5 — Stars, Sun, Moon, 3D Clouds) ALWAYS render cleanly BEHIND
      // the 3D ground plane, 3D terrain hills, 3D buildings, and all sprites!
      const ps = $('tab-play');
      if (ps) {
        // Keep the daylight base nearly level. The sky canvas shades the
        // actual horizon, which moves with pitch rather than screen height.
        const dayBase=pct=>'color-mix(in srgb, '+skyPal.sky+' '+pct+'%, '+skyPal.horizon+')';
        ps.style.setProperty('--sky-top', t==='day'?dayBase(77):skyPal.sky);
        ps.style.setProperty('--sky-mid', t==='day'?dayBase(63):skyPal.horizon);
        ps.style.setProperty('--sky-low', skyPal.fog);
      }
    } catch (e) { /* sky optional on older GPUs */ }
  }

  function computeZoomLinkedPitch(zoomVal) {
    if (!camConfig.tilt25d) return 0;
    const z = (typeof zoomVal === 'number' && !isNaN(zoomVal)) ? zoomVal : 17.5;
    const clampedZ = Math.max(16.5, Math.min(18.5, z));
    // Subtle horizon tilt linked to zoom: zooming IN tilts closer to the horizon (showing more sky!),
    // zooming OUT tilts slightly upward/top-down for clearer neighborhood surveying.
    const u = (clampedZ - 16.5) / 2.0; // 0.0 (zoomed out) .. 0.5 (default 17.5) .. 1.0 (zoomed in)
    // Preserve the daytime framing and custom settings. A 60° pitch leaves
    // no sky at the default zoom, so lift the horizon only at night.
    const basePitch = env.time === 'night' && camConfig.pitch === 60 ? 71 : camConfig.pitch;
    let p = basePitch + (u - 0.5) * 24;
    p = Math.max(32, Math.min(76, p));
    if (camConfig.terrain3d && (env.elevationM >= 1500)) {
      p = Math.min(p, 50);
    }
    return +p.toFixed(2);
  }

  function applyCameraPerspective(animate) {
    if(flight?.active)return;
    updateMapSkyAndFog();
    if (!map || encounterScene.active) return;

    const ps = $('tab-play');
    const viewH = (ps && ps.clientHeight) || global.innerHeight || 600;
    const targetPitch = computeZoomLinkedPitch(map.getZoom());
    // Lower-third Pokémon GO Camera Framing: puts Red cleanly in the lower third (~64% down) for a wider forward view!
    const topPad = camConfig.tilt25d ? Math.round(viewH * (camConfig.horizonPct + 4) / 100) : 0;

    const camOpts = {
      pitch: targetPitch,
      padding: { top: topPad, bottom: 0, left: 0, right: 0 }
    };
    if (walker && camConfig.locked) camOpts.center = [walker.lon, walker.lat];
    if (animate) map.easeTo(Object.assign(camOpts, { duration: 280 }));
    else map.jumpTo(camOpts);
    setTimeout(updateLiveHorizonForPitch, animate ? 300 : 20);
  }

  // Dynamic Tight ~350m MapLibre maxBounds Clamping (prevents distant city/province tiles from loading!)
  function updateMapBoundsAround(lat, lon, force) {
    if(flight?.active)return;
    if (!map || typeof lat !== 'number' || typeof lon !== 'number') return;
    if (!force && mapBoundsAnchorLat !== null && mapBoundsAnchorLon !== null) {
      const moved = WorldApi.haversineMeters(mapBoundsAnchorLat, mapBoundsAnchorLon, lat, lon);
      if (moved < 100) return;
    }
    mapBoundsAnchorLat = lat;
    mapBoundsAnchorLon = lon;
    const radM = 350;
    const dLat = radM / 111320;
    const cosL = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const dLon = radM / (111320 * cosL);
    try {
      map.setMaxBounds([
        [lon - dLon, lat - dLat],
        [lon + dLon, lat + dLat]
      ]);
    } catch (e) { /* ignore */ }
  }

  function buildStyleForProvider(providerId) {
    if (providerId === 'firered_osm' && GbaAssets) {
      return GbaAssets.createFireRedMapStyle(env.time, !!camConfig.terrain3d, env.elevationM || 0);
    }
    const cfg = MAP_TILE_PROVIDERS[providerId] || MAP_TILE_PROVIDERS.osm_fr;
    const url = cfg.url.replace('{s}', 'a');
    return GbaAssets.createRasterMapStyle([url], cfg.opts.attribution, cfg.opts.maxZoom || 19);
  }

  function setMapTileLayer(providerId) {
    if (!map || !GbaAssets) return;
    // initMapWindow already restores overlays and camera on every style.load.
    map.setStyle(buildStyleForProvider(providerId));
  }

  function initMapWindow() {
    const el = $('map-window');
    if (typeof global.maplibregl === 'undefined') {
      el.textContent = 'MapLibre GL unavailable offline (Joystick & GPS tracking still work normally!).';
      return;
    }
    el.textContent = '';

    const initProvider = ($('ctrl-map-tiles') && $('ctrl-map-tiles').value) || 'firered_osm';
    map = new global.maplibregl.Map({
      container: el,
      style: buildStyleForProvider(initProvider),
      center: [walker.lon, walker.lat],
      zoom: 17.5,
      minZoom: 16.5,
      maxZoom: 18.5,
      renderWorldCopies: false,
      dragPan: false,
      dragRotate: false,
      doubleClickZoom: false,
      pitch: computeZoomLinkedPitch(17.5),
      maxPitch: 85,
      bearing: 0,
      pixelRatio: camConfig.pixelMap ? 0.42 : (global.devicePixelRatio || 1),
      antialias: !camConfig.pixelMap,
      attributionControl: false
    });
    landscape = PokeEco.Landscape.attach(map, () => ({
      visible: activeTab === 'play',
      time: env.time, fog:fieldFog, anchor:encounterScene.active?null:walker
    }));
    updateMapBoundsAround(walker.lat, walker.lon, true);
    applyPixelMapFilter();

    // Crisp 2D upright +/- and Compass controls in top-right (clear of HUD & above sky mist!)
    map.addControl(new global.maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

      heightOrigin=null;
      fieldScenery=PokeEco.FieldScenery.attach(map);
      function updateBuildingHeights() {
        if (!walker || encounterScene.active || !map.getLayer('fr-building')) return;
        if (heightOrigin && WorldApi.haversineMeters(walker.lat,walker.lon,heightOrigin.lat,heightOrigin.lon)<25) return;
        heightOrigin={lat:walker.lat,lon:walker.lon};
        if(camConfig.terrain3d || !map.getLayer('eco-night-windows'))map.setPaintProperty('fr-building','fill-extrusion-height',GbaAssets.buildingHeight(walker.lon,walker.lat));
      }
      map.on('moveend',updateBuildingHeights);
    map.on('style.load', function () {
        heightOrigin=null;
        updateBuildingHeights();
      ensureMapOverlays();
      applyCameraPerspective(false);
    });
    map.on('moveend',()=>{if(!encounterScene.active)nestCheck=Math.min(nestCheck,Date.now()+3500);});
    map.on('load', function () {
      nestCheck=0;
        updateBuildingHeights();
      ensureMapOverlays();
      applyCameraPerspective(false);
    });

    // Tap the partner to choose a field action.
    partnerMarker = createGlMarker(walker.lat - 0.0001, walker.lon, buildPartnerHtml(), {
      zIndex: 150,
      flat: false,
      onClick: ev=>{
        const heart=ev.target.closest('.bond-heart');
        if(!heart)return openPartnerActions();
        heart.hidden=true;heart.parentElement.classList.remove('show-bond');
        showToast(heart.getAttribute('aria-label'),'partner');
      }
    });

    // Player = Official pret/pokefirered Red Sprite (UPRIGHT 2D, ALWAYS on top!)
    redLastLat = walker.lat;
    redLastLon = walker.lon;
    mapMarker = createGlMarker(walker.lat, walker.lon, buildRedHtml(), {
      zIndex: 200,
      flat: false
    });
    mapMarker.getElement().dataset.player='true';

    // Live GBA Weather Particle Overlay (Rain, Lightning, Snow, Sunbeams, Wind Leaves, Fog, Clouds!)
    const playContainer = $('tab-play') || el;
    if (typeof PokeEco.WeatherOverlay === 'function') {
      weatherOverlay = new PokeEco.WeatherOverlay(playContainer);
      weatherOverlay.isPaused = () => document.hidden || activeTab !== 'play' || !!state.activeIdleSession;
      weatherOverlay.setEnv(env);
    }

    // Scale all Pokémon, Red, Partner & World Objects cleanly with map zoom level!
    function updateMapZoomScale() {
      if (!map || !el) return;
      const z = map.getZoom();
      const s = Math.max(0.45, Math.min(2.4, Math.pow(2, (z - 17.5) * 0.72)));
      el.style.setProperty('--map-zoom-scale', s.toFixed(3));
      el.style.setProperty('--step-scale', Math.min(s,2**(z-17.5)).toFixed(3));
      if (!flight?.active && !pinching && camConfig.tilt25d && !encounterScene.active) {
        const wantPitch = computeZoomLinkedPitch(z);
        if (Math.abs(map.getPitch() - wantPitch) > 0.15) {
          map.setPitch(wantPitch);
        }
      }
    }
    function syncOverlayCamera() {
      if (weatherOverlay && typeof weatherOverlay.setCamera === 'function' && map) {
        weatherOverlay.setCamera(map.getBearing(), map.getPitch(), getCurrentCameraTopPadPx(),map);
      }
    }
    // Pokémon GO-Style Mobile & Desktop Camera Controls:
    // 1. One-finger horizontal drag rotates camera smoothly around Red!
    // 2. Double-tap + vertical drag zooms in/out smoothly (16.5..18.5) locked on Red!
    // 3. Mouse wheel stays 100% centered on Red!
    const mapCanvasWrap = map.getCanvasContainer ? map.getCanvasContainer() : el;
    let mapGestureDragged = false;
    if (mapCanvasWrap) {
      mapCanvasWrap.addEventListener('wheel', function (ev) {
        if (!map || !walker) return;
        ev.preventDefault();
        const delta = -Math.sign(ev.deltaY) * Math.min(0.45, Math.max(0.14, Math.abs(ev.deltaY) * 0.0036));
        if(flight?.active)return flight.orient(0,delta*38);
        const baseZ = (customZoomTarget !== null && Math.abs(customZoomTarget - map.getZoom()) < 0.8)
          ? customZoomTarget
          : map.getZoom();
        customZoomTarget = Math.max(16.5, Math.min(18.5, baseZ + delta));
        map.easeTo({
          zoom: customZoomTarget,
          center: [walker.lon, walker.lat],
          duration: 135,
          easing: function (t) { return 1 - Math.pow(1 - t, 3); }
        });
      }, { passive: false });

      let activePtrs = {};
      let primaryPtrId = null;
      let startX = 0, startY = 0, lastX = 0, lastY = 0;
      let lastTapTs = 0;
      let lastTapX = 0, lastTapY = 0;
      let isDoubleTapZoom = false;
      let movedDuringGesture = false;

      // Capture a two-finger gesture as a single zoom. Ignore its final
      // finger until release so lifting it cannot rotate the camera or tap.
      let pinch=null;
      function span(points) {
        const [p,q]=points;
        return Math.hypot(p.clientX-q.clientX,p.clientY-q.clientY);
      }
      mapCanvasWrap.addEventListener('touchstart',ev=>{
        if(flight?.active||ev.touches.length!==2 || encounterScene.active) return;
        ev.preventDefault();
        map.stop();
        pinching=true;
        pinch={distance:Math.max(1,span(ev.touches)),zoom:map.getZoom()};
        primaryPtrId=null;
        movedDuringGesture=mapGestureDragged=true;
        lastTapTs=0;
      },{passive:false,capture:true});
      mapCanvasWrap.addEventListener('touchmove',ev=>{
        if(!pinching || ev.touches.length!==2) return;
        ev.preventDefault();
        const zoom=pinch.zoom+Math.log2(Math.max(1,span(ev.touches))/pinch.distance);
        if(flight?.active)return;
        const z=Math.max(16.5,Math.min(18.5,zoom));
        map.jumpTo({zoom:z,pitch:computeZoomLinkedPitch(z)});
      },{passive:false,capture:true});
      for(const type of ['touchend','touchcancel']) mapCanvasWrap.addEventListener(type,ev=>{
        if(!pinching || ev.touches.length) return;
        pinching=false;
        pinch=null;
        activePtrs={};
        if(!flight?.active && camConfig.locked && walker && !encounterScene.active) map.setCenter([walker.lon,walker.lat]);
      },true);
      mapCanvasWrap.addEventListener('pointerdown', function (ev) {
        if (flight?.active&&(flight.moving||flight.stage!=='air'))return;
        if (ev.button && ev.button !== 0 && ev.button !== 2) return;
        activePtrs[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
        const ptrCount = Object.keys(activePtrs).length;
        if (ptrCount === 1) {
          primaryPtrId = ev.pointerId;
          startX = lastX = ev.clientX;
          startY = lastY = ev.clientY;
          movedDuringGesture = false;
          mapGestureDragged = false;
          const nowT = Date.now();
          const distPrev = Math.hypot(ev.clientX - lastTapX, ev.clientY - lastTapY);
          isDoubleTapZoom = (nowT - lastTapTs) < 320 && distPrev < 48;
        } else {
          isDoubleTapZoom = false;
        }
      });

      mapCanvasWrap.addEventListener('pointermove', function (ev) {
        if (!activePtrs[ev.pointerId]) return;
        activePtrs[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
        if (Object.keys(activePtrs).length !== 1 || ev.pointerId !== primaryPtrId) return;
        const dx = ev.clientX - lastX;
        const dy = ev.clientY - lastY;
        const totalDist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
        if (totalDist > 6) {
          movedDuringGesture = true;
          mapGestureDragged = true;
        }
        if (movedDuringGesture && map) {
          if(flight?.active)flight.orient(dx,dy);
          else if (isDoubleTapZoom) {
            // Double-tap + vertical drag: silky 1-finger Pokémon GO zoom!
            const nextZ = Math.max(16.5, Math.min(18.5, map.getZoom() + dy * 0.012));
            map.setZoom(nextZ);
            if (!flight?.active && walker && camConfig.locked) map.setCenter([walker.lon, walker.lat]);
          } else {
            // 1-finger horizontal drag: silky Pokémon GO orbit rotation (restored natural direction!)
            const nextBearing = map.getBearing() + dx * 0.42;
            map.setBearing(nextBearing);
            if (!flight?.active && walker && camConfig.locked) map.setCenter([walker.lon, walker.lat]);
          }
        }
        lastX = ev.clientX;
        lastY = ev.clientY;
      });

      function endMapPtr(ev) {
        delete activePtrs[ev.pointerId];
        if (ev.pointerId === primaryPtrId) {
          const wasQuickTap = !movedDuringGesture;
          if (wasQuickTap) {
            const nowT = Date.now();
            if (isDoubleTapZoom && map && walker) {
              // Quick double-tap without drag toggles a clean zoom step
              const targetZ = map.getZoom() > 17.8 ? 17.0 : Math.min(18.5, map.getZoom() + 0.75);
              if(!flight?.active)map.easeTo({ zoom: targetZ, center: [walker.lon, walker.lat], duration: 200 });
              lastTapTs = 0;
            } else {
              lastTapTs = nowT;
              lastTapX = ev.clientX;
              lastTapY = ev.clientY;
            }
          }
          primaryPtrId = null;
          isDoubleTapZoom = false;
        }
      }
      mapCanvasWrap.addEventListener('pointerup', endMapPtr);
      mapCanvasWrap.addEventListener('pointercancel', endMapPtr);
    }
    map.on('zoom', updateMapZoomScale);
    map.on('zoomend', function () {
      customZoomTarget = null;
      updateMapZoomScale();
      if (!flight?.active && !pinching && !encounterScene.active && camConfig.locked && walker) map.setCenter([walker.lon, walker.lat]);
    });
    map.on('pitch', function () {
      updateLiveHorizonForPitch();
      syncOverlayCamera();
    });
    map.on('move', function () {
      updateSpriteDepthSorting();
      syncOverlayCamera();
    });
    // Once vector buildings & water finish streaming in, verify newly placed assets ONCE (never move verified assets while walking!)
    map.on('idle', function () {
      if (encounterScene.active || !worldAssets.length) return;
      const keep = [];
      worldAssets.forEach(function (a) {
        if (a.kind==='water_ripple' || a.buildingVerified) {
          keep.push(a);
          return;
        }
        a.buildingVerified = true;
        if (isPointOnBuilding(a.lat, a.lon)) {
          const openPt = findEnvironmentPoint(a.lat, a.lon, false, 8, 32);
          if (openPt) {
            a.lat = openPt.lat;
            a.lon = openPt.lon;
            if (a.marker) a.marker.setLngLat([a.lon, a.lat]);
            keep.push(a);
          } else {
            if (a.marker) a.marker.remove();
          }
        } else {
          keep.push(a);
        }
      });
      worldAssets = keep;
    });
    syncOverlayCamera();
    updateMapZoomScale();
    updateCameraLockState(false);

    applyCameraPerspective(false);
    updateSpriteDepthSorting();
    updateRedSpriteDom();
    updatePartnerFollow(walker.lat, walker.lon);
    // Preload water tile for initial position before placing sparse biome-accurate objects
    WorldApi.detectWaterFromMapTile(walker.lat, walker.lon).then(function () {
      populateWorldAssetsAround(walker.lat, walker.lon, true);
    });

    // Fishing owns its full-screen taps. Only developers can teleport from the map.
    map.on('click', function (ev) {
      if (mapGestureDragged) {
        mapGestureDragged = false;
        return;
      }
      if (trip || flight?.active || nestScene.active || fieldMoves.active || fishingSession) return;
      if (!state.devMode || !state.allowMapTeleport) return;
      const clickLat = ev.lngLat.lat;
      const clickLon = ev.lngLat.lng;
      walker.teleportTo(clickLat, clickLon, false);
      $('input-lat').value = clickLat.toFixed(5);
      $('input-lon').value = clickLon.toFixed(5);
      loadRealDataForCoords(clickLat, clickLon, 'Map Click', null);
    });
  }

  function drawExploredGridCell(lat, lon) {
    if (!map) return;
    const b = WorldApi.getGridCellBounds(lat, lon);
    if (exploredCellIdsSeen[b.id]) return;
    exploredCellIdsSeen[b.id] = true;
    exploredCellFeatures.push({
      type: 'Feature',
      properties: { kind: 'explored', id: b.id },
      geometry: {
        type: 'Polygon',
        coordinates: [[[b.west, b.south], [b.east, b.south], [b.east, b.north], [b.west, b.north], [b.west, b.south]]]
      }
    });
    if (exploredCellFeatures.length > 150) {
      const removed = exploredCellFeatures.shift();
      delete exploredCellIdsSeen[removed.properties.id];
    }
    if (state.devMode && $('ctrl-tile-grid').checked) updateMapOverlayGeoJson();
  }

  // Dust and rain are occasional accents. A wake follows actual surf distance.
  const stepTrail=new Set();
  let nextStepEffectAt=0, lastWake=null;
  function fieldStep(now,lat,lon){
    if(activeEncounter || fishingSession || encounterScene.active ||
       document.hidden || stepTrail.size>=3 || !walker)return;
    const distance=111320*Math.hypot(lat-redLastLat,(lon-redLastLon)*Math.cos(lat*Math.PI/180));
    if(distance>18){lastWake=null;return}
    if(!distance || global.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
    const mode=getRedSpriteMode();
    if(mode!=='surf'){
      lastWake=null;
      if(walker.pace==='transit')return;
    }
    const kind=mode==='surf'?'wake':env.thunderstorm||env.weather==='rain'?'drop':
      (mode==='run' || (mode==='normal' && env.biome==='desert')) && env.weather!=='snow' && !env.snowDepthM?'dust':null;
    if(!kind)return;
    let anchor={lat:redLastLat,lon:redLastLon};
    if(kind==='wake'){
      if(lastWake && (now-lastWake.ts>4000 || WorldApi.haversineMeters(lastWake.lat,lastWake.lon,lat,lon)>24))lastWake=null;
      if(lastWake && (now-lastWake.ts<520 || WorldApi.haversineMeters(lastWake.lat,lastWake.lon,lat,lon)<1.25))return;
      // Start each expanding ring at the waterline and leave it anchored there.
      anchor=lastWake={lat,lon,ts:now};
    }else{
      if(now<nextStepEffectAt)return;
      nextStepEffectAt=now+2500+Math.random()*2000;
    }
    const pin=createGlMarker(anchor.lat,anchor.lon,'<i class="step-fx step-'+kind+'" aria-hidden="true"></i>',
      {flat:kind==='wake',zIndex:3});
    stepTrail.add(pin);
    const clear=()=>{if(stepTrail.delete(pin))pin.remove()};
    pin.getElement().addEventListener('animationend',clear,{once:true});
    setTimeout(clear,1850);
  }

  function updateMapVisuals(lat, lon, panToCenter, screenDx, screenDy) {
    if (!map || !mapMarker) return;
    const now = Date.now();

    if (redLastLat !== null && redLastLon !== null && !panToCenter) {
      const hasScreenDir = typeof screenDx === 'number' && typeof screenDy === 'number' && (Math.abs(screenDx) > 0.12 || Math.abs(screenDy) > 0.12);
      const dLat = lat - redLastLat;
      const dLon = lon - redLastLon;
      const movedEnough = hasScreenDir || Math.abs(dLat) > 3e-6 || Math.abs(dLon) > 3e-6;
      if (movedEnough) {
        // Directional hysteresis (1.22x bias toward current axis) stops Red from jitter-rotating near 45° diagonals!
        const curHoriz = redDir === 'left' || redDir === 'right';
        if (hasScreenDir) {
          const ax = Math.abs(screenDx);
          const ay = Math.abs(screenDy);
          if (curHoriz ? (ay > ax * 1.22) : (ay * 1.22 >= ax)) {
            redDir = screenDy >= 0 ? 'up' : 'down';
          } else {
            redDir = screenDx >= 0 ? 'right' : 'left';
          }
        } else {
          const ax = Math.abs(dLon);
          const ay = Math.abs(dLat);
          if (curHoriz ? (ay > ax * 1.22) : (ay * 1.22 >= ax)) {
            redDir = dLat >= 0 ? 'up' : 'down';
          } else {
            redDir = dLon >= 0 ? 'right' : 'left';
          }
        }
        const stepIntervalMs = (walker && (walker.joySpeedMs >= 2.8 || walker.speedMs >= 1.9)) ? 105 : 155;
        if (redStepToggle === 0 || (now - redLastStepTs) >= stepIntervalMs) {
          redStepToggle = redStepToggle === 1 ? 2 : 1;
          redLastStepTs = now;
        }
        redLastMoveTs = now;
        updateRedSpriteDom(now);
      }
      // A steady stream of small GPS updates can move the rider several
      // metres without any individual update clearing the turn threshold.
      if(movedEnough || (surfProbe.wet && (dLat || dLon)))fieldStep(now,lat,lon);
    } else if (panToCenter) {
      lastWake=null;
      isPlayerOnWaterLive(true);
      updateRedSpriteDom(now);
    }
    redLastLat = lat;
    redLastLon = lon;

    if(!fishingSession) mapMarker.setLngLat([lon, lat]);
    GbaAssets.setFlowerPosition(map,lat,lon);
    updatePartnerFollow(lat, lon);
    // Throttle GeoJSON overlay rebuilds cleanly (110ms keeps dotted bike/transit trails silky smooth!)
    if (panToCenter || now - lastOverlayUpdateTs >= (walker && walker.pace === 'transit' ? 220 : 110)) {
      lastOverlayUpdateTs = now;
      updateMapOverlayGeoJson();
    }
    // Smooth center update (setCenter never conflicts with bearing/pitch/padding like jumpTo!)
    if (!flight?.active && !pinching && !encounterScene.active && (camConfig.locked || panToCenter)) {
      map.setCenter([lon, lat]);
    }
    updateSpriteDepthSorting();
  }

  function bindJoystickPad() {
    const pad = $('joystick-pad');
    const knob = $('joystick-knob');
    let dragging = false;
    const maxR = 34;

    function updateFromClient(clientX, clientY) {
      const rect = pad.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = 'translate(calc(-50% + ' + dx.toFixed(1) + 'px), calc(-50% + ' + dy.toFixed(1) + 'px))';
      // Screen Y is down, North is up -> invert dy
      walker.setJoystickVector(dx / maxR, -dy / maxR);
    }

    function stopDrag() {
      if (!dragging) return;
      dragging = false;
      knob.style.transform = 'translate(-50%, -50%)';
      walker.setJoystickVector(0, 0);
    }

    pad.addEventListener('pointerdown', function (ev) {
      dragging = true;
      pad.setPointerCapture(ev.pointerId);
      updateFromClient(ev.clientX, ev.clientY);
    });
    pad.addEventListener('pointermove', function (ev) {
      if (dragging) updateFromClient(ev.clientX, ev.clientY);
    });
    pad.addEventListener('pointerup', stopDrag);
    pad.addEventListener('pointercancel', stopDrag);
  }

  // Only defer movement bookkeeping. Purchases, catches, imports, pagehide and
  // visibility changes still save immediately. Read the current state on flush.
  let movementSaveTimer = null;
  function scheduleMovementSave() {
    if (movementSaveTimer !== null) return;
    movementSaveTimer = setTimeout(function () {
      movementSaveTimer = null;
      if (state && state.started) Storage.save(state);
    }, 1800);
  }

  function handleWalkerSpeedTick(tick) {
    const sp = state.stats.speedProfile;
    if (!sp) return;

    if (tick.speedKmh > (sp.peakSpeedKmh || 0)) {
      sp.peakSpeedKmh = tick.speedKmh;
    }
    if (sp.timeByBandSec && typeof sp.timeByBandSec[tick.band] === 'number') {
      sp.timeByBandSec[tick.band] = +(sp.timeByBandSec[tick.band] + tick.dtSec).toFixed(1);
    }

    // Log a compact speed sample every 5 seconds while moving (keeps last 60 samples)
    const now = Date.now();
    if (tick.speedMs >= 0.35 && now - lastSampleLogTs >= 5000) {
      lastSampleLogTs = now;
      sp.recentSamples.push({ ts: now, speedMs: tick.speedMs, speedKmh: tick.speedKmh, band: tick.band });
      if (sp.recentSamples.length > 60) sp.recentSamples.shift();
    }

    speedSaveAccumSec += tick.dtSec;
    if (speedSaveAccumSec >= 10 && state.started) {
      speedSaveAccumSec = 0;
      scheduleMovementSave();
    }

    document.body.classList.toggle('quiet-cover',stillnessAccumSec>=55&&tick.speedMs<.35);
    // Biome-Specific Sustained Stillness Encounters: stay calmly still (< 0.35 m/s) for ~65s to draw out shy/patient Pokémon!
    if (!Opening.guided(state)&&isGameStarted() && !document.hidden && !isAnyUiOverlayOpen() && walker && map && now >= spawnGraceUntil && now >= postEncounterCooldownUntil) {
      if (tick.speedMs < 0.35 && (!walker.joyVec || (walker.joyVec.x === 0 && walker.joyVec.y === 0))) {
        stillnessAccumSec += tick.dtSec;
        const stillCooldownOk = (now - lastStillnessSpawnAt) > 145000;
        const targetStillSec = Math.max(12, debugConfig.stillnessSec || 65);
        if (stillnessAccumSec >= targetStillSec && stillCooldownOk && $('ctrl-auto-spawn-map') && $('ctrl-auto-spawn-map').checked) {
          stillnessAccumSec = 0;
          lastStillnessSpawnAt = now;
          const stillEnc = Ecology.rollStillnessEncounter(env);
          if (stillEnc && stillEnc.species) {
            const cover=!env.onWater&&worldAssets.find(a=>['cut_bush','headbutt_tree','berry_tree'].includes(a.kind)&&WorldApi.haversineMeters(walker.lat,walker.lon,a.lat,a.lon)<65);
            const ptS = cover?randomPointAround(cover.lat,cover.lon,2,5):randomPointAround(walker.lat, walker.lon, 26, 46);
            const arrived=spawnWildOnMap(false, null, {
              speciesId: stillEnc.speciesId,
              lat: ptS.lat,
              lon: ptS.lon,
              reason: 'Sustained Stillness (' + (env.biome || 'area') + ')'
            });
            if(arrived&&cover){
              arrived.emergeFrom={lat:cover.lat,lon:cover.lon};
              const leaf=cover.marker?.getElement()?.querySelector('img');
              if(leaf&&!PokeEco.shortMotion)leaf.animate([{rotate:'0deg'},{rotate:'-8deg'},{rotate:'8deg'},{rotate:'-5deg'},{rotate:'0deg'}],490);
            }
            if(arrived)showToast('Your quiet stillness drew out a cautious wild ' + stillEnc.species.name + ' nearby!', 'encounter');
          }
        }
      } else {
        stillnessAccumSec = 0;
      }
    } else if (tick.speedMs >= 0.35) {
      stillnessAccumSec = 0;
    }
  }

  // Visits borrow the full field. The real WalkerEngine continues to own its
  // GPS watch and its anchor, while field interactions use a stationary fix.
  let trip=null;
  function beginFlightVisit([lon,lat],site){
    savePersistedSpawns();
    const park=list=>{
      const parked=[];
      for(let i=list.length-1;i>=0;i--){
        const item=list[i],where=item.data||item;
        if(WorldApi.haversineMeters(lat,lon,where.lat,where.lon)<=210)continue;
        item.marker?.remove();parked.push(item);list.splice(i,1);
      }
      return parked;
    };
    const environment=Object.fromEntries(Object.entries(env).filter(([key])=>Object.getOwnPropertyDescriptor(env,key).writable));
    trip={real:walker,environment,forecast:localForecast,firstWildAt,lastFetchedCellId,
      wild:park(mapSpawns),assets:park(worldAssets),trainers:park(trainerNpcs),visitors:park(pokeCenterMarkers)};
    walker=Object.assign(new PokeEco.WalkerEngine({}),{lat,lon,anchorLat:lat,anchorLon:lon,trail:[[lat,lon]]});
    Object.assign(env,{lat,lon,gridCell:WorldApi.getGridCell(lat,lon).id,biome:site.biome,onWater:site.onWater,nearWater:site.nearWater,
      osmTags:WorldApi.cachedHabitat(lat,lon)?.osmTags||[],movement:'still',uncharted:false});
    firstWildAt=0;
    partnerLat=partnerLon=null;
    updateMapBoundsAround(lat,lon,true);
    updateMapVisuals(lat,lon,true);
    recomputeAndRender();
    populateWorldAssetsAround(lat,lon,false);
    updateVisitors(true);
    if(!mapSpawns.length)populateTileWildPokemon(lat,lon,true);
    loadRealDataForCoords(lat,lon,'Fly visit',null);
  }
  function endFlightVisit(){
    if(!trip)return;
    const home=trip;
    trip=null;locationRequest++;
    walker=home.real;
    firstWildAt=home.firstWildAt;lastFetchedCellId=home.lastFetchedCellId;
    localForecast=home.forecast;
    Object.assign(env,home.environment);
    const {lat,lon}=walker;
    const refresh=WorldApi.haversineMeters(lat,lon,env.lat,env.lon)>100;
    Object.assign(env,{lat,lon,gridCell:WorldApi.getGridCell(lat,lon).id});
    const restore=(parked,list)=>{
      for(const item of parked){
        const where=item.data||item;
        if(where.expiresAt<Date.now()||item.departAt<Date.now()||
          WorldApi.haversineMeters(lat,lon,where.lat,where.lon)>260||
          list.some(other=>other.id===item.id||item.storyVisit&&other.storyVisit&&other.kind===item.kind))continue;
        item.marker?.addTo(map);list.push(item);
      }
    };
    cleanupExpiredMapSpawns(true);pruneTravelers(lat,lon);
    restore(home.wild,mapSpawns);restore(home.assets,worldAssets);
    restore(home.trainers,trainerNpcs);restore(home.visitors,pokeCenterMarkers);
    partnerLat=partnerLon=null;
    updateMapVisuals(lat,lon,true);
    syncControlsFromEnv();recomputeAndRender();
    populateWorldAssetsAround(lat,lon,false);
    state.lastLat=lat;state.lastLon=lon;
    savePersistedSpawns();
    if(refresh)loadRealDataForCoords(lat,lon,'Live Adaptive GPS',null);
  }

  function handleWalkerPosition(pos) {
    if(trip)return;
    if (!fieldReady) {
      if(pos.source!=='gps-initial' && !(state.devMode&&pos.source==='teleport'))return;
      fieldReady = true;
      PokeEco.Grass.start(walker.lat,walker.lon);
      document.body.classList.remove('awaiting-location');
      $('location-gate').hidden = true;
      firstWildAt=fieldStart();
      initMapWindow();
      startMapSpawner();
      startPeriodicEnvRefresh();
      walker.startTickLoop();
      bindJoystickPad();
    }
    const jumpDistM = (prevWalkerLat !== null && prevWalkerLon !== null)
      ? WorldApi.haversineMeters(prevWalkerLat, prevWalkerLon, pos.lat, pos.lon)
      : 99999;
    if (prevWalkerLat!==null && prevWalkerLon!==null && jumpDistM>.02 && jumpDistM<60) {
      travelBearing=Math.atan2((pos.lon-prevWalkerLon)*Math.cos(pos.lat*Math.PI/180),pos.lat-prevWalkerLat);
    }
    prevWalkerLat = pos.lat;
    prevWalkerLon = pos.lon;

    const cell = WorldApi.getGridCell(pos.lat, pos.lon);
    env.lat = pos.lat;
    env.lon = pos.lon;
    env.gridCell = cell.id;
    $('input-lat').value = pos.lat.toFixed(5);
    $('input-lon').value = pos.lon.toFixed(5);

    // Record exact distance per speed band (walking / running / cycling / transit)
    const sp = state.stats.speedProfile;
    if (sp && pos.rawMovedM > 0 && sp.distanceByBandM && typeof sp.distanceByBandM[pos.speedBand] === 'number') {
      sp.distanceByBandM[pos.speedBand] = +(sp.distanceByBandM[pos.speedBand] + pos.rawMovedM).toFixed(1);
    }
    if (sp && pos.speedKmh > (sp.peakSpeedKmh || 0)) {
      sp.peakSpeedKmh = pos.speedKmh;
    }

    const isTeleportGlide = pos.source === 'teleport-glide';
    const isTeleportArrive = pos.source === 'teleport-arrive';
    const isAnyTeleport = pos.source === 'teleport' || isTeleportGlide || isTeleportArrive;
    if(isAnyTeleport||pos.source==='joystick')PokeEco.Walks.finish(state);

    // Accumulate walked distance & steps into local save
    const actualMovedM = pos.rawMovedM || pos.movedM || 0;
      updateCycling(pos,actualMovedM);
    if (actualMovedM > 0) {
      // Separate the tracks on opposite banks, even for a narrow crossing.
      const redModeNow = getRedSpriteMode();
      const isSurfTrail = redModeNow === 'surf' || redModeNow === 'surf_fish';
        const isFastTrail=redModeNow==='bike';
      if(isSurfTrail || isAnyTeleport){
        if(fadingTrailPts.length && fadingTrailPts.at(-1).mode!=='break')
          fadingTrailPts.push({mode:'break',ts:Date.now()});
        if(isAnyTeleport)lastWake=null;
      }else{
        const lastTp = fadingTrailPts.length ? fadingTrailPts[fadingTrailPts.length - 1] : null;
        const stepSpacingM = isFastTrail ? 2.5 : 3.2;
        const distFromLast = lastTp && lastTp.mode!=='break' ? WorldApi.haversineMeters(lastTp.lat,lastTp.lon,pos.lat,pos.lon) : 999;
        if (!lastTp || distFromLast >= stepSpacingM) {
          const modeStr = isFastTrail ? 'bike' : 'walk';
          const cosL = Math.max(0.2, Math.cos((pos.lat * Math.PI) / 180));
          const nowT = Date.now();
          // If a larger GPS step arrived (e.g. while walking during a catch screen!), interpolate smooth intermediate footsteps!
          if (lastTp && lastTp.mode!=='break' && distFromLast > stepSpacingM * 1.8 && distFromLast <= 380) {
            const steps = Math.min(60, Math.floor(distFromLast / stepSpacingM));
            for (let si = 1; si <= steps; si++) {
              const frac = si / steps;
              const iLat = lastTp.lat + (pos.lat - lastTp.lat) * frac;
              const iLon = lastTp.lon + (pos.lon - lastTp.lon) * frac;
              stepFootSide = -stepFootSide;
              const footOffI = isFastTrail ? 0 : (stepFootSide * 0.9);
              fadingTrailPts.push({
                lat: iLat,
                lon: iLon + footOffI / (111320 * cosL),
                ts: nowT,
                mode: modeStr
              });
            }
          } else {
            stepFootSide = -stepFootSide;
            const footOff = isFastTrail ? 0 : (stepFootSide * 0.9);
            fadingTrailPts.push({
              lat: pos.lat,
              lon: pos.lon + footOff / (111320 * cosL),
              ts: nowT,
              mode: modeStr
            });
          }
          while (fadingTrailPts.length > 260) fadingTrailPts.shift();
        }
      }
    }
    if (!Opening.guided(state)&&pos.movedM > 0 && state.started) {
      // Universal Distance Service handles total/daily distance, Egg countdown acceleration (-5m per 100m), & Partner-only Friendship!
      if (pos.speedBand === 'walking' || pos.speedBand === 'running') {
        const distSrc = pos.source === 'joystick' ? 'joystick' : 'live_gps';
        if (!state.activeIdleSession?.trailId && DistanceService && typeof DistanceService.recordDistanceWalked === 'function') {
          if(!isAnyTeleport)DistanceService.recordDistanceWalked(state, pos.movedM, distSrc, pos.travelSpeedMs ?? pos.speedMs);
        }
      }
      // Rare 5% organic Partner Souvenir / Present discovery while walking (max 1–2×/day, checked every ~10 min)
      const nowPick = Date.now();
      if (!partnerPickupAnim && nowPick - lastAutoPickupCheckAt > 600000) {
        lastAutoPickupCheckAt = nowPick;
        const closeFriend=(getLeadPartner()?.friendship||0)>=200;
        if(Math.random()<(closeFriend ? .10 : .05))startPartnerSouvenirPickup(false);
      }
      fractionalMetersBuffer += pos.movedM;
      if (fractionalMetersBuffer >= 5) {
        const addM = Math.floor(fractionalMetersBuffer);
        fractionalMetersBuffer -= addM;
        state.stats.steps = (state.stats.steps || 0) + Math.round(addM * 1.32);
        scheduleMovementSave();
      }
    }

    // Recalculate tight ~350m MapLibre maxBounds cleanly whenever player moves >100m or teleports
    if (!encounterScene.active) updateMapBoundsAround(pos.lat, pos.lon, pos.source === 'teleport' || isTeleportArrive || pos.source === 'gps-initial');

    // Track 100m Fog of War ("Uncharted Grass") tiles
    let isNewTile = false;
    if (indexedTiles !== state.exploredTiles) {
      indexedTiles = state.exploredTiles;
      exploredIndex = new Set(indexedTiles);
    }
    if (!exploredIndex.has(cell.id)) {
      exploredIndex.add(cell.id);
      state.exploredTiles.push(cell.id);
      if (state.started) {
        state.stats.unchartedFinds = (state.stats.unchartedFinds || 0) + 1;
        scheduleMovementSave();
      }
      isNewTile = true;
    }
    drawExploredGridCell(pos.lat, pos.lon);
    updateMapVisuals(pos.lat, pos.lon, pos.source === 'teleport' || pos.source === 'gps-initial', pos.screenDx, pos.screenDy);
    if (isTeleportArrive) {
      redStepToggle = 0;
      updateRedSpriteDom(Date.now());
    }

    // Persist last known player location so reloading the page restores your exact spot & nearby spawns!
    if (state.started && typeof pos.lat === 'number' && typeof pos.lon === 'number') {
      const prevSavedDist = (typeof state.lastLat === 'number' && typeof state.lastLon === 'number')
        ? WorldApi.haversineMeters(state.lastLat, state.lastLon, pos.lat, pos.lon)
        : 9999;
      if (prevSavedDist >= 8 || pos.source === 'gps-initial' || pos.source === 'teleport' || isTeleportArrive) {
        state.lastLat = pos.lat;
        state.lastLon = pos.lon;
        scheduleMovementSave();
      }
    }

    const isFarJump = (pos.source === 'gps-initial' && jumpDistM > 220) || (pos.source === 'teleport' && jumpDistM > 260);
    if (isFarJump && pos.source!=='gps-initial') {
      clearAllMapSpawns();
      savePersistedSpawns();
    } else {
      if (pos.source === 'gps-initial' && mapSpawns.length === 0) {
        restorePersistedSpawns();
      }
      cleanupExpiredMapSpawns();
      if (!flight?.active&&!isAnyTeleport) checkMapSpawnCollisions(pos.lat, pos.lon);
    }

    if (pos.source === 'gps-initial') {
      loadRealDataForCoords(pos.lat, pos.lon, 'Live Adaptive GPS', null);
      return;
    }

    // Sync movement pace into ecology engine (running/cycling map to brisk for now)
    const mappedMove = walker.pace === 'still' ? 'still' : (walker.pace === 'running' || walker.pace === 'cycling') ? 'brisk' : 'walking';
    let needsRecompute = false;
    if (env.movement !== mappedMove) {
      env.movement = mappedMove;
      $('ctrl-movement').value = mappedMove;
      needsRecompute = true;
    }
    if(isNewTile&&!isAnyTeleport)recent().explore=Date.now();
    if (isNewTile && !env.uncharted && !isAnyTeleport) {
      env.uncharted = true;
      $('ctrl-uncharted').checked = true;
      needsRecompute = true;
      setStatus('Entered Uncharted 100m Tile (' + cell.id + ')! Slight rare encounter boost active (×1.55).');
    }

    // Entered a different 100m tile -> clear Uncharted boost if already explored, materialize static assets & roll 1-3 wild Pokémon!
    const crossedIntoNewTile = cell.id !== lastTileId;
    if (crossedIntoNewTile && !isTeleportGlide) {
      lastTileId = cell.id;
      pruneTravelers(pos.lat, pos.lon);
      if (!isNewTile && env.uncharted) {
        env.uncharted = false;
        $('ctrl-uncharted').checked = false;
        needsRecompute = true;
      }
      if (!isAnyTeleport && pos.source !== 'gps-initial' && pos.source !== 'gps-refine') {
        refreshMovementAssets();
        populateTileWildPokemon(pos.lat, pos.lon);
      }
    }

    // Auto-fetch OSM + Weather ONLY when actively moving into a genuinely new 100m cell (or arriving from short glide!)
    if (!isTeleportGlide && $('ctrl-auto-fetch-walk').checked && cell.id !== lastFetchedCellId && pos.source !== 'teleport' && (walker.pace !== 'still' || isTeleportArrive)) {
      if (isTeleportArrive) loadRealDataForCoords(pos.lat, pos.lon, 'Map Move', null);
      else requestMovementRefresh();
      if (needsRecompute) recomputeAndRender();
    } else if (needsRecompute && !isTeleportGlide) {
      recomputeAndRender();
    }
  }

  let lastTelemetryPaint = -Infinity;
  let poorFix=false;
  function renderWalkerTelemetry(snap) {
    poorFix=snap.accuracyM>35;
    if (!fieldReady) return;
    if (!state.devMode && activeTab !== 'ecology') return;
    if (performance.now() - lastTelemetryPaint < 350) return;
    lastTelemetryPaint = performance.now();
    const api = WorldApi.getTelemetry();
    const sp = (state.stats && state.stats.speedProfile) || { peakSpeedKmh: 0, distanceByBandM: {}, recentSamples: [] };
    const dBand = sp.distanceByBandM || {};
    const totalDistM = (state.stats && state.stats.distanceMeters) || snap.sessionDistanceM;
    const totalSteps = (state.stats && state.stats.steps) || Math.round(snap.sessionDistanceM * 1.32);

    const bandLabels = {
      still: 'STILL (' + snap.stillSeconds + 's' + (snap.stillSeconds >= 30 ? ' · SLEEP MODE' : '') + ')',
      walking: 'WALKING',
      running: 'RUNNING / BRISK',
      cycling: 'CYCLING / BIKE',
      transit: 'TRANSIT (>30 km/h)'
    };

    $('walker-telemetry').innerHTML =
      '<strong>Pos:</strong> ' + snap.lat.toFixed(5) + ', ' + snap.lon.toFixed(5) +
      ' · <strong>Speed:</strong> ' + snap.speedMs + ' m/s (' + snap.speedKmh + ' km/h) · <strong>Band:</strong> ' + (bandLabels[snap.pace] || snap.pace) + '<br/>' +
      '<strong>Speed Record:</strong> Peak ' + (sp.peakSpeedKmh || 0).toFixed(1) + ' km/h · ' +
      'Walk ' + ((dBand.walking || 0) / 1000).toFixed(2) + 'km · ' +
      'Run ' + ((dBand.running || 0) / 1000).toFixed(2) + 'km · ' +
      'Bike ' + ((dBand.cycling || 0) / 1000).toFixed(2) + 'km · ' +
      'Transit ' + ((dBand.transit || 0) / 1000).toFixed(2) + 'km<br/>' +
      '<strong>Steps:</strong> ~' + totalSteps.toLocaleString() + ' (' + (totalDistM / 1000).toFixed(2) + ' km) · ' +
      '<strong>100m Tiles:</strong> ' + state.exploredTiles.length + ' · ' +
      '<strong>GPS:</strong> ' + (snap.gpsActive ? 'ON (' + snap.pollIntervalSec + 's poll)' : 'OFF') +
      (snap.accuracyM !== null ? ' · ±' + snap.accuracyM + 'm' : '') +
      ' (Ok: ' + snap.acceptedFixes + ' / Dropped: ' + snap.droppedFixes + ')<br/>' +
      '<strong>Data Usage:</strong> ~' + api.estimatedKb + ' KB · ' +
      'OSM: ' + api.osmApiCalls + ' calls (' + api.osmCacheHits + ' cached) · ' +
      'Weather: ' + api.weatherApiCalls + ' calls (' + api.weatherCacheHits + ' cached)' +
      (snap.note ? '<br/><em>' + escapeHtml(snap.note) + '</em>' : '');
  }

  function toggleLiveGps() {
    if (!walker) return;
    if (walker.gpsActive) {
      walker.stopLiveGps();
      $('btn-live-gps').textContent = 'Start Adaptive Live GPS';
      setStatus('Live Adaptive GPS stopped. You can use the Virtual Joystick or click the map.');
    } else {
      const ok = walker.startLiveGps();
      if (ok) {
        $('btn-live-gps').textContent = 'Stop Live GPS';
        setStatus('Adaptive Live GPS active (35m accuracy gate, 12m dead-zone, 6s walking / 18s stillness).');
      }
    }
  }

  let placeRequest = 0;
  function showLandmarks(query) {
    const box = $('place-results');
    box.replaceChildren();
    box.hidden = true;
    if (!state.devMode) return false;
    const generation = $('stars-generation').value;
    const results = (generation && !query ? PokeEco.FieldRules.sites : PokeEco.FieldRules.landmarkMatches(query))
      .filter(site => generation === 'all' || PokeEco.FieldRules.matchesGeneration(site.id,generation));
    for (const site of results) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'place-result-btn';
      const title = document.createElement('strong');
      const note = 'Star only · future encounter';
      title.textContent = site.name + ' · ' + note;
      btn.append(title, document.createElement('br'), site.place + ', ' + site.country);
      btn.onclick = () => {
        if (!state.devMode) return;
        placeRequest++;
        selectPlaceResult({...site,shortName:site.place});
        $('play-tools-drawer').hidden = true;
      };
      box.appendChild(btn);
    }
    box.hidden = !results.length;
    return results.some(site=>site.name.toLowerCase()===query.toLowerCase());
  }

  function handleSearchPlace() {
    const request = ++placeRequest;
    const query = ($('input-place').value || '').trim();
    const box = $('place-results');
    if (!query) {
      setStatus('Enter a place name to search (e.g. "Central Park, New York" or "Gamla Uppsala").');
      return;
    }
    if (showLandmarks(query) || $('stars-generation').value) {
      if (box.hidden) setStatus('No matching stars. Choose Search places or Pokémon to search all locations.');
      return;
    }
    setStatus('Searching OpenStreetMap for "' + query + '"...');
    box.hidden = true;
    box.innerHTML = '';

    WorldApi.searchPlaceName(query)
      .then(function (results) {
        if (request !== placeRequest) return;
        if (!results.length) {
          setStatus('No locations found for "' + query + '". Try adding a city or country name.');
          return;
        }
        if (results.length === 1) {
          selectPlaceResult(results[0]);
          return;
        }
        box.innerHTML = '';
        results.forEach(function (r) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'place-result-btn';
          btn.innerHTML =
            '<strong>' + escapeHtml(r.name) + '</strong>' +
            ' <span class="mono">(' + r.lat.toFixed(4) + ', ' + r.lon.toFixed(4) + (r.type ? ' · ' + escapeHtml(r.type) : '') + ')</span>';
          btn.addEventListener('click', function () { selectPlaceResult(r); });
          box.appendChild(btn);
        });
        box.hidden = false;
        setStatus('Found ' + results.length + ' matches for "' + query + '". Pick one below:');
      })
      .catch(function (err) {
        if (request !== placeRequest) return;
        setStatus('Place search failed (' + err.message + '). You can still enter Lat/Lon manually.');
      });
  }

  function selectPlaceResult(place) {
    $('place-results').hidden = true;
    $('input-lat').value = place.lat.toFixed(5);
    $('input-lon').value = place.lon.toFixed(5);
    if (walker) walker.teleportTo(place.lat, place.lon, true);
    loadRealDataForCoords(place.lat, place.lon, 'Place Search (' + place.shortName + ')', place.shortName);
  }

  function fetchForManualCoords() {
    const lat = parseFloat($('input-lat').value.trim());
    const lon = parseFloat($('input-lon').value.trim());
    if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setStatus('Please enter valid Latitude (-90..90) and Longitude (-180..180).');
      return;
    }
    if (walker) walker.teleportTo(lat, lon, true);
    loadRealDataForCoords(lat, lon, 'Coordinates Lookup', null);
  }

  // --- Classic FireRed Location Signboard Controller + Player Category Filter Modal ---
  let lastShownSignKey = '';
  let lastResolvedSign = null;
  let lastOsmForSign = null;
  let lastRevPlaceForSign = null;
  let signRecentShownAt = {};

  const SIGN_PREF_ROWS = [
    { key: 'enabled', label: 'Enable Top Location Signboard', desc: 'Master switch for all arrival & town signboards' },
    { key: 'water', label: 'Oceans, Seas, Lakes & Beaches', desc: 'Pacific Ocean, Atlantic Ocean, lakes, rivers, coastlines' },
    { key: 'city', label: 'Cities, Towns & Villages', desc: 'Córdoba, Villa Carlos Paz, New York, etc.' },
    { key: 'neighborhood', label: 'Neighborhoods & Suburbs', desc: 'Nueva Córdoba, Palermo, Brooklyn, city districts' },
    { key: 'parks', label: 'Parks, Forests & Nature Reserves', desc: 'City parks, woodlands, wetlands & nature areas' },
    { key: 'mountains', label: 'Mountains, Caves & Landforms', desc: 'Peaks, hills, caves, deserts, glaciers & volcanoes' },
    { key: 'landmarks', label: 'Bridges, Museums & Landmarks', desc: 'Named bridges, museums, airports, stadiums & lighthouses' },
    { key: 'regions', label: 'Provinces, States & Countries', desc: 'Regional fallback when exploring rural countryside' }
  ];

  function getLocationSignPrefs() {
    if (!state.locationSignPrefs || typeof state.locationSignPrefs !== 'object') {
      state.locationSignPrefs = {
        enabled: true, water: true, city: true, neighborhood: true,
        parks: true, mountains: true, landmarks: false, regions: true
      };
    }
    return state.locationSignPrefs;
  }

  function openSignPrefsModal() {
    const modal = $('sign-prefs-modal');
    const list = $('sign-prefs-list');
    if (!modal || !list) return;
    if ($('play-tools-drawer')) $('play-tools-drawer').hidden = true;
    const prefs = getLocationSignPrefs();
    list.innerHTML = '';
    SIGN_PREF_ROWS.forEach(function (row) {
      const lbl = document.createElement('label');
      lbl.style.cssText = 'display:flex; align-items:flex-start; gap:8px; padding:6px 8px; border:1px solid #cbd5e1; border-radius:6px; background:#f8fafc; cursor:pointer;' +
        (row.key === 'enabled' ? ' border-color:#2563eb; background:#eff6ff;' : (!prefs.enabled ? ' opacity:0.55;' : ''));
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = prefs[row.key] !== false;
      cb.disabled = row.key !== 'enabled' && !prefs.enabled;
      cb.style.marginTop = '3px';
      cb.addEventListener('change', function () {
        prefs[row.key] = !!cb.checked;
        Storage.save(state);
        if (row.key === 'enabled') openSignPrefsModal();
      });
      const txt = document.createElement('div');
      txt.innerHTML = '<div style="font-weight:700; font-size:15px; color:#0f172a; line-height:1.15;">' + escapeHtml(row.label) + '</div>' +
        '<div style="font-size:12px; color:#475569; margin-top:2px;">' + escapeHtml(row.desc) + '</div>';
      lbl.appendChild(cb);
      lbl.appendChild(txt);
      list.appendChild(lbl);
    });
    modal.hidden = false;
  }

  function showLocationSignboard(sign, opts) {
    if (!sign || !sign.title) return;
    lastResolvedSign = sign;
    const o = opts || {};
    if (!isGameStarted() || activeTab !== 'play' || isCatchScreenActive() || (state && state.activeIdleSession)) return;
    const key = String(sign.title).trim().toLowerCase();
    if (!key) return;
    const now = Date.now();

    // Only trigger when first opening/logging in OR when the place genuinely changes!
    if (!o.forceShow && key === lastShownSignKey) return;
    // Boundary anti-bounce: if walking near a border, don't ping-pong back to a place shown <60s ago (far teleports always show!)
    if (!o.forceShow && !o.isTeleport && signRecentShownAt[key] && (now - signRecentShownAt[key]) < 60000) {
      lastShownSignKey = key;
      return;
    }

    lastShownSignKey = key;
    signRecentShownAt[key] = now;

    const el = $('location-signboard');
    const titleEl = $('loc-sign-title');
    const subEl = $('loc-sign-sub');
    if (!el || !titleEl || !subEl) return;

    titleEl.textContent=sign.title;
    subEl.textContent=sign.subtitle||'';
    el.className='location-signboard theme-'+(sign.theme||'urban');
    notices.send({key:'place',hold:true,board:el.id,priority:1,duration:4700,ttl:14000});
  }

  let locationRequest = 0;
  let movementRefreshTimer = null;
  let lastLocationFetch = -Infinity;
  function requestMovementRefresh() {
    if (movementRefreshTimer !== null) return;
    const gap = walker.pace === 'transit' ? 12000 : 2500;
    const delay = Math.max(0, gap - (performance.now() - lastLocationFetch));
    // At the trailing edge always sample the latest position, even after a stop.
    movementRefreshTimer = setTimeout(function () {
      movementRefreshTimer = null;
      if (!walker || !$('ctrl-auto-fetch-walk').checked || state.activeIdleSession) return;
      if (WorldApi.getGridCell(walker.lat, walker.lon).id === lastFetchedCellId) return;
      loadRealDataForCoords(walker.lat, walker.lon, walker.gpsActive ? 'Live Adaptive GPS' : 'Virtual Joystick', null);
    }, delay);
  }

  function loadRealDataForCoords(lat, lon, modeLabel, preferredAreaName) {
    if (!fieldReady) return;
    clearTimeout(movementRefreshTimer);
    movementRefreshTimer = null;
    const request = ++locationRequest;
    lastLocationFetch = performance.now();
    const prevFetchLat = env.lat;
    const prevFetchLon = env.lon;
    const fetchJumpM = (typeof prevFetchLat === 'number' && typeof prevFetchLon === 'number')
      ? WorldApi.haversineMeters(prevFetchLat, prevFetchLon, lat, lon)
      : 99999;
    const cell = WorldApi.getGridCell(lat, lon);
    lastFetchedCellId = cell.id;
    drawExploredGridCell(lat, lon);
    setStatus('Fetching live Open-Meteo Forecast, Elevation, Air Quality & OpenStreetMap map data for ' + (preferredAreaName || (lat.toFixed(4) + ', ' + lon.toFixed(4))) + '...');

    Promise.all([
      WorldApi.fetchLiveWeather(lat, lon),
      WorldApi.fetchOsmBiome(lat, lon),
      WorldApi.detectWaterFromMapTile(lat, lon),
      WorldApi.fetchReversePlace ? WorldApi.fetchReversePlace(lat, lon) : Promise.resolve(null)
    ]).then(async function (res) {
      if(PokeEco.clock.paused)await new Promise(resolve=>setTimeout(resolve,0));
      if (request !== locationRequest) return;
      const w = res[0];
      const o = Object.assign({}, res[1]);
      const tw = res[2] || { checked: false, onWater: false, nearWater: false };
      const revPlace = res[3] || null;
      const now = new Date();
      const moon = WorldApi.getMoonPhase(now);

      // Fuse universal Map Tile water pixel detection with OSM tags so open oceans,
      // seas, huge lakes, reservoirs & rivers ALWAYS detect accurately!
      const rawJoined = (o.rawOsmTags || []).join(' ').toLowerCase();
      const osmSaltHint =
        o.biome === 'saltwater' || o.biome === 'beach' ||
        o.osmTags.indexOf('pier') !== -1 ||
        rawJoined.indexOf('coastline') !== -1 ||
        rawJoined.indexOf('natural=bay') !== -1 ||
        rawJoined.indexOf('water=sea') !== -1 ||
        rawJoined.indexOf('water=ocean') !== -1;
      const osmFreshHint =
        o.biome === 'freshwater' ||
        o.osmTags.indexOf('pond_river') !== -1 ||
        o.osmTags.indexOf('waterfall') !== -1 ||
        o.osmTags.indexOf('fountain') !== -1;

      const renderedWaterHit = !o.onBridge && isPointOnRenderedWater(lat, lon, false) === true;
      if (o.onBridge) {
        // Walking across a mapped bridge span (e.g. Brooklyn Bridge): never let the water underneath overwrite the bridge deck!
        o.onWater = false;
        if (tw.checked && (tw.onWater || tw.nearWater)) o.nearWater = true;
        o.source = (o.source || 'OSM') + ' + Bridge Span';
      } else if (((tw.checked && tw.onWater) || renderedWaterHit) && !o.onWater) {
        const waterBiome = osmSaltHint ? 'saltwater' : (osmFreshHint ? 'freshwater' : (w.elevationM <= 2 ? 'saltwater' : 'freshwater'));
        o.biome = waterBiome;
        o.onWater = true;
        o.nearWater = true;
        o.biomeScores = Object.assign({}, o.biomeScores || {});
        o.biomeScores[waterBiome] = (o.biomeScores[waterBiome] || 0) + 100;
        o.source = (o.source || 'OSM') + (renderedWaterHit && !(tw.checked && tw.onWater) ? ' + Vector Map Water' : ' + Map Tile Water');
        if (!o.areaName || o.areaName === 'Unnamed Area' || o.areaName.indexOf('Offline Fallback') === 0) {
          o.areaName = waterBiome === 'saltwater' ? 'Open Ocean / Saltwater' : 'Open Lake / Freshwater';
        }
      } else if (tw.checked && tw.nearWater && !o.nearWater) {
        o.nearWater = true;
        o.source = (o.source || 'OSM') + ' + Map Tile Shoreline';
      }

      env.sourceMode = modeLabel;
      const moving = walker && (modeLabel === 'Live Adaptive GPS' || modeLabel === 'Virtual Joystick');
      env.lat = moving ? walker.lat : lat;
      env.lon = moving ? walker.lon : lon;
      env.gridCell = WorldApi.getGridCell(env.lat, env.lon).id;
      env.biome = o.biome;
      env.onWater = !!o.onWater;
      env.onBridge = !!o.onBridge;
      env.banks = o.banks || [];
      env.bridgePoints = Array.isArray(o.bridgePoints) ? o.bridgePoints : [];
      env.nearWater = !!o.nearWater;
      env.biomeScores = o.biomeScores || null;
      env.waterSource = o.onBridge
        ? (o.nearWater ? 'ON BRIDGE over Water (Snorlax Bridge Surge + Shoreline Water)' : 'ON BRIDGE (Snorlax Bridge Surge)')
        : tw.checked
          ? (o.onWater ? 'ON WATER (Verified by Map Tile + OSM)' : o.nearWater ? 'Near Water Shoreline (Map Tile / OSM)' : 'Dry Inland (Map Tile + OSM Verified)')
          : (o.onWater ? 'ON WATER (OSM Polygon)' : o.nearWater ? 'Near Water (OSM)' : 'Dry Inland (OSM)');
      env.areaName = preferredAreaName && o.areaName === 'Unnamed Area' ? preferredAreaName : o.areaName;
      env.localName=o.localName||'';env.locality=revPlace?.city||preferredAreaName||'';
      env.waterName=revPlace?.waterName||'';
      env.catchRegion=revPlace?.state||revPlace?.city||'';env.catchCountry=revPlace?.country||'';
      env.parkDensity = !!o.parkDensity;
      env.parkName = o.parkName || (o.biome === 'park' && preferredAreaName ? preferredAreaName : null);
      nestAreas=o.nestAreas||[];paintPaths=o.paintPaths||[];
      nestCheck=0;
      env.osmTags = o.osmTags;
      env.rawOsmTags = o.rawOsmTags.length ? o.rawOsmTags : ['No matching OSM tags in local radius'];
      env.localBuildingCount=o.localBuildingCount||0;
      env.insideDesert=!!o.insideDesert;
      GbaAssets.updateGround(map,env);
      env.osmSource = o.source;

      env.lastRainAt = w.lastRainAt || 0;
      env.weather = w.weather;
      env.weatherLabel = w.weatherLabel;
      env.wmoCode = w.wmoCode;
      env.weatherSource = w.source;
      env.thunderstorm = w.thunderstorm;
      env.tempC = w.tempC;
      env.humidity = w.humidity;
      env.windFromDeg=w.windFromDeg;env.windKmh = w.windKmh;
      env.windGustKmh = w.windGustKmh;
      env.cloudCoverPct = w.cloudCoverPct;
      env.rainMm = w.rainMm;
      env.snowDepthM = w.snowDepthM;
      env.uvIndex = w.uvIndex;
      env.soilMoisture = w.soilMoisture;
      env.pollen = w.pollen;
      env.pm10 = w.pm10;
      env.dust = w.dust;
      env.rainHistory = w.rainHistory||[];
      env.elevationM = w.elevationM;
      env.sunrise = w.sunrise;
      env.sunset = w.sunset;
      localForecast=weatherSnapshot(env);
      env.utcOffsetSec = typeof w.utcOffsetSec === 'number' ? w.utcOffsetSec : Math.round(lon / 15) * 3600;

      env.time = WorldApi.getTimeOfDay(now, w.sunrise, w.sunset, env.utcOffsetSec, lon);
      recordHikeSky();
      env.moon = moon.id;
      env.moonName = moon.name;
      env.moonWindowLabel = moon.windowLabel || '';
      env.moonIlluminationPct = moon.illuminationPct;
      env.season = WorldApi.getSeason(now, lat);
      env.astroEvent = WorldApi.getAstronomicalEvent(now, env.lat, env.lon, env.utcOffsetSec);
      updatePreviewClock();

      syncControlsFromEnv();
      cleanupExpiredMapSpawns();
      // Only wipe & reset world objects on a FAR teleport (>260m) — clicking right next to Red keeps nearby items & Pokémon!
      const isFarTeleportFetch = fetchJumpM > 260 && (modeLabel === 'Map Click' || modeLabel === 'Place Search' || modeLabel === 'Manual Coords' || (modeLabel && modeLabel.indexOf('Place Search') === 0));
      if (isFarTeleportFetch) {
        spawnGraceUntil = Date.now() + 3200; // Brief grace delay after teleporting so Pokémon don't ambush immediately!
      }
      // Terrain lookups may resolve several blocks behind a bus.
      const here = { lat: env.lat, lon: env.lon };
      populateWorldAssetsAround(here.lat, here.lon, isFarTeleportFetch);
      // Trainer selection samples the new habitat, including its current weather.
      recomputeAndRender();
    updateVisitors(true);
      if (Missions && state.started) {
        Missions.recordEvent(state, 'biome', { biome: env.biome });
      }
      lastOsmForSign = o;
      lastRevPlaceForSign = revPlace;
      if (WorldApi.resolveLocationSign) {
        const sign = WorldApi.resolveLocationSign(lat, lon, o, revPlace, getLocationSignPrefs());
        if (sign) {
          env.placeTitle = sign.title;
          env.placeSubtitle = sign.subtitle || '';
          showLocationSignboard(sign, { isTeleport: isFarTeleportFetch });
        }
      }
      if (camConfig.terrain3d) applyCameraPerspective(false);
      if (walker) renderWalkerTelemetry(walker.getSnapshot());
      if ((!$('ctrl-auto-spawn-map') || $('ctrl-auto-spawn-map').checked) && mapSpawns.length === 0) {
        const waitLeft = Math.max(0, spawnGraceUntil - Date.now());
        if (waitLeft > 0) {
          setTimeout(function () {
            if ((!$('ctrl-auto-spawn-map') || $('ctrl-auto-spawn-map').checked) && mapSpawns.length === 0 && !activeEncounter && !encounterLocked) {
              if (request === locationRequest && walker) populateTileWildPokemon(walker.lat, walker.lon, true);
            }
          }, waitLeft + 250);
        } else {
          populateTileWildPokemon(here.lat, here.lon, true);
        }
      }
      // Natural migrations retain a one-hour cooldown and higher dawn odds.
      const nowMig = Date.now();
      if (isGameStarted() && !isAnyUiOverlayOpen() && !activeMigration && (nowMig - lastAutoMigrationAt > 60 * 60000) && Math.random() < (env.time === 'dawn' ? 0.024 : 0.008) && $('ctrl-auto-spawn-map').checked) {
        lastAutoMigrationAt = nowMig;
        triggerWeatherMigration(false);
      }
      if (o.source && o.source.indexOf('Offline Fallback') === 0) {
        setStatus('Warning: OpenStreetMap servers did not respond — using fallback park biome. Click Fetch again in a moment.');
      } else {
        setStatus('');
      }
    }).catch(function (err) {
      if (request !== locationRequest) return;
      try { recomputeAndRender(); } catch (e) { /* ignore */ }
      setStatus('Live location refresh recovered (' + ((err && err.message) || 'network hiccup') + ').');
    });
  }

  function updateWeatherPaletteShader() {
    const sh = $('weather-palette-shader');
    const flashOnNow = isFlashActiveNow();
    const oldRange=fieldFog?.far;
    fieldFog=PokeEco.Landscape.fogRange(env.weather,env.weather==='fog'&&WorldApi.regionalWeather(env).fog,flashOnNow);
    if(fieldFog?.far!==oldRange){
      $('tab-play').classList.toggle('field-fog',!!fieldFog);
      updateSpriteDepthSorting();
    }
    if(map){
      GbaAssets.updateSurfaceWeather(map,env);
      const wind=Math.min(1,Math.max(0,(env.windKmh||0)/40));
      const style=map.getContainer().style;
      style.setProperty('--wind-lean',(2+wind*6).toFixed(1)+'deg');
      style.setProperty('--wind-speed',(4.2-2*wind).toFixed(1)+'s');
    }
    if (sh) {
      const mist=fieldFog ? .46 : Math.max(0,Math.min(1,(env.humidity-94)/6))*.32;
      const field=$('map-window');
      field.style.setProperty('--mist',String(mist*(flashOnNow ? .32 : 1)));

      sh.classList.remove('pal-rain', 'pal-storm', 'pal-snow', 'pal-fog', 'pal-flash-clear', 'pal-dusk', 'pal-dawn', 'pal-night');
      if (env.thunderstorm) sh.classList.add('pal-storm');
      else if (env.weather === 'rain') sh.classList.add('pal-rain');
      else if (env.weather === 'snow') sh.classList.add('pal-snow');
      else if (env.weather === 'fog') {
        sh.classList.add('pal-fog');
        if (flashOnNow) sh.classList.add('pal-flash-clear');
      }
      else if (env.time === 'night') sh.classList.add('pal-night');
      else if (env.time === 'dusk') sh.classList.add('pal-dusk');
      else if (env.time === 'dawn') sh.classList.add('pal-dawn');
    }
    // Subtle physical-map elevation gradient overlay — directly tints FireRed pixel textures via mix-blend-mode!
    const elevEl = $('elevation-tint-overlay');
    if (elevEl) {
      const em = env.elevationM || 0;
      elevEl.classList.remove('elev-alpine');
      if (em >= 2500) {
        elevEl.classList.add('elev-alpine');
        elevEl.style.opacity = '1';
        elevEl.style.background = 'linear-gradient(180deg, rgba(226, 232, 240, 0.28) 0%, rgba(203, 213, 225, 0.18) 100%)';
      } else if (em >= 1400) {
        elevEl.style.opacity = '1';
        elevEl.style.background = 'linear-gradient(180deg, rgba(168, 132, 86, 0.24) 0%, rgba(145, 114, 72, 0.18) 100%)';
      } else if (em >= 600) {
        elevEl.style.opacity = '1';
        elevEl.style.background = 'linear-gradient(180deg, rgba(186, 168, 96, 0.16) 0%, rgba(160, 148, 84, 0.11) 100%)';
      } else if (em >= 200) {
        elevEl.style.opacity = '1';
        elevEl.style.background = 'linear-gradient(180deg, rgba(168, 178, 108, 0.09) 0%, rgba(154, 168, 98, 0.06) 100%)';
      } else {
        elevEl.style.opacity = '0';
      }
    }
    const flashOn = isFlashActiveNow();
    if (env.flashActive && !flashOn) env.flashActive = false;
    const flEl = $('flash-light-overlay');
    if (flEl) flEl.hidden = true;
    updateMapOverlayGeoJson();
  }

  // --- Spawn Table Rendering ---
  let lastWeatherSample,lastWeatherPlace,forecastUntil=0;
  function calendarKey(now){
    const day=Math.floor((+now+WorldApi.getLocalTimeInfo(now,env.utcOffsetSec,env.lon).offsetSec*1000)/86400000);
    return day+'-'+now.toDateString();
  }
  function refreshWildTable(){
    lastTableResult=Ecology.computeSpawnTable({...env,catchCombo:state.catchCombo});
  }

  function recomputeAndRender() {
    env.recentActivities=recent();
    if(simulation&&!state.devMode)return resetSimulation();
    if(env.weatherChangedAt&&Date.now()-env.weatherChangedAt>=15*60000)delete env.weatherChangedAt;
    if(!simulation&&lastWeatherSample&&env.weather&&lastWeatherSample!==env.weather&&env.sourceMode!=='Manual Override'&&
       lastWeatherPlace&&WorldApi.haversineMeters(env.lat,env.lon,...lastWeatherPlace)<2000){
      env.weatherChangedAt=Date.now();
      if(state.started&&Date.now()-(state.lastForecastRoll||0)>=1800000)forecastUntil=Date.now()+30000;
    }
    lastWeatherPlace=[env.lat,env.lon];
    if(!simulation)lastWeatherSample = env.weather;
    if (state && state.activeAttraction && Date.now() >= (state.activeAttraction.expiresAt || 0)) {
      state.activeAttraction = null;
      Storage.save(state);
    }
    env.activeAttraction = (state && state.activeAttraction && Date.now() < state.activeAttraction.expiresAt) ? state.activeAttraction : null;
    updateWeatherPaletteShader();
    env.fieldEvent=localEvent(Date.now());
    env.calendarKey=calendarKey(new Date());
    env.trainerBirthday=state.birthday;
    env.journeyStart=state.startedDate;
    refreshWildTable();
    $('osm-count').textContent = String(env.osmTags.length);
    const mw = $('map-window');
    if (mw) {
      mw.classList.remove('time-night', 'time-dusk', 'time-dawn');
      if (env.time === 'night') mw.classList.add('time-night');
      else if (env.time === 'dusk') mw.classList.add('time-dusk');
      else if (env.time === 'dawn') mw.classList.add('time-dawn');
    }
    const ps = $('tab-play');
    if (ps) {
      ps.classList.remove('sky-night', 'sky-dusk', 'sky-dawn');
      if (env.time === 'night') ps.classList.add('sky-night');
      else if (env.time === 'dusk') ps.classList.add('sky-dusk');
      else if (env.time === 'dawn') ps.classList.add('sky-dawn');
    }
    if (weatherOverlay) {
      const nightChanged = (weatherOverlay.time === 'night') !== (env.time === 'night');
      weatherOverlay.setEnv(env);
      if (nightChanged && map && camConfig.tilt25d) applyCameraPerspective(false);
    }
    if (walker) syncAmbientWeatherAssets(walker.lat, walker.lon);
    updateMapSkyAndFog();
    updatePlayHudBadge();
    syncFieldMoveControls();
    if (activeTab === 'ecology') {
      renderFactorsSummary(lastTableResult.derived);
      renderSpawnTable();
    }
    renderPokenavNearbyPreview();
    if ($('area-info-popup') && !$('area-info-popup').hidden) {
      renderAreaInfoPopup();
    }
  }

  function renderPokenavNearbyPreview(unread=(state.pokenavInbox||[]).filter(m=>m && !m.read)) {
    const box = $('pokenav-nearby-preview');
    const count=PokeEco.Mail.unreadChats(unread);
    if (!box) return;
    const button=$('btn-fab-pokenav');
    const badge=$('pokenav-unread-dot');
    const show=count>0 && (state.alerts?.inbox!==false||Opening.guided(state));
    missionBoard.syncRewards();
    const mission=$('pokenav-mission-dot');
    const label='Open PokéNav Radar'+(show?' · '+count+' unread chat'+(count===1?'':'s'):'')+(!mission.hidden?' · Mission ready':'');
    button.setAttribute('aria-label',label);
    button.title=label;
    badge.hidden=!show;
    box.hidden=false;
    if (show) badge.textContent=count>99?'99+':String(count);
    if (!lastTableResult || !Array.isArray(lastTableResult.rows) || !lastTableResult.rows.length) {
      if (box.childElementCount) box.replaceChildren();
      delete box.dataset.key;
      return;
    }
    const top3 = lastTableResult.rows.slice(0, 3); // Ecology orders by descending weight.
    const key=top3.map(({species})=>species.id+(state.pokedex?.[species.id]?.caught?'+':'-')).join('');
    if(box.dataset.key===key) return;
    box.dataset.key=key;
    box.innerHTML = top3.map(function (r) {
      const sp = r.species;
      const caught = !!(state && state.pokedex && state.pokedex[sp.id] && state.pokedex[sp.id].caught);
      const url = Data.getFallbackSpriteUrl(sp.id, false);
      return '<img class="pokenav-nearby-spr' + (caught ? '' : ' silhouette') + '" src="' + url + '" alt="" />';
    }).join('');
  }

  function astroLabel() {
    if (env.astroEvent === 'Blood Moon') return 'Blood Moon · Ghost ×4';
    if (env.astroEvent === 'Solar Eclipse') return 'Solar eclipse today (global calendar)';
    if (env.astroEvent === 'Lunar Eclipse') return 'Lunar eclipse above the horizon';
    if (/^(Equinox|Solstice)/.test(env.astroEvent)){
      const turn=PokeEco.Meteors.calendar(env).turn;
      return (turn?.label===env.astroEvent&&Math.abs(turn.d)<=1?PokeEco.Meteors.timing(env.astroEvent,turn.d):env.astroEvent+' window')+' · Solrock and Lunatone visiting';
    }
    return env.astroEvent + ' · Celestial surge ×1.8';
  }

  function renderAreaInfoPopup() {
    if (!lastTableResult) return;
    const envBox = $('area-info-env');
    const spBox = $('area-info-spawns');
    if (!envBox || !spBox) return;

    const d = lastTableResult.derived || {};
    const bMeta = Ecology.BIOME_META[env.biome] || { name: env.biome };
    const activeOsm = env.osmTags.length
      ? env.osmTags.slice(0, 6).map(function (id) { return Ecology.OSM_BY_ID[id] ? Ecology.OSM_BY_ID[id].osm : id; }).join(', ')
      : 'None';

    const notes = [];
    if (d.bridgeSnorlaxActive) notes.push('Bridge Snorlax Surge');
    if (d.parkDensity) notes.push('Park · More frequent encounters');
    if (env.onWater) notes.push('On Water (Mostly Water/Flying + Rare Strays)');
    else if (env.nearWater) notes.push(state.devMode ? 'Near Water (Shoreline ×3)' : 'Near the shoreline');
    if (d.extremeSummit) notes.push('Summit ≥3,000m');
    else if (d.alpine) notes.push('Alpine 2,000m+');
    else if (d.highlands) notes.push('Highlands 1,000m+');
    if (env.moon === 'full' && env.time === 'night') notes.push(state.devMode ? 'Full Moon (Fairy ×2.6, Clefairy line ×4.5)' : 'Full moon window · Fairy visitors');
    if (env.astroEvent) notes.push(astroLabel());
    if (env.astroEvent !== 'Blood Moon' && env.moon === 'new' && env.time === 'night') notes.push(state.devMode ? 'New Moon (Ghost ×2.6)' : 'New moon window · Ghost visitors');
    if (d.coldSnap || d.snowOnGround) notes.push('Cold/Snow (Ice Unlocked)');
    if (d.fireWeight>1) notes.push((d.heatwave?'Heatwave':'Warm weather')+' · Fire ×'+d.fireWeight.toFixed(2));

    if (isFlashActiveNow()) notes.push('Flash Active (Radius & Light Spawns)');
    if (Date.now() < (state.repelUntil || 0)) notes.push('Repel Active');
    if (env.activeAttraction && Date.now() < (env.activeAttraction.expiresAt || 0)) {
      const aMin = Math.max(1, Math.ceil((env.activeAttraction.expiresAt - Date.now()) / 60000));
      notes.push('Your ' + env.activeAttraction.name + (state.devMode ? ' (×2.6 · ' : ' (') + aMin + 'm left)');
    }
    if (state && state.catchCombo && state.catchCombo.count > 0 && Data.SPECIES_BY_ID[state.catchCombo.activeSpeciesId]) {
      notes.push('Catch Combo: ' + Data.SPECIES_BY_ID[state.catchCombo.activeSpeciesId].name + ' ×' + state.catchCombo.count);
    }
    const leadP = getLeadPartner();
    if (leadP && Ecology.isPartnerInFavoriteEnv(leadP, env)) {
      const pSp = Data.SPECIES_BY_ID[leadP.speciesId];
      notes.push((leadP.nickname || (pSp ? pSp.name : 'Partner')) + ' Loves This Weather/Biome (2× Walk Friendship!)');
    }
    const moonDisplay = env.moonWindowLabel || (env.moonName || '');
    const dailyKm = ((state.distance && state.distance.dailyDistanceMeters) || 0) / 1000;

    envBox.innerHTML =
      '<div><strong>Biome:</strong> ' + escapeHtml(bMeta.name) + ' · ' + escapeHtml(env.areaName || '') + '</div>' +
      '<div><strong>Weather:</strong> ' + escapeHtml(env.weatherLabel) + ' (' + env.tempC + '°C) → ▲ ' + escapeHtml((d.weatherBoostTypes || []).join(', ')) + '</div>' +
      '<div><strong>Time &amp; Moon:</strong> ' + escapeHtml((env.time || 'day').toUpperCase()) + ' · ' + escapeHtml(moonDisplay) + ' · ' + Math.round(env.elevationM || 0) + 'm</div>' +
      '<div><strong>Walked Today:</strong> ' + dailyKm.toFixed(2) + ' km · <strong>OSM:</strong> ' + escapeHtml(activeOsm) + '</div>' +
      (notes.length ? '<div><strong>Active Bonuses:</strong> ' + escapeHtml(notes.join(' · ')) + '</div>' : '');
    const tips=$('radar-tips');tips.replaceChildren();

    if(mapSpawns.some(s=>s.drawnToFlash)){
      const leave=document.createElement('button');
      leave.textContent='Let light followers go';
      leave.onclick=()=>{
        for(const s of mapSpawns)if(s.drawnToFlash){s.drawnToFlash=false;s.isLightMoth=false;s.lightReleased=true;}
        scheduleSpawnSave();leave.remove();
      };
      tips.append(leave);
    }

    const combo=state.catchCombo;
    const conditions=[bMeta.name,Ecology.WEATHER_BOOSTS[env.weather]?.label||env.weather,
      fieldReady&&Number.isFinite(env.tempC)&&Math.round(env.tempC)+'°C',env.time,
      env.moonWindowLabel||env.moonName,env.astroEvent&&astroLabel(),
      combo?.count>1 && Data.SPECIES_BY_ID[combo.activeSpeciesId]?.name+' ×'+combo.count+(combo.count>=20?' · Max encounter boost':' · Encounter boost')];
    $('radar-local').textContent=conditions.filter(Boolean).join(' · ');
    const brief=$('radar-brief');
    brief.textContent=PokeEco.Oak.briefing(env,fieldReady);
    const event=localEvent(Date.now());
    if(event){
      const subject=event.id?' · '+Data.SPECIES_BY_ID[event.id].name:'';
      brief.textContent=Ecology.phenomena[event.kind].name+subject+' · '+Math.ceil((event.until-Date.now())/60000)+' min left. '+brief.textContent;
    }
    TypeIcons.inText(brief);
    const localRows = lastTableResult.rows;
    const topRows = localRows.slice(0, 9);
    if (!topRows.length) {
      spBox.innerHTML = '<div style="color:#64748b; grid-column:1/-1;">No eligible Pokémon here.</div>';
    } else {
      spBox.innerHTML = topRows.map(function (row) {
        const sp = row.species;
        const caught = !!(state.pokedex && state.pokedex[sp.id] && state.pokedex[sp.id].caught);
        const ico = Data.getFallbackSpriteUrl(sp.id, false);
        const cls = caught ? 'pokenav-tile-ico' : 'pokenav-tile-ico pokenav-silhouette';
        const tip = caught ? (sp.name + ' (' + sp.types.join('/') + ')') : 'Undiscovered Pokémon';
        return '<div class="pokenav-tile" title="' + escapeHtml(tip) + '">' +
          '<img class="' + cls + '" src="' + ico + '" alt="' + (caught ? escapeHtml(sp.name) : '???') + '" />' +
          (state.devMode ? '<div class="area-spawn-pct">' + row.percent.toFixed(1) + '%</div>'  : '') +
        '</div>';
      }).join('');
    }

    const uncommon=$('area-info-uncommon');
    uncommon.replaceChildren(...Array.from(spBox.children).slice(6));
    $('radar-uncommon').hidden=uncommon.hidden=!uncommon.childElementCount;

    // Bottom 3 Rare Spawns in this area (prioritize Ultra-Rare / Rare / Stage 2-3 finds outside top common grid!)
    const rareBox = $('area-info-rares');
    if (rareBox) {
      const topIds = {};
      topRows.forEach(function (r) { topIds[r.species.id] = true; });
      const rest = localRows.filter(function (r) { return !topIds[r.species.id]; });
      const tierScore = function (r) {
        const t = r.species.rarityTier;
        if (t === 'ultra_rare') return 4;
        if (t === 'rare') return 3;
        if (r.species.stage >= 3) return 2.5;
        if (t === 'uncommon' || r.species.stage === 2) return 2;
        return 1;
      };
      const rarePool = rest.slice().sort(function (a, b) {
        const sd = tierScore(b) - tierScore(a);
        if (sd !== 0) return sd;
        return b.weight - a.weight;
      });
      const pickedRares = Ecology.rareSample(rarePool,rareChoice,tierScore);
      rareChoice=pickedRares.map(r=>r.species.id);
      if (!pickedRares.length) {
        rareBox.innerHTML = '<div style="color:#64748b; grid-column:1/-1;">Explore more habitats to uncover rare area spawns!</div>';
      } else {
        rareBox.innerHTML = pickedRares.map(function (row) {
          const sp = row.species;
          const caught = !!(state.pokedex && state.pokedex[sp.id] && state.pokedex[sp.id].caught);
          const ico = Data.getFallbackSpriteUrl(sp.id, false);
          const cls = caught ? 'pokenav-tile-ico' : 'pokenav-tile-ico pokenav-silhouette';
          const tip = caught ? (sp.name + ' — ' + (state.devMode ? row.reasons.join(' · ') : sp.types.join('/'))) : 'Undiscovered Rare Pokémon';
          const pctStr = row.percent < 0.1 ? '<0.1%' : (row.percent.toFixed(2) + '%');
          return '<div class="pokenav-rare-tile" title="' + escapeHtml(tip) + '">' +
            '<img class="' + cls + '" src="' + ico + '" alt="' + (caught ? escapeHtml(sp.name) : '???') + '" />' +
          (state.devMode ? '<div class="area-spawn-pct">' + pctStr + '</div>'  : '') +
          '</div>';
        }).join('');
      }
    }
  }

  function renderFactorsSummary(derived) {
    const activeOsmHooks = env.osmTags.length
      ? env.osmTags.map(function (id) { return Ecology.OSM_BY_ID[id] ? Ecology.OSM_BY_ID[id].osm : id; }).join(', ')
      : 'None';

    const tempBand = derived.coldSnap
      ? 'Cold Snap (Ice unlocked)'
      : (derived.heatwave?'Heatwave · ':'')+'Fire ×'+derived.fireWeight.toFixed(2);

    const lunarRule = env.moon === 'full' && env.time === 'night'
      ? 'Full Moon window (Fairy ×2.6, Clefairy line ×4.5)'
      : env.moon === 'new' && env.time === 'night'
        ? 'New Moon window (Ghost ×2.6 Boost)'
        : 'None active';

    const coordsText = env.lat !== null
      ? env.lat.toFixed(5) + ', ' + env.lon.toFixed(5) + ' (100m cell: ' + env.gridCell + ')'
      : 'Not set (Manual mode)';

    let biomeScoresText = 'Manual override';
    if (env.biomeScores) {
      const scored = Object.keys(env.biomeScores)
        .filter(function (k) { return env.biomeScores[k] > 0; })
        .sort(function (a, b) { return env.biomeScores[b] - env.biomeScores[a]; })
        .slice(0, 6)
        .map(function (k) { return k + ': ' + env.biomeScores[k]; });
      biomeScoresText = scored.length ? scored.join(' · ') : 'city: 1 (default)';
    }

    const activeSpecials = [];
    if (derived.bridgeSnorlaxActive) activeSpecials.push(env.onBridge ? 'ON BRIDGE SPAN (Snorlax ×360!)' : 'Near Mapped Bridge (Snorlax ×240!)');
    if (derived.extremeSummit) activeSpecials.push('Extreme Summit ≥3,000m (Non-mountain ×0.025)');
    if (derived.benchStillness) activeSpecials.push('Bench Stillness (Shy ×4.0)');
    if (derived.lowUvShade) activeSpecials.push('Low UV Shade (Cave/Ghost ×1.25)');
    if (derived.heavyOvercast) activeSpecials.push('Heavy Overcast ≥80% (Ghost/Poison/Fairy ×1.2)');
    if (derived.humidAir) activeSpecials.push('High Humidity ≥75% (Bug/Humid ×1.5)');
    if (derived.veteranBonusActive) activeSpecials.push('1-Year Veteran Stage-3 Bonus (×1.15)');
    if (env.deviceCharging) activeSpecials.push('Device Charging Easter Egg (×2.5)');
    if (env.birthdayActive) activeSpecials.push('Birthday bonus ACTIVE');
    if (env.anniversaryActive) activeSpecials.push('Journey anniversary bonus ACTIVE');
    if (env.astroEvent) activeSpecials.push(astroLabel());

    const rows = [
      ['Data Mode', env.sourceMode],
      ['Coordinates / 100m Grid', coordsText],
      ['Detected Biome (15)', Ecology.BIOME_META[env.biome].name + ' — ' + env.areaName + ' (' + env.osmSource + ')'],
      ['Biome Score Breakdown', biomeScoresText],
      ['Water / Shoreline Detection', env.waterSource || (env.nearWater ? 'Near Water' : 'Dry Inland')],
      ['Biome Habitat Filter', derived.biomeFilterDesc],
      ['Park density', derived.parkDensity ? 'More encounters · +2 active slots' : 'Normal'],
      ['Active OSM Spawn Hooks', activeOsmHooks],
      ['Raw OSM Tags Found', env.rawOsmTags.slice(0, 14).join(', ')],
      ['Weather & Boosted Types', env.weatherLabel + (env.wmoCode !== null ? ' [WMO ' + env.wmoCode + ']' : '') + ' → ▲ ' + derived.weatherBoostTypes.join(', ') + ' (×1.85)'],
      ['Rain / Snow / Gusts / Cloud', env.rainMm + ' mm rain' + (derived.heavyDownpour ? ' [DOWNPOUR ×1.5]' : '') + ' · ' + env.snowDepthM + ' m snow' + (derived.snowOnGround ? ' [SNOW GROUND ×2.0]' : '') + ' · ' + env.windGustKmh + ' km/h gusts' + (derived.gustSurge ? ' [GUSTS ×1.45]' : '') + ' · ' + env.cloudCoverPct + '% clouds' + (derived.heavyOvercast ? ' [OVERCAST ×1.2]' : '')],
      ['Temp / Humidity / UV / Soil', env.tempC + '°C (' + tempBand + ') · ' + env.humidity + '% hum' + (derived.humidAir ? ' [HUMID ×1.5]' : '') + ' · UV ' + env.uvIndex + (derived.highUv ? ' [HIGH UV ×1.7]' : derived.lowUvShade ? ' [LOW UV SHADE ×1.25]' : '') + ' · Soil ' + env.soilMoisture + (derived.dampSoil ? ' [DAMP ×1.6]' : '')],
      ['Air Quality (Pollen / PM10)', 'Pollen: ' + env.pollen + (derived.highPollen ? ' [HIGH POLLEN ×1.7]' : '') + ' · PM10: ' + env.pm10 + ' / Dust: ' + env.dust + (derived.highDustSmog ? ' [HIGH SMOG/DUST ×1.75]' : '')],
      ['Terrain Elevation (90m DEM)', env.elevationM + ' m — ' + derived.elevationTier],
      ['Time / Moon / Season', env.time.toUpperCase() + (env.sunrise ? ' (' + formatShortTime(env.sunrise) + '–' + formatShortTime(env.sunset) + ')' : '') + ' · ' + env.moonName + ' (~' + env.moonIlluminationPct + '% · ' + lunarRule + ') · ' + env.season + (env.astroEvent ? ' · ★ ' + astroLabel() : '')],
      ['Movement & Device Signals', env.movement + (derived.benchStillness ? ' [BENCH STILLNESS ×4.0]' : '') + (env.uncharted ? ' + Uncharted Tile (×1.55 rare)' : '') + (env.incense ? ' + Incense (×3.5)' : '') + ' · Battery: ' + (env.deviceCharging ? 'CHARGING (Easter Egg!)' : env.batteryInfo) + (env.birthdayActive ? ' · BIRTHDAY ACTIVE!' : '')],
      ['Active Special Triggers', activeSpecials.length ? activeSpecials.join(' · ') : 'None currently triggered'],
      ['Hidden / Blocked Pools', 'Fossil and evolution-only species stay out of wild encounters · Ditto (#132) disguise-only (1/128 on catch)'],
      ['Journey Memory & Anniversary', (state.started ? 'Started ' + Storage.getJourneyStats(state).startedDate + ' (' + Storage.getJourneyStats(state).milestone + ')' : 'No profile yet') + (env.anniversaryActive ? ' · ★ 1-YEAR+ ANNIVERSARY ACTIVE (Starters boosted!)' : '')],
      ['Global Roll Odds', 'Shiny: 1 / ' + Ecology.SHINY_DENOMINATOR.toLocaleString() + ' · Ultra-Rare Tiny/Huge: 1 / 256 each · Ditto Disguise: 1 / ' + Ecology.DITTO_DISGUISE_DENOMINATOR]
    ];

    $('factors-summary').querySelector('tbody').innerHTML = rows.map(function (r) {
      return '<tr><th>' + escapeHtml(r[0]) + '</th><td>' + escapeHtml(r[1]) + '</td></tr>';
    }).join('');
  }

  function renderSpawnTable() {
    if (!lastTableResult) return;
    const q = ($('spawn-search').value || '').trim().toLowerCase();
    const filtered = lastTableResult.rows.filter(function (row) {
      if (!PokeEco.FieldRules.matchesGeneration(row.species.id,$('spawn-generation').value)) return false;
      if (!q) return true;
      const hay = (row.species.name + ' ' + row.species.types.join(' ') + ' ' + row.reasons.join(' ')).toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    $('spawn-meta').textContent =
      filtered.length + ' / ' + lastTableResult.rows.length +
      ' eligible species · Total weight: ' + lastTableResult.totalWeight.toFixed(2);

    const tbody = $('spawn-tbody');
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="8">No matching Pokémon for current filter.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (row) {
      const sp = row.species;
      const stageLabel = sp.stage === 0 ? 'Legendary' : 'Stage ' + sp.stage;
      const avgHeight = (sp.heightDm / 10).toFixed(1) + ' m';
      return '<tr>' +
        '<td class="mono">#' + String(sp.id).padStart(3, '0') + '</td>' +
        '<td><strong>' + escapeHtml(sp.name) + '</strong></td>' +
        '<td>' + TypeIcons.html(sp.types) + '</td>' +
        '<td class="mono">' + avgHeight + '</td>' +
        '<td>' + stageLabel + '</td>' +
        '<td class="num"><strong>' + row.percent.toFixed(2) + '%</strong></td>' +
        '<td class="num">' + row.weight.toFixed(2) + '</td>' +
        '<td class="modifiers-cell">' + escapeHtml(row.reasons.join(' · ')) + '</td>' +
      '</tr>';
    }).join('');
  }

  // --- Simulate Encounter, Data-Driven Escape & Ditto Transform on Catch ---
  function handleSimulateEncounter() {
    if (activeEncounter || encounterLocked) return;
    if (!lastTableResult || !lastTableResult.rows.length) {
      setStatus('No eligible Pokémon in the current spawn table.');
      return;
    }
    const enc = Ecology.createEncounterFromTable(lastTableResult, env);
    if (!enc) return;
    if (enc.speciesId === 143 || enc.speciesId===369) return startSpecialEncounter(enc);

    if (enc.speciesId===351) enc.species=Data.weatherSpecies(351,env);
    activeEncounter = enc;
    activeBerry = null;
    syncActiveMusicContext(true);

    if (state.started) {
      state.stats.encountersTotal += 1;
      if(!Ecology.resolveDisguise(enc))Storage.recordDex(state, enc.speciesId, { seen: true, shiny: enc.shiny });
      if (Missions.observeCastform(state,enc.species)) syncPokenavUnreadBadge();
      Storage.save(state);
      renderProfileUI();
    }

    const arrival = Ecology.buildEncounterArrivalText(enc);
    renderActiveEncounter(arrival, 'Choose a Berry or throw a Poké Ball.');
    spotlightWild(enc);
  }

  function spotlightWild(enc,done) {
    const tags=PokeEco.battleMotion.traits(enc);
    if(!tags.length) { done?.(); return; }
    const stage=$('enc-stage'), box=$('encounter-box'), banner=$('enc-feature');
    const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sprite=$('enc-wild-sprite');
    const valid=()=>activeEncounter===enc && !box.hidden && !activeBattle && stage.spotlight===token;
    const token=Symbol();
    stage.spotlight=token;
    stopPogoRingLoop();
    encounterLocked=true;
    box.inert=true;
    banner.hidden=true;
    stage.classList.add('spotlighting');
    let zoom;
    function end() {
      if(stage.spotlight!==token)return;
      const stillHere=valid();
      delete stage.spotlight;
      zoom?.cancel();
      box.inert=false;
      stage.classList.remove('spotlighting');
      banner.hidden=true;
      if(!stillHere) return;
      encounterLocked=false;
      startPogoRingLoop();
      done?.();
    }
    encounterScene.whenFramed(()=>{
      const start=performance.now();
      setTimeout(function showTrait(){
        if(!valid()) return end();
        if((!sprite.complete || !sprite.naturalWidth || sprite.classList.contains('is-loading'))&&performance.now()-start<1800)
          return setTimeout(showTrait,50);
        alignFeet(sprite);
        const duration=tags.length===1?1320:tags.length*890;
        if(!still) {
          encounterScene.closeUp(duration);
          // Magnify the entire foot-anchored group. Keep its size roll, shadow
          // and any decoded status sprite in the same coordinate system.
          const group=$('enc-wild-center');
          const origin='50% calc(100% - var(--foot-offset,20px))';
          zoom=group.animate([1,1.16,1.16,1].map((scale,j)=>({scale:String(scale),transformOrigin:origin,offset:[0,.24,.75,1][j]})),{duration,easing:'ease-in-out'});
        }
        let i=0;
        function next() {
          if(!valid() || i===tags.length) return end();
          const rect=sprite.getBoundingClientRect();
          banner.hidden=false;
          banner.textContent=tags[i++];
          const y=rect.top-stage.getBoundingClientRect().top;
          banner.style.top=Math.max(60,y-Math.min(65,rect.height*.16)-10)+'px';
          if(!still) banner.animate([{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0',offset:.18},
            {opacity:1,offset:.83},{opacity:0}],duration/tags.length);
          setTimeout(next,duration/tags.length);
        }
        next();
      },still?0:100);
    });
  }

  // --- Pokémon GO-Style Circle Throw & Target Ring Engine ---
  const BALL_TOP_COLORS = {
    poke_ball: '#e03028', great_ball: '#2563eb', ultra_ball: '#27272a', premier_ball: '#f8fafc',
    quick_ball: '#38bdf8', timer_ball: '#f5f5f4', repeat_ball: '#dc2626', nest_ball: '#65a30d',
    net_ball: '#0891b2', dusk_ball: '#166534', dive_ball: '#0284c7', fast_ball: '#f59e0b',
    heavy_ball: '#64748b', moon_ball: '#1e3a8a', lure_ball: '#0ea5e9', love_ball: '#ec4899',
    level_ball: '#ea580c', luxury_ball: '#18181b', heal_ball: '#f472b6', safari_ball: '#4d7c0f',
    master_ball: '#7e22ce'
  };

  function ensureValidSelectedBall() {
    if (!state || !state.bag) return 'poke_ball';
    if ((state.bag[selectedBallId] || 0) > 0) return selectedBallId;
    for (let i = 0; i < Data.POKE_BALL_IDS.length; i++) {
      const id = Data.POKE_BALL_IDS[i];
      if ((state.bag[id] || 0) > 0) {
        selectedBallId = id;
        return id;
      }
    }
    return 'poke_ball';
  }

  let ringFeedback;
  function paintCatchOdds(){
    const r=ringFeedback;
    if(!r||r.enc!==activeEncounter)return;
    const quality=Ecology.throwQuality(pogoRingScale,r.bid);
    if(quality===r.quality)return;
    r.quality=quality;
    const chance=Ecology.timedCatchChance(r.base,r.bid,activeBerry,quality);
    if(r.ring)r.ring.style.borderColor=activeEncounter.lesson
      ?(activeBerry?'#22c55e':state.opening.hit?'#f97316':'#a80019'):PokeEco.FieldMoves.ringColour(chance);
    if(!r.hint||r.armed||!r.qty||!state.devMode)return;
    const pct=Math.round(chance*100);
    const diff=pct>=70?'Easy':pct>=45?'Fair':pct>=28?'Moderate':pct>=15?'Hard':'Very Hard';
    r.hint.textContent=r.bid==='master_ball'?'Tap to throw · 100% Catch':
      (ENABLE_POGO_FLICK_THROW?'Spin & flick up':'Tap Poké Ball to throw')+' · '+pct+'% ('+diff+')';
  }

  function updatePogoBallCircle() {
    const ballEl = $('enc-throw-ball');
    const ballImg = $('enc-throw-ball-img');
    const lblEl = $('enc-throw-ball-label');
    const ringEl = $('enc-target-ring');
    const hintEl = $('enc-throw-hint');
    if (!ballEl || !activeEncounter) return;

    const bid = ensureValidSelectedBall();
    const isBerryArmed = !!(selectedThrowBerryId && !activeBerry && (state.bag && state.bag[selectedThrowBerryId] > 0) && Data.ITEMS[selectedThrowBerryId]);
    const activeSlotId = isBerryArmed ? selectedThrowBerryId : bid;
    const it = Data.ITEMS[activeSlotId] || Data.ITEMS.poke_ball;
    const qty = (state.bag && state.bag[activeSlotId]) || 0;
    const icoUrl = GbaAssets && GbaAssets.getItemIconUrl ? GbaAssets.getItemIconUrl(activeSlotId) : null;
    ballEl.classList.toggle('is-berry-mode', isBerryArmed);
    if (ballImg && icoUrl) {
      BallFx.setBall(ballImg,activeSlotId,icoUrl);
      ballImg.hidden = false;
      ballEl.style.background = isBerryArmed
        ? 'radial-gradient(circle, rgba(254,249,195,0.55) 0%, rgba(161,98,7,0.28) 100%)'
        : 'radial-gradient(circle, rgba(255,255,255,0.34) 0%, rgba(15,23,42,0.18) 100%)';
    } else {
      if (ballImg) ballImg.hidden = true;
      const topCol = isBerryArmed ? '#f59e0b' : (BALL_TOP_COLORS[bid] || '#e03028');
      ballEl.style.background =
        'linear-gradient(180deg, ' + topCol + ' 0%, ' + topCol + ' 48%, #182018 48%, #182018 54%, #f8f8f8 54%, #f8f8f8 100%)';
    }
    if (lblEl) lblEl.textContent = it.name.replace(' Ball', '') + ' (' + qty + ')';
    ballEl.style.opacity = qty > 0 ? '1' : '0.4';

    const partner = getLeadPartner();
    const pityPct = (state.speciesPity && state.speciesPity[activeEncounter.speciesId]) || 0;
    const info = Ecology.computeCatchBallInfo(activeEncounter, bid, activeBerry, {
      firstCatch: !state.stats.totalCatches,
      env: env,
      pokedex: state.pokedex,
      partner: partner,
      badges:state.journey?.count,
      pityPct: pityPct,
      catchCombo: state.catchCombo
    });
    if(hintEl)hintEl.textContent=isBerryArmed
      ?'Tap '+it.name+' to toss to '+activeEncounter.species.name+'!'
      :qty>0?'':'Out of Balls! Tap Poké Ball to buy more';
    ringFeedback={enc:activeEncounter,base:info.chance,ring:ringEl,hint:hintEl,bid,armed:isBerryArmed,qty};
    paintCatchOdds();
  }

  function isEncounterFlyingSpecies(sp) {
    if (!sp) return false;
    // Pidgey, Spearow, Farfetch'd, Doduo, Dodrio & Magikarp stand/flop on the ground — don't float them!
    if (sp.id === 339) return true;
    if (GROUNDED_OVERWORLD_IDS.indexOf(sp.id) !== -1) return false;
    return sp.types.indexOf('Flying') !== -1 ||
      TRUE_HOVER_SPRITE_IDS.indexOf(sp.id) !== -1;
  }

  // GIF frames have different amounts of transparent space below the feet.
  // Measure once per local image and leave the catch target and shadow in place.
  const footPadding = new Map();
  function alignFeet(img) {
    if (!img.complete || !img.naturalWidth || !img.offsetHeight) return;
    const back = img.id === 'enc-partner-back';
    if (img.id.startsWith('oak-') && !img.src.startsWith('data:') && !img.src.startsWith(location.origin+'/')) return;
    const url = img.currentSrc || img.src;
    if (!footPadding.has(url)) {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img,0,0);
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let last = pixels.length-1;
      while (last >= 0 && pixels[last] < 80) last-=4;
      const rows = last<0 ? 0 : canvas.height - 1 - Math.floor(last/(4*canvas.width));
      footPadding.set(url,rows);
    }
    const fit = Math.min(img.offsetWidth/img.naturalWidth,img.offsetHeight/img.naturalHeight);
    const gap = (img.offsetHeight-img.naturalHeight*fit)/2 + footPadding.get(url)*fit;
      const scale = Number(img.style.getPropertyValue('--spr-scale') || (back ? 1.75 : 1));
    // The rear shadow is inset from the bottom of its holder.
    img.style.top = Math.round(Math.max(0,gap*scale - (back ? 14 : 0))) + 'px';
  }

  function drawEncounterPixelShadow(nowMs) {
    const canvas = $('enc-wild-shadow');
    const wildImg = $('enc-wild-sprite');
    const sp = activeBattle?.foeUnit?.species || activeEncounter?.species;
    if (!canvas || !sp || activeEncounter?.airborne) return;
    const isFly = isEncounterFlyingSpecies(sp);
    const sprScale = Number((wildImg && wildImg.style.getPropertyValue('--spr-scale')) || 1.45);
    const natW = (wildImg && wildImg.naturalWidth > 0) ? wildImg.naturalWidth : Math.max(32, Math.min(84, (sp.heightDm || 8) * 4 + 22));

    // Match the exact pixel block size of the scaled Gen 5 sprite!
    const px = Math.max(2, Math.round(sprScale));
    const basePxW = Math.max(16, Math.min(60, Math.round(natW * 0.62)));
    const phase = (nowMs || performance.now()) / 1000;
    // Animate shadow in sync with flying bob or walking idle breath!
    const pulse = isFly
      ? (1.0 - 0.14 * Math.sin(phase * 4.4))
      : (1.0 + 0.05 * Math.sin(phase * 3.2));
    const rx = Math.max(6, Math.round((basePxW * 0.5) * pulse));
    const ry = Math.max(3, Math.round(rx * 0.28));

    const gridW = rx * 2 + 4;
    const gridH = ry * 2 + 4;
    const targetW = gridW * px;
    const targetH = gridH * px;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = targetW + 'px';
      canvas.style.height = targetH + 'px';
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, targetW, targetH);
    const cx = gridW / 2;
    const cy = gridH / 2;

    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        const dx = (gx + 0.5 - cx) / rx;
        const dy = (gy + 0.5 - cy) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 <= 1.0) {
          ctx.fillStyle = d2 <= 0.52 ? 'rgba(15, 23, 42, 0.36)' : 'rgba(15, 23, 42, 0.20)';
          ctx.fillRect(gx * px, gy * px, px, px);
        }
      }
    }

    // Gentle hover bob on flying sprites synced directly to their pulsing pixel shadow!
    if (wildImg && !activeBattle && isFly && !immobile() && !wildImg.classList.contains('catch-shake') && !wildImg.classList.contains('enc-attacking')) {
      const bobY = Math.round(Math.sin(phase * 4.4) * 5);
      wildImg.style.transform = 'translateY(' + bobY + 'px) scale(' + sprScale + ')';
    }

    // Keep the Catching Rings PIXEL-PERFECT centered on the Pokémon's live visual bounding box!
    const ringOuter = $('enc-target-outer');
    const wildCenter = $('enc-wild-center');
    if (ringOuter && wildImg && wildCenter && !wildCenter.hidden) {
      const cRect = wildCenter.getBoundingClientRect();
      const sRect = wildImg.getBoundingClientRect();
      if (cRect.height > 0 && sRect.height > 0) {
        const sprMidY = (sRect.top + sRect.height * 0.5) - cRect.top;
        ringOuter.style.top = sprMidY.toFixed(1) + 'px';
        ringOuter.style.left = '50%';
      }
    }
  }

  // Size-matched catching circle diameter based on the Pokémon's real rolled height (scaled to match larger catch sprites!)
  function getEncounterRingDiameter(enc) {
    const h = (enc && enc.size && typeof enc.size.actualHeightM === 'number')
      ? enc.size.actualHeightM
      : ((enc && enc.species && enc.species.heightDm ? enc.species.heightDm / 10 : 0.8));
    if (h <= 0.35) return 96;
    if (h <= 0.55) return 112;
    if (h <= 0.95) return 128;
    if (h <= 1.45) return 146;
    if (h <= 2.20) return 164;
    return 182;
  }

  function immobile() {
    return ['SLP','FRZ'].includes(activeEncounter?.combatState?.status);
  }
  function conditionParticles(id,status){
    const holder=$(id);
    const current=holder.querySelector('.status-motes');
    if(current&&current.dataset.effect===status)return;
    current?.remove();
    PokeEco.moveEffects.condition(holder,status);
  }
  function showConditions(foe) {
    if (!activeBattle) PokeEco.battleMotion.clear();
    $('enc-stage').dataset.condition = foe || '';
    conditionParticles('enc-wild-center',foe);
    conditionParticles('enc-partner-observer',activeBattle?.playerUnit?.mon.status);
  }
  function scheduleNextWildAttack() {
    if (encAttackTimerId) clearTimeout(encAttackTimerId);
    if(activeEncounter?.lesson)return;
    if (!activeEncounter || $('encounter-box').hidden) return;
    if(activeEncounter.combatState?.status==='SLP'){
      // Check only during live capture time. Menus, throws and battle pause the checks.
      const enc=activeEncounter;
      encAttackTimerId=setTimeout(()=>{
        if(activeEncounter!==enc||activeBattle||$('encounter-box').hidden)return;
        if(document.hidden||encounterLocked||pogoThrowing||$('enc-stage').querySelector('.is-dragging')||
            !$('enc-berries-drawer').hidden||!$('enc-balls-drawer').hidden||!$('enc-details-drawer').hidden||
            $('enc-stage').classList.contains('spotlighting')||
            !Combat.wakeDuringCapture(enc.combatState,false))return scheduleNextWildAttack();
        // Keep the current throw selection, ring phase and camera untouched.
        showCatchHealth(enc);
        const sprite=$('enc-wild-sprite');
        delete sprite.dataset.loadedKey;
        sprite.src=Data.getGen5AnimatedUrl(enc.speciesId,!!enc.shiny,false,enc.species.form);
        updatePogoBallCircle();
        scheduleNextWildAttack();
        $('enc-log').textContent=enc.species.name+' woke up!';
        showToast($('enc-log').textContent,null,null,{allowInEncounter:true});
      },5000);
      return;
    }
    if (immobile()) return;
    const delayMs = (activeEncounter.quickAttack?950:(activeEncounter.hasAttacked ? 3500+Math.random()*2500 : 2000+Math.random()*1500) + (activeEncounter.combatState?.status==='BRN'?2500:0))*(1.18-.46*temperament(activeEncounter.speciesId));
    activeEncounter.quickAttack=false;
    encAttackTimerId = setTimeout(function () {
      if (!activeEncounter || $('encounter-box').hidden) return;
      if (immobile()) return;
      if($('enc-stage').classList.contains('spotlighting'))return scheduleNextWildAttack();
      if(pogoThrowing){encAttackTimerId=setTimeout(()=>{if(activeEncounter){activeEncounter.quickAttack=true;scheduleNextWildAttack();}},250);return;}
      if(activeBerry==='nanab_berry' && Math.random()<.75)return scheduleNextWildAttack();
      if ((activeEncounter.combatState?.status === 'PAR' && Math.random() < .35)) return scheduleNextWildAttack();
      encAttacking = true;
      activeEncounter.hasAttacked=true;
      if (SoundFx) SoundFx.playCry(activeEncounter.speciesId, { volume: 0.42, pitchSpread: 0.08 });
      const wildImg = $('enc-wild-sprite');
      const ringOuter = $('enc-target-outer');
      if (wildImg) {
        wildImg.classList.remove('enc-attacking');
        void wildImg.offsetWidth;
        wildImg.classList.add('enc-attacking');
      }
      if (ringOuter) ringOuter.classList.add('attack-hidden');
      if (encAttackEndTimerId) clearTimeout(encAttackEndTimerId);
      encAttackEndTimerId = setTimeout(function () {
        encAttacking = false;
        if (wildImg) wildImg.classList.remove('enc-attacking');
        if (ringOuter) ringOuter.classList.remove('attack-hidden');
        scheduleNextWildAttack();
      }, activeEncounter.combatState?.status === "BRN" ? 550 : 920);
    }, delayMs);
  }

  // Natural Intermittent Randomized Catch-Screen Movement:
  // Wild Pokémon stay still, then occasionally make a randomized hop/sidestep/swoop/crab-scuttle, then stay still again!
  let encMoveState = null;

  function resetCatchMoveState(nowMs) {
    encMoveState = {
      phase: 'still',
      phaseStart: nowMs,
      phaseDur: 1300 + Math.random() * 1600,
      fromX: 0, fromY: 0,
      toX: 0, toY: 0,
      curX: 0, curY: 0,
      kind: 'hop'
    };
  }

  function stepCatchMoveOffset(sp, nowMs) {
    if (!sp || immobile()) return { x: 0, y: 0 };
    if (!encMoveState) resetCatchMoveState(nowMs);
    const st = encMoveState;
    const isCrab = sp.id === 98 || sp.id === 99;
    const isFly = isEncounterFlyingSpecies(sp);
    const isSwim = (Array.isArray(sp.traits) && sp.traits.indexOf('swimming_only') !== -1) ||
      (sp.types.indexOf('Water') !== -1 && sp.id !== 129);

    if (nowMs - st.phaseStart >= st.phaseDur) {
      if (st.phase === 'still') {
        st.phase = 'moving';
        st.phaseStart = nowMs;
        st.fromX = st.curX;
        st.fromY = st.curY;
        if (isCrab) {
          st.phaseDur = 750 + Math.random() * 650;
          const dir = st.curX > 20 ? -1 : st.curX < -20 ? 1 : (Math.random() < 0.5 ? -1 : 1);
          st.toX = Math.max(-56, Math.min(56, st.curX + dir * (28 + Math.random() * 28)));
          st.toY = 0;
          st.kind = 'scuttle';
        } else if (isFly) {
          st.phaseDur = 900 + Math.random() * 700;
          st.toX = (Math.random() * 2 - 1) * 58;
          st.toY = (Math.random() * 2 - 1) * 18;
          st.kind = 'swoop';
        } else if (isSwim) {
          st.phaseDur = 900 + Math.random() * 650;
          st.toX = (Math.random() * 2 - 1) * 44;
          st.toY = (Math.random() * 2 - 1) * 7;
          st.kind = 'glide';
        } else {
          // Grounded Pokémon: stay still most of the time, then do a random quick hop or brief sidestep!
          st.phaseDur = 520 + Math.random() * 380;
          if (Math.random() < 0.55) {
            st.toX = Math.abs(st.curX) > 14 ? 0 : ((Math.random() * 2 - 1) * 30);
            st.toY = 0;
            st.kind = 'hop';
          } else {
            st.toX = st.curX;
            st.toY = 0;
            st.kind = 'jump';
          }
        }
      } else {
        st.phase = 'still';
        st.phaseStart = nowMs;
        st.curX = st.toX;
        st.curY = st.toY;
        // Flyers pause shorter; grounded Pokémon stand still longer between movements
        st.phaseDur = isFly ? (1000 + Math.random() * 1400) : (1600 + Math.random() * 2400);
      }
    }

    if (st.phase === 'moving' && !st.slowed && activeEncounter?.combatState?.status === 'PSN') {
      st.phaseDur *= 1.65;
      st.slowed = true;
    } else if (st.phase === 'still') st.slowed = false;
    if (st.phase === 'moving') {
      const u = Math.max(0, Math.min(1, (nowMs - st.phaseStart) / Math.max(1, st.phaseDur)));
      const ease = u * u * (3 - 2 * u);
      st.curX = st.fromX + (st.toX - st.fromX) * ease;
      const arcLift = (st.kind === 'hop' || st.kind === 'jump') ? (-Math.sin(u * Math.PI) * (st.kind === 'jump' ? 22 : 12)) : 0;
      st.curY = st.fromY + (st.toY - st.fromY) * ease + arcLift;
    }

    const hoverY = isFly ? Math.sin(nowMs * 0.004) * 3 : 0;
    return { x: Math.round(st.curX), y: Math.round(st.curY + hoverY) };
  }

  function startPogoRingLoop() {
    stopPogoRingLoop();
    pogoRingScale = 1.0;
    const ringEl=$('enc-target-ring');
    if(ringEl)ringEl.style.transform='scale(1)';
    paintCatchOdds();
    let pause = Combat.ringPause(activeEncounter?.combatState?.status), heldUntil = 0;
    resetCatchMoveState(performance.now());
    const ringOuter = $('enc-target-outer');
    const wildCenter = $('enc-wild-center');
    if (wildCenter) wildCenter.style.transform = '';
    if (ringOuter && activeEncounter) {
      const diam = getEncounterRingDiameter(activeEncounter);
      ringOuter.style.width = diam + 'px';
      ringOuter.style.height = diam + 'px';
      ringOuter.classList.remove('attack-hidden');
    }
    pogoRingTimerId = setInterval(function () {
      if (!activeEncounter || $('encounter-box').hidden) return;
      const nowMs = performance.now();
      // Natural intermittent randomized wild movement — catching rings move right with the Pokémon!
      if (wildCenter && !wildCenter.hidden && !encAttacking) {
        const mv = stepCatchMoveOffset(activeEncounter.species, nowMs);
        wildCenter.style.transform = (mv.x || mv.y) ? ('translate(' + mv.x + 'px, ' + mv.y + 'px)') : '';
      }
      drawEncounterPixelShadow(nowMs);
      if (pogoThrowing || encAttacking) return;
      if (nowMs < heldUntil) return;
      pogoRingScale -= 0.020;
      if (pause && pogoRingScale <= pause.scale) {
        heldUntil = nowMs + pause.duration;
        pause = null;
      }
      if (pogoRingScale < 0.16) {
        pogoRingScale = 1.0;
        pause = Combat.ringPause(activeEncounter.combatState?.status);
      }
      paintCatchOdds();
      if (ringEl) ringEl.style.transform = 'scale(' + pogoRingScale.toFixed(3) + ')';
    }, 40);
    scheduleNextWildAttack();
  }

  function stopPogoRingLoop() {
    if (pogoRingTimerId) {
      clearInterval(pogoRingTimerId);
      pogoRingTimerId = null;
    }
    if (encAttackTimerId) {
      clearTimeout(encAttackTimerId);
      encAttackTimerId = null;
    }
    if (encAttackEndTimerId) {
      clearTimeout(encAttackEndTimerId);
      encAttackEndTimerId = null;
    }
    encAttacking = false;
    if ($('enc-wild-sprite')) $('enc-wild-sprite').classList.remove('enc-attacking');
    if ($('enc-target-outer')) $('enc-target-outer').classList.remove('attack-hidden');
  }

  // True 3D Perspective Pokémon GO Projectile Simulation:
  // Fluid 60fps depth scaling (F/(F+z)), smooth gravity arc, genuine sweeping Magnus curveball bend, & fading 3D flight trail!
  function clearBallTrailDots() {
    document.querySelectorAll('.pogo-ball-trail-dot').forEach(function (d) {
      if (d.parentNode) d.parentNode.removeChild(d);
    });
  }

  function flightShadow(x,y,scale,height) {
    const shadow=$('throw-shadow');
    const lift=Math.min(1,Math.max(0,height)/170);
    shadow.hidden=false;
    shadow.style.opacity=String(.62-.39*lift);
    shadow.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale('+(scale*(1-.38*lift))+')';
  }

  // Load only the current partner, and only when catch assist is possible.
  let assistSprite;
  function prepareAssist(mon){
    const key=[mon.speciesId,mon.shiny,mon.form].join(':');
    if(assistSprite?.dataset.key===key)return assistSprite;
    const sprite=assistSprite=new Image();
    sprite.dataset.key=key;
    sprite.className='catch-assist-partner';
    sprite.alt='';
    sprite.onerror=()=>{
      sprite.onerror=null;
      sprite.src=Data.getFallbackSpriteUrl(mon.speciesId,!!mon.shiny,mon.form);
    };
    sprite.src=Data.getGen5AnimatedUrl(mon.speciesId,!!mon.shiny,true,mon.form);
    return sprite;
  }
  function returnDeflection(ball, bid, reset) {
    const mon=getLeadPartner();
    if (!mon || !activeEncounter || !(mon.hp>0) || !(mon.friendship>=200) || partnerPickupAnim ||
        bid==='master_ball' || Math.random()>=.30) return false;
    const enc=activeEncounter;
    const quick=matchMedia('(prefers-reduced-motion: reduce)').matches;
    SoundFx?.playBallBounceOff();
    impactText('CATCH ASSIST!');
    const duration=quick?100:780;
    if(!quick && ball){
      const stage=$('enc-stage'),rect=stage.getBoundingClientRect();
      const b=ball.getBoundingClientRect();
      const size=Math.min(180,rect.width*.36,rect.height*.24);
      const hitX=rect.width*.24,hitY=rect.height*.66;
      const dx=rect.left+hitX-b.left-b.width/2,dy=rect.top+hitY-b.top-b.height/2;
      const sprite=prepareAssist(mon);
      // Match the top of the visible sprite, excluding the padded rows in its sheet.
      let pad=.1;
      if(sprite.naturalWidth && sprite.src.startsWith(location.origin+'/')){
        const sample=document.createElement('canvas');
        sample.width=sample.height=48;
        const ctx=sample.getContext('2d');
        ctx.drawImage(sprite,0,0,48,48);
        const alpha=ctx.getImageData(0,0,48,48).data;
        let first=3;
        while(first<alpha.length && alpha[first]<80)first+=4;
        if(first<alpha.length)pad=Math.floor(first/192)/48;
      }
      Object.assign(sprite.style,{width:size+'px',height:size+'px',
        left:hitX-size*.5+'px',top:hitY+b.height*.28-size*pad+'px'});
      stage.append(sprite);
      const out=(-size)+'px '+(rect.height-hitY+size*.4)+'px';
      const rise=sprite.animate([
        {translate:out,rotate:'-15deg'},
        {translate:'-10px 25px',rotate:'-8deg',offset:.36},
        {translate:'0 0',rotate:'4deg',offset:.46},
        {translate:'4px 10px',rotate:'10deg',offset:.55},
        {translate:out,rotate:'0deg'}
      ],{duration,easing:'linear'});
      rise.onfinish=rise.oncancel=()=>sprite.remove();
      ball.animate([
        {translate:'0 0'}, {translate:dx*.62+'px '+(dy*.38-22)+'px',offset:.26},
        {translate:dx+'px '+dy+'px',offset:.46},
        {translate:dx*.5+'px -52px',offset:.74}, {translate:'0 0'}
      ],{duration,easing:'linear'});
      $('throw-shadow').hidden=true;
      setTimeout(()=>{if(activeEncounter===enc)SoundFx?.playBallBounceOff();},duration*.46);
    }
    setTimeout(()=>{
      if(activeEncounter!==enc) return;
      reset();
      handleThrowBall(bid);
    },duration);
    return true;
  }

  function launchPogoBallArc(startDx, startDy, vxPxMs, vyUpPxMs, isCurveball, spinDir) {
    if (!activeEncounter || !state.started || pogoThrowing) return;
    if(activeEncounter.lesson)return launchAutoAimedThrow();
    const bid = ensureValidSelectedBall();
    if ((state.bag[bid] || 0) <= 0) {
      showToast('Out of Poké Balls! Buy more in Online Mart.', null, null, { allowInEncounter: true });
      return;
    }

    pogoThrowing = true;
    const ballEl = $('enc-throw-ball');
    const ballImg = $('enc-throw-ball-img');
    const gradeEl = $('enc-throw-grade');
    const curveEl = $('enc-curve-badge');
    const stageEl = $('enc-stage');

    if (ballEl) {
      ballEl.classList.remove('is-dragging');
      ballEl.classList.add('is-flying');
      ballEl.style.transition = 'none';
    }

    // Measure exact resting center & live target ring center in viewport pixels!
    let restX = global.innerWidth / 2;
    let restY = global.innerHeight - 64;
    let targetX = 0;
    let targetY = -280;
    const ringOuter = $('enc-target-outer');
    if (ballEl) {
      const bParentRect = ballEl.parentElement ? ballEl.parentElement.getBoundingClientRect() : null;
      if (bParentRect && bParentRect.width > 0) {
        restX = bParentRect.left + bParentRect.width / 2;
        restY = bParentRect.top + 34;
      }
    }
    if (ringOuter) {
      const rRect = ringOuter.getBoundingClientRect();
      if (rRect.width > 0) {
        targetX = (rRect.left + rRect.width / 2) - restX;
        targetY = (rRect.top + rRect.height / 2) - restY;
      }
    }

    const ringDiam = getEncounterRingDiameter(activeEncounter);
    const outerHitRadius = Math.max(48, ringDiam * 0.54);
    const innerRingRadius = Math.max(15, ringDiam * 0.48 * pogoRingScale);
    const snapRingScale = pogoRingScale;
    let deflected = false;

    // Calibrated 3D depth-space launch parameters:
    // u = z / Z_TARGET (0 at player's hand -> 1.0 at the Pokémon's depth plane)
    const clampedVy = Math.max(0.22, Math.min(1.65, vyUpPxMs));
    const power = Math.max(0.46, Math.min(1.52, 0.34 + clampedVy * 0.86));
    let x = startDx;
    let u = 0; // Normalized 3D depth (0..1+)
    let h = 0; // Height above ground plane (starts seamlessly at release point!)
    let vx = Math.max(-520, Math.min(520, vxPxMs * 310));
    let vu = 1.62 * power; // Depth speed (reaches u=1 in ~0.62s at power=1.0)
    let vh = 560 + 255 * power;
    const g = 1850;
    // Strong, unmistakable Pokémon GO Magnus curveball lateral acceleration!
    // Spin clockwise (+1) + throw up-left -> visibly arcs left then sweeps dramatically back right into the Pokémon!
    let spinStrength = isCurveball ? (spinDir >= 0 ? 1.0 : -1.0) : 0;

    // 7-dot pooled 3D sparkle trail so the curved mid-air arc is crystal clear!
    const trailDots = [];
    clearBallTrailDots();
    if (stageEl) {
      for (let ti = 0; ti < 7; ti++) {
        const dot = document.createElement('div');
        dot.className = 'pogo-ball-trail-dot' + (isCurveball ? '' : ' is-normal');
        dot.style.opacity = '0';
        stageEl.appendChild(dot);
        trailDots.push({ el: dot, x: restX + x, y: restY + startDy, s: 1, o: 0 });
      }
    }
    let trailIdx = 0;
    let trailTimer = 0;

    let bounces = 0;
    let missedReason = '';
    let hitDone = false;
    let rotDeg = 0;
    let lastT = performance.now();
    const startT = lastT;
    if (SoundFx) SoundFx.playBallThrow();

    function groundYAtU(uVal) {
      // Smoothly slopes from exact release height (u=0) to the Pokémon's ground plane (u=1)
      const clampedU = Math.min(1.38, Math.max(-0.2, uVal));
      return startDy * (1 - clampedU) + (targetY + 52) * clampedU;
    }

    function finishThrowReset() {
      $('throw-shadow').hidden=true;
      clearBallTrailDots();
      if (ballEl) {
        ballEl.classList.remove('is-flying', 'is-dragging', 'curve-charged');
        ballEl.style.transition = 'transform 0.16s ease, opacity 0.16s ease';
        ballEl.style.transform = '';
        ballEl.style.opacity = '1';
      }
      if (ballImg) ballImg.style.transform = '';
      if (gradeEl) gradeEl.hidden = true;
      if (curveEl) curveEl.hidden = true;
      pogoThrowing = false;
    }

    function stepPhysics(now) {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastT) / 1000));
      lastT = now;
      const elapsed = (now - startT) / 1000;

      if (bid === 'master_ball') {
        vx += (targetX - x) * 10 * dt;
        vu = Math.max(1.85, vu);
      } else if (spinStrength !== 0) {
        // Real Magnus-effect lateral curve force proportional to depth velocity!
        const magnusAx = spinStrength * 740 * Math.max(0.55, vu / 1.6);
        vx = (vx + magnusAx * dt) * (1 - 0.14 * dt);
      } else {
        vx *= (1 - 0.10 * dt);
      }

      x += vx * dt;
      u += vu * dt;
      vh -= g * dt;
      h += vh * dt;
      rotDeg += (isCurveball ? (spinDir >= 0 ? 1180 : -1180) : 420) * dt;

      // True 3D perspective foreshortening: 1 / (1 + 1.05 * u)
      const scale = Math.max(0.32, Math.min(1.15, 1 / (1 + 1.05 * Math.max(0, u))));
      const screenY = groundYAtU(u) - h * scale;
      flightShadow(restX+x,restY+groundYAtU(u)+18*scale,scale,h*scale);
      if (ballEl) {
        ballEl.style.transform = 'translate3d(' + x.toFixed(1) + 'px, ' + screenY.toFixed(1) + 'px, 0) scale(' + scale.toFixed(3) + ')';
      }
      if (ballImg) {
        ballImg.style.transform = 'rotate(' + rotDeg.toFixed(0) + 'deg)';
      }

      // Emit smooth fading trail dots to accentuate the 3D curveball arc!
      trailTimer += dt;
      if (trailDots.length && trailTimer >= 0.028) {
        trailTimer = 0;
        const td = trailDots[trailIdx % trailDots.length];
        trailIdx++;
        td.x = restX + x;
        td.y = restY + screenY;
        td.s = Math.max(0.45, scale * 1.15);
        td.o = isCurveball ? 0.92 : 0.45;
      }
      for (let ti = 0; ti < trailDots.length; ti++) {
        const td = trailDots[ti];
        if (td.o > 0.01) {
          td.o = Math.max(0, td.o - dt * 3.1);
          td.el.style.left = td.x.toFixed(1) + 'px';
          td.el.style.top = td.y.toFixed(1) + 'px';
          td.el.style.opacity = td.o.toFixed(2);
          td.el.style.transform = 'translate(-50%, -50%) scale(' + (td.s * (0.4 + td.o * 0.7)).toFixed(2) + ')';
        }
      }

      // Collision check as the ball passes through the Pokémon's 3D depth plane (u = 0.85 .. 1.16)
      if (!hitDone && !deflected && bounces === 0 && u >= 0.85 && u <= 1.16) {
        let curTargetX = targetX;
        let curTargetY = targetY;
        if (ringOuter) {
          const rRect = ringOuter.getBoundingClientRect();
          if (rRect.width > 0) {
            curTargetX = (rRect.left + rRect.width / 2) - restX;
            curTargetY = (rRect.top + rRect.height / 2) - restY;
          }
        }
        const dxT = x - curTargetX;
        const dyT = screenY - curTargetY;
        const dist = Math.hypot(dxT, dyT);
        if (bid === 'master_ball' || dist <= outerHitRadius) {
          if (encAttacking && bid !== 'master_ball') {
              if (returnDeflection(ballEl,bid,finishThrowReset)) return;
            deflected = true;
            vu = -1.25;
            vh = 460;
            vx = (dxT >= 0 ? 1 : -1) * 210;
            spinStrength = 0;
            missedReason = activeEncounter.species.name + ' attacked and deflected your ' + Data.ITEMS[bid].name + '!';
            if (gradeEl) {
              impactText('DEFLECTED!');
            }
            if (SoundFx) SoundFx.playBallBounceOff();
          } else {
            hitDone = true;
            let {grade,mult,bonusXp}=Ecology.throwQuality(dist<=innerRingRadius?snapRingScale:1,bid);
            if (isCurveball) {
              mult = +(mult * 1.70).toFixed(2);
              bonusXp += 20;
              grade = (grade ? grade + ' + ' : '') + 'CURVEBALL!';
            }
            if (gradeEl && grade) {
              impactText(grade + (state.devMode ? ' (×' + mult.toFixed(2) + ')' : ''));
            }
            setTimeout(function () {
              finishThrowReset();
              handleThrowBall(bid, { grade: grade, mult: mult, bonusXp: bonusXp });
            }, 150);
            return;
          }
        } else if (!missedReason && u >= 1.04) {
          if (dyT < -58) missedReason = 'Overshot! Use a slightly gentler flick.';
          else if (isCurveball && dxT > 38) missedReason = 'Curved past the RIGHT — aim slightly left when spinning clockwise!';
          else if (isCurveball && dxT < -38) missedReason = 'Curved past the LEFT — aim slightly right when spinning counter-clockwise!';
          else if (dxT > 0) missedReason = 'Missed wide to the right!';
          else missedReason = 'Missed wide to the left!';
        }
      }

      // Ground bounce physics!
      if (h <= 0 && elapsed > 0.06) {
        h = 0;
        if (bounces === 0 && !missedReason) {
          if (u < 0.85) missedReason = 'Fell short and bounced! Flick a little faster.';
          else missedReason = 'Bounced past the Pokémon!';
        }
        bounces += 1;
        if (bounces === 1 && SoundFx) SoundFx.playBallBounceOff();
        vh = Math.abs(vh) * 0.44;
        vx *= 0.60;
        vu *= 0.46;
        spinStrength = 0;
      }

      const maxEdge = Math.max(260, global.innerWidth * 0.65);
      if ((bounces >= 2 && h <= 3 && Math.abs(vh) < 110) || elapsed >= 1.20 || Math.abs(x) > maxEdge) {
        state.bag[bid] = Math.max(0, (state.bag[bid] || 0) - 1);
        Journey.record(state,'throw',{grade:0});
        Storage.save(state);
        if (gradeEl) {
          impactText(deflected ? 'DEFLECTED!' : 'MISSED!');
        }
        if ($('enc-log')) {
          $('enc-log').textContent = (missedReason || 'Missed!') + ' (' + Data.ITEMS[bid].name + ' lost — ' + (state.bag[bid] || 0) + ' left).';
        }
        if (ballEl) ballEl.style.opacity = '0';
        setTimeout(function () {
          finishThrowReset();
          renderEncounterControls();
          updatePogoBallCircle();
        }, 280);
        return;
      }

      requestAnimationFrame(stepPhysics);
    }

    requestAnimationFrame(stepPhysics);
  }

  // Temporarily disable manual 3D flicking (code preserved intact below — flip to true to re-enable!)
  // Right now, tapping the Poké Ball smoothly launches it straight to the center of the Pokémon's target ring!
  const ENABLE_POGO_FLICK_THROW = false;

  function launchBerryThrow(berryId) {
    if (!activeEncounter || !state.started || pogoThrowing || encounterLocked || activeBerry) return;
    if ((state.bag[berryId] || 0) <= 0 || !Data.ITEMS[berryId]) return;

    pogoThrowing = true;
    selectedThrowBerryId = null; // Clear immediately so rapid double-taps cannot double-fire or lock the slot!
    const ballEl = $('enc-throw-ball');
    const ballImg = $('enc-throw-ball-img');
    const encounter = activeEncounter;
    const target = $('enc-wild-sprite');

    if (ballEl) {
      ballEl.classList.remove('is-dragging');
      ballEl.classList.add('is-flying');
      ballEl.style.transition = 'none';
    }
    if (SoundFx) SoundFx.playBallThrow();

    // Measure after releasing the drag so the arc ends at the sprite, not the pointer.
    ballEl.style.transform = 'none';
    const origin = ballEl.getBoundingClientRect();
    const restX = origin.left + origin.width/2, restY = origin.top + origin.height/2;
    const durMs = 390;
    const startT = performance.now();
    function stepBerryArc(now) {
      if (activeEncounter !== encounter || !pogoThrowing || activeBattle) return;
      const t = Math.max(0,Math.min(1, (now-startT)/durMs));
      const rect = target.getBoundingClientRect();
      const tx = rect.left + rect.width*.5 - restX;
      const ty = rect.top + rect.height*.40 - restY;
      const easeT = 1 - Math.pow(1 - t, 1.45);
      const x = tx * easeT;
      const arcLift = Math.sin(t * Math.PI) * 105;
      const y = ty * easeT - arcLift;
      const remaining = Math.min(1,(1-t)/.21);
      const scale = (1-.48*easeT)*remaining;
      ballEl.style.opacity = String(remaining);
      const rot = t * 420;
      if (ballEl) {
        ballEl.style.transform = 'translate3d(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px, 0) scale(' + scale.toFixed(3) + ')';
      }
      if (ballImg) {
        ballImg.style.transform = 'rotate(' + rot.toFixed(0) + 'deg)';
      }
      if (t < 1) {
        requestAnimationFrame(stepBerryArc);
        return;
      }

      // Berry landed straight on the Pokémon! Apply effect, play happy hop + heart burst, and swap slot back to Poké Ball!
      state.bag[berryId] -= 1;
      activeBerry = berryId;
      if(berryId.endsWith('_berry'))Journey.record(state,'feed');
        if(activeEncounter?.lesson)state.opening.fed=true;
      selectedThrowBerryId = null;
      if (berryId === 'poffin' && activeEncounter) {
        activeEncounter.calmTurnsLeft = 2;
      }
      Storage.save(state);

      if (SoundFx && SoundFx.playSpawnChime) SoundFx.playSpawnChime({ volume: 0.72 });
      const stage = $('enc-stage');
      if (stage) {
        const pop = document.createElement('div');
        pop.className = 'enc-berry-fed-pop';
        pop.textContent = berryId === 'poffin' ? 'Calm!' : 'Yum!';
        stage.appendChild(pop);
        setTimeout(() => pop.remove(), 1650);
      }
      const wc = $('enc-wild-center');
      if (wc) {
        wc.classList.remove('enc-wild-happy');
        void wc.offsetWidth;
        wc.classList.add('enc-wild-happy');
        setTimeout(function () { wc.classList.remove('enc-wild-happy'); }, 520);
      }

      // Swap in the next ball at rest without animating the berry back down.
      resetThrowBallElement();
      ballEl.style.transition = 'none';
      ballEl.style.visibility = 'hidden';
      renderEncounterControls();
      updatePogoBallCircle();
      void ballEl.offsetWidth;
      ballEl.style.visibility = '';
      ballEl.style.transition = '';
      if ($('enc-log')) {
        $('enc-log').textContent = 'Fed ' + Data.ITEMS[berryId].name + ' to ' + (activeEncounter ? activeEncounter.species.name : 'the Pokémon') + '! ' + Data.ITEMS[berryId].desc;
      }
    }
    requestAnimationFrame(stepBerryArc);
  }

  function syncQuickBuyBallUi() {
    const inp = $('qb-qty-input');
    const confirmBtn = $('btn-qb-confirm');
    const balEl = $('qb-balance-note');
    const it = Data.ITEMS[quickBuyBallId] || Data.ITEMS.poke_ball;
    const price = (it && it.price) ? it.price : 200;
    const rawQty = inp ? parseInt(inp.value, 10) : 5;
    const qty = Math.max(1, Math.min(99, isNaN(rawQty) ? 1 : rawQty));
    const total = price * qty;
    const bal = (state && typeof state.pokedollars === 'number') ? state.pokedollars : 0;
    const premierBonus = (quickBuyBallId === 'poke_ball' && qty >= 10) ? (' (+' + Math.floor(qty / 10) + ' Premier)') : '';
    if (confirmBtn) {
      confirmBtn.textContent = 'Buy ×' + qty + ' (₽' + total.toLocaleString() + ')' + premierBonus;
      confirmBtn.disabled = bal < total || !Progression.canBuy(state,quickBuyBallId);
    }
    if (bal < total) showMoneyTip();
    if (balEl) {
      balEl.textContent = 'Your Balance: ₽' + bal.toLocaleString() + ' · ' + it.name + ' (₽' + price.toLocaleString() + ' each)' +
        (bal < total ? ' — Not enough ₽!' : '');
    }
  }

  function openQuickBuyBallModal(ballId) {
    const modal = $('quick-buy-ball-modal');
    if (!modal) return;
    quickBuyBallId = Progression.canBuy(state, ballId) && Data.ITEMS[ballId].category === 'ball' ? ballId : 'poke_ball';
    const it = Data.ITEMS[quickBuyBallId] || Data.ITEMS.poke_ball;
    if ($('qb-prompt-text')) {
      $('qb-prompt-text').textContent = 'Buy more ' + it.name + 's?';
    }
    if ($('qb-qty-input')) $('qb-qty-input').value = '5';
    syncQuickBuyBallUi();
    modal.hidden = false;
  }

  function confirmQuickBuyBall() {
    const inp = $('qb-qty-input');
    const it = Data.ITEMS[quickBuyBallId] || Data.ITEMS.poke_ball;
    const price = (it && it.price) ? it.price : 200;
    const qty = Math.max(1, Math.min(99, parseInt(inp && inp.value, 10) || 1));
    const total = price * qty;
    if (!state || !state.started || state.pokedollars < total) {
      syncQuickBuyBallUi();
      return;
    }
    const receipt = Progression.purchase(state, quickBuyBallId, qty);
    if (!receipt) return;
    const bonusPremier = receipt.bonus;
    selectedBallId = quickBuyBallId;
    Storage.save(state);
    if ($('quick-buy-ball-modal')) $('quick-buy-ball-modal').hidden = true;
    renderProfileUI();
    updatePlayHudBadge();
    renderEncounterControls();
    updatePogoBallCircle();
    showToast(
      'Purchased ' + qty + '× ' + it.name + (bonusPremier ? (' +' + bonusPremier + ' Premier Ball') : '') + ' for ₽' + total.toLocaleString() + '!',
      null,
      quickBuyBallId,
      { allowInEncounter: true }
    );
  }

  function launchAutoAimedThrow() {
    if (!activeEncounter || !state.started || pogoThrowing || encounterLocked) return;
    if (selectedThrowBerryId && !activeBerry && (state.bag[selectedThrowBerryId] || 0) > 0) {
      launchBerryThrow(selectedThrowBerryId);
      return;
    }
    const bid = ensureValidSelectedBall();
    if ((state.bag[bid] || 0) <= 0) {
      openQuickBuyBallModal(bid);
      return;
    }


    pogoThrowing = true;
    const ballEl = $('enc-throw-ball');
    const ballImg = $('enc-throw-ball-img');
    const gradeEl = $('enc-throw-grade');
    const ringOuter = $('enc-target-outer');
    const snapRingScale = pogoRingScale;

    if (ballEl) {
      ballEl.classList.remove('is-dragging');
      ballEl.classList.add('is-flying');
      ballEl.style.transition = 'none';
    }
    if (SoundFx) SoundFx.playBallThrow();

    let restX = global.innerWidth / 2;
    let restY = global.innerHeight - 64;
    if (ballEl && ballEl.parentElement) {
      const bp = ballEl.parentElement.getBoundingClientRect();
      if (bp.width > 0) {
        restX = bp.left + bp.width / 2;
        restY = bp.top + 34;
      }
    }

    const durMs = 460;
    const startT = performance.now();

    function stepAutoArc(now) {
      const t = Math.min(1, (now - startT) / durMs);
      // Track live target ring center every frame so it always lands dead-center on the Pokémon!
      let tx = 0;
      let ty = -260;
      if (ringOuter) {
        const rr = ringOuter.getBoundingClientRect();
        if (rr.width > 0) {
          tx = (rr.left + rr.width / 2) - restX;
          ty = (rr.top + rr.height / 2) - restY;
        }
      }
      const easeT = 1 - Math.pow(1 - t, 1.45);
      const x = tx * easeT;
      const arcLift = Math.sin(t * Math.PI) * 115;
      const y = ty * easeT - arcLift;
      const scale = Math.max(0.45, 1.0 - 0.50 * easeT);
      flightShadow(restX+x,restY+(ty+52)*easeT+18*scale,scale,arcLift+52*easeT);
      const rot = t * 540;

      if (ballEl) {
        ballEl.style.transform = 'translate3d(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px, 0) scale(' + scale.toFixed(3) + ')';
      }
      if (ballImg) {
        ballImg.style.transform = 'rotate(' + rot.toFixed(0) + 'deg)';
      }

      if (t < 1) {
        requestAnimationFrame(stepAutoArc);
        return;
      }

      // Impact at center of catching circle! Check wild attack deflection first
      if (encAttacking && bid !== 'master_ball') {
        if (returnDeflection(ballEl,bid,resetThrowBallElement)) return;
        if (SoundFx) SoundFx.playBallBounceOff();
      if(!PokeEco.shortMotion&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
        ballEl.animate([{translate:'0 0'},{translate:(Math.random()<.5?'-':'')+'95px 55px',opacity:0}],310);
        state.bag[bid] = Math.max(0, (state.bag[bid] || 0) - 1);
        Journey.record(state,'throw',{grade:0});
        Storage.save(state);
        if (gradeEl) {
          impactText('DEFLECTED!');
        }
        if ($('enc-log')) {
          $('enc-log').textContent = activeEncounter.species.name + ' attacked and knocked your ' + Data.ITEMS[bid].name + ' away! Wait for its attack to end.';
        }
        setTimeout(function () {
          resetThrowBallElement();
          renderEncounterControls();
          updatePogoBallCircle();
        }, 320);
        return;
      }

      const {grade,mult,bonusXp}=Ecology.throwQuality(snapRingScale,bid);
      if (gradeEl && grade) {
        impactText(grade + (state.devMode ? ' (×' + mult.toFixed(2) + ')' : ''));
      }
      setTimeout(function () {
        resetThrowBallElement();
        handleThrowBall(bid, { grade: grade, mult: mult, bonusXp: bonusXp });
      }, 130);
    }

    requestAnimationFrame(stepAutoArc);
  }

  function bindPogoThrowCircle() {
    const ballEl = $('enc-throw-ball');
    const ballImg = $('enc-throw-ball-img');
    if (!ballEl) return;

    // Tap-to-throw mode (active while ENABLE_POGO_FLICK_THROW is false; flicking code preserved below!)
    // Uses pointerdown (with dedupe) so micro-movement of finger/mouse NEVER swallows a 2nd tap!
    if (!ENABLE_POGO_FLICK_THROW) {
      let lastTapThrowTs = 0;
      const fireTapThrow = function (ev) {
        ev.preventDefault();
        const nowT = Date.now();
        if (nowT - lastTapThrowTs < 160) return;
        lastTapThrowTs = nowT;
        launchAutoAimedThrow();
      };
      ballEl.addEventListener('pointerdown', fireTapThrow);
      ballEl.addEventListener('click', fireTapThrow);
      const wild=$('enc-wild-sprite');
      const throwAtWild=ev=>{
        if(activeBattle||!activeEncounter||$('enc-stage').classList.contains('in-battle-mode')||
          !ballEl.getClientRects().length||!$('enc-balls-drawer').hidden||!$('enc-catch-ball-stage').hidden)return;
        fireTapThrow(ev);
      };
      wild.addEventListener('pointerdown',throwAtWild);
      wild.addEventListener('click',throwAtWild);
      return;
    }
    let dragging = false;
    let activePtrId = null;
    let restCenterX = 0, restCenterY = 0;
    let curDx = 0, curDy = 0;
    let targetDx = 0, targetDy = 0;
    let lastX = 0, lastY = 0;
    let prevSegDx = 0, prevSegDy = 0;
    let hasPrevSeg = false;
    let spinEnergy = 0;       // Signed accumulated spin momentum (positive = clockwise, negative = counter-clockwise)
    let spinVisualDeg = 0;
    let curveCharged = false;
    let spinDir = 1;
    let recentPts = [];
    let dragRafId = null;
    let lastDragFrameT = 0;

    function stopDragRaf() {
      if (dragRafId) {
        cancelAnimationFrame(dragRafId);
        dragRafId = null;
      }
    }

    function runDragRaf(now) {
      if (!dragging) { dragRafId = null; return; }
      const dt = Math.min(0.05, Math.max(0.004, (now - lastDragFrameT) / 1000));
      lastDragFrameT = now;

      // Ultra-fluid low-latency follow + continuous spin momentum even when circling freely anywhere on screen!
      curDx += (targetDx - curDx) * Math.min(1, dt * 36);
      curDy += (targetDy - curDy) * Math.min(1, dt * 36);

      // Gentle spin decay if finger pauses, while preserving silky curveball momentum during circles
      spinEnergy *= Math.pow(0.28, dt);
      if (Math.abs(spinEnergy) < 0.02) spinEnergy = 0;

      const absSpin = Math.abs(spinEnergy);
      if (absSpin >= 1.85) {
        const wasCharged = curveCharged;
        curveCharged = true;
        spinDir = spinEnergy >= 0 ? 1 : -1;
        ballEl.classList.add('curve-charged');
        const cb = $('enc-curve-badge');
        if (cb) {
          cb.textContent = spinDir >= 0 ? 'CURVE ↻ ×1.7 · aim left' : 'CURVE ↺ ×1.7 · aim right';
          cb.hidden = false;
        }
        if (!wasCharged && SoundFx && SoundFx.playCurveSparkle) {
          SoundFx.playCurveSparkle();
        }
      } else if (curveCharged && absSpin < 0.55) {
        curveCharged = false;
        ballEl.classList.remove('curve-charged');
        if ($('enc-curve-badge')) $('enc-curve-badge').hidden = true;
      }

      if (absSpin > 0.08) {
        const visualRpmDegPerSec = Math.max(-1450, Math.min(1450, spinEnergy * 340));
        spinVisualDeg += visualRpmDegPerSec * dt;
      }

      ballEl.style.transform = 'translate3d(' + curDx.toFixed(1) + 'px, ' + curDy.toFixed(1) + 'px, 0)';
      if (ballImg) {
        ballImg.style.transform = 'rotate(' + spinVisualDeg.toFixed(0) + 'deg)';
      }

      dragRafId = requestAnimationFrame(runDragRaf);
    }

    ballEl.addEventListener('pointerdown', function (ev) {
      if (!activeEncounter || pogoThrowing || encounterLocked) return;

      ev.preventDefault();
      dragging = true;
      activePtrId = ev.pointerId;
      const bRect = ballEl.getBoundingClientRect();
      restCenterX = bRect.left + bRect.width / 2;
      restCenterY = bRect.top + bRect.height / 2;
      curDx = ev.clientX - restCenterX;
      curDy = ev.clientY - restCenterY;
      targetDx = curDx;
      targetDy = curDy;
      lastX = ev.clientX;
      lastY = ev.clientY;
      prevSegDx = 0;
      prevSegDy = 0;
      hasPrevSeg = false;
      spinEnergy = 0;
      spinVisualDeg = 0;
      curveCharged = false;
      recentPts = [{ x: ev.clientX, y: ev.clientY, t: performance.now() }];
      ballEl.style.transition = 'none';
      ballEl.classList.add('is-dragging');
      try { ballEl.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      lastDragFrameT = performance.now();
      stopDragRaf();
      dragRafId = requestAnimationFrame(runDragRaf);
    });

    ballEl.addEventListener('pointermove', function (ev) {
      if (!dragging || (activePtrId !== null && ev.pointerId !== activePtrId)) return;
      ev.preventDefault();
      const now = performance.now();
      // Full-screen freedom: drag & spin ANYWHERE inside the viewport!
      const margin = 28;
      const clampedClientX = Math.max(margin, Math.min(global.innerWidth - margin, ev.clientX));
      const clampedClientY = Math.max(margin, Math.min(global.innerHeight - margin, ev.clientY));
      targetDx = clampedClientX - restCenterX;
      targetDy = clampedClientY - restCenterY;

      const sdx = clampedClientX - lastX;
      const sdy = clampedClientY - lastY;
      const segLen = Math.hypot(sdx, sdy);
      if (segLen >= 3) {
        if (hasPrevSeg) {
          // Signed turning angle via 2D cross product — works cleanly no matter WHERE on screen you spin!
          const cross = prevSegDx * sdy - prevSegDy * sdx;
          const dot = prevSegDx * sdx + prevSegDy * sdy;
          const turnRad = Math.atan2(cross, dot);
          if (Math.abs(turnRad) < 1.9) {
            spinEnergy = Math.max(-5.5, Math.min(5.5, spinEnergy + turnRad * 1.45));
          }
        }
        prevSegDx = sdx;
        prevSegDy = sdy;
        hasPrevSeg = true;
        lastX = clampedClientX;
        lastY = clampedClientY;
      }

      recentPts.push({ x: clampedClientX, y: clampedClientY, t: now });
      while (recentPts.length > 12 || (recentPts.length > 2 && now - recentPts[0].t > 120)) {
        recentPts.shift();
      }
    });

    function finishDrag(ev) {
      if (!dragging || (activePtrId !== null && ev.pointerId !== activePtrId)) return;
      dragging = false;
      activePtrId = null;
      stopDragRaf();
      try { ballEl.releasePointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      ballEl.classList.remove('is-dragging');

      const now = performance.now();
      // Compute smooth release velocity over the last ~85ms of actual finger motion (never killed by a brief lift pause!)
      const activePts = recentPts.filter(function (p) { return (now - p.t) <= 95; });
      if (activePts.length < 2) activePts.push({ x: ev.clientX, y: ev.clientY, t: now });

      let sumW = 0, sumVx = 0, sumVyUp = 0;
      for (let i = 1; i < activePts.length; i++) {
        const dtSeg = activePts[i].t - activePts[i - 1].t;
        if (dtSeg < 1.5) continue;
        const w = i; // Weight the most recent release frames highest
        sumVx += ((activePts[i].x - activePts[i - 1].x) / dtSeg) * w;
        sumVyUp += ((activePts[i - 1].y - activePts[i].y) / dtSeg) * w;
        sumW += w;
      }
      const vxPxMs = sumW > 0 ? (sumVx / sumW) : 0;
      const vyUpPxMs = sumW > 0 ? (sumVyUp / sumW) : 0;
      const speedMag = Math.hypot(vxPxMs, vyUpPxMs);
      const isUpwardFlick = vyUpPxMs > 0.14 || (speedMag > 0.30 && vyUpPxMs > 0.08);

      if (isUpwardFlick) {
        launchPogoBallArc(curDx, curDy, vxPxMs, Math.max(0.24, vyUpPxMs), curveCharged, spinDir);
      } else {
        if ($('enc-log') && activeEncounter) {
          $('enc-log').textContent = 'Spin anywhere for a Curveball, then flick upward toward the Pokémon!';
        }
        ballEl.style.transition = 'transform 0.18s ease';
        ballEl.style.transform = '';
        if (ballImg) ballImg.style.transform = '';
        ballEl.classList.remove('curve-charged');
        if ($('enc-curve-badge')) $('enc-curve-badge').hidden = true;
      }
    }

    ballEl.addEventListener('pointerup', finishDrag);
    ballEl.addEventListener('pointercancel', finishDrag);
  }

  function loadItemRatesIntoEditor() {
    const r = worldAssetRates || Storage.DEFAULT_WORLD_ASSET_RATES;
    Object.keys(Storage.DEFAULT_WORLD_ASSET_RATES).forEach(function (k) {
      const inp = $('rate-' + k);
      if (inp) inp.value = String(r[k]);
    });
  }

  function saveItemRatesFromEditor() {
    const next = Object.assign({}, worldAssetRates);
    Object.keys(Storage.DEFAULT_WORLD_ASSET_RATES).forEach(function (k) {
      const inp = $('rate-' + k);
      if (inp) {
        const v = Number(inp.value);
        if (!isNaN(v) && v >= 0) next[k] = v;
      }
    });
    worldAssetRates = next;
    Storage.saveWorldAssetRates(worldAssetRates);
    if (walker) populateWorldAssetsAround(walker.lat, walker.lon, true);
    setStatus('Saved custom Overworld Item & Object spawn rates!');
  }

  // Guarantees the Poké Ball throw circle is ALWAYS visible, centered & ready on every new encounter!
  function resetThrowBallElement() {
    $('throw-shadow').hidden=true;
    if(assistSprite?.isConnected){
      for(const a of assistSprite.getAnimations())a.cancel();
      assistSprite.remove();
    }
    pogoThrowing = false;
    clearBallTrailDots();
    const ballEl = $('enc-throw-ball');
    const ballImg = $('enc-throw-ball-img');
    if (ballEl) {
      ballEl.style.visibility = '';
      ballEl.style.transition = '';
      ballEl.style.transform = '';
      ballEl.style.opacity = '1';
      ballEl.classList.remove('curve-charged', 'throwing', 'is-dragging', 'is-flying');
    }
    if (ballImg) ballImg.style.transform = '';
    const gradeEl = $('enc-throw-grade');
    if (gradeEl) gradeEl.hidden = true;
    const curveEl = $('enc-curve-badge');
    if (curveEl) curveEl.hidden = true;
  }

  function statusIcon(el, status) {
    el.replaceChildren(TypeIcons.status(status));
  }

  function setEncounterName(name,speciesId){
    const label=$('enc-hud-name'),owned=$('enc-hud-owned');
    label.textContent=name;
    // Use the identity on display. A disguise must never give Ditto away.
    owned.hidden=!speciesId||!state.pokedex?.[speciesId]?.caught;
    if(!owned.hidden&&!owned.getAttribute('src'))owned.src=GbaAssets.getItemIconUrl('poke_ball');
  }
  function showCatchHealth(enc) {
    // A read-only preview must not roll or attach a new battle state.
    const mon = enc.combatState||Combat.createWildBattleMon({...enc});
    showConditions(mon?.status);
    if (mon?.status === 'SLP' || mon?.status === 'FRZ') {
      const image = $('enc-wild-sprite');
      delete image.dataset.loadedKey;
      image.style.transform = 'scale(var(--spr-scale,1))';
      image.src = Data.getFallbackSpriteUrl(enc.speciesId,!!enc.shiny,enc.form);
    }
    const badge = $('bat-foe-status');
    badge.hidden = !mon?.status;
    if (mon?.status) {
      statusIcon(badge,mon.status);
      badge.className = 'status-badge st-' + mon.status;
    }
    const hp = $('bat-foe-hp-wrap');
    hp.hidden = !mon;
    if (hp.hidden) return;
    const percent = 100 * mon.hp / mon.maxHp;
    const bar = $('bat-foe-hp-bar');
    bar.style.width = percent.toFixed(1) + '%';
    bar.classList.toggle('is-mid', percent <= 50 && percent > 20);
    bar.classList.toggle('is-low', percent <= 20);
    $('bat-foe-meta').textContent = mon.hp + ' / ' + mon.maxHp + ' HP';
  }

  function renderActiveEncounter(announcementText, logText) {
    if (!activeEncounter) return;
    const enc = activeEncounter;
    const sp = enc.species;
    const sz = enc.size;
    for (const hit of impacts.values()) hit.clear();

    $('enc-wild-center').classList.remove('knocked-out');
    $('enc-partner-observer').classList.remove('knocked-out');
    // Reset catch-stage, drawers & Poké Ball completely so every encounter opens clean & full-screen!
    clearCatchShakeTimers();
    if (catchCloseTimerId) {
      clearTimeout(catchCloseTimerId);
      catchCloseTimerId = null;
    }
    encounterLocked = false;
    pogoThrowing = false;
    selectedThrowBerryId = null;
    if ($('enc-catch-ball-stage')) $('enc-catch-ball-stage').hidden = true;
    if ($('enc-berries-drawer')) $('enc-berries-drawer').hidden = true;
    if ($('enc-balls-drawer')) $('enc-balls-drawer').hidden = true;
    if ($('enc-details-drawer')) $('enc-details-drawer').hidden = true;
    resetThrowBallElement();
    const fleeInfo = Ecology.computeWildFleeChance(enc, env, activeBerry);

    const genderTag = (enc.gender && enc.gender !== 'Genderless') ? (' (' + enc.gender + ')') : '';
    $('enc-title').textContent =
      (enc.shiny ? '[SHINY ★] ' : '') +
      '#' + String(sp.id).padStart(3, '0') + ' ' + sp.name +
      genderTag + ' — Lv. ' + enc.level;

    // Lock the capture stage biome & time when the encounter begins so moving mid-catch NEVER swaps the background!
    if (!enc.lockedBiome) enc.lockedBiome = env.biome || 'park';
    if (!enc.lockedTime) enc.lockedTime = env.time || 'day';
    const stage = $('enc-stage');
    if (stage) {
      stage.className = 'enc-stage pogo-stage enc-stage-full biome-' + enc.lockedBiome + ' stage-' + enc.lockedTime;
    }
    if ($('battle-top-controls')) $('battle-top-controls').hidden = true;
    if ($('bat-ply-hud')) $('bat-ply-hud').hidden = true;
    if ($('enc-battle-deck')) $('enc-battle-deck').setAttribute('aria-hidden', 'true');
    showCatchHealth(enc);
    if ($('enc-hud-name')) {
      setEncounterName((enc.shiny ? '★ ' : '') + sp.name + genderTag,sp.id);
    }
    if ($('enc-hud-level')) {
      $('enc-hud-level').textContent = 'Lv.' + enc.level;
    }
    if ($('enc-hud-meta')) {
      const pityHere = (state.speciesPity && state.speciesPity[enc.speciesId]) || 0;
      const comboHere = (state.catchCombo && state.catchCombo.activeSpeciesId === enc.speciesId && state.catchCombo.count > 0) ? state.catchCombo.count : 0;
      $('enc-hud-meta').innerHTML = TypeIcons.html(sp.types);
      if(state.devMode)$('enc-hud-meta').append(' · ' + sz.code + ' (' + sz.actualHeightM.toFixed(2) + 'm) · ' + enc.nature.name +
        (state.devMode && pityHere > 0 ? (' · Familiarity +' + pityHere + '%') : '') +
        (state.devMode && comboHere > 0 ? (' · Combo ×' + comboHere) : ''));
    }

    if ($('enc-catch-banner')) $('enc-catch-banner').hidden = true;
    const wildCenter = $('enc-wild-center');
    if (wildCenter) {
      wildCenter.hidden = false;
      wildCenter.classList.remove('enc-wild-breakout', 'enc-escape-teleport', 'enc-escape-fly', 'enc-escape-dash', 'enc-escape-stretch', 'enc-wild-happy');
      wildCenter.classList.toggle('is-flying', !!activeEncounter?.airborne || isEncounterFlyingSpecies(sp));
    }
    const wildImg = $('enc-wild-sprite');
    const scene=$('enc-stage');
    scene.querySelector('.field-remnant')?.remove();
    const kind=({dig:'dig_patch',rock_smash:'smash_rock'})[enc.fieldSource];
    if(kind&&document.body.classList.contains('field-encounter')){
      const prop=new Image();
      prop.className='field-remnant '+kind;
      prop.alt='';
      prop.src=kind==='smash_rock'?'assets/field/breakable_rock.png':GbaAssets.getWorldAssetUrl(kind,null,0);
      scene.prepend(prop);
    }
    wildImg?.classList.remove('swimming-hover');
    const loadBadge = $('enc-sprite-loading');
    if (wildImg) {
      const sprScale = PokeEco.battleMotion.spriteScale(sp,sz?.code);
      wildImg.style.setProperty('--spr-scale', String(sprScale));
      wildImg.style.transform = 'scale(' + sprScale + ')';

      // Zero-Flicker Load Gate: immediately hide previous Pokémon until the new sprite finishes loading!
      // Skip reloading if the exact same species/shiny sprite is already loaded (keeps breakouts seamless & fast!)
      const targetUrl = immobile() && !sp.form ? Data.getFallbackSpriteUrl(sp.id, enc.shiny,enc.form) : Data.getGen5AnimatedUrl(sp.id, enc.shiny, false, sp.form);
      const fallbackUrl = Data.getFallbackSpriteUrl(sp.id, enc.shiny,enc.form);
      if (wildImg.dataset.loadedKey === (sp.id + '_' + (enc.shiny ? 1 : 0) + (sp.form || '')) && wildImg.complete && wildImg.naturalWidth > 0) {
        wildImg.classList.remove('is-loading');
        alignFeet(wildImg);
        if (loadBadge) loadBadge.hidden = true;
        drawEncounterPixelShadow(performance.now());
      } else {
        const loadToken = String(Date.now()) + '_' + sp.id;
        wildImg.dataset.loadToken = loadToken;
        wildImg.dataset.loadedKey = sp.id + '_' + (enc.shiny ? 1 : 0) + (sp.form || '') + (immobile() ? '_still' : '');
        wildImg.classList.add('is-loading');
        wildImg.removeAttribute('src');
        if (loadBadge) loadBadge.hidden = false;

        const revealSprite = function () {
          if (wildImg.dataset.loadToken !== loadToken) return;
          wildImg.classList.remove('is-loading');
          alignFeet(wildImg);
          if (loadBadge) loadBadge.hidden = true;
          drawEncounterPixelShadow(performance.now());
        };
        wildImg.onload = revealSprite;
        wildImg.onerror = function () {
          if (wildImg.dataset.loadToken !== loadToken) return;
          if (wildImg.getAttribute('src') !== fallbackUrl) {
            wildImg.onerror = revealSprite;
            wildImg.src = fallbackUrl;
          } else {
            revealSprite();
          }
        };
        wildImg.src = targetUrl;
      }
    }

    const partnerObs = $('enc-partner-observer');
    const partnerBack = $('enc-partner-back');
    if (partnerObs) partnerObs.hidden = true;
    const helper=getLeadPartner();
    if(helper?.hp>0&&helper.friendship>=200)prepareAssist(helper);
    if (partnerBack) delete partnerBack.dataset.sprKey;

    drawEncounterPixelShadow(performance.now());

    if ($('btn-enc-flee')) $('btn-enc-flee').textContent = 'Run';
    const baseAnn = announcementText || Ecology.buildEncounterArrivalText(enc);
    $('enc-announcement').textContent = enc.guardedLoot
      ? (baseAnn + ' ' + sp.name + ' is guarding an item!')
      : baseAnn;

    const sizeText =
      sz.actualHeightM.toFixed(2) + ' m (' + formatDeltaPct(sz.deltaPct) +
      ' vs ' + sz.baseHeightM.toFixed(2) + ' m avg) — ' + sz.code + ' (' + sz.label + ')';

    const weightText = sp.weightHg ? (sp.weightHg / 10).toFixed(1) + ' kg (Heavy Ball ref)' : '—';
    const dittoTagText = sp.canBeDitto
      ? 'Eligible (1/' + Ecology.DITTO_DISGUISE_DENOMINATOR + ' chance to reveal Ditto on catch)'
      : 'Protected (cannot be a Ditto disguise)';

    const traitListText = (sp.traits && sp.traits.length) ? sp.traits.join(', ') : 'None';

    const pityHereD = (state.speciesPity && state.speciesPity[enc.speciesId]) || 0;
    const comboInfoD = Ecology.getCatchComboBonus(state.catchCombo, enc.speciesId);
    const detailRows = [
      ['Species / Types', sp.name + ' (' + sp.types.join(' / ') + ')' + genderTag + ' · Catch Rate: ' + sp.catchRate + ' · Throw #' + ((enc.throwsMade || 0) + 1)],
      ['Observed Behavior', (enc.wildBehavior || 'wandering') + ' in ' + (env.areaName || 'the wild') + (enc.calmTurnsLeft > 0 ? (' · Poffin Calm (' + enc.calmTurnsLeft + ' turns left)') : '')],
      ['Familiarity & Combo', (pityHereD > 0 ? ('Species Familiarity +' + pityHereD + '% catch') : 'Familiarity +0%') + (comboInfoD.count > 0 ? (' · '+comboInfoD.tierLabel+' · More likely in its usual habitat'+(comboInfoD.count>=20?' (max boost)':'')) : '')],
      ['Ability / Weight (PokéAPI)', enc.ability + ' · Weight: ' + weightText + (sp.genus ? ' · ' + sp.genus : '')],
      ['Spawn Probability', enc.spawnPercent.toFixed(2) + '% (Weight ' + enc.spawnWeight.toFixed(2) + ') · ' + enc.reasons.join(' · ')],
      ['Height & Size Roll', sizeText],
      ['Nature (PokéAPI)', enc.nature.name + ' (' + enc.nature.effectText + ') · ' + enc.characteristic],
      ['Shiny Roll (1/4,096)', enc.shiny ? 'YES — SHINY!' : 'Standard (Non-Shiny)'],
      ['Wild Escape on Break-Out', Math.round(fleeInfo.chance * 100) + '% — ' + fleeInfo.method],
      ['Special Traits / Ditto', 'Traits: ' + traitListText + ' · Ditto: ' + dittoTagText]
    ];

    $('enc-details').querySelector('tbody').innerHTML = detailRows.map(function (r) {
      return '<tr><th>' + escapeHtml(r[0]) + '</th><td>' + (r[0] === 'Species / Types' ? escapeHtml(r[1]).replace(sp.types.join(' / '),TypeIcons.html(sp.types)) : escapeHtml(r[1])) + '</td></tr>';
    }).join('');

    renderEncounterControls();
    $('enc-log').textContent = logText || '';
    $('encounter-box').hidden = false;
    updatePogoBallCircle();
    startPogoRingLoop();
  }

  function renderEncounterControls() {
    $('btn-enc-switch-battle').hidden=false;
    $('btn-enc-switch-battle').disabled=!!activeEncounter?.calmed||Combat.getFirstHealthyPartyIndex(state.party)<0;
    $('btn-enc-switch-battle').textContent=activeEncounter?.lesson?'FIGHT':'BATTLE';
    if (!activeEncounter) return;
    const hasProfile = !!(state.started && state.trainerName);

    if (!hasProfile) {
      $('enc-berries').innerHTML = '<span class="help-text">Create your Trainer Profile above to catch and store this Pokémon.</span>';
      $('enc-balls').innerHTML = '';
      return;
    }

    const berryIds = ['aim_berry','razz_berry','nanab_berry', 'pinap_berry', 'poffin', 'silver_berry', 'golden_berry'];
    $('enc-berries').innerHTML = berryChoices(berryIds,activeBerry) ||
      '<span class="help-text">No Berries or Chef Treats in your bag — collect from wild Berry Trees or visit the Traveling Chef!</span>';

    $('enc-berries').querySelectorAll('button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-berry');
        if (!activeEncounter || activeBerry || (state.bag[id] || 0) <= 0) return;
        // Place the chosen Berry into the center throw slot so the player taps it to toss it straight to the Pokémon!
        selectedThrowBerryId = id;
        if ($('enc-berries-drawer')) $('enc-berries-drawer').hidden = true;
        if ($('enc-balls-drawer')) $('enc-balls-drawer').hidden = true;
        updatePogoBallCircle();
        if ($('enc-log')) {
          $('enc-log').textContent = 'Selected ' + Data.ITEMS[id].name + ' — tap it in the center slot to toss it to ' + activeEncounter.species.name + '!';
        }
      });
    });

    const partner = getLeadPartner();
    const pityHereC = (state.speciesPity && state.speciesPity[activeEncounter.speciesId]) || 0;
    const catchCtx = { firstCatch: !state.stats.totalCatches, env: env, pokedex: state.pokedex, partner: partner, pityPct: pityHereC, catchCombo: state.catchCombo };

    // Keep the compact Berry & Ball bottom-bar buttons synced with active counts!
    const totalBerries = berryIds.reduce(function (acc, bid) { return acc + ((state.bag && state.bag[bid]) || 0); }, 0);
    if ($('btn-toggle-enc-berries')) {
      $('btn-toggle-enc-berries').innerHTML = activeBerry
        ? (itemIconImg(activeBerry, 22) + ' Active')
        : ('Berries (' + totalBerries + ')');
    }
    const curBid = ensureValidSelectedBall();
    if ($('btn-toggle-enc-balls')) {
      $('btn-toggle-enc-balls').textContent = 'BAG';
    }
    // Only display Poké Ball types the player actually owns (qty > 0 — hide unavailable balls cleanly!)
    const ownedBallIds = Data.POKE_BALL_IDS.filter(function (id) { return (state.bag[id] || 0) > 0; });
    if (ownedBallIds.length === 0) {
      $('enc-balls').innerHTML = '<span class="help-text">No Poké Balls left in your bag — tap the center Poké Ball to quick-buy!</span>';
    } else {
      $('enc-balls').innerHTML = ownedBallIds.map(function (id) {
        const it = Data.ITEMS[id];
        const qty = state.bag[id] || 0;
        const info = Ecology.computeCatchBallInfo(activeEncounter, id, activeBerry, {...catchCtx,badges:state.journey?.count});
        const pct = Math.round(info.chance * 100);
        const isBoosted = info.mult > 1.5;
        const isSelected = id === curBid;
        return '<button type="button" class="ball-btn' + (isBoosted ? ' boosted' : '') + (isSelected ? ' selected-ball' : '') + '" data-ball="' + id + '" title="' + escapeHtml(it.desc) + '">' +
          itemIconImg(id) + '<strong>' + escapeHtml(it.name) + '</strong> (' + qty + ') ×' + Number(info.mult.toFixed(2)) + (state.devMode
            ? ' — <strong>' + pct + '%</strong><br/><span class="modifiers-cell">' + escapeHtml(info.note) + '</span>' : '') + '</button>';
      }).join('');
    }

    // Show the rest of your Bag items (Medicine, Field Gear, Stones, Held Items, Fossils) greyed out at the end!
    const otherBox = $('enc-bag-other');
    if (otherBox) {
      const skipIds = {};
      Data.POKE_BALL_IDS.forEach(function (id) { skipIds[id] = true; });
      berryIds.forEach(function (id) { skipIds[id] = true; });
      const otherIds = Object.keys(state.bag || {}).filter(function (id) {
        return !skipIds[id] && (state.bag[id] || 0) > 0 && Data.ITEMS[id];
      });
      if (!otherIds.length) {
        otherBox.innerHTML = '<span class="help-text">No other items in your Bag.</span>';
      } else {
        otherBox.innerHTML = otherIds.map(function (id) {
          const it = Data.ITEMS[id];
          const qty = state.bag[id] || 0;
          return '<button type="button" class="ball-btn enc-disabled-item" disabled>' +
            itemIconImg(id) + '<strong>' + escapeHtml(it.name) + '</strong> (×' + qty + ')</button>';
        }).join('');
      }
    }

    $('enc-balls').querySelectorAll('button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const picked = btn.getAttribute('data-ball');
        selectedThrowBerryId = null;

        selectedBallId = picked;
        if ($('enc-balls-drawer')) $('enc-balls-drawer').hidden = true;
        $('enc-balls').querySelectorAll('button').forEach(function (b) {
          b.classList.toggle('selected-ball', b.getAttribute('data-ball') === selectedBallId);
        });
        updatePogoBallCircle();
      });
    });
  }

  function clearCatchShakeTimers() {
    BallFx.resetCatch();
    $('enc-stage').classList.remove('catch-focus');
    document.body.style.removeProperty('--catch-zoom');
    document.body.style.removeProperty('--catch-lift');
    while (catchShakeTimers.length) {
      clearTimeout(catchShakeTimers.pop());
    }
  }

  function handleThrowBall(ballId, throwBonus) {
    if(activeEncounter?.rage==='field')return;
    if (!activeEncounter || !state.started || encounterLocked) return;
    if ((state.bag[ballId] || 0) <= 0) return;

    const bonus = throwBonus || { grade: '', mult: 1.0, bonusXp: 0 };
    Journey.record(state,'throw',{grade:/excellent/i.test(bonus.grade)?3:/great/i.test(bonus.grade)?2:/nice/i.test(bonus.grade)?1:0});
    if(!activeEncounter.lesson||!activeBerry){
      state.bag[ballId]--;
      if(activeEncounter.lesson)state.opening.broke=true;
    }
    Storage.save(state);
    const enc = activeEncounter;
    const partner = getLeadPartner();
    const pityThrow = (state.speciesPity && state.speciesPity[enc.speciesId]) || 0;
    const ballInfo = Ecology.computeCatchBallInfo(enc, ballId, activeBerry, {
      firstCatch: !state.stats.totalCatches,
      env: env,
      pokedex: state.pokedex,
      partner: partner,
      badges:state.journey?.count,
      pityPct: pityThrow,
      catchCombo: state.catchCombo
    });
    const chance=Ecology.timedCatchChance(ballInfo.chance,ballId,activeBerry,bonus);
    enc.throwsMade = (enc.throwsMade || 0) + 1;

    // Mainline 3-Shake Roll: each individual wobble passes with probability p^(1/3) so total 3-shake catch rate === chance!
    const caught = enc.lesson ? !!activeBerry : ballId === 'master_ball' ? true : (Math.random() < chance);
    let shakesToPlay = 3;
    if (!caught) {
      const rBreak = Math.random();
      shakesToPlay = enc.lesson ? 2 : rBreak < 0.25 ? 0 : rBreak < 0.58 ? 1 : rBreak < 0.85 ? 2 : 3;
    }

    // Lock controls & play the classic Pokémon catching scene (absorb -> drop -> 1..3 shakes -> stars OR break-out!)
    encounterLocked = true;
    stopPogoRingLoop();
    clearCatchShakeTimers();

    const wildCenter = $('enc-wild-center');
    const ballStage = $('enc-catch-ball-stage');
    const ballImg = $('enc-catch-ball-img');
    const throwBallEl = $('enc-throw-ball');

    if (throwBallEl) throwBallEl.style.visibility = 'hidden';
    ballImg.className='enc-catch-ball-img';
    BallFx.setBall(ballImg,ballId,GbaAssets.getItemIconUrl(ballId));
    ballStage.hidden=false;
    const stage=$('enc-stage');
    stage.classList.add('catch-absorbing');
    // Let the encounter camera project the ball's ground position first.
    queueMicrotask(()=>{
      if(activeEncounter!==enc||ballStage.hidden||!stage.classList.contains('catch-absorbing'))return;
      const delay=BallFx.absorb(ballImg,$('enc-wild-sprite'));
      catchShakeTimers.push(setTimeout(()=>{
        if(activeEncounter!==enc||$('encounter-box').hidden)return clearCatchShakeTimers();
        wildCenter.hidden=true;
        BallFx.resetCatch();
        if(delay)ballImg.classList.add('ball-drop');
        document.body.style.setProperty('--catch-zoom','1.4');
        stage.classList.add('catch-focus');
        catchShakeTimers.push(setTimeout(()=>runShake(0),520));
      },delay));
    });
    if (SoundFx) SoundFx.playBallHit();
    $('enc-log').textContent = (bonus.grade ? bonus.grade + ' · ' : '') + 'Threw ' + Data.ITEMS[ballId].name + '! ' + enc.species.name + ' went inside...';

    function runShake(stepIdx) {
      if (activeEncounter !== enc || $('encounter-box').hidden) { clearCatchShakeTimers(); return; }
      if (stepIdx >= shakesToPlay) {
        if (caught) {
          document.body.style.setProperty('--catch-zoom','1');
          document.body.style.setProperty('--catch-lift','0%');
          ballImg.classList.remove('ball-shake-1','ball-shake-2');
          ballImg.classList.add('ball-locked');
          BallFx.success();
          if (SoundFx) SoundFx.playCatchSuccess();
          catchShakeTimers.push(setTimeout(function () {
            $('enc-stage').classList.remove('catch-focus');
            document.body.style.removeProperty('--catch-zoom');
            document.body.style.removeProperty('--catch-lift');
            if (activeEncounter === enc) finalizeCaughtOutcome(enc, ballId, bonus, ballInfo, chance);
          }, 550));
        } else {
          const opening=BallFx.pop(ballImg);
          if (SoundFx) {
            SoundFx.playBallBreakout();
            SoundFx.playCry(enc.speciesId, { delayMs: 140, volume: 0.36, pitchSpread: 0.06 });
          }
          catchShakeTimers.push(setTimeout(()=>{
            if(activeEncounter!==enc||$('encounter-box').hidden)return;
            stage.classList.remove('catch-focus');
            document.body.style.removeProperty('--catch-zoom');
            if (ballStage) ballStage.hidden = true;
            if (throwBallEl) throwBallEl.style.visibility = '';
            if (wildCenter) {
              wildCenter.style.transform = '';
              wildCenter.hidden = false;
              wildCenter.classList.remove('enc-escape-teleport', 'enc-escape-fly', 'enc-escape-dash', 'enc-escape-stretch');
            }
            encounterLocked = false;
            pogoThrowing = false;
            try {
              finalizeBreakoutOutcome(enc, ballId, bonus, ballInfo, chance, shakesToPlay);
            } catch (err) {
              encounterLocked = false;
              pogoThrowing = false;
              resetThrowBallElement();
              if (activeEncounter) renderActiveEncounter($('enc-announcement').textContent, 'It broke free! Throw another Poké Ball!');
            }
            if(!wildCenter.hidden && enc.combatState?.hp!==0)BallFx.reappear($('enc-wild-sprite'));
          },opening));
        }
        return;
      }

      if (ballImg) {
        ballImg.classList.remove('ball-drop','ball-shake-1','ball-shake-2');
        void ballImg.offsetWidth;
        ballImg.classList.add(stepIdx%2===0?'ball-shake-1':'ball-shake-2');
      }
      // A single CSS value keeps the map and ball in register during each step.
      document.body.style.setProperty('--catch-zoom',String(1.58 + stepIdx*.19));
      if (SoundFx) SoundFx.playBallShake();
      const dots = stepIdx === 0 ? 'Shake... (1)' : stepIdx === 1 ? 'Shake... Shake... (2)' : 'Shake... Shake... Shake... (3)';
      $('enc-log').textContent = dots;
      catchShakeTimers.push(setTimeout(function () {
        runShake(stepIdx + 1);
      }, 760));
    }

  }

  // Keep credit for the last fighter without serializing a battle into the save.
  const battleBeforeThrow = new WeakMap();
  function finishPoisonBreakout(enc,damage) {
    const battle=battleBeforeThrow.get(enc);
    battleBeforeThrow.delete(enc);
    stopPogoRingLoop();
    activeBerry=selectedThrowBerryId=null;
    const reason=enc.species.name+' broke free and fainted from poison (−'+damage+' HP).';
    $('enc-battle-deck').setAttribute('aria-hidden','false');
    if(battle && !partyWipedOut()){
      activeBattle=battle;
      battle.xpLines.push(reason);
      $('enc-stage').classList.add('in-battle-mode');
      checkBattleOutcomeAfterTurn();
      return;
    }
    // A party that already lost cannot earn a second result, payout or rescue.
    encounterLocked=true;
    $('enc-stage').classList.add('catch-result');
    showEncounterSummary(enc.species.name+' fainted',[reason],'Return to adventure',()=>{
      if(enc.mapSpawnId)removeMapSpawn(enc.mapSpawnId);
      activeEncounter=null;
      encounterLocked=false;
      $('enc-stage').classList.remove('catch-result');
      showBattleSubmenu('main');
      closeBattleCleanly();
      markEncounterFinished();
    });
  }

  function finalizeBreakoutOutcome(enc, ballId, bonus, ballInfo, chance, shakesPlayed) {
    if(activeEncounter!==enc || enc.combatState?.hp===0)return;
    if (enc.combatState?.status === 'FRZ') {
      enc.combatState.status = null;
      showCatchHealth(enc);
      const image = $('enc-wild-sprite');
      image.src = Data.getGen5AnimatedUrl(enc.speciesId, !!enc.shiny, false,enc.form);
      if(activeEncounter)activeEncounter.quickAttack=true;
      scheduleNextWildAttack();
    }
    if(Combat.wakeDuringCapture(enc.combatState,true)){
      showCatchHealth(enc);
      showToast(enc.species.name+' woke up!',null,null,{allowInEncounter:true});
    }
    const shakePhrase = shakesPlayed === 0 ? 'Oh no! It broke free immediately!'
      : shakesPlayed === 1 ? 'Aww! It appeared to be caught!'
      : shakesPlayed === 2 ? 'Aargh! Almost had it!'
      : 'Gah! It was so close, too!';

    // Phase 3: Persistent Species Pity / Familiarity Counter (+1% normal, +2% Berry, +3% Chef Treat, capped 50%, persists across sessions!)
    if (!state.speciesPity || typeof state.speciesPity !== 'object') state.speciesPity = {};
    const pityGain = (activeBerry && Data.ITEMS[activeBerry] && Data.ITEMS[activeBerry].pityOnEscape)
      ? Data.ITEMS[activeBerry].pityOnEscape
      : (activeBerry ? 2 : 1);
    state.speciesPity[enc.speciesId] = Math.min(50, (state.speciesPity[enc.speciesId] || 0) + pityGain);
    if (enc.calmTurnsLeft && enc.calmTurnsLeft > 0) enc.calmTurnsLeft -= 1;

    const poisonDamage=['Magic Guard','Poison Heal'].includes(PokeEco.Abilities.name(enc.combatState))?0:Combat.applyPoisonTick(enc.combatState);
    if(poisonDamage){
      showCatchHealth(enc);
      if(enc.combatState.hp===0)return finishPoisonBreakout(enc,poisonDamage);
    }
    const fleeInfo = Ecology.computeWildFleeChance(enc, env, activeBerry);
    const escaped = !enc.lesson && fleeInfo.chance > 0 && Math.random() < fleeInfo.chance;
    if (escaped) {
      stopPogoRingLoop();
      state.stats.escapesTotal = (state.stats.escapesTotal || 0) + 1;
      // Exact Let's Go rule: wild Pokémon fleeing breaks the active Species Catch Combo! (Voluntary Run preserves it!)
      if (state.catchCombo && state.catchCombo.count > 0) {
        state.catchCombo = { activeSpeciesId: null, count: 0 };
        refreshWildTable();
      }
      Storage.save(state);
      const fleeMsg = fleeInfo.behavior === 'teleport'
        ? shakePhrase + ' Wild ' + enc.species.name + ' used Teleport and escaped! (Familiarity +' + state.speciesPity[enc.speciesId] + '% saved!)'
        : shakePhrase + ' Wild ' + enc.species.name + ' escaped! (Familiarity +' + state.speciesPity[enc.speciesId] + '% saved · ' + fleeInfo.method + ')';
      if (enc.mapSpawnId) removeMapSpawn(enc.mapSpawnId);
      activeEncounter = null;
      activeBerry = null;
      selectedThrowBerryId = null;
      $('enc-berries').innerHTML = '';
      $('enc-balls').innerHTML = '';
      if ($('btn-enc-flee')) $('btn-enc-flee').textContent = 'Close';
      $('enc-log').textContent = fleeMsg;
      setStatus(fleeMsg);
      markEncounterFinished();
      showToast(fleeMsg, null, null, { allowInEncounter: true });

      // Hide dead Poké Ball immediately so you never see an unclickable ball while the Pokémon escapes!
      if ($('enc-throw-ball')) $('enc-throw-ball').style.visibility = 'hidden';

      // Two-step visible Escape Choreography:
      // 1) Pokémon pops visibly out of the ball (320ms) so you clearly SEE Abra/wild Pokémon appear,
      // 2) THEN plays Teleport Warp Beam (Abra) or Stretch-Zip + Elemental Puff (Grass/Water/Clouds),
      // 3) Auto-closes the catch screen cleanly at 1550ms!
      const wc = $('enc-wild-center');
      const spTypes = (enc.species && enc.species.types) || [];
      const isFlyOrAir = isFlyingOrLevitatingSpecies(enc.species) || spTypes.indexOf('Flying') !== -1 || spTypes.indexOf('Ghost') !== -1 || spTypes.indexOf('Psychic') !== -1 || spTypes.indexOf('Dragon') !== -1;
      const isWaterMon = spTypes.indexOf('Water') !== -1 || !!env.onWater;
      const stage = $('enc-stage');

      if (wc) {
        wc.style.transform = '';
        wc.hidden = false;
      }
      catchShakeTimers.push(setTimeout(function () {
        if (fleeInfo.behavior === 'teleport') {
          if (SoundFx) SoundFx.playTeleport();
        } else {
          if (SoundFx) SoundFx.playWildEscape();
        }
        if (stage) {
          const puffWrap = document.createElement('div');
          puffWrap.className = 'enc-escape-puff';
          const pCls = fleeInfo.behavior === 'teleport' ? ' is-cloud' : (isWaterMon ? ' is-water' : (isFlyOrAir ? ' is-cloud' : ''));
          const dirs = [
            [-72, -42, -45], [-46, -78, -22], [0, -88, 12],
            [48, -74, 32], [74, -38, 52], [-58, 10, -68], [58, 12, 64]
          ];
          puffWrap.innerHTML = dirs.map(function (d) {
            return '<span class="esc-puff-p' + pCls + '" style="--px:' + d[0] + 'px;--py:' + d[1] + 'px;--pr:' + d[2] + 'deg;"></span>';
          }).join('');
          stage.appendChild(puffWrap);
          setTimeout(function () { if (puffWrap.parentNode) puffWrap.parentNode.removeChild(puffWrap); }, 880);
        }
        if (wc) {
          wc.style.transform = '';
          wc.hidden = false;
          wc.classList.remove('enc-wild-breakout', 'enc-escape-teleport', 'enc-escape-fly', 'enc-escape-dash', 'enc-escape-stretch');
          void wc.offsetWidth;
          const escCls = fleeInfo.behavior === 'teleport' ? 'enc-escape-teleport' : 'enc-escape-stretch';
          wc.classList.add(escCls);
          catchShakeTimers.push(setTimeout(function () {
            wc.hidden = true;
            wc.classList.remove(escCls);
          }, 800));
        }
      }, 320));

      if (catchCloseTimerId) clearTimeout(catchCloseTimerId);
      catchCloseTimerId = setTimeout(function () {
        catchCloseTimerId = null;
        if (!activeEncounter) {
          resetThrowBallElement();
          $('encounter-box').hidden = true;
          encounterLocked = false;
          syncActiveMusicContext();
        }
      }, 1550);
      return;
    }

    if(poisonDamage){
      const warning=enc.combatState.hp<=poisonDamage?' Another breakout will knock it out!':'';
      showToast('Poison −'+poisonDamage+' HP.'+warning,null,null,{allowInEncounter:true});
    }
    // Wild Pokémon broke free and stayed put: clear used Berry so the player can toss a fresh Berry on the next turn!
    activeBerry = null;
    enc.quickAttack=true;
    selectedThrowBerryId = null;
    Storage.save(state);
    renderActiveEncounter(
      $('enc-announcement').textContent,
      shakePhrase + ' (' + Math.round(chance * 100) + '% · ' + ballInfo.note + ') — ' +
      enc.species.name + ' stayed put! (Flee chance: ' + Math.round(fleeInfo.chance * 100) + '%)'
    );
  }

  // A caught Pokémon has already been saved. Keep this reveal separate from
  // the hidden wild sprite, and never hold up the summary on a slow image.
  async function revealCaughtDitto(enc,shiny){
    const pane=document.createElement('div'),label=document.createElement('strong');
    pane.className='caught-disguise';
    pane.setAttribute('role','status');
    const before=new Image(),after=new Image();
    before.src=$('enc-wild-sprite').currentSrc||Data.getGen5AnimatedUrl(enc.speciesId,enc.shiny);
    before.alt=enc.species.name;
    after.src=Data.getGen5AnimatedUrl(132,shiny);
    after.alt='Ditto';
    after.onerror=()=>{after.onerror=null;after.src=Data.getFallbackSpriteUrl(132,shiny)};
    label.textContent='Oh?';
    pane.append(before,label);
    $('enc-catch-ball-stage').hidden=true;
    $('enc-stage').append(pane);
    const wait=ms=>new Promise(done=>setTimeout(done,ms));
    const still=PokeEco.shortMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;
    pane.classList.toggle('still',!!still);
    try{
      await Promise.all([wait(still?160:1350),Promise.race([after.decode?.().catch(()=>{}),wait(850)])]);
      before.replaceWith(after);
      label.textContent='It was '+(shiny?'a Shiny ':'')+'Ditto!';
      pane.classList.add('revealed');
      SoundFx?.playCry?.(132,{volume:.36});
      await wait(still?900:2050);
    }finally{pane.remove()}
  }

  function finalizeCaughtOutcome(enc, ballId, bonus, ballInfo, chance) {
    const disguise = Ecology.resolveDisguise(enc);
    let finalSp = enc.species;
    let finalSize = enc.size;
    let finalShiny = enc.shiny;
    let finalGender = enc.gender;
    let finalAbility = enc.ability;
    let finalNote = '';

    if (disguise) {
      finalSp = Data.SPECIES_BY_ID[disguise.actualSpeciesId];
      finalSize = Ecology.rollSizeVariation(finalSp.heightDm);
      finalShiny = enc.shiny || (Math.floor(Math.random() * Ecology.SHINY_DENOMINATOR) === 0);
      finalGender = Ecology.rollGender(finalSp.genderRate);
      finalAbility = 'Imposter';
      finalNote = 'Caught disguised as ' + disguise.disguisedAsName + '!';
      state.stats.dittoCatches = (state.stats.dittoCatches || 0) + 1;

    }

    const isNew = !(state.pokedex[finalSp.id] && state.pokedex[finalSp.id].caught);
    if(!simulation&&!trip)PokeEco.Walks.sight(state,finalSp.id,finalShiny,true);
    let fishingPhoto=null;
    if(enc.fromFishing){
      PokeEco.Adventure.fish(state,finalSp.id,finalSize,finalShiny,env);
      fishingPhoto=state.adventure.recent[0];
    }
    if(enc.fromFishing&&['XL','XXL','HUGE ★'].includes(finalSize.code))recent().bigFish=Date.now();
    const fieldStamps = Ecology.computeEcologicalFieldStamps(enc, env);
    if (enc.landmarkId) (state.landmarkCaptures ||= {})[enc.landmarkId]=true;
    Storage.recordDex(state, finalSp.id, {
      caught: true, form:enc.form,
      wild: true, shiny: finalShiny, gender:finalGender, sizeCode:finalSize.code, move:enc.fieldSource,
      heightMeters: finalSize.actualHeightM,
      fieldStamps: fieldStamps
    });

    // Phase 3: Reset Species Familiarity pity counter on catch + update Let's Go Catch Combo!
    if (!state.speciesPity || typeof state.speciesPity !== 'object') state.speciesPity = {};
    state.speciesPity[finalSp.id] = 0;
    state.speciesPity[enc.speciesId] = 0;
    if (!state.catchCombo || typeof state.catchCombo !== 'object') state.catchCombo = { activeSpeciesId: null, count: 0 };
    if (state.catchCombo.activeSpeciesId === finalSp.id) {
      state.catchCombo.count = (state.catchCombo.count || 0) + 1;
    } else {
      state.catchCombo = { activeSpeciesId: finalSp.id, count: 1 };
    }
    refreshWildTable();

    const baseFriend = typeof finalSp.baseHappiness === 'number' ? finalSp.baseHappiness : 70;
    const startFriend = ballId === 'luxury_ball' ? Math.min(255, baseFriend + 50) : baseFriend;

    const mon = {
      uid: Storage.makeUid(),
      speciesId: finalSp.id,form:enc.form,
      nickname: '',
      level: enc.level,
      xp: 0,
      friendship: startFriend,
      gender: finalGender,
      ability: finalAbility,
      caughtBall: ballId,
      shiny: finalShiny,
      sizeCode: finalSize.code,
      sizeLabel: finalSize.label,
      sizeDeltaPct: finalSize.deltaPct,
      sizeMult: finalSize.multiplier,
      baseHeightM: finalSize.baseHeightM,
      heightMeters: finalSize.actualHeightM,
      isUltraRareSize: finalSize.isUltraRare,
      nature: enc.nature.name,
      natureEffect: enc.nature.effectText,
      characteristic: enc.characteristic,
      caughtAt: new Date().toLocaleDateString(),
      caughtArea: env.areaName,
      caughtPlaceName: env.areaName || 'the wild',
      caughtRegion:env.catchRegion||'',caughtCountry:env.catchCountry||'',caughtSpecies:finalSp.name,
      caughtBehavior: enc.wildBehavior || 'wandering',
      caughtBiome: env.biome,
      caughtWeather: env.weatherLabel,
      caughtTempC: env.tempC,
      caughtMoon: env.moonName,
      fieldStamps: fieldStamps,
      heldItem: null,
      note: finalNote
    };

    const dest = Storage.addCaughtPokemon(state, mon);
    if(enc.lesson){
      state.bag[ballId]--;
      Opening.stage(state,'register');
    }

    const leadPartnerNow = getLeadPartner();
    // Wild catches no longer grant cash — instead they award scaled-down Pokémon GO-style bonus XP!
    state.stats.totalCatches += 1;
    if (finalShiny) state.stats.shinyCatches += 1;
    if (finalSize.isUltraRare) state.stats.ultraRareSizeCatches += 1;
    if (Missions && state.started) {
      Missions.recordWildCatch(state, enc, finalSp, env, finalShiny);
      Journey.record(state,'catch',{id:finalSp.id,size:finalSize.code,source:enc.fieldSource,night:env.time==='night',battled:!!enc.battled});
      if(enc.rage)PokeEco.FieldJobs.record(state,'pacify',{id:enc.speciesId,job:enc.rage});
      syncPokenavUnreadBadge();
    }

    const xpRes = Ecology.awardSharedCatchXp(state.party, enc, activeBerry, {
      save:state,
      partnerUid: state.partnerUid,
      catchCombo: state.catchCombo,
      isNew: isNew,
      throwGrade: (bonus && bonus.grade) || '',
      firstThrow: (enc.throwsMade || 1) <= 1
    });

    const lvEvs = xpRes.events.filter(function (e) { return e.type === 'levelup'; });
    for (const uid of new Set(lvEvs.map(e => e.uid))) {
      Progression.reportLevel(state, state.party.find(p => p.uid === uid), lvEvs.find(e => e.uid === uid).level - 1);
    }






















    let guardedRewardText = '';
    if (enc.guardedLoot) {
      if (enc.guardedLoot.kind === 'coins') {
        state.pokedollars += enc.guardedLoot.coins;
        guardedRewardText = ' Claimed guarded ₽' + enc.guardedLoot.coins.toLocaleString() + '!';
      } else if (enc.guardedLoot.item && enc.guardedLoot.item.id) {
        state.bag[enc.guardedLoot.item.id] = (state.bag[enc.guardedLoot.item.id] || 0) + (enc.guardedLoot.qty || 1);
        guardedRewardText = ' Claimed guarded ' + (enc.guardedLoot.qty || 1) + '× ' + enc.guardedLoot.item.name + '!';
      }
    }

    Storage.save(state);

    let msg = disguise
      ? 'OH?! The caught ' + disguise.disguisedAsName + ' transformed! It was a ' + (finalShiny ? 'SHINY ' : '') + 'Ditto! Stored in ' + dest + '.'
      : 'CAUGHT! ' + (finalShiny ? '[SHINY] ' : '') + finalSp.name +
        ' (' + finalSize.actualHeightM.toFixed(2) + ' m, ' + formatDeltaPct(finalSize.deltaPct) + ', ' + enc.nature.name + ') stored in ' + dest + '.';

    const partyXp = xpRes.awards.reduce((total, award) => total + award.xp, 0);
    const lines = [partyXp ? 'Your party gained ' + partyXp + ' XP!' : 'No party Pokémon could earn XP.'];
    if(fishingPhoto){
      if(fishingPhoto.scene?.place)lines.unshift(fishingPhoto.scene.place);
    }else lines.unshift([finalSp.name,mon.caughtRegion||mon.caughtPlaceName||'Region unknown',mon.caughtCountry||'Country unknown'].join(' · '));
    if (guardedRewardText) lines.push(guardedRewardText.trim());
    if (disguise) lines.push(enc.species.name + ' was a Ditto in disguise!');
    if(enc.lesson)lines.unshift('Professor Oak · Well done, '+state.trainerName+'! Let’s register Pidgey in your Pokédex.');
    lines.push('Sent to ' + dest + '.');
    if(state.party.length>=6&&!state.opening.partyTip){
      state.opening.partyTip=true;Storage.save(state);
      lines.push('Your party holds six Pokémon. More catches go to your PC. Open Menu → Pokémon to swap or rearrange them.');
    }
    msg += ' ' + lines.join(' ');

    const banner = $('enc-catch-banner');
    if (banner) {
      banner.textContent = disguise
        ? ('OH?! Caught ' + (finalShiny ? '★ ' : '') + 'Ditto!')
        : ('Gotcha! Caught ' + (finalShiny ? '★ ' : '') + finalSp.name + '!');
      banner.hidden = false;

    }
    if (disguise && $('enc-hud-name')) {
      $('enc-hud-name').textContent = (finalShiny ? '★ ' : '') + 'Ditto! (Caught)';
    }
    if (enc.mapSpawnId) removeMapSpawn(enc.mapSpawnId);
    activeEncounter = null;
    activeBerry = null;
    selectedThrowBerryId = null;
    $('enc-berries').innerHTML = '';
    $('enc-balls').innerHTML = '';
    if ($('btn-enc-flee')) $('btn-enc-flee').textContent = 'Close';
    $('enc-log').textContent = msg;
    renderProfileUI();
    updatePlayHudBadge();
    if (activeTab === 'storage' || activeTab === 'bag') renderStorage();
    setStatus(msg.replace(/\n/g, ' '));
    markEncounterFinished();
    if (isNew) celebratedCatches.add(finalSp.id);
    catchSummaryOpen = true;
    encounterLocked = true;
    stopPogoRingLoop();
    $('enc-stage').classList.add('catch-result');
    const summary=()=>{
      $('enc-battle-deck').setAttribute('aria-hidden','false');
      showEncounterSummary(banner.textContent, lines, enc.lesson?'Register Pidgey':'Return to adventure', () => {
        catchSummaryOpen = false;
        $('enc-stage').classList.remove('catch-result');
        $('enc-battle-deck').setAttribute('aria-hidden','true');
        showBattleSubmenu('main');
        banner.hidden = true;
        $('enc-catch-ball-stage').hidden = true;
        resetThrowBallElement();
        $('encounter-box').hidden = true;
        encounterLocked = pogoThrowing = false;
        syncActiveMusicContext();
        presentDiscoveries();
      }, fishingPhoto);
    };
    if(disguise){
      const owner=state;
      revealCaughtDitto(enc,finalShiny).catch(e=>console.warn('Ditto reveal',e)).then(()=>{
        if(owner===state&&catchSummaryOpen&&!$('encounter-box').hidden)summary();
      });
    }else summary();
    syncActiveMusicContext();
  }

  // --- Classic GBA Evolution Animation Scene ---
  function clearEvoAnimTimers() {
    evoAnimTimers.forEach(function (t) { clearTimeout(t); });
    evoAnimTimers = [];
  }

  function playEvolutionAnimation(fromSp, toSp, shiny, onDone, opts) {
    const isEverstone = !!(opts && opts.everstone);
    const modal = $('evo-modal');
    const oldImg = $('evo-sprite-old');
    const newImg = $('evo-sprite-new');
    const dlg = $('evo-dialogue');
    const closeBtn = $('btn-close-evo');
    if (!modal || !oldImg || !newImg || !dlg) {
      if (onDone) onDone();
      return;
    }
    clearEvoAnimTimers();
    delete modal.dataset.finished;
    const stageCard = modal.querySelector('.evo-stage-card');
    if (stageCard) stageCard.classList.remove('evo-flashing', 'evo-complete');

    const finalVisualSp = isEverstone ? fromSp : toSp;
    oldImg.onerror = function () { this.onerror = null; this.src = Data.getFallbackSpriteUrl(fromSp.id, !!shiny); };
    newImg.onerror = function () { this.onerror = null; this.src = Data.getFallbackSpriteUrl(finalVisualSp.id, !!shiny); };
    oldImg.src = Data.getGen5AnimatedUrl(fromSp.id, !!shiny, false);
    newImg.src = Data.getGen5AnimatedUrl(finalVisualSp.id, !!shiny, false);
    oldImg.hidden = false;
    newImg.hidden = true;
    oldImg.className = 'evo-sprite';
    newImg.className = 'evo-sprite';
    dlg.textContent = 'What? ' + fromSp.name + ' is evolving!';
    if (closeBtn) closeBtn.hidden = true;
    modal.hidden = false;

    syncActiveMusicContext();
    if (SoundFx) {
      if(!isEverstone) SoundFx.prepareMusic('evolved');
      SoundFx.playCry(fromSp.id, { volume: 0.38, pitchSpread: 0.04 });
    }

    // Accelerating classic GBA white-silhouette alternating morph sequence!
    const delays = [650, 380, 320, 260, 220, 180, 150, 130, 110, 95, 85, 80, 75, 75];
    let tCursor = 0;
    let showNew = false;
    delays.forEach(function (stepMs, idx) {
      tCursor += stepMs;
      evoAnimTimers.push(setTimeout(function () {
        if (idx === 0 && stageCard) stageCard.classList.add('evo-flashing');
        showNew = !showNew;
        oldImg.hidden = showNew;
        newImg.hidden = !showNew;
        oldImg.className = 'evo-sprite is-silhouette';
        newImg.className = 'evo-sprite is-silhouette';
        if (SoundFx) SoundFx.playEvoTick(showNew);
      }, tCursor));
    });

    // Radiant reveal burst!
    evoAnimTimers.push(setTimeout(function () {
      if (stageCard) {
        stageCard.classList.remove('evo-flashing');
        stageCard.classList.add('evo-complete');
      }
      oldImg.hidden = true;
      newImg.hidden = false;
      newImg.className = 'evo-sprite is-revealed';
      dlg.textContent = isEverstone
        ? ('Your ' + fromSp.name + ' didn\'t change... but it got much stronger! (Full ' + toSp.name + ' stats unlocked ★)')
        : ('Congratulations! Your ' + fromSp.name + ' evolved into ' + toSp.name + '!');
      if (closeBtn) closeBtn.hidden = false;
      if (SoundFx) {
        modal.dataset.finished='1';
        syncActiveMusicContext();
        if (!isEverstone) {
          SoundFx.playMusicCue('evolved');
          SoundFx.playMusicCue('wild_win',4000);
        }
        SoundFx.playCry(isEverstone ? fromSp.id : toSp.id, { delayMs: 850, volume: 0.44, pitchSpread: 0.05 });
      }
      if (onDone) onDone();
    }, tCursor + 320));
  }

  // --- Drag-and-Drop Storage Helper (Party <-> PC Box + Party Reordering & Direct Swap!) ---
  let dragStorageState = null;

  function moveOrSwapDraggedPokemon(uid, fromParty, targetZone, targetUid) {
    if (!uid) return;
    const srcArr = fromParty ? state.party : state.box;
    const srcIdx = srcArr.findIndex(function (m) { return m.uid === uid; });
    if (srcIdx === -1) return;

    if (!fromParty && targetZone === 'box') {
      const dstIdx = state.box.findIndex(m => m.uid === targetUid);
      if (dstIdx < 0 || dstIdx === srcIdx) return;
      state.box.splice(dstIdx, 0, state.box.splice(srcIdx, 1)[0]);
      $('box-filters').elements.order.value = '';
    } else if (fromParty && targetZone === 'party') {
      // Reorder inside Active Party
      if (!targetUid || targetUid === uid) return;
      const dstIdx = state.party.findIndex(function (m) { return m.uid === targetUid; });
      if (dstIdx === -1) return;
      const moved = state.party.splice(srcIdx, 1)[0];
      state.party.splice(dstIdx, 0, moved);
    } else if (fromParty && targetZone === 'box') {
      if (targetUid) {
        // Direct swap between Party Pokémon and clicked/dropped Box Pokémon!
        const dstIdx = state.box.findIndex(function (m) { return m.uid === targetUid; });
        if (dstIdx === -1) return;
        const pMon = state.party[srcIdx];
        const bMon = state.box[dstIdx];
        state.party[srcIdx] = bMon;
        state.box[dstIdx] = pMon;
      } else {
        if (state.party.length <= 1) {
          showToast('You must keep at least 1 Pokémon in your Active Party!');
          return;
        }
        const moved = state.party.splice(srcIdx, 1)[0];
        state.box.unshift(moved);
      }
    } else if (!fromParty && targetZone === 'party') {
      if (targetUid) {
        // Direct swap Box Pokémon onto a specific Party slot (even when Party is full at 6/6!)
        const dstIdx = state.party.findIndex(function (m) { return m.uid === targetUid; });
        if (dstIdx === -1) return;
        const bMon = state.box[srcIdx];
        const pMon = state.party[dstIdx];
        state.party[dstIdx] = bMon;
        state.box[srcIdx] = pMon;
      } else if (state.party.length < 6) {
        const moved = state.box.splice(srcIdx, 1)[0];
        state.party.push(moved);
      } else {
        choosePartySlot(state.box[srcIdx]);
        return;
      }
    } else {
      return;
    }

    Storage.save(state);
    renderProfileUI();
    renderStorage();
    refreshPartnerSpriteNow();
    syncFieldMoveControls();
  }

  function wireStorageDropZone(gridEl, zoneName) {
    if (!gridEl || gridEl.dataset.dndWired === '1') return;
    gridEl.dataset.dndWired = '1';
    gridEl.addEventListener('dragover', function (ev) {
      if (!dragStorageState) return;
      ev.preventDefault();
      gridEl.classList.add('drop-zone-active');
    });
    gridEl.addEventListener('dragleave', function (ev) {
      if (!gridEl.contains(ev.relatedTarget)) {
        gridEl.classList.remove('drop-zone-active');
      }
    });
    gridEl.addEventListener('drop', function (ev) {
      gridEl.classList.remove('drop-zone-active');
      if (!dragStorageState) return;
      ev.preventDefault();
      const d = dragStorageState;
      dragStorageState = null;
      moveOrSwapDraggedPokemon(d.uid, d.fromParty, zoneName, null);
    });
  }

  const LEGENDARY_MYTHICAL_IDS = Data.SPECIES_LIST.filter(sp=>PokeEco.FieldRules.reserved(sp.id)).map(sp=>sp.id);

  function getSpecialTransferWarnings(mon) {
    const warns = [];
    if (!mon) return warns;
    if (mon.shiny) warns.push('SHINY ★');
    if (mon.isUltraRareSize) warns.push(mon.sizeCode || 'HUGE/TINY ★');
    if (LEGENDARY_MYTHICAL_IDS.indexOf(mon.speciesId) !== -1) {
      warns.push(Data.SPECIES_BY_ID[mon.speciesId].mythical ? 'MYTHICAL' : 'LEGENDARY');
    }
    return warns;
  }

  function currentBoxView() {
    const form = $('box-filters');
    const size = form.elements.size;
    for (const code of new Set([...state.party,...state.box].map(m => m.sizeCode || 'M'))) {
      if (![...size.options].some(o => o.value === code)) size.add(new Option(code,code));
    }
    const fields = new FormData(form);
    const view = Storage.boxView(state, { ...Object.fromEntries(fields), flags:fields.getAll('flags') }, env);
    if (boxExpandedSpeciesId) for (const key of ['visible','suggestions']) {
      view[key] = view[key].filter(m => m.speciesId === boxExpandedSpeciesId);
    }
    return view;
  }

  function syncBoxTransferBar() {
    const bar = $('box-transfer-bar');
    const cnt = $('box-transfer-count');
    const btnOk = $('btn-box-transfer-confirm');
    const btnMode = $('btn-box-transfer-mode');
    if (btnMode) btnMode.hidden=boxTransferMode;
    if (!bar) return;
    bar.hidden = !boxTransferMode;
    const selCount = Object.keys(boxSelectedUids).filter(function (u) { return !!boxSelectedUids[u]; }).length;
    if (cnt) cnt.textContent = selCount + ' selected';
    if (btnOk) {
      btnOk.disabled = selCount === 0;
      btnOk.textContent = selCount > 0 ? ('Send ' + selCount + ' to Prof. Oak\'s Lab') : 'Send to Prof. Oak\'s Lab';
    }
  }

  async function transferPokemonToOak(uids) {
    if (!state || !Array.isArray(uids) || !uids.length) return false;
    const targets = [];
    const blockedReasons = [];
    uids.forEach(function (uid) {
      const m = state.box.find(function (x) { return x && x.uid === uid; });
      if (!m) return;
      if(m.uid===state.partnerUid){blockedReasons.push('Choose another partner before transferring this Pokémon.');return;}
      if (m.isStarter) { blockedReasons.push('Starter Pokémon can never be transferred!'); return; }
      if (m.favorite) { blockedReasons.push('Starred Pokémon must be un-starred first!'); return; }
      targets.push(m);
    });
    if (!targets.length) {
      if (blockedReasons.length) showToast(blockedReasons[0]);
      return false;
    }

    const specialNames = [];
    targets.forEach(function (m) {
      const w = getSpecialTransferWarnings(m);
      if (w.length) {
        const sp = Data.SPECIES_BY_ID[m.speciesId];
        specialNames.push((m.nickname || (sp ? sp.name : '#' + m.speciesId)) + ' [' + w.join(', ') + ']');
      }
    });

    if (specialNames.length) {
      const okSpecial = await askGame(
        'WARNING — Special Pokémon Selected!\n\n' +
        specialNames.join('\n') +
        '\n\nAre you 100% sure you want to send ' + (targets.length === 1 ? 'this special Pokémon' : ('these ' + targets.length + ' Pokémon (including the special ones above)')) +
        ' to Professor Oak\'s Lab? This cannot be undone.'
      );
      if (!okSpecial) return false;
    } else {
      const firstSp = Data.SPECIES_BY_ID[targets[0].speciesId];
      const lbl = targets.length === 1
        ? (targets[0].nickname || (firstSp ? firstSp.name : 'this Pokémon'))
        : (targets.length + ' Pokémon');
      if (!await askGame('Send ' + lbl + ' to Professor Oak\'s Lab for research rewards?')) return false;
    }

    let totalCoins = 0;
    const uidSet = {};
    targets.forEach(function (m) {
      uidSet[m.uid] = true;
      totalCoins += Progression.transferValue(m);
      // Return any equipped held item safely to Bag before transferring!
      if (m.heldItem) {
        state.bag[m.heldItem] = (state.bag[m.heldItem] || 0) + 1;
      }
    });

    state.box = state.box.filter(function (m) { return !uidSet[m.uid]; });
    const count = targets.length;
    const bonusBalls = Math.floor(count / 3) + (count >= 5 ? 2 : 0);
    const bonusBerries = Math.floor((count + 1) / 3);
    const bulkCoins = count >= 5 ? 150 : 0;
    totalCoins += bulkCoins;

    state.pokedollars = (state.pokedollars || 0) + totalCoins;
    if (bonusBalls > 0) state.bag.poke_ball = (state.bag.poke_ball || 0) + bonusBalls;
    if (bonusBerries > 0) state.bag.razz_berry = (state.bag.razz_berry || 0) + bonusBerries;

    boxSelectedUids = {};
    if (boxExpandedSpeciesId && !state.box.some(function (m) { return m.speciesId === boxExpandedSpeciesId; })) {
      boxExpandedSpeciesId = null;
    }
    Storage.save(state);
    renderProfileUI();
    renderStorage();
    if (SoundFx && SoundFx.playSpawnChime) SoundFx.playSpawnChime({ volume: 0.7 });

    const rewardParts = ['+₽' + totalCoins.toLocaleString()];
    if (bonusBalls > 0) rewardParts.push('+' + bonusBalls + '× Poké Ball');
    if (bonusBerries > 0) rewardParts.push('+' + bonusBerries + '× Razz Berry');
    showToast('Prof. Oak\'s Lab received ' + count + ' Pokémon! Research Stipend: ' + rewardParts.join(' · ') + (bulkCoins ? ' (Bulk Bonus!)' : ''), 'partner', 'poke_ball');
    return true;
  }

  // --- Mainline-Style Visual Grid Pokémon Storage (Grouped by Species + Drag & Drop + Prof. Oak Transfer) ---
  function syncExpShare() {
    const button = $('party-exp-share');
    const enabled = state.battleExpShare !== false;
    button.setAttribute('aria-pressed',String(enabled));
    button.textContent = 'Exp. Share ' + (enabled ? 'ON' : 'OFF');
  }

  function renderStorage() {
    syncExpShare();
    if (activeTab === 'bag') return renderItemBag();
    if (activeTab === 'trainer') return renderTrainerStats();
    $('storage-party-count').textContent = String(state.party.length);
    $('storage-box-count').textContent = String(state.box.length);

    if ($('btn-box-view-grouped')) $('btn-box-view-grouped').classList.toggle('primary-btn', boxViewMode === 'grouped');
    if ($('btn-box-view-all')) $('btn-box-view-all').classList.toggle('primary-btn', boxViewMode === 'all');
    syncBoxTransferBar();

    const collection = currentBoxView();
    const pGrid = $('party-grid');
    if (pGrid) {
      wireStorageDropZone(pGrid, 'party');
      if (!state.party.length) {
        pGrid.innerHTML = '<div class="help-text">No Pokémon in Party yet. Create a Trainer Profile above!</div>';
      } else {
        pGrid.innerHTML = '';
        state.party.forEach(function (mon) { pGrid.appendChild(buildStorageCard(mon, true)); });

      }
    }

    const groupBar = $('box-group-bar');
    const {visible, suggestions} = collection;
    $('box-results').textContent = visible.length+' of '+state.box.length+(boxTransferMode ? ' · '+suggestions.length+' suggested' : '');
    $('box-advice').hidden = !boxTransferMode;
    const bGrid = $('box-grid');
    if (bGrid) {
      wireStorageDropZone(bGrid, 'box');
      if (!visible.length && !boxExpandedSpeciesId) {
        if (groupBar) groupBar.hidden = true;
        bGrid.innerHTML = state.box.length ? 'No matches. Try clearing some filters.' : 'Your PC Box is empty.';
      } else if (boxViewMode === 'grouped' && !boxExpandedSpeciesId) {
        if (groupBar) groupBar.hidden = true;
        bGrid.innerHTML = '';
        const groups = {};
        const order = [];
        visible.forEach(function (mon) {
          if (!groups[mon.speciesId]) {
            groups[mon.speciesId] = [];
            order.push(mon.speciesId);
          }
          groups[mon.speciesId].push(mon);
        });
        if (!$('box-filters').elements.order.value) order.sort(function (a, b) { return a - b; });
        order.forEach(function (spId) {
          const list = groups[spId];
          if (list.length === 1) {
            bGrid.appendChild(buildStorageCard(list[0], false));
            return;
          }
          const sp = Data.SPECIES_BY_ID[spId];
          const topMon = list.slice().sort(function (a, b) {
            return (b.shiny ? 1000 : 0) + (b.favorite ? 500 : 0) + (b.level || 0) - ((a.shiny ? 1000 : 0) + (a.favorite ? 500 : 0) + (a.level || 0));
          })[0];
          const hasShiny = list.some(function (m) { return !!m.shiny; });
          const hasFav = list.some(function (m) { return !!m.favorite; });
          const maxLv = list.reduce(function (mx, m) { return Math.max(mx, m.level || 1); }, 1);
          const gCard = document.createElement('button');
          gCard.type = 'button';
          gCard.className = 'storage-card is-group-card';
          const sprUrl = Data.getFallbackSpriteUrl(sp.id, hasShiny);
          gCard.innerHTML =
            '<span class="storage-card-lv">Max Lv.' + maxLv + '</span>' +
            '<span class="storage-group-count">×' + list.length + '</span>' +
            '<img class="storage-card-spr" src="' + sprUrl + '" alt="" draggable="false" loading="lazy" />' +
            '<span class="storage-card-name">' + escapeHtml(sp.name) + '</span>' +
            '<span class="storage-card-sub">' + (hasShiny ? '★ ' : '') + (hasFav ? fieldIndicator('favorite', 16) : '') + 'Tap to open</span>';
          gCard.addEventListener('click', function () {
            groupScroll=window.scrollY;
            boxExpandedSpeciesId = spId;
            renderStorage();
            groupBar?.scrollIntoView({block:'nearest'});
          });
          bGrid.appendChild(gCard);
        });
      } else {
        const listToShow = visible;
        if (groupBar) {
          if (boxExpandedSpeciesId) {
            const spG = Data.SPECIES_BY_ID[boxExpandedSpeciesId];
            groupBar.hidden = false;
            groupBar.innerHTML =
              '<button type="button" id="btn-box-back-groups" aria-label="All species">←</button><span><strong>#' + String(boxExpandedSpeciesId).padStart(3, '0') + ' ' + escapeHtml(spG ? spG.name : '') + '</strong> (' + listToShow.length + ' stored)</span>';
            const backG = $('btn-box-back-groups');
            if (backG) backG.addEventListener('click', leaveSpeciesGroup);
          } else {
            groupBar.hidden = true;
          }
        }
        const cards=listToShow.map(mon=>buildStorageCard(mon,false));
        if (cards.length!==bGrid.childElementCount || cards.some((el,i)=>el!==bGrid.children[i]))
          bGrid.replaceChildren(...cards);
      }
    }

    const stays=Storage.careStays(state);
    $('team-stays').textContent=stays.map(({mon,returned,returnAt})=>
      (mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name)+' · '+(returned?'Ready to return':'Care Centre · '+Math.max(1,Math.ceil((returnAt-Date.now())/60000))+' min left')).join(' · ');
    $('team-stays').hidden=!stays.length;
    renderStorageEggs();
  }

  function renderTrainerStats() {
    renderPokenavJournal();
    renderNotificationHistory();
    $('trainer-stats').innerHTML = '<div class="bag-stats-bar">Journey Started: <strong>' + escapeHtml(Storage.getJourneyStats(state).startedDate) + '</strong> (' + escapeHtml(Storage.getJourneyStats(state).milestone) + ') · ' +
      'Encounters ' + (state.stats.encountersTotal || 0) +
      ' · Catches ' + (state.stats.totalCatches || 0) +
      ' · Escapes ' + (state.stats.escapesTotal || 0) +
      ' · Shinies ' + (state.stats.shinyCatches || 0) +
      ' · Ditto Reveals ' + (state.stats.dittoCatches || 0) +
      ' · Ultra-Rare Sizes ' + (state.stats.ultraRareSizeCatches || 0) + '</div>';

    const display=$('badge-case');
    display.replaceChildren();
    for(const collection of Journey.honors(state)){
      const shelf=document.createElement('section');
      const title=document.createElement('header');
      const total=document.createElement('strong');
      total.textContent=collection.slots.filter(s=>s.earned).length+' / '+collection.slots.length;
      title.append(collection.label.toUpperCase(),total);
      const grid=document.createElement('div'),info=document.createElement('div');
      grid.className='badge-slots';
      info.className='badge-details';
      info.hidden=true;
      info.setAttribute('aria-live','polite');
      for(const [i,slot] of collection.slots.entries()){
        const {leader,badge,award,earned}=slot;
        const key=document.createElement('button');
        key.type='button';
        key.className='badge-slot';
        key.disabled=!earned;
        key.setAttribute('aria-label',badge+' Badge · '+leader+(earned?' · Earned':' · Not earned'));
        if(earned)key.setAttribute('aria-expanded','false');
        const face=document.createElement('span');
        if(slot.icon){
          const img=new Image(38,38);img.alt='';img.src=slot.icon;face.append(img);
        }else face.textContent=earned?'✓':String(i+1).padStart(2,'0');
        key.append(face,badge);
        key.onclick=()=>{
          const show=key.getAttribute('aria-expanded')!=='true';
          for(const open of grid.querySelectorAll('[aria-expanded=true]'))open.setAttribute('aria-expanded','false');
          key.setAttribute('aria-expanded',String(show));
          info.hidden=!show;
          info.replaceChildren();
          if(!show)return;
          const name=document.createElement('strong');
          name.textContent=badge+' Badge · '+leader;
          info.append(name);
          if(award?.date)info.append(' · '+award.date);
          const team=document.createElement('div');
          for(const m of award?.team||[]){
            const id=m.id||m.speciesId;
            const member=document.createElement('span');
            const img=new Image(38,38);
            img.src=Data.getFallbackSpriteUrl(id,false);
            img.alt=Data.SPECIES_BY_ID[id]?.name||'Pokémon';
            member.title=img.alt;
            member.append(img,'Lv. '+m.level);
            team.append(member);
          }
          info.append(team);
        };
        grid.append(key);
      }
      shelf.append(title,grid,info);
      display.append(shelf);
    }
  }

  function partyTile(mon,compact) {
    Combat.ensureCombatState(mon);
    const label=mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name;
    const b=document.createElement('button');
    b.type='button'; b.className='party-tile';
    const hp=mon.hp+'/'+mon.maxHp, percent=100*mon.hp/mon.maxHp;
    b.title=label+' · Lv. '+mon.level+' · '+hp+' HP'+(mon.status?' · '+mon.status:'');
    b.setAttribute('aria-label',b.title);
    b.innerHTML='<img alt="" src="'+Data.getFallbackSpriteUrl(mon.speciesId,mon.shiny,mon.form)+'">'+
      (compact?'':'<strong>'+escapeHtml(label)+'</strong>')+
      '<span class="party-health"><i style="width:'+percent+'%;background:'+(percent<=20?'#dc4048':percent<=50?'#eaa72a':'#17955a')+'"></i></span>'+
      '<span>'+hp+(compact?'':' HP')+'</span>'+
      (!compact?'<small>Lv. '+mon.level+'</small>':'');
    if(!compact&&mon.status)b.lastElementChild.append(' ',TypeIcons.status(mon.status));
    return b;
  }

  function medicineTile(mon,item,unit) {
    const tile=partyTile(mon,!!unit);
    tile.disabled=!Combat.canUseMedicine(mon,item,unit);
    if(item.restorePp){
      const gain=Combat.ppRecovery(mon,item,unit);
      const text=mon.hp===0?'Fainted':gain?'+'+gain+' PP':'PP full';
      const hp=tile.querySelector('.party-health');
      hp.nextElementSibling.textContent=text;
      hp.remove();
      tile.title+=' · '+text;
      tile.setAttribute('aria-label',tile.title);
    }
    return tile;
  }

  function pickMedicineTarget(id) {
    const item = Data.ITEMS[id];
    const picker = $('medicine-picker'), targets = $('medicine-targets');
    if (!item || !state.bag[id]) return;
    targets.replaceChildren();
    $('medicine-title').textContent = item.name + ' ×' + state.bag[id];
    for (const mon of state.party) {
      const name=mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name;
      const button=medicineTile(mon,item);
      button.onclick = () => {
        const before=mon.hp;
        if (picker.hidden || !state.party.includes(mon) || !Combat.useMedicine(mon,item,state.bag)) return;
        if(item.levelUp)Progression.reportLevel(state,mon,mon.level-1);
        SoundFx?.playEffect(item.id==='revive'?'revive':'medicine',.52);
        const more = state.bag[id]>0 && state.party.some(p=>Combat.canUseMedicine(p,item));
        Storage.save(state);
        const finish=()=>{
          if(!picker.hidden && targets.contains(button)){
            if(more)pickMedicineTarget(id);else picker.hidden=true;
          }
          renderProfileUI();renderItemBag();
        };
        if(mon.hp>before&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
          for(const tile of targets.children)tile.disabled=true;
          const bar=button.querySelector('.party-health i');
          const value=bar.parentElement.nextElementSibling;
          const start=performance.now();
          function fill(now){
            const t=Math.min(1,Math.max(0,(now-start)/580)),hp=before+(mon.hp-before)*(1-(1-t)**2);
            bar.style.width=100*hp/mon.maxHp+'%';
            bar.style.background=hp/mon.maxHp<=.2?'#dc4048':hp/mon.maxHp<=.5?'#eaa72a':'#17955a';
            value.textContent=Math.round(hp)+'/'+mon.maxHp+' HP';
            if(t<1)requestAnimationFrame(fill);else setTimeout(finish,240);
          }
          requestAnimationFrame(fill);
        }else finish();
        if(item.levelUp)showToast('Used ' + item.name + ' on ' + name + ' · Lv. ' + mon.level);
      };
      targets.appendChild(button);
    }
    const usable=targets.querySelector('button:enabled');
    $('medicine-hint').textContent = usable ? 'Choose a Pokémon to use ' + item.name + '.' : 'Nobody in your party needs this right now.';
    $('medicine-hint').textContent+=' '+(item.desc||'');
    picker.hidden = false;
    (usable || $('medicine-back')).focus();
  }

  function fossilDetails(it,qty) {
    return '<div class="fossil-choice-icon"><img src="'+escapeHtml(it.art)+'" alt="" width="48" height="48"></div>'+
      '<div class="fossil-choice-info"><strong>'+escapeHtml(it.name)+' ×'+qty+'</strong>'+
      '<div class="fossil-desc">'+escapeHtml(it.desc)+'</div></div>';
  }

  function renderItemBag() {
    function bagItemTile(id, label, qty) {
      if (!qty) return '';
      const medicine = Data.ITEMS[id]?.category === 'medicine';
      const tag = medicine ? 'button' : 'div';
      return '<' + tag + ' data-item="'+id+'"' + (medicine ? ' type="button" data-medicine="' + id + '"' : '') + ' class="bag-item-tile" title="' + escapeHtml((Data.ITEMS[id] && Data.ITEMS[id].desc) || label) + '">' +
        '<div class="bag-item-icon">' + itemIconImg(id, 38) + '</div>' +
        '<div class="bag-item-name">' + escapeHtml(label) + '</div>' +
        '<div class="bag-item-qty">×' + qty + '</div>' +
      '</' + tag + '>';
    }

    const ballCards = Data.POKE_BALL_IDS.map(function (id) {
      return bagItemTile(id, Data.ITEMS[id].name.replace(' Ball', ''), state.bag[id] || 0);
    }).join('');

    const berryCards = [
      bagItemTile('aim_berry', 'Focus Berry',state.bag.aim_berry),
      bagItemTile('razz_berry', 'Razz Berry', state.bag.razz_berry || 0),
      bagItemTile('nanab_berry','Nanab Berry',state.bag.nanab_berry||0),
      bagItemTile('pinap_berry', 'Pinap Berry', state.bag.pinap_berry || 0),
      bagItemTile('poffin', 'Poffin', state.bag.poffin || 0),
      bagItemTile('silver_berry', 'Bluk Berry', state.bag.silver_berry || 0),
      bagItemTile('golden_berry', 'Sitrus Berry', state.bag.golden_berry || 0)
    ].join('');


    const gearFieldCards = [
      bagItemTile('meteorite_fragment','Meteorite Fragment',state.bag.meteorite_fragment),
      bagItemTile('chef_bait','Chef’s Bait',state.bag.chef_bait),

      ...['poke_flute','devon_scope','fishing_lure','magnet_hook','sealed_find','repel','super_repel','honey_lure']
        .map(id=>bagItemTile(id,Data.ITEMS[id].name,state.bag[id])),
      ...RODS.filter(id => state.bag[id] > 0).map(id => {
        const active = id === equippedRod();
        return '<div class="bag-item-tile rod-slot" data-item="'+id+'">' + itemIconImg(id, 38) + '<span>' + Data.ITEMS[id].name +
          '</span>' + (active ? '<strong>In use</strong>' : '') + '</div>';
      })
    ].join('');

    const baitIds = ['floral_bait', 'tidal_bait', 'lunar_incense'];
    const baitCards = baitIds.map(id=>bagItemTile(id,Data.ITEMS[id]?.name,state.bag[id])).join('');

    const heldCards = (Data.HELD_ITEM_IDS || []).map(function (id) {
      const it = Data.ITEMS[id];
      return bagItemTile(id, it ? it.name : id, state.bag[id] || 0);
    }).join('');

    const evoCards = Object.values(Data.ITEMS).filter(it=>it.category==='stone'||it.category==='trade')
      .map(it=>bagItemTile(it.id,it.name,state.bag[it.id]||0)).join('');

    const fossilCards = Data.FOSSILS.filter(it=>state.bag[it.id]>0)
      .map(it=>'<div class="fossil-choice-card bag-fossil" data-item="'+it.id+'">'+fossilDetails(it,state.bag[it.id])+'</div>').join('');

    const medCards = Object.values(Data.ITEMS).filter(item => item.category === 'medicine')
      .map(it => bagItemTile(it.id, it.name, state.bag[it.id])).join('');

    const pockets = [
      ['field', 'Field Gear', gearFieldCards],
      ['field', 'Baits', baitCards],
      ['ball', 'Poké Balls', ballCards],
      ['berry', Progression.pockets.berry, berryCards],
      ['medicine', 'Medicine', medCards],
      ['tm','Technical Machines · Reusable',PokeEco.Training.machines.map(t=>bagItemTile(t.id,Data.ITEMS[t.id].name,state.bag[t.id])).join('')],
      ['gear', 'Held items', heldCards],
      ['gear', 'Evolution items', evoCards],
      ['fossil', 'Fossils', fossilCards],
      ['treasure', 'Treasures', Data.TREASURES.map(t => bagItemTile(t.id, t.name, state.treasures[t.id])).join('')]
    ];
    $('bag-summary').innerHTML = pockets
      .filter(([category, , cards]) => cards && (activeBagCat === 'all' || activeBagCat === category))
      .map(([, label, cards]) => '<section class="bag-section"><div class="bag-section-title">' +
        escapeHtml(label) + '</div><div class="bag-tiles-row">' + cards + '</div></section>')
      .join('') || '<p>This pocket is empty.</p>';
    const bag=$('bag-summary');
    for(const tile of bag.querySelectorAll('[data-item]')){
      const id=tile.dataset.item;
      const item=Data.ITEMS[id];
      const treasure=Data.TREASURES_BY_ID[id], fossil=Data.FOSSILS.find(f=>f.id===id);
      const name=(item||treasure||fossil)?.name||tile.title;
      const tm=PokeEco.Training.machine(id);
      const desc=treasure?'A collectible find. Sell it at the Mart for ₽'+treasure.sell+'.':
        fossil?'The Fossil Maniac can restore the ancient Pokémon preserved inside.':
        (item?.desc||tile.title)+(tm?' '+PokeEco.CombatData.MOVES[tm.move].description:'');
      if(tile.tagName!=='BUTTON'){
        tile.tabIndex=0;tile.setAttribute('role','button');
        tile.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();tile.click();}};
      }
      tile.setAttribute('aria-haspopup','dialog');
      tile.addEventListener('click',()=>{
        if(document.querySelector('.bag-inspect'))return;
        const details=document.createElement('dialog');
        details.className='bag-inspect';
        details.setAttribute('aria-label',name);
        details.innerHTML='<header>'+itemIconImg(id,48)+'<strong>'+escapeHtml(name)+'</strong><span>×'+
          (treasure?state.treasures:state.bag)[id]+'</span></header><p>'+escapeHtml(desc)+'</p>';
        const close=document.createElement('button');
        close.type='button';close.textContent='Close';close.autofocus=true;
        close.onclick=()=>details.close();
        details.append(close);
        details.onclose=()=>details.remove();
        document.body.append(details);
        details.showModal();
        const action=(label,fn)=>{
          const b=document.createElement('button');b.textContent=label;b.type='button';b.className='primary-btn';
          b.onclick=()=>{
            if(!details.open)return;
            details.close();
            if((treasure?state.treasures:state.bag)[id]>0)fn();
          };
          details.insertBefore(b,close);
        };
        if(item?.category==='medicine')action('Choose Pokémon',()=>pickMedicineTarget(id));
        if(id==='repel'||id==='super_repel'){
          if(state.repelUntil>Date.now())details.append('Repel is already active.');
          else action('Use '+name,()=>{handleUseRepel(id);renderItemBag();});
        }
        if(id==='honey_lure'){
          if(state.lureUntil>Date.now())details.append('Honey Lure is already active.');
          else if(!fieldReady)details.append('Wait for your location before using this.');
          else action('Use Honey Lure',()=>{
            if(!fieldReady||Date.now()<state.lureUntil)return;
            state.bag[id]--;
            state.lureUntil=Date.now()+600000;
            Storage.save(state);
            spawnWildOnMap(false);spawnWildOnMap(false);
            renderItemBag();showToast('Honey Lure active for 10 minutes.');
          });
        }
        if(baitIds.includes(id))action('Use '+name,()=>{
          if(!state.started)return;
          state.bag[id]--;
          const minutes=item.durationMin||20;
          state.activeAttraction={itemId:id,name,types:item.attractTypes||[],expiresAt:Date.now()+minutes*60000};
          Storage.save(state);recomputeAndRender();renderStorage();renderItemBag();
          showToast(name+' active for '+minutes+' minutes.','partner',id);
        });
        if(id==='sealed_find')action('Clean the find',()=>{
          const find=PokeEco.Discoveries.clean(state);
          if(!find)return;
          Storage.save(state);renderItemBag();
          showToast('Under the crust you found a '+find.name+'!',null,find.id);
        });
        if(item&&(item.category==='tm'||PokeEco.Training.holdable.includes(item.id))){
          const tm=item.category==='tm';
          const targets=state.party.filter(m=>!tm||PokeEco.Training.canLearn(m,item.id));
          if(!targets.length)details.append(' No compatible party member. Check Moves in Storage.');
          else action(tm?'Teach a party member':'Give to a party member',()=>storageChoice(item.name,targets.map(mon=>({
            label:(mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name)+' · Lv. '+mon.level,
            icon:'<img src="'+Data.getFallbackSpriteUrl(mon.speciesId,!!mon.shiny,mon.form)+'" alt="">',
            select:()=>{
              if(!state.party.includes(mon)||activeBattle)return;
              switchTab('storage');openStorageMonModal(mon,true);
              if(tm){
                selectMemberPage(1);
                const btn=$('move-editor').querySelector('[data-tm="'+item.id+'"]');
                if(btn&&!btn.disabled)btn.click();
                else btn?.scrollIntoView({block:'center'});
              }else chooseEquipment(mon,item.id);
            }
          }))));
        }
        if(treasure)action('Sell at Mart',()=>{switchTab('mart');selling=true;renderMart();openMartItem(treasure,true)});
        const partner=getLeadPartner();
        if(item&&state.friendshipIntroduced&&partner&&Ecology.partnerTreats.includes(item.id))
          action('Feed partner',()=>{switchTab('storage');openStorageMonModal(partner,state.party.includes(partner));selectMemberPage(2)});
        if(item&&['stone','trade'].includes(item.category)){
          let matches=0;
          for(const mon of [...state.party,...state.box]){
            const opt=Ecology.getEvolutionOptions(mon,state.bag,env).find(o=>o.consumeItemId===item.id||o.rule.held===item.id);
            if(!opt)continue;
            matches++;
            const name=mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name;
            action(name+' · Lv. '+mon.level+' · '+(opt.ready?'Ready':opt.missing.join(' · ')),()=>{
              switchTab('storage');openStorageMonModal(mon,state.party.includes(mon));
            });
          }
          if(!matches)details.append(' No matching Pokémon in your party or Box.');
        }
      });
    }


    if (Date.now() < state.repelUntil && ['field','all'].includes(activeBagCat)) {
      const timer = document.createElement('p');
      timer.textContent = 'Repel active · ' + Math.ceil((state.repelUntil-Date.now())/60000) + ' min remaining';
      $('bag-summary').prepend(timer);
    }
    const souvEl = $('souvenirs-summary');
    if (souvEl) {
      souvEl.hidden = activeBagCat !== 'all';
      const souvs = state.souvenirs || [];
      if (!souvs.length) {
        souvEl.hidden = true;
      } else {
        souvEl.innerHTML = '<div><strong>Partner Souvenirs (' + souvs.length + '):</strong></div><div>' +
          souvs.slice().reverse().map(function (s) {
            return '<span class="souvenir-chip" title="' + escapeHtml((s.desc || '') + ' · Found by ' + (s.foundBy || 'Partner') + ' at ' + (s.area || '') + ' (' + (s.date || '') + ')') + '">' +
              itemIconImg(Keepsakes.icon(s), 22) + ' <strong>' + escapeHtml(s.name) + '</strong> <span class="modifiers-cell">(' + escapeHtml(s.biome || '') + ')</span></span>';
          }).join('') + '</div>';
      }
    }
  }

  // --- Phase 4: Time-Based Walking-Accelerated Mystery Eggs (100m Walked = -5 Minutes!) ---
  function renderStorageEggs() {
    const grid = $('egg-grid');
    const cntEl = $('storage-egg-count');
    if (!grid) return;
    const eggs = (state && Array.isArray(state.eggs)) ? state.eggs : [];
    if (cntEl) cntEl.textContent = String(eggs.length);
    showTeam(teamPage);
    if (!eggs.length) {
      grid.replaceChildren();
      return;
    }
    const now = Date.now();
    grid.innerHTML = '';
    eggs.forEach(function (egg) {
      const remMs = Math.max(0, (egg.hatchAt || 0) - now);
      const ready = remMs <= 0;
      const totalM = Math.ceil(remMs / 60000);
      const hrs = Math.floor(totalM / 60);
      const mins = totalM % 60;
      const card = document.createElement('div');
      card.className = 'egg-card' + (ready ? ' is-ready' : '');
      card.innerHTML =
        '<div class="egg-icon">' + itemIconImg('shell_' + (egg.eggSize || 'Small')) + '</div>' +
        '<div><strong>' + escapeHtml((egg.eggSize || egg.rarityTier || 'Common').toUpperCase()) + ' '+escapeHtml(egg.group||'Mystery')+' Egg</strong> (' + (egg.totalHours || 6) + 'h)</div>' +
        '<div class="modifiers-cell">' + (ready ? '<strong style="color:#15803d;">READY TO HATCH!</strong>' : (hrs + 'h ' + mins + 'm left')) + '</div>' +
        (egg.bonusMinutesReduced?'<div class="modifiers-cell">Walk bonus · '+egg.bonusMinutesReduced+' min saved</div>':'');
      const progress=document.createElement('progress');progress.max=(egg.totalHours||6)*3600000;progress.value=Math.max(0,progress.max-remMs);progress.setAttribute('aria-label','Egg progress');card.append(progress);
      if (ready) {
        const btnH = document.createElement('button');
        btnH.type = 'button';
        btnH.className = 'primary-btn';
        btnH.textContent = 'Hatch Now!';
        btnH.addEventListener('click', function () { hatchEggNow(egg.eggId); });
        card.appendChild(btnH);
      } else if (state.devMode) {
        const btnDevH = document.createElement('button');
        btnDevH.type = 'button';
        btnDevH.textContent = 'Dev: Ready Now';
        btnDevH.addEventListener('click', function () {
          egg.hatchAt = Date.now() - 1000;
          Storage.save(state);
          renderStorageEggs();
        });
        card.appendChild(btnDevH);
      }
      grid.appendChild(card);
    });
  }

  function hatchEggNow(eggId,report=false) {
    if (!state || !Array.isArray(state.eggs)) return;
    const idx = state.eggs.findIndex(function (e) { return e.eggId === eggId; });
    if (idx === -1) return;
    const egg = state.eggs[idx];
    if (egg.hatchAt > Date.now()) return;
    if(!egg.speciesId&&egg.candidates?.length)
      egg.speciesId=egg.candidates[Math.floor(Math.random()*egg.candidates.length)];
    const sp = Data.SPECIES_BY_ID[egg.speciesId] || Data.SPECIES_BY_ID[133];

    const size = Ecology.rollSizeVariation(sp.heightDm);
    const nature = Ecology.rollNature();
    const shiny = Math.floor(Math.random() * Ecology.SHINY_DENOMINATOR) === 0;
    const mon = {
      uid: Storage.makeUid(),
      speciesId: sp.id,
      nickname: '',
      level: 1,
      xp: 0,
      friendship: 120,
      gender: Ecology.rollGender(sp.genderRate),
      ability: Ecology.rollAbility(sp),
      caughtBall: 'poke_ball',
      shiny: shiny,
      sizeCode: size.code,
      sizeLabel: size.label,
      sizeDeltaPct: size.deltaPct,
      sizeMult: size.multiplier,
      baseHeightM: size.baseHeightM,
      heightMeters: size.actualHeightM,
      isUltraRareSize: size.isUltraRare,
      nature: nature.name,
      natureEffect: nature.effectText,
      characteristic: Ecology.rollCharacteristic(),
      caughtAt: new Date().toLocaleDateString(),
      caughtArea: env.areaName || 'Egg Hatch',
      caughtPlaceName: env.areaName || 'the wild',
      caughtBehavior: 'hatching from an Egg',
      caughtBiome: env.biome || 'park',
      caughtWeather: env.weatherLabel || 'Clear',
      caughtTempC: env.tempC || 20,
      caughtMoon: env.moonName || '',
      fieldStamps: ['Egg-Hatched'],
      heldItem: null,
      note: 'Hatched from a ' + (egg.eggSize || egg.rarityTier || 'Mystery') + ' Egg!'
    };
    PokeEco.Nursery?.hatch(state,egg,mon);
    const dest = Storage.addCaughtPokemon(state, mon);
    state.eggs.splice(idx, 1);
    PokeEco.FieldJobs.record(state,'hatch',{id:sp.id});
    Storage.recordDex(state, sp.id, { caught: true, shiny: shiny, heightMeters: size.actualHeightM, fieldStamps: mon.fieldStamps });
    state.stats.totalCatches = (state.stats.totalCatches || 0) + 1;
    if (shiny) state.stats.shinyCatches = (state.stats.shinyCatches || 0) + 1;
    if(report) return {mon,name:sp.name,dest};
    Storage.save(state);
    renderProfileUI();
    renderStorage();
    showHatch(egg,sp,shiny,dest,false);
  }
  function showHatch(egg,sp,shiny,dest,queued){
    const dialog = $('egg-hatch-dialog'), icon=$('egg-hatch-icon'), title=$('egg-hatch-title');
    const message = $('egg-hatch-text'), button=dialog.querySelector('button');
    title.textContent='Oh?';
    message.textContent='Your Egg is moving!';
    icon.src=GbaAssets.getItemIconUrl('shell_' + (egg.eggSize || 'Small'));
    icon.className='shaking-egg';
    button.disabled=true;
    delete dialog.dataset.finished;
    dialog.showModal();
    const timer=setTimeout(()=>{
      dialog.dataset.finished='1';
      syncActiveMusicContext();
      icon.className='hatched-mon';
      icon.src=Data.getGen5AnimatedUrl(sp.id,shiny);
      title.textContent='Your Egg hatched!';
      message.textContent=(shiny ? '★ Shiny ' : '') + sp.name + ' hatched at Lv. 1 and joined your ' + dest + '!';
      button.disabled=false;
      button.focus();
      SoundFx.playCry(sp.id, {volume:.46});
    },matchMedia('(prefers-reduced-motion: reduce)').matches ? 250 : 2600);
    dialog.oncancel=ev=>{if(button.disabled)ev.preventDefault();};
    dialog.addEventListener('close',()=>{
      clearTimeout(timer);
      if(queued){state.hatchQueue.shift();Storage.save(state);}
      queueMicrotask(()=>{showReturnNote();presentDiscoveries();});
    },{once:true});
  }

  // Keep listeners and lazy-loaded portraits attached to the same individual.
  // The small party has its own state and is always rebuilt.
  const boxCardCache=new WeakMap();
  function buildStorageCard(mon, inParty) {
    const sp = Data.SPECIES_BY_ID[mon.speciesId];
    const isPartner = state.partnerUid === mon.uid;
    const evoOpts = Ecology.getEvolutionOptions(mon, state.bag, env);
    const hasEvoReady = evoOpts.some(function (o) { return o.ready; });

    const isLockedXfer = !inParty && boxTransferMode && (!!mon.isStarter || !!mon.favorite);
    const isSelXfer = !inParty && boxTransferMode && !!boxSelectedUids[mon.uid];
    const signature = inParty ? null : [sp.id,mon.level,mon.shiny,mon.favorite,mon.isStarter,
      mon.sizeCode,hasEvoReady,boxTransferMode,isLockedXfer,isSelXfer,mon.nickname].join('|');
    const prior = !inParty && boxCardCache.get(mon);
    if (prior && prior.signature === signature && !prior.card.classList.contains('is-dragging')) return prior.card;
    const card = document.createElement('div');
    if (!inParty) boxCardCache.set(mon,{signature,card});
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.dataset.monUid = mon.uid;
    card.dataset.inParty = inParty ? '1' : '0';
    card.draggable = false;
    card.className = 'storage-card' +
      (isPartner ? ' is-partner' : '') +
      (mon.isStarter ? ' is-starter-card' : '') +
      (hasEvoReady ? ' evo-ready' : '') +
      (isSelXfer ? ' is-selected-xfer' : '') +
      (isLockedXfer ? ' is-locked-xfer' : '');
    const sprUrl = Data.getFallbackSpriteUrl(sp.id, !!mon.shiny,mon.form);
    const newMove=inParty&&state.notificationHistory?.some(h=>h.monUid===mon.uid&&Progression.reviewTarget(state,h));
    const badges = (newMove?'<span class="pending-move" title="Review moves" aria-label="Review moves">!</span>':'') + (mon.favorite ? fieldIndicator('favorite', 17) : '') + (isPartner ? fieldIndicator('heart', 17) : '') + (mon.shiny ? '★' : '') + (hasEvoReady ? fieldIndicator('up',18) : '');
    const nameStr = mon.nickname || sp.name;

    card.innerHTML =
      '<span class="storage-card-lv">Lv.' + mon.level + '</span>' +
      (badges ? '<span class="storage-card-badges">' + badges + '</span>' : '') +
      '<img class="storage-card-spr" src="' + sprUrl + '" alt="" draggable="false" loading="lazy" />' +
      '<span class="storage-card-name">' + escapeHtml(nameStr) + (mon.isStarter ? '<span class="storage-starter-pill">STARTER</span>' : '') + '</span>' +
      '<span class="storage-card-sub">' + escapeHtml(mon.sizeCode || 'M') + '</span>';
    if(inParty){
      Combat.ensureCombatState(mon);
      const sub=card.querySelector('.storage-card-sub');
      sub.textContent=mon.hp+' / '+mon.maxHp+' HP';
      if(mon.status)sub.append(' ',TypeIcons.status(mon.status));
      const health=document.createElement('progress');
      health.className='profile-health';health.max=mon.maxHp||1;health.value=mon.hp||0;
      health.setAttribute('aria-label',nameStr+' health');
      card.append(health);
      const xp=document.createElement('progress');
      xp.className='xp-track';
      xp.setAttribute('aria-label',nameStr+' XP');
      renderLevelProgress(xp,mon);
      card.append(xp);
    }

    if (!inParty && boxTransferMode) {
      card.addEventListener('click', function () {
        if (mon.isStarter) {
          showToast('Your Starter Pokémon can never be transferred!');
          return;
        }
        if (mon.favorite) {
          showToast('Un-star ' + (mon.nickname || sp.name) + ' first to transfer it.');
          return;
        }
        if (boxSelectedUids[mon.uid]) delete boxSelectedUids[mon.uid];
        else boxSelectedUids[mon.uid] = true;
        renderStorage();
      });
      return card;
    }

    // Universal Pointer-Event Drag-and-Drop (works identically on Windows mouse AND Android touchscreens!)
    card.addEventListener('pointerdown', function (ev) {
      if (ev.button !== undefined && ev.button !== 0) return;
      const startX = ev.clientX;
      const startY = ev.clientY;
      const pid = ev.pointerId;
      let startedDrag = false;
      let ghost = null;

      function clearHighlights() {
        document.querySelectorAll('.drop-zone-active, .drop-target-hover').forEach(function (el) {
          el.classList.remove('drop-zone-active', 'drop-target-hover');
        });
      }

      function findDropTarget(cx, cy) {
        const hit = document.elementFromPoint(cx, cy);
        if (!hit) return null;
        const tab=hit.closest('#team-tabs button');
        if(tab&&tab!==$('team-tabs').children[2])
          return {zone:tab===$('team-tabs').firstElementChild?'party':'box',targetUid:null,highlightEl:tab};
        const targetCard = hit.closest ? hit.closest('.storage-card') : null;
        if (targetCard && targetCard !== card && targetCard.dataset.monUid) {
          return {
            zone: targetCard.dataset.inParty === '1' ? 'party' : 'box',
            targetUid: targetCard.dataset.monUid,
            highlightEl: targetCard
          };
        }
        const pGrid = $('party-grid');
        const bGrid = $('box-grid');
        const pPanel = pGrid && pGrid.closest ? pGrid.closest('section.panel') : pGrid;
        const bPanel = bGrid && bGrid.closest ? bGrid.closest('section.panel') : bGrid;
        if (pPanel && (hit === pPanel || pPanel.contains(hit))) {
          return { zone: 'party', targetUid: null, highlightEl: pGrid };
        }
        if (bPanel && (hit === bPanel || bPanel.contains(hit))) {
          return { zone: 'box', targetUid: null, highlightEl: bGrid };
        }
        return null;
      }

      function onMove(mv) {
        if (mv.pointerId !== pid) return;
        const dx = mv.clientX - startX;
        const dy = mv.clientY - startY;
        if (!startedDrag) {
          if (Math.hypot(dx, dy) < 10) return;
          startedDrag = true;
          card.classList.add('is-dragging');
          ghost = card.cloneNode(true);
          ghost.classList.remove('is-dragging');
          ghost.classList.add('storage-drag-ghost');
          ghost.style.width = card.offsetWidth + 'px';
          ghost.style.height = card.offsetHeight + 'px';
          document.body.appendChild(ghost);
        }
        mv.preventDefault();
        if (ghost) {
          ghost.style.left = mv.clientX + 'px';
          ghost.style.top = mv.clientY + 'px';
        }
        clearHighlights();
        const tgt = findDropTarget(mv.clientX, mv.clientY);
        if (tgt && tgt.highlightEl) {
          tgt.highlightEl.classList.add(tgt.targetUid ? 'drop-target-hover' : 'drop-zone-active');
        }
      }

      function onUp(upEv) {
        if (upEv.pointerId !== pid) return;
        global.removeEventListener('pointermove', onMove);
        global.removeEventListener('pointerup', onUp);
        global.removeEventListener('pointercancel', onUp);
        card.classList.remove('is-dragging');
        if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
        clearHighlights();
        if(upEv.type==='pointercancel')return;
        if (startedDrag) {
          const tgt = findDropTarget(upEv.clientX, upEv.clientY);
          if (tgt) {
            moveOrSwapDraggedPokemon(mon.uid, inParty, tgt.zone, tgt.targetUid);
          }
        } else {
          // Defer modal open past the browser's synthetic post-pointerup click so it never ghosts into the modal's <select>!
          upEv.preventDefault();
          setTimeout(function () {
            if(activeTab==='storage'&&card.isConnected&&teamPage===(inParty?0:1))openStorageMonModal(mon,inParty);
          },65);
        }
      }

      global.addEventListener('pointermove', onMove, { passive: false });
      global.addEventListener('pointerup', onUp);
      global.addEventListener('pointercancel', onUp);
    });

    card.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openStorageMonModal(mon, inParty); }
    });
    return card;
  }

  function storageChoice(title, choices) {
    const dialog = $('storage-choice');
    $('choice-title').textContent = title;
    $('choice-options').replaceChildren(...choices.map(choice => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.innerHTML = (choice.icon || '') + '<span>' + escapeHtml(choice.label) + '</span>';
      btn.onclick = () => {
        if (!dialog.open) return;
        dialog.close();
        choice.select();
      };
      return btn;
    }));
    dialog.showModal();
  }

  function confirmItemUse(itemId, title, run) {
    if (!itemId) return run();
    storageChoice(title, [{
      icon: itemIconImg(itemId,64),
      label: 'Tap to use ' + Data.ITEMS[itemId].name,
      select: () => { if (state.bag[itemId] > 0) run(); }
    }]);
  }

  function choosePartySlot(mon) {
    const sp = Data.SPECIES_BY_ID[mon.speciesId];
    const modal = $('storage-mon-modal');
    const move = uid => {
      if (!state.box.includes(mon)) return;
      moveOrSwapDraggedPokemon(mon.uid, false, 'party', uid);
      modal.hidden = true;
    };
    const slots = state.party.map(p => ({
      icon: '<img src="' + Data.getFallbackSpriteUrl(p.speciesId,p.shiny,p.form) + '" alt="">',
      label: (p.nickname || Data.SPECIES_BY_ID[p.speciesId].name) + ' · Lv. ' + p.level +
        (p.uid === state.partnerUid ? ' · Partner' : ''),
      select: () => move(p.uid)
    }));
    if (slots.length < 6) slots.unshift({label:'Use empty slot',select:()=>move(null)});
    storageChoice('Choose a slot for ' + (mon.nickname || sp.name),slots);
  }

  function chooseEquipment(mon,requested){
    const choices=[];
    function give(id){
      if(activeBattle||$('storage-mon-modal').hidden||selectedMember!==mon)return;
      if(!PokeEco.Training.equip(state,mon,id))return;
      Storage.save(state);renderStorage();renderItemBag();
      openStorageMonModal(mon,state.party.includes(mon));
    }
    const old=mon.heldItem;
    if(old&&!requested)choices.push({icon:itemIconImg(old,40),label:'Take '+Data.ITEMS[old].name,select:()=>give(null)});
    for(const id of PokeEco.Training.holdable){
      if((requested&&requested!==id)||id===old||!(state.bag[id]>0))continue;
      const item=Data.ITEMS[id];
      choices.push({label:item.name+' ×'+state.bag[id]+' · '+item.desc,icon:itemIconImg(id,40),select:()=>give(id)});
    }
    if(!choices.length)choices.push({label:old?'Already holding this item':'Find held items in sidequests or on your travels.',select:()=>{}});
    storageChoice(old?'Holding '+Data.ITEMS[old].name+' · Swapping returns it to your Bag':'Choose a held item',choices);
  }

  function openStorageMonModal(mon, inParty) {
    const sp = Data.SPECIES_BY_ID[mon.speciesId];
    if (!sp) return;
    const modal = $('storage-mon-modal');
    const title = $('st-modal-title');
    const spr = $('st-modal-sprite');
    const meta = $('st-modal-meta');
    const body = $('st-modal-body');
    const actions = $('st-modal-actions');
    if (!modal || !title || !spr || !meta || !body || !actions) return;

    if(selectedMember!==mon || modal.hidden)memberPage=0;
    selectedMember=mon;
    const roster=inParty?state.party:state.box;
    $('member-gallery').hidden=roster.length<2;
    showTeam(inParty?0:1);
    const isPartner = state.partnerUid === mon.uid;
    const nextXp = Ecology.xpForNextLevel(mon.level);
    const evoOpts = Ecology.getEvolutionOptions(mon, state.bag, env);
    const ballId = mon.caughtBall && Data.ITEMS[mon.caughtBall] ? mon.caughtBall : 'poke_ball';
    const ballLabel = Data.ITEMS[ballId].name;

    const monGender = (mon.gender && mon.gender !== 'Genderless') ? (' ' + mon.gender) : '';
    title.innerHTML =
      escapeHtml(
        (isPartner ? '[Partner] ' : '') +
        (mon.favorite ? '★ ' : '') +
        (mon.shiny ? '★ ' : '') +
        (mon.nickname ? (mon.nickname + ' (' + sp.name + ')') : sp.name) +
        monGender
      ) +
      (mon.isStarter ? ' <span class="storage-starter-pill">★ STARTER</span>' : '');

    spr.onerror = function () {
      this.onerror = null;
      this.src = Data.getFallbackSpriteUrl(sp.id, !!mon.shiny,mon.form);
    };
    spr.src = Data.getGen5AnimatedUrl(sp.id, !!mon.shiny, false,mon.form);

    if (Combat && Combat.ensureCombatState) Combat.ensureCombatState(mon);
    const effStatSp = Ecology.getEffectiveStatsSpecies(mon);
    const heldItemMeta = (mon.heldItem && Data.ITEMS[mon.heldItem]) ? Data.ITEMS[mon.heldItem] : null;
    const hpText = (typeof mon.hp === 'number' && mon.maxHp) ? (mon.hp + ' / ' + mon.maxHp + ' HP') : 'Full HP';
    PokeEco.editMoves($('move-editor'),mon,state,()=>{
      if(activeBattle||modal.hidden||selectedMember!==mon||![...state.party,...state.box].includes(mon))return false;
      return true;
    });
    meta.innerHTML =
      '<div><strong>#' + String(sp.id).padStart(3, '0') + ' · Lv.' + mon.level + '</strong> · ' + TypeIcons.html(sp.types) +
        (mon.everstoneEvolved ? ' <span class="everstone-badge">True-to-Self ★ (' + escapeHtml(effStatSp ? effStatSp.name : '') + ' stats)</span>' : '') + '</div>' +
      '<progress class="profile-health" max="'+(mon.maxHp||1)+'" value="'+(mon.hp||0)+'"></progress><div><strong>HP:</strong> ' + escapeHtml(hpText) + (mon.status?' '+TypeIcons.status(mon.status).outerHTML:'') + ' · <strong>XP:</strong> ' + (mon.xp || 0) + ' / ' + nextXp  + '</div>' +
      '<div><strong>Nature:</strong> ' + escapeHtml(mon.nature || 'Hardy') + ' (' + escapeHtml(mon.natureEffect || 'Neutral') + ') · <strong>Ability:</strong> ' + escapeHtml(mon.ability || '—') + '</div>' +
      '<button type="button" id="equip-item">'+(heldItemMeta?itemIconImg(mon.heldItem,22)+escapeHtml(heldItemMeta.name)+' · Change':'Give held item')+'</button>';
    $('equip-item').onclick=()=>chooseEquipment(mon);

    const evoHtml = evoOpts.length
      ? evoOpts.map(function (o) {
        const item=o.consumeItemId || o.rule.held;
        const needs=o.missing.map(s => s.startsWith('Needs Friendship') ? 'Grow closer by spending time together' :
          s==='Must be night'?'Come back at dusk or night':s==='Must be day'?'Come back at dawn or by day':s);
        return '<div class="evo-requirement">'+(item?itemIconImg(item,24):'')+
          '<span>'+escapeHtml(o.label.replace(/Friendship\s*\d+\+?/gi,'close friendship'))+
          '<small>'+escapeHtml(o.ready?'Ready to evolve':needs.join(' · '))+'</small></span></div>';
        }).join('')
      : '<div class="modifiers-cell">Final evolution stage.</div>';

    const stampsHtml = (Array.isArray(mon.fieldStamps) && mon.fieldStamps.length)
      ? ('<div style="margin:6px 0;"><strong>Ecological Stamps:</strong> ' +
          mon.fieldStamps.map(function (st) { return '<span class="field-stamp-chip">' + escapeHtml(st) + '</span>'; }).join('') +
        '</div>')
      : '';
    const captureLabel=[mon.caughtSpecies||sp.name,mon.caughtRegion||mon.caughtPlaceName||mon.caughtArea||'Region unknown',mon.caughtCountry||'Country unknown'].join(' · ');
    const scrapbookLine = mon.caughtBehavior
      ? ('<div class="scrapbook-memory"><strong>' + escapeHtml(captureLabel) + '</strong><br>Caught while ' + escapeHtml(mon.caughtBehavior) + ' in <em>' + escapeHtml(mon.caughtPlaceName || mon.caughtArea || 'the wild') + '</em> (' + escapeHtml(mon.caughtAt || '') + ')</div>')
      : ('<div class="scrapbook-memory"><strong>' + escapeHtml(mon.caughtArea==='Starter Lab'?sp.name:captureLabel) + '</strong> ' + itemIconImg(ballId) + escapeHtml(ballLabel) + ' — ' +
          (mon.caughtArea === 'Starter Lab' ? 'Met as your faithful Starter Partner' : ('Encountered in <em>' + escapeHtml(mon.caughtArea || 'the wild') + '</em> (' + escapeHtml(mon.caughtBiome || '') + ')')) +
          (mon.caughtAt ? (' · ' + escapeHtml(mon.caughtAt)) : '') + '</div>');

    body.innerHTML =
      '<div><strong>Size:</strong> ' + (mon.heightMeters ?? sp.heightDm/10).toFixed(2) + ' m (' + formatDeltaPct(mon.sizeDeltaPct || 0) + ' vs ' + (mon.baseHeightM || (sp.heightDm / 10)).toFixed(2) + ' m avg) — <strong>' + escapeHtml(mon.sizeCode || 'M') + '</strong></div>' +
      (mon.workouts?'<div>Workouts · '+mon.workouts+'</div>':'') +
      '<details class="eco-fold"><summary>Capture details</summary>'+scrapbookLine +
      stampsHtml +
      (mon.note ? '<div><strong>Field Note:</strong> ' + escapeHtml(mon.note) + '</div>' : '') +
      '</details>'+evoHtml;
    if(inParty) {
      const daily=ensureTodayDaily();
      const tools=[...Object.values(PokeEco.FieldMoves.moves),{...fieldRule('flash'),label:'Flash'}];
      const list=tools.filter(m=>Ecology.getPartnerMoStatus(mon,m.key).canLearn);
      if(list.length) {
        const field=document.createElement('div');
        field.className='field-uses';
        field.textContent='Field moves · '+list.map(m=>m.label+' '+PokeEco.FieldMoves.remaining(mon,m,daily)+'/'+
          Ecology.getPartnerMoStatus(mon,m.key).charges).join(' · ');
        body.appendChild(field);
      }
    }

    // Match the summary shortcut with a descriptive action under Care.
    const heldBar = document.createElement('div');
    heldBar.className = 'held-item-bar';
    const heldBtn=document.createElement('button');
    heldBtn.type='button';
    heldBtn.textContent=heldItemMeta?'Change or take '+heldItemMeta.name:'Give held item';
    heldBtn.onclick=()=>chooseEquipment(mon);
    heldBar.append(heldBtn);
    if(heldItemMeta){
      const hint=document.createElement('small');
      hint.textContent=heldItemMeta.desc;
      heldBar.append(hint);
    }
    body.appendChild(heldBar);

    if (isPartner && state.friendshipIntroduced) {
      const dailyCare = ensureTodayDaily();
      const careBar = document.createElement('div');
      careBar.className = 'partner-care-bar';
      const careLbl = document.createElement('span');
      const berries=dailyCare.partnerBerries??dailyCare.partnerTreatsUsed??0;
      careLbl.textContent='Today · Berries '+berries+'/3 · Poffins '+(dailyCare.partnerPoffins||0)+'/3';
      careBar.appendChild(careLbl);
      for(const id of Ecology.partnerTreats){
        const qty=state.bag[id]||0;
        if(!qty && !['razz_berry','nanab_berry','pinap_berry','poffin'].includes(id))continue;
        const b=document.createElement('button');
        b.type='button';
        b.disabled=!qty || mon.friendship>=255 || (id==='poffin'?(dailyCare.partnerPoffins||0):berries)>=3;
        b.innerHTML=itemIconImg(id,20);
        b.append(Data.ITEMS[id].name+' ×'+qty);
        b.onclick=()=>{
          if(!Ecology.feedPartner(state,mon,id,ensureTodayDaily()))return;
          Storage.save(state);
          renderStorage();
          openStorageMonModal(mon, inParty);
          if (SoundFx) SoundFx.playCry(mon.speciesId, { volume: 0.36, pitchSpread: 0.06 });
          showToast((mon.nickname || sp.name) + ' happily ate the ' + Data.ITEMS[id].name + '!', 'partner');
        };
        careBar.appendChild(b);
      }
      body.appendChild(careBar);
    }

    actions.innerHTML = '';
    const primary=$('member-actions');primary.replaceChildren();
    const extras=document.createElement('details');
    extras.className='eco-fold extra-actions';
    extras.innerHTML='<summary>More actions</summary>';
    const care=document.createElement('div');
    care.className='member-care';
    if(state.friendshipIntroduced){
      const bond=document.createElement('strong');
      bond.textContent='Friendship · '+Ecology.bondStage(mon);
      care.append(bond);
    }
    care.append(...body.querySelectorAll('.partner-care-bar,.held-item-bar'));
    if(mon.everstoneEvolved&&mon.statOverrideSpeciesId&&mon.statOverrideSpeciesId!==mon.speciesId){
      const release=document.createElement('button'),id=mon.statOverrideSpeciesId;
      release.textContent='Restore evolved appearance · '+Data.SPECIES_BY_ID[id].name;
      release.onclick=()=>storageChoice('Restore evolved appearance?', [{label:'Become '+Data.SPECIES_BY_ID[id].name,select:()=>{
        if(!mon.everstoneEvolved||id!==mon.statOverrideSpeciesId)return;
        const from=mon.speciesId;mon.speciesId=id;mon.statOverrideSpeciesId=null;mon.everstoneEvolved=false;
        Progression.completeEvolution(state,mon,from,id);Combat.ensureCombatState(mon);
        Storage.recordDex(state,id,{caught:true,shiny:mon.shiny});
        modal.hidden=true;Storage.save(state);renderStorage();refreshPartnerSpriteNow();
        playEvolutionAnimation(Data.SPECIES_BY_ID[from],Data.SPECIES_BY_ID[id],!!mon.shiny);
      }}]);
      actions.append(release);
    }
    evoOpts.forEach(function (opt) {
      if (!opt.ready) return;
      const btnEvo = document.createElement('button');
      btnEvo.type = 'button';
      btnEvo.dataset.evolve = opt.toId;
      btnEvo.className = 'primary-btn evolution-ready';
        const item=opt.consumeItemId || opt.rule.held;
        btnEvo.innerHTML = (item ? itemIconImg(item,26) + ' ' : '') + 'Evolve → ' + escapeHtml(opt.toName);
      SoundFx.prepareMusic('evolution');
      btnEvo.addEventListener('click', () => confirmItemUse(opt.consumeItemId,
        'Evolve ' + (mon.nickname || sp.name) + ' into ' + opt.toName + '?' +
          (opt.rule.held ? ' This also uses its ' + Data.ITEMS[opt.rule.held].name + '.' : ''), function () {
        if (!(inParty ? state.party : state.box).includes(mon) ||
            !Ecology.getEvolutionOptions(mon,state.bag,env).some(now =>
              now.ready && now.toId === opt.toId && now.consumeItemId === opt.consumeItemId)) return;
        const fromSp = Data.SPECIES_BY_ID[mon.speciesId];
        const res = Ecology.evolvePokemonInstance(mon, opt.toId, state.bag, opt.consumeItemId, state, env);
        if (!res) return;
        Progression.completeEvolution(state,mon,fromSp.id,res.toId);
        const toSp = Data.SPECIES_BY_ID[res.toId];
        Storage.recordDex(state, res.toId, { caught: true, starter:mon.isStarter && !state.pokedex[res.toId]?.caught, shiny: mon.shiny, heightMeters: mon.heightMeters });
        Storage.save(state);
        modal.hidden = true;
        renderProfileUI();
        renderStorage();
        refreshPartnerSpriteNow();
        playEvolutionAnimation(fromSp, toSp, !!mon.shiny, res.shedinja
          ? () => showToast('A Poké Ball clicked… Shedinja joined your party!') : undefined);
      }));
      if (mon.speciesId === 290 && opt.toId === 291) {
        const hint = document.createElement('small');
        hint.textContent = inParty && state.party.length < 6 && state.bag.poke_ball > 0
          ? 'Also uses 1 Poké Ball to welcome Shedinja into your party.'
          : 'To also receive Shedinja, evolve in your party with an open slot and a Poké Ball.';
        actions.appendChild(hint);
      }
      if(!mon.everstoneEvolved)actions.appendChild(btnEvo);

      // Phase 3: Partner Everstone "True-to-Self" Stat Evolution (full evolved stats while keeping unevolved sprite/name/cry!)
      const hasEverstone = !!((state.bag && state.bag.everstone > 0) || mon.heldItem === 'everstone' || mon.everstoneEvolved);
      if (hasEverstone) {
        const btnEver = document.createElement('button');
        btnEver.type = 'button';
        btnEver.className='primary-btn evolution-ready';
        btnEver.innerHTML=itemIconImg('everstone',26)+' Keep appearance · '+escapeHtml(opt.toName)+' stats';
        btnEver.addEventListener('click', () => confirmItemUse(
          !mon.everstoneEvolved && mon.heldItem !== 'everstone' ? 'everstone' : null,
          'Give ' + (mon.nickname || sp.name) + ' the stats of ' + opt.toName + '?'+(opt.consumeItemId?' Also uses '+Data.ITEMS[opt.consumeItemId].name+'.':''), function confirmStats() {
          const baseSp = Data.SPECIES_BY_ID[mon.speciesId];
          const statSp = Data.SPECIES_BY_ID[opt.toId];
          const hadStone=mon.heldItem==='everstone';
          if (!baseSp || !statSp) return;
          const valid=Ecology.getEvolutionOptions(mon,state.bag,env).find(o=>o.ready&&o.toId===opt.toId);
          if(!valid||(!mon.everstoneEvolved&&mon.heldItem!=='everstone'&&!state.bag.everstone))return;
          if(valid.consumeItemId&&arguments[0]!==true)return confirmItemUse(valid.consumeItemId,'Use '+Data.ITEMS[valid.consumeItemId].name+' for this change?',()=>confirmStats(true));
          if(valid.consumeItemId)state.bag[valid.consumeItemId]--;
          if(valid.rule.held||mon.heldItem==='everstone')mon.heldItem=null;
          if (!mon.everstoneEvolved && !hadStone && (state.bag.everstone || 0) > 0) {
            state.bag.everstone -= 1;
          }
          Progression.completeEvolution(state,mon,baseSp.id,opt.toId,true);
          Ecology.everstoneEvolvePokemonInstance(mon, opt.toId);
          Combat.ensureCombatState(mon);
          Storage.save(state);
          modal.hidden = true;
          renderProfileUI();
          renderStorage();
          playEvolutionAnimation(baseSp, statSp, !!mon.shiny, function () {
            showToast('Your ' + (mon.nickname || baseSp.name) + ' stayed True-to-Self — and unlocked ' + statSp.name + '\'s full stats!', 'partner');
          }, { everstone: true });
        }));
        actions.appendChild(btnEver);
      }
    });

    if(isPartner&&state.friendshipIntroduced){
      const auto=document.createElement('button');
      auto.type='button';
      const label=()=>{
        auto.textContent='Partner battles · '+(battling(mon)?'On':'Off');
        auto.setAttribute('aria-pressed',String(battling(mon)));
      };
      label();auto.onclick=()=>{toggleFieldBattle(mon);label()};
      care.append(auto);
    }
    if (!isPartner) {
      const btnPartner = document.createElement('button');
      btnPartner.type = 'button';
      btnPartner.className = 'primary-btn';
      btnPartner.textContent = 'Set as Partner';
      btnPartner.addEventListener('click', function () {
        modal.hidden = true;
        setWalkingPartner(mon);
      });
      primary.appendChild(btnPartner);
    }

    if (inParty && state.party.length > 1) {
      const btnBox = document.createElement('button');
      btnBox.type = 'button';
      btnBox.textContent = 'Move to PC Box';
      btnBox.addEventListener('click', function () {
        Storage.moveToBox(state, mon.uid);
        renderProfileUI();
        renderStorage();
        refreshPartnerSpriteNow();
        modal.hidden = true;
      });
      primary.appendChild(btnBox);
    } else if (!inParty) {
      const btnParty = document.createElement('button');
      btnParty.type = 'button';
      btnParty.className = 'primary-btn';
      btnParty.textContent = 'Send to party';
      btnParty.onclick = () => choosePartySlot(mon);
      primary.appendChild(btnParty);
    }

    const btnNick = document.createElement('button');
    btnNick.type = 'button';
    btnNick.textContent = 'Nickname';
    btnNick.addEventListener('click', async function () {
      const next = await askGame('Nickname for ' + sp.name + ' (leave blank to clear):', mon.nickname || '');
      if (next === null) return;
      mon.nickname = next.trim().slice(0, 20);
      Storage.save(state);
      renderStorage();
      openStorageMonModal(mon, inParty);
    });
    extras.appendChild(btnNick);

    const btnNote = document.createElement('button');
    btnNote.type = 'button';
    btnNote.textContent = mon.note ? 'Edit Note' : 'Add Note';
    btnNote.addEventListener('click', async function () {
      const next = await askGame('Scrapbook Field Note for ' + (mon.nickname || sp.name) + ':', mon.note || '');
      if (next === null) return;
      mon.note = next.trim().slice(0, 140);
      Storage.save(state);
      renderStorage();
      openStorageMonModal(mon, inParty);
    });
    extras.appendChild(btnNote);

    const btnFav = document.createElement('button');
    btnFav.type = 'button';
    btnFav.textContent = mon.favorite ? '★ Starred (Un-star)' : '☆ Star / Protect';
    btnFav.addEventListener('click', function () {
      mon.favorite = !mon.favorite;
      Storage.save(state);
      renderStorage();
      openStorageMonModal(mon, inParty);
    });
    extras.appendChild(btnFav);

    // PP can be missing even at full health.
    if (Combat) {
      Object.keys(Data.ITEMS).filter(id => Data.ITEMS[id].category === 'medicine').forEach(function (medId) {
        const qty = (state.bag && state.bag[medId]) || 0;
        const it = Data.ITEMS[medId];
        if (!it || qty <= 0) return;
        if (!Combat.canUseMedicine(mon, it)) return;
        const bMed = document.createElement('button');
        bMed.type = 'button';
        bMed.className = 'primary-btn';
        bMed.textContent = 'Use ' + it.name + ' (×' + qty + ')';
        bMed.addEventListener('click', function () {
          if (!Combat.useMedicine(mon, it, state.bag)) return;
          if(it.levelUp)Progression.reportLevel(state,mon,mon.level-1);
          SoundFx?.playEffect(it.id==='revive'?'revive':'medicine',.52);
          Storage.save(state);
          renderStorage();
          openStorageMonModal(mon, inParty);
          if(it.levelUp)showToast('Used ' + it.name + ' on ' + (mon.nickname || sp.name) + '!', 'partner');
        });
        care.appendChild(bMed);
      });
    }

    if (!inParty) {
      const btnXfer = document.createElement('button');
      btnXfer.type = 'button';
      if(isPartner){
        btnXfer.textContent='Partner (Protected)';
        btnXfer.disabled=true;
      }else if (mon.isStarter) {
        btnXfer.textContent = '★ Starter (Protected)';
        btnXfer.disabled = true;
        btnXfer.title = 'Your Starter Pokémon can never be transferred!';
      } else if (mon.favorite) {
        btnXfer.textContent = '★ Un-star to Transfer';
        btnXfer.disabled = true;
        btnXfer.title = 'Un-star this Pokémon first to send it to Prof. Oak\'s Lab.';
      } else {
        btnXfer.textContent = 'Send to Prof. Oak';
        btnXfer.addEventListener('click', async function () {
          if (await transferPokemonToOak([mon.uid])) {
            modal.hidden = true;
          }
        });
      }
      extras.appendChild(btnXfer);
    }

    actions.append(extras,care);
    modal.hidden = false;
    selectMemberPage(memberPage);
  }

  // --- Partner-Only Friendship-Unlocked Dig Field Move (Strictly Blocked on Water!) ---
  // Developer preview has no map target and consumes no field charge.
  function previewDig() {
    if (env.onWater || ['freshwater','saltwater'].includes(env.biome)) return setFieldLog('Head back to dry land to use Dig.');
    const partner = getLeadPartner();
    state.stats.digsTotal = (state.stats.digsTotal || 0) + 1;
    const res = PokeEco.Discoveries.uncover(Ecology.rollDigOutcome(env,lastTableResult,state),'dig');
    Storage.save(state);
    renderProfileUI();
    syncFieldMoveControls();

    playHmCutIn('dig', 'Dig', function () {
      if (res.type === 'coins') {
        state.pokedollars += res.coins;
        Storage.save(state);
        renderProfileUI();
        showToast(res.text);
        setStatus(res.text);
      } else if (res.type === 'treasure') {
        state.treasures[res.treasure.id] = (state.treasures[res.treasure.id] || 0) + 1;
        Storage.save(state);
        renderProfileUI();
        if (activeTab === 'mart') renderMart();
        showToast(res.text, null, res.treasure.id);
        setStatus(res.text);
      } else if (res.type === 'item') {
        state.bag[res.item.id] = (state.bag[res.item.id] || 0) + res.qty;
        Storage.save(state);
        renderProfileUI();
        showToast(res.text, null, res.item.id);
        setStatus(res.text);
      } else if (res.type === 'encounter' && res.encounter) {
        startSpecialEncounter(res.encounter, 'Dig startled a burrowing Pokémon!', partner);
      }
    });
  }

  // --- TAB 4 (NAV): PokéNav-Style Visual 151 Pokédex Grid + Detail Modal ---
  function openPokedexDetail(speciesId, opts) {
    const sp = Data.SPECIES_BY_ID[speciesId];
    if (!sp) return;
    const isNewDiscovery = !!(opts && opts.isNewDiscovery);
    dexReturnTab = opts?.returnTab || null;
    if (dexDiscoveryTimerId) { clearTimeout(dexDiscoveryTimerId); dexDiscoveryTimerId = null; }

    const d = state.pokedex[sp.id] || { seen: false, caught: false, count: 0 };
    const modal = $('dex-detail-modal');
    const title = $('dex-detail-title');
    const banner = $('dex-discovery-banner');
    const spr = $('dex-detail-sprite');
    const meta = $('dex-detail-meta');
    const body = $('dex-detail-body');
    if (!modal || !title || !spr || !meta || !body) return;

    const numStr = '#' + String(sp.id).padStart(3, '0');
    title.textContent = numStr + ' ' + (isNewDiscovery ? '???' : (d.seen ? sp.name : '???')) + (d.shinyCaught ? ' ★' : '');

    if (banner) {
      banner.hidden = !isNewDiscovery;
      if (isNewDiscovery) banner.textContent = '★ NEW POKÉDEX DATA REGISTERED!';
    }

    spr.className = 'dex-detail-sprite' + (isNewDiscovery ? ' is-discovering' : (d.caught ? '' : ' silhouette'));
    spr.onerror = function () {
      this.onerror = null;
      this.src = Data.getFallbackSpriteUrl(sp.id, !!d.shinyCaught);
    };
    spr.src = Data.getGen5AnimatedUrl(sp.id, sp.id===201&&d.lastLetter?d.letters?.[d.lastLetter]:!!d.shinyCaught, false,d.lastLetter);
    const statusText = d.caught
      ? 'Caught ×' + (d.count || 1) + (d.shinyCaught ? ' · SHINY ★' : '')
      : d.seen ? 'Seen only (Catch to unlock full entry)' : 'Undiscovered';
    const sizeRec = (d.caught && d.minHeightM !== null && d.minHeightM !== undefined)
      ? d.minHeightM.toFixed(2) + ' m – ' + d.maxHeightM.toFixed(2) + ' m (avg ' + (sp.heightDm / 10).toFixed(1) + ' m)'
      : '—';

    meta.innerHTML =
      '<div><strong>Status:</strong> ' + escapeHtml(statusText) + '</div>' +
      '<div><strong>Types:</strong> ' + (d.caught ? TypeIcons.html(sp.types) : '???') + '</div>' +
      '<div><strong>Size Record:</strong> ' + escapeHtml(sizeRec) + '</div>' +
      '<button type="button" class="primary-btn" id="ask-dex-oak">Ask Professor Oak</button>';
    $('ask-dex-oak').onclick = () => inboxUI.fromDex(sp);

    const dexStamps = (Array.isArray(d.fieldStamps) && d.fieldStamps.length)
      ? ('<div style="margin-top:8px;"><strong>Ecological Field Research Stamps:</strong> ' +
          d.fieldStamps.map(function (st) { return '<span class="field-stamp-chip">' + escapeHtml(st) + '</span>'; }).join('') +
        '</div>')
      : '';
    body.innerHTML = d.caught
      ? '<p style="margin:0 0 8px 0;"><strong>' + escapeHtml(sp.genus || '') + '</strong>' + (sp.genus ? ' — ' : '') + escapeHtml(sp.id===201?'It gathers near inscriptions in museums and ancient ruins. A different place can reveal a different letter.':sp.apiFlavor || sp.flavor) + '</p>'
      : '<p class="modifiers-cell" style="margin:0;">Catch this Pokémon in the wild to reveal its full Pokédex research entry and height records.</p>';

    const overview=document.createElement('div');
    overview.className='dex-overview';
    overview.append(...body.childNodes);
    if(sp.id===201&&d.letters){
      const list=document.createElement('div');
      list.id='unown-records';
      const letters=Object.keys(d.letters).filter(k=>/^[A-Z]$/.test(k)).sort();
      list.textContent='Letters · '+letters.length+'/26 ';
      for(const letter of letters){
        const btn=document.createElement('button');
        btn.textContent=letter;
        btn.setAttribute('aria-pressed',String(letter===d.lastLetter));
        btn.onclick=()=>{
          spr.src=Data.getGen5AnimatedUrl(201,d.letters[letter],false,letter);
          for(const other of list.children)other.setAttribute('aria-pressed',String(other===btn));
        };
        list.append(btn);
      }
      overview.prepend(list);
    }


    const family=document.createElement('div');
    family.className='dex-family';
    const familyStages=d.caught?Ecology.evolutionFamily(sp):[];
    if(d.caught){
      const stages=familyStages;
      for(const {species,routes} of stages){
        if(!routes.length && stages.length>1)continue;
        const line=document.createElement('div');
        const name=document.createElement('strong');
        name.textContent=species.name;
        line.append(name);
        if(!routes.length)line.append(' · Does not evolve');
        for(const route of routes){
          const option=document.createElement('div');option.textContent='→ '+route;
          line.append(option);
        }
        family.append(line);
      }
    }else family.textContent='Register this species to see its evolution family.';
    const research=document.createElement('div');
    research.className='dex-research';
    if(d.caught){
      const hints=Ecology.habitatClues(sp,env);
      research.textContent=Array.isArray(hints)?hints.join(' '):'';
      research.insertAdjacentHTML('beforeend',dexStamps);
    }
    const evolves=d.caught&&familyStages.some(entry=>entry.species.id===sp.id&&entry.routes.length);
    $('entry-tabs').children[1].disabled=!evolves;
    research.append($('ask-dex-oak'));
    body.append(overview,family,research);
    tabSelection('entry-tabs',0);
    modal.dataset.page='0';
    modal.querySelector('.dex-detail-card').scrollTop=0;
    meta.className = 'dex-detail-meta' + (isNewDiscovery ? ' dex-reveal-hidden' : '');
    body.className = 'dex-detail-body' + (isNewDiscovery ? ' dex-reveal-hidden' : '');
    modal.hidden = false;

    if (isNewDiscovery) {
      if (!opts.skipFanfare) SoundFx?.playMusicCue('wild_win',4000);
      dexDiscoveryTimerId = setTimeout(function () {
        dexDiscoveryTimerId = null;
        title.textContent = numStr + ' ' + sp.name + (d.shinyCaught ? ' ★' : '');
        if (banner) banner.textContent = '★ ' + sp.name.toUpperCase() + ' ADDED TO POKÉDEX!';
        spr.className = 'dex-detail-sprite is-discovered';
        meta.className = 'dex-detail-meta dex-reveal-shown';
        body.className = 'dex-detail-body dex-reveal-shown';
        if (SoundFx && SoundFx.playCry) SoundFx.playCry(sp.id, { volume: 0.48 });
      }, 620);
    }
  }

  function renderPokedex() {
    const roster = Data.SPECIES_LIST.filter(sp => (!PokeEco.FieldRules.paused(sp.id) || state.pokedex[sp.id]?.caught) && PokeEco.FieldRules.matchesGeneration(sp.id,$('dex-generation').value));
    let caught = 0;
    let seen = 0;
    let shinies = 0;
    roster.forEach(function (sp) {
      const d = state.pokedex[sp.id];
      if (d && d.seen) seen++;
      if (d && d.caught) caught++;
      if (d && d.shinyCaught) shinies++;
    });
    showDexProgress($('dex-progress'));
    $('dex-filters').querySelector('summary').textContent=dexFilter==='all'?'Filters':'Filter · '+dexFilter;
    document.querySelector('[data-dex-filter="all"]').textContent = 'All (' + roster.length + ')';
    $('dex-summary').textContent = caught + ' / ' + roster.length + ' Caught · ' + seen + ' Seen · ' + shinies + ' Shinies';

    const grid = $('dex-grid');
    if (!grid) return;
    const q = ($('dex-search').value || '').trim().toLowerCase();
    grid.innerHTML = '';
    let shown=0,lastGen=0;

    roster.forEach(function (sp) {
      const d = state.pokedex[sp.id] || { seen: false, caught: false, count: 0 };
      if (dexFilter === 'caught' && !d.caught) return;
      if (dexFilter === 'seen' && !(d.seen && !d.caught)) return;
      if (dexFilter === 'missing' && d.seen) return;
      if (dexFilter === 'shiny' && !d.shinyCaught) return;

      const displayName = d.seen ? sp.name : '???';
      const hay = ('#' + sp.id + ' #' + String(sp.id).padStart(3, '0') + ' ' + sp.name + ' ' + (d.caught ? sp.types.join(' ') + ' ' + (sp.genus || '') : '')).toLowerCase();
      if (q && hay.indexOf(q) === -1) return;

      const gen=sp.id<=151?1:sp.id<=251?2:3;
      if(lastGen!==gen){
        const heading=document.createElement('h3');
        heading.className='dex-generation-heading';
        heading.textContent='Generation '+gen+' - '+['','Kanto','Johto','Hoenn'][gen];
        grid.append(heading);lastGen=gen;
      }
      shown++;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'dex-card ' + (d.caught ? 'dex-caught' : d.seen ? 'dex-seen' : 'dex-unseen');
      const sprUrl = Data.getFallbackSpriteUrl(sp.id, !!d.shinyCaught);
      card.innerHTML =
        '<span class="dex-card-num">#' + String(sp.id).padStart(3, '0') + '</span>' +
        (d.shinyCaught ? '<span class="dex-card-shiny">★</span>' : '') +
        '<img class="dex-card-spr' + (d.caught ? '' : ' silhouette') + '" src="' + sprUrl + '" alt="" loading="lazy" />' +
        '<span class="dex-card-lbl">' + escapeHtml(displayName) + '</span>';
      card.addEventListener('click', function () { openPokedexDetail(sp.id); });
      grid.appendChild(card);
    });

    if (!shown) {
      grid.innerHTML = '<div class="help-text">No Pokédex entries match this filter.</div>';
    }
  }

  // Bag and Mart share pocket names. The Mart only accepts stock in Progression.
  let martSelection = null;
  function martPocket(item) {
    return item.category === 'lure' ? 'field' : item.category;
  }
  function showMoneyTip() {
    if (state?.started && Progression.moneyTip(state)) {
      Storage.save(state);
      syncPokenavUnreadBadge();
    }
  }
  function bindPockets() {
    for (const kind of ['mart', 'bag']) {
      const bar = $(kind === 'mart' ? 'mart-cat-bar' : 'storage-bag-cats');
      const pockets = Object.entries(Progression.pockets);
      pockets.splice(2,0,...pockets.splice(4,1));
      for (const [id, name] of pockets) {
        if (kind === 'mart' && id !== 'all' && !Object.keys(Progression.stock).some(key => martPocket(Data.ITEMS[key]) === id)) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = kind + '-cat-btn' + (id === (kind === 'bag' ? activeBagCat : 'all') ? ' primary-btn' : '');
        btn.setAttribute('data-' + kind + '-cat', id);
        btn.textContent = ({ball:'Balls',berry:'Berries'})[id]||name;
        bar.appendChild(btn);
      }
    }
    $('mart-qty').addEventListener('input', updateMartOrder);
    for (const delta of [-1, 1]) {
      $(delta === 1 ? 'mart-plus' : 'mart-minus').onclick = function () {
        const input = $('mart-qty');
        input.value = Math.min(Number(input.max), Math.max(1, Math.floor(Number(input.value)) + delta));
        updateMartOrder();
      };
    }
    $('mart-bulk').onclick = function () {
      $('mart-qty').value = martSelection.sell ? $('mart-qty').max : 10;
      updateMartOrder();
    };
    $('mart-confirm').onclick = confirmMartOrder;
  }

  function martIcon(item, size) {
    if(!item.id.endsWith('_pack'))return itemIconImg(item.id,size);
    const icon=itemIconImg(item.id.slice(0,-5),Math.round(size*.72))||itemIconImg(item.id,Math.round(size*.72));
    return '<i class="mart-stack" aria-hidden="true" style="width:'+size+'px;height:'+size+'px">'+icon.repeat(3)+'</i>';
  }

  function renderMart() {
    const available=Object.keys(Progression.stock).filter(id=>Progression.canBuy(state,id));
    tabSelection('shop-tabs',selling?1:0);
    $('mart-cat-bar').hidden=selling;
    $('mart-grid').hidden=selling;
    const pockets=new Set(['all',...available.map(id=>martPocket(Data.ITEMS[id]))]);
    if(!pockets.has(activeMartCat))activeMartCat='all';
    for(const btn of $('mart-cat-bar').querySelectorAll('[data-mart-cat]')){
      btn.hidden=!pockets.has(btn.dataset.martCat);
      btn.classList.toggle('primary-btn',btn.dataset.martCat===activeMartCat);
    }
    $('mart-balance').textContent = '₽' + state.pokedollars.toLocaleString();
    const grid = $('mart-grid');
    const counter = $('treasure-grid');
    grid.replaceChildren();
    counter.replaceChildren();
    const show = pocket => activeMartCat === 'all' || activeMartCat === pocket;
    function tile(item, sell, target) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.item = item.id;
      button.className = 'shop-item';
      if(!sell&&state.pokedollars<item.price){
        button.classList.add('unaffordable');
        button.title='Not enough money. Tap for details.';
      }
      const caption = (sell ? 'Sell · ' : '') + '₽' + (sell ? item.sell : item.price).toLocaleString();
      button.innerHTML = martIcon(item, 38) + '<strong>' + escapeHtml(item.name) +
        '</strong><span>' + caption + '</span>';
      button.onclick = () => openMartItem(item, sell);
      (target || (sell ? counter : grid)).appendChild(button);
    }
    const repeat=$('buy-again');
    repeat.replaceChildren();
    if(!selling&&activeMartCat==='all'){
      for(const id of (Array.isArray(state.recentBuys)?state.recentBuys:[]).filter(id=>available.includes(id)).slice(0,3))
        tile(Data.ITEMS[id],false,repeat);
    }
    $('recent-orders').hidden=!repeat.childElementCount;
    if(!selling)for (const id of available) {
      const item = Data.ITEMS[id];
      if (show(martPocket(item))) tile(item, false);
    }
    if (selling) {
      for (const t of Data.TREASURES) if (state.treasures[t.id] > 0) tile(t, true, 0);
    }
    $('treasure-counter').hidden = !counter.childElementCount;
    $('mart-empty').hidden = !!(grid.childElementCount || counter.childElementCount);
    $('mart-empty').textContent = selling?'No treasures to sell.':'No items available.';
  }

  function openMartItem(item, sell) {
    martSelection = { item, sell };
    $('mart-item-icon').innerHTML = martIcon(item, 58);
    $('mart-item-name').textContent = item.name;
    $('mart-item-info').textContent = sell ? 'Found in ' + item.biomes.join(', ') + '.' : item.desc;
    const owned = (sell ? state.treasures : state.bag)[item.id] || 0;
    $('mart-owned').textContent = (item.id === 'fishing_lure_pack' ? 'Hooks ×' + (state.bag.fishing_lure || 0) : 'Owned ×' + owned) + '  ·  ₽' + (sell ? item.sell : item.price).toLocaleString() + ' each';
    $('mart-qty').max = sell ? owned : 99;
    $('mart-qty').value = 1;
    $('mart-bulk').textContent = sell ? 'All' : '×10';
    $('mart-order').hidden = !sell && !Progression.canBuy(state, item.id);
    $('mart-detail').hidden = false;
    updateMartOrder();
    $('mart-detail').querySelector('h2').setAttribute('tabindex', '-1');
    $('mart-item-name').focus({ preventScroll: true });
  }

  function updateMartOrder() {
    const { item, sell } = martSelection;
    const qty = Number($('mart-qty').value);
    const valid = Number.isInteger(qty) && qty >= 1 && qty <= Number($('mart-qty').max);
    const price = (sell ? item.sell : item.price) * qty;
    const short = !sell && state.pokedollars < price;
    $('mart-minus').disabled = qty <= 1;
    $('mart-plus').disabled = qty >= Number($('mart-qty').max);
    $('mart-confirm').disabled = !valid || short || $('mart-order').hidden;
    $('mart-confirm').textContent = valid ? (sell ? 'Sell for ₽' : 'Buy for ₽') + price.toLocaleString() : 'Choose quantity';
    const note = $('mart-note');
    if ($('mart-order').hidden) {
      const gate = Progression.stock[item.id];
      note.textContent = gate === 'rod' ? 'Earn your first rod from the Fisherman to unlock fishing hooks.'
        : gate === 'battle' ? 'Finish your first wild or trainer battle to unlock this item.'
        : 'Register ' + gate + ' different species to unlock this item.';
    } else if (short && valid) {
      showMoneyTip();
      note.textContent = 'You need ₽' + (price - state.pokedollars).toLocaleString() + ' more. ' + Progression.moneyAdvice;
    } else {
      note.textContent = item.id === 'poke_ball' ? 'One free Premier Ball per 10 Poké Balls in this order.' : '';
    }
  }

  function confirmMartOrder() {
    if (!martSelection || $('mart-detail').hidden) return;
    const { item, sell } = martSelection;
    const qty = Number($('mart-qty').value);
    if (!Number.isInteger(qty) || qty < 1) return;
    let message;
    if (sell) {
      if (!Data.TREASURES.includes(item) || !(state.treasures[item.id] >= qty)) return;
      state.treasures[item.id] -= qty;
      state.pokedollars += item.sell * qty;
      message = 'Sold ' + qty + '× ' + item.name + ' for ₽' + (item.sell * qty).toLocaleString();
    } else {
      const receipt = Progression.purchase(state, item.id, qty);
      if (!receipt) return;
      state.recentBuys=[item.id,...(Array.isArray(state.recentBuys)?state.recentBuys:[]).filter(id=>id!==item.id)].slice(0,3);
      message = 'Bought ' + qty + '× ' + item.name + (receipt.bonus ? ' · Bonus Premier Ball ×' + receipt.bonus : '');
    }
    $('mart-detail').hidden = true;
    martSelection = null;
    Storage.save(state);
    renderProfileUI();
    syncFieldMoveControls();
    renderMart();
    showToast(message, null, item.id);
  }

  // --- TAB 5: Species & Spawn Tag Editor (with Rarity Tier, Escape Behavior & 16 Traits) ---
  function renderEditorList() {
    const q = ($('editor-search').value || '').trim().toLowerCase();
    const listEl = $('editor-list');
    listEl.innerHTML = '';

    Data.SPECIES_LIST.forEach(function (sp) {
      if (!PokeEco.FieldRules.matchesGeneration(sp.id,$('editor-generation').value)) return;
      const hay = (
        '#' + sp.id + ' ' + sp.name + ' ' + sp.types.join(' ') + ' ' +
        sp.biomes.join(' ') + ' ' + sp.osm.join(' ') + ' ' +
        (sp.traits || []).join(' ') + ' ' + (sp.escapeBehavior || '')
      ).toLowerCase();
      if (q && hay.indexOf(q) === -1) return;

      const isEdited = !!speciesOverrides[String(sp.id)];
      const badges = [];
      if (isEdited) badges.push('[Edited]');
      if (sp.escapeBehavior === 'teleport') badges.push('[Teleport]');
      else if (sp.escapeBehavior === 'skittish') badges.push('[Skittish]');
      else if (sp.escapeBehavior === 'stands_ground') badges.push('[No-Flee]');
      if (!sp.canBeDitto) badges.push('[No-Ditto]');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'editor-item' + (sp.id === selectedEditorId ? ' active' : '');
      btn.innerHTML =
        '<span><span class="mono">#' + String(sp.id).padStart(3, '0') + '</span> <strong>' + escapeHtml(sp.name) + '</strong></span>' +
        '<span class="modifiers-cell">' + badges.join(' ') + ' ×' + (sp.weightMult || 1).toFixed(1) + '</span>';
      btn.addEventListener('click', function () {
        selectedEditorId = sp.id;
        renderEditorList();
        loadSpeciesIntoEditor(sp.id);
      });
      listEl.appendChild(btn);
    });
  }

  function loadSpeciesIntoEditor(id) {
    const sp = Data.SPECIES_BY_ID[id];
    if (!sp) return;

    $('ed-heading').textContent = '#' + String(sp.id).padStart(3, '0') + ' ' + sp.name;

    const speed = sp.stats && sp.stats.speed ? sp.stats.speed : '—';
    const weightKg = sp.weightHg ? (sp.weightHg / 10).toFixed(1) + ' kg' : '—';
    const abilitiesText = (sp.abilities && sp.abilities.length)
      ? sp.abilities.map(function (a) { return a.name + (a.hidden ? ' (Hidden)' : ''); }).join(', ')
      : '—';
    const eggText = (sp.eggGroups && sp.eggGroups.length ? sp.eggGroups.join(', ') : '—') +
      ' · ' + (sp.hatchCycles || 20) + ' cycles (~' + ((sp.hatchCycles || 20) * 255).toLocaleString() + ' steps)';

    const pmdAnims = PmdSprites ? PmdSprites.getAvailableAnims(sp.id) : [];
    const roRows = [
      ['Types (PokéAPI Modern)', sp.types.join(' / ') + (sp.genus ? ' — ' + sp.genus : '')],
      ['Abilities (PokéAPI)', abilitiesText],
      ['Height / Weight / Speed', (sp.heightDm / 10).toFixed(1) + ' m · ' + weightKg + ' · Base Speed ' + speed],
      ['Gender Ratio & Growth', Ecology.formatGenderRatio(sp.genderRate) + ' · Growth: ' + (sp.growthRate || 'medium')],
      ['Egg Groups & Hatching', eggText],
      ['Mainline Evolution Rules', Ecology.describeSpeciesEvolutions(sp)],
      ['PMD Sprite Animations (' + pmdAnims.length + ')', pmdAnims.length ? pmdAnims.join(', ') : 'None'],
      ['Official Pokédex Flavor', sp.apiFlavor || sp.flavor]
    ];
    $('ed-readonly-table').querySelector('tbody').innerHTML = roRows.map(function (r) {
      return '<tr><th>' + escapeHtml(r[0]) + '</th><td>' + (r[0] === 'Types (PokéAPI Modern)' ? escapeHtml(r[1]).replace(sp.types.join(' / '),TypeIcons.html(sp.types)) : escapeHtml(r[1])) + '</td></tr>';
    }).join('');

    $('ed-stage').value = String(sp.stage);
    $('ed-rarity-tier').value = sp.rarityTier || 'common';
    $('ed-weight-mult').value = String(sp.weightMult || 1);
    $('ed-catch-rate').value = String(sp.catchRate);
    $('ed-escape').value = sp.escapeBehavior || 'standard';
    $('ed-time').value = sp.time || '';
    $('ed-moon').value = sp.moon || '';
    $('ed-temp').value = sp.temp || '';
    $('ed-behavior').value = sp.behavior || '';
    $('ed-can-ditto').checked = !!sp.canBeDitto;
    $('ed-can-ditto').disabled = sp.id === 132;

    $('ed-traits').querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
      cb.checked = (sp.traits || []).indexOf(cb.value) !== -1;
    });
    $('ed-biomes').querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
      cb.checked = sp.biomes.indexOf(cb.value) !== -1;
    });
    $('ed-osm').querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
      cb.checked = sp.osm.indexOf(cb.value) !== -1;
    });
  }

  function saveEditorChanges() {
    const sp = Data.SPECIES_BY_ID[selectedEditorId];
    if (!sp) return;

    const biomes = [];
    $('ed-biomes').querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) { biomes.push(cb.value); });
    const osm = [];
    $('ed-osm').querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) { osm.push(cb.value); });
    const traits = [];
    $('ed-traits').querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) { traits.push(cb.value); });

    const weightMult = Math.max(0.05, Math.min(10, parseFloat($('ed-weight-mult').value) || 1.0));
    const catchRate = Math.max(3, Math.min(255, parseInt($('ed-catch-rate').value, 10) || sp.catchRate));

    speciesOverrides[String(sp.id)] = {
      stage: parseInt($('ed-stage').value, 10),
      rarityTier: $('ed-rarity-tier').value || 'common',
      weightMult: weightMult,
      catchRate: catchRate,
      escapeBehavior: $('ed-escape').value || 'standard',
      traits: traits,
      biomes: biomes,
      osm: osm,
      time: $('ed-time').value || null,
      moon: $('ed-moon').value || null,
      temp: $('ed-temp').value || null,
      behavior: $('ed-behavior').value || null,
      canBeDitto: sp.id === 132 ? false : $('ed-can-ditto').checked
    };

    Storage.saveSpeciesOverrides(speciesOverrides);
    Storage.applySpeciesOverrides(speciesOverrides);
    recomputeAndRender();
    renderProfileUI();
    renderEditorList();
    setStatus('Saved custom spawn settings, traits & tags for #' + sp.id + ' ' + sp.name + ' (live spawn table updated).');
  }

  function resetCurrentEditorSpecies() {
    const sp = Data.SPECIES_BY_ID[selectedEditorId];
    if (!sp) return;
    delete speciesOverrides[String(sp.id)];
    Storage.saveSpeciesOverrides(speciesOverrides);
    Storage.applySpeciesOverrides(speciesOverrides);
    loadSpeciesIntoEditor(sp.id);
    recomputeAndRender();
    renderProfileUI();
    renderEditorList();
    setStatus('Reset #' + sp.id + ' ' + sp.name + ' back to default settings.');
  }

  async function resetAllSpeciesOverrides() {
    if (!await askGame('Reset all custom Species & Tag Editor edits back to defaults?')) return;
    speciesOverrides = {};
    Storage.saveSpeciesOverrides(speciesOverrides);
    Storage.applySpeciesOverrides(speciesOverrides);
    loadSpeciesIntoEditor(selectedEditorId);
    recomputeAndRender();
    renderProfileUI();
    renderEditorList();
    setStatus('Restored default ecology for all species.');
  }

  function handleImportSpeciesConfig(ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== 'object') throw new Error('Invalid species config JSON.');
        speciesOverrides = parsed;
        Storage.saveSpeciesOverrides(speciesOverrides);
        Storage.applySpeciesOverrides(speciesOverrides);
        loadSpeciesIntoEditor(selectedEditorId);
        recomputeAndRender();
        renderProfileUI();
        renderEditorList();
        setStatus('Imported custom species & tag configuration.');
      } catch (err) {
        setStatus('Could not import species config: ' + err.message);
      }
    };
    reader.readAsText(file);
    ev.target.value = '';
  }

  // Persist last active timestamp for 3h+ Nature-Based Party Foraging & refresh Egg countdowns live when Storage is open
  document.addEventListener('visibilitychange', function () {
    if (PokeEco.clock.paused || !state || !state.started) return;
    if (document.visibilityState === 'hidden') {
      rememberDeparture();
    } else if (document.visibilityState === 'visible') {
      resumeField();
      onTrailOpen();
      if (activeTab === 'storage') renderStorageEggs();
    }
  });
  global.addEventListener('pagehide',rememberDeparture);
  global.addEventListener('pageshow',e=>{if(!PokeEco.clock.paused && e.persisted && !document.hidden) resumeField();});
  setInterval(function () {
    if (state && state.started && activeTab === 'storage') renderStorageEggs();

  }, 30000);

  // ==========================================================================
  // Trainer battles, field conversations and movement
  // ==========================================================================
  let activeBattle = null;
  let trainerNpcs = [];
  let pendingChallengeNpc = null;

  function renderTrainerFrame(el, dir, stepIdx) {
    if (!el || !CombatData) return;
    const kind=el.dataset.kind;
    el.style.width='';
    if(kind?.startsWith('leader_')){
      const frame=dir==='up'?1:dir==='down'?0:2;
      el.style.backgroundImage='url("assets/field/leader-'+Number(kind.slice(7))+'.png")';
      el.style.backgroundSize='300% 100%';
      el.style.backgroundPosition=(frame*50)+'% 0';
      el.style.transform=dir==='right'?'scaleX(-1)':'none';
      return;
    }
    const sheet=gymSheets.has(kind) ? kind : Progression.trainers[kind]?.sheet || (kind==='fisherman'?'fisherman':null);
    el.style.backgroundImage = 'url("' + (sheet ? 'assets/field/'+sheet+'.png' : CombatData.BUG_CATCHER_SHEET_URL) + '")';
    el.style.backgroundSize = sheet ? '900% 100%' : '1000% 100%';
    // FireRed 10-frame 16x32 sheet: 0=down, 1=up, 2=left, 3/4=down-walk, 5/6=up-walk, 7/8=left-walk
    let frame = 0;
    let flip = false;
    if (dir === 'up') frame = stepIdx === 0 ? 1 : (stepIdx === 1 ? 5 : 6);
    else if (dir === 'left') frame = stepIdx === 0 ? 2 : (stepIdx === 1 ? 7 : 8);
    else if (dir === 'right') { frame = stepIdx === 0 ? 2 : (stepIdx === 1 ? 7 : 8); flip = true; }
    else frame = stepIdx === 0 ? 0 : (stepIdx === 1 ? 3 : 4);
    const frameW = (el.classList.contains('trainer-challenge-sprite') ? 48 : 32)*(kind==='biker'?1.5:1);
    el.style.width=kind==='biker'?frameW+'px':'';
    el.style.backgroundPosition = (-frame * frameW) + 'px 0px';
    el.style.transform = flip ? 'scaleX(-1)' : 'none';
  }

  function headingRadToDir4(rad) {
    const deg = ((rad * 180 / Math.PI) % 360 + 360) % 360;
    if (deg >= 315 || deg < 45) return 'up';
    if (deg >= 45 && deg < 135) return 'right';
    if (deg >= 135 && deg < 225) return 'down';
    return 'left';
  }

  function removeTrainerNpc(npcId) {
    const idx = trainerNpcs.findIndex(function (n) { return n && n.id === npcId; });
    if (idx === -1) return;
    const npc = trainerNpcs.splice(idx, 1)[0];
    let changed=false;
    for(const msg of state.pendingContacts||[]) if(msg.afterFarewell===npcId){
      delete msg.afterFarewell;
      msg.due=Date.now()+Progression.CONTACT_DELAY_MS;
      changed=true;
    }
    if(changed)Storage.save(state);
    if (npc && npc.marker) npc.marker.remove();
  }

  function trainerLabel(npc) {
    if(npc.gym)return (npc.gym.intro||npc.gym.final)?'Leader '+npc.name:npc.gym.leader+'’s trainee '+npc.name;
    return (Progression.roles[npc.kind] || 'Bug Catcher') + ' ' + npc.name;
  }

  function registerTrainer(npc, won) {
    if(npc.gym||!won)return false;
    if (!Progression.meet(state, npc, won)) return false;
    syncPokenavUnreadBadge();
    return true;
  }

  function focusNpc(npc,modal){
    if(!npc||careScene||npc.remote||activeBattle)return;
    const marker=npc.marker||pokeCenterMarkers.find(entry=>entry.data===npc)?.marker;
    if(marker)encounterScene.speak(marker,modal);
  }
  function fieldDialogue(npc, title, pages, action, callback) {
    if (!npc || !state.started || isAnyUiOverlayOpen()) return;
    acknowledgeVisitor(npc);
    const modal = $('trainer-challenge-modal');
    const contact=title==='PokéNav';
    modal.classList.toggle('contact-added',contact);
    modal.dataset.music = contact || title==='Professor Oak' ? '' :
      npc.kind==='nurse_joy'||title.startsWith('Nurse ') ? 'nurse_joy' :
      npc.gym ? 'gym_workout' :
      npc.team ? trainerIntroMusic(npc.kind) : npc.kind || '';
    $('trainer-challenge-title').textContent = title;
    const portrait = $('trainer-challenge-sprite');
    const trainer = !!npc.team;
    portrait.hidden = !trainer && !npc.farewellKind;
    portrait.replaceChildren();
    portrait.style.backgroundImage = '';
    if (trainer) {
      npc.state = 'idle';
      pendingChallengeNpc = npc;
      if (walker) {
        npc.facingRad = Math.atan2((walker.lon-npc.lon)*Math.cos(walker.lat*Math.PI/180), walker.lat-npc.lat);
        const sprite = npc.marker?.getElement()?.querySelector('.trainer-npc-sprite');
        renderTrainerFrame(sprite, headingRadToDir4(worldHeadingToScreenHeading(npc.lat,npc.lon,npc.facingRad)), 0);
      }
    }
    if(trainer || npc.farewellKind){
      portrait.dataset.kind = npc.farewellKind || npc.kind;
      renderTrainerFrame(portrait, 'down', 0);
    }
    const decline = $('btn-trainer-decline');
    decline.hidden = true;
    decline.onclick=()=>{
      const after=npc.onDecline;
      handleUniversalBack();
      if(after){delete npc.onDecline;after();}
    };
    const btn = $('btn-trainer-accept');
    btn.hidden = true;
    btn.textContent = action;
    btn.onclick = () => {
      if (modal.hidden || btn.hidden) return;
      pendingChallengeNpc = null;
      delete npc.onDecline;
      modal.hidden = true;
      callback();
    };
    modal.hidden = false;
    focusNpc(npc,modal);
    syncActiveMusicContext();
    const quote=$('trainer-challenge-quote');
    const accept=btn.onclick;
    btn.hidden=false;
    btn.textContent='Next';
    btn.onclick=()=>quote.click();
    talk(quote, pages, () => {
      btn.textContent=action;
      btn.onclick=accept;
      decline.hidden=!npc.kind || careScene || !!npc.gym?.intro;
    });
    if(pendingFarewell){
      const advance=quote.onclick;
      quote.onclick=()=>{
        reveal(quote);
        if(btn.onclick===accept)return accept();
        advance();
      };
    }
  }

  function travelerName(kind) {
    const saved = state.contacts?.[kind];
    if (saved && saved !== services[kind][0]) return saved;
    const role = { nurse_joy: 'Nurse', caretaker: 'Caretaker', chef: 'Chef', fossil_maniac: 'Fossil Maniac' }[kind];
    return role + ' ' + Combat.pickRandomTrainerName(kind === 'nurse_joy' || kind === 'caretaker' ? 'female' : 'male');
  }

  function paintVisitor(npc, canvas, key) {
    if (!canvas) return;
    const facing = npc.leaving ? npc.exitHeading : npc.lookAtPlayer && walker
      ? Math.atan2((walker.lon-npc.lon)*Math.cos(walker.lat*Math.PI/180),walker.lat-npc.lat) : null;
    const dir = facing == null ? 'down' : headingRadToDir4(worldHeadingToScreenHeading(npc.lat,npc.lon,facing));
    const pose = key + ':' + dir;
    if (canvas.dataset.restPose === pose) return;
    const index = {down:0,up:1,left:2,right:3}[dir];
    if (GbaAssets.drawOfficialNpcSprite(canvas,key,index)) canvas.dataset.restPose=pose;
  }

  function greetTraveler(npc) {
    if (npc.helped || npc.leaving || npc.visitWalk!=null) return;
    acknowledgeVisitor(npc);
    npc.lookAtPlayer = true;
    const visitor = pokeCenterMarkers.find(item => item.data === npc);
    paintVisitor(npc,visitor?.marker?.getElement()?.querySelector('.nurse-npc-canvas'),npc.spriteKey);
    const [, line, label, visit] = services[npc.kind];
    const title = npc.name;
    const unlock=({fossil_maniac:1,chef:3})[npc.kind];
    const intro=unlock&&!state.contacts?.[npc.kind]?PokeEco.Kanto.unlocks[unlock].text.split('\n'):[line];
    if(npc.kind==='nurse_joy'){
      if(state.contacts?.nurse_joy)return openPokeCenterModal(npc);
      const greeting=state.party.some(mon=>mon.hp<=0)
        ? 'Oh dear! You have fainted Pokémon with you!' : 'Hello! How are your Pokémon feeling?';
      return fieldDialogue(npc,title,[greeting,'Here, let me take a look at your team.'],
        'Check party',()=>openPokeCenterModal(npc));
    }
    if(npc.kind==='caretaker'){
      if(!state.friendshipIntroduced)return introduceCaretaker(npc);
      return openCaretakerModal(npc);
    }
    if(npc.kind==='fossil_maniac'){
      const known=state.contacts?.fossil_maniac;
      if(known&&!PokeEco.FieldJobs.fossilStudy(state)&&!Data.FOSSILS.some(it=>state.bag[it.id]>0))return fieldDialogue(npc,title,['Hello again! No fossils today? Keep an eye out for unusual stones. I’ll be back on my next trip.'],'See you',()=>{state.fossilVisits?.shift();Storage.save(state);departVisitor(npc.id);});
      if(known&&PokeEco.FieldJobs.fossilStudy(state)){
        return fieldDialogue(npc,title,['Hello again! Have you seen how much an ancient Pokémon can change as it grows? I’d love to compare your discoveries with my fossils.'], 'Visit workbench',()=>visit(npc));
      }
      if(known) intro[0]='Back from the dig! Did you bring anything for my workbench?';
      const connect=()=>{
        (state.contacts??={}).fossil_maniac=title;
        PokeEco.FieldJobs.start(state,'fossil_maniac');
        Storage.save(state);syncPokenavUnreadBadge();
      };
      if(!known){
        const farewell=()=>{connect();finishContact(title,true,()=>departVisitor(npc.id));};
        if(!Object.values(Data.ITEMS).some(it=>it.category==='fossil'&&state.bag[it.id]))return fieldDialogue(npc,title,intro,'Start research',farewell);
        npc.onDecline=farewell;
      }
    }

    fieldDialogue(npc, title, intro, label, () => {
      state.contacts ||= {};
      const newContact= (!state.contacts[npc.kind] || state.contacts[npc.kind] === services[npc.kind][0]);
      if(newContact){
        state.contacts[npc.kind] = title;
        Storage.save(state);

      }
      if(PokeEco.FieldJobs.start(state,npc.kind)) {
        Storage.save(state);
        syncPokenavUnreadBadge();
      }
      finishContact(title,newContact,()=>visit(npc));
    });
  }

  let pendingFarewell=null;
  let trainerVictory=null,leagueAfterDialogue=0;
  function delayLeagueMail(){
    for(const m of state.pendingContacts||[]){
      if(/^(league_(paid_|ready_|complete|task|road)|badge_)/.test(m.id)||m.extra?.starts==='kanto')
        m.due=Math.max(m.due,Date.now()+3000);
    }
  }
  const lastLine = {};
  function trainerLine(key, choices) {
    const options = choices.filter(text => text !== lastLine[key]);
    return lastLine[key] = options[Math.floor(Math.random() * options.length)];
  }
  function trainerIntroMusic(kind){
    const key=({bug_catcher:'bug_intro',fisherman:'fish_intro'})[kind]||kind+'_intro';
    return PokeEco.musicMap[key]?key:'bug_intro';
  }
  function openTrainerChallengeModal(npc) {
    if(encounterScene.observing||$('playground')?.open)return;
    if(npc.gym){
      const match=Journey.currentMatch(state);
      if(!match || match.id!==npc.gym.id)return removeTrainerNpc(npc.id);
      npc.gym=match;
      npc.greeting=match.story.split('\n');
      if(match.intro){
        const pages=npc.greeting;
        return fieldDialogue(npc,match.name,pages,'Start training',()=>{
          if(Journey.greet(state,match)){
            npc.defeated=true;retreatTrainer(npc);
            Storage.save(state);syncPokenavUnreadBadge();
            state.opening.nextStory=state.opening.field+4;
          }
        });
      }
      const delta=match.bonus;
      npc.team=match.roster.map(([speciesId],idx)=>Combat.gymOpponent(state.party,idx,delta,speciesId,match.final));
    }
    // Warm the next playlist entry on the tap, including Trainers with no intro theme.
    SoundFx?.prepareMusic('trainer_battle');
    const fishing = npc.kind === 'fisherman';
    if(!npc.gym){
      const intro=fishing&&!state.contacts?.fisherman&&!state.bag.old_rod;
      if(intro)npc.team=npc.team.slice(0,1);
      npc.team=npc.team.map((m,index)=>Combat.createWildBattleMon({speciesId:m.speciesId,
        level:Combat.trainerLevel(state.party,npc.kind,index,intro?-3:undefined)}));
    }
    const lines = npc.greeting ||= npc.firstCatch ? ['You just caught ' + (/^[aeiou]/i.test(npc.firstCatch) ? 'an ' : 'a ') + npc.firstCatch + '! Fine work! Caught one just like it myself. Twice the size, mind you.',
      'Tell you what. Beat me in a battle and I’ll teach you a thing or two about fishing.']
      : [recognize(npc)||Progression.trainers[npc.kind]?.hello || (fishing ? trainerLine('fish', [
        'No bites all morning. Reckon you can give me more of a fight than the fish?',
        'The big one got away. Let’s see if my team can turn my luck around!',
        'Patience wins a battle, same as fishing. Shall I show you?',
        'You’ve got a good eye for a fishing spot. How about a battle while we wait?'])
        : trainerLine('bug', [
        'Shhh! Hear that? That’s my team in the grass! Wanna see how fast they are?',
        'I promised my bugs we’d win before lunch. Quick, battle me!',
        'Bet you can’t guess who’s in this Poké Ball! Okay, it’s a bug. But WHICH bug?',
        'My net’s bigger than me now! Wanna see what I caught?',
        'I’ve been practicing my victory pose all day. Can we battle so I can try it?']))];
    fieldDialogue(npc, trainerLabel(npc), lines, 'Battle', () => {
      npc.declined = true;
      openBattleSession({ mode: 'trainer', trainerNpc: npc });
    });
  }
  function requiredDialogue(title,pages,action,done,gym,farewellKind){
    pendingFarewell=()=>{pendingFarewell=null;done();};
    fieldDialogue({gym,farewellKind},title,pages,action,pendingFarewell);
    if($('trainer-challenge-modal').hidden&&pendingFarewell)pendingFarewell();
  }
  function finishContact(name,first,done){
    if(!first)return done();
    SoundFx?.playCatchSuccess();
    requiredDialogue('PokéNav',[name+' has been added as a contact to your PokéNav.'],'OK',done);
  }
  function retreatTrainer(npc){
    if(!walker)return removeTrainerNpc(npc.id);
    npc.state='retreating';npc.retreatTime=0;npc.retreatStartedAt=Date.now();
    npc.facingRad=Math.atan2((npc.lon-walker.lon)*Math.cos(walker.lat*Math.PI/180),npc.lat-walker.lat);
  }
  function trainerFarewell(npc, rod) {
    npc.defeated = true;
    const lines = npc.gym ? npc.gymResult.split('\n') : rod ? ['You’ve got a steady hand. Here, take my Old Rod and five hooks.', 'Cast at the ripples. Land an Excellent cast and reel in on time, and you’ll always bring something back!', 'Check Missions for your next rod. I’ll be down at the water if you need a tip!' ]
      : [Progression.trainers[npc.kind]?.bye || (npc.kind === 'fisherman' ? trainerLine('fishEnd', [
        'I’m taking that story back to the pier. I might even tell it straight!',
        'You reeled me right in. Good luck out there!',
        'You wore me out! I’m off to find a quiet fishing spot.'])
        : trainerLine('bugEnd', [
        'Whoa! I’m going to draw that battle before I forget it! See you!',
        'Okay, your team wins. I’m off to practice with my bugs!',
        'Aw, nuts! I’ll practice some more. Next time I’m doing my victory pose!']))];


    if(!npc.gym && Progression.trainers[npc.kind])lines.push(Progression.trainers[npc.kind].leave);
    function leave() {
      pendingFarewell = null;
      trainerVictory=null;
      delayLeagueMail();
      leagueAfterDialogue=Date.now()+1200;
      syncActiveMusicContext();
      Storage.save(state);
      retreatTrainer(npc);
    }
    requiredDialogue(trainerLabel(npc),lines,'See you!',()=>finishContact(trainerLabel(npc),npc.newContact,leave),npc.gym,npc.kind);
  }

  // Only accept a dry point beside water actually present in the loaded map.
  // Area tags alone can describe a pond several blocks away.
  function fishermanPoint() {
    if (!walker) return null;
    const water = npcWater;
    const cos = Math.max(0.2, Math.cos(walker.lat * Math.PI / 180));
    // A mapped lake edge is useful even before the water tiles have loaded.
    const edge = WorldApi.nearestBank(walker.lat,walker.lon,env.banks);
    if (edge) {
      const toward = Math.atan2((walker.lon-edge.lon)*cos,walker.lat-edge.lat);
      for (const turn of [0,0.8,-0.8,Math.PI]) {
        const point = {lat:edge.lat+8*Math.cos(toward+turn)/111320,
          lon:edge.lon+8*Math.sin(toward+turn)/(111320*cos)};
        const wet = water(point);
        if (wet === false &&
            WorldApi.haversineMeters(walker.lat,walker.lon,point.lat,point.lon)>4 &&
            !isPointOnBuilding(point.lat,point.lon) && isPointVisibleInMapViewport(point.lat,point.lon)) return point;
      }
    }
    const first = Math.random() * Math.PI * 2;
    for (let i = 0; i < 12; i++) {
      const angle = first + i * Math.PI / 6;
      const at = metres => ({
        lat: walker.lat + metres * Math.cos(angle) / 111320,
        lon: walker.lon + metres * Math.sin(angle) / (111320 * cos)
      });
      let prev = at(0);
      let wasWater = water(prev);
      for (const distance of [4, 9, 16, 25, 40, 55, 70, 85, 100]) {
        const next = at(distance);
        const wet = water(next);
        if (wet != null && wasWater != null && wet !== wasWater) {
          const bank = wet ? (distance <= 9 ? at(-8) : prev) : next;
          if (water(bank) === false && !isPointOnBuilding(bank.lat, bank.lon) && isPointVisibleInMapViewport(bank.lat, bank.lon)) return bank;
        }
        prev = next;
        wasWater = wet;
      }
    }
    return null;
  }

  function spawnTrainerNpc(isManual, kind = 'bug_catcher', intro = false, invited = false) {
    if (!walker || !map || !Combat || !CombatData) return null;
    if (!intro && !isManual && ((env.onWater && !['swimmer','fisherman'].includes(kind)) || (!invited && trainerNpcs.some(n=>!n.gym?.final)))) return null;
    let arrival;
    if(intro) {
      arrival=storyPoint();

    }
    const pt = kind==='swimmer' ? findEnvironmentPoint(walker.lat,walker.lon,true,14,56)
      : kind === 'fisherman' ? (intro ? arrival : fishermanPoint())
      : kind==='sailor' && !isManual ? fishermanPoint()
      : npcLandPoint(isManual ? 18 : 26, isManual ? 28 : 52);
    if (!pt || (kind==='swimmer' && !(isPointOnRenderedWater(pt.lat,pt.lon,true) ?? WorldApi.isPointOnWaterSync(pt.lat,pt.lon)))) {
      if(isManual&&!['swimmer','fisherman'].includes(kind))showToast('Find dry ground nearby first.');
      if(isManual && kind==='swimmer') showToast('Find open water nearby first.');
      if (isManual && kind === 'fisherman') showToast('Find a shoreline first.');
      return null;
    }
    // Keep only one challenge active during manual testing.
    if (isManual) {
      trainerNpcs.slice().forEach(function (n) { removeTrainerNpc(n.id); });
    }
    const cosL = Math.max(0.2, Math.cos((walker.lat * Math.PI) / 180));
    // Trainers face the player only when tapped.
    const faceRad = Math.atan2((walker.lon - pt.lon) * cosL, walker.lat - pt.lat) +
      (intro ? 0 : Math.PI / 2 + Math.random() * Math.PI);
    const dir = headingRadToDir4(faceRad);
    const firstFisher=kind==='fisherman' && !!state.firstWaterCatch && !state.contacts?.fisherman && !state.bag.old_rod;
    const tName=firstFisher ? (state.firstFisherName ||= Combat.pickRandomTrainerName('male')) : Combat.pickRandomTrainerName(['breeder','aroma_lady','channeler'].includes(kind)?'female':'male');
    const npc = {
      id: 'tr_bc_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      kind,
      name:tName, firstCatch:firstFisher ? Data.SPECIES_BY_ID[state.firstWaterCatch].name : null,
      lat: pt.lat,
      lon: pt.lon,
      facingRad: faceRad,
      dir: dir,
      state: 'idle',
      declined:!!intro, storyVisit:!!intro,
      defeated: false,
      stepPhase: 0,
      stepAccum: 0,
      team: Combat.createTrainerTeam(state.party || [], kind,firstFisher),
      createdAt: Date.now(),
      marker: null
    };
    return mountTrainer(npc,isManual);
  }

  function mountTrainer(npc,isManual) {
    if(!npc.storyVisit&&!npc.gym&&!swimmingTrainer(npc)&&npcWater(npc)!==false){
      const pt=['sailor','fisherman'].includes(npc.kind)?fishermanPoint():npcLandPoint(26,52);
      if(!pt||npcWater(pt)!==false)return null;
      Object.assign(npc,pt);
    }
    if(npc.state==='approaching')npc.state='idle'; // Old saves may contain an interrupted sighting.
    if(npc.gym && !npc.gym.intro && !npc.gym.final)npc.kind=gymUniform(npc.gym,npc);
    const {kind,facingRad:faceRad}=npc;
    npc.expiresAt ??= Date.now()+600000;
    scheduleSpawnSave();
    const html =
      '<div class="trainer-npc-pin" title="' + escapeHtml(trainerLabel(npc)) + '">' +
      visitorSign(npc)+
        '<div class="trainer-npc-sprite" data-kind="' + kind + '"></div>' +
      '</div>';
    const marker = createGlMarker(npc.lat, npc.lon, html, {
      zIndex: 95,
      flat: false,
      onClick: function () {
        if (npc.visitWalk!=null || npc.defeated || npc.state === 'retreating') return;
        openTrainerChallengeModal(npc);
      }
    });
    npc.marker = marker;
    const mEl = marker && marker.getElement ? marker.getElement() : null;
    const sEl = mEl ? mEl.querySelector('.trainer-npc-sprite') : null;
    if (sEl) renderTrainerFrame(sEl, headingRadToDir4(worldHeadingToScreenHeading(npc.lat, npc.lon, faceRad)), 0);
    trainerNpcs.push(npc);
    updateSpriteDepthSorting();
    if (isManual) {
      showToast(trainerLabel(npc) + ' appeared nearby!', 'partner');
    }
    return npc;
  }

  function tickTrainerNpcs(dtSec, now, observing=false) {
    if ((!observing&&fieldMoves.active) || !trainerNpcs.length || !walker) return;
    const fade = getFadeDistancesNow();
    const cosL = Math.max(0.2, Math.cos((walker.lat * Math.PI) / 180));

    for (let i = trainerNpcs.length - 1; i >= 0; i--) {
      const npc = trainerNpcs[i];
      if (!npc) continue;
      if(!observing&&npc.visitWalk!=null && !npc.defeated){walkVisit(npc,npc.marker,dtSec);continue;}
      const dist = WorldApi.haversineMeters(walker.lat, walker.lon, npc.lat, npc.lon);
      const mEl = npc.marker && npc.marker.getElement ? npc.marker.getElement() : null;
      const sprEl = mEl ? mEl.querySelector('.trainer-npc-sprite') : null;

      if (npc.state === 'retreating') {
        npc.retreatTime=(npc.retreatTime||0)+dtSec;
        const retreatSpd = 8;
        const stepM = retreatSpd * dtSec;
        npc.lat += (Math.cos(npc.facingRad) * stepM) / 111320;
        npc.lon += (Math.sin(npc.facingRad) * stepM) / (111320 * cosL);
        npc.stepAccum += dtSec;
        if (npc.stepAccum >= 0.125) {
          npc.stepAccum = 0;
          npc.stepPhase = npc.stepPhase === 1 ? 2 : 1;
        }
        if (sprEl) renderTrainerFrame(sprEl, headingRadToDir4(worldHeadingToScreenHeading(npc.lat, npc.lon, npc.facingRad)), npc.stepPhase);
        if (npc.marker) { npc.marker.setLngLat([npc.lon, npc.lat]); updateSpriteDepthSorting(); }
        if (dist >= fade.fadeEndM || fadeDeparture(npc.marker,npc.retreatTime) || (swimmingTrainer(npc) && isPointOnRenderedWater(npc.lat,npc.lon,true)===false)) {
          removeTrainerNpc(npc.id);
        }
        continue;
      }

      if(npc.storyVisit&&!npc.defeated)continue;
      if (dist >= fade.fadeEndM + 30 && (now - npc.createdAt) > 12000) {
        removeTrainerNpc(npc.id);
        continue;
      }

      // Keep the idle trainer's facing sprite aligned cleanly with any camera rotation!
      if (sprEl) renderTrainerFrame(sprEl, headingRadToDir4(worldHeadingToScreenHeading(npc.lat, npc.lon, npc.facingRad)), 0);
    }
  }

  function setTurnBusy(b,busy){
    b.busy=busy;
    if(b!==activeBattle)return;
    const main=$('battle-menu-main');
    main.setAttribute('aria-busy',String(busy));
    for(const button of main.querySelectorAll('button'))button.disabled=busy;
  }
  function showBattleSubmenu(which) {
    if(activeBattle&&which==='main')setTurnBusy(activeBattle,!!activeBattle.busy);
    if(activeBattle) activeBattle.exitWarned=false;
    if ($('battle-menu-main')) $('battle-menu-main').hidden = which !== 'main';
    if ($('battle-menu-moves')) $('battle-menu-moves').hidden = which !== 'moves';
    if ($('battle-menu-bag')) $('battle-menu-bag').hidden = which !== 'bag';
    if ($('battle-menu-pkmn')) $('battle-menu-pkmn').hidden = which !== 'pkmn';
    if ($('battle-summary-panel')) $('battle-summary-panel').hidden = which !== 'summary';
    if(activeBattle)$('battle-top-controls').hidden=which==='summary';
  }

  let partnerSlideOutTimerId = null;

  function syncAiHealButton() {
    const btn = $('btn-battle-ai-heal');
    if (!btn) return;
    const isOn = !!(state && state.autoBattleAllowHealing === true);
    btn.setAttribute('aria-checked',String(isOn));
    btn.classList.toggle('is-heal-on', isOn);
  }

  function syncAutoBattleButton() {
    const btn = $('btn-battle-auto');
    if (!btn) return;
    const isOn = !!(activeBattle && activeBattle.autoMode);
    btn.setAttribute('aria-checked',String(isOn));
  }

  function maybeScheduleAutoBattleTurn() {
    const b = activeBattle;
    if (!b?.autoMode || b.ended || b.busy || b.nextFoe!=null) return;
    clearTimeout(b.autoTimer);
    b.autoTimer = setTimeout(() => {
      if (activeBattle !== b || !b.autoMode || b.busy || b.ended) return;
      if (b.forcedSwitch || (state.allowAiSwitch!==false && !b.switchCooldown)) {
        const next = Combat.chooseAiSwitch(state.party,b.playerUnit,b.foeUnit,b.forcedSwitch);
        if (next >= 0) return runBattleSwitchPokemon(next);
        if (b.forcedSwitch) return;
      }
      if (state.autoBattleAllowHealing === true) {
        const medicine = Combat.chooseAiHealingItem(b.playerUnit.mon,state.bag);
        if (medicine) return runBattleUseMedicine(medicine);
      }
      runBattlePlayerMove(Combat.chooseAiMove(b.playerUnit,b.foeUnit));
    }, b.forcedSwitch ? 420 : 480);
  }

  function showBattleSummaryScreen(title, lines, onContinue) {
    if (!activeBattle) return;
    const outcome = activeBattle.wildEncounter?.calmed||activeBattle.foeUnit.mon.hp <= 0 ? 'win' : 'loss';
    activeBattle.musicOutcome = outcome;
    if(outcome==='win'&&activeBattle.mode==='trainer')trainerVictory=activeBattle.trainerNpc;
    if(Opening.health(state))Storage.save(state);
    if (activeBattle.mode==='trainer'&&partyWipedOut()&&state.contacts?.nurse_joy) {
      const nurse=state.contacts.nurse_joy;
      Progression.addMessage(state, 'nurse_rest_' + Date.now(), nurse, 'Time for a rest',
        state.opening.nurse?'Your whole team has fainted. I’m nearby! Tap me on the map and choose Heal Party.':'Your whole team has fainted. Use a Revive to get back on your feet, or ask me to meet you.',
        {contact:'nurse_joy',offerHealing:!state.opening.nurse});
      PokeEco.Mail.trimHistory(state,'nurse_joy');
      Storage.save(state);
      syncPokenavUnreadBadge();
    }

    activeBattle.autoMode = false;
    syncAutoBattleButton();
    showEncounterSummary(title, lines, outcome==='loss' && activeBattle.mode==='trainer'?'Return to adventure':'Continue', onContinue || closeBattleCleanly);
    syncActiveMusicContext();
  }

  function showEncounterSummary(title, lines, buttonText, onContinue, fishingPhoto=null) {
    const photo=$('btn-fishing-photo');
    photo.hidden=!fishingPhoto;
    if(fishingPhoto)SoundFx?.primeEffect?.('shutter');
    photo.onclick=fishingPhoto?()=>PokeEco.Adventure.view(fishingPhoto,state,false,true):null;
    continueSummary = onContinue;
    $('btn-battle-summary-ok').textContent = buttonText;
    if ($('battle-summary-title')) $('battle-summary-title').textContent = title;
    if ($('battle-summary-body')) {
      $('battle-summary-body').innerHTML = lines.map(function (ln) {
        const items=Object.values(Data.ITEMS).filter(it=>it.name&&String(ln).includes(it.name));
        const icons=items.filter(it=>!items.some(other=>other!==it&&other.name.includes(it.name)));
        return '<div>'+icons.map(it=>itemIconImg(it.id,24)).join('')+escapeHtml(ln)+'</div>';
      }).join('');
    }
    if(fishingPhoto){
      const size=document.createElement('div');
      size.className='fishing-measurement';
      size.textContent=Data.SPECIES_BY_ID[fishingPhoto.id].name+' · '+fishingPhoto.height.toFixed(2)+' m';
      if(fishingPhoto.record){
        const tag=document.createElement('strong');
        tag.textContent='New record!';
        size.prepend(tag);
      }
      $('battle-summary-body').prepend(size);
      $('battle-summary-body').scrollTop=0;
    }
    showBattleSubmenu('summary');
    syncPhoneBack();
  }

  const impacts = new Map();
  function throwGrade(scale){return Ecology.throwQuality(scale).grade;}
  function impactText(text,target,fish=false){
    const stage=$(fish?'fishing-minigame':'enc-stage');
    const base=fish?document.createElement('div'):$('hit-feedback');
    if(fish)stage.appendChild(base);
    const id = target ? (target === activeBattle?.playerUnit ? 'enc-partner-back' : 'enc-wild-sprite') : '';
    const old = impacts.get(id);
    if (old) old.clear();
    const el = id ? document.createElement('div') : base;
    el.className = 'hit-feedback';
    el.hidden = false;
    const label = document.createElement('span');
    label.textContent = text;
    el.replaceChildren(label);
    if (id) {
      el.setAttribute('role','status');
      stage.appendChild(el);
      const rect = $(id).getBoundingClientRect();
      const bounds = stage.getBoundingClientRect();
      const x = rect.left + rect.width / 2 - bounds.left;
      const y = rect.top + rect.height / 2 - bounds.top;
      el.style.left = x + 'px';
      el.style.width = Math.max(90, 2 * Math.min(x, bounds.width-x) - 8) + 'px';
      el.style.top = Math.max(4, y - el.offsetHeight/2) + 'px';
    } else {
      const circle=$(fish?'cast-ring':'enc-target-outer').getBoundingClientRect();
      const bounds=stage.getBoundingClientRect();
      if(circle.width>0) {
        el.style.left=(circle.left+circle.width/2-bounds.left)+'px';
        el.style.top=Math.max(2,circle.top-bounds.top-el.offsetHeight-4)+'px';
      } else { el.style.left=''; el.style.top=''; }
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) label.animate([
      {transform:'scale(.72)',offset:0},{transform:'scale(1.1)',offset:.08},
      {transform:'scale(1)',offset:.16},{transform:'translateX(0)',opacity:1,offset:.83},
      {transform:'translateX(65px)',opacity:0,offset:1}
    ],{duration:1450,fill:'forwards'});
    const timer = setTimeout(clear,1450);
    function clear() {
      clearTimeout(timer);
      if (id||fish) el.remove(); else el.hidden=true;
      impacts.delete(id);
    }
    impacts.set(id,{clear});
  }
  function setBattleLog(text, target) {
    const feedback=[];
    if (/critical hit/i.test(text)) feedback.push('Critical hit!');
    if (/super effective/i.test(text)) feedback.push('Super effective!');
    if (/not very effective/i.test(text)) feedback.push('Not very effective…');
    if (/doesn.t affect|no effect/i.test(text)) feedback.push('No effect!');
    if (feedback.length) impactText(feedback.join(' '), target);
    $('battle-log').textContent = text;
  }

  function renderLevelProgress(bar,mon){
    const maxed=mon.level>=100;
    bar.max=maxed?1:Ecology.xpForNextLevel(mon.level);
    bar.value=maxed?1:(mon.xp||0);
    bar.title=maxed?'Max level':bar.value+' / '+bar.max+' XP';
    bar.setAttribute('aria-valuetext',bar.title);
  }

  function updateBattleHudDom() {
    if (!activeBattle || activeBattle.presentingMove) return;
    const p = activeBattle.playerUnit;
    const f = activeBattle.foeUnit;
    for(const unit of [p,f]){
      for(const slot of unit.copiedMoves||unit.mon.moves||[]){
        const m=CombatData.MOVES[slot?.id];
        if(!m?.type||!['physical','special'].includes(m.cat))continue;
        SoundFx?.primeEffect?.('attack_'+m.type.toLowerCase()+'_'+m.cat);
        if(m.drainPct)SoundFx?.primeEffect?.('attack_drain');
      }
    }
    for(const u of [p,f])if(u?.mon.speciesId===351){
      const w=PokeEco.Abilities.climate(u);
      u.species=Data.weatherSpecies(351,!PokeEco.Abilities.has(u,'Forecast')||w===''?{}:!u.field?.turns?env:{weather:w==='sun'?'clear':w,time:'day'});
    }
    if (activeEncounter?.speciesId===351) {
      activeEncounter.species=Data.weatherSpecies(351,env);
      if (Missions.observeCastform(state,activeEncounter.species)) {
        Storage.save(state);
        syncPokenavUnreadBadge();
      }
    }
    const exhausted=Combat.actionSlots(p)[0].id==='struggle';
    const fight=$('btn-bat-fight');
    fight.textContent=exhausted?'STRUGGLE':'FIGHT';
    fight.title=exhausted?'No PP left. Struggle costs ¼ of max HP in recoil.':'Choose a move';
    showConditions(f?.mon.status);
    $('enc-wild-center').classList.toggle('knocked-out',f.mon.hp<=0);
    $('enc-partner-observer').classList.toggle('knocked-out',p.mon.hp<=0);
    $('bat-ply-types').innerHTML = TypeIcons.html(p.species.types);

    function paintHpBar(barEl, hp, maxHp) {
      if (!barEl) return;
      const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;
      barEl.style.width = pct.toFixed(1) + '%';
      barEl.classList.toggle('is-mid', pct <= 50 && pct > 20);
      barEl.classList.toggle('is-low', pct <= 20);
    }

    function paintStatus(el, st) {
      if (!el) return;
      if (st) {
        statusIcon(el,st);
        el.className = 'status-badge st-' + st;
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    }

    if (f) {
      const fSp = f.species;
      if ($('enc-hud-name')) setEncounterName((f.mon.shiny ? '★ ' : '') + f.name,activeBattle.mode==='wild'?activeBattle.wildEncounter?.speciesId:null);
      if ($('enc-hud-level')) $('enc-hud-level').textContent = 'Lv.' + f.level;
      if ($('enc-hud-meta')) {
        $('enc-hud-meta').innerHTML = fSp?.types ? TypeIcons.html(fSp.types) : '';
      }
      if ($('bat-foe-hp-wrap')) $('bat-foe-hp-wrap').hidden = false;
      paintHpBar($('bat-foe-hp-bar'), f.mon.hp, f.mon.maxHp);
      paintStatus($('bat-foe-status'), f.mon.status);
      if ($('bat-foe-meta')) {
        $('bat-foe-meta').textContent = f.mon.hp + ' / ' + f.mon.maxHp + ' HP';
      }
      const wildImg = $('enc-wild-sprite');
      const wildCenter = $('enc-wild-center');
      if (wildImg) {
        const foeArt=f.showDitto?Data.SPECIES_BY_ID[132]:f.species;
        const fKey = foeArt.id + '_' + (f.mon.shiny ? '1' : '0') + (foeArt.form || '');
        if (wildCenter && fSp) {
          wildCenter.classList.toggle('is-flying', !!activeEncounter?.airborne || isEncounterFlyingSpecies(foeArt));
          wildImg.classList.toggle('swimming-hover',foeArt.id===339);
        }
        const sprScale = PokeEco.battleMotion.spriteScale(foeArt,f.mon.sizeCode);
        wildImg.style.setProperty('--spr-scale', String(sprScale));
        wildImg.style.transform = 'scale(' + sprScale + ')';
        if (wildImg.dataset.loadedKey !== fKey || !wildImg.src) {
          wildImg.dataset.loadedKey = fKey;
          wildImg.classList.remove('is-loading');
          if ($('enc-sprite-loading')) $('enc-sprite-loading').hidden = true;
          wildImg.onload = function () { drawEncounterPixelShadow(performance.now()); };
          wildImg.onerror = function () { this.onerror = null; this.src = Data.getFallbackSpriteUrl(foeArt.id, !!f.mon.shiny); };
          wildImg.src = Data.getGen5AnimatedUrl(foeArt.id, !!f.mon.shiny, false,foeArt.form);
          wildImg.classList.toggle('waiting-for-sprite',!wildImg.complete);
        }
      }
    }

    if (p) {
      if ($('bat-ply-name')) $('bat-ply-name').textContent = p.name;
      if ($('bat-ply-lv')) $('bat-ply-lv').textContent = 'Lv.' + p.level;
      renderLevelProgress($('bat-ply-xp'),p.mon);
      paintHpBar($('bat-ply-hp-bar'), p.mon.hp, p.mon.maxHp);
      paintStatus($('bat-ply-status'), p.mon.status);
      if ($('bat-ply-hp-text')) $('bat-ply-hp-text').textContent = p.mon.hp + ' / ' + p.mon.maxHp + ' HP';
      const pImg = $('enc-partner-back');
      if (pImg) {
        const playerArt=p.showDitto?Data.SPECIES_BY_ID[132]:p.species;
        pImg.classList.toggle('swimming-hover',playerArt.id===339);
        pImg.style.setProperty('--spr-scale',String(PokeEco.battleMotion.spriteScale(playerArt,p.mon.sizeCode,true)));
        const pKey = playerArt.id + '_' + (p.mon.shiny ? '1' : '0') + (playerArt.form || '');
        if (pImg.dataset.sprKey !== pKey || !pImg.src) {
          pImg.dataset.sprKey = pKey;
          pImg.onerror = function () { this.onerror = null; this.src = Data.getFallbackSpriteUrl(playerArt.id, !!p.mon.shiny); };
          pImg.src = Data.getGen5AnimatedUrl(playerArt.id, !!p.mon.shiny, true,playerArt.form);
          pImg.classList.toggle('waiting-for-sprite',!pImg.complete);
        }
      }
    }
    if (f) alignFeet($('enc-wild-sprite'));
    if (p) alignFeet($('enc-partner-back'));
    PokeEco.battleMotion.update($('enc-wild-sprite'),f?.mon.status);
    PokeEco.battleMotion.update($('enc-partner-back'),p?.mon.status);
  }

  function renderBattleMovesMenu() {
    const grid = $('battle-moves-grid');
    if (!grid || !activeBattle || !activeBattle.playerUnit) return;
    grid.innerHTML = '';
    const moves=Combat.actionSlots(activeBattle.playerUnit);
    moves.forEach(function (slot) {
      const mv = CombatData.MOVES[slot.id] || CombatData.MOVES.tackle;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'battle-move-btn';
      btn.disabled = activeBattle.busy || slot.pp <= 0;
      btn.innerHTML =
        '<strong>' + escapeHtml(mv.name) + '</strong>' +
        '<div class="battle-move-meta"><span>' + (mv.type?TypeIcons.html([mv.type]):'') + (mv.power ? (' · Pwr ' + mv.power) : ' · Status') + '</span><span>PP ' + slot.pp + '/' + slot.maxPp + '</span></div>';
      if(mv.power){
        if(activeBattle.wildEncounter?.lesson&&!grid.querySelector('.lesson-move'))btn.classList.add('lesson-move');
        const effectiveness=Combat.attackEffect(mv.type,activeBattle.foeUnit,activeBattle.playerUnit);
        const label=document.createElement('small');
        label.textContent=effectiveness===0?'No effect':effectiveness>1?'Super effective':effectiveness<1?'Not very effective':'Effective';
        btn.append(label);
      }
      btn.addEventListener('click', function () {
        if (activeBattle && !activeBattle.busy) runBattlePlayerMove(slot);
      });
      grid.appendChild(btn);
    });
  }

  function renderBattleBagMenu() {
    const list = $('battle-bag-list');
    if (!list || !activeBattle) return;
    list.innerHTML = '';

    const heading=document.createElement('h3');heading.textContent='Bag · Medicine';list.append(heading);
    for (const item of Object.values(Data.ITEMS)) {
      const qty = state.bag[item.id];
      if (item.category !== 'medicine' || item.levelUp || !qty) continue;
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='battle-sub-row';
      btn.innerHTML=itemIconImg(item.id,30)+'<strong>'+escapeHtml(item.name)+'</strong> ×'+qty;
      btn.disabled=activeBattle.busy || !state.party.some(m=>Combat.canUseMedicine(m,item,activeBattle.playerUnit));
      btn.onclick=()=>{
        if(!activeBattle || activeBattle.busy) return;
        const grid=document.createElement('div');
        grid.className='battle-targets';
        grid.setAttribute('role','group');
        grid.setAttribute('aria-label','Use '+item.name+' on');
        const prompt=document.createElement('strong');
        prompt.textContent='Use '+item.name+' on…';
        list.replaceChildren(prompt,grid);
        for(const mon of state.party){
          const tile=medicineTile(mon,item,activeBattle.playerUnit);
          tile.onclick=()=>runBattleUseMedicine(item.id,mon);
          grid.appendChild(tile);
        }
        list.scrollTop=0;
      };
      list.appendChild(btn);
    }

    if (list.children.length===1) {
      list.innerHTML = '<div class="help-text">No usable Medicine in your Bag! Buy Potions in Online Mart.</div>';
    }
  }

  function renderBattlePkmnMenu() {
    const list = $('battle-pkmn-list');
    if (!list || !activeBattle) return;
    list.innerHTML = '';
    const between=activeBattle.nextFoe!=null;
    $('btn-bat-pkmn-back').hidden=!!activeBattle.forcedSwitch;
    $('btn-bat-pkmn-back').textContent=between?'Keep battling':'Back';
    const next=between&&activeBattle.foeTeam[activeBattle.nextFoe];
    $('battle-menu-pkmn').querySelector('strong').textContent=next?
      'Next up · '+(next.nickname||Data.SPECIES_BY_ID[next.speciesId].name)+' — Switch?':'Switch Pokémon';

    (state.party || []).forEach(function (mon, idx) {
      Combat.ensureCombatState(mon);
      const isCurrent=idx===activeBattle.playerIdx;
      const btn=partyTile(mon,true);
      const name=document.createElement('strong');
      name.textContent=mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name;
      btn.prepend(name);
      const art=btn.querySelector('img');
      art.onerror=()=>{art.onerror=null;art.src=Data.getFallbackSpriteUrl(mon.speciesId,!!mon.shiny,mon.form)};
      art.src=Data.getGen5AnimatedUrl(mon.speciesId,!!mon.shiny,false,mon.form);
      btn.setAttribute('aria-pressed',String(isCurrent));
      btn.disabled=activeBattle.busy || isCurrent || mon.hp<=0;
      if(mon.status)btn.lastElementChild.append(' ',TypeIcons.status(mon.status));
      btn.addEventListener('click', function () {
        if (activeBattle && !activeBattle.busy) runBattleSwitchPokemon(idx);
      });
      list.appendChild(btn);
    });
  }

  // Imposter resolves immediately for ability order. The renderer shows Ditto
  // until its release has finished, then swaps artwork at maximum brightness.
  function enterImposter(unit,target){
    if(!Combat.imposter(unit,target))return false;
    if(!PokeEco.shortMotion&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      unit.showDitto=true;
    return true;
  }
  function transformOnEntry(b,side,delay){
    const key=side==='player'?'playerUnit':'foeUnit',u=b[key];
    if(!u.showDitto)return delay;
    const img=$(side==='player'?'enc-partner-back':'enc-wild-sprite');
    const mon=u.mon,live=()=>activeBattle===b&&!b.ended&&b[key]===u&&u.mon===mon;
    const preload=new Image();
    preload.src=Data.getGen5AnimatedUrl(u.species.id,!!mon.shiny,side==='player',u.species.form);
    setTimeout(()=>{
      if(!live())return;
      const glow='brightness(0) invert(1) drop-shadow(0 0 7px #eebdff)';
      img.animate([{scale:'1 1'},{scale:'1.22 .75'},{scale:'.72 1.18',filter:glow},
        {scale:'.38 .6',filter:glow},{scale:'1.12 1.06',filter:glow},{scale:'1 1',filter:'none'}],
        {duration:760,easing:'ease-in-out'});
      setTimeout(()=>{
        if(!live())return;
        delete u.showDitto;
        updateBattleHudDom();
        setBattleLog(u.name+' transformed into '+u.species.name+'!');
      },380);
    },delay+180);
    return delay+940;
  }

  function sendBattleMon(b,side,delay=0){
    const img=$(side==='player'?'enc-partner-back':'enc-wild-sprite');
    const unit=side==='player'?b.playerUnit:b.foeUnit;
    const duration=BallFx.send(img,unit.mon.caughtBall||'poke_ball',delay);
    const sound=()=>{
      if(activeBattle===b&&!b.ended)SoundFx?.playEffect('release',.32);
    };
    if(duration)setTimeout(sound,delay+180);
    else if(side==='player'||!delay)sound();
    return transformOnEntry(b,side,duration);
  }

  function entryAbilities(b,entrant){
    const before=[b.playerUnit,b.foeUnit].map(PokeEco.battleMotion.snapshot);
    const messages=PokeEco.Abilities.enter(b,env,entrant);
    b.entryStats=[];
    for(const mark of before)PokeEco.battleMotion.collectStats(mark,mark.unit===b.playerUnit,b.entryStats);
    return messages;
  }
  function afterSendOut(b,done){
    const changes=b.entryStats||[];
    delete b.entryStats;
    PokeEco.battleMotion.playStats(changes,()=>activeBattle===b&&!b.ended,done);
  }
  function finishSendOut(b,duration){
    const ready=()=>{
      if(activeBattle!==b||b.ended)return;
      afterSendOut(b,()=>{
        setTurnBusy(b,false);
        maybeScheduleAutoBattleTurn();
      });
    };
    if(duration||b.entryStats?.length){
      setTurnBusy(b,true);
      setTimeout(ready,duration);
    }else ready();
  }

  function openBattleSession(cfg) {
    PokeEco.moveEffects.warm();
    for(const key of ['up','down','block','shield','frz','par','psn','brn','slp','confusion'])SoundFx?.primeEffect?.(key);
    if (!Combat || !CombatData || !state || !state.started) return;
    const choice = cfg.mode==='wild' ? state.party.findIndex(m=>m.uid===cfg.wildEncounter?.leadUid && m.hp>0) : -1;
    const healthyIdx = choice>=0 ? choice : Combat.getFirstHealthyPartyIndex(state.party);
    if (healthyIdx === -1) {
      showToast('All your Pokémon have fainted! Use a Revive, visit a nurse or rest.', 'partner');
      return;
    }
    const isTrainer = cfg.mode === 'trainer';
    const foeTeam = isTrainer ? cfg.trainerNpc.team : [Combat.createWildBattleMon(cfg.wildEncounter)];
    const foeIdx = foeTeam.findIndex(function (m) { return m.hp > 0; });
    if (foeIdx === -1) return;

    if (partnerSlideOutTimerId) {
      clearTimeout(partnerSlideOutTimerId);
      partnerSlideOutTimerId = null;
    }
    stopPogoRingLoop();
    encounterLocked = false;
    pogoThrowing = false;

    if(cfg.wildEncounter)cfg.wildEncounter.battled=true;
    activeBattle = {
      mode: cfg.mode,
      wildEncounter: cfg.wildEncounter || null,
      trainerNpc: cfg.trainerNpc || null,
      supplies:Combat.leaderSupplies(cfg.trainerNpc?.gym),
      trainerName: isTrainer ? trainerLabel(cfg.trainerNpc) : '',
      foeTeam: foeTeam,
      foeIdx: foeIdx,
      playerIdx: healthyIdx,
      playerUnit: Combat.createBattleUnit(state.party[healthyIdx], true),
      enraged:!!cfg.wildEncounter?.rage,
      foeUnit: Combat.createBattleUnit(foeTeam[foeIdx], false),
      busy: false,
      autoMode: false,
      forcedSwitch: false,
      ended: false,
      xpLines: []
    };
    SoundFx?.prepareMusic(isTrainer?'trainer_win':'wild_win');
    for(const unit of [activeBattle.playerUnit,activeBattle.foeUnit]){
      if(unit.mon.speciesId===351)unit.species=Data.weatherSpecies(351,env);
    }
    const transformed=enterImposter(activeBattle.playerUnit,activeBattle.foeUnit);
    enterImposter(activeBattle.foeUnit,activeBattle.playerUnit);
    const openingEffects=entryAbilities(activeBattle);
    if(isTrainer)syncActiveMusicContext(true);
    $('btn-bat-run').textContent=isTrainer?'FORFEIT':'RUN';
    const encBox = $('encounter-box');
    const wasHidden = !!(encBox && encBox.hidden);
    const stage = $('enc-stage');
    const wildCenter = $('enc-wild-center');
    const pObs = $('enc-partner-observer');

    if ($('enc-berries-drawer')) $('enc-berries-drawer').hidden = true;
    if ($('enc-balls-drawer')) $('enc-balls-drawer').hidden = true;
    if ($('enc-details-drawer')) $('enc-details-drawer').hidden = true;
    if ($('enc-catch-ball-stage')) $('enc-catch-ball-stage').hidden = true;
    if ($('enc-catch-banner')) $('enc-catch-banner').hidden = true;
    if ($('enc-throw-grade')) $('enc-throw-grade').hidden = true;
    if ($('enc-curve-badge')) $('enc-curve-badge').hidden = true;


    if (stage) {
      const bBiome = (cfg.wildEncounter && cfg.wildEncounter.lockedBiome) || env.biome || 'park';
      const bTime = (cfg.wildEncounter && cfg.wildEncounter.lockedTime) || env.time || 'day';
      stage.className = 'enc-stage pogo-stage enc-stage-full '+(activeBattle.enraged?'rage-battle ':'')+'biome-' + bBiome + ' stage-' + bTime;
    }
    if (wildCenter) {
      wildCenter.hidden = false;
      wildCenter.style.transform = '';
      wildCenter.classList.remove('enc-wild-breakout', 'enc-escape-teleport', 'enc-escape-fly', 'enc-escape-dash', 'enc-escape-stretch', 'enc-wild-happy');
    }
    if (pObs) {
      pObs.classList.remove('is-sliding-out');
      pObs.hidden = false;
    }

    $('btn-bat-catch').hidden = isTrainer||cfg.wildEncounter?.rage==='field';
    if ($('battle-top-controls')) $('battle-top-controls').hidden = false;
    if ($('bat-foe-hp-wrap')) $('bat-foe-hp-wrap').hidden = false;
    if ($('bat-ply-hud')) $('bat-ply-hud').hidden = false;
    if ($('enc-battle-deck')) $('enc-battle-deck').setAttribute('aria-hidden', 'false');

    syncAutoBattleButton();
    syncAiHealButton();
    updateBattleHudDom();
    showBattleSubmenu('main');
    setBattleLog(
      isTrainer
        ? (activeBattle.trainerName + ' sent out ' + activeBattle.foeUnit.name + '! Go, ' + activeBattle.playerUnit.name + '!')
        : ('Go, ' + activeBattle.playerUnit.name + '! Wild ' + activeBattle.foeUnit.name + ' stands ready!')
    );

    if(openingEffects.length)setBattleLog(openingEffects.join(' '));
    if(activeBattle.enraged)setBattleLog('Enraged '+activeBattle.foeUnit.name+'! Win the battle to calm it down.');
    if(transformed&&!activeBattle.playerUnit.showDitto)setBattleLog(activeBattle.playerUnit.name+' transformed into '+activeBattle.playerUnit.species.name+'!');
    if (encBox) encBox.hidden = false;
    if(isTrainer){
      encounterScene.enter(cfg.trainerNpc,env.biome,true);
      const delay=encBox.classList.contains('enc-arriving')?620:0;
      finishSendOut(activeBattle,Math.max(sendBattleMon(activeBattle,'foe',delay),sendBattleMon(activeBattle,'player',delay+235)));
    }else if(activeBattle.playerUnit.showDitto||activeBattle.foeUnit.showDitto){
      finishSendOut(activeBattle,Math.max(transformOnEntry(activeBattle,'player',530),transformOnEntry(activeBattle,'foe',530)));
    }else if(activeBattle.entryStats.length)finishSendOut(activeBattle,720);
    alignFeet($('enc-wild-sprite'));
    alignFeet($('enc-partner-back'));
    // Trigger smooth CSS transition: deck slides UP, wild mon shrinks & glides slightly up-right, partner slides in slowly (0.72s)!
    if (stage) {
      if (wasHidden) {
        requestAnimationFrame(function () {
          void stage.offsetWidth;
          stage.classList.add('in-battle-mode');
        });
      } else {
        void stage.offsetWidth;
        stage.classList.add('in-battle-mode');
      }
    }
    syncUniversalBackButton();
  }

  function startWildBattleFromCatch() {
    if(activeEncounter?.calmed||activeBattle)return;
    if (!activeEncounter || !Combat || encounterLocked || pogoThrowing) return;
    const healthyIdx = Combat.getFirstHealthyPartyIndex(state.party);
    if (healthyIdx === -1) {
      showToast('All your Pokémon have fainted! Use a Revive or visit a nurse first.', null, null, { allowInEncounter: true });
      return;
    }
    // Seamless in-place transition inside the single unified #encounter-box stage (zero modal jump!)
    openBattleSession({ mode: 'wild', wildEncounter: activeEncounter });
  }

  function returnFromWildBattleToCatch() {
    if(activeBattle?.wildEncounter?.rage==='field')return;
    if (activeBattle && (activeBattle.busy || activeBattle.ended || activeBattle.forcedSwitch)) return; // Action in progress.
    if (!activeBattle || activeBattle.mode !== 'wild' || !activeBattle.wildEncounter) return;
    const enc = activeBattle.wildEncounter;
    for (const hit of impacts.values()) hit.clear();
    PokeEco.battleMotion.clear();
    BallFx.clear($('enc-partner-back'));
    enc.returnedFromBattle = true;
    enc.leadUid=activeBattle.playerUnit.mon.uid;
    battleBeforeThrow.set(enc,activeBattle);
    if(enc.combatState?.status==='PSN'){
      showToast('Poison takes HP every time it breaks free.',null,null,{allowInEncounter:true});
    }
    activeBattle = null;
    Storage.save(state);

    const stage = $('enc-stage');
    const pObs = $('enc-partner-observer');
    // Remove .in-battle-mode so the 2x2 battle deck smoothly slides BACK DOWN & wild Pokémon glides smoothly back to center!
    if (stage) stage.classList.remove('in-battle-mode','rage-battle');
    if ($('enc-battle-deck')) $('enc-battle-deck').setAttribute('aria-hidden', 'true');
    if ($('battle-top-controls')) $('battle-top-controls').hidden = true;
    if ($('bat-ply-hud')) $('bat-ply-hud').hidden = true;

    if (pObs) {
      pObs.classList.add('is-sliding-out');
      if (partnerSlideOutTimerId) clearTimeout(partnerSlideOutTimerId);
      partnerSlideOutTimerId = setTimeout(function () {
        partnerSlideOutTimerId = null;
        if (!activeBattle && pObs) {
          pObs.hidden = true;
          pObs.classList.remove('is-sliding-out');
        }
      }, 420);
    }

    // Keep weakened HP / status visible on the shared top HUD pill so catch-boost progress is clear!
    const sp = enc.species;
    const sz = enc.size;
    const genderTag = (enc.gender && enc.gender !== 'Genderless') ? (' (' + enc.gender + ')') : '';
    if ($('enc-hud-name')) setEncounterName((enc.shiny ? '★ ' : '') + sp.name + genderTag,sp.id);
    if ($('enc-hud-level')) $('enc-hud-level').textContent = 'Lv.' + enc.level;
    if ($('enc-hud-meta')) {
      const pityHere = (state.speciesPity && state.speciesPity[enc.speciesId]) || 0;
      const comboHere = (state.catchCombo && state.catchCombo.activeSpeciesId === enc.speciesId && state.catchCombo.count > 0) ? state.catchCombo.count : 0;
      $('enc-hud-meta').innerHTML = TypeIcons.html(sp.types);
      $('enc-hud-meta').append(' · ' + sz.code + ' (' + sz.actualHeightM.toFixed(2) + 'm) · ' + enc.nature.name +
        (state.devMode && pityHere > 0 ? (' · Familiarity +' + pityHere + '%') : '') +
        (state.devMode && comboHere > 0 ? (' · Combo ×' + comboHere) : ''));
    }
    showCatchHealth(enc);

    const cb = Combat.computeWildCatchBonus(enc);
    const note = cb.notes.length
      ? ('Returned to Catch Screen! Active battle bonuses: ' + cb.notes.join(' · ') + '!')
      : 'Choose a Berry or throw a Poké Ball!';
    if ($('enc-log')) $('enc-log').textContent = note;

    renderEncounterControls();
    updatePogoBallCircle();
    startPogoRingLoop();
    syncActiveMusicContext();
    syncUniversalBackButton();
  }

  function closeBattleCleanly() {
    for (const hit of impacts.values()) hit.clear();
    PokeEco.battleMotion.clear();
    BallFx.clear($('enc-wild-sprite'));
    BallFx.clear($('enc-partner-back'));
    if (partnerSlideOutTimerId) {
      clearTimeout(partnerSlideOutTimerId);
      partnerSlideOutTimerId = null;
    }
    if(!trainerVictory&&activeBattle?.mode==='wild')delayLeagueMail();
    // A queued visitor waits until the result and any post-battle dialogue close.
    activeBattle = null;
    if ($('enc-stage')) $('enc-stage').classList.remove('in-battle-mode');
    if ($('enc-battle-deck')) $('enc-battle-deck').setAttribute('aria-hidden', 'true');
    if ($('battle-top-controls')) $('battle-top-controls').hidden = true;
    if ($('bat-foe-hp-wrap')) $('bat-foe-hp-wrap').hidden = true;
    if ($('bat-foe-status')) $('bat-foe-status').hidden = true;
    if ($('bat-ply-hud')) $('bat-ply-hud').hidden = true;
    if ($('enc-partner-observer')) {
      $('enc-partner-observer').classList.remove('is-sliding-out');
      $('enc-partner-observer').hidden = true;
    }
    if ($('encounter-box')) $('encounter-box').hidden = true;
    Storage.save(state);
    renderProfileUI();
    if (activeTab === 'storage' || activeTab === 'bag') renderStorage();
    syncUniversalBackButton();
    syncActiveMusicContext();
  }

  function applyBattleXp(mon,xp) {
    const before=mon.level;
    mon.xp=(mon.xp||0)+xp;
    while(mon.level<100&&mon.xp>=Ecology.xpForNextLevel(mon.level)){
      mon.xp-=Ecology.xpForNextLevel(mon.level);
      mon.level++;
    }
    Combat.ensureCombatState(mon);
    if(mon.level>before)Progression.reportLevel(state,mon,before);
    return before;
  }

  function awardCombatVictoryXp(defeatedMon, isTrainer) {
    if (!activeBattle || !activeBattle.playerUnit) return '';
    const unit = activeBattle.playerUnit;
    const awards = Combat.victoryAwards(state.party,unit.mon,defeatedMon,isTrainer,state.battleExpShare !== false);
    const lines = [];
    for (const {mon,xp} of awards) {
      const oldLevel=applyBattleXp(mon,xp);
      if (mon === unit.mon && awards.length===1) lines.push(unit.name + ' gained +' + xp + ' XP!');
      if (mon.level > oldLevel) lines.push((mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name) + ' grew to Lv.' + mon.level + '!');
    }
    if (awards.length && (awards.length>1||awards[0].mon!==unit.mon)) lines.push('Exp. Share · +' + awards[0].xp + ' XP each for ' + awards.length + ' Pokémon.');
    unit.level = unit.mon.level;
    if(!unit.copiedMoves)unit.stats = Combat.calcStats(unit.mon);
    return lines.join(' ');
  }

  function trainerLossLine(b){
    const paid=Combat.settleTrainerLoss(state,b);
    return paid?'You paid ₽'+paid.toLocaleString('en-US')+' to '+b.trainerName+'.':'You didn’t lose any money.';
  }

  function rescueAfterTrainer(b){
    const owner=state;
    const nearby=nearbyContact('nurse_joy');
    const name=state.contacts?.nurse_joy||nearby?.name||state.opening.nurse_joyName||travelerName('nurse_joy');
    const rescue=Opening.rescueTrainer(state,b,name);
    if(!rescue)return;
    Journey.lostMatch(state,b.trainerNpc.gym);
    b.trainerNpc.declined=true;
    b.autoMode=false;
    clearTimeout(b.autoTimer);
    // Commit payment and healing together, even if the app closes during the scene.
    Storage.save(state);
    const screen=document.createElement('dialog');
    screen.id='trainer-rescue';
    screen.setAttribute('aria-label','Emergency healing');
    screen.oncancel=e=>e.preventDefault();
    for(const text of ['Your whole team has fainted!',name+' came to your rescue.',
      'Your team is fully healed.',rescue.paid?'You lost ₽'+rescue.paid.toLocaleString()+'.':'',
      rescue.kit?'You received 5 Potions and 4 Revives.':'']){
      if(!text)continue;
      const line=document.createElement('p');line.textContent=text;screen.append(line);
    }
    const accept=document.createElement('button');
    accept.textContent='Continue';
    accept.className='primary-btn';
    accept.disabled=true;
    screen.append(accept);
    const still=state.reduceMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;
    screen.classList.add('rescue-darkening');
    document.body.append(screen);
    screen.showModal();
    silentRescue=owner;
    b.musicOutcome='loss';
    syncActiveMusicContext();
    const fade=screen.animate([{opacity:0},{opacity:1}],{duration:still?0:2400,easing:'ease-in-out'});
    fade.finished.then(()=>{
      if(owner!==state||activeBattle!==b){if(silentRescue===owner)silentRescue=null;screen.remove();return;}
      closeBattleCleanly();
      if(owner!==state)return;
      screen.classList.remove('rescue-darkening');
      accept.disabled=false;
      accept.focus();
    });
    accept.onclick=async()=>{
      if(accept.disabled)return;
      accept.disabled=true;
      screen.classList.add('rescue-darkening');
      if(!still)await new Promise(done=>setTimeout(done,420));
      if(owner!==state){screen.remove();return;}
      let visitor=null;
      if(map&&walker){
        if(nearby)removeNurseNpc(nearby.id);
        // Place the visitor beside the player in screen space at any bearing.
        const here=map.project([walker.lon,walker.lat]);
        const pt=map.unproject([here.x+(here.x>innerWidth*.65?-52:52),here.y]);
        const nurse={id:'rescue_'+Date.now(),kind:'nurse_joy',name,spriteKey:'nurse',
          lat:pt.lat,lon:pt.lng,helped:true,storySeen:true,lookAtPlayer:true};
        mountVisitor(nurse);
        const marker=pokeCenterMarkers.find(p=>p.data===nurse)?.marker;
        if(marker){
          const el=marker.getElement();el.style.pointerEvents='none';
          paintVisitor(nurse,el.querySelector('canvas'),'nurse');
          updateSpriteDepthSorting();
        }
        visitor=nurse;
      }
      if(!still)await screen.animate([{opacity:1},{opacity:0}],400).finished;
      screen.close();screen.remove();
      if(owner!==state)return;
      requiredDialogue(name,['Take care! Your Pokémon have been healed.'],'Thank you',()=>{
        silentRescue=null;
        if(visitor)departVisitor(visitor.id);
        if(rescue.first)showToast(name+' has been added to your PokéNav.');
        syncActiveMusicContext();
      });
    };
  }

  // A trainer's replacement is a break between turns. Neither side gets
  // an extra attack, and entry abilities see the actual incoming matchup.
  function sendNextTrainerMon(b,index=b.playerIdx){
    if(activeBattle!==b||b.ended||b.nextFoe==null)return;
    const next=b.nextFoe,switching=index!==b.playerIdx;
    if(switching&&!state.party[index]?.hp)return;
    delete b.nextFoe;
    setTurnBusy(b,true);
    showBattleSubmenu('main');
    const delay=switching?BallFx.send($('enc-partner-back'),b.playerUnit.mon.caughtBall||'poke_ball',0,true):0;
    function enter(){
      if(activeBattle!==b||b.ended)return;
      if(switching){
        PokeEco.Abilities.leave(b.playerUnit);
        b.playerIdx=index;b.playerUnit=Combat.createBattleUnit(state.party[index],true);
      }
      b.foeIdx=next;
      b.foeUnit=Combat.createBattleUnit(b.foeTeam[next],false);
      if(switching)enterImposter(b.playerUnit,b.foeUnit);
      if(b.playerUnit.mon.hp>0)enterImposter(b.foeUnit,b.playerUnit);
      const messages=entryAbilities(b,switching?undefined:b.foeUnit);
      setBattleLog([b.trainerName+' sent out '+b.foeUnit.name+'!',switching?'Go, '+b.playerUnit.name+'!':'',...messages].join(' '));
      updateBattleHudDom();
      const duration=Math.max(sendBattleMon(b,'foe')||0,switching?sendBattleMon(b,'player',180)||0:0);
      if(b.playerUnit.mon.hp<=0){
        setTimeout(()=>{if(activeBattle===b)checkBattleOutcomeAfterTurn()},duration);
      }else finishSendOut(b,duration);
    }
    if(delay)setTimeout(enter,delay);else enter();
  }

  function checkBattleOutcomeAfterTurn(extraLogs) {
    if (!activeBattle || activeBattle.ended || activeBattle.nextFoe!=null) return;
    const b = activeBattle;
    if(!(b.mode==='trainer'&&partyWipedOut())&&Opening.health(state))Storage.save(state);
    const p = b.playerUnit;
    const f = b.foeUnit;

    // On a double knockout, a wiped party needs rescue before any victory payout.
    if (f.mon.hp <= 0 && !partyWipedOut()) {
      if(!b.wildEncounter?.lesson){
        if(f.mon.level>p.mon.level)Journey.record(state,'stronger');
        if(b.mode==='wild'||!b.foeTeam.some(m=>m.hp>0)){
          const streak=recent();
          streak.won=(streak.won||0)+1;
          if(streak.won%3===0)streak.wins=Date.now();
          state.stats.battlesWon=(state.stats.battlesWon||0)+1;
          Journey.record(state,'victory',{id:p.mon.speciesId,uid:p.mon.uid,move:b.finishingMove});
        }
        b.finishingMove=null;
      }
      if(!b.wildEncounter?.lesson&&(!b.foeTeam.some(m=>m.hp>0))){
        const find=PokeEco.Abilities.findAfterBattle(p,state);
        if(find)b.xpLines.push(find);
      }
      const xpLine = awardCombatVictoryXp(f.mon, b.mode === 'trainer');
      if (xpLine) b.xpLines.push(xpLine);
      updateBattleHudDom();
      Storage.save(state);

      if (b.mode === 'trainer') {
        const nextFoeIdx = b.foeTeam.findIndex(function (m) { return m.hp > 0; });
        if (nextFoeIdx !== -1) {
          b.switchCooldown = 0;
          b.nextFoe=nextFoeIdx;
          if(!b.autoMode&&p.mon.hp>0&&state.party.some((m,i)=>i!==b.playerIdx&&m?.hp>0)){
            const next=b.foeTeam[nextFoeIdx];
            const name=next.nickname||Data.SPECIES_BY_ID[next.speciesId].name;
            setBattleLog(b.trainerName+' is about to send out '+name+'. Switch '+p.name+'?');
            setTurnBusy(b,false);
            renderBattlePkmnMenu();showBattleSubmenu('pkmn');
            $('battle-top-controls').hidden=true;
          }else if(b.autoMode&&(p.mon.hp<=0||state.allowAiSwitch!==false)){
            const incoming=Combat.createBattleUnit(b.foeTeam[nextFoeIdx],false);
            const slot=Combat.chooseAiSwitch(state.party,p,incoming,p.mon.hp<=0,true);
            sendNextTrainerMon(b,slot>=0?slot:b.playerIdx);
          }else sendNextTrainerMon(b);
          return;
        }

        // Trainer Defeated! Show Loot & XP Summary Screen, then the trainer leaves.
        b.ended = true;
        const {coins,balls:prizeBalls}=Combat.trainerPrize(b.foeTeam);
        const prizeCoins=coins*(b.amuletCoin?2:1);
        state.pokedollars = (state.pokedollars || 0) + prizeCoins;
        state.bag.poke_ball = (state.bag.poke_ball || 0) + prizeBalls;
        if(b.trainerNpc.gym){
          b.trainerNpc.firstBadgeContact=b.trainerNpc.gym.final&&!state.contacts?.[b.trainerNpc.kind];
          b.trainerNpc.gymResult=Journey.win(state,b.trainerNpc.gym);

        }
        if(!b.trainerNpc.gym){
          state.lastDefeatedClass=b.trainerNpc.kind;
          Journey.record(state,'trainer');
        }
        const newContact = b.trainerNpc.gym ? b.trainerNpc.firstBadgeContact : registerTrainer(b.trainerNpc, true);
        b.trainerNpc.newContact = newContact;
        const earnedRod = b.trainerNpc.kind === 'fisherman' && Progression.claimRod(state, 'old_rod');
        if (earnedRod) {
          state.fisherIntroPending = false;
          state.opening.careAt=state.opening.field+30;
          state.walkFriendMeters=0;
          Progression.queueContact(state, 'first_rod', state.contacts.fisherman, 'Your first rod', 'Think you can beat my record? Hook 25 Pokémon and make 15 Great casts or better. Show me 50 species, including 20 Water types, and my Good Rod is yours! The Mart now stocks hooks.', { contact:'fisherman', completed:'old_rod', starts:'good_rod',assignment:'good_rod',attachments:[{item:'old_rod',qty:1},{item:'fishing_lure',qty:5}] });
        }
        for (const msg of state.pendingContacts || []) {
          if (!b.trainerNpc.gym && msg.id!=='first_rod' && msg.extra?.contact === b.trainerNpc.kind) msg.afterFarewell = b.trainerNpc.id;
        }
        Progression.sync(state);
        Storage.save(state);
        setBattleLog('You defeated ' + b.trainerName + '!');

        const npcRef = b.trainerNpc;
        const sumLines = b.xpLines.slice();


        sumLines.push('Prize Money: +₽' + prizeCoins.toLocaleString()+(b.amuletCoin?' · Amulet Coin':''));
        sumLines.push('Loot Earned: +' + prizeBalls + '× Poké Ball');
        showBattleSummaryScreen('Victory vs. ' + b.trainerName + '!', sumLines, function () {
          closeBattleCleanly();
          if (npcRef) trainerFarewell(npcRef, earnedRod);
        });
        return;
      }

      // Wild Pokémon defeated! Award XP AND drop any guarded Poké Ball loot it was protecting!
      b.ended = true;
      Journey.record(state,'wild');Storage.save(state);
      PokeEco.FieldJobs.record(state,'victory');if(b.wildEncounter?.rage)PokeEco.FieldJobs.record(state,'pacify',{job:b.wildEncounter.rage,id:b.wildEncounter.speciesId});
      if(PokeEco.FieldRules.calm(state,b.wildEncounter,Date.now())){
        const enc=b.wildEncounter;
        const marker=mapSpawns.find(s=>s.id===enc.mapSpawnId);
        marker?.marker?.getElement()?.querySelector('.angry-mon')?.classList.remove('angry-mon');
        Storage.save(state);
        savePersistedSpawns();$('enc-stage').classList.remove('rage-battle');updateBattleHudDom();setBattleLog('The red glow faded. '+f.name+' is calm again.');
        showBattleSummaryScreen(f.name+' calmed down!',b.xpLines.concat('You can try to catch it now or let it go.'),()=>{
          b.ended=false;b.forcedSwitch=false;setTurnBusy(b,false);returnFromWildBattleToCatch();
          showToast('The area is calm again. More Pokémon will appear for five minutes!');
        });
        return;
      }
      const sumLinesW = b.xpLines.slice();
      if (b.wildEncounter && b.wildEncounter.guardedLoot) {
        const gl = b.wildEncounter.guardedLoot;
        if (gl.kind === 'coins') {
          state.pokedollars = (state.pokedollars || 0) + gl.coins;
          sumLinesW.push('Guarded Loot Dropped: +₽' + gl.coins.toLocaleString() + '!');
        } else if (gl.item && gl.item.id) {
          state.bag[gl.item.id] = (state.bag[gl.item.id] || 0) + (gl.qty || 1);
          sumLinesW.push('Guarded Loot Dropped: +' + (gl.qty || 1) + '× ' + gl.item.name + '!');
        }
        Storage.save(state);
      }
      setBattleLog('Wild ' + f.name + ' fainted!');
      const mapIdToRemove = b.wildEncounter && b.wildEncounter.mapSpawnId;
      // Let the paint dry away during the victory screen, even if the player
      // leaves the summary open. The same removal on dismissal is idempotent.
      if(b.wildEncounter?.speciesId===235&&mapIdToRemove)removeMapSpawn(mapIdToRemove);
      showBattleSummaryScreen('Wild ' + f.name + ' Defeated!', sumLinesW, function () {
        if (mapIdToRemove) removeMapSpawn(mapIdToRemove);
        activeEncounter = null;
        activeBerry = null;
        closeBattleCleanly();
        markEncounterFinished();
      });
      return;
    }

    if (p.mon.hp <= 0) {
      const nextHealthy = Combat.getFirstHealthyPartyIndex(state.party);
      if (nextHealthy !== -1) {
        b.forcedSwitch = true;
        setTurnBusy(b,false);
        setBattleLog(p.name + ' fainted! Choose your next Pokémon!');
        renderBattlePkmnMenu();
        showBattleSubmenu('pkmn');
        maybeScheduleAutoBattleTurn();
        return;
      }
      b.ended = true;
      recent().won=0;delete recent().wins;
      if(b.mode==='trainer')return rescueAfterTrainer(b);
      const lines=[];
      const rescueCost=Combat.settleTrainerLoss(state,b,true);
      lines.push(rescueCost?'Your team fainted. You lost ₽'+rescueCost.toLocaleString('en-US')+'.':'Your team fainted.');
      lines.push('Nurse Joy is nearby. Tap her on the map to heal your team.');
      Storage.save(state);
      setBattleLog('Your team needs rest.');
      showBattleSummaryScreen('Your Team Needs Rest', lines, function () {

        if(b.wildEncounter?.rage==='field'){activeEncounter=null;activeBerry=null;closeBattleCleanly();markEncounterFinished();return;}
        if(b.mode==='wild' && b.wildEncounter && b.foeUnit.mon.hp>0){
          b.ended=false;setTurnBusy(b,false);b.forcedSwitch=false;
          return returnFromWildBattleToCatch();
        }
        if(b.mode==='wild' && f.mon.hp<=0){
          if(b.wildEncounter?.mapSpawnId)removeMapSpawn(b.wildEncounter.mapSpawnId);
          activeEncounter=null;
          activeBerry=null;
          closeBattleCleanly();
          markEncounterFinished();
          return;
        }
        closeBattleCleanly();

      });
      return;
    }

    setTurnBusy(b,false);
    showBattleSubmenu('main');
    if (extraLogs && extraLogs.length) {
      setBattleLog(extraLogs.join(' '));
    }
    maybeScheduleAutoBattleTurn();
  }

  function finishBattleTurn(p,f){
    const before=[p,f].map(PokeEco.battleMotion.snapshot);
    const logs=Combat.finishTurn(p,f);
    for(const mark of before)PokeEco.battleMotion.feedback(mark,mark.unit===p,false,activeBattle.pendingStats??=[]);
    return logs;
  }

  function performAttack(attacker,defender,move) {
    const fx={};
    if(activeBattle.enraged&&attacker===activeBattle.foeUnit)fx.enraged=true;
    const changes=[attacker,defender].map(PokeEco.battleMotion.snapshot);
    const beforeHit=defender.mon.hp,oldStatus=defender.mon.status;
    const logs=Combat.executeSingleAction(attacker,defender,move,fx);
    if(fx.roar){
      const b=activeBattle,player=defender===b.playerUnit,team=player?state.party:b.foeTeam;
      const options=team.map((m,i)=>m?.hp>0&&m!==defender.mon?i:-1).filter(i=>i>=0);
      if(!options.length)logs.push('But there was no one to switch in!');
      else{
        PokeEco.Abilities.leave(defender);
        const idx=options[Math.floor(Math.random()*options.length)];
        if(player)b.playerIdx=idx;else b.foeIdx=idx;
        const replacement=Combat.createBattleUnit(team[idx],player);
        for(const k of ['showDitto','copiedMoves','borrowedAbility','unburden','disabled','confusion','loaf','infatuated','usedBerry','flash','screen','protean','flinch','disableTurns'])delete defender[k];
        Object.assign(defender,replacement);
        enterImposter(defender,attacker);
        logs.push(defender.name+' came out!',...PokeEco.Abilities.enter(b,env,defender));
        sendBattleMon(b,player?'player':'foe');
      }
    }
    if(defender===activeBattle.playerUnit && defender.mon.hp<beforeHit && fx.effect>0 && fx.effect<1)
      Journey.record(state,'resist');
    if(attacker===activeBattle.playerUnit&&!activeBattle.wildEncounter?.lesson){
      if(!oldStatus&&defender.mon.status&&!activeBattle.statusCredit){activeBattle.statusCredit=true;Journey.record(state,'status');}
      if(defender.mon.hp<beforeHit){
        const type=CombatData.MOVES[move?.id]?.type;
        Journey.record(state,'hit',{move:type});
        if(fx.effect>1)Journey.record(state,'effective');
        if(defender.mon.hp<=0)activeBattle.finishingMove=type;
      }
    }
    for(const mark of changes){
      if(PokeEco.battleMotion.feedback(mark,mark.unit===activeBattle.playerUnit,fx.drain&&mark.unit===attacker,activeBattle.pendingStats??=[]))fx.hasFeedback=true;
    }
    if(fx.category||fx.stoppedBy)activeBattle.pendingImpact=PokeEco.battleMotion.attack(attacker===activeBattle.playerUnit,fx);
    return logs;
  }

  // Combat has already calculated the result. Keep the previous HP, status
  // and both sprites on screen until the last frame of the move is gone.
  function presentBattleAction(b,logs,target,minimum,next){
    const impact=b.pendingImpact;delete b.pendingImpact;
    const stats=b.pendingStats||[];delete b.pendingStats;
    const valid=()=>activeBattle===b&&!b.ended;
    // A pure stat move has no damaging strike to wait for.
    if(!impact&&stats.length&&!PokeEco.moveEffects.remaining(0)){
      setBattleLog(logs.join(' '),target);
      updateBattleHudDom();
      return PokeEco.battleMotion.playStats(stats,valid,next);
    }
    b.presentingMove=true;
    $('battle-log').textContent=logs.find(line=>line.includes(' used '))||'';
    PokeEco.moveEffects.afterEffects(minimum,()=>{
      if(activeBattle!==b||b.ended)return;
      b.presentingMove=false;
      PokeEco.battleMotion.impactThenStats(impact,stats,valid,()=>{
        if(stats.length)next();
      });
      setBattleLog(logs.join(' '),target);
      updateBattleHudDom();
      if(stats.length)return;
      const fainted=b.playerUnit.mon.hp<=0||b.foeUnit.mon.hp<=0;
      // Allow the 260 ms faint animation to finish before a switch or summary.
      const quick=PokeEco.shortMotion||matchMedia('(prefers-reduced-motion: reduce)').matches;
      const delay=quick?0:fainted?280:impact?200:0;
      setTimeout(()=>{if(activeBattle===b&&!b.ended)next()},delay);
    });
  }

  function finishWithAttack(b,attacker,defender,move){
    const logs=performAttack(attacker,defender,move);
    logs.push(...finishBattleTurn(b.playerUnit,b.foeUnit));
    Storage.save(state);
    presentBattleAction(b,logs,defender,420,checkBattleOutcomeAfterTurn);
  }

  function leaderHeals(b,moveSlot){
    if(b.mode!=='trainer'||!b.supplies)return false;
    const f=b.foeUnit,p=b.playerUnit,med=Combat.chooseAiHealingItem(f.mon,b.supplies);
    if(!med)return false;
    const before=PokeEco.battleMotion.snapshot(f),item=Data.ITEMS[med];
    if(!Combat.useMedicine(f.mon,item,b.supplies,f))return false;
    SoundFx?.playEffect('medicine',.46);
    PokeEco.battleMotion.feedback(before,false);
    presentBattleAction(b,[b.trainerName+' used '+item.name+' on '+f.name+'!'],f,600,()=>{
      if(moveSlot)return finishWithAttack(b,p,f,moveSlot);
      const logs=finishBattleTurn(p,f);
      Storage.save(state);
      if(logs.length||b.pendingStats?.length)presentBattleAction(b,logs,f,300,checkBattleOutcomeAfterTurn);
      else checkBattleOutcomeAfterTurn();
    });
    return true;
  }

  function runBattlePlayerMove(moveSlot) {
    if (!activeBattle || activeBattle.busy || activeBattle.ended || activeBattle.nextFoe!=null) return;
    const b = activeBattle;
    setTurnBusy(b,true);
    if (b.switchCooldown) b.switchCooldown--;
    showBattleSubmenu('main');

    const p = b.playerUnit;
    const f = b.foeUnit;
    if(b.wildEncounter?.lesson){
      const move=CombatData.MOVES[moveSlot.id]||CombatData.MOVES.tackle;
      if(moveSlot.pp>0)moveSlot.pp--;
      f.mon.hp=2;
      state.opening.hit=true;
      b.pendingImpact=PokeEco.battleMotion.attack(true,{type:move.type,category:move.cat||'physical',effect:1});
      Storage.save(state);
      presentBattleAction(b,[p.name+' used '+move.name+'!','A critical hit!'],f,460,()=>setTurnBusy(b,false));
      return;
    }
    if (p.mon.speciesId===351 || f.mon.speciesId===351) updateBattleHudDom();
    if(leaderHeals(b,moveSlot))return;
    const foeMove = Combat.chooseAiMove(f, p);
    const pMv = CombatData.MOVES[moveSlot.id] || CombatData.MOVES.tackle;
    const fMv = CombatData.MOVES[foeMove.id] || CombatData.MOVES.tackle;
    const pPri = PokeEco.Abilities.priority(p,pMv);
    const fPri = PokeEco.Abilities.priority(f,fMv);
    const playerFirst = pPri !== fPri ? (pPri > fPri) : (Combat.getEffectiveSpeed(p) >= Combat.getEffectiveSpeed(f));

    const first = playerFirst ? { a: p, d: f, m: moveSlot } : { a: f, d: p, m: foeMove };
    const second = playerFirst ? { a: f, d: p, m: foeMove } : { a: p, d: f, m: moveSlot };

    const logs1 = performAttack(first.a, first.d, first.m);
    presentBattleAction(b,logs1,first.d,580,()=>{
      if(p.mon.hp<=0||f.mon.hp<=0)return checkBattleOutcomeAfterTurn();
      finishWithAttack(b,second.a,second.d,second.m);
    });
  }

  function runBattleUseMedicine(medId, target) {
    if (!activeBattle || activeBattle.busy || activeBattle.ended || activeBattle.nextFoe!=null) return;
    const it = Data.ITEMS[medId];
    const b = activeBattle;
    const p = b.playerUnit;
    const f = b.foeUnit;
    const mon = target || p.mon;
    const previousHp=mon.hp;
    const mark=PokeEco.battleMotion.snapshot(p);
    if (b.forcedSwitch || !state.party.includes(mon) || !Combat.useMedicine(mon, it, state.bag,p)) return;
    SoundFx?.playEffect(it.id==='revive'?'revive':'medicine',.52);
    setTurnBusy(b,true);
    updateBattleHudDom();
    if(mon===p.mon)PokeEco.battleMotion.feedback(mark,true);
    if(mon===p.mon && mon.hp>previousHp&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      $('bat-ply-hp-bar').animate([{width:100*previousHp/mon.maxHp+'%'},{width:100*mon.hp/mon.maxHp+'%'}],{duration:480,easing:'ease-out'});
    showBattleSubmenu('main');
    setBattleLog('Used ' + it.name + ' on ' + (mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name) + '!');
    Storage.save(state);

    PokeEco.moveEffects.afterEffects(580,()=>{
      if (activeBattle!==b || b.ended) return;
      if (p.mon.speciesId===351 || f.mon.speciesId===351) updateBattleHudDom();
      if(leaderHeals(b))return;
      const foeMove = Combat.chooseAiMove(f, p);
      finishWithAttack(b,f,p,foeMove);
    });
  }

  function runBattleSwitchPokemon(newIdx) {
    if (!activeBattle || activeBattle.busy || activeBattle.ended) return;
    if(!state.party[newIdx]||state.party[newIdx].hp<=0||newIdx===activeBattle.playerIdx)return;
    const b = activeBattle;
    if(b.nextFoe!=null)return sendNextTrainerMon(b,newIdx);
    const wasForced = b.forcedSwitch;
    if(!wasForced&&PokeEco.Abilities.trapped(b.playerUnit,b.foeUnit)){
      b.autoMode=false;showBattleSubmenu('main');setBattleLog('Your Pokémon can’t switch while trapped.');return;
    }
    b.forcedSwitch = false;
    setTurnBusy(b,true);
    b.switchCooldown = 2;
    showBattleSubmenu('main');
    const recall=wasForced?0:BallFx.send($('enc-partner-back'),b.playerUnit.mon.caughtBall||'poke_ball',0,true);
    if(recall){
      SoundFx?.playEffect('ball_catch',.36);
      setBattleLog('Come back, '+b.playerUnit.name+'!');
      setTimeout(choose,recall);
    }else choose();

    function choose(){
      if(activeBattle!==b||b.ended)return;
      if(!wasForced)PokeEco.Abilities.leave(b.playerUnit);
      b.playerIdx=newIdx;
      b.playerUnit=Combat.createBattleUnit(state.party[newIdx],true);
      const copied=enterImposter(b.playerUnit,b.foeUnit);
      if(wasForced)enterImposter(b.foeUnit,b.playerUnit);
      entryAbilities(b,b.playerUnit);
      updateBattleHudDom();
      setBattleLog(copied&&!b.playerUnit.showDitto?b.playerUnit.name+' transformed into '+b.playerUnit.species.name+'!':'Go, '+b.playerUnit.name+'!');
      const duration=sendBattleMon(b,'player');
      if(wasForced)return finishSendOut(b,Math.max(duration,transformOnEntry(b,'foe',duration)));
      if(b.entryStats?.length)setTimeout(()=>afterSendOut(b,respond),duration);
      else if(copied&&duration>580)setTimeout(respond,duration-580);
      else respond();
    }

    function respond(){
      setTimeout(function () {
        if (activeBattle!==b || b.ended) return;
        const p = b.playerUnit;
        const f = b.foeUnit;
        if (p.mon.speciesId===351 || f.mon.speciesId===351) updateBattleHudDom();
        if(leaderHeals(b))return;
        const foeMove = Combat.chooseAiMove(f, p);
        finishWithAttack(b,f,p,foeMove);
      }, 580);
    }
  }

  function bindBattleAndTrainerEvents() {
    if ($('btn-enc-switch-battle')) {
      $('btn-enc-switch-battle').addEventListener('click', startWildBattleFromCatch);
    }
    if ($('btn-bat-fight')) {
      $('btn-bat-fight').addEventListener('click', function () {
        if (!activeBattle || activeBattle.busy || activeBattle.ended || activeBattle.forcedSwitch) return;
        const first=Combat.actionSlots(activeBattle.playerUnit)[0];
        if(first.id==='struggle')return runBattlePlayerMove(first);
        renderBattleMovesMenu();
        showBattleSubmenu('moves');
      });
    }
    $('btn-bat-catch').addEventListener('click', returnFromWildBattleToCatch);
    if ($('btn-bat-bag')) {
      $('btn-bat-bag').addEventListener('click', function () {
        if (!activeBattle || activeBattle.busy) return;
        renderBattleBagMenu();
        showBattleSubmenu('bag');
      });
    }
    if ($('btn-bat-pkmn')) {
      $('btn-bat-pkmn').addEventListener('click', function () {
        if (!activeBattle || activeBattle.busy) return;
        renderBattlePkmnMenu();
        showBattleSubmenu('pkmn');
      });
    }
    if ($('btn-bat-run')) {
      $('btn-bat-run').addEventListener('click', async function () {
        const b=activeBattle;
        if (!b || b.busy || b.ended || b.forcedSwitch) return;
        if(b.mode==='wild'&&b.playerUnit.item!=='smoke_ball'&&!PokeEco.Abilities.has(b.playerUnit,'Run Away')&&PokeEco.Abilities.trapped(b.playerUnit,b.foeUnit))return setBattleLog('You’re trapped! Switch to capture or finish the battle.');
        if (b.mode === 'trainer') {
          setTurnBusy(b,true);
          clearTimeout(b.autoTimer);
          const cost=Combat.trainerPenalty(state,b);
          const confirmed=await askGame('Forfeit against '+b.trainerName+'? '+
            (cost?'You’ll pay ₽'+cost.toLocaleString('en-US')+'. ':'There’s no fee. ')+
            'Your team will keep its current HP.',undefined,'forfeit');
          if(activeBattle!==b || b.ended)return;
          if(!confirmed){
            setTurnBusy(b,false);
            maybeScheduleAutoBattleTurn();
            return;
          }
          b.ended=true;
          b.trainerNpc.declined=true;
          const receipt=trainerLossLine(b);
          Storage.save(state);
          recent().won=0;delete recent().wins;
          showBattleSummaryScreen('Battle forfeited',[receipt]);
          return;
        }
        // Wild battle escape -> wild Pokémon bolts away on map!
        const wEnc = activeBattle.wildEncounter;
        const wName = wEnc ? wEnc.species.name : 'Pokémon';
        if (wEnc && wEnc.mapSpawnId) {
          const fledS = mapSpawns.find(function (s) { return s && s.id === wEnc.mapSpawnId; });
          if (fledS && walker) {
            const nowF = Date.now();
            const cosF = Math.max(0.2, Math.cos((walker.lat * Math.PI) / 180));
            fledS.headingRad = Math.atan2((fledS.lon - walker.lon) * cosF, fledS.lat - walker.lat);
            fledS.moveState = 'fleeing';
            fledS.animStartedAt = nowF;
            fledS.alertUntil = nowF + 2400;
            fledS.phaseUntil = nowF + 16000;
            fledS.cooldownUntil = nowF + 20000;
          }
        }
        activeEncounter = null;
        activeBerry = null;
        closeBattleCleanly();
        markEncounterFinished();
        showToast('Got away safely! Wild ' + wName + ' is running away.');
      });
    }
    if ($('btn-battle-auto')) {
      $('btn-battle-auto').addEventListener('click', async function () {
        if (!activeBattle || activeBattle.ended) return;
        const turningOn = !activeBattle.autoMode;
        // Healing stays opt-in. Both switches are directly accessible.
        activeBattle.autoMode = turningOn;
        syncAutoBattleButton();
        if (activeBattle.autoMode && !activeBattle.busy) {
          maybeScheduleAutoBattleTurn();
        }
      });
    }
    if ($('btn-battle-ai-heal')) {
      $('btn-battle-ai-heal').addEventListener('click', function () {
        if (!state) return;
        state.autoBattleAllowHealing = !(state.autoBattleAllowHealing === true);
        Storage.save(state);
        syncAiHealButton();
        if (activeBattle && !activeBattle.ended) {
          setBattleLog(state.autoBattleAllowHealing?'Auto Battle can use medicine from your Bag.':'Auto Battle will save your medicine.');
        }
      });
    }
    if ($('btn-battle-summary-ok')) {
      $('btn-battle-summary-ok').addEventListener('click', function () {
        const finish = continueSummary;
        continueSummary = null;
        if (finish) finish();
      });
    }
    document.querySelectorAll('[data-bat-back="1"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (activeBattle && activeBattle.forcedSwitch) return;
        if (activeBattle?.nextFoe!=null)return sendNextTrainerMon(activeBattle);
        if (!$('battle-menu-bag').hidden && $('battle-bag-list').querySelector('.battle-targets')) return renderBattleBagMenu();
        showBattleSubmenu('main');
      });
    });
  }

  global.addEventListener('DOMContentLoaded', init);
})(window);
