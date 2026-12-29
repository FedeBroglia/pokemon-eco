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
    if(missionId===forecastStudy && PokeEco.FieldJobs?.sideCount(state)>=PokeEco.FieldJobs?.limit)return null;

    const avIdx = ms.available.indexOf(missionId);
    if (avIdx !== -1) ms.available.splice(avIdx, 1);

    const progress = {};
    (def.steps || []).forEach(function (st) {
      progress[st.id] = 0;
    });
    const inst = {
      id: def.id,
      startedAt: Date.now(),
      ...(def.sequential ? {stage:0,storyVersion:2} : {}),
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
    // Keep completed stages (including unclaimed steps) across the longer study.
    if (inst.id === sleepStudy && !inst.storyVersion) {
      const original = {research:1,night:3,sleep:2};
      inst.progress ||= {};
      for (const st of def.steps) if (inst.progress[st.id] >= original[st.id]) inst.progress[st.id]=st.target;
      inst.storyVersion=2;
    }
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
    stageOf(inst);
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
      if(state.opening&&![sleepStudy,forecastStudy,climateSurvey,stripeStudy].includes(inst.id))return;
      const def = REGISTRY[inst.id];
      if (global.PokeEco.Progression?.waiting?.(state,inst.id)||!def || !Array.isArray(def.steps)) return;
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

  function claimMissionReward(state, missionId, stone) {
    if (!state) return null;
    const ms = ensureMissionState(state);
    const idx = ms.active.findIndex(function (m) { return m.id === missionId; });
    if (idx === -1) return null;
    const inst = ms.active[idx];
    const def = REGISTRY[missionId];
    if (!def || !isMissionComplete(inst)) return null;
    if(missionId===forecastStudy){
      if(!['moon_stone','sun_stone'].includes(stone))return null;
      state.forecastRounds=(state.forecastRounds||0)+1;
      state.forecastRollDay=PokeEco.Storage.getTodayKey();
    }

    if(missionId===climateSurvey)state.castformUntil=Date.now()+600000;
    ms.active.splice(idx, 1);
    PokeEco.FieldJobs?.balance(state);
    if (ms.completed.indexOf(missionId) === -1) ms.completed.push(missionId);

    const reward = missionId===forecastStudy?{items:{[stone]:1}}:def.reward || {};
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
      active: ms.active.filter(inst=>!state.opening||[sleepStudy,forecastStudy,climateSurvey,stripeStudy].includes(inst.id)).map(function (inst) {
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
      {id:'research', label:'Catch 3 singers — Jigglypuff, Pidgey, Spearow or Doduo', eventType:'catch', filter:{vocal:true}, target:3,
        story:'Jigglypuff can sing us to sleep. Could another tune wake Snorlax? Let’s compare a few calls. Listen for the chorus at dawn!',
        report:'Hear that repeating pattern? I’d like to hear how it sounds when the world goes quiet.'},
      {id:'night', label:'Catch 6 Pokémon at night', eventType:'catch', filter:{night:true}, target:6,
        story:'Some daytime Pokémon settle down to sleep at night. Their nocturnal neighbors often nap by day. Let’s see who’s still awake after dark.',
        report:'Your notes suggest certain sounds are especially good at stirring Snorlax. Let’s see how other sleepers react.'},
      {id:'sleep', label:'Catch 5 sleeping Pokémon', eventType:'catch', filter:{asleep:true}, target:5,
        story:'Watch Abra, Slowpoke and Drowzee. Stay still and you may see one doze off. Sleep Powder and other sleep moves count too, if you catch the Pokémon before it wakes!',
        report:'That’s the tune! I’ve been working on something that can play it. Shall we try it on our sleepy friend?'}
    ],
    reward:{items:{poke_flute:1}}
  });
  const stripeStudy='hidden_colors';
  registerMission({
    id:stripeStudy,title:'Hidden in Plain Sight',giver:'Professor Oak',
    summary:'Hello, Trainer! A Pokémon is hiding in plain sight. Look for a floating red stripe in a park or forest and tap it. Catch three Normal types so I can compare their colors and adjust a Devon Scope for you. Earlier sightings count.',
    steps:[{id:'stripe',eventType:'stripe',target:1,label:'Inspect a floating red stripe'},
      {id:'samples',eventType:'catch',filter:{types:['Normal']},target:3,label:'Catch Normal-type Pokémon'}],
    reward:{items:{devon_scope:1}}
  });
  function checkStripe(s){
    if(!(s.journey?.count>=6)||s.bag?.devon_scope||s.missions?.completed?.includes(stripeStudy))return false;
    let inst=s.missions?.active?.find(m=>m.id===stripeStudy),changed=false;
    if(!inst){
      inst=startMission(s,stripeStudy);
      if(!inst)return false;
      PokeEco.Progression.addMessage(s,'stripe_invite','Professor Oak','Hidden in Plain Sight',
        'Hello, Trainer! Congratulations on your Marsh Badge! I’m studying a Pokémon that blends into the trees. Only a red stripe stays visible. Could you inspect one in a park or forest and catch three Normal types? I’ll compare their colors and calibrate a Devon Scope for you.',
        {contact:'oak',assignment:stripeStudy,starts:stripeStudy});
      changed=true;
    }
    if(s.sawStripe&&!inst.progress.stripe){inst.progress.stripe=1;changed=true;}
    return changed;
  }
  const climateSurvey='climate_survey';
  registerMission({
    id:climateSurvey,title:'A Change in the Air',
    summary:'Stay in the field while your PokéNav records the weather once a minute. Three readings will help Oak compare conditions. Steady weather counts too.',
    steps:[{id:'samples',eventType:'weather_sample',target:3,label:'Local weather readings'}]
  });
  function sampleWeather(s,e,now=Date.now()){
    if(!s.started||!s.opening||!s.journey?.count||!e.weather||e.sourceMode==='Manual Override'||
       s.missions?.completed?.includes(climateSurvey))return false;
    const j=s.journey;
    let m=s.missions?.active?.find(x=>x.id===climateSurvey);
    if(!m){
      if(!j.serial||j.sideClock<300||PokeEco.FieldJobs.sideCount(s)>=3)return false;
      m=startMission(s,climateSurvey);
      if(!m)return false;
      j.sideClock=0;
      m.nextReading=now+60000;
      PokeEco.Progression.addMessage(s,'climate_invite','Professor Oak','A Change in the Air',
        'Hello, Trainer! I’ve been comparing reports of sudden changes in the weather. Several Trainers saw a small Pokémon just as the sky changed. Could you help me find out if the two are connected? Your PokéNav will take three weather readings while you explore.',
        {contact:'oak'});
      const log=PokeEco.MissionLog?.book?.(s);
      if(log){log.latest=REGISTRY[climateSurvey].title;log.serial++;}
      return true;
    }
    if(now<m.nextReading||isMissionComplete(m)||PokeEco.Progression.waiting(s,climateSurvey))return false;
    (m.readings??=[]).push({weather:e.weather,temp:Math.round(e.tempC),at:now});
    m.nextReading=now+60000;
    m.progress.samples=m.readings.length;
    return true;
  }
  const forecastStudy = 'castform_weather';
  registerMission({
    id:forecastStudy, title:'The Weather Pokémon',
    summary:'Observe Castform in two different forms. Clear daylight, rain and snow change its shape. Cloud cover brings back its usual form.',
    steps:[{id:'forms',eventType:'forecast',target:2,label:'Different forms observed'}],
    reward:null
  });

  function observeCastform(state, sp) {
    if(state?.opening&&!state.missions?.completed?.includes(climateSurvey))return false;
    if (!state?.started || sp?.id!==351) return false;
    if(!state.missions?.active?.some(m=>m.id===forecastStudy) &&
       PokeEco.FieldJobs?.sideCount(state)>=PokeEco.FieldJobs?.limit)return false;
    if(state.missions?.completed?.includes(forecastStudy)){
      const day=PokeEco.Storage.getTodayKey();
      if(state.forecastRollDay===day)return false;
      state.forecastRollDay=day;
      if(Math.random()>=.1)return false;
      state.missions.completed=state.missions.completed.filter(id=>id!==forecastStudy);
    }
    const inst=startMission(state,forecastStudy);
    if (!inst || isMissionComplete(inst)) return false;
    if(PokeEco.Progression.waiting(state,forecastStudy))return false;
    if(!inst.forms && !inst.progress.forms){
      const def=REGISTRY[forecastStudy];inst.startedAt=null;
      PokeEco.Progression.addMessage(state,'forecast_invite_'+(state.forecastRounds||0),'Professor Oak',def.title,
        'You’ve seen Castform! I’ve noted its shape for you. Can you spot it in another form when the weather changes?',
        {contact:'oak',assignment:forecastStudy,starts:forecastStudy,firstForm:sp.form||'normal'});
      return true;
    }
    const forms=inst.forms ||= [];
    const form=sp.form || 'normal';
    if (forms.includes(form)) return false;
    forms.push(form);
    const def=REGISTRY[forecastStudy];
    recordEvent(state,'forecast',{});
    const done=isMissionComplete(inst);
    PokeEco.Progression.addMessage(state,forecastStudy+'_'+(state.forecastRounds||0)+'_'+forms.length,def.giver,def.title,
      done ? 'The weather changed, and so did Castform! Choose a Sun Stone or Moon Stone in Missions.'
        : 'You’ve seen Castform! I wonder what it looks like under a different sky. Could you compare two forms for me?',
      {assignment:forecastStudy});
    return true;
  }

  function recordWildCatch(state, enc, sp, env, shiny) {
    recordEvent(state,'catch',{speciesId:sp.id, types:sp.types, biome:env.biome, shiny:!!shiny,
      vocal:[39,16,21,84,163,164,174,276,293,294,295,333,334,358].includes(sp.id), night:env.time === 'night',
      asleep:enc.combatState ? enc.combatState.status === 'SLP' : enc.wildBehavior === 'sleeping'});
  }

  PokeEco.Missions = {
    sleepStudy, stripeStudy,checkStripe, climateSurvey, sampleWeather, forecastStudy, observeCastform, recordWildCatch, stageOf, advanceStage,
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
