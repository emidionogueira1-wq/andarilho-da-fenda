import { Dungeon, WORLD, floorAt } from './engine.mjs';
import { InputController } from './input.mjs';
import { RiftAudio } from './audio.mjs';

const VERSION = '0.3.0-2d';
const SAVE_KEY = 'andarilho_fenda_2d_v1';
const AUDIO_KEY = 'andarilho.2d.audio.v1';
const $ = id => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d', { alpha: false });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;
const art = {};
let sprites, input, audio;
let game = new Dungeon();
let loaded = false, inGame = false, overlay = '', returnOverlay = '';
let saved = null, saveFailed = false, savedAt = 0;
let w = 1, h = 1, dpr = 1;
const camera = { x: 0, y: 0, scale: 1 };
let last = performance.now(), clock = 0, shake = 0;
let particles = [], numbers = [], ghosts = [], lastGhost = 0;
let toastUntil = 0, subtitleUntil = 0;
let cachedStatus = '', rewardKey = '', hudTick = 0;
let bootError = '';

function show(id, visible) { const node = $(id); if (node) node.hidden = !visible; }
function toast(message, seconds = 3.5) {
  const node = $('toast'); if (!node) return;
  node.textContent = message; node.hidden = false; toastUntil = clock + seconds;
}
function subtitle(text, seconds = 5) {
  const node = $('subtitle'); if (!node) return;
  node.textContent = text; node.hidden = false; subtitleUntil = clock + seconds;
}
function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    const probe = new Dungeon({ saved: value });
    if (!probe.restored || ['ready', 'won', 'dead'].includes(probe.state.status)) return null;
    return value;
  } catch { return null; }
}
function persist() {
  if (!inGame || !['playing', 'paused', 'blessing'].includes(game.state.status)) return;
  try {
    const value = game.serialize();
    localStorage.setItem(SAVE_KEY, JSON.stringify(value));
    saved = value; savedAt = clock;
  } catch {
    if (!saveFailed) toast('O navegador não permitiu salvar. Você pode continuar esta partida.', 7);
    saveFailed = true;
  }
}
function forgetSave() {
  saved = null;
  try { localStorage.removeItem(SAVE_KEY); } catch {}
}
function updateContinue() {
  const b = $('continue-button'); if (!b) return;
  b.hidden = !saved;
  b.disabled = !loaded || !saved;
}

function resize() {
  w = innerWidth; h = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  camera.scale = Math.max(w / WORLD.width, h / WORLD.height);
  updateCamera(1, true);
}
function updateCamera(dt, snap = false) {
  const s = camera.scale;
  const p = game.state.player;
  const targetX = clamp(w * .5 - p.x * s, Math.min(0, w - WORLD.width * s), 0);
  const targetY = clamp(h * .62 - (p.y - Math.min(p.z, 70)) * s, Math.min(0, h - WORLD.height * s), 0);
  const f = snap ? 1 : 1 - Math.exp(-6 * dt);
  camera.x += (targetX - camera.x) * f;
  camera.y += (targetY - camera.y) * f;
}
function toWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return { x: (clientX - rect.left - camera.x) / camera.scale,
    y: (clientY - rect.top - camera.y) / camera.scale + game.state.player.z + 45 };
}

function imageLoad(name, url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { art[name] = img; resolve(img); };
    img.onerror = () => reject(new Error(`Não foi possível carregar a arte: ${name}.`));
    img.src = url;
  });
}

function closePanels() {
  ['pause-panel','controls-panel','settings-panel','blessing-panel','result-panel'].forEach(id => show(id, false));
  overlay = '';
}
function focusCanvas() { input?.clear(); canvas.focus({ preventScroll: true }); }
function openPanel(name) {
  returnOverlay = inGame ? (game.state.status === 'paused' ? 'pause' : '') : 'title';
  if (inGame && game.state.status === 'playing') game.pause();
  closePanels(); overlay = name; show(`${name}-panel`, true);
  const button = $(`${name}-panel`)?.querySelector('button,input'); button?.focus({ preventScroll: true });
  input?.clear();
}
function closeAuxiliary() {
  const target = returnOverlay; closePanels();
  if (!inGame) return;
  if (target === 'pause') { overlay = 'pause'; show('pause-panel', true); $('resume-button')?.focus(); }
  else { game.resume(); focusCanvas(); }
}
function togglePause() {
  if (!inGame) {
    if (overlay === 'controls' || overlay === 'settings') closeAuxiliary();
    return;
  }
  if (overlay === 'controls' || overlay === 'settings') { closeAuxiliary(); return; }
  if (game.state.status === 'playing') {
    game.pause(); persist(); overlay = 'pause'; show('pause-panel', true); $('resume-button')?.focus();
  } else if (game.state.status === 'paused') { closePanels(); game.resume(); focusCanvas(); }
}
async function activateAudio() {
  try {
    audio.setActive(true);
    const enabled = await audio.unlock();
    if (!enabled) toast('Clique em “Ativar som” para iniciar o áudio.', 6);
  } catch { toast('Clique em “Ativar som” para iniciar o áudio.', 6); }
}
function begin(continuing = false) {
  if (!loaded) { toast(bootError || 'A arte ainda está carregando. Aguarde um instante.'); return; }
  activateAudio();
  game = new Dungeon({ seed: 0xF3DA, saved: continuing ? saved : null });
  if (!continuing) forgetSave();
  closePanels(); inGame = true; cachedStatus = ''; rewardKey = '';
  particles = []; ghosts = []; numbers = []; shake = 0;
  show('title-screen', false); show('hud', true); show('test-tools', true);
  game.start(); updateCamera(1, true); focusCanvas();
  window.__andarilhoReady = true;
  subtitle(continuing ? 'A Fenda se lembra. Sua incursão continua.' : 'Mavi vemi. Navo zavu.\nRecorde suas origens. Escolha seu caminho.', 5);
  if (!continuing) toast('J: corte e onda mágica · Espaço: pulo duplo · Shift: esquiva', 7);
  persist();
}
function titleScreen() {
  if (inGame) { game.pause(); persist(); }
  inGame = false; closePanels(); cachedStatus = '';
  show('title-screen', true); show('hud', false); show('test-tools', $('record-stop')?.hidden === false);
  show('subtitle', false); show('toast', false);
  audio?.setIntensity?.(0); updateContinue(); $('start-button')?.focus();
}

function bindUI() {
  $('start-button')?.addEventListener('click', () => begin(false));
  $('continue-button')?.addEventListener('click', () => begin(true));
  $('controls-button')?.addEventListener('click', () => { activateAudio(); openPanel('controls'); });
  $('settings-button')?.addEventListener('click', () => { activateAudio(); openPanel('settings'); });
  $('close-controls')?.addEventListener('click', closeAuxiliary);
  $('close-settings')?.addEventListener('click', closeAuxiliary);
  $('resume-button')?.addEventListener('click', () => { closePanels(); game.resume(); activateAudio(); focusCanvas(); });
  $('restart-button')?.addEventListener('click', () => begin(false));
  $('menu-button')?.addEventListener('click', titleScreen);
  $('retry-button')?.addEventListener('click', () => begin(false));
  $('result-menu-button')?.addEventListener('click', titleScreen);
  $('pause-button')?.addEventListener('click', togglePause);
  $('pause-settings')?.addEventListener('click', () => openPanel('settings'));
  $('pause-controls')?.addEventListener('click', () => openPanel('controls'));
  $('record-close')?.addEventListener('click', () => { $('record-panel').open = false; });
  $('record-panel')?.addEventListener('toggle', () => {
    if (!$('record-panel').open) return;
    input?.clear();
    if (inGame && game.state.status === 'playing') {
      game.pause(); persist(); overlay = 'pause'; show('pause-panel', true);
    }
  });
  function settingsChanged() {
    const music = Number($('music-volume')?.value ?? .55);
    const sfx = Number($('sfx-volume')?.value ?? .85);
    const muted = Boolean($('mute-audio')?.checked);
    audio.setVolumes(music, sfx, muted);
    try { localStorage.setItem(AUDIO_KEY, JSON.stringify({ music, sfx, muted })); } catch {}
  }
  ['music-volume','sfx-volume','mute-audio'].forEach(id => $(id)?.addEventListener('input', settingsChanged));
  try {
    const value = JSON.parse(localStorage.getItem(AUDIO_KEY) || 'null');
    if (value && Number.isFinite(value.music) && Number.isFinite(value.sfx)) {
      $('music-volume').value = clamp(value.music, 0, 1); $('sfx-volume').value = clamp(value.sfx, 0, 1);
      $('mute-audio').checked = Boolean(value.muted);
    }
  } catch {}
  settingsChanged();
  addEventListener('resize', resize);
  addEventListener('blur', () => {
    input.clear();
    if (inGame && game.state.status === 'playing') { game.pause(); persist(); overlay = 'pause'; show('pause-panel', true); }
  });
  document.addEventListener('visibilitychange', () => {
    // RiftAudio owns visibility/focus suspension and resumption.
    if (document.hidden) { input.clear(); persist(); }
  });
  addEventListener('pagehide', persist);
}

function spawnParticles(x, y, z, color, count = 12, power = 100) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * TAU, speed = power * (.3 + Math.random());
    particles.push({ x, y: y - z - 45, vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 25, life: .2 + Math.random() * .35,
      maxLife: .55, color, size: 1.4 + Math.random() * 3.4 });
  }
  if (particles.length > 320) particles.splice(0, particles.length - 320);
}
const SFX = {
  attack: 'sword', sword_hit: 'hit', wave: 'wave', special: 'magic',
  jump: 'jump', land: 'land', dash: 'dash', block: 'block', parry: 'parry',
  guard_break: 'break', hurt: 'hurt', enemy_hurt: 'hit', enemy_death: 'enemy_death',
  bolt: 'enemy_attack', heal: 'heal', shadow: 'shadow', blessing: 'blessing',
  blessing_chosen: 'blessing', portal_open: 'portal', victory: 'victory', death: 'death',
  telegraph: 'telegraph', denied: 'denied', start: 'portal',
};
function processEvents() {
  for (const e of game.drainEvents()) {
    if (SFX[e.type]) audio?.play(SFX[e.type], { x: e.x });
    if (['enemy_hurt','sword_hit','parry','guard_break'].includes(e.type)) {
      spawnParticles(e.x, e.y, e.z, e.type === 'parry' ? '#ffe7b3' : '#8effeb', e.type === 'parry' ? 28 : 10);
      shake = Math.max(shake, e.type === 'parry' ? 5 : 2.4);
    }
    if (e.type === 'enemy_hurt' && e.damage) numbers.push({ x: e.x, y: e.y-e.z-110, text: Math.ceil(e.damage), life: .7, color: '#eafdf6' });
    if (e.type === 'hurt') { shake = 6; spawnParticles(e.x,e.y,e.z,'#f18b98',12,80); }
    if (e.type === 'enemy_death') spawnParticles(e.x,e.y,e.z,'#a2a9ef',26,140);
    if (e.type === 'heal') { spawnParticles(e.x,e.y,e.z,'#9df7c6',25,65); toast('A vida se recompõe.'); }
    if (e.type === 'shadow') toast(e.active ? 'Sombra invocada: a essência sustenta sua cura.' : 'Sombra recolhida: sua essência se recupera.');
    if (e.type === 'shadow_empty') toast('A Sombra precisa descansar.');
    if (e.type === 'denied') toast(e.message || 'Aguarde a energia se recuperar.', 2);
    if (e.type === 'wave_start') { toast(`Onda ${e.wave} · ${e.count} adversários`, 3); persist(); }
    if (e.type === 'blessing' || e.type === 'blessing_chosen') persist();
    if (e.type === 'portal_open') { toast('A passagem está livre. Suba as escadas e atravesse o portal.', 8); persist(); }
    if (e.type === 'victory' || e.type === 'death') forgetSave();
  }
}

function updateUI() {
  if (!inGame) return;
  const s = game.state, p = s.player;
  if ($('health-fill')) $('health-fill').style.width = `${p.hp / p.maxHp * 100}%`;
  if ($('energy-fill')) $('energy-fill').style.width = `${p.energy / p.maxEnergy * 100}%`;
  if ($('health-text')) $('health-text').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
  if ($('potion-count')) $('potion-count').textContent = `${p.potions}`;
  if ($('wave-text')) $('wave-text').textContent = `Onda ${s.wave || 1} de 3`;
  if ($('objective-text')) $('objective-text').textContent = s.portalActive ? 'Alcance o portal na galeria' : `${Math.max(0,s.waveEnemyTotal-s.waveKills)} adversários na sala`;
  if ($('shadow-fill')) $('shadow-fill').style.width = `${p.shadowEssence / p.maxShadowEssence * 100}%`;
  if ($('shadow-state')) $('shadow-state').textContent = p.shadow ? 'Sombra invocada' : 'Sombra recolhida';
  const skill = $('skill-special'); if (skill) {
    skill.classList.toggle('on-cooldown', p.cooldowns.special > 0);
    const text = skill.querySelector('.cooldown'); if (text) text.textContent = p.cooldowns.special > 0 ? p.cooldowns.special.toFixed(1) : '';
  }
  const dash = $('skill-dash'); if (dash) dash.classList.toggle('on-cooldown', p.cooldowns.dash > 0);
  if (s.status === 'blessing') {
    const key = s.blessingChoices.map(c => c.id).join(',');
    if (rewardKey !== key) {
      rewardKey = key; closePanels(); overlay = 'blessing';
      const target = $('blessing-options'); target.replaceChildren();
      const sigils = ['✧','◇','❖'];
      s.blessingChoices.forEach((choice,i) => {
        const button = document.createElement('button'); button.className = 'blessing-choice';
        const icon = document.createElement('span'); icon.className = 'blessing-icon'; icon.textContent = sigils[i];
        const name = document.createElement('strong'); name.textContent = choice.name;
        const detail = document.createElement('span'); detail.className='blessing-description'; detail.textContent = choice.description;
        button.append(icon,name,detail);
        button.addEventListener('click', () => {
          if (game.chooseBlessing(choice.id)) { rewardKey=''; closePanels(); persist(); focusCanvas(); }
        }); target.append(button);
      });
      show('blessing-panel', true); target.querySelector('button')?.focus();
    }
  }
  if (cachedStatus !== s.status) {
    cachedStatus = s.status;
    if (s.status === 'dead' || s.status === 'won') {
      closePanels(); overlay = 'result';
      $('result-title').textContent = s.status === 'won' ? 'A Fenda se abriu' : 'A Fenda ainda espera';
      $('result-description').textContent = s.status === 'won'
        ? `Você atravessou as três ondas e venceu o Guardião. ${s.kills} adversários derrotados. Este é o primeiro fragmento desta nova jornada.`
        : `${s.kills} adversários derrotados. Use a onda da espada para atingir vários alvos e a esquiva para atravessar os ataques.`;
      show('result-panel', true); $('retry-button')?.focus();
    }
  }
}

function shadow(a, size = 35, opacity = .5) {
  const floor = floorAt(a.x, a.y) ?? 0;
  const altitude = Math.max(0,a.z-floor);
  ctx.save(); ctx.globalAlpha = opacity * (1-clamp(altitude/500,0,.65));
  ctx.fillStyle='#031218'; ctx.beginPath(); ctx.ellipse(a.x,a.y-floor+2,size*(1-altitude/900),size*.27,0,0,TAU);ctx.fill();ctx.restore();
}
function frameFor(a, hero = false) {
  if (hero) {
    if (a.anim === 'attack' || a.anim === 'cast') return { row:2, col:Math.min(3,Math.floor((a.attackElapsed/Math.max(.1,a.attackDuration))*4)) };
    if (a.anim === 'run') return { row:1, col:Math.floor(a.animTime*11)%4 };
    if (a.anim === 'dash' || a.anim === 'jump') return { row:0,col:3 };
    if (a.anim === 'guard') return { row:0,col:1 };
    if (a.anim === 'hurt' || a.anim === 'dead') return { row:0,col:2 };
    return { row:0,col:0 };
  }
  return { row:{sentinel:0,archer:1,brute:2,warden:3}[a.type] ?? 0,
    col:a.hurtTimer>.05 || a.state==='stunned' ? 3 : a.state==='windup' ? 1 : a.state==='attack' ? 2 : 0 };
}
function actorSprite(a, hero = false, alpha = 1, ghost = false) {
  const key=hero?'hero':'enemies'; const meta=sprites[key];
  const {row,col}=frameFor(a,hero); const frame=meta.frames[row*4+col];
  if(!frame) return;
  const [sx,sy,sw,sh]=frame.rect;
  const factor=hero ? .62 : ({sentinel:.79,archer:.82,brute:1.05,warden:1.17}[a.type]||.8);
  const facing=hero && a.attackTimer>0 ? a.attackFacing : a.facing;
  const mirror=(facing?.x||0)<-.12?-1:1;
  const moveBob=!hero && ['approach','flank'].includes(a.state)?Math.sin(a.animTime*15)*2:0;
  const idleBob=hero && a.anim==='idle'?Math.sin(clock*2.4)*1.2:0;
  ctx.save();ctx.translate(a.x,a.y-a.z+moveBob-idleBob);ctx.scale(mirror,1);
  ctx.globalAlpha=alpha;
  if(a.dead){ctx.globalAlpha*=clamp(a.timer/.5,0,.6);}
  if(ghost){ctx.globalAlpha*=.23;ctx.shadowColor='#6fffe7';ctx.shadowBlur=18;}
  else if(hero){ctx.shadowColor='#58d7d3';ctx.shadowBlur=5;}
  if(hero && a.hurtTimer>0 && Math.floor(clock*35)%2===0)ctx.globalAlpha*=.5;
  if(!hero && a.hurtTimer>0)ctx.filter='brightness(1.7)';
  ctx.drawImage(art[key],sx,sy,sw,sh,-frame.anchorX*factor,-frame.footY*factor,sw*factor,sh*factor);
  ctx.restore();
}
function healthBar(a) {
  if (a.dead || (a.hp === a.maxHp && a.state !== 'windup' && a.type !== 'warden')) return;
  const size=a.type==='warden'?100:48;
  const height={sentinel:150,archer:150,brute:168,warden:224}[a.type]||150;
  const x=a.x-size/2, y=a.y-a.z-height-12;
  ctx.fillStyle='#07121cdd';ctx.fillRect(x-2,y-2,size+4,8);
  ctx.fillStyle=a.type==='warden'?'#c49afa':'#cc7286';ctx.fillRect(x,y,size*a.hp/a.maxHp,4);
  if(a.type==='brute'&&a.shield>0){ctx.fillStyle='#d6ba72';ctx.fillRect(x,y+6,size*a.shield/a.maxShield,2);}
}
function drawTelegraph(a) {
  if(a.state!=='windup')return;
  const dir=a.attackDirection||a.facing;const angle=Math.atan2(dir.y,dir.x);
  const y=a.y-a.z; const radius={sentinel:88,brute:110,warden:138,archer:50}[a.type]||75;
  const spread=a.type==='warden'?Math.acos(-.1):a.type==='archer'?.25:Math.acos(.35);
  ctx.save();ctx.translate(a.x,y);ctx.rotate(angle);
  ctx.fillStyle='#e3a45425';ctx.strokeStyle='#f0bd77';ctx.lineWidth=2.5;
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,radius,-spread,spread);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.restore();
  if(a.type==='archer'){
    ctx.save();ctx.setLineDash([9,9]);ctx.strokeStyle='#ba8aec77';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(a.x,a.y-a.z-60);ctx.lineTo(a.attackTarget.x,a.attackTarget.y-a.attackTarget.z-42);ctx.stroke();ctx.restore();
  }
}
function drawWave(p) {
  const x=p.x,y=p.y-p.z;const angle=Math.atan2(p.vy,p.vx);
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(1,.75);
  const r=p.radius*(p.special?1.15:1.35);ctx.globalAlpha=Math.min(1,p.ttl*4);
  ctx.shadowColor='#58ffee';ctx.shadowBlur=p.special?28:16;
  const grad=ctx.createLinearGradient(-r*.35,0,r*.6,0);grad.addColorStop(0,'#259aaa00');grad.addColorStop(.5,'#4fe7eac8');grad.addColorStop(1,'#e9fff6');
  ctx.fillStyle=grad;ctx.beginPath();ctx.moveTo(-r*.25,-r);
  ctx.bezierCurveTo(r*1.05,-r*.6,r*1.05,r*.6,-r*.25,r);
  ctx.bezierCurveTo(r*.4,r*.5,r*.4,-r*.5,-r*.25,-r);ctx.fill();
  ctx.shadowBlur=0;ctx.strokeStyle='#e4fff2';ctx.lineWidth=p.special?4:2.3;
  ctx.beginPath();ctx.moveTo(-r*.25,-r);ctx.bezierCurveTo(r*1.05,-r*.6,r*1.05,r*.6,-r*.25,r);ctx.stroke();
  ctx.globalAlpha*=.35;ctx.lineWidth=1.5;
  for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-r*(.35+i*.22),-r*(.7-i*.15));ctx.quadraticCurveTo(-r*(.65+i*.25),0,-r*(.35+i*.22),r*(.7-i*.15));ctx.stroke();}
  ctx.restore();
}
function drawBolt(p) {
  ctx.save();ctx.translate(p.x,p.y-p.z);ctx.rotate(Math.atan2(p.vy,p.vx));
  ctx.shadowColor='#bc6bff';ctx.shadowBlur=14;ctx.strokeStyle='#e1c1ff';ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(-20,0);ctx.lineTo(14,0);ctx.lineTo(6,-6);ctx.moveTo(14,0);ctx.lineTo(6,6);ctx.stroke();ctx.restore();
}
function drawSlash(p) {
  if(p.attackKind!=='sword' || p.attackTimer<=0)return;
  const phase=p.attackElapsed/Math.max(.01,p.attackDuration);
  if(phase<.17||phase>.83)return;
  const dir=p.attackFacing;const angle=Math.atan2(dir.y,dir.x);const r=78;
  ctx.save();ctx.translate(p.x,p.y-p.z-58);ctx.rotate(angle);ctx.scale(1,.65);
  ctx.globalAlpha=Math.sin((phase-.17)/.66*Math.PI)*.85;
  ctx.shadowColor='#5cfff0';ctx.shadowBlur=13;ctx.strokeStyle='#70efe9';ctx.lineWidth=11;
  ctx.beginPath();ctx.arc(0,0,r,-1.15,1.15);ctx.stroke();ctx.strokeStyle='#effff4';ctx.lineWidth=3;ctx.stroke();ctx.restore();
}
function drawSpirit(p) {
  if(!p.shadow)return;
  const x=p.x-65,y=p.y-p.z-63+Math.sin(clock*3)*8;
  ctx.save();const g=ctx.createRadialGradient(x,y,2,x,y,47);g.addColorStop(0,'#b48cfb55');g.addColorStop(1,'#6741a100');ctx.fillStyle=g;ctx.fillRect(x-50,y-50,100,100);
  ctx.fillStyle='#17172be8';ctx.strokeStyle='#9b78cb';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(x,y-27);ctx.bezierCurveTo(x-28,y-24,x-21,y+5,x-28,y+23);ctx.lineTo(x-9,y+15);ctx.lineTo(x,y+30);ctx.lineTo(x+8,y+15);ctx.lineTo(x+26,y+22);ctx.bezierCurveTo(x+20,y,x+26,y-24,x,y-27);ctx.fill();ctx.stroke();
  ctx.shadowColor='#bca1ff';ctx.shadowBlur=9;ctx.fillStyle='#dfccff';ctx.fillRect(x-10,y-7,6,3);ctx.fillRect(x+4,y-7,6,3);ctx.restore();
}
function drawEffects() {
  for(const e of game.state.effects){
    if(['dash','hit','hurt','death'].includes(e.type))continue;
    const t=1-e.ttl/e.maxTtl, r=e.radius*(.3+t*.7);
    ctx.save();ctx.globalAlpha=(1-t)*.7;ctx.strokeStyle=e.color||'#8ef7e8';ctx.lineWidth=e.type==='parry'?4:2;
    ctx.beginPath();ctx.ellipse(e.x,e.y-e.z,r,r*.35,0,0,TAU);ctx.stroke();ctx.restore();
  }
}
function drawPortal() {
  const enabled=game.state.portalActive;
  const x=1300,y=225,rx=72,ry=112;
  ctx.save();ctx.translate(x,y);
  ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,TAU);ctx.clip();
  const g=ctx.createRadialGradient(0,0,3,0,0,ry);
  g.addColorStop(0,enabled?'#d9fff0':'#16363d');g.addColorStop(.35,enabled?'#3ce0c6':'#103039');g.addColorStop(1,'#0a1e2d');ctx.fillStyle=g;ctx.fillRect(-rx,-ry,rx*2,ry*2);
  ctx.scale(rx/ry,1);ctx.lineCap='round';
  for(let i=0;i<7;i++){
    ctx.save();ctx.rotate(clock*(enabled?.7:.15)+i*.9);ctx.strokeStyle=enabled?`rgba(163,255,233,${.12+i*.05})`:`rgba(77,150,160,${.04+i*.015})`;ctx.lineWidth=3+i*.5;
    ctx.beginPath();ctx.arc(0,0,13+i*13,.15,Math.PI*1.45);ctx.stroke();ctx.restore();
  }ctx.restore();
  if(enabled){ctx.save();ctx.strokeStyle='#b6ffdb';ctx.lineWidth=2;ctx.shadowColor='#5eeed8';ctx.shadowBlur=18;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.stroke();ctx.restore();}
}
function ambient() {
  const torches=[[300,230],[870,240],[1530,230]];
  for(const [x,y] of torches){
    ctx.save();ctx.globalCompositeOperation='screen';const radius=95+Math.sin(clock*5+x)*9;
    const g=ctx.createRadialGradient(x,y,3,x,y,radius);g.addColorStop(0,'#ffbd5a18');g.addColorStop(1,'#ff872000');ctx.fillStyle=g;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);ctx.restore();
    for(let i=0;i<6;i++){const k=(clock*(12+i*2)+i*21)%110;ctx.globalAlpha=(1-k/110)*.65;ctx.fillStyle='#f2bd74';ctx.fillRect(x+Math.sin(k*.08+i)*12,y-k,1.5,2.5);}ctx.globalAlpha=1;
  }
  for(let i=0;i<23;i++){
    const x=(i*71.7+Math.sin(clock*.19+i)*21)%1600, y=130+(i*97.1-clock*(2+i%3))%800;
    ctx.globalAlpha=.08+Math.sin(clock*.6+i)**2*.12;ctx.fillStyle='#b7d9dc';ctx.fillRect(x,y,1.8,1.8);
  }ctx.globalAlpha=1;
}
function render(dt) {
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#061019';ctx.fillRect(0,0,w,h);
  if(!loaded||!inGame)return;
  updateCamera(dt);
  const j=reducedMotion?0:shake; const sx=(Math.random()-.5)*j,sy=(Math.random()-.5)*j;
  ctx.translate(camera.x+sx,camera.y+sy);ctx.scale(camera.scale,camera.scale);
  ctx.drawImage(art.room,0,0,1600,1000);drawPortal();ambient();
  const p=game.state.player;
  for(const e of game.state.enemies)drawTelegraph(e);
  if(p.dashTimer>0&&clock-lastGhost>.025){lastGhost=clock;ghosts.push({ actor:{...p,facing:{...p.facing},attackFacing:{...p.attackFacing}},life:.2 });}
  for(const g of ghosts)actorSprite(g.actor,true,g.life/.2,true);
  const actors=[...game.state.enemies.filter(e=>!e.dead),{...p,isHero:true}].sort((a,b)=>(a.y-a.z)-(b.y-b.z));
  for(const a of actors){shadow(a,a.isHero?31:a.type==='warden'?46:31);actorSprite(a,!!a.isHero);if(!a.isHero)healthBar(a);}
  drawSpirit(p);drawSlash(p);
  for(const projectile of game.state.projectiles){if(projectile.type==='wave')drawWave(projectile);else drawBolt(projectile);}
  drawEffects();
  for(const q of particles){ctx.globalAlpha=clamp(q.life/q.maxLife,0,1);ctx.fillStyle=q.color;ctx.fillRect(q.x-q.size/2,q.y-q.size/2,q.size,q.size);}ctx.globalAlpha=1;
  ctx.font='bold 20px Georgia';ctx.textAlign='center';
  for(const n of numbers){ctx.globalAlpha=clamp(n.life*2,0,1);ctx.fillStyle='#071822';ctx.fillText(n.text,n.x+1,n.y+1);ctx.fillStyle=n.color;ctx.fillText(n.text,n.x,n.y);}ctx.globalAlpha=1;
  if(game.state.portalActive){ctx.font='16px Georgia';ctx.fillStyle='#c4f8e9';ctx.textAlign='center';ctx.fillText('Atravesse a Fenda',1300,380);}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const vignette=ctx.createRadialGradient(w/2,h*.5,h*.3,w/2,h*.5,Math.max(w,h)*.72);vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#020b1760');ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);
}
function animate(now) {
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;clock+=dt;
  if(loaded){
    input.setPlayerPosition?.(game.state.player);
    const command=input.read();
    if(inGame&&game.state.status==='playing')game.tick(dt,command);
    processEvents();
    audio.setIntensity?.(inGame&&game.state.status==='playing'?(.3+.2*game.state.wave):0);
    if(inGame&&clock-savedAt>5)persist();
    hudTick+=dt;if(hudTick>.08){hudTick=0;updateUI();}
  }
  const advancing=inGame&&game.state.status==='playing';
  if(advancing){
    for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=85*dt;}particles=particles.filter(p=>p.life>0);
    for(const n of numbers){n.life-=dt;n.y-=37*dt;}numbers=numbers.filter(n=>n.life>0);
    for(const g of ghosts)g.life-=dt;ghosts=ghosts.filter(g=>g.life>0);
  }
  shake=Math.max(0,shake-dt*35);
  if(clock>toastUntil)show('toast',false);
  if(clock>subtitleUntil)show('subtitle',false);
  render(dt);requestAnimationFrame(animate);
}

async function boot() {
  if(!ctx)throw new Error('Este navegador não disponibilizou Canvas 2D.');
  audio=new RiftAudio();input=new InputController(canvas,toWorld);input.onPause=togglePause;
  window.__riftGameAudio=()=>audio.getCaptureStream?.();
  bindUI();resize();saved=readSave();updateContinue();
  const metadata=fetch('./assets/sprites.json').then(r=>{if(!r.ok)throw new Error('Metadados da arte indisponíveis.');return r.json();});
  await Promise.all([imageLoad('room','./assets/room.webp'),imageLoad('hero','./assets/hero-sheet.webp'),imageLoad('enemies','./assets/enemies-sheet.webp'),metadata.then(data=>{sprites=data;})]);
  loaded=true;$('start-button').disabled=false;
  if($('loading-status'))$('loading-status').textContent='Uma nova travessia espera por você.';
  show('game-loading',false);updateContinue();
  document.documentElement.dataset.gameVersion=VERSION;
  requestAnimationFrame(animate);
}
boot().catch(error=>{
  bootError=error.message;console.error(error);
  if($('loading-status'))$('loading-status').textContent=`${bootError} Recarregue a página para tentar novamente.`;
  if($('game-loading'))$('game-loading').textContent=bootError;
});
