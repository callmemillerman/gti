// Host owns simulation. Client packets carry controls and a seat request only.
// Network IDs are scoped to a session, never inferred from local spawn order.
GTA.SharedWorld = (() => {
  const cars = new Map();
  const fields = ['x','y','z','yaw','pitch','roll','vx','vy','vz','hp','steerAngle',
    'rpmNorm','wheelSpin','wheelieAngle','rotorRPM','turretYaw','doorOpenTimer'];
  const round = x => Math.round((x || 0)*1000)/1000;
  let active=false, pending=null, crowd=null, damage=null, drops=null, clock=null, input={}, seq=0, claim=0;
  let lastCar=null, tick=0;
  const driverKey = id => 'remote:'+id;

  function unreserve(rp) {
    if (!rp?.reserved) return;
    const v=rp.reserved;
    if(rp.holdSeat){
      delete v.holds[rp.holdSeat];
      v.doorAngles[rp.holdSeat]=0;
    }else{
      v.reserved=null;
      v.boarding=false;
      v.doorFraction=0;
    }
    rp.holdSeat=0;
    rp.reserved=null;
  }

  function release(rp) {
    unreserve(rp);
    if (!rp?.car) return;
    const v=rp.car;
    if (v.driver===driverKey(rp.id)) {
      v.driver=null;
      v.remoteInput=null;
      v.doorOpenTimer=0.6;
    }
    if(rp.seat && v.riders[rp.seat]===rp.id){
      delete v.riders[rp.seat];
      v.doorAngles[rp.seat]=0;
    }
    rp.car=null;
    rp.seat=0;
  }

  function drive(rp, msg) {
    if (!Number.isSafeInteger(msg.seq) || msg.seq<=(rp.ack||0)) return;
    rp.ack=msg.seq;
    const id=msg.veh?.id;
    // Allocate only on the host. A client may have seen a free driver
    // seat in an older snapshot while another player was approaching it.
    const held=rp.reserved, slot=rp.holdSeat;
    if (held && (held.id!==msg.board || held.destroyed || id)) unreserve(rp);
    if (rp.car && (rp.car.id!==id || rp.car.destroyed)) release(rp);
    if (msg.dead) { release(rp); return; }
    const door=Number.isFinite(msg.door)?Math.max(0,Math.min(1,msg.door)):0;
    if (!rp.car && (id || msg.board)) {
      const v=GTA.Vehicles.getList().find(v=>v.id===(id||msg.board));
      const prev=rp.state;
      if (!v || !prev || v.destroyed || !Number.isFinite(prev.x+prev.y+prev.z) ||
          Math.hypot(v.x-prev.x,v.y-prev.y,v.z-prev.z)>12) return;
      const seat=held===v?slot:GTA.Vehicles.freeSeat(v);
      if(seat<0)return;
      if(!id){
        rp.reserved=v;
        rp.holdSeat=seat;
        if(seat){
          v.holds[seat]=rp.id;
          v.doorAngles[seat]=door;
        }else{
          v.reserved=rp.id;v.boarding=true;v.doorFraction=door;
        }
        return;
      }
      rp.car=v;
      rp.seat=seat;
      if(seat)v.riders[seat]=rp.id;
      else{
        GTA.NPCs.ejectDriver(v);
        v.npcDriver=v.npcPilot=null;
        v.driver=driverKey(rp.id);
        v.entered=true;
      }
    }
    if(!rp.car)return;
    if(rp.seat){
      rp.car.doorAngles[rp.seat]=msg.board===id?door:0;
      return;
    }
    const v=rp.car, controls=msg.controls || {};
    const axis=k=>Number.isFinite(controls[k])?Math.max(-1,Math.min(1,controls[k])):0;
    v.remoteInput={throttle:axis('throttle'),steer:axis('steer'),pitch:axis('pitch'),
      roll:axis('roll'),handbrake:!!controls.handbrake,fire:!!controls.fire,
      wheelie:!!controls.wheelie,leanForward:!!controls.leanForward};
    v.sirenOn=!!msg.veh.siren;
    v.headlightsOn=!!msg.veh.headlights;
    v.gearDown=!!msg.veh.gear;
    v.windowBroken ||= !!msg.veh.broken;
  }

  function request(player) {
    const v=player.vehicle;
    if (lastCar!==v) { lastCar=v; claim=seq+1; }
    const board=GTA.Boarding.vehicle?.();
    return {seq:++seq,board:board?.netId || 0,door:board?.doorAngles[GTA.Boarding.seat?.()] || board?.doorFraction || 0,controls:v&&!player.seat?{...input}:null};
  }

  let lastCount=-1;
  function snapshot(hostId) {
    const vehicles=GTA.Vehicles.getList().map(v=>{
      const owner=v.driver==='player'?hostId:v.remoteInput?v.driver.slice(7):null;
      const flags=+!!v.destroyed | (!!v.sirenOn<<1) | (!!v.headlightsOn<<2) |
        (!!v.gearDown<<3) | (!!v.windowBroken<<4) | (!!v.braking<<5) | (!!v.windshieldBroken<<6) | (!!v.tipping<<7);
      return [v.id,v.type,v.color,owner,flags,...fields.map(k=>round(v[k]))];
    });
    const slow=tick++%3===0;
    const count=GTA.NPCs.exteriorCount();
    const changed=lastCount!==count;
    lastCount=count;
    const seats=[],riders=[];
    const impacts=[];
    for (const v of GTA.Vehicles.getList()) {
      if (v.boarding) seats.push([v.id,v.reserved||hostId,v.doorFraction||0]);
      for(let i=1;i<v.riders.length||i<v.holds.length;i++){
        const holder=v.riders[i]||v.holds[i];
        if(holder)riders.push([v.id,i,holder==='player'?hostId:holder,!!v.riders[i],v.doorAngles[i]||0]);
      }
      if (v.dents || v.lastGlass || v.lastThrow) impacts.push([v.id,v.dents||[],v.lastGlass||null,v.lastThrow||null]);
    }
    return {vehicles,clock,impacts,seats,riders,drops:slow?GTA.Weapons.packDrops():null,crowd:slow||changed?GTA.NPCs.packCrowd():null,
      damage:slow?GTA.World.packDamage():null};
  }

  function receive(packet, self, ack) {
    if (!packet || !Array.isArray(packet.vehicles)) return;
    pending={packet,self,ack};
    if (packet.crowd) crowd=packet.crowd;
    if (packet.damage) damage=packet.damage;
    if (packet.drops) drops=packet.drops;
    clock=packet.clock;
  }

  function dismount(p) {
    GTA.Boarding.cancel();
    if (!p.vehicle) return;
    if(p.seat)delete p.vehicle.riders[p.seat];
    else if(p.vehicle.driver==='player')p.vehicle.driver=null;
    p.seat=0;
    GTA.Audio?.setRadioOff?.();
    p.vehicle=null;
    p.rig.root.visible=true;
    p.rig.root.scale.setScalar(1);
    p.rig.root.rotation.set(0,p.yaw,0);
    p.y=GTA.World.getTerrainHeight(p.x,p.z);
    p.vx=p.vy=p.vz=0;
  }

  function clear(p) {
    dismount(p);
    GTA.NPCs.clearExterior();
    GTA.Weapons.readDrops([]);
    for (const v of [...GTA.Vehicles.getList()]) GTA.Vehicles.remove(v);
    cars.clear();
  }

  function step(dt,p,hour) {
    if (!pending && !active) return hour;
    if (!active) { clear(p); active=true; }
    if (damage) { GTA.World.receiveDamage(damage); damage=null; }
    if (drops) { GTA.Weapons.readDrops(drops); drops=null; }
    if (pending) {
      const {packet,self,ack}=pending;
      const live=new Set();
      const passengers=new Map();
      for(const [id,i,peer,seated,angle] of packet.riders||[]){
        if(!passengers.has(id))passengers.set(id,[]);
        passengers.get(id).push({i,peer,seated,angle});
      }
      let budget=5, complete=true;
      for (const row of packet.vehicles) {
        const [id,type,color,owner,flags,x,y,z,yaw]=row;
        live.add(id);
        let v=cars.get(id);
        if (!v) {
          if (budget--<=0 && !owner) { complete=false; continue; }
          v=GTA.Vehicles.spawn(type,x,z,yaw,{color,y});
          v.netId=id;
          cars.set(id,v);
        }
        v.assignedSeat=null;
        v.riders.length=0;
        const localDoor=GTA.Boarding.vehicle?.()===v?GTA.Boarding.seat?.():0;
        for(let i=1;i<v.holds.length;i++)if(i!==localDoor){
          delete v.holds[i];v.doorAngles[i]=0;
        }
        let mine=owner===self?0:-1;
        for(const {i,peer,seated,angle} of passengers.get(id)||[]){
          if(peer===self){
            if(seated)mine=i;
            else v.assignedSeat=i;
          }
          if(seated)v.riders[i]=peer===self?'player':peer;
          else v.holds[i]=peer===self?'player':peer;
          if(peer!==self)v.doorAngles[i]=angle;
        }
        if (p.vehicle===v && lastCar===v && ack>=claim && !(flags&1)){
          if(mine<0)dismount(p);
          else p.seat=mine;
        }
        if (p.vehicle===v && !p.seat)v.driver='player';
        else {
          v.driver=owner && owner!==self?driverKey(owner):v.replicaDriver||null;
          v.sirenOn=!!(flags&2);
          v.headlightsOn=!!(flags&4);
          v.gearDown=!!(flags&8);
        }
        if (!v.destroyed && (flags&1)) GTA.Vehicles.applyVehicleDamage(v,v.hp,GTA.Weapons.particles,true);
        v.reserved=null;
        v.remoteDoor=0;
        if (!v.boarding) v.windowBroken=!!(flags&16);
        v.braking=!!(flags&32);
        v.windshieldBroken=!!(flags&64);
        v.replicaTipping=!!(flags&128);
        v.target=row;
        for (let i=6;i<fields.length;i++) v[fields[i]]=row[i+5];
      }
      for (const [id,v] of cars) if (!live.has(id)) {
        if (p.vehicle===v || GTA.Boarding.vehicle?.()===v) dismount(p);
        GTA.Vehicles.remove(v);
        cars.delete(id);
      }
      for (const [id,peer,fraction] of packet.seats) {
        const v=cars.get(id);
        if(v && peer===self)v.assignedSeat=0;
        if (v && peer!==self) { v.reserved=peer; v.remoteDoor=fraction; }
      }
      for (const [id,hits,contact,shot] of packet.impacts) {
        const v=cars.get(id);
        if(v&&shot&&v.throwNum!==shot.num){
          v.throwNum=shot.num;
          if(p.vehicle===v)v.pendingThrow=shot;
        }
        if (!v || v.destroyed) continue;
        v.dentCount ||= 0;
        while (v.dentCount<hits.length) {
          GTA.Vehicles.applyDent(v,...hits[v.dentCount++]);
          if (p.vehicle===v) GTA.Audio.playCrash(.55);
        }
        if (contact && v.contactNum!==contact.num) {
          v.contactNum=contact.num;
          if (p.vehicle===v) v.pendingContact=contact;
        }
      }
      if (complete) pending=null;
    }
    const blend=1-Math.exp(-30*dt);
    for (const v of cars.values()) {
      const row=v.target;
      const t=Math.hypot(row[5]-v.x,row[6]-v.y,row[7]-v.z)>8?1:blend;
      for (let i=0;i<6;i++) {
        const k=fields[i];
        v[k]=(i<3?GTA.Math.lerp:GTA.Math.lerpAngle)(v[k],row[i+5],t);
      }
    }
    if (crowd && GTA.NPCs.readCrowd(crowd,cars)) crowd=null;
    return clock ?? hour;
  }

  function reset(scene,p) {
    if (active && scene && p) {
      clear(p);
      GTA.Vehicles.init(scene);
    }
    active=false;
    pending=crowd=damage=drops=clock=lastCar=null;
    seq=claim=tick=0;
  }
  return {dismount,release,unreserve,drive,request,snapshot,receive,step,reset,car:id=>cars.get(id),
    get active(){return active;}, controls:c=>{input=c;}, setHour:h=>{clock=h;}};
})();
