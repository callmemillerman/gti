// Validate the actual GLB joints in world coordinates, including after a
// seated pose and a transition out of a one-shot animation.
const assert=require('node:assert/strict');
global.window=global.self=global;
global.location={protocol:'file:'};
global.createImageBitmap=async()=>({width:512,height:512});
global.__GTA_DRACO_WRAPPER=true;
global.__GTA_TEX_DATA={};
global.THREE=require('../vendor/three.min.js');
for(const script of ['vendor/GLTFLoader','vendor/SkeletonUtils','js/math','js/models','js/character'])require('../'+script+'.js');
async function load(key){
  require('../assets/models_js/'+key+'.js');
  assert(await GTA.Models.loadKey(key));
}
(async()=>{
  await load('human_anims');
  for(const [key,m] of Object.entries(GTA.Models.MANIFEST)){
    if(m.cat!=='people'||m.isAnimLib)continue;
    await load(key);
    const rig=GTA.Character.createHumanoid({role:'player'});
    rig.realisticGroup?.removeFromParent();
    Object.assign(rig,{realisticGroup:null,realisticMixer:null,realisticKey:key});
    GTA.Character.syncRealisticModel(rig);
    const bones=rig.realisticBones;
    const point=k=>bones[k].getWorldPosition(new THREE.Vector3());
    function pose(state,steps=36,params={}){
      for(let i=0;i<steps;i++){
        GTA.Character.updateAnimation(rig,1/60,{state,...params});
        for(const b of Object.values(bones))assert(Math.abs(b.quaternion.length()-1)<.001,key+' '+state+' '+b.name);
      }
      rig.root.updateMatrixWorld(true);
    }
    pose('walk',30,{speed:1.9});
    pose('run',30,{speed:7});
    pose('crouch',30);
    pose('surrender');
    pose('drive_car',30,{passenger:true});
    for(const s of ['L','R'])assert(point('Hand'+s).y<point('UpperArm'+s).y);
    pose('idle');
    GTA.Character.triggerMelee(rig);
    pose('idle',10);
    pose('dead',60);
    assert(point('Head').y<.45 && point('Hips').y<.4,key+' did not fall');
    assert(Math.abs(point('HandL').x-point('HandR').x)<1.25,key+' arms spread too far');
    pose('idle');
    assert(point('Head').y>1.3,key+' did not stand back up');
    console.log(key,'passed');
  }
})().catch(e=>{console.error(e);process.exitCode=1});
