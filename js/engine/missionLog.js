// Missions own assignments and receipts. Personal conversations and the
// introductory PokéNav lesson retain their original read/claim semantics.
(function(P){
  'use strict';
  const {Progression:progress,Journey:league,Missions:research}=P;
  function book(s){
    return s.missionLog??={serial:0,seen:0,results:[]};
  }
  function belongs(m){
    if(!m || m.exchange || m.id==='oak_assignment'||m.leagueIdle||m.nurseryEgg||m.caretakerReturn||m.reward)return false;
    return !!(m.starts||m.assignment||m.missionId||m.completed||
      /^(league_(paid_|ready_|master|complete)|ready_(old|good|super)_rod|practice_(good|super)_rod|badge_|five_species_pack|regional_|sleep_ready)/.test(m.id));
  }
  function record(s,title,detail,items=[],sender='',id='',cash=0){
    const log=book(s);
    if(id && log.results.some(x=>x.id===id))return;
    log.results.unshift({id,title,detail,items,cash,sender,date:P.Storage.getTodayKey(),serial:log.serial+1});
    log.results.length=Math.min(40,log.results.length);
    log.serial++;
  }
  function receive(s,m,legacy=false){
    if(!belongs(m))return false;
    const log=book(s);
    if(m.starts && s.missionMail?.[m.starts]===m.id)progress.openMission(s,m);
    const paid=m.id==='kanto_complete'||m.id?.startsWith('regional_')||m.completed||m.attachments?.length||m.attachment||/^league_paid_/.test(m.id);
    if(paid){
      const detail=String(m.body||'').replace(/(?:^|\n)Received ₽[\s\S]*$/,'').replace(/Tap Next[^.]*\.|Look for [^.]*on the map\.|Look for the mark above their head\./gi,'').trim();
      const cash=m.cash??Number(String(m.body||'').match(/Received ₽([\d,]+)/)?.[1].replaceAll(',','')||0);
      record(s,m.title,detail,m.attachments||(m.attachment?[m.attachment]:[]),m.sender,m.id,cash);
    }else if(m.missionId && Number.isInteger(m.stage)&&legacy){
      record(s,m.title,m.body,[],m.sender,m.id);
    }else if(m.starts||m.assignment===research.forecastStudy){
      log.latest=m.title;
      log.serial++;
    }
    if(legacy&&!m.read)log.migrated=true;
    return true;
  }
  // Process old invitations in order, honoring only the current stage token.
  // Stock and cash on historical receipts were already credited.
  function migrate(s){
    if(!s.started||s.missionLog?.migratedSave)return;
    const log=book(s);
    const prior=log.serial;
    const moved=new Set();
    for(const m of [...s.pokenavInbox].reverse())if(receive(s,m,true))moved.add(m);
    s.pokenavInbox=s.pokenavInbox.filter(m=>!moved.has(m));
    if(!log.migrated && !prior)log.seen=log.serial;
    delete log.migrated;
    log.migratedSave=true;
    for(const [key,token] of Object.entries(s.missionMail||{})){
      if(s.pendingContacts?.some(m=>m.id===token)||s.pokenavInbox.some(m=>m.id===token))continue;
      progress.openMission(s,{id:token,starts:key});
    }
  }
  function leagueTitle(s,card){
    const j=s.journey,gym=P.Kanto.gyms[j.count];
    if(j.phase==='task')return gym.name+' · '+gym.steps[j.step].title;
    if(j.phase==='visit')return 'Meet '+gym.name;
    return card.detail;
  }
  // Chat previews are live links. They never store a second copy of an objective.
  function previews(s,role){
    const rows=[],j=s.journey;
    if(!s.started||P.Opening.guided(s))return rows;
    const add=(id,label,detail)=>{if(!progress.waiting(s,id))rows.push({id,label,detail})};
    if(j?.version===6&&(role==='reports'||role==='leader_'+j.count||role==='leader_'+(j.count-1)&&j.phase==='road')){
      const card=league.view(s);
      if(card&&!card.completed)add('kanto','Kanto League · '+j.count+'/8 badges',leagueTitle(s,card));
    }
    if(role==='fisherman'){
      const r=progress.mission(s,role);
      if(r)add(r.id,'Fishing survey',r.reward+' · '+Math.min(r.count,r.need)+'/'+r.need+' Water species');
    }
    const q=j?.requests?.[role];
    if(q)add(q.id,'Sidequest',league.describe(q.goal)+' · '+(q.stats[q.goal.type]||0)+'/'+q.goal.count);
    if(P.FieldJobs.roles.includes(role)){
      const task=progress.mission(s,role);
      if(task)add(task.id,task.title,task.count+'/'+task.need+' completed');
    }
    if(role==='oak'){
      for(const {def,inst} of research.getOverview(s).active){
        const stage=research.stageOf(inst);
        add(def.id,def.title,stage?stage.step.label:def.steps[0].label);
      }
      const n=progress.caught(s);
      if(s.opening&&n<P.Data.SPECIES_LIST.length)add('dex_main','Complete the Pokédex',n+'/'+P.Data.SPECIES_LIST.length+' species registered');
    }
    return rows;
  }
  function ready(s){
    if(!s.started||P.Opening.guided(s))return [];
    const rows=[],j=s.journey;
    if(j?.version===6){
      const trained=j.phase==='task'&&P.Kanto.gyms[j.count]?.steps[j.step]?.goal?.type==='trained';
      if(j.alerted||trained||j.victory){
        const card=league.view(s);
        if(card?.ready)rows.push({id:card.key,title:leagueTitle(s,card)});
      }
      for(const [role,q] of Object.entries(j.requests)){
        if(q.done&&!progress.waiting(s,q.id))rows.push({id:q.id,title:s.contacts[role]+' · Sidequest'});
      }
    }
    const rod=s.contacts?.fisherman&&!s.bag.super_rod&&progress.mission(s,'fisherman');
    if(rod?.ready&&(!s.opening||rod.id!=='old_rod'))rows.push({id:rod.id,title:rod.reward});
    for(const role of Object.keys(s.fieldJobs||{})){
      const task=P.FieldJobs.current(s,role);
      if(task?.ready&&!task.blocked&&!task.routes)rows.push({id:task.id,title:task.title});
    }
    for(const m of s.missions?.active||[]){
      if(progress.waiting(s,m.id))continue;
      const stage=research.stageOf(m);
      if(m.id===research.sleepStudy&&stage?.done)rows.push({id:m.id+'_'+stage.index,title:'The Sound of Sleep'});
      if([research.forecastStudy,research.climateSurvey,research.stripeStudy].includes(m.id)&&research.isMissionComplete(m))rows.push({id:m.id,title:research.getDefinition(m.id).title});
    }
    return rows;
  }
  // Only a deliberate action on the current card can turn in a step.
  function claim(s,id,token){
    if(!s.started||P.Opening.guided(s)||progress.waiting(s,id))return false;
    if(id==='kanto')return league.advance(s,token);
    if(progress.rods[id]){
      if(s.opening&&id==='old_rod')return false;
      const rod=progress.mission(s,'fisherman');
      if(!rod?.ready||rod.id!==id||!progress.claimRod(s,id))return false;
      const next=progress.mission(s,'fisherman');
      if(next)(s.rodNotified??={})[next.id]=true;
      record(s,rod.reward+' earned',next?'Your next fishing survey is ready.':'You’ve earned all three rods.',
        [{item:id,qty:1},{item:'fishing_lure',qty:5}],s.contacts.fisherman,'claimed_'+id);
      return true;
    }
    if(id===research.stripeStudy){
      if(!research.claimMissionReward(s,id))return false;
      record(s,'Hidden in Plain Sight','Those colors match Kecleon! Your Devon Scope is ready. Tap a stripe to reveal the Pokémon, then tap again to meet it.',[{item:'devon_scope',qty:1}],'Professor Oak',id);
      return true;
    }
    if(id===research.climateSurvey){
      if(!research.claimMissionReward(s,id))return false;
      record(s,'A Change in the Air','Thank you for the readings! I compared them with the sightings. The Pokémon appears to be Castform! I’ve never seen one myself, but they’re starting to turn up in the wild. Keep an eye out for the next ten minutes. You have a better chance of spotting one nearby.',[],'Professor Oak',id);
      return true;
    }
    if(id===research.sleepStudy){
      const m=s.missions.active.find(m=>m.id===id);
      const stage=m&&research.stageOf(m);
      if(!stage?.done||token!==stage.index)return false;
      if(!stage.last){
        if(!research.advanceStage(s,id,token))return false;
        record(s,'The Sound of Sleep · Step '+(token+1),stage.step.report,[],'Professor Oak',id+'_stage_'+token);
      }else{
        if(!research.claimMissionReward(s,id))return false;
        record(s,'The Sound of Sleep','Tap a sleeping Snorlax to play your new Poké Flute.',[{item:'poke_flute',qty:1}],'Professor Oak','sleep_result');
      }
      return true;
    }
    if(s.journey?.requests?.[token]?.id===id)return league.resolve(s,token,id);
    if(s.fieldJobs?.[token]?.id===id)return P.FieldJobs.claim(s,token,id);
    return false;
  }
  P.MissionLog={book,receive,migrate,record,claim,ready,previews,leagueTitle};
})(window.PokeEco);
