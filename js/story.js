// JSON-Driven Story Mode Engine: Cutscenes, Cut-to-Black, Mission Objectives, Camera & Actor Choreography

window.GTA = window.GTA || {};

GTA.Story = (function () {
  let scene = null;
  let gameApi = null;
  let active = false;
  let chapter = null;
  let partIdx = -1;
  let partTimer = 0;
  let firedDialogue = new Set();
  let firedSfx = new Set();
  let startCash = 0;
  let actors = [];
  let missionRing = null;

  let els = null;

  function ensureEls() {
    if (els) return;
    els = {
      blackout: document.getElementById('story-blackout'),
      blackText: document.getElementById('story-blackout-text'),
      blackSub: document.getElementById('story-blackout-sub'),
      banner: document.getElementById('hud-mission-banner'),
      bannerTitle: document.getElementById('mission-banner-title'),
      bannerObj: document.getElementById('mission-banner-obj')
    };
  }

  function init(threeScene, api) {
    scene = threeScene;
    gameApi = api || {};
    ensureEls();
  }

  function clearActors() {
    if (!scene) return;
    for (const a of actors) {
      if (a.rig && a.rig.root) scene.remove(a.rig.root);
    }
    actors.length = 0;
  }

  function clearMissionVisuals() {
    if (missionRing && scene) {
      scene.remove(missionRing);
      missionRing = null;
    }
    if (els && els.banner) els.banner.classList.remove('visible');
    if (els && els.blackout) els.blackout.classList.remove('visible');
  }

  function spawnActors(list) {
    clearActors();
    if (!scene || !Array.isArray(list)) return;
    for (const spec of list) {
      const role = spec.role || 'civ';
      const rig = GTA.Character.createHumanoid({ role });
      const y = GTA.World ? GTA.World.getTerrainHeight(spec.x || 0, spec.z || 0) : 0;
      rig.root.position.set(spec.x || 0, y, spec.z || 0);
      rig.root.rotation.y = spec.yaw || 0;
      scene.add(rig.root);
      actors.push({
        id: spec.id || '',
        name: spec.name || '',
        anim: spec.anim || 'idle',
        rig
      });
    }
  }

  function triggerSfx(kind) {
    if (!GTA.Audio) return;
    if (kind === 'gunshot') GTA.Audio.playGunshot('pistol');
    else if (kind === 'hit') GTA.Audio.playHit();
    else if (kind === 'explosion') GTA.Audio.playExplosion();
    else if (kind === 'crash') GTA.Audio.playCrash(0.5);
    else if (kind === 'door') GTA.Audio.playDoor();
    else if (kind === 'pickup') GTA.Audio.playPickup();
    else if (kind === 'horn') GTA.Audio.playHorn(false);
  }

  function showBlackout(text, subtext) {
    ensureEls();
    if (!els.blackout) return;
    if (els.blackText) els.blackText.textContent = text || '';
    if (els.blackSub) els.blackSub.textContent = subtext || '';
    els.blackout.classList.add('visible');
  }

  function hideBlackout() {
    ensureEls();
    if (els.blackout) els.blackout.classList.remove('visible');
  }

  function startPart(index) {
    if (!chapter || !Array.isArray(chapter.parts) || index < 0 || index >= chapter.parts.length) {
      stop();
      if (GTA.HUD && GTA.HUD.showToast) GTA.HUD.showToast('STORY CHAPTER COMPLETE — FREE MODE ACTIVE', 4.0);
      return;
    }
    partIdx = index;
    partTimer = 0;
    firedDialogue.clear();
    firedSfx.clear();
    clearActors();
    clearMissionVisuals();

    const part = chapter.parts[partIdx];
    const player = gameApi.getPlayer ? gameApi.getPlayer() : null;

    if (GTA.Audio && GTA.Audio.setStoryAudioMix) {
      GTA.Audio.setStoryAudioMix(true, part.music !== undefined ? part.music : null);
    }

    if (part.teleportPlayer && player) {
      const tx = part.teleportPlayer.x || 0;
      const tz = part.teleportPlayer.z || 0;
      const ty = GTA.World ? GTA.World.getTerrainHeight(tx, tz) : 0;
      player.x = tx;
      player.y = ty;
      player.z = tz;
      player.vx = player.vy = player.vz = 0;
    }

    if (part.type === 'cut_to_black') {
      showBlackout(part.text || '', part.subtext || '');
      if (part.sfx) triggerSfx(part.sfx);
      return;
    }

    hideBlackout();

    if (part.actors) spawnActors(part.actors);

    if (part.type === 'mission') {
      if (els && els.banner) {
        if (els.bannerTitle) els.bannerTitle.textContent = part.title || 'MISSION';
        if (els.bannerObj) els.bannerObj.textContent = part.objective || '';
        els.banner.classList.add('visible');
      }
      if (part.onStart) {
        if (part.onStart.toast && GTA.HUD) GTA.HUD.showToast(part.onStart.toast, 4.0);
        if (part.onStart.dialogue && GTA.HUD) {
          const d = part.onStart.dialogue;
          GTA.HUD.showDialogue(d.text, d.dur || 3.6, { speaker: d.speaker, voice: d.voice });
        }
        if (typeof part.onStart.wantedStars === 'number' && gameApi.setWantedStars) {
          gameApi.setWantedStars(part.onStart.wantedStars);
        }
      }
      if (part.goal && (part.goal.kind === 'reach' || part.goal.kind === 'rob_bank')) {
        const gx = part.goal.x || 0;
        const gz = part.goal.z || 0;
        const gy = GTA.World ? GTA.World.getTerrainHeight(gx, gz) : 0;
        if (GTA.HUD && GTA.HUD.setWaypoint) GTA.HUD.setWaypoint(gx, gz, part.title || 'MISSION');
        if (scene) {
          missionRing = new THREE.Mesh(
            new THREE.CylinderGeometry(2.2, 2.2, 18, 18, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
          );
          missionRing.position.set(gx, gy + 9, gz);
          scene.add(missionRing);
        }
      }
      if (part.goal && part.goal.kind === 'rob_bank' && player) {
        startCash = player.cash || 0;
      }
    }
  }

  function advancePart() {
    startPart(partIdx + 1);
  }

  function loadChapterData(data, startPartId = null) {
    if (!data || !Array.isArray(data.parts) || data.parts.length === 0) return false;
    chapter = data;
    active = true;
    let idx = 0;
    const targetId = startPartId || data.startPart;
    if (targetId) {
      const found = data.parts.findIndex(p => p.id === targetId);
      if (found >= 0) idx = found;
    }
    startPart(idx);
    return true;
  }

  async function loadChapterUrl(url, startPartId = null) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      return loadChapterData(data, startPartId);
    } catch (e) {
      if (GTA.HUD && GTA.HUD.showToast) GTA.HUD.showToast('FAILED TO LOAD STORY JSON', 3.0);
      return false;
    }
  }

  function jumpToPart(partId) {
    if (!chapter || !Array.isArray(chapter.parts)) return false;
    const idx = chapter.parts.findIndex(p => p.id === partId);
    if (idx < 0) return false;
    active = true;
    startPart(idx);
    return true;
  }

  function stop() {
    active = false;
    partIdx = -1;
    clearActors();
    clearMissionVisuals();
    hideBlackout();
    if (GTA.Audio && GTA.Audio.setStoryAudioMix) {
      GTA.Audio.setStoryAudioMix(false);
    }
  }

  function update(dt, player) {
    if (!active || !chapter || partIdx < 0) return;
    const part = chapter.parts[partIdx];
    if (!part) return;
    partTimer += dt;

    for (const a of actors) {
      if (a.rig && GTA.Character && GTA.Character.updateAnimation) {
        const isDead = a.anim === 'dead';
        const isRun = a.anim === 'run';
        const isWalk = a.anim === 'walk';
        const isAim = a.anim === 'aim';
        GTA.Character.updateAnimation(a.rig, dt, {
          state: isDead ? 'dead' : (a.anim === 'talk' ? 'talk' : 'idle'),
          speed: isRun ? 6.5 : (isWalk ? 2.8 : 0),
          aiming: isAim,
          weapon: isAim ? 'pistol' : 'fists',
          grounded: true
        });
      }
    }

    if (part.type === 'cut_to_black') {
      if (partTimer >= (part.duration || 3.5)) advancePart();
      return;
    }

    if (part.type === 'cutscene') {
      if (Array.isArray(part.sfx)) {
        part.sfx.forEach((s, i) => {
          if (!firedSfx.has(i) && partTimer >= (s.at || 0)) {
            firedSfx.add(i);
            triggerSfx(s.kind);
          }
        });
      }
      if (Array.isArray(part.dialogue)) {
        part.dialogue.forEach((d, i) => {
          if (!firedDialogue.has(i) && partTimer >= (d.at || 0)) {
            firedDialogue.add(i);
            if (GTA.HUD) GTA.HUD.showDialogue(d.text, d.dur || 3.4, { speaker: d.speaker, voice: d.voice });
          }
        });
      }
      if (partTimer >= (part.duration || 6.0)) advancePart();
      return;
    }

    if (part.type === 'mission' && part.goal && player) {
      if (missionRing) missionRing.rotation.y += dt * 1.8;
      const g = part.goal;
      if (g.kind === 'reach') {
        const d = Math.hypot(player.x - (g.x || 0), player.z - (g.z || 0));
        if (d <= (g.radius || 18)) advancePart();
      } else if (g.kind === 'rob_bank') {
        if ((player.cash || 0) > startCash) advancePart();
      } else if (g.kind === 'lose_wanted') {
        const stars = gameApi.getWantedStars ? gameApi.getWantedStars() : 0;
        if (stars === 0 && partTimer > 2.0) advancePart();
      } else if (g.kind === 'survive') {
        if (partTimer >= (g.duration || 10.0)) advancePart();
      }
    }
  }

  function isCutscene() {
    if (!active || !chapter || partIdx < 0) return false;
    const p = chapter.parts[partIdx];
    return p && (p.type === 'cutscene' || p.type === 'cut_to_black');
  }

  function getCameraOverride() {
    if (!active || !chapter || partIdx < 0) return null;
    const p = chapter.parts[partIdx];
    return (p && p.type === 'cutscene' && p.camera) ? p.camera : null;
  }

  return {
    init,
    loadChapterUrl,
    loadChapterData,
    jumpToPart,
    advancePart,
    stop,
    update,
    isActive: () => active,
    isCutscene,
    getCameraOverride,
    getCurrentPart: () => (chapter && partIdx >= 0 ? chapter.parts[partIdx] : null),
    getChapter: () => chapter
  };
})();
