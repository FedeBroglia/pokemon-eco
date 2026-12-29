// Opening state is attached explicitly at profile creation or migration.
// Missing state on an established profile must never start the tutorial.
(function(P){
  'use strict';
  function attach(s,fresh=false){
    if(!s?.started)return;
    if(s.opening){upgrade(s);return;}
    s.opening={version:1,stage:fresh?'waiting':'free',seconds:0,field:fresh?0:900,
      kit:!!s.battleKit,partyTip:!fresh&&s.party.length>=6,legacy:!fresh};
    if(fresh){
      s.bag.poke_ball=0;
      s.bag.razz_berry=0;
      s.everstoneGifted=false;
    }else{
      s.battleKit=true; // Medicine access is independent of the Nurse’s first gift.
      if(s.firstWaterCatch&&!s.bag.old_rod&&!s.bag.good_rod&&!s.bag.super_rod)s.fisherIntroPending=true;
    }
    upgrade(s);
  }
  function upgrade(s){
    const o=s.opening;
    P.Progression?.repairFishing(s);
    if(o.version>=2)return P.Journey?.migrate(s);
    o.version=2;
    if(!s.friendshipIntroduced){delete s.bondIntro;s.walkFriendMeters=0;}
    if(s.bag.old_rod||s.bag.good_rod||s.bag.super_rod)o.careAt=o.field+30;
    P.Journey?.migrate(s);
  }
  function guided(s){return !!s?.opening&&s.opening.stage!=='free';}
  function stage(s,key){
    const o=s.opening;
    if(key==='free'&&o.stage==='farewell'&&!o.lessonPack){
      o.lessonPack=true;
      s.bag.poke_ball=(s.bag.poke_ball||0)+5;
    }
    o.stage=key;o.seconds=0;
  }
  function read(s,m){
    if(m.id!=='oak_assignment'||s.opening?.stage!=='mail')return;
    s.bag.poke_ball+=15;
    s.bag.razz_berry++;
    stage(s,'sent');
  }
  function tick(s,dt){
    const o=s.opening;
    if(!o)return false;
    if(o.stage==='free'){
      o.field+=dt;
      if(s.fisherIntroPending)o.fishTime=(o.fishTime||0)+dt;
      return P.Journey?.tick(s,dt)||false;
    }
    o.seconds+=dt;
    if(o.stage==='waiting'&&o.seconds>=5){
      stage(s,'mail');
      P.Progression.addMessage(s,'oak_assignment','Professor Oak','Your first assignment',
        'Your main mission is to catch every species of Pokémon. I’ll send supplies as your Pokédex grows. Here are 15 Poké Balls and a Razz Berry to start you off!',
        {contact:'oak',assignment:'dex_main',leadReplies:[
          'Hello, '+s.trainerName+'! This is your PokéNav Inbox. Tap a contact here to read their messages or ask a question.',
          'Main missions help you along your journey. Side quests are optional favors. Every mission has a reward! You can check your progress under MISSIONS.'
        ],attachments:[{item:'poke_ball',qty:15,gift:true},{item:'razz_berry',qty:1,gift:true}]});
      return true;
    }
    if(o.stage==='sent'&&o.seconds>=5){stage(s,'pidgey');return true;}
    return false;
  }
  function health(s){
    const o=s.opening;
    if(!o||guided(s)||!s.party.length)return false;
    const before=o.nurse, was=o.wiped;
    const wipe=s.party.every(m=>m.hp<=0);
    if(!s.contacts?.nurse_joy && s.party.some(m=>m.hp<=0))o.nurse='intro';
    else if(wipe&&!o.nurse)o.nurse='rescue';
    o.wiped=wipe;
    return before!==o.nurse||was!==wipe;
  }
  function visitor(s){
    const o=s.opening;
    if(!o||guided(s))return;
    if(o.nurse&&(o.wiped||o.nurse==='paid'))return 'nurse_joy';
    const match=P.Journey?.currentMatch(s);
    const leader=(match?.intro||match?.final)?'leader_'+match.index:null;
    const bond=!!s.bondIntro&&!s.friendshipIntroduced;
    if(leader&&o.current===leader)return leader;
    if(o.current==='caretaker'&&bond)return 'caretaker';
    if(o.current==='nurse_joy'&&o.nurse)return 'nurse_joy';
    if(s.fisherIntroPending&&o.fishTime>=10)return 'fisherman';
    if(o.nurse)return 'nurse_joy';
    if(o.field<(o.nextStory||0))return;
    if(leader && (!bond || (match.intro && o.leaderAt<=s.bondIntro.at)))return leader;
    if(bond)return 'caretaker';
    if(s.journey?.unlocks?.fossil&&(!s.contacts?.fossil_maniac||s.fossilVisits?.length))return 'fossil_maniac';
    if(s.journey?.chef&&!s.contacts?.chef)return 'chef';
  }
  function healed(s,name){
    const o=s.opening;
    o.nurse=null;o.wiped=false;
    const first=!(s.contacts??={}).nurse_joy;
    s.contacts.nurse_joy=name;
    const kit=!o.kit;
    if(kit){
      o.kit=true;
      s.bag.potion=(s.bag.potion||0)+5;
      s.bag.revive=(s.bag.revive||0)+4;
    }
    return {first,kit};
  }
  function rescueTrainer(s,battle,name){
    if(battle.mode!=='trainer'||battle.rescued||!s.party.length||s.party.some(m=>m.hp!==0))return;
    const paid=P.Combat.settleTrainerLoss(s,battle,true);
    battle.rescued=true;
    P.Combat.healPartyFull(s.party);
    const welcome=healed(s,name);
    s.opening.nurse_joyName=name;
    s.opening.nextStory=s.opening.field+4;
    return {...welcome,paid,name};
  }
  function certificates(s){
    let changed=false;
    for(const [name,lo,hi] of [['Kanto',1,151],['Johto',152,251],['Hoenn',252,386]]){
      const id='regional_'+name;
      if(s.surveys?.[id])continue;
      let n=lo;
      while(n<=hi&&s.pokedex?.[n]?.caught)n++;
      if(n<=hi)continue;
      (s.surveys??={})[id]=P.Storage.getTodayKey();
      P.Progression.addMessage(s,id,'Professor Oak',name+' field certificate',
        'Every single species from '+name+'! I’ve signed your field certificate. What a collection!',{contact:'oak'});
      changed=true;
    }
    return changed;
  }
  const storyRange=110;
  function storyOpacity(meters){
    // Ease persistent visitors out over the last 25 metres before relocation.
    return Math.max(0,Math.min(1,(storyRange-meters)/25));
  }
  P.Opening={storyRange,storyOpacity,attach,guided,stage,read,tick,health,visitor,healed,rescueTrainer,certificates};
})(window.PokeEco);
