import test from 'node:test';
import assert from 'node:assert/strict';
import { MotionAnimator } from '../animation.mjs';

const manifest = { clips: {
  hero_run: { atlas: 'heroMove', frames: [0,1,2,3,4,5,6,7], stride: 128 },
  hero_jump: { atlas: 'heroMove', frames: [8,9,10,11] },
  hero_idle: { atlas: 'heroMove', frames: [12,13,14,15], fps: 4 },
  sentinel_run: { atlas: 'enemyMoveA', frames: [0,1,2,3,4,5,6,7], stride: 100 },
} };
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
