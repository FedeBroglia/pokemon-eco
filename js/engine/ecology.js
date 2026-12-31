/* ==========================================================================
 * Pokémon Eco — Fully Trait- & Data-Driven Ecological Engine (V0.3.6)
 * 15 Biomes · 44 OSM Tag Hooks · Open-Meteo + Air Quality + Calendar + Device
 * 15 Editable Species Traits · 4 Escape Behaviors · Mainline Evolutions
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  // 5 Inherent Species Rarity Tiers (combined with the 1-2-3 Evolution Pyramid)
  const RARITY_TIERS = {
    abundant:   { label: 'Abundant',   mult: 0.95 },
    common:     { label: 'Common',     mult: 0.72 },
    uncommon:   { label: 'Uncommon',   mult: 0.38 },
    rare:       { label: 'Rare',       mult: 0.13 },
    ultra_rare: { label: 'Ultra-Rare', mult: 0.025 }
  };

  const WEATHER_BOOSTS = {
    clear:         { label: 'Sunny / Clear', types: ['Fire', 'Grass', 'Ground'] },
    rain:          { label: 'Rain',          types: ['Water', 'Electric', 'Bug'] },
    partly_cloudy: { label: 'Partly Cloudy', types: ['Normal', 'Rock'] },
    cloudy:        { label: 'Cloudy',        types: ['Fairy', 'Fighting', 'Poison'] },
    windy:         { label: 'Windy',         types: ['Dragon', 'Flying', 'Psychic'] },
    snow:          { label: 'Snow',          types: ['Ice', 'Steel'] },
    fog:           { label: 'Fog',           types: ['Ghost', 'Dark'] }
  };

  // All 15 OSM-Derived Game Biomes
  const BIOME_META = {
    park:       { name: 'Park',             osmHint: 'leisure=park / garden / nature_reserve' },
    forest:     { name: 'Forest',           osmHint: 'natural=wood / landuse=forest' },
    freshwater: { name: 'Freshwater',       osmHint: 'water=pond/lake/river / waterway=*' },
    saltwater:  { name: 'Saltwater / Coast',osmHint: 'natural=bay/reef/coastline / water=sea' },
    grassland:  { name: 'Grassland',        osmHint: 'natural=grassland / landuse=meadow' },
    city:       { name: 'City / Urban',     osmHint: 'landuse=residential / commercial' },
    beach:      { name: 'Beach',            osmHint: 'natural=beach / sand' },
    mountain:   { name: 'Mountain',         osmHint: 'natural=peak / cliff / ridge' },
    wetland:    { name: 'Wetland / Marsh',  osmHint: 'natural=wetland' },
    cave:       { name: 'Cave',             osmHint: 'natural=cave_entrance' },
    desert:     { name: 'Desert / Scrub',   osmHint: 'natural=desert / scrub / heath / dune / bare_rock' },
    farmland:   { name: 'Farmland / Rural', osmHint: 'landuse=farmland / farmyard / pasture' },
    industrial: { name: 'Industrial / Quarry', osmHint: 'landuse=industrial / quarry / mineshaft' },
    glacier:    { name: 'Glacier / Tundra', osmHint: 'natural=glacier / fell / tundra' },
    volcanic:   { name: 'Volcanic / Geothermal', osmHint: 'natural=volcano / hot_spring / geyser' }
  };

  // All 44 OpenStreetMap Hotspot Tag Hooks
  const OSM_HOOK_DEFINITIONS = [
    { id: 'tree',            osm: 'natural=tree',                         desc: 'Individual trees (Cut/Headbutt, Bugs, Birds, Exeggcute)' },
    { id: 'hedge_row',       osm: 'natural=tree_row / barrier=hedge',     desc: 'Tree rows & hedges (Bugs, Grass, Ekans)' },
    { id: 'fountain',        osm: 'natural=spring / amenity=fountain',    desc: 'Fountains & springs (Urban Water micro-oasis)' },
    { id: 'pond_river',      osm: 'water=pond / lake / river',            desc: 'Calm ponds & rivers (Poliwag, Psyduck, Goldeen, Dratini)' },
    { id: 'waterfall',       osm: 'waterway=waterfall',                   desc: 'Waterfalls (Dratini, Magikarp, Gyarados)' },
    { id: 'orchard',         osm: 'landuse=orchard / vineyard',           desc: 'Orchards (Caterpie, Bellsprout, Tangela, Scyther)' },
    { id: 'garden',          osm: 'leisure=garden / shop=florist',        desc: 'Botanical gardens & florists (Rare Grass/Fairy/Bug)' },
    { id: 'cave_entrance',   osm: 'natural=cave_entrance',                desc: 'Cave entrances (Zubat, Geodude, Onix, Paras)' },
    { id: 'quarry',          osm: 'landuse=quarry / man_made=mineshaft',  desc: 'Quarries & mines (Rock, Ground)' },
    { id: 'hot_spring',      osm: 'natural=hot_spring / geyser / volcano',desc: 'Hot springs & geothermal vents (Fire, Magmar, Slowpoke)' },
    { id: 'bridge',          osm: 'bridge=* / man_made=bridge',           desc: 'Mapped bridges & spans (Massive Snorlax Bridge Blocker surge!)' },
    { id: 'viewpoint',       osm: 'tourism=viewpoint / historic=monument',desc: 'Viewpoints & monuments (Soaring Flying/Dragon)' },
    { id: 'cemetery',        osm: 'landuse=cemetery / amenity=grave_yard',desc: 'Cemeteries (Gastly, Haunter, Cubone)' },
    { id: 'ruins',           osm: 'historic=ruins / archaeological_site', desc: 'Historic ruins (Cubone, Abra, Gastly)' },
    { id: 'place_of_worship',osm: 'amenity=place_of_worship / historic=castle', desc: 'Temples, churches & castles (Ghost, Psychic, Cubone)' },
    { id: 'museum',          osm: 'tourism=museum',                       desc: 'Museums and exhibits' },
    { id: 'zoo',             osm: 'tourism=zoo',                          desc: 'Zoos (Exotic / Safari rares: Kangaskhan, Tauros, Scyther)' },
    { id: 'aquarium',        osm: 'tourism=aquarium',                     desc: 'Aquariums (Lapras, Seel, Horsea, Staryu, Dratini)' },
    { id: 'library',         osm: 'amenity=library / shop=books / university', desc: 'Libraries, bookstores & campuses (Abra, Drowzee, Porygon)' },
    { id: 'school',          osm: 'amenity=school / college',             desc: 'Schools & colleges (Pidgey, Pikachu, Eevee, Abra)' },
    { id: 'power',           osm: 'power=substation / plant / line / tower / generator / transformer',     desc: 'Power stations (Magnemite, Voltorb, Electabuzz)' },
    { id: 'industrial',      osm: 'landuse=industrial',                   desc: 'Industrial areas (Grimer, Koffing, Voltorb)' },
    { id: 'electronics',     osm: 'shop=electronics / amenity=charging_station', desc: 'Electronics shops & EV chargers (Porygon, Magnemite, Pikachu)' },
    { id: 'pitch',           osm: 'leisure=pitch / fitness_centre',       desc: 'Sports fields & gyms (Machop, Mankey, Hitmons)' },
    { id: 'golf_stadium',    osm: 'leisure=golf_course / stadium',        desc: 'Golf courses & stadiums (Runners, Fighting, Tauros)' },
    { id: 'swimming_pool',   osm: 'leisure=swimming_pool / sport=swimming', desc: 'Swimming pools (Urban Water micro-habitat)' },
    { id: 'hospital',        osm: 'amenity=hospital / pharmacy',          desc: 'Hospitals & pharmacies (Ultra-rare Chansey)' },
    { id: 'pet_vet',         osm: 'amenity=veterinary / shop=pet',        desc: 'Vet clinics & pet shops (Eevee, Growlithe, Vulpix, Meowth)' },
    { id: 'fire_station',    osm: 'amenity=fire_station',                 desc: 'Fire stations (Squirtle, Growlithe, Charmander)' },
    { id: 'police',          osm: 'amenity=police',                       desc: 'Police stations (Growlithe, Arcanine, Machop)' },
    { id: 'post_office',     osm: 'amenity=post_office',                  desc: 'Post offices (Delivery flyers: Pidgey, Dragonite, Farfetch\'d)' },
    { id: 'cafe',            osm: 'amenity=cafe / shop=bakery / marketplace', desc: 'Cafés, bakeries & markets (Meowth, Snorlax)' },
    { id: 'restaurant',      osm: 'amenity=restaurant / fast_food / ice_cream', desc: 'Restaurants & diners (Snorlax, Lickitung, Meowth, Rattata)' },
    { id: 'vending_machine', osm: 'amenity=vending_machine',              desc: 'Vending machines (Meowth, Pikachu, Voltorb, Fresh Water)' },
    { id: 'pier',            osm: 'man_made=pier / leisure=marina',       desc: 'Piers & marinas (Tentacool, Staryu, Lapras)' },
    { id: 'lighthouse',      osm: 'man_made=lighthouse / water_tower',    desc: 'Lighthouses & towers (Magnemite, Dragonite)' },
    { id: 'railway_station', osm: 'railway=station / public_transport=station', desc: 'Train & transit stations (Traveler Pokémon & NPC Traders)' },
    { id: 'aerodrome',       osm: 'aeroway=aerodrome / helipad',          desc: 'Airports & helipads (Soaring Flying/Dragon/Aerodactyl)' },
    { id: 'tunnel',          osm: 'tunnel=yes',                           desc: 'Tunnels & underpasses (Zubat, Geodude, Diglett)' },
    { id: 'bench',           osm: 'amenity=bench',                        desc: 'Park benches (Stillness boost: Abra, Eevee, Dratini)' },
    { id: 'dog_park',        osm: 'leisure=dog_park / playground',        desc: 'Dog parks & playgrounds (Growlithe, Vulpix, Eevee, Pikachu)' },
    { id: 'cinema',          osm: 'amenity=cinema / theatre',             desc: 'Cinemas & theaters (Jigglypuff, Mr. Mime, Clefairy)' },
    { id: 'recycling',       osm: 'amenity=recycling / waste_basket',     desc: 'Recycling spots & bins (Grimer, Koffing, Meowth)' },
    { id: 'clock',           osm: 'amenity=clock',                        desc: 'Clock towers (Abra, Drowzee)' }
  ];

  const OSM_BY_ID = {};
  OSM_HOOK_DEFINITIONS.forEach(function (d) { OSM_BY_ID[d.id] = d; });

  // All 18 Editable Special Traits / Peculiarities (Zero Hardcoding!)
  const TRAIT_DEFINITIONS = [
    { id: 'strictly_nocturnal',  label: 'Strictly Nocturnal',          desc: 'Only spawns during Dusk or Night (never daytime).' },
    { id: 'strictly_diurnal',    label: 'Strictly Diurnal',            desc: 'Only spawns during Dawn or Day (never night).' },
    { id: 'mt_moon_alpine',      label: 'Mt. Moon / Alpine Affinity',  desc: 'Mountain & Mt. Moon native (Clefairy, Zubat, Geodude, Paras, Onix) — boosted in Highlands (1,000–1,999m ×1.5) & Alpine peaks (≥2,000m ×2.3).' },
    { id: 'swimming_only',       label: 'Swimming-Only (Requires Water)', desc: 'Blocked on dry inland areas far from water biomes or water OSM tags (even in rain).' },
    { id: 'disguise_only',       label: 'Disguise-Only (No Direct Spawn)', desc: 'Never spawns directly; revealed via catch disguise (Ditto / future Zorua).' },
    { id: 'fossil_revival_only', label: 'Fossil Revival Only (No Wild Spawn)', desc: 'Only available through revival of an existing fossil.' },
    { id: 'sleeping_blocker',    label: 'Sleeping Bridge Blocker',     desc: 'Massive ×240–×360 spawn surge anywhere along mapped bridges (bridge=* / man_made=bridge — classic Snorlax roadblock!).' },
    { id: 'charging_easter_egg', label: 'Device Charging Easter Egg',  desc: 'Unlocked & boosted (×2.5) while phone/PC is plugged in & charging.' },
    { id: 'dig_capable',         label: 'Dig Field Move Capable',      desc: 'Grants extra daily Dig Field Move charges when in your Party.' },
    { id: 'pickup_capable',      label: 'Pickup Passive',              desc: 'Finds extra coins, Berries, and treasures while walking (V2).' },
    { id: 'basking_uv',          label: 'High-UV Basker',              desc: 'Boosted (×1.7) when live UV Index ≥ 6.' },
    { id: 'pollen_lover',        label: 'High-Pollen Thrives',         desc: 'Boosted (×1.7) when Air Quality pollen count ≥ 30.' },
    { id: 'dust_smog_lover',     label: 'Dust / Smog Thrives',         desc: 'Boosted (×1.75) when PM10 ≥ 50 or Dust ≥ 30.' },
    { id: 'soil_burrower',       label: 'Damp Soil Burrower',          desc: 'Boosted (×1.6) when live Soil Moisture ≥ 0.32.' },
    { id: 'seasonal_spring',     label: 'Spring Migration Surge',      desc: 'Peaks at ×1.5 during local Spring.' },
    { id: 'seasonal_summer',     label: 'Summer Migration Surge',      desc: 'Peaks at ×1.5 during local Summer.' },
    { id: 'seasonal_autumn',     label: 'Autumn Migration Surge',      desc: 'Peaks at ×1.5 during local Autumn.' },
    { id: 'seasonal_winter',     label: 'Winter Migration Surge',      desc: 'Peaks at ×1.5 during local Winter.' }
  ];

  const ESCAPE_BEHAVIOR_DEFINITIONS = [
    { id: 'standard',      label: 'Standard (Mainline Base Speed)' },
    { id: 'teleport',      label: 'Teleports on Failed Catch (Abra-style)' },
    { id: 'skittish',      label: 'Skittish / High Flee (×1.75 escape)' },
    { id: 'stands_ground', label: 'Stands Ground (Never Flees — 0%)' }
  ];

  const EVOLVED_STARTERS = [2,5,8,153,156,159,253,256,259];
  function hasBoostedType(sp, weatherId) {
    const wb = WEATHER_BOOSTS[weatherId];
    if (!wb) return false;
    return sp.types.some(function (t) { return wb.types.indexOf(t) !== -1; });
  }

  function hasTrait(sp, traitId) {
    return Array.isArray(sp.traits) && sp.traits.indexOf(traitId) !== -1;
  }

  const WATER_BIOMES = { freshwater: true, saltwater: true, beach: true, wetland: true, glacier: true };
  // Real open/natural water tags required for full Shoreline Water boost & swimming_only fish
  const NATURAL_WATER_OSM_TAGS = { pond_river: true, waterfall: true, pier: true };
  // Small urban water fixtures (fountains, swimming pools, aquariums): subtle micro-habitat only, NEVER floods the area!
  const URBAN_WATER_MICRO_TAGS = { fountain: true, swimming_pool: true, aquarium: true };

  function hasNearbyWater(biome, osmTags, nearWaterFlag) {
    if (nearWaterFlag) return true;
    if (WATER_BIOMES[biome]) return true;
    return (osmTags || []).some(function (t) { return !!NATURAL_WATER_OSM_TAGS[t]; });
  }

  function hasUrbanWaterMicro(osmTags) {
    return (osmTags || []).some(function (t) { return !!URBAN_WATER_MICRO_TAGS[t]; });
  }

  function hasNaturalWaterForFish(biome, osmTags, nearWaterFlag) {
    if (nearWaterFlag) return true;
    if (WATER_BIOMES[biome]) return true;
    return (osmTags || []).some(function (t) { return !!NATURAL_WATER_OSM_TAGS[t]; });
  }

  function isWaterRelatedSpecies(sp) {
    return sp.types.indexOf('Water') !== -1 ||
      sp.biomes.indexOf('freshwater') !== -1 ||
      sp.biomes.indexOf('saltwater') !== -1 ||
      hasTrait(sp, 'swimming_only');
  }

  // Ecological Habitat Exclusion Gate:
  // - On Open Water (env.onWater OR freshwater / saltwater): Predominantly Water-types & winged Flying-types (~95%),
  //   while allowing very rare land strays (future rafts/islets) instead of 100% hard-blocking!
  // - Dry Inland (no water biome, no water OSM tag, nearWater=false): BLOCKS swimming-only species!
  // - Near Water (shoreline): unlocks & strongly boosts Water-type / aquatic spawns alongside land species!
  function isAllowedInBiome(sp, biome, osmTags, nearWaterFlag, coldSnap, snowOnGround, onOpenWaterFlag) {
    const isWaterRelated = isWaterRelatedSpecies(sp);
    const isWingedFlyer = sp.types.indexOf('Flying') !== -1 && sp.id !== 84 && sp.id !== 85; // Exclude flightless Doduo/Dodrio as flyers
    const isIceType = sp.types.indexOf('Ice') !== -1;
    const isFireType = sp.types.indexOf('Fire') !== -1;
    const isGrassOrBug = sp.types.indexOf('Grass') !== -1 || sp.types.indexOf('Bug') !== -1;
    const nativeToBiome = sp.biomes.indexOf(biome) !== -1;
    const onOpenWater = !!(onOpenWaterFlag || biome === 'freshwater' || biome === 'saltwater');

    // Land far away from real natural water blocks swimming-only fish (even during Rain, near fountains or swimming pools!)
    if (!onOpenWater && hasTrait(sp, 'swimming_only') && !hasNaturalWaterForFish(biome, osmTags, nearWaterFlag)) {
      return false;
    }

    if (onOpenWater) {
      // Sleeping Bridge Blockers (Snorlax) can ALWAYS appear on bridges spanning over water!
      if (hasTrait(sp, 'sleeping_blocker') && (osmTags || []).indexOf('bridge') !== -1) return true;
      // Water-types (including Wartortle/Blastoise/Slowpoke), native aquatic species, winged Flying-types, or Ice in Cold Snap
      if (isWaterRelated || isWingedFlyer) return true;
      if ((coldSnap || snowOnGround) && isIceType) return true;
      // Non-water land species are NOT 100% blocked on open water — regular Stage 1–2 species can appear very rarely
      // (future raft / tiny sandbar islet cameos), while ultra-rare & moon-locked land exclusives stay on land!
      if (sp.stage <= 2 && sp.rarityTier !== 'ultra_rare' && !sp.moon) return true;
      return false;
    }

    if (biome === 'cave') {
      if (hasTrait(sp, 'strictly_diurnal')) return false;
      if (sp.biomes.indexOf('saltwater') !== -1 && !nativeToBiome) return false;
      return true;
    }

    if (biome === 'glacier') {
      if (isFireType || hasTrait(sp, 'basking_uv')) return false;
      return true;
    }

    if (biome === 'volcanic') {
      if (isIceType) return false;
      if (isGrassOrBug && !nativeToBiome) return false;
      return true;
    }

    return true;
  }

  function getBiomeFilterDescription(biome, osmTags, nearWaterFlag, onOpenWaterFlag) {
    const notes = [];
    const nearW = hasNearbyWater(biome, osmTags, nearWaterFlag);
    const onOpenWater = !!(onOpenWaterFlag || biome === 'freshwater' || biome === 'saltwater');
    if (onOpenWater) {
      notes.push('On Open Water (Ocean/Lake): Predominantly Water-types & Flying Pokémon (~95%), plus very rare land strays (future rafts/islets)');
    } else if (nearW) {
      notes.push('Near Water (Shoreline Proximity): Water-type & aquatic species unlocked & heavily boosted (×3.0)');
    } else {
      notes.push('Dry Inland Gate: Swimming-only Pokémon blocked (far from water)');
    }
    if (biome === 'cave') {
      notes.push('Cave Gate: Diurnal outdoor flyers/bugs & open-ocean species blocked');
    } else if (biome === 'glacier') {
      notes.push('Glacier Gate: Fire-types & UV-basking reptiles blocked');
    } else if (biome === 'volcanic') {
      notes.push('Volcanic Gate: Ice-types & non-native Grass/Bug species blocked');
    }
    return notes.join(' · ');
  }

  const chorus = new Set([16,17,18,21,22,39,40,83,84,85,124]);
  // Ambient calls are scenery, not encounter hints. Only use bird cries.
  const dawnBirds=[16,17,21,22,83,84,85,163,164,177,178,276,277,278,279,333,334];
  function dawnCall(nearby,previous,reply=false,rng=Math.random){
    const local=nearby.filter(id=>id!==previous&&dawnBirds.includes(id));
    const pool=local.length&&rng()<.4?local:dawnBirds.filter(id=>id!==previous);
    const id=pool[Math.floor(rng()*pool.length)];
    const answer=!reply&&rng()<.28;
    return {id,volume:(reply?.085:.115)+rng()*.045,answer,
      wait:answer?950+1100*rng():3000+3200*rng()};
  }
  const singsAtDawn = sp => chorus.has(sp.id) || sp.types.includes('Flying');
  const damp = new Set([10,13,43,46,47,48,50,60,61,69,72,98,114,183,194,195,220,270,271,283,285,290]);
  // Flowering plants, fragrant leaves and pollinators. Normal habitat and level checks still apply.
  const springBloom = new Set([
    2,3,12,15,43,44,45,69,70,71,                      // Kanto
    152,153,154,182,187,188,189,191,192,             // Johto
    267,284,315,357                                  // Hoenn
  ]);
  const companions = {
    10:[16,23], 13:[14,16,23], 14:[13], 16:[10,13], 19:[20,23], 23:[19],
    25:[26], 29:[32], 32:[29], 35:[36], 41:[42], 43:[69], 46:[48], 48:[46],
    54:[60], 58:[77], 60:[54,61], 69:[43], 72:[73], 74:[66], 77:[78], 79:[90],
    81:[100], 83:[54], 86:[90], 90:[79], 92:[93], 96:[97], 98:[90], 100:[81],
    102:[103], 104:[105,115], 105:[104], 111:[128], 115:[104], 116:[118], 118:[116], 120:[90], 123:[127], 127:[123]
  };
  for (const [a,b] of [[23,109],[24,110],[202,52],[113,242],[127,214],[179,241],[183,194],
      [184,183],[204,273],[216,217],[220,221],[226,223],[234,234],[261,262],[270,283],
      [270,194],[270,60],[278,279],[311,312],[313,314],[335,336],[363,364]]) {
    (companions[a] ||= []).push(b);
    if (a!==b) (companions[b] ||= []).push(a);
  }
  function migrationCandidates(rows,env) {
    const eligible = new Set(rows.filter(r=>!r.noMigration).map(r=>r.species.id));
    const regional = [];
    for (const kind of ['Flying migration','Land migration','Water migration']) {
      const overhead = kind==='Flying migration', wantWater = kind==='Water migration';
      const ids = PokeEco.Data.hooks[kind];
      for (const id of ids) {
        const sp = PokeEco.Data.SPECIES_BY_ID[id];
        if (!eligible.has(id) || !sp.biomes.includes(env.biome) || sp.rarityTier==='ultra_rare') continue;
        // Let an evolved member lead its family's group unless it lives in a separate habitat.
        const parent = incoming.get(id)?.parent;
        if (parent && ids.includes(parent.id) && parent.biomes.includes(env.biome) && id!==188) continue;
        if (sp.time==='night' && env.time==='day' || sp.time==='day' && env.time==='night') continue;
        const evoId = normalizeEvoRules(sp).find(r=>ids.includes(r.to) && eligible.has(r.to))?.to;
        regional.push({speciesId:id,evoId,overhead,wantWater,count:3,
          title:sp.name + (wantWater?' are passing through the water!':overhead && id!==225?' are crossing the sky!':' are on the move!')});
      }
    }
    return regional;
  }

  function companion(id, rows, random = Math.random) {
    const options = companions[id];
    if (!options || random() >= (id === 79 ? .35 : .18)) return null;
    const pool = options.filter(other => (id === 79 && other === 90) || (id===202&&other===52)||(id===52&&other===202)|| rows.some(row=>row.species.id === other && row.weight > 0));
    return pool.length ? pool[Math.floor(random()*pool.length)] : null;
  }
  // Local mid-season peaks. Cosine interpolation keeps the change smooth at each peak.
  function climateBands(latitude) {
    const a=Math.abs(latitude);
    // Stable tropical and high-latitude zones with a continuous intervening gradient.
    const polar=Math.max(0, Math.min(1,(a-20)/35));
    return {polar,seasonStrength:0.25+0.75*Math.sin(Math.PI*polar)};
  }
  function seasonBlend(env, date = new Date()) {
    if(env.conditionPreview?.season)return [[env.conditionPreview.season,1]];
    if (!Number.isFinite(env.lat) || env.sourceMode === 'Manual Override') return [[env.season || 'Spring',1]];
    const offset = PokeEco.WorldApi.getLocalTimeInfo(date,env.utcOffsetSec,env.lon).offsetSec;
    const local = new Date(date.getTime() + offset * 1000);
    const month = local.getUTCMonth();
    const days = new Date(Date.UTC(local.getUTCFullYear(),month+1,0)).getUTCDate();
    const fraction = (local.getUTCDate()-1 + local.getUTCHours()/24) / days;
    const phase = ((month + fraction + (env.lat < 0 ? 6 : 0) + 11.5) % 12) / 3;
    const i = Math.floor(phase);
    const mix = (1-Math.cos(Math.PI*(phase-i)))/2;
    const names = ['Winter','Spring','Summer','Autumn'];
    return [[names[i],1-mix],[names[(i+1)%4],mix]];
  }

  // One badge track for all three journeys. A stage sets normal abundance, not eligibility.
  const regionalStages = [
    [1,4,7,10,11,13,14,16,19,21,25,29,32,41,56,69,74,92,152,155,158,161,163,165,167,206,252,255,258,261,263,265,266,268,270,273,276,278,280,283,285,287],
    [23,27,35,39,43,46,60,63,72,79,95,98,118,129,156,162,179,187,194,201,267,269,293,296,300,302,303,304],
    [2,5,8,12,15,50,52,64,96,102,122,153,159,166,183,184,190,204,214,253,256,259,262,288,309,311,312,313,314,315,316],
    [17,20,37,48,58,66,88,100,109,123,126,127,133,134,135,136,137,143,164,185,191,193,218,227,228,234,237,271,274,281,299,322,324,325,327,333,335,336,337,338],
    [22,30,33,42,44,45,47,51,54,61,70,71,81,83,84,90,91,93,103,104,111,113,115,116,120,121,128,130,131,147,170,176,177,182,192,195,209,210,211,213,222,226,241,272,275,284,286,301,317,328,331,343],
    [24,28,36,40,49,62,67,73,75,82,86,94,99,101,105,106,107,108,168,169,171,186,188,189,198,200,202,203,205,212,246,264,277,279,310,318,320,339,341,342,349,351,357,359],
    [3,9,18,55,65,77,85,87,97,110,117,119,154,160,178,180,181,196,197,199,231,254,260,282,307,319,323,326,329,332,334,353,355,358,361,363,364,374,375],
    [6,26,38,53,59,78,80,89,114,124,125,148,157,215,219,220,221,223,224,225,229,230,247,257,354,356,362,366,367,368,369,370],
    [31,34,57,68,76,112,207,208,216,217,232,242,289,294,295,297,305,306,308,321,330,340,344,350,365,371,372,373,376],
    [149,248]
  ];
  const arrival = new Map(regionalStages.flatMap((ids,n)=>ids.map(id=>[id,n])));
  const weightsByGap = [1,.5,.25,.12,.06,.03,.015,.0075,.0035];
  const familiar = new Set([16,19,263,261,52,88,129,54,118,194,72,278,98,161,187,43,10,13,265,285,74,41,27,220,163,167,92,179]);
  const earlyAdults = {25:5,35:8,39:5,183:6};
  const phenomena = {
    outbreak:{name:'Local outbreak',ids:[]},
    bloom:{name:'Mass pollination',ids:[12,15,267,166,315,182,192,187,189]},
    fireflies:{name:'Firefly gathering',ids:[313,314,166,168]},
    upwelling:{name:'Marine upwelling',ids:[170,171,366,369,226,320,319]},
    electric:{name:'Electrical activity',ids:[25,26,81,82,125,100,101,309,310]},
    spores:{name:'Spore release',ids:[46,47,285,286,43,44,45]},
    dragons:{name:'Dragon sightings',ids:[147,148,371,372,333,334,328,329,330]}
  };
  function activeIds(event){
    if(!event)return [];
    if(event.kind!=='outbreak')return phenomena[event.kind]?.ids||[];
    const species=PokeEco.Data.SPECIES_BY_ID[event.id];
    return species?[event.id,...normalizeEvoRules(species).map(rule=>rule.to)]:[];
  }
  function localBonus(sp,e){
    const bio=e.biome,tags=e.osmTags||[],hab=sp.biomes;
    if(sp.id===359 && bio==='mountain' && e.thunderstorm)return 3;
    if(!hab.includes(bio))return 0;
    if((['desert','volcanic','glacier'].includes(bio)&&hab.length<=2)||
      (bio==='mountain'&&e.snowDepthM>0&&sp.types.includes('Ice'))||
      (bio==='freshwater'&&sp.id===147&&tags.includes('waterfall'))||
      (bio==='mountain'&&sp.id===371&&tags.includes('viewpoint')))return 2;
    return hab.length===1||sp.osm.some(t=>tags.includes(t))?1:0;
  }
  function progressionWeight(sp,e,extra=0){
    const b=e.badges;
    if(b==null||!arrival.has(sp.id))return 1;
    const gap=arrival.get(sp.id)-b;
    let factor=1;
    if(gap>0&&!familiar.has(sp.id)){
      factor=weightsByGap[Math.min(8,Math.max(0,gap-Math.min(3,extra+localBonus(sp,e))))];
    }else if(gap<=-3&&['common','abundant'].includes(sp.rarityTier)){
      factor=gap<=-7?.85:gap<=-5?.9:.95;
    }
    const parent=incoming.get(sp.id)?.parent;
    if(b>=7 && parent && arrival.has(parent.id)){
      const last=arrival.has(incoming.get(parent.id)?.parent.id);
      factor*=b>=8?(last?2:1.75):(last?1.5:1.35);
    }
    return factor;
  }
  function weighted(items,score,rng=Math.random){
    const weights=items.map(score);
    let total=weights.reduce((s,w)=>s+w,0);
    if(!total)return null;
    let n=rng()*total;
    return items.find((_,i)=>(n-=weights[i])<0)??items[weights.findLastIndex(w=>w>0)];
  }
  function nestPick(pool,badges,rng=Math.random){
    return weighted(pool,id=>progressionWeight(PokeEco.Data.SPECIES_BY_ID[id],{badges},2),rng);
  }
  // Clip the leading weights against the smaller, renormalized total. No one-pass drift.
  function limitSpecies(rows){
    if(rows.length<4)return;
    let total=rows.reduce((s,r)=>s+r.weight,0),locked=0;
    if(!rows.some(r=>r.weight>total*.28))return;
    const sorted=rows.slice().sort((a,b)=>b.weight-a.weight);
    while(locked<3&&sorted[locked].weight>.28*total/(1-.28*locked)){
      total-=sorted[locked++].weight;
    }
    const ceiling=.28*total/(1-.28*locked);
    for(let i=0;i<locked;i++){
      sorted[i].weight=ceiling;
      sorted[i].reasons.push('Local diversity limit');
    }
  }
  function fieldEvents(e,date=new Date()){
    const tags=e.osmTags||[],bio=e.biome,day=['day','dawn'].includes(e.time);
    const sky=e.thunderstorm||e.weather==='storm'||e.weather==='thunderstorm';
    const rain=e.weather==='rain'||sky||e.rainMm>0;
    const options=[['outbreak',1]];
    const spring=seasonBlend(e,date).some(([s,w])=>s==='Spring'&&w>=.5);
    if(['park','grassland','forest','farmland'].includes(bio)&&day&&spring&&e.tempC>=16&&['clear','sunny','partly_cloudy'].includes(e.weather))options.push(['bloom',4]);
    if(e.time==='night'&&e.humidity>=75&&['forest','wetland','park'].includes(bio))options.push(['fireflies',5]);
    if(['saltwater','beach'].includes(bio)&&(e.windGustKmh>=20||e.weather==='windy'||rain))options.push(['upwelling',4]);
    if(sky)options.push(['electric',tags.includes('power')?12:4]);
    if(!rain&&['forest','wetland'].includes(bio)&&e.lastRainAt&&date-e.lastRainAt>=0&&date-e.lastRainAt<=7200000)options.push(['spores',5]);
    if(e.badges>=8&&(bio==='mountain'||tags.includes('waterfall')||(bio==='freshwater'&&!tags.includes('swimming_pool'))))options.push(['dragons',.09]);
    return options;
  }
  function eventActive(event,e,now=Date.now()){
    if(!event||!(event.until>now)||!phenomena[event.kind]||event.kind==='dragons'&&!(e.badges>=8))return false;
    if(event.preview)return true;
    if(![e.lat,e.lon,event.lat,event.lon].every(Number.isFinite))return false;
    if(PokeEco.WorldApi.haversineMeters(e.lat,e.lon,event.lat,event.lon)>event.radius)return false;
    return fieldEvents(e,new Date(now)).some(([k])=>k===event.kind);
  }
  function rollEvent(e,rows,now=Date.now(),rng=Math.random,preview){
    if(e.badges<8&&preview==='dragons')return null;
    const options=fieldEvents(e,new Date(now)).filter(([k])=>k==='outbreak'||
      (k==='electric'&&!e.onWater&&!['saltwater','freshwater'].includes(e.biome))||
      rows.some(r=>phenomena[k].ids.includes(r.species.id)));
    const kind=preview||weighted(options,p=>p[1],rng)[0];
    if(!phenomena[kind])return null;
    const event={kind,lat:e.lat,lon:e.lon,radius:150+Math.floor(rng()*101),until:now+600000+Math.floor(rng()*600001)};
    if(preview)event.preview=true;
    if(kind==='outbreak'){
      const pool=rows.filter(r=>r.species.id!==143&&r.species.id!==225&&!r.noMigration&&
        r.species.biomes.includes(e.biome)&&r.species.rarityTier!=='ultra_rare'&&r.percent>=.2&&
        (!incoming.has(r.species.id)||earlyAdults[r.species.id]));
      const target=weighted(pool.filter(r=>r.percent<12),r=>Math.sqrt(r.weight),rng);
      if(!target)return null;
      event.id=target.species.id;
    }
    return event;
  }
  // A single roll per minute of foreground exploration, independent of map refreshes.
  function nextEvent(e,rows,now,last,rng=Math.random){
    if(last&&now-last<90*60000)return null;
    const storm=e.thunderstorm||e.weather==='storm';
    const chance=.018+.002*(e.badges||0)+(storm?.032:0)+(storm&&e.osmTags?.includes('power')?.035:0);
    return rng()<chance?rollEvent(e,rows,now,rng):null;
  }
  function balancePower(rows,storm){
    const electric=rows.filter(r=>r.species.types.includes('Electric'));
    const mass=electric.reduce((s,r)=>s+r.weight,0);
    const other=rows.reduce((s,r)=>s+r.weight,0)-mass;
    const share=storm?.60:.45;
    if(mass>0&&other>0){
      const scale=Math.min(1,other*share/((1-share)*mass));
      for(const row of electric)row.weight*=scale;
    }
  }
  // Regional and rare migrations use the same level, habitat and exclusion checks.
  const rareGroups=[
    [333,334,5,'mountain'],[231,232,4,'grassland mountain',2],[320,321,4,'saltwater'],
    [228,229,4,'industrial grassland volcanic'],[220,221,4,'glacier mountain',2],[234,0,6,'forest mountain'],
    [329,330,3,'desert mountain'],[226,223,1,'saltwater'],[177,178,5,'mountain desert']
  ];
  const exceptionalGroups=[
    [147,148,3,'freshwater'],[371,372,3,'mountain'],[374,375,3,'mountain industrial'],
    [246,247,3,'mountain industrial'],[359,0,2,'forest mountain'],[349,350,3,'freshwater'],[369,0,3,'saltwater']
  ];
  function migrationGroup(e,rows,rng=Math.random){
    if(!(e.badges>=7))return null;
    const roll=rng(),special=e.badges>=8&&roll<.05;
    if(roll>=(e.badges>=8?.25:.12))return null;
    const bio=e.biome,tags=e.osmTags||[];
    const pool=(special?exceptionalGroups:rareGroups).filter(([id,leader,,hab])=>{
      if(!hab.split(' ').includes(bio)&&!(id===177&&tags.includes('ruins')))return false;
      if(id===228&&!['night','dusk'].includes(e.time)||id===234&&e.time!=='dawn'||id===359&&!e.thunderstorm||
        id===220&&!(e.tempC<=3||e.snowDepthM>0)||id===246&&bio==='industrial'&&!tags.includes('quarry'))return false;
      if(!rows.some(r=>r.species.id===id&&!r.noMigration))return false;
      return [id,leader].filter(Boolean).every(i=>{
        const sp=PokeEco.Data.SPECIES_BY_ID[i];
        return sp&&sp.weightMult!==0&&eligibleWild(sp,e)&&!PokeEco.FieldRules.blockedInWild(i)&&!sp.evolutionOnly;
      });
    });
    const group=weighted(pool,([id])=>progressionWeight(PokeEco.Data.SPECIES_BY_ID[id],e,2),rng);
    if(!group)return null;
    const [speciesId,evoId,n,,leaders=1]=group;
    const front=evoId?leaders:0;
    return {speciesId,evoId,front,count:n+front,wantWater:['freshwater','saltwater'].includes(bio),
      title:(special?'Exceptional':'Rare')+' migration · '+PokeEco.Data.SPECIES_BY_ID[speciesId].name};
  }
  function migrationPick(pool,e,rng=Math.random){
    return weighted(pool,m=>{
      const sp=PokeEco.Data.SPECIES_BY_ID[m.speciesId];
      if(!sp||!eligibleWild(sp,e)||PokeEco.FieldRules.blockedInWild(sp.id)||sp.weightMult===0)return 0;
      return progressionWeight(sp,e,2);
    },rng);
  }

  // Within each tier legacy weights are retained. New visitors need a suitable local habitat.
  const treePools={
    cut:[
      [43,69,10,13,46,102,191,265,273,285,187,48,167,165],
      [114,185,283,274,315,331,193,188],
      [123,127,313,314,168,286,44,71,45],
      [1,152,252,182,275,332],
      [357,359]
    ],
    headbutt:[
      [10,13,16,21,11,14,23,56,69,102,163,165,167,265,273,276,266,268,48],
      [25,190,204,177,198,333,166,164,168,15,12,267,269,274],
      [123,127,214,287,216,288,205,277,49],
      [252,358,200,178,275],
      [212,289,217]
    ]
  };
  function treePick(kind,e,original,rng=Math.random){
    const odds=[57,28,11,3.5,.5],legacy=new Map(original),choices=[];
    treePools[kind].forEach((tier,i)=>{
      const candidates=[];
      for(const id of tier){
        const sp=PokeEco.Data.SPECIES_BY_ID[id];
        if(!sp||sp.weightMult===0||!eligibleWild(sp,e)||sp.evolutionOnly||PokeEco.FieldRules.blockedInWild(id))continue;
        if(!legacy.has(id)&&e.biome&&!sp.biomes.includes(e.biome))continue;
        if([313,314,332].includes(id)&&e.time!=='night')continue;
        let base=legacy.get(id)||[10,6,3,2,1][i];
        if(!legacy.has(id)&&sp.time===e.time)base*=2;
        if([187,188,205,275,358].includes(id)&&e.windGustKmh>=30)base*=2;
        if(id===359&&!e.thunderstorm)base*=.25;
        if(id===286&&e.lastRainAt&&Date.now()-e.lastRainAt<7200000)base*=2;
        if([315,152,182].includes(id)&&seasonBlend(e).some(([s,w])=>s==='Spring'&&w>.5))base*=2;
        candidates.push({id,base,mod:progressionWeight(sp,e,1)});
      }
      const sum=candidates.reduce((s,c)=>s+c.base,0);
      for(const c of candidates)choices.push({id:c.id,w:odds[i]*c.base*c.mod/sum});
    });
    return weighted(choices,c=>c.w,rng)?.id;
  }
  function treeSleep(sp,e,rng=Math.random){
    const light=['dawn','day'].includes(e.time);
    const chance=({287:.8,163:light?.65:0,164:light?.6:0,216:.35,289:.85})[sp.id];
    const resting=sp.time&&(light===['night','dusk'].includes(sp.time));
    return rng()<(chance??(resting?.2:0));
  }


  // Themed share of ordinary land encounters. Only mix species which
  // survived the usual eligibility, evolution, calendar and editor checks.
  const museumPool={201:5,63:4,81:4,177:3,343:4,92:2,355:2,137:1};
  const ruinsPool={201:6,177:4,343:5,355:4,104:3,74:3,92:3,302:2,95:2,337:1,338:1,344:1};
  function blendHeritage(rows,pool,share){
    const local=rows.filter(r=>pool[r.species.id]&&r.weight>0);
    if(local.length<2)return;
    const score=r=>pool[r.species.id]*Math.pow(r.weight,.18);
    const total=rows.reduce((v,r)=>v+r.weight,0);
    const unit=total*share/(1-share)/local.reduce((v,r)=>v+score(r),0);
    for(const r of local){
      r.weight+=score(r)*unit;
      r.reasons.push(pool===museumPool?'Museum exhibits':share>.5?'Ancient ruin complex':'Ruins');
    }
  }
  function unownLetter(env={}){
    const articles=/^(the|a|an|el|la|las|los|un|una|unos|unas|le|les|l|o|os|as|il|lo|gli|i|der|die|das)$/;
    for(const name of [env.localName??env.areaName,env.locality,env.areaName,env.catchRegion,env.catchCountry]){
      if(!name||/^(unnamed|offline fallback|manual |open (fresh|salt|lake|ocean)|unknown)/i.test(name))continue;
      const words=String(name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/[a-z]+/g)||[];
      while(words.length>1&&articles.test(words[0]))words.shift();
      if(words.length)return words[0][0].toUpperCase();
    }
    // Stable local fallback for unnamed places and unsupported alphabets.
    const cell=Math.floor((env.lat||0)*100)*31+Math.floor((env.lon||0)*100);
    return String.fromCharCode(65+Math.abs(cell)%26);
  }
  function computeSpawnTable(env, date = new Date()) {
    // Use the map's calendar, including trips across the date line.
    const localDate=new Date(+date+1000*PokeEco.WorldApi.getLocalTimeInfo(date,env.utcOffsetSec,env.lon).offsetSec);
    const christmas=env.conditionPreview?.calendar?env.conditionPreview.id==='christmas':localDate.getUTCMonth()===11 && localDate.getUTCDate()>=24 && localDate.getUTCDate()<=26;
    const speciesList = PokeEco.Data.SPECIES_LIST;
    const activity={wins:'Fighting',harvest:'Grass',fish:'Water',explore:'Flying',cycling:'Electric',running:'Normal',still:'Psychic',bond:'Fairy',climb:'Rock',night:'Ghost',cut:'Bug',smash:'Ground'};
    const favored=new Set(Object.keys(activity).filter(k=>env.recentActivities?.[k]>Date.now()-180000).map(k=>activity[k]));
    const weatherId = env.weather || 'partly_cloudy';
    const tempC = typeof env.tempC === 'number' ? env.tempC : 20;
    const humidity = typeof env.humidity === 'number' ? env.humidity : 55;
    const elevationM = typeof env.elevationM === 'number' ? env.elevationM : 40;
    const uvIndex = typeof env.uvIndex === 'number' ? env.uvIndex : 3;
    const snowDepthM = typeof env.snowDepthM === 'number' ? env.snowDepthM : 0;
    const rainMm = typeof env.rainMm === 'number' ? env.rainMm : 0;
    const windGustKmh = typeof env.windGustKmh === 'number' ? env.windGustKmh : 12;
    const cloudCoverPct = typeof env.cloudCoverPct === 'number' ? env.cloudCoverPct : 30;
    const soilMoisture = typeof env.soilMoisture === 'number' ? env.soilMoisture : 0.2;
    const pollen = typeof env.pollen === 'number' ? env.pollen : 10;
    const pm10 = typeof env.pm10 === 'number' ? env.pm10 : 12;
    const dust = typeof env.dust === 'number' ? env.dust : 5;

    const biome = env.biome || 'park';
    const time = env.time || 'day';
    const afterRain = weatherId !== 'rain' && !env.thunderstorm && rainMm === 0 && env.lastRainAt &&
      env.lastRainAt <= Date.now() && Date.now() - env.lastRainAt <= 7200000;
    const moon = env.moon || 'waxing_gibbous';
    const seasons = seasonBlend(env,date);
    const {polar,seasonStrength} = climateBands(env.lat || 0);
    const seasonalScale = env.conditionPreview?.season?1:Number.isFinite(env.lat) && env.sourceMode !== 'Manual Override' ? seasonStrength : 1;
    const springShare=seasons.find(([name])=>name==='Spring')?.[1] || 0;
    const latitude=Math.abs(env.lat);
    const bloomStrength=springShare * (!env.conditionPreview?.season && Number.isFinite(latitude) && env.sourceMode!=='Manual Override'
      ? Math.max(0,Math.min(1,(latitude-20)/15,(70-latitude)/15)) : 1);
    const astroEvent = env.astroEvent || null;
    const localDay=Math.floor(+localDate/86400000);
    const offsetMs=+localDate-Number(date);
    // An eclipse can take the sky display while a seasonal visitor window is still active.
    const seasonEvent=env.conditionPreview?.calendar?(env.conditionPreview.season?astroEvent:null):(/Eclipse|Blood Moon/.test(astroEvent) && env.sourceMode!=='Manual Override'
      ? PokeEco.skyCalendar?.find(e=>/Solstice|Equinox/.test(e.label) &&
          Math.abs(Math.floor((e.peak+offsetMs)/86400000)-localDay)<=1)?.label
      : astroEvent) || null;
    const calendar=PokeEco.Meteors?.calendar?.(env,+date)||{};
    const meteor=PokeEco.Meteors?.spawnShower(env,date.getTime());
    const solarVisitors=calendar.eclipse?.label==='Solar Eclipse'&&time!=='night';
    const lunarVisitors=calendar.eclipse?.label==='Lunar Eclipse'&&time==='night';
    const bloodMoon=astroEvent==='Blood Moon'||(!env.conditionPreview?.calendar&&time==='night' && env.sourceMode!=='Manual Override' &&
      PokeEco.skyCalendar?.some(e=>e.total && Math.abs(localDay-Math.floor((e.peak+offsetMs)/86400000))<=1 &&
        PokeEco.WorldApi.getAstronomicalEvent(new Date(e.peak),env.lat,env.lon,offsetMs/1000)==='Blood Moon'));
    const summer = seasonEvent === (env.lat<0 ? 'Solstice (December)' : 'Solstice (June)');
    const winter = seasonEvent === (env.lat<0 ? 'Solstice (June)' : 'Solstice (December)');
    const noon = env.conditionPreview?.time?env.conditionPreview.id==='noon':time==='day' && localDate.getUTCHours()>=11 && localDate.getUTCHours()<14;
    const deviceCharging = !!env.deviceCharging;
    // Birthdays and anniversaries use the Trainer's calendar, just like the one-time gifts.
    const personalWindow=(mmdd,year=0)=>{
      if(!mmdd || env.sourceMode==='Manual Override')return false;
      const day=new Date(date);
      for(const delta of [-1,0,1]){
        day.setFullYear(date.getFullYear(),date.getMonth(),date.getDate()+delta);
        if(day.getFullYear()>year && PokeEco.WorldApi.isPlayerBirthday(mmdd,day))return true;
      }
      return false;
    };
    const birthdayActive = !!env.birthdayActive || personalWindow(env.trainerBirthday);
    const anniversaryActive = !!env.anniversaryActive || personalWindow(env.journeyStart?.slice(5),Number(env.journeyStart?.slice(0,4)));
    const daysPlayed = typeof env.daysPlayed === 'number' ? env.daysPlayed : 0;
    const osmTags = env.osmTags || [];
    const movement = env.movement || 'walking';
    const unchartedRoll = !!env.uncharted;
    const incenseActive = !!env.incense;


    const isWaterBiome = biome === 'freshwater' || biome === 'saltwater' || biome === 'beach';
    const nearWater = hasNearbyWater(biome, osmTags, !!env.nearWater || !!env.onWater);
    const urbanWaterMicro = !nearWater && hasUrbanWaterMicro(osmTags);
    const onOpenWater = !env.onBridge && !!(env.onWater || biome === 'freshwater' || biome === 'saltwater');
    const coldSnap = tempC < 5 || (tempC < 8 && (isWaterBiome || nearWater));
    const coolDay = !coldSnap && tempC < 13;
    const coolStrength = Math.max(0, Math.min(1, (13 - tempC) / 4));
    // Blend adjacent temperature bands so the whole pool doesn't jump at 24 or 30°C.
    const warmth = Math.max(0, Math.min(1, (tempC - 23) / 4, (32 - tempC) / 3));
    const coldSuppression = .45 * warmth + .75 * Math.min(1, Math.max(0, (tempC - 29) / 3));
    const snowOnGround = snowDepthM >= 0.02;
    const heatwave = tempC > 30;
    // Ordinary Fire encounters have a neutral weight at 23°C. Ease non-native
    // visitors into the old heatwave pool instead of opening it all at 30°C.
    const fireHeat = Math.min(1, Math.max(0, (tempC - 23) / 9));
    const fireWeight = tempC <= 23 ? Math.max(.4, 1 + (tempC - 23) * .022)
      : 1 + 1.1 * fireHeat + Math.min(.5, Math.max(0, tempC - 32) * .05);
    const humidAir = humidity >= 75;
    const flashNightActive = !!env.flashActive && time === 'night';
    const highlands = elevationM >= 1000 && elevationM < 2000;
    const alpine = elevationM >= 2000 && elevationM < 3000;
    const extremeSummit = elevationM >= 3000;
    const highAltitude = elevationM >= 1000;
    const elevationTier = extremeSummit
      ? 'Extreme Summit (≥3,000m — Almost Exclusively Rock, Flying & Mountain)'
      : alpine
        ? 'Alpine Peaks (2,000–2,999m — Mt. Moon, Mountain, Flying, Dragon/Ice Boost)'
        : highlands
          ? 'Highlands (1,000–1,999m — Mountain, Mt. Moon & Flying Boost)'
          : 'Lowlands (<1,000m — Standard)';
    const highUv = uvIndex >= 6 && time === 'day';
    const lowUvShade = uvIndex <= 2 && time === 'day';
    const heavyDownpour = rainMm >= 4;
    const gustSurge = windGustKmh >= 35;
    const heavyOvercast = cloudCoverPct >= 80;
    const dampSoil = soilMoisture >= 0.32;
    const highPollen = pollen >= 30;
    const highDustSmog = pm10 >= 50 || dust >= 30;
    const benchStillness = movement === 'still' && osmTags.indexOf('bench') !== -1;

    const event=env.fieldEvent?.kind==='dragons'&&!(env.badges>=8)?null:env.fieldEvent;
    const visitors=activeIds(event);
    const regional=PokeEco.WorldApi.regionalWeather?.(env,date)||{};
    const powered=osmTags.includes('power')&&!onOpenWater;
    const equinox=seasonEvent==='Equinox (March)' || seasonEvent==='Equinox (September)';
    const celestialVisit=!onOpenWater && (summer || winter || equinox);
    const pink=[35,36,39,40,79,80,108,113,137,180,187,199,209,222,241,242,293,300,368,370];
    const festival=sp=>calendar.halloween?sp.types.includes('Ghost'):
      calendar.valentine&&(sp.types.includes('Fairy')||pink.includes(sp.id)||[311,312].includes(sp.id));
    const skyGuest=id=>!onOpenWater&&((meteor&&[35,337,338].includes(id))||
      (solarVisitors&&[359,228,198,338].includes(id))||(lunarVisitors&&[200,355,92,337].includes(id)));
    const site=!onOpenWater&&(osmTags.includes('ruins')?ruinsPool:osmTags.includes('museum')?museumPool:null);
    const rows = [];

    speciesList.forEach(function (sp) {
      const reasons = [];

      // Trait-driven: Disguise-Only (Ditto/Zorua) & Fossil Revival Only never spawn directly
      if (sp.evolutionOnly || hasTrait(sp, 'disguise_only')) return;
      if (hasTrait(sp, 'fossil_revival_only')) return;

      if (PokeEco.FieldRules.blockedInWild(sp.id)) return;
      if(!eligibleWild(sp,env,date))return;

      // Trait- & Rule-driven Hard Ecological Gates
      const celestial=(celestialVisit && (sp.id===337 || sp.id===338))||skyGuest(sp.id);
      const festive=festival(sp);
      const migrating=calendar.migration?.includes(sp.id);
      if (!celestial && !isAllowedInBiome(sp, biome, osmTags, nearWater, coldSnap, snowOnGround, onOpenWater)) return;
      if (!festive && sp.moon === 'full' && time !== 'night') return;
      if (sp.id>151) {
        if (hasTrait(sp,'swimming_only')) {
          if (biome==='glacier' && !env.nearWater && !env.onWater && !osmTags.includes('pond_river')) return;
          const salt = biome==='saltwater' || biome==='beach' || (biome!=='freshwater' && osmTags.includes('lighthouse'));
          if (!sp.biomes.includes(salt ? 'saltwater' : 'freshwater')) return;
        }
        if (sp.id===201 && !site) return;
        if (sp.id===321 && biome!=='saltwater') return;
        if (!celestial && !festive && [313,314,337,353,354].includes(sp.id) && time!=='night') return;
      }

      const inBiome = sp.biomes.indexOf(biome) !== -1;
      // Old editor overrides can still contain the former food associations.
      const matchedOsm = sp.osm.filter(function (tag) {
        if (onOpenWater && (tag === 'tunnel' || tag === 'cave_entrance')) return false;
        if (tag === 'restaurant' && [83, 90, 98, 122, 129].includes(sp.id)) return false;
        return osmTags.includes(tag);
      });
      if(site?.[sp.id]&&!matchedOsm.length)matchedOsm.push(site===museumPool?'museum':'ruins');
      const underground = !onOpenWater && (biome === 'cave' || osmTags.includes('tunnel') || osmTags.includes('cave_entrance'));
      const caveResident = underground && (sp.biomes.includes('cave') || sp.types.includes('Ground') || sp.types.includes('Rock'));
      const osmHit = matchedOsm.length > 0;
      // Near freshwater/park ponds should NOT unlock pure-ocean swimming_only species (like Tentacool/Seel/Lapras)!
      const isCoastalEnv = biome === 'saltwater' || biome === 'beach' || osmTags.indexOf('pier') !== -1 || osmTags.indexOf('lighthouse') !== -1;
      const isSaltwaterOnlySwimmer = hasTrait(sp, 'swimming_only') && sp.biomes.indexOf('freshwater') === -1 && sp.biomes.indexOf('saltwater') !== -1;
      const shorelineWaterUnlock = nearWater && !onOpenWater && isWaterRelatedSpecies(sp) && (!isSaltwaterOnlySwimmer || isCoastalEnv);
      // Open-water / Ocean unlocks ALL Water-types (including Wartortle, Blastoise, Slowpoke), winged Flying-types,
      // AND a very rare land stray/islet cameo (~3–5% combined total across all non-water species)!
      const openWaterAquaticUnlock = onOpenWater && isWaterRelatedSpecies(sp);
      const openWaterFlyerUnlock = onOpenWater && !isWaterRelatedSpecies(sp) && sp.types.indexOf('Flying') !== -1 && sp.id !== 84 && sp.id !== 85;
      // Rain unlocks & boosts amphibious / walking Water-types inland (Krabby, Squirtle, Psyduck, Poliwag, Slowpoke) — NEVER swimming-only fish!
      const isAmphibiousWater = sp.types.indexOf('Water') !== -1 && !hasTrait(sp, 'swimming_only');
      const rainAmphibiousUnlock = (weatherId === 'rain' || heavyDownpour) && !onOpenWater && isAmphibiousWater && sp.rarityTier !== 'ultra_rare';
      const coldIceUnlock = (coldSnap || snowOnGround) && (sp.types.indexOf('Ice') !== -1 || sp.temp === 'cold');
      const openWaterRareStray = onOpenWater && !openWaterAquaticUnlock && !openWaterFlyerUnlock && !coldIceUnlock && sp.stage <= 2 && sp.rarityTier !== 'ultra_rare' && !sp.moon;
      const fireType = sp.types.includes('Fire');
      const hotFireUnlock = fireHeat > 0 && fireType;
      const isMtMoonAlpine = hasTrait(sp, 'mt_moon_alpine');
      const altitudeUnlock = highAltitude && (isMtMoonAlpine || sp.types.indexOf('Rock') !== -1 || sp.types.indexOf('Flying') !== -1 || sp.biomes.indexOf('mountain') !== -1 || ((alpine || extremeSummit) && (sp.types.indexOf('Dragon') !== -1 || sp.types.indexOf('Ice') !== -1)));
      const incenseUnlock = incenseActive && sp.behavior === 'incense';
      const chargingUnlock = deviceCharging && hasTrait(sp, 'charging_easter_egg');
      const birthdayUnlock = birthdayActive && [25, 35, 113, 133].indexOf(sp.id) !== -1;
      const anniversaryUnlock = anniversaryActive && [1, 4, 7, 25, 35, 113, 133].indexOf(sp.id) !== -1;


      // Gentle Cross-Biome Land Spillover: regular land species can still appear rarely outside their core biome
      // (NEVER bypasses ocean/lake water locks, swimming-only locks, or ultra-rare/legendary exclusivity!)
      const isRegularLandBiome = !onOpenWater && biome !== 'glacier' && biome !== 'volcanic';
      const isLandSpecies = !hasTrait(sp, 'swimming_only') && sp.biomes.some(function (b) {
        return b !== 'freshwater' && b !== 'saltwater';
      });
      const gentleLandSpillover = isRegularLandBiome && isLandSpecies && sp.stage <= 2 && sp.rarityTier !== 'ultra_rare' && !sp.moon;

      const electricSite=powered&&sp.types.includes('Electric');
      const visiting=visitors.includes(sp.id)&&
        (inBiome||osmHit||(event.kind==='electric'&&!onOpenWater)||
          (event.kind==='upwelling'&&['beach','saltwater'].includes(biome))||
          (event.kind==='fireflies'&&['forest','park','wetland'].includes(biome))||
          (event.kind==='spores'&&['wetland','forest'].includes(biome))||
          (event.kind==='dragons'&&[147,148].includes(sp.id)&&nearWater));
      if (!celestial && !festive && !visiting && !electricSite && !inBiome && !caveResident && !osmHit && !shorelineWaterUnlock && !openWaterAquaticUnlock && !openWaterFlyerUnlock && !openWaterRareStray && !rainAmphibiousUnlock && !coldIceUnlock && !hotFireUnlock && !altitudeUnlock && !incenseUnlock && !chargingUnlock && !birthdayUnlock && !anniversaryUnlock && !gentleLandSpillover) {
        return;
      }

      // 1-2-3 Evolution Pyramid base weight × Species Inherent Rarity Tier
      let weight = sp.stage === 1 ? 10 : sp.stage === 2 ? 2.6 : 0.65;
      const rTier = RARITY_TIERS[sp.rarityTier] || RARITY_TIERS.common;
      weight *= rTier.mult;
      reasons.push('Stage ' + sp.stage + ' · ' + rTier.label + ' (×' + rTier.mult + ')');

      if (inBiome && EVOLVED_STARTERS.includes(sp.id)) {
        weight *= 1.35;
        reasons.push('Native evolved starter ×1.35');
      }
      if (caveResident) {
        // One cave modifier even if the entrance and tunnel overlap.
        weight *= 2.8;
        reasons.push('Underground habitat ×2.8');
      } else if (inBiome && !onOpenWater) {
        reasons.push('Biome: ' + biome);
      } else if (openWaterAquaticUnlock) {
        const seaNative = sp.biomes.indexOf('saltwater') !== -1 || sp.biomes.indexOf('freshwater') !== -1;
        const aqMult = seaNative ? 1.55 : 0.95;
        weight *= aqMult;
        reasons.push((seaNative ? 'Open Water Aquatic ×' : 'Open Water Water-Type ×') + aqMult);
      } else if (openWaterFlyerUnlock) {
        weight *= 0.48;
        reasons.push('Open Water Aerial Flyer ×0.48');
      } else if (openWaterRareStray) {
        weight *= 0.014;
        reasons.push('Rare Open-Water Stray (Islet/Raft) ×0.014');
      } else if (inBiome) {
        reasons.push('Biome: ' + biome);
      } else if (shorelineWaterUnlock) {
        // Being right next to a body of water naturally unlocks & boosts Water-types (amphibious/walking species favored over fish on land!)
        const shoreMult = hasTrait(sp, 'swimming_only') ? 1.45 : 3.0;
        weight *= shoreMult;
        reasons.push('Near Water (Shoreline) ×' + shoreMult);
      } else if (rainAmphibiousUnlock) {
        const rainWalkMult = heavyDownpour ? 2.1 : 1.55;
        weight *= rainWalkMult;
        reasons.push('Rain Amphibious Water ×' + rainWalkMult);
      } else if (osmHit || coldIceUnlock || altitudeUnlock || incenseUnlock || chargingUnlock || birthdayUnlock || anniversaryUnlock) {
        weight *= 0.45;
        reasons.push('Non-native unlock ×0.45');
      } else if (hotFireUnlock || gentleLandSpillover) {
        const spillMult = (sp.stage === 1 && (sp.rarityTier === 'abundant' || sp.rarityTier === 'common')) ? 0.11 : 0.05;
        const baseline = gentleLandSpillover ? spillMult : 0;
        const wander = hotFireUnlock ? baseline + (.45 - baseline) * fireHeat : baseline;
        weight *= wander;
        reasons.push((hotFireUnlock ? 'Hot weather visitor ×' : 'Cross-biome wanderer ×') + wander.toFixed(3));
      }

      if (inBiome && shorelineWaterUnlock) {
        weight *= 2.0;
        reasons.push('Near Water Bonus ×2.0');
      } else if (urbanWaterMicro && !onOpenWater && isAmphibiousWater) {
        // Subtle micro-habitat nudge for fountains/pools without flooding city streets with Water-types!
        weight *= 1.25;
        reasons.push('Urban Water Fixture (Subtle) ×1.25');
      }

      if (osmHit) {
        const onlyUrbanMicroWater = matchedOsm.every(function (t) { return !!URBAN_WATER_MICRO_TAGS[t]; });
        const osmMult = onlyUrbanMicroWater ? (inBiome?1.15:.35) : 2.4;
        weight *= osmMult;
        const labels = matchedOsm.slice(0, 3).map(function (t) { return OSM_BY_ID[t] ? OSM_BY_ID[t].osm : t; });
        reasons.push('OSM [' + labels.join(', ') + '] ×' + osmMult);
      }

      // Sleeping Bridge Blocker (Snorlax): dramatically prominent anywhere along mapped bridges!
      if (hasTrait(sp, 'sleeping_blocker') && osmTags.indexOf('bridge') !== -1) {
        const bridgeMult = env.onBridge ? 1150 : 750;
        weight *= bridgeMult;
        reasons.push((env.onBridge ? 'On Bridge Span · Sleeping Blocker ×' : 'Near Mapped Bridge · Sleeping Blocker ×') + bridgeMult);
      }

      const weatherBoost = hasBoostedType(sp, weatherId);
      if (weatherBoost) {
        // During Rain on land, strongly favor amphibious/walking Water species (Psyduck, Poliwag, Krabby) over swimming-only fish!
        if (weatherId === 'rain' && !onOpenWater && sp.types.indexOf('Water') !== -1) {
          if (hasTrait(sp, 'swimming_only')) {
            weight *= 0.45;
            reasons.push('Rain on Land (Fish Stay Deep) ×0.45');
          } else {
            weight *= 2.35;
            reasons.push('Rain Boost (Walking Water) ×2.35');
          }
        } else {
          weight *= 1.85;
          reasons.push('Weather Boost (' + WEATHER_BOOSTS[weatherId].label + ') ×1.85');
        }
      }

      if (coldSnap && (sp.types.indexOf('Ice') !== -1 || sp.temp === 'cold')) {
        weight *= 2.4;
        reasons.push('Cold Snap (<' + (isWaterBiome ? '8' : '5') + '°C) ×2.4');
      }
      if (snowOnGround && (sp.types.indexOf('Ice') !== -1 || sp.temp === 'cold')) {
        weight *= 2.0;
        reasons.push('Snow on Ground (' + snowDepthM + 'm) ×2.0');
      }
      if (fireType) {
        weight *= fireWeight;
        reasons.push('Fire activity (' + tempC + '°C) ×' + fireWeight.toFixed(2));
      } else if (tempC > 23) {
        if (sp.types.includes('Ice') || sp.temp === 'cold') {
          weight *= 1 - coldSuppression;
          reasons.push('Warm weather suppresses Cold ×' + (1 - coldSuppression).toFixed(2));
        } else if (warmth && (sp.temp === 'hot' || sp.types.includes('Bug') || sp.types.includes('Grass'))) {
          weight *= 1 + .38 * warmth;
          reasons.push('Warm Day (' + tempC + '°C) ×' + (1 + .38 * warmth).toFixed(2));
        }
      } else if (coolStrength && !coldIceUnlock) {
        const coolBonus = sp.types.includes('Ice') || sp.temp === 'cold' || sp.types.includes('Rock') || sp.types.includes('Steel');
        if (coolBonus || sp.temp === 'hot') {
          const factor = 1 + (coolBonus ? .35 : -.28) * coolStrength;
          weight *= factor;
          reasons.push('Cool weather (' + tempC + '°C) ×' + factor.toFixed(2));
        }
      }
      // Forest & Humid Rainforest Bug-Type Surge!
      if ((biome === 'forest' || (biome === 'wetland' && humidAir)) && sp.types.indexOf('Bug') !== -1) {
        const isRainforest = humidAir || weatherId === 'rain' || tempC >= 22;
        const bugMult = isRainforest ? 2.25 : 1.85 + .4 * Math.max(0, (tempC - 12) / 10);
        weight *= bugMult;
        reasons.push((isRainforest ? 'Rainforest / Humid Forest Bug Surge ×' : 'Forest Bug Surge ×') + bugMult.toFixed(2));
      }
      // Nighttime OR Foggy Move Flash Light Attraction!
      if ((flashNightActive || (!!env.flashActive && weatherId === 'fog')) && (flashVisitors.has(sp.id)||lightType(sp))) {
        if(!flashVisitors.has(sp.id)){weight*=1.5;reasons.push('Flash ×1.5');}else{
        weight *= 2.4;
        reasons.push((weatherId === 'fog' ? 'Fog-Clearing Flash Light ×2.4' : 'Nighttime Flash Light Halo ×2.4'));}
      }
      // Player-Triggered Spawn-Attraction Baits (Floral Bait, Tidal Bait, Lunar Incense — surfaced on PokéNav!)
      const attr = env.activeAttraction;
      const attrUntil = attr ? (attr.expiresAt || attr.until || 0) : 0;
      const attrTypes = attr ? (attr.types || attr.boostTypes || null) : null;
      if (attr && Date.now() < attrUntil && Array.isArray(attrTypes)) {
        const hitAttr = sp.types.some(function (t) { return attrTypes.indexOf(t) !== -1; });
        if (hitAttr) {
          weight *= 2.6;
          reasons.push('Your ' + attr.name + ' ×2.6');
        }
      }
      const climate = climatePreference(sp);
      if (climate && Number.isFinite(env.lat) && Math.abs(env.lat) <= 90) {
        const boost = 1 + (climate === 'polar' ? 1 : -1) * (polar - 0.5) * 0.5;
        weight *= boost;
        reasons.push((climate === 'polar' ? 'Polar' : 'Equatorial') + ' latitude ×' + boost.toFixed(2));
      }
      if (env.sourceMode !== 'Manual Override' && typeof env.lat === 'number' && typeof env.lon === 'number') {
        const regCheck = checkRegionalHome(sp.id, env.lat, env.lon);
        if (regCheck) {
          if (regCheck.inHome) {
            weight *= 2.2;
            reasons.push('Regional Native (' + regCheck.region + ') ×2.2');
          } else {
            weight *= 0.04;
            reasons.push('Outside Home Region (' + regCheck.region + ') ×0.04');
          }
        }
      }
      if (humidAir && (sp.temp === 'humid' || sp.types.indexOf('Bug') !== -1)) {
        weight *= 1.5;
        reasons.push('High Humidity (≥75%) ×1.5');
      }
      if (heavyDownpour && (sp.types.indexOf('Water') !== -1 || sp.types.indexOf('Electric') !== -1)) {
        weight *= 1.5;
        reasons.push('Heavy Downpour (' + rainMm + 'mm) ×1.5');
      }
      if (gustSurge && (sp.types.indexOf('Flying') !== -1 || sp.types.indexOf('Dragon') !== -1)) {
        weight *= 1.45;
        reasons.push('Wind Gust Surge (' + windGustKmh + ' km/h) ×1.45');
      }
      if (heavyOvercast && (sp.types.indexOf('Ghost') !== -1 || sp.types.indexOf('Poison') !== -1 || sp.types.indexOf('Fairy') !== -1)) {
        weight *= 1.2;
        reasons.push('Heavy Overcast (' + cloudCoverPct + '%) ×1.2');
      }
      if (highUv && hasTrait(sp, 'basking_uv')) {
        weight *= 1.7;
        reasons.push('High UV Basker (UV ' + uvIndex + ') ×1.7');
      }
      if (lowUvShade && (sp.biomes.indexOf('cave') !== -1 || sp.types.indexOf('Ghost') !== -1)) {
        weight *= 1.25;
        reasons.push('Low UV Shade (UV ' + uvIndex + ') ×1.25');
      }
      if (dampSoil && hasTrait(sp, 'soil_burrower')) {
        weight *= 1.6;
        reasons.push('Damp Soil Burrower (' + soilMoisture + ') ×1.6');
      }
      if (highPollen && hasTrait(sp, 'pollen_lover')) {
        weight *= 1.7;
        reasons.push('High Pollen (' + pollen + ') ×1.7');
      }
      if (highDustSmog && hasTrait(sp, 'dust_smog_lover')) {
        weight *= 1.75;
        reasons.push('High Dust/PM10 ×1.75');
      }

      // 4-Tier Real-World Terrain Elevation Modifiers (Lowlands -> Highlands -> Alpine -> Extreme Summit ≥3,000m)
      const isMountainNative = sp.types.indexOf('Rock') !== -1 || sp.biomes.indexOf('mountain') !== -1;
      const isFlying = sp.types.indexOf('Flying') !== -1;
      const isAlpineBonus = sp.types.indexOf('Dragon') !== -1 || sp.types.indexOf('Ice') !== -1;
      const isSummitRelated = isMountainNative || isFlying || isMtMoonAlpine || isAlpineBonus;
      if (extremeSummit) {
        if (isSummitRelated) {
          if (isMtMoonAlpine) { weight *= 2.6; reasons.push('Extreme Summit (≥3,000m · Mt. Moon Affinity) ×2.6'); }
          if (isMountainNative) { weight *= 2.6; reasons.push('Extreme Summit (≥3,000m · Mountain/Rock) ×2.6'); }
          if (isFlying) { weight *= 2.3; reasons.push('Extreme Summit (≥3,000m · Flying) ×2.3'); }
          if (isAlpineBonus) { weight *= 1.8; reasons.push('Extreme Summit (≥3,000m · Dragon/Ice) ×1.8'); }
        } else {
          weight *= 0.025;
          reasons.push('Extreme Summit (≥3,000m · Non-mountain suppressed) ×0.025');
        }
      } else if (alpine) {
        if (isMtMoonAlpine) { weight *= 2.3; reasons.push('Alpine Peaks (2,000–2,999m · Mt. Moon Affinity) ×2.3'); }
        if (isMountainNative) { weight *= 2.2; reasons.push('Alpine Peaks (2,000–2,999m · Mountain/Rock) ×2.2'); }
        if (isFlying) { weight *= 1.9; reasons.push('Alpine Peaks (2,000–2,999m · Flying) ×1.9'); }
        if (isAlpineBonus) { weight *= 1.5; reasons.push('Alpine Peaks (2,000–2,999m · Dragon/Ice) ×1.5'); }
      } else if (highlands) {
        if (isMtMoonAlpine) { weight *= 1.5; reasons.push('Highlands (1,000–1,999m · Mt. Moon Affinity) ×1.5'); }
        if (isMountainNative) { weight *= 1.6; reasons.push('Highlands (1,000–1,999m · Mountain/Rock) ×1.6'); }
        if (isFlying) { weight *= 1.45; reasons.push('Highlands (1,000–1,999m · Flying) ×1.45'); }
      }

      // Blend the old seasonal bonuses without changing their peak multipliers.
      let seasonalBonus = 0;
      for (const [name,share] of seasons) {
        if (hasTrait(sp,'seasonal_'+name.toLowerCase())) seasonalBonus += 0.5*share;
        else if (name === 'Winter' && (sp.types.includes('Ice') || sp.types.includes('Steel'))) seasonalBonus += 0.25*share;
        else if (name === 'Spring' && (sp.types.includes('Grass') || sp.types.includes('Bug'))) seasonalBonus += 0.2*share;
      }
      seasonalBonus *= seasonalScale;
      if (seasonalBonus > 0) {
        weight *= 1 + seasonalBonus;
        reasons.push(seasons.map(([name])=>name).join(' / ') + ' ×' + (1+seasonalBonus).toFixed(2));
      }
      if(bloomStrength>0 && springBloom.has(sp.id)){
        const factor=1+.65*bloomStrength;
        weight*=factor;
        reasons.push('Spring flowers and scents ×'+factor.toFixed(2));
      }

      // Solstice / Equinox Celestial Surge
      if (astroEvent && !astroEvent.includes('Eclipse') && astroEvent !== 'Blood Moon' && (sp.types.indexOf('Fairy') !== -1 || sp.types.indexOf('Psychic') !== -1 || sp.types.indexOf('Dragon') !== -1 || sp.id === 133)) {
        weight *= 1.8;
        reasons.push(astroEvent + ' Surge ×1.8');
      }

      // Device Charging & Player Birthday Easter Eggs
      if (chargingUnlock) {
        weight *= 2.5;
        reasons.push('Device Charging Easter Egg ×2.5');
      }
      if (birthdayUnlock) {
        weight *= 3.0;
        reasons.push('Player Birthday Bonus ×3.0');
      }
      if (anniversaryUnlock) {
        weight *= 3.2;
        reasons.push('1-Year+ Journey Anniversary Surge ×3.2');
      }
      if (daysPlayed >= 365 && sp.stage >= 3) {
        weight *= 1.15;
        reasons.push('1-Year Veteran Rarity Bonus ×1.15');
      }

      if (!skyGuest(sp.id) && sp.time && !(caveResident && sp.time === 'night')) {
        if (sp.time === time) {
          const tMult = (time === 'dawn' || time === 'dusk') ? 1.95 : 1.65;
          weight *= tMult;
          reasons.push(((time === 'dawn' || time === 'dusk') ? 'Golden Hour (' + time + ') ×' : 'Time (' + time + ') ×') + tMult);
        } else if ((sp.time === 'night' && time === 'day') || (sp.time === 'day' && time === 'night')) {
          const strictOff = (sp.time === 'night' && hasTrait(sp, 'strictly_nocturnal')) || (sp.time === 'day' && hasTrait(sp, 'strictly_diurnal'));
          const offMult = strictOff ? 0.14 : 0.25;
          weight *= offMult;
          reasons.push('Off-hours sleeping (' + sp.time + ' preferred) ×' + offMult);
        } else if (sp.time === 'dawn' || sp.time === 'dusk') {
          weight *= 0.78;
          reasons.push('Prefers ' + sp.time + ' golden hour ×0.78');
        }
      }

      if (bloodMoon && sp.types.includes('Ghost')) {
        weight *= 4;
        reasons.push('Local Blood Moon window ×4');
      } else if (moon === 'full' && time === 'night' && sp.types.includes('Fairy') && sp.moon !== 'full') {
        weight *= 2.6;
        reasons.push('Full Moon Fairy ×2.6');
      }
      if (sp.moon === 'full' && moon === 'full' && time === 'night') {
        weight *= 4.5;
        reasons.push('Full Moon Night Surge ×4.5');
      }
      if (!bloodMoon && moon === 'new' && time === 'night' && sp.types.indexOf('Ghost') !== -1) {
        weight *= 2.6;
        reasons.push('New Moon Ghost Boost ×2.6');
      }

      if (shy(sp)) {
        if (movement === 'still') {
          const mult = benchStillness ? 4.0 : 3.2;
          weight *= mult;
          reasons.push((benchStillness ? 'Bench Stillness' : 'Stillness') + ' (Shy) ×' + mult);
        } else if (movement === 'brisk') {
          weight *= 0.15;
          reasons.push('Brisk pace spooks shy ×0.15');
        } else {
          weight *= 0.65;
          reasons.push('Shy species ×0.65');
        }
      }

      if (runner(sp)) {
        if (movement === 'brisk') {
          weight *= 3.0;
          reasons.push('Brisk Walking (Runner) ×3.0');
        } else {
          weight *= 0.5;
          reasons.push('Runner (prefers brisk) ×0.5');
        }
      }

      if (incenseActive && sp.behavior === 'incense') {
        weight *= 3.5;
        reasons.push('Daily Walking Incense ×3.5');
      }

      if (time === 'dawn' && singsAtDawn(sp)) {
        weight *= 2;
        reasons.push('Dawn chorus ×2');
      }
      if (afterRain && damp.has(sp.id)) {
        weight *= 1.85;
        reasons.push('After rain ×1.85');
      }
      if (unchartedRoll) {
        if (sp.stage >= 2 || sp.catchRate <= 75) {
          weight *= 1.55;
          reasons.push('Uncharted 100m Tile Bonus ×1.55');
        } else {
          weight *= 0.85;
          reasons.push('Uncharted Tile (slight rare nudge) ×0.85');
        }
      }

      if (sp.id>151) {
        const boost = (label,n) => {weight *= n;reasons.push(label+' ×'+n);};
        const id=sp.id;
        if(id===270 && !inBiome) boost('Outside lily ponds',.45);
        if (id===351 && +date>=env.weatherChangedAt && +date-env.weatherChangedAt < 15*60000) boost('Changing weather',8);
        if ((id===163 || id===164) && time==='night') {
          const local=new Date(Date.now()+(env.utcOffsetSec || 0)*1000);
          if (id===163 && local.getUTCMinutes()<5 || id===164 && local.getUTCHours()===0) boost('Owl hour',3);
        }
        if ((id===170 || id===171) && time==='night' && moon==='new') boost('Dark water',3);
        if ((id===313 || id===314) && humidAir && !gustSurge && tempC>=18) boost('Warm still night',3);
        if (id===234 && weatherId==='fog') boost('Fog',3);
        if (id===371 && highAltitude && osmTags.includes('viewpoint')) boost('Mountain lookout',3);
        if (id===337) {
          if (winter) boost('Winter solstice',8);
          if (moon==='full') boost('Full moon',4);
        }
        if (id===338) {
          if (summer) boost('Summer solstice',8);
          if (noon) boost('Midday',2.5);
          if (time==='day' && weatherId==='clear') boost('Full sun',2);
        }
        if (id===369 && coolDay && (time==='night' || heavyOvercast)) boost('Cool coastal current',2.5);
        if (id===185 && (weatherId==='rain' || afterRain)) boost('Wet bark',2.5);
        if (id===225 && coldSnap && gustSurge) boost('Snow squall',3);
        if ((id===320 || id===321) && biome==='saltwater') boost('Marine migration',1+seasons.reduce((sum,[season,v])=>sum+(['Spring','Autumn'].includes(season)?v:0),0));
        if ((id===335 || id===336) && Number.isFinite(env.lon) && Number.isFinite(env.lat)) {
          const side=Math.abs(Math.floor(env.lon*100)+Math.floor(env.lat*100))%2;
          boost('Rival territory',side===id%2?1.6:.65);
        }
      }
      // Keep a small chance of a shore sighting even for deep-water specialists.
      const depth = deepWater[sp.id];
      if (depth) {
        weight *= depth;
        reasons.push('Deep water · try fishing ×'+depth);
      }
      if (typeof sp.weightMult === 'number' && sp.weightMult !== 1.0) {
        weight *= sp.weightMult;
        reasons.push('Abundance Multiplier ×' + sp.weightMult.toFixed(2));
      }

      if (weight > 0.01 || (celestial && sp.weightMult!==0)) {
        // Preserve habitat eligibility even for a very rare evolution.
        if (isSpecialRoute(incoming.get(sp.id)?.rule)) { weight*=.15; reasons.push('Special evolution ×0.15'); }
        const astro=meteor&&[35,337,338].includes(sp.id)||summer&&sp.id===338||winter&&sp.id===337;
        const normal=progressionWeight(sp,env,astro?3:visiting||electricSite?2:0);
        const factor=celestial?1:migrating||festive?Math.max(1,normal):normal;
        if(migrating)reasons.push(calendar.season+' migration');
        if(factor!==1){weight*=factor;reasons.push('Badge progression ×'+factor.toFixed(3));}
        const boost=(label,n)=>{weight*=n;reasons.push(label+' ×'+n);};
        const amphibian=[54,55,60,61,62,79,80,183,184,186,194,195,270,271,272,283,284].includes(sp.id);
        if(regional.fog&&sp.types.some(t=>t==='Ghost'||t==='Water'))boost('Coastal fog',1.9);
        if(regional.dust&&sp.types.some(t=>t==='Ground'||t==='Rock'))boost('Blowing dust',2.2);
        if(regional.monsoon&&amphibian)boost('Monsoon rains',2.3);
        if(regional.highWater&&sp.types.includes('Water')&&!hasTrait(sp,'swimming_only'))boost('High water',regional.monsoon?1.25:2);
        if(!onOpenWater&&osmTags.includes('cemetery')&&sp.types.includes('Ghost'))boost('Quiet cemetery',1.9);
        if(sp.types.some(t=>favored.has(t)))boost('Recent activity',1.35);
        if(!onOpenWater){
          const types=(...ts)=>ts.some(t=>sp.types.includes(t));
          if(osmTags.includes('botanical')&&types('Grass','Bug'))boost('Botanical garden',1.8);
          else if(osmTags.includes('quarry')&&types('Rock','Ground'))boost('Quarry',1.9);
          else if(osmTags.includes('railway_station')&&runner(sp))boost('Station',1.7);
          else if(osmTags.includes('library')&&types('Psychic'))boost('Library',1.8);
          else if(osmTags.includes('industrial')&&nearWater&&types('Steel','Poison'))boost('Working harbor',1.8);
          else if(osmTags.includes('worship')&&types('Psychic','Fairy'))boost('Quiet sanctuary',1.7);
          if(osmTags.includes('zoo')&&[29,32,30,33,46,47,48,49,84,85,102,111,113,114,115,123,127,128,177,178,190,191,192,203,214,216,231,234].includes(sp.id))boost('Safari visitors',2.4);
        }
        if(electricSite){
          weight*=3;
          reasons.push('Power infrastructure ×3');
        }
        if(visiting){
          const bonus=event.kind==='outbreak'?(sp.id===event.id?12:3):
            event.kind==='fireflies'?([313,314].includes(sp.id)?10:1.5):
            event.kind==='electric'&&powered?1.8:4;
          weight*=bonus;
          reasons.push(phenomena[event.kind].name+' ×'+bonus);
        }
        rows.push({
          species: sp,
          weight: weight,
          weatherBoost: weatherBoost,
          reasons: reasons
        });
      }
    });

    // Redistribute only ordinary spawn weight. Keep aquatic rules intact.
    if (PokeEco.FieldRules?.frozenSummit(env)) {
      const ordinary=rows.filter(r=>r.species.stage!==0 && !r.species.types.includes('Water'));
      const mass=ordinary.reduce((sum,r)=>sum+r.weight,0);
      let adjusted=0;
      for (const row of ordinary) {
        const sp=row.species;
        if (sp.types.includes('Ice')) {
          row.weight *= 4;
          row.reasons.push('Snow-covered alpine habitat ×4 before rebalancing');
        } else if (sp.temp==='hot' || sp.types.includes('Fire')) row.weight*=.4;
        adjusted+=row.weight;
      }
      if (adjusted) for(const row of ordinary) row.weight*=mass/adjusted;
    }
    // Share a visitor budget across eligible species. A square root softens
    // differences within the group so a single common visitor cannot dominate.
    function feature(filter,target,label){
      const visitors=rows.filter(r=>filter(r.species)&&r.weight>0);
      if(!visitors.length)return;
      const rest=rows.reduce((sum,r)=>sum+(filter(r.species)?0:r.weight),0);
      const mass=visitors.reduce((sum,r)=>sum+r.weight,0);
      const extra=Math.max(0,rest*target/(1-target)-mass);
      const total=visitors.reduce((sum,r)=>sum+Math.sqrt(r.weight),0);
      for(const r of visitors){
        r.weight+=extra*Math.sqrt(r.weight)/total;
        r.reasons.push(label);
      }
    }
    // A preview of the season leaves space for everyday sightings. Preserve
    // naturally common populations and the warm-climate Delibird limit.
    const homeClimate=tempC<=8 || weatherId==='snow' || polar===1;
    if(calendar.migration){
      const guests=rows.filter(r=>calendar.migration.includes(r.species.id)&&(r.species.id!==225||homeClimate));
      const mass=guests.reduce((s,r)=>s+r.weight,0);
      const rest=rows.reduce((s,r)=>s+r.weight,0)-mass;
      const boost=mass?Math.max(1.12,Math.min(4,rest/3/mass)):1;
      for(const r of guests)r.weight*=boost;
    }
    if(meteor||solarVisitors||lunarVisitors)feature(sp=>skyGuest(sp.id),
      meteor ? (calendar.shower?.d===0 ? .20 : .15) : .14,
      [meteor?.name,solarVisitors&&'Solar eclipse window',lunarVisitors&&'Lunar eclipse window'].filter(Boolean).join(' · '));
    if(calendar.valentine||calendar.halloween)feature(festival,.32,calendar.halloween?'Halloween':'Valentine’s Day');
    // Set the holiday share only after the other species have been balanced.
    const deliveries=christmas && !onOpenWater && !['freshwater','saltwater','cave'].includes(biome);
    const delibird=PokeEco.Data.SPECIES_BY_ID[225];
    const birdIndex=rows.findIndex(r=>r.species.id===225);
    const birdRow=rows[birdIndex];
    if(birdRow && (deliveries || !homeClimate)) rows.splice(birdIndex,1);
    if(event?.kind==='outbreak'){
      const focus=rows.find(r=>r.species.id===event.id);
      if(focus)focus.weight=Math.max(focus.weight,rows.reduce((s,r)=>s+(r===focus?0:r.weight),0)*.14);
    }
    if(powered)balancePower(rows,env.thunderstorm||event?.kind==='electric');
    // One additional visitor draw shared by the whole group, only during
    // the opening migration week. Hard habitat and evolution checks ran above.
    if(calendar.migration&&!onOpenWater&&['city','forest','grassland','park','wetland','mountain','beach','rural','urban','suburban'].includes(biome)){
      const passing=rows.filter(({species:sp})=>calendar.migration.includes(sp.id)&&!sp.biomes.includes(biome)&&
        !hasTrait(sp,'swimming_only')&&sp.biomes.some(b=>!['freshwater','saltwater','cave'].includes(b))&&
        (!sp.types.includes('Water')||nearWater||biome==='beach')&&(sp.id!==225||homeClimate));
      if(passing.length){
        const bonus=rows.reduce((a,r)=>a+r.weight,0)*.02/.98/passing.length;
        for(const r of passing){r.weight+=bonus;r.reasons.push('Passing seasonal visitors · 2% shared');}
      }
    }
    if(site)blendHeritage(rows,site,site===museumPool?.23:osmTags.includes('large_ruins')?.64:.4);
    // Only bias a species which already passed the world's habitat and progression rules.
    const chain=env.catchCombo;
    if(chain?.count>0){
      const match=rows.find(r=>r.species.id===chain.activeSpeciesId);
      if(match){
        const boost=comboWeight(chain.count);
        match.weight*=boost;
        match.reasons.push('Catch combo · ×'+boost.toFixed(2)+' weight');
      }
    }
    if(env.badges!=null)limitSpecies(rows);
    let totalWeight = 0;
    for (let i = 0; i < rows.length; i++) totalWeight += rows[i].weight;

    // Prevent highly stacked weather/terrain bonuses turning a rare starter into
    // a routine sight. Use remaining pool mass and honor explicit editor multipliers.
    const starters = rows.filter(r => EVOLVED_STARTERS.includes(r.species.id) && r.species.weightMult === 1);
    const others = totalWeight - starters.reduce((sum, r) => sum + r.weight, 0);
    for (const row of starters) {
      if (others > 0 && row.weight > others / 99) {
        totalWeight -= row.weight - others / 99;
        row.weight = others / 99;
        row.reasons.push('Rare starter limit (≤1%)');
      }
    }

    if(deliveries && delibird && delibird.weightMult!==0 && totalWeight>0) {
      // A quarter of the other species' weight gives exactly one fifth of the final pool.
      const weight=totalWeight/4;
      rows.push({species:delibird,weight,weatherBoost:hasBoostedType(delibird,weatherId),
        reasons:['Christmas deliveries · December 24–26 · 20%']});
      totalWeight+=weight;
    } else if(!homeClimate && birdRow && totalWeight>0) {
      // Cap warm strays without introducing the species in new habitats.
      birdRow.weight=Math.min(birdRow.weight,totalWeight/4999);
      birdRow.noMigration=true;
      birdRow.reasons.push('Warm climate · at most 1 in 5,000');
      rows.push(birdRow);
      totalWeight+=birdRow.weight;
    }

    if(celestialVisit){
      // Give both visitors a share even in unfamiliar habitats. Keep the normal
      // noon, moon and terrain bonuses within a narrow band around that share.
      const others=rows.reduce((sum,r)=>sum+([337,338].includes(r.species.id)?0:r.weight),0);
      for(const r of rows){
        const id=r.species.id;
        if(!others || (id!==337 && id!==338))continue;
        const favored=id===338 ? summer : winter;
        const share=equinox ? .05 : favored ? .08 : .02;
        const base=others*share/.9*(r.species.weightMult??1);
        const adjusted=Math.max(base,Math.min(base*1.25,r.weight));
        totalWeight+=adjusted-r.weight;
        r.weight=adjusted;
        r.reasons.push(seasonEvent+' · visiting beyond usual habitats and hours');
      }
    }
    rows.forEach(function (r) {
      r.percent = totalWeight > 0 ? (r.weight / totalWeight) * 100 : 0;
    });

    rows.sort(function (a, b) { return b.weight - a.weight; });

    return {
      rows: rows,
      totalWeight: totalWeight,
      derived: {
        regionalWeather:regional.labels||[],
        weatherBoostTypes: (WEATHER_BOOSTS[weatherId] || WEATHER_BOOSTS.partly_cloudy).types,
        coldSnap: coldSnap,
        snowOnGround: snowOnGround,
        heatwave: heatwave,
        fireWeight: fireWeight,
        humidAir: humidAir,
        highAltitude: highAltitude,
        highlands: highlands,
        alpine: alpine,
        extremeSummit: extremeSummit,
        elevationTier: elevationTier,
        highUv: highUv,
        lowUvShade: lowUvShade,
        heavyDownpour: heavyDownpour,
        gustSurge: gustSurge,
        heavyOvercast: heavyOvercast,
        dampSoil: dampSoil,
        highPollen: highPollen,
        highDustSmog: highDustSmog,
        benchStillness: benchStillness,
        bridgeSnorlaxActive: osmTags.indexOf('bridge') !== -1,
        onOpenWater: onOpenWater,
        nearWater: nearWater,
        veteranBonusActive: daysPlayed >= 365,
        biomeFilterDesc: getBiomeFilterDescription(biome, osmTags, !!env.nearWater, onOpenWater),
        parkDensity: !!env.parkDensity
      }
    };
  }

  // --- Mainline Shiny & Ditto Disguise Constants (Editable Live via Debug Tuning!) ---
  let SHINY_DENOMINATOR = 4096;
  let DITTO_DISGUISE_DENOMINATOR = 128;

  function setDebugOdds(opts) {
    if (!opts) return;
    if (typeof opts.shinyDenom === 'number' && opts.shinyDenom >= 1) {
      SHINY_DENOMINATOR = Math.round(opts.shinyDenom);
      PokeEco.Ecology.SHINY_DENOMINATOR = SHINY_DENOMINATOR;
    }
    if (typeof opts.dittoDenom === 'number' && opts.dittoDenom >= 1) {
      DITTO_DISGUISE_DENOMINATOR = Math.round(opts.dittoDenom);
      PokeEco.Ecology.DITTO_DISGUISE_DENOMINATOR = DITTO_DISGUISE_DENOMINATOR;
    }
  }

  function resolveDisguise(enc){
    if(enc.disguise===undefined)enc.disguise=enc.lesson?null:rollCatchDisguise(enc.species);
    return enc.disguise;
  }
  function rollCatchDisguise(species) {
    if (!species || !species.canBeDitto) return null;
    if (Math.floor(Math.random() * DITTO_DISGUISE_DENOMINATOR) === 0) {
      return { disguisedAsId: species.id, disguisedAsName: species.name, actualSpeciesId: 132, actualName: 'Ditto' };
    }
    return null;
  }

  function buildEncounterArrivalText(encounter) {
    const sp = encounter.species;
    const sz = encounter.size;
    const parts = [];
    if (encounter.shiny) {
      parts.push('A wild SHINY ' + sp.name + ' appeared! It gleams with ultra-rare coloration!');
    } else {
      parts.push('A wild ' + sp.name + ' appeared!');
    }

    if (sz.code === 'HUGE ★') {
      parts.push("Whoa — it's HUGE! (" + sz.actualHeightM.toFixed(2) + ' m, +' + sz.deltaPct.toFixed(1) + '% above average!)');
    } else if (sz.code === 'XXL') {
      parts.push("It's huge! (" + sz.actualHeightM.toFixed(2) + ' m, +' + sz.deltaPct.toFixed(1) + '% above average)');
    } else if (sz.code === 'XL') {
      parts.push('It looks slightly larger than usual.');
    } else if (sz.code === 'TINY ★') {
      parts.push("Whoa — it's TINY! (" + sz.actualHeightM.toFixed(2) + ' m, ' + sz.deltaPct.toFixed(1) + '% below average!)');
    } else if (sz.code === 'XXS') {
      parts.push("It's tiny! (" + sz.actualHeightM.toFixed(2) + ' m, ' + sz.deltaPct.toFixed(1) + '% below average)');
    } else if (sz.code === 'XS') {
      parts.push('It looks slightly smaller than usual.');
    }

    return parts.join(' ');
  }

  // --- 100% Data-Driven Escape Behavior Formula ---
  function computeWildFleeChance(encounter, env, berryId) {
    const sp = encounter.species;
    const baseSpeed = (sp.stats && typeof sp.stats.speed === 'number') ? sp.stats.speed : 50;
    const movement = (env && env.movement) || 'walking';
    const esc = sp.escapeBehavior || 'standard';

    if (encounter.combatState?.status === 'SLP') {
      return { chance:0, baseSpeed, behavior:esc, method:'Fast asleep' };
    }
    if (berryId === 'poffin' && (encounter.calmTurnsLeft || 0) > 0) {
      return { chance: 0, baseSpeed: baseSpeed, behavior: esc, method: 'Calmed by Chef Poffin (0% flee!)' };
    }

    if (esc === 'stands_ground') {
      return { chance: 0, baseSpeed: baseSpeed, behavior: esc, method: 'Stands Ground (Never Flees)' };
    }

    if (esc === 'teleport') {
      let tpFlee = movement === 'still' ? 0.20 : movement === 'brisk' ? 0.85 : 0.65;
      if (berryId === 'razz_berry' || berryId === 'silver_berry' || berryId === 'golden_berry') tpFlee *= 0.55;
      return {
        chance: Math.max(0.08, Math.min(0.90, tpFlee)),
        baseSpeed: baseSpeed,
        behavior: esc,
        method: 'Teleports on Failed Catch (Mainline Teleport + Pace)'
      };
    }

    let flee = Math.min(0.45, Math.max(0.03, (baseSpeed * 2) / 680));
    if (esc === 'skittish') flee *= 1.75;
    if (movement === 'still') flee *= 0.65;
    if (movement === 'brisk') flee *= 1.30;
    if (berryId === 'razz_berry' || berryId === 'silver_berry' || berryId === 'golden_berry') flee *= 0.55;

    return {
      chance: Math.max(0.02, Math.min(0.75, flee)),
      baseSpeed: baseSpeed,
      behavior: esc,
      method: (esc === 'skittish' ? 'Skittish (×1.75) · ' : '') + 'Mainline Base Speed (' + baseSpeed + ')' + (berryId ? ' · Calmed by Treat' : '')
    };
  }

  // --- Full Mainline Evolution Engine ---
  function normalizeEvoRules(sp) {
    if (!sp || !sp.evo) return [];
    return Array.isArray(sp.evo) ? sp.evo : [sp.evo];
  }

  const incoming = new Map();
  for (const parent of PokeEco.Data.SPECIES_LIST) for (const rule of normalizeEvoRules(parent)) {
    incoming.set(rule.to,{parent,rule});
  }

  function specialRequirement(rule) {
    if (rule.item) return 'use a ' + PokeEco.Data.ITEMS[rule.item].name;
    if (rule.held) return 'hold a ' + PokeEco.Data.ITEMS[rule.held].name;
    if (rule.balance != null) return 'Attack ' + ({1:'above',0:'equal to','-1':'below'})[rule.balance] + ' Defense';
    if (rule.branch) return 'a natural affinity for ' + PokeEco.Data.SPECIES_BY_ID[rule.to].name;
    return '';
  }

  function requiredEvolutionLevel(rule) {
    const stone = rule.stone || rule.item?.endsWith('_stone');
    return Math.max(rule.level || 0, stone ? 16 : 0);
  }
  function describeEvoRule(rule) {
    const target = PokeEco.Data.SPECIES_BY_ID[rule.to];
    const targetName = target ? target.name : ('#' + rule.to);
    const reqs = [];
    const level=requiredEvolutionLevel(rule);
    if(level)reqs.push('Lv. ' + level);
    if (rule.stone) reqs.push(rule.stone.charAt(0).toUpperCase() + rule.stone.slice(1) + ' Stone');
    if (rule.trade) reqs.push('Linking Cord');
    if (specialRequirement(rule)) reqs.push(specialRequirement(rule));
    if (rule.friendship) reqs.push('High friendship');
    if (rule.time) reqs.push(rule.time==='night'?'Dusk or night':'Dawn or day');
    if (rule.weather) reqs.push('Weather: ' + rule.weather);
    return targetName + ' (' + reqs.join(' + ') + ')';
  }

  function evolutionClues(sp) {
    const lines=[];
    for (const parent of PokeEco.Data.SPECIES_LIST) for (const rule of normalizeEvoRules(parent)) {
      if (rule.to!==sp.id) continue;
      const how=[];
      const level=requiredEvolutionLevel(rule);
      if(level)how.push('at level '+level+' or higher');
      if (rule.stone) how.push('with a '+PokeEco.Data.ITEMS[rule.stone+'_stone'].name);
      if (rule.trade) how.push('using a Linking Cord');
      if (rule.held) how.push('while it holds a ' + PokeEco.Data.ITEMS[rule.held].name);
      if (rule.item) how.push('with a ' + PokeEco.Data.ITEMS[rule.item].name);
      if (rule.balance != null) how.push('with ' + specialRequirement(rule));
      if (rule.branch) how.push('if it has ' + specialRequirement(rule));
      if (rule.friendship) how.push('once you’ve become close friends');
      if (rule.time) how.push(rule.time==='night'?'at night':'during the '+rule.time);
      if (rule.weather) how.push('in '+rule.weather+' weather');
      lines.push('You can also evolve '+parent.name+' into '+sp.name+' '+how.join(' ')+'.');
    }
    return lines;
  }
  function describeSpeciesEvolutions(sp) {
    const rules = normalizeEvoRules(sp);
    if (!rules.length) return 'Final stage / Does not evolve';
    return rules.map(describeEvoRule).join(' or ');
  }

  // Reads effective stat species (supports Everstone "True-to-Self" stat evolution on unevolved Partners!)
  function getEffectiveStatsSpecies(mon) {
    if (!mon) return null;
    const statId = (mon.everstoneEvolved && mon.statOverrideSpeciesId) ? mon.statOverrideSpeciesId : mon.speciesId;
    return PokeEco.Data.SPECIES_BY_ID[statId] || PokeEco.Data.SPECIES_BY_ID[mon.speciesId] || null;
  }

  function getEvolutionOptions(mon, bag, env) {
    // If Everstone-evolved (e.g. Bulbasaur with Ivysaur stats), check next evolution stage from statOverrideSpeciesId!
    const effSp = getEffectiveStatsSpecies(mon);
    const rules = normalizeEvoRules(effSp);
    const opts = [];

    rules.forEach(function (rule) {
      const target = PokeEco.Data.SPECIES_BY_ID[rule.to];
      if (!target) return;

      let ready = true;
      let consumeItemId = null;
      const missing = [];
      if (rule.branch) {
        // A stable choice per individual, including after loading a save or moving to the PC.
        const key = String(mon.uid || mon.caughtAt || mon.nature || '');
        let parity = 0;
        for (const ch of key) parity ^= ch.charCodeAt(0) & 1;
        if (rule.branch !== (parity ? 266 : 268)) return;
      }
      if (rule.balance != null) {
        const stats = PokeEco.Combat.calcStats(mon);
        if (Math.sign(stats.atk - stats.def) !== rule.balance) {
          ready = false;
          missing.push('Needs ' + specialRequirement(rule));
        }
      }
      if (rule.held && mon.heldItem !== rule.held) {
        ready = false;
        missing.push('Must ' + specialRequirement(rule));
      }
      if (rule.item) {
        consumeItemId = rule.item;
        if (!bag?.[rule.item]) {
          ready = false;
          missing.push('Needs ' + PokeEco.Data.ITEMS[rule.item].name);
        }
      }

      const level=requiredEvolutionLevel(rule);
      if (level && !(mon.level >= level)) {
        ready = false;
        missing.push('Needs Lv.' + level + ' (now Lv.' + mon.level + ')');
      }
      if (rule.stone) {
        consumeItemId = rule.stone + '_stone';
        if (!bag || (bag[consumeItemId] || 0) <= 0) {
          ready = false;
          missing.push('Needs ' + (PokeEco.Data.ITEMS[consumeItemId] ? PokeEco.Data.ITEMS[consumeItemId].name : consumeItemId));
        }
      }
      if (rule.trade) {
        consumeItemId = 'linking_cord';
        if (!bag || (bag.linking_cord || 0) <= 0) {
          ready = false;
          missing.push('Needs Linking Cord');
        }
      }
      if (rule.friendship && (mon.friendship || 70) < rule.friendship) {
        ready = false;
        missing.push('Needs a closer bond');
      }
      if (rule.time && (rule.time === 'night' ? !['night','dusk'].includes(env?.time) : !['day','dawn'].includes(env?.time))) {
        ready = false;
        missing.push('Must be ' + rule.time);
      }

      opts.push({
        toId: target.id,
        toName: target.name,
        rule: rule,
        label: describeEvoRule(rule),
        ready: ready,
        consumeItemId: consumeItemId,
        missing: missing
      });
    });

    return opts;
  }

  function evolvePokemonInstance(mon, toId, bag, consumeItemId, save, env) {
    const option = getEvolutionOptions(mon,bag,env).find(o=>o.toId===toId && o.ready);
    if (!option || (option.consumeItemId || null) !== (consumeItemId || null)) return null;
    const oldSp = PokeEco.Data.SPECIES_BY_ID[mon.speciesId];
    const nextSp = PokeEco.Data.SPECIES_BY_ID[toId];
    if (!nextSp) return null;
    if (consumeItemId && bag) {
      if ((bag[consumeItemId] || 0) <= 0) return null;
      bag[consumeItemId] -= 1;
    }
    if (option.rule.held) mon.heldItem = null;
    let shedinja = null;
    if (mon.speciesId===290 && toId===291 && save?.party?.includes(mon) && save.party.length < 6 && bag.poke_ball > 0) {
      shedinja = { ...createStarterPokemon(292,env), level:mon.level, shiny:mon.shiny, isStarter:false,
        nature:mon.nature, natureEffect:mon.natureEffect, caughtArea:env?.areaName || 'Evolution',
        fieldStamps:['Nincada’s shed shell'], hp:1, maxHp:1, ability:'Wonder Guard' };
      PokeEco.Combat.ensureCombatState(shedinja);
      bag.poke_ball--;
      save.party.push(shedinja);
      PokeEco.Storage.recordDex(save,292,{caught:true,shiny:shedinja.shiny,heightMeters:shedinja.heightMeters});
    }
    const oldName = oldSp ? oldSp.name : ('#' + mon.speciesId);
    mon.speciesId = nextSp.id;
    mon.ability = rollAbility(nextSp);
    mon.everstoneEvolved = false;
    mon.statOverrideSpeciesId = null;
    mon.baseHeightM = +(nextSp.heightDm / 10).toFixed(2);
    mon.heightMeters = Math.max(0.05, +(mon.baseHeightM * (mon.sizeMult || 1)).toFixed(2));
    return { shedinja, fromId: oldSp ? oldSp.id : null, fromName: oldName, toId: nextSp.id, toName: nextSp.name };
  }

  // Partner Everstone Gift: "True-to-Self" Stat Evolution — keeps unevolved look, name & cry while upgrading stats!
  function everstoneEvolvePokemonInstance(mon, toId) {
    const baseSp = PokeEco.Data.SPECIES_BY_ID[mon.speciesId];
    const targetSp = PokeEco.Data.SPECIES_BY_ID[toId];
    if (!baseSp || !targetSp) return null;
    mon.everstoneEvolved = true;
    mon.statOverrideSpeciesId = targetSp.id;
    if (!Array.isArray(mon.fieldStamps)) mon.fieldStamps = [];
    if (mon.fieldStamps.indexOf('True-to-Self ★') === -1) mon.fieldStamps.push('True-to-Self ★');
    return {
      fromId: baseSp.id,
      fromName: mon.nickname || baseSp.name,
      toId: targetSp.id,
      toName: targetSp.name,
      isEverstone: true
    };
  }

  // A preference changes weight only after all habitat gates have passed.
  const coldSea=new Set([86,87,90,91,131,170,171,211,223,224,320,321,363,364,365]);
  const warmSea=new Set([72,73,98,99,116,117,120,121,222,226,230,318,319,366,367,368,369,370]);
  function climatePreference(sp) {
    if([129,130,118,119,54,55].includes(sp.id))return null;
    if(coldSea.has(sp.id))return 'polar';
    if(warmSea.has(sp.id))return 'tropical';
    if (sp.temp === 'cold' || sp.types.includes('Ice')) return 'polar';
    if (sp.temp === 'hot' || sp.types.includes('Fire')) return 'tropical';
    return null;
  }

  // Regional homes are preferences, not hard encounter boundaries.
  function checkRegionalHome(speciesId, lat, lon) {
    if (speciesId === 128) {
      return { region: 'North America', inHome: lat >= 14 && lat <= 72 && lon >= -170 && lon <= -52 };
    }
    if (speciesId === 122) {
      return { region: 'Europe', inHome: lat >= 35 && lat <= 71 && lon >= -12 && lon <= 42 };
    }
    if (speciesId === 83) {
      return { region: 'East Asia', inHome: lat >= 18 && lat <= 54 && lon >= 95 && lon <= 150 };
    }
    if (speciesId === 115) {
      return { region: 'Australia & Oceania', inHome: lat >= -48 && lat <= -10 && lon >= 110 && lon <= 180 };
    }
    return null;
  }

  const comboWeight=count=>1+Math.min(20,Math.max(0,count||0))/20;
  function getCatchComboBonus(catchCombo, speciesId) {
    const count = (catchCombo && catchCombo.activeSpeciesId === speciesId) ? (catchCombo.count || 0) : 0;
    if (count >= 31) return { count: count, shinyRolls: 12, catchMult: 1.50, xpMult: 2.5, tierLabel: 'Chain 31+ (12× Shiny · +50% Catch · 2.5× XP)' };
    if (count >= 21) return { count: count, shinyRolls: 8,  catchMult: 1.30, xpMult: 2.0, tierLabel: 'Chain 21–30 (8× Shiny · +30% Catch · 2.0× XP)' };
    if (count >= 11) return { count: count, shinyRolls: 4,  catchMult: 1.15, xpMult: 1.5, tierLabel: 'Chain 11–20 (4× Shiny · +15% Catch · 1.5× XP)' };
    return { count: count, shinyRolls: 1, catchMult: 1.00, xpMult: 1.0, tierLabel: count > 0 ? ('Chain ' + count) : '' };
  }

  // --- Scrapbook Wild Behavior Roll & Ecological Field Research Stamps ---
  function rollWildBehavior(env, overworldMoveState) {
    if (overworldMoveState === 'sleeping') return 'sleeping';
    if (overworldMoveState === 'fleeing') return 'startled';
    if (overworldMoveState === 'chasing') return 'attacking';
    if (overworldMoveState === 'hopping') return 'hopping';
    if (overworldMoveState === 'moving' || overworldMoveState === 'departing') return 'walking';
    if (overworldMoveState === 'idle' || overworldMoveState === 'curious') return 'idling';
    const r = Math.random();
    if (env && env.time === 'night' && r < 0.26) return 'sleeping';
    if (env && (env.thunderstorm || env.weather === 'rain') && r < 0.20) return 'attacking';
    if (env && env.weather === 'clear' && r < 0.22) return 'hopping';
    if (r < 0.45) return 'idling';
    if (r < 0.78) return 'walking';
    return 'startled';
  }

  function computeEcologicalFieldStamps(enc, env) {
    const stamps = [];
    if (!env) return stamps;
    if (env.thunderstorm) stamps.push('Thunderstorm Catch');
    else if (env.weather === 'rain') stamps.push('Caught in Live Rain');
    else if (env.weather === 'snow') stamps.push('Snowfall Find');
    else if (env.weather === 'fog') stamps.push('Misty Fog Catch');
    else if (env.weather) {
      const weather = { clear:env.time === 'night' ? 'Clear Night' : 'Sunny', cloudy:'Overcast', partly_cloudy:'Partly Cloudy', windy:'Windy' };
      stamps.push((weather[env.weather] || env.weather) + ' Encounter');
    }
    const title = s => s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
    if (env.biome) stamps.push(title(env.biome) + ' Habitat');
    if (enc?.speciesId===351) stamps.push(title(enc.species?.form || 'normal') + ' Form');
    if (enc?.speciesId===352 && enc.revealed) stamps.push('Camouflage revealed');
    if (enc?.speciesId===185 && enc.fieldMove) stamps.push('Discovered with Cut');
    const hour = PokeEco.WorldApi.getLocalTimeInfo(new Date(), env.utcOffsetSec, env.lon).hours;
    if (env.time === 'night') {
      stamps.push(hour === 0 || hour === 23 ? 'Midnight' : 'Night');
      const phase = env.moon || PokeEco.WorldApi.getMoonPhase(new Date()).id;
      if (!['full','new'].includes(env.moon)) stamps.push(title(phase) + ' Moon Encounter');
    } else if (env.time === 'day') stamps.push(hour < 11 ? 'Morning' : hour < 14 ? 'Noon' : hour < 17 ? 'Afternoon' : 'Evening');
    else if (env.time === 'dawn' || env.time === 'dusk') stamps.push(title(env.time));
    if (env.onBridge) stamps.push('Bridge Encounter');
    if (env.time === 'night' && env.moon === 'full') stamps.push('Full Moon Window Encounter');
    else if (env.time === 'night' && env.moon === 'new') stamps.push('New Moon Window Encounter');
    else if (env.time === 'dawn' || env.time === 'dusk') stamps.push('Golden Hour');
    if ((env.elevationM || 0) >= 2000) stamps.push('Alpine Peak');
    else if ((env.elevationM || 0) >= 1000) stamps.push('Highland Catch');
    if (PokeEco.WorldApi.byShore(env.lat,env.lon,env.banks)) stamps.push('Shoreline Encounter');
    if (enc && enc.shiny) stamps.push('★ Shiny Discovery');
    if (enc && enc.size && enc.size.code === 'HUGE ★') stamps.push('HUGE ★ Specimen');
    if (enc && enc.size && enc.size.code === 'TINY ★') stamps.push('TINY ★ Specimen');
    return stamps;
  }


  // --- Partner Weather & Biome Mood Buff Check (2× Partner Friendship when in favorite environment!) ---
  function isPartnerInFavoriteEnv(partner, env) {
    if (!partner || !env) return { happy: false, reason: '' };
    const sp = PokeEco.Data.SPECIES_BY_ID[partner.speciesId];
    if (!sp) return { happy: false, reason: '' };
    const types = sp.types || [];
    if ((env.weather === 'rain' || env.onWater || env.nearWater || env.biome === 'freshwater' || env.biome === 'saltwater' || env.biome === 'beach') && types.indexOf('Water') !== -1) {
      return { happy: true, reason: 'Loves the rain & water!' };
    }
    if ((env.biome === 'park' || env.biome === 'forest' || env.biome === 'grassland') && (types.indexOf('Grass') !== -1 || types.indexOf('Bug') !== -1)) {
      return { happy: true, reason: 'Thriving in green nature!' };
    }
    if ((env.weather === 'clear' || (env.tempC || 20) >= 27 || env.biome === 'desert') && types.indexOf('Fire') !== -1) {
      return { happy: true, reason: 'Basking in warm sunshine!' };
    }
    if ((env.weather === 'snow' || (env.tempC || 20) <= 4 || env.biome === 'tundra') && types.indexOf('Ice') !== -1) {
      return { happy: true, reason: 'Energized by crisp chill!' };
    }
    if ((env.biome === 'mountain' || env.biome === 'cave' || (env.elevationM || 0) >= 1000) && (types.indexOf('Rock') !== -1 || types.indexOf('Ground') !== -1)) {
      return { happy: true, reason: 'At home in rocky terrain!' };
    }
    if ((env.weather === 'windy' || (env.windKmh || 0) >= 18) && types.indexOf('Flying') !== -1) {
      return { happy: true, reason: 'Soaring on the breeze!' };
    }
    if ((env.time === 'night' || env.weather === 'fog') && (types.indexOf('Ghost') !== -1 || types.indexOf('Psychic') !== -1 || types.indexOf('Fairy') !== -1)) {
      return { happy: true, reason: 'Enchanted by the night/mist!' };
    }
    if ((env.thunderstorm || env.biome === 'urban') && types.indexOf('Electric') !== -1) {
      return { happy: true, reason: 'Charged up by the area!' };
    }
    return { happy: false, reason: '' };
  }

  // --- Nature-Based Passive 6-Slot Party Foraging (All 25 Mainline Natures!) ---
  const NATURE_FORAGE_POOLS = {
    atk: {
      natures: ['Lonely', 'Brave', 'Adamant', 'Naughty'],
      label: 'Bold Hunter Finds',
      items: [
        { kind: 'item', id: 'potion', qty: 1 },
        { kind: 'item', id: 'poke_ball', qty: 1 },
        { kind: 'coins', qty: 40 }
      ]
    },
    def: {
      natures: ['Bold', 'Relaxed', 'Impish', 'Lax'],
      label: 'Sturdy Gatherer Finds',
      items: [
        { kind: 'item', id: 'potion', qty: 1 },
        { kind: 'item', id: 'razz_berry', qty: 1 }
      ]
    },
    spe: {
      natures: ['Timid', 'Hasty', 'Jolly', 'Naive'],
      label: 'Swift Scout Finds',
      items: [
        { kind: 'item', id: 'poke_ball', qty: 1 },
        { kind: 'item', id: 'pinap_berry', qty: 1 },
        { kind: 'item', id: 'potion', qty: 1 }
      ]
    },
    spa: {
      natures: ['Modest', 'Mild', 'Quiet', 'Rash'],
      label: 'Clever Botanist Finds',
      items: [
        { kind: 'item', id: 'razz_berry', qty: 1 },
        { kind: 'item', id: 'pinap_berry', qty: 1 },
        { kind: 'item', id: 'fishing_lure', qty: 1 },
        { kind: 'item', id: 'potion', qty: 1 }
      ]
    },
    spd: {
      natures: ['Calm', 'Gentle', 'Sassy', 'Careful'],
      label: 'Gentle Caretaker Finds',
      items: [
        { kind: 'item', id: 'razz_berry', qty: 1 },
        { kind: 'item', id: 'potion', qty: 1 },
        { kind: 'item', id: 'fishing_lure', qty: 1 }
      ]
    },
    neu: {
      natures: ['Hardy', 'Docile', 'Serious', 'Bashful', 'Quirky'],
      label: 'Curious Keepsake Finds',
      items: [
        { kind: 'item', id: 'poke_ball', qty: 1 },
        { kind: 'item', id: 'razz_berry', qty: 1 },
        { kind: 'coins', qty: 20 },
        { kind: 'item', id: 'pinap_berry', qty: 1 }
      ]
    }
  };

  function getNatureForagePool(natureName) {
    const keys = Object.keys(NATURE_FORAGE_POOLS);
    for (let i = 0; i < keys.length; i++) {
      const pool = NATURE_FORAGE_POOLS[keys[i]];
      if (pool.natures.indexOf(natureName) !== -1) return pool;
    }
    return NATURE_FORAGE_POOLS.neu;
  }

  function rollForagingPackage(party) {
    const active = Array.isArray(party) ? party.slice(0, 6) : [];
    if (!active.length) return null;
    const finds = [];
    // Pick 2–3 party helpers per 3h foraging block so rewards feel meaningful without flooding the bag!
    const contributors = active.slice().sort(function () { return Math.random() - 0.5; }).slice(0, Math.min(active.length, 2 + (Math.random() < 0.45 ? 1 : 0)));
    contributors.forEach(function (mon) {
      const sp = PokeEco.Data.SPECIES_BY_ID[mon.speciesId];
      const pool = getNatureForagePool(mon.nature || 'Hardy');
      const picked = pool.items[Math.floor(Math.random() * pool.items.length)];
      finds.push({
        finderName: mon.nickname || (sp ? sp.name : 'Pokémon'),
        finderNature: mon.nature || 'Hardy',
        kind: picked.kind,
        id: picked.id || null,
        qty: picked.qty || 1
      });
    });
    return {
      id: 'forage_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      createdAt: Date.now(),
      finds: finds
    };
  }

  // --- Mystery Egg Generator (65% Small 4h / 30% Medium 10h / 5% Rare 24h — No Oversized Species!) ---
  function createRandomEgg(env, chooseAtHatch=false) {
    const roll = Math.random();
    let tier = 'common';
    let hours = 4;
    let pool = [10, 13, 16, 19, 21, 29, 32, 41, 43, 60, 69, 74, 129];
    if (roll < 0.05) {
      tier = 'rare';
      hours = 24;
      // Curated Rare 5% Pool (Starters, Chansey, Eevee, Porygon, Dratini — no Kangaskhan/Scyther/Pinsir/Lapras/Snorlax!)
      pool = [1, 4, 7, 113, 133, 137, 147, ...PokeEco.Data.hooks["Oak starter"]];
    } else if (roll < 0.35) {
      tier = 'uncommon';
      hours = 10;
      // Curated Uncommon 30% Pool (no Onix or Rhyhorn!)
      pool = [25, 35, 37, 39, 54, 58, 63, 77, 79, 81, 92, 102, 104, 116, 120];
    }
    // Preserve the three timers. Babies account for 10% + 50% of all new eggs.
    if (roll >= .05 && roll < .15) pool = [236,238,239,240];
    if (roll >= .35 && roll < .85) pool = [172,173,174,175,298,360];
    const speciesId = chooseAtHatch?null:pool[Math.floor(Math.random() * pool.length)];
    return {
      eggId: 'egg_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      speciesId: speciesId,
      ...(chooseAtHatch?{candidates:pool}:{}),
      group:pool[0]===172?'Fairy':pool[0]===236?'Mountain':tier==='rare'?'Discovery':tier==='common'?'Field':'Forest',
      eggSize: hours === 4 ? 'Small' : hours === 10 ? 'Medium' : 'Large',
      rarityTier: tier,
      totalHours: hours,
      createdAt: Date.now(),
      hatchAt: Date.now() + hours * 3600000,
      bonusMinutesReduced: 0,
      originArea: (env && env.areaName) || 'Wild Discovery'
    };
  }

  // --- Size Variation Algorithm ---
  function gaussianRandom() {
    let u = 0;
    let v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  function rollSizeVariation(baseHeightDm) {
    const baseHeightM = +(baseHeightDm / 10).toFixed(2);
    const ultraRoll = Math.floor(Math.random() * 256);
    let deltaPct;
    let code;
    let label;
    let isUltraRare = false;

    if (ultraRoll === 0) {
      deltaPct = -(35 + Math.random() * 15);
      code = 'TINY ★';
      label = 'Ultra-Rare Tiny';
      isUltraRare = true;
    } else if (ultraRoll === 1) {
      deltaPct = 35 + Math.random() * 25;
      code = 'HUGE ★';
      label = 'Ultra-Rare Huge';
      isUltraRare = true;
    } else {
      deltaPct = gaussianRandom() * 9.5;
      if (deltaPct < -34.9) deltaPct = -34.9;
      if (deltaPct > 34.9) deltaPct = 34.9;
      if (deltaPct <= -20) { code = 'XXS'; label = 'Very Small'; }
      else if (deltaPct <= -8) { code = 'XS'; label = 'Slightly Smaller'; }
      else if (deltaPct < 8) { code = 'M'; label = 'Average'; }
      else if (deltaPct < 20) { code = 'XL'; label = 'Slightly Larger'; }
      else { code = 'XXL'; label = 'Very Large'; }
    }

    deltaPct = Math.round(deltaPct * 10) / 10;
    const multiplier = +(1 + deltaPct / 100).toFixed(4);
    const actualHeightM = Math.max(0.05, +(baseHeightM * multiplier).toFixed(2));

    return {
      code: code,
      label: label,
      deltaPct: deltaPct,
      multiplier: multiplier,
      baseHeightM: baseHeightM,
      actualHeightM: actualHeightM,
      isUltraRare: isUltraRare
    };
  }

  function rollNature() {
    const list = PokeEco.Data.NATURES_DETAIL;
    return list[Math.floor(Math.random() * list.length)];
  }

  function rollCharacteristic() {
    const list = PokeEco.Data.CHARACTERISTICS;
    return list[Math.floor(Math.random() * list.length)];
  }

  function rollSampleSpawn(tableResult) {
    const rows = tableResult.rows;
    if (!rows.length) return null;
    let r = Math.random() * tableResult.totalWeight;
    for (let i = 0; i < rows.length; i++) {
      r -= rows[i].weight;
      if (r <= 0) return rows[i];
    }
    return rows[rows.length - 1];
  }

  function rollGender(genderRate) {
    if (genderRate === -1) return ''; // No "Genderless" tag shown on Pokémon!
    if (genderRate === 0) return '♂';
    if (genderRate === 8) return '♀';
    return Math.random() < (genderRate / 8) ? '♀' : '♂';
  }

  function formatGenderRatio(genderRate) {
    if (genderRate === -1) return '—';
    if (genderRate === 0) return '100% ♂';
    if (genderRate === 8) return '100% ♀';
    const fPct = +(genderRate * 12.5).toFixed(1);
    const mPct = +(100 - fPct).toFixed(1);
    return mPct + '% ♂ / ' + fPct + '% ♀';
  }

  function rollAbility(sp) {
    const list = sp.abilities || [];
    if (!list.length) return 'None';
    const normal = list.filter(function (a) { return !a.hidden; });
    const hidden = list.filter(function (a) { return a.hidden; });
    if (hidden.length && Math.random() < 0.05) return hidden[0].name + ' (Hidden)';
    const pool = normal.length ? normal : list;
    return pool[Math.floor(Math.random() * pool.length)].name;
  }

  // Median limits the influence of a single Lv.1 hatchling or overlevelled catch.
  function partyLevel(party) {
    const levels = (party || []).map(m => m.level).filter(n => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
    if (!levels.length) return 5;
    return Math.round((levels[(levels.length - 1) >> 1] + levels[levels.length >> 1]) / 2);
  }

  function isSpecialRoute(rule) {
    return !!(rule && (rule.trade || rule.stone || rule.item || rule.held || rule.friendship || rule.time));
  }
  function evolutionFloor(id) {
    if(earlyAdults[id])return earlyAdults[id];
    const link=incoming.get(id);
    if (!link) return 1;
    const required=Math.max(link.rule.level || 1,evolutionFloor(link.parent.id));
    if ([12,15,267,269].includes(id)) return required;
    if (incoming.has(link.parent.id)) return Math.max(30,required);
    return isSpecialRoute(link.rule) ? Math.max(24,required) : required;
  }

  function wildLevel(center, boosted, leader, random = Math.random) {
    // Ordinary rolls are triangular (-2 to +2), with occasional exceptional encounters.
    const rare = random() < (leader ? 0.12 : 0.02);
    const delta = rare ? (leader ? 9 : 6) + Math.floor(random() * 5)
      : leader ? 4 + Math.floor(random() * 3)
      : Math.floor(random() * 3) + Math.floor(random() * 3) - 2;
    return Math.max(1, Math.min(100, (center || 5) + delta + (boosted ? 1 : 0)));
  }

  function laprasFriday(env,now=Date.now()){
    if(env?.conditionPreview?.id==='friday')return true;
    const date=new Date(now);
    const offset=PokeEco.WorldApi?.getLocalTimeInfo(date,env?.utcOffsetSec,env?.lon).offsetSec??env?.utcOffsetSec??-date.getTimezoneOffset()*60;
    return new Date(+date+offset*1000).getUTCDay()===5;
  }
  function eligibleWild(sp,env,now){
    if(sp?.id===131&&!laprasFriday(env,now))return false;
    if(sp.id===363&&!['beach','saltwater'].includes(env?.biome))return false;
    return env?.badges==null||evolutionFloor(sp.id)<=PokeEco.Journey.bands[env.badges][2];
  }
  function fieldLevel(sp,env,boosted,leader,rng=Math.random){
    const floor=evolutionFloor(sp.id);
    if(env?.badges==null)return Math.max(floor,wildLevel(env?.partyLevel,boosted,leader,rng));
    const [,hi,max]=PokeEco.Journey.bands[env.badges];
    const at=Math.min(...normalizeEvoRules(sp).filter(r=>r.level&&!isSpecialRoute(r)).map(r=>r.level));
    const cap=Math.min(max,at+(rng()<.01?2:-1));
    const min=Math.max(2,floor);
    if(cap<=min)return Math.max(floor,cap);
    // Split normal. The lower tail always reaches level 2. Sample only legal
    // levels so evolved species don't pile up at a clamped minimum.
    const peak=Math.min(cap,hi*(env.badges>=3 ? .89 : .76)+(boosted?1:0)+(leader?2:0));
    const lower=Math.max(1.65,peak*.44), upper=Math.max(1.05,(max-peak)*.38);
    const weights=[];
    let total=0;
    for(let l=min;l<=cap;l++){
      const z=(l-peak)/(l<peak?lower:upper);
      total+=Math.exp(-.5*z*z);
      weights.push(total);
    }
    const roll=rng()*total;
    return min+weights.findIndex(w=>w>roll);
  }
  function rareSample(rows,prior,score,rng=Math.random){
    const choices=prior.map(id=>rows.find(r=>r.species.id===id)).filter(Boolean);
    if(choices.length===3)return choices;
    const rest=rows.filter(r=>!choices.includes(r)&&r.weight>0);
    // Choose a probability neighborhood inside the rare tiers first.
    const anchors=rest.filter(r=>score(r)>=3&&rest.filter(q=>score(q)>=3&&Math.min(q.weight,r.weight)>=.7*Math.max(q.weight,r.weight)).length>=3);
    if(!choices.length&&anchors.length){
      const anchor=anchors[Math.floor(rng()*anchors.length)];
      const peers=rest.filter(r=>score(r)>=3&&Math.min(anchor.weight,r.weight)>=.7*Math.max(anchor.weight,r.weight));
      while(choices.length<3)choices.push(peers.splice(Math.floor(rng()*peers.length),1)[0]);
      return choices;
    }
    while(choices.length<3&&rest.length){
      const first=rest[0];
      const peers=rest.filter(r=>score(r)===score(first)&&r.weight>=first.weight*.7);
      const pick=peers[Math.floor(rng()*peers.length)];
      choices.push(pick);rest.splice(rest.indexOf(pick),1);
    }
    return choices;
  }
  function createEncounterFromTable(tableResult, env, catchCombo, leader, encounterDate, source) {
    const hit = rollSampleSpawn(tableResult);
    if (!hit || hit.species.evolutionOnly || hasTrait(hit.species,'fossil_revival_only') || PokeEco.FieldRules.blockedInWild(hit.species.id,source)) return null;
    const sp = hit.species.id===201 ? {...hit.species,form:unownLetter(env)} : hit.species.id===351 ? PokeEco.Data.weatherSpecies(351,env) : hit.species;
    const skyDragon=source==='sky'&&sp.id===149&&env?.badges>=8;
    if(!skyDragon&&!eligibleWild(sp,env,encounterDate))return null;
    const level=skyDragon?evolutionFloor(149):fieldLevel(sp,env,hit.weatherBoost,leader);

    // Apply Exact Let's Go Catch Combo shiny rolls!
    const combo = getCatchComboBonus(catchCombo, sp.id);
    let shiny = false;
    for (let r = 0; r < combo.shinyRolls; r++) {
      if (Math.floor(Math.random() * SHINY_DENOMINATOR) === 0) { shiny = true; break; }
    }

    return {
      speciesId: sp.id,
      ...(sp.id===201?{form:sp.form}:{}),
      species: sp,
      level: level,
      gender: rollGender(sp.genderRate),
      ability: rollAbility(sp),
      shiny: shiny,
      comboCountAtSpawn: combo.count,
      size: rollSizeVariation(sp.heightDm),
      nature: rollNature(),
      characteristic: rollCharacteristic(),
      wildBehavior: rollWildBehavior(env, null),
      weatherBoost: !!hit.weatherBoost,
      spawnPercent: hit.percent,
      spawnWeight: hit.weight,
      reasons: hit.reasons.slice(),
      throwsMade: 0,
      calmTurnsLeft: 0,
      spawnedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };
  }

  function createStarterPokemon(speciesId, env) {
    const sp = PokeEco.Data.SPECIES_BY_ID[speciesId];
    const size = rollSizeVariation(sp.heightDm);
    const nature = rollNature();
    const shiny = Math.floor(Math.random() * SHINY_DENOMINATOR) === 0;
    return {
      uid: PokeEco.Storage.makeUid(),
      speciesId: sp.id,
      nickname: '',
      level: 5,
      xp: 0,
      friendship: typeof sp.baseHappiness === 'number' ? sp.baseHappiness : 70,
      gender: rollGender(sp.genderRate),
      ability: rollAbility(sp),
      caughtBall: 'poke_ball',
      shiny: shiny,
      sizeCode: size.code,
      sizeLabel: size.label,
      sizeDeltaPct: size.deltaPct,
      sizeMult: size.multiplier,
      baseHeightM: size.baseHeightM,
      heightMeters: size.actualHeightM,
      isUltraRareSize: size.isUltraRare,
      nature: nature.name,
      natureEffect: nature.effectText,
      characteristic: rollCharacteristic(),
      caughtAt: new Date().toLocaleDateString(),
      caughtArea: 'Starter Choice',
      caughtBiome: env ? env.biome : 'park',
      caughtWeather: env ? env.weatherLabel : 'Partly Cloudy',
      caughtTempC: env ? env.tempC : 20,
      caughtMoon: env ? env.moonName : 'Waxing Gibbous',
      isStarter: true,
      favorite: true,
      note: 'Starter Pokémon'
    };
  }

  // Moon Stone family IDs for Moon Ball (Nidoran F/M lines, Clefairy, Jigglypuff)
  const MOON_BALL_SPECIES = { 29:1,30:1,31:1,32:1,33:1,34:1,35:1,36:1,39:1,40:1 };

  // Full 21-Ball Mainline Catch Rate Calculator
  const routeRegulars = new Set([10,13,16,19,21,161,163,165,167,261,263,265,276]);
  // A throw snapshots the same timing tier shown by the live capture ring.
  const grades=[
    {grade:'',mult:1,bonusXp:0},
    {grade:'NICE!',mult:1.15,bonusXp:20},
    {grade:'GREAT!',mult:1.4,bonusXp:50},
    {grade:'EXCELLENT!',mult:1.75,bonusXp:100},
    {grade:'MASTER BALL ★',mult:100,bonusXp:100}
  ];
  function throwQuality(scale,ballId){
    return grades[ballId==='master_ball'?4:scale<=.34?3:scale<=.6?2:scale<=.85?1:0];
  }
  function timedCatchChance(base,ballId,berry,bonus){
    if(ballId==='master_ball')return 1;
    const precision=berry==='aim_berry'?(/excellent/i.test(bonus.grade)?2.6:/great/i.test(bonus.grade)?1.7:/nice/i.test(bonus.grade)?1.15:1):1;
    return Math.min(.99,base*precision*(bonus.mult||1));
  }

  function computeCatchBallInfo(encounter, ballId, berryId, ctx) {
    const ball = PokeEco.Data.ITEMS[ballId] || PokeEco.Data.ITEMS.poke_ball;
    const berry = berryId ? PokeEco.Data.ITEMS[berryId] : null;
    const sp = encounter.species;
    const c = ctx || {};
    const e = c.env || {};
    const throwsMade = encounter.throwsMade || 0;

    if (ballId === 'master_ball') {
      return { chance: 1.0, mult: 255, note: 'Guaranteed 100% catch!' };
    }

    let mult = ball.mult || 1.0;
    let note = mult.toFixed(1) + '×';

    if (ballId === 'quick_ball') {
      mult = throwsMade === 0 ? 5.0 : 1.0;
      note = throwsMade === 0 ? '5.0× (1st throw!)' : '1.0× (turn ' + (throwsMade + 1) + ')';
    } else if (ballId === 'timer_ball') {
      mult = Math.min(4.0, +(1.0 + throwsMade * 0.3).toFixed(2));
      note = mult.toFixed(1) + '× (throw #' + (throwsMade + 1) + ')';
    } else if (ballId === 'repeat_ball') {
      const owned = !!(c.pokedex && c.pokedex[sp.id] && c.pokedex[sp.id].caught);
      mult = owned ? 3.5 : 1.0;
      note = owned ? '3.5× (already caught)' : '1.0× (new species)';
    } else if (ballId === 'nest_ball') {
      mult = Math.max(1.0, Math.min(4.0, +((41 - encounter.level) / 10).toFixed(2)));
      note = mult.toFixed(1) + '× (Lv.' + encounter.level + ')';
    } else if (ballId === 'net_ball') {
      const hit = sp.types.indexOf('Water') !== -1 || sp.types.indexOf('Bug') !== -1;
      mult = hit ? 3.5 : 1.0;
      note = hit ? '3.5× (Water/Bug)' : '1.0×';
    } else if (ballId === 'dusk_ball') {
      const hit = e.time === 'night' || e.time === 'dusk' || e.biome === 'cave';
      mult = hit ? 3.0 : 1.0;
      note = hit ? '3.0× (Night/Dusk/Cave)' : '1.0× (daytime)';
    } else if (ballId === 'dive_ball') {
      const waterBiome = ['freshwater', 'saltwater', 'beach', 'wetland'].indexOf(e.biome) !== -1;
      const waterOsm = (e.osmTags || []).some(function (t) { return t === 'pond_river' || t === 'waterfall' || t === 'pier' || t === 'fountain'; });
      mult = (waterBiome || waterOsm) ? 3.5 : 1.0;
      note = (waterBiome || waterOsm) ? '3.5× (water habitat)' : '1.0×';
    } else if (ballId === 'fast_ball') {
      const spd = (sp.stats && sp.stats.speed) || 50;
      mult = spd >= 100 ? 4.0 : 1.0;
      note = spd >= 100 ? '4.0× (Speed ' + spd + '≥100)' : '1.0× (Speed ' + spd + ')';
    } else if (ballId === 'heavy_ball') {
      const kg = sp.weightHg ? sp.weightHg / 10 : 30;
      if (kg >= 300) { mult = 3.5; note = '3.5× (' + kg.toFixed(0) + ' kg!)'; }
      else if (kg >= 200) { mult = 2.5; note = '2.5× (' + kg.toFixed(0) + ' kg)'; }
      else if (kg >= 100) { mult = 1.6; note = '1.6× (' + kg.toFixed(0) + ' kg)'; }
      else if (kg < 20) { mult = 0.65; note = '0.65× (light ' + kg.toFixed(1) + ' kg)'; }
      else { mult = 1.0; note = '1.0× (' + kg.toFixed(1) + ' kg)'; }
    } else if (ballId === 'moon_ball') {
      if (MOON_BALL_SPECIES[sp.id]) { mult = 4.0; note = '4.0× (Moon Stone line)'; }
      else if (e.moon === 'full' && e.time === 'night') { mult = 2.5; note = '2.5× (Full Moon)'; }
      else { mult = 1.0; note = '1.0×'; }
    } else if (ballId === 'lure_ball') {
      const hit = ['freshwater', 'saltwater'].indexOf(e.biome) !== -1 || !!e.incense || (e.osmTags || []).indexOf('pier') !== -1;
      mult = hit ? 4.0 : 1.0;
      note = hit ? '4.0× (Water/Incense)' : '1.0×';
    } else if (ballId === 'love_ball') {
      const partner = c.partner || null;
      const sameSpecies = partner && partner.speciesId === sp.id;
      const oppGender = sameSpecies && partner.gender && encounter.gender &&
        partner.gender !== 'Genderless' && encounter.gender !== 'Genderless' &&
        partner.gender !== encounter.gender;
      if (oppGender) { mult = 8.0; note = '8.0× (same species, opp. gender!)'; }
      else if (sameSpecies) { mult = 2.5; note = '2.5× (same species)'; }
      else { mult = 1.0; note = '1.0×'; }
    } else if (ballId === 'level_ball') {
      const pLv = (c.partner && c.partner.level) || 5;
      if (pLv >= encounter.level * 4) { mult = 8.0; note = '8.0× (Partner Lv.' + pLv + ')'; }
      else if (pLv >= encounter.level * 2) { mult = 4.0; note = '4.0× (Partner Lv.' + pLv + ')'; }
      else if (pLv > encounter.level) { mult = 2.0; note = '2.0× (Partner Lv.' + pLv + ')'; }
      else { mult = 1.0; note = '1.0× (Partner Lv.' + pLv + ')'; }
    } else if (ballId === 'luxury_ball') {
      note = '1.0× (+Friendship)';
    } else if (ballId === 'heal_ball') {
      note = '1.0× (Full Heal)';
    }

    // Slightly tighter base catch curve so Great, Ultra, specialized Poké Balls, Berries & Combat weakening genuinely matter!
    const base=Math.max(0.045,Math.min(.74,sp.catchRate/260*.78));
    const baseRatio=c.firstCatch?base:routeRegulars.has(sp.id)?base*.9:
      Math.min(base,(sp.stage>1||['rare','ultra_rare','uncommon'].includes(sp.rarityTier))?.135+base*.08:.19+base*.2);


    const levelPenalty = Math.max(0.60, 1 - encounter.level * 0.0075);
    const berryMult = berry && berry.mult ? berry.mult : 1.0;
    const combo = getCatchComboBonus(c.catchCombo, sp.id);
    const combatBonus = (PokeEco.Combat && PokeEco.Combat.computeWildCatchBonus)
      ? PokeEco.Combat.computeWildCatchBonus(encounter)
      : { mult: 1.0, notes: [] };
    const pityBonus = Math.max(0, Math.min(0.50, ((c.pityPct || 0) / 100)));
    const rawChance = (baseRatio * mult * berryMult * combo.catchMult * combatBonus.mult * levelPenalty * (1+Math.min(8,c.badges||0)*.018)) + pityBonus;
    const chance = Math.max(0.04, Math.min(0.96, rawChance));
    const finalNote = combatBonus.notes.length ? (note + ' · ' + combatBonus.notes.join(', ')) : note;

    return { chance: chance, mult: mult, note: finalNote, pityPct: c.pityPct || 0, comboMult: combo.catchMult, combatMult: combatBonus.mult };
  }

  function computeCatchChance(encounter, ballId, berryId, ctx) {
    return computeCatchBallInfo(encounter, ballId, berryId, ctx).chance;
  }

  // Lock the reward at check-in so a stay works even with the game closed.
  function caretakerXp(level) {
    return level >= 100 ? 0 : 500 + Math.floor(xpForNextLevel(level) / 4);
  }

  function applyCaretakerTraining(stay) {
    const mon = stay.mon;
    if (stay.gainLevels) {
      mon.level = Math.min(100,mon.level+stay.gainLevels);
      return 0;
    }
    // Honor any larger reward already earned under the old walking rules.
    const xp = stay.trainingXp ?? Math.max(caretakerXp(mon.level), Math.floor((stay.walkedMeters || 0) / 0.8));
    mon.xp = (mon.xp || 0) + xp;
    while (mon.level < 100 && mon.xp >= xpForNextLevel(mon.level)) {
      mon.xp -= xpForNextLevel(mon.level++);
    }
    if (mon.level >= 100) mon.xp=0;
    return xp;
  }

  function xpForNextLevel(level) {
    return 2 * (3 * level * level + 3 * level + 1);
  }

  const partnerTreats=['razz_berry','nanab_berry','pinap_berry','poffin','aim_berry','silver_berry','golden_berry'];
  function feedPartner(save,mon,id,daily){
    if(!save.friendshipIntroduced || !partnerTreats.includes(id) ||
      !(save.bag[id]>0) || mon.uid!==(save.partnerUid||save.party[0]?.uid))return false;
    const poffin=id==='poffin';
    const key=poffin?'partnerPoffins':'partnerBerries';
    const used=daily[key]??(poffin?0:daily.partnerTreatsUsed||0);
    if(used>=3 || !gainFriendship(save,mon,Math.round((poffin?4:1)*(mon.heldItem==='soothe_bell'?1.3:1))))return false;
    save.bag[id]--;
    daily[key]=used+1;
    return true;
  }
  function friendshipEligible(save){
    return save.friendshipIntroduced || !save.opening || save.opening.field>=save.opening.careAt;
  }
  function bondStage(mon){
    const v=mon.friendship??70;
    return v<50?'Distant':v<100?'Familiar':v<140?'Friendly':v<200?'Close':v<255?'Devoted':'Best friends';
  }
  function startBond(save){
    const first=save.bondIntro;
    if(!first || save.opening.bondStarted)return;
    save.opening.bondStarted=true;
    const mon=[...save.party,...save.box].find(m=>m.uid===first.uid);
    gainFriendship(save,mon,first.points);
    first.points=0;
  }
  function gainFriendship(save,mon,points){
    if(!mon || points<=0 || mon.friendship>=255)return false;
    const partner=mon.uid===(save?.partnerUid||save?.party?.[0]?.uid);
    if(save?.friendshipIntroduced===false && !save.opening?.bondStarted){
      if(partner && friendshipEligible(save))
        save.bondIntro ??= {uid:mon.uid,points,at:save.opening?.field};
      return false;
    }
    mon.friendship=Math.min(255,(mon.friendship??70)+points);
    if(partner && save?.friendshipIntroduced)save.bondHeart=mon.uid;
    return true;
  }
  function introduceFriendship(save,name){
    if(save.friendshipIntroduced)return false;
    save.friendshipIntroduced=true;
    (save.contacts??={}).caretaker=name;
    const first=save.bondIntro;
    delete save.bondIntro;
    if(first)gainFriendship(save,[...save.party,...(save.box||[])].find(m=>m.uid===first.uid),first.points);
    return true;
  }
  function awardSharedCatchXp(party, encounter, berryId, opts) {
    const o = opts || {};
    const partnerUid = o.partnerUid || (party[0] && party[0].uid) || null;
    const berry = berryId ? PokeEco.Data.ITEMS[berryId] : null;
    // Scaled-down Pokémon GO-style Catch XP Bonuses (rewards skilled catches without rushing level-ups!)
    const bonusList = [];
    const lv = encounter.level || 5;
    let rawXp = 14 + Math.round(Math.min(lv,40)*0.45 + Math.max(0,lv-40)*1.5);
    if (o.isNew) { rawXp += 28; bonusList.push('New Species +28'); }
    if (o.firstThrow) { rawXp += 6; bonusList.push('First Throw +6'); }
    const gStr = String(o.throwGrade || '');
    if (gStr.indexOf('EXCELLENT') !== -1) { rawXp += 16; bonusList.push('Excellent +16'); }
    else if (gStr.indexOf('GREAT') !== -1) { rawXp += 10; bonusList.push('Great +10'); }
    else if (gStr.indexOf('NICE') !== -1) { rawXp += 5; bonusList.push('Nice +5'); }
    if (encounter.size && encounter.size.isUltraRare) { rawXp += 10; bonusList.push(encounter.size.code + ' +10'); }
    if (encounter.weatherBoost) { rawXp += 5; bonusList.push('Weather +5'); }

    const combo = getCatchComboBonus(o.catchCombo, encounter.speciesId);
    const berryMult = berry && berry.xpMult ? Math.min(1.5, berry.xpMult) : 1.0;
    const comboSoft = combo.xpMult > 1 ? (1 + (combo.xpMult - 1) * 0.45) : 1.0;
    const earned = Math.max(8, Math.round(rawXp * berryMult * comboSoft));
    const baseGained = Math.round(earned * 1.35);

    const events = [], awards = [];
    const members=party.filter(m=>m.level<100 && m.hp!==0);
    const share=o.save?.battleExpShare!==false;
    const lead=members.find(m=>m.uid===partnerUid)||members[0];
    party.forEach(function (mon) {
      const isPartner = mon.uid === partnerUid;
      // Global Friendship Rule: catch Friendship goes STRICTLY to the Following Partner (never full party outside Café Mode!)
      // Paced so full Friendship (255 friendship) takes at least ~1 week of active play!
      if (isPartner) {
        let friendGain = mon.caughtBall === 'luxury_ball' ? 2 : 1;
        if (mon.heldItem === 'soothe_bell') friendGain = Math.round(friendGain * 1.5);
        gainFriendship(o.save,mon,friendGain);
      }
      if(!members.includes(mon)||(!share&&mon!==lead))return;
      let monXp=Math.max(1,Math.round(baseGained/(share?Math.sqrt(members.length):1)));
      if (mon.heldItem === 'lucky_egg') monXp = Math.round(monXp * 1.5);
      mon.xp = (mon.xp || 0) + monXp;
      awards.push({ name:mon.nickname || PokeEco.Data.SPECIES_BY_ID[mon.speciesId].name, xp:monXp });

      let leveled = false;
      while (mon.level < 100 && mon.xp >= xpForNextLevel(mon.level)) {
        mon.xp -= xpForNextLevel(mon.level);
        mon.level += 1;
        leveled = true;
        events.push({
          type: 'levelup',
          uid: mon.uid,
          name: mon.nickname || PokeEco.Data.SPECIES_BY_ID[mon.speciesId].name,
          level: mon.level
        });
      }
      if (leveled) {
        const effSp = getEffectiveStatsSpecies(mon);
        normalizeEvoRules(effSp).forEach(function (rule) {
          if (rule.level && mon.level >= rule.level) {
            const nextSp = PokeEco.Data.SPECIES_BY_ID[rule.to];
            if (nextSp) {
              events.push({
                type: 'evo_ready',
                uid: mon.uid,
                isPartner: isPartner,
                name: mon.nickname || PokeEco.Data.SPECIES_BY_ID[mon.speciesId].name,
                toId: nextSp.id,
                toName: nextSp.name
              });
            }
          }
        });
      }
    });

    return { gained: baseGained, events, bonusList, awards };
  }

  // --- Partner-Only Friendship-Unlocked Field Abilities (MOs) ---
  // MOs don't occupy battle slots: your active Partner unlocks its natural field abilities by walking & bonding with you!
  const PARTNER_MO_FRIENDSHIP = {
    cut: 80,

    flash: 85,
    headbutt: 95,
    dig: 100,
    rock_smash: 115
  };

  function getPartnerMoStatus(partner, moveId) {
    const req = PARTNER_MO_FRIENDSHIP[moveId] || 90;
    if (!partner) {
      return { canLearn: false, unlocked: false, friendship: 0, required: req, reason: 'No active Partner set.' };
    }
    const sp = PokeEco.Data.SPECIES_BY_ID[partner.speciesId];
    const pName = partner.nickname || (sp ? sp.name : 'Your Partner');
    let canLearn = false;
    if (moveId === 'dig') {
      canLearn = !!(sp && hasTrait(sp, 'dig_capable'));
    } else {
      const list = (PokeEco.Data.FIELD_MOVE_LEARNERS && PokeEco.Data.FIELD_MOVE_LEARNERS[moveId]) || [];
      canLearn = list.indexOf(partner.speciesId) !== -1;
    }
    const friend = typeof partner.friendship === 'number' ? partner.friendship : 70;
    if (!canLearn) {
      return {
        canLearn: false,
        unlocked: false,
        friendship: friend,
        required: req,
        reason:'Nobody in your party can use '+moveId.replace('_',' ')+'.'
      };
    }
    const charges = friend>=200?3:friend>=req?2:1;
    return {canLearn:true,unlocked:true,friendship:friend,charges,required:0,reason:''};
  }

  function getMaxDailyDigs(party) {
    return 3;
  }

  function getFieldMoveStatus(party, moveId) {
    const list = (PokeEco.Data.FIELD_MOVE_LEARNERS && PokeEco.Data.FIELD_MOVE_LEARNERS[moveId]) || [];
    const learners = (party || []).filter(function (m) {
      return list.indexOf(m.speciesId) !== -1;
    });
    const maxUses = learners.length > 0 ? 3 : 0;
    return {
      learners: learners,
      learnerCount: learners.length,
      canUse: learners.length > 0,
      maxUses: maxUses
    };
  }

  // Balanced Field Move Loot Tables: rarely give modest cash (~10-12%), mostly items/treasures or wild encounters! (Zero XP!)
  // Only choose the contents of an existing rare roll here. The odds of
  // meeting a Pokémon, finding treasure or using up a bait stay independent.
  function mineralPool(env={},dig=false) {
    const biome=env?.biome;
    if(env?.osmTags?.includes('power')||biome==='industrial')
      return dig?['up_grade','linking_cord','metal_coat']:['thunder_stone','metal_coat'];
    if(biome==='volcanic'||biome==='desert')return ['fire_stone','sun_stone'];
    if(biome==='cave'||biome==='mountain')return ['moon_stone','kings_rock','metal_coat'];
    if(env?.nearWater||env?.onWater||WATER_BIOMES[biome])return ['water_stone','kings_rock'];
    if(dig && ['park','forest','grassland'].includes(biome))return ['leaf_stone','sun_stone'];
    return dig?['sun_stone','moon_stone','metal_coat','kings_rock']:['fire_stone','thunder_stone','moon_stone','kings_rock'];
  }
  function fieldFossil(save,roll){
    if(roll>=.03||!save?.fieldJobHistory?.fossil_maniac?.some(j=>j.id==="fossil_maniac_20"))return;
    const pool=PokeEco.Data.FOSSILS,item=pool[Math.floor(Math.random()*pool.length)];
    return {type:"item",item,qty:1,coins:0,text:"Unearthed a "+item.name+"!"};
  }
  function rollDigOutcome(env, tableResult,save) {
    const biome = (env && env.biome) || 'park';
    const roll = Math.random();

    const specimen=fieldFossil(save,roll);if(specimen)return specimen;
    if (roll < 0.12) {
      const coins = 20 + Math.floor(Math.random() * 5) * 10; // ₽20–₽60 rare coin find
      return { type: 'coins', coins: coins, text: 'Dug up ₽' + coins + ' buried in the soil!' };
    }
    if (roll < 0.60) {
      if (Math.random() < 0.55) {
        const matching = PokeEco.Data.TREASURES.filter(function (t) {
          if(t.hiddenFind)return false;
          if (biome === 'freshwater' || biome === 'saltwater') return t.biomes.indexOf('water') !== -1 || t.biomes.indexOf('beach') !== -1;
          return t.biomes.indexOf(biome) !== -1;
        });
        const pool = matching.length ? matching : PokeEco.Data.TREASURES.filter(t=>!t.hiddenFind);
        const treasure = pool[Math.floor(Math.random() * pool.length)];
        return { type: 'treasure', coins: 0, treasure: treasure, text: 'Unearthed a ' + treasure.name + '!' };
      }
      const rareStone = Math.random() < 0.12;
      const itemPool = rareStone
        ? mineralPool(env,true)
        : ['poke_ball', 'great_ball', 'dusk_ball', 'net_ball', 'razz_berry', 'pinap_berry'];
      const itemId = foundItemId(itemPool[Math.floor(Math.random() * itemPool.length)]);
      return { type: 'item', coins: 0, item: PokeEco.Data.ITEMS[itemId], qty: 1, text: 'Unearthed 1× ' + PokeEco.Data.ITEMS[itemId].name + '!' };
    }
    const speciesId = fieldPick(env,[[50,15],[27,14],[74,14],[46,12],[95,7],[104,8],
      [206,5],[220,env.tempC<10 ? 18:3],[231,7],[246,1],[328,biome==='desert'?18:4],[343,4],[290,6]],'dig');
    return { type: 'encounter', coins: 0, encounter: createSpecialEncounter(speciesId, env, 'Unearthed via Dig!','dig') };
  }

  // --- Special Field Moves Engine (Headbutt, Cut, Rock Smash, Fishing Rods, Ground Item Balls, Itemfinder, Sweet Scent) ---
  // Resolve the same badge fallback before drawing, so egg-only, paused
  // or otherwise illegal targets never take a share of a field move roll.
  function fieldPick(env,entries,source) {
    const pool=entries.filter(([id])=>{
      const sp=PokeEco.Data.SPECIES_BY_ID[fieldSpecies(id,env)];
      return sp && eligibleWild(sp,env) && !sp.evolutionOnly &&
        !hasTrait(sp,'fossil_revival_only') && !PokeEco.FieldRules.blockedInWild(sp.id,source);
    });
    return weighted(pool,([id,w])=>w*progressionWeight(PokeEco.Data.SPECIES_BY_ID[fieldSpecies(id,env)],env,1))?.[0];
  }
  function fieldSpecies(speciesId,env) {
    while(incoming.has(speciesId)&&!eligibleWild(PokeEco.Data.SPECIES_BY_ID[speciesId],env))speciesId=incoming.get(speciesId).parent.id;
    return speciesId;
  }
  function createSpecialEncounter(speciesId,env,reasonText,source) {
    const skyDragon=source==='sky'&&speciesId===149&&env?.badges>=8;
    const sp = PokeEco.Data.SPECIES_BY_ID[skyDragon?149:fieldSpecies(speciesId,env)];
    if (!sp) return null;
    const fakeTable = {
      totalWeight: 1,
      rows: [{
        species: sp,
        weight: 1,
        percent: 100,
        weatherBoost: hasBoostedType(sp, env && env.weather),
        reasons: [reasonText || 'Special Field Move Encounter']
      }]
    };
    const enc=createEncounterFromTable(fakeTable,env,null,false,undefined,source);
    if(enc&&['dig','paint'].includes(source))enc.fieldSource=source;
    return enc;
  }

  function pickWeightedId(entries) {
    let total = 0;
    for (let i = 0; i < entries.length; i++) total += entries[i][1];
    let r = Math.random() * total;
    for (let i = 0; i < entries.length; i++) {
      r -= entries[i][1];
      if (r <= 0) return entries[i][0];
    }
    return entries[0][0];
  }

  function rollHeadbuttOutcome(env) {
    const roll = Math.random();
    if (roll < 0.10) {
      const coins = 15 + Math.floor(Math.random() * 4) * 10;
      return { type: 'coins', coins: coins, text: 'Shook the tree and found ₽' + coins + '!' };
    }
    if (roll < 0.48) {
      const berryId = Math.random() < 0.65 ? 'razz_berry' : 'pinap_berry';
      return { type: 'item', item: PokeEco.Data.ITEMS[berryId], qty: 1, text: 'Shook the tree — found 1× ' + PokeEco.Data.ITEMS[berryId].name + '!' };
    }
    const pool = [
      [10, 18], [13, 18], [16, 16], [21, 14], [11, 8], [14, 8],
      [23, 10], [56, 10], [69, 10], [102, 12], [25, 8], [123, 3], [127, 3], [163,env.time==='night'?15:3], [165,6], [167,6], [190,5],
      [204,env.windGustKmh>=35?16:7], [214,env.tempC>20?5:2], [265,8], [273,7], [287,3]
    ];
    const sid = treePick('headbutt',env,pool);
    const encounter=createSpecialEncounter(sid,env,'Dropped from Headbutt Tree!');
    if(!encounter)return {type:'nothing'};
    if(treeSleep(encounter.species,env)){
      encounter.treeAsleep=true;
      encounter.wildBehavior='sleeping';
    }
    return {type:'encounter',encounter};
  }

  function rollCutOutcome(env) {
    const roll = Math.random();
    if (roll < 0.10) {
      const coins = 15 + Math.floor(Math.random() * 4) * 10;
      return { type: 'coins', coins: coins, text: 'Cleared the thorny bush and found ₽' + coins + '!' };
    }
    if (roll < 0.50) {
      const rareLeaf = Math.random() < 0.10;
      const itemId = rareLeaf ? 'leaf_stone' : (Math.random() < 0.6 ? 'razz_berry' : 'pinap_berry');
      return {
        type: 'item',
        item: PokeEco.Data.ITEMS[itemId],
        qty: 1,
        coins: 0,
        text: 'Found 1× ' + PokeEco.Data.ITEMS[itemId].name + '!'
      };
    }
    const pool = [
      [43, 18], [69, 18], [10, 14], [13, 14], [46, 12], [102, 10],
      [114, 7], [1, 5], [123, 4], [127, 4], [185,env.weather==='rain'?12:5], [191,9], [265,10], [273,7], [285,7]
    ];
    const sid = treePick('cut',env,pool);
    return { type: 'encounter', encounter: createSpecialEncounter(sid, env, 'Flushed out by Cut!') };
  }

  function rollRockSmashOutcome(env,save) {
    const roll = Math.random();
    const specimen=fieldFossil(save,roll);if(specimen)return specimen;
    if (roll < 0.30) {
      const coins = 20 + Math.floor(Math.random() * 5) * 10;
      return { type: 'coins', coins: coins, text: 'Shattered the boulder and found ₽' + coins + '!' };
    }
    if (roll < 0.78) {
      if (Math.random() < 0.22) {
        const stones = mineralPool(env);
        const stId = stones[Math.floor(Math.random() * stones.length)];
        return { type: 'item', item: PokeEco.Data.ITEMS[stId], qty: 1, coins: 0, text: 'Found 1× ' + PokeEco.Data.ITEMS[stId].name + '!' };
      }
      const rockTreasures = PokeEco.Data.TREASURES.filter(function (t) {
        return t.id === 'mineral' || t.id === 'stardust' || t.id === 'nugget' || t.id === 'seashell';
      });
      const tr = rockTreasures[Math.floor(Math.random() * rockTreasures.length)];
      return { type: 'treasure', treasure: tr, coins: 0, text: 'Found ' + tr.name + '!' };
    }
    const nearW = env && (env.nearWater || env.biome === 'beach' || env.biome === 'saltwater');
    const pool = nearW
      ? [[98, 28], [74, 20], [27, 10], [95, 7], [66, 8], [99, 4]]
      : [[74, 30], [27, 16], [50, 14], [66, 12], [104, 10], [95, 8], [111, 7], [75, 4]];
    pool.push([206,6],[213,7],[218,5],[246,1],[299,5],[302,3],[304,6],[324,3],[374,1]);
    const sid = fieldPick(env,pool);
    return { type: 'encounter', encounter: createSpecialEncounter(sid, env, 'Startled by Rock Smash!') };
  }

  // --- Aggressive Wake-Up Check (Species Temperament + Aggressive Natures) ---
  const AGGRESSIVE_WAKE_SPECIES = {
    5: 1, 6: 1, 15: 1, 21: 1, 22: 1, 24: 1, 30: 1, 31: 1, 33: 1, 34: 1,
    56: 1, 57: 1, 58: 1, 59: 1, 67: 1, 68: 1, 95: 1, 106: 1, 107: 1,
    111: 1, 112: 1, 123: 1, 125: 1, 126: 1, 127: 1, 128: 1, 130: 1
  };
  const AGGRESSIVE_NATURES = {
    Adamant: 1, Brave: 1, Naughty: 1, Lonely: 1, Rash: 1, Hasty: 1, Impish: 1
  };

  function isAggressiveNature(natureName) {
    return !!(natureName && AGGRESSIVE_NATURES[natureName]);
  }

  function shouldWakeUpAggressive(species, natureName, provokedByFlash) {
    if (!species) return false;
    const isAggSp = !!AGGRESSIVE_WAKE_SPECIES[species.id];
    const isAggNat = isAggressiveNature(natureName);
    let chance = provokedByFlash ? 0.14 : 0.08;
    if (isAggSp) chance += provokedByFlash ? 0.56 : 0.44;
    if (isAggNat) chance += provokedByFlash ? 0.24 : 0.18;
    return Math.random() < Math.min(0.92, chance);
  }

  // --- Biome-Specific Sustained Stillness Encounters (with Gentle Cross-Biome Fallback) ---
  function rollStillnessEncounter(env) {
    const e = env || {};
    const biome = e.biome || 'grassland';
    const onWater = !!e.onWater || biome === 'saltwater' || biome === 'freshwater' || biome === 'water';
    const nearWater = onWater || !!e.nearWater || biome === 'beach' || biome === 'wetland';
    const isNight = e.timeOfDay === 'night';

    // Strict water-only pool when physically on open water
    if (onWater) {
      const waterPool = [[147, 1.25], [79, 22], [54, 18], [131, 10], [120, 14], [116, 12], [55, 8], [148, eligibleWild(PokeEco.Data.SPECIES_BY_ID[148],e)?4:0]];
      const sid = pickWeightedId(waterPool.filter(([id])=>id!==131||laprasFriday(e)));
      return createSpecialEncounter(sid, e, 'Emerged during Sustained Stillness on the water!');
    }

    // Biome-specific stillness pools (much higher chance in native biomes!)
    const biomePools = {
      park:      [[133, 24], [63, 22], [113, 12], [143, 8], [1, 12], [39, 14], [123, 8], [127, 8], [25, 10]],
      forest:    [[123, 18], [127, 18], [1, 16], [133, 14], [63, 14], [25, 14], [48, 12], [114, 10], [143, 6]],
      rainforest:[[123, 20], [127, 18], [1, 18], [114, 14], [48, 12], [102, 14], [25, 10], [143, 6]],
      grassland: [[133, 24], [63, 20], [113, 14], [143, 10], [39, 14], [77, 12], [128, 10], [115, 8]],
      farmland:  [[133, 22], [128, 16], [77, 16], [113, 14], [143, 12], [63, 12], [83, 12]],
      beach:     [[79, 24], [54, 20], [147, 1.25], [120, 16], [131, 8], [102, 14], [133, 8]],
      wetland:   [[79, 22], [54, 20], [147, 1.25], [114, 14], [108, 12], [143, 8], [48, 12]],
      urban:     [[63, 26], [133, 22], [52, 18], [137, 12], [113, 12], [122, 12], [143, 8], [108, 10]],
      city:      [[63, 26], [133, 22], [52, 18], [137, 14], [113, 12], [122, 12], [143, 8]],
      mountain:  [[35, isNight ? 28 : 10], [4, 16], [95, 16], [106, 12], [107, 12], [108, 12], [115, 10], [143, 8], [63, 10]],
      alpine:    [[35, isNight ? 30 : 12], [4, 18], [95, 16], [124, 14], [147, 1.25], [106, 10], [107, 10], [143, 8]],
      desert:    [[27, 22], [104, 22], [115, 16], [4, 14], [77, 14], [113, 10], [133, 10]],
      cave:      [[35, 24], [95, 18], [63, 16], [104, 14], [92, 16], [108, 10], [143, 6]],
      tundra:    [[124, 22], [86, 18], [131, 10], [35, 16], [133, 14], [113, 10], [143, 8]]
    };

    // Gentle cross-biome pool (lower chance, strictly land-safe!)
    const gentleGeneral = [[133, 16], [63, 16], [113, 10], [143, 7], [39, 12], [108, 10], [122, 8]];
    if (nearWater) gentleGeneral.push([79, 14], [54, 12], [147, 1.25]);

    const nativePool = biomePools[biome] || biomePools.grassland;
    // 82% native biome stillness pool, 18% gentle cross-biome visitor
    const chosenPool = Math.random() < 0.82 ? nativePool : gentleGeneral;
    const sid = pickWeightedId(chosenPool.filter(([id])=>id!==131||laprasFriday(e)));
    return createSpecialEncounter(sid, e, 'Curious wild Pokémon approached during Sustained Stillness!');
  }

  function createRevivedFossilPokemon(speciesId, env) {
    const sp = PokeEco.Data.SPECIES_BY_ID[speciesId];
    if (!sp) return null;
    const size = rollSizeVariation(sp.heightDm);
    const nature = rollNature();
    const shiny = Math.floor(Math.random() * SHINY_DENOMINATOR) === 0;
    const lvl = 5;
    const mon = {
      uid: PokeEco.Storage.makeUid(),
      speciesId: sp.id,
      nickname: '',
      level: lvl,
      xp: 0,
      friendship: typeof sp.baseHappiness === 'number' ? sp.baseHappiness : 70,
      shiny: shiny,
      heightMeters: size.actualHeightM,
      baseHeightM: size.baseHeightM,
      sizeMult: size.multiplier,
      sizeDeltaPct: size.deltaPct,
      sizeCode: size.code,
      sizeLabel: size.label,
      isUltraRareSize: size.isUltraRare,
      nature: nature.name,
      natureEffect: nature.effectText || 'Neutral',
      gender: rollGender(sp.genderRate),
      ability: rollAbility(sp),
      caughtBall: 'poke_ball',
      caughtAt: new Date().toLocaleDateString(),
      caughtArea: 'Revived by Fossil Maniac' + (env && env.areaName ? ' (' + env.areaName + ')' : ''),
      caughtBiome: (env && env.biome) || 'urban',
      caughtWeather: (env && env.weatherLabel) || 'Clear',
      note: 'Restored from an ancient fossil by the Fossil Maniac!'
    };
    return mon;
  }

  const deepWater = {
    170:.22,211:.22,223:.22,318:.22,339:.22,341:.22,349:.12,370:.22,
    171:.07,224:.07,319:.07,340:.07,342:.07,366:.07,369:.07
  };

  // Weights are relative to other Pokémon on a successful hook. The best
  // rod is equipped automatically, so upgrades retain every earlier catch.
  function fishingPool(rod, env={}, now=Date.now()) {
    const polar=climateBands(env.lat||0).polar;
    return rawPool(rod,env,now).filter(([id])=>eligibleWild(PokeEco.Data.SPECIES_BY_ID[id],env,now))
      .map(([id,w])=>[id,w*(!Number.isFinite(env.lat)||!['saltwater','beach'].includes(env.biome)?1:
        1+(coldSea.has(id)?1:warmSea.has(id)?-1:0)*(polar-.5)*.5)]);
  }
  function rawPool(rod,env,now){
    const sea = ['saltwater','beach'].includes(env.biome);
    if (rod!=='good_rod' && rod!=='super_rod') {
      return sea ? [[129,72],[72,15],[98,9],[116,4]]
        : [[129,72],[60,12],[118,9],[54,5],[194,2]];
    }
    const good = sea ? [
      [129,10],[72,7],[98,6],[116,9],[90,9],[120,7],[86,4],[170,env.time==='night'?12:6],
      [211,6],[223,9],[222,3],[320,4],[370,8],[226,3],[363,3],[79,2],[73,2]
    ] : [
      [129,10],[60,6],[118,6],[54,4],[194,7],[79,6],[98,4],[183,6],[61,4],[119,3],
      [339,10],[341,9],[318,9],[283,5],[270,5],[195,2],[55,2]
    ];
    if (!sea) {
      const week=Math.floor(now/604800000);
      const eddy=Math.abs(Math.floor((env.lat||0)*250)+Math.floor((env.lon||0)*250)+week)%7===0;
      good.push([349,eddy?6:1]);
    }
    if (rod==='good_rod') return good;
    const deep = sea ? [
      [117,10],[99,9],[121,3],[73,5],[91,3],[130,7],[131,3],[147,5],[148,2],
      [171,11],[224,12],[366,10],[369,env.tempC<15 && env.time==='night'?4:1],[319,7],[80,5]
    ] : [
      [130,11],[119,9],[61,7],[55,7],[80,9],[147,8],[148,2],[131,3],[319,10],
      [340,12],[342,12],[349,4],[184,6],[62,2]
    ];
    return deep.concat(good.map(([id,weight])=>[id,id===129?1:weight*.38]));
  }

  function fishingPattern(rod,accuracy,reduce,rng=Math.random){
    // One float dip for a beginner. A stronger tug can ask for one more tap.
    const tier=rod==='super_rod'?2:rod==='good_rod'?1:0;
    const bonus=Math.round(Math.max(0,Math.min(1,accuracy||0))*350);
    return {double:!reduce&&tier>0&&rng()<(tier===2?.20:.10),
      windowMs:reduce?4200:[3200,2800,2400][tier]+bonus};
  }
  function fishingNibbles(reduced,rng=Math.random){
    const roll=rng();
    if(reduced)return roll<.75?0:1;
    return roll<.50?0:roll<.90?1:2;
  }
  function rollFishingOutcome(rodId, env, accuracy=0) {
    // Non-zero chance to catch nothing — reduced significantly with better Rods!
    const missChance = rodId === 'super_rod' ? 0.07 : (rodId === 'good_rod' ? 0.16 : 0.28);
    if (1-accuracy*.84>.34 && Math.random() < missChance*(1-.75*Math.max(0,Math.min(1,accuracy)))) {
      return { type: 'nothing', text: 'Not even a nibble... Reeled in an empty hook.' };
    }
    // Fishing can occasionally reel up a lost item/treasure (~16%) or a tiny handful of coins (~10%) instead of a Pokémon!
    const fRoll = env.chefBait ? .26+.74*Math.random() : Math.random();
    if (fRoll < 0.06) {
      const coins = 10 + Math.floor(Math.random() * 5) * 5; // ₽10–₽30 rare coin catch
      return { type: 'coins', coins: coins, text: 'Reeled up ₽' + coins + ' from the bottom!' };
    }
    if (fRoll < 0.26) {
      if (Math.random() < 0.45) {
        const seaT = PokeEco.Data.TREASURES_BY_ID.pearl || PokeEco.Data.TREASURES_BY_ID.seashell || PokeEco.Data.TREASURES[0];
        return { type: 'treasure', treasure: seaT, text: 'Fished up a ' + seaT.name + '!' };
      }
      const waterItems = ['dive_ball', 'net_ball', 'lure_ball', 'fishing_lure'];
      const rare = ['saltwater','beach'].includes(env.biome)
        ? ['water_stone','dragon_scale','deep_sea_tooth','deep_sea_scale']
        : ['water_stone','prism_scale','kings_rock','dragon_scale'];
      const loot = Math.random()<.15 ? rare : waterItems;
      const id = foundItemId(loot[Math.floor(Math.random()*loot.length)]);
      return { type: 'item', item: PokeEco.Data.ITEMS[id], qty: 1, text: 'Fished up 1× ' + PokeEco.Data.ITEMS[id].name + '!' };
    }

    const pool = fishingPool(rodId,env).filter(([id])=>id!==369||!env.lockRelicanth);
    const sid = pickWeightedId(pool);
    const rodName = PokeEco.Data.ITEMS[rodId] ? PokeEco.Data.ITEMS[rodId].name : 'Old Rod';
    return { type: 'encounter', encounter: createSpecialEncounter(sid, env, 'Hooked with ' + rodName + '!') };
  }

  // Only random finds use this rule. Fixed rewards, shops and unrelated loot keep their odds.
  function foundItemId(id,random=Math.random) {
    return id!=='poke_ball' && PokeEco.Data.POKE_BALL_IDS.includes(id) && random()<.75 ? 'poke_ball' : id;
  }

  function rollGroundItemBall(save, offshore=false, env) {
    const loot=rollGroundContents(save,offshore,env);
    if(loot.kind==='item')loot.item=PokeEco.Data.ITEMS[foundItemId(loot.item.id)];
    return loot;
  }

  function rollGroundContents(save, offshore=false, env) {
    const tierRoll = Math.random();
    if(!offshore && tierRoll>=.399 && tierRoll<.4)return {kind:'item',item:PokeEco.Data.ITEMS.rare_candy,qty:1};
    // Keep the existing rare tail. Replace some common offshore pickups
    // with supplies that help on the water, even before the first rod.
    if(offshore && tierRoll<.94) {
      if(tierRoll<.20) return {kind:'item',item:PokeEco.Data.ITEMS.poke_ball,qty:1};
      if(tierRoll<.40) return {kind:'item',item:PokeEco.Data.ITEMS[save?.battleKit?'potion':'poke_ball'],qty:1};
      if(tierRoll<.55) return {kind:'coins',coins:20+10*Math.floor(Math.random()*7)};
      const lure=PokeEco.Progression.canBuy(save,'fishing_lure');
      const id=tierRoll<.75 ? (lure?'fishing_lure':'poke_ball') :
        tierRoll<.85 ? (Math.random()<.5?'razz_berry':'pinap_berry') :
        tierRoll<.89 ? (PokeEco.Progression.canBuy(save,'great_ball')?'great_ball':'poke_ball') : tierRoll<.93 ? 'net_ball' : 'dive_ball';
      return {kind:'item',item:PokeEco.Data.ITEMS[id],qty:1};
    }
    if (tierRoll < 0.40) {
      return { kind: 'item', item: PokeEco.Data.ITEMS.poke_ball, qty: Math.random() < (save?.bag?.poke_ball>10 ? .90 : .50) ? 1 : 2 };
    }
    if (tierRoll < 0.60) {
      return { kind: 'item', item: PokeEco.Data.ITEMS[save?.battleKit?'potion':'poke_ball'], qty: 1 };
    }
    if (tierRoll < 0.80) {
      return { kind: 'coins', coins: 20 + Math.floor(Math.random() * 7) * 10 };
    }
    if (tierRoll < 0.94) {
      const sub = Math.random();
      if (sub < 0.34) {
        const berryId = Math.random() < 0.6 ? 'razz_berry' : 'pinap_berry';
        return { kind: 'item', item: PokeEco.Data.ITEMS[berryId], qty: 1 + Math.floor(Math.random() * 2) };
      }
      if (sub < 0.62) {
        return { kind: 'item', item: PokeEco.Data.ITEMS[PokeEco.Progression.canBuy(save,'great_ball')?'great_ball':'poke_ball'], qty: 1 };
      }
      if (sub < 0.80 && PokeEco.Progression.canBuy(save,'fishing_lure')) return { kind: 'item', item: PokeEco.Data.ITEMS.fishing_lure, qty: 1 };
      if (sub < 0.92 || !PokeEco.Progression.canBuy(save,'honey_lure')) return { kind: 'item', item: PokeEco.Data.ITEMS.repel, qty: 1 };
      return { kind: 'item', item: PokeEco.Data.ITEMS.honey_lure, qty: 1 };
    }

    // Keep the two rare material slots at 1/400 and 1/800.
    if (tierRoll < 0.9425) return { kind: 'item', item: offshore ? PokeEco.Data.ITEMS.prism_scale : PokeEco.Data.ITEMS.linking_cord, qty: 1 };
    if (tierRoll < 0.94375) {
      const stones = offshore ? ['water_stone','dragon_scale'] : mineralPool(env,true);
      const id = stones[Math.floor(Math.random() * stones.length)];
      return { kind: 'item', item: PokeEco.Data.ITEMS[id], qty: 1 };
    }
    if (tierRoll < 0.955) return { kind: 'item', item: PokeEco.Data.ITEMS[save?.battleKit?'potion':'poke_ball'], qty: 1 };
    const specialBallPool = [
      'ultra_ball', 'ultra_ball', 'quick_ball', 'dusk_ball', 'dive_ball',
      'net_ball', 'nest_ball', 'timer_ball', 'repeat_ball', 'luxury_ball'
    ];
    const bid = specialBallPool[Math.floor(Math.random() * specialBallPool.length)];
    return { kind: 'item', item: PokeEco.Data.ITEMS[bid], qty: 1 };
  }

  // Deterministic 150m-cell Itemfinder Hidden Item generator (same spot in real-world coords!)
  function getHiddenItemForCell(lat, lon) {
    const latStep = 0.00135; // ~150m
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const lonStep = 0.00135 / cosLat;
    const gx = Math.floor(lat / latStep);
    const gy = Math.floor(lon / lonStep);
    const cellId = gx + ':' + gy;

    // Simple deterministic hash from cell coordinates + current week so hidden items refresh weekly!
    const week = Math.floor(Date.now() / (7 * 86400000));
    const seed = 'if_' + cellId + '_' + week;
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const u1 = ((h >>> 0) % 1000) / 1000;
    const h2 = Math.imul(h ^ 0x9e3779b9, 2246822519);
    const u2 = ((h2 >>> 0) % 1000) / 1000;
    const h3 = Math.imul(h2 ^ 0x85ebca6b, 3266489917);
    const u3 = ((h3 >>> 0) % 1000) / 1000;

    // Place hidden item inside the middle 70% of the 150m cell
    const itemLat = (gx + 0.15 + u1 * 0.70) * latStep;
    const itemLon = (gy + 0.15 + u2 * 0.70) * lonStep;

    let reward;
    if (u3 < 0.16) {
      const stones = ['moon_stone','metal_coat','kings_rock','up_grade','linking_cord'];
      const st = stones[Math.floor((u3 / 0.16) * stones.length) % stones.length];
      reward = { kind: 'item', item: PokeEco.Data.ITEMS[st], qty: 1 };
    } else if (u3 < 0.45) {
      const pool=PokeEco.Data.TREASURES.filter(t=>!t.hiddenFind);
      const tr = pool[Math.floor(((u3 - 0.16) / 0.29) * pool.length) % pool.length];
      reward = { kind: 'treasure', treasure: tr, coins: 200 };
    } else {
      const balls = ['ultra_ball', 'quick_ball', 'heavy_ball', 'moon_ball', 'lure_ball', 'fast_ball', 'luxury_ball', 'great_ball'];
      // Reuse the fractional part of the slot so a weekly find stays deterministic.
      const slot = ((u3 - 0.45) / 0.55) * balls.length;
      const b = foundItemId(balls[Math.floor(slot) % balls.length], () => slot % 1);
      reward = { kind: 'item', item: PokeEco.Data.ITEMS[b], qty: 2 };
    }

    return {
      cellKey: cellId + '@' + week,
      lat: itemLat,
      lon: itemLon,
      reward: reward
    };
  }

  const habitatNames = {
    park:'parks and gardens', forest:'woodlands', freshwater:'ponds and rivers',
    saltwater:'coastal waters', beach:'sandy beaches', city:'towns and cities',
    grassland:'open grassland', mountain:'mountain trails', cave:'caves and cliffs',
    wetland:'marshes', desert:'dry sandy ground', glacier:'snowfields',
    volcanic:'volcanic ground', farmland:'farms', industrial:'industrial areas'
  };
  const placeNames = {
    garden:'gardens', orchard:'orchards', fire_station:'fire stations', hot_spring:'hot springs',
    viewpoint:'lookouts', aerodrome:'airfields', fountain:'fountains', pier:'piers',
    swimming_pool:'swimming pools', pond_river:'ponds and riverbanks', tree:'large trees',
    school:'schools', hedge_row:'hedges', railway_station:'train stations', place_of_worship:'temples and churches',
    post_office:'post offices', restaurant:'restaurants', zoo:'zoos', dog_park:'dog parks', playground:'playgrounds',
    power:'power lines', vending_machine:'vending machines', electronics:'electronics shops', pet_vet:'vets and pet shops',
    quarry:'quarries', cinema:'cinemas', police:'police stations', tunnel:'tunnel entrances', cave_entrance:'cave mouths',
    cafe:'cafés', recycling:'recycling centres', pitch:'playing fields', golf_stadium:'sports grounds',
    library:'libraries', university:'universities', bench:'benches', clock:'public clocks', ruins:'ruins',
    aquarium:'aquariums', lighthouse:'lighthouses', industrial:'factories', cemetery:'cemeteries',
    hospital:'hospitals', waterfall:'waterfalls', museum:'museums', bridge:'bridges'
  };
  const weatherNames = {
    clear:'sunshine', rain:'rain', partly_cloudy:'broken cloud', cloudy:'overcast skies',
    windy:'windy weather', snow:'snow', fog:'fog'
  };

  function listClues(items) {
    return items.length < 2 ? items.join('') : items.slice(0,-1).join(', ') + ' or ' + items.at(-1);
  }

  // Build both the field guide and Oak's answer from the current species record.
  const shy=sp=>sp.behavior==='shy'||[163,194,280,287].includes(sp.id);
  const runner=sp=>sp.behavior==='runner'||[162,190,264,309].includes(sp.id);
  const lightType=sp=>sp.types.some(t=>['Bug','Electric','Fairy'].includes(t));
  const flashVisitors=new Set([12,25,35,43,46,48,49,63,81,92,100,120]);
  // Pair evidence from an actual roll with in-world advice. Never show internal weights.
  const studyNotes=[
    ['Halloween','Ghost Pokémon have been much more active around Halloween.'],
    ['Valentine’s Day','Its little heart seems set on visiting around Valentine’s Day!'],
    ['Solar eclipse window','Watch for it in the days around the solar eclipse.'],
    ['Lunar eclipse window','Keep an eye out on the nights around the lunar eclipse.'],
    ['New Moon Ghost','Ghost Pokémon like these dark nights around the new moon.'],
    ['Full Moon','It’s particularly active around a full moon.'],
    ['Dawn chorus','Listen at first light. You may hear it before you see it.'],
    ['After rain','Now that the rain has passed, I’d look for it while the ground is still wet.'],
    ['Changing weather','The weather just changed. This is a fine time to look for it!'],
    ['High Pollen','There’s plenty of pollen in the air to draw it out.'],
    ['High Dust','A little dust in the air seems to suit it.'],
    ['Heavy Downpour','Heavy rain like this often brings it out.'],
    ['High Humidity','It’s particularly fond of damp air.'],
    ['Wind Gust Surge','It takes advantage of strong gusts like these.'],
    ['High UV Basker','I often spot it basking in strong sunlight.'],
    ['Low UV Shade','It prefers a little shade.'],
    ['Fire activity','The warmer it gets, the more often I see it.'],
    ['Cold Snap','This cold spell gives you a better chance of seeing it.'],
    ['Snow on Ground','Look for tracks in the snow. It likes this weather.'],
    ['Uncharted 100m','Try exploring a stretch of ground you haven’t visited yet.'],
    ['Power infrastructure','The electrical equipment nearby draws Electric Pokémon.'],
    ['Botanical garden','Try a botanical garden when the flowers are out.'],['Quarry','Look around rocky ground near a quarry.'],['Station','It likes the bustle near stations.'],['Library','Quiet libraries suit it well.'],['Working harbor','Look near waterfront factories.'],['Quiet sanctuary','It often rests near temples and churches.'],['Safari visitors','Try looking near a zoo.'],
    ['Quiet cemetery','Ghost Pokémon often gather in quiet cemeteries like this one.'],
    ['Monsoon rains','These long rains have brought it out of hiding.'],
    ['High water','Watch the edges of the water while it’s high.'],
    ['Blowing dust','It’s especially active when the wind stirs up dust.'],
    ['Coastal fog','It comes closer to shore in this mist.'],
    ['Damp Soil','It’s easier to spot when the soil is damp like this.'],
    ['Passing seasonal','It’s passing through during the seasonal migration. This is well outside its usual haunts!'],
    ['Deep water','I’d try a fishing rod here. It spends much of its time below the surface.'],
    ['Badge progression','As you earn more Badges you may see it more often.']
  ];
  function fieldClues(sp,row,env,save){
    const clues=[],why=row?.reasons||[];
    if(sp.id===351&&save?.castformUntil>Date.now())clues.push('Our survey turned up fresh sightings! This is a good time to look on land.');
    const event=phenomena[env.fieldEvent?.kind];
    if(event&&why.some(r=>r.startsWith(event.name)))clues.push('There’s unusual activity nearby. Check '+event.name+' on your Radar while it lasts.');
    for(const [reason,note] of studyNotes)if(why.some(r=>r.startsWith(reason)&&(!reason.startsWith('Badge')||r.includes('×0.'))))clues.push(note);
    if(sp.id===147)clues.unshift('If you’re out on open water, try staying still for a minute or two. Dratini sometimes surfaces nearby.');
    if(shy(sp)&&sp.id!==147&&sp.id!==63)clues.push('Try standing quietly for a while. A nearby bench makes a fine lookout.');
    if(runner(sp))clues.push('It likes to keep pace with Trainers on the move. Try a brisk walk.');
    if(flashVisitors.has(sp.id)||lightType(sp))clues.push('The light from Flash draws it closer at night or in fog.');
    if(sp.id===143)clues.push('Look for a sleeping Snorlax by a bridge. You’ll need the Poké Flute from The Sound of Sleep to wake it.');
    if(sp.id===201&&save?.missions?.completed?.includes('moving_letters'))return ['Try a museum or a sprawling ruin. Look at the first letter of the place’s name! Since we deciphered those letters, you might also spot Unown on dry land elsewhere, especially at night.'];
    if(sp.id===369&&save&&PokeEco.Missions&&!PokeEco.Missions.canMeetRelicanth(save))return ['A scale from a Claw Fossil could tell us how to approach this Pokémon. Help the Fossil Maniac with his fourth investigation.'];
    if(sp.id===369&&save?.relicanthSurvey)clues.unshift('That fossil research paid off! Take your Super Rod to the coast and try a fishing spot.');
    const waters=env.biome==='saltwater'||env.biome==='beach'?['saltwater','freshwater']:['freshwater','saltwater'];
    for(const biome of waters){
      const rod=['old_rod','good_rod','super_rod'].find(r=>fishingPool(r,{...env,biome}).some(([id])=>id===sp.id));
      if(!rod)continue;
      clues.push('Try the '+PokeEco.Data.ITEMS[rod].name+' '+(biome==='saltwater'?'along the coast.':'in fresh water.'));
      break;
    }
    for(const [move,pool] of Object.entries(treePools)){
      if(pool.some(tier=>tier.includes(sp.id)))clues.push('In its usual habitat, try '+(move==='cut'?'Cut on a bush':'Headbutt on a tree')+([313,314,332].includes(sp.id)?' after dark.':'.'));
    }
    if(Object.values(PokeEco.Nests?.pools||{}).some(ids=>ids.includes(sp.id)))clues.push('You might also find it nesting in tall grass. Bring a berry!');
    return clues;
  }
  function habitatClues(sp) {
    if(sp.id===235)return ['Look for a streak of green paint along a public footpath. Its artist may still be nearby.'];
    if(sp.id===352)return ['Look for a red stripe among the trees in a park or forest. A Devon Scope will help you see what’s hiding there.'];
    if (hasTrait(sp, 'disguise_only')) return ['It hides in plain sight! Catch other Pokémon and watch for a transformation.'];
    if (hasTrait(sp, 'fossil_revival_only')) return ['It lived long ago. A fossil expert might be able to bring one back.'];
    const special = {
      63: 'Abra startles easily. Stand still for about a minute near a park bench. If one appears, approach slowly or it may teleport away.',
      129: 'Look for little splashes in a pond or a slow river. An Old Rod and a hook should do the trick.',
      131: 'Lapras only visits on Friday. Look along the coast or try fishing with a Super Rod that day.',
      143: 'Snorlax loves a nap on a bridge. Look along the span and near either end.',
      185: 'Some little trees stay perfectly still in the wind. Try Cut, especially after rain!',
      201: 'Look near old writing in museums or ruins. The larger the ruins, the better your chances, especially after dark.',
      214: 'Try Headbutt on a tree in warm woodland. You might even find Pinsir nearby.',
      226: 'Look for Remoraid beside it out at sea.',
      290: 'Try Dig at an ordinary patch of loose soil. When Nincada evolves in your party, leave a space and carry a spare Poké Ball.',
      337: 'Try a rocky trail under a full moon. On solstices and equinoxes, Lunatone wanders beyond the rocks even in daylight. Look especially around the winter solstice!',
      338: 'Look among sunlit rocks around noon. Solrock travels far and wide on solstices and equinoxes, even after dark. Summer solstice is your best chance!',
      349: 'Try your Good Rod or Super Rod along quiet rivers. Its favorite stretches change from week to week.',
      351: 'Watch the sky when the weather changes. Sunshine, rain and snow each give Castform a different shape!',

      225: 'Delibird makes its rounds on December 24 through 26. The rest of the year, try cold weather or the far north and south. A warm-weather sighting is a real treat!',
      369: 'Try a Super Rod on a cool night along the coast.',
      124: 'On snowy mountain peaks, look for Jynx where the snow stays frozen.',
    };
    if(PokeEco.FieldRules.eggOnly(sp.id)) return ['This little one only hatches from an Egg. The Caretaker can help you find one!'];
    if (sp.id===290) return [special[290]];
    if (sp.id===292) return ['Leave a spot in your party and bring a spare Poké Ball when your Nincada evolves at level 20 or above. Check the empty shell!'];
    if (sp.evolutionOnly) return ['I’ve never seen one in the wild.'];
    const site=PokeEco.FieldRules?.siteFor(sp.id);
    if (site) return ['I’ve marked ' + site.place.replace(/^Near /,'') + ', ' + site.country + ' with a star. You’ll be able to meet ' + sp.name + ' there in the future.'];
    const clues = special[sp.id] ? [special[sp.id]] : [];
    if (sp.stage === 0) return clues;
    if (sp.id>151) {
      const tools = ['Cut','Headbutt','Rock Smash','Dig'].filter(k=>PokeEco.Data.hooks[k].includes(sp.id));
      if (tools.length && ![185,214,290].includes(sp.id)) clues.push('Try using ' + tools.join(' or ') + ' to draw one out.');
      if (PokeEco.Data.hooks['Marine fishing'].includes(sp.id) && sp.id!==369) clues.push('Try fishing along the coast.');
      if (PokeEco.Data.hooks['Freshwater fishing'].includes(sp.id) && sp.id!==349) clues.push('Try fishing in fresh water.');
    }
    const home = checkRegionalHome(sp.id, 0, 0);
    if (home) clues.unshift('It’s native to ' + home.region + '. Sightings elsewhere are very rare.');
    if([35,337,338].includes(sp.id))clues.push('Try watching for it on a meteor shower night.');
    const climate = climatePreference(sp);
    if (climate === 'tropical') clues.push('It’s more common near the equator and rarer toward the poles.');
    if (climate === 'polar') clues.push('It’s more common toward either pole and rarer near the equator.');
    if(springBloom.has(sp.id)) clues.push('I see more of them in spring, when the flowers are in bloom.');
    const areas = sp.biomes.map(key => habitatNames[key]).filter(Boolean);
    if (areas.length) clues.push('I’d look around ' + listClues(areas) + '.');
    const places = sp.osm.map(key => placeNames[key]).filter(Boolean);
    if (places.length) clues.push('Check near ' + listClues(places) + '.');
    const when = { day:'during the day', night:'after dark', dawn:'at dawn', dusk:'at dusk', dawn_dusk:'at dawn or dusk' };
    const weather = Object.entries(WEATHER_BOOSTS).filter(([,rule]) =>
      rule.types.some(t => sp.types.includes(t))).map(([id]) => weatherNames[id]);
    if (!weather.length && when[sp.time]) clues.push('Look ' + when[sp.time] + '.');
    if (weather.length) clues.push('Try looking in ' + listClues(weather) +
      (when[sp.time] ? ', especially ' + when[sp.time] : '') + '.');
    if (sp.types.includes('Ghost')) clues.push('A new moon draws out Ghost Pokémon at night. Watch for them during a Blood Moon, too.');
    if (singsAtDawn(sp)) clues.push('Listen for it around sunrise.');
    if (damp.has(sp.id)) clues.push('Try the first couple of hours after rain.');
    if (sp.id === 79) clues.push('Check its tail for a Shellder!');
    if (sp.moon === 'full' || sp.types.includes('Fairy')) clues.push('It’s especially fond of full moon nights.');
    if (shy(sp) && sp.id !== 63) clues.push('It’s shy. Try standing still by a bench and let it come to you.');
    if (sp.biomes.includes('cave') || sp.types.includes('Rock') || sp.types.includes('Ground'))
      clues.push('Cave mouths and tunnel entrances are good places to watch, even in daylight.');
    if (hasTrait(sp,'charging_easter_egg')) clues.push('It’s drawn to electricity. Try looking while your phone is charging!');
    if (hasTrait(sp,'mt_moon_alpine')) clues.push('I’d also check the high mountain slopes.');
    const likes = { hot:'warm days', cold:'cold days', humid:'humid air' };
    const conditions = [likes[sp.temp]];
    const extras = { seasonal_winter:'winter', seasonal_spring:'spring', seasonal_summer:'summer', seasonal_autumn:'autumn',
      pollen_lover:'high pollen', soil_burrower:'damp soil', basking_uv:'strong sunlight', dust_smog_lover:'dusty air' };
    for (const trait of sp.traits || []) if (extras[trait]) conditions.push(extras[trait]);
    const preferences = conditions.filter(Boolean);
    if (preferences.length) clues.push('It also likes ' + listClues(preferences) + '.');
    return clues;
  }
  function describeSpeciesHabitats(sp) {
    return sp ? habitatClues(sp).join(' ') : 'Unknown';
  }

  function canCarryBall(enc) {
    const sp = enc.species || PokeEco.Data.SPECIES_BY_ID[enc.speciesId];
    return !!sp && sp.stage !== 0 && !['rare','ultra_rare'].includes(sp.rarityTier) &&
      !enc.shiny && !enc.size?.isUltraRare && !(Number.isFinite(enc.spawnPercent) && enc.spawnPercent < 1.2);
  }

  PokeEco.Ecology = {
    fieldClues, arrival, nextEvent, progressionWeight, nestPick, treePools, treeSleep, phenomena, fieldEvents, rollEvent, eventActive,
    migrationPick, migrationGroup, companion, evolutionFloor, singsAtDawn, dawnCall,
    migrationCandidates, canCarryBall, evolutionClues, habitatClues,
    describeSpeciesHabitats: describeSpeciesHabitats,
    SHINY_DENOMINATOR: SHINY_DENOMINATOR,
    DITTO_DISGUISE_DENOMINATOR: DITTO_DISGUISE_DENOMINATOR,
    setDebugOdds: setDebugOdds,
    RARITY_TIERS: RARITY_TIERS,
    WEATHER_BOOSTS: WEATHER_BOOSTS,
    BIOME_META: BIOME_META,
    OSM_HOOK_DEFINITIONS: OSM_HOOK_DEFINITIONS,
    OSM_BY_ID: OSM_BY_ID,
    TRAIT_DEFINITIONS: TRAIT_DEFINITIONS,
    ESCAPE_BEHAVIOR_DEFINITIONS: ESCAPE_BEHAVIOR_DEFINITIONS,
    caretakerXp, applyCaretakerTraining, climateBands, seasonBlend,
    computeSpawnTable: computeSpawnTable,
    rollSampleSpawn: rollSampleSpawn,
    rollSizeVariation: rollSizeVariation,
    rollNature: rollNature,
    rollCharacteristic,
    rollGender: rollGender,
    formatGenderRatio: formatGenderRatio,
    rollAbility: rollAbility,
    resolveDisguise, rollCatchDisguise: rollCatchDisguise,
    buildEncounterArrivalText: buildEncounterArrivalText,
    computeWildFleeChance: computeWildFleeChance,
    describeSpeciesEvolutions: describeSpeciesEvolutions,
    evolutionFamily(sp) {
      const relatives=new Set([sp.id]);
      const links=PokeEco.Data.SPECIES_LIST.map(species=>({species,rules:normalizeEvoRules(species)}));
      let before;
      do {
        before=relatives.size;
        for(const {species,rules} of links)for(const rule of rules){
          if(relatives.has(species.id)||relatives.has(rule.to)){
            relatives.add(species.id);relatives.add(rule.to);
          }
        }
      }while(before!==relatives.size);
      const group=links.filter(v=>relatives.has(v.species.id));
      const childIds=new Set(group.flatMap(v=>v.rules.map(r=>r.to)));
      return group.sort((a,b)=>Number(childIds.has(a.species.id))-Number(childIds.has(b.species.id))||
          Number(!a.rules.length)-Number(!b.rules.length))
        .map(({species,rules})=>({species,routes:rules.map(describeEvoRule)}));
    },
    getEvolutionOptions: getEvolutionOptions,
    getEffectiveStatsSpecies: getEffectiveStatsSpecies,
    evolvePokemonInstance: evolvePokemonInstance,
    everstoneEvolvePokemonInstance: everstoneEvolvePokemonInstance,
    checkRegionalHome: checkRegionalHome,
    getCatchComboBonus: getCatchComboBonus,
    rollWildBehavior: rollWildBehavior,
    computeEcologicalFieldStamps: computeEcologicalFieldStamps,
    isPartnerInFavoriteEnv: isPartnerInFavoriteEnv,
    rollForagingPackage: rollForagingPackage,
    createRandomEgg: createRandomEgg,
    partyLevel, wildLevel,
    fieldLevel, eligibleWild, rareSample, climatePreference,
    unownLetter, createEncounterFromTable: createEncounterFromTable,
    createSpecialEncounter: createSpecialEncounter,
    createStarterPokemon: createStarterPokemon,
    throwQuality, timedCatchChance, comboWeight,
    computeCatchBallInfo: computeCatchBallInfo,
    computeCatchChance: computeCatchChance,
    xpForNextLevel: xpForNextLevel,
    partnerTreats, feedPartner, bondStage, friendshipEligible, startBond, gainFriendship, introduceFriendship,
    awardSharedCatchXp: awardSharedCatchXp,
    getMaxDailyDigs: getMaxDailyDigs,
    getFieldMoveStatus: getFieldMoveStatus,
    getPartnerMoStatus: getPartnerMoStatus,
    PARTNER_MO_FRIENDSHIP: PARTNER_MO_FRIENDSHIP,
    rollDigOutcome: rollDigOutcome,
    rollHeadbuttOutcome: rollHeadbuttOutcome,
    rollCutOutcome: rollCutOutcome,
    rollRockSmashOutcome: rollRockSmashOutcome,
    fishingPool, fishingPattern, fishingNibbles, rollFishingOutcome: rollFishingOutcome,
    foundItemId,
    rollGroundItemBall: rollGroundItemBall,
    getHiddenItemForCell: getHiddenItemForCell,
    isAggressiveNature: isAggressiveNature,
    shouldWakeUpAggressive: shouldWakeUpAggressive,
    rollStillnessEncounter: rollStillnessEncounter,
    createRevivedFossilPokemon: createRevivedFossilPokemon
  };
})(window);
