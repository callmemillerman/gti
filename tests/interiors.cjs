// Exercise generated objective positions against the real geometry and collision code.
const assert=require('node:assert/strict');
global.window=global;
global.THREE=require('../vendor/three.min.js');
require('../js/math.js');
require('../js/interiors.js');
const noop=()=>{};
Object.assign(GTA,{
  Audio:{playDoor:noop,playPickup:noop},HUD:{showToast:noop,showDialogue:noop},
  World:{setExteriorVisible:noop},Textures:{getInteriorFloor:()=>new THREE.Texture()},
  NPCs:{clearInteriorNPCs:noop},
  Character:{createHumanoid:()=>({root:new THREE.Group()}),updateAnimation:noop}
});
const I=GTA.Interiors,scene=new THREE.Scene();
I.init(scene);
let hits=0;
for(const type of ['bank','store','gunshop','house','apartment','office','club','warehouse']){
  for(let seed=1;seed<=10;seed++){
    const b={type,id:seed,seed,hasWindows:seed%2,w:18,d:16,h:10,doorSide:1,
      doorAngle:Math.PI/2,x:240,z:120,baseY:2,doorX:249,doorZ:120,doorY:2};
    const p={cash:0,takeDamage(){hits++;}};
    I.enter(b,p);
    const tick=()=>I.update(.05,0,p,noop,noop);
    const press=()=>I.startRobbery(p,noop);
    const count=type==='bank'?8:3;
    for(let index=0;index<count;index++){
      let ring;
      scene.traverseVisible(o=>{if(o.geometry?.type==='TorusGeometry')ring=o;});
      assert(ring,type+' '+seed+' '+index);
      const point=ring.getWorldPosition(new THREE.Vector3());
      p.x=point.x;p.z=point.z;
      const resolved=I.resolveCollision(p.x,p.z,.45);
      assert(Math.hypot(p.x-resolved.x,p.z-resolved.z)<.001,type+' blocked');
      assert(I.getRobPrompt(p).includes((index+1)+'/'+count));
      assert(press());
      if(index===0&&type==='bank'){
        p.z+=4;tick();p.z-=4;
        assert(I.getRobPrompt(p).includes('[R]'));
        press();
      }
      if(type==='bank'&&index===4){
        assert(!I.isNearExit(0,9));
        assert(I.resolveCollision(0,.4,.45).z>.4);
      }
      for(let i=0;i<180;i++){
        tick();
        const prompt=I.getRobPrompt(p);
        if(prompt.includes('NOW'))press();
        if(!ring.visible||ring.position.x!==point.x&&!I.isWorldSpace()||
           I.getRobPrompt(p).includes((index+2)+'/'+count))break;
      }
      if(type==='bank'&&index===4)assert.equal(I.resolveCollision(0,.4,.45).z,.4);
      assert.equal(p.cash,0);
    }
    assert.match(I.getRobPrompt(p),/Carrying/);
    Object.assign(p,I.isWorldSpace()?I.localToWorld(b,0,I.getBounds().hd-1):{x:0,z:I.getBounds().hd-1});
    I.exit(p);
    assert(p.cash>0&&b.robbed);
    I.enter(b,p);
    assert.equal(I.getRobPrompt(p),'');
    I.exit(p);
  }
}
console.log('80 interior jobs passed');
