import test from 'node:test';
import assert from 'node:assert/strict';
import { Dungeon, WORLD, ROOMS, MISSION, LIGHTNING, STEERING, getMissionView, getRoomDefinition, floorAt, validateSnapshot } from '../engine.mjs';

const STEP=1/120;
const tick=(d,input={},dt=STEP)=>d.tick(dt,input);
const advance=(d,seconds,input={})=>{
  for(let t=0;t<seconds-1e-9;t+=STEP)d.tick(Math.min(STEP,seconds-t),input);
};
const place=(actor,x,y,z=0)=>Object.assign(actor,{x,y,z,vz:0,onGround:true});
const quiet=d=>{for(const e of d.state.enemies)if(!e.dead)Object.assign(e,{state:'stunned',timer:5});return d;};
const active=()=>{const d=new Dungeon({seed:12345});d.start();d.drainEvents();return quiet(d);};
const aim=(x,y)=>({pointerActive:true,aimX:x,aimY:y});
const clearWave=d=>{
  place(d.state.player,650,1115);
  Object.assign(d.state.player,{attackTimer:0,dashTimer:0,comboWindow:0,facing:{x:1,y:0}});
  d.state.enemies.forEach((e,i)=>Object.assign(e,{x:720+i*35,y:1115,z:0,vz:0,onGround:true,hp:1,state:'stunned',timer:5}));
  tick(d,{attackPressed:true,...aim(1700,1115)});advance(d,.65,aim(1700,1115));
};
const interact=(d,target)=>{place(d.state.player,target.x,target.y,target.z);tick(d,{interactPressed:true});};
const finishSanctuary=()=>{
  const d=active();
  for(let wave=1;wave<=3;wave++){
    clearWave(d);if(wave<3)advance(d,d.state.waveTransitionTimer+.001);
  }
  interact(d,MISSION.targets.echo);interact(d,MISSION.targets.seal);
  d.chooseBlessing(d.state.blessingChoices[0].id);d.drainEvents();
  return d;
};
const secondRoom=()=>{
  const d=finishSanctuary();interact(d,WORLD.portal);quiet(d);d.drainEvents();return d;
};
const breakWard=(d,key)=>{
  quiet(d);const ward=d.state.props.find(p=>p.key===key);
  place(d.state.player,ward.x-85,ward.y,ward.z);
  Object.assign(d.state.player,{attackTimer:0,dashTimer:0,comboWindow:0});
  advance(d,1.15,{attackHeld:true,...aim(ward.x,ward.y)});
  assert.equal(ward.state,'broken',key);
};
const valid=d=>assert.equal(validateSnapshot(d.serialize()).ok,true,validateSnapshot(d.serialize()).error);

test('the enlarged room scales geometry and spawns while keeping actor sizes and walk speed',()=>{
  assert.equal(WORLD.width,2000);assert.equal(WORLD.height,1250);
  assert.deepEqual(WORLD.spawn,{x:712.5,y:1000,z:0});
  assert.deepEqual(ROOMS.slice(0,2).map(r=>r.enemyCounts),[[4,6,7],[4,5,6]]);
  assert.equal(WORLD.totalEnemies,167);assert.equal(floorAt(1231.25,650),68.75);
  const d=active(),p=d.state.player;
  assert.equal(p.radius,22);assert.equal(d.state.enemies[0].radius,22);
  assert.equal(d.state.enemies[0].x,365*1.25);assert.equal(d.state.enemies[0].y,640*1.25);
  place(p,400,1100);advance(d,.2,{moveX:1});assert.ok(Math.abs(p.x-453)<1e-6);
  assert.ok(Object.isFrozen(getRoomDefinition(d.state).props));valid(d);
});

test('movement can steer an unreleased sword; its released direction stays fixed and the combo accepts a new direction',()=>{
  const d=active(),p=d.state.player;place(p,450,900);p.facing={x:1,y:0};
  tick(d,{attackPressed:true},.01);tick(d,{moveY:-1},.04);
  assert.equal(p.facing.y,-1);assert.equal(p.attackReleased,false);
  assert.ok(p.attackFacing.y<-.5 && p.attackFacing.x>0,'turn should be smooth before release');
  tick(d,{moveY:-1},.05);
  assert.equal(p.attackReleased,true);
  const released={...p.attackFacing},wave=d.drainEvents().find(e=>e.type==='wave');
  assert.deepEqual(wave.facing,released);
  tick(d,{moveY:1},.08);assert.deepEqual(p.attackFacing,released);assert.equal(p.facing.y,1);
  advance(d,.3,{moveX:-1,attackHeld:true});
  const next=d.drainEvents().find(e=>e.type==='attack'&&e.combo===2);
  assert.ok(next);assert.ok(next.facing.x<-.99);valid(d);
});

test('active pointer aim takes precedence, but keyboard aim is not inherited from a past hover',()=>{
  const d=active(),p=d.state.player;place(p,450,900);
  tick(d,{moveX:1,attackPressed:true,...aim(450,700)},.03);
  assert.ok(p.facing.y<-.99);assert.ok(p.attackFacing.y<-.99);
  tick(d,{moveX:1,pointerActive:false},.03);
  assert.equal(p.facing.x,1);assert.ok(p.attackFacing.x>0);
});

test('dash curves inside its cone without extending distance, duration, cooldown or invulnerability',()=>{
  const d=active(),p=d.state.player;place(p,450,1050);
  tick(d,{dashPressed:true,moveX:1});let path=p.x-450,last={x:p.x,y:p.y};
  for(let t=STEP;t<.14-1e-9;t+=STEP){
    tick(d,{moveY:-1},Math.min(STEP,.14-t));
    path+=Math.hypot(p.x-last.x,p.y-last.y);last={x:p.x,y:p.y};
    const angle=Math.abs(Math.atan2(p.dashDirection.y,p.dashDirection.x));
    assert.ok(angle<=STEERING.dashMaxAngle+1e-8);
  }
  assert.ok(p.y<1040 && p.x>570);assert.ok(Math.abs(path-140)<1e-5);
  assert.equal(p.dashTimer,0);assert.ok(p.invulnerable>.03&&p.invulnerable<.06);
  assert.ok(p.cooldowns.dash>.5&&p.cooldowns.dash<.53);valid(d);
});

test('solid cover stops a body, and breaking it creates a real walkable passage',()=>{
  const d=active(),p=d.state.player,cover=d.state.props.find(q=>q.key==='cover_west');
  place(p,650,930);advance(d,.6,{moveX:1});assert.ok(p.x<=758.01);
  assert.ok(Math.hypot(p.x-cover.x,p.y-cover.y)>=p.radius+cover.radius-.01);
  cover.hp=1;tick(d,{attackPressed:true,...aim(1000,930)});advance(d,.4,aim(1000,930));
  assert.equal(cover.state,'broken');advance(d,.6,{moveX:1});assert.ok(p.x>890);valid(d);
});

test('a jump onto a cover lands on its top, survives reload and can leave or fall when it breaks',()=>{
  const d=active(),p=d.state.player,cover=d.state.props.find(q=>q.key==='cover_west');
  place(p,820,1090);
  tick(d,{jumpPressed:true,moveY:-1});advance(d,71*STEP,{moveY:-1});advance(d,1);
  assert.equal(cover.state,'intact');assert.equal(p.onGround,true);
  assert.equal(p.z,cover.z+cover.height);assert.ok(Math.hypot(p.x-cover.x,p.y-cover.y)<cover.radius+p.radius);
  valid(d);
  const saved=d.serialize(),loaded=new Dungeon({saved});assert.equal(loaded.restored,true,loaded.loadError);
  loaded.resume();advance(loaded,.5);assert.equal(loaded.state.player.z,cover.height);
  advance(loaded,.8,{moveX:1});assert.ok(loaded.state.player.x>1000);assert.equal(loaded.state.player.z,0);
  assert.equal(loaded.state.player.onGround,true);valid(loaded);
  cover.hp=1;tick(d,{attackPressed:true,...aim(cover.x,cover.y)});advance(d,.7);
  assert.equal(cover.state,'broken');assert.equal(p.z,0);assert.equal(p.onGround,true);
  const before=p.x;advance(d,.3,{moveX:1});assert.ok(p.x>before+70);valid(d);
});

test('a breaking melee impact and its cyan wave cannot damage the enemy behind that same cover',()=>{
  const d=active(),p=d.state.player,cover=d.state.props.find(q=>q.key==='cover_west'),e=d.state.enemies[0];
  place(p,730,930);place(e,895,930);cover.hp=1;
  p.combo=2;p.comboWindow=1;const hp=e.hp;
  tick(d,{attackPressed:true,...aim(1100,930)});advance(d,.5,aim(1100,930));
  assert.equal(cover.state,'broken');assert.equal(e.hp,hp,'breaking a cover cannot grant a hit through it');
  assert.equal(d.state.projectiles.filter(q=>q.type==='wave').length,0);
  tick(d,{attackPressed:true,...aim(1100,930)});advance(d,.45,aim(1100,930));
  assert.ok(e.hp<hp,'a later attack can pass the rubble');valid(d);
});

test('a piercing wave terminates on the cover it breaks, before a farther enemy in the same sweep',()=>{
  const d=active(),p=d.state.player,cover=d.state.props.find(q=>q.key==='cover_west'),e=d.state.enemies[0];
  place(p,650,930);place(e,940,930);cover.hp=1;const hp=e.hp;
  tick(d,{attackPressed:true,...aim(1100,930)});advance(d,.45,aim(1100,930));
  assert.equal(cover.state,'broken');assert.equal(e.hp,hp);assert.equal(d.state.projectiles.length,0);valid(d);
});

test('cover intercepts enemy bolts and close melee without damaging the hero behind it',()=>{
  const ranged=active(),p=ranged.state.player,archer=ranged.state.enemies.find(e=>e.type==='archer');
  place(p,920,930);place(archer,650,930);
  Object.assign(archer,{state:'windup',timer:STEP,attackKind:'bolt',attackReleased:false,
    attackDirection:{x:1,y:0},attackTarget:{x:p.x,y:p.y,z:p.z}});
  advance(ranged,.5);assert.equal(p.hp,125);
  assert.equal(ranged.state.props.find(q=>q.key==='cover_west').hp,78);valid(ranged);
  const melee=active(),hero=melee.state.player,brute=melee.state.enemies.find(e=>e.type==='brute');
  place(hero,870,970);place(brute,760,970);
  Object.assign(brute,{state:'windup',timer:STEP,attackKind:'melee',attackReleased:false,attackDirection:{x:1,y:0}});
  tick(melee,{},.02);assert.equal(hero.hp,125);
  assert.equal(melee.state.props.find(q=>q.key==='cover_west').hp,65);valid(melee);
});

test('a sentinel routes around a pillar without entering its collision circle or becoming stuck',()=>{
  const d=active(),p=d.state.player,e=d.state.enemies[0],cover=d.state.props.find(q=>q.key==='cover_west');
  place(p,1000,930);place(e,650,930);Object.assign(e,{state:'approach',timer:0});
  for(let i=0;i<480;i++){
    tick(d);
    assert.ok(Math.hypot(e.x-cover.x,e.y-cover.y)>=e.radius+cover.radius-.05,'pursuer entered the cover');
  }
  assert.ok(e.x>895,`pursuer stuck at ${e.x},${e.y}`);valid(d);
});

test('the hanging brazier warns for .8 seconds then hits both sides once and leaves traversable rubble',()=>{
  const d=active(),p=d.state.player,e=d.state.enemies[0],h=d.state.props.find(q=>q.type==='hanging');
  d.state.enemies.forEach((enemy,i)=>place(enemy,1550+i*60,1110));
  place(p,1000,800);place(e,h.x,h.y);const hp=e.hp;
  tick(d,{lightningPressed:true,...aim(h.x,h.y)});advance(d,.25);
  assert.equal(h.state,'falling');assert.ok(h.timer>.7);
  assert.equal(e.hp,hp);place(p,h.x,h.y+50);
  const warning=d.drainEvents().find(q=>q.type==='prop_fall');
  assert.equal(warning.duration,.8);assert.equal(warning.radius,120);
  advance(d,.6);assert.equal(e.hp,hp);assert.equal(p.hp,125);
  advance(d,.22);assert.equal(h.state,'broken');assert.equal(h.timer,0);
  assert.equal(e.dead,true);assert.equal(p.hp,101);
  const impact=d.drainEvents().filter(q=>q.type==='prop_break'&&q.propId===h.id);assert.equal(impact.length,1);
  advance(d,.5,{moveY:-1});assert.ok(p.y<h.y);assert.equal(p.hp,101);valid(d);
});

test('lightning pays its cost, obeys cooldown and chains to only one visible target within range',()=>{
  const d=active(),p=d.state.player,[first,second,third]=d.state.enemies;
  place(p,450,900);place(first,650,900);place(second,755,925);place(third,720,1020);
  const hp=[first.hp,second.hp,third.hp];
  tick(d,{lightningPressed:true,...aim(1000,900)});
  assert.equal(p.energy,76);assert.equal(p.attackKind,'lightning');assert.equal(p.anim,'cast');
  assert.equal(d.state.projectiles.length,0);advance(d,.1);
  const id=d.state.projectiles[0].id;tick(d,{lightningPressed:true,...aim(1000,900)});
  assert.equal(d.state.projectiles[0].id,id);assert.equal(d.state.projectiles.length,1);
  advance(d,.25);assert.equal(first.hp,hp[0]-34);
  assert.ok(Math.abs(second.hp-(hp[1]-34*.65))<1e-8);assert.equal(third.hp,hp[2]);
  const arcs=d.drainEvents().filter(q=>q.type==='lightning_chain');assert.equal(arcs.length,1);
  assert.equal(arcs[0].enemyId,second.id);assert.ok(arcs[0].from&&arcs[0].to);
  advance(d,1.4);tick(d,{lightningPressed:true,...aim(1000,900)});advance(d,.1);
  assert.equal(d.drainEvents().filter(q=>q.type==='lightning').length,1);valid(d);
});

test('lightning cannot chain or pierce through cover, and cannot hit a different vertical layer',()=>{
  const d=active(),p=d.state.player,[first,second]=d.state.enemies;
  place(p,500,930);place(first,750,930);place(second,885,930);const hp=second.hp;
  tick(d,{lightningPressed:true,...aim(1100,930)});advance(d,.3);
  assert.equal(first.hp,20);assert.equal(second.hp,hp);
  assert.equal(d.drainEvents().filter(q=>q.type==='lightning_chain').length,0);
  const stopped=active(),enemy=stopped.state.enemies[0];place(stopped.state.player,650,930);place(enemy,940,930);
  tick(stopped,{lightningPressed:true,...aim(1100,930)});advance(stopped,.4);
  assert.equal(enemy.hp,54);assert.equal(stopped.state.props.find(q=>q.key==='cover_west').hp,56);
  const height=active(),high=height.state.enemies[0];place(height.state.player,450,900);place(high,650,900,260);
  high.onGround=false;tick(height,{lightningPressed:true,...aim(1000,900)});advance(height,.23);
  assert.equal(high.hp,54);
});

test('a falling object and an in-flight lightning save resume deterministically and pause leaks no time or inputs',()=>{
  const d=active(),p=d.state.player,h=d.state.props.find(q=>q.type==='hanging');
  d.state.enemies.forEach((enemy,i)=>place(enemy,1550+i*60,1110));
  place(p,1000,800);tick(d,{lightningPressed:true,...aim(h.x,h.y)});advance(d,.25);
  assert.equal(h.state,'falling');place(p,450,900);
  advance(d,.08);p.cooldowns.lightning=0;tick(d,{lightningPressed:true,...aim(1500,900)});advance(d,.1);
  const saved=d.serialize();valid(d);const resumed=new Dungeon({saved});
  assert.equal(resumed.restored,true,resumed.loadError);assert.equal(resumed.state.status,'paused');
  const paused=resumed.serialize();resumed.tick(5,{lightningPressed:true,attackHeld:true});
  assert.deepEqual(resumed.serialize(),paused);
  resumed.resume();advance(d,.9);advance(resumed,.9);assert.deepEqual(resumed.serialize(),d.serialize());
  valid(resumed);
});

test('room transition preserves blessings, grants its documented capped recovery once and starts four enemies immediately',()=>{
  const d=finishSanctuary(),p=d.state.player,blessings=[...d.state.blessings];
  Object.assign(p,{hp:60,energy:40,potions:1,shadowEssence:20});
  interact(d,WORLD.portal);
  assert.equal(d.state.roomIndex,1);assert.equal(d.state.status,'playing');assert.equal(d.state.wave,1);
  assert.equal(d.state.enemies.length,4);assert.equal(d.state.kills,17);assert.equal(d.state.roomKills,0);
  assert.deepEqual(d.state.blessings,blessings);assert.equal(p.hp,60+p.maxHp*.2);
  assert.equal(p.potions,2);assert.ok(Math.abs(p.shadowEssence-(40+6*STEP))<1e-8);assert.equal(p.x,WORLD.spawn.x);
  const entry=d.drainEvents().filter(e=>e.type==='room_enter');assert.equal(entry.length,1);
  assert.deepEqual({...entry[0].recovery,shadowEssence:20},{hp:p.maxHp*.2,energy:25,shadowEssence:20,potions:1});
  assert.ok(Math.abs(entry[0].recovery.shadowEssence-20)<1e-8);
  assert.deepEqual(d.state.mission,{echoRecovered:false,sealRestored:false,activated:[],runeIndex:0});
  const saved=d.serialize(),restored=new Dungeon({saved});restored.resume();tick(restored);
  assert.equal(restored.state.player.hp,p.hp);assert.equal(restored.drainEvents().some(e=>e.type==='room_enter'),false);valid(restored);
});

test('only player attacks break story wards; their gate and memory enforce the correct order',()=>{
  const d=secondRoom(),room=getRoomDefinition(d.state),gate=d.state.props.find(q=>q.type==='gate');
  assert.equal(getMissionView(d.state).step,'wards');assert.equal(getMissionView(d.state).canInteract,false);
  interact(d,room.mission.targets.echo);assert.equal(d.state.mission.echoRecovered,false);
  place(d.state.player,1400,565,137.5);advance(d,.5,{moveX:1});assert.ok(d.state.player.x<=1458.01);
  const ward=d.state.props.find(q=>q.key==='ward_west'),archer=d.state.enemies.find(e=>e.type==='archer');
  place(archer,ward.x-170,ward.y);
  Object.assign(archer,{state:'windup',timer:STEP,attackKind:'bolt',attackReleased:false,
    attackDirection:{x:1,y:0},attackTarget:{x:ward.x+100,y:ward.y,z:0}});
  advance(d,.55);assert.equal(ward.hp,70);assert.equal(ward.state,'intact');
  breakWard(d,'ward_west');assert.equal(gate.state,'intact');assert.equal(getMissionView(d.state).secondary,'Âncoras 1/2');
  breakWard(d,'ward_east');assert.equal(gate.state,'open');assert.equal(getMissionView(d.state).step,'echo');
  place(d.state.player,1400,565,137.5);advance(d,1.4,{moveX:1});assert.ok(d.state.player.x>1740);
  interact(d,room.mission.targets.echo);assert.equal(d.state.mission.echoRecovered,true);
  interact(d,room.mission.targets.seal);assert.equal(d.state.mission.sealRestored,false,'combat must also finish');
  valid(d);
});

test('the first two rooms preserve 32 foes and two seal choices before continuing into the Forjas',()=>{
  const d=secondRoom(),room=getRoomDefinition(d.state);
  breakWard(d,'ward_west');breakWard(d,'ward_east');interact(d,room.mission.targets.echo);
  for(const count of [4,5,6]){
    assert.equal(d.state.enemies.filter(e=>!e.dead).length,count);clearWave(d);
    valid(d);
    if(count<6){
      assert.equal(d.state.blessingChoices.length,0);
      const saved=d.serialize(),resumed=new Dungeon({saved});assert.equal(resumed.state.status,'paused');
      assert.equal(resumed.state.waveTransitionTimer,d.state.waveTransitionTimer);
      advance(d,d.state.waveTransitionTimer+.001);
    }
  }
  assert.equal(d.state.kills,32);assert.equal(d.state.roomKills,15);
  assert.equal(d.state.blessings.length,1);assert.equal(new Set(d.state.blessings).size,1);
  assert.equal(getMissionView(d.state).step,'seal');assert.equal(d.state.portalActive,false);
  interact(d,room.mission.targets.seal);assert.equal(getMissionView(d.state).progress,'4/4');
  assert.equal(d.state.status,'blessing');d.chooseBlessing(d.state.blessingChoices[0].id);
  assert.equal(d.state.blessings.length,2);
  interact(d,WORLD.portal);assert.equal(d.state.status,'playing');assert.equal(d.state.roomIndex,2);valid(d);
  assert.equal(d.drainEvents().filter(e=>e.type==='victory').length,0);
  d.pause();const frozen=d.serialize();advance(d,1,{attackHeld:true,lightningPressed:true});assert.deepEqual(d.serialize(),frozen);
  d.restart();assert.equal(d.state.roomIndex,0);assert.equal(d.state.kills,0);assert.equal(d.state.blessings.length,0);
  assert.equal(d.state.props.every(p=>p.state==='intact'),true);valid(d);
});

test('snapshot validation rejects impossible props, gate order, room progress, ray state and pending hazards',()=>{
  const room0=active().serialize(),room1=secondRoom().serialize();
  const cases=[
    ()=>{const s=structuredClone(room0);s.state.props[0].x+=10;return s;},
    ()=>{const s=structuredClone(room0);s.state.props[0].id=s.state.enemies[0].id;return s;},
    ()=>{const s=structuredClone(room0);s.state.props[2].state='falling';s.state.props[2].hp=0;s.state.props[2].timer=2;return s;},
    ()=>{const s=structuredClone(room0);s.state.roomKills=3;return s;},
    ()=>{const s=structuredClone(room0);s.state.player.cooldowns.lightning=-1;return s;},
    ()=>{const s=structuredClone(room0);s.state.player.dashOrigin={x:0,y:0};return s;},
    ()=>{const s=structuredClone(room1);const g=s.state.props.find(p=>p.type==='gate');g.state='open';g.hp=0;return s;},
    ()=>{const s=structuredClone(room1);s.state.mission.echoRecovered=true;return s;},
  ];
  for(const make of cases)assert.equal(validateSnapshot(make()).ok,false);
  const ray=active();tick(ray,{lightningPressed:true});advance(ray,.1);const wrong=ray.serialize();
  wrong.state.projectiles[0].chainRemaining=4;assert.equal(validateSnapshot(wrong).ok,false);
});

test('a real published v0.4 combat snapshot upgrades once and still passes the original legacy constraints',()=>{
  for(const version of [1,2]){
    const old=structuredClone(LEGACY_V2_CAPTURE);old.version=version;
    if(version===1)delete old.state.mission;
    const before=structuredClone(old),d=new Dungeon({saved:old});
    assert.equal(d.restored,true,d.loadError);assert.deepEqual(old,before);
    assert.equal(d.state.status,'paused');assert.equal(d.state.player.x,712.5);assert.equal(d.state.player.y,1000);
    assert.equal(d.state.player.hp,91);assert.equal(d.state.player.potions,2);assert.equal(d.state.player.shadowEssence,57);
    assert.equal(d.state.player.attackTimer,old.state.player.attackTimer);
    assert.deepEqual(d.state.enemies.map(e=>[e.id,e.hp,e.state,e.timer]),old.state.enemies.map(e=>[e.id,e.hp,e.state,e.timer]));
    assert.deepEqual(d.state.projectiles.map(e=>[e.id,e.vx,e.vy,e.ttl,e.damage]),old.state.projectiles.map(e=>[e.id,e.vx,e.vy,e.ttl,e.damage]));
    assert.equal(d.state.props.length,3);assert.equal(d.serialize().nextId,old.nextId+3);valid(d);
    assert.deepEqual(new Dungeon({saved:d.serialize()}).serialize(),d.serialize());
  }
  const invalid=structuredClone(LEGACY_V2_CAPTURE);invalid.state.projectiles[0].x=1540;
  assert.equal(validateSnapshot(invalid).ok,false,'legacy coordinates must be checked with legacy limits first');
});

test('migration preserves actor positions and retires new covers that would otherwise entomb old saves',()=>{
  const old=structuredClone(LEGACY_V2_CAPTURE);
  Object.assign(old.state.player,{x:820/WORLD.scale,y:930/WORLD.scale,z:0});
  Object.assign(old.state.enemies[0],{x:1410/WORLD.scale,y:1000/WORLD.scale,z:0});
  const d=new Dungeon({saved:old});assert.equal(d.restored,true,d.loadError);
  assert.equal(d.state.player.x,820);assert.equal(d.state.player.y,930);assert.equal(d.state.player.hp,91);
  assert.equal(d.state.enemies[0].x,1410);assert.equal(d.state.enemies[0].hp,old.state.enemies[0].hp);
  assert.deepEqual(d.state.props.filter(p=>p.type==='cover').map(p=>[p.state,p.hp]),[['broken',0],['broken',0]]);
  assert.equal(d.state.props.find(p=>p.type==='hanging').state,'intact');valid(d);
});

// Real live snapshot produced by the published v0.4 engine, SHA256 d20b5b2a27172a3c5526a4e2cb41119c3b2f19d7093c38e680cf8d17e14cb440.
const LEGACY_V2_CAPTURE = {
  "version": 2,
  "seed": 12345,
  "rng": 12345,
  "nextId": 8,
  "state": {
    "status": "playing",
    "time": 0.12000000000000005,
    "roomName": "Santuário das Marés Rúnicas",
    "wave": 1,
    "kills": 0,
    "totalEnemies": 17,
    "waveEnemyTotal": 4,
    "waveKills": 0,
    "waveCleared": false,
    "portalActive": false,
    "player": {
      "x": 570,
      "y": 800,
      "z": 0,
      "radius": 22,
      "vz": 0,
      "onGround": true,
      "hp": 91,
      "maxHp": 125,
      "energy": 100,
      "maxEnergy": 100,
      "potions": 2,
      "maxPotions": 3,
      "shadow": false,
      "shadowEssence": 57,
      "maxShadowEssence": 100,
      "facing": {
        "x": 1,
        "y": 0
      },
      "anim": "attack",
      "animTime": 0.11200000000000004,
      "attackTimer": 0.1999999999999999,
      "dashTimer": 0,
      "invulnerable": 0,
      "cooldowns": {
        "dash": 0,
        "special": 0
      },
      "combo": 1,
      "comboWindow": 0.938,
      "attackElapsed": 0.12000000000000005,
      "attackDuration": 0.32,
      "attackReleased": true,
      "attackQueued": false,
      "attackKind": "sword",
      "attackFacing": {
        "x": 1,
        "y": 0
      },
      "dashDirection": {
        "x": 0,
        "y": -1
      },
      "jumpsUsed": 0,
      "coyote": 0.11,
      "jumpBuffer": 0,
      "hurtTimer": 0,
      "blocking": false,
      "blockWasHeld": false,
      "parryTimer": 0,
      "lastSafe": {
        "x": 570,
        "y": 800,
        "z": 0
      }
    },
    "enemies": [
      {
        "id": 1,
        "type": "sentinel",
        "x": 374.4237346766636,
        "y": 653.4709595961281,
        "z": 0,
        "vz": 0,
        "onGround": true,
        "radius": 22,
        "hp": 54,
        "maxHp": 54,
        "facing": {
          "x": 0.799466543131999,
          "y": 0.6007106178623545
        },
        "state": "flank",
        "timer": 0,
        "animTime": 0.11200000000000004,
        "dead": false,
        "shield": 0,
        "maxShield": 0,
        "phase": 1,
        "attackKind": "",
        "attackDirection": {
          "x": 0,
          "y": 1
        },
        "attackTarget": {
          "x": 570,
          "y": 800,
          "z": 0
        },
        "attackReleased": false,
        "hurtTimer": 0,
        "flankSign": 1
      },
      {
        "id": 2,
        "type": "sentinel",
        "x": 798.9474775625645,
        "y": 662.1702633530114,
        "z": 0,
        "vz": 0,
        "onGround": true,
        "radius": 22,
        "hp": 54,
        "maxHp": 54,
        "facing": {
          "x": -0.8561254602419015,
          "y": 0.5167680295118813
        },
        "state": "flank",
        "timer": 0,
        "animTime": 0.11200000000000004,
        "dead": false,
        "shield": 0,
        "maxShield": 0,
        "phase": 1,
        "attackKind": "",
        "attackDirection": {
          "x": 0,
          "y": 1
        },
        "attackTarget": {
          "x": 570,
          "y": 800,
          "z": 0
        },
        "attackReleased": false,
        "hurtTimer": 0,
        "flankSign": -1
      },
      {
        "id": 3,
        "type": "archer",
        "x": 1169.379613565148,
        "y": 799.1295242832207,
        "z": 0,
        "vz": 0,
        "onGround": true,
        "radius": 21,
        "hp": 46,
        "maxHp": 46,
        "facing": {
          "x": -0.9999989454220095,
          "y": 0.0014522929694207297
        },
        "state": "windup",
        "timer": 0.764,
        "animTime": 0.016,
        "dead": false,
        "shield": 0,
        "maxShield": 0,
        "phase": 1,
        "attackKind": "bolt",
        "attackDirection": {
          "x": -0.9999989454220095,
          "y": 0.0014522929694207297
        },
        "attackTarget": {
          "x": 570,
          "y": 800,
          "z": 0
        },
        "attackReleased": false,
        "hurtTimer": 0,
        "flankSign": 1
      },
      {
        "id": 4,
        "type": "brute",
        "x": 1269.6258658307488,
        "y": 666.9725466378162,
        "z": 0,
        "vz": 0,
        "onGround": true,
        "radius": 31,
        "hp": 114,
        "maxHp": 114,
        "facing": {
          "x": -0.9823990690579583,
          "y": 0.18679418918707547
        },
        "state": "guard",
        "timer": 0,
        "animTime": 0.11200000000000004,
        "dead": false,
        "shield": 62,
        "maxShield": 62,
        "phase": 1,
        "attackKind": "",
        "attackDirection": {
          "x": 0,
          "y": 1
        },
        "attackTarget": {
          "x": 570,
          "y": 800,
          "z": 0
        },
        "attackReleased": false,
        "hurtTimer": 0,
        "flankSign": -1
      }
    ],
    "mission": {
      "echoRecovered": false,
      "sealRestored": false
    },
    "projectiles": [
      {
        "id": 6,
        "type": "wave",
        "x": 613.04,
        "y": 800,
        "z": 40,
        "vx": 720,
        "vy": 0,
        "vz": 0,
        "ttl": 0.848,
        "damage": 14,
        "radius": 25,
        "heightRadius": 25,
        "owner": "player",
        "hitIds": [],
        "special": false,
        "combo": 1,
        "sourceId": 0
      }
    ],
    "effects": [
      {
        "id": 5,
        "type": "slash",
        "x": 570,
        "y": 800,
        "z": 0,
        "ttl": 0.22599999999999998,
        "maxTtl": 0.25,
        "radius": 116,
        "facing": {
          "x": 1,
          "y": 0
        },
        "color": "#74f7ff"
      },
      {
        "id": 7,
        "type": "telegraph",
        "x": 1169.379613565148,
        "y": 799.1295242832207,
        "z": 0,
        "ttl": 0.764,
        "maxTtl": 0.78,
        "radius": 160,
        "facing": {
          "x": -0.9999989454220095,
          "y": 0.0014522929694207297
        },
        "color": "#ffb57b"
      }
    ],
    "blessingChoices": [],
    "blessings": [],
    "message": "Onda 1/3 · 4 adversários. Use a esquiva e a onda da espada."
  }
};
