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

  const habitats = {
    forest: 'the edge of a forest', park: 'a shady park', city: 'a quiet street in town',
    freshwater: 'the banks of a river', saltwater: 'the coast', water: 'the water’s edge',
    mountain: 'a trail higher up the mountain', grassland: 'a patch of tall grass', cave: 'a cave entrance',
    beach: 'a stretch of sandy beach', wetland: 'the reeds in a marsh', desert: 'a dry, sandy trail',
    volcanic: 'warm volcanic ground', glacier: 'a snowy mountainside', farmland: 'the edge of a field'
  };

  function where(sp, rows) {
    const name = sp.name;
    if (sp.traits?.includes('fossil_revival_only')) return [
      'Ah, ' + name + '! My oldest field notes won’t help us with this one.',
      'It lived long ago. A fossil expert might be able to bring one back.'
    ];
    const odds = rows.find(r => r.species.id === sp.id)?.percent || 0;
    const opening = !odds ? 'I haven’t spotted ' + name + ' around here in these conditions. Let’s think about where it feels at home.'
      : odds < 0.5 ? 'A ' + name + ' here? You’d be very lucky to see one. Still, I’d keep my eyes open!'
      : odds < 2 ? name + ' does visit this area, but sightings are few and far between.'
      : odds < 5 ? 'I’ve seen ' + name + ' nearby from time to time. Be patient and watch for movement.'
      : odds <= 12 ? 'This is a good place to look for ' + name + '. Take your time and you may spot one.'
      : 'You’ve picked a fine spot! I see ' + name + ' around here quite often.';
    const pages = [opening];
    if (sp.id === 129) pages.push('Look for little splashes in a pond or a slow river. An Old Rod and a lure should do the trick.');
    else {
      const places = sp.biomes.map(id => habitats[id]).filter(Boolean);
      if (places.length) pages.push('I’d start near ' + places.slice(0, 2).join(' or ') + '.');
      const clue = { bridge:'the shade below a bridge', pier:'a pier', waterfall:'the spray of a waterfall',
        tunnel:'a tunnel entrance', pond_river:'the bank of a pond', power:'power lines', garden:'a flower garden' };
      const place = sp.osm.map(id => clue[id]).find(Boolean);
      if (place) pages.push('While you’re out, pay special attention to ' + place + '.');
    }
    const times = { night:'after dark', day:'in daylight', dawn:'at sunrise', dusk:'at dusk', dawn_dusk:'just after sunrise or near sunset' };
    if (sp.id === 131) pages.push('Circle Friday on your calendar. That’s when I’d go looking.');
    else if (sp.moon === 'full') pages.push('Try coming back when the full moon is high.');
    else if (times[sp.time]) pages.push('You’ll have a better chance ' + times[sp.time] + '.');
    const weather = Object.keys(Ecology.WEATHER_BOOSTS).find(id =>
      Ecology.WEATHER_BOOSTS[id].types.some(type => sp.types.includes(type)));
    const advice = { clear:'a clear day', rain:'a rainy day', partly_cloudy:'a day with scattered clouds',
      cloudy:'an overcast day', windy:'a breezy day', snow:'a snowy day', fog:'a misty morning' };
    if (['cold','hot'].includes(sp.temp)) pages.push('It seems happiest when the weather turns ' + sp.temp + '.');
    else if (advice[weather]) pages.push('If you don’t see one today, give it another try on ' + advice[weather] + '.');
    return pages;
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

  global.PokeEco.Oak = { ensureBriefing, where, friendship };
})(window);
