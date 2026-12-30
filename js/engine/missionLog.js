// Missions own assignments and receipts. Personal conversations and the
// introductory PokéNav lesson retain their original read/claim semantics.
(function(P){
  'use strict';
  const {Progression:progress,Journey:league,Missions:research}=P;
  function book(s){
    return s.missionLog??={serial:0,seen:0,results:[],presented:[]};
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
  // A pending invitation reserves a slot. Its missionMail token blocks progress
  // until the player explicitly accepts in the sender's conversation.
  function respond(s,m,accept){
    if(!m?.sideInvite||!s.pokenavInbox.includes(m)||s.missionMail?.[m.starts]!==m.id)return false;
    const role=m.contact,q=s.journey?.requests?.[role];
    const request=q?.id===m.starts;
    if(!request&&s.fieldJobs?.[role]?.id!==m.starts&&!s.missions?.active?.some(x=>x.id===m.starts))return false;
    if(!accept&&!request)return false;
    m.sideInvite=false;
    m.read=true;
    m.accepted=accept;
    if(accept){
      progress.openMission(s,m);
      const log=book(s);
      log.latest=m.title;
      log.latestRequest=request?{id:m.starts,sender:m.sender}:null;
      log.newQuestSerial=++log.serial;
    }else{
      delete s.journey.requests[role];
      delete s.missionMail[m.starts];
    }
    delete m.starts;
    delete m.assignment;
    return true;
  }
  function receive(s,m,legacy=false){
    if(m.sideInvite)return false;
    if(!legacy&&m.starts&&!m.completed&&(m.starts.startsWith('favor_')||
      [research.forecastStudy,research.climateSurvey].includes(m.starts)||
      (m.contact!=='fossil_maniac'&&s.fieldJobs?.[m.contact]?.id===m.starts))){
      m.sideInvite=true;
      return false;
    }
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
      log.latestRequest=m.starts?.startsWith('favor_')?{id:m.starts,sender:m.sender}:null;
      log.newQuestSerial=++log.serial;
    }
    if(legacy&&!m.read)log.migrated=true;
    return true;
  }
  // Process old invitations in order, honoring only the current stage token.
  // Stock and cash on historical receipts were already credited.
  function migrate(s){
    research.migrateSurvey(s);
    // Older saves have already seen their current cards. Seed them once,
    // before any new deliveries, so they don't crowd out fresh missions.
    if(s.started&&s.missionLog?.migratedSave&&!s.missionLog.presented){
      const ids=[...Object.values(s.journey?.requests||{}),...Object.values(s.fieldJobs||{}),...(s.missions?.active||[])];
      s.missionLog.presented=['dex_main',...(s.journey?.phase?['kanto']:[]),
        ...ids.filter(x=>x&&!progress.waiting(s,x.id)).map(x=>x.id)];
    }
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
    if(role==='fossil_maniac'){
      const observations=P.FieldJobs.fossilStudy(s);
      if(observations)add(observations.id,observations.title,observations.ready?'Collect rewards':observations.paid+'/4 specimens shown');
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
    P.Nursery?.sync(s);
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
    const ancient=P.FieldJobs.fossilStudy(s);
    if(ancient?.ready)rows.push({id:ancient.id+'_'+ancient.paid,title:ancient.title});
    for(const m of s.missions?.active||[]){
      if(progress.waiting(s,m.id))continue;
      const stage=research.stageOf(m);
      if(stage?.done)rows.push({id:m.id+'_'+stage.index,title:research.getDefinition(m.id).title});
      if([research.forecastStudy,research.climateSurvey].includes(m.id)&&research.isMissionComplete(m))rows.push({id:m.id,title:research.getDefinition(m.id).title});
    }
    return rows;
  }
  // Only a deliberate action on the current card can turn in a step.
  function claim(s,id,token){
    if(!s.started||P.Opening.guided(s)||progress.waiting(s,id))return false;
    if(id==='ancient_notes'){
      const job=P.FieldJobs.fossilStudy(s);
      if(!job?.ready||token!==job.paid)return false;
      for(const {item,qty} of job.items)s.bag[item]=(s.bag[item]||0)+qty;
      s.pokedollars+=job.cash;
      const species=s.ancientNotes.shown[token];
      const observation={139:'Look at those tentacles! Now I know how Omastar could hold prey close to its shell.',
        141:'Kabutops has blades where Kabuto had little feet. Imagine watching it hunt!',
        346:'Those petals belong to Cradily! I nearly filed its fossil with the plants.',
        348:'Armaldo still has Anorith’s markings. That’s the clue I needed to match the two fossils.'};
      s.ancientNotes.paid++;
      record(s,job.title+' · '+(token+1)+'/4',observation[species]+(token===3?' That completes the collection. Thank you for sharing your discoveries!':' Thank you! I’ll see you on my next trip.'),job.items,'Fossil Maniac',id+'_'+token,job.cash);
      return true;
    }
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
    if(id===research.climateSurvey){
      if(!research.claimMissionReward(s,id))return false;
      record(s,'A Change in the Air','Thanks for keeping an eye on the sky! The changes you noticed match the sightings. The Pokémon appears to be Castform! I’ve never seen one myself, but they’re starting to turn up in the wild. Keep an eye out for the next ten minutes. You have a better chance of spotting one nearby.',[],'Professor Oak',id);
      return true;
    }
    if([research.sleepStudy,research.stripeStudy,research.paintStudy,research.relicStudy,research.symbolStudy].includes(id)){
      const m=s.missions.active.find(m=>m.id===id);
      const stage=m&&research.stageOf(m);
      if(!stage?.done||token!==stage.index)return false;
      if(!stage.last){
        if(!research.advanceStage(s,id,token))return false;
        record(s,research.getDefinition(id).title+' · Step '+(token+1),stage.step.report,[],'Professor Oak',id+'_stage_'+token);
      }else{
        if(!research.claimMissionReward(s,id))return false;
        if(id===research.symbolStudy||id===research.paintStudy||id===research.relicStudy)record(s,research.getDefinition(id).title,stage.step.report,[],'Professor Oak',id);
        else if(id===research.stripeStudy)record(s,'Hidden in Plain Sight',stage.step.report,[{item:'devon_scope',qty:1}],'Professor Oak',id);
        else record(s,'The Sound of Sleep','Inspect a sleeping Snorlax, then tap the Poké Flute to play it.',[{item:'poke_flute',qty:1}],'Professor Oak','sleep_result');
      }
      return true;
    }
    if(s.journey?.requests?.[token]?.id===id)return league.resolve(s,token,id);
    if(s.fieldJobs?.[token]?.id===id)return P.FieldJobs.claim(s,token,id);
    return false;
  }
  P.MissionLog={book,respond,receive,migrate,record,claim,ready,previews,leagueTitle};
})(window.PokeEco);
