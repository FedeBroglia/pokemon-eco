// Seeded altitude comparison. Migrating flocks roll only common species.
global.window=global;
for(const m of ['data/pokeapi_bundle','data/regions','data/gen1','data/combatData','data/skyCalendar',
 'engine/storage','engine/missions','engine/combat','engine/worldApi','engine/fieldRules','engine/ecology',
 'engine/fieldJobs','engine/progression','data/kanto','engine/journey','engine/partnerPlay','engine/flight','engine/living'])require('../js/'+m);
const {Sky,Living}=PokeEco;
let seed=12567;
function rng(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
for(const badges of [0,3,6,7,8])for(let tier=0;tier<3;tier++){
 const pool=Sky.pool({badges,time:'day'},tier),count={};
 for(let i=0;i<100000;i++){
   const id=Sky.roll(pool,rng);count[id]=(count[id]||0)+1;
 }
 console.log({badges,tier,species:pool.length,swablu:count[333],flygon:count[330]||0,
   charizard:count[6]||0,salamence:count[373]||0,dragonite:count[149]||0});
}
for(const nature of ['Jolly','Brave','Quiet','Calm']){
 const a={encounter:{nature}},counts={};
 for(let i=0;i<10000;i++){
   const act=Living.social(a,a,rng);
   counts[act]=(counts[act]||0)+1;a.lastAct=act;
 }
 console.log(nature,counts);
}
