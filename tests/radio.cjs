const assert=require('node:assert/strict');
global.window=global;
const sources=[];
global.Audio=class {
  constructor(){sources.push(this)}
  play(){return Promise.resolve()}
  pause(){this.paused=true}
  removeAttribute(){this.src=''}
  load(){}
};
require('../js/audio.js');
const radio=GTA.Audio;
const streams=new Set();
for(let i=0;i<24;i++){
  assert.match(radio.nextRadioStation(),/^181\.FM/);
  const el=sources.at(-1);
  assert(!el.loop);
  assert.match(el.src,/^https:\/\/listen\.181fm\.com\//);
  streams.add(el.src);
}
assert.equal(streams.size,24);
const last=sources.at(-1);
const stale=last.onerror;
radio.nextRadioStation(-1);
stale();
assert.match(radio.getStationName(),/^181\.FM/);
assert(last.paused&&!last.src);
sources.at(-1).onerror();
assert.match(sources.at(-1).src,/^assets\/audio\/music\//);
radio.setRadioOff();
assert.equal(radio.getStationName(),'RADIO OFF');
assert(sources.every(a=>a.paused&&!a.src));
console.log('24 live stations, station switching, offline fallback and cleanup passed');
