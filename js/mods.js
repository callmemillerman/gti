// Data-only mods. The offline defaults mirror mods/*.json since browsers
// restrict fetch on file URLs. Drop edited files onto either version to reload.
window.GTA=window.GTA||{};
GTA.Mods=(()=>{
  const defaults=[
    {"id":"unlimited-speed","enabled":true,"acceleration":1.6},
    {"id":"crash-reward","enabled":true,"buildings":5,"minimumImpact":6.5,"scale":2.4},
    {"id":"jesus","enabled":false,"speed":40}
  ];
  const configs=new Map(defaults.map(m=>[m.id,{...m}]));
  const hits=new Set();
  const limits={acceleration:[1,5],buildings:[1,100],minimumImpact:[1,100],scale:[1,5],speed:[.1,10000]};
  const toast=msg=>GTA.HUD.showToast(msg,2.5);
  const config=id=>configs.get(id);
  let flying=false,speed=40,cooldown=0;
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
  function lightning(scene,x,y,z){
    if(!scene||![x,y,z].every(Number.isFinite)||bolts.length>=12)return;
    const group=new THREE.Group();
    group.position.set(x,y,z);scene.add(group);
    const geo=new THREE.CylinderGeometry(.11,.11,1,5);
    const mat=new THREE.MeshBasicMaterial({color:0xcafaff,toneMapped:false});
    const up=new THREE.Vector3(0,1,0);
    let a=new THREE.Vector3();
    for(let i=1;i<=24;i++){
      const b=new THREE.Vector3(Math.sin(i*17)*2,i*4,Math.cos(i*8)*2);
      const m=new THREE.Mesh(geo,mat);
      m.position.lerpVectors(a,b,.5);
      m.scale.y=a.distanceTo(b)+.2;
      m.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
      group.add(m);a=b;
    }
    const flash=new THREE.PointLight(0x87cbff,9,26);
    flash.position.y=3;group.add(flash);
    bolts.push({group,geo,mat,life:.32});
    GTA.Audio.playExplosion();
    GTA.Weapons.spawnExplosion(x,y,z,.8);
  }
  function power(e,p,scene,yaw,pitch){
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
    if(!e.repeat&&cooldown<=0){
      cooldown=.65;
      const d=GTA.Math.clamp((p.y+1.6-GTA.World.getTerrainHeight(p.x,p.z))/Math.max(.01,Math.tan(pitch)),5,160);
      const x=p.x-Math.sin(yaw)*d,z=p.z-Math.cos(yaw)*d,y=GTA.World.getDriveHeight(x,z,p.y)+.4;
      lightning(scene,x,y,z);
      GTA.Coop.sendEvent({kind:'lightning',x,y,z});
    }
    return true;
  }
  function update(p,dt){
    cooldown-=dt;
    for(let i=bolts.length-1;i>=0;i--){
      const b=bolts[i];
      if((b.life-=dt)>0)continue;
      b.group.removeFromParent();b.geo.dispose();b.mat.dispose();bolts.splice(i,1);
    }
    const on=enabled()&&!p.dead&&!p.vehicle&&!GTA.Boarding.active();
    dress(p.rig,on);
    if(!on||GTA.Interiors.isActive())flying=false;
    if(enabled()&&!p.dead)p.hp=p.maxHp;
  }
  function fly(p,k,yaw,dt){
    if(!flying)return false;
    const x=Number(!!k.KeyD)-Number(!!k.KeyA),z=Number(!!k.KeyS)-Number(!!k.KeyW);
    const y=Number(!!k.Space)-Number(!!(k.ShiftLeft||k.ShiftRight));
    const step=speed*dt/Math.max(1,Math.hypot(x,y,z));
    const edge=GTA.World.ISLAND_HALF-2;
    p.x=GTA.Math.clamp(p.x+(x*Math.cos(yaw)+z*Math.sin(yaw))*step,-edge,edge);
    p.z=GTA.Math.clamp(p.z+(z*Math.cos(yaw)-x*Math.sin(yaw))*step,-edge,edge);
    p.y=Math.max(GTA.World.getDriveHeight(p.x,p.z,p.y)+.3,Math.min(2000,p.y+y*step));
    p.vx=p.vy=p.vz=0;p.grounded=false;p.yaw=yaw+Math.PI;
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
