// Presentation only. Physics, hit windows and damage remain in engine.mjs.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ROW = { sentinel: 0, archer: 1, brute: 2, warden: 3 };

export class MotionAnimator {
  constructor(manifest) {
    this.clips = manifest.clips;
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
    const legacy = index => ({ source: 'legacy', atlas: hero ? 'hero' : 'enemies',
      index, scale: 1, mirror: track.mirror });
    const animated = (name, phase = track.phase, frame = null) => {
      const clip = this.clips[name];
      if (!clip?.frames?.length) return null;
      const index = frame === null ? Math.floor(phase * clip.frames.length) : frame;
      return { source: 'animation', atlas: clip.atlas,
        clip: name, frameIndex: clamp(index, 0, clip.frames.length - 1),
        index: clip.frames[clamp(index, 0, clip.frames.length - 1)],
        scale: clip.scaleToLegacy || 1, mirror: track.mirror };
    };
    if (hero) {
      if (actor.anim === 'attack' || actor.anim === 'cast') {
        const duration = Math.max(.1, actor.attackDuration);
        const release = actor.attackKind === 'sword' ? [0, .09, .11, .15][actor.combo || 1] : .08;
        const elapsed = actor.attackElapsed;
        // Preparation, contact, follow-through, recovery. The impact pose is
        // tied to the engine's existing release time, never to the display Hz.
        return legacy(8 + (elapsed < release * .65 ? 0 : elapsed < release + .045 ? 1 : elapsed < duration * .78 ? 2 : 3));
      }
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
