/** Permanent progression. Pure transactions: no storage, DOM or engine mutation. */
export const PROFILE_VERSION = 1;
export const PROFILE_KEY = 'andarilho_campaign_profile_v1';
const int = (value, lo=0, hi=1e9) => Number.isFinite(value) ? Math.max(lo,Math.min(hi,Math.floor(value))) : lo;
const rows = value => Array.isArray(value) ? value : Object.values(value || {});
const list = (catalog,key) => rows(catalog?.[key] || catalog?.[key.toLowerCase()]);
const choose = (value, choices, fallback) => choices.includes(value) ? value : fallback;
const unique = values => [...new Set(values)];
const roomIds = catalog => list(catalog,'ROOMS').map((r,i)=>Number.isInteger(r.index)?r.index:i);
const cleanRunId = value => typeof value==='string' && /^[\w.:-]{1,140}$/.test(value);

export function createProfile(catalog={}) {
  return normalizeProfile({},catalog);
}

export function normalizeProfile(value,catalog={}) {
  const source=value && typeof value==='object' && !Array.isArray(value) ? value : {};
  const classes=list(catalog,'CLASSES').map(a=>a.id),palettes=list(catalog,'PALETTES').map(a=>a.id);
  const upgrades={};
  for(const item of list(catalog,'UPGRADES'))upgrades[item.id]=int(source.upgrades?.[item.id],0,item.maxLevel);
  const knownRooms=roomIds(catalog);
  const clearedRooms=unique((Array.isArray(source.clearedRooms)?source.clearedRooms:[]).filter(id=>knownRooms.includes(id))).sort((a,b)=>a-b);
  const unlockedAmulets=list(catalog,'AMULETS').filter(a=>!Number.isInteger(a.unlockRoom)||a.unlockRoom<0||clearedRooms.includes(a.unlockRoom)).map(a=>a.id);
  const amulets=unique((Array.isArray(source.amulets)?source.amulets:[]).filter(id=>unlockedAmulets.includes(id))).slice(0,1+(upgrades.slots||0));
  const maxCorruption=int(source.maxCorruption,0,5);
  return {
    version:PROFILE_VERSION,essence:int(source.essence),
    classId:choose(source.classId,classes,classes.includes('warrior')?'warrior':classes[0]||'warrior'),
    gender:source.gender==='female'?'female':'male',
    paletteId:choose(source.paletteId,palettes,palettes.includes('eclipse')?'eclipse':palettes[0]||'eclipse'),
    upgrades,amulets,unlockedAmulets,maxCorruption,corruption:int(source.corruption,0,maxCorruption),
    clears:int(source.clears,0,99999),deaths:int(source.deaths,0,99999),runs:int(source.runs,0,99999),
    clearedRooms,bestRoom:clearedRooms.length?Math.max(...clearedRooms):-1,
    journalIds:unique((Array.isArray(source.journalIds)?source.journalIds:[]).filter(id=>typeof id==='string'&&id.length<100)).slice(0,160),
    seenIntro:source.seenIntro===true,playSeconds:int(source.playSeconds,0,1e9),
    settledRuns:unique((Array.isArray(source.settledRuns)?source.settledRuns:[]).filter(cleanRunId)).slice(-128),
  };
}

export function upgradeCost(profile,id,catalog) {
  const item=list(catalog,'UPGRADES').find(a=>a.id===id);
  if(!item)return null;
  const level=int(profile.upgrades?.[id],0,item.maxLevel);
  return level>=item.maxLevel?null:int(item.baseCost+item.costStep*level);
}

export function buyUpgrade(value,id,catalog) {
  const profile=normalizeProfile(value,catalog),cost=upgradeCost(profile,id,catalog);
  if(cost===null)return {ok:false,profile,message:'Esta melhoria já atingiu o limite.'};
  if(profile.essence<cost)return {ok:false,profile,message:`Faltam ${cost-profile.essence} essências para esta melhoria.`};
  profile.essence-=cost;profile.upgrades[id]++;
  return {ok:true,profile:normalizeProfile(profile,catalog),message:'Melhoria permanente adquirida. Vale para sua próxima incursão.'};
}

export function customizeProfile(value,changes,catalog) {
  const profile=normalizeProfile(value,catalog);
  for(const key of ['classId','gender','paletteId','corruption'])if(Object.hasOwn(changes||{},key))profile[key]=changes[key];
  return normalizeProfile(profile,catalog);
}

export function toggleAmulet(value,id,catalog) {
  const profile=normalizeProfile(value,catalog);
  if(!profile.unlockedAmulets.includes(id))return {ok:false,profile,message:'Este amuleto ainda precisa ser encontrado na campanha.'};
  if(profile.amulets.includes(id))profile.amulets=profile.amulets.filter(item=>item!==id);
  else {
    if(profile.amulets.length>=1+(profile.upgrades.slots||0))return {ok:false,profile,message:'Retire um amuleto ou desbloqueie outro encaixe na bancada.'};
    profile.amulets.push(id);
  }
  return {ok:true,profile,message:profile.amulets.includes(id)?'Amuleto equipado para a próxima incursão.':'Amuleto retirado.'};
}

/** Reward a run once, including abandonment; reloading cannot credit it twice. */
export function settleRun(value,state,catalog) {
  const profile=normalizeProfile(value,catalog);
  if(!state || !cleanRunId(state.runId) || profile.settledRuns.includes(state.runId))return {ok:false,profile,earned:0};
  const earned=int(state.essenceEarned,0,999999);
  profile.essence=int(profile.essence+earned);
  profile.runs++;profile.deaths+=state.status==='dead'?1:0;
  profile.playSeconds+=int(state.time,0,1e7);
  profile.settledRuns.push(state.runId);
  profile.clearedRooms=unique([...profile.clearedRooms,...(state.clearedRooms||[]),...(state.architectArtifact?[11]:[])]);
  profile.journalIds=unique([...profile.journalIds,...(state.journalIds||[])]);
  if(state.status==='won'&&!state.legacyCompleted){
    profile.clears++;profile.maxCorruption=Math.max(profile.maxCorruption,Math.min(5,int(state.corruption,0,5)+1));
  }
  return {ok:true,profile:normalizeProfile(profile,catalog),earned};
}

/** Discoveries can be browsed while a run is active, without banking its money. */
export function mergeDiscoveries(value,state,catalog) {
  const profile=normalizeProfile(value,catalog);
  profile.clearedRooms=unique([...profile.clearedRooms,...(state?.clearedRooms||[]),...(state?.architectArtifact?[11]:[])]);
  profile.journalIds=unique([...profile.journalIds,...(state?.journalIds||[])]);
  return normalizeProfile(profile,catalog);
}

export function optionsForRun(value,catalog) {
  const p=normalizeProfile(value,catalog);
  return {classId:p.classId,gender:p.gender,paletteId:p.paletteId,corruption:p.corruption,
    upgrades:{...p.upgrades},amulets:[...p.amulets]};
}
