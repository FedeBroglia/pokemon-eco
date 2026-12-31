// Manual field actions share the battle camera but never create a battle.
(function (P) {
  'use strict';
  const {setTimeout,clearTimeout}=window.PokeEco?.clock || window;
  // Interpolate the familiar difficulty colours. Change only when the odds change.
  const ringStops=[[0,173,13,35],[.15,249,115,22],[.28,234,179,8],[.45,132,204,22],[.70,34,197,94],[1,16,236,159]];
  function ringColour(p){
    const i=Math.max(1,ringStops.findIndex(row=>p<=row[0]));
    const a=ringStops[i-1],b=ringStops[i],t=(p-a[0])/(b[0]-a[0]);
    return 'rgb('+[1,2,3].map(k=>Math.round(a[k]+(b[k]-a[k])*t)).join(',')+')';
  }
  // Use the smallest *visible* ring for the green endpoint. At zero the object is gone.
  function paintRing(el,scale,minimum){
    const progress=Math.max(0,Math.min(1,(1-scale)/(1-minimum)));
    el.style.transform='scale('+scale+')';
    el.style.borderColor=ringColour(.035+.8*progress**1.55);
  }
  const moves = {
    cut_bush:      {key:'cut', label:'Cut', dailyField:'cutsUsed', hits:4},
    smash_rock:    {key:'rock_smash', label:'Rock Smash', dailyField:'rockSmashesUsed', hits:6},
    dig_patch:     {key:'dig', label:'Dig', dailyField:'digsUsed', hits:5},
    headbutt_tree: {key:'headbutt', label:'Headbutt', dailyField:'headbuttsUsed', hits:3}
  };

  function remaining(mon,move,daily) {
    const info=P.Ecology.getPartnerMoStatus(mon,move.key);
    if(!info.unlocked) return 0;
    const used=mon?.uid && daily.fieldUses ? daily.fieldUses[mon.uid]?.[move.key] : daily[move.dailyField];
    return Math.max(0,(info.charges??3)-(used||0));
  }
  function spend(mon,move,daily) {
    if(mon?.uid) {
      // Preserve charges already spent before this save acquired individual counters.
      const ledger=(daily.fieldUses??={});
      const counts=(ledger[mon.uid]??={});
      counts[move.key]=(counts[move.key]||0)+1;
    }
    daily[move.dailyField]=(daily[move.dailyField]||0)+1;
  }
  function pick(party,lead,move,daily) {
    const members=[...new Set([lead,...party])].filter(m=>m && party.includes(m));
    return members.find(m=>remaining(m,move,daily)) ||
      members.find(m=>P.Ecology.getPartnerMoStatus(m,move.key).canLearn) || null;
  }
  function check(move, partner, daily, env, free=false) {
    const mo = P.Ecology.getPartnerMoStatus(partner, move.key);
    if (!mo.unlocked) return mo.reason;
    if (move.key === 'dig' && (env.onWater || ['freshwater','saltwater'].includes(env.biome)))
      return 'Head back to dry land to use Dig.';
    if (!free && !remaining(partner,move,daily))
      return (partner.nickname || P.Data.SPECIES_BY_ID[partner.speciesId].name) + ' is tired. Rest at a Pokémon Center or try tomorrow.';
    return '';
  }

  function resolve(asset, state, daily, env, table, mimic,mon,free=false) {
    if (asset.used) return;
    const move = moves[asset.kind];
    const roll = {
      cut: () => mimic(asset)
        ? {type:'encounter', encounter:P.Ecology.createSpecialEncounter(185,env,'A tree in disguise!')}
        : P.Ecology.rollCutOutcome(env),
      rock_smash: () => P.Ecology.rollRockSmashOutcome(env,state),
      headbutt: () => P.Ecology.rollHeadbuttOutcome(env),
      dig: () => P.Ecology.rollDigOutcome(env,table,state)
    };
    const result = asset.linkedEncounter ? {type:'encounter', encounter:asset.linkedEncounter} : P.Discoveries.uncover(roll[move.key](),move.key);
    asset.used = true;
    if(!free) spend(mon,move,daily);
    if (move.key === 'rock_smash') P.FieldJobs.record(state,'smash');
    if (move.key === 'dig') state.stats.digsTotal = (state.stats.digsTotal || 0) + 1;
    if (result.type === 'coins') state.pokedollars += result.coins;
    if (result.type === 'item') state.bag[result.item.id] = (state.bag[result.item.id] || 0) + result.qty;
    if (result.type === 'treasure') state.treasures[result.treasure.id] = (state.treasures[result.treasure.id] || 0) + 1;
    return result;
  }

  function create(camera,cutIn) {
    const $ = id => document.getElementById(id);
    const overlay = $('field-move'), target = $('move-target'), object = $('move-object');
    const partner = $('move-partner'), meter = $('move-meter'), drop = $('move-drop');
    const ring=$('move-ring');
    const back = $('move-back'), tip = $('move-tip');
    const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    let current = null, hold, timer;
    function stopHold() { clearTimeout(hold); }
    function close() {
      if (!current) return;
      stopHold();
      clearTimeout(timer);
      const previous = current.focus;
      current = null;
      overlay.hidden = true;
      camera.endAction();
      previous?.focus?.({preventScroll:true});
    }
    function cancel() {
      if (!current?.done) close();
    }
    function begin(asset, mon, biome, commit) {
      if (current || camera.active) return;
      const move = moves[asset.kind];
      current = {asset,move,mon,commit,hits:0,focus:document.activeElement};
      overlay.dataset.kind = asset.kind;
      back.disabled = target.disabled = false;
      drop.hidden = true;
      drop.replaceChildren();
      object.className = '';
      object.querySelectorAll('span,i').forEach(el => el.remove());
      object.querySelector('img').src = asset.kind==='smash_rock' ? 'assets/field/breakable_rock.png'
        : P.GbaAssets.getWorldAssetUrl(asset.kind,asset.subType,0);
      const sprite = partner.querySelector('img');
      sprite.alt = mon.nickname || P.Data.SPECIES_BY_ID[mon.speciesId].name;
      sprite.onerror = () => { sprite.onerror = null; sprite.src = P.Data.getFallbackSpriteUrl(mon.speciesId,!!mon.shiny); };
      sprite.src = P.Data.getGen5AnimatedUrl(mon.speciesId,!!mon.shiny,true,mon.form);
      $('move-name').textContent = move.label;
      meter.replaceChildren(...Array.from({length:move.hits},()=>document.createElement('span')));
      paintRing(ring.firstElementChild,1,1/move.hits);
      target.setAttribute('aria-label',move.label + ' with ' + sprite.alt);
      tip.textContent = 'Tap or hold the ' + ({cut:'tree',rock_smash:'rock',dig:'patch',headbutt:'tree'})[move.key];
      overlay.hidden = false;
      if (!camera.action(asset,biome,overlay)) { close(); return; }
      const session=current;
      if(cutIn){
        target.disabled=session.intro=true;
        cutIn(move.key,move.label,()=>{
          if(current!==session)return;
          session.intro=target.disabled=false;
          target.focus({preventScroll:true});
        },mon);
      }else target.focus({preventScroll:true});
      return true;
    }
    function strike() {
      const s = current;
      if (!s || s.intro || s.done || overlay.classList.contains('enc-arriving') || document.hidden) return;
      meter.children[s.hits++].classList.add('filled');
      P.SoundFx?.playFieldMove(s.move.key);
      // Field moves use the capture ring to show remaining hits, with no timing penalty.
      paintRing(ring.firstElementChild,1-s.hits/s.move.hits,1/s.move.hits);
      if (!reduced()) {
        const heavy = s.move.key==='rock_smash' || s.move.key==='dig';
        const shake = heavy ? 'translate(6px,-3px)' : 'rotate(10deg)';
        object.animate([{transform:'none'},{transform:shake},{transform:heavy?'translateX(-5px)':'rotate(-7deg)'},{transform:'none'}],180);
        s.lunge?.cancel();
        s.lunge=partner.querySelector('img').animate([
          {translate:'0 0'}, {translate:'-5% 2%',rotate:'-4deg',offset:.18},
          {translate:'23% -15%',rotate:'7deg',offset:.49}, {translate:'0 0'}
        ],{duration:205,easing:'ease-out'});
      }
      if (s.hits < s.move.hits) return;
      s.done = true;
      stopHold();
      back.disabled = target.disabled = true;
      const result = s.commit();
      if (!result) return close();
      if (['cut','rock_smash'].includes(s.move.key)) {
        const frames = document.createElement('span');
        frames.className = 'breaking-frames';
        object.append(frames);
      }
      object.className = 'field-impact ' + s.asset.kind;
      if (!reduced()) {
        for (let i=-2;i<=2;i++) {
          const bit = document.createElement('i');
          bit.style.setProperty('--dx',i*32+'px');
          bit.style.setProperty('--dy',(-32-Math.abs(i)*9)+'px');
          bit.style.animationDelay = (90+Math.abs(i)*45)+'ms';
          object.append(bit);
        }
      }
      tip.textContent=s.move.label+'!';
      function present(){
        if(current!==s)return;
        object.querySelector('.breaking-frames')?.remove();
        reveal();
      }
      const enc = result.encounter;
      const falling=enc && result.capture && s.move.key==='headbutt' && !reduced();
      if(falling){
        // Warm the actual capture sprite during the last tree shake.
        const warm=new Image();
        warm.src=P.Data.getGen5AnimatedUrl(enc.speciesId,!!enc.shiny,false,enc.species.form);
        const start=performance.now();
        timer=setTimeout(function land(){
          if(current!==s)return;
          if(!warm.complete && performance.now()-start<900){timer=setTimeout(land,40);return;}
          present();
        },300);
        return;
      }
      const item = result.item || result.treasure;
      drop.className=enc?'encounter':result.type;
      if (result.type === 'coins') drop.textContent = '+' + result.coins + '₽';
      else if (enc || item) {
        const img = new Image();
        img.alt = enc?.species.name || item?.name;
        img.src = enc ? P.Data.getFallbackSpriteUrl(enc.speciesId,!!enc.shiny) : P.GbaAssets.getItemIconUrl(item.id);
        drop.append(img);
      }
      function reveal(){
        if(current!==s)return;
        if(result.capture && camera.handoff?.(falling)){
          current=null;if(!falling)overlay.hidden=true;
          result.capture();return;
        }
        if(item||result.type==='coins')P.SoundFx?.playFieldMove('item_pickup');
        drop.hidden=false;
        tip.textContent=enc?'A wild '+enc.species.name+' appeared!':(result.text||'Nothing here this time.');
        timer=setTimeout(close,1250);
      }
      timer=setTimeout(present,reduced()?0:580);

    }
    target.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button!==0 || !current || current.intro || current.done) return;
      e.preventDefault();
      target.setPointerCapture(e.pointerId);
      strike();
      function repeat() {
        strike();
        if (current && !current.done) hold = setTimeout(repeat,220);
      }
      if (current && !current.done) hold = setTimeout(repeat,430);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) target.addEventListener(type,stopHold);
    target.addEventListener('click',e => { if (e.detail===0) strike(); });
    target.addEventListener('contextmenu',e => e.preventDefault());
    back.addEventListener('click',cancel);
    overlay.addEventListener('keydown',e=>{
      if (e.key==='Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
      if (e.key==='Tab') { e.preventDefault(); (document.activeElement===back ? target : back).focus(); }
    });
    window.addEventListener('blur',stopHold);
    document.addEventListener('visibilitychange',()=>{if(document.hidden) {stopHold(); if(current?.done) close();}});
    return {begin,cancel,get active(){return !!current;},get asset(){return current?.asset;}};
  }
  P.FieldMoves = {ringColour,paintRing,moves,check,resolve,create,pick,remaining,spend};
})(window.PokeEco);
