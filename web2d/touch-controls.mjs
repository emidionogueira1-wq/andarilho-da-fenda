/** Touch input only. No game state, storage, physics or synthetic mouse events.
 * read() consumes edges; move/held/aim remain until the owning pointer ends.
 * Root supplies authoritative resources/costs through setState each frame.
 */
const EDGES = ['attack','jump','dash','special','lightning','ultimate','heal','shadow','interact'];
const ACTIONS = [...EDGES,'block'];
const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
const finite = (value,fallback=0) => Number.isFinite(value)?value:fallback;
const blank = () => ({moveX:0,moveY:0,aimActive:false,aimDirection:{x:0,y:-1},attackPressed:false,
  attackHeld:false,jumpPressed:false,dashPressed:false,blockHeld:false,specialPressed:false,
  lightningPressed:false,ultimatePressed:false,healPressed:false,shadowPressed:false,interactPressed:false});

/** Circular stick: no diagonal speed boost; a dead zone does not erase analog movement. */
export function touchVector(dx,dy,radius=54,deadZone=.16) {
  dx=finite(dx);dy=finite(dy);
  const distance=Math.hypot(dx,dy),limit=Math.max(1,finite(radius,54));
  if(distance<=limit*deadZone)return {x:0,y:0};
  const amount=clamp((distance/limit-deadZone)/(1-deadZone),0,1);
  return {x:dx/distance*amount,y:dy/distance*amount};
}

/** Pure multi-pointer accumulator, separately testable without a browser. */
export class TouchInputState {
  constructor(){this.pointers=new Map();this.edges=new Set();this.moveOwner=null;this.aimOwner=null;this.moveVector={x:0,y:0};this.aimVector={x:0,y:-1};this.aimActive=false;}
  press(id,action,x,y,{originX=x,originY=y,radius=54}={}) {
    if(this.pointers.has(id)||(!ACTIONS.includes(action)&&action!=='move'))return false;
    if(action==='move'&&this.moveOwner!==null)return false;
    // A second thumb on Attack must not replace the first thumb's aim origin.
    if(action==='attack'&&this.aimOwner!==null)return false;
    this.pointers.set(id,{action,x:finite(x),y:finite(y),originX,originY,radius});
    if(action==='move'){this.moveOwner=id;this.move(id,x,y);}
    if(action==='attack'){this.aimOwner=id;this.aimActive=false;}
    if(EDGES.includes(action))this.edges.add(action);
    return true;
  }
  move(id,x,y) {
    const pointer=this.pointers.get(id);if(!pointer)return;
    pointer.x=finite(x);pointer.y=finite(y);
    const dx=pointer.x-pointer.originX,dy=pointer.y-pointer.originY;
    if(pointer.action==='move')this.moveVector=touchVector(dx,dy,pointer.radius);
    if(pointer.action==='attack'&&Math.hypot(dx,dy)>=12){
      const length=Math.hypot(dx,dy);this.aimVector={x:dx/length,y:dy/length};this.aimActive=true;
    }
  }
  release(id,{cancel=false}={}) {
    const pointer=this.pointers.get(id);if(!pointer)return;
    this.pointers.delete(id);
    if(id===this.moveOwner){this.moveOwner=null;this.moveVector={x:0,y:0};}
    if(id===this.aimOwner){this.aimOwner=null;this.aimActive=false;}
    // Cancellation means the OS took the gesture; never fire a pending action afterward.
    if(cancel&&!this.has(pointer.action))this.edges.delete(pointer.action);
  }
  has(action){return [...this.pointers.values()].some(pointer=>pointer.action===action);}
  read(){
    const result=blank();result.moveX=this.moveVector.x;result.moveY=this.moveVector.y;
    result.aimActive=this.aimActive;result.aimDirection={...this.aimVector};
    for(const action of EDGES)result[`${action}Pressed`]=this.edges.has(action);
    result.attackHeld=this.has('attack');result.blockHeld=this.has('block');this.edges.clear();return result;
  }
  clear(){this.pointers.clear();this.edges.clear();this.moveOwner=null;this.aimOwner=null;this.moveVector={x:0,y:0};this.aimActive=false;}
}

const SHORT_NAMES={runic_wave:'Maré rúnica',earth_shatter:'Ruptura',arrow_fan:'Flechas',astral_nova:'Nova astral',
  soul_wave:'Colheita',infernal_burst:'Coração',chain_lightning:'Raio rúnico',shield_burst:'Égide',
  piercing_arrow:'Perfurante',frost_lance:'Geada',soul_tether:'Vínculo',fire_lance:'Lança de brasa'};
const LABELS={attack:'Ataque',jump:'Salto',dash:'Esquiva',block:'Defesa',special:'Poder',lightning:'Rúnico',
  ultimate:'Suprema',heal:'Cura',shadow:'Sombra',interact:'Interagir'};

/** Availability is also checked on pointerdown, not just described with aria-disabled. */
export function touchActionState(action,model={}) {
  const p=model.player||{},cooldowns=p.cooldowns||{},definition=model.classDefinition||{};
  const fullName=action==='special'?definition.special?.name:action==='lightning'?definition.secondary?.name:null;
  let label=fullName||LABELS[action]||action,short=label,detail='',available=true,active=false;
  if(action==='special'||action==='lightning'){
    const ability=action==='special'?definition.special:definition.secondary;
    short=SHORT_NAMES[ability?.id]||label;
    const cost=Math.max(0,finite(model.costs?.[action],finite(ability?.cost,action==='special'?35:24)));
    const cooldown=Math.max(0,finite(cooldowns[action]));
    available=cooldown<=0&&finite(p.energy)>=cost;
    detail=cooldown>0?`${(Math.ceil(cooldown*10)/10).toFixed(1)} s`:finite(p.energy)<cost?'Sem energia':`${cost} energia`;
  } else if(action==='dash') {
    const cooldown=Math.max(0,finite(cooldowns.dash));available=cooldown<=0;
    detail=cooldown>0?`${(Math.ceil(cooldown*10)/10).toFixed(1)} s`:'Pronta';
  } else if(action==='heal') {
    const potions=Math.max(0,Math.floor(finite(p.potions)));available=potions>0&&finite(p.hp)<finite(p.maxHp);
    detail=potions===0?'Sem frascos':finite(p.hp)>=finite(p.maxHp)?'Vida cheia':`${potions} frascos`;
  } else if(action==='ultimate') {
    active=finite(p.furyTimer)>0;const fury=finite(p.fury),max=Math.max(1,finite(p.maxFury,100));
    available=!active&&fury>=max;detail=active?'Ativa':available?'Pronta':`${Math.floor(clamp(fury/max,0,1)*100)}%`;
  } else if(action==='shadow') {
    active=!!p.shadow;available=active||finite(p.shadowEssence)>=5;
    detail=active?'Recolher':`${Math.floor(clamp(finite(p.shadowEssence)/Math.max(1,finite(p.maxShadowEssence,100)),0,1)*100)}%`;
  } else if(action==='block') {
    available=finite(p.energy)>2;detail='Segure';active=!!p.blocking;
  } else if(action==='interact') {
    available=!!model.canInteract;label=model.interactionLabel||'Interagir';short=label;
  } else if(action==='attack')detail='Segure / mire';
  else if(action==='jump')detail='Duplo';
  return {label,short,detail,available,active};
}

export class TouchControls {
  constructor({root,onPause=()=>{},onOrientationChange=()=>{},onGesture=()=>{},forceTouch=null,
    environment={window:globalThis.window,document:globalThis.document,navigator:globalThis.navigator,screen:globalThis.screen}}={}) {
    this.doc=environment.document;this.win=environment.window;this.nav=environment.navigator||{};this.screen=environment.screen;
    this.root=root||this.doc.getElementById('touch-controls');this.onPause=onPause;this.onOrientationChange=onOrientationChange;this.onGesture=onGesture;
    this.input=new TouchInputState();this.model={active:false,playing:false};this._listeners=[];this._captures=new Map();this._cache=new WeakMap();
    this._enabled=forceTouch??(!!this.win.matchMedia?.('(any-pointer: coarse)').matches||finite(this.nav.maxTouchPoints)>0);
    this._portraitBlocked=false;this._pauseRequested=false;this._hintShown=false;this._destroyed=false;this._fullscreenPending=false;
    this.movePad=this.doc.getElementById('touch-move');this.knob=this.doc.getElementById('touch-move-knob');
    this.aimMark=this.doc.getElementById('touch-aim-mark');this.hint=this.doc.getElementById('touch-hint');
    this.guard=this.doc.getElementById('portrait-guard');this.fullscreenButton=this.doc.getElementById('fullscreen-button');
    this.fullscreenStatus=this.doc.getElementById('fullscreen-status');this.pauseButton=this.doc.getElementById('touch-pause');
    this.buttons=new Map([...this.root?.querySelectorAll('[data-touch-action]')||[]].map(node=>[node.dataset.touchAction,node]));
    this.buttonParts=new Map([...this.buttons].map(([action,node])=>[action,{label:node.querySelector('.touch-label'),detail:node.querySelector('.touch-detail')}]));
    this._listen(this.root,'pointerdown',event=>this._down(event),{passive:false});
    this._listen(this.win,'pointermove',event=>this._move(event),{passive:false});
    this._listen(this.win,'pointerup',event=>this._up(event));
    this._listen(this.win,'pointercancel',event=>this._up(event,true));
    this._listen(this.root,'lostpointercapture',event=>this._up(event,true));
    this._listen(this.root,'contextmenu',event=>event.preventDefault());
    this._listen(this.win,'pointerdown',event=>{
      if(event.pointerType==='touch'&&!this._enabled){this._enabled=true;this._viewportChanged(false);}
    },{passive:true});
    this._listen(this.win,'blur',()=>this._interrupt());
    this._listen(this.doc,'visibilitychange',()=>{if(this.doc.hidden)this._interrupt();else this.clear();});
    this._listen(this.win,'resize',()=>this._viewportChanged(true));
    this._listen(this.win,'orientationchange',()=>this._viewportChanged(true));
    this._listen(this.win.visualViewport,'resize',()=>this._viewportChanged(true));
    this._listen(this.screen?.orientation,'change',()=>this._viewportChanged(true));
    this._listen(this.doc,'fullscreenchange',()=>this._fullscreenChanged());
    this._listen(this.doc,'webkitfullscreenchange',()=>this._fullscreenChanged());
    this._listen(this.fullscreenButton,'click',()=>this.toggleFullscreen());
    this._listen(this.pauseButton,'click',()=>{this.onGesture();this._requestPause();});
    this._listen(this.doc.getElementById('touch-hint-dismiss'),'click',()=>this._hideHint());
    this._viewportChanged(false);this._syncFullscreen();this._syncUI();
  }
  get enabled(){return this._enabled;}
  get portraitBlocked(){return this._portraitBlocked;}
  _listen(target,event,handler,options){if(!target?.addEventListener)return;target.addEventListener(event,handler,options);this._listeners.push(()=>target.removeEventListener(event,handler,options));}
  _write(node,key,value){
    if(!node)return;let cache=this._cache.get(node);if(!cache){cache=new Map();this._cache.set(node,cache);}
    if(cache.get(key)===value)return;cache.set(key,value);
    if(key==='textContent'||key==='hidden'||key==='inert')node[key]=value;
    else if(key.startsWith('--'))node.style.setProperty(key,value);
    else node.setAttribute(key,String(value));
  }
  _playing(){return !this._destroyed&&this._enabled&&!!this.model.active&&!!this.model.playing&&!this._portraitBlocked&&!this.doc.hidden;}
  setState(model={}){
    const wasPlaying=this._playing();this.model=model;
    if(!model.playing)this._pauseRequested=false;
    if(wasPlaying&&!this._playing())this.clear();
    this._syncUI();
  }
  read(){return this._playing()?this.input.read():blank();}
  _syncUI(){
    const playing=this._playing();this._write(this.root,'hidden',!playing);this._write(this.root,'inert',!playing);
    this._write(this.pauseButton,'hidden',!playing);this._write(this.doc.documentElement,'data-touch-mode',String(this._enabled));
    this._write(this.doc.documentElement,'data-touch-playing',String(playing));
    for(const [action,node] of this.buttons){
      const state=touchActionState(action,this.model),parts=this.buttonParts.get(action);
      this._write(node,'aria-disabled',String(!state.available));this._write(node,'data-unavailable',String(!state.available));
      this._write(node,'data-active',String(state.active));this._write(node,'aria-label',`${state.label}${state.detail?`. ${state.detail}`:''}`);
      this._write(node,'title',state.label);this._write(parts.label,'textContent',state.short);this._write(parts.detail,'textContent',state.detail);
      if(action==='shadow'||action==='block')this._write(node,'aria-pressed',String(state.active||this.input.has(action)));
      if(action==='interact')this._write(node,'hidden',!this.model.canInteract);
    }
  }
  _down(event){
    if(!this._playing()||event.pointerType==='mouse'||(event.button!==undefined&&event.button!==0))return;
    const button=event.target.closest?.('[data-touch-action]'),move=event.target.closest?.('#touch-move');
    if(!button&&!move)return;
    const action=move?'move':button.dataset.touchAction;
    event.preventDefault();event.stopPropagation();this.onGesture();
    if(action!=='move'&&!touchActionState(action,this.model).available)return;
    const target=move||button,rect=target.getBoundingClientRect(),radius=Math.min(rect.width,rect.height)*.31;
    const options=move?{originX:rect.left+rect.width/2,originY:rect.top+rect.height/2,radius}:{};
    if(!this.input.press(event.pointerId,action,event.clientX,event.clientY,options))return;
    this._captures.set(event.pointerId,target);try{target.setPointerCapture?.(event.pointerId);}catch{}
    this._write(target,'data-held','true');this._syncStick();
    if(!this._hintShown){this._hintShown=true;this._write(this.hint,'hidden',false);this._hintTimer=this.win.setTimeout(()=>this._hideHint(),8500);}
  }
  _move(event){
    if(!this.input.pointers.has(event.pointerId))return;
    event.preventDefault();this.input.move(event.pointerId,event.clientX,event.clientY);this._syncStick();
  }
  _up(event,cancel=false){
    const target=this._captures.get(event.pointerId);if(!target)return;
    this._captures.delete(event.pointerId);this.input.release(event.pointerId,{cancel});
    // Release after removing ownership: the resulting lostpointercapture is harmless.
    try{if(target.hasPointerCapture?.(event.pointerId))target.releasePointerCapture(event.pointerId);}catch{}
    const stillHeld=[...this._captures.values()].includes(target);this._write(target,'data-held',String(stillHeld));this._syncStick();
  }
  _syncStick(){
    const vector=this.input.moveVector;this._write(this.knob,'--stick-x',`${Math.round(vector.x*39)}px`);this._write(this.knob,'--stick-y',`${Math.round(vector.y*39)}px`);
    this._write(this.aimMark,'hidden',!this.input.aimActive);
    if(this.input.aimActive)this._write(this.aimMark,'--aim-angle',`${Math.atan2(this.input.aimVector.y,this.input.aimVector.x).toFixed(3)}rad`);
  }
  clear(){
    this.input.clear();const captures=[...this._captures];this._captures.clear();
    for(const [id,target] of captures){this._write(target,'data-held','false');try{if(target.hasPointerCapture?.(id))target.releasePointerCapture(id);}catch{}}
    this._syncStick();this._hideHint();
  }
  _hideHint(){if(this._hintTimer){this.win.clearTimeout(this._hintTimer);this._hintTimer=null;}this._write(this.hint,'hidden',true);}
  _requestPause(){
    if(this.model.active&&this.model.playing&&!this._pauseRequested){this._pauseRequested=true;this.clear();this.onPause();}
  }
  _interrupt(){this.clear();this._requestPause();}
  _viewportChanged(pause){
    this.clear();const width=finite(this.win.innerWidth,1),height=finite(this.win.innerHeight,1);
    const blocked=this._enabled&&height>width,changed=blocked!==this._portraitBlocked;
    this._portraitBlocked=blocked;this._write(this.guard,'hidden',!blocked);this._write(this.guard,'inert',!blocked);
    // Parent pauses on portrait. Keep a latch until the next state snapshot so
    // a rapid portrait -> landscape/fullscreen sequence cannot toggle it back on.
    if(changed&&blocked&&this.model.active&&this.model.playing)this._pauseRequested=true;
    if(changed)this.onOrientationChange({blocked});
    // Mobile browser chrome changes viewport height without rotating the phone.
    // Do not interrupt combat for those ordinary resize notifications.
    if(pause&&changed&&this._enabled&&!blocked)this._requestPause();
    this._syncUI();
  }
  _fullscreenElement(){return this.doc.fullscreenElement||this.doc.webkitFullscreenElement||null;}
  _syncFullscreen(){
    const full=!!this._fullscreenElement(),label=full?'Sair da tela cheia':'Tela cheia';
    this._write(this.fullscreenButton,'aria-label',label);this._write(this.fullscreenButton,'aria-pressed',String(full));
    this._write(this.fullscreenButton,'title',label);this._write(this.fullscreenButton?.querySelector('.fullscreen-label'),'textContent',full?'Reduzir':'Tela cheia');
    this._write(this.fullscreenButton,'data-fullscreen',String(full));
  }
  _status(text){
    if(this._statusTimer)this.win.clearTimeout(this._statusTimer);
    this._write(this.fullscreenStatus,'textContent',text);this._write(this.fullscreenStatus,'hidden',!text);
    if(text)this._statusTimer=this.win.setTimeout(()=>this._write(this.fullscreenStatus,'hidden',true),8000);
  }
  _fullscreenChanged(){
    this._requestPause();this._viewportChanged(true);this._syncFullscreen();
    if(!this._fullscreenElement()){
      this._status('');
      try{if(this._lockedOrientation)this.screen?.orientation?.unlock?.();}catch{}
      this._lockedOrientation=false;
    }
  }
  async toggleFullscreen(){
    if(this._fullscreenPending||this._destroyed)return;this.onGesture();this.clear();this._requestPause();
    const full=this._fullscreenElement(),target=this.doc.documentElement;
    const request=target.requestFullscreen||target.webkitRequestFullscreen,exit=this.doc.exitFullscreen||this.doc.webkitExitFullscreen;
    if((!full&&!request)||(full&&!exit)){
      this._status('Este navegador não permite tela cheia para o jogo. Continue em paisagem; a barra do navegador pode permanecer visível.');return;
    }
    this._fullscreenPending=true;this._write(this.fullscreenButton,'aria-busy','true');
    try{
      // The request itself is invoked synchronously within the trusted click.
      if(full)await exit.call(this.doc);else await request.call(target,{navigationUI:'hide'});
      if(this._destroyed)return;this._syncFullscreen();
      if(!full&&this._fullscreenElement()){
        try{if(this.screen?.orientation?.lock){await this.screen.orientation.lock('landscape');this._lockedOrientation=true;}}catch{}
        this._status(this.model.active?'Tela cheia. O jogo permanece pausado até você continuar.':'Tela cheia ativada.');
      }
    }catch{
      if(!this._destroyed)this._status('Não foi possível mudar a tela cheia. Você pode continuar jogando na horizontal.');
    }finally{this._fullscreenPending=false;if(!this._destroyed)this._write(this.fullscreenButton,'aria-busy','false');}
  }
  destroy(){
    if(this._destroyed)return;this._destroyed=true;this.clear();this._listeners.splice(0).forEach(remove=>remove());
    if(this._statusTimer)this.win.clearTimeout(this._statusTimer);
    try{if(this._lockedOrientation)this.screen?.orientation?.unlock?.();}catch{}
    this._write(this.root,'hidden',true);this._write(this.root,'inert',true);this._write(this.guard,'hidden',true);this._write(this.guard,'inert',true);
  }
}
