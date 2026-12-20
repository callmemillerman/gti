// Realistic 3D GLB Model Loader, Cache, Normalization, Skeleton/Animation Helpers & Style Switcher

window.GTA = window.GTA || {};

GTA.Models = (function () {
  const M = GTA.Math;

  const MANIFEST = {
    // People (rigged & animated)
    soldier:      { url: 'assets/models/people/soldier.glb',      cat: 'people', rotY: 0, targetH: 1.82 },
    human_anims:  { url: 'assets/models/people/human_anims.glb',  cat: 'people', rotY: 0,       isAnimLib: true },
    man_casual:   { url: 'assets/models/people/man_casual.glb',   cat: 'people', rotY: 0,       targetH: 1.82 },
    man_suit:     { url: 'assets/models/people/man_suit.glb',     cat: 'people', rotY: 0,       targetH: 1.82 },
    man_swat:     { url: 'assets/models/people/man_swat.glb',     cat: 'people', rotY: 0,       targetH: 1.84 },
    woman_casual: { url: 'assets/models/people/woman_casual.glb', cat: 'people', rotY: 0,       targetH: 1.75 },
    woman_suit:   { url: 'assets/models/people/woman_suit.glb',   cat: 'people', rotY: 0,       targetH: 1.75 },

    // Vehicles
    sedan:        { url: 'assets/models/vehicles/sedan.glb',        cat: 'vehicles', rotY: 0 },
    sedan_sports: { url: 'assets/models/vehicles/sedan_sports.glb', cat: 'vehicles', rotY: 0 },
    ferrari:      { url: 'assets/models/vehicles/ferrari.glb',      cat: 'vehicles', rotY: Math.PI },
    police:       { url: 'assets/models/vehicles/police.glb',       cat: 'vehicles', rotY: 0 },
    taxi:         { url: 'assets/models/vehicles/taxi.glb',         cat: 'vehicles', rotY: 0 },
    suv:          { url: 'assets/models/vehicles/suv.glb',          cat: 'vehicles', rotY: 0 },
    truck:        { url: 'assets/models/vehicles/truck.glb',        cat: 'vehicles', rotY: 0 },
    van:          { url: 'assets/models/vehicles/van.glb',          cat: 'vehicles', rotY: 0 },
    race:         { url: 'assets/models/vehicles/race.glb',         cat: 'vehicles', rotY: 0 },
    tank:         { url: 'assets/models/vehicles/tank.glb',         cat: 'vehicles', rotY: 0 },
    dirt_bike:    { url: 'assets/models/vehicles/dirt_bike.glb',   cat: 'vehicles', rotY: 0 },
    attack_heli:  { url: 'assets/models/vehicles/attack_heli.glb', cat: 'vehicles', rotY: 0 },
    motorcycle:   { url: 'assets/models/vehicles/motorcycle.glb',   cat: 'vehicles', rotY: 0 },
    helicopter:   { url: 'assets/models/vehicles/helicopter.glb',   cat: 'vehicles', rotY: 0 },
    plane:        { url: 'assets/models/vehicles/plane.glb',        cat: 'vehicles', rotY: Math.PI },
    jet:          { url: 'assets/models/vehicles/jet.glb',          cat: 'vehicles', rotY: 0, centerX: 0.1763 },
    airliner:     { url: 'assets/models/vehicles/airliner.glb',     cat: 'vehicles', rotY: -Math.PI * 0.5 },

    // Nature & Birds
    pine_1:       { url: 'assets/models/nature/pine_1.glb',  cat: 'nature', rotY: 0 },
    pine_2:       { url: 'assets/models/nature/pine_2.glb',  cat: 'nature', rotY: 0 },
    oak_1:        { url: 'assets/models/nature/oak_1.glb',   cat: 'nature', rotY: 0 },
    oak_2:        { url: 'assets/models/nature/oak_2.glb',   cat: 'nature', rotY: 0 },
    palm_1:       { url: 'assets/models/nature/palm_1.glb',  cat: 'nature', rotY: 0 },
    palm_2:       { url: 'assets/models/nature/palm_2.glb',  cat: 'nature', rotY: 0 },
    grass_1:      { url: 'assets/models/nature/grass_1.glb', cat: 'nature', rotY: 0 },
    bush_1:       { url: 'assets/models/nature/bush_1.glb',  cat: 'nature', rotY: 0 },
    bird:         { url: 'assets/models/nature/bird.glb',    cat: 'nature', rotY: 0 }
  };

  let style = 'realistic';
  let loader = null;
  let preloadStarted = false;
  let supportPromise = null;
  const cache = new Map();
  const loading = new Map();
  const listeners = new Set();

  function isFileProtocol() {
    return typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';
  }

  function b64ToBuffer(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => {
        if (s.parentNode) s.parentNode.removeChild(s);
        resolve(true);
      };
      s.onerror = () => {
        if (s.parentNode) s.parentNode.removeChild(s);
        reject(new Error('Failed to load script ' + src));
      };
      (document.head || document.documentElement).appendChild(s);
    });
  }

  function ensureFileSupport() {
    if (!isFileProtocol()) return Promise.resolve(true);
    if (window.__GTA_DRACO_WRAPPER && window.__GTA_TEX_DATA) return Promise.resolve(true);
    if (!supportPromise) {
      supportPromise = loadScript('assets/models_js/_support.js').catch(() => false);
    }
    return supportPromise;
  }

  function ensureLoader() {
    if (loader) return loader;
    if (!THREE.GLTFLoader) return null;
    const manager = new THREE.LoadingManager();
    if (isFileProtocol()) {
      manager.setURLModifier((url) => {
        const tex = window.__GTA_TEX_DATA;
        if (tex && typeof url === 'string') {
          if (url.includes('vehicles/Textures/colormap.png')) return tex['assets/models/vehicles/Textures/colormap.png'] || url;
        }
        return url;
      });
    }
    loader = new THREE.GLTFLoader(manager);
    if (THREE.DRACOLoader) {
      const draco = new THREE.DRACOLoader(manager);
      draco.setDecoderPath('vendor/draco/');
      if (isFileProtocol()) {
        const origLoadLib = draco._loadLibrary.bind(draco);
        draco._loadLibrary = async function (url, responseType) {
          await ensureFileSupport();
          if (url === 'draco_wasm_wrapper.js' && window.__GTA_DRACO_WRAPPER) {
            return window.__GTA_DRACO_WRAPPER;
          }
          if (url === 'draco_decoder.wasm' && window.__GTA_DRACO_WASM_B64) {
            return b64ToBuffer(window.__GTA_DRACO_WASM_B64);
          }
          return origLoadLib(url, responseType);
        };
      }
      loader.setDRACOLoader(draco);
    }
    return loader;
  }

  function finalizeLoadedGltf(key, meta, gltf, resolve) {
    let root = gltf.scene;
    if (key === 'jet') {
      // The imported jet has both a diagonal fuselage and staggered wings.
      // Align the nose and exhaust with +Z, then square the wings to that axis.
      const aligned = new THREE.Group();
      const wingCorrection = new THREE.Matrix4().set(
        1, 0, 0, 0,
        0, 1, 0, 0,
        -0.22, 0, 1, 0,
        0, 0, 0, 1
      );
      aligned.matrix.multiplyMatrices(
        wingCorrection, new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(-31.8))
      );
      aligned.matrixAutoUpdate = false;
      aligned.add(root);
      root = aligned;
    }
    const isVeh = meta && meta.cat === 'vehicles';
    const paintVariants = new WeakMap();
    root.traverse((o) => {
      if (o.isMesh && o.geometry) o.geometry.userData.shared = true;
      if (isVeh && o.isMesh && o.material) {
        const nm = (o.name || '').toLowerCase();
        // Low-poly imports use one atlas for the body and tires. Split at
        // load time so every instance still shares the same paint material.
        if (nm.includes('body') && o.material.name === 'colormap') {
          const atlas=o.material;
          if (!paintVariants.has(atlas)) paintVariants.set(atlas,atlas.clone());
          o.material=paintVariants.get(atlas);
        }
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const isTire = nm.includes('wheel') || nm.includes('tire') || nm.includes('pneu');
        for (const m of mats) {
          if (!m.isMeshStandardMaterial) continue;
          const part = (nm + ' ' + m.name).toLowerCase();
          if (/rubber|tyre|tire|pneu|seat|fabric/.test(part)) continue;
          if (/glass|windshield|windscreen|window/.test(part)) {
            m.roughness=0.09;
            m.metalness=0.28;
            m.envMapIntensity=1.85;
          } else if (/chrome|aluminium|aluminum|steel|rim|metal_gray/.test(part)) {
            m.metalness=0.94;
            m.roughness=0.16;
            m.envMapIntensity=1.35;
          } else if (!isTire && /paint|body|carroz|exterior/.test(part)) {
            m.metalness=Math.max(0.45,m.metalness);
            m.roughness=0.21;
            m.envMapIntensity=1.4;
          }
        }
      }
    });
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const entry = {
      key,
      meta,
      scene: root,
      animations: gltf.animations || [],
      rawBox: box,
      rawSize: size,
      rawCenter: center
    };
    cache.set(key, entry);
    loading.delete(key);
    resolve(entry);
  }

  function loadKey(key) {
    if (cache.has(key)) return Promise.resolve(cache.get(key));
    if (loading.has(key)) return loading.get(key);
    const meta = MANIFEST[key];
    if (!meta) return Promise.resolve(null);
    const ldr = ensureLoader();
    if (!ldr) return Promise.resolve(null);

    const p = new Promise(async (resolve) => {
      if (isFileProtocol()) {
        try {
          await ensureFileSupport();
          if (!window.__GTA_GLB || !window.__GTA_GLB[key]) {
            await loadScript(`assets/models_js/${key}.js`);
          }
          const b64 = window.__GTA_GLB && window.__GTA_GLB[key];
          if (!b64) {
            loading.delete(key);
            resolve(null);
            return;
          }
          const buf = b64ToBuffer(b64);
          delete window.__GTA_GLB[key];
          const basePath = meta.url.slice(0, meta.url.lastIndexOf('/') + 1);
          ldr.parse(
            buf,
            basePath,
            (gltf) => finalizeLoadedGltf(key, meta, gltf, resolve),
            () => {
              loading.delete(key);
              resolve(null);
            }
          );
        } catch (_) {
          loading.delete(key);
          resolve(null);
        }
        return;
      }

      ldr.load(
        meta.url,
        (gltf) => finalizeLoadedGltf(key, meta, gltf, resolve),
        undefined,
        () => {
          loading.delete(key);
          resolve(null);
        }
      );
    });
    loading.set(key, p);
    return p;
  }

  function onModelsUpdated(cb) {
    listeners.add(cb);
  }

  function notifyListeners(cats) {
    for (const cb of listeners) {
      try { cb(cats); } catch (_) {}
    }
  }

  function preloadAll() {
    if (preloadStarted) return;
    preloadStarted = true;
    const groups = [
      // Priority batch: visible immediately at Downtown spawn
      ['human_anims', 'man_casual', 'man_suit', 'man_swat', 'woman_casual', 'woman_suit', 'soldier', 'ferrari', 'sedan', 'police', 'motorcycle', 'palm_1', 'oak_1', 'grass_1', 'bush_1'],
      ['pine_1', 'pine_2', 'oak_2', 'palm_2', 'bird', 'sedan_sports', 'taxi', 'suv', 'truck', 'van', 'dirt_bike', 'tank', 'helicopter', 'attack_heli', 'plane', 'jet', 'airliner']
    ];
    let chain = Promise.resolve();
    for (const grp of groups) {
      chain = chain.then(async () => {
        await Promise.all(grp.map(loadKey));
        notifyListeners(grp.map(k => MANIFEST[k].cat));
      });
    }
  }

  function setStyle(nextStyle) {
    const clean = nextStyle === 'classic' ? 'classic' : 'realistic';
    const changed = style !== clean;
    style = clean;
    if (style === 'realistic') preloadAll();
    if (changed) notifyListeners(['people', 'vehicles', 'nature']);
    return true;
  }

  function isRealistic() {
    return style === 'realistic';
  }

  function has(key) {
    return cache.has(key);
  }

  // Clone an already-loaded model, centered on X/Z, grounded at minY=0, rotated to face +Z, scaled cleanly
  function createInstance(key, opts = {}) {
    const entry = cache.get(key);
    if (!entry) return null;

    const cloned = (THREE.SkeletonUtils && THREE.SkeletonUtils.clone)
      ? THREE.SkeletonUtils.clone(entry.scene)
      : entry.scene.clone(true);

    const rotWrap = new THREE.Group();
    rotWrap.add(cloned);
    if (entry.meta.rotY) rotWrap.rotation.y = entry.meta.rotY;
    rotWrap.updateMatrixWorld(true);

    // Measure the corrected jet vertices because transforming its original
    // bounding box overestimates the length.
    const box = new THREE.Box3().setFromObject(rotWrap, key === 'jet');
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const wrapper = new THREE.Group();
    wrapper.add(rotWrap);

    let sx = 1, sy = 1, sz = 1;
    if (opts.targetH && size.y > 0.001) {
      const s = opts.targetH / size.y;
      sx = sy = sz = s;
    } else if (opts.fitBox) {
      const fb = opts.fitBox;
      sx = size.x > 0.001 ? fb.w / size.x : 1;
      sy = size.y > 0.001 ? fb.h / size.y : 1;
      sz = size.z > 0.001 ? fb.d / size.z : 1;
      if (opts.uniform) {
        const u = Math.min(sx, sy, sz);
        sx = sy = sz = u;
      }
    } else if (opts.targetL && size.z > 0.001) {
      const s = opts.targetL / size.z;
      sx = sy = sz = s;
    } else if (opts.scale) {
      sx = sy = sz = opts.scale;
    }

    rotWrap.scale.set(sx, sy, sz);
    // Use the fuselage centerline for the jet so the chase camera sits behind it.
    const centerX = entry.meta.centerX ?? center.x;
    rotWrap.position.set(-centerX * sx, -box.min.y * sy, -center.z * sz);
    wrapper.updateMatrixWorld(true);

    return {
      group: wrapper,
      inner: cloned,
      animations: entry.animations,
      size: new THREE.Vector3(size.x * sx, size.y * sy, size.z * sz)
    };
  }

  // Extract a single merged/normalized BufferGeometry + material for ultra-fast grass/foliage batching
  function getStaticParts(key, targetH = 1.0) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (entry._staticParts && entry._staticTargetH === targetH) return entry._staticParts;

    entry.scene.updateMatrixWorld(true);
    const box = entry.rawBox;
    const rawH = Math.max(0.01, entry.rawSize.y);
    const scale = targetH / rawH;
    const cx = entry.rawCenter.x;
    const cz = entry.rawCenter.z;
    const minY = box.min.y;

    const parts = [];
    const m4 = new THREE.Matrix4();
    const fix = new THREE.Matrix4().makeTranslation(-cx * scale, -minY * scale, -cz * scale)
      .multiply(new THREE.Matrix4().makeScale(scale, scale, scale));

    entry.scene.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry.clone();
      g.userData.shared = true;
      m4.multiplyMatrices(fix, o.matrixWorld);
      g.applyMatrix4(m4);
      g.computeBoundingSphere();
      parts.push({ geo: g, mat: o.material });
    });
    entry._staticParts = parts;
    entry._staticTargetH = targetH;
    return parts;
  }

  // Initialize CharacterArmature bone rest quaternions & character-space pitch/yaw axes for procedural skeletal animation
  function setupBoneRig(root) {
    root.updateMatrixWorld(true);
    const invRoot = new THREE.Quaternion();
    root.getWorldQuaternion(invRoot).invert();

    const boneMap = {};
    const wp = new THREE.Quaternion();
    const axisX = new THREE.Vector3(1, 0, 0);
    const axisY = new THREE.Vector3(0, 1, 0);
    const axisZ = new THREE.Vector3(0, 0, 1);

    root.traverse((o) => {
      if (!o.isBone) return;
      boneMap[o.name] = o;
      o.userData.restQuat = o.quaternion.clone();
      o.userData.restPos = o.position.clone();
      if (o.parent) {
        o.parent.getWorldQuaternion(wp);
        const parentRel = wp.clone().premultiply(invRoot).invert();
        o.userData.toParent = parentRel;
        o.userData.fromParent = parentRel.clone().invert();
        o.userData.localPitchAxis = axisX.clone().applyQuaternion(parentRel).normalize();
        o.userData.localYawAxis = axisY.clone().applyQuaternion(parentRel).normalize();
        o.userData.localRollAxis = axisZ.clone().applyQuaternion(parentRel).normalize();
      }
    });
    return boneMap;
  }

  function applyBoneDelta(bone, pitch = 0, yaw = 0, roll = 0) {
    if (!bone || !bone.userData.restQuat) return;
    const q = bone.userData.restQuat;
    bone.quaternion.copy(q);
    if (pitch) {
      _dq.setFromAxisAngle(bone.userData.localPitchAxis, pitch);
      bone.quaternion.premultiply(_dq);
    }
    if (yaw) {
      _dq.setFromAxisAngle(bone.userData.localYawAxis, yaw);
      bone.quaternion.premultiply(_dq);
    }
    if (roll) {
      _dq.setFromAxisAngle(bone.userData.localRollAxis, roll);
      bone.quaternion.premultiply(_dq);
    }
  }
  const _dq = new THREE.Quaternion();

  let cachedHumanClips = null;

  function getHumanAnimations(targetRoot) {
    const lib = cache.get('human_anims');
    if (!lib || !lib.animations || lib.animations.length === 0) return null;
    if (!cachedHumanClips) {
      const targetBones = new Set();
      if (targetRoot) {
        targetRoot.traverse((o) => { if (o.isBone) targetBones.add(o.name); });
      }
      const remap = (clip) => {
        const tracks = [];
        for (const tr of clip.tracks) {
          const dot = tr.name.indexOf('.');
          if (dot < 0) continue;
          const node = tr.name.slice(0, dot);
          const prop = tr.name.slice(dot + 1);
          if (prop !== 'quaternion') continue;
          if (targetBones.size === 0 || targetBones.has(node)) {
            tracks.push(tr.clone());
          }
        }
        return new THREE.AnimationClip(clip.name, clip.duration, tracks);
      };
      const pick = (needle, exact = false) => {
        const raw = lib.animations.find((c) => {
          const nm = c.name || '';
          const short = nm.includes('|') ? nm.split('|').pop() : nm;
          return exact ? short === needle : short.toLowerCase().includes(needle.toLowerCase());
        });
        return raw ? remap(raw) : null;
      };
      cachedHumanClips = {
        idle: pick('Idle_Neutral', true) || pick('idle'),
        walk: pick('Walk', true) || pick('walk'),
        run: pick('Run', true),
        runShoot: pick('Run_Shoot', true),
        gunPoint: pick('Idle_Gun_Pointing', true),
        gunShoot: pick('Idle_Gun_Shoot', true),
        punchL: pick('Punch_Left', true),
        punchR: pick('Punch_Right', true),
        kick: pick('Kick_Right', true) || pick('Kick_Left', true),
        roll: pick('Roll', true),
        death: pick('Death', true),
        hit: pick('HitRecieve', true)
      };
    }
    return cachedHumanClips;
  }

  return {
    MANIFEST,
    preloadAll,
    setStyle,
    getStyle: () => style,
    isRealistic,
    has,
    loadKey,
    createInstance,
    getStaticParts,
    getHumanAnimations,
    setupBoneRig,
    applyBoneDelta,
    onModelsUpdated
  };
})();
