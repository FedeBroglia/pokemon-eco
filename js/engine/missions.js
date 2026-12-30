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
    const def = definitionFor(inst);
    if (!def?.sequential) return null;
    // Honor completed fieldwork and the old single inscription, including pending claims.
    if(inst.id===symbolStudy&&inst.progress.echo===undefined&&def===legacySymbols){
      const p=inst.progress;
      if(p.eyes>=5)p.eyes=8;
      if(p.still>=4)p.still=6;
      p.echo=p.word?1:0;
      if(p.echo)inst.stage=3;
    }
    // Keep completed stages (including unclaimed steps) across the longer study.
    if (inst.id === sleepStudy && !inst.storyVersion) {
      const original = {research:1,night:3,sleep:2};
      inst.progress ||= {};
      for (const st of def.steps) if (inst.progress[st.id] >= original[st.id]) inst.progress[st.id]=st.target;
      inst.storyVersion=2;
    }
    // Preserve old non-sequential Scope objectives, including unclaimed rewards.
    if(inst.id===stripeStudy && !Number.isInteger(inst.stage)){
      const p=inst.progress;
      if(p.samples>=3)p.samples=6;
      if(p.stripe && p.samples>=6){p.foliage=4;p.movement=5;}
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
    if(id===symbolStudy){delete inst.draft;delete inst.attempts}
    inst.stage++;
    return true;
  }

  function isMissionComplete(inst) {
    if (!inst) return false;
    const def = definitionFor(inst);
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
      if(inst.id===symbolStudy&&inst.stage===0&&inst.progress?.trace!==undefined&&!inst.traced)return;
      if(inst.id===climateSurvey)return; // Only sampleWeather can verify a change.
      if(state.opening&&![sleepStudy,forecastStudy,climateSurvey,stripeStudy,paintStudy,relicStudy,symbolStudy].includes(inst.id))return;
      const def = definitionFor(inst);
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
          if(st.distinct){
            const seen=(inst.seenByStep??={})[st.id]??=[];
            if(!payload?.speciesId||seen.includes(payload.speciesId))return;
            seen.push(payload.speciesId);
          }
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

    if(missionId===relicStudy)state.relicanthSurvey=true;
    if(missionId===symbolStudy)state.symbolLead=true;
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
      active: ms.active.filter(inst=>!state.opening||[sleepStudy,forecastStudy,climateSurvey,stripeStudy,paintStudy,relicStudy,symbolStudy].includes(inst.id)).map(function (inst) {
        const def = definitionFor(inst) || null;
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
  const symbolStudy='moving_letters';
  const legacySymbols={
    id:symbolStudy,title:'The Moving Letters',giver:'Professor Oak',sequential:true,
    summary:'Decipher the writing that keeps moving in the ruins.',
    steps:[
      {id:'eyes',eventType:'catch',target:8,distinct:true,label:'Catch 8 different species',
       story:'The curator found eight marks on a sealed door in the ruins. Each has a tiny circle in its center. I’d like to compare them with the eyes of eight different Pokémon. Your PokéNav will take a close-up with each catch.',
       report:'When I put your pictures beside the rubbing, all eight circles turned to face them. Those marks can see us!'},
      {id:'still',eventType:'catch',filter:{gentle:true},target:6,label:'Catch 6 Pokémon without battling',
       story:'The marks vanish at the first sound of a battle. Let’s see what happens if we stay quiet. I’ll leave a recorder by the door while you practice catching Pokémon without battling.',
       report:'I heard a click each time you made a quiet catch. On the sixth click the door opened. There’s a pool inside, and writing beneath the surface…'},
      {id:'word',eventType:'decode_letters',filter:{word:'STONE'},target:1,label:'Read the reflection in the pool',
       story:'Five letters drifted across the water. The last one in the reflection was the first one carved on the wall. Can you read the original word?',
       report:'STONE! A slab slid aside. There’s a map underneath it, with four place names carved around the edge.'},
      {id:'echo',eventType:'decode_letters',filter:{word:'ECHO'},target:1,label:'Unlock the map’s four seals',
       story:'A note says, “Each place gives its first letter. Leave the little words at the door.” Tap the four matching symbols in map order.',
       report:'ECHO… Did you hear it answer? The letters are Pokémon called Unown! Their shapes echo the names of the places where they appear. Your PokéNav has picked up a signal nearby. Look on dry land, especially at night.'}
    ]
  };
  const inscriptionWords=['THE','FIRST','WORD','WOKE','THE','WORLD'];
  registerMission({
    id:symbolStudy,title:'The Moving Letters',giver:'Professor Oak',sequential:true,
    summary:'Help the museum curator piece together an inscription that won’t stay still.',
    steps:[
      {id:'trace',eventType:'decode_letters',filter:{word:'DIG'},target:1,label:'Copy the marks at a rock or dig site and translate them',
       story:'Look for a ring of dark marks around a cracked rock or a patch of soft earth. Tap the site to copy them. The curator’s alphabet will help you read them.',
       report:'DIG! I wonder what’s buried under those marks. Try Dig on soft earth or Rock Smash on a cracked rock. I’ll ask the curator to clear her workbench.'},
      {id:'fragments',eventType:'inscribed_fragment',target:6,label:'Recover six inscribed fragments',
       story:'Each marked site holds part of the same stone tablet. Look for the marks on ordinary ground, especially near museums and ruins. Use Dig or Rock Smash. If your team hasn’t learned the move, borrow the curator’s trowel to uncover just the fragment.',
       report:'All six pieces fit together! The letters have stopped moving. Can you read what they say?'},
      {id:'tablet',eventType:'decode_letters',filter:{word:inscriptionWords.join('')},target:1,label:'Translate the six words on the tablet',
       story:'Some letters cross the cracks. Fit the pieces together and read each line from left to right. The same symbol always stands for the same letter.',
       report:'“The first word woke the world.” There’s another line on the back! “When the first voice fell silent, the mountains gave its word back.” And here’s a map with four names…'},
      {id:'echo',eventType:'decode_letters',filter:{word:'ECHO'},target:1,label:'Unlock the four seals in map order',
       story:'The curator found a note beside the map. “Each place gives its first letter. Leave the little words at the door.” Tap the four matching symbols in order.',
       report:'ECHO! One of the letters just slipped off the tablet! These are Pokémon called Unown. Their shapes echo the names of the places they visit. Your PokéNav has picked up a signal nearby. Try looking on dry land.'}
    ]
  });
  // Keep the original four steps for saves already working on the reflection puzzle.
  function definitionFor(inst){
    if(inst?.id===symbolStudy && inst.progress?.trace===undefined)return legacySymbols;
    return REGISTRY[inst?.id];
  }
  function fieldStudy(s){
    const inst=s.missions?.active?.find(m=>m.id===symbolStudy);
    return inst?.progress?.trace!==undefined && inst.stage<2 && inst.progress.fragments<6 &&
      !PokeEco.Progression?.waiting?.(s,symbolStudy) ? inst : null;
  }
  function siteKey(a){return a.staticId||a.id}
  function markSite(inst,asset,env,roll=Math.random){
    const k=siteKey(asset);
    if(!inst||!k||asset.used||asset.linkedEncounter||!['smash_rock','dig_patch'].includes(asset.kind))return false;
    const sites=inst.sites??={};
    if(!Object.hasOwn(sites,k)){
      const heritage=env.osmTags?.some(t=>['ruins','large_ruins','museum'].includes(t));
      const marked=!inst.assignedFirst||inst.lastMiss||roll()<(heritage?.85:.6);
      sites[k]=marked;inst.assignedFirst=true;inst.lastMiss=!marked;
      const keys=Object.keys(sites);
      if(keys.length>192)delete sites[keys[0]];
    }
    return sites[k]===true;
  }
  function inspectSite(s,asset,collect=false){
    const inst=fieldStudy(s),k=siteKey(asset);
    if(!inst||!k||inst.sites?.[k]!==true)return false;
    inst.traced=true;
    if(collect){
      inst.sites[k]='spent';
      // A direct field action can precede translation. Bank the fragment now.
      if(inst.stage===0)inst.progress.fragments++;
      else recordEvent(s,'inscribed_fragment',{site:k});
    }
    return true;
  }
  function readInscription(s,inst,text){
    if(!s.missions?.active?.includes(inst)||inst.id!==symbolStudy)return false;
    const stage=stageOf(inst);
    if(stage.done||stage.step.eventType!=='decode_letters'||(stage.step.id==='trace'&&!inst.traced))return false;
    const word=String(text).toUpperCase().replace(/[^A-Z]/g,'');
    if(!word||/[0-9]/.test(text))return false;
    recordEvent(s,'decode_letters',{word});
    return stageOf(inst).done;
  }
  function checkSymbols(s){
    const j=s.journey;
    if(!s.started||!(j?.count>=5)||(j.count===5&&!(j.seconds>=180))||
       s.missions?.active?.some(m=>m.id===symbolStudy)||!startMission(s,symbolStudy))return false;
    const inst=s.missions.active.find(m=>m.id===symbolStudy);
    inst.intro='Hello, '+(s.trainerName||'Trainer')+'! '+(s.sawInscriptions?'Remember those marks you saw around the rocks?':'Have you noticed any strange marks on the ground lately?')+' A museum curator sent me a rubbing from an old chamber yesterday. This morning, the marks had moved to the edge of the paper! If you see any that stay put as you get closer, tap them. I’d love to see what your PokéNav picks up.';
    PokeEco.Progression.addMessage(s,'oak_symbols','Professor Oak',REGISTRY[symbolStudy].title,inst.intro,{contact:'oak',missionId:symbolStudy});
    announceResearch(s,symbolStudy);return true;
  }
  function symbolRoll(s,env,roll=Math.random){
    if(!s.missions?.completed?.includes(symbolStudy)||env.onWater||['freshwater','saltwater'].includes(env.biome))return false;
    return !!s.symbolLead||roll()<(env.time==='night'?.005:.0025);
  }
  const relicStudy='living_fossil';
  const canMeetRelicanth=s=>!!(s.pokedex?.[369]?.caught||s.missions?.completed?.includes(relicStudy));
  registerMission({
    id:relicStudy,title:'Beneath the Ancient Sea',giver:'Professor Oak',sequential:true,
    summary:'Trace a scale found on the Claw Fossil to a living Pokémon.',
    steps:[
      {id:'scales',eventType:'catch',filter:{types:['Water']},distinct:true,target:5,
       label:'Catch 5 different Water species',
       story:'I’d like to compare that old scale with the ones we see today. Could you bring me five different Water Pokémon?',
       report:'None of these match. This scale has a layer of stone on it. What if its owner lives among the rocks?'},
      {id:'stone',eventType:'catch',filter:{types:['Rock']},distinct:true,target:3,
       label:'Catch 3 different Rock species',
       story:'Let’s compare the markings with the armor of three different Rock Pokémon.',
       report:'Those ridges protect a Pokémon from pressure. I think we’re looking for a fish that lives deep below the surface!'},
      {id:'soundings',eventType:'land_fish',target:5,label:'Reel in 5 Pokémon with any rod',
       story:'Try five successful bites. Your PokéNav will record the pull on the line. Items won’t give us a reading.',
       report:'It’s Relicanth! I’ve sent a depth guide to your PokéNav. You can approach one in the wild now. For a sure lead, reel in a catch with a Super Rod at the coast.'}
    ]
  });
  function checkRelic(s){
    if(!s.started||canMeetRelicanth(s)||(!s.relicanthSurvey&&!s.fieldJobHistory?.fossil_maniac?.some(r=>r.id==='fossil_maniac_16'))||
      s.missions?.active?.some(m=>m.id===relicStudy)||!startMission(s,relicStudy))return false;
    PokeEco.Progression.addMessage(s,'oak_relic','Professor Oak',REGISTRY[relicStudy].title,
      'Hello, '+(s.trainerName||'Trainer')+'! Our fossil expert sent me a scale found beside the Claw Fossil. It’s fresh! Could a Pokémon from that ancient sea still be swimming around today? I’ve sent you a field study.',{contact:'oak',missionId:relicStudy});
    announceResearch(s,relicStudy);return true;
  }
  const paintStudy='brush_with_color';
  registerMission({
    id:paintStudy,title:'A Brush with Color',giver:'Professor Oak',sequential:true,
    summary:'Help Professor Oak identify the Pokémon leaving paint along footpaths.',
    steps:[
      {id:'pigments',eventType:'catch',filter:{types:['Grass','Bug']},distinct:true,target:4,
       label:'Catch 4 different Grass or Bug species',
       story:'Could that green streak be sap or silk? Catch four different Grass or Bug species so I can compare the marks they leave on leaves.',
       report:'The streaks are made of paint! See how each stroke ends in a little curl? I think our artist is using its tail as a brush.'},
      {id:'quiet',eventType:'catch',filter:{gentle:true},target:5,
       label:'Catch 5 Pokémon without battling',
       story:'I’d love to see the artist at work. Let’s practice getting close without startling it. Catch five Pokémon without starting a battle. You can use berries.',
       report:'I’ve matched the paw prints to Smeargle! Your PokéNav can now pick out its green paint on footpaths. Look for the artist at the far end. If you find the middle first, try either end.'}
    ]
  });
  function paintUnlocked(s){return !!s?.missions?.completed?.includes(paintStudy)}
  function checkPaint(s){
    const j=s.journey,invite=PokeEco.Kanto?.unlocks?.[3]?.research;
    if(!s.started||!invite?.enabled||!(j?.count>=4)||(j.count===4&&!(j.seconds>=invite.minutes*60))||
      paintUnlocked(s)||s.missions?.active?.some(m=>m.id===paintStudy))return false;
    if(!startMission(s,paintStudy))return false;
    PokeEco.Progression.addMessage(s,'oak_paint_study','Professor Oak',REGISTRY[paintStudy].title,
      invite.text.replace('[Name]',s.trainerName||'Trainer'),{contact:'oak'});
    announceResearch(s,paintStudy);
    return true;
  }
  const stripeStudy='hidden_colors';
  registerMission({
    id:stripeStudy,title:'Hidden in Plain Sight',giver:'Professor Oak',
    summary:'Investigate the disappearing Pokémon with Professor Oak.', sequential:true,
    steps:[
      {id:'stripe',eventType:'stripe',target:1,label:'Inspect a floating red stripe',
       story:'Look for a red zigzag in a park or forest. Tap it so your PokéNav can record its shape. If you’ve already seen one, I can use that reading.',
       report:'The stripe stays the same color even when the leaves around it change. Let’s see what the rest of its body is doing.'},
      {id:'samples',eventType:'catch',filter:{types:['Normal']},target:6,distinct:true,label:'Catch 6 different Normal-type species',
       story:'I think our mystery Pokémon is a Normal type. Catch six different Normal species so I can compare the colors of their fur, scales and feathers.',
       report:'The faint outline around the stripe matches a Pokémon called Kecleon. It can match the color of whatever it’s standing on!'},
      {id:'foliage',eventType:'catch',filter:{types:['Grass']},target:4,distinct:true,label:'Catch 4 different Grass-type species',
       story:'I’m adjusting a Devon Scope to pick Kecleon out of the greenery. I need four different Grass species to test which shades the lens should filter out.',
       report:'I can see its outline now! There’s one more thing to check before I send you the Scope.'},
      {id:'movement',eventType:'catch',filter:{gentle:true},target:5,label:'Catch 5 Pokémon without battling',
       story:'A startled Kecleon can vanish before the lens focuses. Practice approaching quietly. Catch five Pokémon without starting a battle. Berries are fine!',
       report:'You’re ready! Tap a red stripe and your Devon Scope will bring Kecleon into view.'}],
    reward:{items:{devon_scope:1}}
  });
  // Personal greetings stay in chat. The live mission card owns progress.
  function announceResearch(s,id){
    const log=PokeEco.MissionLog?.book(s);
    if(log){log.latest=REGISTRY[id].title;log.serial++;}
  }
  function checkSleep(s){
    const j=s.journey;
    if(!s.started || !(j?.count>=3) || (j.count===3&&!(j.seconds>=(PokeEco.Kanto?.unlocks?.[2]?.minutes??2)*60)) || s.bag?.poke_flute ||
       s.missions?.completed?.includes(sleepStudy)||s.missions?.active?.some(m=>m.id===sleepStudy))return false;
    if(!startMission(s,sleepStudy))return false;
    const sighting=s.sawSleeper?'I saw your report about that enormous sleeping Pokémon.':'Have you seen an enormous Pokémon asleep near a bridge lately?';
    PokeEco.Progression.addMessage(s,'oak_sleep_study','Professor Oak','The Sound of Sleep',
      'Hello, Trainer! '+sighting+' It’s called Snorlax. I’ve heard one sleep right through a passing train, yet a certain tune can wake it. Will you help me find the right notes for a Poké Flute? Let’s start by comparing three Pokémon calls.',
      {contact:'oak'});
    announceResearch(s,sleepStudy);
    return true;
  }
  function checkStripe(s){
    if(!(s.journey?.count>=6)||s.bag?.devon_scope||s.missions?.completed?.includes(stripeStudy))return false;
    let inst=s.missions?.active?.find(m=>m.id===stripeStudy),changed=false;
    if(!inst){
      inst=startMission(s,stripeStudy);
      if(!inst)return false;
      PokeEco.Progression.addMessage(s,'stripe_invite','Professor Oak','Hidden in Plain Sight',
        'Hello, Trainer! Congratulations on your Marsh Badge! I’m studying a Pokémon that blends into the trees. Only a red stripe stays visible. Could you tap a stripe in a park or forest and send me the reading? With your help, I think I can adapt a Devon Scope to see what’s hiding there.',
        {contact:'oak'});
      announceResearch(s,stripeStudy);
      changed=true;
    }
    if(s.sawStripe&&!inst.progress.stripe){inst.progress.stripe=1;changed=true;}
    return changed;
  }
  const climateSurvey='climate_survey';
  registerMission({
    id:climateSurvey,title:'A Change in the Air',
    summary:'Help Professor Oak investigate the mysterious sightings. Your PokéNav will note three changes in the weather as you explore. Even the sun coming back out after rain counts!',
    steps:[{id:'samples',eventType:'weather_sample',target:3,label:'Changing weather'}]
  });
  const weatherGap=60000;
  const weatherInvite='Hello, Trainer! Several Trainers have spotted a small Pokémon just as the weather changed. I wonder if there’s a connection. Could you help me find out? Your PokéNav will keep track as you explore. Let me know when the weather has changed three times!';
  // Old saves stored timed snapshots, including duplicates. Keep genuine
  // transitions on unfinished surveys and leave claimed rewards alone.
  function migrateSurvey(s){
    const m=s.missions?.active?.find(x=>x.id===climateSurvey);
    if(!m||m.sky)return;
    const invite=s.pokenavInbox?.find(mail=>mail.id==='climate_invite');
    if(invite)invite.body=weatherInvite;
    m.progress.samples=0;
    delete m.nextReading;
    for(const row of m.readings||[]){
      if(!row.weather||!Number.isFinite(row.at))continue;
      if(m.sky&&(row.weather===m.sky||row.at<m.nextReading))continue;
      if(m.sky)m.progress.samples++;
      m.sky=row.weather;
      m.nextReading=row.at+weatherGap;
    }
    delete m.readings;
  }
  function sampleWeather(s,e,now=Date.now()){
    if(!s.started||!s.opening||!s.journey?.count||!e.weather||e.sourceMode==='Manual Override'||
       e.weatherSource==='Manual'||e.weatherSource?.startsWith('Offline Fallback')||
       s.missions?.completed?.includes(climateSurvey))return false;
    const j=s.journey;
    const sky=e.thunderstorm&&e.weather==='rain'?'thunderstorm':e.weather;
    let m=s.missions?.active?.find(x=>x.id===climateSurvey);
    if(!m){
      if(!j.serial||Math.max(j.sideClock||0,j.climateClock||0)<300||PokeEco.FieldJobs.sideCount(s)>=3)return false;
      m=startMission(s,climateSurvey);
      if(!m)return false;
      j.sideClock=0;
      m.sky=sky;
      m.nextReading=now+weatherGap;
      PokeEco.Progression.addMessage(s,'climate_invite','Professor Oak','A Change in the Air',
        weatherInvite,
        {contact:'oak',starts:climateSurvey});
      if(!PokeEco.Progression.waiting(s,climateSurvey))announceResearch(s,climateSurvey);
      return true;
    }
    if(!m.sky)migrateSurvey(s);
    if(isMissionComplete(m)||PokeEco.Progression.waiting(s,climateSurvey))return false;
    if(sky===m.sky||now<m.nextReading)return false;
    if(m.sky)m.progress.samples++;
    m.sky=sky;
    m.nextReading=now+weatherGap;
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
    recordEvent(state,'catch',{speciesId:sp.id, types:sp.types, gentle:!enc.battled, biome:env.biome, shiny:!!shiny,
      vocal:[39,16,21,84,163,164,174,276,293,294,295,333,334,358].includes(sp.id), night:env.time === 'night',
      asleep:enc.combatState ? enc.combatState.status === 'SLP' : enc.wildBehavior === 'sleeping'});
  }

  PokeEco.Missions = {
    symbolStudy, checkSymbols, symbolRoll, inscriptionWords, fieldStudy, markSite, inspectSite, readInscription, relicStudy, checkRelic, canMeetRelicanth, sleepStudy, stripeStudy,checkStripe,checkSleep, paintStudy,checkPaint,paintUnlocked, climateSurvey, migrateSurvey, sampleWeather, forecastStudy, observeCastform, recordWildCatch, stageOf, advanceStage,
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
