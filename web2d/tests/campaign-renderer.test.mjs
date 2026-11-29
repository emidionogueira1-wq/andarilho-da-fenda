import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {drawCampaignHero,drawCampaignBoss,drawHazards,drawCampaignObjective,drawCampaignProjectile} from '../campaign-renderer.mjs';
import {CLASSES,PALETTES} from '../campaign.mjs';

// Record Canvas calls to catch invalid geometry before it can abort a game frame.
class Canvas {
  constructor(){this.calls=[];this.stack=[];this.globalAlpha=1;this.filter='none';}
  save(){this.stack.push({globalAlpha:this.globalAlpha,filter:this.filter});}
  restore(){assert.ok(this.stack.length,'balanced Canvas saves');Object.assign(this,this.stack.pop());}
  measureText(text){return {width:String(text).length*8};}
  createRadialGradient(...args){this.record('gradient',args);return {addColorStop(at){assert.ok(at>=0&&at<=1);}};}
  record(name,args){for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value),`${name} requires finite geometry`);this.calls.push([name,...args]);}
}
for(const method of ['translate','scale','rotate','beginPath','closePath','arc','ellipse','moveTo','lineTo','bezierCurveTo','quadraticCurveTo','fill','stroke','fillRect','drawImage','fillText']){
  Canvas.prototype[method]=function(...args){this.record(method,args);};
}
const manifest=()=>JSON.parse(readFileSync(new URL('../assets/hero-campaign.json',import.meta.url),'utf8'));

test('campaign atlases have complete frames, valid anchors and a constant anatomical scale',()=>{
  for(const gender of ['male','female']){
    const atlas=manifest().atlases[gender];assert.equal(atlas.frames.length,20);assert.ok(atlas.referenceHeight>100);
    for(const frame of atlas.frames){
      const [x,y,w,h]=frame.rect;assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=atlas.width&&y+h<=atlas.height);
      assert.ok(frame.anchorX>=0&&frame.anchorX<=w&&frame.footY>=0&&frame.footY<=h);
    }
  }
});

test('all six weapons, two bodies and three palettes render every animation phase without mutating actors',()=>{
  const meta=manifest(),images={male:new Map(),female:new Map()};
  for(const gender of Object.keys(images))for(const p of PALETTES)images[gender].set(p.id,{width:meta.atlases[gender].width,height:meta.atlases[gender].height});
  const poses=[...Array.from({length:8},(_,frameIndex)=>({source:'animation',clip:'hero_run',frameIndex,mirror:1})),
    ...Array.from({length:4},(_,frameIndex)=>({source:'animation',clip:'hero_jump',frameIndex,mirror:-1})),
    ...Array.from({length:12},(_,index)=>({source:'legacy',index,mirror:1}))];
  const actor=Object.freeze({x:700,y:1000,z:70,attackTimer:.2,attackElapsed:.15,attackDuration:.4,anim:'attack',furyTimer:3});
  for(const gender of ['male','female'])for(const cls of CLASSES)for(const pal of PALETTES)for(const pose of poses){
    const c=new Canvas();assert.equal(drawCampaignHero(c,actor,pose,{gender,classId:cls.id,paletteId:pal.id},{manifest:meta,images,time:2}),true);
    assert.equal(c.stack.length,0);assert.equal(c.globalAlpha,1);assert.equal(c.calls.filter(row=>row[0]==='drawImage').length,1);
  }
});

test('hazard warnings mark the exact damaging radius and drawing never advances their timer',()=>{
  const warning=Object.freeze({x:600,y:800,z:0,radius:90,state:'warning',timer:.6,windup:1,color:'#ffae6b'});
  const c=new Canvas();drawHazards(c,[warning],4);
  assert.ok(c.calls.some(row=>row[0]==='arc'&&row[3]===90));assert.equal(warning.timer,.6);assert.equal(c.stack.length,0);
  const inactive=new Canvas();drawHazards(inactive,[{...warning,state:'idle'}],4);assert.equal(inactive.calls.length,0);
});

test('new interactables and class projectiles retain Canvas state and finite coordinates',()=>{
  for(const type of ['valve','rune','key','rescue','artifact']){
    const target=Object.freeze({id:'rune_moon',type,name:'Memória',x:300,y:700,z:0,active:true,complete:false,order:0});
    const c=new Canvas();assert.equal(drawCampaignObjective(c,target,2,{selected:true}),true);assert.equal(c.stack.length,0);assert.equal(c.globalAlpha,1);
  }
  for(const type of ['arrow','orb']){
    const c=new Canvas();assert.equal(drawCampaignProjectile(c,Object.freeze({type,x:300,y:700,z:42,vx:700,vy:10,radius:12,color:'#ff8c7d',element:'fire'}),2),true);assert.equal(c.stack.length,0);
  }
});

test('every new boss uses its own complete atlas row for preparation, impact and injury',()=>{
  const meta=JSON.parse(readFileSync(new URL('../assets/boss-campaign.json',import.meta.url),'utf8'));
  assert.equal(meta.frames.length,16);
  for(const [bossId,row]of Object.entries(meta.rows))for(const [column,state]of ['idle','windup','attack','stunned'].entries()){
    const c=new Canvas(),frame=meta.frames[row*4+column];
    const [x,y,w,h]=frame.rect;assert.ok(x>=0&&y>=0&&x+w<=meta.width&&y+h<=meta.height);
    const actor=Object.freeze({bossId,state,x:1600,y:570,z:137.5,phase:2,hurtTimer:0});
    assert.equal(drawCampaignBoss(c,actor,{mirror:-1},{manifest:meta,image:{},time:1}),true);
    assert.equal(c.stack.length,0);assert.equal(c.filter,'none');
    assert.deepEqual(c.calls.find(call=>call[0]==='drawImage').slice(2,6),frame.rect);
  }
});
