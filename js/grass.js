// A fixed ring of near-field grass. Each tile owns only instance transforms
// and tints. The ground samples and seed are stable across tile crossings.
window.GTA = window.GTA || {};
GTA.Grass = (() => {
  const M=GTA.Math, size=10, side=7, rows=23;
  const tiles=[], matrix=new THREE.Matrix4(), tint=new THREE.Color();
  const center={value:new THREE.Vector2()}, clock={value:0};
  const field=new Uint8Array(256*256*4), active=new Set();
  const tracks=new THREE.DataTexture(field,256,256,THREE.RGBAFormat);
  tracks.wrapS=tracks.wrapT=THREE.RepeatWrapping;
  tracks.magFilter=tracks.minFilter=THREE.LinearFilter;
  tracks.needsUpdate=true;
  let group,geometry,material,ground,lastX,lastZ;

  // The 64 m repeating map stores a direction and pressure at 25 cm intervals.
  // Only the touched texels need to recover after an actor passes.
  function press(a,radius) {
    const {x,y,z}=a;
    if (!Number.isFinite(x+y+z) || Math.abs(x-lastX)>22 || Math.abs(z-lastZ)>22) return;
    if (Math.abs(y-GTA.World.getTerrainHeight(x,z))>1.7) return;
    const r=radius*4;
    for (let iz=Math.floor(z*4-r);iz<=z*4+r;iz++) {
      for (let ix=Math.floor(x*4-r);ix<=x*4+r;ix++) {
        const dx=(ix+.5-x*4)/r, dz=(iz+.5-z*4)/r;
        const d2=dx*dx+dz*dz;
        if (d2>=1) continue;
        const i=((iz&255)*256+(ix&255))*4;
        const force=255*(1-d2);
        if (force<field[i+2]) continue;
        const k=126/Math.sqrt(.035+d2);
        field[i]=128+dx*k;
        field[i+1]=128+dz*k;
        field[i+2]=force;
        active.add(i);
      }
    }
  }

  function updateTracks(x,z,dt,props) {
    if (Math.abs(x-lastX)>24 || Math.abs(z-lastZ)>24) {
      field.fill(0);
      active.clear();
      tracks.needsUpdate=true;
    }
    const dirty=active.size>0;
    const recovery=Math.exp(-4*dt);
    for (const i of active) {
      field[i+2]*=recovery;
      if (!field[i+2]) active.delete(i);
    }
    lastX=x; lastZ=z;
    const player=GTA.Game?.getPlayer();
    if (player && !player.vehicle) press(player,.79);
    if (GTA.Coop?.hosting || GTA.Coop?.joined) {
      for (const p of GTA.Coop.getRemotePlayers()) if (!p.vehicle) press(p,.79);
    }
    for (const n of GTA.NPCs.getActiveList()) if (!n.vehicle) press(n,.68);
    for (const v of GTA.Vehicles.getList()) {
      if (Math.abs(v.x-x)>24 || Math.abs(v.z-z)>24) continue;
      const radius=Math.min(2.4,.58*v.spec.w+.35);
      const offset=Math.max(0,Math.min(4,v.spec.l*.5-radius*.7));
      press(v,radius);
      for (const sign of [-1,1]) press({x:v.x+Math.sin(v.yaw)*offset*sign,
        y:v.y,z:v.z+Math.cos(v.yaw)*offset*sign},radius);
    }
    for (const list of props.values()) for (const obj of list) {
      if (obj.knocked) press(obj,Math.min(2,(obj.radius||.4)+.42));
    }
    if (dirty || active.size) tracks.needsUpdate=true;
  }

  function bend(shader,instanced) {
    // Each blade uses an upward lighting normal on both sides. Flipping it
    // for back faces would turn half of every tuft black in direct sunlight.
    if (instanced) shader.fragmentShader=shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;');
    shader.uniforms.grassTracks={value:tracks};
    shader.uniforms.grassFocus=center;
    shader.uniforms.grassTime=clock;
    shader.vertexShader='uniform sampler2D grassTracks; uniform vec2 grassFocus; uniform float grassTime;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 root=${instanced?'instanceMatrix[3].xyz':'position'};
        float rangeXZ=length(root.xz-grassFocus);
        vec3 track=texture2D(grassTracks,root.xz/64.0).rgb;
        float pressure=track.b*(1.0-smoothstep(20.0,24.0,rangeXZ));
        vec2 push=(track.rg*2.0-1.0)*pressure;
        ${instanced?`
          float wave=dot(root.xz,vec2(.46,.23))-grassTime*2.35;
          float gust=.11+.13*sin(wave+.7*sin(root.z*.72-grassTime))+.046*sin(3.7*wave);
          vec2 offset=(push*.82+vec2(gust,.48*gust))*position.y*position.y;
          transformed.y*=1.0-pressure*.68;

          transformed.xz+=vec2(dot(instanceMatrix[0].xz,offset),dot(instanceMatrix[2].xz,offset))
            *instanceMatrix[1].y/max(.001,dot(instanceMatrix[0].xz,instanceMatrix[0].xz));
          transformed*=1.0-smoothstep(23.0,30.0,rangeXZ);
        `:`
          float height=clamp(position.y-2.82,0.,1.);
          transformed.xz+=height*(push*.67+vec2(.12,.06)*sin(dot(position.xz,vec2(.46,.23))-grassTime*2.35));
          transformed.y-=height*pressure*.52;
        `}
      `);
  }

  function init(scene,sample) {
    ground=sample;
    group=new THREE.Group();
    scene.add(group);
    const verts=[],colors=[],indices=[],rng=M.createRNG(830);
    for (let i=0;i<7;i++) {
      const a=i*2.4, c=Math.cos(a), s=Math.sin(a), h=.64+rng()*.36;
      function vertex(u,edge) {
        const r=.045+rngBase+u*u*.19, w=.034*edge*(1-u*.65);
        verts.push(c*r-s*w,h*u,s*r+c*w);
        colors.push(.18+.82*u,.22+.78*u,.14+.76*u);
      }
      const rngBase=rng()*.14;
      const b=verts.length/3;
      vertex(0,-1);vertex(0,1);vertex(.53,-1);vertex(.53,1);vertex(1,0);
      indices.push(b,b+1,b+2,b+2,b+1,b+3,b+2,b+3,b+4);
    }
    geometry=new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const normals=new Float32Array(verts.length);
    for (let i=1;i<normals.length;i+=3) normals[i]=1;
    geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));
    material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
    material.onBeforeCompile=shader=>bend(shader,true);
    for (let i=0;i<side*side;i++) tiles.push({ix:NaN,iz:NaN,mesh:null});
  }

  function fill(tile,ix,iz) {
    tile.ix=ix; tile.iz=iz;
    const rng=M.createRNG((ix*73856093)^(iz*19349663));
    let count=0;
    for (let i=0;i<rows*rows;i++) {
      const x=(ix+(i%rows+rng())/rows)*size;
      const z=(iz+(Math.floor(i/rows)+rng())/rows)*size;
      const y=ground(x,z);
      if (y===null) continue;
      if (!tile.mesh) {
        tile.mesh=new THREE.InstancedMesh(geometry,material,rows*rows);
        tile.mesh.frustumCulled=false;
        tile.mesh.receiveShadow=true;
        tile.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        group.add(tile.mesh);
      }
      const patch=Math.sin(x*.64+Math.cos(z*.41))+Math.cos(z*.78+x*.17);
      const tall=patch+rng()*.95>.97;
      const height=(tall ? .50 : .15)+rng()*(tall ? .48 : .21);
      const width=.78+rng()*.52;
      matrix.makeRotationY(rng()*6.283);
      matrix.scale(scale.set(width,height,width));
      matrix.setPosition(x,y-.035,z);
      tile.mesh.setMatrixAt(count,matrix);
      tint.setHSL(.205+rng()*.055,.39+rng()*.15,.113+rng()*.108+(tall ? .033 : 0));
      tile.mesh.setColorAt(count++,tint);
      tile.y=y;
    }
    if (tile.mesh) {
      tile.mesh.count=count;
      tile.mesh.instanceMatrix.needsUpdate=true;
      if (count) tile.mesh.instanceColor.needsUpdate=true;
    }
  }
  const scale=new THREE.Vector3();
  function update(x,z,time,dt,props) {
    if (!group || !group.visible) return;
    clock.value=time;
    center.value.set(x,z);
    updateTracks(x,z,dt,props);
    const cx=Math.floor(x/size),cz=Math.floor(z/size);
    const lean=GTA.HUD?.getSettings?.()?.lightweight;
    const deadline=performance.now()+(lean ? .7 : 1.6);
    let built=0;
    for (let r=0;r<=3;r++) for (let ix=cx-r;ix<=cx+r;ix++) for (let iz=cz-r;iz<=cz+r;iz++) {
      if (Math.max(Math.abs(ix-cx),Math.abs(iz-cz))!==r) continue;
      const tile=tiles[((ix%side+side)%side)*side+(iz%side+side)%side];
      const tx=(ix+.5)*size,tz=(iz+.5)*size;
      const near=(x-tx)**2+(z-tz)**2<(lean?22*22:37*37);
      if (tile.ix!==ix || tile.iz!==iz) {
        if (tile.mesh) tile.mesh.visible=false;
        if (!near || built>=4 || (built && performance.now()>deadline)) continue;
        fill(tile,ix,iz);
        built++;
      }
      if (tile.mesh) tile.mesh.visible=near && tile.mesh.count>0 && GTA.Visibility.inView(tx,tile.y,tz,12);
    }
  }
  return {init,update,bend,setVisible(value){if(group) group.visible=value;}};
})();
