/* ==========================================================================
 * Pokémon Eco — Lightweight Native Gen 1 Turn-Based Combat Engine
 * Pure, self-contained math & state module:
 *  - Stat and damage calculations (base stats, nature and STAB)
 *  - 4 clean move categories (Damage, Status, Stat Boost/Drop, Heal/Drain)
 *  - Persistent Party HP/Status + Natural Time-Based Healing (8h+ = Full Heal)
 *  - Wild Catch Bonus from Reduced HP & Status Conditions
 *  - Trainer Team Generator & Smart AI
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  if(!PokeEco.Abilities&&typeof require==='function')require('./abilities.js');
  const A=PokeEco.Abilities;
  const NATURE_MODS = {
    Lonely:  { up: 'atk', down: 'def' }, Brave:   { up: 'atk', down: 'spe' },
    Adamant: { up: 'atk', down: 'spa' }, Naughty: { up: 'atk', down: 'spd' },
    Bold:    { up: 'def', down: 'atk' }, Relaxed: { up: 'def', down: 'spe' },
    Impish:  { up: 'def', down: 'spa' }, Lax:     { up: 'def', down: 'spd' },
    Timid:   { up: 'spe', down: 'atk' }, Hasty:   { up: 'spe', down: 'def' },
    Jolly:   { up: 'spe', down: 'spa' }, Naive:   { up: 'spe', down: 'spd' },
    Modest:  { up: 'spa', down: 'atk' }, Mild:    { up: 'spa', down: 'def' },
    Quiet:   { up: 'spa', down: 'spe' }, Rash:    { up: 'spa', down: 'spd' },
    Calm:    { up: 'spd', down: 'atk' }, Gentle:  { up: 'spd', down: 'def' },
    Sassy:   { up: 'spd', down: 'spe' }, Careful: { up: 'spd', down: 'spa' }
  };

  function getBaseStatsForMon(monOrSpeciesId) {
    const CData = PokeEco.CombatData;
    let spId = typeof monOrSpeciesId === 'number' ? monOrSpeciesId : (monOrSpeciesId && monOrSpeciesId.speciesId);
    if (monOrSpeciesId && typeof monOrSpeciesId === 'object' && monOrSpeciesId.everstoneEvolved && monOrSpeciesId.statOverrideSpeciesId) {
      spId = monOrSpeciesId.statOverrideSpeciesId;
    }
    const arr = (CData && CData.BASE_STATS && CData.BASE_STATS[spId]) || [50, 50, 50, 50, 50, 50];
    return { hp: arr[0], atk: arr[1], def: arr[2], spa: arr[3], spd: arr[4], spe: arr[5] };
  }

  function calcStats(mon) {
    const lv = Math.max(1, Math.min(100, Number(mon.level) || 5));
    const base = getBaseStatsForMon(mon);
    // Older saves and ordinary encounters keep their original stat baseline.
    const iv=key=>mon.family?(mon.ivs?.[key]??15):15;
    const nMod = NATURE_MODS[mon.nature] || null;

    function natMult(stat) {
      if (!nMod) return 1.0;
      if (nMod.up === stat) return 1.1;
      if (nMod.down === stat) return 0.9;
      return 1.0;
    }

    const maxHp = mon.speciesId === 292 ? 1 : Math.floor(((2 * base.hp + iv('hp')) * lv) / 100) + lv + 10;
    return {
      maxHp: mon.gymTrained && maxHp>1 ? Math.ceil(maxHp*(mon.gymHpFactor||1.35)) : maxHp,
      atk: Math.max(5, Math.floor((Math.floor(((2 * base.atk + iv('atk')) * lv) / 100) + 5) * natMult('atk'))),
      def: Math.max(5, Math.floor((Math.floor(((2 * base.def + iv('def')) * lv) / 100) + 5) * natMult('def'))),
      spa: Math.max(5, Math.floor((Math.floor(((2 * base.spa + iv('spa')) * lv) / 100) + 5) * natMult('spa'))),
      spd: Math.max(5, Math.floor((Math.floor(((2 * base.spd + iv('spd')) * lv) / 100) + 5) * natMult('spd'))),
      spe: Math.max(5, Math.floor((Math.floor(((2 * base.spe + iv('spe')) * lv) / 100) + 5) * natMult('spe')))
    };
  }

  function ensureCombatState(mon) {
    if (!mon) return null;
    const stats = calcStats(mon);
    const prevMax = mon.maxHp || stats.maxHp;
    mon.maxHp = stats.maxHp;
    if (typeof mon.hp !== 'number' || isNaN(mon.hp)) {
      mon.hp = stats.maxHp;
    } else {
      // If leveled up/evolved and maxHp grew, add the delta to current HP (if not fainted)
      if (stats.maxHp > prevMax && mon.hp > 0) {
        mon.hp += (stats.maxHp - prevMax);
      }
      mon.hp = Math.max(0, Math.min(stats.maxHp, Math.round(mon.hp)));
    }
    if (!mon.status) mon.status = null;

    const sp = PokeEco.Data && PokeEco.Data.SPECIES_BY_ID[mon.speciesId];
    const CData = PokeEco.CombatData;
    if (CData && sp && (!mon.moves?.length || mon._movesLevel !== mon.level ||
        mon._movesSpecies !== mon.speciesId || !mon.moveBook)) {
      const available = CData.getMoveLibrary(sp,mon.level);
      const prior = mon.moves?.length ? mon.moves : available.slice(-4);
      const book = mon.moveBook ||= {};
      for (const slot of [...prior,...available]) {
        if (CData.MOVES[slot.id] && !Object.hasOwn(book,slot.id)) book[slot.id] = slot.pp;
      }
      // The active slots are authoritative for spent PP. Store benched moves separately.
      for (const slot of prior) if (CData.MOVES[slot.id]) book[slot.id]=slot.pp;
      const candidates=mon.manualMoves&&mon.moves?.length?prior:[...prior,...available];
      const chosen = [...new Set(candidates.map(m=>m.id).filter(id=>CData.MOVES[id]))].slice(0,4);
      mon.moves = chosen.map(id=>slotFromBook(mon,id));
      mon._movesLevel = mon.level;
      mon._movesSpecies = mon.speciesId;
    }
    return stats;
  }

  function slotFromBook(mon,id) {
    const maxPp = PokeEco.CombatData.MOVES[id].pp;
    return {id, maxPp, pp:Math.min(maxPp,mon.moveBook[id] ?? maxPp)};
  }

  function swapMove(mon,id,index) {
    ensureCombatState(mon);
    if (!Number.isInteger(index) || index<0 || index>=4 || !mon.moves || !Object.hasOwn(mon.moveBook,id) ||
        !PokeEco.CombatData.MOVES[id]) return false;
    const from = mon.moves.findIndex(m=>m.id===id);
    if(index>=mon.moves.length){
      if(from>=0)return false;
      mon.moves.push(slotFromBook(mon,id));
      return true;
    }
    if (from===index) return false;
    const old = mon.moves[index];
    mon.moveBook[old.id] = old.pp;
    mon.moves[index] = from < 0 ? slotFromBook(mon,id) : mon.moves[from];
    if (from >= 0) mon.moves[from] = old;
    return true;
  }

  function benchMove(mon,id){
    ensureCombatState(mon);
    const i=mon.moves.findIndex(m=>m.id===id);
    if(i<0||mon.moves.length<=1)return false;
    mon.manualMoves=true;
    mon.moveBook[id]=mon.moves.splice(i,1)[0].pp;
    return true;
  }

  function healPokemonFull(mon) {
    if (!mon) return;
    ensureCombatState(mon);
    mon.hp = mon.maxHp;
    mon.status = null;
    for (const id of Object.keys(mon.moveBook || {})) if (PokeEco.CombatData.MOVES[id]) mon.moveBook[id]=PokeEco.CombatData.MOVES[id].pp;
    if (Array.isArray(mon.moves)) {
      mon.moves.forEach(function (m) { if (m) m.pp = m.maxPp; });
    }
  }

  function healPartyFull(party) {
    if (!Array.isArray(party)) return;
    party.forEach(healPokemonFull);
  }

  // Passive Natural HP Recovery over time:
  // - 8+ hours offline heals ALL party & box Pokémon to 100% HP, cures status & restores PP!
  // - Shorter breaks naturally recover ~12% max HP per hour (including waking fainted Pokémon at 1+ hour!)
  function applyPassiveHpRegen(state, nowMs) {
    if (!state || !state.started) return { fullRest: false, healedAny: false };
    const now = nowMs || Date.now();
    const lastTs = state.lastHpRegenTs || state.lastActiveAppTs || now;
    const elapsedMs = Math.max(0, now - lastTs);
    state.lastHpRegenTs = now;
    const hours = elapsedMs / 3600000;
    if (hours < 0.25) return { fullRest: false, healedAny: false };

    const allMons = (state.party || []).concat(state.box || []);
    let healedAny = false;
    if (hours >= 8) {
      allMons.forEach(function (m) {
        ensureCombatState(m);
        if (m.hp < m.maxHp || m.status || m.moves?.some(s=>s.pp<s.maxPp)) healedAny = true;
        healPokemonFull(m);
      });
      return { fullRest: true, healedAny: healedAny };
    }
    const pct = Math.min(0.9, hours * 0.12);
    allMons.forEach(function (m) {
      ensureCombatState(m);
      if (m.hp > 0 && m.hp < m.maxHp) {
        const gain = Math.max(1, Math.round(m.maxHp * pct));
        m.hp = Math.min(m.maxHp, m.hp + gain);
        healedAny = true;
      }
    });
    return { fullRest: false, healedAny: healedAny };
  }

  function getTypeEffectiveness(moveType, defTypes) {
    const chart = PokeEco.CombatData && PokeEco.CombatData.TYPE_CHART;
    if (!chart || !chart[moveType] || !Array.isArray(defTypes)) return 1.0;
    let mult = 1.0;
    defTypes.forEach(function (dt) {
      if (typeof chart[moveType][dt] === 'number') {
        mult *= chart[moveType][dt];
      }
    });
    return mult;
  }

  function stageMult(stage) {
    const s = Math.max(-6, Math.min(6, stage || 0));
    return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
  }

  // Catch bonus when switching from Combat back to Catching a wild Pokémon:
  // Lower HP (up to 2.5x at red HP) + Status (2.0x Sleep, 1.5x Burn/Poison/Paralysis)!
  function ringPause(status, random = Math.random) {
    if (status !== 'PAR' || random() >= 0.8) return null;
    return { scale:0.20 + random()*0.30, duration:1000 + random()*1000 };
  }

  function computeWildCatchBonus(enc) {
    if (!enc || !enc.combatState) return { mult: 1.0, notes: [] };
    const cs = enc.combatState;
    const notes = [];
    let mult = 1.0;
    if (typeof cs.hp === 'number' && typeof cs.maxHp === 'number' && cs.maxHp > 0 && cs.hp < cs.maxHp) {
      const hpFrac = Math.max(0.02, cs.hp / cs.maxHp);
      // 1.0x at 100% HP -> ~1.75x at 50% HP -> ~2.45x at 5% HP
      const hpBonus = +(1 + (1 - hpFrac) * 1.5).toFixed(2);
      mult *= hpBonus;
      notes.push('Weakened HP (' + Math.round(hpFrac * 100) + '%) ×' + hpBonus);
    }
    if (cs.status === 'SLP' || cs.status === 'FRZ') {
      mult *= 2.0;
      notes.push(cs.status === 'FRZ' ? 'Frozen ×2.0' : 'Asleep ×2.0');
    } else if (cs.status === 'PAR' || cs.status === 'BRN' || cs.status === 'PSN') {
      mult *= 1.5;
      notes.push('Status (' + cs.status + ') ×1.5');
    }
    return { mult: +mult.toFixed(2), notes: notes };
  }

  function createBattleUnit(mon, isPlayer) {
    ensureCombatState(mon);
    const stats = calcStats(mon);
    const sp = PokeEco.Data.SPECIES_BY_ID[mon.speciesId];
    return {
      mon: mon, item:mon.heldItem,
      isPlayer: !!isPlayer,
      species: mon.speciesId===201&&mon.form?{...sp,form:mon.form}:sp,
      name: mon.nickname || (sp ? sp.name : 'Pokémon'),
      level: mon.level || 5,
      stats: stats,
      stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      sleepTurns: mon.status === 'SLP' ? (1 + Math.floor(Math.random() * 2)) : 0
    };
  }

  // Imposter lives on the battle unit. HP, PP history and the saved Pokémon
  // always belong to Ditto. Switching discards the borrowed form.
  const battleMoves = u => u.copiedMoves || u.mon.moves || [];
  function imposter(unit,target){
    if(unit.mon.speciesId!==132 || unit.copiedMoves || target.mon.speciesId===132 || target.copiedMoves)return false;
    if(A.has(target,'Neutralizing Gas'))return false;
    unit.borrowedAbility=A.raw(target);
    unit.species=target.species;
    unit.stats={...target.stats,maxHp:unit.mon.maxHp};
    unit.stages={...target.stages};
    unit.copiedMoves=battleMoves(target).filter(Boolean).map(({id})=>({id,pp:5,maxPp:5}));
    return true;
  }
  // A balanced party should have room to exploit weaknesses. A single
  // overleveled lead should not pull the Leader down to the bench average.
  function gymOpponent(party,index,bonus,speciesId,leader){
    // The workshop bonus identifies the match. Balance each team's moves,
    // typing and bulk separately at the cap available before earning its badge.
    const gym=PokeEco.Kanto?.gyms.find(g=>g.steps[5].bonus===bonus);
    const tuning=leader&&gym?.steps[5].training;
    const top=Math.max(1,...party.map(m=>m?.level||1));
    const base=Math.max(top-4,trainerLevel(party,'gym',0,0));
    const offset=tuning?tuning.offset+(index?tuning.aceStep:0):Math.min(index,1)-1+Math.floor(bonus/4);
    const level=Math.max(2,Math.min(100,base+offset));
    const mon=createWildBattleMon({speciesId,level});
    if(leader){
      mon.gymTrained=true;
      mon.gymHpFactor=tuning?.hp||1.18;
      ensureCombatState(mon);
      const plan=gym?.steps[5].team[index];
      if(plan?.species===speciesId && plan.moves?.length){
        mon.moveBook={};
        mon.moves=plan.moves.map(id=>slotFromBook(mon,id));
      }
    }
    return mon;
  }

  function createWildBattleMon(enc) {
    if (enc.combatState) {
      ensureCombatState(enc.combatState);
      return enc.combatState;
    }
    const wMon = {
      uid: 'wild_' + (enc.speciesId || 1) + '_' + Date.now(),
      ability:enc.ability||PokeEco.Data.SPECIES_BY_ID[enc.speciesId]?.abilities?.[0]?.name,gender:enc.gender,
      sizeCode: enc.size?.code || 'M',
      speciesId: enc.speciesId,form:enc.form,
      nickname: '',
      level: enc.level || 5,
      shiny: !!enc.shiny,
      nature: (enc.nature && enc.nature.name) || 'Hardy',
      status: null
    };
    ensureCombatState(wMon);
    enc.combatState = wMon;
    return wMon;
  }

  function pickRandomTrainerName(gender) {
    const names = PokeEco.CombatData && PokeEco.CombatData.TRAINER_NAMES;
    const pool = (names && names[gender === 'female' ? 'female' : 'male']) || ['Jimmy', 'Sammy', 'Joey'];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // Field trainers use a roster scaled to the party average.
  const trainerDifficulty={bug_catcher:-2,breeder:-1,swimmer:0,fisherman:0,hiker:0,bird_keeper:0,ace_trainer:2};
  function trainerLevel(party,kind,index=0,offset=trainerDifficulty[kind]??PokeEco.FieldRules?.visitors?.[kind]?.offset??0) {
    const levels=(party||[]).filter(Boolean).map(m=>m.level||5).sort((a,b)=>b-a);
    const average=levels.length?levels.reduce((a,b)=>a+b)/levels.length:5;
    const baseline=.7*average+.3*(levels[0]||5);
    return Math.max(2,Math.min(100,Math.round(baseline)+offset+Math.min(2,index)));
  }
  function createTrainerTeam(party,kind,intro=false) {
    let avgLv = 6;
    if (Array.isArray(party) && party.length) {
      const sum = party.reduce(function (acc, m) { return acc + (m.level || 5); }, 0);
      avgLv = Math.max(5, Math.round(sum / party.length));
    }
    const count = intro ? 1 : avgLv >= 16 ? 3 : 2;
    const lowPool = [10,13,11,14,46,165,167,265,283];
    const midPool = [10,13,12,15,46,48,165,193,204,267,269];
    const highPool = [12,15,47,49,123,127,166,168,193,214,284,291,313,314];
    const advanced=avgLv>=22;
    const pools={
      fisherman:advanced?[61,73,117,119,171,195,211,224,318,320,342]:[60,72,98,118,170,194,223,339,341],
      swimmer:advanced?[55,87,121,184,226,279,319,364]:[54,86,120,183,278,318,363],
      hiker:advanced?[75,95,112,185,232,305,323]:[74,95,111,231,246,304,322],
      breeder:advanced?[35,40,113,176,183,281,301]:[172,173,174,175,280,298,300],
      bird_keeper:advanced?[17,22,85,164,277,279,334]:[16,21,84,163,276,278,333],
      ace_trainer:advanced?[26,59,65,130,197,212,282,330,359]:[25,58,63,133,215,280,328,359]
    };
    const guest=PokeEco.FieldRules?.visitors?.[kind];
    const pool=intro?[60,118,194]:guest?guest[advanced?'late':'early']:pools[kind] || (advanced ? highPool : avgLv>=11 ? midPool : lowPool);
    const team = [];
    for (let i = 0; i < count; i++) {
      const options = pool.filter(id=>!PokeEco.FieldRules?.paused(id)&&!team.some(mon=>mon.speciesId===id));
      const spId = options[Math.floor(Math.random() * options.length)];
      const lv=trainerLevel(party,kind,i,intro?-3:undefined);
      const tMon = {
        uid: 'tr_' + spId + '_' + i + '_' + Date.now(),
        speciesId: spId,
        nickname: '',
        level: lv,
        shiny: false,
        nature: 'Hardy',
        status: null
      };
      ensureCombatState(tMon);
      team.push(tMon);
    }
    return team;
  }

  function getEffectiveSpeed(unit) {
    let spe = unit.stats.spe * stageMult(unit.stages.spe);
    return spe*A.speed(unit);
  }

  // Only the equipped (or transformed) slots count. A usable status move
  // prevents Struggle even if all damaging moves have run out of PP.
  function actionSlots(unit) {
    const slots=battleMoves(unit).filter(s=>s&&s.id!==unit.disabled);
    return slots.some(s=>s.pp>0) ? slots : [{id:'struggle',pp:1,maxPp:1}];
  }

  function attackEffect(type, defender, attacker) {
    if(type===null)return 1;
    if(A.absorbs(defender,attacker,type))return 0;
    const ignoreGhost=A.has(attacker,'Scrappy')&&['Fighting','Normal'].includes(type);
    const effect=getTypeEffectiveness(type,defender.species.types.filter(t=>!ignoreGhost||t!=='Ghost'));
    return A.guard(defender,attacker,'Wonder Guard')&&effect<=1 ? 0 : effect;
  }

  function executeSingleAction(attacker, defender, moveSlot, fx={}) {
    const CData = PokeEco.CombatData;
    const logs = [];
    if (!attacker || !defender || attacker.mon.hp <= 0 || defender.mon.hp <= 0) return logs;

    if (moveSlot?.id==='struggle' && actionSlots(attacker)[0]?.id!=='struggle') return logs;
    if(attacker.disabled&&attacker.disabled===moveSlot?.id)return ['That move is disabled.'];
    const stop=A.before(attacker,moveSlot,logs,fx);
    if(stop)return logs.concat(attacker.name+' '+stop);
    if (moveSlot?.id!=='struggle' && moveSlot?.pp===0) return logs;
    if (attacker.mon.status === 'FRZ') {
      if (Math.random() >= 0.2) {fx.stoppedBy='frz';return [attacker.name + ' is frozen solid!'];}
      attacker.mon.status = null;
      logs.push(attacker.name + ' thawed out!');
    }
    // Sleep check
    if (attacker.mon.status === 'SLP') {
      if (attacker.sleepTurns > 0) {
        attacker.sleepTurns -= A.has(attacker,'Early Bird')?2:1;
        fx.stoppedBy='slp';
        logs.push(attacker.name + ' is fast asleep!');
        return logs;
      }
      attacker.mon.status = null;
      logs.push(attacker.name + ' woke up!');
    }

    // Paralysis 25% full-para check
    if (attacker.mon.status === 'PAR' && Math.random() < 0.25) {
      fx.stoppedBy='par';
      logs.push(attacker.name + ' is paralyzed and can\'t move!');
      return logs;
    }

    const mv = A.move(attacker,(moveSlot && CData.MOVES[moveSlot.id]) || CData.MOVES.tackle);
    if (mv.id!=='struggle' && moveSlot && moveSlot.pp>0)moveSlot.pp=Math.max(0,moveSlot.pp-(A.has(defender,'Pressure')&&!mv.healPct&&mv.statChange?.target!=='self'?2:1));
    logs.push(attacker.name + ' used ' + mv.name + '!');
    fx.category=mv.cat || 'status';
    fx.type=mv.type;
    const block=()=>{fx.blocked=true;return logs;};

    if(mv.id==='reflect'){
      attacker.screen=5;return logs.concat('Reflect softened physical attacks!');
    }
    if(mv.id==='explosion'){
      if(A.has(attacker,'Damp')||A.guard(defender,attacker,'Damp'))return block().concat('Damp prevented the explosion!');
      attacker.mon.hp=0;
    }
    if (mv.splash) {
      logs.push('But nothing happened!');
      return logs;
    }

    // Self-healing / Self-buff moves never miss
    const isSelfTarget = !!(mv.healPct || (mv.statChange && mv.statChange.target === 'self'));
    if (!isSelfTarget && mv.id!=='struggle' && mv.id!=='shock_wave' && Math.random() * 100 > A.accuracy(attacker,defender,mv)) {
      logs.push(attacker.name + '\'s attack missed!');
      fx.miss=true;
      return logs;
    }

    if(!isSelfTarget&&mv.cat==='status'&&A.guard(defender,attacker,'Magic Bounce')){
      fx.reflected=true;
      logs.push('Magic Bounce reflected the move!');
      [attacker,defender]=[defender,attacker];
    }
    if(!isSelfTarget){
      if(mv.id==='roar'){
        if(A.guard(defender,attacker,'Suction Cups','Soundproof'))return block().concat(A.raw(defender)+' kept '+defender.name+' in place!');
        fx.roar=true;
        return logs;
      }
      if(['growl','sing'].includes(mv.id)&&A.guard(defender,attacker,'Soundproof')||
        mv.id.endsWith('_powder')&&A.guard(defender,attacker,'Overcoat'))return block().concat(A.raw(defender)+' blocked it!');
      if(['gust','silver_wind'].includes(mv.id)&&A.guard(defender,attacker,'Wind Rider')){
        A.change(defender,'atk',1,null,logs);return block();
      }
      if(A.absorbs(defender,attacker,mv.type,logs))return block();
    }
    if(mv.selfSleep&&A.protectedStatus(attacker,'SLP'))return logs.concat('But it failed!');
    // Healing move (Recover / Rest)
    if (mv.healPct) {
      const healAmt = Math.max(1, Math.round(attacker.mon.maxHp * (mv.healPct / 100)));
      attacker.mon.hp = Math.min(attacker.mon.maxHp, attacker.mon.hp + healAmt);
      if (mv.selfSleep) {
        attacker.mon.status = 'SLP';
        attacker.sleepTurns = 2;
        logs.push(attacker.name + ' fell asleep and regained full HP!');
      } else {
        logs.push(attacker.name + ' restored its HP!');
      }
      return logs;
    }

    // Pure Stat Change move
    if (mv.statChange) {
      const tgt = mv.statChange.target === 'self' ? attacker : defender;
      if(A.change(tgt,mv.statChange.stat,mv.statChange.delta,attacker,logs)===false)return block();
      if(mv.id==='calm_mind')A.change(tgt,'spd',1,attacker,logs);
      return logs;
    }
    if (mv.cat==='status'&&mv.status){
      if(mv.id==='thunder_wave'&&defender.species.types.includes('Ground')||
        !A.status(defender,mv.status,attacker,logs)){
        if(!defender.mon.status)fx.blocked=true;
        logs.push('It had no effect!');
      }
      else if(mv.id==='toxic')defender.toxicTurn=1;
      return logs;
    }

    // Damaging Move (Official Gen 3/4 Damage Formula!)
    const eff = attackEffect(mv.type, defender,attacker);
    if (eff === 0) {
      fx.blocked=true;
      logs.push(defender.species.id===292 ? 'Wonder Guard protected ' + defender.name + '!' : 'It doesn’t affect ' + defender.name + '...');
      return logs;
    }

    const isPhys = mv.cat === 'physical';
    let atkStat = isPhys ? attacker.stats.atk * stageMult(attacker.stages.atk) : attacker.stats.spa * stageMult(attacker.stages.spa);
    const defStat = A.has(attacker,'Unaware')?defender.stats[isPhys?'def':'spd']:isPhys ? defender.stats.def * stageMult(defender.stages.def) : defender.stats.spd * stageMult(defender.stages.spd);
    if(A.guard(defender,attacker,'Unaware'))atkStat=attacker.stats[isPhys?'atk':'spa'];
    if (isPhys && attacker.mon.status === 'BRN'&&!A.has(attacker,'Guts')) atkStat *= 0.5;

    const stab = attacker.species.types.includes(mv.type)?A.has(attacker,'Adaptability')?2:1.5:1;
    const critChance=A.guard(defender,attacker,'Shell Armor','Battle Armor')?0:(mv.highCrit ? .125 : .0625)*(A.has(attacker,'Super Luck')?2:1);
    const isCrit = Math.random() < critChance;
    const critMult = isCrit ? (A.has(attacker,'Sniper')?2.25:1.5) : 1.0;
    const randRoll = 0.85 + Math.random() * 0.15;

    const baseDmg = (((2 * attacker.level / 5 + 2) * (mv.power || 40) * (atkStat / Math.max(1, defStat))) / 50) + 2;
    let dmg = Math.max(1, Math.floor(baseDmg * A.damage(attacker,defender,mv,eff) * (fx.enraged?1.15:1) * stab * eff * critMult * randRoll));

    if(defender.mon.hp===defender.mon.maxHp&&dmg>=defender.mon.hp&&A.guard(defender,attacker,'Sturdy')){
      dmg=defender.mon.hp-1;logs.push('Sturdy kept '+defender.name+' standing!');
    }
    const hits=mv.multi?(A.has(attacker,'Skill Link')?5:[2,2,2,3,3,3,4,5][Math.floor(Math.random()*8)]):1;
    let hpLost=0,hitsLanded=0;
    for(let i=0;i<hits&&defender.mon.hp;i++){
      let loss=Math.min(defender.mon.hp,dmg);
      if(loss===defender.mon.hp&&defender.item==='focus_band'&&Math.random()<.1){
        loss--;logs.push('Focus Band let '+defender.name+' hang on!');
      }
      defender.mon.hp-=loss;hpLost+=loss;hitsLanded++;
    }
    if(mv.multi){logs.push('Hit '+hitsLanded+' times!');dmg=hpLost;}
    dmg=hpLost;
    fx.effect=eff;
    fx.critical=isCrit;
    if (isCrit) logs.push('A critical hit!');
    if (eff >= 2) logs.push('It\'s super effective! (-' + dmg + ' HP)');
    else if (eff <= 0.5) logs.push('It\'s not very effective... (-' + dmg + ' HP)');
    else logs.push('Dealt ' + dmg + ' damage!');

    if (mv.id==='struggle') {
      const recoil=Math.max(1,Math.round(attacker.mon.maxHp/4));
      attacker.mon.hp=Math.max(0,attacker.mon.hp-recoil);
      logs.push(attacker.name+' was hurt by recoil! (-'+recoil+' HP)');
    }

    // Drain healing (Mega Drain)
    if(mv.drainPct&&A.guard(defender,attacker,'Liquid Ooze')){
      if(!A.has(attacker,'Magic Guard'))attacker.mon.hp=Math.max(0,attacker.mon.hp-Math.ceil(hpLost*mv.drainPct/100));
      logs.push('Liquid Ooze spoiled the drain!');
    }else if (mv.drainPct && hpLost > 0 && attacker.mon.hp > 0 && attacker.mon.hp < attacker.mon.maxHp) {
      const drained = Math.min(attacker.mon.maxHp - attacker.mon.hp, Math.max(1, Math.floor(hpLost * mv.drainPct / 100)));
      fx.drain=true;
      attacker.mon.hp += drained;
      logs.push(attacker.name + ' drained ' + drained + ' HP!');
    }

    if (defender.mon.status === 'FRZ' && mv.type === 'Fire' && dmg > 0) {
      defender.mon.status = null;
      logs.push(defender.name + ' thawed out!');
    }
    A.after(attacker,defender,mv,hpLost,isCrit,logs);
    return logs;
  }

  // One tick per turn in combat or per breakout in capture.
  function applyPoisonTick(mon) {
    if (mon?.status !== 'PSN' || !(mon.hp > 0)) return 0;
    const damage = Math.min(mon.hp, Math.max(1, Math.floor(mon.maxHp / 8)));
    mon.hp -= damage;
    return damage;
  }

  function applyEndOfTurnStatus(unit) {
    const logs = [];
    if (!unit || unit.mon.hp <= 0) return logs;
    if(A.has(unit,'Poison Heal')&&unit.mon.status==='PSN'){
      unit.mon.hp=Math.min(unit.mon.maxHp,unit.mon.hp+Math.max(1,Math.floor(unit.mon.maxHp/8)));
      return [unit.name+' recovered with Poison Heal!'];
    }
    if(A.has(unit,'Magic Guard'))return logs;
    if (unit.mon.status === 'BRN') {
      const dmg = Math.max(1, Math.floor(unit.mon.maxHp / 16));
      unit.mon.hp = Math.max(0, unit.mon.hp - dmg);
      logs.push(unit.name + ' was hurt by its burn! (-' + dmg + ' HP)');
    } else if (unit.mon.status === 'PSN') {
      let dmg;
      if(unit.toxicTurn){
        dmg=Math.min(unit.mon.hp,Math.max(1,Math.floor(unit.mon.maxHp*unit.toxicTurn/16)));
        unit.mon.hp-=dmg;
        unit.toxicTurn=Math.min(15,unit.toxicTurn+1);
      }else dmg=applyPoisonTick(unit.mon);
      logs.push(unit.name + ' was hurt by poison! (-' + dmg + ' HP)');
    }
    return logs;
  }

  function finishTurn(p,f){
    const logs=[];
    for(const u of [p,f])logs.push(...A.end(u),...applyEndOfTurnStatus(u));
    if(p.field?.turns>0&&!--p.field.turns)logs.push('The weather returned to normal.');
    return logs;
  }
  function chooseAiMove(attacker, defender) {
    const CData = PokeEco.CombatData;
    const slots = actionSlots(attacker).filter(s=>s.pp>0);
    const fallback=slots.find(s=>s.id==='struggle');
    if(fallback)return fallback;

    let best = slots[0];
    let bestScore = -1;
    slots.forEach(function (s) {
      const mv = CData.MOVES[s.id];
      if (!mv) return;
      let score = mv.id==='roar'||mv.id==='reflect'&&attacker.screen?-1:10;
      if (mv.power > 0) {
        const eff = attackEffect(mv.type, defender,attacker);
        const stab = attacker.species.types.indexOf(mv.type) !== -1 ? 1.5 : 1.0;
        score = (mv.id==='explosion'&&attacker.mon.hp>attacker.mon.maxHp/4?0:mv.power)*(mv.multi?A.has(attacker,'Skill Link')?5:3:1)* eff * stab * (0.9 + Math.random() * 0.2);
      } else if (mv.healPct && attacker.mon.hp < attacker.mon.maxHp * 0.45) {
        score = 95;
      } else if (mv.status && !defender.mon.status && Math.random() < 0.35) {
        score = 65;
      }
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    });
    return best;
  }

  // Compare available attacks without consuming PP or rolling combat outcomes.
  function likelyHit(a, d) {
    let hit = 0;
    for (const slot of actionSlots(a)) {
      const mv = PokeEco.CombatData.MOVES[slot.id];
      if (!slot.pp || !mv?.power) continue;
      const physical = mv.cat === 'physical';
      const attack = physical ? 'atk' : 'spa', defense = physical ? 'def' : 'spd';
      const atk = a.stats[attack] * stageMult(a.stages[attack]) * (physical && a.mon.status === 'BRN' ? .5 : 1);
      const def = d.stats[defense] * stageMult(d.stages[defense]);
      const base = (2*a.level/5 + 2)*mv.power*atk/Math.max(1,def)/50 + 2;
      const stab = a.species.types.includes(mv.type) ? 1.5 : 1;
      hit = Math.max(hit, base * stab * attackEffect(mv.type,d,a) * .925 * (mv.acc || 100)/100);
    }
    return hit;
  }

  function chooseAiSwitch(party, active, foe, forced, between=false) {
    let best = -1, threshold = -Infinity;
    function matchup(unit, switching) {
      const incoming = likelyHit(foe,unit);
      const hp = unit.mon.hp - (switching ? incoming : 0);
      if (hp <= 0) return -Infinity;
      const readiness = ['SLP','FRZ'].includes(unit.mon.status) ? .18 : unit.mon.status ? .8 : 1;
      const offense = Math.min(1,likelyHit(unit,foe)/Math.max(1,foe.mon.hp));
      return readiness * (.04 + offense) / (.12 + incoming/hp);
    }
    if(!forced&&!between&&A.trapped(active,foe))return -1;
    if (!forced) {
      if (getEffectiveSpeed(active) >= getEffectiveSpeed(foe) && likelyHit(active,foe) >= foe.mon.hp &&
          !['SLP','FRZ'].includes(active.mon.status)) return -1;
      // A voluntary switch costs a turn. Require a clear advantage.
      threshold = matchup(active,false)*(between?1.12:1.6);
    }
    party.forEach((mon,i) => {
      if (!mon || mon === active.mon || mon.hp === 0) return;
      const candidate = createBattleUnit(mon,true);
      imposter(candidate,foe);
      const score = matchup(candidate,!forced&&!between);
      if (score > threshold) { threshold = score; best = i; }
    });
    return best;
  }

  function victoryAwards(party, winner, defeated, trainer, share, field = false) {
    const amount = Math.floor(calculateVictoryXp(defeated, trainer) / (field ? 2 : 1));
    const eligible=(share?party:[winner]).filter(m=>m && m.hp>0 && m.level<100);
    const each=Math.max(1,Math.round(amount/Math.sqrt(Math.max(1,eligible.length))));
    return eligible.map(mon=>({mon,xp:each}));
  }

  function leaderSupplies(gym){
    if(!gym?.final||!(gym.index>=3))return {};
    return gym.index>=6?{hyper_potion:2}:{super_potion:1};
  }
  function chooseAiHealingItem(mon, bag) {
    if (!mon || !bag || mon.hp <= 0) return null;
    const cure = { PSN: 'antidote', SLP: 'awakening', PAR: 'paralyze_heal', BRN:'burn_heal', FRZ:'ice_heal' }[mon.status];
    if (cure && bag[cure] > 0) return cure;
    if (mon.status && (bag.full_heal || 0) > 0) return 'full_heal';
    const hpFrac = mon.maxHp > 0 ? (mon.hp / mon.maxHp) : 1;
    if (hpFrac > 0.35) return null;
    const missing = mon.maxHp - mon.hp;
    if (missing > 120 && bag.max_potion > 0) return 'max_potion';
    if (missing >= 85 && (bag.hyper_potion || 0) > 0) return 'hyper_potion';
    if (missing >= 38 && (bag.super_potion || 0) > 0) return 'super_potion';
    if ((bag.potion || 0) > 0) return 'potion';
    if ((bag.super_potion || 0) > 0) return 'super_potion';
    if ((bag.hyper_potion || 0) > 0) return 'hyper_potion';
    if (bag.max_potion > 0) return 'max_potion';
    return null;
  }

  function calculateVictoryXp(defeatedMon, isTrainerBattle) {
    const sp = PokeEco.Data.SPECIES_BY_ID[defeatedMon.speciesId];
    const baseExp = sp?.baseXp || sp?.baseExp || 64;
    const lv = defeatedMon.level || 5;
    // Boost active training without changing saved XP or the level thresholds.
    const training=1+Math.min(1,Math.max(0,lv-12)/40);
    const wild = Math.round(1.35 * Math.max(12, Math.round(baseExp * lv * training / 9.5)));
    return isTrainerBattle ? Math.round(wild * 1.5) : wild;
  }

  function getFirstHealthyPartyIndex(party) {
    if (!Array.isArray(party)) return -1;
    for (let i = 0; i < party.length; i++) {
      ensureCombatState(party[i]);
      if (party[i].hp > 0) return i;
    }
    return -1;
  }

  function ppRecovery(mon,item,unit) {
    if(!item?.restorePp || !mon || mon.hp<=0)return 0;
    const moves=unit?.mon===mon ? battleMoves(unit) : mon.moves;
    return (moves||[]).reduce((sum,m)=>sum+(m?Math.min(item.restorePp,Math.max(0,m.maxPp-m.pp)):0),0);
  }

  function canUseMedicine(mon, item, unit) {
    if (!mon || !item || item.category !== 'medicine') return false;
    if (item.levelUp) return !unit && mon.level>=1 && mon.level<100;
    if (item.restorePp) return ppRecovery(mon,item,unit)>0;
    if (item.revive) return mon.hp === 0 && mon.maxHp > 0;
    const treats = item.cureStatus === true || item.cureStatus === mon.status;
    return mon.hp > 0 && !!(((item.healHp || item.healFull) && mon.hp < mon.maxHp) || (treats && mon.status));
  }

  function useMedicine(mon, item, bag, unit) {
    if (!canUseMedicine(mon, item, unit) || !(bag[item.id] > 0)) return false;
    if(item.levelUp){
      mon.level++;mon.xp=0;ensureCombatState(mon);
    }
    if(item.restorePp){
      const copied=unit?.mon===mon && unit.copiedMoves;
      for(const m of copied || mon.moves){
        if(!m)continue;
        m.pp=Math.min(m.maxPp,m.pp+item.restorePp);
        if(!copied && mon.moveBook)mon.moveBook[m.id]=m.pp;
      }
    }
    if (item.revive) mon.hp = Math.max(1, Math.floor(mon.maxHp / 2));
    if (item.healFull) mon.hp = mon.maxHp;
    if (item.healHp) mon.hp = Math.min(mon.maxHp, mon.hp + item.healHp);
    if (item.cureStatus || item.revive) mon.status = null;
    bag[item.id] -= 1;
    return true;
  }

  function trainerPrize(team){
    const level=Math.max(5,Math.round(team.reduce((sum,m)=>sum+m.level,0)/team.length));
    return {coins:120+Math.min(level,18)*18+Math.max(0,level-18)*9,balls:level>=16?1:2};
  }
  function trainerPenalty(save,battle){
    if(battle.mode!=='trainer' || !battle.trainerNpc || !battle.foeTeam?.length)return 0;
    const rate=battle.trainerNpc.gym?.final?1:.5;
    return Math.min(Math.floor(trainerPrize(battle.foeTeam).coins*rate),
      Math.floor(Math.max(0,save.pokedollars||0)/10));
  }
  function wipePenalty(save,battle){
    const cash=Math.max(0,save.pokedollars||0);
    const prize=trainerPrize(battle.foeTeam?.length?battle.foeTeam:[battle.foeUnit?.mon||{level:5}]).coins;
    const base=battle.trainerNpc?.gym?.final?prize:prize/2;
    return Math.min(Math.ceil(base*1.5),Math.ceil(cash*.15),cash);
  }
  function settleTrainerLoss(save,battle,wiped=false){
    if(battle.lossPaid===undefined){
      battle.lossPaid=wiped?wipePenalty(save,battle):trainerPenalty(save,battle);
      if(battle.lossPaid)save.pokedollars-=battle.lossPaid;
    }
    return battle.lossPaid;
  }

  PokeEco.Combat = {
    finishTurn, swapMove, benchMove, canUseMedicine, useMedicine, ppRecovery, actionSlots,
    calcStats: calcStats,
    ensureCombatState: ensureCombatState,
    healPokemonFull: healPokemonFull,
    wakeDuringCapture(mon,breakout,rng=Math.random){
      if(mon?.status!=='SLP'||(!breakout&&rng()>=.05))return false;
      mon.status=null;
      return true;
    },
    healPartyFull: healPartyFull,
    applyPassiveHpRegen: applyPassiveHpRegen,
    getTypeEffectiveness: getTypeEffectiveness, trainerLevel, trainerDifficulty, trainerPrize, trainerPenalty, wipePenalty, settleTrainerLoss,
    ringPause, computeWildCatchBonus: computeWildCatchBonus,
    createBattleUnit: createBattleUnit,
    createWildBattleMon: createWildBattleMon,
    pickRandomTrainerName: pickRandomTrainerName,
    createTrainerTeam, createBugCatcherTeam: createTrainerTeam,
    getEffectiveSpeed: getEffectiveSpeed,
    executeSingleAction: executeSingleAction,
    applyPoisonTick,
    applyEndOfTurnStatus: applyEndOfTurnStatus,
    chooseAiSwitch, victoryAwards, imposter, battleMoves, gymOpponent,
    chooseAiMove: chooseAiMove,
    attackEffect,
    leaderSupplies,chooseAiHealingItem,
    calculateVictoryXp: calculateVictoryXp,
    getFirstHealthyPartyIndex: getFirstHealthyPartyIndex
  };
})(window);
