// Runway festival. The solo player or lobby host owns the clock, pickups,
// hazards, scores and prizes. Guests send membership requests only.
window.GTA=window.GTA||{};
GTA.Festival=(()=>{
  const games=[
    ['Gem Rush','Collect spinning gems. Gold is worth three.'],
    ['Twin Circuit','Charge both pads together. Solo? Light them in order.'],
    ['Disco Floor','Stand in the flashing white ring when the beat drops.'],
    ['Meteor Mayhem','Grab gems. Red circles launch you and cost two points.'],
    ['Sky Candy','Run across pink pads to catch airborne stars.'],
    ['Hot Potato','Tag someone to pass the bomb. Solo? Outrun the drone.']
  ].map(([name,hint],index)=>({name,hint,index,mode:'festival'}));
  const X=-4700,Z=4860,Y=2.5,R=26,duration=45;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const clamp=n=>Math.max(0,Math.min(1,n));
  const uid=()=>GTA.Coop?.getStatus().peerId||'solo';
  const teal=0x49ffce,pink=0xff52aa,gold=0xffce39,red=0xff482f;
  let room,home,local,me,waiting,declined,sequence=0,sendIn=0,lastHit=0,lastScore=0,paid=false;
  let root,radar,context,shapes,used=0,spin=0;
  const bests=games.map(g=>{
    try{return Number(localStorage.getItem('gti.festival.'+g.index))||0;}catch{return 0;}
  });
  const pool=[];
  function init(scene){
    root=new THREE.Group();
    root.position.set(X,Y,Z);root.visible=false;scene.add(root);
    shapes={
      ring:new THREE.TorusGeometry(1,.045,6,44),
      gem:new THREE.OctahedronGeometry(.84),
      ball:new THREE.IcosahedronGeometry(1,1),
      disc:new THREE.CylinderGeometry(1,1,.09,24),
      pole:new THREE.CylinderGeometry(.1,.1,3,5)
    };
    radar=document.getElementById('festival-radar');
    context=radar?.getContext?.('2d');
  }
  function place(p,x,y,z){
    Object.assign(p,{x,y,z,vx:0,vy:0,vz:0,grounded:true,parachuteOpen:false,tumbleTimer:0});
  }
  function enter(p){
    home={x:p.x,y:p.y,z:p.z};
    local=p;
    me=uid();
    paid=false;lastHit=lastScore=0;
    const i=room.players.findIndex(a=>a.id===me);
    place(p,X+Math.cos(i*2.4)*4,Y,Z+Math.sin(i*2.4)*4);
    root.visible=true;
    if(radar)radar.hidden=false;
  }
  function restore(){
    if(home && !local.dead && !local.vehicle)place(local,home.x,home.y,home.z);
    home=local=me=waiting=null;
    if(root)root.visible=false;
    if(radar)radar.hidden=true;
  }
  function reset(){restore();room=declined=null;}
  function broadcast(){
    if(GTA.Coop?.hosting)GTA.Coop.festivalSend({state:room||null});
  }
  function leave(){
    if(GTA.Coop?.joined){
      declined=room?.id;
      restore();
      GTA.Coop.festivalSend({action:'leave',id:declined});
    }else{reset();broadcast();}
  }
  function remove(id){
    if(!room || !GTA.Coop?.hosting)return;
    room.players=room.players.filter(a=>a.id!==id);
    if(room.holder===id)room.holder=room.players[0].id;
  }
  function add(id,name){
    room.players.push({id,name,score:0,hits:0,x:0,z:0,y:0,active:false,cool:0});
  }
  function receive(msg,sender){
    if(GTA.Coop.hosting){
      if(!sender||!room||msg.id!==room.id)return;
      if(msg.action==='leave')remove(sender.id);
      if(msg.action==='join'&&room.stage==='open'&&!room.players.some(a=>a.id===sender.id))
        add(sender.id,sender.name);
      return;
    }
    if(!GTA.Coop.joined)return;
    const next=msg.state;
    if(!next){reset();return;}
    if(home && (next.id!==room?.id||!next.players.some(a=>a.id===me)))restore();
    room=next;
    if(waiting && (room.id!==waiting||room.stage!=='open'&&!room.players.some(a=>a.id===uid())))waiting=null;
    if(home && room.stage==='results')reward();
  }
  function available(p,stars){
    return !p.dead&&!p.vehicle&&!stars&&p.grounded&&!GTA.Interiors.isActive()&&!GTA.Boarding.active();
  }
  function open(index,p,stars){
    if(!available(p,stars)){GTA.HUD.showToast('Start outdoors on foot with no stars');return false;}
    if(GTA.Coop?.joined){
      if(room?.stage!=='open'){GTA.HUD.showToast('Ask the host to open an airport round');return false;}
      waiting=room.id;declined=null;
      GTA.Coop.festivalSend({action:'join',id:room.id});
      return true;
    }
    room={id:++sequence,index,stage:GTA.Coop?.hosting?'open':'count',t:-3,players:[],
      gems:[],rocks:[],pads:[],charge:0,beat:-1,drone:{x:0,z:-19},holder:uid(),lock:0};
    add(uid(),GTA.Coop?.getDisplayName()||'You');
    enter(p);broadcast();return true;
  }
  function key(code,p,stars){
    if(home||waiting){
      if(code==='Backspace')leave();
      else if(code==='KeyZ'&&GTA.Coop?.hosting&&room.stage==='open'){
        room.stage='count';broadcast();
      }
      return ['Backspace','KeyZ','BracketLeft','BracketRight','KeyF','Enter'].includes(code);
    }
    if(invited()){
      if(code==='KeyZ'){open(room.index,p,stars);return true;}
      if(code==='Backspace'){declined=room.id;return true;}
    }
    return false;
  }
  function invited(){return GTA.Coop?.joined && room?.stage==='open' && declined!==room.id && !home;}
  function spot(radius=21){
    const a=Math.random()*Math.PI*2,r=radius*Math.sqrt(Math.random());
    return {x:r*Math.cos(a),z:r*Math.sin(a)};
  }
  function ringPoint(i,n,r,angle=0){
    const a=i*2*Math.PI/n+angle;
    return {x:r*Math.cos(a),z:r*Math.sin(a)};
  }
  function start(){
    room.stage='play';
    const k=room.index;
    if(k===0||k===3)for(let i=0;i<12;i++)room.gems.push({...ringPoint(i,12,10+i%2*9),value:i%5?1:3});
    if(k===1)nextPair();
    if(k===2||k===4)for(let i=0;i<6;i++)room.pads.push({...ringPoint(i,6,15),ready:0});
    if(k===5)room.holder=room.players[0].id;
  }
  function nextPair(){
    const angle=Math.random()*Math.PI*2;
    room.pads=[ringPoint(0,2,11,angle),ringPoint(1,2,11,angle)];
    room.charge=0;room.first=false;
  }
  function launch(a){a.hits++;a.cool=room.t+1.3;}
  function gems(active){
    for(const g of room.gems){
      if(g.ready>room.t)continue;
      const a=active.find(a=>a.y<2.6&&dist(a,g)<2.2);
      if(!a)continue;
      a.score+=g.value;
      Object.assign(g,spot(),{ready:room.t+1.8,value:Math.random()<.17?3:1});
    }
  }
  function meteors(active,dt){
    const r=room;
    r.wave=(r.wave||0)-dt;
    if(r.wave<=0){
      r.wave=1.65-r.t*.017;
      const target=active[Math.floor(Math.random()*active.length)];
      if(target)r.rocks.push({x:target.x,z:target.z,end:r.t+1.55});
      r.rocks.push({...spot(),end:r.t+1.75});
    }
    for(let i=r.rocks.length-1;i>=0;i--){
      const rock=r.rocks[i];
      if(r.t<rock.end)continue;
      if(!rock.hit){
        rock.hit=true;
        for(const a of active)if(a.cool<=r.t&&dist(a,rock)<5.5){
          launch(a);a.score=Math.max(0,a.score-2);
        }
      }
      if(r.t>rock.end+.38)r.rocks.splice(i,1);
    }
  }
  function circuit(active,dt){
    const r=room;
    const on=r.pads.map(p=>active.some(a=>dist(a,p)<4));
    if(r.players.length===1&&on[0])r.first=true;
    r.pads[0].lit=on[0]||r.first;
    r.pads[1].lit=on[1];
    r.charge=r.pads[0].lit&&on[1]?r.charge+dt:0;
    if(r.charge>=.65){
      for(const a of active)a.score+=3;
      nextPair();
    }
  }
  function disco(active){
    const b=Math.floor(room.t/4.5);
    if(b===room.beat)return;
    if(room.beat>=0)for(const a of active){
      if(dist(a,room.pads[room.goal])<5)a.score+=3;
      else launch(a);
    }
    room.goal=(room.goal??0)+1+Math.floor(Math.random()*5);
    room.goal%=6;
    room.beat=b;
  }
  function sky(active){
    for(const a of active)for(const pad of room.pads){
      if(pad.ready<=room.t&&a.y<1&&a.cool<=room.t&&dist(a,pad)<3.3){
        pad.ready=room.t+6;launch(a);a.pad=room.pads.indexOf(pad);
      }
      if(a.pad===room.pads.indexOf(pad)&&a.y>4&&dist(a,pad)<3.8){
        a.score+=3;delete a.pad;
      }
    }
  }
  function potato(active,dt){
    const r=room,solo=r.players.length===1;
    const carrier=active.find(a=>a.id===r.holder)||active[0];
    if(!carrier)return;
    if(solo){
      const d=r.drone,len=dist(d,carrier)||1;
      const step=dt*(6.5+r.t*.067)/len;
      d.x+=(carrier.x-d.x)*step;d.z+=(carrier.z-d.z)*step;
      if(len<2.5&&carrier.cool<=r.t){
        launch(carrier);carrier.score=Math.max(0,carrier.score-4);
        r.drone=ringPoint(0,1,20,Math.atan2(carrier.z,carrier.x)+Math.PI);
      }
      if(Math.floor(r.t)>Math.floor(r.t-dt))carrier.score++;
      return;
    }
    r.holder=carrier.id;
    const next=active.find(a=>a!==carrier&&dist(a,carrier)<3.2);
    if(next&&r.lock<=r.t){r.holder=next.id;r.lock=r.t+1.6;}
    if(Math.floor(r.t/7)>Math.floor((r.t-dt)/7)&&r.t>=7){
      for(const a of active)if(a.id===r.holder)launch(a);else a.score+=4;
      r.lock=r.t+1;
    }
  }
  function advance(dt,p){
    if(room.stage==='open')return;
    room.t+=dt;
    if(room.stage==='count'&&room.t>=0)start();
    if(room.stage==='play'){
      const peers=GTA.Coop?.hosting?GTA.Coop.getRemotePlayers():[];
      for(const a of room.players){
        const q=a.id===me?p:peers.find(o=>o.id===a.id);
        a.active=!!q&&!q.vehicle&&!q.dead&&Math.hypot(q.x-X,q.z-Z)<R+2&&Math.abs(q.y-Y)<10;
        if(a.active){a.x=q.x-X;a.z=q.z-Z;a.y=q.y-Y;}
      }
      const active=room.players.filter(a=>a.active);
      switch(room.index){
        case 0:gems(active);break;
        case 1:circuit(active,dt);break;
        case 2:disco(active);break;
        case 3:gems(active);meteors(active,dt);break;
        case 4:sky(active);break;
        case 5:potato(active,dt);break;
      }
      if(room.t>=duration){room.stage='results';reward();broadcast();}
    }
    if(room.stage==='results'&&room.t>=duration+6)leave();
  }
  function reward(){
    if(paid||!home)return;
    paid=true;
    const mine=room.players.find(a=>a.id===me);
    if(!mine)return;
    const top=Math.max(...room.players.map(a=>a.score));
    const prize=mine.score?Math.min(5000,100*mine.score+(mine.score===top?500:0)):0;
    local.cash+=prize;
    const name=games[room.index].name;
    bests[room.index]=Math.max(bests[room.index],mine.score);
    try{localStorage.setItem('gti.festival.'+room.index,String(bests[room.index]));}catch{}
    GTA.HUD.showToast(name+' • '+mine.score+' points • +$'+prize,5);
  }
  // A bounded mesh pool serves every round. No particle physics or light
  // allocation per impact. The small radar shares the same local coordinates.
  function draw(kind,x,y,z,size,color){
    let m=pool[used++];
    if(!m){
      m=new THREE.Mesh(shapes[kind],new THREE.MeshBasicMaterial({toneMapped:false}));
      pool.push(m);root.add(m);
    }
    m.geometry=shapes[kind];m.visible=true;
    m.material.color.setHex(color);m.position.set(x,y,z);m.scale.setScalar(size);
    m.rotation.set(kind==='ring'?-Math.PI/2:0,kind==='gem'?spin*3:0,0);
    return m;
  }
  function dot(q,r,color){
    if(!context)return;
    context.fillStyle='#'+color.toString(16).padStart(6,'0');
    context.beginPath();context.arc(q.x,q.z,r,0,Math.PI*2);context.fill();
  }
  function render(p,camera){
    const r=room,k=r.index;
    used=0;
    if(context){
      context.setTransform(1,0,0,1,0,0);context.clearRect(0,0,180,180);
      context.translate(90,90);context.scale(3.2,3.2);
      const dir=camera.getWorldDirection(view);
      context.rotate(Math.atan2(-dir.x,-dir.z));
    }
    const floor=draw('disc',0,.11,0,R,0x192742);
    floor.scale.y=1;
    const rim=draw('ring',0,.21,0,R,teal);
    rim.scale.z=2;
    draw('ring',0,.19,0,6,0x426084).scale.z=1;
    draw('ring',0,.19,0,14,0x314d73).scale.z=1;
    for(let i=0;i<12;i++){
      const q=ringPoint(i,12,R);
      const pole=draw('pole',q.x,1.5,q.z,1,i%2?pink:teal);
      pole.scale.y=1+.35*Math.sin(spin*4+i);
      draw('gem',q.x,1.7+1.5*pole.scale.y,q.z,.42,i%2?pink:teal);
    }
    for(const g of r.gems)if(!(g.ready>r.t)){
      const c=g.value===3?gold:teal;
      draw('gem',g.x,1.3+.3*Math.sin(spin*4+g.x),g.z,g.value===3?1.35:1,c);
      draw('ring',g.x,.22,g.z,1.5,c);dot(g,1,c);
    }
    for(const rock of r.rocks){
      const t=rock.end-r.t;
      if(t>0){
        draw('ring',rock.x,.25,rock.z,5.5,red);
        draw('ring',rock.x,.27,rock.z,t*3, gold);
        draw('ball',rock.x,1+13*t*t,rock.z,1.4,0xff712d);
        dot(rock,5.5,red);
      }else draw('ring',rock.x,.5-t*4,rock.z,1-t*15,gold);
    }
    r.pads.forEach((q,i)=>{
      const radius=k===2?5:k===1?4:3.3;
      const c=k===2?(i===r.goal?0xffffff:[pink,teal,gold,0x6855ff,red,0x257aff][i]):
        k===1?(q.lit?teal:i?pink:gold):q.ready>r.t?0x463955:pink;
      draw('ring',q.x,.24,q.z,radius,c);
      if(k===4 && q.ready>r.t)draw('ring',q.x,.25,q.z,radius*clamp(1-(q.ready-r.t)/6),teal);
      if(k===4 && (q.ready<=r.t||q.ready-r.t>4.8))draw('gem',q.x,5.2,q.z,1.4,gold);
      if(k===2&&i===r.goal||k===1)draw('gem',q.x,2+Math.sin(spin*5)*.4,q.z,1.4,c);
      if(k===2&&i===r.goal)draw('ring',q.x,.3,q.z,5*(1-r.t%4.5/4.5),gold);
      dot(q,radius,c);
    });
    if(k===5&&r.stage==='play'){
      const solo=r.players.length===1;
      const q=solo?r.drone:r.players.find(a=>a.id===r.holder);
      if(q){
        draw('ball',q.x,solo?1.4:q.y+3,q.z,solo?1.35:.55,red);
        draw('ring',q.x,.3,q.z,solo?2.5:3.2,red);dot(q,2.6,red);
      }
    }
    for(const a of r.players)if(a.active&&a.id!==me)dot(a,1.3,0x16132c);
    const here={x:p.x-X,z:p.z-Z};
    dot(here,1.7,0x0a1021);dot(here,1.1,0xffffff);
    for(let i=used;i<pool.length;i++)pool[i].visible=false;
  }
  const view=new THREE.Vector3();
  function update(dt,p,camera,stars){
    if(waiting&&room?.players.some(a=>a.id===uid())){
      if(!available(p,stars)){leave();return '';}
      enter(p);waiting=null;
    }
    if(waiting)return 'Joining airport round… • Backspace cancel';
    if(!home)return invited()?games[room.index].name+' • Airport invitation\nZ Join on foot • Backspace Dismiss':'';
    if(p.dead||stars||p.vehicle||GTA.Interiors.isActive()){leave();return '';}
    const d=Math.hypot(p.x-X,p.z-Z);
    if(d>R){
      p.x=X+(p.x-X)*R/d;p.z=Z+(p.z-Z)*R/d;
    }
    if(!GTA.Coop?.joined){
      advance(dt,p);
      if(!room)return '';
      sendIn-=dt;
      if(sendIn<=0){broadcast();sendIn=room.stage==='open' ? .35 : .1;}
    }
    spin+=dt;
    const a=room.players.find(o=>o.id===me);
    if(!a){restore();return '';}
    if(a.hits!==lastHit){
      lastHit=a.hits;p.vy=15.8;p.grounded=false;
      if(room.index===4)GTA.Audio?.playPunch?.();
      else GTA.Audio?.playCrash?.(.35);
    }
    if(a.score>lastScore)GTA.Audio?.playPickup?.();
    lastScore=a.score;
    render(p,camera);
    const game=games[room.index];
    const n=room.players.length;
    const hint=room.index===5&&n===1?'Dodge the red drone. One point per second.':
      room.index===1&&n===1?'Light gold first, then stand in pink.':game.hint;
    if(room.stage==='open')return game.name+' • '+n+' ready\n'+hint+'\n'+
      (GTA.Coop.hosting?'Z Start round':'Waiting for host')+' • Backspace Leave';
    if(room.stage==='count')return game.name+' • '+Math.ceil(-room.t)+'\n'+hint;
    const order=room.players.slice().sort((a,b)=>b.score-a.score);
    const leaders=order.slice(0,3).map(o=>(o.id===me?'You':o.name)+' '+o.score).join('  ·  ');
    if(room.stage==='results')return game.name+' • Final scores\n'+leaders+'\nReturning in '+Math.ceil(duration+6-room.t)+'s';
    let tip=hint;
    if(room.index===5&&n>1)tip=(room.holder===me?'YOU HAVE IT • Tag another runner':'Avoid the red carrier')+' • '+Math.ceil(7-room.t%7)+'s';
    if(room.index===2)tip='Find white • '+(4.5-room.t%4.5).toFixed(1)+'s';
    if(room.index===1&&room.charge>0)tip='Charging '+Math.floor(room.charge/.65*100)+'%';
    return game.name+' • '+Math.ceil(duration-room.t)+'s • '+a.score+' pts\n'+tip+
      (n>1?'\n'+leaders:'')+'\nBackspace Leave';
  }
  return {games,best:i=>bests[i],init,key,open,receive,remove,reset,update,
    get active(){return !!home||!!waiting;},get invited(){return invited();}};
})();
