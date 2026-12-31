// Battle-only modifiers. Volatile effects and copied abilities live on units,
// never on a player's saved species or the shared move catalog.
(function(P){
  'use strict';
  const name=m=>String(m?.ability||'').replace(/ \(Hidden\)$/,'');
  const raw=u=>u?.borrowedAbility||name(u?.mon)||u?.species?.abilities?.[0]?.name||'';
  function has(u,...names){
    if(!u)return false;
    const a=raw(u);
    return names.includes(a)&&(a==='Neutralizing Gas'||raw(u.opponent)!=='Neutralizing Gas'||!u.opponent.mon.hp);
  }
  const guard=(d,a,...names)=>!has(a,'Mold Breaker')&&has(d,...names);
  const typed=(u,...ts)=>u.species.types.some(t=>ts.includes(t));
  const hp=(u,n)=>Math.max(1,Math.floor(u.mon.maxHp/n));
  const hurt=(u,n)=>{if(!has(u,'Magic Guard'))u.mon.hp=Math.max(0,u.mon.hp-n)};
  const heal=(u,n)=>{if(u.mon.hp)u.mon.hp=Math.min(u.mon.maxHp,u.mon.hp+n)};
  function climate(u){
    if(has(u,'Cloud Nine','Air Lock')||has(u.opponent,'Air Lock','Cloud Nine'))return '';
    return u.field?.turns?u.field.weather:u.field?.ambient;
  }
  function change(u,k,n,a,logs){
    const enemy=a&&a!==u;
    if(enemy&&n<0&&(guard(u,a,'Clear Body','White Smoke')||k==='atk'&&guard(u,a,'Hyper Cutter')||k==='def'&&guard(u,a,'Big Pecks')||k==='acc'&&guard(u,a,'Keen Eye'))){
      logs.push(raw(u)+' prevented the drop!');return false;
    }
    if(guard(u,enemy?a:null,'Contrary'))n=-n;
    if(guard(u,enemy?a:null,'Simple'))n*=2;
    const old=u.stages[k]||0;
    const next=u.stages[k]=Math.max(-6,Math.min(6,old+n));
    const label={atk:'Attack',def:'Defense',spa:'Sp. Atk',spd:'Sp. Def',spe:'Speed',acc:'accuracy'}[k];
    logs.push(u.name+'’s '+label+(old===next?' stayed the same.':next>old?' rose!':' fell!'));
    if(enemy&&next<old){
      if(has(u,'Competitive'))change(u,'spa',2,null,logs);
      if(has(u,'Defiant'))change(u,'atk',2,null,logs);
    }
  }
  const immune={PSN:'Immunity',PAR:'Limber',SLP:'Insomnia',FRZ:'Magma Armor',BRN:'Water Veil'};
  function protectedStatus(u,s,a){
    return guard(u,a,immune[s])||s==='SLP'&&guard(u,a,'Vital Spirit')||climate(u)==='sun'&&guard(u,a,'Leaf Guard')||
      s==='BRN'&&typed(u,'Fire')||s==='PSN'&&typed(u,'Steel','Poison')||s==='FRZ'&&typed(u,'Ice')||s==='PAR'&&typed(u,'Electric');
  }
  function status(u,s,a,logs,reflected=false){
    if(u.mon.status||!u.mon.hp||protectedStatus(u,s,a))return false;
    u.mon.status=s;
    u.toxicTurn=0;
    if(s==='SLP')u.sleepTurns=1+Math.floor(Math.random()*2);
    logs.push(u.name+' '+({SLP:'fell asleep!',PSN:'was poisoned!',BRN:'was burned!',FRZ:'was frozen solid!',PAR:'was paralyzed!'})[s]);
    if(!reflected&&a&&has(u,'Synchronize')&&['PSN','BRN','PAR'].includes(s))status(a,s,u,logs,true);
    return true;
  }
  function enter(b,env={},only){
    const p=b.playerUnit,f=b.foeUnit,logs=[];
    if(p.item==='amulet_coin'&&p.mon.hp)b.amuletCoin=true;
    b.field??={ambient:({rain:'rain',storm:'rain',thunderstorm:'rain',snow:'snow',sandstorm:'sand',heatwave:'sun'})[env.weather]};
    for(const u of [p,f]){u.field=b.field;u.opponent=u===p?f:p;}
    for(const u of only?[only]:[p,f]){
      const d=u.opponent;
      if(!u.mon.hp)continue;
      if(has(u,'Trace')&&!['Trace','Imposter','Forecast','Neutralizing Gas','Wonder Guard'].includes(raw(d))){
        u.borrowedAbility=raw(d);logs.push(u.name+' copied '+raw(d)+'!');
      }
      const weather={Drizzle:'rain',Drought:'sun','Snow Warning':'snow','Sand Stream':'sand'}[raw(u)];
      if(weather&&has(u,raw(u))){Object.assign(b.field,{weather,turns:5});logs.push(raw(u)+' changed the weather for five turns!');}
      if(!d.mon.hp)continue;
      if(has(u,'Intimidate')&&!has(d,'Inner Focus','Oblivious','Own Tempo','Scrappy')){
        logs.push(u.name+' used Intimidate!');change(d,'atk',-1,u,logs);
        if(has(d,'Rattled'))change(d,'spe',1,null,logs);
      }
      if(has(u,'Download'))change(u,d.stats.def<d.stats.spd?'atk':'spa',1,null,logs);
      if(has(u,'Frisk')&&d.mon.heldItem)logs.push('Frisk spotted '+(P.Data.ITEMS[d.mon.heldItem]?.name||d.mon.heldItem)+'!');
      if(has(u,'Anticipation','Forewarn')){
        const moves=P.Combat.battleMoves(d).map(x=>P.CombatData.MOVES[x?.id]).filter(m=>m?.power).sort((a,b)=>b.power-a.power);
        if(has(u,'Forewarn')&&moves.length)logs.push('Forewarn spotted '+moves[0].name+'!');
        if(has(u,'Anticipation')&&moves.some(m=>P.Combat.attackEffect(m.type,u,d)>1))logs.push(u.name+' shuddered with anticipation!');
      }
    }
    return logs;
  }
  function leave(u){
    if(!u?.mon.hp)return;
    if(has(u,'Natural Cure'))u.mon.status=null;
    if(has(u,'Regenerator'))heal(u,hp(u,3));
  }
  function trapped(u,d){
    return !typed(u,'Ghost')&&(has(d,'Shadow Tag')&&!has(u,'Shadow Tag')||has(d,'Arena Trap')&&!typed(u,'Flying')&&!has(u,'Levitate')||has(d,'Magnet Pull')&&typed(u,'Steel'));
  }
  function speed(u){
    const w=climate(u);
    if(has(u,'Unburden')&&u.unburden||w==='rain'&&has(u,'Swift Swim')||w==='sun'&&has(u,'Chlorophyll')||w==='sand'&&has(u,'Sand Rush'))return 2;
    if(has(u,'Quick Feet')&&u.mon.status)return 1.5;
    return u.mon.status==='PAR' ? 0.5:1;
  }
  function priority(u,m){return (m.priority||0)+(m.cat==='status'&&has(u,'Prankster')?1:0)-(has(u,'Stall') ? 0.1:0);}
  function before(a,m,logs,fx={}){
    a.acted=true;
    if(a.flinch){a.flinch=false;if(!has(a,'Inner Focus')){if(has(a,'Steadfast'))change(a,'spe',1,null,logs);return 'flinched!';}}
    if(has(a,'Truant')&&(a.loaf=!a.loaf)===false)return 'is loafing around!';
    if(a.infatuated&&Math.random()<.5)return 'is immobilized by love!';
    if(a.confusion>0&&--a.confusion>0&&Math.random()<1/3){fx.stoppedBy='confusion';a.mon.hp=Math.max(0,a.mon.hp-hp(a,8));return 'hurt itself in confusion!';}
  }
  function move(a,m){
    if(!m.type)return m;
    if(m.id==='heavy_slam'&&a.opponent){
      const mass=u=>(u.species.weightHg||1)*(has(u,'Heavy Metal')?2:has(u,'Light Metal') ? 0.5:1);
      const ratio=mass(a)/mass(a.opponent);
      m={...m,power:ratio>=5?120:ratio>=4?100:ratio>=3?80:ratio>=2?60:40};
    }
    if(has(a,'Normalize'))return {...m,type:'Normal'};
    if(has(a,'Protean')&&!a.protean){a.species={...a.species,types:[m.type]};a.protean=true;}
    return m;
  }
  function accuracy(a,d,m){
    if(has(a,'No Guard')||guard(d,a,'No Guard'))return 100;
    const stage=a.stages.acc||0;
    let acc=(m.acc||100)*(stage>=0?(3+stage)/3:3/(3-stage));
    if(has(a,'Compound Eyes'))acc*=1.3;
    if(has(a,'Hustle')&&m.cat==='physical')acc*=.8;
    if(!has(a,'Keen Eye','Illuminate')&&(guard(d,a,'Sand Veil')&&climate(d)==='sand'||guard(d,a,'Snow Cloak')&&climate(d)==='snow'))acc*=.8;
    if(d.confusion>0&&guard(d,a,'Tangled Feet'))acc*=.5;
    if(m.cat==='status'&&guard(d,a,'Wonder Skin'))acc=Math.min(50,acc);
    return acc;
  }
  const immunities={Ground:['Levitate'],Fire:['Flash Fire'],Electric:['Volt Absorb','Lightning Rod'],Water:['Water Absorb','Dry Skin','Storm Drain'],Grass:['Sap Sipper']};
  function absorbs(d,a,t,logs){
    if(!t||!guard(d,a,...(immunities[t]||[])))return false;
    if(logs){
      logs.push(d.name+' used '+raw(d)+'!');
      if(has(d,'Lightning Rod','Storm Drain'))change(d,'spa',1,null,logs);
      if(has(d,'Sap Sipper'))change(d,'atk',1,null,logs);
      if(has(d,'Water Absorb','Dry Skin','Volt Absorb'))heal(d,hp(d,4));
      if(has(d,'Flash Fire'))d.flash=true;
    }
    return true;
  }
  const punch=m=>['bullet_punch','mach_punch','fire_punch','ice_punch','thunder_punch','focus_punch'].includes(m.id);
  const bonus=m=>m.statusChance||['rock_tomb','water_pulse','bite','headbutt','rock_slide','air_slash','confusion','psybeam','mud_slap'].includes(m.id);
  function damage(a,d,m,e){
    const t=m.type,w=climate(a),physical=m.cat==='physical';
    let k=1;
    if(t&&({metal_coat:'Steel',miracle_seed:'Grass',magnet:'Electric',charcoal:'Fire',mystic_water:'Water'})[a.item]===t)k*=1.2;
    if(!physical&&a.mon.speciesId===366&&a.item==='deep_sea_tooth')k*=2;
    if(!physical&&d.mon.speciesId===366&&d.item==='deep_sea_scale')k*=.5;
    if(physical){
      if(d.screen>0&&!has(a,'Infiltrator'))k*=.5;
      if(has(a,'Huge Power','Pure Power'))k*=2;
      if(has(a,'Hustle')||has(a,'Guts')&&a.mon.status||has(a,'Toxic Boost')&&a.mon.status==='PSN')k*=1.5;
      if(guard(d,a,'Marvel Scale')&&d.mon.status)k/=1.5;
    }else if(has(a,'Solar Power')&&w==='sun')k*=1.5;
    if(t==='Fire'||t==='Water'){
      if(w==='rain'||w==='sun')k*=((t==='Fire')===(w==='sun'))?1.5:.5;
      if(t==='Fire'&&a.flash&&has(a,'Flash Fire'))k*=1.5;
      if(t==='Fire'&&guard(d,a,'Dry Skin'))k*=1.25;
    }
    if(!t)return k;
    if(w==='sand'&&has(a,'Sand Force')&&['Steel','Rock','Ground'].includes(t))k*=1.3;
    if(has(a,'Rivalry')&&['♂','♀','Male','Female'].includes(a.mon.gender)&&['♂','♀','Male','Female'].includes(d.mon.gender))k*=a.mon.gender===d.mon.gender?1.25:.75;
    if(has(a,'Technician')&&m.power<=60)k*=1.5;
    if(has(a,'Normalize')||has(a,'Reckless')&&m.id==='take_down'||has(a,'Iron Fist')&&punch(m))k*=1.2;
    if(has(a,'Analytic')&&d.acted||has(a,'Sheer Force')&&bonus(m))k*=1.3;
    if(has(a,'Tinted Lens')&&e<1)k*=2;
    if(a.mon.hp<=a.mon.maxHp/3&&has(a,({Water:'Torrent',Fire:'Blaze',Grass:'Overgrow',Bug:'Swarm'})[t]))k*=1.5;
    if(e>1&&guard(d,a,'Filter','Solid Rock'))k*=.75;
    if(guard(d,a,'Multiscale')&&d.mon.hp===d.mon.maxHp)k*=.5;
    if(guard(d,a,'Thick Fat')&&['Ice','Fire'].includes(t))k*=.5;
    return k;
  }
  function after(a,d,m,lost,crit,logs){
    if(!lost)return;
    if(a.item==='shell_bell'&&a.mon.hp&&a.mon.hp<a.mon.maxHp){
      heal(a,Math.max(1,Math.floor(lost/8)));logs.push('Shell Bell restored some HP!');
    }
    if(m.id==='take_down'&&!has(a,'Rock Head'))hurt(a,Math.max(1,Math.floor(lost/4)));
    const contact=m.cat==='physical'&&!['rock_tomb','rock_throw','rock_slide','earthquake','razor_leaf','poison_sting','pin_missile'].includes(m.id);
    if(contact&&a.mon.hp){
      if(has(d,'Rough Skin'))hurt(a,hp(a,8));
      if(!d.mon.hp&&has(d,'Aftermath')&&!has(a,'Damp'))hurt(a,hp(a,4));
      if(has(d,'Effect Spore','Static','Poison Point','Flame Body','Cute Charm')&&Math.random()<.3){
        if(has(d,'Cute Charm')){
          if(['♀','♂','Female','Male'].includes(a.mon.gender)&&['♀','♂','Female','Male'].includes(d.mon.gender)&&a.mon.gender!==d.mon.gender&&!has(a,'Oblivious'))a.infatuated=true;
        }else if(!has(d,'Effect Spore')||!typed(a,'Grass')&&!has(a,'Overcoat')){
          status(a,({Static:'PAR','Poison Point':'PSN','Flame Body':'BRN'})[raw(d)]||['PAR','PSN','SLP'][Math.floor(Math.random()*3)],d,logs);
        }
      }
      if(has(a,'Poison Touch')&&Math.random()<.3)status(d,'PSN',a,logs);
      if(has(d,'Pickpocket')&&!has(a,'Sticky Hold')&&a.item&&!d.item&&d.mon.hp){
        d.item=a.item;a.item=null;a.unburden=true;logs.push(d.name+' borrowed the held item!');
      }
    }
    if(!d.mon.hp){
      if(has(a,'Moxie')&&a.mon.hp)change(a,'atk',1,null,logs);
      return;
    }
    if(has(d,'Cursed Body')&&m.id!=='struggle'&&Math.random()<.3){a.disabled=m.id;a.disableTurns=5;logs.push(m.name+' was disabled!');}
    if(has(d,'Weak Armor')&&m.cat==='physical'){change(d,'def',-1,null,logs);change(d,'spe',2,null,logs);}
    if(has(d,'Anger Point')&&crit)change(d,'atk',12,null,logs);
    if(has(d,'Justified')&&m.type==='Dark')change(d,'atk',1,null,logs);
    if(has(d,'Rattled')&&['Bug','Dark','Ghost'].includes(m.type))change(d,'spe',1,null,logs);
    if(has(d,'Color Change')&&m.type&&!typed(d,m.type)){d.species={...d.species,types:[m.type]};logs.push(d.name+' became '+m.type+' type!');}
    if(has(a,'Sheer Force')&&bonus(m)||guard(d,a,'Shield Dust'))return;
    const chance=n=>Math.random()<n*(has(a,'Serene Grace')?2:1);
    if(m.statusChance&&chance(m.statusChance/100))status(d,m.status,a,logs);
    if(['confusion','psybeam','water_pulse'].includes(m.id)&&!guard(d,a,'Own Tempo')&&chance(m.id==='water_pulse'?.2:.1)){d.confusion=3;logs.push(d.name+' became confused!');}
    if(!d.acted&&(['headbutt','bite','air_slash','rock_slide'].includes(m.id)?chance(.3):(has(a,'Stench')||a.item==='kings_rock')&&chance(.1)))d.flinch=true;
    if(m.id==='rock_tomb')change(d,'spe',-1,a,logs);
    if(m.id==='mud_slap')change(d,'acc',-1,a,logs);
  }
  function end(u){
    const logs=[],m=u.mon,w=climate(u);
    if(m.hp>0){
      if(m.status&&(has(u,'Shed Skin')&&Math.random()<1/3||has(u,'Hydration')&&w==='rain'||protectedStatus(u,m.status))){
        m.status=null;logs.push(u.name+' recovered!');
      }
      if(w==='rain'&&has(u,'Rain Dish','Dry Skin')||w==='snow'&&has(u,'Ice Body'))heal(u,hp(u,has(u,'Dry Skin')?8:16));
      if(w==='sun'&&has(u,'Dry Skin','Solar Power'))hurt(u,hp(u,8));
      if(w==='sand'&&!typed(u,'Steel','Rock','Ground')&&!has(u,'Sand Rush','Sand Veil','Sand Force','Overcoat'))hurt(u,hp(u,16));
      if(has(u,'Speed Boost'))change(u,'spe',1,null,logs);
      if(has(u,'Moody')){
        const keys=['atk','def','spa','spd','spe'],i=Math.floor(Math.random()*5);
        change(u,keys.splice(i,1)[0],2,null,logs);change(u,keys[Math.floor(Math.random()*4)],-1,null,logs);
      }
      if(!u.item&&u.usedBerry&&has(u,'Harvest')&&(w==='sun'||Math.random()<.5))u.item=u.usedBerry;
      if(u.item==='leftovers'&&m.hp<m.maxHp){
        heal(u,hp(u,16));logs.push(u.name+' recovered with Leftovers!');
      }
      if(!has(u.opponent,'Unnerve')&&m.hp>0){
        const low=m.hp<=m.maxHp*(has(u,'Gluttony')?.65:.5);
        const cure=u.item==='lum_berry'&&(m.status||u.confusion>0);
        if(cure||(low&&['golden_berry','oran_berry'].includes(u.item))){
          u.usedBerry=u.item;
          if(cure){m.status=null;u.confusion=u.sleepTurns=u.toxicTurn=0;}
          else heal(u,u.item==='oran_berry'?10:hp(u,4));
          logs.push(u.name+' ate a '+P.Data.ITEMS[u.item].name+'!');
          if(m.heldItem===u.item)m.heldItem=null;
          u.item=null;u.unburden=true;
        }
      }
    }
    if(u.disableTurns>0&&!--u.disableTurns)delete u.disabled;
    if(u.screen>0)u.screen--;
    u.acted=false;u.flinch=false;
    return logs;
  }
  function findAfterBattle(u,save,roll=Math.random()){
    if(!u.mon.hp||u.item||u.mon.heldItem||!save.bag)return '';
    const item=has(u,'Pickup')&&roll<.1?'potion':has(u,'Honey Gather')&&roll<.05?'honey_lure':null;
    if(!item)return '';
    save.bag[item]=(save.bag[item]||0)+1;
    return u.name+' found a '+P.Data.ITEMS[item].name+'!';
  }
  P.Abilities={findAfterBattle,name,raw,has,guard,change,protectedStatus,status,enter,leave,trapped,speed,priority,before,move,accuracy,absorbs,damage,after,end,climate};
})(window.PokeEco);
