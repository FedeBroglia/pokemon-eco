// Priority overflow queue. Each visible row owns its own clock and dismissal.
(function(P){
  P.createNoticeQueue=function({clock,show,blocked,now=Date.now,capacity=3}){
    const pending=new Map(),visible=new Map();
    let timer;
    function close(n){
      if(visible.get(n.key)!==n)return;
      visible.delete(n.key);
      n.hide?.();
    }
    function pause(n,time,interrupted=false){
      n.duration=Math.max(0,n.until-time);
      if(interrupted){
        n.duration=Math.max(n.duration,3000);
        n.resume=true;n.hold=true;
      }
      if(n.duration>500)pending.set(n.key,n);
      close(n);
    }
    function pump(){
      clock.clearTimeout(timer);
      const time=now();
      for(const n of visible.values()){
        if(blocked(n))pause(n,time,true);
        else if(n.until<=time)close(n);
      }
      for(const [k,n] of pending){
        if(n.hold){
          if(blocked(n)){n.waiting=true;continue;}
          if(n.waiting){n.waiting=false;n.expires=time+n.ttl;}
        }
        if(n.expires<=time)pending.delete(k);
      }
      const candidates=[...pending.values()].filter(n=>!blocked(n)).sort((a,b)=>b.priority-a.priority);
      for(const n of candidates){
        if(visible.size>=capacity){
          const ambient=[...visible.values()].sort((a,b)=>a.priority-b.priority)[0];
          if(ambient.priority>1||ambient.priority>=n.priority)break;
          pause(ambient,time);
        }
        pending.delete(n.key);
        n.until=time+n.duration;
        // Messages delivered together should leave one at a time.
        for(const row of [...visible.values()].sort((a,b)=>a.until-b.until)){
          if(Math.abs(n.until-row.until)<400)n.until=row.until+400;
        }
        visible.set(n.key,n);
        n.hide=show(n,()=>{if(visible.get(n.key)===n){close(n);pump()}});
      }
      if(visible.size||pending.size)timer=clock.setTimeout(pump,Math.min(250,...[...visible.values()].map(v=>v.until-time)));
    }
    function send(item){
      const n={duration:3000,priority:2,ttl:16000,...item,expires:now()+(item.ttl??16000)};
      const old=visible.get(n.key)||pending.get(n.key);
      if(old&&old.priority>n.priority)return;
      if(old)close(old);
      pending.set(n.key,n);
      if(pending.size>16){
        const lowest=Math.min(...Array.from(pending.values(),v=>v.priority));
        for(const [key,v] of pending)if(v.priority===lowest){pending.delete(key);break}
      }
      pump();
    }
    function cancel(key){
      pending.delete(key);
      if(visible.has(key))close(visible.get(key));
      pump();
    }
    function clearGoals(mission){
      for(const n of [...pending.values(),...visible.values()]){
        if(n.mission===mission&&n.key.startsWith('goal:')){
          pending.delete(n.key);close(n);
        }
      }
    }
    function reset(){clock.clearTimeout(timer);pending.clear();for(const n of visible.values())close(n)}
    return {send,cancel,pump,reset,clearGoals};
  };
})(window.PokeEco);
