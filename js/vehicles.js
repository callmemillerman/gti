// Complete Realistic Vehicle System: Cars, Bikes, Helicopters, Prop Planes & Fighter Jets
// Features detailed multi-part 3D models, 4-corner suspension, drift physics,
// 5-speed transmission RPM, coordinated aircraft aerodynamics, wall sliding, & damage/explosions

window.GTA = window.GTA || {};

GTA.Vehicles = (function () {
  const M = GTA.Math;

  const MPH_SCALE = 1.15; // Calibrated to world block/road visual scale so 160 MPH feels truly 160 MPH

  const SPECS = {
    sedan: {
      name: 'Kuruma Sedan', category: 'car', mass: 1450, maxSpeed: 76, accel: 19, brake: 54,
      turnRate: 2.1, grip: 9.2, driftGrip: 2.5, w: 2.02, h: 1.46, l: 4.55, hp: 120,
      colors: [0xdc2626, 0x2563eb, 0x16a34a, 0xeab308, 0xf8fafc, 0x475569, 0x7c3aed]
    },
    taxi: {
      name: 'Downtown Cab', category: 'car', mass: 1450, maxSpeed: 74, accel: 18, brake: 52,
      turnRate: 2.15, grip: 9.0, driftGrip: 2.4, w: 2.02, h: 1.48, l: 4.55, hp: 120,
      colors: [0xfacc15]
    },
    sports: {
      name: 'Banshee GT', category: 'car', mass: 1250, maxSpeed: 128, accel: 32, brake: 72,
      turnRate: 2.25, grip: 10.2, driftGrip: 2.7, w: 2.12, h: 1.24, l: 4.65, hp: 110,
      colors: [0xef4444, 0x0ea5e9, 0xf97316, 0xf8fafc, 0xa855f7, 0x111827]
    },
    police: {
      name: 'LSPD Interceptor', category: 'car', mass: 1550, maxSpeed: 102, accel: 28, brake: 66,
      turnRate: 2.25, grip: 9.8, driftGrip: 2.8, w: 2.06, h: 1.48, l: 4.7, hp: 165,
      colors: [0x111827]
    },
    swat_van: {
      name: 'LSPD Enforcer SWAT', category: 'car', mass: 4200, maxSpeed: 70, accel: 18, brake: 52,
      turnRate: 1.85, grip: 8.8, driftGrip: 2.6, w: 2.42, h: 2.52, l: 6.1, hp: 420,
      colors: [0x141b26]
    },
    tank: {
      name: 'Rhino Battle Tank', category: 'car', mass: 28000, maxSpeed: 42, accel: 15, brake: 50,
      turnRate: 1.45, grip: 11.4, driftGrip: 7.0, w: 3.45, h: 2.85, l: 6.8, hp: 1600, armed: true,
      colors: [0x4a5738]
    },
    military_jeep: {
      name: 'Crusader 4x4', category: 'car', mass: 2100, maxSpeed: 72, accel: 20, brake: 54,
      turnRate: 1.95, grip: 9.2, driftGrip: 3.4, w: 2.26, h: 1.85, l: 4.75, hp: 240,
      colors: [0x4a5d3b]
    },
    bicycle: {
      name:'City Cycle',category:'bike',mass:94,maxSpeed:13,accel:4,brake:10,
      turnRate:2.9,grip:9,driftGrip:3,w:.64,h:1.08,l:2.12,hp:55,colors:[0x24bdac]
    },
    sport_bike: {
      name: 'PCJ-600 Sport', category: 'bike', mass: 240, maxSpeed: 108, accel: 32, brake: 66,
      turnRate: 2.75, grip: 10.6, driftGrip: 3.8, w: 0.8, h: 1.12, l: 2.22, hp: 75,
      colors: [0xef4444, 0x2563eb, 0x22c55e, 0xf97316, 0x18181b]
    },
    dirt_bike: {
      name: 'Sanchez Dirtbike', category: 'bike', mass: 180, maxSpeed: 76, accel: 24, brake: 56,
      turnRate: 2.85, grip: 10.0, driftGrip: 4.4, w: 0.78, h: 1.18, l: 2.18, hp: 85,
      colors: [0x84cc16, 0xfacc15, 0xef4444]
    },
    heli: {
      name: 'Maverick Chopper', category: 'heli', mass: 1800, maxSpeed: 98, accel: 48, brake: 34,
      turnRate: 1.85, w: 2.6, h: 3.1, l: 8.8, hp: 180,
      colors: [0x1e3a8a, 0xdc2626, 0xf8fafc]
    },
    attack_heli: {
      name: 'Buzzard Attack Heli', category: 'heli', mass: 2100, maxSpeed: 112, accel: 56, brake: 40,
      turnRate: 2.15, w: 2.8, h: 3.2, l: 9.2, hp: 280, armed: true,
      colors: [0x3d4b34]
    },
    plane: {
      name: 'Dodo Prop Plane', category: 'plane', mass: 1500, maxSpeed: 125, takeoffSpeed: 36, accel: 48,
      turnRate: 1.6, w: 10.5, h: 2.8, l: 7.4, hp: 150,
      colors: [0xf8fafc, 0xef4444, 0xeab308]
    },
    jet: {
      name: 'P-996 Lazer Jet', category: 'jet', mass: 4500, maxSpeed: 245, takeoffSpeed: 48, accel: 110,
      turnRate: 2.1, w: 10.0, h: 3.2, l: 11.2, hp: 320, armed: true,
      colors: [0x64748b]
    }
  };

  let scene = null;
  const list = [];
  let nextId = 1;

  // Shared Geometry & Material Cache for high FPS across 50+ vehicles
  const boxGeoCache = new Map();
  const bodyMatCache = new Map();
  let sharedVMat = null;

  function getBox(w, h, d) {
    const key = `${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}`;
    if (!boxGeoCache.has(key)) {
      const box=new THREE.BoxGeometry(w,h,d);
      box.userData.shared=true;
      boxGeoCache.set(key,box);
    }
    return boxGeoCache.get(key);
  }

  function getBodyMat(color) {
    if (!bodyMatCache.has(color)) {
      bodyMatCache.set(color, new THREE.MeshStandardMaterial({
        color,
        metalness: 0.52,
        roughness: 0.19,
        envMapIntensity: 1.3
      }));
    }
    return bodyMatCache.get(color);
  }

  // Sculpted side-profile automotive silhouette extruded cleanly across vehicle width!
  function getCarHullGeo(type, spec, baseH, bodyH, cabH) {
    const key = `hull_${type}`;
    if (boxGeoCache.has(key)) return boxGeoCache.get(key);
    const L = spec.l;
    const W = spec.w * 0.96;
    const isSport = type === 'sports';
    const isJeep = type === 'military_jeep';
    const r = L * 0.49;
    const bot = baseH + 0.04;
    const mid = baseH + bodyH;
    const top = mid + cabH;
    const wr = (isJeep ? 0.46 : 0.36) + 0.08;
    const axF = L * 0.31;
    const axR = -L * 0.31;

    const sh = new THREE.Shape();
    sh.moveTo(-r, bot + 0.06);
    sh.lineTo(axR - wr, bot + 0.04);
    sh.absarc(axR, baseH + 0.04, wr, Math.PI, 0, true);
    sh.lineTo(axF - wr, bot + 0.02);
    sh.absarc(axF, baseH + 0.04, wr, Math.PI, 0, true);
    sh.lineTo(r - 0.06, bot + 0.02);
    sh.lineTo(r, bot + 0.14);
    // Aerodynamic front nose -> sculpted hood -> raked windshield -> curved roof -> fastback rear!
    sh.lineTo(r - 0.12, mid - (isSport ? 0.12 : 0.06));
    sh.lineTo(axF - 0.12, mid + 0.03);
    sh.lineTo(L * (isSport ? 0.06 : 0.10), top - 0.02);
    sh.lineTo(-L * (isJeep ? 0.34 : 0.20), top);
    sh.lineTo(-L * (isJeep ? 0.42 : (isSport ? 0.44 : 0.36)), mid + 0.05);
    sh.lineTo(-r + 0.05, mid - 0.02);
    sh.lineTo(-r, mid * 0.72);
    sh.closePath();

    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: W,
      bevelEnabled: true,
      bevelThickness: 0.065,
      bevelSize: 0.045,
      bevelSegments: 2,
      curveSegments: 8
    });
    geo.translate(0, 0, -W * 0.5);
    geo.rotateY(-Math.PI / 2); // Shape +X becomes forward +Z!
    geo.computeVertexNormals();
    boxGeoCache.set(key, geo);
    return geo;
  }

  function createHeadlightTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 118, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 248, 210, 0.75)');
    g.addColorStop(0.45, 'rgba(255, 244, 195, 0.25)');
    g.addColorStop(1, 'rgba(255, 240, 180, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function ensureSharedVMat() {
    if (sharedVMat) return;
    sharedVMat = {
      dark: getBodyMat(0x18181b),
      chrome: new THREE.MeshStandardMaterial({color:0xdbe1e7, metalness:0.96, roughness:0.13, envMapIntensity:1.35}),
      glass: new THREE.MeshStandardMaterial({ color: 0x5c8091, roughness:0.09, metalness:0.32, envMapIntensity:1.8, transparent: true, opacity: 0.46, depthWrite: false }),
      wheel: getBodyMat(0x111111),
      rim: getBodyMat(0xcbd5e1),
      headlight: new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
      brakeOn: new THREE.MeshBasicMaterial({ color: 0xff5252 }),
      tailRun: new THREE.MeshBasicMaterial({ color: 0xdc2626 }),
      brakeOff: new THREE.MeshBasicMaterial({ color: 0x7f1d1d }),
      white: getBodyMat(0xf8fafc),
      shadow: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }),
      rotorBlur: new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
      charred: getBodyMat(0x1c1917),
      beam: new THREE.MeshBasicMaterial({
        map: createHeadlightTexture(),
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    };
  }

  function makeWheelMesh(wRadius, wWidth, mWheel, mRim, mDark) {
    const spin = new THREE.Group();
    const tKey = `tire_${wRadius}_${wWidth}`;
    const rKey = `rim_${wRadius}_${wWidth}`;
    const discKey = `disc_${wRadius}`;
    if (!boxGeoCache.has(tKey)) boxGeoCache.set(tKey, new THREE.CylinderGeometry(wRadius, wRadius, wWidth, 18));
    if (!boxGeoCache.has(rKey)) boxGeoCache.set(rKey, new THREE.CylinderGeometry(wRadius * 0.64, wRadius * 0.64, wWidth + 0.015, 14));
    if (!boxGeoCache.has(discKey)) boxGeoCache.set(discKey, new THREE.CylinderGeometry(wRadius * 0.46, wRadius * 0.46, wWidth * 0.6, 12));

    const tire = new THREE.Mesh(boxGeoCache.get(tKey), mWheel);
    tire.rotation.z = Math.PI / 2;
    spin.add(tire);

    const rim = new THREE.Mesh(boxGeoCache.get(rKey), mDark);
    rim.rotation.z = Math.PI / 2;
    spin.add(rim);

    // 5-Spoke Alloy Wheel + Center Cap
    const spGeo = getBox(wWidth + 0.03, wRadius * 1.18, 0.048);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spGeo, mRim);
      spoke.rotation.x = (s * Math.PI) / 5;
      spin.add(spoke);
    }
    const hub = new THREE.Mesh(boxGeoCache.get(discKey), mRim);
    hub.rotation.z = Math.PI / 2;
    spin.add(hub);
    return spin;
  }

  function buildVehicleMesh(type, color) {
    ensureSharedVMat();
    const spec = SPECS[type];
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const mBody = getBodyMat(color);
    const mDark = sharedVMat.dark;
    const mChrome = sharedVMat.chrome;
    const mGlass = sharedVMat.glass;
    const mWheel = sharedVMat.wheel;
    const mRim = sharedVMat.rim;
    const mHeadlight = sharedVMat.headlight;
    const mTaillight = sharedVMat.brakeOff;
    const mWhite = sharedVMat.white;

    const wheels = [];
    let doorL = null;
    const doors=[];
    let frontSteerGroup = null;
    let mainRotor = null;
    let rotorBlur = null;
    let tailRotor = null;
    let propeller = null;
    let afterburner = null;
    let gearGroup = null;
    let lightbarRed = null;
    let lightbarBlue = null;
    let turretGroup = null;
    const brakeLights = [];
    const headlights = [];
    const wheelPivots = [];
    let contactShadow = null;
    let wheelRadius = 0.36;

    // Ground contact shadow plane under vehicles
    if (spec.category === 'car' || spec.category === 'bike') {
      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(spec.w * 1.15, spec.l * 1.05),
        sharedVMat.shadow
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.03;
      root.add(sh);
      contactShadow = sh;
    }

    if (type === 'tank') {
      wheelRadius = 0.44;
      for (const sx of [-1.28, 1.28]) {
        const tread = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.92, spec.l * 0.96), mDark);
        tread.position.set(sx, 0.48, 0);
        tread.castShadow = true;
        bodyGroup.add(tread);
        for (let wi = -2; wi <= 2; wi++) {
          const rw = makeWheelMesh(0.36, 0.28, mWheel, mRim, mDark);
          rw.position.set(sx, 0.38, wi * 1.15);
          bodyGroup.add(rw);
          wheels.push({ pivot: rw, spin: rw, front: false });
        }
      }
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.96, spec.l * 0.9), mBody);
      hull.position.set(0, 1.06, 0);
      hull.castShadow = true;
      hull.receiveShadow = true;
      bodyGroup.add(hull);

      const glacis = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.56, 1.4), mBody);
      glacis.position.set(0, 0.98, spec.l * 0.42);
      glacis.rotation.x = 0.42;
      bodyGroup.add(glacis);

      turretGroup = new THREE.Group();
      turretGroup.position.set(0, 1.72, -0.15);
      const turretBody = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 2.75), mBody);
      turretBody.castShadow = true;
      turretGroup.add(turretBody);
      const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.28, 8), mDark);
      cupola.position.set(-0.45, 0.48, -0.35);
      turretGroup.add(cupola);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.1, 8), mDark);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.05, 2.9);
      turretGroup.add(barrel);
      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.42, 8), mDark);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(0, 0.05, 4.85);
      turretGroup.add(muzzle);
      bodyGroup.add(turretGroup);

      for (const sx of [-0.92, 0.92]) {
        const hl = new THREE.Mesh(getBox(0.28, 0.16, 0.08), mHeadlight);
        hl.position.set(sx, 1.18, spec.l * 0.46);
        bodyGroup.add(hl);
        headlights.push(hl);
      }
    } else if (type === 'swat_van') {
      wheelRadius = 0.48;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 1.78, spec.l * 0.95), mBody);
      hull.position.set(0, 1.38, -0.08);
      hull.castShadow = true;
      hull.receiveShadow = true;
      bodyGroup.add(hull);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.94, 0.78, 1.45), mBody);
      hood.position.set(0, 1.05, spec.l * 0.4);
      bodyGroup.add(hood);

      const ram = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.12, 0.42, 0.28), mDark);
      ram.position.set(0, 0.72, spec.l * 0.52);
      bodyGroup.add(ram);

      const ws = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.82, 0.48, 0.12), mGlass);
      ws.position.set(0, 1.88, spec.l * 0.25);
      bodyGroup.add(ws);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.03, 0.24, spec.l * 0.65), mWhite);
      stripe.position.set(0, 1.4, -0.35);
      bodyGroup.add(stripe);

      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.34), mDark);
      barBase.position.set(0, 2.34, spec.l * 0.18);
      bodyGroup.add(barBase);
      lightbarRed = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.36), new THREE.MeshBasicMaterial({ color: 0xff1e1e }));
      lightbarRed.position.set(-0.4, 2.36, spec.l * 0.18);
      bodyGroup.add(lightbarRed);
      lightbarBlue = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.36), new THREE.MeshBasicMaterial({ color: 0x2563eb }));
      lightbarBlue.position.set(0.4, 2.36, spec.l * 0.18);
      bodyGroup.add(lightbarBlue);

      for (const sx of [-0.82, 0.82]) {
        const hl = new THREE.Mesh(getBox(0.32, 0.18, 0.08), mHeadlight);
        hl.position.set(sx, 1.05, spec.l * 0.52);
        bodyGroup.add(hl);
        headlights.push(hl);
        const bl = new THREE.Mesh(getBox(0.34, 0.18, 0.08), mTaillight);
        bl.position.set(sx, 1.08, -spec.l * 0.49);
        bodyGroup.add(bl);
        brakeLights.push(bl);
      }

      const wx = spec.w * 0.48;
      const wz = spec.l * 0.32;
      for (const wp of [
        { x: -wx, z: wz, front: true }, { x: wx, z: wz, front: true },
        { x: -wx, z: -wz, front: false }, { x: wx, z: -wz, front: false }
      ]) {
        const pivot = new THREE.Group();
        pivot.position.set(wp.x, wheelRadius, wp.z);
        const spin = makeWheelMesh(wheelRadius, 0.34, mWheel, mRim, mDark);
        pivot.add(spin);
        root.add(pivot);
        wheels.push({ pivot, spin, front: wp.front });
      }
    } else if (spec.category === 'car') {
      const isJeep = type === 'military_jeep';
      const isSport = type === 'sports';
      wheelRadius = isJeep ? 0.46 : 0.36;
      const baseH = isJeep ? 0.42 : 0.30;
      const bodyH = isJeep ? 0.68 : (isSport ? 0.46 : 0.56);
      const midY = baseH + bodyH * 0.5;
      const cabW = spec.w * 0.84;
      const cabH = isSport ? 0.46 : (isJeep ? 0.62 : 0.54);
      const cabL = spec.l * (isJeep ? 0.54 : 0.46);
      const cabY = baseH + bodyH + cabH * 0.46;

      // Sculpted aerodynamic automotive silhouette body + wheel wells
      const hullGeo = getCarHullGeo(type, spec, baseH, bodyH, cabH);
      const mainBody = new THREE.Mesh(hullGeo, mBody);
      mainBody.castShadow = true;
      mainBody.receiveShadow = true;
      bodyGroup.add(mainBody);

      // Dark inner chassis floor & fender well liners around wheels
      const chassis = new THREE.Mesh(getBox(spec.w * 0.82, 0.14, spec.l * 0.84), mDark);
      chassis.position.set(0, baseH + 0.04, 0);
      bodyGroup.add(chassis);

      // Side rocker skirts & lower aero splitter/diffuser
      const fBumper = new THREE.Mesh(getBox(spec.w + 0.04, 0.15, 0.24), mDark);
      fBumper.position.set(0, baseH + 0.06, spec.l * 0.48);
      bodyGroup.add(fBumper);

      const rBumper = new THREE.Mesh(getBox(spec.w + 0.04, 0.17, 0.24), mDark);
      rBumper.position.set(0, baseH + 0.08, -spec.l * 0.48);
      bodyGroup.add(rBumper);

      const grille = new THREE.Mesh(getBox(spec.w * 0.48, 0.20, 0.08), mDark);
      grille.position.set(0, baseH + bodyH * 0.48, spec.l * 0.50);
      bodyGroup.add(grille);

      // Twin Chrome Exhaust Pipes
      for (const ex of [-0.52, 0.52]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 10), mChrome);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(ex, baseH + 0.04, -spec.l * 0.51);
        bodyGroup.add(pipe);
      }

      // Police White Doors & Steel Push Bar
      if (type === 'police') {
        const doorBand = new THREE.Mesh(getBox(spec.w + 0.06, bodyH * 0.85, spec.l * 0.38), mWhite);
        doorBand.position.set(0, midY, -0.02);
        bodyGroup.add(doorBand);

        const pushBar = new THREE.Mesh(getBox(0.95, 0.34, 0.14), mDark);
        pushBar.position.set(0, baseH + 0.28, spec.l * 0.53);
        bodyGroup.add(pushBar);
      }

      const roof = new THREE.Mesh(
        getBox(cabW * 0.86, 0.08, cabL * 0.62),
        type === 'police' ? mWhite : mBody
      );
      roof.position.set(0, baseH + bodyH + cabH + 0.02, -0.14);
      roof.castShadow = true;
      bodyGroup.add(roof);

      // Flush tinted windshield, rear glass & recessed side window glass band
      const windshield = new THREE.Mesh(getBox(cabW * 0.90, cabH * 0.92, 0.08), mGlass);
      windshield.position.set(0, cabY, L_frontGlassOffset(spec, isSport, isJeep));
      windshield.rotation.x = isSport ? -0.78 : -0.62;
      bodyGroup.add(windshield);
      bodyGroup.userData.windshield=windshield;

      const rearGlass = new THREE.Mesh(getBox(cabW * 0.88, cabH * 0.88, 0.08), mGlass);
      rearGlass.position.set(0, cabY, -spec.l * (isSport ? 0.32 : 0.29));
      rearGlass.rotation.x = isSport ? 0.78 : 0.62;
      bodyGroup.add(rearGlass);

      const sideCabin = new THREE.Mesh(getBox(spec.w * 0.96, cabH * 0.72, cabL * 0.68), mGlass);
      sideCabin.position.set(0, cabY - 0.02, -0.12);
      bodyGroup.add(sideCabin);

      // Side Mirrors
      for (const mx of [-1, 1]) {
        const mir = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.1), mDark);
        mir.position.set(mx * (spec.w * 0.52), baseH + bodyH + 0.08, 0.62);
        bodyGroup.add(mir);
      }

      // Forward is +Z. Viewed from behind, the left side is local +X.
      doorL = new THREE.Group();
      const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, bodyH * 0.82, 1.15), type === 'police' ? mWhite : mBody);
      doorPanel.position.set(0, 0, -0.57);
      const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.16), mChrome);
      doorHandle.position.set(-0.04, 0.12, -0.95);
      doorL.add(doorPanel, doorHandle);
      const frame = new THREE.Mesh(getBox(0.045,0.43,1.05),mGlass);
      frame.position.set(0.06,bodyH*0.41+0.21,-0.57);
      frame.rotation.z=-0.21;
      doorL.add(frame);

      for (const z of [-1.085,-0.065]) {
        const pillar=new THREE.Mesh(getBox(0.05,0.46,0.04),mBody);
        pillar.position.set(0.06,frame.position.y,z);
        pillar.rotation.z=-0.21;
        doorL.add(pillar);
      }
      const trim=new THREE.Mesh(getBox(0.05,0.05,1.07),mBody);
      trim.position.set(0.11,frame.position.y+0.21,-0.57);
      doorL.add(trim);
      for(let i=0;i<seatCount({category:spec.category,type});i++){
        const door=i===0?doorL:doorL.clone();
        const sign=i%2?-1:1;
        door.position.set(sign*spec.w*.51,midY,.72-Math.floor(i/2)*1.04);
        door.scale.x=-sign;
        if(i>=2)door.scale.z=.82;
        door.visible=false;
        root.add(door);
        doors.push(door);
      }
      for(const door of doors)door.userData.windowPanel=door.children[2];

      // Sports Racing Stripe & Dual-Post Wing
      if (isSport) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, spec.l * 0.88), mWhite);
        stripe.position.set(0, baseH + bodyH + 0.02, 0);
        bodyGroup.add(stripe);

        const wing = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.96, 0.07, 0.34), mDark);
        wing.position.set(0, baseH + bodyH + 0.24, -spec.l * 0.43);
        bodyGroup.add(wing);
        for (const sx of [-0.55, 0.55]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.12), mDark);
          post.position.set(sx, baseH + bodyH + 0.12, -spec.l * 0.43);
          bodyGroup.add(post);
        }
      }

      // Military Jeep Spare Wheel & Roof Rack
      if (isJeep) {
        const spare = makeWheelMesh(0.42, 0.24, mWheel, mRim, mDark);
        spare.rotation.y = Math.PI / 2;
        spare.position.set(0, midY + 0.1, -spec.l * 0.52);
        bodyGroup.add(spare);
      }

      // Taxi roof sign
      if (type === 'taxi') {
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.32), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        sign.position.set(0, cabY + cabH * 0.5 + 0.12, -0.15);
        bodyGroup.add(sign);
      }

      // Police Lightbar + Antenna
      if (type === 'police') {
        const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.3), mDark);
        barBase.position.set(0, cabY + cabH * 0.5 + 0.08, -0.15);
        bodyGroup.add(barBase);
        lightbarRed = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.32), new THREE.MeshBasicMaterial({ color: 0xff1e1e }));
        lightbarRed.position.set(-0.34, cabY + cabH * 0.5 + 0.1, -0.15);
        bodyGroup.add(lightbarRed);
        lightbarBlue = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.32), new THREE.MeshBasicMaterial({ color: 0x2563eb }));
        lightbarBlue.position.set(0.34, cabY + cabH * 0.5 + 0.1, -0.15);
        bodyGroup.add(lightbarBlue);
      }

      // Headlights, Soft Feathered Night Light Projections & Taillights
      const beamGeo = boxGeoCache.get('hl_plane') || (() => {
        const g = new THREE.PlaneGeometry(5.5, 16);
        boxGeoCache.set('hl_plane', g);
        return g;
      })();
      for (const sx of [-0.68, 0.68]) {
        const hl = new THREE.Mesh(getBox(0.34, 0.15, 0.07), mHeadlight);
        hl.position.set(sx, midY + 0.04, spec.l * 0.48);
        bodyGroup.add(hl);
        headlights.push(hl);

        const cone = new THREE.Mesh(beamGeo, sharedVMat.beam);
        cone.rotation.x = -Math.PI / 2;
        cone.position.set(sx, 0.09, spec.l * 0.5 + 7.5);
        cone.visible = false;
        bodyGroup.add(cone);
        headlights.push(cone);

        const bl = new THREE.Mesh(getBox(0.38, 0.15, 0.07), mTaillight);
        bl.position.set(sx, midY + 0.08, -spec.l * 0.48);
        bodyGroup.add(bl);
        brakeLights.push(bl);
      }

      // 4 Detailed Wheels
      const wWidth = 0.28;
      const wx = spec.w * 0.49;
      const wz = spec.l * 0.31;
      for (const wp of [
        { x: -wx, z: wz, front: true },
        { x: wx, z: wz, front: true },
        { x: -wx, z: -wz, front: false },
        { x: wx, z: -wz, front: false }
      ]) {
        const pivot = new THREE.Group();
        pivot.position.set(wp.x, wheelRadius, wp.z);
        const spin = makeWheelMesh(wheelRadius, wWidth, mWheel, mRim, mDark);
        pivot.add(spin);
        root.add(pivot);
        wheelPivots.push(pivot);
        wheels.push({ pivot, spin, front: wp.front });
      }
    } else if (spec.category === 'bike') {
      wheelRadius = 0.35;
      // Engine block + Frame + Twin Exhausts
      const engine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.48), mChrome);
      engine.position.set(0, 0.48, 0.02);
      bodyGroup.add(engine);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 1.25), mDark);
      frame.position.set(0, 0.64, -0.05);
      frame.castShadow = true;
      bodyGroup.add(frame);

      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.56), mBody);
      tank.position.set(0, 0.88, 0.24);
      tank.rotation.x = -0.15;
      bodyGroup.add(tank);

      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.72), mDark);
      seat.position.set(0, 0.81, -0.34);
      bodyGroup.add(seat);

      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.85, 8), mChrome);
      exhaust.rotation.x = Math.PI / 2 - 0.12;
      exhaust.position.set(-0.2, 0.42, -0.45);
      bodyGroup.add(exhaust);
      if(type==='bicycle'){
        bodyGroup.remove(engine,tank,frame,exhaust);
        seat.scale.z=.4;
        for(const [y,z,angle,len] of [[.61,-.54,.9,.65],[.59,-.26,-.28,.51],[.6,.21,.94,.92],[.8,.12,1.55,.88],[.36,-.47,1.57,.58]]){
          const tube=new THREE.Mesh(new THREE.CylinderGeometry(.036,.036,len,8),mBody);
          tube.rotation.x=angle;tube.position.set(0,y,z);bodyGroup.add(tube);
        }
      }

      // Pivoting Front Fork + Handlebars + Headlight + Front Wheel!
      frontSteerGroup = new THREE.Group();
      frontSteerGroup.position.set(0, 0.85, 0.58);
      bodyGroup.add(frontSteerGroup);

      for (const fx of [-0.11, 0.11]) {
        const forkLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.03, 0.74, 6), mChrome);
        forkLeg.position.set(fx, -0.24, 0.12);
        forkLeg.rotation.x = -0.34;
        frontSteerGroup.add(forkLeg);
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.78, 6), mDark);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 0.16, 0.02);
      frontSteerGroup.add(bar);

      const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.26), mBody);
      fairing.position.set(0, 0.08, 0.16);
      frontSteerGroup.add(fairing);

      const hl = new THREE.Mesh(getBox(0.2, 0.12, 0.08), mHeadlight);
      hl.position.set(0, 0.05, 0.3);
      frontSteerGroup.add(hl);
      headlights.push(hl);

      const fwPivot = new THREE.Group();
      fwPivot.position.set(0, -0.5, 0.24);
      const fwSpin = makeWheelMesh(wheelRadius, 0.16, mWheel, mRim, mDark);
      fwPivot.add(fwSpin);
      frontSteerGroup.add(fwPivot);
      wheels.push({ pivot: fwPivot, spin: fwSpin, front: false }); // steered by frontSteerGroup

      const rwPivot = new THREE.Group();
      rwPivot.position.set(0, wheelRadius, -0.78);
      const rwSpin = makeWheelMesh(wheelRadius, 0.2, mWheel, mRim, mDark);
      rwPivot.add(rwSpin);
      bodyGroup.add(rwPivot);
      wheels.push({ pivot: rwPivot, spin: rwSpin, front: false });

      const bl = new THREE.Mesh(getBox(0.16, 0.1, 0.08), mTaillight);
      bl.position.set(0, 0.76, -0.84);
      bodyGroup.add(bl);
      brakeLights.push(bl);
    } else if (spec.category === 'heli') {
      // Sculpted Teardrop Helicopter Cabin + Nose
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.48, 3.3), mBody);
      cabin.position.set(0, 1.42, 0.15);
      cabin.castShadow = true;
      bodyGroup.add(cabin);

      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 1.4, 8), mBody);
      nose.rotation.x = Math.PI / 2;
      nose.scale.set(1.1, 1, 0.78);
      nose.position.set(0, 1.15, 2.0);
      bodyGroup.add(nose);

      const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.92, 1.45), mGlass);
      cockpit.position.set(0, 1.62, 1.68);
      cockpit.rotation.x = 0.25;
      bodyGroup.add(cockpit);

      // Turbine cowling
      const cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 2.2, 8), mDark);
      cowling.rotation.x = Math.PI / 2;
      cowling.position.set(0, 2.2, -0.15);
      bodyGroup.add(cowling);

      // Tapered Tail Boom + Horizontal Stabilizers + Swept Fin
      const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 4.8, 8), mBody);
      tailBoom.rotation.x = Math.PI / 2;
      tailBoom.position.set(0, 1.62, -3.6);
      tailBoom.castShadow = true;
      bodyGroup.add(tailBoom);

      const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.52), mBody);
      hStab.position.set(0, 1.65, -4.8);
      bodyGroup.add(hStab);

      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 0.75), mBody);
      fin.position.set(0, 2.25, -5.65);
      fin.rotation.x = -0.25;
      bodyGroup.add(fin);

      // Landing Skids
      for (const sx of [-0.98, 0.98]) {
        const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.8, 6), mDark);
        skid.rotation.x = Math.PI / 2;
        skid.position.set(sx, 0.08, 0.45);
        bodyGroup.add(skid);
        for (const sz of [-0.75, 1.2]) {
          const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.88, 6), mDark);
          strut.position.set(sx * 0.78, 0.46, sz);
          strut.rotation.z = sx > 0 ? 0.38 : -0.38;
          bodyGroup.add(strut);
        }
      }

      if (spec.armed) {
        const stubWing = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 0.72), mBody);
        stubWing.position.set(0, 1.22, 0.35);
        bodyGroup.add(stubWing);
        for (const sx of [-1.55, 1.55]) {
          const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.6, 10), mDark);
          pod.rotation.x = Math.PI / 2;
          pod.position.set(sx, 1.05, 0.45);
          bodyGroup.add(pod);
        }
        const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 6), mChrome);
        gun.rotation.x = Math.PI / 2;
        gun.position.set(0, 0.78, 2.5);
        bodyGroup.add(gun);
      }

      // 4-Blade Main Rotor + Blur Disk
      mainRotor = new THREE.Group();
      mainRotor.position.set(0, 2.6, 0.15);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.42, 8), mDark);
      mainRotor.add(hub);
      mainRotor.add(new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.045, 0.26), mDark));
      mainRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.045, 9.0), mDark));
      rotorBlur = new THREE.Mesh(
        new THREE.CircleGeometry(4.5, 24),
        new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
      );
      rotorBlur.rotation.x = -Math.PI / 2;
      rotorBlur.position.y = 0.04;
      rotorBlur.visible = false;
      mainRotor.add(rotorBlur);
      bodyGroup.add(mainRotor);

      tailRotor = new THREE.Group();
      tailRotor.position.set(0.24, 2.35, -5.65);
      tailRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.55, 0.16), mDark));
      bodyGroup.add(tailRotor);
    } else if (spec.category === 'plane' || spec.category === 'jet') {
      const isJet = spec.category === 'jet';
      // Cylindrical tapered fuselage
      const fuse = new THREE.Mesh(
        new THREE.CylinderGeometry(isJet ? 0.62 : 0.66, isJet ? 0.72 : 0.45, isJet ? 9.6 : 6.6, 10),
        mBody
      );
      fuse.rotation.x = Math.PI / 2;
      fuse.position.set(0, 1.35, 0);
      fuse.castShadow = true;
      bodyGroup.add(fuse);

      // Pointed Nose Cone
      const noseCone = new THREE.Mesh(
        new THREE.ConeGeometry(isJet ? 0.62 : 0.64, isJet ? 2.4 : 1.1, 10),
        isJet ? mDark : mBody
      );
      noseCone.rotation.x = Math.PI / 2;
      noseCone.position.set(0, 1.35, (isJet ? 4.8 : 3.3) + (isJet ? 1.2 : 0.55));
      bodyGroup.add(noseCone);

      // Bubble Canopy
      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(isJet ? 0.56 : 0.62, 10, 8),
        mGlass
      );
      canopy.scale.set(1, 0.85, isJet ? 2.6 : 1.9);
      canopy.position.set(0, 1.92, isJet ? 1.8 : 0.6);
      bodyGroup.add(canopy);

      // Wings + Wingtip Nav Lights (Port Red / Starboard Green)
      const wings = new THREE.Mesh(
        new THREE.BoxGeometry(spec.w, 0.14, isJet ? 3.4 : 1.8),
        mBody
      );
      wings.position.set(0, isJet ? 1.32 : 1.85, isJet ? -0.8 : 0.5);
      wings.castShadow = true;
      bodyGroup.add(wings);

      const navPort = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      navPort.position.set(spec.w * 0.5, wings.position.y, wings.position.z);
      const navStbd = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
      navStbd.position.set(-spec.w * 0.5, wings.position.y, wings.position.z);
      bodyGroup.add(navPort, navStbd);

      // Horizontal & Vertical Stabilizers
      const hTail = new THREE.Mesh(new THREE.BoxGeometry(isJet ? 4.4 : 3.4, 0.12, 1.1), mBody);
      hTail.position.set(0, 1.45, -spec.l * 0.42);
      bodyGroup.add(hTail);

      if (isJet) {
        for (const tx of [-0.65, 0.65]) {
          const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.8, 1.4), mBody);
          vTail.position.set(tx, 2.2, -spec.l * 0.4);
          vTail.rotation.z = tx > 0 ? 0.22 : -0.22;
          bodyGroup.add(vTail);
        }
        // Under-wing missiles
        for (const mx of [-2.8, 2.8]) {
          const msl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.4, 8), mWhite);
          msl.rotation.x = Math.PI / 2;
          msl.position.set(mx, 1.1, -0.5);
          bodyGroup.add(msl);
        }
      } else {
        const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.65, 1.25), mBody);
        vTail.position.set(0, 2.2, -spec.l * 0.42);
        bodyGroup.add(vTail);
      }

      // Retractable Tricycle Landing Gear
      gearGroup = new THREE.Group();
      for (const [gx, gz] of [[0, spec.l * 0.3], [-1.35, -0.5], [1.35, -0.5]]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.9, 6), mChrome);
        strut.position.set(gx, 0.55, gz);
        gearGroup.add(strut);
        const w = makeWheelMesh(0.28, 0.18, mWheel, mRim, mDark);
        w.position.set(gx, 0.28, gz);
        gearGroup.add(w);
      }
      bodyGroup.add(gearGroup);

      if (isJet) {
        afterburner = new THREE.Mesh(
          new THREE.ConeGeometry(0.48, 2.6, 10),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 })
        );
        afterburner.rotation.x = -Math.PI / 2;
        afterburner.position.set(0, 1.35, -spec.l * 0.5 - 0.5);
        afterburner.visible = false;
        bodyGroup.add(afterburner);
      } else {
        propeller = new THREE.Group();
        propeller.position.set(0, 1.35, spec.l * 0.5 + 0.35);
        propeller.add(new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.06), mDark));
        propeller.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.5, 0.06), mDark));
        bodyGroup.add(propeller);
      }
    }

    // Maintain a recognizable silhouette when the full model is out of range.
    const lodProxy = new THREE.Group();
    function proxyPart(w,h,l,y,z,material=mBody) {
      const part=new THREE.Mesh(getBox(w,h,l),material);
      part.position.set(0,y,z);
      lodProxy.add(part);
    }
    if (spec.category === 'plane' || spec.category === 'jet') {
      proxyPart(spec.w*.15,1.2,spec.l,1.35,0);
      proxyPart(spec.w,.12,spec.l*.22,1.35,-spec.l*.07);
      proxyPart(spec.w*.32,.14,spec.l*.14,1.65,-spec.l*.39);
    } else if (spec.category === 'heli') {
      proxyPart(spec.w*.8,1.45,spec.l*.55,1.25,spec.l*.13);
      proxyPart(spec.w*.16,.4,spec.l*.5,1.6,-spec.l*.27);
      proxyPart(spec.l*.95,.07,.25,2.4,0,mDark);
    } else if (spec.category === 'bike') {
      proxyPart(spec.w*.67,.53,spec.l*.6,.62,0);
      for (const z of [-spec.l*.32,spec.l*.32]) proxyPart(spec.w*.36,.51,.46,.29,z,mDark);
    } else {
      proxyPart(spec.w*.96,spec.h*.54,spec.l*.96,spec.h*.34,0);
      proxyPart(spec.w*.8,spec.h*.38,spec.l*.55,spec.h*.75,-spec.l*.04,spec.armed ? mBody : mDark);
    }
    lodProxy.visible = false;
    root.add(lodProxy);

    const shadowMeshes = [];
    root.traverse((o) => { if (o.isMesh && o.castShadow) shadowMeshes.push(o); });

    return {
      root,
      bodyGroup,
      lodProxy,
      contactShadow,
      wheelPivots,
      shadowMeshes,
      wheels,
      wheelRadius,
      doorL,doors,
      frontSteerGroup,
      mainRotor,
      rotorBlur,
      tailRotor,
      propeller,
      afterburner,
      gearGroup,
      lightbarRed,
      lightbarBlue,
      turretGroup,
      brakeLights,
      headlights,
      realisticGroup: null,
      realState: null,
      realShadowMeshes: []
    };
  }

  function getRealisticKey(v) {
    const t = v.type;
    if (t === 'sedan') return (v.id % 3 === 0) ? 'suv' : 'sedan';
    if (t === 'taxi') return 'taxi';
    if (t === 'sports') return (v.id % 3 === 2) ? 'sedan_sports' : 'ferrari';
    if (t === 'police') return 'police';
    if (t === 'swat_van') return 'van';
    if (t === 'tank') return 'tank';
    if (t === 'military_jeep') return 'truck';
    if (t === 'dirt_bike' || t === 'attack_heli') return t;
    if (t === 'sport_bike') return 'motorcycle';
    if (t === 'heli') return 'helicopter';
    if (t === 'plane') return 'plane';
    if (t === 'jet') return 'jet';
    return null;
  }

  // Dense car meshes use a second index buffer at distance. Reuse the
  // authored positions, normals and UVs, collapsing sub-pixel triangles.
  const reducedGeometry=new WeakMap();
  function reducePart(source,cell) {
    const pos=source.attributes.position, index=source.index;
    if (!index || index.count<1800) return source;
    const cells=new Map(), ids=new Uint32Array(pos.count);
    for (let i=0;i<pos.count;i++) {
      const key=Math.round(pos.getX(i)/cell)*16777216+
        Math.round(pos.getY(i)/cell)*4096+Math.round(pos.getZ(i)/cell);
      let id=cells.get(key);
      if (id===undefined) cells.set(key,id=i);
      ids[i]=id;
    }
    const result=new index.array.constructor(index.count);
    let n=0;
    for (let i=0;i<index.count;i+=3) {
      const a=ids[index.array[i]], b=ids[index.array[i+1]], c=ids[index.array[i+2]];
      if (a===b || b===c || a===c) continue;
      result[n++]=a; result[n++]=b; result[n++]=c;
    }
    if (!n || n>index.count*0.9) return source;
    const g=new THREE.BufferGeometry();
    for (const name in source.attributes) g.setAttribute(name,source.attributes[name]);
    g.setIndex(new THREE.BufferAttribute(result.slice(0,n),1));
    g.userData.shared=true;
    g.boundingSphere=source.boundingSphere;
    g.boundingBox=source.boundingBox;
    return g;
  }

  function prepareCarDetail(group,parts) {
    group.updateWorldMatrix(true,true);
    return parts.map(mesh=>{
      const source=mesh.geometry;
      let variants=reducedGeometry.get(source);
      if (!variants) {
        const scale=Math.max(0.00001,mesh.matrixWorld.getMaxScaleOnAxis());
        variants=[source,reducePart(source,0.023/scale),reducePart(source,0.065/scale)];
        reducedGeometry.set(source,variants);
      }
      return {mesh,variants,interior:/^(interior|leather|steering|carpet|nuts|brake)/i.test(mesh.name)};
    });
  }

  function setCarDetail(v,dist2) {
    const md=v.meshData;
    if (!md.detailParts || v.destroyed) return;
    const level=v.boarding || v.driver==='player' || dist2<12*12 ? 0 : dist2<55*55 ? 1 : 2;
    if (level===md.detailLevel) return;
    md.detailLevel=level;
    for (const {mesh,variants,interior} of md.detailParts) {
      if (!mesh.userData.dented) mesh.geometry=variants[level];
      if (interior) mesh.visible=level===0;
    }
  }

  function syncRealisticVehicle(v) {
    if (!v || !v.meshData) return;
    const md = v.meshData;
    const wantReal = !!(GTA.Models && GTA.Models.isRealistic());
    const key = getRealisticKey(v);

    if (wantReal && key && GTA.Models.has(key) && !md.realisticGroup) {
      const spec = v.spec;
      // Keep saddles aligned with riders. Helicopter bounds include rotor span.
      const sizing = v.category === 'bike'
        ? { fitBox: { w: spec.w, h: spec.h, d: spec.l } }
        : v.category === 'heli'
        ? { fitBox: { w: spec.l*.92, h: spec.h*1.18, d: spec.l } }
        : v.category === 'plane' || v.category === 'jet'
        ? { targetL: spec.l * 1.12 }
        : { fitBox: { w: spec.w * 1.04, h: spec.h * 1.15, d: spec.l * 1.02 } };
      const inst = GTA.Models.createInstance(key, sizing);
      if (inst) {
        const grp = inst.group;
        const wheels = [];
        const shadowMeshes = [];
        let heliRotor = null;
        let heliTail = null;
        let tankTurret = null;
        let propDisc = null;
        let propBlur = null;
        let steeringWheel = null;

        grp.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            shadowMeshes.push(obj);

          }
          const n = obj.name || '';
          const nl = n.toLowerCase();
          if (nl.startsWith('wheel-front-')) {
            wheels.push({ node: obj, front: true, spinSign: 1 });
          } else if (nl.startsWith('wheel-back-')) {
            wheels.push({ node: obj, front: false, spinSign: 1 });
          } else if (nl === 'wheel_fl' || nl === 'wheel_fr') {
            wheels.push({ node: obj, front: true, spinSign: -1 });
          } else if (nl === 'wheel_rl' || nl === 'wheel_rr') {
            wheels.push({ node: obj, front: false, spinSign: -1 });
          } else if (nl === 'steering_wheel') {
            steeringWheel = obj;
          } else if (nl === 'aw101_propellar') {
            heliRotor = obj;
          } else if (nl === 'aw101_backrotor') {
            heliTail = obj;
          } else if (nl === 'tank_gun') {
            tankTurret = obj;
          } else if (nl === 'propdisc') {
            propDisc = obj;
          } else if (nl === 'propblur') {
            propBlur = obj;
          }
        });

        let mixer = null;
        let action = null;
        if (inst.animations && inst.animations.length > 0 && THREE.AnimationMixer) {
          mixer = new THREE.AnimationMixer(inst.inner);
          let clip = inst.animations[0];
          if (key === 'tank') {
            clip = inst.animations.find(c => c.name.includes('Forward')) || clip;
          }
          if (clip) {
            action = mixer.clipAction(clip);
            action.play();
            mixer.timeScale = 0;
          }
        }

        if (key==='ferrari') md.detailParts=prepareCarDetail(grp,shadowMeshes);
        md.root.add(grp);
        md.realisticGroup = grp;
        if (v.destroyed) GTA.Wrecks.scorch(v,grp);
        md.realShadowMeshes = shadowMeshes;
        md.realState = {
          key,
          wheels,
          steeringWheel,
          heliRotor,
          heliTail,
          tankTurret,
          propDisc,
          propBlur,
          mixer,
          action
        };
      }
    }

    const useReal = wantReal && !!md.realisticGroup && v.lodMode !== 'far';
    if (md.realisticGroup) md.realisticGroup.visible = useReal;
    if (md.bodyGroup) md.bodyGroup.visible = (v.lodMode !== 'far') && !useReal;
    for (const wp of md.wheelPivots) wp.visible = (v.lodMode !== 'far') && !useReal;
  }

  function L_frontGlassOffset(spec, isSport, isJeep) {
    return spec.l * (isSport ? 0.18 : (isJeep ? 0.16 : 0.20));
  }

  function spawn(type, x, z, yaw = 0, opts = {}) {
    const spec = SPECS[type] || SPECS.sedan;
    const color = opts.color ?? spec.colors[Math.floor(Math.random() * spec.colors.length)];
    const y = opts.y !== undefined ? opts.y : GTA.World.getTerrainHeight(x, z);
    const durability=Math.round(spec.hp*(type==="tank" ? 1.25 : 2.5));
    const meshData = buildVehicleMesh(type, color);
    meshData.root.position.set(x, y, z);
    meshData.root.rotation.y = yaw;
    scene.add(meshData.root);

    const v = {
      id: nextId++, color,
      boundRadius: Math.hypot(spec.w,spec.l)*0.5,
      simDebt:0,
      type,
      spec,
      category: spec.category,
      x, y, z,
      vx: 0, vy: 0, vz: 0,
      yaw,
      pitch: 0,
      roll: 0,
      steerAngle: 0,
      steerCommand: 0,
      wheelSpin: 0,
      rotorRPM: 0,
      gearDown: true,
      gear: 1,
      rpmNorm: 0.15,
      hp: durability,
      maxHp: durability,
      destroyed: false,
      sirenOn: false,
      headlightsOn: true,
      driver: null, riders:[], holds:[], doorAngles:[],
      npcDriver: null,
      doorOpenTimer: 0,
      tireSlip: 0,
      wheelieAngle: 0,
      throttleSmooth: 0,
      longAccel: 0,
      fireCooldown: 0,
      groundRiseTime: 0,
      groundUphillSpeed: 0,
      turretYaw: yaw,
      meshData
    };
    syncRealisticVehicle(v);
    list.push(v);
    return v;
  }

  function init(threeScene) {
    scene = threeScene;
    list.length = 0;

    // Downtown starter vehicles parked cleanly along the avenue curb near spawn (-2900, -400)
    spawn('sports', -2886.5, -408, 0);
    spawn('sedan', -2886.5, -392, 0);
    spawn('bicycle', -2895,-400,0);
    spawn('sport_bike', -2890, -400, 0);
    spawn('police', -2760, -474, -Math.PI * 0.5);
    spawn('heli', -3040, -320, 0);

    // Airport fleet
    spawn('plane', -4950, 5200, Math.PI * 0.5);
    spawn('plane', -4450, 5650, Math.PI * 0.5);
    spawn('jet', -5200, 5200, Math.PI * 0.5);
    spawn('heli', -4700, 4880, 0);
    spawn('sports', -4720, 4740, Math.PI * 0.5);

    // Mountain & Highway dirt bikes & jeeps
    spawn('dirt_bike', 1400, -2590, 1.3);
    spawn('military_jeep', 2600, -2190, 0.8);
    spawn('dirt_bike', 3500, 2595, -0.6);

    // Hidden Military Base fleet
    const mx = GTA.World.MILITARY_BASE.cx;
    const mz = GTA.World.MILITARY_BASE.cz;
    spawn('jet', mx - 180, mz + 20, Math.PI * 0.5);
    spawn('jet', mx + 120, mz + 20, Math.PI * 0.5);
    spawn('attack_heli', mx - 40, mz - 110, 0);
    spawn('attack_heli', mx + 60, mz - 110, Math.PI * 0.25);
    spawn('military_jeep', mx - 260, mz - 30, -Math.PI * 0.5);
    spawn('military_jeep', mx + 50, mz + 120, Math.PI);
    spawn('tank', mx - 40, mz - 70, -Math.PI * 0.5);
  }

  // Most imported cars have a single sealed body mesh. Cut each active door
  // opening during the door animation, without changing shared materials.
  function closeCabin(md) {
    if (!md.openCabin) return;
    const {originals,materials}=md.openCabin;
    for (const [mesh,mat] of originals) mesh.material=mat;
    for (const m of materials.values()) m.dispose();
    md.cabin.visible=false;
    md.openCabin=null;
  }

  function updateCabin(v,body) {
    const md=v.meshData;
    if (md.openCabin && md.openCabin.body!==body) closeCabin(md);
    if (!md.doors.some(d=>d.visible) || !body) { closeCabin(md); return; }
    // Sealed models have no interior surfaces behind their outer skin.
    // Build a recessed cabin only when this vehicle first opens.
    if (!md.cabin) {
      const cabin=md.cabin=new THREE.Group();
      md.root.add(cabin);
      function panel(w,h,d,x,y,z,tilt=0,mat=sharedVMat.dark) {
        const mesh=new THREE.Mesh(getBox(w,h,d),mat);
        mesh.position.set(x,y,z);
        mesh.rotation.x=tilt;
        cabin.add(mesh);
      }
      const width=v.spec.w;
      panel(width*.90,.08,2.55,0,.31,-.46);

      panel(width*.82,.9,.08,0,.77,seatCount(v)>2?-1.39:-.58);
      panel(width*0.86,0.25,0.34,0,0.81,0.68);
      for (const x of [-0.4,0.4]) {
        panel(0.52,0.13,0.5,x,0.46,0.02,0,sharedVMat.charred);
        panel(0.51,0.51,0.14,x,0.75,-0.24,-0.17,sharedVMat.charred);
        panel(0.28,0.17,0.13,x,1.07,-0.31);
      }
    }
    md.cabin.visible=true;
    if (!md.openCabin) {
      const originals=new Map(), materials=new Map();
      const worldToCar={value:new THREE.Matrix4()};
      const aperture={value:new THREE.Vector3(-v.spec.w*0.24,md.doorL.position.y-0.23,v.spec.h*0.91)};
      const openings={value:new THREE.Vector4()};
      function cutout(original) {
        if (materials.has(original)) return materials.get(original);
        const material=original.clone();
        material.onBeforeCompile=shader=>{
          shader.uniforms.worldToCar=worldToCar;
          shader.uniforms.aperture=aperture;
          shader.uniforms.openings=openings;
          shader.vertexShader='uniform mat4 worldToCar; varying vec3 carPoint;\n'+
            shader.vertexShader.replace('#include <project_vertex>',
              '#include <project_vertex>\n carPoint=(worldToCar*modelMatrix*vec4(transformed,1.)).xyz;');
          shader.fragmentShader='uniform vec4 openings; uniform vec3 aperture; varying vec3 carPoint;\n'+
            shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
              #include <clipping_planes_fragment>
              vec2 openSide=carPoint.x>0.?openings.xz:openings.yw;
              if(abs(carPoint.x)>-aperture.x && carPoint.y>aperture.y && carPoint.y<aperture.z &&
                 ((openSide.x>.5 && carPoint.z>-.46 && carPoint.z<.72-max(0.,carPoint.y-.8)*.46) ||
                  (openSide.y>.5 && carPoint.z> -1.28 && carPoint.z<-.32))) discard;
            `);
        };
        materials.set(original,material);
        return material;
      }
      body.traverse(o=>{
        if (!o.isMesh || !o.material) return;
        originals.set(o,o.material);
        o.material=Array.isArray(o.material)?o.material.map(cutout):cutout(o.material);
      });
      md.openCabin={body,materials,originals,worldToCar,openings};
    }
    md.doors.forEach((d,i)=>md.openCabin.openings.value.setComponent(i,+d.visible));
    md.root.updateWorldMatrix(true,false);
    md.openCabin.worldToCar.value.copy(md.root.matrixWorld).invert();
  }

  function remove(v) {
    const idx = list.indexOf(v);
    if (idx !== -1) list.splice(idx, 1);
    if (v.meshData && v.meshData.root) {
      closeCabin(v.meshData);
      GTA.Wrecks.dispose(v);
      v.meshData.root.traverse(o=>{ if (o.userData.dented || o.userData.burnedMesh) o.geometry.dispose(); });
      scene.remove(v.meshData.root);
    }
  }

  function applyVehicleDamage(v, amount, particles, replicated=false) {
    if (GTA.SharedWorld?.active && !replicated) return;
    if (v.destroyed) return;
    v.hp -= amount;
    if (v.hp <= 0) {
      v.hp = 0;
      setCarDetail(v,0);
      v.destroyed = true;
      v.sirenOn = false;
      GTA.Audio.playExplosion();
      if (particles) particles.spawnExplosion(v.x, v.y + 1.2, v.z, 1.4);
      v.vy += 1.8;
      closeCabin(v.meshData);
      GTA.Wrecks.ignite(v,scene);
    }
  }

  // Deform only the struck vehicle. Imported models share their original buffers.
  function dent(v, nx, nz, arm, dv) {
    if (v.destroyed || v.category!=='car' || dv<5 || (v.lodMode==='far' && !v.remoteInput)) return;
    const cos=Math.cos(v.yaw), sin=Math.sin(v.yaw);
    const x=nx*cos-nz*sin, z=nx*sin+nz*cos;
    const hits=v.dents ||= [];
    if (hits.length<12) hits.push([x,z,arm,dv]);
    applyDent(v,x,z,arm,dv);
  }

  function applyDent(v,x,z,arm,dv) {
    const md=v.meshData;
    const body=md.realisticGroup || md.bodyGroup;
    const edge=(Math.abs(x)*v.spec.w+Math.abs(z)*v.spec.l)/2;
    const crush=Math.min(0.52,(dv-4)*0.023);
    md.root.updateWorldMatrix(true,true);
    const inverse=md.root.matrixWorld.clone().invert();
    const point=new THREE.Vector3();
    body.traverse(obj=>{
      if (!obj.isMesh || obj.isSkinnedMesh || !obj.geometry.attributes.position) return;
      for (let p=obj;p && p!==body;p=p.parent) if (/wheel|tire|tyre/i.test(p.name)) return;
      const local=new THREE.Matrix4().multiplyMatrices(inverse,obj.matrixWorld);
      const back=local.clone().invert();
      let pos=obj.geometry.attributes.position, changed=false;
      for (let i=0;i<pos.count;i++) {
        point.fromBufferAttribute(pos,i).applyMatrix4(local);
        const depth=edge-point.x*x-point.z*z;
        const side=point.z*x-point.x*z-arm;
        const amount=crush*M.clamp(1-depth/1.15,0,1)*Math.max(0,1-side*side/2.56)
          *M.clamp(1.55-point.y/v.spec.h,0,1);
        if (amount<0.002) continue;
        if (!obj.userData.dented) {
          obj.geometry=obj.geometry.clone();
          obj.userData.dented=true;
          pos=obj.geometry.attributes.position;
        }
        point.x-=amount*x;
        point.z-=amount*z;
        point.y+=amount*0.22*Math.sin(side*7+depth*10);
        point.applyMatrix4(back);
        pos.setXYZ(i,point.x,point.y,point.z);
        changed=true;
      }
      if (changed) {
        pos.needsUpdate=true;
        obj.geometry.computeVertexNormals();
        obj.geometry.computeBoundingSphere();
      }
    });
  }

  const gravity=9.81;
  // Resolve the contact impulse in chassis axes before velocity is lost.
  function impactMotion(v,dv,ix,iz){
    const bike=v.category==='bike',tank=v.type==='tank';
    const speed=Math.hypot(v.vx,v.vz);
    const side=ix*Math.cos(v.yaw)-iz*Math.sin(v.yaw);
    const nose=ix*Math.sin(v.yaw)+iz*Math.cos(v.yaw);
    if(!v.ejectDelay && (bike?dv>=1.35:!tank&&v.category==='car'&&speed*MPH_SCALE>=120&&dv>=21)){
      const carryImpulse=speed<dv*.65?1:.12;
      const shot={num:(v.lastThrow?.num||0)+1,x:v.x,y:v.y+.96,z:v.z,
        vx:v.vx-ix*carryImpulse,vz:v.vz-iz*carryImpulse,
        vy:Math.min(9,(bike?2:2.8)+Math.max(speed,dv)*.045)};
      v.lastThrow=v.throwNow=shot;
      v.ejectDelay=1.5;
      if(!bike){
        v.windowBroken=true;
        v.windshieldBroken=true;
      }
      if(v.npcDriver){
        const n=GTA.NPCs.ejectDriver(v);
        if(n){
          Object.assign(n,shot,{tumbleTimer:1.65});
          GTA.Character.startImpactRagdoll(n.rig,Math.max(speed,dv),side<0?-1:1);
        }
      }
    }
    if(v.tipping)return;
    const load=tank ? 1.45 : bike ? .36 : 1;
    // Flat front/rear contacts compress the suspension. Only a dominant
    // lateral impulse can tip a four-wheeler over its outside wheels.
    const sideways=Math.abs(side)>Math.abs(nose);
    if(v.category==='car'&&!sideways)return;
    const threshold=load*(sideways?15:28);
    const tippingImpulse=v.category==='car'?Math.abs(side):dv;
    if(tippingImpulse<(bike?1.35:threshold))return;
    const omega=M.clamp(tippingImpulse/(load*(sideways?v.spec.w:v.spec.l)),3,10);
    v.tipping={roll:sideways||bike?Math.sign(side||1)*omega:0,
      pitch:sideways||bike?0:-Math.sign(nose||1)*omega,age:0};
    v.vy=Math.max(v.vy,Math.min(6.8,tippingImpulse*.16));
  }

  // Height of the rotated box above its original undercarriage pivot.
  function clearance(v){
    if(!v.tipping&&!v.replicaTipping&&Math.abs(v.roll)<1.3&&Math.abs(v.pitch)<1)
      return v.spec.h*.5*(1-Math.cos(v.pitch)*Math.cos(v.roll));
    const c=Math.cos(v.pitch),up=c*Math.cos(v.roll);
    return Math.max(0,-up*v.spec.h)+.5*(Math.abs(c*Math.sin(v.roll))*v.spec.w+
      Math.abs(Math.sin(v.pitch))*v.spec.l);
  }

  function restAngles(v) {
    const side=Math.cos(v.pitch)*Math.sin(v.roll);
    const up=Math.cos(v.pitch)*Math.cos(v.roll);
    const nose=Math.sin(v.pitch);
    if(Math.abs(side)>Math.abs(up)&&Math.abs(side)>Math.abs(nose)){
      return {pitch:0,roll:Math.sign(side)*Math.PI*.5};
    }
    // A chassis can rest on its roof or wheels. A ground vehicle's nose
    // and tail are too narrow to act as stable resting faces.
    return {pitch:0,roll:up<0?Math.PI:0};
  }

  function tumble(v,dt,input,particles){
    const t=v.tipping;
    t.age+=dt;
    const floor=GTA.World.getDriveHeight(v.x,v.z,v.y);
    const touching=v.y<=floor+.06&&v.vy<=0;
    const drag=Math.exp(-(touching?4.2:.12)*dt);
    v.vx*=drag;v.vz*=drag;
    v.x+=v.vx*dt;v.z+=v.vz*dt;
    v.vy-=gravity*dt;
    v.y+=v.vy*dt;
    const ground=GTA.World.getDriveHeight(v.x,v.z,v.y);
    if(v.y<=ground){
      v.y=ground;
      v.vy=v.vy< -3?Math.min(2,-v.vy*.12):0;
    }
    const speed=Math.hypot(v.vx,v.vz);
    const recover=touching&&speed<2&&t.age>2&&!!input.throttle&&!v.destroyed;
    if(!touching){t.rest=null;t.settled=false;}
    if(touching&&!t.rest&&Math.hypot(t.pitch,t.roll)<2.7)t.rest=restAngles(v);
    if(recover){
      t.rest={pitch:0,roll:0};
      t.settled=false;
    }
    for(const k of ['pitch','roll']){
      if(touching&&t.rest){
        const error=M.wrapAngle(t.rest[k]-v[k]);
        t[k]+=dt*error*(recover?35:22);
      }
      t[k]*=Math.exp(-dt*(touching?(t.rest?8:4.8):.24));
      v[k]=M.wrapAngle(v[k]+t[k]*dt);
    }
    if(touching&&t.rest&&speed<.25&&Math.abs(t.roll)+Math.abs(t.pitch)<.12&&
      Math.abs(M.wrapAngle(v.roll-t.rest.roll))+Math.abs(M.wrapAngle(v.pitch-t.rest.pitch))<.12){
      v.vx=v.vz=0;
      t.roll=t.pitch=0;
      v.roll=t.rest.roll;
      v.pitch=t.rest.pitch;
      t.settled=true;
      if(v.roll===0&&v.pitch===0)v.tipping=null;
    }
    for(const b of GTA.World.getBuildingsNear(v.x,v.z,v.spec.l+Math.hypot(v.vx,v.vz)*dt)){
      if(v.y<b.baseY+(b.collisionHeight??b.h)&&v.y+v.spec.h>b.baseY)collide(v,b,particles);
    }
  }

  // Continuous separating-axis test for two oriented footprints. A missing
  // second spec denotes a fixed building, with zero inverse mass.
  function collide(a, b, particles) {
    const fixed = !b.spec;
    const ax = Math.cos(a.yaw), az = -Math.sin(a.yaw);
    const bx = fixed ? 1 : Math.cos(b.yaw), bz = fixed ? 0 : -Math.sin(b.yaw);
    const aShape=a.tipping?vehicleFootprint(a,0):null;
    const bShape=!fixed&&b.tipping?vehicleFootprint(b,0):null;
    const aw = aShape?.halfW??a.spec.w/2, al = aShape?.halfL??a.spec.l/2;
    const bw = bShape?.halfW??(fixed ? b.w : b.spec.w)/2, bl = bShape?.halfL??(fixed ? b.d : b.spec.l)/2;
    const dx = b.x-a.x, dz = b.z-a.z;
    const sx = (fixed ? b.x : b.startX)-a.startX, sz = (fixed ? b.z : b.startZ)-a.startZ;
    const radius = (x,z,u,v,w,l) => Math.abs(x*u+z*v)*w + Math.abs(z*u-x*v)*l;
    let enter = 0, exit = 1, depth = Infinity, nx = 0, nz = 0;
    for (const [x,z] of [[ax,az],[-az,ax],[bx,bz],[-bz,bx]]) {
      const r = radius(x,z,ax,az,aw,al)+radius(x,z,bx,bz,bw,bl);
      const start = sx*x+sz*z, end = dx*x+dz*z;
      const speed = end-start;
      if (Math.abs(speed)<1e-7) {
        if (Math.abs(start)>=r) return;
      } else {
        const t0 = (-r-start)/speed, t1 = (r-start)/speed;
        const first = Math.min(t0,t1);
        exit = Math.min(exit,Math.max(t0,t1));
        if (first>enter) {
          enter=first;
          nx=-Math.sign(speed)*x;
          nz=-Math.sign(speed)*z;
          depth=r-dx*nx-dz*nz;
        }
        if (enter>exit) return;
      }
      if (!enter && r-Math.abs(end)<depth) {
        depth=r-Math.abs(end);
        nx=end<0?-x:x;
        nz=end<0?-z:z;
      }
    }
    if (depth<=0) return;
    const ia=1/a.spec.mass, ib=fixed?0:1/b.spec.mass;
    const move=(depth+0.001)/(ia+ib);
    a.x-=nx*move*ia; a.z-=nz*move*ia;
    if (!fixed) { b.x+=nx*move*ib; b.z+=nz*move*ib; }
    const vx=a.vx-(fixed?0:b.vx), vz=a.vz-(fixed?0:b.vz);
    const closing=vx*nx+vz*nz;
    if (closing<=0) return;

    // Midpoint of the contact patch along the tangent gives a lever arm
    // for glancing hits, while centered hits impart no yaw.
    const ta=radius(-nz,nx,ax,az,aw,al), tb=radius(-nz,nx,bx,bz,bw,bl);
    const offset=nx*(sz+(dz-sz)*enter)-nz*(sx+(dx-sx)*enter);
    const arm=(Math.max(-ta,offset-tb)+Math.min(ta,offset+tb))/2;
    const inertiaA=3*ia/(aw*aw+al*al), inertiaB=3*ib/(bw*bw+bl*bl);
    const restitution=0.05+0.17*Math.exp(-closing/12);
    const impulse=(1+restitution)*closing/(ia+ib+arm*arm*inertiaA+(arm-offset)**2*inertiaB);
    const friction=M.clamp((vz*nx-vx*nz)/(ia+ib),-0.32*impulse,0.32*impulse);
    const jx=nx*impulse-nz*friction, jz=nz*impulse+nx*friction;
    function kick(v, inv, angular, sign) {
      impactMotion(v,impulse*inv,sign*jx*inv,sign*jz*inv);
      v.vx-=sign*jx*inv;
      v.vz-=sign*jz*inv;
      const dv=impulse*inv;
      if(v.tipping?.settled&&dv>3){
        v.tipping.rest=null;
        v.tipping.settled=false;
        v.tipping.age=0;
        v.tipping.roll-=sign*(jx*Math.cos(v.yaw)-jz*Math.sin(v.yaw))*inv*.21;
      }
      v.impactStun=Math.max(v.impactStun||0,M.clamp((dv-5)*.017,0,.38));
      v.spin=M.clamp((v.spin||0)-sign*angular*impulse,-3.5,3.5);
      v.roll+=M.clamp(sign*(jx*Math.cos(v.yaw)-jz*Math.sin(v.yaw))*inv*0.009,-0.19,0.19);
      v.pitch-=M.clamp(sign*(jx*Math.sin(v.yaw)+jz*Math.cos(v.yaw))*inv*0.006,-0.13,0.13);
      if (dv>3) applyVehicleDamage(v,Math.min(110,0.063*(dv-3)**2),particles);
      dent(v,sign*nx,sign*nz,sign>0?arm:offset-arm,dv);
    }
    kick(a,ia,arm*inertiaA,1);
    if (!fixed) kick(b,ib,(arm-offset)*inertiaB,-1);
    if (fixed && a.driver==='player' && !a.boarding) GTA.Mods?.crash(b,closing);
    if (fixed && a.throwNow && closing>=21 && b.windows && b.windows.length) {
      const edge=radius(nx,nz,ax,az,aw,al);
      a.glassContact={x:a.x+nx*edge-nz*arm,z:a.z+nz*edge+nx*arm,speed:closing};
      a.throwNow.contact=a.glassContact;
    }
    if (closing>3) GTA.Audio.playCrash(Math.min(1,closing/28));
    if (closing>7 && particles && particles.spawnParticle) {
      const edge=radius(nx,nz,ax,az,aw,al);
      for (let i=0;i<Math.min(14,closing/2);i++) {
        particles.spawnParticle(a.x+nx*edge-nz*arm,a.y+0.65,a.z+nz*edge+nx*arm,
          Math.random()*8-4,Math.random()*5,Math.random()*8-4,0.25+Math.random()*0.35,
          i%4 ? 0x676563 : 0xffc067,0.05+Math.random()*0.09);
      }
    }
    // Only extreme impacts on small structures can bring one down.
    if (fixed && !b.collapsed && closing>32 && a.spec.mass*closing*closing > 4800*b.w*b.d*b.h) {
      GTA.World.collapseBuilding(b);
    }
  }

  function unlimitedDriveBoost(v, input) {
    const mod = GTA.Mods?.config('unlimited-speed');
    if (v.destroyed || !mod) return 0;
    const enabled = v.remoteInput ? input.unlimitedSpeed : v.driver === 'player' && mod.enabled;
    return enabled ? mod.acceleration : 0;
  }

  function smoothSteering(v, target, dt, turnRate) {
    const current = v.steerCommand;
    // A release recenters quickly, while a reversal still ramps in.
    const rate = target === 0 ? 13 : current * target < 0 ? turnRate * 1.45 : turnRate;
    const next = M.damp(current, target, rate, dt);
    v.steerCommand = target === 0 && Math.abs(next) < .001 ? 0 : next;
    return v.steerCommand;
  }

  function updateGroundVehicle(v, dt, input, particles, timeSec, nightFactor = 0) {
    const spec = v.spec;
    const fx = Math.sin(v.yaw);
    const fz = Math.cos(v.yaw);
    const rx = Math.cos(v.yaw);
    const rz = -Math.sin(v.yaw);

    const prevVForward = v.vx * fx + v.vz * fz;
    let vForward = prevVForward;
    let vLateral = v.vx * rx + v.vz * rz;

    const groundY = GTA.World.getDriveHeight(v.x, v.z, v.y);
    const onGround = v.y <= groundY + .08 && v.vy<=0;
    const elevInfo = GTA.World.getElevatedDeckInfo(v.x,v.z,v.y);
    const onElevated = !!(elevInfo && v.y >= elevInfo.y - 2.4 && v.y <= elevInfo.y + 1.4);
    const surf = GTA.World.getSurfaceType(v.x, v.z);

    if (surf === 'water' && v.y < 0.8) {
      v.vx *= 0.92;
      v.vz *= 0.92;
      v.hp = Math.max(0, v.hp - dt * 15);
    }

    const throttle = v.destroyed ? 0 : (input.throttle || 0);
    const steerIn = v.destroyed ? 0 : (input.steer || 0);
    const manual = v.driver === 'player' || !!v.remoteInput;
    const highwaySpeed = M.smoothstep(12, 48, Math.abs(vForward));
    const command = manual ? smoothSteering(v, steerIn, dt, M.lerp(8.6, 4.5, highwaySpeed)) : steerIn;
    const steering = manual ? command * (.55 + .45 * Math.abs(command)) : command;
    const handbrake = v.destroyed ? true : !!input.handbrake;
    const boost = unlimitedDriveBoost(v, input);
    const uncapped = boost > 0;
    const speedCap = uncapped ? Infinity : input.speedLimit ? Math.min(spec.maxSpeed, input.speedLimit) : spec.maxSpeed;

    // Progressive real-world throttle pedal & speed-sensitive Ackermann steering angle
    v.throttleSmooth = M.lerp(v.throttleSmooth, throttle, Math.min(1, dt * 8.5));
    const maxSteerLock = M.lerp(0.48, 0.055, M.clamp(Math.abs(vForward) / 105, 0, 1));
    if (manual) v.steerAngle = steering * maxSteerLock;
    else {
      v.steerCommand = 0;
      const steerRate = Math.abs(steerIn) > .05 ? 5.2 : 8.5;
      v.steerAngle = M.lerp(v.steerAngle, steerIn * maxSteerLock, Math.min(1, dt * steerRate));
    }

    if (onGround) {
      // Slope gravity along vehicle axis
      const norm = GTA.World.getTerrainNormal(v.x, v.z);
      const slopeAlongFwd = norm.x * fx + norm.z * fz;
      vForward += slopeAlongFwd * gravity * dt;

      // 6-Speed Automatic Transmission + Progressive Power Taper & Aerodynamic Drag (v^2)
      const absSpd = Math.abs(vForward);
      const gearSpan = spec.maxSpeed / 6;
      v.gear = M.clamp(Math.floor(absSpd / gearSpan) + 1, 1, 6);
      const gearLow = (v.gear - 1) * gearSpan * 0.82;
      v.rpmNorm = M.clamp((absSpd - gearLow) / (gearSpan * 1.15), 0.14, 1.0);
      const GEAR_TORQUE = [1.15, 1.0, 0.88, 0.78, 0.70, 0.62];
      const gearMult = GEAR_TORQUE[v.gear - 1];

      // Real rolling resistance + quadratic aero drag
      const aeroK = uncapped ? 0 : (spec.accel * 0.45) / (spec.maxSpeed * spec.maxSpeed);
      const dragForce = vForward * Math.abs(vForward) * aeroK + Math.sign(vForward) * 1.1;

      if (v.throttleSmooth > 0.02 && throttle >= 0) {
        if (vForward < speedCap) {
          const vRatio = M.clamp(Math.max(0, vForward) / speedCap, 0, 1);
          const powerTaper = Math.pow(1 - vRatio * 0.90, 0.82); // Smoothly slows down as reaching top speed!
          const rpmCurve = 0.78 + Math.sin(v.rpmNorm * Math.PI * 0.85) * 0.28;
          vForward += Math.max(0, v.throttleSmooth * spec.accel * (boost || 1) * gearMult * rpmCurve * powerTaper - dragForce * 0.45) * dt;
          if (vForward > speedCap) vForward = speedCap;
        } else {
          vForward = M.lerp(vForward, speedCap, Math.min(1, dt * 6));
        }
      } else if (throttle < -0.02) {
        if (vForward > 1.5) {
          vForward = Math.max(0, vForward - (spec.brake * Math.abs(throttle) + Math.abs(dragForce)) * dt);
        } else {
          vForward = Math.max(-24, vForward + throttle * spec.accel * 0.55 * dt);
        }
      } else {
        vForward -= (dragForce + vForward * 0.18) * dt;
      }

      if (handbrake) vForward *= Math.exp(-3.2 * dt);
      vForward = M.clamp(vForward, -24, uncapped ? Infinity : spec.maxSpeed);

      // Longitudinal acceleration for dynamic weight transfer
      v.longAccel = M.lerp(v.longAccel, (vForward - prevVForward) / Math.max(0.005, dt), Math.min(1, dt * 12));
      const weightToFront = M.clamp(-v.longAccel / 60, -0.35, 0.45);

      // Ackermann Bicycle-Model Yaw Rate capped by real lateral tire G-force (prevents twitchy spin-outs!)
      const wheelbase = spec.l * 0.68;
      const steerFactor = (spec.turnRate / 2.65);
      const frontBite = 1.0 + weightToFront * 0.3;
      const gripMod = surf === 'dirt' || surf === 'sand' ? 0.72 : (surf === 'grass' ? 0.78 : 1.0);
      const maxLatG = (v.category === 'bike' ? 62 : 50) * gripMod * (handbrake ? 1.25 : 1.0);
      const maxGripYaw = maxLatG / Math.max(18, Math.abs(vForward)) *
        (manual && !handbrake ? M.lerp(1, .76, highwaySpeed) : 1);
      if (manual && !handbrake) {
        // Give the full input range useful travel before reaching the tire limit.
        const gripLock = Math.atan(maxGripYaw * wheelbase / (Math.max(1, Math.abs(vForward)) * steerFactor * frontBite));
        v.steerAngle = steering * Math.min(maxSteerLock, gripLock);
      }
      const rawYawRate = (vForward * Math.tan(v.steerAngle) / wheelbase) * steerFactor;
      const clampedYawRate = M.clamp(rawYawRate * frontBite, -maxGripYaw, maxGripYaw);
      v.yaw += clampedYawRate * dt;
      const ackermannYaw = clampedYawRate;

      // Dynamic Rear Lateral Tire Grip + Trail Braking & Handbrake Drift + Counter-steer catch!
      let rearGrip = handbrake ? spec.driftGrip : spec.grip * (1.0 - weightToFront * 0.45);
      rearGrip *= gripMod;
      // Counter-steering into a slide stabilizes the tail smoothly like real drifting!
      const isCounterSteering = Math.abs(vLateral) > 4.0 && (steerIn * vLateral < 0);
      if (isCounterSteering && !handbrake) rearGrip *= 1.35;

      const slipMag = Math.abs(vLateral);
      v.tireSlip = M.clamp((slipMag - 4.5) / 14, 0, 1);
      vLateral *= Math.exp(-rearGrip * dt);

      const nfx = Math.sin(v.yaw);
      const nfz = Math.cos(v.yaw);
      const nrx = Math.cos(v.yaw);
      const nrz = -Math.sin(v.yaw);
      v.vx = nfx * vForward + nrx * vLateral;
      v.vz = nfz * vForward + nrz * vLateral;

      // Tire smoke & dirt dust particles
      if (particles && (v.tireSlip > 0.25 || (surf === 'dirt' && Math.abs(vForward) > 14))) {
        if (Math.random() < 0.6) {
          particles.spawnSmoke(
            v.x - nfx * 1.5, v.y + 0.2, v.z - nfz * 1.5,
            surf === 'dirt' ? 0x9c8260 : 0xe2e8f0, 0.55
          );
        }
      }

      // 4-Corner Wheel Terrain/Elevated Deck Sampling for smooth suspension pitch & roll (ignore 0.3m curb snaps)
      const hw = spec.w * 0.45;
      const hl = spec.l * 0.35;
      const sampleWheelH = (wx, wz) => onElevated
        ? GTA.World.getDriveHeight(wx, wz, v.y)
        : GTA.World.getBaseTerrainHeight(wx, wz);
      const hFL = sampleWheelH(v.x + nfx * hl - nrx * hw, v.z + nfz * hl - nrz * hw);
      const hFR = sampleWheelH(v.x + nfx * hl + nrx * hw, v.z + nfz * hl + nrz * hw);
      const hRL = sampleWheelH(v.x - nfx * hl - nrx * hw, v.z - nfz * hl - nrz * hw);
      const hRR = sampleWheelH(v.x - nfx * hl + nrx * hw, v.z - nfz * hl + nrz * hw);
      const targetPitch = M.clamp(Math.atan2((hFL + hFR) * 0.5 - (hRL + hRR) * 0.5, hl * 2),-.65,.65);
      const targetRoll = M.clamp(Math.atan2((hFR + hRR) * 0.5 - (hFL + hRL) * 0.5, hw * 2),-.55,.55);
      const attSmooth = 1 - Math.exp(-(gripMod<1?5.5:9) * dt);
      v.pitch = M.lerp(v.pitch, targetPitch, attSmooth);
      v.roll = M.lerp(v.roll, targetRoll, attSmooth);

      if (v.category === 'bike') {
        const leanRoll = -steering * M.clamp(Math.abs(vForward) / 30, 0, 1) * 0.58;
        v.roll = M.lerp(v.roll, leanRoll, attSmooth);
        const targetWheelie = (input.wheelie && vForward > 10) ? 0.45 : (input.leanForward ? -0.18 : 0);
        v.wheelieAngle = M.lerp(v.wheelieAngle, targetWheelie, 1 - Math.exp(-7 * dt));
      } else {
        // Smooth suspension body roll from lateral G-force & longitudinal squat/dive
        const latG = (ackermannYaw * vForward) / gravity;
        const bodyRoll = M.clamp(latG * 0.08, -0.13, 0.13);
        const bodyPitch = M.clamp(weightToFront * 0.13, -0.07, 0.08);
        const bodySmooth = 1 - Math.exp(-8.5 * dt);
        v.meshData.bodyGroup.rotation.z = M.lerp(v.meshData.bodyGroup.rotation.z, bodyRoll, bodySmooth);
        v.meshData.bodyGroup.rotation.x = M.lerp(v.meshData.bodyGroup.rotation.x, bodyPitch, bodySmooth);
      }
    } else {
      v.vy -= gravity * dt;
      v.pitch = M.lerp(v.pitch, M.clamp(v.vy * 0.025, -0.6, 0.6), dt * 2.5);
      v.tireSlip = 0;
    }

    const prevX = v.x;
    const prevZ = v.z;
    v.x += v.vx * dt;
    v.z += v.vz * dt;
    v.y += v.vy * dt;

    // Ground & Elevated Highway Deck snap + Jersey Guardrails!
    const prevBaseY = GTA.World.getBaseTerrainHeight(prevX, prevZ);
    const newGroundY = GTA.World.getDriveHeight(v.x, v.z, v.y);
    const newBaseY = GTA.World.getBaseTerrainHeight(v.x, v.z);
    const baseSlopeVy = (newBaseY - prevBaseY) / Math.max(0.001, dt);
    const speed=Math.hypot(v.vx,v.vz);
    // Suspension droop follows small depressions so the tires keep braking
    // and steering over rough ground. Larger drops still enter freefall.
    const droop=onGround && !v.destroyed ? Math.min(.8,.48+speed*dt*.16) : .08;
    const riseTime=v.groundRiseTime||0;
    const uphillSpeed=v.groundUphillSpeed||0;
    const crest=!onElevated && onGround && speed>26 && riseTime>.13 &&
      uphillSpeed>12 && baseSlopeVy<uphillSpeed-9;
    if (v.y <= newGroundY+droop) {
      if(v.vy< -14&&(Math.abs(v.roll)>.28||Math.abs(v.pitch)>.35)){
        const side=Math.sign(v.roll||1);
        impactMotion(v,-v.vy,side*Math.cos(v.yaw)*16,-side*Math.sin(v.yaw)*16);
      }
      if (v.vy < -14) {
        GTA.Audio.playCrash(Math.min(1, (-v.vy - 12) / 25));
        v.meshData.bodyGroup.position.y = -0.1;
      }
      v.y=newGroundY;
      // Require a sustained climb before takeoff so a single bump cannot launch the chassis.
      if (crest) {
        v.vy = Math.min(uphillSpeed * .55, 18);
      } else {
        if(!v.tipping)v.vy = 0;
      }
    }
    if(onGround&&!crest&&!onElevated&&baseSlopeVy>Math.max(12,speed*.27)){
      v.groundRiseTime=Math.min(.4,riseTime+dt);
      v.groundUphillSpeed=M.damp(uphillSpeed,baseSlopeVy,12,dt);
    }else{
      v.groundRiseTime=0;
      v.groundUphillSpeed=0;
    }
    v.meshData.bodyGroup.position.y = M.lerp(v.meshData.bodyGroup.position.y, 0, Math.min(1, dt * 12));

    // Keep vehicles inside elevated highway concrete guardrails unless soaring cleanly above barriers!
    const postElev = GTA.World.getElevatedDeckInfo(v.x,v.z,v.y);
    if (postElev && postElev.t > 0.05 && v.y >= postElev.y - 1.5 && v.y <= postElev.y + 1.05) {
      const margin = postElev.hw.halfW - spec.w * 0.52 - 0.35;
      if (!postElev.junction && Math.abs(postElev.perp)>margin) {
        const sign=Math.sign(postElev.perp);
        const nx=sign*postElev.nx,nz=sign*postElev.nz;
        const impact=v.vx*nx+v.vz*nz;
        if(impact>3){
          impactMotion(v,impact,impact*nx,impact*nz);
          GTA.Audio.playCrash(Math.min(1,impact/30));
          dent(v,nx,nz,0,impact);
          applyVehicleDamage(v,Math.min(85,0.055*(impact-3)**2),particles);
        }
        const push=Math.abs(postElev.perp)-margin;
        v.x-=nx*push;v.z-=nz*push;
        if(impact>0){v.vx-=1.09*impact*nx;v.vz-=1.09*impact*nz;}
      }
    }

    const lim = GTA.World.ISLAND_HALF + 300;
    v.x = M.clamp(v.x, -lim, lim);
    v.z = M.clamp(v.z, -lim, lim);

    const reach = spec.l + Math.hypot(v.x-prevX,v.z-prevZ);
    for (const b of GTA.World.getBuildingsNear(v.x,v.z,reach)) {
      if (v.y < b.baseY+(b.collisionHeight ?? (b.collapsed?2.2:b.h)) && v.y+spec.h>b.baseY) {
        collide(v,b,particles);
      }
    }

    // Accumulate wheel travel even while hidden, skip visual transforms.
    v.wheelSpin += (vForward / Math.max(0.2, v.meshData.wheelRadius)) * dt;
    v.braking=throttle < -0.1 || handbrake;
    if (!v.skipVisuals) groundVisuals(v,dt,input,timeSec,nightFactor);
  }

  function groundVisuals(v,dt,input,timeSec,nightFactor) {
    for (const w of v.meshData.wheels) {
      w.spin.rotation.x = v.wheelSpin;
      if (w.front) w.pivot.rotation.y = v.steerAngle;
    }
    if (v.meshData.frontSteerGroup) {
      v.meshData.frontSteerGroup.rotation.y = v.steerAngle;
    }
    if (v.category === 'bike') {
      v.meshData.bodyGroup.rotation.x = -v.wheelieAngle;
    }

    const braking = v.braking;
    const duskLights = !v.destroyed && v.headlightsOn && nightFactor > 0.04 && (!!v.driver || v.type === 'police');
    const targetBrakeMat = v.destroyed ? sharedVMat.charred : braking ? sharedVMat.brakeOn : (duskLights ? sharedVMat.tailRun : sharedVMat.brakeOff);
    for (const bl of v.meshData.brakeLights) {
      if (bl.material !== targetBrakeMat) bl.material = targetBrakeMat;
    }

    if ((v.type === 'police' || v.type === 'swat_van') && v.meshData.lightbarRed) {
      const flash = Math.floor(timeSec * 10) % 2 === 0;
      v.meshData.lightbarRed.visible = !v.destroyed && (!v.sirenOn || flash);
      v.meshData.lightbarBlue.visible = !v.destroyed && (!v.sirenOn || !flash);
    }

    if (v.type === 'tank' && v.meshData.turretGroup) {
      if (input.turretYaw !== undefined) {
        v.turretYaw = M.lerpAngle(v.turretYaw, input.turretYaw, Math.min(1, dt * 4.5));
      } else if (v.driver === 'player') {
        v.turretYaw = M.lerpAngle(v.turretYaw, v.yaw, Math.min(1, dt * 3));
      }
      v.meshData.turretGroup.rotation.y = v.turretYaw - v.yaw;
    }

    // Dusk/Night headlight beam planes (soft feathered blend at sunset/dusk/night)
    const showBeams = duskLights;
    for (const h of v.meshData.headlights) {
      if (h.geometry && h.geometry.type === 'PlaneGeometry') {
        h.visible = showBeams;
      }
    }
  }

  function updateHelicopter(v, dt, input, particles) {
    const hasPilot = !!v.driver && !v.destroyed;
    const boost = unlimitedDriveBoost(v, input);
    const collective = hasPilot ? (input.throttle || 0) : -0.4;
    const steerIn = hasPilot ? (input.steer || 0) : 0;
    const manual = v.driver === 'player' || !!v.remoteInput;
    const yawIn = manual ? smoothSteering(v, steerIn, dt, 6.4) : steerIn;
    if (!manual) v.steerCommand = 0;
    const pitchIn = hasPilot ? (input.pitch || 0) : 0;
    const rollIn = hasPilot ? (input.roll || 0) : 0;

    const targetRPM = hasPilot ? 1.0 : 0.0;
    v.rotorRPM = M.lerp(v.rotorRPM, targetRPM, dt * (hasPilot ? 1.4 : 0.45));
    v.rpmNorm = v.rotorRPM;

    const groundY = GTA.World.getTerrainHeight(v.x, v.z);
    const airborne = v.y > groundY + 0.25;

    // Realistic helicopter tilt: ArrowUp (pitchIn>0) tilts nose DOWN (-v.pitch) to fly forward!
    if (airborne || collective > 0.2) {
      v.yaw += yawIn * v.spec.turnRate * dt;
      v.pitch = M.lerp(v.pitch, -pitchIn * 0.48, Math.min(1, dt * 4.5));
      v.roll = M.damp(v.roll, rollIn * .52, manual ? (rollIn === 0 ? 7 : 6.4) : 4.5, dt);
    } else {
      v.pitch = M.lerp(v.pitch, 0, dt * 6);
      v.roll = M.lerp(v.roll, 0, dt * 6);
    }


    if (v.rotorRPM > 0.45 && !v.destroyed) {
      const liftThrust = gravity + collective * 16.0 * (boost || 1);
      v.vy += (liftThrust * Math.cos(v.pitch) * Math.cos(v.roll) - gravity) * dt;

      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const rx = Math.cos(v.yaw);
      const rz = -Math.sin(v.yaw);

      // Nose tilted down (v.pitch < 0) accelerates forward!
      const forwardAccel = -Math.sin(v.pitch) * 62.0;
      const strafeAccel = -Math.sin(v.roll) * 48.0;
      v.vx += (fx * forwardAccel + rx * strafeAccel) * (boost || 1) * dt;
      v.vz += (fz * forwardAccel + rz * strafeAccel) * (boost || 1) * dt;
    } else {
      v.vy -= gravity * dt;
    }

    if (!boost || (!pitchIn && !rollIn)) {
      v.vx *= Math.exp(-0.55 * dt);
      v.vz *= Math.exp(-0.55 * dt);
    }
    if(v.rotorRPM>.45&&!v.destroyed&&(!boost||!collective))v.vy*=Math.exp(-.75*dt);

    v.x += v.vx * dt;
    v.y += v.vy * dt;
    v.z += v.vz * dt;

    const newGroundY = GTA.World.getTerrainHeight(v.x, v.z);
    if (v.y <= newGroundY) {
      if (v.vy < -15) {
        impactMotion(v,-v.vy,Math.cos(v.yaw)*v.vy,-Math.sin(v.yaw)*v.vy);
        GTA.Audio.playCrash(1.0);
        applyVehicleDamage(v, (-v.vy - 12) * 8, particles);
      }
      v.y = newGroundY;
      v.vy = Math.max(0, v.vy);
      if (collective <= 0) {
        v.vx *= 0.88;
        v.vz *= 0.88;
      }
    }

    const col = GTA.World.resolveBuildingCollision(v.x, v.z, v.y, 3.0);
    if (col.hit) {
      v.x = col.x;
      v.z = col.z;
      const spd = Math.hypot(v.vx, v.vz);
      impactMotion(v,spd,v.vx,v.vz);
      if (spd > 12) applyVehicleDamage(v, spd * 1.8, particles);
      if (col.building && v.driver==="player") GTA.Mods?.crash(col.building,spd);
      if (spd > 24 && col.building && GTA.World.collapseBuilding) {
        if (GTA.World.collapseBuilding(col.building)) {
          GTA.Audio.playExplosion();
          if (particles) particles.spawnExplosion(v.x, v.y + 1.5, v.z, 2.0);
          if (v.driver === 'player' && GTA.HUD) GTA.HUD.showToast('BUILDING COLLAPSED!', 2.2);
        }
      }
      v.vx *= -0.3;
      v.vz *= -0.3;
    }

    if (v.meshData.mainRotor) v.meshData.mainRotor.rotation.y += v.rotorRPM * 34 * dt;
    if (v.meshData.rotorBlur) v.meshData.rotorBlur.visible = v.rotorRPM > 0.65;
    if (v.meshData.tailRotor) v.meshData.tailRotor.rotation.x += v.rotorRPM * 42 * dt;
  }

  function updatePlane(v, dt, input, particles) {
    const hasPilot = !!v.driver && !v.destroyed;
    const boost = unlimitedDriveBoost(v, input);
    const throttleIn = hasPilot ? (input.throttle || 0) : 0;
    const steerIn = hasPilot ? (input.steer || 0) : 0;
    const manual = v.driver === 'player' || !!v.remoteInput;
    const yawIn = manual ? smoothSteering(v, steerIn, dt, 6.4) : steerIn;
    if (!manual) v.steerCommand = 0;
    const pitchIn = hasPilot ? (input.pitch || 0) : 0;
    const rollIn = hasPilot ? (input.roll || 0) : 0;

    v.rotorRPM = M.lerp(v.rotorRPM, hasPilot ? (throttleIn > 0 ? 1 : 0.45) : 0, dt * 2.5);
    v.rpmNorm = v.rotorRPM;

    const fx = Math.sin(v.yaw) * Math.cos(v.pitch);
    const fy = Math.sin(v.pitch);
    const fz = Math.cos(v.yaw) * Math.cos(v.pitch);

    let forwardSpeed = v.vx * fx + v.vy * fy + v.vz * fz;
    const groundY = GTA.World.getTerrainHeight(v.x, v.z);
    const onGround = v.y <= groundY + 0.35 && v.vy>=-1;

    if (hasPilot) {
      if (throttleIn > 0) forwardSpeed += v.spec.accel * throttleIn * (boost || 1) * dt;
      else if (throttleIn < 0) forwardSpeed = Math.max(onGround ? -5 : 16, forwardSpeed + throttleIn * 28 * dt);
      else if (!onGround) forwardSpeed = Math.max(22, forwardSpeed - 2.2 * dt);
      forwardSpeed = M.clamp(forwardSpeed, -6, boost ? Infinity : v.spec.maxSpeed);
    } else {
      forwardSpeed *= Math.exp(-0.4 * dt);
    }

    if (onGround) {
      v.yaw += yawIn * 1.4 * dt * M.clamp(Math.abs(forwardSpeed) / 10, 0, 1);
      v.roll = M.lerp(v.roll, 0, dt * 8);
      if (forwardSpeed > v.spec.takeoffSpeed && pitchIn < -0.1) {
        v.pitch = M.clamp(v.pitch - pitchIn * 1.2 * dt, -0.6, 0.75);
      } else {
        v.pitch = M.lerp(v.pitch, 0, dt * 8);
      }
    } else {
      // rollIn > 0 (ArrowRight) banks right (+roll -> turns yaw right)
      v.roll = M.damp(v.roll, rollIn * 1.15, manual ? (rollIn === 0 ? 8 : 5) : 3.5, dt);
      v.yaw += (yawIn * 0.9 - Math.sin(v.roll) * 1.2) * dt;
      v.pitch = M.clamp(v.pitch - pitchIn * 1.35 * dt, -0.85, 0.85);
      if (!manual && Math.abs(rollIn) < 0.05) v.roll = M.lerp(v.roll, 0, dt * 1.2);
    }

    const nfx = Math.sin(v.yaw) * Math.cos(v.pitch);
    const nfy = Math.sin(v.pitch);
    const nfz = Math.cos(v.yaw) * Math.cos(v.pitch);

    const liftFactor = M.clamp(forwardSpeed / v.spec.takeoffSpeed, 0, 1.15);

    v.vx = nfx * forwardSpeed;
    v.vz = nfz * forwardSpeed;
    if (onGround && nfy <= 0.02) {
      v.vy = 0;
    } else {
      const lift=v.destroyed?0:Math.min(1,liftFactor**2);
      v.vy+=gravity*(lift*Math.cos(v.roll)-1)*dt;
      v.vy=M.lerp(v.vy,nfy*forwardSpeed,1-Math.exp(-dt*4*lift));
    }

    v.x += v.vx * dt;
    v.y += v.vy * dt;
    v.z += v.vz * dt;

    const newGroundY = GTA.World.getTerrainHeight(v.x, v.z);
    if (v.y <= newGroundY) {
      if (v.vy < -14 || Math.abs(v.roll) > 0.65) {
        GTA.Audio.playCrash(1.0);
        impactMotion(v,Math.max(17,-v.vy),Math.cos(v.yaw)*17,-Math.sin(v.yaw)*17);
        applyVehicleDamage(v, 95, particles);
      }
      v.y = newGroundY;
      v.vy = Math.max(0,v.vy);
    }

    const col = GTA.World.resolveBuildingCollision(v.x, v.z, v.y, 4.0);
    if (col.hit) {
      const planeSpd = Math.hypot(v.vx, v.vy, v.vz);
      v.x = col.x;
      v.z = col.z;
      impactMotion(v,planeSpd,v.vx,v.vz);
      applyVehicleDamage(v, 140, particles);
      if (col.building && v.driver==="player") GTA.Mods?.crash(col.building,planeSpd);
      if (planeSpd > 20 && col.building && GTA.World.collapseBuilding) {
        if (GTA.World.collapseBuilding(col.building)) {
          GTA.Audio.playExplosion();
          if (particles) particles.spawnExplosion(v.x, v.y + 1.5, v.z, 2.4);
          if (v.driver === 'player' && GTA.HUD) GTA.HUD.showToast('BUILDING CRASHED DOWN!', 2.5);
        }
      }
      v.vx *= -0.3;
      v.vz *= -0.3;
    }

    if (v.meshData.propeller) v.meshData.propeller.rotation.z += (6 + v.rotorRPM * 38) * dt;
    if (v.meshData.afterburner) {
      v.meshData.afterburner.visible = hasPilot && throttleIn > 0;
      if (v.meshData.afterburner.visible) v.meshData.afterburner.scale.y = 0.8 + Math.random() * 0.5;
    }
    if (v.meshData.gearGroup) v.meshData.gearGroup.visible = v.gearDown;
  }

  // Index the entire path since the previous update, including the body
  // radius. A fast crossing can overlap multiple cells in a single step.
  const grid=new Map(), cellPool=[], nearby=[];
  const cellSize=24;
  let queryId=0;
  function indexVehicles() {
    for (const bucket of grid.values()) {
      bucket.length=0;
      cellPool.push(bucket);
    }
    grid.clear();
    for (let i=0;i<list.length;i++) {
      const v=list[i];
      const radius=v.tipping||v.replicaTipping?Math.hypot(v.spec.w,v.spec.l,v.spec.h)*.5:v.boundRadius;
      v.minCellX=Math.floor((Math.min(v.startX,v.x)-radius)/cellSize);
      v.maxCellX=Math.floor((Math.max(v.startX,v.x)+radius)/cellSize);
      v.minCellZ=Math.floor((Math.min(v.startZ,v.z)-radius)/cellSize);
      v.maxCellZ=Math.floor((Math.max(v.startZ,v.z)+radius)/cellSize);
      v.gridIndex=i;
      for (let x=v.minCellX;x<=v.maxCellX;x++) for(let z=v.minCellZ;z<=v.maxCellZ;z++) {
        const key=x*65536+z;
        let bucket=grid.get(key);
        if (!bucket) grid.set(key,bucket=cellPool.pop() || []);
        bucket.push(v);
      }
    }
  }

  // Results are scratch storage, consumed immediately by the caller.
  function neighbors(x0,x1,z0,z1,after=-1) {
    nearby.length=0;
    queryId++;
    for (let x=x0;x<=x1;x++) for(let z=z0;z<=z1;z++) {
      const bucket=grid.get(x*65536+z);
      if (!bucket) continue;
      for (const v of bucket) {
        if (v.gridIndex<=after || v.queryId===queryId) continue;
        v.queryId=queryId;
        nearby.push(v);
      }
    }
    return nearby;
  }

  function nearbyVehicles(x,z,r) {
    return neighbors(Math.floor((x-r)/cellSize),Math.floor((x+r)/cellSize),
      Math.floor((z-r)/cellSize),Math.floor((z+r)/cellSize));
  }

  function personSweepCandidates(x,z,startX,startZ,radius) {
    return neighbors(
      Math.floor((Math.min(x,startX)-radius)/cellSize),Math.floor((Math.max(x,startX)+radius)/cellSize),
      Math.floor((Math.min(z,startZ)-radius)/cellSize),Math.floor((Math.max(z,startZ)+radius)/cellSize)
    );
  }

  function vehicleFootprint(v,radius) {
    const tipped=v.tipping||v.replicaTipping;
    const h=v.spec.h,w=v.spec.w,l=v.spec.l;
    if(!tipped)return {halfW:w*.5+radius,halfL:l*.5+radius,height:h};
    const cr=Math.abs(Math.cos(v.roll)),sr=Math.abs(Math.sin(v.roll));
    const cp=Math.abs(Math.cos(v.pitch)),sp=Math.abs(Math.sin(v.pitch));
    return {
      halfW:(w*cr+h*sr)*.5+radius,
      halfL:(l*cp+(h*cr+w*sr)*sp)*.5+radius,
      height:(h*cr+w*sr)*cp+l*sp
    };
  }

  function sweepFootprint(ax,az,bx,bz,c,s,halfW,halfL) {
    const x0=ax*c-az*s,z0=ax*s+az*c;
    const x1=bx*c-bz*s,z1=bx*s+bz*c;
    let enter=0,exit=1,nx=0,nz=0;
    const axes=[[x0,x1,halfW,c,-s],[z0,z1,halfL,s,c]];
    for(const [from,to,half,xx,zz] of axes){
      const delta=to-from;
      if(Math.abs(delta)<1e-6){
        if(Math.abs(from)>half)return null;
        continue;
      }
      const t1=(-half-from)/delta,t2=(half-from)/delta;
      const first=Math.min(t1,t2);
      exit=Math.min(exit,Math.max(t1,t2));
      if(first>enter){
        enter=first;
        nx=-Math.sign(delta)*xx;nz=-Math.sign(delta)*zz;
      }
    }
    if(enter>exit||enter>1)return null;
    if(nx===0&&nz===0){
      const sideDepth=halfW-Math.abs(x0),endDepth=halfL-Math.abs(z0);
      if(sideDepth<0||endDepth<0)return null;
      if(sideDepth<endDepth)return {enter,nx:x0<0?-c:c,nz:x0<0?s:-s,depth:sideDepth};
      return {enter,nx:z0<0?-s:s,nz:z0<0?-c:c,depth:endDepth};
    }
    return {enter,nx,nz,depth:0};
  }

  function resolvePersonCollision(person,startX,startZ,radius=.38) {
    let x=person.x,z=person.z;
    let fromX=startX,fromZ=startZ;
    const candidates=personSweepCandidates(x,z,startX,startZ,radius+.1);
    // Resolve the earliest surface, then slide the remaining step into any
    // adjacent vehicle. Overlaps can occur when a slow car drives into us.
    for(let pass=0;pass<3;pass++){
      let best=null;
      for(const v of candidates){
        const shape=vehicleFootprint(v,radius);
        if(person.y+1.2<=v.y||person.y>=v.y+shape.height)continue;
        const c=Math.cos(v.yaw),s=Math.sin(v.yaw);
        const contact=sweepFootprint(fromX-v.x,fromZ-v.z,x-v.x,z-v.z,c,s,shape.halfW,shape.halfL);
        if(!contact)continue;
        const outward=(x-fromX)*contact.nx+(z-fromZ)*contact.nz;
        if(contact.enter===0&&contact.depth<.001&&outward>=0)continue;
        if(!best||contact.enter<best.enter||(contact.enter===best.enter&&contact.depth>best.depth))best=contact;
      }
      if(!best)break;
      const {enter,nx,nz,depth}=best;
      const dx=x-fromX,dz=z-fromZ;
      fromX+=dx*enter+nx*(depth+.002);
      fromZ+=dz*enter+nz*(depth+.002);
      const inward=Math.min(0,dx*nx+dz*nz)*(1-enter);
      x=fromX+dx*(1-enter)-nx*inward;
      z=fromZ+dz*(1-enter)-nz*inward;
      const velocity=Math.min(0,(person.vx||0)*nx+(person.vz||0)*nz);
      if(velocity<0){
        person.vx-=nx*velocity;
        person.vz-=nz*velocity;
      }
    }
    person.x=x;person.z=z;
  }

  function personSupportHeight(person,previousY) {
    if(person.vy>0)return -Infinity;
    let top=-Infinity;
    for(const v of nearbyVehicles(person.x,person.z,.35)){
      if(v.category!=='car')continue;
      const shape=vehicleFootprint(v,0);
      const roof=v.y+shape.height;
      if(previousY<roof-.07||person.y>roof+.07)continue;
      const x=person.x-v.x,z=person.z-v.z,c=Math.cos(v.yaw),s=Math.sin(v.yaw);
      if(Math.abs(x*c-z*s)<=shape.halfW&&Math.abs(x*s+z*c)<=shape.halfL)top=Math.max(top,roof);
    }
    return top;
  }

  function findPersonImpact(person,startX,startZ,dt) {
    const {x,y,z}=person;
    let hit=null;
    const personVX=(x-startX)/Math.max(dt,.001);
    const personVZ=(z-startZ)/Math.max(dt,.001);
    const candidates=personSweepCandidates(x,z,startX,startZ,.4);
    for(const v of candidates){
      if(person.tumbleTimer>0&&person.impactVehicle===v)continue;
      if(Math.hypot(v.vx,v.vz)<3.5)continue;
      const c=Math.cos(v.yaw),s=Math.sin(v.yaw);
      const bx=x-v.x,bz=z-v.z;
      const shape=vehicleFootprint(v,.32);
      const contact=sweepFootprint(startX-v.startX,startZ-v.startZ,bx,bz,c,s,shape.halfW,shape.halfL);
      if(!contact||(hit&&contact.enter>=hit.time))continue;
      let {enter,nx,nz}=contact;
      const height=M.lerp(v.startY??v.y,v.y,enter);
      if(y+1.2<height||y>height+shape.height)continue;
      if(enter===0&&contact.depth>0){
        const speed=Math.hypot(v.vx,v.vz);
        nx=v.vx/speed;nz=v.vz/speed;
        if(bx*nx+bz*nz<0)continue;
      }
      const speed=(v.vx-personVX)*nx+(v.vz-personVZ)*nz;
      if(speed<3.5)continue;
      hit={vehicle:v,time:enter,speed,vx:personVX+nx*speed,vz:personVZ+nz*speed,
        vy:Math.min(9,1.1+speed*.105),side:nx*Math.cos(person.yaw||0)-nz*Math.sin(person.yaw||0)<0?-1:1};
    }
    return hit;
  }

  function applyPersonImpact(person,hit) {
    person.vx=hit.vx;person.vy=hit.vy;person.vz=hit.vz;
    person.grounded=false;
    person.parachuteOpen=false;
    person.tumbleTimer=M.clamp(.65+hit.speed*.025,.75,1.9);
    person.impactVehicle=hit.vehicle;
    GTA.Character.startImpactRagdoll(person.rig,hit.speed,hit.side);
    GTA.Audio.playCrash(M.clamp(hit.speed/30,.2,1));
  }

  function updateAll(frameDt, timeSec, playerInput, particles, weapons, nightFactor = 0, px, pz) {
    const settings=GTA.HUD?.getSettings?.();
    const lean=settings?.lightweight;
    const renderDist=settings?.renderDist ?? 6;
    const modelDistance=lean ? 115 : renderDist<=3 ? 250 : renderDist<=4 ? 300 : renderDist<=6 ? 470 : 620;
    const hasPos = px !== undefined && pz !== undefined;
    for (const v of list) {
      v.throwNow=v.pendingThrow||null;
      v.pendingThrow=null;
      v.ejectDelay=Math.max(0,(v.ejectDelay||0)-frameDt);
      v.glassContact=v.pendingContact||null;
      v.pendingContact=null;
      v.startX=v.replicaSweep?.x??v.x;
      v.startY=v.replicaSweep?.y??v.y;
      v.startZ=v.replicaSweep?.z??v.z;
      v.replicaSweep=null;
      v.impactStun=Math.max(0,(v.impactStun||0)-frameDt);
      const dx=v.x-px, dz=v.z-pz;
      const d2=hasPos ? dx*dx+dz*dz : 0;
      const focus=v.driver==='player' || v.boarding || !!v.remoteInput;
      const simple=lean && (v.category==='car'||v.category==='bike');
      const midDistance=simple ? 115 : modelDistance;
      const modelExitDistance=renderDist>=6&&v.lodMode==='mid' ? midDistance+42 : midDistance;
      const lodMode=focus || d2<=(simple?52*52:95*95)?'near':d2<=modelExitDistance*modelExitDistance?'mid':'far';
      const visible=focus || GTA.Visibility.inView(v.x,v.y+v.spec.h/2,v.z,v.boundRadius+3);
      const md=v.meshData;
      const lodChanged=v.lodMode!==lodMode;
      v.skipVisuals=!visible || lodMode==='far';
      v.lodMode=lodMode;
      if (v.fireCooldown>0) v.fireCooldown-=frameDt;
      if (v.wreck) GTA.Wrecks.update(v,frameDt);
      const ground=v.category==='car' || v.category==='bike';
      const parked=ground && !v.driver && !v.npcDriver && !v.destroyed &&
        Math.abs(v.vy)<0.01 && v.vx*v.vx+v.vz*v.vz<0.0001 && !v.spin;
      // Keep nearby contacts, aircraft, fast movers and interactive cars at
      // full rate. Stagger distant traffic and carry all elapsed time forward.
      const full=!!v.tipping || focus || !ground || d2<60*60 || v.vx*v.vx+v.vz*v.vz>55*55;
      const interval=full ? 0 : parked ? 0.24 : !visible ? 0.09 :
        lodMode==='far' ? 0.065 : lodMode==='mid' ? 0.032 : 0;
      v.simDebt+=frameDt;
      const stagger=interval*(v.id%11)/11;
      const due=interval===0 || lodChanged || v.simDebt>=interval ||
        (v.firstInterval && v.simDebt>=stagger) || !v.hasSimulated;
      if (GTA.SharedWorld?.active) {
        v.simDebt=0;
        if (md.gearGroup) md.gearGroup.visible=v.gearDown;
        if (ground && !v.skipVisuals) groundVisuals(v,frameDt,{},timeSec,nightFactor);
      } else if (due) {
        const dt=parked ? v.simDebt : Math.min(v.simDebt,0.14);
        v.simDebt=0;
        v.firstInterval=!v.hasSimulated;
        v.hasSimulated=true;
        GTA.Performance.counts.vehicles++;
        if (v.spin) {
          v.yaw+=v.spin*dt;
          v.spin*=Math.exp(-3.6*dt);
        }

        let input = {};
        if (v.boarding) {
          input={handbrake:true};
          const damping=Math.exp(-dt*8);
          v.vx*=damping; v.vz*=damping;
        } else if (v.driver === 'player' || v.remoteInput) {
          input = v.remoteInput || playerInput;
          if (v.spec.armed && !v.destroyed && (input.fire || input.handbrake) && v.fireCooldown <= 0) {
            v.fireCooldown = v.category === 'jet' ? 0.16 : (v.type === 'tank' ? 1.1 : 0.25);
            if (weapons) weapons.fireVehicleWeapon(v, 'player');
          }
        } else if (v.npcDriver && !v.destroyed) {
          input = v.npcDriver;
        } else if (v.npcPilot && !v.destroyed) {
          input = v.npcPilot;
        }

        if(v.impactStun>0&&!v.tipping&&(v.category==='car'||v.category==='bike')){
          const control=1-M.clamp(v.impactStun*2,0,.72);
          input={...input,throttle:(input.throttle||0)*control,steer:(input.steer||0)*control};
        }
        if(v.tipping)tumble(v,dt,input,particles);
        else if (v.category === 'car' || v.category === 'bike') updateGroundVehicle(v, dt, input, particles, timeSec, nightFactor);
        else if (v.category === 'heli') updateHelicopter(v, dt, input, particles);
        else updatePlane(v, dt, input, particles);

        if (!v.destroyed && v.hp < v.maxHp * 0.42 && particles && Math.random() < 0.35) {
          particles.spawnSmoke(v.x, v.y + 1.2, v.z, v.hp < v.maxHp * 0.2 ? 0xf97316 : 0x333333, 0.75);
        }

      }
      if (!visible && !focus && !lodChanged && !md.openCabin && !v.doorOpenTimer) {
        v.visualDebt=(v.visualDebt||0)+frameDt;
        continue;
      }
      const dt=frameDt+Math.min(0.1,v.visualDebt||0);
      v.visualDebt=0;
      const isFar = lodMode === 'far';
      const useReal = !isFar && !!(GTA.Models && GTA.Models.isRealistic() && md.realisticGroup);
      if (md.bodyGroup) md.bodyGroup.visible = !isFar && !useReal;
      if (md.realisticGroup) md.realisticGroup.visible = useReal;
      if (md.lodProxy) md.lodProxy.visible = isFar;
      if (md.contactShadow) md.contactShadow.visible = (lodMode === 'near');
      for (const wp of md.wheelPivots) wp.visible = !isFar && !useReal;
      const wantShadow = (lodMode === 'near');
      for (const sm of md.shadowMeshes) sm.castShadow = wantShadow;
      if (md.realShadowMeshes) {
        for (const sm of md.realShadowMeshes) sm.castShadow = wantShadow;
      }
      if (lodMode !== 'near') {
        for (const h of md.headlights) {
          if (h.geometry && h.geometry.type === 'PlaneGeometry') h.visible = false;
        }
      }

      if (useReal && md.realisticGroup) {
        setCarDetail(v,d2);
        if (md.bodyGroup) {
          md.realisticGroup.rotation.x = md.bodyGroup.rotation.x;
          md.realisticGroup.rotation.z = md.bodyGroup.rotation.z;
        }
        const rs = md.realState;
        if (rs) {
          for (const w of rs.wheels) {
            w.node.rotation.order = 'YXZ';
            w.node.rotation.x = v.wheelSpin * w.spinSign;
            if (w.front) w.node.rotation.y = v.steerAngle;
          }
          if (rs.steeringWheel) rs.steeringWheel.rotation.z = -v.steerAngle * 2.2;
          if (rs.mixer) {
            if (v.category === 'heli') {
              rs.mixer.timeScale = v.rotorRPM * 1.4;
              if (rs.mixer.timeScale > 0.01) rs.mixer.update(dt);
            } else if (v.type === 'tank') {
              const spd = Math.hypot(v.vx, v.vz);
              rs.mixer.timeScale = spd > 0.2 ? spd * 0.1 : 0;
              if (rs.mixer.timeScale > 0.01) rs.mixer.update(dt);
            }
          }
          if (rs.heliRotor && !rs.mixer) rs.heliRotor.rotation.y += v.rotorRPM * 33 * dt;
          if (rs.propDisc) rs.propDisc.rotation.z += (6 + v.rotorRPM * 38) * dt;
          if (rs.propBlur) rs.propBlur.visible = v.rotorRPM > 0.55;
        }
      }

      if (!isFar && md.doorL) {
        if (v.doorOpenTimer > 0) v.doorOpenTimer = Math.max(0, v.doorOpenTimer - dt);
        for(let i=0;i<md.doors.length;i++){
          const d=md.doors[i];
          const fraction=i?v.doorAngles[i]||0:v.boarding?v.doorFraction||0:v.reserved?v.remoteDoor||0:v.doorOpenTimer>0?1:0;
          const angle=M.lerp(Math.abs(d.rotation.y),1.14*fraction,Math.min(1,dt*14));
          d.visible=!v.destroyed && angle>.01;
          d.rotation.y=i%2?angle:-angle;
        }
        if (v.windowBroken) md.doorL.userData.windowPanel.visible=false;
      }

      if(v.windshieldBroken&&md.bodyGroup.userData.windshield)md.bodyGroup.userData.windshield.visible=false;
      md.root.position.set(v.x, v.y, v.z);
      md.root.rotation.order = 'YXZ';
      md.root.rotation.y = v.yaw;
      md.root.rotation.x = -v.pitch;
      md.root.rotation.z = v.roll;
    }

    indexVehicles();
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!GTA.SharedWorld?.active) for (const b of neighbors(a.minCellX,a.maxCellX,a.minCellZ,a.maxCellZ,i)) {
        GTA.Performance.counts.pairs++;
        const aHeight=a.tipping?vehicleFootprint(a,0).height:a.spec.h;
        const bHeight=b.tipping?vehicleFootprint(b,0).height:b.spec.h;
        if (a.y+aHeight<=b.y || b.y+bHeight<=a.y) continue;
        const range = a.spec.l+b.spec.l+Math.abs(a.x-a.startX)+Math.abs(a.z-a.startZ)
          +Math.abs(b.x-b.startX)+Math.abs(b.z-b.startZ);
        if (Math.abs(a.x-b.x)>range || Math.abs(a.z-b.z)>range) continue;
        collide(a,b,particles);
      }
      a.meshData.root.position.set(a.x,a.y+clearance(a),a.z);
      a.meshData.root.rotation.set(-a.pitch,a.yaw,a.roll,'YXZ');
      const md=a.meshData;
      if (md.doorL && (md.openCabin || md.doors.some(d=>d.visible))) {
        updateCabin(a,md.realisticGroup?.visible ? md.realisticGroup : md.bodyGroup.visible ? md.bodyGroup : null);
      }
    }
  }

  function findNearest(x, y, z, maxDist = 5.5) {
    let best = null;
    let bestD = maxDist;
    for (const v of list) {
      if (v.destroyed || freeSeat(v)<0) continue;
      if (Math.abs(v.y - y) > 4.5) continue;
      const d = M.dist2D(x, z, v.x, v.z);
      if (d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  const capacity={bicycle:1,heli:6,attack_heli:4,tank:4,swat_van:6,plane:4,jet:2,sports:2};
  function seatCount(v) {
    return capacity[v.type] || (v.category==='bike'?2:4);
  }
  function freeSeat(v) {
    if(!v.boarding&&!v.reserved&&!v.remoteInput&&v.driver!=='player'&&!String(v.driver).startsWith('remote:'))return 0;
    for(let i=1;i<seatCount(v);i++)if(!v.riders[i]&&!v.holds[i])return i;
    return -1;
  }
  const seatRotation=new THREE.Euler();
  function getSeatTransform(v,index=0) {
    const row=Math.floor(index/2), side=index%2?-1:1;
    const offset=new THREE.Vector3(side*.40,.14,-.91*row);
    if(v.category==='bike')offset.set(0,.42,-.6*index);
    else if(v.category==='jet')offset.set(0,.85,.9-index);
    else if(v.category==='heli'||v.category==='plane')offset.set(side*.44,.85,.9-.94*row);
    else if(v.type==='tank')offset.set(side*.64,.52,1.08-row*1.18);
    offset.applyEuler(seatRotation.set(-(v.pitch||0),v.yaw,v.roll||0,'YXZ'));
    offset.x+=v.x;offset.y+=v.y+clearance(v);offset.z+=v.z;
    return offset;
  }

  function refreshModelStyle() {
    for (const v of list) syncRealisticVehicle(v);
  }

  return {
    MPH_SCALE,
    SPECS,
    init,
    refreshModelStyle,
    spawn,
    remove,
    updateAll,
    findNearest,
    getSeatTransform,seatCount,freeSeat,
    applyVehicleDamage, applyDent,
    nearbyVehicles,
    findPersonImpact, applyPersonImpact, resolvePersonCollision, personSupportHeight,
    getList: () => list
  };
})();
