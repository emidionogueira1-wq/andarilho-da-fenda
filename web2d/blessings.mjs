/** Boon effects and their playable context. Pure data; the engine owns rewards. */
const freezeDeep = value => {
  if (value && typeof value === 'object') { Object.values(value).forEach(freezeDeep); Object.freeze(value); }
  return value;
};
export const LEGACY_BLESSINGS = freezeDeep({
  cyan_surge: { id: 'cyan_surge', name: 'Maré Rúnica', description: 'Ondas ciano 25% mais fortes e 25% mais largas.' },
  fleetfoot: { id: 'fleetfoot', name: 'Passo da Andarilha', description: 'Esquiva recarrega mais depressa e movimento ganha 10% de velocidade.' },
  vigor: { id: 'vigor', name: 'Vigor Ancestral', description: 'Receba 30 de vida máxima e recupere 30 de vida.' },
  lifesteal: { id: 'lifesteal', name: 'Pacto da Fenda', description: 'Dano causado recupera 8% desse valor como vida.' },
  shadow_well: { id: 'shadow_well', name: 'Poço de Sombra', description: 'A Sombra recebe 35 de capacidade e recarrega por completo.' },
  keen_edge: { id: 'keen_edge', name: 'Lâmina Luminosa', description: 'Golpes próximos causam 30% mais dano; o especial custa menos energia.' },
});
const BASE_BLESSINGS = freezeDeep({...LEGACY_BLESSINGS,
  explosive_dash:{id:'explosive_dash',name:'Passo Explosivo',description:'O fim da esquiva causa 24 de dano em um círculo de 95 unidades.'},
  ricochet:{id:'ricochet',name:'Eco Saltante',description:'Projéteis que atingem um inimigo ricocheteiam uma vez para outro alvo, causando 55% do dano.'},
  parry_lightning:{id:'parry_lightning',name:'Resposta do Trovão',description:'Uma aparada perfeita atinge até dois adversários próximos com 30 de dano elétrico.'},
  shadow_bleed:{id:'shadow_bleed',name:'Ferida da Sombra',description:'Ataques em Sombra aplicam sangramento de 6 de dano por segundo durante três segundos.'},
  double_cast:{id:'double_cast',name:'Dupla Memória',description:'O especial dispara uma segunda vez, com 45% da força e sem custo adicional.'},
  fury_flow:{id:'fury_flow',name:'Fúria Lembrada',description:'Gere 35% mais Fúria e permaneça dois segundos a mais em Fúria.'},
  arcane_reach:{id:'arcane_reach',name:'Horizonte Arcano',description:'Projéteis do jogador duram 35% mais tempo.'},
  shield_echo:{id:'shield_echo',name:'Guarda Ressonante',description:'Bloqueios bem-sucedidos devolvem 18 de dano aos adversários próximos.'},
  frost_bite:{id:'frost_bite',name:'Geada da Cripta',description:'Poderes desaceleram o inimigo em 30% por dois segundos.'},
  ember_edge:{id:'ember_edge',name:'Fio de Brasa',description:'Todo golpe direto aplica queimadura de 4 de dano por segundo durante três segundos.'},
  resilience:{id:'resilience',name:'Pedra que Resiste',description:'Receba 12% menos dano.'},
  deep_reserve:{id:'deep_reserve',name:'Reserva Astral',description:'Receba 30 de energia máxima e recupere 30 de energia.'},
  potion_master:{id:'potion_master',name:'Última Gota',description:'Receba um frasco extra; cada cura restaura 60% da vida máxima.'},
  blood_rush:{id:'blood_rush',name:'Ritmo da Caçada',description:'Cada eliminação cura 4 de vida.'},
  quicksilver:{id:'quicksilver',name:'Prata Viva',description:'Especiais e habilidades secundárias recarregam 20% mais depressa.'},
  chain_master:{id:'chain_master',name:'Laço do Relâmpago',description:'Habilidades encadeadas atingem mais um alvo; as demais secundárias ganham 20% de dano.'},
  executioner:{id:'executioner',name:'Fim do Silêncio',description:'Cause 20% mais dano a inimigos com menos de 35% de vida.'},
  last_stand:{id:'last_stand',name:'Juramento Final',description:'Com menos de 30% de vida, receba 25% menos dano e cause 15% mais dano.'},
});


const ALL_CLASSES = ['warrior','tank','ranger','mage','warlock','demon'];
// [group, action/benefit, origin, remembered technique, class restriction]
const DETAILS = {
 cyan_surge:['offense','Use o ataque de onda ou o especial de onda: alcance mais alvos lado a lado e cause 25% mais dano com a onda.','Vigia Naev','A maré levava o alcance do juramento além da lâmina.',['warrior','tank','warlock','demon']],
 fleetfoot:['technique','Mova-se 10% mais rápido e use a esquiva com recarga de 0,44 s, em vez de 0,65 s.','Os guardas da passagem','Sobreviver era saber quando sair da linha do golpe.'],
 vigor:['sustain','Ganhe 30 de vida máxima e cure 30 ao escolher; a reserva extra permanece nesta incursão.','Memórias dos que resistiram','O corpo sustenta o nome que escolheu carregar.'],
 lifesteal:['sustain','Fira adversários para recuperar 8% do dano que realmente tirar da vida deles.','O pacto dos nomes','A Fenda devolve parte da vida que tentou guardar.'],
 shadow_well:['sustain','Invoque a Sombra por mais tempo: a capacidade sobe em 35 e é preenchida ao escolher.','Oren, o jardineiro','Até a sombra pode abrigar uma lembrança.'],
 keen_edge:['offense','Acerte de perto para causar 30% mais dano de golpe; seu especial passa a custar 25 de energia.','A guarda de Naev','Uma lâmina firme poupa o esforço do próximo gesto.',['warrior','tank','demon']],
 explosive_dash:['technique','Termine uma esquiva perto dos inimigos: o ponto de chegada explode por 24 de dano em um raio de 95.','Os corredores das Forjas','Os operários deixavam o calor para trás sem parar de correr.'],
 ricochet:['offense','Acerte um inimigo com um projétil: um eco salta para outro alvo próximo por 55% do dano, se houver passagem.','As vozes da Galeria','Uma voz encontra outra e se recusa a ficar sozinha.'],
 parry_lightning:['technique','Levante a guarda no instante do golpe: a aparada perfeita lança 30 de dano em até dois inimigos próximos.','O juramento de Naev','A resposta do Vigia chegava no momento exato.'],
 shadow_bleed:['offense','Invoque a Sombra e acerte: o alvo sangra 6 por segundo durante três segundos.','A ferida do Véu','O que foi apagado continua a deixar marcas.'],
 double_cast:['offense','Use o especial: ele produz uma segunda emissão com 45% da força, sem gastar mais energia.','Lua, Maré, Nome','Lembrar uma segunda vez torna o gesto mais profundo.'],
 fury_flow:['technique','Cause ou receba dano para encher a Fúria 35% mais rápido; ao ativá-la, ela dura oito segundos.','Os juramentos reunidos','A revolta deixa de ser solitária quando os nomes retornam.'],
 arcane_reach:['technique','Dispare a distância: seus projéteis viajam por 35% mais tempo antes de desaparecer.','Os astrônomos da Cripta','A lembrança encontra o caminho além da última pedra.'],
 shield_echo:['technique','Bloqueie um golpe com energia suficiente: a guarda devolve 18 de dano aos inimigos próximos.','Os portadores do selo','A pedra não apenas resiste; ela responde.'],
 frost_bite:['technique','Acerte com poderes ou projéteis para reduzir em 30% o movimento do alvo por dois segundos.','A geada da Cripta','O silêncio demora a soltar os passos de quem atravessa.'],
 ember_edge:['offense','Acerte diretamente: o alvo queima 4 por segundo durante três segundos; novos golpes renovam a duração.','Ilyra e as Forjas','O fogo voltou a servir a mão que o acende.'],
 resilience:['sustain','Todo dano recebido diminui em 12%; combine a resistência com guarda e esquiva.','As pedras de Oren','Cada nome guardado dá à pedra outra razão para durar.'],
 deep_reserve:['sustain','Ganhe 30 de energia máxima e recupere 30 ao escolher, para sustentar poderes e guarda.','As cisternas libertas','A corrente devolvida não precisa mais consumir nomes.'],
 potion_master:['sustain','Ganhe um frasco extra; cada uso cura 60% da vida máxima, em vez de 45%.','Os cuidadores esquecidos','A última gota era reservada a quem ainda podia voltar.'],
 blood_rush:['sustain','Elimine um adversário para curar 4 de vida; aproveite alvos fracos durante encontros maiores.','O jardim de Oren','Cada vida libertada abre espaço para outra respirar.'],
 quicksilver:['technique','Use especial e secundária com recargas 20% menores; o custo de energia permanece o mesmo.','A chave das Forjas','O metal lembrava o movimento antes da mão.'],
 chain_master:['offense','A secundária encadeada atinge mais um alvo; nas outras classes, a secundária causa 20% mais dano.','Os laços da memória','Os nomes se sustentam quando ninguém rompe o laço.'],
 executioner:['offense','Concentre ataques em adversários com menos de 35% de vida: cause 20% mais dano para encerrá-los.','O fim do silêncio','Uma lembrança incompleta ainda pode ser devolvida.'],
 last_stand:['sustain','Abaixo de 30% de vida, cause 15% mais dano e receba 25% menos; a proteção termina ao sair desse limite.','O último juramento','A última voz não concordou em desaparecer.'],
};
export const BLESSINGS = freezeDeep(Object.fromEntries(Object.entries(BASE_BLESSINGS).map(([id,base])=>{
 const [group,howToUse,origin,lore,classes=ALL_CLASSES]=DETAILS[id];
 return [id,{...base,group,howToUse,origin,lore,classes:[...classes]}];
})));

export const BLESSING_SOURCES = freezeDeep([
 {source:'watcher_oath',title:'O juramento responde',reason:'Você levou o juramento do Vigia ao Selo. Escolha a técnica que essa memória deixará em seus próximos combates.',pool:['cyan_surge','fleetfoot','vigor','keen_edge','parry_lightning','shield_echo','resilience','deep_reserve']},
 {source:'naev',title:'O nome de Naev retorna',reason:'As âncoras se partiram e Naev voltou a ter um nome. Sua lembrança transforma um gesto da sua incursão.',pool:['lifesteal','ricochet','shadow_well','shadow_bleed','double_cast','fury_flow','vigor','arcane_reach']},
 {source:'forge_names',title:'A corrente devolvida',reason:'As duas válvulas libertaram o calor que consumia nomes. Escolha como usar essa força sem voltar a aprisioná-los.',pool:['explosive_dash','ember_edge','quicksilver','deep_reserve','fleetfoot','resilience','potion_master','arcane_reach']},
 {source:'ilyra',title:'Ilyra volta a cantar',reason:'A voz libertada chegou ao Selo. Escolha o compasso que irá sustentar seus ataques, sua guarda ou sua recuperação.',pool:['lifesteal','blood_rush','shadow_well','shield_echo','double_cast','vigor','fury_flow','potion_master']},
 {source:'sun_unbound',title:'O fogo muda de mãos',reason:'A Chave Solar abriu a forja. O trabalho de tantas mãos agora fortalece um poder que você pode escolher.',pool:['ember_edge','executioner','chain_master','parry_lightning','resilience','deep_reserve','keen_edge','quicksilver']},
 {source:'three_runes',title:'Lua, Maré, Nome',reason:'A sequência lembrada despertou o Selo. Repita, prolongue ou sustente seus gestos como as três runas ensinaram.',pool:['frost_bite','double_cast','arcane_reach','ricochet','deep_reserve','shadow_bleed','fleetfoot','potion_master']},
 {source:'oren',title:'O jardim tem uma voz',reason:'Oren foi libertado e seu nome encontrou uma testemunha. Escolha o cuidado que levará aos próximos encontros.',pool:['blood_rush','lifesteal','potion_master','shadow_well','vigor','shield_echo','executioner','ember_edge']},
 {source:'veil_unbound',title:'As vozes atravessam o Véu',reason:'As âncoras já não calam os mortos. A memória reunida pode alcançar, prender ou proteger de outra maneira.',pool:['shadow_bleed','frost_bite','ricochet','chain_master','double_cast','fury_flow','arcane_reach','last_stand']},
 {source:'oath_bridge',title:'O juramento sustenta a ponte',reason:'Os dois nós se abriram. Escolha a resposta que dará aos golpes quando o Trono tentar tomar seu caminho.',pool:['parry_lightning','shield_echo','explosive_dash','resilience','last_stand','fleetfoot','vigor','keen_edge']},
 {source:'memory_heart',title:'O coração guarda os nomes',reason:'Lua, Maré e Nome reuniram as vozes. Escolha a última lembrança que levará ao confronto com o Nome Vazio.',pool:['last_stand','fury_flow','executioner','double_cast','chain_master','quicksilver','potion_master','deep_reserve']},
].map((source,roomIndex)=>({...source,roomIndex})));

export function getBlessingContext(roomIndex,kind='seal') {
 if(kind==='legacy_wave')return {source:'legacy_wave',title:'Uma lembrança já conquistada',reason:'Esta escolha já estava aberta na sua incursão. Depois dela, novas bênçãos virão ao restaurar os Selos.',roomIndex,kind};
 const source=BLESSING_SOURCES[roomIndex];
 return source?{source:source.source,title:source.title,reason:source.reason,roomIndex,kind:'seal'}:null;
}

/** Three useful tradeoffs, without replacement; room memory ranks the pool.
 * A different group is preferred for each card. Classes never receive an
 * effect that requires a basic weapon or wave that their kit cannot produce.
 * If an older save already owns a source's entire pool, other memories fill
 * the offer. RNG is supplied by the deterministic simulation. */
export function selectBlessingChoices(state,random) {
 const source=BLESSING_SOURCES[state.roomIndex];
 if(!source)return [];
 const candidates=Object.values(BLESSINGS).filter(b=>!state.blessings.includes(b.id)&&b.classes.includes(state.classId));
 for(let i=candidates.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[candidates[i],candidates[j]]=[candidates[j],candidates[i]];}
 candidates.sort((a,b)=>Number(!source.pool.includes(a.id))-Number(!source.pool.includes(b.id)));
 const chosen=[];
 for(const group of ['offense','technique','sustain']){
  const boon=candidates.find(b=>b.group===group&&!chosen.includes(b));
  if(boon)chosen.push(boon);
 }
 for(const boon of candidates)if(chosen.length<3&&!chosen.includes(boon))chosen.push(boon);
 return chosen.map(b=>({...b,classes:[...b.classes]}));
}
