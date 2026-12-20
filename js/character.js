// Articulated 3D Humanoid Rig, Shared Geometry/Material Pool, Detailed Weapon Models & Animations

window.GTA = window.GTA || {};

GTA.Character = (function () {
  const M = GTA.Math;

  const SKIN_TONES = [0xf5cfa8, 0xe0ac82, 0xb8764b, 0x734429, 0xebbfa0];
  const SHIRT_COLORS = [0xdc2626, 0x2563eb, 0x059669, 0xd97706, 0xf1f5f9, 0x1e293b, 0x7c3aed, 0xdb2777, 0x475569];
  const PANTS_COLORS = [0x1e3a8a, 0x1f2937, 0x374151, 0x78350f, 0x0f172a];
  const HAIR_COLORS = [0x18181b, 0x3b2818, 0x714928, 0xb4823e, 0x9ca3af];

  // Shared geometry & material pools (cuts GPU buffers & draw state overhead by ~95%)
  const matCache = new Map();
  let GEOS = null;
  let sharedMat = null;

  function getLambert(color) {
    if (!matCache.has(color)) {
      matCache.set(color, new THREE.MeshLambertMaterial({ color }));
    }
    return matCache.get(color);
  }

  function ensureSharedResources() {
    if (GEOS) return;
    GEOS = {
      shadow: new THREE.CircleGeometry(0.42, 10),
      pelvis: new THREE.CylinderGeometry(0.18, 0.165, 0.17, 10),
      belt: new THREE.CylinderGeometry(0.19, 0.185, 0.055, 10),
      chest: new THREE.CylinderGeometry(0.225, 0.175, 0.52, 12),
      collar: new THREE.TorusGeometry(0.095, 0.022, 6, 12),
      neck: new THREE.CylinderGeometry(0.058, 0.072, 0.13, 8),
      vest: new THREE.BoxGeometry(0.47, 0.36, 0.31),
      badge: new THREE.BoxGeometry(0.05, 0.06, 0.025),
      tie: new THREE.BoxGeometry(0.045, 0.28, 0.025),
      chain: new THREE.TorusGeometry(0.088, 0.012, 6, 12),
      skull: new THREE.SphereGeometry(0.122, 12, 10),
      jaw: new THREE.SphereGeometry(0.092, 10, 8),
      ear: new THREE.SphereGeometry(0.026, 6, 5),
      shades: new THREE.BoxGeometry(0.20, 0.048, 0.045),
      eye: new THREE.SphereGeometry(0.017, 6, 5),
      brow: new THREE.BoxGeometry(0.042, 0.014, 0.02),
      nose: new THREE.ConeGeometry(0.022, 0.052, 5),
      helmet: new THREE.SphereGeometry(0.155, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      cap: new THREE.CylinderGeometry(0.125, 0.132, 0.10, 10),
      brim: new THREE.CylinderGeometry(0.14, 0.14, 0.018, 10, 1, false, -0.8, 1.6),
      hairTop: new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      afro: new THREE.SphereGeometry(0.158, 10, 8),
      backHair: new THREE.CylinderGeometry(0.115, 0.105, 0.15, 8, 1, false, Math.PI * 0.5, Math.PI),
      shoulderCap: new THREE.SphereGeometry(0.072, 8, 6),
      elbowJoint: new THREE.SphereGeometry(0.052, 7, 5),
      upperArm: new THREE.CylinderGeometry(0.064, 0.052, 0.26, 8),
      foreArm: new THREE.CylinderGeometry(0.050, 0.039, 0.25, 8),
      hand: new THREE.SphereGeometry(0.044, 7, 6),
      thigh: new THREE.CylinderGeometry(0.088, 0.068, 0.41, 10),
      kneeJoint: new THREE.SphereGeometry(0.066, 7, 5),
      shin: new THREE.CylinderGeometry(0.066, 0.048, 0.4, 10),
      shoe: new THREE.CylinderGeometry(0.055, 0.062, 0.21, 8),
      sole: new THREE.BoxGeometry(0.122, 0.026, 0.23),
      canopy: new THREE.SphereGeometry(2.6, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.48),
      strap: new THREE.CylinderGeometry(0.02, 0.02, 2.3, 4),
      muzzleFlash: new THREE.ConeGeometry(0.09, 0.26, 6),
      lodLegs: new THREE.BoxGeometry(0.32, 0.85, 0.22),
      lodTorso: new THREE.BoxGeometry(0.44, 0.56, 0.24),
      lodHead: new THREE.BoxGeometry(0.24, 0.26, 0.24)
    };

    sharedMat = {
      shadow: new THREE.MeshBasicMaterial({
        color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
      }),
      belt: getLambert(0x111111),
      shoe: getLambert(0x18181b),
      sole: getLambert(0xe2e8f0),
      eye: new THREE.MeshBasicMaterial({ color: 0x0f172a }),
      shades: getLambert(0x09090b),
      metal: getLambert(0x334155),
      gunDark: getLambert(0x1f2937),
      gold: getLambert(0xfacc15),
      vest: getLambert(0x2c3624),
      swatVest: getLambert(0x0f172a),
      wood: getLambert(0x92400e),
      batTape: getLambert(0x18181b),
      olive: getLambert(0x3f4e32),
      warhead: getLambert(0x7f1d1d),
      canopy: new THREE.MeshLambertMaterial({ color: 0xf97316, side: THREE.DoubleSide }),
      strap: new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }),
      flash: new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
    };
  }

  function buildWeaponMeshes(weaponMount) {
    // 1. 9mm Pistol with reciprocating slide & muzzle flash
    const pistolGrp = new THREE.Group();
    const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.062), sharedMat.belt);
    pGrip.rotation.x = 0.24;
    pGrip.position.set(0, -0.02, 0.02);
    const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.036, 0.22), sharedMat.gunDark);
    pFrame.position.set(0, 0.035, 0.08);
    const pGuard = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.06), sharedMat.gunDark);
    pGuard.position.set(0, 0.005, 0.075);
    const pistolSlide = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.042, 0.23), sharedMat.metal);
    pistolSlide.position.set(0, 0.068, 0.078);
    const pFlash = new THREE.Mesh(GEOS.muzzleFlash, sharedMat.flash);
    pFlash.rotation.x = Math.PI / 2;
    pFlash.position.set(0, 0.065, 0.26);
    pFlash.visible = false;
    const pMuzzle = new THREE.Object3D();
    pMuzzle.position.set(0, 0.065, 0.22);
    pistolGrp.add(pGrip, pFrame, pGuard, pistolSlide, pFlash, pMuzzle);
    pistolGrp.visible = false;
    weaponMount.add(pistolGrp);

    // 2. Micro SMG (Receiver, folding stock, vertical foregrip, extended mag, suppressor barrel)
    const smgGrp = new THREE.Group();
    const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.095, 0.28), sharedMat.belt);
    sBody.position.set(0, 0.04, 0.1);
    const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.055), sharedMat.gunDark);
    sGrip.position.set(0, -0.04, 0.04);
    sGrip.rotation.x = 0.2;
    const sFore = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.1, 0.045), sharedMat.gunDark);
    sFore.position.set(0, -0.035, 0.2);
    const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.19, 0.048), sharedMat.metal);
    sMag.position.set(0, -0.09, 0.12);
    sMag.rotation.x = 0.12;
    const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 6), sharedMat.metal);
    sBarrel.rotation.x = Math.PI / 2;
    sBarrel.position.set(0, 0.052, 0.31);
    const sFlash = new THREE.Mesh(GEOS.muzzleFlash, sharedMat.flash);
    sFlash.rotation.x = Math.PI / 2;
    sFlash.scale.set(1.2, 1.4, 1.2);
    sFlash.position.set(0, 0.052, 0.44);
    sFlash.visible = false;
    const sMuzzle = new THREE.Object3D();
    sMuzzle.position.set(0, 0.052, 0.41);
    smgGrp.add(sBody, sGrip, sFore, sMag, sBarrel, sFlash, sMuzzle);
    smgGrp.visible = false;
    weaponMount.add(smgGrp);

    // 3. Carbine Rifle (Stock, receiver, holographic optic, handguard, curved mag, long barrel)
    const rifleGrp = new THREE.Group();
    const rStock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.24), sharedMat.belt);
    rStock.position.set(0, 0.025, -0.06);
    const rRec = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.1, 0.32), sharedMat.gunDark);
    rRec.position.set(0, 0.045, 0.18);
    const rRail = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.07, 0.26), sharedMat.metal);
    rRail.position.set(0, 0.052, 0.44);
    const rOptic = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.09), sharedMat.belt);
    rOptic.position.set(0, 0.118, 0.19);
    const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.17, 0.062), sharedMat.metal);
    rMag.position.set(0, -0.065, 0.25);
    rMag.rotation.x = 0.24;
    const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 6), sharedMat.metal);
    rBarrel.rotation.x = Math.PI / 2;
    rBarrel.position.set(0, 0.055, 0.66);
    const rFlash = new THREE.Mesh(GEOS.muzzleFlash, sharedMat.flash);
    rFlash.rotation.x = Math.PI / 2;
    rFlash.scale.set(1.3, 1.6, 1.3);
    rFlash.position.set(0, 0.055, 0.82);
    rFlash.visible = false;
    const rMuzzle = new THREE.Object3D();
    rMuzzle.position.set(0, 0.055, 0.79);
    rifleGrp.add(rStock, rRec, rRail, rOptic, rMag, rBarrel, rFlash, rMuzzle);
    rifleGrp.visible = false;
    weaponMount.add(rifleGrp);

    // 4. RPG-7 Launcher (Tube, wooden heat shield, optical sight, rear venturi cone, removable warhead)
    const rpgGrp = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.92, 8), sharedMat.olive);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.09, 0.08);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.34, 8), sharedMat.wood);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(0, 0.09, 0.02);
    const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.2, 8), sharedMat.metal);
    venturi.rotation.x = Math.PI / 2;
    venturi.position.set(0, 0.09, -0.45);
    const rpgGrip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.06), sharedMat.belt);
    rpgGrip.position.set(0, -0.01, 0.14);
    const rpgWarhead = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.28, 8), sharedMat.warhead);
    rpgWarhead.rotation.x = Math.PI / 2;
    rpgWarhead.position.set(0, 0.09, 0.66);
    const rpgMuzzle = new THREE.Object3D();
    rpgMuzzle.position.set(0, 0.09, 0.68);
    rpgGrp.add(tube, shield, venturi, rpgGrip, rpgWarhead, rpgMuzzle);
    rpgGrp.visible = false;
    weaponMount.add(rpgGrp);

    // 5. Baseball Bat (Knob + taped handle + tapered hardwood barrel along +Y in weaponMount)
    const batGrp = new THREE.Group();
    const bGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.24, 8), sharedMat.batTape);
    bGrip.position.set(0, 0.06, 0);
    const bBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.022, 0.56, 8), sharedMat.wood);
    bBarrel.position.set(0, 0.44, 0);
    batGrp.add(bGrip, bBarrel);
    batGrp.position.set(0, 0, 0.02);
    batGrp.visible = false;
    weaponMount.add(batGrp);

    return {
      pistolGrp, pistolSlide, pFlash, pMuzzle,
      smgGrp, sFlash, sMuzzle,
      rifleGrp, rFlash, rMuzzle,
      rpgGrp, rpgWarhead, rpgMuzzle,
      batGrp
    };
  }

  function createHumanoid(opts = {}) {
    ensureSharedResources();
    const role = opts.role || 'civ';
    const rng = opts.rng || Math.random;
    const CIV_MODELS = ['man_casual', 'man_suit', 'woman_casual', 'woman_suit'];
    const realisticKey = role === 'player' ? 'man_casual'
      : (role === 'military' ? 'soldier'
      : ((role === 'swat' || role === 'cop') ? 'man_swat'
      : (role === 'clerk' ? (rng() < 0.5 ? 'man_suit' : 'woman_suit')
      : CIV_MODELS[Math.floor(rng() * CIV_MODELS.length)])));

    const skinColor = opts.skinColor || SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)];
    let shirtColor = opts.shirtColor || SHIRT_COLORS[Math.floor(rng() * SHIRT_COLORS.length)];
    let pantsColor = opts.pantsColor || PANTS_COLORS[Math.floor(rng() * PANTS_COLORS.length)];
    const hairColor = HAIR_COLORS[Math.floor(rng() * HAIR_COLORS.length)];
    let hatColor = null;

    if (role === 'player') {
      shirtColor = 0xf8fafc;
      pantsColor = 0x1d4ed8;
    } else if (role === 'cop') {
      shirtColor = 0x1e3a5f;
      pantsColor = 0x0f172a;
      hatColor = 0x172554;
    } else if (role === 'military') {
      shirtColor = 0x4a5d3b;
      pantsColor = 0x3a472d;
      hatColor = 0x364228;
    } else if (role === 'swat') {
      shirtColor = 0x111827;
      pantsColor = 0x090d16;
      hatColor = 0x111827;
    }

    const mSkin = getLambert(skinColor);
    const mShirt = getLambert(shirtColor);
    const mPants = getLambert(pantsColor);
    const mHair = getLambert(hairColor);
    const castShadow = true;

    const root = new THREE.Group();

    const shadowDisc = new THREE.Mesh(GEOS.shadow, sharedMat.shadow);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.048;
    root.add(shadowDisc);

    const pelvis = new THREE.Group();
    pelvis.position.y = 0.92;
    root.add(pelvis);

    const pelvisMesh = new THREE.Mesh(GEOS.pelvis, mPants);
    pelvisMesh.scale.set(1.06, 1, 0.68);
    pelvisMesh.castShadow = castShadow;
    pelvis.add(pelvisMesh);

    const beltMesh = new THREE.Mesh(GEOS.belt, sharedMat.belt);
    beltMesh.scale.set(1.06, 1, 0.68);
    beltMesh.position.y = 0.065;
    pelvis.add(beltMesh);

    const torso = new THREE.Group();
    torso.position.y = 0.09;
    torso.rotation.order = 'YXZ';
    pelvis.add(torso);

    const chestMesh = new THREE.Mesh(GEOS.chest, mShirt);
    chestMesh.scale.set(1.05, 1, 0.64);
    chestMesh.position.y = 0.27;
    chestMesh.castShadow = castShadow;
    torso.add(chestMesh);

    const collar = new THREE.Mesh(GEOS.collar, mShirt);
    collar.rotation.x = Math.PI * 0.48;
    collar.position.y = 0.52;
    torso.add(collar);

    const neck = new THREE.Mesh(GEOS.neck, mSkin);
    neck.position.y = 0.56;
    torso.add(neck);

    if (role === 'military' || role === 'swat') {
      const vest = new THREE.Mesh(GEOS.vest, role === 'swat' ? sharedMat.swatVest : sharedMat.vest);
      vest.position.y = 0.32;
      torso.add(vest);
    } else if (role === 'cop') {
      const badge = new THREE.Mesh(GEOS.badge, sharedMat.gold);
      badge.position.set(0.11, 0.38, 0.168);
      const tie = new THREE.Mesh(GEOS.tie, sharedMat.belt);
      tie.position.set(0, 0.34, 0.162);
      torso.add(badge, tie);
    } else if (role === 'player') {
      const chain = new THREE.Mesh(GEOS.chain, sharedMat.gold);
      chain.rotation.x = Math.PI * 0.42;
      chain.position.set(0, 0.5, 0.085);
      torso.add(chain);
    }

    const head = new THREE.Group();
    head.position.y = 0.61;
    torso.add(head);

    const skull = new THREE.Mesh(GEOS.skull, mSkin);
    skull.scale.set(0.92, 1.12, 0.98);
    skull.position.y = 0.14;
    skull.castShadow = castShadow;
    head.add(skull);

    const jaw = new THREE.Mesh(GEOS.jaw, mSkin);
    jaw.scale.set(0.86, 0.92, 0.92);
    jaw.position.set(0, 0.075, 0.024);
    head.add(jaw);

    for (const ex of [-1, 1]) {
      const ear = new THREE.Mesh(GEOS.ear, mSkin);
      ear.scale.set(0.65, 1.25, 0.85);
      ear.position.set(ex * 0.112, 0.135, -0.005);
      head.add(ear);
    }

    const hasShades = role === 'player' || role === 'swat' || (role === 'civ' && rng() < 0.28);
    if (hasShades) {
      const shades = new THREE.Mesh(GEOS.shades, sharedMat.shades);
      shades.position.set(0, 0.165, 0.118);
      head.add(shades);
    } else {
      for (const ex of [-0.044, 0.044]) {
        const eye = new THREE.Mesh(GEOS.eye, sharedMat.eye);
        eye.position.set(ex, 0.165, 0.108);
        const brow = new THREE.Mesh(GEOS.brow, mHair);
        brow.position.set(ex, 0.19, 0.11);
        head.add(eye, brow);
      }
    }
    const nose = new THREE.Mesh(GEOS.nose, mSkin);
    nose.rotation.x = 0.35;
    nose.position.set(0, 0.13, 0.12);
    head.add(nose);

    if (hatColor !== null) {
      const hatMat = getLambert(hatColor);
      if (role === 'military' || role === 'swat') {
        const helmet = new THREE.Mesh(GEOS.helmet, hatMat);
        helmet.position.set(0, 0.175, 0);
        head.add(helmet);
      } else {
        const cap = new THREE.Mesh(GEOS.cap, hatMat);
        cap.position.y = 0.245;
        const brim = new THREE.Mesh(GEOS.brim, sharedMat.belt);
        brim.position.set(0, 0.205, 0.04);
        head.add(cap, brim);
      }
    } else {
      const style = Math.floor(rng() * 3);
      if (style === 0) {
        const hairTop = new THREE.Mesh(GEOS.hairTop, mHair);
        hairTop.scale.set(0.95, 1.0, 1.02);
        hairTop.position.set(0, 0.165, -0.005);
        head.add(hairTop);
      } else if (style === 1) {
        const afro = new THREE.Mesh(GEOS.afro, mHair);
        afro.position.set(0, 0.21, -0.02);
        head.add(afro);
      } else {
        const hairTop = new THREE.Mesh(GEOS.hairTop, mHair);
        hairTop.scale.set(0.95, 1.0, 1.02);
        hairTop.position.set(0, 0.165, -0.005);
        const backHair = new THREE.Mesh(GEOS.backHair, mHair);
        backHair.position.set(0, 0.145, -0.01);
        head.add(hairTop, backHair);
      }
    }

    function makeArm(side) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.27, 0.48, 0);
      shoulder.rotation.order = 'YXZ';
      torso.add(shoulder);

      const cap = new THREE.Mesh(GEOS.shoulderCap, mShirt);
      shoulder.add(cap);

      const upper = new THREE.Mesh(GEOS.upperArm, mShirt);
      upper.position.y = -0.14;
      upper.castShadow = castShadow;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.y = -0.27;
      shoulder.add(elbow);

      const fore = new THREE.Mesh(GEOS.foreArm, mSkin);
      fore.position.y = -0.125;
      fore.castShadow = castShadow;
      elbow.add(fore);

      const hand = new THREE.Mesh(GEOS.hand, mSkin);
      hand.position.y = -0.26;
      elbow.add(hand);

      return { shoulder, elbow };
    }
    const armL = makeArm(-1);
    const armR = makeArm(1);

    const weaponMount = new THREE.Group();
    weaponMount.position.set(0, -0.27, 0.01);
    // Rotate +90deg around X so +Z barrel aligns with arm -Y; ZYX allows Z counter-yaw before X pitch!
    weaponMount.rotation.set(Math.PI * 0.5, 0, 0, 'ZYX');
    armR.elbow.add(weaponMount);
    const weapons = buildWeaponMeshes(weaponMount);

    function makeLeg(side) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.105, -0.05, 0);
      pelvis.add(hip);

      const thigh = new THREE.Mesh(GEOS.thigh, mPants);
      thigh.position.y = -0.2;
      thigh.castShadow = castShadow;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.41;
      hip.add(knee);

      const shin = new THREE.Mesh(GEOS.shin, mPants);
      shin.position.y = -0.2;
      shin.castShadow = castShadow;
      knee.add(shin);

      const shoe = new THREE.Mesh(GEOS.shoe, sharedMat.shoe);
      shoe.position.set(0, -0.4, 0.04);
      const sole = new THREE.Mesh(GEOS.sole, sharedMat.sole);
      sole.position.set(0, -0.44, 0.04);
      const ankle = new THREE.Group();
      ankle.position.y = -0.4;
      shoe.position.y = 0;
      sole.position.y = -0.04;
      ankle.add(shoe,sole);
      knee.add(ankle);
      return { hip, knee, ankle };
    }
    const legL = makeLeg(-1);
    const legR = makeLeg(1);

    const parachute = new THREE.Group();
    parachute.position.y = 2.6;
    parachute.visible = false;
    const canopy = new THREE.Mesh(GEOS.canopy, sharedMat.canopy);
    canopy.scale.set(1.25, 0.65, 0.9);
    parachute.add(canopy);
    for (const sx of [-0.9, 0.9]) {
      const strap = new THREE.Mesh(GEOS.strap, sharedMat.strap);
      strap.position.set(sx * 0.45, -1.1, 0);
      strap.rotation.z = sx * 0.35;
      parachute.add(strap);
    }
    torso.add(parachute);

    const lodGroup = new THREE.Group();
    const lodLegs = new THREE.Mesh(GEOS.lodLegs, mPants);
    lodLegs.position.y = 0.43;
    const lodTorso = new THREE.Mesh(GEOS.lodTorso, mShirt);
    lodTorso.position.y = 1.14;
    const lodHead = new THREE.Mesh(GEOS.lodHead, mSkin);
    lodHead.position.y = 1.56;
    lodGroup.add(lodLegs, lodTorso, lodHead);
    lodGroup.visible = false;
    root.add(lodGroup);

    const rig = {
      root,
      role,
      realisticKey,
      realisticGroup: null,
      realisticMixer: null,
      realisticActions: null,
      realisticActiveAction: null,
      realisticBones: null,
      realisticWeaponMount: null,
      realisticWeapons: null,
      realisticUseReal: false,
      shadowDisc,
      lodGroup,
      pelvis,
      torso,
      head,
      armL,
      armR,
      legL,
      legR,
      weaponMount,
      weapons,
      parachute,
      animTime: rng() * 10,
      state: 'idle',
      attackTimer: 0,
      attackCombo: 0,
      tumbleTimer: 0,
      recoil: 0,
      flashTimer: 0,
      equipTimer: 0,
      rpgReloadTimer: 0,
      lastWeapon: 'fists'
    };
    if (!opts.deferModel) syncRealisticModel(rig);
    return rig;
  }



  function syncRealisticModel(rig) {
    if (!rig || !GTA.Models) return false;
    const wantReal = GTA.Models.isRealistic() && GTA.Models.has(rig.realisticKey);
    if (wantReal && !rig.realisticGroup) {
      const inst = GTA.Models.createInstance(rig.realisticKey, { targetH: 1.80 });
      if (inst) {
        const g = inst.group;
        g.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        rig.realisticGroup = g;
        rig.root.add(g);

        rig.realisticBones = GTA.Models.setupBoneRig(g);
        const bones = rig.realisticBones;
        if (bones.UpperLegL && bones.LowerLegL && bones.FootL) {
          // Measure once in model space, before any pose or vehicle scaling.
          const point = bone => g.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
          const thigh = point(bones.LowerLegL).sub(point(bones.UpperLegL));
          const calf = point(bones.FootL).sub(point(bones.LowerLegL));
          rig.legShape = {
            upper: thigh.length(), lower: calf.length(),
            hip: Math.atan2(thigh.z,-thigh.y), shin: Math.atan2(calf.z,-calf.y)
          };
        }
        const handBone = rig.realisticBones.mixamorigRightHand || rig.realisticBones.HandR || rig.realisticBones.WristR || null;
        if (handBone) {
          const rwMount = new THREE.Group();
          rig.propHand=handBone;
          g.add(rwMount);
          rig.realisticWeaponMount = rwMount;
          rig.realisticWeapons = buildWeaponMeshes(rwMount);
        }

        if (inst.animations && inst.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(g);
          const actions = {};
          for (const clip of inst.animations) {
            const nm = (clip.name || 'anim').toLowerCase();
            const act = mixer.clipAction(clip);
            if (nm.includes('idle')) actions.idle = act;
            else if (nm.includes('walk') || nm.includes('animation')) actions.walk = act;
            else if (nm.includes('run')) actions.run = act;
          }
          if (!actions.idle && actions.walk) actions.idle = actions.walk;
          if (!actions.walk && actions.idle) actions.walk = actions.idle;
          if (!actions.run) actions.run = actions.walk || actions.idle;
          if (actions.idle) {
            actions.idle.play();
            rig.realisticActiveAction = actions.idle;
          }
          rig.realisticMixer = mixer;
          rig.realisticActions = actions;
        }
      }
    }
    if (wantReal && rig.realisticGroup && !rig.realisticMixer && GTA.Models.getHumanAnimations) {
      const hClips = GTA.Models.getHumanAnimations(rig.realisticGroup);
      if (hClips && hClips.idle) {
        const mixer = new THREE.AnimationMixer(rig.realisticGroup);
        const actions = {};
        for (const [k, clip] of Object.entries(hClips)) {
          if (!clip) continue;
          const act = mixer.clipAction(clip);
          if (k === 'death') {
            act.setLoop(THREE.LoopOnce, 1);
            act.clampWhenFinished = true;
          }
          actions[k] = act;
        }
        if (actions.idle) {
          actions.idle.play();
          rig.realisticActiveAction = actions.idle;
        }
        rig.realisticMixer = mixer;
        rig.realisticActions = actions;
      }
    }
    const showReal = wantReal && !!rig.realisticGroup && !rig.lodGroup.visible;
    rig.realisticUseReal = wantReal && !!rig.realisticGroup;
    if (rig.realisticGroup) rig.realisticGroup.visible = showReal;
    rig.pelvis.visible = !showReal && !rig.lodGroup.visible;
    return true;
  }

  function setLodMode(rig, useLod) {
    if (!rig) return;
    if (rig.lodGroup) rig.lodGroup.visible = useLod;
    if (useLod) {
      rig.pelvis.visible = false;
      rig.shadowDisc.visible = false;
      if (rig.realisticGroup) rig.realisticGroup.visible = false;
    } else {
      const showReal = !!(rig.realisticUseReal && GTA.Models && GTA.Models.isRealistic() && rig.realisticGroup);
      if (rig.realisticGroup) rig.realisticGroup.visible = showReal;
      rig.pelvis.visible = !showReal;
    }
  }

  // Build the animated reward only on rigs that actually equip it.
  function makeNova(w) {
    const group=new THREE.Group();
    w.rifleGrp.parent.add(group);
    const glow=new THREE.MeshBasicMaterial();
    const shell=new THREE.MeshStandardMaterial({color:0x52228e,metalness:.66,roughness:.23});
    const core=new THREE.Mesh(new THREE.IcosahedronGeometry(.16,1),glow);
    core.position.set(0,.07,.29);
    group.add(core);
    const ring=new THREE.TorusGeometry(.175,.022,7,24);
    for(let i=0;i<6;i++){
      const hoop=new THREE.Mesh(ring,i%2?glow:shell);
      hoop.position.set(0,.07,.12+i*.089);
      group.add(hoop);
    }
    const finGeo=new THREE.BoxGeometry(.058,.068,.69);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+.785;
      const fin=new THREE.Mesh(finGeo,shell);
      fin.position.set(.14*Math.cos(a),.07+.14*Math.sin(a),.27);
      fin.rotation.z=a;
      group.add(fin);
    }
    const tip=new THREE.Object3D();
    tip.position.set(0,.07,.64);
    group.add(tip);
    return {group,glow,core,tip};
  }

  function setWeaponVisual(rig, weaponId) {
    if (rig.lastWeapon !== weaponId) {
      rig.lastWeapon = weaponId;
      rig.equipTimer = 0.24;
    }
    const flashOn = rig.flashTimer > 0;
    const applySet = (w) => {
      if (!w) return;
      if (weaponId==='nova') {
        const fx=w.nova || (w.nova=makeNova(w));
        fx.group.visible=true;
        fx.group.scale.setScalar(GTA.Mods.config('crash-reward').scale);
        fx.core.rotation.y=rig.animTime*3;
        fx.glow.color.setHSL((rig.animTime*.24)%1,.92,.55).multiplyScalar(flashOn?5:1.7);
      } else if(w.nova) w.nova.group.visible=false;
      w.pistolGrp.visible = (weaponId === 'pistol');
      w.smgGrp.visible = (weaponId === 'smg');
      w.rifleGrp.visible = (weaponId === 'rifle');
      w.rpgGrp.visible = (weaponId === 'rpg');
      w.batGrp.visible = (weaponId === 'bat');
      w.pFlash.visible = flashOn && weaponId === 'pistol';
      w.sFlash.visible = flashOn && weaponId === 'smg';
      w.rFlash.visible = flashOn && weaponId === 'rifle';
      w.pistolSlide.position.z = 0.078 - rig.recoil * 0.045;
      w.rpgWarhead.visible = (rig.rpgReloadTimer <= 0.15);
    };
    applySet(rig.weapons);
    applySet(rig.realisticWeapons);
  }

  // Character space is +Y up, +Z forward. Both skeleton families extend
  // their arms sideways at bind time, but use different joint orientations.
  const poseEuler = new THREE.Euler();
  const parentDelta = new THREE.Quaternion();
  const jointDelta = new THREE.Quaternion();
  function orient(bone, pitch, roll=0, parentPitch=0, parentRoll=0) {
    if (!bone) return;
    const bind=bone.userData;
    parentDelta.setFromEuler(poseEuler.set(parentPitch,0,parentRoll)).invert();
    jointDelta.setFromEuler(poseEuler.set(pitch,0,roll));
    bone.quaternion.copy(bind.toParent).multiply(parentDelta).multiply(jointDelta)
      .multiply(bind.fromParent).multiply(bind.restQuat);
  }

  function resetPose(rig) {
    for (const bone of Object.values(rig.realisticBones)) {
      bone.quaternion.copy(bone.userData.restQuat);
      bone.position.copy(bone.userData.restPos);
    }
  }

  const classicLeg = {upper:0.41, lower:0.40, hip:0, shin:0};
  const defaultLeg = {upper:0.43, lower:0.49, hip:0.095, shin:-0.05};

  // One cycle per pair of steps. Stance travels backwards at ground speed,
  // then the recovering foot swings through with matching endpoint velocity.
  function stepGait(rig, dt, speed, state, params) {
    const g = rig.gait || (rig.gait = {
      left: {}, right: {}, phase: rig.animTime % 1, speed: 0, turn: 0,
      crouch: 0, air: 0, landing: 0, forward: 1, lateral: 0, yaw: rig.root.rotation.y
    });
    const yaw = rig.root.rotation.y;
    if (state==='drive_car' || state==='drive_bike') {
      g.yaw=yaw;
      g.speed=g.air=g.turn=g.crouch=g.impact=g.landing=0;
      g.jumping=false;
      return g;
    }
    const k = 1 - Math.exp(-15 * dt);
    const rate = dt > 0 ? M.wrapAngle(yaw - g.yaw) / dt : 0;
    g.yaw = yaw;
    g.turn += (M.clamp(rate / 5, -1, 1) - g.turn) * k;
    const jump = state === 'jump';
    g.talk = M.lerp(g.talk || 0, state==='talk' ? 1 : 0, k);
    if (g.jumping && !jump) g.impact = 1;
    g.jumping = jump;
    g.impact = (g.impact || 0)*Math.exp(-10*dt);
    g.landing = 4*g.impact*(1-g.impact);
    g.air += ((jump ? 1 : 0) - g.air) * (1 - Math.exp(-22 * dt));
    g.crouch += ((state === 'crouch' ? 1 : 0) - g.crouch) * k;
    const moving = !params.motion && (state === 'walk' || state === 'run' || state === 'crouch' || state === 'idle');
    g.speed += ((moving ? Math.min(speed,12) : 0) - g.speed) * k;
    if (speed > 0.1 && dt > 0) {
      const x = params.moveX ?? Math.sin(yaw), z = params.moveZ ?? Math.cos(yaw);
      g.forward += (x*Math.sin(yaw) + z*Math.cos(yaw) - g.forward) * k;
      g.lateral += (x*Math.cos(yaw) - z*Math.sin(yaw) - g.lateral) * k;
    }
    const v = g.speed;
    const run = g.run = M.smoothstep(1.95, 4.6, v) * (1-g.crouch);
    const sprint = M.smoothstep(4, 10, v);
    const stride = g.stride = M.smoothstep(0, 1.1, v);
    const cadence = 0.84 + 0.2*Math.min(v,2) + 0.28*run + 0.38*sprint + 0.22*g.crouch;
    g.phase = (g.phase + cadence * stride * dt) % 1;
    const phase = g.phase * Math.PI * 2;
    const travel = v / cadence;
    const contact = Math.min(0.56 - 0.22*run, 0.72/Math.max(1,travel));
    const wave = Math.sin(phase);
    const breath = Math.sin(rig.animTime * 2.35);
    g.drop = 0.008 + 0.013*(1-stride) + 0.245*g.crouch + 0.095*g.landing +
      stride * M.lerp(0.09*wave*wave, 0.115 - 0.083*wave*wave, run);
    g.sway = 0.012*Math.sin(rig.animTime*1.2)*(1-stride) +
      Math.cos(phase)*stride*(0.031-0.019*run);
    g.lean = 0.011*breath + 0.045*stride + 0.1*run + 0.085*sprint + 0.25*g.crouch + 0.12*g.landing;
    g.bank = -g.turn*stride*(0.055+0.11*run);
    g.swing = -Math.sin(phase-0.18)*stride*g.forward;
    g.twist = -g.swing*(0.085+0.095*run) + 0.024*breath*(1-stride);
    g.arm = 0.32 + 0.22*run + 0.18*sprint;
    g.elbow = 0.21 + 0.92*run + 0.22*sprint;
    const shape = rig.realisticUseReal ? (rig.legShape || defaultLeg) : classicLeg;
    solveStep(g.left, g, g.phase, 1, travel, contact, shape);
    solveStep(g.right, g, (g.phase+0.5)%1, -1, travel, contact, shape);
    return g;
  }

  function solveStep(out, g, cycle, side, travel, contact, shape) {
    const length = shape.upper + shape.lower;
    const u = M.clamp((cycle-contact/2)/(1-contact), 0, 1);
    const lift = Math.sin(Math.PI*u)**2 * g.stride;
    // Ease out of toe-off quickly enough to keep the heel within reach.
    const z = travel * (u*u*(3-2*u) - cycle +
      (1-contact)*u*(1-u)*(1-2*u)*(1-Math.exp(-12*u*(1-u))));
    const height = lift*(0.115 + 0.29*g.run)*(1.25-0.5*u);
    const down = Math.max(0.18, length - g.drop - height);
    const forward = z*g.forward;
    const across = z*g.lateral - g.sway;
    const vertical = Math.hypot(down, across);
    // Soften the straight-leg limit where acos would amplify small changes.
    const reach = Math.hypot(vertical,forward)/length;
    const extension = reach < 0.965 ? reach : 0.995-0.03*Math.exp((0.965-reach)/0.03);
    const {upper,lower} = shape;
    const d = extension*length;
    const bend = Math.acos(M.clamp((d*d-upper*upper-lower*lower)/(2*upper*lower),-1,1));
    const flex = Math.atan2(lower*Math.sin(bend),upper+lower*Math.cos(bend));
    out.hip = M.lerp(-Math.atan2(forward,vertical) - flex + shape.hip,
      -0.46-side*0.36, g.air);
    out.knee = M.clamp(M.lerp(bend-shape.hip+shape.shin, 0.9+side*0.35, g.air),0.015,2.36);
    out.roll = M.clamp(Math.atan2(across,down),-.48,.48)*(1-g.air);
    const shin=out.hip+out.knee;
    out.foot=M.clamp(lift*(.55+.65*g.run-1.25*u)*g.forward+.26*g.air,shin-.78,shin+.58);
  }

  function poseLimbs(rig, state, steer, arms, passenger=false) {
    const b=rig.realisticBones;
    const bike=state==='drive_bike', seated=bike || state==='drive_car';
    const crouch=state==='crouch' || state==='cower';
    const raised=state==='surrender' || state==='cower';
    const g=rig.gait;
    const walk=!seated && !raised;
    const turn=M.clamp(steer,-1,1);
    const torso=bike ? 0.32 : seated ? -0.08 : raised ? (crouch?0.31:0) : g.lean;
    if (arms) {
      orient(b.Abdomen || b.mixamorigSpine,torso);
      const chest=b.Chest || b.mixamorigSpine2;
      const neck=b.Neck || b.mixamorigNeck;
      if (chest) GTA.Models.applyBoneDelta(chest,0,walk?g.twist:0,walk?g.bank:0);
      if (neck) GTA.Models.applyBoneDelta(neck,-torso*0.76,
        walk ? g.turn*0.28-g.twist*0.72 : 0, walk ? -g.bank*0.65 : 0);
    }
    for (const side of [1,-1]) {
      const id=side>0?'L':'R', mix=side>0?'mixamorigLeft':'mixamorigRight';
      const step=side>0 ? g.left : g.right;
      const bend=seated ? (bike?1.54:1.15) : raised ? (crouch?1.6:0.06) : step.knee;
      const thigh=seated ? (bike?-1.02:-1.5) : raised ? -bend*0.54 : step.hip;
      const shin=thigh+bend;
      const roll=walk ? step.roll : 0;
      orient(b['UpperLeg'+id] || b[mix+'UpLeg'],thigh,roll);
      orient(b['LowerLeg'+id] || b[mix+'Leg'],shin,roll,thigh,roll);
      orient(b['Foot'+id] || b[mix+'Foot'],seated ? -0.12 : walk ? step.foot : 0,0,shin,roll);
      if (!arms) continue;
      const talk=walk && side===1 ? g.talk : 0;
      const reach=seated && passenger ? -.14 : raised ? -1.42 : seated ? (bike?-0.94:-0.71)+side*turn*0.22 :
        M.lerp(side*g.swing*g.arm+0.11+0.3*g.run+0.023*Math.sin(rig.animTime*2.35)-0.36*g.air,
          -0.56+0.14*Math.sin(rig.animTime*5),talk);
      const fore=seated && passenger ? -1.22 : raised ? -2.95 : seated ? (bike?-1.48:-1.76)+side*turn*0.32 : reach-M.lerp(g.elbow,1.1,talk);
      const spread=-side*(raised?1.0:bike?1.22:1.43-0.52*g.air);
      const elbowRoll=-side*(bike?1.42:seated?1.75:1.54);
      orient(b['UpperArm'+id] || b[mix+'Arm'],reach,spread,torso);
      orient(b['LowerArm'+id] || b[mix+'ForeArm'],fore,elbowRoll,reach,spread);
      orient(b['Hand'+id] || b[mix+'Hand'],fore,elbowRoll,fore,elbowRoll);
      if (seated && !passenger) {
        for (const finger of ['Index','Middle','Ring','Pinky']) {
          for (let n=1;n<=4;n++) {
            const joint=b[finger+n+id] || b[mix+'Hand'+finger+n];
            if (joint) GTA.Models.applyBoneDelta(joint,0,0,-side*0.43);
          }
        }
      }
    }
    if (!seated && arms) {
      rig.realisticGroup.position.x=walk ? g.sway : 0;
      rig.realisticGroup.position.y=walk ? -g.drop : crouch ? -0.29 : 0;
    }
  }

  // Shared animation channels for the skinned and classic character rigs.
  // Seat is a continuous blend so the legs fold as the hips cross the sill.
  function vehiclePose(m) {
    const {seat, reach, pull, duck, swing, bike, fall}=m;
    const lean=duck*0.54+pull*-0.29+seat*(bike?0.32:-0.08)-fall*0.65;
    const hip=-(bike?1.02:1.5)*seat-duck*0.55;
    const knee=(bike?1.54:1.15)*seat+duck*0.88;
    return {
      lean, height:-(bike?0.16:0.36)*seat-duck*0.15-fall*0.42,
      left:hip-swing*(bike?1.1:0.42), right:hip+0.22*swing,
      knee, spread:bike?swing*0.92:0.15*swing,
      armL:-0.1-0.71*seat-reach*0.94+pull*0.39-fall*0.95,
      armR:-0.08-0.65*seat-reach*1.3+pull*0.84-fall*0.4,
      elbow:-0.17-seat*0.65-pull*0.85-reach*0.29
    };
  }

  function poseTransition(rig,m) {
    const b=rig.realisticBones, p=vehiclePose(m);
    rig.realisticGroup.position.y=p.height;
    rig.realisticGroup.rotation.z=m.fall*0.78-m.swing*0.12;
    orient(b.Abdomen || b.mixamorigSpine,p.lean);
    orient(b.Neck || b.mixamorigNeck,p.lean*0.32,0,p.lean);
    for (const side of [1,-1]) {
      const id=side>0?'L':'R', mix=side>0?'mixamorigLeft':'mixamorigRight';
      const hip=side>0?p.left:p.right;
      const s=side*p.spread;
      const arm=side>0?p.armL:p.armR;
      const roll=-side*(1.4-m.fall*0.85);
      orient(b['UpperLeg'+id] || b[mix+'UpLeg'],hip,s);
      orient(b['LowerLeg'+id] || b[mix+'Leg'],hip+p.knee,s,hip,s);
      orient(b['Foot'+id] || b[mix+'Foot'],0,0,hip+p.knee,s);
      orient(b['UpperArm'+id] || b[mix+'Arm'],arm,roll,p.lean);
      orient(b['LowerArm'+id] || b[mix+'ForeArm'],arm+p.elbow,-side*1.6,arm,roll);
    }
  }

  // The prop follows the right wrist in model space, independent of the
  // source skeleton's scale and wrist axes. Never accumulate pose deltas.
  const wristPoint=new THREE.Vector3();
  function poseProp(rig,weapon,aimPitch) {
    const b=rig.realisticBones, mount=rig.realisticWeaponMount;
    if (!mount) return;
    const raised=rig.aimBlend, kick=rig.recoil;
    const pitch=M.clamp(aimPitch,-0.82,0.8);
    const torso=rig.gait.lean;
    const long=weapon!=='pistol';
    const lift=M.lerp(long?-0.71:-0.28,-1.29+pitch,raised)+kick*0.26;
    const fore=M.lerp(long?-1.26:-0.7,-1.78+pitch,raised)-kick*0.38;
    const rRoll=1.42+raised*0.22;
    orient(b.UpperArmR || b.mixamorigRightArm,lift,rRoll,torso);
    orient(b.LowerArmR || b.mixamorigRightForeArm,fore,1.84,lift,rRoll);
    orient(b.HandR || b.mixamorigRightHand,fore,1.57,fore,1.84);
    if (long || raised>0.01) {
      const t=long?1:raised;
      const upper=M.lerp(0.06,lift-0.08,t);
      const lower=M.lerp(-0.19,fore+0.05,t);
      orient(b.UpperArmL || b.mixamorigLeftArm,upper,-1.45,torso);
      orient(b.LowerArmL || b.mixamorigLeftForeArm,lower,-1.52-t*0.55,upper,-1.45);
    }
    for (const finger of ['Index','Middle','Ring','Pinky']) {
      for (let n=1;n<=4;n++) {
        const joint=b[finger+n+'R'] || b['mixamorigRightHand'+finger+n];
        if (joint) GTA.Models.applyBoneDelta(joint,0,0,finger==='Index'?0.33:0.78);
      }
    }
    orient(b.Neck || b.mixamorigNeck,pitch*raised*0.6,0,torso);
    const angle=M.lerp(long?0.45:0.97,pitch,raised)-kick*0.22;
    mount.rotation.set(angle,0,0);
    mount.position.set(0,0.014,0.084).applyQuaternion(mount.quaternion);
    rig.propHand.getWorldPosition(wristPoint);
    mount.position.add(rig.realisticGroup.worldToLocal(wristPoint));
  }

  // Build action poses in the same coordinates as the gait. Imported
  // attack clips use a separate body controller absent from these rigs.
  function strike(rig){
    const b=rig.realisticBones, g=rig.gait;
    const t=M.clamp(1-rig.attackTimer/.32,0,1);
    const reach=M.smoothstep(0,.48,t)*(1-M.smoothstep(.55,1,t));
    const kick=rig.attackCombo===2;
    const side=rig.attackCombo===1?1:-1;
    const id=side===1?'L':'R';
    const chest=b.Chest||b.mixamorigSpine2;
    if(chest)GTA.Models.applyBoneDelta(chest,0,-side*.24*reach,g.bank);
    if(kick){
      const hip=M.lerp(g.right.hip,-1.63,reach);
      const knee=M.lerp(g.right.knee,.26,reach)+.52*Math.sin(2*Math.PI*t)**2;
      orient(b.UpperLegR,hip);
      orient(b.LowerLegR,hip+knee,0,hip);
      orient(b.FootR,hip+knee+.2,0,hip+knee);
      return;
    }
    const arm=M.lerp(.1,-1.4,reach),roll=-side*1.49;
    const fore=arm-M.lerp(.57,.16,reach);
    orient(b['UpperArm'+id],arm,roll,g.lean);
    orient(b['LowerArm'+id],fore,roll,arm,roll);
    orient(b['Hand'+id],fore,roll,fore,roll);
  }

  // Place the hip pivot above the floor throughout the fall. A skinned
  // model's origin is at the feet, so rotating the model alone lifts or
  // buries the body. This also works while the animation library loads.
  function createRagdollMotion(speed,side) {
    return {pitch:0,roll:0,pitchRate:-M.clamp(2+speed*.095,2,10),
      rollRate:side*M.clamp(1+speed*.05,1,5),energy:M.clamp(speed/38,.2,1),time:0};
  }

  function startImpactRagdoll(rig,speed,side,id) {
    if(!rig||!Number.isFinite(speed))return;
    speed=M.clamp(speed,0,350);
    side=side<0?-1:1;
    if(id!==undefined&&(!Number.isInteger(id)||id===rig.ragdollSerial))return;
    rig.ragdollSerial=id??((rig.ragdollSerial||0)+1);
    rig.ragdollHit={id:rig.ragdollSerial,speed,side};
    rig.ragdollMotion=createRagdollMotion(speed,side);
    rig.fallTime=0;
  }

  function stepImpactRagdoll(rig,dt,grounded) {
    const r=rig.ragdollMotion;
    if(!r)return null;
    r.time+=dt;
    const resting=grounded&&r.time>.13;
    if(resting){
      const side=r.pitch<0?-1:1;
      r.pitchRate+=M.wrapAngle(side*Math.PI*.5-r.pitch)*24*dt;
      r.rollRate-=r.roll*21*dt;
    }
    const drag=Math.exp(-(resting?7:.65)*dt);
    r.pitchRate*=drag;
    r.rollRate*=drag;
    r.pitch=M.wrapAngle(r.pitch+r.pitchRate*dt);
    r.roll=M.clamp(r.roll+r.rollRate*dt,-1.15,1.15);
    r.energy*=Math.exp(-(resting?5:1.4)*dt);
    return r;
  }

  function updateRagdollProxy(rig,dt,state,grounded) {
    if(!rig.ragdollMotion)rig.ragdollMotion=createRagdollMotion(state==='dead'?6:12,1);
    const r=stepImpactRagdoll(rig,dt,grounded);
    rig.lodGroup.rotation.set(r.pitch,0,r.roll);
    // Keep the proxy centered at the hips while it tips onto the ground.
    const up=Math.cos(r.pitch)*Math.cos(r.roll);
    rig.lodGroup.position.set(.89*Math.sin(r.roll),.24+.65*Math.max(0,up)-.89*up,
      -.89*Math.sin(r.pitch)*Math.cos(r.roll));
  }

  function collapse(rig,motion){
    const b=rig.realisticBones, group=rig.realisticGroup;
    const fall=M.smoothstep(0,.58,motion.time);
    const tuck=.18+.65*motion.energy;
    const {pitch,roll}=motion;
    const height=.24+.65*Math.max(0,Math.cos(pitch)*Math.cos(roll));
    group.rotation.set(pitch,0,roll);
    group.position.set(.89*Math.sin(roll),height-.89*Math.cos(pitch)*Math.cos(roll),-.89*Math.sin(pitch)*Math.cos(roll));
    orient(b.Abdomen||b.mixamorigSpine,.23*tuck);
    orient(b.Neck||b.mixamorigNeck,.09+.14*tuck);
    for(const side of [1,-1]){
      const id=side>0?'L':'R',mix=side>0?'mixamorigLeft':'mixamorigRight';
      const swing=Math.sin(motion.time*15+side*1.4)*motion.energy;
      const thigh=-(side>0?.21:.09)-.53*tuck+.48*swing;
      const shin=thigh+(side>0?.31:.15)+.72*tuck;
      const roll=side*(.1+.08*fall);
      orient(b['UpperLeg'+id]||b[mix+'UpLeg'],thigh,roll);
      orient(b['LowerLeg'+id]||b[mix+'Leg'],shin,roll,thigh,roll);
      orient(b['Foot'+id]||b[mix+'Foot'],.16,roll,shin,roll);
      const spread=-side*(1.38-.4*fall-.22*tuck);
      const shoulder=-.08-.43*tuck-.7*swing;
      const elbow=shoulder-.26-.49*tuck;
      orient(b['UpperArm'+id]||b[mix+'Arm'],shoulder,spread,.23*tuck);
      orient(b['LowerArm'+id]||b[mix+'ForeArm'],elbow,spread,shoulder,spread);
    }
  }

  // Blend the last evaluated pose across action changes. Starting a fresh
  // mixer fade from bind pose briefly stretched both arms into a T.
  function beginPose(rig,key){
    if(key===rig.poseKey)return;
    if(rig.poseKey){
      rig.poseJoints ||= Object.values(rig.realisticBones).map(b=>[b,new THREE.Quaternion()]);
      for(const [b,q] of rig.poseJoints)q.copy(b.quaternion);
      rig.poseBlend=.16;
    }
    rig.poseKey=key;
  }
  function blendPose(rig,dt){
    if(!(rig.poseBlend>0))return;
    rig.poseBlend=Math.max(0,rig.poseBlend-dt);
    const weight=M.smoothstep(0,.16,rig.poseBlend);
    for(const [b,q] of rig.poseJoints)b.quaternion.slerp(q,weight);
  }

  function updateAnimation(rig, dt, params) {
    const {
      speed = 0,
      grounded = true,
      state = 'idle',
      aiming = false,
      aimPitch = 0,
      weapon = 'fists',
      steer = 0,
      wheelie = 0
    } = params;

    rig.animTime += dt;
    const downed=state==='dead'||state==='tumble';
    rig.fallTime=downed?(rig.fallTime||0)+dt:0;
    if(downed&&!rig.ragdollMotion){
      rig.ragdollMotion=createRagdollMotion(Math.max(speed,state==='dead'?6:12),params.moveX<0?-1:1);
    }else if(!downed){
      rig.ragdollMotion=null;
      rig.ragdollHit=null;
    }
    const impactMotion=stepImpactRagdoll(rig,dt,grounded);
    const gait=stepGait(rig,dt,speed,state,params);
    if (rig.attackTimer > 0) rig.attackTimer = Math.max(0, rig.attackTimer - dt);
    if (rig.recoil > 0) rig.recoil = Math.max(0, rig.recoil - dt * 9);
    if (rig.flashTimer > 0) rig.flashTimer = Math.max(0, rig.flashTimer - dt);
    if (rig.equipTimer > 0) rig.equipTimer = Math.max(0, rig.equipTimer - dt);
    if (rig.rpgReloadTimer > 0) rig.rpgReloadTimer = Math.max(0, rig.rpgReloadTimer - dt);

    const motion=params.motion;
    const prop=weapon!=='fists' && weapon!=='bat';
    const targetAim=aiming || rig.flashTimer>0 ? 1 : 0;
    rig.aimBlend=M.lerp(rig.aimBlend || 0,targetAim,rig.flashTimer>0?1:1-Math.exp(-18*dt));
    setWeaponVisual(rig, weapon);
    rig.parachute.visible = (state === 'parachute');
    rig.shadowDisc.visible = grounded && !(motion && motion.seat>0.32) && state !== 'drive_car' && state !== 'drive_bike';

    // Drive realistic 3D GLB character animations when active
    if (rig.realisticUseReal && GTA.Models && GTA.Models.isRealistic() && rig.realisticGroup) {
      if (!rig.realisticMixer && GTA.Models.getHumanAnimations) {
        syncRealisticModel(rig);
      }
      rig.realisticGroup.visible = !rig.lodGroup.visible;
      rig.pelvis.visible = false;
      const inVehicle = (state === 'drive_car' || state === 'drive_bike');
      beginPose(rig,motion?'boarding':state==='dead'||state==='tumble'?state:
        inVehicle?state:aiming?'aim':weapon+'-'+state);
      rig.realisticGroup.position.set(0,0,0);
      if(state==='dead'||state==='tumble'){
        if(!rig.fallen){
          rig.realisticMixer?.stopAllAction();
          rig.realisticActiveAction=null;
          resetPose(rig);
          rig.fallen=true;
        }
        collapse(rig,impactMotion);
        blendPose(rig,dt);
        return;
      }
      if(rig.fallen){resetPose(rig);rig.fallen=false}
      if (state === 'drive_car') {
        rig.realisticGroup.rotation.set(0, 0, 0);
        rig.realisticGroup.position.y = -0.36;
      } else if (state === 'drive_bike') {
        rig.realisticGroup.rotation.set(0, 0, -steer * 0.08);
        rig.realisticGroup.position.y = -0.16;
      } else {
        rig.realisticGroup.rotation.set(0, 0, 0);
        rig.realisticGroup.position.y = state === 'crouch' ? -0.32 : 0;
      }

      const walking = grounded && !['dead','tumble','swim','parachute','skydive'].includes(state);
      const freeArms = !aiming && (weapon==='fists' || weapon==='bat') && rig.attackTimer<=0;
      const procedural = !!motion || (walking && rig.attackTimer>0 && !!rig.realisticBones.UpperArmL) || (prop && walking) || inVehicle || state==='jump' || state==='surrender' || state==='cower'
        || (walking && freeArms && (!rig.realisticBones.mixamorigHips || state==='crouch'))
        || !rig.realisticMixer;
      if (procedural !== rig.proceduralPose) {
        if (rig.realisticMixer) rig.realisticMixer.stopAllAction();
        rig.realisticActiveAction=null;
        resetPose(rig);
        rig.proceduralPose=procedural;
      }
      if (procedural) {
        if ((rig.seatedPose && !inVehicle) || (rig.hadProp && !prop)) resetPose(rig);
        rig.hadProp=prop;
        rig.seatedPose=inVehicle;
        if (motion) poseTransition(rig,motion);
        else {
          poseLimbs(rig,state,steer,true,params.passenger);
          if(walking && !inVehicle && rig.attackTimer>0 && rig.realisticBones.UpperArmL)strike(rig);
        }
      } else if (rig.realisticMixer && rig.realisticActions) {
        const acts = rig.realisticActions;
        let targetAct = acts.idle;
        let timeScale = 1.0;
        if (rig.attackTimer > 0) {
          targetAct = (rig.attackCombo % 3 === 2 && acts.kick) ? acts.kick
            : ((rig.attackCombo % 3 === 1 && acts.punchL) ? acts.punchL : (acts.punchR || acts.punchL || acts.idle));
          timeScale = 1.5;
        } else if (!grounded) {
          targetAct = acts.roll || acts.run || acts.idle;
          timeScale = 0.9;
        } else if (aiming || (weapon !== 'fists' && weapon !== 'bat')) {
          if (speed > 0.35) {
            targetAct = acts.runShoot || acts.run || acts.walk;
            timeScale = M.clamp(speed / 5.5, 0.75, 1.45);
          } else if (rig.flashTimer > 0 || rig.recoil > 0.2) {
            targetAct = acts.gunShoot || acts.gunPoint || acts.idle;
            timeScale = 1.3;
          } else {
            targetAct = acts.gunPoint || acts.idle;
            timeScale = 1.0;
          }
        } else if (speed > 5.8 && acts.run) {
          targetAct = acts.run;
          timeScale = M.clamp(speed / 8.5, 0.75, 1.45);
        } else if (speed > 0.35 && acts.walk) {
          targetAct = acts.walk;
          timeScale = M.clamp(speed / 3.2, 0.65, 1.45);
        }
        if (targetAct && targetAct !== rig.realisticActiveAction) {
          if (rig.realisticActiveAction) rig.realisticActiveAction.fadeOut(0.16);
          targetAct.reset();
          if (rig.realisticActiveAction) targetAct.fadeIn(0.16);
          targetAct.play();
          rig.realisticActiveAction = targetAct;
        }
        if (rig.realisticActiveAction) rig.realisticActiveAction.timeScale = timeScale;
        rig.realisticMixer.update(dt);

        // Keep Soldier upper-body animated by mixer (avoid resetting Mixamo bones to T-pose restQuat)
        if (rig.realisticBones && rig.realisticBones.mixamorigSpine2 && aiming && state !== 'dead') {
          const b = rig.realisticBones;
          const p = M.clamp(aimPitch, -0.65, 0.60);
          if (p !== 0) b.mixamorigSpine2.rotateX(p * 0.35);
        }
        if (walking && !rig.realisticBones.mixamorigHips && rig.attackTimer<=0) {
          // The animation library has independent foot controls. Our feet
          // inherit knee rotation, so solve their angles in character space.
          poseLimbs(rig,state,steer,false);
        }
      }
      blendPose(rig,dt);
      if (prop && walking && !inVehicle && !motion) poseProp(rig,weapon,aimPitch);
      else if (weapon==='bat' && rig.realisticWeaponMount) {
        rig.propHand.getWorldPosition(wristPoint);
        rig.realisticWeaponMount.position.copy(rig.realisticGroup.worldToLocal(wristPoint));
        rig.realisticWeaponMount.rotation.set(-0.7+rig.attackTimer*6,0,0);
      }
      return;
    }
    if (rig.realisticGroup) rig.realisticGroup.visible = false;
    if (!rig.lodGroup.visible) rig.pelvis.visible = true;

    const showLegs = (state !== 'drive_car');
    rig.legL.hip.visible = showLegs;
    rig.legR.hip.visible = showLegs;

    const t = rig.animTime;
    let pelY = 0.92, pelRotX = 0, pelRotZ = 0;
    let torRotX = 0, torRotY = 0, torRotZ = 0;
    let headRotX = 0, headRotY = 0;
    let shLX = 0, shLY = 0, shLZ = 0.08, elLX = -0.1;
    let shRX = 0, shRY = 0, shRZ = -0.08, elRX = -0.1;
    let mountZ = 0;
    let hipLX = 0, kneeLX = 0;
    let hipRX = 0, kneeRX = 0;

    if(impactMotion){
      const swing=Math.sin(impactMotion.time*15)*impactMotion.energy;
      pelY=.24+.65*Math.max(0,Math.cos(impactMotion.pitch)*Math.cos(impactMotion.roll));
      pelRotX=impactMotion.pitch;pelRotZ=impactMotion.roll;
      shLX=-.45+swing*.8;shRX=-.4-swing*.8;
      shLZ=.55;shRZ=-.55;
      hipLX=-.4-swing*.5;hipRX=-.25+swing*.5;
      kneeLX=.7;kneeRX=.52;
    } else if (state === 'drive_car') {
      pelY = 0.56;
      torRotX = 0.1;
      hipLX = -1.35; kneeLX = 1.3;
      hipRX = -1.35; kneeRX = 1.3;
      shLX = -1.15; elLX = -0.55; shLZ = 0.15;
      shRX = -1.15; elRX = -0.55; shRZ = -0.15;
      if(params.passenger){
        shLX=shRX=-.14;
        elLX=elRX=-1.08;
      }
      torRotY = steer * 0.22;
      headRotY = steer * 0.25;
    } else if (state === 'drive_bike') {
      pelY = 0.68;
      torRotX = 0.38 - wheelie * 0.45;
      hipLX = -1.0; kneeLX = 1.25;
      hipRX = -1.0; kneeRX = 1.25;
      shLX = -1.25; elLX = -0.35; shLZ = 0.22;
      shRX = -1.25; elRX = -0.35; shRZ = -0.22;
      pelRotZ = -steer * 0.25;
    } else if (state === 'skydive') {
      pelY = 0.92;
      pelRotX = 1.25;
      shLX = -0.4; shLZ = 1.1 + Math.sin(t * 14) * 0.12;
      shRX = -0.4; shRZ = -1.1 - Math.sin(t * 14) * 0.12;
      hipLX = 0.35; kneeLX = 0.35;
      hipRX = 0.35; kneeRX = 0.35;
    } else if (state === 'parachute') {
      pelY = 0.92;
      pelRotZ = Math.sin(t * 2) * 0.08;
      shLX = -2.6; shLZ = 0.25;
      shRX = -2.6; shRZ = -0.25;
      hipLX = -0.35; kneeLX = 0.65;
      hipRX = -0.2; kneeRX = 0.5;
    } else if (state === 'swim') {
      pelY = 0.68;
      pelRotX = 0.95;
      shLX = -Math.PI * 0.5 + Math.sin(t * 6) * 0.9;
      shRX = -Math.PI * 0.5 - Math.sin(t * 6) * 0.9;
      hipLX = Math.sin(t * 8) * 0.5;
      hipRX = -Math.sin(t * 8) * 0.5;
    } else if (state === 'surrender') {
      pelY = 0.92;
      shLX = -2.75; elLX = -0.35; shLZ = 0.35;
      shRX = -2.75; elRX = -0.35; shRZ = -0.35;
      headRotY = Math.sin(t * 2.5) * 0.15;
    } else if (state === 'cower') {
      pelY = 0.72;
      torRotX = 0.32;
      hipLX = -0.5; kneeLX = 0.8;
      hipRX = -0.5; kneeRX = 0.8;
      shLX = -2.1; elLX = -1.1; shLZ = 0.2;
      shRX = -2.1; elRX = -1.1; shRZ = -0.2;
      headRotY = Math.sin(t * 8) * 0.25;
    } else if (state === 'talk') {
      pelY = 0.92 + Math.sin(t * 3) * 0.015;
      shLX = -0.6 + Math.sin(t * 5) * 0.35;
      elLX = -0.9;
      shRX = -0.7 + Math.cos(t * 4.5) * 0.4;
      elRX = -0.8;
      headRotX = Math.sin(t * 3.5) * 0.12;
    } else {
      pelY = 0.92 - gait.drop;
      torRotX = gait.lean;
      torRotY = gait.twist;
      torRotZ = gait.bank;
      headRotX = -0.76*gait.lean;
      headRotY = gait.turn*0.28-gait.twist*0.72;
      hipLX = gait.left.hip;
      hipRX = gait.right.hip;
      kneeLX = gait.left.knee;
      kneeRX = gait.right.knee;
      const reach = 0.1 + 0.24*gait.run - 0.68*gait.air;
      shLX = reach + gait.swing*gait.arm;
      shRX = reach - gait.swing*gait.arm;
      elLX = elRX = -gait.elbow;
      shLZ += 0.32*gait.air;
      shRZ -= 0.32*gait.air;
    }

    // Weapon Idle Ready Stances, Draw Animation, Melee Swings & Gun Aim/Recoil!
    if (state !== 'dead' && state !== 'tumble' && state !== 'drive_car' && state !== 'drive_bike') {
      if (rig.attackTimer > 0) {
        const p = 1 - rig.attackTimer / 0.32;
        const swing = Math.sin(p * Math.PI);
        if (weapon === 'bat') {
          torRotY = 0.85 - swing * 1.75;
          shRX = -1.35; shRZ = -0.2 - swing * 0.85;
          elRX = -0.22;
          shLX = -1.1; elLX = -0.55; shLZ = 0.35;
        } else if (rig.attackCombo % 3 === 2) {
          hipRX = -1.45 * swing;
          kneeRX = 0.2;
          torRotX = -0.25 * swing;
          shLX = -0.7; shRX = -0.7;
        } else if (rig.attackCombo % 3 === 1) {
          torRotY = 0.45 * swing;
          shLX = -1.55 * swing;
          elLX = -0.2;
        } else {
          torRotY = -0.45 * swing;
          shRX = -1.6 * swing;
          elRX = -0.2;
        }
      } else if (rig.equipTimer > 0) {
        const eq = rig.equipTimer / 0.24;
        shRX = -0.65 - (1 - eq) * 0.4;
        elRX = -0.9;
      } else if (aiming || (weapon !== 'fists' && state !== 'skydive' && state !== 'parachute')) {
        const rec = rig.recoil * 0.32;
        const pitch = aiming ? M.clamp(aimPitch, -0.85, 0.75) : 0;
        if (weapon === 'bat') {
          // Natural ready batter stance (bat angled up over shoulder!)
          if (speed < 0.5) {
            shRX = -0.78; elRX = -0.78; shRZ = -0.22;
            shLX = -0.72; elLX = -0.78; shLZ = 0.28;
          } else {
            shRX = -0.35; elRX = -0.35;
          }
        } else if (weapon === 'rpg') {
          // Centered shoulder-mounted two-hand RPG stance with pitch aiming
          torRotX = Math.max(torRotX, 0.04) - rec * 0.28;
          torRotY = 0.18;
          shRY = -0.45;
          elRX = -0.75;
          shRX = -Math.PI * 0.5 - torRotX - elRX + pitch - rec * 0.45;
          shRZ = 0;
          shLY = 0.44;
          elLX = -0.20;
          shLX = -Math.PI * 0.5 - torRotX - elLX + pitch - rec * 0.25;
          shLZ = 0;
          mountZ = -(torRotY + shRY);
          headRotX = pitch * 0.65;
          headRotY = -torRotY * 0.6;
        } else if (weapon === 'rifle' || weapon === 'smg') {
          // Two-handed tactical carbine/SMG stance: both hands meet on grip & foregrip, barrel aims along pitch!
          if (aiming || speed < 4.5) {
            const isRifle = weapon === 'rifle';
            torRotX = Math.max(torRotX, 0.04) - rec * 0.20;
            torRotY = isRifle ? 0.20 : 0.18;
            shRY = isRifle ? -0.58 : -0.56;
            elRX = isRifle ? -0.82 : -0.68;
            shRX = -Math.PI * 0.5 - torRotX - elRX + pitch - rec;
            shRZ = 0;
            shLY = 0.50;
            elLX = -0.15;
            shLX = -Math.PI * 0.5 - torRotX - elLX + pitch - rec * 0.8;
            shLZ = 0;
            mountZ = -(torRotY + shRY);
            headRotX = pitch * 0.65;
            headRotY = -torRotY * 0.6;
          } else {
            // Sprinting low-ready weapon carry
            shRX = -0.55; elRX = -0.65; shRY = -0.25; shRZ = -0.06;
            shLX = -0.50; elLX = -0.65; shLY = 0.30; shLZ = 0.16;
            mountZ = 0.25;
          }
        } else {
          // Pistol: casual low-ready carry when moving, or centered two-handed pitch-aligned stance when aiming/shooting!
          if (aiming) {
            torRotX = Math.max(torRotX, 0.04) - rec * 0.20;
            torRotY = 0.12;
            shRY = -0.48;
            elRX = -0.22;
            shRX = -Math.PI * 0.5 - torRotX - elRX + pitch - rec;
            shRZ = 0;
            shLY = 0.44;
            elLX = -0.16;
            shLX = -Math.PI * 0.5 - torRotX - elLX + pitch - rec * 0.8;
            shLZ = 0;
            mountZ = -(torRotY + shRY);
            headRotX = pitch * 0.65;
            headRotY = -torRotY * 0.6;
          } else {
            shRX = -0.55 - rec * 0.8;
            elRX = -0.35;
            shRY = -0.06;
            shRZ = -0.04;
            mountZ = 0.06;
          }
        }
      }
    }

    if (motion) {
      const p=vehiclePose(motion);
      pelY=0.92+p.height;
      pelRotZ=motion.fall*0.78;
      torRotX=p.lean;
      shLX=p.armL-p.lean; shRX=p.armR-p.lean;
      elLX=elRX=p.elbow;
      hipLX=p.left; hipRX=p.right; kneeLX=kneeRX=p.knee;
    }
    const stepping = !motion && (state==='idle' || state==='walk' || state==='run' || state==='jump' || state==='crouch');
    rig.pelvis.position.x=stepping ? gait.sway : 0;
    rig.legL.hip.rotation.z=motion ? -motion.swing*0.65 : stepping ? gait.left.roll : 0;
    rig.legR.hip.rotation.z=stepping ? gait.right.roll : 0;
    const k = motion || (aiming && dt===0) ? 1 : 1-Math.exp(-24*dt);
    rig.pelvis.position.y = stepping ? pelY : M.lerp(rig.pelvis.position.y, pelY, k);
    rig.pelvis.rotation.x = M.lerp(rig.pelvis.rotation.x, pelRotX, k);
    rig.pelvis.rotation.z = M.lerp(rig.pelvis.rotation.z, pelRotZ, k);

    rig.torso.rotation.x = M.lerp(rig.torso.rotation.x, torRotX, k);
    rig.torso.rotation.y = M.lerp(rig.torso.rotation.y, torRotY, k);
    rig.torso.rotation.z = M.lerp(rig.torso.rotation.z, torRotZ, k);

    rig.head.rotation.x = M.lerp(rig.head.rotation.x, headRotX, k);
    rig.head.rotation.y = M.lerp(rig.head.rotation.y, headRotY, k);

    rig.armL.shoulder.rotation.x = M.lerp(rig.armL.shoulder.rotation.x, shLX, k);
    rig.armL.shoulder.rotation.y = M.lerp(rig.armL.shoulder.rotation.y, shLY, k);
    rig.armL.shoulder.rotation.z = M.lerp(rig.armL.shoulder.rotation.z, shLZ, k);
    rig.armL.elbow.rotation.x = M.lerp(rig.armL.elbow.rotation.x, elLX, k);

    rig.armR.shoulder.rotation.x = M.lerp(rig.armR.shoulder.rotation.x, shRX, k);
    rig.armR.shoulder.rotation.y = M.lerp(rig.armR.shoulder.rotation.y, shRY, k);
    rig.armR.shoulder.rotation.z = M.lerp(rig.armR.shoulder.rotation.z, shRZ, k);
    rig.armR.elbow.rotation.x = M.lerp(rig.armR.elbow.rotation.x, elRX, k);
    if (rig.weaponMount) {
      rig.weaponMount.rotation.z = M.lerp(rig.weaponMount.rotation.z, mountZ, k);
    }

    kneeLX=M.clamp(kneeLX,0,2.36);
    kneeRX=M.clamp(kneeRX,0,2.36);
    const legBlend = stepping && !rig.attackTimer ? 1 : k;
    rig.legL.hip.rotation.x = M.lerp(rig.legL.hip.rotation.x, hipLX, legBlend);
    rig.legL.knee.rotation.x = M.lerp(rig.legL.knee.rotation.x, kneeLX, legBlend);

    rig.legR.hip.rotation.x = M.lerp(rig.legR.hip.rotation.x, hipRX, legBlend);
    rig.legR.knee.rotation.x = M.lerp(rig.legR.knee.rotation.x, kneeRX, legBlend);
    for (const leg of [rig.legL,rig.legR]) {
      const step = leg===rig.legL ? gait.left : gait.right;
      leg.ankle.rotation.z = -leg.hip.rotation.z;
      leg.ankle.rotation.x = stepping || grounded ?
        M.clamp((stepping ? step.foot : 0)-leg.hip.rotation.x-leg.knee.rotation.x,-.78,.58) : 0;
    }
  }

  function triggerMelee(rig) {
    rig.attackTimer = 0.32;
    rig.attackCombo = (rig.attackCombo + 1) % 3;
  }

  function triggerRecoil(rig, isRpg = false) {
    rig.recoil = 1.0;
    rig.flashTimer = 0.065;
    if (isRpg) rig.rpgReloadTimer = 0.9;
  }

  function getMuzzleWorldPos(rig, weaponId, out) {
    if (!rig || !rig.weapons) return out;
    rig.root.updateMatrixWorld(true);
    const useReal = !!(rig.realisticUseReal && rig.realisticGroup && rig.realisticGroup.visible && rig.realisticWeapons);
    const w = useReal ? rig.realisticWeapons : rig.weapons;
    const node = weaponId==='nova' && w.nova ? w.nova.tip : weaponId === 'pistol' ? w.pMuzzle
      : (weaponId === 'smg' ? w.sMuzzle
      : (weaponId === 'rifle' ? w.rMuzzle
      : (weaponId === 'rpg' ? w.rpgMuzzle : (useReal ? rig.realisticWeaponMount : rig.weaponMount))));
    if (node) return node.getWorldPosition(out);
    return out;
  }

  return {
    createHumanoid,
    syncRealisticModel,
    setLodMode,
    startImpactRagdoll,
    updateRagdollProxy,
    updateAnimation,
    triggerMelee,
    triggerRecoil,
    getMuzzleWorldPos
  };
})();
