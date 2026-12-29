/* ==========================================================================
 * Pokémon Eco — Lightweight Gen 1 Combat Data & Official FireRed Assets
 * Sources:
 *  - Official Gen 1 Base Stats (all 151 species): Pokémon Showdown / PokéAPI
 *  - Official Bug Catcher Overworld Sprite (160x32): github.com/pret/pokefirered
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  // Official pret/pokefirered graphics/object_events/pics/people/bug_catcher.png (10 frames x 16x32)
  const BUG_CATCHER_SHEET_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAAAgCAYAAACVf3P1AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAPpSURBVHhe7ZixcRwxDEWvBJegNhwqdahWHDpU6FQlqASnKsOpynAqz1/d53z+I5bkUjMre/BnMLtH4gEkAZ7OvlxSqVQqlUqlUqlUKpVKpVKpVCqVSqVSqVQq9a/o4eHuTc3nu1oNcDafOkes19vvX5UN13E1wNk8Rf9Zjkp+jqff8+N77f68PJXa8R1zYbzVAGfzFOfJ0noclfw8j3HU6O7+y9vr0/dSLzz1HXPwwXsVazXA2TxjwI42cPLHeLyzNl9/XqoaqrF28OH8FocBYISjANoADHA2r4dwtIGTP87jqfViE7YMc/QDs8VgcgxoB7eMQZgQ7GfhYcpyTDfMGBxLfp2/9nBh/NkawxNM6X51nu3gz8Dz80oDJ3+MZwMy1o/7+zJPju+Yo19pwOUOPpnHZtT3SAMnf5xn/dBcMP5O1KbkO+bgA94bsAqihdZ3zrfg61iXp5/Do/kDvvLTZ2sMT4vR9Em+z6Mm/McKxtlgfOo75hu5i7bJXgfvBCi+eyY+ldh4jK+5R3iMjTTw3gVa5Rljj5e9uJb5kfV/NI8xNiCbjYwaY11jtEWYjoR93DlRaRw0q5o1VFPMySfygeV7xPNg6H/0As3weg7M37owbtEeZnmvg9aIfq14Uf4VXnuFPcJY1jdbo/raqW2Sm9sL4Atwnot36/CbWrnBMv+ev7/PXiD3i3iPxTHd+5ELOMpH++Ca+YTfyAWmVvjGuVT2/O3x5puygjFIBzjPBFAefhHPGM6rHu7e/wzoJsBhHOb+unH661hwKJGGeBu7WYNfPJoyLTGOc958e3Faawcr69/VCs+6sdZuqF9z/ZoUTg72ApCnj3M0NpPzKvJ48htIm9D9ryrF0VxqzAsLDrLMRzxjyPgNv5d/b+96hj2+kVtVLjCbhme3c35F/gVQvoHH+JLv9emlMt1Ta//bAawEWOUpzPHAJhpwE9mWYY7f4K38Pu+8xnGW4hqdoWEfexeYzeUcjbHrrJXKmTGexuydH1St//qblzF7PP+rBk/WmmZzba0GWOVFG6MHeLWeNj8cnl8ALXKriXzeeTZQZx1h/tkGjPhefm08PTs0z+D5lzV4vF4Dwp91hjEWP0tfhKqA6LNDoqa/f3bIxU2gMLDBg9u9ADDGc46S+RsbvEBhfozZuCvyq/IHrKraA8+e1lu/Ny3jScw9lfVH1ovhN6c37or8ovFIrVs8Kj/sWZ7aOBZ+sPgXL3ajoXoqeWka050Dab6Zs6z+Ungcd26o/GY0/2i8qcgpGndFftF4pJmNq/wAVzUbz/1HOVdhJ/O3NLOOGd+WIjYa/y/10ZudjTfr39NHx/s0+gtHMST+e+9GsQAAAABJRU5ErkJggg==';

  // Customizable Trainer Name Lists (Edit these anytime to add friends' names!)
  const TRAINER_NAMES = {
    male: [
      'Jimmy', 'Sammy', 'Joey', 'Rick', 'Doug', 'Colton', 'Greg', 'Cale',
      'Benny', 'Kent', 'Robby', 'Nico', 'Fede', 'Lucas', 'Mateo', 'Tomi',
      'Santi', 'Julian', 'Leo', 'Bruno', 'Fran', 'Dante', 'Maxi', 'Rami'
    ],
    female: [
      'Lassie', 'Misty', 'Erika', 'Janine', 'Sally', 'Robin', 'Iris', 'Maya',
      'Sofia', 'Cami', 'Valen', 'Martu', 'Luli', 'Cata', 'Pau', 'Roci',
      'Mica', 'Vicky', 'Flor', 'Juli', 'Ana', 'Clara', 'Nadia', 'Belen'
    ]
  };

  // Official Gen 1 Base Stats: [HP, Atk, Def, SpA, SpD, Spe] for #1-#151
  const BASE_STATS = {
    1:[45,49,49,65,65,45],2:[60,62,63,80,80,60],3:[80,82,83,100,100,80],
    4:[39,52,43,60,50,65],5:[58,64,58,80,65,80],6:[78,84,78,109,85,100],
    7:[44,48,65,50,64,43],8:[59,63,80,65,80,58],9:[79,83,100,85,105,78],
    10:[45,30,35,20,20,45],11:[50,20,55,25,25,30],12:[60,45,50,90,80,70],
    13:[40,35,30,20,20,50],14:[45,25,50,25,25,35],15:[65,90,40,45,80,75],
    16:[40,45,40,35,35,56],17:[63,60,55,50,50,71],18:[83,80,75,70,70,101],
    19:[30,56,35,25,35,72],20:[55,81,60,50,70,97],21:[40,60,30,31,31,70],
    22:[65,90,65,61,61,100],23:[35,60,44,40,54,55],24:[60,95,69,65,79,80],
    25:[35,55,40,50,50,90],26:[60,90,55,90,80,110],27:[50,75,85,20,30,40],
    28:[75,100,110,45,55,65],29:[55,47,52,40,40,41],30:[70,62,67,55,55,56],
    31:[90,92,87,75,85,76],32:[46,57,40,40,40,50],33:[61,72,57,55,55,65],
    34:[81,102,77,85,75,85],35:[70,45,48,60,65,35],36:[95,70,73,95,90,60],
    37:[38,41,40,50,65,65],38:[73,76,75,81,100,100],39:[115,45,20,45,25,20],
    40:[140,70,45,85,50,45],41:[40,45,35,30,40,55],42:[75,80,70,65,75,90],
    43:[45,50,55,75,65,30],44:[60,65,70,85,75,40],45:[75,80,85,110,90,50],
    46:[35,70,55,45,55,25],47:[60,95,80,60,80,30],48:[60,55,50,40,55,45],
    49:[70,65,60,90,75,90],50:[10,55,25,35,45,95],51:[35,100,50,50,70,120],
    52:[40,45,35,40,40,90],53:[65,70,60,65,65,115],54:[50,52,48,65,50,55],
    55:[80,82,78,95,80,85],56:[40,80,35,35,45,70],57:[65,105,60,60,70,95],
    58:[55,70,45,70,50,60],59:[90,110,80,100,80,95],60:[40,50,40,40,40,90],
    61:[65,65,65,50,50,90],62:[90,95,95,70,90,70],63:[25,20,15,105,55,90],
    64:[40,35,30,120,70,105],65:[55,50,45,135,95,120],66:[70,80,50,35,35,35],
    67:[80,100,70,50,60,45],68:[90,130,80,65,85,55],69:[50,75,35,70,30,40],
    70:[65,90,50,85,45,55],71:[80,105,65,100,70,70],72:[40,40,35,50,100,70],
    73:[80,70,65,80,120,100],74:[40,80,100,30,30,20],75:[55,95,115,45,45,35],
    76:[80,120,130,55,65,45],77:[50,85,55,65,65,90],78:[65,100,70,80,80,105],
    79:[90,65,65,40,40,15],80:[95,75,110,100,80,30],81:[25,35,70,95,55,45],
    82:[50,60,95,120,70,70],83:[52,90,55,58,62,60],84:[35,85,45,35,35,75],
    85:[60,110,70,60,60,110],86:[65,45,55,45,70,45],87:[90,70,80,70,95,70],
    88:[80,80,50,40,50,25],89:[105,105,75,65,100,50],90:[30,65,100,45,25,40],
    91:[50,95,180,85,45,70],92:[30,35,30,100,35,80],93:[45,50,45,115,55,95],
    94:[60,65,60,130,75,110],95:[35,45,160,30,45,70],96:[60,48,45,43,90,42],
    97:[85,73,70,73,115,67],98:[30,105,90,25,25,50],99:[55,130,115,50,50,75],
    100:[40,30,50,55,55,100],101:[60,50,70,80,80,150],102:[60,40,80,60,45,40],
    103:[95,95,85,125,75,55],104:[50,50,95,40,50,35],105:[60,80,110,50,80,45],
    106:[50,120,53,35,110,87],107:[50,105,79,35,110,76],108:[90,55,75,60,75,30],
    109:[40,65,95,60,45,35],110:[65,90,120,85,70,60],111:[80,85,95,30,30,25],
    112:[105,130,120,45,45,40],113:[250,5,5,35,105,50],114:[65,55,115,100,40,60],
    115:[105,95,80,40,80,90],116:[30,40,70,70,25,60],117:[55,65,95,95,45,85],
    118:[45,67,60,35,50,63],119:[80,92,65,65,80,68],120:[30,45,55,70,55,85],
    121:[60,75,85,100,85,115],122:[40,45,65,100,120,90],123:[70,110,80,55,80,105],
    124:[65,50,35,115,95,95],125:[65,83,57,95,85,105],126:[65,95,57,100,85,93],
    127:[65,125,100,55,70,85],128:[75,100,95,40,70,110],129:[20,10,55,15,20,80],
    130:[95,125,79,60,100,81],131:[130,85,80,85,95,60],132:[48,48,48,48,48,48],
    133:[55,55,50,45,65,55],134:[130,65,60,110,95,65],135:[65,65,60,110,95,130],
    136:[65,130,60,95,110,65],137:[65,60,70,85,75,40],138:[35,40,100,90,55,35],
    139:[70,60,125,115,70,55],140:[30,80,90,55,45,55],141:[60,115,105,65,70,80],
    142:[80,105,65,60,75,130],143:[160,110,65,65,110,30],144:[90,85,100,95,125,85],
    145:[90,90,85,125,90,100],146:[90,100,90,125,85,90],147:[41,64,45,50,50,50],
    148:[61,84,65,70,70,70],149:[91,134,95,100,100,80],150:[106,110,90,154,90,130],
    151:[100,100,100,100,100,100]
  };

  // Standard 18-Type Effectiveness Chart (only non-1x multipliers listed)
  const TYPE_CHART = {
    Normal:   { Rock: 0.5, Ghost: 0, Steel: 0.5 },
    Fire:     { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 2, Bug: 2, Rock: 0.5, Dragon: 0.5, Steel: 2 },
    Water:    { Fire: 2, Water: 0.5, Grass: 0.5, Ground: 2, Rock: 2, Dragon: 0.5 },
    Electric: { Water: 2, Electric: 0.5, Grass: 0.5, Ground: 0, Flying: 2, Dragon: 0.5 },
    Grass:    { Fire: 0.5, Water: 2, Grass: 0.5, Poison: 0.5, Ground: 2, Flying: 0.5, Bug: 0.5, Rock: 2, Dragon: 0.5, Steel: 0.5 },
    Ice:      { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 0.5, Ground: 2, Flying: 2, Dragon: 2, Steel: 0.5 },
    Fighting: { Normal: 2, Ice: 2, Poison: 0.5, Flying: 0.5, Psychic: 0.5, Bug: 0.5, Rock: 2, Ghost: 0, Dark: 2, Steel: 2, Fairy: 0.5 },
    Poison:   { Grass: 2, Poison: 0.5, Ground: 0.5, Rock: 0.5, Ghost: 0.5, Steel: 0, Fairy: 2 },
    Ground:   { Fire: 2, Electric: 2, Grass: 0.5, Poison: 2, Flying: 0, Bug: 0.5, Rock: 2, Steel: 2 },
    Flying:   { Electric: 0.5, Grass: 2, Fighting: 2, Bug: 2, Rock: 0.5, Steel: 0.5 },
    Psychic:  { Fighting: 2, Poison: 2, Psychic: 0.5, Dark: 0, Steel: 0.5 },
    Bug:      { Fire: 0.5, Grass: 2, Fighting: 0.5, Poison: 0.5, Flying: 0.5, Psychic: 2, Ghost: 0.5, Dark: 2, Steel: 0.5, Fairy: 0.5 },
    Rock:     { Fire: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Flying: 2, Bug: 2, Steel: 0.5 },
    Ghost:    { Normal: 0, Psychic: 2, Ghost: 2, Dark: 0.5 },
    Dragon:   { Dragon: 2, Steel: 0.5, Fairy: 0 },
    Dark:     { Fighting: 0.5, Psychic: 2, Ghost: 2, Dark: 0.5, Fairy: 0.5 },
    Steel:    { Fire: 0.5, Water: 0.5, Electric: 0.5, Ice: 2, Rock: 2, Steel: 0.5, Fairy: 2 },
    Fairy:    { Fire: 0.5, Fighting: 2, Poison: 0.5, Dragon: 2, Dark: 2, Steel: 0.5 }
  };

  // Curated, Balanced FireRed Move Pool (4 Clean Categories: Damage, Status, Stat Boost/Drop, Heal/Drain)
  const MOVES = {
    rock_tomb:{id:'rock_tomb',name:'Rock Tomb',type:'Rock',cat:'physical',power:60,acc:95,pp:15},
    water_pulse:{id:'water_pulse',name:'Water Pulse',type:'Water',cat:'special',power:60,acc:100,pp:20},
    shock_wave:{id:'shock_wave',name:'Shock Wave',type:'Electric',cat:'special',power:60,acc:null,pp:20},
    giga_drain:{id:'giga_drain',name:'Giga Drain',type:'Grass',cat:'special',power:75,acc:100,pp:10,drainPct:50},
    toxic:{id:'toxic',name:'Toxic',type:'Poison',cat:'status',power:0,acc:90,pp:10,status:'PSN'},
    calm_mind:{id:'calm_mind',name:'Calm Mind',type:'Psychic',cat:'status',power:0,acc:100,pp:20,statChange:{target:'self',stat:'spa',delta:1}},
    fury_swipes:{id:'fury_swipes',name:'Fury Swipes',type:'Normal',cat:'physical',power:18,acc:80,pp:15,multi:true},
    heavy_slam:{id:'heavy_slam',name:'Heavy Slam',type:'Steel',cat:'physical',power:40,acc:100,pp:10},
    reflect:{id:'reflect',name:'Reflect',type:'Psychic',cat:'status',power:0,acc:100,pp:20},
    fire_punch:{id:'fire_punch',name:'Fire Punch',type:'Fire',cat:'physical',power:75,acc:100,pp:15,status:'BRN',statusChance:10},
    explosion:{id:'explosion',name:'Explosion',type:'Normal',cat:'physical',power:250,acc:100,pp:5},
    roar:{id:'roar',name:'Roar',type:'Normal',cat:'status',power:0,acc:100,pp:20,priority:-6},
    // Normal
    struggle:      { id: 'struggle', name: 'Struggle', type: null, cat: 'physical', power: 50, acc: null, pp: 1 },
    tackle:        { id: 'tackle',        name: 'Tackle',        type: 'Normal',   cat: 'physical', power: 40,  acc: 100, pp: 35 },
    scratch:       { id: 'scratch',       name: 'Scratch',       type: 'Normal',   cat: 'physical', power: 40,  acc: 100, pp: 35 },
    pound:         { id: 'pound',         name: 'Pound',         type: 'Normal',   cat: 'physical', power: 40,  acc: 100, pp: 35 },
    quick_attack:  { id: 'quick_attack',  name: 'Quick Attack',  type: 'Normal',   cat: 'physical', power: 40,  acc: 100, pp: 30, priority: 1 },
    headbutt:      { id: 'headbutt',      name: 'Headbutt',      type: 'Normal',   cat: 'physical', power: 70,  acc: 100, pp: 15 },
    slash:         { id: 'slash',         name: 'Slash',         type: 'Normal',   cat: 'physical', power: 70,  acc: 100, pp: 20, highCrit: true },
    body_slam:     { id: 'body_slam',     name: 'Body Slam',     type: 'Normal',   cat: 'physical', power: 85,  acc: 100, pp: 15, status: 'PAR', statusChance: 30 },
    hyper_fang:    { id: 'hyper_fang',    name: 'Hyper Fang',    type: 'Normal',   cat: 'physical', power: 80,  acc: 90,  pp: 15 },
    take_down:     { id: 'take_down',     name: 'Take Down',     type: 'Normal',   cat: 'physical', power: 85,  acc: 90,  pp: 20 },
    tri_attack:    { id: 'tri_attack',    name: 'Tri Attack',    type: 'Normal',   cat: 'special',  power: 80,  acc: 100, pp: 10, status: 'PAR', statusChance: 20 },
    splash:        { id: 'splash',        name: 'Splash',        type: 'Normal',   cat: 'status',   power: 0,   acc: 100, pp: 40, splash: true },
    growl:         { id: 'growl',         name: 'Growl',         type: 'Normal',   cat: 'status',   power: 0,   acc: 100, pp: 40, statChange: { target: 'foe', stat: 'atk', delta: -1 } },
    tail_whip:     { id: 'tail_whip',     name: 'Tail Whip',     type: 'Normal',   cat: 'status',   power: 0,   acc: 100, pp: 30, statChange: { target: 'foe', stat: 'def', delta: -1 } },
    leer:          { id: 'leer',          name: 'Leer',          type: 'Normal',   cat: 'status',   power: 0,   acc: 100, pp: 30, statChange: { target: 'foe', stat: 'def', delta: -1 } },
    harden:        { id: 'harden',        name: 'Harden',        type: 'Normal',   cat: 'status',   power: 0,   acc: 100, pp: 30, statChange: { target: 'self', stat: 'def', delta: 1 } },
    swords_dance:  { id: 'swords_dance',  name: 'Swords Dance',  type: 'Normal',   cat: 'status',   power: 0,   acc: 100, pp: 20, statChange: { target: 'self', stat: 'atk', delta: 2 } },
    sing:          { id: 'sing',          name: 'Sing',          type: 'Normal',   cat: 'status',   power: 0,   acc: 60,  pp: 15, status: 'SLP', statusChance: 100 },
    recover:       { id: 'recover',       name: 'Recover',       type: 'Normal',   cat: 'status',   power: 0,   acc: 100, pp: 10, healPct: 50 },

    // Fire
    ember:         { id: 'ember',         name: 'Ember',         type: 'Fire',     cat: 'special',  power: 40,  acc: 100, pp: 25, status: 'BRN', statusChance: 10 },
    flame_wheel:   { id: 'flame_wheel',   name: 'Flame Wheel',   type: 'Fire',     cat: 'physical', power: 60,  acc: 100, pp: 25, status: 'BRN', statusChance: 10 },
    flamethrower:  { id: 'flamethrower',  name: 'Flamethrower',  type: 'Fire',     cat: 'special',  power: 90,  acc: 100, pp: 15, status: 'BRN', statusChance: 10 },
    fire_blast:    { id: 'fire_blast',    name: 'Fire Blast',    type: 'Fire',     cat: 'special',  power: 110, acc: 85,  pp: 5,  status: 'BRN', statusChance: 10 },
    will_o_wisp:   { id: 'will_o_wisp',   name: 'Will-O-Wisp',   type: 'Fire',     cat: 'status',   power: 0,   acc: 85,  pp: 15, status: 'BRN', statusChance: 100 },

    // Water
    water_gun:     { id: 'water_gun',     name: 'Water Gun',     type: 'Water',    cat: 'special',  power: 40,  acc: 100, pp: 25 },
    bubble_beam:   { id: 'bubble_beam',   name: 'Bubble Beam',   type: 'Water',    cat: 'special',  power: 65,  acc: 100, pp: 20 },
    surf:          { id: 'surf',          name: 'Surf',          type: 'Water',    cat: 'special',  power: 90,  acc: 100, pp: 15 },
    crabhammer:    { id: 'crabhammer',    name: 'Crabhammer',    type: 'Water',    cat: 'physical', power: 90,  acc: 90,  pp: 10, highCrit: true },
    hydro_pump:    { id: 'hydro_pump',    name: 'Hydro Pump',    type: 'Water',    cat: 'special',  power: 110, acc: 80,  pp: 5 },

    // Grass
    vine_whip:     { id: 'vine_whip',     name: 'Vine Whip',     type: 'Grass',    cat: 'physical', power: 45,  acc: 100, pp: 25 },
    razor_leaf:    { id: 'razor_leaf',    name: 'Razor Leaf',    type: 'Grass',    cat: 'physical', power: 55,  acc: 95,  pp: 25, highCrit: true },
    mega_drain:    { id: 'mega_drain',    name: 'Mega Drain',    type: 'Grass',    cat: 'special',  power: 60,  acc: 100, pp: 15, drainPct: 50 },
    energy_ball:   { id: 'energy_ball',   name: 'Leaf Storm',    type: 'Grass',    cat: 'special',  power: 90,  acc: 100, pp: 10 },
    sleep_powder:  { id: 'sleep_powder',  name: 'Sleep Powder',  type: 'Grass',    cat: 'status',   power: 0,   acc: 75,  pp: 15, status: 'SLP', statusChance: 100 },

    // Electric
    thunder_shock: { id: 'thunder_shock', name: 'Thunder Shock', type: 'Electric', cat: 'special',  power: 40,  acc: 100, pp: 30, status: 'PAR', statusChance: 10 },
    spark:         { id: 'spark',         name: 'Spark',         type: 'Electric', cat: 'physical', power: 65,  acc: 100, pp: 20, status: 'PAR', statusChance: 25 },
    thunderbolt:   { id: 'thunderbolt',   name: 'Thunderbolt',   type: 'Electric', cat: 'special',  power: 90,  acc: 100, pp: 15, status: 'PAR', statusChance: 10 },
    thunder_wave:  { id: 'thunder_wave',  name: 'Thunder Wave',  type: 'Electric', cat: 'status',   power: 0,   acc: 90,  pp: 20, status: 'PAR', statusChance: 100 },

    // Bug
    string_shot:   { id: 'string_shot',   name: 'String Shot',   type: 'Bug',      cat: 'status',   power: 0,   acc: 95,  pp: 40, statChange: { target: 'foe', stat: 'spe', delta: -1 } },
    bug_bite:      { id: 'bug_bite',      name: 'Bug Bite',      type: 'Bug',      cat: 'physical', power: 45,  acc: 100, pp: 25 },
    pin_missile:   { id: 'pin_missile',   name: 'Twineedle',     type: 'Bug',      cat: 'physical', power: 65,  acc: 100, pp: 20, status: 'PSN', statusChance: 20 },
    silver_wind:   { id: 'silver_wind',   name: 'Signal Beam',   type: 'Bug',      cat: 'special',  power: 75,  acc: 100, pp: 15 },
    x_scissor:     { id: 'x_scissor',     name: 'X-Scissor',     type: 'Bug',      cat: 'physical', power: 80,  acc: 100, pp: 15 },

    // Flying
    gust:          { id: 'gust',          name: 'Gust',          type: 'Flying',   cat: 'special',  power: 40,  acc: 100, pp: 35 },
    peck:          { id: 'peck',          name: 'Peck',          type: 'Flying',   cat: 'physical', power: 40,  acc: 100, pp: 35 },
    wing_attack:   { id: 'wing_attack',   name: 'Wing Attack',   type: 'Flying',   cat: 'physical', power: 60,  acc: 100, pp: 35 },
    drill_peck:    { id: 'drill_peck',    name: 'Drill Peck',    type: 'Flying',   cat: 'physical', power: 80,  acc: 100, pp: 20 },
    air_slash:     { id: 'air_slash',     name: 'Air Slash',     type: 'Flying',   cat: 'special',  power: 75,  acc: 95,  pp: 15 },

    // Poison
    poison_sting:  { id: 'poison_sting',  name: 'Poison Sting',  type: 'Poison',   cat: 'physical', power: 35,  acc: 100, pp: 35, status: 'PSN', statusChance: 30 },
    acid:          { id: 'acid',          name: 'Acid',          type: 'Poison',   cat: 'special',  power: 45,  acc: 100, pp: 30 },
    sludge:        { id: 'sludge',        name: 'Sludge',        type: 'Poison',   cat: 'special',  power: 65,  acc: 100, pp: 20, status: 'PSN', statusChance: 30 },
    sludge_bomb:   { id: 'sludge_bomb',   name: 'Sludge Bomb',   type: 'Poison',   cat: 'special',  power: 90,  acc: 100, pp: 10, status: 'PSN', statusChance: 30 },
    poison_powder: { id: 'poison_powder', name: 'Poison Powder', type: 'Poison',   cat: 'status',   power: 0,   acc: 80,  pp: 35, status: 'PSN', statusChance: 100 },

    // Ground
    mud_slap:      { id: 'mud_slap',      name: 'Mud-Slap',      type: 'Ground',   cat: 'special',  power: 40,  acc: 100, pp: 25 },
    dig_move:      { id: 'dig_move',      name: 'Bulldoze',      type: 'Ground',   cat: 'physical', power: 65,  acc: 100, pp: 20 },
    earthquake:    { id: 'earthquake',    name: 'Earthquake',    type: 'Ground',   cat: 'physical', power: 100, acc: 100, pp: 10 },

    // Rock
    rock_throw:    { id: 'rock_throw',    name: 'Rock Throw',    type: 'Rock',     cat: 'physical', power: 50,  acc: 95,  pp: 20 },
    rock_slide:    { id: 'rock_slide',    name: 'Rock Slide',    type: 'Rock',     cat: 'physical', power: 75,  acc: 90,  pp: 10 },

    // Fighting
    karate_chop:   { id: 'karate_chop',   name: 'Karate Chop',   type: 'Fighting', cat: 'physical', power: 50,  acc: 100, pp: 25, highCrit: true },
    low_kick:      { id: 'low_kick',      name: 'Brick Break',   type: 'Fighting', cat: 'physical', power: 75,  acc: 100, pp: 15 },
    cross_chop:    { id: 'cross_chop',    name: 'Cross Chop',    type: 'Fighting', cat: 'physical', power: 100, acc: 80,  pp: 5,  highCrit: true },

    // Psychic
    confusion:     { id: 'confusion',     name: 'Confusion',     type: 'Psychic',  cat: 'special',  power: 50,  acc: 100, pp: 25 },
    psybeam:       { id: 'psybeam',       name: 'Psybeam',       type: 'Psychic',  cat: 'special',  power: 65,  acc: 100, pp: 20 },
    psychic:       { id: 'psychic',       name: 'Psychic',       type: 'Psychic',  cat: 'special',  power: 90,  acc: 100, pp: 10 },
    hypnosis:      { id: 'hypnosis',      name: 'Hypnosis',      type: 'Psychic',  cat: 'status',   power: 0,   acc: 65,  pp: 20, status: 'SLP', statusChance: 100 },
    agility:       { id: 'agility',       name: 'Agility',       type: 'Psychic',  cat: 'status',   power: 0,   acc: 100, pp: 30, statChange: { target: 'self', stat: 'spe', delta: 2 } },
    rest:          { id: 'rest',          name: 'Rest',          type: 'Psychic',  cat: 'status',   power: 0,   acc: 100, pp: 10, healPct: 100, selfSleep: true },

    // Ice
    aurora_beam:   { id: 'aurora_beam',   name: 'Aurora Beam',   type: 'Ice',      cat: 'special',  power: 65,  acc: 100, pp: 20 },
    ice_beam:      { id: 'ice_beam',      name: 'Ice Beam',      type: 'Ice',      cat: 'special',  power: 90,  acc: 100, pp: 10, status: 'FRZ', statusChance: 10 },

    // Ghost / Dark / Dragon / Steel / Fairy
    lick:          { id: 'lick',          name: 'Lick',          type: 'Ghost',    cat: 'physical', power: 35,  acc: 100, pp: 30, status: 'PAR', statusChance: 30 },
    shadow_ball:   { id: 'shadow_ball',   name: 'Shadow Ball',   type: 'Ghost',    cat: 'special',  power: 80,  acc: 100, pp: 15 },
    bite:          { id: 'bite',          name: 'Bite',          type: 'Dark',     cat: 'physical', power: 60,  acc: 100, pp: 25 },
    dragon_breath: { id: 'dragon_breath', name: 'Dragon Breath', type: 'Dragon',   cat: 'special',  power: 65,  acc: 100, pp: 20, status: 'PAR', statusChance: 25 },
    dragon_claw:   { id: 'dragon_claw',   name: 'Dragon Claw',   type: 'Dragon',   cat: 'physical', power: 85,  acc: 100, pp: 15 },
    metal_claw:    { id: 'metal_claw',    name: 'Metal Claw',    type: 'Steel',    cat: 'physical', power: 55,  acc: 95,  pp: 25 },
    moonblast:     { id: 'moonblast',     name: 'Moonblast',     type: 'Fairy',    cat: 'special',  power: 85,  acc: 100, pp: 15 }
  };

  // Type-tiered balanced learnsets (early / mid / late + utility) so removed gimmick moves are replaced with authentic same-type moves!
  const TYPE_PROGRESSION = {
    Normal:   [[1, 'tackle'], [1, 'growl'], [10, 'quick_attack'], [18, 'headbutt'], [28, 'body_slam']],
    Fire:     [[1, 'scratch'], [1, 'leer'], [7, 'ember'], [18, 'flame_wheel'], [28, 'flamethrower'], [40, 'fire_blast']],
    Water:    [[1, 'tackle'], [1, 'tail_whip'], [7, 'water_gun'], [18, 'bubble_beam'], [30, 'surf'], [42, 'hydro_pump']],
    Grass:    [[1, 'tackle'], [1, 'growl'], [7, 'vine_whip'], [15, 'sleep_powder'], [22, 'razor_leaf'], [34, 'energy_ball']],
    Electric: [[1, 'tackle'], [1, 'thunder_shock'], [10, 'thunder_wave'], [18, 'spark'], [30, 'thunderbolt']],
    Bug:      [[1, 'tackle'], [1, 'string_shot'], [8, 'bug_bite'], [16, 'poison_powder'], [24, 'pin_missile'], [32, 'x_scissor']],
    Flying:   [[1, 'peck'], [1, 'growl'], [10, 'gust'], [17, 'wing_attack'], [28, 'drill_peck']],
    Poison:   [[1, 'poison_sting'], [1, 'leer'], [12, 'acid'], [20, 'sludge'], [32, 'sludge_bomb']],
    Ground:   [[1, 'scratch'], [1, 'mud_slap'], [14, 'dig_move'], [24, 'rock_throw'], [34, 'earthquake']],
    Rock:     [[1, 'tackle'], [1, 'harden'], [11, 'rock_throw'], [22, 'dig_move'], [32, 'rock_slide']],
    Fighting: [[1, 'tackle'], [1, 'leer'], [10, 'karate_chop'], [22, 'low_kick'], [34, 'cross_chop']],
    Psychic:  [[1, 'confusion'], [1, 'hypnosis'], [18, 'psybeam'], [26, 'recover'], [34, 'psychic']],
    Ice:      [[1, 'headbutt'], [1, 'growl'], [14, 'aurora_beam'], [28, 'ice_beam']],
    Ghost:    [[1, 'lick'], [1, 'hypnosis'], [16, 'will_o_wisp'], [26, 'shadow_ball']],
    Dragon:   [[1, 'leer'], [1, 'quick_attack'], [14, 'dragon_breath'], [28, 'dragon_claw'], [38, 'surf']],
    Steel:    [[1, 'tackle'], [1, 'thunder_shock'], [14, 'metal_claw'], [24, 'spark'], [34, 'thunderbolt']],
    Fairy:    [[1, 'pound'], [1, 'sing'], [14, 'headbutt'], [26, 'moonblast'], [34, 'recover']]
  };

  // Signature Gen 1 Overrides (iconic FireRed identities!)
  const SIGNATURE_LEARNSETS = {
    10:  [[1, 'tackle'], [1, 'string_shot'], [9, 'bug_bite']],
    11:  [[1, 'harden'], [1, 'tackle'], [1, 'string_shot']],
    12:  [[1, 'confusion'], [1, 'gust'], [12, 'poison_powder'], [15, 'sleep_powder'], [22, 'silver_wind'], [30, 'psybeam']],
    13:  [[1, 'poison_sting'], [1, 'string_shot'], [9, 'bug_bite']],
    14:  [[1, 'harden'], [1, 'poison_sting'], [1, 'string_shot']],
    15:  [[1, 'poison_sting'], [1, 'bug_bite'], [16, 'pin_missile'], [26, 'agility'], [32, 'x_scissor']],
    16:  [[1, 'tackle'], [1, 'gust'], [12, 'quick_attack'], [20, 'wing_attack'], [30, 'air_slash']],
    17:  [[1, 'gust'], [1, 'quick_attack'], [18, 'wing_attack'], [28, 'air_slash']],
    18:  [[1, 'quick_attack'], [1, 'wing_attack'], [24, 'air_slash'], [36, 'drill_peck']],
    19:  [[1, 'tackle'], [1, 'tail_whip'], [7, 'quick_attack'], [14, 'bite'], [20, 'hyper_fang']],
    20:  [[1, 'quick_attack'], [1, 'bite'], [16, 'hyper_fang'], [28, 'body_slam']],
    25:  [[1, 'thunder_shock'], [1, 'growl'], [8, 'thunder_wave'], [12, 'quick_attack'], [20, 'spark'], [28, 'thunderbolt']],
    26:  [[1, 'thunder_wave'], [1, 'quick_attack'], [18, 'spark'], [26, 'thunderbolt'], [36, 'body_slam']],
    35:  [[1, 'pound'], [1, 'sing'], [14, 'moonblast'], [24, 'body_slam'], [32, 'recover']],
    36:  [[1, 'sing'], [1, 'moonblast'], [22, 'body_slam'], [30, 'recover']],
    39:  [[1, 'pound'], [1, 'sing'], [16, 'body_slam'], [26, 'moonblast']],
    43:  [[1, 'vine_whip'], [1, 'poison_powder'], [14, 'sleep_powder'], [18, 'mega_drain'], [28, 'acid']],
    46:  [[1, 'scratch'], [1, 'bug_bite'], [13, 'sleep_powder'], [20, 'mega_drain'], [28, 'slash']],
    47:  [[1, 'bug_bite'], [1, 'sleep_powder'], [20, 'mega_drain'], [26, 'x_scissor'], [32, 'slash']],
    63:  [[1, 'confusion'], [1, 'hypnosis'], [12, 'psybeam']],
    92:  [[1, 'lick'], [1, 'hypnosis'], [14, 'will_o_wisp'], [24, 'shadow_ball'], [32, 'sludge_bomb']],
    98:  [[1, 'water_gun'], [1, 'leer'], [16, 'bubble_beam'], [26, 'crabhammer']],
    99:  [[1, 'bubble_beam'], [1, 'leer'], [24, 'crabhammer'], [32, 'body_slam']],
    123: [[1, 'quick_attack'], [1, 'leer'], [14, 'wing_attack'], [22, 'slash'], [28, 'x_scissor'], [34, 'swords_dance']],
    127: [[1, 'scratch'], [1, 'swords_dance'], [18, 'low_kick'], [26, 'x_scissor'], [34, 'body_slam']],
    129: [[1, 'splash'], [15, 'tackle']],
    130: [[1, 'bite'], [1, 'water_gun'], [20, 'surf'], [26, 'dragon_breath'], [34, 'hydro_pump']],
    131: [[1, 'water_gun'], [1, 'sing'], [18, 'aurora_beam'], [26, 'surf'], [32, 'ice_beam']],
    132: [[1, 'tackle'], [1, 'quick_attack']],
    133: [[1, 'tackle'], [1, 'tail_whip'], [10, 'quick_attack'], [18, 'bite'], [26, 'take_down']],
    143: [[1, 'headbutt'], [1, 'rest'], [22, 'body_slam'], [32, 'earthquake']]
  };

  for (const sp of PokeEco.Regions.roster) {
    const s = sp.stats;
    BASE_STATS[sp.id] = [s.hp,s.attack,s.defense,s['special-attack'],s['special-defense'],s.speed];
    // Keep the game's compact move book. Prefer the species' supported level moves.
    const book = sp.learn.filter(([,id]) => MOVES[id]);
    const fallback = TYPE_PROGRESSION[sp.types[0]] || TYPE_PROGRESSION.Normal;
    if (!book.some(([level,id])=>level<=5 && MOVES[id].power)) book.unshift([1,'tackle']);
    if (book.length < 5) book.push(...fallback.filter(([,id])=>!book.some(pair=>pair[1]===id)));
    SIGNATURE_LEARNSETS[sp.id] = book;
  }

  function getMoveLibrary(species, level) {
    const lv = Math.max(1, Number(level) || 5);
    const sp = species || { id: 1, types: ['Normal'] };
    let pool = [];
    if (SIGNATURE_LEARNSETS[sp.id]) {
      pool = SIGNATURE_LEARNSETS[sp.id].slice();
    } else {
      const types = Array.isArray(sp.types) && sp.types.length ? sp.types : ['Normal'];
      const primary = TYPE_PROGRESSION[types[0]] || TYPE_PROGRESSION.Normal;
      pool = primary.slice();
      if (types[1] && TYPE_PROGRESSION[types[1]]) {
        const sec = TYPE_PROGRESSION[types[1]];
        // Blend 2 signature moves from secondary typing at appropriate level thresholds
        if (sec[2]) pool.push([Math.max(10, sec[2][0]), sec[2][1]]);
        if (sec[sec.length - 1]) pool.push([Math.max(24, sec[sec.length - 1][0]), sec[sec.length - 1][1]]);
      }
    }
    const add=(ids,level,move)=>{if(ids.includes(sp.id))pool.push([level,move]);};
    add([27,28,52,53,56,57,190,215,216,217,263,264,288],15,'fury_swipes');
    if(sp.abilities?.some(a=>a.name==='Skill Link'))pool.push([21,'fury_swipes']);
    add([76,95,143,205,208,297,304,305,306,376],31,'heavy_slam');
    add([25,26,63,64,65,96,97,122,152,153,154,177,178,196,280,281,282],22,'reflect');
    add([6,66,67,68,107,126,181,257,297],26,'fire_punch');
    add([74,75,76,100,101,109,110,204,205],40,'explosion');
    add([58,59,228,229,261,262,293,294,295],18,'roar');
    pool.sort(function (a, b) { return a[0] - b[0]; });
    const unlocked = [];
    const seen = {};
    pool.forEach(function (pair) {
      const minLv = pair[0];
      const mid = pair[1];
      if (minLv <= lv && MOVES[mid] && !seen[mid]) {
        seen[mid] = true;
        unlocked.push(mid);
      }
    });
    if (!unlocked.length) unlocked.push('tackle');
    return unlocked.map(function (mid) {
      const m = MOVES[mid];
      return { id: mid, pp: m.pp, maxPp: m.pp };
    });
  }

  PokeEco.CombatData = {
    BUG_CATCHER_SHEET_URL: BUG_CATCHER_SHEET_URL,
    TRAINER_NAMES: TRAINER_NAMES,
    BASE_STATS: BASE_STATS,
    TYPE_CHART: TYPE_CHART,
    MOVES: MOVES,
    getMoveLibrary,
    getLevelUpMoves: (sp,level)=>getMoveLibrary(sp,level).slice(-4)
  };
})(window);
