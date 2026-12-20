const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function settings(ua,saved){
  const window={navigator:{userAgent:ua},localStorage:{getItem:()=>saved}};
  const ctx={window,GTA:window.GTA={}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/hud.js'),'utf8'),ctx);
  return ctx.GTA.HUD.getSettings();
}
const profile=settings('Mozilla/5.0 (X11; CrOS x86_64)');
assert.equal(profile.preset,'chromebook');
assert.equal(profile.maxFps,60);
assert.equal(settings('CrOS','{"preset":"ultra"}').preset,'ultra');
assert.equal(settings('Mac').preset,'high');
global.window=global;
global.document={hidden:false};
global.devicePixelRatio=2;
global.innerWidth=1920;
global.innerHeight=1080;
require('../js/performance.js');
GTA.HUD={isAnyModalOpen:()=>false};
const perf=GTA.Performance,base=perf.pixelRatio(profile);
assert(base*base*innerWidth*innerHeight<=540001);
perf.resetResolution(base);
let ratio=base;
function frames(n,ms){
  for(let i=0;i<n;i++)ratio=perf.adjust(ms,profile)??ratio;
}
frames(180,30);
assert(Math.abs(ratio-base*.7)<1e-6);
frames(1200,1000/60);
assert.equal(ratio,base);
console.log('ChromeOS defaults, saved preference, pixel budget and adaptive recovery passed');

global.THREE=require('../vendor/three.min.js');
require('../js/visibility.js');
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(65,1,.1,200);
const root=new THREE.Group(),lodGroup=new THREE.Group();
const part=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial({color:0x3187ff}));
root.position.z=-40;
root.add(lodGroup);
lodGroup.add(part);
scene.add(root);
GTA.HUD.getSettings=()=>profile;
GTA.Vehicles={getList:()=>[]};
GTA.NPCs={getActiveList:()=>[{rig:{root,lodGroup}}]};
function draw(){
  GTA.Visibility.begin(camera,new Map(),new Map(),null,null,null,scene,null,null);
}
draw();
const batch=scene.children.find(c=>c.isInstancedMesh);
assert(batch.visible && !lodGroup.visible);
const color=new THREE.Color();
batch.getColorAt(0,color);
assert.equal(color.getHex(),part.material.color.getHex());
GTA.Visibility.end();
assert(!batch.visible && lodGroup.visible);
root.position.z=40;
draw();
assert(!batch.visible);
GTA.Visibility.end();
root.position.z=-40;
GTA.HUD.getSettings=()=>({});
draw();
assert(batch.visible && !lodGroup.visible, 'higher presets batch distant pedestrians too');
GTA.Visibility.end();
lodGroup.visible=false;
draw();
assert(!batch.visible && !lodGroup.visible, 'full pedestrian models bypass the proxy batch');
GTA.Visibility.end();
lodGroup.visible=true;
console.log('Crowd color, culling, visibility restoration and batching across presets passed');

// Compare the coarse cull against Three's original individual box test.
// Include partial runs, completely hidden runs and updates with a fixed camera.
const distant=new THREE.InstancedMesh(part.geometry,part.material,99);
const original=distant.instanceMatrix;
function change(i,x,y,z,scale=1){
  distant.setMatrixAt(i,new THREE.Matrix4().makeScale(scale,scale,scale).setPosition(x,y,z));
  distant.setColorAt(i,new THREE.Color(i/99,.3,.5));
}
for(let i=0;i<99;i++)change(i,i<64?200:i-80,0,-18,i<32?0:1);
function compare(){
  camera.updateMatrixWorld();
  const frustum=new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const expected=[],tints=[];
  for(let i=0;i<99;i++){
    const a=original.array,k=i*16,r=a[k];
    const center=new THREE.Vector3().fromArray(a,k+12);
    if(!r||!frustum.intersectsBox(new THREE.Box3().setFromCenterAndSize(center,new THREE.Vector3(2*r,2*r,2*r))))continue;
    expected.push(...a.slice(k,k+16));
    tints.push(...distant.instanceColor.array.slice(3*i,3*i+3));
  }
  GTA.Visibility.begin(camera,new Map(),new Map(),distant,null,null,scene,null,null);
  assert.equal(distant.visible,expected.length>0);
  if(distant.visible){
    assert.deepEqual(Array.from(distant.instanceMatrix.array.slice(0,distant.count*16)),expected);
    assert.deepEqual(Array.from(distant.instanceColor.array.slice(0,distant.count*3)),tints);
  }
  GTA.Visibility.end();
  assert.equal(distant.instanceMatrix,original);
  assert.equal(distant.count,99);
}
compare();
change(31,0,1,-6);change(32,1,2,-8);
original.needsUpdate=true;
GTA.Visibility.instancesChanged(distant,31,33);
compare();
distant.setColorAt(31,new THREE.Color(0xffffff));
distant.instanceColor.needsUpdate=true;
compare();
change(98,0,0,35);
original.needsUpdate=true;
compare();
for(let i=0;i<32;i++){camera.rotation.y=i*Math.PI/16;compare();}
console.log('Distant instance matrices, colors, streaming and camera turns passed');
