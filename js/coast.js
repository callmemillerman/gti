// Pacific Cove. Props share geometry and draw calls across each stretch of sand.
window.GTA=window.GTA||{};
GTA.Coast=(()=>{
  const T=THREE,clock={value:0},tiles=[],root=new T.Group();
  const paint=new T.MeshLambertMaterial({color:0xbdbdbd,side:T.DoubleSide});
  const shade=new T.CircleGeometry(1,20);
  const shadow=new T.MeshBasicMaterial({color:0x473624,transparent:true,opacity:.27,depthWrite:false});
  const poses=[];
  const palette=[0xe44739,0xf4a521,0x16b9b0,0x367ad9,0xfb6865,0x8850ab,0xf7d94c];
  const box=new T.BoxGeometry(),pole=new T.CylinderGeometry(.45,.55,1,10);
  const panel=new T.LatheGeometry([new T.Vector2(1.56,0),new T.Vector2(1.5,.17),
    new T.Vector2(.95,.4),new T.Vector2(.35,.56),new T.Vector2(.01,.61)],4,0,Math.PI/6);
  const leaf=new T.SphereGeometry(1,8,5);
  const dummy=new T.Object3D();
  // Give the breakers their own dense strip, with a sparse grid offshore.
  function oceanGeometry(){
    const xs=[-18000,-6000],zs=[-18000,-6500,-5400,-5100];
    for(let x=-4100;x<=-1980;x+=8)xs.push(x);
    for(let z=-4990;z<=-4690;z+=2.5)zs.push(z);
    xs.push(0,18000);zs.push(-4400,18000);
    const geo=new T.PlaneGeometry(1,1,xs.length-1,zs.length-1);
    const p=geo.attributes.position,uv=geo.attributes.uv;
    for(let i=0;i<p.count;i++){
      const x=xs[i%xs.length],z=zs[Math.floor(i/xs.length)];
      p.setXYZ(i,x,-z,0);uv.setXY(i,.5+x/36000,.5-z/36000);
    }
    return geo;
  }
  function init(scene,water){
    scene.add(root);
    water.material.envMapIntensity=.85;
    water.material.metalness=.38;
    water.material.roughness=.2;
    water.material.onBeforeCompile=shader=>{
      shader.uniforms.surfTime=clock;
      const common=`
        uniform float surfTime;
        varying vec3 surf;
        float swell(vec2 p){
          return sin(p.y*.29-p.x*.042-surfTime*1.56+.55*sin(p.x*.108))
            +.44*sin(p.y*.51+p.x*.142-surfTime*2.12)
            +.22*sin(p.y*.86-p.x*.24-surfTime*2.85);
        }
        `;
      shader.vertexShader=common+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 p=vec2(position.x,-position.y);
        float beach=-4790.-16.*sin(p.x*.009)-6.*cos(p.x*.021);
        float d=beach-p.y;
        float fade=(1.-smoothstep(700.,920.,abs(p.x+3040.)))*smoothstep(-8.,8.,d)*(1.-smoothstep(126.,185.,d));
        transformed.z+=fade*.48*swell(p);
        surf=vec3(p,d);
      `);
      shader.fragmentShader=common+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec2 sea=surf.xy;
        float wave=swell(sea);
        vec3 waveN=normalize(vec3((wave-swell(sea+vec2(.25,0.)))*1.5,1.,(wave-swell(sea+vec2(0.,.25)))*1.5));
        normal=normalize(normal+.75*(mat3(viewMatrix)*waveN));
      `).replace('#include <output_fragment>',`
        float shallows=(1.-smoothstep(690.,850.,abs(sea.x+3040.)))*(1.-smoothstep(48.,160.,abs(surf.z)));
        float crest=smoothstep(.74,1.27,wave);
        float wash=1.-smoothstep(0.,5.5,abs(surf.z-1.8*wave-1.8*sin(surfTime*1.56)));
        float bubbles=.65+.2*sin(sea.x*3.+sea.y*2.+wave*5.)+.15*sin(sea.y*6.-surfTime);
        vec3 litWater=vec3(.012,.32,.38)*(.12+min(1.,length(outgoingLight)));
        outgoingLight=mix(outgoingLight,litWater,.58*shallows);
        outgoingLight+=vec3(.75,.93,.98)*(.04+min(1.,length(outgoingLight)*2.))*
          bubbles*(max(crest*.78,wash)*shallows+.045*crest);
        #include <output_fragment>
      `);
    };
    for(let x=-3690;x< -2390;x+=100)tiles.push({x,group:null});
  }

  function build(tile){
    const rng=GTA.Math.createRNG(7721+tile.x),group=new T.Group(),day=new T.Group();
    const colors=()=>palette[Math.floor(rng()*palette.length)];
    const sand=GTA.World.getTerrainHeight;
    const batches=new Map(),people=new T.Group();
    function add(geo,color,x,y,z,w,h,d,yaw=0,roll=0,pitch=0){
      dummy.position.set(x,y,z);dummy.scale.set(w,h,d);
      dummy.rotation.set(pitch,yaw,roll,'YXZ');dummy.updateMatrix();
      put(geo,color,dummy.matrix);
    }
    function put(geo,color,matrix){
      if(!batches.has(geo))batches.set(geo,[]);
      batches.get(geo).push([matrix.clone(),new T.Color(color)]);
    }
    function flush(parent){
      for(const [geo,items] of batches){
        const mesh=new T.InstancedMesh(geo,geo===shade?shadow:paint,items.length);
        items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
        mesh.receiveShadow=geo!==shade;mesh.castShadow=geo!==shade&&parent!==people;
        parent.add(mesh);
      }
      batches.clear();
    }
    const x0=tile.x;
    // Planked walk, benches and palms along the waterfront.
    for(let i=0;i<200;i++)add(box,i%3===0?0xb38961:0xc39c78,x0+i*.5+.25,2.51,-4656,.487,.085,5);
    for(let i=0;i<5;i++){
      const x=x0+6+i*20,z=-4661-rng()*2,h=6+rng()*4;
      add(pole,0x936344,x,2.3+h*.5,z,.46,h,.46);
      for(let j=0;j<13;j++){
        const a=j*2.4,r=1.4+rng()*.5;
        add(leaf,j%2?0x487630:0x699239,x+r*Math.sin(a),2.4+h+.35*Math.sin(j),z+r*Math.cos(a),.46,.21,2.12,a,0,.42*Math.sin(j));
      }
      for(const dx of [8,9.6])add(box,0x394854,x+dx,2.77,-4654,.1,.46,.46);
      for(const y of [3,3.33,3.53])add(box,0x865335,x+8.8,y,y===3?-4654:-4653.7,2,.14,y===3?.6:.1);
    }
    if((x0+3690)%300===0){
      const x=x0+50,z=-4745,y=sand(x,z);
      for(const dx of [-1.4,1.4])for(const dz of [-1,1])add(box,0xebe6c8,x+dx,y+1,z+dz,.18,2.6,.18);
      add(box,0xf6f0d9,x,y+2.2,z,4.8,.24,4.5);
      add(box,0x23a3b0,x,y+2.92,z,3.6,1.3,2.8);
      add(box,0x244252,x,y+4,z,3.48,.92,2.65);
      add(box,0xe44c39,x,y+4.55,z,4.5,.2,3.9);
      add(pole,0xffffff,x+1,y+5.5,z,.065,2.0,.065);
      add(box,0xf6b924,x+1.57,y+6.15,z,1.14,.61,.045);
      for(let i=0;i<11;i++)add(box,0xf4ead4,x,y+.21*i,z+5.3-.29*i,1.35,.21,.34);
    }
    flush(group);
    const guests=[];
    for(let i=0;i<32;i++){
      const x=x0+(i%8)*12.5+4+rng()*5,z=-4676-Math.floor(i/8)*21-rng()*10;
      const y=sand(x,z),color=colors();
      if(Math.abs(x-x0-50)<5&&Math.abs(z+4745)<7&&(x0+3690)%300===0)continue;
      if(rng()<.86){
        const slope=(sand(x,z+1)-sand(x,z-1))*.5;
        add(shade,0xffffff,x+.38,y+.035,z,1.66,1.55,1,0,0,-Math.PI/2-Math.atan(slope));
        add(pole,0xf9f2dd,x,y+1.27,z,.07,2.55,.07);
        for(let j=0;j<12;j++)add(panel,j%2?color:0xfff9ec,x,y+1.94,z,1,1,1,j*Math.PI/6);
        add(leaf,color,x,y+2.57,z,.1,.09,.1);
      }
      for(let j=0;j<(i%3?2:1);j++){
        const tx=x+(j?1:-1)*(1.4+rng()),tz=z+rng()*2-1,ty=sand(tx,tz);
        const yaw=rng()*Math.PI*2;
        add(box,colors(),tx,ty+.032,tz,1.05,.045,2.25,yaw);
        for(const sign of [-1,1])for(const d of [.88,.99])
          add(box,0xfff4da,tx+sign*d*Math.sin(yaw),ty+.058,tz+sign*d*Math.cos(yaw),1.04,.012,.048,yaw);
        if(rng()<.25)continue;
        // Bake the game's civilian poses once, sharing geometry across sunbathers.
        const variant=Math.floor(rng()*12);
        const rig=poses[variant]??=GTA.Character.createHumanoid({role:'civ',rng,shirtColor:colors(),deferModel:true});
        rig.root.position.set(tx,ty+.218,tz);
        rig.root.rotation.y=yaw;
        rig.pelvis.position.y=0;
        rig.pelvis.rotation.x=-Math.PI/2;
        rig.head.rotation.y=(rng()-.5)*.8;
        rig.armL.shoulder.rotation.z=-.15-rng()*.65;
        rig.armR.shoulder.rotation.z=.15+rng()*.65;
        rig.armL.elbow.rotation.x=-rng()*.55;
        rig.legR.hip.rotation.z=.12;
        rig.weaponMount.visible=false;
        rig.root.updateMatrixWorld(true);
        rig.pelvis.traverseVisible(o=>{if(o.isMesh)guests.push([o.geometry,o.material.color,o.matrixWorld.clone()])});
      }
    }
    flush(day);
    for(const item of guests)put(...item);
    flush(people);day.add(people);
    group.add(day);root.add(group);Object.assign(tile,{group,day,people});
  }
  let busy=false;
  function update(x,z,hour,time){
    clock.value=time;
    busy=hour>=7&&hour<19.5;
    let next=null,nearest=700;
    for(const tile of tiles){
      const d=Math.hypot(x-tile.x-50,z+4700);
      if(!tile.group&&d<nearest){next=tile;nearest=d}
      if(tile.group){
        tile.group.visible=d<1000;
        tile.day.visible=busy&&d<500;
        tile.people.visible=d<175;
      }
    }
    if(next){
      build(next);
      next.day.visible=busy&&nearest<500;
      next.people.visible=nearest<175;
    }
  }
  return {init,update,oceanGeometry,root,get busy(){return busy}};
})();
