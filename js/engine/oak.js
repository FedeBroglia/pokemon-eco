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

  function where(sp, rows) {
    const row = rows.find(r => r.species.id === sp.id);
    const odds = row?.percent || 0;
    const rating = !row ? 'outside the current encounter pool' : odds < 0.5 ? 'almost unheard of here'
      : odds < 2 ? 'very rare here' : odds < 5 ? 'unusual here' : odds <= 12 ? 'fairly common here' : 'very common here';
    if ((sp.traits || []).includes('fossil_revival_only')) return sp.name + ' comes from a fossil. No new fossils are available right now.';
    const tips = [sp.name + ' is ' + rating + '.'];
    const habitats = (sp.biomes || []).slice(0, 3).map(id => Ecology.BIOME_META[id]?.name || id);
    if (habitats.length) tips.push('Try ' + habitats.join(' or ') + '.');
    const places = (sp.osm || []).map(id => Ecology.OSM_BY_ID[id]?.desc).filter(Boolean);
    if (places.length) tips.push('Look near ' + places[0].split(' (')[0].toLowerCase() + '.');
    const time = { night: 'at night', day: 'in daylight', dawn: 'at dawn', dusk: 'at dusk', dawn_dusk: 'around sunrise or sunset' };
    if (sp.id === 131) tips.push('Visit on Friday.');
    if (sp.moon === 'full') tips.push('Try a full moon night.');
    else if (time[sp.time]) tips.push('Go ' + time[sp.time] + '.');
    const weather = Object.values(Ecology.WEATHER_BOOSTS).find(w => w.types.some(type => sp.types.includes(type)));
    if (sp.temp === 'cold' || sp.temp === 'hot') tips.push('It prefers ' + sp.temp + ' weather.');
    else if (weather) tips.push(weather.label + ' weather can help.');
    if (sp.biomes?.includes('mountain')) tips.push('Head for higher ground.');
    return tips.join(' ');
  }

  function friendship(mon) {
    if (!mon) return 'Choose a partner from your party first.';
    const who = mon.nickname || Data.SPECIES_BY_ID[mon.speciesId].name;
    const moves = ['cut','rock_smash','headbutt','flash','dig','sweet_scent']
      .map(id => ({ name: id.replace('_', ' '), ...Ecology.getPartnerMoStatus(mon, id) }))
      .filter(m => m.canLearn).sort((a,b) => a.required - b.required);
    const next = moves.find(m => !m.unlocked);
    const ready = moves.filter(m => m.unlocked).map(m => m.name);
    return who + ' has ' + (mon.friendship ?? 70) + '/255 friendship. Walk together and share berries to grow closer. ' +
      (ready.length ? 'Ready now: ' + ready.join(', ') + '. ' : '') +
      (next ? 'At ' + next.required + ', you can use ' + next.name + '. ' : '') +
      'At 255 your partner can gather nearby berries and items.';
  }

  global.PokeEco.Oak = { ensureBriefing, where, friendship };
})(window);
