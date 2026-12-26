// Field playlists and event overrides. Reserved recordings stay out of area rotation.
window.PokeEco = window.PokeEco || {};
window.PokeEco.musicMap = {
  park: { "label":"Park","category":"environment", tracks: [
    {"file":"HGSS Disc 1 - 60 - National Park.mp3","title":"National Park","game":"HGSS"},
    {"file":"RSE Disc 1 - 22 - Route 104.mp3","title":"Route 104","game":"RSE"},
    {"file":"RSE Disc 1 - 11 - Route 101.mp3","title":"Route 101","game":"RSE"},
    {"file":"FRLG Disc 1 - 32 - Route 24.mp3","title":"Route 24","game":"FRLG"},
    {"file":"RSE Disc 2 - 01 - Route 119.mp3","title":"Route 119","game":"RSE"},
    {"file":"FRLG Disc 1 - 12 - Route 1.mp3","title":"Route 1","game":"FRLG"},
    {"file":"HGSS Disc 1 - 09 - Route 29.mp3","title":"Route 29","game":"HGSS"},
    {"file":"HGSS Disc 1 - 20 - Route 30.mp3","title":"Route 30","game":"HGSS"},
    {"file":"HGSS Disc 2 - 16 - Route 11.mp3","title":"Route 11","game":"HGSS"},
    {"file":"HGSS Disc 2 - 24 - Route 1.mp3","title":"Route 1","game":"HGSS"},
    {"file":"HGSS Disc 1 - 68 - Route 38.mp3","title":"Route 38","game":"HGSS"},
    {"file":"RSE Disc 1 - 34 - Route 110.mp3","title":"Route 110","game":"RSE"},
    {"file":"HGSS Disc 2 - 21 - Route 3.mp3","title":"Route 3","game":"HGSS"},
    {"file":"RSE Disc 2 - 03 - Route 120.mp3","title":"Route 120","game":"RSE"},
    {"file":"HGSS Disc 1 - 36 - Route 34.mp3","title":"Route 34","game":"HGSS"},
    {"file":"HGSS Disc 2 - 10 - Route 24.mp3","title":"Route 24","game":"HGSS"},
    {"file":"FRLG Disc 1 - 38 - Route 11.mp3","title":"Route 11","game":"FRLG"},
    {"file":"FRLG Disc 1 - 28 - Route 3.mp3","title":"Route 3","game":"FRLG"}
  ] },
  forest: { "label":"Forest","category":"environment", tracks: [
    {"file":"FRLG Disc 1 - 19 - Viridian Forest.mp3","title":"Viridian Forest","game":"FRLG"},
    {"file":"RSE Disc 1 - 23 - Petalburg Woods.mp3","title":"Petalburg Woods","game":"RSE"},
    {"file":"HGSS Disc 2 - 18 - Viridian Forest.mp3","title":"Viridian Forest","game":"HGSS"},
    {"file":"HGSS Disc 1 - 60 - National Park.mp3","title":"National Park","game":"HGSS"},
    {"file":"RSE Disc 1 - 22 - Route 104.mp3","title":"Route 104","game":"RSE"}
  ] },
  freshwater: { "label":"Freshwater","category":"environment", tracks: [
    {"file":"FRLG Disc 1 - 32 - Route 24.mp3","title":"Route 24","game":"FRLG"},
    {"file":"HGSS Disc 2 - 31 - Route 47.mp3","title":"Route 47","game":"HGSS"},
    {"file":"RSE Disc 2 - 01 - Route 119.mp3","title":"Route 119","game":"RSE"},
    {"file":"HGSS Disc 2 - 01 - Route 26.mp3","title":"Route 26","game":"HGSS"},
    {"file":"RSE Disc 2 - 03 - Route 120.mp3","title":"Route 120","game":"RSE"},
    {"file":"HGSS Disc 1 - 36 - Route 34.mp3","title":"Route 34","game":"HGSS"}
  ] },
  saltwater: { "label":"Open ocean, boats and saltwater","category":"environment", tracks: [
    {"file":"RSE Disc 1 - 29 - Crossing the Sea.mp3","title":"Crossing the Sea","game":"RSE"},
    {"file":"FRLG Disc 1 - 51 - Surf.mp3","title":"Surf","game":"FRLG"},
    {"file":"FRLG Disc 1 - 36 - S.S. Anne.mp3","title":"S.S. Anne","game":"FRLG"},
    {"file":"RSE Disc 1 - 54 - Surf.mp3","title":"Surf","game":"RSE"},
    {"file":"HGSS Disc 2 - 02 - S.S. Aqua.mp3","title":"S.S. Aqua","game":"HGSS"},
    {"file":"HGSS Disc 1 - 72 - Surf.mp3","title":"Surf","game":"HGSS"},
    {"file":"FRLG Disc 1 - 61 - Sevii Islands.mp3","title":"Sevii Islands","game":"FRLG"}
  ] },
  grassland: { "label":"Grassland","category":"environment", tracks: [
    {"file":"RSE Disc 1 - 11 - Route 101.mp3","title":"Route 101","game":"RSE"},
    {"file":"FRLG Disc 1 - 12 - Route 1.mp3","title":"Route 1","game":"FRLG"},
    {"file":"HGSS Disc 1 - 09 - Route 29.mp3","title":"Route 29","game":"HGSS"},
    {"file":"HGSS Disc 1 - 20 - Route 30.mp3","title":"Route 30","game":"HGSS"},
    {"file":"RSE Disc 1 - 22 - Route 104.mp3","title":"Route 104","game":"RSE"},
    {"file":"HGSS Disc 2 - 16 - Route 11.mp3","title":"Route 11","game":"HGSS"},
    {"file":"HGSS Disc 2 - 24 - Route 1.mp3","title":"Route 1","game":"HGSS"},
    {"file":"FRLG Disc 1 - 32 - Route 24.mp3","title":"Route 24","game":"FRLG"},
    {"file":"HGSS Disc 2 - 71 - Pokéwalker.mp3","title":"Pokéwalker","game":"HGSS"},
    {"file":"HGSS Disc 1 - 68 - Route 38.mp3","title":"Route 38","game":"HGSS"},
    {"file":"HGSS Disc 2 - 70 - Radio - Route 201.mp3","title":"Radio - Route 201","game":"HGSS"},
    {"file":"HGSS Disc 2 - 01 - Route 26.mp3","title":"Route 26","game":"HGSS"},
    {"file":"RSE Disc 1 - 34 - Route 110.mp3","title":"Route 110","game":"RSE"},
    {"file":"RSE Disc 4 - 02 - Route 38 (GSC) [Hidden Track].mp3","title":"Route 38 (GSC)","game":"RSE"}
  ] },
  city: { "label":"City","category":"environment", tracks: [
    {"file":"FRLG Disc 1 - 41 - Celadon City.mp3","title":"Celadon City","game":"FRLG"},
    {"file":"HGSS Disc 1 - 41 - Goldenrod City.mp3","title":"Goldenrod City","game":"HGSS"},
    {"file":"RSE Disc 1 - 27 - Rustboro City.mp3","title":"Rustboro City","game":"RSE"},
    {"file":"HGSS Disc 2 - 03 - Vermilion City.mp3","title":"Vermilion City","game":"HGSS"},
    {"file":"FRLG Disc 1 - 15 - Pewter City.mp3","title":"Pewter City","game":"FRLG"},
    {"file":"HGSS Disc 2 - 14 - Celadon City.mp3","title":"Celadon City","game":"HGSS"},
    {"file":"HGSS Disc 1 - 22 - Violet City.mp3","title":"Violet City","game":"HGSS"},
    {"file":"RSE Disc 2 - 14 - Poké Mart.mp3","title":"Poké Mart","game":"RSE"},
    {"file":"HGSS Disc 1 - 62 - Ecruteak City.mp3","title":"Ecruteak City","game":"HGSS"},
    {"file":"HGSS Disc 2 - 20 - Pewter City.mp3","title":"Pewter City","game":"HGSS"},
    {"file":"RSE Disc 1 - 20 - Petalburg City.mp3","title":"Petalburg City","game":"RSE"},
    {"file":"RSE Disc 2 - 31 - Ever Grande City.mp3","title":"Ever Grande City","game":"RSE"},
    {"file":"FRLG Disc 1 - 63 - Union Room.mp3","title":"Union Room","game":"FRLG"},
    {"file":"FRLG Disc 1 - 35 - Vermilion City.mp3","title":"Vermilion City","game":"FRLG"},

    {"file":"RSE Disc 1 - 32 - Slateport City.mp3","title":"Slateport City","game":"RSE"},

    {"file":"RSE Disc 1 - 34 - Route 110.mp3","title":"Route 110","game":"RSE"},

    {"file":"FRLG Disc 1 - 31 - Cerulean City.mp3","title":"Cerulean City","game":"FRLG"},
    {"file":"RSE Disc 1 - 41 - Verdanturf Town.mp3","title":"Verdanturf Town","game":"RSE"},
    {"file":"HGSS Disc 2 - 25 - Pallet Town.mp3","title":"Pallet Town","game":"HGSS"},
    {"file":"RSE Disc 1 - 44 - Fallarbor Town.mp3","title":"Fallarbor Town","game":"RSE"},
    {"file":"RSE Disc 2 - 02 - Fortree City.mp3","title":"Fortree City","game":"RSE"},
    {"file":"HGSS Disc 1 - 33 - Azalea Town.mp3","title":"Azalea Town","game":"HGSS"},
    {"file":"HGSS Disc 2 - 09 - Cerulean City.mp3","title":"Cerulean City","game":"HGSS"},
    {"file":"RSE Disc 2 - 27 - Sootopolis City.mp3","title":"Sootopolis City","game":"RSE"},
    {"file":"HGSS Disc 1 - 73 - Cianwood City.mp3","title":"Cianwood City","game":"HGSS"},
    {"file":"RSE Disc 1 - 30 - Dewford Town.mp3","title":"Dewford Town","game":"RSE"},
    {"file":"RSE Disc 1 - 05 - Littleroot Town.mp3","title":"Littleroot Town","game":"RSE"},
    {"file":"HGSS Disc 1 - 04 - New Bark Town.mp3","title":"New Bark Town","game":"HGSS"},
    {"file":"RSE Disc 1 - 12 - Oldale Town.mp3","title":"Oldale Town","game":"RSE"},
    {"file":"FRLG Disc 1 - 04 - Pallet Town.mp3","title":"Pallet Town","game":"FRLG"},
    {"file":"RSE Disc 4 - 01 - Littleroot Town (Beta) [Hidden Track].mp3","title":"Littleroot Town (Beta)","game":"RSE"},
    {"file":"HGSS Disc 1 - 13 - Cherrygrove City.mp3","title":"Cherrygrove City","game":"HGSS"}
  ] },
  beach: { "label":"Beach","category":"environment", tracks: [
    {"file":"RSE Disc 1 - 30 - Dewford Town.mp3","title":"Dewford Town","game":"RSE"},
    {"file":"RSE Disc 1 - 32 - Slateport City.mp3","title":"Slateport City","game":"RSE"},
    {"file":"HGSS Disc 1 - 73 - Cianwood City.mp3","title":"Cianwood City","game":"HGSS"},
    {"file":"FRLG Disc 1 - 57 - Sevii Islands Four & Five Islands.mp3","title":"Sevii Islands Four & Five Islands","game":"FRLG"},
    {"file":"RSE Disc 2 - 07 - Lilycove City.mp3","title":"Lilycove City","game":"RSE"},
    {"file":"FRLG Disc 1 - 36 - S.S. Anne.mp3","title":"S.S. Anne","game":"FRLG"},
    {"file":"RSE Disc 2 - 31 - Ever Grande City.mp3","title":"Ever Grande City","game":"RSE"},
    {"file":"HGSS Disc 2 - 02 - S.S. Aqua.mp3","title":"S.S. Aqua","game":"HGSS"},
    {"file":"RSE Disc 1 - 33 - Oceanic Museum.mp3","title":"Oceanic Museum","game":"RSE"}
  ] },
  mountain: { "label":"Mountain","category":"environment", tracks: [
    {"file":"HGSS Disc 1 - 75 - Route 42.mp3","title":"Route 42","game":"HGSS"},
    {"file":"HGSS Disc 2 - 21 - Route 3.mp3","title":"Route 3","game":"HGSS"},
    {"file":"RSE Disc 2 - 03 - Route 120.mp3","title":"Route 120","game":"RSE"},
    {"file":"FRLG Disc 1 - 62 - Sevii Islands Six & Seven Islands.mp3","title":"Sevii Islands Six & Seven Islands","game":"FRLG"},
    {"file":"HGSS Disc 2 - 01 - Route 26.mp3","title":"Route 26","game":"HGSS"}
  ] },
  wetland: { "label":"Wetland","category":"environment", tracks: [
    {"file":"RSE Disc 2 - 01 - Route 119.mp3","title":"Route 119","game":"RSE"},
    {"file":"HGSS Disc 1 - 36 - Route 34.mp3","title":"Route 34","game":"HGSS"},
    {"file":"HGSS Disc 2 - 10 - Route 24.mp3","title":"Route 24","game":"HGSS"},
    {"file":"FRLG Disc 1 - 32 - Route 24.mp3","title":"Route 24","game":"FRLG"},
    {"file":"HGSS Disc 2 - 31 - Route 47.mp3","title":"Route 47","game":"HGSS"},
    {"file":"RSE Disc 1 - 23 - Petalburg Woods.mp3","title":"Petalburg Woods","game":"RSE"}
  ] },
  cave: { "label":"Cave","category":"environment", tracks: [
    {"file":"FRLG Disc 1 - 30 - Mt. Moon.mp3","title":"Mt. Moon","game":"FRLG"},
    {"file":"HGSS Disc 1 - 28 - Union Cave.mp3","title":"Union Cave","game":"HGSS"},
    {"file":"HGSS Disc 1 - 81 - Dark Cave.mp3","title":"Dark Cave","game":"HGSS"},
    {"file":"HGSS Disc 2 - 06 - Mt. Moon.mp3","title":"Mt. Moon","game":"HGSS"},
    {"file":"RSE Disc 2 - 28 - Cave of Origin.mp3","title":"Cave of Origin","game":"RSE"},
    {"file":"HGSS Disc 1 - 30 - Ruins of Alph.mp3","title":"Ruins of Alph","game":"HGSS"}
  ] },
  desert: { "label":"Desert","category":"environment", tracks: [
    {"file":"RSE Disc 1 - 48 - Route 111.mp3","title":"Route 111","game":"RSE"},
    {"file":"FRLG Disc 1 - 38 - Route 11.mp3","title":"Route 11","game":"FRLG"},
    {"file":"HGSS Disc 1 - 68 - Route 38.mp3","title":"Route 38","game":"HGSS"},
    {"file":"FRLG Disc 1 - 28 - Route 3.mp3","title":"Route 3","game":"FRLG"},
    {"file":"HGSS Disc 2 - 16 - Route 11.mp3","title":"Route 11","game":"HGSS"}
  ] },
  farmland: { "label":"Farmland","category":"environment", tracks: [
    {"file":"RSE Disc 1 - 22 - Route 104.mp3","title":"Route 104","game":"RSE"},
    {"file":"RSE Disc 1 - 11 - Route 101.mp3","title":"Route 101","game":"RSE"},
    {"file":"FRLG Disc 1 - 12 - Route 1.mp3","title":"Route 1","game":"FRLG"},
    {"file":"HGSS Disc 1 - 09 - Route 29.mp3","title":"Route 29","game":"HGSS"},
    {"file":"HGSS Disc 1 - 20 - Route 30.mp3","title":"Route 30","game":"HGSS"},
    {"file":"HGSS Disc 2 - 24 - Route 1.mp3","title":"Route 1","game":"HGSS"},
    {"file":"HGSS Disc 1 - 68 - Route 38.mp3","title":"Route 38","game":"HGSS"},
    {"file":"RSE Disc 1 - 34 - Route 110.mp3","title":"Route 110","game":"RSE"},
    {"file":"HGSS Disc 1 - 36 - Route 34.mp3","title":"Route 34","game":"HGSS"}
  ] },
  industrial: { "label":"Industrial","category":"environment", tracks: [
    {"file":"FRLG Disc 1 - 35 - Vermilion City.mp3","title":"Vermilion City","game":"FRLG"},
    {"file":"RSE Disc 1 - 34 - Route 110.mp3","title":"Route 110","game":"RSE"},
    {"file":"RSE Disc 1 - 20 - Petalburg City.mp3","title":"Petalburg City","game":"RSE"}
  ] },
  glacier: { "label":"Glacier and tundra","category":"environment", tracks: [
    {"file":"RSE Disc 1 - 42 - Route 113.mp3","title":"Route 113","game":"RSE"},
    {"file":"HGSS Disc 2 - 23 - Mt. Moon Square.mp3","title":"Mt. Moon Square","game":"HGSS"},
    {"file":"RSE Disc 2 - 37 - Sealed Chamber.mp3","title":"Sealed Chamber","game":"RSE"},
    {"file":"RSE Disc 2 - 26 - Dive.mp3","title":"Dive","game":"RSE"},
    {"file":"HGSS Disc 2 - 83 - Sinjoh Ruins.mp3","title":"Sinjoh Ruins","game":"HGSS"}
  ] },
  volcanic: { "label":"Volcanic","category":"environment", tracks: [
    {"file":"RSE Disc 1 - 46 - Mt. Chimney.mp3","title":"Mt. Chimney","game":"RSE"},
    {"file":"FRLG Disc 1 - 53 - Cinnabar Island.mp3","title":"Cinnabar Island","game":"FRLG"},
    {"file":"HGSS Disc 2 - 30 - Cinnabar Island.mp3","title":"Cinnabar Island","game":"HGSS"},
    {"file":"RSE Disc 2 - 18 - Mt. Pyre Exterior.mp3","title":"Mt. Pyre Exterior","game":"RSE"},
    {"file":"HGSS Disc 1 - 64 - Burned Tower.mp3","title":"Burned Tower","game":"HGSS"}
  ] },
  oak_intro: { "label":"Welcome, starter selection and naming","category":"situation", tracks: [
    {"file":"RSE Disc 1 - 04 - Introductions.mp3","title":"Introductions","game":"RSE"}
  ] },
  encounter: { "label":"Wild encounters, battle and auto-battle","category":"situation","perEncounter":true, tracks: [
    {"file":"FRLG Disc 1 - 13 - Battle! (Wild Pokémon).mp3","title":"Battle! (Wild Pokémon)","game":"FRLG"},
    {"file":"RSE Disc 1 - 09 - Battle! (Wild Pokémon).mp3","title":"Battle! (Wild Pokémon)","game":"RSE"},
    {"file":"HGSS Disc 1 - 10 - Battle! (Wild Pokémon - Johto).mp3","title":"Battle! (Wild Pokémon - Johto)","game":"HGSS"},
    {"file":"HGSS Disc 2 - 07 - Battle! (Wild Pokémon - Kanto).mp3","title":"Battle! (Wild Pokémon - Kanto)","game":"HGSS"}
  ] },
  legendary: { "label":"Legendary encounter or battle","category":"situation","perEncounter":true, tracks: [
    {"file":"FRLG Disc 1 - 52 - Battle! (Legendary Pokémon).mp3","title":"Battle! (Legendary Pokémon)","game":"FRLG"}
  ] },
  mewtwo: { "label":"Mewtwo encounter or battle","category":"situation","perEncounter":true, tracks: [
    {"file":"FRLG Disc 1 - 66 - Battle! (Mewtwo).mp3","title":"Battle! (Mewtwo)","game":"FRLG"}
  ] },
  mew: { "label":"Mew encounter or battle","category":"situation","perEncounter":true, tracks: [
    {"file":"RSE Disc 3 - 17 - Battle! (Mew).mp3","title":"Battle! (Mew)","game":"RSE"}
  ] },
  wild_win: { "label":"Wild victory, catch results and registration","category":"situation", tracks: [
    {"file":"FRLG Disc 1 - 14 - Victory! (Wild Pokémon).mp3","title":"Victory! (Wild Pokémon)","game":"FRLG"}
  ] },
  bug_intro: { "label":"Bug Catcher challenge","category":"situation", tracks: [
    {"file":"HGSS Disc 1 - 17 - Trainers' Eyes Meet (Youngster).mp3","title":"Trainers' Eyes Meet (Youngster)","game":"HGSS"}
  ] },
  fish_intro: { "label":"Fisherman challenge","category":"situation", tracks: [
    {"file":"RSE Disc 2 - 06 - Trainers' Eyes Meet (Gentleman).mp3","title":"Trainers' Eyes Meet (Gentleman)","game":"RSE"}
  ] },
  swimmer_intro: {"label":"Swimmer challenge","category":"situation","tracks":[{"file":"RSE Disc 2 - 30 - Trainers' Eyes Meet (Swimmer♀).mp3","title":"Trainers' Eyes Meet (Swimmer♀)","game":"RSE"}]},
  hiker_intro: {"label":"Hiker challenge","category":"situation","tracks":[{"file":"RSE Disc 1 - 47 - Trainers' Eyes Meet (Hiker).mp3","title":"Trainers' Eyes Meet (Hiker)","game":"RSE"}]},
  breeder_intro: {"label":"Breeder challenge","category":"situation","tracks":[{"file":"RSE Disc 1 - 16 - Trainers' Eyes Meet (Lass).mp3","title":"Trainers' Eyes Meet (Lass)","game":"RSE"}]},
  bird_keeper_intro: {"label":"Bird Keeper challenge","category":"situation","tracks":[{"file":"RSE Disc 1 - 15 - Trainers' Eyes Meet (Youngster).mp3","title":"Trainers' Eyes Meet (Youngster)","game":"RSE"}]},
  ace_trainer_intro: {"label":"Ace Trainer challenge","category":"situation","tracks":[{"file":"RSE Disc 2 - 43 - Trainers' Eyes Meet (Cooltrainer).mp3","title":"Trainers' Eyes Meet (Cooltrainer)","game":"RSE"}]},
  trainer_battle: { "label":"All ordinary trainer battles","category":"situation","perEncounter":true, tracks: [
    {"file":"FRLG Disc 1 - 09 - Battle! (Trainer).mp3","title":"Battle! (Trainer)","game":"FRLG"},
    {"file":"RSE Disc 1 - 17 - Battle! (Trainer).mp3","title":"Battle! (Trainer)","game":"RSE"},
    {"file":"HGSS Disc 1 - 18 - Battle! (Trainer - Johto).mp3","title":"Battle! (Trainer - Johto)","game":"HGSS"},
    {"file":"HGSS Disc 2 - 29 - Battle! (Trainer - Kanto).mp3","title":"Battle! (Trainer - Kanto)","game":"HGSS"}
  ] },
  trainer_win: { "label":"Trainer victory and farewell","category":"situation", tracks: [
    {"file":"FRLG Disc 1 - 10 - Victory! (Trainer).mp3","title":"Victory! (Trainer)","game":"FRLG"}
  ] },
  nurse_joy: { "label":"Nurse Joy and healing menu","category":"situation", tracks: [
    {"file":"FRLG Disc 1 - 16 - Pokémon Center.mp3","title":"Pokémon Center","game":"FRLG"}
  ] },
  fossil_maniac: { "label":"Fossil Maniac and fossil revival","category":"situation", tracks: [
    {"file":"RSE Disc 2 - 08 - Museum.mp3","title":"Museum","game":"RSE"}
  ] },
  chef: { "label":"Chef and recipes","category":"situation", tracks: [
    {"file":"RSE Disc 1 - 30 - Dewford Town.mp3","title":"Dewford Town","game":"RSE"}
  ] },
  caretaker: { "label":"Caretaker and training","category":"situation", tracks: [
    {"file":"RSE Disc 1 - 41 - Verdanturf Town.mp3","title":"Verdanturf Town","game":"RSE"}
  ] },
  oak_field: { "label":"Oak in the field","category":"situation", tracks: [
    {"file":"HGSS Disc 1 - 66 - Radio - Prof. Oak's Pokémon Talk.mp3","title":"Radio - Prof. Oak's Pokémon Talk","game":"HGSS"}
  ] },
  evolution: { "label":"Evolution sequence","category":"situation", tracks: [
    {"file":"FRLG Disc 1 - 33 - Evolution.mp3","title":"Evolution","game":"FRLG"}
  ] },
  hatch: { "label":"Egg hatch when available","category":"situation", tracks: [
    {"file":"RSE Disc 2 - 12 - Evolution.mp3","title":"Evolution","game":"RSE"}
  ] },
  fishing: { "label":"Casting and reeling","category":"situation", tracks: [
    {"file":"RSE Disc 1 - 39 - Reel Time.mp3","title":"Reel Time","game":"RSE"}
  ] },
  surfing: { "label":"Freshwater surfing","category":"situation", tracks: [
    {"file":"FRLG Disc 1 - 51 - Surf.mp3","title":"Surf","game":"FRLG"},
    {"file":"RSE Disc 1 - 54 - Surf.mp3","title":"Surf","game":"RSE"},
    {"file":"HGSS Disc 1 - 72 - Surf.mp3","title":"Surf","game":"HGSS"}
  ] },
  auto_catch: { "label":"Auto-Catch session","category":"situation", tracks: [
    {"file":"RSE Disc 2 - 05 - Safari Zone.mp3","title":"Safari Zone","game":"RSE"}
  ] },
  trail_hike: { "label":"Trail & Hike session","category":"situation", tracks: [
    {"file":"RSE Disc 1 - 22 - Route 104.mp3","title":"Route 104","game":"RSE"}
  ] },
  gym_workout: { "label":"Workout session","category":"situation", tracks: [
    {"file":"RSE Disc 1 - 49 - Pokémon Gym.mp3","title":"Pokémon Gym","game":"RSE"}
  ] },
  study_focus: { "label":"Study session","category":"situation", tracks: [
    {"file":"RSE Disc 1 - 28 - Trainers' School.mp3","title":"Trainers' School","game":"RSE"}
  ] },
  cafe_meal: { "label":"Café session","category":"situation", tracks: [
    {"file":"HGSS Disc 1 - 13 - Cherrygrove City.mp3","title":"Cherrygrove City","game":"HGSS"}
  ] },
  evolved: { "label":"Evolution complete","category":"situation","oneShot":true, tracks: [
    {"url":"assets/audio/evolution-complete.mp3","title":"Congratulations! Your Pokémon Evolved!","game":"FRLG"}
  ] }
};
window.PokeEco.reservedMusic = [
    {"file":"HGSS Disc 2 - 65 - Wi-Fi Plaza.mp3","title":"Wi-Fi Plaza","game":"HGSS"},
    {"file":"HGSS Disc 1 - 55 - GTS.mp3","title":"GTS","game":"HGSS"},
    {"file":"HGSS Disc 1 - 54 - Global Terminal.mp3","title":"Global Terminal","game":"HGSS"},
    {"file":"FRLG Disc 1 - 49 - Silph Co..mp3","title":"Silph Co.","game":"FRLG"},
    {"file":"HGSS Disc 1 - 71 - Olivine Lighthouse.mp3","title":"Olivine Lighthouse","game":"HGSS"},
    {"file":"HGSS Disc 2 - 64 - Nintendo Wi-Fi Connection.mp3","title":"Nintendo Wi-Fi Connection","game":"HGSS"},
  {"file":"FRLG Disc 1 - 55 - Pokémon Network Center.mp3","title":"Pokémon Network Center","game":"FRLG"},
  {"file":"FRLG Disc 1 - 05 - Professor Oak.mp3","title":"Professor Oak","game":"FRLG"},
  {
    "file": "RSE Disc 1 - 07 - May.mp3",
    "title": "May",
    "game": "RSE"
  },
  {
    "file": "HGSS Disc 1 - 07 - Elm Pokémon Lab.mp3",
    "title": "Elm Pokémon Lab",
    "game": "HGSS"
  },
  {
    "file": "HGSS Disc 1 - 06 - Lyra.mp3",
    "title": "Lyra",
    "game": "HGSS"
  },
  {
    "file": "RSE Disc 1 - 06 - Birch Pokémon Lab.mp3",
    "title": "Birch Pokémon Lab",
    "game": "RSE"
  },
  {
    "file": "FRLG Disc 1 - 06 - Oak Pokémon Lab.mp3",
    "title": "Oak Pokémon Lab",
    "game": "FRLG"
  }
];
