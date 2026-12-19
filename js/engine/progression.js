(function (global) {
  'use strict';
  const { Data } = global.PokeEco;
  const pockets = {
    all: 'All', ball: 'Poké Balls', berry: 'Berries & Treats', medicine: 'Medicine',
    field: 'Field Gear', gear: 'Held & Stones', fossil: 'Fossils', treasure: 'Treasures'
  };
  // The same allowlist gates the grid and the in-encounter purchase path.
  const stock = {
    poke_ball: 0, great_ball: 15, ultra_ball: 50,
    razz_berry: 0, pinap_berry: 0,
    potion: 0, super_potion: 10, full_heal: 20, revive: 30, hyper_potion: 45,
    fishing_lure: 0, repel: 0, honey_lure: 0
  };
  const rods = { old_rod: 1, good_rod: 25, super_rod: 60 };
  function caught(save) {
    return Data.SPECIES_LIST.reduce((n, sp) => n + (save.pokedex?.[sp.id]?.caught ? 1 : 0), 0);
  }
  function canBuy(save, id) {
    return !!save?.started && Object.prototype.hasOwnProperty.call(stock, id) && caught(save) >= stock[id];
  }
  function purchase(save, id, qty) {
    if (!canBuy(save, id) || !Number.isInteger(qty) || qty < 1 || qty > 99) return null;
    const cost = Data.ITEMS[id].price * qty;
    if (!(cost > 0 && save.pokedollars >= cost)) return null;
    save.pokedollars -= cost;
    save.bag[id] = (save.bag[id] || 0) + qty;
    const bonus = id === 'poke_ball' ? Math.floor(qty / 10) : 0;
    if (bonus) save.bag.premier_ball = (save.bag.premier_ball || 0) + bonus;
    return { cost, bonus };
  }
  function nextRod(save) {
    return Object.keys(rods).find(id => !(save.bag[id] > 0));
  }
  function claimRod(save, id) {
    if (!save.started || !id || nextRod(save) !== id || caught(save) < rods[id]) return false;
    save.bag[id] = 1;
    return true;
  }
  global.PokeEco.Progression = { pockets, stock, rods, caught, canBuy, purchase, nextRod, claimRod };
})(window);
