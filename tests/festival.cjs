const assert=require('node:assert/strict');
global.window=global;
global.THREE=require('../vendor/three.min.js');
require('../js/math');
require('../js/world');
require('../js/festival');
require('../js/island');
const panel={dataset:{}},radar={hidden:true};
global.document={getElementById:id=>id==='festival-radar'?radar:panel};
const records=new Map();
global.localStorage={getItem:key=>records.get(key),setItem:(key,v)=>records.set(key,v)};
GTA.HUD={showToast(){}};
GTA.Interiors=GTA.Boarding=GTA.Story={active:()=>false,isActive:()=>false};
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
const p={x:-2900,z:-400,y:2.8,grounded:true,cash:0};
const F=GTA.Festival,I=GTA.Island;
I.init(scene);
const stage=scene.children[0];
function tick(n){
  while(n--)I.update(.05,p,camera,0,false,false);
}
function press(code){I.key(code,p,0);}
function move(color){
  const target=stage.children.find(m=>m.visible&&m.geometry.type==='OctahedronGeometry'&&
    m.scale.x>1&&m.material.color.getHex()===color);
  assert(target);
  p.x=stage.position.x+target.position.x;
  p.z=stage.position.z+target.position.z;
}
assert(!F.open(0,p,2));
for(const game of F.games){
  const cash=p.cash;
  press('BracketLeft');
  for(let i=0;i<game.index;i++)press('BracketRight');
  press('KeyZ');
  assert(F.active && !radar.hidden);
  tick(62);
  assert(panel.textContent.includes(game.name));
  switch(game.index){
    case 0:case 3:move(0xffce39);tick(1);break;
    case 1:move(0xffce39);tick(1);move(0xff52aa);tick(15);break;
    case 2:move(0xffffff);tick(90);break;
    case 4:
      move(0xffce39);tick(1);assert(p.vy>14);
      p.y=7;tick(1);p.y=2.5;break;
    case 5:tick(22);break;
  }
  assert.match(panel.textContent,/[1-9]\d* pts/);
  if(game.index===3){tick(72);assert(p.vy>14);}
  if(game.index===3||game.index===5){press('Backspace');assert.equal(p.cash,cash);}
  else{tick(1030);assert(p.cash>cash);}
  assert(!F.active && radar.hidden && !stage.visible);
  assert.equal(p.x,-2900);
  assert.equal(p.z,-400);
}
assert(stage.children.length<100);
console.log('All six airport games, round scoring, cancellation, quick travel and bounded mesh pool passed');
