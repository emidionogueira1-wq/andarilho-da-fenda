import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfile,normalizeProfile,buyUpgrade,toggleAmulet,settleRun,mergeDiscoveries,optionsForRun} from '../profile.mjs';
const catalog={CLASSES:[{id:'warrior'},{id:'mage'}],PALETTES:[{id:'eclipse'},{id:'lunar'}],
  UPGRADES:[{id:'vitality',maxLevel:5,baseCost:80,costStep:60},{id:'slots',maxLevel:2,baseCost:160,costStep:120}],
  ROOMS:[{index:0},{index:1},{index:2}],AMULETS:[{id:'seed',unlockRoom:-1},{id:'ember',unlockRoom:2}]};
test('profile rejects malformed currencies, unknown options and locked amulets',()=>{
  const p=normalizeProfile({essence:NaN,classId:'admin',gender:'unknown',paletteId:'pink',upgrades:{vitality:Infinity,slots:8},amulets:['ember','seed'],corruption:5,maxCorruption:1},catalog);
  assert.equal(p.essence,0);assert.equal(p.classId,'warrior');assert.equal(p.gender,'male');assert.equal(p.paletteId,'eclipse');
  assert.deepEqual(p.upgrades,{vitality:0,slots:2});assert.deepEqual(p.amulets,['seed']);assert.equal(p.corruption,1);
});
test('upgrade transaction charges once and preserves the input object',()=>{
  const p=createProfile(catalog);p.essence=220;const before=JSON.stringify(p);
  const a=buyUpgrade(p,'vitality',catalog);assert.ok(a.ok);assert.equal(a.profile.essence,140);assert.equal(a.profile.upgrades.vitality,1);assert.equal(JSON.stringify(p),before);
  const b=buyUpgrade(a.profile,'vitality',catalog);assert.ok(b.ok);assert.equal(b.profile.essence,0);assert.equal(b.profile.upgrades.vitality,2);
  const c=buyUpgrade(b.profile,'vitality',catalog);assert.equal(c.ok,false);assert.equal(c.profile.upgrades.vitality,2);
});
test('run rewards are idempotent across reload and victory unlocks the next corruption',()=>{
  const state={runId:'run:123',status:'won',corruption:2,essenceEarned:350,time:83,clearedRooms:[0,1,2],journalIds:['naev']};
  const a=settleRun(createProfile(catalog),state,catalog);assert.ok(a.ok);assert.equal(a.earned,350);assert.equal(a.profile.maxCorruption,3);assert.equal(a.profile.clears,1);
  const b=settleRun(JSON.parse(JSON.stringify(a.profile)),state,catalog);assert.equal(b.ok,false);assert.equal(b.profile.essence,350);assert.equal(b.profile.clears,1);
  assert.equal(a.profile.playSeconds,83);assert.ok(a.profile.unlockedAmulets.includes('ember'));
});
test('death preserves earned currency and discoveries without unlocking corruption',()=>{
  const a=settleRun(createProfile(catalog),{runId:'death-1',status:'dead',essenceEarned:49,time:20,clearedRooms:[0],journalIds:['oath'],corruption:0},catalog);
  assert.equal(a.profile.essence,49);assert.equal(a.profile.maxCorruption,0);assert.equal(a.profile.deaths,1);assert.deepEqual(a.profile.journalIds,['oath']);
});
test('discovery merge never banks currency or marks a run settled',()=>{
  const p=mergeDiscoveries(createProfile(catalog),{runId:'active',essenceEarned:99,clearedRooms:[2],journalIds:['forge']},catalog);
  assert.equal(p.essence,0);assert.deepEqual(p.settledRuns,[]);assert.ok(p.unlockedAmulets.includes('ember'));
});
test('amulet capacity and progression gates apply to loadout',()=>{
  let p=createProfile(catalog);assert.equal(toggleAmulet(p,'ember',catalog).ok,false);
  p=mergeDiscoveries(p,{clearedRooms:[2]},catalog);p=toggleAmulet(p,'seed',catalog).profile;
  assert.equal(toggleAmulet(p,'ember',catalog).ok,false);
  p.essence=160;p=buyUpgrade(p,'slots',catalog).profile;p=toggleAmulet(p,'ember',catalog).profile;
  assert.deepEqual(p.amulets,['seed','ember']);const opts=optionsForRun(p,catalog);opts.amulets.push('wrong');assert.equal(p.amulets.length,2);
});
