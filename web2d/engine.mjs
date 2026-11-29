/**
 * Andarilho da Fenda — deterministic simulation, independent of the renderer.
 * World: 2000x1250. Feet are (x,y,z); projection is (x,y-z). Actor dimensions,
 * speeds, sword timings and enemy stats retain their previous units. tick()
 * advances only while playing and subdivides frames into <=1/120 s steps.
 *
 * Rooms: roomIndex 0/1, roomKills local, kills global, totalEnemies 32.
 * getRoomDefinition(state) provides the current frozen metadata. Mission flags
 * echoRecovered/sealRestored are local; getMissionView gives a fresh target,
 * objective, progress, step, canInteract, secondary and extraObjectives.
 * Room 1 also requires both ward props destroyed by player attacks. The first
 * portal enters room 1; only its final portal wins a new run.
 *
 * state.props: id,key,type,x,y,z,radius,height,hp,maxHp,state,timer. Solid intact
 * cover/ward/gate props block bodies and attacks and support landing on top.
 * Hanging props warn .8s, then damage both sides once. Broken debris is open.
 * Prop collisions and terrain are ordered before farther projectile contacts.
 * A sword's barrierIds prevent its own wave leaking through the cover it broke.
 *
 * lightningPressed uses cooldowns.lightning, creates a lightning projectile,
 * and can chain once. The chain effect has x/y/z origin and to:{x,y,z}.
 * Attack facing can turn before release; dashOrigin limits dash curvature.
 * Additional events: room_enter, lightning, lightning_chain, prop_hit,
 * prop_break, prop_fall, gate_open. Mission/room events include caption text.
 * drainEvents() returns detached data; presentation effects never apply damage.
 *
 * Snapshot v3 validates the full action/prop/room state. The original v1/v2
 * rules run before migration; positions scale once, resources and actions do
 * not reset. Newly introduced covers overlapping old actors become rubble.
 * Playing saves restore paused; blessing choices and terminal states persist.
 * legacyCompleted marks an already-won old single-room save, not a new clear.
 * No DOM, storage, network, audio or wall-clock access lives in this module.
 */

const freezeDeep = value => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
};

export const WORLD = freezeDeep({
  width: 2000, height: 1250, scale: 1.25, roomCount: 2, totalEnemies: 32,
  waveCount: 3, enemyCounts: [4, 6, 7],
  bounds: { minX: 125, maxX: 1887.5, minY: 537.5, maxY: 1162.5 },
  floor: { x: 125, y: 650, width: 1750, height: 512.5, z: 0 },
  platforms: [
    { id: 'gallery', x: 1350, y: 537.5, width: 537.5, height: 62.5, z: 137.5 },
    { id: 'stair_landing', x: 1287.5, y: 562.5, width: 112.5, height: 37.5, z: 137.5 },
  ],
  stairs: [{ id: 'diagonal_stairs', bottom: { x: 1150, y: 725, z: 0 },
    top: { x: 1312.5, y: 575, z: 137.5 }, width: 150, steps: 9,
    polygon: [{ x: 1075, y: 725 }, { x: 1225, y: 725 },
      { x: 1387.5, y: 575 }, { x: 1237.5, y: 575 }] }],
  // Dynamic obstacles are state.props. Their geometry is always visible.
  obstacles: [],
  portal: { x: 1625, y: 556.25, z: 137.5, radius: 45 },
  spawn: { x: 712.5, y: 1000, z: 0 },
});

export const MISSION = freezeDeep({
  id: 'watcher_oath', title: 'O juramento do Vigia',
  interactionRadius: 70, heightTolerance: 35,
  targets: {
    echo: { id: 'echo', name: 'Eco do Vigia', x: 350, y: 750, z: 0, action: 'Escutar' },
    seal: { id: 'seal', name: 'Selo da Galeria', x: 1493.75, y: 562.5, z: 137.5, action: 'Restaurar' },
    portal: { id: 'portal', name: 'Fenda', x: WORLD.portal.x, y: WORLD.portal.y, z: WORLD.portal.z, action: 'Atravessar' },
  },
});

export const LIGHTNING = freezeDeep({ cost: 24, cooldown: 1.6, damage: 34,
  radius: 12, heightRadius: 16, speed: 1100, lifetime: .85,
  chainCount: 1, chainRange: 140, chainMultiplier: .65 });
export const STEERING = freezeDeep({ attackTurnRate: 18, dashTurnRate: 5, dashMaxAngle: Math.PI / 4 });

export const BLESSINGS = freezeDeep({
  cyan_surge: { id: 'cyan_surge', name: 'Maré Rúnica', description: 'Ondas ciano 25% mais fortes e 25% mais largas.' },
  fleetfoot: { id: 'fleetfoot', name: 'Passo da Andarilha', description: 'Esquiva recarrega mais depressa e movimento ganha 10% de velocidade.' },
  vigor: { id: 'vigor', name: 'Vigor Ancestral', description: 'Receba 30 de vida máxima e recupere 30 de vida.' },
  lifesteal: { id: 'lifesteal', name: 'Pacto da Fenda', description: 'Dano causado recupera 8% desse valor como vida.' },
  shadow_well: { id: 'shadow_well', name: 'Poço de Sombra', description: 'A Sombra recebe 35 de capacidade e recarrega por completo.' },
  keen_edge: { id: 'keen_edge', name: 'Lâmina Luminosa', description: 'Golpes próximos causam 30% mais dano; o especial custa menos energia.' },
});

const STATUS = new Set(['ready', 'playing', 'paused', 'blessing', 'won', 'dead']);
const TYPES = new Set(['sentinel', 'archer', 'brute', 'warden']);
const ENEMY_STATES = new Set(['approach', 'flank', 'guard', 'windup', 'attack', 'recover', 'stunned', 'dead']);
const PLAYER_ANIMS = new Set(['idle', 'run', 'jump', 'attack', 'cast', 'dash', 'guard', 'hurt', 'dead']);
const SNAPSHOT_VERSION = 3;
const GRAVITY = 2000;
const STEP_HEIGHT = 15;
const EPS = 1e-7;
const TAU = Math.PI * 2;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const finite = v => typeof v === 'number' && Number.isFinite(v);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const direction = (x, y, fallback = { x: 0, y: -1 }) => {
  const length = Math.hypot(x, y);
  return length > EPS ? { x: x / length, y: y / length } : { ...fallback };
};
const inRect = (x, y, r) => x >= r.x - EPS && x <= r.x + r.width + EPS && y >= r.y - EPS && y <= r.y + r.height + EPS;
const copy = value => JSON.parse(JSON.stringify(value));

const allWavesCleared = state => state.wave === 3 && state.waveCleared;
const brokenWards = state => (state.props ?? []).filter(p => p.type === 'ward' && p.state === 'broken').length;
const echoAvailable = state => (state.roomIndex ?? 0) === 1 ? brokenWards(state) === 2
  : state.wave >= 2 || (state.wave === 1 && state.waveCleared);
const solidProp = prop => prop.state === 'intact' && ['cover','ward','gate'].includes(prop.type);
const turnTowards = (from, to, limit) => {
  const delta = Math.atan2(from.x * to.y - from.y * to.x, from.x * to.x + from.y * to.y);
  const angle = clamp(delta, -limit, limit), c = Math.cos(angle), s = Math.sin(angle);
  return direction(from.x * c - from.y * s, from.x * s + from.y * c, from);
};

export function getRoomDefinition(state = {}) { return ROOMS[state.roomIndex === 1 ? 1 : 0]; }

/** Pure presentation contract. Targets and objectives never expose state refs. */
export function getMissionView(state) {
  const s = state ?? {}, p = s.player, room = getRoomDefinition(s), mission = room.mission;
  const echo = s.mission?.echoRecovered === true, seal = s.mission?.sealRestored === true;
  const wards = brokenWards(s), hasWards = room.index === 1;
  let step = 'combat', target = null, optional = null;
  let objective = 'Vença a primeira onda para revelar o Eco do Vigia.';
  if (s.status === 'won') {
    step = 'complete'; objective = room.index === 0 ? 'O juramento do Vigia foi cumprido.' : 'O nome foi lembrado. Você atravessou as duas salas da Fenda.';
  } else if (seal) {
    step = 'portal'; target = { ...mission.targets.portal };
    objective = room.index === 0 ? 'Atravesse a Fenda para alcançar a Galeria dos Nomes Perdidos.' : 'Atravesse a Fenda na galeria.';
  } else if (hasWards && wards < 2) {
    step = 'wards'; objective = 'Quebre as duas âncoras que aprisionam a memória da Galeria.';
    const remaining = (s.props ?? []).filter(q => q.type === 'ward' && q.state !== 'broken')
      .sort((a,b) => (p ? dist(p,a)-dist(p,b) : a.id-b.id));
    const nearest = remaining[0];
    if (nearest) target = { id: nearest.key, name: nearest.key === 'ward_west' ? 'Âncora do Poente' : 'Âncora do Silêncio',
      x: nearest.x, y: nearest.y, z: nearest.z, action: 'Quebrar' };
    optional = 'A espada, a onda e o raio podem romper as âncoras durante o combate.';
  } else if (!echo && echoAvailable(s)) {
    step = 'echo'; target = { ...mission.targets.echo };
    objective = hasWards ? 'Escute o Nome Perdido, além do portão da galeria.' : 'Recupere o Eco do Vigia junto à parede oeste.';
    optional = hasWards ? 'As correntes se partiram. Uma voz ainda espera ser lembrada.'
      : allWavesCleared(s) ? 'As três ondas terminaram. Leve o juramento à galeria.' : 'Uma lembrança espera entre as ruínas do oeste.';
  } else if (echo && allWavesCleared(s)) {
    step = 'seal'; target = { ...mission.targets.seal };
    objective = hasWards ? 'Leve o nome ao Selo da Galeria e restaure a passagem.' : 'Suba a escadaria e restaure o Selo da Galeria.';
  } else if (echo) {
    objective = 'Vença as três ondas para despertar o Selo da Galeria.';
    optional = hasWards ? 'O Nome Perdido está com você.' : 'O juramento do Vigia está com você.';
  }
  const canInteract = Boolean(s.status === 'playing' && p?.hp > 0 &&
    (step === 'echo' || step === 'seal') &&
    dist(p, target) <= MISSION.interactionRadius && Math.abs(p.z - target.z) <= MISSION.heightTolerance);
  const extraObjectives = hasWards ? [{ id: 'wards', text: 'Romper as âncoras', current: wards, total: 2, complete: wards === 2 }] : [];
  extraObjectives.push({ id: 'waves', text: 'Vencer as ondas', current: Math.max(0,(s.wave || 0)-(s.waveCleared ? 0 : 1)), total: 3, complete: allWavesCleared(s) });
  return { title: mission.title, roomTitle: room.name, objective,
    progress: `${Number(echo) + Number(seal) + (hasWards ? wards : 0)}/${hasWards ? 4 : 2}`,
    step, target, canInteract, optional, secondary: hasWards ? `Âncoras ${wards}/2` : null, extraObjectives };
}

/** null means a visible wall/non-walkable footprint, rather than floor z=0. */
export function floorAt(x, y) {
  if (!finite(x) || !finite(y)) return null;
  // The ramp wins inside its footprint, including its overlap with the
  // landing. Otherwise that overlap creates an unwalkable 18px riser.
  if (y >= 575 - EPS && y <= 725 + EPS) {
    const t = clamp((725 - y) / 150, 0, 1);
    if (Math.abs(x - (1150 + 162.5 * t)) <= 75 + EPS) return 137.5 * t;
  }
  for (const platform of WORLD.platforms) if (inRect(x, y, platform)) return platform.z;
  return inRect(x, y, WORLD.floor) ? 0 : null;
}

export const groundHeightAt = floorAt;

function solidHeightAt(x, y) {
  const floor = floorAt(x, y);
  if (floor !== null) return floor;
  // Visible front of the gallery; airborne actors/bolts can pass above it.
  if (x >= 1287.5 && x <= 1887.5 && y >= 537.5 && y < 650) return 137.5;
  return 450;
}

/** Earliest swept contact with a vertical cylinder, including height. */
export function segmentCylinderHit(from, to, target, radius, minZ, maxZ) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const ox = from.x - target.x, oy = from.y - target.y;
  const a = dx * dx + dy * dy, c = ox * ox + oy * oy - radius * radius;
  let lo = 0, hi = 1;
  if (a < EPS) {
    if (c > 0) return null;
  } else {
    const b = 2 * (ox * dx + oy * dy), discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return null;
    const root = Math.sqrt(Math.max(0, discriminant));
    lo = Math.max(lo, (-b - root) / (2 * a));
    hi = Math.min(hi, (-b + root) / (2 * a));
  }
  if (Math.abs(dz) < EPS) {
    if (from.z < minZ || from.z > maxZ) return null;
  } else {
    const z1 = (minZ - from.z) / dz, z2 = (maxZ - from.z) / dz;
    lo = Math.max(lo, Math.min(z1, z2));
    hi = Math.min(hi, Math.max(z1, z2));
  }
  return lo <= hi + EPS && hi >= 0 && lo <= 1 ? clamp(lo, 0, 1) : null;
}

function terrainHit(from, to, heightRadius = 0) {
  const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 7));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t;
    const z = from.z + (to.z - from.z) * t;
    if (x < 122.5 || x > 1890 || y < 531.25 || y > 1168.75 || z + heightRadius < solidHeightAt(x, y) - 2) return t;
  }
  return null;
}

const STATS = {
  sentinel: { hp: 54, speed: 137, radius: 22, damage: 13, range: 66, windup: .43, recover: .58, shield: 0 },
  archer: { hp: 46, speed: 111, radius: 21, damage: 12, range: 600, windup: .78, recover: .90, shield: 0 },
  brute: { hp: 114, speed: 88, radius: 31, damage: 25, range: 88, windup: .77, recover: 1.05, shield: 62 },
  warden: { hp: 330, speed: 104, radius: 37, damage: 24, range: 116, windup: .86, recover: .78, shield: 0 },
};

const WAVES = [
  [['sentinel', 365, 640], ['sentinel', 810, 650], ['archer', 1180, 800], ['brute', 1280, 665]],
  [['sentinel', 340, 780], ['sentinel', 730, 560], ['sentinel', 840, 850],
    ['archer', 1190, 455], ['archer', 1320, 805], ['brute', 1100, 680]],
  [['sentinel', 350, 590], ['sentinel', 760, 810], ['sentinel', 825, 550],
    ['archer', 1130, 810], ['archer', 1410, 455], ['brute', 1270, 665], ['warden', 1230, 455]],
];

const COMMON_PROPS = [
  { key: 'cover_west', type: 'cover', x: 820, y: 930, z: 0, radius: 40, height: 112, maxHp: 90 },
  { key: 'cover_east', type: 'cover', x: 1410, y: 1000, z: 0, radius: 44, height: 120, maxHp: 110 },
  { key: 'hanging_brazier', type: 'hanging', x: 1200, y: 800, z: 0, radius: 26, height: 185, maxHp: 24,
    dropHeight: 185, fallDuration: .8, damageRadius: 120, damageEnemy: 70, damagePlayer: 24 },
];
export const ROOMS = freezeDeep([
  { index: 0, id: 'runic_sanctuary', name: 'Santuário das Marés Rúnicas', roomName: 'Santuário das Marés Rúnicas', enemyCounts: [4,6,7],
    waves: WAVES.map(wave => wave.map(([type,x,y]) => [type,x*WORLD.scale,y*WORLD.scale])),
    mission: MISSION, props: COMMON_PROPS.map(p => ({...p})),
    lore: 'O Vigia guardou esta passagem até que seu próprio nome se perdeu. Seu juramento ainda ressoa entre as pedras.' },
  { index: 1, id: 'lost_names_gallery', name: 'Galeria dos Nomes Perdidos', roomName: 'Galeria dos Nomes Perdidos', enemyCounts: [4,5,6],
    waves: [
      [['sentinel',500,1020],['sentinel',1000,710],['archer',1750,1050],['brute',1550,870]],
      [['sentinel',430,1000],['sentinel',1040,1080],['archer',1405,570],['archer',1760,1040],['brute',1100,850]],
      [['sentinel',450,740],['sentinel',990,1080],['archer',1405,570],['archer',1770,570],['brute',1600,1050],['warden',1680,565]],
    ],
    mission: { id: 'lost_name', title: 'O nome que a pedra esqueceu', interactionRadius: 70, heightTolerance: 35,
      targets: { echo: { id: 'echo', name: 'Nome Perdido', x: 1770, y: 565, z: 137.5, action: 'Escutar' },
        seal: { ...MISSION.targets.seal }, portal: { ...MISSION.targets.portal } } },
    props: [...COMMON_PROPS.map(p => ({...p})),
      { key: 'ward_west', type: 'ward', x: 390, y: 760, z: 0, radius: 28, height: 88, maxHp: 70 },
      { key: 'ward_east', type: 'ward', x: 1660, y: 950, z: 0, radius: 28, height: 88, maxHp: 70 },
      { key: 'gallery_gate', type: 'gate', x: 1510, y: 565, z: 137.5, radius: 30, height: 130, maxHp: 1 }],
    lore: 'A Fenda devora os nomes que ligam a memória ao corpo. As âncoras desta galeria foram erguidas para impedir que alguém lembrasse.' },
]);
const createProps = (roomIndex, allocate) => ROOMS[roomIndex].props.map(def =>
  ({...def,id:allocate(),hp:def.maxHp,state:'intact',timer:0}));

function newPlayer() {
  return { ...WORLD.spawn, radius: 22, vz: 0, onGround: true,
    hp: 125, maxHp: 125, energy: 100, maxEnergy: 100, potions: 3, maxPotions: 3,
    shadow: false, shadowEssence: 100, maxShadowEssence: 100,
    facing: { x: 0, y: -1 }, anim: 'idle', animTime: 0,
    attackTimer: 0, dashTimer: 0, invulnerable: 0, cooldowns: { dash: 0, special: 0, lightning: 0 },
    combo: 0, comboWindow: 0, attackElapsed: 0, attackDuration: 0,
    attackReleased: false, attackQueued: false, attackKind: '',
    attackFacing: { x: 0, y: -1 }, dashDirection: { x: 0, y: -1 }, dashOrigin: { x: 0, y: -1 },
    jumpsUsed: 0, coyote: .11, jumpBuffer: 0, hurtTimer: 0,
    blocking: false, blockWasHeld: false, parryTimer: 0, lastSafe: { ...WORLD.spawn },
  };
}

function newState() {
  return { status: 'ready', time: 0, roomIndex: 0, roomName: ROOMS[0].name, roomKills: 0, legacyCompleted: false,
    wave: 0, kills: 0, totalEnemies: WORLD.totalEnemies, waveEnemyTotal: 0, waveKills: 0,
    waveCleared: false, portalActive: false, player: newPlayer(), enemies: [],
    mission: { echoRecovered: false, sealRestored: false },
    projectiles: [], effects: [], props: [], blessingChoices: [], blessings: [],
    message: 'Cumpra o juramento do Vigia e atravesse a Fenda na galeria.' };
}

function safeJson(value, seen = new Set(), budget = { n: 0 }) {
  if (++budget.n > 40000) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.length <= 1200;
  if (!value || typeof value !== 'object' || seen.has(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return false;
  const keys = Object.keys(value);
  if (keys.length > (Array.isArray(value) ? 512 : 100)) return false;
  seen.add(value);
  const valid = keys.every(key => !['__proto__', 'constructor', 'prototype'].includes(key) && safeJson(value[key], seen, budget));
  seen.delete(value);
  return valid;
}

/** Validate the entire action state, not just profile HP; no executable data. */
function validateLegacySnapshot(value) {
  try {
    if (typeof value === 'string') {
      if (value.length > 350000) throw new Error('arquivo demasiado grande');
      value = JSON.parse(value);
    }
    if (!safeJson(value)) throw new Error('dados não serializáveis');
    const s = value?.state, p = s?.player, legacy = value?.version === 1;
    const number = (v, min, max) => finite(v) && v >= min && v <= max;
    const integer = (v, min, max) => Number.isInteger(v) && number(v, min, max);
    const vector = v => v && number(v.x, -1.001, 1.001) && number(v.y, -1.001, 1.001) && Math.hypot(v.x, v.y) > .9 && Math.hypot(v.x, v.y) < 1.01;
    const position = a => a && number(a.x, 95, 1515) && number(a.y, 425, 940) && number(a.z, -2, 650);
    const bools = (a, keys) => keys.every(k => typeof a[k] === 'boolean');
    if ((!legacy && value?.version !== 2) || !integer(value.seed, 0, 0xffffffff) || !integer(value.rng, 1, 0xffffffff) || !integer(value.nextId, 1, 100000000)) throw new Error('versão ou cabeçalho inválido');
    if (!s || !STATUS.has(s.status) || !number(s.time, 0, 864000) || typeof s.roomName !== 'string' || typeof s.message !== 'string') throw new Error('estado inválido');
    if (!integer(s.wave, 0, 3) || s.totalEnemies !== 17 || !integer(s.kills, 0, 17) || !integer(s.waveKills, 0, 7) || !integer(s.waveEnemyTotal, 0, 7) || !bools(s, ['portalActive', 'waveCleared'])) throw new Error('progresso inválido');
    if (!Array.isArray(s.blessings) || s.blessings.length > 2 || new Set(s.blessings).size !== s.blessings.length || s.blessings.some(id => !Object.hasOwn(BLESSINGS, id))) throw new Error('bênçãos inválidas');
    if (!Array.isArray(s.blessingChoices) || s.blessingChoices.length > 3 || new Set(s.blessingChoices.map(c => c?.id)).size !== s.blessingChoices.length || s.blessingChoices.some(c => !c || !Object.hasOwn(BLESSINGS, c.id) || c.name !== BLESSINGS[c.id].name || c.description !== BLESSINGS[c.id].description || s.blessings.includes(c.id))) throw new Error('escolhas inválidas');
    if (!p || !position(p) || !position(p.lastSafe) || !vector(p.facing) || !vector(p.attackFacing) || !vector(p.dashDirection) || !PLAYER_ANIMS.has(p.anim)) throw new Error('personagem inválido');
    if (p.radius !== 22 || p.maxHp !== 125 + (s.blessings.includes('vigor') ? 30 : 0) || p.maxEnergy !== 100 || p.maxPotions !== 3 || p.maxShadowEssence !== 100 + (s.blessings.includes('shadow_well') ? 35 : 0)) throw new Error('atributos inválidos');
    if (!number(p.hp, 0, p.maxHp) || !number(p.energy, 0, p.maxEnergy) || !number(p.shadowEssence, 0, p.maxShadowEssence) || !integer(p.potions, 0, 3) || !number(p.vz, -1800, 850) || !integer(p.combo, 0, 3) || !integer(p.jumpsUsed, 0, 2)) throw new Error('recursos inválidos');
    if (!bools(p, ['onGround','shadow','attackReleased','attackQueued','blocking','blockWasHeld']) || !['','sword','special'].includes(p.attackKind)) throw new Error('ação inválida');
    for (const [key,max] of Object.entries({animTime:10000,attackTimer:2,dashTimer:.2,invulnerable:3,comboWindow:2,attackElapsed:2,attackDuration:2,coyote:.2,jumpBuffer:.2,hurtTimer:2,parryTimer:.3})) if (!number(p[key],0,max)) throw new Error('temporizador inválido');
    if (!number(p.cooldowns?.dash,0,5) || !number(p.cooldowns?.special,0,10)) throw new Error('recarga inválida');
    if ((p.attackTimer>0 && !p.attackKind) || (p.attackKind==='sword' && p.combo<1) || p.attackTimer>p.attackDuration+EPS || (p.shadow && p.shadowEssence<=0) || (p.onGround && Math.abs(p.vz)>EPS)) throw new Error('ação inconsistente');
    if (!Array.isArray(s.enemies) || s.enemies.length > 7 || !Array.isArray(s.projectiles) || s.projectiles.length > 180 || !Array.isArray(s.effects) || s.effects.length > 96) throw new Error('entidades inválidas');
    const ids = new Set();
    const id = a => integer(a?.id,1,value.nextId-1) && !ids.has(a.id) && (ids.add(a.id),true);
    for (const e of s.enemies) {
      if (!id(e) || !TYPES.has(e.type) || !ENEMY_STATES.has(e.state) || !position(e) || !vector(e.facing) || !vector(e.attackDirection) || !position(e.attackTarget) || !bools(e,['dead','attackReleased','onGround'])) throw new Error('inimigo inválido');
      if (e.radius !== STATS[e.type].radius || e.maxHp!==Math.round(STATS[e.type].hp*(1+(s.wave-1)*.06)) || !number(e.hp,0,e.maxHp) || e.maxShield!==STATS[e.type].shield || !number(e.shield,0,e.maxShield) || !number(e.timer,0,5) || !number(e.animTime,0,10000) || !number(e.hurtTimer,0,2) || !number(e.vz,-1800,850) || !integer(e.phase,1,2) || ![-1,1].includes(e.flankSign) || !['','melee','bolt','fan','radial'].includes(e.attackKind)) throw new Error('combate inimigo inválido');
      if (e.dead !== (e.hp <= 0) || e.dead !== (e.state === 'dead')) throw new Error('morte inconsistente');
    }
    for (const a of s.projectiles) {
      if (!id(a) || !['wave','bolt'].includes(a.type) || (a.type==='wave'?a.owner!=='player':a.owner!=='enemy') || !number(a.x,90,1520) || !number(a.y,420,945) || !number(a.z,-50,800) || !number(a.vx,-1500,1500) || !number(a.vy,-1500,1500) || !number(a.vz,-1500,1500) || !number(a.ttl,0,4) || !number(a.damage,0,150) || !number(a.radius,1,130) || !number(a.heightRadius,1,100) || typeof a.special !== 'boolean' || !integer(a.combo,0,3) || !integer(a.sourceId,0,value.nextId-1)) throw new Error('projétil inválido');
      if (!Array.isArray(a.hitIds) || a.hitIds.length > 17 || new Set(a.hitIds).size !== a.hitIds.length || a.hitIds.some(hit => hit !== 'player' && !integer(hit,1,value.nextId-1))) throw new Error('impactos inválidos');
    }
    for (const e of s.effects) if (!id(e) || !position(e) || typeof e.type !== 'string' || !number(e.ttl,0,5) || !number(e.maxTtl,.01,5) || !number(e.radius,0,300) || !vector(e.facing) || typeof e.color !== 'string') throw new Error('efeito inválido');
    if ((s.status === 'ready') !== (s.wave === 0) || (s.status === 'dead') !== (p.hp <= 0)) throw new Error('estado terminal inconsistente');
    if (s.wave > 0 && s.waveEnemyTotal !== WORLD.enemyCounts[s.wave-1]) throw new Error('contagem da onda inválida');
    if (s.waveKills > s.waveEnemyTotal || s.kills !== WORLD.enemyCounts.slice(0,Math.max(0,s.wave-1)).reduce((a,b)=>a+b,0)+s.waveKills) throw new Error('recompensas inconsistentes');
    if (s.blessings.length !== Math.max(0,s.wave-1)) throw new Error('progressão de bênçãos inválida');
    if (s.status === 'blessing' && (s.wave < 1 || s.wave > 2 || s.blessingChoices.length !== 3 || !s.waveCleared)) throw new Error('recompensa incompleta');
    if (s.status !== 'blessing' && s.blessingChoices.length !== 0) throw new Error('escolhas fora da recompensa');
    if (s.waveCleared !== (s.wave > 0 && s.waveKills === s.waveEnemyTotal)) throw new Error('ondas inconsistentes');
    if (legacy) {
      // Validate the original v1 invariant BEFORE granting migration flags.
      if (s.portalActive !== allWavesCleared(s)) throw new Error('portal antigo inconsistente');
    } else {
      if (!s.mission || Array.isArray(s.mission) || !bools(s.mission, ['echoRecovered','sealRestored'])) throw new Error('missão inválida');
      if ((s.mission.echoRecovered && !echoAvailable(s)) ||
        (s.mission.sealRestored && (!s.mission.echoRecovered || !allWavesCleared(s)))) throw new Error('ordem da missão inválida');
      if (s.portalActive !== Boolean(allWavesCleared(s) && s.mission.sealRestored)) throw new Error('portal inconsistente');
    }
    if (s.status === 'won' && !s.portalActive) throw new Error('vitória sem portal');
    if (s.enemies.filter(e=>!e.dead).length !== s.waveEnemyTotal-s.waveKills) throw new Error('inimigos inconsistentes');
    const snapshot = copy(value);
    snapshot.version = 2;
    if (legacy) snapshot.state.mission = { echoRecovered: s.portalActive, sealRestored: s.portalActive };
    return { ok: true, snapshot };
  } catch (error) {
    return { ok: false, error: `Salvamento 2D inválido: ${error.message}.` };
  }
}

function validateCurrentSnapshot(value) {
  try {
    if (typeof value === 'string') {
      if (value.length > 350000) throw new Error('arquivo demasiado grande');
      value = JSON.parse(value);
    }
    if (!safeJson(value)) throw new Error('dados não serializáveis');
    const s = value?.state, p = s?.player;
    const number = (v, min, max) => finite(v) && v >= min && v <= max;
    const integer = (v, min, max) => Number.isInteger(v) && number(v, min, max);
    const vector = v => v && number(v.x, -1.001, 1.001) && number(v.y, -1.001, 1.001) && Math.hypot(v.x, v.y) > .9 && Math.hypot(v.x, v.y) < 1.01;
    const position = a => a && number(a.x, 118.75, 1893.75) && number(a.y, 531.25, 1175) && number(a.z, -2.5, 820);
    const bools = (a, keys) => keys.every(k => typeof a[k] === 'boolean');
    if ((value?.version !== SNAPSHOT_VERSION) || !integer(value.seed, 0, 0xffffffff) || !integer(value.rng, 1, 0xffffffff) || !integer(value.nextId, 1, 100000000)) throw new Error('versão ou cabeçalho inválido');
    if (!s || !STATUS.has(s.status) || !number(s.time, 0, 864000) || typeof s.roomName !== 'string' || typeof s.message !== 'string') throw new Error('estado inválido');
    if (!integer(s.roomIndex,0,1) || s.roomName !== ROOMS[s.roomIndex].name || !integer(s.roomKills,0,s.roomIndex===0?17:15) || typeof s.legacyCompleted !== 'boolean') throw new Error('sala inválida');
    const room = ROOMS[s.roomIndex];
    if (!integer(s.wave, 0, 3) || s.totalEnemies !== 32 || !integer(s.kills, 0, 32) || !integer(s.waveKills, 0, 7) || !integer(s.waveEnemyTotal, 0, 7) || !bools(s, ['portalActive', 'waveCleared'])) throw new Error('progresso inválido');
    if (!Array.isArray(s.blessings) || s.blessings.length > 4 || new Set(s.blessings).size !== s.blessings.length || s.blessings.some(id => !Object.hasOwn(BLESSINGS, id))) throw new Error('bênçãos inválidas');
    if (!Array.isArray(s.blessingChoices) || s.blessingChoices.length > 3 || new Set(s.blessingChoices.map(c => c?.id)).size !== s.blessingChoices.length || s.blessingChoices.some(c => !c || !Object.hasOwn(BLESSINGS, c.id) || c.name !== BLESSINGS[c.id].name || c.description !== BLESSINGS[c.id].description || s.blessings.includes(c.id))) throw new Error('escolhas inválidas');
    if (!p || !position(p) || !position(p.lastSafe) || !vector(p.facing) || !vector(p.attackFacing) || !vector(p.dashDirection) || !vector(p.dashOrigin) || !PLAYER_ANIMS.has(p.anim)) throw new Error('personagem inválido');
    if (p.radius !== 22 || p.maxHp !== 125 + (s.blessings.includes('vigor') ? 30 : 0) || p.maxEnergy !== 100 || p.maxPotions !== 3 || p.maxShadowEssence !== 100 + (s.blessings.includes('shadow_well') ? 35 : 0)) throw new Error('atributos inválidos');
    if (!number(p.hp, 0, p.maxHp) || !number(p.energy, 0, p.maxEnergy) || !number(p.shadowEssence, 0, p.maxShadowEssence) || !integer(p.potions, 0, 3) || !number(p.vz, -1800, 850) || !integer(p.combo, 0, 3) || !integer(p.jumpsUsed, 0, 2)) throw new Error('recursos inválidos');
    if (!bools(p, ['onGround','shadow','attackReleased','attackQueued','blocking','blockWasHeld']) || !['','sword','special','lightning'].includes(p.attackKind)) throw new Error('ação inválida');
    for (const [key,max] of Object.entries({animTime:10000,attackTimer:2,dashTimer:.2,invulnerable:3,comboWindow:2,attackElapsed:2,attackDuration:2,coyote:.2,jumpBuffer:.2,hurtTimer:2,parryTimer:.3})) if (!number(p[key],0,max)) throw new Error('temporizador inválido');
    if (!number(p.cooldowns?.dash,0,5) || !number(p.cooldowns?.special,0,10) || !number(p.cooldowns?.lightning,0,5)) throw new Error('recarga inválida');
    if ((p.attackTimer>0 && !p.attackKind) || (p.attackKind==='sword' && p.combo<1) || p.attackTimer>p.attackDuration+EPS || (p.shadow && p.shadowEssence<=0) || (p.onGround && Math.abs(p.vz)>EPS)) throw new Error('ação inconsistente');
    if (!Array.isArray(s.enemies) || s.enemies.length > 7 || !Array.isArray(s.projectiles) || s.projectiles.length > 180 || !Array.isArray(s.effects) || s.effects.length > 96) throw new Error('entidades inválidas');
    const ids = new Set();
    const id = a => integer(a?.id,1,value.nextId-1) && !ids.has(a.id) && (ids.add(a.id),true);
    for (const e of s.enemies) {
      if (!id(e) || !TYPES.has(e.type) || !ENEMY_STATES.has(e.state) || !position(e) || !vector(e.facing) || !vector(e.attackDirection) || !position(e.attackTarget) || !bools(e,['dead','attackReleased','onGround'])) throw new Error('inimigo inválido');
      if (e.radius !== STATS[e.type].radius || e.maxHp!==Math.round(STATS[e.type].hp*(1+(s.wave-1)*.06)) || !number(e.hp,0,e.maxHp) || e.maxShield!==STATS[e.type].shield || !number(e.shield,0,e.maxShield) || !number(e.timer,0,5) || !number(e.animTime,0,10000) || !number(e.hurtTimer,0,2) || !number(e.vz,-1800,850) || !integer(e.phase,1,2) || ![-1,1].includes(e.flankSign) || !['','melee','bolt','fan','radial'].includes(e.attackKind)) throw new Error('combate inimigo inválido');
      if (e.dead !== (e.hp <= 0) || e.dead !== (e.state === 'dead')) throw new Error('morte inconsistente');
    }
    for (const a of s.projectiles) {
      if (!id(a) || !['wave','bolt','lightning'].includes(a.type) || (a.type!=='bolt'?a.owner!=='player':a.owner!=='enemy') || !number(a.x,112.5,1900) || !number(a.y,525,1181.25) || !number(a.z,-62.5,1000) || !number(a.vx,-1500,1500) || !number(a.vy,-1500,1500) || !number(a.vz,-1500,1500) || !number(a.ttl,0,4) || !number(a.damage,0,150) || !number(a.radius,1,130) || !number(a.heightRadius,1,100) || typeof a.special !== 'boolean' || !integer(a.combo,0,3) || !integer(a.sourceId,0,value.nextId-1)) throw new Error('projétil inválido');
      if (!Array.isArray(a.hitIds) || a.hitIds.length > 64 || new Set(a.hitIds).size !== a.hitIds.length || a.hitIds.some(hit => hit !== 'player' && !integer(hit,1,value.nextId-1))) throw new Error('impactos inválidos');
      if (!Array.isArray(a.barrierIds) || a.barrierIds.length > 6 || new Set(a.barrierIds).size !== a.barrierIds.length || a.barrierIds.some(hit => !integer(hit,1,value.nextId-1))) throw new Error('barreiras de projétil inválidas');
      if (a.type === 'lightning' && (!integer(a.chainRemaining,0,1) || a.chainRange !== LIGHTNING.chainRange)) throw new Error('raio inválido');
    }
    for (const e of s.effects) if (!id(e) || !position(e) || typeof e.type !== 'string' || !number(e.ttl,0,5) || !number(e.maxTtl,.01,5) || !number(e.radius,0,300) || !vector(e.facing) || typeof e.color !== 'string' || (e.to !== undefined && !position(e.to))) throw new Error('efeito inválido');
    if ((s.status === 'ready' && s.roomIndex !== 0) || (s.status === 'ready') !== (s.wave === 0) || (s.status === 'dead') !== (p.hp <= 0)) throw new Error('estado terminal inconsistente');
    if (s.wave > 0 && s.waveEnemyTotal !== room.enemyCounts[s.wave-1]) throw new Error('contagem da onda inválida');
    if (s.waveKills > s.waveEnemyTotal || s.roomKills !== room.enemyCounts.slice(0,Math.max(0,s.wave-1)).reduce((a,b)=>a+b,0)+s.waveKills || s.kills !== s.roomKills + (s.roomIndex === 1 ? 17 : 0)) throw new Error('recompensas inconsistentes');
    if (s.blessings.length !== s.roomIndex*2 + Math.max(0,s.wave-1)) throw new Error('progressão de bênçãos inválida');
    if (s.status === 'blessing' && (s.wave < 1 || s.wave > 2 || s.blessingChoices.length !== 3 || !s.waveCleared)) throw new Error('recompensa incompleta');
    if (s.status !== 'blessing' && s.blessingChoices.length !== 0) throw new Error('escolhas fora da recompensa');
    if (s.waveCleared !== (s.wave > 0 && s.waveKills === s.waveEnemyTotal)) throw new Error('ondas inconsistentes');
    if (!Array.isArray(s.props) || s.props.length !== (s.status === 'ready' && s.props.length === 0 ? 0 : room.props.length)) throw new Error('objetos da sala inválidos');
    const keys = new Set();
    for (const prop of s.props) {
      const def = room.props.find(q => q.key === prop?.key);
      if (!def || keys.has(prop.key) || !id(prop)) throw new Error('identidade de objeto inválida');
      keys.add(prop.key);
      for (const field of ['type','x','y','z','radius','height','maxHp']) if (prop[field] !== def[field]) throw new Error('geometria de objeto inválida');
      if (!number(prop.hp,0,prop.maxHp) || !['intact','falling','broken','open'].includes(prop.state) || !number(prop.timer,0,.8)) throw new Error('estado de objeto inválido');
      if ((prop.state === 'intact') !== (prop.hp > 0)) throw new Error('vida de objeto inconsistente');
      if (prop.type === 'gate') {
        if (!['intact','open'].includes(prop.state)) throw new Error('portão inválido');
      } else if (prop.state === 'open' || (prop.state === 'falling' && prop.type !== 'hanging')) throw new Error('objeto inconsistente');
      if ((prop.state === 'falling') !== (prop.timer > 0)) throw new Error('queda inconsistente');
      if (prop.type === 'hanging') for (const field of ['dropHeight','fallDuration','damageRadius','damageEnemy','damagePlayer'])
        if (prop[field] !== def[field]) throw new Error('perigo inválido');
    }
    for (const projectile of s.projectiles) if (projectile.barrierIds.some(id => !s.props.some(q => q.id === id && ['cover','ward','gate'].includes(q.type)))) throw new Error('barreira ausente');
    if (s.roomIndex === 1 && s.props.find(q => q.type === 'gate')?.state !== (brokenWards(s) === 2 ? 'open' : 'intact')) throw new Error('portão e âncoras inconsistentes');
    if (!s.mission || Array.isArray(s.mission) || !bools(s.mission, ['echoRecovered','sealRestored'])) throw new Error('missão inválida');
    if ((s.mission.echoRecovered && !echoAvailable(s)) ||
      (s.mission.sealRestored && (!s.mission.echoRecovered || !allWavesCleared(s)))) throw new Error('ordem da missão inválida');
    if (s.portalActive !== Boolean(allWavesCleared(s) && s.mission.sealRestored)) throw new Error('portal inconsistente');
    if (s.legacyCompleted && !(s.roomIndex === 0 && s.status === 'won' && s.portalActive)) throw new Error('conclusão legada inválida');
    if (s.status === 'won' && s.roomIndex !== 1 && !s.legacyCompleted) throw new Error('vitória antes da segunda sala');
    if (s.status === 'won' && !s.portalActive) throw new Error('vitória sem portal');
    if (s.enemies.filter(e=>!e.dead).length !== s.waveEnemyTotal-s.waveKills) throw new Error('inimigos inconsistentes');
    const snapshot = copy(value);
    snapshot.version = SNAPSHOT_VERSION;
    return { ok: true, snapshot };
  } catch (error) {
    return { ok: false, error: `Salvamento 2D inválido: ${error.message}.` };
  }
}


/** Upgrade validated old data once. Velocity, damage, resources and IDs stay intact. */
function migrateLegacySnapshot(old) {
  const value = copy(old), s = value.state;
  const scalePosition = p => { if (p) for (const key of ['x','y','z']) p[key] *= WORLD.scale; };
  scalePosition(s.player); scalePosition(s.player.lastSafe);
  s.player.dashOrigin = {...s.player.dashDirection}; s.player.cooldowns.lightning = 0;
  for (const e of s.enemies) { scalePosition(e); scalePosition(e.attackTarget); }
  for (const a of s.projectiles) { scalePosition(a); a.barrierIds = []; }
  for (const effect of s.effects) scalePosition(effect);
  s.roomIndex = 0; s.roomName = ROOMS[0].name; s.roomKills = s.kills; s.totalEnemies = WORLD.totalEnemies;
  s.legacyCompleted = s.status === 'won';
  s.props = createProps(0, () => value.nextId++);
  // Do not teleport or entomb an existing actor when introducing new scenery.
  for (const prop of s.props) if (solidProp(prop) && [s.player,...s.enemies.filter(e=>!e.dead)]
    .some(a => Math.abs(a.z-prop.z)<prop.height && dist(a,prop)<a.radius+prop.radius+2)) {
    prop.hp=0;prop.state='broken';
  }
  value.version = SNAPSHOT_VERSION;
  return value;
}

export function validateSnapshot(value) {
  try {
    if (typeof value === 'string') {
      if (value.length > 350000) throw new Error('arquivo demasiado grande');
      value = JSON.parse(value);
    }
    if (!safeJson(value)) throw new Error('dados não serializáveis');
    if (value?.version === 1 || value?.version === 2) {
      const legacy = validateLegacySnapshot(value);
      if (!legacy.ok) return legacy;
      value = migrateLegacySnapshot(legacy.snapshot);
    }
    return validateCurrentSnapshot(value);
  } catch (error) { return {ok:false,error:`Salvamento 2D inválido: ${error.message}.`}; }
}

export class Dungeon {
  constructor({ seed = 1, saved = null } = {}) {
    this.seed = Number.isInteger(seed) ? seed >>> 0 : 1;
    this._rng = this.seed || 0x6d2b79f5;
    this._nextId = 1;
    this._events = [];
    this.restored = false;
    this.loadError = null;
    this.state = newState();
    if (saved !== null && saved !== undefined) {
      const result = validateSnapshot(saved);
      if (result.ok) {
        const snapshot = result.snapshot;
        this.seed = snapshot.seed; this._rng = snapshot.rng; this._nextId = snapshot.nextId;
        this.state = snapshot.state;
        if (this.state.status === 'playing') this.state.status = 'paused';
        this.restored = true;
      } else {
        this.loadError = result.error;
        this.state.message = result.error;
        this._emit('save_invalid', this.state.player, { message: result.error });
      }
    }
  }

  _random() {
    let x = this._rng;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this._rng = x >>> 0;
    return this._rng / 4294967296;
  }

  _emit(type, at = this.state.player, extra = {}) {
    this._events.push({ type, x: at.x, y: at.y, z: at.z, ...copy(extra) });
    if (this._events.length > 256) this._events.shift();
  }

  _effect(type, at, radius, duration = .3, facing = { x: 0, y: -1 }, color = '#74f7ff', extra = {}) {
    this.state.effects.push({ id: this._nextId++, type, x: at.x, y: at.y,
      z: Math.max(0, at.z), ttl: duration, maxTtl: duration, radius, facing: { ...facing }, color, ...copy(extra) });
    if (this.state.effects.length > 96) this.state.effects.shift();
  }

  drainEvents() { const events = this._events; this._events = []; return events; }

  serialize() {
    return copy({ version: SNAPSHOT_VERSION, seed: this.seed, rng: this._rng,
      nextId: this._nextId, state: this.state });
  }

  start() {
    if (this.state.status === 'paused') return this.resume();
    if (this.state.status !== 'ready') return false;
    this.state.status = 'playing';
    if (!this.state.props.length) this.state.props = createProps(0, () => this._nextId++);
    this._spawnWave(1);
    this._emit('start');
    this._emit('room_enter',this.state.player,{roomIndex:0,roomName:this.state.roomName,text:ROOMS[0].lore,
      recovery:{hp:0,energy:0,shadowEssence:0,potions:0}});
    return true;
  }

  pause() {
    if (this.state.status !== 'playing') return false;
    this.state.status = 'paused';
    this.state.player.jumpBuffer = 0;
    this.state.player.attackQueued = false;
    return true;
  }

  resume() {
    if (this.state.status !== 'paused') return false;
    this.state.status = 'playing';
    return true;
  }

  restart() {
    this._rng = this.seed || 0x6d2b79f5; this._nextId = 1; this._events = [];
    this.state = newState(); this.restored = false; this.loadError = null;
    return this.start();
  }

  _spawnWave(wave) {
    const s = this.state, room = getRoomDefinition(s);
    s.wave = wave; s.waveEnemyTotal = room.enemyCounts[wave - 1];
    s.waveKills = 0; s.waveCleared = false; s.portalActive = false;
    s.enemies = []; s.projectiles = []; s.effects = []; s.blessingChoices = [];
    for (const [type, x, y] of room.waves[wave - 1]) {
      const cfg = STATS[type], maxHp = Math.round(cfg.hp * (1 + (wave - 1) * .06));
      const id = this._nextId++, z = floorAt(x, y) ?? 0;
      s.enemies.push({ id, type, x, y, z, vz: 0, onGround: true, radius: cfg.radius,
        hp: maxHp, maxHp, facing: direction(s.player.x-x,s.player.y-y),
        state: 'approach', timer: 0, animTime: 0, dead: false,
        shield: cfg.shield, maxShield: cfg.shield, phase: 1, attackKind: '',
        attackDirection: { x: 0, y: 1 }, attackTarget: { x: s.player.x, y: s.player.y, z: s.player.z },
        attackReleased: false, hurtTimer: 0, flankSign: id % 2 ? 1 : -1 });
    }
    s.message = `Onda ${wave}/3 · ${s.waveEnemyTotal} adversários. Use a esquiva e a onda da espada.`;
    this._emit('wave_start', s.player, { roomIndex:s.roomIndex, wave, count:s.waveEnemyTotal });
  }

  _enterRoom(index) {
    const s=this.state,p=s.player,room=ROOMS[index];
    const before={hp:p.hp,energy:p.energy,shadowEssence:p.shadowEssence,potions:p.potions};
    p.hp=Math.min(p.maxHp,p.hp+p.maxHp*.2);p.energy=Math.min(p.maxEnergy,p.energy+25);
    p.shadowEssence=Math.min(p.maxShadowEssence,p.shadowEssence+20);p.potions=Math.min(p.maxPotions,p.potions+1);
    const recovery=Object.fromEntries(Object.keys(before).map(key=>[key,p[key]-before[key]]));
    this._cancelActions();
    Object.assign(p,{...WORLD.spawn,vz:0,onGround:true,jumpsUsed:0,coyote:.11,jumpBuffer:0,
      shadow:false,invulnerable:0,hurtTimer:0,combo:0,comboWindow:0,attackElapsed:0,attackDuration:0,attackReleased:false,
      facing:{x:0,y:-1},attackFacing:{x:0,y:-1},dashDirection:{x:0,y:-1},dashOrigin:{x:0,y:-1},
      cooldowns:{dash:0,special:0,lightning:0},lastSafe:{...WORLD.spawn}});
    s.roomIndex=index;s.roomName=room.name;s.roomKills=0;s.legacyCompleted=false;
    s.mission={echoRecovered:false,sealRestored:false};s.props=createProps(index,()=>this._nextId++);
    this._spawnWave(1);
    this._emit('room_enter',p,{roomIndex:index,roomName:room.name,text:room.lore,recovery});
    s.message=getMissionView(s).objective;
  }

  chooseBlessing(id) {
    const s = this.state;
    if (s.status !== 'blessing' || !s.blessingChoices.some(c => c.id === id) || s.blessings.includes(id)) return false;
    s.blessings.push(id);
    const p = s.player;
    if (id === 'vigor') { p.maxHp += 30; p.hp = Math.min(p.maxHp, p.hp + 30); }
    if (id === 'shadow_well') { p.maxShadowEssence += 35; p.shadowEssence = p.maxShadowEssence; }
    p.hp = Math.min(p.maxHp, p.hp + 12);
    p.energy = Math.min(p.maxEnergy, p.energy + 30);
    this._cancelActions();
    s.status = 'playing';
    this._emit('blessing_chosen', p, { id, name: BLESSINGS[id].name });
    this._spawnWave(s.wave + 1);
    return true;
  }

  _has(id) { return this.state.blessings.includes(id); }

  tick(dt, input = {}) {
    if (this.state.status !== 'playing' || !finite(dt) || dt <= 0) return;
    dt = Math.min(dt, .25);
    const axis = key => finite(input[key]) ? clamp(input[key], -1, 1) : 0;
    let moveX = axis('moveX'), moveY = axis('moveY');
    const length = Math.hypot(moveX, moveY);
    if (length > 1) { moveX /= length; moveY /= length; }
    const normalized = { moveX, moveY, aimX: input.aimX, aimY: input.aimY,
      pointerActive: input.pointerActive === true && finite(input.aimX) && finite(input.aimY),
      attackHeld: input.attackHeld === true, blockHeld: input.blockHeld === true };
    const edges = ['attackPressed','jumpPressed','dashPressed','specialPressed','healPressed','shadowPressed','interactPressed','lightningPressed'];
    for (const key of edges) normalized[key] = input[key] === true;
    const steps = Math.ceil(dt * 120), step = dt / steps, initialRoom=this.state.roomIndex;
    for (let i = 0; i < steps && this.state.status === 'playing' && this.state.roomIndex === initialRoom; i++) {
      this._step(step, normalized);
      for (const key of edges) normalized[key] = false;
    }
  }

  _step(dt, input) {
    const s = this.state;
    s.time += dt;
    for (const effect of s.effects) effect.ttl -= dt;
    s.effects = s.effects.filter(e => e.ttl > 0);
    this._updateProps(dt);
    if(s.status!=='playing')return;
    this._updatePlayer(dt, input);
    for (const enemy of s.enemies) {
      if (s.status !== 'playing') break;
      this._updateEnemy(enemy, dt);
    }
    s.enemies = s.enemies.filter(e => !e.dead || e.timer > 0);
    if (s.status !== 'playing') return;
    this._updateProjectiles(dt);
    if (s.status !== 'playing') return;
    this._checkWave();
    if (input.interactPressed) this._tryMissionInteraction();
    if (s.status === 'playing' && s.portalActive && Math.abs(s.player.z-WORLD.portal.z) < 30 &&
      dist(s.player,WORLD.portal) < 35) {
      if(s.roomIndex===0){this._enterRoom(1);return;}
      s.status = 'won'; this._cancelActions();
      s.message = 'Naev voltou a ter nome. Você atravessou as duas salas da Fenda.';
      this._emit('victory',WORLD.portal,{roomIndex:s.roomIndex,kills:s.kills});this._effect('portal',WORLD.portal,120,1.5);
    }
  }

  _tryMissionInteraction() {
    const s=this.state,view=getMissionView(s);
    if(!view.canInteract)return false;
    const at=view.target;
    if(view.step==='echo'){
      s.mission.echoRecovered=true;
      const text=s.roomIndex===0
        ? '“Guardei esta passagem até a Fenda apagar meu nome. Leve meu juramento ao selo; ainda resta uma lembrança além dele.”'
        : '“Naev. Esse era meu nome. Enquanto alguém o guardar, a Fenda não terá levado tudo.”';
      this._emit('echo_recovered',at,{roomIndex:s.roomIndex,text});
    }else if(view.step==='seal'){
      s.mission.sealRestored=true;s.portalActive=true;
      const text=s.roomIndex===0
        ? 'A pedra reconhece o juramento. Além da Fenda, as correntes de uma memória se agitam.'
        : 'O nome de Naev retorna à pedra. O Selo guarda a lembrança; a Fenda se abre.';
      this._emit('seal_restored',at,{roomIndex:s.roomIndex,text});
      this._emit('portal_open',WORLD.portal,{roomIndex:s.roomIndex});
    }
    this._publishMission(at);
    return true;
  }

  _publishMission(at, text=null) {
    const view=getMissionView(this.state);
    this.state.message=view.objective;
    this._emit('mission_update',at ?? view.target ?? this.state.player,
      {text:text ?? view.objective,step:view.step,progress:view.progress,roomIndex:this.state.roomIndex});
  }

  _setAnim(name) {
    const p = this.state.player;
    if (p.anim !== name) { p.anim = name; p.animTime = 0; }
  }

  _cancelActions() {
    const p = this.state.player;
    p.attackTimer = 0; p.attackQueued = false; p.attackKind = '';
    p.dashTimer = 0; p.jumpBuffer = 0; p.blocking = false; p.blockWasHeld = false;
    p.parryTimer = 0;
    this._setAnim(p.hp <= 0 ? 'dead' : 'idle');
  }

  _updatePlayer(dt, input) {
    const p = this.state.player;
    p.animTime = (p.animTime + dt) % 1000;
    for (const key of ['invulnerable','comboWindow','coyote','jumpBuffer','hurtTimer','parryTimer']) p[key] = Math.max(0,p[key]-dt);
    for (const key of ['dash','special','lightning']) p.cooldowns[key] = Math.max(0,p.cooldowns[key]-dt);
    p.energy = Math.min(p.maxEnergy,p.energy + dt * (p.blocking ? 3 : 13));
    if (p.onGround) p.coyote = .11;
    if (p.shadow) {
      p.shadowEssence = Math.max(0,p.shadowEssence - 16 * dt);
      if (p.shadowEssence <= EPS) { p.shadow = false; this._emit('shadow_empty'); }
    }
    if (input.pointerActive) {
      if (Math.hypot(input.aimX-p.x,input.aimY-p.y)>4) p.facing = direction(input.aimX-p.x,input.aimY-p.y,p.facing);
    } else if (Math.hypot(input.moveX,input.moveY)>.08) {
      p.facing = direction(input.moveX,input.moveY,p.facing);
    }
    if(p.attackTimer>0 && p.attackKind==='sword' && !p.attackReleased)
      p.attackFacing=turnTowards(p.attackFacing,p.facing,STEERING.attackTurnRate*dt);
    if (input.healPressed && p.potions > 0 && p.hp < p.maxHp) {
      p.potions--; p.hp = Math.min(p.maxHp,p.hp+p.maxHp*.45);
      p.energy = Math.min(p.maxEnergy,p.energy+20);
      this._emit('heal'); this._effect('heal',p,65,.7,p.facing,'#9ff4bf');
    }
    if (input.shadowPressed) {
      if (p.shadow) { p.shadow = false; this._emit('shadow',p,{active:false}); }
      else if (p.shadowEssence >= 5) { p.shadow = true; this._emit('shadow',p,{active:true}); }
      else this._emit('denied',p,{message:'A Sombra precisa de essência. Derrote adversários.'});
    }
    if (input.jumpPressed) p.jumpBuffer = .14;
    if (input.dashPressed && p.cooldowns.dash<=0) {
      p.dashDirection = Math.hypot(input.moveX,input.moveY)>.05 ? direction(input.moveX,input.moveY) : {...p.facing};
      p.dashOrigin={...p.dashDirection};p.facing = {...p.dashDirection}; p.dashTimer = .14;
      p.cooldowns.dash = this._has('fleetfoot') ? .44 : .65;
      p.invulnerable = Math.max(p.invulnerable,.18);
      p.attackTimer = 0; p.attackQueued = false; p.attackKind = '';
      if (!p.onGround) p.vz = 0;
      this._emit('dash'); this._effect('dash',p,38,.23,p.dashDirection);
    }
    const blocking = input.blockHeld && p.dashTimer<=0 && p.attackTimer<=0 && p.energy>2;
    if (blocking && !p.blockWasHeld) p.parryTimer = .15;
    p.blockWasHeld = blocking; p.blocking = blocking;
    if (input.specialPressed && p.dashTimer<=0) this._startSpecial();
    if (input.lightningPressed && p.dashTimer<=0) this._startLightning();
    if ((input.attackPressed || input.attackHeld) && p.dashTimer<=0 && !p.blocking) {
      if (p.attackTimer<=0) this._startAttack();
      else if (input.attackPressed || p.attackTimer<.15) p.attackQueued = true;
    }
    if (p.jumpBuffer>0 && p.dashTimer<=0 && (p.onGround || p.coyote>0 || p.jumpsUsed<2)) {
      const first = p.onGround || p.coyote>0;
      if (!first && p.jumpsUsed===0) p.jumpsUsed=1;
      p.jumpsUsed = first ? 1 : p.jumpsUsed+1;
      p.vz = first ? 760 : 700; p.onGround = false; p.coyote = 0; p.jumpBuffer = 0;
      this._emit('jump',p,{double:!first}); this._effect('jump',p,34,.3,p.facing);
    }
    let dx,dy;
    if (p.dashTimer>0) {
      const activeDt = Math.min(dt,p.dashTimer);
      if(Math.hypot(input.moveX,input.moveY)>.05){
        const desired=turnTowards(p.dashOrigin,direction(input.moveX,input.moveY),STEERING.dashMaxAngle);
        p.dashDirection=turnTowards(p.dashDirection,desired,STEERING.dashTurnRate*activeDt);
      }
      if(!input.pointerActive)p.facing={...p.dashDirection};
      dx = p.dashDirection.x*1000*activeDt; dy = p.dashDirection.y*1000*activeDt;
      p.dashTimer = Math.max(0,p.dashTimer-dt);if(p.dashTimer<EPS)p.dashTimer=0;
    } else {
      const speed = 265 * (this._has('fleetfoot') ? 1.1 : 1) * (p.blocking ? .48 : p.attackTimer>0 ? .83 : 1);
      dx = input.moveX*speed*dt; dy = input.moveY*speed*dt;
    }
    this._moveBody(p,dx,dy);
    this._height(p,dt,true);
    if (this.state.status==='dead') return;
    if (p.attackTimer>0) {
      p.attackElapsed += dt;
      p.attackTimer = Math.max(0,p.attackTimer-dt);
      if (p.attackKind==='sword' && !p.attackReleased && p.attackElapsed >= [0,.09,.11,.15][p.combo]) this._releaseSword();
      if (p.attackTimer<=0 && p.attackQueued) { p.attackQueued=false; this._startAttack(); }
    }
    this._setAnim(p.hurtTimer>0 ? 'hurt' : p.dashTimer>0 ? 'dash' : p.attackTimer>0 ? (['special','lightning'].includes(p.attackKind)?'cast':'attack') : !p.onGround ? 'jump' : p.blocking ? 'guard' : Math.hypot(dx,dy)>.02 ? 'run' : 'idle');
  }

  _propContact(from,to,radius=0,props=this.state.props,ignoreId=0) {
    let nearest=null;
    for(const prop of props){
      if(prop.id===ignoreId || !solidProp(prop))continue;
      const t=segmentCylinderHit(from,to,prop,radius+prop.radius,prop.z-radius,prop.z+prop.height+radius);
      if(t!==null && (!nearest || t<nearest.t))nearest={t,prop};
    }
    return nearest;
  }

  _obstruction(from,to,radius=0,props=this.state.props,ignoreId=0) {
    const wall=terrainHit(from,to,radius),contact=this._propContact(from,to,radius,props,ignoreId);
    if(contact && (wall===null || contact.t<=wall+EPS))return contact;
    return wall===null?null:{t:wall,prop:null};
  }

  _damageProp(prop,amount,source,kind,owner='player') {
    if(prop.state!=='intact' || prop.type==='gate' || amount<=0 || (prop.type==='ward' && owner!=='player'))return 0;
    const actual=Math.min(prop.hp,amount);prop.hp=Math.max(0,prop.hp-amount);
    this._emit('prop_hit',prop,{propId:prop.id,propType:prop.type,damage:actual,kind,owner});
    if(prop.hp>0)return actual;
    if(prop.type==='hanging'){
      prop.state='falling';prop.timer=prop.fallDuration;
      this._emit('prop_fall',prop,{propId:prop.id,propType:prop.type,radius:prop.damageRadius,duration:prop.fallDuration,
        text:'A corrente cedeu! Saia do círculo de impacto.'});
      return actual;
    }
    prop.state='broken';prop.timer=0;
    this._emit('prop_break',prop,{propId:prop.id,propType:prop.type});
    if(prop.type==='ward'){
      if(brokenWards(this.state)===2){
        const gate=this.state.props.find(q=>q.type==='gate');
        if(gate && gate.state!=='open'){
          gate.state='open';gate.hp=0;
          this._emit('gate_open',gate,{propId:gate.id,text:'As duas âncoras se partiram. Uma voz chama além do portão.'});
        }
      }
      this._publishMission(prop);
    }
    return actual;
  }

  _updateProps(dt) {
    for(const prop of this.state.props){
      if(prop.state!=='falling')continue;
      prop.timer=Math.max(0,prop.timer-dt);
      if(prop.timer>EPS)continue;
      prop.timer=0;prop.state='broken';
      this._emit('prop_break',prop,{propId:prop.id,propType:prop.type,radius:prop.damageRadius,impact:true});
      this._effect('fall_impact',prop,prop.damageRadius,.55,{x:0,y:1},'#f1bd76');
      for(const enemy of this.state.enemies)if(!enemy.dead && dist(enemy,prop)<=prop.damageRadius && Math.abs(enemy.z-prop.z)<=95)
        this._damageEnemy(enemy,prop.damageEnemy,prop,'falling');
      const player=this.state.player;
      if(dist(player,prop)<=prop.damageRadius && Math.abs(player.z-prop.z)<=95)
        this._damagePlayer(prop.damagePlayer,prop,'falling');
      if(this.state.status!=='playing')return;
    }
  }

  _bodyFloor(actor) {
    let floor=floorAt(actor.x,actor.y);
    for(const prop of this.state.props){
      const top=prop.z+prop.height;
      if(solidProp(prop) && actor.z>=top-STEP_HEIGHT && dist(actor,prop)<actor.radius+prop.radius-EPS)
        floor=floor===null?top:Math.max(floor,top);
    }
    return floor;
  }

  _moveBody(actor, dx, dy) {
    const blocking=(x,y)=>this.state.props.find(prop=>solidProp(prop) && actor.z<prop.z+prop.height-2 &&
      actor.z+72>prop.z && Math.hypot(x-prop.x,y-prop.y)<actor.radius+prop.radius-EPS);
    const can = (x,y) => {
      if(x<WORLD.bounds.minX+actor.radius || x>WORLD.bounds.maxX-actor.radius || y<WORLD.bounds.minY || y>WORLD.bounds.maxY-actor.radius || blocking(x,y))return false;
      const floor=floorAt(x,y);
      if(floor!==null)return floor<=actor.z+STEP_HEIGHT;
      return actor.z>8 && ((x>=1287.5 && y>=600 && y<650) || solidHeightAt(x,y)<=actor.z+STEP_HEIGHT);
    };
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/7));
    for(let i=0;i<steps;i++){
      const mx=dx/steps,my=dy/steps;
      if(can(actor.x+mx,actor.y+my)){actor.x+=mx;actor.y+=my;}
      else {
        const obstacle=blocking(actor.x+mx,actor.y+my);
        let slid=false;
        if(obstacle){
          const normal=direction(actor.x-obstacle.x,actor.y-obstacle.y),dot=mx*normal.x+my*normal.y;
          const sx=mx-normal.x*Math.min(0,dot),sy=my-normal.y*Math.min(0,dot);
          if(Math.hypot(sx,sy)>EPS && can(actor.x+sx,actor.y+sy)){actor.x+=sx;actor.y+=sy;slid=true;}
        }
        if(!slid){if(can(actor.x+mx,actor.y))actor.x+=mx;if(can(actor.x,actor.y+my))actor.y+=my;}
      }
      const floor=this._bodyFloor(actor);
      if(actor.onGround && floor!==null && Math.abs(actor.z-floor)<=STEP_HEIGHT)actor.z=floor;
    }
  }

  _height(actor,dt,isPlayer=false) {
    const floor=this._bodyFloor(actor), wasGround=actor.onGround;
    if (floor!==null && actor.vz<=0 && Math.abs(actor.z-floor)<=STEP_HEIGHT && actor.onGround) {
      actor.z=floor;actor.vz=0;actor.onGround=true;
    } else {
      actor.onGround=false;
      if (!(isPlayer && actor.dashTimer>0)) actor.vz=Math.max(-1700,actor.vz-GRAVITY*dt);
      actor.z+=actor.vz*dt;
      if (floor!==null && actor.z<=floor && actor.vz<=0) { actor.z=floor;actor.vz=0;actor.onGround=true; }
      else if (actor.z<0 && floor===null) {
        if (isPlayer) {
          Object.assign(actor,actor.lastSafe);actor.vz=0;actor.onGround=true;
          this._damagePlayer(8,{x:actor.x,y:actor.y,z:actor.z},'fall');
        } else {actor.x=1150;actor.y=775;actor.z=0;actor.vz=0;actor.onGround=true;}
      }
    }
    if (isPlayer && actor.onGround) {
      actor.jumpsUsed=0;actor.coyote=.11;
      actor.lastSafe={x:actor.x,y:actor.y,z:actor.z};
      if (!wasGround) {this._emit('land',actor);this._effect('land',actor,32,.22);}
    }
  }

  _startAttack() {
    const p=this.state.player;
    p.combo=p.comboWindow>0?p.combo%3+1:1;
    p.comboWindow=1.05;
    p.attackDuration=[0,.32,.36,.45][p.combo];p.attackTimer=p.attackDuration;p.attackElapsed=0;
    p.attackReleased=false;p.attackQueued=false;p.attackKind='sword';p.attackFacing={...p.facing};
    p.blocking=false;this._setAnim('attack');
    this._emit('attack',p,{combo:p.combo,facing:p.attackFacing});
  }

  _releaseSword() {
    const p=this.state.player,hitIds=[],range=[0,116,126,145][p.combo];
    p.attackReleased=true;
    const dotLimit=[0,.40,.25,-.05][p.combo];
    const damage=[0,21,25,33][p.combo]*(this._has('keen_edge')?1.3:1)*(p.shadow?1.25:1);
    // The visibility of this impact is fixed before any destructible breaks.
    const blockers=this.state.props.filter(solidProp).map(q=>({...q}));
    const from={x:p.x,y:p.y,z:p.z+42};
    const eligible=target=>{
      const targetHeight=target.height===undefined?target.z:clamp(p.z,target.z,target.z+target.height);
      if(dist(p,target)>range+target.radius || Math.abs(p.z-targetHeight)>64)return false;
      const toward=direction(target.x-p.x,target.y-p.y,p.attackFacing);
      return toward.x*p.attackFacing.x+toward.y*p.attackFacing.y>=dotLimit &&
        this._obstruction(from,{x:target.x,y:target.y,z:targetHeight+38},4,blockers,target.id)===null;
    };
    for(const prop of this.state.props){
      if(prop.state!=='intact' || !eligible(prop))continue;
      this._damageProp(prop,damage,p,'sword');hitIds.push(prop.id);
    }
    for(const e of this.state.enemies){
      if(e.dead || !eligible(e))continue;
      this._damageEnemy(e,damage,p,'sword');hitIds.push(e.id);
    }
    this._effect('slash',p,range,.25,p.attackFacing);
    const barrierIds=blockers.filter(q=>hitIds.includes(q.id)).map(q=>q.id);
    this._wave([0,14,17,24][p.combo],[0,25,30,40][p.combo],p.attackFacing,false,hitIds,barrierIds);
    if(hitIds.length)this._emit('sword_hit',p,{count:hitIds.length,combo:p.combo});
  }

  _startSpecial() {
    const p=this.state.player,cost=this._has('keen_edge')?25:35;
    if (p.cooldowns.special>0 || p.energy<cost) {this._emit('denied',p,{message:'O especial precisa de energia e recarga.'});return;}
    p.energy-=cost;p.cooldowns.special=3.2;p.blocking=false;
    p.attackTimer=.4;p.attackDuration=.4;p.attackElapsed=0;p.attackReleased=true;p.attackQueued=false;p.attackKind='special';
    p.attackFacing={...p.facing};this._wave(54,76,p.facing,true,[]);
    this._emit('special',p,{facing:p.facing});this._setAnim('cast');
  }

  _wave(damage,radius,facing,special,hitIds,barrierIds=[]) {
    const p=this.state.player,scale=this._has('cyan_surge')?1.25:1;
    const projectile={id:this._nextId++,type:'wave',x:p.x+facing.x*20,y:p.y+facing.y*20,z:p.z+40,
      vx:facing.x*(special?750:720),vy:facing.y*(special?750:720),vz:0,ttl:special?1.35:.88,
      damage:damage*scale*(p.shadow?1.25:1),radius:radius*scale,heightRadius:special?48:25,
      owner:'player',hitIds:[...hitIds],barrierIds:[...barrierIds],special,combo:p.combo,sourceId:0};
    this.state.projectiles.push(projectile);
    this._emit('wave',p,{special,radius:projectile.radius,facing});
  }

  _startLightning() {
    const p=this.state.player;
    if(p.cooldowns.lightning>0 || p.energy<LIGHTNING.cost){this._emit('denied',p,{message:'O raio precisa de energia e recarga.'});return;}
    p.energy-=LIGHTNING.cost;p.cooldowns.lightning=LIGHTNING.cooldown;p.blocking=false;
    p.attackTimer=.28;p.attackDuration=.28;p.attackElapsed=0;p.attackReleased=true;p.attackQueued=false;p.attackKind='lightning';
    p.attackFacing={...p.facing};
    const facing=p.attackFacing;
    this.state.projectiles.push({id:this._nextId++,type:'lightning',owner:'player',
      x:p.x+facing.x*20,y:p.y+facing.y*20,z:p.z+42,
      vx:facing.x*LIGHTNING.speed,vy:facing.y*LIGHTNING.speed,vz:0,ttl:LIGHTNING.lifetime,
      damage:LIGHTNING.damage*(p.shadow?1.25:1),radius:LIGHTNING.radius,heightRadius:LIGHTNING.heightRadius,
      hitIds:[],barrierIds:[],special:false,combo:0,sourceId:0,chainRemaining:LIGHTNING.chainCount,chainRange:LIGHTNING.chainRange});
    this._emit('lightning',p,{facing,damage:LIGHTNING.damage,radius:LIGHTNING.radius});this._setAnim('cast');
  }

  _chainLightning(projectile,first) {
    if(projectile.chainRemaining<=0)return;
    projectile.chainRemaining--;
    const from={x:first.x,y:first.y,z:first.z+42};
    const candidates=this.state.enemies.filter(e=>!e.dead && !projectile.hitIds.includes(e.id) &&
      dist(first,e)<=projectile.chainRange && Math.abs(first.z-e.z)<=76 &&
      this._obstruction(from,{x:e.x,y:e.y,z:e.z+42},2)===null)
      .sort((a,b)=>dist(first,a)-dist(first,b)||a.id-b.id);
    const target=candidates[0];if(!target)return;
    const to={x:target.x,y:target.y,z:target.z+42};
    projectile.hitIds.push(target.id);
    this._damageEnemy(target,projectile.damage*LIGHTNING.chainMultiplier,from,'lightning');
    this._effect('lightning_chain',from,0,.18,direction(to.x-from.x,to.y-from.y),'#b5eaff',{to});
    this._emit('lightning_chain',from,{from,to,enemyId:target.id,damage:projectile.damage*LIGHTNING.chainMultiplier});
  }

  _waypoint(actor,target) {
    const targetFloor=floorAt(target.x,target.y) ?? 0;
    if(targetFloor>=125 && actor.z<120){
      const currentFloor=floorAt(actor.x,actor.y) ?? 0;
      if(currentFloor>0 || dist(actor,{x:1150,y:737.5})<45)return {x:1325,y:581.25,z:137.5};
      return {x:1150,y:743.75,z:0};
    }
    return target;
  }

  _avoidProps(actor,target) {
    const from={x:actor.x,y:actor.y,z:actor.z+36},to={x:target.x,y:target.y,z:(target.z ?? actor.z)+36};
    const obstruction=this._propContact(from,to,actor.radius+5);
    if(!obstruction)return target;
    const prop=obstruction.prop,clearance=prop.radius+actor.radius+18;
    const direct=direction(target.x-actor.x,target.y-actor.y),side=actor.flankSign || 1;
    const candidates=[];
    for(let i=0;i<16;i++){
      const angle=Math.atan2(direct.y,direct.x)+side*(i+1)*TAU/16;
      const point={x:prop.x+Math.cos(angle)*clearance,y:prop.y+Math.sin(angle)*clearance,z:actor.z};
      const floor=floorAt(point.x,point.y);
      if(floor===null || floor>actor.z+STEP_HEIGHT || floor<actor.z-20)continue;
      point.z=floor;
      const mid={x:point.x,y:point.y,z:point.z+36};
      if(this._propContact(from,mid,actor.radius+3))continue;
      const onward=this._propContact(mid,to,actor.radius+3);
      candidates.push({point,cost:dist(actor,point)+dist(point,target)+(onward?clearance*4:0)+i*.001});
    }
    candidates.sort((a,b)=>a.cost-b.cost);
    return candidates[0]?.point ?? target;
  }

  _steer(actor,target,speed,dt,flank=0) {
    const waypoint=this._avoidProps(actor,this._waypoint(actor,target));
    // Flanking a narrow navigation waypoint makes sentinels orbit the stair
    // entrance. The gallery is also narrower than a flanking orbit; keep
    // that behavior on the spacious main floor instead of walking off it.
    const elevatedTarget=(floorAt(target.x,target.y) ?? 0)>=118.75;
    if(waypoint!==target || elevatedTarget || actor.z>15)flank=0;
    target=waypoint;
    let dx=target.x-actor.x,dy=target.y-actor.y;
    if (flank) {const toward=direction(dx,dy);dx+=-toward.y*flank;dy+=toward.x*flank;}
    let steer=direction(dx,dy,{x:0,y:0});
    for (const other of this.state.enemies) {
      if (other===actor || other.dead) continue;
      const d=dist(actor,other),gap=actor.radius+other.radius+12;
      if (d<gap && d>EPS && Math.abs(actor.z-other.z)<45) {
        steer.x+=(actor.x-other.x)/d*(gap-d)/gap*1.3;
        steer.y+=(actor.y-other.y)/d*(gap-d)/gap*1.3;
      }
    }
    steer=direction(steer.x,steer.y,{x:0,y:0});
    if (dist(actor,target)>4) {
      let mx=steer.x*speed*dt,my=steer.y*speed*dt;
      if(elevatedTarget && actor.z>=118.75){
        const safe=(x,y)=>{const floor=floorAt(x,y);return floor!==null && floor>=actor.z-20;};
        if(!safe(actor.x+mx,actor.y+my)){
          if(safe(actor.x+mx,actor.y))my=0;
          else if(safe(actor.x,actor.y+my))mx=0;
          else {mx=0;my=0;}
        }
      }
      this._moveBody(actor,mx,my);
    }
  }

  _enemyState(e,state,timer=0) {if(e.state!==state)e.animTime=0;e.state=state;e.timer=timer;}

  _windup(e,kind) {
    const p=this.state.player,cfg=STATS[e.type];
    e.attackKind=kind;e.attackTarget={x:p.x,y:p.y,z:p.z};
    e.attackDirection=direction(p.x-e.x,p.y-e.y,e.facing);e.facing={...e.attackDirection};e.attackReleased=false;
    const duration=cfg.windup*(e.type==='warden'&&e.phase===2?.82:1);
    this._enemyState(e,'windup',duration);
    this._emit('telegraph',e,{enemyId:e.id,enemyType:e.type,kind,duration,target:e.attackTarget,facing:e.attackDirection,radius:cfg.range});
    this._effect('telegraph',e,Math.min(cfg.range,160),duration,e.attackDirection,'#ffb57b');
  }

  _updateEnemy(e,dt) {
    e.animTime=(e.animTime+dt)%1000;e.hurtTimer=Math.max(0,e.hurtTimer-dt);
    if(e.dead){e.timer=Math.max(0,e.timer-dt);return;}
    const cfg=STATS[e.type],p=this.state.player;
    if(e.type==='warden' && e.hp<=e.maxHp*.5 && e.phase===1){
      e.phase=2;this._emit('telegraph',e,{enemyId:e.id,kind:'phase',duration:.8});
      this._effect('phase',e,125,.8,e.facing,'#bba2ff');
    }
    this._height(e,dt);
    if(e.state==='windup'){
      e.timer=Math.max(0,e.timer-dt);
      if(e.timer<=0){this._enemyState(e,'attack',.14);this._releaseEnemyAttack(e);}
      return;
    }
    if(e.state==='attack' || e.state==='recover' || e.state==='stunned'){
      e.timer=Math.max(0,e.timer-dt);
      if(e.timer<=0){
        if(e.state==='attack')this._enemyState(e,'recover',cfg.recover*(e.phase===2?.75:1));
        else this._enemyState(e,'approach');
      }
      return;
    }
    e.shield=Math.min(e.maxShield,e.shield+8*dt);
    const distance=dist(e,p),sameHeight=Math.abs(e.z-p.z)<65;
    e.facing=direction(p.x-e.x,p.y-e.y,e.facing);
    if(e.type==='archer'){
      if(distance<165 && sameHeight){
        this._enemyState(e,'approach');
        this._steer(e,{x:e.x-e.facing.x*130,y:e.y-e.facing.y*130,z:e.z},cfg.speed,dt);return;
      }
      const clear=this._obstruction({x:e.x,y:e.y,z:e.z+45},{x:p.x,y:p.y,z:p.z+38},4)===null;
      if(distance<cfg.range && clear){this._windup(e,'bolt');return;}
      this._steer(e,p,cfg.speed,dt,e.flankSign*50);return;
    }
    if(e.type==='warden' && distance>cfg.range+10){
      const clear=this._obstruction({x:e.x,y:e.y,z:e.z+48},{x:p.x,y:p.y,z:p.z+38},4)===null;
      if(distance<650 && clear){this._windup(e,e.phase===2?'radial':'fan');return;}
    }
    if(distance<cfg.range && sameHeight){this._windup(e,'melee');return;}
    this._enemyState(e,e.type==='brute' && e.shield>0?'guard':e.type==='sentinel'&&distance>110?'flank':'approach');
    this._steer(e,p,cfg.speed*(e.type==='warden'&&e.phase===2?1.15:1),dt,e.type==='sentinel'&&distance>100?e.flankSign*80:0);
  }

  _releaseEnemyAttack(e) {
    if(e.attackReleased || e.dead)return;
    e.attackReleased=true;
    const cfg=STATS[e.type],p=this.state.player;
    if(e.attackKind==='melee'){
      const toward=direction(p.x-e.x,p.y-e.y,e.attackDirection),cone=e.type==='warden'?-.1:.35;
      this._effect('enemy_slash',e,cfg.range,.26,e.attackDirection,'#ffb57b');
      if(dist(e,p)<=cfg.range+p.radius && Math.abs(e.z-p.z)<65 && toward.x*e.attackDirection.x+toward.y*e.attackDirection.y>cone){
        const block=this._obstruction({x:e.x,y:e.y,z:e.z+40},{x:p.x,y:p.y,z:p.z+40},3);
        if(!block)this._damagePlayer(cfg.damage,e,'melee');
        else if(block.prop)this._damageProp(block.prop,cfg.damage,e,'enemy_melee','enemy');
      }
    }else{
      const angles=e.attackKind==='radial'?[-.48,-.24,0,.24,.48]:e.attackKind==='fan'?[-.19,0,.19]:[0];
      for(const angle of angles)this._bolt(e,angle);
    }
  }

  _bolt(e,angle=0) {
    const target=e.attackTarget,base=direction(target.x-e.x,target.y-e.y,e.attackDirection),c=Math.cos(angle),s=Math.sin(angle);
    const facing={x:base.x*c-base.y*s,y:base.x*s+base.y*c};
    const speed=e.type==='warden'?350:410,distance=Math.max(90,dist(e,target));
    const projectile={id:this._nextId++,type:'bolt',x:e.x+facing.x*30,y:e.y+facing.y*30,z:e.z+44,
      vx:facing.x*speed,vy:facing.y*speed,vz:clamp(((target.z+35)-(e.z+44))*speed/distance,-450,450),
      ttl:2.6,damage:STATS[e.type].damage,radius:e.type==='warden'?14:9,heightRadius:12,
      owner:'enemy',hitIds:[],barrierIds:[],special:false,combo:0,sourceId:e.id};
    this.state.projectiles.push(projectile);this._emit('bolt',e,{enemyId:e.id,facing});
  }

  _updateProjectiles(dt) {
    const s=this.state;
    for(const a of s.projectiles){
      const from={x:a.x,y:a.y,z:a.z},to={x:a.x+a.vx*dt,y:a.y+a.vy*dt,z:a.z+a.vz*dt};
      const wall=terrainHit(from,to,a.heightRadius),contacts=[];
      if(wall!==null)contacts.push({t:wall,kind:'wall',priority:0});
      for(const prop of s.props){
        const historical=(a.barrierIds ?? []).includes(prop.id);
        if(prop.state!=='intact' && !historical)continue;
        const blocking=historical || solidProp(prop);
        if(a.hitIds.includes(prop.id) && !blocking)continue;
        const t=segmentCylinderHit(from,to,prop,a.radius+prop.radius,prop.z-a.heightRadius,prop.z+prop.height+a.heightRadius);
        if(t!==null)contacts.push({t,kind:'prop',target:prop,blocking,priority:1});
      }
      if(a.owner==='player'){
        for(const e of s.enemies){
          if(e.dead || a.hitIds.includes(e.id))continue;
          const t=segmentCylinderHit(from,to,e,a.radius+e.radius,e.z-a.heightRadius,e.z+76+a.heightRadius);
          if(t!==null)contacts.push({t,kind:'enemy',target:e,priority:2});
        }
      }else if(!a.hitIds.includes('player')){
        const p=s.player,t=segmentCylinderHit(from,to,p,a.radius+p.radius,p.z-a.heightRadius,p.z+72+a.heightRadius);
        if(t!==null)contacts.push({t,kind:'player',target:p,priority:2});
      }
      contacts.sort((a,b)=>a.t-b.t || a.priority-b.priority);
      let stopped=false;
      for(const contact of contacts){
        const impact={x:from.x+(to.x-from.x)*contact.t,y:from.y+(to.y-from.y)*contact.t,z:from.z+(to.z-from.z)*contact.t};
        if(contact.kind==='wall')stopped=true;
        else if(contact.kind==='prop'){
          if(!a.hitIds.includes(contact.target.id)){
            a.hitIds.push(contact.target.id);
            this._damageProp(contact.target,a.damage,impact,a.type,a.owner);
          }
          stopped=contact.blocking || a.type!=='wave';
        }else if(contact.kind==='enemy'){
          a.hitIds.push(contact.target.id);
          this._damageEnemy(contact.target,a.damage,{x:impact.x-a.vx*.02,y:impact.y-a.vy*.02,z:impact.z},a.type);
          if(a.type==='lightning'){this._chainLightning(a,contact.target);stopped=true;}
        }else{
          a.hitIds.push('player');
          this._damagePlayer(a.damage,{x:impact.x-a.vx*.1,y:impact.y-a.vy*.1,z:impact.z},'bolt');stopped=true;
        }
        if(stopped){a.x=impact.x;a.y=impact.y;a.z=impact.z;a.ttl=0;break;}
      }
      if(!stopped){a.x=to.x;a.y=to.y;a.z=to.z;a.ttl-=dt;}
      if(a.z< -30 || a.z>950)a.ttl=0;
      if(s.status!=='playing')break;
    }
    s.projectiles=s.projectiles.filter(a=>a.ttl>0).slice(-180);
  }

  _damageEnemy(e,amount,source,kind) {
    if(e.dead || amount<=0)return 0;
    if(e.type==='brute' && kind!=='falling' && e.shield>0 && !['attack','stunned'].includes(e.state)){
      const toSource=direction(source.x-e.x,source.y-e.y,e.facing);
      if(toSource.x*e.facing.x+toSource.y*e.facing.y>.25){
        e.shield=Math.max(0,e.shield-amount*.9);amount*=.28;
        this._emit('block',e,{enemyId:e.id});this._effect('guard',e,40,.25,e.facing,'#edcb85');
        if(e.shield<=0){this._enemyState(e,'stunned',.85);this._emit('guard_break',e,{enemyId:e.id});}
      }
    }
    const actual=Math.min(e.hp,amount);e.hp=Math.max(0,e.hp-amount);e.hurtTimer=.13;
    this._emit('enemy_hurt',e,{enemyId:e.id,damage:actual,kind});this._effect('hit',e,24,.22,e.facing);
    if(this._has('lifesteal'))this.state.player.hp=Math.min(this.state.player.maxHp,this.state.player.hp+actual*.08);
    if(e.hp<=0){
      e.dead=true;this._enemyState(e,'dead',.7);
      this.state.kills++;this.state.roomKills++;this.state.waveKills++;
      const p=this.state.player;
      p.shadowEssence=Math.min(p.maxShadowEssence,p.shadowEssence+9);p.energy=Math.min(p.maxEnergy,p.energy+6);
      this._emit('enemy_death',e,{enemyId:e.id,enemyType:e.type});this._effect('death',e,52,.55,e.facing);
    }
    return actual;
  }

  _damagePlayer(amount,source,kind='normal') {
    const p=this.state.player;
    if(p.hp<=0 || p.invulnerable>0)return 0;
    const toward=direction(source.x-p.x,source.y-p.y,p.facing);
    const frontal=toward.x*p.facing.x+toward.y*p.facing.y>.20;
    if(!['fall','falling'].includes(kind) && p.blocking && frontal){
      if(p.parryTimer>0){
        p.energy=Math.min(p.maxEnergy,p.energy+8);p.invulnerable=.12;
        const enemy=this.state.enemies.find(e=>e.id===source.id);
        if(enemy && !enemy.dead)this._enemyState(enemy,'stunned',.7);
        this._emit('parry');this._effect('parry',p,80,.35,p.facing);return 0;
      }
      const cost=amount*.9;
      if(p.energy>=cost){p.energy-=cost;amount*=.18;this._emit('block');this._effect('guard',p,45,.25,p.facing);}
      else {p.energy=0;p.blocking=false;this._emit('guard_break');}
    }
    amount*=p.shadow?.82:1;
    const actual=Math.min(p.hp,amount);p.hp=Math.max(0,p.hp-amount);
    p.invulnerable=.42;p.hurtTimer=.16;
    this._emit('hurt',p,{damage:actual,kind});this._effect('hurt',p,34,.3,p.facing,'#ff8e9e');
    if(p.hp<=0){
      this.state.status='dead';p.shadow=false;this._cancelActions();
      this.state.waveCleared=this.state.wave>0 && this.state.waveKills===this.state.waveEnemyTotal;
      this.state.portalActive=this.state.wave===3 && this.state.waveCleared && this.state.mission.sealRestored;
      this.state.message='A Fenda espera por sua próxima tentativa.';this._emit('death');
    }
    return actual;
  }

  _checkWave() {
    const s=this.state;
    if(s.waveCleared || s.wave===0 || s.enemies.some(e=>!e.dead))return;
    s.waveCleared=true;
    if(s.wave===3){
      const mission = getMissionView(s);
      s.message=mission.objective;
      this._emit('mission_update',mission.target ?? WORLD.portal,{text:mission.objective,step:mission.step,progress:mission.progress});
      return;
    }
    const remaining=Object.keys(BLESSINGS).filter(id=>!s.blessings.includes(id));
    for(let i=remaining.length-1;i>0;i--){const j=Math.floor(this._random()*(i+1));[remaining[i],remaining[j]]=[remaining[j],remaining[i]];}
    s.blessingChoices=remaining.slice(0,3).map(id=>({...BLESSINGS[id]}));
    this._cancelActions();s.player.shadow=false;
    s.status='blessing';s.message='Escolha uma bênção para enfrentar a próxima onda.';
    this._emit('blessing',s.player,{choices:s.blessingChoices});
    if(s.wave===1 && s.roomIndex===0)this._publishMission(MISSION.targets.echo,'O Eco do Vigia despertou junto à parede oeste.');
  }
}
