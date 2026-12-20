(function (global) {
  'use strict';
  const { Data } = global.PokeEco;
  const pockets = {
    all: 'All', field: 'Field Gear', ball: 'Poké Balls', berry: 'Berries & Treats', medicine: 'Medicine',
    gear: 'Held & Stones', fossil: 'Fossils', treasure: 'Treasures'
  };
  // The same allowlist gates the grid and the in-encounter purchase path.
  const stock = {
    poke_ball: 0, great_ball: 30, ultra_ball: 110,
    razz_berry: 0, pinap_berry: 0,
    potion: 'battle', antidote: 10, awakening: 10, paralyze_heal: 10, super_potion: 20,
    full_heal: 75, revive: 'battle', hyper_potion: 90, max_potion: 150,
    fishing_lure: 'rod', fishing_lure_pack: 'rod', repel: 0, super_repel: 50, honey_lure: 60
  };
  const rods = { old_rod: 1, good_rod: 30, super_rod: 75 };
  function caught(save) {
    return Data.SPECIES_LIST.reduce((n, sp) => n + (save.pokedex?.[sp.id]?.caught ? 1 : 0), 0);
  }
  function canBuy(save, id) {
    if (!save?.started || !Object.prototype.hasOwnProperty.call(stock, id)) return false;
    if (stock[id] === 'battle') return !!save.battleKit;
    if (stock[id] === 'rod') return Object.keys(rods).some(key => save.bag[key] > 0);
    return !!save.dexGifts?.[id] || caught(save) >= stock[id];
  }
  const moneyAdvice = 'Short on money? Transfer Pokémon to me, win trainer battles or sell treasures at the Mart.';
  function moneyTip(save) {
    if (save.pokenavInbox?.some(m => !m.read && m.id?.startsWith('oak_money_'))) return false;
    return addMessage(save, 'oak_money_' + global.PokeEco.Storage.getTodayKey(), 'Professor Oak',
      'Earning Pokédollars', moneyAdvice);
  }
  function movesUnlocked(mon, before) {
    const sp = Data.SPECIES_BY_ID[mon.speciesId];
    const { getMoveLibrary } = global.PokeEco.CombatData;
    const old = new Set(getMoveLibrary(sp,before).map(m=>m.id));
    return getMoveLibrary(sp,mon.level).filter(m=>!old.has(m.id)).map(m=>m.id);
  }
  function levelNews(mon, before, ids=movesUnlocked(mon,before)) {
    const sp = Data.SPECIES_BY_ID[mon.speciesId];
    const unlocked = ids.map(id=>global.PokeEco.CombatData.MOVES[id].name);
    return (mon.nickname || sp.name) + ' reached Lv. ' + mon.level + '!' +
      (unlocked.length ? ' New moves available — ' + unlocked.join(', ') + '.' : '');
  }
  function reportLevel(save, mon, before) {
    if (!mon || !(mon.level > before)) return false;
    if (!mon.moves?.length) mon.moves=global.PokeEco.CombatData.getLevelUpMoves(Data.SPECIES_BY_ID[mon.speciesId],before);
    global.PokeEco.Combat.ensureCombatState(mon);
    const newMoveIds = movesUnlocked(mon,before);
    const id='level_'+mon.uid+'_'+mon.level;
    const inbox=save.pokenavInbox ||= [];
    if (inbox.some(m=>m.id===id || m.team?.some(row=>row.id===id))) return false;
    const now=Date.now(), line={id, monUid:mon.uid,newMoveIds,body:levelNews(mon,before,newMoveIds)};
    const group=inbox.find(m=>m.team && now-m.created<7000);
    if(group) {
      group.team.push(line);
      group.body=group.team.map(r=>r.body).join('\n');
      if (newMoveIds.length) group.read=false;
      return true;
    }
    return addMessage(save,id,'PokéNav Reports','Team update',line.body,{
      levelReport:true,newMoveIds,monUid:mon.uid,contact:'reports',team:[line],created:now,read:!newMoveIds.length
    });
  }
  // The regular evolution picker remains the authority. A save may be triggered
  // by a GPS update, so only rebuild options when relevant inputs change.
  const checkedEvolution = new WeakMap();
  function reportEvolutions(save, env) {
    if (!save?.started || !save.bag) return false;
    const inventory = Object.keys(save.bag).filter(id => (id.endsWith('_stone') || id === 'linking_cord' || id === 'prism_scale') && save.bag[id]>0).sort().join(',');
    const conditions = inventory + '/' + env?.time;
    const removed = new Set((save.pokenavInbox || []).filter(m=>m.evolutionReport).map(m=>m.monUid));
    let changed = false;
    for (const group of [save.party,save.box]) for (const mon of group || []) {
      if (!mon?.uid) continue;
      removed.delete(mon.uid);
      const stage = mon.everstoneEvolved && mon.statOverrideSpeciesId || mon.speciesId;
      if (!Data.SPECIES_BY_ID[stage]?.evo && !mon.evolutionNotice) continue;
      const inputs = [stage,mon.level,mon.friendship,mon.heldItem,mon.nature,conditions].join(':');
      if (checkedEvolution.get(mon) === inputs) continue;
      checkedEvolution.set(mon,inputs);
      const ready = global.PokeEco.Ecology.getEvolutionOptions(mon,save.bag,env).filter(o=>o.ready);
      const previous = mon.evolutionNotice || [];
      const available = ready.map(o=>o.toId);
      const newlyReady = ready.some(o=>!previous.includes(o.toId));
      if (!newlyReady && previous.length === available.length) continue;
      changed = true;
      mon.evolutionNotice = available;
      // Keep a single actionable report per individual, including split evolutions.
      const id = 'evolution_' + mon.uid;
      save.pokenavInbox = (save.pokenavInbox || []).filter(m => m.id !== id);
      if (!available.length) continue;
      const name = mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name;
      addMessage(save,id,'PokéNav Reports','Ready to evolve!',
        name + ' (Lv. ' + mon.level + ') can evolve into ' + ready.map(o=>o.toName).join(' or ') + '!',
        {contact:'reports',evolutionReport:true,monUid:mon.uid,read:!newlyReady});
    }
    removed.delete(save.caretakerStay?.mon?.uid);
    if (removed.size) {
      save.pokenavInbox = save.pokenavInbox.filter(m=>!m.evolutionReport || !removed.has(m.monUid));
      changed = true;
    }
    if (changed) global.PokeEco.Mail?.trimHistory(save,'reports');
    return changed;
  }

  function purchase(save, id, qty) {
    if (!canBuy(save, id) || !Number.isInteger(qty) || qty < 1 || qty > 99) return null;
    const cost = Data.ITEMS[id].price * qty;
    if (!(cost > 0 && save.pokedollars >= cost)) return null;
    save.pokedollars -= cost;
    addStock(save, id, qty);
    const bonus = id === 'poke_ball' ? Math.floor(qty / 10) : 0;
    if (bonus) save.bag.premier_ball = (save.bag.premier_ball || 0) + bonus;
    return { cost, bonus };
  }
  function nextRod(save) {
    return Object.keys(rods).find(id => !(save.bag[id] > 0));
  }
  const waterGoals = { old_rod: 1, good_rod: 12, super_rod: 25 };
  const roles = { fisherman: 'Fisherman', bug_catcher: 'Bug Catcher' };
  function countType(save, type) {
    return Data.SPECIES_LIST.filter(sp => save.pokedex?.[sp.id]?.caught && !(type === 'Water' && save.pokedex[sp.id].starterOnly) && sp.types.includes(type)).length;
  }
  function addMessage(save, id, sender, title, body, extra) {
    save.pokenavInbox ||= [];
    if (save.pokenavInbox.some(m => m.id === id)) return false;
    save.pokenavInbox.unshift({ id, sender, title, body, date: global.PokeEco.Storage.getTodayKey(), read: false, ...extra });
    if (extra?.levelReport) global.PokeEco.Mail?.trimHistory(save,'reports');
    return true;
  }
  function finishBattle(save, mode, outcome) {
    if (!save.started || save.battleKit || !['wild','trainer'].includes(mode) || !(['win','loss'].includes(outcome) || (mode === 'wild' && outcome === 'caught'))) return false;
    save.battleKit = true;
    addStock(save, 'potion', 5);
    addStock(save, 'revive', 4);
    addMessage(save, 'oak_battle_kit', 'Professor Oak', 'Your first battle',
      'How did it go? I’ve sent five Potions and four Revives. A Revive brings a fainted Pokémon back to half health. A Potion restores 20 HP. You can buy both at the Mart now.');
    return true;
  }
  const CONTACT_DELAY_MS=30000;
  function queueContact(save,id,sender,title,body,extra) {
    const pending=save.pendingContacts ||= [];
    if(!pending.some(m=>m.id===id)) pending.push({id,sender,title,body,extra,due:Date.now()+CONTACT_DELAY_MS});
  }
  function deliverContacts(save,now=Date.now()) {
    let changed=false;
    save.pendingContacts=(save.pendingContacts||[]).filter(m=>{
      if(m.due>now) return true;
      addMessage(save,m.id,m.sender,m.title,m.body,m.extra);
      changed=true;
      return false;
    });
    return changed;
  }
  function meet(save, npc, won) {
    if (npc?.kind === 'fisherman' && !won) return false;
    if (!npc || !roles[npc.kind] || save.contacts?.[npc.kind]) return false;
    save.contacts ||= {};
    const sender = roles[npc.kind] + ' ' + npc.name;
    save.contacts[npc.kind] = sender;
    queueContact(save, 'met_' + npc.kind, sender, 'New contact',
      npc.kind === 'fisherman' ? 'You can battle, I’ll give you that! Bring me news of the Water Pokémon you catch. I have a few more tricks to teach you.'
        : 'That was SO close! I almost dropped my net! Wanna go bug hunting with me?', { contact: npc.kind, assignment: npc.kind === 'fisherman' ? 'old_rod' : 'bug_survey' });
    return true;
  }
  // The first page retains the original ID and reward. Once the notebook
  // fills up, fresh catches let the survey continue even on a complete Dex.
  const bugGoals = [3,6,10,15,21,28];
  function bugPage(save) {
    return save.bugSurveyPage ?? (save.bugSurveyComplete ? 1 : 0);
  }
  function bugTask(save, page = bugPage(save)) {
    const repeat = page >= bugGoals.length;
    const need = repeat ? Math.min(30, 8 + (page-bugGoals.length)*2) : bugGoals[page];
    const count = repeat ? (save.bugSurveyCatches || 0) : countType(save,'Bug');
    const balls = Math.min(15,5 + 2*page), lures = Math.min(5,Math.max(0,page-2));
    const reward = balls + ' Poké Balls' + (lures ? ' + ' + lures + ' Lure Ball' + (lures===1?'':'s') : '');
    const detail = repeat ? 'Catch ' + need + ' more wild Bug Pokémon. I wanna see how many we can find! Repeats count!'
      : 'Help me draw ' + need + ' different Bug Pokémon in my notebook! Evolutions count too!';
    return {id:page ? 'bug_survey_' + (page+1) : 'bug_survey', page, type:'Bug', need, count, balls, lures,
      total:0, registered:caught(save), reward, detail, ready:count>=need,
      progress:(repeat?'New Bug catches ':'Bug species ') + Math.min(count,need) + '/' + need};
  }
  function carePack(save) {
    const today = global.PokeEco.Storage.getTodayKey();
    if (!save.started || save.lastPokeCenterGiftDate === today) return false;
    save.lastPokeCenterGiftDate = today;
    addStock(save,'potion',2);
    addStock(save,'revive',1);
    return true;
  }
  function mission(save, kind) {
    if (!roles[kind] || !save.contacts?.[kind]) return null;
    if (kind === 'bug_catcher') return bugTask(save);
    const id = nextRod(save);
    if (!id) return null;
    const type = 'Water';
    const need = waterGoals[id];
    const total = rods[id];
    const count = countType(save, type);
    const registered = caught(save);
    const reward = Data.ITEMS[id].name;
    const ready = count >= need && registered >= total;
    const progress = type + ' species ' + Math.min(count, need) + '/' + need +
      (total ? ' · Pokédex ' + Math.min(registered, total) + '/' + total : '');
    return { id, type, need, total, count, registered, reward, ready, progress };
  }
  function claimRod(save, id) {
    const m = mission(save, 'fisherman');
    if (!save.started || !m?.ready || m.id !== id) return false;
    const first = !canBuy(save, 'fishing_lure');
    save.bag[id] = 1;
    addStock(save, 'fishing_lure', 5);
    if (first) addMessage(save, 'oak_rod_stock', 'Professor Oak', 'Fishing Lures unlocked',
      'Your first rod! The Mart now sells Fishing Lures individually and in packs of five. Use one lure per cast at ripples.');
    return true;
  }
  function claimSurvey(save, id = 'bug_survey') {
    const m = mission(save, 'bug_catcher');
    if (!save.started || !m?.ready || id !== m.id) return false;
    save.bugSurveyComplete = true;
    save.bugSurveyPage = m.page + 1;
    save.bugSurveyCatches = 0;
    addStock(save,'poke_ball',m.balls);
    if (m.lures) addStock(save,'lure_ball',m.lures);
    return true;
  }
  function recordBugCatch(save) {
    if (bugPage(save) < bugGoals.length || !save.contacts?.bug_catcher) return;
    const m = bugTask(save);
    if (m.ready) return;
    save.bugSurveyCatches = m.count + 1;
    if (save.bugSurveyCatches === m.need) sync(save);
  }
  function addStock(save, id, qty) {
    const key = id === 'fishing_lure_pack' ? 'fishing_lure' : id;
    save.bag[key] = (save.bag[key] || 0) + qty * (key === id ? 1 : 5);
  }
  function milestones() {
    return Object.entries(stock).filter(([,n]) => typeof n === 'number' && n > 0).sort((a,b) => a[1]-b[1]);
  }
  // Permanent receipts are independent of inbox retention and current inventory.
  function sync(save) {
    if (!save?.started) return false;
    const registered = caught(save);
    let changed = false;
    save.dexGifts ||= {};
    for (const [id, n] of milestones()) {
      if (n > registered || save.dexGifts[id]) continue;
      const item = Data.ITEMS[id];
      save.dexGifts[id] = true;
      addStock(save, id, 1);
      const explanation = { great_ball: 'It catches Pokémon more reliably than a Poké Ball.',
        ultra_ball: 'It’s even stronger than a Great Ball. Save one for a difficult catch!' }[id] || item.desc;
      addMessage(save, 'gift_' + id, 'Professor Oak', item.name + ' unlocked',
        'You’ve registered ' + n + ' species! The Mart now stocks ' + item.name + '. I’ve put one in your Bag. ' + explanation);
      changed = true;
    }
    for (const kind of Object.keys(roles)) {
      const m = mission(save, kind);
      if (!m?.ready || save.dexGifts[m.id]) continue;
      save.dexGifts[m.id] = true;
      addMessage(save, 'ready_' + m.id, save.contacts[kind], 'Survey complete',
        kind === 'bug_catcher' ? 'YES! Page ' + (m.page+1) + ' is full! Come get your ' + m.reward + '!'
          : 'Now that’s a fine haul. I’ve set the ' + m.reward + ' aside for you.', { contact: kind });
      changed = true;
    }
    return changed;
  }
  function nextUnlock(save) {
    const n = caught(save);
    const next = milestones().find(([id,goal]) => goal > n && !save.dexGifts?.[id]);
    if (!next) return save.battleKit && canBuy(save, 'fishing_lure') ? 'All Poké Mart items unlocked' : 'All species milestones reached';
    const names = milestones().filter(([id,goal])=>goal===next[1] && !save.dexGifts?.[id]).map(([id])=>Data.ITEMS[id].name);
    return (next[1] - n) + ' more ' + (next[1]-n === 1 ? 'entry' : 'entries') + ' for ' + names.join(', ') + ' · ' + n + '/' + next[1];
  }
  global.PokeEco.Progression = { pockets, stock, rods, caught, canBuy, purchase, nextRod, claimRod,
    bugPage, bugTask, recordBugCatch, carePack, waterGoals, roles, finishBattle, meet, queueContact, deliverContacts, CONTACT_DELAY_MS, mission, claimSurvey, nextUnlock, sync, addMessage, levelNews, reportLevel, reportEvolutions, moneyAdvice, moneyTip };
})(window);
