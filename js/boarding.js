// Door, driver and passenger animation share one timeline. All contact
// points are vehicle-local so the animation follows a rolling car.
window.GTA = window.GTA || {};
GTA.Boarding = (() => {
  const M=GTA.Math;
  let action=null;

  function point(v,side,along) {
    const c=Math.cos(v.yaw), s=Math.sin(v.yaw);
    return {x:v.x+c*side+s*along,z:v.z-s*side+c*along};
  }

  function pose(actor,dt,yaw,scale,motion,speed=0) {
    const root=actor.rig.root;
    root.visible=true;
    GTA.Character.setLodMode(actor.rig,false);
    root.position.set(actor.x,actor.y,actor.z);
    root.rotation.set(0,yaw,0,'YXZ');
    root.scale.setScalar(scale);
    actor.yaw=yaw;
    GTA.Character.updateAnimation(actor.rig,dt,{state:speed?'walk':'idle',motion,speed});
  }

  // Approach from either side without walking through the vehicle.
  function approachPath(player,v,side,air,along) {
    const c=Math.cos(v.yaw),s=Math.sin(v.yaw);
    const x=(player.x-v.x)*c-(player.z-v.z)*s;
    const z=(player.z-v.z)*c+(player.x-v.x)*s;
    const path=[{x,z,d:0}];
    function add(x,z) {
      const last=path[path.length-1];
      path.push({x,z,d:last.d+Math.hypot(x-last.x,z-last.z)});
    }
    if (x*Math.sign(side) < v.spec.w/2 && v.category!=='bike' && !air) {
      const end=(z>0?1:-1)*(v.spec.l/2+0.64);
      if (Math.abs(z)<v.spec.l/2+0.28) add(-side,end);
      add(side,end);
    }
    add(side,along);
    return path;
  }

  function canAnimate(v) {
    if (v.category==='car' || v.category==='bike') return true;
    return Math.hypot(v.vx,v.vz)<4 && Math.abs(v.vy)<1.5 &&
      v.y-GTA.World.getDriveHeight(v.x,v.z,v.y)<1.5;
  }

  function begin(player,v,exit=false,index=exit?player.seat||0:GTA.Vehicles.freeSeat(v)) {
    if (action || !v || v.destroyed || index<0) return;
    const bike=v.category==='bike';
    const air=!bike && v.category!=='car';
    const sign=bike||index%2?-1:1;
    const side=air?sign*1.65:sign*(v.spec.w/2+(bike?.31:.65));
    const along=air?.96-.94*Math.floor(index/2):bike?-.36-.6*index:index>=2?-.06-1.04*Math.floor(index/2):-.36;
    const path=approachPath(player,v,side,air,along);
    const occupied=!index && !exit && !!v.driver;
    const locked=!index && !exit && !occupied && !bike && !v.entered && !!v.meshData.doorL;
    const approach=exit?0:path[path.length-1].d/4.6;
    const open=bike?0.14:0.43;
    const start=approach+(locked?0.54:0);
    const step=start+open+(occupied?0.86:0);
    const end=step+(air?1.12:bike?0.82:0.78);
    action={v,index,sign,along,exit,bike,air,side,path,occupied,locked,approach,start,open,step,end,t:0,
      duration:end+(bike?0.14:0.37)};
    if(index)v.holds[index]='player';
    else v.boarding=true;
    player.aiming=false;
    player.aimHoldTimer=0;
    player.crouching=false;
    player.vx=player.vy=player.vz=0;
  }

  function cancel() {
    if (!action) return;
    const {v,driver}=action;
    if(action.index){
      if(v.holds[action.index]==='player')delete v.holds[action.index];
      v.doorAngles[action.index]=0;
    }else{v.boarding=false;v.doorFraction=0;}
    if (driver) {
      driver.beingPulled=false;
      driver.rig.root.scale.setScalar(1);
    }
    action=null;
  }

  function moveDriver(a,dt,p,seat) {
    const {driver:n,v,bike,side}=a;
    if (!n || n.state==='dead') return;
    const release=M.smoothstep(0,0.72,p);
    const fall=M.smoothstep(0.47,1,p);
    const dest=point(v,side+a.sign*1.1,-1.46);
    n.x=M.lerp(seat.x,dest.x,release);
    n.z=M.lerp(seat.z,dest.z,M.smoothstep(0.19,1,p));
    n.y=M.lerp(seat.y,v.y,release)+0.16*Math.sin(Math.PI*p);
    pose(n,dt,v.yaw-release*2.15,bike?1:0.8+0.2*release,{
      seat:1-release,reach:1-p,pull:0,duck:0.45*release,swing:Math.sin(Math.PI*p),bike,fall
    });
    if (p>=1) {
      n.beingPulled=false;
      n.vx=a.sign*Math.cos(v.yaw)*2;
      n.vz=-a.sign*Math.sin(v.yaw)*2;
      n.vy=0.7;
      n.tumbleTimer=0.48;
      a.driver=null;
      GTA.Audio.playHit();
    }
  }

  function update(dt,player,onCrime) {
    const a=action, {v,exit,bike,path,approach,side,start,open,step,end}=a;
    if (player.dead || v.destroyed || !GTA.Vehicles.getList().includes(v)) {
      cancel();
      return;
    }
    if(!exit && v.assignedSeat!=null && v.assignedSeat!==a.index){
      cancel();begin(player,v,false,v.assignedSeat);return;
    }
    if(!exit && (a.index?v.riders[a.index] || v.holds[a.index]!=='player':v.reserved || v.remoteInput || String(v.driver).startsWith('remote:'))){
      cancel();begin(player,v);return;
    }
    const t=a.t=Math.min(a.duration,a.t+dt);
    const ramp=(lo,hi)=>M.smoothstep(lo,hi,t);
    const pulse=(lo,peak,hi)=>ramp(lo,peak)*(1-ramp(peak,hi));
    if (t<approach) {
      const distance=t*4.6;
      let i=1;
      while (i<path.length-1 && distance>path[i].d) i++;
      const prev=path[i-1],next=path[i];
      const f=(distance-prev.d)/Math.max(0.001,next.d-prev.d);
      const pos=point(v,M.lerp(prev.x,next.x,f),M.lerp(prev.z,next.z,f));
      const angle=v.yaw+Math.atan2(next.x-prev.x,next.z-prev.z);
      player.x=pos.x; player.z=pos.z;
      player.y=GTA.World.getDriveHeight(pos.x,pos.z,v.y);
      pose(player,dt,M.lerpAngle(player.yaw,angle,1-Math.exp(-14*dt)),1,null,4.6);
      return;
    }

    if (a.locked && t>=start-0.18 && !a.broken) {
      a.broken=true;
      v.windowBroken=true;
      const glass=point(v,side*.7,0.08);
      GTA.Audio.playCrash(0.31);
      for (let i=0;i<16;i++) GTA.Weapons.spawnParticle(glass.x,v.y+1.09,glass.z,
        Math.random()*3-1.5,Math.random()*3,Math.random()*3-1.5,0.42,0xabdcf5,0.045);
    }
    const opened=ramp(start,start+open), closed=ramp(end,a.duration);
    if(a.index)v.doorAngles[a.index]=opened*(1-closed);
    else v.doorFraction=opened*(1-closed);
    if (t>=start && !a.opened) {
      a.opened=true;
      if (!bike) GTA.Audio.playDoor();
    }
    const seat=GTA.Vehicles.getSeatTransform(v,a.index);
    const drag=a.occupied?ramp(start+open,step):0;
    if (a.occupied && t>=start+open && !a.pulled) {
      a.pulled=true;
      a.driver=GTA.NPCs.ejectDriver(v,onCrime);
      if (a.driver) a.driver.beingPulled=true;
    }
    if (a.driver) moveDriver(a,dt,drag,seat);

    const transfer=ramp(step,end);
    const seated=exit?1-transfer:transfer;
    const swing=Math.sin(Math.PI*transfer);
    const pull=a.occupied?Math.sin(Math.PI*drag):0;
    const strike=a.locked?pulse(approach+0.12,start-0.18,start):0;
    const outside=point(v,side+a.sign*.36*pull,a.along-.48*pull+.4*swing);
    player.x=M.lerp(outside.x,seat.x,seated);
    player.z=M.lerp(outside.z,seat.z,seated);
    player.y=M.lerp(GTA.World.getDriveHeight(outside.x,outside.z,v.y),seat.y,seated)+(a.air?0.35*swing:0);
    const reach=Math.max(strike,a.air?swing:0,pulse(start,start+open*0.55,start+open+0.16),
      a.occupied?pulse(start+open-0.16,start+open+0.12,step):0,
      pulse(end-0.09,end+0.08,a.duration));
    const yaw=v.yaw-a.sign*((1-seated)*(Math.PI*.5-.62*pull)-swing*.45);
    pose(player,dt,M.lerpAngle(player.yaw,yaw,1-Math.exp(-18*dt)),bike||a.air?1:1-0.2*seated,{
      seat:seated,reach,pull,duck:0.8*swing+0.38*strike+0.25*pull,swing,bike,fall:0
    });
    if (t<a.duration) return;
    if (!bike) GTA.Audio.playDoor();
    if (exit) {
      player.vehicle=null;
      if(a.index)delete v.riders[a.index];
      else v.driver=null;
      player.seat=0;
      GTA.Audio.setRadioOff();
      const safe=GTA.World.resolveBuildingCollision(player.x,player.z,player.y,0.45);
      player.x=safe.x; player.z=safe.z;
      player.grounded=true;
    } else {
      player.seat=a.index;
      if(a.index)v.riders[a.index]='player';
      else{
        v.driver='player';
        v.entered=true;
        v.npcDriver=v.npcPilot=null;
      }
      player.vehicle=v;
      player.parachuteOpen=false;
      GTA.HUD.showToast(a.occupied?'VEHICLE HIJACKED!':v.spec.name.toUpperCase()+'  |  [R] RADIO');
    }
    cancel();
  }
  return {begin,update,cancel,canAnimate,seat:()=>action?.index||0,vehicle:()=>action?.v,active:()=>!!action};
})();
