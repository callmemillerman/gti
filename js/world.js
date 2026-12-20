// 10x10 Mile Open-World Island (16,093.4m x 16,093.4m)
// Realistic multi-lane roads, zebra crosswalks, synchronized 3D traffic lights, road signs,
// street props, long-range skyline & terrain LOD, airport & hidden Fort Zancudo military base

window.GTA = window.GTA || {};

GTA.World = (function () {
  const M = GTA.Math;

  const ISLAND_HALF = 8046.7; // 10 miles = 16,093.4m
  const BLOCK_SIZE = 160;
  const ROAD_WIDTH = 24;
  const SIDEWALK_WIDTH = 4.2;
  const CITY_GROUND_Y = 2.5;
  const windTime = {value:0};
  const windMaterials = new WeakSet();
  function windGrass(mat) {
    if (windMaterials.has(mat)) return;
    windMaterials.add(mat);
    // Grass and shrubs are merged in world coordinates at the same lawn level.
    mat.customProgramCacheKey = () => 'lawn-tracks';
    mat.onBeforeCompile = shader => GTA.Grass.bend(shader,false);
    mat.needsUpdate = true;
  }
  const CHUNK_SIZE = 512;

  const AIRPORT_BOUNDS = { minX: -6600, maxX: -2800, minZ: 4500, maxZ: 6300 };
  const MILITARY_BASE = {
    cx: 4600,
    cz: 1800,
    radius: 540,
    groundY: 28,
    discovered: false
  };
  const ALPINE_LAKE = { cx: 3100, cz: -3400, rx: 520, rz: 420, waterY: 36 };

  function sampleCatmullRom(pts, subs = 14) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 0; s < (i === pts.length - 2 ? subs + 1 : subs); s++) {
        const t = s / subs;
        const t2 = t * t, t3 = t2 * t;
        const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        const z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
        out.push({ x, z });
      }
    }
    return out;
  }

  const RAW_CURVED_SPECS = [
    {
      id: 'senora_fwy', kind: 'highway', halfW: 14, subs: 12,
      pts: [
        { x: -1440, z: -4320 }, { x: -200, z: -4500 }, { x: 1100, z: -3900 },
        { x: 2250, z: -3400 }, { x: 3800, z: -2600 }, { x: 4850, z: -1200 },
        { x: 5100, z: 350 }, { x: 4300, z: 1600 }, { x: 3450, z: 2950 },
        { x: 2050, z: 3700 }, { x: 450, z: 3350 }, { x: -1440, z: 2880 }
      ]
    },
    {
      id: 'great_ocean_hwy', kind: 'highway', halfW: 13, subs: 12,
      pts: [
        { x: -4960, z: 4320 }, { x: -6400, z: 3400 }, { x: -7350, z: 1650 },
        { x: -7550, z: -200 }, { x: -7250, z: -2200 }, { x: -6350, z: -4350 },
        { x: -4600, z: -5850 }, { x: -2500, z: -6100 }, { x: -600, z: -5350 },
        { x: 1100, z: -3900 }
      ]
    },
    {
      id: 'vinewood_hills_w', kind: 'mountain_road', halfW: 9.5, subs: 12,
      pts: [
        { x: -4800, z: -3520 }, { x: -5650, z: -4400 }, { x: -4950, z: -5400 },
        { x: -4600, z: -5850 }
      ]
    },
    {
      id: 'vinewood_hills_e', kind: 'mountain_road', halfW: 9.5, subs: 12,
      pts: [
        { x: -2240, z: -3520 }, { x: -1650, z: -4650 }, { x: -1750, z: -5300 },
        { x: -1350, z: -6200 }, { x: 150, z: -5900 }, { x: 1100, z: -4600 },
        { x: 2250, z: -3400 }
      ]
    },
    {
      id: 'tataviam_pass', kind: 'mountain_road', halfW: 10, subs: 12,
      pts: [
        { x: -800, z: -800 }, { x: 950, z: -1350 }, { x: 2150, z: -650 },
        { x: 3150, z: -1350 }, { x: 4050, z: -850 }, { x: 4650, z: -1950 },
        { x: 3800, z: -2600 }
      ]
    },
    {
      id: 'palomino_trail', kind: 'dirt_trail', halfW: 7.5, subs: 12,
      pts: [
        { x: 2250, z: -3400 }, { x: 3450, z: -4550 }, { x: 5150, z: -4450 },
        { x: 6150, z: -2750 }, { x: 5750, z: -900 }, { x: 6350, z: 1100 },
        { x: 5250, z: 2950 }, { x: 3600, z: 4350 }, { x: 2050, z: 3700 }
      ]
    },
    {
      id: 'chiliad_switchback', kind: 'dirt_trail', halfW: 7.5, subs: 12,
      pts: [
        { x: 1100, z: -3900 }, { x: 1850, z: -5050 }, { x: 750, z: -5850 },
        { x: 2250, z: -6450 }, { x: 3650, z: -5650 }, { x: 2950, z: -4550 },
        { x: 3450, z: -4550 }
      ]
    },
    {
      id: 'downtown_diag', deck:23, isElevated:true, kind: 'boulevard', halfW: 11, subs: 10,
      pts: [
        { x: -4640, z: -2880 }, { x: -3450, z: -1650 }, { x: -2450, z: -650 },
        { x: -1650, z: 450 }, { x: -1150, z: 1650 }, { x: -480, z: 2720 }
      ]
    },
    {
      id: 'vespucci_curve', deck:23, isElevated:true, kind: 'boulevard', halfW: 11, subs: 10,
      pts: [
        { x: -5760, z: -640 }, { x: -6090, z: 550 }, { x: -5850, z: 1850 },
        { x: -5150, z: 3150 }, { x: -4640, z: 4320 }
      ]
    },
    {
      id: 'olympic_clover_w', kind: 'highway', halfW: 8.5, subs: 12, isElevated: true,
      pts: [
        { x: -1620, z: -1600 }, { x: -1580, z: -1880 }, { x: -1280, z: -1940 },
        { x: -1020, z: -1780 }, { x: -1280, z: -1320 }
      ]
    },
    {
      id: 'olympic_clover_e', kind: 'highway', halfW: 8.5, subs: 12, isElevated: true,
      pts: [
        { x: -1090, z: -1600 }, { x: -980, z: -1320 }, { x: -1280, z: -1260 },
        { x: -1540, z: -1420 }, { x: -1280, z: -1880 }
      ]
    },
    {
      id: 'rockford_boulevard', deck:33, isElevated:true, kind: 'boulevard', halfW: 11, subs: 10,
      pts: [
        { x: -5920, z: -1440 }, { x: -5050, z: -1950 }, { x: -3950, z: -2250 },
        { x: -2650, z: -2450 }, { x: -1150, z: -2650 }, { x: -960, z: -3200 }
      ]
    },
    {
      id: 'east_los_santos_arc', deck:23, isElevated:true, kind: 'boulevard', halfW: 11, subs: 10,
      pts: [
        { x: -800, z: -3520 }, { x: -320, z: -1450 }, { x: -420, z: 250 },
        { x: -650, z: 1850 }, { x: -960, z: 3360 }
      ]
    },
    {
      id: 'chumash_connector', kind: 'mountain_road', halfW: 9.5, subs: 10,
      pts: [
        { x: -7250, z: -2200 }, { x: -6250, z: -2750 }, { x: -5350, z: -3450 },
        { x: -4800, z: -3520 }
      ]
    }
  ];

  const slips=[
    ['Market',23,[[-3450,-1650],[-3375,-1520],[-3350,-1340],[-3200,-1120]]],
    ['La Mesa',23,[[-1650,450],[-1710,300],[-1810,160],[-1920,0]]],
    ['Rockford',33,[[-2650,-2450],[-2830,-2390],[-3050,-2260],[-3360,-2240]]],
    ['Marina',23,[[-5850,1850],[-5740,1980],[-5530,2060],[-5280,2080]]],
    ['Eastside',23,[[-420,250],[-440,110],[-515,-65],[-640,-320]]],
    ['Downtown',13,[[-1280,-640],[-1250,-550],[-1200,-430],[-1120,-320]]],
    ['La Puerta',13,[[-1280,1280],[-1310,1180],[-1360,1060],[-1440,960]]],
    ['Del Perro',13,[[-4160,-800],[-4130,-690],[-4080,-600],[-4000,-480]]],
    ['Midtown',13,[[-2720,-1600],[-2610,-1570],[-2490,-1510],[-2400,-1440]]],
    ['Pacific Cove',13,[[-3520,-3840],[-3420,-3870],[-3290,-3930],[-3200,-4160]]]
  ];
  for(const [name,deck,path] of slips)RAW_CURVED_SPECS.push({
    id:name+' access',kind:'highway',isElevated:true,slip:true,deck,halfW:6,subs:9,
    pts:path.map(([x,z])=>({x,z}))
  });

  const CURVED_ROADS = RAW_CURVED_SPECS.map((spec) => {
    const pts = sampleCatmullRom(spec.pts, (spec.subs || 10) * 2);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    // The XZ path is fixed. Store conservative ranges once, keeping point
    // references live because road elevations are assigned later.
    const spans=[];
    for(let first=0;first<pts.length-1;first+=8){
      const end=Math.min(first+8,pts.length-1);
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(let i=first;i<=end;i++){
        const p=pts[i];
        left=Math.min(left,p.x);right=Math.max(right,p.x);
        top=Math.min(top,p.z);bottom=Math.max(bottom,p.z);
      }
      spans.push({first,end,left:left-1e-8,right:right+1e-8,top:top-1e-8,bottom:bottom+1e-8});
    }
    const pad = spec.halfW + 36;
    return {
      id: spec.id, name:spec.id.replaceAll('_',' ').toUpperCase(), deck:spec.deck, slip:spec.slip,
      kind: spec.kind,
      halfW: spec.halfW,
      isElevated: !!spec.isElevated,
      pts,spans,
      bounds: { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad }
    };
  });

  const HIGHWAY_POINTS = CURVED_ROADS[0].pts;

  const ELEVATED_DECK_Y = CITY_GROUND_Y + 10.5;
  const ELEVATED_HALF_W = 9.2;
  const ELEVATED_HIGHWAYS = [
    {
      axis: 'ns',
      coord: -1280,
      min: -4320, max: 4160,
      flatMin: -4120, flatMax: 3900,
      halfW: ELEVATED_HALF_W,
      deckY: ELEVATED_DECK_Y,
      name: 'LA PUERTA ELEVATED FWY'
    },
    {
      axis: 'ew',
      coord: -1600,
      min: -4960, max: -800,
      flatMin: -4700, flatMax: -1060,
      halfW: ELEVATED_HALF_W,
      deckY: ELEVATED_DECK_Y,
      name: 'OLYMPIC OVERPASS FWY'
    },
    {
      axis: 'ns',
      coord: -4160,
      min: -4160, max: 4160,
      flatMin: -3840, flatMax: 3940,
      halfW: ELEVATED_HALF_W,
      deckY: ELEVATED_DECK_Y,
      name: 'DEL PERRO FREEWAY'
    },
    {
      axis: 'ew',
      coord: -3840,
      min: -5440, max: -800,
      flatMin: -5180, flatMax: -1060,
      halfW: ELEVATED_HALF_W,
      deckY: ELEVATED_DECK_Y,
      name: 'VINEWOOD BELTWAY'
    },
  ];

  let scene = null;
  let terrainGroup = null;
  let distantTerrainMesh = null;
  let distantClipUniform = null;
  let distantSkylineMesh = null;
  let distantTreesMesh = null;
  const skylineBoxes = [];
  const skylineByCell = new Map();
  const distantTrees = [];
  const distantTreesByCell = new Map();
  const _skyDummy = new THREE.Object3D();
  const landmarkShadowCasters = [];
  let cityGroup = null;
  let landmarkGroup = null;
  let oceanMesh = null;
  let sunLight = null;
  const sunAxis=new THREE.Vector3(), across=new THREE.Vector3(), vertical=new THREE.Vector3();
  const lampLights=[];
  // Fixed light count keeps shader programs stable at dusk. The surrounding
  // lamp pools still render beyond the two closest fixtures.
  function lightStreet(x,z,amount) {
    let first=null,second=null,d1=32*32,d2=d1;
    if (amount>0.001) {
      const bx=Math.floor(x/BLOCK_SIZE),bz=Math.floor(z/BLOCK_SIZE);
      for (let ix=bx-1;ix<=bx+1;ix++) for (let iz=bz-1;iz<=bz+1;iz++) {
        const props=blockKnockables.get(ix+','+iz);
        if (!props) continue;
        for (const k of props) {
          if (k.kind!=='lamp' || k.knocked) continue;
          const d=(k.x+k.dx-x)**2+(k.z+k.dz-z)**2;
          if (d<d1) { second=first; d2=d1; first=k; d1=d; }
          else if (d<d2) { second=k; d2=d; }
        }
      }
    }
    for (let i=0;i<lampLights.length;i++) {
      const light=lampLights[i], lamp=i?second:first;
      if (lamp) light.position.set(lamp.x+lamp.dx,lamp.y+7.45,lamp.z+lamp.dz);
      light.intensity=lamp ? amount*2.6*(1-M.smoothstep(225,1024,i?d2:d1)) : 0;
    }
  }
  let rimLight = null;
  let hemiLight = null;
  let milRadarDish = null;
  let skyDomeMesh = null;
  let skyUniforms = null;
  let godRayGroup = null;
  let moonMesh = null;
  let starField = null;
  const ambientAirliners = [];
  const ambientBirds = [];
  const ambientBoats = [];
  const collapsingBuildings = [];

  const activeTerrainChunks = new Map();
  const activeBlockCells = new Map();
  const blockDataCache = new Map();
  const blockKnockables = new Map();
  const doorMarkers = [];
  const geoCache = new Map();
  const lambertCache = new Map();
  let initialWarmDone = false;
  let lastStreamKey='';
  const modelRefreshQueue=new Set();
  const gfx = { blockRad: 6, chunkRad: 4, detailSq: 9, shadowRes: 1024, godRays: true };

  // Pre-allocated scratch math/color objects for zero per-frame allocations
  const _skyC1 = new THREE.Color();
  const _skyC2 = new THREE.Color();
  const _skyC3 = new THREE.Color();
  const _bPos = new THREE.Vector3();
  const _bScale = new THREE.Vector3();
  const _bEuler = new THREE.Euler();
  const _bQuat = new THREE.Quaternion();
  const _bMat4 = new THREE.Matrix4();
  const _bNormMat = new THREE.Matrix3();
  const _bVec = new THREE.Vector3();

  function getCachedGeo(key, factory) {
    if (!geoCache.has(key)) {
      const g = factory();
      g.userData.shared = true;
      geoCache.set(key, g);
    }
    return geoCache.get(key);
  }

  function pushBatchItem(buckets, geo, mat, px, py, pz, rx, ry, rz, sx, sy, sz, cast, recv, worldUV = false, uvStepX = 14.0, uvStepY = 20.4) {
    let bucket = null;
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      if (b.mat === mat && b.cast === cast && b.recv === recv) { bucket = b; break; }
    }
    if (!bucket) {
      bucket = { mat, cast, recv, items: [] };
      buckets.push(bucket);
    }
    bucket.items.push({ geo, px, py, pz, rx, ry, rz, sx, sy, sz, worldUV, uvStepX, uvStepY });
  }

  function flushBatchBuckets(buckets, targetGroup, shadowList) {
    for (const bucket of buckets) {
      let totalVerts = 0;
      let totalIndices = 0;
      for (const it of bucket.items) {
        const g = it.geo;
        totalVerts += g.attributes.position.count;
        totalIndices += g.index ? g.index.count : g.attributes.position.count;
      }
      if (totalVerts === 0) continue;

      const outPos = new Float32Array(totalVerts * 3);
      const outNorm = new Float32Array(totalVerts * 3);
      const outUv = new Float32Array(totalVerts * 2);
      const tint = bucket.mat===mats.distantColor ? new Float32Array(totalVerts*3) : null;
      const outIdx = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

      let vOff = 0;
      let iOff = 0;
      for (const it of bucket.items) {
        const g = it.geo;
        const pos = g.attributes.position;
        const norm = g.attributes.normal;
        const uv = g.attributes.uv;
        const idx = g.index;
        const count = pos.count;

        _bEuler.set(it.rx, it.ry, it.rz, 'XYZ');
        _bQuat.setFromEuler(_bEuler);
        _bPos.set(it.px, it.py, it.pz);
        _bScale.set(it.sx, it.sy, it.sz);
        _bMat4.compose(_bPos, _bQuat, _bScale);
        _bNormMat.getNormalMatrix(_bMat4);

        for (let k = 0; k < count; k++) {
          const vi3 = (vOff + k) * 3;
          if (tint) it.tint.toArray(tint,vi3);
          _bVec.fromBufferAttribute(pos, k).applyMatrix4(_bMat4);
          outPos[vi3] = _bVec.x;
          outPos[vi3 + 1] = _bVec.y;
          outPos[vi3 + 2] = _bVec.z;

          let lnx = 0, lny = 1;
          if (norm) {
            lnx = norm.getX(k);
            lny = norm.getY(k);
            _bVec.fromBufferAttribute(norm, k).applyMatrix3(_bNormMat).normalize();
            outNorm[vi3] = _bVec.x;
            outNorm[vi3 + 1] = _bVec.y;
            outNorm[vi3 + 2] = _bVec.z;
          }
          if (uv) {
            const vi2 = (vOff + k) * 2;
            if (bucket.mat === mats.grassLawn) {
              outUv[vi2] = (outPos[vi3] * 0.94 - outPos[vi3 + 2] * 0.34) / 6;
              outUv[vi2 + 1] = (outPos[vi3] * 0.34 + outPos[vi3 + 2] * 0.94) / 6;
            } else if (it.worldUV) {
              // True architectural meter-scale tiling so skyscraper floors never stretch and storefronts stay crisp!
              if (Math.abs(lny) > 0.5) {
                outUv[vi2] = 0.02;
                outUv[vi2 + 1] = 0.02;
              } else {
                const spanW = Math.abs(lnx) > 0.5 ? it.sz : it.sx;
                // End each wall at a complete bay and each roof at a floor line.
                const bays = bucket.mat.userData.bays || 4;
                outUv[vi2] = uv.getX(k) * Math.max(1,Math.round(spanW*bays/it.uvStepX))/bays;
                outUv[vi2 + 1] = uv.getY(k) * Math.max(1,Math.round(it.sy*6/it.uvStepY))/6;
              }
            } else {
              outUv[vi2] = uv.getX(k);
              outUv[vi2 + 1] = uv.getY(k);
            }
          }
        }

        if (idx) {
          const arr = idx.array;
          for (let k = 0; k < arr.length; k++) outIdx[iOff++] = arr[k] + vOff;
        } else {
          for (let k = 0; k < count; k++) outIdx[iOff++] = k + vOff;
        }
        vOff += count;
      }

      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
      merged.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
      if (tint) merged.setAttribute('color',new THREE.BufferAttribute(tint,3));
      merged.setIndex(new THREE.BufferAttribute(outIdx, 1));
      merged.computeBoundingSphere();

      const mesh = new THREE.Mesh(merged, bucket.mat);
      mesh.castShadow = bucket.cast;
      mesh.receiveShadow = bucket.recv;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      targetGroup.add(mesh);
      if (bucket.cast && shadowList) shadowList.push(mesh);
    }
  }

  function getCachedLambert(color) {
    if (!lambertCache.has(color)) lambertCache.set(color, new THREE.MeshLambertMaterial({ color }));
    return lambertCache.get(color);
  }

  let mats = null;
  let tlSharedMats = null;

  function initMaterials() {
    if (mats) return;
    const rMaps = GTA.Textures.getRoadStraightMaps();
    const cloneTex = (t, rx, ry) => {
      const c = t.clone();
      c.needsUpdate = true;
      c.repeat.set(rx, ry);
      return c;
    };
    const roadNSMap = cloneTex(rMaps.map, 1, 13);
    const roadNSRough = cloneTex(rMaps.roughnessMap, 1, 13);
    const roadNSBump = cloneTex(rMaps.bumpMap, 1, 13);

    const roadEWMap = cloneTex(rMaps.map, 1, 13);
    const roadEWRough = cloneTex(rMaps.roughnessMap, 1, 13);
    const roadEWBump = cloneTex(rMaps.bumpMap, 1, 13);

    const intMaps = GTA.Textures.getRoadIntersectionMaps();
    const swMaps = GTA.Textures.getSidewalkMaps();
    const runwayTex = GTA.Textures.getRunway();
    const waterTex = GTA.Textures.getWater();
    waterTex.repeat.set(90, 90);

    mats = {
      roadNS: new THREE.MeshStandardMaterial({
        map: roadNSMap, roughnessMap: roadNSRough, bumpMap: roadNSBump,
        bumpScale: 0.06, roughness: 0.85, metalness: 0.08, envMapIntensity: 0.9
      }),
      roadEW: new THREE.MeshStandardMaterial({
        map: roadEWMap, roughnessMap: roadEWRough, bumpMap: roadEWBump,
        bumpScale: 0.06, roughness: 0.85, metalness: 0.08, envMapIntensity: 0.9
      }),
      intersection: new THREE.MeshStandardMaterial({
        map: intMaps.map, roughnessMap: intMaps.roughnessMap, bumpMap: intMaps.bumpMap,
        bumpScale: 0.06, roughness: 0.85, metalness: 0.08, envMapIntensity: 0.9
      }),
      roadApron: new THREE.MeshStandardMaterial({ color: 0x1e2127, roughness: 0.82, metalness: 0.06 }),
      runway: new THREE.MeshStandardMaterial({ map: runwayTex, roughness: 0.78, metalness: 0.08 }),
      sidewalk: new THREE.MeshStandardMaterial({
        map: swMaps.map, roughnessMap: swMaps.roughnessMap, bumpMap: swMaps.bumpMap,
        bumpScale: 0.045, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.22
      }),
      grassLawn: new THREE.MeshStandardMaterial({ map: GTA.Textures.getGrass(), roughness: 0.92, metalness: 0.02 }),
      curb: new THREE.MeshStandardMaterial({ color: 0x5c626b, roughness: 0.84, metalness: 0.05 }),
      milFloor: new THREE.MeshLambertMaterial({ color: 0x565c4e }),
      milWall: new THREE.MeshLambertMaterial({ color: 0x484e42 }),
      milAccent: new THREE.MeshLambertMaterial({ color: 0xd99b26 }),
      trunk: new THREE.MeshLambertMaterial({ color: 0x5c4033 }),
      pine: new THREE.MeshLambertMaterial({ color: 0x244f2a }),
      signYellow: new THREE.MeshLambertMaterial({ color: 0xffc42b }),
      palmLeaf: new THREE.MeshLambertMaterial({ color: 0x3b7a36 }),
      pole: new THREE.MeshStandardMaterial({ color: 0x28313d, roughness: 0.42, metalness: 0.65, envMapIntensity: 1.2 }),
      lampGlow: new THREE.MeshBasicMaterial({ color: 0xffeaa7 }),
      hydrant: new THREE.MeshLambertMaterial({ color: 0xdc2626 }),
      trash: new THREE.MeshLambertMaterial({ color: 0x1e293b }),
      bench: new THREE.MeshLambertMaterial({ color: 0x92400e }),
      cone: new THREE.MeshLambertMaterial({ color: 0xf97316 }),
      signSpeed35: new THREE.MeshLambertMaterial({ map: GTA.Textures.getSpeedSign(35) }),
      signSpeed45: new THREE.MeshLambertMaterial({ map: GTA.Textures.getSpeedSign(45) }),
      signStop: new THREE.MeshLambertMaterial({ map: GTA.Textures.getStopSign() }),
      doorGlow: new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide
      }),
      doorBank: new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide
      }),
      doorStore: new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide
      }),
      doorClub: new THREE.MeshBasicMaterial({
        color: 0xd946ef,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide
      }),
      doorGunshop: new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide
      }),
      facades: []
    };
    for (let i = 0; i < 6; i++) {
      const maps = GTA.Textures.getBuildingFacadeMaps(i);
      mats.facades.push(new THREE.MeshStandardMaterial({
        userData: {bays:maps.bays},
        map: maps.map,
        roughnessMap: maps.roughnessMap,
        metalnessMap: maps.metalnessMap,
        bumpMap: maps.bumpMap,
        bumpScale: 0.09,
        emissiveMap: maps.emissiveMap,
        emissive: new THREE.Color(0xffe0a3),
        emissiveIntensity: 0,
        metalness: 0.85,
        roughness: 0.92,
        envMapIntensity: 1.25
      }));
    }
    mats.doorGlow = mats.doorGlow || null;
    mats.storefrontGlass = new THREE.MeshStandardMaterial({
      color: 0xbaf2ff,
      emissive: 0x0f172a,
      emissiveIntensity: 0.25,
      metalness: 0.32,
      roughness: 0.095,
      transparent: true,
      opacity: 0.39,
      depthWrite: false,
      envMapIntensity: 1.85
    });
    mats.distantColor=new THREE.MeshLambertMaterial({vertexColors:true});
    mats.trimWalls = [0x2c343d, 0x6b4136, 0x8d8375, 0xa39b8e, 0x3b4249, 0x4b5243].map(
      c => new THREE.MeshStandardMaterial({
        color: c, bumpMap: swMaps.bumpMap, bumpScale: 0.025, roughness: 0.88, metalness: 0.04, envMapIntensity: 0.28
      })
    );
    mats.marbleCol = new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.35, metalness: 0.12 });
    mats.stonePlinth = new THREE.MeshStandardMaterial({ color: 0x353b44, roughness: 0.82, metalness: 0.10 });
    mats.roofGravel = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.92, metalness: 0.04 });
    mats.signBank = new THREE.MeshBasicMaterial({ map: GTA.Textures.getSignBanner('RESERVE BANK', '#064e3b', '#facc15') });
    mats.signStore = new THREE.MeshBasicMaterial({ map: GTA.Textures.getSignBanner('24/7 MARKET', '#0c4a6e', '#ffffff') });
    mats.signClub = new THREE.MeshBasicMaterial({ map: GTA.Textures.getSignBanner('CLUB VINEWOOD', '#4c1d95', '#f472b6') });
    mats.signGunshop = new THREE.MeshBasicMaterial({ map: GTA.Textures.getSignBanner('AMMU-NATION', '#7f1d1d', '#facc15') });
    mats.intFloor = getCachedLambert(0xd6d1c4);
    mats.intWall = getCachedLambert(0xebe6db);
    mats.intCeil = getCachedLambert(0xcbd5e1);
    mats.awningBank = getCachedLambert(0x15803d);
    mats.awningStore = getCachedLambert(0x0284c7);
    mats.awningGunshop = getCachedLambert(0x991b1b);
    mats.storefrontBack = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    mats.storefrontBackDark = new THREE.MeshLambertMaterial({ color: 0x334155 });
    mats.grassBlade = new THREE.MeshLambertMaterial({ color: 0x4f913d, side: THREE.DoubleSide });
    mats.grassBladeDry = new THREE.MeshLambertMaterial({ color: 0x6ba64c, side: THREE.DoubleSide });
    // Broad travelling highlights carry the gust across ground between sparse tufts.
    mats.grassLawn.onBeforeCompile = shader => {
      shader.uniforms.windTime = windTime;
      shader.vertexShader = 'uniform float windTime; varying float lawnLight;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          float wave = dot(position.xz, vec2(0.15,0.07));
          lawnLight = 1.0 + 0.09*sin(wave-windTime*1.7+0.45*sin(position.z*0.53))
                          + 0.035*sin(wave*4.2-windTime*4.3+position.z);
        `);
      shader.fragmentShader = 'varying float lawnLight;\n' +
        shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          diffuseColor.rgb *= lawnLight;
        `);
    };
    windGrass(mats.grassBlade);
    windGrass(mats.grassBladeDry);
    mats.leafLight = new THREE.MeshLambertMaterial({ color: 0x3b7a32 });
    mats.leafMid = new THREE.MeshLambertMaterial({ color: 0x2b5f27 });
    mats.cornice = getCachedLambert(0x64748b);
    mats.beaconRed = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    mats.neonCyan = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    mats.neonPink = new THREE.MeshBasicMaterial({ color: 0xff2e93 });
    mats.doorDark = getCachedLambert(0x1a1e24);
    mats.roofBrown = getCachedLambert(0x5c3428);
    mats.awningClub = getCachedLambert(0x9333ea);
    mats.awningStd = getCachedLambert(0x334155);
    mats.terrainVertex = new THREE.MeshLambertMaterial({ vertexColors: true });
    mats.terrainVertex.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 shorePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n shorePos=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 shorePos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if(diffuseColor.r>diffuseColor.b*1.5 && shorePos.y<3.){
          vec2 p=shorePos.xz;
          float ripples=sin(9.*p.y+1.7*sin(p.x*1.5)+sin(3.*p.y+p.x));
          float grain=fract(52.982*fract(dot(floor(p*46.),vec2(.06711056,.00583715))));
          diffuseColor.rgb*=.88+.055*ripples+.23*grain;
        }
      `);
    };

    // Soft feathered radial glow texture (zero hard edges on lamps, pools, or corona!)
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 128; glowCanvas.height = 128;
    const gCtx = glowCanvas.getContext('2d');
    const gRad = gCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gRad.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
    gRad.addColorStop(0.35, 'rgba(255, 220, 145, 0.42)');
    gRad.addColorStop(0.75, 'rgba(255, 195, 100, 0.08)');
    gRad.addColorStop(1, 'rgba(255, 180, 80, 0)');
    gCtx.fillStyle = gRad;
    gCtx.fillRect(0, 0, 128, 128);
    const glowTex = new THREE.CanvasTexture(glowCanvas);

    // Soft feathered vertical light-shaft texture (fades cleanly at all 4 sides!)
    const rayCanvas = document.createElement('canvas');
    rayCanvas.width = 128; rayCanvas.height = 128;
    const rCtx = rayCanvas.getContext('2d');
    const hGrad = rCtx.createLinearGradient(0, 0, 128, 0);
    hGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
    hGrad.addColorStop(1, 'rgba(255,255,255,0)');
    rCtx.fillStyle = hGrad;
    rCtx.fillRect(0, 0, 128, 128);
    rCtx.globalCompositeOperation = 'destination-in';
    const vGrad = rCtx.createLinearGradient(0, 0, 0, 128);
    vGrad.addColorStop(0, 'rgba(255,255,255,0)');
    vGrad.addColorStop(0.3, 'rgba(255,255,255,0.85)');
    vGrad.addColorStop(1, 'rgba(255,255,255,0)');
    rCtx.fillStyle = vGrad;
    rCtx.fillRect(0, 0, 128, 128);
    const rayTex = new THREE.CanvasTexture(rayCanvas);

    mats.glowTex = glowTex;
    mats.rayTex = rayTex;

    mats.lampHalo = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffd996,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    mats.lampPool = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffcf7a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    mats.godRay = new THREE.MeshBasicMaterial({
      map: rayTex,
      color: 0xffe9b5,
      transparent: true,
      opacity: 0.035,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    // Shared traffic light materials by parity (0 or 1): 12 materials total for the entire city!
    tlSharedMats = [0, 1].map(() => ({
      nsR: new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      nsY: new THREE.MeshBasicMaterial({ color: 0x443300 }),
      nsG: new THREE.MeshBasicMaterial({ color: 0x003311 }),
      ewR: new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      ewY: new THREE.MeshBasicMaterial({ color: 0x443300 }),
      ewG: new THREE.MeshBasicMaterial({ color: 0x003311 })
    }));
  }

  // Synchronized Traffic Light phase at city grid intersection (ix, iz)
  function getTrafficLightState(ix, iz, timeSec) {
    const cycle = 22.0; // 8.5s NS green, 2.5s NS yellow, 8.5s EW green, 2.5s EW yellow
    const offset = ((ix + iz) & 1) * 11.0;
    const t = (timeSec + offset) % cycle;
    if (t < 8.5) return { ns: 'green', ew: 'red' };
    if (t < 11.0) return { ns: 'yellow', ew: 'red' };
    if (t < 19.5) return { ns: 'red', ew: 'green' };
    return { ns: 'red', ew: 'yellow' };
  }

  function getCurvedRoadHit(x, z, skipElevated = false) {
    let bestD = Infinity;
    let bestRoad = null;
    let bestY = CITY_GROUND_Y;
    for (let r = 0; r < CURVED_ROADS.length; r++) {
      const rd = CURVED_ROADS[r];
      if (skipElevated && rd.isElevated) continue;
      const b = rd.bounds;
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
      const pts = rd.pts;
      for(const span of rd.spans){
        if(x<span.left-bestD || x>span.right+bestD || z<span.top-bestD || z>span.bottom+bestD)continue;
        for(let i=span.first;i<span.end;i++){
          const a = pts[i], p2 = pts[i + 1];
          if (Math.abs(x-a.x)>bestD+Math.abs(p2.x-a.x)+1e-8 || Math.abs(z-a.z)>bestD+Math.abs(p2.z-a.z)+1e-8) continue;
          const vx = p2.x - a.x, vz = p2.z - a.z;
          const lenSq = vx * vx + vz * vz;
          if (lenSq < 1e-4) continue;
          const t = M.clamp(((x - a.x) * vx + (z - a.z) * vz) / lenSq, 0, 1);
          const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
          if (d < bestD) {
            bestD = d;
            bestRoad = rd;
            const yA = a.y !== undefined ? a.y : CITY_GROUND_Y;
            const yB = p2.y !== undefined ? p2.y : CITY_GROUND_Y;
            bestY = yA + (yB - yA) * t;
          }
        }
      }
    }
    return bestRoad ? { dist: bestD, road: bestRoad, y: bestY } : null;
  }

  function getHighwayInfo(x, z) {
    const hit = getCurvedRoadHit(x, z);
    return hit ? hit.dist : Infinity;
  }

  function getIslandEdgeDist(x, z) {
    // Organic GTA V island coastline (curved bays + rounded peninsulas, keeping LSIA SW peninsula & Fort Zancudo safe)
    const dx = Math.abs(x), dz = Math.abs(z);
    const cornerCut = 2200;
    const cx = Math.max(0, dx - (ISLAND_HALF - cornerCut));
    const cz = Math.max(0, dz - (ISLAND_HALF - cornerCut));
    let baseEdge = Math.min(ISLAND_HALF - dx, ISLAND_HALF - dz);
    if (cx > 0 && cz > 0) {
      baseEdge = Math.min(baseEdge, cornerCut - Math.hypot(cx, cz));
    }
    const bayNoise = M.fbm2D(x * 0.00024, z * 0.00024, 2, 777) * 820;
    let d = baseEdge + bayNoise;
    // Preserve SW airport peninsula & Fort Zancudo highlands
    if (x > -6900 && x < -2600 && z > 4200 && z < 6500) d = Math.max(d, 440);
    if (x > 3600 && x < 5500 && z > 900 && z < 2600) d = Math.max(d, 480);
    // Pacific inlet. The winding coast meets a level promenade at z=-4640.
    if(z < -4500 && x < -1400 && x > -4700){
      const along=Math.abs(x+3040);
      const head=z+5020+16*Math.sin(x*.009)+6*Math.cos(x*.021);
      const sides=along-730-Math.max(0,-z-5100)*.12;
      d=Math.min(d,Math.max(head,sides));
    }
    return d;
  }

  function getRawTerrainHeight(x, z) {
    const edgeDist = getIslandEdgeDist(x, z);
    if (edgeDist < -120) return -12;
    const coastBlend = M.smoothstep(-80, 340, edgeDist);
    if (x <= -120) return M.lerp(-12, CITY_GROUND_Y, coastBlend);

    const eastBlend = M.smoothstep(-120, 420, x);
    const hill = M.fbm2D(x * 0.00045, z * 0.00045, 4, 101) * 120;
    const ridge = M.ridgedFbm2D(x * 0.00032, z * 0.00032, 4, 202);
    const mountainMask = M.smoothstep(400, 3200, x);
    let mountainH = 8 + hill + ridge * ridge * 520 * mountainMask;

    const dMil = M.dist2D(x, z, MILITARY_BASE.cx, MILITARY_BASE.cz);
    if (dMil < 950) {
      const angle = Math.atan2(z - MILITARY_BASE.cz, x - MILITARY_BASE.cx);
      const isWestGate = Math.abs(Math.abs(angle) - Math.PI) < 0.35;
      if (dMil < 560) {
        mountainH = M.lerp(MILITARY_BASE.groundY, mountainH, M.smoothstep(480, 560, dMil));
      } else if (!isWestGate) {
        const wallBell = Math.sin(M.clamp((dMil - 560) / 360, 0, 1) * Math.PI);
        mountainH = Math.max(mountainH, MILITARY_BASE.groundY + wallBell * 185);
      } else {
        mountainH = M.lerp(MILITARY_BASE.groundY, mountainH, M.smoothstep(540, 880, dMil) * 0.5);
      }
    }

    const dxL = (x - ALPINE_LAKE.cx) / ALPINE_LAKE.rx;
    const dzL = (z - ALPINE_LAKE.cz) / ALPINE_LAKE.rz;
    const dLake = Math.sqrt(dxL * dxL + dzL * dzL);
    if (dLake < 1.35) {
      mountainH = M.lerp(ALPINE_LAKE.waterY - 12, mountainH, M.smoothstep(0.65, 1.35, dLake));
    }

    const combined = M.lerp(CITY_GROUND_Y, mountainH, eastBlend);
    return M.lerp(-12, combined, coastBlend);
  }

  function computeCurvedRoadElevations() {
    for (const rd of CURVED_ROADS) {
      if (rd.isElevated) {
        const deck=rd.deck||ELEVATED_DECK_Y;
        let length=0,prev=rd.pts[0];
        for(const p of rd.pts){
          length+=Math.hypot(p.x-prev.x,p.z-prev.z);
          p.station=length;prev=p;
        }
        const run=Math.min((deck-CITY_GROUND_Y)*17,rd.slip?length-45:length/2);
        for(const p of rd.pts){
          const distance=rd.slip?length-p.station:Math.min(p.station,length-p.station);
          p.y=rd.deck?M.lerp(CITY_GROUND_Y+.08,deck,M.smoothstep(0,run,distance)):deck;
        }
        continue;
      }
      const rawFloor = rd.pts.map((p) => {
        if (rd.kind === 'boulevard' || p.x <= -120) return CITY_GROUND_Y;
        const n = getRawTerrainHeight(p.x, p.z);
        const n1 = getRawTerrainHeight(p.x + 28, p.z);
        const n2 = getRawTerrainHeight(p.x - 28, p.z);
        const n3 = getRawTerrainHeight(p.x, p.z + 28);
        const n4 = getRawTerrainHeight(p.x, p.z - 28);
        return Math.max(CITY_GROUND_Y, n, (n1 + n2 + n3 + n4) * 0.25);
      });
      const ys = rawFloor.slice();
      for (let pass = 0; pass < 6; pass++) {
        const next = ys.slice();
        for (let i = 1; i < ys.length - 1; i++) {
          if (rd.pts[i].x <= -120) next[i] = CITY_GROUND_Y;
          else {
            const avg = 0.25 * ys[i - 1] + 0.5 * ys[i] + 0.25 * ys[i + 1];
            // Never let smoothing pull the road below the coarse terrain surface!
            next[i] = Math.max(avg, rawFloor[i]);
          }
        }
        for (let i = 0; i < ys.length; i++) ys[i] = next[i];
      }
      for (let i = 0; i < rd.pts.length; i++) rd.pts[i].y = ys[i];
    }
    // Branches that share a through-road sample must meet at exactly one height.
    const junctions=new Map();
    for(const road of CURVED_ROADS){
      if(road.isElevated)continue;
      for(const p of road.pts){
        const key=p.x+','+p.z;
        if(junctions.has(key))p.y=junctions.get(key);
        else junctions.set(key,p.y);
      }
    }
  }
  computeCurvedRoadElevations();

  function getRawBaseTerrainHeight(x, z, hit = getCurvedRoadHit(x, z, true)) {
    let h = getRawTerrainHeight(x, z);
    const pad = hit ? hit.road.halfW + 14 : 0;
    if (hit && h >= 0 && hit.dist < pad + 32) {
      const roadBedY = hit.y - 0.48;
      h = M.lerp(roadBedY, h, M.smoothstep(pad, pad + 32, hit.dist));
    }
    return h;
  }

  function getChunkMeshHeight(x, z) {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const mesh = activeTerrainChunks.get(cx + ',' + cz);
    if (!mesh || !mesh.userData || !mesh.userData.hGrid) return null;
    const { segs, hGrid } = mesh.userData;
    const x0 = cx * CHUNK_SIZE;
    const z0 = cz * CHUNK_SIZE;
    const step = CHUNK_SIZE / segs;
    const fx = M.clamp((x - x0) / step, 0, segs - 1e-6);
    const fz = M.clamp((z - z0) / step, 0, segs - 1e-6);
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const u = fx - ix;
    const v = fz - iz;
    const stride = segs + 1;
    const i00 = iz * stride + ix;
    const h00 = hGrid[i00];
    const h10 = hGrid[i00 + 1];
    const h01 = hGrid[i00 + stride];
    const h11 = hGrid[i00 + stride + 1];
    if (u + v <= 1) return h00 + u * (h10 - h00) + v * (h01 - h00);
    return h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
  }

  function getBaseTerrainHeight(x, z) {
    const meshH = getChunkMeshHeight(x, z);
    if (meshH !== null) return meshH;
    return getRawBaseTerrainHeight(x, z);
  }

  function getTerrainHeight(x, z) {
    const hit = getCurvedRoadHit(x, z, true);
    if (hit && hit.dist <= hit.road.halfW + 0.5) return hit.y + 0.10;
    const h = getChunkMeshHeight(x,z) ?? getRawBaseTerrainHeight(x,z,hit);
    // Raise concrete sidewalks +0.3m outside city roads & curved roads
    if (isInCityBounds(x, z) && !isInAirport(x, z) && !isOnCityRoad(x, z)) {
      const edgeDist = getIslandEdgeDist(x, z);
      if (edgeDist > 260) return h + 0.3;
    }
    return h;
  }

  function getTerrainNormal(x, z) {
    const e = 1.5;
    const hL = getTerrainHeight(x - e, z);
    const hR = getTerrainHeight(x + e, z);
    const hD = getTerrainHeight(x, z - e);
    const hU = getTerrainHeight(x, z + e);
    return new THREE.Vector3(hL - hR, 2 * e, hD - hU).normalize();
  }

  function isInCityBounds(x, z) {
    if (isInAirport(x, z)) return true;
    const westEdge = -6100 + Math.sin(z * 0.00075) * 460 + Math.cos(z * 0.0014) * 240;
    const eastEdge = -360 + Math.sin(z * 0.0007) * 340;
    const northEdge = x>=-5600 && x<=-640 ? -4640 : -2850 + Math.sin(x * 0.00085) * 420;
    const southEdge = 4650 + Math.sin(x * 0.0009) * 360;
    return x >= westEdge && x <= eastEdge && z >= northEdge && z <= southEdge;
  }

  function isInAirport(x, z) {
    return x >= AIRPORT_BOUNDS.minX && x <= AIRPORT_BOUNDS.maxX &&
           z >= AIRPORT_BOUNDS.minZ && z <= AIRPORT_BOUNDS.maxZ;
  }

  function isInMilitaryBase(x, z) {
    return M.dist2D(x, z, MILITARY_BASE.cx, MILITARY_BASE.cz) < MILITARY_BASE.radius;
  }

  function isProtectedGridCell(ix, iz) {
    if (ix >= -21 && ix <= -16 && iz >= -5 && iz <= 1) return true; // Downtown core & spawn
    if (ix === -8 || ix === -9 || ix === -26 || ix === -27) return true; // NS freeway corridors
    if (iz === -10 || iz === -11 || iz === -24 || iz === -25) return true; // EW freeway corridors
    for (const sp of SPECIAL_LOCATIONS) {
      if (Math.abs(ix - sp.ix) <= 1 && Math.abs(iz - sp.iz) <= 1) return true;
    }
    return false;
  }

  function getBlockRoadTopology(ix, iz) {
    const cx = ix * BLOCK_SIZE + BLOCK_SIZE * 0.5;
    const cz = iz * BLOCK_SIZE + BLOCK_SIZE * 0.5;
    const street=(x,z)=>isInCityBounds(x,z)&&!isInAirport(x,z);
    if(!street(cx,cz))return {westMode:'none',northMode:'none'};
    return {
      westMode:street(cx,cz+BLOCK_SIZE)?'full':'dead_end',
      northMode:street(cx+BLOCK_SIZE,cz)?'full':'dead_end'
    };
  }

  function getMapStreetCell(ix, iz) {
    const x=ix*BLOCK_SIZE+BLOCK_SIZE*.5;
    const z=iz*BLOCK_SIZE+BLOCK_SIZE*.5;
    return isInCityBounds(x,z)&&!isInAirport(x,z) ? getBlockRoadTopology(ix,iz) : null;
  }

  function isOnCityRoad(x, z) {
    if (!isInCityBounds(x, z) || isInAirport(x, z)) return false;
    const ix = Math.floor(x / BLOCK_SIZE);
    const iz = Math.floor(z / BLOCK_SIZE);
    const mx = ((x % BLOCK_SIZE) + BLOCK_SIZE) % BLOCK_SIZE;
    const mz = ((z % BLOCK_SIZE) + BLOCK_SIZE) % BLOCK_SIZE;
    const halfR = ROAD_WIDTH * 0.5;

    // Check NS street at x = nearestIx * BLOCK_SIZE
    const nearIx = mx < halfR ? ix : (mx > BLOCK_SIZE - halfR ? ix + 1 : null);
    if (nearIx !== null) {
      const tW = getBlockRoadTopology(nearIx, iz);
      if (tW.westMode === 'full') return true;
      if (tW.westMode === 'dead_end' && mz <= 104) return true;
    }
    // Check cul-de-sac turnaround circle for west dead-end
    const tSelf = getBlockRoadTopology(ix, iz);
    if (tSelf.westMode === 'dead_end' && Math.hypot(x - ix * BLOCK_SIZE, mz - 88) <= 20) return true;
    const tEast = getBlockRoadTopology(ix + 1, iz);
    if (tEast.westMode === 'dead_end' && Math.hypot(x - (ix + 1) * BLOCK_SIZE, mz - 88) <= 20) return true;

    // Check EW street at z = nearestIz * BLOCK_SIZE
    const nearIz = mz < halfR ? iz : (mz > BLOCK_SIZE - halfR ? iz + 1 : null);
    if (nearIz !== null) {
      const tN = getBlockRoadTopology(ix, nearIz);
      if (tN.northMode === 'full') return true;
      if (tN.northMode === 'dead_end' && mx <= 104) return true;
    }
    if (tSelf.northMode === 'dead_end' && Math.hypot(mx - 88, z - iz * BLOCK_SIZE) <= 20) return true;
    const tSouth = getBlockRoadTopology(ix, iz + 1);
    if (tSouth.northMode === 'dead_end' && Math.hypot(mx - 88, z - (iz + 1) * BLOCK_SIZE) <= 20) return true;

    return false;
  }

  function isOnRoad(x, z) {
    if (isOnCityRoad(x, z)) return true;
    if (isInAirport(x, z)) return true;
    const hit = getCurvedRoadHit(x, z);
    if (hit && hit.dist < hit.road.halfW) return true;
    if (isInMilitaryBase(x, z)) return true;
    return false;
  }

  function getSurfaceType(x, z) {
    const h = getTerrainHeight(x, z);
    if (h < 0.2) return 'water';
    if (x > 2200 && Math.hypot((x - ALPINE_LAKE.cx) / ALPINE_LAKE.rx, (z - ALPINE_LAKE.cz) / ALPINE_LAKE.rz) < 0.92) {
      return 'water';
    }
    if (isOnRoad(x, z)) return 'asphalt';
    const edgeDist = getIslandEdgeDist(x, z);
    if ((edgeDist < 340 || isBeach(x,z)) && h < 5) return 'sand';
    if (isInCityBounds(x,z)) return 'concrete';
    if (h > 220) return 'rock';
    return 'dirt';
  }

  function getElevatedDeckInfo(x,z,curY=Infinity){
    let best=null;
    function offer(hit){
      if(hit.y>curY+2.6)return;
      const junction=best&&best.hw!==hit.hw&&Math.abs(best.y-hit.y)<1.2;
      if(!best||(junction?Math.abs(hit.perp)<Math.abs(best.perp):hit.y>best.y))best=hit;
      if(junction)best.junction=true;
    }
    for (const hw of ELEVATED_HIGHWAYS) {
      const along = hw.axis === 'ns' ? z : x;
      const perp = hw.axis === 'ns' ? (x - hw.coord) : (z - hw.coord);
      if (Math.abs(perp) <= hw.halfW && along >= hw.min && along <= hw.max) {
        let t = 1;
        let slope = 0;
        if (along < hw.flatMin) {
          const span = hw.flatMin - hw.min;
          t = (along - hw.min) / span;
          slope = (hw.deckY - CITY_GROUND_Y - 0.08) / span;
        } else if (along > hw.flatMax) {
          const span = hw.max - hw.flatMax;
          t = (hw.max - along) / span;
          slope = -(hw.deckY - CITY_GROUND_Y - 0.08) / span;
        }
        const y = CITY_GROUND_Y + 0.08 + t * (hw.deckY - CITY_GROUND_Y - 0.08);
        offer({hw,y,t,slope,perp,along,nx:hw.axis==="ns"?1:0,nz:hw.axis==="ns"?0:1});
      }
    }
    for (const rd of CURVED_ROADS) {
      if (!rd.isElevated) continue;
      const b = rd.bounds;
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
      let nearest=null,dist=rd.halfW;
      for(const span of rd.spans){
        if(x<span.left-dist||x>span.right+dist||z<span.top-dist||z>span.bottom+dist)continue;
        for(let i=span.first;i<span.end;i++){
          const a=rd.pts[i],p=rd.pts[i+1],dx=p.x-a.x,dz=p.z-a.z;
          const sq=dx*dx+dz*dz;
          if(sq<1e-6)continue;
          const u=M.clamp(((x-a.x)*dx+(z-a.z)*dz)/sq,0,1);
          const ox=x-a.x-u*dx,oz=z-a.z-u*dz,d=Math.hypot(ox,oz);
          if(d>dist)continue;
          const len=Math.sqrt(sq),nx=-dz/len,nz=dx/len;
          const y=M.lerp(a.y,p.y,u);
          dist=d;
          nearest={hw:rd,y,nx,nz,perp:ox*nx+oz*nz,slope:(p.y-a.y)/len,
            t:(y-CITY_GROUND_Y-.08)/((rd.deck||ELEVATED_DECK_Y)-CITY_GROUND_Y-.08),along:i+u};
        }
      }
      if(nearest)offer(nearest);
    }
    return best;
  }

  function isClearOfCurvedAndElevated(x, z, radius = 0, checkElevated = true) {
    const hit = getCurvedRoadHit(x, z, false);
    if (hit) {
      if (!hit.road.isElevated && hit.dist < hit.road.halfW + radius) return false;
      if (hit.road.isElevated && checkElevated && hit.dist < hit.road.halfW + radius) return false;
    }
    if (checkElevated) {
      for (let i = 0; i < ELEVATED_HIGHWAYS.length; i++) {
        const hw = ELEVATED_HIGHWAYS[i];
        const isNS = hw.axis === 'ns';
        const along = isNS ? z : x;
        const perp = Math.abs(isNS ? (x - hw.coord) : (z - hw.coord));
        if (perp < hw.halfW + radius && along >= hw.min - radius && along <= hw.max + radius) {
          return false;
        }
      }
    }
    return true;
  }

  function cellTouchesGroundCurvedRoad(cx, cz) {
    const hit = getCurvedRoadHit(cx, cz, true);
    return !!(hit && hit.dist < hit.road.halfW + BLOCK_SIZE * 0.72);
  }

  function getDriveHeight(x, z, curY) {
    const groundY = getTerrainHeight(x, z);
    const elev = getElevatedDeckInfo(x,z,curY);
    if (elev && curY !== undefined && curY >= elev.y - 2.6) {
      return elev.y;
    }
    return groundY;
  }

  function isBeach(x,z){
    return z < -4652 && z > -5100 && Math.abs(x+3040)<900;
  }

  function getCityZone(x, z) {
    if (!isInCityBounds(x, z) || isInAirport(x, z)) return 'wild';
    if (x > -4320 && x < -1760 && z > -2240 && z < 1280) return 'downtown';
    if (z < -4000 && Math.abs(x+3040)<900) return 'midtown';
    if (z <= -3200 || (x <= -5440 && z < 2720)) return 'suburbs';
    if (z >= 2720) return 'industrial';
    if (z >= 1440) return 'south_central';
    return 'midtown';
  }

  function getDistrictName(x, z) {
    if (isInMilitaryBase(x, z)) return 'FORT ZANCUDO (RESTRICTED)';
    if (isInAirport(x, z)) return 'LS INTERNATIONAL AIRPORT';
    const edgeDist = getIslandEdgeDist(x, z);
    if (edgeDist < 0) return 'PACIFIC OCEAN';
    if (isBeach(x,z)) return 'PACIFIC COVE BEACH';
    if (z < -4000 && Math.abs(x+3040)<900) return 'PACIFIC COVE';
    if (edgeDist < 340) return 'VESPUCCI COAST';
    const elev = getElevatedDeckInfo(x, z);
    if (elev && elev.t > 0.25) return elev.hw.name || (elev.hw.axis === 'ns' ? 'LA PUERTA ELEVATED FWY' : 'OLYMPIC OVERPASS FWY');
    if (x < -80) {
      const zone = getCityZone(x, z);
      if (zone === 'downtown') return 'DOWNTOWN LOS SANTOS';
      if (zone === 'suburbs') return z <= -3200 ? 'VINEWOOD HILLS SUBURBS' : 'ROCKFORD HILLS SUBURBS';
      if (zone === 'industrial') return 'LA MESA INDUSTRIAL DOCKS';
      if (zone === 'south_central') return 'SOUTH CENTRAL';
      return 'MIDTOWN BOULEVARD';
    }
    if (M.dist2D(x, z, ALPINE_LAKE.cx, ALPINE_LAKE.cz) < 700) return 'ALAMO SEA LAKE';
    if (getTerrainHeight(x, z) > 220) return 'MOUNT CHILIAD PEAKS';
    return 'BLAINE COUNTY WILDERNESS';
  }

  function getSpeedLimitMPH(x, z) {
    const elev = getElevatedDeckInfo(x, z);
    if (elev && elev.t > 0.15) return 65;
    if (x > -80) return 50;
    const zone = getCityZone(x, z);
    if (zone === 'downtown') return 35;
    if (zone === 'suburbs') return 30;
    return 45;
  }

  // Strictly 3 of each special venue across the city; every other building is normal office/apartment/house/warehouse
  const SPECIAL_LOCATIONS = [
    { ix: -19, iz: -3, gx: 2, gz: 0, type: 'bank', label: 'Reserve Bank' },
    { ix: -22, iz:  2, gx: 0, gz: 2, type: 'bank', label: 'Reserve Bank' },
    { ix: -14, iz: -8, gx: 2, gz: 0, type: 'bank', label: 'Reserve Bank' },
    { ix: -18, iz: -3, gx: 0, gz: 1, type: 'store', label: '24/7 Market' },
    { ix: -24, iz: -6, gx: 2, gz: 2, type: 'store', label: '24/7 Market' },
    { ix: -15, iz:  5, gx: 0, gz: 2, type: 'store', label: '24/7 Market' },
    { ix: -19, iz: -1, gx: 2, gz: 2, type: 'club', label: 'Club Vinewood' },
    { ix: -23, iz: -10, gx: 0, gz: 0, type: 'club', label: 'Club Vinewood' },
    { ix: -13, iz: -2, gx: 2, gz: 0, type: 'club', label: 'Club Vinewood' },
    { ix: -19, iz: -2, gx: 2, gz: 0, type: 'gunshop', label: 'Ammu-Nation Gun Shop' },
    { ix: -25, iz:  4, gx: 0, gz: 2, type: 'gunshop', label: 'Ammu-Nation Gun Shop' },
    { ix: -12, iz:  6, gx: 2, gz: 0, type: 'gunshop', label: 'Ammu-Nation Gun Shop' }
  ];
  const SPECIAL_PLOT_MAP = new Map(SPECIAL_LOCATIONS.map(s => [`${s.ix},${s.iz},${s.gx},${s.gz}`, s]));

  function getCellData(ix, iz) {
    const key = ix + ',' + iz;
    if (blockDataCache.has(key)) return blockDataCache.get(key);

    const cx = ix * BLOCK_SIZE + BLOCK_SIZE * 0.5;
    const cz = iz * BLOCK_SIZE + BLOCK_SIZE * 0.5;
    const data = {
      ix, iz, cx, cz, zone: 'wild', isPark: false, parkKind: 'trees',
      topo: getBlockRoadTopology(ix, iz),
      suburbLawns: [], driveways: [], planters: [], parkingLots: [], constructionSites: [],
      buildings: [], trees: [], lamps: [], props: []
    };
    blockDataCache.set(key, data);

    if (Math.abs(cx) > ISLAND_HALF - 260 || Math.abs(cz) > ISLAND_HALF - 260) return data;

    if (isInCityBounds(cx, cz)) {
      if (isInAirport(cx, cz)) return data;

      const seed = ((ix * 73856093) ^ (iz * 19349663)) | 0;
      const rng = M.createRNG(seed);
      const zone = getCityZone(cx, cz);
      data.zone = zone;

      const isCivicPlaza = (ix === -19 && iz === -4);
      const parkChance = zone === 'downtown' ? 0.05 : (zone === 'suburbs' ? 0.14 : (zone === 'industrial' ? 0.04 : 0.13));
      if (isCivicPlaza || rng() < parkChance) {
        data.isPark = true;
        data.parkKind = isCivicPlaza ? 'fountain' : (rng() < 0.55 ? 'basketball' : 'fountain');
        for (let t = 0; t < 10; t++) {
          const tx = cx + (rng() - 0.5) * 98;
          const tz = cz + (rng() - 0.5) * 98;
          if (Math.hypot(tx - cx, tz - cz) < 22) continue; // keep center court / fountain clear
          if (!isClearOfCurvedAndElevated(tx, tz, 3.0)) continue;
          data.trees.push({
            x: tx, z: tz,
            scale: 0.9 + rng() * 0.55,
            palm: zone === 'downtown' || rng() < 0.45
          });
        }
      } else {
        // Structured non-random plots by district + GTA Parking Lots & Construction Sites for variety
        const inner = BLOCK_SIZE - ROAD_WIDTH - SIDEWALK_WIDTH * 2; // 127.6m
        const subGrid = (zone === 'suburbs' || zone === 'industrial') ? 2 : 3;
        const plotSize = inner / subGrid;
        const allowSpecialLot = !isProtectedGridCell(ix, iz);
        const makeParkingLot = allowSpecialLot && (zone === 'midtown' || zone === 'south_central') && rng() < 0.22;
        const makeConstruction = allowSpecialLot && (zone === 'downtown' || zone === 'industrial') && rng() < 0.14;

        for (let gx = 0; gx < subGrid; gx++) {
          for (let gz = 0; gz < subGrid; gz++) {
            const px = cx - inner * 0.5 + (gx + 0.5) * plotSize;
            const pz = cz - inner * 0.5 + (gz + 0.5) * plotSize;
            const specialSpec = SPECIAL_PLOT_MAP.get(`${ix},${iz},${gx},${gz}`);

            if (!specialSpec && makeParkingLot && gx === 0 && gz === 0) {
              data.parkingLots.push({ x: px, z: pz, w: plotSize - 4, d: plotSize - 4 });
              continue;
            }
            if (!specialSpec && makeConstruction && gx === 1 && gz === 1) {
              data.constructionSites.push({ x: px, z: pz, w: plotSize - 4, d: plotSize - 4 });
              continue;
            }

            let w, d, h, styleIdx, type, bx = px, bz = pz;
            if (zone === 'suburbs') {
              // Neat suburban grass lot with human-scaled pitched-roof home & front driveway
              w = 13 + rng() * 4.5;
              d = 11 + rng() * 3.5;
              h = 6.2 + rng() * 2.8;
              styleIdx = rng() < 0.5 ? 2 : 3;
              type = 'house';
              const yardOffX = (gx === 0 ? 4.5 : -4.5);
              const yardOffZ = (gz === 0 ? 4.5 : -4.5);
              bx = px + yardOffX;
              bz = pz + yardOffZ;
            } else if (zone === 'downtown') {
              w = 16 + rng() * 8;
              d = 15 + rng() * 8;
              h = 34 + rng() * 86;
              styleIdx = rng() < 0.72 ? 0 : (rng() < 0.5 ? 1 : 2);
              type = rng() < 0.55 ? 'office' : 'apartment';
            } else if (zone === 'industrial') {
              w = 18 + rng() * 9;
              d = 16 + rng() * 8;
              h = 9 + rng() * 9;
              styleIdx = 4;
              type = 'warehouse';
            } else {
              // Midtown / South Central commercial & apartments
              w = 14 + rng() * 6;
              d = 14 + rng() * 5;
              h = zone === 'south_central' ? (8 + rng() * 10) : (14 + rng() * 24);
              styleIdx = Math.floor(1 + rng() * 3);
              type = zone === 'south_central' ? (rng() < 0.5 ? 'apartment' : 'house') : (rng() < 0.5 ? 'apartment' : 'office');
            }
            if (specialSpec) {
              type = specialSpec.type;
            }

            const clearR = Math.hypot(w, d) * 0.5 + 3.5;
            if (!specialSpec && !isClearOfCurvedAndElevated(bx, bz, clearR, true)) {
              continue;
            }
            if (zone === 'suburbs') {
              data.suburbLawns.push({ x: px, z: pz, w: plotSize - 2.0, d: plotSize - 2.0 });
              const driveZ = gz === 0 ? pz - plotSize * 0.25 : pz + plotSize * 0.25;
              if (isClearOfCurvedAndElevated(bx - 4, driveZ, 4.0, true)) {
                data.driveways.push({ x: bx - 4, z: driveZ, w: 5.5, d: plotSize * 0.48 });
              }
              if (isClearOfCurvedAndElevated(bx + 9.5, bz - 7.5, 2.8, true)) {
                data.trees.push({ x: bx + 9.5, z: bz - 7.5, scale: 0.85 + rng() * 0.3, palm: false });
              }
              if (isClearOfCurvedAndElevated(bx - 10.0, bz + 7.0, 2.8, true)) {
                data.trees.push({ x: bx - 10.0, z: bz + 7.0, scale: 0.8 + rng() * 0.25, palm: rng() < 0.2 });
              }
            }

            let doorSide = 0;
            if (subGrid === 2) {
              doorSide = gz === 1 ? 0 : 1;
              if (zone !== 'suburbs' && rng() < 0.5) doorSide = gx === 1 ? 2 : 3;
            } else {
              if (gz === subGrid - 1) doorSide = 0;
              else if (gz === 0) doorSide = 1;
              else if (gx === subGrid - 1) doorSide = 2;
              else if (gx === 0) doorSide = 3;
              else doorSide = Math.floor(rng() * 4);
            }
            let doorX = bx, doorZ = bz, doorAngle = 0;
            if (doorSide === 0) { doorZ = bz + d * 0.5 + 0.6; doorAngle = 0; }
            else if (doorSide === 1) { doorZ = bz - d * 0.5 - 0.6; doorAngle = Math.PI; }
            else if (doorSide === 2) { doorX = bx + w * 0.5 + 0.6; doorAngle = Math.PI * 0.5; }
            else { doorX = bx - w * 0.5 - 0.6; doorAngle = -Math.PI * 0.5; }

            data.buildings.push({
              id: `b_${ix}_${iz}_${gx}_${gz}`,
              ix, iz,
              seed: (seed + gx * 31 + gz * 97) | 0,
              x: bx, z: bz, w, d, h,
              baseY: CITY_GROUND_Y + 0.3,
              styleIdx, type,
              doorSide,
              doorX, doorY: CITY_GROUND_Y + 0.3, doorZ, doorAngle,
              hasNeon: (zone === 'downtown' && rng() < 0.45) || (zone === 'midtown' && rng() < 0.18),
              hasWindows: zone !== 'industrial',
              collapsed: false,
              windows: []
            });
          }
        }

        // Controlled grass planter beds + lush palm trees along the avenue curb & medians!
        if (zone !== 'suburbs') {
          const swCurbOff = (BLOCK_SIZE - ROAD_WIDTH) * 0.5 - 1.6;
          const planterOffsets = [
            { x: cx - swCurbOff, z: cz - 34, w: 2.2, d: 12.0 },
            { x: cx + swCurbOff, z: cz + 34, w: 2.2, d: 12.0 },
            { x: cx + 34, z: cz - swCurbOff, w: 12.0, d: 2.2 },
            { x: cx - 34, z: cz + swCurbOff, w: 12.0, d: 2.2 },
            { x: cx - swCurbOff, z: cz + 14, w: 2.2, d: 10.0 },
            { x: cx + swCurbOff, z: cz - 14, w: 2.2, d: 10.0 }
          ];
          for (const pl of planterOffsets) {
            if (!isClearOfCurvedAndElevated(pl.x, pl.z, 4.5, true)) continue;
            data.planters.push(pl);
            data.trees.push({
              x: pl.x,
              z: pl.z,
              scale: 0.95 + rng() * 0.35,
              palm: zone === 'downtown' || rng() < 0.72
            });
          }
        }
      }

      // Streetlights & detailed sidewalk props (filtered clear of curved roads & elevated ramps!)
      const edge = BLOCK_SIZE * 0.5 - ROAD_WIDTH * 0.5 - 1.2;
      for (const lp of [
        { x: cx - edge, z: cz - 22 }, { x: cx + edge, z: cz + 22 },
        { x: cx - 22, z: cz + edge, alongZ:true }, { x: cx + 22, z: cz - edge, alongZ:true },
        { x: cx - edge, z: cz - edge },
        { x: cx + edge, z: cz + edge },
        { x: cx - edge, z: cz + edge },
        { x: cx + edge, z: cz - edge }
      ]) {
        if (isClearOfCurvedAndElevated(lp.x, lp.z, 2.2, true)) data.lamps.push(lp);
      }
      for (const pr of [
        { kind: 'hydrant', x: cx - edge + 0.6, z: cz + 18 },
        { kind: 'trash', x: cx + edge - 0.6, z: cz - 18 },
        { kind: 'bench', x: cx - 16, z: cz + edge - 1.1, rot: 0 },
        { kind: 'meter', x: cx + edge - 0.4, z: cz + 12 },
        { kind: 'meter', x: cx - edge + 0.4, z: cz - 12 },
        { kind: 'newsbox', x: cx + 16, z: cz - edge + 1.0 },
        { kind: zone === 'downtown' ? 'speed35' : 'speed45', x: cx + edge - 0.8, z: cz - 44, rot: 0 },
        { kind: 'stop', x: cx - edge + 0.8, z: cz + 46, rot: Math.PI }
      ]) {
        if (isClearOfCurvedAndElevated(pr.x, pr.z, 2.2, true)) data.props.push(pr);
      }
      return data;
    }

    if (getIslandEdgeDist(cx, cz) > 220) {
      const seed = ((ix * 49979687) ^ (iz * 67867967)) | 0;
      const rng = M.createRNG(seed);
      const treeCount = isInMilitaryBase(cx, cz) ? 0 : 12;
      for (let t = 0; t < treeCount; t++) {
        const tx = cx + (rng() - 0.5) * (BLOCK_SIZE - 16);
        const tz = cz + (rng() - 0.5) * (BLOCK_SIZE - 16);
        const ty = getTerrainHeight(tx, tz);
        if (ty > 2 && !isBeach(tx,tz) && ty < 310 && !isOnRoad(tx, tz) && isClearOfCurvedAndElevated(tx, tz, 4.0, true) && getSurfaceType(tx, tz) !== 'water') {
          data.trees.push({ x: tx, z: tz, y: ty, scale: 0.9 + rng() * 0.9, palm: cx < -1200 && rng() < 0.35 });
        }
      }
      if (!isInMilitaryBase(cx, cz) && rng() < 0.08) {
        const bx = cx + (rng() - 0.5) * 60;
        const bz = cz + (rng() - 0.5) * 60;
        const by = getTerrainHeight(bx, bz);
        if (by > 2 && !isBeach(bx,bz) && by < 240 && !isOnRoad(bx, bz) && isClearOfCurvedAndElevated(bx, bz, 14.0, true)) {
          data.buildings.push({
            id: `cabin_${ix}_${iz}`, ix, iz, seed: seed + 555,
            x: bx, z: bz, w: 14, d: 12, h: 7, baseY: by - 1.0,
            styleIdx: 3, type: 'house',
            doorX: bx, doorY: by, doorZ: bz + 6.8, doorAngle: 0, hasNeon: false,
            collapsed: false, windows: []
          });
        }
      }
    }
    return data;
  }

  const staticBuildings = [];

  function initStaticLandmarks() {
    staticBuildings.length = 0;
    staticBuildings.push(
      { id: 'airport_terminal', seed: 8801, x: -4700, z: 4680, w: 180, d: 52, h: 24, baseY: CITY_GROUND_Y, styleIdx: 0, type: 'airport_terminal', doorX: -4700, doorY: CITY_GROUND_Y, doorZ: 4708, doorAngle: 0 },
      { id: 'airport_tower', seed: 8802, x: -4450, z: 4720, w: 24, d: 24, h: 68, baseY: CITY_GROUND_Y, styleIdx: 0, type: 'office', doorX: -4450, doorY: CITY_GROUND_Y, doorZ: 4734, doorAngle: 0 },
      { id: 'airport_hangar_1', seed: 8803, x: -5400, z: 4740, w: 80, d: 60, h: 22, baseY: CITY_GROUND_Y, styleIdx: 4, type: 'warehouse', doorX: -5400, doorY: CITY_GROUND_Y, doorZ: 4772, doorAngle: 0 },
      { id: 'airport_hangar_2', seed: 8804, x: -3900, z: 4740, w: 80, d: 60, h: 22, baseY: CITY_GROUND_Y, styleIdx: 4, type: 'warehouse', doorX: -3900, doorY: CITY_GROUND_Y, doorZ: 4772, doorAngle: 0 }
    );
    const mx = MILITARY_BASE.cx, mz = MILITARY_BASE.cz, my = MILITARY_BASE.groundY;
    staticBuildings.push(
      { id: 'mil_command', seed: 9901, x: mx + 120, z: mz - 120, w: 72, d: 48, h: 22, baseY: my, styleIdx: 5, type: 'military_bunker', doorX: mx + 120, doorY: my, doorZ: mz - 94, doorAngle: 0 },
      { id: 'mil_hangar_1', seed: 9902, x: mx - 120, z: mz - 160, w: 76, d: 54, h: 20, baseY: my, styleIdx: 5, type: 'warehouse', doorX: mx - 120, doorY: my, doorZ: mz - 131, doorAngle: 0 },
      { id: 'mil_barracks', seed: 9903, x: mx + 140, z: mz + 150, w: 64, d: 34, h: 14, baseY: my, styleIdx: 5, type: 'military_bunker', doorX: mx + 140, doorY: my, doorZ: mz + 131, doorAngle: Math.PI },
      { id: 'mil_radar_bunker', seed: 9904, x: mx - 200, z: mz + 170, w: 42, d: 42, h: 18, baseY: my, styleIdx: 5, type: 'military_bunker', doorX: mx - 200, doorY: my, doorZ: mz + 147, doorAngle: Math.PI }
    );
  }

  function syncSkylineBuilding(b, hideInActiveCell = false) {
    if (!distantSkylineMesh || b.skylineIdx === undefined) return;
    if (b.collapsed || hideInActiveCell) {
      _skyDummy.position.set(b.x, -1000, b.z);
      _skyDummy.scale.set(0, 0, 0);
    } else {
      _skyDummy.position.set(b.x, b.baseY + b.h * 0.5 - 0.5, b.z);
      _skyDummy.scale.set(b.w - 0.8, b.h - 0.6, b.d - 0.8);
    }
    _skyDummy.updateMatrix();
    distantSkylineMesh.setMatrixAt(b.skylineIdx, _skyDummy.matrix);
    distantSkylineMesh.instanceMatrix.needsUpdate = true;
    GTA.Visibility?.instancesChanged?.(distantSkylineMesh,b.skylineIdx,b.skylineIdx+1);
  }

  function syncSkylineCell(cellKey, isActive) {
    const list = skylineByCell.get(cellKey);
    if (list && distantSkylineMesh) {
      for (const b of list) {
        if (b.collapsed || isActive) {
          _skyDummy.position.set(b.x, -1000, b.z);
          _skyDummy.scale.set(0, 0, 0);
        } else {
          _skyDummy.position.set(b.x, b.baseY + b.h * 0.5 - 0.5, b.z);
          _skyDummy.scale.set(b.w - 0.6, b.h - 0.5, b.d - 0.6);
        }
        _skyDummy.updateMatrix();
        distantSkylineMesh.setMatrixAt(b.skylineIdx, _skyDummy.matrix);
      }
      distantSkylineMesh.instanceMatrix.needsUpdate = true;
      GTA.Visibility?.instancesChanged?.(distantSkylineMesh,list[0].skylineIdx,list[list.length-1].skylineIdx+1);
    }

    const tList = distantTreesByCell.get(cellKey);
    if (tList && distantTreesMesh) {
      for (const tr of tList) {
        if (isActive) {
          _skyDummy.position.set(tr.x, -1000, tr.z);
          _skyDummy.scale.set(0, 0, 0);
        } else {
          _skyDummy.position.set(tr.x, tr.y + tr.h * 0.5, tr.z);
          _skyDummy.scale.set(tr.r, tr.h, tr.r);
        }
        _skyDummy.updateMatrix();
        distantTreesMesh.setMatrixAt(tr.idx, _skyDummy.matrix);
      }
      distantTreesMesh.instanceMatrix.needsUpdate = true;
      GTA.Visibility?.instancesChanged?.(distantTreesMesh,tList[0].idx,tList[tList.length-1].idx+1);
    }
  }

  // Distant Horizons-style full-island terrain + full-island building & forest LOD impostors!
  function buildDistantLODs() {
    // 1. Distant full-island terrain mesh (256x256, polygon-offset & fragment-discarded inside loaded near terrain chunks)
    const segs = 256;
    const geo = new THREE.PlaneGeometry(ISLAND_HALF * 2, ISLAND_HALF * 2, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const rawH = getRawBaseTerrainHeight(vx, vz);
      const h = rawH - 0.35;
      pos.setY(i, h);
      const edgeDist = getIslandEdgeDist(vx, vz);
      if ((edgeDist < 340 || isBeach(vx,vz)) && rawH < 14) tmp.setHex(0xd4be8d);
      else if (isInCityBounds(vx,vz)) tmp.setHex(0x3b424c);
      else if (rawH > 400) tmp.setHex(0xdce4ea);
      else if (rawH > 190) tmp.setHex(0x6e6a64);
      else tmp.setHex(0x47733a);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    distantClipUniform = { value: new THREE.Vector4(1e9, 1e9, -1e9, -1e9) };
    const distMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2
    });
    distMat.onBeforeCompile = (shader) => {
      shader.uniforms.uActiveBounds = distantClipUniform;
      shader.vertexShader = 'varying vec2 vDistXZ;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvDistXZ = position.xz;'
      );
      shader.fragmentShader = 'uniform vec4 uActiveBounds;\nvarying vec2 vDistXZ;\n' + shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (vDistXZ.x > uActiveBounds.x && vDistXZ.x < uActiveBounds.z && vDistXZ.y > uActiveBounds.y && vDistXZ.y < uActiveBounds.w) discard;'
      );
    };
    distantTerrainMesh = new THREE.Mesh(geo, distMat);
    distantTerrainMesh.frustumCulled = false;
    scene.add(distantTerrainMesh);

    // 2. Full-Island Distant Buildings InstancedMesh (1 draw call for every building across the 10x10 mile island)
    skylineBoxes.length = 0;
    skylineByCell.clear();
    distantTrees.length = 0;
    distantTreesByCell.clear();

    const maxCell = Math.floor(ISLAND_HALF / BLOCK_SIZE) - 1;
    for (let ix = -maxCell; ix <= maxCell; ix++) {
      for (let iz = -maxCell; iz <= maxCell; iz++) {
        const cell = getCellData(ix, iz);
        for (const b of cell.buildings) {
          skylineBoxes.push(b);
        }
        if (cell.trees && cell.trees.length > 0) {
          const cKey = ix + ',' + iz;
          for (let ti = 0; ti < cell.trees.length; ti++) {
            const t = cell.trees[ti];
            const ty = getTerrainHeight(t.x, t.z);
            if (ty < 1.2) continue;
            const tr = {
              x: t.x,
              y: ty,
              z: t.z,
              r: (t.scale || 1) * 3.1,
              h: (t.scale || 1) * 8.5,
              kind: t.kind,
              cKey
            };
            distantTrees.push(tr);
          }
        }
      }
    }

    if (skylineBoxes.length > 0) {
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      const skyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      distantSkylineMesh = new THREE.InstancedMesh(boxGeo, skyMat, skylineBoxes.length);
      distantSkylineMesh.frustumCulled = false;
      skylineBoxes.forEach((b, idx) => {
        b.skylineIdx = idx;
        const cKey = b.ix + ',' + b.iz;
        let arr = skylineByCell.get(cKey);
        if (!arr) { arr = []; skylineByCell.set(cKey, arr); }
        arr.push(b);
        const wall=mats.trimWalls[b.styleIdx]||mats.stonePlinth;
        distantSkylineMesh.setColorAt(idx,wall.color);
        syncSkylineBuilding(b, activeBlockCells.has(cKey));
      });
      if (distantSkylineMesh.instanceColor) distantSkylineMesh.instanceColor.needsUpdate = true;
      scene.add(distantSkylineMesh);
    }

    if (distantTrees.length > 0) {
      const treeGeo = new THREE.ConeGeometry(1, 1, 5);
      const treeMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      distantTreesMesh = new THREE.InstancedMesh(treeGeo, treeMat, distantTrees.length);
      distantTreesMesh.frustumCulled = false;
      const tCol = new THREE.Color();
      distantTrees.forEach((tr, idx) => {
        tr.idx = idx;
        let arr = distantTreesByCell.get(tr.cKey);
        if (!arr) { arr = []; distantTreesByCell.set(tr.cKey, arr); }
        arr.push(tr);
        tCol.setHex(tr.kind === 'pine' ? 0x1e4d2b : (tr.kind === 'palm' ? 0x3b7a37 : 0x2f6830));
        distantTreesMesh.setColorAt(idx, tCol);
        if (activeBlockCells.has(tr.cKey)) {
          _skyDummy.position.set(tr.x, -1000, tr.z);
          _skyDummy.scale.set(0, 0, 0);
        } else {
          _skyDummy.position.set(tr.x, tr.y + tr.h * 0.5, tr.z);
          _skyDummy.scale.set(tr.r, tr.h, tr.r);
        }
        _skyDummy.updateMatrix();
        distantTreesMesh.setMatrixAt(idx, _skyDummy.matrix);
      });
      if (distantTreesMesh.instanceColor) distantTreesMesh.instanceColor.needsUpdate = true;
      distantTreesMesh.instanceMatrix.needsUpdate = true;
      scene.add(distantTreesMesh);
    }
  }

  function buildStaticLandmarkMeshes() {
    landmarkGroup = new THREE.Group();
    scene.add(landmarkGroup);

    const r1 = new THREE.Mesh(new THREE.PlaneGeometry(2400, 72), mats.runway);
    r1.rotation.x = -Math.PI / 2;
    r1.position.set(-4700, CITY_GROUND_Y + 0.08, 5200);
    landmarkGroup.add(r1);

    const r2 = new THREE.Mesh(new THREE.PlaneGeometry(2200, 66), mats.runway);
    r2.rotation.x = -Math.PI / 2;
    r2.position.set(-4700, CITY_GROUND_Y + 0.08, 5650);
    landmarkGroup.add(r2);

    const apron = new THREE.Mesh(new THREE.PlaneGeometry(2600, 480), mats.roadApron);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(-4700, CITY_GROUND_Y + 0.05, 4860);
    landmarkGroup.add(apron);

    const mx = MILITARY_BASE.cx, mz = MILITARY_BASE.cz, my = MILITARY_BASE.groundY;
    const milApron = new THREE.Mesh(new THREE.CircleGeometry(460, 24), mats.milFloor);
    milApron.rotation.x = -Math.PI / 2;
    milApron.position.set(mx, my + 0.08, mz);
    landmarkGroup.add(milApron);

    const milRunway = new THREE.Mesh(new THREE.PlaneGeometry(760, 44), mats.runway);
    milRunway.rotation.x = -Math.PI / 2;
    milRunway.position.set(mx, my + 0.12, mz + 20);
    landmarkGroup.add(milRunway);

    for (const a of [0.4, 1.4, 2.5, 3.8, 4.9, 5.8]) {
      const tx = mx + Math.cos(a) * 430;
      const tz = mz + Math.sin(a) * 430;
      const tw = new THREE.Mesh(new THREE.BoxGeometry(7, 22, 7), mats.milWall);
      tw.position.set(tx, my + 11, tz);
      landmarkGroup.add(tw);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
      beacon.position.set(tx, my + 23, tz);
      landmarkGroup.add(beacon);
    }

    const dish = new THREE.Mesh(new THREE.CylinderGeometry(12, 3, 5, 12), mats.milAccent);
    dish.position.set(mx - 200, my + 22, mz + 170);
    dish.rotation.x = 0.4;
    landmarkGroup.add(dish);
    milRadarDish = dish;

    const lakeWater = new THREE.Mesh(
      new THREE.CircleGeometry(520, 24),
      new THREE.MeshLambertMaterial({ color: 0x1a6e8e, transparent: true, opacity: 0.85 })
    );
    lakeWater.rotation.x = -Math.PI / 2;
    lakeWater.position.set(ALPINE_LAKE.cx, ALPINE_LAKE.waterY, ALPINE_LAKE.cz);
    landmarkGroup.add(lakeWater);

    landmarkShadowCasters.length = 0;
    for (const b of staticBuildings) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mats.facades[b.styleIdx]);
      mesh.position.set(b.x, b.baseY + b.h * 0.5, b.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      b.mesh = mesh;
      landmarkShadowCasters.push({ mesh, x: b.x, z: b.z, building: b });
      landmarkGroup.add(mesh);
    }

    // Elevated Concrete Expressways (Viaduct Decks, Sloped 260m On-Ramps, Pier Struts & Jersey Barriers)
    const slabMat = mats.curb;
    const roadMat = mats.roadApron;
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (const hw of ELEVATED_HIGHWAYS) {
      const isNS = hw.axis === 'ns';
      const w = hw.halfW * 2;
      const crossing = ELEVATED_HIGHWAYS.filter(other => other.axis !== hw.axis &&
        other.coord >= hw.flatMin && other.coord <= hw.flatMax &&
        hw.coord >= other.flatMin && hw.coord <= other.flatMax).sort((a,b) => a.coord-b.coord);
      const openings=CURVED_ROADS.filter(r=>r.isElevated&&(r.deck||13)===hw.deckY)
        .flatMap(r=>r.pts.filter(p=>Math.abs(p.y-hw.deckY)<1 && Math.abs((isNS?p.x:p.z)-hw.coord)<r.halfW+hw.halfW)
        .map(p=>isNS?p.z:p.x)).sort((a,b)=>a-b);
      function span(start, end, junction) {
        const len = end-start, mid = (end+start)/2;
        if (len < 0.001) return;
        function beam(width, height, y, offset, mat,len=end-start,mid=(end+start)/2) {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(isNS ? width : len, height, isNS ? len : width), mat);
          mesh.position.set(isNS ? hw.coord+offset : mid, hw.deckY+y, isNS ? mid : hw.coord+offset);
          mesh.receiveShadow = true;
          landmarkGroup.add(mesh);
        }
        beam(w,1.4,-0.72,0,slabMat);
        beam(junction ? w : w-1.4,0.04,0,0,roadMat);
        if (!junction) {
          beam(0.35,0.02,0.03,0,stripeMat);
          let from=start;
          for(const center of [...openings,end+28]){
            const to=Math.min(end,center-28);
            if(to>from)for(const side of [-1,1])beam(.65,1.05,.5,side*(hw.halfW-.35),slabMat,to-from,(to+from)/2);
            from=Math.max(from,center+28);
          }
        }
      }
      let cursor = hw.flatMin;
      for (const other of crossing) {
        const start = other.coord-other.halfW, end = other.coord+other.halfW;
        span(cursor,start,false);
        // One shared, unmarked deck with openings on all four sides.
        if (isNS) span(start,end,true);
        cursor = end;
      }
      span(cursor,hw.flatMax,false);

      // Twin outer sidewalk-edge concrete columns & crosshead beams every 64m (ground avenue stays unobstructed!)
      const colGeo = new THREE.CylinderGeometry(0.95, 1.15, hw.deckY - CITY_GROUND_Y - 0.8, 8);
      const capGeo = new THREE.BoxGeometry(isNS ? ROAD_WIDTH+4 : 2.2, 1.1, isNS ? 2.2 : ROAD_WIDTH+4);
      colGeo.userData.shared=capGeo.userData.shared=true;
      for (let pos = hw.flatMin; pos <= hw.flatMax; pos += 64) {
        if (Math.abs(pos-Math.round(pos/BLOCK_SIZE)*BLOCK_SIZE)<16)continue;
        const baseX=isNS?hw.coord:pos,baseZ=isNS?pos:hw.coord;
        const curve=getCurvedRoadHit(baseX,baseZ);
        if(curve && curve.dist<curve.road.halfW+12 && curve.y<hw.deckY+2)continue;
        for (const s of [-1, 1]) {
          const col = new THREE.Mesh(colGeo, slabMat);
          col.position.set(
            isNS ? hw.coord + s * (ROAD_WIDTH*.5+1.4) : pos,
            CITY_GROUND_Y + (hw.deckY - CITY_GROUND_Y - 0.8) * 0.5,
            isNS ? pos : hw.coord + s * (ROAD_WIDTH*.5+1.4)
          );
          col.castShadow = true;
          landmarkShadowCasters.push({ mesh: col, x: col.position.x, z: col.position.z });
          landmarkGroup.add(col);
        }
        const cap = new THREE.Mesh(capGeo, slabMat);
        cap.position.set(isNS ? hw.coord : pos, hw.deckY - 1.35, isNS ? pos : hw.coord);
        landmarkGroup.add(cap);
      }

      // 2 Sloped On/Off Ramps connecting smoothly down to CITY_GROUND_Y
      const ramps = [];
      if (hw.flatMin > hw.min + 1) ramps.push({ start: hw.min, end: hw.flatMin, y0: CITY_GROUND_Y + 0.08, y1: hw.deckY });
      if (hw.max > hw.flatMax + 1) ramps.push({ start: hw.flatMax, end: hw.max, y0: hw.deckY, y1: CITY_GROUND_Y + 0.08 });
      for (const rp of ramps) {
        const dx = rp.end - rp.start;
        const dy = rp.y1 - rp.y0;
        const hyp = Math.hypot(dx, dy);
        const pitch = Math.atan2(dy, dx);
        const mid = (rp.start + rp.end) * 0.5;
        const midY = (rp.y0 + rp.y1) * 0.5;

        const rpGrp = new THREE.Group();
        rpGrp.position.set(isNS ? hw.coord : mid, midY, isNS ? mid : hw.coord);
        if (isNS) rpGrp.rotation.x = -pitch;
        else rpGrp.rotation.z = pitch;

        const rDeck = new THREE.Mesh(new THREE.BoxGeometry(isNS ? w : hyp, 1.1, isNS ? hyp : w), slabMat);
        rDeck.position.y = -0.55;
        const rTop = new THREE.Mesh(new THREE.PlaneGeometry(isNS ? w - 1.4 : hyp, isNS ? hyp : w - 1.4), roadMat);
        rTop.rotation.x = -Math.PI / 2;
        rTop.position.y = 0.02;
        rpGrp.add(rDeck, rTop);

        const rRailGeo = new THREE.BoxGeometry(isNS ? 0.65 : hyp, 0.95, isNS ? hyp : 0.65);
        for (const s of [-1, 1]) {
          const rr = new THREE.Mesh(rRailGeo, slabMat);
          rr.position.set(isNS ? s * (hw.halfW - 0.35) : 0, 0.45, isNS ? 0 : s * (hw.halfW - 0.35));
          rpGrp.add(rr);
        }
        landmarkGroup.add(rpGrp);
      }
    }

    // Overhead Freeway Exit Sign Gantries
    const gantryGreen = new THREE.MeshLambertMaterial({ color: 0x15803d });
    for (const g of [
      { x: -1280, z: -610, rotY: 0 },
      { x: -1280, z: 1210, rotY: 0 },
      { x: -4160, z: -710, rotY: 0 },
      { x: -2810, z: -1600, rotY: Math.PI * 0.5 }
    ]) {
      const grp = new THREE.Group();
      grp.position.set(g.x, ELEVATED_DECK_Y, g.z);
      grp.rotation.y = g.rotY;
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 6.2, 6), mats.pole);
      postL.position.set(-9.5, 3.1, 0);
      const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 6.2, 6), mats.pole);
      postR.position.set(9.5, 3.1, 0);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.35, 0.35), mats.pole);
      bar.position.set(0, 6.0, 0);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.5, 0.28), gantryGreen);
      sign.position.set(3.2, 5.4, 0);
      grp.add(postL, postR, bar, sign);
      landmarkGroup.add(grp);
    }

    // Del Perro / Vespucci Ocean Pier & Illuminated Ferris Wheel Landmark
    const pierWood = new THREE.MeshLambertMaterial({ color: 0x7c5338 });
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(300, 1.2, 22), pierWood);
    pierDeck.position.set(-8090, 4.2, -480);
    landmarkGroup.add(pierDeck);
    for (let px = -7960; px >= -8220; px -= 26) {
      for (const pz of [-489, -471]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 9.0, 6), pierWood);
        pile.position.set(px, 0.2, pz);
        landmarkGroup.add(pile);
      }
    }
    const pierBooth = new THREE.Mesh(new THREE.BoxGeometry(22, 6.5, 14), mats.facades[2]);
    pierBooth.position.set(-8160, 8.0, -480);
    landmarkGroup.add(pierBooth);
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(13, 0.45, 8, 24), new THREE.MeshBasicMaterial({ color: 0xec4899 }));
    wheelRim.position.set(-8205, 19.5, -480);
    landmarkGroup.add(wheelRim);
    const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 28, 6), mats.pole);
    wheelHub.rotation.z = 0.32;
    wheelHub.position.set(-8205, 11.5, -480);
    landmarkGroup.add(wheelHub);

    // Vinewood Hillside Landmark Sign overlooking Vinewood Hills & Downtown
    const vwGroup = new THREE.Group();
    vwGroup.position.set(-1920, getRawBaseTerrainHeight(-1920, -4760) + 12, -4760);
    const vwMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let li = 0; li < 8; li++) {
      const lx = (li - 3.5) * 18;
      const letter = new THREE.Mesh(new THREE.BoxGeometry(10, 18, 2.2), vwMat);
      letter.position.set(lx, 9, 0);
      const strut = new THREE.Mesh(new THREE.BoxGeometry(1.4, 24, 1.4), mats.pole);
      strut.position.set(lx, 5, -3);
      strut.rotation.x = 0.25;
      vwGroup.add(letter, strut);
    }
    landmarkGroup.add(vwGroup);

    // 3D Extruded Curved Roads (Paved Mountain Highways, Winding Hill Roads, City Boulevards, Dirt Trails & Elevated Cloverleaf Loops)
    const dirtMat = new THREE.MeshLambertMaterial({ color: 0x7c5e3c });
    // Subtract convex road footprints in XZ, interpolating height at each cut.
    // Keep the original triangle winding so backface culling still works.
    const footprint = points => ({
      points,
      minX: Math.min(...points.map(p=>p.x)), maxX: Math.max(...points.map(p=>p.x)),
      minZ: Math.min(...points.map(p=>p.z)), maxZ: Math.max(...points.map(p=>p.z))
    });
    const rect = (x,z,w,d) => footprint([{x:x-w,z:z-d},{x:x+w,z:z-d},{x:x+w,z:z+d},{x:x-w,z:z+d}]);
    const roads = {0:[],[ELEVATED_DECK_Y]:[]};
    for (const h of ELEVATED_HIGHWAYS) {
      const m = (h.flatMin+h.flatMax)/2, r = (h.flatMax-h.flatMin)/2;
      roads[ELEVATED_DECK_Y].push(h.axis==='ns' ? rect(h.coord,m,h.halfW,r) : rect(m,h.coord,r,h.halfW));
    }
    function subtract(poly, mask) {
      const pieces = [];
      for (let k=0; k<mask.length; k++) {
        const a=mask[k], b=mask[(k+1)%mask.length];
        const side = p => (b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
        const inside=[], outside=[];
        let p=poly[poly.length-1], u=side(p);
        for (const q of poly) {
          const v=side(q);
          if ((u<0)!==(v<0)) {
            const t=u/(u-v);
            const cut={x:p.x+t*(q.x-p.x), y:p.y+t*(q.y-p.y), z:p.z+t*(q.z-p.z)};
            inside.push(cut);
            outside.push(cut);
          }
          (v<0 ? outside : inside).push(q);
          p=q; u=v;
        }
        if (outside.length>=3) pieces.push(outside);
        if (inside.length<3) break;
        poly=inside;
      }
      return pieces;
    }
    let masks, pending;
    const buildRibbonGeo = (pts, halfW, yOff, pavement = false) => {
      const n = pts.length;
      const pos = new Float32Array(n * 2 * 3);
      const idx = [];
      for (let i = 0; i < n; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(n - 1, i + 1)];
        let tx = next.x - prev.x, tz = next.z - prev.z;
        const tLen = Math.hypot(tx, tz) || 1;
        tx /= tLen; tz /= tLen;
        const nx = -tz, nz = tx;
        const py = (pts[i].y !== undefined ? pts[i].y : CITY_GROUND_Y) + yOff;
        const vi = i * 6;
        pos[vi] = pts[i].x + nx * halfW;
        pos[vi + 1] = py;
        pos[vi + 2] = pts[i].z + nz * halfW;
        pos[vi + 3] = pts[i].x - nx * halfW;
        pos[vi + 4] = py;
        pos[vi + 5] = pts[i].z - nz * halfW;
        if (i < n - 1) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          idx.push(a, c, b, b, c, d);
        }
      }
      const vertices = [];
      for (let i=0; i<idx.length; i+=3) {
        const tri = idx.slice(i,i+3).map(k => ({x:pos[k*3],y:pos[k*3+1],z:pos[k*3+2]}));
        const box = footprint(tri);
        if (pavement) pending.push(footprint(tri.slice().reverse()));
        let pieces=[tri];
        for (const m of masks) {
          if (box.maxX<=m.minX || box.minX>=m.maxX || box.maxZ<=m.minZ || box.minZ>=m.maxZ) continue;
          pieces=pieces.flatMap(poly=>subtract(poly,m.points));
          if (!pieces.length) break;
        }
        for (const poly of pieces) for (let k=2;k<poly.length;k++) {
          for (const v of [poly[0],poly[k-1],poly[k]]) vertices.push(v.x,v.y,v.z);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
      g.computeVertexNormals();
      return g;
    };

    // Vertical fascia closes the gap between pavement and underside.
    function edgeWall(points){
      const vertices=[];
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i];
        if(a.y<3&&b.y<3)continue;
        if(masks.some(m=>a.x>=m.minX&&a.x<=m.maxX&&a.z>=m.minZ&&a.z<=m.maxZ&&
          m.points.every((v,j)=>{
            const u=m.points[(j+1)%m.points.length];
            return (u.x-v.x)*(a.z-v.z)>=(u.z-v.z)*(a.x-v.x);
          })))continue;
        const low=p=>[p.x,p.y-.56,p.z],high=p=>[p.x,p.y+.39,p.z];
        vertices.push(...low(a),...low(b),...high(a),...high(a),...low(b),...high(b));
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      geo.computeVertexNormals();
      landmarkGroup.add(new THREE.Mesh(geo,fascia));
    }
    const fascia=new THREE.MeshLambertMaterial({color:0x898880,side:THREE.DoubleSide});
    function isOnRoadBelow(p,rd){
      if(ELEVATED_HIGHWAYS.some(h=>Math.abs((h.axis==='ns'?p.x:p.z)-h.coord)<h.halfW+2))return true;
      return CURVED_ROADS.some(r=>r!==rd&&r.pts.some((q,i)=>{
        if(!i)return false;
        const a=r.pts[i-1],dx=q.x-a.x,dz=q.z-a.z;
        const t=M.clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
        return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)<r.halfW+2;
      }));
    }
    for (const rd of CURVED_ROADS) {
      const layer = roads[rd.isElevated?(rd.deck||ELEVATED_DECK_Y):0] ??= [];
      masks = layer.slice();
      pending = [];
      if (!rd.isElevated) {
        const r=ROAD_WIDTH/2, half=BLOCK_SIZE/2;
        for (let ix=Math.floor(rd.bounds.minX/BLOCK_SIZE)-1; ix<=Math.ceil(rd.bounds.maxX/BLOCK_SIZE); ix++) {
          for (let iz=Math.floor(rd.bounds.minZ/BLOCK_SIZE)-1; iz<=Math.ceil(rd.bounds.maxZ/BLOCK_SIZE); iz++) {
            const x=ix*BLOCK_SIZE, z=iz*BLOCK_SIZE;
            if (!isInCityBounds(x+half,z+half) || isInAirport(x+half,z+half)) continue;
            const t=getBlockRoadTopology(ix,iz);
            if (t.westMode!=='none'||t.northMode!=='none') masks.push(rect(x,z,r,r));
            if (t.westMode==='full') masks.push(rect(x,z+half,r,half-r));
            if (t.northMode==='full') masks.push(rect(x+half,z,half-r,r));
            for (const ns of [true,false]) {
              if ((ns?t.westMode:t.northMode)!=='dead_end') continue;
              masks.push(ns?rect(x,z+50,r,50-r):rect(x+50,z,50-r,r));
              masks.push(footprint(Array.from({length:20},(_,k)=>({
                x:x+(ns?0:88)+20*Math.cos(k*Math.PI/10), z:z+(ns?88:0)+20*Math.sin(k*Math.PI/10)
              }))));
            }
          }
        }
      }
      const isDirt = rd.kind === 'dirt_trail';
      const surfMat = isDirt ? dirtMat : roadMat;
      const roadMesh = new THREE.Mesh(buildRibbonGeo(rd.pts, rd.halfW, rd.isElevated ? 0.02 : 0.05, true), surfMat);
      layer.push(...pending);
      roadMesh.receiveShadow = true;
      landmarkGroup.add(roadMesh);
      if (rd.pts[0] && (rd.kind === 'highway' || rd.kind === 'mountain_road') && !rd.isElevated) {
        const roadBase = new THREE.Mesh(buildRibbonGeo(rd.pts, rd.halfW + 0.9, -0.55), slabMat);
        landmarkGroup.add(roadBase);
        const pierGeo = new THREE.CylinderGeometry(0.95, 1.25, 1, 8);
        for (let i = 2; i < rd.pts.length - 2; i += 3) {
          const p = rd.pts[i];
          const gY = getRawTerrainHeight(p.x, p.z);
          const gap = (p.y - 0.5) - gY;
          if (gap > 2.0) {
            const pier = new THREE.Mesh(pierGeo, slabMat);
            pier.scale.set(1, gap + 4, 1);
            pier.position.set(p.x, gY + gap * 0.5 - 1.5, p.z);
            landmarkGroup.add(pier);
          }
        }
      }

      if (!isDirt) {
        const stripe = new THREE.Mesh(buildRibbonGeo(rd.pts, 0.24, rd.isElevated ? 0.07 : 0.12), stripeMat);
        landmarkGroup.add(stripe);
        // Concrete edge curbs / bridge guardrails along curved road edges
        for (const side of [-1, 1]) {
          const edgePts = rd.pts.map((p, idx) => {
            const prev = rd.pts[Math.max(0, idx - 1)];
            const next = rd.pts[Math.min(rd.pts.length - 1, idx + 1)];
            let tx = next.x - prev.x, tz = next.z - prev.z;
            const tl = Math.hypot(tx, tz) || 1;
            tx /= tl; tz /= tl;
            return { x: p.x + (-tz) * side * (rd.halfW + 0.35), y: p.y, z: p.z + tx * side * (rd.halfW + 0.35) };
          });
          const pavementMasks=masks;
          if(rd.isElevated){
            masks=masks.slice();
            for(const branch of CURVED_ROADS){
              if(!branch.slip||branch===rd||branch.deck!==rd.deck)continue;
              const p=branch.pts[0];
              masks.push(rect(p.x,p.z,35,35));
            }
          }
          const curbMesh = new THREE.Mesh(buildRibbonGeo(edgePts, 0.45, rd.isElevated ? 0.38 : 0.14), slabMat);
          if(rd.isElevated)edgeWall(edgePts);
          masks=pavementMasks;
          landmarkGroup.add(curbMesh);
        }
        if (rd.isElevated) {
          const underDeck = new THREE.Mesh(buildRibbonGeo(rd.pts, rd.halfW + 0.5, -0.55), slabMat);
          landmarkGroup.add(underDeck);
          const colGeo = new THREE.CylinderGeometry(0.85, 1.05, 1, 8);
          for (let i = 4; i < rd.pts.length - 3; i += (rd.slip?7:1)) {
            const p = rd.pts[i];
            const height=p.y-CITY_GROUND_Y-.5;
            if(height<1 || isOnCityRoad(p.x,p.z)||isOnRoadBelow(p,rd))continue;
            const col = new THREE.Mesh(colGeo, slabMat);
            col.scale.y=height;
            col.position.set(p.x,CITY_GROUND_Y+height*.5,p.z);
            landmarkGroup.add(col);
          }
        }
      }
    }
  }

  function createTerrainChunk(cx, cz, segs = 16) {
    const surfGeo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    surfGeo.rotateX(-Math.PI / 2);

    const surfPos = surfGeo.attributes.position;
    const surfCount = surfPos.count;
    const surfColors = new Float32Array(surfCount * 3);
    const hGrid = new Float32Array(surfCount);
    const worldX = cx * CHUNK_SIZE + CHUNK_SIZE * 0.5;
    const worldZ = cz * CHUNK_SIZE + CHUNK_SIZE * 0.5;

    const cGrass = new THREE.Color(0x47733a);
    const cCity = new THREE.Color(0x3a4046);
    const cSand = new THREE.Color(0x947245);
    const cRock = new THREE.Color(0x6e6a64);
    const cSnow = new THREE.Color(0xdce4ea);
    const cMil = new THREE.Color(0x555c47);
    const tmp = new THREE.Color();

    for (let i = 0; i < surfCount; i++) {
      const vx = worldX + surfPos.getX(i);
      const vz = worldZ + surfPos.getZ(i);
      const h = getRawBaseTerrainHeight(vx, vz);
      surfPos.setY(i, h);
      hGrid[i] = h;

      const edgeDist = getIslandEdgeDist(vx, vz);
      const roadHit = getCurvedRoadHit(vx, vz,true);
      if (isInMilitaryBase(vx, vz)) tmp.copy(cMil);
      else if ((edgeDist < 340 || isBeach(vx,vz)) && h < 6) tmp.copy(cSand).multiplyScalar(.55+.45*M.smoothstep(.05,1,h));
      else if (roadHit && roadHit.dist < roadHit.road.halfW) {
        tmp.setHex(roadHit.road.kind === 'dirt_trail' ? 0x7c5e3c : 0x2a2e36);
      }
      else if (isInCityBounds(vx,vz)) tmp.copy(isOnCityRoad(vx, vz) ? new THREE.Color(0x262930) : cCity);
      else if (h > 420) tmp.copy(cSnow);
      else if (h > 190) tmp.lerpColors(cGrass, cRock, M.smoothstep(190, 310, h));
      else tmp.copy(cGrass);

      surfColors[i * 3] = tmp.r;
      surfColors[i * 3 + 1] = tmp.g;
      surfColors[i * 3 + 2] = tmp.b;
    }

    surfGeo.computeVertexNormals();
    const surfNorm = surfGeo.attributes.normal;
    const surfIdx = surfGeo.index.array;

    // Add 16m downward perimeter skirt so neighboring terrain chunks at different LODs never show seam cracks
    const stride = segs + 1;
    const skirtVerts = stride * 4;
    const totalVerts = surfCount + skirtVerts;
    const totalIdx = surfIdx.length + segs * 4 * 6;

    const outPos = new Float32Array(totalVerts * 3);
    const outNorm = new Float32Array(totalVerts * 3);
    const outCol = new Float32Array(totalVerts * 3);
    const outIdx = totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);

    outPos.set(surfPos.array, 0);
    outNorm.set(surfNorm.array, 0);
    outCol.set(surfColors, 0);
    outIdx.set(surfIdx, 0);

    let vOff = surfCount;
    let iOff = surfIdx.length;
    const skirtDrop = 16.0;
    const pushSkirtEdge = (getIdx, flip) => {
      const baseV = vOff;
      for (let k = 0; k <= segs; k++) {
        const si = getIdx(k);
        const s3 = si * 3;
        const d3 = (baseV + k) * 3;
        outPos[d3] = outPos[s3];
        outPos[d3 + 1] = outPos[s3 + 1] - skirtDrop;
        outPos[d3 + 2] = outPos[s3 + 2];
        outNorm[d3] = outNorm[s3];
        outNorm[d3 + 1] = outNorm[s3 + 1];
        outNorm[d3 + 2] = outNorm[s3 + 2];
        outCol[d3] = outCol[s3];
        outCol[d3 + 1] = outCol[s3 + 1];
        outCol[d3 + 2] = outCol[s3 + 2];
      }
      for (let k = 0; k < segs; k++) {
        const a = getIdx(k);
        const b = getIdx(k + 1);
        const aS = baseV + k;
        const bS = baseV + k + 1;
        if (!flip) {
          outIdx[iOff++] = a; outIdx[iOff++] = b; outIdx[iOff++] = aS;
          outIdx[iOff++] = b; outIdx[iOff++] = bS; outIdx[iOff++] = aS;
        } else {
          outIdx[iOff++] = b; outIdx[iOff++] = a; outIdx[iOff++] = bS;
          outIdx[iOff++] = a; outIdx[iOff++] = aS; outIdx[iOff++] = bS;
        }
      }
      vOff += stride;
    };
    pushSkirtEdge((k) => k, false);                           // North (-Z)
    pushSkirtEdge((k) => segs * stride + k, true);             // South (+Z)
    pushSkirtEdge((k) => k * stride, true);                    // West (-X)
    pushSkirtEdge((k) => k * stride + segs, false);            // East (+X)

    surfGeo.dispose();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
    geo.setIndex(new THREE.BufferAttribute(outIdx, 1));
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, mats.terrainVertex);
    mesh.position.set(worldX, 0, worldZ);
    mesh.receiveShadow = true;
    mesh.userData = { cx, cz, segs, hGrid };
    return mesh;
  }

  function addTrafficLightPole(group, kList, cellKey, x, z, isNS, parity) {
    const poleGrp = new THREE.Group();
    poleGrp.position.set(x, CITY_GROUND_Y, z);

    const poleGeo = getCachedGeo('tl_pole', () => new THREE.CylinderGeometry(0.15, 0.2, 6.4, 6));
    const pole = new THREE.Mesh(poleGeo, mats.pole);
    pole.position.set(0, 3.2, 0);
    poleGrp.add(pole);

    const armGeo = getCachedGeo(isNS ? 'tl_arm_ns' : 'tl_arm_ew', () => new THREE.BoxGeometry(isNS ? 4.5 : 0.2, 0.2, isNS ? 0.2 : 4.5));
    const arm = new THREE.Mesh(armGeo, mats.pole);
    arm.position.set(isNS ? 2.0 : 0, 6.1, isNS ? 0 : 2.0);
    poleGrp.add(arm);

    const boxGeo = getCachedGeo('tl_box', () => new THREE.BoxGeometry(0.55, 1.5, 0.55));
    const box = new THREE.Mesh(boxGeo, mats.trash);
    box.position.set(isNS ? 3.5 : 0, 5.7, isNS ? 0 : 3.5);
    poleGrp.add(box);

    const pMats = tlSharedMats[parity];
    const lampGeo = getCachedGeo('tl_lamp', () => new THREE.SphereGeometry(0.18, 5, 5));
    const rMesh = new THREE.Mesh(lampGeo, isNS ? pMats.nsR : pMats.ewR);
    const yMesh = new THREE.Mesh(lampGeo, isNS ? pMats.nsY : pMats.ewY);
    const gMesh = new THREE.Mesh(lampGeo, isNS ? pMats.nsG : pMats.ewG);

    const bx = box.position.x;
    const bz = box.position.z;
    rMesh.position.set(bx, 6.15, bz);
    yMesh.position.set(bx, 5.7, bz);
    gMesh.position.set(bx, 5.25, bz);
    poleGrp.add(rMesh, yMesh, gMesh);
    group.add(poleGrp);

    kList.push({
      cellKey, group: poleGrp, kind: 'pole',
      x, y: CITY_GROUND_Y, z, baseY: CITY_GROUND_Y,
      radius: 0.65, mass: 1.8, knocked: false,
      vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, avx: 0, avz: 0, geyserT: 0
    });
  }

  function createBlockMesh(ix, iz, initialTier = 'high') {
    const data = getCellData(ix, iz);
    const group = new THREE.Group();
    const highGroup = new THREE.Group();
    const detailGroup = new THREE.Group();
    const medGroup = new THREE.Group();
    const lowGroup = new THREE.Group();
    highGroup.add(detailGroup);
    group.add(highGroup, medGroup, lowGroup);

    group.userData = {
      ix, iz, data,
      cellKey: ix + ',' + iz,
      highGroup,
      detailGroup,
      medGroup,
      lowGroup,
      builtHigh: false,
      builtMed: false,
      builtLow: false,
      castShadowMeshes: []
    };

    ensureBlockTier(group, initialTier);
    return group;
  }

  function ensureBlockTier(group, tier) {
    const ud = group.userData;
    if (tier === 'high') {
      if (!ud.builtHigh) { ud.builtHigh = true; populateBlockHigh(group); }
    } else if (tier === 'med') {
      if (!ud.builtMed) { ud.builtMed = true; populateBlockMed(group); }
    } else {
      if (!ud.builtLow) { ud.builtLow = true; populateBlockLow(group); }
    }
  }

  function emitCityStreetGeometry(buckets, data, ix, iz, isHigh) {
    const topo = data.topo || { westMode: 'full', northMode: 'full' };
    const roadLen = BLOCK_SIZE - ROAD_WIDTH;
    const ixX = ix * BLOCK_SIZE;
    const ixZ = iz * BLOCK_SIZE;
    const swSize = BLOCK_SIZE - ROAD_WIDTH;
    const recvShadow = isHigh;

    const unitBox = getCachedGeo('u_box', () => new THREE.BoxGeometry(1, 1, 1));
    const stripGeo = getCachedGeo('road_strip', () => new THREE.PlaneGeometry(ROAD_WIDTH, roadLen));
    const culStart = 88 - Math.sqrt(20*20 - (ROAD_WIDTH/2)**2);
    const stubLength = culStart - ROAD_WIDTH/2;
    const halfStripGeo = getCachedGeo('road_half_strip', () => new THREE.PlaneGeometry(ROAD_WIDTH, stubLength));
    const culCircleGeo = getCachedGeo('cul_circle', () => {
      const angle=Math.acos(ROAD_WIDTH/40);
      const end=new THREE.Shape();
      end.absarc(0,0,20,Math.PI-angle,Math.PI*2+angle,false);
      return new THREE.ShapeGeometry(end,16);
    });
    const culIslandGeo = getCachedGeo('cul_island', () => new THREE.CylinderGeometry(5.5, 5.8, 0.36, 14));
    const interMat = isHigh || buckets ? (mats.intersection || mats.roadApron) : mats.roadApron;
    const nsMat = mats.roadNS;
    const ewMat = mats.roadEW;

    if (topo.westMode !== 'none' || topo.northMode !== 'none') {
      pushBatchItem(buckets, getCachedGeo('road_inter', () => new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_WIDTH)), interMat, ixX, CITY_GROUND_Y + 0.06, ixZ, -Math.PI / 2, 0, 0, 1, 1, 1, false, recvShadow);
    }

    // West road (runs N-S along x = ixX)
    if (topo.westMode === 'full') {
      pushBatchItem(buckets, stripGeo, nsMat, ixX, CITY_GROUND_Y + 0.05, data.cz, -Math.PI / 2, 0, 0, 1, 1, 1, false, recvShadow);
    } else if (topo.westMode === 'dead_end') {
      pushBatchItem(buckets, halfStripGeo, nsMat, ixX, CITY_GROUND_Y + 0.05, ixZ + ROAD_WIDTH * 0.5 + stubLength * 0.5, -Math.PI / 2, 0, 0, 1, 1, 1, false, recvShadow);
      pushBatchItem(buckets, culCircleGeo, mats.roadApron, ixX, CITY_GROUND_Y + 0.05, ixZ + 88, -Math.PI / 2, 0, 0, 1, 1, 1, false, recvShadow);
      pushBatchItem(buckets, culIslandGeo, mats.grassLawn, ixX, CITY_GROUND_Y + 0.22, ixZ + 88, 0, 0, 0, 1, 1, 1, false, recvShadow);
      // Dead-end barricade at far edge of cul-de-sac
      pushBatchItem(buckets, unitBox, mats.signYellow, ixX, CITY_GROUND_Y + 1.0, ixZ + 109.5, 0, 0, 0, 6.4, 0.9, 0.4, false, false);
      pushBatchItem(buckets, unitBox, mats.pole, ixX - 2.4, CITY_GROUND_Y + 0.55, ixZ + 109.5, 0, 0, 0, 0.2, 1.1, 0.2, false, false);
      pushBatchItem(buckets, unitBox, mats.pole, ixX + 2.4, CITY_GROUND_Y + 0.55, ixZ + 109.5, 0, 0, 0, 0.2, 1.1, 0.2, false, false);
    } else if (topo.westMode === 'none') {
      // Superblock bridge across merged street seam
      pushBatchItem(buckets, getCachedGeo('seam_ns', () => new THREE.BoxGeometry(ROAD_WIDTH + 0.4, 0.3, swSize)), data.zone === 'suburbs' ? mats.grassLawn : mats.sidewalk, ixX, CITY_GROUND_Y + 0.15, data.cz, 0, 0, 0, 1, 1, 1, false, recvShadow);
    }

    // North road (runs E-W along z = ixZ)
    if (topo.northMode === 'full') {
      pushBatchItem(buckets, stripGeo, ewMat, data.cx, CITY_GROUND_Y + 0.05, ixZ, -Math.PI / 2, 0, Math.PI / 2, 1, 1, 1, false, recvShadow);
    } else if (topo.northMode === 'dead_end') {
      pushBatchItem(buckets, halfStripGeo, ewMat, ixX + ROAD_WIDTH * 0.5 + stubLength * 0.5, CITY_GROUND_Y + 0.05, ixZ, -Math.PI / 2, 0, Math.PI / 2, 1, 1, 1, false, recvShadow);
      pushBatchItem(buckets, culCircleGeo, mats.roadApron, ixX + 88, CITY_GROUND_Y + 0.05, ixZ, -Math.PI / 2, 0, Math.PI / 2, 1, 1, 1, false, recvShadow);
      pushBatchItem(buckets, culIslandGeo, mats.grassLawn, ixX + 88, CITY_GROUND_Y + 0.22, ixZ, 0, 0, 0, 1, 1, 1, false, recvShadow);
      pushBatchItem(buckets, unitBox, mats.signYellow, ixX + 109.5, CITY_GROUND_Y + 1.0, ixZ, 0, Math.PI / 2, 0, 6.4, 0.9, 0.4, false, false);
      pushBatchItem(buckets, unitBox, mats.pole, ixX + 109.5, CITY_GROUND_Y + 0.55, ixZ - 2.4, 0, 0, 0, 0.2, 1.1, 0.2, false, false);
      pushBatchItem(buckets, unitBox, mats.pole, ixX + 109.5, CITY_GROUND_Y + 0.55, ixZ + 2.4, 0, 0, 0, 0.2, 1.1, 0.2, false, false);
    } else if (topo.northMode === 'none') {
      pushBatchItem(buckets, getCachedGeo('seam_ew', () => new THREE.BoxGeometry(swSize, 0.3, ROAD_WIDTH + 0.4)), data.zone === 'suburbs' ? mats.grassLawn : mats.sidewalk, data.cx, CITY_GROUND_Y + 0.15, ixZ, 0, 0, 0, 1, 1, 1, false, recvShadow);
    }
  }

  function populateBlockLow(group) {
    const { ix, iz, data, lowGroup } = group.userData;
    const buckets = [];
    const unitBox = getCachedGeo('u_box', () => new THREE.BoxGeometry(1, 1, 1));
    const unitCone4 = getCachedGeo('u_cone4', () => new THREE.ConeGeometry(1, 1, 4));

    if (isInCityBounds(data.cx, data.cz) && !isInAirport(data.cx, data.cz)) {
      const swSize = BLOCK_SIZE - ROAD_WIDTH;
      emitCityStreetGeometry(buckets, data, ix, iz, false);
      if (!cellTouchesGroundCurvedRoad(data.cx, data.cz)) {
        pushBatchItem(buckets, getCachedGeo('sw_flat', () => new THREE.PlaneGeometry(swSize, swSize)), mats.stonePlinth, data.cx, CITY_GROUND_Y + 0.28, data.cz, -Math.PI / 2, 0, 0, 1, 1, 1, false, false);
      }
      if (data.isPark) {
        const lawnSize = swSize - SIDEWALK_WIDTH * 2;
        pushBatchItem(buckets, getCachedGeo('park_lawn', () => new THREE.PlaneGeometry(lawnSize, lawnSize)), mats.leafMid, data.cx, CITY_GROUND_Y + 0.31, data.cz, -Math.PI / 2, 0, 0, 1, 1, 1, false, false);
      }
    }

    for (const b of data.buildings) {
      if (b.collapsed) {
        pushBatchItem(buckets, unitBox, mats.stonePlinth, b.x, b.baseY + 0.85, b.z, 0, 0, 0, b.w * 0.88, 1.7, b.d * 0.88, false, false);
        continue;
      }
      const lowMat = mats.trimWalls[b.styleIdx] || mats.stonePlinth;
      pushBatchItem(buckets, unitBox, lowMat, b.x, b.baseY + b.h * 0.5, b.z, 0, 0, 0, b.w, b.h, b.d, false, false);
      if (b.h>42) {
        const crownH=6+Math.abs(b.seed)%9;
        pushBatchItem(buckets,unitBox,lowMat,b.x,b.baseY+b.h+.4+crownH*.5,b.z,0,0,0,b.w*.72,crownH,b.d*.72,false,false);
      } else if (b.type==='house'&&b.h<18) {
        const roofR=Math.max(b.w,b.d)*.74;
        pushBatchItem(buckets,unitCone4,mats.roofBrown,b.x,b.baseY+b.h+2.1,b.z,0,Math.PI*.25,0,roofR,4.2,roofR,false,false);
      }
    }

    for (const t of data.trees) {
      const y = t.y !== undefined ? getTerrainHeight(t.x, t.z) : CITY_GROUND_Y + 0.3;
      const s = t.scale;
      if (t.palm) {
        pushBatchItem(buckets, unitCone4, mats.palmLeaf, t.x, y + 6.8 * s, t.z, 0, 0, 0, 2.2 * s, 2.4 * s, 2.2 * s, false, false);
      } else if (t.y === undefined) {
        pushBatchItem(buckets, unitCone4, mats.leafMid, t.x, y + 4.4 * s, t.z, 0, 0.4, 0, 2.5 * s, 4.2 * s, 2.5 * s, false, false);
      } else {
        pushBatchItem(buckets, unitCone4, mats.pine, t.x, y + 6.2 * s, t.z, 0, 0, 0, 2.9 * s, 8.2 * s, 2.9 * s, false, false);
      }
    }

    // Flat color at the far tier can share one shader across all wall,
    // tree and pavement colors. Keep textured road markings separate.
    const flat={mat:mats.distantColor,cast:false,recv:false,items:[]};
    const retained=[flat];
    for (const bucket of buckets) {
      if (bucket.mat.map || bucket.mat.transparent) retained.push(bucket);
      else for (const item of bucket.items) {
        item.tint=bucket.mat.color;
        flat.items.push(item);
      }
    }
    flushBatchBuckets(retained, lowGroup);
  }

  function populateBlockMed(group) {
    const { ix, iz, data, medGroup } = group.userData;
    const buckets = [];
    const unitBox = getCachedGeo('u_box', () => new THREE.BoxGeometry(1, 1, 1));
    const unitCone4 = getCachedGeo('u_cone4', () => new THREE.ConeGeometry(1, 1, 4));
    const unitCyl6 = getCachedGeo('u_cyl6', () => new THREE.CylinderGeometry(1, 1, 1, 6));
    const unitIco = getCachedGeo('u_ico', () => new THREE.IcosahedronGeometry(1, 0));

    if (isInCityBounds(data.cx, data.cz) && !isInAirport(data.cx, data.cz)) {
      const swSize = BLOCK_SIZE - ROAD_WIDTH;
      emitCityStreetGeometry(buckets, data, ix, iz, false);
      if (!cellTouchesGroundCurvedRoad(data.cx, data.cz)) {
        pushBatchItem(buckets, getCachedGeo('sw_slab', () => new THREE.BoxGeometry(swSize, 0.3, swSize)), mats.sidewalk, data.cx, CITY_GROUND_Y + 0.15, data.cz, 0, 0, 0, 1, 1, 1, false, false);
      }
      if (data.isPark) {
        const lawnSize = swSize - SIDEWALK_WIDTH * 2;
        pushBatchItem(buckets, getCachedGeo('park_lawn', () => new THREE.PlaneGeometry(lawnSize, lawnSize)), mats.grassLawn, data.cx, CITY_GROUND_Y + 0.315, data.cz, -Math.PI / 2, 0, 0, 1, 1, 1, false, false);
      } else {
        for (const sl of data.suburbLawns) {
          pushBatchItem(buckets, getCachedGeo(`sub_l_${Math.round(sl.w)}_${Math.round(sl.d)}`, () => new THREE.PlaneGeometry(sl.w, sl.d)), mats.grassLawn, sl.x, CITY_GROUND_Y + 0.315, sl.z, -Math.PI / 2, 0, 0, 1, 1, 1, false, false);
        }
      }
      // Simple merged streetlight poles (no halos or ground pools)
      for (const l of data.lamps) {
        pushBatchItem(buckets, unitCyl6, mats.pole, l.x, CITY_GROUND_Y + 3.9, l.z, 0, 0, 0, 0.18, 7.6, 0.18, false, false);
      }
    }

    for (const b of data.buildings) {
      if (b.collapsed) {
        pushBatchItem(buckets, unitBox, mats.stonePlinth, b.x, b.baseY + 0.9, b.z, 0, 0, 0, b.w * 0.9, 1.8, b.d * 0.9, false, false);
        continue;
      }
      const wallMat = mats.trimWalls[b.styleIdx] || mats.trimWalls[0];
      const mainMat = b.type === 'house' ? wallMat : mats.facades[b.styleIdx];
      pushBatchItem(buckets, unitBox, mainMat, b.x, b.baseY + b.h * 0.5, b.z, 0, 0, 0, b.w, b.h, b.d, false, false, b.type !== 'house', 14.0, 20.4);
      if (b.h > 42) {
        const crownH = 6 + (Math.abs(b.seed) % 9);
        const crownMat = mats.facades[(b.styleIdx + 1) % mats.facades.length] || wallMat;
        pushBatchItem(buckets, unitBox, crownMat, b.x, b.baseY + b.h + 0.4 + crownH * 0.5, b.z, 0, 0, 0, b.w * 0.72, crownH, b.d * 0.72, false, false, true, 14.0, 20.4);
      } else if (b.type === 'house' && b.h < 18) {
        const roofR = Math.max(b.w, b.d) * 0.74;
        pushBatchItem(buckets, unitCone4, mats.roofBrown, b.x, b.baseY + b.h + 2.1, b.z, 0, Math.PI * 0.25, 0, roofR, 4.2, roofR, false, false);
      }
    }

    // Batched simplified trees (2 merged meshes instead of 6-13 meshes per tree!)
    for (const t of data.trees) {
      const y = t.y !== undefined ? getTerrainHeight(t.x, t.z) : CITY_GROUND_Y + 0.3;
      const s = t.scale;
      if (t.palm) {
        pushBatchItem(buckets, unitCyl6, mats.trunk, t.x, y + 3.6 * s, t.z, 0, 0, 0, 0.28 * s, 7.2 * s, 0.28 * s, false, false);
        pushBatchItem(buckets, unitCone4, mats.palmLeaf, t.x, y + 7.2 * s, t.z, 0, 0.4, 0, 2.4 * s, 1.8 * s, 2.4 * s, false, false);
      } else if (t.y === undefined) {
        pushBatchItem(buckets, unitCyl6, mats.trunk, t.x, y + 1.7 * s, t.z, 0, 0, 0, 0.35 * s, 3.4 * s, 0.35 * s, false, false);
        pushBatchItem(buckets, unitIco, mats.leafMid, t.x, y + 4.8 * s, t.z, 0, 0, 0, 2.4 * s, 2.0 * s, 2.4 * s, false, false);
      } else {
        pushBatchItem(buckets, unitCyl6, mats.trunk, t.x, y + 2.4 * s, t.z, 0, 0, 0, 0.38 * s, 4.8 * s, 0.38 * s, false, false);
        pushBatchItem(buckets, unitCone4, mats.pine, t.x, y + 5.8 * s, t.z, 0, 0.3, 0, 2.9 * s, 6.0 * s, 2.9 * s, false, false);
        pushBatchItem(buckets, unitCone4, mats.leafMid, t.x, y + 8.6 * s, t.z, 0, 0.9, 0, 2.0 * s, 4.6 * s, 2.0 * s, false, false);
      }
    }

    flushBatchBuckets(buckets, medGroup);
  }

  function populateBlockHigh(group) {
    const { ix, iz, data, cellKey, highGroup, detailGroup } = group.userData;
    const kList = [];
    const staticBuckets = [];

    const unitBox = getCachedGeo('u_box', () => new THREE.BoxGeometry(1, 1, 1));
    const unitCone4 = getCachedGeo('u_cone4', () => new THREE.ConeGeometry(1, 1, 4));
    const unitCone7 = getCachedGeo('u_cone7', () => new THREE.ConeGeometry(1, 1, 7));
    const unitCyl6 = getCachedGeo('u_cyl6', () => new THREE.CylinderGeometry(1, 1, 1, 6));
    const unitSpire = getCachedGeo('u_spire', () => new THREE.CylinderGeometry(0.18, 0.55, 18, 6));
    const unitBeacon = getCachedGeo('u_beacon', () => new THREE.SphereGeometry(0.6, 6, 5));
    const unitIco = getCachedGeo('u_ico', () => new THREE.IcosahedronGeometry(1, 1));
    const unitGrass = getCachedGeo('u_grass', () => {
      // Criss-crossed 3-blade realistic grass tuft
      const g1 = new THREE.PlaneGeometry(0.55, 0.42);
      g1.translate(0, 0.21, 0);
      const b = [];
      pushBatchItem(b, g1, mats.grassBlade, 0, 0, 0, 0, 0, 0.12, 1, 1, 1, false, false);
      pushBatchItem(b, g1, mats.grassBlade, 0, 0, 0, 0, Math.PI / 3, -0.1, 1, 0.85, 1, false, false);
      pushBatchItem(b, g1, mats.grassBlade, 0, 0, 0, 0, -Math.PI / 3, 0.08, 1, 0.92, 1, false, false);
      const tmp = new THREE.Group();
      flushBatchBuckets(b, tmp);
      const out = tmp.children[0].geometry;
      out.userData.shared = true;
      g1.dispose();
      return out;
    });
    const detailBuckets = [];

    if (isInCityBounds(data.cx, data.cz) && !isInAirport(data.cx, data.cz)) {
      const ixX = ix * BLOCK_SIZE;
      const ixZ = iz * BLOCK_SIZE;
      emitCityStreetGeometry(staticBuckets, data, ix, iz, true);

      const swSize = BLOCK_SIZE - ROAD_WIDTH;
      if (!cellTouchesGroundCurvedRoad(data.cx, data.cz)) {
        pushBatchItem(staticBuckets, getCachedGeo('sw_slab', () => new THREE.BoxGeometry(swSize, 0.3, swSize)), mats.sidewalk, data.cx, CITY_GROUND_Y + 0.15, data.cz, 0, 0, 0, 1, 1, 1, false, true);

        // Granite curb perimeter border around sidewalk block
        const curbH = 0.32;
        const curbT = 0.35;
        const curbGeoNS = getCachedGeo('curb_ns', () => new THREE.BoxGeometry(curbT, curbH, swSize));
        const curbGeoEW = getCachedGeo('curb_ew', () => new THREE.BoxGeometry(swSize, curbH, curbT));
        for (const sx of [-1, 1]) {
          pushBatchItem(staticBuckets, curbGeoNS, mats.curb, data.cx + sx * (swSize * 0.5 - curbT * 0.5), CITY_GROUND_Y + 0.16, data.cz, 0, 0, 0, 1, 1, 1, false, true);
        }
        for (const sz of [-1, 1]) {
          pushBatchItem(staticBuckets, curbGeoEW, mats.curb, data.cx, CITY_GROUND_Y + 0.16, data.cz + sz * (swSize * 0.5 - curbT * 0.5), 0, 0, 0, 1, 1, 1, false, true);
        }
      }

      // Controlled grass lawn in city parks OR suburban lawns + driveways OR curb-side planter beds + 3D Grass Tufts!
      const useRealModels = !!(GTA.Models && GTA.Models.isRealistic());
      const realGrassParts = useRealModels ? GTA.Models.getStaticParts('grass_1', 0.58) : null;
      const realBushParts = useRealModels ? GTA.Models.getStaticParts('bush_1', 1.15) : null;
      if (realGrassParts) for (const part of realGrassParts) windGrass(part.mat);
      if (realBushParts) for (const part of realBushParts) windGrass(part.mat);
      const scatterGrass = (cx0, cz0, wSpan, dSpan, count, seedStart) => {
        for (let g = 0; g < count; g++) {
          const h1 = M.hash2i(seedStart + g, ix * 17 + iz * 31, 409);
          const h2 = M.hash2i(seedStart + g + 99, iz * 23 - ix * 13, 811);
          const gx = cx0 + (h1 - 0.5) * wSpan;
          const gz = cz0 + (h2 - 0.5) * dSpan;
          if (grassHeight(gx,gz)===null) continue;
          const gs = 0.55 + ((g % 5) * 0.22);
          if (realGrassParts && realGrassParts.length > 0) {
            for (const rp of realGrassParts) {
              pushBatchItem(detailBuckets, rp.geo, rp.mat, gx, CITY_GROUND_Y + 0.32, gz, 0, h1 * 6.28, 0, gs, gs * 1.1, gs, false, false);
            }
            if (realBushParts && realBushParts.length > 0 && (g % 9 === 0)) {
              const bs = 0.7 + h2 * 0.45;
              for (const bp of realBushParts) {
                pushBatchItem(detailBuckets, bp.geo, bp.mat, gx + 0.4, CITY_GROUND_Y + 0.32, gz + 0.4, 0, h2 * 6.28, 0, bs, bs, bs, false, false);
              }
            }
          } else {
            pushBatchItem(detailBuckets, unitGrass, (g & 1) ? mats.grassBlade : mats.grassBladeDry, gx, CITY_GROUND_Y + 0.32, gz, 0, h1 * 3.14, 0, gs, gs * 1.15, gs, false, false);
          }
        }
      };

      if (data.isPark) {
        const lawnSize = swSize - SIDEWALK_WIDTH * 2;
        pushBatchItem(staticBuckets, getCachedGeo('park_lawn', () => new THREE.PlaneGeometry(lawnSize, lawnSize)), mats.grassLawn, data.cx, CITY_GROUND_Y + 0.315, data.cz, -Math.PI / 2, 0, 0, 1, 1, 1, false, true);
        scatterGrass(data.cx, data.cz, lawnSize - 3, lawnSize - 3, 135, ix * 131 + iz);
        if (data.parkKind === 'basketball') {
          // Streetball Court + Hoops
          pushBatchItem(staticBuckets, getCachedGeo('bball_pad', () => new THREE.PlaneGeometry(30, 18)), mats.roadApron, data.cx, CITY_GROUND_Y + 0.34, data.cz, -Math.PI / 2, 0, 0, 1, 1, 1, false, true);
          pushBatchItem(staticBuckets, getCachedGeo('bball_mid', () => new THREE.PlaneGeometry(0.4, 18)), mats.curb, data.cx, CITY_GROUND_Y + 0.36, data.cz, -Math.PI / 2, 0, 0, 1, 1, 1, false, false);
          for (const sx of [-1, 1]) {
            pushBatchItem(staticBuckets, unitBox, mats.pole, data.cx + sx * 14.5, CITY_GROUND_Y + 2.0, data.cz, 0, 0, 0, 0.25, 3.4, 0.25, true, false);
            pushBatchItem(staticBuckets, unitBox, mats.stonePlinth, data.cx + sx * 13.8, CITY_GROUND_Y + 3.4, data.cz, 0, 0, 0, 0.16, 1.3, 2.0, false, false);
            pushBatchItem(staticBuckets, unitBox, mats.signYellow, data.cx + sx * 13.3, CITY_GROUND_Y + 3.05, data.cz, 0, 0, 0, 0.7, 0.1, 0.7, false, false);
          }
        } else if (data.parkKind === 'fountain') {
          // Civic Fountain Plaza
          pushBatchItem(staticBuckets, getCachedGeo('plaza_pad', () => new THREE.CircleGeometry(18, 20)), mats.sidewalk, data.cx, CITY_GROUND_Y + 0.33, data.cz, -Math.PI / 2, 0, 0, 1, 1, 1, false, true);
          pushBatchItem(staticBuckets, getCachedGeo('fount_rim', () => new THREE.CylinderGeometry(8.5, 9.0, 0.65, 18)), mats.stonePlinth, data.cx, CITY_GROUND_Y + 0.62, data.cz, 0, 0, 0, 1, 1, 1, false, true);
          pushBatchItem(staticBuckets, getCachedGeo('fount_wat', () => new THREE.CircleGeometry(7.8, 18)), mats.storefrontGlass, data.cx, CITY_GROUND_Y + 0.96, data.cz, -Math.PI / 2, 0, 0, 1, 1, 1, false, false);
          pushBatchItem(staticBuckets, getCachedGeo('fount_sp', () => new THREE.CylinderGeometry(1.0, 1.6, 2.6, 10)), mats.marbleCol, data.cx, CITY_GROUND_Y + 1.6, data.cz, 0, 0, 0, 1, 1, 1, true, false);
        }
      } else {
        for (let si = 0; si < data.suburbLawns.length; si++) {
          const sl = data.suburbLawns[si];
          pushBatchItem(staticBuckets, getCachedGeo(`sub_l_${Math.round(sl.w)}_${Math.round(sl.d)}`, () => new THREE.PlaneGeometry(sl.w, sl.d)), mats.grassLawn, sl.x, CITY_GROUND_Y + 0.315, sl.z, -Math.PI / 2, 0, 0, 1, 1, 1, false, true);
          scatterGrass(sl.x, sl.z, sl.w - 3, sl.d - 3, 28, ix * 211 + si * 37);
        }
        for (const dr of data.driveways) {
          pushBatchItem(staticBuckets, getCachedGeo(`sub_d_${Math.round(dr.w)}_${Math.round(dr.d)}`, () => new THREE.PlaneGeometry(dr.w, dr.d)), mats.roadApron, dr.x, CITY_GROUND_Y + 0.33, dr.z, -Math.PI / 2, 0, 0, 1, 1, 1, false, false);
        }
        for (const lot of (data.parkingLots || [])) {
          pushBatchItem(staticBuckets, getCachedGeo(`pk_${Math.round(lot.w)}_${Math.round(lot.d)}`, () => new THREE.PlaneGeometry(lot.w, lot.d)), mats.roadApron, lot.x, CITY_GROUND_Y + 0.33, lot.z, -Math.PI / 2, 0, 0, 1, 1, 1, false, true);
          for (let sx = -2; sx <= 2; sx++) {
            pushBatchItem(staticBuckets, unitBox, mats.signYellow, lot.x + sx * 5.2, CITY_GROUND_Y + 0.35, lot.z - 6.0, 0, 0, 0, 0.22, 0.04, 4.8, false, false);
            pushBatchItem(staticBuckets, unitBox, mats.signYellow, lot.x + sx * 5.2, CITY_GROUND_Y + 0.35, lot.z + 6.0, 0, 0, 0, 0.22, 0.04, 4.8, false, false);
          }
          pushBatchItem(staticBuckets, unitBox, mats.leafMid, lot.x - lot.w * 0.34, CITY_GROUND_Y + 1.0, lot.z - lot.d * 0.34, 0, 0, 0, 2.4, 1.4, 1.6, true, true);
        }
        for (const cs of (data.constructionSites || [])) {
          pushBatchItem(staticBuckets, getCachedGeo(`cs_${Math.round(cs.w)}_${Math.round(cs.d)}`, () => new THREE.PlaneGeometry(cs.w, cs.d)), mats.roofGravel, cs.x, CITY_GROUND_Y + 0.33, cs.z, -Math.PI / 2, 0, 0, 1, 1, 1, false, true);
          // Crane tower + jib + shipping container + hazard Jersey barriers
          pushBatchItem(staticBuckets, unitBox, mats.signYellow, cs.x - 4, CITY_GROUND_Y + 18, cs.z - 4, 0, 0, 0, 1.6, 36, 1.6, true, false);
          pushBatchItem(staticBuckets, unitBox, mats.signYellow, cs.x + 5, CITY_GROUND_Y + 35, cs.z - 4, 0, 0, 0, 24, 1.4, 1.4, true, false);
          pushBatchItem(staticBuckets, unitBox, mats.facades[3], cs.x + 6, CITY_GROUND_Y + 1.9, cs.z + 6, 0, 0.2, 0, 7.2, 3.0, 3.0, true, true);
          pushBatchItem(staticBuckets, unitBox, mats.signYellow, cs.x, CITY_GROUND_Y + 0.85, cs.z + cs.d * 0.45, 0, 0, 0, cs.w * 0.85, 1.0, 0.7, false, false);
        }
        for (let pi = 0; pi < data.planters.length; pi++) {
          const pl = data.planters[pi];
          pushBatchItem(staticBuckets, getCachedGeo(`pl_curb_${pl.w}_${pl.d}`, () => new THREE.BoxGeometry(pl.w + 0.3, 0.12, pl.d + 0.3)), mats.curb, pl.x, CITY_GROUND_Y + 0.34, pl.z, 0, 0, 0, 1, 1, 1, false, false);
          pushBatchItem(staticBuckets, getCachedGeo(`pl_gr_${pl.w}_${pl.d}`, () => new THREE.PlaneGeometry(pl.w, pl.d)), mats.grassLawn, pl.x, CITY_GROUND_Y + 0.41, pl.z, -Math.PI / 2, 0, 0, 1, 1, 1, false, false);
          scatterGrass(pl.x, pl.z, pl.w - 0.5, pl.d - 0.5, 6, iz * 173 + pi * 19);
        }
      }

      const tlOff = ROAD_WIDTH * 0.5 + 1.8;
      const parity = (ix + iz) & 1;
      addTrafficLightPole(highGroup, kList, cellKey, ixX + tlOff, ixZ + tlOff, true, parity);
      addTrafficLightPole(highGroup, kList, cellKey, ixX - tlOff, ixZ - tlOff, true, parity);
      addTrafficLightPole(highGroup, kList, cellKey, ixX - tlOff, ixZ + tlOff, false, parity);
      addTrafficLightPole(highGroup, kList, cellKey, ixX + tlOff, ixZ - tlOff, false, parity);
    }

    // Buildings — crisp real-scale architecture, clean stone storefront trim (zero stretched window textures!), portico columns & rooftop parapets
    const GF_H = 4.2;
    const WT = 0.48;
    const doorGeo = getCachedGeo('door_frame', () => new THREE.BoxGeometry(2.8, 3.8, 0.45));
    const awningGeo = getCachedGeo('awning', () => new THREE.BoxGeometry(3.6, 0.3, 1.3));
    const signGeo = getCachedGeo('fascia_sign', () => new THREE.BoxGeometry(5.2, 0.9, 0.14));
    const useRealWorld = !!(GTA.Models && GTA.Models.isRealistic());
    for (const b of data.buildings) {
      if (b.collapsed) {
        b.windows = [];
        const rubble = M.createRNG(b.seed || 123);
        for (let n=0;n<48;n++) {
          const x=(n%8-3.5)/8, z=(Math.floor(n/8)-2.5)/6;
          const h=0.5+2.2*(1-Math.hypot(x,z))+rubble()*0.65;
          pushBatchItem(staticBuckets,unitBox,n%3 ? mats.stonePlinth : mats.roofGravel,
            b.x+x*b.w,b.baseY+h*0.42,b.z+z*b.d,(rubble()-0.5)*0.55,rubble()*0.4,
            (rubble()-0.5)*0.45,b.w*0.146,h,b.d*0.19,true,true);
        }
        continue;
      }
      const openLobby = b.hasWindows && b.w >= 14 && b.d >= 14 && b.h >= 7.5;
      const wallMat = mats.trimWalls[b.styleIdx] || mats.trimWalls[0];
      const ang = b.doorAngle;
      const cosA = Math.cos(ang), sinA = Math.sin(ang);
      const pushLocal = (mat, lx, ly, lz, sx, sy, sz, cast = false, recv = true, geo = unitBox) => {
        const wx = b.x + lx * cosA + lz * sinA;
        const wz = b.z - lx * sinA + lz * cosA;
        pushBatchItem(staticBuckets, geo, mat, wx, b.baseY + ly, wz, 0, ang, 0, sx, sy, sz, cast, recv);
      };

      if (openLobby) {
        const frontW = (b.doorSide <= 1) ? b.w : b.d;
        const sideD = (b.doorSide <= 1) ? b.d : b.w;

        // Upper tower (clean world-scale 3.4m floor UVs above ground-floor cornice!)
        const uh = Math.max(2.6, b.h - GF_H);
        const upperMat = b.type === 'house' ? wallMat : mats.facades[b.styleIdx];
        pushBatchItem(staticBuckets, unitBox, upperMat, b.x, b.baseY + GF_H + uh * 0.5, b.z, 0, 0, 0, b.w, uh, b.d, true, true, b.type !== 'house', 14.0, 20.4);

        // Crisp projecting cornice separator belt at ground floor ceiling height (4.2m)
        pushBatchItem(staticBuckets, unitBox, mats.stonePlinth, b.x, b.baseY + GF_H - 0.14, b.z, 0, 0, 0, b.w + 0.36, 0.34, b.d + 0.36, false, true);

        // Interior ground floor & ceiling slab
        pushLocal(mats.intFloor, 0, 0.04, 0, frontW - 0.16, 0.08, sideD - 0.16, false, true);
        pushLocal(mats.intCeil, 0, GF_H - 0.18, 0, frontW - 0.16, 0.1, sideD - 0.16, false, false);

        // Solid architectural masonry on back + side ground-floor walls (NO smeared window grid!)
        pushLocal(wallMat, 0, GF_H * 0.5, -sideD * 0.5 + WT * 0.5, frontW, GF_H, WT, true, true);
        pushLocal(mats.intWall, 0, GF_H * 0.5, -sideD * 0.5 + WT + 0.04, frontW - WT * 2.1, GF_H - 0.25, 0.08, false, true);
        for (const sx of [-1, 1]) {
          pushLocal(wallMat, sx * (frontW * 0.5 - WT * 0.5), GF_H * 0.5, 0, WT, GF_H, sideD - 0.02, true, true);
          pushLocal(mats.intWall, sx * (frontW * 0.5 - WT - 0.04), GF_H * 0.5, 0, 0.08, GF_H - 0.25, sideD - WT * 2.1, false, true);
        }

        // Front storefront framing using crisp solid masonry + granite kickplate + dark aluminum mullions!
        const doorHalf = 1.45;
        const pillarW = 1.65;
        const winSpan = Math.max(1.4, frontW * 0.5 - doorHalf - pillarW - 0.25);
        const winCenterX = doorHalf + winSpan * 0.5 + 0.1;
        const fz = sideD * 0.5 - WT * 0.5;
        pushLocal(wallMat, 0, 3.85, fz, frontW, 0.52, WT, true, true); // lintel beam above door & glass
        for (const sx of [-1, 1]) {
          pushLocal(b.type === 'bank' ? mats.marbleCol : wallMat, sx * (frontW * 0.5 - pillarW * 0.5), GF_H * 0.5, fz, pillarW, GF_H, WT, true, true);
          pushLocal(mats.pole, sx * (doorHalf + 0.2), GF_H * 0.5, fz, 0.4, GF_H, WT + 0.06, true, true); // crisp aluminum door jamb
          pushLocal(mats.stonePlinth, sx * winCenterX, 0.30, fz, winSpan + 0.2, 0.60, WT, true, true); // granite window kickplate
          pushLocal(mats.pole, sx * winCenterX, 0.62, fz, winSpan + 0.25, 0.09, WT + 0.08, false, false);
          // Slim vertical center mullion bisecting each glass bay for authentic architectural scale!
          pushLocal(mats.pole, sx * winCenterX, 2.12, fz, 0.12, 3.0, 0.16, false, false);
          // Bank portico marble pillars!
          if (b.type === 'bank') {
            pushLocal(mats.marbleCol, sx * (winCenterX - 0.2), GF_H * 0.5, fz + 0.68, 0.45, GF_H - 0.2, 0.45, true, false, unitCyl6);
          }
        }
        // Subtle front sidewalk threshold trim
        pushLocal(mats.stonePlinth, 0, 0.03, fz + 0.35, 3.2, 0.06, 0.7, false, true);

        // Storefront fascia signage (RESERVE BANK / 24/7 MARKET / CLUB VINEWOOD / AMMU-NATION) mounted cleanly on lintel!
        const signMat = b.type === 'bank' ? mats.signBank
          : (b.type === 'store' ? mats.signStore
          : (b.type === 'club' ? mats.signClub
          : (b.type === 'gunshop' ? mats.signGunshop : null)));
        if (signMat) {
          pushLocal(signMat, 0, 4.18, fz + WT * 0.5 + 0.12, 1, 1, 1, false, false, signGeo);
        }

        // Clear breakable storefront glass panes in the open window bays
        b.windows = [];
        const isFrontNS = (b.doorSide === 0 || b.doorSide === 1);
        const winH = 3.0;
        for (const sx of [-1, 1]) {
          const lx = sx * winCenterX;
          const wx = b.x + lx * cosA + fz * sinA;
          const wz = b.z - lx * sinA + fz * cosA;
          const wy = b.baseY + 0.65 + winH * 0.5;
          const gw = isFrontNS ? winSpan : 0.08;
          const gd = isFrontNS ? 0.08 : winSpan;

          const glass = new THREE.Mesh(unitBox, mats.storefrontGlass);
          glass.scale.set(gw, winH, gd);
          glass.position.set(wx, wy, wz);
          detailGroup.add(glass);

          const smashed=broken.has(b.id+':'+b.windows.length);
          glass.visible=!smashed;
          b.windows.push({
            cx: wx, cz: wz,
            halfX: gw * 0.5 + 0.4,
            halfZ: gd * 0.5 + 0.4,
            maxY: b.baseY + 4.1,
            mesh: glass,
            smashed
          });
        }
      } else {
        b.windows = [];
        pushBatchItem(staticBuckets, unitBox, mats.facades[b.styleIdx], b.x, b.baseY + b.h * 0.5, b.z, 0, 0, 0, b.w, b.h, b.d, true, true, true, 14.0, 20.4);
      }

      // Projecting piers and slab edges share the existing block batches.
      if (b.type !== 'house' && b.h > 10) {
        const start=openLobby ? GF_H : 0;
        const rise=b.h-start;
        const floors=Math.max(1,Math.round(rise/3.4));
        const glass=b.styleIdx===0 || b.styleIdx===4;
        const trim=glass ? mats.pole : mats.stonePlinth;
        const width=glass ? 0.28 : 0.58;
        for (const side of [-1,1]) {
          for (const axis of [0,1]) {
            const span=axis ? b.d : b.w;
            const bays=glass ? 6 : 4;
            const n=Math.max(1,Math.round(span*bays/14));
            for (let i=0;i<=n;i+=glass ? 2 : 1) {
              const offset=span*(i/n-0.5);
              pushBatchItem(staticBuckets,unitBox,trim,b.x+(axis ? side*b.w/2 : offset),
                b.baseY+start+rise/2,b.z+(axis ? offset : side*b.d/2),
                0,0,0,width,rise,width,false,true);
            }
          }
        }
        for (let f=glass ? 5 : 3;f<floors;f+=glass ? 5 : 3) {
          pushBatchItem(staticBuckets,unitBox,trim,b.x,b.baseY+start+rise*f/floors,b.z,
            0,0,0,b.w+0.48,0.22,b.d+0.48,false,true);
        }
      }
      if (b.h > 42) {
        // Stepped modern skyscraper setback + Q1-style sloped/tiered glass crown + spire & beacon
        pushBatchItem(staticBuckets, unitBox, mats.stonePlinth, b.x, b.baseY + b.h + 0.25, b.z, 0, 0, 0, b.w + 0.35, 0.55, b.d + 0.35, false, false);
        pushBatchItem(staticBuckets, unitBox, mats.roofGravel, b.x, b.baseY + b.h + 0.54, b.z, 0, 0, 0, b.w - 0.8, 0.08, b.d - 0.8, false, true);
        const crownH = 6 + (Math.abs(b.seed) % 9);
        const crownMat = mats.facades[(b.styleIdx + 1) % mats.facades.length] || wallMat;
        pushBatchItem(staticBuckets, unitBox, crownMat, b.x, b.baseY + b.h + 0.55 + crownH * 0.5, b.z, 0, 0, 0, b.w * 0.72, crownH, b.d * 0.72, true, false, true, 14.0, 20.4);
        pushBatchItem(staticBuckets, unitBox, mats.stonePlinth, b.x, b.baseY + b.h + 0.55 + crownH, b.z, 0, 0, 0, b.w * 0.74, 0.45, b.d * 0.74, false, false);
        if (b.h > 75) {
          // Tiered upper glass fin + tall needle spire with aviation beacon
          const tier2H = 7 + (Math.abs(b.seed >> 2) % 6);
          pushBatchItem(staticBuckets, unitBox, crownMat, b.x - b.w * 0.08, b.baseY + b.h + crownH + tier2H * 0.5, b.z, 0, 0, 0, b.w * 0.44, tier2H, b.d * 0.46, true, false, true, 14.0, 20.4);
          pushBatchItem(staticBuckets, unitSpire, mats.pole, b.x - b.w * 0.14, b.baseY + b.h + crownH + tier2H + 9.0, b.z, 0, 0, 0, 1.15, 1.35, 1.15, false, false);
          pushBatchItem(staticBuckets, unitBeacon, mats.beaconRed, b.x - b.w * 0.14, b.baseY + b.h + crownH + tier2H + 21.0, b.z, 0, 0, 0, 1, 1, 1, false, false);
        } else {
          pushBatchItem(staticBuckets, unitBox, mats.pole, b.x + b.w * 0.14, b.baseY + b.h + crownH + 1.1, b.z - b.d * 0.14, 0, 0, 0, 2.8, 1.4, 2.2, false, false);
        }
      } else if (b.type === 'house' && b.h < 18) {
        const roofR = Math.max(b.w, b.d) * 0.74;
        pushBatchItem(staticBuckets, unitBox, mats.marbleCol, b.x, b.baseY + b.h, b.z, 0, 0, 0, b.w + 0.65, 0.28, b.d + 0.65, false, false);
        pushBatchItem(staticBuckets, unitCone4, mats.roofBrown, b.x, b.baseY + b.h + 2.1, b.z, 0, Math.PI * 0.25, 0, roofR, 4.2, roofR, false, false);
      } else {
        pushBatchItem(staticBuckets, unitBox, mats.stonePlinth, b.x, b.baseY + b.h + 0.18, b.z, 0, 0, 0, b.w + 0.35, 0.45, b.d + 0.35, false, false);
        pushBatchItem(staticBuckets, unitBox, mats.roofGravel, b.x, b.baseY + b.h + 0.42, b.z, 0, 0, 0, b.w - 0.6, 0.08, b.d - 0.6, false, true);
        pushBatchItem(staticBuckets, unitBox, mats.pole, b.x + 2, b.baseY + b.h + 1.0, b.z - 2, 0, 0, 0, 2.6, 1.1, 2.2, false, false);
      }

      if (b.hasNeon) {
        const neonMat = (b.seed & 1) ? mats.neonCyan : mats.neonPink;
        pushBatchItem(staticBuckets, unitBox, neonMat, b.x, b.baseY + b.h - 0.8, b.z, 0, 0, 0, b.w + 0.45, 0.65, b.d + 0.45, false, false);
      }

      if (!openLobby) {
        pushBatchItem(staticBuckets, doorGeo, mats.doorDark, b.doorX, b.doorY + 1.9, b.doorZ, 0, b.doorAngle, 0, 1, 1, 1, false, false);
      }
      const awnMat = b.type === 'bank' ? mats.awningBank
        : (b.type === 'store' ? mats.awningStore
        : (b.type === 'club' ? mats.awningClub
        : (b.type === 'gunshop' ? mats.awningGunshop : mats.awningStd)));
      pushBatchItem(staticBuckets, awningGeo, awnMat, b.doorX + Math.sin(b.doorAngle) * 0.72, b.doorY + 3.6, b.doorZ + Math.cos(b.doorAngle) * 0.72, 0, b.doorAngle, 0, 1, 1, 1, false, false);
    }

    // Flush batched block geometry + batched 3D grass blades into detailGroup!
    flushBatchBuckets(staticBuckets, highGroup, group.userData.castShadowMeshes);
    flushBatchBuckets(detailBuckets, detailGroup);

    // Organic Realistic Trees (Curved Fan Palms, Multi-Lobe City Oaks & Asymmetric Layered Pines — ALL knockable!)
    const palmFrondGeo = getCachedGeo('palm_frond', () => new THREE.BoxGeometry(0.65, 0.08, 3.2));
    for (const t of data.trees) {
      const y = t.y !== undefined ? getTerrainHeight(t.x, t.z) : CITY_GROUND_Y + 0.3;
      const s = t.scale;
      const tGrp = new THREE.Group();
      tGrp.position.set(t.x, y, t.z);
      const tHash = Math.abs(Math.floor(t.x * 7 + t.z * 13));
      const realTreeKey = t.palm
        ? ((tHash & 1) ? 'palm_2' : 'palm_1')
        : (t.y === undefined ? ((tHash & 1) ? 'oak_2' : 'oak_1') : ((tHash & 1) ? 'pine_2' : 'pine_1'));
      const realTreeH = t.palm ? 7.6 * s : (t.y === undefined ? 7.2 * s : 11.2 * s);
      const realTreeInst = (useRealWorld && GTA.Models.has(realTreeKey))
        ? GTA.Models.createInstance(realTreeKey, { targetH: realTreeH })
        : null;
      if (realTreeInst) {
        realTreeInst.group.rotation.y = (tHash % 628) * 0.01;
        realTreeInst.group.traverse((o) => {
          if (o.isMesh) o.castShadow=o.receiveShadow=true;
        });
        tGrp.add(realTreeInst.group);
      } else if (t.palm) {
        // Curved 4-segment palm trunk + arched crown fronds
        const segs = [
          { y: 1.0, r: 0.36, rz: 0.11, ox: -0.08 },
          { y: 2.9, r: 0.30, rz: 0.05, ox: -0.26 },
          { y: 4.8, r: 0.24, rz: -0.05, ox: -0.28 },
          { y: 6.5, r: 0.19, rz: -0.10, ox: -0.16 }
        ];
        for (const sg of segs) {
          const st = new THREE.Mesh(unitCyl6, mats.trunk);
          st.scale.set(sg.r * s, 2.05 * s, sg.r * s);
          st.position.set(sg.ox * s, sg.y * s, 0);
          st.rotation.z = sg.rz;
          tGrp.add(st);
        }
        for (let f = 0; f < 9; f++) {
          const ang = (f / 9) * Math.PI * 2;
          const frond = new THREE.Mesh(palmFrondGeo, f % 2 === 0 ? mats.palmLeaf : mats.leafLight);
          frond.scale.setScalar(s);
          frond.position.set(-0.12 * s + Math.sin(ang) * 1.45 * s, 7.25 * s, Math.cos(ang) * 1.45 * s);
          frond.rotation.y = ang;
          frond.rotation.x = 0.42;
          tGrp.add(frond);
        }
      } else if (t.y === undefined) {
        // City Broadleaf Oak / Ficus Tree with forked wooden branches & organic Icosahedron canopy clusters
        const trunk = new THREE.Mesh(unitCyl6, mats.trunk);
        trunk.scale.set(0.38 * s, 3.4 * s, 0.38 * s);
        trunk.position.set(0, 1.7 * s, 0);
        tGrp.add(trunk);
        for (const br of [-1, 1]) {
          const limb = new THREE.Mesh(unitCyl6, mats.trunk);
          limb.scale.set(0.18 * s, 2.2 * s, 0.18 * s);
          limb.position.set(br * 0.55 * s, 3.2 * s, br * 0.22 * s);
          limb.rotation.z = -br * 0.52;
          tGrp.add(limb);
        }
        const lobes = [
          { x: 0, y: 5.0, z: 0, rx: 2.3, ry: 1.85, rz: 2.2, m: mats.leafMid },
          { x: 1.15, y: 4.35, z: 0.6, rx: 1.55, ry: 1.35, rz: 1.55, m: mats.leafLight },
          { x: -1.1, y: 4.5, z: -0.5, rx: 1.65, ry: 1.4, rz: 1.6, m: mats.leafMid },
          { x: 0.2, y: 4.5, z: -1.1, rx: 1.5, ry: 1.3, rz: 1.45, m: mats.leafLight },
          { x: -0.35, y: 5.65, z: 0.35, rx: 1.45, ry: 1.3, rz: 1.4, m: mats.leafLight }
        ];
        for (const lb of lobes) {
          const foliage = new THREE.Mesh(unitIco, lb.m);
          foliage.scale.set(lb.rx * s, lb.ry * s, lb.rz * s);
          foliage.position.set(lb.x * s, lb.y * s, lb.z * s);
          tGrp.add(foliage);
        }
      } else {
        // Mountain Evergreen Pine with staggered 5-tier foliage clusters
        const trunk = new THREE.Mesh(unitCyl6, mats.trunk);
        trunk.scale.set(0.40 * s, 4.8 * s, 0.40 * s);
        trunk.position.set(0, 2.4 * s, 0);
        tGrp.add(trunk);
        for (let tier = 0; tier < 5; tier++) {
          const cone = new THREE.Mesh(unitCone7, tier % 2 === 0 ? mats.pine : mats.leafMid);
          const cr = (3.1 - tier * 0.46) * s;
          const ch = (3.4 - tier * 0.32) * s;
          cone.scale.set(cr, ch, cr);
          cone.position.set(0, (3.8 + tier * 1.45) * s, 0);
          cone.rotation.y = tier * 0.7;
          tGrp.add(cone);
        }
      }
      highGroup.add(tGrp);
      kList.push({
        cellKey, group: tGrp, kind: 'tree',
        x: t.x, y, z: t.z, baseY: y,
        radius: 0.72 * s, mass: 2.2, knocked: false,
        vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, avx: 0, avz: 0, geyserT: 0
      });
    }

    // Cobra-Head Streetlights + Night Glow Halos & Sidewalk Light Pools — ALL knockable!
    const poleGeo = getCachedGeo('sl_pole', () => new THREE.CylinderGeometry(0.12, 0.2, 7.6, 6));
    const armGeo = getCachedGeo('sl_arm', () => new THREE.BoxGeometry(2.4, 0.14, 0.14));
    const bulbGeo = getCachedGeo('sl_bulb', () => new THREE.BoxGeometry(0.65, 0.18, 0.35));
    const haloGeo = getCachedGeo('sl_halo', () => new THREE.PlaneGeometry(3.2, 3.2));
    const poolGeo = getCachedGeo('sl_pool', () => new THREE.PlaneGeometry(20, 20));

    for (const l of data.lamps) {
      const armDir = (l.alongZ ? l.z<data.cz : l.x<data.cx) ? -1 : 1;
      const dx=l.alongZ ? 0 : armDir*2.1, dz=l.alongZ ? armDir*2.1 : 0;
      const lGrp = new THREE.Group();
      lGrp.position.set(l.x, CITY_GROUND_Y, l.z);
      if (l.alongZ) lGrp.rotation.y=-Math.PI/2;

      const pole = new THREE.Mesh(poleGeo, mats.pole);
      pole.position.set(0, 4.1, 0);
      pole.castShadow=true;
      const arm = new THREE.Mesh(armGeo, mats.pole);
      arm.position.set(armDir * 1.1, 7.85, 0);
      const bulb = new THREE.Mesh(bulbGeo, mats.lampGlow);
      bulb.position.set(armDir * 2.1, 7.75, 0);
      const halo = new THREE.Mesh(haloGeo, mats.lampHalo);
      halo.rotation.x = Math.PI / 2;
      halo.position.set(armDir * 2.1, 7.55, 0);
      lGrp.add(pole, arm, bulb, halo);
      highGroup.add(lGrp);

      const pool = new THREE.Mesh(poolGeo, mats.lampPool);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(l.x + dx, CITY_GROUND_Y + 0.345, l.z + dz);
      detailGroup.add(pool);

      kList.push({
        cellKey, group: lGrp, kind: 'lamp', dx,dz,pool,
        x: l.x, y: CITY_GROUND_Y, z: l.z, baseY: CITY_GROUND_Y,
        radius: 0.55, mass: 1.5, knocked: false,
        vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, avx: 0, avz: 0, geyserT: 0
      });
    }

    // Detailed Road Signs & Street Props (cached shared geometries, inside detailGroup for near-block culling, EVERY prop knockable!)
    const hydBodyGeo = getCachedGeo('hyd_b', () => new THREE.CylinderGeometry(0.2, 0.24, 0.78, 8));
    const hydCapGeo = getCachedGeo('hyd_c', () => new THREE.SphereGeometry(0.21, 7, 5));
    const hydNozGeo = getCachedGeo('hyd_n', () => new THREE.CylinderGeometry(0.08, 0.08, 0.55, 6));
    const trBodyGeo = getCachedGeo('tr_b', () => new THREE.CylinderGeometry(0.35, 0.3, 1.0, 8));
    const trLidGeo = getCachedGeo('tr_l', () => new THREE.CylinderGeometry(0.38, 0.38, 0.12, 8));
    const bnSeatGeo = getCachedGeo('bn_s', () => new THREE.BoxGeometry(2.2, 0.14, 0.65));
    const bnBackGeo = getCachedGeo('bn_b', () => new THREE.BoxGeometry(2.2, 0.45, 0.12));
    const bnLegGeo = getCachedGeo('bn_l', () => new THREE.BoxGeometry(0.12, 0.42, 0.6));
    const sgPostGeo = getCachedGeo('sg_p', () => new THREE.CylinderGeometry(0.06, 0.06, 3.0, 5));
    const sgStopGeo = getCachedGeo('sg_st', () => new THREE.BoxGeometry(0.95, 0.95, 0.08));
    const sgSpdGeo = getCachedGeo('sg_sp', () => new THREE.BoxGeometry(0.95, 1.15, 0.08));

    const swY = CITY_GROUND_Y + 0.3;
    for (const pr of data.props) {
      const pGrp = new THREE.Group();
      pGrp.position.set(pr.x, swY, pr.z);
      let kRad = 0.55;
      let kMass = 0.5;
      if (pr.kind === 'hydrant') {
        const body = new THREE.Mesh(hydBodyGeo, mats.hydrant);
        body.position.set(0, 0.39, 0);
        const cap = new THREE.Mesh(hydCapGeo, mats.hydrant);
        cap.position.set(0, 0.78, 0);
        const nozzle = new THREE.Mesh(hydNozGeo, mats.hydrant);
        nozzle.rotation.z = Math.PI / 2;
        nozzle.position.set(0, 0.56, 0);
        pGrp.add(body, cap, nozzle);
        kRad = 0.55; kMass = 0.6;
      } else if (pr.kind === 'trash') {
        const tr = new THREE.Mesh(trBodyGeo, mats.trash);
        tr.position.set(0, 0.5, 0);
        const lid = new THREE.Mesh(trLidGeo, mats.pole);
        lid.position.set(0, 1.02, 0);
        pGrp.add(tr, lid);
        kRad = 0.62; kMass = 0.35;
      } else if (pr.kind === 'bench') {
        const seat = new THREE.Mesh(bnSeatGeo, mats.bench);
        seat.position.set(0, 0.42, 0);
        const back = new THREE.Mesh(bnBackGeo, mats.bench);
        back.position.set(0, 0.7, -0.26);
        const legL = new THREE.Mesh(bnLegGeo, mats.pole);
        legL.position.set(-0.9, 0.21, 0);
        const legR = new THREE.Mesh(bnLegGeo, mats.pole);
        legR.position.set(0.9, 0.21, 0);
        pGrp.add(seat, back, legL, legR);
        kRad = 1.05; kMass = 0.7;
      } else if (pr.kind === 'meter') {
        const post = new THREE.Mesh(getCachedGeo('m_post', () => new THREE.CylinderGeometry(0.05, 0.05, 1.15, 6)), mats.pole);
        post.position.set(0, 0.58, 0);
        const head = new THREE.Mesh(getCachedGeo('m_head', () => new THREE.BoxGeometry(0.16, 0.24, 0.12)), mats.curb);
        head.position.set(0, 1.22, 0);
        pGrp.add(post, head);
        kRad = 0.42; kMass = 0.35;
      } else if (pr.kind === 'newsbox') {
        const box = new THREE.Mesh(getCachedGeo('n_box', () => new THREE.BoxGeometry(0.52, 0.95, 0.45)), mats.hydrant);
        box.position.set(0, 0.48, 0);
        pGrp.add(box);
        kRad = 0.55; kMass = 0.45;
      } else if (pr.kind === 'speed35' || pr.kind === 'speed45' || pr.kind === 'stop') {
        const post = new THREE.Mesh(sgPostGeo, mats.pole);
        post.position.set(0, 1.5, 0);
        pGrp.add(post);
        const signMat = pr.kind === 'stop' ? mats.signStop : (pr.kind === 'speed35' ? mats.signSpeed35 : mats.signSpeed45);
        const sign = new THREE.Mesh(pr.kind === 'stop' ? sgStopGeo : sgSpdGeo, signMat);
        sign.position.set(0, 2.9, 0);
        sign.rotation.y = pr.rot || 0;
        pGrp.add(sign);
        kRad = 0.55; kMass = 0.55;
      }
      detailGroup.add(pGrp);
      kList.push({
        cellKey, group: pGrp, kind: pr.kind,
        x: pr.x, y: swY, z: pr.z, baseY: swY,
        radius: kRad, mass: kMass, knocked: false,
        vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, avx: 0, avz: 0, geyserT: 0
      });
    }

    if (kList.length > 0) {
      blockKnockables.set(cellKey, kList);
      if (fallen.size) kList.forEach((k,i)=>{
        const row=fallen.get(cellKey+':'+i);
        if (row) applyProp(k,row);
      });
    }
  }

  function grassHeight(x,z) {
    if (isInAirport(x,z) || isInMilitaryBase(x,z)) return null;
    if (isInCityBounds(x,z)) {
      const cell=getCellData(Math.floor(x/BLOCK_SIZE),Math.floor(z/BLOCK_SIZE));
      const dx=Math.abs(x-cell.cx), dz=Math.abs(z-cell.cz);
      const inside=box=>Math.abs(x-box.x)<box.w*.5 && Math.abs(z-box.z)<box.d*.5;
      if (cell.planters.some(inside)) return CITY_GROUND_Y+.41;
      if (cell.isPark) {
        if (Math.max(dx,dz)>(BLOCK_SIZE-ROAD_WIDTH)*.5-SIDEWALK_WIDTH-.2) return null;
        if (cell.parkKind==='basketball' && dx<15.3 && dz<9.3) return null;
        if (cell.parkKind==='fountain' && dx*dx+dz*dz<335) return null;
      } else if (!cell.suburbLawns.some(inside) || cell.buildings.some(inside) ||
                 cell.driveways.some(inside) || cell.parkingLots.some(inside)) return null;
      return isClearOfCurvedAndElevated(x,z,.3,false) ? CITY_GROUND_Y+.315 : null;
    }
    if (isBeach(x,z)||getIslandEdgeDist(x,z)<340) return null;
    const y=getChunkMeshHeight(x,z);
    if (y===null || y<.25 || y>218 || (y<6 && getIslandEdgeDist(x,z)<260)) return null;
    if (((x-ALPINE_LAKE.cx)/ALPINE_LAKE.rx)**2+((z-ALPINE_LAKE.cz)/ALPINE_LAKE.rz)**2<1) return null;
    if (!isClearOfCurvedAndElevated(x,z,.45,false) || getElevatedDeckInfo(x,z)) return null;
    const cell=getCellData(Math.floor(x/BLOCK_SIZE),Math.floor(z/BLOCK_SIZE));
    for (const b of cell.buildings) if (Math.abs(x-b.x)<b.w*.5 && Math.abs(z-b.z)<b.d*.5) return null;
    return y;
  }

  function init(threeScene) {
    scene = threeScene;
    GTA.Grass.init(scene,grassHeight);
    initMaterials();
    if (!scene.environment) scene.environment = GTA.Textures.getSkyEnvMap();
    initStaticLandmarks();

    hemiLight = new THREE.HemisphereLight(0x88bef0, 0x202530, 0.52);
    scene.add(hemiLight);

    sunLight = new THREE.DirectionalLight(0xffe7c2, 1.95);
    sunLight.position.set(220, 420, 180);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.bias = -0.000035;
    sunLight.shadow.normalBias = 0.032;
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 900;
    const d = 56;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // Cool sky/ocean bounce rim fill light for photorealistic warm-key / cool-shadow depth
    rimLight = new THREE.DirectionalLight(0x5b89d4, 0.42);
    rimLight.position.set(-220, 160, -180);
    rimLight.target=sunLight.target;
    scene.add(rimLight);
    for (let i=0;i<2;i++) {
      const lamp=new THREE.PointLight(0xffc48b,0,17,2);
      scene.add(lamp);
      lampLights.push(lamp);
    }

    const oceanWaterTex = GTA.Textures.getWater();
    oceanWaterTex.repeat.set(160, 160);
    const oceanBumpTex = GTA.Textures.getWaterBump();
    oceanBumpTex.repeat.set(210, 210);
    oceanMesh = new THREE.Mesh(
      GTA.Coast.oceanGeometry(),
      new THREE.MeshStandardMaterial({
        map: oceanWaterTex,
        bumpMap: oceanBumpTex,
        bumpScale: 0.42,
        color: 0x0e3f57,
        roughness: 0.09,
        metalness: 0.78,
        envMapIntensity: 2.0
      })
    );
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.position.y = 0;
    scene.add(oceanMesh);

    GTA.Coast.init(scene,oceanMesh);

    terrainGroup = new THREE.Group();
    cityGroup = new THREE.Group();
    scene.add(terrainGroup);
    scene.add(cityGroup);

    buildDistantLODs();
    buildStaticLandmarkMeshes();
    initAtmosphereAndSky();

    const markerGeo = new THREE.CylinderGeometry(1.15, 1.15, 2.2, 16, 1, true);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(markerGeo, mats.doorGlow);
      m.visible = false;
      scene.add(m);
      doorMarkers.push(m);
    }

    initAmbientLife();
  }

  function initAtmosphereAndSky() {
    // 1. Custom GLSL Atmospheric Sky Dome with Rayleigh/Mie Scattering & Volumetric Sky Sun Rays
    skyUniforms = {
      uSimpleSky: { value:false },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      uSunElev: { value: 0.7 },
      uTime: { value: 0 }
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = vec4(position, 1.0);
          vWorldDir = normalize(position);
          vec4 clipPos = projectionMatrix * modelViewMatrix * wp;
          gl_Position = clipPos.xyww;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform bool uSimpleSky;
        uniform float uSunElev;
        uniform float uTime;
        varying vec3 vWorldDir;

        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, -0.1, 1.0);
          float dayT = smoothstep(-0.12, 0.28, uSunElev);
          float goldenT = exp(-25.0 * (uSunElev - 0.06) * (uSunElev - 0.06));

          vec3 nightZenith = vec3(.003,.006,.019);
          vec3 nightHorizon = vec3(.014,.026,.063);
          vec3 dayZenith = vec3(0.048, 0.19, 0.49);
          vec3 dayHorizon = vec3(.66,.805,.965);

          vec3 zenith = mix(nightZenith, dayZenith, dayT);
          vec3 horizon = mix(nightHorizon, dayHorizon, dayT);
          horizon = mix(horizon, vec3(.94,.45,.205), goldenT * .82);
          zenith = mix(zenith, vec3(.081,.112,.224), goldenT * .62);

          vec3 col = mix(horizon, zenith, pow(max(h, 0.0), 0.48));

          float cloudCover=0.;
          // Procedural layered FBM cloudscape lit by golden sunset glow & twilight tops
          if (!uSimpleSky && d.y > 0.01) {
            vec2 cUv = d.xz / (d.y + 0.14) * 1.85 + vec2(uTime * 0.008, uTime * 0.004);
            float n = 0.0;
            float amp = 0.5;
            vec2 p = cUv;
            for (int i = 0; i < 4; i++) {
              vec2 ip = floor(p);
              vec2 fp = fract(p);
              fp = fp * fp * (3.0 - 2.0 * fp);
              float a = fract(sin(dot(ip, vec2(127.1, 311.7))) * 43758.5453);
              float b = fract(sin(dot(ip + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
              float c = fract(sin(dot(ip + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
              float e = fract(sin(dot(ip + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
              n += amp * mix(mix(a, b, fp.x), mix(c, e, fp.x), fp.y);
              p = p * 2.07 + vec2(17.3, 9.2);
              amp *= 0.5;
            }
            float cloudMask = smoothstep(0.49, 0.67, n) * smoothstep(0.01, 0.16, d.y);
            cloudCover=cloudMask;
            vec3 cloudDark = mix(vec3(.006,.009,.019), vec3(0.42, 0.51, 0.64), dayT);
            vec3 cloudLit = mix(vec3(.037,.05,.081), vec3(1.65, 1.58, 1.48), dayT);
            cloudLit = mix(cloudLit, vec3(1.0, 0.62, 0.36), goldenT * 0.9);
            float rimLight = (1.0 - smoothstep(0.56, 0.83, n)) * (0.54 + 0.46 * max(dot(d, normalize(uSunDir)), 0.0));
            vec3 cloudCol = mix(cloudDark, cloudLit, clamp(rimLight, 0.0, 1.0));
            col = mix(col, cloudCol, cloudMask * 0.93);
          }

          // Mie forward scattering + shimmering volumetric sun rays around sun vector
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          float sunVis = smoothstep(-0.1, 0.08, uSunElev);
          vec3 sunTint = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.95, 0.80), smoothstep(0.0, 0.45, uSunElev));

          float halo = pow(sunDot, 10.0) * 0.26 + pow(sunDot, 84.0) * 0.52;
          float disc=smoothstep(.999976,.999993,sunDot);
          col += sunTint*(halo+2.1*pow(sunDot,900.)+16.*disc)*sunVis*(1.-.94*cloudCover);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    skyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(6800, 24, 16), skyMat);
    skyDomeMesh.frustumCulled = false;
    skyDomeMesh.renderOrder = 999; // Let opaque streets and buildings reject sky fragments.
    scene.add(skyDomeMesh);

    // 2. Twinkling Starfield Dome
    const starCount = 900;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.08 + Math.random() * 0.92);
      const r = 6200;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xf8fafc, size: 16, transparent: true, opacity: 0, fog: false })
    );
    scene.add(starField);

    // 4. Soft Feathered Volumetric God-Ray Light Shafts (crossed planes, zero hard cone edges!)
    godRayGroup = new THREE.Group();
    const rayGeo = new THREE.PlaneGeometry(180, 720);
    for (let i = 0; i < 6; i++) {
      const shaft = new THREE.Group();
      const p1 = new THREE.Mesh(rayGeo, mats.godRay);
      const p2 = new THREE.Mesh(rayGeo, mats.godRay);
      p2.rotation.y = Math.PI * 0.5;
      shaft.add(p1, p2);
      shaft.position.set((i - 2.5) * 180, 240, ((i * 89) % 320) - 160);
      godRayGroup.add(shaft);
    }
    scene.add(godRayGroup);

    // 5. Moon Disc & Glow
    moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(110, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0, fog: false })
    );
    scene.add(moonMesh);

  }

  function initAmbientLife() {
    ambientAirliners.length = 0;
    ambientBirds.length = 0;
    ambientBoats.length = 0;

    // 3 High-altitude commercial airliners flying across the island sky
    const mWhite = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const mTail = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      const classicGrp = new THREE.Group();
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 24, 8), mWhite);
      fuse.rotation.x = Math.PI / 2;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(26, 0.35, 4.2), mWhite);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.0, 3.5), mTail);
      tail.position.set(0, 2.5, -10);
      const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.65, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
      strobe.position.set(0, 5.2, -10);
      classicGrp.add(fuse, wing, tail);
      grp.add(classicGrp, strobe);
      scene.add(grp);
      ambientAirliners.push({
        mesh: grp,
        classicGrp,
        realMesh: null,
        strobe,
        angle: i * 2.1,
        radius: 3200 + i * 1100,
        alt: 460 + i * 95,
        speed: 0.022 + i * 0.004
      });
    }

    // 14 Seagulls/Birds gliding overhead
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, side: THREE.DoubleSide });
    for (let i = 0; i < 14; i++) {
      const bird = new THREE.Group();
      const wL = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.25), birdMat);
      wL.position.x = -0.42;
      const wR = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.25), birdMat);
      wR.position.x = 0.42;
      bird.add(wL, wR);
      scene.add(bird);
      ambientBirds.push({
        mesh: bird,
        wL, wR,
        realMesh: null,
        mixer: null,
        cx: -3100 + (i % 4) * 1400,
        cz: -600 + Math.floor(i / 4) * 1200,
        rad: 45 + (i % 5) * 28,
        alt: 55 + (i % 6) * 18,
        phase: i * 0.9,
        spd: 0.35 + (i % 3) * 0.12
      });
    }
    syncAmbientModels();

    // 4 Coastal Boats cruising around the island perimeter
    const hullMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const deckMat = new THREE.MeshLambertMaterial({ color: 0x0ea5e9 });
    for (let i = 0; i < 4; i++) {
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 10.5), hullMat);
      hull.position.y = 0.6;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 4.2), deckMat);
      cabin.position.set(0, 1.8, -0.8);
      boat.add(hull, cabin);
      scene.add(boat);
      ambientBoats.push({
        mesh: boat,
        angle: i * (Math.PI * 0.5),
        radius: ISLAND_HALF + 320,
        speed: 0.0025
      });
    }
  }

  let lastAmbientTime = 0;

  function syncAmbientModels() {
    const useReal = !!(GTA.Models && GTA.Models.isRealistic());
    for (const a of ambientAirliners) {
      if (useReal && !a.realMesh && GTA.Models.has('airliner')) {
        const inst = GTA.Models.createInstance('airliner', { targetL: 28 });
        if (inst) {
          a.realMesh = inst.group;
          a.mesh.add(inst.group);
        }
      }
      const showReal = useReal && !!a.realMesh;
      if (a.realMesh) a.realMesh.visible = showReal;
      if (a.classicGrp) a.classicGrp.visible = !showReal;
    }

    for (let i = 0; i < ambientBirds.length; i++) {
      const b = ambientBirds[i];
      if (useReal && !b.realMesh && GTA.Models.has('bird')) {
        const inst = GTA.Models.createInstance('bird', { targetH: 1.4 });
        if (inst) {
          b.realMesh = inst.group;
          b.mesh.add(inst.group);
          if (inst.animations && inst.animations.length > 0 && THREE.AnimationMixer) {
            b.mixer = new THREE.AnimationMixer(inst.inner);
            const act = b.mixer.clipAction(inst.animations[0]);
            act.time = (i * 0.17) % (inst.animations[0].duration || 1);
            act.play();
          }
        }
      }
      const showReal = useReal && !!b.realMesh;
      if (b.realMesh) b.realMesh.visible = showReal;
      b.wL.visible = !showReal;
      b.wR.visible = !showReal;
    }
  }

  function updateAmbientLife(timeSec) {
    const dt = lastAmbientTime > 0 ? Math.min(0.05, Math.max(0, timeSec - lastAmbientTime)) : 0.016;
    lastAmbientTime = timeSec;
    if (milRadarDish) milRadarDish.rotation.y = timeSec * 1.1;
    if (oceanMesh) {
      oceanMesh.position.y = Math.sin(timeSec * 1.2) * 0.18;
      if (oceanMesh.material) {
        if (oceanMesh.material.map) {
          oceanMesh.material.map.offset.x = (timeSec * 0.012) % 1;
          oceanMesh.material.map.offset.y = (timeSec * 0.008) % 1;
        }
        if (oceanMesh.material.bumpMap) {
          oceanMesh.material.bumpMap.offset.x = (-timeSec * 0.015) % 1;
          oceanMesh.material.bumpMap.offset.y = (timeSec * 0.011) % 1;
        }
      }
    }
    for (const a of ambientAirliners) {
      const ang = a.angle + timeSec * a.speed;
      const nx = Math.cos(ang) * a.radius;
      const nz = Math.sin(ang) * a.radius;
      a.mesh.position.set(nx, a.alt, nz);
      a.mesh.rotation.y = -ang;
      a.mesh.rotation.z = 0.16; // gentle bank
      a.strobe.visible = (Math.floor(timeSec * 3) % 2) === 0;
    }

    for (const b of ambientBirds) {
      const ang = b.phase + timeSec * b.spd;
      b.mesh.position.set(
        b.cx + Math.cos(ang) * b.rad,
        b.alt + Math.sin(timeSec * 1.5 + b.phase) * 3,
        b.cz + Math.sin(ang) * b.rad
      );
      b.mesh.rotation.y = -ang;
      if (b.realMesh && b.realMesh.visible) {
        if (b.mixer) b.mixer.update(dt * 1.35);
      } else {
        const flap = Math.sin(timeSec * 8 + b.phase) * 0.45;
        b.wL.rotation.z = flap;
        b.wR.rotation.z = -flap;
      }
    }

    for (const bt of ambientBoats) {
      const ang = bt.angle + timeSec * bt.speed;
      const bx = Math.cos(ang) * bt.radius;
      const bz = Math.sin(ang) * bt.radius;
      bt.mesh.position.set(bx, Math.sin(timeSec * 1.8 + bt.angle) * 0.22, bz);
      bt.mesh.rotation.y = -ang;
    }
  }

  function updateTrafficLightVisuals(timeSec) {
    if (!tlSharedMats) return;
    for (let parity = 0; parity <= 1; parity++) {
      const st = getTrafficLightState(parity, 0, timeSec);
      const pm = tlSharedMats[parity];
      pm.nsR.color.setHex(st.ns === 'red' ? 0xff2222 : 0x330000);
      pm.nsY.color.setHex(st.ns === 'yellow' ? 0xffdd22 : 0x332200);
      pm.nsG.color.setHex(st.ns === 'green' ? 0x22ff55 : 0x003311);
      pm.ewR.color.setHex(st.ew === 'red' ? 0xff2222 : 0x330000);
      pm.ewY.color.setHex(st.ew === 'yellow' ? 0xffdd22 : 0x332200);
      pm.ewG.color.setHex(st.ew === 'green' ? 0x22ff55 : 0x003311);
    }
  }

  function getNightFactor(timeOfDay) {
    const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    return M.clamp(M.smoothstep(0.15, -0.1, sunElev), 0, 1);
  }

  function streamCells(px,pz,leadX,leadZ) {
    // Stream Terrain Chunks with 3-tier LOD (32 segs near, 16 mid, 8 far), distance-sorted!
    const pcx = Math.floor(px / CHUNK_SIZE);
    const pcz = Math.floor(pz / CHUNK_SIZE);
    const chunkRad = gfx.chunkRad;
    const deadline = performance.now() + (gfx.lightweight ? 1.5 : 4);
    const neededChunks = new Set();
    const pendingChunks = [];

    const resnapChunkTrees = (cx, cz) => {
      const minIx = Math.floor((cx * CHUNK_SIZE) / BLOCK_SIZE);
      const maxIx = Math.floor(((cx + 1) * CHUNK_SIZE - 0.01) / BLOCK_SIZE);
      const minIz = Math.floor((cz * CHUNK_SIZE) / BLOCK_SIZE);
      const maxIz = Math.floor(((cz + 1) * CHUNK_SIZE - 0.01) / BLOCK_SIZE);
      for (let ix = minIx; ix <= maxIx; ix++) {
        for (let iz = minIz; iz <= maxIz; iz++) {
          const kList = blockKnockables.get(ix + ',' + iz);
          if (!kList) continue;
          for (const k of kList) {
            if (k.kind === 'tree' && !k.knocked && k.y > CITY_GROUND_Y + 0.5) {
              const ny = getTerrainHeight(k.x, k.z);
              k.y = ny;
              k.baseY = ny;
              k.group.position.y = ny;
            }
          }
        }
      }
    };

    for (let dx = -chunkRad; dx <= chunkRad; dx++) {
      for (let dz = -chunkRad; dz <= chunkRad; dz++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = cx + ',' + cz;
        const dSq = dx * dx + dz * dz;
        const aheadX=cx-Math.floor(leadX/CHUNK_SIZE), aheadZ=cz-Math.floor(leadZ/CHUNK_SIZE);
        const qualityDistance=Math.min(dSq,aheadX*aheadX+aheadZ*aheadZ);
        const beachChunk=cz===-10&&cx>=-8&&cx<=-5;
        const targetSegs = beachChunk?32:qualityDistance <= 2 ? 32 : (qualityDistance <= 8 ? 16 : 8);
        neededChunks.add(key);
        const existing = activeTerrainChunks.get(key);
        if (!existing || existing.userData.segs !== targetSegs) {
          pendingChunks.push({ cx, cz, key, dSq, targetSegs, isUpgrade: !!existing });
        }
      }
    }
    if (pendingChunks.length > 0) {
      if (initialWarmDone) pendingChunks.sort((a, b) => a.dSq - b.dSq);
      let chunksBuilt = 0;
      for (const pc of pendingChunks) {
        // Always make progress, but spread even nearby LOD changes across frames.
        if (initialWarmDone && chunksBuilt && (chunksBuilt >= 2 || performance.now() >= deadline)) break;
        const old = activeTerrainChunks.get(pc.key);
        if (old) {
          terrainGroup.remove(old);
          old.geometry.dispose();
        }
        const mesh = createTerrainChunk(pc.cx, pc.cz, pc.targetSegs);
        terrainGroup.add(mesh);
        activeTerrainChunks.set(pc.key, mesh);
        if (pc.isUpgrade) resnapChunkTrees(pc.cx, pc.cz);
        chunksBuilt++;
      }
    }
    for (const [key, mesh] of activeTerrainChunks) {
      if (!neededChunks.has(key)) {
        terrainGroup.remove(mesh);
        mesh.geometry.dispose();
        activeTerrainChunks.delete(key);
      }
    }

    // Clip distant low-res terrain mesh strictly inside the contiguous loaded terrain chunk square
    if (distantClipUniform) {
      let rLoaded = -1;
      for (let r = 0; r <= chunkRad; r++) {
        let allLoaded = true;
        for (let dx = -r; dx <= r && allLoaded; dx++) {
          for (let dz = -r; dz <= r; dz++) {
            if (r > 0 && Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            if (!activeTerrainChunks.has((pcx + dx) + ',' + (pcz + dz))) {
              allLoaded = false;
              break;
            }
          }
        }
        if (allLoaded) rLoaded = r;
        else break;
      }
      if (rLoaded >= 0) {
        distantClipUniform.value.set(
          (pcx - rLoaded) * CHUNK_SIZE + 2,
          (pcz - rLoaded) * CHUNK_SIZE + 2,
          (pcx + rLoaded + 1) * CHUNK_SIZE - 2,
          (pcz + rLoaded + 1) * CHUNK_SIZE - 2
        );
      } else {
        distantClipUniform.value.set(1e9, 1e9, -1e9, -1e9);
      }
    }

    // Stream City/Mountain Blocks with 3-tier distance LOD (High / Med / Low; budgeted per frame!)
    const pix = Math.floor(px / BLOCK_SIZE);
    const piz = Math.floor(pz / BLOCK_SIZE);
    const extended=!gfx.lightweight&&gfx.blockRad>=6;
    const ultra=extended&&gfx.blockRad>=7;
    const blockRad=gfx.blockRad+(extended?(ultra?2:1):0);
    const nearSq = gfx.detailSq === 1 ? 1 : gfx.detailSq <= 4 ? 2 : (ultra ? 9 : extended ? 6 : 4);
    // Extend the inexpensive buildings and streets before adding more
    // blocks of full geometry, props, and collision objects.
    const midSq = gfx.lightweight ? 4 : gfx.blockRad <= 3 ? 10 : gfx.blockRad <= 4 ? 13 : ultra ? 36 : 25;
    const tierForDSq = (dSq) => (dSq <= nearSq ? 'high' : (dSq <= midSq ? 'med' : 'low'));
    function visibleTierForDistance(dSq,group) {
      const ud=group?.userData;
      if(extended && ud?.builtHigh && ud.highGroup.visible && dSq<=nearSq+3)return 'high';
      const tier=tierForDSq(dSq);
      if(extended && tier==='low' && ud?.builtMed && ud.medGroup.visible && dSq<=midSq+5)return 'med';
      return tier;
    }
    const leadIx=Math.floor(leadX/BLOCK_SIZE),leadIz=Math.floor(leadZ/BLOCK_SIZE);

    const neededBlocks = new Set();
    const jobs = [];
    const builtFlag = { high: 'builtHigh', med: 'builtMed', low: 'builtLow' };
    for (let dx = -blockRad; dx <= blockRad; dx++) {
      for (let dz = -blockRad; dz <= blockRad; dz++) {
        const ix = pix + dx;
        const iz = piz + dz;
        const key = ix + ',' + iz;
        neededBlocks.add(key);
        const dSq = dx * dx + dz * dz;
        const leadDistance=(leadIx-ix)**2+(leadIz-iz)**2;
        const group = activeBlockCells.get(key);
        const visibleTier=visibleTierForDistance(dSq,group);
        const warmTier=tierForDSq(Math.min(dSq,leadDistance));
        const urgent=!group||!group.userData[builtFlag[visibleTier]];
        const tier=urgent?visibleTier:warmTier;
        if (urgent || !group.userData[builtFlag[tier]]) {
          jobs.push({ ix, iz, key, distance:urgent?dSq:leadDistance, urgent, tier, group });
        }
      }
    }
    // Budget first-time tier builds as well as new cells. Keep the old
    // representation visible until its replacement is ready.
    if (initialWarmDone) jobs.sort((a,b) => Number(b.urgent)-Number(a.urgent)||a.distance-b.distance);
    let built = 0;
    for (const job of jobs) {
      // Terrain and block streaming share a budget. Always finish one
      // block when both queues are busy so the terrain cannot starve it.
      if (initialWarmDone && built && (built >= 3 || performance.now() >= deadline)) break;
      if (job.group) {
        ensureBlockTier(job.group, job.tier);
      } else {
        const group = createBlockMesh(job.ix, job.iz, job.tier);
        cityGroup.add(group);
        activeBlockCells.set(job.key, group);
        syncSkylineCell(job.key, true);
      }
      built++;
      if (initialWarmDone && job.tier === 'high') break;
    }
    for (const [key, grp] of activeBlockCells) {
      if (!neededBlocks.has(key)) {
        cityGroup.remove(grp);
        // Cached building data outlives this block. A pane's parent chain
        // otherwise keeps the entire retired scene graph alive.
        for (const building of grp.userData.data.buildings) {
          if (building.windows) building.windows.length = 0;
        }
        grp.traverse((o) => {
          if (o.geometry && (!o.geometry.userData || !o.geometry.userData.shared)) {
            o.geometry.dispose();
          }
        });
        activeBlockCells.delete(key);
        blockKnockables.delete(key);
        syncSkylineCell(key, false);
      } else {
        const ud = grp.userData;
        const dSq = (ud.ix - pix) * (ud.ix - pix) + (ud.iz - piz) * (ud.iz - piz);
        const tier = visibleTierForDistance(dSq,grp);
        if (!ud[builtFlag[tier]]) continue;
        ud.highGroup.visible = (tier === 'high');
        ud.medGroup.visible = (tier === 'med');
        ud.lowGroup.visible = (tier === 'low');
        if (ud.detailGroup) ud.detailGroup.visible = (tier === 'high' && dSq <= gfx.detailSq);
        if (ud.castShadowMeshes) {
          const cast = gfx.shadowRes > 0 && dSq <= 2;
          for (const sm of ud.castShadowMeshes) sm.castShadow = cast;
        }
      }
    }
    return pendingChunks.length===0 && built===jobs.length;
  }

  function update(px, pz, timeOfDay, timeSec, dt = 1/60, motion) {
    windTime.value = timeSec;
    GTA.Coast.update(px,pz,timeOfDay,timeSec);
    const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    const sunCos = Math.cos(sunAngle);
    const daylight = M.smoothstep(-0.12,0.28,sunElev);
    const nightFactor = M.clamp(M.smoothstep(0.15, -0.1, sunElev), 0, 1);
    const goldenFactor = Math.exp(-Math.pow((sunElev - 0.06) * 5.0, 2));

    const sunDirX = sunCos;
    const sunDirY = sunElev;
    const sunDirZ = 0.42;
    const sunLen = Math.hypot(sunDirX, sunDirY, sunDirZ);
    const sdx = sunDirX / sunLen;
    const sdy = sunDirY / sunLen;
    const sdz = sunDirZ / sunLen;

    // Track the ground on mountain roads. Snap in light space so walking
    // does not slide the shadow texels over stationary surfaces.
    const altitude=getTerrainHeight(px,pz);
    const target=sunLight.target.position.set(px,altitude,pz);
    sunAxis.set(sdx,Math.max(.105,Math.abs(sdy)),sdz).normalize();
    across.set(sunAxis.z,0,-sunAxis.x).normalize();
    vertical.crossVectors(sunAxis,across);
    const texel=2*sunLight.shadow.camera.right/sunLight.shadow.mapSize.x;
    const u=target.dot(across), v=target.dot(vertical);
    target.addScaledVector(across,Math.round(u/texel)*texel-u);
    target.addScaledVector(vertical,Math.round(v/texel)*texel-v);
    sunLight.position.copy(target).addScaledVector(sunAxis,420);

    const direct=M.smoothstep(-.025,.22,sunElev);
    const warmth=M.smoothstep(.015,.59,sunElev);
    const twilight=M.smoothstep(-.12,.04,sunElev);
    sunLight.color.setRGB(.36,.51,.89).lerp(_skyC2.setRGB(1,.41,.135),twilight)
      .lerp(_skyC3.setRGB(1,.946,.845),warmth);
    sunLight.intensity=.24*nightFactor+direct*(1.82+warmth*1.03);
    hemiLight.intensity=.32+.54*daylight+.13*goldenFactor;
    hemiLight.color.setRGB(.205,.295,.465).lerp(_skyC2.setRGB(.52,.705,1),daylight);
    hemiLight.groundColor.setRGB(.084,.087,.122).lerp(_skyC2.setRGB(.28,.24,.21),daylight);
    rimLight.position.set(px-sdx*260,altitude+165,pz-sdz*260);
    rimLight.color.setRGB(.49,.66,1).lerp(_skyC2.setRGB(1,.59,.34),goldenFactor);
    rimLight.intensity=.025+.105*daylight+.115*goldenFactor;
    if (scene.userData.blendSky) scene.userData.blendSky(1-M.smoothstep(-.11,.24,sunElev));

    const skyColor=_skyC1.setRGB(.014,.026,.063).lerp(_skyC2.setRGB(.66,.805,.965),daylight)
      .lerp(_skyC3.setRGB(.94,.45,.205),goldenFactor*.82);
    if (!scene.background) scene.background=skyColor.clone();
    else scene.background.copy(skyColor);
    const rd=gfx.blockRad;
    const haze=gfx.lightweight ? .0023 : rd<=3 ? .00148 : rd<=4 ? .00118 : rd>=7 ? .00079 : .00096;
    if (!scene.fog) scene.fog=new THREE.FogExp2(skyColor.getHex(),haze);
    scene.fog.density=haze*(1+.34*goldenFactor);
    scene.fog.color.copy(skyColor);

    // Update Sky Dome Shader, Sun Corona, Volumetric God Rays, Moon, Stars & Clouds
    if (skyDomeMesh) {
      skyDomeMesh.position.set(px, 0, pz);
      skyUniforms.uSunDir.value.set(sdx, sdy, sdz);
      skyUniforms.uSunElev.value = sunElev;
      skyUniforms.uTime.value = timeSec;
    }
    if (godRayGroup) {
      const rayVis = gfx.godRays && sunElev > 0.02;
      godRayGroup.visible = rayVis;
      if (rayVis) {
        godRayGroup.position.set(px, 0, pz);
        // Slant subtle feathered god-ray shafts parallel to sunlight!
        godRayGroup.rotation.set(sdz * 0.65, 0, -sdx * 0.65);
        mats.godRay.opacity = (0.003 + goldenFactor * 0.013) * M.clamp(sunElev * 4, 0, 1);
        mats.godRay.color.setHex(goldenFactor > 0.3 ? 0xffb36b : 0xfff3c4);
      }
    }
    if (moonMesh) {
      moonMesh.visible = sunElev < 0.12;
      moonMesh.position.set(px - sdx * 4600, -sdy * 4600, pz - sdz * 4600);
    }
    if (starField) {
      starField.position.set(px, 0, pz);
      starField.material.opacity = nightFactor * 0.88;
      starField.visible = nightFactor > 0.05;
    }
    // Subtle feathered streetlamp glow & per-window dusk/night emissive lights (warm lit windows even at sunset!)
    if (mats.lampHalo) {
      const duskGlow = Math.max(nightFactor, goldenFactor * 0.62);
      mats.lampHalo.opacity = duskGlow * 0.36;
      mats.lampPool.opacity = duskGlow * 0.115;
      mats.lampGlow.color.setRGB(.32+3.8*duskGlow,.30+2.72*duskGlow,.25+1.56*duskGlow);
      lightStreet(px,pz,duskGlow);
      mats.lampHalo.visible=mats.lampPool.visible=duskGlow>0.005;
      const emInt = Math.max(nightFactor*.84,goldenFactor*.27);
      for (const fm of mats.facades) {
        fm.emissiveIntensity = emInt;
      }
    }

    // Rebuild the streaming plan only on cell crossings or while draining
    // queued work. Lighting and moving actors still advance every frame.
    let leadX=px,leadZ=pz;
    if (!gfx.lightweight && gfx.blockRad>=6 && motion) {
      const vx=motion.vx||0,vz=motion.vz||0;
      const speed=Math.hypot(vx,vz);
      if(speed>8){
        const ultra=gfx.blockRad>=7;
        const ahead=Math.min(ultra?640:480,speed*(ultra?4:3));
        leadX+=vx*ahead/speed;
        leadZ+=vz*ahead/speed;
      }
    }
    const streamKey=[Math.floor(px/CHUNK_SIZE),Math.floor(pz/CHUNK_SIZE),
      Math.floor(leadX/CHUNK_SIZE),Math.floor(leadZ/CHUNK_SIZE),Math.floor(leadX/BLOCK_SIZE),Math.floor(leadZ/BLOCK_SIZE),
      Math.floor(px/BLOCK_SIZE),Math.floor(pz/BLOCK_SIZE),gfx.chunkRad,gfx.blockRad,gfx.detailSq,gfx.shadowRes].join(',');
    if (streamKey!==lastStreamKey) lastStreamKey=streamCells(px,pz,leadX,leadZ)?streamKey:'';
    refreshNextBlock(px,pz);
    GTA.Grass.update(px,pz,timeSec,dt,blockKnockables);
    for (const lc of landmarkShadowCasters) {
      if (lc.building && lc.building.collapsed) {
        lc.mesh.castShadow = false;
      } else {
        const dx = lc.x - px;
        const dz = lc.z - pz;
        lc.mesh.castShadow = gfx.shadowRes > 0 && (dx * dx + dz * dz) <= 280 * 280;
      }
    }
    initialWarmDone = true;

    updateTrafficLightVisuals(timeSec);
    updateAmbientLife(timeSec);

    updateCollapses(dt);

    if (!MILITARY_BASE.discovered && M.dist2D(px, pz, MILITARY_BASE.cx, MILITARY_BASE.cz) < 620) {
      MILITARY_BASE.discovered = true;
    }

    const nearbyDoors = getNearbyDoors(px, pz, 90);
    for (let i = 0; i < doorMarkers.length; i++) {
      if (i < nearbyDoors.length) {
        const b = nearbyDoors[i];
        doorMarkers[i].visible = true;
        doorMarkers[i].material = b.type === 'bank' ? mats.doorBank
          : (b.type === 'store' ? mats.doorStore
          : (b.type === 'club' ? mats.doorClub
          : (b.type === 'gunshop' ? mats.doorGunshop : mats.doorGlow)));
        doorMarkers[i].position.set(b.doorX, b.doorY + 1.15 + Math.sin(timeSec * 4 + i) * 0.15, b.doorZ);
        doorMarkers[i].rotation.y = timeSec * 1.5;
      } else {
        doorMarkers[i].visible = false;
      }
    }
  }

  function getBuildingsNear(x, z, radius = 140) {
    const out = [];
    const minIx = Math.floor((x - radius) / BLOCK_SIZE);
    const maxIx = Math.floor((x + radius) / BLOCK_SIZE);
    const minIz = Math.floor((z - radius) / BLOCK_SIZE);
    const maxIz = Math.floor((z + radius) / BLOCK_SIZE);
    for (let ix = minIx; ix <= maxIx; ix++) {
      for (let iz = minIz; iz <= maxIz; iz++) {
        const cell = getCellData(ix, iz);
        for (const b of cell.buildings) {
          if (Math.abs(b.x - x) < b.w * 0.5 + radius && Math.abs(b.z - z) < b.d * 0.5 + radius) {
            out.push(b);
          }
        }
      }
    }
    for (const sb of staticBuildings) {
      if (Math.abs(sb.x - x) < sb.w * 0.5 + radius && Math.abs(sb.z - z) < sb.d * 0.5 + radius) {
        out.push(sb);
      }
    }
    return out;
  }

  function getNearbyDoors(x, z, radius = 60) {
    const candidates = getBuildingsNear(x, z, radius + 50);
    const doors = [];
    for (const b of candidates) {
      if (b.collapsed) continue;
      const d = M.dist2D(x, z, b.doorX, b.doorZ);
      if (d <= radius) doors.push({ building: b, dist: d });
    }
    doors.sort((a, b) => a.dist - b.dist);
    return doors.map(d => d.building);
  }

  function getNearestDoor(x, z, maxDist = 3.5) {
    const candidates = getBuildingsNear(x, z, maxDist + 45);
    let best = null;
    let bestD = maxDist;
    for (const b of candidates) {
      if (b.collapsed) continue;
      const d = M.dist2D(x, z, b.doorX, b.doorZ);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  // Keep compact damage records independent of streamed meshes.
  const fallen=new Map(), broken=new Map(), ruins=new Map();
  function applyProp(k,row) {
    const [key,i,x,y,z,rx,rz,geyser]=row;
    Object.assign(k,{knocked:true,x,y,z,rx,rz,geyserT:geyser});
    k.group.position.set(x,y,z);
    k.group.rotation.set(rx,0,rz);
    if (k.pool) k.pool.visible=false;
  }

  function packDamage() {
    for (const [key,list] of blockKnockables) list.forEach((k,i)=>{
      if (k.knocked) fallen.set(key+':'+i,[key,i,k.x,k.y,k.z,k.rx,k.rz,k.geyserT]);
    });
    return {props:[...fallen.values()],glass:[...broken.values()],ruins:[...ruins.values()]};
  }

  function receiveDamage(data) {
    for (const row of data.props) {
      const [key,i]=row;
      fallen.set(key+':'+i,row);
      const k=blockKnockables.get(key)?.[i];
      if (k) applyProp(k,row);
    }
    for (const [id,x,z] of data.ruins) {
      if (!ruins.has(id)) collapseBuilding(getBuildingsNear(x,z,4).find(b=>b.id===id),true);
    }
    for (const row of data.glass) {
      const [id,x,z,i]=row, key=id+':'+i;
      if (broken.has(key)) continue;
      broken.set(key,row);
      const win=getBuildingsNear(x,z,4).find(b=>b.id===id)?.windows?.[i];
      if (win) { win.smashed=true; win.mesh.visible=false; }
    }
  }

  function collapseBuilding(b, replicated=false) {
    if (GTA.SharedWorld?.active && !replicated) return false;
    if (!b || b.collapsed) return false;
    b.collapsed = true;
    ruins.set(b.id,[b.id,b.x,b.z]);
    syncSkylineBuilding(b, true);
    if (b.windows) {
      for (const w of b.windows) {
        w.smashed = true;
        if (w.mesh) w.mesh.visible = false;
      }
    }
    if (b.mesh) {
      b.mesh.visible = false;
      b.mesh.castShadow = false;
      if (landmarkGroup) {
        const r1 = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.9, 1.8, b.d * 0.9), mats.stonePlinth);
        r1.position.set(b.x, b.baseY + 0.9, b.z);
        r1.receiveShadow = true;
        const r2 = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.52, 1.4, b.d * 0.48), mats.roofGravel);
        r2.position.set(b.x - b.w * 0.14, b.baseY + 1.9, b.z + b.d * 0.1);
        r2.rotation.set(0.18, 0.3, -0.14);
        landmarkGroup.add(r1, r2);
      }
    }
    if (b.ix !== undefined && b.iz !== undefined) {
      const key = b.ix + ',' + b.iz;
      const oldGrp = activeBlockCells.get(key);
      if (oldGrp) {
        const tier = oldGrp.userData.highGroup.visible ? 'high' : (oldGrp.userData.medGroup.visible ? 'med' : 'low');
        cityGroup.remove(oldGrp);
        oldGrp.traverse((o) => {
          if (o.geometry && (!o.geometry.userData || !o.geometry.userData.shared)) {
            o.geometry.dispose();
          }
        });
        blockKnockables.delete(key);
        const newGrp = createBlockMesh(b.ix, b.iz, tier);
        newGrp.userData.highGroup.visible = (tier === 'high');
        newGrp.userData.medGroup.visible = (tier === 'med');
        newGrp.userData.lowGroup.visible = (tier === 'low');
        cityGroup.add(newGrp);
        activeBlockCells.set(key, newGrp);
        syncSkylineCell(key, true);
      }
    }
    const mat = b.type==='house' ? mats.trimWalls[b.styleIdx] : mats.facades[b.styleIdx];
    const rng = M.createRNG(b.seed || Math.floor(b.x*97+b.z));
    const root = new THREE.Group();
    root.position.set(b.x,b.baseY,b.z);
    scene.add(root);
    const floors = Math.max(2,Math.min(22,Math.round(b.h/4)));
    const height = b.h/floors;
    const parts = [];
    const dust = [];
    const tilt = rng()*Math.PI*2;
    for (let i=0;i<floors;i++) {
      const geo = new THREE.BoxGeometry(b.w,height,b.d);
      const uv = geo.attributes.uv;
      for (let j=0;j<uv.count;j++) {
        uv.setXY(j,uv.getX(j)*(j<8?b.d:b.w)/14,(uv.getY(j)+i)*height/20.4);
      }
      const mesh = new THREE.Mesh(geo,mat || mats.stonePlinth);
      mesh.position.y=(i+0.5)*height;
      mesh.castShadow=mesh.receiveShadow=true;
      root.add(mesh);
      const delay=i*0.045;
      const drop=mesh.position.y;
      parts.push({mesh,delay,drop,tilt:tilt+(rng()-0.5)*0.9,landed:false});
    }
    // One draw call for tumbling concrete and cladding chips.
    const chips = new THREE.InstancedMesh(new THREE.BoxGeometry(),mats.stonePlinth,64);
    chips.frustumCulled=false;
    chips.count=0;
    root.add(chips);
    const fragments=[];
    const duration=parts[floors-1].delay+Math.sqrt(2*b.h/9.81);
    for (let i=0;i<64;i++) {
      const side=i%4, nx=[1,-1,0,0][side], nz=[0,0,1,-1][side];
      const x=(nx || rng()*2-1)*b.w/2, z=(nz || rng()*2-1)*b.d/2;
      const speed=1+rng()*4;
      fragments.push({x,z,y:1+rng()*Math.min(12,b.h),vx:nx*speed,vz:nz*speed,
        vy:rng()*5,delay:rng()*duration*0.75,size:0.12+rng()*0.55});
      if (i<32) {
        const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
          map:mats.glowTex,color:0xb9ac98,transparent:true,depthWrite:false,opacity:0
        }));
        root.add(sprite);
        dust.push({sprite,x,z,vx:nx*speed,vz:nz*speed,delay:rng()*duration,rise:1+rng()*3});
      }
    }
    b.collisionHeight=b.h;
    collapsingBuildings.push({root,b,parts,dust,fragments,chips,duration,t:0});
    GTA.Audio.playCrash(0.9);
    return true;
  }

  function updateCollapses(dt) {
    for (let i=collapsingBuildings.length-1;i>=0;i--) {
      const c=collapsingBuildings[i];
      c.t+=dt;
      const {b,parts,chips}=c;
      const height=b.h/parts.length;
      for (const p of parts) {
        if (p.landed) continue;
        const age=Math.max(0,c.t-p.delay);
        const fall=4.905*age*age;
        const fraction=Math.min(1,fall/p.drop);
        const angle=fraction*(0.035+0.17*fraction);
        p.mesh.position.set(Math.cos(p.tilt)*fraction*height*0.36,p.drop-fall,Math.sin(p.tilt)*fraction*height*0.36);
        p.mesh.rotation.set(Math.sin(p.tilt)*angle,angle*0.18,-Math.cos(p.tilt)*angle);
        if (fall>=p.drop) {
          p.landed=true;
          p.mesh.visible=false;
          if (p===parts[parts.length-1]) GTA.Audio.playCrash(1);
        }
      }
      b.collisionHeight=Math.max(2.2,parts[parts.length-1].mesh.position.y+height/2);
      chips.count=0;
      for (const f of c.fragments) {
        const t=c.t-f.delay;
        if (t<0) continue;
        const impact=(f.vy+Math.sqrt(f.vy*f.vy+19.62*f.y))/9.81;
        const rebound=Math.max(0,t-impact);
        const y=t<impact ? f.y+f.vy*t-4.905*t*t : Math.max(0,2.3*rebound-4.905*rebound*rebound);
        const travel=Math.min(t,impact)+Math.min(0.48,rebound)*0.35;
        const scale=f.size*M.clamp((c.duration+3-c.t)*2,0,1);
        _skyDummy.position.set(f.x+f.vx*travel,y+scale*0.35,f.z+f.vz*travel);
        _skyDummy.rotation.set(3*travel,5*travel,f.size*travel*9);
        _skyDummy.scale.set(scale*1.6,scale*0.55,scale);
        _skyDummy.updateMatrix();
        chips.setMatrixAt(chips.count++,_skyDummy.matrix);
      }
      _skyDummy.rotation.set(0,0,0);
      chips.instanceMatrix.needsUpdate=true;
      for (const d of c.dust) {
        const t=Math.max(0,c.t-d.delay);
        d.sprite.position.set(d.x+d.vx*t,1+t*d.rise,d.z+d.vz*t);
        d.sprite.scale.setScalar(4+8*t);
        d.sprite.material.opacity=0.82*M.smoothstep(0,0.25,t)*(1-M.smoothstep(0.5,3,t));
      }
      if (c.t>=c.duration+3) {
        scene.remove(c.root);
        for (const p of parts) p.mesh.geometry.dispose();
        for (const d of c.dust) d.sprite.material.dispose();
        chips.geometry.dispose();
        chips.dispose();
        delete b.collisionHeight;
        collapsingBuildings.splice(i,1);
      }
    }
  }

  function demolishNear(x, y, z, radius = 16) {
    const blds = getBuildingsNear(x, z, radius + 30);
    let count = 0;
    for (const b of blds) {
      if (b.collapsed) continue;
      if (y > b.baseY + b.h + 12) continue;
      const dx = Math.max(0, Math.abs(x - b.x) - b.w * 0.5);
      const dz = Math.max(0, Math.abs(z - b.z) - b.d * 0.5);
      if (Math.hypot(dx, dz) <= radius) {
        if (collapseBuilding(b)) count++;
      }
    }
    return count;
  }

  function resolveBuildingCollision(x, z, y, radius, ignoreBuildingId = null) {
    const blds = getBuildingsNear(x, z, radius + 40);
    let hit = false;
    let hitBuilding = null;
    let nx = x, nz = z;
    for (const b of blds) {
      if (ignoreBuildingId && b.id === ignoreBuildingId) continue;
      const effH = b.collisionHeight ?? (b.collapsed ? 2.2 : b.h);
      if (y > b.baseY + effH || y + 2 < b.baseY) continue;
      const hw = b.w * 0.5 + radius;
      const hd = b.d * 0.5 + radius;
      const dx = nx - b.x;
      const dz = nz - b.z;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        const penX = hw - Math.abs(dx);
        const penZ = hd - Math.abs(dz);
        if (penX < penZ) nx += (dx >= 0 ? penX : -penX);
        else nz += (dz >= 0 ? penZ : -penZ);
        hit = true;
        hitBuilding = b;
      }
    }
    return { x: nx, z: nz, hit, building: hitBuilding };
  }

  // Check if player or vehicle ran/crashed into any ground-floor storefront glass window
  function checkWindowSmash(x, y, z, radius, speed, isVehicle, allowBroken=false) {
    const minSpeed = isVehicle ? 6.5 : 8;
    if (speed < minSpeed) return null;
    const blds = getBuildingsNear(x, z, radius + 35);
    for (const b of blds) {
      if (b.collapsed || !b.windows || b.windows.length === 0) continue;
      if (y > b.baseY + 4.2 || y + 2 < b.baseY) continue;
      for (const win of b.windows) {
        if (win.smashed&&!allowBroken) continue;
        if (Math.abs(x - win.cx) < win.halfX + radius + 0.5 &&
            Math.abs(z - win.cz) < win.halfZ + radius + 0.5) {
          if(win.smashed)return {building:b,window:win};
          win.smashed = true;
          const i=b.windows.indexOf(win);
          broken.set(b.id+':'+i,[b.id,b.x,b.z,i]);
          if (GTA.SharedWorld?.active) GTA.Coop.sendEvent({kind:'glass',x,y,z});
          if (win.mesh) win.mesh.visible = false;
          return { building: b, window: win };
        }
      }
    }
    return null;
  }

  // Update ALL knockable street objects (streetlights, signs, hydrants, benches, trees, meters, traffic lights)
  function resolvePropHits(localPlayer,vehicles,spawnParticle) {
    const hitters=[];
    const players=GTA.Coop?.hosting?[localPlayer,...GTA.Coop.getRemotePlayers()]:[localPlayer];
    for (const player of players) {
      if (player.vehicle || player.dead) continue;
      const pSpd = Math.hypot(player.vx, player.vz);
      if (pSpd > 2.8 || player.punchTimer > 0) {
        hitters.push({
          x: player.x, y: player.y, z: player.z,
          vx: player.vx || Math.sin(player.yaw) * 7,
          vz: player.vz || Math.cos(player.yaw) * 7,
          r: 0.95, heavy: false
        });
      }
    }
    for (const v of vehicles) {
      if (v.destroyed) continue;
      const spd = Math.hypot(v.vx || 0, v.vz || 0);
      if (spd > 1.8) {
        hitters.push({
          x: v.x, y: v.y, z: v.z,
          vx: v.vx, vz: v.vz,
          r: Math.max(v.spec.w || 2.1, v.spec.l || 4.5) * 0.45,
          heavy: true,
          veh: v
        });
      }
    }

    // Check collisions only inside 3x3 blocks around each active hitter
    for (const h of hitters) {
      const cix = Math.floor(h.x / BLOCK_SIZE);
      const ciz = Math.floor(h.z / BLOCK_SIZE);
      const hSpd = Math.hypot(h.vx, h.vz);
      // Reject distant props before projecting into the vehicle's local axes.
      const fx=h.veh ? Math.sin(h.veh.yaw) : 0, fz=h.veh ? Math.cos(h.veh.yaw) : 0;
      const reach=h.veh ? Math.hypot(h.veh.spec.l,h.veh.spec.w)*.5 : h.r;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const list = blockKnockables.get((cix + dx) + ',' + (ciz + dz));
          if (!list) continue;
          for (const k of list) {
            if (k.knocked) continue;
            if (Math.abs(h.y - k.baseY) > 4.2) continue;
            let ddx = k.x - h.x, ddz = k.z - h.z;
            if (Math.abs(ddx)>reach+k.radius || Math.abs(ddz)>reach+k.radius) continue;
            if (h.veh) {
              const v=h.veh;
              const along=M.clamp(ddx*fx+ddz*fz,-v.spec.l/2,v.spec.l/2);
              const across=M.clamp(ddx*fz-ddz*fx,-v.spec.w/2,v.spec.w/2);
              ddx-=along*fx+across*fz;
              ddz-=along*fz-across*fx;
            }
            const hitR = (h.veh ? 0 : h.r) + k.radius;
            if (ddx * ddx + ddz * ddz < hitR * hitR) {
              k.knocked = true;
              if (k.pool) k.pool.visible=false;
              const d = Math.max(0.1, Math.hypot(ddx, ddz));
              const nx = (ddx / d) * 0.45 + (h.vx / Math.max(0.5, hSpd)) * 0.55;
              const nz = (ddz / d) * 0.45 + (h.vz / Math.max(0.5, hSpd)) * 0.55;
              const nLen = Math.max(0.1, Math.hypot(nx, nz));
              const ux = nx / nLen, uz = nz / nLen;
              const mass = k.kind==='tree' ? 1050 : k.kind==='lamp' ? 220 : k.kind==='hydrant' ? 145 : 48;
              const transfer = h.veh ? h.veh.spec.mass/(h.veh.spec.mass+mass) : 0.45;
              const launchSpd = Math.min(24, hSpd*transfer);
              k.vx = ux * launchSpd;
              k.vz = uz * launchSpd;
              k.vy = Math.min(5,launchSpd*0.23);
              k.avx = uz * 5.6;
              k.avz = -ux * 5.6;
              if (k.kind === 'hydrant') k.geyserT = 7.5;
              if (h.veh) {
                const loss = hSpd*(1-transfer);
                h.veh.vx-=ux*loss;
                h.veh.vz-=uz*loss;
                if (loss>2) {
                  GTA.Audio.playCrash(Math.min(1,loss/14));
                  GTA.Vehicles.applyVehicleDamage(h.veh,Math.min(65,loss*loss*0.12),GTA.Weapons.particles);
                }
              }
              if (GTA.Audio && GTA.Audio.playHit) GTA.Audio.playHit();
              if (spawnParticle) {
                for (let p = 0; p < 5; p++) {
                  spawnParticle(k.x, k.baseY + 0.9, k.z, (Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6, 0.5, 0x94a3b8, 0.24);
                }
              }
            }
          }
        }
      }
    }

  }

  function updateKnockables(dt, player, vehicles, spawnParticle) {
    if (!GTA.SharedWorld?.active) resolvePropHits(player,vehicles,spawnParticle);
    // Integrate physics only on currently loaded knocked props within player vicinity
    const pix = Math.floor(player.x / BLOCK_SIZE);
    const piz = Math.floor(player.z / BLOCK_SIZE);
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        const list = blockKnockables.get((pix + dx) + ',' + (piz + dz));
        if (!list) continue;
        for (const k of list) {
          if (!k.knocked) {
            if (k.kind === 'tree') {
              const dist2=(k.x-player.x)**2+(k.z-player.z)**2;
              if (dist2<40000) {
                const phase=k.x*0.15+k.z*0.07;
                const gust=0.56+0.44*Math.sin(phase-windTime.value*1.7);
                const sway=(0.025*gust+0.006*Math.sin(phase*3.7-windTime.value*2.8))
                  * Math.min(1,(40000-dist2)/16000);
                k.group.rotation.z=-sway;
                k.group.rotation.x=sway*0.45;
              }
            }
            continue;
          }
          const tilt = Math.hypot(k.rx, k.rz);
          const moving = k.y > k.baseY + 0.02 || Math.abs(k.vy) > 0.1 || Math.hypot(k.vx, k.vz) > 0.15 || tilt < 1.48;
          if (moving && !GTA.SharedWorld?.active) {
            k.x += k.vx * dt;
            k.z += k.vz * dt;
            k.vy -= 18 * dt;
            k.y += k.vy * dt;
            if (k.y <= k.baseY) {
              k.y = k.baseY;
              k.vy = k.vy < -3 ? -k.vy * 0.25 : 0;
              k.vx *= Math.pow(0.06, dt);
              k.vz *= Math.pow(0.06, dt);
            }
            if (tilt < 1.52) {
              k.rx += k.avx * dt;
              k.rz += k.avz * dt;
              const newTilt = Math.hypot(k.rx, k.rz);
              if (newTilt > 1.52) {
                const sc = 1.52 / newTilt;
                k.rx *= sc; k.rz *= sc;
              }
            }
            k.group.position.set(k.x, k.y, k.z);
            k.group.rotation.set(k.rx, 0, k.rz);
          }
          if (k.kind === 'hydrant' && k.geyserT > 0) {
            k.geyserT -= dt;
            if (spawnParticle && Math.random() < dt * 28) {
              spawnParticle(
                k.x + (Math.random() - 0.5) * 0.35,
                k.baseY + 0.4,
                k.z + (Math.random() - 0.5) * 0.35,
                (Math.random() - 0.5) * 2.2,
                7.5 + Math.random() * 5.0,
                (Math.random() - 0.5) * 2.2,
                0.55,
                0x7dd3fc,
                0.28
              );
            }
          }
        }
      }
    }
  }

  function setExteriorVisible(visible) {
    GTA.Grass.setVisible(visible);
    for (const c of collapsingBuildings) c.root.visible=visible;
    if (terrainGroup) terrainGroup.visible = visible;
    if (!visible) for (const light of lampLights) light.intensity=0;
    if (distantTerrainMesh) distantTerrainMesh.visible = visible;
    if (distantSkylineMesh) distantSkylineMesh.visible = visible;
    if (distantTreesMesh) distantTreesMesh.visible = visible;
    if (cityGroup) cityGroup.visible = visible;
    if (landmarkGroup) landmarkGroup.visible = visible;
    if (oceanMesh) oceanMesh.visible = visible;
    GTA.Coast.root.visible=visible;
    if (skyDomeMesh) skyDomeMesh.visible = visible;
    if (godRayGroup) godRayGroup.visible = visible;
    if (moonMesh) moonMesh.visible = visible;
    if (starField) starField.visible = visible;
    for (const a of ambientAirliners) a.mesh.visible = visible;
    for (const b of ambientBirds) b.mesh.visible = visible;
    for (const bt of ambientBoats) bt.mesh.visible = visible;
    for (const m of doorMarkers) if (!visible) m.visible = false;
  }

  function applySettings(s) {
    gfx.lightweight=!!s.lightweight;
    if (skyUniforms) skyUniforms.uSimpleSky.value=gfx.lightweight;
    gfx.blockRad = M.clamp(s.renderDist || 6, 3, 7);
    gfx.chunkRad = M.clamp(gfx.blockRad - 1, 2, 5);
    gfx.detailSq = s.detailSq || 9;
    gfx.shadowRes = s.shadowRes !== undefined ? s.shadowRes : 1024;
    gfx.godRays = s.godRays !== false;
    if (sunLight) {
      sunLight.castShadow = gfx.shadowRes > 0;
      if (gfx.shadowRes > 0 && sunLight.shadow.mapSize.x !== gfx.shadowRes) {
        sunLight.shadow.mapSize.set(gfx.shadowRes, gfx.shadowRes);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
    }
    if (godRayGroup && !gfx.godRays) godRayGroup.visible = false;
  }

  let cachedPOIs = null;

  function getMapPOIs() {
    if (!cachedPOIs) {
      cachedPOIs = [];
      const seenIds = new Set();
      const pushBuildingPOI = (b, label) => {
        if (!b || seenIds.has(b.id)) return;
        seenIds.add(b.id);
        cachedPOIs.push({
          id: b.id,
          type: b.type,
          label,
          x: b.doorX,
          z: b.doorZ,
          district: getDistrictName(b.x, b.z),
          building: b
        });
      };

      // Fixed city & island landmarks
      cachedPOIs.push(
        { id: 'poi_hospital', type: 'hospital', label: 'All Saints Hospital', x: -2900, z: -400, district: 'DOWNTOWN LOS SANTOS', building: null },
        { id: 'poi_police', type: 'police', label: 'LSPD Downtown HQ', x: -2760, z: -474, district: 'DOWNTOWN LOS SANTOS', building: null },
        { id:'poi_rocket',type:'rocket',label:'Westport Rocket',x:-5750,z:4880,district:'LS INTERNATIONAL AIRPORT',building:null },
        { id: 'poi_airport', type: 'airport', label: 'LS International Airport', x: -4700, z: 4708, district: 'LS INTERNATIONAL AIRPORT', building: null },
        { id: 'poi_military', type: 'military', label: 'Fort Zancudo Base', x: MILITARY_BASE.cx, z: MILITARY_BASE.cz, district: 'FORT ZANCUDO', building: null, hiddenUntilDiscovered: true }
      );

      // Add the exact 3 Banks, 3 24/7 Markets, 3 Clubs, and 3 Ammu-Nation Gun Shops
      for (const sp of SPECIAL_LOCATIONS) {
        const cell = getCellData(sp.ix, sp.iz);
        if (!cell) continue;
        const b = cell.buildings.find(bld => bld.type === sp.type && bld.id === `b_${sp.ix}_${sp.iz}_${sp.gx}_${sp.gz}`);
        if (b) pushBuildingPOI(b, sp.label);
      }
    }
    return cachedPOIs;
  }

  function refreshModelStyle() {
    // Only the detailed tier depends on imported models.
    for (const [key,group] of activeBlockCells) {
      if (group.userData.builtHigh) modelRefreshQueue.add(key);
    }
    syncAmbientModels();
  }

  function refreshNextBlock(px,pz) {
    if (!modelRefreshQueue.size) return;
    let key, best=Infinity;
    for (const id of modelRefreshQueue) {
      const group=activeBlockCells.get(id);
      if (!group) { modelRefreshQueue.delete(id); continue; }
      const {cx,cz}=group.userData.data;
      const distance=(px-cx)**2+(pz-cz)**2;
      if (distance<best) { best=distance; key=id; }
    }
    if (!key) return;
    modelRefreshQueue.delete(key);
    const group=activeBlockCells.get(key);
    const ud=group.userData;
    const visible=ud.highGroup.visible;
    ud.highGroup.traverse(o=>{
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    });
    ud.highGroup.clear();
    ud.detailGroup.clear();
    ud.highGroup.add(ud.detailGroup);
    ud.castShadowMeshes.length=0;
    blockKnockables.delete(key);
    ud.builtHigh=false;
    if (visible) ensureBlockTier(group,'high');
    lastStreamKey='';
  }

  function getCityBlockData(ix, iz) {
    return getCellData(ix, iz);
  }

  return {
    ISLAND_HALF,
    BLOCK_SIZE,
    ROAD_WIDTH,
    CITY_GROUND_Y,
    ELEVATED_DECK_Y,
    ELEVATED_HALF_W,
    ELEVATED_HIGHWAYS,
    AIRPORT_BOUNDS,
    MILITARY_BASE,
    ALPINE_LAKE,
    HIGHWAY_POINTS,
    CURVED_ROADS,
    init,
    refreshModelStyle,
    applySettings,
    update,
    prepareView(camera,refreshShadows) {
      GTA.Visibility.begin(camera,activeBlockCells,activeTerrainChunks,distantSkylineMesh,distantTreesMesh,distantTerrainMesh,scene,landmarkGroup,refreshShadows ? sunLight : null);
    },
    getNightFactor,
    getBaseTerrainHeight,
    getTerrainHeight,
    getElevatedDeckInfo,
    getDriveHeight,
    getTerrainNormal,
    getTrafficLightState,
    getSpeedLimitMPH,
    getCityZone,
    isInCityBounds,
    isInAirport,
    isInMilitaryBase,
    isOnCityRoad,
    isOnRoad,
    getSurfaceType,isBeach,
    getDistrictName,
    getBuildingsNear,
    getNearbyDoors,
    getNearestDoor,
    getMapPOIs,
    getCityBlockData,
    getMapStreetCell,
    resolveBuildingCollision,
    packDamage, receiveDamage,
    collapseBuilding,
    demolishNear,
    checkWindowSmash,
    updateKnockables,
    setExteriorVisible
  };
})();
