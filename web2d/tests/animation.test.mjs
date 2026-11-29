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
