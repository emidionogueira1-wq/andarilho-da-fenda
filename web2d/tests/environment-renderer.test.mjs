/** Visual contracts with a recording Canvas double. No browser or physics stub.
 * Run: node --test web2d/tests/environment-renderer.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {drawEnvironmentProp,drawEnvironmentGround} from '../environment-renderer.mjs';
import {drawFissure,drawRunicLightning,drawRunicChain} from '../magic-fx.mjs';

const FIELDS=['globalAlpha','globalCompositeOperation','shadowBlur','shadowColor','fillStyle','strokeStyle','lineWidth','lineJoin','lineCap','textAlign','textBaseline','font'];
class CanvasDouble {
  constructor(){
    this.globalAlpha=.8;this.globalCompositeOperation='multiply';this.shadowBlur=9;this.shadowColor='red';
    this.fillStyle='green';this.strokeStyle='blue';this.lineWidth=5;this.lineJoin='bevel';this.lineCap='square';
    this.textAlign='left';this.textBaseline='top';this.font='10px serif';
    this.matrix=[1,0,0,1,0,0];this.stack=[];this.calls=[];
  }
  snapshot(){return {styles:Object.fromEntries(FIELDS.map(k=>[k,this[k]])),matrix:[...this.matrix]};}
  save(){this.stack.push(this.snapshot());this.calls.push(['save']);}
  restore(){assert.ok(this.stack.length);const old=this.stack.pop();Object.assign(this,old.styles);this.matrix=old.matrix;this.calls.push(['restore']);}
  translate(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));const m=this.matrix;m[4]+=m[0]*x+m[2]*y;m[5]+=m[1]*x+m[3]*y;this.calls.push(['translate',x,y]);}
  scale(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));const m=this.matrix;m[0]*=x;m[1]*=x;m[2]*=y;m[3]*=y;this.calls.push(['scale',x,y]);}
  rotate(angle){assert.ok(Number.isFinite(angle));const [a,b,c,d,e,f]=this.matrix,s=Math.sin(angle),co=Math.cos(angle);this.matrix=[a*co+c*s,b*co+d*s,c*co-a*s,d*co-b*s,e,f];this.calls.push(['rotate',angle]);}
  createLinearGradient(...args){args.forEach(v=>assert.ok(Number.isFinite(v)));const result={args,stops:[],addColorStop(at,color){assert.ok(at>=0&&at<=1);this.stops.push([at,color]);}};this.calls.push(['gradient',args]);return result;}
  drawImage(image,...args){args.forEach(v=>assert.ok(Number.isFinite(v)));this.calls.push(['drawImage',image,...args]);}
  fill(){assert.ok(this.globalAlpha>=0&&this.globalAlpha<=1);this.calls.push(['fill',this.globalAlpha,this.fillStyle]);}
  stroke(){assert.ok(this.globalAlpha>=0&&this.globalAlpha<=1);this.calls.push(['stroke',this.globalAlpha,this.strokeStyle]);}
}
for(const method of ['beginPath','closePath','moveTo','lineTo','quadraticCurveTo','bezierCurveTo','rect','fillRect','clip']){
  CanvasDouble.prototype[method]=function(...args){args.forEach(v=>assert.ok(Number.isFinite(v),`${method}: ${v}`));this.calls.push([method,...args]);};
}
for(const method of ['fillText','strokeText'])CanvasDouble.prototype[method]=function(text,x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));this.calls.push([method,text,x,y]);};

const FRAME_IDS=['coverwhole','coverrubble','hanging','fallenrubble','wardpedestal','gate'];
const frames=FRAME_IDS.map((id,i)=>({id,rect:[i*100,0,100,140],anchorX:50,footY:128,heightReference:100,bounds:{x:10,y:20,width:80,height:108}}));
const image=Object.freeze({complete:true,width:600,height:140});
const cover=Object.freeze({id:1,key:'cover_west',type:'cover',x:820,y:930,z:0,radius:40,height:112,hp:90,maxHp:90,state:'intact',timer:0});
const hanging=Object.freeze({id:3,key:'hanging_brazier',type:'hanging',x:1200,y:800,z:0,radius:26,height:185,hp:24,maxHp:24,state:'intact',timer:0,dropHeight:185,fallDuration:.8,damageRadius:120});
const options={image,frames,reducedMotion:true};
function render(fn,...args){
  const ctx=new CanvasDouble(),before=ctx.snapshot();fn(ctx,...args);
  assert.deepEqual(ctx.snapshot(),before,'Canvas state must be restored');assert.equal(ctx.stack.length,0);
  return JSON.parse(JSON.stringify(ctx.calls));
}
const operations=(calls,name)=>calls.filter(row=>row[0]===name);

test('cover uses the real frame and local foot anchor at the ground position',()=>{
  const calls=render(drawEnvironmentProp,cover,4,options),draw=operations(calls,'drawImage')[0];
  assert.deepEqual(operations(calls,'translate')[0],['translate',820,930]);
  assert.deepEqual(draw.slice(2,6),frames[0].rect);
  assert.equal(draw[6],-50*1.12);assert.equal(draw[7],-128*1.12);
  assert.equal(draw[8],100*1.12);assert.equal(draw[9],140*1.12);
});

test('broken cover selects rubble at a reduced height rather than a full-height pillar',()=>{
  const calls=render(drawEnvironmentProp,Object.freeze({...cover,state:'broken',hp:0}),4,options);
  const draw=operations(calls,'drawImage')[0];assert.deepEqual(draw.slice(2,6),frames[1].rect);
  assert.ok(draw[9]<50);assert.equal(operations(calls,'fillRect').length,0);
  assert.equal(operations(calls,'fillText').length,0);
  const ratioFrames=frames.map(frame=>frame.id==='coverrubble'?{...frame,recommendedHeightRatio:.58}:frame);
  const scaled=render(drawEnvironmentProp,Object.freeze({...cover,state:'broken',hp:0}),4,{...options,frames:ratioFrames});
  assert.equal(operations(scaled,'drawImage')[0][9],140*(112*.58/100));
});

test('suspended body falls from dropHeight using the countdown, then becomes floor rubble',()=>{
  const initial=render(drawEnvironmentProp,hanging,2,options);
  const falling=render(drawEnvironmentProp,Object.freeze({...hanging,state:'falling',hp:0,timer:.4}),2,options);
  const broken=render(drawEnvironmentProp,Object.freeze({...hanging,state:'broken',hp:0,timer:0}),2,options);
  assert.deepEqual(operations(initial,'translate')[0],['translate',1200,615]);
  assert.deepEqual(operations(falling,'translate')[0],['translate',1200,800-185*.75]);
  assert.deepEqual(operations(broken,'translate')[0],['translate',1200,800]);
  assert.deepEqual(operations(initial,'drawImage')[0].slice(2,6),frames[2].rect);
  assert.deepEqual(operations(broken,'drawImage')[0].slice(2,6),frames[3].rect);
  const weakLink=operations(initial,'fillText').find(row=>row[1]==='Corrente frágil');
  assert.ok(weakLink);assert.equal(weakLink[3]+615,800-44);
  assert.ok(operations(initial,'moveTo').some(row=>row[1]===5&&row[2]===152));
});

test('open gate keeps its painted frame while clearing the center of the walking passage',()=>{
  const gate={id:6,key:'gallery_gate',type:'gate',x:1510,y:565,z:137.5,radius:30,height:130,state:'intact'};
  const closed=render(drawEnvironmentProp,Object.freeze(gate),0,options);
  const open=render(drawEnvironmentProp,Object.freeze({...gate,state:'open'}),0,options);
  assert.equal(operations(closed,'clip').length,0);assert.equal(operations(open,'clip').length,1);
  const rectangles=operations(open,'rect').map(row=>row.slice(1));
  const includes=(x,y)=>rectangles.some(([left,top,width,height])=>x>=left&&x<=left+width&&y>=top&&y<=top+height);
  assert.equal(includes(0,-10),false);assert.equal(includes(-45,-10),true);
  assert.ok(operations(open,'fillText').some(row=>row[1]==='Passagem aberta'));
  assert.deepEqual(operations(open,'drawImage')[0].slice(2,6),frames[5].rect);
});

test('fall warning uses the 120-unit danger radius and remains stable with a paused timer',()=>{
  const prop=Object.freeze({...hanging,state:'falling',timer:.5,hp:0}),props=Object.freeze([prop]);
  const first=render(drawEnvironmentGround,props,4,{reducedMotion:false});
  assert.deepEqual(first,render(drawEnvironmentGround,props,40,{reducedMotion:false}));
  const points=first.filter(row=>['moveTo','lineTo'].includes(row[0]));
  assert.ok(points.some(row=>row[1]>116));assert.ok(points.some(row=>row[1]<-116));
  assert.ok(points.every(row=>Math.abs(row[1])<125&&Math.abs(row[2])<125));
  assert.ok(operations(first,'fillText').some(row=>row[1]==='Afaste-se'));
});

test('health appears only after damage and the two wards have distinct directions',()=>{
  const healthy=render(drawEnvironmentProp,cover,1,options);
  const damaged=render(drawEnvironmentProp,Object.freeze({...cover,hp:45}),1,options);
  assert.equal(operations(healthy,'fillRect').length,0);assert.equal(operations(damaged,'fillRect').length,2);
  for(const [key,label] of [['ward_west','Âncora do Poente'],['ward_east','Âncora do Silêncio']]){
    const calls=render(drawEnvironmentProp,Object.freeze({...cover,key,type:'ward',height:88}),1,options);
    assert.ok(operations(calls,'fillText').some(row=>row[1]===label));
    assert.deepEqual(operations(calls,'drawImage')[0].slice(2,6),frames[4].rect);
  }
});

test('runic bolt/chain keep gameplay immutable, use projected endpoints and freeze decoration',()=>{
  const bolt=Object.freeze({id:21,type:'lightning',x:400,y:600,z:42,vx:700,vy:200,radius:12,ttl:.5});
  const chain=Object.freeze({type:'lightning_chain',x:400,y:600,z:42,to:Object.freeze({x:520,y:650,z:72}),ttl:.15,maxTtl:.18});
  for(const [fn,data] of [[drawRunicLightning,bolt],[drawRunicChain,chain]]){
    assert.deepEqual(render(fn,data,2,{reducedMotion:true}),render(fn,data,20,{reducedMotion:true}));
    assert.deepEqual(render(fn,data,2),render(fn,data,2));
    assert.deepEqual(render(fn,{...data,ttl:0},2),[['save'],['restore']]);
  }
  const calls=render(drawRunicChain,chain,2,{reducedMotion:true});
  assert.deepEqual(operations(calls,'translate')[0],['translate',400,558]);
  assert.equal(operations(calls,'rotate')[0][1],Math.atan2(20,120));
  assert.ok(operations(calls,'lineTo').some(row=>Math.abs(row[1]-Math.hypot(120,20))<1e-8&&row[2]===0));
});

test('fissure placement accepts world x/y/scale and preserves previous defaults',()=>{
  const defaults=render(drawFissure,2,{active:true,reducedMotion:true});
  const moved=render(drawFissure,2,{x:1625,y:281.25,scale:1.25,active:true,reducedMotion:true});
  assert.deepEqual(operations(defaults,'translate')[0],['translate',1300,225]);
  assert.deepEqual(operations(defaults,'scale')[0],['scale',1,1]);
  assert.deepEqual(operations(moved,'translate')[0],['translate',1625,281.25]);
  assert.deepEqual(operations(moved,'scale')[0],['scale',1.25,1.25]);
});

test('production atlas pivots and rubble ratios keep the original object scale',()=>{
  const atlas=JSON.parse(readFileSync(new URL('../assets/environment-props.json',import.meta.url),'utf8'));
  assert.deepEqual(atlas.frames.map(frame=>frame.id),FRAME_IDS);
  const production={image:{complete:true,width:atlas.width,height:atlas.height},frames:atlas.frames,reducedMotion:true};
  for(const frame of atlas.frames){
    assert.ok(frame.heightReference>0&&frame.anchorX>=0&&frame.footY>=0);
    assert.ok(frame.anchorX<=frame.rect[2]&&frame.footY<=frame.rect[3]);
  }
  for(const prop of [cover,hanging]){
    const live=render(drawEnvironmentProp,prop,0,production);
    const broken=render(drawEnvironmentProp,Object.freeze({...prop,state:'broken',hp:0}),0,production);
    const a=operations(live,'drawImage')[0],b=operations(broken,'drawImage')[0];
    assert.ok(Math.abs(a[8]/a[4]-b[8]/b[4])<1e-6,'Rubble uses the same pixel-to-world scale as the intact object');
  }
  const gate=Object.freeze({...cover,type:'gate',height:130,state:'open'});
  const calls=render(drawEnvironmentProp,gate,0,production),rectangles=operations(calls,'rect');
  assert.equal(rectangles.length,3);
  assert.ok(rectangles.every(row=>row.slice(1).every(Number.isFinite)));
});
