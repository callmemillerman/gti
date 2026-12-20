// Host-authoritative co-op over PeerJS or a Python WebSocket relay.

window.GTA = window.GTA || {};

GTA.Coop = (function () {
  const M = GTA.Math;
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const PEER_PREFIX = 'gtai-coop-';

  let sceneRef = null;
  let peer = null;
  let mode = 'solo'; // 'solo' | 'hosting' | 'joined'
  let lobbyCode = '';
  let myPeerId = '';
  let hostConn = null; // when mode === 'joined'
  const clientConns = new Map(); // when mode === 'hosting': peerId -> DataConnection
  const remotePeers = new Map(); // peerId -> { id, name, isHost, state, rig, tagSprite, curX, curY, curZ, curYaw, vehId, lastSeen }
  const listeners = new Set();

  let displayName = loadDisplayName();
  let sendAccum = 0;
  let lastLocalDistrict = 'LOS SANTOS';
  let lastLocalPlayer = null;
  let connecting = false;
  let lastError = '';

  // The host assigns stable, lobby-local player numbers. A browser token
  // scoped to the join code lets a ban survive PeerJS reconnects.
  const bans=new Map(), chatLines=[];
  let nextNumber=1,chatInput,chatBox,chatFeed,fade,lastChat=-Infinity;
  const browserIds=new Map();
  function browserId(code) {
    const key='gti.room.'+code;
    if(!browserIds.has(key)){
      let id=window.crypto?.randomUUID?.() || genCode(24);
      try{
        id=window.localStorage.getItem(key)||id;
        window.localStorage.setItem(key,id);
      }catch{}
      browserIds.set(key,id);
    }
    return browserIds.get(key);
  }
  function showChat(){
    if(!chatBox)return;
    clearTimeout(fade);
    chatBox.hidden=false;
    chatFeed.textContent=chatLines.slice(chatInput.hidden?-4:-40).join('\n');
    chatFeed.scrollTop=chatFeed.scrollHeight;
    if(chatInput.hidden)fade=setTimeout(()=>{chatBox.hidden=true;},8000);
  }
  function line(text){
    chatLines.push(text);
    if(chatLines.length>40)chatLines.shift();
    showChat();
  }
  function closeChat(){
    if(!chatInput)return;
    chatInput.value='';
    chatInput.hidden=true;
    chatInput.blur();
    showChat();
  }
  function openChat(command){
    if(!chatInput||mode==='solo')return false;
    chatInput.hidden=false;
    chatInput.value=command?'/':'';
    showChat();
    chatInput.focus();
    return true;
  }
  function setupChat(){
    chatInput=document.getElementById?.('coop-chat-input');
    if(!chatInput)return;
    chatBox=document.getElementById('coop-chat');
    chatFeed=document.getElementById('coop-chat-feed');
    chatInput.onkeydown=e=>{
      e.stopPropagation();
      if(e.isComposing)return;
      if(e.key==='Enter'||e.key==='Escape'){
        e.preventDefault();
        if(e.key==='Enter')sendChat(chatInput.value);
        closeChat();
      }
    };
    chatInput.onblur=()=>{if(!chatInput.hidden)closeChat();};
  }
  function cleanText(value){
    return typeof value==='string'?value.slice(0,200).replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim():'';
  }
  function relayChat(rp,value){
    const text=cleanText(value);
    if(!text)return;
    const now=performance.now();
    if(rp && now-(rp.lastChat??-Infinity)<600)return;
    if(rp)rp.lastChat=now;
    if(rp?.muted){
      clientConns.get(rp.id)?.send({type:'chatLine',message:'You are muted by the host.'});
      return;
    }
    const label=rp?'#'+rp.number+' '+rp.name:'HOST '+displayName;
    const message=cleanText(label)+'  •  '+text;
    line(message);
    broadcastFromHost({type:'chatLine',message});
  }
  function applyAdmin(msg){
    const p=lastLocalPlayer;
    if(!p||p.dead||GTA.Space?.active)return;
    if(msg.action==='heal'){
      p.hp=p.maxHp||100;p.armor=100;
      GTA.HUD?.showToast('Health and armor restored');
    }else if(msg.action==='move'&&Number.isFinite(msg.x)&&Number.isFinite(msg.z)&&
      Math.abs(msg.x)<GTA.World.ISLAND_HALF&&Math.abs(msg.z)<GTA.World.ISLAND_HALF){
      GTA.Game?.cancelDoorTransition?.();
      if(GTA.Interiors.isActive())GTA.Interiors.exit(p,GTA.NPCs,true);
      GTA.SharedWorld.dismount(p);
      const y=GTA.World.getDriveHeight(msg.x,msg.z,msg.y);
      const safe=GTA.World.resolveBuildingCollision(msg.x,msg.z,y,.5);
      const x=safe.x??msg.x,z=safe.z??msg.z;
      Object.assign(p,{x,z,y:GTA.World.getDriveHeight(x,z,y)+.25,vx:0,vy:0,vz:0,
        tumbleTimer:0,parachuteOpen:false,grounded:false});
      GTA.HUD?.showToast('Teleported by host');
    }
  }
  function removeGuest(rp,ban){
    const link=clientConns.get(rp.id);
    if(!link)return;
    if(ban)bans.set(rp.number,{token:rp.token,id:rp.id,name:rp.name});
    // Revoke authority immediately, even if delivery of the notice fails.
    clientConns.delete(rp.id);
    destroyRemotePeer(rp.id);
    try{link.send({type:'removed',ban});}catch{}
    setTimeout(()=>link.close?.(),200);
    broadcastFromHost({type:'roster',players:buildHostRosterPayload()});
    notifyUI();
    line((ban?'Banned ':'Kicked ')+rp.name);
  }
  function command(text){
    const [op,arg,to]=text.toLowerCase().split(/\s+/);
    const host=mode==='hosting';
    const peers=[...remotePeers.values()];
    if(op==='/help')return line(host?
      '/players • /bring # • /goto # • /tp # # • /heal # • /mute # • /unmute # • /kick # • /ban # • /bans • /unban #':
      '/players • Shift+T to chat • Esc to close');
    if(op==='/players')return line(getRoster().map(p=>(p.isHost?'Host':p.number?'#'+p.number:'Guest')+' '+p.name).join('  ·  '));
    if(!host)return line('Only the host can run admin commands.');
    const number=s=>Number(s?.replace(/^#/,''));
    if(op==='/bans')return line([...bans].map(([n,b])=>'#'+n+' '+b.name).join(' · ')||'No active bans.');
    if(op==='/unban')return line(bans.delete(number(arg))?'Ban removed.':'Use /bans to find the number.');
    const find=s=>peers.find(r=>r.number===number(s));
    const rp=find(arg);
    if(!rp)return line('Use /players for player numbers or /help for commands.');
    if(op==='/kick'||op==='/ban')return removeGuest(rp,op==='/ban');
    if(op==='/mute'||op==='/unmute'){
      rp.muted=op==='/mute';
      return line(rp.name+(rp.muted?' muted.':' unmuted.'));
    }
    const link=clientConns.get(rp.id);
    if(!link?.open)return line('Player disconnected.');
    if(op==='/heal'){
      link.send({type:'admin',action:'heal'});
      return line('Sent health and armor to '+rp.name);
    }
    if(!['/tp','/goto','/bring'].includes(op))return line('Unknown command. Try /help.');
    const dest=op==='/bring'?lastLocalPlayer:op==='/goto'?rp.state:find(to)?.state;
    if(!dest||dest.dead||dest.room||!Number.isFinite(dest.x+dest.z)||
       (dest===lastLocalPlayer&&GTA.Interiors.isActive()))return line('Choose a live destination player outdoors.');
    const move={type:'admin',action:'move',x:dest.x+3,z:dest.z,y:dest.y};
    if(op==='/goto')applyAdmin(move);
    else link.send(move);
    line('Teleport requested.');
  }
  function sendChat(value){
    const text=cleanText(value);
    if(!text||mode==='solo')return;
    if(text.startsWith('/'))return command(text);
    if(mode==='hosting')return relayChat(null,text);
    if(performance.now()-lastChat<600)return line('Wait a moment before sending again.');
    lastChat=performance.now();
    if(hostConn?.open)hostConn.send({type:'chat',text});
  }

  function loadDisplayName() {
    try {
      const saved = window.localStorage && window.localStorage.getItem('gta_coop_name');
      if (saved && saved.trim()) return saved.trim().slice(0, 18);
    } catch (_) {}
    return 'Player-' + Math.floor(100 + Math.random() * 900);
  }

  function sanitizeName(raw) {
    const clean = String(raw || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 18);
    return clean || 'Player';
  }

  function setDisplayName(raw) {
    displayName = sanitizeName(raw);
    try {
      if (window.localStorage) window.localStorage.setItem('gta_coop_name', displayName);
    } catch (_) {}
    if (mode === 'joined' && hostConn && hostConn.open) {
      try { hostConn.send({ type: 'hello', name: displayName }); } catch (_) {}
    } else if (mode === 'hosting') {
      broadcastFromHost({ type: 'roster', players: buildHostRosterPayload() });
    }
    notifyUI();
    return displayName;
  }

  function normalizeCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  }

  function genCode(len = 6) {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    return out;
  }

  function onUpdate(cb) {
    listeners.add(cb);
  }

  function notifyUI() {
    for (const cb of listeners) {
      try { cb(getStatus(), getRoster()); } catch (_) {}
    }
  }

  function init(scene) {
    sceneRef = scene;
    setupChat();
  }

  function makeNameTagSprite(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 56;
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    const textW = Math.min(228, Math.max(70, ctx.measureText(text).width + 26));
    const bx = (256 - textW) * 0.5;
    ctx.fillStyle = 'rgba(9, 13, 22, 0.82)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx, 8, textW, 40, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 29, 214);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(2.1, 0.46, 1);
    spr.position.set(0, 2.22, 0);
    spr.renderOrder = 10;
    return { sprite: spr, canvas, tex, mat, lastLabel: text };
  }

  function updateNameTag(rp, name) {
    if (!rp.tag || rp.tag.lastLabel === name) return;
    const { canvas, tex } = rp.tag;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    const textW = Math.min(228, Math.max(70, ctx.measureText(name).width + 26));
    const bx = (256 - textW) * 0.5;
    ctx.fillStyle = 'rgba(9, 13, 22, 0.82)';
    ctx.strokeStyle = rp.isHost ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx, 8, textW, 40, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 128, 29, 214);
    tex.needsUpdate = true;
    rp.tag.lastLabel = name;
  }

  function ensureRemoteAvatar(rp) {
    if (!sceneRef || rp.rig) return;
    const rig = GTA.Character.createHumanoid({ role: 'player', rng:M.createRNG(77) });
    const tag = makeNameTagSprite(rp.name || 'Co-op');
    rig.root.add(tag.sprite);
    sceneRef.add(rig.root);
    rp.rig = rig;
    rp.tag = tag;
  }

  function releaseRemoteVehicle(rp) {
    GTA.SharedWorld.release(rp);
  }

  function destroyRemotePeer(id) {
    const rp = remotePeers.get(id);
    if (!rp) return;
    releaseRemoteVehicle(rp);
    if (rp.rig && sceneRef) {
      sceneRef.remove(rp.rig.root);
    }
    if (rp.tag) {
      try {
        rp.tag.tex.dispose();
        rp.tag.mat.dispose();
      } catch (_) {}
    }
    GTA.Space?.remove(id);
    GTA.Festival?.remove(id);
    remotePeers.delete(id);
  }

  function cleanupAllPeers() {
    GTA.Space?.reset();
    GTA.Festival?.reset();
    nextNumber=1;
    bans.clear();
    chatLines.length=0;
    lastChat=-Infinity;
    if(chatBox){closeChat();clearTimeout(fade);chatBox.hidden=true;}
    cancelAttempt?.();
    cancelAttempt=null;
    clearTimeout(recoveryTimer);
    recoveryTimer=null;
    phase='';
    const previous=peer;
    peer=null;
    for (const id of [...remotePeers.keys()]) destroyRemotePeer(id);
    GTA.SharedWorld.reset(sceneRef,lastLocalPlayer);
    clientConns.clear();
    hostConn = null;
    previous?.destroy();
    mode = 'solo';
    lobbyCode = '';
    myPeerId = '';
    connecting = false;
  }

  function leaveLobby(quiet = false) {
    const wasActive = mode !== 'solo';
    cleanupAllPeers();
    lastError = '';
    notifyUI();
    if (wasActive && !quiet && GTA.HUD && GTA.HUD.showToast) {
      GTA.HUD.showToast('LEFT CO-OP LOBBY', 2.0);
    }
  }

  function buildHostRosterPayload() {
    const players = [{
      id: myPeerId,
      name: displayName,
      isHost: true,
      hp: lastLocalPlayer ? Math.round(lastLocalPlayer.hp) : 100,
      maxHp: lastLocalPlayer ? Math.round(lastLocalPlayer.maxHp) : 100,
      district: lastLocalDistrict,
      x: lastLocalPlayer ? lastLocalPlayer.x : -2900,
      z: lastLocalPlayer ? lastLocalPlayer.z : -400
    }];
    for (const rp of remotePeers.values()) {
      const st = rp.state;
      players.push({
        id: rp.id, number:rp.number,
        name: rp.name,
        isHost: false,
        hp: st ? Math.round(st.hp) : 100,
        maxHp: st ? Math.round(st.maxHp) : 100,
        district: st ? (st.district || 'LOS SANTOS') : 'LOS SANTOS',
        x: st ? st.x : -2900,
        z: st ? st.z : -400
      });
    }
    return players;
  }

  function broadcastFromHost(msg, exceptId = null) {
    for (const [pid, conn] of clientConns) {
      if (pid === exceptId) continue;
      if (conn && conn.open) {
        if ((msg.type==='worldState'||msg.type==='flight'&&msg.state?.crew.length) && (conn.dataChannel?.bufferedAmount>128000 || conn.bufferSize>4)) continue;
        try { conn.send(msg); } catch (_) {}
      }
    }
  }

  function applyRemoteEvent(ev) {
    if (!ev || ev.from === myPeerId) return;
    if(ev.kind==='lightning'){
      const st=remotePeers.get(ev.from)?.state;
      if(st?.jesus&&Math.hypot(ev.x-st.x,ev.z-st.z)<180){
        // Only the host resolves damage. Return confirmed kills to the caster alone.
        const kills=[];
        GTA.Mods?.lightning?.(sceneRef,ev.x,ev.y,ev.z,severity=>kills.push(severity));
        const caster=clientConns.get(ev.from);
        if(mode==='hosting'&&kills.length&&caster?.open){
          try{caster.send({type:'lightningKills',kills});}catch(_){}
        }
      }
      return;
    }
    if (ev.kind==='horn') {
      const rp=remotePeers.get(ev.from);
      if (rp?.state?.veh) {
        const v=rp.car || GTA.SharedWorld.car(rp.state.veh.id);
        if (v && lastLocalPlayer && Math.hypot(v.x-lastLocalPlayer.x,v.z-lastLocalPlayer.z)<90) GTA.Audio.playHorn(v.type==='police');
        if (v && mode==='hosting') GTA.NPCs.alertHorn(v.x,v.z);
      }
    } else if (ev.kind==='glass') {
      const st=remotePeers.get(ev.from)?.state;
      if (mode==='hosting' && st && Math.hypot(st.x-ev.x,st.z-ev.z)<12)
        GTA.World.checkWindowSmash(ev.x,ev.y,ev.z,1,10,true);
    } else if (ev.kind === 'shoot') {
      if (GTA.Audio) GTA.Audio.playGunshot(ev.weaponId || 'pistol');
      const rp = remotePeers.get(ev.from);
      if (rp && rp.rig) GTA.Character.triggerRecoil(rp.rig, ev.weaponId === 'rpg');
      if (GTA.Weapons) {
        GTA.Weapons.fireProjectile({
          x: ev.x, y: ev.y, z: ev.z,
          dx: ev.dx, dy: ev.dy, dz: ev.dz,
          speed: ev.speed || 140,
          dmg: ev.dmg || 25,
          owner: 'coop',
          explosive: !!ev.explosive
        });
      }
    } else if (ev.kind === 'melee') {
      const rp = remotePeers.get(ev.from);
      if (rp && rp.rig) GTA.Character.triggerMelee(rp.rig);
      if (mode==='hosting' && rp?.state) {
        const st=rp.state, item=GTA.Weapons.CATALOG[st.weaponIdx];
        if (item?.melee) GTA.NPCs.checkPlayerMeleeHit(st.x,st.y,st.z,st.yaw,item.range,item.dmg);
      }
      if (GTA.Audio) GTA.Audio.playPunch();
    } else if (ev.kind === 'bomb') {
      if (GTA.Weapons && GTA.Weapons.dropBomb) {
        GTA.Weapons.dropBomb({
          x: ev.x, y: ev.y, z: ev.z,
          vx: ev.vx, vy: ev.vy, vz: ev.vz,
          owner: 'coop'
        });
      }
    }
  }

  function flightSend(payload){
    const msg={...payload,type:'flight'};
    if(mode==='hosting')broadcastFromHost(msg);
    else if(mode==='joined'&&hostConn?.open){
      // Fast travel and boarding can happen before the next position tick.
      if(payload.op==='board'&&lastLocalPlayer)hostConn.send(buildLocalState(lastLocalPlayer));
      hostConn.send(msg);
    }
  }
  function festivalSend(payload){
    const msg={...payload,type:'festival'};
    if(mode==='hosting')broadcastFromHost(msg);
    else if(mode==='joined'&&hostConn?.open)hostConn.send(msg);
  }

  function handleIncomingData(senderId, msg) {
    if (!msg || typeof msg !== 'object') return;

    if (mode === 'hosting') {
      if(msg.type==='flight'){
        GTA.Space?.receive(msg,remotePeers.get(senderId));
        return;
      }
      if(msg.type==='festival'){
        GTA.Festival?.receive(msg,remotePeers.get(senderId));
        return;
      }
      if(msg.type==='chat'){
        const sender=remotePeers.get(senderId);
        if(sender)relayChat(sender,msg.text);
        return;
      }
      if (msg.type === 'hello') {
        const cleanName = sanitizeName(msg.name);
        let rp = remotePeers.get(senderId);
        const isNew = !rp;
        if (!rp) {
          rp = {
            id: senderId, number:nextNumber++, token:clientConns.get(senderId)?.roomToken,
            name: cleanName,
            isHost: false,
            state: null,
            rig: null,
            tag: null,
            curX: -2900, curY: 2.5, curZ: -400, curYaw: 0,
            vehId: null,
            lastSeen: performance.now()
          };
          remotePeers.set(senderId, rp);
        } else {
          rp.name = cleanName;
          updateNameTag(rp, cleanName);
        }
        const conn = clientConns.get(senderId);
        const roster = buildHostRosterPayload();
        if (conn && conn.open) {
          try { conn.send({ type: 'welcome', code: lobbyCode, hostId: myPeerId, hostName: displayName, players: roster }); } catch (_) {}
        }
        broadcastFromHost({ type: 'roster', players: roster });
        if (isNew) {
          const toastText = `${cleanName.toUpperCase()} JOINED THE LOBBY!`;
          broadcastFromHost({ type: 'toast', text: toastText }, senderId);
          if (GTA.HUD && GTA.HUD.showToast) GTA.HUD.showToast(toastText, 2.6);
        }
        notifyUI();
      } else if (msg.type === 'state') {
        let rp = remotePeers.get(senderId);
        if (!rp) {
          rp = {
            id: senderId, number:nextNumber++, token:clientConns.get(senderId)?.roomToken,
            name: sanitizeName(msg.name),
            isHost: false,
            state: null,
            rig: null,
            tag: null,
            curX: msg.x || -2900, curY: msg.y || 2.5, curZ: msg.z || -400, curYaw: msg.yaw || 0,
            vehId: null,
            lastSeen: performance.now()
          };
          remotePeers.set(senderId, rp);
        }
        if (msg.name) {
          const cn = sanitizeName(msg.name);
          if (rp.name !== cn) { rp.name = cn; updateNameTag(rp, cn); }
        }
        msg.id=senderId;
        msg.isHost=false;
        GTA.SharedWorld.drive(rp,msg);
        msg.veh=rp.car?{id:rp.car.id,seat:rp.seat||0}:null;
        recordMotion(rp,msg);
      } else if (msg.type === 'event') {
        if (msg.kind==='claimDrop') {
          const award=GTA.Weapons.claimDrop(msg.id,remotePeers.get(senderId)?.state);
          if (award) clientConns.get(senderId)?.send(award);
          return;
        }
        msg.from = senderId;
        applyRemoteEvent(msg);
        broadcastFromHost(msg, senderId);
      }
      return;
    }

    // Only packets from the active host link reach this branch.
    if(mode!=='joined')return;
    if(msg.type==='lightningKills'&&Array.isArray(msg.kills)){
      for(const severity of msg.kills){
        if(severity===1||severity===2)GTA.Game.reportLightningKill(severity);
      }
      return;
    }
    if(msg.type==='flight')return GTA.Space?.receive(msg);
    if(msg.type==='festival')return GTA.Festival?.receive(msg);
    if(msg.type==='chatLine' && typeof msg.message==='string')return line(msg.message.slice(0,240));
    if(msg.type==='admin')return applyAdmin(msg);
    if(msg.type==='removed'){
      leaveLobby(true);
      lastError=msg.ban?'Banned from this lobby':'Kicked by the host';
      GTA.HUD?.showToast(lastError,4);
      notifyUI();
      return;
    }
    if (msg.type === 'welcome' || msg.type === 'roster') {
      const players = Array.isArray(msg.players) ? msg.players : [];
      const activeIds = new Set();
      for (const pl of players) {
        if (!pl || pl.id === myPeerId) continue;
        activeIds.add(pl.id);
        let rp = remotePeers.get(pl.id);
        if (!rp) {
          rp = {
            id: pl.id, number:pl.number,
            name: sanitizeName(pl.name),
            isHost: !!pl.isHost,
            state: {
              x: pl.x || -2900, y: 2.5, z: pl.z || -400, yaw: 0,
              vx: 0, vz: 0, grounded: true, hp: pl.hp || 100, maxHp: pl.maxHp || 100,
              district: pl.district || 'LOS SANTOS', weaponIdx: 0
            },
            rig: null,
            tag: null,
            curX: pl.x || -2900, curY: 2.5, curZ: pl.z || -400, curYaw: 0,
            vehId: null,
            lastSeen: performance.now()
          };
          remotePeers.set(pl.id, rp);
        } else {
          rp.number=pl.number;
          rp.isHost = !!pl.isHost;
          const cn = sanitizeName(pl.name);
          if (rp.name !== cn) { rp.name = cn; updateNameTag(rp, cn); }
        }
      }
      for (const id of [...remotePeers.keys()]) {
        if (!activeIds.has(id)) destroyRemotePeer(id);
      }
      notifyUI();
    } else if (msg.type === 'worldState') {
      GTA.SharedWorld.receive(msg.world,myPeerId,msg.acks?.[myPeerId] || 0);
      const list = Array.isArray(msg.states) ? msg.states : [];
      for (const st of list) {
        if (!st || st.id === myPeerId) continue;
        let rp = remotePeers.get(st.id);
        if (!rp) {
          rp = {
            id: st.id,
            name: sanitizeName(st.name),
            isHost: !!st.isHost,
            state: st,
            rig: null,
            tag: null,
            curX: st.x || -2900, curY: st.y || 2.5, curZ: st.z || -400, curYaw: st.yaw || 0,
            vehId: null,
            lastSeen: performance.now()
          };
          remotePeers.set(st.id, rp);
        }
        if (st.name) {
          const cn = sanitizeName(st.name);
          if (rp.name !== cn) { rp.name = cn; updateNameTag(rp, cn); }
        }
        rp.isHost = !!st.isHost;
        recordMotion(rp,st);
      }
    } else if (msg.type === 'event') {
      applyRemoteEvent(msg);
    } else if (msg.type==='dropAward' && lastLocalPlayer) {
      lastLocalPlayer.cash+=msg.amount;
      GTA.Audio.playPickup();
    } else if (msg.type === 'toast' && msg.text) {
      if (GTA.HUD && GTA.HUD.showToast) GTA.HUD.showToast(msg.text, 2.5);
    }
  }

  let phase='', cancelAttempt=null, recoveryTimer=null, relayAvailable=false;
  const status=text=>{phase=text; notifyUI();};

  async function connectionOptions() {
    const iceServers=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}];
    if (window.location?.protocol==='https:' || window.location?.protocol==='http:') {
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),3000);
      try {
        const response=await fetch('/api/coop-ice',{
          method:'POST',cache:'no-store',signal:controller.signal
        });
        if (response.ok && response.status!==204) {
          const data=await response.json();
          for (const server of data.iceServers) {
            const urls=[server.urls].flat().filter(url=>/^turns?:/.test(url));
            if (urls.length && server.username && server.credential)
              iceServers.push({urls,username:server.username,credential:server.credential});
          }
        }
      } catch (_) { /* Static and offline builds can still connect directly. */ }
      finally { clearTimeout(timer); }
    }
    return {secure:true,config:{iceServers,sdpSemantics:'unified-plan'}};
  }

  function acceptGuest(conn) {
    // Keep a working link until the replacement has actually introduced itself.
    let ready=false;
    const deadline=setTimeout(()=>{if (!ready) conn.close();},30000);
    conn.on('data',msg=>{
      if (mode!=='hosting') return;
      if (!ready) {
        if (msg?.type!=='hello') return;
        conn.roomToken=typeof msg.token==='string'?msg.token.slice(0,64):'';
        if([...bans.values()].some(b=>b.id===conn.peer || (b.token && b.token===conn.roomToken))){
          ready=true;
          clearTimeout(deadline);
          conn.send({type:'removed',ban:true});
          setTimeout(()=>conn.close?.(),200);
          return;
        }
        ready=true;
        clearTimeout(deadline);
        const old=clientConns.get(conn.peer);
        clientConns.set(conn.peer,conn);
        if (old && old!==conn) old.close();
      }
      if (clientConns.get(conn.peer)===conn) handleIncomingData(conn.peer,msg);
    });
    function remove() {
      clearTimeout(deadline);
      if (clientConns.get(conn.peer)!==conn) return;
      clientConns.delete(conn.peer);
      const name=remotePeers.get(conn.peer)?.name || 'Player';
      destroyRemotePeer(conn.peer);
      broadcastFromHost({type:'roster',players:buildHostRosterPayload()});
      const text=name.toUpperCase()+' LEFT THE LOBBY';
      broadcastFromHost({type:'toast',text});
      GTA.HUD?.showToast(text,2.2);
      notifyUI();
    }
    conn.on('close',remove);
    conn.on('error',remove);
  }

  function monitorHost(p) {
    let attempts=0;
    function recover() {
      if (peer!==p || mode!=='hosting' || recoveryTimer) return;
      if (p.destroyed) {
        lastError='Lobby registration lost. Create a new lobby to get a fresh code.';
        notifyUI();
        return;
      }
      lastError='Reconnecting lobby '+lobbyCode+'…';
      notifyUI();
      recoveryTimer=setTimeout(()=>{
        recoveryTimer=null;
        if (peer!==p || mode!=='hosting') return;
        if (p.disconnected) {
          try { p.reconnect(); } catch (_) { recover(); }
        }
      },Math.min(10000,500*2**attempts++));
    }
    p.on('disconnected',recover);
    p.on('error',()=>{if (p.disconnected || p.destroyed) recover();});
    p.on('open',()=>{
      if (peer!==p) return;
      clearTimeout(recoveryTimer);
      recoveryTimer=null;
      attempts=0;
      lastError='';
      notifyUI();
    });
    p.on('connection',conn=>{
      if (peer===p && mode==='hosting') acceptGuest(conn);
      else conn.close();
    });
  }

  // Separate deadlines for signaling, WebRTC negotiation and the game handshake.
  function connectLobby(code, customName, server) {
    if (connecting) return Promise.reject(new Error('Already connecting'));
    if (server == null && typeof window.Peer!=='function') {
      lastError='Multiplayer library unavailable. Reload the game.';
      notifyUI();
      return Promise.reject(new Error(lastError));
    }
    const python = server != null;
    if (python && !server.trim()) {
      lastError='Enter the Python server address, including ws:// or wss://.';
      notifyUI();
      return Promise.reject(new Error(lastError));
    }
    if (customName!==undefined) setDisplayName(customName);
    cleanupAllPeers();
    connecting=true;
    lastError='';
    status('Preparing multiplayer…');
    return new Promise((resolve,reject)=>{
      let p=null, conn=null, timer, hello, options, attempt=0, done=false;
      function retire() {
        clearTimeout(timer);
        clearInterval(hello);
        const old=p;
        p=conn=null;
        old?.destroy();
      }
      function cancel() {
        done=true;
        retire();
        reject(new Error('Lobby connection cancelled'));
      }
      cancelAttempt=cancel;
      function fail(message, retry=true) {
        if (done || !p) return;
        retire();
        if (retry && attempt<3) {
          status('Retrying '+(code||'lobby creation')+' ('+(attempt+1)+'/3)…');
          timer=setTimeout(start,attempt*900);
          return;
        }
        done=true;
        cancelAttempt=null;
        connecting=false;
        phase='';
        lastError=message;
        notifyUI();
        reject(new Error(message));
      }
      function deadline(ms,message) {
        clearTimeout(timer);
        timer=setTimeout(()=>fail(message),ms);
      }
      function finish(id,lobby,welcome) {
        clearTimeout(timer);
        clearInterval(hello);
        done=true;
        cancelAttempt=null;
        peer=p;
        hostConn=conn;
        lobbyCode=lobby;
        myPeerId=id;
        mode=code?'joined':'hosting';
        connecting=false;
        phase=lastError='';
        if (welcome) handleIncomingData(conn.peer,welcome);
        else { monitorHost(p); notifyUI(); }
        resolve({code:lobby,peerId:id});
      }
      function start() {
        if (done) return;
        attempt++;
        const lobby=code||genCode();
        const label=' ('+attempt+'/3)';
        status((code?'Finding lobby '+code:'Registering lobby')+label);
        const id=code?'gti-guest-'+genCode(18):PEER_PREFIX+lobby;
        try {
          p = python ? new GTA.PythonRelay(server,lobby,!code,PEER_PREFIX+lobby)
                     : new window.Peer(id,options);
        }
        catch (err) {
          done=true;
          connecting=false;
          cancelAttempt=null;
          phase='';
          lastError=python?'Check the Python server URL. Use wss:// on HTTPS pages.':'Cannot start WebRTC. Check browser support.';
          notifyUI();
          reject(err);
          return;
        }
        const current=p;
        deadline(10000,'Could not reach the lobby service. Check your connection.');
        p.on('error',err=>{
          if (done || current!==p) return;
          if (err.type==='peer-unavailable') {
            fail('Lobby '+code+' is offline. Verify the host’s six-character code.',attempt<2);
          } else if (['browser-incompatible','invalid-id','invalid-key'].includes(err.type)) {
            fail(err.message||err.type,false);
          } else fail('Lobby service connection failed ('+(err.type||'network')+').');
        });
        p.on('disconnected',()=>{
          if (!done && current===p) fail(python?'Could not connect to the Python server. Check its address and port.':'Lost contact with the lobby service.');
        });
        p.on('open',assigned=>{
          if (done || current!==p || conn) return;
          if (!code) return finish(assigned,lobby);
          status('Connecting to host '+code+label);
          const blocked=python?'Python server lost contact with the host.':relayAvailable?'Unable to reach the host directly or via relay.':
            'Direct connection failed. This network may require a TURN relay, which is not configured.';
          deadline(18000,blocked);
          try { conn=p.connect(PEER_PREFIX+code,{reliable:true}); }
          catch (_) { return fail(blocked); }
          if (!conn) return fail(blocked);
          const link=conn;
          function closed() {
            if (current!==p || conn!==link) return;
            if (!done) return fail(blocked);
            if (peer!==current || hostConn!==link) return;
            leaveLobby(true);
            GTA.HUD?.showToast('HOST DISCONNECTED FROM LOBBY',3);
          }
          link.on('close',closed);
          link.on('error',closed);
          link.on('data',msg=>{
            if (current!==p || conn!==link) return;
            if (!done) {
              if(msg?.type==='removed')return fail('Banned from this lobby',false);
              if (msg?.type==='welcome' && msg.code===code) finish(assigned,code,msg);
            } else if (peer===current && hostConn===link) handleIncomingData(link.peer,msg);
          });
          link.on('open',()=>{
            if (done || current!==p) return;
            status('Waiting for host '+code+label);
            deadline(10000,'The host connected but did not respond. Check both game versions.');
            const greet=()=>{
              try { link.send({type:'hello',name:displayName,token:browserId(code)}); }
              catch (_) { closed(); }
            };
            hello=setInterval(greet,1500);
            greet();
          });
        });
      }
      if (python) {
        relayAvailable=false;
        start();
        return;
      }
      connectionOptions().then(result=>{
        if (done) return;
        options=result;
        relayAvailable=options.config.iceServers.length>1;
        start();
      });
    });
  }

  function hostLobby(name,server) { return connectLobby('',name,server); }

  function joinLobby(rawCode,name,server) {
    const code=normalizeCode(rawCode);
    if (code.length!==6 || [...code].some(c=>!CODE_ALPHABET.includes(c))) {
      lastError='Enter the six-character code shown by the host.';
      notifyUI();
      return Promise.reject(new Error(lastError));
    }
    return connectLobby(code,name,server);
  }

  function sendEvent(ev) {
    if (mode === 'solo') return;
    const pkt = Object.assign({ type: 'event', from: myPeerId }, ev);
    if (mode === 'hosting') {
      broadcastFromHost(pkt);
    } else if (mode === 'joined' && hostConn && hostConn.open) {
      try { hostConn.send(pkt); } catch (_) {}
    }
  }

  function recordMotion(rp,st) {
    if (!rp.motion || rp.state?.room!==st.room || rp.state?.veh?.id!==st.veh?.id)
      rp.motion=new GTA.MotionBuffer();
    rp.motion.push(st.time,st);
    rp.state=st;
    rp.lastSeen=performance.now();
  }

  function buildLocalState(p) {
    const v = p.vehicle;
    return {
      type: 'state', time:performance.now(),
      id: myPeerId,
      name: displayName,
      isHost: mode === 'hosting',
      x: Number(p.x.toFixed(2)),
      y: Number(p.y.toFixed(2)),
      z: Number(p.z.toFixed(2)),
      yaw: Number(p.yaw.toFixed(3)),
      vx: Number(p.vx.toFixed(2)),
      vz: Number(p.vz.toFixed(2)),
      jesus:!!GTA.Mods?.invincible,
      size:GTA.Mods?.size||1,
      tumble:p.tumbleTimer>0,
      ragdoll:p.tumbleTimer>0&&p.rig?.ragdollMotion?p.rig.ragdollHit:null,
      surrender:p.surrenderTimer>0,
      punching:p.punchTimer>0,
      room:GTA.Space?.active?'space':GTA.Interiors.isActive() && !GTA.Interiors.isWorldSpace() ? GTA.Interiors.getActiveBuildingId():null,
      grounded: !!p.grounded,
      crouching: !!p.crouching,
      parachuteOpen: !!p.parachuteOpen,
      aiming: !!p.aiming,
      aimPitch: Number((p.aimPitch || 0).toFixed(3)),
      weaponIdx: p.weaponIdx || 0,
      dead: !!p.dead,
      hp: Math.round(p.hp),
      maxHp: Math.round(p.maxHp || 100),
      district: lastLocalDistrict,
      ...(mode==='joined'?GTA.SharedWorld.request(p):{}),
      veh: v ? {seat:p.seat||0,id:v.netId ?? v.id, siren:v.sirenOn, headlights:v.headlightsOn, gear:v.gearDown, broken:v.windowBroken} : null
    };
  }

  function update(dt, player) {
    lastLocalPlayer = player;
    if (GTA.World && player) {
      lastLocalDistrict = GTA.World.getDistrictName(player.x, player.z);
    }

    if (mode === 'solo' || !player) return;

    // 1. Send outgoing state at 20 Hz
    sendAccum += dt;
    if (sendAccum >= 0.05) {
      sendAccum %= 0.05;
      const localSt = buildLocalState(player);
      if (mode === 'hosting') {
        const states = [localSt];
        for (const rp of remotePeers.values()) {
          if (rp.state) {
            const {controls,...st}=rp.state;
            if (rp.car) Object.assign(st,{x:rp.car.x,y:rp.car.y,z:rp.car.z});
            states.push(st);
          }
        }
        if (clientConns.size) {
          const acks={};
          for (const rp of remotePeers.values()) {
            acks[rp.id]=rp.ack || 0;
            if (performance.now()-rp.lastSeen>700) {
              GTA.SharedWorld.unreserve(rp);
              if (rp.car && !rp.seat) rp.car.remoteInput={handbrake:true};
            }
          }
          broadcastFromHost({type:'worldState',states,acks,world:GTA.SharedWorld.snapshot(myPeerId)});
        }
      } else if (mode === 'joined' && hostConn && hostConn.open) {
        if (!(hostConn.dataChannel?.bufferedAmount>32000 || hostConn.bufferSize>4)) {
          try { hostConn.send(localSt); } catch (_) {}
        }
      }
    }

    // 2. Interpolate and animate all remote co-op player avatars
    const smooth = 1 - Math.exp(-34 * dt);

    for (const rp of remotePeers.values()) {
      ensureRemoteAvatar(rp);
      const st = rp.state;
      if (!st || !rp.rig) continue;

      const room=GTA.Interiors.isActive() && !GTA.Interiors.isWorldSpace()?GTA.Interiors.getActiveBuildingId():null;
      GTA.Mods?.dress?.(rp.rig,!!st.jesus&&!st.veh&&!st.dead);
      if ((st.room||null)!==room) { rp.rig.root.visible=false; continue; }
      const pose=rp.motion?.sample() || st;
      if (Math.hypot(rp.curX-pose.x,rp.curZ-pose.z)>25) {
        rp.curX=pose.x; rp.curY=pose.y; rp.curZ=pose.z;
      }
      rp.curX = M.lerp(rp.curX, pose.x, smooth);
      rp.curY = M.lerp(rp.curY, pose.y, smooth);
      rp.curZ = M.lerp(rp.curZ, pose.z, smooth);
      rp.curYaw = M.lerpAngle(rp.curYaw, pose.yaw, smooth);

      if (st.veh && GTA.Vehicles) {
        const rv=mode==='hosting'?rp.car:GTA.SharedWorld.car(st.veh.id);
        const seatIndex=st.veh.seat||0;
        if (rv && (seatIndex?rv.riders[seatIndex]===rp.id:rv.driver==='remote:'+rp.id)) {
          const showDriver = !rv.destroyed && (rv.category === 'car' || rv.category === 'bike' || rv.category === 'heli');
          rp.rig.root.visible = showDriver;
          if (showDriver) {
            GTA.Character.setLodMode(rp.rig, false);
            const seat = GTA.Vehicles.getSeatTransform(rv,seatIndex);
            rp.rig.root.scale.setScalar(rv.category === 'car' ? 0.80 : 1.0);
            rp.rig.root.position.set(seat.x, seat.y, seat.z);
            rp.rig.root.rotation.order = 'YXZ';
            rp.rig.root.rotation.y = rv.yaw;
            rp.rig.root.rotation.x = -rv.pitch;
            rp.rig.root.rotation.z = rv.roll;
            GTA.Character.updateAnimation(rp.rig, dt, {
              state: rv.category === 'bike' ? 'drive_bike' : 'drive_car',
              passenger:!!seatIndex,steer: seatIndex?0:(rv.steerAngle || 0) * 2
            });
          }
          continue;
        }
      }

      rp.rig.root.visible = true;
      rp.rig.root.scale.setScalar(M.clamp(st.size||1,1,5));
      rp.rig.root.rotation.order = 'YXZ';
      rp.rig.root.rotation.x = 0;
      rp.rig.root.rotation.z = 0;
      rp.rig.root.position.set(rp.curX, rp.curY, rp.curZ);
      rp.rig.root.rotation.y = rp.curYaw;

      const spd = Math.hypot(st.vx || 0, st.vz || 0);
      const wepObj = (GTA.Weapons && GTA.Weapons.CATALOG[st.weaponIdx]) || { id: 'fists' };
      if(st.tumble&&Number.isInteger(st.ragdoll?.id))GTA.Character.startImpactRagdoll(rp.rig,st.ragdoll.speed,st.ragdoll.side,st.ragdoll.id);
      let animState = 'idle';
      if (st.dead) animState = 'dead';
      else if(st.tumble)animState='tumble';
      else if (st.surrender) animState='surrender';
      else if (st.crouching) animState = 'crouch';
      else if (st.parachuteOpen) animState = 'parachute';
      else if (st.grounded === false) animState = 'jump';

      GTA.Character.updateAnimation(rp.rig, dt, {
        speed: spd,
        moveX: (st.vx || 0)/(spd || 1),
        moveZ: (st.vz || 0)/(spd || 1),
        maxSpeed: 13.5,
        grounded: st.grounded !== false,
        state: animState,
        aiming: !!st.aiming,
        aimPitch: st.aimPitch || 0,
        weapon: wepObj.id
      });
    }
  }

  function refreshModelStyle() {
    for (const rp of remotePeers.values()) {
      if (rp.rig && GTA.Character && GTA.Character.syncRealisticModel) {
        GTA.Character.syncRealisticModel(rp.rig);
      }
    }
  }

  function getStatus() {
    return {
      mode,
      code: lobbyCode,
      peerId: myPeerId,
      name: displayName,
      connecting, phase, relayAvailable,
      error: lastError,
      playerCount: mode === 'solo' ? 1 : (1 + remotePeers.size)
    };
  }

  function getRoster() {
    const out = [{
      id: myPeerId || 'local',
      name: displayName,
      isSelf: true,
      isHost: mode === 'hosting',
      hp: lastLocalPlayer ? Math.round(lastLocalPlayer.hp) : 100,
      maxHp: lastLocalPlayer ? Math.round(lastLocalPlayer.maxHp || 100) : 100,
      district: lastLocalDistrict
    }];
    for (const rp of remotePeers.values()) {
      const st = rp.state;
      out.push({
        id: rp.id, number:rp.number,
        name: rp.name,
        isSelf: false,
        isHost: !!rp.isHost,
        hp: st ? Math.round(st.hp) : 100,
        maxHp: st ? Math.round(st.maxHp || 100) : 100,
        district: st ? (st.district || 'LOS SANTOS') : 'LOS SANTOS'
      });
    }
    return out;
  }

  function getRemotePlayers() {
    const out = [];
    for (const rp of remotePeers.values()) {
      if (!rp.state || rp.state.room) continue;
      out.push({
        id: rp.id, number:rp.number,
        name: rp.name,
        x: rp.curX,
        y: rp.curY,
        z: rp.curZ,
        vehicle:!!rp.state?.veh, dead:rp.state?.dead, yaw:rp.curYaw,
        vx:rp.state?.vx||0,vz:rp.state?.vz||0,punchTimer:rp.state?.punching?1:0
      });
    }
    return out;
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', () => cleanupAllPeers());
  }

  return {
    init,
    get joined(){return mode==='joined';},
    get hosting(){return mode==='hosting';},
    getDisplayName: () => displayName,
    setDisplayName,
    hostLobby,
    joinLobby,
    leaveLobby,
    flightSend,festivalSend,sendEvent,openChat,sendChat,getChat:()=>chatLines.slice(),
    get typing(){return !!chatInput && !chatInput.hidden;},
    update,
    refreshModelStyle,
    getStatus,
    getRoster,
    getRemotePlayers,
    onUpdate
  };
})();
