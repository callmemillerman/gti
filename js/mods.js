// Data-only mods. The offline defaults mirror mods/*.json since browsers
// restrict fetch on file URLs. Drop edited files onto either version to reload.
window.GTA=window.GTA||{};
GTA.Mods=(()=>{
  const defaults=[
    {"id":"unlimited-speed","enabled":false,"acceleration":1.6},
    {"id":"crash-reward","enabled":true,"buildings":5,"minimumImpact":6.5,"scale":2.4},
    {"id":"jesus","enabled":false,"speed":40}
  ];
  const configs=new Map(defaults.map(m=>[m.id,{...m}]));
  const hits=new Set();
  const limits={acceleration:[1,5],buildings:[1,100],minimumImpact:[1,100],scale:[1,5],speed:[.1,10000]};
  const toast=msg=>GTA.HUD.showToast(msg,2.5);
  const config=id=>configs.get(id);
  let flying=false,speed=40;
  function apply(data){
    const base=defaults.find(m=>m.id===data?.id);
    if(!base || typeof data.enabled!=='boolean') throw Error('Invalid mod ID or enabled flag');
    const next={...base};
    for(const [key,value] of Object.entries(data)){
      if(!Object.hasOwn(base,key)) throw Error('Unknown option '+key);
      if(key!=='id' && key!=='enabled'){
        const [lo,hi]=limits[key];
        if(!Number.isFinite(value)||value<lo||value>hi||(key==='buildings'&&!Number.isInteger(value)))
          throw Error('Invalid '+key);
      }
      next[key]=value;
    }
    configs.set(next.id,next);
    if(next.id==="jesus"){speed=next.speed;flying=false;}
    if(next.id==='crash-reward'){
      hits.clear();
      const p=GTA.Game?.getPlayer();
      if(p){delete p.ownedWeapons.nova;if(GTA.Weapons.CATALOG[p.weaponIdx]?.id==='nova')p.weaponIdx=0;}
    }
  }
  const ready=location.protocol==='file:'?Promise.resolve():Promise.all(defaults.map(async m=>{
    try{
      const res=await fetch('mods/'+m.id+'.json',{cache:'no-store'});
      if(!res.ok) throw Error(res.status);
      const data=await res.json();
      if(data.id!==m.id)throw Error('Wrong mod ID');
      apply(data);
    }catch(err){console.warn('Using default for '+m.id,err);}
  }));
  window.addEventListener('dragover',e=>e.preventDefault());
  window.addEventListener('drop',e=>{
    e.preventDefault();
    importFiles(Array.from(e.dataTransfer.files));
  });
  const picker=document.getElementById('mod-files');
  if(picker) picker.addEventListener('change',()=>{
    importFiles(Array.from(picker.files));
    picker.value='';
  });
  async function importFiles(files){
    await ready;
    const results=[];
    for(const file of files){
      try{
        if(!/\.json$/i.test(file.name)||file.size>16384)throw Error('Expected small JSON file');
        const data=JSON.parse(await file.text());
        apply(data);
        results.push(data.id+' '+(data.enabled?'ON':'OFF'));
      }catch(err){results.push('MOD ERROR • '+err.message.slice(0,60));}
    }
    if(results.length){
      const status=results.join(' · ');
      toast(status);
      document.getElementById('mod-status').textContent=status;
    }
  }
  function toggle(code){
    const divine=code==='KeyJ';
    const m=config(divine?'jesus':'unlimited-speed');
    m.enabled=!m.enabled;
    if(divine)flying=false;
    if(divine&&m.enabled)return toast('JESUS • Invincible • L Fly • B Lightning');
    toast((divine?'JESUS':'UNLIMITED SPEED')+' • '+(m.enabled?'ON':'OFF'));
  }
  function crash(b,impact){
    const m=config('crash-reward');
    const p=GTA.Game.getPlayer();
    if(!m.enabled||impact<m.minimumImpact||p.ownedWeapons.nova||b.collapsed)return;
    const key=b.id??(b.x+','+b.z);
    if(hits.has(key))return;
    hits.add(key);
    if(hits.size<m.buildings){toast('BUILDINGS HIT • '+hits.size+'/'+m.buildings);return;}
    p.ownedWeapons.nova=true;
    p.weaponIdx=GTA.Weapons.CATALOG.findIndex(w=>w.id==='nova');
    toast('NOVA BLASTER UNLOCKED • [7] ON FOOT');
  }
  const enabled=()=>config('jesus').enabled;
  const bolts=[];
  function dress(rig,on){
    if(on&&!rig.robe){
      const g=rig.robe=new THREE.Group();
      rig.root.add(g);
      function part(geo,color,x,y,z,glow=false){
        const m=new THREE.Mesh(geo,glow?new THREE.MeshBasicMaterial({color}):new THREE.MeshStandardMaterial({color}));
        m.position.set(x,y,z);g.add(m);return m;
      }
      const ivory=0xfff6db,red=0xa02127,hair=0x402419;
      part(new THREE.CylinderGeometry(.255,.39,1.21,18),ivory,0,.83,0).scale.z=.83;
      part(new THREE.CylinderGeometry(.314,.32,.09,18),red,0,.91,0).scale.z=.85;
      part(new THREE.BoxGeometry(.135,.72,.49),red,0,1.19,0).rotation.z=.63;
      part(new THREE.SphereGeometry(.205,16,12),hair,0,1.59,-.09).scale.set(1,1.39,.83);
      part(new THREE.SphereGeometry(.135,12,10),hair,0,1.49,.139).scale.z=.74;
      part(new THREE.TorusGeometry(.28,.023,8,36),0xffcf48,0,2,0,true).rotation.x=Math.PI/2;
    }
    if(rig.robe)rig.robe.visible=on;
  }
  // Keep the scene light count constant. Adding a PointLight would invalidate
  // lit materials throughout the city both on impact and on expiry.
  const idleBolts=[];
  const boltLimit=12,boltDuration=.32;
  let boltGeometry,boltMaterial,flashMap;
  function initBoltResources(){
    // Join the original zigzag with continuous five-sided rings in one draw.
    const positions=[],indices=[];
    for(let i=0;i<=24;i++){
      const x=Math.sin(i*17)*2,z=i?Math.cos(i*8)*2:0;
      for(let j=0;j<5;j++){
        const angle=j*Math.PI*2/5;
        positions.push(x+.13*Math.cos(angle),i*4,z+.13*Math.sin(angle));
        if(!i)continue;
        const a=(i-1)*5+j,b=(i-1)*5+(j+1)%5;
        indices.push(a,a+5,b,b,a+5,b+5);
      }
    }
    boltGeometry=new THREE.BufferGeometry();
    boltGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    boltGeometry.setIndex(indices);
    boltMaterial=new THREE.MeshBasicMaterial({color:0xcafaff,toneMapped:false});
    const pixels=new Uint8Array(64*64*4);
    for(let i=0;i<4096;i++){
      const d=Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32;
      pixels.set([255,255,255,Math.round(255*Math.max(0,1-d)**3)],i*4);
    }
    flashMap=new THREE.DataTexture(pixels,64,64);
    flashMap.magFilter=flashMap.minFilter=THREE.LinearFilter;
    flashMap.needsUpdate=true;
  }
  function createBolt(){
    if(!boltGeometry)initBoltResources();
    const group=new THREE.Group();
    const flash=new THREE.Sprite(new THREE.SpriteMaterial({
      map:flashMap,color:0x87cbff,transparent:true,blending:THREE.AdditiveBlending,
      depthWrite:false,toneMapped:false
    }));
    flash.scale.set(18,18,1);
    flash.position.y=2;
    group.add(new THREE.Mesh(boltGeometry,boltMaterial),flash);
    return {group,flash,life:0};
  }
  function lightning(scene,x,y,z,onKill){
    if(!scene||![x,y,z].every(Number.isFinite))return;
    const bolt=bolts.length>=boltLimit?bolts.shift():idleBolts.pop()||createBolt();
    bolt.life=boltDuration;
    bolt.flash.material.opacity=1;
    bolt.group.position.set(x,y,z);
    if(bolt.group.parent!==scene)scene.add(bolt.group);
    bolts.push(bolt);
    GTA.Audio.playExplosion();
    GTA.Weapons.spawnExplosion(x,y,z,.8,!!GTA.Coop.joined,onKill);
  }
  function nearestLightningTarget(p){
    let best=null,bestDist=160;
    function consider(x,y,z){
      const dist=Math.hypot(x-p.x,y-p.y,z-p.z);
      if(dist<bestDist){
        bestDist=dist;
        best={x,y,z};
      }
    }
    for(const v of GTA.Vehicles.getList()){
      if(!v.destroyed)consider(v.x,v.y+v.spec.h*.5,v.z);
    }
    for(const n of GTA.NPCs.getActiveList()){
      if(n.state!=='dead'&&!n.vehicle)consider(n.x,n.y+.9,n.z);
    }
    for(const rp of GTA.Coop.getRemotePlayers()){
      if(!rp.dead&&!rp.vehicle)consider(rp.x,rp.y+.9,rp.z);
    }
    return best??{x:p.x,y:GTA.World.getDriveHeight(p.x,p.z,p.y)+.4,z:p.z};
  }
  function power(e,p,scene,onCrime){
    if(!enabled()||p.vehicle||p.dead||GTA.Interiors.isActive()||GTA.Boarding.active())return false;
    if(e.code==='KeyL'){
      if(!e.repeat){
        flying=!flying;
        if(flying){p.y+=1;p.parachuteOpen=false;p.tumbleTimer=0;}
        toast(flying?'FLIGHT • Space up • Shift down • Wheel speed':'FLIGHT OFF');
      }
      return true;
    }
    if(flying&&e.code==='Space')return true;
    if(e.code!=='KeyB')return false;
    if(!e.repeat){
      const {x,y,z}=nearestLightningTarget(p);
      lightning(scene,x,y,z,onCrime);
      GTA.Coop.sendEvent({kind:'lightning',x,y,z});
    }
    return true;
  }
  function update(p,dt){
    for(let i=bolts.length-1;i>=0;i--){
      const b=bolts[i];
      b.life-=dt;
      if(b.life>0){
        b.flash.material.opacity=(b.life/boltDuration)**2;
        continue;
      }
      b.group.removeFromParent();
      idleBolts.push(b);
      bolts.splice(i,1);
    }
    const on=enabled()&&!p.dead&&!p.vehicle&&!GTA.Boarding.active();
    dress(p.rig,on);
    if(!on||GTA.Interiors.isActive())flying=false;
    if(enabled()&&!p.dead)p.hp=p.maxHp;
  }
  function fly(p,k,yaw,dt){
    if(!flying)return false;
    const startX=p.x,startY=p.y,startZ=p.z;
    const x=Number(!!k.KeyD)-Number(!!k.KeyA),z=Number(!!k.KeyS)-Number(!!k.KeyW);
    const y=Number(!!k.Space)-Number(!!(k.ShiftLeft||k.ShiftRight));
    const step=speed*dt/Math.max(1,Math.hypot(x,y,z));
    const edge=GTA.World.ISLAND_HALF-2;
    p.x=GTA.Math.clamp(p.x+(x*Math.cos(yaw)+z*Math.sin(yaw))*step,-edge,edge);
    p.z=GTA.Math.clamp(p.z+(z*Math.cos(yaw)-x*Math.sin(yaw))*step,-edge,edge);
    p.y=Math.max(GTA.World.getDriveHeight(p.x,p.z,p.y)+.3,Math.min(2000,p.y+y*step));
    p.vx=p.vy=p.vz=0;p.grounded=false;p.yaw=yaw+Math.PI;
    p.y=Math.max(p.y,GTA.Vehicles.personSupportHeight(p,startY));
    GTA.Vehicles.resolvePersonCollision(p,startX,startZ);
    p.rig.root.visible=true;p.rig.root.position.set(p.x,p.y,p.z);
    p.rig.root.rotation.set(0,p.yaw,0);
    GTA.Character.updateAnimation(p.rig,dt,{state:'idle',speed:0,grounded:false});
    return true;
  }
  function scroll(delta){
    if(!flying)return false;
    speed=GTA.Math.clamp(speed*(delta>0?.8:1.25),.1,10000);
    toast('FLIGHT • '+speed.toFixed(1)+' m/s');return true;
  }
  return {apply,ready,config,toggle,crash,update,power,scroll,fly,dress,lightning,size:1,
    get invincible(){return enabled();}};
})();
