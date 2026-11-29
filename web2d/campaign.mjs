/** Authored campaign data. No renderer, storage, network or mutable run state. */
const freeze = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

export const CLASSES = freeze([
  { id:'warrior', name:'Guerreiro Rúnico', description:'Espada equilibrada, onda cortante e raio encadeado.', hp:125, speedMult:1, damageMult:1, powerMult:1, weapon:'sword', color:'#74f7ff',
    special:{id:'runic_wave',name:'Maré Rúnica',description:'Uma onda larga atravessa adversários.',cost:35,cooldown:3.2},
    secondary:{id:'chain_lightning',name:'Raio Rúnico',description:'Um raio preciso encadeia outro adversário próximo.',cost:24,cooldown:1.6} },
  { id:'tank', name:'Guardião de Ferro', description:'Mais vida e guarda forte; martelo e ondas de impacto.', hp:165, speedMult:.9, damageMult:1.05, powerMult:.9, weapon:'hammer', color:'#e9c67b',
    special:{id:'earth_shatter',name:'Ruptura do Solo',description:'Impacto circular que atordoa inimigos próximos.',cost:35,cooldown:3.2},
    secondary:{id:'shield_burst',name:'Égide',description:'Explosão frontal e proteção breve contra dano.',cost:24,cooldown:2.4} },
  { id:'ranger', name:'Arqueiro da Fenda', description:'Flechas rápidas, mobilidade alta e disparos de precisão.', hp:105, speedMult:1.12, damageMult:.9, powerMult:1, weapon:'bow', color:'#9aefb1',
    special:{id:'arrow_fan',name:'Chuva de Flechas',description:'Cinco flechas abrem um leque de disparos.',cost:35,cooldown:3.2},
    secondary:{id:'piercing_arrow',name:'Flecha Perfurante',description:'Flecha pesada atravessa adversários em linha.',cost:24,cooldown:1.6} },
  { id:'mage', name:'Mago Astral', description:'Orbes arcanos, ondas amplas e gelo que desacelera.', hp:95, speedMult:1, damageMult:.8, powerMult:1.25, weapon:'staff', color:'#bdb0ff',
    special:{id:'astral_nova',name:'Nova Astral',description:'Oito orbes irradiam do corpo em todas as direções.',cost:35,cooldown:3.2},
    secondary:{id:'frost_lance',name:'Lança de Geada',description:'Projétil de gelo que desacelera o alvo.',cost:24,cooldown:1.6} },
  { id:'warlock', name:'Bruxo das Memórias', description:'Fogo espiritual, maldições e drenagem de vida.', hp:115, speedMult:1, damageMult:.95, powerMult:1.1, weapon:'grimoire', color:'#d397ff',
    special:{id:'soul_wave',name:'Colheita de Almas',description:'Onda espiritual drena parte do dano causado.',cost:35,cooldown:3.2},
    secondary:{id:'soul_tether',name:'Vínculo Sombrio',description:'Projétil encadeado aplica uma maldição de sangramento.',cost:24,cooldown:1.6} },
  { id:'demon', name:'Herdeiro da Brasa', description:'Garras velozes, fogo e explosões em área.', hp:110, speedMult:1.15, damageMult:1.12, powerMult:1, weapon:'claws', color:'#ff8c7d',
    special:{id:'infernal_burst',name:'Coração Infernal',description:'Explosão circular deixa inimigos queimando.',cost:35,cooldown:3.2},
    secondary:{id:'fire_lance',name:'Lança de Brasa',description:'Projétil de fogo explode no primeiro impacto.',cost:24,cooldown:1.6} },
]);

export const PALETTES = freeze([
  {id:'eclipse',name:'Eclipse',description:'Carvão, prata e runas ciano.',color:'#74f7ff',rune:'#74f7ff',cloth:'#173f45',hair:'#dce6ee',metal:'#6e8d9d'},
  {id:'lunar',name:'Lunar',description:'Vermelho profundo, ouro e cabelos negros.',color:'#ffd179',rune:'#ffd179',cloth:'#752f3d',hair:'#17202c',metal:'#ac864d'},
  {id:'astral',name:'Astral',description:'Violeta, lavanda e bronze.',color:'#d9a8ff',rune:'#d9a8ff',cloth:'#513674',hair:'#d7c4ed',metal:'#a48b68'},
]);
export const UPGRADES = freeze([
  {id:'vitality',name:'Vitalidade',description:'+10 de vida máxima por nível.',maxLevel:5,baseCost:80,costStep:60},
  {id:'power',name:'Força Rúnica',description:'+6% de dano causado por nível.',maxLevel:5,baseCost:100,costStep:70},
  {id:'flasks',name:'Reserva de Frascos',description:'+1 frasco por nível.',maxLevel:2,baseCost:180,costStep:140},
  {id:'slots',name:'Laços da Memória',description:'+1 espaço de amuleto por nível, começando com um.',maxLevel:2,baseCost:160,costStep:120},
]);
export const AMULETS = freeze([
  {id:'ember_heart',name:'Coração de Brasa',description:'+15 de vida máxima.',unlockRoom:-1,modifiers:{hp:15}},
  {id:'wind_knot',name:'Nó dos Ventos',description:'+6% de velocidade de movimento.',unlockRoom:1,modifiers:{speed:.06}},
  {id:'runic_lens',name:'Lente Rúnica',description:'+10% de dano de poderes.',unlockRoom:3,modifiers:{power:.1}},
  {id:'iron_memory',name:'Memória de Ferro',description:'Receba 8% menos dano.',unlockRoom:4,modifiers:{reduction:.08}},
  {id:'deep_vessel',name:'Vaso Profundo',description:'+20 de energia máxima.',unlockRoom:6,modifiers:{energy:20}},
  {id:'oath_fragment',name:'Fragmento do Juramento',description:'+15% de geração de Fúria.',unlockRoom:7,modifiers:{fury:.15}},
]);

export const BIOMES = freeze([
  {id:'sanctuary',index:0,name:'Santuário das Marés Rúnicas',roomIndices:[0,1],color:'#74f7ff',bossId:'runic_guardian'},
  {id:'forges',index:1,name:'Forjas de Obsidiana',roomIndices:[2,3,4],color:'#ffb573',bossId:'forge_keeper'},
  {id:'crypt',index:2,name:'Cripta dos Ecos',roomIndices:[5,6,7],color:'#bca2ff',bossId:'veil_weaver'},
  {id:'throne',index:3,name:'Trono da Fenda',roomIndices:[8,9,10],color:'#f5b8d5',bossId:'rift_sovereign'},
]);
export const BOSSES = freeze([
  {id:'runic_guardian',name:'Guardião Rúnico Corrompido',biomeIndex:0,description:'Cortes, leques de projéteis e expansão rúnica na segunda fase.'},
  {id:'forge_keeper',name:'Ferrador do Sol Partido',biomeIndex:1,description:'Marca o chão para impactos de forja; a segunda fase combina três quedas.'},
  {id:'veil_weaver',name:'Tecelã do Véu',biomeIndex:2,description:'Alterna leques cruzados e círculos de silêncio sob o alvo.'},
  {id:'rift_sovereign',name:'O Nome Vazio',biomeIndex:3,description:'Reúne as memórias roubadas em ataques circulares e marcas convergentes.'},
  {id:'architect',name:'O Arquiteto da Ausência',biomeIndex:0,description:'Projéteis em anel e pedras marcadas que também atingem seus aliados.'},
]);

/** Shared semantic roles. Base `type` still chooses the existing art/stats. */
export const ENEMY_ROLES = freeze({
 duelist:{id:'duelist',type:'sentinel',name:'Duelista',color:'#edb981',description:'Aproxima-se por um flanco e corta de perto.',response:'Mantenha espaço, apare ou ataque na recuperação.'},
 charger:{id:'charger',type:'sentinel',name:'Rompedor da Ruptura',color:'#ff8b6d',description:'Marca uma linha e investe sem corrigir a direção.',response:'Saia para o lado durante o aviso; contra-ataque depois da investida.',windup:.62,duration:.42,speed:660,range:280,recovery:.95},
 marksman:{id:'marksman',type:'archer',name:'Atirador da Fenda',color:'#e5b9f6',description:'Mira sua posição e dispara um projétil em linha.',response:'Use cobertura ou mude de direção quando a mira parar.'},
 hexer:{id:'hexer',type:'archer',name:'Gravador do Silêncio',color:'#c395ff',description:'Fixa uma marca de impacto no chão onde você estava.',response:'Saia do círculo antes de ele fechar; pular também evita a área baixa.',windup:.65,markWindup:.9,radius:82,recovery:1.15},
 cantor:{id:'cantor',type:'archer',name:'Cantor das Âncoras',color:'#82e5d2',description:'Sustenta um escudo temporário em um aliado próximo.',response:'Rompa a ligação atacando o cantor; sua morte remove o escudo.',windup:.8,shield:18,shieldDuration:4,range:360,recovery:1.15},
 bulwark:{id:'bulwark',type:'brute',name:'Baluarte de Ferro',color:'#e7cb87',description:'Reduz golpes pela frente enquanto a guarda resiste.',response:'Contorne a guarda, quebre o escudo ou ataque na recuperação.'},
 boss:{id:'boss',type:'warden',name:'Guardião',color:'#d7a5f1',description:'Combina padrões próprios e muda de fase com metade da vida.',response:'Leia a preparação e aproveite os intervalos entre padrões.'},
});

const PORTAL = {id:'portal',name:'Fenda',x:1625,y:556.25,z:137.5,action:'Atravessar'};
const SEAL = {id:'seal',name:'Selo da Galeria',x:1493.75,y:562.5,z:137.5,action:'Restaurar'};
export const MISSION = freeze({id:'watcher_oath',title:'O juramento do Vigia',interactionRadius:70,heightTolerance:35,
  targets:{echo:{id:'echo',name:'Eco do Vigia',x:350,y:750,z:0,action:'Escutar'},seal:{...SEAL},portal:{...PORTAL}}});
const cover = (key,x,y,h=112,hp=90) => ({key,type:'cover',x,y,z:0,radius:40,height:h,maxHp:hp});
const hanging = (key,x,y) => ({key,type:'hanging',x,y,z:0,radius:26,height:185,maxHp:24,
  dropHeight:185,fallDuration:.8,damageRadius:120,damageEnemy:70,damagePlayer:24});
const ward = (key,x,y) => ({key,type:'ward',x,y,z:0,radius:28,height:88,maxHp:70});
const gate = () => ({key:'gallery_gate',type:'gate',x:1510,y:565,z:137.5,radius:30,height:130,maxHp:1});
const common = () => [cover('cover_west',820,930),{...cover('cover_east',1410,1000,120,110),radius:44},hanging('hanging_brazier',1200,800)];
const interaction = (id,name,x,y,action='Ativar',z=0) => ({id,name,x,y,z,action});
const mission = (id,title,kind,extra={}) => ({id,title,kind,interactionRadius:70,heightTolerance:35,
  targets:{echo:interaction('echo','Memória',1770,565,'Escutar',137.5),seal:{...SEAL},portal:{...PORTAL},...extra}});
const wave = (entries) => entries;
// Authored angles per room, not one repeated spawn rotation. Counts and base
// type budgets match campaign v1.0 so tactical roles do not silently add HP.
const ENCOUNTER_POSITIONS = {
 2:[[[425,755],[1050,1060],[1600,760],[1500,1070]],[[460,1040],[1535,570],[1430,1015],[1000,760],[1750,1010]],[[460,780],[1060,1090],[1760,565],[1450,1030],[1020,780],[1640,820]]],
 3:[[[540,800],[1010,1070],[1675,800],[1450,1015]],[[470,1030],[1740,570],[1515,900],[1000,760],[1600,1090]],[[480,1050],[1050,770],[1760,565],[1460,1020],[1030,1090],[1570,750]]],
 4:[[[420,760],[1050,1060],[1730,740],[1400,1040]],[[610,1080],[1430,570],[1490,1040],[1000,750],[1750,1050]],[[450,740],[960,1080],[1760,565],[1410,1010],[1040,780],[1670,565]]],
 5:[[[400,1040],[1050,780],[1740,760],[1430,930]],[[430,750],[1760,565],[1480,880],[1020,1100],[1660,1090]],[[450,780],[1000,1090],[1740,565],[1460,900],[1030,780],[1730,1080]]],
 6:[[[400,1040],[1030,770],[1720,740],[1450,940]],[[440,750],[1760,565],[1450,1000],[1020,1090],[1610,750]],[[450,1060],[1030,780],[1750,565],[1430,1000],[1000,1100],[1720,750]]],
 7:[[[460,1040],[1050,760],[1760,750],[1450,1010]],[[440,800],[1750,565],[1400,1020],[1020,1080],[1630,750]],[[440,1000],[990,750],[1405,570],[1450,1050],[1030,1100],[1740,565]]],
 8:[[[400,1030],[1020,750],[1740,760],[1440,900]],[[430,750],[1405,570],[1480,1050],[1020,1090],[1750,1050]],[[460,1040],[1000,760],[1760,565],[1480,890],[1030,1100],[1740,750]]],
 9:[[[440,760],[1040,1080],[1730,1030],[1430,750]],[[450,1030],[1760,565],[1410,1050],[1020,760],[1710,1010]],[[450,760],[1040,1080],[1405,570],[1410,1000],[1010,770],[1740,565]]],
 10:[[[440,760],[1020,1080],[1740,760],[1420,1040]],[[440,1070],[1760,565],[1430,1000],[1040,770],[1740,1060]],[[440,780],[1040,1090],[1405,570],[1440,1010],[1010,770],[1750,565]]],
};
const layoutWaves = (roomIndex,bossId=null) => {
 const types=[['sentinel','sentinel','archer','brute'],['sentinel','archer','brute','sentinel','archer'],['sentinel','sentinel','archer','brute','sentinel','archer']];
 return types.map((row,wi)=>row.map((type,i)=>[bossId&&wi===2&&i===row.length-1?'warden':type,...ENCOUNTER_POSITIONS[roomIndex][wi][i],...(bossId&&wi===2&&i===row.length-1?[bossId]:[])]));
};

const hazard = (key,x,y,radius,period,damage,color) => ({key,x,y,z:0,radius,period,windup:1,activeDuration:.2,damage,enemyDamage:damage*2,color});

const ROOM_DEFINITIONS = [
  {index:0,id:'runic_sanctuary',name:'Santuário das Marés Rúnicas',roomName:'Santuário das Marés Rúnicas',biomeIndex:0,enemyCounts:[4,6,7],
    waves:[wave([['sentinel',456.25,800],['sentinel',1012.5,812.5],['archer',1475,1000],['brute',1600,831.25]]),
      wave([['sentinel',425,975],['sentinel',912.5,700],['sentinel',1050,1062.5],['archer',1487.5,568.75],['archer',1650,1006.25],['brute',1375,850]]),
      wave([['sentinel',437.5,737.5],['sentinel',950,1012.5],['sentinel',1031.25,687.5],['archer',1412.5,1012.5],['archer',1762.5,568.75],['brute',1587.5,831.25],['warden',1537.5,568.75]])],
    mission:{...MISSION,kind:'echo'},props:common(),hazards:[],
    lore:'O Vigia guardou esta passagem até que seu próprio nome se perdeu. Seu juramento ainda ressoa entre as pedras.',
    echoText:'Guardei esta passagem até a Fenda apagar meu nome. Leve meu juramento ao selo; ainda resta uma lembrança além dele.',
    sealText:'A pedra reconhece o juramento. Além da Fenda, as correntes de uma memória se agitam.',journalId:'watcher_oath'},
  {index:1,id:'lost_names_gallery',name:'Galeria dos Nomes Perdidos',roomName:'Galeria dos Nomes Perdidos',biomeIndex:0,enemyCounts:[4,5,6],bossId:'runic_guardian',
    waves:[[['sentinel',500,1020],['sentinel',1000,710],['archer',1750,1050],['brute',1550,870]],
      [['sentinel',430,1000],['sentinel',1040,1080],['archer',1405,570],['archer',1760,1040],['brute',1100,850]],
      [['sentinel',450,740],['sentinel',990,1080],['archer',1405,570],['archer',1770,570],['brute',1600,1050],['warden',1680,565,'runic_guardian']]],
    mission:mission('lost_name','O nome que a pedra esqueceu','wards',{echo:interaction('echo','Nome Perdido',1770,565,'Escutar',137.5)}),
    props:[...common(),ward('ward_west',390,760),ward('ward_east',1660,950),gate()],hazards:[],
    lore:'A Fenda devora os nomes que ligam a memória ao corpo. As âncoras desta galeria foram erguidas para impedir que alguém lembrasse.',
    echoText:'Naev. Esse era meu nome. Enquanto alguém o guardar, a Fenda não terá levado tudo.',
    sealText:'O nome de Naev retorna à pedra. Nas Forjas, outros nomes ainda alimentam as chamas.',journalId:'naev'},
  {index:2,id:'forge_cistern',name:'Cisterna das Brasas',roomName:'Cisterna das Brasas',biomeIndex:1,enemyCounts:[4,5,6],waves:layoutWaves(2),
    mission:mission('forge_valves','O fogo que aprendeu a beber','valves',{valve_west:interaction('valve_west','Válvula do Poente',345,875,'Girar'),valve_east:interaction('valve_east','Válvula da Aurora',1690,1070,'Girar')}),
    props:[cover('cistern_cover',925,980),hanging('forge_brazier',1450,880)],hazards:[hazard('vent_west',500,805,76,5,18,'#ffae6b'),hazard('vent_east',1580,980,76,6,18,'#ffae6b')],
    lore:'Os nomes roubados alimentam as Forjas do Sol Partido. Abra as válvulas: o fogo precisa respirar antes de poder morrer.',
    echoText:'As chamas enfraquecem. Entre o metal e a fumaça, alguém ainda canta.',sealText:'A corrente de calor cede. O caminho para o coro se abre.',journalId:'forge_names'},
  {index:3,id:'cinder_choir',name:'Coro das Cinzas',roomName:'Coro das Cinzas',biomeIndex:1,enemyCounts:[4,5,6],waves:layoutWaves(3),
    mission:mission('cinder_rescue','A voz dentro da cinza','rescue',{rescue:interaction('rescue','Memória de Ilyra',430,760,'Libertar')}),
    props:[ward('cinder_cage',430,760),cover('choir_cover',1310,1060),hanging('choir_brazier',1050,850)],hazards:[hazard('choir_vent',1660,875,85,6,20,'#ffae6b')],
    lore:'Ilyra guardava as canções usadas para temperar o metal. Agora sua voz sustenta uma prisão de cinzas.',
    echoText:'Eu me chamava Ilyra. O Ferrador tomou nosso fogo e chamou de ordem o silêncio.',sealText:'A canção solta as últimas correntes. O Ferrador ouviu sua resposta.',journalId:'ilyra'},
  {index:4,id:'sun_anvil',name:'Bigorna do Sol Partido',roomName:'Bigorna do Sol Partido',biomeIndex:1,enemyCounts:[4,5,6],waves:layoutWaves(4,'forge_keeper'),bossId:'forge_keeper',
    mission:mission('forge_keystone','A chave sob a bigorna','key',{key:interaction('key','Chave Solar',600,760,'Recolher')}),
    props:[cover('anvil_west',480,960,120,110),cover('anvil_east',1600,900,120,110),gate()],hazards:[hazard('anvil_heat',1000,850,100,6,22,'#ffae6b')],
    lore:'O Ferrador do Sol Partido preferiu queimar os nomes a escutá-los. A chave de sua forja só responde quando o último martelo se cala.',
    echoText:'A Chave Solar conserva o calor de todas as mãos que a criaram.',sealText:'O fogo deixa de consumir lembranças. Uma voz chama sob as pedras da Cripta.',journalId:'sun_unbound'},
  {index:5,id:'echo_threshold',name:'Limiar dos Ecos',roomName:'Limiar dos Ecos',biomeIndex:2,enemyCounts:[4,5,6],waves:layoutWaves(5),
    mission:mission('rune_memory','A ordem das lembranças','runes',{rune_moon:interaction('rune_moon','Runa da Lua',400,820,'Lembrar'),rune_tide:interaction('rune_tide','Runa da Maré',1000,1050,'Lembrar'),rune_name:interaction('rune_name','Runa do Nome',1720,790,'Lembrar')}),
    props:[cover('crypt_pillar',820,880),cover('crypt_obelisk',1450,1040)],hazards:[hazard('echo_silence',1190,900,88,7,17,'#bca2ff')],
    lore:'Na Cripta das Vozes, lembrar fora de ordem devolve o nome ao silêncio. A pedra ensina: Lua, Maré, Nome.',
    echoText:'Lua para ver, Maré para voltar, Nome para permanecer. A passagem reconhece a sequência.',sealText:'As runas respondem juntas. Um jardim de nomes desperta na escuridão.',journalId:'three_runes'},
  {index:6,id:'nameless_garden',name:'Jardim Sem Voz',roomName:'Jardim Sem Voz',biomeIndex:2,enemyCounts:[4,5,6],waves:layoutWaves(6),
    mission:mission('garden_rescue','O jardineiro esquecido','rescue',{rescue:interaction('rescue','Memória de Oren',1710,980,'Libertar')}),
    props:[ward('garden_cage',1710,980),cover('garden_tomb',540,890),hanging('garden_stone',1250,1010)],hazards:[hazard('garden_silence',950,770,80,5.5,18,'#bca2ff')],
    lore:'Oren plantava uma pedra para cada nome devolvido. Sua própria pedra permanece vazia, presa à última raiz.',
    echoText:'Oren. Você trouxe de volta o jardineiro. Agora podemos lembrar de quem nunca recebeu uma lápide.',sealText:'O jardim volta a ter voz. O Véu tenta recolher as últimas lembranças.',journalId:'oren'},
  {index:7,id:'veil_observatory',name:'Observatório do Véu',roomName:'Observatório do Véu',biomeIndex:2,enemyCounts:[4,5,6],waves:layoutWaves(7,'veil_weaver'),bossId:'veil_weaver',
    mission:mission('veil_anchors','O fio que prende a voz','wards'),
    props:[ward('ward_west',410,735),ward('ward_east',1700,1050),cover('veil_cover',950,900),gate()],hazards:[hazard('veil_silence',1480,850,95,6.5,20,'#bca2ff')],
    lore:'A Tecelã protegeu os vivos apagando os mortos. Suas âncoras confundem esquecimento com paz.',
    echoText:'As vozes não pediam silêncio. Pediam alguém disposto a carregá-las.',sealText:'O Véu se rompe. No Trono, o primeiro nome roubado espera pelo último.',journalId:'veil_unbound'},
  {index:8,id:'broken_oath_bridge',name:'Ponte dos Juramentos',roomName:'Ponte dos Juramentos',biomeIndex:3,enemyCounts:[4,5,6],waves:layoutWaves(8),
    mission:mission('throne_valves','A corrente inversa','valves',{valve_west:interaction('valve_west','Nó do Juramento',400,1060,'Desatar'),valve_east:interaction('valve_east','Nó da Ausência',1690,760,'Desatar')}),
    props:[cover('bridge_left',600,800),cover('bridge_right',1450,990),hanging('bridge_stone',1110,930)],hazards:[hazard('bridge_void',960,790,90,5,20,'#ed9ed6'),hazard('bridge_void_east',1710,1010,80,7,20,'#ed9ed6')],
    lore:'Cada juramento esquecido se tornou uma corrente no Trono da Fenda. Desate os nós para devolver o caminho a quem o perdeu.',
    echoText:'Uma corrente pode prender um corpo. Um juramento lembrado pode trazer esse corpo de volta.',sealText:'A ponte sustenta seus passos. O coração da Fenda bate do outro lado.',journalId:'oath_bridge'},
  {index:9,id:'memory_heart',name:'Coração das Memórias',roomName:'Coração das Memórias',biomeIndex:3,enemyCounts:[4,5,6],waves:layoutWaves(9),
    mission:mission('heart_runes','Aquilo que escolhemos guardar','runes',{rune_moon:interaction('rune_moon','Runa da Lua',430,770,'Lembrar'),rune_tide:interaction('rune_tide','Runa da Maré',970,1080,'Lembrar'),rune_name:interaction('rune_name','Runa do Nome',1730,990,'Lembrar')}),
    props:[cover('heart_cover',800,900),ward('heart_ward',1550,850)],hazards:[hazard('heart_pulse',1190,890,110,6,22,'#ed9ed6')],
    lore:'Naev, Ilyra e Oren já não são ecos isolados. Lua, Maré, Nome: o coração aprende a bater por aqueles que voltaram.',
    echoText:'Não somos o que a Fenda deixou. Somos os nomes que escolhemos guardar.',sealText:'O coração responde. O trono já não pode esconder seu vazio.',journalId:'memory_heart'},
  {index:10,id:'nameless_throne',name:'Trono do Nome Vazio',roomName:'Trono do Nome Vazio',biomeIndex:3,enemyCounts:[4,5,6],waves:layoutWaves(10,'rift_sovereign'),bossId:'rift_sovereign',final:true,
    mission:mission('last_name','O último nome da Fenda','final',{echo:interaction('echo','Primeira Memória',990,790,'Escutar')}),
    props:[cover('throne_left',450,1000,120,110),cover('throne_right',1690,900,120,110)],hazards:[hazard('throne_pulse',1200,1030,105,7,24,'#ed9ed6')],
    lore:'O Nome Vazio não nasceu sem memória. Ele devorou todas as outras para nunca ouvir a própria perda.',
    echoText:'Meu primeiro nome era Eiran. Esqueci quem fui para não sentir quem perdi. Você trouxe as vozes de volta.',
    sealText:'Naev guarda a passagem, Ilyra devolve o fogo e Oren planta os nomes. A Fenda já não precisa devorar ninguém.',journalId:'eiran'},
  {index:11,id:'architect_workshop',name:'Oficina do Arquiteto',roomName:'Oficina do Arquiteto',biomeIndex:0,optional:true,enemyCounts:[3],
    waves:[[['sentinel',440,780],['archer',1730,1020],['warden',1450,820,'architect']]],bossId:'architect',
    mission:mission('architect_trial','A medida da ausência','artifact',{echo:interaction('echo','Artefato do Arquiteto',1050,850,'Recolher'),portal:interaction('portal','Fenda de Retorno',1625,556.25,'Retornar',137.5)}),
    props:[cover('architect_pillar',850,830,120,110),cover('architect_slab',1510,1050),hanging('architect_stone',1180,950)],hazards:[],
    lore:'O Arquiteto construiu as primeiras âncoras para conter a Fenda. Agora mede cada vida pelo espaço que sua ausência deixa.',
    echoText:'A medida estava errada. Um nome lembrado ocupa mais espaço que a ausência. Leve esta última obra.',
    sealText:'A Oficina devolve você ao ponto de partida.',journalId:'architect'},
];

const encounter=(title,intent,roles)=>({title,intent,roles});
const ENCOUNTERS = [
 [encounter('A linha do juramento','O rompedor fixa a direção; o duelista tenta cercar.', ['duelist','charger','marksman','bulwark']),
  encounter('A galeria vigia','Uma mira no alto e outra no piso pedem cobertura e movimento.', ['duelist','charger','duelist','marksman','marksman','bulwark']),
  encounter('A pedra desperta','Saia das marcas enquanto encontra uma abertura no guardião.', ['charger','duelist','duelist','marksman','hexer','bulwark','boss'])],
 [encounter('Entre as âncoras','Use as colunas para cortar a mira e separar os perseguidores.', ['charger','duelist','marksman','bulwark']),
  encounter('A voz que protege','O cantor sustenta a linha; interrompê-lo desfaz o escudo.', ['duelist','charger','hexer','cantor','bulwark']),
  encounter('O nome sob a pedra','Mantenha espaço para ler o Guardião e as marcas no piso.', ['charger','duelist','hexer','marksman','bulwark','boss'])],
 [encounter('Pressão das válvulas','Saia da linha da investida e da marca de calor.', ['duelist','charger','hexer','bulwark']),
  encounter('Duas margens','A cobertura corta a mira enquanto você atravessa a cisterna.', ['charger','hexer','bulwark','duelist','marksman']),
  encounter('Calor em movimento','Dois avanços e uma marca punem ficar parado.', ['charger','duelist','hexer','bulwark','charger','marksman'])],
 [encounter('O coro sustenta a prisão','O cantor protege um aliado; procure a fonte da ligação.', ['duelist','duelist','cantor','bulwark']),
  encounter('Voz e ferro','Separar o cantor do baluarte enfraquece a linha.', ['duelist','cantor','bulwark','charger','marksman']),
  encounter('O canto interrompido','A marca desloca você, mas o cantor continua sendo a fonte do escudo.', ['duelist','charger','hexer','bulwark','charger','cantor'])],
 [encounter('O martelo escolhe uma linha','Esquive para o lado do rompedor; circule o baluarte.', ['charger','duelist','marksman','bulwark']),
  encounter('Sob a bigorna','Evite as marcas e interrompa a mira antes de avançar.', ['charger','hexer','bulwark','duelist','marksman']),
  encounter('O Ferrador responde','Os impactos do Ferrador também alcançam seus aliados.', ['charger','duelist','hexer','bulwark','duelist','boss'])],
 [encounter('Lua','Uma marca anuncia onde você não deve permanecer.', ['duelist','charger','hexer','bulwark']),
  encounter('Maré','Cruze o espaço entre a marca e o tiro; não siga uma linha só.', ['duelist','hexer','bulwark','charger','marksman']),
  encounter('Nome','Uma mira alta cobre o piso; atraia a investida para um espaço livre.', ['duelist','charger','hexer','bulwark','duelist','marksman'])],
 [encounter('Raízes da prisão','O cantor mantém a guarda; alcance-o pelo lado livre.', ['duelist','charger','cantor','bulwark']),
  encounter('As pedras respondem','Use a queda e a cobertura para romper o grupo protegido.', ['charger','cantor','bulwark','duelist','hexer']),
  encounter('O jardim respira','As marcas deslocam; a ligação mostra quem protege a linha.', ['charger','duelist','cantor','bulwark','duelist','hexer'])],
 [encounter('O primeiro fio','Mude de direção depois que o rompedor fixar a linha.', ['duelist','charger','hexer','bulwark']),
  encounter('O nó do silêncio','Escolha entre romper a proteção e sair das marcas.', ['charger','hexer','bulwark','duelist','cantor']),
  encounter('A Tecelã do Véu','O leque e o círculo deixam rotas diferentes de fuga.', ['duelist','charger','hexer','bulwark','duelist','boss'])],
 [encounter('Juramentos em marcha','A mira e a investida deixam de seguir você quando o aviso termina.', ['charger','duelist','marksman','bulwark']),
  encounter('A corrente inversa','Cruze as linhas pela lateral e evite recuar sobre a marca.', ['charger','hexer','bulwark','charger','marksman']),
  encounter('Passagem disputada','Dois rompedores abrem e fecham o espaço em momentos diferentes.', ['charger','charger','marksman','bulwark','duelist','hexer'])],
 [encounter('As vozes se juntam','Um cantor protege o grupo, mas não a si próprio.', ['duelist','charger','cantor','bulwark']),
  encounter('A lembrança se move','Use cobertura contra a mira e espaço contra a marca.', ['charger','hexer','bulwark','duelist','marksman']),
  encounter('O coração insiste','Rompa a ligação enquanto evita a marca e a linha.', ['duelist','charger','hexer','bulwark','charger','cantor'])],
 [encounter('A última margem','Separe a investida da marca antes de avançar.', ['charger','duelist','hexer','bulwark']),
  encounter('O silêncio se protege','O cantor ainda sustenta a guarda; sua ligação denuncia o alvo.', ['charger','hexer','bulwark','duelist','cantor']),
  encounter('O Nome Vazio','Leia os padrões do Trono; os perseguidores deixam aberturas após atacar.', ['duelist','charger','hexer','bulwark','charger','boss'])],
 [encounter('A medida da ausência','Interrompa a ligação e leia as marcas do Arquiteto.', ['charger','cantor','boss'])],
];
export const ROOMS = freeze(ROOM_DEFINITIONS.map((room,index)=>({...room,encounters:ENCOUNTERS[index]})));


export const JOURNAL = freeze([
  {id:'watcher_oath',title:'O juramento',text:ROOMS[0].lore},
  {id:'naev',title:'Vigia Naev',text:ROOMS[1].echoText},
  ...ROOMS.slice(2).map(r=>({id:r.journalId,title:r.name,text:r.echoText})),
]);
export const CAMPAIGN = freeze({id:'names_returned',version:'1.1.0',mainRoomCount:11,optionalRoomIndex:11,
  totalEnemies:ROOMS.slice(0,11).reduce((n,r)=>n+r.enemyCounts.reduce((a,b)=>a+b,0),0),
  sidePortal:{id:'side_portal',name:'Fenda do Arquiteto',x:265,y:1010,z:0,action:'Entrar'},
  ending:{id:'names_returned',title:'Os nomes voltaram',text:'A Fenda se fecha sem levar outra lembrança. Naev volta a vigiar a passagem. Ilyra acende um fogo que aquece; Oren planta um jardim onde cada pedra tem um nome. Eiran encontra, por fim, espaço para sua própria perda. O Andarilho parte levando o que escolheu guardar.',
    epilogue:'As cicatrizes da Fenda ainda podem ser revisitadas em Corrupção. Esta história chegou ao fim; os nomes permanecem.'}});

export const getClassDefinition = id => CLASSES.find(c=>c.id===id) ?? CLASSES[0];
export const getPaletteDefinition = id => PALETTES.find(p=>p.id===id) ?? PALETTES[0];
