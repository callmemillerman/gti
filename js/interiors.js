// Procedural Randomly Generated Multi-Room 3D Building Interiors

window.GTA = window.GTA || {};

GTA.Interiors = (function () {
  const M = GTA.Math;

  let scene = null;
  let interiorGroup = null;
  let active = false;
  let worldSpace = false;
  let currentBuilding = null;
  let exitPos = { x: 0, z: 0 };
  let bounds = { hw: 8, hd: 7, wallH: 4.2 };
  let colliders = []; // { minX, maxX, minZ, maxZ } (building-local!)
  let pickups = [];   // { mesh, lx, lz, type, collected }
  let exitMarker = null;
  let robTarget = null;

  // 3 lightweight pooled window-peek interiors visible through nearby street storefront glass!
  const peekPool = [];
  const ROBBABLE_TYPES = { house:true, apartment:true, bank: true, store: true, gunshop: true, club: true, office: true, warehouse: true };

  const WALL_COLORS = [0xe2dcd0, 0xc7d2de, 0xd8c3a5, 0x3b4252, 0x6b4c3b, 0x4f5d4e];

  function localToWorld(b, lx, lz) {
    const c = Math.cos(b.doorAngle), s = Math.sin(b.doorAngle);
    return { x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c };
  }

  function worldToLocal(b, wx, wz) {
    const dx = wx - b.x, dz = wz - b.z;
    const c = Math.cos(b.doorAngle), s = Math.sin(b.doorAngle);
    return { x: dx * c - dz * s, z: dx * s + dz * c };
  }

  const roomLight = new THREE.PointLight(0xfff3d6, 0, 32);
  function init(threeScene) {
    scene = threeScene;
    interiorGroup = new THREE.Group();
    interiorGroup.visible = false;
    scene.add(interiorGroup, roomLight);
    interiorGroup.userData.batchFurniture=true;

    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      scene.add(grp);
      grp.userData.batchFurniture=true;
      peekPool.push({ grp, buildingId: null });
    }
  }

  function clearGroupChildren(grp) {
    for (const c of grp.children) {
      if (c.geometry && c.geometry !== unitBoxGeo && c.geometry !== unitCylGeo) {
        c.geometry.dispose();
      }
    }
    grp.clear();
  }

  function clearInterior() {
    if(basement){
      scene.remove(interiorGroup);clearGroupChildren(interiorGroup);
      ({group:interiorGroup,bounds,colliders}=lobby);
      basement=false;lobby=null;
    }
    for(const g of guards)g.rig.root.visible=false;
    roomLight.intensity = 0;
    clearGroupChildren(interiorGroup);
    colliders.length = 0;
    pickups.length = 0;
    exitMarker = null;
    robTarget = null;
  }

  const intMatCache = new Map();
  let unitBoxGeo = null;
  let unitCylGeo = null;

  function getIntMat(color, opts = {}) {
    const key = color + '_' + (opts.emissive || 0) + '_' + (opts.transparent ? 1 : 0);
    if (!intMatCache.has(key)) {
      if (opts.emissive) {
        intMatCache.set(key, new THREE.MeshBasicMaterial({ color: opts.emissive }));
      } else {
        intMatCache.set(key, new THREE.MeshLambertMaterial({
          color,
          transparent: !!opts.transparent,
          opacity: opts.opacity || 1
        }));
      }
    }
    return intMatCache.get(key);
  }

  function addBox(targetGrp, w, h, d, x, y, z, color, addCollider = true, ry = 0, opts = {}) {
    if (!unitBoxGeo) unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    unitBoxGeo.userData.shared=true;
    const mesh = new THREE.Mesh(unitBoxGeo, getIntMat(color, opts));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    if (ry) mesh.rotation.y = ry;
    mesh.castShadow = !opts.emissive;
    mesh.receiveShadow = true;
    targetGrp.add(mesh);
    if (addCollider) {
      const cw = ry ? Math.abs(Math.cos(ry)) * w + Math.abs(Math.sin(ry)) * d : w;
      const cd = ry ? Math.abs(Math.sin(ry)) * w + Math.abs(Math.cos(ry)) * d : d;
      colliders.push({
        minX: x - cw * 0.5,
        maxX: x + cw * 0.5,
        minZ: z - cd * 0.5,
        maxZ: z + cd * 0.5
      });
    }
    return mesh;
  }

  function addCyl(targetGrp, rad, h, x, y, z, color, addCollider = false, opts = {}) {
    if (!unitCylGeo) unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
    unitCylGeo.userData.shared=true;
    const mesh = new THREE.Mesh(unitCylGeo, getIntMat(color, opts));
    mesh.scale.set(rad, h, rad);
    mesh.position.set(x, y, z);
    targetGrp.add(mesh);
    if (addCollider) {
      colliders.push({ minX: x - rad, maxX: x + rad, minZ: z - rad, maxZ: z + rad });
    }
    return mesh;
  }

  function populateLayout(targetGrp, building, rng, mainW, mainD, wallH, wallColor, recordColliders, forPeekOnly = false) {
    const hw = mainW * 0.5;
    const hd = mainD * 0.5;
    const type = building.type;
    const pushBox = (w, h, d, x, y, z, color, col = true, ry = 0, opts = {}) =>
      addBox(targetGrp, w, h, d, x, y, z, color, recordColliders && col, ry, opts);
    const pushCyl = (rad, h, x, y, z, color, col = false, opts = {}) =>
      addCyl(targetGrp, rad, h, x, y, z, color, recordColliders && col, opts);

    // Architectural Baseboards & Overhead Ceiling Light Fixtures across EVERY interior
    pushBox(mainW - 1.0, 0.14, 0.12, 0, 0.07, -hd + 0.52, 0x334155, false);
    for (const sx of [-1, 1]) {
      pushBox(0.12, 0.14, mainD - 1.0, sx * (hw - 0.52), 0.07, 0, 0x334155, false);
    }
    for (let lx = -hw * 0.45; lx <= hw * 0.45; lx += Math.max(4.5, hw * 0.65)) {
      for (let lz = -hd * 0.45; lz <= hd * 0.45; lz += Math.max(4.5, hd * 0.65)) {
        const panelCol = type === 'club' ? 0xe879f9 : (type === 'store' ? 0xf8fafc : 0xfef3c7);
        pushBox(1.4, 0.08, 0.45, lx, wallH - 0.22, lz, 0x1e293b, false, 0, { emissive: panelCol });
      }
    }

    // Reusable dense prop helpers (plants, chairs, framed art, PC workstations, shelves, vending machines)
    const addPlant = (x, z, scale = 1) => {
      pushCyl(0.32 * scale, 0.55 * scale, x, 0.28 * scale, z, 0x7c2d12, true);
      pushCyl(0.28 * scale, 0.05 * scale, x, 0.54 * scale, z, 0x3f2e21, false);
      pushBox(0.55 * scale, 0.75 * scale, 0.55 * scale, x, 0.92 * scale, z, 0x15803d, false, 0.4);
      pushBox(0.45 * scale, 0.65 * scale, 0.45 * scale, x + 0.08, 1.1 * scale, z - 0.06, 0x22c55e, false, 1.1);
    };

    const addChair = (x, z, ry = 0, col = 0x1f2937) => {
      pushBox(0.54, 0.1, 0.54, x, 0.48, z, col, true, ry);
      const bx = x - Math.sin(ry) * 0.23;
      const bz = z - Math.cos(ry) * 0.23;
      pushBox(0.54, 0.56, 0.1, bx, 0.78, bz, col, false, ry);
      pushCyl(0.04, 0.45, x, 0.24, z, 0x94a3b8, false);
      pushBox(0.46, 0.05, 0.46, x, 0.04, z, 0x334155, false, ry);
    };

    const addDeskSet = (x, z, ry = 0, deskCol = 0x5c4033) => {
      pushBox(2.0, 0.08, 0.95, x, 0.76, z, deskCol, true, ry);
      for (const ox of [-0.88, 0.88]) {
        const lx = x + Math.cos(ry) * ox;
        const lz = z - Math.sin(ry) * ox;
        pushBox(0.08, 0.74, 0.85, lx, 0.37, lz, 0x1e293b, false, ry);
      }
      // Monitor + screen glow + keyboard + coffee mug + chair
      const mx = x - Math.sin(ry) * 0.2;
      const mz = z - Math.cos(ry) * 0.2;
      pushBox(0.68, 0.42, 0.06, mx, 1.05, mz, 0x0f172a, false, ry);
      pushBox(0.62, 0.35, 0.02, mx + Math.sin(ry) * 0.03, 1.05, mz + Math.cos(ry) * 0.03, 0x38bdf8, false, ry, { emissive: 0x38bdf8 });
      pushBox(0.44, 0.03, 0.16, x + Math.sin(ry) * 0.18, 0.81, z + Math.cos(ry) * 0.18, 0x334155, false, ry);
      addChair(x + Math.sin(ry) * 0.78, z + Math.cos(ry) * 0.78, ry + Math.PI, 0x1e293b);
    };

    const addWallArt = (x, y, z, w, h, color, ry = 0) => {
      pushBox(w + 0.14, h + 0.14, 0.08, x, y, z, 0x78350f, false, ry);
      pushBox(w, h, 0.04, x + Math.sin(ry) * 0.04, y, z + Math.cos(ry) * 0.04, color, false, ry);
    };

    const addSofa = (x, z, ry = 0, color = 0x475569) => {
      pushBox(2.5, 0.38, 0.95, x, 0.22, z, color, true, ry);
      pushBox(2.5, 0.56, 0.22, x - Math.sin(ry) * 0.37, 0.62, z - Math.cos(ry) * 0.37, color, false, ry);
      for (const sx of [-1.14, 1.14]) {
        pushBox(0.22, 0.42, 0.92, x + Math.cos(ry) * sx, 0.48, z - Math.sin(ry) * sx, color, false, ry);
      }
      // Throw pillows
      for (const px of [-0.7, 0.7]) {
        pushBox(0.42, 0.32, 0.18, x + Math.cos(ry) * px - Math.sin(ry) * 0.18, 0.55, z - Math.sin(ry) * px - Math.cos(ry) * 0.18, 0xf59e0b, false, ry);
      }
    };

    // Decorative rug in lobby/main area
    const rugColors = { bank: 0x14532d, store: 0x0c4a6e, gunshop: 0x7f1d1d, club: 0x3b0764, office: 0x1e3a5f, military_bunker: 0x3b4235 };
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(mainW * 0.46, mainD * 0.30),
      getIntMat(rugColors[type] || 0x7f1d1d)
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.09, Math.min(2.0, hd * 0.25));
    targetGrp.add(rug);

    // Interior back partition wall with wide open doorway (for non-warehouse/club rooms)
    const splitZ = -1.2 + (rng() - 0.5) * 1.4;
    if (type !== 'club' && type !== 'warehouse' && mainD >= 13) {
      const doorGap = 2.8;
      const segW = Math.max(1, hw - doorGap * 0.5 - 0.5);
      pushBox(segW, wallH - 0.18, 0.32, -hw + 0.5 + segW * 0.5, wallH * 0.5, splitZ, wallColor);
      pushBox(segW, wallH - 0.18, 0.32, hw - 0.5 - segW * 0.5, wallH * 0.5, splitZ, wallColor);
      pushBox(doorGap, 0.45, 0.34, 0, wallH - 0.35, splitZ, wallColor, false);
    }

    if(!forPeekOnly){
      // Coved ceiling trim, wall panels, brass picture rails and sconces.
      const warm=type==='house'||type==='apartment';
      for(const side of [-1,1]){
        const x=side*(hw-.6);
        pushBox(.12,.17,mainD-1,x,wallH-.21,0,0x273747,false);
        pushBox(.09,.065,mainD-1,x,1.15,0,warm?0x905032:0xc9a460,false);
        for(let z=-hd+2;z<hd-1;z+=4){
          pushBox(.09,1,1.86,x,.55,z,warm?0x704332:0x334558,false);
          pushBox(.22,.66,.23,x,2.81,z,0x253047,false);
          pushCyl(.15,.45,x-side*.14,2.85,z,0,false,{emissive:warm?0xffd695:0xdaeeff});
        }
      }
      if(warm){
        for(let i=0;i<3;i++){
          const x=hw-4+i*.96;
          pushBox(.91,.86,.48,x,2.22,-hd+.85,0xb77d4a,false);
          pushBox(.06,.22,.06,x+.28,2.13,-hd+1.11,0x2e3540,false);
          pushBox(.84,.58,.03,x,.57,-hd+.79,0xd9bea1,false);
        }
        for(let i=0;i<4;i++)pushCyl(.14,.025,hw-3.75+(i%2)*.36,1.01,-hd+1.05+Math.floor(i/2)*.34,0x131d27);
        pushBox(.7,.045,.38,-hw+3,.45,splitZ+4.2,0xe7dbbc,false,.24);
        pushCyl(.095,.17,-hw+3.68,.52,splitZ+4.2,0x157483);
      }
    }

    if (type === 'bank') {
      // === RESERVE BANK: Marble Columns, Velvet Rope Stanchions, 3 Teller Stations, Manager Glass Office, Massive Steel Vault + Gold Bars ===
      for (const sx of [-1, 1]) {
        pushCyl(0.36, wallH - 0.15, sx * (hw - 2.6), wallH * 0.5, hd * 0.45, 0xe5e7eb, true);
        pushCyl(0.36, wallH - 0.15, sx * (hw - 2.6), wallH * 0.5, 0.4, 0xe5e7eb, true);
        addPlant(sx * (hw - 1.25), hd - 1.6, 1.15);
      }
      // Teller Counter Row across main hall with 3 reinforced glass teller windows + monitors + cash trays!
      const telZ = splitZ + 2.2;
      pushBox(mainW * 0.62, 1.12, 0.95, 0, 0.56, telZ, 0xd6d3d1); // marble base
      pushBox(mainW * 0.64, 0.08, 1.08, 0, 1.14, telZ, 0x334155, false); // granite counter top
      pushBox(mainW * 0.60, 1.35, 0.08, 0, 1.85, telZ + 0.25, 0x93c5fd, false, 0, { transparent: true, opacity: 0.35 }); // bullet glass screen
      for (const tx of [-hw * 0.36, 0, hw * 0.36]) {
        pushBox(0.14, 1.45, 0.25, tx, 1.9, telZ + 0.25, 0xca8a04, false); // brass frame dividers
        pushBox(0.55, 0.36, 0.06, tx + 0.7, 1.38, telZ - 0.15, 0x0f172a, false); // teller monitor
        pushBox(0.5, 0.3, 0.02, tx + 0.7, 1.38, telZ - 0.11, 0x4ade80, false, 0, { emissive: 0x22c55e });
        pushBox(0.45, 0.14, 0.32, tx - 0.5, 1.22, telZ + 0.05, 0x1e293b, false); // cash drawer
      }
      // Velvet Rope Queue Stanchions in front lobby!
      for (const qx of [-2.4, 0, 2.4]) {
        pushCyl(0.06, 0.92, qx, 0.46, telZ + 2.1, 0xeab308, false);
        pushCyl(0.22, 0.06, qx, 0.03, telZ + 2.1, 0xca8a04, false);
      }
      pushBox(4.8, 0.06, 0.06, 0, 0.82, telZ + 2.1, 0x991b1b, false); // red velvet rope
      // Waiting Bench + Brochures Kiosk + Digital Market Ticker
      addSofa(-hw + 2.2, hd - 2.6, Math.PI * 0.5, 0x1e293b);
      pushBox(0.9, 1.25, 0.65, hw - 1.8, 0.62, hd - 2.2, 0x1e3a8a, true);
      addWallArt(-hw + 0.62, 2.3, telZ + 1.2, 2.6, 1.1, 0x064e3b, Math.PI * 0.5);
      addWallArt(hw - 0.62, 2.3, telZ + 1.2, 2.6, 1.1, 0x1e3a8a, -Math.PI * 0.5);

      // Back Area: Manager Office + Heavy Steel Bank Vault Filled With Gold Bricks & Cash Pallets!
      addDeskSet(-hw + 3.0, -hd + 2.5, 0, 0x451a03);
      pushBox(1.2, 1.9, 0.55, -hw + 1.2, 0.95, -hd + 1.1, 0x475569); // filing cabinet
      // Service lift and lobby seating.
      pushBox(4.4,3.6,2.4,1.2,1.8,-hd+1.7,0x243042);
      for(const side of [-1,1]){
        pushBox(1.47,2.8,.14,1.2+side*.76,1.4,-hd+2.98,0x97a6b5,false);
        if(!forPeekOnly){
          for(const z of [6,10])addSofa(side*10,z,side*Math.PI*.5,0x214339);
          for(let k=0;k<3;k++)addDeskSet(side*8,-hd+3+k*3,0,0x5b3a2b);
          for(const z of [4,8,12]){
            pushCyl(.5,wallH,side*6,wallH/2,z,0xe2dccd,true);
            pushCyl(.6,.28,side*6,.14,z,0xba933b);
          }
        }
      }
      pushBox(.72,.25,.12,1.2,3.12,-hd+3,0,false,0,{emissive:0x55eeff});

    } else if (type === 'store') {
      // === 24/7 CONVENIENCE MARKET: Checkout Counter + 4 Stocked Product Gondola Aisles + Refrigerators + ATM ===
      const chkX = -hw + 3.4;
      const chkZ = hd - 3.6;
      pushBox(3.8, 1.02, 0.9, chkX, 0.51, chkZ, 0x0284c7); // front checkout counter
      pushBox(0.9, 1.02, 2.6, chkX + 1.45, 0.51, chkZ - 1.2, 0x0369a1); // L-return counter
      pushBox(0.75, 0.44, 0.55, chkX - 0.5, 1.24, chkZ, 0x1e293b, false); // cash register
      pushBox(0.42, 0.24, 0.04, chkX - 0.5, 1.56, chkZ + 0.1, 0x4ade80, false, 0, { emissive: 0x22c55e }); // register display
      pushBox(0.95, 1.65, 0.75, hw - 1.6, 0.82, hd - 2.0, 0x16a34a); // green ATM machine by door!
      pushBox(0.55, 0.42, 0.05, hw - 1.6, 1.22, hd - 1.6, 0x93c5fd, false, 0, { emissive: 0x38bdf8 });

      // 3 Multi-Shelf Retail Gondola Aisles Packed With Colorful Bottles/Boxes!
      const shelfColors = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xf97316, 0xa855f7];
      const aisleXs = [-1.4, 2.2, hw - 3.2];
      for (let a = 0; a < aisleXs.length; a++) {
        const ax = aisleXs[a];
        if (Math.abs(ax) > hw - 1.6) continue;
        pushBox(0.95, 1.95, 4.4, ax, 0.98, 0.4, 0xe2e8f0);
        for (let tier = 0; tier < 3; tier++) {
          const sy = 0.48 + tier * 0.56;
          pushBox(1.06, 0.06, 4.42, ax, sy, 0.4, 0x64748b, false);
          for (let b = -1.7; b <= 1.7; b += 0.55) {
            const pCol = shelfColors[(Math.abs(Math.round((a + tier) * 7 + b * 3))) % shelfColors.length];
            pushBox(0.32, 0.34, 0.34, ax + 0.35, sy + 0.2, 0.4 + b, pCol, false);
            pushBox(0.32, 0.32, 0.34, ax - 0.35, sy + 0.19, 0.4 + b, shelfColors[(a + tier + 2) % shelfColors.length], false);
          }
        }
      }
      // Illuminated Glass-Front Drink Refrigerators Along Back & Side Walls
      for (let fx = -hw + 2.6; fx <= hw - 2.6; fx += 2.3) {
        pushBox(1.9, 2.3, 0.95, fx, 1.15, -hd + 1.1, 0x1e293b);
        pushBox(1.65, 1.85, 0.12, fx, 1.25, -hd + 1.56, 0xbaf2ff, false, 0, { emissive: 0x38bdf8 });
      }
      // Stockroom crates + manager desk behind partition
      for (let i = 0; i < 4; i++) pushBox(1.05, 0.95, 1.05, -hw + 2.0 + (i % 2) * 1.4, 0.5, splitZ - 1.8 - Math.floor(i / 2) * 1.3, 0x926239);
      addPlant(-hw + 1.4, hd - 1.4, 0.9);

    } else if (type === 'gunshop') {
      // === AMMU-NATION GUN SHOP: Glass Weapon Display Counter, Wall Gun Racks, Ammo Crates & Snack/Gear Rack ===
      const chkX = -hw + 3.6;
      const chkZ = hd - 3.6;
      pushBox(4.4, 1.05, 1.05, chkX, 0.52, chkZ, 0x1f2937); // tactical glass weapon counter
      pushBox(4.2, 0.25, 0.85, chkX, 1.06, chkZ, 0x93c5fd, false, 0, { transparent: true, opacity: 0.35 });
      pushBox(0.75, 0.44, 0.55, chkX + 1.3, 1.24, chkZ, 0x0f172a, false); // cash register
      pushBox(0.42, 0.24, 0.04, chkX + 1.3, 1.56, chkZ + 0.1, 0xfacc15, false, 0, { emissive: 0xeab308 });
      // Weapons inside display case
      for (let wx = -1.4; wx <= 0.6; wx += 0.95) {
        pushBox(0.65, 0.08, 0.22, chkX + wx, 0.98, chkZ, 0x334155, false);
      }
      // Illuminated Wall Gun Racks along back wall!
      for (let rx = -hw + 2.4; rx <= hw - 2.4; rx += 2.6) {
        pushBox(2.1, 2.5, 0.25, rx, 1.5, -hd + 0.72, 0x1e293b);
        pushBox(1.9, 0.1, 0.08, rx, 2.65, -hd + 0.86, 0xef4444, false, 0, { emissive: 0xdc2626 });
        for (let row = 0; row < 3; row++) {
          pushBox(1.45, 0.14, 0.1, rx, 0.95 + row * 0.55, -hd + 0.88, row === 2 ? 0x3f4e32 : 0x0f172a, false);
        }
      }
      // Tactical Armor Stands, Ammo Crates & Snack/Energy Cooler on Right
      for (let i = 0; i < 4; i++) {
        pushBox(1.1, 0.85, 0.95, hw - 2.0 - (i % 2) * 1.4, 0.43, -1.5 + Math.floor(i / 2) * 1.5, 0x3f4e32);
      }
      pushBox(1.5, 2.2, 0.85, hw - 1.5, 1.1, hd - 2.5, 0x0f172a);
      pushBox(1.3, 1.7, 0.12, hw - 1.5, 1.2, hd - 2.05, 0x4ade80, false, 0, { emissive: 0x22c55e });

    } else if (type === 'club') {
      // === NIGHTCLUB & LOUNGE: Glowing Dance Floor, Long Illuminated Bar + Bottle Shelves, DJ Stage, VIP Booths ===
      // Illuminated Neon Checkered Dance Floor in center
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -1; dz <= 2; dz++) {
          const lit = ((dx + dz) & 1) === 0;
          pushBox(1.3, 0.06, 1.3, dx * 1.35, 0.08, dz * 1.35 + 0.8, lit ? 0x1e1b4b : 0x3b0764, false, 0, { emissive: lit ? 0xd946ef : 0x06b6d4 });
        }
      }
      // DJ Booth on Raised Stage at back wall + Dual Subwoofer Speaker Stacks!
      pushBox(6.2, 0.48, 2.8, 0, 0.24, -hd + 1.9, 0x0f172a);
      pushBox(2.6, 1.08, 0.85, 0, 0.95, -hd + 2.5, 0x1e293b);
      pushBox(2.5, 0.12, 0.5, 0, 1.52, -hd + 2.5, 0x06b6d4, false, 0, { emissive: 0x22d3ee }); // glowing DJ controller!
      for (const sx of [-2.4, 2.4]) {
        pushBox(1.1, 2.2, 1.0, sx, 1.35, -hd + 1.9, 0x090d16);
        pushCyl(0.36, 0.15, sx, 1.7, -hd + 1.42, 0x334155, false);
      }
      // Illuminated Long Cocktail Bar + Barstools + Backlit Bottle Wall on left side!
      pushBox(1.1, 1.08, mainD * 0.56, -hw + 2.6, 0.54, -0.4, 0x18181b);
      pushBox(1.18, 0.08, mainD * 0.56, -hw + 2.6, 1.1, -0.4, 0xf472b6, false, 0, { emissive: 0xdb2777 });
      pushBox(0.55, 2.2, mainD * 0.5, -hw + 0.95, 1.1, -0.4, 0x312e81);
      for (let bz = -mainD * 0.24; bz <= mainD * 0.20; bz += 1.25) {
        pushCyl(0.24, 0.72, -hw + 3.65, 0.36, bz, 0xcbd5e1, true);
        pushBox(0.22, 0.36, 0.22, -hw + 1.0, 1.55, bz, (Math.abs(Math.round(bz)) & 1) ? 0x22d3ee : 0xfacc15, false); // liquor bottles
      }
      // VIP Velvet Lounge Booths & Cocktail Tables on right side!
      for (const vz of [-2.8, 1.4]) {
        addSofa(hw - 2.1, vz, -Math.PI * 0.5, 0x701a75);
        pushBox(0.95, 0.65, 1.45, hw - 3.6, 0.34, vz, 0x1e293b);
        pushBox(0.45, 0.12, 0.75, hw - 3.6, 0.7, vz, 0x38bdf8, false, 0, { emissive: 0x0ea5e9 });
      }
      addPlant(-hw + 1.3, hd - 1.5, 1.1);
      addPlant(hw - 1.3, hd - 1.5, 1.1);

    } else if (type === 'office') {
      // === CORPORATE OFFICE: Reception Counter, Waiting Lounge, 4–6 PC Workstations, Boardroom Conference Table, Water Cooler ===
      pushBox(3.4, 1.05, 0.9, -hw + 3.2, 0.52, hd - 3.2, 0x475569); // reception desk
      pushBox(0.65, 0.4, 0.06, -hw + 3.2, 1.28, hd - 3.1, 0x0f172a, false);
      addSofa(hw - 2.6, hd - 2.8, -Math.PI * 0.5, 0x334155);
      pushBox(1.2, 0.42, 0.75, hw - 4.2, 0.21, hd - 2.8, 0x78350f); // coffee table

      // Long Glass Conference Table + 4 Boardroom Chairs in middle/right
      pushBox(2.0, 0.08, 4.4, hw - 3.6, 0.78, splitZ + 2.4, 0x78350f);
      pushBox(1.4, 0.74, 3.2, hw - 3.6, 0.37, splitZ + 2.4, 0x1e293b, false);
      for (const cz of [-1.2, 1.2]) {
        addChair(hw - 2.2, splitZ + 2.4 + cz, -Math.PI * 0.5, 0x0f172a);
        addChair(hw - 5.0, splitZ + 2.4 + cz, Math.PI * 0.5, 0x0f172a);
      }

      // Row of Partitioned Employee PC Workstations in back/left
      addDeskSet(-hw + 2.6, -hd + 2.8, 0, 0x64748b);
      addDeskSet(0.2, -hd + 2.8, 0, 0x64748b);
      addDeskSet(hw - 2.8, -hd + 2.8, 0, 0x64748b);
      // Water Cooler + Printer Copier + Filing Cabinets
      pushBox(0.55, 1.15, 0.55, -hw + 1.2, 0.58, splitZ + 2.2, 0xe2e8f0);
      pushCyl(0.22, 0.55, -hw + 1.2, 1.42, splitZ + 2.2, 0x60a5fa, false, { transparent: true, opacity: 0.7 });
      pushBox(1.3, 1.65, 0.65, -hw + 1.3, 0.82, -hd + 1.1, 0x475569);
      addPlant(-hw + 1.2, hd - 1.5, 1.0);
      addPlant(hw - 1.2, hd - 1.5, 1.0);
      addWallArt(0, 2.2, -hd + 0.62, 3.2, 1.5, 0xf8fafc, 0);

    } else if (type === 'military_bunker' || type === 'warehouse' || type === 'airport_terminal') {
      // === TACTICAL WAREHOUSE / HANGAR / BUNKER: Tall Steel Pallet Racks, Packed Crates, Oil Drums, Workbenches ===
      for (const rx of [-hw + 2.4, hw - 2.4]) {
        pushBox(1.4, 3.2, 5.6, rx, 1.6, -1.0, 0x334155);
        for (let lvl = 0.7; lvl <= 2.4; lvl += 1.2) {
          pushBox(1.1, 0.9, 1.2, rx, lvl, -2.5, 0x926239, false);
          pushBox(1.1, 0.9, 1.2, rx, lvl, 0.4, 0x4d5d44, false);
        }
      }
      // Hazard Oil Drums & Military Weapon Crates
      for (let i = 0; i < 6; i++) {
        const dx = -2.8 + (i % 3) * 2.4;
        const dz = -hd + 2.5 + Math.floor(i / 3) * 2.8;
        if (i % 2 === 0) pushCyl(0.42, 1.15, dx, 0.58, dz, 0xb91c1c, true);
        else pushBox(1.35, 1.05, 1.2, dx, 0.52, dz, 0x3f4e32);
      }
      addDeskSet(0, splitZ + 2.5, 0, 0x475569);
      pushBox(2.8, 0.95, 1.1, 0, 0.48, -hd + 1.8, 0x64748b); // tactical briefing table
      pushBox(2.2, 0.05, 0.85, 0, 0.98, -hd + 1.8, 0x22c55e, false, 0, { emissive: 0x16a34a });

    } else {
      // === HOUSE / APARTMENT LIVING SPACE: Sectional Sofa, TV Media Stand, Full Kitchen + Island, Dining Table, Bedroom ===
      // Living Area (Left Front)
      addSofa(-hw + 3.2, splitZ + 2.6, 0, 0x334155);
      pushBox(1.4, 0.42, 0.85, -hw + 3.2, 0.21, splitZ + 4.2, 0x78350f); // coffee table
      pushBox(2.4, 0.58, 0.65, -hw + 3.2, 0.29, hd - 2.0, 0x27272a); // TV console
      pushBox(1.75, 0.98, 0.08, -hw + 3.2, 1.1, hd - 2.0, 0x09090b, false); // Flatscreen TV
      pushBox(1.62, 0.86, 0.03, -hw + 3.2, 1.1, hd - 2.05, 0x38bdf8, false, 0, { emissive: 0x0284c7 });

      // Full Kitchen & Dining Area (Right Side)
      pushBox(3.6, 0.95, 0.85, hw - 2.8, 0.48, -hd + 1.2, 0xf8fafc); // kitchen counter
      pushBox(3.65, 0.06, 0.9, hw - 2.8, 0.96, -hd + 1.2, 0x1f2937, false); // granite countertop
      pushBox(1.05, 2.15, 0.95, hw - 1.2, 1.08, -hd + 1.2, 0xcbd5e1); // stainless steel refrigerator!
      pushBox(1.9, 0.08, 1.2, hw - 3.0, 0.78, splitZ + 2.6, 0x8b5a2b); // dining table
      for (const ds of [-0.6, 0.6]) {
        addChair(hw - 3.0 + ds, splitZ + 1.85, 0, 0x92400e);
        addChair(hw - 3.0 + ds, splitZ + 3.35, Math.PI, 0x92400e);
      }

      // Master Bedroom Behind Partition (Left Rear)
      pushBox(2.2, 0.52, 2.7, -hw + 2.8, 0.26, -hd + 2.4, 0x1d4ed8); // mattress + duvet
      pushBox(2.2, 0.95, 0.14, -hw + 2.8, 0.55, -hd + 1.0, 0x5c4033, false); // headboard
      pushBox(0.75, 0.18, 0.48, -hw + 2.3, 0.58, -hd + 1.4, 0xf8fafc, false);
      pushBox(0.75, 0.18, 0.48, -hw + 3.3, 0.58, -hd + 1.4, 0xf8fafc, false);
      pushBox(0.6, 0.55, 0.55, -hw + 1.1, 0.28, -hd + 1.3, 0x78350f); // nightstand
      pushCyl(0.18, 0.26, -hw + 1.1, 0.78, -hd + 1.3, 0xfef08a, false, { emissive: 0xfde047 }); // glowing bedside lamp!
      pushBox(1.4, 2.05, 0.68, 0.2, 1.02, -hd + 1.2, 0x5c4033); // wardrobe
      addPlant(-hw + 1.2, hd - 1.5, 0.95);
      addPlant(hw - 1.2, hd - 1.5, 0.95);
      addWallArt(-hw + 0.62, 2.1, splitZ + 2.6, 1.8, 1.1, 0xf59e0b, Math.PI * 0.5);
    }

    if (!forPeekOnly && ROBBABLE_TYPES[type] && !building.robbed) {
      beginJob(type,hw,hd,splitZ,rng);
    }
  }

  function addPickup(type, lx, lz) {
    const colors = { cash: 0x22c55e, health: 0xef4444, armor: 0x3b82f6, ammo: 0xf59e0b };
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.6, 0.6),
      new THREE.MeshBasicMaterial({ color: colors[type] || 0xfacc15 })
    );
    mesh.position.set(lx, 0.85, lz);
    interiorGroup.add(mesh);
    pickups.push({ mesh, lx, lz, type, collected: false });
  }

  function enter(building, player, npcSystem, opts = {}) {
    clearInterior();
    for (const p of peekPool) { p.grp.visible = false; p.buildingId = null; }
    currentBuilding = building;
    active = true;

    const isOpenStorefront = building.type!=='bank' && !!(building.hasWindows && building.w >= 14 && building.d >= 14 && building.h >= 7.5);
    worldSpace = isOpenStorefront;

    const seed = (building.seed ^ 0x4f1bbcdc) | 0;
    const rng = M.createRNG(seed);

    let mainW, mainD, wallH;
    if (worldSpace) {
      mainW = (building.doorSide <= 1) ? building.w : building.d;
      mainD = (building.doorSide <= 1) ? building.d : building.w;
      wallH = 4.2;
      interiorGroup.position.set(building.x, building.baseY, building.z);
      interiorGroup.rotation.set(0, building.doorAngle, 0);
    } else {
      if(building.type==='bank'){
        mainW=36;mainD=32;wallH=6.4;
      }else if (building.type === 'house' || building.type === 'apartment') {
        mainW = 12 + Math.floor(rng() * 3);
        mainD = 11 + Math.floor(rng() * 3);
        wallH = 3.6;
      } else if (building.type === 'military_bunker' || building.type === 'warehouse' || building.type === 'airport_terminal') {
        mainW = 15 + Math.floor(rng() * 4);
        mainD = 13 + Math.floor(rng() * 4);
        wallH = 4.4;
      } else {
        mainW = 13 + Math.floor(rng() * 4);
        mainD = 12 + Math.floor(rng() * 3);
        wallH = 4.0;
      }
      interiorGroup.position.set(0, 0, 0);
      interiorGroup.rotation.set(0, 0, 0);
    }

    const hw = mainW * 0.5;
    const hd = mainD * 0.5;
    bounds = { hw, hd, wallH };
    const wallColor = building.type === 'military_bunker' ? 0x4a5244 : WALL_COLORS[Math.abs(building.seed) % WALL_COLORS.length];

    if (worldSpace) {
      // Real perimeter colliders matching the exterior shell walls while keeping doorway & broken windows passable!
      colliders.push({ minX: -hw, maxX: hw, minZ: -hd, maxZ: -hd + 0.55 }); // back
      colliders.push({ minX: -hw, maxX: -hw + 0.55, minZ: -hd, maxZ: hd }); // left
      colliders.push({ minX: hw - 0.55, maxX: hw, minZ: -hd, maxZ: hd });   // right
      // Front wall segments leaving open doorway [-1.5, +1.5] passable
      colliders.push({ minX: -hw, maxX: -1.5, minZ: hd - 0.55, maxZ: hd + 0.1 });
      colliders.push({ minX: 1.5, maxX: hw, minZ: hd - 0.55, maxZ: hd + 0.1 });
    } else {
      const floorTex = GTA.Textures.getInteriorFloor(Math.floor(rng() * 4));
      floorTex.repeat.set(mainW / 3, mainD / 3);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(mainW, mainD), new THREE.MeshLambertMaterial({ map: floorTex }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      interiorGroup.add(floor);
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(mainW, mainD), new THREE.MeshLambertMaterial({ color: 0x2a2f3a, side: THREE.DoubleSide }));
      ceil.rotation.x = Math.PI / 2;
      ceil.position.y = wallH;
      interiorGroup.add(ceil);
      interiorGroup.add(new THREE.AmbientLight(0xffffff, 0.78));

      addBox(interiorGroup, mainW, wallH, 0.5, 0, wallH * 0.5, -hd, wallColor);
      addBox(interiorGroup, 0.5, wallH, mainD, -hw, wallH * 0.5, 0, wallColor);
      addBox(interiorGroup, 0.5, wallH, mainD, hw, wallH * 0.5, 0, wallColor);
      addBox(interiorGroup, mainW, 1.05, 0.45, 0, 0.525, hd, wallColor);
      addBox(interiorGroup, mainW, 1.2, 0.45, 0, wallH - 0.6, hd, wallColor);
      colliders.push({ minX: -hw, maxX: hw, minZ: hd - 0.25, maxZ: hd + 0.25 });

      const glassMat = new THREE.MeshStandardMaterial({ color: 0xbaf2ff, transparent: true, opacity: 0.28, metalness: 0.6, roughness: 0.1 });
      const winW = Math.max(1.5, hw - 2.9);
      for (const sx of [-1, 1]) {
        if (opts.viaWindow && sx > 0) continue;
        const pane = new THREE.Mesh(new THREE.BoxGeometry(winW, wallH - 2.25, 0.08), glassMat);
        pane.position.set(sx * (1.1 + winW * 0.5), 1.05 + (wallH - 2.25) * 0.5, hd);
        interiorGroup.add(pane);
      }
    }

    populateLayout(interiorGroup, building, rng, mainW, mainD, wallH, wallColor, true, false);

    // Spawn 2-3 pickups
    const pTypes = ['health', 'armor', 'ammo'];
    for (let i = 0; i < 3; i++) {
      const pt = building.type === 'military_bunker' && i === 0 ? 'armor' : pTypes[Math.floor(rng() * pTypes.length)];
      addPickup(pt, (rng() - 0.5) * (mainW - 5), -hd + 2.2 + rng() * (mainD - 5));
    }

    exitPos = { x: 0, z: hd - 1.3 };
    exitMarker = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.0, 1.8, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    exitMarker.position.set(exitPos.x, 0.9, hd - 0.9);
    interiorGroup.add(exitMarker);

    if (worldSpace) {
      if (!opts.keepPos) {
        const enterPt = localToWorld(building, 0, hd - 2.6);
        player.x = enterPt.x;
        player.z = enterPt.z;
        player.y = building.baseY;
        player.yaw = building.doorAngle + Math.PI;
      }
      // Keep entire real exterior visible through glass windows!
      GTA.World.setExteriorVisible(true);
    } else {
      player.x = 0;
      player.y = 0;
      player.z = hd - 3.6;
      player.yaw = Math.PI;
      GTA.World.setExteriorVisible(false);
      scene.background = new THREE.Color(0x0b0e14);
      if (scene.fog) scene.fog.density = 0.004;
    }
    player.vx = 0; player.vy = 0; player.vz = 0;
    roomLight.position.copy(interiorGroup.position);
    roomLight.position.y += wallH - (worldSpace ? 0.7 : 0.6);
    roomLight.color.setHex(building.type === 'club' ? 0xd946ef : 0xfff3d6);
    roomLight.distance = worldSpace ? 32 : 40;
    roomLight.intensity = worldSpace ? 0.9 : 1.25;
    interiorGroup.visible = true;

    if (npcSystem) {
      const count = 2 + Math.floor(rng() * 3);
      npcSystem.spawnInteriorNPCs(count, mainW, mainD, building.type === 'military_bunker', worldSpace ? building : null);
    }

    if (opts.viaWindow && GTA.HUD) {
      GTA.HUD.showToast('SMASHED THROUGH WINDOW!', 2.6);
      GTA.HUD.showDialogue('Clerk: "WHAT THE— SOMEBODY JUST CRASHED THROUGH THE GLASS!"', 3.4);
    }
    GTA.Audio.playDoor();
  }

  function exit(player, npcSystem, skipTeleport = false) {
    if (!active || !currentBuilding) return;
    const b = currentBuilding;
    const escaped=robTarget&&robTarget.index===robTarget.stages.length&&!player.dead&&!basement&&
      (skipTeleport||isNearExit(player.x,player.z));
    if(escaped){
      b.robbed=true;player.cash+=robTarget.amount;
      GTA.HUD.showToast('Escaped • +$'+robTarget.amount.toLocaleString(),3);
    }
    const wasWorld = worldSpace;
    active = false;
    worldSpace = false;
    interiorGroup.visible = false;
    clearInterior();
    GTA.World.setExteriorVisible(true);
    if (!wasWorld && scene.fog) scene.fog.density = 0.00014;

    if (!skipTeleport) {
      player.x = b.doorX + Math.sin(b.doorAngle) * 2.4;
      player.z = b.doorZ + Math.cos(b.doorAngle) * 2.4;
      player.y = b.doorY;
      player.vx = 0;
      player.vy = 0;
      player.vz = 0;
      player.yaw = b.doorAngle;
    }

    if (npcSystem) npcSystem.clearInteriorNPCs();
    currentBuilding = null;
    GTA.Audio.playDoor();
    return !!escaped;
  }

  // Render furnished 3D peek-in interiors for the 3 nearest storefronts so looking IN from street shows real rooms!
  function updatePeekRooms(px, pz) {
    if (active) {
      for (const p of peekPool) { p.grp.visible = false; p.buildingId = null; }
      return;
    }
    const near = GTA.World.getBuildingsNear(px, pz, 55).filter(
      b => !b.collapsed && b.hasWindows && b.w >= 14 && b.d >= 14 && b.h >= 7.5
    );
    near.sort((a, b) => M.dist2D(px, pz, a.x, a.z) - M.dist2D(px, pz, b.x, b.z));

    // Preserve furnished rooms when only their distance ranking changes.
    const wanted = near.slice(0, peekPool.length);
    for (const slot of peekPool) {
      slot.grp.visible = wanted.some(b => b.id === slot.buildingId);
    }
    for (const b of wanted) {
      if (peekPool.some(slot => slot.buildingId === b.id)) continue;
      const slot = peekPool.find(slot => !slot.grp.visible);
      slot.grp.visible = true;
      slot.buildingId = b.id;
      clearGroupChildren(slot.grp);
      slot.grp.position.set(b.x, b.baseY, b.z);
      slot.grp.rotation.set(0, b.doorAngle, 0);
      const mw = (b.doorSide <= 1) ? b.w : b.d;
      const md = (b.doorSide <= 1) ? b.d : b.w;
      const rng = M.createRNG((b.seed ^ 0x4f1bbcdc) | 0);
      const wCol = WALL_COLORS[Math.abs(b.seed) % WALL_COLORS.length];
      populateLayout(slot.grp, b, rng, mw, md, 4.2, wCol, false, true);
      break; // Furnish at most one new storefront per frame.
    }
  }

  function resolveCollision(x, z, radius) {
    let lx = x, lz = z;
    if (worldSpace && currentBuilding) {
      const loc = worldToLocal(currentBuilding, x, z);
      lx = loc.x; lz = loc.z;
    }

    for (const c of colliders) {
      const nearX = M.clamp(lx, c.minX, c.maxX);
      const nearZ = M.clamp(lz, c.minZ, c.maxZ);
      const dx = lx - nearX;
      const dz = lz - nearZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius) {
        const d = Math.sqrt(dSq);
        if (d > 0.0001) {
          const push = radius - d;
          lx += (dx / d) * push;
          lz += (dz / d) * push;
        } else {
          const dL = Math.abs(lx - c.minX);
          const dR = Math.abs(c.maxX - lx);
          const dT = Math.abs(lz - c.minZ);
          const dB = Math.abs(c.maxZ - lz);
          const minD = Math.min(dL, dR, dT, dB);
          if (minD === dL) lx = c.minX - radius;
          else if (minD === dR) lx = c.maxX + radius;
          else if (minD === dT) lz = c.minZ - radius;
          else lz = c.maxZ + radius;
        }
      }
    }

    if (worldSpace && currentBuilding) {
      return localToWorld(currentBuilding, lx, lz);
    }
    return { x: lx, z: lz };
  }

  // Flood a half-metre grid from the entrance. Generated furniture varies by
  // seed, so interaction points and security paths use the same walkable cells.
  function walkMap(x,z){
    const w=Math.ceil(bounds.hw*4),h=Math.ceil(bounds.hd*4),n=w*h;
    const open=new Uint8Array(n),queue=new Int32Array(n),next=new Int32Array(n);
    const X=i=>(i%w)/2-bounds.hw,Z=i=>Math.floor(i/w)/2-bounds.hd;
    const steps=[1,-1,w,-w];
    for(let i=0;i<n;i++){
      const u=X(i),v=Z(i);
      if(Math.abs(u)>bounds.hw-1||Math.abs(v)>bounds.hd-1)continue;
      open[i]=!colliders.some(c=>u>c.minX-.47&&u<c.maxX+.47&&v>c.minZ-.47&&v<c.maxZ+.47);
    }
    function nearest(x,z,reachable=true){
      let best=-1,d=Infinity;
      for(let i=0;i<n;i++){
        if(!open[i]||reachable&&next[i]<0)continue;
        const r=(X(i)-x)**2+(Z(i)-z)**2;
        if(r<d){best=i;d=r;}
      }
      return best;
    }
    function flood(i){
      next.fill(-1);
      if(i<0)return;
      queue[0]=i;next[i]=i;
      let end=1;
      for(let j=0;j<end;j++)for(const step of steps){
        const b=queue[j]+step;
        if(open[b]&&next[b]<0){queue[end++]=b;next[b]=queue[j];}
      }
    }
    flood(nearest(x,z,false));
    return {X,Z,next,nearest,flood};
  }

  let basement=false, lobby=null;
  const guards=[];
  function beginJob(type,hw,hd,splitZ,rng){
    const bank=type==='bank',home=type==='house'||type==='apartment';
    const shop=type==='store'||type==='gunshop';
    const stages=[];
    const step=(name,x,z,action='search')=>stages.push({name,x,z,action});
    if(bank){
      step('Search the teller station',0,splitZ+3.4);
      step('Recover the lift pass',-hw+3,-hd+4);
      step('Unlock the service lift',1.2,-hd+4,'lock');
      step('Ride down to B1',1.2,-hd+4,'down');
      step('Align the vault seals',0,1.4,'lock');
      step('Pack the cash bundles',-5,-5,'cash');
      step('Collect the bullion',5,-5,'gold');
      step('Return to the lobby',0,8,'up');
    }else if(home){
      step('Search the media cabinet',-hw+3,hd-2.8);
      step('Open the wardrobe case',.2,-hd+2.3,'lock');
      step('Bag the jewelry',-hw+1.2,-hd+2.2);
    }else if(shop){
      step('Inspect the checkout',-hw+3.4,hd-2.5);
      step('Release the register seal',-hw+3.4,hd-2.5,'lock');
      step('Collect the reserve till',hw-2,-hd+2.4);
    }else{
      const club=type==='club',office=type==='office';
      step(club?'Search the DJ booth':office?'Search reception':'Inspect the shipping manifest',
        club?0:-hw+3,club?-hd+3.7:hd-2.5);
      step(club?'Open the VIP case':office?'Unlock the archives':'Release the cargo seal',-hw+2,-hd+2.6,'lock');
      step(club?'Collect the takings':office?'Take the payroll pouch':'Load the shipment',hw-2,club?hd-2:-hd+2.6);
    }
    // Give each non-bank final objective a visible, removable valuables case.
    if(!bank){
      const t=stages[2];
      if(!home)t.z=t.z<0?-hd+.94:hd-.94;
      const x=home?-hw+1.1:t.x,z=home?-hd+1.3:t.z;
      const y=home ? .66 : 1.09;
      if(!home)addBox(interiorGroup,1.1,.96,.68,x,.48,z,0x344252);
      t.props=[
        addBox(interiorGroup,.61,.19,.37,x,y,z,home?0x752844:0x142337,false),
        addBox(interiorGroup,.13,.08,.045,x,y,z+.19,0xe6bf69,false)
      ];
    }
    const marker=new THREE.Mesh(new THREE.TorusGeometry(.67,.06,6,32),getIntMat(0, {emissive:0xffcc55}));
    marker.rotation.x=Math.PI/2;interiorGroup.add(marker);
    robTarget={stages,index:0,marker,bank,alarm:false,elapsed:0,pins:0,working:false,
      amount:Math.floor(bank?4600+rng()*3400:home?300+rng()*650:650+rng()*850),
      map:walkMap(0,hd-2),pathTime:0};
    placeObjective();
  }
  function placeObjective(){
    const j=robTarget,t=j.stages[j.index];
    j.working=false;j.elapsed=j.pins=0;
    j.marker.visible=!!t;
    if(!t)return;
    const cell=j.map.nearest(t.x,t.z);
    j.x=j.map.X(cell);j.z=j.map.Z(cell);
    j.marker.position.set(j.x,.17,j.z);
  }

  function changeFloor(player,down){
    const j=robTarget;
    if(down){
      lobby={group:interiorGroup,colliders,bounds};
      interiorGroup.visible=false;
      interiorGroup=new THREE.Group();scene.add(interiorGroup);
      interiorGroup.userData.batchFurniture=true;
      bounds={hw:12,hd:10,wallH:4.2};colliders=[];
      GTA.NPCs.clearInteriorNPCs();
      const box=(...args)=>addBox(interiorGroup,...args);
      interiorGroup.add(new THREE.AmbientLight(0xddeeff,.85));
      box(24,.2,20,0,-.1,0,0x536272,false);
      box(24,.2,20,0,4.2,0,0x263445,false);
      for(const side of [-1,1]){
        box(24,4.2,.4,0,2.1,side*10,0x334659);
        box(.4,4.2,20,side*12,2.1,0,0x334659);
        box(10,4.2,.6,side*7,2.1,0,0x526779);
        box(.3,4,.8,side*2,2,0,0xd5b36a);
        box(3,.9,1.6,side*5,.45,-6,0x142031);
        for(let x=-9;x<=9;x+=3)box(1.9,.08,.4,x,4,side*5,0,false,0,{emissive:0xe0f3ff});
        for(let z=-8;z<=7;z+=3){
          box(1.2,3.3,2.8,side*11,1.65,z,0x1c293b);
          for(let y=.45;y<3.3;y+=.62){
            box(.1,.56,2.64,side*10.36,y,z,0x8497ab,false);
            box(.12,.09,.44,side*10.28,y,z,0xd9bd71,false);
          }
        }
      }
      j.loot={cash:[],gold:[]};
      for(let i=0;i<15;i++)for(const key of ['cash','gold']){
        const x=(key==='cash'?-5:5)+(i%5-2)*.52,z=-6+(Math.floor(i/5)-1)*.44;
        j.loot[key].push(box(.46,.26,.38,x,1.03,z,key==='cash'?0x47a578:0xffbb27,false));
      }
      box(3,3.4,.25,0,1.7,9.7,0x8798a8);
      box(.06,3.4,.29,0,1.7,9.7,0x233448,false);
      // Keep the gate collider last for removal when the seals open.
      j.gate=box(4,4,.55,0,2,0,0x172431);
      j.gateCollider=colliders[colliders.length-1];
      j.wheel=addCyl(interiorGroup,1.24,.27,0,1.9,.38,0xc6a054);
      j.wheel.rotation.x=Math.PI/2;
      j.hardware=[j.gate,j.wheel];
      const disc=(x,y,z,r,color)=>{
        const part=addCyl(interiorGroup,r,.09,x,y,z,color);
        part.rotation.x=Math.PI/2;j.hardware.push(part);
      };
      disc(0,1.9,.56,1.1,0x334455);
      disc(0,1.9,.64,.84,0x73899a);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        disc(.98*Math.cos(a),1.9+.98*Math.sin(a),.64,.057,0xd4e2ef);
        if(i%2===0){
          const spoke=box(.71,.078,.12,.37*Math.cos(a),1.9+.37*Math.sin(a),.76,0x17212e,false);
          spoke.rotation.z=a;j.hardware.push(spoke);
        }
      }
      disc(0,1.9,.85,.22,0xc6a054);
      for(const side of [-1,1]){
        for(let i=0;i<5;i++){
          const x=side*(3+i*1.7);
          box(1.57,3.26,.13,x,1.96,.35,0x243649,false);
          box(1.44,3.1,.14,x,1.96,.38,0x42586b,false);
          box(1.42,.07,.15,x,1.06,.4,0xc6a054,false);
        }
        for(const y of [.72,2,3.28]){
          j.hardware.push(box(.41,.32,.23,side*1.76,y,.4,0x8899aa,false));
        }
        box(.54,.87,.26,side*2.68,1.48,.63,0x121e32,false);
        box(.39,.18,.08,side*2.68,1.69,.78,0,false,0,{emissive:0x60f2ff});
        for(let n=0;n<9;n++)box(.085,.07,.06,side*2.68+(n%3-1)*.13,1.2+Math.floor(n/3)*.12,.78,0xbfcdda,false);
        for(let i=0;i<10;i++)box(.095,.014,.61,side*1.95,.012,i+.25,0xe1ad44,false);
        box(.24,.24,19,side*3.8,3.88,0,0x142233,false);
      }
      for(let i=-9;i<10;i+=2)box(23,.01,.032,0,.007,i,0x293c51,false);
    }else{
      scene.remove(interiorGroup);
      clearGroupChildren(interiorGroup);
      ({group:interiorGroup,bounds,colliders}=lobby);
      interiorGroup.visible=true;lobby=null;
    }
    basement=down;
    player.x=down?0:1.2;player.z=down?7:-bounds.hd+4;
    player.y=player.vx=player.vy=player.vz=0;
    player.yaw=down?Math.PI:0;
    interiorGroup.add(j.marker);
    j.map=walkMap(player.x,player.z);
    j.pathTime=0;
    roomLight.position.y=bounds.wallH-.65;
    if(j.alarm)deployGuards();
    GTA.HUD.showToast(down?'B1 • Reserve vault':'Ground floor • Reach the blue exit');
  }
  function deployGuards(){
    const map=robTarget.map;
    for(let i=0;i<2;i++){
      if(!guards[i]){
        const rig=GTA.Character.createHumanoid({role:'cop',rng:M.createRNG(81+i)});
        scene.add(rig.root);guards.push({rig});
      }
      const g=guards[i],p=g.rig.root;
      const c=map.nearest((i?1:-1)*(bounds.hw-3),basement?2:-6);
      p.position.set(map.X(c),0,map.Z(c));p.visible=true;
      g.cell=c;g.cool=1.5;g.stunned=0;
    }
  }
  function hitSecurity(p,dt){
    if(!active||!robTarget?.bank||!robTarget.alarm||p.owner!=='player')return false;
    const dx=p.vx*dt,dz=p.vz*dt;
    for(const g of guards){
      const pos=g.rig.root.position;
      const t=M.clamp(((p.x-pos.x)*dx+(p.z-pos.z)*dz)/(dx*dx+dz*dz||1),0,1);
      const y=p.y-p.vy*dt*t;
      if(y<0||y>1.9||Math.hypot(p.x-dx*t-pos.x,p.z-dz*t-pos.z)>.55)continue;
      g.stunned=4;g.cool=5;
      return true;
    }
    return false;
  }
  function chase(dt,player){
    const j=robTarget,map=j.map;
    if((j.pathTime-=dt)<=0){
      map.flood(map.nearest(player.x,player.z));j.pathTime=.28;
    }
    for(const g of guards){
      const root=g.rig.root,p=root.position;
      g.cool-=dt;
      if((g.stunned-=dt)>0){
        GTA.Character.updateAnimation(g.rig,dt,{state:'tumble',speed:0,grounded:true});
        continue;
      }
      const d=Math.hypot(player.x-p.x,player.z-p.z);
      const c=g.cell,dx=map.X(c)-p.x,dz=map.Z(c)-p.z,len=Math.hypot(dx,dz);
      const moving=d>1.05;
      if(moving){
        const step=Math.min(len,dt*3.25);
        p.x+=dx*step/(len||1);p.z+=dz*step/(len||1);
        if(len<=step&&map.next[c]>=0)g.cell=map.next[c];
        if(len)root.rotation.y=Math.atan2(dx,dz);
      }else if(g.cool<=0){
        player.takeDamage(9);g.cool=1.35;
        GTA.HUD.showToast('Security hit • Keep moving',.8);
      }
      GTA.Character.updateAnimation(g.rig,dt,{state:moving?'run':'idle',speed:moving?3.25:0,grounded:true});
    }
  }
  function distance(player){
    const p=worldSpace?worldToLocal(currentBuilding,player.x,player.z):player;
    return Math.hypot(p.x-robTarget.x,p.z-robTarget.z);
  }
  function completeStep(player){
    const j=robTarget,action=j.stages[j.index].action;
    for(const prop of j.stages[j.index].props||[])prop.visible=false;
    if(action==='down'||action==='up')changeFloor(player,action==='down');
    if(action==='lock'&&basement){
      for(const part of j.hardware)part.visible=false;
      colliders.splice(colliders.indexOf(j.gateCollider),1);
      j.map=walkMap(player.x,player.z);
    }
    if(j.loot?.[action])for(const stack of j.loot[action])stack.visible=false;
    j.index++;
    placeObjective();
    GTA.Audio.playPickup();
  }
  const dial=j=>Math.round(6+6*Math.cos(j.elapsed*(2.5+j.pins*.42)));
  function startRobbery(player,addCrime){
    const j=robTarget,t=j?.stages[j.index];
    if(!active||!t||player.dead||distance(player)>1.65)return false;
    if(!j.alarm){
      j.alarm=true;
      addCrime(j.bank?3:2);
      if(j.bank)deployGuards();
      GTA.HUD.showToast(j.bank?'Silent alarm • Security responding':'Alarm triggered • Police notified');
    }
    if(!j.working){j.working=true;j.elapsed=0;GTA.Audio.playDoor();return true;}
    if(t.action!=='lock')return false;
    if(Math.abs(dial(j)-6)<=1){
      if(++j.pins===(j.bank?3:2))completeStep(player);
      else {j.elapsed=0;GTA.Audio.playPickup();}
    }else{
      j.pins=Math.max(0,j.pins-1);
      GTA.HUD.showToast('Seal slipped • Match the center',.75);
    }
    return true;
  }

  function update(dt, timeSec, player, onPickup, addCrime) {
    if (!active) return;
    if (exitMarker) exitMarker.rotation.y = timeSec * 2.0;

    const pLoc = worldSpace && currentBuilding ? worldToLocal(currentBuilding, player.x, player.z) : { x: player.x, z: player.z };

    // Auto-exit smoothly when player physically walks back out through open front doorway!
    if (worldSpace && currentBuilding && pLoc.z > bounds.hd + 1.15) {
      exit(player, GTA.NPCs, true);
      return;
    }

    if(!basement)for (const p of pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y += dt * 2.5;
      p.mesh.position.y = 0.85 + Math.sin(timeSec * 4) * 0.14;
      if (M.dist2D(pLoc.x, pLoc.z, p.lx, p.lz) < 1.55) {
        p.collected = true;
        p.mesh.visible = false;
        GTA.Audio.playPickup();
        if (onPickup) onPickup(p.type);
      }
    }

    const j=robTarget;
    if(!j||player.dead)return;
    if(j.bank&&j.alarm)chase(dt,player);
    const t=j.stages[j.index];
    if(!t)return;
    j.marker.position.y=.17+.05*Math.sin(timeSec*4);
    if(!j.working)return;
    if(distance(player)>1.85){j.working=false;j.elapsed=0;return;}
    j.elapsed+=dt;
    if(t.action!=='lock'&&j.elapsed>=1.25)completeStep(player);
  }

  function isNearExit(x,z){
    if(!active||basement)return false;
    const p=worldSpace?worldToLocal(currentBuilding,x,z):{x,z};
    return M.dist2D(p.x,p.z,exitPos.x,exitPos.z)<2.6;
  }

  function getRobPrompt(player){
    const j=robTarget;
    if(!active||!j||player.dead)return '';
    const t=j.stages[j.index];
    if(!t)return 'Carrying $'+j.amount+' • Reach the blue exit [F] to collect';
    const d=distance(player);
    if(!j.alarm&&isNearExit(player.x,player.z)&&d>1.65)return '';
    const label=(basement?'B1 • ':'')+(j.index+1)+'/'+j.stages.length+'  '+t.name;
    if(!j.working)return label+(d<=1.65?'  [R]':' • Gold ring '+Math.ceil(d)+' m');
    if(t.action==='lock'){
      const n=dial(j),track='-----[===]-----'.split('');
      track[n+1]='◆';
      return '[R] Match center  '+track.join('')+'  '+j.pins+'/'+(j.bank?3:2)+(Math.abs(n-6)<=1?'  NOW':'');
    }
    return label+' • '+Math.floor(j.elapsed*80)+'%';
  }

  function isShop() {
    return active && currentBuilding && (currentBuilding.type === 'gunshop' || currentBuilding.type === 'store');
  }

  function getShopPrompt() {
    if (!isShop()) return '';
    return currentBuilding.type === 'gunshop'
      ? 'PRESS [B] TO BUY GUNS, AMMO & GEAR'
      : 'PRESS [B] TO BUY SNACKS, ENERGY & SUPPLIES';
  }

  return {
    init,
    enter,
    exit,
    updatePeekRooms,
    startRobbery,hitSecurity,
    getRobPrompt,
    isShop,
    getShopPrompt,
    localToWorld,
    worldToLocal,
    isActive: () => active,
    isWorldSpace: () => worldSpace,
    getActiveBuildingId: () => (active && currentBuilding) ? (basement?currentBuilding.id+':B1':currentBuilding.id) : null,
    getFloorY: () => (active && worldSpace && currentBuilding) ? currentBuilding.baseY : 0,
    getBuilding: () => currentBuilding,
    getBounds: () => bounds,
    resolveCollision,
    update,
    isNearExit
  };
})();
