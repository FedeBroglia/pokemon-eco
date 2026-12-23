(function(P){
  'use strict';
  // Authored chapters and the wild level bands are indexed by earned badges.
  const bands=[[2,6,8],[5,10,12],[8,14,16],[11,18,21],[15,23,26],[19,28,31],[23,33,36],[27,38,42],[32,45,50]];
  const leaders=[
    ['Brock','Boulder','I’m Brock, the Pewter Gym Leader. Professor Oak asked me to help you and your partner find your feet.',
      [['wild',3,'Defeat three wild Pokémon'],['team',3,'Win three battles with at least two different Pokémon'],['effective',5,'Land five super effective hits']],
      [['Cam',[[19,3],[10,3]]],['Leah',[[27,4],[74,4]]]],[[74,5],[95,6]]],
    ['Misty','Cascade','You can’t win every race with the same stroke. Switch partners during a battle. I’ll be watching your timing!',
      [['switch',1,'Switch in battle'],['wild',2,'Win wild battles']],
      [['Finn',[[118,9],[60,9]]],['Marina',[[120,10],[54,10]]]],[[120,11],[54,11],[121,13]]],
    ['Lt. Surge','Thunder','Evolution drill! Some partners grow with training. Others need a stone. Check your team for an evolution or show me one you’ve raised.',
      [['evolve',1,'Evolve a Pokémon or bring one you evolved'],['level',2,'Gain levels']],
      [['Mack',[[100,13],[25,13]]],['Rae',[[81,14],[100,14]]]],[[100,14],[25,15],[26,16]]],
    ['Erika','Rainbow','Take your time in the garden. A friend who trusts you will show you where to look.',
      [['gather',2,'Gather berries or use field moves'],['catch',3,'Catch Pokémon']],
      [['Ivy',[[43,17],[69,17]]],['Rose',[[114,18],[102,18]]]],[[71,19],[114,19],[45,20]]],
    ['Koga','Soul','A hidden foe leaves clues. Look under cover. Strike where the defense is weakest.',
      [['field',2,'Explore different field objects'],['effective',3,'Land super effective hits']],
      [['Jin',[[41,21],[88,21]]],['Kai',[[109,22],[23,22]]],['Aya',[[48,23],[24,23]]]],[[109,24],[89,25],[110,26]]],
    ['Sabrina','Marsh','I can see your opening move. What comes after it? Show me you have another plan.',
      [['switch',3,'Switch in three battles'],['wild',4,'Win wild battles']],
      [['Lin',[[96,25],[64,26]]],['Ty',[[79,27],[122,27]]],['Una',[[202,28],[64,28]]]],[[64,29],[122,30],[65,31]]],
    ['Blaine','Volcano','Pop quiz! What puts out a fire? Show me your answer in battle. Extra credit for a hot streak!',
      [['effective',5,'Land super effective hits'],['level',3,'Gain levels']],
      [['Ashby',[[37,30],[58,30]]],['Sol',[[77,31],[218,31]]],['Ember',[[126,32],[219,32]]]],[[58,33],[78,34],[126,34],[59,36]]],
    ['Giovanni','Earth','Your badges tell me where you’ve been. Your team will tell me what you learned.',
      [['wild',5,'Win wild battles'],['switch',2,'Switch in two battles'],['effective',5,'Land super effective hits']],
      [['Ace',[[28,35],[51,35]]],['Rex',[[105,36],[111,36]]],['Gia',[[31,37],[34,37]]]],[[51,38],[31,39],[34,39],[112,41],[115,42]]]
  ];
  const travel=[['catch',5,'catches'],['wild',3,'wild wins'],['quest',1,'new sidequest'],['field',2,'field objects'],['dex',2,'new entries']];
  function init(s) {
    return s.journey ||= {count:0,seconds:0,active:false,stats:{},fields:[],trainee:0};
  }
  function progress(j,tasks){
    return tasks.map(([key,n,label])=>({label,n,value:Math.min(n,j.stats[key]||0)}));
  }
  const met=rows=>rows.filter(x=>x.value===x.n).length;
  function record(s,event,id){
    if(s?.opening && s.journey?.count)return;
    if(!s?.started) return;
    const j=init(s);
    if(j.count>=8)return;
    if(!j.count){
      if(!j.active || !j.met || P.Progression.waiting(s,'gym_0'))return;
      if(j.step===0 && event==='wild')j.stats.wild=(j.stats.wild||0)+1;
      else if(j.step===2 && (event==='wild'||event==='trainer') && id){
        j.stats.wins=(j.stats.wins||0)+1;
        if(!(j.winners||=[]).includes(id))j.winners.push(id);
      }else if(j.step===4 && event==='effective')j.stats.effective=(j.stats.effective||0)+1;
      else return;
      if(j.stats.wild>=3 || (j.stats.wins>=3 && j.winners?.length>=2) || j.stats.effective>=5)
        assign(s,j.step+1);
      return;
    }
    if(P.Progression.waiting?.(s,'gym_'+j.count))return;
    if(event==='field'){
      if(!id||j.fields.includes(id)||j.fields.length>=8)return;
      j.fields.push(id);
      record(s,'gather');
    }
    if(j.active&&!j.met&&event!=='evolve')return;
    if(event==='evolve')s.raisedEvolution=true;
    j.stats[event]=Math.min(99,(j.stats[event]||0)+1);
  }
  function tick(s,seconds){
    const j=init(s);
    if(P.Progression.waiting?.(s,'gym_'+j.count))return false;
    // Later leagues remain dormant on the current opening path.
    if(!j.count || s.opening)return false;
    if(j.active||j.count>=8||s.activeIdleSession||!s.started)return false;
    j.seconds+=Math.min(2,Math.max(0,seconds));
    if(j.seconds<3600||met(progress(j,travel))<2)return false;
    j.active=true;j.met=false;
    j.stats={};j.fields=[];
    if(j.count===2 && (s.raisedEvolution||s.pokenavInbox?.some(m=>m.completedEvolution)))j.stats.evolve=1;
    const [name,badge,body]=leaders[j.count];
    P.Progression.addMessage(s,'gym_intro_'+j.count,'PokéNav Reports',badge+' Badge',name+' wants to meet you! Look nearby or open Missions for a meeting.',{contact:'reports'});
    return true;
  }
  const lessons=[
    ['Defeat three wild Pokémon','Let’s start with a few wild battles. Watch both HP bars and win three fights. Catching a Pokémon is a different skill!'],
    ['Defeat Cam','Three victories! Cam is out looking for you. Keep something in reserve for his second Pokémon.'],
    ['Win three battles with at least two different Pokémon','Cam tells me you’ve got a good team. Give someone else a chance to shine! Win three battles and have at least two different Pokémon land the finishing blows.'],
    ['Defeat Leah','You’re learning to trust your whole team. Leah has a Sandshrew and a Geodude. Try Water or Grass moves against them.'],
    ['Land five super effective hits','Leah was impressed. Now look at the type of each move. Try Water against Rock, or Fire against Grass. Show me five super effective hits!'],
    ['Defeat Brock','You’ve learned to read a matchup. Now let’s see how you handle my rock-hard defense. I’ll meet you outside!']
  ];
  function begin(s){
    if(!s.started || !s.contacts?.fisherman || !(s.bag.old_rod||s.bag.good_rod||s.bag.super_rod))return false;
    const j=init(s);
    if(j.active||j.count)return false;
    Object.assign(j,{active:true,met:false,stats:{},trainee:0,step:-1});
    if(s.opening)s.opening.brockAt=s.opening.field;
    return true;
  }
  function assign(s,step){
    const j=init(s);
    j.step=step;j.stats={};j.winners=[];j.search=0;
    const [objective,body]=lessons[step];
    P.Progression.addMessage(s,'boulder_lesson_'+step,'Brock',objective,body,
      {contact:'leader_0',starts:'gym_0',assignment:'gym_0',gymStep:step});
  }
  function migrate(s){
    const j=s.journey;
    if(!j || j.count || !j.active || j.step!=null)return;
    s.pokenavInbox=s.pokenavInbox.filter(m=>!m.brockInvite);
    if(s.missionMail)delete s.missionMail.gym_0;
    if(!j.met){j.step=-1;s.opening.brockAt=s.opening.field;return;}
    const stage=Math.min(2,j.trainee||0);
    const ready=[j.stats.wild>0,j.stats.level>(j.levelAtCam||0),j.stats.effective>0][stage];
    assign(s,stage*2+Number(ready));
  }
  function boulderLesson(j,card,students,team){
    const step=j.step,round=Math.floor(step/2);
    const progress=[
      (j.stats.wild||0)+'/3 wild victories','Look for Cam on the map.',
      Math.min(3,j.stats.wins||0)+'/3 wins · '+Math.min(2,j.winners?.length||0)+'/2 finishers',
      'Look for Leah on the map.',(j.stats.effective||0)+'/5 hits','Brock is waiting on the map.'
    ][step];
    const lesson={...card,title:'Boulder Badge · '+(step+1)+'/6',detail:lessons[step][0],progress};
    if(step%2===0)return lesson;
    const [name,roster]=students[round]||['Brock',team];
    const story=[
      'So you’re the Trainer Brock told me about! I’ve got two Pokémon, and they’re both itching for a battle!',
      'Cam told me all about you! Let’s see how you handle a team with a little more defense.',
      'Cam and Leah both spoke highly of you. Now it’s my turn. Think you can break through my rock-hard defense?'
    ][round];
    return {...lesson,match:{id:'0-'+round,name,leader:'Brock',roster,final:round===2,story}};
  }
  function currentMatch(s){
    if(s.journey?.active && !s.journey.count)return view(s).match;
  }
  function view(s){
    const j=init(s);
    if(j.count>=8)return {id:'kanto',title:'Kanto · 8/8 badges',giver:'Gym League',detail:'You earned every Kanto badge!',completed:true};
    const [name,badge,story,tasks,students,team]=leaders[j.count];
    const card={id:'gym_'+j.count,giver:name+' · Main mission',title:badge+' Badge · '+j.count+'/8'};
    const list=progress(j,j.active?tasks:travel);
    const details=list.map(r=>r.label+' '+r.value+'/'+r.n).join(' · ');
    if(!j.active&&!j.count)return {...card,detail:'Defeat a Trainer after receiving the Old Rod.'};
    if(!j.active)return {...card,detail:j.count?'Explore for an hour and complete any two goals.':'Complete a battle and register five species to meet Brock.',
      progress:Math.min(j.count?60:10,Math.floor(j.seconds/60))+'/'+(j.count?60:10)+' min of play · '+(j.count?details:P.Progression.caught(s)+'/5 species · '+(s.battleKit?'Battle complete':'Battle needed'))};
    if(P.Progression.waiting?.(s,card.id))return {...card,detail:'Read your training notes on PokéNav.'};
    if(!j.met)return {...card,detail:'Meet '+name+' to start training for the '+badge+' Badge.',match:{intro:true,id:j.count+'-intro',name,leader:name,story,roster:team}};
    if(!j.count)return boulderLesson(j,card,students,team);
    const ready=met(list)===list.length;
    const student=students[j.trainee];
    const opponent=student?.[0]||name;
    const roster=student?.[1]||team;
    // Trainees also provide a way to practise the chapter’s lesson.
    const canMeet=student||ready;
    return {...card,detail:story,progress:details+'\nGym trainers '+j.trainee+'/'+students.length+(canMeet?' · '+opponent+' · '+roster.map(([id,l])=>P.Data.SPECIES_BY_ID[id].name+' Lv.'+l).join(', '):''),
      ...(canMeet?{label:'Meet '+opponent,match:{id:j.count+'-'+j.trainee,name:opponent,leader:name,roster,final:!student,story}}:{})};
  }
  function greet(s,match){
    const j=init(s);
    if(!match.intro||view(s).match?.id!==match.id)return false;
    j.met=true;
    const role='leader_'+j.count;
    (s.contacts||={})[role]=match.name;
    if(!j.count)assign(s,0);
    else P.Progression.addMessage(s,role+'_plan',match.name,'Gym training',j.count?match.story:view(s).detail,{contact:role,starts:'gym_'+j.count,assignment:'gym_'+j.count});
    return true;
  }
  function win(s,match){
    const j=init(s), challenge=view(s).match;
    if(!challenge||challenge.intro||challenge.id!==match.id)return '';
    const [name,badge]=leaders[j.count];
    if(!challenge.final){
      j.trainee++;
      if(!j.count){
        assign(s,j.trainee*2);
        return j.trainee===1?'Aw, man! I thought I had you there! I’ll tell Brock how well you did.':
          'Wow! You really know how to find a weakness. I think you’re just about ready for Brock!';
      }
      return 'I’ll tell '+name+' how you battled. Check Missions for your next step!';
    }
    (j.history||=[]).push({collection:'kanto',name,badge,date:P.Storage.getTodayKey(),team:s.party.map(m=>({id:m.speciesId,level:m.level}))});
    j.count++;j.active=false;j.seconds=0;j.stats={};j.trainee=0;j.fields=[];
    const msg='You earned the '+badge+' Badge! You can now meet wild Pokémon up to level '+bands[j.count][2]+'.';
    P.Progression.addMessage(s,'badge_'+badge,name,badge+' Badge',msg,{contact:'leader_'+(j.count-1)});
    return msg;
  }
  // Simulate on copies. Only a decisive win may remove the live target.
  function fieldWin(mon,enc){
    const C=P.Combat;
    const a=C.createBattleUnit(structuredClone(mon),true),b=C.createBattleUnit(C.createWildBattleMon(structuredClone(enc)),false);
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
  const collections=[{id:'kanto',label:'Kanto Badges',slots:leaders.map(([leader,badge])=>({leader,badge}))}];
  function honors(s){
    const j=s.journey||{};
    return collections.map(c=>({...c,slots:c.slots.map((slot,i)=>{
      const award=j.history?.find(h=>(h.collection||'kanto')===c.id && h.badge===slot.badge);
      return {...slot,award,earned:!!award || (c.id==='kanto' && i<j.count)};
    })}));
  }
  P.Journey={collections,honors,begin,migrate,currentMatch,greet,fieldWin,bands,leaders,init,tick,record,view,win};
})(window.PokeEco);
