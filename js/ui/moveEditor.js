// Pointer capture supports both touch and mouse. Buttons also support two-tap and keyboard swaps.
(function (P) {
  'use strict';
  P.editMoves = function (panel,mon,saveMove) {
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
    const title=el('strong','Available moves');
    panel.replaceChildren(bar,slots,title,library,detail);

    function update(text) {
      slots.replaceChildren();
      library.replaceChildren();
      for(let i=0;i<4;i++) {
        slots.append(active[i] ? tile(active[i],i) : el('span','—','empty-move'));
      }
      for (const id of Object.keys(mon.moveBook)) {
        if (CombatData.MOVES[id] && !active.some(m=>m.id===id)) library.append(tile({id,pp:mon.moveBook[id]}));
      }
      title.hidden=library.hidden=!library.childElementCount;
      undoButton.hidden=!undo;
      if (text) detail.textContent=text;
    }
    function swap(id,i) {
      const old=active[i]?.id;
      if (!old || old===id || !saveMove(id,i)) return;
      selected=null;
      undo={id:old,i};
      update(CombatData.MOVES[id].name+' is in slot '+(i+1)+'.');
    }
    undoButton.onclick=()=>{
      if (!undo || !saveMove(undo.id,undo.i)) return;
      selected=undo=null;
      update('Previous moves restored.');
    };
    function select(btn) {
      const id=btn.dataset.move;
      if (selected && selected!==id && btn.hasAttribute('data-slot')) return swap(selected,+btn.dataset.slot);
      const m=CombatData.MOVES[id];
      selected=selected===id ? null : id;
      for(const b of panel.querySelectorAll('[data-move]')) b.setAttribute('aria-pressed',String(b.dataset.move===selected));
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
      b.append(el('strong',m.name),stats);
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
        drag.target=slots.contains(target || null) ? target : null;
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
