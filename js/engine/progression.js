(function (global) {
  'use strict';
  const { Data } = global.PokeEco;
  const pockets = {
    all: 'All', field: 'Field Gear', ball: 'Poké Balls', berry: 'Berries & Treats', medicine: 'Medicine',
    gear: 'Held & Stones', tm:'TMs', fossil: 'Fossils', treasure: 'Treasures'
  };
  // The same allowlist gates the grid and the in-encounter purchase path.
  const stock = {
    poke_ball: 0, great_ball: 70, ultra_ball: 160,
    razz_berry: 0, pinap_berry: 0, nanab_berry: 0,
    potion: 'battle', elixir: 'battle', antidote: 20, awakening: 20, paralyze_heal: 20, burn_heal: 'battle', ice_heal: 'battle', super_potion: 40,
    full_heal: 115, revive: 'battle', hyper_potion: 135, max_potion: 200,
    magnet_hook: 'rod', fishing_lure: 'rod', fishing_lure_pack: 'rod', repel: 0, super_repel: 85, honey_lure: 100
  };
  const rods = { old_rod: 1, good_rod: 50, super_rod: 100 };
  function caught(save) {
    return Data.SPECIES_LIST.reduce((n, sp) => n + (save.pokedex?.[sp.id]?.caught ? 1 : 0), 0);
  }
  function canBuy(save, id) {
    if(global.PokeEco.Opening?.guided(save))return false;
    if (!save?.started || !Object.prototype.hasOwnProperty.call(stock, id)) return false;
    if (stock[id] === 'battle') return !!save.battleKit;
    if (stock[id] === 'rod') return Object.keys(rods).some(key => save.bag[key] > 0);
    return !!save.dexGifts?.[id] || caught(save) >= stock[id];
  }
  // A single transfer always covers the next basic ball. Higher levels
  // still matter, and bundles retain their existing bonuses.
  const transferValue=mon=>Data.ITEMS.poke_ball.price+Math.max(0,(mon.level||1)-5)*2;
  function fieldAid(s){
    if(!s?.started||s.opening?.stage!=='free'||!s.party.length||s.party.some(m=>m.hp>0))return false;
    // Also recover when restoring a save that was already wiped.
    let changed=global.PokeEco.Opening.health(s);
    if(s.pokedollars>=Data.ITEMS.poke_ball.price || Object.keys(s.bag).some(id=>s.bag[id]>0&&Data.ITEMS[id]?.category==='ball'))return changed;
    if(!s.emergencyBalls){
      s.emergencyBalls=true;
      addStock(s,'poke_ball',3);
      addMessage(s,'oak_spare_balls','Professor Oak','A fresh start',
        'I’ve put three spare Poké Balls in your Bag. Send me a Pokémon for research and I’ll cover at least one more ball.',{contact:'oak',attachments:[{item:'poke_ball',qty:3,gift:true}]});
      changed=true;
    }
    return changed;
  }
  function repairFishing(s){
    if(!s?.started||s.opening?.stage!=='free')return false;
    if(!Object.keys(rods).some(id=>s.bag[id]>0)){
      const id=s.firstWaterCatch||Data.SPECIES_LIST.find(sp=>s.pokedex?.[sp.id]?.wildCaught&&sp.types.includes('Water'))?.id;
      if(id&&!s.fisherIntroPending){
        s.firstWaterCatch=id;s.fisherIntroPending=true;s.opening.fishTime=0;
        return true;
      }
      return false;
    }
    let changed=false;
    if(s.fisherIntroPending){s.fisherIntroPending=false;changed=true}
    if(!s.contacts?.fisherman)return changed;
    const id=nextRod(s);
    if(!id||id==='old_rod')return changed;
    const token=s.missionMail?.[id];
    if(token){
      const mail=s.pokenavInbox.find(m=>m.id===token);
      if(mail&&!mail.read)return changed;
      if(s.pendingContacts?.some(m=>m.id===token))return changed;
      delete s.missionMail[id];changed=true;
    }
    if(!s.pokenavInbox.some(m=>m.starts===id)&&!s.rodLog?.[id]&&!s.rodNotified?.[id]){
      (s.rodNotified??={})[id]=true;
      addMessage(s,'resume_'+id,s.contacts.fisherman,'Back to the water','Let’s get you ready for the '+Data.ITEMS[id].name+'! Check your fishing survey here.',{contact:'fisherman',assignment:id,starts:id});
      changed=true;
    }
    return changed;
  }
  const moneyAdvice = 'Short on money? Transfer Pokémon to me, win trainer battles or sell treasures at the Mart.';
  function moneyTip(save) {
    if(save.moneyAdviceSent || save.pokenavInbox?.some(m=>m.id?.startsWith('oak_money_'))) {
      save.moneyAdviceSent=true;
      return false;
    }
    save.moneyAdviceSent=true;
    return addMessage(save, 'oak_money_first', 'Professor Oak',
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
  function reviewTarget(save,notice) {
    if(!notice?.newMoveIds?.length) return null;
    const mon=[...save.party,...save.box].find(m=>m.uid===notice.monUid);
    if(mon?.moves?.length!==4) return null;
    return notice.newMoveIds.some(id=>Object.hasOwn(mon.moveBook||{},id) && !mon.moves.some(slot=>slot.id===id)) ? mon : null;
  }
  function reportLevel(save, mon, before) {
    if (!mon || !(mon.level > before) || mon.lastLevelNotice===mon.uid+'_'+mon.level) return false;
    global.PokeEco.Journey?.record(save,'level',{amount:mon.level-before});
    if (!mon.moves?.length) mon.moves=global.PokeEco.CombatData.getLevelUpMoves(Data.SPECIES_BY_ID[mon.speciesId],before);
    global.PokeEco.Combat.ensureCombatState(mon);
    const ids=movesUnlocked(mon,before);
    const waiting=ids.filter(id=>!mon.moves.some(slot=>slot.id===id));
    if(ids.length&&save.party?.some(member=>member.uid===mon.uid)){
      const name=mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name;
      const list=keys=>new Intl.ListFormat('en').format(keys.map(id=>global.PokeEco.CombatData.MOVES[id].name));
      const active=ids.filter(id=>!waiting.includes(id));
      const lines=[];
      if(active.length)lines.push(name+' learned '+list(active)+'!');
      if(waiting.length)lines.push('You can now teach '+name+' '+list(waiting)+'. Choose which moves to bring into battle.');
      addMessage(save,'moves_'+mon.uid+'_'+mon.level,'PokéNav Reports',name+' · Lv. '+mon.level,
        lines.join(' '),{contact:'reports',moveReport:true,monUid:mon.uid,newMoveIds:ids});
    }
    const history=save.notificationHistory ||= [];
    history.unshift({ts:Date.now(),variant:'level',msg:levelNews(mon,before,ids),
      monUid:mon.uid,newMoveIds:waiting,pending:true});
    if(history.length>40) history.length=40;
    mon.lastLevelNotice=mon.uid+'_'+mon.level;
    return true;
  }
  // The regular evolution picker remains the authority. A save may be triggered
  // by a GPS update, so only rebuild options when relevant inputs change.
  const checkedEvolution = new WeakMap();
  function completeEvolution(save,mon,fromId,toId,statsOnly=false) {
    if(!statsOnly)global.PokeEco.Journey?.record(save,'evolve');
    const message=save.pokenavInbox?.find(m=>m.evolutionReport && m.monUid===mon.uid);
    if(message) {
      Object.assign(message,{id:'evolved_'+mon.uid+'_'+fromId,title:'Evolution complete',
        evolutionReport:false,completedEvolution:{fromId,toId,shiny:!!mon.shiny},read:true,
        body:(mon.nickname||Data.SPECIES_BY_ID[fromId].name)+(statsOnly?' gained the stats of ':' evolved into ')+Data.SPECIES_BY_ID[toId].name+'!'});
    }
    mon.evolutionNotice=[];
    checkedEvolution.delete(mon);
  }
  function reportEvolutions(save, env) {
    if (!save?.started || !save.bag) return false;
    const inventory = Object.keys(save.bag).filter(id => (id.endsWith('_stone') || id === 'linking_cord' || id === 'prism_scale') && save.bag[id]>0).sort().join(',');
    const conditions = inventory + '/' + env?.time;
    const partner=PokeEco.Storage.partner(save)||save.party?.[0];
    if(save.everstoneGifted==null)save.everstoneGifted=!!(save.bag.everstone||[...(save.party||[]),...(save.box||[])].some(m=>m?.everstoneGifted||m?.everstoneEvolved||m?.heldItem==='everstone')||save.pokenavInbox?.some(m=>m.id?.startsWith('everstone_gift_')));
    const removed = new Set((save.pokenavInbox || []).filter(m=>m.evolutionReport).map(m=>m.monUid));
    let changed = false;
    for (const group of [save.party,save.box]) for (const mon of group || []) {
      if (!mon?.uid) continue;
      removed.delete(mon.uid);
      if(mon.everstoneEvolved){
        // A bound stone follows unambiguous, ordinary level routes only.
        for(let i=0;i<3;i++){
          const choices=PokeEco.Ecology.getEvolutionOptions(mon,save.bag,env);
          const option=choices[0];
          if(choices.length!==1||!option.ready||!option.rule.level||
            option.consumeItemId||option.rule.time||option.rule.friendship||option.rule.held||
            option.rule.branch||option.rule.balance!=null)break;
          PokeEco.Ecology.everstoneEvolvePokemonInstance(mon,option.toId);
          PokeEco.Combat.ensureCombatState(mon);
          changed=true;
        }
      }
      const stage = mon.everstoneEvolved && mon.statOverrideSpeciesId || mon.speciesId;
      if (!Data.SPECIES_BY_ID[stage]?.evo && !mon.evolutionNotice) continue;
      const inputs = [mon===partner,stage,mon.level,mon.friendship,mon.heldItem,mon.nature,conditions].join(':');
      if (checkedEvolution.get(mon) === inputs) continue;
      checkedEvolution.set(mon,inputs);
      const options = global.PokeEco.Ecology.getEvolutionOptions(mon,save.bag,env);
      const ready=options.filter(o=>o.ready);
      const next=options.map(({rule})=>rule.stone||rule.item?.endsWith('_stone')?16:rule.level)
        .filter(Boolean).sort((a,b)=>a-b)[0];
      const gift=partner===mon&&!save.everstoneGifted&&(save.opening&&next?mon.level>=next-1:ready.length>0);
      if(gift){
        save.everstoneGifted=true;
        addStock(save,'everstone',1);
        const name=mon.nickname||Data.SPECIES_BY_ID[mon.speciesId].name;
        const stone=options.some(o=>o.rule.stone||o.rule.item?.endsWith('_stone'));
        const when=next&&mon.level<next?'At level '+next+', ':'';
        const how=stone?' can evolve with a matching stone at level 16 or above.':
          next?' can evolve'+(ready.length||mon.level<next?'':' when the other conditions are right')+'.':' is ready to evolve!';
        addMessage(save,'oak_everstone','Professor Oak','A choice for your partner',
          (stone?'':when)+name+how+' Evolution is your choice. I’ve sent you an Everstone. Choose Keep appearance in your Pokémon’s summary to gain evolved stats while keeping its familiar look. You still need any required items.',
          {contact:'oak',attachments:[{item:'everstone',qty:1,gift:true}]});
      }
      const previous = mon.evolutionNotice || [];
      const available = ready.map(o=>o.toId);
      const newlyReady = ready.some(o=>!previous.includes(o.toId));
      if (!gift && !newlyReady && previous.length === available.length) continue;
      changed = true;
      mon.evolutionNotice = available;
      // Keep a single actionable report per individual, including split evolutions.
      const id = 'evolution_' + mon.uid;
      save.pokenavInbox = (save.pokenavInbox || []).filter(m => m.id !== id);
      if (!available.length) continue;
      const name = mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name;
      addMessage(save,id,'PokéNav Reports','Ready to evolve!',
        name + ' (Lv. ' + mon.level + ') can evolve into ' + ready.map(o=>o.toName).join(' or ') + '!',
        {contact:'reports',evolutionReport:true,monUid:mon.uid,read:!gift&&!newlyReady});
    }
    removed.delete(save.caretakerStay?.mon?.uid);
    for(const stay of save.careStays||[])removed.delete(stay.mon.uid);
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
  const waterGoals = { old_rod: 1, good_rod: 20, super_rod: 35 };
  const trainers = {
    ...PokeEco.FieldRules?.visitors,
    swimmer: {
      name: "Swimmer",
      sheet: "swimmer_m",
      hello: "Race you to that buoy! Oh, you’re here for a battle? Even better.",
      bye: "Whew! I needed that breather halfway through.",
      leave: "One last lap, then I’m heading home. See you by the water!",
      note: "Look for rings on the water. A little twitch is a nibble. Wait for the float to go under before you reel in.",
      greeting: "I’m drying off between laps. How’s the fishing?"
    },
    hiker: {
      name: "Hiker",
      sheet: "hiker",
      hello: "I put my pack down for a minute and a Geodude sat on it. Fancy a battle while I wait?",
      bye: "Ha! That got the little fellow moving.",
      leave: "Better grab my pack while I can. Happy trails!",
      note: "When a rock blocks the path, try Rock Smash. Sometimes the thing hiding inside comes out swinging!",
      greeting: "Just found a good stone to sit on. What’s up?"
    },
    breeder: {
      name: "Pokémon Breeder",
      sheet: "picnicker",
      hello: "I’ve raised this team since they hatched. Want to see the move we practiced this morning?",
      bye: "Did you see how quickly your partner looked back at you? You two make a fine team.",
      leave: "Mine are due a snack. We’ll see you on the road!",
      note: "I carry a few extra berries for my partner. You can give yours a snack from Partner Care in their summary.",
      greeting: "I’ve got a minute while everyone naps. How’s your partner?"
    },
    bird_keeper: {
      name: "Bird Keeper",
      sheet: "camper",
      hello: "Hear that whistle? That’s my flock asking for a battle. Shall we?",
      bye: "You won! I think they were so busy watching you they missed my whistle.",
      leave: "I’d better round them up before they fly off. See you!",
      note: "Watch the sky as well as the path. A whole flock can pass overhead while you’re looking at your feet.",
      greeting: "I can hear a call I don’t recognize. Got a minute?"
    },
    ace_trainer: {
      name: "Ace Trainer",
      sheet: "man_5",
      hello: "I’ve been working on a new opening. Would you mind putting it to the test?",
      bye: "Well played. I know which turn I’d take back.",
      leave: "I’ll go try a different lead. Let’s battle again sometime!",
      note: "Before you send someone out, check their moves. A strong matchup won’t help if the move you need is out of PP.",
      greeting: "I’ve been thinking about our battle. Want to compare notes?"
    }
  };
  const roles = { fisherman: 'Fisherman', bug_catcher: 'Bug Catcher',
    ...Object.fromEntries(Object.entries(trainers).map(([k,v])=>[k,v.name])) };
  const questRoles = ['fisherman',...PokeEco.FieldJobs.roles];
  function countType(save, type) {
    return Data.SPECIES_LIST.filter(sp => save.pokedex?.[sp.id]?.caught && !(type === 'Water' && save.pokedex[sp.id].starterOnly) && sp.types.includes(type)).length;
  }
  const BOND_BATTLE=140;
  function friendshipNews(save,mon){
    if(save.friendshipIntroduced===false || !save.started || !mon?.uid) return false;
    const level=mon.friendship??70, last=mon.caretakerBond || 0;
    if(level<=last) return false;
    const name=mon.nickname||Data.SPECIES_BY_ID[mon.speciesId]?.name;
    if(!name)return false;
    const moves={
      cut:['Cut','I think '+name+' has been waiting for you to spot a little tree. What a proud little helper!'],
      flash:['Flash','You know what I love about '+name+'? Even on the darkest path, you’ve got a little light beside you.'],
      headbutt:['Headbutt','Next time you pass a rustling tree, watch '+name+'. I think someone’s hoping you’ll ask for a little help!'],
      dig:['Dig','Oh, I can just picture '+name+' finding a treasure and looking up to see if you noticed!'],
      rock_smash:['Rock Smash','I bet the best part of breaking a rock for '+name+' is seeing you smile when the path is clear.']
    };
    const learned=[],tips=[];
    let greeting;
    for(const [move,threshold] of Object.entries(PokeEco.Ecology.PARTNER_MO_FRIENDSHIP)){
      if(!moves[move]||!PokeEco.Ecology.getPartnerMoStatus(mon,move).canLearn)continue;
      if(last<threshold&&level>=threshold)learned.push(moves[move]);
    }
    if(learned.length&&level<200){
      greeting=learned[0][1];
      const names=new Intl.ListFormat('en').format(learned.map(([label])=>label));
      tips.push(name+' can help you with '+names+' twice a day now. Give that sweet partner of yours a berry for me!');
    }
    if(last<BOND_BATTLE&&level>=BOND_BATTLE){
      greeting='Have you noticed how '+name+' looks back at you before taking a brave little step forward? That’s what trust looks like.';
      tips.push(name+' is ready for a field battle! '+
        'Tap your partner and turn on Battle to train against weaker Pokémon you’ve caught. Tap again to stop.');
    }
    if(last<200&&level>=200){
      greeting='Oh, '+name+' knows your throwing arm so well by now. I wonder how many Poké Balls you two have thrown together!';
      tips.push('If a wild Pokémon knocks a ball away, '+name+' might bounce it right back for you.'+
        (Object.keys(moves).some(move=>PokeEco.Ecology.getPartnerMoStatus(mon,move).canLearn)?
          ' And you can ask for help with each field move three times a day now!':''));
    }
    if(last<255&&level>=255){
      greeting='Remember that little look '+name+' gave you the day we met? I had a feeling you two would be best friends.';
      tips.push('You’ve taken such good care of '+name+'. Now it’s your turn to be looked after! Watch for little gifts, help with healing, or a path cleared just for you.');
    }
    mon.caretakerBond=level;
    if(!tips.length)return false;
    const body=tips.pop();
    return addMessage(save,'bond_'+mon.uid+'_'+level,save.contacts?.caretaker||'Traveling Caretaker',
      level>=255?'Best friends':'Growing closer',body,{contact:'caretaker',leadReplies:[greeting,...tips],attachment:{species:mon.speciesId}});
  }
  // Invitations may be in transit, typing or unread. Only their original
  // delivery opens a mission; later progress reports never reset it.
  function waiting(save,id){return Boolean(save.missionMail?.[id]);}
  function invite(save,extra,messageId){
    if(extra?.starts)(save.missionMail??={})[extra.starts]=messageId;
  }
  function openMission(save,m){
    if(m.sideInvite)return;
    PokeEco.Opening?.read(save,m);
    if(m.starts==='good_rod'||m.starts==='super_rod')(save.rodNotified??={})[m.starts]=true;
    if(m.leagueIdle)save.idleUnlocks=PokeEco.IdleModes.getModeList().map(mode=>mode.id);
    const id=m.starts;
    if(!id || save.missionMail?.[id]!==m.id)return;
    delete save.missionMail[id];
    if(id==='kanto')PokeEco.Journey.onRead(save);
    const job=Object.values(save.fieldJobs||{}).find(j=>j?.id===id);
    const research=save.missions?.active?.find(inst=>inst.id===id);
    const goal=job||research;
    if(goal)goal.startedAt=Date.now();
    if(job)job.acceptedBadge=save.journey?.count||0;
    if(job?.key==='friend'){
      const partner=PokeEco.Storage.partner(save)||save.party[0];
      job.partner=partner?.uid;job.bond=partner?.friendship??70;
    }
    if(research&&m.firstForm){
      research.forms=[m.firstForm];research.progress.forms=1;
    }
  }
  function addMessage(save, id, sender, title, body, extra) {
    save.pokenavInbox ||= [];
    if (save.pokenavInbox.some(m => m.id === id)) return false;
    invite(save,extra,id);
    const message={ id, sender, title, body, date: global.PokeEco.Storage.getTodayKey(), read: false, ...extra };
    if(!PokeEco.MissionLog?.receive(save,message))save.pokenavInbox.unshift(message);
    return true;
  }
  function finishBattle(save, mode, outcome) {
    if(save.opening)return false;
    if (!save.started || save.battleKit || !['wild','trainer'].includes(mode) || !(['win','loss'].includes(outcome) || (mode === 'wild' && outcome === 'caught'))) return false;
    save.battleKit = true;
    addStock(save, 'potion', 5);
    addStock(save, 'revive', 4);
    addMessage(save, 'oak_battle_kit', 'Professor Oak', 'Your first battle',
      'How did it go? I’ve sent five Potions and four Revives. A Revive brings a fainted Pokémon back to half health. A Potion restores 20 HP. You can buy both at the Mart now.',{itemPhotos:['potion','revive'],attachments:[{item:'potion',qty:5},{item:'revive',qty:4}]});
    return true;
  }
  const CONTACT_DELAY_MS=30000;
  function queueContact(save,id,sender,title,body,extra,delay=CONTACT_DELAY_MS) {
    const pending=save.pendingContacts ||= [];
    invite(save,extra,id);
    if(!pending.some(m=>m.id===id)) pending.push({id,sender,title,body,extra,due:Date.now()+delay});
  }
  function deliverContacts(save,now=Date.now()) {
    let changed=false;
    save.pendingContacts=(save.pendingContacts||[]).filter(m=>{
      if((m.afterFarewell && m.id!=='first_rod') || m.due>now) return true;
      addMessage(save,m.id,m.sender,m.title,m.body,m.extra);
      changed=true;
      return false;
    });
    return changed;
  }
  function meet(save, npc, won) {
    if (npc?.kind === 'fisherman' && !won) return false;
    if (!npc || trainers[npc.kind]?.visitor || !roles[npc.kind] || save.contacts?.[npc.kind]) return false;
    save.contacts ||= {};
    const sender = roles[npc.kind] + ' ' + npc.name;
    save.contacts[npc.kind] = sender;
    if(save.opening)return true;
    if (trainers[npc.kind]) {
      queueContact(save, 'met_'+npc.kind,sender,'New contact',trainers[npc.kind].note,{contact:npc.kind});
      return true;
    }
    if(npc.kind==='bug_catcher') PokeEco.FieldJobs.start(save,npc.kind,false);
    queueContact(save, 'met_' + npc.kind, sender, 'New contact',
      npc.kind === 'fisherman' ? 'You can battle, I’ll give you that! Bring me news of the Water Pokémon you catch. I have a few more tricks to teach you.'
        : 'That was SO close! I almost dropped my net! Wanna go bug hunting with me?', { starts:npc.kind==='bug_catcher'?mission(save,npc.kind)?.id:undefined, contact: npc.kind, assignment: npc.kind === 'fisherman' ? 'old_rod' : mission(save,npc.kind)?.id });
    return true;
  }








  function mission(save, kind) {
    if (kind!=='oak'&&!save.contacts?.[kind]) return null;
    if (kind !== 'fisherman') return PokeEco.FieldJobs.current(save,kind);
    const id = nextRod(save);
    if (!id) return null;
    const type = 'Water';
    const need = waterGoals[id];
    const total = rods[id];
    const count = countType(save, type);
    const registered = caught(save);
    const reward = Data.ITEMS[id].name;
    const chapter = id==='good_rod'?[25,15]:id==='super_rod'?[50,30]:[0,0];
    const log=save.rodLog?.[id]||{landed:0,casts:0};
    const ready = !waiting(save,id) && count>=need && registered>=total && log.landed>=chapter[0] && log.casts>=chapter[1];
    const progress = type + ' species ' + Math.min(count, need) + '/' + need +
      (total ? ' · Pokédex ' + Math.min(registered, total) + '/' + total : '')+
      (chapter[0]?' · Hook Pokémon '+Math.min(log.landed,chapter[0])+'/'+chapter[0]+' · Great or better casts '+Math.min(log.casts,chapter[1])+'/'+chapter[1]:'');
    return { id, type, need, total, count, registered, reward, ready, progress, chapter };
  }
  // UI-only snapshots. Never carry a counter across a stage, save or new request.
  function missionCounters(s){
    const rows=new Map();
    const add=(key,label,n,target,finish)=>{
      if(target>0)rows.set(key,{label,value:Math.min(n||0,target),target,finish});
    };
    if(!s?.started||PokeEco.Opening?.guided(s))return rows;
    PokeEco.Journey?.counters(s,add);
    const rod=mission(s,'fisherman');
    if(s.opening)add('dex_main','Pokédex',rod?.registered??caught(s),Data.SPECIES_LIST.length,'Mission complete');
    if(rod&&!waiting(s,rod.id)){
      const log=s.rodLog?.[rod.id];
      const finish=rod.ready?'Mission complete':undefined;
      add(rod.id+'_water','Water species',rod.count,rod.need,finish);
      add(rod.id+'_dex',rod.reward+' · Species',rod.registered,rod.total,finish);
      add(rod.id+'_hook','Hook Pokémon',log?.landed,rod.chapter[0],finish);
      add(rod.id+'_cast','Great or better casts',log?.casts,rod.chapter[1],finish);
    }
    for(const job of Object.values(s.fieldJobs||{})){
      if(job&&(!s.opening||job.role==='fossil_maniac')&&!waiting(s,job.id))add(job.id,job.title||job.detail,job.count,job.need,'Mission step complete');
    }
    for(const m of s.missions?.active||[]){
      if(waiting(s,m.id))continue;
      const stage=PokeEco.Missions.stageOf(m);
      const steps=stage?[stage.step]:PokeEco.Missions.getDefinition(m.id)?.steps||[];
      for(const t of steps)add(m.id+'_'+t.id,t.label,m.progress?.[t.id],t.target||1,stage&&!stage.last||!PokeEco.Missions.isMissionComplete(m)?'Mission step complete':'Mission complete');
    }
    return rows;
  }
  function missionGains(previous,current){
    return [...current].filter(([id,row])=>{
      const old=previous?.get(id);
      return old&&old.target===row.target&&row.value>old.value;
    });
  }
  function claimRod(save, id) {
    const m = mission(save, 'fisherman');
    if (!save.started || !m?.ready || m.id !== id) return false;
    const first = !canBuy(save, 'fishing_lure');
    save.bag[id] = 1;
    addStock(save, 'fishing_lure', 5);
    if(id==='old_rod'&&save.opening){save.fisherIntroPending=false;save.opening.careAt??=save.opening.field+30;}
    if (first&&!save.opening) addMessage(save, 'oak_rod_stock', 'Professor Oak', 'Fishing Hooks unlocked',
      'Your first rod! The Mart now sells Fishing Hooks individually and in packs of five. Use one hook per cast at ripples. Try a Magnet Hook to fish for items only.',{attachment:{item:'fishing_lure'}});
    return true;
  }
  function claimSurvey(save, id='bug_survey') {
    return PokeEco.FieldJobs.claim(save,'bug_catcher',id);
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
    if (!save?.started||PokeEco.Opening?.guided(save)) return false;
    const registered = caught(save);
    let changed = save.opening ? PokeEco.Opening.certificates(save) : false;
    if(repairFishing(save))changed=true;
    save.dexGifts ||= {};
    if(save.opening&&!save.opening.legacy&&registered>=5&&!save.dexGifts.fifthPack){
      save.dexGifts.fifthPack=true;
      if(registered===5||save.opening.lessonPack){
        addStock(save,'poke_ball',5);
        addMessage(save,'five_species_pack','Professor Oak','Five species!',
          'Five different Pokémon already! Here are five more Poké Balls for your next walk.',
          {contact:'oak',attachments:[{item:'poke_ball',qty:5,gift:true}]});
      }
      changed=true;
    }
    const gifts=[];
    for (const [id, n] of milestones()) {
      if (n > registered || save.dexGifts[id]) continue;
      const item = Data.ITEMS[id];
      save.dexGifts[id] = true;
      addStock(save, id, 1);
      const explanation = { great_ball: 'It catches Pokémon more reliably than a Poké Ball.',
        ultra_ball: 'It’s even stronger than a Great Ball. Save one for a difficult catch!' }[id] || item.desc;
      gifts.push({item:id,name:item.name,explanation});
      changed = true;
    }
    if(gifts.length) {
      const first=gifts[0];
      addMessage(save,'gift_'+first.item,'Professor Oak',gifts.length>1?'New supplies at the Mart':first.name+' unlocked',
        'You’ve registered '+registered+' species! I put '+(gifts.length>1?'one of each':'one')+' in your Bag. '+
        gifts.map(g=>g.name+' — '+g.explanation).join(' ')+(save.opening?' '+nextUnlock(save):''),
        {assignment:save.opening?'dex_main':undefined,attachment:{item:first.item},attachments:gifts.map(g=>({item:g.item,qty:1}))});
    }
    for(const role of PokeEco.FieldJobs.roles) {
      if(PokeEco.FieldJobs.start(save,role)) changed=true;
    }
    for (const kind of ['fisherman']) {
      const m = mission(save, kind);
      if (!m?.ready || save.dexGifts[m.id]) continue;
      save.dexGifts[m.id] = true;
      addMessage(save, 'ready_' + m.id, save.contacts[kind], 'Survey complete',
        'Now that’s a fine haul. I’ve set the ' + m.reward + ' aside for you.', { contact: kind });
      changed = true;
    }
    return changed;
  }
  function nextDexGift(save){
    const n=caught(save);
    if(n<5&&save.opening&&!save.opening.legacy&&!save.dexGifts?.fifthPack)
      return {goal:5,items:[{item:'poke_ball',qty:5}]};
    const future=milestones().filter(([id,goal])=>goal>n&&!save.dexGifts?.[id]);
    if(!future.length)return null;
    const goal=future[0][1];
    return {goal,items:future.filter(row=>row[1]===goal).map(([item])=>({item,qty:1}))};
  }
  function nextUnlock(save) {
    const n = caught(save);
    const next = milestones().find(([id,goal]) => goal > n && !save.dexGifts?.[id]);
    if (!next) return save.battleKit && canBuy(save, 'fishing_lure') ? 'All Poké Mart items unlocked' : 'All species milestones reached';
    const names = milestones().filter(([id,goal])=>goal===next[1] && !save.dexGifts?.[id]).map(([id])=>Data.ITEMS[id].name);
    return (next[1] - n) + ' more ' + (next[1]-n === 1 ? 'entry' : 'entries') + ' for ' + names.join(', ') + ' · ' + n + '/' + next[1];
  }
  function rodPractice(s,landed,quality){
    const id=nextRod(s);if(!id||(!s.opening&&waiting(s,id))||id==="old_rod")return;
    const log=((s.rodLog??={})[id]??={landed:0,casts:0});
    if(landed){
      log.landed++;
      if(log.landed%10===0 && log.landed<=(id==='good_rod'?25:50)){
        addStock(s,'fishing_lure',4);
        addMessage(s,'practice_'+id+'_'+log.landed,s.contacts?.fisherman||'Fisherman',
          'A good haul!',log.landed+' hooked! Have four more hooks for your next cast.',
          {contact:'fisherman',attachments:[{item:'fishing_lure',qty:4,gift:true}]});
      }
    }
    if(quality>=.4/.84)log.casts++;
  }
  function nurseFee(save){
    const badges=Math.max(0,save.journey?.count||0);
    return 800+200*Math.min(4,Math.floor(badges/2));
  }
  // Evolution research is separate from Mart stock. Use a permanent receipt,
  // never the amount in the bag or the presence of a message.
  const materials=['linking_cord','leaf_stone','water_stone','fire_stone','thunder_stone','moon_stone','sun_stone','kings_rock','metal_coat','dragon_scale','up_grade','prism_scale','deep_sea_scale','deep_sea_tooth'];
  function researchBalance(s){
    return Math.max(0,s.supplyVouchers||0);
  }
  function materialCost(s,source){
    return !source&&researchBalance(s)>0 ? {qty:0,cash:0}:null;
  }
  function exchangeMaterial(s,target,source,quote){
    if(!s?.started||!materials.includes(target)||source===target||s.opening?.stage!=='free')return false;
    const cost=materialCost(s,source);
    if(!cost||quote?.qty!==cost.qty||quote.cash!==cost.cash||s.pokedollars<cost.cash)return false;
    s.supplyVouchers--;
    s.pokedollars-=cost.cash;
    addStock(s,target,1);
    return true;
  }
  function nurseryOffer(s,stay){
    if(!stay.returned||!stay.eggEligible||stay.eggOffered||!stay.mon)return false;
    const key='nursery_'+stay.startedAt+'_'+stay.mon.uid;
    stay.eggOffered=true;
    return addMessage(s,key,s.contacts?.caretaker||'Traveling Caretaker',
      'A little surprise','I found an egg while looking after '+(stay.mon.nickname||Data.SPECIES_BY_ID[stay.mon.speciesId].name)+'. Could you look after it?',
      {contact:'caretaker',nurseryEgg:true});
  }
  const intensiveFee=3000,carePassPrice=30000;
  function buyCarePass(s){
    if(!s?.started||!(s.journey?.count>=8)||s.carePass||!(s.pokedollars>=carePassPrice))return false;
    s.pokedollars-=carePassPrice;
    s.carePass=true;
    return true;
  }
  function carePrice(s,m,intensive=false){
    if(intensive&&!(s.journey?.count>=5))return Infinity;
    return Math.min(1000,500+Math.floor((m.level||5)/10)*100)+(intensive&&!s.carePass?intensiveFee:0);
  }
  global.PokeEco.Progression = {missionCounters,missionGains,carePrice,intensiveFee,buyCarePass,carePassPrice,nurseryOffer,materials,materialCost,researchBalance,exchangeMaterial, nurseFee, transferValue, fieldAid, repairFishing, waiting, openMission, BOND_BATTLE, friendshipNews, rodPractice, completeEvolution, pockets, stock, rods, caught, canBuy, purchase, nextRod, claimRod,
    trainers, questRoles, waterGoals, roles, finishBattle, meet, queueContact, deliverContacts, CONTACT_DELAY_MS, mission, claimSurvey, nextDexGift, nextUnlock, sync, addMessage, levelNews, reviewTarget, reportLevel, reportEvolutions, moneyAdvice, moneyTip };
})(window);
