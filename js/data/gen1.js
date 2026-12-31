/* ==========================================================================
 * Pokémon Eco — Complete Gen 1 (151 Species) Ecological Dataset
 * Modern Typings (Fairy, Steel, Dark active from Day 1), True Heights (dm),
 * Catch Rates, Base XP, Evolutions, Biomes, OSM Hotspots & Ecological Tags.
 * ========================================================================== */
(function (global) {
  'use strict';

  const PokeEco = (global.PokeEco = global.PokeEco || {});

  // Compact tuple format expanded at load time into rich species objects:
  // [id, name, types, heightDm, stage, catchRate, baseXp, biomes, extras]
  // stage: 1=base, 2=mid/single-rare, 3=final, 0=legendary/mythical
  const RAW_GEN1 = [
    [1,'Bulbasaur',['Grass','Poison'],7,1,45,64,['forest','park','grassland'],{osm:['garden','orchard'],time:'day',evo:{to:2,level:16},flavor:'Basks in dappled forest sunlight to nourish the bulb on its back.'}],
    [2,'Ivysaur',['Grass','Poison'],10,2,45,142,['forest','park'],{osm:['garden','orchard'],time:'day',evo:{to:3,level:32},flavor:'Emits a sweet aroma from its swelling bud after warm rain.'}],
    [3,'Venusaur',['Grass','Poison'],20,3,45,236,['forest','park'],{osm:['garden'],time:'day',flavor:'Draws energy from bright sunbeams deep within mature woodlands.'}],
    [4,'Charmander',['Fire'],6,1,45,62,['mountain','grassland'],{temp:'hot',time:'day',evo:{to:5,level:16},dig:true,flavor:'Prefers warm rocky slopes and shelters its tail flame when it rains.'}],
    [5,'Charmeleon',['Fire'],11,2,45,142,['mountain'],{temp:'hot',time:'day',evo:{to:6,level:36},dig:true,flavor:'Prowls sun-baked crags and elevated ridges during heatwaves.'}],
    [6,'Charizard',['Fire','Flying'],17,3,45,240,['mountain'],{temp:'hot',time:'day',osm:['viewpoint'],dig:true,flavor:'Soars high above mountain peaks searching for thermal updrafts.'}],
    [7,'Squirtle',['Water'],5,1,45,63,['water','beach'],{osm:['fountain','pier'],evo:{to:8,level:16},dig:true,flavor:'Rests on mossy riverbanks and splashes happily in spring rain.'}],
    [8,'Wartortle',['Water'],10,2,45,142,['water','beach'],{osm:['pier'],evo:{to:9,level:36},dig:true,flavor:'Glides gracefully along clear lakeshores and quiet coves.'}],
    [9,'Blastoise',['Water'],16,3,45,239,['water','beach'],{osm:['pier'],dig:true,flavor:'Anchors itself along rocky coastlines against rolling surf.'}],
    [10,'Caterpie',['Bug'],3,1,255,39,['forest','park','grassland'],{osm:['orchard','tree'],time:'day',temp:'humid',evo:{to:11,level:7},flavor:'Clings to leafy park trees and feeds greedily after morning dew.'}],
    [11,'Metapod',['Bug'],7,2,120,72,['forest','park'],{osm:['tree','orchard'],time:'day',evo:{to:12,level:10},flavor:'Hangs motionless beneath shaded branches while hardening its shell.'}],
    [12,'Butterfree',['Bug','Flying'],11,3,45,178,['forest','park','grassland'],{osm:['garden','orchard'],time:'dawn',flavor:'Flutters between blooming gardens and dewy wildflower meadows at sunrise.'}],
    [13,'Weedle',['Bug','Poison'],3,1,255,39,['forest','park'],{osm:['tree'],time:'day',temp:'humid',evo:{to:14,level:7},flavor:'Forages through fallen leaves under dense woodland canopies.'}],
    [14,'Kakuna',['Bug','Poison'],6,2,120,72,['forest','park'],{osm:['tree'],time:'day',evo:{to:15,level:10},flavor:'Clusters near sturdy tree trunks, trembling slightly when disturbed.'}],
    [15,'Beedrill',['Bug','Poison'],10,3,45,178,['forest','park'],{osm:['orchard'],time:'day',flavor:'Patrols sunlit clearings and orchard borders with brisk buzzing.'}],
    [16,'Pidgey',['Normal','Flying'],3,1,255,50,['park','city','grassland','forest'],{osm:['viewpoint','tree'],time:'day',evo:{to:17,level:18},flavor:'A year-round neighborhood staple that forages calmly along footpaths.'}],
    [17,'Pidgeotto',['Normal','Flying'],11,2,120,122,['forest','park','grassland'],{osm:['viewpoint'],time:'day',evo:{to:18,level:36},flavor:'Circles wide park territories riding crisp daytime breezes.'}],
    [18,'Pidgeot',['Normal','Flying'],15,3,45,216,['mountain','park','grassland'],{osm:['viewpoint'],time:'day',flavor:'Dives effortlessly on windy afternoons over open overlooks.'}],
    [19,'Rattata',['Normal'],3,1,255,51,['city','grassland','park'],{time:'night',evo:{to:20,level:20},dig:true,flavor:'Darts along city curbs and alleyways, especially active after dark.'}],
    [20,'Raticate',['Normal'],7,2,127,145,['city','grassland'],{time:'night',dig:true,flavor:'Gnaws tough urban structures and patrols quiet streets at night.'}],
    [21,'Spearow',['Normal','Flying'],3,1,255,52,['grassland','mountain'],{osm:['viewpoint'],time:'day',evo:{to:22,level:20},flavor:'Flocks across open grasslands and breezy hilltop trails.'}],
    [22,'Fearow',['Normal','Flying'],12,2,90,155,['mountain','grassland'],{osm:['viewpoint'],time:'day',flavor:'Glides for hours on high-altitude thermals above cliffs and ridges.'}],
    [23,'Ekans',['Poison'],20,1,255,58,['grassland','wetland'],{temp:'hot',time:'day',evo:{to:24,level:22},dig:true,flavor:'Slithers silently through tall meadow grass and basks on warm stones.'}],
    [24,'Arbok',['Poison'],35,2,90,157,['grassland','wetland'],{temp:'hot',dig:true,flavor:'Coils in dry scrubland and marsh reeds during warm afternoons.'}],
    [25,'Pikachu',['Electric'],4,1,190,112,['park','forest','city'],{osm:['dog_park','playground','power'],time:'day',evo:{to:26,stone:'thunder'},dig:true,flavor:'Stores static electricity in its cheeks, lively before rainstorms.'}],
    [26,'Raichu',['Electric'],8,2,75,218,['city','park'],{osm:['power'],dig:true,flavor:'Discharges excess voltage into damp ground during summer storms.'}],
    [27,'Sandshrew',['Ground'],6,1,255,60,['beach','grassland'],{temp:'hot',time:'day',evo:{to:28,level:22},dig:true,flavor:'Burrows into dry sandbanks and dusty hillside trails.'}],
    [28,'Sandslash',['Ground'],10,2,90,158,['beach','grassland'],{temp:'hot',dig:true,flavor:'Carves deep tunnels beneath sandy dunes and rocky outcrops.'}],
    [29,'Nidoran♀',['Poison'],4,1,235,55,['grassland','park'],{time:'day',evo:{to:30,level:16},dig:true,flavor:'Grazes cautiously in grassy clearings, ears twitching at footsteps.'}],
    [30,'Nidorina',['Poison'],8,2,120,128,['grassland'],{evo:{to:31,stone:'moon'},dig:true,flavor:'Watches over burrows nestled at the edge of quiet meadows.'}],
    [31,'Nidoqueen',['Poison','Ground'],13,3,45,227,['grassland','mountain'],{dig:true,flavor:'Armored in tough scales, it fiercely protects its hillside den.'}],
    [32,'Nidoran♂',['Poison'],5,1,235,55,['grassland','park'],{time:'day',evo:{to:33,level:16},dig:true,flavor:'Rotates large ears to listen for movement across open lawns.'}],
    [33,'Nidorino',['Poison'],9,2,120,128,['grassland'],{evo:{to:34,stone:'moon'},dig:true,flavor:'Charges playfully across rocky fields when feeling energetic.'}],
    [34,'Nidoking',['Poison','Ground'],14,3,45,227,['mountain','grassland'],{dig:true,flavor:'Commands rocky territories with earth-shaking steps.'}],
    [35,'Clefairy',['Fairy'],6,1,150,113,['mountain','park'],{moon:'full',time:'night',osm:['cinema'],evo:{to:36,stone:'moon'},dig:true,flavor:'A nocturnal Mt. Moon native that emerges only at night and dances in shimmering rings on Full Moons.'}],
    [36,'Clefable',['Fairy'],13,2,25,217,['mountain'],{moon:'full',time:'night',flavor:'A shy nocturnal mountain wanderer drawn to high peaks and bright Full Moons.'}],
    [37,'Vulpix',['Fire'],6,1,190,60,['park','forest'],{osm:['dog_park','playground'],time:'dusk',temp:'hot',evo:{to:38,stone:'fire'},dig:true,flavor:'Trots gracefully through warm twilight park paths with curling flame tails.'}],
    [38,'Ninetales',['Fire'],11,2,75,177,['forest','mountain'],{time:'dusk',temp:'hot',dig:true,flavor:'A mystical, long-lived guardian spotted rarely on warm twilight ridges.'}],
    [39,'Jigglypuff',['Normal','Fairy'],5,1,170,95,['city','park'],{osm:['cinema','playground'],time:'dusk',evo:{to:40,stone:'moon'},dig:true,flavor:'Hums soft melodies near theaters, plazas, and glowing dusk parks.'}],
    [40,'Wigglytuff',['Normal','Fairy'],10,2,50,196,['city','park'],{osm:['cinema'],dig:true,flavor:'Its plush fur puffs up in damp breezes outside neighborhood venues.'}],
    [41,'Zubat',['Poison','Flying'],8,1,255,49,['cave','city','park','forest','mountain','grassland'],{time:'night',osm:['tunnel','cave_entrance'],evo:{to:42,level:22},flavor:'Swarms the night sky across caves, towns, parks, and mountain trails after sunset.'}],
    [42,'Golbat',['Poison','Flying'],16,2,90,159,['cave','mountain'],{time:'night',osm:['cave_entrance','tunnel'],flavor:'Swoops silently across moonlit cliffs and deep cavern mouths.'}],
    [43,'Oddish',['Grass','Poison'],5,1,255,64,['forest','park','grassland'],{time:'night',osm:['garden'],evo:{to:44,level:21},flavor:'Nocturnal—uproots itself at sunset to wander moonlit soil.'}],
    [44,'Gloom',['Grass','Poison'],8,2,120,138,['forest','wetland'],{time:'night',osm:['garden'],evo:{to:45,stone:'leaf'},flavor:'Thrives in humid midnight woods where its heavy scent lingers.'}],
    [45,'Vileplume',['Grass','Poison'],12,3,45,221,['forest','wetland'],{time:'night',osm:['garden'],flavor:'Unfurls massive spotted petals deep within misty nocturnal groves.'}],
    [46,'Paras',['Bug','Grass'],3,1,190,57,['forest','cave','wetland'],{osm:['cave_entrance'],temp:'humid',evo:{to:47,level:24},dig:true,flavor:'Burrows into damp woodland roots and mossy cave floors.'}],
    [47,'Parasect',['Bug','Grass'],10,2,75,142,['forest','cave','wetland'],{osm:['cave_entrance'],temp:'humid',dig:true,flavor:'Dwells in dark, humid hollows beneath towering forest canopies.'}],
    [48,'Venonat',['Bug','Poison'],10,1,190,61,['forest','grassland'],{time:'night',temp:'humid',evo:{to:49,level:31},flavor:'Drawn toward glowing park lamps and humid night air.'}],
    [49,'Venomoth',['Bug','Poison'],15,2,75,158,['forest'],{time:'night',temp:'humid',flavor:'Glides silently between trees under warm summer streetlights.'}],
    [50,'Diglett',['Ground'],2,1,255,53,['cave','grassland'],{osm:['tunnel'],evo:{to:51,level:26},dig:true,flavor:'Pokes its nose out from loose soil and shaded underpasses.'}],
    [51,'Dugtrio',['Ground'],7,2,50,149,['cave'],{osm:['tunnel'],dig:true,flavor:'Three synchronized diggers churning deep underground burrows.'}],
    [52,'Meowth',['Normal'],4,1,255,58,['city','park'],{time:'night',osm:['cafe','cinema','recycling'],evo:{to:53,level:28},dig:true,flavor:'Loves shiny coins, bustling cafés, and prowling city streets after dark.'}],
    [53,'Persian',['Normal'],10,2,90,154,['city'],{time:'night',osm:['cafe'],dig:true,flavor:'Strides with quiet elegance along lamp-lit urban avenues.'}],
    [54,'Psyduck',['Water'],8,1,190,64,['water','wetland'],{osm:['fountain'],evo:{to:55,level:33},dig:true,flavor:'Waddles dreamily beside ponds, marshes, and splashing city fountains.'}],
    [55,'Golduck',['Water'],17,2,75,175,['water','wetland'],{osm:['pier'],dig:true,flavor:'Slices effortlessly through fast-moving rivers at twilight.'}],
    [56,'Mankey',['Fighting'],5,1,190,61,['grassland','forest'],{osm:['pitch','tree'],time:'day',evo:{to:57,level:28},dig:true,flavor:'Leaps energetically around hillside trees and neighborhood sports tracks.'}],
    [57,'Primeape',['Fighting'],10,2,75,159,['grassland','forest'],{osm:['pitch'],dig:true,flavor:'Keeps up an unstoppable pace near rocky passes and training grounds.'}],
    [58,'Growlithe',['Fire'],7,1,190,70,['park','city','grassland'],{osm:['dog_park','playground'],time:'dusk',evo:{to:59,stone:'fire'},dig:true,flavor:'Loyal and playful, trotting excitedly through parks during sunset walks.'}],
    [59,'Arcanine',['Fire'],19,2,75,194,['grassland'],{behavior:'runner',dig:true,flavor:'A legendary runner that dashes across wide plains like the wind.'}],
    [60,'Poliwag',['Water'],6,1,255,60,['water','wetland'],{osm:['fountain'],evo:{to:61,level:25},dig:true,flavor:'Bobs along shallow pond edges and reed-filled marshes after rain.'}],
    [61,'Poliwhirl',['Water'],10,2,120,135,['water','wetland'],{evo:{to:62,stone:'water'},dig:true,flavor:'Prefers damp rainy walks where its slick skin stays glistening.'}],
    [62,'Poliwrath',['Water','Fighting'],13,3,45,230,['water','wetland'],{dig:true,flavor:'A tireless swimmer capable of crossing frigid coastal currents.'}],
    [63,'Abra',['Psychic'],9,1,200,62,['city','park'],{behavior:'shy',osm:['library','university','bench','clock','ruins'],evo:{to:64,level:16},flavor:'Sleeps 18 hours a day—only stillness coaxes it near; fast motion spooks it.'}],
    [64,'Kadabra',['Psychic'],13,2,100,140,['city'],{osm:['library','university','clock'],evo:{to:65,trade:true},flavor:'Radiates faint psychic static near quiet campuses and clock towers.'}],
    [65,'Alakazam',['Psychic'],15,3,50,225,['city'],{osm:['library','university'],flavor:'Possesses an extraordinary memory; classically evolved via offline NPC trade.'}],
    [66,'Machop',['Fighting'],8,1,180,61,['mountain'],{osm:['pitch'],evo:{to:67,level:28},dig:true,flavor:'Trains relentlessly along steep climbs, sports pitches, and gyms.'}],
    [67,'Machoke',['Fighting'],15,2,90,142,['mountain'],{osm:['pitch'],evo:{to:68,trade:true},dig:true,flavor:'Carries heavy boulders on mountain trails with cheerful discipline.'}],
    [68,'Machamp',['Fighting'],16,3,45,227,['mountain'],{osm:['pitch'],dig:true,flavor:'Four powerful arms honed on high slopes; classically evolved via NPC trade.'}],
    [69,'Bellsprout',['Grass','Poison'],7,1,255,60,['forest','park','wetland'],{osm:['orchard','garden'],time:'dawn',evo:{to:70,level:21},flavor:'Sways like a slender sapling in misty morning orchards and dewy parks.'}],
    [70,'Weepinbell',['Grass','Poison'],10,2,120,137,['forest','wetland'],{osm:['orchard'],evo:{to:71,stone:'leaf'},flavor:'Hooks onto leafy limbs to ambush passing insects in dense woods.'}],
    [71,'Victreebel',['Grass','Poison'],17,3,45,221,['forest','wetland'],{osm:['garden'],flavor:'Draws curious travelers deep into lush overgrown thickets.'}],
    [72,'Tentacool',['Water','Poison'],9,1,190,67,['water','beach'],{osm:['pier'],evo:{to:73,level:30},flavor:'Drifts like clear glass along coastal piers and tidal channels.'}],
    [73,'Tentacruel',['Water','Poison'],16,2,60,180,['water','beach'],{osm:['pier'],flavor:'Rises from deep harbor waters when coastal storms roll in.'}],
    [74,'Geodude',['Rock','Ground'],4,1,255,60,['mountain','cave'],{osm:['cave_entrance','tunnel'],evo:{to:75,level:25},dig:true,flavor:'Blends right into gravel trails, rocky outcrops, and cave entrances.'}],
    [75,'Graveler',['Rock','Ground'],10,2,120,137,['mountain','cave'],{osm:['cave_entrance'],evo:{to:76,trade:true},dig:true,flavor:'Rolls happily down steep highland slopes without a care.'}],
    [76,'Golem',['Rock','Ground'],14,3,45,223,['mountain','cave'],{dig:true,flavor:'Sheds its stone shell once a year on high ridges; evolves via NPC trade.'}],
    [77,'Ponyta',['Fire'],10,1,190,82,['grassland'],{behavior:'runner',time:'dawn',temp:'hot',evo:{to:78,level:40},flavor:'Gallops alongside morning joggers across golden sunrise grasslands.'}],
    [78,'Rapidash',['Fire'],17,2,60,175,['grassland'],{behavior:'runner',time:'dusk',temp:'hot',flavor:'Races the sunset wind in blazing strides whenever it spots a fast traveler.'}],
    [79,'Slowpoke',['Water','Psychic'],12,1,190,63,['water','wetland','beach'],{behavior:'shy',osm:['bench'],evo:{to:80,level:37},dig:true,flavor:'Dangles its tail lazily in calm water, completely unhurried by time.'}],
    [80,'Slowbro',['Water','Psychic'],16,2,75,172,['water','beach','wetland'],{osm:['pier'],dig:true,flavor:'Wanders tranquil shorelines in dreamy harmony with its Shellder.'}],
    [81,'Magnemite',['Electric','Steel'],3,1,190,65,['city'],{osm:['power','lighthouse'],evo:{to:82,level:30},flavor:'Hovers quietly near power substations, rail lines, and industrial districts.'}],
    [82,'Magneton',['Electric','Steel'],10,2,60,163,['city'],{osm:['power'],flavor:'Three linked units humming louder during thunderstorms and snowfall.'}],
    [83,"Farfetch'd",['Normal','Flying'],8,2,45,132,['wetland','grassland'],{osm:['orchard'],time:'dawn',flavor:'Carries a prized green leek near marshlands and orchards at first light.'}],
    [84,'Doduo',['Normal','Flying'],14,1,190,62,['grassland'],{behavior:'runner',time:'dawn',evo:{to:85,level:31},flavor:'Sprints across wide morning meadows, drawn to brisk dawn runners.'}],
    [85,'Dodrio',['Normal','Flying'],18,2,45,165,['grassland'],{behavior:'runner',flavor:'Three vigilant heads scanning the horizon at full stride.'}],
    [86,'Seel',['Water'],11,1,190,65,['water','beach'],{temp:'cold',osm:['pier'],evo:{to:87,level:34},flavor:'Loves chilly coastlines and cold snaps below 8°C near open water.'}],
    [87,'Dewgong',['Water','Ice'],17,2,75,166,['water','beach'],{temp:'cold',osm:['pier'],flavor:'Glides gracefully through icy spray and winter coastal fog.'}],
    [88,'Grimer',['Poison'],9,1,190,65,['city','wetland'],{osm:['industrial','recycling'],evo:{to:89,level:38},flavor:'Oozes near recycling hubs, industrial lots, and murky ditches.'}],
    [89,'Muk',['Poison'],12,2,75,175,['wetland'],{osm:['industrial','recycling'],flavor:'Rarely seen outside heavily industrialized zones on overcast days.'}],
    [90,'Shellder',['Water'],3,1,190,61,['beach','water'],{temp:'cold',osm:['pier'],evo:{to:91,stone:'water'},flavor:'Burrows into wet beach sand and clings to timber pier pilings.'}],
    [91,'Cloyster',['Water','Ice'],15,2,60,184,['beach','water'],{temp:'cold',osm:['pier'],flavor:'Snaps shut in chilly surf, its armored shell harder than diamond.'}],
    [92,'Gastly',['Ghost','Poison'],13,1,190,62,['city','cave'],{time:'night',moon:'new',osm:['cemetery','ruins'],evo:{to:93,level:25},flavor:'Drifts like twilight mist through quiet cemeteries and foggy streets.'}],
    [93,'Haunter',['Ghost','Poison'],16,2,90,142,['city','cave'],{time:'night',moon:'new',osm:['cemetery'],evo:{to:94,trade:true},flavor:'Flickers in the shadows on New Moon nights and fog-wrapped blocks.'}],
    [94,'Gengar',['Ghost','Poison'],15,3,45,225,['city'],{time:'night',moon:'new',osm:['cemetery'],flavor:'Hides playfully in streetlamp shadows; classically evolved via NPC trade.'}],
    [95,'Onix',['Rock','Ground'],88,2,45,77,['mountain','cave'],{osm:['cave_entrance'],dig:true,flavor:'A towering 8.8m stone serpent tunneling beneath rocky bluffs and caves.'}],
    [96,'Drowzee',['Psychic'],10,1,190,66,['city'],{time:'night',osm:['library','clock'],evo:{to:97,level:26},flavor:'Wanders quietly near clock towers and late-night libraries.'}],
    [97,'Hypno',['Psychic'],16,2,75,169,['city','forest'],{time:'night',osm:['clock'],flavor:'Swings its gleaming pendulum beneath hazy streetlights.'}],
    [98,'Krabby',['Water'],4,1,225,65,['beach','water'],{osm:['pier'],evo:{to:99,level:28},dig:true,flavor:'Scuttles sideways across sandy beaches blowing foamy bubbles.'}],
    [99,'Kingler',['Water'],13,2,60,166,['beach','water'],{osm:['pier'],dig:true,flavor:'Waves its oversized pincer proudly along rocky tide pools.'}],
    [100,'Voltorb',['Electric'],5,1,190,66,['city'],{osm:['power','industrial'],evo:{to:101,level:30},flavor:'Mistaken for a dropped Item Ball near power grids and charging stations.'}],
    [101,'Electrode',['Electric'],12,2,60,172,['city'],{osm:['power','industrial'],flavor:'Rolls swiftly along electrical corridors when storm clouds gather.'}],
    [102,'Exeggcute',['Grass','Psychic'],4,1,90,65,['forest','park','beach','desert'],{osm:['tree','orchard','garden'],time:'day',temp:'hot',evo:{to:103,stone:'leaf'},flavor:'Six telepathic seeds thriving in warm sunlit groves, sandy beaches, and palm oases.'}],
    [103,'Exeggutor',['Grass','Psychic'],20,2,45,186,['forest','beach','desert','park'],{osm:['garden'],time:'day',temp:'hot',flavor:'Towers over warm sunlit beaches, desert oases, and tropical groves.'}],
    [104,'Cubone',['Ground'],4,1,190,64,['mountain','cave'],{osm:['cemetery','ruins'],evo:{to:105,level:28},dig:true,flavor:'Gazes quietly at the night sky near ancient ruins and memorials.'}],
    [105,'Marowak',['Ground'],10,2,75,149,['mountain','cave'],{osm:['ruins','cemetery'],dig:true,flavor:'Guards ancestral stones with resolute courage and a carved bone.'}],
    [106,'Hitmonlee',['Fighting'],15,2,45,159,['grassland'],{osm:['pitch'],flavor:'Practices high-flying kicks beside athletic tracks and gyms.'}],
    [107,'Hitmonchan',['Fighting'],14,2,45,159,['grassland'],{osm:['pitch'],flavor:'Throws lightning-fast combinations near neighborhood fitness centers.'}],
    [108,'Lickitung',['Normal'],12,2,45,77,['grassland'],{osm:['cafe'],dig:true,flavor:'Explores unfamiliar berries and bakery aromas with its long tongue.'}],
    [109,'Koffing',['Poison'],6,1,190,68,['city'],{osm:['industrial','recycling'],evo:{to:110,level:35},flavor:'Floats buoyantly around factories, recycling spots, and cloudy skies.'}],
    [110,'Weezing',['Poison'],12,2,60,172,['industrial'],{osm:['industrial'],flavor:'Twin smog chambers drifting slowly over industrial rooftops.'}],
    [111,'Rhyhorn',['Ground','Rock'],10,1,120,69,['mountain','grassland'],{behavior:'safari',evo:{to:112,level:42},dig:true,flavor:'Charges straight across rocky foothills and wide savanna-like parks.'}],
    [112,'Rhydon',['Ground','Rock'],19,2,60,170,['mountain'],{dig:true,flavor:'Its drill horn carves effortlessly through highland stone.'}],
    [113,'Chansey',['Normal'],11,3,30,395,['city','park'],{osm:['hospital'],behavior:'incense',flavor:'An ultra-rare bringer of kindness spotted near hospitals or on long walks.'}],
    [114,'Tangela',['Grass'],10,2,45,87,['forest','grassland'],{osm:['orchard','garden'],time:'day',flavor:'Tangles of deep blue vines rustling playfully in wild bushes.'}],
    [115,'Kangaskhan',['Normal'],22,3,45,172,['grassland'],{behavior:'safari',dig:true,flavor:'A protective 2.2m Safari rare glimpsed in sprawling open plains.'}],
    [116,'Horsea',['Water'],4,1,225,59,['water','beach'],{osm:['pier'],evo:{to:117,level:32},flavor:'Anchors its curled tail to sea grass along gentle sheltered shores.'}],
    [117,'Seadra',['Water'],12,2,75,154,['water','beach'],{osm:['pier'],flavor:'Darts backwards through swift currents beneath coastal marinas.'}],
    [118,'Goldeen',['Water'],6,1,225,64,['water'],{osm:['fountain'],evo:{to:119,level:33},flavor:'Swims like a flowing silk ribbon in clear park ponds and creeks.'}],
    [119,'Seaking',['Water'],13,2,60,158,['water'],{osm:['waterfall'],flavor:'Leaps vigorously upstream through rushing rivers in autumn.'}],
    [120,'Staryu',['Water'],8,1,225,68,['beach','water'],{time:'night',osm:['pier'],evo:{to:121,stone:'water'},flavor:'Pulses its crimson core in rhythm with twinkling stars on night beaches.'}],
    [121,'Starmie',['Water','Psychic'],11,2,60,182,['beach','water'],{time:'night',osm:['pier'],flavor:'Radiates mysterious geometric shimmer from deep harbor waters.'}],
    [122,'Mr. Mime',['Psychic','Fairy'],13,2,45,161,['city'],{osm:['cinema','library'],flavor:'Performs invisible pantomimes near theaters, plazas, and bookstores.'}],
    [123,'Scyther',['Bug','Flying'],15,3,45,175,['forest','grassland'],{behavior:'runner',time:'day',osm:['orchard'],flavor:'Blurs through windy meadows and orchards faster than the eye can track.'}],
    [124,'Jynx',['Ice','Psychic'],14,2,45,159,['glacier'],{temp:'cold',osm:['cinema'],flavor:'Sways rhythmically during cold snaps and crisp winter evenings.'}],
    [125,'Electabuzz',['Electric'],11,2,45,172,['industrial'],{osm:['power'],flavor:'Attracted to high-voltage substations and gathering thunderheads.'}],
    [126,'Magmar',['Fire'],13,2,45,173,['mountain'],{temp:'hot',flavor:'Radiates shimmering heat waves atop rocky peaks during hot spells.'}],
    [127,'Pinsir',['Bug'],15,3,45,175,['forest'],{behavior:'safari',time:'day',osm:['tree'],dig:true,flavor:'Grips sturdy woodland trunks on warm days; burrows at night to keep warm.'}],
    [128,'Tauros',['Normal'],14,3,45,172,['grassland'],{behavior:'safari',time:'day',flavor:'Thunders across wide grassy plains in energetic seasonal herds.'}],
    [129,'Magikarp',['Water'],9,1,255,40,['water','beach','wetland'],{osm:['fountain','waterfall','pier'],evo:{to:130,level:20},flavor:'Splashes tirelessly in nearly every puddle, pond, and river on Earth.'}],
    [130,'Gyarados',['Water','Flying'],65,3,45,189,['water','beach'],{osm:['waterfall','pier'],flavor:'A colossal 6.5m tempest dragon sighted over churning water in storms.'}],
    [131,'Lapras',['Water','Ice'],25,3,45,187,['water','beach'],{temp:'cold',osm:['pier'],flavor:'A gentle 2.5m voyager singing across chilly coastal bays and marinas.'}],
    [132,'Ditto',['Normal'],3,2,35,101,['city','grassland'],{behavior:'shy',flavor:'A master of camouflage quietly mimicking other creatures in plain sight.'}],
    [133,'Eevee',['Normal'],3,1,45,65,['park','city','grassland'],{behavior:'shy',time:'dusk',osm:['dog_park','bench'],evo:[{to:134,stone:'water'},{to:135,stone:'thunder'},{to:136,stone:'fire'}],dig:true,flavor:'A curious, shy companion most active during twilight walks near benches and parks.'}],
    [134,'Vaporeon',['Water'],10,3,45,184,['water','beach'],{osm:['fountain'],dig:true,flavor:'Melts seamlessly into clear rain puddles and serene lake water.'}],
    [135,'Jolteon',['Electric'],8,3,45,184,['industrial','grassland'],{osm:['power'],dig:true,flavor:'Crackles with playful static whenever storm winds pick up.'}],
    [136,'Flareon',['Fire'],9,3,45,184,['volcanic','grassland'],{temp:'hot',dig:true,flavor:'Fluffs its warm golden collar to stay cozy on crisp open trails.'}],
    [137,'Porygon',['Normal'],8,2,45,79,['city'],{osm:['library','university'],behavior:'incense',flavor:'A digital wanderer spotted near campuses, tech hubs, or while charging.'}],
    [138,'Omanyte',['Rock','Water'],4,2,45,71,['beach','mountain','cave'],{osm:['museum','ruins'],evo:{to:139,level:40},flavor:'An ancient spiral ammonite revived from Helix Fossils at museums.'}],
    [139,'Omastar',['Rock','Water'],10,3,45,173,['beach','water'],{osm:['museum'],flavor:'A prehistoric reef hunter rarely seen outside fossil research.'}],
    [140,'Kabuto',['Rock','Water'],5,2,45,71,['beach','mountain','cave'],{osm:['museum','ruins'],evo:{to:141,level:40},dig:true,flavor:'An armored ancient crawler revived from Dome Fossils.'}],
    [141,'Kabutops',['Rock','Water'],13,3,45,173,['beach','water'],{osm:['museum'],dig:true,flavor:'Slices cleanly through coastal surf with scythe-like forelimbs.'}],
    [142,'Aerodactyl',['Rock','Flying'],18,3,45,180,['mountain'],{osm:['museum','viewpoint'],flavor:'A prehistoric sky ruler revived from Old Amber atop windy heights.'}],
    [143,'Snorlax',['Normal'],21,3,25,189,['park','city','mountain'],{osm:['bridge','cafe'],flavor:'A giant 2.1m sleeper famed for napping across mapped bridges and cafés.'}],
    [144,'Articuno',['Ice','Flying'],17,0,3,261,['mountain'],{temp:'cold',osm:['viewpoint'],flavor:'Legendary frost bird drawn to bitter freezes and crystalline mountain air.'}],
    [145,'Zapdos',['Electric','Flying'],16,0,3,261,['mountain'],{osm:['power','viewpoint'],flavor:'Legendary thunder bird that descends when real thunderstorms roll overhead.'}],
    [146,'Moltres',['Fire','Flying'],20,0,3,261,['mountain'],{temp:'hot',osm:['viewpoint'],flavor:'Legendary flame bird gliding above scorching peaks and sunlit horizons.'}],
    [147,'Dratini',['Dragon'],18,2,45,60,['water'],{behavior:'shy',osm:['waterfall','bench'],evo:{to:148,level:30},flavor:'A shy water dragon glimpsed only by patient observers near rivers and waterfalls.'}],
    [148,'Dragonair',['Dragon'],40,3,45,147,['water','mountain'],{osm:['waterfall','viewpoint'],time:'dusk',evo:{to:149,level:55},flavor:'Its crystalline orbs shimmer softly at twilight when local weather is about to shift.'}],
    [149,'Dragonite',['Dragon','Flying'],22,3,45,270,['mountain','beach','water'],{osm:['viewpoint','lighthouse'],flavor:'Circles the globe on high winds, rescuing lost travelers near coasts and cliffs.'}],
    [150,'Mewtwo',['Psychic'],20,0,3,306,['city'],{osm:['university','museum'],flavor:'A solitary psychic legend awakened only by deep ecological mastery.'}],
    [151,'Mew',['Psychic'],4,0,45,270,['forest','park'],{osm:['ruins','garden'],flavor:'A playful mythic mirage seen only by trainers with pure curiosity.'}]
  ];

  // Biome & OSM Tag enrichment maps across all 151 Gen 1 species
  // (Splits 'water' into freshwater/saltwater and adds Desert, Farmland, Industrial, Glacier, Volcanic + 19 new OSM tags)
  const SALTWATER_IDS = { 7:1,8:1,9:1,72:1,73:1,79:1,80:1,86:1,87:1,90:1,91:1,98:1,99:1,116:1,117:1,120:1,121:1,129:1,130:1,131:1,134:1,138:1,139:1,140:1,141:1,149:1 };
  const FRESHWATER_IDS = { 7:1,8:1,9:1,54:1,55:1,60:1,61:1,62:1,79:1,80:1,98:1,118:1,119:1,129:1,130:1,134:1,147:1,148:1 };

  const EXTRA_BIOMES_BY_ID = {
    desert:     [4,5,21,22,23,24,27,28,50,51,56,58,74,77,102,103,104,105,111,112],
    farmland:   [10,12,16,19,21,29,32,37,52,58,69,77,78,83,84,85,102,115,128,133],
    industrial: [19,52,66,67,74,81,82,88,89,95,100,101,109,110,125,137],
    glacier:    [79,86,87,90,91,124,131,144],
    volcanic:   [4,5,6,37,38,58,59,74,75,77,78,95,111,112,126,136,146]
  };

  const EXTRA_OSM_BY_ID = {
    railway_station:  [16,19,25,52,63,81,133,137,143],
    vending_machine:  [25,39,52,54,100,137],
    place_of_worship: [16,35,38,63,64,69,92,93,94,96,104],
    zoo:              [23,56,58,77,83,108,111,115,123,127,128],
    aquarium:         [72,86,87,90,116,117,118,119,120,121,129,131,134,147],
    fire_station:     [4,7,8,9,37,58,59],
    police:           [39,52,58,59,66,67],
    post_office:      [16,17,18,21,22,83,149],
    electronics:      [25,26,81,82,100,101,125,135,137],
    pet_vet:          [25,29,32,37,39,52,53,58,113,133],
    swimming_pool:    [7,54,60,79,86,116,118,129,134],
    aerodrome:        [6,18,22,81,123,142,145,149],
    school:           [10,16,25,39,43,60,63,69,96,133],
    restaurant:       [19,52,108,143],
    golf_stadium:     [56,66,77,78,84,85,106,107,123,125,128],
    quarry:           [27,50,66,74,75,76,95,111,112,138,140,142],
    hot_spring:       [4,37,38,54,56,60,79,126,136,146],
    pond_river:       [7,54,55,60,61,79,118,119,129,130,147,148],
    hedge_row:        [10,11,13,14,23,29,32,43,48,69,102,114,123,127]
  };

  // Explicit per-species Escape Behaviors & Special Traits (100% editable in Tab 3!)
  const ESCAPE_BEHAVIOR_BY_ID = {
    63: 'teleport', // Abra — classic mainline Teleport!
    35: 'skittish', 36: 'skittish', 37: 'skittish', 77: 'skittish', 78: 'skittish',
    84: 'skittish', 85: 'skittish', 113: 'skittish', 123: 'skittish', 133: 'skittish',
    147: 'skittish', 151: 'skittish',
    11: 'stands_ground', 14: 'stands_ground', 74: 'stands_ground', 76: 'stands_ground',
    79: 'stands_ground', 80: 'stands_ground', 95: 'stands_ground', 112: 'stands_ground',
    143: 'stands_ground', 144: 'stands_ground', 145: 'stands_ground', 146: 'stands_ground', 150: 'stands_ground'
  };

  const TRAITS_BY_ID_MAP = {
    strictly_nocturnal:  [35,36,41,42,43,44,45,92,93,94,96,97,120,121],
    strictly_diurnal:    [12,15,16,21],
    mt_moon_alpine:      [27,28,35,36,39,41,42,46,47,56,66,67,74,75,76,95],
    swimming_only:       [72,73,86,87,90,91,116,117,118,119,120,121,129,130,131],
    disguise_only:       [132],
    fossil_revival_only: [138,139,140,141,142],
    sleeping_blocker:    [143],
    charging_easter_egg: [25,81,82,100,101,125,135,137],
    pickup_capable:      [52,53],
    basking_uv:          [4,5,6,23,24,27,28,37,77,103,126],
    pollen_lover:        [1,2,3,10,12,43,44,45,48,49,69,70,71,114],
    dust_smog_lover:     [27,28,88,89,109,110],
    soil_burrower:       [27,28,43,46,47,50,51,74,95,104],
    seasonal_spring:     [1,10,12,16,43,69,102,114],
    seasonal_summer:     [4,13,15,21,22,23,77,98,123,127],
    seasonal_autumn:     [41,46,47,48,92,93,104,109],
    seasonal_winter:     [81,82,86,87,90,91,124,131]
  };

  function collectExtras(map, id) {
    const out = [];
    Object.keys(map).forEach(function (k) {
      if (map[k].indexOf(id) !== -1) out.push(k);
    });
    return out;
  }

  function uniqueList(arr) {
    const seen = {};
    const out = [];
    arr.forEach(function (v) {
      if (v && !seen[v]) { seen[v] = true; out.push(v); }
    });
    return out;
  }

  // Inherent Species Rarity Tiers (works alongside the 1-2-3 Evolution Pyramid!)
  // abundant: everyday staples | common: regular native | uncommon: notable finds
  // rare: starters, eevee, safari/fossils, dragons | ultra_rare: snorlax, lapras, chansey, aerodactyl
  const RARITY_TIER_BY_ID_MAP = {
    abundant:   [10,13,16,19,21,41,43,60,69,72,74,129],
    uncommon:   [25,26,35,36,37,38,39,40,58,59,63,64,65,83,95,102,103,106,107,108,111,112,114,122,124,125,126],
    rare:       [1,2,3,4,5,6,7,8,9,115,123,127,128,133,137,138,139,140,141,147,148,149],
    ultra_rare: [113,130,131,134,135,136,142,143,144,145,146,150,151]
  };

  function getDefaultRarityTier(id) {
    if (RARITY_TIER_BY_ID_MAP.ultra_rare.indexOf(id) !== -1) return 'ultra_rare';
    if (RARITY_TIER_BY_ID_MAP.rare.indexOf(id) !== -1) return 'rare';
    if (RARITY_TIER_BY_ID_MAP.uncommon.indexOf(id) !== -1) return 'uncommon';
    if (RARITY_TIER_BY_ID_MAP.abundant.indexOf(id) !== -1) return 'abundant';
    return 'common';
  }

  // Extremely rare / Fossil / Legendary species that CANNOT be a Ditto (or future Zorua) disguise
  const NO_DITTO_IDS = {
    113: true, // Chansey
    131: true, // Lapras
    132: true, // Ditto itself
    137: true, // Porygon
    138: true, 139: true, 140: true, 141: true, 142: true, // Fossil Pokémon
    143: true, // Snorlax
    144: true, 145: true, 146: true, // Legendary Birds
    147: true, 148: true, 149: true, // Dratini line
    150: true, 151: true // Mewtwo & Mew
  };

  // Default per-species abundance multipliers (fully visible & editable in Tab 6!)
  // Magikarp = #1 in water; Zubat = #1 at night; Lapras = truly rare ocean legend!
  const DEFAULT_WEIGHT_MULT_BY_ID = {
    41: 2.8,   // Zubat (#1 nocturnal swarm species)
    113: 0.20, // Chansey (genuinely ultra-rare special sighting!)
    129: 3.2,  // Magikarp (#1 water species everywhere)
    131: 0.55  // Lapras (extra rare oceanic sighting)
  };

  const BUNDLE = PokeEco.PokeApiBundle || null;
  const BUNDLE_POKEMON = (BUNDLE && BUNDLE.pokemon) || {};

  const regions = PokeEco.Regions;
  const hooks = {...regions.hooks};
  for (const key of ['Companion','Idle visitor']) {
    hooks[key]=hooks[key].filter(id=>!hooks['Baby egg'].includes(id));
  }
  const more = regions.roster.map(sp => {
    const time = sp.tags.find(t=>['day','night','dawn','dusk'].includes(t));
    const temp = sp.tags.find(t=>['humid','cold','hot'].includes(t));
    const traits = sp.tags.filter(t=>t!==time && t!==temp);
    if (regions.fields.dig.includes(sp.id)) traits.push('dig_capable');
    const escape = [161,177,190,198,234,280,349,352,359].includes(sp.id) ? 'skittish' : 'standard';
    return [sp.id,sp.name,sp.types,sp.heightDm,sp.stage,sp.captureRate,sp.baseXp,sp.biomes,
      { api:sp, osm:sp.osm, time, temp, traits, escape }];
  });
  const SPECIES_LIST = RAW_GEN1.concat(more).map(function (row) {
    const id = row[0];
    const extras = row[8] || {};
    const api = extras.api || BUNDLE_POKEMON[String(id)] || null;
    const isLegendary = row[4] === 0;

    // Expand 'water' into 'freshwater' and/or 'saltwater' + add new biomes
    const baseBiomes = [];
    row[7].forEach(function (b) {
      if (b === 'water') {
        if (FRESHWATER_IDS[id]) baseBiomes.push('freshwater');
        if (SALTWATER_IDS[id]) baseBiomes.push('saltwater');
        if (!FRESHWATER_IDS[id] && !SALTWATER_IDS[id]) baseBiomes.push('freshwater');
      } else {
        baseBiomes.push(b);
      }
    });
    const biomes = uniqueList(baseBiomes.concat(collectExtras(EXTRA_BIOMES_BY_ID, id)));
    const osm = uniqueList((extras.osm || []).concat(collectExtras(EXTRA_OSM_BY_ID, id)));
    const traits = uniqueList(collectExtras(TRAITS_BY_ID_MAP, id).concat(extras.traits || [], extras.dig ? ['dig_capable'] : []));
    const evo = [].concat(extras.evo || [], regions.rules[id] || []);
    const escapeBehavior = extras.escape || ESCAPE_BEHAVIOR_BY_ID[id] || 'standard';

    return {
      id: id,
      name: row[1],
      types: api && Array.isArray(api.types) && api.types.length ? api.types.slice() : row[2],
      heightDm: api ? api.heightDm : row[3],
      weightHg: api ? api.weightHg : null,
      stats: api ? api.stats : null,
      abilities: api && Array.isArray(api.abilities) ? api.abilities : [],
      baseHappiness: api && typeof api.baseHappiness === 'number' ? api.baseHappiness : 70,
      genderRate: api && typeof api.genderRate === 'number' ? api.genderRate : 4,
      eggGroups: api && Array.isArray(api.eggGroups) ? api.eggGroups : [],
      hatchCycles: api && typeof api.hatchCycles === 'number' ? api.hatchCycles : 20,
      growthRate: api && api.growthRate ? api.growthRate : 'medium',
      genus: api && api.genus ? api.genus : '',
      color: api && api.color ? api.color : '',
      shape: api && api.shape ? api.shape : '',
      apiHabitat: api && api.apiHabitat ? api.apiHabitat : '',
      apiFlavor: api && api.apiFlavor ? api.apiFlavor : '',
      stage: row[4],
      rarityTier: api?.rarity || getDefaultRarityTier(id),
      legendary: !!(api?.legendary || api?.isLegendary),
      mythical: !!(api?.mythical || api?.isMythical),
      evolutionOnly: hooks['Evolution only'].includes(id),
      catchRate: api && typeof api.captureRate === 'number' ? api.captureRate : row[5],
      baseXp: api && api.baseXp ? api.baseXp : row[6],
      biomes: biomes,
      osm: osm,
      time: extras.time || null,
      moon: extras.moon || null,
      temp: extras.temp || null,
      behavior: extras.behavior || null,
      escapeBehavior: escapeBehavior,
      traits: traits,
      evo: evo.length > 1 ? evo : evo[0] || null,
      dig: traits.indexOf('dig_capable') !== -1,
      canBeDitto: !isLegendary && !NO_DITTO_IDS[id] && !['rare','ultra_rare','special'].includes(api?.rarity) && !traits.includes('fossil_revival_only'),
      weightMult: DEFAULT_WEIGHT_MULT_BY_ID[id] || 1.0,
      flavor: extras.flavor || (api?.biomes?.length
        ? 'Often found around ' + biomes.map(b=>({grassland:'grasslands',mountain:'mountains',forest:'forests',park:'parks',beach:'beaches',volcanic:'volcanic slopes',glacier:'glaciers',freshwater:'rivers and lakes',saltwater:'coastal waters',city:'towns',wetland:'wetlands',desert:'deserts',industrial:'industrial areas',cave:'caves'}[b] || b)).join(' and ') + '.'
        : api?.genus || '')
    };
  });

  // Snapshot pristine defaults so the Species & Tag Editor can reset individual species anytime
  const SPECIES_DEFAULTS_BY_ID = {};
  SPECIES_LIST.forEach(function (sp) {
    SPECIES_DEFAULTS_BY_ID[sp.id] = {
      stage: sp.stage,
      rarityTier: sp.rarityTier,
      catchRate: sp.catchRate,
      biomes: sp.biomes.slice(),
      osm: sp.osm.slice(),
      time: sp.time,
      moon: sp.moon,
      temp: sp.temp,
      behavior: sp.behavior,
      escapeBehavior: sp.escapeBehavior,
      traits: sp.traits.slice(),
      canBeDitto: sp.canBeDitto,
      weightMult: sp.weightMult
    };
  });

  const SPECIES_BY_ID = {};
  SPECIES_LIST.forEach(function (sp) {
    SPECIES_BY_ID[sp.id] = sp;
  });

  // Gen 5 Animated Sprites (PokeAPI/sprites — official Black/White animated GIFs + Gens 6-9 ready!)
  function weatherSpecies(id, env) {
    const sp = SPECIES_BY_ID[id];
    if (id !== 351) return sp;
    const form = env?.weather === 'rain' || env?.thunderstorm ? 'rainy' : env?.weather === 'snow' ? 'snowy'
      : env?.weather === 'clear' && env.time === 'day' ? 'sunny' : '';
    if (!form) return sp;
    const [type,folder] = {sunny:['Fire','0001'],rainy:['Water','0002'],snowy:['Ice','0003']}[form];
    return {...sp,form,types:[type],fieldId:'0351/'+folder};
  }

  function getGen5AnimatedUrl(id, shiny, back, form) {
    if(id===201&&/^[A-Z]$/.test(form))return 'assets/unown/'+form.toLowerCase()+(back?'-back':'')+(shiny?'-shiny':'')+'.png';
    const base = 'assets/battle/';
    const dir = (back ? 'back/' : '') + (shiny ? 'shiny/' : '');
    return base + dir + id + (id===351 && form ? '-'+form : '') + '.gif';
  }

  function getSpriteUrl(id, shiny) {
    return getGen5AnimatedUrl(id, shiny, false);
  }

  function getFallbackSpriteUrl(id, shiny, form) {
    if(id===201&&form)return getGen5AnimatedUrl(id,shiny,false,form);
    return shiny ? 'assets/pokemon/shiny/' + id + '.gif' : 'assets/pokemon/' + id + '.png';
  }

  const TYPE_COLORS = {
    Normal: '#A8A878', Fire: '#F08030', Water: '#6890F0', Electric: '#F8D030',
    Grass: '#78C850', Ice: '#98D8D8', Fighting: '#C03028', Poison: '#A040A0',
    Ground: '#E0C068', Flying: '#A890F0', Psychic: '#F85888', Bug: '#A8B820',
    Rock: '#B8A038', Ghost: '#705898', Dragon: '#7038F8', Dark: '#705848',
    Steel: '#B8B8D0', Fairy: '#EE99AC'
  };

  const NATURES = [
    'Hardy','Lonely','Brave','Adamant','Naughty',
    'Bold','Docile','Relaxed','Impish','Lax',
    'Timid','Hasty','Serious','Jolly','Naive',
    'Modest','Mild','Quiet','Bashful','Rash',
    'Calm','Gentle','Sassy','Careful','Quirky'
  ];

  const CHARACTERISTICS = [
    'Loves to eat', 'Alert to sounds', 'Likes to thrash about',
    'Capable of taking hits', 'Highly curious', 'Often lost in thought',
    'Strong willed', 'Likes to run', 'Somewhat vain',
    'Sturdy body', 'A little quick tempered', 'Proud of its power',
    'Mischievous', 'Thoroughly cunning', 'Quick to flee',
    'Loves gentle rain', 'Enjoys warm sunbeams', 'Watches the clouds'
  ];

  const POKE_BALL_IDS = [
    'poke_ball', 'great_ball', 'ultra_ball', 'premier_ball',
    'quick_ball', 'timer_ball', 'repeat_ball', 'nest_ball',
    'net_ball', 'dusk_ball', 'dive_ball', 'fast_ball',
    'heavy_ball', 'moon_ball', 'lure_ball', 'love_ball',
    'level_ball', 'luxury_ball', 'heal_ball', 'safari_ball', 'master_ball'
  ];

  const ITEMS = {
    poke_ball:     { id: 'poke_ball',     name: 'Poké Ball',     category: 'ball', price: 200,  mult: 1.0, desc: 'Standard capsule (1.0×).' },
    great_ball:    { id: 'great_ball',    name: 'Great Ball',    category: 'ball', price: 600,  mult: 1.5, desc: 'Higher catch rate (1.5×).' },
    ultra_ball:    { id: 'ultra_ball',    name: 'Ultra Ball',    category: 'ball', price: 1400, mult: 2.0, desc: 'High-performance ball (2.0×).' },
    premier_ball:  { id: 'premier_ball',  name: 'Premier Ball',  category: 'ball', price: 200,  mult: 1.0, desc: 'Commemorative white ball (1.0×).' },
    quick_ball:    { id: 'quick_ball',    name: 'Quick Ball',    category: 'ball', price: 1000, mult: 1.0, desc: '5.0× catch rate on the very first throw!' },
    timer_ball:    { id: 'timer_ball',    name: 'Timer Ball',    category: 'ball', price: 1000, mult: 1.0, desc: 'Grows stronger with each throw (up to 4.0×).' },
    repeat_ball:   { id: 'repeat_ball',   name: 'Repeat Ball',   category: 'ball', price: 1000, mult: 1.0, desc: '3.5× on species already registered as Caught.' },
    nest_ball:     { id: 'nest_ball',     name: 'Nest Ball',     category: 'ball', price: 1000, mult: 1.0, desc: 'Up to 3.8× on lower-level wild Pokémon.' },
    net_ball:      { id: 'net_ball',      name: 'Net Ball',      category: 'ball', price: 1000, mult: 1.0, desc: '3.5× on Water- or Bug-type Pokémon.' },
    dusk_ball:     { id: 'dusk_ball',     name: 'Dusk Ball',     category: 'ball', price: 1000, mult: 1.0, desc: '3.0× at Night, Dusk, or in Caves.' },
    dive_ball:     { id: 'dive_ball',     name: 'Dive Ball',     category: 'ball', price: 1000, mult: 1.0, desc: '3.5× in Freshwater, Saltwater, Beach, or Wetland.' },
    fast_ball:     { id: 'fast_ball',     name: 'Fast Ball',     category: 'ball', price: 1200, mult: 1.0, desc: '4.0× on swift species (Base Speed ≥ 100).' },
    heavy_ball:    { id: 'heavy_ball',    name: 'Heavy Ball',    category: 'ball', price: 1200, mult: 1.0, desc: 'Up to 3.5× on heavy Pokémon (≥100–300+ kg).' },
    moon_ball:     { id: 'moon_ball',     name: 'Moon Ball',     category: 'ball', price: 1200, mult: 1.0, desc: '4.0× on Moon Stone lines; 2.5× under Full Moon.' },
    lure_ball:     { id: 'lure_ball',     name: 'Lure Ball',     category: 'ball', price: 1000, mult: 1.0, desc: '4.0× near Water/Piers or with active Incense/Lure.' },
    love_ball:     { id: 'love_ball',     name: 'Love Ball',     category: 'ball', price: 1200, mult: 1.0, desc: '8.0× on same species & opposite gender as Partner (2.5× same species).' },
    level_ball:    { id: 'level_ball',    name: 'Level Ball',    category: 'ball', price: 1200, mult: 1.0, desc: '2×/4×/8× when your Partner is higher level than the wild Pokémon.' },
    luxury_ball:   { id: 'luxury_ball',   name: 'Luxury Ball',   category: 'ball', price: 1500, mult: 1.0, desc: '1.0× catch rate; boosts starting & gained Friendship.' },
    heal_ball:     { id: 'heal_ball',     name: 'Heal Ball',     category: 'ball', price: 300,  mult: 1.0, desc: '1.0× catch rate; fully heals caught Pokémon (V3 combat ready).' },
    safari_ball:   { id: 'safari_ball',   name: 'Safari Ball',   category: 'ball', price: 500,  mult: 1.5, desc: '1.5× classic Park Safari Zone capsule.' },
    master_ball:   { id: 'master_ball',   name: 'Master Ball',   category: 'ball', price: 0,    mult: 255, desc: '100% guaranteed catch without fail!' },
    aim_berry:{id:'aim_berry',name:'Focus Berry',category:'berry',price:0,mult:1,pityOnEscape:2,desc:'Rewards precision. Nice, Great and Excellent throws get progressively stronger.'},
    chef_bait:{id:'chef_bait',name:'Chef’s Bait',category:'field',price:0,desc:'Add before casting to attract Pokémon instead of lost items.'},
    razz_berry:    { id: 'razz_berry',    name: 'Razz Berry',    category: 'berry', price: 150,  mult: 1.45, pityOnEscape: 2, desc: 'Calms wild Pokémon (×1.45 catch odds, +2% Pity on escape).' },
    nanab_berry: {id:'nanab_berry',name:'Nanab Berry',category:'berry',price:150,mult:1,pityOnEscape:0,desc:'Calms a wild Pokémon so it attacks less often during capture.'},
    pinap_berry:   { id: 'pinap_berry',   name: 'Pinap Berry',   category: 'berry', price: 250,  mult: 1.0, xpMult: 1.5, pityOnEscape: 2, desc: 'Boosts Catch XP by +50% (+2% Pity on escape)!' },
    poffin:        { id: 'poffin',        name: 'Chef Poffin',   category: 'berry', price: 0,    mult: 1.25, calmTurns: 2, pityOnEscape: 3, desc: 'Chef treat! Prevents wild fleeing for 2 turns (+3% Pity) or helps you bond with your partner.' },
    silver_berry:  { id: 'silver_berry',  name: 'Bluk Berry',  category: 'berry', price: 0,    mult: 1.60, pityOnEscape: 3, desc: 'Chef craft! Strong ×1.60 catch boost + adds +3% species Pity on escape.' },
    golden_berry:  { id: 'golden_berry',  name: 'Sitrus Berry',  category: 'berry', price: 0,    mult: 2.20, xpMult: 1.5, pityOnEscape: 3, desc: 'Held, restores ¼ HP at half health. Thrown, boosts catches and XP.' },
    floral_bait:   { id: 'floral_bait',   name: 'Floral Bait',   category: 'lure',  price: 450,  boostTypes: ['Grass','Bug'], desc: 'Attracts Grass & Bug Pokémon (×2.6 for 20 min) — shown live on PokéNav!' },
    tidal_bait:    { id: 'tidal_bait',    name: 'Tidal Bait',    category: 'lure',  price: 450,  boostTypes: ['Water'], desc: 'Attracts Water Pokémon (×2.6 for 20 min) — shown live on PokéNav!' },
    lunar_incense: { id: 'lunar_incense', name: 'Lunar Incense', category: 'lure',  price: 550,  boostTypes: ['Ghost','Psychic','Fairy'], desc: 'Attracts Ghost, Psychic & Fairy Pokémon (×2.6 for 20 min) — shown live on PokéNav!' },
    everstone:     { id: 'everstone',     name: 'Everstone',     category: 'held',  price: 0,    desc: 'When evolution is ready, keep your Pokémon’s appearance and gain its evolved stats.' },
    lucky_egg:     { id: 'lucky_egg',     name: 'Lucky Egg',     category: 'held',  price: 3200, desc: 'Held Item: boosts earned XP by ×1.5 for the holder.' },
    soothe_bell:   { id: 'soothe_bell',   name: 'Soothe Bell',   category: 'held',  price: 0, missionOnly: true, desc: 'Helps the holder grow closer to you on walks and during care.' },
    amulet_coin:   { id: 'amulet_coin',   name: 'Amulet Coin',   category: 'held',  price: 2800, desc: 'Doubles Trainer prize money if the holder participates. Only one bonus per battle.' },
    smoke_ball:    { id: 'smoke_ball',    name: 'Smoke Ball',    category: 'held',  price: 900,  desc: 'Lets the holder run from a wild Pokémon even when trapped.' },
    focus_band:    { id: 'focus_band',    name: 'Focus Band',    category: 'held',  price: 2200, desc: 'A 10% chance to survive a knockout hit with 1 HP.' },
    kings_rock:    { id: 'kings_rock',    name: "King's Rock",   category: 'held',  price: 2400, desc: 'May make a foe flinch. Also used for certain evolutions.' },
    metal_coat:    { id: 'metal_coat',    name: 'Metal Coat',    category: 'held',  price: 2400, desc: 'Boosts Steel moves by 20%. Also used for certain evolutions.' },
    dragon_scale:  { id: 'dragon_scale',  name: 'Dragon Scale',  category: 'held',  price: 2600, desc: 'Held Item: tough lustrous scale used for special item-equipped evolutions.' },
    fire_stone:    { id: 'fire_stone',    name: 'Fire Stone',    category: 'stone', stone: 'fire',    price: 2100, desc: 'Evolves Vulpix, Growlithe, or Eevee.' },
    water_stone:   { id: 'water_stone',   name: 'Water Stone',   category: 'stone', stone: 'water',   price: 2100, desc: 'Evolves Poliwhirl, Shellder, Staryu, Eevee, or Lombre.' },
    thunder_stone: { id: 'thunder_stone', name: 'Thunder Stone', category: 'stone', stone: 'thunder', price: 2100, desc: 'Evolves Pikachu or Eevee.' },
    leaf_stone:    { id: 'leaf_stone',    name: 'Leaf Stone',    category: 'stone', stone: 'leaf',    price: 2100, desc: 'Evolves Gloom, Weepinbell, Exeggcute, or Nuzleaf.' },
    moon_stone:    { id: 'moon_stone',    name: 'Moon Stone',    category: 'stone', stone: 'moon',    price: 2400, desc: 'Evolves Nidorina, Nidorino, Clefairy, Jigglypuff or Skitty.' },
    linking_cord:  { id: 'linking_cord',  name: 'Linking Cord',  category: 'trade', price: 2500, desc: 'Evolves certain Pokémon. Some must hold a special item when you use the cord.' },
    honey_lure:    { id: 'honey_lure',    name: 'Honey Lure',    category: 'lure',     price: 900,  desc: 'For 10 minutes, wild Pokémon appear more often and two more can gather nearby.' },
    magnet_hook: {id:'magnet_hook',name:'Magnet Hook',category:'field',price:320,icon:'assets/items/magnet.png',desc:'Switch hooks beside Cast to fish for items only. Uses one per cast instead of a Fishing Hook. Cannot take bait.'},
    sealed_find: {id:'sealed_find',name:'Encrusted Find',category:'field',icon:'assets/items/red_shard.png',desc:'A curious object buried in grit. Clean it to reveal a treasure you can sell at the Mart.'},
    fishing_lure:  { id: 'fishing_lure',  name: 'Fishing Hook',  category: 'field',    price: 120,  desc: 'One hook consumed (1× per cast) when fishing at Water Ripples.' },
    repel:         { id: 'repel',         name: 'Repel',         category: 'field',    price: 350,  desc: 'Wild Pokémon give you room for 30 minutes. Tap one to meet it.' },
    potion:        { id: 'potion',        name: 'Potion',        category: 'medicine', price: 200,  healHp: 20,  desc: 'Restores 20 HP to a single Pokémon in battle or Storage.' },
    rare_candy:    { id:'rare_candy', name:'Rare Candy', category:'medicine', levelUp:true, desc:'Raises a Pokémon by one level outside battle. Use it before Lv. 100.' },
    elixir:        { id: 'elixir', name: 'Elixir', category: 'medicine', price: 400, restorePp: 10, desc: 'Restores up to 10 PP to each equipped move of one conscious Pokémon.' },
    super_potion:  { id: 'super_potion',  name: 'Super Potion',  category: 'medicine', price: 600,  healHp: 50,  desc: 'Restores 50 HP to a single Pokémon in battle or Storage.' },
    antidote: { id: 'antidote', name: 'Antidote', category: 'medicine', price: 100, cureStatus: 'PSN', desc: 'Cures poison in one Pokémon.' },
    awakening: { id: 'awakening', name: 'Awakening', category: 'medicine', price: 150, cureStatus: 'SLP', desc: 'Wakes a sleeping Pokémon.' },
    burn_heal: { id:'burn_heal',name:'Burn Heal',category:'medicine',price:150,cureStatus:'BRN',icon:'assets/items/burn_heal.png',desc:'Cures a burn on one Pokémon.' },
    ice_heal: { id:'ice_heal',name:'Ice Heal',category:'medicine',price:150,cureStatus:'FRZ',icon:'assets/items/ice_heal.png',desc:'Thaws a frozen Pokémon.' },
    paralyze_heal: { id: 'paralyze_heal', name: 'Paralyze Heal', category: 'medicine', price: 150, cureStatus: 'PAR', desc: 'Cures paralysis in one Pokémon.' },
    max_potion: { id: 'max_potion', name: 'Max Potion', category: 'medicine', price: 2600, healFull: true, desc: 'Fully restores the HP of one conscious Pokémon.' },
    super_repel: { id: 'super_repel', name: 'Super Repel', category: 'field', price: 600, desc: 'Wild Pokémon give you room for two hours. Tap one to meet it.' },
    fishing_lure_pack: { id: 'fishing_lure_pack', name: 'Hook Pack', category: 'field', price: 500, desc: 'Adds five Fishing Hooks to Field Gear. Use one per cast at ripples.' },
    hyper_potion:  { id: 'hyper_potion',  name: 'Hyper Potion',  category: 'medicine', price: 1200, healHp: 120, desc: 'Restores 120 HP to a single Pokémon in battle or Storage.' },
    full_heal:     { id: 'full_heal',     name: 'Full Heal',     category: 'medicine', price: 400,  cureStatus: true, desc: 'Cures Burn, Paralysis, Poison, Freeze or Sleep on a single Pokémon.' },
    revive:        { id: 'revive', name: 'Revive', category: 'medicine', price: 1500, revive: true, desc: 'Restores a fainted Pokémon to half HP.' },
    devon_scope:{id:'devon_scope',name:'Devon Scope',category:'gear',price:0,desc:'Tap a floating red stripe to reveal a hidden Pokémon.'},
    poke_flute:    { id:'poke_flute', name:'Poké Flute', category:'gear', price:0, desc:'Inspect a sleeping Snorlax, then tap the flute to wake it.' },
    old_rod:       { id: 'old_rod',       name: 'Old Rod',       category: 'rod',   price: 0,    desc: 'Mostly hooks Magikarp, plus common fish from the shallows.' },
    good_rod:      { id: 'good_rod',      name: 'Good Rod',      category: 'rod',   price: 1500, desc: 'Reach Barboach and Carvanha inland, or Chinchou and Remoraid at sea.' },
    super_rod:     { id: 'super_rod',     name: 'Super Rod',     category: 'rod',   price: 3500, desc: 'Fish the depths for Whiscash, Crawdaunt, Clamperl and Relicanth.' },
    helix_fossil:  { id: 'helix_fossil',  name: 'Helix Fossil',  category: 'fossil', price: 0, revivesTo: 138, art: 'assets/items/helix_fossil.png', desc: 'A fossil of an ancient Pokémon that lived in the sea. Its shell coils into a tight spiral.' },
    dome_fossil:   { id: 'dome_fossil',   name: 'Dome Fossil',   category: 'fossil', price: 0, revivesTo: 140, art: 'assets/items/dome_fossil.png', desc: 'A fossil of an ancient Pokémon that lived on the seabed. Its hard shell is shaped like a dome.' },
    root_fossil:   { id: 'root_fossil', name: 'Root Fossil', category:'fossil', price:0, revivesTo:345, art:'assets/items/root_fossil.png', desc:'An ancient fossil from the ocean floor. A branching imprint resembles a cluster of roots.' },
    claw_fossil:   { id: 'claw_fossil', name: 'Claw Fossil', category:'fossil', price:0, revivesTo:347, art:'assets/items/claw_fossil.png', desc:'A fossil preserved in seabed rock. Two long claws are still clearly visible.' },
    old_amber:     { id: 'old_amber',     name: 'Old Amber',     category: 'fossil', price: 0, revivesTo: 142, art: 'assets/items/old_amber.png', desc: 'A piece of amber formed from ancient tree resin. Traces of a Pokémon’s DNA are preserved inside.' }
  };

  const CHEF_RECIPES = [
    {id:'aim_berry',name:'Focus Berry',berriesRequired:4,requireMixed:true,costPokedollars:400},
    {id:'chef_bait',name:'Chef’s Bait',berriesRequired:2,requireMixed:false,costPokedollars:100},
    {
      id: 'poffin',
      name: 'Chef Poffin',
      berriesRequired: 3,
      requireMixed: false,
      costPokedollars: 200,
      desc: 'Share with your partner to grow closer or prevents wild Pokémon from fleeing for 2 turns (+3% Pity).'
    },
    {
      id: 'silver_berry',
      name: 'Bluk Berry',
      berriesRequired: 5,
      requireMixed: false,
      costPokedollars: 500,
      desc: 'Strong ×1.6 catch boost + adds +3% species Pity Bonus on escape.'
    },
    {
      id: 'golden_berry',
      name: 'Sitrus Berry',
      berriesRequired: 8,
      requireMixed: true,
      costPokedollars: 1000,
      desc: 'Major ×2.2 catch boost + +50% Catch XP + adds +3% species Pity Bonus on escape.'
    }
  ];

  const HELD_ITEM_IDS = [
    'everstone', 'lucky_egg', 'soothe_bell', 'amulet_coin',
    'smoke_ball', 'focus_band', 'kings_rock', 'metal_coat', 'dragon_scale'
  ];

  const TREASURES = [
    { id: 'heart_scale', name: 'Heart Scale', sell: 300, biomes: ['water','beach'], icon: 'heart_scale' },
    { id: 'shoal_salt', name: 'Shoal Salt', sell: 200, biomes: ['cave','beach'], icon: 'shoal_salt' },
    { id: 'pretty_wing', name: 'Pretty Wing', sell: 180, biomes: ['park','forest','grassland'], icon: 'pretty_wing' },
    { id: 'red_shard', name: 'Red Shard', sell: 350, biomes: ['mountain','cave','city'], icon: 'red_shard' },
    { id: 'seashell',      name: 'Pretty Seashell', sell: 350,  biomes: ['beach','water'], icon: 'seashell' },
    { id: 'pearl',         name: 'Pearl',           sell: 700,  biomes: ['beach','water'], icon: 'pearl' },
    { id: 'big_mushroom',  name: 'Big Mushroom',    sell: 650,  biomes: ['forest','wetland','park'], icon: 'big_mushroom' },
    { id: 'tiny_mushroom', name: 'Tiny Mushroom',   sell: 250,  biomes: ['forest','park','grassland'], icon: 'tiny_mushroom' },
    { id: 'stardust',      name: 'Stardust',        sell: 500, biomes: ['mountain','cave','beach'], icon: 'stardust' },
    { id: 'mineral',       name: 'Glittering Ore',  sell: 550,  biomes: ['mountain','cave'], icon: 'mineral' },
    { id: 'nugget',        name: 'Gold Nugget',     sell: 900, biomes: ['mountain','cave','city','park'], icon: 'nugget' },
    { id:'ancient_scale', name:'Ancient Scale', sell:900, biomes:['ruins'], icon:'heart_scale', hiddenFind:true },
    { id: 'relic_coin',    name: 'Old Coin',        sell: 400,  biomes: ['city','park','grassland'], icon: 'relic_coin' }
  ];

  const TREASURES_BY_ID = {};
  TREASURES.forEach(function (t) { TREASURES_BY_ID[t.id] = t; });

  const STAT_LABELS = {
    'hp': 'HP',
    'attack': 'Attack',
    'defense': 'Defense',
    'special-attack': 'Sp. Atk',
    'special-defense': 'Sp. Def',
    'speed': 'Speed'
  };

  const NATURES_DETAIL = (BUNDLE && Array.isArray(BUNDLE.natures) && BUNDLE.natures.length === 25)
    ? BUNDLE.natures.map(function (n) {
        const inc = n.increasedStat ? (STAT_LABELS[n.increasedStat] || n.increasedStat) : null;
        const dec = n.decreasedStat ? (STAT_LABELS[n.decreasedStat] || n.decreasedStat) : null;
        return {
          id: n.id,
          name: n.name,
          increasedStat: inc,
          decreasedStat: dec,
          likesFlavor: n.likesFlavor,
          hatesFlavor: n.hatesFlavor,
          effectText: (inc && dec) ? ('+' + inc + ' / -' + dec) : 'Neutral'
        };
      })
    : NATURES.map(function (name, idx) {
        return { id: idx + 1, name: name, increasedStat: null, decreasedStat: null, effectText: 'Neutral' };
      });

  // Mainline Gen 1 Field Move Learner Tables (Party Pokémon required for Cut, Rock Smash, Headbutt, Sweet Scent, Flash!)
  const FIELD_MOVE_LEARNERS = {
    cut:         [1,2,3,4,5,6,15,27,28,43,44,45,46,47,69,70,71,83,98,99,108,114,123,127,141,151],
    rock_smash:  [4,5,6,7,8,9,27,28,31,34,56,57,58,59,62,66,67,68,74,75,76,95,98,99,104,105,106,107,111,112,115,127,143,149,150,151],
    headbutt:    [1,2,3,4,5,6,7,8,9,19,20,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,74,75,76,77,78,79,80,86,87,95,96,97,104,105,106,107,108,111,112,113,115,122,124,125,126,127,128,131,133,134,135,136,143,147,148,149,150,151],
    sweet_scent: [1,2,3,12,43,44,45,46,47,48,49,69,70,71,114,151],
    flash:       [1,2,3,12,25,26,35,36,39,40,43,44,45,46,47,48,49,52,53,54,55,63,64,65,69,70,71,79,80,81,82,96,97,100,101,102,103,113,114,120,121,122,124,125,137,145,150,151]
  };

  for (const key of Object.keys(FIELD_MOVE_LEARNERS)) FIELD_MOVE_LEARNERS[key].push(...regions.fields[key]);
  for (const [id,name,desc] of [
    ['sun_stone','Sun Stone','Evolves Gloom or Sunkern.'],
    ['up_grade','Up-Grade','Data that helps Porygon evolve with a Linking Cord.'],
    ['deep_sea_tooth','Deep Sea Tooth','Doubles Clamperl’s Sp. Atk. Used with a Linking Cord.'],
    ['deep_sea_scale','Deep Sea Scale','Doubles Clamperl’s Sp. Def. Used with a Linking Cord.'],
    ['prism_scale','Prism Scale','A shimmering scale that helps Feebas evolve.']
  ]) {
    const held = !['sun_stone','prism_scale'].includes(id);
    ITEMS[id] = {id,name,desc,price:2400,category:held?'held':ITEMS.water_stone.category};
    if (held) HELD_ITEM_IDS.push(id);
  }
  PokeEco.Data = {
    hooks, weatherSpecies,
    FOSSILS: Object.values(ITEMS).filter(item => item.category === 'fossil'),
    SPECIES_LIST: SPECIES_LIST,
    SPECIES_BY_ID: SPECIES_BY_ID,
    SPECIES_DEFAULTS_BY_ID: SPECIES_DEFAULTS_BY_ID,
    FIELD_MOVE_LEARNERS: FIELD_MOVE_LEARNERS,
    TYPE_COLORS: TYPE_COLORS,
    NATURES: NATURES,
    NATURES_DETAIL: NATURES_DETAIL,
    POKEAPI_FETCHED_AT: BUNDLE ? BUNDLE.fetchedAt : null,
    CHARACTERISTICS: CHARACTERISTICS,
    ITEMS: ITEMS,
    POKE_BALL_IDS: POKE_BALL_IDS,
    CHEF_RECIPES: CHEF_RECIPES,
    HELD_ITEM_IDS: HELD_ITEM_IDS,
    TREASURES: TREASURES,
    TREASURES_BY_ID: TREASURES_BY_ID,
    getSpriteUrl: getSpriteUrl,
    getGen5AnimatedUrl: getGen5AnimatedUrl,
    getFallbackSpriteUrl: getFallbackSpriteUrl
  };
})(window);
