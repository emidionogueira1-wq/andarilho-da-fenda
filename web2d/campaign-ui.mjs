/** Campaign presentation, independent of engine and persistence.
 *
 * createCampaignUI({root?, onStart(profile), onContinue(), onSelectClass(id),
 *   onCustomize({gender,paletteId}), onBuyUpgrade(id), onToggleAmulet(id),
 *   onSelectCorruption(level), onClose({view}), onRender({view,profile,catalog,preview})})
 *
 * Methods:
 *   renderHub(profile, catalog, {canContinue,runSummary,message}={})
 *   renderMap(state, catalog, {profile,returnTo='game'}={})
 *   renderJournal(profile, catalog, {returnTo='game'}={})
 *   showPrologue({onComplete,replay=false}={})
 *   showEnding({state,profile,catalog,ending,earned,onHub,onComplete}={})
 *   showCredits({onComplete}={}), close(), destroy(), get view()
 *
 * catalog accepts the engine module's CLASSES, PALETTES, UPGRADES, AMULETS,
 * BIOMES, ROOMS, BOSSES, JOURNAL and CAMPAIGN. Lower-case aliases also work.
 * Profile-changing callbacks may return profile or {profile,message}, including
 * a Promise; false/{ok:false,message} leaves the selection unchanged. A caller
 * may instead call renderHub with its authoritative updated model. No model is
 * mutated here. No storage, engine imports, timers or background input surfaces.
 */

export const CAMPAIGN_UI_VERSION = '1.0.0-campaign';
export const PROLOGUE = Object.freeze([
  Object.freeze({speaker:'A lembrança que resistiu',title:'Quando os nomes se apagaram',
    text:'A Fenda não tomou primeiro as muralhas. Tomou os nomes. As casas ficaram de pé, mas ninguém sabia por quem voltar.'}),
  Object.freeze({speaker:'O Vigia',title:'Um juramento entre as pedras',
    text:'No Santuário, alguém continuou a guardar a passagem. Esqueceu o rosto, a casa e a própria voz. Só a promessa permaneceu.'}),
  Object.freeze({speaker:'A travessia',title:'Leve uma lembrança consigo',
    text:'Você consegue ouvir o que ficou. Atravesse as ruínas, liberte suas vozes e devolva cada lembrança a um Selo. A primeira espera junto à parede oeste.'}),
]);

const ROMAN = ['I','II','III','IV','V','VI'];
const WEAPONS = {sword:'Espada',hammer:'Martelo',bow:'Arco',staff:'Cajado',grimoire:'Grimório',claws:'Garras'};
const CLASS_SYMBOLS = {
  warrior:'M32 5 40 18 36 42h-8l-4-24 8-13Zm0 7v29M18 39l14 6 14-6 2 6-12 5-4-3-4 3-12-5 2-6Zm11 10h6v10h-6zM32 59v3',
  tank:'M32 5c-8 5-16 7-23 8l3 23c2 12 9 20 20 27 11-7 18-15 20-27l3-23c-7-1-15-3-23-8ZM17 19l3 17c2 8 6 14 12 19 6-5 10-11 12-19l3-17-15-6-15 6Zm15 1v26m-8-18h16m-18 9h20',
  ranger:'M18 5c34 4 34 50 0 54 14-10 20-17 20-27S32 15 18 5Zm0 0 7 27-7 27M5 32h50m-8-8 8 8-8 8M9 26l7 6-7 6',
  mage:'m31 4 9 14-9 17-9-17 9-14Zm0 7v15m-6-8h12M31 35v26M22 42l9 5 9-5M13 22c-8 9-6 22 1 28m35-28c8 9 6 22-1 28M7 13l5 2m40-3 5-3M17 57l4-2m25 2-4-2',
  warlock:'M8 16c10-4 17-2 24 3 7-5 14-7 24-3v35c-9-4-17-2-24 4-7-6-15-8-24-4V16Zm24 3v36M14 24l11 3m-11 5 11 3m-11 5 11 3m14-16 11-3m-11 11 11-3m-11 11 11-3M24 7l8-5 8 5m-8-5v11',
  demon:'M15 13c-8-5-11-9-9-13 12 5 17 13 15 22m28-9c8-5 11-9 9-13-12 5-17 13-15 22M15 22l6 25 11 12 11-12 6-25-17 7-17-7Zm8 9 5 3m13-3-5 3M28 46l4-6 4 6M8 31l3 14 7 7m38-21-3 14-7 7',
  vitality:'M32 54C14 40 5 28 12 17c6-9 17-6 20 1 3-7 14-10 20-1 7 11-2 23-20 37ZM32 27v17m-8-9h16M7 46l7 4m43-4-7 4',
  power:'m33 4 8 12-5 23-8 1-5-21L33 4ZM16 36l14 7 16-5 3 7-15 5-18-7v-7Zm13 13 7 2-4 10-7-2 4-10ZM10 13l6 7m34-8-5 8',
  flasks:'M24 5h16v8H24V5Zm3 8v13L14 43c-6 14 30 22 36 6 2-5-4-12-13-23V13M22 38c8 3 15-4 23 1M22 44l-2 5m12-15v11m-5-5h10',
  slots:'M13 15h10l6 12-6 12H13L7 27l6-12Zm28 0h10l6 12-6 12H41l-6-12 6-12ZM27 35h10l6 12-6 12H27l-6-12 6-12ZM18 20v14m28-14v14M32 40v14M23 7l9-4 9 4',
  ember_heart:'M32 57C10 45 9 31 22 14c-1 11 4 16 7 17-2-14 10-17 8-29 18 20 26 39 9 50L32 57Zm0-9c10-5 7-12 2-18 0 6-10 10-2 18Z',
  wind_knot:'M8 24c16-17 36 4 46-10M8 40c16 17 36-4 46 10M17 12l31 39M17 52l31-39M14 30c-8 5-3 16 6 13l25-22c10-8 17 8 7 13M23 8l9-5 9 5m-18 48 9 5 9-5',
  runic_lens:'M32 5 56 32 32 59 8 32 32 5Zm0 10 15 17-15 17-15-17 15-17ZM20 32h24M32 19v26M3 16l5 4m48 24 5 4M3 48l5-4m48-24 5-4',
  iron_memory:'M32 7 51 16v23L32 58 13 39V16L32 7Zm-9 13h18v18L32 47l-9-9V20Zm9 0v27M18 9l-5-5m33 5 5-5M8 52l7-6m41 6-7-6',
  deep_vessel:'M16 16h32l-3 29c-1 16-25 16-26 0l-3-29Zm2 3c8 4 20 4 28 0M23 26l3 15m15-15-3 15M32 5v8m-7-5 7-5 7 5M23 51h18M14 6l3 5m33-5-3 5',
  oath_fragment:'m31 4 13 14-6 14 8 9-14 20-13-20 8-11-9-13 13-13Zm0 11-3 14 7 11-3 12M8 23l8 3m32 2 8-3M8 48l8-3m32 2 8 3',
  map:'M8 13l16-6 16 8 16-6v43l-16 6-16-8-16 6V13Zm16-6v43m16-35v43M14 33l5-5m10 5 6 5m11-10 5-5',
  journal:'M13 8h34l5 5v44H13c-7 0-7-11 0-11h39M15 8v38m10-23h16M25 30h12M25 17h8M13 51h32',
  corruption:'M32 4 39 20l15-2-7 15 11 12-18 2-8 14-8-14-18-2 11-12-7-15 15 2 7-16Zm0 17 9 11-9 11-9-11 9-11Z',
  lock:'M18 29v-9a14 14 0 0 1 28 0v9M13 29h38v29H13V29Zm19 9v10m-3 0h6',
  fissure:'m36 3-12 14 8 8-10 14 6 9-7 14m15-59 5 14-6 10 7 11-8 10 4 15M19 14l-5 8m34 22 5 8M12 37l4-3m34-13 5-4',
};

const clone = value => typeof structuredClone==='function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
const asArray = value => Array.isArray(value) ? value : value && typeof value==='object' ? Object.entries(value).map(([id,item])=>({id,...item})) : [];
const list = (catalog,key) => asArray(catalog?.[key] ?? catalog?.[key.toLowerCase()]);
const number = (value,fallback=0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const integer = value => Math.max(0,Math.floor(number(value)));
const countText = value => integer(value).toLocaleString('pt-BR');
const color = (value,fallback='#9ccdc5') => /^#[0-9a-f]{3,8}$/i.test(value||'') ? value : fallback;
const nameOf = item => String(item?.name ?? item?.title ?? item?.id ?? '');
const catalogData = catalog => catalog?.CAMPAIGN ?? catalog?.campaign ?? {};
const mainRooms = catalog => list(catalog,'ROOMS').filter(room=>!room.optional);
const roomIndex = room => number(room?.index,-1);
const completed = (profile,room) => (profile?.clearedRooms||[]).some(value=>value===room.index||value===room.id||value===String(room.index));
const equippedIds = profile => Array.isArray(profile?.amulets) ? profile.amulets : [];
const slotsFor = profile => Math.min(3,1+integer(profile?.upgrades?.slots));

function element(doc,tag,className='',text){
  const node=doc.createElement(tag);if(className)node.className=className;
  if(text!==undefined)node.textContent=String(text);return node;
}
function icon(doc,id,className='campaign-icon'){
  const node=element(doc,'span',className);node.setAttribute('aria-hidden','true');
  const path=CLASS_SYMBOLS[id]||CLASS_SYMBOLS.fissure;
  node.innerHTML=`<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false"><path d="${path}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return node;
}
function button(doc,text,fn,{className='campaign-button',key='',back=false,disabled=false}={}){
  const node=element(doc,'button',className,text);node.type='button';node.disabled=disabled;
  if(key)node.dataset.focusKey=key;if(back)node.setAttribute('data-gamepad-back','');
  if(fn)node.addEventListener('click',fn);return node;
}
function titleBlock(doc,kicker,title,description){
  const block=element(doc,'div','campaign-title-block');
  if(kicker)block.append(element(doc,'p','campaign-eyebrow',kicker));
  const heading=element(doc,'h2','',title);heading.id='campaign-title';block.append(heading);
  if(description)block.append(element(doc,'p','campaign-introduction',description));return block;
}
function heading(doc,title,description=''){
  const block=element(doc,'header','campaign-section-heading');block.append(element(doc,'h3','',title));
  if(description)block.append(element(doc,'p','',description));return block;
}
function selectable(doc,label,selected,fn,key,className='campaign-choice'){
  const b=button(doc,label,fn,{className,key});b.setAttribute('aria-pressed',String(selected));return b;
}
function focusable(panel){
  return [...panel.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),[tabindex="0"]')]
    .filter(node=>!node.closest('[hidden]')&&node.getClientRects().length>0);
}

export function createCampaignUI(options={}){
  const doc=options.root?.ownerDocument ?? globalThis.document;
  if(!doc)throw new TypeError('A interface da campanha precisa de um documento.');
  let panel=options.root;
  if(!panel)panel=doc.getElementById('campaign-panel');
  let created=false;
  if(!panel){panel=element(doc,'section','campaign-panel');panel.id='campaign-panel';(doc.getElementById('app')||doc.body).append(panel);created=true;}
  panel.classList.add('campaign-panel');panel.setAttribute('data-input-surface','');
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','campaign-title');
  panel.hidden=true;panel.inert=true;panel.setAttribute('inert','');
  let view='', profile={}, catalog={}, hubOptions={}, hubTab='prepare', serial=0, busy=false, disposed=false;
  let previousFocus=null, activeReturn='game', activeState=null, sequenceEnd=null;

  function status(message){
    const node=panel.querySelector('#campaign-status');
    if(node){node.textContent=String(message||'');node.hidden=!message;}
  }
  function focus(key=''){
    queueMicrotask(()=>{
      if(disposed||panel.hidden||panel.inert)return;
      const controls=focusable(panel),target=controls.find(node=>node.dataset.focusKey===key)||
        panel.querySelector('[data-default-focus]:not(:disabled)')||controls[0];
      target?.focus({preventScroll:true});
    });
  }
  function close(){
    if(disposed)return;
    serial++;panel.hidden=true;panel.inert=true;panel.setAttribute('inert','');panel.dataset.view='';view='';busy=false;
  }
  function notifyClose(){
    const oldView=view;close();options.onClose?.({view:oldView});
    if(previousFocus?.isConnected&&!previousFocus.closest('[hidden]'))previousFocus.focus({preventScroll:true});
  }
  function show(nextView,content,{focusKey='',background='sanctuary'}={}){
    if(disposed)return;
    if(panel.hidden)previousFocus=doc.activeElement;
    serial++;view=nextView;panel.hidden=false;panel.inert=false;panel.removeAttribute('inert');
    panel.dataset.view=nextView;panel.dataset.background=background;
    const art=element(doc,'div','campaign-backdrop');art.setAttribute('aria-hidden','true');
    const shade=element(doc,'div','campaign-shade');shade.setAttribute('aria-hidden','true');
    const message=element(doc,'p','campaign-status');message.id='campaign-status';message.setAttribute('role','status');message.setAttribute('aria-live','polite');message.hidden=true;
    panel.replaceChildren(art,shade,content,message);focus(focusKey);
    options.onRender?.({view,profile:clone(profile),catalog,preview:panel.querySelector('#hub-preview')});
  }
  function updateModel(result){
    const next=result?.profile ?? (result&&typeof result==='object'&&Object.hasOwn(result,'essence')?result:null);
    if(next)profile=clone(next);
    return String(result?.message||'');
  }
  async function act(callback,args,{after=null,focusKey='',message=''}={}){
    if(busy||disposed)return;
    if(typeof options[callback]!=='function'){status('Esta escolha ainda não está disponível.');return;}
    const before=serial;busy=true;panel.setAttribute('aria-busy','true');
    try{
      const result=await options[callback](...args);
      const response=updateModel(result);
      if(disposed||serial!==before)return;
      if(result===false||result?.ok===false){status(response||'Não foi possível aplicar esta escolha.');return;}
      if(after)after();else drawHub(focusKey);
      if(response||message)status(response||message);
    }catch(error){
      if(!disposed&&serial===before)status(error?.message||'Não foi possível aplicar esta escolha. Tente novamente.');
    }finally{busy=false;panel.removeAttribute('aria-busy');}
  }
  function topbar(doc,title='Santuário'){
    const bar=element(doc,'header','campaign-topbar');
    const brand=element(doc,'div','campaign-brand');brand.append(icon(doc,'fissure'),element(doc,'span','',title));
    const balance=element(doc,'div','campaign-balance');balance.append(icon(doc,'runic_lens'),element(doc,'strong','',countText(profile.essence)),element(doc,'span','','Essências'));
    bar.append(brand,balance);return bar;
  }
  function backButton(label='Voltar',fn=notifyClose){
    return button(doc,label,fn,{className:'campaign-back',key:'back',back:true});
  }
  function backToOrigin(){
    if(activeReturn==='hub')drawHub('nav-'+(view==='map'?'map':'journal'));else notifyClose();
  }
  function nav(){
    const node=element(doc,'nav','hub-nav');node.setAttribute('aria-label','Estações do Santuário');node.setAttribute('data-focus-grid','');
    const tabs=[['prepare','Preparação'],['forge','Forja'],['amulets','Amuletos'],['map','Mapa'],['journal','Diário']];
    for(const [id,label]of tabs){
      const selected=hubTab===id;
      const b=selectable(doc,label,selected,()=>{
        if(id==='map')renderMap(hubOptions.runSummary||{},catalog,{profile,returnTo:'hub'});
        else if(id==='journal')renderJournal(profile,catalog,{returnTo:'hub'});
        else {hubTab=id;drawHub('nav-'+id);}
      },'nav-'+id,'hub-nav-button');
      if(selected)b.setAttribute('aria-current','page');node.append(b);
    }
    return node;
  }
  function classDefinition(){return list(catalog,'CLASSES').find(item=>item.id===profile.classId)||list(catalog,'CLASSES')[0]||{};}
  function paletteDefinition(){return list(catalog,'PALETTES').find(item=>item.id===profile.paletteId)||list(catalog,'PALETTES')[0]||{};}
  function preview(){
    const cls=classDefinition(),pal=paletteDefinition(),figure=element(doc,'figure','hub-avatar');
    figure.style.setProperty('--avatar-color',color(pal.rune??cls.color));
    figure.append(icon(doc,cls.id,'hub-avatar-sigil'));
    const canvas=element(doc,'canvas','hub-preview');canvas.id='hub-preview';canvas.width=360;canvas.height=420;
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`${nameOf(cls)} · ${profile.gender==='female'?'Feminino':'Masculino'} · ${nameOf(pal)}`);
    figure.append(canvas);
    const caption=element(doc,'figcaption','hub-avatar-caption');caption.append(element(doc,'span','',nameOf(pal)),element(doc,'strong','',nameOf(cls)));
    figure.append(caption);return figure;
  }
  function abilityLine(ability,key){
    const node=element(doc,'div','hub-skill');
    const binding=element(doc,'kbd','',key);const copy=element(doc,'div','');
    copy.append(element(doc,'strong','',nameOf(ability)),element(doc,'p','',ability.description||''));
    const detail=[];if(Number.isFinite(ability.cost))detail.push(`${ability.cost} energia`);
    if(Number.isFinite(ability.cooldown))detail.push(`${String(ability.cooldown).replace('.',',')} s de recarga`);
    if(detail.length)copy.append(element(doc,'small','',detail.join(' · ')));node.append(binding,copy);return node;
  }
  function preparation(){
    const area=element(doc,'div','hub-preparation'),cls=classDefinition();
    const identity=element(doc,'section','hub-identity');
    identity.append(heading(doc,'Quem atravessa a Fenda',cls.description||'Escolha como deseja enfrentar a travessia.'));
    const selected=button(doc,'',()=>showClasses(),{className:'hub-selected-class',key:'select-class'});
    selected.append(icon(doc,cls.id),element(doc,'span','hub-selected-name',nameOf(cls)),element(doc,'span','hub-change-label','Trocar classe'));
    identity.append(selected);
    const stats=element(doc,'div','hub-base-stats');
    if(Number.isFinite(cls.hp))stats.append(element(doc,'span','',`${cls.hp} vida base`));
    if(cls.weapon)stats.append(element(doc,'span','',WEAPONS[cls.weapon]||cls.weapon));
    if(Number.isFinite(cls.speedMult))stats.append(element(doc,'span','',`${Math.round(cls.speedMult*100)}% velocidade base`));
    identity.append(stats);
    const gender=element(doc,'fieldset','hub-customize');gender.append(element(doc,'legend','','Gênero'));
    const genders=element(doc,'div','hub-genders');genders.setAttribute('data-focus-grid','');
    for(const [id,label]of [['male','Masculino'],['female','Feminino']])genders.append(selectable(doc,label,profile.gender===id,
      ()=>act('onCustomize',[{gender:id,paletteId:profile.paletteId}],{focusKey:'gender-'+id}),'gender-'+id));
    gender.append(genders);identity.append(gender);
    const palettes=element(doc,'fieldset','hub-customize');palettes.append(element(doc,'legend','','Traje e runas'));
    const swatches=element(doc,'div','hub-palettes');swatches.setAttribute('data-focus-grid','');
    for(const pal of list(catalog,'PALETTES')){
      const b=selectable(doc,'',pal.id===profile.paletteId,()=>act('onCustomize',[{gender:profile.gender,paletteId:pal.id}],{focusKey:'palette-'+pal.id}),'palette-'+pal.id,'palette-choice');
      b.setAttribute('aria-label',`${nameOf(pal)}. ${pal.description||''}`);
      const thread=element(doc,'span','palette-thread');thread.setAttribute('aria-hidden','true');
      for(const value of [pal.cloth,pal.metal,pal.rune,pal.hair]){const part=element(doc,'i','');part.style.backgroundColor=color(value);thread.append(part);}
      b.append(thread,element(doc,'span','',nameOf(pal)));swatches.append(b);
    }
    palettes.append(swatches);identity.append(palettes);area.append(identity);
    const skills=element(doc,'section','hub-skills');skills.append(heading(doc,'Artes desta classe'));
    if(cls.special)skills.append(abilityLine(cls.special,'E / Y'));
    if(cls.secondary)skills.append(abilityLine(cls.secondary,'R / RT'));
    if(cls.ultimate)skills.append(abilityLine(cls.ultimate,'T / R3'));
    else skills.append(element(doc,'p','hub-supreme-note','A habilidade suprema usa Fúria acumulada em combate. T no teclado ou R3 no controle.'));
    skills.append(corruption());area.append(skills);return area;
  }
  function corruption(){
    const block=element(doc,'section','hub-corruption'),unlocked=Math.min(5,integer(profile.maxCorruption));
    const head=element(doc,'div','corruption-heading');head.append(icon(doc,'corruption'),element(doc,'h4','','Corrupção'));block.append(head);
    const levels=element(doc,'div','corruption-levels');levels.setAttribute('data-focus-grid','');levels.setAttribute('aria-label','Nível de Corrupção');
    for(let level=0;level<=5;level++){
      const b=selectable(doc,String(level),integer(profile.corruption)===level,()=>act('onSelectCorruption',[level],{focusKey:'corruption-'+level}),'corruption-'+level,'corruption-level');
      b.disabled=level>unlocked;b.setAttribute('aria-label',level>unlocked?`Corrupção ${level}, bloqueada`:`Corrupção ${level}`);levels.append(b);
    }
    block.append(levels,element(doc,'p','',unlocked?'As cicatrizes da Fenda tornam a próxima incursão mais difícil.':'Conclua a campanha para despertar os níveis de Corrupção.'));
    return block;
  }
  function forge(){
    const body=element(doc,'section','forge-workbench');body.append(heading(doc,'A pedra guarda o que você aprendeu','Melhorias permanentes, aplicadas ao começar uma nova incursão.'));
    const rows=element(doc,'div','upgrade-list');
    for(const item of list(catalog,'UPGRADES')){
      const level=integer(profile.upgrades?.[item.id]),max=integer(item.maxLevel??item.max_level),full=level>=max;
      const cost=integer(item.baseCost??item.base_cost)+level*integer(item.costStep??item.cost_step);
      const row=element(doc,'article','upgrade-row');row.append(icon(doc,item.id,'upgrade-emblem'));
      const copy=element(doc,'div','upgrade-copy');copy.append(element(doc,'h4','',nameOf(item)),element(doc,'p','',item.description||''));
      const marks=element(doc,'div','upgrade-levels');marks.setAttribute('aria-label',`Nível ${level} de ${max}`);
      for(let i=0;i<max;i++){const mark=element(doc,'span',i<level?'is-filled':'');mark.setAttribute('aria-hidden','true');marks.append(mark);}
      marks.append(element(doc,'small','',`${level} / ${max}`));copy.append(marks);row.append(copy);
      const buy=button(doc,'',()=>act('onBuyUpgrade',[item.id],{focusKey:'upgrade-'+item.id,message:`${nameOf(item)} aprimorada.`}),
        {className:'upgrade-buy',key:'upgrade-'+item.id,disabled:full||number(profile.essence)<cost});
      buy.append(element(doc,'strong','',full?'Completo':`${countText(cost)} Essências`),element(doc,'span','',full?'Nível máximo':number(profile.essence)<cost?'Essências insuficientes':'Aprimorar'));
      row.append(buy);rows.append(row);
    }
    body.append(rows);return body;
  }
  function amuletUnlocked(item){
    if(Array.isArray(profile.unlockedAmulets))return profile.unlockedAmulets.includes(item.id);
    if(number(item.unlockRoom,-1)<0)return true;
    const room=list(catalog,'ROOMS').find(r=>roomIndex(r)===item.unlockRoom);return Boolean(room&&completed(profile,room));
  }
  function amulets(){
    const section=element(doc,'section','amulet-workbench');
    section.append(heading(doc,'Leve os nomes que o sustentam','Os amuletos se revelam ao avançar pela campanha. Equipe-os antes de atravessar.'));
    const equipped=equippedIds(profile),capacity=slotsFor(profile),rack=element(doc,'div','amulet-rack');
    rack.setAttribute('aria-label',`${equipped.length} de ${capacity} espaços ocupados`);
    for(let i=0;i<3;i++){
      const id=equipped[i],item=list(catalog,'AMULETS').find(a=>a.id===id),locked=i>=capacity;
      const slot=element(doc,'div',`amulet-slot${locked?' is-locked':''}${item?' is-filled':''}`);
      slot.append(icon(doc,item?.id||(locked?'lock':'slots'),'amulet-slot-emblem'),element(doc,'span','',item?nameOf(item):locked?'Laço fechado':'Espaço livre'),
        element(doc,'small','',locked?'Aprimore Laços da Memória':`Laço ${ROMAN[i]}`));rack.append(slot);
    }
    section.append(rack);
    const grid=element(doc,'div','amulet-collection');grid.setAttribute('data-focus-grid','');
    for(const item of list(catalog,'AMULETS')){
      const unlocked=amuletUnlocked(item),selected=equipped.includes(item.id),full=!selected&&equipped.length>=capacity;
      const row=element(doc,'article',`amulet-entry${!unlocked?' is-locked':''}${selected?' is-equipped':''}`);
      row.append(icon(doc,item.id,'amulet-emblem'));
      const copy=element(doc,'div','amulet-copy');copy.append(element(doc,'h4','',nameOf(item)),element(doc,'p','',item.description||''));
      if(!unlocked){const room=list(catalog,'ROOMS').find(r=>roomIndex(r)===item.unlockRoom);copy.append(element(doc,'small','',`Revele ao concluir ${nameOf(room)||'o próximo trecho da campanha'}.`));}
      const b=button(doc,!unlocked?'Não revelado':selected?'Retirar':full?'Laços ocupados':'Equipar',
        ()=>act('onToggleAmulet',[item.id],{focusKey:'amulet-'+item.id}),{className:'amulet-equip',key:'amulet-'+item.id,disabled:!unlocked||full});
      b.setAttribute('aria-pressed',String(selected));row.append(copy,b);grid.append(row);
    }
    section.append(grid);return section;
  }
  function hubFooter(){
    const footer=element(doc,'footer','hub-footer');
    const current=element(doc,'div','hub-incursion-note');
    const run=hubOptions.runSummary;
    if(hubOptions.canContinue){
      const cls=list(catalog,'CLASSES').find(c=>c.id===run?.classId);
      current.append(element(doc,'strong','','Uma incursão está salva'),element(doc,'p','',
        [cls&&nameOf(cls),run?.roomName||'Sua travessia aguarda'].filter(Boolean).join(' · ')),
        element(doc,'small','','Estas escolhas valem para a próxima incursão.'));
    }else current.append(element(doc,'strong','','A memória atravessa com você'),element(doc,'p','',`${equippedIds(profile).length}/${slotsFor(profile)} amuletos equipados · Corrupção ${integer(profile.corruption)}`));
    current.append(button(doc,'Rever prólogo',()=>{
      if(options.onReplayIntro)options.onReplayIntro();
      else showPrologue({replay:true,onComplete:()=>drawHub('start')});
    },{className:'hub-replay',key:'replay-intro'}));
    const actions=element(doc,'div','hub-start-actions');
    if(hubOptions.canContinue)actions.append(button(doc,'Continuar incursão',()=>act('onContinue',[],{after:()=>{}}),{className:'campaign-button campaign-button-secondary',key:'continue'}));
    const start=button(doc,'Entrar na Fenda',()=>hubOptions.canContinue?confirmNewRun():launch(),{className:'campaign-enter',key:'start'});
    start.append(icon(doc,'fissure'));start.setAttribute('data-default-focus','');actions.append(start);
    footer.append(current,actions);return footer;
  }
  function launch(){return act('onStart',[clone(profile)],{after:()=>{}});}
  function drawHub(focusKey=''){
    const shell=element(doc,'div','campaign-shell hub-shell');
    const bar=topbar(doc);bar.append(backButton('Menu inicial'));shell.append(bar);
    shell.append(titleBlock(doc,'Entre duas travessias','Santuário','Prepare seu caminho. A Fenda espera do outro lado.'));
    shell.append(nav());
    const body=element(doc,'div',`hub-body hub-body-${hubTab}`);
    if(hubTab==='prepare'){body.append(preview(),preparation());}
    else if(hubTab==='forge')body.append(forge());else body.append(amulets());
    shell.append(body,hubFooter());show('hub',shell,{focusKey});
    if(hubOptions.message){status(hubOptions.message);hubOptions.message='';}
  }
  function renderHub(nextProfile,nextCatalog,opts={}){
    if(disposed)return;
    profile=clone(nextProfile||{});catalog=nextCatalog||{};hubOptions={...opts};activeReturn='hub';
    if(!['prepare','forge','amulets'].includes(hubTab))hubTab='prepare';drawHub(opts.focusKey||'');
  }
  function showClasses(){
    const shell=element(doc,'div','campaign-shell class-selection-shell');
    const bar=topbar(doc,'Escolha de classe');bar.append(backButton('Voltar ao preparo',()=>drawHub('select-class')));shell.append(bar);
    shell.append(titleBlock(doc,'Seis maneiras de recordar','Escolha sua classe','A escolha prepara a próxima incursão. Suas melhorias permanentes continuam com você.'));
    const grid=element(doc,'div','class-selection-grid');grid.setAttribute('data-focus-grid','');
    for(const item of list(catalog,'CLASSES')){
      const selected=profile.classId===item.id;
      const b=button(doc,'',()=>act('onSelectClass',[item.id],{after:()=>{hubTab='prepare';drawHub('select-class');}}),{className:`class-selection${selected?' is-selected':''}`,key:'class-'+item.id});
      b.setAttribute('aria-pressed',String(selected));b.style.setProperty('--class-color',color(item.color));
      b.append(icon(doc,item.id,'class-selection-emblem'));
      const copy=element(doc,'span','class-selection-copy');copy.append(element(doc,'strong','',nameOf(item)),element(doc,'span','class-selection-description',item.description||''));
      const statistics=element(doc,'span','class-selection-stats',`${item.hp} vida base · ${WEAPONS[item.weapon]||item.weapon||''}`);copy.append(statistics);
      const arts=[item.special?.name,item.secondary?.name].filter(Boolean);if(arts.length)copy.append(element(doc,'span','class-selection-arts',arts.join(' / ')));
      b.append(copy,element(doc,'span','class-selection-action',selected?'Classe preparada':'Escolher esta classe'));
      if(selected)b.setAttribute('data-default-focus','');grid.append(b);
    }
    shell.append(grid);show('classes',shell,{focusKey:'class-'+profile.classId});
  }
  function confirmNewRun(){
    const shell=element(doc,'div','campaign-confirm');
    shell.append(icon(doc,'fissure','campaign-confirm-emblem'),titleBlock(doc,'Uma travessia aguarda','Começar outra incursão?',
      'A incursão salva será encerrada. Os poderes temporários serão perdidos; suas melhorias permanentes permanecem.'));
    const actions=element(doc,'div','campaign-confirm-actions');
    const keep=button(doc,'Continuar a incursão salva',()=>act('onContinue',[],{after:()=>{}}),{className:'campaign-enter',key:'continue'});keep.setAttribute('data-default-focus','');
    actions.append(keep,button(doc,'Encerrar e iniciar outra',launch,{className:'campaign-button',key:'replace'}),backButton('Voltar ao Santuário',()=>drawHub('start')));
    shell.append(actions);show('confirm',shell,{focusKey:'continue'});
  }
  function renderMap(state,nextCatalog,opts={}){
    if(nextCatalog)catalog=nextCatalog;if(opts.profile)profile=clone(opts.profile);
    activeState=state||{};activeReturn=opts.returnTo||'game';
    const shell=element(doc,'div','campaign-shell campaign-map-shell');
    const bar=topbar(doc,'Cartografia da Fenda');bar.append(backButton(activeReturn==='hub'?'Voltar ao Santuário':'Voltar à incursão',backToOrigin));shell.append(bar);
    const rooms=mainRooms(catalog),current=Number.isInteger(activeState.roomIndex)?activeState.roomIndex:-1;
    const completedCount=rooms.filter(r=>completed(profile,r)||(current>=0&&current<rooms.length&&roomIndex(r)<current)).length;
    shell.append(titleBlock(doc,'Quatro regiões, uma lembrança','Caminhos da Fenda',`${completedCount} de ${rooms.length} passagens principais concluídas.`));
    const regions=element(doc,'ol','campaign-regions');
    for(const biome of list(catalog,'BIOMES')){
      const region=element(doc,'li','campaign-region');region.style.setProperty('--region-color',color(biome.color));
      const entries=rooms.filter(r=>r.biomeIndex===biome.index||biome.roomIndices?.includes(r.index));
      const head=element(doc,'header','region-heading');head.append(element(doc,'span','region-number',ROMAN[number(biome.index)]||''),element(doc,'h3','',nameOf(biome)));region.append(head);
      const route=element(doc,'ol','region-route');
      for(const room of entries){
        const isCurrent=roomIndex(room)===current,done=completed(profile,room)||(current>=0&&roomIndex(room)<current&&current<rooms.length);
        const item=element(doc,'li',`route-stop${isCurrent?' is-current':''}${done?' is-complete':''}`);
        const marker=element(doc,'span','route-marker',String(roomIndex(room)+1).padStart(2,'0'));marker.setAttribute('aria-hidden','true');item.append(marker);
        const copy=element(doc,'div','route-copy');copy.append(element(doc,'h4','',nameOf(room)),element(doc,'p','',isCurrent?'Você está aqui':done?'Passagem recordada':'Por atravessar'));
        if(isCurrent)item.setAttribute('aria-current','location');
        if(room.bossId){const boss=list(catalog,'BOSSES').find(b=>b.id===room.bossId);copy.append(element(doc,'span','route-boss',done?nameOf(boss):'Guardião desta região'));}
        item.append(copy);route.append(item);
      }
      region.append(route);regions.append(region);
    }
    shell.append(regions);
    for(const room of list(catalog,'ROOMS').filter(r=>r.optional)){
      const optional=element(doc,'aside','map-optional');optional.append(icon(doc,'slots'),element(doc,'div',''));
      const copy=optional.lastChild;copy.append(element(doc,'h3','',nameOf(room)),element(doc,'p','',completed(profile,room)?'Desvio recordado. A obra do Arquiteto permanece.':'Rota opcional. Uma Fenda lateral leva à oficina; o retorno preserva a travessia principal.'));
      if(roomIndex(room)===current)copy.append(element(doc,'strong','','Você está aqui'));shell.append(optional);
    }
    shell.append(element(doc,'p','campaign-map-note','O mapa registra o percurso. Atravessamentos acontecem pelas Fendas dentro das salas.'));
    show('map',shell,{focusKey:'back'});
  }
  function renderJournal(nextProfile,nextCatalog,opts={}){
    if(nextProfile)profile=clone(nextProfile);if(nextCatalog)catalog=nextCatalog;activeReturn=opts.returnTo||'game';
    const known=new Set(profile.journalIds||[]),entries=list(catalog,'JOURNAL');
    const shell=element(doc,'div','campaign-shell campaign-journal-shell'),bar=topbar(doc,'Memórias recolhidas');
    bar.append(backButton(activeReturn==='hub'?'Voltar ao Santuário':'Voltar à incursão',backToOrigin));shell.append(bar);
    shell.append(titleBlock(doc,'O que a pedra não apagou','Diário da Fenda',`${entries.filter(entry=>known.has(entry.id)).length} de ${entries.length} lembranças recuperadas.`));
    if(Array.isArray(opts.blessings)){
      const blessings=element(doc,'section','journal-blessings');
      blessings.append(element(doc,'h3','','Bênçãos desta travessia'),
        element(doc,'p','',opts.blessings.length?'As memórias restauradas acompanham você até o fim desta incursão.':'Restaure um Selo para escolher a primeira memória que fortalecerá esta travessia.'));
      const powers=element(doc,'div','campaign-journal-pages');
      for(const boon of opts.blessings){
        const entry=element(doc,'article','campaign-journal-entry'),copy=element(doc,'div','');
        entry.append(icon(doc,'oath_fragment'));
        copy.append(element(doc,'h4','',String(boon.name||boon.id)),element(doc,'p','',String(boon.description||'')));
        if(boon.howToUse)copy.append(element(doc,'p','journal-blessing-use',`Como usar: ${boon.howToUse}`));
        entry.append(copy);powers.append(entry);
      }
      blessings.append(powers);shell.append(blessings);
    }
    const pages=element(doc,'div','campaign-journal-pages');
    for(const [index,entry]of entries.entries()){
      const found=known.has(entry.id),room=list(catalog,'ROOMS').find(r=>r.journalId===entry.id);
      const page=element(doc,'article',`campaign-journal-entry${found?'':' is-unheard'}`);
      page.append(element(doc,'span','journal-entry-number',String(index+1).padStart(2,'0')));
      const copy=element(doc,'div','');copy.append(element(doc,'span','journal-entry-place',found?nameOf(room)||'Lembrança da Fenda':'Ainda entre as ruínas'),
        element(doc,'h3','',found?String(entry.title||entry.name||'Lembrança'):'Uma voz por encontrar'),
        element(doc,'p','',found?String(entry.text||entry.description||''):'Explore a passagem e conclua sua tarefa para guardar esta lembrança.'));
      page.append(copy);pages.append(page);
    }
    if(!entries.length)pages.append(element(doc,'p','campaign-empty','As páginas aguardam a primeira lembrança.'));
    shell.append(pages);show('journal',shell,{focusKey:'back'});
  }
  function showPrologue({onComplete=null,replay=false}={}){
    let step=0;sequenceEnd=onComplete||options.onPrologueComplete;
    function finish(){const fn=sequenceEnd;sequenceEnd=null;close();fn?.({skipped:step<PROLOGUE.length-1,replay});}
    function draw(){
      const story=PROLOGUE[step],shell=element(doc,'div','campaign-story');
      shell.append(element(doc,'p','story-chapter',`Prólogo · ${ROMAN[step]} de ${ROMAN[PROLOGUE.length-1]}`),icon(doc,'fissure','story-emblem'),
        titleBlock(doc,story.speaker,story.title));
      const quote=element(doc,'p','story-subtitle',story.text);quote.setAttribute('aria-live','polite');shell.append(quote);
      const actions=element(doc,'div','story-actions'),next=button(doc,step===PROLOGUE.length-1?'Começar a travessia':'Continuar',()=>{if(step===PROLOGUE.length-1)finish();else{step++;draw();}},{className:'campaign-enter',key:'story-next'});
      next.setAttribute('data-default-focus','');actions.append(next,backButton('Pular prólogo',finish));shell.append(actions);show('prologue',shell,{focusKey:'story-next',background:'title'});
    }
    draw();
  }
  function showEnding(model={}){
    if(model.profile)profile=clone(model.profile);if(model.catalog)catalog=model.catalog;
    const ending=model.ending||catalogData(catalog).ending||{},state=model.state||{};
    const shell=element(doc,'div','campaign-ending');shell.append(icon(doc,'oath_fragment','ending-emblem'),
      titleBlock(doc,'A última lembrança',String(ending.title||'Os nomes voltaram')));
    shell.append(element(doc,'p','ending-story',String(ending.text||'A Fenda se fecha. O Santuário conserva os nomes que você devolveu.')));
    const tallies=element(doc,'div','ending-tallies');
    for(const [value,label]of [[mainRooms(catalog).length,'passagens principais'],[list(catalog,'BIOMES').length,'regiões'],[number(state.kills),'adversários vencidos']]){
      const tally=element(doc,'div','');tally.append(element(doc,'strong','',String(value)),element(doc,'span','',label));tallies.append(tally);
    }
    shell.append(tallies,element(doc,'p','ending-epilogue',String(ending.epilogue||'Esta história chegou ao fim. As cicatrizes da Fenda ainda podem ser revisitadas.')));
    if(Number.isFinite(model.earned))shell.append(element(doc,'p','ending-essence',`${countText(model.earned)} Essências retornaram ao Santuário.`));
    if(integer(profile.maxCorruption)>0)shell.append(element(doc,'p','ending-unlock','Corrupção desperta · novos níveis disponíveis no Santuário.'));
    const actions=element(doc,'div','story-actions');
    const finish=()=>{close();(model.onHub||model.onComplete||options.onEndingComplete||options.onClose)?.({view:'ending'});};
    const credits=button(doc,'Ver créditos',()=>showCredits({onComplete:finish}),{className:'campaign-enter',key:'credits'});credits.setAttribute('data-default-focus','');
    actions.append(credits,backButton('Voltar ao Santuário',finish));shell.append(actions);show('ending',shell,{focusKey:'credits',background:'title'});
  }
  function showCredits({onComplete=null}={}){
    const shell=element(doc,'div','campaign-shell campaign-credits-shell');
    const finish=()=>{if(onComplete){close();onComplete();}else notifyClose();};
    const bar=topbar(doc,'Andarilho da Fenda');bar.append(backButton('Voltar',finish));shell.append(bar);
    shell.append(titleBlock(doc,'Os nomes por trás da travessia','Créditos','Uma aventura original sobre memória, perda e o que escolhemos guardar.'));
    const credits=[
      ['Concepção e direção','Emídio Nogueira. Projeto desenvolvido em colaboração com ChatGPT.'],
      ['Programação e interface','Motor de combate, campanha, interface, ferramentas de teste e integração desenvolvidos para este projeto com assistência de IA.'],
      ['Arte e animação','Personagens, cenários e objetos produzidos para este projeto com geração de imagens assistida por IA. Animação, armas, composição e efeitos integrados ao jogo.'],
      ['Música e som','Trilha e efeitos originais sintetizados por código. As falas desta campanha são apresentadas em legendas.'],
      ['Narrativa','Naev, Ilyra, Oren, Eiran e o Arquiteto da Ausência pertencem ao universo de Andarilho da Fenda.'],
      ['Agradecimento','A quem jogou, encontrou erros e ajudou a dar forma a esta travessia.'],
    ];
    const ledger=element(doc,'div','credits-ledger');
    for(const [label,text]of credits){const row=element(doc,'section','credit-line');row.append(element(doc,'h3','',label),element(doc,'p','',text));ledger.append(row);}
    shell.append(ledger,element(doc,'p','credits-version',`${CAMPAIGN_UI_VERSION} · A campanha pode ser rejogada pelo Santuário.`));
    show('credits',shell,{focusKey:'back',background:'title'});
  }
  function keyboard(event){
    if(panel.hidden||panel.inert||event.defaultPrevented)return;
    if(event.key==='Tab'){
      const controls=focusable(panel);if(!controls.length)return;
      if(event.shiftKey&&doc.activeElement===controls[0]){event.preventDefault();controls.at(-1).focus();}
      else if(!event.shiftKey&&doc.activeElement===controls.at(-1)){event.preventDefault();controls[0].focus();}
      return;
    }
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    const group=event.target?.closest?.('[data-focus-grid]');if(!group||!panel.contains(group))return;
    const controls=focusable(group);if(!controls.length)return;
    const current=controls.indexOf(doc.activeElement);if(current<0)return;
    event.preventDefault();
    let step=['ArrowLeft','ArrowUp'].includes(event.key)?-1:1;
    if(['ArrowUp','ArrowDown'].includes(event.key)&&group.classList.contains('class-selection-grid')){
      const style=doc.defaultView?.getComputedStyle?.(group);const columns=style?.gridTemplateColumns?.split(' ').length||3;step*=columns;
    }
    const next=event.key==='Home'?controls[0]:event.key==='End'?controls.at(-1):controls[(current+step+controls.length)%controls.length];
    next.focus({preventScroll:true});next.scrollIntoView?.({block:'nearest',inline:'nearest'});
  }
  panel.addEventListener('keydown',keyboard);
  function destroy(){if(disposed)return;close();disposed=true;panel.removeEventListener('keydown',keyboard);if(created)panel.remove();else panel.replaceChildren();}
  return {renderHub,renderMap,renderJournal,showPrologue,showEnding,showCredits,close,destroy,get view(){return view;}};
}
