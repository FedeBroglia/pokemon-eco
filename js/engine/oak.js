(function (global) {
  'use strict';
  const { Data, Ecology, Storage, WorldApi } = global.PokeEco;

  function briefing(env, live) {
    const now = new Date();
    const phase=WorldApi.getMoonPhase(now),moon=phase.id;
    const lines = [];
    const weather = live && Ecology.WEATHER_BOOSTS[env.weather];
    if (weather && !/offline|fallback/i.test(env.weatherSource || '')) {
      lines.push('Look for ' + weather.types.join(', ') + ' types.');
    }
    if(live){
      const event=WorldApi.regionalWeather?.(env,now);
      if(event?.fog)lines.push('Coastal fog is drawing out Ghost and Water types.');
      if(event?.dust)lines.push('Watch for Ground and Rock types in the blowing dust.');
      if(event?.monsoon)lines.push('Monsoon rains are bringing out pond Pokémon.');
      if(event?.highWater)lines.push('After days of rain, Water types are exploring the riverbanks.');
    }
    if(live){const sky=PokeEco.Meteors?.report(env,now.getTime());if(sky)lines.push(sky);}
    if(env.conditionPreview?.calendar)return lines.join(' ');
    if (live && env.astroEvent === 'Blood Moon') lines.push('A Blood Moon favors Ghost types tonight.');
    else if (phase.estimatedPeak){
      const offset=WorldApi.getLocalTimeInfo(now,env.utcOffsetSec,env.lon).offsetSec*1000;
      const day=ms=>Math.floor((+ms+offset)/86400000);
      const d=day(phase.estimatedPeak)-day(now);
      const when=['was two days ago','was yesterday','is today','is tomorrow','is in two days'][d+2];
      lines.push('The estimated '+moon+' moon peak '+when+'. Look for '+(moon==='full'?'Fairy':'Ghost')+' types at night.');
    }

    if (live && env.parkDensity) lines.push('There’s extra activity in this green space.');
    if (!lines.length) lines.push('Visit a familiar spot at dusk. Different types come out as the light changes.');
    return lines.join(' ');
  }

  // Keep field facts alongside the spawn rules. The topic picker avoids repeats.
  const phenomena = {
    progress:['You notice things with experience, don’t you? Revisit a familiar path after earning a Badge. You may be surprised by what you spot!'],
    outbreak:['When lots of one species turn up together, we call it an outbreak. Your Radar will tell you which Pokémon to look for while you’re nearby.'],
    pollination:['Warm spring sunshine brings flowers into bloom. Keep an eye out for the Pokémon carrying pollen between them!'],
    fireflies:['On a humid night, watch for little lights in parks and wetlands. Volbeat and Illumise sometimes signal to one another there.'],
    upwelling:['Coastal winds can bring deeper water to the surface. When your Radar reports an upwelling, watch for more fishing spots!'],
    electrical:['Electric Pokémon are drawn to power lines and substations. A thunderstorm can stir them up far from those places, too!'],
    spores:['After rain, spores drift through forests and marshes. You might come across Shroomish or a Pokémon taking a nap.'],
    dragons:['Some of the most seasoned Trainers have spotted dragons around mountain passes, waterfalls and lakes. Watch your Radar after earning all eight Badges!'],
    migrations:['After your seventh Badge, look closely at passing herds. You might spot a rare family or an evolved Pokémon leading the way!'],
    headbutt:['A rustle overhead might be a sleeping Slakoth! Even a good shake with Headbutt doesn’t always wake one up.'],
    chorus:['Up early? Listen just before sunrise. The dawn chorus draws out birds and Pokémon with powerful voices.', 'Watch the sky, too. A whole flock might pass overhead.'],
    golden:['Have you noticed the long shadows at sunrise and sunset?', 'Some Pokémon favor those short golden hours. Visit the same patch of grass twice and compare your notes!'],
    moon:['A full moon gives us more than one night to look for Fairy Pokémon.', 'I count the day and a half on either side of the peak. That gives you a three-day window!'],
    dark:['On a new moon, there’s hardly any moonlight at all. That’s when I’d look for Ghost Pokémon after dark.'],
    water:['Walk along a lakeshore and watch where the land meets the water. You can meet both swimmers and land Pokémon there.', 'Even a big lake won’t attract every sea dweller. Some prefer the coast.'],
    travel:['Different continents have their own familiar faces. Tauros favors North America, while Kangaskhan favors Australia and Oceania.', 'A visitor can turn up far from home, but that’s a lucky sighting indeed!'],
    rain:['After rain, look for the little creatures sheltering under leaves. The first couple of dry hours are a good time to find a Caterpie.'],
    parks:['Parks and nature reserves are busy places. You’ll see more Pokémon there, though the rare ones are still shy.'],
    caves:['Look near cave mouths and tunnels. The cool shade and rocky ground draw out Rock and Ground Pokémon.'],
    pairs:['Spotted a Slowpoke? Check the water beside it. Sometimes there’s a Shellder close by!'],
    season:['Seasons turn gradually, and they’re opposite on either side of the equator. As winter settles in, keep an eye out for Ice Pokémon.'],
    latitude:['Warmth-loving Pokémon favor a whole belt around the equator. Farther north or south, even well before the poles, the cold-loving ones take over.'],
    weather:['Try visiting a familiar spot in different weather. Rain suits Water and Bug Pokémon, while the wind favors Flying Pokémon.']
  };
  function phenomenon(state) {
    const keys = Object.keys(phenomena);
    let remaining = keys.filter(k=>!state.oakNotes?.includes(k));
    if (!remaining.length) {
      remaining = keys.filter(k=>k!==state.oakNotes.at(-1));
      state.oakNotes = [];
    }
    const key = remaining[Math.floor(Math.random()*remaining.length)];
    (state.oakNotes ||= []).push(key);
    return phenomena[key];
  }

  function search(query, generation) {
    const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9♀♂]/g, '');
    const q = normalize(query).replace(/^0+(?=\d)/, '');
    return Data.SPECIES_LIST.filter(sp => global.PokeEco.FieldRules.matchesGeneration(sp.id, generation) &&
      (!q || normalize(sp.name).includes(q) || String(sp.id) === q));
  }

  function recognition(sp) {
    return (/^[aeiou]/i.test(sp.name) ? 'An ' : 'A ') + sp.name + '! I see you’ve registered one in your Pokédex. Well done!';
  }

  function where(sp, rows, registered,env,save) {
    if(sp.id===235&&save&&!PokeEco.Missions?.paintUnlocked(save))return [save.journey?.count>=4?
      'Smeargle? I’m studying some curious marks on leaves. Once we finish A Brush with Color, your PokéNav will be able to spot its trails.':
      'Smeargle paints with its tail! Come see me after you earn the Rainbow Badge. I could use your help tracking down its work.'];
    if(sp.id===235)return [sp.name+'? I’ve seen its work!',...Ecology.habitatClues(sp)];
    if (PokeEco.FieldRules.paused(sp.id)) return [sp.name+' is keeping out of sight. I have no confirmed sightings to share.'];
    if(PokeEco.FieldRules.eggOnly(sp.id)) return [registered?recognition(sp):'Ah, '+sp.name+'!', ...Ecology.habitatClues(sp)];
    const name = sp.name;
    const hints = Ecology.habitatClues(sp).concat(Ecology.evolutionClues(sp));
    if(env&&sp.stage!==0){
      if([290,291,292].includes(sp.id))return [name+'? Let me check my notes.',...hints];
      if(sp.id===143&&env.badges<3)return ['Look for Snorlax asleep near bridges. It takes a special tune to wake one. I’ll have more to tell you after your third Badge.'];
      const row=rows.find(r=>r.species.id===sp.id);
      if(!row&&Ecology.evolutionFloor(sp.id)>PokeEco.Journey?.bands[env.badges]?.[2])
        return ['I wouldn’t expect a wild '+name+' until you’ve earned more Badges.',...Ecology.evolutionClues(sp)];
      const live=Ecology.fieldClues(sp,row,env,save);
      if(live.length){
        for(let i=hints.length-1;i>=0;i--)if(/^It’s shy\.|^Try fishing /.test(hints[i])||(/^Try using /.test(hints[i])&&live.some(line=>line.includes('usual habitat'))))hints.splice(i,1);
        hints.unshift(...live.slice(0,4));
      }
    }
    let opening;
    if (sp.stage === 0) {
      opening = name + ' is a ' + (sp.mythical ? 'Mythical' : 'Legendary') + ' Pokémon.';
    } else if (sp.traits.some(t => ['disguise_only','fossil_revival_only'].includes(t))) {
      opening = 'Ah, ' + name + '!';
    } else {
      const odds = rows.find(r => r.species.id === sp.id)?.percent || 0;
      opening = !odds ? 'I wouldn’t expect to see ' + name + ' here right now. Try another habitat or time of day.'
        : odds < 0.02 ? 'You’d be very lucky to see ' + name + ' here!'
        : odds < .1 ? name + ' is a rare visitor here.'
        : odds < .5 ? 'I’ve spotted ' + name + ' nearby now and then.'
        : odds <= 2 ? 'This is a good spot for ' + name + '.'
        : 'I see ' + name + ' around here quite often!';
    }
    // Keep the initial sighting and habitat together. Follow up with field clues.
    const sky=PokeEco.Sky?.clue(sp,{...env,devMode:save?.devMode,badges:save?.journey?.count??env?.badges??0});
    if(sky)hints.unshift(sky);
    const [first, ...details] = hints;
    if(registered)opening=recognition(sp)+' '+opening;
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
    if (bond >= 200) return [who + ' feels right at home with you. I think you’ve become a favorite part of that little one’s day.', 'Keep an eye on your partner when a wild Pokémon bats away a Poké Ball. You might get a helping hand!'];
    if (bond >= 140) return [who + ' perks up at the sound of your voice. I’d say you’re good friends!', 'If you spot a familiar Pokémon on your walk, let '+who+' try a little field battle. A few words of encouragement go a long way!'];
    if (bond >= 70) return [who + ' is starting to trust you. See how close it stays?', 'A little picnic might be nice! Pick a Razz, Nanab or Pinap Berry under Partner Care in '+who+'’s summary.'];
    return [who + ' seems a little distant. That’s all right. Give it time.', 'Start with a quiet walk together. When you stop for a rest, offer your partner a berry.'];
  }

  global.PokeEco.Oak = { briefing, phenomena, phenomenon, search, recognition, where, friendship };
})(window);
