const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
global.window=global;
global.THREE=require('../vendor/three.min.js');
require('../js/math.js');
require('../js/world.js');
require('../js/navigation.js');

const {Navigation,World}=GTA;
const point=(x,z)=>({x,z,y:World.getTerrainHeight(x,z)});
const downtown=point(-2900,-400), mountain=point(4550,1710);
const cityRoute=Navigation.route(downtown,point(-2510,-595));
assert(cityRoute.length>3);
for(let i=1;i<cityRoute.length;i++){
  const a=cityRoute[i-1],b=cityRoute[i];
  assert(World.isOnRoad((a.x+b.x)*.5,(a.z+b.z)*.5));
}
assert(Navigation.route(downtown,mountain).length>40,'city and mountain roads connect');
assert(Navigation.route(point(-160,-800),point(3300,3460)).length>20,'isolated street can use a nearby connected road');

const hud=fs.readFileSync(require.resolve('../js/hud.js'),'utf8');
vm.runInThisContext(hud.replace('  return {\n    init,','  return {\n    drawGpsRoute,getGpsInstruction,\n    init,'));
GTA.HUD.setWaypoint(-2510,-595,downtown);

function readPath(player,projection) {
  const paths=[];
  let lines=[];
  const ctx={
    save(){},restore(){},setLineDash(){},
    beginPath(){lines=[];},moveTo(x,y){lines.push([x,y]);},lineTo(x,y){lines.push([x,y]);},
    stroke(){paths.push(lines);}
  };
  GTA.HUD.drawGpsRoute(ctx,player,projection);
  return paths;
}
const worldMap=(x,z)=>({x,y:z});
const moving=point(-2889,-445);
GTA.HUD.getGpsInstruction(moving,1/60);
const [worldPath]=readPath(moving,worldMap);
assert.equal(Math.abs(worldPath[0][0]%160),0,'the route stays on the street as the player drifts away from its center');
const rotatedMap=(x,z)=>({x:(z-moving.z)*.45,y:(moving.x-x)*.45});
const [rotatedPath]=readPath(moving,rotatedMap);
assert.deepEqual(rotatedPath,worldPath.map(([x,z])=>Object.values(rotatedMap(x,z))));

const missedTurn=point(-3020,-825);
for(let i=0;i<40;i++)GTA.HUD.getGpsInstruction(missedTurn,1/60);
const [reroute]=readPath(missedTurn,worldMap);
assert(Math.hypot(reroute[0][0]-missedTurn.x,reroute[0][1]-missedTurn.z)<60,'reroutes near the player after a missed turn');
assert.equal(GTA.HUD.getGpsInstruction(point(-2510,-595),1/60),null);
assert.equal(GTA.HUD.getWaypoint(),null);
console.log('Road-aligned GPS, shared map projection, rerouting and arrival passed.');
