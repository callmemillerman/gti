// Interactive NPCs: Smart Lane-Following & Law-Abiding Traffic Drivers, Walking Pedestrians,
// Interior NPCs, Combat/Fleeing/Talking AI, and Police + Military Wanted Chase System

window.GTA = window.GTA || {};

GTA.NPCs = (function () {
  const M = GTA.Math;

  const LANE_OFFSET = 5.6; // Right-hand driving lane center offset from road center

  let scene = null;
  const peds = [];
  const interiorPeds = [];
  const trafficCars = [];
  const airTraffic = [];
  const policeUnits = [];
  const policeAir = [];
  const npcChases = [];
  let spawnTimer = 0;
  let copTalkTimer = 1.5;
  let lastAnnouncedStars = 0;

  const COP_LINES_SURRENDER = [
    "LSPD Officer: FREEZE! Step out and press [X] to SURRENDER — the fine is 10% of your cash!",
    "LSPD: Drop your weapon and hit [X] to surrender while you still can!",
    "LSPD Cruiser: Suspect spotted! Pull over and press [X] to turn yourself in!",
    "LSPD Officer: Hands in the air! Surrender [X] right now and pay the 10% fine!"
  ];
  const COP_LINES_TACTICAL = [
    "LSPD Dispatch: All units, execute flanking & PIT maneuvers — box the suspect in!",
    "LSPD Dispatch: Deploy roadblock ahead! Do not let that vehicle clear the intersection!",
    "LSPD Officer: Flanking left! Cover the alley and cut off their escape!"
  ];
  const COP_LINES_SWAT = [
    "SWAT Commander: NOOSE Tactical Van on scene! Breach team advancing!",
    "LSPD Air-1: Chopper has visual! Suspect has 3 stars — final chance to surrender [X]!"
  ];
  const COP_LINES_HIGH_STARS = [
    "SWAT Commander: Four+ stars — SURRENDER REVOKED! Weapons free, take them down!",
    "Fort Zancudo Dispatch: Lethal force authorized! Attack choppers and Rhino Tanks deployed!",
    "Tank Commander: 120mm cannon locked onto target — firing!",
    "Lazer Pilot: Fox Two — locking onto fugitive on the ground!"
  ];

  const DIALOGUE_LINES = [
    "Watch where you're going, pal!",
    "Nice day in Los Santos, huh?",
    "I heard there's fighter jets hidden up in the eastern mountains...",
    "Don't mess with the military base at Fort Zancudo!",
    "Traffic lights on Vinewood Blvd finally got synced up.",
    "You looking for trouble, buddy?",
    "Always obey the 35 MPH limit downtown or LSPD might notice!",
    "Check out the airport if you wanna fly!",
    "Rent went up again this month. Might move to a cabin on Mount Chiliad.",
    "Someone just drifted a Banshee GT around that corner at 90!",
    "I swear these downtown pigeons have no fear.",
    "Do I look like a valet? Find your own ride!",
    "Coffee cost me twelve bucks today. Twelve!",
    "Have you seen the sunset over Vespucci Coast lately? Unreal.",
    "My cousin works security at the airport—says jets take off all day.",
    "I'm late for an audition in Vinewood and my taxi cancelled.",
    "Careful, half the drivers out here got their license out of a cereal box.",
    "West Coast Beats has been playing fire all afternoon.",
    "Honestly, Vice Synth 84 is the only radio station worth listening to.",
    "Highway Rock FM keeps me awake on the mountain loop.",
    "Did you see that helicopter fly between the skyscrapers earlier?",
    "My therapist told me to walk ten miles a day. Think I'm halfway there.",
    "These new concrete sidewalks are way cleaner than last year.",
    "If you hear sirens, just duck into an apartment lobby!",
    "I left my wallet inside the bank down the block.",
    "Somebody stole my Kuruma right in front of the diner!",
    "You look like you've got places to be—fast.",
    "Don't tell anybody, but there's cash stashed inside half these offices.",
    "Is it just me or did the skyline get shinier?",
    "I tried hiking Mount Chiliad in flip-flops. Never again.",
    "Stay out of the east valley unless you like getting chased by jeeps.",
    "LSPD has been writing tickets like crazy on 4th Avenue.",
    "Wait—are you the guy who jumped off the skyscraper with a parachute?!",
    "I'm just out here getting my steps in.",
    "Man, I love the palm trees downtown.",
    "Every time I wash my car, somebody splashes mud on it.",
    "My buddy swears he saw a UFO near Alamo Sea Lake.",
    "You got a smoke? Never mind, trying to quit.",
    "That outfit screams 'I just spawned in Downtown.'",
    "Keep walking, pal, I'm on my lunch break.",
    "Do you know how hard it is to parallel park around here?",
    "I thought about buying a PCJ-600, then I saw how people drive.",
    "That guy in the yellow cab tipped me off about a shortcut.",
    "The mountain highway curves are wild when it gets dark.",
    "Have you tried the tacos from the corner cart? Life changing.",
    "Whoa, personal space! Take two steps back!",
    "I'm supposed to meet my agent at the club on the corner.",
    "Don't look at me, I didn't see nothing!",
    "Wait until nightfall—all those downtown towers light right up.",
    "I lost my keys somewhere near Alamo Sea.",
    "Who puts a military base right next to a hiking trail?!",
    "Hey, nice shades!",
    "My phone battery's at two percent and I lost my charger.",
    "Saw an attack chopper hovering over South Central this morning.",
    "You ever just stand on the beach and watch the yachts go by?",
    "Don't test the soldiers out east—they don't give warnings.",
    "My insurance premium tripled just for living in Los Santos.",
    "Think it'll rain tonight? Nah, never rains in paradise.",
    "That Banshee GT down the street is calling somebody's name.",
    "I'm training for a marathon—mostly running away from crazy drivers.",
    "Check the map if you're lost, this island is ten miles wide!",
    "They finally fixed the potholes on the mountain pass.",
    "I'm pretty sure that cop over there has been watching us.",
    "Just minding my own business, same as yesterday.",
    "You want directions? Head east for mountains, west for the ocean.",
    "I've been waiting at this crosswalk for three light cycles!",
    "Somebody left a suitcase full of cash inside a warehouse nearby.",
    "Why is every other building around here a nightclub or a bank?",
    "If you see a Crusader 4x4, those things can climb straight up cliffs.",
    "My dog ran off toward Vinewood Hillside. Hope he's okay.",
    "I got a parking ticket while I was still sitting in the driver's seat!",
    "Listen to that V8 rumble down the avenue.",
    "Sometimes I feel like we're all living in a simulation.",
    "Don't bump into me, this jacket is dry-clean only.",
    "I heard a Dodo prop plane buzzing the rooftops an hour ago.",
    "Hey, did you drop this? Oh, just a receipt.",
    "Nothing beats cruising the coast highway at golden hour.",
    "If you're heading up Mount Chiliad, take a dirt bike!",
    "I'm telling you, the mayor's blowing the whole budget on streetlights.",
    "Look at the reflections on that skyscraper glass!",
    "I used to work at the airport control tower—best view on the island.",
    "One time I saw a guy bail out of a moving car at 100 MPH and roll right back up.",
    "Can't talk long, gotta pick up groceries.",
    "Why are the fire hydrants always right where I want to stand?",
    "You smell like burnt rubber and gunpowder.",
    "Stay hydrated out there, it's a big island!",
    "I swear that red light lasted forever.",
    "Did you hear that explosion two blocks over? Probably just a movie shoot.",
    "Every time a sports car passes, my whole apartment windows rattle.",
    "I'm saving up for a Maverick chopper so I can skip traffic.",
    "That guy over there has been jogging in circles for twenty minutes.",
    "You got the time? Looks like sunset's coming up fast.",
    "Watch out for the curb, I tripped on it twice this week.",
    "I'd offer you a ride, but somebody just hijacked my sedan!",
    "My gym membership is basically just sprinting across intersections.",
    "Ever been inside the office buildings? Every floor looks different!",
    "Keep your head on a swivel in South Central after dark.",
    "They say there's armor stashed inside the military bunkers.",
    "I just wanted a quiet walk and now everyone's honking!",
    "Seriously, who gave half these tourists a driver's license?",
    "That mountain air up east is way fresher than downtown exhaust.",
    "Have you noticed nobody ever uses their turn signal in Vinewood?",
    "I'm just waiting for my friend—she's always twenty minutes late.",
    "Look up! Commercial airliners fly right over the city all day.",
    "My boss thinks I'm working from home, don't blow my cover.",
    "If you need health or cash, check inside the corner stores.",
    "I tried swimming out to one of those yachts—too far!",
    "Don't start a fight unless you're ready for the whole block to panic.",
    "Some days I wish I lived in a quiet cabin by Alamo Sea.",
    "Those new planter trees actually make downtown look pretty nice.",
    "Hey, watch the shoes—just bought 'em yesterday!",
    "You look like you know how to handle yourself.",
    "Is that a real firearm or are you just happy to see me? Wait—don't answer that!",
    "I heard the LSPD upgraded to faster Interceptors this week.",
    "Sometimes I climb to the roof just to watch the clouds roll in.",
    "You think gas prices are bad here? Try fueling a fighter jet.",
    "My uncle claims he drove a taxi from one end of the island to the other in ten minutes.",
    "Don't trust the shortcuts through the canyon unless you've got 4WD.",
    "Man, these downtown gusts nearly blew my hat off.",
    "I'm allergic to bad drivers. Achoo!",
    "Wait, didn't I see you on the news last night?",
    "Everything's fine until somebody pulls out a rocket launcher.",
    "I like the vibe here—palm trees, skyscrapers, and total chaos.",
    "Just taking in the sunshine before midnight hits.",
    "Do you know where the nearest hospital is? Asking for a friend.",
    "Somebody told me Fort Zancudo doesn't even show up on maps at first.",
    "If you're flying a plane, don't forget to put the landing gear down!",
    "I love how peaceful the park blocks are compared to the avenues.",
    "Hey, smile! You're on like twelve security cameras right now.",
    "I'd talk more, but my coffee's getting cold.",
    "Look at the way the sun hits the glass towers—pure postcard stuff.",
    "Always carry spare ammo if you plan on visiting the restricted zone.",
    "I saw a dirt bike pull a wheelie for three whole blocks!",
    "Don't ask me for spare change, I spent it all at the arcade.",
    "Whoa, cool it with the staring, alright?",
    "I'm thinking of opening a smoothie shop by Vespucci Beach.",
    "If you hear a jet roar overhead, somebody probably raided the base.",
    "The mountain road twists are no joke when you're doing 80.",
    "I'm not saying it's dangerous here, I'm just saying I wear sneakers to run.",
    "Got a nice breeze blowing in off the Pacific today.",
    "You seem alright. Just don't steal my car if I ever buy one.",
    "I walked all the way from Westside Metro and my calves are burning.",
    "Have a good one—and watch out for red-light runners!",
    "Nothing good happens after 2 AM in the alleyways.",
    "I'm pretty sure I just saw the same yellow cab three times.",
    "They really outdid themselves with the streetlights this season.",
    "Mind the traffic cones and hydrants, city's packed today.",
    "If you're bored, grab a chopper from downtown and check out the peaks!",
    "Take it easy out there, Los Santos never sleeps.",
    "Hold on, did you hear that siren? Better stay out of trouble.",
    "I'm going to grab a burger and pretend traffic doesn't exist.",
    "Someone said there's a hidden sniper spot on the airport tower roof.",
    "Can't believe my rent covers half a closet and zero parking.",
    "Careful near the docks—the wind picks up fast at sunset.",
    "Honestly, the streetlamps look awesome when night rolls in.",
    "I just saw a taxi try to beat a yellow light at 70 MPH!",
    "Take a breather on one of the benches if your stamina runs out.",
    "Ever notice how quiet it gets up by the pine forests?",
    "My car's in the shop again—turns out curbs aren't speed bumps.",
    "I'm just glad the city put these trees in along the sidewalks.",
    "Don't mind me, just window shopping while dodging traffic.",
    "See ya around, stranger!"
  ];

  let nextPed=1;
  function createNPC(opts) {
    const role = opts.role || 'civ';
    const netId=opts.netId ?? nextPed++;
    const rig = GTA.Character.createHumanoid({ role, rng:M.createRNG(netId), deferModel:opts.ambient });
    rig.root.position.set(opts.x, opts.y, opts.z);
    scene.add(rig.root);

    return {
      role, netId,
      x: opts.x,
      y: opts.y,
      z: opts.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: opts.yaw || Math.random() * Math.PI * 2,
      hp: role === 'military' ? 120 : (role === 'swat' ? 115 : (role === 'cop' ? 85 : 55)),
      maxHp: 120,
      state: 'wander',
      aggressive: role === 'cop' || role === 'swat' || role === 'military' || Math.random() < 0.01,
      isJogger: role === 'civ' && Math.random() < 0.16,
      weapon: (role === 'military' || role === 'swat') ? 'rifle' : (role === 'cop' ? 'pistol' : 'fists'),
      tacticSlot: Math.floor(Math.random() * 3),
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      wanderTimer: 1 + Math.random() * 4,
      attackCooldown: 0,
      talkTimer: 0,
      tumbleTimer: 0,
      animAccum: Math.random() * 0.1,
      vehicle: null,
      rig
    };
  }

  function init(threeScene) {
    scene = threeScene;
    peds.length = 0;
    interiorPeds.length = 0;
    trafficCars.length = 0;
    airTraffic.length = 0;
    policeUnits.length = 0;
    policeAir.length = 0;
    npcChases.length = 0;
    spawnTimer = 0;
    teammates = [];
    focusIndex = 0;
    lastAnnouncedStars = 0;
  }

  function spawnInteriorNPCs(count, w, d, isMilitary, worldBuilding = null) {
    clearInteriorNPCs();
    for (let i = 0; i < count; i++) {
      let lx = (Math.random() - 0.5) * (w - 4);
      let lz = (Math.random() - 0.5) * (d - 4);
      let wx = lx, wy = 0, wz = lz;
      const isClerk = worldBuilding && i === 0 && (worldBuilding.type === 'bank' || worldBuilding.type === 'store' || worldBuilding.type === 'gunshop');
      if (isClerk) {
        lx = -w * 0.5 + 4.2;
        lz = -0.8;
      }
      if (worldBuilding) {
        const wp = GTA.Interiors.localToWorld(worldBuilding, lx, lz);
        wx = wp.x; wz = wp.z; wy = worldBuilding.baseY;
      }
      const npc = createNPC({
        role: isMilitary ? 'military' : 'civ',
        x: wx, y: wy, z: wz,
        yaw: isClerk && worldBuilding ? worldBuilding.doorAngle : undefined
      });
      if (isMilitary) npc.state = 'fight';
      if (isClerk) npc.state = 'idle';
      interiorPeds.push(npc);
    }
  }

  function clearInteriorNPCs() {
    for (const n of interiorPeds) removeRig(n);
    interiorPeds.length = 0;
  }

  function setExteriorVisible(visible) {
    for (const n of peds) {
      if (!n.vehicle) {
        n.rig.root.visible = visible;
      } else {
        const v = n.vehicle;
        n.rig.root.visible = visible && !v.destroyed && (v.category === 'car' || v.category === 'bike' || v.category === 'heli');
      }
    }
  }

  function getActiveList() {
    return GTA.Interiors.isActive() ? interiorPeds : peds;
  }

  function findNearestTalkable(x, y, z, maxDist = 3.2) {
    const list = getActiveList();
    let best = null;
    let bestD = maxDist;
    for (const n of list) {
      if (n.state === 'dead' || n.vehicle) continue;
      if (Math.abs(n.y - y) > 2.5) continue;
      const d = M.dist2D(x, z, n.x, n.z);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  function interactWithNPC(npc) {
    if (!npc || npc.state === 'dead') return null;
    if (npc.role === 'military') {
      return "Soldier: Move along, civilian! Restricted area.";
    }
    if (npc.role === 'cop' || npc.role === 'swat') {
      return "Officer: Move along, citizen!";
    }
    npc.state = 'talk';
    npc.talkTimer = 2.6;
    return DIALOGUE_LINES[Math.floor(Math.random() * DIALOGUE_LINES.length)];
  }

  function damageNPC(npc, amount, attackerX, attackerZ, isPlayerAttack = true, onCrime) {
    if (npc.target || npc.state === 'dead') return;
    npc.hp -= amount;
    const dx = npc.x - attackerX;
    const dz = npc.z - attackerZ;
    const d = Math.max(0.1, Math.hypot(dx, dz));
    const knock = Math.min(14, 5.5 + amount * 0.08);
    npc.vx += (dx / d) * knock;
    npc.vz += (dz / d) * knock;
    npc.vy = Math.max(npc.vy, Math.min(8, 2.5 + amount * 0.06));
    npc.tumbleTimer = amount > 25 ? 0.65 : 0.35;

    if (npc.hp <= 0) {
      npc.hp = 0;
      npc.state = 'dead';
      if (!GTA.Interiors.isActive()) {
        GTA.Weapons.spawnWorldPickup('cash', npc.x, npc.y, npc.z, 25 + Math.floor(Math.random() * 65));
      }
      const severity=npc.role==='civ'?1:2;
      if (isPlayerAttack && onCrime) onCrime(severity);
      return severity;
    } else {
      npc.state = npc.aggressive ? 'fight' : 'flee';
      if (isPlayerAttack && onCrime) onCrime(1);
    }
  }

  function damageArea(x, y, z, radius, maxDmg, owner='player', onKill) {
    for (const n of getActiveList()) {
      if (n.state === 'dead' || n.vehicle) continue;
      const d = M.dist2D(x, z, n.x, n.z);
      if (d < radius && Math.abs(n.y - y) < 6) {
        // damageNPC returns a severity only on the transition to dead.
        const severity=damageNPC(n,maxDmg*(1-d/radius),x,z,owner==='player');
        if(severity && onKill)onKill(severity);
      }
    }
  }

  function checkBulletHit(bx, by, bz, dmg, owner) {
    for (const n of getActiveList()) {
      if (n.state === 'dead' || n.vehicle) continue;
      if (owner === 'cop' && (n.role === 'cop' || n.role === 'military')) continue;
      if (by >= n.y && by <= n.y + 1.9 && M.dist2D(bx, bz, n.x, n.z) < 0.55) {
        damageNPC(n, dmg, bx - 0.5, bz - 0.5, owner === 'player', null);
        return n;
      }
    }
    return null;
  }

  function checkPlayerMeleeHit(px, py, pz, yaw, range, dmg, onCrime) {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    let hitAny = false;
    for (const n of getActiveList()) {
      if (n.state === 'dead' || n.vehicle) continue;
      if (Math.abs(n.y - py) > 2.2) continue;
      const dx = n.x - px;
      const dz = n.z - pz;
      const d = Math.hypot(dx, dz);
      if (d <= range) {
        const dot = (dx * fx + dz * fz) / Math.max(0.01, d);
        if (dot > 0.15 || d < 0.9) {
          damageNPC(n, dmg, px, pz, true, onCrime);
          hitAny = true;
        }
      }
    }
    return hitAny;
  }

  function alertNearbyPanic(x, z, radius = 26) {
    for (const n of getActiveList()) {
      if (n.state === 'dead' || n.vehicle) continue;
      if (M.dist2D(x, z, n.x, n.z) < radius && n.role === 'civ' && !n.aggressive) {
        n.state = 'flee';
      }
    }
  }

  function alertHorn(x, z, radius = 22) {
    for (const n of getActiveList()) {
      if (n.state === 'dead' || n.vehicle) continue;
      if (M.dist2D(x, z, n.x, n.z) < radius && n.role === 'civ') {
        n.yaw = Math.atan2(x - n.x, z - n.z);
        if (GTA.World.isOnCityRoad(n.x, n.z)) n.state = 'flee';
      }
    }
  }

  function ejectDriver(vehicle, onCrime) {
    for (const n of peds) {
      if (n.vehicle === vehicle) {
        n.vehicle = null;
        vehicle.npcDriver = null;
        vehicle.driver = null;
        n.rig.root.visible = true;
        n.rig.root.scale.setScalar(1.0);
        n.rig.root.rotation.set(0, vehicle.yaw, 0);
        const rx = Math.cos(vehicle.yaw);
        const rz = -Math.sin(vehicle.yaw);
        n.x = vehicle.x - rx * 2.2;
        n.z = vehicle.z - rz * 2.2;
        n.y = GTA.World.getTerrainHeight(n.x, n.z);
        n.tumbleTimer = 0.8;
        n.state = n.aggressive ? 'fight' : 'flee';
        if (onCrime) onCrime(vehicle.type === 'police' ? 2 : 1);
        return n;
      }
    }
    return null;
  }

  function computeTrafficYaw(axis, dir) {
    if (axis === 'ns') return dir > 0 ? 0 : Math.PI;
    return dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
  }

  function computeLaneCoord(axis, dir, roadCoord) {
    if (axis === 'ns') return dir > 0 ? roadCoord - LANE_OFFSET : roadCoord + LANE_OFFSET;
    return dir > 0 ? roadCoord + LANE_OFFSET : roadCoord - LANE_OFFSET;
  }

  let teammates=[], focusIndex=0;
  const ambientRanges={
    chromebook:{pedestrians:250,traffic:400,fullPose:24},
    3:{pedestrians:320,traffic:505,fullPose:65},
    4:{pedestrians:400,traffic:615,fullPose:80},
    6:{pedestrians:640,traffic:950,fullPose:130,visiblePedSpawn:400,visibleTrafficSpawn:610},
    7:{pedestrians:820,traffic:1200,fullPose:165,visiblePedSpawn:570,visibleTrafficSpawn:830}
  };
  function getAmbientRanges(settings) {
    return settings?.lightweight ? ambientRanges.chromebook : ambientRanges[settings?.renderDist] || ambientRanges[6];
  }
  function nearbyPlayer(x,z,r) {
    return teammates.some(p=>M.distSq2D(p.x,p.z,x,z)<r*r);
  }
  function fillCrowd(px,pz,lean,ranges,warming,heading) {
    const range=ranges.pedestrians;
    const military=GTA.World.isInMilitaryBase(px,pz);
    const city=!military && GTA.World.isInCityBounds(px,pz);
    const beach=GTA.World.isBeach(px,pz);
    const target=beach?(GTA.Coast.busy?(lean?50:130):8):military ? 24 : city ? (lean?64:220) : (lean?20:42);
    const outerTarget=military ? 0 : city ? (lean?8:Math.round((range-200)*.15)) : (lean?4:12);
    let near=0,far=0;
    let total=0;
    for (const n of peds) if (!n.vehicle && n.state!=='dead') {
      total++;
      const dSq=M.distSq2D(n.x,n.z,px,pz);
      if (dSq<200*200) near++;
      else if(dSq<range*range) far++;
    }
    if (total>=320) return;
    const end=performance.now()+(lean ? .8 : 1.8);
    const block=GTA.World.BLOCK_SIZE;
    const maxTries=warming?108:12;
    const maxAdded=warming?42:3;
    for(let tries=0,added=0;(near<target||far<outerTarget) && total+added<320 && tries<maxTries && added<maxAdded;tries++){
      if (!warming && tries && performance.now()>end) break;
      const useOuter=far<outerTarget && (near>=target || (focusIndex+tries)%3===0);
      const angle=useOuter&&heading!==undefined&&tries%2===0
        ? heading+(Math.random()-.5)*Math.PI
        : Math.random()*Math.PI*2;
      const radius=useOuter ? 205+Math.random()*(range-220) : 35+Math.random()*150;
      let x=px+Math.sin(angle)*radius,z=pz+Math.cos(angle)*radius;
      if(beach&&GTA.Coast.busy&&!useOuter)z=-4660-Math.random()*91;
      if(city && Math.random()<.74){
        const offset=(Math.random()<.5?-1:1)*(13+Math.random()*2.6);
        if(Math.random()<.5)x=Math.round(x/block)*block+offset;
        else z=Math.round(z/block)*block+offset;
      }
      const distance=Math.hypot(x-px,z-pz);
      const outer=distance>=200;
      if(distance<24 || distance>=range || (outer ? far>=outerTarget : near>=target) || GTA.World.isOnRoad(x,z))continue;
      if(!GTA.Coast.busy&&GTA.World.isBeach(x,z))continue;
      const y=GTA.World.getTerrainHeight(x,z);
      if(!warming && distance<ranges.visiblePedSpawn && GTA.Visibility.inView(x,y+.9,z,4))continue;
      if(y<.5 || GTA.World.getSurfaceType(x,z)==='water' || GTA.World.resolveBuildingCollision(x,z,y,1).hit)continue;
      if(peds.some(n=>!n.vehicle && (n.x-x)**2+(n.z-z)**2<3))continue;
      const role=military?'military':Math.random()<.035?'cop':'civ';
      const n=createNPC({role,x,y,z,ambient:true});
      if(military)n.state='fight';
      peds.push(n);
      if(outer)far++;else near++;
      added++;
    }
  }

  function maintainAmbientPopulation(px, pz, wantedStars, dt, lean, ranges, warming=false, motion) {
    const focus=teammates[focusIndex++%(teammates.length+1)];
    const heading=ranges.visiblePedSpawn&&motion&&Math.hypot(motion.vx||0,motion.vz||0)>8
      ? Math.atan2(motion.vx||0,motion.vz||0) : undefined;
    fillCrowd(focus?.x??px,focus?.z??pz,lean,ranges,warming,focus?undefined:heading);
    spawnTimer -= dt;
    if (spawnTimer > 0) return;
    spawnTimer = 0.55;

    // Shed surplus ambient actors gradually after a live preset switch.
    let trim=lean && !teammates.length ? Math.min(10, peds.filter(n=>!n.vehicle && n.role==='civ').length-72) : 0;
    const pedestrianRetire=ranges.pedestrians+50;
    for (let i = peds.length - 1; i >= 0; i--) {
      const n = peds[i];
      if (n.vehicle) continue;
      const dist=M.dist2D(px,pz,n.x,n.z);
      const leavingBeach=!GTA.Coast.busy&&GTA.World.isBeach(n.x,n.z)&&dist>30&&!nearbyPlayer(n.x,n.z,30);
      const excess=(leavingBeach||trim>0 && dist>65) && n.role==='civ' && !n.aggressive &&
        (n.state==='wander'||n.state==='idle') && !GTA.Visibility.inView(n.x,n.y+1,n.z,3);
      const canRetire=dist>pedestrianRetire && !nearbyPlayer(n.x,n.z,pedestrianRetire) &&
        (!ranges.visiblePedSpawn||dist>ranges.pedestrians+230||!GTA.Visibility.inView(n.x,n.y+.9,n.z,4));
      if (excess || canRetire) {
        if(excess&&!leavingBeach) trim--;
        removeRig(n);
        peds.splice(i, 1);
      }
    }

    const trafficRetire=Math.max(680,ranges.traffic+160);
    for (let i = trafficCars.length - 1; i >= 0; i--) {
      const tc = trafficCars[i];
      if ((tc.vehicle.driver === 'player' || tc.vehicle.remoteInput)) {
        trafficCars.splice(i, 1);
        continue;
      }
      const v=tc.vehicle;
      const distance=M.dist2D(px,pz,v.x,v.z);
      if (!v.boarding && distance>trafficRetire && !nearbyPlayer(v.x,v.z,trafficRetire) &&
          (!ranges.visibleTrafficSpawn || distance>trafficRetire+320 || !GTA.Visibility.inView(v.x,v.y+1,v.z,8))) {
        if (tc.driverNpc) {
          removeRig(tc.driverNpc);
          const idx = peds.indexOf(tc.driverNpc);
          if (idx !== -1) peds.splice(idx, 1);
        }
        GTA.Vehicles.remove(tc.vehicle);
        trafficCars.splice(i, 1);
      }
    }

    // Spawn Smart Lane-Following NPC Traffic Cars (up to 96 in city, 24 on highway!)
    const centers=[{x:px,z:pz},...teammates];
    const targetTraffic=centers.some(c=>GTA.World.isInCityBounds(c.x,c.z))?(lean?32:96):(lean?12:24);
    for (let sp = 0; sp < (warming?24:lean?3:8) && trafficCars.length < targetTraffic; sp++) {
      const centerIndex=(focusIndex+sp)%centers.length;
      const {x:px,z:pz}=centers[centerIndex];
      const BS = GTA.World.BLOCK_SIZE;
      // Keep nearby lanes populated while seeding more distant road segments.
      const outer=(focusIndex+sp)%3===0;
      const ang=outer&&centerIndex===0&&heading!==undefined
        ? heading+(Math.random()-.5)*Math.PI
        : Math.random()*Math.PI*2;
      const dist=outer ? 325+Math.random()*(ranges.traffic-325) : 95+Math.random()*230;
      let sx = px + Math.cos(ang) * dist;
      let sz = pz + Math.sin(ang) * dist;

      if (GTA.World.isInCityBounds(sx, sz) && !GTA.World.isInAirport(sx, sz)) {
        const axis = Math.random() < 0.5 ? 'ns' : 'ew';
        const dir = Math.random() < 0.5 ? 1 : -1;
        let roadLine = 0;

        if (axis === 'ns') {
          const ix = Math.round(sx / BS);
          roadLine = ix * BS;
          sx = computeLaneCoord('ns', dir, roadLine);
          // Avoid spawning inside an intersection
          sz = Math.round(sz / BS) * BS + BS * (0.25 + Math.random() * 0.5);
        } else {
          const iz = Math.round(sz / BS);
          roadLine = iz * BS;
          sz = computeLaneCoord('ew', dir, roadLine);
          sx = Math.round(sx / BS) * BS + BS * (0.25 + Math.random() * 0.5);
        }

        const distance=M.dist2D(px,pz,sx,sz);
        if (distance>=65 && GTA.World.isOnCityRoad(sx,sz) && GTA.World.isInCityBounds(sx, sz) && !GTA.World.isInAirport(sx, sz)) {
          if(!warming && distance<ranges.visibleTrafficSpawn &&
            GTA.Visibility.inView(sx,GTA.World.getDriveHeight(sx,sz)+1,sz,8))continue;
          const yaw = computeTrafficYaw(axis, dir);
          const types = ['sedan', 'sedan', 'taxi', 'sports', 'bicycle', 'sport_bike', 'police'];
          const type = types[Math.floor(Math.random() * types.length)];
          const v = GTA.Vehicles.spawn(type, sx, sz, yaw);
          const driver = createNPC({ role: type === 'police' ? 'cop' : 'civ', x: sx, y: v.y, z: sz });
          driver.vehicle = v;
          driver.state = 'driving';
          driver.rig.root.visible = (v.category === 'car' || v.category === 'bike' || v.category === 'heli');
          v.driver = driver;
          v.npcDriver = { throttle: 0.4, steer: 0, speedLimit: 15.6 };
          peds.push(driver);

          trafficCars.push({
            vehicle: v,
            driverNpc: driver,
            mode: 'city',
            axis,
            dir,
            roadCoord: roadLine,
            lastTurnIx: null,
            lastTurnIz: null
          });
        }
      } else if (px > -80 && !GTA.World.isInMilitaryBase(px, pz)) {
        // Spawn Mountain Highway Traffic!
        const hw = GTA.World.HIGHWAY_POINTS;
        let bestSeg = 0, bestD = Infinity;
        for (let i = 0; i < hw.length - 1; i++) {
          const mx = (hw[i].x + hw[i + 1].x) * 0.5;
          const mz = (hw[i].z + hw[i + 1].z) * 0.5;
          const d = M.dist2D(sx, sz, mx, mz);
          if (d < bestD) { bestD = d; bestSeg = i; }
        }
        if (bestD < 650) {
          const a = hw[bestSeg];
          const b = hw[bestSeg + 1];
          const t = 0.2 + Math.random() * 0.6;
          const hDir = Math.random() < 0.5 ? 1 : -1;
          const segDx = b.x - a.x, segDz = b.z - a.z;
          const segLen = Math.hypot(segDx, segDz);
          const rx = segDz / segLen, rz = -segDx / segLen; // right side offset
          const hx = M.lerp(a.x, b.x, t) + rx * (hDir > 0 ? 4.5 : -4.5);
          const hz = M.lerp(a.z, b.z, t) + rz * (hDir > 0 ? 4.5 : -4.5);
          const distance=M.dist2D(px,pz,hx,hz);
          if (distance>65 && distance<ranges.traffic+80) {
            if(!warming && distance<ranges.visibleTrafficSpawn &&
              GTA.Visibility.inView(hx,GTA.World.getDriveHeight(hx,hz)+1,hz,8))continue;
            const yaw = Math.atan2(segDx * hDir, segDz * hDir);
            const types = ['sedan', 'military_jeep', 'dirt_bike', 'sports'];
            const type = types[Math.floor(Math.random() * types.length)];
            const v = GTA.Vehicles.spawn(type, hx, hz, yaw);
            const driver = createNPC({ role: 'civ', x: hx, y: v.y, z: hz });
            driver.vehicle = v;
            driver.state = 'driving';
            driver.rig.root.visible = (v.category === 'car' || v.category === 'bike' || v.category === 'heli');
            v.driver = driver;
            v.npcDriver = { throttle: 0.5, steer: 0, speedLimit: 22.0 };
            peds.push(driver);
            trafficCars.push({
              vehicle: v,
              driverNpc: driver,
              mode: 'highway',
              hwIdx: hDir > 0 ? bestSeg + 1 : bestSeg,
              hwDir: hDir
            });
          }
        }
      }
    }

    // Maintain 8 real flying AI aircraft (helicopters, prop planes & fighter jets) in the sky!
    for (let i = airTraffic.length - 1; i >= 0; i--) {
      const at = airTraffic[i];
      if (at.vehicle.destroyed || (at.vehicle.driver === 'player' || at.vehicle.remoteInput) || M.dist2D(px, pz, at.vehicle.x, at.vehicle.z) > 2200) {
        if (at.vehicle.driver !== 'player' && !at.vehicle.remoteInput && !at.vehicle.destroyed && M.dist2D(px, pz, at.vehicle.x, at.vehicle.z) > 2200) {
          GTA.Vehicles.remove(at.vehicle);
        }
        airTraffic.splice(i, 1);
      }
    }
    while (airTraffic.length < (lean?3:8) && !GTA.Interiors.isActive()) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 240 + Math.random() * 900;
      const sx = px + Math.cos(ang) * dist;
      const sz = pz + Math.sin(ang) * dist;
      const airTypes = ['heli', 'heli', 'plane', 'plane', 'attack_heli', 'jet'];
      const type = airTypes[Math.floor(Math.random() * airTypes.length)];
      const cruiseAlt = Math.max(115, GTA.World.getTerrainHeight(sx, sz) + 95 + Math.random() * 140);
      const yaw = ang + Math.PI * 0.5;
      const v = GTA.Vehicles.spawn(type, sx, sz, yaw, { y: cruiseAlt });
      v.gearDown = false;
      v.rotorRPM = 1.0;
      if (type === 'plane' || type === 'jet') {
        v.vx = Math.sin(yaw) * 42;
        v.vz = Math.cos(yaw) * 42;
      }
      v.driver = 'ai_pilot';
      v.npcPilot = { throttle: 0.5, steer: 0, pitch: 0, roll: 0 };
      airTraffic.push({
        vehicle: v,
        orbitCx: px + (Math.random() - 0.5) * 800,
        orbitCz: pz + (Math.random() - 0.5) * 800,
        cruiseAlt,
        radius: 380 + Math.random() * 520,
        dir: Math.random() < 0.5 ? 1 : -1
      });
    }

    // Police / SWAT / Military Tactical Chase Units (Ground and air response through 7★)
    for (let i = policeUnits.length - 1; i >= 0; i--) {
      const pu = policeUnits[i];
      if (pu.vehicle.destroyed || (pu.vehicle.driver === 'player' || pu.vehicle.remoteInput) || M.dist2D(px, pz, pu.vehicle.x, pu.vehicle.z) > 640) {
        if (pu.vehicle.driver !== 'player' && !pu.vehicle.remoteInput && M.dist2D(px, pz, pu.vehicle.x, pu.vehicle.z) > 640) {
          GTA.Vehicles.remove(pu.vehicle);
        }
        policeUnits.splice(i, 1);
      }
    }

    const desiredCops = wantedStars >= 6 ? 10 : wantedStars > 0 ? Math.min(6, wantedStars + 1) : 0;
    if (policeUnits.length < desiredCops && !GTA.Interiors.isActive()) {
      const ang = (policeUnits.length * 1.45) + (Math.random() - 0.5) * 0.6;
      const spawnAhead = wantedStars >= 2 && policeUnits.length % 3 === 1;
      let sx = px + Math.cos(ang) * (spawnAhead ? 140 : 105);
      let sz = pz + Math.sin(ang) * (spawnAhead ? 140 : 105);
      // Put city reinforcements on an open street instead of inside a block.
      if (wantedStars >= 6 && GTA.World.isInCityBounds(px,pz) && !GTA.World.isInAirport(px,pz)) {
        for (let i=0; i<12; i++) {
          const angle=ang+i*0.52;
          const x=px+Math.cos(angle)*145, z=pz+Math.sin(angle)*145;
          const ax=i%2 ? Math.round(x/160)*160 : x;
          const az=i%2 ? z : Math.round(z/160)*160;
          if (Math.hypot(ax-px,az-pz)<85 || !GTA.World.isOnCityRoad(ax,az)) continue;
          if (policeUnits.some(({vehicle:v})=>Math.hypot(v.x-ax,v.z-az)<12)) continue;
          sx=ax; sz=az;
          break;
        }
      }
      const sy = GTA.World.getTerrainHeight(sx, sz);
      if (sy > 0.5 && GTA.World.getSurfaceType(sx, sz) !== 'water') {
        let vehType = 'police';
        let officerRole = 'cop';
        if (wantedStars === 3 && policeUnits.length % 2 === 1) {
          vehType = 'swat_van';
          officerRole = 'swat';
        } else if (wantedStars === 4) {
          vehType = policeUnits.length % 2 === 0 ? 'swat_van' : 'military_jeep';
          officerRole = policeUnits.length % 2 === 0 ? 'swat' : 'military';
        } else if (wantedStars >= 6) {
          const force = ['police','swat_van','tank','military_jeep'];
          vehType = force.find(type => !policeUnits.some(unit => unit.vehicle.type === type))
            || force[policeUnits.length % force.length];
          officerRole = vehType === 'police' ? 'cop' : vehType === 'swat_van' ? 'swat' : 'military';
        } else if (wantedStars >= 5) {
          vehType = policeUnits.length < 2 ? 'tank' : 'military_jeep';
          officerRole = 'military';
        } else if (GTA.World.isInMilitaryBase(px, pz)) {
          vehType = 'military_jeep';
          officerRole = 'military';
        }

        const v = GTA.Vehicles.spawn(vehType, sx, sz, Math.atan2(px - sx, pz - sz));
        v.sirenOn = (vehType === 'police' || vehType === 'swat_van');
        const cop = createNPC({ role: officerRole, x: sx, y: v.y, z: sz });
        cop.vehicle = v;
        cop.state = 'driving';
        cop.rig.root.visible = (v.category === 'car' || v.category === 'bike' || v.category === 'heli');
        v.driver = cop;
        v.npcDriver = { throttle: 0.85, steer: 0 };
        peds.push(cop);
        policeUnits.push({
          vehicle: v,
          cop,
          tactic: spawnAhead ? 'flank' : (policeUnits.length % 3 === 2 ? 'pit' : 'pursue'),
          flankSign: (policeUnits.length & 1) ? 1 : -1
        });
      }
    }

    // Police / Military Air Support (3★ Chopper, 4★ Attack Heli, 5★ Attack Heli + Fighter Jet!)
    for (let i = policeAir.length - 1; i >= 0; i--) {
      const pa = policeAir[i];
      if (pa.vehicle.destroyed || (pa.vehicle.driver === 'player' || pa.vehicle.remoteInput) || wantedStars < 3 || M.dist2D(px, pz, pa.vehicle.x, pa.vehicle.z) > 1500) {
        if (pa.vehicle.driver !== 'player' && !pa.vehicle.remoteInput && M.dist2D(px, pz, pa.vehicle.x, pa.vehicle.z) > 1500) {
          GTA.Vehicles.remove(pa.vehicle);
        }
        policeAir.splice(i, 1);
      }
    }
    const desiredAir = wantedStars >= 6 ? 4 : wantedStars >= 5 ? 2 : (wantedStars >= 3 ? 1 : 0);
    while (policeAir.length < desiredAir && !GTA.Interiors.isActive()) {
      const aType = wantedStars >= 5 && (!policeAir.some(a => a.vehicle.type === 'jet') || policeAir.length === 3) ? 'jet' : (wantedStars >= 4 ? 'attack_heli' : 'heli');
      const ang = Math.random() * Math.PI * 2;
      const sx = px + Math.cos(ang) * 260;
      const sz = pz + Math.sin(ang) * 260;
      const alt = Math.max(90, GTA.World.getTerrainHeight(sx, sz) + (aType === 'jet' ? 145 : 75));
      const v = GTA.Vehicles.spawn(aType, sx, sz, Math.atan2(px - sx, pz - sz), { y: alt });
      v.gearDown = false;
      v.rotorRPM = 1.0;
      if (aType === 'jet') { v.vx = Math.sin(v.yaw) * 70; v.vz = Math.cos(v.yaw) * 70; }
      v.driver = 'ai_police_air';
      v.npcPilot = { throttle: 0.6, steer: 0, pitch: 0.3, roll: 0 };
      policeAir.push({ vehicle: v, cruiseAlt: alt, fireTimer: 1.5, dir: Math.random() < 0.5 ? 1 : -1 });
    }

    // Random Ambient NPC Police Chases (independent of player wanted level!)
    for (let i = npcChases.length - 1; i >= 0; i--) {
      const ch = npcChases[i];
      ch.timer -= dt;
      if (ch.suspectVeh.destroyed || (ch.suspectVeh.driver === 'player' || ch.suspectVeh.remoteInput) || ch.timer <= 0 || M.dist2D(px, pz, ch.suspectVeh.x, ch.suspectVeh.z) > 540) {
        if (ch.suspectVeh.driver !== 'player' && !ch.suspectVeh.remoteInput && M.dist2D(px, pz, ch.suspectVeh.x, ch.suspectVeh.z) > 540) {
          GTA.Vehicles.remove(ch.suspectVeh);
        }
        for (const c of ch.cops) {
          if (c.veh.driver !== 'player' && !c.veh.remoteInput && M.dist2D(px, pz, c.veh.x, c.veh.z) > 540) GTA.Vehicles.remove(c.veh);
        }
        npcChases.splice(i, 1);
      }
    }
    if (false && npcChases.length < 1 && !GTA.Interiors.isActive() && GTA.World.isInCityBounds(px, pz) && Math.random() < 0.008) {
      const BS = GTA.World.BLOCK_SIZE;
      const ix = Math.round((px + (Math.random() < 0.5 ? 180 : -180)) / BS);
      const axis = Math.random() < 0.5 ? 'ns' : 'ew';
      const dir = Math.random() < 0.5 ? 1 : -1;
      const sx = axis === 'ns' ? ix * BS + (dir > 0 ? -LANE_OFFSET : LANE_OFFSET) : px + (Math.random() - 0.5) * 160;
      const sz = axis === 'ns' ? pz + (Math.random() - 0.5) * 160 : Math.round(pz / BS) * BS + (dir > 0 ? LANE_OFFSET : -LANE_OFFSET);
      if (GTA.World.isInCityBounds(sx, sz) && !GTA.World.isInAirport(sx, sz) && M.dist2D(px, pz, sx, sz) > 75) {
        const yaw = computeTrafficYaw(axis, dir);
        const susV = GTA.Vehicles.spawn(Math.random() < 0.5 ? 'sports' : 'sedan', sx, sz, yaw);
        const susNpc = createNPC({ role: 'civ', x: sx, y: susV.y, z: sz });
        susNpc.vehicle = susV; susNpc.state = 'driving'; susNpc.rig.root.visible = (susV.category === 'car' || susV.category === 'bike' || susV.category === 'heli');
        susV.driver = susNpc;
        susV.npcDriver = { throttle: 0.92, steer: 0 };
        peds.push(susNpc);

        const chaseCops = [];
        for (let k = 0; k < 2; k++) {
          const cx = sx - Math.sin(yaw) * (18 + k * 14);
          const cz = sz - Math.cos(yaw) * (18 + k * 14);
          const cpV = GTA.Vehicles.spawn('police', cx, cz, yaw);
          cpV.sirenOn = true;
          const cpNpc = createNPC({ role: 'cop', x: cx, y: cpV.y, z: cz });
          cpNpc.vehicle = cpV; cpNpc.state = 'driving'; cpNpc.rig.root.visible = false;
          cpV.driver = cpNpc;
          cpV.npcDriver = { throttle: 0.95, steer: 0 };
          peds.push(cpNpc);
          chaseCops.push({ veh: cpV, npc: cpNpc });
        }
        npcChases.push({ suspectVeh: susV, suspectNpc: susNpc, cops: chaseCops, timer: 45 });
        if (wantedStars === 0 && GTA.HUD && Math.random() < 0.35) {
          GTA.HUD.showDialogue('LSPD Radio: All nearby units — pursuing stolen vehicle in this sector!', 3.8);
        }
      }
    }
  }

  function updateTrafficAndPolice(dt, timeSec, player, wantedStars) {
    const BS = GTA.World.BLOCK_SIZE;


    const pedestrians=[player,...teammates].filter(p=>!p.vehicle);
    for (const tc of trafficCars) {
      const v = tc.vehicle;
      if (tc.driverNpc?.vehicle!==v || v.boarding || (v.driver === 'player' || v.remoteInput) || v.destroyed) continue;

      // Distant drivers keep their last inputs between decisions.
      const distance2=M.distSq2D(player.x,player.z,v.x,v.z);
      if (distance2>80*80 && v.npcDriver && timeSec<tc.nextDecision) continue;
      tc.nextDecision=timeSec+(distance2>230*230?0.12:0.06)+0.003*(v.id%9);
      if (tc.mode === 'highway') {
        const hw = GTA.World.HIGHWAY_POINTS;
        const target = hw[tc.hwIdx] || hw[0];
        const dTarget = M.dist2D(v.x, v.z, target.x, target.z);
        if (dTarget < 28) {
          tc.hwIdx += tc.hwDir;
          if (tc.hwIdx >= hw.length) { tc.hwIdx = hw.length - 2; tc.hwDir = -1; }
          if (tc.hwIdx < 0) { tc.hwIdx = 1; tc.hwDir = 1; }
        }
        const curTarget = hw[tc.hwIdx] || hw[0];
        const desiredYaw = Math.atan2(curTarget.x - v.x, curTarget.z - v.z);
        const steer = M.clamp(M.wrapAngle(desiredYaw - v.yaw) * 2.0, -1, 1);
        const spd = Math.hypot(v.vx, v.vz);
        const limitMS = 50 / (GTA.Vehicles.MPH_SCALE || 1.15);
        v.npcDriver = {
          throttle: spd < limitMS ? 0.65 : 0,
          steer,
          handbrake: false,
          speedLimit: limitMS
        };
        continue;
      }

      // Turn around cleanly if reaching city boundary or airport border
      if (v.x < -7400 && tc.axis === 'ew' && tc.dir < 0) tc.dir = 1;
      if (v.x > -240 && tc.axis === 'ew' && tc.dir > 0) tc.dir = -1;
      if (v.z < -7400 && tc.axis === 'ns' && tc.dir < 0) tc.dir = 1;
      if (v.z > 4300 && tc.axis === 'ns' && tc.dir > 0) tc.dir = -1;

      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const speed = Math.hypot(v.vx, v.vz);

      // 1. Look ahead to next intersection on this road
      const ix = Math.round(v.x / BS);
      const iz = Math.round(v.z / BS);
      let nextIx = ix;
      let nextIz = iz;
      if (tc.axis === 'ns') {
        nextIz = tc.dir > 0 ? Math.ceil(v.z / BS) : Math.floor(v.z / BS);
      } else {
        nextIx = tc.dir > 0 ? Math.ceil(v.x / BS) : Math.floor(v.x / BS);
      }
      const interX = nextIx * BS;
      const interZ = nextIz * BS;
      const distToInter = tc.axis === 'ns' ? (interZ - v.z) * tc.dir : (interX - v.x) * tc.dir;

      // 2. Check Traffic Light at upcoming intersection!
      let stopForLight = false;
      if (distToInter > 15 && distToInter < 48) {
        const tl = GTA.World.getTrafficLightState(nextIx, nextIz, timeSec);
        const mySignal = tc.axis === 'ns' ? tl.ns : tl.ew;
        if (mySignal === 'red' || mySignal === 'yellow') {
          stopForLight = true;
        }
      }

      // 3. Decide turn at green intersection (once per intersection)
      if (Math.abs(distToInter) < 5.5 && (tc.lastTurnIx !== nextIx || tc.lastTurnIz !== nextIz)) {
        tc.lastTurnIx = nextIx;
        tc.lastTurnIz = nextIz;
        // Only choose streets that reach the next intersection, including at the beach.
        const connected=(axis,dir)=>{
          const ix=nextIx-(axis==='ew'&&dir<0?1:0);
          const iz=nextIz-(axis==='ns'&&dir<0?1:0);
          const cell=GTA.World.getMapStreetCell(ix,iz);
          return cell?.[axis==='ns'?'westMode':'northMode']==='full';
        };
        const straight=connected(tc.axis,tc.dir);
        if(!straight||Math.random()<.32){
          const axis=tc.axis==='ns'?'ew':'ns';
          const options=[-1,1].filter(dir=>connected(axis,dir));
          if(options.length){
            tc.axis=axis;
            tc.dir=options[Math.floor(Math.random()*options.length)];
            tc.roadCoord=axis==='ns'?interX:interZ;
          }else if(!straight)tc.dir*=-1;
        }
      }

      // 4. Check obstacles/vehicles/player ahead in same lane!
      let obstacleAhead = false;
      let slowAhead = false;
      for (const other of GTA.Vehicles.nearbyVehicles(v.x,v.z,40)) {
        if (other === v) continue;
        const dx = other.x - v.x;
        if (dx > 40 || dx < -40) continue;
        const dz = other.z - v.z;
        if (dz > 40 || dz < -40) continue;
        const dSq = dx * dx + dz * dz;
        if (dSq > 1600) continue; // >40m
        const d = Math.sqrt(dSq);
        const fwdDot = (dx * fx + dz * fz) / Math.max(0.1, d);
        const latDist = Math.abs(dx * fz - dz * fx);
        if (fwdDot > 0.7 && latDist < 3.2) {
          if (d < 17) obstacleAhead = true;
          else if (d < 34) slowAhead = true;
        }
      }

      // Check all players on foot in this lane.
      for (const actor of pedestrians) {
        const dx = actor.x - v.x;
        const dz = actor.z - v.z;
        const d = Math.hypot(dx, dz);
        const fwdDot = (dx * fx + dz * fz) / Math.max(0.1, d);
        const latDist = Math.abs(dx * fz - dz * fx);
        if (d < 17 && fwdDot > 0.75 && latDist < 2.8) {
          obstacleAhead = true;
        }
      }

      // 5. Steer smoothly onto target lane look-ahead point!
      const laneCoord = computeLaneCoord(tc.axis, tc.dir, tc.roadCoord);
      let targetX, targetZ;
      if (tc.axis === 'ns') {
        targetX = laneCoord;
        targetZ = v.z + tc.dir * 26;
      } else {
        targetX = v.x + tc.dir * 26;
        targetZ = laneCoord;
      }

      const desiredYaw = Math.atan2(targetX - v.x, targetZ - v.z);
      const yawErr = M.wrapAngle(desiredYaw - v.yaw);
      const steer = M.clamp(yawErr * 2.0, -1, 1);

      // 6. Obey posted speed limit calibrated to world scale!
      const limitMPH = GTA.World.getSpeedLimitMPH(v.x, v.z);
      const limitMS = limitMPH / (GTA.Vehicles.MPH_SCALE || 1.15);

      let throttle = 0;
      let handbrake = false;
      if (stopForLight || obstacleAhead) {
        throttle = speed > 1.0 ? -0.9 : 0;
        handbrake = true;
      } else {
        const targetSpeed = slowAhead ? limitMS * 0.55 : limitMS;
        throttle = speed < targetSpeed ? 0.58 : 0.0;
      }

      v.npcDriver = {
        throttle,
        steer,
        handbrake,
        speedLimit: limitMS
      };
    }

    // Update flying AI Helicopters, Prop Planes & Fighter Jets!
    for (const at of airTraffic) {
      const v = at.vehicle;
      if (v.driver !== 'ai_pilot' || v.destroyed) continue;
      const dx = at.orbitCx - v.x;
      const dz = at.orbitCz - v.z;
      const d = Math.hypot(dx, dz);
      const tangentYaw = Math.atan2(dx, dz) + at.dir * (d > at.radius ? 0.85 : Math.PI * 0.52);
      const yawErr = M.wrapAngle(tangentYaw - v.yaw);
      const altErr = M.clamp((at.cruiseAlt - v.y) * 0.04, -0.5, 0.5);

      if (v.category === 'heli') {
        v.npcPilot = {
          throttle: M.clamp(altErr * 2.0, -0.4, 0.8),
          steer: M.clamp(yawErr * 1.5, -1, 1),
          pitch: 0.45,
          roll: M.clamp(-yawErr * 0.6, -0.4, 0.4)
        };
      } else {
        v.npcPilot = {
          throttle: 0.85,
          steer: M.clamp(yawErr * 1.1, -0.7, 0.7),
          pitch: M.clamp(-altErr * 0.9, -0.35, 0.35),
          roll: M.clamp(-yawErr * 0.9, -0.55, 0.55)
        };
      }
    }

    // Ambient NPC-vs-Police chases!
    for (const ch of npcChases) {
      const sv = ch.suspectVeh;
      if (sv.driver !== 'player' && !sv.remoteInput && !sv.destroyed) {
        const wobble = Math.sin(timeSec * 1.4 + sv.id) * 0.25;
        const col = GTA.World.resolveBuildingCollision(sv.x + Math.sin(sv.yaw) * 14, sv.z + Math.cos(sv.yaw) * 14, sv.y, 2.5);
        sv.npcDriver = {
          throttle: 0.92,
          steer: col.hit ? 0.9 : wobble,
          speedLimit: 48
        };
      }
      for (let idx = 0; idx < ch.cops.length; idx++) {
        const c = ch.cops[idx];
        const cv = c.veh;
        if ((cv.driver === 'player' || cv.remoteInput) || cv.destroyed) continue;
        cv.sirenOn = true;
        const offsetAngle = idx === 0 ? 0 : 0.14;
        const tx = sv.x + Math.sin(sv.yaw + Math.PI * 0.5) * (idx * 3.5);
        const tz = sv.z + Math.cos(sv.yaw + Math.PI * 0.5) * (idx * 3.5);
        const targetYaw = Math.atan2(tx - cv.x, tz - cv.z) + offsetAngle;
        const diff = M.wrapAngle(targetYaw - cv.yaw);
        cv.npcDriver = {
          throttle: 0.96,
          steer: M.clamp(diff * 2.0, -1, 1),
          speedLimit: 54
        };
      }
    }

    // Police & Military Air Support (tracking player + firing rockets at 4★+)
    for (const pa of policeAir) {
      const v = pa.vehicle;
      if (v.driver !== 'ai_police_air' || v.destroyed) continue;
      if (wantedStars === 0) {
        v.npcPilot = { throttle: 0.3, steer: 0.4, pitch: 0.2, roll: 0 };
        continue;
      }
      const dx = player.x - v.x;
      const dz = player.z - v.z;
      const d = Math.hypot(dx, dz);
      const orbitYaw = Math.atan2(dx, dz) + pa.dir * (d > 170 ? 0.2 : Math.PI * 0.48);
      const yawErr = M.wrapAngle(orbitYaw - v.yaw);
      const altErr = M.clamp((pa.cruiseAlt - v.y) * 0.04, -0.5, 0.5);
      v.npcPilot = {
        throttle: v.category === 'heli' ? M.clamp(altErr * 2.2, -0.4, 0.85) : 0.9,
        steer: M.clamp(yawErr * 1.5, -1, 1),
        pitch: v.category === 'heli' ? 0.42 : M.clamp(-altErr * 0.8, -0.35, 0.35),
        roll: M.clamp(-yawErr * 0.55, -0.45, 0.45)
      };
      if (v.spec.armed && d < 320 && wantedStars >= 4) {
        pa.fireTimer -= dt;
        if (pa.fireTimer <= 0) {
          pa.fireTimer = v.category === 'jet' ? 2.4 : 1.9;
          GTA.Weapons.fireVehicleWeapon(v, 'cop', { x: player.x, y: player.y, z: player.z });
        }
      }
    }

    // Tactical Police, SWAT & Rhino Tank pursuit units!
    const pSpd = Math.hypot(player.vx || 0, player.vz || 0);
    for (const pu of policeUnits) {
      const v = pu.vehicle;
      const cop = pu.cop;
      if (v.boarding || (v.driver === 'player' || v.remoteInput) || v.destroyed) continue;
      const dx = player.x - v.x;
      const dz = player.z - v.z;
      const d = Math.hypot(dx, dz);

      if (wantedStars === 0) {
        v.sirenOn = false;
        v.npcDriver = { throttle: 0, steer: 0, handbrake: true };
        continue;
      }

      v.sirenOn = (v.type === 'police' || v.type === 'swat_van');
      const leadSec = pu.tactic === 'flank' ? 1.4 : (pu.tactic === 'pit' ? 0.65 : 0.25);
      const sideOff = pu.tactic === 'flank' && d > 18 ? pu.flankSign * 8.5 : 0;
      const aimX = player.x + (player.vx || 0) * leadSec + Math.cos(player.yaw || 0) * sideOff;
      const aimZ = player.z + (player.vz || 0) * leadSec - Math.sin(player.yaw || 0) * sideOff;

      // Rhino Tank aims turret at player and fires explosive 120mm shells!
      let turretYaw;
      if (v.type === 'tank') {
        turretYaw = Math.atan2(dx, dz);
        if (d < 170 && Math.abs(v.y - player.y) < 20) {
          if (v.fireCooldown <= 0) {
            v.fireCooldown = 2.6;
            GTA.Weapons.fireVehicleWeapon(v, 'cop', { x: player.x, y: player.y, z: player.z });
          }
        }
      }

      const stopRange = v.type === 'tank' ? 28 : (player.vehicle ? 8.5 : 15);
      if (d < stopRange && !player.vehicle && v.type !== 'tank') {
        v.npcDriver = { throttle: 0, steer: 0, handbrake: true };
        if (cop.vehicle) {
          cop.vehicle = null;
          v.driver = null;
          v.npcDriver = null;
          cop.x = v.x + 2.2;
          cop.z = v.z;
          cop.y = v.y;
          cop.rig.root.visible = true;
          cop.state = 'fight';
        }
      } else if (v.type === 'tank' && d < 24) {
        v.npcDriver = { throttle: 0, steer: 0, handbrake: true, turretYaw };
      } else {
        const targetYaw = Math.atan2(aimX - v.x, aimZ - v.z);
        const diff = M.wrapAngle(targetYaw - v.yaw);
        v.npcDriver = {
          throttle: d > 12 ? (wantedStars >= 3 ? 0.96 : 0.88) : 0.25,
          steer: M.clamp(diff * 1.9, -1, 1),
          speedLimit: v.type === 'tank' ? 24 : 58,
          turretYaw
        };
      }
    }

    // Police Tactical Subtitle Callouts!
    if (wantedStars > 0 && !GTA.Interiors.isActive()) {
      copTalkTimer -= dt;
      if (wantedStars !== lastAnnouncedStars) {
        lastAnnouncedStars = wantedStars;
        copTalkTimer = Math.min(copTalkTimer, 0.35);
      }
      if (copTalkTimer <= 0 && GTA.HUD) {
        copTalkTimer = 7.5 + Math.random() * 4.5;
        let line = null;
        if (wantedStars >= 4) {
          line = COP_LINES_HIGH_STARS[Math.floor(Math.random() * COP_LINES_HIGH_STARS.length)];
        } else if (wantedStars === 3) {
          line = Math.random() < 0.55
            ? COP_LINES_SWAT[Math.floor(Math.random() * COP_LINES_SWAT.length)]
            : COP_LINES_SURRENDER[Math.floor(Math.random() * COP_LINES_SURRENDER.length)];
        } else {
          const nearCop = policeUnits.some(u => M.dist2D(player.x, player.z, u.vehicle.x, u.vehicle.z) < 55);
          line = nearCop || pSpd < 10
            ? COP_LINES_SURRENDER[Math.floor(Math.random() * COP_LINES_SURRENDER.length)]
            : COP_LINES_TACTICAL[Math.floor(Math.random() * COP_LINES_TACTICAL.length)];
        }
        if (line) GTA.HUD.showDialogue(line, 4.2);
      }
    } else {
      lastAnnouncedStars = 0;
    }
  }

  function dispersePolice() {
    for (const n of peds) {
      if ((n.role === 'cop' || n.role === 'swat' || n.role === 'military') && n.state === 'fight') {
        n.state = 'wander';
      }
    }
    for (const pu of policeUnits) {
      pu.vehicle.sirenOn = false;
    }
  }

  function hasNearbyCop(px, pz, maxDist = 36) {
    for (const pu of policeUnits) {
      if (M.dist2D(px, pz, pu.vehicle.x, pu.vehicle.z) < maxDist) return true;
    }
    for (const n of peds) {
      if ((n.role === 'cop' || n.role === 'swat' || n.role === 'military') && n.state !== 'dead' && !n.vehicle && M.dist2D(px, pz, n.x, n.z) < maxDist) {
        return true;
      }
    }
    return false;
  }

  function isPlayerSpottedByPolice(px, pz) {
    for (const pu of policeUnits) {
      if (!pu.vehicle.destroyed && M.dist2D(px, pz, pu.vehicle.x, pu.vehicle.z) < 175) return true;
    }
    for (const pa of policeAir) {
      if (!pa.vehicle.destroyed && M.dist2D(px, pz, pa.vehicle.x, pa.vehicle.z) < 300) return true;
    }
    for (const n of peds) {
      if ((n.role === 'cop' || n.role === 'swat' || n.role === 'military') && n.state !== 'dead' && !n.vehicle && M.dist2D(px, pz, n.x, n.z) < 110) {
        return true;
      }
    }
    return false;
  }

  function removeRig(n) {
    scene.remove(n.rig.root);
    n.rig.realisticGroup?.traverse(o=>o.skeleton?.dispose());
  }

  function clearExterior() {
    for (const n of peds) removeRig(n);
    for (const list of [peds,trafficCars,airTraffic,policeUnits,policeAir,npcChases]) list.length=0;
    spawnTimer=0;
  }

  function packCrowd() {
    return peds.map(n=>[n.netId,n.role,n.vehicle?.id||0,Math.round(n.x*100),Math.round(n.y*100),
      Math.round(n.z*100),Math.round(n.yaw*1000),Math.round(n.hp),n.state,n.weapon,n.state==='dead'?'dead':n.tumbleTimer>0?'tumble':n.pose||'idle',
      n.tumbleTimer>0&&n.rig.ragdollMotion?n.rig.ragdollHit:null,Math.abs(n.vy)<.01]);
  }

  function readCrowd(rows,cars,time) {
    for (const v of cars.values()) {
      if (v.replicaDriver && v.driver===v.replicaDriver) v.driver=null;
      v.replicaDriver=null;
    }
    const old=new Map(peds.map(n=>[n.netId,n]));
    let budget=6, done=true;
    for (const row of rows) {
      const [netId,role,vid,px,py,pz,yaw,hp,state,weapon,pose,ragdoll,grounded]=row;
      let n=old.get(netId);
      old.delete(netId);
      const vehicle=cars.get(vid);
      if (vid && !vehicle) { done=false; continue; }
      const x=px/100,y=py/100,z=pz/100;
      if (!n) {
        if (budget--<=0) { done=false; continue; }
        n=createNPC({netId,role,x,y,z,ambient:true});
        peds.push(n);
      }
      if (n.vehicle && !vehicle) {
        n.rig.root.scale.setScalar(1);
        n.rig.root.rotation.set(0,0,0);
      }
      if (!n.motion || n.vehicle!==vehicle) n.motion=new GTA.MotionBuffer(150);
      n.motion.push(time,{x,y,z,yaw:yaw/1000});
      Object.assign(n,{vehicle,hp,state,weapon,pose,target:{grounded}});
      if(ragdoll)GTA.Character.startImpactRagdoll(n.rig,ragdoll.speed,ragdoll.side,ragdoll.id);
      if (vehicle) {
        vehicle.replicaDriver=n;
        if (!vehicle.driver && !vehicle.boarding) vehicle.driver=n;
      }
    }
    if (old.size) for (let i=peds.length-1;i>=0;i--) {
      if (old.has(peds[i].netId)) { removeRig(peds[i]); peds.splice(i,1); }
    }
    return done;
  }

  function update(dt, timeSec, player, wantedStars, onCrime) {
    const inInt = GTA.Interiors.isActive();
    const worldSp = GTA.Interiors.isWorldSpace && GTA.Interiors.isWorldSpace();
    const inLocalInt = inInt && !worldSp;
    const replica=GTA.SharedWorld?.active;
    const settings=GTA.HUD?.getSettings?.();
    const lean=settings?.lightweight;
    const ranges=getAmbientRanges(settings);
    if (!inLocalInt && !replica) {
      teammates=GTA.Coop?.hosting?GTA.Coop.getRemotePlayers().filter(p=>!p.dead):[];
      maintainAmbientPopulation(player.x, player.z, wantedStars, dt, lean, ranges,false,player.vehicle||player);
      updateTrafficAndPolice(dt, timeSec, player, wantedStars);
    }

    const list = getActiveList();
    const frameDt=dt;
    const fullPose=ranges.fullPose;
    const drawDistance=ranges.pedestrians+(ranges.visiblePedSpawn?230:50);
    let modelBudget=lean?1:2;
    for (const n of list) {
      let dt=frameDt;
      if (n.beingPulled) continue;
      if (n.vehicle) {
        const v = n.vehicle;
        if (replica && (v.driver==='player' || String(v.driver).startsWith('remote:'))) {
          n.rig.root.visible=false;
          continue;
        }
        const dVehSq = (v.x - player.x) * (v.x - player.x) + (v.z - player.z) * (v.z - player.z);
        const showDriver = !v.destroyed && dVehSq <= (lean && v.category!=="bike" ? 22*22 : 85*85) &&
          GTA.Visibility.inView(v.x,v.y+1,v.z,4) && (v.category === 'bike' || v.category === 'car' || v.category === 'heli');
        n.rig.root.visible = showDriver;
        if (showDriver) {
          GTA.Character.setLodMode(n.rig, false);
          const seat = GTA.Vehicles.getSeatTransform(v);
          n.rig.root.scale.setScalar(v.category === 'car' ? 0.80 : 1.0);
          n.rig.root.position.set(seat.x, seat.y, seat.z);
          n.rig.root.rotation.order = 'YXZ';
          n.rig.root.rotation.y = v.yaw;
          n.rig.root.rotation.x = -v.pitch;
          n.rig.root.rotation.z = v.roll;
          n.poseDebt=(n.poseDebt||0)+dt;
          if (dVehSq>28*28 && n.poseDebt<0.05 && !v.boarding) continue;
          GTA.Performance.counts.poses++;
          GTA.Character.updateAnimation(n.rig, n.poseDebt, {
            state: v.category === 'bike' ? 'drive_bike' : 'drive_car',
            steer: (v.steerAngle || 0) * 2,
            wheelie: v.wheelieAngle || 0
          });
          n.poseDebt=0;
        }
        continue;
      }

      if (replica && n.target) {
        const t=n.motion.sample(), blend=1-Math.exp(-30*dt);
        const dx=t.x-n.x,dz=t.z-n.z,d=Math.hypot(dx,dz);
        n.x=M.lerp(n.x,t.x,d>6?1:blend);
        n.z=M.lerp(n.z,t.z,d>6?1:blend);
        n.y=M.lerp(n.y,t.y,d>6?1:blend);
        n.yaw=M.lerpAngle(n.yaw,t.yaw,blend);
        const root=n.rig.root;
        root.position.set(n.x,n.y,n.z);
        root.rotation.y=n.yaw;
        const dist=M.dist2D(n.x,n.z,player.x,player.z);
        root.visible=!inLocalInt && dist<drawDistance;
        if (!root.visible || !GTA.Visibility.inView(n.x,n.y+1,n.z,3)) continue;
        if (dist<fullPose && modelBudget>0 && !n.rig.realisticGroup && GTA.Models.isRealistic()) {
          GTA.Character.syncRealisticModel(n.rig);
          modelBudget--;
        }
        GTA.Character.setLodMode(n.rig,dist>fullPose);
        if(dist>fullPose){
          if(n.state==='dead'||n.pose==='tumble'){
            GTA.Character.updateRagdollProxy(n.rig,dt,n.state==='dead'?'dead':'tumble',n.target.grounded!==false);
          }else{
            n.rig.lodGroup.rotation.set(0,0,0);
            n.rig.lodGroup.position.set(0,0,0);
            n.rig.ragdollMotion=null;
            n.rig.ragdollHit=null;
          }
        }
        else GTA.Character.updateAnimation(n.rig,dt,{state:n.state==='dead'?'dead':n.pose,
          speed:n.pose==='run'?5:n.pose==='walk'?1.6:0,moveX:dx/(d||1),moveZ:dz/(d||1),
          grounded:n.target.grounded!==false,aiming:n.state==='fight',weapon:n.state==='fight'?n.weapon:'fists'});
        continue;
      }
      const dPlayer = M.dist2D(n.x, n.z, player.x, player.z);
      if (!inInt && dPlayer > drawDistance && !nearbyPlayer(n.x,n.z,drawDistance)) {
        n.rig.root.visible = false;
        continue;
      }
      const inView=GTA.Visibility.inView(n.x,n.y+0.9,n.z,3);
      const background=!inInt && dPlayer>36 && n.tumbleTimer<=0 &&
        (n.state==='wander' || n.state==='idle') && !n.aggressive;
      const interval=background ? (!inView||dPlayer>230?0.13:dPlayer>90?0.066:0.032) : 0;
      n.simDebt=(n.simDebt||0)+dt;
      if (n.simDebt<interval && n.wasVisible===inView && n.rig.root.visible) {
        // The traffic sweep covers this frame, even when a distant walker's
        // next movement tick has been deferred.
        if(inInt||replica||!hitPedestrian(n,n.x,n.z,frameDt,player,onCrime))continue;
      }
      dt=n.simDebt;
      n.simDebt=0;
      n.wasVisible=inView;
      n.rig.root.visible = true;
      const useLod = !inInt && dPlayer > fullPose;
      if(!useLod && inView && !n.rig.realisticGroup && modelBudget>0 &&
          GTA.Models.isRealistic() && GTA.Models.has(n.rig.realisticKey)){
        GTA.Character.syncRealisticModel(n.rig);
        modelBudget--;
      }
      GTA.Character.setLodMode(n.rig, useLod);

      if (n.state === 'dead'&&n.tumbleTimer<=0) {
        n.y=inInt?(GTA.Interiors.getFloorY?.()??0):GTA.World.getDriveHeight(n.x,n.z,n.y);
        n.rig.root.position.set(n.x,n.y,n.z);
        n.rig.root.rotation.set(0,n.yaw,0);
        if (!useLod && inView) GTA.Character.updateAnimation(n.rig, dt, { state: 'dead' });
        else GTA.Character.updateRagdollProxy(n.rig,dt,'dead',true);
        continue;
      }
      if (n.rig.lodGroup && !useLod) n.rig.lodGroup.rotation.x = 0;

      if (n.tumbleTimer > 0) {
        const startX=n.x,startZ=n.z;
        n.tumbleTimer -= dt;
        n.vy -= 9.81 * dt;
        n.x += n.vx * dt;
        n.z += n.vz * dt;
        n.y += n.vy * dt;
        const col=inInt?GTA.Interiors.resolveCollision(n.x,n.z,.38):GTA.World.resolveBuildingCollision(n.x,n.z,n.y,.38);
        if(inInt||col.hit){n.x=col.x;n.z=col.z;}
        const gY=inInt?GTA.Interiors.getFloorY():GTA.World.getDriveHeight(n.x,n.z,n.y);
        const friction=Math.exp(-(n.y>gY+.1 ? .4 : 4.5)*dt);
        n.vx*=friction;n.vz*=friction;
        if(n.y>gY)n.tumbleTimer=Math.max(.18,n.tumbleTimer);
        if (n.y <= gY) { n.y = gY; n.vy = 0; }
        n.rig.root.position.set(n.x, n.y, n.z);
        if(!inInt&&!replica){
          hitPedestrian(n,startX,startZ,frameDt,player,onCrime);
          GTA.Vehicles.resolvePersonCollision(n,startX,startZ);
          n.rig.root.position.set(n.x,n.y,n.z);
        }
        if(useLod||!inView)GTA.Character.updateRagdollProxy(n.rig,dt,'tumble',n.vy===0);
        else GTA.Character.updateAnimation(n.rig,dt,{state:'tumble',grounded:n.vy===0});
        continue;
      }
      n.rig.lodGroup.rotation.set(0,0,0);
      n.rig.lodGroup.position.set(0,0,0);
      if(useLod||!inView){
        n.rig.ragdollMotion=null;
        n.rig.ragdollHit=null;
      }

      if (n.attackCooldown > 0) n.attackCooldown -= dt;

      let targetSpeed = 0;
      let animState = 'idle';

      if ((n.role === 'cop' || n.role === 'swat' || n.role === 'military') && wantedStars > 0 && dPlayer < 95) {
        n.state = 'fight';
      } else if ((n.role === 'cop' || n.role === 'swat' || n.role === 'military') && wantedStars === 0 && n.state === 'fight') {
        n.state = 'wander';
      }

      if (n.state === 'talk') {
        n.talkTimer -= dt;
        n.yaw = Math.atan2(player.x - n.x, player.z - n.z);
        animState = 'talk';
        if (n.talkTimer <= 0) n.state = 'wander';
      } else if (n.state === 'flee') {
        n.yaw = Math.atan2(n.x - player.x, n.z - player.z);
        targetSpeed = 6.2;
        animState = 'run';
        if (dPlayer > 65) n.state = 'wander';
      } else if (n.state === 'fight') {
        const dx = player.x - n.x;
        const dz = player.z - n.z;
        n.yaw = Math.atan2(dx, dz);

        if (n.weapon === 'fists') {
          if (dPlayer > 1.7) {
            targetSpeed = 5.4;
            animState = 'run';
          } else if (n.attackCooldown <= 0) {
            n.attackCooldown = 0.9;
            GTA.Character.triggerMelee(n.rig);
            GTA.Audio.playPunch();
            if (!player.vehicle) player.takeDamage(8);
          }
        } else {
          if (dPlayer > 22) {
            targetSpeed = 5.4;
            animState = 'run';
          } else {
            // Tactical flanking strafe at combat range instead of standing still in a blob!
            if (n.tacticSlot !== 0 && dPlayer > 10 && dPlayer < 22) {
              n.yaw += n.strafeDir * 0.95;
              targetSpeed = 3.2;
              animState = 'walk';
            }
            if (n.attackCooldown <= 0 && dPlayer < 58) {
              n.yaw = Math.atan2(dx, dz);
              n.attackCooldown = n.role === 'military' ? 0.35 : (n.role === 'swat' ? 0.42 : 0.65);
              GTA.Character.triggerRecoil(n.rig);
              GTA.Audio.playGunshot(n.weapon);
              const len = Math.max(0.1, Math.hypot(dx, dz));
              GTA.Weapons.fireProjectile({
                x: n.x + (dx / len) * 0.6,
                y: n.y + 1.35,
                z: n.z + (dz / len) * 0.6,
                dx: dx / len + (Math.random() - 0.5) * 0.08,
                dy: ((player.y + 1.0) - (n.y + 1.35)) / len,
                dz: dz / len + (Math.random() - 0.5) * 0.08,
                speed: 110,
                dmg: n.role === 'military' ? 10 : (n.role === 'swat' ? 8 : 6),
                owner: 'cop'
              });
            }
          }
        }
      } else {
        // Sidewalk-friendly wander (gently steer back off asphalt if stepping onto street)
        n.wanderTimer -= dt;
        if (n.wanderTimer <= 0) {
          n.wanderTimer = 2 + Math.random() * 4;
          if (Math.random() < 0.25) n.state = 'idle';
          else {
            n.state = 'wander';
            n.yaw += (Math.random() - 0.5) * 1.8;
          }
        }
        if (n.state === 'wander') {
          targetSpeed = n.isJogger ? 4.2 : 1.9;
          animState = n.isJogger ? 'run' : 'walk';
        }
      }

      const startX=n.x, startZ=n.z;
      const nextX = n.x + Math.sin(n.yaw) * targetSpeed * dt;
      const nextZ = n.z + Math.cos(n.yaw) * targetSpeed * dt;

      // Pedestrians avoid casually wandering onto busy city lanes unless fleeing/fighting
      if (!inInt && n.state === 'wander' && GTA.World.isOnCityRoad(nextX, nextZ)) {
        n.yaw += Math.PI * 0.75;
      } else {
        n.x = nextX;
        n.z = nextZ;
      }

      if (inInt) {
        const col = GTA.Interiors.resolveCollision(n.x, n.z, 0.45);
        n.x = col.x;
        n.z = col.z;
        n.y = GTA.Interiors.getFloorY ? GTA.Interiors.getFloorY() : 0;
      } else {
        const col = GTA.World.resolveBuildingCollision(n.x, n.z, n.y, 0.45);
        if (col.hit) {
          n.x = col.x;
          n.z = col.z;
          n.yaw += Math.PI * 0.7;
        }
        n.y = GTA.World.getTerrainHeight(n.x, n.z);

        if(!replica){
          if(hitPedestrian(n,startX,startZ,frameDt,player,onCrime))animState='tumble';
          GTA.Vehicles.resolvePersonCollision(n,startX,startZ);
        }
      }

      n.rig.root.position.set(n.x, n.y, n.z);
      n.pose=animState;
      // Keep steering independent of the visual turn, including at curbs.
      n.visualYaw=M.lerpAngle(n.visualYaw ?? n.yaw,n.yaw,1-Math.exp(-12*dt));
      n.rig.root.rotation.y = n.visualYaw;

      if (useLod || !inView) {
        n.stepX=n.stepZ=0;
        // Keep transient animation timers from replaying when the camera turns.
        const r=n.rig;
        r.flashTimer=Math.max(0,r.flashTimer-dt);
        r.recoil=Math.max(0,r.recoil-9*dt);
        r.attackTimer=Math.max(0,r.attackTimer-dt);
        n.poseDebt=0;
        continue;
      }
      n.poseDebt=(n.poseDebt||0)+dt;
      n.stepX=(n.stepX || 0)+n.x-startX;
      n.stepZ=(n.stepZ || 0)+n.z-startZ;
      if (dPlayer>(lean?13:28) && n.poseDebt<0.032 && !n.rig.flashTimer) continue;
      GTA.Performance.counts.poses++;
      dt=n.poseDebt;
      n.poseDebt=0;
      const distance=Math.hypot(n.stepX,n.stepZ);
      GTA.Character.updateAnimation(n.rig, dt, {
        speed: Math.min(targetSpeed,distance/Math.max(dt,1e-6)),
        moveX: n.stepX/(distance || 1),
        moveZ: n.stepZ/(distance || 1),
        grounded: animState!=='tumble'||n.vy===0,
        state: animState,
        aiming: n.state === 'fight' && n.weapon !== 'fists',
        weapon: n.state === 'fight' ? n.weapon : 'fists'
      });
      n.stepX=n.stepZ=0;
    }
  }

  function hitPedestrian(n,startX,startZ,dt,player,onCrime) {
    const hit=GTA.Vehicles.findPersonImpact(n,startX,startZ,dt);
    if(!hit)return false;
    const v=hit.vehicle;
    damageNPC(n,hit.speed*3.5,v.x,v.z,v===player.vehicle,onCrime);
    GTA.Vehicles.applyPersonImpact(n,hit);
    return true;
  }

  function refreshModelStyle() {
    for (const n of peds) {
      if (n.rig && (n.vehicle || n.rig.realisticGroup)) GTA.Character.syncRealisticModel(n.rig);
    }
    for (const n of interiorPeds) {
      if (n.rig) GTA.Character.syncRealisticModel(n.rig);
    }
  }

  function primeAmbient(player) {
    const settings=GTA.HUD.getSettings();
    const ranges=getAmbientRanges(settings);
    if(!ranges.visiblePedSpawn||GTA.SharedWorld?.active||GTA.Coop?.joined)return;
    maintainAmbientPopulation(player.x,player.z,0,0,false,ranges,true);
  }

  return {
    init,
    primeAmbient,
    refreshModelStyle,
    spawnInteriorNPCs,
    clearInteriorNPCs,
    setExteriorVisible,
    findNearestTalkable,
    interactWithNPC,
    damageNPC,
    damageArea,
    checkBulletHit,
    checkPlayerMeleeHit,
    alertNearbyPanic,
    alertHorn,
    ejectDriver,
    dispersePolice,
    hasNearbyCop,
    isPlayerSpottedByPolice,
    update,
    getActiveList,
    clearExterior, packCrowd, readCrowd, exteriorCount:()=>peds.length,
    getTrafficVehicles: () => trafficCars.map(t => t.vehicle)
  };
})();
