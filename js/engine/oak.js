(function (global) {
  'use strict';
  const { Data, Ecology, Storage, WorldApi } = global.PokeEco;

  function briefing(env, live) {
    const now = new Date();
    const moon = WorldApi.getMoonPhase(now).id;
    const lines = [];
    const weather = live && Ecology.WEATHER_BOOSTS[env.weather];
    if (weather && !/offline|fallback/i.test(env.weatherSource || '')) {
      lines.push(weather.label + ' skies and ' + Math.round(env.tempC) + '°C today. Look for ' +
        weather.types.join(', ') + ' types.');
    }
    if (live && env.astroEvent === 'Blood Moon') lines.push('A Blood Moon favors Ghost types tonight.');
    else if (moon === 'full') lines.push('Watch for Fairy types under the full moon tonight.');
    else if (moon === 'new') lines.push('The new moon is a good time to look for Ghost types.');
    else if (live && env.astroEvent && /equinox|solstice/i.test(env.astroEvent)) lines.push('The ' + env.astroEvent + ' may bring unusual visitors.');
    if (live && env.parkDensity) lines.push('There’s extra activity in this green space.');
    if (!lines.length) lines.push('Visit a familiar spot at dusk. Different types come out as the light changes.');
    return lines.join(' ');
  }

  function ensureBriefing(state, env, live) {
    if (!state.started) return false;
    const date = Storage.getTodayKey();
    const id = 'oak_briefing_' + date;
    const inbox = state.pokenavInbox;
    const existing = inbox.find(m => m.id === id);
    if (existing && (!live || existing.local)) return false;
    const body = briefing(env, live);
    if (existing) {
      Object.assign(existing, { body, local: true });
    } else {
      // Replace only yesterday's advice. Keep gifts and research messages intact.
      state.pokenavInbox = inbox.filter(m => !String(m.id).startsWith('oak_briefing_'));
      state.pokenavInbox.unshift({ id, date, sender: 'Professor Oak', title: 'Today’s Briefing',
        body, local: live, read: false });
    }
    return true;
  }

  function search(query) {
    const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9♀♂]/g, '');
    const q = normalize(query).replace(/^0+(?=\d)/, '');
    return Data.SPECIES_LIST.filter(sp => !q || normalize(sp.name).includes(q) || String(sp.id) === q);
  }

  function recognition(sp) {
    return (/^[aeiou]/i.test(sp.name) ? 'An ' : 'A ') + sp.name + '! I see you’ve registered one in your Pokédex. Well done!';
  }

  function where(sp, rows, registered) {
    const name = sp.name;
    const hints = Ecology.habitatClues(sp);
    let opening;
    if (sp.stage === 0) {
      opening = name + ' is a ' + (sp.id === 151 ? 'Mythical' : 'Legendary') + ' Pokémon.';
    } else if (sp.traits.some(t => ['disguise_only','fossil_revival_only'].includes(t))) {
      opening = 'Ah, ' + name + '!';
    } else {
      const odds = rows.find(r => r.species.id === sp.id)?.percent || 0;
      opening = !odds ? 'I wouldn’t expect to see ' + name + ' here right now.'
        : odds < 0.5 ? 'You’d be very lucky to see ' + name + ' here!'
        : odds < 2 ? name + ' is a rare visitor here.'
        : odds < 5 ? 'I’ve spotted ' + name + ' nearby now and then.'
        : odds <= 12 ? 'This is a good spot for ' + name + '.'
        : 'I see ' + name + ' around here quite often!';
    }
    // Keep the initial sighting and habitat together. Follow up with field clues.
    const [first, ...details] = hints;
    if (registered) opening = recognition(sp) + (sp.stage === 0 ? " " + opening : " Here’s where I’d look for another.");
    const intro = [opening, first].filter(Boolean).join(' ');
    const replies = [intro];
    for (const clue of details) {
      const last = replies.length - 1;
      if (last === 0 || (last === 1 && replies[last].length + clue.length > 205)) replies.push(clue);
      else replies[last] += ' ' + clue;
    }
    return replies;
  }

  function friendship(mon) {
    if (!mon) return ['Let’s find you a partner first. Choose a Pokémon from your party.'];
    const who = mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name;
    const bond = mon.friendship ?? 70;
    if (bond >= 255) return [who + ' keeps looking back to make sure you’re coming along. You two are best friends!', 'Let your partner take the lead sometimes. You might get a little help gathering things on your walks.'];
    if (bond >= 200) return [who + ' feels right at home with you. That’s a very strong bond.', 'Try a workout together. I think your partner would love the chance to show you what it can do.'];
    if (bond >= 140) return [who + ' perks up at the sound of your voice. I’d say you’re good friends!', 'Try taking your whole team to Café & Meal. A little time together does everyone good.'];
    if (bond >= 70) return [who + ' is starting to trust you. See how close it stays?', 'Open Pokémon from the menu, tap your partner, then choose a Razz or Pinap Berry under Partner Care.'];
    return [who + ' seems a little distant. That’s all right. Give it time.', 'Start with a quiet walk together. When you stop for a rest, try giving your partner a gentle pat.'];
  }

  global.PokeEco.Oak = { ensureBriefing, search, recognition, where, friendship };
})(window);
