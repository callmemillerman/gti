// node tests/coop.cjs — independent game contexts over an in-memory PeerJS link.
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const vm=require('node:vm'), fs=require('node:fs');
const THREE=require('../vendor/three.min.js');
const peers=new Map();
class Peer extends EventEmitter {
  constructor(id='guest'+peers.size) {
    super();
    this.id=id;
    peers.set(id,this);
    queueMicrotask(()=>this.emit('open',id));
  }
  connect(id) {
    const a=new EventEmitter(),b=new EventEmitter();
    a.open=b.open=true;
    a.peer=id; b.peer=this.id;
    a.send=d=>b.emit('data',structuredClone(d));
    b.send=d=>a.emit('data',structuredClone(d));
    this.other=b;
    peers.get(id).emit('connection',b);
    queueMicrotask(()=>a.emit('open'));
    return a;
  }
  destroy() { this.other?.emit('close'); peers.delete(this.id); }
}
function game() {
  const ctx=new Proxy({width:60},{get:(t,k)=>t[k]||(()=>ctx)});
  const env=vm.createContext({THREE,Peer,console,performance,setInterval,clearInterval,setTimeout,clearTimeout,
    document:{getElementById:()=>null,createElement:()=>({getContext:()=>ctx})}});
  env.window=env;env.addEventListener=()=>{};
  for (const name of ['math','character','vehicles','weapons','npcs','shared-world','coop','festival']) {
    vm.runInContext(fs.readFileSync(require.resolve('../js/'+name+'.js'),'utf8'),env,{filename:name});
  }
  const g=env.GTA,scene=new THREE.Scene();
  g.World={BLOCK_SIZE:160,ISLAND_HALF:8046,MILITARY_BASE:{cx:4000,cz:3000},
    getTerrainHeight:()=>2,getBaseTerrainHeight:()=>2,getDriveHeight:()=>2,
    getElevatedDeckInfo:()=>null,getSurfaceType:()=>'asphalt',getTerrainNormal:()=>({x:0,z:0}),
    getBuildingsNear:()=>[],resolveBuildingCollision:(x,z)=>({hit:false,x,z}),getDistrictName:()=>'test',
    packDamage:()=>({}),receiveDamage:()=>{}};
  g.Visibility={inView:()=>true};
  g.Performance={counts:{vehicles:0,pairs:0,poses:0}};
  g.Wrecks={dispose(){},ignite(){}};
  g.Audio={playCrash(){},playExplosion(){},playPickup(){}};
  g.Weapons.init(scene);
  g.Boarding={cancel(){}};
  g.Interiors={isActive:()=>false};
  g.Models={isRealistic:()=>false};
  g.NPCs.init(scene);g.Vehicles.init(scene);g.Coop.init(scene);
  const player={x:0,y:2,z:0,vx:0,vz:0,yaw:0,hp:100,cash:0,rig:g.Character.createHumanoid()};
  const boarding=()=>{
    vm.runInContext(fs.readFileSync(require.resolve('../js/boarding.js'),'utf8'),env);
    Object.assign(g.Audio,{playDoor(){},setRadioOff(){}});
    g.HUD={showToast(){}};
  };
  function space(){
    boarding();
    const hud={},keys={};
    env.Math=Object.create(Math);
    env.document.getElementById=id=>id==='flight-hud'?hud:null;
    env.document.body={classList:{add(){},remove(){}}};
    g.Story={isActive:()=>false};
    Object.assign(g.Audio,{updateEngine(){},updateSiren(){}});
    vm.runInContext(fs.readFileSync(require.resolve('../js/space.js'),'utf8'),env);
    const axes=[0,0,0,0];
    env.navigator={getGamepads:()=>[{axes}]};
    let state;
    g.SpaceView={create:()=>({ground(s){state=s;}})};
    g.Space.init(scene,player,keys);
    Object.assign(player,g.Space.pad,{grounded:true});
    return {hud,keys,axes,crew:()=>state.crew,roll:v=>env.Math.random=()=>v,press(code){
      g.Space.key({code,preventDefault(){}},0,false);
      keys[code]=false;
    }};
  }
  return {g,player,boarding,space,send:()=>g.Coop.update(.05,player),
    step:()=>g.SharedWorld.step(.05,player,12),
    physics:()=>g.Vehicles.updateAll(.05,1,{},null,null,0,0,0)};
}
(async()=>{
  {
    const c=game(),car=c.g.Vehicles.spawn('sedan',0,0,Math.PI/4);
    c.physics();
    const z=Math.cos(car.yaw)*4,x=Math.sin(car.yaw)*4;
    const p={x,y:2,z,vx:x*15,vz:z*15,vy:0};
    c.g.Vehicles.resolvePersonCollision(p,-x,-z);
    assert(p.x*Math.sin(car.yaw)+p.z*Math.cos(car.yaw)<=-car.spec.l/2-.37,'a fast walk cannot tunnel through a parked car');
    assert(Math.hypot(p.vx,p.vz)<.001,'contact removes motion into the car');
    const roof=car.y+car.spec.h;
    const jumper={x:0,y:roof-.04,z:0,vy:-2};
    assert.equal(c.g.Vehicles.personSupportHeight(jumper,roof+.1),roof,'a falling character can land on a car');
    const above={x,y:roof+1,z,vx:x,vz:z};
    c.g.Vehicles.resolvePersonCollision(above,-x,-z);
    assert.equal(above.x,x,'characters above the roof clear the car');

    const rig=c.player.rig;
    for(const state of ['tumble','dead']){
      c.g.Character.updateAnimation(rig,.05,{state:'idle'});
      assert.equal(rig.ragdollMotion,null);
      c.g.Character.updateAnimation(rig,.05,{state,grounded:true});
      assert(Math.abs(rig.ragdollMotion.pitch)>.05,state+' starts ragdoll without a prior collision');
    }

    car.roll=1.4;car.tipping={pitch:0,roll:1,age:0};car.vx=8;
    for(let i=0;i<85;i++)c.physics();
    assert(car.tipping?.settled&&Math.abs(car.roll-Math.PI/2)<.001,'an overturned vehicle comes to rest on its side');
    assert.equal(Math.hypot(car.vx,car.vz),0);
    console.log('Solid car contact, roof support, automatic ragdolls and stable overturned vehicles passed');
  }
  {
    const measure=speed=>{
      const c=game(),traffic=c.g.Vehicles.spawn('sedan',0,-4,0);
      traffic.vz=speed;
      Object.assign(c.player,{x:0,y:2,z:0,vx:0,vy:0,vz:0,grounded:true,tumbleTimer:0});
      c.physics();
      const hit=c.g.Vehicles.findPersonImpact(c.player,0,0,.05);
      assert.equal(hit?.vehicle,traffic,'AI traffic can hit a player on foot');
      c.g.Vehicles.applyPersonImpact(c.player,hit);
      const velocity=c.player.vz;
      assert(Math.abs(velocity-traffic.vz)<.1,'straight impact carries the incoming vehicle velocity');
      assert(c.player.tumbleTimer>0&&!c.player.grounded);
      c.g.Character.updateAnimation(c.player.rig,.05,{state:'tumble',grounded:false});
      assert(Math.abs(c.player.rig.ragdollMotion.pitch)>.05,'impact animates the ragdoll');
      assert.equal(c.g.Vehicles.findPersonImpact(c.player,0,0,.05),null,'the same overlap does not repeatedly launch the player');
      c.player.y=12;
      c.player.tumbleTimer=0;
      assert.equal(c.g.Vehicles.findPersonImpact(c.player,0,0,.05),null,'traffic does not hit an actor above the vehicle');
      return velocity;
    };
    assert(measure(50)>measure(30)*1.5,'harder hits transfer more velocity');
    const c=game(),traffic=c.g.Vehicles.spawn('sedan',0,-6,0),target=c.g.Vehicles.spawn('sedan',0,0,0);
    traffic.vz=48;
    target.driver='player';
    c.physics();
    assert(target.vz>15&&target.impactStun>0,'traffic transfers momentum to an occupied player vehicle');
    assert(!target.tipping&&!target.lastThrow,'a rear impact stays grounded without ejecting a slow occupant');
    console.log('Traffic impacts transfer velocity to players on foot and in vehicles');
  }
  {
    const c=game(), terrain=(x,z)=>2+.26*Math.sin(z*Math.PI);
    Object.assign(c.g.World,{getTerrainHeight:terrain,getDriveHeight:terrain,getBaseTerrainHeight:terrain,
      getSurfaceType:()=>'dirt'});
    const car=c.g.Vehicles.spawn('sedan',0,0,0);
    car.driver='player';
    car.vz=33;
    car.throttleSmooth=1;
    const controls={throttle:-1,steer:.4};
    for(let i=0;i<14;i++){
      c.g.Vehicles.updateAll(1/60,i/60,controls,null,null);
      assert(Math.abs(car.y-terrain(car.x,car.z))<.01 && car.vy===0,'small ripples preserve wheel contact');
    }
    assert(Math.hypot(car.vx,car.vz)<23,'brakes bite immediately on rough terrain');
    assert(car.yaw>.025,'steering still works while braking over bumps');
    c.g.World.getDriveHeight=()=>-5;
    c.g.Vehicles.updateAll(1/60,1,{},null,null);
    c.g.Vehicles.updateAll(1/60,2,{},null,null);
    assert(car.vy<0 && car.y>-5,'large drops still use freefall');

    const jump=game(),rampHeight=(x,z)=>2+.55*Math.max(0,Math.min(z,14));
    Object.assign(jump.g.World,{getTerrainHeight:rampHeight,getDriveHeight:rampHeight,getBaseTerrainHeight:rampHeight});
    const jumper=jump.g.Vehicles.spawn('sedan',0,0,0);
    jumper.driver='player';
    jumper.vz=40;
    let launched=false;
    for(let i=0;i<32;i++){
      jump.g.Vehicles.updateAll(1/60,i/60,{throttle:1},null,null);
      if(jumper.vy>3)launched=true;
    }
    assert(launched,'a sustained ramp can still launch a fast car');
    console.log('Rough terrain braking, steering, wheel contact, cliff freefall and ramp jumps passed');
  }
  {
    const wall={id:344,x:0,z:8,baseY:2,w:36,d:8,h:40,windows:[{}]};
    for(const [type,speed,thrown] of [['sedan',14,false],['sedan',62,false],['sports',104,false],['sports',108,true],['bicycle',4,true],['sport_bike',5,true],['tank',42,false]]){
      const c=game(),v=c.g.Vehicles.spawn(type,0,0,0);
      c.g.World.getBuildingsNear=()=>[wall];
      v.vz=speed;
      for(let i=0;i<32&&!v.tipping;i++)c.physics();
      assert.equal(!!v.lastThrow,thrown,type+' ejection');
      if(v.category==='car'){
        assert(!v.tipping&&Math.abs(v.pitch)<.2&&v.vy===0,type+' frontal impact');
        if(thrown)assert(v.lastThrow.contact&&v.lastThrow.vz>15);
      }
    }
    for(const yaw of [0,Math.PI,Math.PI/2]){
      const c=game(),striker=c.g.Vehicles.spawn('sports',0,-6,0);
      const target=c.g.Vehicles.spawn('sedan',0,0,yaw);
      striker.vz=76;
      c.physics();
      assert(!target.lastThrow,'stationary occupants stay inside');
      assert(!striker.tipping,'striker stays upright');
      if(yaw===Math.PI/2)assert(target.tipping,'hard broadside can roll a car');
      else assert(!target.tipping&&target.vy===0,'front and rear hits stay grounded');
    }
    for(const type of ['heli','plane','jet','sedan','tank','dirt_bike']){
      const c=game(),v=c.g.Vehicles.spawn(type,0,0,0,{y:34});
      for(let i=0;i<20;i++)c.physics();
      assert(Math.abs(v.vy+9.81)<.1,type+' freefall '+v.vy);
      assert(Math.abs(v.y-29.095)<.35);
      if(['heli','plane','jet'].includes(type)){
        let bank=0;
        for(let i=0;i<55;i++){c.physics();bank=Math.max(bank,Math.abs(v.roll));}
        assert(bank>Math.PI/2,type+' hard landing rollover');
      }
    }
    console.log('Crash thresholds, bike falls, rollover and freefall passed');
  }
  {
    const host=game(),crew=[game(),game()];
    const room=await host.g.Coop.hostLobby();
    const car=host.g.Vehicles.spawn('sports',0,0,0);
    for(const c of crew){
      await c.g.Coop.joinLobby(room.code);
      host.send();for(let i=0;i<6;i++)c.step();
      c.send();
      c.player.vehicle=c.g.SharedWorld.car(car.id);
      c.player.vehicle.driver='player';
      c.send();
    }
    host.send();for(const c of crew)c.step();
    assert.equal(crew[1].player.seat,1);
    host.g.World.getBuildingsNear=()=>[{id:123,x:0,z:8,baseY:2,w:36,d:8,h:40,windows:[{}]}];
    car.vz=110;
    host.physics();host.send();
    for(const c of crew){
      c.step();c.physics();
      assert.equal(c.player.vehicle.throwNow?.num,1);
      assert.equal(c.player.vehicle.throwNow.contact.speed,car.lastThrow.contact.speed);
      assert(c.player.vehicle.windshieldBroken);
    }
    host.send();
    for(const c of crew){
      c.step();c.physics();
      assert(!c.player.vehicle.throwNow);
      c.g.Coop.leaveLobby();
    }
    host.g.Coop.leaveLobby();
    console.log('Driver and passenger received matching one-shot ejections');
  }
  const h=game(),a=game(),b=game();
  const {code}=await h.g.Coop.hostLobby();
  await a.g.Coop.joinLobby(code);
  const car=h.g.Vehicles.spawn('sedan',0,0,0,{color:0x123456});
  const other=h.g.Vehicles.spawn('sports',0,8,0);
  h.g.SharedWorld.setHour(18);
  h.send();
  for(let i=0;i<6;i++) assert.equal(a.step(),18);
  await b.g.Coop.joinLobby(code);
  h.send();
  for(let i=0;i<6;i++) b.step();
  a.send();b.send();
  a.g.Boarding.vehicle=()=>a.g.SharedWorld.car(car.id);
  a.send();h.send();b.step();
  assert(car.boarding);
  assert(b.g.SharedWorld.car(car.id).reserved);
  a.g.Boarding.vehicle=()=>null;
  a.send();
  assert(!car.boarding);
  for (const c of [a,b]) {
    c.send();
    const v=c.g.SharedWorld.car(car.id);
    assert.equal(v.color,car.color);
    assert.notEqual(v.id,car.id);
    c.player.vehicle=v;v.driver='player';
    c.g.SharedWorld.controls({throttle:1});
    c.send();
  }
  h.send();a.step();b.step();
  assert.equal(b.player.vehicle,b.g.SharedWorld.car(car.id));
  assert.equal(b.player.seat,1);
  assert.equal(car.driver,'remote:'+a.g.Coop.getStatus().peerId);
  for(let i=0;i<45;i++) {
    h.physics();h.send();
    for(const c of [a,b]) { c.step(); c.physics(); c.send(); }
  }
  assert(other.z>8);
  for(const c of [a,b]) for(const v of [car,other]) {
    const copy=c.g.SharedWorld.car(v.id);
    assert(Math.abs(copy.hp-v.hp)<.001);
    assert(Math.abs(copy.vz-v.vz)<.001);
    assert(Math.abs(copy.z-v.z)<1);
  }
  b.player.vehicle=null; b.player.seat=0; b.send(); h.send(); a.step(); b.step();
  assert.equal(car.riders[1],undefined);
  assert.equal(car.driver,"remote:"+a.g.Coop.getStatus().peerId);
  h.g.Vehicles.applyVehicleDamage(other,5000);
  h.send();b.step();
  assert(b.g.SharedWorld.car(other.id).destroyed);
  h.g.Vehicles.remove(other);
  h.send();b.step();
  assert(!b.g.SharedWorld.car(other.id));
  const row=[501,'civ',0,150,200,250,0,55,'wander','fists','walk'];
  h.g.NPCs.readCrowd([row],new Map());
  h.g.Weapons.spawnWorldPickup('cash',0,2,0,75);
  for(let i=0;i<3;i++){h.send();b.step();}
  b.g.NPCs.update(.05,1,b.player,0,()=>{});
  assert.equal(b.g.NPCs.getActiveList()[0].x,1.5);
  const drop=b.g.Weapons.packDrops()[0][0];
  b.g.Coop.sendEvent({kind:'claimDrop',id:drop});
  b.g.Coop.sendEvent({kind:'claimDrop',id:drop});
  assert.equal(b.player.cash,75);
  h.g.NPCs.clearExterior();
  h.send();b.step();
  assert.equal(b.g.NPCs.exteriorCount(),0);
  a.g.Coop.leaveLobby();
  assert.equal(car.driver,null);
  assert.equal(a.g.SharedWorld.active,false);
  b.g.Coop.leaveLobby();
  h.g.Coop.leaveLobby();

  // Four simultaneous F presses, including the host. Exercise the actual
  // door timelines, reservation arbitration and in-memory packet exchange.
  const party=[game(),game(),game(),game()];
  const [host,...guests]=party;
  for(const c of party)c.boarding();
  const lobby=await host.g.Coop.hostLobby();
  const sedan=host.g.Vehicles.spawn('sedan',0,0,0);
  sedan.entered=true;
  for(const c of guests)await c.g.Coop.joinLobby(lobby.code);
  function advance(count){
    for(let i=0;i<count;i++){
      for(const c of party)if(c.g.Boarding.active())c.g.Boarding.update(.05,c.player,()=>{});
      for(const c of guests)c.send();
      host.send();
      for(const c of guests)c.step();
    }
  }
  advance(8);
  for(const c of party){
    const v=c===host?sedan:c.g.SharedWorld.car(sedan.id);
    v.entered=true;
    c.player.x=-2;
    c.g.Boarding.begin(c.player,v);
  }
  advance(110);
  assert.deepEqual(party.map(c=>c.player.seat),[0,1,2,3]);
  for(const c of party){
    const v=c.player.vehicle;
    assert(v);
    assert.equal(c.g.Vehicles.freeSeat(v),-1);
    const seat=c.g.Vehicles.getSeatTransform(v,c.player.seat);
    assert.equal(Math.sign(seat.x),c.player.seat%2?-1:1);
  }
  assert.equal(sedan.driver,'player');
  assert(!sedan.remoteInput);
  host.g.Boarding.begin(host.player,sedan,true);
  advance(40);
  assert(host.player.x>sedan.spec.w/2);
  assert.equal(sedan.driver,null);
  assert(guests.every(c=>c.player.vehicle));
  for(const c of guests)c.g.Coop.leaveLobby();
  assert(!sedan.riders.some(Boolean));
  host.g.Coop.leaveLobby();
  // Concurrent boarding, chat and host-only moderation in a six-player room.
  const crew=Array.from({length:6},game);
  const [pilot,...riders]=crew;
  for(const c of crew)c.boarding();
  const room=await pilot.g.Coop.hostLobby('Pilot');
  const heli=pilot.g.Vehicles.spawn('heli',0,0,0);
  for(const c of riders)await c.g.Coop.joinLobby(room.code,'Guest');
  function fly(n){
    while(n--){
      for(const c of crew)if(c.g.Boarding.active())c.g.Boarding.update(.05,c.player,()=>{});
      for(const c of riders)c.send();
      pilot.send();
      for(const c of riders)c.step();
    }
  }
  fly(8);
  for(const c of crew)c.g.Boarding.begin(c.player,c===pilot?heli:c.g.SharedWorld.car(heli.id));
  fly(120);
  assert.deepEqual(crew.map(c=>c.player.seat),[0,1,2,3,4,5]);
  for(const c of crew)assert.equal(c.g.Vehicles.freeSeat(c.player.vehicle),-1);
  const admin=pilot.g.Coop,guest=riders[0].g.Coop;
  guest.sendChat('hello lobby');
  for(const c of crew)assert.match(c.g.Coop.getChat().at(-1),/#1 Guest.*hello lobby/);
  admin.sendChat('copy');
  assert.match(guest.getChat().at(-1),/HOST Pilot.*copy/);
  guest.sendChat('/kick 2');
  assert.equal(admin.getRoster().length,6);
  const channel=peers.get(guest.getStatus().peerId).other;
  channel.emit('data',{type:'admin',action:'move',x:111,z:222});
  assert.notEqual(pilot.player.x,111);
  admin.sendChat('/mute 2');
  riders[1].g.Coop.sendChat('muted text');
  assert(!admin.getChat().some(m=>m.includes('muted text')));
  admin.sendChat('/bring 1');
  assert.equal(riders[0].player.vehicle,null);
  assert.equal(riders[0].player.x,pilot.player.x+3);
  fly(3);
  assert(!heli.riders[1]);
  admin.sendChat('/tp 2 1');
  assert.equal(riders[1].player.x,riders[0].player.x+3);
  admin.sendChat('/heal 2');
  assert.equal(riders[1].player.armor,100);
  admin.sendChat('/kick 3');
  assert(!riders[2].g.Coop.joined);
  assert(!heli.riders[3]);
  admin.sendChat('/ban 5');
  const banned=riders[4].g.Coop;
  assert(!banned.joined);
  await assert.rejects(banned.joinLobby(room.code,'Different name'),/Banned/);
  admin.sendChat('/unban 5');
  await banned.joinLobby(room.code);
  assert(banned.joined);
  for(const c of crew.slice().reverse())c.g.Coop.leaveLobby();
  const {g,player}=game();
  for(const [type,count] of Object.entries({tank:4,attack_heli:4,plane:4,jet:2,swat_van:6,sport_bike:2,dirt_bike:2})){
    const v=g.Vehicles.spawn(type,0,0,.6);
    assert.equal(g.Vehicles.seatCount(v),count);
    const seats=new Set();
    for(let i=0;i<count;i++){
      const t=g.Vehicles.getSeatTransform(v,i);
      seats.add([t.x,t.y,t.z].join());
    }
    assert.equal(seats.size,count);
    g.Vehicles.remove(v);
  }
  const target=g.Vehicles.spawn('sedan',0,0,0);
  g.Interiors.getActiveBuildingId=()=>null;
  player.vehicle=target;
  for(let i=1;i<=6;i++){
    g.Weapons.fireProjectile({x:0,y:3,z:0,dx:0,dy:0,dz:1,speed:0,dmg:95,owner:'cop',explosive:true});
    g.Weapons.update(.01,i,player);
    assert.equal(target.hp,300-i*95*.45);
    assert(!target.destroyed);
  }
  console.log('Six-player helicopter, chat, host moderation, seat layouts and police damage passed');

  // Two opt-in runners, a spectator, a forged score and a disconnect.
  const fest=[game(),game(),game()];
  const [leader,runner,observer]=fest;
  for(const c of fest){
    c.boarding();
    c.player.grounded=true;
    c.g.Festival.init(new THREE.Scene());
  }
  const arena=await leader.g.Coop.hostLobby('Leader');
  await runner.g.Coop.joinLobby(arena.code,'Runner');
  await observer.g.Coop.joinLobby(arena.code,'Spectator');
  const cam=new THREE.PerspectiveCamera();
  function rounds(count){
    for(let i=0;i<count;i++){
      for(const c of fest){
        c.g.Festival.update(.05,c.player,cam,0);
        c.send();
      }
    }
  }
  const L=leader.g.Festival,B=runner.g.Festival;
  L.open(0,leader.player,0);
  assert(B.invited);
  B.key('KeyZ',runner.player,0);
  rounds(10);
  assert(Math.abs(runner.player.z-4860)<5);
  assert.equal(observer.player.z,0);
  runner.g.Coop.festivalSend({state:{stage:'results',players:[{score:999}]}});
  L.key('KeyZ',leader.player,0);
  rounds(65);
  // Gold gem at +10 on the arena X axis, collected by the guest.
  runner.player.x=-4690;runner.player.z=4860;
  rounds(24);
  runner.player.x=-4700;
  rounds(890);
  assert(runner.player.cash>=800);
  assert.equal(observer.player.cash,0);
  const award=runner.player.cash;
  rounds(120);
  assert.equal(runner.player.cash,award);
  assert(!L.active&&!B.active);
  assert.equal(runner.player.z,0);
  L.open(1,leader.player,0);
  B.key('KeyZ',runner.player,0);
  rounds(12);
  L.key('KeyZ',leader.player,0);
  rounds(65);
  leader.g.Coop.leaveLobby();
  // Simulate host link closure on the client side of the in-memory transport.
  runner.g.Coop.leaveLobby();
  assert(!B.active);
  assert.equal(runner.player.z,0);
  observer.g.Coop.leaveLobby();
  console.log('Festival invitation, shared pickups, payouts, spectator and lobby cleanup passed');
  {
    const base=game(),pilot=game(),friend=game(),earth=game();
    const group=[base,pilot,friend,earth], [host,first,second]=group.map(c=>c.space());
    const lobby=await base.g.Coop.hostLobby();
    for(const c of group.slice(1)){await c.g.Coop.joinLobby(lobby.code);c.send();}
    function fly(n=4){
      for(let i=0;i<n;i++)for(const c of group)c.g.Space.update(.05);
    }
    first.press('KeyF');second.press('KeyF');host.press('KeyF');fly();
    assert.match(first.hud.textContent,/PILOT.*3 crew/);
    assert(!earth.g.Space.active);
    host.press('Space');fly();
    assert.equal(base.g.Space.phase,'pad');
    first.press('Space');fly(185);
    assert.equal(friend.g.Space.phase,'orbit');
    host.roll(.049);
    first.press('Enter');fly();
    assert.equal(friend.g.Space.phase,'inspection');
    second.press('Enter');first.press('ArrowRight');fly();
    assert.equal(base.g.Space.phase,'inspection');
    for(let i=0;i<4;i++)first.press('ArrowLeft');
    host.roll(.05);
    first.press('Enter');fly(85);
    // Drift away, then let the assist recover both axes without autopilot.
    first.keys.KeyD=true;fly(12);first.keys.KeyD=false;fly(88);
    assert.match(first.hud.textContent,/Centered/);
    first.press('KeyL');fly(420);
    assert.equal(friend.g.Space.phase,'surface');
    // An off-diagonal stick angle should survive the guest-to-host input path.
    second.axes[0]=.38;second.axes[1]=.84;fly(6);
    const rider=host.crew()[1];
    assert(Math.abs(rider.dx/rider.dz-.38/.84)<.01);
    second.axes.fill(0);
    second.press('KeyV');second.keys.KeyQ=true;fly(24);
    assert.match(second.hud.textContent,/Exit Lunar buggy/);
    second.keys.KeyQ=false;second.press('KeyV');fly();
    // Cross the pad on its east side to collect the first moonstone.
    first.keys.KeyD=true;fly(13);first.keys.KeyD=false;
    first.keys.KeyW=true;fly(48);first.keys.KeyW=false;fly();
    first.press('KeyE');fly();
    assert.match(second.hud.textContent,/Moonstone  1\/8/);
    pilot.g.Coop.leaveLobby();fly();
    assert.match(second.hud.textContent,/F  Board/);
    second.press('KeyF');second.press('Space');fly();
    assert.equal(base.g.Space.phase,'surface');
    host.press('KeyF');fly();second.press('Space');fly(185);
    assert.match(second.hud.textContent,/PILOT/);
    second.press('ArrowLeft');second.press('ArrowLeft');second.press('Enter');fly(85);
    second.press('KeyL');fly(450);
    assert.equal(base.player.cash,1000);assert(friend.player.cash>=1300);
    assert.equal(earth.player.cash,0);
    host.press('KeyF');host.press('Space');fly(185);host.press('Enter');fly(235);
    assert.equal(base.g.Space.phase,'crash');fly(90);
    assert.equal(base.g.Space.phase,'pad');assert.equal(base.player.cash,1000);
    for(const c of group)c.g.Coop.leaveLobby();
    console.log('Rocket crew, shared exploration, pilot handoff, landing and crash passed');
  }
  console.log('Co-op replication and simultaneous four-seat boarding passed');
})().catch(e=>{console.error(e);process.exit(1)});
