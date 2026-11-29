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
  explosive_dash:{tone:'crimson',school:'Esquiva e impacto',labels:['dano da explosão','raio de impacto'],signs:['','']},
  ricochet:{tone:'cyan',school:'Projéteis',labels:['do dano no segundo alvo'],signs:['']},
  parry_lightning:{tone:'bronze',school:'Aparada perfeita',labels:['dano da resposta'],signs:['']},
  shadow_bleed:{tone:'violet',school:'Sombra e sangramento',labels:['dano por segundo'],signs:['']},
  double_cast:{tone:'violet',school:'Conjuração',labels:['força da segunda conjuração'],signs:['']},
  fury_flow:{tone:'crimson',school:'Fúria',labels:['geração de Fúria'],signs:['+']},
  arcane_reach:{tone:'cyan',school:'Alcance',labels:['tempo de vida dos projéteis'],signs:['+']},
  shield_echo:{tone:'bronze',school:'Defesa',labels:['dano devolvido'],signs:['']},
  frost_bite:{tone:'ivory',school:'Geada',labels:['lentidão aplicada'],signs:['']},
  ember_edge:{tone:'crimson',school:'Queimadura',labels:['dano por segundo'],signs:['']},
  resilience:{tone:'jade',school:'Resistência',labels:['dano recebido'],signs:['−']},
  deep_reserve:{tone:'violet',school:'Energia',labels:['energia máxima','energia recuperada'],signs:['+','+']},
  potion_master:{tone:'jade',school:'Frascos',labels:['da vida máxima por cura'],signs:['']},
  blood_rush:{tone:'crimson',school:'Eliminações',labels:['vida por eliminação'],signs:['+']},
  quicksilver:{tone:'ivory',school:'Recarga',labels:['recarga mais rápida'],signs:['+']},
  chain_master:{tone:'cyan',school:'Encadeamento',labels:['dano das secundárias sem elo'],signs:['+']},
  executioner:{tone:'bronze',school:'Golpe final',labels:['dano adicional','vida do alvo abaixo de'],signs:['+','']},
  last_stand:{tone:'ivory',school:'Última resistência',labels:['limiar de vida','dano recebido nesse limiar'],signs:['','−']},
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

// Campaign engravings extend the same original vocabulary. They are separate
// drawings, not downloaded icons; a few deliberately echo the earlier relics.
const CAMPAIGN_DRAWINGS = {
  explosive_dash: `${DRAWINGS.fleetfoot}
    <path d="M37 193c8-12 13-20 9-29 16 5 16 20 23 22 7-17 1-28 9-37 4 22 17 29 15 44m63-5c7-14 7-23 3-31 19 5 15 24 21 29l7-24c12 15 4 29 8 34" fill="#bd704f" stroke="#222530" stroke-width="3"/>
    <path d="m29 199 22 3 11 13m39-13 20 10 18-9m27 2 18-5 20 8" fill="none" stroke="#f0c083" stroke-width="2.7"/>`,
  ricochet: `
    <path d="m37 155 35-32 20 13-32 34-23-15ZM148 69l29-24 29 13-31 26-27-15ZM136 175l23-37 30 5-24 39-29-7Z" fill="#8fbfba" stroke="#172b38" stroke-width="4"/>
    <path d="m46 154 23-22 10 6-23 23Zm112-86 20-15 14 7-19 14Zm-9 102 14-25 13 3-15 23Z" fill="#d7e6c2"/>
    <path d="m74 128 46-55 28-5m-17-9 19 9-12 16m32 1 5 39-17 18m12-25 5 11-17 15-1-19M58 177l-14 15m110-2-8 18" fill="none" stroke="#99d4d0" stroke-width="5"/>
    <path d="m121 96 9 21-13 11-8-18 12-14Zm-29 67 11-6 12 8-10 14-13-16Z" fill="#b59a65" stroke="#152b37" stroke-width="3"/>
    <path d="M60 92c-8-15 2-29 17-34m37 145c-24 5-43-1-53-12M188 101l7 8m-92-60 4-11" fill="none" stroke="#c4c89d" stroke-width="2.5"/>`,
  parry_lightning: `
    <path d="M119 41c-21 12-39 15-56 17l7 67c5 36 23 60 50 78 28-19 45-42 50-78l7-67c-21-2-37-7-58-17Z" fill="#414646" stroke="#152534" stroke-width="5"/>
    <path d="M119 51 76 67l6 55c4 27 16 47 38 66 23-19 34-40 38-66l6-55-45-16Z" fill="none" stroke="#c6a76e" stroke-width="3"/>
    <path d="m130 64-36 63 25-8-14 54 41-72-27 10 11-47Z" fill="#d9e5b7" stroke="#132839" stroke-width="3.5"/>
    <path d="m51 83-14-12-7 19m155-6 15-15 8 21M42 124l-15 8 10 14m158-24 17 9-10 15m-36 28 13 7M59 174l-13 7" fill="none" stroke="#93d7d3" stroke-width="3"/>
    <path d="m110 32 10-13 11 13m-11-8v18M91 194l-7 9m64-9 7 9" stroke="#b29b70" stroke-width="2.4"/>`,
  shadow_bleed: `
    <path d="m140 29 20 16-43 101-17-8 40-109Z" fill="#8e9aa9" stroke="#152135" stroke-width="4"/><path d="m145 39-34 96 9-12 31-79Z" fill="#d2ccdd"/>
    <path d="m82 126 24 8 16 13 26-2-4 16-26 1-22-15-20-4 6-17Zm14 24 15 8-17 36-17 10-5-20 24-34Z" fill="#806584" stroke="#152135" stroke-width="4"/>
    <path d="m90 160 14 10m-21 5 14 10m-15 1 8 5" stroke="#ba9a86" stroke-width="2.5"/>
    <path d="M65 137c-23-13-20-43 2-58-12 23-4 34 9 36M150 180c23-13 30-35 15-56 22 13 28 42 10 59m-37-35c-12 16-13 25-4 29 12 3 17-10 4-29Z" fill="#8a5b8e" stroke="#1b2339" stroke-width="3"/>
    <path d="m145 182c-14 18-7 29 2 27 10-2 8-17-2-27Z" fill="#ba6a89" stroke="#1c2636" stroke-width="3"/><path d="m53 167 8 7m103-117 9-5m-94 8-8-10" stroke="#b1a2c5" stroke-width="2.5"/>`,
  double_cast: `
    <path d="m76 41 24 35-24 41-24-41 24-35Zm89 36 25 36-25 41-25-41 25-36Z" fill="#796b9e" stroke="#18243a" stroke-width="4"/>
    <path d="m76 52 12 24-12 27-12-27 12-24Zm89 36 13 25-13 27-13-27 13-25Z" fill="#c8bce0"/>
    <path d="M68 120c-12 13-4 27 14 26l42-11c24-7 34 11 25 28-6 10-18 18-32 20m-31-4c-14 8-27 4-28-7-2-9 5-16 13-14M169 160c14 6 21 18 14 28-8 12-22 8-23-2" fill="none" stroke="#a898be" stroke-width="8"/>
    <path d="M76 122c-6 10 1 15 12 12l32-10c31-11 55 14 42 38M121 180l-4 16-17-4" fill="none" stroke="#d9ceba" stroke-width="2.6"/>
    <path d="m112 52 16-6 11 9m-21 10 13-1M37 98l-8 9m175 29 8 7M83 202l-8 6" stroke="#b9a16e" stroke-width="2.5"/>`,
  fury_flow: `
    <path d="M118 32c15 31-11 37 1 61 10-7 13-18 10-29 35 27 38 44 30 62 16-8 17-21 15-32 36 55 15 96-45 112-67-7-99-42-72-85 0 18 11 28 24 27-18-35 7-64 37-116Z" fill="#8b4357" stroke="#1e2633" stroke-width="4"/>
    <path d="M118 104c-15 16-12 29-3 39 5-9 14-13 22-7 19 14-4 37-18 45-25-9-39-27-28-44-1 13 5 18 12 17-5-20 8-32 15-50Z" fill="#e7b17e" stroke="#3b3140" stroke-width="3"/>
    <path d="M64 179c9 17 24 26 46 30m35-4c23-5 38-17 44-36M82 72l-10-12m88 3 10-12m-32-9 4-12" fill="none" stroke="#d2b58b" stroke-width="2.7"/>`,
  arcane_reach: `
    <path d="m57 167 100-88 18 15-101 89-17-16Zm101-88 18-39 24 3-8 25-17 26-17-15Z" fill="#8bacb1" stroke="#152b3a" stroke-width="4"/><path d="m69 168 98-82 11-24 9-5-14 30-98 86Z" fill="#d4e3c2"/>
    <path d="M41 118c19-46 60-67 99-58M46 132c15-37 47-58 78-59m-22 109c35 0 68-22 82-54m-68 67c36-2 69-22 81-54" fill="none" stroke="#99c5c4" stroke-width="3"/>
    <path d="m44 163-14 11 7 15 17 5 12-13m-27-7 15 11m73-101 10-14 13 2M199 97l13-2m-78 112 3 11" fill="none" stroke="#baa778" stroke-width="3"/>
    <path d="m69 64-7-13m112 120 12 7M48 100l-15-2" stroke="#bccaa5" stroke-width="2"/>`,
  shield_echo: `
    <path d="m120 43 45 24-5 64c-4 25-17 43-40 61-23-18-36-36-40-61l-5-64 45-24Z" fill="#48535a" stroke="#172736" stroke-width="4"/>
    <path d="m120 54 33 20-5 56c-3 19-12 35-28 49-16-14-25-30-28-49l-5-56 33-20Z" fill="none" stroke="#c4ad77" stroke-width="3"/>
    <path d="m120 78 16 34-16 33-16-33 16-34Zm0 10v49m-11-25h22" fill="#99ac9f" stroke="#172b35" stroke-width="3"/>
    <path d="M61 70c-17 17-25 50-10 80m-7-94c-26 24-34 70-13 106m148-92c17 17 25 50 10 80m7-94c26 24 34 70 13 106M91 196l-12 9m70-9 12 9" fill="none" stroke="#c3c69e" stroke-width="3"/>`,
  frost_bite: `
    <path d="m120 26 15 47-15 48-15-48 15-47Zm0 95 43-26 45 1-32 33-56-8Zm0 0 43 28 23 42-45-15-21-55Zm0 0-43 28-23 42 45-15 21-55Zm0 0L77 95l-45 1 32 33 56-8Z" fill="#779eb3" stroke="#152b3d" stroke-width="3.5"/>
    <path d="M120 40v149m0-68 69-19m-69 19 51 54m-51-54-51 54m51-54-69-19m57-40 12 12 12-12m-12 101-10 12m10-12 10 12m29-66 8-13m-83 13-8-13" fill="none" stroke="#d6e7d9" stroke-width="2.8"/>
    <path d="m62 53 8 8m-30 89-9 4m148-101-8 8m29 89 10 4m-90 50v12" stroke="#b7b8a0" stroke-width="2.5"/>`,
  ember_edge: `${DRAWINGS.keen_edge}
    <path d="M91 111c-15-17-10-29-2-38 3 12 12 17 10 29m44 9c18-19 9-34 20-48 2 19 12 28 7 43-4 11-12 18-24 20M99 52c-6-13-1-26 6-33 0 15 8 22 8 31" fill="#c57a55" stroke="#25303c" stroke-width="3"/>
    <path d="m90 93 7 15m59-26c7 15 2 22-5 29" fill="none" stroke="#f3c78e" stroke-width="2.5"/>`,
  resilience: `
    <path d="m70 54 54-21 46 32 18 69-25 59-57 14-58-39-5-61 27-53Z" fill="#667365" stroke="#152b34" stroke-width="4"/>
    <path d="m70 54 32 26 49-12 19-3m-68 15-10 51-44 37m44-37 42 31 29 31m-29-31 34-34 20 6M124 33l-22 47m-10 51 14 76" fill="none" stroke="#263b3d" stroke-width="4"/>
    <path d="m73 70 19 14-9 43-24 23m53 35 21-12 21 12m12-100 12 46" fill="none" stroke="#b4b893" stroke-width="3"/>
    <path d="M45 74 31 67m13 83-16 4m158-75 17-11m-13 95 17 8M99 26l-6-12m57 13 6-13" stroke="#b29a72" stroke-width="2.5"/>`,
  deep_reserve: `
    <path d="m95 37 50 0 2 22-7 7 5 33 22 34-7 54c-22 19-58 19-80 0l-7-54 22-34 5-33-7-7 2-22Z" fill="#555474" stroke="#172438" stroke-width="4"/>
    <path d="m103 66 34 0 3 37 17 31-6 47c-19 11-43 11-62 0l-6-47 17-31 3-37Z" fill="#263653"/>
    <path d="M86 134c21 12 47-10 68 0l-6 44c-19 10-37 10-56 0l-6-44Z" fill="#8e7abb"/><path d="M103 75v28l-10 20m0 22 5 26m7 8 12 2" fill="none" stroke="#c9c5d7" stroke-width="3"/>
    <path d="M94 47h52m-49 10h46M120 26v-9m-23 9-6-9m52 9 6-9m-86 119-13 3m127-3 13 3" stroke="#bead84" stroke-width="2.5"/>`,
  potion_master: `
    <path d="M99 38h42v18l-8 9v31c25 22 38 38 37 58-2 55-98 55-100 0-1-20 12-36 37-58V65l-8-9V38Z" fill="#617e78" stroke="#172d36" stroke-width="4"/>
    <path d="M80 145c28 8 50-16 80-4 15 51-79 63-80 4Z" fill="#92bfa4" stroke="#213a3b" stroke-width="3"/>
    <path d="M109 73v26c-23 20-29 33-28 41m7 19c3 17 12 21 24 22M99 47h42m-37 10h33" fill="none" stroke="#dece9e" stroke-width="3"/>
    <path d="M54 108c-20-5-26-23-16-36 18 3 24 17 16 36Zm130 10c21 1 31-14 25-30-19-3-29 8-25 30ZM54 108l17 18m113-8-14 13" fill="#829b77" stroke="#243837" stroke-width="3"/>
    <path d="m120 115 8 11-8 12-8-12 8-11Zm-6 42h12m-6-6v12" fill="none" stroke="#e3dfb4" stroke-width="3"/>`,
  blood_rush: `
    <path d="m67 49 34 16 19-12 19 12 34-16-9 52 19 31-26 15-37 50-37-50-26-15 19-31-9-52Z" fill="#735c65" stroke="#182734" stroke-width="4"/>
    <path d="m81 67 17 14 22-14 22 14 17-14-4 33 15 28-18 7-32 45-32-45-18-7 15-28-4-33Z" fill="#a38484"/>
    <path d="m89 105 15 7-10 5m57-12-15 7 10 5m-26 8 10 14-10 10-10-10 10-14Zm-19 9 5 23m33-23-5 23" fill="#1d2b37" stroke="#1d2b37" stroke-width="3"/>
    <path d="M120 187c-20 22-10 37 2 35 12-3 13-18-2-35Z" fill="#bd697e" stroke="#1b2a35" stroke-width="3"/>
    <path d="M52 169l-15 7m151-7 15 7M95 41l-5-11m55 11 5-11" stroke="#bfa37f" stroke-width="2.5"/>`,
  quicksilver: `
    <path d="M76 44h88v15H76V44Zm0 139h88v15H76v-15Zm12-122h64c0 29-14 42-27 57 13 16 27 31 27 61H88c0-30 14-45 27-61-13-15-27-28-27-57Z" fill="#5c707c" stroke="#182b38" stroke-width="4"/>
    <path d="M98 75h44c-3 16-11 25-22 37-10-12-19-21-22-37Zm0 94c3-16 12-27 22-40 11 13 19 24 22 40H98Z" fill="#bdcebc"/>
    <path d="M60 78c-18-3-28-12-31-22 0 25 9 42 31 48m119-26c18-3 28-12 31-22 0 25-9 42-31 48M57 119l-22-7m146 7 22-7" fill="#788c91" stroke="#1a303b" stroke-width="3"/>
    <path d="M86 52h68M86 190h68m-34-77v15M98 26l22-9 22 9" stroke="#c2b58c" stroke-width="2.5"/>`,
  chain_master: `
    <path d="m56 129 24-17 22 29-23 21-23-33Zm94-74 25-19 20 31-24 20-21-32Zm-1 112 23-16 24 31-24 19-23-34Z" fill="#8ea9b7" stroke="#142c3a" stroke-width="4"/>
    <path d="m84 120 17-31 21 6 19-30m-31 67 17 5 17 29M130 107l18-15 13 26-19 17-12-28Z" fill="none" stroke="#c9c6a3" stroke-width="7"/>
    <path d="m87 124 16-29 18 7 23-34m-33 71 15 5 14 25M68 138l9-9 12 15-9 8m82-88 11-9 10 14-10 9m-11 104 11-9 11 15-11 9" fill="none" stroke="#d1e2cd" stroke-width="2.5"/>
    <path d="m36 110-9-4m170-4 15 2M52 188l-8 9m68 12 3 10m-9-162-7-10" stroke="#98c9cc" stroke-width="2.5"/>`,
  executioner: `
    <path d="m121 30 17 9-41 154-21 14-6-24 51-153Z" fill="#735c55" stroke="#192c37" stroke-width="4"/>
    <path d="m91 58 44 7c10-11 17-20 21-32 23 25 37 51 38 85-22-10-41-10-66-3l-43-19 6-38Z" fill="#aab4a5" stroke="#172e38" stroke-width="4"/>
    <path d="m102 67 31 8c13-9 20-18 23-27 14 20 24 37 27 54-19-5-34-5-55 1L98 89l4-22Z" fill="#566b70"/>
    <path d="m117 54 11-7m-32 86 12 4m-16 11 12 4m-16 11 12 4m-16 11 12 4" stroke="#c8b487" stroke-width="2.8"/>
    <path d="M58 113c-9-15-8-28 1-42m-5 68-14 8m106 8 8 11m11-32 12 5M120 216l10-13 10 13" fill="none" stroke="#c9bb91" stroke-width="2.5"/>`,
  last_stand: `
    <path d="M120 39 61 60l8 66 27 24-2 42 26 17 43-40 11-54-16-9 18-48-56-19Z" fill="#59686c" stroke="#162e3b" stroke-width="4"/>
    <path d="m120 51-46 18 7 50 28 27-3 40 14 10 30-31 12-43-20-12 20-42-42-17Z" fill="none" stroke="#c0ad7f" stroke-width="3"/>
    <path d="m120 59 8 33-13 20 14 24-11 41m-30-56 27-9m14 24 23-3" stroke="#1b303b" stroke-width="5"/>
    <path d="M120 86c8 20-4 25 0 36 7-5 10-9 10-18 20 23 13 40-11 49-22-9-29-24-14-44 0 11 5 14 9 13-6-12 1-20 6-36Z" fill="#c4c895" stroke="#293b42" stroke-width="3"/>
    <path d="m41 85-10-8m14 70-15 7m169-77 11-8m-14 70 15 7m-91 63v12" stroke="#d0c4a0" stroke-width="2.5"/>`,
  unknown: `
    <path d="m119 33 34 36-12 43 22 27-40 69-45-48 17-45-17-37 41-45Z" fill="#5e727c" stroke="#172c3b" stroke-width="4"/>
    <path d="m118 49-22 31 15 34-17 43 28 34 26-51-23-26 11-40-18-25Z" fill="#a6bfb8"/>
    <path d="m119 53-8 33 10 29-11 43 12 26M64 79l-20-7m15 67-18 8m134-66 19-9m-19 67 18 8M107 218l15 7 14-9" fill="none" stroke="#c2b38b" stroke-width="3"/>`,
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
    <g stroke-linejoin="round" stroke-linecap="round">${Object.hasOwn(DRAWINGS,id)?DRAWINGS[id]:Object.hasOwn(CAMPAIGN_DRAWINGS,id)?CAMPAIGN_DRAWINGS[id]:CAMPAIGN_DRAWINGS.unknown}</g>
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
    button.setAttribute('aria-labelledby',`${prefix}-title`);button.setAttribute('aria-describedby',`${prefix}-description${choice.howToUse?` ${prefix}-use`:''}`);
    const crown=node(doc,'span','blessing-crown');
    crown.append(node(doc,'span','blessing-school',choice.origin||profile?.school||'Bênção da Fenda'),node(doc,'span','blessing-number',['I','II','III'][index]));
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
    if(choice.howToUse){
      const use=node(doc,'span','blessing-use');use.id=`${prefix}-use`;
      use.append(node(doc,'strong','','Como usar'),node(doc,'span','',String(choice.howToUse)));
      body.append(use);
    }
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
