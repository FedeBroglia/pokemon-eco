// The Inbox and Pokédex use one thread view. Keep old mail and pending gifts
// in their original save records. Only player-initiated exchanges roll off.
(function (P) {
  'use strict';
  const { Data, GbaAssets, Progression, Oak, Storage, Missions } = P;
  function contactOf(m) {
    if (m.contact) return m.contact;
    if (/^(birthday_partner_|everstone_gift_)/.test(m.id)) return 'partner';
    if (m.caretakerReturn || m.sender === 'Traveling Caretaker') return 'caretaker';
    if (m.sender === 'Professor Oak' || /^oak_/.test(m.id)) return 'oak';
    return 'archive';
  }
  function markRead(save, message) {
    if (!message || message.read || !save.pokenavInbox.includes(message)) return false;
    message.read = true;
    return true;
  }
  function recordExchange(save, kind, sender, question, body) {
    const m = { id: 'chat_' + kind + '_' + Date.now(), contact: kind, sender, question, body,
      date: Storage.getTodayKey(), read: true, exchange: true };
    save.pokenavInbox.unshift(m);
    let count = 0;
    save.pokenavInbox = save.pokenavInbox.filter(msg =>
      !msg.exchange || msg.contact !== kind || ++count <= 12);
    return m;
  }
  P.Mail = { contactOf, markRead, recordExchange };

  P.createInbox = function ({ getState, getRows, getPartner, trainerFrame, updateBadge, refreshProfile,
      showToast, showIdle, renderResearch }) {
    const $ = id => document.getElementById(id);
    const grid = $('contact-grid'), thread = $('nav-thread'), log = $('thread-log');
    const search = $('oak-search'), results = $('oak-results');
    const inDex = () => $('dex-detail-modal').contains(thread);
    const names = { oak: 'Professor Oak', partner: 'Your partner', archive: 'Other messages', caretaker: 'Traveling Caretaker' };
    const advice = {
      fisherman: 'Watch for ripples on the water. A lure and a little patience go a long way.',
      bug_catcher: 'Try shaking a tree with Headbutt. You might surprise a Bug Pokémon.',
      nurse_joy: 'I’m out on my rounds. Bring me your team in the field and I’ll help them recover.',
      fossil_maniac: 'If you find an ancient fossil, bring it to me in the field. I’d love to take a look!',
      chef: 'Bring some Razz and Pinap Berries when we meet again. We can make a treat for your partner!',
      caretaker: 'Make sure you have a friend to travel with before leaving a Pokémon in my care.'
    };
    const requests = {
      old_rod: 'My old rod has seen me through a lot. Show me one Water species in your Pokédex and I’ll know you’re serious.',
      good_rod: 'Ready to try deeper water? I’ll trust you with my Good Rod once you’ve registered 25 species, including 3 different Water types.',
      super_rod: 'This is my finest rod. Show me 60 species, including 6 different Water types, and it’s yours.',
      bug_survey: 'I’m surveying Bug Pokémon! Show me three different Bug species in your Pokédex.'
    };
    let current = null, view = 'messages', limit = 12, previousScroll = 0;
    const nameOf = kind => getState().contacts?.[kind] || names[kind] || 'PokéNav';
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
      const url = kind === 'oak' ? P.RedSpritesBundle?.oak_portrait?.dataUrl
        : kind === 'partner' && partner ? Data.getFallbackSpriteUrl(partner.speciesId, partner.shiny)
        : kind === 'archive' ? GbaAssets.getItemIconUrl('poke_ball') : null;
      if (url) {
        const image = element('img');
        image.alt = '';
        image.src = url;
        frame.appendChild(image);
      } else if (Progression.roles[kind]) {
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

    function tasks(kind) {
      const state = getState();
      if (kind === 'oak') {
        const active = Missions.getOverview(state).active.filter(e => (e.def.giver || names.oak) === names.oak);
        return { active, ready: active.some(e => e.readyToClaim) };
      }
      const m = Progression.mission(state, kind);
      return { active: m ? [m] : [], ready: m?.ready };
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
      for (const kind of new Set([...unread.keys(), ...kinds])) {
        const tile = button('', () => open(kind), 'contact-tile');
        tile.dataset.contact = kind;
        grid.appendChild(tile);
        portrait(tile, kind);
        tile.appendChild(element('strong', '', nameOf(kind)));
        if (unread.has(kind)) {
          const badge = element('span', 'contact-count', String(unread.get(kind)));
          badge.setAttribute('aria-label', unread.get(kind) + ' unread');
          tile.appendChild(badge);
        }
        const t = tasks(kind);
        if (t.active.length) tile.appendChild(element('small', t.ready ? 'is-ready' : '', t.ready ? 'Reward ready' : 'Mission active'));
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
        const mon = state.caretakerStay?.mon;
        if (!mon) return;
        state.caretakerStay = null;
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
    function bubble(m) {
      if (m.question) log.appendChild(element('div', 'my-reply', m.question));
      const card = element('article', 'thread-bubble' + (m.read ? '' : ' unread'));
      const heading = element('div', 'thread-stamp');
      const title = ['archive', 'partner'].includes(current) ? [m.sender, m.title].filter(Boolean).join(' · ') : m.title;
      heading.append(element('strong', '', title), element('small', '', m.date));
      // Early trainer messages pointed at a call button that has since moved.
      const body = m.contact && !m.exchange ? String(m.body || '')
        .replace('Give me a call for your reward.', 'Check Missions for your reward.')
        .replace('Call me and show me your Pokédex.', 'Show me your Pokédex under Missions.')
        .replace('Call me if you’d like to help', 'Message me if you’d like to help') : m.body;
      card.append(heading, element('div', '', body));
      if (m.idleMode) card.appendChild(button('View mode', () => { read(m); showIdle(m.idleMode); }));
      if (m.contact && !m.exchange && Progression.roles[m.contact])
        card.appendChild(button('See missions', () => { read(m); showMissions(); }));
      if ((m.reward || m.caretakerReturn) && !m.claimed)
        card.appendChild(button(m.caretakerReturn ? 'Welcome home' : 'Claim gift', () => claim(m), 'primary-btn'));
      if (!m.read) {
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
    function exchange(question, body) {
      const m = recordExchange(getState(), current, nameOf(current), question, body);
      save();
      view = 'messages';
      renderThread(m);
    }
    function showMissions() {
      if (view === 'messages') previousScroll = log.scrollTop;
      view = 'missions';
      renderThread();
    }
    function missionList(t) {
      const state = getState();
      const completed = [];
      if (current === 'oak') {
        renderResearch(log, t.active, showMissions);
        for (const id of state.missions.completed) {
          const def = Missions.getDefinition(id);
          if (def && (def.giver || names.oak) === names.oak) completed.push(def.title);
        }
      } else {
        const fishing = current === 'fisherman';
        if (fishing) {
          for (const key of Object.keys(Progression.rods)) if (state.bag[key]) completed.push(Data.ITEMS[key].name);
        } else if (current === 'bug_catcher' && state.bugSurveyComplete) completed.push('Bug survey');
        const m = t.active[0];
        if (m) {
          const reward = m.reward + (fishing ? ' + 5 lures' : '');
          const card = element('article', 'thread-bubble');
          card.append(element('strong', '', reward), element('p', '', requests[m.id]), element('div', '', m.progress));
          if (m.ready) {
            const claim = button('Take ' + reward, () => {
              if (!(fishing ? Progression.claimRod(state, m.id) : Progression.claimSurvey(state))) return;
              Progression.sync(state);
              exchange('Here’s my Pokédex!', fishing
                ? 'You’ve earned my trust. Take the ' + m.reward + ' and these five lures. Let me know what bites!'
                : 'Thanks for the fieldwork! I’ve put five Poké Balls in your Bag.');
              refreshProfile();
            }, 'primary-btn');
            claim.id = 'claim-rod';
            card.appendChild(claim);
          }
          log.appendChild(card);
        }
      }
      if (completed.length) {
        log.appendChild(element('strong', 'thread-caption', 'Completed'));
        completed.forEach(title => log.appendChild(element('div', 'thread-bubble', title)));
      } else if (!t.active.length) log.appendChild(element('div', 'thread-bubble', 'No missions yet.'));
    }
    function renderThread(target) {
      const t = tasks(current);
      const mission = view === 'missions', lookup = view === 'species';
      $('thread-name').textContent = nameOf(current);
      $('thread-back').textContent = view !== 'messages' ? '‹ Chat' : inDex() ? '‹ Entry' : '‹ Contacts';
      $('thread-missions').hidden = mission || lookup;
      $('thread-missions').textContent = 'Missions' + (t.active.length ? ' (' + t.active.length + ')' : '');
      $('thread-actions').hidden = mission || lookup || (current !== 'oak' && !advice[current]);
      $('oak-where').hidden = $('oak-friendship').hidden = current !== 'oak';
      $('thread-advice').hidden = current === 'oak';
      $('oak-species').hidden = !lookup;
      log.hidden = lookup;
      if (lookup) return;
      log.replaceChildren();
      if (mission) {
        missionList(t);
        log.scrollTop = 0;
        return;
      }
      const all = messages(current);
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
        const card = bubble(msg);
        if (msg === target) focus = card;
      }
      if (!all.length) {
        const greeting = current === 'oak' ? 'Hello! What would you like to know?' : advice[current];
        log.appendChild(element('div', 'thread-bubble', greeting || 'No messages yet.'));
      }
      if (focus) {
        focus.classList.add('opened-message');
        log.scrollTop = focus.offsetTop - 8;
      } else log.scrollTop = log.scrollHeight;
    }
    function open(kind, target, missions = false) {
      current = kind;
      limit = 12;
      previousScroll = 0;
      view = missions ? 'missions' : 'messages';
      thread.hidden = false;
      if (!inDex()) {
        $('pnav-panel-inbox').classList.add('in-thread');
        $('area-info-popup').scrollTop = 0;
      }
      renderThread(target || messages(kind).find(m => !m.read));
    }
    function close() {
      if (!current) return;
      if (inDex()) {
        grid.after(thread);
        $('dex-detail-modal').querySelector('.dex-detail-card').classList.remove('consulting-oak');
        $('ask-dex-oak')?.focus({ preventScroll: true });
      }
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
      exchange('Where can I find ' + sp.name + '?', Oak.where(sp, getRows()).join(' '));
    }
    function matches() {
      results.replaceChildren();
      const found = Oak.search(search.value);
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
    $('thread-advice').onclick = () => exchange('Any advice?', advice[current]);
    $('oak-where').onclick = () => {
      previousScroll = log.scrollTop;
      view = 'species';
      renderThread();
      search.value = '';
      matches();
      search.focus();
    };
    search.oninput = matches;
    search.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        results.querySelector('button')?.click();
      }
    };
    $('oak-friendship').onclick = () => exchange('How’s my partner doing?', Oak.friendship(getPartner()).join(' '));
    return {
      back, close, inDex,
      render() {
        if (!current) renderGrid();
        else if (view === 'messages' && !inDex()) {
          const scroll = log.scrollTop;
          renderThread();
          log.scrollTop = scroll;
        }
      },
      preview(m) {
        read(m);
        open(contactOf(m), m);
      },
      missions(kind) { open(kind, null, true); },
      fromDex(sp) {
        const card = $('dex-detail-modal').querySelector('.dex-detail-card');
        card.classList.add('consulting-oak');
        card.appendChild(thread);
        open('oak');
        ask(sp);
        card.scrollTop = 0;
      }
    };
  };
})(window.PokeEco);
