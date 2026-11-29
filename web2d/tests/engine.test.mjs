import test from 'node:test';
import assert from 'node:assert/strict';
import { Dungeon, WORLD, MISSION, BLESSINGS, floorAt, segmentCylinderHit, validateSnapshot } from '../engine.mjs';

const at = (x,y,z=0) => ({x:x*WORLD.scale,y:y*WORLD.scale,z:z*WORLD.scale});
const input = (extra = {}) => ({ moveX: 0, moveY: 0, pointerActive: false, ...extra });
const advance = (d, seconds, held = {}) => {
  for (let elapsed = 0; elapsed < seconds - 1e-9;) {
    const dt = Math.min(1 / 120, seconds - elapsed);
    d.tick(dt, input(held)); elapsed += dt;
  }
};
const active = () => {
  const d = new Dungeon({ seed: 12345 }); d.start(); d.drainEvents();
  for (const e of d.state.enemies) { e.state = 'stunned'; e.timer = 5; }
  return d;
};
const aimRight = { pointerActive: true, aimX: 1450, aimY: 780 };
const lineup = (d, count = 2) => {
  Object.assign(d.state.player, { x: 400, y: 780, z: 0, vz: 0, onGround: true, facing: { x: 1, y: 0 } });
  for (let i = 0; i < d.state.enemies.length; i++) {
    const e = d.state.enemies[i];
    Object.assign(e, { x: i < count ? 650 + 100 * i : 1400, y: i < count ? 780 : 600,
      z: 0, vz: 0, onGround: true, hp: 200, maxHp: 200, state: 'stunned', timer: 5 });
  }
};
const bolt = (d, at = d.state.player, damage = 20) => {
  // Public projectile contract, stationary trap for deterministic contact.
  d.state.projectiles.push({ id: 100001 + d.state.projectiles.length, type: 'bolt', x: at.x, y: at.y, z: at.z + 36,
    vx: 0, vy: 0, vz: 0, ttl: 1, damage, radius: 9, heightRadius: 12,
    owner: 'enemy', sourceId: 1, hitIds: [], special: false, combo: 0 });
};
const clearWave = d => {
  const p = d.state.player;
  Object.assign(p, { x: 400, y: 780, z: 0, vz: 0, onGround: true, attackTimer: 0, dashTimer: 0,
    comboWindow: 0, facing: { x: 1, y: 0 } });
  d.state.enemies.forEach((e, i) => Object.assign(e, { x: 470 + 35 * i, y: 780, z: 0,
    hp: 1, vz: 0, onGround: true, state: 'stunned', timer: 4 }));
  d.tick(1 / 120, input({ ...aimRight, attackPressed: true }));
  advance(d, .65, aimRight);
};

const nextWave=d=>advance(d,d.state.waveTransitionTimer+.001);
const openSealReward=d=>{
  for(let wave=1;wave<=3;wave++){clearWave(d);if(wave<3)nextWave(d);}
  for(const target of [MISSION.targets.echo,MISSION.targets.seal]){
    Object.assign(d.state.player,{x:target.x,y:target.y,z:target.z,vz:0,onGround:true});
    d.tick(1/120,{interactPressed:true});
  }
};

const walkTo = (d, x, y, maxSeconds = 4) => {
  x*=WORLD.scale;y*=WORLD.scale;
  for (let i = 0; i < maxSeconds * 120 && d.state.status === 'playing'; i++) {
    const p = d.state.player, dx = x - p.x, dy = y - p.y, distance = Math.hypot(dx, dy);
    if (distance < 2.5) return;
    d.tick(1 / 120, input({ moveX: dx / distance, moveY: dy / distance }));
  }
};

test('painted room geometry has a continuous diagonal staircase and no floor inside the wall', () => {
  assert.equal(floorAt(1150, 725), 0);
  assert.equal(floorAt(1231.25, 650), 68.75);
  assert.equal(floorAt(1312.5, 575), 137.5);
  assert.equal(floorAt(1400, 581.25), 137.5);
  assert.equal(floorAt(1625, 556.25), 137.5);
  assert.equal(floorAt(712.5, 637.5), null);
  assert.equal(floorAt(1625, 625), null);
  assert.deepEqual(WORLD.portal, { x: 1625, y: 556.25, z: 137.5, radius: 45 });
  assert.ok(Object.isFrozen(WORLD.platforms));
});

test('walking uses the actual stairs and cannot walk north through the painted wall', () => {
  const d = active(), p = d.state.player;
  Object.assign(p, at(920,620));
  walkTo(d, 920, 580);
  walkTo(d, 1055, 465);
  walkTo(d, 1250, 455);
  assert.ok(p.x > 1537.5, `gallery x=${p.x}`);
  assert.ok(Math.abs(p.z - 137.5) < .01, `gallery z=${p.z}`);
  assert.equal(p.onGround, true);
  Object.assign(p, { ...at(570,540), vz: 0, onGround: true });
  advance(d, .5, { moveY: -1 });
  assert.ok(p.y >= 650, `wall crossed at ${p.y}`);
});

test('double jump has two impulses and a third press cannot add height', () => {
  const d = active(), p = d.state.player;
  d.tick(1 / 120, input({ jumpPressed: true }));
  advance(d, .18);
  const before = p.z;
  d.tick(1 / 120, input({ jumpPressed: true }));
  assert.equal(p.jumpsUsed, 2);
  const velocity = p.vz;
  d.tick(1 / 120, input({ jumpPressed: true }));
  assert.ok(p.vz < velocity);
  advance(d, .2);
  assert.ok(p.z > before + 80);
  assert.equal(d.drainEvents().filter(e => e.type === 'jump').length, 2);
  advance(d, .9);
  assert.equal(p.onGround, true);
  assert.equal(p.jumpsUsed, 0);
});

test('jump buffers until landing when both jumps are spent', () => {
  const d = active(), p = d.state.player;
  Object.assign(p, { z: 12, vz: -240, onGround: false, jumpsUsed: 2, coyote: 0 });
  d.tick(1 / 120, input({ jumpPressed: true }));
  advance(d, .1);
  assert.ok(p.z > 10 && p.vz > 0, `buffer lost: z=${p.z}, vz=${p.vz}`);
  assert.equal(p.jumpsUsed, 1);
  const events = d.drainEvents().map(e => e.type);
  assert.ok(events.indexOf('land') >= 0 && events.indexOf('jump') > events.indexOf('land'));
});

test('a jump shortly after leaving the elevated edge consumes only the first jump', () => {
  const d = active(), p = d.state.player;
  Object.assign(p, { ...at(1300,478,110), vz: 0, onGround: true, jumpsUsed: 0, coyote: .11 });
  d.tick(.025, input({ moveY: 1 }));
  assert.equal(p.onGround, false);
  assert.ok(p.coyote > 0);
  d.tick(1 / 120, input({ jumpPressed: true }));
  assert.equal(p.jumpsUsed, 1);
  assert.equal(d.drainEvents().find(e => e.type === 'jump').double, false);
});

test('dash is short, ignores contact during its i-frames and becomes vulnerable afterwards', () => {
  const d = active(), p = d.state.player, start = p.x;
  bolt(d, { x: p.x + 60, y: p.y, z: 0 });
  d.tick(1 / 120, input({ dashPressed: true, moveX: 1 }));
  advance(d, .14, { moveX: 1 });
  assert.ok(p.x - start >= 135 && p.x - start <= 151, `dash distance=${p.x - start}`);
  assert.equal(p.hp, 125);
  assert.equal(p.dashTimer, 0);
  assert.ok(p.cooldowns.dash > .4);
  advance(d, .25);
  bolt(d);
  d.tick(1 / 120, input());
  assert.equal(p.hp, 105);
});

test('a cyan wave pierces several enemies and hits each once across multiple physics steps', () => {
  const d = active(); lineup(d);
  d.tick(1 / 120, input({ ...aimRight, attackPressed: true }));
  advance(d, .65, aimRight);
  assert.equal(d.state.enemies[0].hp, 186);
  assert.equal(d.state.enemies[1].hp, 186);
  const wave = d.state.projectiles.find(a => a.type === 'wave');
  assert.ok(wave);
  assert.equal(wave.hitIds.length, 2);
  assert.equal(new Set(wave.hitIds).size, 2);
  advance(d, .25, aimRight);
  assert.equal(d.state.enemies[0].hp, 186);
  assert.equal(d.state.enemies[1].hp, 186);
});

test('one swing cannot apply both its melee damage and its wave to the same enemy', () => {
  const d = active(); lineup(d);
  d.state.enemies[0].x = 480;
  d.tick(1 / 120, input({ ...aimRight, attackPressed: true }));
  advance(d, .65, aimRight);
  assert.equal(d.state.enemies[0].hp, 179);
  assert.equal(d.state.enemies[1].hp, 186);
});

test('swept collision catches a thin target but rejects contact at another height', () => {
  const from = { x: 0, y: 0, z: 40 }, to = { x: 1000, y: 0, z: 40 };
  assert.equal(segmentCylinderHit(from, to, { x: 500, y: 0 }, 5, 0, 76), .495);
  assert.equal(segmentCylinderHit(from, to, { x: 500, y: 0 }, 5, 110, 186), null);
  assert.equal(segmentCylinderHit(from, to, { x: 500, y: 50 }, 5, 0, 76), null);
});

test('high airborne waves do not damage ground targets and low waves cannot cross the gallery face', () => {
  const d = active(); lineup(d);
  Object.assign(d.state.player, { z: 200, vz: 0, onGround: false, jumpsUsed: 2, coyote: 0 });
  d.tick(1 / 120, input({ ...aimRight, attackPressed: true }));
  advance(d, .65, aimRight);
  assert.equal(d.state.enemies[0].hp, 200);
  assert.equal(d.state.enemies[1].hp, 200);
  const low = active(), p = low.state.player, e = low.state.enemies[0];
  Object.assign(p, { ...at(1250,650), facing: { x: 0, y: -1 } });
  Object.assign(e, { ...at(1250,455,110), hp: 54, maxHp: 54 });
  low.tick(1 / 120, input({ attackPressed: true, pointerActive: true, aimX: 1562.5, aimY: 568.75 }));
  advance(low, .6);
  assert.equal(e.hp, 54);
});

test('special uses energy, is visibly wider, and cannot retrigger before its cooldown', () => {
  const d = active(); lineup(d);
  d.tick(1 / 120, input({ ...aimRight, specialPressed: true }));
  assert.equal(d.state.projectiles.length,0);
  assert.ok(d.state.player.energy >= 65 && d.state.player.energy < 66);
  advance(d,.16);
  const special = d.state.projectiles.find(a => a.special);
  assert.ok(special.radius > 60 && special.damage > 50);
  const id = special.id;
  d.tick(1 / 120, input({ ...aimRight, specialPressed: true }));
  assert.equal(d.state.projectiles.filter(a => a.special).length, 1);
  assert.equal(d.state.projectiles[0].id, id);
  advance(d, .6, aimRight);
  assert.equal(d.state.enemies[0].hp, 146);
  assert.equal(d.state.enemies[1].hp, 146);
});

test('held attacks progress through all three distinct sword strikes', () => {
  const d = active();
  advance(d, 1.02, { attackHeld: true, ...aimRight });
  const events = d.drainEvents();
  assert.deepEqual(events.filter(e => e.type === 'attack').slice(0, 3).map(e => e.combo), [1, 2, 3]);
  const widths = events.filter(e => e.type === 'wave').slice(0, 3).map(e => e.radius);
  assert.deepEqual(widths, [25, 30, 40]);
});

test('brute shield reduces frontal hits but a rear hit deals full sword damage', () => {
  const strike = front => {
    const d = active(), p = d.state.player, e = d.state.enemies.find(a => a.type === 'brute');
    Object.assign(p, { x: 400, y: 780, facing: { x: 1, y: 0 } });
    Object.assign(e, { x: 480, y: 780, z: 0, state: 'windup', timer: 4,
      facing: { x: front ? -1 : 1, y: 0 }, attackDirection: { x: front ? -1 : 1, y: 0 } });
    d.tick(1 / 120, input({ ...aimRight, attackPressed: true }));
    advance(d, .15, aimRight);
    return 114 - e.hp;
  };
  assert.ok(Math.abs(strike(true) - 21 * .28) < 1e-7);
  assert.equal(strike(false), 21);
});

test('archers publish a warning before releasing their bolt', () => {
  const d = active(), p = d.state.player, e = d.state.enemies.find(a => a.type === 'archer');
  Object.assign(p, { x: 550, y: 780 });
  Object.assign(e, { x: 1000, y: 780, z: 0, state: 'approach', timer: 0 });
  d.tick(.05, input());
  const warning = d.drainEvents().find(a => a.type === 'telegraph' && a.enemyId === e.id);
  assert.ok(warning && warning.duration >= .7);
  assert.equal(d.state.projectiles.length, 0);
  advance(d, .5);
  assert.equal(d.state.projectiles.length, 0);
  advance(d, .4);
  assert.ok(d.state.projectiles.some(a => a.type === 'bolt'));
  assert.ok(d.drainEvents().some(a => a.type === 'bolt'));
});

test('a ground sentinel can navigate the real staircase to pursue a player on the gallery', () => {
  const d = active(), p = d.state.player, e = d.state.enemies[0];
  Object.assign(p, { ...at(1350,455,110), vz: 0, onGround: true });
  Object.assign(e, { ...at(920,615), vz: 0, onGround: true, state: 'approach', timer: 0 });
  advance(d, 5.3);
  assert.ok(e.x > 1375 && e.z > 125, `pursuer stuck at ${e.x},${e.y},${e.z}`);
});

test('pause ignores elapsed time and pressed inputs without releasing them on resume', () => {
  const d = active();
  d.tick(.02, input({ attackPressed: true }));
  d.pause(); d.drainEvents();
  const before = d.serialize();
  d.tick(10, input({ dashPressed: true, jumpPressed: true, specialPressed: true, healPressed: true, shadowPressed: true }));
  assert.deepEqual(d.serialize(), before);
  assert.deepEqual(d.drainEvents(), []);
  d.resume(); d.tick(1 / 120, input());
  assert.equal(d.state.player.dashTimer, 0);
  assert.equal(d.state.player.jumpsUsed, 0);
  assert.equal(d.state.player.shadow, false);
  assert.equal(d.state.player.cooldowns.special, 0);
});

test('shadow has finite essence and healing consumes a potion only when useful', () => {
  const d = active(), p = d.state.player;
  d.tick(.02, input({ healPressed: true }));
  assert.equal(p.potions, 3);
  p.hp = 60;
  d.tick(.02, input({ healPressed: true }));
  assert.equal(p.potions, 2);
  assert.equal(p.hp, 116.25);
  p.shadowEssence = 6;
  d.tick(.02, input({ shadowPressed: true }));
  assert.equal(p.shadow, true);
  advance(d, .5);
  assert.equal(p.shadow, false);
  assert.ok(p.shadowEssence>0&&p.shadowEssence<1,'recolhida, a Sombra começa a regenerar');
  assert.ok(p.hp>116.25,'a Sombra ativa cura 2 HP/s');
  assert.equal(d.drainEvents().filter(e => e.type === 'shadow_empty').length, 1);
});

test('a restored seal offers three unique choices, grants exactly one, and restores that screen', () => {
  const d = active(); openSealReward(d);
  assert.equal(d.state.status, 'blessing');
  assert.equal(d.state.kills, 17);
  assert.equal(d.state.blessingChoices.length, 3);
  assert.equal(new Set(d.state.blessingChoices.map(a => a.id)).size, 3);
  assert.ok(d.state.blessingChoices.every(c => BLESSINGS[c.id]));
  assert.equal(validateSnapshot(d.serialize()).ok, true);
  const saved = d.serialize(), resumed = new Dungeon({ saved });
  assert.equal(resumed.restored, true);
  assert.equal(resumed.state.status, 'blessing');
  assert.deepEqual(resumed.state.blessingChoices, d.state.blessingChoices);
  const id = resumed.state.blessingChoices[0].id;
  assert.equal(resumed.chooseBlessing('not_a_choice'), false);
  assert.equal(resumed.chooseBlessing(id), true);
  assert.equal(resumed.state.wave, 3);
  assert.equal(resumed.state.enemies.filter(e=>!e.dead).length, 0);
  assert.equal(resumed.state.portalActive,true);
  assert.deepEqual(resumed.state.blessings, [id]);
  const after = resumed.serialize();
  assert.equal(resumed.chooseBlessing(id), false);
  assert.deepEqual(resumed.serialize(), after);
  assert.equal(validateSnapshot(after).ok, true);
});

test('the sanctuary keeps its 17 foes and oath, then leads to the second room instead of early victory', () => {
  const d = active(); clearWave(d);
  nextWave(d); clearWave(d);
  assert.equal(d.state.status, 'playing');
  assert.equal(d.state.kills, 10);
  nextWave(d);
  assert.equal(d.state.enemies.length, 7);
  assert.equal(d.state.enemies.filter(e => e.type === 'warden').length, 1);
  clearWave(d);
  assert.equal(d.state.kills, 17);
  assert.equal(d.state.status, 'playing');
  assert.equal(d.state.portalActive, false);
  assert.equal(d.drainEvents().filter(e => e.type === 'enemy_death').length, 17);
  assert.equal(validateSnapshot(d.serialize()).ok, true);
  Object.assign(d.state.player, { ...MISSION.targets.echo, vz: 0, onGround: true });
  d.tick(1 / 120, input({ interactPressed: true }));
  assert.equal(d.state.mission.echoRecovered, true);
  Object.assign(d.state.player, { ...at(920,620), vz: 0, onGround: true, attackTimer: 0 });
  walkTo(d, 920, 580); walkTo(d, 1055, 465); walkTo(d, 1195, 450);
  d.tick(1 / 120, input({ interactPressed: true }));
  assert.equal(d.state.mission.sealRestored, true);
  assert.equal(d.state.portalActive, true);
  assert.equal(d.state.status,'blessing');d.chooseBlessing(d.state.blessingChoices[0].id);
  walkTo(d, 1300, 445);
  assert.equal(d.state.status, 'playing');
  assert.equal(d.state.roomIndex, 1);
  assert.equal(d.state.totalEnemies, 167);
  assert.equal(d.state.wave, 1);
  assert.equal(d.state.enemies.length, 4);
  assert.equal(d.drainEvents().filter(e => e.type === 'victory').length, 0);
  assert.equal(validateSnapshot(d.serialize()).ok, true);
});

test('a live snapshot preserves projectiles, action timing, RNG and future combat without aliases', () => {
  const d = active();
  d.tick(.12, input({ attackPressed: true, pointerActive: true, aimX: 900, aimY: 800 }));
  const saved = d.serialize();
  assert.equal(validateSnapshot(saved).ok, true);
  assert.ok(saved.state.projectiles.length);
  const resumed = new Dungeon({ saved });
  assert.equal(resumed.state.status, 'paused');
  saved.state.player.hp = 1;
  saved.state.projectiles[0].hitIds.push(123456);
  assert.equal(resumed.state.player.hp, 125);
  assert.ok(!resumed.state.projectiles[0].hitIds.includes(123456));
  resumed.resume();
  advance(d, .45, { moveX: -.5, moveY: .5 });
  advance(resumed, .45, { moveX: -.5, moveY: .5 });
  assert.deepEqual(resumed.serialize(), d.serialize());
  const events = resumed.drainEvents();
  if (events[0]) events[0].x = -100000;
  assert.equal(validateSnapshot(resumed.serialize()).ok, true);
});

test('snapshot validation rejects malformed values, duplicate rewards and inconsistent run counts', () => {
  const d = active(), good = d.serialize();
  const changes = [
    s => { s.version = 99; },
    s => { s.state.player.hp = NaN; },
    s => { s.state.player.maxHp = 999999; },
    s => { s.state.player.cooldowns.dash = -1; },
    s => { s.state.player.attackTimer = 9999; },
    s => { s.state.player.attackKind = 'sword'; s.state.player.combo = 0; },
    s => { s.state.kills = 10; },
    s => { s.state.enemies[1].id = s.state.enemies[0].id; },
    s => { s.state.blessings = ['vigor', 'vigor']; },
    s => { s.state.portalActive = true; },
  ];
  for (const change of changes) {
    const invalid = structuredClone(good); change(invalid);
    assert.equal(validateSnapshot(invalid).ok, false);
    const restored = new Dungeon({ saved: invalid });
    assert.equal(restored.restored, false);
    assert.equal(restored.state.status, 'ready');
    assert.ok(restored.loadError);
  }
  assert.equal(validateSnapshot('{bad json').ok, false);
  const cyclic = { version: 1 }; cyclic.self = cyclic;
  assert.equal(validateSnapshot(cyclic).ok, false);
});

test('restart resets the run and replay with the same seed has the same choices', () => {
  const d = active(); openSealReward(d);
  const choices = d.state.blessingChoices;
  d.restart();
  assert.equal(d.state.wave, 1);
  assert.equal(d.state.kills, 0);
  assert.equal(d.state.player.hp, 125);
  assert.equal(d.state.player.potions, 3);
  openSealReward(d);
  assert.deepEqual(d.state.blessingChoices, choices);
});
