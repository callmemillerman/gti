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
    ISLAND_HALF, BLOCK_SIZE };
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
