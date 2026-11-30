import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {drawCampaignHero,drawCampaignBoss,drawHazards,drawCampaignObjective,drawCampaignProjectile,drawHeroCastGround,drawClassWeapon,campaignFrameIndex} from '../campaign-renderer.mjs';
import {sampleHeroAction} from '../animation.mjs';
import {sampleSwordArm} from '../sword-rig.mjs';
import {CLASSES,PALETTES} from '../campaign.mjs';

// Record Canvas calls to catch invalid geometry before it can abort a game frame.
class Canvas {
  constructor(){this.calls=[];this.records=[];this.stack=[];this.globalAlpha=1;this.filter='none';
    this.globalCompositeOperation='source-over';this.transform=[1,0,0,1,0,0];this.clipDepth=0;}
  save(){this.stack.push({globalAlpha:this.globalAlpha,filter:this.filter,globalCompositeOperation:this.globalCompositeOperation,
    transform:[...this.transform],clipDepth:this.clipDepth});}
  restore(){assert.ok(this.stack.length,'balanced Canvas saves');Object.assign(this,this.stack.pop());}
  measureText(text){return {width:String(text).length*8};}
  createRadialGradient(...args){this.record('gradient',args);return {addColorStop(at){assert.ok(at>=0&&at<=1);}};}
  record(name,args){for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value),`${name} requires finite geometry`);
    this.calls.push([name,...args]);this.records.push({name,args,transform:[...this.transform],clipDepth:this.clipDepth,
      alpha:this.globalAlpha,composite:this.globalCompositeOperation});}
  multiply([a,b,c,d,e,f]){const [aa,bb,cc,dd,ee,ff]=this.transform;
    this.transform=[aa*a+cc*b,bb*a+dd*b,aa*c+cc*d,bb*c+dd*d,aa*e+cc*f+ee,bb*e+dd*f+ff];}
  translate(x,y){this.multiply([1,0,0,1,x,y]);this.record('translate',[x,y]);}
  scale(x,y){this.multiply([x,0,0,y,0,0]);this.record('scale',[x,y]);}
  rotate(angle){const c=Math.cos(angle),s=Math.sin(angle);this.multiply([c,s,-s,c,0,0]);this.record('rotate',[angle]);}
  setTransform(...matrix){this.transform=[...matrix];this.record('setTransform',matrix);}
  getTransform(){const [a,b,c,d,e,f]=this.transform;return {a,b,c,d,e,f};}
  clip(...args){this.clipDepth++;this.record('clip',args);}
}
for(const method of ['beginPath','closePath','arc','ellipse','moveTo','lineTo','bezierCurveTo','quadraticCurveTo','fill','stroke','fillRect','clearRect','drawImage','fillText']){
  Canvas.prototype[method]=function(...args){this.record(method,args);};
}
const manifest=()=>JSON.parse(readFileSync(new URL('../assets/hero-campaign.json',import.meta.url),'utf8'));
const insidePolygon=([x,y],points)=>{
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [xi,yi]=points[i],[xj,yj]=points[j];
    if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
  }
  return inside;
};

test('campaign atlases have complete frames, valid anchors and a constant anatomical scale',()=>{
  for(const gender of ['male','female']){
    const atlas=manifest().atlases[gender];assert.equal(atlas.frames.length,20);assert.ok(atlas.referenceHeight>100);
    for(const frame of atlas.frames){
      const [x,y,w,h]=frame.rect;assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=atlas.width&&y+h<=atlas.height);
      assert.ok(frame.anchorX>=0&&frame.anchorX<=w&&frame.footY>=0&&frame.footY<=h);
      assert.ok(frame.handX>=0&&frame.handX<=w&&frame.handY>=0&&frame.handY<=h);
      if([8,9,12,13,14,15].includes(frame.index)){
        assert.equal(frame.handApproximate,false,'combat grip sockets are calibrated');
        assert.ok(frame.gripMask?.length>=3,'idle, guard and combat poses have foreground-hand masks');
        assert.ok(frame.gripMask.every(([px,py])=>px>=0&&py>=0&&px<=w&&py<=h),'hand mask stays inside its source frame');
        assert.ok(insidePolygon([frame.handX,frame.handY],frame.gripMask),'the grip lies inside the restored palm');
      }
    }
  }
});

test('all six weapons, two bodies and three palettes render every animation phase without mutating actors',()=>{
  const meta=manifest(),images={male:new Map(),female:new Map()};
  for(const gender of Object.keys(images))for(const p of PALETTES)images[gender].set(p.id,{width:meta.atlases[gender].width,height:meta.atlases[gender].height});
  const poses=[...Array.from({length:8},(_,frameIndex)=>({source:'animation',clip:'hero_run',frameIndex,mirror:1})),
    ...Array.from({length:4},(_,frameIndex)=>({source:'animation',clip:'hero_jump',frameIndex,mirror:-1})),
    ...Array.from({length:12},(_,index)=>({source:'legacy',index,mirror:1}))];
  const actor=Object.freeze({x:700,y:1000,z:70,attackTimer:.2,attackElapsed:.15,attackDuration:.4,anim:'attack',furyTimer:3});
  for(const gender of ['male','female'])for(const cls of CLASSES)for(const pal of PALETTES)for(const pose of poses){
    const c=new Canvas();assert.equal(drawCampaignHero(c,actor,pose,{gender,classId:cls.id,paletteId:pal.id},{manifest:meta,images,time:2}),true);
    assert.equal(c.stack.length,0);assert.equal(c.globalAlpha,1);
    assert.equal(c.calls.filter(row=>row[0]==='drawImage').length,cls.weapon==='sword'?2:1);
  }
});

test('hazard warnings mark the exact damaging radius and drawing never advances their timer',()=>{
  const warning=Object.freeze({x:600,y:800,z:0,radius:90,state:'warning',timer:.6,windup:1,color:'#ffae6b'});
  const c=new Canvas();drawHazards(c,[warning],4);
  assert.ok(c.calls.some(row=>row[0]==='arc'&&row[3]===90));assert.equal(warning.timer,.6);assert.equal(c.stack.length,0);
  const inactive=new Canvas();drawHazards(inactive,[{...warning,state:'idle'}],4);assert.equal(inactive.calls.length,0);
});

test('new interactables and class projectiles retain Canvas state and finite coordinates',()=>{
  for(const type of ['valve','rune','key','rescue','artifact']){
    const target=Object.freeze({id:'rune_moon',type,name:'Memória',x:300,y:700,z:0,active:true,complete:false,order:0});
    const c=new Canvas();assert.equal(drawCampaignObjective(c,target,2,{selected:true}),true);assert.equal(c.stack.length,0);assert.equal(c.globalAlpha,1);
  }
  for(const type of ['arrow','orb']){
    const c=new Canvas();assert.equal(drawCampaignProjectile(c,Object.freeze({type,x:300,y:700,z:42,vx:700,vy:10,radius:12,color:'#ff8c7d',element:'fire'}),2),true);assert.equal(c.stack.length,0);
  }
});

test('every new boss uses its own complete atlas row for preparation, impact and injury',()=>{
  const meta=JSON.parse(readFileSync(new URL('../assets/boss-campaign.json',import.meta.url),'utf8'));
  assert.equal(meta.frames.length,16);
  for(const [bossId,row]of Object.entries(meta.rows))for(const [column,state]of ['idle','windup','attack','stunned'].entries()){
    const c=new Canvas(),frame=meta.frames[row*4+column];
    const [x,y,w,h]=frame.rect;assert.ok(x>=0&&y>=0&&x+w<=meta.width&&y+h<=meta.height);
    const actor=Object.freeze({bossId,state,x:1600,y:570,z:137.5,phase:2,hurtTimer:0});
    assert.equal(drawCampaignBoss(c,actor,{mirror:-1},{manifest:meta,image:{},time:1}),true);
    assert.equal(c.stack.length,0);assert.equal(c.filter,'none');
    assert.deepEqual(c.calls.find(call=>call[0]==='drawImage').slice(2,6),frame.rect);
  }
});

test('cast frames use the engine release phase for every class, body and reduced-motion setting',()=>{
  const meta=manifest(),images={male:new Map([['eclipse',{}]]),female:new Map([['eclipse',{}]])};
  const pose={source:'legacy',index:8,mirror:-1};
  for(const gender of ['male','female'])for(const cls of CLASSES)for(const reducedMotion of [false,true])for(const attackKind of ['special','lightning','ultimate'])for(const elapsed of [.01,.241,.46]){
    const actor=Object.freeze({x:700,y:900,z:20,classId:cls.id,anim:'cast',attackKind,attackTimer:.52-elapsed,attackElapsed:elapsed,
      attackDuration:.52,attackReleaseAt:.24,attackFacing:Object.freeze({x:-1,y:0}),attackSerial:7,furyTimer:elapsed>=.24?6:0});
    const state=Object.freeze({gender,classId:cls.id,paletteId:'eclipse',time:3});
    const c=new Canvas(),action=sampleHeroAction(actor,{reducedMotion});
    assert.equal(drawCampaignHero(c,actor,pose,state,{manifest:meta,images,time:99,reducedMotion}),true);
    assert.equal(c.stack.length,0);assert.equal(c.globalAlpha,1);
    const blits=c.calls.filter(call=>call[0]==='drawImage');
    if(cls.weapon==='sword'){
      const atlas=meta.atlases[gender],source=atlas.frames[atlas.swordArmRig.sourceFrame];
      assert.equal(blits.length,5,'one torso, cape underlay, upper arm, forearm and foreground hand');
      for(const index of [0,2,3,4])assert.deepEqual(blits[index].slice(2,6),source.rect,
        'the continuous sword arm uses one source illustration through the action');
    }else{
      const expectedFrames=action.poseLayers.map(layer=>meta.atlases[gender].frames[layer.campaignIndex].rect);
      const expected=Array.from({length:1+action.afterimages.length},()=>expectedFrames).flat();
      assert.deepEqual(blits.map(blit=>blit.slice(2,6)),expected);
    }
  }
  assert.equal(campaignFrameIndex({...pose,campaignIndex:9}),9);
});

test('bow string releases the held arrow exactly with the projectile release',()=>{
  const actor={classId:'ranger',attackKind:'special',attackTimer:.3,attackDuration:.44,attackReleaseAt:.16,attackElapsed:.159};
  const before=new Canvas(),after=new Canvas();
  drawClassWeapon(before,'bow',PALETTES[0],{action:sampleHeroAction(actor)});
  drawClassWeapon(after,'bow',PALETTES[0],{action:sampleHeroAction({...actor,attackElapsed:.16,attackReleased:true})});
  assert.ok(before.calls.some(row=>row[0]==='lineTo'&&row[1]===42&&row[2]===-6));
  assert.ok(!after.calls.some(row=>row[0]==='lineTo'&&row[1]===42&&row[2]===-6));
  assert.equal(before.stack.length,0);assert.equal(after.stack.length,0);
});

test('Furia activation ground marks stay local, never pretend to be a damage area and stop after cancellation',()=>{
  const actor=Object.freeze({x:700,y:900,z:0,classId:'warrior',attackKind:'ultimate',attackTimer:.28,attackDuration:.52,
    attackElapsed:.24,attackReleaseAt:.24,attackFacing:Object.freeze({x:1,y:0})});
  const c=new Canvas();assert.equal(drawHeroCastGround(c,actor,{classId:'warrior',time:2}),true);
  assert.equal(c.calls.some(row=>row[0]==='fill'),false);
  assert.ok(c.calls.filter(row=>row[0]==='ellipse').every(row=>row[3]<=27&&row[4]<=10));
  assert.equal(c.stack.length,0);assert.equal(c.globalAlpha,1);
  const canceled=new Canvas();assert.equal(drawHeroCastGround(canceled,{...actor,dashTimer:.1},{classId:'warrior'}),false);assert.equal(canceled.calls.length,0);
});

test('paused presentation uses simulation time and previews cannot inherit a combat pose or aura',()=>{
  const meta=manifest(),images={male:new Map([['eclipse',{}]])},pose={source:'legacy',index:9,mirror:1};
  const actor=Object.freeze({x:700,y:900,z:0,classId:'warlock',anim:'cast',attackKind:'ultimate',attackTimer:.28,attackDuration:.52,
    attackElapsed:.24,attackReleaseAt:.24,furyTimer:6,hurtTimer:.2});
  const state={gender:'male',classId:'warlock',paletteId:'eclipse',time:3},a=new Canvas(),b=new Canvas();
  drawCampaignHero(a,actor,pose,state,{manifest:meta,images,time:9});drawCampaignHero(b,actor,pose,state,{manifest:meta,images,time:30});
  assert.deepEqual(a.calls,b.calls);
  const preview=new Canvas();drawCampaignHero(preview,actor,pose,state,{manifest:meta,images,preview:true,reducedMotion:true});
  const blits=preview.calls.filter(row=>row[0]==='drawImage');assert.equal(blits.length,1);assert.deepEqual(blits[0].slice(2,6),meta.atlases.male.frames[8].rect);
  assert.equal(preview.stack.length,0);
});

test('the original foreground hand occludes the sword in its body transform and source frame',()=>{
  const meta=manifest(),images={male:new Map([['eclipse',{}]]),female:new Map([['eclipse',{}]])};
  const actor=Object.freeze({x:700,y:900,z:20,anim:'idle',attackTimer:0});
  for(const gender of ['male','female'])for(const mirror of [-1,1])for(const index of [8,12,13,14,15]){
    const c=new Canvas(),state={gender,classId:'warrior',paletteId:'eclipse',time:0};
    drawCampaignHero(c,actor,{campaignIndex:index,mirror},state,{manifest:meta,images});
    const blits=c.records.filter(record=>record.name==='drawImage');
    assert.equal(blits.length,2);
    const [body,hand]=blits;
    assert.deepEqual(body.args,hand.args,'the hand is restored from the exact original body frame');
    assert.deepEqual(body.args.slice(1,5),meta.atlases[gender].frames[index].rect);
    assert.deepEqual(body.transform,hand.transform,'weapon rotation and grip offset cannot move the restored hand');
    assert.equal(body.clipDepth,0);assert.equal(hand.clipDepth,1);
    const bodyAt=c.records.indexOf(body),handAt=c.records.indexOf(hand);
    assert.ok(c.records.slice(bodyAt+1,handAt).some(record=>record.name==='fill'),'weapon is painted before the hand');
    assert.equal(c.stack.length,0);assert.equal(c.clipDepth,0);assert.equal(c.globalAlpha,1);
    assert.deepEqual(c.transform,[1,0,0,1,0,0]);
  }
});

test('the articulated sword and its foreground fingers share the solved hand through all three strikes',()=>{
  const meta=manifest(),images={male:new Map([['eclipse',{}]]),female:new Map([['eclipse',{}]])};
  const transformPoint=([a,b,c,d,e,f],[x,y])=>[a*x+c*y+e,b*x+d*y+f];
  const closePoint=(actual,expected)=>assert.ok(Math.hypot(actual[0]-expected[0],actual[1]-expected[1])<1e-8,
    `grip detached: ${actual} instead of ${expected}`);
  for(const gender of ['male','female'])for(const mirror of [-1,1])for(const combo of [1,2,3]){
    const release=[0,.09,.11,.15][combo],duration=[0,.32,.36,.45][combo];
    for(const elapsed of [release-.015,release,duration-.01]){
      const actor=Object.freeze({x:700,y:900,z:20,classId:'warrior',anim:'attack',attackKind:'sword',combo,
        attackTimer:duration-elapsed,attackElapsed:elapsed,attackDuration:duration,attackReleaseAt:release,
        attackFacing:Object.freeze({x:mirror,y:0}),attackReleased:elapsed>=release});
      const state=Object.freeze({gender,classId:'warrior',paletteId:'eclipse',time:elapsed}),snapshot=JSON.stringify(actor);
      const c=new Canvas();drawCampaignHero(c,actor,{mirror},state,{manifest:meta,images});
      const blits=c.records.filter(record=>record.name==='drawImage');assert.equal(blits.length,5);
      const [body,,upper,forearm,hand]=blits;
      const atlas=meta.atlases[gender],rig=atlas.swordArmRig,source=atlas.frames[rig.sourceFrame],factor=165/atlas.referenceHeight;
      const arm=sampleSwordArm(sampleHeroAction(actor),rig,{combo});
      const local=p=>[(p[0]-source.anchorX)*factor,(p[1]-source.footY)*factor];
      assert.ok(c.records.some(record=>record.name==='clip'&&record.args[0]==='evenodd'),'the old source arm is excluded from the torso');
      assert.deepEqual(forearm.args,hand.args,'the mask restores original fingers from the same source frame');
      assert.deepEqual(forearm.transform,hand.transform,'the fingers follow the forearm instead of the blade rotation');
      assert.equal(upper.clipDepth,1);assert.equal(forearm.clipDepth,1);assert.equal(hand.clipDepth,1);
      const between=c.records.slice(c.records.indexOf(forearm)+1,c.records.indexOf(hand));
      const socket=between.find(record=>record.name==='translate');assert.ok(socket,'the weapon has its own grip translation');
      const expectedGrip=transformPoint(body.transform,local(arm.hand));
      closePoint(transformPoint(socket.transform,[0,0]),expectedGrip);
      closePoint(transformPoint(hand.transform,local(rig.hand)),expectedGrip);
      assert.ok(between.some(record=>record.name==='fill'),'the blade is drawn before restoring the fingers');
      assert.equal(JSON.stringify(actor),snapshot);assert.equal(c.stack.length,0);assert.equal(c.clipDepth,0);
      assert.equal(c.globalAlpha,1);assert.deepEqual(c.transform,[1,0,0,1,0,0]);
    }
  }
});

test('blended and translucent sword poses keep the hand opaque inside isolated assemblies',t=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'OffscreenCanvas'),surfaces=[];
  class Surface {
    constructor(width,height){this.width=width;this.height=height;this.context=new Canvas();this.context.canvas=this;surfaces.push(this);}
    getContext(){return this.context;}
  }
  Object.defineProperty(globalThis,'OffscreenCanvas',{configurable:true,writable:true,value:Surface});
  t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'OffscreenCanvas',descriptor);else delete globalThis.OffscreenCanvas;});
  const meta=manifest(),images={male:new Map([['eclipse',{}]])};
  delete meta.atlases.male.swordArmRig; // Compatibility path for an older atlas.
  const actor={x:700,y:900,z:0,classId:'warrior',anim:'attack',attackKind:'sword',combo:1,
    attackDuration:.32,attackTimer:.25,attackElapsed:.07,attackReleaseAt:.09,attackFacing:{x:1,y:0}};
  const state={gender:'male',classId:'warrior',paletteId:'eclipse',time:.07},pose={mirror:-1};
  const c=new Canvas();c.canvas={};
  drawCampaignHero(c,actor,pose,state,{manifest:meta,images,alpha:.6});
  assert.equal(surfaces.length,2);
  const layer=surfaces[0].context,blend=surfaces[1].context;
  const assembled=layer.records.filter(record=>record.name==='drawImage');
  assert.equal(assembled.length,4,'two complete body/hand assemblies');
  assert.ok(assembled.every(record=>record.alpha===1),'partial final opacity never exposes the hilt through a translucent hand');
  for(let i=0;i<assembled.length;i+=2){
    assert.deepEqual(assembled[i].args,assembled[i+1].args);
    assert.deepEqual(assembled[i].transform,assembled[i+1].transform);
    assert.equal(assembled[i+1].clipDepth,1);
  }
  const mixes=blend.records.filter(record=>record.name==='drawImage');
  assert.equal(mixes.length,2);assert.ok(mixes.every(record=>record.composite==='lighter'));
  assert.ok(Math.abs(mixes.reduce((sum,record)=>sum+record.alpha,0)-1)<1e-12,'complete assemblies contribute a normalized opacity');
  assert.equal(c.records.filter(record=>record.name==='drawImage')[0].alpha,.6);
  const previousLayers=layer.records.length;
  drawCampaignHero(c,actor,pose,state,{manifest:meta,images,alpha:.6});
  assert.equal(surfaces.length,2,'same-sized surfaces are reused instead of allocated each animation frame');
  assert.ok(layer.records.slice(previousLayers).some(record=>record.name==='clearRect'),'reused surfaces discard the previous pose');
  for(const context of [c,layer,blend])assert.equal(context.stack.length,0);
  assert.equal(c.globalAlpha,1);assert.equal(c.globalCompositeOperation,'source-over');assert.equal(c.clipDepth,0);

  // A hurt/ghost opacity also needs an opaque hand when no crossfade is active.
  const single=new Canvas();single.canvas={};
  drawCampaignHero(single,{...actor,attackElapsed:.1,attackTimer:.22},pose,state,{manifest:meta,images,alpha:.6});
  assert.equal(surfaces.length,4,'translucent single poses are isolated as well');
  const singleAssembly=surfaces[2].context.records.filter(record=>record.name==='drawImage');
  assert.equal(singleAssembly.length,2);assert.ok(singleAssembly.every(record=>record.alpha===1));
  assert.equal(single.stack.length,0);assert.equal(single.globalAlpha,1);

  const articulated=new Canvas();articulated.canvas={};
  drawCampaignHero(articulated,actor,pose,state,{manifest:manifest(),images,alpha:.6});
  assert.equal(surfaces.length,6);
  const rigAssembly=surfaces[4].context.records.filter(record=>record.name==='drawImage');
  assert.equal(rigAssembly.length,5,'the active rig is one complete assembly');
  assert.ok(rigAssembly.every(record=>record.alpha===1),'the rig hand remains opaque before final hurt/ghost opacity');
  assert.equal(articulated.records.filter(record=>record.name==='drawImage')[0].alpha,.6);
  assert.equal(articulated.stack.length,0);assert.equal(articulated.globalAlpha,1);
});
