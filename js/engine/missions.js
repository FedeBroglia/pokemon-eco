/* ==========================================================================
 * Pokémon Eco — Phase 6.2: Missions & Field Tasks Infrastructure
 * Clean modular schema, progress hooks, and reward lifecycle.
 * Ready for future Mission & Task definitions from Professor Oak & NPCs!
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  // Mission definitions registry (populated when mission packs are authored)
  const REGISTRY = {};
  const REGISTRY_ORDER = [];

  function ensureMissionState(state) {
    if (!state) return { active: [], completed: [], available: [] };
    if (!state.missions || typeof state.missions !== 'object') {
      state.missions = { active: [], completed: [], available: [] };
    }
    if (!Array.isArray(state.missions.active)) state.missions.active = [];
    if (!Array.isArray(state.missions.completed)) state.missions.completed = [];
    if (!Array.isArray(state.missions.available)) state.missions.available = [];
    return state.missions;
  }

  /**
   * Register a mission definition into the engine.
   * Schema:
   * {
   *   id: string,
   *   title: string,
   *   giver: string,
   *   summary: string,
   *   steps: [{ id: string, label: string, eventType: string, filter?: object, target: number }],
   *   reward?: { pokedollars?: number, items?: { [itemId]: qty }, encounterSpeciesId?: number }
   * }
   */
  function registerMission(def) {
    if (!def || !def.id) return false;
    if (!REGISTRY[def.id]) REGISTRY_ORDER.push(def.id);
    REGISTRY[def.id] = Object.assign({
      giver: 'Professor Oak',
      summary: '',
      steps: [],
      reward: null
    }, def);
    return true;
  }

  function getDefinition(missionId) {
    return REGISTRY[missionId] || null;
  }

  function listDefinitions() {
    return REGISTRY_ORDER.map(function (id) { return REGISTRY[id]; });
  }

  function unlockMission(state, missionId) {
    const def = REGISTRY[missionId];
    if (!def || !state) return false;
    const ms = ensureMissionState(state);
    if (ms.completed.indexOf(missionId) !== -1) return false;
    if (ms.active.some(function (m) { return m.id === missionId; })) return false;
    if (ms.available.indexOf(missionId) === -1) {
      ms.available.push(missionId);
      return true;
    }
    return false;
  }

  function startMission(state, missionId) {
    const def = REGISTRY[missionId];
    if (!def || !state) return null;
    const ms = ensureMissionState(state);
    if (ms.completed.indexOf(missionId) !== -1) return null;
    const existing = ms.active.find(function (m) { return m.id === missionId; });
    if (existing) return existing;

    const avIdx = ms.available.indexOf(missionId);
    if (avIdx !== -1) ms.available.splice(avIdx, 1);

    const progress = {};
    (def.steps || []).forEach(function (st) {
      progress[st.id] = 0;
    });
    const inst = {
      id: def.id,
      startedAt: Date.now(),
      ...(def.sequential ? {stage:0} : {}),
      progress: progress
    };
    ms.active.push(inst);
    return inst;
  }

  function matchesFilter(filter, payload) {
    if (!filter || typeof filter !== 'object') return true;
    const p = payload || {};
    const keys = Object.keys(filter);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const expected = filter[k];
      const actual = p[k];
      if (Array.isArray(expected)) {
        if (Array.isArray(actual)) {
          const hit = expected.some(function (v) { return actual.indexOf(v) !== -1; });
          if (!hit) return false;
        } else if (expected.indexOf(actual) === -1) {
          return false;
        }
      } else if (Array.isArray(actual)) {
        if (actual.indexOf(expected) === -1) return false;
      } else if (actual !== expected) {
        return false;
      }
    }
    return true;
  }

  function stageOf(inst) {
    const def = REGISTRY[inst?.id];
    if (!def?.sequential) return null;
    // Older surveys advanced automatically. Retain every completed objective.
    if (!Number.isInteger(inst.stage)) {
      const first = def.steps.findIndex(s=>(inst.progress[s.id] || 0)<s.target);
      inst.stage = first < 0 ? def.steps.length-1 : first;
    }
    const step = def.steps[inst.stage];
    return { step, index:inst.stage, done:(inst.progress[step.id]||0)>=step.target, last:inst.stage===def.steps.length-1 };
  }

  function advanceStage(state,id,index) {
    const inst = ensureMissionState(state).active.find(m=>m.id===id);
    const current = stageOf(inst);
    if (!current?.done || current.index !== index || current.last) return false;
    inst.stage++;
    return true;
  }

  function isMissionComplete(inst) {
    if (!inst) return false;
    const def = REGISTRY[inst.id];
    if (!def || !Array.isArray(def.steps) || !def.steps.length) return false;
    return def.steps.every(function (st) {
      return ((inst.progress && inst.progress[st.id]) || 0) >= (st.target || 1);
    });
  }

  /**
   * Record a gameplay event ('catch', 'walk', 'biome', 'field_move', 'npc', 'evolve', etc.)
   * and advance any matching active mission steps. Returns array of newly completed mission IDs.
   */
  function recordEvent(state, eventType, payload) {
    if (!state || !eventType) return [];
    const ms = ensureMissionState(state);
    if (!ms.active.length) return [];
    const amount = (payload && typeof payload.amount === 'number') ? payload.amount : 1;
    const newlyCompleted = [];

    ms.active.forEach(function (inst) {
      const def = REGISTRY[inst.id];
      if (!def || !Array.isArray(def.steps)) return;
      const wasComplete = isMissionComplete(inst);
      if (!inst.progress) inst.progress = {};
      const current = stageOf(inst)?.step;
      def.steps.forEach(function (st) {
        if (current && current !== st) return;
        if (st.eventType !== eventType) return;
        const cur = inst.progress[st.id] || 0;
        const target = st.target || 1;
        if (cur >= target) return;
        if (matchesFilter(st.filter, payload)) {
          inst.progress[st.id] = Math.min(target, cur + amount);
        }
      });
      if (current && stageOf(inst).done && inst.notifiedStage !== inst.stage) {
        inst.notifiedStage = inst.stage;
        global.PokeEco.Progression.addMessage(state, inst.id+'_stage_'+inst.stage, def.giver, def.title,
          'Stage ' + (inst.stage+1) + ' complete! ' + current.report, { missionId:inst.id, stage:inst.stage });
      }
      if (!wasComplete && isMissionComplete(inst)) {
        newlyCompleted.push(inst.id);
      }
    });

    return newlyCompleted;
  }

  function claimMissionReward(state, missionId) {
    if (!state) return null;
    const ms = ensureMissionState(state);
    const idx = ms.active.findIndex(function (m) { return m.id === missionId; });
    if (idx === -1) return null;
    const inst = ms.active[idx];
    const def = REGISTRY[missionId];
    if (!def || !isMissionComplete(inst)) return null;

    ms.active.splice(idx, 1);
    if (ms.completed.indexOf(missionId) === -1) ms.completed.push(missionId);

    const reward = def.reward || {};
    if (reward.pokedollars) {
      state.pokedollars = (state.pokedollars || 0) + reward.pokedollars;
    }
    if (reward.items && typeof reward.items === 'object') {
      if (!state.bag) state.bag = {};
      Object.keys(reward.items).forEach(function (itemId) {
        state.bag[itemId] = (state.bag[itemId] || 0) + (reward.items[itemId] || 0);
      });
    }
    return {
      missionId: missionId,
      title: def.title,
      reward: reward
    };
  }

  function getOverview(state) {
    const ms = ensureMissionState(state);
    return {
      active: ms.active.map(function (inst) {
        const def = REGISTRY[inst.id] || null;
        return {
          inst: inst,
          def: def,
          readyToClaim: isMissionComplete(inst)
        };
      }).filter(function (x) { return !!x.def; }),
      available: ms.available.map(function (id) { return REGISTRY[id]; }).filter(Boolean),
      completedCount: ms.completed.length,
      registeredCount: REGISTRY_ORDER.length
    };
  }

  const sleepStudy = 'sleep_study';
  registerMission({
    id:sleepStudy, title:'The Sound of Sleep', giver:'Professor Oak',
    summary:'What could wake a sleeping Snorlax?',
    sequential:true,
    steps:[
      {id:'research', label:'Catch a Jigglypuff, Pidgey, Spearow or Doduo', eventType:'catch', filter:{vocal:true}, target:1,
        story:'A song can lull a Pokémon to sleep. Could a different sound wake one? Let’s listen to a few calls.',
        report:'Wonderful work! There’s a rhythm to those calls. I have an idea for our next observation.'},
      {id:'night', label:'Catch three Pokémon at night', eventType:'catch', filter:{night:true}, target:3,
        story:'The world sounds different after dark. Let’s see which Pokémon are awake to hear it.',
        report:'Excellent! Your notes helped me pick out a tune that carries through the quiet.'},
      {id:'sleep', label:'Catch two Pokémon while asleep', eventType:'catch', filter:{asleep:true}, target:2,
        story:'Let’s study how deeply Pokémon sleep. Look for zZz on the map, or try a sleep move before you catch one.',
        report:'That’s it! I think I’ve found a melody that might wake our friend. Come see what I made.'}
    ],
    reward:{items:{poke_flute:1}}
  });
  function recordWildCatch(state, enc, sp, env, shiny) {
    recordEvent(state,'catch',{speciesId:sp.id, types:sp.types, biome:env.biome, shiny:!!shiny,
      vocal:[39,16,21,84].includes(sp.id), night:env.time === 'night',
      asleep:enc.combatState ? enc.combatState.status === 'SLP' : enc.wildBehavior === 'sleeping'});
  }

  PokeEco.Missions = {
    sleepStudy, recordWildCatch, stageOf, advanceStage,
    ensureMissionState: ensureMissionState,
    registerMission: registerMission,
    getDefinition: getDefinition,
    listDefinitions: listDefinitions,
    unlockMission: unlockMission,
    startMission: startMission,
    recordEvent: recordEvent,
    isMissionComplete: isMissionComplete,
    claimMissionReward: claimMissionReward,
    getOverview: getOverview
  };
})(window);
