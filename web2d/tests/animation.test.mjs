import test from 'node:test';
import assert from 'node:assert/strict';
import { MotionAnimator, sampleHeroAction, sampleEnemyPosture } from '../animation.mjs';
import { Dungeon } from '../engine.mjs';

const manifest = { clips: {
  hero_run: { atlas: 'heroMove', frames: [0,1,2,3,4,5,6,7], stride: 128 },
  hero_jump: { atlas: 'heroMove', frames: [8,9,10,11] },
  hero_idle: { atlas: 'heroMove', frames: [12,13,14,15], fps: 4 },
  sentinel_run: { atlas: 'enemyMoveA', frames: [0,1,2,3,4,5,6,7], stride: 100 },
} };
const classes=['warrior','tank','ranger','mage','warlock','demon'];
function action(overrides={}){return {x:600,y:700,z:0,classId:'warrior',anim:'cast',attackKind:'special',attackDuration:.44,
  attackTimer:.3,attackElapsed:.14,attackReleaseAt:.16,attackSerial:8,attackFacing:{x:1,y:0},combo:1,...overrides};}
function scene() { return { player: { x: 100, y: 100, anim: 'run', onGround: true,
  vz: 0, facing: {x: 1, y: 0}, attackTimer: 0 }, enemies: [] }; }

test('the same travelled distance selects the same stride at 30 and 144 Hz', () => {
  const phases = [];
  for (const hz of [30, 144]) {
    const s = scene(), rig = new MotionAnimator(manifest); rig.reset(s);
    for (let i = 0; i < hz; i++) { s.player.x += 85 / hz; rig.update(s, 1 / hz); }
    phases.push(rig.tracks.get('hero').phase);
    assert.equal(rig.pose(s.player, true).index, 5);
  }
  assert.ok(Math.abs(phases[0] - phases[1]) < 1e-10);
});

test('a blocked actor does not walk in place and vertical aim preserves its side', () => {
  const s = scene(), rig = new MotionAnimator(manifest); rig.reset(s);
  s.player.facing = { x: -1, y: 0 }; s.player.x -= 10; rig.update(s, .05);
  const phase = rig.tracks.get('hero').phase;
  for (let i = 0; i < 20; i++) {
    s.player.facing = { x: i % 2 ? .1 : -.1, y: 1 }; rig.update(s, .016);
  }
  assert.equal(rig.tracks.get('hero').phase, phase);
  assert.equal(rig.pose(s.player, true).mirror, -1);
  assert.ok(rig.pose(s.player, true).index >= 12);
});

test('jump has distinct rising, apex, falling and landing poses without delaying movement', () => {
  const s = scene(), rig = new MotionAnimator(manifest); rig.reset(s);
  s.player.onGround = false; s.player.anim = 'jump';
  for (const [vz, frame] of [[500,8],[20,9],[-400,10]]) {
    s.player.vz = vz; rig.update(s, .02); assert.equal(rig.pose(s.player, true).index, frame);
  }
  s.player.onGround = true; s.player.anim = 'run'; s.player.x += 10;
  rig.update(s, .02); assert.equal(rig.pose(s.player, true).index, 11);
  s.player.x += 30; rig.update(s, .11);
  assert.ok(rig.pose(s.player, true).index < 8);
  assert.equal(s.player.x, 140);
});

test('combat poses retain priority over locomotion and presentation never mutates physics', () => {
  const s = scene(), rig = new MotionAnimator(manifest);
  s.player = { ...s.player, anim: 'attack', attackKind: 'sword', combo: 1,
    attackTimer: .23, attackDuration: .32, attackElapsed: .09, onGround: false,
    attackFacing: {x: 1, y: 0} };
  const before = structuredClone(s); rig.reset(s); rig.update(s, .016);
  assert.equal(rig.pose(s.player, true).source, 'legacy');
  assert.equal(rig.pose(s.player, true).index, 9);
  assert.deepEqual(s, before);
});

test('enemy strides pause for telegraphs and a new scene does not inherit old tracks', () => {
  const s = scene(), rig = new MotionAnimator(manifest);
  const e = {id: 1, type: 'sentinel', x: 50, y: 100, state: 'approach',
    facing: {x: 1, y: 0}, onGround: true, hurtTimer: 0}; s.enemies.push(e); rig.reset(s);
  e.x += 45; rig.update(s, .1); assert.equal(rig.pose(e).source, 'animation');
  e.state = 'windup'; rig.update(s, .1); assert.equal(rig.pose(e).index, 1);
  rig.reset(scene()); assert.equal(rig.tracks.size, 1);
});

test('every class releases only on the engine clock and preserves its serial',()=>{
  for(const classId of classes)for(const [attackKind,attackReleaseAt,attackDuration]of [['sword',.09,.32],['special',.16,.44],['lightning',.10,.32],['ultimate',.24,.52]]){
    const before=sampleHeroAction(action({classId,attackKind,attackReleaseAt,attackDuration,attackElapsed:attackReleaseAt-.001}));
    assert.equal(before.phase,'anticipation');assert.equal(before.weapon.loaded,true);assert.equal(before.aura.pulse,0);
    const release=sampleHeroAction(action({classId,attackKind,attackReleaseAt,attackDuration,attackElapsed:attackReleaseAt,attackReleased:true}));
    assert.equal(release.phase,'release');assert.equal(release.weapon.loaded,false);assert.equal(release.serial,8);
    const recovery=sampleHeroAction(action({classId,attackKind,attackReleaseAt,attackDuration,attackElapsed:attackDuration-.01}));
    assert.equal(recovery.phase,'recovery');assert.equal(recovery.stage,3);
  }
});

test('a real 60 Hz ranger release removes the held arrow on the sixth R update',()=>{
  const game=new Dungeon({seed:15,classId:'ranger'});game.start();game.drainEvents();
  const rig=new MotionAnimator(manifest);rig.reset(game.state);
  for(let frame=0;frame<5;frame++){
    game.tick(1/60,frame===0?{lightningPressed:true}:{});rig.update(game.state,1/60);
  }
  assert.equal(game.state.projectiles.filter(p=>p.owner==='player'&&p.type==='arrow').length,0);
  assert.equal(rig.pose(game.state.player,true).presentation.weapon.loaded,true);
  game.tick(1/60,{});rig.update(game.state,1/60);
  const p=game.state.player,pose=rig.pose(p,true).presentation;
  assert.equal(p.attackReleased,true);
  assert.equal(game.state.projectiles.filter(p=>p.owner==='player'&&p.type==='arrow').length,1);
  assert.equal(pose.phase,'release');assert.equal(pose.weapon.loaded,false);
  assert.ok(pose.elapsed>=p.attackReleaseAt);
  assert.equal(game.drainEvents().filter(e=>e.type==='lightning').length,1);
});

test('class gestures and the three sword strikes do not collapse into one motion',()=>{
  const gestures=classes.map(classId=>sampleHeroAction(action({classId,attackElapsed:.16})));
  assert.equal(new Set(gestures.map(g=>g.signature)).size,6);
  assert.equal(new Set(gestures.map(g=>JSON.stringify([g.campaignIndex,g.weapon.rotation,g.body.rotation,g.body.offsetX]))).size,6);
  const combos=[1,2,3].map(combo=>sampleHeroAction(action({attackKind:'sword',combo,attackElapsed:[0,.09,.11,.15][combo],attackReleaseAt:[0,.09,.11,.15][combo]})));
  assert.equal(new Set(combos.map(g=>JSON.stringify([g.campaignIndex,g.weapon.rotation]))).size,3);
});

test('body gestures stay near the real feet and reduced motion removes trails',()=>{
  for(const classId of classes)for(const attackKind of ['sword','special','lightning','ultimate'])for(let i=0;i<52;i++){
    const actor=action({classId,attackKind,attackDuration:.52,attackElapsed:i/100,attackReleaseAt:.24,attackFacing:{x:.6,y:-.8}});
    const normal=sampleHeroAction(actor),reduced=sampleHeroAction(actor,{reducedMotion:true});
    assert.ok(Math.abs(normal.body.offsetX)<=10);assert.ok(Math.abs(normal.body.offsetY)<=12);
    assert.ok(Math.abs(normal.body.rotation)<=.12);assert.ok(normal.body.scaleX>=.97&&normal.body.scaleX<=1.03);
    assert.ok(normal.body.scaleY>=.97&&normal.body.scaleY<=1.03);
    assert.ok(Math.abs(reduced.body.offsetX)<=Math.abs(normal.body.offsetX)+1e-9);
    assert.equal(reduced.afterimages.length,0);
    assert.equal(reduced.campaignIndex,normal.campaignIndex);assert.equal(reduced.releaseAt,normal.releaseAt);
  }
});

test('dash and death end the gesture, while hurt cannot hide a released action',()=>{
  assert.equal(sampleHeroAction(action({dashTimer:.1})),null);
  assert.equal(sampleHeroAction(action({anim:'dead'})),null);
  assert.equal(sampleHeroAction(action({attackTimer:0})),null);
  const hurt=sampleHeroAction(action({anim:'hurt',hurtTimer:.2,attackElapsed:.16,attackReleased:true}));
  assert.equal(hurt.phase,'release');
  const rig=new MotionAnimator(manifest),s=scene();s.player=action({anim:'hurt',hurtTimer:.2,attackElapsed:.16,attackReleased:true});rig.reset(s);
  assert.equal(rig.pose(s.player,true).presentation.phase,'release');
});

test('restoring a mid-cast clock produces the same pose without mutating state',()=>{
  const actor=action({classId:'mage',attackElapsed:.27,attackReleased:true});
  const snapshot=JSON.stringify(actor),restored=JSON.parse(snapshot);
  Object.freeze(actor.attackFacing);Object.freeze(actor);
  assert.deepEqual(sampleHeroAction(actor),sampleHeroAction(restored));
  assert.equal(JSON.stringify(actor),snapshot);
  const oldCast=sampleHeroAction(action({attackReleaseAt:undefined,attackElapsed:0,attackReleased:true}));
  assert.equal(oldCast.releaseAt,0);assert.equal(oldCast.phase,'release');
});

test('role postures telegraph intent without inventing movement or losing atlas identity',()=>{
  for(const role of ['duelist','charger','marksman','hexer','cantor','bulwark','boss']){
    const actor=Object.freeze({id:4,type:'sentinel',role,state:'windup',x:700,y:800,hurtTimer:0});
    const p=sampleEnemyPosture(actor);assert.equal(p.body.offsetX,0);assert.equal(p.body.offsetY,0);assert.ok(Math.abs(p.body.rotation)<=.12);
    const rig=new MotionAnimator(manifest),s=scene();s.enemies=[actor];rig.reset(s);
    const pose=rig.pose(actor);assert.equal(pose.index,1);assert.equal(pose.presentation.role,role);
  }
});

const swordAction = (combo, elapsed, overrides={}) => action({
  anim:'attack',attackKind:'sword',combo,attackDuration:[0,.32,.36,.45][combo],
  attackReleaseAt:[0,.09,.11,.15][combo],attackElapsed:elapsed,attackTimer:Math.max(.000001,[0,.32,.36,.45][combo]-elapsed),
  attackReleased:elapsed>=[0,.09,.11,.15][combo],...overrides,
});
const poseWeights = sampled => Array.from({length:20},(_,index)=>
  sampled.poseLayers.reduce((weight,layer)=>weight+(layer.campaignIndex===index?layer.weight:0),0));

test('sword assemblies start ready, reach contact at release and return ready for the next combo',()=>{
  const contacts=[13,14,13],prepared=[12,9,9],follow=[14,13,14],recovered=[15,15,8];
  for(const combo of [1,2,3]){
    const actor=swordAction(combo,0),duration=actor.attackDuration,release=actor.attackReleaseAt;
    for(const [elapsed,index]of [[0,8],[release*.4,prepared[combo-1]],[release,contacts[combo-1]],
      [release+.06,follow[combo-1]],[duration-.055,recovered[combo-1]],[duration,8]]){
      const sampled=sampleHeroAction(swordAction(combo,elapsed));
      assert.deepEqual(sampled.poseLayers,[{campaignIndex:index,weight:1}],`combo ${combo} at ${elapsed}`);
    }
    const end=sampleHeroAction(swordAction(combo,duration));
    const next=sampleHeroAction(swordAction(combo%3+1,0));
    assert.deepEqual(end.poseLayers,next.poseLayers);
    assert.equal(end.weapon.rotation,next.weapon.rotation);
    const before=sampleHeroAction(swordAction(combo,release-.000001));
    assert.equal(before.phase,'anticipation');assert.equal(before.released,false);assert.equal(before.aura.pulse,0);
    assert.equal(sampleHeroAction(swordAction(combo,release)).phase,'release');
  }
});

test('pose weights and authored weapon paths remain continuous through every phase',()=>{
  const timings=[['sword',1,.09,.32],['sword',2,.11,.36],['sword',3,.15,.45],
    ['special',1,.16,.44],['lightning',1,.1,.32],['ultimate',1,.24,.52]];
  for(const classId of classes)for(const [attackKind,combo,releaseAt,duration]of timings){
    const sample=elapsed=>sampleHeroAction(action({classId,attackKind,combo,attackElapsed:elapsed,
      attackDuration:duration,attackReleaseAt:releaseAt,attackTimer:.000001,attackReleased:elapsed>=releaseAt}));
    // Include exact contact/return boundaries, not only a regular frame grid.
    const samples=[...Array.from({length:401},(_,i)=>duration*i/400),
      releaseAt*.4,releaseAt,releaseAt+.06,duration-.055,duration];
    for(const elapsed of samples){
      const current=sample(elapsed);
      assert.ok(current.poseLayers.length>=1&&current.poseLayers.length<=2);
      assert.ok(Math.abs(current.poseLayers.reduce((sum,layer)=>sum+layer.weight,0)-1)<1e-12);
      for(const layer of current.poseLayers){
        assert.ok(Number.isInteger(layer.campaignIndex)&&layer.campaignIndex>=0&&layer.campaignIndex<20);
        assert.ok(layer.weight>0&&layer.weight<=1);
      }
      const before=sample(Math.max(0,elapsed-1e-7)),after=sample(Math.min(duration,elapsed+1e-7));
      const a=poseWeights(before),b=poseWeights(after);
      assert.ok(a.reduce((difference,value,index)=>difference+Math.abs(value-b[index]),0)<.0001,
        `${classId} ${attackKind} ${combo}: pose discontinuity at ${elapsed}`);
      assert.ok(Math.abs(before.weapon.rotation-after.weapon.rotation)<.0001,
        `${classId} ${attackKind} ${combo}: weapon discontinuity at ${elapsed}`);
    }
  }
  const first=[.0585,.065,.075,.085,.09].map(t=>sampleHeroAction(swordAction(1,t)).weapon.rotation);
  const reverse=[.075,.085,.095,.105,.11].map(t=>sampleHeroAction(swordAction(2,t)).weapon.rotation);
  assert.ok(first.every((value,index)=>index===0||value>=first[index-1]),'first strike swings forward');
  assert.ok(reverse.every((value,index)=>index===0||value<=reverse[index-1]),'second strike swings back');
});

test('real engine samples at 30, 60 and 144 Hz choose the same blended pose at shared action times',()=>{
  const targets=[.02,.065,.09,.135,.24,.30],runs=[];
  for(const hz of [30,60,144]){
    const game=new Dungeon({seed:51,classId:'warrior'});game.start();game._startAttack();
    let elapsed=0;const samples=[];
    for(const target of targets){
      while(target-elapsed>1e-12){const dt=Math.min(1/hz,target-elapsed);game.tick(dt,{});elapsed+=dt;}
      const before=JSON.stringify(game.state.player);
      samples.push(sampleHeroAction(game.state.player));
      assert.equal(JSON.stringify(game.state.player),before,'presentation leaves the engine untouched');
    }
    runs.push(samples);
  }
  for(let run=1;run<runs.length;run++)for(let i=0;i<targets.length;i++){
    const a=runs[0][i],b=runs[run][i];
    assert.equal(a.phase,b.phase);assert.equal(a.released,b.released);
    assert.ok(Math.abs(a.weapon.rotation-b.weapon.rotation)<1e-9);
    const aw=poseWeights(a),bw=poseWeights(b);
    assert.ok(aw.every((weight,index)=>Math.abs(weight-bw[index])<1e-9));
  }
});

test('pose blending is deterministic for saved actions and does not invent a windup for legacy releases',()=>{
  const actor=swordAction(2,.095),saved=JSON.stringify(actor);
  Object.freeze(actor.attackFacing);Object.freeze(actor);
  const expected=sampleHeroAction(actor);
  for(let i=0;i<30;i++)sampleHeroAction(swordAction(1,i/100));
  assert.deepEqual(sampleHeroAction(actor),expected);
  assert.deepEqual(sampleHeroAction(JSON.parse(saved)),expected);
  assert.equal(JSON.stringify(actor),saved);
  const legacy=sampleHeroAction(action({attackReleaseAt:undefined,attackElapsed:0,attackReleased:true}));
  assert.equal(legacy.phase,'release');assert.equal(legacy.released,true);
  assert.deepEqual(legacy.poseLayers,[{campaignIndex:13,weight:1}]);
});
