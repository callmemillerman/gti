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
assert(!batch.visible && lodGroup.visible);
GTA.Visibility.end();
console.log('Crowd color, culling, visibility restoration and live preset switch passed');
