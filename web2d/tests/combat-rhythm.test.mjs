import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Dungeon, CLASSES, ROOMS, CAMPAIGN, ENEMY_ROLES, BLESSINGS, WAVE_BREATHER,
  getMissionTargets, validateSnapshot } from '../engine.mjs';
import { BLESSING_SOURCES, selectBlessingChoices, getBlessingContext } from '../blessings.mjs';

const STEP=1/120,clone=structuredClone;
const advance=(d,seconds,input={})=>{for(let t=0;t<seconds-1e-9;t+=STEP)d.tick(Math.min(STEP,seconds-t),input);};
const place=(actor,x,y,z=0)=>Object.assign(actor,{x,y,z,vz:0,onGround:true});
const valid=d=>{const result=validateSnapshot(d.serialize());assert.equal(result.ok,true,result.error);};
const create=(options={})=>{const d=new Dungeon({seed:73,runId:'combat-v5-test',...options});d.start();return d;};
const arena=(d,role=null)=>{
  place(d.state.player,400,1100);d.state.player.facing={x:1,y:0};
  for(const [i,e] of d.state.enemies.entries()){
    place(e,1350+i*115,1060);Object.assign(e,{state:'stunned',timer:5});
  }
  d.drainEvents();
  const type=role?ENEMY_ROLES[role].type:'sentinel',e=d.state.enemies.find(e=>e.type===type);
  if(role)e.role=role;
  return e;
};
const clear=d=>{for(const e of d.state.enemies)d._damageEnemy(e,100000,d.state.player,'fixture');d._checkWave();};
const next=d=>advance(d,d.state.waveTransitionTimer+.0001);
const waves=d=>{while(d.state.wave<ROOMS[d.state.roomIndex].enemyCounts.length||!d.state.waveCleared){if(d.state.waveCleared)next(d);else clear(d);}};
const interact=(d,t)=>{place(d.state.player,t.x,t.y,t.z);d.tick(.0001,{interactPressed:true});};
const finishMission=d=>{
  for(const prop of d.state.props)if(prop.type==='ward')d._damageProp(prop,100000,d.state.player,'fixture');
  for(const target of getMissionTargets(d.state).filter(t=>t.interactable&&!['seal','side_portal'].includes(t.type)))interact(d,target);
  if(!ROOMS[d.state.roomIndex].optional)interact(d,ROOMS[d.state.roomIndex].mission.targets.seal);
};
const sealOffer=(options={})=>{const d=create(options);waves(d);finishMission(d);return d;};
const v4=JSON.parse(readFileSync(new URL('fixtures/campaign-v4-saves.json',import.meta.url),'utf8'));

// These tests inspect the simulation and real action/mission transitions.
// Accelerated kills arrange graph coverage; they are not human playtests.
test('all classes release E, R and Fury only at the declared action moment, exactly once',()=>{
  const actions=[['specialPressed','special',.16,.44],['lightningPressed','lightning',.10,.32],['ultimatePressed','fury',.24,.52]];
  for(const cfg of CLASSES)for(const [input,event,release,duration] of actions){
    const d=create({classId:cfg.id}),p=d.state.player;arena(d);p.fury=100;
    d.tick(.001,{[input]:true,attackPressed:true,attackHeld:true});
    assert.equal(p.attackReleaseAt,release);assert.equal(p.attackDuration,duration);assert.equal(p.attackSerial,1);
    assert.equal(p.attackKind,input==='ultimatePressed'?'ultimate':event==='special'?'special':'lightning');
    assert.equal(p.anim,'cast');assert.equal(p.attackQueued,false);
    assert.equal(d.drainEvents().some(e=>e.type===event),false);assert.equal(d.state.projectiles.length,0);
    advance(d,release-.002,{attackHeld:true});assert.equal(p.attackReleased,false);assert.equal(p.furyTimer,0);
    d.tick(.001,{attackPressed:true});assert.equal(p.attackReleased,true);assert.equal(p.attackQueued,false);
    assert.equal(d.drainEvents().filter(e=>e.type===event).length,1,`${cfg.id} ${event}`);
    if(event==='fury')assert.equal(p.furyTimer,6);
    advance(d,duration-release+.02);assert.equal(d.drainEvents().some(e=>e.type===event),false);valid(d);
  }
});

test('dash cancels an unreleased cast with a refund, but never refunds a released power or creates a ghost',()=>{
  for(const key of ['specialPressed','lightningPressed','ultimatePressed']){
    const d=create(),p=d.state.player;arena(d);p.energy=60;p.fury=100;
    d.tick(.001,{[key]:true});advance(d,.035);
    const before=p.energy,pending=p.pendingCost,cd=p.attackKind;assert.equal(p.attackReleased,false);
    d.tick(.001,{dashPressed:true,moveX:1});
    assert.ok(Math.abs(p.energy-Math.min(p.maxEnergy,before+.013+pending))<1e-8);
    assert.equal(p.pendingCost,0);assert.equal(p.pendingFury,0);assert.equal(p.attackKind,'');
    if(key==='ultimatePressed')assert.equal(p.fury,100);else assert.equal(p.cooldowns[cd],0);
    advance(d,.6);assert.equal(d.state.projectiles.length,0);
    assert.equal(d.drainEvents().some(e=>['special','lightning','fury'].includes(e.type)),false);valid(d);
  }
  const released=create(),p=released.state.player;arena(released);p.energy=60;
  released.tick(.001,{specialPressed:true});advance(released,.159);assert.equal(p.attackReleased,true);
  const energy=p.energy,shotIds=released.state.projectiles.map(a=>a.id);
  released.tick(.001,{dashPressed:true,moveY:-1});assert.ok(Math.abs(p.energy-energy-.013)<1e-8);
  assert.ok(p.cooldowns.special>3);assert.deepEqual(released.state.projectiles.map(a=>a.id),shotIds);
  advance(released,.3);assert.equal(released.drainEvents().filter(e=>e.type==='special').length,1);valid(released);
});

test('pre-release snapshots resume the same direction, cost and single impact; pause leaks no time',()=>{
  for(const input of ['specialPressed','lightningPressed','ultimatePressed']){
    const d=create();arena(d);d.state.player.fury=100;
    d.tick(.035,{[input]:true,moveY:-1});valid(d);
    const restored=new Dungeon({saved:d.serialize()});assert.equal(restored.restored,true,restored.loadError);
    const frozen=restored.serialize();restored.tick(10,{dashPressed:true,[input]:true});assert.deepEqual(restored.serialize(),frozen);
    restored.resume();d.drainEvents();restored.drainEvents();
    advance(d,.6,{moveX:1});advance(restored,.6,{moveX:1});assert.deepEqual(d.serialize(),restored.serialize());
    assert.deepEqual(d.drainEvents(),restored.drainEvents());valid(restored);
  }
});

test('hurt does not hide or cancel a reserved release; released direction stays fixed and serials increase',()=>{
  const d=create(),p=d.state.player;arena(d);p.facing={x:1,y:0};
  d.tick(.035,{specialPressed:true,moveY:-1});
  d._damagePlayer(5,{x:p.x+20,y:p.y,z:p.z});
  d.tick(.035,{moveY:-1,attackPressed:true});assert.equal(p.anim,'cast');assert.equal(p.attackKind,'special');
  advance(d,.09,{moveY:-1});assert.equal(p.attackReleased,true);const facing=clone(p.attackFacing);
  advance(d,.1,{moveX:1});assert.deepEqual(p.attackFacing,facing);assert.equal(p.facing.x,1);
  advance(d,.3);d.tick(.001,{attackPressed:true});assert.equal(p.attackSerial,2);assert.equal(p.attackKind,'sword');valid(d);
});

test('authored encounters retain type/HP budgets but vary roles, pressures and spawn angles across the route',()=>{
  assert.equal(Object.keys(ENEMY_ROLES).length,7);assert.equal(CAMPAIGN.totalEnemies,167);
  const signatures=[];
  for(const room of ROOMS){
    assert.equal(room.encounters.length,room.waves.length);
    for(const [i,encounter] of room.encounters.entries()){
      assert.equal(encounter.roles.length,room.enemyCounts[i]);assert.ok(encounter.title&&encounter.intent);
      encounter.roles.forEach((role,j)=>assert.equal(ENEMY_ROLES[role].type,room.waves[i][j][0]));
      if(room.index>=2&&room.index<=10)signatures.push(encounter.roles.join(','));
    }
  }
  assert.ok(new Set(signatures).size>=18,'encounter roles must not collapse into the former repeated three-wave template');
  const positions=ROOMS.slice(2,11).map(r=>JSON.stringify(r.waves.map(w=>w.map(e=>e.slice(1,3)))));
  assert.equal(new Set(positions).size,9);
  for(const room of ROOMS.slice(2,11))assert.deepEqual(room.enemyCounts,[4,5,6]);
});

test('charger locks its warning, sweeps one hit in a straight lane and exposes a real recovery window',()=>{
  const d=create(),e=arena(d,'charger'),p=d.state.player;place(e,680,1100);Object.assign(e,{state:'approach',timer:0});
  d.tick(.001);assert.equal(e.state,'windup');assert.equal(e.attackKind,'charge');assert.equal(e.attackWindup,.62);
  const direction=clone(e.attackDirection),target=clone(e.attackTarget),hp=p.hp;
  // Move toward the charging line after its warning; it does not retarget.
  place(p,470,1100);advance(d,.62);assert.deepEqual(e.attackDirection,direction);assert.deepEqual(e.attackTarget,target);
  advance(d,.42);assert.equal(e.state,'recover');assert.ok(e.timer>.93);assert.equal(e.y,1100);
  assert.ok(Math.abs(e.x-(680-660*.42))<1e-5);assert.equal(p.hp,hp-13);
  const after=p.hp;advance(d,.5);assert.equal(e.state,'recover');assert.equal(p.hp,after);valid(d);
});

test('charge cannot bend around cover, follow a sidestep, cross height or continue through a perfect parry',()=>{
  const cover=create(),e=arena(cover,'charger'),p=cover.state.player;
  place(e,680,930);place(p,980,930);cover._windup(e,'charge');advance(cover,.62+.42);
  assert.equal(p.hp,125);assert.ok(e.x<=758.01);assert.equal(e.y,930);assert.equal(e.state,'recover');valid(cover);
  const dodge=create(),de=arena(dodge,'charger'),dp=dodge.state.player;place(de,680,1100);dodge._windup(de,'charge');
  place(dp,400,1000);advance(dodge,.62+.42);assert.equal(dp.hp,125);assert.equal(de.y,1100);valid(dodge);
  const high=create(),he=arena(high,'charger'),hp=high.state.player;place(he,680,1100);high._windup(he,'charge');
  advance(high,.62);place(hp,490,1100,240);hp.onGround=false;hp.vz=760;advance(high,.42);assert.equal(hp.hp,125);valid(high);
  const parry=create(),pe=arena(parry,'charger'),pp=parry.state.player;place(pe,600,1100);parry._windup(pe,'charge');advance(parry,.62);
  place(pp,pe.x-60,pe.y);pp.facing={x:1,y:0};parry.tick(.04,{blockHeld:true});
  assert.equal(pp.hp,125);assert.equal(pe.state,'stunned');assert.ok(pe.timer>.6);const stopped=pe.x;
  advance(parry,.2);assert.equal(pe.x,stopped);valid(parry);
});

test('hexer leaves a fixed warned ground mark, deals one scaled hit and respects jumping and relocation',()=>{
  const make=()=>{const d=create(),e=arena(d,'hexer');place(e,900,1100);d._windup(e,'hex');advance(d,.65);return {d,e,h:d.state.hazards.find(h=>h.type==='enemy')};};
  const airborne=create(),caster=arena(airborne,'hexer');place(airborne.state.player,400,1100,150);airborne.state.player.onGround=false;
  airborne._windup(caster,'hex');assert.equal(caster.attackTarget.z,0,'ground warning must not float at the jumping hero height');
  const {d,e,h}=make();assert.ok(h);assert.equal(h.radius,82);assert.equal(h.timer,.9);assert.equal(h.enemyDamage,0);
  assert.equal(h.x,400);assert.equal(h.y,1100);const p=d.state.player,hp=p.hp;advance(d,.89);assert.equal(p.hp,hp);
  advance(d,.02);assert.equal(p.hp,hp-12);const hurt=p.hp;advance(d,.18);assert.equal(p.hp,hurt);assert.equal(e.hp,e.maxHp);valid(d);
  const moved=make();place(moved.d.state.player,600,1100);advance(moved.d,.92);assert.equal(moved.d.state.player.hp,125);valid(moved.d);
  const jumped=make();jumped.h.timer=.001;place(jumped.d.state.player,400,1100,90);jumped.d.state.player.onGround=false;
  jumped.d.tick(.001);assert.equal(jumped.d.state.player.hp,125);valid(jumped.d);
});

test('cantor shields one visible ally without healing, stacking or self-protection; death and stun break it immediately',()=>{
  const make=()=>{const d=create(),e=arena(d,'cantor'),ally=d.state.enemies.find(a=>a.type==='brute');
    place(e,900,1100);place(ally,750,1100);Object.assign(e,{state:'approach',timer:0});ally.hp=80;
    d.tick(.001);assert.equal(e.attackKind,'ward');assert.equal(e.wardTargetId,ally.id);advance(d,.8);return {d,e,ally};};
  const {d,e,ally}=make();assert.equal(ally.supportShield,18);assert.equal(ally.hp,80);assert.equal(e.supportShield,0);
  assert.equal(ally.supportSourceId,e.id);assert.equal(d._supportCandidate(e),null);
  const before=ally.hp;d._damageEnemy(ally,7,{x:ally.x+100,y:ally.y,z:0},'fixture');
  assert.equal(ally.supportShield,11);assert.equal(ally.hp,before);valid(d);
  const restored=new Dungeon({saved:d.serialize()});assert.equal(restored.restored,true,restored.loadError);restored.resume();
  const source=restored.state.enemies.find(a=>a.id===e.id),target=restored.state.enemies.find(a=>a.id===ally.id);
  restored._damageEnemy(source,10000,restored.state.player,'fixture');assert.equal(target.supportShield,0);assert.equal(target.supportSourceId,0);valid(restored);
  d._enemyState(e,'stunned',.7);assert.equal(ally.supportShield,0);assert.equal(ally.supportTimer,0);valid(d);
  const expires=make();place(expires.e,1800,1100);advance(expires.d,4.02);assert.equal(expires.ally.supportShield,0);valid(expires.d);
});

test('a support cast cannot cross cover or elevation, and a bulwark is vulnerable during recovery',()=>{
  const d=create(),e=arena(d,'cantor'),ally=d.state.enemies.find(a=>a.type==='brute');
  place(e,700,930);place(ally,940,930);assert.equal(d._supportCandidate(e),null);
  d._windup(e,'ward',ally);advance(d,.8);assert.equal(ally.supportShield,0);valid(d);
  place(e,450,780);place(ally,500,780,137.5);assert.equal(d._supportCandidate(e),null);
  const shield=create(),brute=arena(shield,'bulwark');place(brute,500,1100);brute.facing={x:-1,y:0};
  Object.assign(brute,{state:'recover',timer:1});const health=brute.hp,guard=brute.shield;
  shield._damageEnemy(brute,21,shield.state.player,'sword');assert.equal(brute.hp,health-21);assert.equal(brute.shield,guard);valid(shield);
});

test('wave breathing remains playable, grants old recovery once, freezes on pause and resumes without a modal',()=>{
  const d=create();for(const e of d.state.enemies)d._damageEnemy(e,10000,d.state.player,'fixture');
  const p=d.state.player;p.hp=50;p.energy=20;d._checkWave();
  assert.equal(d.state.status,'playing');assert.equal(p.hp,62);assert.equal(p.energy,50);assert.equal(d.state.waveTransitionTimer,WAVE_BREATHER);
  for(let i=0;i<5;i++)d._checkWave();assert.equal(p.hp,62);assert.equal(p.energy,50);assert.equal(d.state.blessingChoices.length,0);
  const x=p.x;advance(d,.2,{moveX:-1});assert.ok(p.x<x);assert.equal(p.hp,62);
  d.pause();const frozen=d.serialize();d.tick(10,{specialPressed:true});assert.deepEqual(d.serialize(),frozen);valid(d);
  const resumed=new Dungeon({saved:frozen});assert.equal(resumed.restored,true);resumed.resume();d.resume();
  const remaining=d.state.waveTransitionTimer;advance(d,remaining+.0001);advance(resumed,remaining+.0001);
  assert.deepEqual(d.serialize(),resumed.serialize());assert.equal(d.state.wave,2);assert.equal(d.state.enemies.length,6);
  assert.equal(d.state.status,'playing');assert.equal(d.state.blessings.length,0);valid(d);
});

test('each class gets ten contextual nonrepeating seal choices over the full route, with useful mechanical tradeoffs',()=>{
  for(const cfg of CLASSES){
    const d=create({classId:cfg.id}),sources=[];
    while(d.state.status!=='won'){
      waves(d);finishMission(d);const room=ROOMS[d.state.roomIndex];
      if(!room.final){
        assert.equal(d.state.status,'blessing');assert.equal(d.state.blessingContext.source,room.journalId);
        assert.equal(d.state.blessingContext.roomIndex,room.index);sources.push(d.state.blessingContext.source);
        const choices=d.state.blessingChoices;assert.equal(choices.length,3);assert.equal(new Set(choices.map(b=>b.id)).size,3);
        for(const b of choices){assert.ok(b.classes.includes(cfg.id));assert.ok(!d.state.blessings.includes(b.id));assert.ok(b.howToUse&&b.lore&&b.origin);}
        assert.ok(new Set(choices.map(b=>b.group)).size>=2);valid(d);
        assert.equal(d.chooseBlessing(choices[0].id),true);
      }else assert.equal(d.state.status,'playing');
      interact(d,room.mission.targets.portal);valid(d);
    }
    assert.equal(d.state.kills,167);assert.equal(d.state.blessings.length,10);assert.equal(new Set(d.state.blessings).size,10);
    assert.deepEqual(d.state.blessingClaims,[0,1,2,3,4,5,6,7,8,9]);assert.equal(new Set(sources).size,10);
  }
  assert.equal(BLESSING_SOURCES.length,10);
});

test('seal reward saves reopen the same earned cards and claiming once neither heals twice nor advances a wave',()=>{
  const d=sealOffer();assert.equal(d.state.status,'blessing');valid(d);
  const saved=d.serialize(),restored=new Dungeon({saved});assert.equal(restored.restored,true);assert.equal(restored.state.status,'blessing');
  assert.deepEqual(restored.state.blessingChoices,d.state.blessingChoices);assert.deepEqual(restored.state.blessingContext,d.state.blessingContext);
  const id=restored.state.blessingChoices.find(c=>!['vigor','deep_reserve','shadow_well','potion_master'].includes(c.id)).id;
  restored.state.player.hp=70;restored.state.player.energy=40;assert.equal(restored.chooseBlessing(id),true);
  assert.equal(restored.state.player.hp,70);assert.equal(restored.state.player.energy,40);assert.equal(restored.state.wave,3);
  assert.equal(restored.state.portalActive,true);const after=restored.serialize();assert.equal(restored.chooseBlessing(id),false);assert.deepEqual(restored.serialize(),after);
  const again=new Dungeon({saved:after});again.resume();interact(again,ROOMS[0].mission.targets.seal);
  assert.equal(again.state.status,'playing');assert.equal(again.state.blessings.length,1);valid(again);
});

test('frozen published v4 saves preserve resources, objectives, current actions and terminal completion through v5 migration',()=>{
  assert.equal(v4.sourceCommit,'7af2dd8bebccf71fbfe1da59e6ca61e9c2635f62');
  for(const [name,saved] of Object.entries(v4.cases)){
    const original=clone(saved),d=new Dungeon({saved});assert.equal(d.restored,true,`${name}: ${d.loadError}`);assert.deepEqual(saved,original);
    assert.equal(d.serialize().version,5);assert.equal(d.state.legacyBlessingCount,saved.state.blessings.length);
    assert.deepEqual(d.state.blessings,saved.state.blessings);assert.deepEqual(d.state.mission,saved.state.mission);
    for(const key of ['hp','maxHp','energy','maxEnergy','potions','maxPotions','shadowEssence','fury','furyTimer','attackTimer','attackElapsed','attackReleased'])
      assert.equal(d.state.player[key],saved.state.player[key],`${name} ${key}`);
    assert.deepEqual(d.state.projectiles,saved.state.projectiles);assert.deepEqual(d.state.props,saved.state.props);
    assert.deepEqual(d.state.clearedRooms,saved.state.clearedRooms);assert.deepEqual(d.state.journalIds,saved.state.journalIds);
    assert.deepEqual(d.state.enemies.map(e=>[e.id,e.type,e.hp,e.maxHp,e.state,e.timer]),saved.state.enemies.map(e=>[e.id,e.type,e.hp,e.maxHp,e.state,e.timer]));
    if(name==='won'){assert.equal(d.state.status,'won');assert.equal(d.state.campaignComplete,true);}
    if(name==='live_cast'){
      d.resume();advance(d,.4);assert.equal(d.drainEvents().some(e=>e.type==='special'),false,'old immediate cast cannot release a duplicate');
    }
    valid(d);
  }
});

test('a v4 wave panel resolves once with its original recovery, then subsequent rewards obey seal cadence',()=>{
  const d=new Dungeon({saved:v4.cases.open_wave_reward}),ids=v4.cases.open_wave_reward.state.blessingChoices.map(c=>c.id);
  assert.equal(d.state.status,'blessing');assert.equal(d.state.blessingContext.kind,'legacy_wave');assert.deepEqual(d.state.blessingChoices.map(c=>c.id),ids);
  d.state.player.hp=50;d.state.player.energy=20;const id=ids.find(id=>!['vigor','deep_reserve','potion_master'].includes(id));
  assert.equal(d.chooseBlessing(id),true);assert.equal(d.state.player.hp,62);assert.equal(d.state.player.energy,50);
  assert.equal(d.state.wave,2);assert.equal(d.state.legacyBlessingCount,1);assert.deepEqual(d.state.blessingClaims,[0]);valid(d);
  waves(d);finishMission(d);assert.equal(d.state.status,'playing');assert.equal(d.state.blessings.length,1);
  interact(d,ROOMS[0].mission.targets.portal);waves(d);finishMission(d);
  assert.equal(d.state.status,'blessing');assert.equal(d.state.blessingContext.kind,'seal');assert.equal(d.state.blessingContext.source,'naev');valid(d);
});

test('a late v4 run finishes without erasing old boons, exhausting offers or replaying completed room rewards',()=>{
  const d=new Dungeon({saved:v4.cases.partial_runes});d.resume();const owned=[...d.state.blessings];
  while(d.state.status!=='won'){
    waves(d);finishMission(d);
    if(d.state.status==='blessing'){assert.equal(d.state.blessingChoices.length,3);d.chooseBlessing(d.state.blessingChoices[0].id);}
    interact(d,ROOMS[d.state.roomIndex].mission.targets.portal);valid(d);
  }
  assert.equal(d.state.campaignComplete,true);assert.ok(owned.every(id=>d.state.blessings.includes(id)));
  assert.equal(d.state.blessings.length,16);assert.equal(d.state.totalEnemies,170);
});

test('v5 rejects forged reservation, reward ledger, role, telegraph and orphan/stacked support state',()=>{
  const casting=create();arena(casting);casting.tick(.03,{specialPressed:true});valid(casting);
  const simple=create().serialize(),cast=casting.serialize(),reward=sealOffer().serialize();
  const changes=[
    [cast,s=>{s.state.player.pendingCost=0;}],[cast,s=>{s.state.player.attackElapsed=.3;}],
    [cast,s=>{s.state.player.attackQueued=true;}],[cast,s=>{s.state.player.attackReleaseAt=-1;}],
    [simple,s=>{s.state.enemies[0].role='hexer';}],[simple,s=>{s.state.enemies[0].attackKind='ward';}],
    [simple,s=>{Object.assign(s.state.enemies[0],{supportShield:18,supportTimer:4,supportSourceId:999});}],
    [simple,s=>{s.state.enemies[0].attackWindup=99;}],
    [reward,s=>{s.state.blessingContext.source='eiran';}],[reward,s=>{s.state.blessingClaims=[0,0];}],
    [reward,s=>{s.state.blessingChoices[0].howToUse='fake';}],[reward,s=>{s.state.waveTransitionTimer=.5;}],
  ];
  for(const [source,change] of changes){const bad=clone(source);change(bad);assert.equal(validateSnapshot(bad).ok,false);}
  const old=clone(v4.cases.open_wave_reward);old.state.blessings=['fleetfoot'];assert.equal(validateSnapshot(old).ok,false,'legacy rules still reject impossible wave boon counts before migration');
});

test('offer fallback remains three distinct eligible cards when a migrated run already owns its source pool',()=>{
  for(const cfg of CLASSES){
    const source=BLESSING_SOURCES[8],owned=source.pool.filter(id=>BLESSINGS[id].classes.includes(cfg.id));
    const state={roomIndex:8,classId:cfg.id,blessings:owned};
    const choices=selectBlessingChoices(state,()=>.3);assert.equal(choices.length,3);assert.equal(new Set(choices.map(b=>b.id)).size,3);
    assert.ok(choices.every(b=>b.classes.includes(cfg.id)&&!owned.includes(b.id)));
    assert.equal(getBlessingContext(10),null);assert.equal(getBlessingContext(11),null);
  }
});
