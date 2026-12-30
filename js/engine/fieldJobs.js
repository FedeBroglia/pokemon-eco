// One saved assignment per contact. New catches are events, never inferred
// from current party or PC contents. No random choices during rendering.
(function(P) {
  'use strict';
  const {Data,Ecology}=P;
  const roles=['bug_catcher','caretaker','fossil_maniac','chef','oak'];
  const babies=Data.hooks['Baby egg'];
  const fossils=['helix_fossil','dome_fossil','root_fossil','claw_fossil','old_amber'];
  const titles=['A spiral in stone','Tracks on the seabed','A forest underwater','Claws in the shallows','A drop of ancient sunlight'];
  const pick=list=>list[Math.floor(Math.random()*list.length)];
  const choose=(list,last)=>pick(list.filter(row=>row[0]!==last));
  function issue(s,role,previous) {
    const n=(previous?.number || (role==='bug_catcher' ? s.bugSurveyPage || (s.bugSurveyComplete?1:0) : 0))+1;
    let id=role+'_'+n, title, task, items={}, egg=false, stage=0;
    if(role==='bug_catcher') {
      id=n===1?'bug_survey':'bug_survey_'+n;
      const species=pick([10,13,165,167,265]);
      const choices=[
        ['species',1,'I left a page for '+Data.SPECIES_BY_ID[species].name+'! Can you catch one for me to sketch?',species],
        ['large',1,'I need a foldout page! Catch an XL or larger Bug Pokémon.'],
        ['small',1,'Think it’ll fit on a stamp? Catch an XS or smaller Bug Pokémon.'],
        ['tree',1,'What’s hiding in the leaves? Catch a Bug Pokémon you find with Headbutt or Cut.'],
        ['different',3,'I’ve got three colors left! Catch three different Bug species.'],
        ['bugs',Math.min(9,2+Math.floor(n/2)),'Let’s count bugs! Catch Bug Pokémon. Repeats count too.']
      ];
      const partner=PokeEco.Storage.partner(s) || s.party?.[0];
      const canSearch=partner && ['cut','headbutt'].some(move=>Ecology.getPartnerMoStatus(partner,move).unlocked);
      task=choose(choices.filter(row=>row[0]!=='tree'||canSearch),previous?.key);
      title='Bug notebook · '+n;
      items.poke_ball=Math.max(2*task[1]+3, Math.min(17,5+2*(n-1)));
      if(n>=4) items.lure_ball=Math.min(5,n-3);
    } else if(role==='caretaker') {
      const options=[
        ['fairy',2,'My little ones love a bit of magic. Catch two Fairy Pokémon.'],
        ['pair',2,'Do they play alike? Catch two of the same species.'],
        ['genders',2,'Catch a male and a female Pokémon. They can be different species.'],
        ['friend',1,'Raise a partner’s friendship. Share a berry or take a walk together.'],
        ...(s.eggs?.length ? [['baby',1,'I’m planning a nursery. Hatch a baby Pokémon, like Pichu or Azurill.']] : [])
      ];
      if(s.eggs?.length) options.push(['hatch',1,'Let me know when a little one hatches. Hatch an egg in your Pokémon menu.']);
      task=choose(options.filter(row=>row[0]!=='friend' || s.party?.some(m=>m.friendship<255)),previous?.key);
      title='Nursery helpers · '+n;
      const roll=Math.random();
      egg=n===1 || roll<.36;
      if(!egg) items=roll<.40 ? {lucky_egg:1} : roll<.75 ? {poffin:2} : {razz_berry:3,pinap_berry:3};
    } else if(role==='chef'){
      const tasks=[['harvest',2,'My pantry’s looking bare. Pick berries from two trees for me.'],
        ['grass',2,'What greens are in season? Catch two Grass Pokémon for my recipe notes.'],
        ['cafe',1,'I’m trying a new lunch menu. Finish a 15-minute Secret Base meal or pick three berry trees.']];
      task=choose(tasks,previous?.key);title='Sidequest';items={poffin:1};
    } else if(role==='oak'){
      const tasks=[['sample',3,'I’m comparing local footprints. Catch three Pokémon for my notes.'],
        ['victory',2,'How do wild Pokémon defend their territory? Win two wild battles.']];
      tasks.push(['study',1,'Could you compare your notes at your Secret Base for 25 minutes or register three catches for me?']);
      if(n>1)tasks.push(['pacify',1,'A Pokémon is in a rage. Meet it nearby and catch or defeat it to calm it down.',pick([19,21,161,261,263])]);
      task=choose(tasks,previous?.key);title='Sidequest';items=task[0]==='pacify'?{great_ball:3}:{poke_ball:7};
    } else {
      stage=previous ? (previous.stage+1)%4 : 0;
      const dig=Math.floor((n-1)/4);
      if(dig>=fossils.length) return null;
      title=titles[dig]+' · '+(stage+1)+'/4';
      const clues=['a coiled shell','a ridged shell','a root-like imprint','a pair of claws','a glint of amber'];
      task=[
        ['water',5+dig,'I found '+clues[dig]+'! Catch '+(5+dig)+' different Water species so we can compare their shapes with the imprint.'],
        ['rock',3+dig,'Now for the surrounding stone. Catch '+(3+dig)+' different Rock species so we can study their armor.'],
        ['ground',3+dig,'Something burrowed through the sediment. Catch '+(3+dig)+' different Ground species to help identify the tracks.'],
        ['smash',2+dig,'We’ve narrowed it down! Break rocks with Rock Smash to uncover the specimen.']
      ][stage];
      if(stage===3) items[fossils[dig]]=1;
    }
    const [key,need,detail,species]=task;
    const reward=egg?'Mystery Egg':Object.entries(items).map(([id,qty])=>qty===1 ? Data.ITEMS[id].name :
      qty+' '+(id.endsWith('berry')?Data.ITEMS[id].name.replace(/y$/,'ies'):Data.ITEMS[id].name+'s')).join(' + ') || 'Next stage';
    return {acceptedBadge:s.journey?.count||0,role,id,number:n,title,stage,key,need,detail,species,distinct:role==='fossil_maniac'&&stage<3,items,egg,reward,count:0,seen:[]};
  }
  // Preserve a partially filled or ready notebook on the first load of an old save.
  function restorePage(s,job) {
    const page=job.number-1, goal=[3,6,10,15,21,28][page];
    const seen=Data.SPECIES_LIST.filter(sp=>s.pokedex?.[sp.id]?.caught && sp.types.includes('Bug')).map(sp=>sp.id);
    const count=goal?seen.length:s.bugSurveyCatches||0;
    if(!count) return;
    job.legacy=true;
    job.key=goal?'different':'bugs';
    job.need=goal||Math.min(30,8+(page-6)*2);
    job.count=Math.min(count,job.need);
    job.seen=goal?seen:[];
    job.detail=goal?'Help me finish my old notebook! Register different Bug species. Evolutions count too!':'Let’s finish counting wild Bug Pokémon. Repeats count too!';
    job.items.poke_ball=Math.max(job.items.poke_ball,job.need*2+3);
    job.reward=job.reward.replace(/^\d+/,String(job.items.poke_ball));
  }
  const sideRoles=roles.filter(role=>role!=='fossil_maniac');
  const limit=3;
  function sideCount(s){
    const research=(s.missions?.active||[]).filter(m=>['castform_weather','climate_survey'].includes(m.id)).length;
    if(s.opening)return research+Object.keys(s.journey?.requests||{}).length;
    return research+sideRoles.filter(role=>s.fieldJobs?.[role]).length;
  }
  function balance(s){
    if(s?.opening)return false;
    // Pause overflow from older saves intact. Completed tasks keep priority.
    if(sideCount(s)>limit){
      const active=Object.keys(s.fieldJobs).filter(r=>sideRoles.includes(r)&&s.fieldJobs[r]);
      active.sort((a,b)=>Number(current(s,b).ready)-Number(current(s,a).ready));
      while(sideCount(s)>limit){
        const r=active.pop();
        (s.heldJobs??={})[r]=s.fieldJobs[r];
        delete s.fieldJobs[r];
      }
    }
    for(const [r,task] of Object.entries(s.heldJobs||{})){
      if(sideCount(s)>=limit)break;
      s.fieldJobs[r]=task;
      delete s.heldJobs[r];
    }
  }
  function start(s,role,notify=true) {
    if(s?.opening&&(role!=='fossil_maniac'||!(s.journey?.unlocks?.fossil||s.fieldJobs?.fossil_maniac)))return false;
    if(!roles.includes(role)||!s.started||(role!=='oak'&&!s.contacts?.[role])) return false;
    if(role==='oak'&&(!s.battleKit||P.Progression.caught(s)<5))return false;
    if(role==='oak')(s.contacts||={}).oak='Professor Oak';
    const jobs=s.fieldJobs ||= {};
    if(sideRoles.includes(role)){
      balance(s);
      if(sideCount(s)>=limit || s.heldJobs?.[role])return false;
    }
    if(Object.hasOwn(jobs,role)){
      const wait=s.jobWait?.[role];
      if(!wait||wait.due>Date.now()||jobs[role])return false;
      const next=jobs[role]=issue(s,role,wait.previous);
      delete s.jobWait[role];
      if(next)P.Progression.addMessage(s,'task_'+next.id,s.contacts[role],next.title,next.detail,{contact:role,starts:next.id,assignment:next.id});
      return true;
    }
    const job=jobs[role]=issue(s,role);
    if(role==='bug_catcher' && notify) restorePage(s,job);
    friendship(s,PokeEco.Storage.partner(s)||s.party?.[0]);
    if(notify) P.Progression.addMessage(s,'task_'+job.id,s.contacts[role],job.title,job.detail,{contact:role,starts:job.id,assignment:job.id});
    return true;
  }
  // Only older saves use these offers. A choice converts the saved task to
  // one existing counter, keeping its original id, reward and partial work.
  const routes={
    study:[['study',1,'Finish 25 minutes at your Secret Base'],['sample',3,'Catch three Pokémon','samples']],
    cafe:[['cafe',1,'Finish a 15-minute Secret Base meal'],['harvest',3,'Harvest three berry trees','harvests']]
  };
  function chooseRoute(s,role,id,index){
    const job=s.fieldJobs?.[role];
    if(!job||job.id!==id||!current(s,role)?.routes||![0,1].includes(index))return false;
    const [key,need,detail,prior]=routes[job.key][index];
    Object.assign(job,{key,need,detail,count:prior?job[prior]||0:0,chosen:true});
    return true;
  }
  function current(s,role) {
    if(s?.opening&&(role!=='fossil_maniac'||!(s.journey?.unlocks?.fossil||s.fieldJobs?.fossil_maniac)))return false;
    const j=s.fieldJobs?.[role];
    if(!j) return null;
    const detail=j.key==='baby'?j.detail.replace('Catch or hatch','Hatch'):j.detail;
    const options=!j.chosen&&j.count<j.need&&!P.Progression.waiting(s,j.id)?routes[j.key]:null;
    return {...j,detail,routes:options?.map(r=>r[2]),ready:!P.Progression.waiting(s,j.id)&&j.count>=j.need,progress:j.count+'/'+j.need+' · '+j.reward,
      blocked:j.egg && (s.eggs?.length||0)>=6};
  }
  function record(s,event,o={}) {
    if(s?.opening&&!s.fieldJobs?.fossil_maniac)return;
    const sp=Data.SPECIES_BY_ID[o.id], bug=sp?.types.includes('Bug');
    const caught=event==='catch';
    for(const j of Object.values(s.fieldJobs||{})) {
      if(s.opening&&j?.role!=='fossil_maniac')continue;
      if(!j || P.Progression.waiting(s,j.id) || j.count>=j.need) continue;
      const key=j.key;
      if(routes[key]&&!j.chosen)continue;
      if(key==='study'){
        if(event!=='idle'||o.mode!=='study_focus'&&!(o.mode==='garden'&&o.minutes>=25))continue;
      }else if(key==='cafe'){
        if(event!=='cafe')continue;
      }else if(key==='pacify'){
        if(event!=='pacify'||o.job!==j.id||j.species!==o.id)continue;
      }else if(['harvest','victory'].includes(key)){if(key!==event)continue;}
      else if(key==='sample'){if(!caught)continue;}
      else if(key==='friend') {
        if(event!=='friend') continue;
      } else if(key==='hatch') {
        if(event!=='hatch') continue;
      } else if(key==='smash') {
        if(event!=='smash') continue;
      } else if(key==='baby') {
        if(event!=='hatch'||!babies.includes(o.id)) continue;
      } else if(!sp || (!caught && !(key==='different' && event==='registration' && j.legacy))) continue;
      else if(key==='pair') {
        if(!j.seen.includes(o.id)){ j.seen.push(o.id); j.count=1; continue; }
      } else if(key==='different'||key==='genders') {
        const val=key==='genders'?o.gender:o.id;
        if((key==='different'?!bug:!['♂','♀'].includes(val)) || j.seen.includes(val)) continue;
        j.seen.push(val);
      } else if(key==='species') { if(o.id!==j.species) continue; }
      else if(key==='large') { if(!bug||!['XL','XXL','HUGE ★'].includes(o.size)) continue; }
      else if(key==='small') { if(!bug||!['XS','XXS','TINY ★'].includes(o.size)) continue; }
      else if(key==='tree') { if(!bug||!['headbutt','cut'].includes(o.move)) continue; }
      else if(key==='bugs') { if(!bug) continue; }
      else if(!sp.types.some(type=>type.toLowerCase()===key)) continue;
      // Existing in-progress stages have no distinct flag. Keep their promised terms.
      if(j.distinct){
        if(j.seen.includes(sp.id))continue;
        j.seen.push(sp.id);
      }
      j.count++;
      if(j.count>=j.need) P.Progression.addMessage(s,'ready_'+j.id,s.contacts[j.role],j.title,
        ['chef','oak'].includes(j.role)?'That’s exactly what I needed. Your reward is ready!':
        j.role==='bug_catcher'?'YES! Come see my drawings and grab your balls!':
        j.role==='caretaker'?'Beautiful work! I have a little something for you.':
        j.stage===3?'The specimen came out in one piece! Come collect your fossil.':'That settles it! Let’s look at the next clue.',
        {contact:j.role,assignment:j.id});
    }
  }
  function friendship(s,partner) {
    if(s?.opening)return false;
    const job=s.fieldJobs?.caretaker;
    if(!partner || job?.key!=='friend' || job.count) return;
    if(job.partner===partner.uid && partner.friendship>job.bond) record(s,'friend');
    job.partner=partner.uid;
    job.bond=partner.friendship ?? 70;
  }
  function giveEgg(s) {
    s.eggs ||= [];
    if(s.eggs.length>=6) return false;
    s.eggs.push(Ecology.createRandomEgg({areaName:'Daycare nursery'},true));
    return true;
  }
  function claim(s,role,id) {
    if(s?.opening&&(role!=='fossil_maniac'||!(s.journey?.unlocks?.fossil||s.fieldJobs?.fossil_maniac)))return false;
    const j=current(s,role);
    if(!s.started || !j?.ready || j.id!==id || (j.egg && !giveEgg(s))) return false;
    if(role!=='fossil_maniac'&&j.acceptedBadge===s.journey?.count)P.Journey?.record(s,'quest');
    for(const [key,n] of Object.entries(j.items)) s.bag[key]=(s.bag[key]||0)+n;
    const log=(s.fieldJobHistory ||= {})[role] ||= [];
    log.unshift({id,title:j.title,detail:j.detail,reward:j.reward});
    if(log.length>30) log.length=30;
    if(role==='bug_catcher'){ s.bugSurveyComplete=true; s.bugSurveyPage=j.number; }
    if(role==='fossil_maniac' && j.items.claw_fossil) s.relicanthSurvey=true;
    const ongoing=role==='fossil_maniac';
    if(ongoing && j.stage===3)(s.fossilVisits??=[]).push(id);
    const next=s.fieldJobs[role]=ongoing?issue(s,role,j):null;
    if(!ongoing)(s.jobWait??={})[role]={due:Date.now()+30*60000,previous:{number:j.number,key:j.key}};
    friendship(s,PokeEco.Storage.partner(s)||s.party?.[0]);
    const note=j.items.claw_fossil?'The Claw Fossil has an unusual scale stuck to it. I’ve sent it to Professor Oak. Choose Restore a fossil in our chat when you’re ready.':
      role==='chef'?'Fresh out of the kitchen! Enjoy your Poffin.':role==='oak'?'Thank you! I’ve added your observations to my notes.':
      role==='bug_catcher'?'WHOA! A whole page! Here, take '+j.reward+'!':
      role==='caretaker'?'Thank you for looking after them! Your reward is here — '+j.reward+'!':
      id==='fossil_maniac_20'?'You uncovered Old Amber! Choose Restore a fossil in our chat. I also have a new question. What did these ancient Pokémon look like fully grown? Show me an evolved specimen next time we meet.':
      j.stage===3?'You found the '+j.reward+'! Choose Restore a fossil in our chat to bring it back to life.':'Excellent fieldwork! I have a new lead.';
    P.Progression.addMessage(s,'finished_'+id,s.contacts[role],j.title,note,
      {contact:role,completed:id,attachments:Object.keys(j.items).map(item=>({item,qty:j.items[item]})),starts:next?.id,assignment:next?.id});
    balance(s);
    return true;
  }
  // The original five investigations end at receipt 20. Observation is
  // independent of restoration: the visitor can do both on the same visit.
  const ancient=[139,141,346,348];
  function fossilStudy(s){
    if(!s.fieldJobHistory?.fossil_maniac?.some(j=>j.id==='fossil_maniac_20'))return;
    const shown=s.ancientNotes?.shown||[],paid=s.ancientNotes?.paid||0;
    if(paid>=ancient.length)return;
    const items=[{item:'rare_candy',qty:2}];
    if(paid===3)items.push({item:'everstone',qty:1});
    return {id:'ancient_notes',title:'Beyond the Fossil',paid,items,cash:paid===3?5000:1500,
      ready:shown.length>paid,
      missing:ancient.filter(id=>!shown.includes(id)),
      available:ancient.filter(id=>!shown.includes(id)&&[...s.party,...s.box].some(m=>m?.speciesId===id))};
  }
  function showAncient(s,id){
    const job=fossilStudy(s);
    if(!s.started||!job||job.ready||!job.available.includes(id))return false;
    (s.ancientNotes??={shown:[],paid:0}).shown.push(id);
    return true;
  }
  const fossilLineComplete=s=>!!s.fieldJobHistory?.fossil_maniac?.some(j=>j.id==='fossil_maniac_20');
  function researchFossils(s){
    return P.Data.FOSSILS.filter(it=>s.bag?.[it.id]>0&&!s.pokedex?.[it.revivesTo]?.caught&&
      (s.fossilVisits?.length||s.fieldJobHistory?.fossil_maniac?.length));
  }
  const fossilVisitor=s=>fossilLineComplete(s)&&P.Data.FOSSILS.every(it=>s.pokedex?.[it.revivesTo]?.caught);
  P.FieldJobs={fossilVisitor,researchFossils,fossilLineComplete,fossilStudy,showAncient,chooseRoute,roles,limit,sideCount,balance,start,current,record,friendship,giveEgg,claim};
})(window.PokeEco);
