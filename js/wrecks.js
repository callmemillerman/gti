// Vehicle-specific destruction visuals. Geometry stays private to the wreck.
window.GTA = window.GTA || {};
GTA.Wrecks = (() => {
  // Preserve seams, vents and window contrast even on single-atlas models.
  const finishes=new Map();
  function finishFor(source) {
    const map=source.map || null;
    if (finishes.has(map)) return finishes.get(map);
    const mat=new THREE.MeshStandardMaterial({
      map, vertexColors:true, roughness:0.86, metalness:0.23, side:THREE.DoubleSide
    });
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 wreckPosition;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n wreckPosition=position;');
      shader.fragmentShader=`
        varying vec3 wreckPosition;
        float sootHash(vec3 p) {
          p=fract(p*vec3(.1031,.1030,.0973));
          p+=dot(p,p.yxz+33.33);
          return fract((p.x+p.y)*p.z);
        }
        float soot(vec3 p) {
          vec3 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(
            mix(mix(sootHash(i),sootHash(i+vec3(1,0,0)),f.x),
                mix(sootHash(i+vec3(0,1,0)),sootHash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(sootHash(i+vec3(0,0,1)),sootHash(i+vec3(1,0,1)),f.x),
                mix(sootHash(i+vec3(0,1,1)),sootHash(i+1.),f.x),f.y),f.z);
        }
      `+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        #ifdef USE_MAP
          float value=dot(diffuseColor.rgb,vec3(.3,.59,.11));
          diffuseColor.rgb=vec3(.1+1.14*sqrt(value));
        #endif
        float ash=.54*soot(wreckPosition*5.)+.32*soot(wreckPosition*23.)+.14*soot(wreckPosition*132.);
        diffuseColor.rgb*=mix(vec3(.17,.17,.17),vec3(1.06,1.04,1.),smoothstep(.28,.76,ash));
      `);
    };
    finishes.set(map,mat);
    return mat;
  }
  const cinder = new THREE.MeshStandardMaterial({color:0x302a26,roughness:0.94});
  const shard = new THREE.BoxGeometry();
  const ember = new THREE.MeshBasicMaterial({color:new THREE.Color(5,1.3,0.08)});
  let plume;

  function plumeMap() {
    if (plume) return plume;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=128;
    const ctx=canvas.getContext('2d');
    const rand=GTA.Math.createRNG(531);
    for (let i=0;i<100;i++) {
      const angle=rand()*Math.PI*2, r=rand()*43;
      const x=64+Math.cos(angle)*r, y=64+Math.sin(angle)*r;
      const g=ctx.createRadialGradient(x,y,0,x,y,10+rand()*11);
      g.addColorStop(0,'rgba(255,255,255,.7)');
      g.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=g;
      ctx.fillRect(0,0,128,128);
    }
    plume=new THREE.CanvasTexture(canvas);
    return plume;
  }

  // Show charred paint immediately. Spread private geometry copies and
  // deformation across frames so multiple wrecks share one time budget.
  const pending = [];
  function finishDamage() {
    const deadline = performance.now() + 2;
    while (pending.length) {
      const job = pending.pop();
      if (job.v.meshData.root.parent) job.run();
      if (performance.now() >= deadline) break;
    }
  }

  function scorch(v,group) {
    if (!group || group.userData.burned) return;
    group.userData.burned=true;
    const {w,h,l}=v.spec;
    const root=v.meshData.root;
    root.updateWorldMatrix(true,true);
    const inv=root.matrixWorld.clone().invert();
    const p=new THREE.Vector3();
    group.traverse(o=>{
      if (!o.isMesh || !o.geometry.attributes.position) return;
      if (/glass|window|light|windshield/i.test(o.name+' '+o.material.name) ||
          o.material.transparent && !o.material.alphaTest) {
        o.visible=false;
        return;
      }
      const source = o.material;
      const toBody = new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld);
      o.material = cinder;
      pending.push({v, run() {
        if (!o.userData.dented) o.geometry=o.geometry.clone();
        o.userData.burnedMesh=true;
        const back=toBody.clone().invert();
        const pos=o.geometry.attributes.position;
        const shades=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
        const wheel=/wheel|tire|tyre/i.test(o.name);
        const normalMatrix=new THREE.Matrix3().getNormalMatrix(toBody);
        const normal=new THREE.Vector3();
        const normals=o.geometry.attributes.normal;
        for (let i=0;i<pos.count;i++) {
          p.fromBufferAttribute(pos,i).applyMatrix4(toBody);
          const x=p.x/w, y=p.y/h, z=p.z/l;
          const fold=Math.sin(21*x+8*y)*Math.cos(24*z-10*y);
          const hood=GTA.Math.smoothstep(0.16,0.46,z);
          const roof=GTA.Math.smoothstep(0.48,0.98,y);
          if (!wheel && v.category==='car') {
            p.y+=h*((0.19+0.16*fold)*hood*Math.max(0,y)-roof*(0.25+0.22*x+0.09*fold));
            p.z-=l*(0.085+fold*0.04)*hood;
            p.x+=w*(0.044*fold+0.06*x)*(hood+roof);
          }
          // Some cars bake the windshield into the body atlas. Darken the
          // sloping cabin faces separately from the roof and door panels.
          const windowFace=v.category==='car' && y>0.54 && Math.abs(z)<0.34 && normals &&
            Math.abs(normal.fromBufferAttribute(normals,i).applyNormalMatrix(normalMatrix).y)<0.8;
          const ash=windowFace ? 0.005 : wheel ? 0.022 : 0.026+0.095*(0.5+0.5*fold)*(1-0.72*hood)+0.017*roof;
          shades.setXYZ(i,ash*(1+hood*0.7),ash*0.85,ash*0.74);
          p.applyMatrix4(back);
          pos.setXYZ(i,p.x,p.y,p.z);
        }
        o.geometry.setAttribute('color',shades);
        pos.needsUpdate=true;
        o.geometry.computeVertexNormals();
        o.geometry.computeBoundingSphere();
        o.material = finishFor(source);
      }});
    });
  }

  // Keep the shader light count constant, even during chain explosions.
  const fireLight = new THREE.PointLight(0xff7a24, 0, 9);
  function updateLight(vehicles, camera) {
    finishDamage();
    fireLight.intensity = 0;
    let best = 0;
    for (const v of vehicles) {
      const w = v.wreck;
      if (!w || v.lodMode !== 'near' || !w.brightness) continue;
      const score = w.brightness / (25 + camera.position.distanceToSquared(w.origin));
      if (score <= best) continue;
      best = score;
      fireLight.position.copy(w.origin);
      fireLight.distance = 9 * w.scale;
      fireLight.intensity = w.brightness;
    }
  }

  function ignite(v,scene) {
    if (v.wreck) return;
    const md=v.meshData;
    scorch(v,md.bodyGroup);
    scorch(v,md.realisticGroup);
    for (const pivot of md.wheelPivots) scorch(v,pivot);
    if (md.lodProxy) md.lodProxy.material=cinder;
    const rng=GTA.Math.createRNG(91+v.id);
    const group=new THREE.Group();
    scene.add(group);
    const scale=Math.min(1.65,v.spec.w/2);
    const origin = new THREE.Vector3(v.x, v.y + scale, v.z);
    const particles=[];
    for (let i=0;i<36;i++) {
      const fire=i<17;
      const mat=new THREE.SpriteMaterial({map:plumeMap(),transparent:true,depthWrite:false,
        blending:fire?THREE.AdditiveBlending:THREE.NormalBlending});
      const sprite=new THREE.Sprite(mat);
      group.add(sprite);
      particles.push({sprite,fire,phase:rng(),dx:(rng()-.5)*1.35,dz:(rng()-.5)*1.28,
        life:fire?0.48+rng()*.55:2.8+rng()*2.2});
    }
    const debris=[];
    for (let i=0;i<32;i++) {
      const spark=i>9;
      const mesh=new THREE.Mesh(shard,spark?ember:cinder);
      const size=(spark ? .028 : .18+rng()*.32)*scale;
      mesh.scale.set(size,size*.19,size*(spark?3:1.45));
      mesh.position.set(v.x,v.y+0.85,v.z);
      const velocity=new THREE.Vector3((rng()-.5)*13+v.vx*.35,3+rng()*9,(rng()-.5)*13+v.vz*.35);
      group.add(mesh);
      debris.push({mesh,velocity,spin:rng()*9+3,spark});
    }
    v.wreck={group,particles,debris,origin,brightness:28,scale,age:0};
  }

  function dispose(v) {
    const w=v.wreck;
    if (!w) return;
    w.group.removeFromParent();
    for (const p of w.particles) p.sprite.material.dispose();
    v.wreck=null;
  }

  function update(v,dt) {
    const w=v.wreck;
    if (!w) return;
    const t=w.age+=dt;
    if (t>25) { dispose(v); return; }
    w.group.visible=v.lodMode!=='far';
    const {scale}=w;
    const nose=v.spec.l*0.29;
    const x=v.x+Math.sin(v.yaw)*nose, z=v.z+Math.cos(v.yaw)*nose;
    const y=v.y+v.spec.h*0.53;
    const heat=1-GTA.Math.smoothstep(6,14,t);
    const flash=Math.exp(-t*6);
    w.origin.set(x,y+scale,z);
    w.brightness=flash*28+heat*(2.4+Math.sin(t*25)*.65);
    for (const p of w.particles) {
      const u=(t/p.life+p.phase)%1;
      const {sprite,fire}=p;
      const fade=fire?heat:1-GTA.Math.smoothstep(14,25,t);
      sprite.visible=fade>0 && (fire || u*p.life<t);
      if (!sprite.visible) continue;
      const drift=fire?0.12:1.9*u*u;
      sprite.position.set(x+scale*(p.dx+drift+0.15*Math.sin(7*u+p.phase*9)),
        y+scale*u*(fire?1.8*heat:7.5),z+scale*(p.dz+drift*.43));
      const size=scale*(fire?(1.48-u)*heat+flash*4:1.45+u*4.3);
      sprite.scale.set(size,fire?size*1.65:size,1);
      sprite.material.rotation=p.phase*6+u*(fire ? .48 : 1.8);
      sprite.material.opacity=fade*(1-u)*(fire ? .58 : .84);
      if (fire) sprite.material.color.setRGB(2.25,0.48*(1-u)+0.025,0.025+flash);
      else sprite.material.color.setScalar(0.022+u*.088);
    }
    if (t>6.1) return;
    for (const d of w.debris) {
      const {mesh,velocity}=d;
      if (t>(d.spark?1.35:6)) { mesh.visible=false; continue; }
      velocity.y-=14*dt;
      mesh.position.addScaledVector(velocity,dt);
      const floor=GTA.World.getDriveHeight(mesh.position.x,mesh.position.z,mesh.position.y)+0.04;
      if (mesh.position.y<floor) {
        mesh.position.y=floor;
        velocity.y*=-0.27;
        velocity.x*=0.62;
        velocity.z*=0.62;
        d.spin*=0.55;
      }
      mesh.rotation.x+=d.spin*dt;
      mesh.rotation.z+=d.spin*.63*dt;
    }
  }
  return {fireLight,updateLight,ignite,update,dispose,scorch};
})();
