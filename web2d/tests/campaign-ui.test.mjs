/** Contract tests with DOM doubles. These do not assert browser layout, pixels,
 * audio playback, CSS visibility or gamepad geometry; those require browser QA.
 * Run: node --test web2d/tests/campaign-ui.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCampaignUI, PROLOGUE} from '../campaign-ui.mjs';
import * as catalog from '../campaign.mjs';

class Element {
  constructor(tag,doc){
    this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.parentElement=null;
    this.attrs={};this.dataset={};this.style={setProperty(){}};this.listeners={};
    this.hidden=false;this.inert=false;this.disabled=false;this.className='';this._text='';this.id='';
    this.classList={
      add:(...names)=>{this.className=[...new Set([...this.className.split(' ').filter(Boolean),...names])].join(' ');},
      contains:name=>this.className.split(' ').includes(name),
    };
  }
  get textContent(){return this._text+this.children.map(child=>child.textContent).join(' ');}
  set textContent(value){this._text=String(value);this.children=[];}
  set innerHTML(value){this._html=value;this.children=[];}
  append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
  replaceChildren(...nodes){for(const node of this.children)node.parentElement=null;this.children=[];this._text='';this.append(...nodes);}
  get lastChild(){return this.children.at(-1);}
  setAttribute(key,value){
    this.attrs[key]=String(value);if(key==='id')this.id=String(value);if(key==='inert')this.inert=true;
    if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-([a-z])/g,(_,char)=>char.toUpperCase())]=String(value);
  }
  getAttribute(key){return key==='id'?this.id:this.attrs[key];}
  removeAttribute(key){delete this.attrs[key];if(key==='inert')this.inert=false;}
  addEventListener(key,handler){(this.listeners[key]??=[]).push(handler);}
  removeEventListener(key,handler){this.listeners[key]=(this.listeners[key]||[]).filter(fn=>fn!==handler);}
  matches(selector){
    let value=selector;
    if(value.includes(':not(:disabled)')||value.includes(':not([disabled])')){
      if(this.disabled)return false;value=value.replace(/:not\((?::disabled|\[disabled\])\)/g,'');
    }
    if(value.startsWith('#'))return this.id===value.slice(1);
    if(value.startsWith('.'))return this.classList.contains(value.slice(1));
    const tag=value.match(/^[a-z]+/);if(tag&&this.tagName!==tag[0].toUpperCase())return false;
    for(const match of value.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)){
      const key=match[1];const actual=key==='hidden'?(this.hidden?'':undefined):key==='disabled'?(this.disabled?'':undefined):this.attrs[key];
      if(actual===undefined)return false;if(match[2]!==undefined&&actual!==match[2])return false;
    }
    return true;
  }
  querySelectorAll(selector){
    const found=[];
    for(const child of this.children){
      if(selector.split(',').some(part=>child.matches(part)))found.push(child);
      found.push(...child.querySelectorAll(selector));
    }
    return found;
  }
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  closest(selector){for(let node=this;node;node=node.parentElement)if(node.matches(selector))return node;return null;}
  contains(other){for(let node=other;node;node=node.parentElement)if(node===this)return true;return false;}
  get isConnected(){return this===this.ownerDocument.body||Boolean(this.parentElement?.isConnected);}
  getClientRects(){return this.closest('[hidden]')?[]:[{}];}
  focus(){this.ownerDocument.activeElement=this;}
  scrollIntoView(){}
  click(){if(!this.disabled)for(const handler of this.listeners.click||[])handler({target:this});}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(node=>node!==this);this.parentElement=null;}
}

const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(t,changes={}){
  const doc={activeElement:null,defaultView:{getComputedStyle:()=>({gridTemplateColumns:'1fr 1fr 1fr'})},
    createElement(tag){return new Element(tag,this);},getElementById(id){return this.body.querySelector('#'+id);}};
  doc.body=new Element('body',doc);const panel=doc.createElement('section');panel.id='campaign-panel';doc.body.append(panel);
  let model={essence:300,classId:'warrior',gender:'male',paletteId:'eclipse',
    upgrades:{vitality:0,power:0,flasks:0,slots:0},amulets:[],unlockedAmulets:['ember_heart'],
    maxCorruption:0,corruption:0,clears:0,clearedRooms:[],journalIds:[],...changes};
  const calls={started:0,continued:0,closed:0,renders:0};let denyClass=false;
  const ui=createCampaignUI({root:panel,
    onStart:()=>{calls.started++;ui.close();},onContinue:()=>{calls.continued++;ui.close();},
    onSelectClass:id=>{if(denyClass)return false;model={...model,classId:id};return model;},
    onCustomize:patch=>{model={...model,...patch};return {profile:model};},
    onBuyUpgrade:()=>false,onToggleAmulet:()=>false,onSelectCorruption:()=>false,
    onClose:()=>calls.closed++,onRender:()=>calls.renders++,
  });
  const button=key=>panel.querySelectorAll('button').find(node=>node.dataset.focusKey===key);
  const hub=(options={})=>ui.renderHub(model,catalog,options);
  t.after(()=>ui.destroy());
  return {doc,panel,ui,button,hub,calls,get model(){return model;},set denyClass(value){denyClass=value;}};
}

test('hub opens one visible non-inert surface, has a preview and does not mutate the supplied model',t=>{
  const f=fixture(t),before=structuredClone(f.model);f.hub();
  assert.equal(f.panel.hidden,false);assert.equal(f.panel.inert,false);assert.equal(f.ui.view,'hub');
  assert.ok(f.panel.querySelector('#hub-preview'));assert.ok(f.panel.textContent.includes('Espada equilibrada'));
  assert.deepEqual(f.model,before);
});

test('the selector exposes the six actual catalog classes',t=>{
  const f=fixture(t);f.hub();f.button('select-class').click();
  const buttons=f.panel.querySelectorAll('.class-selection');assert.equal(buttons.length,6);
  for(const entry of catalog.CLASSES)assert.ok(buttons.some(b=>b.dataset.focusKey==='class-'+entry.id));
});

test('a successful class callback automatically returns to preparation',async t=>{
  const f=fixture(t);f.hub();f.button('select-class').click();f.button('class-mage').click();await flush();
  assert.equal(f.ui.view,'hub');assert.equal(f.model.classId,'mage');
  assert.ok(f.panel.querySelector('#hub-preview').getAttribute('aria-label').startsWith('Mago Astral'));
});

test('preparation tab remains selected on first render and after returning from the class selector',async t=>{
  const f=fixture(t);f.hub();assert.equal(f.button('nav-prepare').getAttribute('aria-pressed'),'true');
  f.button('select-class').click();f.button('class-tank').click();await flush();
  assert.equal(f.button('nav-prepare').getAttribute('aria-pressed'),'true');
  assert.equal(f.button('nav-forge').getAttribute('aria-pressed'),'false');
});

test('a rejected class callback preserves both selector and current selection',async t=>{
  const f=fixture(t);f.hub();f.button('select-class').click();f.denyClass=true;f.button('class-demon').click();await flush();
  assert.equal(f.ui.view,'classes');assert.equal(f.model.classId,'warrior');
});

test('appearance callbacks use the catalog gender and palette identifiers',async t=>{
  const f=fixture(t);f.hub();f.button('gender-female').click();await flush();
  assert.equal(f.model.gender,'female');assert.equal(f.model.paletteId,'eclipse');
  f.button('palette-astral').click();await flush();assert.equal(f.model.paletteId,'astral');
});

test('unearned corruption levels are disabled without changing the stored difficulty',t=>{
  const f=fixture(t);f.hub();assert.equal(f.button('corruption-0').disabled,false);
  for(let n=1;n<=5;n++)assert.equal(f.button('corruption-'+n).disabled,true);
  assert.equal(f.model.corruption,0);
});

test('the amulet rack shows three possible slots and enforces unlocks and capacity',t=>{
  const f=fixture(t);f.hub();f.button('nav-amulets').click();
  assert.equal(f.panel.querySelectorAll('.amulet-slot').length,3);
  assert.equal(f.panel.querySelectorAll('.amulet-slot').filter(n=>n.classList.contains('is-locked')).length,2);
  assert.equal(f.button('amulet-wind_knot').disabled,true);assert.equal(f.button('amulet-ember_heart').disabled,false);
});

test('being in the optional workshop cannot mark all main rooms as completed',t=>{
  const f=fixture(t);f.ui.renderMap({roomIndex:11},catalog,{profile:f.model});
  assert.ok(f.panel.textContent.includes('0 de 11'));assert.equal(f.panel.querySelectorAll('.is-complete').length,0);
});

test('unheard journal entries conceal names and quotations',t=>{
  const f=fixture(t);f.ui.renderJournal(f.model,catalog);
  assert.equal(f.panel.textContent.includes('Vigia Naev'),false);
  assert.equal(f.panel.textContent.includes('Meu primeiro nome era Eiran'),false);
});

test('a recovered journal entry uses its actual catalog text',t=>{
  const f=fixture(t,{journalIds:['naev']});f.ui.renderJournal(f.model,catalog);
  assert.ok(f.panel.textContent.includes('Vigia Naev'));
  assert.ok(f.panel.textContent.includes(catalog.JOURNAL.find(row=>row.id==='naev').text));
});

test('starting with a saved incursion requires an explicit replacement confirmation',t=>{
  const f=fixture(t);f.hub({canContinue:true});f.button('start').click();
  assert.equal(f.ui.view,'confirm');assert.equal(f.calls.started,0);
});

test('confirmed replacement invokes start once and leaves no visible input surface',async t=>{
  const f=fixture(t);f.hub({canContinue:true});f.button('start').click();f.button('replace').click();await flush();
  assert.equal(f.calls.started,1);assert.equal(f.panel.hidden,true);assert.equal(f.panel.inert,true);assert.equal(f.ui.view,'');
});

test('manual prologue reaches completion without an automatic timer or a skip flag',t=>{
  const f=fixture(t);let result=null;f.ui.showPrologue({onComplete:value=>{result=value;}});
  for(let n=0;n<PROLOGUE.length;n++)f.button('story-next').click();
  assert.deepEqual(result,{skipped:false,replay:false});assert.equal(f.panel.hidden,true);
});

test('the prologue can be skipped and identifies a replay',t=>{
  const f=fixture(t);let result=null;f.ui.showPrologue({replay:true,onComplete:value=>{result=value;}});
  f.button('back').click();assert.deepEqual(result,{skipped:true,replay:true});assert.equal(f.panel.inert,true);
});

test('ending presents canonical narrative and the real settled essence amount',t=>{
  const f=fixture(t);f.ui.showEnding({catalog,profile:{...f.model,maxCorruption:5},state:{kills:167},earned:120});
  assert.ok(f.panel.textContent.includes(catalog.CAMPAIGN.ending.text));assert.ok(f.panel.textContent.includes('120 Essências'));
  assert.ok(f.panel.textContent.includes('Corrupção desperta'));
});

test('ending exposes project credits',t=>{
  const f=fixture(t);f.ui.showEnding({catalog,profile:f.model,state:{kills:167}});f.button('credits').click();
  assert.equal(f.ui.view,'credits');assert.ok(f.panel.textContent.includes('Emídio Nogueira'));
});

test('credits opened from the ending return through that ending callback',t=>{
  const f=fixture(t);let ended=0;f.ui.showEnding({catalog,profile:f.model,onHub:()=>ended++});
  f.button('credits').click();f.button('back').click();assert.equal(ended,1);assert.equal(f.panel.hidden,true);
});

test('programmatic close hides and makes the surface inert without invoking onClose',t=>{
  const f=fixture(t);f.hub();f.ui.close();assert.equal(f.calls.closed,0);assert.equal(f.panel.hidden,true);
  assert.equal(f.panel.inert,true);assert.equal(f.panel.attrs.inert,'');
});

test('destroy removes listeners and content, preserving a caller-provided root',t=>{
  const f=fixture(t);f.hub();f.ui.destroy();
  assert.equal(f.panel.hidden,true);assert.equal(f.panel.inert,true);assert.equal(f.panel.children.length,0);
  assert.equal(f.panel.listeners.keydown.length,0);assert.equal(f.panel.isConnected,true);
});
