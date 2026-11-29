/** Read-only scenery renderer for the two-room pilot.
 * Props use ground-space XYZ; hanging.dropHeight is visual elevation above z.
 * Atlas order: coverwhole, coverrubble, hanging, fallenrubble, wardpedestal, gate.
 * Each frame supplies rect, anchorX, footY, heightReference and painted bounds.
 * Call Ground before actors; sort Prop calls with the actors by ground y-z.
 * No collision, damage, resource, timer or persistent state is changed here.
 */
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const num=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
const fract=v=>v-Math.floor(v);
const hash=n=>fract(Math.sin(n*127.1+13.7)*43758.5453);
const TAU=Math.PI*2;
const FRAME_IDS=['coverwhole','coverrubble','hanging','fallenrubble','wardpedestal','gate'];

function seedOf(prop){
  if(Number.isFinite(prop.id))return prop.id*1.93;
  return [...String(prop.key||prop.type||'prop')].reduce((total,char)=>total*1.13+char.charCodeAt(0),7);
}
function frameFor(prop,frames){
  const broken=prop.state==='broken';
  const id=prop.type==='hanging'?(broken?'fallenrubble':'hanging'):
    prop.type==='cover'?(broken?'coverrubble':'coverwhole'):
    prop.type==='ward'?(broken?'coverrubble':'wardpedestal'):'gate';
  const list=Array.isArray(frames)?frames:frames?.frames||[];
  return list.find(frame=>frame?.id===id)||list[FRAME_IDS.indexOf(id)]||null;
}
function dimensions(prop,frame){
  const nominal=Math.max(12,num(prop.height,prop.type==='hanging'?185:100));
  let target=prop.state==='broken'?
    prop.type==='hanging'?44:prop.type==='ward'?28:clamp(nominal*.29,25,42):nominal;
  if(prop.state==='broken'&&prop.type!=='ward'&&Number.isFinite(frame?.recommendedHeightRatio)){
    target=nominal*clamp(frame.recommendedHeightRatio,.08,1);
  }
  const rect=frame?.rect||[0,0,1,1];
  const reference=Math.max(1,num(frame?.heightReference,frame?.bounds?.height||rect[3]));
  const scale=target/reference;
  return {height:target,scale,
    anchor:num(frame?.anchorX,rect[2]*.5),foot:num(frame?.footY,rect[3]),
    bounds:frame?.bounds||{x:0,y:0,width:rect[2],height:rect[3]}};
}
function fallProgress(prop){
  return prop.state==='falling'?clamp(1-num(prop.timer)/Math.max(.05,num(prop.fallDuration,.8))):0;
}
function labelFor(prop){
  if(prop.state==='broken')return '';
  if(prop.state==='falling')return '';
  if(typeof prop.name==='string'&&prop.name)return prop.name;
  if(prop.type==='ward')return prop.key==='ward_west'?'Âncora do Poente':prop.key==='ward_east'?'Âncora do Silêncio':'Âncora rúnica';
  if(prop.type==='gate')return prop.state==='open'?'Passagem aberta':'Grade selada';
  if(prop.type==='hanging')return 'Corrente frágil';
  return 'Cobertura destrutível';
}
function polygon(ctx,points){
  ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
  ctx.closePath();
}
function groundEdge(ctx,radius,seed,vertical=1){
  const points=[];
  for(let i=0;i<22;i++){
    const angle=i/22*TAU,r=radius*(.97+hash(seed+i)*.06);
    points.push([Math.cos(angle)*r,Math.sin(angle)*r*vertical]);
  }
  polygon(ctx,points);
}
function outlinedLabel(ctx,text,x,y,color='#c3c5ad',alpha=1){
  if(!text)return;
  ctx.globalAlpha=alpha;ctx.textAlign='center';ctx.textBaseline='bottom';
  ctx.font='13px Georgia, serif';ctx.lineJoin='round';ctx.lineWidth=3.5;
  ctx.strokeStyle='#06121be8';ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y);
}
function drawHealth(ctx,prop,x,y,alpha){
  if(prop.type==='gate'||prop.state!=='intact'||!(prop.hp>0)||!(prop.hp<prop.maxHp))return false;
  const width=clamp(num(prop.radius,30)*1.45,42,70);
  ctx.globalAlpha=alpha;ctx.fillStyle='#07131ce8';ctx.fillRect(x-width*.5-2,y-2,width+4,7);
  ctx.fillStyle=prop.type==='ward'?'#a6c8bd':'#c3a272';
  ctx.fillRect(x-width*.5,y,width*clamp(prop.hp/prop.maxHp),3);
  return true;
}

/** Ground shadows and a real-radius, irregular dust/crack warning before impact. */
export function drawEnvironmentGround(ctx,props,time,{reducedMotion=false}={}){
  ctx.save();
  try{
    const alpha=ctx.globalAlpha;
    ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;ctx.lineJoin='round';ctx.lineCap='round';
    for(const prop of Array.isArray(props)?props:[]){
      if(!prop||!Number.isFinite(prop.x)||!Number.isFinite(prop.y))continue;
      ctx.save();
      try{
        const seed=seedOf(prop),radius=Math.max(8,num(prop.radius,30));
        ctx.translate(prop.x,prop.y-num(prop.z));
        ctx.globalAlpha=alpha*(prop.type==='hanging'&&prop.state==='intact'?.14:.27);
        ctx.fillStyle='#03121a';groundEdge(ctx,radius*(prop.state==='broken'?1.05:1.2),seed,.30);ctx.fill();
        if(prop.type==='hanging'&&prop.state==='broken'){
          ctx.globalAlpha=alpha*.22;ctx.strokeStyle='#171e20';ctx.lineWidth=2;
          for(let i=0;i<6;i++){
            const angle=i/6*TAU+hash(seed+i)*.4,reach=35+hash(seed+i+4)*30;
            ctx.beginPath();ctx.moveTo(Math.cos(angle)*13,Math.sin(angle)*8);
            ctx.lineTo(Math.cos(angle+.12)*reach*.6,Math.sin(angle+.12)*reach*.3);
            ctx.lineTo(Math.cos(angle)*reach,Math.sin(angle)*reach*.5);ctx.stroke();
          }
        }
        if(prop.type!=='hanging'||prop.state!=='falling')continue;
        const progress=fallProgress(prop),danger=Math.max(1,num(prop.damageRadius,120));
        // Coordinates are planar world units: keep the actual collision radius.
        ctx.globalAlpha=alpha*(.17+progress*.15);
        ctx.fillStyle='#b5774c';groundEdge(ctx,danger,seed+7);ctx.fill();
        ctx.globalAlpha=alpha*(.56+progress*.30);ctx.strokeStyle='#ddb580';ctx.lineWidth=1.5+progress;
        // Broken fragments of a chalk-like boundary, never a scanner/radar ring.
        for(let i=0;i<10;i++){
          const angle=i/10*TAU,offset=(hash(seed+i)-.5)*.05;
          const points=[];
          for(let j=0;j<4;j++){
            const a=angle+offset+j*.105,r=danger*(.97+hash(seed+i+j*5)*.05);
            points.push([Math.cos(a)*r,Math.sin(a)*r]);
          }
          ctx.beginPath();ctx.moveTo(...points[0]);
          for(let j=1;j<points.length;j++)ctx.lineTo(...points[j]);ctx.stroke();
        }
        ctx.strokeStyle='#4b3328';ctx.lineWidth=1.6;ctx.globalAlpha=alpha*.68;
        for(let i=0;i<6;i++){
          const angle=i/6*TAU+hash(seed+i)*.2,reach=danger*(.28+progress*.45);
          ctx.beginPath();ctx.moveTo(Math.cos(angle)*radius*.3,Math.sin(angle)*radius*.3);
          ctx.lineTo(Math.cos(angle+.10)*reach*.55,Math.sin(angle+.10)*reach*.55);
          ctx.lineTo(Math.cos(angle)*reach,Math.sin(angle)*reach);ctx.stroke();
        }
        // Tied to the engine's fall timer, so dust also freezes while paused.
        if(!reducedMotion)for(let i=0;i<8;i++){
          const life=fract(progress*1.25+hash(seed+i+50)),a=hash(seed+i+70)*TAU;
          const r=(.15+life*.58)*danger,x=Math.cos(a)*r,y=Math.sin(a)*r-life*15;
          ctx.globalAlpha=alpha*Math.sin(life*Math.PI)*.43;ctx.fillStyle=i%2?'#d3ba8f':'#af956f';
          polygon(ctx,[[x-2,y],[x,y-3],[x+3,y],[x+1,y+2]]);ctx.fill();
        }
        outlinedLabel(ctx,'Afaste-se',0,danger+25,'#f1d9ab',alpha*.95);
      }finally{ctx.restore();}
    }
  }finally{ctx.restore();}
}

function sprite(ctx,image,frame,size,prop){
  if(!image||image.complete===false||!frame?.rect||frame.rect.length!==4||frame.rect.some(v=>!Number.isFinite(v)))return false;
  const [sx,sy,sw,sh]=frame.rect,s=size.scale,dx=-size.anchor*s,dy=-size.foot*s;
  if(sw<=0||sh<=0)return false;
  ctx.save();
  try{
    if(prop.type==='gate'&&prop.state==='open'){
      // Keep the real painted jambs/lintel, clear the central bars from the route.
      const b=size.bounds,x=dx+b.x*s,y=dy+b.y*s,w=b.width*s,h=b.height*s;
      const opening=frame.openingEnvelope;
      const left=opening?clamp((opening.x-b.x)*s,0,w):w*.19;
      const right=opening?clamp((opening.x+opening.width-b.x)*s,0,w):w*.81;
      const top=opening?clamp((opening.y-b.y)*s,0,h):h*.25;
      ctx.beginPath();ctx.rect(x-1,y-1,left+1,h+2);
      ctx.rect(x+right,y-1,w-right+1,h+2);ctx.rect(x-1,y-1,w+2,top+1);ctx.clip();
    }
    ctx.drawImage(image,sx,sy,sw,sh,dx,dy,sw*s,sh*s);
    return true;
  }catch{return false;}finally{ctx.restore();}
}

// A low breakable tension chain explains the accessible z=0..185 collision
// envelope: ground-level attacks release the hanging load through this weak link.
function fragileChain(ctx,lift,falling,alpha){
  const anchorX=10,anchorY=lift;
  ctx.globalAlpha=alpha;ctx.lineWidth=2;ctx.strokeStyle='#12212a';ctx.fillStyle='#5b6661';
  polygon(ctx,[[anchorX-13,anchorY-7],[anchorX-10,anchorY-25],[anchorX+6,anchorY-28],
    [anchorX+14,anchorY-18],[anchorX+12,anchorY-5]]);ctx.fill();ctx.stroke();
  ctx.strokeStyle='#ad9a70';ctx.lineWidth=1.4;
  ctx.beginPath();ctx.moveTo(anchorX-8,anchorY-19);ctx.lineTo(anchorX+6,anchorY-21);ctx.stroke();
  const start=falling?Math.max(10,lift-58):5,end=Math.max(start,lift-42);
  const links=clamp(Math.floor((end-start)/9),falling?1:2,19);
  for(let i=0;i<links;i++){
    const k=links>1?i/(links-1):1,y=start+(end-start)*k,x=anchorX+Math.sin(k*Math.PI)*3;
    ctx.strokeStyle=i%2?'#a8a185':'#627572';ctx.lineWidth=i%2?1.7:2.3;
    ctx.beginPath();ctx.moveTo(x-2.5,y-4);
    ctx.quadraticCurveTo(x+3.5,y-6,x+3.5,y);ctx.quadraticCurveTo(x+3.5,y+5,x-2.5,y+4);
    ctx.quadraticCurveTo(x-5,y,x-2.5,y-4);ctx.stroke();
  }
  // Enlarged notched link sits around z35, directly in the path of ordinary waves.
  ctx.lineWidth=2;ctx.strokeStyle=falling?'#776d58':'#dbbe86';
  ctx.beginPath();ctx.moveTo(anchorX-5,anchorY-33);ctx.lineTo(anchorX-5,anchorY-42);
  ctx.quadraticCurveTo(anchorX,anchorY-48,anchorX+6,anchorY-42);
  if(!falling){ctx.lineTo(anchorX+5,anchorY-32);ctx.quadraticCurveTo(anchorX,anchorY-26,anchorX-5,anchorY-33);}
  ctx.stroke();
  if(!falling){
    ctx.strokeStyle='#18242a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(anchorX+2,anchorY-39);ctx.lineTo(anchorX+7,anchorY-36);ctx.stroke();
  }
}

// Small, original ink-and-stone fallback is only used before the atlas is ready.
// It never supplies collision: loaded production frames replace it completely.
function fallback(ctx,prop,height){
  const radius=Math.max(14,num(prop.radius,30)),broken=prop.state==='broken';
  ctx.lineJoin='round';ctx.lineWidth=2;ctx.strokeStyle='#101b24';
  if(broken){
    const seed=seedOf(prop);
    for(let i=0;i<7;i++){
      const x=(hash(seed+i)-.5)*radius*2.5,y=(hash(seed+i+10)-.5)*14;
      const size=8+hash(seed+i+20)*13;
      ctx.fillStyle=['#617071','#425557','#7b8073'][i%3];
      polygon(ctx,[[x-size,y],[x-size*.5,y-size*.65],[x+size*.35,y-size*.8],[x+size,y-size*.2],[x+size*.6,y+5]]);ctx.fill();ctx.stroke();
    }
    return;
  }
  if(prop.type==='hanging'){
    const width=radius*1.25,top=-height,body=-height*.34;
    ctx.strokeStyle='#7f806e';ctx.lineWidth=2.5;
    for(const side of [-1,1]){
      ctx.beginPath();ctx.moveTo(0,top);ctx.lineTo(side*width*.6,body-5);ctx.stroke();
      for(let i=1;i<7;i++){
        const k=i/7,x=side*width*.6*k,y=top+(body-top)*k;
        ctx.beginPath();ctx.moveTo(x-2,y-4);ctx.lineTo(x+2,y);ctx.lineTo(x-1,y+4);ctx.stroke();
      }
    }
    ctx.strokeStyle='#101c25';ctx.fillStyle='#746651';
    polygon(ctx,[[-width,body],[-width*.82,-12],[-width*.4,0],[width*.4,0],[width*.82,-12],[width,body]]);ctx.fill();ctx.stroke();
    ctx.fillStyle='#b39462';polygon(ctx,[[-width,body],[-width*.7,body-8],[width*.7,body-8],[width,body],[width*.5,body+8],[-width*.5,body+8]]);ctx.fill();ctx.stroke();
    for(const x of [-width*.55,0,width*.55]){
      ctx.strokeStyle='#b0a17c';ctx.beginPath();ctx.moveTo(x,body+7);ctx.lineTo(x*.6,-6);ctx.stroke();
    }
    ctx.fillStyle='#e3b56d';ctx.beginPath();ctx.moveTo(-12,body-5);ctx.bezierCurveTo(-17,body-21,0,body-21,0,body-36);ctx.bezierCurveTo(6,body-24,16,body-15,12,body-5);ctx.fill();return;
  }
  if(prop.type==='gate'){
    const width=radius*2;
    ctx.strokeStyle='#161e26';ctx.fillStyle='#515e5d';
    for(const side of [-1,1]){
      const x=side*width*.7;
      polygon(ctx,[[x-11,0],[x-13,-height*.84],[x-6,-height],[x+11,-height*.96],[x+11,0]]);ctx.fill();ctx.stroke();
      for(let i=1;i<5;i++){ctx.beginPath();ctx.moveTo(x-11,-i*height*.19);ctx.lineTo(x+11,-i*height*.19-3);ctx.stroke();}
    }
    ctx.fillStyle='#877f63';polygon(ctx,[[-width*.9,-height*.81],[-width*.64,-height],[width*.65,-height],[width*.9,-height*.81]]);ctx.fill();ctx.stroke();
    if(prop.state!=='open'){
      ctx.strokeStyle='#a39b7a';ctx.lineWidth=4;
      for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*width*.22,-height*.80);ctx.lineTo(i*width*.22,-5);ctx.stroke();}
      ctx.strokeStyle='#5d655d';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-width*.64,-height*.38);ctx.lineTo(width*.64,-height*.38);ctx.stroke();
    }
    return;
  }
  const width=radius*.96,ward=prop.type==='ward';
  ctx.fillStyle='#475b5b';
  polygon(ctx,[[-width,0],[-width*.87,-height*.84],[-width*.55,-height],[width*.62,-height*.95],[width*.91,-height*.77],[width,0]]);ctx.fill();ctx.stroke();
  ctx.fillStyle='#697b74';polygon(ctx,[[-width*.87,-height*.84],[-width*.55,-height],[width*.62,-height*.95],[width*.91,-height*.77],[0,-height*.71]]);ctx.fill();ctx.stroke();
  ctx.fillStyle='#324a4e';polygon(ctx,[[0,-height*.71],[width*.91,-height*.77],[width,0],[0,-4]]);ctx.fill();
  ctx.strokeStyle='#22383c';ctx.lineWidth=2;
  for(let i=1;i<4;i++){
    const y=-height*.18*i;ctx.beginPath();ctx.moveTo(-width*.9,y);ctx.lineTo(0,y-4);ctx.lineTo(width*.9,y-9);ctx.stroke();
  }
  ctx.strokeStyle=ward?'#99c9bc':'#b4a47d';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(-4,-height*.66);ctx.lineTo(-4,-height*.27);
  ctx.moveTo(-14,-height*.53);ctx.lineTo(-4,-height*.44);ctx.lineTo(7,-height*.55);ctx.stroke();
  ctx.fillStyle='#536f59';polygon(ctx,[[-width*.95,-height*.12],[-width*.58,-height*.19],[-width*.27,-height*.08],[-width*.45,2],[-width,1]]);ctx.fill();
}

/** Draw an atlas prop at its foot anchor; intact/falling/broken/open are visual only. */
export function drawEnvironmentProp(ctx,prop,time,{image=null,frames=[],reducedMotion=false}={}){
  ctx.save();
  try{
    if(!prop||!Number.isFinite(prop.x)||!Number.isFinite(prop.y)||!['cover','hanging','ward','gate'].includes(prop.type))return;
    const alpha=ctx.globalAlpha,seed=seedOf(prop),progress=fallProgress(prop),frame=frameFor(prop,frames),size=dimensions(prop,frame);
    const hanging=prop.type==='hanging'&&prop.state!=='broken';
    const lift=hanging?Math.max(0,num(prop.dropHeight,185))*(1-progress*progress):0;
    const sway=hanging&&prop.state==='falling'&&!reducedMotion?Math.sin(progress*19+seed)*2.2*(1-progress):0;
    ctx.translate(prop.x+sway,prop.y-num(prop.z)-lift);ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;
    ctx.globalAlpha=alpha;ctx.lineJoin='round';ctx.lineCap='round';
    if(hanging)fragileChain(ctx,lift,prop.state==='falling',alpha);
    if(prop.state==='intact'&&prop.type!=='gate'){
      ctx.shadowColor=prop.type==='ward'?'#a3cabe55':'#bca57735';ctx.shadowBlur=reducedMotion?2:4;
    }
    if(!sprite(ctx,image,frame,size,prop))fallback(ctx,prop,size.height);
    ctx.shadowBlur=0;

    // Fine cracks reinforce damage without replacing or tinting the source art.
    if(prop.state==='intact'&&prop.hp>0&&prop.hp<prop.maxHp&&prop.type!=='hanging'){
      const depth=1-prop.hp/prop.maxHp;
      ctx.globalAlpha=alpha*(.45+depth*.4);ctx.strokeStyle='#111e25';ctx.lineWidth=1.8;
      ctx.beginPath();ctx.moveTo(-7,-size.height*.74);ctx.lineTo(2,-size.height*.57);
      ctx.lineTo(-5,-size.height*.44);ctx.lineTo(8,-size.height*(.38-depth*.18));ctx.stroke();
    }
    if(prop.type==='ward'&&prop.state==='intact'){
      const pulse=reducedMotion?1:.82+Math.sin(num(time)*1.7+seed)*.12;
      ctx.globalAlpha=alpha*pulse*.73;ctx.strokeStyle='#b9dfcf';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.moveTo(-7,-size.height*.64);ctx.lineTo(0,-size.height*.73);ctx.lineTo(7,-size.height*.64);ctx.stroke();
    }
    if(hanging&&prop.state==='falling'&&!reducedMotion){
      for(let i=0;i<5;i++){
        const life=fract(progress*1.4+hash(seed+i)),x=(hash(seed+i+5)-.5)*35,y=9+life*42;
        ctx.globalAlpha=alpha*Math.sin(life*Math.PI)*.47;ctx.fillStyle='#b7a17b';
        polygon(ctx,[[x-1,y],[x+2,y-2],[x+3,y+2],[x,y+3]]);ctx.fill();
      }
    }
    const top=hanging?lift-37:frame?(size.bounds.y-size.foot)*size.scale:-size.height;
    const damaged=drawHealth(ctx,prop,0,top-11,alpha);
    outlinedLabel(ctx,labelFor(prop),0,top-(damaged?20:7),prop.state==='open'?'#bdd9bf':'#c2c5b0',alpha*(prop.type==='cover'?.68:.84));
  }finally{ctx.restore();}
}
