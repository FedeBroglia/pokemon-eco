// Temporary notices share one lane. Durable decisions and rewards stay in PokéNav.
(function(P){
  P.createNoticeQueue=function({clock,show,blocked,now=Date.now}){
    const pending=new Map();
    let active=null,hide,timer;
    function close(){
      hide?.();
      active=hide=null;
    }
    function pump(){
      clock.clearTimeout(timer);
      const time=now();
      if(active){
        if(active.until<=time)close();
        else if(blocked(active)){
          active.duration=active.until-time;
          if(active.duration>500)pending.set(active.key,active);
          close();
        }
      }
      let next;
      for(const [key,item] of pending){
        if(item.expires<=time){pending.delete(key);continue}
        if((!next||item.priority>next.priority)&&!blocked(item))next=item;
      }
      if(next && active && next.priority>active.priority && active.priority<=1){
        // A short-lived place or track can resume if it is still relevant.
        active.duration=active.until-time;
        if(active.duration>1000)pending.set(active.key,active);
        close();
      }
      if(next&&!active){
        pending.delete(next.key);
        active=next;
        active.until=time+next.duration;
        hide=show(next,()=>{if(active===next){close();pump()}});
      }
      if(active||pending.size)timer=clock.setTimeout(pump,active?Math.min(250,active.until-time):250);
    }
    function send(item){
      const n={duration:3000,priority:2,...item,expires:now()+(item.ttl??16000)};
      if(active?.key===n.key){
        if(n.priority<active.priority)return;
        close();
      }
      if(!pending.has(n.key)||pending.get(n.key).priority<=n.priority)pending.set(n.key,n);
      if(pending.size>16){
        const lowest=Math.min(...Array.from(pending.values(),v=>v.priority));
        for(const [key,v] of pending)if(v.priority===lowest){pending.delete(key);break}
      }
      pump();
    }
    function cancel(key){
      pending.delete(key);
      if(active?.key===key)close();
      pump();
    }
    function reset(){clock.clearTimeout(timer);pending.clear();close()}
    return {send,cancel,pump,reset};
  };
})(window.PokeEco);
