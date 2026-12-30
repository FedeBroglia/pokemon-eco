// Item artwork supplied in pokemonkeepsakes-all copy.png. IDs follow sheet order.
(function(P){
  'use strict';
  const gifts=[
    {icon:'four_leaf_clover',name:'Four-Leaf Clover',place:'park',desc:'A lucky clover plucked from a park lawn.'},
    {icon:'aromatic_pinecone',name:'Aromatic Pinecone',place:'forest',desc:'Smells of deep woodland pine.'},
    {icon:'lotus_dewdrop_leaf',name:'Lotus Dewdrop Leaf',place:'wetland',desc:'A water-beaded marsh leaf.'},
    {icon:'frosted_sea_glass',name:'Frosted Sea Glass',place:'beach',desc:'Smoothed by ocean waves along the shore.'},
    {icon:'iridescent_shell',name:'Iridescent Shell',place:'saltwater',desc:'A shimmering shell fished from saltwater.'},
    {icon:'skip_stone_pebble',name:'Skip-Stone Pebble',place:'freshwater',desc:'A perfectly flat river stone.'},
    {icon:'sun_baked_sandstone',name:'Sun-Baked Sandstone',place:'desert',desc:'Warm sand-polished desert stone.'},
    {icon:'pressed_wildflower',name:'Pressed Wildflower',place:'grassland',desc:'A bright meadow blossom.'},
    {icon:'glittering_quartz',name:'Glittering Quartz',place:'mountain',desc:'A sharp crystal shard from high rock.'},
    {icon:'glowing_cave_moss',name:'Glowing Cave Moss',place:'cave',desc:'Softly luminescent underground moss.'},
    {icon:'eternal_frost_crystal',name:'Eternal Frost Crystal',place:'glacier',desc:'A delicate ice prism.'},
    {icon:'obsidian_bead',name:'Obsidian Bead',place:'volcanic',desc:'Smooth glossy volcanic glass.'},
    {icon:'golden_wheat_stalk',name:'Golden Wheat Stalk',place:'farmland',desc:'Bound neatly from a sunny field.'},
    {icon:'brass_cogwheel',name:'Brass Cogwheel',place:'industrial',desc:'A tidy little vintage gear.'},
    {icon:'vintage_bottle_cap',name:'Vintage Bottle Cap',place:'city',desc:'A shiny street-corner collectible.'},
    {icon:'forked_branch',name:'Forked Branch',place:null,desc:'A springy twig shaped just right for a game of fetch.'},
    {icon:'polished_stone',name:'Polished Stone',place:null,desc:'A smooth little stone with a bright stripe.'}
  ];
  const byPlace=new Map(gifts.filter(g=>g.place).map(g=>[g.place,g]));
  const byName=new Map(gifts.map(g=>[g.name,g.icon]));
  const byId=new Map(gifts.map(g=>[g.icon,g]));
  // Old saves stored shared item IDs, so look up the original gift by name.
  const icon=gift=>byName.get(gift.name)||gift.icon||'pearl';
  function pick(place,roll){
    if(roll<.15)return byId.get('forked_branch');
    if(roll<.30)return byId.get('polished_stone');
    return byPlace.get(place)||byPlace.get('park');
  }
  P.Keepsakes={gifts,icon,pick,url:id=>byId.has(id)?'assets/keepsakes/'+id+'.png':''};
})(window.PokeEco);
