// Run with node tests/area-streaming.cjs. Exercise block generation without WebGL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
global.window = global;
global.THREE = require('../vendor/three.min.js');
require('../js/math.js');

// Supply texture placeholders while keeping the real material definitions.
const context = new Proxy({}, { get: () => () => context });
global.document = { createElement: () => ({ getContext: () => context }) };
const texture = new THREE.Texture();
const maps = new Proxy(texture, {
  get: (target, key) => key in target ? target[key] : texture
});
GTA.Textures = new Proxy({}, { get: () => () => maps });

// Expose private builders only in this isolated test process.
const source = fs.readFileSync(require.resolve('../js/world.js'), 'utf8');
const exportsAt = source.lastIndexOf('return {');
assert(exportsAt > 0);
new Function(source.slice(0, exportsAt) + `
  return { initMaterials, createBlockMesh, ensureBlockTier, blockKnockables,
    ISLAND_HALF, BLOCK_SIZE, CURVED_ROADS, getCurvedRoadHit };
})();`)();

const world = GTA.World;
world.initMaterials();
const radius = Math.ceil(world.ISLAND_HALF / world.BLOCK_SIZE);
let count = 0;
for (let x = -radius; x <= radius; x++) {
  for (let z = -radius; z <= radius; z++) {
    try {
      // Distant signs on dead-end streets previously crashed the low tier.
      const group = world.createBlockMesh(x, z, 'low');
      world.ensureBlockTier(group, 'med');
      world.ensureBlockTier(group, 'high');
      world.blockKnockables.clear();
      for (const building of group.userData.data.buildings) {
        if (building.windows) building.windows.length = 0;
      }
      count++;
    } catch (cause) {
      throw new Error(`Failed to build block (${x}, ${z})`, { cause });
    }
  }
}
console.log(`Passed all three detail levels for ${count} blocks`);

// A full segment scan is the reference for the accelerated nearest-road search.
// Check exact junctions as well as points on and beside every sampled curve.
function checkRoad(x,z,skipElevated){
  let best=null;
  for(const road of world.CURVED_ROADS){
    const b=road.bounds;
    if(skipElevated&&road.isElevated)continue;
    if(x<b.minX||x>b.maxX||z<b.minZ||z>b.maxZ)continue;
    for(let i=1;i<road.pts.length;i++){
      const a=road.pts[i-1],end=road.pts[i];
      const dx=end.x-a.x,dz=end.z-a.z,len=dx*dx+dz*dz;
      if(len<1e-4)continue;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/len));
      const dist=Math.hypot(x-(a.x+dx*t),z-(a.z+dz*t));
      if(!best||dist<best.dist)best={road,dist,y:a.y+(end.y-a.y)*t};
    }
  }
  const actual=world.getCurvedRoadHit(x,z,skipElevated);
  assert.equal(actual?.road,best?.road);
  assert.equal(actual?.dist,best?.dist);
  assert.equal(actual?.y,best?.y);
}
for(const road of world.CURVED_ROADS)for(const p of road.pts){
  checkRoad(p.x,p.z,false);
  checkRoad(p.x+road.halfW,p.z-4,true);
}
console.log('Road queries match full segment scans');
