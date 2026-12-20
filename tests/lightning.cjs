// Local and replicated strikes use the same visual pool.
const assert=require('node:assert/strict');
global.window=global;
global.THREE=require('../vendor/three.min.js');
global.location={protocol:'file:'};
global.document={getElementById:()=>null};
global.addEventListener=()=>{};
let audio=0,events=0;
const hits=[];
global.GTA={
  Audio:{playExplosion(){audio++}},
  Weapons:{spawnExplosion(...args){hits.push(args)}},
  Interiors:{isActive:()=>false},Boarding:{active:()=>false},
  Vehicles:{getList:()=>[]},NPCs:{getActiveList:()=>[]},
  Coop:{getRemotePlayers:()=>[],sendEvent(e){assert.equal(e.kind,'lightning');events++}},
  World:{getDriveHeight:()=>2.5}
};
require('../js/mods');
const scene=new THREE.Scene(),mods=GTA.Mods;
const p={x:1,y:3,z:8,rig:{root:new THREE.Group()}};
mods.config('jesus').enabled=true;
const source=require('node:fs').readFileSync(require.resolve('../js/game.js'),'utf8');
const police=new Function('GTA',`
  let wantedStars=0,majorCrimes=0,wantedTimer=0,wantedEvadeMode=true;
  ${source.slice(source.indexOf('  function addCrime('),source.indexOf('  function enterVehicle('))}
  return {addCrime,status:()=>[wantedStars,wantedTimer,wantedEvadeMode]};
`)({HUD:{showToast(){}}});
mods.power({code:'KeyB'},p,scene,police.addCrime);
mods.power({code:'KeyB',repeat:true},p,scene,police.addCrime);
assert.deepEqual(police.status(),[0,0,true]);
assert.equal(events,1);
assert.deepEqual(hits,[[1,2.9,8,.8,false,police.addCrime]]);
const first=scene.children[0];
const [shaft,glow]=first.children;
assert(shaft.isMesh&&glow.isSprite);
assert.equal(shaft.geometry.index.count,24*5*6);
mods.update(p,.16);
assert(glow.material.opacity>0&&glow.material.opacity<1);
mods.update(p,.17);
assert.equal(scene.children.length,0);
mods.lightning(scene,0,2,0);
assert.equal(scene.children[0],first);
assert.equal(glow.material.opacity,1);
for(let i=0;i<50;i++)mods.lightning(scene,i,1,2);
assert.equal(scene.children.length,12);
scene.traverse(o=>{
  assert(!o.isLight,'lightning must not change scene light counts');
  if(o.isMesh)assert.equal(o.geometry,shaft.geometry);
  if(o.isSprite)assert.equal(o.material.map,glow.material.map);
});
mods.update(p,.33);
assert.equal(scene.children.length,0);
assert.equal(audio,52);
assert.equal(hits.length,52);
assert.deepEqual(police.status(),[0,0,true]);
require('../js/math');
require('../js/npcs');
require('../js/weapons');
GTA.Weapons.init(scene);
const actors=GTA.NPCs.getActiveList();
function actor(role,hp,x=1){
  const n={role,hp,x,y:3,z:8,state:'idle',vx:0,vy:0,vz:0};
  actors.push(n);
  return n;
}
const charges=[];
function strike(){
  mods.power({code:'KeyB'},p,scene,s=>{charges.push(s);police.addCrime(s)});
}
strike();
const survivor=actor('civ',200);
strike();
assert.equal(survivor.hp,50);
assert.deepEqual(police.status(),[0,0,true]);
actor('cop',100);
actor('civ',100,10);
strike();
assert.deepEqual(charges,[1,2]);
assert.equal(survivor.state,'dead');
assert.equal(actors[2].state,'flee');
assert(police.status()[0]>=2&&police.status()[0]<=4);
assert.equal(police.status()[2],false);
actors.pop();
strike();
assert.deepEqual(charges,[1,2],'dead NPCs cannot be counted twice');
const guestTarget=actor('civ',100);
GTA.Coop.joined=true;
strike();
assert.equal(guestTarget.hp,100,'guests wait for host damage');
assert.deepEqual(charges,[1,2]);
console.log('Lightning pooling, misses, injuries, multi-kills and replay checks passed');
