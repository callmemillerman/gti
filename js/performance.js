// Optional live performance panel. CPU timings include any driver stalls
// during submission, not the GPU's asynchronous execution time.
window.GTA = window.GTA || {};
GTA.Performance = (() => {
  let panel,enabled=false,frames=0,elapsed=0,last=0,stamp=0;
  const totals=Object.create(null);
  const counts={vehicles:0,pairs:0,poses:0,batched:0};
  function init(renderer) {
    renderer.info.autoReset=false;
    panel=document.createElement('pre');
    panel.style.cssText='position:fixed;left:14px;top:14px;margin:0;z-index:9999;pointer-events:none;color:#eefbf6;background:#091319e8;border-left:3px solid #73efba;border-radius:5px;padding:10px 14px;font:600 12px/1.55 monospace';
    panel.hidden=true;
    document.body.appendChild(panel);
    window.addEventListener('keydown',e=>{
      if(e.code!=='F3' || e.repeat) return;
      e.preventDefault();
      enabled=!enabled;
      panel.hidden=!enabled;
      last=frames=elapsed=0;
      for (const key in totals) totals[key]=0;
    });
  }
  function begin(renderer,now) {
    renderer.info.reset();
    counts.vehicles=counts.pairs=counts.poses=counts.batched=0;
    if (!enabled) return;
    if (last) { elapsed+=now-last; frames++; }
    last=now;
    stamp=performance.now();
  }
  function mark(name) {
    if (!enabled || !frames) return;
    const now=performance.now();
    totals[name]=(totals[name]||0)+now-stamp;
    stamp=now;
  }
  function end(renderer) {
    if (!enabled) return;
    mark('Render CPU');
    if (elapsed<500) return;
    const r=renderer.info.render;
    const lines=[
      Math.round(1000*frames/elapsed)+' FPS   '+(elapsed/frames).toFixed(1)+' ms/frame   '+renderer.domElement.width+'×'+renderer.domElement.height,
      r.calls.toLocaleString()+' draws   '+r.triangles.toLocaleString()+' triangles',
      counts.vehicles+'/'+GTA.Vehicles.getList().length+' vehicle updates   '+counts.pairs+' pairs',
      counts.poses+' NPC poses   '+counts.batched+' instances'
    ];
    for (const name in totals) {
      lines.push(name.padEnd(16)+(totals[name]/frames).toFixed(2)+' ms');
      totals[name]=0;
    }
    panel.textContent=lines.join('\n');
    frames=elapsed=0;
  }
  let base=1, step=0, duration=0, samples=0, healthy=0;
  // Bound total pixels even on high-DPI or external displays.
  function pixelRatio(settings) {
    const scale=settings.resScale || 1;
    if (!settings.lightweight) return Math.max(.5, Math.min(devicePixelRatio || 1,2)*scale);
    return Math.min(scale,Math.sqrt(540000/(window.innerWidth*window.innerHeight)));
  }
  function resetResolution(pixelRatio) {
    base=pixelRatio;
    step=duration=samples=healthy=0;
  }
  function adjust(ms,settings) {
    if (!settings.adaptive || ms>250 || document.hidden || GTA.HUD.isAnyModalOpen()) return;
    duration+=ms;
    samples++;
    if (duration<(settings.lightweight?900:1500) || samples<10) return;
    const target=1000/Math.min(60,settings.maxFps || 60);
    const avg=duration/samples;
    duration=samples=0;
    const previous=step;
    healthy=avg<target*1.045 ? healthy+1 : 0;
    if (avg>target*(settings.lightweight?1.09:1.18)) step=Math.min(3,step+1);
    if (healthy>=(settings.lightweight?6:3)) {
      step=Math.max(0,step-1);
      healthy=0;
    }
    if (step!==previous) return Math.max(settings.lightweight?base*.7:.5,base*(1-step*.1));
  }
  return {pixelRatio,adjust,resetResolution,init,begin,mark,end,counts};
})();
