(function(P){
  'use strict';
  // Only unremarkable digs / smash drops can be upgraded. Preserve scripted
  // encounters, quest loot, fossils and the normal roll for every other site.
  function uncover(result,move,random=Math.random){
    if(['dig','rock_smash'].includes(move)&&['coins','nothing'].includes(result.type)&&random()<.15)
      return sealed();
    return result;
  }
  function sealed(){
    return {type:'item',item:P.Data.ITEMS.sealed_find,qty:1,text:'An encrusted find! Clean it in your Bag.'};
  }
  function magnet(quality,random=Math.random){
    const n=random();
    if(n<(.12+.12*quality))return sealed();
    if(n<.42){
      const treasure=P.Data.TREASURES_BY_ID.relic_coin;
      return {type:'treasure',treasure,text:'An Old Coin clung to the magnet!'};
    }
    const item=P.Data.ITEMS[n<.72?'poke_ball':n<.94?'great_ball':'ultra_ball'];
    return {type:'item',item,qty:1,text:'You pulled up a '+item.name+'!'};
  }
  function clean(state,random=Math.random){
    if(!(state.bag.sealed_find>0))return;
    const roll=random();
    const t=P.Data.TREASURES_BY_ID[roll<.45?'relic_coin':roll<.8?'mineral':roll<.95?'nugget':'ancient_scale'];
    state.bag.sealed_find--;
    state.treasures[t.id]=(state.treasures[t.id]||0)+1;
    return t;
  }
  P.Discoveries={uncover,magnet,clean};
})(window.PokeEco);
