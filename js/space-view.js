// Ground equipment lives in the island scene. The flight camera uses a
// separate scene so the island renderer never has to stream alien terrain.
window.GTA=window.GTA||{};
GTA.SpaceView=(()=>{
  const T=THREE,pi=Math.PI,clamp=x=>Math.min(1,Math.max(0,x));
  function group(parent,x=0,y=0,z=0){
    const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
  }
  function mesh(parent,geo,color,x,y,z,glow=false){
    const m=new T.Mesh(geo,glow?new T.MeshBasicMaterial({color,toneMapped:false}):new T.MeshStandardMaterial({color,roughness:.63,metalness:.15,flatShading:true}));
    m.position.set(x,y,z);parent.add(m);return m;
  }
  const cyl=(p,x,y,z,r,b,h,c,g)=>mesh(p,new T.CylinderGeometry(r,b,h,18),c,x,y,z,g);
  const box=(p,x,y,z,w,h,d,c,g)=>mesh(p,new T.BoxGeometry(w,h,d),c,x,y,z,g);
  const ring=(p,x,y,z,r,c,w=.09)=>{const o=mesh(p,new T.TorusGeometry(r,w,6,60),c,x,y,z,true);o.rotation.x=pi/2;return o;};
  const gold=0xffb528,white=0xe2eced,blue=0x113052,dark=0x172130,orange=0xff652c,cyan=0x68edff;
  function rocket(p){
    const g=group(p);
    cyl(g,0,10,0,2.22,2.22,14,white);
    cyl(g,0,18,0,1.66,2.22,2,blue);
    cyl(g,0,20.5,0,.85,1.66,3,white);
    cyl(g,0,22.8,0,.03,.85,1.6,orange);
    cyl(g,0,4,0,2.3,2.3,2,dark);
    for(const h of [6,15.7])cyl(g,0,h,0,2.24,2.24,.7,orange);
    for(let i=0;i<4;i++){
      const side=group(g);side.rotation.y=i*pi/2;
      box(side,0,13,2.2,.34,4,.12,blue);
      box(side,0,18,2.02,.74,.55,.16,cyan,true);
      const leg=box(side,0,2.6,2.45,.38,5.3,.48,dark);leg.rotation.x=-.38;
      box(side,0,.18,3.4,1.2,.33,1,orange);
    }
    for(const x of [-2.57,2.57]){
      cyl(g,x,6.9,0,.68,.68,9,blue);
      cyl(g,x,12.3,0,.05,.68,1.8,orange);
      cyl(g,x,2,0,.38,.7,.92,dark);
    }
    cyl(g,0,2,0,.86,1.48,2,dark);
    const flame=group(g,0,1,0);
    cyl(flame,0,-4.5,0,1.45,.06,9,orange,true);
    cyl(flame,0,-2,0,1.49,.5,4,0xffec87,true);
    for(const x of [-2.57,2.57])cyl(flame,x,-2,0,.59,.02,5,cyan,true);
    flame.visible=false;
    return {g,flame};
  }
  function launchpad(p){
    cyl(p,0,.08,0,10,10,.16,dark);
    ring(p,0,.2,0,8,cyan,.17);
    ring(p,0,.2,0,4,white);
    for(let i=0;i<8;i++){
      const q=group(p);q.rotation.y=i*pi/4;
      box(q,0,.2,6,.28,.04,2,white,true);
      box(q,0,.5,10,.38,1,.38,orange,true);
    }
  }
  function port(p){
    launchpad(p);
    for(const z of [-2,2]){
      box(p,-8,12,z,.55,24,.55,orange);
      for(let i=0;i<7;i++)box(p,-8,2+3*i,0,.28,.28,4.8,white).rotation.x=i%2?.56:-.56;
    }
    box(p,-6,16,0,5.4,.64,2.9,dark);
    box(p,-8,24,0,1,.35,4.7,cyan,true);
    box(p,-8,26,0,.18,4,.18,orange);
    for(const x of [-16,16]){
      box(p,x,1.9,-16,8,3.8,5,white);
      box(p,x,2,-13.45,7,1,.2,blue);
      cyl(p,x,4.2,-22,2,2,8,white);
      cyl(p,x,8,-22,2,2,1,orange);
    }
  }
  // Equirectangular noise on a unit sphere, including swirling gas bands.
  function globe(p){
    const mat=new T.ShaderMaterial({
      uniforms:{base:{value:new T.Color()},light:{value:new T.Color()},kind:{value:0}},
      vertexShader:`varying vec3 v; varying vec3 n;
        void main(){v=normalize(position);n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 v;varying vec3 n;uniform vec3 base,light;uniform float kind;
        float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
        float noise(vec3 p){
          vec3 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          vec2 o=vec2(0,1);
          return mix(mix(mix(hash(a),hash(a+o.yxx),f.x),mix(hash(a+o.xyx),hash(a+o.yyx),f.x),f.y),
            mix(mix(hash(a+o.xxy),hash(a+o.yxy),f.x),mix(hash(a+o.xyy),hash(a+o.yyy),f.x),f.y),f.z);}
        void main(){
          vec3 q=normalize(v);float h=noise(q*4.)*.6+noise(q*12.)*.25+noise(q*45.)*.15;
          vec3 col=mix(base,light,smoothstep(.28,.71,h));
          if(kind==0.){col=mix(base,light,smoothstep(.51,.54,h));col=mix(col,vec3(1.),smoothstep(.63,.8,noise(q*11.+h*3.))*.82+smoothstep(.83,1.,abs(q.y)));}
          if(kind==4.||kind==3.)col=mix(base,light,.52+.28*sin(q.y*48.+h*6.)+.16*sin(q.y*130.+h*14.));
          vec3 N=normalize(n);float sun=dot(N,normalize(vec3(-.7,.45,.48)));
          col*=.07+max(0.,sun)*1.45;col+=vec3(.24,.6,1.)*pow(1.-max(N.z,0.),4.);
          gl_FragColor=vec4(col,1.);
          #include <encodings_fragment>
        }`
    });
    const m=new T.Mesh(new T.SphereGeometry(1,56,36),mat);p.add(m);
    return {m,set(w){mat.uniforms.kind.value=w.id;mat.uniforms.base.value.setHex(w.base);mat.uniforms.light.value.setHex(w.light);}};
  }
  function create(earth,{pad,worlds,terrain,vents,kits}){
    const base=group(earth,pad.x,pad.y,pad.z);port(base);
    const real=rocket(base);
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(52,1,.08,3000);
    const sunlight=new T.DirectionalLight(0xffe1b3,1.62);
    sunlight.position.set(-60,95,40);scene.add(sunlight,new T.HemisphereLight(0xd5edff,0xaa827d,.86));
    const rng=GTA.Math.createRNG(7126),stars=new T.BufferGeometry(),coords=[];
    for(let i=0;i<3200;i++){
      const a=rng()*2*pi,y=rng()*2-1,r=Math.sqrt(1-y*y);
      coords.push(800*r*Math.sin(a),800*y,800*r*Math.cos(a));
    }
    stars.setAttribute('position',new T.Float32BufferAttribute(coords,3));
    const field=new T.Points(stars,new T.PointsMaterial({color:0xe4faff,size:1.6,sizeAttenuation:false,fog:false}));
    scene.add(field);
    // The orbital belt and satellites share a slow drift around the flight path.
    const belt=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({color:0x807974,flatShading:true}),240);
    const stone=new T.Object3D();
    for(let i=0;i<belt.count;i++){
      const t=rng()*2*pi,r=82+38*rng(),size=.12+1.9*rng()**4;
      stone.position.set(r*Math.cos(t),rng()*9-5,r*Math.sin(t));
      stone.rotation.set(t,rng()*5,rng()*3);stone.scale.set(size,size*.7,size*1.4);
      stone.updateMatrix();belt.setMatrixAt(i,stone.matrix);
    }
    belt.rotation.z=.34;belt.position.y=-7;scene.add(belt);
    const satellites=Array.from({length:3},()=>{
      const g=group(scene);
      cyl(g,0,0,0,.48,.48,1.7,white);
      for(const x of [-1,1]){
        box(g,x*1.8,0,0,2.6,1.28,.09,0x193a77);
        box(g,x*1.8,0,.06,2.6,.06,.04,cyan,true);
      }
      return g;
    });
    const dust=new T.BufferGeometry(),grains=[];
    for(let i=0;i<1350;i++)grains.push(rng()*280-140,rng()*32,rng()*280-140);
    dust.setAttribute('position',new T.Float32BufferAttribute(grains,3));
    const wind=new T.Points(dust,new T.PointsMaterial({size:.09,transparent:true,opacity:.55,depthWrite:false}));
    scene.add(wind);
    const haze=mesh(scene,new T.SphereGeometry(580,36,24),white,0,0,0);
    haze.material=new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,uniforms:{horizon:{value:new T.Color()}},
      vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 v;uniform vec3 horizon;
        void main(){
          vec3 ray=normalize(v);
          float sun=max(0.,dot(ray,normalize(vec3(-.6,.42,-.74))));
          vec3 sky=mix(horizon,horizon*vec3(.13,.24,.45),smoothstep(-.04,.72,ray.y));
          gl_FragColor=vec4(sky+vec3(1.,.82,.59)*(.32*pow(sun,14.)+2.*pow(sun,650.)),1.);
          #include <encodings_fragment>
        }`
    });
    const planet=globe(scene),ship=rocket(scene),groundGroup=group(scene),terminal=group(groundGroup);
    port(terminal);
    // Lightweight airport silhouette for the launch camera.
    box(terminal,55,.04,0,24,.08,370,dark);
    for(let z=-165;z<180;z+=18)box(terminal,55,.11,z,.45,.04,9,white,true);
    cyl(terminal,31,11,-38,2.6,3,22,white);
    cyl(terminal,31,24,-38,6,4,4,blue);
    cyl(terminal,31,26,-38,6.1,6.1,.35,orange,true);
    for(let i=0;i<22;i++){
      const height=8+rng()*48;
      box(terminal,i*14-150,height*.5,-125-rng()*42,10,height,14,0x345477);
    }
    const remotePad=group(groundGroup);launchpad(remotePad);
    const geometry=new T.PlaneGeometry(800,800,200,200);geometry.rotateX(-pi/2);
    geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*3),3));
    // Tileable multi-scale grit with a matching bump map, generated once.
    const grit=new Uint8Array(256*256*4);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const i=4*(y*256+x);
      const v=121+74*rng()+5*Math.sin(x*pi/16+3*Math.sin(y*pi/32))+6*Math.sin((x+y)*pi/64);
      grit[i]=grit[i+1]=grit[i+2]=v;grit[i+3]=255;
    }
    const regolith=new T.DataTexture(grit,256,256);
    regolith.wrapS=regolith.wrapT=T.RepeatWrapping;
    regolith.repeat.set(54,54);regolith.generateMipmaps=true;
    regolith.minFilter=T.LinearMipmapLinearFilter;regolith.magFilter=T.LinearFilter;regolith.needsUpdate=true;
    const land=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,map:regolith,bumpMap:regolith,bumpScale:.09,roughness:.95}));
    groundGroup.add(land);
    const stones=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({flatShading:true}),420);
    groundGroup.add(stones);
    const station=group(groundGroup);
    cyl(station,0,-3,0,120,112,6,blue);
    for(const r of [25,55,85,115])ring(station,0,.03,0,r,cyan,.12);
    const clouds=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({color:0xffdfb4}),230);
    station.add(clouds);
    const tmp=new T.Object3D();
    for(let i=0;i<clouds.count;i++){
      const a=rng()*2*pi,r=150+rng()*140;
      tmp.position.set(r*Math.sin(a),rng()*60-48,r*Math.cos(a));
      tmp.scale.set(32+rng()*35,14+rng()*25,34);tmp.updateMatrix();
      clouds.setMatrixAt(i,tmp.matrix);
    }
    const jets=vents.map(v=>{
      const g=group(groundGroup,v.x,0,v.z);
      ring(g,0,.15,0,3,gold,.16);
      for(let i=0;i<3;i++)cyl(g,0,1+i,0,.03,.7,.8,gold,true);
      return g;
    });
    const relay=group(groundGroup,12,0,0);
    cyl(relay,0,3,0,.2,.65,6,blue);
    const lamp=mesh(relay,new T.OctahedronGeometry(1.25),gold,0,6,0,true);
    const beam=cyl(relay,0,80,0,.18,.18,156,cyan,true);
    const samples=Array.from({length:8},()=>{
      const g=group(groundGroup);
      mesh(g,new T.OctahedronGeometry(1.2),cyan,0,1.8,0,true).scale.y=1.45;
      ring(g,0,.18,0,2,cyan);return g;
    });
    const patrol=group(scene,8,4,1);
    cyl(patrol,0,0,0,5,3,1.5,dark);
    cyl(patrol,0,1,0,1.8,3,1,white);
    ring(patrol,0,.6,0,5,cyan,.14);
    for(const side of [-1,1])box(patrol,side*2,1.6,0,1.4,.6,1,side===1?0xff1133:0x167bff,true);
    function oval(p,x,y,z,w,h,d,color,lit=false){
      const o=mesh(p,new T.SphereGeometry(1,16,12),color,x,y,z,lit);
      o.scale.set(w,h,d);o.material.flatShading=false;return o;
    }
    const smoothTurn=(from,to,k)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*k;
    const swarm=Array.from({length:6},()=>{
      const root=group(scene),torso=group(root),jaw=group(torso,0,-.24,.86);
      const skin=oval(torso,0,0,0,.91,.76,1.13,orange);
      oval(jaw,0,-.12,.21,.56,.16,.54,dark);
      const limbs=[];
      for(const side of [-1,1]){
        oval(torso,side*.36,.19,.96,.21,.095,.105,0xff4323,true).rotation.z=.35*side;
        cyl(jaw,side*.35,.05,.51,.01,.09,.39,white);
        const horn=cyl(torso,side*.54,.69,-.24,.01,.19,1,blue);
        horn.rotation.x=-.62;horn.rotation.z=-side*.35;
        for(let j=-1;j<=1;j++){
          const hip=group(torso,side*.63,-.12,j*.62);
          oval(hip,side*.39,0,0,.56,.145,.17,dark);
          const knee=group(hip,side*.83,0,0);
          cyl(knee,0,-.56,0,.16,.025,1.24,blue);
          limbs.push({hip,knee,side,j});
        }
      }
      return {root,skin,torso,jaw,limbs,cycle:0};
    });
    const danger=group(scene);
    ring(danger,0,.3,0,8,0xff3526,.22);
    const meteor=mesh(danger,new T.IcosahedronGeometry(2,0),orange,0,0,0,true);
    function astronaut(){
      const root=group(scene),suit=group(root);
      const shadow=oval(root,0,.035,0,.64,.025,.44,0x080e1a,true);
      shadow.material.transparent=true;shadow.material.depthWrite=false;
      const chest=group(suit,0,.91,0),head=group(chest,0,.68,0);
      oval(chest,0,.22,0,.328,.412,.245,white);
      cyl(chest,0,.01,0,.29,.27,.105,dark).scale.z=.8;
      cyl(chest,0,.48,0,.226,.26,.105,blue);
      box(chest,0,.26,-.294,.394,.54,.21,blue);
      box(chest,0,.27,-.41,.32,.39,.07,white);
      for(let i=0;i<3;i++)box(chest,0,.21+i*.052,-.45,.22,.023,.02,i?dark:cyan,true);
      oval(head,0,.025,0,.284,.302,.288,white);
      oval(head,0,.025,.07,.276,.25,.266,dark);
      const visor=oval(head,0,.04,.11,.263,.21,.248,0xc87b27);
      visor.material.metalness=.45;visor.material.roughness=.18;
      oval(head,-.075,.138,.321,.09,.018,.012,0xffedc4,true);
      const legs=[];
      for(const x of [-1,1]){
        cyl(chest,x*.222,.24,-.26,.067,.067,.44,white);
        const leg=group(suit,x*.154,.88,0);
        oval(leg,0,-.19,0,.144,.27,.156,white);
        const shin=group(leg,0,-.39,0);
        oval(shin,0,0,.075,.127,.13,.107,blue);
        oval(shin,0,-.17,0,.122,.23,.14,white);
        cyl(shin,0,-.235,0,.122,.12,.064,orange);
        const foot=group(shin,0,-.386,0);
        oval(foot,0,0,.065,.137,.112,.207,dark);
        const arm=group(chest,x*.335,.372,0);
        oval(arm,0,-.129,0,.116,.215,.129,white);
        cyl(arm,0,-.096,0,.12,.12,.061,orange);
        const elbow=group(arm,0,-.302,0);
        oval(elbow,0,0,0,.096,.106,.106,blue);
        oval(elbow,0,-.149,0,.101,.18,.11,white);
        oval(elbow,0,-.326,0,.093,.123,.102,dark);
        legs.push({leg,shin,foot,arm,elbow,x});
      }
      const gun=group(legs[1].elbow,0,-.34,.04);
      box(gun,0,0,.16,.127,.173,.51,blue);
      const muzzle=box(gun,0,0,.416,.132,.142,.085,cyan,true);
      const ride=group(root),wheels=group(ride),fins=group(ride);
      const hull=box(ride,0,.51,0,1.65,.52,2.7,orange);
      box(ride,0,.55,-1.36,1.36,.17,.05,cyan,true);
      for(const x of [-1,1]){
        for(const z of [-.9,.9])cyl(wheels,x,.45,z,.45,.45,.42,dark).rotation.z=pi/2;
        box(fins,x,.42,0,.54,.3,3.6,white);
        box(fins,x,.42,-1.81,.46,.23,.06,cyan,true);
      }
      const cannon=box(ride,.57,1,1,.35,.36,2,blue);
      const beam=box(scene,0,0,0,.13,.13,1,cyan,true);
      return {root,suit,chest,head,gun,shadow,run:0,stride:0,legs,muzzle,ride,wheels,fins,hull,cannon,beam};
    }
    function encounter(s,dt){
      const kit=kits[s.body];
      swarm.forEach(({root,skin},i)=>{
        const m=s.mobs?.[i];
        root.visible=s.phase==='surface'&&m?.hp>0;
        if(!root.visible)return;
        const {torso,jaw,limbs}=swarm[i];
        const flying=s.body===3||s.body===4,blob=s.body===6;
        const k=m.freeze>0?0:1-Math.exp(-dt*16);
        const strike=Math.max(0,1-Math.abs((m.strike||0)-.98)*3.5);
        swarm[i].cycle+=m.freeze>0?0:dt*(flying?21:9);
        const cycle=swarm[i].cycle;
        const h=terrain(s.body,m.x,m.z)+(flying?2.15:blob?.57:1.13);
        root.position.lerp(new T.Vector3(m.x,h,m.z),Math.hypot(root.position.x-m.x,root.position.z-m.z)>6?1:k);
        root.rotation.y=smoothTurn(root.rotation.y,m.yaw||0,k);
        torso.position.y=Math.sin(cycle*2)*.084+(blob?.68*Math.abs(Math.sin(cycle)):0)-strike*.26;
        torso.position.z=strike*.74;
        torso.rotation.x=strike*.36;
        jaw.rotation.x=.1+strike*.82;
        skin.scale.y=blob?.61+.17*Math.sin(cycle*2):s.body===2?1.15:.76;
        skin.material.color.setHex(m.freeze>0?cyan:kit.color);
        for(const {hip,knee,side,j} of limbs){
          const beat=cycle+j*pi+(side<0?pi:0);
          hip.visible=!blob;
          hip.rotation.z=side*(flying?Math.sin(cycle)*.9:.28+.36*Math.max(0,Math.cos(beat)));
          hip.rotation.y=side*(j*.44+Math.sin(beat)*.48);
          knee.rotation.z=side*(flying?1.54:.16+.28*Math.sin(beat));
        }
      });
      const rock=s.meteor;
      danger.visible=s.phase==='surface'&&rock?.time>-.35;
      if(danger.visible){
        danger.position.set(rock.x,terrain(s.body,rock.x,rock.z),rock.z);
        meteor.position.y=Math.max(0,rock.time*18);
        meteor.scale.setScalar(1+Math.max(0,-rock.time)*8);
      }
    }
    const bodies=new Map(),mist=new T.FogExp2(0,0);
    const flash=group(scene);
    for(let i=0;i<24;i++){
      const m=mesh(flash,new T.IcosahedronGeometry(1,1),[0xff5114,0xffb23a,0xffee85][i%3],rng()-.5,rng(),rng()-.5,true);
      m.scale.setScalar(.2+rng()*.24);
    }

    let last=-1,time=0,clock=0,prevPhase='';
    const descent=new T.Vector3();
    function surface(w){
      if(last===w.id)return;
      last=w.id;
      land.visible=w.id!==4;
      station.visible=w.id===4;
      jets.forEach(g=>{
        g.visible=!!w.id;
        g.position.y=terrain(w.id,g.position.x,g.position.z);
      });
      terminal.visible=!w.id;remotePad.visible=relay.visible=!!w.id;
      const random=GTA.Math.createRNG(777+w.id);
      const {position,color}=geometry.attributes,c=new T.Color(),b=new T.Color(w.light);
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),z=position.getZ(i),h=terrain(w.id,x,z);
        position.setY(i,h);
        c.setHex(w.id?w.base:0x344559).lerp(b,clamp(.18+.25*random()+h*.058+.09*Math.sin((x+z)*.16)));
        color.setXYZ(i,c.r,c.g,c.b);
      }
      position.needsUpdate=color.needsUpdate=true;geometry.computeVertexNormals();
      let n=0;
      for(let i=0;i<420;i++){
        const a=random()*pi*2,r=18+random()*148;
        const x=r*Math.sin(a),z=r*Math.cos(a);
        if(!w.id||w.id===4)continue;
        const size=.5+random()**3*(r<84?2:13);
        const o=new T.Object3D();
        o.position.set(x,terrain(w.id,x,z)-size*.23,z);
        o.scale.set(size*(.62+random()),size*(w.id===5?2.7:.38+random()*.77),size);
        o.rotation.x=random()*.65;
        o.rotation.y=a;o.updateMatrix();
        stones.setMatrixAt(n,o.matrix);
        stones.setColorAt(n++,c.setHex(w.base).lerp(b,random()*.52).multiplyScalar(.24+.56*random()));
      }
      stones.count=n;stones.visible=n>0;
      if(n)stones.instanceMatrix.needsUpdate=stones.instanceColor.needsUpdate=true;
    }
    function ground(s){
      const phase=s.phase,q=s.ship;
      real.g.visible=!s.body&&['pad','launch','descent','home','crash'].includes(phase);
      real.flame.visible=phase==='launch'&&s.t>2||phase==='descent'&&q.burn;
      const lift=phase==='launch'?Math.max(0,s.t-2)**2*5:0;
      real.g.position.set(phase==='descent'?q.x:0,phase==='descent'?q.y:lift,phase==='descent'?q.z:0);
      if(phase==='crash')real.g.visible=false;
    }
    const look=(x,y,z,tx,ty,tz)=>{cam.position.set(x,y,z);cam.lookAt(tx,ty,tz);};
    function render(renderer,s,me,yaw,dt,pitch=.28){
      time+=dt;
      const {phase,body,ship:q}=s,w=worlds[body],site=s.sites[body];
      const cut=prevPhase!==phase;
      prevPhase=phase;
      // Run the guest's cinematic camera smoothly between host snapshots.
      clock=cut||Math.abs(s.t-clock)>.24?s.t:clock+dt+(s.t-clock-dt)*Math.min(1,dt*5);
      const t=GTA.Coop.joined?clock:s.t;
      clouds.rotation.y=time*.017;
      jets.forEach(g=>g.scale.y=1+.19*Math.sin(time*4));
      const launch=phase==='launch',travel=phase==='transfer',orbit=phase==='orbit'||phase==='inspection';
      patrol.visible=phase==='inspection';
      patrol.rotation.y=time*2;
      encounter(s,dt);
      const space=orbit||travel||launch&&t>6;
      const impact=phase==='crash';
      cam.aspect=renderer.domElement.width/renderer.domElement.height;
      cam.fov=travel?68:phase==='descent'?54+Math.min(20,q.y*.29):52;cam.updateProjectionMatrix();
      if(!scene.background)scene.background=new T.Color();
      scene.background.setHex(space?0x020518:w.sky);
      scene.fog=space?null:mist;
      mist.color.copy(scene.background);mist.density=body===3?.013:.005;
      belt.visible=space;belt.rotation.y=time*.032;
      satellites.forEach((g,i)=>{
        g.visible=space||body===1||body===5;
        const angle=time*.064+i*2.1;
        g.position.set(Math.sin(angle)*64,(space?9:35)+i*5,-Math.cos(angle)*52);
        g.rotation.set(.3,angle,time*.2+i);
      });
      wind.visible=!space&&body>1;wind.material.color.setHex(w.light);
      wind.rotation.y=time*(body===5?.016:.065);
      wind.position.y=Math.sin(time*.7)*1.6;
      haze.visible=!space&&![1,5,6].includes(body);
      haze.material.uniforms.horizon.value.setHex(w.sky);
      field.visible=space||[1,5,6].includes(body);
      groundGroup.visible=!space;
      ship.g.visible=!impact;
      ship.g.rotation.set(0,0,0);
      ship.g.scale.setScalar(1);
      ship.g.position.set(0,0,0);
      ship.flame.visible=launch&&t>2||travel||phase==='descent'&&q.burn;
      ship.flame.scale.y=.96+.14*Math.sin(time*37);
      planet.m.visible=space||!!body;
      planet.m.rotation.y=time*.047;
      flash.visible=impact;
      const present=bodies.size?new Set(s.crew.map(a=>a.id)):null;
      for(const [id,rig] of bodies){
        rig.root.visible=rig.beam.visible=false;
        if(!present.has(id)){
          scene.remove(rig.root,rig.beam);
          for(const g of [rig.root,rig.beam])g.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
          bodies.delete(id);
        }
      }
      if(space){
        planet.set(worlds[orbit||travel?s.dest:body]);
        const zoom=travel?clamp(t/4):0;
        planet.m.position.set(14*(1-zoom),-5,-65);
        planet.m.scale.setScalar(launch?52:30+zoom**3*33);
        ship.g.rotation.z=launch?-.74:-1.32;
        ship.g.rotation.x=travel?-1:0;
        ship.g.position.set(-18,-6,4-zoom*16);
        look(-8,4,32,0,0,-13);
      }else{
        surface(w);
        planet.set(worlds[body===1?0:body===5?4:1]);
        planet.m.position.set(64,70,-178);planet.m.scale.setScalar(36);
        const lift=launch?Math.max(0,t-2)**2*5:0;
        ship.g.position.y=lift;
        samples.forEach((g,i)=>{
          g.visible=!!site&&!(site.used&(1<<i));
          if(g.visible){
            const n=site.nodes[i];g.position.set(n.x,terrain(body,n.x,n.z),n.z);g.rotation.y=time;
          }
        });
        beam.visible=!!site?.online;lamp.material.color.setHex(beam.visible?cyan:gold);lamp.rotation.y=time;
        if(phase==='descent'){
          if(cut||!GTA.Coop.joined)descent.copy(q);
          else descent.lerp(q,1-Math.exp(-dt*14));
          ship.g.position.copy(descent);
          ship.g.rotation.z=-q.vx*.018;
          const {x,y,z}=descent;
          look(x+12,y+50,z+36+y*.48,x*.5,y*.51+8,z*.5);
        }else if(impact){
          flash.position.set(q.x,q.y,q.z);flash.scale.setScalar(1+Math.min(1,t*2)*15);
          flash.visible=t<1.8;
          flash.position.y+=t*4;
          look(q.x+20,q.y+13,q.z+26,q.x,q.y+4,q.z);

        }else if(launch&&t>2&&t<4.6){
          look(8,2+t*1.6,15,0,lift+7,0);
        }else{
          const a=.42+(launch?t*.34:time*.12);
          look(37*Math.sin(a),lift*.78+13,37*Math.cos(a),0,lift+10,0);
        }
        if(phase==='surface')for(const a of s.crew){
          if(!a.out)continue;
          let rig=bodies.get(a.id);
          if(!rig){
            rig=astronaut();
            rig.root.position.set(a.x,terrain(body,a.x,a.z)+a.y,a.z);
            scene.add(rig.root);bodies.set(a.id,rig);
            if(a!==me)ring(rig.root,0,.05,0,.65,gold,.025);
          }
          const p=rig.root.position;
          const y=terrain(body,a.x,a.z)+a.y;
          const k=cut||Math.hypot(p.x-a.x,p.z-a.z)>7?1:1-Math.exp(-dt*16);
          p.x+=(a.x-p.x)*k;p.y+=(y-p.y)*k;p.z+=(a.z-p.z)*k;
          rig.root.visible=true;
          const turn=1-Math.exp(-dt*18);
          rig.root.rotation.y=smoothTurn(rig.root.rotation.y,a.yaw,turn);
          if(a===me){
            const dist=(a.ride?7:5)*Math.cos(pitch);
            const x=p.x+Math.sin(yaw)*dist,z=p.z+Math.cos(yaw)*dist;
            look(x,Math.max(terrain(body,x,z)+.6,p.y+1.23+(a.ride?7:5)*Math.sin(pitch)),z,p.x,p.y+1.23,p.z);
          }
          const {chest,head}=rig;
          const air=a.y>.06;
          rig.shadow.position.y=.11-a.y;
          const slopeX=(terrain(body,a.x+1,a.z)-terrain(body,a.x-1,a.z))*.5;
          const slopeZ=(terrain(body,a.x,a.z+1)-terrain(body,a.x,a.z-1))*.5;
          rig.shadow.rotation.z=Math.atan(slopeX*Math.cos(a.yaw)-slopeZ*Math.sin(a.yaw));
          rig.shadow.rotation.x=-Math.atan(slopeZ*Math.cos(a.yaw)+slopeX*Math.sin(a.yaw));
          rig.shadow.material.opacity=.47/(1+a.y);
          rig.run+=(clamp(a.speed/7)-rig.run)*turn;
          rig.stride+=dt*Math.min(18,a.speed*2.2);
          const walk=rig.run,swing=Math.sin(rig.stride),lift=Math.abs(swing);
          rig.ride.visible=a.ride;
          rig.suit.position.y=a.ride?.49:air?0:walk*(lift*.082-.04);
          rig.wheels.visible=[1,2,6].includes(body);
          rig.fins.visible=!rig.wheels.visible;
          rig.cannon.visible=body===2;
          rig.hull.material.color.setHex(kits[body].color);
          rig.muzzle.material.color.setHex(kits[body].color);
          chest.rotation.x=.034*Math.sin(time*2)+walk*.21;
          chest.rotation.y=swing*walk*.21;
          head.rotation.y=-chest.rotation.y+.15*Math.sin(time*1.65)*(1-walk);
          head.rotation.x=-chest.rotation.x+.075*Math.sin(time*2.1);
          if(a.beam)chest.rotation.y=Math.atan2(a.beam.x-p.x,a.beam.z-p.z)-a.yaw;
          for(const {leg,shin,foot,arm,elbow,x} of rig.legs){
            const phase=rig.stride+(x<0?pi:0);
            const bend=walk*Math.max(0,Math.cos(phase));
            const aim=a.beam&&x>0;
            leg.rotation.x+=((a.ride?-1.38:air?-.56+x*.42:-walk*(Math.sin(phase)*.78+.24))-leg.rotation.x)*turn;
            shin.rotation.x+=((a.ride?1.25:air?.98:.08+bend*1.22)-shin.rotation.x)*turn;
            foot.rotation.x=-.72*(leg.rotation.x+shin.rotation.x);
            arm.rotation.x+=((aim?-1.38:a.ride?-.85:x*swing*walk*.64-.08)-arm.rotation.x)*turn;
            arm.rotation.z=x*(air?.9:.13);
            elbow.rotation.x=aim?-.36:-.32-walk*.72;
            if(x>0)rig.gun.rotation.x=-arm.rotation.x-elbow.rotation.x;
          }
          if(a.beam){
            const b=a.beam,line=rig.beam;
            line.visible=true;line.material.color.setHex(kits[body].color);
            const end=new T.Vector3(b.x,terrain(body,b.x,b.z)+1,b.z);
            rig.muzzle.getWorldPosition(line.position);
            line.scale.z=line.position.distanceTo(end);
            line.lookAt(end);line.position.lerp(end,.5);
          }
        }
      }
      haze.position.copy(cam.position);
      const old=renderer.toneMapping,exposure=renderer.toneMappingExposure;
      renderer.toneMappingExposure=.78;
      renderer.toneMapping=T.ACESFilmicToneMapping;
      try{renderer.render(scene,cam);}finally{renderer.toneMapping=old;renderer.toneMappingExposure=exposure;}
    }
    return {ground,render};
  }
  return {create};
})();
