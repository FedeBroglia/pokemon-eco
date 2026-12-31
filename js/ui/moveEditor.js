// Pointer capture supports both touch and mouse. Buttons also support two-tap and keyboard swaps.
(function (P) {
  'use strict';
  P.editMoves = function (panel,mon,state,canEdit) {
    const {CombatData}=P;
    const active = mon.moves;
    let selected=null,undo=null,drag=null;
    function el(tag,text,cls) {
      const node=document.createElement(tag);
      node.textContent=text;
      if (cls) node.className=cls;
      return node;
    }
    const detail=el('small','Drag or tap a move, then choose a slot.');
    detail.setAttribute('aria-live','polite');
    const bar=el('div','','moves-head');
    const undoButton=el('button','Undo');
    undoButton.type='button';
    bar.append(el('strong','Battle moves'),undoButton);
    const slots=el('div','','move-slots'), library=el('div','','move-slots bench');
    const title=el('div','','moves-head');
    const remove=el('button','Put away');
    remove.type='button';
    remove.dataset.slot='-1';
    remove.onclick=()=>swap(selected,-1);
    title.append(el('strong','Remembered moves'),remove);
    library.dataset.slot='-1';
    const machines=el('div','','tm-library');
    panel.replaceChildren(bar,slots,detail,title,library,machines);
    function refreshRemove(){
      remove.disabled=active.length<2||!active.some(m=>m.id===selected);
    }
    function update(text) {
      slots.replaceChildren();
      library.replaceChildren();
      for(let i=0;i<4;i++) {
        if(active[i])slots.append(tile(active[i],i));
        else{
          const empty=el('button','+ Add move','empty-move');
          empty.type='button';
          empty.dataset.slot=i;
          empty.onclick=()=>{
            if(selected)swap(selected,i);
            else detail.textContent='Select a remembered move or teach a TM first.';
          };
          slots.append(empty);
        }
      }
      for (const id of Object.keys(mon.moveBook)) {
        if (CombatData.MOVES[id] && !active.some(m=>m.id===id)) library.append(tile({id,pp:mon.moveBook[id]}));
      }
      if(!library.childElementCount)library.append(el('small','Drag a battle move here to put it away.'));
      refreshRemove();
      undoButton.hidden=!undo;
      if (text) detail.textContent=text;
      machines.replaceChildren(el('strong','Technical Machines'));
      const rank=t=>Object.hasOwn(mon.moveBook,t.move)?1:P.Training.canLearn(mon,t.id)?0:2;
      for(const tm of [...P.Training.machines].sort((a,b)=>rank(a)-rank(b))){
        if(!(state.bag[tm.id]>0))continue;
        const m=CombatData.MOVES[tm.move],known=Object.hasOwn(mon.moveBook,tm.move);
        const label=known?'Learned':P.Training.canLearn(mon,tm.id)?'Teach':'Incompatible';
        const btn=el('button',''),img=el('img','');
        img.src=tm.icon;img.alt='';
        btn.type='button';btn.dataset.tm=tm.id;btn.disabled=label!=='Teach';
        btn.append(img,el('span',tm.code+' · '+m.name),el('strong',label),el('small',m.description,'move-note'));
        btn.onclick=()=>{
          if(!canEdit()||!P.Training.teach(state,mon,tm.id))return;
          P.Storage.save(state);
          undo=selected=null;
          const full=!active.some(a=>a.id===tm.move);
          update(m.name+' learned.'+(full?' Choose a battle move to replace.':' Added to battle moves.'));
          if(full){
            selected=tm.move;
            library.querySelector('[data-move="'+selected+'"]').setAttribute('aria-pressed','true');
          }
          bar.scrollIntoView({block:'nearest'});
        };
        machines.append(btn);
      }
      if(machines.childElementCount===1)machines.append(el('small','Earn reusable TMs from Gym Leaders and sidequests.'));
    }
    function swap(id,i) {
      if (!id||!canEdit())return;
      const snapshot={moves:active.map(m=>({...m})),manual:mon.manualMoves};
      if(i===-1){
        if(!P.Combat.benchMove(mon,id)){
          if(active.length===1)detail.textContent='Keep at least one battle move.';
          return;
        }
      }else if(!P.Combat.swapMove(mon,id,i))return;
      P.Storage.save(state);
      selected=null;
      undo=snapshot;
      update(CombatData.MOVES[id].name+(i===-1?' put away.':' is in slot '+(active.findIndex(m=>m.id===id)+1)+'.'));
    }
    undoButton.onclick=()=>{
      if (!undo || !canEdit()) return;
      active.splice(0,active.length,...undo.moves);
      mon.manualMoves=undo.manual;
      P.Storage.save(state);
      selected=undo=null;
      update('Previous moves restored.');
    };
    function select(btn) {
      const id=btn.dataset.move;
      if (selected && selected!==id && btn.hasAttribute('data-slot')) return swap(selected,+btn.dataset.slot);
      const previous=active.findIndex(a=>a.id===selected);
      if(previous>=0&&!btn.hasAttribute('data-slot'))return swap(id,previous);
      const m=CombatData.MOVES[id];
      selected=selected===id ? null : id;
      for(const b of panel.querySelectorAll('[data-move]')) b.setAttribute('aria-pressed',String(b.dataset.move===selected));
      refreshRemove();
      detail.replaceChildren(m.name+' · ',P.TypeIcons.icon(m.type),' · '+(m.power ? 'Power '+m.power : 'Status')+' · Accuracy '+(m.acc ? m.acc+'%' : '—')+(selected ? ' · Choose a slot.' : ''));
    }
    function tile(slot,i) {
      const m=CombatData.MOVES[slot.id];
      const b=el('button','','move-tile');
      b.type='button';
      b.dataset.move=slot.id;
      if(i!==undefined) b.dataset.slot=i;
      b.setAttribute('aria-pressed','false');
      const stats=el('small','');
      stats.append(P.TypeIcons.icon(m.type),' · '+slot.pp+'/'+m.pp+' PP');
      b.append(el('strong',m.name),stats,el('small',m.description,'move-note'));
      b.onclick=e=>{ if (!e.detail || !b.suppressClick) select(b); };
      b.onpointerdown=e=>{
        if(!e.isPrimary || e.button!==0) return;
        b.suppressClick=false;
        drag={x:e.clientX,y:e.clientY};
        b.setPointerCapture(e.pointerId);
      };
      b.onpointermove=e=>{
        if(!drag || !b.hasPointerCapture(e.pointerId)) return;
        if(!drag.ghost && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7) return;
        if(!drag.ghost) {
          b.suppressClick=true;
          drag.ghost=el('div',m.name,'move-ghost');
          document.body.append(drag.ghost);
        }
        drag.ghost.style.transform='translate('+e.clientX+'px,'+e.clientY+'px) translate(-50%,-125%)';
        drag.target?.classList.remove('drop-move');
        const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]');
        drag.target=target&&panel.contains(target)&&(i!==undefined||target.dataset.slot!=='-1') ? target : null;
        drag.target?.classList.add('drop-move');
      };
      b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
        if (!drag) return;
        const {target,ghost}=drag;
        drag=null;
        ghost?.remove();
        target?.classList.remove('drop-move');
        if(e.type==='pointerup' && target) swap(slot.id,+target.dataset.slot);
      };
      return b;
    }
    update();
  };
})(window.PokeEco);
