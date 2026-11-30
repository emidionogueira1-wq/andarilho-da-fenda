// Presentation only: two cutout bones follow the engine's existing action clock.
// All points remain in the source atlas frame. The renderer mirrors the entire
// assembly once; input direction never changes this local skeleton.
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
const smooth=value=>{const t=clamp(value,0,1);return t*t*(3-2*t);};
const point=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite);
const subtract=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const length=v=>Math.hypot(v[0],v[1]);
const angle=v=>Math.atan2(v[1],v[0]);
const rotate=([x,y],r)=>[x*Math.cos(r)-y*Math.sin(r),x*Math.sin(r)+y*Math.cos(r)];
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

// Coordinates are wrist offsets relative to the shoulder, in fractions of
// upper-arm + forearm length. Waypoints keep the wrist away from the shoulder
// while it passes from preparation to contact, so the elbow cannot invert.
const SWINGS={
  1:{prepare:[-.40,-.30],sweep:[.35,-.55],contact:[.82,.18],follow:[.50,.68]},
  2:{prepare:[.50,.62],sweep:[.68,.36],contact:[.78,.04],after:[.35,-.55],follow:[-.28,-.34]},
  3:{prepare:[-.18,.48],sweep:[.42,.30],contact:[.88,.12],follow:[.92,.10]},
};
const POWERS={
  special:{prepare:[-.36,-.32],sweep:[.35,-.55],contact:[.87,.12],follow:[.55,.62]},
  lightning:{prepare:[.18,.50],sweep:[.55,.28],contact:[.86,.13],follow:[.67,.32]},
  ultimate:{prepare:[-.24,-.38],sweep:[.06,-.64],contact:[.28,-.70],follow:[.48,-.35]},
};

function neutralPose(rig){
  return {shoulder:[...rig.shoulder],elbow:[...rig.elbow],wrist:[...rig.wrist],hand:[...rig.hand],
    upperRotation:0,forearmRotation:0};
}

function wristPath(action,neutral,reach,combo){
  const duration=action.duration,release=action.releaseAt,tail=duration-release;
  const profile=action.kind==='sword'?SWINGS[combo]:POWERS[action.kind];
  const at=relative=>[relative[0]*reach,relative[1]*reach];
  const followAt=release+Math.min(.06,tail*.3);
  const recoverAt=release+Math.max(tail*.64,tail-.055);
  // Recovery first passes below the shoulder instead of crossing the chest
  // centre. That avoids singular folding after combo 2's rising return cut.
  const recovery=[(neutral[0]+profile.follow[0]*reach)*.35,Math.max(neutral[1]*.72,reach*.46)];
  const keys=[
    [0,neutral],
    [release*.4,at(profile.prepare)],
    [release*.75,at(profile.sweep)],
    [release,at(profile.contact)],
  ];
  if(profile.after)keys.push([release+(followAt-release)*.5,at(profile.after)]);
  keys.push([followAt,at(profile.follow)],[recoverAt,recovery],[duration,neutral]);
  for(let i=1;i<keys.length;i++){
    const [time,target]=keys[i];
    if(action.elapsed>=time)continue;
    const [previousTime,previous]=keys[i-1];
    const t=smooth((action.elapsed-previousTime)/(time-previousTime));
    return [previous[0]+(target[0]-previous[0])*t,previous[1]+(target[1]-previous[1])*t];
  }
  return [...neutral];
}

/**
 * Sample the illustrated sword arm without changing gameplay or retaining
 * render history. Returns null for unusable rig metadata; otherwise all points
 * are [x,y] in atlas-frame pixels, with rotations relative to source artwork.
 * Rotation deltas are periodic angles: apply them directly to each cutout,
 * rather than interpolating them again or accumulating them between frames.
 */
export function sampleSwordArm(action,rig,{combo=1}={}){
  if(!rig||!['shoulder','elbow','wrist','hand'].every(key=>point(rig[key])))return null;
  const upper=subtract(rig.elbow,rig.shoulder),forearm=subtract(rig.wrist,rig.elbow);
  const upperLength=length(upper),forearmLength=length(forearm),reach=upperLength+forearmLength;
  if(upperLength<.001||forearmLength<.001)return null;
  const neutral=neutralPose(rig);
  if(!action||!['sword','special','lightning','ultimate'].includes(action.kind)||!(finite(action.duration)>0))return neutral;
  const duration=action.duration,elapsed=clamp(finite(action.elapsed),0,duration);
  const releaseAt=clamp(finite(action.releaseAt),0,Math.max(0,duration-.000001));
  if(elapsed>=duration||(elapsed===0&&releaseAt>0))return neutral;
  const sourceWrist=subtract(rig.wrist,rig.shoulder);
  let target=wristPath({kind:action.kind,duration,elapsed,releaseAt},sourceWrist,reach,
    clamp(Math.trunc(finite(combo,1)),1,3));
  const targetLength=length(target);
  // The calibrated neutral is allowed to be straighter than an action target.
  // The current atlases fit inside .94R; retaining a longer neutral prevents a
  // seam when this sampler is used with a later, differently posed atlas.
  const maxReach=Math.max(reach*.94,length(sourceWrist));
  const minReach=Math.abs(upperLength-forearmLength)+reach*.001;
  const distance=clamp(targetLength,minReach,Math.min(maxReach,reach-.000001));
  target=targetLength>.000001?target.map(value=>value*distance/targetLength):[0,distance];
  const sourceCross=upper[0]*forearm[1]-upper[1]*forearm[0];
  const bend=sourceCross<0?-1:1;
  const elbowAngle=bend*Math.acos(clamp((distance*distance-upperLength*upperLength-forearmLength*forearmLength)/
    (2*upperLength*forearmLength),-1,1));
  const upperAngle=angle(target)-Math.atan2(forearmLength*Math.sin(elbowAngle),upperLength+forearmLength*Math.cos(elbowAngle));
  const forearmAngle=upperAngle+elbowAngle;
  const upperRotation=angleDelta(upperAngle,angle(upper));
  const forearmRotation=angleDelta(forearmAngle,angle(forearm));
  const elbow=[rig.shoulder[0]+upperLength*Math.cos(upperAngle),rig.shoulder[1]+upperLength*Math.sin(upperAngle)];
  const wrist=[rig.shoulder[0]+target[0],rig.shoulder[1]+target[1]];
  const handOffset=rotate(subtract(rig.hand,rig.wrist),forearmRotation);
  return {shoulder:[...rig.shoulder],elbow,wrist,hand:[wrist[0]+handOffset[0],wrist[1]+handOffset[1]],
    upperRotation,forearmRotation};
}
