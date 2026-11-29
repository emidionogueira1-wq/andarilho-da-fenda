import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {drawCampaignHero,drawCampaignBoss,drawHazards,drawCampaignObjective,drawCampaignProjectile,drawHeroCastGround,drawClassWeapon,campaignFrameIndex} from '../campaign-renderer.mjs';
import {sampleHeroAction} from '../animation.mjs';
import {CLASSES,PALETTES} from '../campaign.mjs';

// Record Canvas calls to catch invalid geometry before it can abort a game frame.
class Canvas {
  constructor(){this.calls=[];this.stack=[];this.globalAlpha=1;this.filter='none';}
  save(){this.stack.push({globalAlpha:this.globalAlpha,filter:this.filter});}
  restore(){assert.ok(this.stack.length,'balanced Canvas saves');Object.assign(this,this.stack.pop());}
  measureText(text){return {width:String(text).length*8};}
  createRadialGradient(...args){this.record('gradient',args);return {addColorStop(at){assert.ok(at>=0&&at<=1);}};}
  record(name,args){for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value),`${name} requires finite geometry`);this.calls.push([name,...args]);}
}
for(const method of ['translate','scale','rotate','beginPath','closePath','arc','ellipse','moveTo','lineTo','bezierCurveTo','quadraticCurveTo','fill','stroke','fillRect','drawImage','fillText']){
  Canvas.prototype[method]=function(...args){this.record(method,args);};
}
const manifest=()=>JSON.parse(readFileSync(new URL('../assets/hero-campaign.json',import.meta.url),'utf8'));

test('campaign atlases have complete frames, valid anchors and a constant anatomical scale',()=>{
  for(const gender of ['male','female']){
    const atlas=manifest().atlases[gender];assert.equal(atlas.frames.length,20);assert.ok(atlas.referenceHeight>100);
    for(const frame of atlas.frames){
      const [x,y,w,h]=frame.rect;assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=atlas.width&&y+h<=atlas.height);
      assert.ok(frame.anchorX>=0&&frame.anchorX<=w&&frame.footY>=0&&frame.footY<=h);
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
    assert.equal(c.stack.length,0);assert.equal(c.globalAlpha,1);assert.equal(c.calls.filter(row=>row[0]==='drawImage').length,1);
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
    assert.ok(blits.length<=3);assert.equal(blits.length,reducedMotion?1:1+action.afterimages.length);
    for(const blit of blits)assert.deepEqual(blit.slice(2,6),meta.atlases[gender].frames[action.campaignIndex].rect);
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
