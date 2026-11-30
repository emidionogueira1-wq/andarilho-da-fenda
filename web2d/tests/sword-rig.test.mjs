import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sampleSwordArm} from '../sword-rig.mjs';

const atlas=JSON.parse(readFileSync(new URL('../assets/hero-campaign.json',import.meta.url),'utf8'));
const rigs=['male','female'].map(gender=>({gender,rig:atlas.atlases[gender].swordArmRig}));
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
const close=(actual,expected,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} differs from ${expected}`);
const closePoint=(a,b)=>{close(a[0],b[0]);close(a[1],b[1]);};
const move=([x,y],pivot,target,rotation)=>{
  const dx=x-pivot[0],dy=y-pivot[1],c=Math.cos(rotation),s=Math.sin(rotation);
  return [target[0]+dx*c-dy*s,target[1]+dx*s+dy*c];
};
const actions=[
  {kind:'sword',combo:1,releaseAt:.09,duration:.32,contact:[.82,.18]},
  {kind:'sword',combo:2,releaseAt:.11,duration:.36,contact:[.78,.04]},
  {kind:'sword',combo:3,releaseAt:.15,duration:.45,contact:[.88,.12]},
  {kind:'special',releaseAt:.16,duration:.44,contact:[.87,.12]},
  {kind:'lightning',releaseAt:.10,duration:.32,contact:[.86,.13]},
  {kind:'ultimate',releaseAt:.24,duration:.52,contact:[.28,-.70]},
];

test('both illustrated bodies retain their neutral joints at every action and combo seam',()=>{
  for(const {rig}of rigs)for(const action of actions){
    const neutral=sampleSwordArm(null,rig),start=sampleSwordArm({...action,elapsed:0},rig,action);
    const end=sampleSwordArm({...action,elapsed:action.duration},rig,action);
    assert.deepEqual(start,neutral);assert.deepEqual(end,neutral);
    for(const key of ['shoulder','elbow','wrist','hand'])assert.deepEqual(neutral[key],rig[key]);
    assert.equal(neutral.upperRotation,0);assert.equal(neutral.forearmRotation,0);
  }
});

test('each stroke reaches its contact target exactly on the engine release clock',()=>{
  for(const {rig}of rigs)for(const action of actions){
    const reach=distance(rig.shoulder,rig.elbow)+distance(rig.elbow,rig.wrist);
    const pose=sampleSwordArm({...action,elapsed:action.releaseAt},rig,action);
    closePoint(pose.wrist,[rig.shoulder[0]+action.contact[0]*reach,rig.shoulder[1]+action.contact[1]*reach]);
    assert.ok(distance(pose.wrist,rig.wrist)>15,'contact is visibly distinct from neutral');
  }
});

test('continuous sampling preserves bone lengths, grasp offset and the original elbow bend',()=>{
  for(const {gender,rig}of rigs)for(const action of actions){
    const upper=distance(rig.shoulder,rig.elbow),lower=distance(rig.elbow,rig.wrist),grip=distance(rig.wrist,rig.hand);
    const bend=Math.sign(cross(rig.shoulder,rig.elbow,rig.wrist));
    const times=[...Array.from({length:401},(_,i)=>i*action.duration/400),
      action.releaseAt*.4,action.releaseAt*.75,action.releaseAt,action.releaseAt+.03,action.releaseAt+.06,action.duration-.055];
    for(const elapsed of times){
      const pose=sampleSwordArm({...action,elapsed},rig,action);
      assert.ok([...pose.shoulder,...pose.elbow,...pose.wrist,...pose.hand,pose.upperRotation,pose.forearmRotation].every(Number.isFinite));
      close(distance(pose.shoulder,pose.elbow),upper);close(distance(pose.elbow,pose.wrist),lower);close(distance(pose.wrist,pose.hand),grip);
      assert.equal(Math.sign(cross(pose.shoulder,pose.elbow,pose.wrist)),bend,`${gender} ${action.kind}: elbow cannot invert`);
      assert.ok(distance(pose.shoulder,pose.wrist)<=(upper+lower)*.94+1e-8,'the wrist never overextends the artwork');
      const before=sampleSwordArm({...action,elapsed:Math.max(0,elapsed-1e-7)},rig,action);
      const after=sampleSwordArm({...action,elapsed:Math.min(action.duration,elapsed+1e-7)},rig,action);
      for(const key of ['elbow','wrist','hand'])assert.ok(distance(before[key],after[key])<.01,
        `${gender} ${action.kind} ${action.combo||''}: discontinuous ${key} at ${elapsed}`);
      for(const key of ['upperRotation','forearmRotation']){
        const delta=after[key]-before[key];assert.ok(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<.001);
      }
    }
  }
});

test('returned cutout transforms reproduce the joints and mirror once with the entire body',()=>{
  for(const {rig}of rigs)for(const action of actions)for(const elapsed of [.025,action.releaseAt,action.duration-.03]){
    const pose=sampleSwordArm({...action,elapsed},rig,action);
    const elbow=move(rig.elbow,rig.shoulder,pose.shoulder,pose.upperRotation);
    const wrist=move(rig.wrist,rig.elbow,pose.elbow,pose.forearmRotation);
    const hand=move(rig.hand,rig.elbow,pose.elbow,pose.forearmRotation);
    closePoint(elbow,pose.elbow);closePoint(wrist,pose.wrist);closePoint(hand,pose.hand);
    for(const mirror of [-1,1]){
      const world=p=>[700+mirror*(p[0]-rig.shoulder[0])*.7,600+(p[1]-rig.shoulder[1])*.7];
      closePoint(world(wrist),world(pose.wrist));closePoint(world(hand),world(pose.hand));
      close(distance(world(pose.elbow),world(pose.wrist)),distance(rig.elbow,rig.wrist)*.7);
    }
    assert.deepEqual(sampleSwordArm({...action,elapsed,attackFacing:{x:-1,y:0}},rig,action),pose,
      'facing belongs to the renderer and cannot mirror the rig a second time');
  }
});

test('sampling is pure, deterministic after restore and safe for invalid metadata',()=>{
  const rig=structuredClone(rigs[0].rig),action={...actions[1],elapsed:.087};
  for(const key of ['shoulder','elbow','wrist','hand'])Object.freeze(rig[key]);Object.freeze(rig);Object.freeze(action);
  const before=JSON.stringify([rig,action]),expected=sampleSwordArm(action,rig,action);
  for(const frame of [1/30,1/60,1/144])for(let t=0;t<action.duration;t+=frame)sampleSwordArm({...action,elapsed:t},rig,action);
  assert.deepEqual(sampleSwordArm(action,rig,action),expected);
  assert.deepEqual(sampleSwordArm(JSON.parse(JSON.stringify(action)),JSON.parse(JSON.stringify(rig)),action),expected);
  assert.equal(JSON.stringify([rig,action]),before);
  assert.equal(sampleSwordArm(action,null),null);
  assert.equal(sampleSwordArm(action,{...rig,wrist:[NaN,0]}),null);
  assert.equal(sampleSwordArm(action,{...rig,elbow:rig.shoulder}),null);
  assert.deepEqual(sampleSwordArm({...action,duration:NaN,elapsed:Infinity},rig),sampleSwordArm(null,rig));
  const legacy=sampleSwordArm({...actions[3],releaseAt:0,elapsed:0},rig);
  assert.ok([...legacy.elbow,...legacy.wrist,...legacy.hand].every(Number.isFinite));
});
