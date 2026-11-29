import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTitleMesh, poseTitleMesh, computeTitleLayout, createTitleScene } from '../title-scene.mjs';
import { Dungeon } from '../engine.mjs';

const metadata=JSON.parse(readFileSync(new URL('../assets/title-scene.json',import.meta.url),'utf8'));
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const near=(a,b,epsilon=1e-7)=>assert.ok(Math.abs(a-b)<=epsilon,`${a} differs from ${b}`);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function fixture({pending=false}={}){
  const calls=[],host={dataset:{}},document={hidden:false,focused:true,hasFocus(){return this.focused;}};
  const context={depth:0,failImage:null,save(){this.depth++;calls.push(['save']);},restore(){this.depth--;assert.ok(this.depth>=0);calls.push(['restore']);},
    drawImage(image,...args){calls.push(['drawImage',image,...args]);if(image===this.failImage)throw new Error('simulated decode/context failure');}};
  for(const name of ['setTransform','transform','translate','scale','fillRect','beginPath','moveTo','lineTo','closePath','clip'])
    context[name]=(...args)=>calls.push([name,...args]);
  const canvas={width:300,height:150,clientWidth:1363,clientHeight:936,hidden:true,ownerDocument:document,
    getContext(kind){assert.equal(kind,'2d');return context;},closest(selector){assert.equal(selector,'.title-screen');return host;}};
  const backgroundImage={naturalWidth:1585,naturalHeight:992,complete:true};
  const heroImage={naturalWidth:pending?0:1585,naturalHeight:pending?0:992,complete:!pending};
  const scene=createTitleScene({canvas,backgroundImage,heroImage,metadata});
  return {scene,canvas,context,document,host,calls,heroImage,backgroundImage,reset(){calls.length=0;}};
}

// Node checks geometry and lifecycle, not beauty, image identity or mobile FPS.
test('title layout covers desktop/mobile viewports and resize keeps a bounded finite bitmap',()=>{
  for(const [w,h,dpr] of [[1363,936,2],[844,390,3],[667,375,3],[390,844,4],[3840,2160,3],[7680,4320,4],[20000,20000,10]]){
    const layout=computeTitleLayout(w,h,metadata);assert.ok(Object.values(layout).every(Number.isFinite));
    assert.ok(layout.x<=0&&layout.y<=0);assert.ok(layout.x+layout.width>=w-1e-8);assert.ok(layout.y+layout.height>=h-1e-8);
    const {scene,canvas}=fixture(),size=scene.resize(w,h,dpr);
    assert.ok(size.width>0&&size.height>0);assert.ok(size.width*size.height<=1600000);
    assert.ok(size.dpr>0&&size.dpr<=1.5);assert.equal(canvas.width,size.width);assert.equal(canvas.height,size.height);
  }
  const {scene}=fixture();const safe=scene.resize(NaN,Infinity,NaN);assert.ok(Object.values(safe).every(Number.isFinite));
});

test('face and full hand/weapon stay rigid, their declared motion is bounded and the cropped body base remains fixed',()=>{
  const mesh=buildTitleMesh(metadata),groups=Object.fromEntries(['face','weapon','base'].map(kind=>[kind,mesh.vertices.map((v,i)=>v.rigid===kind?i:null).filter(i=>i!==null)]));
  for(const group of Object.values(groups))assert.ok(group.length>=3);
  for(const cell of mesh.cells.filter(c=>['face','weapon'].includes(c.rigid)))
    assert.ok(cell.ids.every(id=>mesh.vertices[id].rigid===cell.rigid),'a protected cell must not shear at an unprotected corner');
  for(const time of [0,.6,1.8,3.4,4.1,4.5,5.2,6.1,10,11.8,16.3]){
    const points=poseTitleMesh(mesh,time);
    for(const kind of ['face','weapon']){
      const ids=groups[kind],first=ids[0];
      for(const id of ids)near(distance(mesh.vertices[first],mesh.vertices[id]),distance(points[first],points[id]));
    }
    const face0=groups.face[0],offset={x:points[face0].x-mesh.vertices[face0].x,y:points[face0].y-mesh.vertices[face0].y};
    for(const id of groups.face){near(points[id].x-mesh.vertices[id].x,offset.x);near(points[id].y-mesh.vertices[id].y,offset.y);}
    assert.ok(Math.hypot(offset.x,offset.y)<=1.1);
    const [a,b]=groups.weapon,original={x:mesh.vertices[b].x-mesh.vertices[a].x,y:mesh.vertices[b].y-mesh.vertices[a].y},posed={x:points[b].x-points[a].x,y:points[b].y-points[a].y};
    const angle=Math.atan2(original.x*posed.y-original.y*posed.x,original.x*posed.x+original.y*posed.y);
    assert.ok(Math.abs(angle)<=metadata.rigid.weapon.maxRotationDegrees*Math.PI/180+1e-8);
    const pivot=metadata.rigid.weapon.pivot,c=Math.cos(angle),s=Math.sin(angle),v=mesh.vertices[a];
    const rotated={x:pivot.x+(v.x-pivot.x)*c-(v.y-pivot.y)*s,y:pivot.y+(v.x-pivot.x)*s+(v.y-pivot.y)*c};
    assert.ok(distance(rotated,points[a])<=metadata.rigid.weapon.maxTranslation+1e-8);
    for(const id of groups.base)assert.deepEqual(points[id],{x:mesh.vertices[id].x,y:mesh.vertices[id].y});
  }
});

test('mesh poses remain finite, preserve triangle orientation and never mutate metadata or source geometry',()=>{
  const source=freeze(structuredClone(metadata)),before=JSON.stringify(source),mesh=buildTitleMesh(source),original=JSON.stringify(mesh);
  assert.ok(mesh.triangles.length<=450,'decorative mesh must remain bounded');
  const area=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(const time of [-3,0,.1,1,4.3,5.1,6.2,11.8,19,1e8,NaN,Infinity]){
    const points=poseTitleMesh(mesh,time);assert.ok(points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
    for(const triangle of mesh.triangles){
      assert.ok(triangle.inverse.every(Number.isFinite));
      const [a,b,c]=triangle.ids,old=area(mesh.vertices[a],mesh.vertices[b],mesh.vertices[c]),now=area(points[a],points[b],points[c]);
      assert.ok(old*now>0,'mesh triangle inverted');assert.ok(Math.abs(now/old)>.8&&Math.abs(now/old)<1.2,'excessive local deformation');
    }
    assert.deepEqual(poseTitleMesh(mesh,time,{reducedMotion:true}),mesh.vertices.map(({x,y})=>({x,y})));
  }
  assert.equal(JSON.stringify(source),before);assert.equal(JSON.stringify(mesh),original);
});

test('covered title, hidden tab and lost focus perform no draw and resume without advancing through hidden time',()=>{
  const f=fixture(),game=new Dungeon({seed:8}),gameBefore=game.serialize();f.scene.resize(1363,936,2);
  assert.equal(f.scene.render(0,{visible:true}),true);f.reset();assert.equal(f.scene.render(.05,{visible:true}),true);
  const poseBefore=f.calls.filter(c=>c[0]==='transform').map(c=>c.slice(1));f.reset();
  assert.equal(f.scene.render(100,{visible:false}),false);assert.equal(f.calls.length,0);
  assert.equal(f.scene.render(101,{visible:true}),true);
  assert.deepEqual(f.calls.filter(c=>c[0]==='transform').map(c=>c.slice(1)),poseBefore);f.reset();
  f.document.hidden=true;assert.equal(f.scene.render(200,{visible:true}),false);assert.equal(f.calls.length,0);
  f.document.hidden=false;f.document.focused=false;assert.equal(f.scene.render(300,{visible:true}),false);assert.equal(f.calls.length,0);
  f.document.focused=true;assert.equal(f.scene.render(301,{visible:true}),true);
  assert.equal(f.context.depth,0);assert.deepEqual(game.serialize(),gameBefore,'decoration must not advance the campaign');
});

test('title draws at a bounded cadence and reduced motion redraws only after invalidation',()=>{
  const f=fixture();f.scene.resize(844,390,3);let frames=0;
  for(let i=0;i<=120;i++)frames+=Number(f.scene.render(i/120,{visible:true}));
  assert.ok(frames>=20&&frames<=25,`${frames} draws in one second`);
  f.reset();assert.equal(f.scene.render(2,{visible:true,reducedMotion:true}),true);
  assert.equal(f.calls.filter(c=>c[0]==='drawImage').length,2,'static mode uses the two complete registered images');
  assert.equal(f.calls.filter(c=>c[0]==='transform').length,0);f.reset();
  for(const time of [2.1,3,10,50])assert.equal(f.scene.render(time,{visible:true,reducedMotion:true}),false);
  assert.equal(f.calls.length,0);f.scene.resize(667,375,3);
  assert.equal(f.scene.render(51,{visible:true,reducedMotion:true}),true);assert.equal(f.calls.filter(c=>c[0]==='drawImage').length,2);
  f.reset();assert.equal(f.scene.render(51.05,{visible:true,reducedMotion:false}),true);assert.ok(f.calls.some(c=>c[0]==='transform'));
  assert.equal(f.context.depth,0);
});

test('poster swaps atomically only after both images draw, and a late decode uses real nonzero crops',()=>{
  const f=fixture({pending:true});f.scene.resize(1363,936,2);
  assert.equal(f.scene.render(0),false);assert.equal(f.scene.ready,false);assert.equal(f.canvas.hidden,true);
  assert.equal(f.host.dataset.titleAnimated,undefined);assert.equal(f.calls.length,0);
  Object.assign(f.heroImage,{complete:true,naturalWidth:1585,naturalHeight:992});
  f.context.failImage=f.heroImage;
  assert.equal(f.scene.render(.1),false);assert.equal(f.scene.ready,false);assert.equal(f.canvas.hidden,true);
  assert.equal(f.host.dataset.titleAnimated,undefined);assert.equal(f.context.depth,0);
  f.context.failImage=null;f.reset();assert.equal(f.scene.render(.15),true);
  assert.equal(f.scene.ready,true);assert.equal(f.canvas.hidden,false);assert.equal(f.host.dataset.titleAnimated,'true');
  const crops=f.calls.filter(c=>c[0]==='drawImage'&&c[1]===f.heroImage);assert.ok(crops.length>0);
  for(const [,image,sx,sy,sw,sh] of crops){assert.ok(sw>0&&sh>0);assert.ok(sx>=0&&sy>=0);assert.ok(sx+sw<=image.naturalWidth+1e-8&&sy+sh<=image.naturalHeight+1e-8);}
  for(const call of f.calls)for(const value of call.slice(1))if(typeof value==='number')assert.ok(Number.isFinite(value));
});

test('draw failure restores the poster; destroy is idempotent and stops all further work',()=>{
  const f=fixture();f.scene.resize(667,375,2);assert.equal(f.scene.render(0),true);
  f.context.failImage=f.heroImage;assert.equal(f.scene.render(.05),false);
  assert.equal(f.scene.ready,false);assert.equal(f.canvas.hidden,true);assert.equal(f.host.dataset.titleAnimated,undefined);assert.equal(f.context.depth,0);
  f.context.failImage=null;assert.equal(f.scene.render(.1),true);
  f.scene.destroy();f.scene.destroy();assert.equal(f.scene.ready,false);assert.equal(f.canvas.hidden,true);
  assert.equal(f.host.dataset.titleAnimated,undefined);f.reset();assert.equal(f.scene.render(100),false);assert.equal(f.scene.resize(844,390,3),null);
  assert.equal(f.calls.length,0);
});
