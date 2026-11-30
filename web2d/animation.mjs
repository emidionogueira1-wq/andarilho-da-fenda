// Presentation only. Physics, hit windows and damage remain in engine.mjs.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ROW = { sentinel: 0, archer: 1, brute: 2, warden: 3 };
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const smooth = value => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };

// Complete body/equipment assemblies share these weights. Interpolating only
// the weapon's socket would detach it from the authored hand. Every new action
// starts and ends on the same ready pose, including the held-attack combo seam.
function sampleActionPose(frames, angles, releaseAt, duration, elapsed) {
  const tail = duration - releaseAt;
  const preparedAt = releaseAt * .4;
  const swingAt = releaseAt - Math.min(.035, releaseAt * .35);
  const followAt = releaseAt + Math.min(.06, tail * .3);
  const recoverAt = releaseAt + Math.max(tail * .65, tail - .055);
  const returnAt = recoverAt - Math.min(.035, (recoverAt - followAt) * .5);
  const readyAt = duration - Math.min(.035, (duration - recoverAt) * .8);
  const keys = [
    [0, 8, angles[3]],
    [preparedAt, frames[0], angles[0]],
    [swingAt, frames[0], angles[0]],
    [releaseAt, frames[1], angles[1]],
    [releaseAt + Math.min(.02, (followAt - releaseAt) * .4), frames[1], angles[1]],
    [followAt, frames[2], angles[2]],
    [returnAt, frames[2], angles[2]],
    [recoverAt, frames[3], angles[3]],
    [readyAt, frames[3], angles[3]],
    [duration, 8, angles[3]],
  ];
  for (let i = 1; i < keys.length; i++) {
    const [at, campaignIndex, angle] = keys[i];
    if (elapsed >= at) continue;
    const [previousAt, previousIndex, previousAngle] = keys[i - 1];
    const weight = smooth((elapsed - previousAt) / (at - previousAt));
    // These are authored signed paths, not independent shortest-arc choices.
    // In particular combo 2 must keep its reverse swing through the impact.
    const rotation = previousAngle + (angle - previousAngle) * weight;
    const poseLayers = previousIndex === campaignIndex || weight === 0
      ? [{ campaignIndex: previousIndex, weight: 1 }]
      : weight === 1 ? [{ campaignIndex, weight: 1 }]
        : [{ campaignIndex: previousIndex, weight: 1 - weight }, { campaignIndex, weight }];
    return { poseLayers, rotation };
  }
  return { poseLayers: [{ campaignIndex: 8, weight: 1 }], rotation: angles[3] };
}

// Existing illustrations supply the anatomy. These bounded, class-specific
// gestures add weight and equipment timing; they never move a collision body.
const GESTURES = {
  warrior: {
    signature: 'edge', frames: { sword: [12,13,14,15], special: [12,13,14,15], lightning: [9,13,14,15], ultimate: [12,13,14,9] },
    angles: { sword: [-.95,1.5,2.35,1.95], special: [-1.15,1.6,2.5,1.95], lightning: [1.1,1.5,1.7,1.95], ultimate: [-1.15,1.15,1.8,1.95] },
    lean: [-.055,.085], travel: [-3,7], lift: 1, stretch: .015,
  },
  tank: {
    signature: 'weight', frames: { sword: [12,13,14,9], special: [12,13,16,9], lightning: [9,13,9,8], ultimate: [9,12,9,8] },
    angles: { sword: [-.7,1.6,2.2,.3], special: [-.9,2.1,2.55,.3], lightning: [.2,.6,.35,.3], ultimate: [.2,-.45,.1,.3] },
    lean: [-.045,.07], travel: [-2,4], lift: 0, stretch: .02,
  },
  ranger: {
    signature: 'fletching', frames: { sword: [9,13,14,15], special: [9,13,14,8], lightning: [9,14,13,8], ultimate: [9,13,14,8] },
    angles: { sword: [-.15,-.06,.07,-.15], special: [-.28,-.03,.13,-.15], lightning: [-.12,0,.12,-.15], ultimate: [-.3,-.04,.08,-.15] },
    lean: [-.035,-.065], travel: [0,-4], lift: 1, stretch: .008,
  },
  mage: {
    signature: 'astral', frames: { sword: [9,13,14,15], special: [9,12,14,15], lightning: [12,13,14,15], ultimate: [16,12,14,8] },
    angles: { sword: [.08,.55,.45,.13], special: [-.1,-.28,.28,.13], lightning: [-.35,.9,.6,.13], ultimate: [.03,-.2,.38,.13] },
    lean: [-.035,.04], travel: [-1,3], lift: 6, stretch: .008,
  },
  warlock: {
    signature: 'threads', frames: { sword: [9,14,13,15], special: [9,14,13,8], lightning: [9,13,14,8], ultimate: [9,14,13,8] },
    angles: { sword: [-.4,-.08,-.18,-.25], special: [-.48,-.02,-.15,-.25], lightning: [-.32,.08,-.08,-.25], ultimate: [-.5,0,-.1,-.25] },
    lean: [-.04,.055], travel: [-2,4], lift: 2, stretch: .01,
  },
  demon: {
    signature: 'embers', frames: { sword: [12,13,14,15], special: [16,14,11,15], lightning: [9,13,14,15], ultimate: [16,11,14,8] },
    angles: { sword: [-.75,1.2,1.65,.4], special: [-.9,1.3,1.8,.4], lightning: [-.35,1.1,1.4,.4], ultimate: [-.55,1.1,1.6,.4] },
    lean: [-.055,.105], travel: [-3,9], lift: 2, stretch: .025,
  },
};

/** Pure presentation sampled from the engine's action clock, in seconds.
 * The body approaches contact before attackReleaseAt; release metadata and
 * flares wait for that exact instant. Older snapshots with already-released
 * casts use releaseAt=0, rather than inventing a windup.
 */
export function sampleHeroAction(actor, { classId = actor?.classId, reducedMotion = false } = {}) {
  if (!actor || !(finite(actor.attackTimer) > 0) || finite(actor.dashTimer) > 0 || actor.anim === 'dead') return null;
  const kind = ['sword','special','lightning','ultimate'].includes(actor.attackKind) ? actor.attackKind : null;
  if (!kind) return null;
  const profile = GESTURES[classId] || GESTURES.warrior;
  const duration = clamp(finite(actor.attackDuration, .4), .05, 2);
  const fallback = kind === 'sword' ? [0,.09,.11,.15][clamp(Math.trunc(finite(actor.combo,1)),1,3)] : actor.attackReleased ? 0 : {special:.16,lightning:.10,ultimate:.24}[kind];
  const releaseAt = clamp(finite(actor.attackReleaseAt, fallback), 0, Math.max(0,duration-.01));
  // Engine releases with an epsilon. At 60 Hz .1 can accumulate as
  // .09999999999999999, so the authoritative release flag wins over that
  // floating-point difference without modifying the simulation clock.
  const elapsed = clamp(Math.max(finite(actor.attackElapsed),actor.attackReleased === true ? releaseAt : 0),0,duration);
  const before = elapsed < releaseAt;
  const preparation = releaseAt > 0 ? clamp(elapsed/releaseAt,0,1) : 1;
  const tail = Math.max(.01,duration-releaseAt), after = clamp((elapsed-releaseAt)/tail,0,1);
  const releaseWindow = Math.min(.065,tail*.28);
  const stage = before ? 0 : elapsed < releaseAt+releaseWindow ? 1 : after < .63 ? 2 : 3;
  const phase = before ? 'anticipation' : stage === 1 ? 'release' : 'recovery';
  const reach = before ? smooth((preparation-.66)/.34) : 1-smooth(after);
  const wind = before ? smooth(preparation/.66)*(1-reach) : 0;
  const motion = reducedMotion ? .2 : 1;
  const ultimate = kind === 'ultimate';
  const strength = ultimate ? 1.1 : kind === 'sword' ? .76 : 1;
  let frames = profile.frames[kind], angles = profile.angles[kind];
  const combo = clamp(Math.trunc(finite(actor.combo,1)),1,3);
  if (kind === 'sword' && combo === 2 && ['warrior','demon'].includes(classId)) {
    frames = [9,14,13,15]; angles = [2.3,.65,-.45,angles[3]];
  } else if (kind === 'sword' && combo === 3 && classId === 'warrior') {
    frames = [9,13,14,8]; angles = [1.05,1.52,1.7,1.95];
  }
  const sampledPose = sampleActionPose(frames, angles, releaseAt, duration, elapsed);
  const facing = actor.attackFacing || actor.facing || {x:1,y:0};
  const length = Math.hypot(finite(facing.x),finite(facing.y)) || 1;
  const direction = {x:finite(facing.x,1)/length,y:finite(facing.y)/length};
  const travel = clamp((wind*profile.travel[0]+reach*profile.travel[1])*strength*motion,-10,10);
  const lift = profile.lift * (ultimate ? 1.25 : 1) * (wind*.3+reach) * motion;
  const sink = classId === 'tank' ? (wind*2+reach*2.5)*motion : 0;
  return {
    kind, classId: GESTURES[classId] ? classId : 'warrior', signature: profile.signature,
    serial: Math.max(0,Math.trunc(finite(actor.attackSerial))), duration, elapsed, releaseAt,
    progress: elapsed/duration, phase, stage, phaseProgress: before ? preparation : after,
    campaignIndex: frames[stage], legacyIndex: 8+stage, released: !before,
    poseLayers: sampledPose.poseLayers,
    body: {offsetX:direction.x*travel,offsetY:clamp(direction.y*travel-lift+sink,-12,12),
      rotation:clamp((wind*profile.lean[0]+reach*profile.lean[1])*strength*motion,-.12,.12),
      scaleX:1+reach*profile.stretch*motion,scaleY:1+(wind*(classId==='tank'?-.025:.008)-reach*.012)*motion},
    weapon: {rotation:sampledPose.rotation,pull:before?preparation:Math.max(0,1-after*7),
      charge:before?preparation:0,pulse:before?0:Math.max(0,1-after*3),
      loaded:before,shieldReach:classId==='tank'&&kind!=='sword'?reach*12:0,
      openness:classId==='warlock'?(wind*.5+reach):0},
    aura: {charge:before?preparation:0,pulse:before?0:Math.max(0,1-after*2.5),ultimate},
    afterimages: !reducedMotion && classId==='demon' && stage===1 ? [
      {offsetX:-direction.x*4,offsetY:-direction.y*4,alpha:.075},
      {offsetX:-direction.x*8,offsetY:-direction.y*8,alpha:.035},
    ] : [],
  };
}

/** Small posture cues for roles that share an approved enemy atlas. */
export function sampleEnemyPosture(actor) {
  const role=actor.role || '', state=actor.state;
  if (!role || actor.dead || finite(actor.hurtTimer)>.05) return null;
  const warning=state==='windup', attacking=state==='attack', recovering=state==='recover';
  let rotation=0,scaleY=1;
  if(role==='charger'){rotation=warning?.09:attacking?.12:recovering?-.035:0;scaleY=warning?.98:1;}
  else if(role==='marksman')rotation=warning?-.055:attacking?.04:0;
  else if(role==='duelist')rotation=warning?-.065:attacking?.08:0;
  else if(role==='bulwark'){rotation=warning?-.03:attacking?.045:0;scaleY=warning?.985:1;}
  else if(role==='hexer'||role==='cantor')rotation=warning?-.025:attacking?.035:0;
  return {role,body:{offsetX:0,offsetY:0,rotation,scaleX:1,scaleY}};
}

export class MotionAnimator {
  constructor(manifest) {
    this.clips = manifest?.clips || {};
    this.tracks = new Map();
  }

  reset(state) {
    this.tracks.clear();
    this.update(state, 0);
  }

  update(state, dt) {
    const alive = new Set();
    for (const actor of [state.player, ...state.enemies]) {
      const hero = actor === state.player;
      const id = hero ? 'hero' : actor.id;
      alive.add(id);
      const facing = hero && actor.attackTimer > 0 ? actor.attackFacing : actor.facing;
      let track = this.tracks.get(id);
      if (!track) {
        track = { x: actor.x, y: actor.y, phase: 0, idleTime: 0, moving: false,
          mirror: facing?.x < -.22 ? -1 : 1, onGround: actor.onGround, landing: 0 };
        this.tracks.set(id, track);
      }
      // Keep the previous side for near-vertical aiming. Tiny input changes
      // should not flip the whole silhouette between left and right.
      if (Math.abs(facing?.x || 0) > .22) track.mirror = facing.x < 0 ? -1 : 1;
      const distance = Math.hypot(actor.x - track.x, actor.y - track.y);
      const locomotion = hero ? actor.anim === 'run' : ['approach', 'flank', 'guard'].includes(actor.state);
      track.moving = locomotion && distance > .025 && distance < 90;
      if (track.moving) {
        const clip = this.clips[hero ? 'hero_run' : `${actor.type}_run`];
        track.phase = (track.phase + distance / (clip?.stride || 100)) % 1;
        track.idleTime = 0;
      } else if (!locomotion || distance <= .025) track.idleTime += dt;
      track.landing = Math.max(0, track.landing - dt);
      if (hero && actor.onGround && track.onGround === false) track.landing = .10;
      track.x = actor.x; track.y = actor.y; track.onGround = actor.onGround;
    }
    for (const id of this.tracks.keys()) if (!alive.has(id)) this.tracks.delete(id);
  }

  pose(actor, hero = false) {
    const track = this.tracks.get(hero ? 'hero' : actor.id) ||
      { phase: 0, moving: false, idleTime: 0, mirror: 1, landing: 0 };
    const posture = hero ? null : sampleEnemyPosture(actor);
    const legacy = index => ({ source: 'legacy', atlas: hero ? 'hero' : 'enemies',
      index, scale: 1, mirror: track.mirror, ...(posture ? {presentation:posture} : {}) });
    const animated = (name, phase = track.phase, frame = null) => {
      const clip = this.clips[name];
      if (!clip?.frames?.length) return null;
      const index = frame === null ? Math.floor(phase * clip.frames.length) : frame;
      return { source: 'animation', atlas: clip.atlas,
        clip: name, frameIndex: clamp(index, 0, clip.frames.length - 1),
        index: clip.frames[clamp(index, 0, clip.frames.length - 1)],
        scale: clip.scaleToLegacy || 1, mirror: track.mirror, ...(posture ? {presentation:posture} : {}) };
    };
    if (hero) {
      const action = sampleHeroAction(actor);
      if (action) return {...legacy(action.legacyIndex),campaignIndex:action.campaignIndex,presentation:action};
      if (actor.anim === 'dash') return legacy(3);
      if (actor.anim === 'guard') return legacy(1);
      if (actor.anim === 'hurt' || actor.anim === 'dead') return legacy(2);
      if (!actor.onGround) {
        return animated('hero_jump', 0, actor.vz > 160 ? 0 : actor.vz > -120 ? 1 : 2) || legacy(3);
      }
      if (track.landing > 0) return animated('hero_jump', 0, 3) || legacy(0);
      if (track.moving) return animated('hero_run') || legacy(4 + Math.floor(track.phase * 4));
      const idle = this.clips.hero_idle;
      return animated('hero_idle', (track.idleTime * (idle?.fps || 4) / (idle?.frames.length || 4)) % 1) || legacy(0);
    }
    const row = ROW[actor.type] ?? 0;
    if (actor.hurtTimer > .05 || actor.state === 'stunned') return legacy(row * 4 + 3);
    if (actor.state === 'windup') return legacy(row * 4 + 1);
    if (actor.state === 'attack') return legacy(row * 4 + 2);
    if (track.moving) return animated(`${actor.type}_run`) || legacy(row * 4);
    return legacy(row * 4);
  }
}
