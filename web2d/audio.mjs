/** Original score and effects for Andarilho da Fenda. No network/audio assets.
 * unlock() must be called in a real gesture; automatic gesture listeners are a
 * fallback. setActive(false) suspends audio; setIntensity(0..1) varies the score.
 * settings/state expose diagnostics. getCaptureStream() returns the game mix.
 */
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,Number.isFinite(Number(n))?Number(n):a));
const midi=n=>440*2**((n-69)/12);
const DEFAULTS=Object.freeze({music:.72,sfx:.9,muted:false});
const STORAGE='andarilho.2d.audio.v1';
const TEMPO=84, STEP=60/TEMPO/2, BAR=STEP*8;
const HARMONY=[
  {bass:38,chord:[50,57,60,65],melody:[69,null,72,69,67,null,65,64]},
  {bass:34,chord:[46,53,57,62],melody:[65,null,69,null,62,65,null,60]},
  {bass:41,chord:[53,60,64,67],melody:[69,72,null,76,74,null,72,69]},
  {bass:36,chord:[48,55,60,62],melody:[67,null,62,64,67,null,64,null]},
  {bass:43,chord:[55,58,62,69],melody:[70,null,69,67,65,null,62,65]},
  {bass:34,chord:[46,53,57,62],melody:[65,69,null,72,69,null,65,62]},
  {bass:38,chord:[50,57,60,65],melody:[69,null,72,74,72,69,null,65]},
  {bass:33,chord:[45,52,55,61],melody:[64,null,61,64,67,64,61,null]},
];
const ALIASES={
  attack:'sword',slash:'sword',swing:'sword',sword_hit:'hit',enemy_hurt:'hit',
  special:'wave',magic:'wave',magic_wave:'wave',dash:'dodge',potion:'heal',
  enemy_attack:'enemyattack',bolt:'enemyattack',enemy_death:'enemydeath',
  portal_open:'portal',start:'portal',won:'victory',blessing_chosen:'reward',
  blessing:'reward',key:'reward',shadow_empty:'shadow',save_invalid:'denied',
  ui:'confirm',menu:'confirm',test:'confirm',wave_start:'telegraph',guard_break:'break',
};

export class RiftAudio {
  constructor({autoUnlock=true,autoUI=true,persist=true,onStateChange=null}={}) {
    this.ctx=null;this._settings={...DEFAULTS};this._persist=persist;this.onStateChange=onStateChange;
    this._active=true;this._visible=typeof document==='undefined'||!document.hidden;this._focused=true;
    this._unlocked=false;this._destroyed=false;this._timer=null;this._sources=new Set();
    this._intensity=.16;this._intensityTarget=.16;this._step=0;this._nextStep=0;
    this._lastEffect=new Map();this._listeners=[];this._capture=null;this._error='';
    this._autoUI=autoUI;this._seed=0x37b93d;
    if(persist)try{
      const value=JSON.parse(localStorage.getItem(STORAGE)||'null');
      if(value&&typeof value==='object')this._settings={
        music:Number.isFinite(value.music)?clamp(value.music):DEFAULTS.music,
        sfx:Number.isFinite(value.sfx)?clamp(value.sfx):DEFAULTS.sfx,muted:value.muted===true};
    }catch{}
    if(typeof window!=='undefined'&&autoUnlock){
      const gesture=event=>{if(event.type==='keydown'&&(event.repeat||event.ctrlKey||event.metaKey))return;this.unlock();};
      this._listen(window,'pointerdown',gesture,{capture:true,passive:true});
      this._listen(window,'keydown',gesture,{capture:true});
      this._listen(window,'rift:input-gesture',()=>this.unlock());
      this._listen(document,'visibilitychange',()=>{this._visible=!document.hidden;this._reconcile();});
      this._listen(window,'blur',()=>{this._focused=false;this._reconcile();});
      this._listen(window,'focus',()=>{this._focused=true;this._reconcile();});
    }
    if(typeof document!=='undefined'&&autoUI){
      const enable=document.getElementById('enable-audio');
      if(enable)this._listen(enable,'click',()=>{
        if(this._settings.muted)this.setVolumes(this._settings.music,this._settings.sfx,false);
        this.unlock().then(ok=>{if(ok)this.play('confirm');});
      });
      const test=document.getElementById('test-audio');
      if(test)this._listen(test,'click',()=>{
        this.unlock().then(ok=>{if(ok)this.play('parry');});
      });
    }
    this._syncUI();
  }
  _listen(target,type,fn,options){target.addEventListener(type,fn,options);this._listeners.push(()=>target.removeEventListener(type,fn,options));}
  get settings(){return {...this._settings};}
  get state(){return this._destroyed?'closed':this.ctx?.state||'locked';}
  get lastError(){return this._error;}
  _random(){this._seed=(Math.imul(this._seed,1664525)+1013904223)>>>0;return this._seed/4294967296;}
  _ensureContext(){
    if(this.ctx)return;
    const AudioCtor=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!AudioCtor)throw new Error('Este navegador não disponibilizou áudio.');
    this.ctx=new AudioCtor({latencyHint:'interactive'});
    this._buildGraph();
    this.ctx.addEventListener('statechange',()=>{
      if(this.ctx?.state==='running'&&this._shouldRun()){this._unlocked=true;this._startScheduler();}
      this._syncUI();
    });
  }
  _buildGraph(){
    const c=this.ctx;
    this.musicBus=c.createGain();this.sfxBus=c.createGain();this.mix=c.createGain();
    this.highpass=c.createBiquadFilter();this.highpass.type='highpass';this.highpass.frequency.value=32;this.highpass.Q.value=.55;
    this.compressor=c.createDynamicsCompressor();this.compressor.threshold.value=-14;this.compressor.knee.value=18;
    this.compressor.ratio.value=3.5;this.compressor.attack.value=.006;this.compressor.release.value=.2;
    this.master=c.createGain();this.analyser=c.createAnalyser();this.analyser.fftSize=1024;this.analyser.smoothingTimeConstant=.7;
    this.musicBus.connect(this.mix);this.sfxBus.connect(this.mix);this.mix.connect(this.highpass);
    this.highpass.connect(this.compressor);this.compressor.connect(this.master);this.master.connect(this.analyser);this.analyser.connect(c.destination);
    this.reverb=c.createConvolver();this.reverb.buffer=this._impulse(1.65);
    this.musicSend=c.createGain();this.musicSend.gain.value=.2;
    this.sfxSend=c.createGain();this.sfxSend.gain.value=.105;
    this.reverbReturn=c.createGain();this.reverbReturn.gain.value=.42;
    this.musicBus.connect(this.musicSend);this.musicSend.connect(this.reverb);
    this.sfxBus.connect(this.sfxSend);this.sfxSend.connect(this.reverb);
    this.reverb.connect(this.reverbReturn);this.reverbReturn.connect(this.mix);
    this._noiseBuffer=this._noiseBufferFor(1.5);
    const real=new Float32Array([0,1,.18,.1,.035,.015]);const imag=new Float32Array(real.length);
    this._padWave=c.createPeriodicWave(real,imag,{disableNormalization:false});
    this._applyVolumes(true);
  }
  async unlock(){
    if(this._destroyed)return false;
    try{
      this._ensureContext();
      // Called synchronously before the first await: preserve browser activation.
      const resumed=this.ctx.state==='running'?Promise.resolve():this.ctx.resume();
      const ok=await Promise.race([
        Promise.resolve(resumed).then(()=>this.ctx?.state==='running'),
        new Promise(resolve=>setTimeout(()=>resolve(false),450)),
      ]);
      if(ok){this._unlocked=true;this._error='';if(this._shouldRun())this._startScheduler();else this._reconcile();}
      this._syncUI();return !!ok;
    }catch(error){this._error=String(error?.message||error);this._syncUI();return false;}
  }
  _shouldRun(){return this._active&&this._visible&&this._focused&&!this._destroyed;}
  _reconcile(){
    if(!this.ctx||!this._unlocked)return;
    if(this._shouldRun()){
      Promise.resolve(this.ctx.resume()).then(()=>{if(this.ctx?.state==='running')this._startScheduler();this._syncUI();}).catch(()=>this._syncUI());
    }else{
      this._stopScheduler();Promise.resolve(this.ctx.suspend()).catch(()=>{});this._syncUI();
    }
  }
  setActive(active){this._active=!!active;this._reconcile();}
  setIntensity(value){this._intensityTarget=clamp(value);}
  setVolumes(music,sfx,muted=this._settings.muted){
    this._settings={music:clamp(music),sfx:clamp(sfx),muted:!!muted};
    this._applyVolumes();this._syncUI();
    if(this._persist)try{localStorage.setItem(STORAGE,JSON.stringify(this._settings));}catch{}
  }
  _applyVolumes(immediate=false){
    if(!this.ctx||!this.master)return;
    const at=this.ctx.currentTime;
    for(const [param,value] of [[this.musicBus.gain,this._settings.music],[this.sfxBus.gain,this._settings.sfx],[this.master.gain,this._settings.muted?0:.88]]){
      param.cancelScheduledValues(at);
      if(immediate)param.setValueAtTime(value,at);else param.setTargetAtTime(value,at,.025);
    }
  }
  _syncUI(){
    const status={state:this.state,...this.settings,error:this._error,active:this._active};
    if(this._autoUI&&typeof document!=='undefined'){
      const enabled=this.state==='running'&&!this._settings.muted;
      const message=this._error?'Áudio indisponível neste navegador.':this._settings.muted?'Áudio silenciado.':enabled?'Som ligado. Música e efeitos prontos.':this._unlocked?'Áudio em pausa. Volte à janela para ouvir.':'Clique ou pressione uma tecla para ativar o som.';
      const field=document.getElementById('audio-state');if(field)field.textContent=message;
      const trigger=document.getElementById('enable-audio');if(trigger){trigger.hidden=enabled;trigger.title=this._error||message;}
      const label=document.getElementById('audio-status');if(label)label.textContent=this._settings.muted?'Ativar som':'Ativar som';
      for(const key of ['music','sfx']){
        const slider=document.getElementById(`${key}-volume`);if(slider)slider.value=String(this._settings[key]);
        const value=document.getElementById(`${key}-volume-value`);if(value)value.textContent=`${Math.round(this._settings[key]*100)}%`;
      }
      const mute=document.getElementById('mute-audio');if(mute)mute.checked=this._settings.muted;
      this._syncMeter();
    }
    try{this.onStateChange?.(status);}catch{}
    if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('rift:audio-state',{detail:status}));
  }
  _syncMeter(){
    if(!this._autoUI||typeof document==='undefined')return;
    const meter=document.getElementById('audio-level');if(!meter)return;
    const level=this.getLevel();
    // The value is the actual post-master RMS; the short scale makes soft pads visible.
    meter.value=Math.min(Number(meter.max)||.25,level);
    meter.dataset.level=level.toFixed(5);
    const message=level>.001?'Som em reprodução':'Silêncio';
    meter.setAttribute('aria-valuetext',message);
    const state=document.getElementById('audio-level-state');
    if(state&&state.textContent!==message)state.textContent=message;
  }
  _impulse(seconds){
    const length=Math.ceil(this.ctx.sampleRate*seconds),buffer=this.ctx.createBuffer(2,length,this.ctx.sampleRate);
    for(let channel=0;channel<2;channel++){
      const data=buffer.getChannelData(channel);let smoothed=0;
      for(let i=0;i<length;i++){
        smoothed=smoothed*.56+(this._random()*2-1)*.44;
        data[i]=smoothed*(1-i/length)**3.5*(i<400?i/400:1);
      }
    }
    return buffer;
  }
  _noiseBufferFor(seconds){
    const b=this.ctx.createBuffer(1,Math.ceil(this.ctx.sampleRate*seconds),this.ctx.sampleRate),data=b.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=this._random()*2-1;
    return b;
  }
  _track(source,nodes,group){
    source._riftGroup=group;this._sources.add(source);
    source.onended=()=>{this._sources.delete(source);for(const node of [source,...nodes])try{node.disconnect();}catch{}};
  }
  _envelope(param,at,duration,gain,attack=.008,release=.12){
    const end=at+duration,a=Math.min(attack,duration*.4),r=Math.min(release,duration*.7);
    param.setValueAtTime(0,at);param.linearRampToValueAtTime(gain,at+a);
    param.setValueAtTime(gain,Math.max(at+a,end-r));param.exponentialRampToValueAtTime(.0001,end);param.linearRampToValueAtTime(0,end+.012);
  }
  _tone({frequency,endFrequency=null,duration=.2,gain=.1,at=this.ctx.currentTime+.005,wave='sine',pan=0,bus='sfx',attack=.006,release=.12,cutoff=3000,detune=0,pad=false}){
    const c=this.ctx,source=c.createOscillator(),filter=c.createBiquadFilter(),envelope=c.createGain(),panner=c.createStereoPanner();
    if(pad)source.setPeriodicWave(this._padWave);else source.type=wave;
    source.frequency.setValueAtTime(Math.max(20,frequency),at);source.detune.value=detune;
    if(endFrequency)source.frequency.exponentialRampToValueAtTime(Math.max(20,endFrequency),at+duration);
    filter.type='lowpass';filter.frequency.value=cutoff;filter.Q.value=.5;panner.pan.value=clamp(pan,-1,1);
    this._envelope(envelope.gain,at,duration,gain,attack,release);
    source.connect(filter);filter.connect(envelope);envelope.connect(panner);panner.connect(bus==='music'?this.musicBus:this.sfxBus);
    this._track(source,[filter,envelope,panner],bus);source.start(at);source.stop(at+duration+.025);
  }
  _noise({duration=.16,gain=.1,frequency=1200,endFrequency=null,filterType='bandpass',q=.7,at=this.ctx.currentTime+.005,pan=0,bus='sfx',attack=.005,release=.13}){
    const c=this.ctx,source=c.createBufferSource(),filter=c.createBiquadFilter(),envelope=c.createGain(),panner=c.createStereoPanner();
    source.buffer=this._noiseBuffer;source.loop=true;filter.type=filterType;filter.Q.value=q;
    filter.frequency.setValueAtTime(frequency,at);if(endFrequency)filter.frequency.exponentialRampToValueAtTime(Math.max(50,endFrequency),at+duration);
    panner.pan.value=clamp(pan,-1,1);this._envelope(envelope.gain,at,duration,gain,attack,release);
    source.connect(filter);filter.connect(envelope);envelope.connect(panner);panner.connect(bus==='music'?this.musicBus:this.sfxBus);
    this._track(source,[filter,envelope,panner],bus);source.start(at,this._random()*.8);source.stop(at+duration+.025);
  }
  _bell(note,at,gain=.07,duration=.55,pan=0,bus='music'){
    this._tone({frequency:midi(note),duration,gain,at,pan,bus,wave:'sine',release:duration*.92,cutoff:4500});
    this._tone({frequency:midi(note)*2.756,duration:duration*.42,gain:gain*.16,at,pan,bus,release:duration*.4,cutoff:5000});
  }
  _startScheduler(){
    if(this._timer||!this._shouldRun()||this.ctx?.state!=='running')return;
    if(!this._nextStep||this._nextStep<this.ctx.currentTime-.1)this._nextStep=this.ctx.currentTime+.07;
    const schedule=()=>{
      if(this.ctx?.state!=='running'||!this._shouldRun())return;
      if(this._nextStep<this.ctx.currentTime-.5)this._nextStep=this.ctx.currentTime+.04;
      while(this._nextStep<this.ctx.currentTime+.16){this._intensity+=(this._intensityTarget-this._intensity)*.13;this._scheduleStep(this._step++,this._nextStep);this._nextStep+=STEP;}
      this._syncMeter();
    };
    schedule();this._timer=setInterval(schedule,30);
  }
  _stopScheduler(){if(this._timer){clearInterval(this._timer);this._timer=null;}}
  _scheduleStep(step,at){
    const bar=Math.floor(step/8)%HARMONY.length,beat=step%8,h=HARMONY[bar],intensity=this._intensity;
    if(beat===0){
      h.chord.forEach((note,i)=>{
        for(const detune of [-3.1,3.1])this._tone({frequency:midi(note),duration:BAR+.55,gain:.035,at,pan:(i-1.5)*.28,bus:'music',attack:.65,release:1.05,cutoff:1050+intensity*850,pad:true,detune});
      });
    }
    if(beat===0||beat===4)this._tone({frequency:midi(h.bass),duration:STEP*3.4,gain:.115,at,bus:'music',wave:'triangle',attack:.025,release:.8,cutoff:400});
    if(h.melody[beat]!==null&&(beat%2===0||intensity>.4))this._bell(h.melody[beat],at+.02,.055+(beat===0?.012:0),.72,(beat%3-1)*.32);
    if(intensity>.3&&beat%2===1)this._bell(h.chord[(beat+bar)%4]+12,at,.019*intensity,.32,(beat%2?1:-1)*.4);
    if(beat===0||beat===4){
      this._tone({frequency:98,endFrequency:45,duration:.17,gain:.04+intensity*.11,at,bus:'music',release:.16,cutoff:420});
    }
    if(intensity>.22&&(beat===2||beat===6)){
      this._tone({frequency:430,endFrequency:280,duration:.06,gain:.028+intensity*.02,at,bus:'music',wave:'triangle',release:.055,cutoff:1600});
      this._noise({duration:.045,gain:.012*intensity,frequency:2200,at,bus:'music',release:.04});
    }
  }
  play(type,options={}){
    if(type&&typeof type==='object'){options=type;type=type.type;}
    if(this._destroyed||this.ctx?.state!=='running'||!this._shouldRun()||this._settings.muted||this._settings.sfx<=.001)return false;
    const id=ALIASES[type]||type,at=Number.isFinite(options.at)?options.at:this.ctx.currentTime+.006;
    const interval=id==='wave'?.14:id==='hit'?.038:id==='telegraph'?.15:.025;
    if(at-(this._lastEffect.get(id)??-Infinity)<interval)return false;
    if(Array.from(this._sources).filter(source=>source._riftGroup==='sfx').length>64)return false;
    this._lastEffect.set(id,at);
    const pan=Number.isFinite(options.pan)?options.pan:Number.isFinite(options.x)?clamp((options.x/1600-.5)*1.1,-.7,.7):0;
    this._effect(id,at,pan,clamp(options.volume??1,0,1.4));return true;
  }
  _effect(id,at,pan,volume=1){
    const tone=(data)=>this._tone({at,pan,...data,gain:(data.gain??.1)*volume});
    const noise=(data)=>this._noise({at,pan,...data,gain:(data.gain??.1)*volume});
    switch(id){
      case 'sword':noise({duration:.18,gain:.26,frequency:1500,endFrequency:750,q:.75,attack:.012,release:.14});tone({frequency:220,endFrequency:105,duration:.13,gain:.07,wave:'triangle',cutoff:1300});break;
      case 'wave':noise({duration:.42,gain:.17,frequency:520,endFrequency:1750,q:1.2,attack:.045,release:.3});tone({frequency:180,endFrequency:390,duration:.38,gain:.1,wave:'triangle',cutoff:1400});tone({frequency:270,endFrequency:585,duration:.4,gain:.055,at:at+.015,release:.32});break;
      case 'lightning':
        [0,.023,.061].forEach((offset,i)=>noise({at:at+offset,duration:.035+i*.014,gain:.19-i*.035,frequency:2800-i*480,endFrequency:850,filterType:'highpass',attack:.001,release:.03+i*.012}));
        tone({frequency:155,endFrequency:55,duration:.25,gain:.13,wave:'triangle',cutoff:700,release:.23});
        noise({at:at+.045,duration:.3,gain:.08,frequency:1100,endFrequency:320,attack:.018,release:.26});break;
      case 'stone':noise({duration:.12,gain:.14,frequency:640,endFrequency:200,attack:.002,release:.115});tone({frequency:90,endFrequency:44,duration:.14,gain:.1,release:.13});break;
      case 'collapse':
        tone({frequency:96,endFrequency:28,duration:.5,gain:.23,wave:'triangle',cutoff:400,release:.46});
        [0,.06,.13].forEach((offset,i)=>noise({at:at+offset,duration:.22+i*.08,gain:.16-i*.025,frequency:950-i*190,endFrequency:170,attack:.003,release:.2+i*.08}));break;
      case 'hit':tone({frequency:112,endFrequency:48,duration:.15,gain:.25,release:.14});noise({duration:.065,gain:.23,frequency:1300,endFrequency:450,release:.06});tone({frequency:1270,duration:.075,gain:.028,release:.07});break;
      case 'parry':[620,1173,1836].forEach((frequency,i)=>tone({frequency,duration:[.4,.27,.16][i],gain:[.17,.075,.03][i],release:[.38,.25,.15][i],cutoff:3800}));noise({frequency:2500,duration:.04,gain:.055,release:.035});break;
      case 'block':tone({frequency:315,endFrequency:230,duration:.19,gain:.14,wave:'triangle',release:.18});noise({frequency:820,duration:.09,gain:.13,release:.08});break;
      case 'break':this._effect('hit',at,pan,volume*.85);[480,670,1030].forEach((frequency,i)=>tone({frequency,endFrequency:frequency*.6,at:at+i*.025,duration:.22,gain:.075,release:.2}));break;
      case 'dodge':noise({duration:.22,gain:.17,frequency:900,endFrequency:1900,attack:.018,release:.18});tone({frequency:170,endFrequency:105,duration:.14,gain:.065,release:.13});break;
      case 'jump':tone({frequency:210,endFrequency:345,duration:.18,gain:.12,wave:'triangle',release:.16,cutoff:1300});noise({duration:.09,gain:.055,frequency:380,release:.08});break;
      case 'land':tone({frequency:100,endFrequency:47,duration:.11,gain:.15,release:.1});noise({frequency:340,duration:.075,gain:.1,release:.07});break;
      case 'hurt':tone({frequency:99,endFrequency:48,duration:.29,gain:.25,wave:'triangle',release:.25,cutoff:800});tone({frequency:132,endFrequency:67,duration:.26,gain:.09,release:.23});noise({frequency:530,duration:.11,gain:.18,release:.1});break;
      case 'heal':case 'reward':[62,69,74].forEach((note,i)=>this._bell(note,at+i*.09,.115*volume,.55+i*.08,pan,'sfx'));break;
      case 'portal':[50,57,64].forEach((note,i)=>tone({frequency:midi(note),endFrequency:midi(note)*1.06,duration:1.18,gain:.085,attack:.1,release:.95,wave:'triangle',pan:pan+(i-1)*.15,cutoff:1600}));noise({duration:.8,gain:.11,frequency:400,endFrequency:1800,attack:.17,release:.6});break;
      case 'enemyattack':noise({duration:.18,gain:.19,frequency:650,endFrequency:290,release:.17});tone({frequency:190,endFrequency:95,duration:.17,gain:.12,wave:'triangle',release:.16,cutoff:1000});break;
      case 'enemydeath':tone({frequency:164,endFrequency:55,duration:.38,gain:.15,wave:'triangle',release:.35,cutoff:1200});noise({frequency:580,endFrequency:230,duration:.25,gain:.12,release:.24});break;
      case 'telegraph':tone({frequency:220,endFrequency:278,duration:.14,gain:.07,wave:'triangle',attack:.018,release:.11,cutoff:1100});break;
      case 'death':[62,57,50,38].forEach((note,i)=>this._bell(note,at+i*.14,.14*volume,.68,pan,'sfx'));noise({duration:.75,gain:.055,frequency:400,endFrequency:180,attack:.08,release:.65});break;
      case 'victory':[62,65,69,76,74].forEach((note,i)=>this._bell(note,at+i*.11,.13*volume,i===4?1.2:.6,pan+(i-2)*.1,'sfx'));[50,57,62,65].forEach(note=>tone({frequency:midi(note),duration:1.5,gain:.045,at:at+.3,attack:.15,release:1.1,wave:'triangle',cutoff:1700}));break;
      case 'shadow':noise({duration:.5,gain:.085,frequency:350,endFrequency:1050,attack:.15,release:.3});tone({frequency:174,endFrequency:130,duration:.5,gain:.09,attack:.1,release:.35});break;
      case 'denied':tone({frequency:150,endFrequency:120,duration:.13,gain:.085,wave:'triangle',release:.12,cutoff:800});break;
      default:this._bell(74,at,.075*volume,.19,pan,'sfx');
    }
  }
  getCaptureStream(){
    if(!this.ctx?.createMediaStreamDestination||!this.master)return null;
    if(!this._capture){this._capture=this.ctx.createMediaStreamDestination();this.master.connect(this._capture);}
    return this._capture.stream;
  }
  getLevel(){
    if(!this.analyser||this.ctx?.state!=='running'||this._settings.muted||!this._shouldRun())return 0;
    this._meterData ||= new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(this._meterData);
    return Math.sqrt(this._meterData.reduce((sum,value)=>sum+value*value,0)/this._meterData.length);
  }
  destroy(){
    this._destroyed=true;this._stopScheduler();this._listeners.splice(0).forEach(remove=>remove());
    for(const source of this._sources)try{source.stop();}catch{}
    this._sources.clear();this._capture?.stream.getTracks().forEach(track=>track.stop());
    if(this.ctx?.close)Promise.resolve(this.ctx.close()).catch(()=>{});
  }
  /** Offline preview uses the exact synthesizers and routing of live playback. */
  static async renderPreview({seconds=12,sampleRate=22050,mode='music',intensity=.55}={}){
    const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
    if(!Offline)throw new Error('OfflineAudioContext is not available.');
    const audio=new RiftAudio({autoUnlock:false,autoUI:false,persist:false});
    audio.ctx=new Offline(2,Math.ceil(seconds*sampleRate),sampleRate);audio._buildGraph();audio._intensity=clamp(intensity);
    if(mode==='music')for(let step=0,at=.03;at<seconds;step++,at+=STEP)audio._scheduleStep(step,at);
    else{
      const names=['sword','wave','hit','parry','dodge','jump','hurt','heal','portal','enemyattack','death','victory'];
      names.forEach((name,i)=>audio._effect(name,.1+i*(seconds-1.6)/names.length,0));
    }
    return audio.ctx.startRendering();
  }
}

/** Encode an offline preview as 16-bit stereo PCM for an optional local WAV. */
export function audioBufferToWav(buffer){
  const channels=buffer.numberOfChannels,length=buffer.length,bytes=length*channels*2;
  const result=new ArrayBuffer(44+bytes),view=new DataView(result);
  const text=(offset,value)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
  text(0,'RIFF');view.setUint32(4,36+bytes,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);
  view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,buffer.sampleRate,true);
  view.setUint32(28,buffer.sampleRate*channels*2,true);view.setUint16(32,channels*2,true);view.setUint16(34,16,true);
  text(36,'data');view.setUint32(40,bytes,true);const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  for(let frame=0,offset=44;frame<length;frame++)for(let channel=0;channel<channels;channel++,offset+=2){
    const sample=clamp(data[channel][frame],-1,1);view.setInt16(offset,sample<0?sample*32768:sample*32767,true);
  }
  return result;
}
