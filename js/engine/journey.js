(function(P){
  'use strict';
  const {gyms,start,pools,scheduler,unlocks,questions,name:title,sender,finish}=P.Kanto;
  const bands=[[2,6,8],[5,10,12],[8,14,16],[11,18,21],[15,23,26],[19,28,31],[23,33,36],[27,38,42],[32,45,50]];
  const leaders=gyms.map(g=>[g.name,g.badge,g.intro,g.steps.filter(s=>s.goal).map(s=>s.goal),
    g.steps.filter(s=>s.kind==='trainer').map(s=>[s.opponent,s.team]),g.steps.at(-1).team.map(t=>[t.species])]);
  const roles=pools.map(p=>p.id.replace('gym','leader_'));
  const id='kanto', sideRoles=roles;
  const responseDelay=3000;
  function message(s,key,who,subject,body,extra,delayed=false){
    if(!delayed)return P.Progression.addMessage(s,key,who,subject,body,extra);
    P.Progression.queueContact(s,key,who,subject,body,extra,responseDelay);
  }
  const waiting=(s,key=id)=>P.Progression.waiting(s,key);
  const taskText={nursery:'{c}',
    walk:'Explore on foot (m)',win:'Win a wild or Trainer battle',wild:'Defeat wild Pokémon',typed:'Catch {c} Pokémon',effective:'Land super effective hits',
    hook:'Reel in Pokémon',excellentCast:'Make Excellent casts',useMove:'Land {c} attacks',level:'Gain levels across your party',
    evolvedWin:'Win with an evolved Pokémon',harvest:'Harvest berry trees',nest:'Activate grass nests',status:'Inflict a status in separate battles',
    peaceful:'Catch without battling',streak:'Throw {c} in a row',typedWin:'Win with a {c} Pokémon',size:'Catch {c} Pokémon',
    quiz:'Answer Blaine’s questions correctly',trained:'Own Pokémon at Lv. 35 or higher',moveWin:'Win with a {c} move',
    resist:'Take not very effective hits',dig:'Use Dig at dig patches',
    stronger:'Defeat higher-level opponents',catch:'Catches',field:'Different field objects',dex:'New species',side:'Sidequests',
    species:'Catch any of these Pokémon · {c}',different:'Catch different {c} species',source:'Catch a {c}',smash:'Break rocks',
    great:'Make Great or Excellent casts',feed:'Feed berries to wild Pokémon',night:'Catch at night',finish:'Win with different finishers'
  };
  const describe=t=>taskText[t.type].replace('{c}',t.condition);
  function init(s){
    return s.journey??={count:0,seconds:0,history:[],stats:{}};
  }
  const key=j=>j.phase+'_'+j.count+'_'+j.step;
  const task=j=>j.phase==='start'?start:j.phase==='road'?gyms[j.count].road:gyms[j.count]?.steps[j.step];
  function goals(j){
    const entry=task(j);
    // A full Pokédex can force the distinct route without a choice screen.
    // Keep previously finished objectives intact on older saves.
    if(j.phase==='road'&&j.useDistinct&&entry?.goals.some(t=>t.distinctCount)){
      return entry.goals.map(t=>t.distinctCount?{...t,count:j.forcedDistinctCount||t.distinctCount}:t);
    }
    return entry?.goals||[entry?.goal].filter(Boolean);
  }
  const isGoal=j=>['start','road','task'].includes(j.phase);
  function total(s,j,t){
    if(t.type==='trained'){
      const eligible=[...s.party,...s.box,...(s.careStays||[]).map(c=>c.mon)].filter(m=>m?.level>=35);
      return Math.max(j.stats.trained||0,new Set(eligible.map(m=>m.uid||m)).size);
    }
    if(t.type==='walk')return Math.floor(j.stats.walk||0);
    return j.stats[t.type]||0;
  }
  function ready(s,j){
    if(j.victory?.key===key(j))return true;
    return isGoal(j)&&!waiting(s)&&goals(j).length>0&&goals(j).every(t=>total(s,j,t)>=t.count);
  }
  function enoughNewSpecies(s,j){
    const need=goals(j).find(t=>t.type==='dex').count-(j.stats.dex||0);
    let left=0;
    for(const sp of P.Data.SPECIES_LIST){
      if(!s.pokedex[sp.id]?.caught&&!P.FieldRules.reserved(sp.id)&&!P.FieldRules.paused(sp.id)&&++left>=need)return true;
    }
    return false;
  }
  function assign(s,phase,step=-1,delayed=false){
    const j=init(s);
    Object.assign(j,{phase,step,fixedExercise:true,stats:{},seen:[],route:null,practice:0,roadSpecies:[],alerted:false});
    if(phase==='visit'){s.opening.leaderAt=s.opening.field;return}
    if(phase==='done')return;
    const entry=task(j),lines=(entry.team?'Look for '+entry.opponent+' on the map. Win the battle to continue.':entry.message||entry.text||'').replaceAll('[Name]',s.trainerName||'Trainer').split('\n');
    if(phase==='road'){
      j.forcedDistinctCount=null;
      j.useDistinct=false;
      j.useDistinct=!enoughNewSpecies(s,j);
      if(j.useDistinct)j.forcedDistinctCount=goals(j).find(t=>t.type==='dex').count;
    }
    message(s,'league_'+key(j),sender,title+' · '+entry.title,lines.pop(),{contact:'reports',leadReplies:lines,assignment:id,starts:id},delayed);
  }
  function migrate(s){
    if(!s?.started||!s.opening)return;
    const j=init(s);
    // Keep the prototype invitation out of the inbox while Fly is shelved.
    // Retain it with its original read state for a later return.
    if(j.unlocks?.fly&&!unlocks[6].enabled&&!j.savedFlightInvite){
      const at=s.pokenavInbox?.findIndex(m=>m?.id==='oak_fly')??-1;
      if(at>=0)j.savedFlightInvite=s.pokenavInbox.splice(at,1)[0];
    }else if(unlocks[6].enabled&&P.Sky&&j.savedFlightInvite){
      (s.pokenavInbox??=[]).push(j.savedFlightInvite);
      delete j.savedFlightInvite;
    }
    P.Training?.restoreBadges(s);
    if(j.version===6){
      // Old saves may already have badges but no corresponding contacts.
      if(!j.contactRosterChecked){
        s.contacts??={};
        for(let i=0;i<j.count&&i<gyms.length;i++)s.contacts['leader_'+i]??=gyms[i].name;
        j.contactRosterChecked=true;
      }
      // An unclaimed completed leg stays complete if its distance target increases.
      if((j.phase==='road'||j.phase==='start')&&j.alerted){
        j.stats.walk=goals(j).find(t=>t.type==='walk').count;
      }
      if(j.phase==='road'&&j.useDistinct&&!j.forcedDistinctCount){
        const goal=task(j).goals.find(t=>t.type==='dex');
        j.forcedDistinctCount=j.stats.dex>=goal.count?goal.count:(goal.distinctCount??goal.count);
      }
      // Preserve completed steps and proportional credit for retired routes.
      if(j.phase==='task'&&!j.fixedExercise){
        const entry=task(j),g=entry?.goal;
        const previous={2:{wild:['level',12,20]},3:{feed:['harvest',12,18],peaceful:['nest',4,16]},
          4:{status:['status',15,30]},6:{size:['size',12,40]},7:{stronger:['stronger',20,50]}}[j.count]?.[g?.type];
        if(previous){
          const [type,n,alt]=previous,old=j.stats[type]||0;
          j.stats[g.type]=j.alerted||old>=n?g.count:Math.max(j.stats[g.type]||0,
            type===g.type?old:Math.floor(old*g.count/n),Math.floor((j.practice||0)*g.count/alt));
          j.route=null;j.practice=0;
          for(const m of [...(s.pokenavInbox||[]),...(s.pendingContacts||[])])if(m.id==='league_'+key(j)){
            m.title=title+' · '+entry.title;m.body=entry.text;
          }
        }
        j.fixedExercise=true;
      }
      if(j.count>=gyms.length&&j.phase==='done'&&!j.masterAward){
        j.masterAward=true;
        const gift={item:'master_ball',qty:1};
        reward(s,{cash:0,items:[gift]});
        message(s,'league_master','PokéNav Reports','Kanto League reward','Your eight Badges earned you a Master Ball!',{contact:'reports',attachments:[{...gift,gift:true}]});
      }
      return;
    }
    Object.assign(j,{version:6,stats:j.stats||{},history:j.history||[],seconds:0,sideClock:0,rollClock:0,requests:{},serial:0,unlocks:{}});
    s.contacts??={};
    for(let i=0;i<j.count;i++)s.contacts['leader_'+i]??=gyms[i].name;
    for(const k of Object.keys(s.missionMail||{}))if(k.startsWith('gym_'))delete s.missionMail[k];
    for(const m of s.pokenavInbox||[])if(m.brockInvite||m.assignment?.startsWith('gym_')){m.read=true;delete m.assignment;delete m.starts;}
    if(j.count>=gyms.length)assign(s,'done');
    else if(j.active){
      const old=j.stats,step=j.step??Math.min(4,2*(j.trainee||0));
      if(!j.met||step<0)assign(s,'visit');
      else {
        assign(s,'task',step);
        if(step===0||step===4)j.stats={...old};
      }
    }else if(j.count)assign(s,'road');
    else j.phase='waiting';
  }
  function reward(s,r){
    s.pokedollars=(s.pokedollars||0)+r.cash;
    for(const g of r.items)s.bag[g.item]=(s.bag[g.item]||0)+g.qty;
    return '₽'+r.cash+r.items.map(g=>' · '+g.qty+' × '+P.Data.ITEMS[g.item].name).join('');
  }
  function pay(s,j,body,delayed=false){
    const entry=task(j),items=entry.reward.items;
    const prize=reward(s,entry.reward);
    const gym=gyms[j.count];
    const goal=entry.goal,alternative=goal?.alternative;
    const summary=alternative&&selected(j)==='alternate'?alternative.label+' · '+alternative.count+'/'+alternative.count:
      goal?describe(goal)+' · '+goal.count+'/'+goal.count:'';
    const result=entry.kind==='leader'?gym.badge+' Badge earned. Your party was healed. Wild Pokémon can now reach Lv. '+gym.cap+'.':
      entry.team?'You defeated '+entry.opponent+'.':j.phase==='road'?'You can now meet '+gym.name+'.':summary;
    message(s,'league_paid_'+key(j),P.MissionLog&&j.phase==='task'?gym.name:sender,entry.title,P.MissionLog?result:body+'\nReceived '+prize+'.',
      {contact:'reports',cash:entry.reward.cash,attachments:items.map(x=>({...x,gift:true}))},delayed);
    return prize;
  }
  function advance(s,expected){
    const j=init(s);
    if(key(j)!==expected||!ready(s,j))return false;
    if(j.victory?.key===expected){
      const victory=j.victory;
      delete j.victory;
      finishVictory(s,j,victory,false);
      return true;
    }
    // If the player already pressed Next, don't send a stale prompt.
    if(s.pendingContacts)s.pendingContacts=s.pendingContacts.filter(m=>m.id!=='league_ready_'+expected);
    pay(s,j,task(j).done||'Your field checklist is complete. Look for '+gyms[j.count].name+' nearby.');
    if(j.phase==='task')assign(s,'task',j.step+1);
    else assign(s,'visit');
    return true;
  }
  function currentMatch(s){
    const j=s.journey;
    if(!j||j.victory||j.count>=gyms.length||waiting(s)||!['visit','task'].includes(j.phase))return;
    const g=gyms[j.count],intro=j.phase==='visit',entry=intro?g.steps.at(-1):task(j);
    if(!entry?.team)return;
    return {id:key(j),index:j.count,intro,leader:g.name,name:entry.opponent,final:!intro&&entry.kind==='leader',
      story:intro?g.intro:j.retryKey===key(j)?entry.retry:entry.text,bonus:entry.bonus,retry:entry.retry,roster:entry.team.map(t=>[t.species,5])};
  }
  function greet(s,match){
    if(!match?.intro||currentMatch(s)?.id!==match.id)return false;
    assign(s,'task',0);return true;
  }
  function lostMatch(s,match){
    if(!match||match.intro||match.id!==currentMatch(s)?.id)return false;
    s.journey.retryKey=match.id;
    return true;
  }
  function win(s,match){
    const j=init(s),actual=currentMatch(s);
    if(!actual||actual.intro||actual.id!==match?.id)return '';
    const g=gyms[j.count],entry=task(j);
    delete j.retryKey;
    const victory={key:key(j),name:actual.name,final:actual.final};
    if(actual.final){
      s.contacts['leader_'+j.count]=g.name;
      P.Combat.healPartyFull(s.party);
      victory.team=s.party.map(m=>({id:m.speciesId,level:m.level}));
      victory.date=P.Storage.getTodayKey();
      const partner=s.party.find(m=>m.uid===s.partnerUid);
      if(partner){
        const book=partner.playground??={};
        (book.wins??={})[g.name]=victory.date;
      }
    }
    if(P.MissionLog){
      j.victory=victory;
      j.alerted=true;
    }else finishVictory(s,j,victory,true);
    return entry.done;
  }
  function finishVictory(s,j,actual,delayed){
    const g=gyms[j.count],entry=task(j);
    if(!actual.final){
      pay(s,j,'You beat '+actual.name+'!',delayed);
      assign(s,'task',j.step+1,delayed);
    }else{
      const role='leader_'+j.count;
      j.history.push({collection:'kanto',name:g.name,badge:g.badge,date:actual.date,team:actual.team});
      pay(s,j,g.badge+' Badge earned! Wild Pokémon can now reach Lv. '+g.cap+'.',delayed);
      j.count++;j.seconds=0;
      message(s,'badge_'+g.badge,g.name,g.badge+' Badge',entry.done.split('\n').at(-1),{contact:role},delayed);
      if(j.count===gyms.length){
        j.masterAward=true;
        assign(s,'done');
        message(s,'kanto_complete',sender,title,finish.replaceAll('[Name]',s.trainerName||'Trainer'),{contact:'reports',assignment:id},delayed);
      }else assign(s,'road',-1,delayed);
    }
  }
  // A route locks only the competing objective. Other checklist entries
  // and sidequests keep their own counters. Read existing Misty saves too.
  function routeGoal(j){
    if(j.phase==='task'&&task(j)?.goal?.alternative)return task(j).goal;
    if(j.phase==='road'&&!j.useDistinct)return goals(j).find(t=>t.type==='dex');
  }
  const selected=j=>j.route==='fish'?'primary':j.route==='land'?'alternate':j.route;
  function needsChoice(s,j){
    const t=routeGoal(j);
    return !!t&&!selected(j)&&total(s,j,t)<t.count;
  }
  function chooseRoute(s,expected,route){
    const j=init(s);
    if(key(j)!==expected||waiting(s)||!needsChoice(s,j)||j.alerted)return false;
    if(j.phase==='task'&&j.count===1)route=selected({route});
    if(!['primary','alternate'].includes(route))return false;
    if(j.phase==='road'&&route==='primary'&&!enoughNewSpecies(s,j))return false;
    j.route=route;
    return true;
  }
  function view(s){
    const j=init(s), card={id,giver:sender+' · Main mission',title,key:key(j)};
    if(!j.phase||j.phase==='waiting')return null;
    if(j.phase==='done')return {...card,detail:'All eight Kanto Badges earned!',completed:true};
    const g=gyms[j.count],match=currentMatch(s);
    if(j.phase==='visit')return {...card,detail:'Meet '+g.name+' to begin your Gym challenge.',match};
    const entry=task(j);
    card.reward=entry.reward;
    card.objectives=goals(j).map(t=>({type:t.type,condition:t.condition,count:t.count,value:total(s,j,t)}));
    if(j.phase==='task'&&j.count===1&&selected(j)==='primary'&&!s.bag.old_rod&&!s.bag.good_rod&&!s.bag.super_rod)card.detail='Defeat the Fisherman for a rod and fish at ripples.';
    if(j.phase==='task')card.title+=' · '+g.badge+' '+(j.step+1)+'/6';
    card.detail??=entry.title;
    if(waiting(s))return card;
    if(match)return {...card,match,progress:'Look for '+match.name+' on the map.'};
    card.progress=goals(j).map(t=>(t.type==='dex'&&j.useDistinct?'Different catches':describe(t))+' '+Math.min(t.count,total(s,j,t))+'/'+t.count).join('\n');
    const option=routeGoal(j);
    if(option){
      const index=goals(j).indexOf(option),rows=card.progress.split('\n');
      const a=option.alternative;
      const other=a?a.label+' '+(j.practice||0)+'/'+a.count:
        'Catch different species '+(j.roadSpecies?.length||0)+'/'+roadTarget(j);
      const finishedOther=a?j.practice>=a.count:j.roadSpecies?.length>=roadTarget(j);
      if(needsChoice(s,j)){
        const unavailable=j.phase==='road'&&!enoughNewSpecies(s,j);
        card.choice={select:true,routes:[rows[index],other],index,unavailable};
      }
      else if(selected(j)==='alternate'||finishedOther){
        rows[index]=other;
        card.objectives[index]=a?{type:a.event,count:a.count,value:j.practice||0}:
          {type:'distinct',count:roadTarget(j),value:j.roadSpecies?.length||0};
      }
      card.progress=rows.join('\n');
    }
    if(j.useDistinct)for(const row of card.objectives)if(row.type==='dex')row.type='distinct';
    card.ready=ready(s,j);
    if(card.ready)card.label='Next';
    else if(task(j).goal?.type==='quiz')card.quiz=true;
    return card;
  }
  function onRead(s){
    const j=s.journey;
    if(j?.phase==='task'&&task(j).goal?.type==='trained'&&ready(s,j))j.stats.trained=task(j).goal.count;
  }
  function question(s){
    const j=s.journey;
    if(j?.phase!=='task'||task(j)?.goal?.type!=='quiz'||waiting(s)||ready(s,j))return;
    const q=(j.deck??=questions.map((_,i)=>i))[0];
    return {index:q,text:questions[q][0],choices:questions[q][1]};
  }
  function answer(s,index,n){
    const j=s.journey,q=question(s);
    if(!q||q.index!==index||!q.choices[n])return;
    const row=questions[j.deck.shift()],correct=q.choices[n]===row[2];
    if(correct)record(s,'quiz');else j.deck.push(index);
    return (correct?'Correct! ':'Try that one again later. ')+row[3];
  }

  // The active task and accepted requests share event filters, never counters.
  function apply(t,tracker,event,p){
    const {type,condition:c,count}=t,stats=tracker.stats;
    if(stats[type]>=count)return;
    const add=amount=>stats[type]=Math.min(count,(stats[type]||0)+amount);
    function unique(value){
      if(value==null||tracker.seen.includes(type+':'+value))return;
      tracker.seen.push(type+':'+value);add(1);
    }
    if(type==='walk'){
      if(event==='walk'&&p.amount>0&&Number.isFinite(p.amount))add(p.amount);
      return;
    }
    if(type==='win'&&(event==='wild'||event==='trainer'))return add(1);
    if(type==='field'&&event==='field')return unique(p.id);
    if(type==='dex'&&tracker.useDistinct){
      if(event==='catch')unique(p.id);
      return;
    }
    if(type==='streak'&&event==='throw'){
      if(p.grade>=(c==='Excellent'?3:c==='Nice or better'?1:2))add(1);
      else stats.streak=0;
      return;
    }
    if(event==='catch'){
      const sp=P.Data.SPECIES_BY_ID[p.id];
      if(type==='typed'&&sp.types.some(x=>c.split(' or ').includes(x)))add(1);
      if(type==='species'&&c.split(', ').includes(sp.name))add(1);
      if(type==='different'&&sp.types.includes(c))unique(p.id);
      if(type==='night'&&p.night)add(1);
      if(type==='source'&&sp.types.includes('Bug')&&['cut','headbutt'].includes(p.source))add(1);
      if(type==='peaceful'&&!p.battled)add(1);
      if(type==='size'){
        const big=['XL','XXL','HUGE ★'].includes(p.size),small=['XS','XXS','TINY ★'].includes(p.size);
        const required=c.split(' ').at(-1);
        if((big||small&&c.includes('XS'))&&(required==='XL'||sp.types.includes(required)))add(1);
      }
    }
    if(type==='useMove'&&event==='hit'&&p.move===c)add(1);
    if(event==='victory'){
      if(type==='finish')unique(p.uid);
      if(type==='typedWin'&&P.Data.SPECIES_BY_ID[p.id]?.types.includes(c))add(1);
      if(type==='evolvedWin'&&P.Ecology.evolutionFloor(p.id)>1)add(1);
      if(type==='moveWin'&&p.move===c)add(1);
    }
    if(type===event)add(p.amount||1);
  }
  function roadTarget(j){
    const goal=goals(j).find(t=>t.type==='dex');
    // A previous seven-species finish can still be awaiting the other tasks.
    if(j.stats.dex>=goal.count && j.roadSpecies?.length>=goal.count+2)return j.roadSpecies.length;
    return goal.distinctCount??goal.count+2;
  }
  function alternatives(j,event,p){
    if(j.phase==='road'&&!j.useDistinct&&event==='catch'&&p.id){
      const distinct=j.roadSpecies??=[];
      if(distinct.length<roadTarget(j)&&!distinct.includes(p.id))distinct.push(p.id);
      if(distinct.length>=roadTarget(j))j.stats.dex=goals(j).find(t=>t.type==='dex').count;
    }
    const goal=task(j)?.goal,alt=goal?.alternative;
    if(!alt)return;
    if(event===alt.event || (alt.event==='accurate'&&event==='throw'&&p.grade>=2) ||
      (alt.event==='peaceful'&&event==='catch'&&!p.battled)){
      j.practice=Math.min(alt.count,(j.practice||0)+1);
      if(j.practice>=alt.count)j.stats[goal.type]=goal.count;
    }
  }
  // Only ordinary unforced encounters during an opened exercise are eligible.
  // No alterations to the regional ecology table, scripted spawns or migrations.
  function practiceSpecies(s,env){
    const j=s.journey;
    if(j?.phase!=='task'||j.alerted||waiting(s)||env.onWater||
        ['freshwater','saltwater'].includes(env.biome))return null;
    const goal=task(j)?.goal;
    if(!goal)return null;
    const guest={Rock:74,Water:54,Grass:43,Poison:23,Electric:81,Psychic:96,Fire:58,Ground:27}[goal.condition];
    return guest;
  }
  function trainingEncounter(s,env,rng=Math.random){
    const guest=practiceSpecies(s,env);
    if(!guest||rng()>=.22)return null;
    return P.Ecology.createSpecialEncounter(guest,env,'Kanto Gym practice');
  }
  // Read actual progress. Finishing an alternative also fills the primary
  // counter internally, but only the route actually taken should get credit.
  function counters(s,add){
    const j=s.journey;
    if(j?.version!==6)return;
    add('badges','Kanto Badges',j.count,gyms.length,'League complete');
    if(j.phase==='task'){
      const gym=gyms[j.count], trainers=gym.steps.filter(t=>t.kind==='trainer');
      // Count victories while their League rewards await collection.
      add('trainees_'+j.count,gym.name+' · Gym Trainers',
        trainers.filter(t=>gym.steps.indexOf(t)<j.step || (j.victory && t===task(j))).length,trainers.length);
    }
    if(isGoal(j)&&!waiting(s)){
      const prefix=key(j)+'_';
      const finish=j.alerted?'League step complete':undefined;
      for(const t of goals(j)){
        const value=total(s,j,t);
        if(t===routeGoal(j)){
          if(needsChoice(s,j))continue;
          const a=t.alternative;
          if(a&&(selected(j)==='alternate'||j.practice>=a.count)){
            add(prefix+'alt',a.label,j.practice,a.count,finish);
            continue;
          }
          if(!a&&(selected(j)==='alternate'||j.roadSpecies?.length>=roadTarget(j))){
            add(prefix+'different','Catch different species',j.roadSpecies?.length,roadTarget(j),finish);
            continue;
          }
        }
        // Count every metre, but only announce distance at milestones.
        if(t.type==='walk'){
          add(prefix+t.type,describe(t),value>=t.count?t.count:Math.floor(value/100)*100,t.count,finish);
          continue;
        }
        add(prefix+t.type,t.type==='dex'&&j.useDistinct?'Different catches':describe(t),value,t.count,finish);
      }
    }
    for(const q of Object.values(j.requests||{})){
      if(!waiting(s,q.id))add(q.id,describe(q.goal),q.stats[q.goal.type],q.goal.count,'Sidequest complete');
    }
  }
  function record(s,event,p={}){
    const j=s?.journey;
    if(!s?.started||j?.version!==6||P.Opening.guided(s))return;
    if(event==='walk'){
      if(j.alerted||!['road','start'].includes(j.phase)||waiting(s)||!(p.amount>0)||!Number.isFinite(p.amount))return;
      const metres=j.stats.walk||0,limit=task(j).goals.find(t=>t.type==='walk').count;
      if(metres>=limit)return;
      // Live GPS interpolation can deliver dozens of tiny steps each second.
      if(metres+p.amount<limit&&Math.floor(metres/100)===Math.floor((metres+p.amount)/100)){
        j.stats.walk=metres+p.amount;
        return;
      }
    }
    if(event==='harvest'&&j.count>=4&&!s.contacts.chef)j.chef=true;
    if(isGoal(j)&&!j.alerted&&!waiting(s)){
      const option=routeGoal(j);
      for(const t of goals(j))if(t!==option||selected(j)==='primary')apply(t,j,event,p);
      if(option&&selected(j)==='alternate'&&total(s,j,option)<option.count)alternatives(j,event,p);
      if(ready(s,j)){
        if(task(j).goal?.type==='trained')j.stats.trained=task(j).goal.count;
        j.alerted=true;
        if(!P.MissionLog)message(s,'league_ready_'+key(j),sender,title,'Objective complete! Tap Next to collect your reward and continue.',{contact:'reports',assignment:id},true);
      }
    }
    P.onMissionEvent?.(s);
    for(const [role,q] of Object.entries(j.requests)){
      if(waiting(s,q.id)||q.done)continue;
      apply(q.goal,q,event,p);
      if(q.stats[q.goal.type]>=q.goal.count){
        q.done=true;
        if(!P.MissionLog)message(s,q.id+'_done',s.contacts[role],'Request complete',q.thanks,{contact:role,assignment:q.id});
        record(s,'side');
      }
    }
  }
  function pick(list,weight,rng){
    let n=rng()*list.reduce((a,t)=>a+t[weight],0);
    return list.find(t=>(n-=t[weight])<0)||list.at(-1);
  }
  const slots=s=>s.opening?P.FieldJobs.sideCount(s):Object.keys(s.journey.requests).length;
  // Reserve the first post-Boulder request. Oak's message is due at 3:00.
  // Active map seconds reset at badge wins. No offline grants or extra cooldowns.
  const firstBrock=j=>j.count===1 && !j.last?.leader_0 && !j.requests.leader_0 && pools[1].enabled;
  function requestWait(s){
    const j=s.journey,first=firstBrock(j);
    const gap=first&&!j.serial?0:scheduler.minimum*60-j.sideClock;
    return Math.max(0,gap,first?pools[1].introSeconds-j.seconds:0);
  }
  function eligible(s,role){
    const j=s.journey,i=roles.indexOf(role);
    // Contacts outside the League must not inherit a badge gate from their array position.
    const badges=role==='bug_catcher'?0:role.startsWith('leader_')?Number(role.slice(7))+1:1;
    return j?.version===6&&i>=0&&pools[i].enabled&&!!s.contacts[role]&&j.count>=badges&&!j.requests[role]&&slots(s)<scheduler.limit;
  }
  function canRequest(s,role){
    const j=s.journey;
    return j?.phase==='road'&&!waiting(s)&&!j.stats.side&&!slots(s)&&requestWait(s)===0&&role.startsWith('leader_')&&eligible(s,role);
  }
  // Occasional extra supplies from the contact's specialty. Keep the normal
  // reward intact, including the balls needed for catching assignments.
  const materialChance=.10;
  const materialsByContact={
    bug_catcher:['leaf_stone','metal_coat'],
    leader_0:['moon_stone','kings_rock'],
    leader_1:['water_stone','prism_scale'],
    leader_2:['thunder_stone','up_grade'],
    leader_3:['leaf_stone','sun_stone'],
    leader_4:['kings_rock','metal_coat'],
    leader_5:['moon_stone','linking_cord'],
    leader_6:['fire_stone','sun_stone'],
    leader_7:['kings_rock','metal_coat'],
    fisherman:['water_stone','deep_sea_scale','deep_sea_tooth'],
    swimmer:['deep_sea_tooth','deep_sea_scale','water_stone'],
    hiker:['moon_stone','sun_stone','metal_coat'],
    breeder:['linking_cord','moon_stone'],
    bird_keeper:['sun_stone','metal_coat'],
    ace_trainer:['dragon_scale','up_grade','linking_cord']
  };
  function offer(s,role,rng=Math.random){
    const j=s.journey;
    if(P.Opening.guided(s)||!eligible(s,role)||requestWait(s)>0)return false;
    const pool=pools[roles.indexOf(role)],last=j.last??={};
    const first=role==='bug_catcher'&&!s.bugSurveyPage&&!last[role];
    const choices=pool.tasks.filter(t=>t.type!==last[role]);
    const roadPractice=j.phase==='road'&&!j.stats.side&&role.startsWith('leader_')&&!last[role];
    const goal=role==='leader_0'&&firstBrock(j)?pool.firstRequest:roadPractice?{type:'wild',count:3+j.count,condition:''}:first?pool.tasks[0]:pick(choices.length?choices:pool.tasks,'weight',rng);
    last[role]=goal.type;
    const gift=pick(pool.rewards,'chance',rng);
    const items=first?{poke_ball:7}:{[gift.item]:gift.qty};
    if(['typed','species','source','size','different','night','peaceful'].includes(goal.type))
      items.poke_ball=Math.max(items.poke_ball||0,goal.count*scheduler.bonusPerCatch+scheduler.baseBalls);
    const cash=Math.round((pool.cashMin+Math.floor(rng()*(pool.cashMax-pool.cashMin+1)))*(j.count>=4 ? .8 : 1));
    if(role==='leader_1')items.fishing_lure=(items.fishing_lure||0)+5;
    // Roll once, when the request is issued. Reopening it cannot reroll the prize.
    if(rng()<.01)items.rare_candy=1;
    const materials=materialsByContact[role];
    const bonusRoll=rng();
    if(materials && bonusRoll<materialChance)items[materials[Math.floor(bonusRoll/materialChance*materials.length)]]=1;
    P.Training?.bonus(s,items,rng);
    const reward={cash,items:Object.entries(items).map(([item,qty])=>({item,qty}))};
    const pitch=goal.message||(roadPractice?'Let’s get a few wild battles in before the next Gym.':pool.message);
    const q=j.requests[role]={message:pitch,id:'favor_'+(++j.serial),goal,stats:{},seen:[],reward,thanks:goal.thanks||pool.thanks};
    j.sideClock=j.rollClock=0;
    delete j.offerFraction;
    j.lastSender=role;
    message(s,q.id,s.contacts[role],'A request',pitch,{contact:role,assignment:q.id,starts:q.id});
    return true;
  }
  function resolve(s,role,token,discard=false){
    const j=s.journey,q=j.requests[role];
    if(!q||token!==q.id||waiting(s,q.id)||(discard?q.done:!q.done))return false;
    delete j.requests[role];
    if(s.missionMail)delete s.missionMail[token];
    if(!discard){
      j.favorsPaid=(j.favorsPaid||0)+1;
      if(q.nursery)P.Nursery.finish(s);
      const prize=reward(s,q.reward);
      const result=describe(q.goal)+' · '+q.goal.count+'/'+q.goal.count+'\n'+q.thanks;
      message(s,token+'_paid',s.contacts[role],P.MissionLog?'Sidequest complete':'Thank you!',P.MissionLog?result:q.thanks+'\nReceived '+prize+'.',
        {contact:role,cash:q.reward.cash,attachments:q.reward.items,completed:token});
      const log=(s.fieldJobHistory??={})[role]??=[];
      log.unshift({id:token,title:q.title||'Sidequest',detail:describe(q.goal)+' × '+q.goal.count,reward:q.customReward||prize});
      if(log.length>30)log.pop();
      if(role==='bug_catcher') s.bugSurveyPage=(s.bugSurveyPage||0)+1;
    }
    return true;
  }
  // Count active sessions, but issue requests only on a free map tick.
  // A saved fraction keeps the next window stable across reloads and slot changes.
  function elapseRequests(s,seconds){
    const j=s?.journey;
    if(!s?.started||!s.opening||j?.version!==6||P.Opening.guided(s)||s.activeIdleSession)return;
    const dt=Math.min(2,Math.max(0,seconds));
    if(j.serial&&!s.missions?.completed?.includes("climate_survey"))j.climateClock=(j.climateClock??j.sideClock??0)+dt;
    j.sideClock=(j.sideClock||0)+dt;
    if(slots(s)<scheduler.limit)j.rollClock=(j.rollClock||0)+dt;
  }
  function scheduledRequest(s,rng){
    const j=s.journey,used=slots(s);
    if(used>=scheduler.limit||requestWait(s)>0)return false;
    if(firstBrock(j)&&s.contacts.leader_0)return offer(s,'leader_0',rng);
    const [min,max]=scheduler.minutesByOccupiedSlots[used];
    if(j.rollClock<min*60)return false;
    j.offerFraction??=rng();
    if(j.rollClock<(min+(max-min)*j.offerFraction)*60)return false;
    const candidates=roles.filter(r=>eligible(s,r));
    if(!candidates.length)return false;
    const senders=candidates.length>1?candidates.filter(r=>r!==j.lastSender):candidates;
    return offer(s,senders[Math.floor(rng()*senders.length)],rng);
  }
  function tick(s,seconds,rng=Math.random){
    if(!s?.started||!s.opening||P.Opening.guided(s)||s.activeIdleSession)return false;
    migrate(s);
    const j=s.journey,dt=Math.min(2,Math.max(0,seconds));
    j.seconds+=dt;
    if(j.phase==='waiting'&&j.seconds>=start.minutes*60){assign(s,'start');return true}
    elapseRequests(s,dt);
    const u=j.unlocks;
    if(j.count>=2&&!u.fossil){
      u.fossilTime=(u.fossilTime||0)+dt;
      if(u.fossilTime>=unlocks[1].minutes*60)u.fossil=true;
    }
    if(unlocks[6].enabled&&P.Sky&&j.count>=7&&!u.fly&&P.Progression?.addMessage){
      u.fly=true;
      P.Progression.addMessage(s,'oak_fly','Professor Oak','Take to the skies',unlocks[6].text.replace('[Name]',s.trainerName||'Trainer'),{contact:'oak'});
    }
    if(j.count>=1&&!u.idle){
      u.idleTime=(u.idleTime||0)+dt;
      if(u.idleTime>=unlocks[0].minutes*60){
        u.idle=true;
        const lines=unlocks[0].text.replaceAll('[Name]',s.trainerName||'Trainer').split('\n');
        message(s,'league_idle','Professor Oak','A PokéNav upgrade',lines.pop(),{contact:'oak',leadReplies:lines,leagueIdle:true});
        return true;
      }
    }
    // A trainer or service waiting on the map is not an open conversation.
    if(s.friendshipIntroduced&&P.Nursery?.offer(s))return true;
    return scheduledRequest(s,rng);
  }
  // Simulate on copies. Only a decisive win may remove the live target.
  function fieldWin(mon,enc){return !!fieldDuel(mon,enc)}
  function fieldDuel(mon,enc){
    const turns=[];
    const C=P.Combat;
    const a=C.createBattleUnit(structuredClone(mon),true),b=C.createBattleUnit(C.createWildBattleMon(structuredClone(enc)),false);
    C.imposter(a,b);
    C.imposter(b,a);
    if(C.getEffectiveSpeed(a)<C.getEffectiveSpeed(b))return false;
    for(let i=0;i<2;i++){
      const move=C.chooseAiMove(a,b);
      if(!move.pp||!P.CombatData.MOVES[move.id]?.power)return false;
      C.executeSingleAction(a,b,move,{});
      turns.push({player:true,move:move.id});
      if(b.mon.hp<=0)return a.mon.hp>0&&turns;
      const counter=C.chooseAiMove(b,a);
      C.executeSingleAction(b,a,counter,{});
      turns.push({player:false,move:counter.id});
      if(a.mon.status||a.mon.hp<a.mon.maxHp*.6)return false;
    }
    return false;
  }
  // More regions and Elite Four honors can add a collection without changing Kanto level caps.
  const collections=[{id:'kanto',label:'Kanto Badges',slots:leaders.map(([leader,badge])=>({leader,badge,icon:'assets/eco-icons/'+badge.toLowerCase()+'.png'}))}];
  function honors(s){
    const j=s.journey||{};
    return collections.map(c=>({...c,slots:c.slots.map((slot,i)=>{
      const award=j.history?.find(h=>(h.collection||'kanto')===c.id && h.badge===slot.badge);
      return {...slot,award,earned:!!award || (c.id==='kanto' && i<j.count)};
    })}));
  }

  P.Journey={elapseRequests,chooseRoute,counters,practiceSpecies,trainingEncounter,collections,honors,migrate,onRead,currentMatch,greet,lostMatch,fieldWin,fieldDuel,bands,leaders,init,tick,record,view,win,advance,question,answer,offer,canRequest,requestWait,resolve,describe,sideRoles};
})(window.PokeEco);
