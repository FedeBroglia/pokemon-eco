// The Inbox and Pokédex use one thread view. Keep old mail and pending gifts
// in their original save records. Bound read chat exchanges and level reports.
(function (P) {
  'use strict';
  const {setTimeout,clearTimeout,requestAnimationFrame}=window.PokeEco?.clock || window;
  const { Data, GbaAssets, Progression, Oak, Storage } = P;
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
  const protectedMail = m => m.sideInvite || !m.read || m.nurseryEgg || (!m.claimed && (m.reward || m.caretakerReturn));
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
      m.completed || (!m.exchange && !m.levelReport && !m.moveReport && !m.evolutionReport && !m.id?.startsWith('oak_money_')));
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

  P.createInbox = function ({ evolutionOptions, itemIconImg, getState, getRows, getEnvironment, getPartner, trainerFrame, updateBadge, refreshProfile,
      showToast, showIdle, showContacts, showMission, openMoves, openEvolution }) {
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

    function renderGrid() {
      const state = getState();
      const unread = new Map(), kinds = new Set(['oak', ...Object.keys(state.contacts || {})]);
      for (const msg of state.pokenavInbox) {
        const kind = contactOf(msg);
        kinds.add(kind);
        if (!msg.read) unread.set(kind, (unread.get(kind) || 0) + 1);
      }
      grid.replaceChildren();
      const offers=new Set(state.pokenavInbox.filter(m=>m.sideInvite&&state.missionMail?.[m.starts]===m.id).map(contactOf));
      const keyContacts=['reports','oak','nurse_joy','caretaker','chef','fossil_maniac','partner'];
      const top=new Set([...offers,...unread.keys(),...keyContacts.filter(k=>k==='reports'||kinds.has(k))]);
      const rest=[...kinds].filter(k=>!top.has(k));
      const more=element('details','contact-archive');
      more.append(element('summary','','Other contacts ('+rest.length+')'));
      const archive=element('div','contact-tiles');
      more.append(archive);
      const focus=element('h3','contact-heading','Sidequest offers');
      if(offers.size)grid.append(focus);
      let heading=false;
      for (const kind of [...top,...rest]) {
        if(!offers.has(kind)&&!heading){
          heading=true;
          grid.append(element('h3','contact-heading','Messages & services'));
        }
        const tile = button('', () => open(kind), 'contact-tile');
        tile.dataset.contact = kind;
        (top.has(kind)?grid:archive).appendChild(tile);
        portrait(tile, kind);
        tile.appendChild(element('strong', '', nameOf(kind)));
        if (unread.has(kind)) {
          const badge = element('span', 'contact-count', String(unread.get(kind)));
          badge.setAttribute('aria-label', 'Unread chat');
          tile.appendChild(badge);
        }
      }
      if(rest.length)grid.append(more);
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
      const specimenPhoto = !attachment.qty && current==='fossil_maniac' && ['old_amber','dome_fossil','helix_fossil','root_fossil','claw_fossil'].includes(attachment.item);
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
    function bubble(m) {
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

      const evolving=m.evolutionReport && [...getState().party,...getState().box].find(p=>p.uid===m.monUid && p.evolutionNotice?.length);
      const body = evolving ? (evolving.nickname || Data.SPECIES_BY_ID[evolving.speciesId].name)+' can evolve!' : fossil ? fossil.desc :
        m.contact && !m.exchange ? String(m.body || '')
        .replace('Give me a call for your reward.', 'Check Missions for your reward.')
        .replace('Call me and show me your Pokédex.', 'Show me your Pokédex under Missions.')
        .replace('Call me if you’d like to help', 'Message me if you’d like to help') : m.body;
      heading.append(element('strong','',title), element('small','',m.date));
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
      if(m.walkId){
        const entry=P.Adventure.maps(getState()).find(r=>r.walkId===m.walkId);
        if(entry?.points)card.append(button('Open walking map',()=>P.Adventure.view(entry,getState()),'primary-btn'));
      }
      if(m.moveReport&&[...getState().party,...getState().box].some(p=>p.uid===m.monUid)){
        card.append(button('View moves',()=>openMoves(m.monUid),'primary-btn move-report'));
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
      'Training tip':'What should I work on in battle?', 'Your team':'Who did you train for our match?',
      'On the road':'What have you been up to lately?',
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
      panel.onclose=()=>{panel.remove();if(refresh)refresh();else renderActions()};
      document.body.append(panel);
      function draw(source=null,target=null){
        const cost=Progression.materialCost(s,source);
        const top=element('div','supply-top');
        const exit=button('×',()=>panel.close(),'supply-close');
        exit.setAttribute('aria-label','Close');
        top.append(element('strong','','Sidequest reward'),element('span','','₽'+s.pokedollars.toLocaleString()),exit);
        panel.replaceChildren(top);
        const name=id=>Data.ITEMS[id].name;
        function tile(id,action){
          const el=button('',action,'shop-item');
          el.innerHTML=itemIconImg(id,36);
          el.append(element('strong','',name(id)),element('small','','Owned ×'+(s.bag[id]||0)));
          return el;
        }
        if(cost){
          const back=button('← Back',()=>target?draw(source):panel.close());
          const payment='1 sidequest reward';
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
              if(redeem)P.MissionLog.record(s,'Evolution supplies','Your chosen item is in your Bag.',[{item:target,qty:1}]);
              save();refreshProfile();panel.close();
              showToast('Received 1 × '+name(target)+'!');
            },'primary-btn');
            confirm.disabled=s.pokedollars<cost.cash;
            panel.append(pic,element('p','',Data.ITEMS[target].desc),confirm);
          }
        }else return panel.close();
        panel.scrollTop=0;
        exit.focus({preventScroll:true});
      }
      draw('');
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
        const gym=P.Kanto.gyms[index];
        if(gym){
          const team=gym.steps.at(-1).team.map(t=>Data.SPECIES_BY_ID[t.species].name);
          options.push(...gym.topics,['Your team','I trained with '+team.join(', ')+' for our match.']);
        }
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
        options.push(['On the road',({
          swimmer:'I’m learning to turn at the buoy without losing speed. Want to race someday?',
          breeder:'I watch who shares the last berry. It tells me a lot about a team.',
          hiker:'Last week I thought a Geodude was my seat. We both got a surprise!',
          ace_trainer:'I replay my losses in my head. There’s usually a turn I’d play differently.',
          bird_keeper:'A little Taillow wakes me up before my alarm every morning.'
        })[current]]);
        if(extra)options.push(extra);
      }
      $('thread-back').setAttribute('aria-label', view !== 'messages' ? 'Back to chat' : inDex() ? 'Back to entry' : 'Back to contacts');
      $('thread-composer').hidden = !options.length;
      $('thread-topics').hidden = lookup;
      $('oak-species').hidden = !lookup;
      if (lookup) return;
      choices.replaceChildren();
      $('thread-topics').querySelector('.topic-question').textContent='What would you like to talk about?';
      if(current==='fossil_maniac'&&P.FieldJobs.researchFossils(getState()).length){
        const restore=button('Restore a fossil',()=>P.restoreResearchFossil?.(),'contact-action');
        restore.disabled=!!pending;choices.append(restore);
      }
      if(current==='caretaker'&&P.NurseryUI&&getState().journey?.unlocks?.eggs){
        $('thread-composer').hidden=false;
        choices.append(button('Nursery',()=>P.NurseryUI.open(getState(),()=>{save();renderThread()}),'contact-action'));
      }
      if(P.meetContact && ['caretaker','nurse_joy'].includes(current)){
        const visit=button(current==='caretaker'?'Meet nearby':'Call Nurse',askVisit,'contact-action');
        visit.disabled=!!pending;choices.append(visit);
      }
      for (const [label, reply, id] of options) {
        const title = label === 'Ancient Pokémon' && getState().fossilLessons?.length ? 'More ancient Pokémon'
          : label === 'Fossils' && getState().fossilIndex ? 'More fossils' : label;
        const btn = button(title, reply ? () => {
          const lines = typeof reply === 'function' ? reply() : reply;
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
    function renderThread(target) {
      const lookup=view==='species';
      $('thread-name').textContent = nameOf(current);
      const avatar=$('chat-avatar');
      if(avatar.dataset.contact!==current){
        avatar.replaceChildren();avatar.dataset.contact=current;portrait(avatar,current);
      }
      renderActions();
      if (lookup) return;
      log.replaceChildren();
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
      for (const msg of all.slice(0, limit).reverse()) {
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
        if(msg===pending)partCount=textParts+count;
        const card=bubble(msg);
        if(photos.length && visible>textParts){
          const tray=element('article','thread-bubble reward-tray');
          for(const image of photos)photo(tray,image);
          if(tray.childElementCount)log.append(tray);
        }
        if(msg===pending)typingBubble();
        if(msg===target)focus=card;
      }






      if (all.length <= limit && log.children.length >= 26) {
        [...log.children].slice(0,3).forEach((el,i) => {
          if (!el.querySelector('button') && el !== focus) el.style.opacity = [.5,.67,.82][i];
        });
      }
      if(!pending&&!inDex())for(const m of all){
        if(!m.sideInvite||getState().missionMail?.[m.starts]!==m.id)continue;
        const id=m.starts,q=getState().journey?.requests?.[current];
        const offer=element('article','mission-preview mission-offer');
        const answer=accept=>{
          if(!P.MissionLog.respond(getState(),m,accept))return;
          save();
          if(accept)showMission(id);
          else renderThread();
        };
        offer.append(element('strong','',q?.id===id?'Sidequest · '+P.Journey.describe(q.goal)+' × '+q.goal.count:m.title));
        if(q?.id===id){
          const prizes=q.reward.items.map(it=>it.qty+' × '+Data.ITEMS[it.item].name);
          offer.append(element('span','','Reward · '+(q.customReward||'₽'+q.reward.cash+' · '+prizes.join(', '))));
          offer.append(button('Decline',()=>answer(false),''));
        }
        offer.append(button('Accept sidequest',()=>answer(true),'primary-btn new-content'));
        log.append(offer);
      }
      const links=!pending&&!inDex()?P.MissionLog.previews(getState(),current):[];
      for(const item of links){
        const preview=element('article','mission-preview');
        preview.append(element('strong','',item.label),element('span','',item.detail),
          button('View mission',()=>showMission(item.id),'primary-btn'));
        log.append(preview);
      }
      if (!all.length&&!links.length) {
        const greeting = {
          reports: 'Level, move and evolution updates will appear here.',
          oak: 'Ah, there you are! I’ve just opened my field notebook.',
          chef: 'One moment, I’ve got a pan on the stove! What are we making?',
          caretaker: 'Everyone’s settled in for a nap. How’s your partner?',
          nurse_joy: 'How’s the team feeling today?',
          fossil_maniac: 'Sorry, just brushing the dust off my notes!',
          fisherman: 'Line’s in the water. I’ve got a minute.',
          bug_catcher: 'Hi hi! Guess what I found in the grass!'
        }[current] || Progression.trainers[current]?.greeting ||
          (current.startsWith('leader_')?P.Kanto.gyms[Number(current.slice(7))]?.greeting:null);
        log.appendChild(greeting ? element('div','thread-bubble',greeting) : element('p','empty-thread','No messages yet.'));
      }
      if (focus && !pending) {
        focus.classList.add('opened-message');
        log.scrollTop = Math.min(log.scrollHeight - log.clientHeight, focus.offsetTop - 8);
      } else log.scrollTop = log.scrollHeight;
    }
    function open(kind, target, animate = true) {
      endTyping();
      answered = false;
      current = kind;
      limit = 12;
      previousScroll = 0;
      view = 'messages';
      thread.hidden = false;
      if (!inDex()) {
        $('pnav-panel-inbox').classList.add('in-thread');
        $('area-info-popup').scrollTop = 0;
      }
      const focus = target || messages(kind).find(m => !m.read);
      if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        incoming = messages(kind).filter(m=>!m.read).reverse();
        if (incoming.length) {
          pending = incoming[0];
          delivered = 0;
          renderThread(pending);
          timer = setTimeout(deliverIncoming,1150);
          return;
        }
      }
      if (!inDex() && readThread(getState(), kind)) {
        messageTick();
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
      exchange('Where can I find ' + sp.name + '?', [...Oak.where(sp, getRows(), caught,getEnvironment?.(),getState()),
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
    search.oninput = matches;
    search.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        results.querySelector('button')?.click();
      }
    };
    return {
      portrait, open, openMaterials,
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
      back, close, inDex,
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
        open('oak',null,false);
        ask(sp);
        card.scrollTop = 0;
      }
    };
  };
})(window.PokeEco);
