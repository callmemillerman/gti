// Weapons, Projectiles, Pickups & Particle Effects (Smoke, Sparks, Explosions)

window.GTA = window.GTA || {};

GTA.Weapons = (function () {
  const M = GTA.Math;

  const CATALOG = [
    { id: 'fists', name: 'FISTS', melee: true, dmg: 18, range: 2.3, cooldown: 0.34, auto: false },
    { id: 'bat', name: 'BASEBALL BAT', melee: true, dmg: 36, range: 2.7, cooldown: 0.45, auto: false },
    { id: 'pistol', name: '9MM PISTOL', melee: false, dmg: 28, speed: 135, cooldown: 0.28, spread: 0.025, auto: false },
    { id: 'smg', name: 'MICRO SMG', melee: false, dmg: 17, speed: 145, cooldown: 0.09, spread: 0.06, auto: true },
    { id: 'rifle', name: 'CARBINE RIFLE', melee: false, dmg: 34, speed: 175, cooldown: 0.13, spread: 0.02, auto: true },
    { id: 'rpg', name: 'RPG LAUNCHER', melee: false, dmg: 160, speed: 68, cooldown: 1.05, spread: 0.01, explosive: true, auto: false },
    { id:'nova', name:'NOVA BLASTER', speed:110, dmg:95, cooldown:.18, spread:0, auto:true, infinite:true }
  ];

  let scene = null;
  const projectiles = [];
  const particles = [];
  const worldPickups = [];

  const bulletGeo = new THREE.SphereGeometry(0.11, 5, 5);
  const rocketGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.7, 6);
  const bombGeo = new THREE.CylinderGeometry(0.28, 0.36, 1.5, 8);
  const smokeGeo = new THREE.SphereGeometry(0.55, 6, 5);

  function init(threeScene) {
    scene = threeScene;
    projectiles.length = 0;
    particles.length = 0;
    worldPickups.length = 0;
  }

  function spawnSmoke(x, y, z, color = 0xd1d5db, scale = 0.7) {
    if (particles.length > 180) return;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 });
    const mesh = new THREE.Mesh(smokeGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    scene.add(mesh);
    particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 2.5,
      vy: 1.5 + Math.random() * 2.5,
      vz: (Math.random() - 0.5) * 2.5,
      life: 0.75 + Math.random() * 0.4,
      maxLife: 1.1,
      grow: 1.8
    });
  }

  function spawnExplosion(x, y, z, scale = 1.0, visualsOnly = false, onKill) {
    // Fireball core
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.95 });
    const fire = new THREE.Mesh(new THREE.SphereGeometry(2.2 * scale, 10, 8), fireMat);
    fire.position.set(x, y, z);
    scene.add(fire);
    particles.push({
      mesh: fire,
      vx: 0, vy: 2.0, vz: 0,
      life: 0.55,
      maxLife: 0.55,
      grow: 4.5 * scale
    });

    for (let i = 0; i < 10; i++) {
      spawnSmoke(
        x + (Math.random() - 0.5) * 3 * scale,
        y + Math.random() * 2,
        z + (Math.random() - 0.5) * 3 * scale,
        i % 2 === 0 ? 0xfbbf24 : 0x374151,
        1.1 * scale
      );
    }

    if (visualsOnly || GTA.SharedWorld?.active) return;
    // Area damage to nearby vehicles & NPCs
    const radius = 12 * scale;
    for (const v of GTA.Vehicles.getList()) {
      const d = M.dist2D(x, z, v.x, v.z);
      if (d < radius && Math.abs(v.y - y) < 8) {
        const falloff = 1 - d / radius;
        GTA.Vehicles.applyVehicleDamage(v, 48 * falloff, particleInterface);
        v.vy += 5 * falloff;
      }
    }
    if (GTA.NPCs) {
      GTA.NPCs.damageArea(x, y, z, radius, 150, 'player', onKill);
    }
  }

  function spawnParticle(x, y, z, vx, vy, vz, life = 0.5, color = 0x94a3b8, scale = 0.3) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 });
    const mesh = new THREE.Mesh(smokeGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    scene.add(mesh);
    particles.push({ mesh, vx, vy, vz, life, maxLife: life, grow: 0.35 });
  }

  let nextDrop=1;
  function packDrops() {
    return worldPickups.map(p=>[p.id,p.type,p.x,p.y,p.z,p.amount]);
  }

  function removeDrop(i) {
    const [p]=worldPickups.splice(i,1);
    scene.remove(p.mesh);
    p.mesh.material.dispose();
    p.mesh.geometry.dispose();
  }

  function readDrops(rows) {
    const ids=new Set(rows.map(r=>r[0]));
    for (let i=worldPickups.length-1;i>=0;i--) {
      if (!ids.has(worldPickups[i].id)) removeDrop(i);
    }
    for (const [id,...values] of rows) {
      if (!worldPickups.some(p=>p.id===id)) spawnWorldPickup(...values,id);
    }
  }

  function claimDrop(id,st) {
    const i=worldPickups.findIndex(p=>p.id===id);
    const p=worldPickups[i];
    if (!p || !st || st.dead || st.veh || !(Math.hypot(st.x-p.x,st.y-p.y,st.z-p.z)<4)) return;
    removeDrop(i);
    return {type:'dropAward',amount:p.amount};
  }

  function spawnWorldPickup(type, x, y, z, amount = 50, id=nextDrop++) {
    if (worldPickups.length > 40) {
      const old = worldPickups.shift();
      scene.remove(old.mesh);
    }
    const colors = { cash: 0x22c55e, health: 0xef4444, ammo: 0xf59e0b };
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.45, 0.45),
      new THREE.MeshBasicMaterial({ color: colors[type] || 0x22c55e })
    );
    mesh.position.set(x, y + 0.5, z);
    scene.add(mesh);
    worldPickups.push({ id, mesh, x, y, z, type, amount, life: 45 });
  }

  function fireProjectile(opts) {
    const {
      x, y, z, dx, dy, dz,
      speed = 140,
      dmg = 25,
      owner = 'player',
      explosive = false
    } = opts;
    const mat = new THREE.MeshBasicMaterial({ color: explosive ? 0xf97316 : 0xfef08a });
    const mesh = new THREE.Mesh(explosive ? rocketGeo : bulletGeo, mat);
    mesh.position.set(x, y, z);
    if(opts.nova){
      mat.color.setRGB(.2,3.2,5);
      mesh.scale.setScalar(2.5);
      for(let i=0;i<9;i++){
        const a=i*Math.PI*2/9;
        spawnParticle(x,y,z,Math.cos(a)*4,Math.sin(a)*4,2,.25,i%2?0xff37e6:0x3cffff,.18);
      }
    }
    if (explosive) {
      mesh.lookAt(x + dx, y + dy, z + dz);
      mesh.rotateX(Math.PI / 2);
    }
    scene.add(mesh);
    projectiles.push({
      mesh, x, y, z,
      vx: dx * speed, vy: dy * speed, vz: dz * speed,
      dmg, owner, explosive,
      gravity: false,
      isBomb: false,
      life: explosive ? 3.5 : 1.1
    });
  }

  function dropBomb(opts) {
    const { x, y, z, vx = 0, vy = -4, vz = 0, owner = 'player' } = opts;
    const mat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const mesh = new THREE.Mesh(bombGeo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.x = Math.PI * 0.5;
    scene.add(mesh);
    projectiles.push({
      mesh, x, y, z,
      vx, vy, vz,
      dmg: 320,
      owner,
      explosive: true,
      gravity: true,
      isBomb: true,
      life: 14.0
    });
  }

  function fireVehicleWeapon(v, owner = 'player', targetPos = null) {
    const isTank = v.type === 'tank';
    const isJet = v.category === 'jet';
    let fx, fy, fz;
    if (isTank) {
      const yaw = v.turretYaw !== undefined ? v.turretYaw : v.yaw;
      fx = Math.sin(yaw);
      fz = Math.cos(yaw);
      fy = 0.04;
      if (targetPos) {
        const dx = targetPos.x - v.x;
        const dy = (targetPos.y + 0.8) - (v.y + 1.85);
        const dz = targetPos.z - v.z;
        const d = Math.max(1, Math.hypot(dx, dy, dz));
        fx = dx / d; fy = dy / d; fz = dz / d;
      }
    } else {
      fx = Math.sin(v.yaw) * Math.cos(v.pitch);
      fy = Math.sin(v.pitch);
      fz = Math.cos(v.yaw) * Math.cos(v.pitch);
      if (targetPos) {
        const dx = targetPos.x - v.x;
        const dy = (targetPos.y + 0.5) - (v.y + 1.2);
        const dz = targetPos.z - v.z;
        const d = Math.max(1, Math.hypot(dx, dy, dz));
        fx = dx / d; fy = dy / d; fz = dz / d;
      }
    }
    GTA.Audio.playGunshot(isJet || isTank ? 'rpg' : 'rifle');
    fireProjectile({
      x: v.x + fx * 5.2,
      y: v.y + (isTank ? 1.85 : 1.2) + fy * 2.5,
      z: v.z + fz * 5.2,
      dx: fx, dy: fy - 0.015, dz: fz,
      speed: isJet ? 220 : (isTank ? 145 : 125),
      dmg: isTank ? 95 : 85,
      owner,
      explosive: isJet || isTank || v.category === 'heli'
    });
  }

  function update(dt, timeSec, player, onPickup, onCrime) {
    // Update projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      if (p.gravity) {
        p.vy -= 26 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.isBomb) {
        p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
        p.mesh.rotateX(Math.PI * 0.5);
      }

      let hit = false;

      // Ground / Elevated Highway / Interior Floor check
      const inLocalInt = GTA.Interiors.isActive() && !GTA.Interiors.isWorldSpace();
      const groundY = inLocalInt ? 0 : GTA.World.getDriveHeight(p.x, p.z, p.y);
      if (p.y <= groundY) {
        hit = true;
      }

      // Building check (skip only currently occupied world-space open storefront)
      if (!hit && !inLocalInt) {
        const col = GTA.World.resolveBuildingCollision(p.x, p.z, p.y, 0.25, GTA.Interiors.getActiveBuildingId());
        if (col.hit) hit = true;
      }

      // Explosives use one damage pass at detonation, including direct hits.
      const vehicleDamage=p.owner==='cop' ? p.dmg*.45 : p.dmg;
      // Vehicle hit check
      if (!hit && !inLocalInt) {
        for (const v of GTA.Vehicles.getList()) {
          if (v.driver === p.owner) continue;
          if (Math.abs(p.y - (v.y + 1.0)) < 1.8 && M.dist2D(p.x, p.z, v.x, v.z) < v.spec.w * 0.75) {
            if (!p.explosive) GTA.Vehicles.applyVehicleDamage(v, vehicleDamage, particleInterface);
            spawnSmoke(p.x, p.y, p.z, 0xfef08a, 0.45);
            hit = true;
            break;
          }
        }
      }

      if(!hit&&inLocalInt&&GTA.Interiors.hitSecurity?.(p,dt))hit=true;

      // NPC hit check
      if (!hit && GTA.NPCs) {
        const hitNpc = GTA.NPCs.checkBulletHit(p.x, p.y, p.z, p.dmg, p.owner);
        if (hitNpc) {
          spawnSmoke(p.x, p.y, p.z, 0xdc2626, 0.35);
          hit = true;
        }
      }

      // Player hit check (enemy bullets & enemy tank/heli shells; ignore coop teammates)
      if (!hit && p.owner !== 'player' && p.owner !== 'coop') {
        if (!player.vehicle) {
          if (Math.abs(p.y - (player.y + 1.0)) < 1.3 && M.dist2D(p.x, p.z, player.x, player.z) < 0.75) {
            player.takeDamage(p.dmg * (p.explosive ? 0.38 : 1));
            hit = true;
          }
        } else if (Math.abs(p.y - (player.vehicle.y + 1.1)) < 2.2 && M.dist2D(p.x, p.z, player.vehicle.x, player.vehicle.z) < player.vehicle.spec.w * 0.7) {
          if (!p.explosive) GTA.Vehicles.applyVehicleDamage(player.vehicle, vehicleDamage * 0.35, particleInterface);
          hit = true;
        }
      }

      if (hit || p.life <= 0) {
        if (p.explosive && hit) {
          const ex = p.x;
          const ey = Math.max(groundY + 0.5, p.y);
          const ez = p.z;
          const blastRad = p.isBomb ? 26 : 11;
          GTA.Audio.playExplosion();
          spawnExplosion(ex, ey, ez, p.isBomb ? 2.5 : 1.15, true);
          if (GTA.NPCs && GTA.NPCs.damageArea) {
            GTA.NPCs.damageArea(ex, ey, ez, blastRad, p.dmg, p.owner);
          }
          for (const v of GTA.Vehicles.getList()) {
            const d = M.dist2D(ex, ez, v.x, v.z);
            if (d < blastRad && Math.abs(ey - v.y) < 12) {
              GTA.Vehicles.applyVehicleDamage(v, vehicleDamage * (1 - d / blastRad), particleInterface);
            }
          }
          if (!inLocalInt && GTA.World.demolishNear) {
            const collapsed = GTA.World.demolishNear(ex, ey, ez, p.isBomb ? 22 : 12);
            if (collapsed > 0) {
              if (onCrime && p.owner === 'player') onCrime(p.isBomb ? 4 : 3);
              if (GTA.HUD) GTA.HUD.showToast('BUILDING DEMOLISHED!', 2.2);
            }
          }
        }
        scene.remove(p.mesh);
        p.mesh.material.dispose();
        projectiles.splice(i, 1);
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.addScalar(pt.grow * dt);
      pt.mesh.material.opacity = Math.max(0, (pt.life / pt.maxLife) * 0.75);
      if (pt.life <= 0) {
        scene.remove(pt.mesh);
        pt.mesh.material.dispose();
        particles.splice(i, 1);
      }
    }

    // Update world pickups
    for (let i = worldPickups.length - 1; i >= 0; i--) {
      const pk = worldPickups[i];
      pk.life -= dt;
      pk.mesh.rotation.y += dt * 3;
      pk.mesh.position.y = pk.y + 0.55 + Math.sin(timeSec * 4 + i) * 0.12;
      if (!player.vehicle && M.dist2D(player.x, player.z, pk.x, pk.z) < 1.6 && Math.abs(player.y - pk.y) < 2) {
        if (GTA.SharedWorld?.active) {
          if (pk.life<(pk.retry??46)) {
            GTA.Coop.sendEvent({kind:'claimDrop',id:pk.id});
            pk.retry=pk.life-.6;
          }
          continue;
        }
        GTA.Audio.playPickup();
        if (onPickup) onPickup(pk.type, pk.amount);
        removeDrop(i);
        continue;
      }
      if (pk.life <= 0) {
        removeDrop(i);
      }
    }
  }

  const particleInterface = { spawnSmoke, spawnExplosion, spawnParticle };

  return {
    CATALOG,
    init,
    spawnSmoke,
    spawnExplosion,
    spawnParticle,
    spawnWorldPickup, packDrops,readDrops,claimDrop,
    fireProjectile,
    dropBomb,
    fireVehicleWeapon,
    update,
    particles: particleInterface
  };
})();
