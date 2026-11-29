import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Dungeon, WORLD, MISSION, getMissionView, validateSnapshot, BLESSINGS } from '../engine.mjs';

const STEP = 1 / 120;
const tick = (d, input = {}, dt = STEP) => d.tick(dt, input);
const advance = (d, seconds, input = {}) => {
  for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += STEP)
    d.tick(Math.min(STEP, seconds - elapsed), input);
};
const place = (d, { x, y, z }) => Object.assign(d.state.player, { x, y, z, vz: 0, onGround: true });
const active = () => { const d = new Dungeon({ seed: 12345 }); d.start(); d.drainEvents(); return d; };
const clearWave = d => {
  place(d, { x: 400, y: 780, z: 0 });
  Object.assign(d.state.player, { attackTimer: 0, dashTimer: 0, comboWindow: 0, facing: { x: 1, y: 0 } });
  // Complete encounters through the real damage/death/reward path. Low fixture
  // HP accelerates this test only; production stats are independently pinned.
  d.state.enemies.forEach((e, i) => Object.assign(e, { x: 470 + 35 * i, y: 780, z: 0,
    hp: 1, vz: 0, onGround: true, state: 'stunned', timer: 4 }));
  tick(d, { attackPressed: true, pointerActive: true, aimX: 1450, aimY: 780 });
  advance(d, .65, { pointerActive: true, aimX: 1450, aimY: 780 });
};
const waveTwo = () => {
  const d = active(); clearWave(d);
  advance(d,d.state.waveTransitionTimer+.001); d.drainEvents();
  return d;
};
const cleared = () => {
  const d = waveTwo(); clearWave(d);
  advance(d,d.state.waveTransitionTimer+.001); clearWave(d); d.drainEvents();
  return d;
};
const interact = (d, at) => { place(d, at); tick(d, { interactPressed: true }); };
const legacySnapshot = (d, version=1) => {
  const old=d.serialize();old.version=version;
  // Synthetic legacy cases obey the original six-boon schema; the immutable
  // real v0.4 fixture remains covered separately in expansion.test.mjs.
  const original=['cyan_surge','fleetfoot','lifesteal','keen_edge','vigor','shadow_well'];
  if(old.state.status==='blessing'&&old.state.wave===3)old.state.status='playing';
  if(old.state.waveCleared&&old.state.wave<3&&old.state.wave>0)old.state.status='blessing';
  const used=original.slice(0,Math.max(0,old.state.wave-1));old.state.blessings=[...used];
  old.state.blessingChoices=old.state.status==='blessing'?original.filter(id=>!used.includes(id)).slice(0,3).map(id=>({...BLESSINGS[id]})):[];
  for(const enemy of old.state.enemies)if(['charge','hex','ward'].includes(enemy.attackKind))enemy.attackKind=enemy.type==='sentinel'?'melee':'bolt';
  const player=old.state.player;
  player.maxHp=125+(used.includes('vigor')?30:0);player.hp=Math.min(player.hp,player.maxHp);
  player.maxEnergy=100;player.energy=Math.min(player.energy,100);player.maxPotions=3;player.potions=Math.min(player.potions,3);
  player.maxShadowEssence=100+(used.includes('shadow_well')?35:0);player.shadowEssence=Math.min(player.shadowEssence,player.maxShadowEssence);

  const scale=p=>{for(const k of ['x','y','z'])p[k]/=WORLD.scale;};
  scale(old.state.player);scale(old.state.player.lastSafe);
  delete old.state.player.dashOrigin;delete old.state.player.cooldowns.lightning;
  for(const e of old.state.enemies){scale(e);scale(e.attackTarget);}
  for(const a of old.state.projectiles){scale(a);delete a.barrierIds;}
  for(const e of old.state.effects)scale(e);
  delete old.state.props;delete old.state.roomIndex;delete old.state.roomKills;delete old.state.legacyCompleted;
  old.state.totalEnemies=17;
  if(version===1)delete old.state.mission;
  old.state.portalActive=old.state.wave===3 && old.state.waveCleared;
  if(old.state.portalActive){
    old.state.message='A Fenda está livre. Suba a escadaria e atravesse a galeria.';
    if(version===2)old.state.mission={echoRecovered:true,sealRestored:true};
  }
  return old;
};

test('mission targets and view are immutable presentation data with no state aliases', () => {
  assert.equal(MISSION.title, 'O juramento do Vigia');
  assert.deepEqual(MISSION.targets.echo, { id: 'echo', name: 'Eco do Vigia', x: 350, y: 750, z: 0, action: 'Escutar' });
  assert.deepEqual(MISSION.targets.seal, { id: 'seal', name: 'Selo da Galeria', x: 1493.75, y: 562.5, z: 137.5, action: 'Restaurar' });
  assert.equal(MISSION.interactionRadius, 70);
  assert.equal(MISSION.heightTolerance, 35);
  assert.ok(Object.isFrozen(MISSION.targets.echo));
  const ready = new Dungeon(), initial = getMissionView(ready.state);
  assert.equal(initial.progress, '0/2'); assert.equal(initial.step, 'combat');
  assert.equal(initial.target, null); assert.equal(initial.canInteract, false);
  const d = waveTwo(), before = d.serialize(), view = getMissionView(d.state);
  assert.equal(view.step, 'echo'); view.target.x = -10000;
  assert.equal(getMissionView(d.state).target.x, 350);
  assert.deepEqual(d.serialize(), before);
});

test('the echo unlocks after wave one and the next wave follows a nonmodal breather', () => {
  const d=active();assert.equal(d.state.status,'playing');assert.equal(d.state.enemies.length,4);
  interact(d,MISSION.targets.echo);assert.equal(d.state.mission.echoRecovered,false);clearWave(d);
  assert.equal(d.state.status,'playing');assert.equal(d.state.blessingChoices.length,0);assert.ok(d.state.waveTransitionTimer>0);
  assert.equal(getMissionView(d.state).step,'echo');
  interact(d,MISSION.targets.echo);assert.equal(d.state.mission.echoRecovered,true);
  advance(d,d.state.waveTransitionTimer+.001);assert.equal(d.state.wave,2);assert.equal(d.state.enemies.filter(e=>!e.dead).length,6);
  assert.equal(getMissionView(d.state).step,'combat');assert.equal(getMissionView(d.state).progress,'1/2');
});

test('echo interaction rejects excessive XY distance or height and accepts the stated boundaries', () => {
  const d = waveTwo(), at = MISSION.targets.echo;
  place(d, { x: at.x + 70.01, y: at.y, z: at.z });
  assert.equal(getMissionView(d.state).canInteract, false);
  tick(d, { interactPressed: true });
  assert.equal(d.state.mission.echoRecovered, false);
  place(d, { x: at.x, y: at.y, z: at.z + 36 }); d.state.player.onGround = false;
  assert.equal(getMissionView(d.state).canInteract, false);
  tick(d, { interactPressed: true });
  assert.equal(d.state.mission.echoRecovered, false);
  place(d, { x: at.x + 70, y: at.y, z: at.z + 35 }); d.state.player.onGround = false;
  assert.equal(getMissionView(d.state).canInteract, true);
  tick(d, { interactPressed: true }, 1e-6);
  assert.equal(d.state.mission.echoRecovered, true);
});

test('the echo emits lore once and does not alter any combat resources or future simulation', () => {
  const d = waveTwo(); place(d, MISSION.targets.echo);
  d.state.player.hp = 73; d.state.player.energy = 42; d.state.player.shadowEssence = 28; d.state.player.potions = 1;
  const control = new Dungeon({ saved: d.serialize() }); control.resume();
  tick(d, { interactPressed: true }); tick(control);
  assert.deepEqual(d.state.player, control.state.player);
  assert.deepEqual(d.state.enemies, control.state.enemies);
  assert.deepEqual(d.state.projectiles, control.state.projectiles);
  assert.deepEqual(d.state.effects, control.state.effects);
  assert.equal(d.serialize().rng, control.serialize().rng);
  assert.equal(d.serialize().nextId, control.serialize().nextId);
  assert.equal(d.state.time, control.state.time);
  const first = d.drainEvents();
  const echo = first.filter(e => e.type === 'echo_recovered');
  assert.equal(echo.length, 1);
  assert.equal(echo[0].x, 350); assert.equal(echo[0].y, 750); assert.equal(echo[0].z, 0);
  assert.equal(typeof echo[0].text, 'string');
  assert.equal(first.filter(e => e.type === 'mission_update').length, 1);
  tick(d, { interactPressed: true }); tick(d, { interactPressed: true });
  assert.equal(d.drainEvents().filter(e => ['echo_recovered', 'mission_update'].includes(e.type)).length, 0);
});

test('pause and seal blessing screens reject mission input without buffering traversal', () => {
  const d=waveTwo();place(d,MISSION.targets.echo);d.pause();const paused=d.serialize();
  assert.equal(getMissionView(d.state).canInteract,false);tick(d,{interactPressed:true},.2);assert.deepEqual(d.serialize(),paused);
  d.resume();tick(d);assert.equal(d.state.mission.echoRecovered,false);
  const done=cleared();interact(done,MISSION.targets.echo);interact(done,MISSION.targets.seal);
  place(done,WORLD.portal);const reward=done.serialize();tick(done,{interactPressed:true},.2);assert.deepEqual(done.serialize(),reward);
  done.chooseBlessing(done.state.blessingChoices[0].id);
  assert.equal(done.state.roomIndex,0,'selection itself cannot traverse the portal');
  tick(done);assert.equal(done.state.roomIndex,1);
});

test('seal requires both the echo and all three waves; the closed portal cannot finish a run', () => {
  const early = waveTwo();
  interact(early, MISSION.targets.seal);
  assert.equal(early.state.mission.sealRestored, false);
  interact(early, MISSION.targets.echo);
  interact(early, MISSION.targets.seal);
  assert.equal(early.state.mission.sealRestored, false);
  assert.equal(early.state.portalActive, false);
  const d = cleared();
  assert.equal(d.state.kills, 17);
  assert.equal(d.state.portalActive, false);
  assert.equal(getMissionView(d.state).step, 'echo');
  interact(d, MISSION.targets.seal);
  assert.equal(d.state.mission.sealRestored, false);
  interact(d, WORLD.portal);
  assert.equal(d.state.status, 'playing');
  assert.equal(d.state.portalActive, false);
  interact(d, MISSION.targets.echo);
  assert.equal(getMissionView(d.state).step, 'seal');
  assert.equal(validateSnapshot(d.serialize()).ok, true);
});

test('seal checks distance and height, opens the portal once, and its F press cannot skip traversal', () => {
  const d = cleared(); interact(d, MISSION.targets.echo); d.drainEvents();
  const seal = MISSION.targets.seal;
  interact(d, { x: seal.x + 71, y: seal.y, z: seal.z });
  assert.equal(d.state.mission.sealRestored, false);
  place(d, { x: seal.x, y: seal.y, z: seal.z + 36 }); d.state.player.onGround = false;
  tick(d, { interactPressed: true });
  assert.equal(d.state.mission.sealRestored, false);
  // This is inside the old F/portal radius (85) but outside actual traversal
  // (35). Restoring the seal must not consume that same key as a victory.
  interact(d, { x: 1520, y: 562.5, z: 137.5 });
  assert.equal(d.state.mission.sealRestored, true);
  assert.equal(d.state.portalActive, true);
  assert.equal(d.state.status, 'blessing');
  assert.equal(getMissionView(d.state).step, 'portal');
  assert.equal(getMissionView(d.state).canInteract, false);
  assert.equal(getMissionView(d.state).progress, '2/2');
  tick(d, { interactPressed: true });
  assert.equal(d.state.status, 'blessing');
  const events = d.drainEvents();
  assert.equal(events.filter(e => e.type === 'seal_restored').length, 1);
  assert.equal(events.filter(e => e.type === 'portal_open').length, 1);
  assert.equal(events.filter(e => e.type === 'mission_update').length, 1);
  assert.equal(validateSnapshot(d.serialize()).ok, true);
  d.chooseBlessing(d.state.blessingChoices[0].id);
  advance(d, .4, { moveX: 1 });
  assert.equal(d.state.status, 'playing');
  assert.equal(d.state.roomIndex, 1);
  assert.equal(getMissionView(d.state).step, 'wards');
  assert.equal(d.drainEvents().filter(e => e.type === 'room_enter').length, 1);
});

test('v5 saves retain a recovered echo and unlocked seal without repeating mission events', () => {
  const d = waveTwo(); interact(d, MISSION.targets.echo); d.drainEvents();
  d.state.player.hp = 91; d.state.player.potions = 2;
  const save = d.serialize(); assert.equal(save.version, 5);
  const recovered = new Dungeon({ saved: save });
  assert.equal(recovered.restored, true); assert.equal(recovered.state.status, 'paused');
  assert.equal(recovered.state.mission.echoRecovered, true);
  assert.equal(recovered.state.player.hp, 91); assert.equal(recovered.state.player.potions, 2);
  assert.deepEqual(recovered.state.enemies, d.state.enemies);
  assert.deepEqual(recovered.drainEvents(), []);
  save.state.mission.echoRecovered = false;
  assert.equal(recovered.state.mission.echoRecovered, true);
  recovered.resume(); tick(recovered, { interactPressed: true });
  assert.equal(recovered.drainEvents().some(e => e.type === 'echo_recovered'), false);
  const final = cleared(); interact(final, MISSION.targets.echo); interact(final, MISSION.targets.seal);
  const open = new Dungeon({ saved: final.serialize() });
  assert.equal(open.restored, true); assert.equal(open.state.portalActive, true);
  assert.deepEqual(open.state.mission, { echoRecovered: true, sealRestored: true, activated: [], runeIndex: 0 });
  assert.deepEqual(open.drainEvents(), []);
});

test('valid v1 and v2 saves migrate without resetting resources, enemies, action timing or rewards', () => {
  const inCombat=active();tick(inCombat,{attackPressed:true},.12);
  const reward=active();clearWave(reward);
  const final=cleared();
  for(const version of [1,2])for(const d of [new Dungeon(),inCombat,reward,waveTwo(),final]){
    const old=legacySnapshot(d,version),before=structuredClone(old);
    const result=validateSnapshot(old);
    assert.equal(result.ok,true,result.error);assert.deepEqual(old,before);
    assert.equal(result.snapshot.version,5);
    const loaded=new Dungeon({saved:JSON.stringify(old)});
    assert.equal(loaded.restored,true,loaded.loadError);
    const now=loaded.serialize();
    for(const k of ['hp','maxHp','energy','shadowEssence','potions','attackTimer','attackElapsed','attackKind','vz'])
      assert.equal(now.state.player[k],old.state.player[k],k);
    for(const k of ['x','y','z'])assert.equal(now.state.player[k],old.state.player[k]*WORLD.scale);
    assert.equal(now.state.player.cooldowns.lightning,0);
    assert.equal(now.state.kills,old.state.kills);assert.equal(now.state.roomKills,old.state.kills);
    assert.deepEqual(now.state.blessings,old.state.blessings);assert.deepEqual(now.state.blessingChoices,old.state.blessingChoices);
    assert.equal(now.seed,old.seed);assert.equal(now.rng,old.rng);
    for(let i=0;i<old.state.enemies.length;i++){
      for(const k of ['id','type','hp','maxHp','shield','state','timer','vz'])assert.equal(now.state.enemies[i][k],old.state.enemies[i][k]);
      for(const k of ['x','y','z'])assert.equal(now.state.enemies[i][k],old.state.enemies[i][k]*WORLD.scale);
    }
    assert.equal(now.state.projectiles.length,old.state.projectiles.length);
    for(let i=0;i<old.state.projectiles.length;i++)for(const k of ['id','vx','vy','vz','damage','ttl'])
      assert.equal(now.state.projectiles[i][k],old.state.projectiles[i][k]);
    assert.equal(validateSnapshot(now).ok,true);
    assert.deepEqual(new Dungeon({saved:now}).serialize(),now,'v5 cannot be scaled twice');
  }
});

test('a legacy open portal keeps its oath and reaches the next room; a completed pilot resumes at its conserved portal', () => {
  const d=cleared(),old=legacySnapshot(d);
  const resumed=new Dungeon({saved:old});resumed.resume();
  assert.equal(resumed.state.portalActive,true);assert.equal(getMissionView(resumed.state).step,'portal');
  assert.deepEqual(resumed.state.mission,{echoRecovered:true,sealRestored:true,activated:[],runeIndex:0});
  place(resumed,WORLD.portal);tick(resumed);
  assert.equal(resumed.state.status,'playing');assert.equal(resumed.state.roomIndex,1);
  assert.equal(resumed.drainEvents().filter(e=>['echo_recovered','seal_restored'].includes(e.type)).length,0);
  const legacyWon=structuredClone(old);legacyWon.state.status='won';
  const finished=new Dungeon({saved:legacyWon});
  assert.equal(finished.restored,true,finished.loadError);assert.equal(finished.state.status,'paused');assert.equal(finished.state.campaignComplete,false);assert.equal(finished.state.portalActive,true);
  assert.equal(finished.state.legacyCompleted,true);assert.equal(validateSnapshot(finished.serialize()).ok,true);
});

test('save validation rejects impossible mission flags and corrupt legacy portal state', () => {
  const early = active().serialize(), final = cleared().serialize();
  const cases = [
    () => { const v = structuredClone(early); delete v.state.mission; return v; },
    () => { const v = structuredClone(early); v.state.mission.echoRecovered = true; return v; },
    () => { const v = structuredClone(final); v.state.mission.echoRecovered = 'true'; return v; },
    () => { const v = structuredClone(final); v.state.mission.sealRestored = true; return v; },
    () => { const v = structuredClone(final); v.state.portalActive = true; return v; },
    () => { const v = legacySnapshot(active()); v.state.portalActive = true; return v; },
    () => { const v = legacySnapshot(cleared()); v.state.portalActive = false; return v; },
  ];
  for (const make of cases) assert.equal(validateSnapshot(make()).ok, false);
});

test('mission patch preserves the approved STATS and WAVES quantitative contracts byte for byte', () => {
  // This feature was explicitly authorized without any difficulty changes.
  const source = readFileSync(new URL('../engine.mjs', import.meta.url), 'utf8');
  const expected = { STATS: '7e1a9291956f12f3a7ca49b03f0f9c274f2de8787ec7485363c07d53f86d8375',
    WAVES: 'a432194d8e2a9839f1bcac3b881dcf30dbad2b6ae8fff1c4949235a7c0274aba' };
  for (const [name, hash] of Object.entries(expected)) {
    const match = source.match(new RegExp(`const ${name} = [\\s\\S]*?\\n[}\\]];`));
    assert.ok(match, `${name} missing`);
    assert.equal(createHash('sha256').update(match[0]).digest('hex'), hash, `${name} changed`);
  }
  const d = active();
  assert.equal(d.state.player.hp, 125); assert.equal(d.state.player.maxHp, 125);
  assert.equal(d.state.player.maxEnergy, 100); assert.equal(d.state.player.potions, 3);
  for (const count of [4, 6, 7]) {
    assert.equal(d.state.status, 'playing');
    assert.equal(d.state.enemies.length, count);
    assert.equal(d.state.waveEnemyTotal, count);
    if (count < 7) { clearWave(d); advance(d,d.state.waveTransitionTimer+.001); }
  }
});
