// Cull render batches only. Gameplay and streaming still use the entire world.
window.GTA = window.GTA || {};
GTA.Visibility = (() => {
  const frustum=new THREE.Frustum();
  const matrix=new THREE.Matrix4();
  const bounds=new THREE.Box3();
  const sphere=new THREE.Sphere();
  const hidden=[];
  const shadowBounds=new THREE.Frustum();
  let shadowCamera=null;
  const instances=new WeakMap();
  const compacted=[];
  const terrain=new WeakMap();

  // THREE.PerspectiveCamera takes vertical degrees. Limit the wider axis too.
  function limitFov(vertical,aspect) {
    return Math.min(vertical,THREE.MathUtils.radToDeg(2*Math.atan(1/Math.max(1,aspect))));
  }

  function hide(node) {
    if (!node.visible) return;
    hidden.push(node);
    node.visible=false;
  }

  function actor(root,radius,height) {
    if (!root.visible) return;
    sphere.center.copy(root.position);
    sphere.center.y+=height;
    sphere.radius=radius;
    if (!frustum.intersectsSphere(sphere) && !(shadowCamera && shadowBounds.intersectsSphere(sphere))) hide(root);
  }

  // Instances are stored in map-cell order. Cull consecutive runs first,
  // then use the original per-instance test for every surviving run.
  const runSize=32;
  function updateRuns(cache,start=0,stop=cache.count){
    const src=cache.source.array;
    for(let first=start-start%runSize;first<stop;first+=runSize){
      const slot=first/runSize;
      const box=cache.runs[slot] ||= new THREE.Box3();
      box.makeEmpty();
      const end=Math.min(first+runSize,cache.count)*16;
      for(let k=first*16;k<end;k+=16){
        if(!src[k])continue;
        const x=src[k+12],y=src[k+13],z=src[k+14];
        bounds.min.set(x-src[k],y-src[k+5],z-src[k+10]);
        bounds.max.set(x+src[k],y+src[k+5],z+src[k+10]);
        box.union(bounds);
      }
    }
    cache.version=cache.source.version;
  }

  // Streaming writes consecutive slots for a cell. If a change wasn't
  // reported, leave the version stale so pack rebuilds every bound.
  function instancesChanged(mesh,start,stop){
    const cache=instances.get(mesh);
    if(!cache || cache.source.version!==cache.version+1)return;
    updateRuns(cache,start,stop);
    cache.visibleCount=undefined;
  }

  // Keep stable source indices for streaming. Only submit the visible matrices
  // and colors, in a packed prefix of a separate GPU buffer.
  function pack(mesh) {
    if (!mesh || !mesh.visible) return;
    let cache=instances.get(mesh);
    if (!cache) {
      cache={
        matrix:mesh.instanceMatrix.clone().setUsage(THREE.DynamicDrawUsage),
        color:mesh.instanceColor.clone().setUsage(THREE.DynamicDrawUsage),
        runs:[], source:mesh.instanceMatrix, colors:mesh.instanceColor, count:mesh.count
      };
      instances.set(mesh,cache);
    }
    if (cache.visibleCount!==undefined && cache.view?.equals(matrix) && cache.version===cache.source.version && cache.colorVersion===cache.colors.version &&
        cache.far===frustum.planes[4].constant) {
      if (!cache.visibleCount) { hide(mesh); return; }
      mesh.instanceMatrix=cache.matrix;
      mesh.instanceColor=cache.color;
      mesh.count=cache.visibleCount;
      compacted.push(mesh);
      return;
    }
    if (!cache.view) cache.view=new THREE.Matrix4();
    cache.view.copy(matrix);
    if(cache.version!==cache.source.version)updateRuns(cache);
    cache.colorVersion=cache.colors.version;
    cache.far=frustum.planes[4].constant;
    const src=cache.source.array, rgb=cache.colors.array;
    const dst=cache.matrix.array, tint=cache.color.array;
    let count=0;
    for(let slot=0;slot<cache.runs.length;slot++){
      const box=cache.runs[slot];
      if(box.isEmpty()||!frustum.intersectsBox(box))continue;
      const first=slot*runSize,end=Math.min(first+runSize,cache.count);
      for(let i=first;i<end;i++){
        const k=i*16;
        if (src[k]===0) continue;
        const x=src[k+12], y=src[k+13], z=src[k+14];
        // Both distant batches are axis-aligned unit primitives.
        const rx=src[k], ry=src[k+5], rz=src[k+10];
        bounds.min.set(x-rx,y-ry,z-rz);
        bounds.max.set(x+rx,y+ry,z+rz);
        if (!frustum.intersectsBox(bounds)) continue;
        for (let j=0;j<16;j++) dst[count*16+j]=src[k+j];
        for (let j=0;j<3;j++) tint[count*3+j]=rgb[i*3+j];
        count++;
      }
    }
    cache.visibleCount=count;
    if (!count) { hide(mesh); return; }
    mesh.instanceMatrix=cache.matrix;
    mesh.instanceColor=cache.color;
    mesh.count=count;
    cache.matrix.updateRange.count=count*16;
    cache.color.updateRange.count=count*3;
    cache.matrix.needsUpdate=cache.color.needsUpdate=true;
    compacted.push(mesh);
  }

  // The far terrain is a single plane. Tile its index buffer once so a
  // camera turn can reject whole sections without rebuilding geometry.
  function farTerrain(mesh) {
    if (!mesh || !mesh.visible) return;
    const g=mesh.geometry;
    let tiles=terrain.get(mesh);
    if (!tiles) {
      const width=g.parameters.widthSegments;
      const indices=g.index.array.slice();
      const pos=g.attributes.position;
      tiles=[];
      const size=16;
      const vertex=new THREE.Vector3();
      for (let z=0;z<width;z+=size) for (let x=0;x<width;x+=size) {
        const box=new THREE.Box3();
        const tile=new indices.constructor(size*size*6);
        for (let row=0;row<size;row++) {
          const start=((z+row)*width+x)*6;
          tile.set(indices.subarray(start,start+size*6),row*size*6);
        }
        for (const i of tile) box.expandByPoint(vertex.fromBufferAttribute(pos,i));
        tiles.push({box,tile,visible:false});
      }
      terrain.set(mesh,tiles);
      g.index.setUsage(THREE.DynamicDrawUsage);
      g.setDrawRange(0,0);
    }
    let changed=false;
    for (const t of tiles) {
      const visible=frustum.intersectsBox(t.box);
      if (t.visible!==visible) changed=true;
      t.visible=visible;
    }
    if (changed) {
      let offset=0;
      for (const t of tiles) if (t.visible) {
        g.index.array.set(t.tile,offset);
        offset+=t.tile.length;
      }
      g.setDrawRange(0,offset);
      g.index.updateRange.count=offset || -1;
      g.index.needsUpdate=true;
    }
  }

  // Reuse instance buffers for repeated geometry. The originals still own
  // gameplay state, so broken glass and falling street props update normally.
  const batches=new Map();
  let viewReady=false, activeScene=null, matrixMode=true;
  function inView(x,y,z,r) {
    if (!viewReady) return true;
    sphere.center.set(x,y,z);
    sphere.radius=r;
    return frustum.intersectsSphere(sphere);
  }

  function collect(o) {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.geometry.userData.shared) return;
    const mat=o.material;
    if (Array.isArray(mat) || !mat.visible || o.userData.dented || o.userData.burnedMesh) return;
    if (mat.transparent && mat.opacity<0.001) { hide(o); return; }
    if (mat.transparent && mat.blending!==THREE.AdditiveBlending) return;
    // Trees outside the camera frustum can still shade the visible street.
    if (!frustum.intersectsObject(o)) {
      if (!o.castShadow || !shadowCamera || !shadowBounds.intersectsObject(o)) hide(o);
      return;
    }
    const key=o.geometry.id+':'+mat.id+':'+Number(o.castShadow)+Number(o.receiveShadow);
    let batch=batches.get(key);
    if (!batch) {
      batch={items:[],mesh:null};
      batches.set(key,batch);
    }
    batch.items.push(o);
  }

  function submit(scene) {
    for (const b of batches.values()) {
      const count=b.items.length;
      if (count<2) continue;
      const first=b.items[0];
      if (!b.mesh || b.mesh.instanceMatrix.count<count) {
        if (b.mesh) { b.mesh.removeFromParent(); b.mesh.dispose(); }
        const capacity=2**Math.ceil(Math.log2(Math.max(8,count)));
        b.mesh=new THREE.InstancedMesh(first.geometry,first.material,capacity);
        b.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        b.mesh.frustumCulled=false;
        b.mesh.castShadow=first.castShadow;
        b.mesh.receiveShadow=first.receiveShadow;
        scene.add(b.mesh);
      }
      const mesh=b.mesh;
      for (let i=0;i<count;i++) {
        mesh.setMatrixAt(i,b.items[i].matrixWorld);
        hide(b.items[i]);
      }
      mesh.count=count;
      mesh.visible=true;
      mesh.instanceMatrix.updateRange.count=count*16;
      mesh.instanceMatrix.needsUpdate=true;
      GTA.Performance.counts.batched+=count;
    }
  }

  // Three r147 normally updates every hidden descendant before rendering.
  // Walk only visible branches, retaining native skinning and light updates.
  function updateVisible(o) {
    if (!o.visible) return;
    if (o.isScene || o.isGroup) {
      o.updateWorldMatrix(false,false);
      for (const child of o.children) updateVisible(child);
    } else o.updateMatrixWorld(true);
  }

  // All distant pedestrians share three proxy geometries. Preserve clothing
  // colors and the pose of fallen actors without one draw per body part.
  const crowd=[];
  function drawCrowd(scene) {
    let count=0;
    for (const n of GTA.NPCs.getActiveList()) {
      const lod=n.rig.lodGroup;
      if (!n.rig.root.visible || !lod.visible || count>=384) continue;
      for (let i=0;i<lod.children.length;i++) {
        const part=lod.children[i];
        if (!crowd[i]) {
          const batch=new THREE.InstancedMesh(part.geometry,new THREE.MeshLambertMaterial(),384);
          batch.frustumCulled=false;
          batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          scene.add(batch);
          crowd.push(batch);
        }
        crowd[i].setMatrixAt(count,part.matrixWorld);
        crowd[i].setColorAt(count,part.material.color);
      }
      hide(lod);
      count++;
    }
    for (const batch of crowd) {
      batch.visible=count>0;
      batch.count=count;
      if (!count) continue;
      batch.instanceMatrix.updateRange.count=16*count;
      batch.instanceColor.updateRange.count=3*count;
      batch.instanceMatrix.needsUpdate=batch.instanceColor.needsUpdate=true;
      GTA.Performance.counts.batched+=count;
    }
  }

  function begin(camera,blocks,chunks,skyline,trees,ground,scene,landmarks,light) {
    shadowCamera=light?.castShadow ? light.shadow.camera : null;
    if (shadowCamera) {
      light.updateMatrixWorld();
      light.target.updateMatrixWorld();
      light.shadow.updateMatrices(light);
      shadowBounds.setFromProjectionMatrix(matrix.multiplyMatrices(shadowCamera.projectionMatrix,shadowCamera.matrixWorldInverse));
    }
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    viewReady=true;
    // Fog transmits less than 0.05% past this depth. Keep the sky's own
    // projection unchanged, but reject opaque world detail beyond it.
    if (scene.fog?.isFogExp2 && scene.fog.density>0) {
      const distance=Math.min(camera.far,Math.ceil(2.8/scene.fog.density));
      const far=frustum.planes[4];
      far.constant=distance-far.normal.dot(camera.position);
    }
    for (const group of blocks.values()) {
      const data=group.userData.data;
      const r=GTA.World.BLOCK_SIZE/2+32;
      let top=group.userData.viewTop;
      if (top===undefined) {
        top=GTA.World.getTerrainHeight(data.cx,data.cz)+110;
        for (const b of data.buildings) top=Math.max(top,b.baseY+b.h+55);
        group.userData.viewTop=top;
      }
      bounds.min.set(data.cx-r,-60,data.cz-r);
      bounds.max.set(data.cx+r,top,data.cz+r);
      if (!frustum.intersectsBox(bounds) && !(shadowCamera && shadowBounds.intersectsBox(bounds))) hide(group);
    }
    for (const m of chunks.values()) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      m.updateWorldMatrix(true,false);
      if (!frustum.intersectsBox(bounds.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld))) hide(m);
    }
    for (const v of GTA.Vehicles.getList()) {
      actor(v.meshData.root,0.65*Math.hypot(v.spec.w,v.spec.l,v.spec.h),v.spec.h/2);
    }
    for (const n of GTA.NPCs.getActiveList()) actor(n.rig.root,1.8,0.9);
    pack(skyline);
    pack(trees);
    farTerrain(ground);
    activeScene=scene;
    matrixMode=scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate=false;
    updateVisible(scene);
    drawCrowd(scene);
    for (const block of blocks.values()) {
      if (block.visible && block.parent?.visible && block.userData.highGroup.visible) {
        block.userData.highGroup.traverseVisible(collect);
      }
    }
    if (landmarks?.visible) landmarks.traverseVisible(collect);
    for (const root of scene.children) {
      if (root.userData.batchFurniture && root.visible) root.traverseVisible(collect);
    }
    for (const v of GTA.Vehicles.getList()) {
      const md=v.meshData;
      if (!md.root.visible || md.openCabin || v.destroyed) continue;
      if (md.lodProxy?.visible) md.lodProxy.traverseVisible(collect);
      else if (md.realisticGroup?.visible) md.realisticGroup.traverseVisible(collect);
      else if (md.bodyGroup.visible) md.bodyGroup.traverseVisible(collect);
    }
    submit(scene);
  }

  function end() {
    if (activeScene) activeScene.matrixWorldAutoUpdate=matrixMode;
    activeScene=null;
    for (const batch of crowd) batch.visible=false;
    for (const b of batches.values()) {
      if (b.mesh) b.mesh.visible=false;
      b.items.length=0;
    }
    for (const node of hidden) node.visible=true;
    hidden.length=0;
    for (const mesh of compacted) {
      const cache=instances.get(mesh);
      mesh.instanceMatrix=cache.source;
      mesh.instanceColor=cache.colors;
      mesh.count=cache.count;
    }
    compacted.length=0;
  }

  return {begin,end,limitFov,inView,instancesChanged};
})();
