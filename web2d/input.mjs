/** Browser input for the illustrated pilot. No gameplay simulation lives here.
 * toWorld receives clientX, clientY and returns {x,y} in logical world units.
 * Optional setPlayerPosition({x,y,z}) enables right-stick aim around the hero.
 * Menus are identified by [data-input-surface] and respect their hidden attribute.
 */
export const DEADZONE = 0.18;
const KEY_ACTIONS = new Map([
  ['KeyJ','attack'],['Space','jump'],['ShiftLeft','dash'],['ShiftRight','dash'],
  ['KeyE','special'],['KeyR','lightning'],['KeyT','ultimate'],['KeyQ','heal'],['KeyC','shadow'],['KeyF','interact'],
]);
const EMPTY = Object.freeze({moveX:0,moveY:0,aimX:0,aimY:0,pointerActive:false,
  attackPressed:false,attackHeld:false,jumpPressed:false,dashPressed:false,
  blockHeld:false,specialPressed:false,lightningPressed:false,ultimatePressed:false,healPressed:false,shadowPressed:false,interactPressed:false});
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
export function radialDeadzone(x=0,y=0,deadzone=DEADZONE) {
  const magnitude = Math.hypot(x,y);
  if (!Number.isFinite(magnitude) || magnitude <= deadzone) return {x:0,y:0};
  const power = clamp((magnitude-deadzone)/(1-deadzone),0,1);
  return {x:x/magnitude*power,y:y/magnitude*power};
}
const buttonDown = button => typeof button === 'number' ? button > .5 : !!button && (button.pressed || button.value > .5);
const editing = target => !!target?.closest?.('input,textarea,select,[contenteditable="true"]');

export class InputController {
  constructor(canvas,toWorld) {
    if (!canvas?.addEventListener) throw new TypeError('InputController requires a canvas element.');
    this.canvas=canvas; this.toWorld=toWorld;
    this.onPause=null; this.onInteract=null;
    this.keys=new Set(); this.mouse=new Set(); this.edges=new Set();
    this.pointer={x:0,y:0}; this.pointerClient=null; this.pointerActive=false;
    this.playerPosition=null; this.lastDevice='keyboard'; this.touchSource=null;
    this.padIndex=null; this.padButtons=[]; this.padMove={x:0,y:0}; this.padAim={x:0,y:0};
    this._padInhibited=false; this._destroyed=false; this._listeners=[];
    this._menuDirection=''; this._menuRepeat=0; this._lastSurface=null;
    this._listen(window,'keydown',event=>this._keyDown(event));
    this._listen(window,'keyup',event=>this._keyUp(event));
    this._listen(canvas,'pointermove',event=>this._pointerMove(event),{passive:true});
    this._listen(canvas,'pointerdown',event=>this._pointerDown(event));
    this._listen(window,'pointerup',event=>{if(event.pointerType!=='touch')this.mouse.delete(event.button);});
    this._listen(canvas,'pointercancel',()=>this.clear());
    this._listen(canvas,'contextmenu',event=>event.preventDefault());
    this._listen(window,'blur',()=>this.clear());
    this._listen(window,'focus',()=>this.clear());
    this._listen(document,'visibilitychange',()=>{if(document.hidden)this.clear();});
    this._listen(window,'gamepaddisconnected',event=>{
      if(event.gamepad.index===this.padIndex){this.padIndex=null;this.padButtons=[];this.padMove={x:0,y:0};this.padAim={x:0,y:0};this.edges.clear();}
    });
    const poll=now=>{if(this._destroyed)return;this._pollGamepad(now);this._raf=requestAnimationFrame(poll);};
    this._raf=requestAnimationFrame(poll);
  }
  _listen(target,type,handler,options) {
    target.addEventListener(type,handler,options);
    this._listeners.push(()=>target.removeEventListener(type,handler,options));
  }
  _surface() {
    return Array.from(document.querySelectorAll('[data-input-surface]:not([hidden])'))
      .filter(node=>!node.closest('details:not([open])') && node.getClientRects().length && getComputedStyle(node).visibility!=='hidden').at(-1)||null;
  }
  _queue(action) {
    this.edges.add(action);
    if(action==='interact')this.onInteract?.();
  }
  _gesture() {
    window.dispatchEvent(new CustomEvent('rift:input-gesture',{detail:{device:this.lastDevice}}));
  }
  _keyDown(event) {
    const surface=this._surface();
    if(event.isComposing || event.ctrlKey || event.metaKey || event.altKey)return;
    const pause=event.code==='Escape'||event.code==='KeyP'||(event.code==='Tab'&&!surface);
    if(pause&&!event.repeat&&!editing(event.target)){
      event.preventDefault(); this.clear();
      if(surface && surface.id!=='pause-panel' && surface.id!=='title-screen')this._back(surface);
      else this.onPause?.();
      return;
    }
    if(surface || editing(event.target))return;
    const used=/^(Key[WASDJKCEQFRT]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/.test(event.code);
    if(!used)return;
    event.preventDefault(); this.lastDevice='keyboard';
    // J explicitly selects directional keyboard combat. An earlier mouse
    // hover must not keep every subsequent sword stroke aimed at that spot.
    // WASD and ability keys still work together with deliberate mouse aiming.
    if(event.code==='KeyJ')this.pointerActive=false;
    const wasDown=this.keys.has(event.code); this.keys.add(event.code);
    if(!wasDown&&KEY_ACTIONS.has(event.code))this._queue(KEY_ACTIONS.get(event.code));
  }
  _keyUp(event) {this.keys.delete(event.code);}
  _world(clientX,clientY) {
    let point;
    try{point=this.toWorld?.(clientX,clientY);}catch{}
    if(Number.isFinite(point?.x)&&Number.isFinite(point?.y))return point;
    const rect=this.canvas.getBoundingClientRect();
    return {x:(clientX-rect.left)/Math.max(1,rect.width)*1600,y:(clientY-rect.top)/Math.max(1,rect.height)*1000};
  }
  _pointerMove(event) {
    if(event.pointerType==='touch'||this._surface())return;
    this.pointerClient={x:event.clientX,y:event.clientY};
    this.pointer=this._world(event.clientX,event.clientY);
    this.pointerActive=true; this.lastDevice='mouse';
  }
  _pointerDown(event) {
    // Touch combat has dedicated controls. A finger on the scene must not
    // become a mouse target or a second, accidental sword strike.
    if(event.pointerType==='touch'||this._surface())return;
    if(event.button!==0&&event.button!==2)return;
    event.preventDefault(); this.canvas.focus({preventScroll:true});
    this._pointerMove(event);
    if(event.button===0&&!this.mouse.has(0))this._queue('attack');
    this.mouse.add(event.button);
  }
  setPlayerPosition(position) {
    if(Number.isFinite(position?.x)&&Number.isFinite(position?.y))this.playerPosition={x:position.x,y:position.y,z:position.z||0};
  }
  setTouchSource(source) {
    this.touchSource?.clear?.();
    this.touchSource=source&&typeof source.read==='function'?source:null;
  }
  _pollGamepad(now) {
    if(document.hidden)return;
    let pads=[];
    try{pads=Array.from(navigator.getGamepads?.()||[]).filter(p=>p?.connected);}catch{return;}
    if(!pads.length){this.padMove={x:0,y:0};this.padAim={x:0,y:0};this.padButtons=[];return;}
    let pad=pads.find(p=>p.index===this.padIndex);
    const active=pads.find(p=>p.buttons.some(buttonDown)||p.axes.some(axis=>Math.abs(axis)>.28));
    if(active && (!pad || (active.index!==pad.index&&!pad.buttons.some(buttonDown)&&!pad.axes.some(axis=>Math.abs(axis)>.28))))pad=active;
    pad ||= pads[0];
    if(pad.index!==this.padIndex){this.padIndex=pad.index;this.padButtons=[];this.edges.clear();}
    const down=Array.from(pad.buttons,buttonDown);
    const pressed=index=>!!down[index]&&!this.padButtons[index];
    const move=radialDeadzone(pad.axes[0],pad.axes[1]);
    const aim=radialDeadzone(pad.axes[2],pad.axes[3]);
    const surface=this._surface();
    if(surface!==this._lastSurface){this.edges.clear();this.keys.clear();this.mouse.clear();this._lastSurface=surface;this._menuDirection='';}
    if(this._padInhibited){
      if(!down.some(Boolean))this._padInhibited=false;
      this.padButtons=down;this.padMove={x:0,y:0};this.padAim={x:0,y:0};return;
    }
    if(Math.hypot(move.x,move.y)>.1||Math.hypot(aim.x,aim.y)>.1||down.some((v,i)=>v&&!this.padButtons[i])){
      this.lastDevice='gamepad';this.pointerActive=false;
      if(down.some((v,i)=>v&&!this.padButtons[i]))this._gesture();
    }
    if(surface){
      this.padMove={x:0,y:0};this.padAim={x:0,y:0};
      this._navigateMenu(surface,down,move,pressed,now);
    }else{
      this.padMove=move;this.padAim=aim;
      for(const [index,action] of [[0,'jump'],[1,'dash'],[2,'attack'],[3,'special'],[5,'heal'],[7,'lightning'],[11,'ultimate'],[12,'interact'],[13,'shadow']]){
        if(pressed(index))this._queue(action);
      }
      if(pressed(9)){this.clear();this.onPause?.();}
    }
    this.padButtons=down;
  }
  _focusable(surface) {
    return Array.from(surface.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]'))
      .filter(el=>!el.hidden&&el.getClientRects().length);
  }
  _navigateMenu(surface,down,move,pressed,now) {
    const controls=this._focusable(surface);
    if(!controls.length)return;
    if(!surface.contains(document.activeElement)){
      const preferred=surface.querySelector('[data-default-focus]:not(:disabled)');
      (preferred||controls[0]).focus({preventScroll:true});
    }
    let direction='';
    if(down[12]||move.y<-.42)direction='up';
    else if(down[13]||move.y>.42)direction='down';
    else if(down[14]||move.x<-.42)direction='left';
    else if(down[15]||move.x>.42)direction='right';
    if(direction&&(direction!==this._menuDirection||now>=this._menuRepeat)){
      const fresh=direction!==this._menuDirection;
      const focused=document.activeElement;
      if(focused?.matches('input[type="range"]')&&(direction==='left'||direction==='right')){
        const min=Number(focused.min)||0,max=Number(focused.max)||1;
        focused.value=String(clamp(Number(focused.value)+(direction==='right'?1:-1)*(max-min)*.05,min,max));
        focused.dispatchEvent(new Event('input',{bubbles:true}));
        focused.dispatchEvent(new Event('change',{bubbles:true}));
      }else this._moveFocus(controls,focused,direction);
      this._menuRepeat=now+(fresh?330:140);
    }
    this._menuDirection=direction;
    if(pressed(0))document.activeElement?.click?.();
    if(pressed(1))this._back(surface);
    if(pressed(9)){
      if(surface.id==='title-screen')surface.querySelector('#start-button:not(:disabled)')?.click();
      else this._back(surface);
    }
  }
  _moveFocus(controls,focused,direction) {
    const rect=focused?.getBoundingClientRect?.();
    if(!rect){controls[0].focus();return;}
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const horizontal=direction==='left'||direction==='right';
    const sign=direction==='left'||direction==='up'?-1:1;
    const candidates=controls.filter(el=>el!==focused).map(el=>{
      const r=el.getBoundingClientRect(),dx=r.left+r.width/2-x,dy=r.top+r.height/2-y;
      return {el,primary:(horizontal?dx:dy)*sign,cross:Math.abs(horizontal?dy:dx)};
    }).filter(row=>row.primary>4).sort((a,b)=>(a.primary+a.cross*2.1)-(b.primary+b.cross*2.1));
    const index=controls.indexOf(focused);
    const next=candidates[0]?.el||controls[(index+sign+controls.length)%controls.length];
    next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  _back(surface) {
    if(surface.id==='blessing-panel')return;
    const button=surface.querySelector('[data-gamepad-back]:not(:disabled)');
    if(button)button.click();else this.onPause?.();
  }
  read() {
    if(this._surface()||document.hidden){this.edges.clear();this.touchSource?.clear?.();return {...EMPTY};}
    const touch=this.touchSource?.read()||EMPTY;
    const touchActions=['attackPressed','attackHeld','jumpPressed','dashPressed','blockHeld','specialPressed','lightningPressed','ultimatePressed','healPressed','shadowPressed','interactPressed'];
    const touchMoveX=Number.isFinite(touch.moveX)?clamp(touch.moveX,-1,1):0;
    const touchMoveY=Number.isFinite(touch.moveY)?clamp(touch.moveY,-1,1):0;
    const touchAim=touch.aimDirection;
    const hasTouchAim=!!touch.aimActive&&Number.isFinite(touchAim?.x)&&Number.isFinite(touchAim?.y)&&Math.hypot(touchAim.x,touchAim.y)>.08;
    if(Math.hypot(touchMoveX,touchMoveY)>.01||hasTouchAim||touchActions.some(key=>touch[key])){
      this.lastDevice='touch';this.pointerActive=false;
    }
    const keyX=Number(this.keys.has('KeyD')||this.keys.has('ArrowRight'))-Number(this.keys.has('KeyA')||this.keys.has('ArrowLeft'));
    const keyY=Number(this.keys.has('KeyS')||this.keys.has('ArrowDown'))-Number(this.keys.has('KeyW')||this.keys.has('ArrowUp'));
    let moveX=keyX+this.padMove.x+touchMoveX,moveY=keyY+this.padMove.y+touchMoveY;
    const length=Math.hypot(moveX,moveY);if(length>1){moveX/=length;moveY/=length;}
    let pointerActive=this.pointerActive&&this.lastDevice!=='gamepad';
    // The screen cursor stays put while the camera follows the character.
    // Resolve its world position each read, not only on pointermove events.
    if(pointerActive&&this.pointerClient)this.pointer=this._world(this.pointerClient.x,this.pointerClient.y);
    let aimX=this.pointer.x,aimY=this.pointer.y;
    if(this.playerPosition&&Math.hypot(this.padAim.x,this.padAim.y)>.1){
      aimX=this.playerPosition.x+this.padAim.x*800;aimY=this.playerPosition.y+this.padAim.y*800;pointerActive=true;
    }
    if(this.playerPosition&&hasTouchAim){
      const magnitude=Math.hypot(touchAim.x,touchAim.y);
      aimX=this.playerPosition.x+touchAim.x/magnitude*800;
      aimY=this.playerPosition.y+touchAim.y/magnitude*800;pointerActive=true;
    }
    const padActive=!this._padInhibited;
    const result={moveX,moveY,aimX,aimY,pointerActive,
      attackPressed:this.edges.has('attack'),attackHeld:this.keys.has('KeyJ')||this.mouse.has(0)||(padActive&&!!this.padButtons[2]),
      jumpPressed:this.edges.has('jump'),dashPressed:this.edges.has('dash'),
      blockHeld:this.keys.has('KeyK')||this.mouse.has(2)||(padActive&&(!!this.padButtons[4]||!!this.padButtons[6])),
      specialPressed:this.edges.has('special'),lightningPressed:this.edges.has('lightning'),ultimatePressed:this.edges.has('ultimate'),healPressed:this.edges.has('heal'),
      shadowPressed:this.edges.has('shadow'),interactPressed:this.edges.has('interact')};
    for(const key of touchActions)result[key]=!!(result[key]||touch[key]);
    this.edges.clear();return result;
  }
  clear() {
    this.keys.clear();this.mouse.clear();this.edges.clear();this.pointerActive=false;
    this.padMove={x:0,y:0};this.padAim={x:0,y:0};this.padButtons=[];this._padInhibited=true;
    this.touchSource?.clear?.();
  }
  destroy() {
    this._destroyed=true;cancelAnimationFrame(this._raf);this._listeners.splice(0).forEach(remove=>remove());this.clear();
  }
}
