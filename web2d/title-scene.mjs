/** Decorative title-only animation. The game owns time, visibility and resize.
 * The original poster remains visible until both registered layers are drawn.
 * No RAF, timers, asset requests, input listeners or game-state access here.
 */
const SOURCE_WIDTH=1586,SOURCE_HEIGHT=992,FRAME_TIME=1/24,MAX_DPR=1.5,MAX_PIXELS=1600000;
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const smooth=value=>{const t=clamp(value,0,1);return t*t*(3-2*t);};
const rect=(value,fallback)=>({x:finite(value?.x,fallback.x),y:finite(value?.y,fallback.y),
  width:Math.max(1,finite(value?.width,fallback.width)),height:Math.max(1,finite(value?.height,fallback.height))});

export const TITLE_DEFAULT_METADATA=Object.freeze({
  stage:Object.freeze({width:SOURCE_WIDTH,height:SOURCE_HEIGHT}),
  hero:Object.freeze({bounds:Object.freeze({x:474,y:8,width:1040,height:984}),
    placement:Object.freeze({x:0,y:0,width:SOURCE_WIDTH,height:SOURCE_HEIGHT})}),
  rigid:Object.freeze({face:Object.freeze({x:999,y:94,width:216,height:166}),
    weapon:Object.freeze({pivot:Object.freeze({x:920,y:470}),polygon:Object.freeze([
      [855,466],[953,457],[999,553],[1023,636],[1083,657],[1510,959],
      [1498,991],[1000,789],[920,735],[908,680],[805,630],[810,584],[863,578],[906,611],
    ].map(point=>Object.freeze(point)))})}),
});

function metadataFor(input={}){
  const stage={width:Math.max(1,finite(input.stage?.width,SOURCE_WIDTH)),height:Math.max(1,finite(input.stage?.height,SOURCE_HEIGHT))};
  const sx=stage.width/SOURCE_WIDTH,sy=stage.height/SOURCE_HEIGHT,scaled=r=>({x:r.x*sx,y:r.y*sy,width:r.width*sx,height:r.height*sy});
  const placement=rect(input.hero?.placement,{x:0,y:0,width:stage.width,height:stage.height});
  const rawBounds=rect(input.hero?.bounds,scaled(TITLE_DEFAULT_METADATA.hero.bounds));
  const x=clamp(rawBounds.x,placement.x,placement.x+placement.width-1),y=clamp(rawBounds.y,placement.y,placement.y+placement.height-1);
  const bounds={x,y,width:Math.min(rawBounds.width,placement.x+placement.width-x),height:Math.min(rawBounds.height,placement.y+placement.height-y)};
  const face=rect(input.rigid?.face,scaled(TITLE_DEFAULT_METADATA.rigid.face));
  const defaultWeapon=TITLE_DEFAULT_METADATA.rigid.weapon;
  const polygon=Array.isArray(input.rigid?.weapon?.polygon)&&input.rigid.weapon.polygon.length>=3?
    input.rigid.weapon.polygon.map(p=>[finite(p[0]),finite(p[1])]):defaultWeapon.polygon.map(p=>[p[0]*sx,p[1]*sy]);
  const pivot={x:finite(input.rigid?.weapon?.pivot?.x,defaultWeapon.pivot.x*sx),y:finite(input.rigid?.weapon?.pivot?.y,defaultWeapon.pivot.y*sy)};
  const base=rect(input.rigid?.base,scaled({x:472,y:974,width:1040,height:18}));
  const deformation=input.deformation??{};
  const breath={bounds:rect(deformation.breath?.bounds,scaled({x:1000,y:260,width:281,height:360})),
    maxX:clamp(finite(deformation.breath?.maxX,2),0,4),maxY:clamp(finite(deformation.breath?.maxY,3),0,4),
    periodSeconds:clamp(finite(deformation.breath?.periodSeconds,4.8),3,8)};
  const cape={bounds:rect(deformation.cape?.bounds,scaled({x:472,y:440,width:529,height:552})),
    maxX:clamp(finite(deformation.cape?.maxX,6),0,8),maxY:clamp(finite(deformation.cape?.maxY,3),0,4)};
  const hair={bounds:rect(deformation.hair?.bounds,scaled({x:940,y:11,width:270,height:209})),
    maxX:clamp(finite(deformation.hair?.maxX,3),0,4),maxY:clamp(finite(deformation.hair?.maxY,1.5),0,2)};
  return {stage,placement,bounds,face,base,breath,cape,hair,weapon:{polygon,pivot,
    maxRotationDegrees:clamp(finite(input.rigid?.weapon?.maxRotationDegrees,1.6),0,2),
    maxTranslation:clamp(finite(input.rigid?.weapon?.maxTranslation,2),0,3)},sx,sy};
}

/** Matches the poster's cover positioning, including its 1.015 reveal scale. */
export function computeTitleLayout(width,height,metadata={}){
  const m=metadataFor(metadata),w=Math.max(1,finite(width,1)),h=Math.max(1,finite(height,1));
  const anchor=w<=550?.65:w<=850?.57:.5,zoom=1.015;
  const cover=Math.max(w/m.stage.width,h/m.stage.height),scale=cover*zoom;
  return {x:(w-m.stage.width*cover)*anchor*zoom+w*(1-zoom)/2,
    y:(h-m.stage.height*cover)*.5*zoom+h*(1-zoom)/2,scale,width:m.stage.width*scale,height:m.stage.height*scale};
}

function inside(point,polygon){
  let found=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a[1]>point.y)!==(b[1]>point.y)&&point.x<(b[0]-a[0])*(point.y-a[1])/(b[1]-a[1])+a[0])found=!found;
  }
  return found;
}
function segmentIntersects(a,b,c,d){
  const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  const abC=cross(a,b,c),abD=cross(a,b,d),cdA=cross(c,d,a),cdB=cross(c,d,b);
  if(Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0])||
    Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.max(c[1],d[1])<Math.min(a[1],b[1]))return false;
  return abC*abD<=0&&cdA*cdB<=0;
}
function intersectsPolygon(box,polygon){
  const x=box.x,y=box.y,r=x+box.width,b=y+box.height,corners=[[x,y],[r,y],[r,b],[x,b]];
  if(polygon.some(p=>p[0]>=x&&p[0]<=r&&p[1]>=y&&p[1]<=b))return true;
  if(corners.some(p=>inside({x:p[0],y:p[1]},polygon)))return true;
  for(let i=0;i<polygon.length;i++)for(let j=0;j<4;j++)
    if(segmentIntersects(polygon[i],polygon[(i+1)%polygon.length],corners[j],corners[(j+1)%4]))return true;
  return false;
}
const intersectsRect=(a,b)=>a.x<=b.x+b.width&&a.x+a.width>=b.x&&a.y<=b.y+b.height&&a.y+a.height>=b.y;
function axisPoints(start,length,count,extra){
  const points=Array.from({length:count+1},(_,i)=>start+length*i/count);
  for(const value of extra)if(value>start+.5&&value<start+length-.5)points.push(value);
  return points.sort((a,b)=>a-b).filter((value,index,array)=>!index||value-array[index-1]>.5);
}

/** Rigid regions protect entire intersecting cells, including their four corners.
 * Consequently no triangle crossing an eye, wrist or sword edge can shear it.
 */
export function buildTitleMesh(metadata={}){
  const m=metadataFor(metadata),b=m.bounds;
  // Even cells spread the transition into nearby fabric. Global cuts at the
  // face or bottom crop made narrow strips that stretched during the gesture.
  const xs=axisPoints(b.x,b.width,10,[]);
  const ys=axisPoints(b.y,b.height,10,[]);
  const vertices=[],cells=[],triangles=[];
  for(const y of ys)for(const x of xs)vertices.push({x,y,rigid:null});
  for(let row=0;row<ys.length-1;row++)for(let col=0;col<xs.length-1;col++){
    const a=row*xs.length+col,c=a+xs.length,ids=[a,a+1,c+1,c];
    const box={x:xs[col],y:ys[row],width:xs[col+1]-xs[col],height:ys[row+1]-ys[row]};
    const kind=intersectsRect(box,m.face)?'face':intersectsPolygon(box,m.weapon.polygon)?'weapon':intersectsRect(box,m.base)?'base':null;
    const priority={face:3,weapon:2,base:1};
    if(kind)for(const id of ids)if((priority[kind]||0)>(priority[vertices[id].rigid]||0))vertices[id].rigid=kind;
    cells.push({ids,box,rigid:kind});
  }
  for(const cell of cells)for(const ids of [[cell.ids[0],cell.ids[1],cell.ids[2]],[cell.ids[0],cell.ids[2],cell.ids[3]]]){
    const [a,b,c]=ids.map(id=>vertices[id]),ux=b.x-a.x,uy=b.y-a.y,vx=c.x-a.x,vy=c.y-a.y,det=ux*vy-vx*uy;
    triangles.push({ids,box:cell.box,inverse:[vy/det,-vx/det,-uy/det,ux/det]});
  }
  return {metadata:m,vertices,triangles,cells};
}

function titleMotion(time,reducedMotion,metadata){
  if(reducedMotion)return {breath:0,wind:0,hair:0,gesture:0};
  const t=Math.max(0,finite(time)),phase=t%11.8;
  // A single, unhurried adjustment: lift, settle, then rest for most of the loop.
  const lift=smooth((phase-3.4)/.9),settle=smooth((phase-4.6)/1.5);
  return {breath:Math.sin(t*Math.PI*2/metadata.breath.periodSeconds),wind:(Math.sin(t*1.12)+.22*Math.sin(t*2.03+.8))/1.22,
    hair:Math.sin(t*1.55+.45),gesture:lift*(1-settle)};
}

/** Pure pose calculation, also used by the contract tests. */
export function poseTitleMesh(mesh,time,{reducedMotion=false}={}){
  const m=mesh.metadata,pose=titleMotion(time,reducedMotion,m),angle=-m.weapon.maxRotationDegrees*Math.PI/180*pose.gesture;
  const cosine=Math.cos(angle),sine=Math.sin(angle),pivot=m.weapon.pivot;
  return mesh.vertices.map(vertex=>{
    const {x,y}=vertex;
    if(reducedMotion||vertex.rigid==='base')return {x,y};
    // One rigid transform for the entire face/ears; no independent eye motion.
    if(vertex.rigid==='face')return {x:x+.25*pose.breath*m.sx,y:y-1.05*pose.breath*m.sy};
    // Forearm, grip and complete blade share exactly this rigid transform.
    if(vertex.rigid==='weapon')return {x:pivot.x+(x-pivot.x)*cosine-(y-pivot.y)*sine+.15*m.weapon.maxTranslation*pose.breath*m.sx,
      y:pivot.y+(x-pivot.x)*sine+(y-pivot.y)*cosine-.65*m.weapon.maxTranslation*pose.breath*m.sy};
    const nx=x/m.sx,ny=y/m.sy;
    const b=m.breath.bounds,c=m.cape.bounds,h=m.hair.bounds;
    const torsoX=(x-b.x-b.width*.5)/(b.width*.7),torsoY=(y-b.y-b.height*.5)/(b.height*.75);
    const torso=Math.exp(-(torsoX**2)-(torsoY**2));
    const cape=smooth((y-c.y)/(c.height*.55))*(1-smooth((x-c.x-c.width*.55)/(c.width*.45)))*
      (1-smooth((y-m.base.y+80*m.sy)/(80*m.sy)));
    const capePhase=Math.sin(Math.max(0,finite(time))*1.12+(ny-450)*.0045);
    const hair=(1-smooth((y-h.y-h.height*.7)/(h.height*.3)))*smooth((x-h.x)/(h.width*.22))*(1-smooth((x-h.x-h.width*.85)/(h.width*.2)));
    const hairTip=hair*(.45+.55*(1-smooth((y-h.y-24*m.sy)/(h.height*.5))));
    return {x:x+m.sx*(torso*torsoX*m.breath.maxX*pose.breath+cape*m.cape.maxX*(.82*pose.wind+.18*capePhase)+hairTip*m.hair.maxX*pose.hair),
      y:y+m.sy*(-m.breath.maxY*torso*pose.breath+cape*m.cape.maxY*.7*capePhase+hairTip*m.hair.maxY*.6*pose.wind)};
  });
}

const imageSize=image=>({width:finite(image?.naturalWidth,finite(image?.width)),height:finite(image?.naturalHeight,finite(image?.height))});
const loaded=image=>{const size=imageSize(image);return image&&image.complete!==false&&size.width>0&&size.height>0;};

export function createTitleScene({canvas,backgroundImage,heroImage,metadata={}}={}){
  const context=canvas?.getContext?.('2d',{alpha:false})??null,host=canvas?.closest?.('.title-screen')??null;
  const mesh=buildTitleMesh(metadata),m=mesh.metadata;
  let width=0,height=0,ratio=1,destroyed=false,ready=false,dirty=true,lastTime=null,lastDraw=-Infinity,elapsed=0,lastReduced=null;
  let layout=null,crops=[],sourceWidth=0,sourceHeight=0;
  function prepareCrops(){
    const hero=imageSize(heroImage);
    if(hero.width===sourceWidth&&hero.height===sourceHeight&&crops.length)return;
    sourceWidth=hero.width;sourceHeight=hero.height;dirty=true;
    crops=mesh.triangles.map(triangle=>{
      const b=triangle.box,p=m.placement,pad=2*Math.max(m.sx,m.sy);
      // The clip extends slightly across a shared edge. Its texture must also
      // include a sampling border, otherwise exact crops reveal a visible grid.
      const x=Math.max(p.x,b.x-pad),y=Math.max(p.y,b.y-pad);
      const width=Math.min(p.x+p.width,b.x+b.width+pad)-x,height=Math.min(p.y+p.height,b.y+b.height+pad)-y;
      return [(x-p.x)/p.width*hero.width,(y-p.y)/p.height*hero.height,width/p.width*hero.width,height/p.height*hero.height,x,y,width,height];
    });
  }
  function resize(w,h,dpr=1){
    if(destroyed)return null;
    const nextW=clamp(Math.round(finite(w,1)),1,16384),nextH=clamp(Math.round(finite(h,1)),1,16384);
    const nextRatio=Math.min(MAX_DPR,Math.max(.1,finite(dpr,1)),Math.sqrt(MAX_PIXELS/(nextW*nextH)));
    const pixelW=Math.max(1,Math.floor(nextW*nextRatio)),pixelH=Math.max(1,Math.floor(nextH*nextRatio));
    if(width!==nextW||height!==nextH||canvas?.width!==pixelW||canvas?.height!==pixelH){
      width=nextW;height=nextH;ratio=nextRatio;layout=computeTitleLayout(width,height,metadata);dirty=true;
      if(canvas){if(canvas.width!==pixelW)canvas.width=pixelW;if(canvas.height!==pixelH)canvas.height=pixelH;}
    }
    return {width:pixelW,height:pixelH,dpr:ratio};
  }
  function drawMesh(points){
    const overlap=.38/Math.max(.1,ratio*layout.scale);
    for(let i=0;i<mesh.triangles.length;i++){
      const triangle=mesh.triangles[i],source=mesh.vertices[triangle.ids[0]],p=points[triangle.ids[0]],q=points[triangle.ids[1]],r=points[triangle.ids[2]];
      const [i00,i01,i10,i11]=triangle.inverse;
      const ax=(q.x-p.x)*i00+(r.x-p.x)*i10,cx=(q.x-p.x)*i01+(r.x-p.x)*i11;
      const ay=(q.y-p.y)*i00+(r.y-p.y)*i10,cy=(q.y-p.y)*i01+(r.y-p.y)*i11;
      const center={x:(p.x+q.x+r.x)/3,y:(p.y+q.y+r.y)/3};
      context.save();
      try{
        context.beginPath();
        for(const [index,point] of [p,q,r].entries()){
          const dx=point.x-center.x,dy=point.y-center.y,length=Math.max(.01,Math.hypot(dx,dy));
          context[index?'lineTo':'moveTo'](point.x+dx/length*overlap,point.y+dy/length*overlap);
        }
        context.closePath();context.clip();context.transform(ax,ay,cx,cy,p.x-ax*source.x-cx*source.y,p.y-ay*source.x-cy*source.y);
        context.drawImage(heroImage,...crops[i]);
      }finally{context.restore();}
    }
  }
  function render(time,{visible=true,reducedMotion=false}={}){
    const document=canvas?.ownerDocument;
    if(destroyed||!visible||document?.hidden||(typeof document?.hasFocus==='function'&&!document.hasFocus())){lastTime=null;return false;}
    if(!context||!loaded(backgroundImage)||!loaded(heroImage))return false;
    prepareCrops();
    if(!width||!height)resize(canvas.clientWidth||canvas.width||1,canvas.clientHeight||canvas.height||1,1);
    const now=Math.max(0,finite(time)),gap=lastTime===null?0:Math.max(0,now-lastTime);lastTime=now;
    if(!reducedMotion&&gap<.25)elapsed+=gap;
    if(lastReduced!==reducedMotion){dirty=true;lastReduced=reducedMotion;}
    if(!dirty&&(reducedMotion||now-lastDraw<FRAME_TIME))return false;
    context.save();
    try{
      context.setTransform(ratio,0,0,ratio,0,0);context.globalAlpha=1;context.globalCompositeOperation='source-over';
      context.fillStyle='#10151d';context.fillRect(0,0,width,height);
      context.translate(layout.x,layout.y);context.scale(layout.scale,layout.scale);
      context.drawImage(backgroundImage,0,0,m.stage.width,m.stage.height);
      if(reducedMotion)context.drawImage(heroImage,m.placement.x,m.placement.y,m.placement.width,m.placement.height);
      else drawMesh(poseTitleMesh(mesh,elapsed));
    }catch{
      // A partial decode must never replace the approved, complete poster.
      ready=false;if(canvas)canvas.hidden=true;if(host?.dataset)delete host.dataset.titleAnimated;
      return false;
    }finally{context.restore();}
    lastDraw=now;dirty=false;
    if(!ready){ready=true;if(canvas)canvas.hidden=false;if(host?.dataset)host.dataset.titleAnimated='true';}
    return true;
  }
  function destroy(){
    if(destroyed)return;destroyed=true;ready=false;lastTime=null;
    if(canvas)canvas.hidden=true;if(host?.dataset)delete host.dataset.titleAnimated;
  }
  return {resize,render,destroy,get ready(){return ready;},get size(){return {width:canvas?.width||0,height:canvas?.height||0,dpr:ratio};}};
}
