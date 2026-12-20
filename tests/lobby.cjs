// Exercise lobby setup without a public PeerJS service.
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const vm=require('node:vm'),fs=require('node:fs');
const peers=[];
class Peer extends EventEmitter {
  constructor(id,options) {
    super();
    this.id=id;this.options=options;
    peers.push(this);
    queueMicrotask(()=>this.emit('open',id));
  }
  destroy(){ this.destroyed=true; this.link?.emit('close'); }
  reconnect(){ this.disconnected=false;this.emit('open',this.id); }
  connect(id){
    const link=this.link=new EventEmitter();
    link.peer=id;
    link.send=()=>{
      if (++link.sent===2) link.emit('data',{type:'welcome',code:'ABC234',players:[]});
    };
    link.sent=0;
    if (peers.length>2) queueMicrotask(()=>link.emit('open'));
    return link;
  }
}
const timers=new Map();
let token=0;
const setTimer=(fn,ms)=>{timers.set(++token,{fn,ms});return token};
const clearTimer=id=>timers.delete(id);
async function run(ms){
  const entry=[...timers].find(([,t])=>t.ms===ms);
  assert(entry,'missing timer '+ms);
  timers.delete(entry[0]);entry[1].fn();
  await new Promise(resolve=>setImmediate(resolve));
}
const env=vm.createContext({Peer,performance,addEventListener(){},
  setTimeout:setTimer,clearTimeout:clearTimer,setInterval:setTimer,clearInterval:clearTimer,
  location:{protocol:'https:'},AbortController,
  fetch:async()=>Response.json({iceServers:[{urls:['turns:example.org:443'],username:'temp',credential:'temp'}]}),
  GTA:{SharedWorld:{reset(){},release(){}}}});
env.window=env;
function lobby(){
  vm.runInContext(fs.readFileSync(require.resolve('../js/coop.js'),'utf8'),env);
  return env.GTA.Coop;
}
(async()=>{
  const host=lobby(),guest=lobby();
  const {code}=await host.hostLobby();
  const p=peers[0];
  assert.equal(p.options.config.iceServers.length,2);
  p.disconnected=true;p.emit('disconnected');
  await run(500);
  assert.equal(host.getStatus().code,code);
  assert.equal(host.getStatus().error,'');
  await assert.rejects(guest.joinLobby('abc'));
  const joining=guest.joinLobby('abc-234');
  await new Promise(resolve=>setImmediate(resolve));
  await run(18000);
  assert(peers[1].destroyed);
  await run(900);
  await run(1500);
  assert.equal((await joining).code,'ABC234');
  peers[1].link.emit('close');
  assert(guest.joined);
  guest.leaveLobby();host.leaveLobby();
  assert.equal(timers.size,0);
  const handler=(await import('../netlify/functions/coop-ice.mjs')).default;
  const req=new Request('https://game.example/api/coop-ice',{method:'POST',headers:{origin:'https://game.example'}});
  delete process.env.TURN_KEY_ID;
  assert.equal((await handler(req)).status,204);
  process.env.TURN_KEY_ID='test';
  process.env.TURN_KEY_API_TOKEN='secret';
  global.fetch=async(url,init)=>{
    assert.equal(init.headers.Authorization,'Bearer secret');
    return Response.json({iceServers:[{urls:'turns:example.org:443'}],key:'secret'});
  };
  const result=await handler(req);
  assert.equal(result.status,200);
  assert(!(await result.text()).includes('secret'));
  console.log('Lobby recovery, retry, handshake and relay configuration passed');
})().catch(e=>{console.error(e);process.exitCode=1});
