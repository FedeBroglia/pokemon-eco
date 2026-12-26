// The Inbox and Pokédex use one thread view. Keep old mail and pending gifts
// in their original save records. Bound read chat exchanges and level reports.
(function (P) {
  'use strict';
  const {setTimeout,clearTimeout,requestAnimationFrame}=window.PokeEco?.clock || window;
  const { Data, GbaAssets, Progression, Oak, Storage, Missions } = P;
  function contactOf(m) {
    if (m.levelReport || m.idleMode) return 'reports';
    if (m.contact) return m.contact;
    if (/^(birthday_partner_|everstone_gift_)/.test(m.id)) return 'partner';
    if (m.caretakerReturn || /^Caretaker /.test(m.sender) || m.sender === 'Traveling Caretaker') return 'caretaker';
    if (m.sender === 'Professor Oak' || /^oak_/.test(m.id)) return 'oak';
    return 'archive';
  }
  function markRead(save, message) {
    if (!message || message.read || !save.pokenavInbox.includes(message)) return false;
    P.Progression.openMission(save,message);
    message.read = true;
    return true;
  }
  const HISTORY = 30;
  const protectedMail = m => !m.read || m.nurseryEgg || (!m.claimed && (m.reward || m.caretakerReturn));
  function recentMessages(inbox, kind, target) {
    let remaining = HISTORY;
    return inbox.filter(m => {
      if (contactOf(m) !== kind) return false;
      remaining -= 1 + Number(!!m.question) + (m.leadReplies?.length || 0);
      return remaining >= 0 || protectedMail(m) || m === target;
    });
  }
  function trimHistory(state, kind) {
    const keep = new Set(recentMessages(state.pokenavInbox, kind));
    // Durable mission receipts and once-only reward IDs live independently of the viewport.
    state.pokenavInbox = state.pokenavInbox.filter(m => contactOf(m)!==kind || keep.has(m) ||
      m.completed || (!m.exchange && !m.levelReport && !m.evolutionReport && !m.id?.startsWith('oak_money_')));
  }
  function recordExchange(save, kind, sender, question, body, extra = {}) {
    const replies = Array.isArray(body) ? body : [body];
    const m = { id: 'chat_' + kind + '_' + Date.now(), contact: kind, sender, question, body: replies[replies.length - 1],
      leadReplies: replies.length > 1 ? replies.slice(0, -1) : undefined,
      date: Storage.getTodayKey(), read: true, exchange: true, ...extra };
    save.pokenavInbox.unshift(m);
    trimHistory(save,kind);
    return m;
  }
  function readThread(state, kind) {
    let changed = false;
    for (const m of state.pokenavInbox) {
      if (!m.read && contactOf(m)===kind && markRead(state,m))changed=true;
    }
    return changed;
  }
  function fossilLesson(state) {
    const facts = {
      138: ['Long before our towns were here, Pokémon lived in ancient seas. Sometimes their shells left an imprint in stone. That’s a fossil!', 'See that little spiral in my notebook? It belonged to Omanyte. It could tuck its tentacles inside its shell.'],
      139: ['Remember little Omanyte? It grew into Omastar!', 'Those tentacles could grip a shell so tightly that Omastar could crack it open with its beak.'],
      140: ['See that smooth dome? You might walk right past it on a beach. It’s Kabuto!', 'Look underneath and you’ll find its legs. Imagine a whole seabed of little domes scuttling away!'],
      141: ['Kabuto grew into Kabutops. Look at the shape of those forearms!', 'Imagine finding the imprint of just one of those blades and trying to picture the rest of the Pokémon.'],
      345: ['Would you have mistaken this for a flower? I did!', 'Lileep clung to the sea floor and waited for dinner to swim right up to it.'],
      346: ['Now look at the stalk on Cradily, the grown-up form of Lileep.', 'Imagine that long neck peering over a reef!'],
      347: ['Here’s Anorith. See those little fins along its sides?', 'I can almost see them rippling as it swims.'],
      348: ['Anorith grew into Armaldo! Its armor makes it look so heavy.', 'Those plates fit together beautifully. Look how much room the claws have to move!'],
      142: ['Ancient Pokémon flew, too! This one was Aerodactyl.', 'A shell can leave a mark in rock, but a drop of tree resin can harden into amber. What a tiny clue for such enormous wings!']
    };
    const pool = Data.SPECIES_LIST.filter(s => s.traits.includes('fossil_revival_only'));
    let seen = state.fossilLessons || [];
    if (pool.every(s => seen.includes(s.id))) seen = [];
    const choices = pool.filter(s => !seen.includes(s.id) && !pool.some(p =>
      !seen.includes(p.id) && [p.evo].flat().some(e => e?.to === s.id)));
    const sp = !seen.length ? pool.find(s => s.id === 138) : choices[Math.floor(Math.random()*choices.length)];
    if (!sp) return ['Let me fetch my field notes!'];
    state.fossilLessons = [...seen, sp.id];
    return facts[sp.id] || ['Here’s a sketch of ' + sp.name + '!', sp.apiFlavor || sp.flavor];
  }
  function specimen(state) {
    const entries=Data.FOSSILS;
    const i=(state.fossilIndex || 0)%entries.length;
    state.fossilIndex = i+1;
    const item=entries[i];
    return {item:item.id,lines:[item.desc]};
  }
  const unreadChats = messages => new Set(messages.filter(m=>m && !m.read).map(contactOf)).size;
  P.Mail = { unreadChats, specimen, recentMessages, trimHistory, contactOf, markRead, readThread, fossilLesson, recordExchange };

  P.createInbox = function ({ evolutionOptions, itemIconImg, getState, getRows, getPartner, trainerFrame, updateBadge, refreshProfile,
      showToast, showIdle, showContacts, openEvolution, finishResearch, openInbox }) {
    const $ = id => document.getElementById(id);
    const grid = $('contact-grid'), thread = $('nav-thread'), log = $('thread-log');
    const search = $('oak-search'), results = $('oak-results');
    const inDex = () => $('dex-detail-modal').contains(thread);
    const names = { reports: 'PokéNav Reports', oak: 'Professor Oak', partner: 'Your partner', archive: 'Other messages', caretaker: 'Traveling Caretaker' };
    const topics = {
      oak: [
        ['Find a Pokémon', null, 'oak-where'],
        ['Field fact', () => Oak.phenomenon(getState())],
        ['Earning money', Progression.moneyAdvice]
      ],
      chef: [
        ['Wild berries', ['I never head out with a full basket. Leave room for the berries!', 'Tap a wild berry tree and you’ll pick two or three Razz or Pinap Berries.']],
        ['Razz or Pinap?', ['For a tricky catch, I’d serve a Razz Berry. It gives your catch odds a 45% boost.', 'Training your team? Pick Pinap for 50% more catch XP.']],
        ['Bluk or Sitrus?', ['Bluk gives you 1.6× catch odds. Sitrus is my specialty! That’s 2.2× and 50% extra catch XP.', 'Bring me five berries and ₽500 for Bluk, or eight berries including both kinds and ₽1,000 for Sitrus.']]
      ],
      caretaker: [
        ['Friendship', () => Oak.friendship(getPartner()), 'caretaker-friendship'],
        ['Building trust', ['My favorite part of a walk is the little stop for a snack. I always save a berry for the Pokémon beside me.', 'Try it with your partner! You can share a berry under Partner Care in their summary.']],
        ['A day in care','I can look after three Pokémon at once. Each gets a full day of training, a good meal and a quiet place to rest. You’ll see each fee before you send anyone.']
      ],
      fisherman: [
        ['Casting a line', ['Watch the water. See those little rings? That’s where I’d cast.', 'One lure per cast. The Mart sells them singly or in packs of five once you’ve earned a rod.']],
        ['Better rods', ['A Good Rod gets you past the Magikarp. Try a river for Barboach or head out to sea for Remoraid.', 'With a Super Rod, try the riverbed for Crawdaunt or cast out to sea for Clamperl.']]
      ],
      bug_catcher: [
        ['Where to look', ['I found a Caterpie on my SOCK once!', 'Try the woods after rain. Check under the leaves, too. That’s where the really tiny ones hide!']],
        ['Sketchbook', 'I’m drawing every Bug type I meet. Wurmple keeps crawling off the page!']
      ],
      nurse_joy: [
        ['A fainted friend', ['First things first. Let your little friend catch its breath.', 'A Revive restores half its health. Then you can use a Potion.']],
        ['Healing the team', ['Bring everyone over. I can heal your team and refresh their field skills.', 'If I’m out on my rounds, eight hours of rest will also bring everyone back to full health.']]
      ],
      fossil_maniac: [
        ['Ancient Pokémon', () => fossilLesson(getState())],
        ['Fossils', () => specimen(getState())],
        ['Fossil research', () => ['Even a tiny impression in stone can tell us where an ancient Pokémon lived.']]
      ]
    };
    const requests = {
      old_rod: 'My old rod has seen me through a lot. Show me one Water species in your Pokédex and I’ll know you’re serious.',
      good_rod: 'Had your fill of Magikarp? My Good Rod can reach Carvanha and Chinchou. It’s yours once you’ve registered ' + Progression.rods.good_rod + ' species, including ' + Progression.waterGoals.good_rod + ' different Water types. Hook 25 Pokémon and make 15 Great casts or better.',
      super_rod: 'This one goes deep enough for Whiscash and Clamperl! Show me ' + Progression.rods.super_rod + ' species, including ' + Progression.waterGoals.super_rod + ' different Water types. With your Good Rod, hook 50 Pokémon and make 30 Great casts or better.',
      bug_survey: 'Can I peek at your Pokédex? I need three different Bug Pokémon for my notebook!'
    };
    let current = null, view = 'messages', limit = 12, previousScroll = 0;
    const nameOf = kind => getState().contacts?.[kind] || names[kind] || Progression.roles[kind] || 'PokéNav';
    const messages = kind => getState().pokenavInbox.filter(m => contactOf(m) === kind);
    function element(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text) el.textContent = text;
      return el;
    }
    function button(label, action, cls) {
      const el = element('button', cls, label);
      el.type = 'button';
      el.onclick = action;
      return el;
    }
    function save() {
      Storage.save(getState());
      updateBadge();
    }

    function portrait(tile, kind) {
      const frame = element('span', 'contact-picture');
      tile.appendChild(frame);
      const partner = kind === 'partner' && getPartner();
      if (kind === 'oak') {
        const oak = element('span','contact-oak');
        oak.style.backgroundImage = 'url("' + P.RedSpritesBundle.prof_oak.dataUrl + '")';
        frame.appendChild(oak);
        return;
      }
      if(kind==='caretaker' && tile.classList.contains('return-sender')){
        frame.appendChild(element('span','contact-caretaker'));
        return;
      }
      const url = kind === 'partner' && partner ? Data.getFallbackSpriteUrl(partner.speciesId, partner.shiny)
        : kind === 'reports' ? 'assets/field/pokenav.png'
        : kind === 'archive' ? GbaAssets.getItemIconUrl('poke_ball') : null;
      if (url) {
        const image = element('img');
        image.alt = '';
        image.src = url;
        frame.appendChild(image);
      } else if (Progression.roles[kind]||kind.startsWith('leader_')) {
        const sprite = element('span', 'trainer-challenge-sprite');
        sprite.dataset.kind = kind;
        frame.appendChild(sprite);
        trainerFrame(sprite, 'down', 0);
      } else {
        const canvas = element('canvas');
        canvas.width = 52;
        canvas.height = 72;
        frame.appendChild(canvas);
        function paint(tries) {
          if (!GbaAssets.drawOfficialNpcSprite(canvas, kind === 'nurse_joy' ? 'nurse' : kind, 0) && tries)
            setTimeout(() => { if (canvas.isConnected) paint(tries - 1); }, 150);
        }
        paint(4);
      }
    }

    function syncRewards(){
      const s=getState();
      if(!s?.started)return;
      const tab=document.querySelector('[data-pnav="missions"]');
      const ready=new Set([...Progression.questRoles,'reports',...P.Journey.sideRoles].filter(kind=>tasks(kind).ready));
      const badge=$('pokenav-mission-dot');
      if(Progression.researchBalance(s))ready.add('supply_choice');
      badge.hidden=!ready.size;
      tab?.classList.toggle('new-content',ready.size>0);
      for(const tile of grid.querySelectorAll('[data-contact]')){
        tile.classList.toggle('has-reward',ready.has(tile.dataset.contact));
      }
      $('thread-missions').classList.toggle('new-content',ready.has(current));
    }
    function tasks(kind) {
      const state = getState();
      if (kind === 'oak') {
        const active = Missions.getOverview(state).active.filter(e => (e.def.giver || names.oak) === names.oak);
        if(state.opening&&!['waiting','mail'].includes(state.opening.stage))active.push({id:'dex_main',readyToClaim:false});
        const lesson=P.IdleModes.nextLesson(state);
        if(lesson)active.push({readyToClaim:lesson.ready});
        const task=Progression.mission(state,'oak');
        if(task)active.push({readyToClaim:task.ready});
        return {active,ready:active.some(e=>e.readyToClaim || (e.inst && Missions.stageOf(e.inst)?.done))};
      }

      if(kind==='reports'){
        const card=P.Journey.view(state);
        return {active:card&&!card.completed?[card]:[],ready:!!card?.ready};
      }
      const request=state.journey?.requests?.[kind];
      if(request)return {active:[request],ready:!!request.done};
      const m = Progression.mission(state, kind);
      return { active: m ? [m] : [], ready: m?.ready&&!m.blocked };
    }
    function renderGrid() {
      const state = getState();
      const unread = new Map(), kinds = new Set(['oak', ...Object.keys(state.contacts || {})]);
      for (const msg of state.pokenavInbox) {
        const kind = contactOf(msg);
        kinds.add(kind);
        if (!msg.read) unread.set(kind, (unread.get(kind) || 0) + 1);
      }
      grid.replaceChildren();
      for (const kind of new Set(['reports', ...unread.keys(), ...kinds])) {
        const tile = button('', () => open(kind), 'contact-tile');
        tile.dataset.contact = kind;
        grid.appendChild(tile);
        portrait(tile, kind);
        tile.appendChild(element('strong', '', nameOf(kind)));
        if (unread.has(kind)) {
          const badge = element('span', 'contact-count', String(unread.get(kind)));
          badge.setAttribute('aria-label', 'Unread chat');
          tile.appendChild(badge);
        }
        const t = tasks(kind);
        tile.classList.toggle('has-reward',!!t.ready);
        if (t.active.length) tile.appendChild(element('small', t.ready ? 'is-ready' : '', t.ready ? 'Reward ready' : t.active.some(a=>Progression.waiting(state,a.id))?'New mission':'Mission active'));
      }
    }

    function read(m) {
      if (markRead(getState(), m)) save();
    }
    function claim(m) {
      const state = getState();
      if (m.claimed || !state.pokenavInbox.includes(m)) return;
      let notice;
      if (m.caretakerReturn) {
        const mon = Storage.welcomeHome(state,m);
        if (!mon) return;
        const dest = Storage.addCaughtPokemon(state, mon);
        notice = (mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name) + ' returned to your ' + dest + '!';
      } else if (m.reward) {
        for (const [key, qty] of Object.entries(m.reward)) {
          if (key === 'pokedollars') state.pokedollars = (state.pokedollars || 0) + qty;
          else state.bag[key] = (state.bag[key] || 0) + qty;
        }
        notice = 'Gift from ' + m.sender + ' received!';
      } else return;
      m.claimed = true;
      markRead(state, m);
      save();
      refreshProfile();
      renderThread(m);
      showToast(notice, 'partner');
    }
    function photo(card, attachment) {
      if (!attachment) return;
      const sp = Data.SPECIES_BY_ID[attachment.species];
      const specimen = Data.ITEMS[attachment.item];
      if (!sp && !specimen) return;
      const image = element('img','field-photo' + (attachment.silhouette ? ' mystery-photo' : ''));
      const specimenPhoto = !attachment.qty && current==='fossil_maniac' && ['old_amber','dome_fossil'].includes(attachment.item);
      if (specimenPhoto) image.classList.add('specimen-photo');
      const item = specimenPhoto ? 'assets/specimens/'+attachment.item+'.png' : specimen && ((!attachment.qty && specimen.art) || GbaAssets.getItemIconUrl(specimen.id));
      image.alt = item ? Data.ITEMS[attachment.item].name : attachment.silhouette ? 'Pokémon silhouette' : sp.name;
      image.src = item || Data.getFallbackSpriteUrl(sp.id,false);
      image.loading = 'lazy';
      image.onerror = () => {
        if (specimen?.art) {
          image.onerror=()=>image.remove();
          image.src=GbaAssets.getItemIconUrl(specimen.id);
        } else image.remove();
      };
      if(sp)image.classList.add('species-photo');
      if(specimen && current==='oak' && attachment.gift){
        const group=element('span','oak-gift');
        const amount=attachment.qty>1?' ×'+attachment.qty:'';
        group.append(image,element('span','',specimen.name+amount));
        card.append(group);
      }else if(attachment.qty&&specimen){
        const qty=attachment.qty;
        const plural=specimen.name.endsWith('Berry')?specimen.name.slice(0,-1)+'ies':specimen.name+'s';
        const group=element('span','reward-item');
        group.append(image,element('span','',qty===1?'You received one '+specimen.name+'.':'You received '+qty+' '+plural+'.'));
        card.append(group);
      }else card.append(image);
    }
    // Old saves predate explicit assignment IDs. Resolve their original invitations too.
    function assignedMission(m) {
      if (m.assignment) return m.assignment;
      if (m.id === 'met_bug_catcher') return 'bug_survey';
      if (m.id === 'met_fisherman') return 'old_rod';
      if (m.id === 'oak_sleep_study' || m.id?.startsWith(Missions.sleepStudy + '_brief_')) return Missions.sleepStudy;
      if (m.completed === 'old_rod') return 'good_rod';
      if (m.completed === 'good_rod') return 'super_rod';
    }
    // Only the possible evolutions scroll. Fade the whole silhouette in
    // proportion to how much of its slot is visible, including during a swipe.
    function branchPreview(line,strip) {
      const images=Array.from(strip.children);
      if (images.length<2) return;
      const panel=element('div','evo-picker');
      const dots=element('div','evo-pages');
      panel.append(strip,dots);
      line.append(panel);
      strip.tabIndex=0;
      strip.setAttribute('role','group');
      strip.setAttribute('aria-label','Available evolutions. Swipe or use left and right arrows.');
      let selected=0,frame=0;
      function go(i) {
        const node=images[Math.max(0,Math.min(images.length-1,i))];
        const scroll=node.getBoundingClientRect().left-strip.getBoundingClientRect().left;
        strip.scrollBy({left:scroll+(node.offsetWidth-strip.clientWidth)/2,
          behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      }
      images.forEach((img,i)=>{
        const label='Evolution '+(i+1)+' of '+images.length;
        img.alt=label;
        img.onclick=()=>go(i);
        const dot=button('',()=>go(i),'evo-page');
        dot.setAttribute('aria-label',label);
        dots.append(dot);
      });
      function paint() {
        frame=0;
        const box=strip.getBoundingClientRect();
        if(!box.width) return;
        let best=0;
        const ratios=images.map((img,i)=>{
          const rect=img.getBoundingClientRect();
          const visible=Math.max(0,Math.min(rect.right,box.right)-Math.max(rect.left,box.left));
          const fraction=Math.min(1,visible/Math.max(1,rect.width));
          if (fraction>best) {best=fraction; selected=i;}
          return fraction;
        });
        images.forEach((img,i)=>{
          img.style.opacity=String(ratios[i]>.99?1:.08+.92*ratios[i]);
          dots.children[i].setAttribute('aria-current',String(i===selected));
        });
      }
      function refresh() { if(!frame) frame=requestAnimationFrame(paint); }
      strip.addEventListener('scroll',refresh,{passive:true});
      strip.addEventListener('keydown',e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
        e.preventDefault();
        go(e.key==='Home'?0:e.key==='End'?images.length-1:selected+(e.key==='ArrowLeft'?-1:1));
      });
      new ResizeObserver(refresh).observe(strip);
      refresh();
    }

    function typingBubble(){
        const dots = element('div', 'thread-bubble typing');
        dots.setAttribute('aria-label', nameOf(current) + ' is typing');
        for (let i = 0; i < 3; i++) dots.appendChild(element('i'));
        if (pending===incoming[0]) {
          const skip = button('Show now', () => {
        messageTick();
            readThread(getState(),current);
            endTyping();
            save();
            renderThread();
          }, 'reveal-mail');
          dots.appendChild(skip);
        }
        log.appendChild(dots);
        return dots;
    }
    function askVisit(){
      if(pending)return;
      if(current==='nurse_joy'&&P.nurseAvailability?.())return exchange('Could we meet nearby?',P.nurseAvailability());
          for(const m of messages(current))delete m.visitFee;
          const fee=P.visitFee(current);
          exchange('Could we meet nearby?',fee?'Do you want to meet nearby for ₽'+fee.toLocaleString('en-US')+'?':'I’m close by! Shall I come over?',{visitFee:fee});
    }
    function bubble(m, latestSurvey, hasCard) {
      // Resolve earlier specimen cards from the same item record as new messages.
      const fossil = current==='fossil_maniac' && Data.ITEMS[m.attachment?.item]?.category==='fossil'
        ? Data.ITEMS[m.attachment.item] : null;
      const replies = fossil ? [] : m.leadReplies || [];
      const sent=m===pending?Math.min(delivered,replies.length):replies.length;
      if (m.question) log.appendChild(element('div', m === pending && !sent ? 'my-reply sending' : 'my-reply', m.question));
      for (let i = 0; i < sent; i++) {
        log.appendChild(element('article', 'thread-bubble reply-part', replies[i]));
      }
      if(m===pending && delivered<=replies.length)return null;
      const card = element('article', 'thread-bubble' + (m.read ? '' : ' unread'));
      if (m===justArrived) card.classList.add("just-arrived");
      const heading = element('div', 'thread-stamp');
      const title = fossil ? fossil.name : ['archive', 'partner'].includes(current) ? [m.sender, m.title].filter(Boolean).join(' · ') : m.title;

      // Early trainer messages pointed at a call button that has since moved.
      const staleRod = m.contact==='fisherman' && m.id?.startsWith('ready_') &&
        Progression.mission(getState(),'fisherman')?.id === m.id.slice(6) && !Progression.mission(getState(),'fisherman').ready;
      const evolving=m.evolutionReport && [...getState().party,...getState().box].find(p=>p.uid===m.monUid && p.evolutionNotice?.length);
      const body = evolving ? (evolving.nickname || Data.SPECIES_BY_ID[evolving.speciesId].name)+' can evolve!' : fossil ? fossil.desc : staleRod ? 'Bring your Pokédex down to the pier. Let’s see how many kinds of Water Pokémon you’ve found!' :
        m.id === 'sleep_ready' && !getState().bag.poke_flute ?
        'I think I’ve found a melody that might wake our friend. Open Missions to finish our research.' :
        m.contact && !m.exchange ? String(m.body || '')
        .replace('Give me a call for your reward.', 'Check Missions for your reward.')
        .replace('Call me and show me your Pokédex.', 'Show me your Pokédex under Missions.')
        .replace('Call me if you’d like to help', 'Message me if you’d like to help') : m.body;
      heading.append(element('strong','',staleRod ? 'Fishing survey' : title), element('small','',m.date));
      const displayBody=current==='caretaker'?String(body||'').replace(/Meeting me is free\.| for free(?=[?.!])|\s*\(free\)/gi,'').trim():body;
      card.append(heading, P.TypeIcons.inText(element('div', '', displayBody)));
      if(m.offerHealing){
        const text=card.lastElementChild;
        const intro='Your whole team has fainted.';
        text.replaceChildren(element('strong','',intro),body.slice(intro.length));
        if(!pending && getState().party.every(mon=>mon.hp<=0))
          card.appendChild(button('Meet nearby',askVisit,'contact-action'));
      }

        if(m.completedEvolution) {
          const {fromId,toId,shiny}=m.completedEvolution;
          card.classList.add('evo-done');
          const line=element('div','evolution-line');
          for(const id of [fromId,toId]) {
            const img=element('img');
            img.src=Data.getFallbackSpriteUrl(id,shiny);
            img.alt=Data.SPECIES_BY_ID[id]?.name || '';
            if(line.childElementCount) line.append('→');
            line.append(img);
          }
          card.append(line);
        }
      if (evolving) {
        const line=element('div','evolution-line');
        function picture(id,shadow) {
          const img=element('img',shadow?'evo-shadow':'');
          img.src=Data.getFallbackSpriteUrl(id,!!evolving.shiny && !shadow);
          img.alt=shadow?'Possible evolution':Data.SPECIES_BY_ID[id].name;
          return img;
        }
        line.append(picture(evolving.speciesId,false),element('span','','→'));
        const branches=element('div','evolution-branches');
          const options=evolutionOptions(evolving);
          for (const id of evolving.evolutionNotice) {
            const opt=options.find(o=>o.toId===id);
            const slot=element('span','evo-slot');
            slot.append(picture(id,!getState().pokedex?.[id]?.caught));
            const item=opt?.consumeItemId || opt?.rule.held;
            if (item) {
              const icon=element('span','evo-token');
              icon.innerHTML=itemIconImg(item,24);
              icon.title=Data.ITEMS[item]?.name || item;
              icon.setAttribute('aria-label',icon.title);
              slot.append(icon);
            }
            branches.append(slot);
          }
        if (branches.childElementCount>1) branchPreview(line,branches);
        else line.append(branches);
        card.append(line,button('View evolution',()=>openEvolution(m.monUid),'primary-btn evolution-ready'));
      }
      if ((!getState().opening||m.missionId===Missions.sleepStudy)&&(m.missionId || m.id==='sleep_ready') && !pending) {
        const inst = getState().missions?.active?.find(a=>a.id===(m.missionId || Missions.sleepStudy));
        const stage = Missions.stageOf(inst);
        if (stage?.done && (stage.index === m.stage || (m.id==='sleep_ready' && stage.last))) card.appendChild(button(stage.last ? 'Finish research' : 'Next stage →', () => {
          if (pending) return;
          if (stage.last) {
            if (finishResearch(inst.id)) {
            const result=getState().pokenavInbox.find(x=>x.completed===inst.id);
              save();
            open(current,result);
            }
            return;
          }
          if (Missions.advanceStage(getState(), inst.id, stage.index)) {
            const next = Missions.stageOf(inst);
            const note = {id:inst.id+'_brief_'+next.index, assignment:inst.id, sender:m.sender, contact:current, read:false,
              title:'Stage '+(next.index+1),body:next.step.story+'\n'+next.step.label,date:Storage.getTodayKey()};
            getState().pokenavInbox.unshift(note);
            save();
          open(current,note);
          }
        },'primary-btn new-content'));
      }

      if (m.completed) card.prepend(element('strong', 'thread-caption', 'Mission complete'));
      if (!getState().opening&&!hasCard && m.contact && !m.exchange && Progression.roles[m.contact]) {
        if (!Progression.mission(getState(),current) && !Progression.trainers[current]) card.appendChild(button('See missions', () => {
          if (pending) return;
          read(m);
          showMissions();
        }));
      }
      if(["nurse_joy","caretaker"].includes(current)&&m.visitFee!=null && !pending && P.meetContact){
        const answer=yes=>{
          if(pending || m.visitFee==null || current!==m.contact)return;
          const fee=m.visitFee;
          if(yes && !P.meetContact(current,fee))return;
          delete m.visitFee;
          if(yes){
            recordExchange(getState(),current,nameOf(current),'Yes, please!','See you on the map!');
            save();refreshProfile();
          }else exchange('No, thanks.','Another time, then!');
        };
        const choices=element('div','visit-choices');
        choices.append(button('Yes',()=>answer(true),'contact-action'),button('No',()=>answer(false)));
        card.append(choices);
      }
      if (m.nurseryEgg) {
        card.appendChild(button('Collect Mystery Egg',()=>{
          const s=getState();
          if(!m.nurseryEgg) return;
          if(!P.FieldJobs.giveEgg(s)) return showToast('All six egg spots are full. Hatch one and come back.');
          delete m.nurseryEgg;
          m.body='Your egg is in the Pokémon menu. Take good care of it!';
          save(); renderThread(); refreshProfile();
        },'primary-btn'));
      }
      if ((m.reward || m.caretakerReturn) && !m.claimed)
        card.appendChild(button(m.caretakerReturn ? 'Welcome home' : 'Claim gift', () => claim(m), 'primary-btn'));
      if (!m.read && m!==pending) {
        const btn = button('Mark read', () => {
          read(m);
          card.classList.remove('unread');
          btn.remove();
        }, 'mark-read');
        card.appendChild(btn);
      }
      log.appendChild(card);
      return card;
    }
    // Save the exchange immediately so navigating away during typing cannot lose a reward.
    let pending = null, timer = null, answered = false, delivered = 0;
    let partCount=1;
    function advancePart(){
      messageTick();
      delivered++;
      if(delivered>=partCount)return false;
      renderThread(pending);
      return true;
    }
    // Leave unopened mail unread if the player exits before delivery.
    let incoming = [], justArrived = null;
    function messageTick() { if(getState().alerts?.chime!==false) P.SoundFx?.playEffect('message',.22); }
    function deliverIncoming() {
      clearTimeout(timer);
      if (!incoming.length || pending !== incoming[0]) return;
      if(thread.hidden||!thread.getClientRects().length){endTyping();return;}
      if(document.hidden){timer=setTimeout(deliverIncoming,600);return;}
      if(advancePart()){
        timer=setTimeout(deliverIncoming,1150);
        return;
      }
      const next = incoming.shift();

      read(next);
      pending = incoming[0] || null;
      delivered = 0;
      justArrived = next;
      renderThread();
      justArrived = null;
      if (pending) timer = setTimeout(deliverIncoming,1150);
      else trimHistory(getState(),current);
    }
    function endTyping() {
      clearTimeout(timer);
      incoming = [];
      pending = null;
    }
    function exchange(question, body, extra = {}) {
      if (pending) return;
      search.blur();
      const m = recordExchange(getState(), current, nameOf(current), question, body, extra);
      save();
      view = 'messages';
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        messageTick();
        answered = true;
        renderThread(m);
        return;
      }
      pending = m;
      delivered = 0;
      renderThread(m);
      function deliver() {
        if (pending !== m) return;
        if (advancePart()) {
          timer = setTimeout(deliver, 2050);
        } else {
          endTyping();
          answered = true;
          renderThread();
          if (messages(current).some(item=>!item.read)) open(current);
        }
      }
      timer = setTimeout(deliver, 2400);
    }
    function chooseSpecies() {
      previousScroll = log.scrollTop;
      view = 'species';
      renderActions();
      search.value = '';
      matches();
      search.focus();
    }
    const prompts = {
      'Field advice':'Any tips for exploring around here?',
      'Field fact':'What can change which Pokémon I see in the wild?',
      'Earning money':'How can I earn more Pokédollars?', 'Wild berries':'Where can I gather berries in the wild?',
      'Razz or Pinap?':'When should I use a Razz Berry instead of a Pinap Berry?',
      'Bluk or Sitrus?':'What’s special about Bluk and Sitrus Berries?',
      'Friendship':'How close are my partner and I?', 'A day in care':'What will my Pokémon do while it’s with you?',
      'Casting a line':'How do I get started with fishing?', 'Better rods':'How can I earn a better rod?',
      'Where to look':'Where do you like to look for bugs?', 'Bug survey':'How am I doing with the bug survey?',
      'A fainted friend':'What should I do if a Pokémon faints?', 'Healing the team':'How can I get my team back to full health?',
      'Ancient Pokémon':'What are ancient Pokémon?', 'Ask more':'Could you tell me about another ancient Pokémon?',
      'Fossil research':'What can you tell me about fossil research here?'
    };
    function openMaterials(redeem=false,refresh=null){
      if(pending||P.Opening.guided(getState()))return;
      const s=getState(), panel=element('dialog','oak-materials');
      panel.setAttribute('aria-label','Evolution supplies');
      panel.onclose=()=>{panel.remove();if(refresh){refresh();syncRewards()}else renderActions()};
      document.body.append(panel);
      function draw(source=null,target=null){
        const cost=Progression.materialCost(s,source);
        const top=element('div','supply-top');
        const exit=button('×',()=>panel.close(),'supply-close');
        exit.setAttribute('aria-label','Close');
        top.append(element('strong','',redeem?'Sidequest reward':'Exchange spares'),element('span','','₽'+s.pokedollars.toLocaleString()),exit);
        panel.replaceChildren(top);
        const name=id=>Data.ITEMS[id].name;
        function tile(id,action){
          const el=button('',action,'shop-item');
          el.innerHTML=itemIconImg(id,36);
          el.append(element('strong','',name(id)),element('small','','Owned ×'+(s.bag[id]||0)));
          return el;
        }
        if(source===null){
          panel.append(element('p','',s.journey.count>=4?
            'Trade two spares for one item. If you have just one spare, I can exchange it for ₽3,000. You always keep your last copy.':
            'Trade two spares for one item. You always keep your last copy.'));
          const list=element('div','shop-grid');
          for(const id of Progression.materials)if(Progression.materialCost(s,id))list.append(tile(id,()=>draw(id)));
          if(list.childElementCount)panel.append(list);
          else panel.append(element('p','help-text','No spare materials to exchange yet.'));
        }else if(cost){
          const back=button('← Back',()=>target?draw(source):redeem?panel.close():draw());
          const payment=source?cost.qty+' × '+name(source)+(cost.cash?' + ₽'+cost.cash.toLocaleString():''):'1 sidequest reward';
          panel.append(back,element('p','','Use '+payment+' for one item.'));
          if(!target){
            const list=element('div','shop-grid');
            for(const id of Progression.materials)if(id!==source)list.append(tile(id,()=>draw(source,id)));
            panel.append(list);
          }else{
            const pic=element('div','');
            pic.innerHTML=itemIconImg(target,44);
            const confirm=button('Receive '+name(target),()=>{
              if(!panel.open||s!==getState())return;
              if(!Progression.exchangeMaterial(s,target,source,cost))return draw();
              save();refreshProfile();panel.close();
              showToast('Received 1 × '+name(target)+'!');
            },'primary-btn');
            confirm.disabled=s.pokedollars<cost.cash;
            panel.append(pic,element('p','',Data.ITEMS[target].desc),confirm);
          }
        }else return redeem?panel.close():draw();
        panel.scrollTop=0;
        exit.focus({preventScroll:true});
      }
      draw(redeem?'':null);
      panel.showModal();
    }
    function renderActions() {
      const lookup = view === 'species';
      const choices = $('thread-actions');
      const options = [...(topics[current] || [])];
      if(P.Opening?.guided(getState()))options.length=0;
      const trainer=Progression.trainers[current];
      if(current.startsWith('leader_')){
        const index=Number(current.slice(7));
        const entry=P.Journey.leaders[index];
        options.push(['Training tip',[index===0?'Check your move’s type as well as your Pokémon’s. Water and Grass moves are especially good against my team.':entry[2]]],['Your team',['I train with '+entry[5].map(([id])=>Data.SPECIES_BY_ID[id].name).join(', ')+'.']]);
        if(index===0)options.push(['Trail cooking',['Berries travel well. I always pack a few extra for the walk home!']]);
      }
      if(trainer){
        const extra={
          swimmer:['Swimming partners','I count laps by the Wingull on the pier. They never sit still, so I always swim an extra one!'],
          ace_trainer:['Training habits','I lead with a different partner each morning. It keeps me from relying on the same opening.'],
          breeder:['Raising a team','I keep notes on the little things. Which berry did they like? Who came running first?'],
          bird_keeper:['Dawn walks','At dawn I close my eyes and count the different calls before I start walking.'],
          hiker:['Packing light','One spare pair of socks. Best advice I ever got on the trail.']
        }[current];
        options.push(['Field advice',trainer.note]);
        options.push(['Next challenge',({
          swimmer:'I’m learning to turn at the buoy without losing speed. Want to race someday?',
          breeder:'I watch who shares the last berry. It tells me a lot about a team.',
          hiker:'Last week I thought a Geodude was my seat. We both got a surprise!',
          ace_trainer:'I replay my losses in my head. There’s usually a turn I’d play differently.',
          bird_keeper:'A little Taillow wakes me up before my alarm every morning.'
        })[current]]);
        if(extra)options.push(extra);
      }
      const study = current==='oak' && getState().missions?.active?.find(m=>m.id===Missions.sleepStudy);
      if (study) options.splice(1,0,['Research tip',()=>Missions.stageOf(study)]);
      $('thread-back').setAttribute('aria-label', view !== 'messages' ? 'Back to chat' : inDex() ? 'Back to entry' : 'Back to contacts');
      $('thread-missions').hidden = view !== 'messages' || !['oak','fisherman','reports','fossil_maniac',...P.Journey.sideRoles].includes(current)||P.Opening?.guided(getState());
      $('thread-missions').disabled = !!pending;
      $('thread-composer').hidden = view === 'missions' || !options.length;
      $('thread-topics').hidden = lookup;
      $('oak-species').hidden = !lookup;
      if (lookup) return;
      choices.replaceChildren();
      const q=current==='reports'&&P.Journey.question(getState());
      const quiz=q&&view==='messages';
      $('thread-composer').classList.toggle('league-quiz',!!quiz);
      $('thread-topics').querySelector('.topic-question').textContent=quiz?'Blaine · '+q.text:'What would you like to talk about?';
      if(quiz){
        $('thread-composer').hidden=false;
        q.choices.forEach((choice,i)=>{
          const option=button(choice,()=>{
            if(pending)return;
            const reply=P.Journey.answer(getState(),q.index,i);
            if(reply)exchange(choice,'Blaine · '+reply,{assignment:'kanto'});
          },'contact-action');
          option.disabled=!!pending;choices.append(option);
        });return;
      }
      if(current==='oak'&&Progression.materials.some(id=>Progression.materialCost(getState(),id))&&!P.Opening.guided(getState())){
        const supplies=button('Exchange spare items',()=>openMaterials(),'contact-action');
        supplies.disabled=!!pending;
        choices.append(supplies);
      }
      if(P.Journey.canRequest(getState(),current)){
        const request=button('Ask for a sidequest',()=>{
          if(!pending&&P.Journey.canRequest(getState(),current)&&P.Journey.offer(getState(),current)){save();open(current)}
        },'contact-action');
        request.disabled=!!pending;choices.append(request);
      }
      if(P.meetContact && (current==='caretaker' || current==='nurse_joy')){
        const visit=button(current==='caretaker'?'Meet nearby':'Call Nurse',askVisit,'contact-action');
        visit.disabled=!!pending;choices.append(visit);
      }
      if(['fossil_maniac','fisherman'].includes(current)){
        const task=Progression.mission(getState(),current);
        if(task&&!task.ready)options.unshift(['Next step',()=>{
          const lead=current==='fisherman'?'Let’s see how you handle a rod. Every cast counts.':'Each clue brings us a little closer to the ancient sea.';
          return [lead,task.detail||requests[task.id],task.progress];
        }]);
      }
      for (const [label, reply, id] of options) {
        const title = label === 'Ancient Pokémon' && getState().fossilLessons?.length ? 'More ancient Pokémon'
          : label === 'Fossils' && getState().fossilIndex ? 'More fossils' : label;
        const btn = button(title, reply ? () => {
          if (label === 'Research tip') {
            const stage=reply();
            const details=stage.done ? [stage.step.report] :
              [stage.step.story,stage.step.label+' · '+study.progress[stage.step.id]+'/'+stage.step.target];
            return exchange('How can I help with The Sound of Sleep?',details,
              {missionId:study.id,stage:stage.index});
          }
          if (label === 'Better rods') {
            const mission=Progression.mission(getState(),current);
            if (mission) return reviewMission(mission);
          }
          if (label === 'Bug survey') {
            const m = Progression.mission(getState(), current);
            if (m) return reviewMission(m);
          }
          const lines = typeof reply === 'function' ? reply() : reply;
          if(label==='Next step')return exchange('What should I work on next?',lines,{assignment:Progression.mission(getState(),current)?.id});
          if (label === 'Ancient Pokémon') {
            const species = getState().fossilLessons.at(-1);
        const item=({138:'helix_fossil',140:'dome_fossil',142:'old_amber',345:'root_fossil',347:'claw_fossil'})[species];
        const caption='We believe it looked something like this.';
            return exchange(title===label ? prompts[label] : prompts['Ask more'], [...lines,caption], {attachment:{species,silhouette:true},specimenItem:item});
          }
          if (label === 'Fossils') {
            const {item}=lines;
            return exchange(title===label ? 'What does a fossil look like?' : 'Could I see another fossil?',
              lines.lines,{attachment:{item}});
          }
          exchange(prompts[title]||'What can you tell me about '+title.toLowerCase()+'?', lines);
        } : chooseSpecies);
        if (id) btn.id = id;
        btn.disabled = !!pending;
        choices.appendChild(btn);
      }
      if (answered && !pending) {
        const thanks = button('Thank you', () => {
          const dex = inDex();
          close();
          if (dex) showContacts();
          else renderGrid();
        }, 'thanks');
        choices.appendChild(thanks);
      }
    }
    function reviewMission(m) {
      if (!m) return;
      if(m.role) return exchange('How am I doing with '+m.title+'?', [m.detail,
        (m.ready?'You did it! ':'So far, ')+m.count+' of '+m.need+'. '+(m.ready?'Your mission card is ready.':'Keep going!')], {assignment:m.id});
      const remaining = Math.max(0, m.need - m.count);
      const total = Math.max(0, m.total - m.registered);
      const needs = [];
      if (remaining) needs.push(remaining + ' more ' + m.type + ' ' + (remaining === 1 ? 'type' : 'types'));
      if (total) needs.push(total + ' more Pokédex ' + (total === 1 ? 'entry' : 'entries') + ' in total');
      const next = m.ready ? 'You’ve done it! Your reward is ready.' : 'Here’s your log so far. ' + m.progress + '.';
      exchange('How am I doing on the ' + m.reward + ' survey?',
        'One day you might land a bigger one than mine!' + '\n' + next, { assignment:m.id, survey: m.id, surveyReady: m.ready });
    }
    function takeMission(role,m,refresh) {
      const state=getState();
      if(pending) return;
      if(role==='fisherman') {
        if(!Progression.claimRod(state,m.id)) return;
        Progression.addMessage(state,'claimed_'+m.id,state.contacts[role],m.reward,
          'You’ve earned my trust. Take the '+m.reward+' and these five lures. Let me know what bites!',
          {contact:role,completed:m.id,starts:Progression.mission(state,role)?.id,assignment:Progression.mission(state,role)?.id,
            attachments:[{item:m.id,qty:1},{item:'fishing_lure',qty:5}]});
      } else {
        if(m.blocked) return showToast('Hatch an egg first. I’ll save your reward!');
        if(!P.FieldJobs.claim(state,role,m.id)) return;
      }
      Progression.sync(state);
      save(); refreshProfile(); refresh();
      showToast(m.reward==='Next stage'?'Next stage unlocked!':'Received '+m.reward+(role==='fisherman'?' and five lures':'')+'!');
    }
    function showMissions() {
      if (pending) return;
      if (view === 'messages') previousScroll = log.scrollTop;
      view = 'missions';
      renderThread();
    }
    // Both PokéNav entry points use the same cards. Only the contact filter differs.
    function missionCard(list, {id, giver, title, detail, progress, choice, label, action, completed}) {
      const state=getState();
      if(!completed && Progression.waiting(state,id)){
        const mail=state.pokenavInbox.find(m=>m.id===state.missionMail[id]);
        progress='';label=mail?'Read message':'Message on the way';
        detail='Read the invitation to start this mission.';
        action=mail?()=>{if(pending)return;openInbox();open(contactOf(mail),mail);}:null;
      }
      const card = action ? button('', action, 'review-mission')
        : element(completed ? 'button' : 'article', 'review-mission');
      card.dataset.mission = id;
      if(giver?.endsWith(' · Main mission'))card.classList.add('main-mission');
      const ready=action && /^(next$|claim|finish research|collect|receive|unlock |accept |next stage|start next stage)/i.test(label||'');
      if(ready)card.classList.add('reward-ready');
      if (completed) {
        card.type = 'button';
        card.disabled = true;
        card.classList.add('mission-complete');
      }
      const heading = element('span','mission-heading');
      heading.append(element('strong','',title),element('small','',giver));
      card.append(heading, P.TypeIcons.inText(element('span','',detail)));
      if(progress){
        const addLine=(text,cls='')=>{
          card.appendChild(P.TypeIcons.inText(element('span','mission-progress '+cls,text)));
          const match=cls==='route-option'&&text.match(/(\d+)\s*\/\s*(\d+)/);
          if(match&&+match[2]){
            const bar=document.createElement('progress');
            bar.value=+match[1];bar.max=+match[2];bar.setAttribute('aria-label',text);card.append(bar);
          }
        };
        if(choice){
          const showRoutes=()=>{
            card.append(element('strong','mission-choice',choice.index==null?'Complete either objective':'Choose either for this step'));
            addLine(choice.routes[0],'route-option');
            card.append(element('span','route-or','OR'));
            addLine(choice.routes[1],'route-option');
          };
          if(choice.index==null)showRoutes();
          else progress.split('\n').forEach((line,i)=>{
            if(i===choice.index)showRoutes();
            else if(i!==choice.hintRow)addLine(line);
          });
        }else addLine(progress);
      }
      if (label || completed) card.appendChild(element('strong',ready?'mission-cta new-content':'mission-cta',completed ? 'Completed' : label));
      list.appendChild(card);
    }
    function leagueCard(list,refresh,kind){
      const s=getState(),card=P.Journey.view(s);
      if(!card)return;
      if(card.ready)card.action=()=>{
        if(pending||!P.Journey.advance(s,card.key))return;
        save();refreshProfile();refresh();
        if(kind==='reports'&&view==='messages'&&!pending)open('reports');
      };
      if(card.quiz){card.label='Answer in chat';card.action=()=>{if(!pending){openInbox();open('reports')}}}
      if(s.journey.phase==='road'&&!s.journey.stats.side&&!Progression.waiting(s,card.id)&&!Object.keys(s.journey.requests).length){
        const sender=P.Journey.sideRoles.find(role=>P.Journey.canRequest(s,role));
        if(sender){
          card.label='Ask '+nameOf(sender)+' for a sidequest';
          card.action=()=>{if(!pending&&P.Journey.canRequest(s,sender)&&P.Journey.offer(s,sender)){save();openInbox();open(sender)}};
        }else card.progress+='\nA request will be available after '+Math.ceil((300-s.journey.sideClock)/60)+' more min on the map.';
      }
      missionCard(list,card);
    }
    function missionList(list, kind = null, inline = false) {
      const state = getState();
      list.replaceChildren();
      const refresh = () => inline ? renderThread() : kind ? showMissions() : missionList(list);
      const roles = Progression.questRoles;
      if(!kind||kind==='oak'){
        if(state.opening && (inline||!['waiting','mail'].includes(state.opening.stage))){
          const n=Progression.caught(state);
          missionCard(list,{id:'dex_main',giver:'Professor Oak · Main mission',title:'Complete the Pokédex',
            detail:'Register every species. Catching and evolving both count.',
            progress:Progression.nextUnlock(state)+' · '+n+'/386',completed:n===386});
        }
        const next=P.IdleModes.nextLesson(state);
        if(next)missionCard(list,{...next,giver:'Professor Oak · Main mission',
          label:next.ready?'Unlock '+P.IdleModes.MODE_META[next.modeId].name:null,
          action:next.ready?()=>{
            if(P.IdleModes.learn(state,next.modeId)){
              save();refresh();showToast(P.IdleModes.MODE_META[next.modeId].name+' unlocked in Idle Modes.');
            }
          }:null});
      }
      if(!kind||kind==='reports')leagueCard(list,refresh,kind);
      const vouchers=Progression.researchBalance(state);
      if(!kind&&vouchers)missionCard(list,{id:'supply_choice',title:'Evolution supplies',giver:'Sidequest reward',
        detail:'Pick an evolution item for every three sidequests you turn in.',
        progress:vouchers+' available',label:'Collect reward',action:()=>openMaterials(true,refresh)});
      for(const role of P.Journey.sideRoles){
        if(kind&&kind!==role)continue;
        const q=state.journey?.requests?.[role];if(!q)continue;
        const gift=q.reward.items.map(t=>t.qty+' × '+Data.ITEMS[t.item].name).join(' · ');
        const bonus=(state.journey.favorsPaid||0)%3===2?' · Next turn-in includes an evolution item':'';
        missionCard(list,{id:q.id,title:'Sidequest',giver:nameOf(role),detail:P.Journey.describe(q.goal),
          progress:(q.stats[q.goal.type]||0)+'/'+q.goal.count+' · ₽'+q.reward.cash+' · '+gift+bonus,
          label:q.done?'Collect rewards':kind&&!inline?'':'View sidequest',action:kind&&!inline&&!q.done?null:()=>{
            if(pending)return;
            if(!q.done){openInbox();open(role,null,true);return}
            if(P.Journey.resolve(state,role,q.id)){save();refreshProfile();refresh();showToast('Received ₽'+q.reward.cash+' · '+gift+(bonus?' · Choose an evolution item in Missions':''))}
          }});
        if(!q.done&&!Progression.waiting(state,q.id)){
          // A sibling control avoids nesting a delete button inside a tappable card.
          const group=element('div','quest-with-delete');
          group.append(list.lastElementChild);
          const remove=button('',()=>{
            if(remove.getAttribute('aria-pressed')!=='true'){
              remove.setAttribute('aria-pressed','true');
              remove.setAttribute('aria-label','Confirm deletion');
              remove.textContent='Delete?';
              return;
            }
            if(P.Journey.resolve(state,role,q.id,true)){save();refresh();syncRewards()}
          },'quest-delete');
          remove.setAttribute('aria-label','Delete sidequest from '+nameOf(role));
          remove.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>';
          group.append(remove);
          list.append(group);
        }
      }
      const rodTitle = id => Data.ITEMS[id].name + ' + 5 lures';
      for (const role of roles) {
        if (kind && role !== kind) continue;
        const m = Progression.mission(state,role);
        if (!m) continue;
        missionCard(list, {
          id:m.id, giver:nameOf(role)+(['fisherman','fossil_maniac'].includes(role)?' · Main mission':' · Sidequest'), title:m.title || rodTitle(m.id),
          detail:m.detail || requests[m.id], progress:m.progress, label:m.key==='pacify'&&!m.ready?'Meet nearby':m.blocked?'Egg slots full · Hatch one first':m.ready ? (m.reward==='Next stage'?'Start next stage':'Collect rewards') : 'Ask about progress',
          action() {
            if(m.key==='pacify'&&!m.ready)return P.meetAngry(m);
            if(m.ready) return takeMission(role,m,refresh);
            if (!kind) {
              openInbox();
              open(role);
            }
            reviewMission(Progression.mission(getState(),role));
          }
        });
      }
      const matchesContact = def => !kind || (def.giver || names.oak) === nameOf(kind);
      for (const {def, inst, readyToClaim} of Missions.getOverview(state).active) {
        if (!matchesContact(def)) continue;
        const stage = Missions.stageOf(inst);
        const steps = stage ? [stage.step] : def.steps;
        const progress = steps.map(step =>
          step.label + ' · ' + (inst.progress?.[step.id] || 0) + '/' + step.target).join('\n');
        const card = {
          id:def.id, giver:(def.giver || names.oak)+(def.id===Missions.forecastStudy?' · Sidequest':' · Main mission'), title:def.title + (stage ? ' · Stage ' + (stage.index+1) : ''),
          detail:stage?.step.story || def.summary, progress
        };
        if (stage?.done && !stage.last) {
          card.label = 'Next stage →';
          card.action = () => {
            if (!Missions.advanceStage(state,def.id,stage.index)) return;
            save();
            refresh();
          };
        } else if (readyToClaim) {
          if(def.id===Missions.forecastStudy){
            missionCard(list,{...card,progress:progress+' · Choose one stone'});
            const actions=element('span','stone-choice');
            for(const stone of ['sun_stone','moon_stone']){
              const choice=button(Data.ITEMS[stone].name,()=>{if(pending||!choice.isConnected)return;if(finishResearch(def.id,stone))refresh();},'primary-btn new-content');
              choice.insertAdjacentHTML('afterbegin',itemIconImg(stone,22));
              actions.append(choice);
            }
            list.lastElementChild.append(actions);
            continue;
          }
          card.label = stage ? 'Finish research' : 'Claim reward';
          card.action = () => { if (finishResearch(def.id)) refresh(); };
        }
        missionCard(list,card);
      }

      const completed = [];
      if((!kind||kind==='oak')&&state.journey?.unlocks?.idle&&state.idleUnlocks?.length){
        completed.push({id:'league_idle',title:'PokéNav upgrade',giver:names.oak,detail:'Idle Modes unlocked.'});
      }else if(!kind||kind==='oak')for(const id of state.idleUnlocks||[]){
        const mode=P.IdleModes.MODE_META[id];
        if(mode)completed.push({id:'idle_'+id,title:'Field lesson · '+mode.name,giver:names.oak,
          detail:mode.desc+' '+P.IdleModes.frequency(id)+'.'});
      }

      for(const [idx,badge] of (state.journey?.history||[]).entries()){
        if(!kind||kind==='leader_'+idx)completed.push({id:'gym_'+idx,title:badge.badge+' Badge',giver:badge.name,detail:'Earned '+badge.date});
      }
      for (const id of state.missions?.completed || []) {
        const def = Missions.getDefinition(id);
        if (def && matchesContact(def)) completed.push({id,giver:def.giver || names.oak,title:def.title,detail:def.summary});
      }
      if (!kind || kind === 'fisherman') {
        for (const id of Object.keys(Progression.rods)) {
          if (state.bag[id]) completed.push({id,giver:nameOf('fisherman'),title:rodTitle(id),detail:requests[id]});
        }
      }
      for(const role of new Set([...P.FieldJobs.roles,...P.Journey.sideRoles])) if(!kind || role===kind) {
        for(const task of state.fieldJobHistory?.[role] || [])
          completed.push({...task,giver:nameOf(role),progress:task.reward});
      }
      // Keep delete and other auxiliary actions with their original sidequest.
      if(!inline){
        const first=[...list.children].filter(card=>card.classList.contains('reward-ready'));
        const league=list.querySelector('[data-mission="kanto"]');
        if(league&&!first.includes(league))first.push(league);
        const main=[...list.children].filter(card=>card.classList.contains('main-mission')&&!first.includes(card));
        list.prepend(...first,...main);
      }
      const finished=[...list.children].filter(el=>el.classList.contains('mission-complete'));
      if (completed.length||finished.length) {
        const history=element('details','eco-fold mission-history');
        history.append(element('summary','','Completed · '+(completed.length+finished.length)),...finished);
        for (const card of completed) missionCard(history,{...card,completed:true});
        list.append(history);
      }
      if (!list.childElementCount) list.appendChild(element('div','thread-bubble','No missions yet.'));
    }
    function renderThread(target) {
      const t = tasks(current);
      const mission = view === 'missions', lookup = view === 'species';
      $('thread-name').textContent = nameOf(current);
      const avatar=$('chat-avatar');
      if(avatar.dataset.contact!==current){
        avatar.replaceChildren();avatar.dataset.contact=current;portrait(avatar,current);
      }
      $('thread-missions').classList.toggle('new-content',!!t.ready);
      $('thread-missions').textContent = t.ready?'Claim reward':t.active.length?'Mission · '+t.active.length:'Missions';
      renderActions();
      if (lookup) return;
      log.replaceChildren();
      if (mission) {
        missionList(log,current);
        log.scrollTop = 0;
        return;
      }
      const all = recentMessages(getState().pokenavInbox,current,target)
        .filter(m=>!inDex()||m.read)
        .filter(m=>!incoming.length || m===pending || !incoming.includes(m));
      if (target) limit = Math.max(limit, all.indexOf(target) + 1);
      if (all.length > limit) {
        log.appendChild(button('Earlier messages', () => {
          const offset = log.scrollHeight - log.scrollTop;
          limit += 12;
          renderThread();
          log.scrollTop = log.scrollHeight - offset;
        }, 'older'));
      }
      let focus;
      const latestSurvey = all.find(m => m.survey);
      // Project live progress onto the newest invitation, without copying mission state into mail.
      const offers = new Map(), anchors = new Map();
      for (const msg of all.slice(0,limit)) {
        const id = assignedMission(msg);
        if (id && !anchors.has(id)) anchors.set(id,msg);
      }


      if (anchors.size) {
        const cards = document.createElement('div');
        missionList(cards,current,true);
        for (const card of cards.querySelectorAll('[data-mission]')) {
          const anchor = anchors.get(card.dataset.mission);
          if (!anchor) continue;
          if (pending) card.disabled = true;
          const group=card.closest('.quest-with-delete');
          if(group&&pending)group.querySelector('.quest-delete').disabled=true;
          offers.set(anchor,group||card);
        }
      }
      for (const msg of all.slice(0, limit).reverse()) {
        const offer = offers.get(msg);
        const photos=[...(msg.specimenItem?[{item:msg.specimenItem}]:[]),
          ...(msg.attachments || msg.itemPhotos?.map(item=>({item})) || (msg.attachment?[msg.attachment]:[]))];
        if(current==='oak' && (msg.id==='oak_battle_kit'||msg.id?.startsWith('gift_'))){
          // Older saves have only item IDs on the same gift messages.
          for(const [i,a] of photos.entries())if(a.item){
            const qty=msg.id==='oak_battle_kit'?({potion:5,revive:4})[a.item]:1;
            photos[i]={...a,qty:a.qty||qty,gift:true};
          }
        }
        const fossil=current==='fossil_maniac' && Data.ITEMS[msg.attachment?.item]?.category==='fossil';
        const textParts=(fossil?0:msg.leadReplies?.length||0)+1;
        const visible=msg===pending?delivered:Infinity;
        const count=Number(photos.length>0);
        if(msg===pending)partCount=textParts+count+Number(!!offer);
        const card=bubble(msg,latestSurvey,!!offer);
        if(photos.length && visible>textParts){
          const tray=element('article','thread-bubble reward-tray');
          for(const image of photos)photo(tray,image);
          if(tray.childElementCount)log.append(tray);
        }
        if(offer && visible>textParts+count)log.appendChild(offer);
        if(msg===pending)typingBubble();
        if(msg===target)focus=card;
      }






      if (all.length <= limit && log.children.length >= 26) {
        [...log.children].slice(0,3).forEach((el,i) => {
          if (!el.querySelector('button') && el !== focus) el.style.opacity = [.5,.67,.82][i];
        });
      }
      if (!all.length) {
        const greeting = {
          reports: 'Level, move and evolution updates will appear here.',
          oak: 'Ah, there you are! I’ve just opened my field notebook.',
          chef: 'One moment, I’ve got a pan on the stove! What are we making?',
          caretaker: 'Everyone’s settled in for a nap. How’s your partner?',
          nurse_joy: 'How’s the team feeling today?',
          fossil_maniac: 'Sorry, just brushing the dust off my notes!',
          fisherman: 'Line’s in the water. I’ve got a minute.',
          bug_catcher: 'Hi hi! Guess what I found in the grass!'
        }[current];
        log.appendChild(greeting ? element('div','thread-bubble',greeting) : element('p','empty-thread','No messages yet.'));
      }
      if (focus && !pending) {
        focus.classList.add('opened-message');
        log.scrollTop = Math.min(log.scrollHeight - log.clientHeight, focus.offsetTop - 8);
      } else log.scrollTop = log.scrollHeight;
    }
    function open(kind, target, missions = false, animate = true) {
      endTyping();
      answered = false;
      current = kind;
      limit = 12;
      previousScroll = 0;
      view = missions ? 'missions' : 'messages';
      thread.hidden = false;
      if (!inDex()) {
        $('pnav-panel-inbox').classList.add('in-thread');
        $('area-info-popup').scrollTop = 0;
      }
      const focus = target || messages(kind).find(m => !m.read);
      if (animate && !missions && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        incoming = messages(kind).filter(m=>!m.read).reverse();
        if (incoming.length) {
          pending = incoming[0];
          delivered = 0;
          renderThread(pending);
          timer = setTimeout(deliverIncoming,1150);
          return;
        }
      }
      if (!missions && !inDex() && readThread(getState(), kind)) {
        if (!missions) messageTick();
        trimHistory(getState(),kind);
        save();
      }
      renderThread(focus);
    }
    function close() {
      if (!current) return;
      if (inDex()) {
        grid.after(thread);
        $('dex-detail-modal').querySelector('.dex-detail-card').classList.remove('consulting-oak');
        $('ask-dex-oak')?.focus({ preventScroll: true });
      }
      endTyping();
      current = null;
      thread.hidden = true;
      $('oak-species').hidden = true;
      $('pnav-panel-inbox').classList.remove('in-thread');
      log.replaceChildren();
      results.replaceChildren();
    }
    function back() {
      if (!current) return false;
      if (view !== 'messages') {
        view = 'messages';
        renderThread();
        log.scrollTop = previousScroll;
      } else {
        const dex = inDex();
        close();
        if (!dex) renderGrid();
      }
      return true;
    }
    function ask(sp) {
      search.blur();
      const caught = !!getState().pokedex?.[sp.id]?.caught;
      exchange('Where can I find ' + sp.name + '?', [...Oak.where(sp, getRows(), caught),
        caught ? 'Here’s the picture from your Pokédex.' : 'Watch for this outline!'], {attachment:{species:sp.id,silhouette:!caught}});
    }
    function matches() {
      results.replaceChildren();
        const found = Oak.search(search.value).filter(sp=>!P.FieldRules.paused(sp.id) || getState().pokedex?.[sp.id]?.caught);
      if (!found.length) results.textContent = 'No match. Try a name or Pokédex number.';
      for (const sp of found) {
        const btn = button('#' + String(sp.id).padStart(3, '0') + ' ' + sp.name, () => ask(sp));
        btn.dataset.species = sp.id;
        results.appendChild(btn);
      }
      results.scrollTop = 0;
    }
    $('thread-back').onclick = back;
    $('thread-missions').onclick = showMissions;
    search.oninput = matches;
    search.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        results.querySelector('button')?.click();
      }
    };
    return {
      portrait, syncRewards,
      receive(message) {
        if (!current || thread.hidden || view!=='messages' || !thread.getClientRects().length ||
            contactOf(message)!==current) return false;
        if (pending) {
          incoming.push(message);
          return true;
        }
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
          incoming=[message];pending=message;delivered=0;
          renderThread(message);
          timer=setTimeout(deliverIncoming,1150);
          return true;
        }
        read(message);
        messageTick();
        renderThread(message);
        return true;
      },
      back, close, inDex, missionList,
      render() {
        if (!current) renderGrid();
        else if (view === 'messages' && !inDex() && !pending) {
          const scroll = log.scrollTop;
          renderThread();
          log.scrollTop = scroll;
        }
      },




      fromDex(sp) {
        const card = $('dex-detail-modal').querySelector('.dex-detail-card');
        card.classList.add('consulting-oak');
        card.appendChild(thread);
        open('oak',null,false,false);
        ask(sp);
        card.scrollTop = 0;
      }
    };
  };
})(window.PokeEco);
