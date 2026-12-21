// Bounded replay of the same opportunities the visible map uses.
// No location history, timers, save writes or encounters in this module.
(function (P) {
  'use strict';
  function interval(config,empty,lure,flash,random=Math.random) {
    const min=Math.max(4000,Math.round((config.spawnMinSec || 18)*1000));
    const max=Math.max(min+2000,Math.round((config.spawnMaxSec || 34)*1000));
    return empty ? 4500+Math.floor(random()*2500)
      : Math.round((min+random()*(max-min))*(lure ? .58:flash ? .72:1));
  }
  function eligible(empty,lure,flash,park,random=Math.random) {
    return empty || lure || flash || random() < (park ? .85:.65);
  }
  function nextRipple(sea,random=Math.random) {
    return sea ? 12000+random()*6000 : 22000+random()*14000;
  }
  function rippleRoll(sea,random=Math.random) {
    return random() < (sea ? .80:.26);
  }
  function population(options,random=Math.random) {
    const {away,now,config,count,cap,park,lureUntil,flashUntil,cooldown,water,sea,rippleSlots}=options;
    const result={ages:[],ripples:[]};
    if (!Number.isFinite(away) || away<20000) return result;
    const start=now-Math.min(away,300000);
    let t=start;
    // In an empty field there is normally a fast retry. The first return roll
    // instead uses a normal arrival window, so a short absence can be quiet.
    while (count+result.ages.length<cap && t<now) {
      const lure=t<lureUntil, flash=t<flashUntil;
      t+=interval(config,false,lure,flash,random);
      if (t>now || t<cooldown || !eligible(false,lure,flash,park,random)) continue;
      const min=Math.max(30000,(config.stayMinMin||5)*60000);
      const max=Math.max(min+15000,(config.stayMaxMin||8)*60000);
      const lifetime=min+Math.floor(random()*(max-min));
      if (t+lifetime>now) result.ages.push({age:now-t,remaining:t+lifetime-now});
    }
    // Only waves that would still be visible matter.
    t=start;
    while (water && result.ripples.length<rippleSlots && (t+=nextRipple(sea,random))<=now) {
      if (rippleRoll(sea,random)) {
        const left=t+42000+Math.floor(random()*14000)-now;
        if(left>0) result.ripples.push(left);
      }
    }
    return result;
  }

  // Prefer the nearer edge of the player's path. Keep the same side for
  // head-on approaches so small changes in GPS heading don't flip the turn.
  function avoidance(east,north,bearing,side) {
    const distance=Math.hypot(east,north);
    const along=east*Math.sin(bearing)+north*Math.cos(bearing);
    const across=east*Math.cos(bearing)-north*Math.sin(bearing);
    if(distance>=22 && !(along>=0 && along<32 && Math.abs(across)<13)) return null;
    const sign=side || (across<0?-1:1);
    const outward=Math.max(1,distance);
    const lateral=along>0?1.2:.45;
    return {side:sign,heading:Math.atan2(east/outward+sign*lateral*Math.cos(bearing),
      north/outward-sign*lateral*Math.sin(bearing))};
  }

  // Use the same bounded time window as wild encounters. Keep the next roll
  // across reloads so quick exits never buy another attempt.
  function arrivals(last,now) {
    const elapsed=Math.max(0,now-last);
    const count=Math.floor(Math.min(elapsed,300000)/60000);
    return { count, cursor:now-elapsed%60000 };
  }
  P.arrivals=arrivals;
  function rareSignal(enc,natural) {
    const tier=enc.species.rarityTier;
    return !!(enc.shiny || enc.size?.isUltraRare || tier==='ultra_rare' ||
      (natural && tier==='rare' && enc.spawnPercent>0 && enc.spawnPercent<=.3));
  }
  P.FieldReturn={interval,eligible,nextRipple,rippleRoll,population,avoidance,rareSignal};
})(window.PokeEco);
