/* ==========================================================================
 * Pokémon Eco — Universal Player Distance Service
 * Centralizes walking distance from every source (live_gps, idle_hike,
 * idle_autocatch, health_connect, joystick) and notifies feature subscribers
 * (Egg Hatching Acceleration, Partner Friendship, Pickups, Medals, Daycare).
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});
  const subscribers = [];

  function ensureDistanceState(state) {
    if (!state) return null;
    const today = PokeEco.Storage ? PokeEco.Storage.getTodayKey() : new Date().toISOString().slice(0, 10);
    if (!state.distance || typeof state.distance !== 'object') {
      state.distance = {
        totalDistanceMeters: (state.stats && state.stats.distanceMeters) || 0,
        dailyDistanceMeters: 0,
        dailyDate: today,
        eggDistanceRemainderMeters: 0
      };
    }
    if (state.distance.dailyDate !== today) {
      state.distance.dailyDate = today;
      state.distance.dailyDistanceMeters = 0;
    }
    if (typeof state.distance.totalDistanceMeters !== 'number') state.distance.totalDistanceMeters = 0;
    if (typeof state.distance.dailyDistanceMeters !== 'number') state.distance.dailyDistanceMeters = 0;
    if (typeof state.distance.eggDistanceRemainderMeters !== 'number') state.distance.eggDistanceRemainderMeters = 0;
    if (!Array.isArray(state.eggs)) state.eggs = [];
    return state.distance;
  }

  function subscribe(fn) {
    if (typeof fn === 'function' && subscribers.indexOf(fn) === -1) {
      subscribers.push(fn);
    }
    return function unsubscribe() {
      const idx = subscribers.indexOf(fn);
      if (idx !== -1) subscribers.splice(idx, 1);
    };
  }

  /**
   * Record walked distance from any source and trigger all automatic subscribers.
   * @param {object} state - Persistent player save object
   * @param {number} meters - Walked distance in meters
   * @param {'live_gps'|'idle_hike'|'idle_autocatch'|'health_connect'|'joystick'} source
   */
  function recordDistanceWalked(state, meters, source, speedMs) {
    const distM = Number(meters);
    if (!state || !distM || distM <= 0 || !Number.isFinite(distM)) {
      return { addedMeters: 0, eggMinutesReduced: 0 };
    }
    const d = ensureDistanceState(state);
    d.totalDistanceMeters = +(d.totalDistanceMeters + distM).toFixed(2);
    d.dailyDistanceMeters = +(d.dailyDistanceMeters + distM).toFixed(2);
    if (state.stats) {
      state.stats.distanceMeters = +(d.totalDistanceMeters).toFixed(1);
    }

    // Egg Hatching Acceleration: every full 100m walked subtracts 5 minutes (300,000 ms) from every active Egg's hatchAt!
    const totalRem = d.eggDistanceRemainderMeters + distM;
    const hundredMeterBlocks = Math.floor(totalRem / 100);
    const eggMinutesReduced = hundredMeterBlocks * 5;
    d.eggDistanceRemainderMeters = +(totalRem % 100).toFixed(2);

    if (eggMinutesReduced > 0 && Array.isArray(state.eggs) && state.eggs.length > 0) {
      const deltaMs = eggMinutesReduced * 60000;
      state.eggs.forEach(function (egg) {
        if (!egg || egg.hatched) return;
        if (typeof egg.hatchAt === 'number') {
          egg.hatchAt = Math.max(Date.now(), egg.hatchAt - deltaMs);
        }
        egg.bonusMinutesReduced = (egg.bonusMinutesReduced || 0) + eggMinutesReduced;
      });
    }

    // Trail distances already passed the checkpoint speed and drift filters.
    // Count only once, at settlement. Estimated idle loops are not GPS walks.
    const live=['live_gps','joystick'].includes(source) && !state.activeIdleSession?.trailId &&
      Number.isFinite(speedMs) && speedMs>=0 && speedMs<4.17;
    const hike=state.activeIdleSession?.walk;
    if(live&&source==='live_gps')PokeEco.Nursery?.walk(state,distM);
    if(live)PokeEco.Journey?.record(state,'walk',{amount:distM});
    if(source==='idle_trail_hike'&&hike?.phase==='pending'&&hike.id&&d.lastLeagueTrail!==hike.id){
      d.lastLeagueTrail=hike.id;
      PokeEco.Nursery?.walk(state,Math.min(distM,hike.meters));
      PokeEco.Journey?.record(state,'walk',{amount:Math.min(distM,hike.meters)});
    }

    const payload = {
      addedMeters: distM,
      source: source || 'live_gps',
      eggMinutesReduced: eggMinutesReduced,
      totalDistanceMeters: d.totalDistanceMeters,
      dailyDistanceMeters: d.dailyDistanceMeters
    };

    for (let i = 0; i < subscribers.length; i++) {
      try {
        subscribers[i](payload, state);
      } catch (e) { /* isolate subscriber errors */ }
    }
    return payload;
  }

  PokeEco.DistanceService = {
    ensureDistanceState: ensureDistanceState,
    recordDistanceWalked: recordDistanceWalked,
    subscribe: subscribe
  };
})(window);
