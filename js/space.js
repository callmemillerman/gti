// One flight per lobby. The host simulates the lander and surface movement.
// Clients send key states and actions, never their own seats or scores.
window.GTA=window.GTA||{};
GTA.Space=(()=>{
  const pad={x:-5750,y:2.5,z:4880};
  const worlds=[
    ['Earth',0x1358a3,0x50a16f,0xb0dfff,22,'Home'],
    ['Moon',0x686d7b,0xd0cfd3,0x07081a,3.8,'Moonstone'],
    ['Mars',0x922d16,0xffae61,0xd58761,7,'Iron rose'],
    ['Venus',0xb0560b,0xffe886,0xe1a641,17,'Sulfur'],
    ['Jupiter',0x963e25,0xffe1ac,0xffac73,25,'Storm glass'],
    ['Europa',0x286489,0xbaf6ff,0x102244,4.5,'Blue ice'],
    ['Boogerland',0x318223,0xc7ff26,0x8154af,9,'Glow goo']
  ].map(([name,base,light,sky,g,ore],id)=>({name,base,light,sky,g,ore,id}));
  // Vehicle, weapon, local predator, speed, shot interval, damage, paint.
  const kits=[null,
    ['Lunar buggy','Pulse rifle','Crater mites',32,.25,1,0x72deff],
    ['Dust tank','Siege cannon','Rust ogres',24,1,5,0xff6325],
    ['Solar skiff','Heat ray','Acid wasps',41,.15,1,0xffcc34],
    ['Storm jet','Chain lightning','Thunder eyes',52,.8,2,0xcd87ff],
    ['Ice sled','Freeze gun','Frost wolves',46,.4,2,0x37fff2],
    ['Slime cart','Goo bomb','Snot blobs',36,.6,3,0x91ff30]
  ].map(k=>k&&Object.fromEntries(['ride','gun','mob','speed','delay','damage','color'].map((key,i)=>[key,k[i]])));
  const clamp=(a,l,h)=>Math.max(l,Math.min(h,a));
  const radius=q=>Math.hypot(q.x,q.z);
  const uid=()=>GTA.Coop.getStatus().peerId||'solo';
  const start=()=>({phase:'pad',crew:[],t:0,body:0,dest:1,sites:{},ship:{x:0,y:0,z:0}});
  let s=start(),view,player,keys,hud,was=false,previous='',yaw=0,pitch=.28,net=0,inputTime=0,dirty=false;
  const inputs=new Map();
  // Gold vent rings around the survey zone provide gravity-scaled super jumps.
  const vents=[{x:0,z:-26},{x:-46,z:0},{x:42,z:42},{x:0,z:65}];
  const atVent=a=>vents.some(v=>Math.hypot(v.x-a.x,v.z-a.z)<3);
  let pending=0;
  const mine=()=>{if(s.crew.length){const id=uid();return s.crew.find(c=>c.id===id);}};
  const pilot=()=>s.crew[0];
  const zero={x:0,z:0,yaw:0,burn:false};
  const near=p=>p&&Math.hypot(p.x-pad.x,p.z-pad.z)<13&&Math.abs(p.y-pad.y)<5;
  function terrain(id,x,z){
    const r=Math.hypot(x,z);
    if(!id||id===4||r<14)return 0;
    const h=2.4*Math.sin(.1*x+id)*Math.cos(.08*z)+3*Math.sin(.065*z+.04*x)+
      .65*Math.cos(.21*x-.18*z);
    const crater=id===1?2*Math.cos(Math.hypot(x-32,z+20)*.34):0;
    const ridge=Math.max(0,1-Math.abs(r-159)/44);
    const peaks=ridge*(15+10*Math.cos(x*.071+id)*Math.sin(z*.086)+5*Math.cos(.22*x+.14*z));
    return peaks+clamp((r-14)/15,0,1)*(h*(id===5?.32:id===6?.7:1)+crater);
  }
  function site(id){
    const nodes=[];
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4+id*.36,r=22+i*7;
      nodes.push({x:r*Math.sin(a),z:-r*Math.cos(a)});
    }
    return {nodes,used:0,online:false};
  }
  const count=b=>b.toString(2).split('1').length-1;
  function phase(name){s.phase=name;s.t=0;inputs.clear();dirty=true;}
  function reset(){
    s=start();inputs.clear();net=inputTime=pending=0;dirty=false;
    if(was)restore();
  }
  function remove(id){
    if(GTA.Coop.joined)return;
    const i=s.crew.findIndex(c=>c.id===id);
    if(i<0)return;
    s.crew.splice(i,1);inputs.delete(id);
    if(!s.crew.length)s=start();
    else if(!i && s.phase==='descent')s.ship.auto=true;
    dirty=true;
  }
  function restore(){
    if(player){
      Object.assign(player,{x:pad.x,y:pad.y+.2,z:pad.z+12,vx:0,vy:0,vz:0,grounded:true});
      player.rig.root.visible=true;
      GTA.Game?.resetFlightCamera?.();
    }
    for(const k in keys)keys[k]=false;
    was=false;previous='';hud.hidden=true;
    document.body.classList.remove('in-flight');
    GTA.Audio.updateEngine(false,0,'jet',0);
  }
  function init(scene,p,k){
    player=p;keys=k;hud=document.getElementById('flight-hud');
    view=GTA.SpaceView.create(scene,{pad,worlds,terrain,vents,kits});
  }
  function act(id,name,p,op){
    const a=s.crew.find(c=>c.id===id);
    if(!a){
      if(op!=='board'||s.phase!=='pad'||!near(p)||p.dead||p.veh||p.vehicle||p.room)return;
      s.crew.push({id,name,out:false,x:0,y:0,z:0,vy:0,yaw:0,points:0});
      dirty=true;return;
    }
    if(op==='leave'){remove(id);return;}
    if(op==='door'&&s.phase==='pad'){remove(id);return;}
    if(s.phase==='surface'){
      const ground=s.sites[s.body];
      if(a.out&&op==='ride')a.ride=!a.ride;
      if(op==='door'){
        a.ride=false;
        if(a.out && (radius(a)>11||a.y>1))return;
        a.out=!a.out;
        a.x=0;a.z=8;a.y=a.vy=a.dx=a.dz=a.speed=0;
      }
      if(a.out&&op==='jump'&&a.y<.05)a.vy=s.body===6?11:7.8;
      if(a.out&&op==='use'){
        if(atVent(a)&&a.y<1){
          a.vy=Math.sqrt(50*worlds[s.body].g);dirty=true;return;
        }
        const i=ground.nodes.findIndex((q,i)=>!(ground.used&(1<<i))&&Math.hypot(a.x-q.x,a.z-q.z)<4);
        if(i>=0){ground.used|=1<<i;a.points++;}
        else if(!ground.online&&count(ground.used)>=5&&Math.hypot(a.x-12,a.z)<4){
          ground.online=true;
          for(const c of s.crew)c.points+=5;
        }
      }
    }
    if(a!==pilot()){dirty=true;return;}
    if(op==='launch'&&(s.phase==='pad'||s.phase==='surface'&&!s.crew.some(c=>c.out))){
      s.dest=(s.body+1)%worlds.length;
      delete s.mobs;delete s.meteor;phase('launch');
    }else if(s.phase==='orbit'){
      if(op==='next'||op==='prev'){
        const n=worlds.length;
        s.dest=(s.dest+n+(op==='next'?1:-1))%n;
      }
      if(op==='fly'){
        if(Math.random()<.05){
          s.passport={code:Array.from({length:4},()=>Math.random()<.5?'prev':'next'),index:0};
          phase('inspection');
        }else phase('transfer');
      }
    }else if(s.phase==='inspection'){
      const pass=s.passport;
      if(op==='prev'||op==='next')pass.index=op===pass.code[pass.index]?pass.index+1:0;
      if(op==='fly'&&pass.index===pass.code.length){delete s.passport;phase('transfer');}
    }else if(s.phase==='descent'&&op==='auto')s.ship.auto=!s.ship.auto;
    dirty=true;
  }
  function request(op){
    if(GTA.Coop.joined)GTA.Coop.flightSend({op});
    else act(uid(),GTA.Coop.getDisplayName(),player,op);
  }
  function receive(msg,sender){
    if(GTA.Coop.hosting&&sender){
      if(msg.op==='input'){
        if(!s.crew.some(a=>a.id===sender.id))return;
        const {x,z,yaw,burn}=msg;
        if([x,z,yaw].every(Number.isFinite))inputs.set(sender.id,{
          x:clamp(x,-1,1),z:clamp(z,-1,1),yaw:clamp(yaw,-Math.PI,Math.PI),fire:!!msg.fire,burn:!!burn,
          unlimitedSpeed:msg.unlimitedSpeed===true,age:0
        });
      }else act(sender.id,sender.name,sender.state,msg.op);
    }else if(GTA.Coop.joined&&!sender&&msg.state){
      s=msg.state;
    }
  }
  function key(e,stars,busy){
    if(!mine()){
      if(player.dead||busy||player.vehicle||GTA.Interiors.isActive()||GTA.Boarding.active()||
         GTA.Story.isActive()||GTA.Festival.active)return false;
      if(e.code==='KeyK'){
        if(!e.repeat){
          if(e.shiftKey&&!stars&&player.grounded){
            Object.assign(player,{x:pad.x,y:pad.y+.1,z:pad.z+10,vx:0,vy:0,vz:0});
            GTA.Game.resetFlightCamera();
          }else GTA.HUD.setWaypoint(pad.x,pad.z,player,'Westport • Rocket');
        }
        return true;
      }
      if(e.code!=='KeyF'||!near(player))return false;
      if(!e.repeat){
        if(stars)GTA.HUD.showToast('Clear your wanted level before boarding');
        else if(s.phase!=='pad')GTA.HUD.showToast('Rocket already in flight');
        else {
          request('board');
          if(GTA.Coop.joined)pending=1.5;
        }
      }
      return true;
    }
    if(e.code==='KeyY'){
      if(!e.repeat)GTA.Mods?.toggle(e.code);
      e.preventDefault();
      return true;
    }
    keys[e.code]=true;
    if(!e.repeat){
      const op={KeyV:'ride',KeyF:'door',KeyE:'use',Space:s.phase==='surface'&&mine().out?'jump':'launch',
        ArrowLeft:'prev',ArrowRight:'next',Enter:'fly',KeyL:'auto',Backspace:'leave'}[e.code];
      if(op)request(op);
    }
    e.preventDefault();return true;
  }
  function alien(i){
    const angle=i*Math.PI/3+s.t*.23,r=37+6*i;
    return {x:r*Math.sin(angle),z:r*Math.cos(angle),hp:4,freeze:0};
  }
  function hitSuit(a){
    if(a.shield>0||radius(a)<=11)return;
    a.shield=2;a.vy=9;
    if(--a.hp<=0){
      Object.assign(a,{x:0,z:8,y:0,vy:0,hp:4,ride:false,shield:5,dx:0,dz:0});
    }
  }
  function battle(dt){
    const crew=s.crew.filter(a=>a.out),kit=kits[s.body];
    const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
    const mobs=s.mobs;
    for(const a of crew){
      a.shield-=dt;a.cool-=dt;
      if(a.beam&&(a.beam.life-=dt)<=0)delete a.beam;
      if(!inputs.get(a.id)?.fire||a.cool>0)continue;
      const target=mobs.filter(m=>m.hp>0&&dist(m,a)<60).sort((u,v)=>dist(a,u)-dist(a,v))[0];
      if(!target)continue;
      a.cool=kit.delay;
      a.beam={x:target.x,z:target.z,life:.16};
      const splash=s.body===4?22:s.body===6?12:s.body===2?7:0;
      for(const m of mobs){
        if(m.hp<=0||dist(target,m)>splash)continue;
        if(s.body===5)m.freeze=2;
        m.hp-=kit.damage;
        if(m.hp<=0){m.respawn=6;a.points++;a.kills++;}
      }
    }
    mobs.forEach((m,i)=>{
      if(m.hp<=0){if((m.respawn-=dt)<=0)mobs[i]=alien(i);return;}
      if((m.freeze-=dt)>0||!crew.length)return;
      const a=crew.reduce((u,v)=>dist(m,u)<dist(m,v)?u:v);
      const d=dist(m,a);
      m.yaw=Math.atan2(a.x-m.x,a.z-m.z);
      m.strike=Math.max(0,(m.strike||0)-dt);
      if(d<2.5&&!m.strike)m.strike=1.3;
      const step=Math.min(1,(3+s.body*.55)*dt/Math.max(.01,d),Math.max(0,1-1.65/Math.max(.01,d)));
      m.x+=(a.x-m.x)*step;m.z+=(a.z-m.z)*step;
      if(d<2.5&&m.strike<1&&m.strike>.88&&a.y<2)hitSuit(a);
    });
    if(!s.meteor&&crew.length&&s.t>5){
      const exposed=crew.filter(a=>radius(a)>11);
      if(!exposed.length)return;
      const a=exposed[Math.floor(s.t)%exposed.length];
      s.meteor={x:a.x,z:a.z,time:3};
    }
    const rock=s.meteor;
    if(rock){
      const before=rock.time;
      rock.time-=dt;
      if(before>0&&rock.time<=0){
        for(const a of crew)if(dist(a,rock)<8&&a.y<4)hitSuit(a);
        for(const m of mobs)if(dist(m,rock)<8&&m.hp>0){m.hp=0;m.respawn=6;}
      }
      if(rock.time< -5)s.meteor=null;
    }
  }
  function advance(dt){
    s.t+=dt;
    for(const [id,input] of inputs)if((input.age+=dt)>.5)inputs.delete(id);
    if(s.phase==='launch'&&s.t>=9)phase('orbit');
    else if(s.phase==='transfer'&&s.t>=4){
      s.body=s.dest;
      if(s.body&&!s.sites[s.body])s.sites[s.body]=site(s.body);
      s.ship={x:10,z:-7,y:78,vx:0,vz:0,vy:-4,auto:false};
      phase('descent');
    }else if(s.phase==='descent'){
      const q=s.ship,u=inputs.get(pilot().id)||zero;
      const boost=!q.auto&&u.unlimitedSpeed ? GTA.Mods?.config('unlimited-speed')?.acceleration || 0 : 0;
      const target=-clamp(q.y*.32,2.2,10);
      q.burn=q.auto?q.vy<target:u.burn;
      q.vy=clamp(q.vy+dt*(q.burn?5*(boost||1):-2.2),-26,boost?Infinity:4);
      q.y=Math.min(90,q.y+dt*q.vy);
      if(boost&&q.y===90&&q.vy>0)q.vy=0;
      for(const k of ['x','z']){
        const vel='v'+k;
        // Center each released axis independently, even during manual descent.
        if(boost&&u[k])q[vel]+=u[k]*28*boost*dt;
        else{
          const aim=q.auto||!u[k]?clamp(-q[k]*1.15,-9,9):u[k]*7;
          q[vel]+=(aim-q[vel])*Math.min(1,dt*4);
        }
        q[k]=clamp(q[k]+q[vel]*dt,-32,32);
        if(boost&&Math.abs(q[k])===32&&q[k]*q[vel]>0)q[vel]=0;
      }
      if(q.y<=terrain(s.body,q.x,q.z)){
        q.y=terrain(s.body,q.x,q.z);
        if(radius(q)>8||q.vy<-6||Math.hypot(q.vx,q.vz)>4)phase('crash');
        else{
          q.x=q.y=q.z=0;
          if(!s.body)phase('home');
          else{
            phase('surface');
            s.mobs=Array.from({length:6},(_,i)=>alien(i));
            s.meteor=null;
            s.crew.forEach((a,i)=>Object.assign(a,{out:true,ride:false,shield:4,hp:4,kills:0,cool:0,beam:null,x:Math.sin(i*2.4)*8,z:Math.cos(i*2.4)*8,y:0,vy:0,dx:0,dz:0,speed:0}));
          }
        }
      }
    }else if(s.phase==='surface'){
      for(const a of s.crew){
        if(!a.out)continue;
        const u=inputs.get(a.id)||zero;
        const sin=Math.sin(u.yaw),cos=Math.cos(u.yaw);
        const dx=u.x*cos+u.z*sin,dz=-u.x*sin+u.z*cos;
        const boost=a.ride&&u.unlimitedSpeed ? GTA.Mods?.config('unlimited-speed')?.acceleration || 0 : 0;
        const speed=(a.ride?kits[s.body].speed:12)/Math.max(1,Math.hypot(dx,dz));
        const grip=1-Math.exp(-dt*(s.body===5?3:a.ride?6:16));
        const oldX=a.x,oldZ=a.z;
        if(boost&&(dx||dz)){
          a.dx+=dx*speed*boost*grip;
          a.dz+=dz*speed*boost*grip;
        }else{
          a.dx+=(dx*speed-a.dx)*grip;
          a.dz+=(dz*speed-a.dz)*grip;
        }
        a.x+=a.dx*dt;a.z+=a.dz*dt;
        const r=radius(a);
        if(r>115||r<3.7){
          if(boost&&r>115){
            const outward=(a.dx*a.x+a.dz*a.z)/(r*r);
            if(outward>0){a.dx-=outward*a.x;a.dz-=outward*a.z;}
          }
          const scale=clamp(r,3.7,115)/(r||1);a.x*=scale;a.z*=scale;
        }
        a.speed=Math.hypot(a.x-oldX,a.z-oldZ)/Math.max(.001,dt);
        if(a.speed>.15){
          const delta=Math.atan2(a.dx,a.dz)-a.yaw;
          a.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*15));
        }
        a.vy-=worlds[s.body].g*dt;
        a.y+=a.vy*dt;
        if(a.y<=0){
          a.vy=a.y=0;
          if(s.body===6&&r>15)a.vy=6;
        }
      }
      battle(dt);
    }else if((s.phase==='home'||s.phase==='crash')&&s.t>4){
      s=start();dirty=true;
    }
  }
  function controller(){
    try{return window.navigator?.getGamepads?.()?.[0];}
    catch{return null;} // Embedded browsers can disallow gamepad access.
  }
  function update(dt){
    const a=mine();
    if(a){
      pending=0;
      if(!was){
        player.rig.root.visible=false;
        document.body.classList.add('in-flight');
        hud.hidden=false;was=true;
        for(const k in keys)keys[k]=false;
      }
      const pad=a.out&&!GTA.Coop.typing?controller():null;
      const axis=i=>Math.abs(pad?.axes[i])>.14?pad.axes[i]:0;
      yaw-=dt*axis(2)*3;
      pitch=clamp(pitch+dt*(axis(3)*2+Number(!!keys.ArrowDown)-Number(!!keys.ArrowUp)),-.12,1.1);
      yaw+=dt*2.4*((+!!keys.ArrowLeft)-(+!!keys.ArrowRight));
      yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
      const input={x:axis(0)||Number(!!keys.KeyD)-Number(!!keys.KeyA),z:axis(1)||Number(!!keys.KeyS)-Number(!!keys.KeyW),yaw,
        fire:!!keys.KeyQ,burn:!!keys.Space,unlimitedSpeed:!!GTA.Mods?.config('unlimited-speed').enabled,age:0};
      if(GTA.Coop.joined){
        inputTime-=dt;
        if(inputTime<=0){GTA.Coop.flightSend({op:'input',...input});inputTime=.05;}
      }else inputs.set(a.id,input);
    }
    if(pending>0&&(pending-=dt)<=0)GTA.HUD.showToast('Boarding not confirmed • Move near the rocket and press F again');
    if(!GTA.Coop.joined){
      if(s.crew.length)advance(dt);
      net-=dt;
      if(GTA.Coop.hosting&&(dirty||net<=0&&s.crew.length)){
        GTA.Coop.flightSend({state:s});net=.08;dirty=false;
      }
    }
    const current=mine();
    view.ground(s);
    if(!current){if(was)restore();return false;}
    if(previous!==s.phase){
      if(s.phase==='surface'){yaw=0;pitch=.28;}
      if(s.phase==='crash')GTA.Audio.playExplosion();
      if(s.phase==='home'){
        const bonus=1000+current.points*300;
        player.cash+=bonus;
        GTA.HUD.showToast('Safe landing • +$'+bonus);
      }
      previous=s.phase;
    }
    GTA.Audio.updateSiren(false,0);
    GTA.Audio.updateEngine(s.phase==='launch'&&s.t>2||s.phase==='transfer'||s.phase==='descent'&&s.ship.burn,.85,'jet',0);
    const label=status(current);
    if(hud.textContent!==label)hud.textContent=label;
    return true;
  }
  function status(a){
    const leader=pilot(),control=a===leader;
    const role=control?'PILOT':'Pilot • '+leader.name;
    const header=role+'    /    '+s.crew.length+' crew';
    const body=worlds[s.body];
    if(s.phase==='pad')return 'WESTPORT    /    '+header+'\n'+(control?'Space  Launch':'Waiting for launch')+'    F  Exit';
    if(s.phase==='launch')return s.t<2?'IGNITION    '+Math.ceil(2-s.t):'ASCENT    /    '+body.name;
    if(s.phase==='orbit')return header+'\n‹    '+worlds[s.dest].name.toUpperCase()+'    ›\n'+(control?'← →  Select destination    Enter  Fly':'Pilot selecting destination');
    if(s.phase==='inspection'){
      const {code,index}=s.passport;
      const seal=code.map((v,i)=>i<index?'✓':v==='prev'?'←':'→').join('   ');
      return 'INTERGALACTIC POLICE   /   SPACE PASSPORT\n'+seal+'\n'+
        (control?index===4?'Enter  Hand over passport':'Copy the arrows in order to unlock your passport • Wrong key resets seal':'Waiting for '+leader.name+' to present the passport');
    }
    if(s.phase==='transfer')return 'IN TRANSIT    /    '+worlds[s.dest].name;
    if(s.phase==='descent'){
      const q=s.ship;
      const dir=(v,lo,hi)=>Math.abs(v)<1?'':(v>0?lo:hi)+Math.abs(v).toFixed(0)+'m ';
      return body.name+'   /   '+(q.auto?'AUTOPILOT':role)+'   /   '+q.y.toFixed(0)+' m   •   '+(-q.vy).toFixed(1)+' m/s down\n'+
        'Pad  '+(dir(q.x,'←','→')+dir(q.z,'↑','↓')||'Centered')+'   •   Touch down within 8 m • ↓ ≤6 m/s • sideways '+Math.hypot(q.vx,q.vz).toFixed(1)+'/4 m/s\n'+
        (!control?'Prepare for touchdown':q.auto?'Autoland engaged • L  Take control':'Release WASD to center • Space  Brake • L  Autoland');
    }
    if(s.phase==='home')return 'WELCOME HOME    /    Westport landing confirmed';
    if(s.phase==='crash')return 'IMPACT    /    Escape pods returning to Westport';
    if(!a.out){
      const outside=s.crew.filter(c=>c.out).length;
      return body.name+'   /   '+header+'\nF  Step outside    '+(outside?outside+' explorers still outside':control?'Space  Launch':'Waiting for launch');
    }
    const kit=kits[s.body];
    const site=s.sites[s.body],n=count(site.used);
    const active=site.nodes.filter((q,i)=>!(site.used&(1<<i)));
    const d=q=>Math.hypot(a.x-q.x,a.z-q.z);
    const target=n<5?active.sort((u,v)=>d(u)-d(v))[0]:!site.online?{x:12,z:0}:{x:0,z:0};
    const arrow=q=>'↑↗→↘↓↙←↖'[(Math.round((Math.atan2(q.x-a.x,a.z-q.z)+yaw)*4/Math.PI)+8)%8];
    const hint=atVent(a)?'E  Super jump':active.some(q=>d(q)<4)?'E  Collect':n>=5&&!site.online&&d(target)<4?'E  Activate relay':'E  Interact';
    const warning=radius(a)<=11?'Safe zone':s.meteor?.time>0&&d(s.meteor)<8?'MOVE! Meteor in '+Math.ceil(s.meteor.time)+'s':a.shield>0?'Shielded':'Suit '+a.hp+'/4';
    return warning+' • '+kit.mob+' × '+a.kills+' • V '+(a.ride?'Exit ':'Deploy ')+kit.ride+' • Hold Q '+kit.gun+'\n'+body.name.toUpperCase()+'    /    '+body.ore+'  '+n+'/8   •   '+(site.online?'Relay online':n>=5?'Power the relay':'Collect 5 to power the relay')+
      '\n'+(site.online?'':arrow(target)+' '+Math.round(d(target))+' m   •   ')+arrow(zero)+' Rocket '+Math.round(radius(a))+' m    '+(radius(a)<=11?'F  Board':'')+
      '\nWASD  Move    Mouse / arrows  Look    Space  Jump    '+hint;
  }
  return {init,key,update,receive,remove,reset,terrain,pad,
    get active(){return !!mine();},get phase(){return s.phase;},
    get prompt(){return near(player)?s.phase==='pad'?'[F] BOARD ROCKET • '+s.crew.length+' ABOARD':'ROCKET IN FLIGHT':'';},
    turn(dx,dy=0){yaw-=dx*.003;pitch=clamp(pitch+dy*.003,-.12,1.1);},
    render(r,dt){view.render(r,s,mine(),yaw,dt,pitch);}
  };
})();
