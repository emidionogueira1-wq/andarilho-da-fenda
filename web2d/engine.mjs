import { CLASSES, PALETTES, AMULETS, UPGRADES, BIOMES, BOSSES, ROOMS, MISSION, CAMPAIGN, JOURNAL, ENEMY_ROLES, getClassDefinition } from './campaign.mjs';
export { ROOMS, MISSION, CAMPAIGN, CLASSES, PALETTES, AMULETS, UPGRADES, BIOMES, BOSSES, JOURNAL, ENEMY_ROLES };
import { BLESSINGS, LEGACY_BLESSINGS, getBlessingContext, selectBlessingChoices } from './blessings.mjs';
export { BLESSINGS } from './blessings.mjs';

/**
 * Andarilho da Fenda — deterministic, serializable campaign simulation.
 * Content lives in campaign.mjs; this module owns every collision, objective,
 * reward, status and transition. Presentation effects never apply damage.
 * Eleven main rooms / four biomes / 167 foes; optional Architect adds 3 foes.
 * Six classes, 24 unique boons / ten earned seal choices, seven enemy roles,
 * four boss patterns and a real final ending.
 * WORLD retains the 2000x1250 illustrated footprint; feet are (x,y,z).
 * tick() advances only while playing in steps <=1/120 s. No DOM, storage,
 * network, audio, wall clock, asynchronous timers or renderer dependencies.
 * Snapshot v5 validates full run/action/object/hazard state and reward ledgers.
 * Original v1/v2/v3/v4 validation runs before migration; an old completed pilot resumes paused at
 * its preserved open portal. Only the new final ending sets campaignComplete.
 */

const freezeDeep = value => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
};

export const WORLD = freezeDeep({
  width: 2000, height: 1250, scale: 1.25, roomCount: CAMPAIGN.mainRoomCount, totalEnemies: CAMPAIGN.totalEnemies,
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

export const LIGHTNING = freezeDeep({ cost: 24, cooldown: 1.6, damage: 34,
  radius: 12, heightRadius: 16, speed: 1100, lifetime: .85,
  chainCount: 1, chainRange: 140, chainMultiplier: .65 });
export const STEERING = freezeDeep({ attackTurnRate: 18, dashTurnRate: 5, dashMaxAngle: Math.PI / 4 });


const STATUS = new Set(['ready', 'playing', 'paused', 'blessing', 'won', 'dead']);
const TYPES = new Set(['sentinel', 'archer', 'brute', 'warden']);
const ENEMY_STATES = new Set(['approach', 'flank', 'guard', 'windup', 'attack', 'recover', 'stunned', 'dead']);
const PLAYER_ANIMS = new Set(['idle', 'run', 'jump', 'attack', 'cast', 'dash', 'guard', 'hurt', 'dead']);
const SNAPSHOT_VERSION = 5;
export const WAVE_BREATHER = .9;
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

const allWavesCleared = state => state.wave === getRoomDefinition(state).enemyCounts.length && state.waveCleared;
const brokenWards = state => (state.props ?? []).filter(p => p.type === 'ward' && p.state === 'broken').length;
const echoAvailable = state => {
  const kind=getRoomDefinition(state).mission.kind;
  if(kind==='wards'||kind==='rescue')return (state.props??[]).filter(p=>p.type==='ward').every(p=>p.state==='broken');
  if(['key','final','artifact'].includes(kind))return allWavesCleared(state);
  if(kind==='valves')return (state.mission?.activated??[]).length===2;
  if(kind==='runes')return state.mission?.runeIndex===3;
  return state.wave>=2 || (state.wave===1 && state.waveCleared);
};
const solidProp = prop => prop.state === 'intact' && ['cover','ward','gate'].includes(prop.type);
const turnTowards = (from, to, limit) => {
  const delta = Math.atan2(from.x * to.y - from.y * to.x, from.x * to.x + from.y * to.y);
  const angle = clamp(delta, -limit, limit), c = Math.cos(angle), s = Math.sin(angle);
  return direction(from.x * c - from.y * s, from.x * s + from.y * c, from);
};

export function getRoomDefinition(state = {}) { return ROOMS[state.roomIndex] ?? ROOMS[0]; }

/** Pure, detached interaction data for markers and controller hints. */
export function getMissionTargets(state) {
  const s=state??{},room=getRoomDefinition(s),m=room.mission,flags=s.mission??{};
  const out=[];
  const add=(target,type,active,complete=false)=>{if(target)out.push({...target,type,active:Boolean(active),complete:Boolean(complete),
    interactable:Boolean(active && !complete && type!=='portal' && type!=='ward')});};
  const activated=flags.activated??[];
  if(m.kind==='valves')for(const key of ['valve_west','valve_east'])add(m.targets[key],'valve',true,activated.includes(key));
  else if(m.kind==='runes')for(const [i,key] of ['rune_moon','rune_tide','rune_name'].entries()){
    add(m.targets[key],'rune',true,i<(flags.runeIndex??0));out[out.length-1].order=i+1;
  }else if(m.kind==='rescue')add(m.targets.rescue,'rescue',echoAvailable(s),flags.echoRecovered);
  else if(m.kind==='key')add(m.targets.key,'key',echoAvailable(s),flags.echoRecovered);
  else add(m.targets.echo,m.kind==='artifact'?'artifact':'echo',echoAvailable(s),flags.echoRecovered);
  for(const prop of s.props??[])if(prop.type==='ward' && ['wards','rescue'].includes(m.kind))
    add({id:prop.key,name:m.kind==='rescue'?'Prisão de memória':prop.key==='ward_west'?'Âncora do Poente':'Âncora do Silêncio',x:prop.x,y:prop.y,z:prop.z,action:'Quebrar'},'ward',prop.state!=='broken',prop.state==='broken');
  if(m.kind!=='artifact')add(m.targets.seal,'seal',flags.echoRecovered&&allWavesCleared(s),flags.sealRestored);
  add(m.targets.portal,'portal',s.portalActive,s.status==='won');
  if((s.roomIndex===0||s.roomIndex===1) && !s.architectVisited)
    add(CAMPAIGN.sidePortal,'side_portal',Boolean(s.portalActive));
  return out;
}

export function getMissionView(state) {
  const s=state??{},p=s.player,room=getRoomDefinition(s),m=room.mission,flags=s.mission??{};
  const targets=getMissionTargets(s),echo=flags.echoRecovered===true,seal=flags.sealRestored===true;
  const activated=flags.activated??[],wards=brokenWards(s),wardTotal=(s.props??[]).filter(q=>q.type==='ward').length;
  const nearest=list=>list.sort((a,b)=>(p?dist(p,a)-dist(p,b):0))[0]??null;
  let step='combat',target=null,objective='Vença as ondas para abrir o caminho.',optional=null;
  if(s.status==='won'){step='complete';objective=s.ending?.title??'Os nomes voltaram. A campanha foi concluída.';}
  else if(seal){step='portal';target={...m.targets.portal};objective=room.optional?'Retorne pela Fenda à sala que deixou.':room.final?'Atravesse a Fenda e devolva os nomes ao mundo.':`Atravesse a Fenda para alcançar ${ROOMS[room.index+1]?.name??'a próxima passagem'}.`;}
  else if(['wards','rescue'].includes(m.kind) && wards<wardTotal){
    step='wards';target=nearest(targets.filter(t=>t.type==='ward'&&!t.complete));
    objective=m.kind==='rescue'?'Rompa a prisão da memória com seus ataques.':'Quebre as duas âncoras que aprisionam a memória da Galeria.';
    optional='A espada, os disparos e os poderes podem romper a prisão durante o combate.';
  }else if(m.kind==='valves'&&!echo){step='valves';target=nearest(targets.filter(t=>t.type==='valve'&&!t.complete));objective='Ative os dois mecanismos para interromper a corrente.';}
  else if(m.kind==='runes'&&!echo){step='runes';target=targets.find(t=>t.id===['rune_moon','rune_tide','rune_name'][flags.runeIndex??0])??null;objective='Lembre as runas na ordem: Lua, Maré, Nome.';optional='Uma ordem incorreta reinicia a sequência; nenhuma vida é perdida.';}
  else if(!echo&&echoAvailable(s)){
    const type=m.kind==='key'?'key':m.kind==='rescue'?'rescue':m.kind==='artifact'?'artifact':'echo';
    target=targets.find(t=>t.type===type)??null;step=type;
    objective=type==='key'?'Recolha a Chave Solar para abrir o portão.':type==='rescue'?'Escute a memória que você libertou.':type==='artifact'?'Recolha a última obra do Arquiteto.':room.index===0?'Recupere o Eco do Vigia junto à parede oeste.':'Escute a memória que espera por seu nome.';
    optional=room.index===0?'Uma lembrança espera entre as ruínas do oeste.':null;
  }else if(echo&&allWavesCleared(s)){step='seal';target={...m.targets.seal};objective='Leve a memória ao Selo da Galeria e restaure a passagem.';}
  else if(echo){objective='Vença as ondas restantes para despertar o Selo da Galeria.';optional='A memória está com você.';}
  else if(room.index===0)objective='Vença a primeira onda para revelar o Eco do Vigia.';
  const side=targets.find(t=>t.type==='side_portal'&&t.active);
  if(s.status==='playing'&&p&&side&&dist(p,side)<=70&&Math.abs(p.z-side.z)<=35){
    step='side_portal';target={...side};objective='Entre na Oficina do Arquiteto, se aceitar o desafio opcional.';
    optional='A Fenda roxa devolve você a esta sala depois de conquistar o artefato.';
  }
  const canInteract=Boolean(s.status==='playing'&&p?.hp>0&&target&&['echo','seal','valves','runes','rescue','key','artifact','side_portal'].includes(step)&&dist(p,target)<=70&&Math.abs(p.z-target.z)<=35);
  const extras=[];
  if(['wards','rescue'].includes(m.kind))extras.push({id:'wards',text:m.kind==='rescue'?'Romper a prisão':'Romper as âncoras',current:wards,total:wardTotal,complete:wards===wardTotal});
  if(m.kind==='valves')extras.push({id:'valves',text:'Ativar os mecanismos',current:activated.length,total:2,complete:activated.length===2});
  if(m.kind==='runes')extras.push({id:'runes',text:'Lua, Maré, Nome',current:flags.runeIndex??0,total:3,complete:flags.runeIndex===3});
  extras.push({id:'waves',text:'Vencer as ondas',current:Math.max(0,(s.wave||0)-(s.waveCleared?0:1)),total:room.enemyCounts.length,complete:allWavesCleared(s)});
  const extraTotal=['wards','rescue'].includes(m.kind)?wardTotal:m.kind==='valves'?2:m.kind==='runes'?3:0;
  const extraDone=['wards','rescue'].includes(m.kind)?wards:m.kind==='valves'?activated.length:m.kind==='runes'?(flags.runeIndex??0):0;
  const secondary=extras.length>1?`${m.kind==='wards'?'Âncoras':extras[0].text} ${extras[0].current}/${extras[0].total}`:null;
  return {title:m.title,roomTitle:room.name,biomeTitle:BIOMES[room.biomeIndex].name,objective,
    progress:`${Number(echo)+Number(seal)+extraDone}/${2+extraTotal}`,step,target,canInteract,optional,secondary,extraObjectives:extras};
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

const createProps = (roomIndex, allocate) => ROOMS[roomIndex].props.map(def =>
  ({...def,id:allocate(),hp:def.maxHp,state:'intact',timer:0}));

const normalizedOptions = (options={}) => {
  const upgrades=Object.fromEntries(UPGRADES.map(u=>[u.id,Number.isInteger(options.upgrades?.[u.id])?clamp(options.upgrades[u.id],0,u.maxLevel):0]));
  return {classId:getClassDefinition(options.classId).id,gender:options.gender==='female'?'female':'male',
    paletteId:PALETTES.some(p=>p.id===options.paletteId)?options.paletteId:'eclipse',
    corruption:Number.isInteger(options.corruption)?clamp(options.corruption,0,5):0,upgrades,
    amulets:[...new Set(Array.isArray(options.amulets)?options.amulets:[])].filter(id=>AMULETS.some(a=>a.id===id)).slice(0,1+upgrades.slots),
    runId:typeof options.runId==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(options.runId)?options.runId:`run-${(options.seed??1)>>>0}`};
};
const amuletMod=(state,key)=>(state.amulets??[]).reduce((n,id)=>n+(AMULETS.find(a=>a.id===id)?.modifiers[key]??0),0);
const expectedMaxima=s=>({maxHp:getClassDefinition(s.classId).hp+10*(s.upgrades?.vitality??0)+amuletMod(s,'hp')+(s.blessings.includes('vigor')?30:0)+(s.architectArtifact?40:0),
  maxEnergy:100+amuletMod(s,'energy')+(s.blessings.includes('deep_reserve')?30:0),
  maxPotions:3+(s.upgrades?.flasks??0)+(s.blessings.includes('potion_master')?1:0),
  maxShadowEssence:100+(s.blessings.includes('shadow_well')?35:0)});
const roomTotal=room=>room.enemyCounts.reduce((a,b)=>a+b,0);
const mainKillsBefore=index=>ROOMS.slice(0,Math.min(index,CAMPAIGN.mainRoomCount)).reduce((n,r)=>n+roomTotal(r),0);
const newMission=()=>({echoRecovered:false,sealRestored:false,activated:[],runeIndex:0});
const bossBaseHp={runic_guardian:330,forge_keeper:430,veil_weaver:490,rift_sovereign:620,architect:410};
const enemyMaxHp=(type,wave,room,corruption,bossId=null)=>Math.round((bossBaseHp[bossId]??STATS[type].hp)*(1+(wave-1)*.06)*(1+room.biomeIndex*.12)*(1+corruption*.13));

function newPlayer(options={}) {
  const cfg=getClassDefinition(options.classId),maxHp=cfg.hp+10*(options.upgrades?.vitality??0)+amuletMod(options,'hp');
  const maxEnergy=100+amuletMod(options,'energy'),maxPotions=3+(options.upgrades?.flasks??0);
  return { ...WORLD.spawn, radius: 22, vz: 0, onGround: true,
    classId:cfg.id,weapon:cfg.weapon,hp:maxHp,maxHp,energy:maxEnergy,maxEnergy,potions:maxPotions,maxPotions,
    shadow: false, shadowEssence: 100, maxShadowEssence: 100,
    fury:0,maxFury:100,furyTimer:0,wardTimer:0,dashBlastPending:false,
    facing: { x: 0, y: -1 }, anim: 'idle', animTime: 0,
    attackTimer: 0, dashTimer: 0, invulnerable: 0, cooldowns: { dash: 0, special: 0, lightning: 0 },
    combo: 0, comboWindow: 0, attackElapsed: 0, attackDuration: 0,
    attackReleased: false, attackQueued: false, attackKind: '',
    attackReleaseAt:0,attackSerial:0,pendingCost:0,pendingFury:0,
    attackFacing: { x: 0, y: -1 }, dashDirection: { x: 0, y: -1 }, dashOrigin: { x: 0, y: -1 },
    jumpsUsed: 0, coyote: .11, jumpBuffer: 0, hurtTimer: 0,
    blocking: false, blockWasHeld: false, parryTimer: 0, lastSafe: { ...WORLD.spawn },
  };
}

function newState(options={}) {
  const config=normalizedOptions(options);
  return { status: 'ready', time: 0, roomIndex: 0, roomName: ROOMS[0].name, roomKills: 0, legacyCompleted: false,
    ...config,essenceEarned:0,journalIds:[],clearedRooms:[],ending:null,campaignComplete:false,
    architectArtifact:false,architectVisited:false,optionalKills:0,returnRoom:null,
    wave: 0, kills: 0, totalEnemies: WORLD.totalEnemies, waveEnemyTotal: 0, waveKills: 0,
    waveCleared: false, portalActive: false, player: newPlayer(config), enemies: [],
    mission: newMission(),
    projectiles: [], effects: [], props: [], hazards:[], blessingChoices: [], blessings: [],
    blessingContext:null,blessingClaims:[],legacyBlessingCount:0,legacyClaimCount:0,waveTransitionTimer:0,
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
    if (!Array.isArray(s.blessings) || s.blessings.length > 2 || new Set(s.blessings).size !== s.blessings.length || s.blessings.some(id => !Object.hasOwn(LEGACY_BLESSINGS, id))) throw new Error('bênçãos inválidas');
    if (!Array.isArray(s.blessingChoices) || s.blessingChoices.length > 3 || new Set(s.blessingChoices.map(c => c?.id)).size !== s.blessingChoices.length || s.blessingChoices.some(c => !c || !Object.hasOwn(LEGACY_BLESSINGS, c.id) || c.name !== LEGACY_BLESSINGS[c.id].name || c.description !== LEGACY_BLESSINGS[c.id].description || s.blessings.includes(c.id))) throw new Error('escolhas inválidas');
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

function validateV3Snapshot(value) {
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
    if ((value?.version !== 3) || !integer(value.seed, 0, 0xffffffff) || !integer(value.rng, 1, 0xffffffff) || !integer(value.nextId, 1, 100000000)) throw new Error('versão ou cabeçalho inválido');
    if (!s || !STATUS.has(s.status) || !number(s.time, 0, 864000) || typeof s.roomName !== 'string' || typeof s.message !== 'string') throw new Error('estado inválido');
    if (!integer(s.roomIndex,0,1) || s.roomName !== ROOMS[s.roomIndex].name || !integer(s.roomKills,0,s.roomIndex===0?17:15) || typeof s.legacyCompleted !== 'boolean') throw new Error('sala inválida');
    const room = ROOMS[s.roomIndex];
    if (!integer(s.wave, 0, 3) || s.totalEnemies !== 32 || !integer(s.kills, 0, 32) || !integer(s.waveKills, 0, 7) || !integer(s.waveEnemyTotal, 0, 7) || !bools(s, ['portalActive', 'waveCleared'])) throw new Error('progresso inválido');
    if (!Array.isArray(s.blessings) || s.blessings.length > 4 || new Set(s.blessings).size !== s.blessings.length || s.blessings.some(id => !Object.hasOwn(LEGACY_BLESSINGS, id))) throw new Error('bênçãos inválidas');
    if (!Array.isArray(s.blessingChoices) || s.blessingChoices.length > 3 || new Set(s.blessingChoices.map(c => c?.id)).size !== s.blessingChoices.length || s.blessingChoices.some(c => !c || !Object.hasOwn(LEGACY_BLESSINGS, c.id) || c.name !== LEGACY_BLESSINGS[c.id].name || c.description !== LEGACY_BLESSINGS[c.id].description || s.blessings.includes(c.id))) throw new Error('escolhas inválidas');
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
    snapshot.version = 3;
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
  s.roomIndex = 0; s.roomName = ROOMS[0].name; s.roomKills = s.kills; s.totalEnemies = 32;
  s.legacyCompleted = s.status === 'won';
  s.props = createProps(0, () => value.nextId++);
  // Do not teleport or entomb an existing actor when introducing new scenery.
  for (const prop of s.props) if (solidProp(prop) && [s.player,...s.enemies.filter(e=>!e.dead)]
    .some(a => Math.abs(a.z-prop.z)<prop.height && dist(a,prop)<a.radius+prop.radius+2)) {
    prop.hp=0;prop.state='broken';
  }
  value.version = 3;
  return value;
}

/** Both schemas share entity/resource checks; legacy-only progression/action
 * rules are kept intact before migration. v5 adds reward/action/role ledgers. */
function validateCampaignSnapshot(value,{legacy=false}={}) {
  try {
    const s=value?.state,p=s?.player;
    const number=(v,min,max)=>finite(v)&&v>=min&&v<=max;
    const integer=(v,min,max)=>Number.isInteger(v)&&number(v,min,max);
    const bools=(o,keys)=>o&&keys.every(k=>typeof o[k]==='boolean');
    const vector=v=>v&&number(v.x,-1.001,1.001)&&number(v.y,-1.001,1.001)&&Math.hypot(v.x,v.y)>.9&&Math.hypot(v.x,v.y)<1.01;
    const position=o=>o&&number(o.x,118.75,1893.75)&&number(o.y,531.25,1175)&&number(o.z,-2.5,820);
    const unique=(a,max,check)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(check);
    const assert=(condition,text)=>{if(!condition)throw new Error(text);};
    assert(value.version===(legacy?4:5)&&integer(value.seed,0,0xffffffff)&&integer(value.rng,1,0xffffffff)&&integer(value.nextId,1,100000000),'cabeçalho inválido');
    assert(s&&STATUS.has(s.status)&&number(s.time,0,864000)&&typeof s.message==='string','estado inválido');
    assert(typeof s.runId==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(s.runId)&&CLASSES.some(c=>c.id===s.classId)&&['male','female'].includes(s.gender)&&PALETTES.some(c=>c.id===s.paletteId),'identidade inválida');
    assert(integer(s.corruption,0,5)&&s.upgrades&&Object.keys(s.upgrades).length===4&&UPGRADES.every(u=>integer(s.upgrades[u.id],0,u.maxLevel)),'melhorias inválidas');
    assert(unique(s.amulets,1+s.upgrades.slots,id=>AMULETS.some(a=>a.id===id)),'amuletos inválidos');
    assert(integer(s.roomIndex,0,11)&&s.roomName===ROOMS[s.roomIndex].name,'sala inválida');
    const room=ROOMS[s.roomIndex],waveCount=room.enemyCounts.length;
    assert(bools(s,['waveCleared','portalActive','legacyCompleted','architectArtifact','architectVisited','campaignComplete']),'flags inválidas');
    assert(integer(s.optionalKills,0,3)&&(!s.architectArtifact||s.architectVisited)&&s.totalEnemies===CAMPAIGN.totalEnemies+(s.architectVisited?3:0),'incursão opcional inválida');
    assert(integer(s.wave,0,waveCount)&&integer(s.kills,0,s.totalEnemies)&&integer(s.roomKills,0,roomTotal(room))&&integer(s.waveKills,0,7)&&integer(s.waveEnemyTotal,0,7),'progresso inválido');
    assert(s.waveEnemyTotal===(s.wave?room.enemyCounts[s.wave-1]:0)&&s.waveKills<=s.waveEnemyTotal,'onda inválida');
    assert(s.roomKills===room.enemyCounts.slice(0,Math.max(0,s.wave-1)).reduce((a,b)=>a+b,0)+s.waveKills,'eliminação local inválida');
    assert(s.waveCleared===(s.wave>0&&s.waveKills===s.waveEnemyTotal),'onda concluída inconsistente');
    assert(unique(s.clearedRooms,11,i=>integer(i,0,10))&&s.clearedRooms.every((v,i)=>v===i),'salas concluídas inválidas');
    assert(unique(s.journalIds,JOURNAL.length,id=>JOURNAL.some(j=>j.id===id))&&integer(s.essenceEarned,0,100000),'memórias ou essência inválidas');
    const mainIndex=room.optional?s.returnRoom?.roomIndex:s.roomIndex;
    assert(integer(mainIndex,0,10)&&s.clearedRooms.length===mainIndex+(s.campaignComplete?1:0),'ordem da campanha inválida');
    assert(s.clearedRooms.every(i=>s.journalIds.includes(ROOMS[i].journalId)),'memória de sala concluída ausente');
    const expectedKills=mainKillsBefore(mainIndex)+(room.optional?roomTotal(ROOMS[mainIndex])+s.roomKills:s.roomKills+s.optionalKills);
    assert(s.kills===expectedKills,'contagem da campanha inválida');
    assert(room.optional?(s.architectVisited&&s.optionalKills===s.roomKills&&s.returnRoom):s.returnRoom===null,'retorno opcional inválido');
    assert(!s.architectVisited||room.optional||(s.optionalKills===3&&s.architectArtifact),'oficina incompleta fora da oficina');
    assert(s.architectVisited||s.optionalKills===0,'eliminação opcional sem visita');
    assert(unique(s.blessings,legacy?22:24,id=>Object.hasOwn(BLESSINGS,id)),'bênçãos inválidas');
    assert(Array.isArray(s.blessingChoices)&&s.blessingChoices.length<=3&&new Set(s.blessingChoices.map(c=>c?.id)).size===s.blessingChoices.length&&s.blessingChoices.every(c=>c&&Object.hasOwn(BLESSINGS,c.id)&&c.name===BLESSINGS[c.id].name&&c.description===BLESSINGS[c.id].description&&!s.blessings.includes(c.id)),'escolhas inválidas');
    if(legacy){
      const expectedBlessings=mainIndex*2+(room.optional?2:Math.max(0,s.wave-1));
      assert(s.blessings.length===expectedBlessings,'progressão de bênçãos inválida');
      assert(s.status==='blessing'?(!room.optional&&s.wave>=1&&s.wave<waveCount&&s.waveCleared&&s.blessingChoices.length===3):s.blessingChoices.length===0,'recompensa inconsistente');
    }else{
      assert(integer(s.legacyBlessingCount,0,22)&&integer(s.legacyClaimCount,0,10)&&
        unique(s.blessingClaims,10,i=>integer(i,0,9))&&s.blessingClaims.every((v,i)=>v===i)&&
        s.legacyClaimCount<=s.blessingClaims.length&&s.legacyBlessingCount<=s.blessings.length,'registro de bênçãos inválido');
      assert(s.blessings.length===s.legacyBlessingCount+s.blessingClaims.length-s.legacyClaimCount,'progressão de bênçãos inválida');
      const currentAllowed=s.mission?.sealRestored||room.optional||s.legacyClaimCount>mainIndex;
      assert(s.blessingClaims.length>=Math.min(10,mainIndex)&&s.blessingClaims.length<=Math.min(10,mainIndex+Number(currentAllowed)),'selos de bênção inconsistentes');
      assert(s.legacyClaimCount<=Math.min(10,mainIndex+1),'legado de bênçãos fora da campanha');
      assert(number(s.waveTransitionTimer,0,WAVE_BREATHER)&&(!s.waveTransitionTimer||(s.waveCleared&&s.wave<waveCount&&!s.blessingContext)),'transição de onda inválida');
      if(s.status==='blessing'){
        const c=s.blessingContext;
        assert(c&&['seal','legacy_wave'].includes(c.kind)&&c.roomIndex===s.roomIndex&&
          getBlessingContext(c.roomIndex,c.kind)&&Object.entries(getBlessingContext(c.roomIndex,c.kind)).every(([key,value])=>c[key]===value)&&s.blessingChoices.length===3&&s.waveCleared,'contexto da bênção inválido');
        if(c.kind==='seal')assert(!room.optional&&!room.final&&s.mission.sealRestored&&allWavesCleared(s)&&!s.blessingClaims.includes(s.roomIndex),'selo de recompensa inválido');
        else assert(!room.optional&&s.wave>=1&&s.wave<waveCount&&s.legacyBlessingCount===mainIndex*2+s.wave-1&&s.legacyClaimCount===Math.min(10,mainIndex+1),'escolha legada inconsistente');
        assert(s.blessingChoices.every(b=>['id','name','description','group','howToUse','origin','lore','classes'].every(k=>JSON.stringify(b[k])===JSON.stringify(BLESSINGS[b.id][k]))&&
          (c.kind==='legacy_wave'||b.classes.includes(s.classId))),'contexto das escolhas inválido');
      }else assert(s.blessingChoices.length===0&&s.blessingContext===null,'recompensa inconsistente');
    }
    assert(p&&position(p)&&position(p.lastSafe)&&vector(p.facing)&&vector(p.attackFacing)&&vector(p.dashDirection)&&vector(p.dashOrigin)&&PLAYER_ANIMS.has(p.anim),'personagem inválido');
    assert(p.classId===s.classId&&p.weapon===getClassDefinition(s.classId).weapon&&p.radius===22&&p.maxFury===100,'classe do personagem inválida');
    const maxima=expectedMaxima(s);assert(Object.keys(maxima).every(key=>p[key]===maxima[key]),'atributos inválidos');
    assert(number(p.hp,0,p.maxHp)&&number(p.energy,0,p.maxEnergy)&&number(p.shadowEssence,0,p.maxShadowEssence)&&integer(p.potions,0,p.maxPotions)&&number(p.fury,0,100)&&number(p.furyTimer,0,8)&&number(p.wardTimer,0,1.2),'recursos inválidos');
    assert(number(p.vz,-1800,850)&&integer(p.combo,0,3)&&integer(p.jumpsUsed,0,2)&&bools(p,['onGround','shadow','attackReleased','attackQueued','blocking','blockWasHeld','dashBlastPending'])&&(legacy?['','sword','special','lightning']:['','sword','special','lightning','ultimate']).includes(p.attackKind),'ação inválida');
    if(!legacy){
      assert(number(p.attackReleaseAt,0,p.attackDuration)&&integer(p.attackSerial,0,100000000)&&number(p.pendingCost,0,35)&&number(p.pendingFury,0,100),'preparação inválida');
      const pending=p.attackTimer>0&&!p.attackReleased,cast=['special','lightning'].includes(p.attackKind),cfg=getClassDefinition(s.classId);
      const cost=p.attackKind==='special'?(s.blessings.includes('keen_edge')?25:cfg.special.cost):cfg.secondary.cost;
      assert(p.pendingCost===(pending&&cast?cost:0)&&p.pendingFury===(pending&&p.attackKind==='ultimate'?100:0),'reserva de ação inconsistente');
      assert(!pending||p.attackElapsed<=p.attackReleaseAt+EPS,'liberação atrasada');
      assert(!(p.pendingFury&&p.furyTimer>0)&&(!p.attackQueued||p.attackKind==='sword'),'ação sobreposta');
    }
    for(const [key,max] of Object.entries({animTime:10000,attackTimer:2,dashTimer:.2,invulnerable:3,comboWindow:2,attackElapsed:2,attackDuration:2,coyote:.2,jumpBuffer:.2,hurtTimer:2,parryTimer:.3}))assert(number(p[key],0,max),'temporizador inválido');
    assert(number(p.cooldowns?.dash,0,5)&&number(p.cooldowns?.special,0,10)&&number(p.cooldowns?.lightning,0,5),'recarga inválida');
    assert(!(p.attackTimer>0&&!p.attackKind)&&!(p.attackKind==='sword'&&p.combo<1)&&p.attackTimer<=p.attackDuration+EPS&&!(p.shadow&&p.shadowEssence<=0)&&!(p.onGround&&Math.abs(p.vz)>EPS),'ação inconsistente');
    assert((s.status==='ready')===(s.wave===0)&&!(s.status==='ready'&&s.roomIndex!==0)&&(s.status==='dead')===(p.hp<=0),'estado terminal inconsistente');
    assert((s.status==='won')===s.campaignComplete&&(!s.campaignComplete||(room.final&&s.portalActive&&s.clearedRooms.length===11&&JSON.stringify(s.ending)===JSON.stringify(CAMPAIGN.ending)))&&(s.campaignComplete||s.ending===null),'encerramento inválido');
    assert(Array.isArray(s.enemies)&&s.enemies.length<=7&&Array.isArray(s.projectiles)&&s.projectiles.length<=180&&Array.isArray(s.effects)&&s.effects.length<=96,'entidades inválidas');
    const ids=new Set(),id=o=>integer(o?.id,1,value.nextId-1)&&!ids.has(o.id)&&(ids.add(o.id),true);
    const expectedTypes=new Map();
    for(const entry of room.waves[Math.max(0,s.wave-1)]??[]){const key=`${entry[0]}:${entry[3]??''}`;expectedTypes.set(key,(expectedTypes.get(key)??0)+1);}
    for(const e of s.enemies){
      assert(id(e)&&TYPES.has(e.type)&&ENEMY_STATES.has(e.state)&&position(e)&&position(e.attackTarget)&&vector(e.facing)&&vector(e.attackDirection)&&bools(e,['dead','attackReleased','onGround']),'inimigo inválido');
      const key=`${e.type}:${e.bossId??''}`;assert((expectedTypes.get(key)??0)>0,'inimigo fora do encontro');expectedTypes.set(key,expectedTypes.get(key)-1);
      assert((e.bossId===null||BOSSES.some(b=>b.id===e.bossId))&&e.radius===STATS[e.type].radius&&e.maxHp===enemyMaxHp(e.type,s.wave,room,s.corruption,e.bossId)&&number(e.hp,0,e.maxHp)&&e.maxShield===STATS[e.type].shield&&number(e.shield,0,e.maxShield),'atributos inimigos inválidos');
      assert(number(e.timer,0,5)&&number(e.animTime,0,10000)&&number(e.hurtTimer,0,2)&&number(e.vz,-1800,850)&&integer(e.phase,1,2)&&integer(e.patternIndex,0,100000)&&[-1,1].includes(e.flankSign)&&(legacy?['','melee','bolt','fan','radial','forge_marks','veil_marks','veil_cross','void_ring','architect_marks']:['','melee','bolt','fan','radial','forge_marks','veil_marks','veil_cross','void_ring','architect_marks','charge','hex','ward']).includes(e.attackKind),'combate inimigo inválido');
      if(!legacy){
        assert(ENEMY_ROLES[e.role]?.type===e.type&&number(e.attackWindup,0,3)&&number(e.attackRange,0,650)&&number(e.attackRadius,0,650)&&number(e.chargeRemaining,0,280)&&typeof e.chargeHit==='boolean','papel inimigo inválido');
        assert(number(e.supportShield,0,18)&&number(e.supportTimer,0,4)&&integer(e.supportSourceId,0,value.nextId-1)&&integer(e.wardTargetId,0,value.nextId-1),'proteção inválida');
        if(e.supportShield>0)assert(!e.dead&&e.supportTimer>0&&s.enemies.some(a=>a.id===e.supportSourceId&&!a.dead&&a.role==='cantor'),'fonte de proteção ausente');
        else assert(e.supportTimer===0&&e.supportSourceId===0,'proteção expirada inconsistente');
        for(const [kind,role] of [['charge','charger'],['hex','hexer'],['ward','cantor']])if(e.attackKind===kind)assert(e.role===role,'ação fora do papel');
      }
      assert(['slowTimer','burnTimer','bleedTimer'].every(k=>number(e[k],0,10))&&e.dead===(e.hp<=0)&&e.dead===(e.state==='dead'),'estado inimigo inconsistente');
    }
    assert(s.enemies.filter(e=>!e.dead).length===s.waveEnemyTotal-s.waveKills,'inimigos vivos inconsistentes');
    if(!legacy){const sources=s.enemies.filter(e=>e.supportSourceId>0).map(e=>e.supportSourceId);assert(new Set(sources).size===sources.length,'proteção acumulada');}
    for(const a of s.projectiles){
      assert(id(a)&&['wave','bolt','lightning','arrow','orb'].includes(a.type)&&(a.type==='bolt'?a.owner==='enemy':a.owner==='player')&&number(a.x,112.5,1900)&&number(a.y,525,1181.25)&&number(a.z,-62.5,1000)&&number(a.vx,-1500,1500)&&number(a.vy,-1500,1500)&&number(a.vz,-1500,1500)&&number(a.ttl,0,6)&&number(a.damage,0,1500)&&number(a.radius,1,130)&&number(a.heightRadius,1,100)&&typeof a.special==='boolean'&&integer(a.combo,0,3)&&integer(a.sourceId,0,value.nextId-1),'projétil inválido');
      assert(unique(a.hitIds,100,x=>x==='player'||integer(x,1,value.nextId-1))&&unique(a.barrierIds,12,x=>integer(x,1,value.nextId-1)),'impactos inválidos');
      if(a.owner==='player')assert(a.classId===s.classId&&typeof a.color==='string'&&['cyan','gold','nature','astral','frost','shadow','fire'].includes(a.element)&&bools(a,['piercing','drain'])&&['burn','bleed','slow'].every(k=>number(a[k],0,10))&&number(a.explosiveRadius,0,150)&&integer(a.ricochetRemaining,0,1),'poder inválido');
      if(a.type==='lightning')assert(integer(a.chainRemaining,0,2)&&a.chainRange===140,'encadeamento inválido');
    }
    for(const e of s.effects)assert(id(e)&&position(e)&&typeof e.type==='string'&&number(e.ttl,0,5)&&number(e.maxTtl,.01,5)&&number(e.radius,0,300)&&vector(e.facing)&&typeof e.color==='string'&&(e.to===undefined||position(e.to)),'efeito inválido');
    const validateProps=(props,definition,mission,ready=false)=>{
      assert(Array.isArray(props)&&props.length===(ready&&props.length===0?0:definition.props.length),'objetos ausentes');
      const keys=new Set();
      for(const prop of props){
        const def=definition.props.find(q=>q.key===prop?.key);assert(def&&!keys.has(prop.key)&&id(prop),'identidade de objeto inválida');keys.add(prop.key);
        assert(['type','x','y','z','radius','height','maxHp'].every(k=>prop[k]===def[k]),'geometria de objeto inválida');
        assert(number(prop.hp,0,prop.maxHp)&&['intact','falling','broken','open'].includes(prop.state)&&number(prop.timer,0,.8)&&(prop.state==='intact')===(prop.hp>0)&&(prop.state==='falling')===(prop.timer>0),'estado de objeto inválido');
        assert(prop.type==='gate'?['intact','open'].includes(prop.state):(prop.state!=='open'&&(prop.state!=='falling'||prop.type==='hanging')),'objeto inconsistente');
        if(prop.type==='hanging')assert(['dropHeight','fallDuration','damageRadius','damageEnemy','damagePlayer'].every(k=>prop[k]===def[k]),'queda inválida');
      }
      const open=definition.mission.kind==='key'?mission.echoRecovered:props.filter(q=>q.type==='ward').every(q=>q.state==='broken');
      assert(props.filter(q=>q.type==='gate').every(q=>q.state===(open?'open':'intact')),'portão inconsistente');
    };
    const validateMission=(mission,definition,props,context)=>{
      assert(mission&&!Array.isArray(mission)&&bools(mission,['echoRecovered','sealRestored'])&&unique(mission.activated,2,key=>['valve_west','valve_east'].includes(key))&&integer(mission.runeIndex,0,3),'missão inválida');
      assert(definition.mission.kind==='valves'||mission.activated.length===0,'válvula fora da missão');
      assert(definition.mission.kind==='runes'||mission.runeIndex===0,'runa fora da missão');
      assert(!(mission.echoRecovered&&!echoAvailable({...context,mission,props}))&&!(mission.sealRestored&&(!mission.echoRecovered||!allWavesCleared(context))),'ordem da missão inválida');
      if(definition.mission.kind==='valves')assert(mission.echoRecovered===(mission.activated.length===2),'mecanismo incompleto');
      if(definition.mission.kind==='runes')assert(mission.echoRecovered===(mission.runeIndex===3),'sequência incompleta');
    };
    validateMission(s.mission,room,s.props,s);validateProps(s.props,room,s.mission,s.status==='ready');
    assert(s.portalActive===Boolean(allWavesCleared(s)&&s.mission.sealRestored),'portal inconsistente');
    assert(!s.mission.echoRecovered||s.journalIds.includes(room.journalId),'memória ausente do diário');
    if(room.optional){
      const r=s.returnRoom;assert([0,1].includes(r.roomIndex)&&r.mission?.echoRecovered&&r.mission?.sealRestored,'sala de retorno inválida');
      const back={roomIndex:r.roomIndex,wave:3,waveCleared:true};validateMission(r.mission,ROOMS[r.roomIndex],r.props,back);validateProps(r.props,ROOMS[r.roomIndex],r.mission);
      assert(s.architectArtifact===s.mission.echoRecovered,'artefato inconsistente');
    }
    for(const a of s.projectiles)assert(a.barrierIds.every(i=>s.props.some(q=>q.id===i&&['cover','ward','gate'].includes(q.type))),'barreira ausente');
    assert(Array.isArray(s.hazards)&&s.hazards.length<=48,'perigos inválidos');
    const hazardKeys=new Set();
    for(const h of s.hazards){
      assert(id(h)&&position(h)&&typeof h.key==='string'&&!hazardKeys.has(h.key)&&(legacy?['floor','boss']:['floor','boss','enemy']).includes(h.type)&&['idle','warning','active'].includes(h.state)&&bools(h,['oneShot','triggered'])&&number(h.radius,1,250)&&number(h.damage,0,200)&&number(h.enemyDamage,0,400)&&typeof h.color==='string'&&number(h.period,0,20)&&number(h.windup,.3,3)&&number(h.activeDuration,.05,2)&&integer(h.sourceId,0,value.nextId-1),'perigo inválido');
      hazardKeys.add(h.key);
      assert(number(h.timer,0,h.state==='idle'?h.period:h.state==='warning'?h.windup:h.activeDuration)&&h.triggered===(h.state==='active'),'temporizador de perigo inválido');
      if(h.type==='floor'){
        const def=room.hazards.find(q=>q.key===h.key);assert(def&&!h.oneShot&&h.sourceId===0&&Object.keys(def).every(k=>h[k]===def[k]),'geometria de perigo inválida');
      }else {
        assert(h.oneShot&&h.period===0&&h.state!=='idle','marca de ataque inválida');
        if(h.type==='enemy')assert(h.role==='hexer'&&h.enemyDamage===0&&h.radius===ENEMY_ROLES.hexer.radius&&h.windup===ENEMY_ROLES.hexer.markWindup,'marca inimiga inválida');
      }
    }
    assert(s.status==='ready'||room.hazards.every(def=>s.hazards.some(h=>h.key===def.key&&h.type==='floor')),'perigo fixo ausente');
    return {ok:true,snapshot:copy(value)};
  }catch(error){return {ok:false,error:`Salvamento 2D inválido: ${error.message}.`};}
}

function migrateV3Snapshot(old) {
  const value=copy(old),s=value.state;
  Object.assign(s,normalizedOptions({seed:value.seed,runId:`migrated-${value.seed}-${value.nextId}`}));
  Object.assign(s,{essenceEarned:0,journalIds:[],clearedRooms:Array.from({length:s.roomIndex},(_,i)=>i),ending:null,campaignComplete:false,
    architectArtifact:false,architectVisited:false,optionalKills:0,returnRoom:null,hazards:[],totalEnemies:CAMPAIGN.totalEnemies});
  s.mission={...s.mission,activated:[],runeIndex:0};
  for(const i of s.clearedRooms)s.journalIds.push(ROOMS[i].journalId);
  if(s.mission.echoRecovered)s.journalIds.push(ROOMS[s.roomIndex].journalId);
  const p=s.player;
  Object.assign(p,{classId:'warrior',weapon:'sword',fury:0,maxFury:100,furyTimer:0,wardTimer:0,dashBlastPending:false});
  for(const e of s.enemies){
    Object.assign(e,{bossId:s.roomIndex===1&&e.type==='warden'?'runic_guardian':null,patternIndex:0,slowTimer:0,bleedTimer:0,burnTimer:0});
  }
  for(const a of s.projectiles)if(a.owner==='player')Object.assign(a,{classId:'warrior',element:'cyan',color:'#74f7ff',piercing:a.type==='wave',drain:false,burn:0,bleed:0,slow:0,explosiveRadius:0,ricochetRemaining:0});
  // A completed pilot keeps every resource, enemy, boon and mission flag.
  // Continue now resumes at its already-open portal into the expanded route.
  if(s.status==='won'){s.status='paused';s.legacyCompleted=true;s.message='Seu percurso foi conservado. A Fenda agora conduz ao restante da campanha.';}
  value.version=4;return value;
}

const validateV4Snapshot=value=>validateCampaignSnapshot(value,{legacy:true});

function migrateV4Snapshot(old) {
  const value=copy(old),s=value.state,p=s.player,room=getRoomDefinition(s);
  const mainIndex=room.optional?s.returnRoom.roomIndex:s.roomIndex;
  const currentClaimed=room.optional||s.wave>1||s.status==='blessing'||s.mission.sealRestored;
  s.legacyBlessingCount=s.blessings.length;s.legacyClaimCount=Math.min(10,mainIndex+Number(currentClaimed));
  s.blessingClaims=Array.from({length:s.legacyClaimCount},(_,i)=>i);s.waveTransitionTimer=0;
  s.blessingContext=s.status==='blessing'?getBlessingContext(s.roomIndex,'legacy_wave'):null;
  s.blessingChoices=s.blessingChoices.map(c=>({...BLESSINGS[c.id],classes:[...BLESSINGS[c.id].classes]}));
  Object.assign(p,{attackReleaseAt:p.attackKind==='sword'?[0,.09,.11,.15][p.combo]:0,
    attackSerial:p.attackKind?1:0,pendingCost:0,pendingFury:0});
  for(const e of s.enemies){
    const role={sentinel:'duelist',archer:'marksman',brute:'bulwark',warden:'boss'}[e.type],cfg=STATS[e.type];
    Object.assign(e,{role,attackWindup:cfg.windup*(e.type==='warden'&&e.phase===2?.82:1)*(1-s.corruption*.025),
      attackRange:cfg.range,attackRadius:cfg.range,chargeRemaining:0,chargeHit:false,
      supportShield:0,supportTimer:0,supportSourceId:0,wardTargetId:0});
  }
  // Old spells had already released at button press. They retain their shots,
  // cost and remaining recovery; migration never emits a second copy.
  value.version=5;return value;
}

export function validateSnapshot(value) {
  try {
    if(typeof value==='string'){if(value.length>500000)throw new Error('arquivo demasiado grande');value=JSON.parse(value);}
    if(!safeJson(value))throw new Error('dados não serializáveis');
    if(value?.version===1||value?.version===2){const legacy=validateLegacySnapshot(value);if(!legacy.ok)return legacy;value=migrateLegacySnapshot(legacy.snapshot);}
    if(value?.version===3){const previous=validateV3Snapshot(value);if(!previous.ok)return previous;value=migrateV3Snapshot(previous.snapshot);}
    if(value?.version===4){const previous=validateV4Snapshot(value);if(!previous.ok)return previous;value=migrateV4Snapshot(previous.snapshot);}
    return validateCampaignSnapshot(value);
  }catch(error){return {ok:false,error:`Salvamento 2D inválido: ${error.message}.`};}
}

export class Dungeon {
  constructor(options = {}) {
    const {seed=1,saved=null}=options;
    this.seed = Number.isInteger(seed) ? seed >>> 0 : 1;
    this._rng = this.seed || 0x6d2b79f5;
    this._nextId = 1;
    this._events = [];
    this.restored = false;
    this.loadError = null;
    this.state = newState({...options,seed:this.seed});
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
    this._createHazards();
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

  restart(options={}) {
    const config={...this.state,...options,runId:options.runId??`${this.state.runId.slice(0,106)}:retry`};
    this._rng = this.seed || 0x6d2b79f5; this._nextId = 1; this._events = [];
    this.state = newState(config); this.restored = false; this.loadError = null;
    return this.start();
  }

  _spawnWave(wave) {
    const s = this.state, room = getRoomDefinition(s);
    s.wave = wave; s.waveEnemyTotal = room.enemyCounts[wave - 1];
    s.waveKills = 0; s.waveCleared = false; s.portalActive = false;
    s.enemies = []; s.projectiles = []; s.effects = []; s.blessingChoices = [];
    s.blessingContext=null;s.waveTransitionTimer=0;
    const encounter=room.encounters[wave-1];
    for (const [slot, [type, spawnX, spawnY, bossId=null]] of room.waves[wave - 1].entries()) {
      const cfg = STATS[type], maxHp = enemyMaxHp(type,wave,room,s.corruption,bossId);
      const spot=this._safeSpawn(spawnX,spawnY,cfg.radius),{x,y,z}=spot;
      const id = this._nextId++;
      s.enemies.push({ id, type, x, y, z, vz: 0, onGround: true, radius: cfg.radius,
        hp: maxHp, maxHp, bossId, role:encounter.roles[slot],attackWindup:0,attackRange:0,attackRadius:0,
        chargeRemaining:0,chargeHit:false,supportShield:0,supportTimer:0,supportSourceId:0,wardTargetId:0,patternIndex:0, slowTimer:0,bleedTimer:0,burnTimer:0,facing: direction(s.player.x-x,s.player.y-y),
        state: 'approach', timer: 0, animTime: 0, dead: false,
        shield: cfg.shield, maxShield: cfg.shield, phase: 1, attackKind: '',
        attackDirection: { x: 0, y: 1 }, attackTarget: { x: s.player.x, y: s.player.y, z: s.player.z },
        attackReleased: false, hurtTimer: 0, flankSign: id % 2 ? 1 : -1 });
    }
    s.message = `${encounter.title} · ${s.waveEnemyTotal} adversários.`;
    this._emit('wave_start', s.player, { roomIndex:s.roomIndex, wave, count:s.waveEnemyTotal, title:encounter.title,intent:encounter.intent });
  }

  _safeSpawn(x,y,radius) {
    const initial=floorAt(x,y)??0;
    const valid=(px,py)=>{
      const z=floorAt(px,py);
      if(z===null||Math.abs(z-initial)>15||px<WORLD.bounds.minX+radius||px>WORLD.bounds.maxX-radius||py>WORLD.bounds.maxY-radius)return null;
      if(this.state.props.some(q=>solidProp(q)&&z<q.z+q.height-2&&z+72>q.z&&Math.hypot(px-q.x,py-q.y)<radius+q.radius+3))return null;
      return {x:px,y:py,z};
    };
    const direct=valid(x,y);if(direct)return direct;
    for(let ring=1;ring<=12;ring++)for(let i=0;i<16;i++){
      const angle=i*TAU/16,spot=valid(x+Math.cos(angle)*ring*20,y+Math.sin(angle)*ring*20);
      if(spot)return spot;
    }
    return {...WORLD.spawn};
  }

  _enterRoom(index,{recover=true}={}) {
    const s=this.state,p=s.player,room=ROOMS[index];
    const before={hp:p.hp,energy:p.energy,shadowEssence:p.shadowEssence,potions:p.potions};
    if(recover){p.hp=Math.min(p.maxHp,p.hp+p.maxHp*.2);p.energy=Math.min(p.maxEnergy,p.energy+25);
      p.shadowEssence=Math.min(p.maxShadowEssence,p.shadowEssence+20);p.potions=Math.min(p.maxPotions,p.potions+1);}
    const recovery=Object.fromEntries(Object.keys(before).map(key=>[key,p[key]-before[key]]));
    this._cancelActions();
    Object.assign(p,{...WORLD.spawn,vz:0,onGround:true,jumpsUsed:0,coyote:.11,jumpBuffer:0,
      shadow:false,invulnerable:0,hurtTimer:0,combo:0,comboWindow:0,attackElapsed:0,attackDuration:0,attackReleased:false,
      facing:{x:0,y:-1},attackFacing:{x:0,y:-1},dashDirection:{x:0,y:-1},dashOrigin:{x:0,y:-1},
      cooldowns:{dash:0,special:0,lightning:0},lastSafe:{...WORLD.spawn}});
    s.roomIndex=index;s.roomName=room.name;s.roomKills=0;s.legacyCompleted=false;
    s.mission=newMission();s.blessingContext=null;s.waveTransitionTimer=0;s.props=createProps(index,()=>this._nextId++);this._createHazards();
    this._spawnWave(1);
    this._emit('room_enter',p,{roomIndex:index,roomName:room.name,text:room.lore,recovery});
    s.message=getMissionView(s).objective;
  }

  _createHazards() {
    this.state.hazards=(getRoomDefinition(this.state).hazards??[]).map(def=>({...def,id:this._nextId++,type:'floor',
      state:'idle',timer:def.period,sourceId:0,oneShot:false,triggered:false}));
  }

  _enterArchitect() {
    const s=this.state;
    if(![0,1].includes(s.roomIndex)||!s.portalActive||s.architectVisited)return false;
    s.returnRoom={roomIndex:s.roomIndex,mission:copy(s.mission),props:copy(s.props)};
    s.architectVisited=true;s.totalEnemies=CAMPAIGN.totalEnemies+3;
    this._enterRoom(CAMPAIGN.optionalRoomIndex,{recover:false});return true;
  }

  _returnFromArchitect() {
    const s=this.state,saved=s.returnRoom;
    if(!saved||!s.architectArtifact)return false;
    const room=ROOMS[saved.roomIndex],p=s.player;
    this._cancelActions();
    Object.assign(p,{x:CAMPAIGN.sidePortal.x+100,y:CAMPAIGN.sidePortal.y,z:0,vz:0,onGround:true,jumpsUsed:0,
      lastSafe:{x:CAMPAIGN.sidePortal.x+100,y:CAMPAIGN.sidePortal.y,z:0},shadow:false});
    Object.assign(s,{roomIndex:room.index,roomName:room.name,roomKills:roomTotal(room),wave:3,waveKills:room.enemyCounts[2],
      waveEnemyTotal:room.enemyCounts[2],waveCleared:true,portalActive:true,mission:copy(saved.mission),props:copy(saved.props),
      enemies:[],projectiles:[],effects:[],hazards:[],returnRoom:null,blessingContext:null,waveTransitionTimer:0});
    this._emit('room_enter',p,{roomIndex:room.index,roomName:room.name,text:'A Oficina devolve seus passos. O juramento ainda guarda a passagem.',
      recovery:{hp:0,energy:0,shadowEssence:0,potions:0}});this._publishMission(p);return true;
  }

  chooseBlessing(id) {
    const s=this.state,context=s.blessingContext;
    if(s.status!=='blessing'||!context||!s.blessingChoices.some(c=>c.id===id)||s.blessings.includes(id))return false;
    s.blessings.push(id);
    const p=s.player;
    if(id==='vigor'){p.maxHp+=30;p.hp=Math.min(p.maxHp,p.hp+30);}
    if(id==='shadow_well'){p.maxShadowEssence+=35;p.shadowEssence=p.maxShadowEssence;}
    if(id==='deep_reserve'){p.maxEnergy+=30;p.energy=Math.min(p.maxEnergy,p.energy+30);}
    if(id==='potion_master'){p.maxPotions++;p.potions++;}
    if(context.kind==='legacy_wave'){
      // Resolve a saved v4 panel exactly once, including its old recovery.
      s.legacyBlessingCount++;
      p.hp=Math.min(p.maxHp,p.hp+12);p.energy=Math.min(p.maxEnergy,p.energy+30);
    }else if(!s.blessingClaims.includes(context.roomIndex))s.blessingClaims.push(context.roomIndex);
    this._cancelActions();s.blessingChoices=[];s.blessingContext=null;s.status='playing';
    this._emit('blessing_chosen',p,{id,name:BLESSINGS[id].name,context});
    if(context.kind==='legacy_wave')this._spawnWave(s.wave+1);
    else this._publishMission(p);
    return true;
  }

  _offerSealBlessing() {
    const s=this.state,room=getRoomDefinition(s);
    if(room.optional||room.final||s.blessingClaims.includes(room.index))return false;
    const choices=selectBlessingChoices(s,()=>this._random());
    if(choices.length!==3)throw new Error('A memória precisa oferecer três bênçãos diferentes.');
    this._cancelActions();s.player.shadow=false;s.blessingChoices=choices;
    s.blessingContext=getBlessingContext(room.index);s.status='blessing';
    s.message=s.blessingContext.title;
    this._emit('blessing',s.player,{choices:s.blessingChoices,context:s.blessingContext});return true;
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
    const edges = ['attackPressed','jumpPressed','dashPressed','specialPressed','healPressed','shadowPressed','interactPressed','lightningPressed','ultimatePressed'];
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
    this._updateHazards(dt);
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
    this._checkWave(dt);
    if (input.interactPressed) this._tryMissionInteraction();
    if (s.status === 'playing' && s.portalActive && Math.abs(s.player.z-WORLD.portal.z) < 30 &&
      dist(s.player,WORLD.portal) < 35) {
      const room=getRoomDefinition(s);
      if(room.optional){this._returnFromArchitect();return;}
      if(!s.clearedRooms.includes(room.index))s.clearedRooms.push(room.index);
      if(!room.final){this._enterRoom(room.index+1);return;}
      s.status='won';s.campaignComplete=true;s.legacyCompleted=false;s.ending=copy(CAMPAIGN.ending);s.essenceEarned+=100;this._cancelActions();
      s.message=CAMPAIGN.ending.title;
      this._emit('victory',WORLD.portal,{roomIndex:s.roomIndex,kills:s.kills,ending:s.ending,essenceEarned:s.essenceEarned});this._effect('portal',WORLD.portal,120,1.5);
    }
  }

  _tryMissionInteraction() {
    const s=this.state,p=s.player,room=getRoomDefinition(s);
    if(s.status!=='playing')return false;
    const target=getMissionTargets(s).filter(t=>t.interactable&&dist(p,t)<=70&&Math.abs(p.z-t.z)<=35)
      .sort((a,b)=>dist(p,a)-dist(p,b))[0];
    if(!target)return false;
    if(target.type==='side_portal')return this._enterArchitect();
    if(target.type==='valve'){
      s.mission.activated.push(target.id);
      this._emit('mechanism_activated',target,{id:target.id,text:`${target.name}: a corrente enfraquece.`});
      if(s.mission.activated.length===2)this._recoverMemory(target);
    }else if(target.type==='rune'){
      const expected=['rune_moon','rune_tide','rune_name'][s.mission.runeIndex];
      if(target.id!==expected){s.mission.runeIndex=0;this._emit('rune_reset',target,{text:'A pedra se cala. Lembre a ordem: Lua, Maré, Nome.'});}
      else {s.mission.runeIndex++;this._emit('rune_activated',target,{order:s.mission.runeIndex,text:`${target.name} responde.`});
        if(s.mission.runeIndex===3)this._recoverMemory(target);}
    }else if(['echo','rescue','key','artifact'].includes(target.type)){
      this._recoverMemory(target);
      if(target.type==='artifact'){
        if(!s.architectArtifact){s.architectArtifact=true;p.maxHp+=40;p.hp=Math.min(p.maxHp,p.hp+40);}
        s.mission.sealRestored=true;s.portalActive=true;
        this._emit('artifact_obtained',target,{text:'A última obra: +30% de movimento, +80% de alcance dos poderes, +40 de vida e 40% menos dano causado pelo Nome Vazio.'});
        this._emit('portal_open',WORLD.portal,{roomIndex:s.roomIndex});
      }
      this._syncGates();
    }else if(target.type==='seal'){
      s.mission.sealRestored=true;s.portalActive=true;
      this._emit('seal_restored',target,{roomIndex:s.roomIndex,text:room.sealText});
      this._emit('portal_open',WORLD.portal,{roomIndex:s.roomIndex});
      this._offerSealBlessing();
    }else return false;
    this._publishMission(target);return true;
  }

  _recoverMemory(at) {
    const s=this.state,room=getRoomDefinition(s);
    if(s.mission.echoRecovered)return;
    s.mission.echoRecovered=true;
    if(!s.journalIds.includes(room.journalId))s.journalIds.push(room.journalId);
    this._emit('echo_recovered',at,{roomIndex:s.roomIndex,journalId:room.journalId,text:room.echoText});
  }

  _syncGates() {
    const s=this.state,kind=getRoomDefinition(s).mission.kind;
    const open=kind==='key'?s.mission.echoRecovered:(s.props.filter(p=>p.type==='ward').every(p=>p.state==='broken'));
    for(const gate of s.props.filter(p=>p.type==='gate'))if(open&&gate.state!=='open'){
      gate.state='open';gate.hp=0;
      this._emit('gate_open',gate,{propId:gate.id,text:kind==='key'?'A Chave Solar abre o portão.':'As âncoras se partiram. Uma voz chama além do portão.'});
    }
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

  _cancelAttack() {
    const p=this.state.player;
    if(!p.attackReleased){
      if(p.pendingCost>0){p.energy=Math.min(p.maxEnergy,p.energy+p.pendingCost);p.cooldowns[p.attackKind]=0;}
      if(p.pendingFury>0)p.fury=Math.min(p.maxFury,p.fury+p.pendingFury);
    }
    p.pendingCost=0;p.pendingFury=0;p.attackTimer=0;p.attackQueued=false;p.attackKind='';
    p.attackElapsed=0;p.attackDuration=0;p.attackReleaseAt=0;p.attackReleased=false;
  }

  _cancelActions() {
    const p=this.state.player;
    this._cancelAttack();
    p.dashTimer=0;p.jumpBuffer=0;p.blocking=false;p.blockWasHeld=false;
    p.dashBlastPending=false;p.parryTimer=0;
    this._setAnim(p.hp<=0?'dead':'idle');
  }

  _beginAction(kind,duration,releaseAt) {
    const p=this.state.player;
    p.attackKind=kind;p.attackDuration=duration;p.attackTimer=duration;p.attackElapsed=0;
    p.attackReleaseAt=releaseAt;p.attackSerial++;p.attackReleased=false;p.attackQueued=false;
    p.attackFacing={...p.facing};p.blocking=false;p.parryTimer=0;
    this._setAnim(kind==='sword'?'attack':'cast');
    this._emit('attack_start',p,{kind,serial:p.attackSerial,releaseAt,duration,classId:this.state.classId});
  }

  _updatePlayer(dt, input) {
    const p = this.state.player;
    p.animTime = (p.animTime + dt) % 1000;
    for (const key of ['invulnerable','comboWindow','coyote','jumpBuffer','hurtTimer','parryTimer','furyTimer','wardTimer']) p[key] = Math.max(0,p[key]-dt);
    for (const key of ['dash','special','lightning']) p.cooldowns[key] = Math.max(0,p.cooldowns[key]-dt);
    p.energy = Math.min(p.maxEnergy,p.energy + dt * (p.blocking ? 3 : 13));
    if (p.onGround) p.coyote = .11;
    if (p.shadow) {
      p.shadowEssence = Math.max(0,p.shadowEssence - 16 * dt);
      p.hp=Math.min(p.maxHp,p.hp+2*dt);
      if (p.shadowEssence <= EPS) { p.shadow = false; this._emit('shadow_empty'); }
    }else p.shadowEssence=Math.min(p.maxShadowEssence,p.shadowEssence+6*dt);
    if (input.pointerActive) {
      if (Math.hypot(input.aimX-p.x,input.aimY-p.y)>4) p.facing = direction(input.aimX-p.x,input.aimY-p.y,p.facing);
    } else if (Math.hypot(input.moveX,input.moveY)>.08) {
      p.facing = direction(input.moveX,input.moveY,p.facing);
    }
    if(p.attackTimer>0 && !p.attackReleased)
      p.attackFacing=turnTowards(p.attackFacing,p.facing,STEERING.attackTurnRate*dt);
    if (input.healPressed && p.potions > 0 && p.hp < p.maxHp) {
      p.potions--; p.hp = Math.min(p.maxHp,p.hp+p.maxHp*(this._has('potion_master')?.6:.45));
      p.energy = Math.min(p.maxEnergy,p.energy+20);
      this._emit('heal'); this._effect('heal',p,65,.7,p.facing,'#9ff4bf');
    }
    if (input.shadowPressed) {
      if (p.shadow) { p.shadow = false; this._emit('shadow',p,{active:false}); }
      else if (p.shadowEssence >= 5) { p.shadow = true; this._emit('shadow',p,{active:true}); }
      else this._emit('denied',p,{message:'A Sombra precisa de essência. Derrote adversários.'});
    }
    if (input.jumpPressed) p.jumpBuffer = .14;
    if (input.ultimatePressed) this._startFury();
    if (input.dashPressed && p.cooldowns.dash<=0) {
      p.dashDirection = Math.hypot(input.moveX,input.moveY)>.05 ? direction(input.moveX,input.moveY) : {...p.facing};
      p.dashOrigin={...p.dashDirection};p.facing = {...p.dashDirection}; p.dashTimer = .14;
      p.dashBlastPending=this._has('explosive_dash');
      p.cooldowns.dash = this._has('fleetfoot') ? .44 : .65;
      p.invulnerable = Math.max(p.invulnerable,.18);
      this._cancelAttack();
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
      else if (p.attackKind==='sword' && (input.attackPressed || p.attackTimer<.15)) p.attackQueued = true;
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
      const speed = 265 * getClassDefinition(this.state.classId).speedMult*(1+amuletMod(this.state,'speed'))*
        (this.state.architectArtifact?1.3:1)*(this._has('fleetfoot') ? 1.1 : 1) * (p.blocking ? .48 : p.attackTimer>0 ? .83 : 1);
      dx = input.moveX*speed*dt; dy = input.moveY*speed*dt;
    }
    this._moveBody(p,dx,dy);
    if(p.dashTimer===0&&p.dashBlastPending){p.dashBlastPending=false;this._areaAttack(p,24*this._damageMultiplier(true),95,'dash_blast');}
    this._height(p,dt,true);
    if (this.state.status==='dead') return;
    if (p.attackTimer>0) {
      p.attackElapsed += dt;
      p.attackTimer = Math.max(0,p.attackTimer-dt);
      if(!p.attackReleased && p.attackElapsed+EPS>=p.attackReleaseAt){
        if(p.attackKind==='sword')this._releaseSword();
        else this._releaseCast();
      }
      if (p.attackTimer<=0 && p.attackQueued) { p.attackQueued=false; this._startAttack(); }
    }
    this._setAnim(p.dashTimer>0 ? 'dash' : p.attackTimer>0 ? (['special','lightning','ultimate'].includes(p.attackKind)?'cast':'attack') : p.hurtTimer>0 ? 'hurt' : !p.onGround ? 'jump' : p.blocking ? 'guard' : Math.hypot(dx,dy)>.02 ? 'run' : 'idle');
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
    if(prop.type==='ward'){this._syncGates();this._publishMission(prop);}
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

  _updateHazards(dt) {
    const s=this.state;
    for(const hazard of s.hazards){
      if(!hazard.oneShot&&getRoomDefinition(s).mission.kind==='valves'&&s.mission.echoRecovered){
        hazard.state='idle';hazard.timer=hazard.period;hazard.triggered=false;continue;
      }
      hazard.timer=Math.max(0,hazard.timer-dt);
      if(hazard.timer>EPS)continue;
      if(hazard.state==='idle'){
        hazard.state='warning';hazard.timer=hazard.windup;hazard.triggered=false;
        this._emit('hazard_warning',hazard,{radius:hazard.radius,duration:hazard.windup,color:hazard.color});
      }else if(hazard.state==='warning'){
        hazard.state='active';hazard.timer=hazard.activeDuration;hazard.triggered=true;
        this._emit('hazard_impact',hazard,{radius:hazard.radius,color:hazard.color});
        this._effect('fall_impact',hazard,hazard.radius,.4,{x:0,y:1},hazard.color);
        for(const e of s.enemies)if(!e.dead&&dist(e,hazard)<=hazard.radius&&Math.abs(e.z-hazard.z)<=65)
          this._damageEnemy(e,hazard.enemyDamage,hazard,'hazard');
        if(dist(s.player,hazard)<=hazard.radius&&Math.abs(s.player.z-hazard.z)<=65)
          this._damagePlayer(hazard.damage,hazard,'hazard');
      }else if(hazard.oneShot){hazard.timer=0;}
      else {hazard.state='idle';hazard.timer=hazard.period;hazard.triggered=false;}
      if(s.status!=='playing')break;
    }
    s.hazards=s.hazards.filter(h=>!(h.oneShot&&h.state==='active'&&h.timer===0));
  }

  _markHazard(at,radius,damage,sourceId=0,color='#ff9eab',windup=.85,{type='boss',role=null}={}) {
    const floor=floorAt(at.x,at.y);if(floor===null)return;
    const id=this._nextId++;
    this.state.hazards.push({id,key:`mark_${id}`,type,x:at.x,y:at.y,z:floor,radius,damage,role,
      enemyDamage:type==='enemy'?0:damage*1.7,color,state:'warning',timer:windup,period:0,windup,activeDuration:.2,sourceId,
      bossId:this.state.enemies.find(e=>e.id===sourceId)?.bossId??null,oneShot:true,triggered:false});
    this.state.hazards=this.state.hazards.slice(-48);
    this._emit('hazard_warning',at,{radius,duration:windup,color,role,sourceId});
  }

  _damageMultiplier(power=false) {
    const s=this.state,p=s.player,cfg=getClassDefinition(s.classId);
    return (power?cfg.powerMult:cfg.damageMult)*(1+s.upgrades.power*.06)*(power?1+amuletMod(s,'power'):1)*
      (p.furyTimer>0?1.45:1)*(this._has('last_stand')&&p.hp<p.maxHp*.3?1.15:1);
  }

  _gainFury(amount) {
    const p=this.state.player;if(p.furyTimer>0||p.pendingFury>0)return;
    p.fury=Math.min(p.maxFury,p.fury+amount*(this._has('fury_flow')?1.35:1)*(1+amuletMod(this.state,'fury')));
  }

  _startFury() {
    const p=this.state.player;
    if(p.attackTimer>0||p.dashTimer>0)return false;
    if(p.fury<p.maxFury||p.furyTimer>0){this._emit('denied',p,{message:'A Fúria precisa estar completa.'});return false;}
    p.pendingFury=p.maxFury;p.fury-=p.maxFury;p.pendingCost=0;
    this._beginAction('ultimate',.52,.24);return true;
  }

  _releaseCast() {
    const p=this.state.player,cfg=getClassDefinition(this.state.classId);
    if(p.attackReleased||p.attackTimer<0||!['special','lightning','ultimate'].includes(p.attackKind))return;
    p.attackReleased=true;p.pendingCost=0;p.pendingFury=0;
    if(p.attackKind==='special'){
      this._castSpecial(1);if(this._has('double_cast'))this._castSpecial(.45);
      this._emit('special',p,{facing:p.attackFacing,classId:cfg.id,ability:cfg.special.id,serial:p.attackSerial});
    }else if(p.attackKind==='lightning')this._castLightning();
    else {
      p.furyTimer=this._has('fury_flow')?8:6;
      this._emit('fury',p,{duration:p.furyTimer,classId:cfg.id,serial:p.attackSerial});
      this._effect('fury',p,110,.7,p.attackFacing,cfg.color);
    }
  }

  _areaAttack(at,damage,radius,kind,{stun=0,burn=0,drain=false,cone=null,facing=this.state.player.facing,blockers=null}={}) {
    const obstacles=blockers??this.state.props.filter(solidProp).map(p=>({...p}));
    const from={x:at.x,y:at.y,z:at.z+40};
    const eligible=target=>{
      const toward=direction(target.x-at.x,target.y-at.y,facing);
      return dist(at,target)<=radius+target.radius&&Math.abs(at.z-target.z)<=70&&
        (cone===null||toward.x*facing.x+toward.y*facing.y>=cone)&&
        this._obstruction(from,{x:target.x,y:target.y,z:target.z+40},2,obstacles,target.id)===null;
    };
    for(const prop of this.state.props)if(prop.state==='intact'&&eligible(prop))this._damageProp(prop,damage,at,kind);
    for(const enemy of this.state.enemies)if(!enemy.dead&&eligible(enemy)){
      const dealt=this._damageEnemy(enemy,damage,at,kind);
      if(dealt>0){if(this._has('frost_bite'))enemy.slowTimer=Math.max(enemy.slowTimer,2);if(stun&&!enemy.dead&&!enemy.bossId)this._enemyState(enemy,'stunned',stun);if(burn)enemy.burnTimer=Math.max(enemy.burnTimer,burn);
        if(drain)this.state.player.hp=Math.min(this.state.player.maxHp,this.state.player.hp+dealt*.12);}
    }
    this._effect(kind,at,radius,.45,facing,getClassDefinition(this.state.classId).color);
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
    if(p.attackTimer>0||p.dashTimer>0)return false;
    p.combo=p.comboWindow>0?p.combo%3+1:1;p.comboWindow=1.05;
    p.pendingCost=0;p.pendingFury=0;
    this._beginAction('sword',[0,.32,.36,.45][p.combo],[0,.09,.11,.15][p.combo]);
    this._emit('attack',p,{combo:p.combo,facing:p.attackFacing,classId:this.state.classId,weapon:p.weapon,serial:p.attackSerial});return true;
  }

  _releaseSword() {
    const p=this.state.player,hitIds=[],range=[0,116,126,145][p.combo];
    p.attackReleased=true;
    const cfg=getClassDefinition(this.state.classId);
    if(['ranger','mage','warlock'].includes(cfg.id)){
      const type=cfg.id==='ranger'?'arrow':'orb',element=cfg.id==='ranger'?'nature':cfg.id==='mage'?'astral':'shadow';
      this._playerShot(type,[0,21,25,33][p.combo]*this._damageMultiplier(false)*(p.shadow?1.25:1),cfg.id==='ranger'?8:17,p.attackFacing,
        {speed:cfg.id==='ranger'?920:620,lifetime:1.1,element,piercing:p.combo===3,drain:cfg.id==='warlock'});
      this._emit('wave',p,{special:false,radius:17,facing:p.attackFacing,element,classId:cfg.id});return;
    }
    const dotLimit=[0,.40,.25,-.05][p.combo];
    const damage=[0,21,25,33][p.combo]*(this._has('keen_edge')?1.3:1)*(p.shadow?1.25:1)*this._damageMultiplier(false);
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
    this._wave([0,14,17,24][p.combo],[0,25,30,40][p.combo],p.attackFacing,false,hitIds,barrierIds,{element:cfg.id==='demon'?'fire':cfg.id==='tank'?'gold':'cyan'});
    if(hitIds.length)this._emit('sword_hit',p,{count:hitIds.length,combo:p.combo});
  }

  _startSpecial() {
    const p=this.state.player,cfg=getClassDefinition(this.state.classId),cost=this._has('keen_edge')?25:cfg.special.cost;
    if(p.attackTimer>0||p.dashTimer>0)return false;
    if(p.cooldowns.special>0||p.energy<cost){this._emit('denied',p,{message:'O especial precisa de energia e recarga.'});return false;}
    p.energy-=cost;p.pendingCost=cost;p.pendingFury=0;
    p.cooldowns.special=cfg.special.cooldown*(this._has('quicksilver')?.8:1);
    this._beginAction('special',.44,.16);return true;
  }

  _castSpecial(strength) {
    const p=this.state.player,cfg=getClassDefinition(this.state.classId),power=this._damageMultiplier(true)*strength*(p.shadow?1.25:1);
    if(cfg.id==='tank')this._areaAttack(p,64*power,150,'earth_shatter',{stun:.65});
    else if(cfg.id==='demon')this._areaAttack(p,64*power,155,'infernal_burst',{burn:4});
    else if(cfg.id==='ranger')for(const angle of [-.36,-.18,0,.18,.36])this._playerShot('arrow',24*power,9,this._rotate(p.attackFacing,angle),{speed:950,lifetime:1.1,element:'nature',special:true});
    else if(cfg.id==='mage')for(let i=0;i<8;i++)this._playerShot('orb',28*power,22,this._rotate(p.attackFacing,i*TAU/8),{speed:520,lifetime:1.3,element:'astral',special:true,piercing:true});
    else this._wave(cfg.id==='warlock'?50:54,76,p.attackFacing,true,[],[],{strength,drain:cfg.id==='warlock',element:cfg.id==='warlock'?'shadow':'cyan'});
  }

  _rotate(facing,angle) {const c=Math.cos(angle),s=Math.sin(angle);return {x:facing.x*c-facing.y*s,y:facing.x*s+facing.y*c};}

  _playerShot(type,damage,radius,facing,options={}) {
    const p=this.state.player,cfg=getClassDefinition(this.state.classId),speed=options.speed??720;
    const range=(this._has('arcane_reach')?1.35:1)*(this.state.architectArtifact?1.8:1);
    const projectile={id:this._nextId++,type,owner:'player',x:p.x+facing.x*20,y:p.y+facing.y*20,z:p.z+42,
      vx:facing.x*speed,vy:facing.y*speed,vz:0,ttl:(options.lifetime??.88)*range,damage,radius,heightRadius:options.heightRadius??20,
      hitIds:[],barrierIds:[],special:false,combo:p.combo,sourceId:0,classId:cfg.id,element:'cyan',color:cfg.color,
      piercing:type==='wave',drain:false,burn:0,bleed:0,slow:0,explosiveRadius:0,
      ricochetRemaining:this._has('ricochet')?1:0,...options};
    // Lifetime in options is declarative; ttl has already applied range modifiers.
    delete projectile.speed;delete projectile.lifetime;
    this.state.projectiles.push(projectile);return projectile;
  }

  _wave(damage,radius,facing,special,hitIds,barrierIds=[],options={}) {
    const p=this.state.player,scale=this._has('cyan_surge')?1.25:1;
    const projectile=this._playerShot('wave',damage*scale*(p.shadow?1.25:1)*this._damageMultiplier(true)*(options.strength??1),radius*scale,facing,
      {speed:special?750:720,lifetime:special?1.35:.88,heightRadius:special?48:25,special,hitIds:[...hitIds],barrierIds:[...barrierIds],
        drain:options.drain??false,element:options.element??'cyan',piercing:true});
    projectile.z=p.z+40;
    this._emit('wave',p,{special,radius:projectile.radius,facing,element:projectile.element,classId:this.state.classId});
  }

  _startLightning() {
    const p=this.state.player,cfg=getClassDefinition(this.state.classId);
    if(p.attackTimer>0||p.dashTimer>0)return false;
    if(p.cooldowns.lightning>0||p.energy<cfg.secondary.cost){this._emit('denied',p,{message:'A habilidade precisa de energia e recarga.'});return false;}
    p.energy-=cfg.secondary.cost;p.pendingCost=cfg.secondary.cost;p.pendingFury=0;
    p.cooldowns.lightning=cfg.secondary.cooldown*(this._has('quicksilver')?.8:1);
    this._beginAction('lightning',.32,.10);return true;
  }

  _castLightning() {
    const p=this.state.player,cfg=getClassDefinition(this.state.classId),power=this._damageMultiplier(true)*(p.shadow?1.25:1);
    const facing=p.attackFacing,boost=this._has('chain_master')?1.2:1;
    if(cfg.id==='tank'){p.wardTimer=1.2;this._areaAttack(p,42*power*boost,145,'shield_burst',{cone:.1,stun:.5,facing});}
    else if(cfg.id==='ranger')this._playerShot('arrow',58*power*boost,12,facing,{speed:1100,lifetime:1.2,piercing:true,element:'nature',special:true});
    else if(cfg.id==='mage')this._playerShot('orb',48*power*boost,22,facing,{speed:700,lifetime:1.2,slow:3,element:'frost',special:true});
    else if(cfg.id==='demon')this._playerShot('orb',38*power*boost,18,facing,{speed:760,lifetime:1.1,burn:4,explosiveRadius:90,element:'fire',special:true});
    else this._playerShot('lightning',(cfg.id==='warlock'?30:LIGHTNING.damage)*power,LIGHTNING.radius,facing,
      {speed:LIGHTNING.speed,lifetime:LIGHTNING.lifetime,heightRadius:LIGHTNING.heightRadius,chainRemaining:this._has('chain_master')?2:1,chainRange:LIGHTNING.chainRange,
        element:cfg.id==='warlock'?'shadow':'cyan',bleed:cfg.id==='warlock'?3:0,drain:cfg.id==='warlock'});
    this._emit('lightning',p,{facing,damage:LIGHTNING.damage,radius:LIGHTNING.radius,classId:cfg.id,ability:cfg.secondary.id});this._setAnim('cast');
  }

  _chainLightning(projectile,first) {
    let previous=first;
    while(projectile.chainRemaining>0){
      projectile.chainRemaining--;
      const from={x:previous.x,y:previous.y,z:previous.z+42};
      const candidates=this.state.enemies.filter(e=>!e.dead&&!projectile.hitIds.includes(e.id)&&
        dist(previous,e)<=projectile.chainRange&&Math.abs(previous.z-e.z)<=76&&
        this._obstruction(from,{x:e.x,y:e.y,z:e.z+42},2)===null).sort((a,b)=>dist(previous,a)-dist(previous,b)||a.id-b.id);
      const target=candidates[0];if(!target)return;
      const to={x:target.x,y:target.y,z:target.z+42};projectile.hitIds.push(target.id);
      this._hitProjectileEnemy(projectile,target,from,projectile.damage*LIGHTNING.chainMultiplier);
      this._effect('lightning_chain',from,0,.18,direction(to.x-from.x,to.y-from.y),projectile.color??'#b5eaff',{to});
      this._emit('lightning_chain',from,{from,to,enemyId:target.id,damage:projectile.damage*LIGHTNING.chainMultiplier});previous=target;
    }
  }

  _hitProjectileEnemy(projectile,enemy,source,amount=projectile.damage) {
    const dealt=this._damageEnemy(enemy,amount,source,projectile.type);
    if(dealt<=0)return;
    if(projectile.slow||this._has('frost_bite'))enemy.slowTimer=Math.max(enemy.slowTimer,projectile.slow||2);
    if(projectile.burn)enemy.burnTimer=Math.max(enemy.burnTimer,projectile.burn);
    if(projectile.bleed)enemy.bleedTimer=Math.max(enemy.bleedTimer,projectile.bleed);
    if(projectile.drain)this.state.player.hp=Math.min(this.state.player.maxHp,this.state.player.hp+dealt*.12);
  }

  _ricochet(projectile,first) {
    if(!(projectile.ricochetRemaining>0))return;
    projectile.ricochetRemaining=0;
    const from={x:first.x,y:first.y,z:first.z+42};
    const target=this.state.enemies.filter(e=>!e.dead&&!projectile.hitIds.includes(e.id)&&dist(first,e)<=210&&Math.abs(first.z-e.z)<70&&
      !this._obstruction(from,{x:e.x,y:e.y,z:e.z+42},3)).sort((a,b)=>dist(first,a)-dist(first,b))[0];
    if(!target)return;
    const heading=direction(target.x-first.x,target.y-first.y),hitIds=[...projectile.hitIds];
    projectile.hitIds.push(target.id);
    this.state.projectiles.push({...copy(projectile),id:this._nextId++,type:'arrow',x:from.x,y:from.y,z:from.z,
      vx:heading.x*800,vy:heading.y*800,vz:0,ttl:.4,damage:projectile.damage*.55,radius:8,heightRadius:12,hitIds,barrierIds:[],
      piercing:false,ricochetRemaining:0,chainRemaining:0,explosiveRadius:0});
    this._emit('ricochet',from,{to:{x:target.x,y:target.y,z:target.z+42}});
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

  _enemyState(e,state,timer=0) {
    if(e.state!==state)e.animTime=0;
    if(e.role==='cantor'&&['stunned','dead'].includes(state))this._clearSupportFrom(e.id);
    e.state=state;e.timer=timer;
  }

  _clearSupportFrom(sourceId) {
    for(const ally of this.state.enemies)if(ally.supportSourceId===sourceId){
      ally.supportShield=0;ally.supportTimer=0;ally.supportSourceId=0;
      this._emit('ward_broken',ally,{enemyId:ally.id,sourceId});
    }
  }

  _supportCandidate(e) {
    const role=ENEMY_ROLES.cantor;
    if(this.state.enemies.some(a=>!a.dead&&a.supportSourceId===e.id&&a.supportTimer>0))return null;
    return this.state.enemies.filter(a=>a!==e&&!a.dead&&a.role!=='cantor'&&a.supportShield<=0&&
      dist(e,a)<=role.range&&Math.abs(e.z-a.z)<=65&&
      !this._obstruction({x:e.x,y:e.y,z:e.z+42},{x:a.x,y:a.y,z:a.z+42},2))
      .sort((a,b)=>Number(b.type==='brute')-Number(a.type==='brute')||dist(e,a)-dist(e,b)||a.id-b.id)[0]??null;
  }

  _windup(e,kind,target=this.state.player) {
    const cfg=STATS[e.type],role=ENEMY_ROLES[e.role];
    e.attackKind=kind;e.attackTarget={x:target.x,y:target.y,z:kind==='hex'?(floorAt(target.x,target.y)??target.z):target.z};
    e.attackDirection=direction(target.x-e.x,target.y-e.y,e.facing);e.facing={...e.attackDirection};e.attackReleased=false;
    const base=['charge','hex','ward'].includes(kind)?role.windup:cfg.windup;
    const duration=base*(e.type==='warden'&&e.phase===2?.82:1)*(1-this.state.corruption*.025);
    e.attackWindup=duration;e.attackRange=kind==='charge'?role.range:kind==='ward'?role.range:cfg.range;
    e.attackRadius=kind==='hex'?role.radius:kind==='charge'?e.radius+this.state.player.radius:kind==='ward'?0:kind==='bolt'?9:['fan','radial','void_ring','veil_cross'].includes(kind)?14:cfg.range;
    if(kind==='ward')e.wardTargetId=target.id;
    this._enemyState(e,'windup',duration);
    this._emit('telegraph',e,{enemyId:e.id,enemyType:e.type,role:e.role,kind,duration,target:e.attackTarget,
      facing:e.attackDirection,range:e.attackRange,radius:e.attackRadius});
    this._effect('telegraph',e,Math.min(e.attackRadius||cfg.range,160),duration,e.attackDirection,role.color);
  }

  _chargeStep(e,dt) {
    const role=ENEMY_ROLES.charger,p=this.state.player;
    const distance=Math.min(e.chargeRemaining,role.speed*dt),from={x:e.x,y:e.y,z:e.z};
    const to={x:e.x+e.attackDirection.x*distance,y:e.y+e.attackDirection.y*distance,z:e.z};
    // A charge uses a straight swept lane. It cannot slide around a pillar or
    // follow the hero after its warning. Stop before the first solid contact.
    let stop=1;
    for(const prop of this.state.props)if(solidProp(prop)){
      const t=segmentCylinderHit(from,to,prop,e.radius+prop.radius,prop.z-72,prop.z+prop.height-2);
      if(t!==null)stop=Math.min(stop,Math.max(0,t-.002));
    }
    const checks=Math.max(1,Math.ceil(distance/5));
    for(let i=1;i<=checks;i++){
      const t=i/checks,x=from.x+(to.x-from.x)*t,y=from.y+(to.y-from.y)*t,floor=floorAt(x,y);
      if(x<WORLD.bounds.minX+e.radius||x>WORLD.bounds.maxX-e.radius||y>WORLD.bounds.maxY-e.radius||floor===null||Math.abs(floor-e.z)>STEP_HEIGHT){stop=Math.min(stop,(i-1)/checks);break;}
    }
    to.x=from.x+(to.x-from.x)*stop;to.y=from.y+(to.y-from.y)*stop;
    if(!e.chargeHit){
      const hit=segmentCylinderHit(from,to,p,e.radius+p.radius,p.z-64,p.z+64);
      if(hit!==null){e.chargeHit=true;this._damagePlayer(this._enemyDamage(e),e,'charge');}
    }
    // A perfect parry can change the state while applying the contact.
    if(e.state!=='attack')return;
    e.x=to.x;e.y=to.y;e.chargeRemaining=Math.max(0,e.chargeRemaining-distance*stop);
    if(stop<1-EPS||e.chargeRemaining<=EPS)e.timer=0;
  }

  _updateEnemy(e,dt) {
    e.animTime=(e.animTime+dt)%1000;e.hurtTimer=Math.max(0,e.hurtTimer-dt);
    if(e.dead){e.timer=Math.max(0,e.timer-dt);return;}
    const cfg=STATS[e.type],p=this.state.player;
    if(e.supportShield>0){
      const source=this.state.enemies.find(a=>a.id===e.supportSourceId&&!a.dead&&a.role==='cantor');
      e.supportTimer=Math.max(0,e.supportTimer-dt);
      if(!source||e.supportTimer<=EPS){e.supportShield=0;e.supportTimer=0;e.supportSourceId=0;}
    }
    for(const [key,dps] of [['bleedTimer',6],['burnTimer',4]])if(e[key]>0){
      const active=Math.min(dt,e[key]);e[key]=Math.max(0,e[key]-dt);this._damageEnemy(e,dps*active,p,'status');
      if(e.dead)return;
    }
    e.slowTimer=Math.max(0,e.slowTimer-dt);
    const speed=cfg.speed*(e.slowTimer>0?.7:1)*(1+this.state.corruption*.025);
    if(e.type==='warden' && e.hp<=e.maxHp*.5 && e.phase===1){
      e.phase=2;this._emit('telegraph',e,{enemyId:e.id,kind:'phase',duration:.8});
      this._effect('phase',e,125,.8,e.facing,'#bba2ff');
    }
    this._height(e,dt);
    if(e.state==='windup'){
      e.timer=Math.max(0,e.timer-dt);
      if(e.timer<=EPS){this._enemyState(e,'attack',e.attackKind==='charge'?ENEMY_ROLES.charger.duration:.14);this._releaseEnemyAttack(e);}
      return;
    }
    if(e.state==='attack' || e.state==='recover' || e.state==='stunned'){
      if(e.state==='attack'&&e.attackKind==='charge'){
        this._chargeStep(e,Math.min(dt,e.timer));
        if(e.state!=='attack')return;
      }
      e.timer=Math.max(0,e.timer-dt);
      if(e.timer<=0){
        if(e.state==='attack')this._enemyState(e,'recover',(ENEMY_ROLES[e.role].recovery??cfg.recover)*(e.phase===2?.75:1));
        else this._enemyState(e,'approach');
      }
      return;
    }
    e.shield=Math.min(e.maxShield,e.shield+8*dt);
    const distance=dist(e,p),sameHeight=Math.abs(e.z-p.z)<65;
    e.facing=direction(p.x-e.x,p.y-e.y,e.facing);
    if(e.role==='cantor'){
      const ally=this._supportCandidate(e);
      if(ally){this._windup(e,'ward',ally);return;}
    }
    if(e.role==='charger'&&distance>=90&&distance<=360&&sameHeight&&e.onGround&&
      this._obstruction({x:e.x,y:e.y,z:e.z+40},{x:p.x,y:p.y,z:p.z+40},4)===null){this._windup(e,'charge');return;}
    if(e.type==='archer'){
      if(distance<165 && sameHeight){
        this._enemyState(e,'approach');
        this._steer(e,{x:e.x-e.facing.x*130,y:e.y-e.facing.y*130,z:e.z},speed,dt);return;
      }
      const clear=this._obstruction({x:e.x,y:e.y,z:e.z+45},{x:p.x,y:p.y,z:p.z+38},4)===null;
      if(distance<cfg.range && clear){this._windup(e,e.role==='hexer'?'hex':'bolt');return;}
      this._steer(e,p,speed,dt,e.flankSign*50);return;
    }
    if(e.bossId&&distance<650&&this._obstruction({x:e.x,y:e.y,z:e.z+48},{x:p.x,y:p.y,z:p.z+38},4)===null){
      const patterns=e.bossId==='forge_keeper'?['forge_marks','melee','forge_marks']:
        e.bossId==='veil_weaver'?['veil_cross','veil_marks','fan']:
        e.bossId==='rift_sovereign'?['void_ring','forge_marks','veil_cross']:
        e.bossId==='architect'?['architect_marks','void_ring','fan']:
        [e.phase===2?'radial':'fan','melee'];
      let kind=patterns[e.patternIndex++%patterns.length];
      if(kind==='melee'&&(!sameHeight||distance>cfg.range))kind='fan';
      this._windup(e,kind);return;
    }
    if(e.type==='warden' && distance>cfg.range+10){
      const clear=this._obstruction({x:e.x,y:e.y,z:e.z+48},{x:p.x,y:p.y,z:p.z+38},4)===null;
      if(distance<650 && clear){this._windup(e,e.phase===2?'radial':'fan');return;}
    }
    if(distance<cfg.range && sameHeight){this._windup(e,'melee');return;}
    this._enemyState(e,e.type==='brute' && e.shield>0?'guard':e.role==='duelist'&&distance>110?'flank':'approach');
    this._steer(e,p,speed*(e.type==='warden'&&e.phase===2?1.15:1),dt,e.role==='duelist'&&distance>100?e.flankSign*80:0);
  }

  _enemyDamage(e) {return STATS[e.type].damage*(1+getRoomDefinition(this.state).biomeIndex*.08+this.state.corruption*.06);}

  _releaseEnemyAttack(e) {
    if(e.attackReleased || e.dead)return;
    e.attackReleased=true;
    const cfg=STATS[e.type],p=this.state.player;
    if(e.attackKind==='charge'){
      e.chargeRemaining=ENEMY_ROLES.charger.range;e.chargeHit=false;
      this._emit('enemy_attack',e,{enemyId:e.id,role:e.role,kind:'charge',facing:e.attackDirection});return;
    }
    if(e.attackKind==='hex'){
      this._markHazard(e.attackTarget,ENEMY_ROLES.hexer.radius,this._enemyDamage(e),e.id,ENEMY_ROLES.hexer.color,ENEMY_ROLES.hexer.markWindup,{type:'enemy',role:'hexer'});return;
    }
    if(e.attackKind==='ward'){
      const target=this.state.enemies.find(a=>a.id===e.wardTargetId&&!a.dead),role=ENEMY_ROLES.cantor;
      if(target&&target.supportShield<=0&&dist(e,target)<=role.range&&Math.abs(e.z-target.z)<=65&&
        !this._obstruction({x:e.x,y:e.y,z:e.z+42},{x:target.x,y:target.y,z:target.z+42},2)){
        target.supportShield=role.shield;target.supportTimer=role.shieldDuration;target.supportSourceId=e.id;
        const from={x:e.x,y:e.y,z:e.z+42},to={x:target.x,y:target.y,z:target.z+42};
        this._effect('ward_link',from,0,.6,e.attackDirection,role.color,{to});
        this._emit('ward_link',from,{from,to,sourceId:e.id,enemyId:target.id,shield:role.shield,duration:role.shieldDuration});
      }return;
    }
    if(['forge_marks','veil_marks','architect_marks'].includes(e.attackKind)){
      const count=e.phase===2?3:1,base=e.attackTarget,radius=e.attackKind==='veil_marks'?115:85;
      for(let i=0;i<count;i++){
        const angle=TAU*i/Math.max(1,count),offset=i===0?0:125;
        const at={x:base.x+Math.cos(angle)*offset,y:base.y+Math.sin(angle)*offset,z:base.z};
        this._markHazard(at,radius,this._enemyDamage(e),e.id,e.attackKind==='forge_marks'?'#ffad6c':'#c89bff',e.phase===2?.8:1);
      }
      return;
    }
    if(e.attackKind==='void_ring'){
      const count=(e.phase===2?12:8)+(this.state.corruption>=3?2:0);
      for(let i=0;i<count;i++)this._bolt(e,i*TAU/count);return;
    }
    if(e.attackKind==='veil_cross'){
      const angles=e.phase===2?[-.5,-.25,0,.25,.5,Math.PI-.2,Math.PI+.2]:[-.32,0,.32,Math.PI];
      for(const angle of angles)this._bolt(e,angle);return;
    }
    if(e.attackKind==='melee'){
      const toward=direction(p.x-e.x,p.y-e.y,e.attackDirection),cone=e.type==='warden'?-.1:.35;
      this._effect('enemy_slash',e,cfg.range,.26,e.attackDirection,'#ffb57b');
      if(dist(e,p)<=cfg.range+p.radius && Math.abs(e.z-p.z)<65 && toward.x*e.attackDirection.x+toward.y*e.attackDirection.y>cone){
        const block=this._obstruction({x:e.x,y:e.y,z:e.z+40},{x:p.x,y:p.y,z:p.z+40},3);
        if(!block)this._damagePlayer(this._enemyDamage(e),e,e.bossId?'boss':'melee');
        else if(block.prop)this._damageProp(block.prop,this._enemyDamage(e),e,'enemy_melee','enemy');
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
      ttl:2.6,damage:this._enemyDamage(e),radius:e.type==='warden'?14:9,heightRadius:12,
      owner:'enemy',hitIds:[],barrierIds:[],special:false,combo:0,sourceId:e.id,bossId:e.bossId??null};
    this.state.projectiles.push(projectile);this._emit('bolt',e,{enemyId:e.id,facing});
  }

  _updateProjectiles(dt) {
    const s=this.state;
    for(const a of s.projectiles){
      const impactBlockers=s.props.filter(solidProp).map(q=>({...q}));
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
          stopped=contact.blocking || !(a.piercing??a.type==='wave');
        }else if(contact.kind==='enemy'){
          a.hitIds.push(contact.target.id);
          this._hitProjectileEnemy(a,contact.target,{x:impact.x-a.vx*.02,y:impact.y-a.vy*.02,z:impact.z});
          this._ricochet(a,contact.target);
          if(a.type==='lightning'){this._chainLightning(a,contact.target);stopped=true;}
          else if(!(a.piercing??a.type==='wave'))stopped=true;
        }else{
          a.hitIds.push('player');
          this._damagePlayer(a.damage,{id:a.sourceId,bossId:a.bossId??null,x:impact.x-a.vx*.1,y:impact.y-a.vy*.1,z:impact.z},'bolt');stopped=true;
        }
        if(stopped){
          if(a.owner==='player'&&a.explosiveRadius>0)this._areaAttack({x:impact.x,y:impact.y,z:Math.max(0,impact.z-42)},a.damage*.65,a.explosiveRadius,'infernal_burst',{burn:3,blockers:impactBlockers});
          a.x=impact.x;a.y=impact.y;a.z=impact.z;a.ttl=0;break;
        }
      }
      if(!stopped){a.x=to.x;a.y=to.y;a.z=to.z;a.ttl-=dt;}
      if(a.z< -30 || a.z>950)a.ttl=0;
      if(s.status!=='playing')break;
    }
    s.projectiles=s.projectiles.filter(a=>a.ttl>0).slice(-180);
  }

  _damageEnemy(e,amount,source,kind) {
    if(e.dead || amount<=0)return 0;
    if(this._has('executioner')&&e.hp<e.maxHp*.35)amount*=1.2;
    if(e.type==='brute' && kind!=='falling' && e.shield>0 && !['attack','recover','stunned'].includes(e.state)){
      const toSource=direction(source.x-e.x,source.y-e.y,e.facing);
      if(toSource.x*e.facing.x+toSource.y*e.facing.y>.25){
        e.shield=Math.max(0,e.shield-amount*.9);amount*=.28;
        this._emit('block',e,{enemyId:e.id});this._effect('guard',e,40,.25,e.facing,'#edcb85');
        if(e.shield<=0){this._enemyState(e,'stunned',.85);this._emit('guard_break',e,{enemyId:e.id});}
      }
    }
    if(e.supportShield>0){
      const absorbed=Math.min(e.supportShield,amount);e.supportShield-=absorbed;amount-=absorbed;
      this._emit('support_block',e,{enemyId:e.id,sourceId:e.supportSourceId,damage:absorbed});
      if(e.supportShield<=EPS){e.supportShield=0;e.supportTimer=0;e.supportSourceId=0;}
      if(amount<=EPS)return 0;
    }
    const actual=Math.min(e.hp,amount);e.hp=Math.max(0,e.hp-amount);e.hurtTimer=.13;
    if(!['status','hazard','falling'].includes(kind)){
      if(this._has('shadow_bleed')&&this.state.player.shadow)e.bleedTimer=Math.max(e.bleedTimer??0,3);
      if(this._has('ember_edge'))e.burnTimer=Math.max(e.burnTimer??0,3);
      this._gainFury(actual*.18);
    }
    this._emit('enemy_hurt',e,{enemyId:e.id,damage:actual,kind});this._effect('hit',e,24,.22,e.facing);
    if(this._has('lifesteal'))this.state.player.hp=Math.min(this.state.player.maxHp,this.state.player.hp+actual*.08);
    if(e.hp<=0){
      e.dead=true;this._enemyState(e,'dead',.7);
      this.state.kills++;this.state.roomKills++;this.state.waveKills++;
      if(getRoomDefinition(this.state).optional)this.state.optionalKills++;
      const biome=getRoomDefinition(this.state).biomeIndex;
      this.state.essenceEarned+=e.bossId?60+biome*20:4+biome*2;
      const p=this.state.player;
      p.shadowEssence=Math.min(p.maxShadowEssence,p.shadowEssence+9);p.energy=Math.min(p.maxEnergy,p.energy+6);
      this._gainFury(e.bossId?20:5);
      if(this._has('blood_rush'))p.hp=Math.min(p.maxHp,p.hp+4);
      this._emit('enemy_death',e,{enemyId:e.id,enemyType:e.type,bossId:e.bossId,essenceEarned:this.state.essenceEarned});this._effect('death',e,52,.55,e.facing);
    }
    return actual;
  }

  _damagePlayer(amount,source,kind='normal') {
    const p=this.state.player;
    if(p.hp<=0 || p.invulnerable>0)return 0;
    const toward=direction(source.x-p.x,source.y-p.y,p.facing);
    const frontal=toward.x*p.facing.x+toward.y*p.facing.y>.20;
    if(!['fall','falling','hazard'].includes(kind) && p.blocking && frontal){
      if(p.parryTimer>0){
        p.energy=Math.min(p.maxEnergy,p.energy+8);p.invulnerable=.12;
        const enemy=this.state.enemies.find(e=>e.id===source.id);
        if(enemy && !enemy.dead)this._enemyState(enemy,'stunned',.7);
        this._gainFury(12);
        if(this._has('parry_lightning')){
          const enemies=this.state.enemies.filter(e=>!e.dead&&dist(p,e)<=220&&Math.abs(p.z-e.z)<75&&
            !this._obstruction({x:p.x,y:p.y,z:p.z+40},{x:e.x,y:e.y,z:e.z+40},2)).sort((a,b)=>dist(p,a)-dist(p,b)).slice(0,2);
          for(const target of enemies){this._damageEnemy(target,30*this._damageMultiplier(true),p,'parry_lightning');
            this._effect('lightning_chain',{x:p.x,y:p.y,z:p.z+42},0,.18,p.facing,'#b5eaff',{to:{x:target.x,y:target.y,z:target.z+42}});}
        }
        this._emit('parry');this._effect('parry',p,80,.35,p.facing);return 0;
      }
      const cost=amount*.9;
      if(p.energy>=cost){p.energy-=cost;amount*=this.state.classId==='tank'?.12:.18;this._emit('block');this._effect('guard',p,45,.25,p.facing);
        if(this._has('shield_echo'))this._areaAttack(p,18*this._damageMultiplier(true),100,'shield_burst');}
      else {p.energy=0;p.blocking=false;this._emit('guard_break');}
    }
    amount*=p.shadow?.82:1;
    const sourceBoss=source.bossId??this.state.enemies.find(e=>e.id===(source.sourceId??source.id))?.bossId;
    amount*=this.state.architectArtifact&&sourceBoss==='rift_sovereign'?.6:1;
    amount*=1-amuletMod(this.state,'reduction');
    amount*=this._has('resilience')?.88:1;
    amount*=this._has('last_stand')&&p.hp<p.maxHp*.3?.75:1;
    amount*=p.furyTimer>0?.7:1;
    amount*=p.wardTimer>0?.5:1;
    const actual=Math.min(p.hp,amount);p.hp=Math.max(0,p.hp-amount);
    p.invulnerable=.42;p.hurtTimer=.16;
    this._gainFury(actual*.65);
    this._emit('hurt',p,{damage:actual,kind});this._effect('hurt',p,34,.3,p.facing,'#ff8e9e');
    if(p.hp<=0){
      this.state.status='dead';p.shadow=false;this._cancelActions();
      this.state.waveCleared=this.state.wave>0 && this.state.waveKills===this.state.waveEnemyTotal;
      this.state.portalActive=allWavesCleared(this.state) && this.state.mission.sealRestored;
      this.state.message='A Fenda espera por sua próxima tentativa.';this._emit('death');
    }
    return actual;
  }

  _checkWave(dt=0) {
    const s=this.state,room=getRoomDefinition(s);
    if(s.waveCleared){
      if(s.wave<room.enemyCounts.length&&s.status==='playing'&&!s.blessingContext){
        s.waveTransitionTimer=Math.max(0,s.waveTransitionTimer-dt);
        if(s.waveTransitionTimer<=EPS)this._spawnWave(s.wave+1);
      }
      return;
    }
    if(s.wave===0||s.enemies.some(e=>!e.dead))return;
    s.waveCleared=true;
    if(s.wave===room.enemyCounts.length){this._publishMission();return;}
    const p=s.player,before={hp:p.hp,energy:p.energy};
    p.hp=Math.min(p.maxHp,p.hp+12);p.energy=Math.min(p.maxEnergy,p.energy+30);
    // Clear outgoing shots once, as the old wave-modal transition did.
    s.projectiles=[];p.attackQueued=false;s.waveTransitionTimer=WAVE_BREATHER;
    s.message=`${room.encounters[s.wave].title} se aproxima.`;
    this._emit('wave_cleared',p,{wave:s.wave,nextWave:s.wave+1,duration:WAVE_BREATHER,
      recovery:{hp:p.hp-before.hp,energy:p.energy-before.energy}});
    if(s.wave===1&&s.roomIndex===0)this._publishMission(MISSION.targets.echo,'O Eco do Vigia despertou junto à parede oeste.');
  }
}
