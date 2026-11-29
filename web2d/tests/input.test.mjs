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

const globalNames=['window','document','getComputedStyle','requestAnimationFrame','cancelAnimationFrame'];
const previous=new Map(globalNames.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
let input, surfaces, details, recordContent, backClicks;
const key=(type,code)=>{
  const event=new Event(type,{cancelable:true});
  Object.defineProperty(event,'code',{value:code});
  window.dispatchEvent(event);return event;
};

beforeEach(()=>{
  surfaces=[];backClicks=0;
  const doc=Object.assign(new EventTarget(),{hidden:false});
  doc.querySelectorAll=selector=>{
    assert.equal(selector,'[data-input-surface]:not([hidden])');
    return surfaces.filter(surface=>!surface.hidden);
  };
  const replacements={window:new EventTarget(),document:doc,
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
