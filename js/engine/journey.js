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
  const taskText={
    win:'Win a wild or Trainer battle',wild:'Defeat wild Pokémon',typed:'Catch {c} Pokémon',effective:'Land super effective hits',
    hook:'Reel in Pokémon',excellentCast:'Make Excellent casts',useMove:'Land {c} attacks',level:'Gain levels across your party',
    evolvedWin:'Win with an evolved Pokémon',harvest:'Harvest berry trees',nest:'Activate grass nests',status:'Inflict a status in separate battles',
    peaceful:'Catch without battling',streak:'Throw {c} in a row',typedWin:'Win with a {c} Pokémon',size:'Catch {c} Pokémon',
    quiz:'Answer Blaine’s questions correctly',trained:'Own Pokémon at Lv. 35 or higher',moveWin:'Win with a {c} move',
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
  const goals=j=>task(j)?.goals||[task(j)?.goal].filter(Boolean);
  const isGoal=j=>['start','road','task'].includes(j.phase);
  function total(s,j,t){
    if(t.type==='trained'){
      const eligible=[...s.party,...s.box,...(s.careStays||[]).map(c=>c.mon)].filter(m=>m?.level>=35);
      return Math.max(j.stats.trained||0,new Set(eligible.map(m=>m.uid||m)).size);
    }
    return j.stats[t.type]||0;
  }
  function ready(s,j){
    return isGoal(j)&&!waiting(s)&&goals(j).length>0&&goals(j).every(t=>total(s,j,t)>=t.count);
  }
  function assign(s,phase,step=-1,delayed=false){
    const j=init(s);
    Object.assign(j,{phase,step,stats:{},seen:[],practice:0,roadSpecies:[],alerted:false});
    if(phase==='visit'){s.opening.leaderAt=s.opening.field;return}
    if(phase==='done')return;
    const entry=task(j),lines=(entry.team?'Look for '+entry.opponent+' on the map. Win the battle to continue.':entry.message||entry.text||'').replaceAll('[Name]',s.trainerName||'Trainer').split('\n');
    if(phase==='road'){
      const left=P.Data.SPECIES_LIST.filter(sp=>!s.pokedex[sp.id]?.caught&&!P.FieldRules.reserved(sp.id)&&!P.FieldRules.paused(sp.id));
      j.useDistinct=left.length<entry.goals.find(t=>t.type==='dex').count;
    }
    message(s,'league_'+key(j),sender,title+' · '+entry.title,lines.pop(),{contact:'reports',leadReplies:lines,assignment:id,starts:id},delayed);
  }
  function migrate(s){
    if(!s?.started||!s.opening)return;
    const j=init(s);
    if(j.version===6){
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
    message(s,'league_paid_'+key(j),sender,entry.title,body+'\nReceived '+prize+'.',
      {contact:'reports',attachments:items.map(x=>({...x,gift:true}))},delayed);
    return prize;
  }
  function advance(s,expected){
    const j=init(s);
    if(key(j)!==expected||!ready(s,j))return false;
    // If the player already pressed Next, don't send a stale prompt.
    if(s.pendingContacts)s.pendingContacts=s.pendingContacts.filter(m=>m.id!=='league_ready_'+expected);
    pay(s,j,task(j).done||'Your field checklist is complete. Look for '+gyms[j.count].name+' nearby.');
    if(j.phase==='task')assign(s,'task',j.step+1);
    else assign(s,'visit');
    return true;
  }
  function currentMatch(s){
    const j=s.journey;
    if(!j||j.count>=gyms.length||waiting(s)||!['visit','task'].includes(j.phase))return;
    const g=gyms[j.count],intro=j.phase==='visit',entry=intro?g.steps.at(-1):task(j);
    if(!entry?.team)return;
    return {id:key(j),index:j.count,intro,leader:g.name,name:entry.opponent,final:!intro&&entry.kind==='leader',
      story:intro?g.intro:entry.text,bonus:entry.bonus,retry:entry.retry,roster:entry.team.map(t=>[t.species,5])};
  }
  function greet(s,match){
    if(!match?.intro||currentMatch(s)?.id!==match.id)return false;
    assign(s,'task',0);return true;
  }
  function win(s,match){
    const j=init(s),actual=currentMatch(s);
    if(!actual||actual.intro||actual.id!==match?.id)return '';
    const g=gyms[j.count],entry=task(j);
    if(!actual.final){
      pay(s,j,'You beat '+actual.name+'!',true);
      assign(s,'task',j.step+1,true);
    }else{
      const role='leader_'+j.count;
      s.contacts[role]=g.name;
      j.history.push({collection:'kanto',name:g.name,badge:g.badge,date:P.Storage.getTodayKey(),team:s.party.map(m=>({id:m.speciesId,level:m.level}))});
      pay(s,j,g.badge+' Badge earned! Wild Pokémon can now reach Lv. '+g.cap+'.',true);
      P.Combat.healPartyFull(s.party);
      j.count++;j.seconds=0;
      message(s,'badge_'+g.badge,g.name,g.badge+' Badge',entry.done.split('\n').at(-1),{contact:role},true);
      if(j.count===gyms.length){
        j.masterAward=true;
        assign(s,'done');
        message(s,'kanto_complete',sender,title,finish.replaceAll('[Name]',s.trainerName||'Trainer'),{contact:'reports',assignment:id},true);
      }else assign(s,'road',-1,true);
    }
    return entry.done+(actual.final?'\nI’ve healed your team. You’re ready for the road ahead!':'');
  }
  function view(s){
    const j=init(s), card={id,giver:sender+' · Main mission',title,key:key(j)};
    if(!j.phase||j.phase==='waiting')return null;
    if(j.phase==='done')return {...card,detail:'All eight Kanto Badges earned!',completed:true};
    const g=gyms[j.count],match=currentMatch(s);
    if(j.phase==='visit')return {...card,detail:'Meet '+g.name+' on the map to begin your Gym challenge.',match};
    const entry=task(j);
    if(entry.goal?.type==='hook'&&!s.bag.old_rod&&!s.bag.good_rod&&!s.bag.super_rod)card.detail='Feed wild Pokémon berries, or defeat the Fisherman for a rod and fish at ripples.';
    if(j.phase==='task')card.title+=' · '+g.badge+' '+(j.step+1)+'/6';
    card.detail??=entry.title;
    if(waiting(s))return card;
    if(match)return {...card,match,progress:'Look for '+match.name+' on the map.'};
    card.progress=goals(j).map(t=>(t.type==='dex'&&j.useDistinct?'Different catches':describe(t))+' '+Math.min(t.count,total(s,j,t))+'/'+t.count).join('\n');
    if(entry.goal?.alternative){
      const alt=entry.goal.alternative;
      const other=alt.label+' '+(j.practice||0)+'/'+alt.count;
      if(j.practice<alt.count&&total(s,j,entry.goal)<entry.goal.count){
        card.choice={routes:[card.progress,other]};
        card.progress+='\nOr '+other;
      }else if(j.practice>=alt.count)card.progress=other;
    }
    if(j.phase==='road'&&!j.useDistinct){
      const count=j.roadSpecies?.length||0;
      const different='Catch different species '+count+'/'+roadTarget(j);
      const index=goals(j).findIndex(t=>t.type==='dex');
      const rows=card.progress.split('\n');
      if(count>=roadTarget(j)){
        rows[index]=different;
        card.progress=rows.join('\n');
      }else if(total(s,j,goals(j)[index])<goals(j)[index].count){
        card.choice={routes:[rows[index],different],index,hintRow:rows.length};
        card.progress+='\nInstead of new species, '+different.toLowerCase();
      }
    }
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
    if(type==='win'&&(event==='wild'||event==='trainer'))return add(1);
    if(type==='field'&&event==='field')return unique(p.id);
    if(type==='dex'&&tracker.useDistinct){
      if(event==='catch')unique(p.id);
      return;
    }
    if(type==='streak'&&event==='throw'){
      if(p.grade>=(c==='Nice or better'?1:2))add(1);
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
    return goals(j).find(t=>t.type==='dex').count+2;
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
  function trainingEncounter(s,env,rng=Math.random){
    const j=s.journey;
    if(j?.phase!=='task'||j.alerted||waiting(s)||env.onWater||
        ['freshwater','saltwater'].includes(env.biome))return null;
    const goal=task(j)?.goal;
    if(!goal)return null;
    const guest={Rock:74,Water:54,Grass:43,Poison:23,Electric:81,Psychic:96,Fire:58,Ground:27}[goal.condition];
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
      // Trainee wins move straight to another step, before that step is read.
      add('trainees_'+j.count,gym.name+' · Gym Trainers',
        trainers.filter(t=>gym.steps.indexOf(t)<j.step).length,trainers.length);
    }
    if(isGoal(j)&&!waiting(s)){
      const prefix=key(j)+'_';
      const finish=j.alerted?'League step complete':undefined;
      for(const t of goals(j)){
        const value=total(s,j,t);
        if(t.alternative){
          const a=t.alternative;
          if(value<t.count||j.practice>=a.count)add(prefix+'alt',a.label,j.practice,a.count,finish);
          if(j.practice>=a.count)continue;
        }
        if(t.type==='dex'&&!j.useDistinct&&j.phase==='road'){
          const distinct=j.roadSpecies?.length||0;
          if(value<t.count||distinct>=roadTarget(j))add(prefix+'different','Catch different species',distinct,roadTarget(j),finish);
          if(distinct>=roadTarget(j))continue;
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
    if(event==='harvest'&&j.count>=4&&!s.contacts.chef)j.chef=true;
    if(isGoal(j)&&!j.alerted&&!waiting(s)){
      for(const t of goals(j))apply(t,j,event,p);
      alternatives(j,event,p);
      if(ready(s,j)){
        if(task(j).goal?.type==='trained')j.stats.trained=task(j).goal.count;
        j.alerted=true;
        message(s,'league_ready_'+key(j),sender,title,'Objective complete! Tap Next to collect your reward and continue.',{contact:'reports',assignment:id},true);
      }
    }
    P.onMissionEvent?.(s);
    for(const [role,q] of Object.entries(j.requests)){
      if(waiting(s,q.id)||q.done)continue;
      apply(q.goal,q,event,p);
      if(q.stats[q.goal.type]>=q.goal.count){
        q.done=true;
        message(s,q.id+'_done',s.contacts[role],'Request complete',q.thanks,{contact:role,assignment:q.id});
        record(s,'side');
      }
    }
  }
  function pick(list,weight,rng){
    let n=rng()*list.reduce((a,t)=>a+t[weight],0);
    return list.find(t=>(n-=t[weight])<0)||list.at(-1);
  }
  const slots=j=>Object.keys(j.requests).length;
  function eligible(s,role){
    const j=s.journey,i=roles.indexOf(role);
    return j?.version===6&&i>=0&&pools[i].enabled&&!!s.contacts[role]&&(!i||j.count>=i)&&!j.requests[role]&&slots(j)<scheduler.limit;
  }
  function canRequest(s,role){
    const j=s.journey;
    return j?.phase==='road'&&!waiting(s)&&!j.stats.side&&!slots(j)&&j.sideClock>=scheduler.minimum*60&&role.startsWith('leader_')&&eligible(s,role);
  }
  function offer(s,role,rng=Math.random){
    const j=s.journey;
    if(P.Opening.guided(s)||!eligible(s,role)||j.sideClock<scheduler.minimum*60)return false;
    const pool=pools[roles.indexOf(role)],last=j.last??={};
    const first=role==='bug_catcher'&&!s.bugSurveyPage&&!last[role];
    const choices=pool.tasks.filter(t=>t.type!==last[role]);
    const roadPractice=j.phase==='road'&&!j.stats.side&&role.startsWith('leader_')&&!last[role];
    const goal=roadPractice?{type:'wild',count:3+j.count,condition:''}:first?pool.tasks[0]:pick(choices.length?choices:pool.tasks,'weight',rng);
    last[role]=goal.type;
    const gift=pick(pool.rewards,'chance',rng);
    const items=first?{poke_ball:7}:{[gift.item]:gift.qty};
    if(['typed','species','source','size','different','night','peaceful'].includes(goal.type))
      items.poke_ball=Math.max(items.poke_ball||0,goal.count*scheduler.bonusPerCatch+scheduler.baseBalls);
    const cash=pool.cashMin+Math.floor(rng()*(pool.cashMax-pool.cashMin+1));
    if(role==='leader_1')items.fishing_lure=(items.fishing_lure||0)+5;
    const reward={cash,items:Object.entries(items).map(([item,qty])=>({item,qty}))};
    const q=j.requests[role]={id:'favor_'+(++j.serial),goal,stats:{},seen:[],reward,thanks:pool.thanks};
    j.sideClock=j.rollClock=0;
    message(s,q.id,s.contacts[role],'A request',pool.message,{contact:role,assignment:q.id,starts:q.id});
    return true;
  }
  function resolve(s,role,token,discard=false){
    const j=s.journey,q=j.requests[role];
    if(!q||token!==q.id||waiting(s,q.id)||(discard?q.done:!q.done))return false;
    delete j.requests[role];
    if(s.missionMail)delete s.missionMail[token];
    if(!discard){
      j.favorsPaid=(j.favorsPaid||0)+1;
      const supply=j.favorsPaid%3===0;
      if(supply)s.supplyVouchers=(s.supplyVouchers||0)+1;
      const prize=reward(s,q.reward)+(supply?' · Choose an evolution item in Missions':'');
      message(s,token+'_paid',s.contacts[role],'Thank you!',q.thanks+'\nReceived '+prize+'.',{contact:role,attachments:q.reward.items,completed:token});
      const log=(s.fieldJobHistory??={})[role]??=[];
      log.unshift({id:token,title:'Sidequest',detail:describe(q.goal)+' × '+q.goal.count,reward:prize});
      if(log.length>30)log.pop();
      if(role==='bug_catcher') s.bugSurveyPage=(s.bugSurveyPage||0)+1;
    }
    return true;
  }
  function tick(s,seconds,rng=Math.random){
    if(!s?.started||!s.opening||P.Opening.guided(s)||s.activeIdleSession)return false;
    migrate(s);
    const j=s.journey,dt=Math.min(2,Math.max(0,seconds));
    j.seconds+=dt;
    if(j.phase==='waiting'&&j.seconds>=start.minutes*60){assign(s,'start');return true}
    j.rollClock+=dt;j.sideClock+=dt;
    const u=j.unlocks;
    if(j.count>=2&&!u.fossil){
      u.fossilTime=(u.fossilTime||0)+dt;
      if(u.fossilTime>=unlocks[1].minutes*60)u.fossil=true;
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
    if(j.rollClock<scheduler.minimum*60||currentMatch(s)||P.Opening.visitor(s)||slots(j)>=scheduler.limit)return false;
    j.rollClock=0;
    const candidates=roles.filter(r=>eligible(s,r));
    if(!candidates.length||rng()*100>=scheduler.chances[slots(j)])return false;
    return offer(s,candidates[Math.floor(rng()*candidates.length)],rng);
  }
  // Simulate on copies. Only a decisive win may remove the live target.
  function fieldWin(mon,enc){
    const C=P.Combat;
    const a=C.createBattleUnit(structuredClone(mon),true),b=C.createBattleUnit(C.createWildBattleMon(structuredClone(enc)),false);
    C.imposter(a,b);
    C.imposter(b,a);
    if(C.getEffectiveSpeed(a)<C.getEffectiveSpeed(b))return false;
    for(let i=0;i<2;i++){
      const move=C.chooseAiMove(a,b);
      if(!move.pp||!P.CombatData.MOVES[move.id]?.power)return false;
      C.executeSingleAction(a,b,move,{});
      if(b.mon.hp<=0)return a.mon.hp>0;
      C.executeSingleAction(b,a,C.chooseAiMove(b,a),{});
      if(a.mon.status||a.mon.hp<a.mon.maxHp*.6)return false;
    }
    return false;
  }
  // More regions and Elite Four honors can add a collection without changing Kanto level caps.
  const collections=[{id:'kanto',label:'Kanto Badges',slots:leaders.map(([leader,badge],i)=>({leader,badge,icon:'assets/field/league-emblems.svg#gym'+i}))}];
  function honors(s){
    const j=s.journey||{};
    return collections.map(c=>({...c,slots:c.slots.map((slot,i)=>{
      const award=j.history?.find(h=>(h.collection||'kanto')===c.id && h.badge===slot.badge);
      return {...slot,award,earned:!!award || (c.id==='kanto' && i<j.count)};
    })}));
  }

  P.Journey={counters,trainingEncounter,collections,honors,migrate,onRead,currentMatch,greet,fieldWin,bands,leaders,init,tick,record,view,win,advance,question,answer,offer,canRequest,resolve,describe,sideRoles};
})(window.PokeEco);
