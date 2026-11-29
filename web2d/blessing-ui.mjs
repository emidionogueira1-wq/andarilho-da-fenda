/** Illustrated blessing choices. All SVG drawings are original, inline and local.
 * renderBlessingChoices(target, choices, onChoose, {owned: string[]} = {})
 * - Renders up to three engine choices without changing their name/description.
 * - Calls onChoose(choice.id, choice). Return false to leave the choice open.
 * - Native buttons support click, Enter/Space and InputController gamepad focus.
 * - Arrow keys/Home/End move focus. Does not focus a still-hidden panel itself.
 * - No engine import, balancing, networking, listeners outside the rendered cards.
 */
const PROFILES = Object.freeze({
  cyan_surge:{tone:'cyan',school:'Onda rúnica',labels:['força da onda','largura da onda'],signs:['+','+']},
  fleetfoot:{tone:'jade',school:'Mobilidade',labels:['velocidade','recarga da esquiva'],signs:['+'],second:'Menor'},
  vigor:{tone:'bronze',school:'Vitalidade',labels:['vida máxima','vida recuperada'],signs:['+','+']},
  lifesteal:{tone:'crimson',school:'Dreno vital',labels:['do dano vira vida'],signs:['']},
  shadow_well:{tone:'violet',school:'Sombra Guia',labels:['capacidade','recarga da Sombra'],signs:['+'],second:'Completa'},
  keen_edge:{tone:'ivory',school:'Espada',labels:['dano próximo','custo do especial'],signs:['+'],second:'Menor'},
});

// Engraved silhouettes share the same ink, bronze frame and scratched surface.
// Their anatomy and linework are drawn here; none comes from an icon collection.
const DRAWINGS = {
  cyan_surge: `
    <path d="M35 151c17-42 57-66 89-51 19 9 21 30 7 41 2-18-14-27-29-19-17 10-18 33-3 45 17 14 37 12 56 3 26-12 38-34 31-52 29 25 17 64-16 77-47 19-95 3-111-29-10-17-14-21-24-15Z" fill="#1b525e" stroke="#071b2a" stroke-width="4"/>
    <path d="M37 151c20-33 50-49 75-43 18 4 25 16 22 26M63 157c5 25 35 46 72 43M87 150c-2 22 28 37 54 25 19-8 33-24 35-41" fill="none" stroke="#8ddbd4" stroke-width="3.5"/>
    <path d="M146 79c5-22 19-29 36-23-14 0-21 10-16 19 7 9 18 4 25-5-2 21-25 30-38 16M50 111c-3-14 3-29 18-33-8 8-7 20 3 22" fill="#73b9bd" stroke="#122c37" stroke-width="3"/>
    <path d="m120 36 14 28-14 43-14-43Z" fill="#b9f0df" stroke="#0c2934" stroke-width="4"/><path d="m120 47-6 18 6 26 7-26Z" fill="#2a7380"/>
    <path d="m99 79-14-4 3-15m55 15 14-4-3-15M75 122l-10 7 7 11m88-36 13 1 3 11" fill="none" stroke="#e4c28b" stroke-width="2.5"/>
    <path d="M44 171c8 0 14 4 18 12m90-38c4-3 9-10 10-16M70 99l9-7m67 98 16-4" fill="none" stroke="#bdede0" stroke-width="2"/><g fill="#a6d9cc"><circle cx="49" cy="128" r="3"/><circle cx="87" cy="83" r="2"/><circle cx="178" cy="96" r="3"/><circle cx="193" cy="155" r="2"/></g>`,
  fleetfoot: `
    <path d="M40 153c24-29 42-22 62-44 21-25 16-54 39-70-5 25 8 39 26 49-24 4-38 19-44 36-7 21-34 47-70 48Z" fill="#245653" stroke="#0a2128" stroke-width="4"/>
    <path d="m110 49 44 18-8 62 23 19 26 11-5 22-61 9-31-18 8-40Z" fill="#70674c" stroke="#101e23" stroke-width="4.5"/>
    <path d="m118 60 24 10-7 57-21-2Z" fill="#bdba87"/><path d="m115 135 22 1 19 25 29 4-4 9-48 7-23-15Z" fill="#a6a681"/>
    <path d="m107 92 37 8m-39 10 37 8m-28 39 20 16m9-23 8 16m-56 21 28 14 65-10" fill="none" stroke="#132a2b" stroke-width="4"/>
    <path d="m117 76 20 7m-11 2-4 25m10 34 15 13" fill="none" stroke="#e5d4a2" stroke-width="2"/>
    <path d="M32 148c26-13 45-9 60-28M37 174c17 10 34 8 50-3M51 194c24 13 53 6 65-3M69 81c13-8 28-3 30 9-9-7-18-4-24 3M171 91c14 2 24 11 25 23-8-9-14-10-24-8" fill="none" stroke="#91c6ad" stroke-width="3"/>
    <path d="m63 119-6-12 12-5m12 97 5 9 12-5m65-79 10-5 6 10" fill="none" stroke="#b69461" stroke-width="2.5"/>
    <path d="m48 157 8 1m125-32 7 5m-34 65 12-2M93 61l4 9" fill="none" stroke="#d9e1bf" stroke-width="2"/>`,
  vigor: `
    <path d="M120 39c-28 13-42 13-59 16l7 67c4 42 22 66 52 85 30-19 48-43 52-85l7-67c-17-3-31-3-59-16Z" fill="#373d35" stroke="#131f20" stroke-width="5"/>
    <path d="M120 48c-17 10-32 13-47 16l7 57c4 36 16 55 40 73 24-18 36-37 40-73l7-57c-15-3-30-6-47-16Z" fill="none" stroke="#c5a566" stroke-width="2.5"/>
    <path d="M120 153c-25-19-40-39-30-57 8-14 24-11 30-1 6-10 22-13 30 1 10 18-5 38-30 57Z" fill="#985347" stroke="#181f20" stroke-width="4"/>
    <path d="M120 145c-18-17-27-28-23-39 3-8 11-8 16-2l7 10 7-10c5-6 13-6 16 2" fill="none" stroke="#e0af77" stroke-width="3"/>
    <path d="M120 153v43m0-19-21-13-13-24m34 44 21-18 12-25m-54 23-16 4-17-13m75 11 15 3 18-14M64 109 48 94l2-23m-1 20-15-4m144 25 15-17-1-23m1 21 15-5" fill="none" stroke="#ac9868" stroke-width="4"/>
    <path d="M86 74 76 56l8-18m-9 17-17-6m95 25 10-18-7-18m7 17 17-6M109 66l11-8 11 8m-11-8v18" fill="none" stroke="#9ba17c" stroke-width="3"/>
    <g fill="#bdca98"><path d="m42 67 9 8 6-13-11-4Z"/><path d="m183 63 7 13 11-9-5-10Z"/><path d="m36 92 11 5-3 13-10-8Z"/><path d="m193 100 12-7 2 12-13 8Z"/></g>
    <path d="m91 181 7 5m44-2 8-7M91 84l6-3m44 0 7 4" stroke="#e0c391" stroke-width="2"/>`,
  lifesteal: `
    <path d="M120 32 148 71l-9 36 16 29-35 72-35-72 16-29-9-36Z" fill="#3b263c" stroke="#0d1b27" stroke-width="5"/>
    <path d="m120 40 14 37-13 34 15 26-16 56-12-57 12-28-8-32Z" fill="#bf6680"/><path d="m121 55-3 28 9 22-10 31 4 39" fill="none" stroke="#efd2bb" stroke-width="2.5"/>
    <path d="M97 65C63 63 42 83 45 111c3 18 18 30 36 32l-9-18c-16-5-21-19-12-30 7-10 18-13 31-10M143 65c35-2 56 18 53 46-3 18-18 30-36 32l9-18c16-5 21-19 12-30-7-10-18-13-31-10" fill="#73384c" stroke="#181e29" stroke-width="4"/>
    <path d="M51 103c0-20 23-33 40-28m59 0c18-5 41 8 40 28" fill="none" stroke="#ca8b85" stroke-width="2.5"/>
    <path d="m52 146 24-13 22 19-7 25-20 13-22-15Zm136 0-24-13-22 19 7 25 20 13 22-15Z" fill="#566064" stroke="#16212b" stroke-width="4"/>
    <path d="m58 151 14-6 13 11-4 12-12 9-12-7m126-19-14-6-13 11 4 12 12 9 12-7" fill="none" stroke="#bbab8f" stroke-width="2.5"/>
    <path d="m78 143 7-10 19 5 3 10m55-5-7-10-19 5-3 10M87 176l13 9m53-9-13 9" fill="none" stroke="#a9776d" stroke-width="3"/>
    <path d="m72 47 3-10 12 4m80 5-4-10-12 5m-38 170 9 8 9-8" fill="none" stroke="#b89965" stroke-width="2"/>
    <g fill="#ca8c9c"><circle cx="43" cy="132" r="2"/><circle cx="199" cy="133" r="2"/><circle cx="101" cy="55" r="2"/><circle cx="141" cy="53" r="2"/></g>`,
  shadow_well: `
    <path d="M61 147v28c0 22 118 22 118 0v-28Z" fill="#343747" stroke="#111c2c" stroke-width="4"/>
    <path d="M64 165c24 13 89 13 112 0m-88-9v25m33-20v24m34-29v25" fill="none" stroke="#a58b85" stroke-width="2.5"/>
    <ellipse cx="120" cy="145" rx="62" ry="24" fill="#786287" stroke="#111c2c" stroke-width="4"/><ellipse cx="120" cy="144" rx="47" ry="14" fill="#0d1a2b" stroke="#b39cc0" stroke-width="2"/>
    <path d="M92 141c-2-18 15-25 10-41-4-12 1-31 18-47 17 16 22 35 18 47-5 16 12 23 10 41-17 10-39 10-56 0Z" fill="#483d6b" stroke="#142039" stroke-width="4"/>
    <path d="M120 66c-9 11-12 24-9 32l9 14 9-14c3-8 0-21-9-32Z" fill="#111b31"/><path d="m112 89 7 3m9-3-7 3" stroke="#b2e6df" stroke-width="3" stroke-linecap="round"/>
    <path d="M103 110c4 9 1 18-3 25m36-24c-4 8-1 17 3 24M115 121l-3 20m14-19 3 21" fill="none" stroke="#b5a4cb" stroke-width="2.5"/>
    <path d="M75 130c-19-17-13-30-5-40 8-9 6-22-2-28 21 2 24 20 14 34-8 13-8 23-7 34m90 0c19-17 13-30 5-40-8-9-6-22 2-28-21 2-24 20-14 34 8 13 8 23 7 34" fill="#665184" stroke="#162037" stroke-width="3"/>
    <path d="M70 108c9-15 7-24 5-28m93 28c-9-15-7-24-5-28m-43-42v-9m-19 17-6-7m45 7 6-7" fill="none" stroke="#bcb2cf" stroke-width="2"/>
    <path d="m73 146 9 4m76-4 9-3m-52 17 9 1m-4 39 7 6-7 8-7-8Z" fill="none" stroke="#b5a17d" stroke-width="2"/>`,
  keen_edge: `
    <path d="m120 24 18 33-7 86h-22l-7-86Z" fill="#bdd3ce" stroke="#102631" stroke-width="4"/>
    <path d="m120 32 8 28-8 76-9-76Z" fill="#537e89"/><path d="m120 32 1 104m-11-72 10 10 10-10" fill="none" stroke="#e1f3df" stroke-width="2.5"/>
    <path d="m78 131 21 10 21-6 21 6 21-10 5 16-23 13-24-9-24 9-23-13Z" fill="#b69c67" stroke="#132934" stroke-width="4"/>
    <path d="m85 140 13 8 22-6 22 6 13-8" fill="none" stroke="#e3d3a5" stroke-width="2"/>
    <path d="m111 155 18 0-1 34 9 10-17 16-17-16 9-10Z" fill="#4e7277" stroke="#132934" stroke-width="3.5"/>
    <path d="m113 163 14 7m-14 5 14 7m-7 9 7 8-7 7-7-7Z" fill="none" stroke="#d1c59a" stroke-width="2"/>
    <path d="M95 97C69 96 48 77 48 54c17 16 30 16 41 16M145 97c26-1 47-20 47-43-17 16-30 16-41 16" fill="#547e80" stroke="#102631" stroke-width="3.5"/>
    <path d="M90 87C74 83 63 74 59 65m91 22c16-4 27-13 31-22M80 104l-19 5m99-5 19 5m-99 56-15 12m95-12 15 12M90 51l-5-14m65 14 5-14" fill="none" stroke="#c7d9b9" stroke-width="2.5"/>
    <path d="m41 118 7-8 7 8-7 8Zm144 0 7-8 7 8-7 8Z" fill="#c1bd8f" stroke="#152c33" stroke-width="2"/>`,
};

let renderSequence=0;
function emblem(id,prefix){
  return `<svg class="blessing-emblem" viewBox="0 0 240 240" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <defs><radialGradient id="${prefix}-wash"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient>
      <pattern id="${prefix}-hatch" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 7 7 0" stroke="#cfbfa0" stroke-width=".5" opacity=".17"/></pattern></defs>
    <circle cx="120" cy="120" r="113" fill="url(#${prefix}-wash)"/>
    <path d="M120 13 199 57l27 63-27 63-79 44-79-44-27-63 27-63Z" stroke="#7c6951" stroke-width="1" opacity=".65"/>
    <circle cx="120" cy="120" r="94" stroke="#aa8a5b" stroke-width="1.1" opacity=".7" stroke-dasharray="82 8 9 8"/>
    <circle cx="120" cy="120" r="87" stroke="#756149" stroke-width=".65" opacity=".6"/>
    <path d="m120 8 4 7-4 8-4-8Zm0 209 4 8-4 7-4-7ZM8 120l7-4 8 4-8 4Zm209 0 8-4 7 4-7 4Z" fill="#ad8d58"/>
    <path d="m43 42 5 8m-6 7 10-3m143-12-5 8m6 7-10-3M42 184l9 5m-7 8 4-8m146-5-9 5m7 8-4-8" stroke="#ac956a" stroke-width="1.3" opacity=".7"/>
    <g stroke-linejoin="round" stroke-linecap="round">${Object.hasOwn(DRAWINGS,id)?DRAWINGS[id]:DRAWINGS.cyan_surge}</g>
    <circle cx="120" cy="120" r="92" fill="url(#${prefix}-hatch)" pointer-events="none"/>
  </svg>`;
}

function node(doc,tag,className,text){
  const element=doc.createElement(tag);element.className=className;
  if(text!==undefined)element.textContent=text;
  return element;
}

// Read the visible values from the engine description itself, not a second table
// of balancing numbers. A changed or unknown description still remains verbatim.
function statsFor(choice,profile){
  const values=String(choice.description||'').match(/\d+(?:[.,]\d+)?%?/g)||[];
  if(!profile||!values.length)return [];
  const stats=[{value:`${profile.signs[0]}${values[0]}`,label:profile.labels[0]}];
  if(profile.second)stats.push({value:profile.second,label:profile.labels[1]});
  else if(profile.labels[1]&&values[1])stats.push({value:`${profile.signs[1]}${values[1]}`,label:profile.labels[1]});
  return stats;
}

export function renderBlessingChoices(target,choices,onChoose,{owned=[]}={}){
  if(!target?.ownerDocument||typeof target.replaceChildren!=='function')throw new TypeError('O destino das bênçãos precisa ser um elemento.');
  if(typeof onChoose!=='function')throw new TypeError('A escolha precisa de uma callback.');
  const doc=target.ownerDocument,existing=new Set(Array.isArray(owned)?owned:[]),buttons=[];
  const sequence=++renderSequence;
  let committed=false;
  target.replaceChildren();target.classList.add('blessing-options');
  target.removeAttribute('data-selection');
  for(const [index,choice] of (Array.isArray(choices)?choices:[]).slice(0,3).entries()){
    if(!choice||typeof choice.id!=='string')continue;
    const profile=Object.hasOwn(PROFILES,choice.id)?PROFILES[choice.id]:null,prefix=`blessing-${sequence}-${index}`;
    const ownedChoice=existing.has(choice.id);
    const button=node(doc,'button',`blessing-card blessing-tone-${profile?.tone||'cyan'}`);
    button.type='button';button.dataset.blessingId=choice.id;button.disabled=ownedChoice;
    button.setAttribute('aria-labelledby',`${prefix}-title`);button.setAttribute('aria-describedby',`${prefix}-description`);
    const crown=node(doc,'span','blessing-crown');
    crown.append(node(doc,'span','blessing-school',profile?.school||'Bênção da Fenda'),node(doc,'span','blessing-number',['I','II','III'][index]));
    const art=node(doc,'span','blessing-art');art.setAttribute('aria-hidden','true');art.innerHTML=emblem(choice.id,prefix);
    const body=node(doc,'span','blessing-body');
    const title=node(doc,'strong','blessing-name',String(choice.name||choice.id));title.id=`${prefix}-title`;
    const description=node(doc,'span','blessing-description',String(choice.description||''));description.id=`${prefix}-description`;
    const stats=node(doc,'span','blessing-stats');stats.setAttribute('aria-hidden','true');
    for(const entry of statsFor(choice,profile)){
      const stat=node(doc,'span','blessing-stat');
      stat.append(node(doc,'span',`blessing-stat-value${/[A-Za-z]/.test(entry.value)?' blessing-stat-word':''}`,entry.value),node(doc,'span','blessing-stat-label',entry.label));stats.append(stat);
    }
    body.append(title,stats,description);
    const action=node(doc,'span','blessing-accept',ownedChoice?'Já recebida':'Receber bênção');action.setAttribute('aria-hidden','true');
    button.append(crown,art,body,action);
    if(ownedChoice)button.setAttribute('aria-disabled','true');
    else if(!buttons.some(entry=>!entry.disabled))button.setAttribute('data-default-focus','');
    button.addEventListener('click',()=>{
      if(committed||button.disabled)return;
      committed=true;button.dataset.chosen='true';target.dataset.selection='committed';
      try{
        if(onChoose(choice.id,choice)===false){committed=false;delete button.dataset.chosen;target.removeAttribute('data-selection');}
      }catch(error){committed=false;delete button.dataset.chosen;target.removeAttribute('data-selection');throw error;}
    });
    button.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
      const enabled=buttons.filter(entry=>!entry.disabled);if(!enabled.length)return;
      event.preventDefault();
      const current=enabled.indexOf(button),direction=['ArrowLeft','ArrowUp'].includes(event.key)?-1:1;
      const next=event.key==='Home'?enabled[0]:event.key==='End'?enabled.at(-1):enabled[(current+direction+enabled.length)%enabled.length];
      next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'});
    });
    buttons.push(button);target.append(button);
  }
}
