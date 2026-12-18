// Personal free-roam objectives. Build the small set of meshes once per scene.
window.GTA = window.GTA || {};
GTA.Island = (() => {
  const relay = [-2560,-480];
  const jobs = [
    {name:'Downtown Dash',hint:'Drive through the gates in 55s',mode:'race',limit:55,pay:1800,
      route:[[-2880,-480],[-2240,-480],[-2240,0],[-2720,0],[-2720,-480]]},
    {name:'Redline',hint:'Cross the gate at 90 mph',mode:'speed',pay:1200,route:[[-3360,-800]]},
    {name:'Glass Express',hint:'Deliver by car • lose under 25 HP in 90s',mode:'delivery',limit:90,pay:2700,
      route:[[-2560,160],[-3520,960],[-3840,320]]},
    {name:'Crown of the City',hint:'Fly through the rings above downtown',mode:'flight',pay:4200,
      route:[[-3520,480,380],[-2880,-160,410],[-2240,-800,380],[-1920,-1440,430]]},
    {name:'Pine Echoes',hint:'On foot, hold Z at each forest beacon',mode:'scan',pay:3500,
      route:[[1100,-3800],[1200,-3730],[1320,-3680]]},
    {name:'Senora Run',hint:'Race the mountain highway in 180s',mode:'race',limit:180,pay:4800,
      route:[[-200,-4500],[1100,-3900],[2250,-3400],[3800,-2600],[4850,-1200]]},
    {name:'Lost Payroll',hint:'On foot, hold Z to recover all four cases',mode:'scan',pay:2300,
      route:[[-3200,-960],[-3040,-960],[-3040,-800],[-3200,-800]]},
    {name:'Parallel Universe',hint:'Park facing north at each stop for 2s',mode:'park',pay:2100,
      route:[[-2887,-400],[-2727,-720],[-2407,-560]]},
    {name:'Backwards Grand Prix',hint:'Reverse through the runway gates in 45s',mode:'reverse',pay:2800,limit:45,
      route:[[-4840,5200],[-4720,5216],[-4600,5184],[-4480,5216],[-4360,5200]]},
    {name:'No Brakes',hint:'Cross at 65 mph, then stay above 50 mph',mode:'rush',pay:3600,limit:38,
      route:[[-3520,-800],[-3040,-800],[-2560,-800],[-2080,-800]]}
  ];
  const festival=GTA.Festival;
  if(festival)jobs.push(...festival.games);
  const T=THREE, forward=new T.Vector3(), target=new T.Vector3();
  let panel,gate,watcher,ships,warning,choice=0,browse=false,job=null,step=0;
  let time=0,elapsed=0,hold=0,car,initialHp,locked=false,ownedPin,oldPin;
  let pulse=0,woodsDelay=0,records={};
  const saveKey='gti.island.bests.1';
  function mesh(parent,geometry,color,x=0,y=0,z=0,lit=false) {
    const mat=lit ? new T.MeshStandardMaterial({color}) : new T.MeshBasicMaterial({color});
    const m=new T.Mesh(geometry,mat);
    parent.add(m); m.position.set(x,y,z);
    return m;
  }
  function init(scene) {
    panel=document.getElementById('island-log');
    festival?.init(scene);
    try { records=JSON.parse(localStorage.getItem(saveKey))||{}; } catch {}
    gate=mesh(scene,new T.TorusGeometry(1,.035,8,56),0x58ffdc);
    gate.visible=false;
    gate.material.side=T.DoubleSide;
    ships=[0,1,2].map(i=>{
      const ship=new T.Group();
      scene.add(ship); ship.visible=false;
      mesh(ship,new T.SphereGeometry(4,20,10),0x37345b,0,0,0,true).scale.y=.32;
      mesh(ship,new T.SphereGeometry(1.9,16,8),0x8d4aff,0,.55).scale.y=.8;
      mesh(ship,new T.TorusGeometry(3.93,.14,6,36),i?0x52faff:0xff55e8).rotation.x=Math.PI/2;
      for(let j=0;j<6;j++)mesh(ship,new T.OctahedronGeometry(.32),0xffffff,3*Math.sin(j*1.047),-.79,3*Math.cos(j*1.047));
      ship.beam=mesh(scene,new T.CylinderGeometry(.12,.45,1,8),0xed76ff);
      ship.beam.visible=false;
      return ship;
    });
    warning=mesh(scene,new T.RingGeometry(5.5,6,40),0xff59e7);
    warning.rotation.x=-Math.PI/2; warning.visible=false;
    // The Bellwether — a charred, floating pine with a hollow amber eye.
    watcher=new T.Group(); scene.add(watcher); watcher.visible=false;
    mesh(watcher,new T.ConeGeometry(.82,3.9,7),0x181322,0,2.35).rotation.z=Math.PI;
    mesh(watcher,new T.OctahedronGeometry(.9),0x291c39,0,4.6);
    mesh(watcher,new T.TorusGeometry(.41,.07,6,24),0xffb338,0,4.62,.77);
    mesh(watcher,new T.OctahedronGeometry(.2),0xffefab,0,4.62,.9);
    for(const sign of [-1,1])for(let i=0;i<4;i++){
      mesh(watcher,new T.ConeGeometry(.16,2.4-i*.25,5),0x221629,sign*(1+i*.15),3+i*.85)
        .rotation.z=-sign*(.95-i*.22);
    }
  }
  function pin(pos,p,name) {
    GTA.HUD.setWaypoint(pos[0],pos[1],p,name);
    ownedPin=GTA.HUD.getWaypoint();
  }
  function stop(p) {
    job=null; locked=false; hold=0; gate.visible=false;
    if(ownedPin && (!GTA.HUD.getWaypoint()||GTA.HUD.getWaypoint()===ownedPin)){
      if(oldPin) GTA.HUD.setWaypoint(oldPin.x,oldPin.z,p);
      else GTA.HUD.clearWaypoint();
    }
    oldPin=ownedPin=null;
  }
  function key(code,p,stars) {
    if(p.dead || stars===7 || locked)return false;
    if(!job&&!browse&&!GTA.Story.isActive()&&festival?.key(code,p,stars))return true;
    if(festival?.active)return false;
    if(code==='Backspace'){
      browse=false;
      if(job)stop(p);
      return true;
    }
    if(job || GTA.Story.isActive())return false;
    if(code==='BracketLeft'||code==='BracketRight'){
      if(!browse&&festival)choice=code==='BracketLeft'?jobs.length-festival.games.length:0;
      else if(browse)choice=(choice+jobs.length+(code==='BracketLeft'?-1:1))%jobs.length;
      browse=true;return true;
    }
    if(code==='KeyZ'&&browse){
      if(jobs[choice].mode==='festival'){
        if(festival.open(jobs[choice].index,p,stars))browse=false;
        return true;
      }
      job=jobs[choice]; browse=false; step=elapsed=hold=0;
      oldPin=GTA.HUD.getWaypoint();
      pin(job.route[0],p,job.name);
      return true;
    }
    return false;
  }
  function mark(pos,radius,air,alert) {
    gate.visible=true;
    gate.position.set(pos[0],pos[2]??GTA.World.getTerrainHeight(pos[0],pos[1])+.24,pos[1]);
    gate.rotation.set(air?0:Math.PI/2,air?-Math.PI/4:0,0);
    gate.scale.setScalar(radius);
    gate.material.color.setHex(alert?0xe782ff:0x58ffdc);
  }
  function finish(p,reason,speed) {
    const current=job;
    stop(p);
    if(reason){GTA.HUD.showToast(reason);return;}
    const fast=current.mode==='speed';
    const score=fast?speed:elapsed;
    const best=records[current.name];
    const record=best==null || (fast?score>best:score<best);
    if(record){
      records[current.name]=score;
      try{localStorage.setItem(saveKey,JSON.stringify(records));}catch{}
    }
    p.cash+=current.pay;
    GTA.HUD.showToast(current.name+' +$'+current.pay+' • '+score.toFixed(1)+(fast?' mph':'s')+(record?' • NEW BEST':''));
  }
  function activity(dt,p,z,inside) {
    const {mode,route,limit,name,hint}=job;
    const air=mode==='flight',foot=mode==='scan',v=p.vehicle;
    if(step || foot){
      elapsed+=dt;
      if(limit && elapsed>limit){finish(p,'Time expired');return '';}
    }
    if(mode==='delivery'&&step&&(v!==car || car.hp<=initialHp-25 || car.destroyed)){
      finish(p,'Delivery lost • protect the original car'); return '';
    }
    const parking=mode==='park', reverse=mode==='reverse', rush=mode==='rush';
    const radius=air?42:foot?6:parking?4:reverse?9:16;
    mark(route[step],radius,air,false);
    gate.visible=!inside;
    const d=Math.hypot(p.x-gate.position.x,p.z-gate.position.z);
    if(!inside && d>35 && !GTA.HUD.getWaypoint())pin(route[step],p,name);
    const speed=v?Math.hypot(v.vx,v.vz)*2.23694:0;
    const valid=foot?!v:v&&!p.seat&&(air?['plane','jet','heli'].includes(v.category):
      ['delivery','park','reverse','rush'].includes(mode)?v.category==='car':['car','bike'].includes(v.category));
    const near=!inside && d<radius && Math.abs(p.y-gate.position.y)<(air?32:5);
    const forward=v ? v.vx*Math.sin(v.yaw)+v.vz*Math.cos(v.yaw) : 0;
    if(step&&(rush||reverse||parking)&&(!valid||v!==car||v.destroyed)){
      finish(p,'Stay in the same car');return '';
    }
    if(step&&rush&&speed<50){finish(p,'Below 50 mph • Run ended');return '';}
    if(step&&reverse&&forward>1){finish(p,'Forward gear • Run ended');return '';}
    const parked=parking&&valid&&speed<1.5&&Math.cos(v.yaw)<-.93;
    hold=near&&valid&&(foot&&z||parked)?hold+dt:0;
    const ready=foot?hold>=1.5-1e-8:parking?hold>=2-1e-8:reverse?forward<-1:
      rush?step>0||speed>=65:mode!=='speed'||speed>=90;
    if(near&&valid&&ready){
      if(!step && v){car=v;initialHp=v.hp;}
      hold=0;
      if(++step===route.length){finish(p,null,speed);return '';}
      pin(route[step],p,name);
      return name+' • Checkpoint reached';
    }
    let info=Math.round(d)+' m'+(air?' • Altitude '+route[step][2]+' m':'');
    if(limit&&step)info+=' • '+Math.ceil(limit-elapsed)+'s';
    if(parking&&near&&valid)info=speed>=1.5?'Stop inside the ring':parked?'Hold still':'Turn to face north';
    if(reverse&&near&&valid)info='Back through the ring';
    if(mode==='speed'||rush)info+=' • '+Math.floor(speed)+' mph';
    if(near&&!valid)info=foot?'Exit your vehicle':air?'Pilot an aircraft':'Get in the driver’s seat';
    if(hold)info=(parking?'Parking ':'Scanning ')+Math.floor(hold/(parking?2:1.5)*100)+'%';
    return name+'  '+(step+1)+'/'+route.length+'\n'+hint+'\n'+info+' • Backspace to cancel';
  }
  function patrol(dt,p,z,inside){
    if(!locked){
      if(job)stop(p);
      oldPin=GTA.HUD.getWaypoint();
      locked=true; browse=false; hold=pulse=0;
      pin(relay,p,'Intergalactic relay');
    }
    mark(relay,11,false,true);
    gate.visible=!inside;
    const d=Math.hypot(p.x-relay[0],p.z-relay[1]);
    if(!inside && d>35 && !GTA.HUD.getWaypoint())pin(relay,p,"Intergalactic relay");
    const close=!inside && d<=11 && Math.abs(p.y-gate.position.y)<3;
    hold=close&&!p.vehicle&&!GTA.Boarding.active()&&z?hold+dt:0;
    // Mark a fixed impact site before a pulse. Moving away dodges it.
    if(!inside && !close){
      pulse+=dt;
      if(pulse>=4.5){
        if(Math.hypot(p.x-target.x,p.y-target.y,p.z-target.z)<6)p.takeDamage(16);
        pulse=0;
      }
      if(pulse<2.9)target.set(p.x,p.y,p.z);
    }else pulse=0;
    warning.visible=pulse>=2.9;
    warning.position.copy(target);warning.position.y+=.25;
    for(let i=0;i<ships.length;i++){
      const s=ships[i],a=time*.63+i*2.094;
      s.visible=!inside;
      const x=p.x+Math.cos(a)*17,y=p.y+18+3*i+Math.sin(a*4),w=p.z+Math.sin(a)*17;
      if(!s.userData.tracking || Math.hypot(s.position.x-x,s.position.z-w)>180)s.position.set(x,y,w);
      s.userData.tracking=true;
      s.position.lerp(forward.set(x,y,w),1-Math.exp(-dt*4));
      s.rotation.set(.12,a*3,.16);
      const beam=s.beam;
      beam.visible=warning.visible;
      if(beam.visible){
        beam.position.copy(s.position).lerp(target,.5);
        beam.scale.y=s.position.distanceTo(target);
        beam.quaternion.setFromUnitVectors(up,forward.subVectors(s.position,target).normalize());
      }
    }
    return 'INTERGALACTIC POLICE • LOCKED\n'+(close?
      p.vehicle?'Exit inside the violet ring':'Hold Z to sever signal • '+Math.floor(hold*25)+'%':
      'Downtown relay • '+Math.round(d)+' m\n'+(warning.visible?'Pulse incoming • leave the circle':'Exit at the ring and hold Z for 4s'));
  }
  const up=new T.Vector3(0,1,0);
  function woods(dt,p,camera,inside){
    woodsDelay-=dt;
    if(inside||p.vehicle||p.x<150||woodsDelay>0||GTA.World.isInMilitaryBase(p.x,p.z)||
       GTA.World.getSurfaceType(p.x,p.z)!=='dirt'){
      watcher.visible=false;return '';
    }
    camera.getWorldDirection(forward);
    const pos=watcher.position;
    if(!watcher.visible||Math.hypot(pos.x-p.x,pos.z-p.z)>65){
      const a=Math.atan2(forward.x,forward.z)+.52;
      pos.set(p.x+26*Math.sin(a),0,p.z+26*Math.cos(a));
      watcher.visible=true;
    }
    const dx=p.x-pos.x,dz=p.z-pos.z,d=Math.hypot(dx,dz)||.01;
    const seen=-(forward.x*dx+forward.z*dz)/d>.78;
    if(!seen){pos.x+=dx/d*dt*5;pos.z+=dz/d*dt*5;}
    pos.y=GTA.World.getTerrainHeight(pos.x,pos.z)+.25*Math.sin(time*3);
    watcher.rotation.y=Math.atan2(dx,dz);
    if(d<2.8){
      watcher.visible=false; woodsDelay=24; p.takeDamage(15);
      return 'The Bellwether vanished';
    }
    return seen?'Bellwether • it freezes under your gaze':'Bellwether approaching • look back';
  }
  function update(dt,p,camera,stars,z,inside){
    time+=dt;
    let text='',clear=false;
    if(festival && (festival.active || (!job&&!browse&&!GTA.Story.isActive()&&festival.invited))){
      text=festival.update(dt,p,camera,stars);
      if(text && !p.dead && stars!==7){
        if(festival.active)watcher.visible=false;
        if(panel.textContent!==text){panel.textContent=text;panel.dataset.alert='false';}
        return false;
      }
    }
    if(!p.dead && stars===7){
      watcher.visible=false;
      text=patrol(dt,p,z,inside);
      if(hold>=4-1e-8){
        clear=true;
        GTA.HUD.showToast('RELAY OFFLINE • All units recalled');
        text='';
      }
    }
    if(locked&&(stars!==7||p.dead||clear)){
      stop(p);
      warning.visible=false;
      for(const s of ships){s.visible=s.beam.visible=false;s.userData.tracking=false;}
    }
    if(p.dead){
      if(job)stop(p);
      watcher.visible=browse=false;
    }else if(stars!==7){
      const encounter=woods(dt,p,camera,inside);
      if(job)text=activity(dt,p,z,inside);
      else if(browse){
        const j=jobs[choice],best=records[j.name];
        if(j.mode==='festival'){
          const record=festival.best(j.index);
          text='AIRPORT • '+j.name+(record?' • Best '+record:'')+'\n'+j.hint+
            '\n45s • Cash prizes • Quick travel on foot\n'+
            (GTA.Coop?.joined?'Host selects the game':GTA.Coop?.hosting?'Z Invite lobby':'Z Play solo')+' • [ / ] Browse';
        }else text='[ / ]  '+j.name+' • $'+j.pay+'\n'+j.hint+
          (typeof best==='number'?'\nBest '+best.toFixed(1)+(j.mode==='speed'?' mph':'s'):'')+
          '\nZ Start • Backspace Close';
      }else if(stars===6)text='ALL UNITS • Ground and air pursuit';
      else if(!GTA.Story.isActive()&&time<20)text='[ Airport games   •   ] Island jobs';
      if(encounter)text+=(text?'\n':'')+encounter;
    }
    if(panel.textContent!==text){panel.textContent=text;panel.dataset.alert=String(locked);}
    return clear;
  }
  return {init,key,update};
})();
