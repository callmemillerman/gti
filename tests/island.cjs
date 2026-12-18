// Exercise the free-roam HUD, actual terrain queries and pursuit meshes without WebGL.
const assert=require('node:assert/strict');
global.window=global;
global.THREE=require('../vendor/three.min.js');
require('../js/math');
require('../js/world');
require('../js/island');
const panel={dataset:{}};
global.document={getElementById:()=>panel};
let waypoint=null,saved;
global.localStorage={getItem:()=>saved,setItem:(key,value)=>saved=value};
GTA.HUD={
  getWaypoint:()=>waypoint,setWaypoint:(x,z)=>waypoint={x,z},
  clearWaypoint:()=>waypoint=null,showToast:()=>{}
};
GTA.Boarding={active:()=>false};
GTA.Story={isActive:()=>false};
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),I=GTA.Island;
I.init(scene);
const initialCount=scene.children.length;
const p={x:-2880,y:2.5,z:-480,cash:0,hp:100,takeDamage(n){this.hp-=n;}};
let stars=7;
function tick(n,z=false,inside=false){
  let cleared=false;
  while(n--)if(I.update(.05,p,camera,stars,z,inside))cleared=true;
  return cleared;
}
assert(!tick(100,true));
assert.equal(p.hp,84);
assert.deepEqual(waypoint,{x:-2560,z:-480});
Object.assign(p,waypoint);
p.vehicle={};
assert(!tick(90,true));
p.vehicle=null;
assert(!tick(90,true,true));
assert(!tick(60,true));
p.x+=50;
tick(1,true);
p.x-=50;
assert(!tick(79,true));
assert(tick(1,true));
assert.equal(waypoint,null);
stars=0;
assert(!scene.children.some(o=>o.visible));
const key=code=>I.key(code,p,stars);
for(let i=0;i<10;i++){
  key('BracketRight');
  if(i)key('BracketRight');
  key('KeyZ');
  const cash=p.cash;
  p.vehicle=i===4||i===6?null:{category:i===3?'jet':'car',vx:i===7?0:45,vz:0,hp:120,yaw:i===8?-Math.PI/2:Math.PI};
  for(let j=0;waypoint&&j<8;j++){
    Object.assign(p,waypoint);
    p.y=i===3?[380,410,380,430][j]:GTA.World.getTerrainHeight(p.x,p.z);
    if(p.vehicle?.category==='car')assert.equal(GTA.World.getSurfaceType(p.x,p.z),'asphalt');
    tick(i===7?40:p.vehicle?1:30,true);
  }
  assert.equal(waypoint,null);
  assert(p.cash>cash);
}
assert.equal(Object.keys(JSON.parse(saved)).length,10);
Object.assign(p,{x:1100,z:-3800,vehicle:null});
tick(1);
assert.match(panel.textContent,/Bellwether/);
camera.rotation.y=Math.PI;
tick(110);
assert.equal(p.hp,69);
assert.equal(scene.children.length,initialCount);
console.log('Ten activities, saved records, woodland encounter and relay passed');
