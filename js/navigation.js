// Route planning uses the same street centerlines as the map and the world.
window.GTA = window.GTA || {};

GTA.Navigation = (() => {
  const M = GTA.Math;
  let roadGraph;

  function project(point,a,b) {
    const dx=b.x-a.x,dz=b.z-a.z;
    const lengthSquared=dx*dx+dz*dz;
    const t=lengthSquared ? M.clamp(((point.x-a.x)*dx+(point.z-a.z)*dz)/lengthSquared,0,1) : 0;
    return {x:a.x+dx*t,z:a.z+dz*t,y:M.lerp(a.y??0,b.y??0,t),t};
  }

  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const cross=(ax,az,bx,bz)=>ax*bz-az*bx;

  function buildGraph(world) {
    const segments=[], cityStreets=[], endpoints=[];
    const ground=world.CITY_GROUND_Y;
    const size=world.BLOCK_SIZE;
    const radius=Math.ceil(world.ISLAND_HALF/size);
    let roadId=0;
    function road(points,kind,halfWidth,joinEnds=false) {
      const id=roadId++;
      let first,last;
      for(let i=1;i<points.length;i++){
        const [a,b]=[points[i-1],points[i]];
        if(distance(a,b)<.01)continue;
        const segment={id:segments.length,roadId:id,a,b,kind,halfWidth,cuts:[0,1]};
        segments.push(segment);
        first??=segment;
        last=segment;
      }
      if(joinEnds&&first)endpoints.push({segment:first,point:first.a},{segment:last,point:last.b});
    }
    for(let ix=-radius;ix<=0;ix++){
      for(let iz=-radius;iz<=radius;iz++){
        const topo=world.getMapStreetCell(ix,iz);
        if(!topo)continue;
        const a={x:ix*size,z:iz*size,y:ground};
        for(const [axis,mode] of [['z',topo.westMode],['x',topo.northMode]]){
          if(mode==='none')continue;
          const b={...a,[axis]:a[axis]+(mode==='dead_end'?88:size)};
          road([a,b],'street',world.ROAD_WIDTH*.5);
          cityStreets.push({a,b,deadEnd:mode==='dead_end'});
        }
      }
    }
    for(const curve of world.CURVED_ROADS)road(curve.pts,curve.isElevated?'ramp':curve.kind,curve.halfW,true);
    for(const freeway of world.ELEVATED_HIGHWAYS){
      const point=(along,y)=>freeway.axis==='ns'?{x:freeway.coord,z:along,y}:{x:along,z:freeway.coord,y};
      road([
        point(freeway.min,freeway.flatMin===freeway.min?freeway.deckY:ground+.08),
        point(freeway.flatMin,freeway.deckY),point(freeway.flatMax,freeway.deckY),
        point(freeway.max,freeway.flatMax===freeway.max?freeway.deckY:ground+.08)
      ],freeway.isRamp?'ramp':'freeway',freeway.halfW,true);
    }

    // Only connect roads that meet at the same elevation.
    const cells=new Map(), pairs=new Set();
    const getCell=(x,z)=>cells.get(x+','+z);
    for(const s of segments){
      const {a,b}=s;
      for(let x=Math.floor(Math.min(a.x,b.x)/size);x<=Math.floor(Math.max(a.x,b.x)/size);x++){
        for(let z=Math.floor(Math.min(a.z,b.z)/size);z<=Math.floor(Math.max(a.z,b.z)/size);z++){
          const key=x+','+z;
          if(!cells.has(key))cells.set(key,[]);
          cells.get(key).push(s);
        }
      }
    }
    for(const cell of cells.values()){
      for(let i=0;i<cell.length;i++){
        const a=cell[i];
        for(let j=i+1;j<cell.length;j++){
          const b=cell[j], key=a.id*segments.length+b.id;
          if(pairs.has(key))continue;
          pairs.add(key);
          const ax=a.b.x-a.a.x,az=a.b.z-a.a.z,bx=b.b.x-b.a.x,bz=b.b.z-b.a.z;
          const denominator=cross(ax,az,bx,bz);
          if(Math.abs(denominator)<1e-6)continue;
          const x=b.a.x-a.a.x,z=b.a.z-a.a.z;
          const t=cross(x,z,bx,bz)/denominator,u=cross(x,z,ax,az)/denominator;
          if(t<0||t>1||u<0||u>1)continue;
          const y1=M.lerp(a.a.y,a.b.y,t),y2=M.lerp(b.a.y,b.b.y,u);
          if(Math.abs(y1-y2)>2.6)continue;
          a.cuts.push(t);b.cuts.push(u);
        }
      }
    }
    // An off-ramp or curve can end beside a through lane without crossing its centerline.
    const links=[];
    for(const {segment,point} of endpoints){
      const ix=Math.floor(point.x/size),iz=Math.floor(point.z/size);
      let best,bestDistance=Infinity;
      for(let dx=-1;dx<=1;dx++){
        for(let dz=-1;dz<=1;dz++){
          for(const other of getCell(ix+dx,iz+dz)||[]){
            if(other.roadId===segment.roadId)continue;
            const hit=project(point,other.a,other.b);
            const gap=distance(point,hit);
            if(Math.abs(hit.y-point.y)>2.6||gap>Math.min(21,segment.halfWidth+other.halfWidth+5)||gap>=bestDistance)continue;
            best={other,hit};
            bestDistance=gap;
          }
        }
      }
      if(best){
        best.other.cuts.push(best.hit.t);
        if(bestDistance>.01)links.push([point,best.hit]);
      }
    }

    const nodesByPosition=new Map(),edges=[];
    function node(p){
      const key=Math.round(p.x*100)+','+Math.round(p.z*100);
      if(!nodesByPosition.has(key))nodesByPosition.set(key,[]);
      const stack=nodesByPosition.get(key);
      const existing=stack.find(n=>Math.abs(n.y-p.y)<=2.6);
      if(existing)return existing;
      const n={x:p.x,y:p.y,z:p.z,neighbors:[]};
      stack.push(n);
      return n;
    }
    function connect(a,b,kind){
      if(a===b)return;
      const length=distance(a,b);
      const cost=length*(kind==='dirt_trail'?1.35:1);
      a.neighbors.push({node:b,cost});
      b.neighbors.push({node:a,cost});
      edges.push({a,b,length,cost});
    }
    for(const s of segments){
      let prior=null;
      for(const t of s.cuts.sort((a,b)=>a-b)){
        const point=node({
          x:M.lerp(s.a.x,s.b.x,t),z:M.lerp(s.a.z,s.b.z,t),y:M.lerp(s.a.y,s.b.y,t)
        });
        if(prior)connect(prior,point,s.kind);
        prior=point;
      }
    }
    for(const [a,b] of links)connect(node(a),node(b),'ramp');
    let component=0;
    for(const {a} of edges){
      if(a.component!==undefined)continue;
      const queue=[a];
      a.component=component++;
      for(let i=0;i<queue.length;i++){
        for(const edge of queue[i].neighbors){
          if(edge.node.component!==undefined)continue;
          edge.node.component=a.component;
          queue.push(edge.node);
        }
      }
    }
    return {edges,cityStreets};
  }

  function graph(){
    return roadGraph??=buildGraph(GTA.World);
  }

  function nearestRoads(point,edges){
    const routes=new Map();
    let closest=null;
    for(const edge of edges){
      const hit=project(point,edge.a,edge.b);
      const gap=distance(point,hit);
      const height=Number.isFinite(point.y)?Math.min(40,Math.abs(point.y-hit.y)):0;
      const score=gap+height*2;
      const component=edge.a.component;
      if(gap>1100)continue;
      const candidate={...hit,edge,score,gap,height};
      if(score<(routes.get(component)?.score??Infinity))routes.set(component,candidate);
      if(!closest||score<closest.score)closest=candidate;
    }
    if(closest&&Number.isFinite(point.y)&&closest.gap<18&&closest.height<3){
      for(const [component,candidate] of routes){
        if(candidate.gap<25&&candidate.height>4)routes.delete(component);
      }
    }
    return routes;
  }

  function route(from,to){
    const {edges}=graph();
    const starts=nearestRoads(from,edges),ends=nearestRoads(to,edges);
    let start,end,bestAccess=Infinity;
    for(const [component,a] of starts){
      const b=ends.get(component);
      if(b&&a.score+b.score<bestAccess){
        start=a;end=b;bestAccess=a.score+b.score;
      }
    }
    if(!start)return [];
    if(start.edge===end.edge)return distance(start,end)>.01?[start,end]:[start];
    const pending=new Set(),scores=new Map(),parents=new Map();
    for(const n of [start.edge.a,start.edge.b]){
      pending.add(n);
      scores.set(n,distance(start,n)/start.edge.length*start.edge.cost);
    }
    let closestEnd=null,bestEnd=Infinity;
    while(pending.size){
      let current,best=Infinity;
      for(const n of pending){
        const estimate=scores.get(n)+distance(n,end);
        if(estimate<best){current=n;best=estimate;}
      }
      if(best>=bestEnd)break;
      pending.delete(current);
      const score=scores.get(current);
      if(current===end.edge.a||current===end.edge.b){
        const finalCost=score+distance(current,end)/end.edge.length*end.edge.cost;
        if(finalCost<bestEnd){closestEnd=current;bestEnd=finalCost;}
      }
      for(const step of current.neighbors){
        const next=score+step.cost;
        if(next>=(scores.get(step.node)??Infinity))continue;
        scores.set(step.node,next);
        parents.set(step.node,current);
        pending.add(step.node);
      }
    }
    if(!closestEnd)return [];
    const path=[end];
    for(let n=closestEnd;n;n=parents.get(n))path.push(n);
    path.push(start);
    const clean=[];
    for(const p of path.reverse()){
      if(!clean.length||distance(p,clean[clean.length-1])>.01)clean.push({x:p.x,y:p.y,z:p.z});
    }
    return clean;
  }

  return {route,project,getCityStreets:()=>graph().cityStreets};
})();
