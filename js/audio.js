// Dual-Mode Audio Engine: Realistic Recorded CC0 SFX + Real Radio Music, with Live Toggle to Classic Web Audio Synth

window.GTA = window.GTA || {};

GTA.Audio = (function () {
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let sirenOsc = null;
  let sirenGain = null;
  let tireGain = null;
  let tireFilter = null;
  let radioGain = null;
  let radioInterval = null;
  let currentStation = 0; // 0 = OFF, 1 = West Coast Beats, 2 = Vice Synth 84, 3 = Highway Rock FM
  let radioStep = 0;
  let muted = false;
  let initialized = false;
  let style = 'realistic';

  // Realistic sample buffers & looping nodes
  const buffers = Object.create(null);
  let preloadStarted = false;
  let realEngineSrc = null;
  let realEngineKind = '';
  let realEngineGain = null;
  let realTireSrc = null;
  let realTireGain = null;
  let realSirenSrc = null;
  let realSirenGain = null;
  let radioAudioEl = null;

  const SFX_FILES = {
    pistol:       'assets/audio/sfx/pistol.ogg',
    smg:          'assets/audio/sfx/smg.ogg',
    rifle:        'assets/audio/sfx/rifle.ogg',
    shotgun:      'assets/audio/sfx/shotgun.ogg',
    rpg:          'assets/audio/sfx/rpg.ogg',
    explosion:    'assets/audio/sfx/explosion.ogg',
    crash:        'assets/audio/sfx/crash.ogg',
    punch:        'assets/audio/sfx/punch.ogg',
    hit:          'assets/audio/sfx/hit.ogg',
    door:         'assets/audio/sfx/door.ogg',
    pickup:       'assets/audio/sfx/pickup.ogg',
    horn:         'assets/audio/sfx/horn.ogg',
    horn_cop:     'assets/audio/sfx/horn_cop.ogg',
    engine_car:   'assets/audio/sfx/engine_car.ogg',
    engine_bike:  'assets/audio/sfx/engine_bike.mp3',
    engine_heli:  'assets/audio/sfx/engine_heli.ogg',
    engine_plane: 'assets/audio/sfx/engine_plane.ogg',
    engine_jet:   'assets/audio/sfx/engine_jet.ogg',
    tire_screech: 'assets/audio/sfx/tire_screech.ogg',
    siren:        'assets/audio/sfx/siren.mp3'
  };

  const STATIONS = [
    { name: 'RADIO OFF', bpm: 0, src: null },
    { name: 'WEST COAST BEATS', bpm: 94, src: 'assets/audio/music/west_coast_beats.mp3' },
    { name: 'VICE SYNTH 84', bpm: 118, src: 'assets/audio/music/vice_synth.mp3' },
    { name: 'HIGHWAY ROCK FM', bpm: 132, src: 'assets/audio/music/highway_rock.mp3' },
    // Official live MP3 feeds from https://www.181fm.com/links
    ...[
      ['power','Top 40'],['greatoldies','Classic Hits'],['oldschool','Old School Hip-Hop'],
      ['awesome80s','Awesome 80s'],['eagle','Classic Rock'],['energy98','Dance'],
      ['rnb','R&B'],['star90s','90s Hits'],['90salt','90s Alternative'],
      ['kickincountry','Country'],['rock','Rock'],['thebox','Hip-Hop'],
      ['70s','Super 70s'],['90sdance','90s Dance'],['soul','Soul'],
      ['hairband','Hair Metal'],['chilled','Chillout'],['blues','Blues'],
      ['yachtrock','Yacht Rock'],['bebop','Bebop Jazz'],['classical','Classical'],
      ['80srnb','80s R&B'],['buzz','Alternative'],['90scountry','90s Country']
    ].map(([slug,label])=>({name:'181.FM • '+label.toUpperCase(),live:true,
      src:'https://listen.181fm.com/181-'+slug+'_128k.mp3'}))
  ];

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
        reject(new Error('Failed to load audio bundle'));
      };
      (document.head || document.documentElement).appendChild(s);
    });
  }

  function decodeBuffer(key, arrayBuf) {
    if (!ctx || !arrayBuf) return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        ctx.decodeAudioData(
          arrayBuf.slice(0),
          (audioBuf) => {
            buffers[key] = audioBuf;
            resolve(audioBuf);
          },
          () => resolve(null)
        );
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function preloadBuffers() {
    if (preloadStarted || !ctx) return;
    preloadStarted = true;
    const keys = Object.keys(SFX_FILES);

    if (isFileProtocol()) {
      try {
        if (!window.__GTA_SFX) await loadScript('assets/audio_js/sfx_bundle.js');
        const map = window.__GTA_SFX;
        if (map) {
          for (const k of keys) {
            if (map[k]) {
              const ab = b64ToBuffer(map[k]);
              delete map[k];
              decodeBuffer(k, ab);
            }
          }
        }
      } catch (_) {}
      return;
    }

    for (const k of keys) {
      fetch(SFX_FILES[k])
        .then(r => (r.ok ? r.arrayBuffer() : null))
        .then(ab => { if (ab) return decodeBuffer(k, ab); })
        .catch(() => {});
    }
  }

  function init() {
    if (initialized) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      if (style === 'realistic') preloadBuffers();
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.45;
      masterGain.connect(ctx.destination);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.85;
      sfxGain.connect(masterGain);

      // Continuous classic vehicle engine nodes
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 380;

      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;

      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'triangle';
      engineOsc2.frequency.value = 110;

      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(masterGain);
      engineOsc.start();
      engineOsc2.start();

      // Classic tire screech noise loop
      const bufSize = ctx.sampleRate * 1.5;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 1400;
      tireFilter.Q.value = 5;

      tireGain = ctx.createGain();
      tireGain.gain.value = 0;
      noiseSrc.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(masterGain);
      noiseSrc.start();

      // Classic police siren node
      sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 650;
      sirenOsc.connect(sirenGain);
      sirenGain.connect(masterGain);
      sirenOsc.start();

      // Realistic continuous loop gains
      realEngineGain = ctx.createGain();
      realEngineGain.gain.value = 0;
      realEngineGain.connect(masterGain);

      realTireGain = ctx.createGain();
      realTireGain.gain.value = 0;
      realTireGain.connect(masterGain);

      realSirenGain = ctx.createGain();
      realSirenGain.gain.value = 0;
      realSirenGain.connect(masterGain);

      // Classic synth radio bus
      radioGain = ctx.createGain();
      radioGain.gain.value = 0.22;
      radioGain.connect(masterGain);

      initialized = true;
      if (style === 'realistic') preloadBuffers();
    } catch (e) {
      // Ignore audio errors if blocked
    }
  }

  function ensureRadioEl() {
    if (!radioAudioEl) {
      radioAudioEl = new Audio();
      radioAudioEl.loop = true;
      radioAudioEl.preload = 'auto';
      radioAudioEl.volume = muted ? 0 : 0.34;
    }
    return radioAudioEl;
  }

  function isRealistic() {
    return style === 'realistic';
  }

  function setStyle(nextStyle) {
    const clean = nextStyle === 'classic' ? 'classic' : 'realistic';
    const changed = style !== clean;
    style = clean;
    if (style === 'realistic' && initialized) preloadBuffers();
    if (changed) {
      if (realEngineGain && ctx) realEngineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      if (realTireGain && ctx) realTireGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      if (realSirenGain && ctx) realSirenGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      if (tireGain && ctx) tireGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      if (sirenGain && ctx) sirenGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      if (currentStation !== 0) startRadioLoop();
    }
    return style;
  }

  function playSample(key, vol = 0.55, rate = 1.0, rateJitter = 0.04) {
    if (!initialized || muted || style !== 'realistic') return false;
    const buf = buffers[key];
    if (!buf) return false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const jitter = rateJitter > 0 ? (1 + (Math.random() * 2 - 1) * rateJitter) : 1;
      src.playbackRate.value = Math.max(0.4, Math.min(2.2, rate * jitter));
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(g);
      g.connect(sfxGain);
      src.start(ctx.currentTime);
      return true;
    } catch (_) {
      return false;
    }
  }

  function stopRealEngineLoop() {
    if (realEngineSrc) {
      try { realEngineSrc.stop(); } catch (_) {}
      realEngineSrc = null;
      realEngineKind = '';
    }
  }

  function updateEngine(active, speedNorm, kind, tireSlip) {
    if (!initialized || muted) {
      if (engineGain) engineGain.gain.value = 0;
      if (tireGain) tireGain.gain.value = 0;
      if (realEngineGain) realEngineGain.gain.value = 0;
      if (realTireGain) realTireGain.gain.value = 0;
      return;
    }
    const now = ctx.currentTime;
    if (!active) {
      engineGain.gain.setTargetAtTime(0, now, 0.08);
      tireGain.gain.setTargetAtTime(0, now, 0.06);
      if (realEngineGain) realEngineGain.gain.setTargetAtTime(0, now, 0.08);
      if (realTireGain) realTireGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const engKey = kind === 'bike' ? 'engine_bike'
      : (kind === 'heli' ? 'engine_heli'
      : (kind === 'jet' ? 'engine_jet'
      : (kind === 'plane' ? 'engine_plane' : 'engine_car')));

    if (style === 'realistic' && buffers[engKey]) {
      engineGain.gain.setTargetAtTime(0, now, 0.05);
      if (!realEngineSrc || realEngineKind !== engKey) {
        stopRealEngineLoop();
        const src = ctx.createBufferSource();
        src.buffer = buffers[engKey];
        src.loop = true;
        src.connect(realEngineGain);
        src.start(now);
        realEngineSrc = src;
        realEngineKind = engKey;
      }
      const baseRate = kind === 'heli' ? 0.72 : (kind === 'jet' ? 0.78 : (kind === 'plane' ? 0.72 : 0.78));
      const spanRate = kind === 'heli' ? 0.45 : (kind === 'jet' ? 0.62 : 0.85);
      realEngineSrc.playbackRate.setTargetAtTime(baseRate + speedNorm * spanRate, now, 0.06);
      const baseVol = kind === 'heli' ? 0.34 : (kind === 'jet' ? 0.32 : 0.28);
      realEngineGain.gain.setTargetAtTime(baseVol + speedNorm * 0.16, now, 0.06);

      if (buffers.tire_screech) {
        tireGain.gain.setTargetAtTime(0, now, 0.04);
        if (!realTireSrc) {
          const tSrc = ctx.createBufferSource();
          tSrc.buffer = buffers.tire_screech;
          tSrc.loop = true;
          tSrc.connect(realTireGain);
          tSrc.start(now);
          realTireSrc = tSrc;
        }
        const screech = Math.min(0.32, Math.max(0, tireSlip * 0.32));
        realTireGain.gain.setTargetAtTime(screech, now, 0.04);
        return;
      }
    } else if (realEngineGain) {
      realEngineGain.gain.setTargetAtTime(0, now, 0.05);
      if (realTireGain) realTireGain.gain.setTargetAtTime(0, now, 0.05);
    }

    // Classic Procedural Engine Fallback
    let baseFreq = 48;
    let targetVol = 0.14;
    if (kind === 'bike') {
      baseFreq = 68;
      engineOsc.type = 'sawtooth';
      targetVol = 0.15;
    } else if (kind === 'heli') {
      baseFreq = 22;
      engineOsc.type = 'square';
      targetVol = 0.18;
    } else if (kind === 'plane' || kind === 'jet') {
      baseFreq = kind === 'jet' ? 110 : 75;
      engineOsc.type = 'sawtooth';
      targetVol = 0.16;
    } else {
      engineOsc.type = 'sawtooth';
    }
    const freq = baseFreq + speedNorm * (kind === 'heli' ? 28 : 135);
    engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
    engineOsc2.frequency.setTargetAtTime(freq * (kind === 'heli' ? 2.0 : 1.5), now, 0.05);
    engineGain.gain.setTargetAtTime(targetVol + speedNorm * 0.08, now, 0.06);

    const screech = Math.min(0.22, Math.max(0, tireSlip * 0.22));
    tireGain.gain.setTargetAtTime(screech, now, 0.04);
  }

  function updateSiren(active, time) {
    if (!initialized || muted) return;
    const now = ctx.currentTime;
    if (!active) {
      sirenGain.gain.setTargetAtTime(0, now, 0.08);
      if (realSirenGain) realSirenGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    if (style === 'realistic' && buffers.siren) {
      sirenGain.gain.setTargetAtTime(0, now, 0.05);
      if (!realSirenSrc) {
        const sSrc = ctx.createBufferSource();
        sSrc.buffer = buffers.siren;
        sSrc.loop = true;
        sSrc.connect(realSirenGain);
        sSrc.start(now);
        realSirenSrc = sSrc;
      }
      realSirenGain.gain.setTargetAtTime(0.22, now, 0.06);
      return;
    }
    if (realSirenGain) realSirenGain.gain.setTargetAtTime(0, now, 0.05);
    const freq = 660 + Math.sin(time * 7.0) * 230;
    sirenOsc.frequency.setTargetAtTime(freq, now, 0.03);
    sirenGain.gain.setTargetAtTime(0.08, now, 0.05);
  }

  function playTone(freq, dur, type = 'sine', vol = 0.2, freqEnd = null, dest = null) {
    if (!initialized || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(dest || masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playNoise(dur, filterFreq = 800, vol = 0.25, filterType = 'lowpass') {
    if (!initialized || muted) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(filterFreq, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filt);
    filt.connect(g);
    g.connect(masterGain);
    src.start(now);
  }

  function playPunch() {
    init();
    if (playSample('punch', 0.55, 1.0, 0.08)) return;
    playTone(150, 0.11, 'triangle', 0.28, 45);
    playNoise(0.09, 600, 0.18, 'lowpass');
  }

  function playHit() {
    init();
    if (playSample('hit', 0.45, 1.0, 0.08)) return;
    playTone(130, 0.09, 'triangle', 0.22, 40);
    playNoise(0.07, 700, 0.16, 'lowpass');
  }

  function playGunshot(weapon) {
    init();
    const key = weapon === 'rpg' ? 'rpg'
      : (weapon === 'shotgun' ? 'shotgun'
      : (weapon === 'smg' ? 'smg'
      : ((weapon === 'rifle' || weapon === 'sniper') ? 'rifle' : 'pistol')));
    const rate = weapon === 'sniper' ? 0.85 : 1.0;
    const vol = weapon === 'rpg' ? 0.72 : (weapon === 'shotgun' ? 0.65 : 0.56);
    if (playSample(key, vol, rate, 0.05)) return;

    if (weapon === 'rpg') {
      playNoise(0.45, 500, 0.35, 'lowpass');
      playTone(120, 0.4, 'sawtooth', 0.25, 35);
    } else if (weapon === 'rifle' || weapon === 'smg') {
      playNoise(0.11, 2200, 0.28, 'bandpass');
      playTone(220, 0.08, 'square', 0.18, 55);
    } else {
      playNoise(0.14, 1800, 0.32, 'bandpass');
      playTone(280, 0.1, 'sawtooth', 0.22, 60);
    }
  }

  function playExplosion() {
    init();
    if (playSample('explosion', 0.85, 1.0, 0.06)) return;
    playNoise(0.95, 360, 0.55, 'lowpass');
    playTone(90, 0.75, 'sawtooth', 0.42, 22);
  }

  function playCrash(intensity = 0.5) {
    init();
    const v = Math.min(0.8, Math.max(0.16, intensity * 0.68));
    if (playSample('crash', v, 1.0, 0.09)) return;
    const cv = Math.min(0.45, Math.max(0.08, intensity * 0.4));
    playNoise(0.22, 550, cv, 'lowpass');
    playTone(110, 0.15, 'square', cv * 0.5, 40);
  }

  function playHorn(isCop = false) {
    init();
    if (playSample(isCop ? 'horn_cop' : 'horn', 0.48, 1.0, 0.02)) return;
    if (isCop) {
      playTone(720, 0.14, 'square', 0.16, 860);
    } else {
      playTone(340, 0.24, 'sawtooth', 0.15);
      playTone(425, 0.24, 'sawtooth', 0.12);
    }
  }

  function playPickup() {
    init();
    if (playSample('pickup', 0.5, 1.0, 0.02)) return;
    playTone(587, 0.09, 'sine', 0.18);
    setTimeout(() => playTone(880, 0.14, 'sine', 0.18), 70);
  }

  function playDoor() {
    init();
    if (playSample('door', 0.52, 1.0, 0.04)) return;
    playTone(240, 0.12, 'triangle', 0.18, 160);
  }

  const DIALOGUE_VOICES = {
    swat:     { freq: 132, spread: 24, type: 'sawtooth', dur: 0.042, vol: 0.12, filter: 680 },
    military: { freq: 158, spread: 26, type: 'square',   dur: 0.038, vol: 0.11, filter: 820 },
    cop:      { freq: 196, spread: 30, type: 'square',   dur: 0.036, vol: 0.11, filter: 980 },
    radio:    { freq: 560, spread: 95, type: 'square',   dur: 0.028, vol: 0.085, filter: 1850 },
    teller:   { freq: 410, spread: 65, type: 'triangle', dur: 0.036, vol: 0.15, filter: 1950 },
    clerk:    { freq: 340, spread: 52, type: 'square',   dur: 0.034, vol: 0.10, filter: 1450 },
    civ_f:    { freq: 430, spread: 60, type: 'triangle', dur: 0.036, vol: 0.15, filter: 2050 },
    civ:      { freq: 275, spread: 46, type: 'square',   dur: 0.034, vol: 0.10, filter: 1350 }
  };

  function playDialogueBlip(voice = 'civ', ch = 'a') {
    if (!ctx) init();
    if (!initialized || muted || !ctx) return;
    const cfg = DIALOGUE_VOICES[voice] || DIALOGUE_VOICES.civ;
    const code = ch ? ch.charCodeAt(0) : 65;
    const pitchFactor = ((code % 9) / 8 - 0.5) * 0.9 + (Math.random() - 0.5) * 0.35;
    const freq = Math.max(70, cfg.freq + pitchFactor * cfg.spread);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = cfg.type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(55, freq * 0.94), now + cfg.dur);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cfg.filter, now);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(cfg.vol, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + cfg.dur);

    osc.connect(filt);
    filt.connect(g);
    g.connect(sfxGain || masterGain);

    osc.start(now);
    osc.stop(now + cfg.dur + 0.015);
  }

  let tuneTimeout, tuneId=0;
  function stopRadio() {
    ++tuneId;
    clearTimeout(tuneTimeout);
    if (radioInterval) {
      clearInterval(radioInterval);
      radioInterval = null;
    }
    if (radioAudioEl) {
      radioAudioEl.onerror=radioAudioEl.onplaying=radioAudioEl.onended=null;
      radioAudioEl.pause();
      radioAudioEl.removeAttribute('src');
      radioAudioEl.load();
      radioAudioEl=null;
    }
  }

  function nextRadioStation(direction=1) {
    init();
    // Keep story cue indices 1–3 stable while putting live music first.
    const order=[0,...STATIONS.slice(4).map((_,i)=>i+4),1,2,3];
    currentStation=order[(order.indexOf(currentStation)+direction+order.length)%order.length];
    startRadioLoop();
    return STATIONS[currentStation].name;
  }

  function setRadioOff() {
    currentStation = 0;
    stopRadio();
  }

  function setStoryAudioMix(active, trackName = null) {
    init();
    if (sfxGain && ctx) {
      sfxGain.gain.setTargetAtTime(active ? 0.34 : 0.85, ctx.currentTime, 0.08);
    }
    if (radioAudioEl) {
      radioAudioEl.volume = muted ? 0 : (active ? 0.44 : 0.34);
    }
    if (trackName !== null && trackName !== undefined) {
      const map = { off: 0, west_coast: 1, vice_synth: 2, highway_rock: 3 };
      const idx = typeof trackName === 'number' ? trackName : (map[trackName] ?? 1);
      if (idx === 0) {
        setRadioOff();
      } else if (currentStation !== idx) {
        currentStation = idx;
        startRadioLoop();
      }
    }
  }

  function getStationName() {
    return STATIONS[currentStation].name;
  }

  function startRadioLoop() {
    stopRadio();
    if (currentStation === 0) return;
    const st = STATIONS[currentStation];

    if (st.live) {
      const el=ensureRadioEl(), id=tuneId;
      el.loop=false;
      const fallback=()=>{
        if(id!==tuneId)return;
        currentStation=1+(currentStation-4)%3;
        startRadioLoop();
        GTA.HUD?.showToast('LIVE RADIO UNAVAILABLE • '+getStationName(),3);
      };
      el.onerror=el.onended=fallback;
      el.onplaying=()=>{if(id===tuneId)clearTimeout(tuneTimeout)};
      tuneTimeout=setTimeout(fallback,12000);
      el.src=st.src;
      el.play()?.catch(fallback);
      return;
    }
    if (style === 'realistic' && st.src) {
      const el = ensureRadioEl();
      if (!el.src || !el.src.endsWith(st.src)) {
        el.src = st.src;
        el.currentTime = 0;
      }
      el.volume = muted ? 0 : 0.34;
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
      return;
    }

    if (!initialized) return;
    const stepMs = (60 / st.bpm / 2) * 1000;
    radioStep = 0;
    radioInterval = setInterval(() => {
      if (!initialized || muted || currentStation === 0) return;
      const s = radioStep % 16;
      if (currentStation === 1) {
        // West Coast G-Funk groove
        if (s % 4 === 0) playTone(62, 0.14, 'sine', 0.35, 32, radioGain);
        if (s === 4 || s === 12) playNoise(0.08, 1600, 0.22, 'highpass');
        const bass = [55, 0, 55, 65, 73, 0, 65, 55, 55, 0, 82, 0, 73, 0, 65, 62][s];
        if (bass) playTone(bass, 0.16, 'sawtooth', 0.16, null, radioGain);
        if (s % 8 === 0 || s === 6) playTone(523 + (s * 20), 0.22, 'sine', 0.1, null, radioGain);
      } else if (currentStation === 2) {
        // Vice Synthwave
        if (s % 4 === 0) playTone(75, 0.12, 'sine', 0.32, 35, radioGain);
        if (s === 4 || s === 12) playNoise(0.1, 2200, 0.18, 'bandpass');
        const arp = [110, 130.8, 164.8, 196, 110, 130.8, 164.8, 220, 98, 123.5, 146.8, 196, 87.3, 110, 130.8, 174.6][s];
        playTone(arp, 0.13, 'sawtooth', 0.14, null, radioGain);
      } else if (currentStation === 3) {
        // Highway Rock
        if (s % 2 === 0) playTone(70, 0.08, 'sine', 0.25, 35, radioGain);
        if (s === 4 || s === 12) playNoise(0.11, 1400, 0.22, 'bandpass');
        const riff = [110, 110, 130.8, 146.8, 110, 0, 164.8, 146.8, 110, 110, 130.8, 146.8, 196, 164.8, 146.8, 130.8][s];
        if (riff) playTone(riff, 0.13, 'square', 0.11, null, radioGain);
      }
      radioStep++;
    }, stepMs);
  }

  function toggleMute() {
    muted = !muted;
    if (masterGain) masterGain.gain.value = muted ? 0 : 0.45;
    if (radioAudioEl) radioAudioEl.volume = muted ? 0 : 0.34;
    return muted;
  }

  return {
    init,
    setStyle,
    getStyle: () => style,
    isRealistic,
    hasBuffer: (k) => !!buffers[k],
    getBufferCount: () => Object.keys(buffers).length,
    updateEngine,
    updateSiren,
    playPunch,
    playHit,
    playGunshot,
    playExplosion,
    playCrash,
    playHorn,
    playPickup,
    playDoor,
    playDialogueBlip,
    nextRadioStation,
    setRadioOff,
    setStoryAudioMix,
    getStationName,
    toggleMute
  };
})();
