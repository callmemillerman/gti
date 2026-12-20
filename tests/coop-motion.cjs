// Deterministic 60 Hz playback of a 20 Hz stream over a congested ordered link.
const assert=require('node:assert/strict');
global.window=global;
require('../js/math.js');
require('../js/shared-world.js');
const pose=x=>({x,y:0,z:0,yaw:0});
const stream=new GTA.MotionBuffer();
let next=0, arrival=0, old=0, x=0, last=0, error=0, baseline=0, count=0;
const jitter=[0,20,120,0,30,0,85,10,0,50];
for(let frame=0;frame<600;frame++){
  const now=frame*1000/60;
  while(true){
    arrival=Math.max(arrival,180+next*50+jitter[next%jitter.length]);
    if(arrival>now) break;
    stream.push(90000+next*50,pose(next),arrival);
    next++;
  }
  if(!next)continue;
  x+=(stream.sample(false,now).x-x)*(1-Math.exp(-40/60));
  const delta=(next-1-old)*(1-Math.exp(-30/60));
  old+=delta;
  if(frame>90){
    error+=(x-last-1/3)**2;
    baseline+=(delta-1/3)**2;
    assert(Math.abs(x-(now-180)*.02)<5);
    count++;
  }
  last=x;
}
console.log('RMS movement error per frame, before and after:',Math.sqrt(baseline/count),Math.sqrt(error/count));
assert(error<baseline*.15);
assert.equal(stream.sample(false,12000).x,next+1);
assert.equal(stream.sample(false,15000).x,next+1);
stream.push(110000,pose(1000),15010);
assert.equal(stream.sample(false,15010).x,1000);
const turn=new GTA.MotionBuffer();
turn.push(0,{...pose(0),yaw:3.1},100);
turn.push(50,{...pose(1),yaw:-3.1},150);
turn.push(25,pose(-5),160);
assert.equal(turn.sample(false,185).yaw,Math.PI);
assert.equal(turn.sample(false,185).x,.5);
const driver=new GTA.MotionBuffer();
driver.push(0,pose(0),100);
driver.push(50,pose(1),150);
assert.equal(driver.sample(true,150).x,1);
