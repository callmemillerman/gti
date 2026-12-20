// Main Game Loop, GTA Camera, Input Handling, Player Physics & State Machine

window.GTA = window.GTA || {};

GTA.Game = (function () {
  const M = GTA.Math;

  let renderer = null;
  let scene = null;
  let camera = null;
  let composer = null;
  let bloomPass = null;
  let gradePass = null;
  let useComposer = true;
  let timeSec = 0;
  let timeOfDay = 15.85; // Start at crisp sunlit Los Santos afternoon with rich shadows & sky reflections!

  // Camera state (locked-orbit exponential damping for zero shake)
  let camYaw = 0;
  let camPitch = 0.25;
  let camYawGoal = 0;
  let camPitchGoal = 0.25;
  let camDist = 6.5;
  let camMode = 0; // 0: Normal, 1: Far, 2: Close/Hood
  let baseFov = 65;
  let lastShadowTime=-Infinity;
  let shadowInterval=0;
  let bloomScale=1;
  let camInit = false;
  let mouseIdleTimer = 2.0;
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const tmpTargetPos = new THREE.Vector3();
  const tmpDesiredLook = new THREE.Vector3();
  const tmpAimDir = new THREE.Vector3();
  const tmpTargetPoint = new THREE.Vector3();
  const tmpMuzzlePos = new THREE.Vector3();
  const tmpShootDir = new THREE.Vector3();

  function snapCameraAngles(yaw, pitch) {
    camYaw = yaw;
    camYawGoal = yaw;
    camPitch = pitch;
    camPitchGoal = pitch;
    camInit = false;
  }

  // Input state
  const keys = {};
  let mouseDownL = false;
  let mouseDownR = false;
  let dragLook = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  // Wanted system (must evade line-of-sight away from all cops & choppers before timer clears!)
  let wantedStars = 0, majorCrimes = 0;
  let wantedTimer = 0;
  let wantedEvadeMode = false;
  let doorAnim = null; // Smooth walk-in / walk-out building door transition!
  let waypointBeam = null;
  const vehInputObj = { throttle: 0, steer: 0, pitch: 0, roll: 0, handbrake: false, fire: false, wheelie: false, leanForward: false };

  // Player state
  const player = {
    x: -2900,
    y: 2.5,
    z: -400,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    hp: 100,
    maxHp: 100,
    armor: 50,
    stamina: 100,
    maxStamina: 100,
    snacks: 2,
    staminaBoostTimer: 0,
    aimHoldTimer: 0,
    cash: 2500,
    weaponIdx: 0,
    ownedWeapons: { fists: true, bat: false, pistol: true, smg: false, rifle: false, rpg: false },
    ammo: { pistol: 48, smg: 0, rifle: 0, rpg: 0 },
    grounded: true,
    aiming: false,
    crouching: false,
    parachuteOpen: false,
    tumbleTimer: 0,
    surrenderTimer: 0,
    punchTimer: 0,
    attackCooldown: 0,
    dead: false,
    deadTimer: 0,
    vehicle: null,
    rig: null,
    takeDamage(amt) {
      if (this.dead || GTA.Space.active || GTA.Mods.invincible) return;
      if (this.armor > 0) {
        const absorb = Math.min(this.armor, amt * 0.7);
        this.armor -= absorb;
        amt -= absorb;
      }
      this.hp -= amt;
      if (this.hp <= 0) {
        this.hp = 0;
        this.dead = true;
        GTA.Boarding.cancel();
        this.deadTimer = 3.2;
        if (this.vehicle) exitVehicle(true);
      }
    }
  };

  function addCrime(severity) {
    if (wantedStars < 5) {
      majorCrimes = 0;
      wantedStars = Math.min(5, Math.max(wantedStars, severity));
      if (wantedStars < 5 && Math.random() < 0.35) wantedStars++;
    } else if (wantedStars < 7 && severity >= 2 && ++majorCrimes >= 3) {
      majorCrimes = 0;
      wantedStars++;
      if (wantedStars === 6) GTA.HUD.showToast('ALL UNITS • Police, SWAT and military mobilized');
    }
    wantedTimer = 32 + wantedStars * 12;
    wantedEvadeMode = false;
  }

  function enterVehicle(v) {
    const seat=GTA.Vehicles.freeSeat(v);
    if (v.destroyed || seat<0) return;
    if (GTA.Boarding.canAnimate(v)) {
      GTA.Boarding.begin(player,v);
      return;
    }
    // Moving aircraft skip the door animation but still respect the pilot.
    player.seat=seat;
    if(seat>0){
      v.riders[seat]='player';
      player.vehicle=v;
      player.parachuteOpen=false;
      GTA.Audio.playDoor();
      return;
    }
    // Hijack NPC driver if occupied!
    if (v.driver && v.driver !== 'player') {
      GTA.NPCs.ejectDriver(v, addCrime);
      GTA.HUD.showToast('VEHICLE HIJACKED!');
    }
    v.driver = 'player';
    v.doorOpenTimer = 0.7;
    player.vehicle = v;
    player.parachuteOpen = false;
    GTA.Audio.playDoor();
    GTA.HUD.showToast(`${v.spec.name.toUpperCase()}  |  [R] RADIO: ${GTA.Audio.getStationName()}`);
  }

  function exitVehicle(forced = false) {
    const v = player.vehicle;
    if (!v) return;
    GTA.Boarding.cancel();
    const speed = Math.hypot(v.vx, v.vz);
    const seat=player.seat||0;
    if(seat)delete v.riders[seat];
    else{v.driver=null;v.doorOpenTimer=.7;}
    player.seat=0;
    player.vehicle = null;
    GTA.Audio.setRadioOff();
    GTA.Audio.playDoor();

    const rx = Math.cos(v.yaw);
    const rz = -Math.sin(v.yaw);
    const side=(v.category==='car' && !(seat%2)?1:-1)*(v.spec.w*.75+.8);
    player.x=v.x+rx*side;
    player.z=v.z+rz*side;
    player.y = Math.max(v.y + 0.2, GTA.World.getTerrainHeight(player.x, player.z));
    player.rig.root.scale.setScalar(GTA.Mods.size);
    player.vx = v.vx * 0.65;
    player.vy = v.vy * 0.5 + (forced ? 3 : 1);
    player.vz = v.vz * 0.65;

    // Bail out at high speed -> GTA tumble!
    if (speed > 26 || forced) {
      player.tumbleTimer = 1.1;
    }
  }

  function cycleWeapon(dir) {
    const cat = GTA.Weapons.CATALOG;
    const n = cat.length;
    for (let step = 1; step <= n; step++) {
      const idx = (player.weaponIdx + dir * step + n * 2) % n;
      if (player.ownedWeapons[cat[idx].id]) {
        player.weaponIdx = idx;
        GTA.HUD.showToast(cat[idx].name, 1.5);
        return;
      }
    }
  }

  function handleShopPurchase(item) {
    if (!item || player.cash < item.price) {
      GTA.HUD.showToast('NOT ENOUGH CASH!', 1.5);
      return false;
    }
    if (item.kind === 'weapon') {
      if (player.ownedWeapons[item.wepId]) return false;
      player.cash -= item.price;
      player.ownedWeapons[item.wepId] = true;
      if (item.ammoAmt) player.ammo[item.wepId] = (player.ammo[item.wepId] || 0) + item.ammoAmt;
      const wIdx = GTA.Weapons.CATALOG.findIndex(w => w.id === item.wepId);
      if (wIdx >= 0) player.weaponIdx = wIdx;
      GTA.Audio.playPickup();
      GTA.HUD.showToast(`PURCHASED ${item.name.toUpperCase()}!`, 2.0);
      return true;
    }
    if (item.kind === 'ammo') {
      if (!player.ownedWeapons[item.wepId]) return false;
      player.cash -= item.price;
      player.ammo[item.wepId] = (player.ammo[item.wepId] || 0) + item.amt;
      GTA.Audio.playPickup();
      GTA.HUD.showToast(`+${item.amt} ${item.wepId.toUpperCase()} AMMO`, 1.6);
      return true;
    }
    if (item.kind === 'snack') {
      if (player.snacks >= 10) return false;
      player.cash -= item.price;
      player.snacks = Math.min(10, player.snacks + item.amt);
      GTA.Audio.playPickup();
      GTA.HUD.showToast(`BOUGHT SNACK (TOTAL: ${player.snacks}) — [G] TO EAT`, 2.0);
      return true;
    }
    if (item.kind === 'energy') {
      player.cash -= item.price;
      player.stamina = player.maxStamina;
      player.staminaBoostTimer = Math.max(player.staminaBoostTimer, item.dur || 35);
      GTA.Audio.playPickup();
      GTA.HUD.showToast('SPRUNK ENERGY! UNLIMITED SPRINT +15% SPEED!', 2.4);
      return true;
    }
    if (item.kind === 'stamina_max') {
      if (player.maxStamina >= 200) return false;
      player.cash -= item.price;
      player.maxStamina = Math.min(200, player.maxStamina + item.amt);
      player.stamina = player.maxStamina;
      GTA.Audio.playPickup();
      GTA.HUD.showToast(`MAX STAMINA UPGRADED TO ${player.maxStamina}!`, 2.2);
      return true;
    }
    if (item.kind === 'medkit') {
      if (player.hp >= player.maxHp) return false;
      player.cash -= item.price;
      player.hp = player.maxHp;
      GTA.Audio.playPickup();
      GTA.HUD.showToast('HEALTH RESTORED TO 100%', 1.8);
      return true;
    }
    if (item.kind === 'armor') {
      if (player.armor >= 100) return false;
      player.cash -= item.price;
      player.armor = 100;
      GTA.Audio.playPickup();
      GTA.HUD.showToast('KEVLAR ARMOR EQUIPPED (100%)', 1.8);
      return true;
    }
    return false;
  }

  function consumeSnack() {
    if (player.dead || player.vehicle) return;
    if (player.snacks <= 0) {
      GTA.HUD.showToast('NO SNACKS LEFT — VISIT A 24/7 OR AMMU-NATION!', 1.8);
      return;
    }
    if (player.hp >= player.maxHp && player.stamina >= player.maxStamina) {
      GTA.HUD.showToast('HP & STAMINA ALREADY FULL!', 1.3);
      return;
    }
    player.snacks--;
    player.hp = Math.min(player.maxHp, player.hp + 45);
    player.stamina = Math.min(player.maxStamina, player.stamina + 60);
    GTA.Audio.playPickup();
    GTA.HUD.showToast(`ATE SNACK (+45 HP, +60 STAMINA) • ${player.snacks} LEFT`, 2.0);
  }

  function handleActionF() {
    if (player.dead || doorAnim || GTA.Boarding.active()) return;
    // 1. Exit current vehicle
    if (player.vehicle) {
      const v=player.vehicle;
      if (GTA.Boarding.canAnimate(v) && Math.hypot(v.vx,v.vz)<=26 && !v.destroyed) {
        GTA.Boarding.begin(player,v,true);
      } else exitVehicle(false);
      return;
    }
    // 2. Exit current interior with smooth walk-out animation!
    if (GTA.Interiors.isActive()) {
      if (GTA.Interiors.isNearExit(player.x, player.z)) {
        const b = GTA.Interiors.getBuilding();
        const isWorld = GTA.Interiors.isWorldSpace();
        if (isWorld && b) {
          const outPt = { x: b.doorX + Math.sin(b.doorAngle) * 2.2, z: b.doorZ + Math.cos(b.doorAngle) * 2.2 };
          doorAnim = {
            kind: 'exit', bld: b, worldSpace: true, t: 0, dur: 0.48, switched: false,
            startX: player.x, startZ: player.z, endX: outPt.x, endZ: outPt.z, yaw: b.doorAngle
          };
        } else {
          doorAnim = {
            kind: 'exit', bld: b, worldSpace: false, t: 0, dur: 0.52, switched: false,
            startX: player.x, startZ: player.z, endX: 0, endZ: GTA.Interiors.getBounds().hd - 0.5, yaw: 0
          };
        }
      }
      return;
    }
    // 3. Enter nearest building door with smooth walk-in animation (NO instant teleport!)
    const doorBld = GTA.World.getNearestDoor(player.x, player.z, 3.8);
    if (doorBld) {
      const inYaw = doorBld.doorAngle + Math.PI;
      const inX = Math.sin(inYaw);
      const inZ = Math.cos(inYaw);
      const isOpen = doorBld.type!=='bank' && !!(doorBld.hasWindows && doorBld.w >= 14 && doorBld.d >= 14 && doorBld.h >= 7.5);
      doorAnim = {
        kind: 'enter', bld: doorBld, worldSpace: isOpen, t: 0, dur: 0.58, switched: false,
        startX: player.x, startZ: player.z,
        endX: doorBld.doorX + inX * 3.4, endZ: doorBld.doorZ + inZ * 3.4,
        yaw: inYaw
      };
      GTA.Audio.playDoor();
      return;
    }
    // 4. Enter nearest vehicle
    const veh = GTA.Vehicles.findNearest(player.x, player.y, player.z, 5.5);
    if (veh) {
      enterVehicle(veh);
    }
  }

  function handleTalkT() {
    if (player.dead || player.vehicle) return;
    const npc = GTA.NPCs.findNearestTalkable(player.x, player.y, player.z, 3.5);
    if (npc) {
      const line = GTA.NPCs.interactWithNPC(npc);
      if (line) {
        const seed = Math.abs(Math.round((npc.x * 73 + npc.z * 137))) & 0xffff;
        const isFemale = npc.role === 'civ' && (seed % 2 === 1);
        const voice = npc.role === 'civ' ? (isFemale ? 'civ_f' : 'civ') : npc.role;
        const speaker = npc.role === 'clerk' ? '24/7 CLERK'
          : (npc.role === 'military' ? 'SOLDIER'
          : (npc.role === 'cop' ? 'LSPD OFFICER'
          : (npc.role === 'swat' ? 'SWAT COMMANDER' : 'CITIZEN')));
        GTA.HUD.showDialogue(line, 3.6, { speaker, voice, seed });
      }
    }
  }

  function performAttack() {
    if (GTA.Space.active || GTA.Festival.active || player.dead || GTA.Boarding.active() || player.vehicle || player.tumbleTimer > 0) return;
    const wep = GTA.Weapons.CATALOG[player.weaponIdx];
    if (player.attackCooldown > 0) return;

    if (wep.melee) {
      player.attackCooldown = wep.cooldown;
      player.punchTimer = 0.35;
      GTA.Character.triggerMelee(player.rig);
      GTA.Audio.playPunch();
      if (GTA.Coop) GTA.Coop.sendEvent({ kind: 'melee' });
      const hit = GTA.NPCs.checkPlayerMeleeHit(
        player.x, player.y, player.z, player.yaw, wep.range, wep.dmg, addCrime
      );
      if (hit) GTA.Audio.playCrash(0.25);
    } else {
      if (!wep.infinite && (player.ammo[wep.id] || 0) <= 0) {
        GTA.HUD.showToast('OUT OF AMMO!', 1.2);
        return;
      }
      if (!wep.infinite) player.ammo[wep.id]--;
      player.attackCooldown = wep.cooldown;
      GTA.Character.triggerRecoil(player.rig, wep.id === 'rpg');
      GTA.Audio.playGunshot(wep.id);

      // Shoot from the actual 3D gun muzzle directly toward the crosshair target point!
      if (camInit) {
        tmpAimDir.copy(camLook).sub(camPos).normalize();
      } else {
        tmpAimDir.set(
          -Math.sin(camYaw) * Math.cos(camPitch),
          -Math.sin(camPitch),
          -Math.cos(camYaw) * Math.cos(camPitch)
        ).normalize();
      }

      const inInt = GTA.Interiors.isActive();
      const inLocalInt = inInt && !GTA.Interiors.isWorldSpace();
      const activeBldId = GTA.Interiors.getActiveBuildingId();
      const vehs = !inLocalInt ? GTA.Vehicles.getList() : [];
      const npcs = GTA.NPCs.getActiveList();
      let hitDist = 140;
      const startDist = Math.max(1.5, camDist - 0.5);
      for (let d = startDist; d <= 140; d += 1.5) {
        const rx = camPos.x + tmpAimDir.x * d;
        const ry = camPos.y + tmpAimDir.y * d;
        const rz = camPos.z + tmpAimDir.z * d;
        const gY = inLocalInt ? 0 : GTA.World.getDriveHeight(rx, rz, ry);
        if (ry <= gY) { hitDist = d; break; }
        if (!inLocalInt && GTA.World.resolveBuildingCollision(rx, rz, ry, 0.15, activeBldId).hit) { hitDist = d; break; }
        let hitEntity = false;
        for (const v of vehs) {
          if (Math.abs(ry - (v.y + 1.0)) < 1.7 && M.dist2D(rx, rz, v.x, v.z) < v.spec.w * 0.68) {
            hitEntity = true; break;
          }
        }
        if (hitEntity) { hitDist = d; break; }
        for (const n of npcs) {
          if (n.state !== 'dead' && !n.vehicle && ry >= n.y && ry <= n.y + 1.85 && M.dist2D(rx, rz, n.x, n.z) < 0.55) {
            hitEntity = true; break;
          }
        }
        if (hitEntity) { hitDist = d; break; }
      }
      tmpTargetPoint.copy(camPos).addScaledVector(tmpAimDir, hitDist);

      // Face aim direction and immediately align character arms + barrel pitch before reading muzzle!
      player.yaw = Math.atan2(tmpAimDir.x, tmpAimDir.z);
      player.aimHoldTimer = 0.55;
      player.rig.root.position.set(player.x, player.y, player.z);
      player.rig.root.rotation.set(0, player.yaw, 0);
      GTA.Character.updateAnimation(player.rig, 0, {
        speed: 0,
        maxSpeed: 10.2,
        grounded: player.grounded,
        state: player.crouching ? 'crouch' : 'idle',
        aiming: true,
        aimPitch: camPitch,
        weapon: wep.id
      });
      tmpMuzzlePos.set(player.x + tmpAimDir.x * 0.7, player.y + 1.38 + tmpAimDir.y * 0.5, player.z + tmpAimDir.z * 0.7);
      GTA.Character.getMuzzleWorldPos(player.rig, wep.id, tmpMuzzlePos);

      tmpShootDir.copy(tmpTargetPoint).sub(tmpMuzzlePos);
      const sLen = tmpShootDir.length();
      if (sLen > 0.2) tmpShootDir.multiplyScalar(1 / sLen);
      else tmpShootDir.copy(tmpAimDir);
      if (tmpShootDir.dot(tmpAimDir) < 0.5) tmpShootDir.copy(tmpAimDir);

      const bDx = tmpShootDir.x + (Math.random() - 0.5) * wep.spread;
      const bDy = tmpShootDir.y + (Math.random() - 0.5) * wep.spread;
      const bDz = tmpShootDir.z + (Math.random() - 0.5) * wep.spread;
      GTA.Weapons.fireProjectile({
        nova: wep.id==='nova',
        x: tmpMuzzlePos.x,
        y: tmpMuzzlePos.y,
        z: tmpMuzzlePos.z,
        dx: bDx,
        dy: bDy,
        dz: bDz,
        speed: wep.speed,
        dmg: wep.dmg,
        owner: 'player',
        explosive: !!wep.explosive
      });
      if (GTA.Coop) {
        GTA.Coop.sendEvent({
          kind: 'shoot',
          x: tmpMuzzlePos.x, y: tmpMuzzlePos.y, z: tmpMuzzlePos.z,
          dx: bDx, dy: bDy, dz: bDz,
          speed: wep.speed, dmg: wep.dmg, weaponId: wep.id, explosive: !!wep.explosive
        });
      }

      GTA.NPCs.alertNearbyPanic(player.x, player.z, 32);
      if (wep.explosive) addCrime(2);
    }
  }

  function handleSurrenderX() {
    if (player.dead || GTA.Boarding.active() || GTA.Interiors.isActive()) return;
    if (wantedStars === 0) {
      GTA.HUD.showToast('NO ACTIVE WANTED LEVEL', 1.6);
      return;
    }
    if (wantedStars > 3) {
      GTA.HUD.showToast('SURRENDER UNAVAILABLE AFTER 3 STARS! FIGHT OR ESCAPE!', 2.8);
      GTA.HUD.showDialogue('SWAT Commander: TOO LATE TO SURRENDER AT 4+ STARS! OPEN FIRE!', 3.6);
      return;
    }
    if (player.vehicle) {
      const spd = Math.hypot(player.vehicle.vx, player.vehicle.vz);
      if (spd > 8) {
        GTA.HUD.showToast('STOP VEHICLE OR EXIT FIRST TO SURRENDER!', 2.0);
        return;
      }
      exitVehicle(false);
    }
    player.vx = 0;
    player.vz = 0;
    player.surrenderTimer = 1.8;
    const fine = Math.round(player.cash * 0.10);
    player.cash -= fine;
    wantedStars = 0;
    wantedTimer = 0;
    GTA.NPCs.dispersePolice();
    GTA.HUD.showToast(`SURRENDERED — 10% FINE (-$${fine.toLocaleString()})`, 3.8);
    GTA.HUD.showDialogue('LSPD Officer: Fine paid. Your record is clear.', 4.2);
  }

  function respawnPlayer() {
    player.dead = false;
    player.hp = player.maxHp;
    player.armor = 25;
    const fee = Math.min(100, player.cash);
    player.cash -= fee;
    const msg = `DISCHARGED FROM ALL SAINTS HOSPITAL (-$${fee})`;
    wantedStars = 0;
    wantedTimer = 0;
    GTA.NPCs.dispersePolice();
    if (GTA.Interiors.isActive()) {
      GTA.Interiors.exit(player, GTA.NPCs);
      GTA.NPCs.setExteriorVisible(true);
    }
    // Respawn near Downtown Hospital
    player.x = -2900;
    player.z = -400;
    player.y = GTA.World.getTerrainHeight(player.x, player.z);
    player.vx = player.vy = player.vz = 0;
    player.tumbleTimer=0;
    player.impactVehicle=null;
    GTA.HUD.showToast(msg, 3.8);
  }

  function updatePlayerOnFoot(dt) {
    if (player.dead) {
      player.rig.root.visible=true;
      player.rig.root.rotation.set(0,player.yaw,0);
      const floor=GTA.Interiors.isActive()?(GTA.Interiors.getFloorY?.()??0):GTA.World.getDriveHeight(player.x,player.z,player.y);
      if(player.tumbleTimer>0&&player.rig.ragdollMotion){
        player.tumbleTimer-=dt;
        player.vy-=9.81*dt;
        player.y=Math.max(floor,player.y+player.vy*dt);
        const grounded=player.y<=floor;
        if(grounded)player.vy=0;
        const drag=Math.exp(-(grounded?5:.42)*dt);
        player.vx*=drag;player.vz*=drag;
        if(!GTA.Interiors.isActive()){
          const startX=player.x,startZ=player.z;
          const col=GTA.World.resolveBuildingCollision(player.x+player.vx*dt,player.z+player.vz*dt,player.y,.45);
          player.x=col.x;player.z=col.z;
          GTA.Vehicles.resolvePersonCollision(player,startX,startZ);
        }
      }else player.y=Math.max(floor,player.y-12*dt);
      player.rig.root.position.set(player.x,player.y,player.z);
      GTA.Character.updateAnimation(player.rig, dt, { state: 'dead', grounded:player.y<=floor+.05 });
      player.deadTimer -= dt;
      if (player.deadTimer <= 0) respawnPlayer();
      return;
    }

    if (player.attackCooldown > 0) player.attackCooldown -= dt;
    if (player.punchTimer > 0) player.punchTimer -= dt;
    if(!doorAnim&&GTA.Mods.fly(player,keys,camYaw,dt))return;
    if (doorAnim) {
      doorAnim.t += dt;
      const p = M.clamp(doorAnim.t / doorAnim.dur, 0, 1);
      if (doorAnim.kind === 'enter') {
        if (doorAnim.worldSpace) {
          if (!doorAnim.switched && p >= 0.35) {
            doorAnim.switched = true;
            GTA.Interiors.enter(doorAnim.bld, player, GTA.NPCs, { keepPos: true });
            const tip = (doorAnim.bld.type === 'bank' || doorAnim.bld.type === 'store')
              ? ` — FOLLOW THE GOLD RING • [R] INTERACT` : '';
            GTA.HUD.showToast(`ENTERED ${doorAnim.bld.type.toUpperCase()}${tip}`);
          }
          player.x = M.lerp(doorAnim.startX, doorAnim.endX, p);
          player.z = M.lerp(doorAnim.startZ, doorAnim.endZ, p);
          player.y = doorAnim.bld.baseY;
          player.yaw = M.lerpAngle(player.yaw, doorAnim.yaw, Math.min(1, dt * 14));
        } else {
          if (!doorAnim.switched && p >= 0.55) {
            doorAnim.switched = true;
            GTA.NPCs.setExteriorVisible(false);
            GTA.Interiors.enter(doorAnim.bld, player, GTA.NPCs);
            snapCameraAngles(0, 0.2);
            updateCamera(1.0);
            GTA.HUD.showToast(`ENTERED ${doorAnim.bld.type.toUpperCase()} — [F] NEAR BLUE DOOR TO EXIT`);
          } else if (!doorAnim.switched) {
            player.x = M.lerp(doorAnim.startX, doorAnim.bld.doorX, p * 1.5);
            player.z = M.lerp(doorAnim.startZ, doorAnim.bld.doorZ, p * 1.5);
            player.yaw = M.lerpAngle(player.yaw, doorAnim.yaw, Math.min(1, dt * 14));
          }
        }
      } else {
        // Exit walk-out animation
        if (doorAnim.worldSpace) {
          player.x = M.lerp(doorAnim.startX, doorAnim.endX, p);
          player.z = M.lerp(doorAnim.startZ, doorAnim.endZ, p);
          player.yaw = M.lerpAngle(player.yaw, doorAnim.yaw, Math.min(1, dt * 14));
          if (!doorAnim.switched && p >= 0.92) {
            doorAnim.switched = true;
            if(!GTA.Interiors.exit(player, GTA.NPCs, true))GTA.HUD.showToast('EXITED BUILDING');
          }
        } else {
          if (!doorAnim.switched && p >= 0.65) {
            doorAnim.switched = true;
            const escaped=GTA.Interiors.exit(player, GTA.NPCs);
            GTA.NPCs.setExteriorVisible(true);
            snapCameraAngles(player.yaw + Math.PI * 0.68, 0.24);
            updateCamera(1.0);
            if(!escaped)GTA.HUD.showToast('EXITED BUILDING');
          } else if (!doorAnim.switched) {
            player.x = M.lerp(doorAnim.startX, doorAnim.endX, p * 1.3);
            player.z = M.lerp(doorAnim.startZ, doorAnim.endZ, p * 1.3);
          }
        }
      }
      player.rig.root.visible = true;
      player.rig.root.position.set(player.x, player.y, player.z);
      player.rig.root.rotation.set(0, player.yaw, 0);
      GTA.Character.updateAnimation(player.rig, dt, { speed: 4.2, maxSpeed: 10.2, grounded: true, state: 'walk' });
      if (p >= 1) doorAnim = null;
      return;
    }
    if (player.surrenderTimer > 0&&!checkPlayerVehicleHit(player.x,player.z,dt)) {
      player.surrenderTimer -= dt;
      player.vx = 0; player.vz = 0;
      GTA.Character.updateAnimation(player.rig, dt, { state: 'surrender' });
      return;
    }
    const wep = GTA.Weapons.CATALOG[player.weaponIdx];
    if (player.aimHoldTimer > 0) player.aimHoldTimer = Math.max(0, player.aimHoldTimer - dt);
    if (player.staminaBoostTimer > 0) player.staminaBoostTimer = Math.max(0, player.staminaBoostTimer - dt);
    const hasEnergyBoost = player.staminaBoostTimer > 0;
    player.aiming = (mouseDownR || player.aimHoldTimer > 0) && !wep.melee;

    if ((mouseDownL || keys['ControlLeft'] || keys['ControlRight']) && (wep.auto || player.attackCooldown <= 0)) {
      if (wep.auto) performAttack();
    }

    if (player.tumbleTimer > 0) {
      player.tumbleTimer -= dt;
      if(!player.grounded&&player.rig.ragdollMotion)player.tumbleTimer=Math.max(.18,player.tumbleTimer);
      const damping=Math.exp(-(player.grounded?4:.42)*dt);
      player.vx*=damping;player.vz*=damping;
    } else {
      // Camera-relative WASD movement
      let moveX = 0, moveZ = 0;
      if (keys['KeyW']) moveZ -= 1;
      if (keys['KeyS']) moveZ += 1;
      if (keys['KeyA']) moveX -= 1;
      if (keys['KeyD']) moveX += 1;

      const sprinting = (keys['ShiftLeft'] || keys['ShiftRight']) && (hasEnergyBoost || player.stamina > 5) && !mouseDownR && !player.crouching;
      const sprintMax = hasEnergyBoost ? 11.8 : 10.2;
      const maxSpeed = player.crouching ? 2.6 : (mouseDownR ? 3.5 : (sprinting ? sprintMax : 5.2));

      if (moveX !== 0 || moveZ !== 0) {
        const len = Math.hypot(moveX, moveZ);
        moveX /= len; moveZ /= len;

        // Rotate input by camera yaw
        const cosY = Math.cos(camYaw);
        const sinY = Math.sin(camYaw);
        const wx = moveX * cosY + moveZ * sinY;
        const wz = -moveX * sinY + moveZ * cosY;

        player.vx = M.lerp(player.vx, wx * maxSpeed, Math.min(1, dt * 12));
        player.vz = M.lerp(player.vz, wz * maxSpeed, Math.min(1, dt * 12));
        if (!player.aiming) {
          player.yaw = M.lerpAngle(player.yaw, Math.atan2(wx, wz), Math.min(1, dt * 14));
        }
        if (sprinting && !hasEnergyBoost) {
          player.stamina = Math.max(0, player.stamina - dt * 6.5);
        } else {
          player.stamina = Math.min(player.maxStamina, player.stamina + dt * (hasEnergyBoost ? 28 : 9.5));
        }
      } else {
        player.vx *= Math.exp(-14 * dt);
        player.vz *= Math.exp(-14 * dt);
        player.stamina = Math.min(player.maxStamina, player.stamina + dt * (hasEnergyBoost ? 32 : 16));
      }
      if (player.aiming) {
        player.yaw = M.lerpAngle(player.yaw, camYaw + Math.PI, Math.min(1, dt * 18));
      }
    }

    // Gravity, Elevated Highway Deck, World-Space Interior Floor & Parachute physics
    const inInt = GTA.Interiors.isActive();
    const inLocalInt = inInt && !GTA.Interiors.isWorldSpace();
    let groundY = inLocalInt ? 0 : (inInt ? GTA.Interiors.getFloorY() : GTA.World.getDriveHeight(player.x, player.z, player.y));
    const inWater = !inInt && GTA.World.getSurfaceType(player.x, player.z) === 'water' && player.y <= 0.6;

    if (inWater) {
      player.parachuteOpen = false;
      player.y = M.lerp(player.y, -0.35, dt * 6);
      player.vy = 0;
      player.grounded = true;
    } else if (!player.grounded) {
      if (player.parachuteOpen) {
        player.vy = Math.max(-6.5, player.vy - 12 * dt);
        player.vx += Math.sin(player.yaw) * 6 * dt;
        player.vz += Math.cos(player.yaw) * 6 * dt;
      } else {
        player.vy -= 9.81 * dt;
      }
    }

    const stepX = player.x, stepY = player.y, stepZ = player.z;
    player.x += player.vx * dt;
    player.z += player.vz * dt;
    player.y += player.vy * dt;

    if (!inWater) {
      if(!inInt)groundY=Math.max(groundY,GTA.Vehicles.personSupportHeight(player,stepY));
      if (player.grounded && player.vy <= 0 && player.y > groundY && (player.y - groundY) <= 0.48) {
        // Smooth step-down over 0.3m curbs without flicker or bounce (never lag below uphill terrain!)
        const yStep = 1 - Math.exp(-18 * dt);
        player.y = M.lerp(player.y, groundY, yStep);
        player.vy = 0;
        player.grounded = true;
      } else if (player.y <= groundY) {
        if (player.vy < -18 && !player.parachuteOpen) {
          player.takeDamage((-player.vy - 16) * 4.5);
          player.tumbleTimer = 0.6;
        }
        player.y = groundY;
        player.vy = 0;
        player.grounded = true;
        player.parachuteOpen = false;
      } else if (player.y > groundY + 0.48) {
        player.grounded = false;
      }
    }

    // Steep mountain slope sliding when grounded on foot
    if (!inInt && !inWater && player.grounded) {
      const norm = GTA.World.getTerrainNormal(player.x, player.z);
      if (norm.y < 0.68) {
        // Steep cliff (>47 deg): slide downhill realistically!
        player.vx += norm.x * 16.0 * dt;
        player.vz += norm.z * 16.0 * dt;
      }
    }

    // Collisions + Smashable Storefront Windows!
    if (inInt) {
      const col = GTA.Interiors.resolveCollision(player.x, player.z, 0.45);
      player.x = col.x;
      player.z = col.z;
    } else {
      const lim = GTA.World.ISLAND_HALF + 200;
      player.x = M.clamp(player.x, -lim, lim);
      player.z = M.clamp(player.z, -lim, lim);

      const hSpdCheck = Math.hypot(player.vx, player.vz);
      const smash = GTA.World.checkWindowSmash(player.x, player.y, player.z, 0.65, hSpdCheck, false);
      if(smash){
        throughGlass(smash,player.vx,player.vz);
        return;
      }

      const col = GTA.World.resolveBuildingCollision(player.x, player.z, player.y, 0.45);
      player.x = col.x;
      player.z = col.z;
      checkPlayerVehicleHit(stepX,stepZ,dt);
      GTA.Vehicles.resolvePersonCollision(player,stepX,stepZ);
    }

    // Update rig & animation state
    player.rig.root.visible = true;
    player.rig.root.scale.setScalar(GTA.Mods.size);
    player.rig.root.position.set(player.x, player.y, player.z);
    player.rig.root.rotation.set(0, player.yaw, 0);

    // Collision resolution can cancel some or all of the requested movement.
    const dx = player.x-stepX, dz = player.z-stepZ;
    const distance = Math.hypot(dx,dz);
    const hSpeed = Math.min(Math.hypot(player.vx,player.vz), distance/Math.max(dt,1e-6));
    let animState = 'idle';
    if (player.tumbleTimer > 0) animState = 'tumble';
    else if (inWater) animState = 'swim';
    else if (player.parachuteOpen) animState = 'parachute';
    else if (!player.grounded && player.vy < -12) animState = 'skydive';
    else if (!player.grounded) animState = 'jump';
    else if (player.crouching) animState = 'crouch';
    else if (hSpeed > 6.2) animState = 'run';
    else if (hSpeed > 0.35) animState = 'walk';

    GTA.Character.updateAnimation(player.rig, dt, {
      speed: hSpeed,
      moveX: dx/(distance || 1),
      moveZ: dz/(distance || 1),
      maxSpeed: 10.2,
      grounded: player.grounded,
      state: animState,
      aiming: player.aiming,
      aimPitch: camPitch,
      weapon: wep.id
    });
  }

  function checkPlayerVehicleHit(startX,startZ,dt) {
    if(GTA.Interiors.isActive()||player.dead)return false;
    const hit=GTA.Vehicles.findPersonImpact(player,startX,startZ,dt);
    if(!hit)return false;
    player.surrenderTimer=0;
    GTA.Vehicles.applyPersonImpact(player,hit);
    player.takeDamage(Math.min(90,hit.speed*1.15));
    return true;
  }

  function updatePlayerInVehicle(dt) {
    const v = player.vehicle;
    const seat = GTA.Vehicles.getSeatTransform(v,player.seat);
    player.x = v.x;
    player.y = v.y;
    player.z = v.z;

    // Position driver cleanly in seat (no transparent glass flicker inside cars)
    player.rig.root.visible = (v.category === 'bike' || v.category === 'heli' || v.category === 'car');
    player.rig.root.scale.setScalar(v.category === 'car' ? 0.80 : 1.0);
    player.rig.root.position.set(seat.x, seat.y, seat.z);
    player.rig.root.rotation.order = 'YXZ';
    player.rig.root.rotation.y = v.yaw;
    player.rig.root.rotation.x = -v.pitch;
    player.rig.root.rotation.z = v.roll;

    GTA.Character.updateAnimation(player.rig, dt, {
      state: v.category === 'bike' ? 'drive_bike' : 'drive_car',
      passenger:!!player.seat,steer: player.seat?0:v.steerAngle * 2,
      wheelie: v.wheelieAngle
    });

    // Read the same pre-impact impulse for the driver and every passenger.
    const shot=v.throwNow;
    if(shot){
      const seat=player.seat||0;
      exitVehicle(true);
      const lateral=(seat%2?-1:1)*(.35+.13*Math.floor(seat/2));
      player.x=shot.x+Math.cos(v.yaw)*lateral;
      player.z=shot.z-Math.sin(v.yaw)*lateral;
      player.y=shot.y;
      player.vx=shot.vx;player.vz=shot.vz;player.vy=shot.vy;
      player.grounded=false;player.tumbleTimer=1.65;
      GTA.Character.startImpactRagdoll(player.rig,Math.hypot(shot.vx,shot.vz),lateral);
      player.rig.root.visible=true;
      const c=shot.contact;
      const smash=c&&GTA.World.checkWindowSmash(c.x,shot.y,c.z,v.spec.w*.5,c.speed,true,true);
      if(smash)throughGlass(smash,shot.vx,shot.vz);
      else GTA.HUD.showToast(v.category==='bike'?'THROWN FROM BIKE':'WINDSHIELD IMPACT');
      return;
    }
    if(v.destroyed){
      player.takeDamage(45);
      exitVehicle(true);
    }
  }

  function throughGlass(smash,vx,vz){
    const b=smash.building,w=smash.window;
    GTA.Audio.playCrash(.85);
    for(let i=0;i<12;i++){
      GTA.Weapons.spawnParticle(w.cx,b.baseY+1.6,w.cz,Math.random()*9-4.5,
        2+Math.random()*5,Math.random()*9-4.5,.65,0xbae6fd,.18);
    }
    GTA.Interiors.enter(b,player,GTA.NPCs,{viaWindow:true,smashedWin:w});
    const local=GTA.Interiors.worldToLocal(b,w.cx,w.cz);
    const bounds=GTA.Interiors.getBounds();
    const x=M.clamp(local.x,-bounds.hw+1,bounds.hw-1),z=bounds.hd-1.12;
    const speed=M.clamp(Math.hypot(vx,vz)*.52,4,15);
    const open=GTA.Interiors.isWorldSpace();
    const entry=open?GTA.Interiors.localToWorld(b,x,z):{x,z};
    const angle=open?b.doorAngle:0;
    player.x=entry.x;player.z=entry.z;player.y=(open?b.baseY:0)+.85;
    player.vx=-Math.sin(angle)*speed;player.vz=-Math.cos(angle)*speed;
    player.vy=2.1;player.grounded=false;player.tumbleTimer=1.15;
    if(!open)GTA.NPCs.setExteriorVisible(false);
    snapCameraAngles(angle,.2);
    updateCamera(1);
  }

  function getVehicleInput() {
    vehInputObj.throttle = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
    vehInputObj.steer = (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0);
    vehInputObj.pitch = ((keys['ArrowUp'] || keys['KeyI']) ? 1 : 0) - ((keys['ArrowDown'] || keys['KeyK']) ? 1 : 0);
    vehInputObj.roll = ((keys['ArrowRight'] || keys['KeyE']) ? 1 : 0) - ((keys['ArrowLeft'] || keys['KeyQ']) ? 1 : 0);
    vehInputObj.handbrake = !!keys['Space'];
    vehInputObj.fire = mouseDownL;
    vehInputObj.wheelie = !!(keys['ControlLeft'] || keys['ControlRight']);
    vehInputObj.leanForward = !!(keys['ShiftLeft'] || keys['ShiftRight']);
    vehInputObj.unlimitedSpeed = GTA.Mods.config('unlimited-speed').enabled;
    return vehInputObj;
  }

  function updateCamera(dt) {
    if (GTA.Story && GTA.Story.getCameraOverride) {
      const camOv = GTA.Story.getCameraOverride();
      if (camOv) {
        camera.position.set(camOv.x, camOv.y, camOv.z);
        camera.lookAt(camOv.lookX, camOv.lookY, camOv.lookZ);
        return;
      }
    }
    const smooth = (rate) => (dt >= 0.99 ? 1 : 1 - Math.exp(-rate * dt));
    mouseIdleTimer += dt;

    let desiredDist, desiredHeight;
    let targetFov = baseFov;
    if (player.vehicle) {
      const v = player.vehicle;
      const spd = Math.hypot(v.vx, v.vz);
      const isAir = v.category === 'heli' || v.category === 'plane' || v.category === 'jet';
      desiredDist = camMode === 1 ? (isAir ? 20 : 11) : (camMode === 2 ? 0.6 : (isAir ? 14.5 : 7.5));
      desiredHeight = camMode === 2 ? 1.55 : (isAir ? 4.2 : 2.3);
      targetFov = baseFov + M.clamp((spd - 18) / 115, 0, 1) * 19;

      // Gentle GTA auto-center only after mouse is idle so it never fights mouse look!
      if (mouseIdleTimer > 0.85 && !dragLook && !mouseDownR && spd > 2.5) {
        camYawGoal = M.lerpAngle(camYawGoal, v.yaw + Math.PI, smooth(2.6));
      }
      tmpTargetPos.set(v.x, v.y + desiredHeight, v.z);
    } else {
      desiredDist = player.aiming ? 2.6 : (camMode === 1 ? 8.5 : (camMode === 2 ? 3.2 : 5.2));
      desiredDist *= GTA.Mods.size;
      desiredHeight = (player.aiming ? 1.55 : 1.75)*GTA.Mods.size;
      targetFov = player.aiming ? Math.max(44, baseFov - 11) : baseFov;
      tmpTargetPos.set(player.x, player.y + desiredHeight, player.z);
    }

    // Smooth yaw, pitch, distance & FOV cleanly without raw mouse spikes
    camYaw = M.lerpAngle(camYaw, camYawGoal, smooth(24));
    camPitch = M.lerp(camPitch, camPitchGoal, smooth(24));
    camDist = M.lerp(camDist, desiredDist, smooth(10));

    const cappedBase = GTA.Visibility.limitFov(baseFov,camera.aspect);
    targetFov = GTA.Visibility.limitFov(cappedBase+(targetFov-baseFov),camera.aspect);
    const newFov = M.lerp(camera.fov, targetFov, smooth(6));
    if (Math.abs(newFov - camera.fov) > 0.14) {
      camera.fov = newFov;
      camera.updateProjectionMatrix();
    }

    // Over-shoulder right offset when aiming
    const shoulderOffset = player.aiming ? 0.65*GTA.Mods.size : 0;
    const rx = Math.cos(camYaw) * shoulderOffset;
    const rz = -Math.sin(camYaw) * shoulderOffset;
    tmpDesiredLook.set(tmpTargetPos.x + rx, tmpTargetPos.y, tmpTargetPos.z + rz);

    // Track anchor point in lockstep on XZ & gently absorb small vertical curb/bump chatter on Y
    if (!camInit || dt >= 0.99) {
      camLook.copy(tmpDesiredLook);
      camYaw = camYawGoal;
      camPitch = camPitchGoal;
      camDist = desiredDist;
      camInit = true;
    } else {
      const xzAlpha = smooth(42);
      const yAlpha = smooth(15);
      camLook.x = M.lerp(camLook.x, tmpDesiredLook.x, xzAlpha);
      camLook.z = M.lerp(camLook.z, tmpDesiredLook.z, xzAlpha);
      camLook.y = M.lerp(camLook.y, tmpDesiredLook.y, yAlpha);
    }

    // Derive camera position strictly on the spherical orbit around camLook (eliminates rubber-band shake!)
    let safeCx = camLook.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
    let safeCy = camLook.y + Math.sin(camPitch) * camDist;
    let safeCz = camLook.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist;

    if (!GTA.Interiors.isActive() || GTA.Interiors.isWorldSpace()) {
      const gY = GTA.World.getBaseTerrainHeight(safeCx, safeCz);
      if (safeCy < gY + 0.65) safeCy = gY + 0.65;
    } else {
      const bnd = GTA.Interiors.getBounds();
      safeCx = M.clamp(safeCx, -bnd.hw + 0.7, bnd.hw - 0.7);
      safeCz = M.clamp(safeCz, -bnd.hd + 0.7, bnd.hd - 0.7);
      safeCy = M.clamp(safeCy, 0.7, bnd.wallH - 0.7);
    }

    camPos.set(safeCx, safeCy, safeCz);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }

  function setupEvents(canvas) {
    window.addEventListener('keydown', (e) => {
      const ae = document.activeElement;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
        if (e.code === 'Escape') ae.blur();
        return;
      }
      if(!e.repeat && !GTA.HUD.isAnyModalOpen() &&
         (e.code==='Slash'||(e.shiftKey&&e.code==='KeyT')) && GTA.Coop.openChat(e.code==='Slash')){
        e.preventDefault();
        for(const code in keys)keys[code]=false;
        mouseDownL=mouseDownR=dragLook=false;
        return;
      }
      if(!GTA.HUD.isAnyModalOpen() && GTA.Space.key(e,wantedStars,!!doorAnim))return;
      if (e.code==='KeyJ'||e.code==='KeyY') {
        if (!e.repeat && !GTA.HUD.isAnyModalOpen()) GTA.Mods.toggle(e.code);
        return;
      }
      keys[e.code] = true;
      GTA.Audio.init();
      if(!doorAnim&&!GTA.HUD.isAnyModalOpen()&&GTA.Mods.power(e,player,scene,addCrime))return;

      if (e.code === 'KeyM' || e.code === 'Escape' || e.code === 'KeyP') {
        if (GTA.HUD.isShopOpen()) {
          GTA.HUD.closeShop();
          return;
        }
        if (GTA.HUD.isSettingsOpen()) {
          GTA.HUD.toggleSettings();
          return;
        }
        if (GTA.HUD.isHelpOpen()) {
          GTA.HUD.toggleHelp();
          return;
        }
        const open = GTA.HUD.toggleMap(player);
        if (open && document.pointerLockElement) document.exitPointerLock();
        return;
      }
      if (e.code === 'KeyB' && GTA.HUD.isShopOpen()) {
        GTA.HUD.closeShop();
        return;
      }
      if (e.code === 'KeyO' && !GTA.HUD.isShopOpen() && !GTA.HUD.isHelpOpen()) {
        const open = GTA.HUD.toggleSettings();
        if (open && document.pointerLockElement) document.exitPointerLock();
        return;
      }
      if (e.code === 'KeyH' && !GTA.HUD.isShopOpen() && !GTA.HUD.isSettingsOpen() && !GTA.HUD.isMapOpen()) {
        if (player.vehicle) {
          if(player.seat)return;
          if (player.vehicle.type === 'police') {
            player.vehicle.sirenOn = !player.vehicle.sirenOn;
            GTA.Audio.playHorn(true);
          } else {
            GTA.Audio.playHorn(false);
          }
          GTA.Coop.sendEvent({kind:'horn'});
          GTA.NPCs.alertHorn(player.x, player.z);
        } else {
          GTA.HUD.toggleHelp();
        }
        return;
      }
      if (GTA.HUD.isAnyModalOpen()) return;
      if (!e.repeat && !doorAnim && GTA.Island.key(e.code,player,wantedStars)) return;
      if (GTA.Festival.active && ['KeyF','Enter','KeyT'].includes(e.code))return;
      if (e.code === 'KeyC' && !player.vehicle) {
        player.crouching = !player.crouching;
      }
      if (e.code === 'KeyF' || e.code === 'Enter') {
        if (!e.repeat) handleActionF();
      } else if (e.code === 'KeyT') {
        handleTalkT();
      } else if (e.code === 'KeyX') {
        handleSurrenderX();
      } else if (e.code === 'KeyV') {
        camMode = (camMode + 1) % 3;
      } else if (e.code === 'KeyR') {
        if (player.vehicle) {
          if(e.repeat)return;
          if(e.altKey)GTA.Audio.setRadioOff();
          else GTA.Audio.nextRadioStation(e.shiftKey?-1:1);
          const st=GTA.Audio.getStationName();
          GTA.HUD.showToast(`RADIO: ${st}`);
        } else if (GTA.Interiors.isActive()) {
          if(!e.repeat&&!doorAnim)GTA.Interiors.startRobbery(player, addCrime);
        }
      } else if (e.code === 'KeyG' && !player.vehicle) {
        consumeSnack();
      } else if (e.code === 'KeyG' && player.vehicle && !player.seat && (player.vehicle.category === 'plane' || player.vehicle.category === 'jet')) {
        player.vehicle.gearDown = !player.vehicle.gearDown;
        GTA.HUD.showToast(player.vehicle.gearDown ? 'LANDING GEAR DOWN' : 'LANDING GEAR RETRACTED');
      } else if (e.code === 'KeyB' && !player.vehicle && GTA.Interiors.isShop && GTA.Interiors.isShop()) {
        const b = GTA.Interiors.getBuilding();
        if (document.pointerLockElement) document.exitPointerLock();
        GTA.HUD.openShop(b ? b.type : 'gunshop', player, handleShopPurchase);
      } else if (e.code === 'KeyB' && player.vehicle && !player.seat && (player.vehicle.category === 'plane' || player.vehicle.category === 'jet')) {
        const pv = player.vehicle;
        const bOpts = {
          x: pv.x,
          y: pv.y - 1.4,
          z: pv.z,
          vx: pv.vx * 0.9,
          vy: Math.min(-3, pv.vy - 4),
          vz: pv.vz * 0.9,
          owner: 'player'
        };
        GTA.Weapons.dropBomb(bOpts);
        if (GTA.Coop) GTA.Coop.sendEvent(Object.assign({ kind: 'bomb' }, bOpts));
        GTA.Audio.playDoor();
        GTA.HUD.showToast('BOMB DROPPED!', 1.2);
      } else if (e.code === 'KeyL' && player.vehicle && !player.seat) {
        player.vehicle.headlightsOn = !player.vehicle.headlightsOn;
        GTA.HUD.showToast(player.vehicle.headlightsOn ? 'HEADLIGHTS ON' : 'HEADLIGHTS OFF');
      } else if (e.code === 'KeyU' && GTA.HUD && GTA.HUD.toggleModelStyle) {
        const nextStyle = GTA.HUD.toggleModelStyle();
        GTA.HUD.showToast(nextStyle === 'realistic' ? 'STYLE: REALISTIC 3D & AUDIO' : 'STYLE: CLASSIC PROCEDURAL', 2.4);
      } else if (e.code === 'KeyN') {
        const presets = [6.3, 13.5, 17.55, 23.5];
        const nextPreset = presets.find(p => p > timeOfDay + 0.8) ?? presets[0];
        timeOfDay = nextPreset;
        const label = nextPreset < 8 ? 'DAWN' : (nextPreset < 16 ? 'AFTERNOON' : (nextPreset < 20 ? 'GOLDEN SUNSET' : 'MIDNIGHT'));
        GTA.HUD.showToast(`TIME: ${label} (${String(Math.floor(timeOfDay)).padStart(2, '0')}:${String(Math.floor((timeOfDay % 1) * 60)).padStart(2, '0')})`);
      } else if (e.code === 'KeyQ' && !player.vehicle) {
        cycleWeapon(-1);
      } else if (e.code === 'KeyE' && !player.vehicle) {
        cycleWeapon(1);
      } else if (e.code >= 'Digit1' && e.code <= 'Digit7' && !player.vehicle) {
        const idx = parseInt(e.code.replace('Digit', ''), 10) - 1;
        if (idx < GTA.Weapons.CATALOG.length) {
          const catWep = GTA.Weapons.CATALOG[idx];
          if (player.ownedWeapons[catWep.id]) {
            player.weaponIdx = idx;
            GTA.HUD.showToast(catWep.name, 1.3);
          } else if(catWep.id==='nova'){
            GTA.HUD.showToast('CRASH INTO '+GTA.Mods.config('crash-reward').buildings+' DIFFERENT BUILDINGS');
          } else {
            GTA.HUD.showToast(`${catWep.name} LOCKED — BUY AT AMMU-NATION!`, 1.8);
          }
        }
      } else if (e.code === 'Space' && !player.vehicle && !player.dead) {
        if (player.grounded) {
          player.vy = 5.6;
          player.grounded = false;
        } else if (!GTA.Interiors.isActive() && player.y - GTA.World.getTerrainHeight(player.x, player.z) > 8) {
          player.parachuteOpen = !player.parachuteOpen;
          GTA.HUD.showToast(player.parachuteOpen ? 'PARACHUTE DEPLOYED' : 'PARACHUTE CUT', 1.4);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
    });

    canvas.addEventListener('mousedown', (e) => {
      if(GTA.Coop.typing)return;
      GTA.Audio.init();
      if (GTA.HUD.isAnyModalOpen()) return;
      if (!document.pointerLockElement && canvas.requestPointerLock) {
        try {
          const plPromise = canvas.requestPointerLock();
          if (plPromise && typeof plPromise.catch === 'function') plPromise.catch(() => {});
        } catch (_) {}
      }
      if(GTA.Space.active)return;
      if (e.button === 0) {
        mouseDownL = true;
        performAttack();
      } else if (e.button === 2) {
        mouseDownR = true;
      }
      dragLook = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) mouseDownL = false;
      if (e.button === 2) mouseDownR = false;
      dragLook = false;
    });

    window.addEventListener('mousemove', (e) => {
      if(GTA.Coop.typing)return;
      if(GTA.Space.active){
        if(document.pointerLockElement===canvas||e.buttons===1)GTA.Space.turn(e.movementX||0,e.movementY||0);
        return;
      }
      if (GTA.HUD.isAnyModalOpen()) return;
      let dx = 0, dy = 0;
      if (document.pointerLockElement === canvas) {
        dx = M.clamp(e.movementX || 0, -90, 90);
        dy = M.clamp(e.movementY || 0, -90, 90);
      } else if (dragLook) {
        dx = M.clamp(e.clientX - lastMouseX, -90, 90);
        dy = M.clamp(e.clientY - lastMouseY, -90, 90);
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
      }
      if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
        mouseIdleTimer = 0;
        camYawGoal -= dx * 0.0028;
        camPitchGoal = M.clamp(camPitchGoal + dy * 0.0024, -1.5, 1.5);
      }
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('wheel', (e) => {
      if(GTA.Space.active||GTA.HUD.isAnyModalOpen()||GTA.Mods.scroll(e.deltaY))return;
      if (!player.vehicle) {
        cycleWeapon(e.deltaY > 0 ? 1 : -1);
      }
    });

    window.addEventListener('resize', () => {
      if (!renderer || !camera) return;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.fov = GTA.Visibility.limitFov(camera.fov,camera.aspect);
      camera.updateProjectionMatrix();
      const ratio=GTA.Performance.pixelRatio(GTA.HUD.getSettings());
      GTA.Performance.resetResolution(ratio);
      renderer.setPixelRatio(ratio);
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (useComposer && composer) {
        composer.setPixelRatio(ratio);
        composer.setSize(window.innerWidth, window.innerHeight);
      }
    });
  }

  function refreshAllModels(categories) {
    const people=!categories || categories.includes("people");
    if (people && player && player.rig && GTA.Character && GTA.Character.syncRealisticModel) {
      GTA.Character.syncRealisticModel(player.rig);
    }
    if (people && GTA.NPCs && GTA.NPCs.refreshModelStyle) GTA.NPCs.refreshModelStyle();
    if (GTA.Vehicles && GTA.Vehicles.refreshModelStyle) GTA.Vehicles.refreshModelStyle();
    if (GTA.World && GTA.World.refreshModelStyle) GTA.World.refreshModelStyle();
    if (people && GTA.Coop && GTA.Coop.refreshModelStyle) GTA.Coop.refreshModelStyle();
  }

  function applyGraphicsSettings(s) {
    if (!s) return;
    if (GTA.Models && GTA.Models.setStyle) {
      GTA.Models.setStyle(s.modelStyle || 'realistic');
    }
    if (GTA.Audio && GTA.Audio.setStyle) {
      GTA.Audio.setStyle(s.audioStyle || s.modelStyle || 'realistic');
    }
    baseFov = s.fov || 65;
    if (renderer) {
      const pxRatio = GTA.Performance.pixelRatio(s);
      GTA.Performance.resetResolution(pxRatio);
      renderer.setPixelRatio(pxRatio);
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.shadowMap.enabled = (s.shadowRes || 0) > 0;
      shadowInterval=s.preset==='ultra'?0:s.preset==='high'?1000/30:1000/20;
      bloomScale=s.preset==='ultra'?1:s.preset==='high'?0.67:0.5;
      lastShadowTime=-Infinity;
      renderer.shadowMap.needsUpdate = true;
      useComposer = !!(composer && !s.lightweight && s.preset !== 'low');
      if (composer) {
        gradePass.uniforms.contact.value = renderer.capabilities.isWebGL2 && ['high','ultra'].includes(s.preset);
        if (useComposer) composer.setPixelRatio(pxRatio);
        composer.setSize(useComposer ? window.innerWidth : 32, useComposer ? window.innerHeight : 32);
      }
      if (THREE.ACESFilmicToneMapping !== undefined) {
        renderer.toneMapping = useComposer ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      }
    }
    if (camera) {
      camera.far = Math.max(12000, 5200 + (s.renderDist || 6) * 1400);
      camera.fov = GTA.Visibility.limitFov(baseFov,camera.aspect);
      camera.updateProjectionMatrix();
    }
    if (GTA.World && GTA.World.applySettings) {
      GTA.World.applySettings(s);
    }
  }

  function start() {
    const canvas = document.getElementById('game-canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !GTA.HUD.getSettings().lightweight, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(GTA.Performance.pixelRatio(GTA.HUD.getSettings()));
    GTA.Performance.init(renderer);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (THREE.ACESFilmicToneMapping !== undefined) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
    }
    if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.55, 7600);

    // Build lightweight procedural Day & Night sky environment maps for realistic PBR reflections
    if (THREE.PMREMGenerator) {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const makeEnv = (zenithHex, horizonHex, groundHex, sunBoost) => {
          const envScene = new THREE.Scene();
          const envGeo = new THREE.SphereGeometry(50, 24, 16);
          const envMat = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            uniforms: {
              uZ: { value: new THREE.Color(zenithHex) },
              uH: { value: new THREE.Color(horizonHex) },
              uG: { value: new THREE.Color(groundHex) },
              uSun: { value: sunBoost }
            },
            vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
            fragmentShader: `
              uniform vec3 uZ, uH, uG;
              uniform float uSun;
              varying vec3 vD;
              void main() {
                float y = vD.y;
                vec3 col = y >= 0.0 ? mix(uH, uZ, pow(y, 0.45)) : mix(uH * 0.25, uG, pow(-y, 0.40));
                vec3 sunD = normalize(vec3(0.45, 0.55, 0.42));
                float sd = max(dot(normalize(vD), sunD), 0.0);
                col += vec3(1.0, 0.90, 0.72) * pow(sd, 54.0) * uSun;
                // Bake a street canyon into the two probes. Polar coordinates
                // keep the skyline continuous across the cube faces.
                vec3 ray = normalize(vD);
                float az = atan(ray.z,ray.x) * 5.092958 + 16.0;
                float lot = floor(az);
                float seed = fract(sin(lot * 37.91 + 4.2) * 4513.17);
                float x = fract(az);
                float h = ray.y / max(length(ray.xz),0.01);
                float daylight = smoothstep(0.15,1.0,uSun);
                float roof = 0.11 + seed * seed * 0.87;
                if (h > -0.16 && h < roof && x > 0.035 && x < 0.965 && seed > 0.12) {
                  vec2 grid = vec2(x*5.0, (h+0.16)*22.0);
                  vec2 pane = fract(grid);
                  float glass = step(0.15,pane.x)*step(0.25,pane.y);
                  float lit = step(0.72,fract(sin(dot(floor(grid),vec2(23.7,11.3))+lot)*437.1));
                  col = uH * (0.09 + 0.19*seed + 0.28*glass);
                  col += glass * lit * mix(vec3(2.3,1.45,0.68),vec3(0.24,0.32,0.42),daylight);
                  if (h < -0.045) col *= 0.45;
                }
                gl_FragColor = vec4(col, 1.0);
              }
            `
          });
          envScene.add(new THREE.Mesh(envGeo, envMat));
          const tex = pmrem.fromScene(envScene, 0.0).texture;
          envGeo.dispose();
          envMat.dispose();
          return tex;
        };
        const dayEnv = makeEnv(0x3566a0, 0xb9d5ef, 0x0a0c12, 1.35);
        const nightEnv = makeEnv(0x040712, 0x10182b, 0x030407, 0.12);
        // The PMREM atlases share the same packing. Blend only at twilight,
        // without rebuilding reflection probes or changing material variants.
        const atlas=new THREE.WebGLRenderTarget(dayEnv.image.width,dayEnv.image.height,{
          type:dayEnv.type,depthBuffer:false,generateMipmaps:false
        });
        atlas.texture.mapping=dayEnv.mapping;
        const blend=new THREE.ShaderMaterial({
          uniforms:{day:{value:dayEnv},night:{value:nightEnv},amount:{value:0}},
          depthTest:false,depthWrite:false,
          vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
          fragmentShader:`varying vec2 vUv; uniform sampler2D day,night; uniform float amount;
            void main(){gl_FragColor=mix(texture2D(day,vUv),texture2D(night,vUv),amount);}`
        });
        const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),blend);
        quad.frustumCulled=false;
        const probeCamera=new THREE.Camera();
        let previous=-1;
        scene.userData.blendSky=night=>{
          const amount=Math.round(night*256)/256;
          if (previous===amount) return;
          previous=amount;
          if (amount===0 || amount===1) {
            scene.environment=amount ? nightEnv : dayEnv;
            return;
          }
          blend.uniforms.amount.value=amount;
          const target=renderer.getRenderTarget();
          renderer.setRenderTarget(atlas);
          renderer.render(quad,probeCamera);
          renderer.setRenderTarget(target);
          scene.environment=atlas.texture;
        };
        scene.environment = dayEnv;
        pmrem.dispose();
      } catch (e) {}
    }

    if (GTA.Models) {
      const s0 = GTA.HUD.getSettings();
      GTA.Models.setStyle((s0 && s0.modelStyle) || 'realistic');
      if (GTA.Audio && GTA.Audio.setStyle) {
        GTA.Audio.setStyle((s0 && s0.audioStyle) || 'realistic');
      }
      GTA.Models.onModelsUpdated(refreshAllModels);
      GTA.Models.preloadAll();
    }

    GTA.World.init(scene);
    GTA.Interiors.init(scene);
    scene.add(GTA.Wrecks.fireLight);
    GTA.Weapons.init(scene);
    GTA.Vehicles.init(scene);
    GTA.NPCs.init(scene);
    GTA.Island.init(scene);
    if (GTA.Coop && GTA.Coop.init) GTA.Coop.init(scene);
    if (GTA.Story && GTA.Story.init) {
      GTA.Story.init(scene, {
        getPlayer: () => player,
        getWantedStars: () => wantedStars,
        setWantedStars: (s) => { wantedStars = Math.min(7,Math.max(0,Math.floor(s))); majorCrimes=0; wantedTimer = s > 0 ? 35 : 0; }
      });
    }

    // Setup GTA V Post-Processing Pipeline (UnrealBloomPass + ACES Filmic Color Grade & Vignette)
    if (THREE.EffectComposer && THREE.RenderPass && THREE.ShaderPass && THREE.UnrealBloomPass) {
      try {
        const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
          type: THREE.HalfFloatType || THREE.UnsignedByteType,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter
        });
        composer = new THREE.EffectComposer(renderer, rt);
        if (renderer.capabilities.isWebGL2) {
          // Composer swaps buffers after the final pass. Both need independent depth.
          for (const buffer of [composer.readBuffer, composer.writeBuffer]) {
            buffer.depthTexture = new THREE.DepthTexture(buffer.width, buffer.height);
          }
        }
        composer.addPass(new THREE.RenderPass(scene, camera));
        bloomPass = new THREE.UnrealBloomPass(
          new THREE.Vector2(window.innerWidth, window.innerHeight),
          0.105, // Restrict the halo to bright reflections and emitters.
          0.32,
          1.15
        );
        const resizeBloom=bloomPass.setSize.bind(bloomPass);
        bloomPass.setSize=(w,h)=>resizeBloom(Math.max(64,w*bloomScale),Math.max(64,h*bloomScale));
        composer.addPass(bloomPass);
        gradePass = new THREE.ShaderPass({
          uniforms: {
            exposure: { value: .73 }, tDiffuse: { value: null }, depthMap: { value: null }, contact: { value: false },
            pixel: { value: new THREE.Vector2() }, clips: { value: new THREE.Vector2() },
            projectionScale: { value: new THREE.Vector2() }
          },
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `
            uniform sampler2D tDiffuse, depthMap;
            uniform vec2 pixel, clips, projectionScale;
            uniform bool contact;
            uniform float exposure;
            varying vec2 vUv;
            float depthAt(vec2 uv) {
              float z = texture2D(depthMap, uv).x;
              return clips.x / (1.0 - z * (1.0 - clips.x / clips.y));
            }
            // Opposing taps cancel the slope of flat surfaces. Ignore large depth breaks.
            float occlusion(float z) {
              if (z > 80.0) return 0.0;
              float sum = 0.0;
              vec2 axis = vec2(1.0, 0.0);
              for (int i=0; i<6; i++) {
                float r = 0.09 + float(i)*0.087;
                vec2 offset = axis * projectionScale * r / z;
                float a = (z-depthAt(vUv+offset))/r;
                float b = (z-depthAt(vUv-offset))/r;
                sum += max(0.0, a/(1.0+a*a) + b/(1.0+b*b) - 0.06);
                axis = mat2(0.362,0.932,-0.932,0.362)*axis;
              }
              return min(0.34, sum * 0.12) * (1.0-smoothstep(35.0,80.0,z));
            }
            void main() {
              vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0);
              vec3 x = texture2D(tDiffuse,vUv+vec2(pixel.x,0.)).rgb + texture2D(tDiffuse,vUv-vec2(pixel.x,0.)).rgb;
              vec3 y = texture2D(tDiffuse,vUv+vec2(0.,pixel.y)).rgb + texture2D(tDiffuse,vUv-vec2(0.,pixel.y)).rgb;
              float edge = length(x+y-4.0*c) / (0.18+length(c));
              c = mix(c, max((x+y)*0.25,0.0), 0.32*smoothstep(0.35,1.65,edge));
              if (contact) c *= 1.0-occlusion(depthAt(vUv));
              // Compress very bright highlights toward white and retain
              // hue in midtones. The render target contains linear HDR.
              c *= exposure;
              vec3 luma = vec3(.2126,.7152,.0722);
              float yIn = dot(c,luma);
              c = mix(c,vec3(yIn),.09+.30*smoothstep(.8,4.,yIn));
              c = (c*(2.51*c+.045))/(c*(2.43*c+.65)+.16);
              vec2 d = vUv-.5;
              c *= 1.-.19*dot(d,d);
              c=clamp(c,0.,1.);
              c=mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
              // Sub-LSB dither suppresses banding in the sunset gradient.
              c += (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/255.;
              gl_FragColor = vec4(c, 1.0);
            }
          `
        });
        composer.addPass(gradePass);
      } catch (e) {
        composer = null;
      }
    }

    GTA.HUD.setOnSettingsChange(applyGraphicsSettings);
    applyGraphicsSettings(GTA.HUD.getSettings());

    player.rig = GTA.Character.createHumanoid({ role: 'player', rng:GTA.Coop.joined||GTA.Coop.hosting?M.createRNG(77):Math.random });
    scene.add(player.rig.root);
    player.y = GTA.World.getTerrainHeight(player.x, player.z);

    waypointBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 220, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xd946ef, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
    );
    waypointBeam.visible = false;
    scene.add(waypointBeam);

    GTA.HUD.init((wp) => {
      if (wp) {
        const wy = GTA.World.getTerrainHeight(wp.x, wp.z);
        waypointBeam.position.set(wp.x, wy + 110, wp.z);
        waypointBeam.visible = true;
      } else {
        waypointBeam.visible = false;
      }
    });
    GTA.Space.init(scene,player,keys);
    setupEvents(canvas);
    GTA.NPCs.primeAmbient(player);

    GTA.HUD.showToast('[K] ROCKET GPS • [SHIFT + K] SPACEPORT • [F] ENTER • [H] HELP', 5.0);

    let lastTime = performance.now();
    let lastFrameTick = lastTime;
    function frame(now) {
      requestAnimationFrame(frame);
      const settings = GTA.HUD.getSettings();
      const maxFps = settings.maxFps || 0;
      if (maxFps > 0) {
        const minInterval = 1000 / maxFps;
        if (now - lastFrameTick < minInterval - 1.5) return;
        lastFrameTick = now - ((now - lastFrameTick) % minInterval);
      } else {
        lastFrameTick = now;
      }
      const dt = M.clamp((now - lastTime) / 1000, 0, 0.05);
      const ratio=GTA.Performance.adjust(now-lastTime,settings);
      if (ratio) {
        renderer.setPixelRatio(ratio);
        if (useComposer && composer) composer.setPixelRatio(ratio);
      }
      lastTime = now;
      GTA.Performance.begin(renderer,now);
      timeSec += dt;

      // Advance GTA day/night clock (~1 real sec = 1.5 game minutes -> 16 min full day)
      timeOfDay = (timeOfDay + dt * 0.025) % 24;

      if (GTA.Coop.joined) timeOfDay=GTA.SharedWorld.step(dt,player,timeOfDay);
      else if (GTA.Coop.hosting) GTA.SharedWorld.setHour(timeOfDay);
      const inFlight=GTA.Space.update(dt);
      if (!inFlight && !GTA.HUD.isAnyModalOpen()) {
        const inLocalInt = GTA.Interiors.isActive() && !GTA.Interiors.isWorldSpace();
        // World streaming & day/night sky (remains active for transparent world-space storefronts!)
        if (!inLocalInt) {
          GTA.World.update(player.x, player.z, timeOfDay, timeSec, dt, player.vehicle || player);
          if (!GTA.Interiors.isActive()) GTA.Interiors.updatePeekRooms(player.x, player.z);
          if (waypointBeam && GTA.HUD.getWaypoint()) waypointBeam.visible = true;
        } else if (waypointBeam) {
          waypointBeam.visible = false;
        }

        // Military Base Trespassing triggers 4-star wanted!
        if (!inLocalInt && GTA.World.isInMilitaryBase(player.x, player.z)) {
          if (wantedStars < 4) {
            wantedStars = 4;
            GTA.HUD.showToast('RESTRICTED MILITARY AIRSPACE! FORT ZANCUDO ALERT!');
          }
          wantedTimer = 50;
          wantedEvadeMode = false;
        }

        // Harder Wanted Cooldown: must truly break sight & stay hidden longer; being spotted resets evasion!
        if (GTA.Island.update(dt,player,camera,wantedStars,keys.KeyZ,GTA.Interiors.isActive())) {
          wantedStars = wantedTimer = majorCrimes = 0;
          GTA.NPCs.dispersePolice();
        }
        if (wantedStars > 0 && wantedStars < 7) {
          const spotted = GTA.NPCs.isPlayerSpottedByPolice(player.x, player.z);
          if (spotted) {
            wantedTimer = 38 + wantedStars * 15;
            wantedEvadeMode = false;
          } else {
            wantedEvadeMode = true;
            const coolRate = wantedStars >= 3 ? 0.65 : 0.85;
            wantedTimer -= dt * coolRate;
            if (wantedTimer <= 0) {
              wantedStars = 0;
              wantedEvadeMode = false;
              GTA.NPCs.dispersePolice();
              GTA.HUD.showToast('EVADED THE POLICE — WANTED LEVEL CLEARED!');
            }
          }
        } else {
          wantedEvadeMode = false;
        }

        GTA.Performance.mark('World');
        // Update Vehicles
        const vehInput = player.vehicle && !player.seat ? getVehicleInput() : {};
        GTA.SharedWorld.controls(vehInput);
        const nightFactor = GTA.World.getNightFactor(timeOfDay);
        GTA.Vehicles.updateAll(dt, timeSec, vehInput, GTA.Weapons.particles, GTA.Weapons, nightFactor, player.x, player.z);

        GTA.Performance.mark('Vehicles');
        GTA.Mods.update(player,dt);
        // Update Player
        if (GTA.Boarding.active()) {
          GTA.Boarding.update(dt,player,addCrime);
        } else if (player.vehicle) {
          updatePlayerInVehicle(dt);
          const v = player.vehicle;
          if (v) {
            const rpm = (v.category === 'car' || v.category === 'bike')
              ? v.rpmNorm
              : M.clamp(Math.hypot(v.vx, v.vz) / v.spec.maxSpeed, 0, 1);
            GTA.Audio.updateEngine(true, rpm, v.category, v.tireSlip);
            GTA.Audio.updateSiren(v.sirenOn, timeSec);
          }
        } else {
          updatePlayerOnFoot(dt);
          GTA.Audio.updateEngine(false, 0, 'car', 0);
          GTA.Audio.updateSiren(false, timeSec);
        }

        // Update Interiors, Pickups & Bank/Store Robberies
        GTA.Interiors.update(dt, timeSec, player, (type) => {
          if (type === 'cash') { player.cash += 250; GTA.HUD.showToast('+$250 CASH'); }
          else if (type === 'health') { player.hp = player.maxHp; GTA.HUD.showToast('+HEALTH RESTORED'); }
          else if (type === 'armor') { player.armor = 100; GTA.HUD.showToast('+ARMOR FULL'); }
          else if (type === 'ammo') {
            player.ammo.pistol += 45; player.ammo.smg += 90; player.ammo.rifle += 60; player.ammo.rpg += 3;
            GTA.HUD.showToast('+AMMO RESUPPLIED');
          }
        }, addCrime);

        // Update Knockable World Props (poles, hydrants, benches, signs, trees) & NPCs/Weapons
        if (!inLocalInt) {
          GTA.World.updateKnockables(dt, player, GTA.Vehicles.getList(), GTA.Weapons.spawnParticle);
        }
        GTA.Performance.mark('Player & props');
        GTA.NPCs.update(dt, timeSec, player, wantedStars, addCrime);
        GTA.Performance.mark('NPCs');
        GTA.Weapons.update(dt, timeSec, player, (type, amount) => {
          if (type === 'cash') player.cash += amount;
          else if (type === 'health') player.hp = Math.min(player.maxHp, player.hp + 35);
          else if (type === 'ammo') player.ammo.pistol += 24;
        }, addCrime);

        updateCamera(dt);
      } else {
        GTA.SharedWorld.controls({handbrake:true});
        if (GTA.Coop.hosting || GTA.SharedWorld.active) {
          // Keep shared round clocks running while the host looks at a menu.
          if (GTA.Festival.active) GTA.Festival.update(dt,player,camera,wantedStars);
          // A local menu must not pause another player's trip.
          GTA.Vehicles.updateAll(dt,timeSec,{handbrake:true},GTA.Weapons.particles,GTA.Weapons,
            GTA.World.getNightFactor(timeOfDay),player.x,player.z);
          GTA.NPCs.update(dt,timeSec,player,wantedStars,addCrime);
          GTA.World.updateKnockables(dt,player,GTA.Vehicles.getList(),GTA.Weapons.spawnParticle);
          if (player.vehicle) updatePlayerInVehicle(dt);
        }
        if(!inFlight)GTA.Audio.updateEngine(false, 0, 'car', 0);
        GTA.Audio.updateSiren(false, timeSec);
      }

      // Build context prompt (including Robbery, Surrender, Evasion)
      let promptText = '';
      if (!inFlight && !GTA.Festival.active && !player.dead && !doorAnim && !GTA.Boarding.active()) {
        if (GTA.Interiors.isActive()) {
          const robP = GTA.Interiors.getRobPrompt(player);
          const shopP = GTA.Interiors.getShopPrompt ? GTA.Interiors.getShopPrompt() : '';
          if (robP && shopP) promptText = `${shopP}  |  ${robP}`;
          else if (shopP) promptText = shopP;
          else if (robP) promptText = robP;
          else if (!player.vehicle && GTA.Interiors.isNearExit(player.x, player.z)) promptText = 'PRESS [F] (OR WALK OUT) TO EXIT BUILDING';
        } else if (wantedStars >= 1 && wantedStars <= 3 && GTA.NPCs.hasNearbyCop(player.x, player.z, 36)) {
          promptText = 'WANTED: PRESS [X] TO SURRENDER (10% CASH FINE) OR BREAK LINE OF SIGHT';
        } else if (!player.vehicle) {
          const door = GTA.World.getNearestDoor(player.x, player.z, 3.8);
          const veh = GTA.Vehicles.findNearest(player.x, player.y, player.z, 5.5);
          const npc = GTA.NPCs.findNearestTalkable(player.x, player.y, player.z, 3.5);
          if (door) {
            const label = door.type === 'gunshop' ? 'AMMU-NATION (SHOP)' : (door.type === 'store' ? '24/7 SHOP (SHOP/ROBBABLE)' : (door.type === 'bank' ? 'BANK (ROBBABLE)' : door.type.toUpperCase()));
            promptText = `PRESS [F] TO WALK INTO ${label}`;
          }
          else if (veh) {
            const ride=GTA.Vehicles.freeSeat(veh)>0;
            promptText = `PRESS [F] TO ${ride?'RIDE IN':'DRIVE'} ${veh.spec.name.toUpperCase()}`;
            if (GTA.Coop.hosting || GTA.Coop.joined) {
              const total=GTA.Vehicles.seatCount(veh);
              let free=ride?0:1;
              for(let i=1;i<total;i++)if(!veh.riders[i]&&!veh.holds[i])free++;
              promptText += ` • ${free}/${total} SEATS FREE`;
            }
          }
          else if (npc) promptText = 'PRESS [T] TO TALK TO CITIZEN';
        }
      }

      if(!inFlight&&!player.vehicle&&!player.dead&&!GTA.Interiors.isActive()&&GTA.Space.prompt)
        promptText=GTA.Space.prompt;
      if (GTA.Coop && GTA.Coop.update) {
        GTA.Coop.update(dt, player);
      }
      if(inFlight){
        GTA.Space.render(renderer,dt);
        GTA.Performance.end(renderer);
        return;
      }
      if (GTA.Story && GTA.Story.update) {
        GTA.Story.update(dt, player);
      }

      GTA.HUD.update(dt, {
        player,
        wantedStars,
        wantedCooldownMode: wantedEvadeMode,
        timeOfDay,
        timeSec,
        camYaw,
        promptText
      });

      GTA.Performance.mark('HUD & effects');
      if (renderer.shadowMap.enabled && now-lastShadowTime>=shadowInterval-0.5) {
        renderer.shadowMap.needsUpdate=true;
        lastShadowTime=now;
      }
      try {
        GTA.Wrecks.updateLight(GTA.Vehicles.getList(), camera);
        GTA.World.prepareView(camera,renderer.shadowMap.enabled && renderer.shadowMap.needsUpdate);
        GTA.Performance.mark('Culling');
        if (useComposer && composer) {
          const input = composer.readBuffer;
          const uniforms = gradePass.uniforms;
          const localRoom=GTA.Interiors.isActive() && !GTA.Interiors.isWorldSpace();
          const exposure=localRoom ? .94 : .73+.43*GTA.World.getNightFactor(timeOfDay);
          uniforms.exposure.value+=(exposure-uniforms.exposure.value)*(1-Math.exp(-dt*2.5));
          uniforms.depthMap.value = input.depthTexture;
          uniforms.pixel.value.set(1/input.width, 1/input.height);
          uniforms.clips.value.set(camera.near, camera.far);
          const projection = camera.projectionMatrix.elements;
          uniforms.projectionScale.value.set(projection[0]*0.5, projection[5]*0.5);
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
      } finally {
        GTA.Visibility.end();
        GTA.Performance.end(renderer);
      }
    }

    requestAnimationFrame(frame);
  }

  return {
    start,
    applyGraphicsSettings,
    resetFlightCamera:()=>{snapCameraAngles(0,.28);mouseDownL=mouseDownR=dragLook=false;},
    cancelDoorTransition: () => { doorAnim=null; },
    getPlayer: () => player,
    reportLightningKill:addCrime,
    getScene: () => scene
  };
})();

window.addEventListener('DOMContentLoaded', () => {
  const overlay = document.getElementById('title-screen');
  const launchFree = () => {
    if (overlay) overlay.style.display = 'none';
    GTA.Audio.init();
    GTA.Game.start();
  };
  GTA.HUD.initMenus(launchFree, (s) => GTA.Game.applyGraphicsSettings(s));
  const settings=GTA.HUD.getSettings();
  if(!settings.lightweight&&settings.renderDist>=6&&settings.modelStyle!=='classic')GTA.Models?.preloadAll();
});
