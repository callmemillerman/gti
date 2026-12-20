// Use the shipping street, terrain, navigation and character data without a GL context.
const assert=require('node:assert/strict');
global.window=global;
global.THREE=require('../vendor/three.min.js');
for(const name of ['math','world','navigation','character','coast'])require('../js/'+name);
const world=GTA.World;
const x=-3060;
assert(world.isInCityBounds(x,-4220));
assert(world.getBuildingsNear(x,-4220,300).length>20);
assert.equal(world.getSurfaceType(x,-4700),'sand');
assert.equal(world.getSurfaceType(x,-4900),'water');
assert.equal(world.getDistrictName(x,-4700),'PACIFIC COVE BEACH');
const route=GTA.Navigation.route({x:-2900,z:-400,y:2.5},{x:-3040,z:-4640,y:2.5});
assert(route.length>20);
for(const hw of world.ELEVATED_HIGHWAYS){
  for(const at of [hw.min,hw.max]){
    const [x,z]=hw.axis==='ns'?[hw.coord,at]:[at,hw.coord];
    assert(world.isOnCityRoad(x,z),hw.name);
  }
}
let exits=0;
for(const road of world.CURVED_ROADS.filter(r=>r.deck)){
  if(road.slip)exits++;
  const end=road.pts.at(-1);
  assert(world.isOnCityRoad(end.x,end.z),road.id);
  if(road.slip){
    const a=road.pts[0];
    assert(world.getElevatedDeckInfo(a.x,a.z,a.y)?.junction,road.id);
  }
  // Follow each centerline uphill from street level, including stacked crossings.
  let height=2.58;
  for(let i=road.pts.length-1;i>0;i--){
    const a=road.pts[i],b=road.pts[i-1];
    const steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/4);
    for(let j=1;j<=steps;j++){
      const t=j/steps,x=a.x+t*(b.x-a.x),z=a.z+t*(b.z-a.z),y=a.y+t*(b.y-a.y);
      const h=world.getDriveHeight(x,z,height);
      assert(Math.abs(h-height)<.42&&Math.abs(h-y)<.05,road.id);
      if(y>10)assert(world.getDriveHeight(x,z,world.CITY_GROUND_Y)<6,road.id);
      height=h;
    }
  }
}
assert(exits>=10);
for(let ix=-50;ix<=0;ix++)for(let iz=-50;iz<=50;iz++){
  const cell=world.getMapStreetCell(ix,iz);
  if(cell?.northMode==='full')assert(world.getMapStreetCell(ix+1,iz));
  if(cell?.westMode==='full')assert(world.getMapStreetCell(ix,iz+1));
}
const coast=GTA.Coast;
const water=new THREE.Mesh(coast.oceanGeometry(),new THREE.MeshStandardMaterial());
coast.init(new THREE.Scene(),water);
coast.update(x,-4700,14,1);
const count=()=>{
  let objects=0;
  coast.root.traverseVisible(o=>{if(o.isInstancedMesh)objects+=o.count});
  return objects;
};
const day=count();
coast.update(x,-4700,22,2);
assert(!coast.busy&&count()<day);
coast.update(x,-4700,10,3);
assert(coast.busy&&count()>=day);
coast.update(0,0,10,4);
assert.equal(count(),0);
console.log('Pacific Cove, day/night crowd, GPS, street continuity and elevated access passed');
