(function(P){
  'use strict';
  const {MissionLog:Log,Journey:J,Progression:Progress,Missions:Research,Data}=P;
  const el=(tag,cls,text)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    return node;
  };
  function action(parent,text,run,cls='primary-btn'){
    const btn=el('button','mission-action '+cls,text);
    btn.type='button';
    btn.onclick=()=>{if(btn.isConnected)run(btn)};
    parent.append(btn);
    return btn;
  }
  function inscription(body,stage,submit,inst,saveDraft=()=>{}){
    const last=stage.last, panel=el('section','ruin-tablet');
    const glyph=(letter,alt)=>{
      const img=el('img');img.src=Data.getGen5AnimatedUrl(201,false,false,letter);img.alt=alt;return img;
    };
    const id=stage.step.id;
    if(id==='trace'&&!inst?.traced)return;
    const assembled=id==='tablet'||id==='fragments';
    if(assembled){
      P.inscribedStone(panel,id==='tablet'?6:inst.progress.fragments,Research.inscriptionWords);
    }else if(last){
      const map=el('ol','ruin-places');
      for(const name of ['El Estanque','The Cloister','Las Huellas','La Orilla'])map.append(el('li','',name));
      panel.append(map);
    }else{
      const row=el('div','ruin-row');
      for(const letter of id==='trace'?'DIG':'ENOTS')row.append(glyph(letter,'Copied symbol'));
      panel.append(row);
    }
    body.append(panel);
    if(stage.done)return;
    const key=el('details','ruin-key'),alphabet=el('div');
    key.append(el('summary','','Curator’s alphabet'),alphabet);
    for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
      const cell=el('span','',letter);cell.prepend(glyph(letter,''));alphabet.append(cell);
    }
    const report=el('img');
    report.src='assets/items/unown_report.png';report.alt='';
    key.querySelector('summary').prepend(report);
    if(id==='fragments'){panel.append(key);return}
    if(id==='trace'||id==='tablet'){
      const field=el('input','inscription-text'),hint=el('p');
      field.maxLength=80;
      field.autocomplete='off';field.spellcheck=false;
      field.placeholder=id==='trace'?'Enter the three letters':'Enter your translation';
      field.setAttribute('aria-label',field.placeholder);
      field.value=inst.draft||'';
      field.oninput=()=>{inst.draft=field.value;hint.textContent=''};
      field.onchange=saveDraft;
      hint.setAttribute('role','status');
      panel.append(field);
      function check(){
        if(!field.value.trim()){field.focus();return}
        if(submit(field.value))return;
        inst.attempts=(inst.attempts||0)+1;
        hint.textContent=inst.attempts<2?'The letters haven’t moved. Try reading them again.':
          id==='trace'?'The curator thinks the first mark is a D.':'The first word appears again on the fifth stone. It begins with T.';
        saveDraft();
      }
      action(panel,'Translate',check,'ruin-erase');
      field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();check()}};
      panel.append(hint,key);
      return;
    }
    const output=el('div','ruin-slots'),choices=el('div','symbol-options ruin-keys'),hint=el('p');
    const length=last?4:5;
    let guess='';
    const show=()=>{output.textContent=guess.padEnd(length,'_').split('').join(' ')};
    output.setAttribute('aria-live','polite');hint.setAttribute('role','status');
    for(const letter of last?'OHACEILR':'OSRTENAL'){
      const b=action(choices,last?'':letter,()=>{
        if(guess.length===length)guess='';
        hint.textContent='';guess+=letter;show();
        if(guess.length===length&&!submit(guess)){
          hint.textContent=last?'The seals are still. Skip El, The, Las and La.':'The water ripples. Read from right to left.';
        }
      },'ruin-keycap');
      if(last){b.append(glyph(letter,''));b.setAttribute('aria-label',letter)}
    }
    const undo=action(panel,'Erase',()=>{guess=guess.slice(0,-1);show();hint.textContent=''},'ruin-erase');
    show();panel.append(output,choices,undo,hint,key);
  }
  // The standalone practice page uses the same keyboard and clues.
  P.renderInscription=inscription;
  function objective(t){
    if(t.type==='nursery')return t.condition;
    const c=t.condition;
    return ({
      win:'Win a wild or Trainer battle after the tutorial',
      wild:'Defeat wild Pokémon in battle',typed:'Catch '+c+' types. Repeats count',
      effective:'Land super-effective hits',hook:'Reel in Pokémon at fishing ripples',
      excellentCast:'Get Excellent casts while fishing',useMove:'Hit opponents with '+c+' moves',
      level:'Gain levels across your party',evolvedWin:'Finish battles with an evolved Pokémon',
      harvest:'Harvest berry trees',nest:'Activate grass nests with berries',
      status:'Inflict a status condition in separate battles',peaceful:'Catch wild Pokémon without starting a battle',
      streak:'Land '+c+' throws in a row',typedWin:'Win with a '+c+' type landing the final hit',
      size:c==='XS or XL'?'Catch XS, XL or more extreme sizes':c==='XS or XL Bug'?'Catch XS or XL Bug types, including more extreme sizes':'Catch '+String(c).replace('XL ','')+' types sized XL or larger',
      quiz:'Answer Blaine’s questions correctly',trained:'Own Pokémon at Lv. 35 or above, including those in storage',
      moveWin:'Land the finishing blow with a '+c+' move',resist:'Take hits your Pokémon resist',
      dig:'Use Dig at dig patches',stronger:'Defeat opponents above your finishing Pokémon’s level',
      catch:'Catch wild Pokémon',field:'Use different field objects, such as berry trees, rocks or nests',
      dex:'Register new Pokédex species',distinct:'Catch different species, including ones you already know',
      side:'Complete sidequests',species:'Catch any of these species · '+c,different:'Catch different '+c+' species',
      source:'Catch Bug types found with Headbutt or Cut',smash:'Break rocks with Rock Smash',
      great:'Get Great or Excellent fishing casts',feed:'Feed berries to wild Pokémon',night:'Catch Pokémon at night',
      finish:'Win battles with different Pokémon landing the final hit',accurate:'Land Great or Excellent Poké Ball throws'
    })[t.type] || t.label || J.describe(t);
  }
  function goal(parent,text,n,target){
    const count=Math.min(target,n||0),done=count>=target;
    const row=el('div','mission-goal'+(done?' met':''));
    const label=el('span','',text);
    row.append(P.TypeIcons.inText(label),el('b','',(done?'✓ ':'')+count+' / '+target));
    const meter=el('progress');meter.max=target;meter.value=count;
    meter.setAttribute('aria-label',text);row.append(meter);parent.append(row);
  }
  P.createMissionBoard=function({getState,refreshProfile,updateBadge,itemIconImg,openMaterials,showOffer,meet,badgeEarned}){
    const list=document.getElementById('pokenav-missions-list');
    let mode='active',owner,feedback='';
    function syncRewards(){
      const s=getState(),log=s.missionLog;
      const ready=!!(s.started&&(log?.newQuestSerial>log?.seen||Log.ready(s).length));
      document.getElementById('pokenav-mission-dot').hidden=!ready;
      document.querySelector('[data-pnav="missions"]').classList.toggle('new-content',ready);
    }
    function focus(id){
      if(id==='completed'){mode='results';render();return;}
      if(mode!=='active'){mode='active';render();}
      const target=[...list.querySelectorAll('[data-mission]')].find(n=>n.dataset.mission===id);
      if(!target)return;
      target.tabIndex=-1;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'nearest'});
    }
    const firstLook=new Set();
    function render(reset=false){
      const s=getState(),j=s.journey,log=Log.book(s);
      if(reset||s!==owner){firstLook.clear();owner=s;mode='active';feedback=''}
      const host=document.getElementById('area-info-popup');
      const top=reset?0:host.scrollTop;
      const seen=log.seen;
      log.seen=log.serial;
      if(seen!==log.seen)P.Storage.save(s);
      syncRewards();
      list.replaceChildren();
      const tabs=el('div','mission-tabs');
      function select(key){mode=key;host.scrollTop=0;render()}
      for(const [key,text] of [['active','Active'],['results','Completed']]){
        const btn=action(tabs,text,()=>select(key),'');
        btn.setAttribute('aria-pressed',String(mode===key));
      }
      list.append(tabs);
      const name=role=>s.contacts?.[role]||Progress.roles[role]||'Professor Oak';
      function refresh(){
        P.Storage.save(s);refreshProfile();updateBadge();render();
      }
      function reward(parent,r,caption='Reward'){
        if(!r)return;
        const tray=el('div','mission-prize');
        tray.append(el('b','',caption));
        if(typeof r==='string')tray.append(el('span','',r));
        else{
          if(r.cash)tray.append(el('span','','₽'+r.cash.toLocaleString('en-US')));
          for(const it of r.items||[]){
            if(!Data.ITEMS[it.item])continue;
            const box=el('span','mission-gift');
            box.innerHTML=itemIconImg(it.item,22);
            box.append(document.createTextNode((it.qty>1?it.qty+' × ':'')+Data.ITEMS[it.item].name));
            tray.append(box);
          }
        }
        if(tray.childElementCount>1)parent.append(tray);
      }
      const mains=el('div','mission-group'),sides=el('div','mission-group');
      function card(parent,id,tag,title,detail){
        const box=el('article','mission-sheet');
        if(parent===sides||id==='supply_choice')box.classList.add('mission-sidequest');
        box.dataset.mission=id;
        const head=el('header','');
        head.append(el('small','',tag),el('strong','',title));
        const body=el('div','mission-body');
        if(detail)body.append(el('p','',detail));
        box.append(head,body);parent.append(box);return body;
      }
      function receipt(r,parent){
        const row=el('div','mission-receipt');
        row.append(el('small','',[r.sender,r.date].filter(Boolean).join(' · ')),el('strong','',r.title));
        if(r.detail)row.append(el('p','',r.detail));
        reward(row,{items:r.items,cash:r.cash},'Received');parent.append(row);
      }
      function highlight(body){
        const box=body.closest('article');
        box.classList.add('ready-to-claim');
        box.querySelector('header').classList.add('new-content');
      }
      function turnIn(body,id,token,label='Collect rewards'){
        highlight(body);
        action(body,label,()=>{
          if(s!==getState())return;
          const before=log.serial,badges=j?.count;
          if(!Log.claim(s,id,token))return render();
          const records=log.results.filter(r=>r.serial>before);
          const target=id==='kanto'?'kanto':Progress.rods[id]?Progress.nextRod(s):
            [Research.sleepStudy,Research.stripeStudy,Research.paintStudy,Research.relicStudy,Research.symbolStudy,"ancient_notes"].includes(id)?id:s.fieldJobs?.[token]?.id||null;
          feedback='';
          refresh();
          if(badges!==j?.count)badgeEarned?.();
          const next=target&&[...list.querySelectorAll('[data-mission]')].find(el=>el.dataset.mission===target);
          const panel=el('dialog','mission-completion');
          panel.setAttribute('aria-label','Mission rewards');
          panel.append(el('h3','',next?'Step complete':'Mission complete'));
          for(const r of records.reverse())receipt(r,panel);
          if(next){
            const nextTitle=next.querySelector('header strong').textContent;
            panel.append(el('h4','','Next up'),el('strong','',nextTitle));
            const goals=next.querySelectorAll('.mission-goal');
            const choice=next.querySelector('.route-label');
            if(goals.length===1&&!choice){
              // Keep the type artwork and the actual number required.
              panel.append(goals[0].cloneNode(true));
            }else{
              const instruction=next.querySelector('.mission-body p')||choice;
              if(instruction)panel.append(el('p','',instruction.textContent));
              if(choice&&instruction!==choice)panel.append(el('p','',choice.textContent));
            }
          }
          action(panel,next?'View next step':'Done',()=>panel.close());
          panel.onclose=()=>{panel.remove();if(next)focus(target)};
          document.body.append(panel);
          panel.showModal();
        },'primary-btn new-content mission-claim');
      }
      if(mode==='results'){
        for(const r of log.results)receipt(r,list);
        const history=[];
        for(const b of j?.history||[])history.push(b.badge+' Badge · '+b.name+' · '+b.date);
        for(const id of s.missions?.completed||[])history.push(Research.getDefinition(id)?.title||id);
        for(const id of Object.keys(Progress.rods))if(s.bag[id])history.push(Data.ITEMS[id].name+' + 5 hooks');
        if(s.idleUnlocks?.length)history.push('Idle Modes unlocked');
        if(Progress.caught(s)>=Data.SPECIES_LIST.length)history.push('Pokédex complete');
        for(const [role,items] of Object.entries(s.fieldJobHistory||{}))for(const m of items){
          if(!log.results.some(r=>r.id===m.id+'_paid'||r.id==='finished_'+m.id))history.push(name(role)+' · '+m.title+' · '+m.detail+' · '+m.reward);
        }
        if(history.length){
          const details=el('details','eco-fold mission-history');
          details.append(el('summary','','Milestones and earlier missions · '+history.length));
          for(const line of history)details.append(el('p','',line));
          list.append(details);
        }
        if(!history.length&&!log.results.length)list.append(el('p','mission-info','Finished missions and rewards will appear here.'));
        host.scrollTop=top;return;
      }
      if(Progress.researchBalance(s)){
        const body=card(list,'supply_choice','Sidequest reward','Evolution supplies','Choose an item for your previously earned reward.');
        highlight(body);
        action(body,'Choose item · '+Progress.researchBalance(s)+' available',()=>openMaterials(true,()=>render()),'primary-btn new-content');
      }
      const league=J.view(s);
      if(league&&!league.completed){
        const gym=P.Kanto.gyms[j.count],match=league.match;
        const title=Log.leagueTitle(s,league);
        const tag='Kanto League · '+j.count+'/8 badges'+(j.phase==='task'?' · Step '+(j.step+1)+'/6':'');
        const body=card(mains,'kanto',tag,title);
        if(Progress.waiting(s,'kanto'))body.append(el('p','','Your next League step will appear here shortly.'));
        else if(match){
          body.append(el('p','',match.intro?'Meet the Gym Leader to begin training.':(match.final?'Win this battle to earn the '+gym.badge+' Badge.':'Defeat '+match.name+' to continue training with '+gym.name+'.')));
          reward(body,league.reward);
          action(body,(match.intro?'Meet ':'Challenge ')+match.name,()=>meet(match));
        }else{
          const hint={
            effective:'Choose a move that’s strong against your opponent’s type. Each super-effective hit counts.',
            streak:'A lower grade resets the streak.',
            status:'Try a move like Sleep Powder or Thunder Wave. Only the first status you inflict in each battle counts.',
            stronger:'Compare levels before the last hit. Your finishing Pokémon must be lower level than its opponent.',
            quiz:'You can leave and come back. A wrong answer keeps your score and puts the question back in the deck.',
            feed:'Choose a berry on the capture screen and throw it to a wild Pokémon.',
            peaceful:'Throw a Poké Ball from the capture screen. Entering a battle rules out that catch.',
            trained:'Pokémon you already trained count toward this goal.'
          }[league.objectives?.[0]?.type];
          if(j.phase==='start')body.append(el('p','','Earn all eight Gym Badges, starting with Brock.'));
          if(hint&&j.phase==='task'&&!league.choice)body.append(el('p','mission-note',hint));
          if(j.phase==='road')body.append(el('p','','Finish all tasks in any order to meet '+gym.name+'. Progress starts after the last badge.'));
          for(const [i,t] of (league.objectives||[]).entries()){
            if(league.choice?.index===i){
              body.append(el('b','route-label','Choose one task to start tracking it.'));
              league.choice.routes.forEach((text,k)=>{
                const route=j.phase==='road'?(k?'Catch different species, including known ones':'Register new species in your Pokédex'):
                  t.type==='hook'?(k?'Feed berries to wild Pokémon':'Reel in Pokémon while fishing'):
                  t.type==='excellentCast'?(k?'Land Great or Excellent Poké Ball throws':'Get Excellent casts while fishing'):null;
                const counts=text.match(/\d+\/\d+$/)?.[0];
                const btn=action(body,route&&counts?route+' · '+counts:text,()=>{if(J.chooseRoute(s,league.key,k?'alternate':'primary'))refresh()},'mission-route');
                if(!k&&league.choice.unavailable){btn.disabled=true;btn.textContent+=' · Too few species left'}
                else btn.classList.add('new-content');
              });continue;
            }
            goal(body,objective(t),t.value,t.count);
            if(t.type==='walk'&&t.value<t.count)body.append(el('p','mission-note',
              'Walking and running count. Trail & Hike adds distance when you claim your walk. Fast travel doesn’t count.'));
            if(t.type==='side'&&t.value<t.count){
              const pending=s.pokenavInbox.find(m=>m.sideInvite);
              if(pending)action(body,'Review request from '+pending.sender,()=>showOffer(pending.contact));
              if(pending||Object.keys(j.requests).length)continue;
              const sender=J.sideRoles.find(role=>J.canRequest(s,role));
              if(sender)action(body,'Get a sidequest from '+name(sender),()=>{if(J.canRequest(s,sender)&&J.offer(s,sender)){
                refresh();showOffer(sender);
              }});
              else body.append(el('p','mission-note','Explore the map for '+Math.max(1,Math.ceil(J.requestWait(s)/60))+' more min to request a sidequest.'));
            }
          }
          if(league.detail?.startsWith('Defeat the Fisherman'))body.append(el('p','',league.detail));
          if(league.quiz){
            const q=J.question(s);
            if(q){
              if(feedback)body.append(el('p','mission-feedback',feedback));
              body.append(el('b','',q.text));
              q.choices.forEach((text,n)=>action(body,text,()=>{
                feedback=J.answer(s,q.index,n)||'';
                refresh();
              },'mission-route new-content'));
            }
          }
          if(league.ready){
            if(j.victory)body.append(el('b','','You defeated '+j.victory.name+'!'));
            if(j.victory?.final)body.append(el('b','',gym.badge+' Badge · Wild Pokémon up to Lv. '+gym.cap));
            if(feedback)body.append(el('p','mission-feedback',feedback));
          }
          reward(body,league.reward);
          if(league.ready)turnIn(body,'kanto',league.key,'Collect rewards & continue');
        }
      }
      const rod=Progress.mission(s,'fisherman');
      if(rod&&!Progress.waiting(s,rod.id)){
        const body=card(mains,rod.id,name('fisherman')+' · Fishing survey',rod.reward,
          'Your Pokédex totals carry over. Hooks and casts count separately for each rod upgrade.');
        goal(body,s.party.some(mon=>s.pokedex[mon.speciesId]?.starterOnly&&Data.SPECIES_BY_ID[mon.speciesId]?.types.includes('Water'))?'Register Water species beyond your starter':'Register different Water species',rod.count,rod.need);
        if(rod.total)goal(body,'Register species of any type',rod.registered,rod.total);
        const log=s.rodLog?.[rod.id];
        if(rod.chapter[0]){
          goal(body,'Reel in Pokémon',log?.landed,rod.chapter[0]);
          goal(body,'Get Great or Excellent casts',log?.casts,rod.chapter[1]);
        }
        reward(body,{items:[{item:rod.id,qty:1},{item:'fishing_lure',qty:5}]});
        if(rod.ready&&(!s.opening||rod.id!=='old_rod'))turnIn(body,rod.id,null,'Collect '+rod.reward);
      }
      for(const role of P.FieldJobs.roles){
        const task=Progress.mission(s,role);
        if(!task||Progress.waiting(s,task.id))continue;
        const body=card(role==='fossil_maniac'?mains:sides,task.id,name(role),task.title);
        if(task.routes)task.routes.forEach((text,i)=>action(body,text,()=>{if(P.FieldJobs.chooseRoute(s,role,task.id,i))refresh()},'mission-route new-content'));
        else goal(body,task.detail,task.count,task.need);
        if(task.key==='pacify'&&!task.ready)action(body,'Meet nearby',()=>P.meetAngry(task));
        reward(body,task.reward==='Next stage'?'Next research clue':task.reward);
        if(task.ready&&!task.blocked&&!task.routes)turnIn(body,task.id,role,task.reward==='Next stage'?'Continue research':'Collect rewards');
        if(task.blocked)body.append(el('p','','Hatch an egg to free a slot for your reward.'));
      }
      const ancient=P.FieldJobs.fossilStudy(s);
      if(ancient){
        const body=card(mains,ancient.id,'Fossil Maniac · '+(ancient.paid+1)+'/4',ancient.title,
          'What did these ancient Pokémon look like fully grown? Show me one when we meet. I can check your Storage, too. Your Pokémon stays with you.');
        goal(body,ancient.ready?'Specimen recorded':'Show one of these Pokémon · '+ancient.missing.map(id=>Data.SPECIES_BY_ID[id].name).join(', '),+ancient.ready,1);
        reward(body,ancient);
        if(ancient.ready)turnIn(body,ancient.id,ancient.paid);
      }
      for(const {def,inst,readyToClaim} of Research.getOverview(s).active){
        if(Progress.waiting(s,def.id))continue;
        const stage=Research.stageOf(inst),choice=def.id===Research.forecastStudy;
        const body=card(choice||def.id===Research.climateSurvey?sides:mains,def.id,(def.giver||'Professor Oak')+(stage?' · Step '+(stage.index+1)+'/'+def.steps.length:''),def.title,stage?.step.story||def.summary);
        for(const t of stage?[stage.step]:def.steps)goal(body,t.label,inst.progress[t.id],t.target);
        if(def.id===Research.symbolStudy){
          if(stage.step.id==='trace'&&inst.intro&&!inst.traced)body.prepend(el('p','',inst.intro));
          if(stage.step.eventType==='decode_letters'||stage.step.id==='fragments')inscription(body,stage,word=>{
            if(getState()!==s||!s.missions.active.includes(inst)||Research.stageOf(inst).index!==stage.index)return false;
            if(!Research.readInscription(s,inst,word))return false;
            refresh();focus(def.id);return true;
          },inst,()=>P.Storage.save(s));
          reward(body,'Meet Unown beyond ruins and museums');
          if(stage.done)turnIn(body,def.id,stage.index,stage.last?'Follow the signal':'Continue research');
        }else if(def.id===Research.relicStudy){
          reward(body,'Depth guide · Relicanth encounters');
          if(stage?.done)turnIn(body,def.id,stage.index,stage.last?'Save depth guide':'Continue research');
        }else if(def.id===Research.paintStudy){
          reward(body,'Smeargle paint trails on mapped footpaths');
          if(stage?.done)turnIn(body,def.id,stage.index,stage.last?'Unlock paint trails':'Continue research');
        }else if(def.id===Research.stripeStudy){
          reward(body,{items:[{item:'devon_scope',qty:1}]});
          if(stage?.done)turnIn(body,def.id,stage.index,stage.last?'Collect Devon Scope':'Continue research');
        }else if(def.id===Research.climateSurvey){
          reward(body,'10 minutes of increased activity from the mystery Pokémon');
          if(readyToClaim)turnIn(body,def.id,null,'Continue research');
        }else if(stage?.done&&def.id===Research.sleepStudy){
          if(stage.last)reward(body,{items:[{item:'poke_flute',qty:1}]});
          turnIn(body,def.id,stage.index,stage.last?'Collect Poké Flute':'Continue research');
        }else if(choice&&readyToClaim){
          highlight(body);
          for(const stone of ['sun_stone','moon_stone'])action(body,'Choose '+Data.ITEMS[stone].name,()=>{
            if(!Research.claimMissionReward(s,def.id,stone))return;
            Log.record(s,def.title,'Thanks for comparing Castform’s forms!',[{item:stone,qty:1}],'Professor Oak');refresh();
          },'primary-btn new-content mission-claim');
        }else reward(body,choice?'A Sun Stone or Moon Stone of your choice':'Poké Flute after the final step');
      }
      const lesson=P.IdleModes.nextLesson(s);
      if(lesson){
        const body=card(mains,lesson.id,'Professor Oak',lesson.title,lesson.detail);
        body.append(el('p','',lesson.progress));
        if(lesson.ready)highlight(body);
        if(lesson.ready)action(body,'Unlock '+P.IdleModes.MODE_META[lesson.modeId].name,()=>{
          if(P.IdleModes.learn(s,lesson.modeId))refresh();
        },'primary-btn new-content mission-claim');
      }
      const caught=Progress.caught(s);
      if(s.opening&&!['waiting','mail'].includes(s.opening.stage)&&caught<Data.SPECIES_LIST.length){
        const body=card(mains,'dex_main','Professor Oak · Research','Complete the Pokédex');
        goal(body,'Register different species by catching or evolving',caught,Data.SPECIES_LIST.length);
        const gift=Progress.nextDexGift(s);
        if(gift)reward(body,gift,'Next · '+caught+' / '+gift.goal);
        else reward(body,Progress.nextUnlock(s),'Next');
      }
      for(const [role,q] of Object.entries(j?.requests||{})){
        if(Progress.waiting(s,q.id))continue;
        const body=card(sides,q.id,q.title||'Sidequest',name(role));
        if(!q.done){
          const del=action(body,'',btn=>{
            if(btn.getAttribute('aria-pressed')!=='true'){
              btn.textContent='Delete?';btn.setAttribute('aria-pressed','true');btn.setAttribute('aria-label','Confirm deletion');return;
            }
            if(J.resolve(s,role,q.id,true))refresh();
          },'quest-delete');
          del.setAttribute('aria-label','Delete sidequest from '+name(role));
          del.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>';
        }
        const pitch=q.message||q.goal.message;
        if(pitch&&!q.done)body.append(el('p','mission-note','“'+pitch+'”'));
        goal(body,objective(q.goal),q.stats[q.goal.type],q.goal.count);
        if(q.nursery)action(body,'Nursery',()=>P.NurseryUI.open(s,refresh));
        reward(body,q.customReward||q.reward);
        if(q.done)turnIn(body,q.id,role);
      }
      const sideCount=sides.childElementCount;
      // Keep the highlight through refreshes in this visit. Forget retired
      // ids so a repeatable study can be new again when it comes back.
      const added=el('div','mission-group'),presented=[];
      for(const box of [...mains.children,...sides.children]){
        const id=box.dataset.mission;
        if(!id)continue;
        presented.push(id);
        if(!log.presented?.includes(id))firstLook.add(id);
        if(firstLook.has(id)){
          box.classList.add('mission-new');
          box.querySelector('header').classList.add('new-content');
          added.append(box);
        }
      }
      if(JSON.stringify(log.presented)!==JSON.stringify(presented)){
        log.presented=presented;
        P.Storage.save(s);
      }
      if(added.childElementCount)list.append(el('h3','mission-label','New'),added);
      const ready=el('div','mission-group');
      ready.append(...mains.querySelectorAll('.ready-to-claim'),...sides.querySelectorAll('.ready-to-claim'));
      if(ready.childElementCount)list.append(el('h3','mission-label','Ready to collect'),ready);
      if(mains.childElementCount)list.append(el('h3','mission-label','Main missions'),mains);
      if(sides.childElementCount)list.append(el('h3','mission-label','Sidequests · '+sideCount+'/3'),sides);
      if(!added.childElementCount&&!ready.childElementCount&&!mains.childElementCount&&!sides.childElementCount)list.append(el('p','mission-info','Your next mission will appear here.'));
      host.scrollTop=top;
    }
    return {render,syncRewards,focus};
  };
})(window.PokeEco);
