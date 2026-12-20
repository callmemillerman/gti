// High-Resolution Procedural PBR Textures (Albedo + Bump + Roughness + Metalness + Emissive)
// Designed for GTA V Los Santos architectural, asphalt, concrete, and coastal realism

window.GTA = window.GTA || {};

GTA.Textures = (function () {
  const cache = {};

  function markSRGB(tex) {
    if (!tex) return tex;
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function makeCanvas(w, h, drawFn, repeat = true, isSRGB = true) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    tex.anisotropy = 8;
    if (isSRGB) markSRGB(tex);
    return tex;
  }

  // Periodic noise keeps adjoining pieces of road and lawn continuous.
  function surfaceNoise(size, cells) {
    const grid = Float32Array.from({length: cells * cells}, () => Math.random() - 0.5);
    const at = (x, y) => grid[(y % cells) * cells + x % cells];
    return (x, y) => {
      x *= cells / size;
      y *= cells / size;
      const a = Math.floor(x), b = Math.floor(y);
      const u = x - a, v = y - b;
      return (at(a,b) * (1-u) + at(a+1,b) * u) * (1-v)
           + (at(a,b+1) * (1-u) + at(a+1,b+1) * u) * v;
    };
  }

  function makeAsphaltCanvases(size) {
    const cCol = document.createElement('canvas'); cCol.width = size; cCol.height = size;
    const cRough = document.createElement('canvas'); cRough.width = size; cRough.height = size;
    const cBump = document.createElement('canvas'); cBump.width = size; cBump.height = size;

    const ctxC = cCol.getContext('2d');
    const ctxR = cRough.getContext('2d');
    const ctxB = cBump.getContext('2d');

    const broad = surfaceNoise(size, 7), fine = surfaceNoise(size, 46);
    const layers = [ctxC, ctxR, ctxB].map(ctx => ctx.createImageData(size, size));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const wear = broad(x,y) * 19 + fine(x,y) * 13;
      const stone = Math.random() - 0.5;
      const shade = 53 + wear + stone * 30;
      layers[0].data.set([shade, shade+1, shade+3, 255], i);
      const rough = 205 + wear + stone * 32, height = 128 + stone * 92;
      layers[1].data.set([rough, rough, rough, 255], i);
      layers[2].data.set([height, height, height, 255], i);
    }
    [ctxC, ctxR, ctxB].forEach((ctx,i) => ctx.putImageData(layers[i],0,0));

    // Polished rubber-sheen tire tracks along each lane
    for (const lx of [0.16, 0.34, 0.66, 0.84]) {
      const grad = ctxC.createLinearGradient(size * (lx - 0.05), 0, size * (lx + 0.05), 0);
      grad.addColorStop(0, 'rgba(12,14,18,0)');
      grad.addColorStop(0.5, 'rgba(12,14,18,0.28)');
      grad.addColorStop(1, 'rgba(12,14,18,0)');
      ctxC.fillStyle = grad;
      ctxC.fillRect(size * (lx - 0.05), 0, size * 0.10, size);

      const rGrad = ctxR.createLinearGradient(size * (lx - 0.05), 0, size * (lx + 0.05), 0);
      rGrad.addColorStop(0, 'rgba(95,95,95,0)');
      rGrad.addColorStop(0.5, 'rgba(95,95,95,0.65)');
      rGrad.addColorStop(1, 'rgba(95,95,95,0)');
      ctxR.fillStyle = rGrad;
      ctxR.fillRect(size * (lx - 0.05), 0, size * 0.10, size);
    }

    // Subtle dark tar-sealant cracks
    ctxC.strokeStyle = 'rgba(10, 12, 15, 0.62)';
    ctxR.strokeStyle = '#404040';
    ctxB.strokeStyle = '#505050';
    for (let cr = 0; cr < 7; cr++) {
      let cx = Math.random() * size;
      let cy = Math.random() * size;
      for (const c of [ctxC, ctxR, ctxB]) { c.beginPath(); c.moveTo(cx, cy); c.lineWidth = 1.4; }
      for (let seg = 0; seg < 6; seg++) {
        cx += (Math.random() - 0.5) * 44;
        cy += (Math.random() - 0.3) * 44;
        ctxC.lineTo(cx, cy);
        ctxR.lineTo(cx, cy);
        ctxB.lineTo(cx, cy);
      }
      ctxC.stroke(); ctxR.stroke(); ctxB.stroke();
    }

    return { cCol, cRough, cBump, ctxC, ctxR, ctxB };
  }

  function wrapRoadMaps(obj, repeat = true) {
    const map = new THREE.CanvasTexture(obj.cCol);
    const roughnessMap = new THREE.CanvasTexture(obj.cRough);
    const bumpMap = new THREE.CanvasTexture(obj.cBump);
    for (const t of [map, roughnessMap, bumpMap]) {
      if (repeat) {
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
      }
      t.anisotropy = 8;
    }
    markSRGB(map);
    return { map, roughnessMap, bumpMap };
  }

  function getRoadStraightMaps() {
    if (cache.roadStraightMaps) return cache.roadStraightMaps;
    const size = 512;
    const base = makeAsphaltCanvases(size);
    const { ctxC, ctxR } = base;

    // Weathered Los Santos center double yellow lines
    ctxC.fillStyle = '#cf9e24';
    ctxC.fillRect(size * 0.484, 0, 6, size);
    ctxC.fillRect(size * 0.508, 0, 6, size);
    ctxR.fillStyle = '#a8a8a8';
    ctxR.fillRect(size * 0.484, 0, 6, size);
    ctxR.fillRect(size * 0.508, 0, 6, size);

    // Dashed lane dividers
    ctxC.fillStyle = '#cfd6de';
    for (let y = 16; y < size; y += 64) {
      ctxC.fillRect(size * 0.25, y, 5, 32);
      ctxC.fillRect(size * 0.75, y, 5, 32);
    }

    // Crisp shoulder edge lines + subtle gutter darkening
    const gL = ctxC.createLinearGradient(0, 0, 26, 0);
    gL.addColorStop(0, 'rgba(8,10,13,0.45)');
    gL.addColorStop(1, 'rgba(8,10,13,0)');
    ctxC.fillStyle = gL;
    ctxC.fillRect(0, 0, 26, size);
    const gR = ctxC.createLinearGradient(size, 0, size - 26, 0);
    gR.addColorStop(0, 'rgba(8,10,13,0.45)');
    gR.addColorStop(1, 'rgba(8,10,13,0)');
    ctxC.fillStyle = gR;
    ctxC.fillRect(size - 26, 0, 26, size);

    ctxC.fillStyle = '#b9c2cc';
    ctxC.fillRect(14, 0, 6, size);
    ctxC.fillRect(size - 20, 0, 6, size);

    cache.roadStraightMaps = wrapRoadMaps(base, true);
    return cache.roadStraightMaps;
  }

  function getRoadStraight() {
    return getRoadStraightMaps().map;
  }

  function getRoadIntersectionMaps() {
    if (cache.roadIntersectionMaps) return cache.roadIntersectionMaps;
    const size = 512;
    const base = makeAsphaltCanvases(size);
    const { ctxC, ctxR } = base;

    // Crosswalks with weathered concrete-paint contrast
    ctxC.fillStyle = '#dce2e8';
    ctxR.fillStyle = '#bdbdbd';
    const stripeW = 18;
    const stripeL = 42;
    for (let p = 52; p < size - 52; p += 38) {
      ctxC.fillRect(p, 16, stripeW, stripeL);
      ctxC.fillRect(p, size - 16 - stripeL, stripeW, stripeL);
      ctxC.fillRect(16, p, stripeL, stripeW);
      ctxC.fillRect(size - 16 - stripeL, p, stripeL, stripeW);
      ctxR.fillRect(p, 16, stripeW, stripeL);
      ctxR.fillRect(p, size - 16 - stripeL, stripeW, stripeL);
      ctxR.fillRect(16, p, stripeL, stripeW);
      ctxR.fillRect(size - 16 - stripeL, p, stripeL, stripeW);
    }

    // Stop lines
    ctxC.fillStyle = '#e5e9ee';
    ctxC.fillRect(size * 0.52, size - 10, size * 0.42, 8);
    ctxC.fillRect(size * 0.06, 2, size * 0.42, 8);
    ctxC.fillRect(2, size * 0.52, 8, size * 0.42);
    ctxC.fillRect(size - 10, size * 0.06, 8, size * 0.42);

    cache.roadIntersectionMaps = wrapRoadMaps(base, false);
    return cache.roadIntersectionMaps;
  }

  function getRoadIntersection() {
    return getRoadIntersectionMaps().map;
  }

  function getAsphalt() {
    return getRoadStraight();
  }

  function getRunway() {
    if (cache.runway) return cache.runway;
    cache.runway = makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#1b1d22';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 12000; i++) {
        const v = 22 + Math.floor(Math.random() * 24);
        ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // Skid marks along touchdown zone
      ctx.fillStyle = 'rgba(8, 9, 12, 0.35)';
      ctx.fillRect(w * 0.38, 0, w * 0.24, h);
      ctx.fillStyle = '#dfe5ec';
      for (let y = 20; y < h; y += 84) {
        ctx.fillRect(w * 0.482, y, 16, 44);
      }
      ctx.fillStyle = '#cfd5dc';
      ctx.fillRect(12, 0, 8, h);
      ctx.fillRect(w - 20, 0, 8, h);
    });
    return cache.runway;
  }

  function getSpeedSign(mph = 35) {
    const key = 'sign_speed_' + mph;
    if (cache[key]) return cache[key];
    cache[key] = makeCanvas(128, 160, (ctx, w, h) => {
      ctx.fillStyle = '#eef2f6';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 22px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('SPEED', w * 0.5, 36);
      ctx.fillText('LIMIT', w * 0.5, 62);
      ctx.font = 'bold 58px Impact, Arial Black';
      ctx.fillText(String(mph), w * 0.5, 128);
    }, false);
    return cache[key];
  }

  function getStopSign() {
    if (cache.stopSign) return cache.stopSign;
    cache.stopSign = makeCanvas(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px Impact, Arial Black';
      ctx.textAlign = 'center';
      ctx.fillText('STOP', w * 0.5, 76);
    }, false);
    return cache.stopSign;
  }

  function getBuildingFacadeMaps(styleIdx) {
    const key = 'facade_maps_' + styleIdx;
    if (cache[key]) return cache[key];
    // GTA V Downtown Los Santos muted realistic architectural stone, concrete & reflective dark curtain glass
    const palettes = [
      { wall: '#202b36', win: '#112130', winHi: '#2c4c66', trim: '#141a22', glassTower: true, litColors: ['#ffe494', '#ccefff', '#ffd275'] },
      { wall: '#663c32', win: '#17222b', winHi: '#2a4154', trim: '#3d221c', glassTower: false, litColors: ['#ffd984', '#ffedb3'] },
      { wall: '#8f8576', win: '#182530', winHi: '#2e485c', trim: '#595146', glassTower: false, litColors: ['#fff0b3', '#ffe099'] },
      { wall: '#a89f91', win: '#1a2836', winHi: '#344f66', trim: '#6b6357', glassTower: false, litColors: ['#ffe59e', '#fff5cc'] },
      { wall: '#323a42', win: '#14222d', winHi: '#2a4459', trim: '#1c2126', glassTower: true, litColors: ['#a6e3ff', '#ffe299'] },
      { wall: '#464d3e', win: '#161f1a', winHi: '#293b32', trim: '#292e24', glassTower: false, litColors: ['#d2e69c', '#ffe9a6'] }
    ];
    const p = palettes[styleIdx % palettes.length];
    const size = 512;

    const cCol = document.createElement('canvas'); cCol.width = size; cCol.height = size;
    const cRough = document.createElement('canvas'); cRough.width = size; cRough.height = size;
    const cMetal = document.createElement('canvas'); cMetal.width = size; cMetal.height = size;
    const cBump = document.createElement('canvas'); cBump.width = size; cBump.height = size;
    const cEm = document.createElement('canvas'); cEm.width = size; cEm.height = size;

    const ctxC = cCol.getContext('2d');
    const ctxR = cRough.getContext('2d');
    const ctxM = cMetal.getContext('2d');
    const ctxB = cBump.getContext('2d');
    const ctxE = cEm.getContext('2d');

    ctxC.fillStyle = p.wall;
    ctxC.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#e5e5e5'; // Matte stone/concrete walls (~0.90)
    ctxR.fillRect(0, 0, size, size);
    ctxM.fillStyle = '#141414'; // Low metalness on stone walls
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#d8d8d8'; // Raised wall/mullion plane
    ctxB.fillRect(0, 0, size, size);
    ctxE.fillStyle = '#000000';
    ctxE.fillRect(0, 0, size, size);

    // Architectural concrete / masonry weathering & stone texture
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctxC.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.055)';
      ctxC.fillRect(x, y, 5, 3);
      ctxB.fillStyle = Math.random() > 0.5 ? '#e4e4e4' : '#c6c6c6';
      ctxB.fillRect(x, y, 3, 2);
    }

    // Staggered brick courses or precast panel joints behind the window frames.
    if (!p.glassTower) {
      const brick = styleIdx===1;
      const dy=size/(brick ? 96 : 12), dx=size/(brick ? 32 : 8);
      for (let row=0;row*dy<size;row++) {
        const y=row*dy;
        ctxC.fillStyle=brick ? 'rgba(244,218,193,.21)' : 'rgba(30,22,17,.26)';
        ctxC.fillRect(0,y,size,brick ? 0.85 : 1.4);
        ctxB.fillStyle='#939393';
        ctxB.fillRect(0,y,size,1);
        for (let x=brick && row%2 ? dx/2 : 0;x<size;x+=dx) {
          ctxC.fillRect(x,y,1,dy);
          ctxB.fillRect(x,y,1,dy);
        }
      }
    }
    const cols = p.glassTower ? 6 : 4;
    const rows = 6;
    const padX = p.glassTower ? 8 : 18;
    const padY = p.glassTower ? 11 : 15;
    const cw = size / cols;
    const ch = size / rows;

    for (let r = 0; r < rows; r++) {
      // Concrete / steel floor spandrel & recessed shadow lip
      ctxC.fillStyle = p.trim;
      ctxC.fillRect(0, r * ch, size, 8);
      ctxC.fillStyle = 'rgba(0,0,0,0.28)';
      ctxC.fillRect(0, r * ch + 8, size, 4);
      ctxB.fillStyle = '#ffffff';
      ctxB.fillRect(0, r * ch, size, 7);

      for (let c = 0; c < cols; c++) {
        const wx = c * cw + padX;
        const wy = r * ch + padY;
        const ww = cw - padX * 2;
        const wh = ch - padY * 1.42;

        // Sill bevel
        if (!p.glassTower) {
          ctxC.fillStyle = 'rgba(255,255,255,0.10)';
          ctxC.fillRect(wx - 2, wy + wh + 1, ww + 4, 3);
        }

        // Deep realistic reflective tinted glass + subtle interior office depth & blinds
        const grad = ctxC.createLinearGradient(wx, wy, wx + ww * 0.7, wy + wh);
        grad.addColorStop(0, p.win);
        grad.addColorStop(0.45, p.winHi);
        grad.addColorStop(0.65, '#192a38');
        grad.addColorStop(1, p.win);
        ctxC.fillStyle = grad;
        ctxC.fillRect(wx, wy, ww, wh);

        // Subtle interior ceiling lights & Venetian blinds inside dark glass
        const roomTint = Math.random();
        if (roomTint < 0.45) {
          const drop = wh*(0.14+roomTint*1.6);
          ctxC.fillStyle = 'rgba(186, 192, 184, 0.39)';
          ctxC.fillRect(wx+2,wy+2,ww-4,drop);
          ctxC.fillStyle = 'rgba(5,10,16,0.32)';
          for (let y=3;y<drop;y+=3) ctxC.fillRect(wx+2,wy+y,ww-4,1);
        }
        ctxC.fillStyle = 'rgba(5, 10, 16, 0.28)';
        ctxC.fillRect(wx,wy,ww,5);
        ctxC.fillRect(wx,wy,4,wh);
        ctxC.fillStyle='rgba(225,231,227,0.3)';
        ctxC.fillRect(wx,wy+wh,ww,2);

        // Vertical anodized mullion
        ctxC.fillStyle = p.trim;
        ctxC.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        ctxC.strokeStyle = p.trim;
        ctxC.lineWidth = 3;
        ctxC.strokeRect(wx, wy, ww, wh);

        // Mirror-glossy metallic glass surface in roughnessMap & metalnessMap; recessed in bumpMap
        ctxR.fillStyle = roomTint<0.45 ? '#313131' : '#1b1b1b';
        ctxR.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        ctxM.fillStyle = p.glassTower ? '#aaaaaa' : '#737373';
        ctxM.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        ctxB.fillStyle = '#404040'; // recessed pane depth
        ctxB.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);

        ctxB.fillStyle='#eeeeee';
        ctxB.fillRect(wx+ww/2-2,wy,4,wh);
        ctxR.fillStyle='#666666';
        ctxR.fillRect(wx+ww/2-2,wy,4,wh);
        ctxM.fillStyle='#d8d8d8';
        ctxM.fillRect(wx+ww/2-2,wy,4,wh);

        // Dusk / Night illuminated office windows
        if (Math.random() < 0.24) {
          // Different room brightness, shadowed sills and partially drawn blinds.
          ctxE.globalAlpha = 0.25 + Math.random() * 0.75;
          ctxE.fillStyle = p.litColors[Math.floor(Math.random() * p.litColors.length)];
          ctxE.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
          ctxE.globalAlpha = 1;
          const shade = ctxE.createLinearGradient(0,wy,0,wy+wh);
          shade.addColorStop(0,'rgba(0,0,0,.08)');
          shade.addColorStop(1,'rgba(0,0,0,.56)');
          ctxE.fillStyle = shade;
          ctxE.fillRect(wx+3,wy+3,ww-6,wh-6);
          ctxE.fillStyle = 'rgba(0,0,0,.57)';
          if (roomTint<.45) ctxE.fillRect(wx+3,wy+3,ww-6,wh*(.14+roomTint*1.6));
          ctxE.fillRect(wx + ww * 0.5 - 2, wy + 3, 4, wh - 6);
        }
      }
    }

    const map = new THREE.CanvasTexture(cCol);
    const roughnessMap = new THREE.CanvasTexture(cRough);
    const metalnessMap = new THREE.CanvasTexture(cMetal);
    const bumpMap = new THREE.CanvasTexture(cBump);
    const emissiveMap = new THREE.CanvasTexture(cEm);
    for (const t of [map, roughnessMap, metalnessMap, bumpMap, emissiveMap]) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
    }
    markSRGB(map);
    markSRGB(emissiveMap);
    cache[key] = { bays: cols, map, roughnessMap, metalnessMap, bumpMap, emissiveMap };
    return cache[key];
  }

  function getBuildingFacade(styleIdx) {
    return getBuildingFacadeMaps(styleIdx).map;
  }

  function getSidewalkMaps() {
    if (cache.sidewalkMaps) return cache.sidewalkMaps;
    const size = 512;
    const cCol = document.createElement('canvas'); cCol.width = size; cCol.height = size;
    const cRough = document.createElement('canvas'); cRough.width = size; cRough.height = size;
    const cBump = document.createElement('canvas'); cBump.width = size; cBump.height = size;

    const ctxC = cCol.getContext('2d');
    const ctxR = cRough.getContext('2d');
    const ctxB = cBump.getContext('2d');

    ctxC.fillStyle = '#85827c';
    ctxC.fillRect(0, 0, size, size);
    ctxR.fillStyle = '#e0e0e0';
    ctxR.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#b0b0b0';
    ctxB.fillRect(0, 0, size, size);

    // Subtle tonal variation per concrete slab
    const step = 64;
    for (let sx = 0; sx < size; sx += step) {
      for (let sy = 0; sy < size; sy += step) {
        const shade = (Math.random() - 0.5) * 14;
        const r = Math.round(133 + shade);
        const g = Math.round(130 + shade);
        const b = Math.round(125 + shade);
        ctxC.fillStyle = `rgb(${r},${g},${b})`;
        ctxC.fillRect(sx + 1, sy + 1, step - 2, step - 2);
      }
    }

    // Fine brushed concrete aggregate & grime speckles
    for (let i = 0; i < 14000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const v = 104 + Math.floor(Math.random() * 44);
      ctxC.fillStyle = `rgb(${v + 3},${v + 1},${v - 2})`;
      ctxC.fillRect(x, y, 2, 1);
      const b = 140 + Math.floor(Math.random() * 50);
      ctxB.fillStyle = `rgb(${b},${b},${b})`;
      ctxB.fillRect(x, y, 2, 1);
    }

    // Expansion joints (recessed dark crevices)
    ctxC.strokeStyle = 'rgba(30, 35, 42, 0.52)';
    ctxB.strokeStyle = '#383838';
    ctxR.strokeStyle = '#f2f2f2';
    for (let p = 0; p < size; p += step) {
      for (const c of [ctxC, ctxB, ctxR]) {
        c.lineWidth = 2;
        c.beginPath(); c.moveTo(p, 0); c.lineTo(p, size); c.stroke();
        c.beginPath(); c.moveTo(0, p); c.lineTo(size, p); c.stroke();
      }
    }

    const map = new THREE.CanvasTexture(cCol);
    const roughnessMap = new THREE.CanvasTexture(cRough);
    const bumpMap = new THREE.CanvasTexture(cBump);
    for (const t of [map, roughnessMap, bumpMap]) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(16, 16);
      t.anisotropy = 8;
    }
    markSRGB(map);
    cache.sidewalkMaps = { map, roughnessMap, bumpMap };
    return cache.sidewalkMaps;
  }

  function getSidewalk() {
    return getSidewalkMaps().map;
  }

  function getGrass() {
    if (cache.grass) return cache.grass;
    cache.grass = makeCanvas(512, 512, (ctx, w, h) => {
      const patch = surfaceNoise(w, 5), tuft = surfaceNoise(w, 58);
      const pixels = ctx.createImageData(w,h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dry = patch(x,y), grain = tuft(x,y)*45 + (Math.random()-0.5)*62;
        pixels.data.set([77 + grain + dry*65, 87 + grain + dry*25, 43 + grain*0.7 + dry*29, 255], (y*w+x)*4);
      }
      ctx.putImageData(pixels,0,0);
      for (let i = 0; i < 38000; i++) {
        const x = Math.random()*w, y = Math.random()*h;
        ctx.strokeStyle = i%3 ? 'rgba(42,53,21,.48)' : 'rgba(176,169,95,.55)';
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.lineTo(x+Math.random()*5-2.5,y+Math.random()*5);
        ctx.stroke();
      }
    });
    return cache.grass;
  }

  function getSkyEnvMap() {
    if (cache.skyEnv) return cache.skyEnv;
    const tex = makeCanvas(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.0, '#2a62b0');
      g.addColorStop(0.36, '#7cbcf0');
      g.addColorStop(0.49, '#f7dfb8');
      g.addColorStop(0.52, '#3d4552');
      g.addColorStop(1.0, '#141922');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const sg = ctx.createRadialGradient(w * 0.32, h * 0.34, 3, w * 0.32, h * 0.34, 58);
      sg.addColorStop(0, 'rgba(255,254,240,1.0)');
      sg.addColorStop(0.4, 'rgba(255,235,190,0.65)');
      sg.addColorStop(1, 'rgba(255,220,160,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);
    }, false);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    cache.skyEnv = tex;
    return cache.skyEnv;
  }

  function getInteriorFloor(styleIdx) {
    const key = 'intfloor_' + styleIdx;
    if (cache[key]) return cache[key];
    cache[key] = makeCanvas(256, 256, (ctx, w, h) => {
      const styles = ['#6b4a2f', '#b8b4ac', '#3f4b5b', '#4d3b2d'];
      ctx.fillStyle = styles[styleIdx % styles.length];
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 4, 2);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 2;
      const step = styleIdx % 2 === 0 ? 32 : 64;
      for (let x = 0; x < w; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      if (styleIdx % 2 !== 0) {
        for (let y = 0; y < h; y += step) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
      }
    });
    return cache[key];
  }

  function getWater() {
    if (cache.water) return cache.water;
    cache.water = makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#0b3d5e';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2200; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(120,210,255,0.10)' : 'rgba(4,24,46,0.18)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 24 + Math.random() * 38, 3);
      }
    });
    return cache.water;
  }

  function getWaterBump() {
    if (cache.waterBump) return cache.waterBump;
    cache.waterBump = makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3600; i++) {
        const b = Math.random() > 0.5 ? 168 : 88;
        ctx.fillStyle = `rgba(${b},${b},${b},0.35)`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 18 + Math.random() * 34, 4);
      }
    }, true, false);
    return cache.waterBump;
  }

  function getSignBanner(text, bg = '#064e3b', fg = '#facc15') {
    const key = `banner_${text}_${bg}`;
    if (cache[key]) return cache[key];
    cache[key] = makeCanvas(256, 48, (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = fg;
      ctx.lineWidth = 3;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = fg;
      ctx.font = 'bold 26px Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w * 0.5, h * 0.54);
    }, false);
    return cache[key];
  }

  return {
    getAsphalt,
    getRoadStraight,
    getRoadStraightMaps,
    getRoadIntersection,
    getRoadIntersectionMaps,
    getRunway,
    getSpeedSign,
    getStopSign,
    getSignBanner,
    getBuildingFacade,
    getBuildingFacadeMaps,
    getSidewalk,
    getSidewalkMaps,
    getGrass,
    getSkyEnvMap,
    getInteriorFloor,
    getWater,
    getWaterBump
  };
})();
