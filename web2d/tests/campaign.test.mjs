import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Dungeon,ROOMS,CAMPAIGN,CLASSES,PALETTES,AMULETS,UPGRADES,BIOMES,BOSSES,BLESSINGS,WORLD,
  floorAt,getMissionTargets,getMissionView,validateSnapshot} from '../engine.mjs';

const STEP=1/120;
const clone=value=>structuredClone(value);
const valid=d=>{const result=validateSnapshot(d.serialize());assert.equal(result.ok,true,result.error);};
const place=(actor,at)=>Object.assign(actor,{x:at.x,y:at.y,z:at.z??0,vz:0,onGround:true});
const advance=(d,seconds,input={})=>{for(let t=0;t<seconds-1e-9;t+=STEP)d.tick(Math.min(STEP,seconds-t),input);};
const create=options=>{const d=new Dungeon({seed:1007,...options});d.start();d.drainEvents();return d;};
const interact=(d,at)=>{place(d.state.player,at);d.tick(.000001,{interactPressed:true});};

// Encounter fixtures invoke the production death/reward path to exercise the
// entire graph without claiming a human playthrough. Real input, projectile,
// hit, navigation and boss behaviors have separate tests below and in engine.
const clearWave=d=>{for(const e of d.state.enemies)d._damageEnemy(e,100000,d.state.player,'fixture');d._checkWave();};
const finishWaves=d=>{
  while(d.state.wave<ROOMS[d.state.roomIndex].enemyCounts.length||!d.state.waveCleared){
    if(d.state.status==='blessing')d.chooseBlessing(d.state.blessingChoices[0].id);
    if(d.state.waveCleared)advance(d,d.state.waveTransitionTimer+.001);
    else clearWave(d);
    valid(d);
  }
};
const finishMission=d=>{
  for(const prop of d.state.props)if(prop.type==='ward')d._damageProp(prop,100000,d.state.player,'fixture');
  for(const target of getMissionTargets(d.state).filter(t=>t.interactable&&!['seal','side_portal'].includes(t.type)))interact(d,target);
  const room=ROOMS[d.state.roomIndex];
  if(!room.optional)interact(d,room.mission.targets.seal);
  if(d.state.status==='blessing'){
    assert.equal(d.state.blessingChoices.length,3);assert.equal(d.state.blessingContext.kind,'seal');
    d.chooseBlessing(d.state.blessingChoices[0].id);
  }
  assert.equal(d.state.portalActive,true,JSON.stringify(getMissionView(d.state)));valid(d);
};
const reachRoom=(index,options={})=>{
  const d=create(options);
  while(d.state.roomIndex<index){finishWaves(d);finishMission(d);interact(d,ROOMS[d.state.roomIndex].mission.targets.portal);valid(d);}
  return d;
};
const withBlessing=id=>{
  const d=create();finishWaves(d);
  interact(d,ROOMS[0].mission.targets.echo);interact(d,ROOMS[0].mission.targets.seal);
  // Isolate each effect using a catalog card at a genuinely earned seal. The
  // separate reward suite verifies thematic selection and class eligibility.
  d.state.blessingChoices=[{...BLESSINGS[id]},...Object.values(BLESSINGS).filter(b=>b.id!==id).slice(0,2).map(b=>({...b}))];
  assert.equal(d.chooseBlessing(id),true);interact(d,ROOMS[0].mission.targets.portal);valid(d);return d;
};
const arena=d=>{
  place(d.state.player,{x:400,y:1100,z:0});d.state.player.facing={x:1,y:0};
  for(const [i,e] of d.state.enemies.entries()){
    place(e,{x:i===0?520:1550+i*55,y:i===0?1100:1080,z:0});
    Object.assign(e,{state:'stunned',timer:4,shield:0,attackReleased:false});
  }
  d.drainEvents();return d.state.enemies[0];
};

test('authored campaign has four named biomes, eleven main rooms, four bosses and a separate optional workshop',()=>{
  assert.equal(ROOMS.length,12);assert.equal(CAMPAIGN.mainRoomCount,11);assert.equal(CAMPAIGN.totalEnemies,167);
  assert.equal(ROOMS.slice(0,11).reduce((n,r)=>n+r.enemyCounts.length,0),33);
  assert.deepEqual(BIOMES.map(b=>b.name),['Santuário das Marés Rúnicas','Forjas de Obsidiana','Cripta dos Ecos','Trono da Fenda']);
  assert.equal(new Set(ROOMS.slice(0,11).filter(r=>r.bossId).map(r=>r.bossId)).size,4);
  assert.equal(ROOMS[11].optional,true);assert.equal(ROOMS[11].bossId,'architect');
  assert.equal(Object.keys(BLESSINGS).length,24);assert.equal(CLASSES.length,6);assert.equal(PALETTES.length,3);
  for(const room of ROOMS){
    assert.ok(Object.isFrozen(room));assert.deepEqual(room.enemyCounts,room.waves.map(w=>w.length));
    for(const wave of room.waves)for(const [,x,y] of wave)assert.notEqual(floorAt(x,y),null,`${room.id} spawn`);
    for(const target of Object.values(room.mission.targets))assert.notEqual(floorAt(target.x,target.y),null,`${room.id} ${target.id}`);
  }
  assert.equal(new Set(ROOMS.slice(2,11).map(r=>JSON.stringify(r.props))).size,9);
});

test('all six classes have functional distinct basic attacks, specials and secondary abilities',()=>{
  const signatures=[];
  for(const cfg of CLASSES){
    const basic=create({classId:cfg.id}),enemy=arena(basic),hp=enemy.hp;
    basic.tick(STEP,{attackPressed:true,pointerActive:true,aimX:enemy.x,aimY:enemy.y});advance(basic,.32);
    assert.ok(enemy.hp<hp,`${cfg.id} basic deals damage`);
    const special=create({classId:cfg.id}),se=arena(special),shp=se.hp;
    special.tick(.001,{specialPressed:true});advance(special,.16);
    const signature=[...special.state.projectiles.map(p=>`${p.type}:${p.element}`),...special.state.effects.map(e=>e.type)].join(',');
    advance(special,.4);assert.ok(se.hp<shp,`${cfg.id} special deals damage`);
    const secondary=create({classId:cfg.id}),re=arena(secondary),rhp=re.hp;
    secondary.tick(.001,{lightningPressed:true});advance(secondary,.4);
    assert.ok(re.hp<rhp,`${cfg.id} secondary deals damage`);assert.ok(secondary.state.player.cooldowns.lightning>0);
    signatures.push(signature);
    for(const d of [basic,special,secondary])valid(d);
  }
  assert.equal(new Set(signatures).size,6);
});

test('class, gender, palette, permanent upgrades and equipped amulets survive a live snapshot',()=>{
  for(const cfg of CLASSES){
    const d=create({classId:cfg.id,gender:'female',paletteId:'astral',corruption:5,
      upgrades:{vitality:5,power:5,flasks:2,slots:2},amulets:['ember_heart','wind_knot','runic_lens'],runId:`class-${cfg.id}`});
    assert.equal(d.state.player.maxHp,cfg.hp+65);assert.equal(d.state.player.maxPotions,5);
    assert.equal(d.state.player.weapon,cfg.weapon);d.tick(.12,{lightningPressed:true});valid(d);
    const restored=new Dungeon({saved:JSON.stringify(d.serialize())});assert.equal(restored.restored,true,restored.loadError);
    assert.equal(restored.state.classId,cfg.id);assert.equal(restored.state.gender,'female');assert.equal(restored.state.paletteId,'astral');
    assert.deepEqual(restored.state.amulets,d.state.amulets);assert.deepEqual(restored.state.upgrades,d.state.upgrades);
    restored.resume();assert.deepEqual(restored.serialize(),d.serialize());
  }
  const defaults=new Dungeon({classId:'unknown',gender:'unknown',paletteId:'unknown',corruption:99,upgrades:{vitality:999,slots:0},amulets:AMULETS.map(a=>a.id)});
  assert.equal(defaults.state.classId,'warrior');assert.equal(defaults.state.gender,'male');assert.equal(defaults.state.corruption,5);
  assert.equal(defaults.state.amulets.length,1);valid(defaults);
  assert.deepEqual(UPGRADES.map(u=>u.id),['vitality','power','flasks','slots']);
});

test('Sombra Guia heals while consuming finite essence and recharges only when recalled',()=>{
  const d=create(),p=d.state.player;arena(d);p.hp=70;p.shadowEssence=20;
  d.tick(.001,{shadowPressed:true});const hp=p.hp,essence=p.shadowEssence;
  advance(d,.5);assert.ok(Math.abs(p.hp-hp-1)<1e-8);assert.ok(Math.abs(p.shadowEssence-essence+8)<1e-8);
  d.tick(.001,{shadowPressed:true});const recalled=p.shadowEssence,health=p.hp;advance(d,.5);
  assert.equal(p.hp,health);assert.ok(Math.abs(p.shadowEssence-recalled-3)<1e-8);valid(d);
});

test('Fúria requires charge, boosts damage, reduces incoming damage and cannot refill while active',()=>{
  const d=create(),enemy=arena(d),p=d.state.player;
  d.tick(STEP,{ultimatePressed:true});assert.equal(p.furyTimer,0);
  p.fury=99;d._damageEnemy(enemy,10,p,'sword');assert.equal(p.fury,100);
  d.tick(STEP,{ultimatePressed:true});assert.equal(p.fury,0);assert.equal(p.furyTimer,0);advance(d,.24-STEP);assert.equal(p.furyTimer,6);
  assert.equal(d._damageMultiplier(false),1.45);
  const hp=p.hp;d._damagePlayer(10,{x:p.x+100,y:p.y,z:0},'normal');assert.ok(Math.abs(hp-p.hp-7)<1e-8);
  d._damageEnemy(enemy,10,p,'sword');assert.equal(p.fury,0);valid(d);
  d.pause();const frozen=d.serialize();d.tick(2,{ultimatePressed:true});assert.deepEqual(d.serialize(),frozen);
});

test('explosive dash, ricochet, perfect-parry lightning and shadow bleeding apply actual damage',()=>{
  const dash=withBlessing('explosive_dash'),de=arena(dash);place(de,{x:570,y:1100,z:0});const dhp=de.hp;
  dash.tick(STEP,{dashPressed:true,moveX:1});advance(dash,.15);assert.ok(de.hp<dhp);assert.equal(dash.state.player.dashBlastPending,false);
  const ricochet=withBlessing('ricochet'),re=arena(ricochet),second=ricochet.state.enemies[1];place(second,{x:540,y:1015,z:0});const rhp=second.hp;
  ricochet._wave(14,25,{x:1,y:0},false,[]);advance(ricochet,.4);assert.ok(re.hp<re.maxHp);assert.ok(second.hp<rhp);assert.ok(ricochet.drainEvents().some(e=>e.type==='ricochet'));
  const parry=withBlessing('parry_lightning'),pe=arena(parry),p=parry.state.player;Object.assign(p,{blocking:true,parryTimer:.15});const php=pe.hp;
  assert.equal(parry._damagePlayer(15,pe,'melee'),0);assert.ok(pe.hp<php);assert.ok(parry.state.effects.some(e=>e.type==='lightning_chain'));
  const bleed=withBlessing('shadow_bleed'),be=arena(bleed);bleed.state.player.shadow=true;bleed._damageEnemy(be,1,bleed.state.player,'sword');
  const bhp=be.hp;advance(bleed,.5);assert.ok(Math.abs(bhp-be.hp-3)<1e-6);assert.ok(be.bleedTimer>2);
  for(const d of [dash,ricochet,parry,bleed])valid(d);
});

test('the other new blessings change their stated resources, cast counts, statuses and damage',()=>{
  for(const [id,field,expected] of [['deep_reserve','maxEnergy',130],['potion_master','maxPotions',4]]){
    const d=withBlessing(id);assert.equal(d.state.player[field],expected);valid(d);
  }
  const twin=withBlessing('double_cast');arena(twin);twin.tick(.001,{specialPressed:true});advance(twin,.16);assert.equal(twin.state.projectiles.length,2);
  assert.ok(Math.abs(twin.state.projectiles[1].damage/twin.state.projectiles[0].damage-.45)<1e-9);valid(twin);
  const reach=withBlessing('arcane_reach');arena(reach);reach._wave(14,25,{x:1,y:0},false,[]);assert.ok(Math.abs(reach.state.projectiles[0].ttl-.88*1.35)<1e-9);
  const quick=withBlessing('quicksilver');arena(quick);quick.tick(.001,{specialPressed:true});assert.equal(quick.state.player.cooldowns.special,3.2*.8);
  const shield=withBlessing('shield_echo'),se=arena(shield);Object.assign(shield.state.player,{blocking:true,parryTimer:0});const shp=se.hp;shield._damagePlayer(15,se,'melee');assert.ok(se.hp<shp);
  const frost=withBlessing('frost_bite'),fe=arena(frost);frost.tick(.001,{lightningPressed:true});advance(frost,.2);assert.ok(fe.slowTimer>0);
  const ember=withBlessing('ember_edge'),ee=arena(ember);ember._damageEnemy(ee,1,ember.state.player,'sword');const ehp=ee.hp;advance(ember,.5);assert.ok(Math.abs(ehp-ee.hp-2)<1e-6);
  const resilience=withBlessing('resilience');arena(resilience);const hp=resilience.state.player.hp;resilience._damagePlayer(10,{x:700,y:1100,z:0});assert.ok(Math.abs(hp-resilience.state.player.hp-8.8)<1e-8);
  const rush=withBlessing('blood_rush'),be=arena(rush);rush.state.player.hp=50;rush._damageEnemy(be,1000,rush.state.player,'sword');assert.equal(rush.state.player.hp,54);
  const last=withBlessing('last_stand');arena(last);last.state.player.hp=20;assert.equal(last._damageMultiplier(false),1.15);last._damagePlayer(10,{x:700,y:1100,z:0});assert.equal(last.state.player.hp,12.5);
  const fury=withBlessing('fury_flow');arena(fury);fury.state.player.fury=0;fury._gainFury(10);assert.equal(fury.state.player.fury,13.5);fury.state.player.fury=100;fury.tick(.001,{ultimatePressed:true});advance(fury,.239);assert.equal(fury.state.player.furyTimer,8);
  for(const d of [reach,quick,shield,frost,ember,resilience,rush,last,fury])valid(d);
});

test('valves, rescue cages, ordered runes and key gates enforce real mission prerequisites and restore mid-objective',()=>{
  const valves=reachRoom(2),vr=ROOMS[2];interact(valves,vr.mission.targets.valve_west);
  assert.deepEqual(valves.state.mission.activated,['valve_west']);assert.equal(valves.state.mission.echoRecovered,false);
  const halfway=new Dungeon({saved:valves.serialize()});assert.equal(halfway.restored,true);halfway.resume();
  interact(halfway,vr.mission.targets.valve_west);assert.equal(halfway.state.mission.activated.length,1);
  interact(halfway,vr.mission.targets.valve_east);assert.equal(halfway.state.mission.echoRecovered,true);assert.equal(halfway.state.portalActive,false);valid(halfway);
  const rescue=reachRoom(3);interact(rescue,ROOMS[3].mission.targets.rescue);assert.equal(rescue.state.mission.echoRecovered,false);
  rescue._damageProp(rescue.state.props.find(p=>p.type==='ward'),1000,rescue.state.player,'sword');interact(rescue,ROOMS[3].mission.targets.rescue);assert.equal(rescue.state.mission.echoRecovered,true);valid(rescue);
  const runes=reachRoom(5),rr=ROOMS[5];interact(runes,rr.mission.targets.rune_tide);assert.equal(runes.state.mission.runeIndex,0);
  interact(runes,rr.mission.targets.rune_moon);interact(runes,rr.mission.targets.rune_tide);assert.equal(runes.state.mission.runeIndex,2);
  const resumed=new Dungeon({saved:runes.serialize()});assert.equal(resumed.restored,true);resumed.resume();interact(resumed,rr.mission.targets.rune_name);
  assert.equal(resumed.state.mission.runeIndex,3);assert.equal(resumed.state.mission.echoRecovered,true);valid(resumed);
  const key=reachRoom(4);interact(key,ROOMS[4].mission.targets.key);assert.equal(key.state.mission.echoRecovered,false);
  finishWaves(key);assert.equal(key.state.props.find(p=>p.type==='gate').state,'intact');interact(key,ROOMS[4].mission.targets.key);
  assert.equal(key.state.props.find(p=>p.type==='gate').state,'open');assert.equal(key.state.portalActive,false);valid(key);
});

test('floor hazards warn, damage both sides only once per pulse, pause exactly and stop when valves close',()=>{
  const d=reachRoom(2),h=d.state.hazards[0],e=d.state.enemies[0];
  for(const enemy of d.state.enemies)Object.assign(enemy,{state:'stunned',timer:4});
  place(d.state.player,h);place(e,h);h.timer=.001;
  d.tick(.001);assert.equal(h.state,'warning');const before=d.serialize(),hp=e.hp,playerHp=d.state.player.hp;
  d.pause();d.tick(5);assert.equal(h.timer,before.state.hazards[0].timer);d.resume();
  const resumed=new Dungeon({saved:d.serialize()});assert.equal(resumed.restored,true);resumed.resume();
  advance(d,1.1);advance(resumed,1.1);assert.deepEqual(d.serialize(),resumed.serialize());
  assert.equal(h.triggered,true);assert.ok(Math.abs(playerHp-d.state.player.hp-h.damage)<1e-7);assert.ok(Math.abs(hp-e.hp-h.enemyDamage)<1e-7);
  const after=d.state.player.hp;advance(d,.4);assert.equal(d.state.player.hp,after);
  interact(d,ROOMS[2].mission.targets.valve_west);interact(d,ROOMS[2].mission.targets.valve_east);advance(d,.1);
  assert.ok(d.state.hazards.every(q=>q.state==='idle'));valid(d);
});

test('bosses have different telegraphs and second phases; corruption changes HP and pattern density',()=>{
  const patterns=new Set();
  for(const index of [1,4,7,10]){
    const d=reachRoom(index);clearWave(d);advance(d,d.state.waveTransitionTimer+.001);clearWave(d);advance(d,d.state.waveTransitionTimer+.001);
    const boss=d.state.enemies.find(e=>e.bossId);assert.ok(boss);place(d.state.player,{x:400,y:1100,z:0});place(boss,{x:800,y:1100,z:0});
    for(const e of d.state.enemies)if(e!==boss)Object.assign(e,{state:'stunned',timer:4});
    d.tick(STEP);assert.equal(boss.state,'windup');patterns.add(boss.attackKind);
    d._damageEnemy(boss,boss.maxHp*.51,d.state.player,'fixture');d.tick(STEP);assert.equal(boss.phase,2);
    advance(d,1);assert.ok(d.state.hazards.some(h=>h.type==='boss')||d.state.projectiles.some(p=>p.owner==='enemy'));valid(d);
  }
  assert.equal(patterns.size,4);
  const normal=create(),corrupt=create({corruption:5});assert.ok(corrupt.state.enemies[0].maxHp>normal.state.enemies[0].maxHp);
  assert.equal(BOSSES.length,5);
});

test('optional Architect returns to the conserved room, rewards once and protects only against the final boss',()=>{
  const d=create();finishWaves(d);finishMission(d);const prior=clone(d.state),baseHp=d.state.player.maxHp;
  assert.equal(getMissionTargets(d.state).find(t=>t.type==='side_portal').active,true);
  place(d.state.player,CAMPAIGN.sidePortal);assert.equal(getMissionView(d.state).step,'side_portal');assert.equal(getMissionView(d.state).canInteract,true);
  interact(d,CAMPAIGN.sidePortal);assert.equal(d.state.roomIndex,11);assert.equal(d.state.totalEnemies,170);
  const during=new Dungeon({saved:d.serialize()});assert.equal(during.restored,true,during.loadError);during.resume();
  finishWaves(during);finishMission(during);assert.equal(during.state.architectArtifact,true);assert.equal(during.state.player.maxHp,baseHp+40);
  const afterArtifact=new Dungeon({saved:during.serialize()});assert.equal(afterArtifact.restored,true,afterArtifact.loadError);afterArtifact.resume();
  interact(afterArtifact,ROOMS[11].mission.targets.portal);
  assert.equal(afterArtifact.state.roomIndex,0);assert.deepEqual(afterArtifact.state.props,prior.props);assert.deepEqual(afterArtifact.state.mission,prior.mission);
  assert.equal(afterArtifact.state.kills,20);assert.equal(afterArtifact.state.optionalKills,3);assert.equal(afterArtifact.state.blessings.length,1);
  assert.equal(getMissionTargets(afterArtifact.state).some(t=>t.type==='side_portal'),false);valid(afterArtifact);
  const p=afterArtifact.state.player;place(p,{x:400,y:1100,z:0});p.hp=p.maxHp;p.invulnerable=0;
  let hp=p.hp;afterArtifact._damagePlayer(10,{x:700,y:1100,z:0,bossId:'forge_keeper'},'boss');assert.ok(Math.abs(hp-p.hp-10)<1e-8);
  p.invulnerable=0;hp=p.hp;afterArtifact._damagePlayer(10,{x:700,y:1100,z:0,bossId:'rift_sovereign'},'boss');assert.ok(Math.abs(hp-p.hp-6)<1e-8);
  const origin=p.x;afterArtifact.tick(.1,{moveX:1});assert.ok(Math.abs(p.x-origin-265*1.3*.1)<1e-7);
  afterArtifact._wave(14,25,{x:1,y:0},false,[]);assert.ok(Math.abs(afterArtifact.state.projectiles.at(-1).ttl-.88*1.8)<1e-8);
});

test('all eleven rooms and the optional route reach the real ending at corruption 0 and 5, with valid saves at every boundary',()=>{
  for(const corruption of [0,5]){
    let d=create({seed:9001,corruption,gender:'female',paletteId:'lunar'}),enteredSide=false;
    const rooms=[];
    for(let safety=0;safety<20&&d.state.status!=='won';safety++){
      const room=ROOMS[d.state.roomIndex];rooms.push(room.index);finishWaves(d);finishMission(d);
      // Save after every restored seal and after collecting the optional artifact.
      const snapshot=d.serialize();d=new Dungeon({saved:snapshot});assert.equal(d.restored,true,d.loadError);d.resume();valid(d);
      if(room.index===1&&!enteredSide){enteredSide=true;interact(d,CAMPAIGN.sidePortal);continue;}
      interact(d,room.mission.targets.portal);valid(d);
    }
    assert.equal(d.state.status,'won');assert.equal(d.state.campaignComplete,true);assert.equal(d.state.legacyCompleted,false);
    assert.equal(d.state.kills,170);assert.equal(d.state.totalEnemies,170);assert.equal(d.state.blessings.length,10);assert.equal(new Set(d.state.blessings).size,10);
    assert.deepEqual(d.state.clearedRooms,[0,1,2,3,4,5,6,7,8,9,10]);assert.equal(d.state.journalIds.length,12);
    assert.equal(d.state.ending.id,CAMPAIGN.ending.id);assert.ok(d.state.essenceEarned>1000);assert.ok(rooms.includes(11));
    const terminal=new Dungeon({saved:d.serialize()});assert.equal(terminal.state.status,'won');assert.equal(terminal.state.ending.text,CAMPAIGN.ending.text);
    const frozen=terminal.serialize();terminal.tick(1,{ultimatePressed:true,interactPressed:true});assert.deepEqual(terminal.serialize(),frozen);
  }
});

test('spawn selection avoids intact props in every authored encounter instead of trapping a new enemy',()=>{
  const d=create();
  for(const room of ROOMS){
    d._enterRoom(room.index,{recover:false});
    for(let wave=1;wave<=room.enemyCounts.length;wave++){
      d._spawnWave(wave);
      for(const e of d.state.enemies)for(const prop of d.state.props.filter(p=>['cover','ward','gate'].includes(p.type)))
        assert.ok(e.z>=prop.z+prop.height-2||e.z+72<=prop.z||Math.hypot(e.x-prop.x,e.y-prop.y)>=e.radius+prop.radius,`${room.id} ${wave} ${e.type} in ${prop.key}`);
    }
  }
});

test('real v0.5 saves migrate once, preserve combat/reward data and resume a finished pilot into the expanded route',()=>{
  const fixture=JSON.parse(readFileSync(new URL('fixtures/pilot-v3-saves.json',import.meta.url),'utf8'));
  assert.equal(fixture.sourceCommit,'dd9b5ef0306860f14b3c55e08185f80d36dd76d4');
  for(const [name,saved] of Object.entries(fixture.cases)){
    const original=clone(saved),d=new Dungeon({saved});assert.equal(d.restored,true,d.loadError);assert.deepEqual(saved,original);
    assert.equal(d.serialize().version,5);assert.equal(d.state.runId,`migrated-${saved.seed}-${saved.nextId}`);
    for(const key of ['x','y','z','hp','maxHp','energy','potions','shadowEssence','attackTimer','attackKind'])assert.equal(d.state.player[key],saved.state.player[key],`${name}:${key}`);
    assert.equal(d.state.kills,saved.state.kills);assert.equal(d.state.roomIndex,saved.state.roomIndex);assert.deepEqual(d.state.blessings,saved.state.blessings);
    assert.deepEqual(d.state.blessingChoices.map(({id,name,description})=>({id,name,description})),saved.state.blessingChoices.map(({id,name,description})=>({id,name,description})));assert.equal(d.serialize().rng,saved.rng);
    assert.equal(d.state.enemies.length,saved.state.enemies.length);valid(d);
    assert.deepEqual(new Dungeon({saved:d.serialize()}).serialize(),d.serialize());
    if(name==='won'){
      assert.equal(d.state.status,'paused');assert.equal(d.state.legacyCompleted,true);assert.equal(d.state.campaignComplete,false);
      d.resume();interact(d,WORLD.portal);assert.equal(d.state.roomIndex,2);assert.equal(d.state.kills,32);assert.equal(d.state.legacyCompleted,false);valid(d);
    }
  }
});

test('v5 rejects forged configuration, missing dangers, impossible objectives, premature endings and corrupt side-return data',()=>{
  const base=reachRoom(2).serialize(),rune=reachRoom(5).serialize();
  const side=create();finishWaves(side);finishMission(side);interact(side,CAMPAIGN.sidePortal);const optional=side.serialize();
  const mutations=[
    v=>{v.state.classId='wizard';},v=>{v.state.player.maxHp+=40;},v=>{v.state.corruption=6;},v=>{v.state.upgrades.power=99;},
    v=>{v.state.amulets=['ember_heart','wind_knot'];},v=>{v.state.hazards=[];},v=>{v.state.hazards[0].radius=900;},
    v=>{v.state.mission.activated=['valve_west','valve_west'];},v=>{v.state.mission.echoRecovered=true;},
    v=>{v.state.clearedRooms=[1,0];},v=>{v.state.campaignComplete=true;v.state.status='won';v.state.ending=clone(CAMPAIGN.ending);},
    v=>{v.state.essenceEarned=-1;},v=>{v.state.player.fury=101;},v=>{v.state.runId='';},
  ];
  for(const mutate of mutations){const v=clone(base);mutate(v);assert.equal(validateSnapshot(v).ok,false);}
  rune.state.mission.runeIndex=3;assert.equal(validateSnapshot(rune).ok,false);
  optional.state.returnRoom.props[0].id=optional.state.props[0].id;assert.equal(validateSnapshot(optional).ok,false);
  const bad=new Dungeon({saved:optional});assert.equal(bad.restored,false);assert.equal(bad.state.status,'ready');assert.ok(bad.loadError);
});
