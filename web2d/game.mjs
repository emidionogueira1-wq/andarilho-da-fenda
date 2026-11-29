import { Dungeon, WORLD, BLESSINGS, getRoomDefinition, getMissionView, getMissionTargets, floorAt } from './engine.mjs';
import * as Catalog from './campaign.mjs';
import { PROFILE_KEY, createProfile, normalizeProfile, buyUpgrade, customizeProfile, toggleAmulet, settleRun, mergeDiscoveries, optionsForRun } from './profile.mjs';
import { createCampaignUI } from './campaign-ui.mjs';
import { createHeroPaletteCache, drawCampaignHero, drawCampaignBoss, drawHazards, drawCampaignProjectile, drawCampaignObjective, drawHeroCastGround } from './campaign-renderer.mjs';
import { InputController } from './input.mjs';
import { TouchControls } from './touch-controls.mjs';
import { createTitleScene } from './title-scene.mjs';
import { RiftAudio } from './audio.mjs';
import { MotionAnimator } from './animation.mjs';
import { renderBlessingChoices } from './blessing-ui.mjs';
import { drawFissure, drawMagicWave, drawMagicSlash, drawRunicLightning, drawRunicChain } from './magic-fx.mjs';
import { drawEnvironmentProp, drawEnvironmentGround } from './environment-renderer.mjs';

const VERSION = '1.1.0';
const ROOM_SCALE = WORLD.width / 1600;
const SAVE_KEY = 'andarilho_fenda_2d_v1';
const AUDIO_KEY = 'andarilho.2d.audio.v1';
const $ = id => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d', { alpha: false });
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = motionPreference.matches;
motionPreference.addEventListener?.('change',event=>{reducedMotion=event.matches;});
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;
const art = {};
let sprites, motionSprites, environmentSprites, campaignSprites, bossSprites, animator, input, audio, campaignUI, touch, titleScene;
const heroPalettes={};
let profile=createProfile(Catalog), terminalReward=0;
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
function readProfile() {
  try { return normalizeProfile(JSON.parse(localStorage.getItem(PROFILE_KEY)||'null'),Catalog); }
  catch { return createProfile(Catalog); }
}
function writeProfile(value=profile) {
  profile=normalizeProfile(value,Catalog);
  try { localStorage.setItem(PROFILE_KEY,JSON.stringify(profile)); }
  catch { if(!saveFailed)toast('O navegador não permitiu guardar o progresso. A sessão continua disponível.',7);saveFailed=true; }
  return profile;
}
function settleProgress(state=game.state) {
  const result=settleRun(profile,state,Catalog);
  if(result.ok){terminalReward=result.earned;writeProfile(result.profile);}
  return result;
}
function persist() {
  if (!inGame || !['playing', 'paused', 'blessing'].includes(game.state.status)) return;
  try {
    const value = game.serialize();
    localStorage.setItem(SAVE_KEY, JSON.stringify(value));
    saved = value; savedAt = clock;
    writeProfile(mergeDiscoveries(profile,game.state,Catalog));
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
  w = Math.round(window.visualViewport?.width || innerWidth);
  h = Math.round(window.visualViewport?.height || innerHeight);
  dpr = Math.min(devicePixelRatio || 1, touch?.enabled ? 1.6 : 2);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  // Keep the character at the approved on-screen size. The larger room is
  // explored with a following camera, instead of shrinking everyone to fit.
  camera.scale = Math.max(w / 1600, h / 1000);
  updateCamera(1, true);
  titleScene?.resize(w,h,Math.min(dpr,1.5));
  input?.clear();
}
function updateCamera(dt, snap = false) {
  const s = camera.scale;
  const p = game.state.player;
  const targetX = clamp(w * .5 - p.x * s, Math.min(0, w - WORLD.width * s), 0);
  const targetY = clamp(h * (touch?.enabled ? .55 : .62) - (p.y - Math.min(p.z, 70)) * s, Math.min(0, h - WORLD.height * s), 0);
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

async function loadTitleScene() {
  const titleCanvas=$('title-character');if(!titleCanvas)return;
  try {
    const [backgroundImage,heroImage,metadata]=await Promise.all([
      imageLoad('titleBackground','./assets/title-background.webp'),
      imageLoad('titleHero','./assets/title-hero.webp'),
      fetch('./assets/title-scene.json').then(response=>{
        if(!response.ok)throw new Error('Registro da animação de abertura indisponível.');
        return response.json();
      }),
    ]);
    titleScene=createTitleScene({canvas:titleCanvas,backgroundImage,heroImage,metadata});
    titleScene.resize(w,h,Math.min(dpr,1.5));
  } catch(error) {
    // A decorative asset must never prevent loading the playable campaign.
    console.warn('A abertura mantém sua ilustração estática.',error.message);
  }
}

function closePanels() {
  ['pause-panel','controls-panel','settings-panel','journal-panel','blessing-panel','result-panel'].forEach(id => show(id, false));
  campaignUI?.close();
  overlay = '';
}
function focusCanvas() { input?.clear(); canvas.focus({ preventScroll: true }); }
function openPanel(name) {
  returnOverlay = inGame ? (game.state.status === 'paused' ? 'pause' : '') : 'title';
  if (inGame && game.state.status === 'playing') game.pause();
  closePanels(); overlay = name;
  if(name==='journal'||name==='map'){
    profile=mergeDiscoveries(profile,game.state,Catalog);
    if(name==='journal')campaignUI.renderJournal(profile,Catalog,{blessings:game.state.blessings.map(id=>BLESSINGS[id]).filter(Boolean)});
    else campaignUI.renderMap(game.state,Catalog,{profile});
    input?.clear();return;
  }
  show(`${name}-panel`, true);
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
    if (['controls','settings','journal'].includes(overlay)) closeAuxiliary();
    else if(overlay==='hub')titleScreen();
    return;
  }
  if (['controls','settings','journal','map'].includes(overlay)) { closeAuxiliary(); return; }
  if (game.state.status === 'playing') {
    game.pause(); persist(); overlay = 'pause'; show('pause-panel', true); $('resume-button')?.focus();
  } else if (game.state.status === 'paused'&&!touch?.portraitBlocked) { closePanels(); game.resume(); focusCanvas(); }
}
function pauseForOrientation({blocked}) {
  input?.clear();
  if(blocked&&inGame&&game.state.status==='playing') {
    game.pause();persist();overlay='pause';show('pause-panel',true);
  }
}
function pauseForTouch() {
  if(inGame&&game.state.status==='playing'&&!overlay) {
    input?.clear();game.pause();persist();overlay='pause';show('pause-panel',true);
  }
}
function syncTouchControls() {
  if(!touch)return;
  const s=game.state,p=s.player,heroClass=Catalog.getClassDefinition(s.classId),mission=getMissionView(s);
  touch.setState({
    active:inGame,playing:loaded&&inGame&&s.status==='playing'&&!overlay,
    player:p,classDefinition:heroClass,canInteract:mission.canInteract,
    interactionLabel:mission.canInteract?`${mission.target.action} ${mission.target.name}`:'Interagir',
    costs:{special:Math.max(0,heroClass.special.cost-(s.blessings.includes('keen_edge')?10:0)),lightning:heroClass.secondary.cost},
  });
  if(touch.portraitBlocked&&inGame&&s.status==='playing')pauseForOrientation({blocked:true});
}
function openHub(message='') {
  if(inGame){game.pause();persist();}
  inGame=false;closePanels();overlay='hub';
  show('title-screen',true);show('hud',false);show('subtitle',false);show('toast',false);
  campaignUI.renderHub(profile,Catalog,{canContinue:Boolean(saved),runSummary:saved?.state||null,message});
  audio?.setIntensity?.(0);input?.clear();
}
function renderHeroPreview({preview,profile:selection}) {
  if(!preview||!campaignSprites)return;
  const c=preview.getContext('2d');if(!c)return;
  const width=preview.width,height=preview.height;
  c.clearRect(0,0,width,height);
  const palette=Catalog.getPaletteDefinition(selection.paletteId);
  const glow=c.createRadialGradient(width*.5,height*.52,10,width*.5,height*.52,width*.46);
  glow.addColorStop(0,palette.rune+'27');glow.addColorStop(1,palette.rune+'00');c.fillStyle=glow;c.fillRect(0,0,width,height);
  c.save();c.translate(width*.45,height*.85);c.scale(1.8,1.8);
  c.fillStyle='#020b16aa';c.beginPath();c.ellipse(0,5,39,9,0,0,TAU);c.fill();
  drawCampaignHero(c,{x:0,y:0,z:0,anim:'idle'}, {mirror:1},selection,
    {manifest:campaignSprites,images:heroPalettes,time:clock,preview:true});c.restore();
}
function showCampaignEnding() {
  closePanels();overlay='ending';
  campaignUI.showEnding({state:game.state,profile,catalog:Catalog,ending:Catalog.CAMPAIGN.ending,earned:terminalReward,
    onComplete:()=>openHub('A campanha foi concluída. Um novo nível de Corrupção está disponível.')});
}
function setupCampaignUI() {
  campaignUI=createCampaignUI({
    onStart:()=>{
      activateAudio();
      if(profile.seenIntro)begin(false);
      else {overlay='prologue';campaignUI.showPrologue({onComplete:()=>begin(false)});}
    },
    onContinue:()=>begin(true),
    onSelectClass:id=>writeProfile(customizeProfile(profile,{classId:id},Catalog)),
    onCustomize:changes=>writeProfile(customizeProfile(profile,changes,Catalog)),
    onBuyUpgrade:id=>{const result=buyUpgrade(profile,id,Catalog);if(result.ok)writeProfile(result.profile);return result;},
    onToggleAmulet:id=>{const result=toggleAmulet(profile,id,Catalog);if(result.ok)writeProfile(result.profile);return result;},
    onSelectCorruption:corruption=>writeProfile(customizeProfile(profile,{corruption},Catalog)),
    onReplayIntro:()=>campaignUI.showPrologue({replay:true,onComplete:()=>openHub()}),
    onRender:renderHeroPreview,
    onClose:({view})=>{
      if(inGame&&['map','journal'].includes(view)){closePanels();overlay='pause';show('pause-panel',true);$('resume-button')?.focus();}
      else titleScreen();
    },
  });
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
  if(!continuing&&saved){
    const abandoned=new Dungeon({saved});
    if(abandoned.restored)settleProgress(abandoned.state);
  }
  const runId=globalThis.crypto?.randomUUID?.()||`run-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const seed=globalThis.crypto?.getRandomValues?.(new Uint32Array(1))?.[0]||Date.now();
  game = new Dungeon({ seed, ...optionsForRun(profile,Catalog), runId, saved: continuing ? saved : null });
  if (!continuing) { forgetSave();writeProfile({...profile,seenIntro:true}); }
  terminalReward=0;
  closePanels(); inGame = true; cachedStatus = ''; rewardKey = '';
  particles = []; ghosts = []; numbers = []; shake = 0;
  show('title-screen', false); show('hud', true); show('test-tools', true);
  game.start(); animator.reset(game.state); updateCamera(1, true); focusCanvas();
  window.__andarilhoReady = true;
  subtitle(continuing ? 'A Fenda se lembra. Sua incursão continua.' : 'Vael en na.\nUm nome lembrado ainda encontra o caminho de volta.', 6);
  if (!continuing) toast(touch?.enabled?'Mova à esquerda. Segure Ataque; arraste para mirar.':'Ataque J / X · Poder E / Y · Magia R / RT · Suprema T / R3', 7);
  syncTouchControls();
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
  $('start-button')?.addEventListener('click', () => {activateAudio();openHub();});
  $('continue-button')?.addEventListener('click', () => begin(true));
  $('controls-button')?.addEventListener('click', () => { activateAudio(); openPanel('controls'); });
  $('settings-button')?.addEventListener('click', () => { activateAudio(); openPanel('settings'); });
  $('credits-button')?.addEventListener('click',()=>{closePanels();overlay='credits';campaignUI.showCredits({onComplete:titleScreen});});
  $('close-controls')?.addEventListener('click', closeAuxiliary);
  $('close-settings')?.addEventListener('click', closeAuxiliary);
  $('close-journal')?.addEventListener('click', closeAuxiliary);
  $('resume-button')?.addEventListener('click', () => { closePanels(); game.resume(); activateAudio(); focusCanvas(); });
  $('restart-button')?.addEventListener('click', () => openHub());
  $('menu-button')?.addEventListener('click', titleScreen);
  $('retry-button')?.addEventListener('click', () => openHub());
  $('result-menu-button')?.addEventListener('click', titleScreen);
  $('pause-button')?.addEventListener('click', togglePause);
  $('pause-settings')?.addEventListener('click', () => openPanel('settings'));
  $('pause-controls')?.addEventListener('click', () => openPanel('controls'));
  $('pause-journal')?.addEventListener('click', () => openPanel('journal'));
  $('pause-map')?.addEventListener('click', () => openPanel('map'));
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
  window.visualViewport?.addEventListener('resize',resize);
  addEventListener('blur', () => {
    input.clear();
    if (inGame && game.state.status === 'playing') { game.pause(); persist(); overlay = 'pause'; show('pause-panel', true); }
  });
  document.addEventListener('visibilitychange', () => {
    // RiftAudio owns visibility/focus suspension and resumption.
    if (document.hidden) {
      input.clear();
      if(inGame&&game.state.status==='playing'){game.pause();overlay='pause';show('pause-panel',true);}
      persist();
    }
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
  echo_recovered: 'shadow', seal_restored: 'blessing',
  lightning: 'lightning', lightning_chain: 'lightning',
  prop_hit: 'stone', prop_break: 'break', prop_fall: 'break',
  gate_open: 'portal', room_enter: 'portal',
  ultimate: 'magic', fury: 'magic', objective_complete: 'blessing',
  artifact_obtained: 'blessing', hazard_impact: 'collapse', mechanism_activated:'stone', rune_activated:'blessing', rune_reset:'denied',
};
function processEvents() {
  for (const e of game.drainEvents()) {
    if (SFX[e.type]) audio?.play(e.type==='prop_break'&&e.impact?'collapse':SFX[e.type], { pan:clamp((e.x/WORLD.width-.5)*1.1,-.7,.7) });
    if (['enemy_hurt','sword_hit','parry','guard_break'].includes(e.type)) {
      spawnParticles(e.x, e.y, e.z, e.type === 'parry' ? '#ffe7b3' : '#8effeb', e.type === 'parry' ? 28 : 10);
      shake = Math.max(shake, e.type === 'parry' ? 5 : 2.4);
    }
    if (e.type === 'enemy_hurt' && e.damage) numbers.push({ x: e.x, y: e.y-e.z-110, text: Math.ceil(e.damage), life: .7, color: '#eafdf6' });
    if (e.type === 'hurt') { shake = 6; spawnParticles(e.x,e.y,e.z,'#f18b98',12,80); }
    if (e.type === 'enemy_death') spawnParticles(e.x,e.y,e.z,'#a2a9ef',26,140);
    if (e.type === 'heal') { spawnParticles(e.x,e.y,e.z,'#9df7c6',25,65); toast('A vida se recompõe.'); }
    if (e.type === 'shadow') toast(e.active ? 'Sombra invocada: recupera 2 de vida por segundo enquanto houver essência.' : 'Sombra recolhida. Sua reserva volta a se recompor.');
    if (e.type === 'shadow_empty') toast('A Sombra precisa descansar.');
    if (e.type === 'denied') toast(e.message || 'Aguarde a energia se recuperar.', 2);
    if (e.type === 'wave_start') {
      toast(e.title&&e.intent?`${e.title} · ${e.intent}`:`Onda ${e.wave} · ${e.count} adversários`,5);persist();
    }
    if (e.type === 'prop_hit') spawnParticles(e.x,e.y,e.z,'#b8b29d',8,80);
    if (e.type === 'prop_break') {
      spawnParticles(e.x,e.y,e.z,'#bcb19a',e.impact?36:24,e.impact?180:140); shake=Math.max(shake,e.impact?6:3); persist();
    }
    if (e.type === 'prop_fall') { spawnParticles(e.x,e.y,e.z,'#bcb19a',8,50); if(e.text)toast(e.text,1.4); persist(); }
    if (e.type === 'gate_open') { subtitle(e.text || 'As correntes cedem. Um nome ainda resiste na galeria.',7); persist(); }
    if (e.type === 'room_enter') {
      particles=[];numbers=[];ghosts=[];lastGhost=0;rewardKey='';
      animator.reset(game.state);input.clear();updateCamera(1,true);
      toast(e.roomName || getRoomDefinition(game.state).name,5);
      if(e.text&&e.roomIndex>0)subtitle(e.text,10);
      persist();
    }
    if (e.type === 'lore' && e.text) subtitle(e.text,9);
    if (e.type === 'ultimate' || e.type === 'fury') {spawnParticles(e.x,e.y,e.z,Catalog.getPaletteDefinition(game.state.paletteId).rune,36,180);toast('Fúria despertada · seus golpes ganham força e você recebe menos dano.',5);}
    if (e.type === 'artifact_obtained') {spawnParticles(e.x,e.y,e.z,'#d6a5ff',40,90);subtitle('A obra do Arquiteto fortalece sua vida, seus passos e o alcance da magia.',8);persist();}
    if (['objective_complete','rune_activated','rune_reset','mechanism_activated'].includes(e.type)) {if(e.text)toast(e.text,5);persist();}
    if (e.type === 'blessing' || e.type === 'blessing_chosen') persist();
    if(e.type==='blessing_chosen'){
      const boon=BLESSINGS[e.id||e.blessingId];
      if(boon)toast(`${boon.name} · ${boon.howToUse||boon.description}`,7);
    }
    if (e.type === 'mission_update' && e.text && game.state.status === 'playing') toast(e.text, 6);
    if (e.type === 'echo_recovered' || e.type === 'seal_restored') {
      spawnParticles(e.x,e.y,e.z,e.type === 'echo_recovered' ? '#c6b0ff' : '#99ffdc',32,80);
      if (e.text) subtitle(e.text, 8);
      persist();
    }
    if (e.type === 'portal_open') { toast('A Fenda despertou. Atravesse a ruptura na galeria.', 8); persist(); }
    if (e.type === 'victory' || e.type === 'death') {settleProgress();forgetSave();}
  }
}

function updateUI() {
  if (!inGame) return;
  const s = game.state, p = s.player;
  if ($('health-fill')) $('health-fill').style.width = `${p.hp / p.maxHp * 100}%`;
  if ($('energy-fill')) $('energy-fill').style.width = `${p.energy / p.maxEnergy * 100}%`;
  if ($('health-text')) $('health-text').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
  if ($('potion-count')) $('potion-count').textContent = `${p.potions}`;
  const heroClass=Catalog.getClassDefinition(s.classId);
  if($('hero-class'))$('hero-class').textContent=heroClass.name;
  if($('skill-special-name'))$('skill-special-name').textContent=heroClass.special.name;
  if($('skill-lightning-name'))$('skill-lightning-name').textContent=heroClass.secondary.name;
  if($('control-special-name'))$('control-special-name').textContent=heroClass.special.name;
  if($('control-secondary-name'))$('control-secondary-name').textContent=heroClass.secondary.name;
  if($('fury-fill'))$('fury-fill').style.width=`${clamp(p.fury/(p.maxFury||100),0,1)*100}%`;
  if($('fury-text'))$('fury-text').textContent=p.furyTimer>0?`${p.furyTimer.toFixed(1)} s`:`${Math.floor(p.fury||0)}%`;
  const ultimate=$('skill-ultimate');
  if(ultimate){
    ultimate.classList.toggle('on-cooldown',p.fury<(p.maxFury||100)&&!(p.furyTimer>0));
    const key=ultimate.querySelector('kbd');if(key)key.textContent=input.lastDevice==='gamepad'?'R3':'T';
    const label=ultimate.querySelector('.cooldown');if(label)label.textContent=p.furyTimer>0?'Ativa':p.fury>=(p.maxFury||100)?'Pronta':'Carregando';
  }
  const boss=s.enemies.find(e=>e.bossId&&!e.dead);
  show('boss-hud',Boolean(boss));
  if(boss){
    if($('boss-name'))$('boss-name').textContent=Catalog.BOSSES.find(b=>b.id===boss.bossId)?.name||'Guardião';
    if($('boss-phase'))$('boss-phase').textContent=`Fase ${boss.phase||1}`;
    if($('boss-health-fill'))$('boss-health-fill').style.width=`${clamp(boss.hp/boss.maxHp,0,1)*100}%`;
    if($('boss-health-text'))$('boss-health-text').textContent=`${Math.ceil(boss.hp)} / ${boss.maxHp}`;
  }
  const mission = getMissionView(s);
  const room=getRoomDefinition(s), remaining=Math.max(0,s.waveEnemyTotal-s.waveKills);
  if ($('room-name')) $('room-name').textContent = `${room.optional?'Câmara secreta':`${s.roomIndex+1}/${Catalog.CAMPAIGN.mainRoomCount}`} · ${room.name}`;
  if ($('wave-text')) $('wave-text').textContent = s.waveCleared && s.wave === room.enemyCounts.length
    ? 'A sala foi liberta' : `Onda ${s.wave || 1} de ${room.enemyCounts.length} · ${remaining} ${remaining===1?'adversário':'adversários'}`;
  if ($('mission-title')) $('mission-title').textContent = mission.title;
  if ($('mission-progress')) $('mission-progress').textContent = mission.progress;
  if ($('objective-text')) $('objective-text').textContent = mission.objective;
  if ($('mission-secondary')) {
    $('mission-secondary').textContent=mission.secondary || '';
    $('mission-secondary').hidden=!mission.secondary;
  }
  const hint = $('interaction-hint');
  if (hint) {
    const nearby=(s.props || []).filter(a=>a.state==='intact'&&Math.hypot(a.x-p.x,a.y-p.y)<175&&Math.abs(a.z-p.z)<65)
      .sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
    const tip=nearby?.type==='hanging'?'Corrente frágil · golpeie e afaste-se da queda':
      nearby?.type==='ward'?'Âncora do esquecimento · quebre o selo com seus ataques':
      nearby?.type==='gate'?'O portão está preso às duas âncoras da sala':
      nearby?.type==='cover'?'Cobertura de pedra · bloqueia golpes e projéteis; pode ser destruída':'';
    hint.hidden = (!mission.canInteract && !tip) || s.status !== 'playing';
    hint.textContent = mission.canInteract ? `${touch?.enabled?'Toque em Interagir':'F / direcional ↑'} · ${mission.target.action} ${mission.target.name}` : tip;
  }
  if ($('shadow-fill')) $('shadow-fill').style.width = `${p.shadowEssence / p.maxShadowEssence * 100}%`;
  if ($('shadow-state')) $('shadow-state').textContent = p.shadow ? 'Sombra invocada' : 'Sombra recolhida';
  for(const [name,cost] of [['special',s.blessings.includes('keen_edge')?Math.max(0,heroClass.special.cost-10):heroClass.special.cost],['lightning',heroClass.secondary.cost],['dash',0]]) {
    const skill=$(`skill-${name}`);if(!skill)continue;
    const cooldown=p.cooldowns[name]||0, unavailable=cooldown>0||p.energy<cost;
    skill.classList.toggle('on-cooldown',unavailable);
    const label=skill.querySelector('.cooldown');
    if(label)label.textContent=cooldown>0?`${cooldown.toFixed(1)} s`:p.energy<cost?'Sem energia':'Pronto';
    const binding=skill.querySelector('kbd');
    if(binding)binding.textContent=input.lastDevice==='gamepad'?{special:'Y',lightning:'RT',dash:'B'}[name]:{special:'E',lightning:'R',dash:'Shift'}[name];
  }
  if (s.status === 'blessing') {
    const key = s.blessingChoices.map(c => c.id).join(',');
    if (rewardKey !== key) {
      rewardKey = key; closePanels(); overlay = 'blessing'; show('toast',false);
      if($('blessing-title'))$('blessing-title').textContent=s.blessingContext?.title||'Uma memória fortalece sua travessia';
      if($('blessing-intro'))$('blessing-intro').textContent=s.blessingContext?.reason||'Escolha o poder que combina com sua maneira de lutar. Ele acompanha esta incursão.';
      const target = $('blessing-options');
      renderBlessingChoices(target, s.blessingChoices, id => {
        if (!game.chooseBlessing(id)) return false;
        rewardKey=''; closePanels(); persist(); focusCanvas(); return true;
      }, { owned: s.blessings });
      show('blessing-panel', true); target.querySelector('button')?.focus();
    }
  }
  if (cachedStatus !== s.status) {
    cachedStatus = s.status;
    if (s.status === 'dead' || s.status === 'won') {
      settleProgress();forgetSave();
      if(s.status==='won') {showCampaignEnding();return;}
      closePanels(); overlay = 'result';
      $('result-title').textContent = 'A Fenda ainda espera';
      $('result-description').textContent = `${s.kills} adversários derrotados. ${terminalReward} essências foram guardadas no Santuário. Suas melhorias permanentes e as memórias encontradas continuam com você. Prepare uma nova incursão e retome a travessia.`;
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
function actorSprite(a, hero = false, alpha = 1, ghost = false, savedPose = null) {
  const pose = savedPose || animator.pose(a,hero);
  if(hero&&drawCampaignHero(ctx,a,pose,game.state,{manifest:campaignSprites,images:heroPalettes,time:clock,alpha,ghost,reducedMotion}))return;
  if(!hero&&drawCampaignBoss(ctx,a,pose,{manifest:bossSprites,image:art.campaignBosses,time:clock}))return;
  const meta = pose.source === 'animation' ? motionSprites.atlases[pose.atlas] : sprites[pose.atlas];
  const frame = meta?.frames[pose.index];
  if(!frame) return;
  const [sx,sy,sw,sh]=frame.rect;
  const factor=(hero ? .62 : ({sentinel:.79,archer:.82,brute:1.05,warden:1.17}[a.type]||.8))*pose.scale;
  ctx.save();ctx.translate(a.x,a.y-a.z);ctx.scale(pose.mirror,1);
  if(!hero&&pose.presentation?.body){
    const body=pose.presentation.body,motion=reducedMotion ? .2 : 1;
    ctx.rotate(body.rotation*motion);ctx.scale(1+(body.scaleX-1)*motion,1+(body.scaleY-1)*motion);
  }
  ctx.globalAlpha=alpha;
  if(a.dead){ctx.globalAlpha*=clamp(a.timer/.5,0,.6);}
  if(ghost){ctx.globalAlpha*=.23;ctx.shadowColor='#6fffe7';ctx.shadowBlur=18;}
  else if(hero){ctx.shadowColor='#58d7d3';ctx.shadowBlur=5;}
  if(hero && a.hurtTimer>0 && Math.floor(clock*35)%2===0)ctx.globalAlpha*=.5;
  if(!hero){
    const tint={charger:'sepia(.24) saturate(1.12)',hexer:'hue-rotate(26deg) saturate(1.2)',cantor:'hue-rotate(290deg) saturate(.8)'}[a.role]||'';
    ctx.filter=`${tint} ${a.hurtTimer>0?'brightness(1.7)':''}`.trim()||'none';
  }
  ctx.drawImage(art[pose.atlas],sx,sy,sw,sh,-frame.anchorX*factor,-frame.footY*factor,sw*factor,sh*factor);
  ctx.restore();
  if(!hero&&a.supportShield>0){
    ctx.save();ctx.strokeStyle='#a5e6c3';ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(a.x,a.y-a.z-72,44,76,0,0,TAU);ctx.stroke();
    ctx.globalAlpha=.24;ctx.beginPath();ctx.ellipse(a.x,a.y-a.z,46,12,0,0,TAU);ctx.stroke();ctx.restore();
  }
}
function healthBar(a) {
  if (a.dead || (a.hp === a.maxHp && a.state !== 'windup' && a.type !== 'warden'&&!a.supportShield)) return;
  const size=a.type==='warden'?100:48;
  const height=a.bossId?({forge_keeper:235,veil_weaver:235,rift_sovereign:250,architect:245}[a.bossId]||224):({sentinel:150,archer:150,brute:168,warden:224}[a.type]||150);
  const x=a.x-size/2, y=a.y-a.z-height-12;
  ctx.fillStyle='#07121cdd';ctx.fillRect(x-2,y-2,size+4,8);
  ctx.fillStyle=a.type==='warden'?'#c49afa':'#cc7286';ctx.fillRect(x,y,size*a.hp/a.maxHp,4);
  if(a.type==='brute'&&a.shield>0){ctx.fillStyle='#d6ba72';ctx.fillRect(x,y+6,size*a.shield/a.maxShield,2);}
  if(a.supportShield>0){ctx.fillStyle='#a5e6c3';ctx.fillRect(x,y+9,size*clamp(a.supportShield/18,0,1),2);}
  if(a.state==='windup'&&!a.bossId&&a.role){
    const names={duelist:'Duelista',charger:'Rompedor',marksman:'Atirador',hexer:'Gravador',cantor:'Cantor',bulwark:'Baluarte'};
    ctx.save();ctx.font='15px Georgia';ctx.textAlign='center';ctx.fillStyle='#09151fee';
    const name=names[a.role]||'',width=ctx.measureText(name).width+14;
    ctx.fillRect(a.x-width/2,y-23,width,20);ctx.fillStyle=a.role==='cantor'?'#b1e4c9':a.role==='hexer'?'#d7b4f6':'#eed5ad';
    ctx.fillText(name,a.x,y-8);ctx.restore();
  }
}
function drawTelegraph(a) {
  if(a.state!=='windup')return;
  const dir=a.attackDirection||a.facing;const angle=Math.atan2(dir.y,dir.x);
  const y=a.y-a.z; const radius=a.attackKind==='bolt'?50:a.attackRange||({sentinel:88,brute:110,warden:138,archer:50}[a.type]||75);
  const target=a.attackTarget||a,progress=clamp(1-a.timer/(a.attackWindup||1),0,1);
  if(a.attackKind==='charge'){
    ctx.save();ctx.translate(a.x,y);ctx.rotate(angle);
    const width=a.attackRadius||28,length=radius;
    ctx.fillStyle='#ef9a6824';ctx.strokeStyle='#ffc38b';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.moveTo(0,-width);ctx.lineTo(length-width,-width);ctx.lineTo(length,0);ctx.lineTo(length-width,width);ctx.lineTo(0,width);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#ffd09a';ctx.globalAlpha=.3+progress*.6;
    ctx.beginPath();ctx.moveTo(length*progress-18,-10);ctx.lineTo(length*progress,0);ctx.lineTo(length*progress-18,10);ctx.fill();ctx.restore();return;
  }
  if(['hex','forge_marks','veil_marks','architect_marks'].includes(a.attackKind)){
    const r=a.attackKind==='hex'?a.attackRadius:(a.attackKind==='veil_marks'?115:85),tx=target.x,ty=target.y-(floorAt(target.x,target.y)??target.z);
    ctx.save();ctx.strokeStyle='#d1a8f4';ctx.lineWidth=2.5;
    ctx.setLineDash([7,6]);ctx.beginPath();ctx.moveTo(a.x,y-58);ctx.quadraticCurveTo((a.x+tx)/2,Math.min(y,ty)-95,tx,ty);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle='#ba80dd13';ctx.beginPath();ctx.arc(tx,ty,r,0,TAU);ctx.fill();ctx.stroke();
    ctx.lineWidth=4;ctx.beginPath();ctx.arc(tx,ty,r-7,-Math.PI/2,-Math.PI/2+progress*TAU);ctx.stroke();ctx.restore();return;
  }
  if(a.attackKind==='ward'){
    ctx.save();ctx.strokeStyle='#a5e6c3';ctx.lineWidth=2.2;ctx.globalAlpha=.6+progress*.4;
    ctx.beginPath();ctx.ellipse(a.x,y-58,24+progress*13,38+progress*18,0,0,TAU);ctx.stroke();
    ctx.beginPath();ctx.moveTo(a.x,y-110);ctx.lineTo(a.x-9,y-97);ctx.lineTo(a.x,y-84);ctx.lineTo(a.x+9,y-97);ctx.closePath();ctx.stroke();ctx.restore();return;
  }
  if(['void_ring','radial','fan','veil_cross'].includes(a.attackKind)){
    ctx.save();ctx.translate(a.x,y-40);ctx.strokeStyle='#d1a9f2';ctx.lineWidth=2;ctx.globalAlpha=.5+progress*.4;
    const count=(a.phase===2?12:8)+(game.state.corruption>=3?2:0);
    const angles=a.attackKind==='void_ring'?Array.from({length:count},(_,i)=>i*TAU/count):
      a.attackKind==='veil_cross'?(a.phase===2?[-.5,-.25,0,.25,.5,Math.PI-.2,Math.PI+.2]:[-.32,0,.32,Math.PI]):
      a.attackKind==='radial'?[-.48,-.24,0,.24,.48]:[-.19,0,.19];
    for(const offset of angles){const a2=angle+offset;ctx.beginPath();ctx.moveTo(Math.cos(a2)*25,Math.sin(a2)*25);ctx.lineTo(Math.cos(a2)*145,Math.sin(a2)*145);ctx.stroke();}
    ctx.restore();return;
  }
  const spread=a.type==='warden'?Math.acos(-.1):a.type==='archer'?.25:Math.acos(.35);
  ctx.save();ctx.translate(a.x,y);ctx.rotate(angle);
  ctx.fillStyle='#e3a45425';ctx.strokeStyle='#f0bd77';ctx.lineWidth=2.5;
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,radius,-spread,spread);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.restore();
  if(a.type==='archer'){
    ctx.save();ctx.setLineDash([9,9]);ctx.strokeStyle='#ba8aec77';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(a.x,a.y-a.z-60);ctx.lineTo(target.x,target.y-target.z-42);ctx.stroke();ctx.restore();
  }
}
function drawHazardWarnings() {
  for(const hazard of game.state.hazards||[]){
    if(hazard.state!=='warning')continue;
    const progress=clamp(1-hazard.timer/(hazard.windup||1),0,1);
    ctx.save();ctx.strokeStyle=hazard.color||'#efad91';ctx.lineWidth=2;ctx.globalAlpha=.7;
    ctx.beginPath();ctx.arc(hazard.x,hazard.y-hazard.z,hazard.radius,0,TAU);ctx.stroke();
    ctx.lineWidth=4;ctx.globalAlpha=1;ctx.beginPath();ctx.arc(hazard.x,hazard.y-hazard.z,hazard.radius-6,-Math.PI/2,-Math.PI/2+progress*TAU);ctx.stroke();ctx.restore();
  }
}
function drawBolt(p) {
  ctx.save();ctx.translate(p.x,p.y-p.z);ctx.rotate(Math.atan2(p.vy,p.vx));
  ctx.shadowColor='#bc6bff';ctx.shadowBlur=14;ctx.strokeStyle='#e1c1ff';ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(-20,0);ctx.lineTo(14,0);ctx.lineTo(6,-6);ctx.moveTo(14,0);ctx.lineTo(6,6);ctx.stroke();ctx.restore();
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
    if(e.type==='lightning_chain'){drawRunicChain(ctx,e,clock,{reducedMotion});continue;}
    if(e.type==='ward_link'&&e.to){
      ctx.save();ctx.globalAlpha=clamp(e.ttl/e.maxTtl,0,1)*.75;ctx.strokeStyle='#b5eccd';ctx.lineWidth=2.5;
      const from=e.from||e,to=e.to;ctx.beginPath();ctx.moveTo(from.x,from.y-from.z-65);
      ctx.bezierCurveTo(from.x,from.y-from.z-125,to.x,to.y-to.z-140,to.x,to.y-to.z-70);ctx.stroke();ctx.restore();continue;
    }
    if(['dash','hit','hurt','death'].includes(e.type))continue;
    const t=1-e.ttl/e.maxTtl, r=e.radius*(.3+t*.7);
    ctx.save();ctx.globalAlpha=(1-t)*.7;ctx.strokeStyle=e.color||'#8ef7e8';ctx.lineWidth=e.type==='parry'?4:2;
    ctx.beginPath();ctx.ellipse(e.x,e.y-e.z,r,r*.35,0,0,TAU);ctx.stroke();ctx.restore();
  }
}
function missionProps() {
  return getMissionTargets(game.state).filter(t=>!['ward','portal'].includes(t.type)&&
    (t.type==='seal'||t.type==='rune'||t.type==='valve'||t.active)&&(!t.complete||['seal','rune','valve'].includes(t.type)))
    .map(t=>({...t,kind:t.type,restored:t.complete}));
}
function drawMissionProp(prop) {
  const view=getMissionView(game.state), selected=view.target?.id===prop.id;
  if(prop.type==='side_portal'){
    ctx.save();ctx.filter='hue-rotate(95deg)';
    drawFissure(ctx,clock,{active:true,reducedMotion,x:prop.x,y:prop.y-prop.z-85,scale:.6});ctx.restore();
    ctx.save();ctx.textAlign='center';ctx.font='14px Georgia';ctx.fillStyle='#dcc2f5';ctx.fillText('Oficina do Arquiteto',prop.x,prop.y+25);ctx.restore();return;
  }
  if(drawCampaignObjective(ctx,prop,clock,{selected,reducedMotion}))return;
  const x=prop.x,y=prop.y-prop.z, pulse=reducedMotion?1:.88+Math.sin(clock*2.3)*.12;
  ctx.save();ctx.translate(x,y);
  const color=prop.kind==='echo'?'#bea3ed':prop.restored?'#86e9d2':'#c9af7c';
  const glow=ctx.createRadialGradient(0,-18,2,0,-18,selected?75:45);
  glow.addColorStop(0,prop.kind==='echo'?'#9972e233':prop.restored?'#67debb33':'#aa864c16');
  glow.addColorStop(1,'#0a172200');ctx.fillStyle=glow;ctx.fillRect(-80,-100,160,160);
  // Chipped, engraved stone and a suspended memory: original vector props,
  // using the same ink / petroleum / old bronze palette as the illustrated room.
  ctx.fillStyle='#0b1b27';ctx.strokeStyle='#0a111a';ctx.lineWidth=5;
  ctx.beginPath();ctx.moveTo(-30,4);ctx.lineTo(-24,-9);ctx.lineTo(-12,-13);
  ctx.lineTo(17,-10);ctx.lineTo(31,2);ctx.lineTo(22,12);ctx.lineTo(-23,13);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle='#50606a';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.moveTo(-23,0);ctx.lineTo(-9,-6);ctx.lineTo(17,-5);ctx.lineTo(23,1);ctx.moveTo(-10,4);ctx.lineTo(-14,12);ctx.moveTo(8,6);ctx.lineTo(18,8);ctx.stroke();
  if(prop.kind==='echo') {
    const float=reducedMotion?0:Math.sin(clock*2.1)*3;
    ctx.translate(0,-40+float);ctx.globalAlpha=pulse;
    ctx.fillStyle='#1b2345';ctx.strokeStyle='#171724';ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(0,-24);ctx.bezierCurveTo(-7,-8,-17,-9,-13,3);
    ctx.lineTo(-4,18);ctx.lineTo(0,26);ctx.lineTo(5,15);ctx.lineTo(14,2);ctx.bezierCurveTo(16,-8,5,-11,0,-24);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=2;ctx.shadowColor=color;ctx.shadowBlur=selected?13:6;
    ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(-6,-1);ctx.lineTo(4,5);ctx.lineTo(0,17);
    ctx.moveTo(-6,-1);ctx.lineTo(6,-5);ctx.moveTo(4,5);ctx.lineTo(-4,9);ctx.stroke();
    ctx.shadowBlur=0;
    for(let i=0;i<4;i++) {const v=(clock*12+i*13)%56;ctx.globalAlpha=(1-v/56)*.65;ctx.fillStyle=color;ctx.fillRect(Math.sin(v*.09+i)*19,-v,1.6,3);}
  } else {
    ctx.translate(0,-8);ctx.fillStyle='#142d36';ctx.strokeStyle='#101822';ctx.lineWidth=4;
    ctx.beginPath();ctx.moveTo(-21,0);ctx.lineTo(-18,-43);ctx.lineTo(-7,-58);ctx.lineTo(9,-58);ctx.lineTo(21,-44);ctx.lineTo(18,-2);ctx.lineTo(6,6);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle='#7b7969';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(-14,-8);ctx.lineTo(-12,-42);ctx.lineTo(-4,-51);ctx.lineTo(6,-51);ctx.lineTo(14,-42);ctx.lineTo(12,-9);ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=2;ctx.globalAlpha=prop.restored?1:selected?pulse:.4;
    ctx.shadowColor=color;ctx.shadowBlur=selected||prop.restored?10:0;
    ctx.beginPath();ctx.moveTo(0,-46);ctx.lineTo(0,-13);ctx.moveTo(-9,-37);ctx.lineTo(0,-29);ctx.lineTo(9,-37);
    ctx.moveTo(-8,-20);ctx.lineTo(0,-29);ctx.lineTo(8,-20);ctx.stroke();
  }
  ctx.restore();
  if(selected) {
    ctx.save();ctx.textAlign='center';ctx.font='14px Georgia';
    ctx.fillStyle='#07131ee8';const label=prop.name;const width=ctx.measureText(label).width+20;
    ctx.fillRect(x-width/2,y-103,width,24);ctx.fillStyle=color;ctx.fillText(label,x,y-86);ctx.restore();
  }
}
function ambient() {
  const torches=[[300,230],[870,240],[1530,230]].map(([x,y])=>[x*ROOM_SCALE,y*ROOM_SCALE]);
  const biome=getRoomDefinition(game.state).biomeIndex;
  const flame=biome===2?'#b4c5ff':biome===3?'#efb4e5':'#f2bd74';
  for(const [x,y] of torches){
    ctx.save();ctx.globalCompositeOperation='screen';const radius=95+Math.sin(clock*5+x)*9;
    const g=ctx.createRadialGradient(x,y,3,x,y,radius);g.addColorStop(0,flame+'18');g.addColorStop(1,flame+'00');ctx.fillStyle=g;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);ctx.restore();
    for(let i=0;i<6;i++){const k=(clock*(12+i*2)+i*21)%110;ctx.globalAlpha=(1-k/110)*.65;ctx.fillStyle=flame;ctx.fillRect(x+Math.sin(k*.08+i)*12,y-k,1.5,2.5);}ctx.globalAlpha=1;
  }
  for(let i=0;i<23;i++){
    const x=(i*89.6+Math.sin(clock*.19+i)*21)%WORLD.width, y=160+(i*121.4-clock*(2+i%3))%(WORLD.height-200);
    ctx.globalAlpha=.08+Math.sin(clock*.6+i)**2*.12;ctx.fillStyle='#b7d9dc';ctx.fillRect(x,y,1.8,1.8);
  }ctx.globalAlpha=1;
}
function render(dt) {
  if(!loaded||!inGame)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#061019';ctx.fillRect(0,0,w,h);
  updateCamera(dt);
  const j=reducedMotion?0:shake; const sx=(Math.random()-.5)*j,sy=(Math.random()-.5)*j;
  ctx.translate(camera.x+sx,camera.y+sy);ctx.scale(camera.scale,camera.scale);
  const currentRoom=getRoomDefinition(game.state);
  const roomArt=game.state.roomIndex===1?art.echoes:game.state.roomIndex===11?art.crypt:
    ({1:art.forges,2:art.crypt,3:art.throne}[currentRoom.biomeIndex]||art.room);
  ctx.drawImage(roomArt,0,0,WORLD.width,WORLD.height);
  // Replace only the former doorway. The approved floor, stairs, torches and
  // room framing continue to come from the original illustration.
  if(game.state.roomIndex===0)ctx.drawImage(art.riftWall,1105/1600*art.riftWall.width,0,390/1600*art.riftWall.width,335/1000*art.riftWall.height,1105*ROOM_SCALE,0,390*ROOM_SCALE,335*ROOM_SCALE);
  drawFissure(ctx,clock,{active:game.state.portalActive,reducedMotion,x:WORLD.portal.x,y:225*ROOM_SCALE,scale:ROOM_SCALE});ambient();
  drawEnvironmentGround(ctx,game.state.props||[],clock,{reducedMotion});
  drawHazards(ctx,game.state.hazards,clock,{reducedMotion});
  const p=game.state.player;
  drawHeroCastGround(ctx,p,game.state,{time:clock,reducedMotion});
  if(game.state.status==='playing'&&p.dashTimer>0&&clock-lastGhost>.025){lastGhost=clock;ghosts.push({ actor:{...p,facing:{...p.facing},attackFacing:{...p.attackFacing}},pose:animator.pose(p,true),life:.2 });}
  for(const g of ghosts)actorSprite(g.actor,true,g.life/.2,true,g.pose);
  const actors=[...game.state.enemies.filter(e=>!e.dead),{...p,isHero:true},...missionProps(),
    ...(game.state.props||[]).map(prop=>({...prop,isEnvironment:true}))].sort((a,b)=>(a.y-a.z)-(b.y-b.z));
  for(const a of actors){
    if(a.isEnvironment){drawEnvironmentProp(ctx,a,clock,{image:art.environment,frames:environmentSprites.frames,reducedMotion});continue;}
    if(a.kind){drawMissionProp(a);continue;}
    shadow(a,a.isHero?31:a.type==='warden'?46:31);actorSprite(a,!!a.isHero);if(!a.isHero)healthBar(a);
  }
  drawSpirit(p);
  if(['warrior','tank','demon'].includes(game.state.classId))drawMagicSlash(ctx,p,clock,{reducedMotion});
  for(const projectile of game.state.projectiles){
    if(drawCampaignProjectile(ctx,projectile,clock,{reducedMotion}))continue;
    if(projectile.type==='wave'){
      ctx.save();if(projectile.element==='shadow')ctx.filter='hue-rotate(95deg)';else if(projectile.element==='fire')ctx.filter='hue-rotate(200deg)';
      drawMagicWave(ctx,projectile,clock,{reducedMotion});ctx.restore();
    }
    else if(projectile.type==='lightning')drawRunicLightning(ctx,projectile,clock,{reducedMotion});
    else drawBolt(projectile);
  }
  drawEffects();
  // Enemy intent stays legible above the player's magical trails and bursts.
  for(const e of game.state.enemies)drawTelegraph(e);
  drawHazardWarnings();
  for(const q of particles){ctx.globalAlpha=clamp(q.life/q.maxLife,0,1);ctx.fillStyle=q.color;ctx.fillRect(q.x-q.size/2,q.y-q.size/2,q.size,q.size);}ctx.globalAlpha=1;
  ctx.font='bold 20px Georgia';ctx.textAlign='center';
  for(const n of numbers){ctx.globalAlpha=clamp(n.life*2,0,1);ctx.fillStyle='#071822';ctx.fillText(n.text,n.x+1,n.y+1);ctx.fillStyle=n.color;ctx.fillText(n.text,n.x,n.y);}ctx.globalAlpha=1;
  if(game.state.portalActive){ctx.font='16px Georgia';ctx.fillStyle='#c4f8e9';ctx.textAlign='center';ctx.fillText('Atravesse a Fenda',WORLD.portal.x,WORLD.portal.y-WORLD.portal.z+45);}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const vignette=ctx.createRadialGradient(w/2,h*.5,h*.3,w/2,h*.5,Math.max(w,h)*.72);vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#020b1760');ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);
}
function animate(now) {
  const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;clock+=dt;
  if(loaded){
    syncTouchControls();
    input.setPlayerPosition?.(game.state.player);
    const command=input.read();
    if(inGame&&game.state.status==='playing'&&!touch?.portraitBlocked){
      game.tick(dt,command);animator.update(game.state,dt);
    }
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
  render(dt);
  titleScene?.render(clock,{visible:!inGame&&!overlay&&!document.hidden&&document.hasFocus(),reducedMotion});
  requestAnimationFrame(animate);
}

async function boot() {
  if(!ctx)throw new Error('Este navegador não disponibilizou Canvas 2D.');
  audio=new RiftAudio();input=new InputController(canvas,toWorld);input.onPause=togglePause;
  touch=new TouchControls({root:$('touch-controls'),onPause:pauseForTouch,onOrientationChange:pauseForOrientation,
    onGesture:()=>{input.lastDevice='touch';input.pointerActive=false;activateAudio();}});
  input.setTouchSource(touch);
  profile=readProfile();setupCampaignUI();
  window.__riftGameAudio=()=>audio.getCaptureStream?.();
  bindUI();resize();saved=readSave();updateContinue();
  void loadTitleScene();
  const metadata=fetch('./assets/sprites.json').then(r=>{if(!r.ok)throw new Error('Metadados da arte indisponíveis.');return r.json();});
  const motionMetadata=fetch('./assets/animation-atlases.json').then(r=>{if(!r.ok)throw new Error('Metadados da animação indisponíveis.');return r.json();});
  const environmentMetadata=fetch('./assets/environment-props.json').then(r=>{if(!r.ok)throw new Error('Metadados do cenário indisponíveis.');return r.json();});
  const campaignMetadata=fetch('./assets/hero-campaign.json').then(r=>{if(!r.ok)throw new Error('Metadados dos protagonistas indisponíveis.');return r.json();});
  const bossMetadata=fetch('./assets/boss-campaign.json').then(r=>{if(!r.ok)throw new Error('Metadados dos chefes indisponíveis.');return r.json();});
  await Promise.all([
    imageLoad('room','./assets/room.webp'),imageLoad('riftWall','./assets/room-fenda.webp'),imageLoad('hero','./assets/hero-sheet.webp'),imageLoad('enemies','./assets/enemies-sheet.webp'),
    imageLoad('heroMove','./assets/hero-move.webp'),imageLoad('enemyMoveA','./assets/enemy-move-a.webp'),imageLoad('enemyMoveB','./assets/enemy-move-b.webp'),
    imageLoad('echoes','./assets/room-echoes.webp'),imageLoad('environment','./assets/environment-props.webp'),
    imageLoad('forges','./assets/room-forges.webp'),imageLoad('crypt','./assets/room-crypt.webp'),imageLoad('throne','./assets/room-throne.webp'),
    imageLoad('male','./assets/hero-campaign-male.webp'),imageLoad('female','./assets/hero-campaign-female.webp'),
    imageLoad('campaignBosses','./assets/boss-campaign.webp'),
    metadata.then(data=>{sprites=data;}),motionMetadata.then(data=>{motionSprites=data;}),environmentMetadata.then(data=>{environmentSprites=data;}),
    campaignMetadata.then(data=>{campaignSprites=data;}),bossMetadata.then(data=>{bossSprites=data;})
  ]);
  heroPalettes.male=createHeroPaletteCache(art.male,Catalog.PALETTES);
  heroPalettes.female=createHeroPaletteCache(art.female,Catalog.PALETTES);
  animator=new MotionAnimator(motionSprites);animator.reset(game.state);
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
