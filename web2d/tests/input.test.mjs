/** Regression observed in Chromium through CUA: a child of closed <details>
 * can still report a nonempty client rect and computed visibility: visible.
 * These DOM doubles intentionally preserve that combination.
 * Run: node --test web2d/tests/input.test.mjs
 */
import test, {beforeEach, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {InputController} from '../input.mjs';

class ElementDouble extends EventTarget {
  constructor(tagName,{id='',parent=null,hidden=false,open=false}={}){
    super();this.tagName=tagName.toUpperCase();this.id=id;this.parentElement=parent;
    this.hidden=hidden;this.open=open;this.visibility='visible';this.backButton=null;
  }
  getClientRects(){return [{left:0,top:0,width:300,height:120}];}
  getBoundingClientRect(){return {left:0,top:0,width:1600,height:1000};}
  closest(selector){
    for(let node=this;node;node=node.parentElement){
      if(selector==='details:not([open])'&&node.tagName==='DETAILS'&&!node.open)return node;
      if(selector==='input,textarea,select,[contenteditable="true"]'&&['INPUT','TEXTAREA','SELECT'].includes(node.tagName))return node;
    }
    return null;
  }
  querySelector(selector){return selector==='[data-gamepad-back]:not(:disabled)'?this.backButton:null;}
  focus(){}
}

const globalNames=['window','document','navigator','CustomEvent','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'];
const previous=new Map(globalNames.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
let input, surfaces, details, recordContent, backClicks, gamepads;
const key=(type,code)=>{
  const event=new Event(type,{cancelable:true});
  Object.defineProperty(event,'code',{value:code});
  window.dispatchEvent(event);return event;
};

beforeEach(()=>{
  surfaces=[];backClicks=0;gamepads=[];
  const doc=Object.assign(new EventTarget(),{hidden:false});
  doc.querySelectorAll=selector=>{
    assert.equal(selector,'[data-input-surface]:not([hidden])');
    return surfaces.filter(surface=>!surface.hidden);
  };
  const replacements={window:new EventTarget(),document:doc,navigator:{getGamepads:()=>gamepads},
    CustomEvent:class extends Event{constructor(type,{detail}={}){super(type);this.detail=detail;}},
    getComputedStyle:node=>({visibility:node.visibility}),
    requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{}};
  for(const [name,value] of Object.entries(replacements))Object.defineProperty(globalThis,name,{configurable:true,value});
  details=new ElementDouble('details',{id:'record-panel'});
  recordContent=new ElementDouble('div',{id:'record-content',parent:details});
  recordContent.backButton={click(){backClicks++;}};
  surfaces.push(recordContent);
  input=new InputController(new ElementDouble('canvas'),(x,y)=>({x,y}));
});

afterEach(()=>{
  input?.destroy();
  for(const name of globalNames){const descriptor=previous.get(name);if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
});

test('closed details does not become an input surface despite its visible client rect',()=>{
  assert.equal(details.open,false);
  assert.equal(recordContent.getClientRects().length,1);
  assert.equal(getComputedStyle(recordContent).visibility,'visible');
  assert.equal(input._surface(),null);
});

test('opening details gives its content priority, and closing restores the previous surface',()=>{
  const pause=new ElementDouble('section',{id:'pause-panel'});
  surfaces.unshift(pause);
  assert.equal(input._surface(),pause);
  details.open=true;assert.equal(input._surface(),recordContent);
  details.open=false;assert.equal(input._surface(),pause);
});

test('movement and attack reach gameplay while the recording details remains closed',()=>{
  assert.equal(key('keydown','KeyW').defaultPrevented,true);
  assert.equal(key('keydown','KeyJ').defaultPrevented,true);
  let state=input.read();
  assert.equal(state.moveY,-1);assert.equal(state.attackPressed,true);assert.equal(state.attackHeld,true);
  state=input.read();assert.equal(state.attackPressed,false);assert.equal(state.attackHeld,true);
  key('keyup','KeyW');key('keyup','KeyJ');state=input.read();
  assert.equal(state.moveY,0);assert.equal(state.attackHeld,false);assert.equal(backClicks,0);
});

test('Escape pauses gameplay with details closed and addresses the recorder only when open',()=>{
  let pauses=0;input.onPause=()=>pauses++;
  key('keydown','KeyD');assert.equal(input.read().moveX,1);
  assert.equal(key('keydown','Escape').defaultPrevented,true);
  assert.equal(pauses,1);assert.equal(backClicks,0);assert.equal(input.read().moveX,0);
  details.open=true;
  assert.equal(key('keydown','Escape').defaultPrevented,true);
  assert.equal(backClicks,1);assert.equal(pauses,1);
});

test('a fixed screen cursor keeps aiming at the cursor when the camera moves',()=>{
  let cameraX=0;
  input.toWorld=(x,y)=>({x:x-cameraX,y});
  input._pointerMove({clientX:820,clientY:630});
  assert.equal(input.read().aimX,820);
  cameraX=-210;
  const state=input.read();
  assert.equal(state.pointerActive,true);assert.equal(state.aimX,1030);assert.equal(state.aimY,630);
});

test('J returns directional aiming to the keyboard, while WASD preserves deliberate mouse aiming',()=>{
  input._pointerMove({clientX:820,clientY:630});
  key('keydown','KeyD');assert.equal(input.read().pointerActive,true);
  key('keydown','KeyJ');const directional=input.read();
  assert.equal(directional.pointerActive,false);assert.equal(directional.attackHeld,true);assert.equal(directional.moveX,1);
  input._pointerMove({clientX:821,clientY:630});assert.equal(input.read().pointerActive,true);
});

test('R requests one lightning cast per press and cannot leak from a menu',()=>{
  key('keydown','KeyR');assert.equal(input.read().lightningPressed,true);
  key('keydown','KeyR');assert.equal(input.read().lightningPressed,false);
  key('keyup','KeyR');key('keydown','KeyR');assert.equal(input.read().lightningPressed,true);
  details.open=true;key('keyup','KeyR');key('keydown','KeyR');
  assert.equal(input.read().lightningPressed,false);
  details.open=false;assert.equal(input.read().lightningPressed,false);
});

test('RT casts lightning independently of X sword and RB healing, without repeating while held',()=>{
  const pad={index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
  gamepads=[pad];input._pollGamepad(0);input.read();
  pad.buttons[7]={pressed:true,value:.9};input._pollGamepad(16);
  let state=input.read();assert.equal(state.lightningPressed,true);assert.equal(state.attackPressed,false);assert.equal(state.attackHeld,false);
  input._pollGamepad(32);assert.equal(input.read().lightningPressed,false);
  pad.buttons[7]={pressed:false,value:0};pad.buttons[2]={pressed:true,value:1};pad.buttons[5]={pressed:true,value:1};
  input._pollGamepad(48);state=input.read();
  assert.equal(state.attackPressed,true);assert.equal(state.attackHeld,true);assert.equal(state.healPressed,true);assert.equal(state.lightningPressed,false);
});

test('Tab opens pause from gameplay and remains available for keyboard menu navigation',()=>{
  let pauses=0;input.onPause=()=>pauses++;
  assert.equal(key('keydown','Tab').defaultPrevented,true);assert.equal(pauses,1);
  surfaces.push(new ElementDouble('section',{id:'pause-panel'}));
  assert.equal(key('keydown','Tab').defaultPrevented,false);assert.equal(pauses,1);
  assert.equal(key('keydown','Escape').defaultPrevented,true);assert.equal(pauses,2);
});

test('T and R3 request the ultimate once per press and never leak from a menu',()=>{
  key('keydown','KeyT');assert.equal(input.read().ultimatePressed,true);
  key('keydown','KeyT');assert.equal(input.read().ultimatePressed,false);
  key('keyup','KeyT');
  const pad={index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
  gamepads=[pad];input._pollGamepad(0);input.read();
  pad.buttons[11]={pressed:true,value:1};input._pollGamepad(16);
  let state=input.read();assert.equal(state.ultimatePressed,true);assert.equal(state.lightningPressed,false);
  input._pollGamepad(32);assert.equal(input.read().ultimatePressed,false);
  details.open=true;key('keydown','KeyT');assert.equal(input.read().ultimatePressed,false);
  details.open=false;assert.equal(input.read().ultimatePressed,false);
});

function touchDouble(initial={}) {
  let state={...initial};
  return {
    read(){const result={...state};for(const key of Object.keys(state))if(key.endsWith('Pressed'))state[key]=false;return result;},
    set(value){state={...value};},
    clear(){state={};},
  };
}

test('touch movement, held attack and one-shot dash work together without a mouse target',()=>{
  const touch=touchDouble({moveX:.8,moveY:.6,attackHeld:true,attackPressed:true,dashPressed:true});
  input.setTouchSource(touch);
  const first=input.read();
  assert.equal(first.moveX,.8);assert.equal(first.moveY,.6);
  assert.equal(first.attackHeld,true);assert.equal(first.attackPressed,true);assert.equal(first.dashPressed,true);
  assert.equal(first.pointerActive,false);assert.equal(input.lastDevice,'touch');
  const held=input.read();assert.equal(held.attackHeld,true);assert.equal(held.attackPressed,false);assert.equal(held.dashPressed,false);
});

test('dragging touch aim is relative to the hero and independent of the movement stick',()=>{
  input.setPlayerPosition({x:450,y:700,z:100});
  const touch=touchDouble({moveX:-1,moveY:0,aimActive:true,aimDirection:{x:3,y:4},specialPressed:true});
  input.setTouchSource(touch);
  const state=input.read();assert.equal(state.moveX,-1);assert.equal(state.pointerActive,true);
  assert.equal(state.aimX,930);assert.equal(state.aimY,1340);assert.equal(state.specialPressed,true);
  input.setPlayerPosition({x:500,y:720,z:100});
  const moved=input.read();assert.equal(moved.aimX,980);assert.equal(moved.aimY,1360);
});

test('portrait/menu interruption and clear discard held touches and pending abilities',()=>{
  const touch=touchDouble({moveX:1,attackHeld:true,lightningPressed:true});input.setTouchSource(touch);
  details.open=true;
  const menu=input.read();assert.equal(menu.moveX,0);assert.equal(menu.attackHeld,false);assert.equal(menu.lightningPressed,false);
  details.open=false;assert.equal(input.read().attackHeld,false);
  touch.set({moveY:1,blockHeld:true,ultimatePressed:true});input.clear();
  const cleared=input.read();assert.equal(cleared.moveY,0);assert.equal(cleared.blockHeld,false);assert.equal(cleared.ultimatePressed,false);
});

test('touching the canvas does not synthesize mouse combat or change aim',()=>{
  let prevented=false;
  input._pointerDown({pointerType:'touch',button:0,clientX:900,clientY:500,preventDefault(){prevented=true;}});
  input._pointerMove({pointerType:'touch',clientX:910,clientY:510});
  const state=input.read();assert.equal(state.attackHeld,false);assert.equal(state.attackPressed,false);assert.equal(state.pointerActive,false);
  assert.equal(prevented,false);assert.equal(input.lastDevice,'keyboard');
});

test('keyboard still works with idle touch support and combined movement stays normalized',()=>{
  const touch=touchDouble();input.setTouchSource(touch);
  key('keydown','KeyW');key('keydown','KeyJ');
  let state=input.read();assert.equal(state.moveY,-1);assert.equal(state.attackHeld,true);assert.equal(input.lastDevice,'keyboard');
  touch.set({moveX:1,moveY:-1});state=input.read();
  assert.ok(Math.abs(Math.hypot(state.moveX,state.moveY)-1)<1e-9);
  touch.set({moveX:NaN,aimActive:true,aimDirection:{x:NaN,y:Infinity}});
  state=input.read();assert.ok(Number.isFinite(state.moveX));assert.equal(state.pointerActive,false);
});
