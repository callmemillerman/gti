// GTA HUD: Rotating Minimap Radar with GPS Route, Pausable & Expandable 10x10 Mile Map (Zoom/Pan),
// Turn-by-Turn GPS Directions, Speedometer + Speed Limit, Health/Armor/Cash/Weapon/Wanted Stars

window.GTA = window.GTA || {};

GTA.HUD = (function () {
  const M = GTA.Math;

  let els = {};
  let minimapCanvas = null;
  let minimapCtx = null;
  let fullmapCanvas = null;
  let fullmapCtx = null;
  let mapOpen = false;
  let helpOpen = false;
  let settingsOpen = false;
  let storyOpen = false;
  let shopOpen = false;
  let shopKind = 'gunshop';
  let shopPlayerRef = null;
  let onShopPurchaseCb = null;
  let mapFilter = 'all';
  let mapTerrainCanvas = null;
  let lastRenderedPOIScreen = [];
  let hoveredPOI = null;
  let onSettingsCb = null;
  let settingsInitialized = false;

  const PRESETS = {
    chromebook: { lightweight:true, adaptive:true, maxFps:60, resScale:0.7, renderDist:3, shadowRes:0, detailSq:1, fov:65, godRays:false },
    low:    { maxFps: 60,  resScale: 0.7, renderDist: 3, shadowRes: 0,    detailSq: 4,  fov: 65, godRays: false },
    medium: { maxFps: 60,  resScale: 0.9, renderDist: 4, shadowRes: 512,  detailSq: 9,  fov: 65, godRays: true },
    high:   { maxFps: 0,   resScale: 1.0, renderDist: 6, shadowRes: 1024, detailSq: 9,  fov: 65, godRays: true },
    ultra:  { maxFps: 0,   resScale: 1.3, renderDist: 7, shadowRes: 2048, detailSq: 16, fov: 68, godRays: true }
  };

  function defaults() {
    const preset=/CrOS/i.test(window.navigator?.userAgent || '') ? 'chromebook' : 'high';
    return {preset,modelStyle:'realistic',audioStyle:'realistic',...PRESETS[preset]};
  }
  function loadSettings() {
    try {
      const raw = window.localStorage && window.localStorage.getItem('gta_settings_v1');
      if (raw) return Object.assign({ preset: 'high', modelStyle: 'realistic', audioStyle: 'realistic' }, PRESETS.high, JSON.parse(raw));
    } catch (_) {}
    return defaults();
  }
  let gfxSettings = loadSettings();

  function saveSettings() {
    try {
      if (window.localStorage) window.localStorage.setItem('gta_settings_v1', JSON.stringify(gfxSettings));
    } catch (_) {}
  }

  function initMenus(onStartFree, onSettingsChange) {
    if (onSettingsChange) onSettingsCb = onSettingsChange;
    if (settingsInitialized) return;
    settingsInitialized = true;

    const elPreset = document.getElementById('set-preset');
    const elMaxFps = document.getElementById('set-maxfps');
    const elResScale = document.getElementById('set-resscale');
    const elRenderDist = document.getElementById('set-renderdist');
    const elShadows = document.getElementById('set-shadows');
    const elDetail = document.getElementById('set-detail');
    const elFov = document.getElementById('set-fov');
    const elModelStyle = document.getElementById('set-modelstyle');
    const elAudioStyle = document.getElementById('set-audiostyle');
    const adaptive = document.getElementById('set-adaptive');
    const elGodRays = document.getElementById('set-godrays');
    const valFps = document.getElementById('val-maxfps');
    const valRes = document.getElementById('val-resscale');
    const valRd = document.getElementById('val-renderdist');
    const valFov = document.getElementById('val-fov');
    const settingsModal = document.getElementById('settings-modal');
    const storyModal = document.getElementById('story-modal');
    const helpModal = document.getElementById('help-modal');

    const syncUI = () => {
      if (!elPreset) return;
      elPreset.value = gfxSettings.preset || 'custom';
      elMaxFps.value = String(gfxSettings.maxFps);
      elResScale.value = String(gfxSettings.resScale);
      elRenderDist.value = String(gfxSettings.renderDist);
      elShadows.value = String(gfxSettings.shadowRes);
      elDetail.value = String(gfxSettings.detailSq);
      elFov.value = String(gfxSettings.fov);
      if (elModelStyle) elModelStyle.value = gfxSettings.modelStyle || 'realistic';
      if (elAudioStyle) elAudioStyle.value = gfxSettings.audioStyle || 'realistic';
      adaptive.checked = !!gfxSettings.adaptive;
      elGodRays.checked = !!gfxSettings.godRays;
      if (valFps) valFps.textContent = gfxSettings.maxFps > 0 ? `${gfxSettings.maxFps} FPS` : 'Unlimited';
      if (valRes) valRes.textContent = `${Math.round(gfxSettings.resScale * 100)}%`;
      const rdLabels = { 3: 'Short (~480 m)', 4: 'Medium (~720 m)', 6: 'High (~1.1 km)', 7: 'Ultra (~1.5 km)' };
      if (valRd) valRd.textContent = rdLabels[gfxSettings.renderDist] || 'High';
      if (valFov) valFov.textContent = `${gfxSettings.fov}°`;
    };

    const emitChange = (custom = true) => {
      if (custom) gfxSettings.preset = 'custom';
      syncUI();
      saveSettings();
      if (onSettingsCb) onSettingsCb(gfxSettings);
    };

    if (elPreset) {
      elPreset.onchange = () => {
        const p = PRESETS[elPreset.value];
        if (p) {
          const ms = gfxSettings.modelStyle || 'realistic';
          const as = gfxSettings.audioStyle || 'realistic';
          gfxSettings = Object.assign({ preset: elPreset.value, modelStyle: ms, audioStyle: as }, p);
          emitChange(false);
        }
      };
      elMaxFps.onchange = () => { gfxSettings.maxFps = parseInt(elMaxFps.value, 10) || 0; emitChange(); };
      elResScale.oninput = () => { gfxSettings.resScale = parseFloat(elResScale.value) || 1.0; emitChange(); };
      elRenderDist.onchange = () => { gfxSettings.renderDist = parseInt(elRenderDist.value, 10) || 6; emitChange(); };
      elShadows.onchange = () => { gfxSettings.shadowRes = parseInt(elShadows.value, 10); emitChange(); };
      elDetail.onchange = () => { gfxSettings.detailSq = parseInt(elDetail.value, 10) || 9; emitChange(); };
      elFov.oninput = () => { gfxSettings.fov = parseInt(elFov.value, 10) || 65; emitChange(); };
      if (elModelStyle) elModelStyle.onchange = () => { gfxSettings.modelStyle = elModelStyle.value || 'realistic'; emitChange(false); };
      if (elAudioStyle) elAudioStyle.onchange = () => { gfxSettings.audioStyle = elAudioStyle.value || 'realistic'; emitChange(false); };
      adaptive.onchange = () => { gfxSettings.adaptive = adaptive.checked; emitChange(false); };
      elGodRays.onchange = () => { gfxSettings.godRays = !!elGodRays.checked; emitChange(); };

      const btnReset = document.getElementById('settings-reset');
      const btnClose = document.getElementById('settings-close');
      if (btnReset) btnReset.onclick = () => { gfxSettings = defaults(); emitChange(false); };
      if (btnClose) btnClose.onclick = () => { toggleSettings(); };
    }

    syncUI();

    const startBtn = document.getElementById('start-btn');
    const storyBtn = document.getElementById('story-btn');
    const menuSettingsBtn = document.getElementById('menu-settings-btn');
    const menuControlsBtn = document.getElementById('menu-controls-btn');
    const storyBackBtn = document.getElementById('story-back-btn');
    const storyImportInput = document.getElementById('story-import-input');
    const menuCoopBtn = document.getElementById('menu-coop-btn');
    const coopDrawer = document.getElementById('coop-menu-drawer');
    const menuDescEl = document.getElementById('vi-menu-desc');
    const navItems = Array.from(document.querySelectorAll('.vi-nav-item'));

    const setActiveNav = (idx) => {
      navItems.forEach((btn, i) => btn.classList.toggle('active', i === idx));
      if (menuDescEl && navItems[idx]) {
        menuDescEl.textContent = navItems[idx].dataset.desc || '';
      }
    };
    navItems.forEach((btn, idx) => {
      btn.addEventListener('mouseenter', () => setActiveNav(idx));
      btn.addEventListener('focus', () => setActiveNav(idx));
    });
    if (menuCoopBtn && coopDrawer) {
      menuCoopBtn.onclick = () => {
        coopDrawer.classList.toggle('open');
      };
    }
    window.addEventListener('keydown', (e) => {
      const titleEl = document.getElementById('title-screen');
      if (!titleEl || titleEl.style.display === 'none' || storyOpen || settingsOpen || helpOpen) return;
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return;
      if (!navItems.length) return;
      const curIdx = Math.max(0, navItems.findIndex(b => b.classList.contains('active')));
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveNav((curIdx + 1) % navItems.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveNav((curIdx - 1 + navItems.length) % navItems.length);
      } else if (e.key === 'Enter' && document.activeElement !== navItems[curIdx]) {
        e.preventDefault();
        navItems[curIdx].click();
      }
    });

    if (startBtn && onStartFree) startBtn.onclick = onStartFree;
    if (storyImportInput && onStartFree) {
      storyImportInput.onchange = (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const data = JSON.parse(reader.result);
            if (storyModal) storyModal.classList.remove('open');
            storyOpen = false;
            onStartFree();
            if (GTA.Story) {
              setTimeout(() => GTA.Story.loadChapterData(data), 250);
            }
          } catch (_) {
            showToast('INVALID STORY JSON FILE', 2.8);
          }
        };
        reader.readAsText(file);
      };
    }
    if (storyBtn && storyModal) storyBtn.onclick = () => { storyOpen = true; storyModal.classList.add('open'); };
    if (storyBackBtn && storyModal) storyBackBtn.onclick = () => { storyOpen = false; storyModal.classList.remove('open'); };
    if (menuSettingsBtn) menuSettingsBtn.onclick = () => { toggleSettings(); };
    if (menuControlsBtn && helpModal) menuControlsBtn.onclick = () => { helpOpen = !helpOpen; helpModal.classList.toggle('open', helpOpen); };

    // CO-OP Lobby UI (Title Screen + Pause Menu)
    const elCoopName = document.getElementById('coop-name-input');
    const elCoopCode = document.getElementById('coop-code-input');
    const btnCoopHost = document.getElementById('coop-host-btn');
    const btnCoopJoin = document.getElementById('coop-join-btn');
    const elMenuStatus = document.getElementById('coop-menu-status');

    const elPauseBadge = document.getElementById('coop-pause-badge');
    const elPauseName = document.getElementById('coop-pause-name');
    const btnPauseName = document.getElementById('coop-pause-name-btn');
    const elPauseCodeRow = document.getElementById('coop-pause-code-row');
    const elPauseCode = document.getElementById('coop-pause-code');
    const btnCopyCode = document.getElementById('coop-copy-btn');
    const btnPauseLeave = document.getElementById('coop-pause-leave');
    const elPauseConnect = document.getElementById('coop-pause-connect');
    const btnPauseHost = document.getElementById('coop-pause-host');
    const elPauseJoinCode = document.getElementById('coop-pause-join-input');
    const btnPauseJoin = document.getElementById('coop-pause-join');
    const elPauseStatus = document.getElementById('coop-pause-status');
    const elPlayerCount = document.getElementById('coop-player-count');
    const elPlayerList = document.getElementById('coop-player-list');

    const renderCoopUI = () => {
      if (!GTA.Coop) return;
      const st = GTA.Coop.getStatus();
      const roster = GTA.Coop.getRoster();

      if (elCoopName && document.activeElement !== elCoopName) elCoopName.value = st.name;
      if (elPauseName && document.activeElement !== elPauseName) elPauseName.value = st.name;
      if (btnCoopHost) btnCoopHost.disabled = st.connecting;
      if (btnCoopJoin) btnCoopJoin.disabled = st.connecting;
      if (btnPauseHost) btnPauseHost.disabled = st.connecting;
      if (btnPauseJoin) btnPauseJoin.disabled = st.connecting;

      const statusMsg = st.connecting ? st.phase
        : (st.error ? st.error
        : (st.mode === 'hosting' ? `Hosting ${st.code} · ${st.playerCount} in game · ${st.relayAvailable?'Relay available':'Direct only'}`
        : (st.mode === 'joined' ? `Connected to ${st.code} (${st.playerCount} in game)` : '')));

      for (const sEl of [elMenuStatus, elPauseStatus]) {
        if (!sEl) continue;
        sEl.textContent = statusMsg;
        sEl.classList.toggle('err', !!st.error);
      }

      if (elPauseBadge) {
        elPauseBadge.textContent = st.mode === 'hosting' ? 'HOST' : (st.mode === 'joined' ? 'CO-OP' : 'SOLO');
        elPauseBadge.classList.toggle('live', st.mode !== 'solo');
      }
      if (elPauseCodeRow) elPauseCodeRow.style.display = st.mode === 'solo' ? 'none' : 'flex';
      if (elPauseCode) elPauseCode.textContent = st.code || '------';
      if (elPauseConnect) elPauseConnect.style.display = st.mode === 'solo' ? 'flex' : 'none';
      if (elPlayerCount) elPlayerCount.textContent = String(roster.length);

      if (elPlayerList) {
        elPlayerList.innerHTML = '';
        for (const p of roster) {
          const row = document.createElement('div');
          row.className = 'coop-player-row';
          const badgeCls = p.isHost ? 'coop-player-role host' : 'coop-player-role';
          const badgeTxt = p.isHost ? 'HOST' : (p.isSelf ? 'YOU' : 'CO-OP');
          const tagSelf = p.isSelf && p.isHost ? ' (YOU)' : '';

          const top = document.createElement('div');
          top.className = 'coop-player-top';
          const nm = document.createElement('span');
          nm.textContent = (p.number?'#'+p.number+' ':'') + p.name + tagSelf;
          const badge = document.createElement('span');
          badge.className = badgeCls;
          badge.textContent = badgeTxt;
          top.append(nm, badge);

          const sub = document.createElement('div');
          sub.className = 'coop-player-sub';
          sub.textContent = `HP ${p.hp}/${p.maxHp} • ${p.district}`;

          row.append(top, sub);
          elPlayerList.appendChild(row);
        }
      }
    };

    if (GTA.Coop) {
      GTA.Coop.onUpdate(renderCoopUI);
      renderCoopUI();

      if (btnCoopHost) {
        btnCoopHost.onclick = () => {
          GTA.Coop.hostLobby(elCoopName ? elCoopName.value : undefined).then(({ code }) => {
            if (onStartFree) onStartFree();
            showToast(`CO-OP LOBBY CREATED — CODE: ${code}`, 5.5);
          }).catch(() => {});
        };
      }
      if (btnCoopJoin) {
        btnCoopJoin.onclick = () => {
          const c = elCoopCode ? elCoopCode.value : '';
          GTA.Coop.joinLobby(c, elCoopName ? elCoopName.value : undefined).then(({ code }) => {
            if (onStartFree) onStartFree();
            showToast(`JOINED CO-OP LOBBY: ${code}`, 4.0);
          }).catch(() => {});
        };
      }
      if (btnPauseName) {
        btnPauseName.onclick = () => {
          const nm = GTA.Coop.setDisplayName(elPauseName ? elPauseName.value : '');
          showToast(`DISPLAY NAME: ${nm}`, 2.0);
        };
      }
      if (btnCopyCode) {
        btnCopyCode.onclick = () => {
          const code = GTA.Coop.getStatus().code;
          if (code && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(code).catch(() => {});
          }
          if (code) showToast(`LOBBY CODE COPIED: ${code}`, 2.2);
        };
      }
      if (btnPauseLeave) btnPauseLeave.onclick = () => GTA.Coop.leaveLobby();
      if (btnPauseHost) {
        btnPauseHost.onclick = () => {
          GTA.Coop.hostLobby(elPauseName ? elPauseName.value : undefined).then(({ code }) => {
            showToast(`CO-OP LOBBY CODE: ${code}`, 5.0);
          }).catch(() => {});
        };
      }
      if (btnPauseJoin) {
        btnPauseJoin.onclick = () => {
          const c = elPauseJoinCode ? elPauseJoinCode.value : '';
          GTA.Coop.joinLobby(c, elPauseName ? elPauseName.value : undefined).then(({ code }) => {
            showToast(`JOINED CO-OP LOBBY: ${code}`, 3.5);
          }).catch(() => {});
        };
      }
    }
    hudRefreshCoop = renderCoopUI;
  }
  let hudRefreshCoop = null;
  let waypoint = null; // { x, z }
  let routePoints = []; // [{ x, z }, ...]
  let toastTimer = 0;
  let dialogueTimer = 0;
  let minimapAccum = 0;
  let onWaypointCb = null;
  const domCache = {};

  function setText(key, el, val) {
    if (!el || domCache[key] === val) return;
    domCache[key] = val;
    el.textContent = val;
  }
  function setWidth(key, el, pct) {
    if (!el || domCache[key] === pct) return;
    domCache[key] = pct;
    el.style.width = pct + '%';
  }

  // Expanded map zoom & pan state
  let mapZoom = 1.0;
  let mapCenterX = 0;
  let mapCenterZ = 0;
  let isPanning = false;
  let panMoved = false;
  let panStartX = 0;
  let panStartY = 0;
  let panOriginX = 0;
  let panOriginZ = 0;

  let lastPlayerState = { x: -2900, z: -400, yaw: 0 };

  function snapToNearestCityRoad(x, z) {
    const BS = GTA.World.BLOCK_SIZE;
    const rx = M.clamp(Math.round(x / BS) * BS, -7520, -160);
    const rz = M.clamp(Math.round(z / BS) * BS, -7520, 7520);
    return { x: rx, z: rz };
  }

  function computeGpsRoute(px, pz, wx, wz) {
    const pts = [{ x: px, z: pz }];
    const startInCity = px < -80;
    const endInCity = wx < -80;

    if (startInCity && endInCity) {
      const s = snapToNearestCityRoad(px, pz);
      const e = snapToNearestCityRoad(wx, wz);
      pts.push(s);
      if (Math.abs(s.x - e.x) > 10 && Math.abs(s.z - e.z) > 10) {
        // L-shaped city avenue turn
        pts.push({ x: e.x, z: s.z });
      }
      pts.push(e);
      pts.push({ x: wx, z: wz });
    } else if (startInCity && !endInCity) {
      const s = snapToNearestCityRoad(px, pz);
      pts.push(s);
      // Pick closest city-to-mountain highway bridge (North z=-2400 or South z=+2400)
      const bridgeZ = Math.abs(wz + 2400) < Math.abs(wz - 2400) ? -2400 : 2400;
      pts.push({ x: s.x, z: bridgeZ });
      pts.push({ x: 0, z: bridgeZ });
      // Follow highway points toward destination
      const hw = GTA.World.HIGHWAY_POINTS;
      const forward = bridgeZ < 0;
      let bestIdx = forward ? 0 : hw.length - 1;
      let bestDist = Infinity;
      for (let i = 0; i < hw.length; i++) {
        const d = M.dist2D(hw[i].x, hw[i].z, wx, wz);
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      }
      if (forward) {
        for (let i = 1; i <= bestIdx; i++) pts.push({ x: hw[i].x, z: hw[i].z });
      } else {
        for (let i = hw.length - 2; i >= bestIdx; i--) pts.push({ x: hw[i].x, z: hw[i].z });
      }
      pts.push({ x: wx, z: wz });
    } else if (!startInCity && endInCity) {
      const hw = GTA.World.HIGHWAY_POINTS;
      let startIdx = 0, bestD = Infinity;
      for (let i = 0; i < hw.length; i++) {
        const d = M.dist2D(hw[i].x, hw[i].z, px, pz);
        if (d < bestD) { bestD = d; startIdx = i; }
      }
      const goNorth = Math.abs(wz + 2400) < Math.abs(wz - 2400);
      if (goNorth) {
        for (let i = startIdx; i >= 0; i--) pts.push({ x: hw[i].x, z: hw[i].z });
      } else {
        for (let i = startIdx; i < hw.length; i++) pts.push({ x: hw[i].x, z: hw[i].z });
      }
      const e = snapToNearestCityRoad(wx, wz);
      pts.push({ x: e.x, z: goNorth ? -2400 : 2400 });
      pts.push(e);
      pts.push({ x: wx, z: wz });
    } else {
      // Both in East Mountains/Military: follow highway segment closest to start & end
      const hw = GTA.World.HIGHWAY_POINTS;
      let sIdx = 0, eIdx = 0, sBest = Infinity, eBest = Infinity;
      for (let i = 0; i < hw.length; i++) {
        const ds = M.dist2D(hw[i].x, hw[i].z, px, pz);
        const de = M.dist2D(hw[i].x, hw[i].z, wx, wz);
        if (ds < sBest) { sBest = ds; sIdx = i; }
        if (de < eBest) { eBest = de; eIdx = i; }
      }
      if (sBest + eBest < M.dist2D(px, pz, wx, wz) * 1.15) {
        const step = sIdx <= eIdx ? 1 : -1;
        for (let i = sIdx; i !== eIdx + step; i += step) {
          pts.push({ x: hw[i].x, z: hw[i].z });
        }
      }
      pts.push({ x: wx, z: wz });
    }

    // Deduplicate very close consecutive points
    const clean = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      if (M.dist2D(clean[clean.length - 1].x, clean[clean.length - 1].z, pts[i].x, pts[i].z) > 12) {
        clean.push(pts[i]);
      }
    }
    return clean;
  }

  function getCardinal(dx, dz) {
    const a = Math.atan2(dx, -dz); // 0=North(-Z), PI/2=East(+X)
    const deg = ((a * 180 / Math.PI) + 360) % 360;
    const dirs = ['NORTH', 'NE', 'EAST', 'SE', 'SOUTH', 'SW', 'WEST', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
  }

  function getGpsInstruction(player) {
    if (!waypoint || routePoints.length < 2) return null;

    // Trim waypoints already reached
    while (routePoints.length > 2 && M.dist2D(player.x, player.z, routePoints[1].x, routePoints[1].z) < 24) {
      routePoints.splice(1, 1);
    }
    routePoints[0] = { x: player.x, z: player.z };

    const totalDist = M.dist2D(player.x, player.z, waypoint.x, waypoint.z);
    if (totalDist < 22) {
      waypoint = null;
      routePoints = [];
      if (onWaypointCb) onWaypointCb(null);
      showToast('ARRIVED AT GPS DESTINATION!', 3.2);
      return null;
    }

    const nextPt = routePoints[1];
    const segDx = nextPt.x - player.x;
    const segDz = nextPt.z - player.z;
    const segDist = Math.hypot(segDx, segDz);
    const totalMi = (totalDist / 1609.34).toFixed(2);
    const dirName = getCardinal(segDx, segDz);

    // Check upcoming turn angle at routePoints[1] -> routePoints[2]
    let arrow = '↑';
    let text = `HEAD ${dirName}`;
    if (routePoints.length >= 3 && segDist < 260) {
      const turnPt = routePoints[2];
      const v1x = segDx / Math.max(1, segDist);
      const v1z = segDz / Math.max(1, segDist);
      const v2x = turnPt.x - nextPt.x;
      const v2z = turnPt.z - nextPt.z;
      const v2Len = Math.max(1, Math.hypot(v2x, v2z));
      const cross = v1x * (v2z / v2Len) - v1z * (v2x / v2Len);
      const dot = v1x * (v2x / v2Len) + v1z * (v2z / v2Len);
      if (dot < 0.65) {
        const distLabel = segDist < 1000 ? `${Math.round(segDist)}m` : `${(segDist / 1609.34).toFixed(2)} mi`;
        if (cross > 0.25) {
          arrow = '→';
          text = `TURN RIGHT IN ${distLabel}`;
        } else if (cross < -0.25) {
          arrow = '←';
          text = `TURN LEFT IN ${distLabel}`;
        }
      }
    }

    return {
      arrow,
      text: `${text}  •  ${totalMi} MI`
    };
  }

  function init(onWaypointChange) {
    onWaypointCb = onWaypointChange;
    els = {
      hpFill: document.getElementById('hp-fill'),
      armorFill: document.getElementById('armor-fill'),
      staminaFill: document.getElementById('stamina-fill'),
      cash: document.getElementById('hud-cash'),
      weaponName: document.getElementById('hud-weapon-name'),
      weaponAmmo: document.getElementById('hud-weapon-ammo'),
      snacks: document.getElementById('hud-snacks'),
      stars: document.getElementById('hud-stars'),
      district: document.getElementById('hud-district'),
      coords: document.getElementById('hud-coords'),
      time: document.getElementById('hud-time'),
      speedBox: document.getElementById('hud-speed-box'),
      speedVal: document.getElementById('hud-speed-val'),
      speedLimit: document.getElementById('hud-speed-limit'),
      altVal: document.getElementById('hud-alt-val'),
      vehName: document.getElementById('hud-veh-name'),
      radioName: document.getElementById('hud-radio-name'),
      gpsBanner: document.getElementById('hud-gps-nav'),
      gpsArrow: document.getElementById('gps-arrow'),
      gpsText: document.getElementById('gps-text'),
      prompt: document.getElementById('hud-prompt'),
      toast: document.getElementById('hud-toast'),
      dialogue: document.getElementById('hud-dialogue'),
      utSpeaker: document.getElementById('ut-speaker'),
      utText: document.getElementById('ut-text'),
      utPortrait: document.getElementById('ut-portrait'),
      crosshair: document.getElementById('crosshair'),
      wasted: document.getElementById('wasted-screen'),
      mapModal: document.getElementById('map-modal'),
      helpModal: document.getElementById('help-modal'),
      minimapFrame: document.getElementById('minimap-frame')
    };

    minimapCanvas = document.getElementById('minimap');
    minimapCtx = minimapCanvas.getContext('2d');

    fullmapCanvas = document.getElementById('fullmap');
    fullmapCtx = fullmapCanvas.getContext('2d');

    // Click minimap to pause & expand map
    if (els.minimapFrame) {
      els.minimapFrame.addEventListener('click', () => {
        toggleMap(lastPlayerState);
      });
    }

    // Map Zoom & Pan & Click-to-Set-Waypoint
    fullmapCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      mapZoom = M.clamp(mapZoom * factor, 1.0, 10.0);
      if (mapZoom === 1.0) { mapCenterX = 0; mapCenterZ = 0; }
      drawFullMap(lastPlayerState);
    });

    fullmapCanvas.addEventListener('mousedown', (e) => {
      isPanning = true;
      panMoved = false;
      panStartX = e.clientX;
      panStartY = e.clientY;
      panOriginX = mapCenterX;
      panOriginZ = mapCenterZ;
    });

    const mapTooltip = document.getElementById('map-tooltip');
    fullmapCanvas.addEventListener('mousemove', (e) => {
      if (isPanning || !mapOpen) {
        if (mapTooltip) mapTooltip.style.display = 'none';
        return;
      }
      const rect = fullmapCanvas.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / rect.width) * fullmapCanvas.width;
      const sy = ((e.clientY - rect.top) / rect.height) * fullmapCanvas.height;
      let hit = null;
      let bestD = 14;
      for (const sp of lastRenderedPOIScreen) {
        const d = Math.hypot(sx - sp.sx, sy - sp.sy);
        if (d < bestD) { bestD = d; hit = sp; }
      }
      if (hit !== hoveredPOI) {
        hoveredPOI = hit;
        drawFullMap(lastPlayerState);
      }
      if (mapTooltip) {
        if (hit) {
          const tag = hit.collapsed ? ' [DESTROYED]' : (hit.robbed ? ' [ROBBED]' : '');
          mapTooltip.textContent = `${hit.label}${tag} • ${hit.district} (Click to set GPS)`;
          mapTooltip.style.display = 'block';
          mapTooltip.style.left = Math.min(rect.width - 210, Math.max(8, e.clientX - rect.left + 12)) + 'px';
          mapTooltip.style.top = Math.max(8, e.clientY - rect.top - 28) + 'px';
          fullmapCanvas.style.cursor = 'pointer';
        } else {
          mapTooltip.style.display = 'none';
          fullmapCanvas.style.cursor = 'crosshair';
        }
      }
    });

    fullmapCanvas.addEventListener('mouseleave', () => {
      if (mapTooltip) mapTooltip.style.display = 'none';
      if (hoveredPOI) { hoveredPOI = null; if (mapOpen) drawFullMap(lastPlayerState); }
    });

    window.addEventListener('mousemove', (e) => {
      if (!isPanning || !mapOpen) return;
      const dx = e.clientX - panStartX;
      const dy = e.clientY - panStartY;
      if (Math.hypot(dx, dy) > 5) panMoved = true;
      const rect = fullmapCanvas.getBoundingClientRect();
      const span = (GTA.World.ISLAND_HALF * 2) / mapZoom;
      mapCenterX = M.clamp(panOriginX - (dx / rect.width) * span, -GTA.World.ISLAND_HALF, GTA.World.ISLAND_HALF);
      mapCenterZ = M.clamp(panOriginZ - (dy / rect.height) * span, -GTA.World.ISLAND_HALF, GTA.World.ISLAND_HALF);
      drawFullMap(lastPlayerState);
    });

    window.addEventListener('mouseup', (e) => {
      if (!isPanning) return;
      isPanning = false;
      if (!panMoved && mapOpen && e.target === fullmapCanvas) {
        const rect = fullmapCanvas.getBoundingClientRect();
        const sx = ((e.clientX - rect.left) / rect.width) * fullmapCanvas.width;
        const sy = ((e.clientY - rect.top) / rect.height) * fullmapCanvas.height;
        let hit = null;
        let bestD = 15;
        for (const sp of lastRenderedPOIScreen) {
          const d = Math.hypot(sx - sp.sx, sy - sp.sy);
          if (d < bestD) { bestD = d; hit = sp; }
        }
        if (hit) {
          setWaypoint(hit.x, hit.z, lastPlayerState, hit.label);
        } else {
          const nx = (e.clientX - rect.left) / rect.width;
          const ny = (e.clientY - rect.top) / rect.height;
          const span = (GTA.World.ISLAND_HALF * 2) / mapZoom;
          const wx = M.clamp(mapCenterX + (nx - 0.5) * span, -GTA.World.ISLAND_HALF, GTA.World.ISLAND_HALF);
          const wz = M.clamp(mapCenterZ + (ny - 0.5) * span, -GTA.World.ISLAND_HALF, GTA.World.ISLAND_HALF);
          setWaypoint(wx, wz, lastPlayerState);
        }
        drawFullMap(lastPlayerState);
      }
    });

    // Map filter buttons
    const filterBtns = document.querySelectorAll('.map-filter-btn');
    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        mapFilter = btn.dataset.filter || 'all';
        filterBtns.forEach(b => b.classList.toggle('active', b === btn));
        drawFullMap(lastPlayerState);
      });
    });

    // Shop close button
    const btnShopClose = document.getElementById('shop-close');
    if (btnShopClose) btnShopClose.onclick = () => { closeShop(); };

    // Map toolbar buttons
    const btnZoomIn = document.getElementById('map-zoom-in');
    const btnZoomOut = document.getElementById('map-zoom-out');
    const btnCenter = document.getElementById('map-center-me');
    const btnClear = document.getElementById('map-clear-wp');
    const btnFullscreen = document.getElementById('map-fullscreen');
    const btnSettings = document.getElementById('map-settings');
    const btnResume = document.getElementById('map-resume');
    if (btnZoomIn) btnZoomIn.onclick = () => { mapZoom = M.clamp(mapZoom * 1.4, 1, 10); drawFullMap(lastPlayerState); };
    if (btnZoomOut) btnZoomOut.onclick = () => { mapZoom = M.clamp(mapZoom / 1.4, 1, 10); if (mapZoom === 1) { mapCenterX = 0; mapCenterZ = 0; } drawFullMap(lastPlayerState); };
    if (btnCenter) btnCenter.onclick = () => { mapCenterX = lastPlayerState.x; mapCenterZ = lastPlayerState.z; mapZoom = Math.max(mapZoom, 3.5); drawFullMap(lastPlayerState); };
    if (btnClear) btnClear.onclick = () => { clearWaypoint(); drawFullMap(lastPlayerState); };
    if (btnFullscreen) {
      const updateFsLabel = () => {
        btnFullscreen.textContent = document.fullscreenElement ? '⛶ Exit Fullscreen' : '⛶ Fullscreen';
      };
      btnFullscreen.onclick = () => {
        if (!document.fullscreenElement) {
          const el = document.documentElement;
          if (el && el.requestFullscreen) el.requestFullscreen().catch(() => {});
        } else if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      };
      document.addEventListener('fullscreenchange', updateFsLabel);
      updateFsLabel();
    }
    if (btnSettings) btnSettings.onclick = () => { toggleSettings(); };
    if (btnResume) btnResume.onclick = () => { toggleMap(lastPlayerState); };
  }

  function setWaypoint(wx, wz, player, label = null) {
    waypoint = { x: wx, z: wz };
    routePoints = computeGpsRoute(player.x, player.z, wx, wz);
    if (onWaypointCb) onWaypointCb(waypoint);
    const prefix = label ? `GPS SET: ${label.toUpperCase()}` : 'GPS ROUTE CALCULATED';
    showToast(`${prefix} (${(wx / 1609.34).toFixed(1)} mi, ${(wz / 1609.34).toFixed(1)} mi)`);
  }

  function clearWaypoint() {
    waypoint = null;
    routePoints = [];
    if (onWaypointCb) onWaypointCb(null);
  }

  function showToast(msg, dur = 3.2) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.add('visible');
    toastTimer = dur;
  }

  const dlgState = {
    active: false,
    fullText: '',
    shownChars: 0,
    charTimer: 0,
    holdTimer: 0,
    voice: 'civ',
    speaker: 'CITIZEN',
    seed: 0,
    mouthOpen: false,
    blipCount: 0
  };

  function inferVoiceFromSpeaker(name) {
    const s = String(name || '');
    if (/swat/i.test(s)) return 'swat';
    if (/radio|dispatch/i.test(s)) return 'radio';
    if (/officer|booking|lspd|cop|police/i.test(s)) return 'cop';
    if (/soldier|military/i.test(s)) return 'military';
    if (/teller/i.test(s)) return 'teller';
    if (/clerk/i.test(s)) return 'clerk';
    return 'civ';
  }

  function parseDialogueInput(msg, opts) {
    let speaker = (opts && opts.speaker) || '';
    let voice = (opts && opts.voice) || '';
    let seed = (opts && typeof opts.seed === 'number') ? opts.seed : 0;
    let text = '';

    if (msg && typeof msg === 'object') {
      text = String(msg.text || '');
      speaker = msg.speaker || speaker;
      voice = msg.voice || voice;
      if (typeof msg.seed === 'number') seed = msg.seed;
    } else {
      text = String(msg || '');
    }

    const prefixMatch = !speaker && text.match(/^([A-Za-z0-9/ .-]{2,26}):\s*(.+)$/);
    if (prefixMatch) {
      speaker = prefixMatch[1].trim();
      text = prefixMatch[2].trim();
    }
    text = text.replace(/^"(.*)"$/, '$1').trim();

    if (!voice) voice = speaker ? inferVoiceFromSpeaker(speaker) : 'civ';
    if (!speaker) {
      const defaults = {
        swat: 'SWAT COMMANDER',
        radio: 'LSPD DISPATCH',
        cop: 'LSPD OFFICER',
        military: 'SOLDIER',
        teller: 'BANK TELLER',
        clerk: '24/7 CLERK',
        civ_f: 'CITIZEN',
        civ: 'CITIZEN'
      };
      speaker = defaults[voice] || 'CITIZEN';
    }
    if (!seed) {
      for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) & 0xffff;
    }
    return { speaker: speaker.toUpperCase(), voice, text, seed };
  }

  function drawSpeakerPortrait(voice, mouthOpen, seed) {
    const canvas = els.utPortrait;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const px = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x * 4, y * 4, w * 4, h * 4);
    };

    // Subtle retro backdrop
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, 64, 64);

    if (voice === 'radio') {
      // Police handheld radio / dispatch terminal
      px(3, 1, 1, 4, '#64748b'); // antenna
      px(3, 0, 1, 1, mouthOpen ? '#38bdf8' : '#94a3b8');
      px(4, 4, 8, 11, '#1e293b'); // body
      px(5, 5, 6, 3, '#0f172a'); // LCD
      px(5, 5, 6, 1, mouthOpen ? '#22d3ee' : '#0ea5e9');
      px(6, 6, 2, 1, mouthOpen ? '#ef4444' : '#334155'); // TX LED
      // Speaker grille
      for (let r = 9; r <= 12; r += 2) {
        px(5, r, 6, 1, '#475569');
      }
      if (mouthOpen) {
        px(13, 3, 1, 3, '#38bdf8');
        px(14, 2, 1, 5, '#7dd3fc');
      }
      return;
    }

    const skinTones = ['#f3c6a5', '#e0a984', '#c6865c', '#8d5524'];
    const hairTones = ['#1e1b18', '#4a3222', '#8c5a2b', '#d9a441', '#52525b'];
    const shirtTones = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#d97706', '#0d9488'];
    const skin = skinTones[seed % skinTones.length];
    const hair = hairTones[(seed >> 2) % hairTones.length];
    const shirt = shirtTones[(seed >> 4) % shirtTones.length];

    if (voice === 'swat') {
      px(2, 12, 12, 4, '#111827'); // tactical armor
      px(4, 12, 8, 2, '#1f2937');
      px(4, 3, 8, 9, '#1f2937'); // balaclava
      px(3, 2, 10, 4, '#0f172a'); // helmet
      px(4, 5, 8, 2, '#38bdf8'); // tactical visor
      px(5, 5, 3, 1, '#bae6fd'); // visor gleam
      px(6, 9, 4, 2, '#0b0f17'); // mic mask
      px(9, 10, 2, 1, mouthOpen ? '#22c55e' : '#334155'); // comms mic LED
      return;
    }

    if (voice === 'cop') {
      px(2, 12, 12, 4, '#1e3a5f'); // LSPD uniform
      px(5, 13, 2, 2, '#facc15'); // badge
      px(4, 4, 8, 8, skin); // head
      px(3, 2, 10, 3, '#172554'); // police cap
      px(2, 4, 12, 1, '#0f172a'); // cap brim
      px(7, 2, 2, 2, '#facc15'); // cap shield
      px(5, 6, 2, 2, '#0f172a'); // shades L
      px(9, 6, 2, 2, '#0f172a'); // shades R
      px(7, 6, 2, 1, '#0f172a');
      if (mouthOpen) px(6, 9, 4, 2, '#450a0a');
      else px(6, 10, 4, 1, '#7c2d12');
      return;
    }

    if (voice === 'military') {
      px(2, 12, 12, 4, '#3f4f32'); // camo jacket
      px(4, 4, 8, 8, skin);
      px(3, 2, 10, 4, '#365314'); // helmet
      px(5, 3, 2, 1, '#4d7c0f');
      px(9, 2, 2, 1, '#1a2e05');
      px(5, 6, 2, 2, '#0f172a');
      px(9, 6, 2, 2, '#0f172a');
      px(4, 5, 3, 1, '#1f2937');
      px(9, 5, 3, 1, '#1f2937');
      if (mouthOpen) px(6, 9, 4, 2, '#450a0a');
      else px(6, 10, 4, 1, '#7c2d12');
      return;
    }

    if (voice === 'teller') {
      px(2, 12, 12, 4, '#1e293b'); // suit
      px(6, 12, 4, 4, '#f8fafc'); // white shirt
      px(7, 12, 2, 4, '#dc2626'); // red tie
      px(4, 4, 8, 8, skin);
      px(4, 2, 8, 3, '#334155'); // neat hair
      px(4, 6, 3, 2, '#94a3b8'); // glasses frame
      px(9, 6, 3, 2, '#94a3b8');
      px(5, 6, 1, 2, '#0f172a');
      px(10, 6, 1, 2, '#0f172a');
      if (mouthOpen) px(6, 9, 4, 2, '#450a0a');
      else px(6, 10, 4, 1, '#7c2d12');
      return;
    }

    if (voice === 'clerk') {
      px(2, 12, 12, 4, '#16a34a'); // 24/7 apron
      px(6, 12, 4, 2, '#f8fafc');
      px(4, 4, 8, 8, skin);
      px(3, 2, 10, 3, '#dc2626'); // store cap
      px(2, 4, 12, 1, '#991b1b'); // brim
      px(5, 6, 2, 2, '#0f172a');
      px(9, 6, 2, 2, '#0f172a');
      if (mouthOpen) px(6, 9, 4, 2, '#450a0a');
      else px(6, 10, 4, 1, '#7c2d12');
      return;
    }

    // Civilian (male / female)
    px(2, 12, 12, 4, shirt);
    px(4, 4, 8, 8, skin);
    px(4, 2, 8, 3, hair);
    if (voice === 'civ_f') {
      px(3, 4, 1, 6, hair);
      px(12, 4, 1, 6, hair);
    }
    px(5, 6, 2, 2, '#0f172a');
    px(9, 6, 2, 2, '#0f172a');
    if (mouthOpen) {
      px(6, 9, 4, 2, '#450a0a');
      px(7, 9, 2, 1, '#f8fafc');
    } else {
      px(6, 10, 4, 1, '#7c2d12');
    }
  }

  function showDialogue(msg, dur = 3.6, opts = null) {
    if (!els.dialogue) return;
    const parsed = parseDialogueInput(msg, opts);
    dlgState.active = true;
    dlgState.fullText = parsed.text;
    dlgState.shownChars = 0;
    dlgState.charTimer = 0;
    dlgState.holdTimer = Math.max(1.8, dur * 0.65);
    dlgState.voice = parsed.voice;
    dlgState.speaker = parsed.speaker;
    dlgState.seed = parsed.seed;
    dlgState.mouthOpen = false;
    dlgState.blipCount = 0;

    if (els.utSpeaker) els.utSpeaker.textContent = `* ${parsed.speaker}`;
    if (els.utText) els.utText.textContent = '* ';
    drawSpeakerPortrait(dlgState.voice, false, dlgState.seed);

    els.dialogue.classList.add('visible', 'ut-speaking');
    dialogueTimer = Math.max(dur, parsed.text.length * 0.032 + 1.8);
  }

  const SHOP_CATALOG = [
    // Weapons
    { id: 'wep_bat', cat: 'gunshop', kind: 'weapon', wepId: 'bat', name: 'Baseball Bat', desc: 'Heavy hardwood melee bat (36 DMG)', price: 120 },
    { id: 'wep_pistol', cat: 'both', kind: 'weapon', wepId: 'pistol', ammoAmt: 36, name: '9mm Pistol (+36 rds)', desc: 'Reliable sidearm with 36 rounds', price: 250 },
    { id: 'wep_smg', cat: 'gunshop', kind: 'weapon', wepId: 'smg', ammoAmt: 90, name: 'Micro SMG (+90 rds)', desc: 'Rapid-fire automatic submachine gun', price: 850 },
    { id: 'wep_rifle', cat: 'gunshop', kind: 'weapon', wepId: 'rifle', ammoAmt: 60, name: 'Carbine Rifle (+60 rds)', desc: 'High-velocity accurate tactical rifle', price: 1650 },
    { id: 'wep_rpg', cat: 'gunshop', kind: 'weapon', wepId: 'rpg', ammoAmt: 3, name: 'RPG-7 Launcher (+3 rkts)', desc: 'Anti-vehicle & building demolition rocket launcher', price: 3800 },
    // Ammo
    { id: 'ammo_pistol', cat: 'both', kind: 'ammo', wepId: 'pistol', amt: 45, name: '9mm Pistol Ammo (x45)', desc: '45 rounds for 9mm Pistol', price: 75 },
    { id: 'ammo_smg', cat: 'gunshop', kind: 'ammo', wepId: 'smg', amt: 90, name: 'SMG Ammo Pack (x90)', desc: '90 rounds for Micro SMG', price: 140 },
    { id: 'ammo_rifle', cat: 'gunshop', kind: 'ammo', wepId: 'rifle', amt: 60, name: 'Rifle Ammo Pack (x60)', desc: '60 rounds for Carbine Rifle', price: 200 },
    { id: 'ammo_rpg', cat: 'gunshop', kind: 'ammo', wepId: 'rpg', amt: 3, name: 'RPG Rockets (x3)', desc: '3 high-explosive warheads', price: 600 },
    // Snacks, Stamina & Survival Gear
    { id: 'snack_bar', cat: 'both', kind: 'snack', amt: 1, name: 'EgoChaser Snack Bar', desc: 'Carryable snack — press [G] anytime (+45 HP, +60 Stamina)', price: 25 },
    { id: 'snack_pack', cat: 'both', kind: 'snack', amt: 5, name: 'Snack 5-Pack', desc: 'Stock up 5 snacks for combat & sprints ([G] to eat)', price: 110 },
    { id: 'sprunk', cat: 'both', kind: 'energy', dur: 35, name: 'Sprunk Energy Drink', desc: 'Instant full Stamina + 35s Unlimited Sprint (+15% speed!)', price: 60 },
    { id: 'stamina_up', cat: 'both', kind: 'stamina_max', amt: 25, name: 'Endurance Stamina Boost', desc: 'Permanently raises Max Stamina by +25 (up to 200)', price: 500 },
    { id: 'medkit', cat: 'both', kind: 'medkit', name: 'First Aid Medkit', desc: 'Instantly restores Health to 100%', price: 180 },
    { id: 'armor', cat: 'both', kind: 'armor', name: 'Kevlar Body Armor', desc: 'Restores Body Armor to 100%', price: 350 }
  ];

  function renderShop() {
    if (!shopPlayerRef) return;
    const p = shopPlayerRef;
    const titleEl = document.getElementById('shop-title');
    const cashEl = document.getElementById('shop-cash');
    const statsEl = document.getElementById('shop-stats');
    const listEl = document.getElementById('shop-items');
    if (!listEl) return;

    if (titleEl) titleEl.textContent = shopKind === 'gunshop' ? 'AMMU-NATION — WEAPONS & GEAR' : '24/7 MARKET — SNACKS & SUPPLIES';
    if (cashEl) cashEl.textContent = `CASH: $${p.cash.toLocaleString()}`;
    if (statsEl) {
      statsEl.textContent = `HP ${Math.round(p.hp)}/${p.maxHp} • ARMOR ${Math.round(p.armor)} • STAMINA ${Math.round(p.stamina)}/${p.maxStamina || 100} • SNACKS ${p.snacks || 0}/10`;
    }

    const items = SHOP_CATALOG.filter(it => shopKind === 'gunshop' || it.cat === 'both');
    listEl.innerHTML = '';
    for (const it of items) {
      const card = document.createElement('div');
      card.className = 'shop-card';
      let statusTxt = it.desc;
      let disabled = p.cash < it.price;
      let btnLabel = `BUY $${it.price.toLocaleString()}`;

      if (it.kind === 'weapon') {
        const owned = !!(p.ownedWeapons && p.ownedWeapons[it.wepId]);
        if (owned) {
          statusTxt = 'OWNED — Buy ammo packs below';
          disabled = true;
          btnLabel = 'OWNED';
        }
      } else if (it.kind === 'ammo') {
        const owned = !!(p.ownedWeapons && p.ownedWeapons[it.wepId]);
        const cur = (p.ammo && p.ammo[it.wepId]) || 0;
        statusTxt = owned ? `${it.desc} (Have: ${cur})` : `Requires ${it.wepId.toUpperCase()} first`;
        if (!owned) disabled = true;
      } else if (it.kind === 'snack') {
        if ((p.snacks || 0) >= 10) { disabled = true; btnLabel = 'FULL (10)'; }
      } else if (it.kind === 'stamina_max') {
        if ((p.maxStamina || 100) >= 200) { disabled = true; btnLabel = 'MAXED'; }
      } else if (it.kind === 'medkit' && p.hp >= p.maxHp) {
        disabled = true; btnLabel = 'FULL HP';
      } else if (it.kind === 'armor' && p.armor >= 100) {
        disabled = true; btnLabel = 'FULL';
      }

      const info = document.createElement('div');
      info.className = 'shop-card-info';
      const title = document.createElement('div');
      title.className = 'shop-card-title';
      title.textContent = it.name;
      const desc = document.createElement('div');
      desc.className = 'shop-card-desc';
      desc.textContent = statusTxt;
      info.append(title, desc);

      const btn = document.createElement('button');
      btn.className = 'shop-buy-btn';
      btn.disabled = disabled;
      btn.textContent = btnLabel;
      btn.onclick = () => {
        if (onShopPurchaseCb && onShopPurchaseCb(it)) {
          renderShop();
        }
      };

      card.append(info, btn);
      listEl.appendChild(card);
    }
  }

  function openShop(kind, player, onPurchase) {
    shopKind = kind === 'store' ? 'store' : 'gunshop';
    shopPlayerRef = player;
    onShopPurchaseCb = onPurchase;
    shopOpen = true;
    const sm = document.getElementById('shop-modal');
    if (sm) sm.classList.add('open');
    renderShop();
  }

  function closeShop() {
    shopOpen = false;
    const sm = document.getElementById('shop-modal');
    if (sm) sm.classList.remove('open');
  }

  function ensureMapTerrainCanvas() {
    if (mapTerrainCanvas) return mapTerrainCanvas;
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const H = GTA.World.ISLAND_HALF;
    const step = (H * 2) / size;

    for (let py = 0; py < size; py++) {
      const wz = -H + (py + 0.5) * step;
      for (let px = 0; px < size; px++) {
        const wx = -H + (px + 0.5) * step;
        const idx = (py * size + px) * 4;
        const h = GTA.World.getBaseTerrainHeight(wx, wz);
        const edgeDist = Math.min(H - Math.abs(wx), H - Math.abs(wz));
        const dLake = Math.hypot((wx - GTA.World.ALPINE_LAKE.cx) / GTA.World.ALPINE_LAKE.rx, (wz - GTA.World.ALPINE_LAKE.cz) / GTA.World.ALPINE_LAKE.rz);

        let r, g, b;
        if (h <= 0.15) {
          const depth = M.clamp(-h / 12, 0, 1);
          r = Math.round(M.lerp(106, 52, depth));
          g = Math.round(M.lerp(184, 138, depth));
          b = Math.round(M.lerp(220, 186, depth));
        } else if (wx > 2200 && dLake < 0.94) {
          r = 112; g = 186; b = 224;
        } else if (GTA.World.isInAirport(wx, wz)) {
          r = 186; g = 191; b = 198;
        } else if (GTA.World.isInMilitaryBase(wx, wz)) {
          r = 166; g = 176; b = 152;
        } else if (h < 2.25 && !GTA.World.isInCityBounds(wx, wz)) {
          r = 242; g = 216; b = 132; // Organic coastal beach ribbon along shoreline
        } else if (GTA.World.isInCityBounds(wx, wz)) {
          const zone = GTA.World.getCityZone(wx, wz);
          if (zone === 'downtown') { r = 174; g = 178; b = 186; }
          else if (zone === 'suburbs') { r = 158; g = 184; b = 116; }
          else if (zone === 'industrial') { r = 178; g = 180; b = 184; }
          else if (zone === 'south_central') { r = 186; g = 188; b = 192; }
          else { r = 188; g = 192; b = 198; }
        } else {
          // GTA V style sage-green shaded hills, mountain ridges & peak contours
          const hL = GTA.World.getBaseTerrainHeight(wx - 48, wz);
          const hU = GTA.World.getBaseTerrainHeight(wx, wz - 48);
          const shade = M.clamp(((h - hL) + (h - hU)) * 0.011, -0.24, 0.24);
          const contour = (Math.abs((h % 55) - 27.5) < 2.0) ? -0.07 : 0;
          if (h > 400) { r = 218; g = 224; b = 216; }
          else if (h > 205) {
            const t = M.smoothstep(205, 340, h);
            r = M.lerp(144, 166, t); g = M.lerp(174, 178, t); b = M.lerp(92, 134, t);
          } else {
            r = 148; g = 180; b = 96;
          }
          const mult = 1 + shade + contour;
          r = M.clamp(Math.round(r * mult), 40, 245);
          g = M.clamp(Math.round(g * mult), 55, 245);
          b = M.clamp(Math.round(b * mult), 40, 245);
        }
        data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    mapTerrainCanvas = c;
    return c;
  }

  const POI_STYLE = {
    bank:     { bg: '#22c55e', fg: '#052e16', sym: '$' },
    gunshop:  { bg: '#f97316', fg: '#090d16', sym: 'G' },
    store:    { bg: '#38bdf8', fg: '#082f49', sym: 'S' },
    club:     { bg: '#d946ef', fg: '#ffffff', sym: '♪' },
    hospital: { bg: '#ef4444', fg: '#ffffff', sym: '+' },
    police:   { bg: '#3b82f6', fg: '#ffffff', sym: 'P' },
    rocket:   { bg: '#68edff', fg:'#05172f',sym:'▲' },
    airport:  { bg: '#eab308', fg: '#090d16', sym: '✈' },
    military: { bg: '#dc2626', fg: '#ffffff', sym: '★' }
  };

  function drawPOIMarker(ctx, x, y, type, radius, collapsed = false, highlight = false) {
    const st = POI_STYLE[type] || { bg: '#94a3b8', fg: '#090d16', sym: '•' };
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = collapsed ? '#475569' : st.bg;
    ctx.fill();
    ctx.lineWidth = highlight ? 2.8 : 1.5;
    ctx.strokeStyle = highlight ? '#facc15' : '#090d16';
    ctx.stroke();

    ctx.fillStyle = collapsed ? '#cbd5e1' : st.fg;
    ctx.font = `900 ${Math.max(8, Math.round(radius * 1.25))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(collapsed ? '✕' : st.sym, x, y + 0.5);
    ctx.restore();
  }
  function toggleMap(player) {
    mapOpen = !mapOpen;
    els.mapModal.classList.toggle('open', mapOpen);
    if (mapOpen) {
      lastPlayerState = player;
      drawFullMap(player);
      if (hudRefreshCoop) hudRefreshCoop();
    }
    return mapOpen;
  }

  function toggleHelp() {
    helpOpen = !helpOpen;
    const hm = els.helpModal || document.getElementById('help-modal');
    if (hm) hm.classList.toggle('open', helpOpen);
    return helpOpen;
  }

  function toggleSettings() {
    settingsOpen = !settingsOpen;
    const sm = document.getElementById('settings-modal');
    if (sm) sm.classList.toggle('open', settingsOpen);
    return settingsOpen;
  }

  function drawMinimap(player, camYaw) {
    const ctx = minimapCtx;
    const w = minimapCanvas.width;
    const h = minimapCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = 0.45;

    ctx.clearRect(0, 0, w, h);

    if (GTA.Interiors.isActive()) {
      const b = GTA.Interiors.getBuilding();
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 48, cy - 42, 96, 84);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((b ? b.type.toUpperCase() : 'INTERIOR'), cx, 24);
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#0a2b45';
    ctx.fillRect(0, 0, w, h);

    ctx.translate(cx, cy);
    ctx.rotate(camYaw);

    const H = GTA.World.ISLAND_HALF;
    const tCanvas = ensureMapTerrainCanvas();
    ctx.drawImage(tCanvas, (-H - player.x) * scale, (-H - player.z) * scale, H * 2 * scale, H * 2 * scale);

    const BS = GTA.World.BLOCK_SIZE;
    const minIx = Math.floor((player.x - 280) / BS);
    const maxIx = Math.floor((player.x + 280) / BS);
    const minIz = Math.floor((player.z - 280) / BS);
    const maxIz = Math.floor((player.z + 280) / BS);

    // Local parks & building footprints on minimap
    for (let ix = minIx; ix <= maxIx; ix++) {
      for (let iz = minIz; iz <= maxIz; iz++) {
        const cell = GTA.World.getCityBlockData(ix, iz);
        if (!cell) continue;
        if (cell.isPark) {
          ctx.fillStyle = 'rgba(34, 197, 94, 0.28)';
          ctx.fillRect((cell.cx - 64 - player.x) * scale, (cell.cz - 64 - player.z) * scale, 128 * scale, 128 * scale);
        }
        for (const b of cell.buildings) {
          if (b.collapsed) {
            ctx.fillStyle = 'rgba(71, 85, 105, 0.45)';
          } else if (b.type === 'bank') ctx.fillStyle = '#166534';
          else if (b.type === 'gunshop') ctx.fillStyle = '#9a3412';
          else if (b.type === 'store') ctx.fillStyle = '#075985';
          else if (b.type === 'club') ctx.fillStyle = '#6b21a8';
          else ctx.fillStyle = '#475569';
          ctx.fillRect((b.x - b.w * 0.5 - player.x) * scale, (b.z - b.d * 0.5 - player.z) * scale, b.w * scale, b.d * scale);
        }
      }
    }

    ctx.strokeStyle = '#525866';
    ctx.fillStyle = '#525866';
    ctx.lineWidth = GTA.World.ROAD_WIDTH * scale;
    for (let ix = minIx; ix <= maxIx; ix++) {
      for (let iz = minIz; iz <= maxIz; iz++) {
        const cell = GTA.World.getCityBlockData(ix, iz);
        if (!cell) continue;
        const rx = ix * BS, rz = iz * BS;
        if (rx < -7600 || rx > -80 || rz < -7600 || rz > 7600) continue;
        const topo = cell.topo || { westMode: 'full', northMode: 'full' };
        if (topo.westMode === 'full') {
          ctx.beginPath();
          ctx.moveTo((rx - player.x) * scale, (rz - player.z) * scale);
          ctx.lineTo((rx - player.x) * scale, (rz + BS - player.z) * scale);
          ctx.stroke();
        } else if (topo.westMode === 'dead_end') {
          ctx.beginPath();
          ctx.moveTo((rx - player.x) * scale, (rz - player.z) * scale);
          ctx.lineTo((rx - player.x) * scale, (rz + 88 - player.z) * scale);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc((rx - player.x) * scale, (rz + 88 - player.z) * scale, 18 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
        if (topo.northMode === 'full') {
          ctx.beginPath();
          ctx.moveTo((rx - player.x) * scale, (rz - player.z) * scale);
          ctx.lineTo((rx + BS - player.x) * scale, (rz - player.z) * scale);
          ctx.stroke();
        } else if (topo.northMode === 'dead_end') {
          ctx.beginPath();
          ctx.moveTo((rx - player.x) * scale, (rz - player.z) * scale);
          ctx.lineTo((rx + 88 - player.x) * scale, (rz - player.z) * scale);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc((rx + 88 - player.x) * scale, (rz - player.z) * scale, 18 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Elevated Freeways on Minimap
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 14 * scale;
    for (const fw of [
      [-1280, -4380, -1280, 4380],
      [-4160, -4100, -4160, 4200],
      [-4880, -1600, -160, -1600],
      [-5400, -3840, -320, -3840]
    ]) {
      ctx.beginPath();
      ctx.moveTo((fw[0] - player.x) * scale, (fw[1] - player.z) * scale);
      ctx.lineTo((fw[2] - player.x) * scale, (fw[3] - player.z) * scale);
      ctx.stroke();
    }

    // Curved Highways, Mountain Switchbacks & Dirt Trails on Minimap
    if (GTA.World.CURVED_ROADS) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const rd of GTA.World.CURVED_ROADS) {
        const b = rd.bounds;
        if (player.x + 320 < b.minX || player.x - 320 > b.maxX || player.z + 320 < b.minZ || player.z - 320 > b.maxZ) continue;
        ctx.strokeStyle = rd.kind === 'dirt_trail' ? '#854d0e' : (rd.kind === 'highway' ? '#fde047' : '#cbd5e1');
        ctx.lineWidth = rd.halfW * 1.45 * scale;
        ctx.beginPath();
        rd.pts.forEach((pt, i) => {
          const px = (pt.x - player.x) * scale;
          const pz = (pt.z - player.z) * scale;
          if (i === 0) ctx.moveTo(px, pz); else ctx.lineTo(px, pz);
        });
        ctx.stroke();
      }
    }

    // Elevated Freeways
    if (GTA.World.ELEVATED_HIGHWAYS) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 7;
      for (const hw of GTA.World.ELEVATED_HIGHWAYS) {
        const isNS = hw.axis === 'ns';
        const x1 = ((isNS ? hw.coord : hw.min) - player.x) * scale;
        const z1 = ((isNS ? hw.min : hw.coord) - player.z) * scale;
        const x2 = ((isNS ? hw.coord : hw.max) - player.x) * scale;
        const z2 = ((isNS ? hw.max : hw.coord) - player.z) * scale;
        ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
      }
    }

    // GPS Route Line on Minimap!
    if (routePoints.length >= 2) {
      ctx.strokeStyle = '#d946ef';
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      routePoints.forEach((pt, i) => {
        const px = (pt.x - player.x) * scale;
        const pz = (pt.z - player.z) * scale;
        if (i === 0) ctx.moveTo(px, pz); else ctx.lineTo(px, pz);
      });
      ctx.stroke();
    }

    const mb = GTA.World.MILITARY_BASE;
    if (mb.discovered || M.dist2D(player.x, player.z, mb.cx, mb.cz) < 750) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
      ctx.beginPath();
      ctx.arc((mb.cx - player.x) * scale, (mb.cz - player.z) * scale, mb.radius * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const v of GTA.Vehicles.getList()) {
      if (v.driver === 'player' || v.destroyed) continue;
      const vx = (v.x - player.x) * scale;
      const vz = (v.z - player.z) * scale;
      if (vx * vx + vz * vz > cx * cx) continue;
      ctx.fillStyle = (v.category === 'heli' || v.category === 'plane' || v.category === 'jet')
        ? '#38bdf8' : (v.type === 'police' ? '#60a5fa' : '#e2e8f0');
      ctx.fillRect(vx - 2.5, vz - 2.5, 5, 5);
    }

    for (const n of GTA.NPCs.getActiveList()) {
      if (n.state === 'dead' || n.vehicle) continue;
      const nx = (n.x - player.x) * scale;
      const nz = (n.z - player.z) * scale;
      if (nx * nx + nz * nz > cx * cx) continue;
      ctx.fillStyle = n.state === 'fight' ? '#ef4444' : '#facc15';
      ctx.beginPath(); ctx.arc(nx, nz, 2.2, 0, Math.PI * 2); ctx.fill();
    }

    // Nearby Building & Landmark POI icons on Minimap (rotated upright relative to screen!)
    const drawMiniPOI = (wx, wz, type, collapsed = false) => {
      const mx = (wx - player.x) * scale;
      const mz = (wz - player.z) * scale;
      const d = Math.hypot(mx, mz);
      if (d > cx - 10) return;
      ctx.save();
      ctx.translate(mx, mz);
      ctx.rotate(-camYaw);
      drawPOIMarker(ctx, 0, 0, type, 6.5, collapsed, false);
      ctx.restore();
    };
    for (let ix = minIx; ix <= maxIx; ix++) {
      for (let iz = minIz; iz <= maxIz; iz++) {
        const cell = GTA.World.getCityBlockData(ix, iz);
        if (!cell) continue;
        for (const b of cell.buildings) {
          if (b.type === 'bank' || b.type === 'gunshop' || b.type === 'store' || b.type === 'club') {
            drawMiniPOI(b.doorX, b.doorZ, b.type, b.collapsed);
          }
        }
      }
    }
    for (const poi of GTA.World.getMapPOIs()) {
      if (poi.building) continue;
      if (poi.hiddenUntilDiscovered && !mb.discovered) continue;
      drawMiniPOI(poi.x, poi.z, poi.type, false);
    }

    // Remote CO-OP Teammates on Minimap
    if (GTA.Coop && GTA.Coop.getRemotePlayers) {
      for (const rp of GTA.Coop.getRemotePlayers()) {
        const rx = (rp.x - player.x) * scale;
        const rz = (rp.z - player.z) * scale;
        const d = Math.hypot(rx, rz);
        const clampedD = Math.min(d, cx - 10);
        const ang = Math.atan2(rz, rx);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * clampedD, Math.sin(ang) * clampedD, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (waypoint) {
      const wx = (waypoint.x - player.x) * scale;
      const wz = (waypoint.z - player.z) * scale;
      const d = Math.hypot(wx, wz);
      const clampedD = Math.min(d, cx - 10);
      const ang = Math.atan2(wz, wx);
      ctx.fillStyle = '#d946ef';
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * clampedD, Math.sin(ang) * clampedD, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Player heading arrow
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(camYaw + Math.PI - (player.vehicle?.yaw ?? player.yaw));
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawFullMap(player) {
    if (!fullmapCtx) return;
    const ctx = fullmapCtx;
    const w = fullmapCanvas.width;
    const h = fullmapCanvas.height;
    const H = GTA.World.ISLAND_HALF;
    const span = (H * 2) / mapZoom;

    const toMap = (wx, wz) => ({
      x: ((wx - mapCenterX) / span + 0.5) * w,
      y: ((wz - mapCenterZ) / span + 0.5) * h
    });

    const viewMinX = mapCenterX - span * 0.55;
    const viewMaxX = mapCenterX + span * 0.55;
    const viewMinZ = mapCenterZ - span * 0.55;
    const viewMaxZ = mapCenterZ + span * 0.55;

    ctx.fillStyle = '#0a2b45';
    ctx.fillRect(0, 0, w, h);

    // Pre-rendered detailed island terrain, coastline, beaches, elevation hillshade, contours & districts
    const iTL = toMap(-H, -H);
    const iBR = toMap(H, H);
    const tCanvas = ensureMapTerrainCanvas();
    ctx.save();
    ctx.imageSmoothingEnabled = mapZoom < 3.0;
    ctx.drawImage(tCanvas, iTL.x, iTL.y, iBR.x - iTL.x, iBR.y - iTL.y);
    ctx.restore();

    // Detailed City Blocks, Parks & Individual Building Footprints when zoomed in
    const BS = GTA.World.BLOCK_SIZE;
    if (mapZoom >= 2.0) {
      const bMinIx = Math.max(-47, Math.floor(viewMinX / BS));
      const bMaxIx = Math.min(-1, Math.ceil(viewMaxX / BS));
      const bMinIz = Math.max(-47, Math.floor(viewMinZ / BS));
      const bMaxIz = Math.min(47, Math.ceil(viewMaxZ / BS));
      for (let ix = bMinIx; ix <= bMaxIx; ix++) {
        for (let iz = bMinIz; iz <= bMaxIz; iz++) {
          const cell = GTA.World.getCityBlockData(ix, iz);
          if (!cell) continue;
          if (cell.isPark) {
            const p1 = toMap(cell.cx - 64, cell.cz - 64);
            const p2 = toMap(cell.cx + 64, cell.cz + 64);
            ctx.fillStyle = 'rgba(34, 197, 94, 0.30)';
            ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
          }
          for (const b of cell.buildings) {
            const b1 = toMap(b.x - b.w * 0.5, b.z - b.d * 0.5);
            const b2 = toMap(b.x + b.w * 0.5, b.z + b.d * 0.5);
            if (b.collapsed) ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
            else if (b.type === 'bank') ctx.fillStyle = '#166534';
            else if (b.type === 'gunshop') ctx.fillStyle = '#9a3412';
            else if (b.type === 'store') ctx.fillStyle = '#0369a1';
            else if (b.type === 'club') ctx.fillStyle = '#7e22ce';
            else if (b.h > 45) ctx.fillStyle = '#64748b';
            else ctx.fillStyle = '#475569';
            ctx.fillRect(b1.x, b1.y, Math.max(1.5, b2.x - b1.x), Math.max(1.5, b2.y - b1.y));
          }
        }
      }
    }

    // City & Suburb Roads (respecting non-grid dead-ends, cul-de-sacs & superblocks)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (mapZoom >= 2.0) {
      const rMinIx = Math.max(-47, Math.floor(viewMinX / BS));
      const rMaxIx = Math.min(-1, Math.ceil(viewMaxX / BS));
      const rMinIz = Math.max(-47, Math.floor(viewMinZ / BS));
      const rMaxIz = Math.min(47, Math.ceil(viewMaxZ / BS));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(1.2, 0.72 * mapZoom);
      for (let ix = rMinIx; ix <= rMaxIx; ix++) {
        for (let iz = rMinIz; iz <= rMaxIz; iz++) {
          const cell = GTA.World.getCityBlockData(ix, iz);
          if (!cell) continue;
          const rx = ix * BS, rz = iz * BS;
          if (rx < -7600 || rx > -80 || rz < -7600 || rz > 7600) continue;
          const topo = cell.topo || { westMode: 'full', northMode: 'full' };
          if (topo.westMode === 'full') {
            const p1 = toMap(rx, rz), p2 = toMap(rx, rz + BS);
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          } else if (topo.westMode === 'dead_end') {
            const p1 = toMap(rx, rz), p2 = toMap(rx, rz + 88);
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
            ctx.beginPath(); ctx.arc(p2.x, p2.y, Math.max(1.6, 0.9 * mapZoom), 0, Math.PI * 2); ctx.fill();
          }
          if (topo.northMode === 'full') {
            const p1 = toMap(rx, rz), p2 = toMap(rx + BS, rz);
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          } else if (topo.northMode === 'dead_end') {
            const p1 = toMap(rx, rz), p2 = toMap(rx + 88, rz);
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
            ctx.beginPath(); ctx.arc(p2.x, p2.y, Math.max(1.6, 0.9 * mapZoom), 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    } else {
      // Overview arterial avenues clipped organically to curved city footprint
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.05;
      for (let x = -6080; x <= -320; x += 640) {
        let drawing = false;
        ctx.beginPath();
        for (let z = -3400; z <= 4800; z += 160) {
          if (GTA.World.isInCityBounds(x, z) && !GTA.World.isInAirport(x, z)) {
            const p = toMap(x, z);
            if (!drawing) { ctx.moveTo(p.x, p.y); drawing = true; }
            else ctx.lineTo(p.x, p.y);
          } else {
            drawing = false;
          }
        }
        ctx.stroke();
      }
      for (let z = -3040; z <= 4640; z += 640) {
        let drawing = false;
        ctx.beginPath();
        for (let x = -6400; x <= -160; x += 160) {
          if (GTA.World.isInCityBounds(x, z) && !GTA.World.isInAirport(x, z)) {
            const p = toMap(x, z);
            if (!drawing) { ctx.moveTo(p.x, p.y); drawing = true; }
            else ctx.lineTo(p.x, p.y);
          } else {
            drawing = false;
          }
        }
        ctx.stroke();
      }
    }

    // Airport + Runways + Del Perro Pier
    const ab = GTA.World.AIRPORT_BOUNDS;
    const a1 = toMap(ab.minX, ab.minZ);
    const a2 = toMap(ab.maxX, ab.maxZ);
    ctx.fillStyle = '#aeb4bc';
    ctx.fillRect(a1.x, a1.y, a2.x - a1.x, a2.y - a1.y);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, 1.8 * mapZoom);
    for (const rz of [5200, 5650]) {
      const r1 = toMap(-5900, rz), r2 = toMap(-3500, rz);
      ctx.beginPath(); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.stroke();
    }
    const pier1 = toMap(-7940, -480), pier2 = toMap(-8240, -480);
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = Math.max(2.5, 1.8 * mapZoom);
    ctx.beginPath(); ctx.moveTo(pier1.x, pier1.y); ctx.lineTo(pier2.x, pier2.y); ctx.stroke();

    // Curved Highways, Mountain Switchbacks, Canyon Roads & Dirt Trails (GTA V Atlas two-tone styling!)
    if (GTA.World.CURVED_ROADS) {
      const zScale = Math.min(2.6, Math.max(0.95, mapZoom));
      for (const rd of GTA.World.CURVED_ROADS) {
        const buildPath = () => {
          ctx.beginPath();
          rd.pts.forEach((pt, i) => {
            const p = toMap(pt.x, pt.z);
            if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
          });
        };
        if (rd.kind === 'dirt_trail') {
          ctx.strokeStyle = '#a16207';
          ctx.lineWidth = 1.6 * zScale;
          buildPath();
          ctx.stroke();
        } else if (rd.kind === 'highway') {
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 4.2 * zScale;
          buildPath();
          ctx.stroke();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.4 * zScale;
          ctx.stroke();
        } else {
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 3.0 * zScale;
          buildPath();
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.7 * zScale;
          ctx.stroke();
        }
      }
    }

    // Elevated Freeways (cream-yellow highway fill with dark casing)
    if (GTA.World.ELEVATED_HIGHWAYS) {
      const zScale = Math.min(2.6, Math.max(0.95, mapZoom));
      for (const hw of GTA.World.ELEVATED_HIGHWAYS) {
        const isNS = hw.axis === 'ns';
        const p1 = toMap(isNS ? hw.coord : hw.min, isNS ? hw.min : hw.coord);
        const p2 = toMap(isNS ? hw.coord : hw.max, isNS ? hw.max : hw.coord);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = (hw.isRamp ? 2.6 : 4.2) * zScale;
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = (hw.isRamp ? 1.5 : 2.5) * zScale;
        ctx.stroke();
      }
    }

    // Military Base
    const mb = GTA.World.MILITARY_BASE;
    const mp = toMap(mb.cx, mb.cz);
    ctx.fillStyle = mb.discovered ? 'rgba(239, 68, 68, 0.30)' : 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath(); ctx.arc(mp.x, mp.y, 18 * mapZoom, 0, Math.PI * 2); ctx.fill();
    if (mb.discovered) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // GPS Route Line on Full Map!
    if (routePoints.length >= 2) {
      ctx.strokeStyle = '#d946ef';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      routePoints.forEach((pt, i) => {
        const p = toMap(pt.x, pt.z);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    // District & Geographic Labels
    ctx.save();
    ctx.textAlign = 'center';
    const drawLabel = (text, wx, wz, color = 'rgba(248, 250, 252, 0.85)', size = 11) => {
      if (wx < viewMinX || wx > viewMaxX || wz < viewMinZ || wz > viewMaxZ) return;
      const p = toMap(wx, wz);
      ctx.font = `800 ${size}px sans-serif`;
      ctx.fillStyle = 'rgba(9, 13, 22, 0.72)';
      ctx.fillText(text, p.x + 1, p.y + 1);
      ctx.fillStyle = color;
      ctx.fillText(text, p.x, p.y);
    };
    drawLabel('VINEWOOD HILLS', -3600, -5200, '#a7f3d0', 11);
    drawLabel('ROCKFORD HILLS', -6500, -600, '#a7f3d0', 11);
    drawLabel('DOWNTOWN LOS SANTOS', -3100, -400, '#f8fafc', 12);
    drawLabel('MIDTOWN BOULEVARD', -1200, -300, '#e2e8f0', 10);
    drawLabel('SOUTH CENTRAL', -3100, 2100, '#e2e8f0', 11);
    drawLabel('LA MESA DOCKS', -1900, 4800, '#cbd5e1', 11);
    drawLabel('LS INTL AIRPORT', -4700, 5400, '#fde047', 12);
    drawLabel('ALAMO SEA', GTA.World.ALPINE_LAKE.cx, GTA.World.ALPINE_LAKE.cz + 4, '#bae6fd', 11);
    drawLabel('MOUNT CHILIAD RANGE', 4600, -1800, '#f1f5f9', 12);
    drawLabel('BLAINE COUNTY', 3100, 2600, '#bbf7d0', 11);
    drawLabel(mb.discovered ? 'FORT ZANCUDO BASE' : '??? (RESTRICTED)', mb.cx, mb.cz - 24 * Math.min(2.5, mapZoom), mb.discovered ? '#fca5a5' : '#94a3b8', 11);
    ctx.restore();

    // Building & Landmark POI Markers (filtered & interactive!)
    lastRenderedPOIScreen = [];
    const seenPoiIds = new Set();
    const pushMapPOI = (id, type, label, wx, wz, district, collapsed, robbed) => {
      if (seenPoiIds.has(id)) return;
      if (mapFilter !== 'all' && type !== mapFilter) return;
      if (wx < viewMinX || wx > viewMaxX || wz < viewMinZ || wz > viewMaxZ) return;
      seenPoiIds.add(id);
      const sp = toMap(wx, wz);
      const isHover = hoveredPOI && hoveredPOI.id === id;
      const rad = (type === 'hospital' || type === 'police' || type === 'airport' || type === 'rocket' || type === 'military')
        ? 9 : (mapZoom >= 3.0 ? 8.5 : 7);
      drawPOIMarker(ctx, sp.x, sp.y, type, isHover ? rad + 2.5 : rad, collapsed, isHover);
      lastRenderedPOIScreen.push({
        id, type, label, x: wx, z: wz, sx: sp.x, sy: sp.y,
        district: district || 'LOS SANTOS', collapsed, robbed
      });
    };

    for (const poi of GTA.World.getMapPOIs()) {
      if (poi.hiddenUntilDiscovered && !mb.discovered) continue;
      const b = poi.building;
      pushMapPOI(poi.id, poi.type, poi.label, poi.x, poi.z, poi.district, !!(b && b.collapsed), !!(b && b.robbed));
    }

    // When zoomed in closely, show ALL local Banks, Gun Shops, 24/7 Markets & Clubs in viewport!
    if (mapZoom >= 2.8) {
      const bMinIx = Math.max(-47, Math.floor(viewMinX / BS));
      const bMaxIx = Math.min(-1, Math.ceil(viewMaxX / BS));
      const bMinIz = Math.max(-47, Math.floor(viewMinZ / BS));
      const bMaxIz = Math.min(47, Math.ceil(viewMaxZ / BS));
      for (let ix = bMinIx; ix <= bMaxIx; ix++) {
        for (let iz = bMinIz; iz <= bMaxIz; iz++) {
          const cell = GTA.World.getCityBlockData(ix, iz);
          if (!cell) continue;
          for (const b of cell.buildings) {
            if (b.type === 'bank' || b.type === 'gunshop' || b.type === 'store' || b.type === 'club') {
              const lbl = b.type === 'bank' ? 'Reserve Bank'
                : (b.type === 'gunshop' ? 'Ammu-Nation Gun Shop'
                : (b.type === 'store' ? '24/7 Market' : 'Club Vinewood'));
              pushMapPOI(b.id, b.type, lbl, b.doorX, b.doorZ, GTA.World.getDistrictName(b.x, b.z), !!b.collapsed, !!b.robbed);
            }
          }
        }
      }
    }

    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`ISLAND: 10×10 MI  |  ZOOM: ${mapZoom.toFixed(1)}x  |  MARKERS: ${lastRenderedPOIScreen.length}`, 16, h - 16);

    // Remote CO-OP Teammates on Full Map
    if (GTA.Coop && GTA.Coop.getRemotePlayers) {
      for (const rp of GTA.Coop.getRemotePlayers()) {
        const p = toMap(rp.x, rp.z);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(rp.name, p.x, p.y - 10);
      }
    }

    // Waypoint
    if (waypoint) {
      const wp = toMap(waypoint.x, waypoint.z);
      ctx.fillStyle = '#d946ef';
      ctx.beginPath(); ctx.arc(wp.x, wp.y, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.stroke();
    }

    // Player heading arrow on Full Map
    const pl = toMap(player.x, player.z);
    ctx.save();
    ctx.translate(pl.x, pl.y);
    ctx.rotate(Math.PI - (player.vehicle?.yaw ?? player.yaw));
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function update(dt, state) {
    lastPlayerState = state.player;
    const p = state.player;

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) els.toast.classList.remove('visible');
    }
    if (dlgState.active) {
      if (dlgState.shownChars < dlgState.fullText.length) {
        dlgState.charTimer -= dt;
        let stepped = false;
        while (dlgState.charTimer <= 0 && dlgState.shownChars < dlgState.fullText.length) {
          const ch = dlgState.fullText[dlgState.shownChars];
          dlgState.shownChars++;
          stepped = true;

          if (/\S/.test(ch)) {
            if (GTA.Audio && GTA.Audio.playDialogueBlip) {
              GTA.Audio.playDialogueBlip(dlgState.voice, ch);
            }
            dlgState.mouthOpen = (dlgState.blipCount % 2 === 0);
            dlgState.blipCount++;
          }

          if (ch === '.' || ch === '!' || ch === '?' || ch === '—') {
            dlgState.charTimer += 0.095;
          } else if (ch === ',' || ch === ';' || ch === ':') {
            dlgState.charTimer += 0.055;
          } else if (ch === ' ') {
            dlgState.charTimer += 0.018;
          } else {
            dlgState.charTimer += 0.028;
          }
        }
        if (stepped) {
          if (els.utText) els.utText.textContent = '* ' + dlgState.fullText.slice(0, dlgState.shownChars);
          if (dlgState.shownChars >= dlgState.fullText.length) {
            dlgState.mouthOpen = false;
            els.dialogue.classList.remove('ut-speaking');
          }
          drawSpeakerPortrait(dlgState.voice, dlgState.mouthOpen, dlgState.seed);
        }
      } else {
        dlgState.holdTimer -= dt;
        if (dlgState.holdTimer <= 0) {
          dlgState.active = false;
          els.dialogue.classList.remove('visible', 'ut-speaking');
        }
      }
    } else if (dialogueTimer > 0) {
      dialogueTimer -= dt;
      if (dialogueTimer <= 0) els.dialogue.classList.remove('visible');
    }

    setWidth('hp', els.hpFill, Math.round(M.clamp((p.hp / p.maxHp) * 100, 0, 100)));
    setWidth('armor', els.armorFill, Math.round(M.clamp(p.armor, 0, 100)));
    setWidth('stam', els.staminaFill, Math.round(M.clamp((p.stamina / (p.maxStamina || 100)) * 100, 0, 100)));
    setText('cash', els.cash, `$${p.cash.toLocaleString()}`);

    const wep = GTA.Weapons.CATALOG[p.weaponIdx];
    setText('wep', els.weaponName, wep.name);
    setText('ammo', els.weaponAmmo, wep.melee ? 'MELEE' : wep.infinite ? '∞' : `${p.ammo[wep.id] || 0}`);
    if (els.snacks) {
      const boostSec = Math.ceil(p.staminaBoostTimer || 0);
      const snTxt = boostSec > 0
        ? `ENERGY ${boostSec}s • SNACKS: ${p.snacks || 0} [G]`
        : `SNACKS: ${p.snacks || 0} [G]`;
      setText('snacks', els.snacks, snTxt);
      if (domCache.snackBoost !== (boostSec > 0)) {
        domCache.snackBoost = boostSec > 0;
        els.snacks.classList.toggle('boost', boostSec > 0);
      }
    }

    const starBlink = state.wantedCooldownMode ? (Math.floor(state.timeSec * 4) % 2) : -1;
    const starKey = state.wantedStars + '_' + starBlink;
    if (domCache.starKey !== starKey) {
      domCache.starKey = starKey;
      let starHtml = '';
      for (let i = 0; i < 7; i++) {
        const lit = i < state.wantedStars;
        const blink = lit && state.wantedCooldownMode && starBlink === 0;
        starHtml += `<span class="star ${lit ? (blink ? 'blink' : 'lit') : ''}">★</span>`;
      }
      els.stars.innerHTML = starHtml;
    }

    const miX = (p.x / 1609.34).toFixed(2);
    const miZ = (p.z / 1609.34).toFixed(2);
    setText('district', els.district, GTA.Interiors.isActive()
      ? `INTERIOR (${GTA.Interiors.getBuilding().type.toUpperCase()})`
      : GTA.World.getDistrictName(p.x, p.z));
    setText('coords', els.coords, `${miX} mi, ${miZ} mi`);

    const hrs = Math.floor(state.timeOfDay);
    const mins = Math.floor((state.timeOfDay - hrs) * 60);
    setText('time', els.time, `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`);

    // GPS Turn-by-Turn Navigation Banner
    const nav = (!GTA.Interiors.isActive()) ? getGpsInstruction(p) : null;
    if (els.gpsBanner) {
      const navVis = !!nav;
      if (domCache.navVis !== navVis) {
        domCache.navVis = navVis;
        els.gpsBanner.classList.toggle('visible', navVis);
      }
      if (nav) {
        setText('gpsA', els.gpsArrow, nav.arrow);
        setText('gpsT', els.gpsText, nav.text);
      }
    }

    if (p.vehicle) {
      const v = p.vehicle;
      if (domCache.spdVis !== true) { domCache.spdVis = true; els.speedBox.classList.add('visible'); }
      const mphScale = GTA.Vehicles.MPH_SCALE || 1.15;
      const spdMph = Math.round(Math.hypot(v.vx, v.vz) * mphScale);
      const maxMph = Math.round(v.spec.maxSpeed * mphScale);
      setText('spdVal', els.speedVal, `${spdMph} / ${maxMph} MPH`);
      if (els.speedLimit) {
        const lim = GTA.World.getSpeedLimitMPH(v.x, v.z);
        setText('spdLim', els.speedLimit, (v.category === 'car' || v.category === 'bike') ? `SPEED LIMIT: ${lim} MPH` : '');
      }
      const altFt = Math.max(0, Math.round((v.y - GTA.World.CITY_GROUND_Y) * 3.28));
      setText('altVal', els.altVal, (v.category === 'heli' || v.category === 'plane' || v.category === 'jet')
        ? `ALT ${altFt} FT` : '');
      setText('vehN', els.vehName, v.spec.name.toUpperCase());
      setText('radN', els.radioName, GTA.Audio.getStationName());
    } else if (domCache.spdVis !== false) {
      domCache.spdVis = false;
      els.speedBox.classList.remove('visible');
    }

    const pt = state.promptText || '';
    setText('prompt', els.prompt, pt);
    if (domCache.pVis !== !!pt) { domCache.pVis = !!pt; els.prompt.classList.toggle('visible', !!pt); }
    const crVis = !p.vehicle && (p.aiming || !wep.melee);
    if (domCache.crVis !== crVis) { domCache.crVis = crVis; els.crosshair.classList.toggle('visible', crVis); }
    if (domCache.wVis !== p.dead) { domCache.wVis = p.dead; els.wasted.classList.toggle('visible', p.dead); }

    minimapAccum += dt;
    if (minimapAccum >= (gfxSettings.lightweight ? 0.066 : 0.033)) {
      minimapAccum = 0;
      drawMinimap(p, state.camYaw);
    }
  }

  function toggleModelStyle() {
    const next = (gfxSettings.modelStyle === 'classic') ? 'realistic' : 'classic';
    gfxSettings.modelStyle = next;
    gfxSettings.audioStyle = next;
    const elModelStyle = document.getElementById('set-modelstyle');
    if (elModelStyle) elModelStyle.value = next;
    const elAudioStyle = document.getElementById('set-audiostyle');
    if (elAudioStyle) elAudioStyle.value = next;
    saveSettings();
    if (onSettingsCb) onSettingsCb(gfxSettings);
    return next;
  }

  return {
    init,
    initMenus,
    update,
    showToast,
    showDialogue,
    toggleMap,
    toggleHelp,
    toggleSettings,
    toggleModelStyle,
    openShop,
    closeShop,
    renderShop,
    getSettings: () => gfxSettings,
    setOnSettingsChange: (cb) => { onSettingsCb = cb; },
    isMapOpen: () => mapOpen,
    isHelpOpen: () => helpOpen,
    isSettingsOpen: () => settingsOpen,
    isShopOpen: () => shopOpen,
    isAnyModalOpen: () => mapOpen || helpOpen || settingsOpen || storyOpen || shopOpen,
    getWaypoint: () => waypoint,
    setWaypoint,
    clearWaypoint
  };
})();
