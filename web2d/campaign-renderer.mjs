// Campaign presentation. All ranges, targeting and damage come from the engine.
// Illustrated bodies are raster atlases; equipment is attached vector artwork.
import {getClassDefinition, getPaletteDefinition} from './campaign.mjs';
import {sampleHeroAction} from './animation.mjs';
import {sampleSwordArm} from './sword-rig.mjs';

const TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const alpha=(color,a)=>`${color}${Math.round(clamp(a)*255).toString(16).padStart(2,'0')}`;
const heroSurfaces=new WeakMap();
// One hero-sized pair, reused across frames. Blend complete opaque assemblies
// so translucent transitions cannot expose a hilt through the foreground hand.
const HERO_SURFACE={width:384,height:384,x:192,y:280};

function heroBlendSurface(c){
  if(!c.canvas)return null;
  const create=typeof OffscreenCanvas==='function'?(w,h)=>new OffscreenCanvas(w,h):
    typeof document!=='undefined'?(w,h)=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas;}:null;
  if(!create)return null;
  const transform=c.getTransform?.(),zoom=transform?Math.hypot(transform.a,transform.b):1;
  const resolution=clamp(Math.ceil(zoom*2)/2,1,2);
  let surfaces=heroSurfaces.get(c.canvas);
  if(!surfaces||surfaces.resolution!==resolution){
    const {width,height}=HERO_SURFACE;
    const layer=create(width*resolution,height*resolution),blend=create(width*resolution,height*resolution);
    surfaces={resolution,layer,blend,layerContext:layer.getContext('2d'),blendContext:blend.getContext('2d')};
    heroSurfaces.set(c.canvas,surfaces);
  }
  return surfaces;
}

export function createHeroPaletteCache(image,palettes){
  const cache=new Map([['eclipse',image]]);
  for(const palette of palettes){
    if(palette.id==='eclipse')continue;
    const surface=document.createElement('canvas');surface.width=image.width;surface.height=image.height;
    const c=surface.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0);
    const pixels=c.getImageData(0,0,surface.width,surface.height),data=pixels.data;
    const cloth=rgb(palette.cloth),hair=rgb(palette.hair),rune=rgb(palette.rune),metal=rgb(palette.metal);
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]<16)continue;
      const r=data[i],g=data[i+1],b=data[i+2],lum=r*.2126+g*.7152+b*.0722;
      const spread=Math.max(r,g,b)-Math.min(r,g,b);
      let target=null,strength=0,brightness=1;
      if(g>r*1.13 && b>r*1.12 && lum>24){
        target=lum>155?rune:cloth;strength=.88;brightness=lum>155?.65+lum/420:.4+lum/85;
      }else if(lum>128 && spread<43 && b>=r*.91){
        target=hair;strength=.93;brightness=.42+lum/300;
      }else if(lum>62 && lum<145 && b>r*1.06 && spread<43){
        target=metal;strength=.65;brightness=.28+lum/165;
      }
      if(target)for(let k=0;k<3;k++)data[i+k]=Math.round(data[i+k]*(1-strength)+clamp(target[k]*brightness,0,255)*strength);
    }
    c.putImageData(pixels,0,0);cache.set(palette.id,surface);
  }
  return cache;
}

export function campaignFrameIndex(pose){
  if(Number.isInteger(pose.campaignIndex))return clamp(pose.campaignIndex,0,19);
  if(pose.clip==='hero_run')return clamp(pose.frameIndex||0,0,7);
  if(pose.clip==='hero_jump')return 16+clamp(pose.frameIndex||0,0,3);
  if(pose.clip==='hero_idle')return 8;
  if(pose.source==='legacy'){
    if(pose.index>=8)return 12+clamp(pose.index-8,0,3);
    return ({0:8,1:9,2:10,3:11,4:0,5:2,6:4,7:6})[pose.index]??8;
  }
  return 8;
}

function polygon(c,points,fill,stroke='#080f1d',width=1.7){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function line(c,points,color,width=2){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
export function drawClassWeapon(c,weapon,palette,{attacking=false,guarding=false,time=0,progress=0,action=null,reducedMotion=false}={}){
  const glow=palette.rune,metal=palette.metal;
  const gesture=action?.weapon;
  c.save();c.lineCap='round';c.lineJoin='round';
  if(weapon==='sword'){
    c.rotate(gesture?.rotation??(attacking?-.95+progress*1.8:1.95));
    // The socket is the centre of the grasp, not the pommel. The handle must
    // fit the illustrated palm; its former full-size silhouette hid the hand.
    c.scale(.78,.78);c.translate(0,5);
    polygon(c,[[-5,8],[5,8],[4,-17],[0,-21],[-4,-17]],'#3b303b');
    polygon(c,[[-4,-18],[-6,-79],[0,-101],[7,-79],[4,-18]],'#a7bbc7');
    polygon(c,[[0,-96],[0,-21],[4,-24],[5,-78]],'#527a87',null);
    line(c,[[-3,-22],[-4,-78],[0,-96]],'#e4e8df',.8);
    polygon(c,[[-14,-20],[-13,-26],[-5,-23],[0,-27],[5,-23],[14,-26],[16,-20],[6,-17],[-6,-17]],metal);
    line(c,[[-10,-22],[-3,-20],[0,-23],[4,-20],[12,-22]],'#dbd4b4',.8);
    for(let n=0;n<3;n++)line(c,[[-3,3-n*5],[3,1-n*5]],'#917a70',.8);
    c.shadowColor=glow;c.shadowBlur=7;line(c,[[0,-79],[-2,-69],[2,-62],[-1,-52],[2,-42]],glow,1.7);
    c.shadowBlur=0;
  }else if(weapon==='hammer'){
    // The shield keeps its guard silhouette while the hammer swings separately.
    c.save();c.translate(-38+(gesture?.shieldReach||0),10);c.rotate(guarding?-.08:-.2);
    polygon(c,[[-22,-37],[0,-48],[25,-37],[22,9],[0,28],[-21,10]],'#3d5864');
    polygon(c,[[-15,-32],[0,-40],[17,-32],[14,5],[0,18],[-14,5]],'#142632',metal,2);
    line(c,[[0,-31],[0,11],[-9,-2],[0,-12],[9,-2]],glow,2);c.restore();
    c.rotate(gesture?.rotation??(attacking?-.6+progress*2:.3));
    polygon(c,[[-4,15],[4,15],[4,-59],[-4,-59]],'#5f4e41');
    polygon(c,[[-21,-56],[-24,-80],[-13,-89],[18,-87],[27,-78],[23,-58],[12,-52]],metal);
    polygon(c,[[-16,-78],[15,-78],[19,-63],[-15,-65]],'#364b5b');
    line(c,[[-10,-72],[0,-65],[10,-72]],glow,2.5);
  }else if(weapon==='bow'){
    c.rotate(gesture?.rotation??-.15);
    c.strokeStyle='#080f1d';c.lineWidth=9;c.beginPath();c.moveTo(-7,-55);c.bezierCurveTo(38,-42,43,22,-7,39);c.stroke();
    c.strokeStyle=metal;c.lineWidth=5;c.stroke();
    c.shadowColor=glow;c.shadowBlur=6;c.strokeStyle=glow;c.lineWidth=1.3;
    c.beginPath();c.moveTo(-7,-55);c.lineTo(gesture?-4-14*gesture.pull:attacking?-18:-4,-6);c.lineTo(-7,39);c.stroke();
    if(!gesture||gesture.loaded){line(c,[[-27,-6],[42,-6]],glow,2);polygon(c,[[42,-6],[29,-12],[32,-6],[29,0]],glow,null);}
  }else if(weapon==='staff'){
    c.rotate(gesture?.rotation??.13);polygon(c,[[-3,40],[4,40],[5,-70],[-3,-70]],metal);
    polygon(c,[[-17,-68],[-15,-82],[-7,-96],[0,-87],[10,-96],[19,-82],[15,-67],[0,-57]],'#384a62',metal,2);
    c.shadowColor=glow;c.shadowBlur=8+(gesture?.charge||0)*6;polygon(c,[[0,-91],[-8,-76],[0,-63],[9,-77]],glow,'#263247',1.4);
    line(c,[[-1,-47],[2,-35],[-1,-24]],glow,1.6);
  }else if(weapon==='grimoire'){
    c.translate(8,12);c.rotate(gesture?.rotation??-.25);c.scale(1+(gesture?.openness||0)*.12,1);
    polygon(c,[[-24,-23],[-2,-28],[23,-20],[21,14],[-1,9],[-25,15]],'#6d4d67',metal,2.5);
    polygon(c,[[-21,-20],[-2,-23],[0,5],[-21,10]],'#c9b5a3',null);polygon(c,[[1,-23],[20,-17],[18,10],[2,5]],'#b9aba6',null);
    line(c,[[0,-24],[1,7]],'#302235',2);
    for(let k=0;k<3;k++)line(c,[[-17,-14+k*7],[-6,-16+k*7]],'#514260',1);
    c.shadowColor=glow;c.shadowBlur=7;line(c,[[8,-13],[15,-7],[9,0],[15,4]],glow,1.5);
    for(let i=0;i<5;i++){const x=27+i*8+(gesture?.openness||0)*i*1.5,y=7+(reducedMotion?0:Math.sin(time*3+i*.7)*7);c.strokeStyle=glow;c.lineWidth=1.4;c.beginPath();c.ellipse(x,y,6,3,i*.3,0,TAU);c.stroke();}
  }else{
    c.rotate(gesture?.rotation??(attacking?-.7+progress*1.5:.4));
    polygon(c,[[-10,7],[12,7],[15,-11],[7,-20],[-11,-16]],'#312438',metal,2);
    for(let k=0;k<3;k++){
      const x=-8+k*9;polygon(c,[[x,-12],[x-3,-30-k*3],[x+3,-48-k*2],[x+6,-24],[x+4,-11]],'#c4c0d4');
      line(c,[[x+2,-19],[x+2,-37-k*2]],glow,1.4);
    }
  }
  c.restore();
}

// A near-body signature, not a damage radius. The engine renders the actual
// projectile/impact separately, and enemy warnings stay above these ornaments.
function drawHeroSignature(c,classId,color,{strength=1,active=false,time=0,reducedMotion=false}={}){
  const sway=reducedMotion?0:Math.sin(time*3.5)*2;
  c.save();c.globalAlpha*=clamp(strength)*.64;c.shadowColor=color;c.shadowBlur=active?5:9;
  if(classId==='warrior'){
    for(const side of [-1,1])line(c,[[side*34,-18],[side*(42+sway),-65],[side*27,-126]],color,active?1.6:2.8);
  }else if(classId==='tank'){
    for(const side of [-1,1])line(c,[[side*36,-22],[side*47,-37],[side*47,-86],[side*32,-98]],color,active?2:3.5);
  }else if(classId==='ranger'){
    for(const side of [-1,1])for(let i=0;i<3;i++)line(c,[[side*(31+i*5),-48-i*13],[side*(44+i*3),-58-i*13],[side*(32+i*3),-78-i*10]],color,1.5);
  }else if(classId==='mage'){
    for(const side of [-1,1]){c.beginPath();c.moveTo(side*25,-19);c.bezierCurveTo(side*62,-53,side*(52+sway),-99,side*21,-133);c.strokeStyle=color;c.lineWidth=active?1.5:2.7;c.stroke();}
    polygon(c,[[0,-145],[-4,-138],[0,-130],[4,-138]],color,null);
  }else if(classId==='warlock'){
    for(let i=0;i<3;i++){c.beginPath();c.moveTo(-33-i*5,-35-i*9);c.bezierCurveTo(-55,-80-i*10,47,-29-i*13,41+i*4,-104-i*6);c.strokeStyle=alpha(color,.6+i*.15);c.lineWidth=1.4;c.stroke();}
  }else{
    for(const side of [-1,1])polygon(c,[[side*27,-9],[side*44,-26],[side*(40+sway),-54],[side*30,-42],[side*26,-75],[side*18,-47],[side*22,-20]],alpha(color,active?.37:.58),null);
  }
  c.restore();
}

/** Small preparation/release marks at the feet. No collision, hit or resource
 * mutation is performed here. Call before enemy telegraphs in the world pass. */
export function drawHeroCastGround(c,actor,state,{time=0,reducedMotion=false}={}){
  const action=sampleHeroAction(actor,{classId:state.classId,reducedMotion});
  if(!action||action.kind==='sword')return false;
  const color=getClassDefinition(state.classId).color;
  const strength=action.phase==='anticipation'?.18+action.aura.charge*.38:action.aura.pulse*.48;
  if(strength<=0)return false;
  const direction=actor.attackFacing||actor.facing||{x:1,y:0};
  const theta=Math.atan2(direction.y,direction.x);
  c.save();c.translate(actor.x,actor.y-(actor.z||0));c.globalAlpha=strength;c.strokeStyle=color;c.lineWidth=2;
  // Broken open strokes read as gathered magic; no filled danger circle or
  // expanding blast is implied for the Furia activation.
  c.beginPath();c.ellipse(0,1,27,10,0,.2,1.3);c.ellipse(0,1,27,10,0,3.3,4.5);c.stroke();
  if(action.kind!=='ultimate'){
    const x=Math.cos(theta)*30,y=Math.sin(theta)*14;
    line(c,[[x-Math.cos(theta-.55)*7,y-Math.sin(theta-.55)*4],[x,y],[x-Math.cos(theta+.55)*7,y-Math.sin(theta+.55)*4]],color,2.5);
  }else{
    for(const side of [-1,1])line(c,[[side*16,3],[side*21,-2],[side*18,-7]],color,2.5);
  }
  c.restore();return true;
}

export function drawCampaignHero(c,actor,pose,state,{manifest,images,time=0,alpha:opacity=1,ghost=false,preview=false,reducedMotion=false}={}){
  if(!manifest)return false;
  const gender=state.gender==='female'?'female':'male',atlas=manifest.atlases?.[gender];
  if(!atlas)return false;
  const palette=getPaletteDefinition(state.paletteId),image=images?.[gender]?.get(state.paletteId)||images?.[gender]?.get('eclipse');
  const action=preview?null:sampleHeroAction(actor,{classId:state.classId,reducedMotion});
  const index=preview?8:action?.campaignIndex??campaignFrameIndex(pose),frame=atlas.frames?.[index];
  if(!frame||!image)return false;
  const idle=atlas.frames[8],bounds=idle?.bounds;
  const reference=atlas.referenceHeight||manifest.referenceHeight||(Array.isArray(bounds)?bounds[3]:(bounds?.height))||frame.rect[3]*.85;
  const factor=165/reference;
  const clock=preview?time:Number.isFinite(state.time)?state.time:time;
  const classDefinition=getClassDefinition(state.classId),mirror=pose.mirror||1;
  const body=action?.body||{offsetX:0,offsetY:0,rotation:0,scaleX:1,scaleY:1};
  const attacking=!preview&&actor.attackTimer>0,progress=clamp((actor.attackElapsed||0)/(actor.attackDuration||1));
  const swordRig=classDefinition.weapon==='sword'&&action?atlas.swordArmRig:null;
  const arm=swordRig?sampleSwordArm(action,swordRig,{combo:actor.combo}):null;
  const layers=arm?[{campaignIndex:swordRig.sourceFrame,weight:1}]:action?.poseLayers||[{campaignIndex:index,weight:1}];
  const blit=(target,artFrame)=>{
    const [sx,sy,sw,sh]=artFrame.rect;
    target.drawImage(image,sx,sy,sw,sh,-artFrame.anchorX*factor,-artFrame.footY*factor,sw*factor,sh*factor);
  };
  const tracePolygon=(target,points,artFrame)=>{
    points.forEach(([x,y],i)=>{
      const px=(x-artFrame.anchorX)*factor,py=(y-artFrame.footY)*factor;
      if(i)target.lineTo(px,py);else target.moveTo(px,py);
    });target.closePath();
  };
  const restoreHand=(target,artFrame)=>{
    const handX=artFrame.handX??artFrame.anchorX+reference*.15,handY=artFrame.handY??artFrame.footY-reference*.47;
    target.save();target.beginPath();
    const mask=artFrame.gripMask;
    if(Array.isArray(mask)&&mask.length>=3)tracePolygon(target,mask,artFrame);
    else target.ellipse((handX-artFrame.anchorX)*factor,(handY-artFrame.footY)*factor,5*factor,6*factor,0,0,TAU);
    target.clip();blit(target,artFrame);target.restore();
  };
  const articulatedSword=(target,artFrame)=>{
    const local=point=>[(point[0]-artFrame.anchorX)*factor,(point[1]-artFrame.footY)*factor];
    // Keep the torso, head and feet as one illustration. Only the near arm is
    // cut into two rigid pieces; the source arm is removed before either moves.
    target.save();target.beginPath();
    const [x,y]=local([0,0]),w=artFrame.rect[2]*factor,h=artFrame.rect[3]*factor;
    target.moveTo(x,y);target.lineTo(x+w,y);target.lineTo(x+w,y+h);target.lineTo(x,y+h);target.closePath();
    tracePolygon(target,swordRig.removeArm,artFrame);target.clip('evenodd');blit(target,artFrame);target.restore();
    // A small sample of the existing cape supplies the cloth hidden by the
    // resting arm, avoiding either a second arm or a transparent body hole.
    target.save();target.beginPath();tracePolygon(target,swordRig.removeArm,artFrame);target.clip();
    const xs=swordRig.removeArm.map(p=>p[0]),ys=swordRig.removeArm.map(p=>p[1]);
    const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys);
    const [px,py,pw,ph]=swordRig.capePatch,[dx,dy]=local([left,top]);
    target.fillStyle=palette.cloth;target.fillRect(dx,dy,(right-left)*factor,(bottom-top)*factor);
    target.drawImage(image,artFrame.rect[0]+px,artFrame.rect[1]+py,pw,ph,dx,dy,(right-left)*factor,(bottom-top)*factor);target.restore();
    const segment=(source,destination,rotation,draw)=>{
      const [sx,sy]=local(source),[tx,ty]=local(destination);
      target.save();target.translate(tx,ty);target.rotate(rotation);target.translate(-sx,-sy);draw();target.restore();
    };
    segment(swordRig.shoulder,arm.shoulder,arm.upperRotation,()=>{
      target.beginPath();tracePolygon(target,swordRig.upperArm,artFrame);target.clip();blit(target,artFrame);
    });
    segment(swordRig.elbow,arm.elbow,arm.forearmRotation,()=>{
      target.beginPath();tracePolygon(target,swordRig.forearmHand,artFrame);target.clip();blit(target,artFrame);
    });
    const [hx,hy]=local(arm.hand);target.save();target.translate(hx,hy);
    drawClassWeapon(target,'sword',palette,{attacking,time:clock,progress,action,reducedMotion});target.restore();
    // Forearm, original fingers and grip share the same solved hand position.
    segment(swordRig.elbow,arm.elbow,arm.forearmRotation,()=>restoreHand(target,artFrame));
  };
  const assembly=(target,artFrame)=>{
    if(arm&&action.elapsed>0&&action.elapsed<action.duration){articulatedSword(target,artFrame);return;}
    const handX=artFrame.handX??artFrame.anchorX+reference*.15,handY=artFrame.handY??artFrame.footY-reference*.47;
    blit(target,artFrame);
    target.save();target.translate((handX-artFrame.anchorX)*factor,(handY-artFrame.footY)*factor);
    drawClassWeapon(target,classDefinition.weapon,palette,{attacking,guarding:actor.anim==='guard',time:clock,progress,action,reducedMotion});
    target.restore();
    if(classDefinition.weapon==='sword'){
      // Restore only the original fingers/palm in front of the grip. The
      // blade and guard stay outside this mask; no generic drawn fist is used.
      restoreHand(target,artFrame);
    }
  };
  const drawPose=target=>{
    if(layers.length===1&&target.globalAlpha>=1){assembly(target,atlas.frames[layers[0].campaignIndex]||frame);return;}
    const surfaces=heroBlendSurface(target);
    if(!surfaces){
      // Non-browser recording contexts can still inspect the same geometry.
      for(const layer of layers){target.save();target.globalAlpha*=layer.weight;assembly(target,atlas.frames[layer.campaignIndex]||frame);target.restore();}
      return;
    }
    const {layer:layerCanvas,blend,layerContext:lc,blendContext:bc,resolution}=surfaces;
    bc.setTransform(1,0,0,1,0,0);bc.globalAlpha=1;bc.globalCompositeOperation='source-over';bc.clearRect(0,0,blend.width,blend.height);
    for(const layer of layers){
      lc.setTransform(1,0,0,1,0,0);lc.globalAlpha=1;lc.clearRect(0,0,layerCanvas.width,layerCanvas.height);
      lc.setTransform(resolution,0,0,resolution,HERO_SURFACE.x*resolution,HERO_SURFACE.y*resolution);
      assembly(lc,atlas.frames[layer.campaignIndex]||frame);
      bc.globalAlpha=layer.weight;bc.globalCompositeOperation='lighter';bc.drawImage(layerCanvas,0,0);
    }
    target.drawImage(blend,-HERO_SURFACE.x,-HERO_SURFACE.y,HERO_SURFACE.width,HERO_SURFACE.height);
  };
  c.save();c.translate(actor.x,actor.y-(actor.z||0));c.globalAlpha=opacity;
  if(ghost){c.globalAlpha*=.23;c.shadowColor=palette.rune;c.shadowBlur=8;}
  if(!ghost&&!preview){
    c.save();c.scale(mirror,1);
    if(actor.furyTimer>0)drawHeroSignature(c,state.classId,classDefinition.color,{strength:.48,active:true,time:clock,reducedMotion});
    if(action&&action.kind!=='sword')drawHeroSignature(c,state.classId,classDefinition.color,{
      strength:action.kind==='ultimate'?(action.aura.charge*.55+action.aura.pulse):action.aura.charge*.3+action.aura.pulse*.5,
      time:clock,reducedMotion});
    c.restore();
  }
  if(!ghost)for(const trail of action?.afterimages||[]){
    c.save();c.globalAlpha*=trail.alpha;c.translate(body.offsetX+trail.offsetX,body.offsetY+trail.offsetY);
    c.scale(mirror,1);c.rotate(body.rotation);c.scale(body.scaleX,body.scaleY);drawPose(c);c.restore();
  }
  c.translate(body.offsetX,body.offsetY);c.scale(mirror,1);c.rotate(body.rotation);c.scale(body.scaleX,body.scaleY);
  if(!preview&&actor.hurtTimer>0)c.globalAlpha*=reducedMotion?.85:Math.floor(clock*35)%2===0?.6:1;
  drawPose(c);
  c.restore();return true;
}

export function drawCampaignBoss(c,actor,pose,{manifest,image,time=0}={}){
  const row=manifest?.rows?.[actor.bossId];
  if(!Number.isInteger(row)||!image)return false;
  const column=actor.hurtTimer>.05||actor.state==='stunned'?3:actor.state==='windup'?1:actor.state==='attack'?2:0;
  const frame=manifest.frames[row*4+column];if(!frame)return false;
  const height={forge_keeper:230,veil_weaver:230,rift_sovereign:245,architect:240}[actor.bossId]||230;
  const factor=height/(frame.referenceHeight||manifest.referenceHeights?.[actor.bossId]||manifest.referenceHeight);
  const [sx,sy,sw,sh]=frame.rect;
  c.save();c.translate(actor.x,actor.y-actor.z);c.scale(pose.mirror||1,1);
  if(actor.hurtTimer>0)c.filter='brightness(1.55)';
  if(actor.phase===2){c.shadowColor=actor.bossId==='forge_keeper'?'#eea06b':'#b895f6';c.shadowBlur=10;}
  c.drawImage(image,sx,sy,sw,sh,-frame.anchorX*factor,-frame.footY*factor,sw*factor,sh*factor);
  c.restore();return true;
}

export function drawHazards(c,hazards,time,{reducedMotion=false}={}){
  for(const h of hazards||[]){
    if(h.state==='idle'&&!h.oneShot)continue;
    const active=h.state==='active',color=h.color||'#e9a67e',progress=active?1:clamp(1-h.timer/(h.windup||1));
    c.save();c.translate(h.x,h.y-h.z);c.lineWidth=active?4:2;
    c.fillStyle=alpha(color,active?.22:.07+progress*.12);c.strokeStyle=alpha(color,active?.85:.4+progress*.5);
    c.beginPath();c.arc(0,0,h.radius,0,TAU);c.fill();c.stroke();
    c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.arc(0,0,h.radius-5,-Math.PI/2,-Math.PI/2+progress*TAU);c.stroke();
    if(!active){
      line(c,[[-7,-7],[7,7]],color,2);line(c,[[7,-7],[-7,7]],color,2);
      for(let i=0;i<6;i++){const a=i*TAU/6;line(c,[[Math.cos(a)*h.radius*.72,Math.sin(a)*h.radius*.72],[Math.cos(a)*h.radius*.88,Math.sin(a)*h.radius*.88]],alpha(color,.6),1);}
    }else{
      for(let i=0;i<9;i++){
        const a=i*2.4,r=h.radius*.65*Math.sqrt(i/9),x=Math.cos(a)*r,y=Math.sin(a)*r,flame=24+(reducedMotion?0:Math.sin(time*14+i)*12);
        polygon(c,[[x-7,y],[x-4,y-flame*.55],[x+4,y-flame],[x+8,y-flame*.45],[x+6,y]],alpha(color,.65),null);
      }
    }
    c.restore();
  }
}

export function drawCampaignProjectile(c,p,time,{reducedMotion=false}={}){
  if(!['arrow','orb'].includes(p.type))return false;
  const color=p.color||'#acafff',angle=Math.atan2(p.vy,p.vx),fire=p.element==='fire';
  c.save();c.translate(p.x,p.y-p.z);c.rotate(angle);c.shadowColor=color;c.shadowBlur=fire?15:9;
  if(p.type==='arrow'){
    line(c,[[-23,0],[18,0]],color,2.7);polygon(c,[[21,0],[10,-6],[13,0],[10,6]],'#f1f3df',null);
    line(c,[[-17,0],[-26,-5]],color,1.5);line(c,[[-17,0],[-26,5]],color,1.5);
  }else{
    const radius=p.radius||12;
    for(let i=0;i<4;i++){
      const sway=reducedMotion?0:Math.sin(time*11+i*2)*5;
      c.fillStyle=alpha(color,.15+i*.1);c.beginPath();c.moveTo(radius,0);
      c.bezierCurveTo(-radius,-radius-i*2,-radius*2.3-i*7,sway-4,-radius*3-i*5,sway);
      c.bezierCurveTo(-radius*2,sway+5,-radius,radius+i*2,radius,0);c.fill();
    }
    c.fillStyle='#eef6ff';c.beginPath();c.ellipse(0,0,radius*.7,radius*.5,0,0,TAU);c.fill();
  }
  c.restore();return true;
}

export function drawCampaignObjective(c,target,time,{selected=false,reducedMotion=false}={}){
  const {type}=target;if(!['valve','rune','key','rescue','artifact'].includes(type))return false;
  const color=target.complete?'#8eddb4':type==='key'?'#f8cf80':type==='rescue'?'#beadfa':type==='artifact'?'#dc9dff':'#a8dddf';
  c.save();c.translate(target.x,target.y-target.z);c.globalAlpha=target.active||target.complete?1:.45;
  polygon(c,[[-27,7],[-21,-5],[0,-12],[25,-3],[29,9],[3,17]],'#19313c','#07131d',3);
  c.shadowColor=color;c.shadowBlur=selected?14:5;
  const bob=reducedMotion?0:Math.sin(time*2)*3;
  c.translate(0,bob-29);
  if(type==='valve'){
    c.strokeStyle='#b39c74';c.lineWidth=7;c.beginPath();c.ellipse(0,-4,21,24,.1,0,TAU);c.stroke();
    for(let i=0;i<5;i++){const a=i*TAU/5+(target.complete?.5:0);line(c,[[0,-4],[Math.cos(a)*18,-4+Math.sin(a)*20]],color,3);}
    polygon(c,[[-6,-10],[6,-10],[7,2],[-6,3]],'#5a6771',color,1);
  }else if(type==='key'){
    c.rotate(.5);c.strokeStyle=color;c.lineWidth=4;c.beginPath();c.arc(0,-22,10,0,TAU);c.stroke();
    line(c,[[0,-12],[0,17],[12,17],[12,9]],color,4);
  }else if(type==='rune'){
    polygon(c,[[-19,9],[-20,-27],[-9,-43],[12,-40],[21,-24],[18,9]],'#284353','#0a1520',3);
    if(target.id.includes('moon')){c.strokeStyle=color;c.lineWidth=2.5;c.beginPath();c.arc(1,-18,11,.6,5);c.stroke();}
    else if(target.id.includes('tide')){for(let i=0;i<3;i++){c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.moveTo(-11,-27+i*9);c.bezierCurveTo(-3,-36+i*9,4,-18+i*9,12,-27+i*9);c.stroke();}}
    else line(c,[[0,-33],[0,-5],[-10,-19],[0,-26],[10,-19],[0,-5]],color,2);
    c.shadowBlur=0;c.fillStyle=color;c.font='bold 12px Georgia';c.textAlign='center';c.fillText(String(target.order??1),0,26);
  }else{
    polygon(c,[[0,-43],[-12,-24],[-8,-6],[0,10],[13,-10],[11,-28]],type==='artifact'?'#563c72':'#363754',color,2);
    line(c,[[0,-34],[-5,-19],[5,-9],[0,2]],'#e9e3ff',1.5);
    if(type==='rescue'){
      c.strokeStyle=alpha(color,.6);c.lineWidth=1.5;c.beginPath();c.moveTo(-20,3);c.bezierCurveTo(-35,-7,-26,-43,-7,-49);c.moveTo(20,3);c.bezierCurveTo(35,-7,26,-43,7,-49);c.stroke();
    }
  }
  c.restore();
  if(selected){c.save();c.textAlign='center';c.font='14px Georgia';const width=c.measureText(target.name).width+22;
    c.fillStyle='#07131eea';c.fillRect(target.x-width/2,target.y-target.z-111,width,25);c.fillStyle=color;c.fillText(target.name,target.x,target.y-target.z-94);c.restore();}
  return true;
}
