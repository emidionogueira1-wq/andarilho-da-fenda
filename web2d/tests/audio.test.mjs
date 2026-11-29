/** Contract tests with Web Audio doubles; these do not replace a real listening test.
 * Run: node --test web2d/tests/audio.test.mjs
 */
import test, {beforeEach, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {RiftAudio, audioBufferToWav} from '../audio.mjs';

class Param {
  constructor(value=0){this.value=value;this.calls=[];}
  _set(method,value,time){this.value=value;this.calls.push({method,value,time});return this;}
  cancelScheduledValues(time){this.calls.push({method:'cancel',time});return this;}
  setValueAtTime(value,time){return this._set('set',value,time);}
  setTargetAtTime(value,time){return this._set('target',value,time);}
  linearRampToValueAtTime(value,time){return this._set('linear',value,time);}
  exponentialRampToValueAtTime(value,time){assert.ok(value>0);return this._set('exponential',value,time);}
}
class NodeDouble {
  constructor(kind){
    this.kind=kind;this.connections=[];this.disconnected=false;
    for(const name of ['gain','frequency','Q','pan','detune','threshold','knee','ratio','attack','release'])this[name]=new Param();
  }
  connect(node){this.connections.push(node);return node;}
  disconnect(){this.disconnected=true;this.connections=[];}
  setPeriodicWave(wave){this.periodicWave=wave;}
  start(at){this.started=at;}
  stop(at=0){this.stopped=at;}
  finish(){this.onended?.();}
}
class BufferDouble {
  constructor(channels,length,sampleRate){
    this.numberOfChannels=channels;this.length=length;this.sampleRate=sampleRate;
    this.channels=Array.from({length:channels},()=>new Float32Array(length));
  }
  getChannelData(channel){return this.channels[channel];}
}
class ContextDouble extends EventTarget {
  static instances=[];
  constructor(){
    super();ContextDouble.instances.push(this);this.state='suspended';this.currentTime=0;
    this.sampleRate=8000;this.destination=new NodeDouble('destination');this.nodes=[];this.outputAmplitude=0;
  }
  _node(kind){const node=new NodeDouble(kind);this.nodes.push(node);return node;}
  createGain(){return this._node('gain');}
  createBiquadFilter(){return this._node('filter');}
  createDynamicsCompressor(){return this._node('compressor');}
  createConvolver(){return this._node('convolver');}
  createOscillator(){return this._node('oscillator');}
  createBufferSource(){return this._node('buffer-source');}
  createStereoPanner(){return this._node('panner');}
  createPeriodicWave(real,imag){return {real,imag};}
  createBuffer(channels,length,sampleRate){return new BufferDouble(channels,length,sampleRate);}
  createAnalyser(){
    const node=this._node('analyser');node.fftSize=1024;
    node.getFloatTimeDomainData=data=>data.fill(this.outputAmplitude);
    return node;
  }
  createMediaStreamDestination(){
    const node=this._node('stream');const track={stopped:false,stop(){this.stopped=true;}};
    node.stream={getTracks:()=>[track]};return node;
  }
  async resume(){this.state='running';this.dispatchEvent(new Event('statechange'));}
  async suspend(){this.state='suspended';this.dispatchEvent(new Event('statechange'));}
  async close(){this.state='closed';this.dispatchEvent(new Event('statechange'));}
}
class ElementDouble extends EventTarget {
  constructor(){super();this.value='';this.max='0.25';this.textContent='';this.dataset={};this.attributes={};}
  setAttribute(key,value){this.attributes[key]=value;}
}

const globalNames=['AudioContext','window','document','localStorage','CustomEvent'];
const previous=new Map(globalNames.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
let instances, elements, stored;
const makeAudio=(options={})=>{
  const audio=new RiftAudio({autoUnlock:false,autoUI:false,persist:false,...options});
  instances.push(audio);return audio;
};
beforeEach(()=>{
  instances=[];elements=new Map();stored=new Map();ContextDouble.instances=[];
  Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:ContextDouble});
  Object.defineProperty(globalThis,'window',{configurable:true,value:new EventTarget()});
  const doc=new EventTarget();doc.hidden=false;doc.getElementById=id=>elements.get(id)||null;
  Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>stored.get(key)||null,setItem:(key,value)=>stored.set(key,value)}});
  if(typeof globalThis.CustomEvent!=='function')Object.defineProperty(globalThis,'CustomEvent',{configurable:true,value:class extends Event{constructor(type,{detail}={}){super(type);this.detail=detail;}}});
});
afterEach(()=>{
  instances.forEach(audio=>audio.destroy());
  for(const name of globalNames){const descriptor=previous.get(name);if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
});

test('no context is created before activation; unlocking starts only the music bus',async()=>{
  const audio=makeAudio();
  assert.equal(audio.ctx,null);assert.equal(audio.state,'locked');assert.equal(audio.play('attack'),false);
  assert.equal(ContextDouble.instances.length,0);
  assert.equal(await audio.unlock(),true);assert.equal(audio.state,'running');
  assert.ok(audio._sources.size>0);
  assert.ok([...audio._sources].every(source=>source._riftGroup==='music'));
  await audio.unlock();assert.equal(ContextDouble.instances.length,1);
});

test('music and SFX have separate gains, and the analyser follows the master',async()=>{
  const audio=makeAudio();await audio.unlock();
  assert.notEqual(audio.musicBus,audio.sfxBus);
  assert.ok(audio.musicBus.connections.includes(audio.mix));assert.ok(audio.sfxBus.connections.includes(audio.mix));
  assert.ok(audio.mix.connections.includes(audio.highpass));assert.ok(audio.highpass.connections.includes(audio.compressor));
  assert.ok(audio.compressor.connections.includes(audio.master));assert.ok(audio.master.connections.includes(audio.analyser));
  assert.ok(audio.analyser.connections.includes(audio.ctx.destination));
  audio.setVolumes(.23,.81,false);
  assert.equal(audio.musicBus.gain.value,.23);assert.equal(audio.sfxBus.gain.value,.81);assert.equal(audio.master.gain.value,.88);
  audio.setVolumes(.72,0,false);assert.equal(audio.play('hit'),false);assert.equal(audio.musicBus.gain.value,.72);
});

test('volume clamping, mute, persistence and saved defaults are independent',async()=>{
  const audio=makeAudio({persist:true});await audio.unlock();
  audio.setVolumes(-3,9,true);
  assert.deepEqual(audio.settings,{music:0,sfx:1,muted:true});assert.equal(audio.master.gain.value,0);assert.equal(audio.play('heal'),false);
  assert.deepEqual(JSON.parse(stored.get('andarilho.2d.audio.v1')),audio.settings);
  const restored=makeAudio({persist:true});assert.deepEqual(restored.settings,audio.settings);
  audio.setVolumes(.2,.4,false);assert.equal(audio.master.gain.value,.88);assert.equal(audio.play('heal'),true);
  audio.setVolumes(NaN,Infinity,false);assert.deepEqual(audio.settings,{music:0,sfx:0,muted:false});
});

test('engine event aliases resolve to their distinct SFX and duplicate wave events coalesce',async()=>{
  const audio=makeAudio();await audio.unlock();let emitted=[];
  audio._effect=(...args)=>emitted.push(args);
  const aliases={attack:'sword',slash:'sword',sword_hit:'hit',enemy_hurt:'hit',special:'wave',magic_wave:'wave',dash:'dodge',potion:'heal',bolt:'enemyattack',enemy_attack:'enemyattack',enemy_death:'enemydeath',portal_open:'portal',start:'portal',won:'victory',blessing_chosen:'reward',blessing:'reward',shadow_empty:'shadow',save_invalid:'denied',wave_start:'telegraph',guard_break:'break'};
  for(const [event,effect] of Object.entries(aliases)){
    audio.ctx.currentTime+=1;assert.equal(audio.play({type:event,x:1300}),true,event);assert.equal(emitted.at(-1)[0],effect,event);
  }
  audio.ctx.currentTime+=1;emitted=[];
  assert.equal(audio.play('wave'),true);assert.equal(audio.play('special'),false);assert.equal(emitted.length,1);
  audio.ctx.currentTime+=.2;assert.equal(audio.play('special'),true);assert.equal(emitted.length,2);
});

test('all main effects schedule sources on SFX, and finished sources disconnect',async()=>{
  const audio=makeAudio();await audio.unlock();audio._stopScheduler();
  for(const source of [...audio._sources])source.finish();
  const effects=['sword','wave','lightning','stone','collapse','hit','parry','block','break','dodge','jump','land','hurt','heal','reward','portal','enemyattack','enemydeath','telegraph','death','victory','shadow','denied','confirm'];
  for(const effect of effects){
    audio.ctx.currentTime+=2;assert.equal(audio.play(effect),true,effect);assert.ok(audio._sources.size>0,effect);
    const sources=[...audio._sources];assert.ok(sources.every(source=>source._riftGroup==='sfx'),effect);
    assert.ok(sources.every(source=>Number.isFinite(source.started)&&source.stopped>source.started),effect);
    for(const source of sources)source.finish();
    assert.equal(audio._sources.size,0,effect);assert.ok(sources.every(source=>source.disconnected),effect);
  }
});

test('visibility and focus suspend then resume without changing app activity',async()=>{
  const audio=makeAudio({autoUnlock:true});await audio.unlock();
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(audio.state,'suspended');assert.equal(audio._active,true);assert.equal(audio._timer,null);
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));await Promise.resolve();
  assert.equal(audio.state,'running');assert.ok(audio._timer);
  window.dispatchEvent(new Event('blur'));assert.equal(audio.state,'suspended');assert.equal(audio.play('hit'),false);
  window.dispatchEvent(new Event('focus'));await Promise.resolve();assert.equal(audio.state,'running');
  audio.setActive(false);assert.equal(audio.state,'suspended');
  window.dispatchEvent(new Event('focus'));await Promise.resolve();assert.equal(audio.state,'suspended');
  audio.setActive(true);await Promise.resolve();assert.equal(audio.state,'running');
});

test('post-master RMS meter reflects samples and is zero when muted, suspended or inactive',async()=>{
  for(const id of ['audio-level','audio-level-state','audio-state'])elements.set(id,new ElementDouble());
  const audio=makeAudio({autoUI:true});assert.equal(elements.get('audio-level').value,0);
  await audio.unlock();audio.ctx.outputAmplitude=.08;audio._syncMeter();
  assert.ok(Math.abs(audio.getLevel()-.08)<1e-6);
  assert.ok(Math.abs(elements.get('audio-level').value-.08)<1e-6);
  assert.equal(elements.get('audio-level').dataset.level,'0.08000');assert.equal(elements.get('audio-level-state').textContent,'Som em reprodução');
  audio.setVolumes(.72,.9,true);assert.equal(audio.getLevel(),0);assert.equal(elements.get('audio-level').value,0);
  assert.equal(elements.get('audio-level-state').textContent,'Silêncio');
  audio.setVolumes(.72,.9,false);audio.setActive(false);assert.equal(audio.getLevel(),0);assert.equal(elements.get('audio-level').value,0);
  audio.setActive(true);await Promise.resolve();await audio.ctx.suspend();assert.equal(audio.getLevel(),0);assert.equal(elements.get('audio-level').value,0);
});

test('capture uses the post-master mix and destroy closes resources',async()=>{
  const audio=makeAudio();assert.equal(audio.getCaptureStream(),null);await audio.unlock();
  const stream=audio.getCaptureStream();assert.ok(stream);assert.equal(stream,audio.getCaptureStream());
  assert.ok(audio.master.connections.includes(audio._capture));
  const sources=[...audio._sources];audio.destroy();
  assert.equal(audio.state,'closed');assert.equal(audio._timer,null);assert.equal(audio._sources.size,0);
  assert.ok(sources.every(source=>source.stopped!==undefined));assert.ok(stream.getTracks()[0].stopped);
  assert.equal(await audio.unlock(),false);assert.equal(audio.play('victory'),false);assert.equal(audio.getLevel(),0);
});

test('PCM WAV export contains interleaved channels and clamps unsafe samples',()=>{
  const buffer=new BufferDouble(2,3,22050);
  buffer.getChannelData(0).set([-2,0,2]);buffer.getChannelData(1).set([.5,-.5,0]);
  const result=audioBufferToWav(buffer),view=new DataView(result),ascii=(start,length)=>String.fromCharCode(...new Uint8Array(result,start,length));
  assert.equal(ascii(0,4),'RIFF');assert.equal(ascii(8,4),'WAVE');assert.equal(ascii(36,4),'data');
  assert.equal(view.getUint16(22,true),2);assert.equal(view.getUint32(24,true),22050);assert.equal(view.getUint32(40,true),12);
  assert.equal(view.getInt16(44,true),-32768);assert.equal(view.getInt16(48,true),0);assert.equal(view.getInt16(52,true),32767);
  assert.ok(view.getInt16(46,true)>0);assert.ok(view.getInt16(50,true)<0);
});
