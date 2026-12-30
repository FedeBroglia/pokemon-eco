(function(P){
  const N=P.Nursery,sp=P.Data.SPECIES_BY_ID;
  const label=m=>(m.nickname||sp[m.speciesId].name)+' '+(m.gender||'')+' · Lv. '+m.level;
  async function photo(duo,a){
    const pic=document.createElement('canvas'),c=pic.getContext('2d');
    pic.width=840;pic.height=600;
    c.fillStyle='#fffdf3';c.fillRect(0,0,840,600);
    const sky=c.createLinearGradient(0,20,0,410);
    sky.addColorStop(0,'#92d9e5');sky.addColorStop(1,'#fff4c5');
    c.fillStyle=sky;c.fillRect(25,25,790,416);
    c.fillStyle='#a1d588';c.fillRect(25,355,790,95);
    c.imageSmoothingEnabled=false;c.textAlign='center';c.font='44px PokemonBW, sans-serif';
    await Promise.all(duo.map(async(m,i)=>{
      const img=new Image();img.src=P.Data.getFallbackSpriteUrl(m.id,!!m.shiny);await img.decode();
      const x=230+380*i;
      c.fillStyle='#77ba79';c.beginPath();c.ellipse(x,379,105,15,0,0,2*Math.PI);c.fill();
      c.drawImage(img,x-174,50,348,348);
      c.fillStyle='#1c4354';c.fillText(m.name,x,505,350);
    }));
    c.fillText('A Family Resemblance',420,560);
    a.download='family.png';a.href=pic.toDataURL('image/png');a.textContent='Save family photograph';
  }
  function open(s,refresh){
    const n=N.book(s),dlg=document.createElement('dialog');
    dlg.className='nursery-panel';document.body.append(dlg);
    dlg.onclose=()=>{dlg.remove();refresh()};
    const el=(tag,text,parent=dlg)=>{
      const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
    };
    const btn=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b};
    function render(){
      dlg.replaceChildren();
      const q=s.journey.requests.caretaker,waiting=q&&P.Progression.waiting(s,q.id);
      el('h2','Caretaker’s Nursery');btn('Close',()=>dlg.close()).className='nursery-close';
      if(!q&&N.tasks[n.stage]){
        btn('Ask about '+N.tasks[n.stage][0],()=>{
          if(N.offer(s,true))dlg.close();
          else info.textContent='Finish an open side quest first to make space.';
        });
      }
      const info=el('p',waiting?'Read the invitation in our chat to accept this side quest.':q?.goal.condition||'');
      if(n.waiting){
        btn('Collect Egg',()=>{if(N.collect(s))save();else info.textContent='Your six Egg spaces are full. The Egg will wait here.'});
      }
      const list=N.roster(s),[a,b]=N.pair(s);
      if(a&&b){
        el('h3',label(a)+' & '+label(b));
        el('p',!n.stage?'Claim A Good Match to open the Nursery.':n.waiting?'Collect your Egg to resume.':
          Math.ceil(500-n.meters)+' m to the next check · '+(a.speciesId===b.speciesId?'50%':'20%')+' chance of an Egg');
        if(n.stage)btn('End pairing',()=>{n.parents=null;n.meters=0;save()});
      }
      if(n.stage||q&&!waiting){
        el('p','Choose opposite sexes with a shared Egg Group, or try Ditto. Both stay with you. Changing pairs resets the current 500 m.');
        const fields=[a,b].map((mon,i)=>{
          const field=el('select','');field.setAttribute('aria-label','Parent '+(i+1));
          field.append(new Option('Choose parent '+(i+1),''));
          for(const m of list)field.append(new Option(label(m)+' · '+sp[m.speciesId].eggGroups.join('/')+(m.heldItem?' · '+(P.Data.ITEMS[m.heldItem]?.name||m.heldItem):''),m.uid));
          field.value=mon?.uid||'';field.onchange=preview;return field;
        });
        const notes=el('p',''),parents=()=>fields.map(field=>list.find(m=>m.uid===field.value));
        const button=btn('Register pair',()=>{if(N.register(s,...parents()))save()});
        function preview(){
          const [x,y]=parents(),ids=N.options(x,y);
          button.disabled=!ids.length;
          notes.textContent=ids.length?ids.map(id=>sp[id].name+' · Egg Moves — '+(N.moves(x,y,id).map(k=>P.CombatData.MOVES[k].name).join(', ')||'none equipped')).join(' / '):
            x&&y?'These two aren’t compatible.':'Select two Pokémon to preview their Egg Moves.';
        }
        preview();
        el('p','Walk outdoors or finish a Trail & Hike. Collected Eggs hatch after four hours, five minutes sooner per 100 m walked.');
      }
      if(n.stage>=2){
        const m=n.first;el('h3','Family keepsake');
        el('p',sp[m.id].name+' · '+m.parents.map(x=>x.name).join(' & ')+' · '+m.place+' · '+m.date);
      }
      if(n.stage>=4)photo(n.portrait,el('a','Preparing photograph…')).catch(()=>el('p','Reopen the Nursery when both sprites are available.'));
      if(n.records.length){
        el('h3','Family records · '+n.hatches);
        for(const r of n.records)el('p',sp[r.id].name+' · '+r.date+' · '+r.parents.map(p=>p.name).join(' & ')+(r.moves.length?' · '+r.moves.map(m=>P.CombatData.MOVES[m].name).join(', '):''));
      }
    }
    function save(){P.Storage.save(s);render()}
    render();dlg.showModal();
  }
  P.NurseryUI={open};
})(window.PokeEco);
