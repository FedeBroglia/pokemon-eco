// Permanent technical machines and the single held-item slot.
(function(P){
  'use strict';
  const {ITEMS,HELD_ITEM_IDS}=P.Data;
  const machines=P.machineData.map(([number,move,learners],index)=>{
    const m=P.CombatData.MOVES[move],code='TM'+String(number).padStart(2,'0'),id=code.toLowerCase();
    const name=code+' · '+m.name;
    ITEMS[id]={id,name,category:'tm',price:0,desc:name+' · '+m.type+' · Reusable. Teach this move to any compatible Pokémon.'};
    if(index<8){
      const reward=P.Kanto.gyms[index].steps.at(-1).reward;
      if(!reward.items.some(g=>g.item===id))reward.items.push({item:id,qty:1});
    }
    return {id,code,move,learners:new Set(learners),icon:'assets/items/tm_'+m.type.toLowerCase()+'.png'};
  });
  const machine=id=>machines.find(t=>t.id===id);
  const owns=(s,mon)=>s.party?.includes(mon)||s.box?.includes(mon);
  const gear=[
    ['leftovers','Leftovers','Restores 1/16 of the holder’s HP at the end of each turn.'],
    ['shell_bell','Shell Bell','Restores 1 HP for every 8 damage the holder deals.'],
    ['charcoal','Charcoal','Boosts Fire moves by 20%.'],
    ['mystic_water','Mystic Water','Boosts Water moves by 20%.'],
    ['miracle_seed','Miracle Seed','Boosts Grass moves by 20%.'],
    ['magnet','Magnet','Boosts Electric moves by 20%.'],
    ['oran_berry','Oran Berry','Eaten at half HP to recover 10 HP.'],
    ['lum_berry','Lum Berry','Eaten to cure a status condition or confusion.']
  ];
  for(const [id,name,desc] of gear){
    ITEMS[id]={id,name,desc,category:'held',price:0,icon:'assets/items/'+id+'.png'};
    HELD_ITEM_IDS.push(id);
  }
  for(const [id,name,art,desc] of [
    ['sea_incense','Sea Incense','wave_incense','Allows Marill and Azumarill to have Azurill Eggs.'],
    ['lax_incense','Lax Incense','odd_incense','Allows Wobbuffet to have Wynaut Eggs.'],
    ['destiny_knot','Destiny Knot','focus_band','Five of a hatchling’s six individual values come from its parents.']
  ]){
    ITEMS[id]={id,name,desc,category:'held',price:0,icon:'assets/items/'+art+'.png'};
    HELD_ITEM_IDS.push(id);
  }
  const holdable=[...new Set([...HELD_ITEM_IDS,'golden_berry'])];
  function restoreBadges(s){
    if(!s.bag)return;
    for(const t of machines.slice(0,Math.min(8,s.journey?.count||0)))s.bag[t.id]=1;
  }
  // Roll only on creation. Reserve copies in other unclaimed requests too.
  function bonus(s,items,rng){
    const roll=rng();
    if(roll>=.07)return;
    const pending=new Set(Object.values(s.journey.requests||{}).flatMap(q=>q.reward?.items?.map(i=>i.item)||[]));
    const pool=roll<.01?machines.slice(8).map(t=>t.id):
      [...gear.map(g=>g[0]),'focus_band','lucky_egg','soothe_bell','smoke_ball','amulet_coin'];
    const free=pool.filter(id=>!s.bag[id]&&!items[id]&&!pending.has(id)&&
      !(s.party||[]).some(m=>m.heldItem===id)&&!(s.box||[]).some(m=>m.heldItem===id));
    if(free.length)items[free[Math.floor(rng()*free.length)]]=1;
  }
  function canLearn(mon,id){
    const tm=machine(id);
    return !!tm&&tm.learners.has(mon.statOverrideSpeciesId||mon.speciesId);
  }
  function teach(s,mon,id){
    if(!owns(s,mon)||!(s.bag[id]>0)||!canLearn(mon,id))return false;
    P.Combat.ensureCombatState(mon);
    const {move}=machine(id);
    if(Object.hasOwn(mon.moveBook,move))return false;
    const pp=P.CombatData.MOVES[move].pp;
    mon.moveBook[move]=pp;
    if(mon.moves.length<4)mon.moves.push({id:move,pp,maxPp:pp});
    return true;
  }
  function equip(s,mon,id){
    const old=mon?.heldItem||null;
    if(!mon||!owns(s,mon)||id===old||!s.bag)return false;
    if(id!==null&&(!holdable.includes(id)||!(s.bag[id]>0)))return false;
    if(id)s.bag[id]--;
    if(old)s.bag[old]=(s.bag[old]||0)+1;
    mon.heldItem=id;
    return true;
  }
  P.Training={machines,machine,holdable,canLearn,teach,equip,restoreBadges,bonus};
})(window.PokeEco);
