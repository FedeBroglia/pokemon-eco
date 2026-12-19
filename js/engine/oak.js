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

  function where(sp, rows) {
    const name = sp.name;
    const hints = Ecology.habitatClues(sp);
    if (sp.stage === 0 || sp.traits.some(t => ['disguise_only','fossil_revival_only'].includes(t))) {
      return ['Ah, ' + name + '! Let me check my research notes.', ...hints];
    }
    const odds = rows.find(r => r.species.id === sp.id)?.percent || 0;
    const opening = !odds ? 'I haven’t spotted ' + name + ' around here in these conditions. Let’s think about where it feels at home.'
      : odds < 0.5 ? 'A ' + name + ' here? You’d be very lucky to see one. Still, I’d keep my eyes open!'
      : odds < 2 ? name + ' does visit this area, but sightings are few and far between.'
      : odds < 5 ? 'I’ve seen ' + name + ' nearby from time to time. Be patient and watch for movement.'
      : odds <= 12 ? 'This is a good place to look for ' + name + '. Take your time and you may spot one.'
      : 'You’ve picked a fine spot! I see ' + name + ' around here quite often.';
    return [opening, ...hints];
  }

  function friendship(mon) {
    if (!mon) return ['Let’s find you a partner first. Choose a Pokémon from your party.'];
    const who = mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name;
    const moves = ['cut','rock_smash','headbutt','flash','dig','sweet_scent']
      .map(id => ({ name: id.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase()), ...Ecology.getPartnerMoStatus(mon, id) }))
      .filter(m => m.canLearn).sort((a,b) => a.required - b.required);
    const next = moves.find(m => !m.unlocked);
    const ready = moves.filter(m => m.unlocked).map(m => m.name);
    return [
      'How’s ' + who + ' doing? Let me take a look… Your friendship is at ' + (mon.friendship ?? 70) + ' out of 255.',
      'Take walks together and share a berry now and then. Those little moments help ' + who + ' learn to trust you.',
      ready.length && 'You can already count on ' + who + ' to help with ' + ready.join(', ') + '!',
      next && 'When your friendship reaches ' + next.required + ', try using ' + next.name + ' together.',
      'At 255, your partner can even run ahead to pick up berries and items for you!'
    ].filter(Boolean);
  }

  global.PokeEco.Oak = { ensureBriefing, search, where, friendship };
})(window);
