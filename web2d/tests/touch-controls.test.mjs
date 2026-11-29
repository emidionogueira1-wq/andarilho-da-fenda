/** Pure input + fake DOM regressions. No browser, audio or network is launched. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {TouchInputState,TouchControls,touchVector,touchActionState} from '../touch-controls.mjs';

class Events {
  constructor(){this.listeners=new Map();}
  addEventListener(type,listener){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(listener);}
  removeEventListener(type,listener){this.listeners.get(type)?.delete(listener);}
  emit(type,props={}){const event={type,target:this,preventDefault(){this.prevented=true;},stopPropagation(){},...props};for(const listener of this.listeners.get(type)||[])listener(event);return event;}
}
class Element extends Events {
  constructor(id='',action=null){super();this.id=id;this.dataset=action?{touchAction:action}:{};this.children=[];this.attrs=new Map();this.writes=0;this.captures=new Set();this._hidden=false;this._inert=false;this._text='';this.style={setProperty:()=>this.writes++};}
  set hidden(value){this._hidden=value;this.writes++;}get hidden(){return this._hidden;}
  set inert(value){this._inert=value;this.writes++;}get inert(){return this._inert;}
  set textContent(value){this._text=value;this.writes++;}get textContent(){return this._text;}
  setAttribute(name,value){this.attrs.set(name,value);this.writes++;}
  getAttribute(name){return this.attrs.get(name);}
  querySelector(selector){return this.parts?.[selector]||null;}
  querySelectorAll(){return this.children;}
  closest(selector){return selector==='[data-touch-action]'&&this.dataset.touchAction?this:selector==='#touch-move'&&this.id==='touch-move'?this:null;}
  getBoundingClientRect(){return {left:10,top:170,width:172,height:172};}
  setPointerCapture(id){this.captures.add(id);}
  hasPointerCapture(id){return this.captures.has(id);}
  releasePointerCapture(id){this.captures.delete(id);}
}
function harness({touch=true,width=844,height=390}={}) {
  const ids=['touch-controls','touch-move','touch-move-knob','touch-aim-mark','touch-hint','touch-hint-dismiss',
    'portrait-guard','fullscreen-button','fullscreen-status','touch-pause'];
  const nodes=new Map(ids.map(id=>[id,new Element(id)]));
  const root=nodes.get('touch-controls');
  for(const action of ['attack','block','jump','dash','special','lightning','ultimate','heal','shadow','interact']){
    const node=new Element(`touch-${action}`,action);node.parts={'.touch-label':new Element(),'.touch-detail':new Element()};
    root.children.push(node);nodes.set(node.id,node);
  }
  nodes.get('fullscreen-button').parts={'.fullscreen-label':new Element()};
  const doc=new Events();doc.hidden=false;doc.documentElement=new Element();doc.getElementById=id=>nodes.get(id)||null;
  const win=new Events();Object.assign(win,{innerWidth:width,innerHeight:height,visualViewport:new Events(),matchMedia:()=>({matches:touch})});
  let timer=0;const timers=new Map();win.setTimeout=fn=>{timers.set(++timer,fn);return timer;};win.clearTimeout=id=>timers.delete(id);
  const orientation=new Events(),screen={orientation};let pauses=0,gestures=0;const orientations=[];
  const controls=new TouchControls({root,onPause:()=>pauses++,onGesture:()=>gestures++,onOrientationChange:value=>orientations.push(value),
    environment:{window:win,document:doc,navigator:{maxTouchPoints:touch?5:0},screen}});
  const player={hp:75,maxHp:100,energy:80,potions:2,shadow:false,shadowEssence:100,maxShadowEssence:100,fury:100,maxFury:100,furyTimer:0,cooldowns:{dash:0,special:0,lightning:0}};
  const model={active:true,playing:true,player,canInteract:true,interactionLabel:'Restaurar selo',
    classDefinition:{special:{id:'runic_wave',name:'Maré Rúnica',cost:35},secondary:{id:'chain_lightning',name:'Raio Rúnico',cost:24}}};
  controls.setState(model);
  const down=(action,id=1,x=96,y=256)=>root.emit('pointerdown',{target:nodes.get(`touch-${action}`),pointerId:id,pointerType:'touch',button:0,clientX:x,clientY:y});
  const move=(id,x,y)=>win.emit('pointermove',{pointerId:id,clientX:x,clientY:y});
  const up=(id,cancel=false)=>win.emit(cancel?'pointercancel':'pointerup',{pointerId:id});
  const totalWrites=()=>[doc.documentElement,...nodes.values(),...root.children.flatMap(n=>Object.values(n.parts)),nodes.get('fullscreen-button').parts['.fullscreen-label']].reduce((n,element)=>n+element.writes,0);
  return {controls,root,nodes,doc,win,screen,model,down,move,up,totalWrites,orientations,get pauses(){return pauses;},get gestures(){return gestures;}};
}

test('analog stick has a circular dead zone, gradual speed, and bounded diagonal output',()=>{
  assert.deepEqual(touchVector(3,4,54),{x:0,y:0});
  const half=touchVector(28,0,54);assert.ok(half.x>0&&half.x<1);assert.equal(half.y,0);
  const diagonal=touchVector(300,-300,54);assert.ok(Math.abs(Math.hypot(diagonal.x,diagonal.y)-1)<1e-12);assert.ok(diagonal.y<0);
  assert.deepEqual(touchVector(NaN,100),{x:0,y:1});assert.deepEqual(touchVector(Infinity,undefined),{x:0,y:0});
});

test('independent fingers move, aim, hold attack, and trigger jump in the same read',()=>{
  const input=new TouchInputState();input.press(1,'move',0,0);input.move(1,54,0);
  input.press(2,'attack',100,100);input.move(2,100,60);input.press(3,'jump',0,0);
  let read=input.read();assert.equal(read.moveX,1);assert.equal(read.attackHeld,true);assert.equal(read.attackPressed,true);
  assert.equal(read.jumpPressed,true);assert.equal(read.aimActive,true);assert.deepEqual(read.aimDirection,{x:0,y:-1});
  read=input.read();assert.equal(read.jumpPressed,false);assert.equal(read.attackPressed,false);assert.equal(read.attackHeld,true);
  input.release(1);read=input.read();assert.equal(read.moveX,0);assert.equal(read.attackHeld,true);assert.equal(read.aimActive,true);
});

test('attack drag ignores tiny motion and keeps the last aim until the attack pointer ends',()=>{
  const input=new TouchInputState();input.press(1,'attack',50,50);input.move(1,53,54);assert.equal(input.read().aimActive,false);
  input.move(1,80,50);assert.deepEqual(input.read().aimDirection,{x:1,y:0});
  input.move(1,52,50);assert.equal(input.read().aimActive,true);
  input.release(1);assert.equal(input.read().aimActive,false);assert.equal(input.read().attackHeld,false);
});

test('cancel removes a pending edge but a completed tap remains readable once',()=>{
  const input=new TouchInputState();input.press(1,'special',0,0);input.release(1,{cancel:true});assert.equal(input.read().specialPressed,false);
  input.press(2,'jump',0,0);input.release(2);assert.equal(input.read().jumpPressed,true);assert.equal(input.read().jumpPressed,false);
});

test('second movement or attack pointers cannot hijack an existing thumb',()=>{
  const input=new TouchInputState();assert.equal(input.press(1,'move',0,0),true);assert.equal(input.press(2,'move',20,20),false);
  input.press(3,'attack',0,0);assert.equal(input.press(4,'attack',200,200),false);
  input.press(5,'block',0,0);input.press(6,'block',0,0);input.release(5);assert.equal(input.read().blockHeld,true);input.clear();assert.equal(input.read().blockHeld,false);
});

test('resource gate checks modified costs, cooldowns, full health, Fury, and shadow',()=>{
  const h=harness();h.model.player.energy=28;h.model.costs={special:25,lightning:24};
  assert.equal(touchActionState('special',h.model).available,true);
  h.model.player.cooldowns.special=.32;assert.equal(touchActionState('special',h.model).detail,'0.4 s');
  assert.equal(touchActionState('special',h.model).available,false);
  h.model.player.hp=100;assert.equal(touchActionState('heal',h.model).available,false);
  h.model.player.fury=99;assert.equal(touchActionState('ultimate',h.model).available,false);
  h.model.player.shadowEssence=0;assert.equal(touchActionState('shadow',h.model).available,false);
  h.model.player.shadow=true;assert.equal(touchActionState('shadow',h.model).available,true);h.controls.destroy();
});

test('unavailable action handlers emit nothing even though buttons are not native-disabled',()=>{
  const h=harness();h.model.player.hp=100;h.model.player.energy=0;h.model.player.fury=12;h.model.player.cooldowns.dash=1;h.controls.setState(h.model);
  for(const [i,action] of ['heal','special','lightning','ultimate','dash','block'].entries())h.down(action,i+1);
  const snapshot=h.controls.read();assert.equal(snapshot.healPressed,false);assert.equal(snapshot.specialPressed,false);assert.equal(snapshot.lightningPressed,false);
  assert.equal(snapshot.ultimatePressed,false);assert.equal(snapshot.dashPressed,false);assert.equal(snapshot.blockHeld,false);
  assert.equal(h.controls.input.pointers.size,0);h.controls.destroy();
});

test('all touch commands feed the input contract, with held actions and one-shot edges',()=>{
  const h=harness();const actions=['attack','block','jump','dash','special','lightning','ultimate','heal','shadow','interact'];
  actions.forEach((action,i)=>h.down(action,i+1));let read=h.controls.read();
  for(const action of actions.filter(action=>action!=='block'))assert.equal(read[`${action}Pressed`],true,action);
  assert.equal(read.attackHeld,true);assert.equal(read.blockHeld,true);read=h.controls.read();assert.equal(read.jumpPressed,false);
  actions.forEach((_,i)=>h.up(i+1));read=h.controls.read();assert.equal(read.attackHeld,false);assert.equal(read.blockHeld,false);h.controls.destroy();
});

test('DOM rendering is unchanged for equal state and cooldowns within the same tenth',()=>{
  const h=harness();h.model.player.cooldowns.special=2.21;h.controls.setState(h.model);const writes=h.totalWrites();
  h.controls.setState(h.model);assert.equal(h.totalWrites(),writes);
  h.model.player.cooldowns.special=2.22;h.controls.setState(h.model);assert.equal(h.totalWrites(),writes);
  h.model.player.cooldowns.special=2.19;h.controls.setState(h.model);assert.ok(h.totalWrites()>writes);
  assert.equal(h.nodes.get('touch-special').parts['.touch-detail'].textContent,'2.2 s');h.controls.destroy();
});

test('opening a menu clears captured pointers and held commands, with no invisible control surface',()=>{
  const h=harness();h.down('move',1,140,256);h.down('attack',2);assert.equal(h.controls.read().attackHeld,true);
  h.controls.setState({...h.model,playing:false});assert.equal(h.root.hidden,true);assert.equal(h.root.inert,true);
  assert.equal(h.controls.read().moveX,0);assert.equal(h.controls.read().attackHeld,false);assert.equal(h.nodes.get('touch-attack').captures.size,0);
  h.controls.setState(h.model);assert.equal(h.root.hidden,false);assert.equal(h.controls.read().attackHeld,false);h.controls.destroy();
});

test('blur clears simultaneous inputs and requests one pause until state acknowledges it',()=>{
  const h=harness();h.down('move',1,140,256);h.down('attack',2);h.win.emit('blur');h.win.emit('blur');
  assert.equal(h.pauses,1);assert.equal(h.controls.read().attackHeld,false);assert.equal(h.controls.read().moveX,0);h.controls.destroy();
});

test('portrait blocks gameplay and is removed with inert state on returning to landscape',()=>{
  const h=harness();h.down('attack');h.win.innerWidth=390;h.win.innerHeight=844;h.win.emit('resize');
  assert.equal(h.controls.portraitBlocked,true);assert.equal(h.nodes.get('portrait-guard').hidden,false);assert.equal(h.nodes.get('portrait-guard').inert,false);
  assert.equal(h.controls.read().attackHeld,false);assert.deepEqual(h.orientations.at(-1),{blocked:true});
  h.win.innerWidth=844;h.win.innerHeight=390;h.win.emit('resize');
  assert.equal(h.controls.portraitBlocked,false);assert.equal(h.nodes.get('portrait-guard').hidden,true);assert.equal(h.nodes.get('portrait-guard').inert,true);
  assert.deepEqual(h.orientations.at(-1),{blocked:false});assert.equal(h.pauses,0,'parent already paused through onOrientationChange; do not toggle it back');h.controls.destroy();
});

test('a portrait desktop window does not impose mobile rotation or controls',()=>{
  const h=harness({touch:false,width:600,height:900});assert.equal(h.controls.enabled,false);assert.equal(h.controls.portraitBlocked,false);assert.equal(h.root.hidden,true);
  h.win.emit('pointerdown',{pointerType:'touch'});assert.equal(h.controls.enabled,true);assert.equal(h.controls.portraitBlocked,true);h.controls.destroy();
});

test('browser chrome resizing a landscape viewport clears input without repeatedly pausing',()=>{
  const h=harness();h.down('attack');h.win.innerHeight=350;h.win.emit('resize');
  assert.equal(h.controls.read().attackHeld,false);assert.equal(h.pauses,0);assert.equal(h.controls.portraitBlocked,false);
  h.win.innerHeight=390;h.win.visualViewport.emit('resize');assert.equal(h.pauses,0);h.controls.destroy();
});

test('fullscreen is requested within the click flow, optional orientation failure does not fail fullscreen',async()=>{
  const h=harness();let requests=0,exits=0,locks=0;
  h.doc.documentElement.requestFullscreen=options=>{requests++;assert.deepEqual(options,{navigationUI:'hide'});h.doc.fullscreenElement=h.doc.documentElement;h.doc.emit('fullscreenchange');return Promise.resolve();};
  h.doc.exitFullscreen=()=>{exits++;h.doc.fullscreenElement=null;h.doc.emit('fullscreenchange');return Promise.resolve();};
  h.screen.orientation.lock=()=>{locks++;return Promise.reject(new Error('unsupported'));};
  const pending=h.controls.toggleFullscreen();assert.equal(requests,1);await pending;
  assert.equal(locks,1);assert.equal(h.nodes.get('fullscreen-button').getAttribute('aria-pressed'),'true');
  await h.controls.toggleFullscreen();assert.equal(exits,1);assert.equal(h.nodes.get('fullscreen-button').getAttribute('aria-pressed'),'false');assert.equal(h.nodes.get('fullscreen-status').hidden,true);assert.equal(h.pauses,1);h.controls.destroy();
});

test('unsupported and rejected fullscreen report honest fallback, preserving landscape play',async()=>{
  const h=harness();await h.controls.toggleFullscreen();assert.match(h.nodes.get('fullscreen-status').textContent,/não permite tela cheia/);
  assert.equal(h.controls.portraitBlocked,false);h.doc.documentElement.requestFullscreen=()=>Promise.reject(new Error('denied'));
  await h.controls.toggleFullscreen();assert.match(h.nodes.get('fullscreen-status').textContent,/Não foi possível/);assert.equal(h.nodes.get('fullscreen-button').getAttribute('aria-busy'),'false');h.controls.destroy();
});

test('pointer cancellation and destroy release capture and remove listeners',()=>{
  const h=harness();h.down('attack',9);h.up(9,true);assert.equal(h.controls.read().attackPressed,false);assert.equal(h.nodes.get('touch-attack').captures.size,0);
  h.down('block',10);h.controls.destroy();assert.equal(h.nodes.get('touch-block').captures.size,0);assert.equal(h.root.hidden,true);
  h.win.emit('resize');h.win.emit('blur');assert.equal(h.pauses,0);assert.ok([...h.win.listeners.values()].every(set=>set.size===0));
});
