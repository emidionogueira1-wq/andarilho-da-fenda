/** Organic magic drawn directly in the existing logical Canvas coordinates.
 * No simulation, mutation, allocations of canvases, random-per-frame or assets.
 * time is seconds. Each export owns a balanced save()/restore() scope.
 * Reduced motion freezes decorative deformation and removes drifting embers;
 * projectile travel and the existing attack/lifetime envelopes remain legible.
 */
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const number=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
const fract=v=>v-Math.floor(v);
const ease=(a,b,v)=>{const k=clamp((v-a)/(b-a));return k*k*(3-2*k);};
const drift=(t,seed)=>Math.sin(t*.91+seed)*.59+Math.sin(t*1.73+seed*2.31)*.28+Math.sin(t*2.27+seed*.63)*.13;
const seedValue=seed=>fract(Math.sin(seed*127.1+19.7)*43758.5453);
const point=(x,y)=>({x,y});

function gradient(ctx,x0,y0,x1,y1,stops){
  const paint=ctx.createLinearGradient(x0,y0,x1,y1);
  for(const [offset,color] of stops)paint.addColorStop(offset,color);
  return paint;
}

// Quadratic interpolation keeps the contour supple without turning it into an arc.
function contour(ctx,points,move=true){
  if(!points.length)return;
  if(move)ctx.moveTo(points[0].x,points[0].y);else ctx.lineTo(points[0].x,points[0].y);
  for(let i=1;i<points.length-1;i++){
    const p=points[i],next=points[i+1];
    ctx.quadraticCurveTo(p.x,p.y,(p.x+next.x)*.5,(p.y+next.y)*.5);
  }
  const last=points.at(-1);ctx.lineTo(last.x,last.y);
}
function ribbon(ctx,front,back){
  ctx.beginPath();contour(ctx,front);contour(ctx,[...back].reverse(),false);ctx.closePath();
}
function ember(ctx,x,y,length,width,lean,color,alpha){
  if(alpha<.008)return;
  ctx.globalAlpha=alpha;ctx.fillStyle=color;
  ctx.beginPath();ctx.moveTo(x,y);
  ctx.quadraticCurveTo(x+width+lean*.35,y-length*.35,x+lean,y-length);
  ctx.quadraticCurveTo(x-width+lean*.25,y-length*.35,x,y);ctx.fill();
}

const SCAR_Y=[-125,-108,-88,-68,-39,-10,18,43,66,89,109,125];
const SCAR_C=[3,-4,6,-9,4,-7,10,3,-7,5,-2,0];
const SCAR_L=[0,6,19,17,33,28,42,25,27,13,8,0];
const SCAR_R=[0,5,13,29,21,37,26,34,15,17,5,0];

/** A vertical tear; x/y/scale are visual placement only, in logical world units. */
export function drawFissure(ctx,time,{active=false,reducedMotion=false,x=1300,y=225,scale=1}={}){
  ctx.save();
  try{
    const t=reducedMotion?0:number(time),alpha=ctx.globalAlpha;
    ctx.translate(number(x,1300),number(y,225));
    const size=number(scale,1)>0?number(scale,1):1;ctx.scale(size,size);
    ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;ctx.lineJoin='round';ctx.lineCap='round';
    const left=[],right=[],width=active?1:.11;
    for(let i=0;i<SCAR_Y.length;i++){
      const envelope=Math.sin(i/(SCAR_Y.length-1)*Math.PI);
      const center=SCAR_C[i]+(active?drift(t*1.15,i*.73)*3.2:0)*envelope;
      const curl=active?drift(t*1.7,i*1.37)*3.5*envelope:0;
      left.push(point(center-SCAR_L[i]*width-curl,SCAR_Y[i]));
      right.push(point(center+SCAR_R[i]*width+curl*.7,SCAR_Y[i]+(active?drift(t*.8,i+4)*2:0)*envelope));
    }

    // Short, asymmetrical fractures connect the tear to the painted masonry.
    ctx.strokeStyle=active?'#07151ee0':'#07141ee8';ctx.lineWidth=active?2.2:1.6;
    for(const [index,side,bend] of [[2,-1,-11],[4,1,8],[7,-1,12],[9,1,-9]]){
      const edge=(side<0?left:right)[index],reach=active?20:10;
      ctx.beginPath();ctx.moveTo(edge.x,edge.y);ctx.lineTo(edge.x+side*reach*.55,edge.y+bend*.45);
      ctx.lineTo(edge.x+side*reach,edge.y+bend);ctx.stroke();
    }

    if(!active){
      ribbon(ctx,left,right);ctx.fillStyle='#07121a';ctx.fill();
      ctx.globalAlpha=alpha*.55;ctx.lineWidth=.85;ctx.strokeStyle='#42666b';
      ctx.beginPath();contour(ctx,left.slice(2,6));ctx.stroke();
      ctx.globalAlpha=alpha*.28;ctx.beginPath();contour(ctx,right.slice(6,10));ctx.stroke();
      return;
    }

    // Diffuse, torn light follows the scar silhouette; there is no enclosing ring.
    const hazeLeft=left.map(p=>point(p.x*1.18-3,p.y));
    const hazeRight=right.map(p=>point(p.x*1.18+3,p.y));
    ctx.globalAlpha=alpha*.56;ctx.shadowColor='#53cdbb';ctx.shadowBlur=reducedMotion?9:17;
    ribbon(ctx,hazeLeft,hazeRight);
    ctx.fillStyle=gradient(ctx,0,-125,0,125,[[0,'#328c8800'],[.18,'#54cfbd50'],[.55,'#2e9d99aa'],[.88,'#65d6c069'],[1,'#328c8800']]);ctx.fill();
    ctx.shadowBlur=0;ctx.globalAlpha=alpha;

    // An opaque abyss makes the lively edges feel like a cut through the world.
    ribbon(ctx,left,right);
    ctx.fillStyle=gradient(ctx,-44,0,44,0,[[0,'#173c42'],[.19,'#07141e'],[.48,'#020914'],[.79,'#071723'],[1,'#21484b']]);ctx.fill();

    // Twelve bounded tongues lift and fold off the edge, with no frame-to-frame noise.
    const tongues=reducedMotion?3:6;
    for(const side of [-1,1])for(let i=0;i<tongues;i++){
      const index=2+i*(reducedMotion?2:1),edge=(side<0?left:right)[index];
      const seed=i*2.3+(side<0?1.1:6.7),sway=drift(t*1.9,seed);
      const reach=12+seedValue(seed)*16+sway*3;
      const rise=18+seedValue(seed+2)*19;
      const tipX=clamp(edge.x+side*reach,-74,74),tipY=edge.y-rise;
      ctx.globalAlpha=alpha*(.58+seedValue(seed+8)*.26);
      ctx.fillStyle=gradient(ctx,edge.x,edge.y+6,tipX,tipY,[[0,'#b1f7dcce'],[.3,'#66dcc5c9'],[.7,'#348c9d68'],[1,'#316c8800']]);
      ctx.beginPath();ctx.moveTo(edge.x-side*2,edge.y+10);
      ctx.bezierCurveTo(edge.x+side*15,edge.y-2,tipX-side*9,tipY+13,tipX,tipY);
      ctx.bezierCurveTo(tipX-side*19,tipY+10,edge.x+side*3,edge.y-6,edge.x-side*2,edge.y+10);ctx.fill();
    }

    // Interrupted, varied edge highlights avoid a rigid luminous outline.
    ctx.globalAlpha=alpha;ctx.shadowColor='#82e6cd';ctx.shadowBlur=reducedMotion?3:6;
    for(const [edge,first,last,weight] of [[left,1,5,2.4],[left,6,10,1.8],[right,2,7,2],[right,8,11,1.3]]){
      ctx.strokeStyle=gradient(ctx,0,edge[first].y,0,edge[last-1].y,[[0,'#88d3c300'],[.25,'#b3f2d8bb'],[.67,'#81d8c9cc'],[1,'#59adad00']]);
      ctx.lineWidth=weight;ctx.beginPath();contour(ctx,edge.slice(first,last));ctx.stroke();
    }
    ctx.shadowBlur=0;

    // Dim interior folds add depth rather than a white disk or a geometric swirl.
    ctx.strokeStyle='#56779b';ctx.lineWidth=1.1;ctx.globalAlpha=alpha*.21;
    for(let i=0;i<3;i++){
      const x=-10+i*11,y=-75+i*28,shift=drift(t*.65,i+7)*5;
      ctx.beginPath();ctx.moveTo(x,y);
      ctx.bezierCurveTo(x-11+shift,y+29,x+15-shift,y+43,x+2,y+71);ctx.stroke();
    }
    if(!reducedMotion)for(let i=0;i<8;i++){
      const phase=fract(t*(.14+seedValue(i+4)*.09)+seedValue(i+17)),side=i%2?-1:1;
      const x=side*(22+seedValue(i+26)*26+phase*13)+drift(t*.6,i)*4;
      const y=110-phase*224,fade=Math.sin(phase*Math.PI)**1.5;
      ember(ctx,x,y,3+seedValue(i+32)*6,1+seedValue(i+51),side*2,'#9ce9cc',alpha*fade*.52);
    }
  }finally{ctx.restore();}
}

function waveFront(radius,phase){
  const front=[];
  for(let i=0;i<11;i++){
    const v=-1+i*.2,envelope=1-Math.abs(v);
    const x=radius*(.64-.87*Math.abs(v)**1.55+drift(phase+i*.17,i+2)*.038*envelope);
    front.push(point(x,v*radius));
  }
  return front;
}

function burningTongue(ctx,rootX,rootY,tipX,tipY,width,phase,alpha,special){
  const curl=drift(phase,rootY*.11)*width*.8;
  ctx.globalAlpha=alpha;
  ctx.fillStyle=gradient(ctx,tipX,tipY,rootX,rootY,[[0,'#248ea500'],[.36,'#239fa34a'],[.73,special?'#6ae7cba5':'#59dbc5a5'],[1,'#c4f8dddb']]);
  ctx.beginPath();ctx.moveTo(rootX,rootY-width);
  ctx.bezierCurveTo(rootX-width*2,rootY-width*.7,tipX+width*1.6,tipY-curl,tipX,tipY);
  ctx.bezierCurveTo(tipX+width*2.1,tipY+curl,rootX-width*1.7,rootY+width*.8,rootX,rootY+width);
  ctx.quadraticCurveTo(rootX+width*.4,rootY,rootX,rootY-width);ctx.fill();
}

/** A broad wave with a hot leading cusp and soft, fragmenting fire behind it. */
export function drawMagicWave(ctx,projectile,time,{reducedMotion=false}={}){
  ctx.save();
  try{
    const p=projectile;
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||number(p.ttl)<=0)return;
    const special=!!p.special,r=clamp(number(p.radius,25),4,200)*(special?1.1:1.28);
    const lifetime=special?1.35:.88,age=clamp(1-number(p.ttl)/lifetime);
    const seed=number(p.id,number(p.combo,1))*1.717;
    const phase=(reducedMotion?0:number(time)*4.2)+seed;
    const alpha=ctx.globalAlpha*ease(0,.17,number(p.ttl))*(.94-age*.13);
    const front=waveFront(r,phase),back=front.map((a,i)=>point(a.x-r*(.22+.2*Math.sin(i/10*Math.PI)),a.y));
    ctx.translate(p.x,p.y-number(p.z));ctx.rotate(Math.atan2(number(p.vy),number(p.vx)));ctx.scale(1,.75);
    ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;ctx.lineJoin='round';ctx.lineCap='round';

    // The cool underpaint and uneven tongues carry the silhouette at small sizes.
    const tongues=reducedMotion?3:special?7:5;
    for(let i=0;i<tongues;i++){
      const v=-(.78)+i/(tongues-1)*1.56;
      const rootX=r*(.58-.78*Math.abs(v)**1.55),rootY=v*r;
      const spread=drift(phase*.9,i+seed),length=r*(.72+seedValue(seed+i)*.37+age*.2);
      burningTongue(ctx,rootX,rootY,rootX-length,rootY+spread*r*.19,r*(special?.125:.14),phase+i,alpha*(.59+seedValue(seed+i+6)*.22),special);
    }
    ctx.globalAlpha=alpha;ctx.shadowColor='#54dcca';ctx.shadowBlur=reducedMotion?3:special?12:7;
    ribbon(ctx,front,back);
    ctx.fillStyle=gradient(ctx,-r*.4,0,r*.66,0,[[0,'#298c9e00'],[.34,'#44c7b6b5'],[.76,'#9df3deda'],[1,'#f1ffe8']]);ctx.fill();
    ctx.shadowBlur=0;

    // A tapered luminous crest; the two ends disappear instead of forming a hard arc.
    ctx.strokeStyle=gradient(ctx,0,-r,0,r,[[0,'#71d5d000'],[.19,'#7fdfd17a'],[.4,'#e6ffe6ed'],[.5,'#f5fff0'],[.65,'#d5fae4e5'],[.84,'#69d2cd75'],[1,'#68c6cf00']]);
    ctx.lineWidth=special?4:2.7;ctx.beginPath();contour(ctx,front);ctx.stroke();
    ctx.fillStyle='#e5ffe9';ctx.globalAlpha=alpha*.86;
    ctx.beginPath();ctx.moveTo(r*.45,-r*.15);ctx.quadraticCurveTo(r*.52,-r*.025,r*.68,0);
    ctx.quadraticCurveTo(r*.50,r*.025,r*.43,r*.17);ctx.quadraticCurveTo(r*.48,0,r*.45,-r*.15);ctx.fill();

    if(!reducedMotion)for(let i=0;i<(special?7:4);i++){
      const progress=fract(number(time)*(.8+seedValue(i+seed)*.4)+seedValue(i+seed+8));
      const side=i%2?-1:1,y=side*r*(.30+seedValue(i+seed+4)*.6)+drift(phase*.6,i)*r*.1;
      const x=-r*(.20+progress*1.0),fade=Math.sin(progress*Math.PI)*(1-age*.45);
      ember(ctx,x,y,r*(.05+seedValue(i+seed+12)*.09),Math.max(.7,r*.018),-r*.06,'#89e3c8',alpha*fade*.44);
    }
  }finally{ctx.restore();}
}

/** Sword flourish: same .17–.83 attack window, center, direction and 78px radius. */
export function drawMagicSlash(ctx,player,time,{reducedMotion=false}={}){
  ctx.save();
  try{
    const p=player;
    if(!p||p.attackKind!=='sword'||number(p.attackTimer)<=0)return;
    const phase=number(p.attackElapsed)/Math.max(.01,number(p.attackDuration,.01));
    if(phase<.17||phase>.83)return;
    const life=(phase-.17)/.66,r=78,seed=number(p.combo,1)*2.13;
    const flutter=(reducedMotion?0:number(time)*3.8)+seed;
    const alpha=ctx.globalAlpha*Math.sin(life*Math.PI)**.7*.91;
    const direction=p.attackFacing||p.facing||{x:1,y:0};
    ctx.translate(number(p.x),number(p.y)-number(p.z)-58);ctx.rotate(Math.atan2(number(direction.y),number(direction.x,1)));ctx.scale(1,.65);
    ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;ctx.lineJoin='round';ctx.lineCap='round';
    const front=[];
    for(let i=0;i<11;i++){
      const y=(-.91+i*.182)*r,x=Math.sqrt(r*r-y*y);
      front.push(point(x+drift(flutter,i)*1.1,y));
    }
    const back=front.map((p,i)=>point(p.x-(8+Math.sin(i/10*Math.PI)*8),p.y));
    for(let i=0;i<(reducedMotion?2:4);i++){
      const index=1+i*(reducedMotion?7:2),root=front[index];
      burningTongue(ctx,root.x-3,root.y,root.x-(23+life*18),root.y+drift(flutter,i+seed)*15,5.7,flutter+i,alpha*.61,false);
    }
    ctx.globalAlpha=alpha;ctx.shadowColor='#65e6cf';ctx.shadowBlur=reducedMotion?3:9;
    ribbon(ctx,front,back);
    ctx.fillStyle=gradient(ctx,27,0,80,0,[[0,'#45aca000'],[.35,'#42bfafa8'],[.72,'#8eedcfde'],[1,'#e4ffe7']]);ctx.fill();ctx.shadowBlur=0;
    ctx.strokeStyle=gradient(ctx,0,-r*.93,0,r*.93,[[0,'#89e4cf00'],[.22,'#b5f6dc93'],[.46,'#f2ffec'],[.7,'#d9fbe6cf'],[1,'#6cd1c800']]);
    ctx.lineWidth=2.6;ctx.beginPath();contour(ctx,front);ctx.stroke();
    if(!reducedMotion)for(let i=0;i<3;i++){
      const direction=i%2?-1:1,fade=Math.sin(life*Math.PI)*(1-life);
      ember(ctx,48-life*28-i*5,direction*(48+i*6+life*8),5+life*6,1.2,-4,'#adedd4',alpha*fade*.47);
    }
  }finally{ctx.restore();}
}

/** Runic bolt: compact ice-blue core, violet forks and a dissipating crooked tail. */
export function drawRunicLightning(ctx,projectile,time,{reducedMotion=false}={}){
  ctx.save();
  try{
    const p=projectile;
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||number(p.ttl)<=0)return;
    const radius=clamp(number(p.radius,12),5,30),seed=number(p.id,1)*1.61;
    const t=(reducedMotion?0:number(time)*3.4)+seed;
    const alpha=ctx.globalAlpha*ease(0,.12,number(p.ttl));
    ctx.translate(p.x,p.y-number(p.z));ctx.rotate(Math.atan2(number(p.vy),number(p.vx)));
    ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;ctx.lineCap='round';ctx.lineJoin='round';
    // Each fork has a stable identity; its bending is continuous, never frame noise.
    for(let i=0;i<3;i++){
      const side=i===1?-1:1,reach=radius*(2.5+i*.7),curl=drift(t,i+seed)*radius*.38;
      const points=[point(radius*.45,0),point(-radius*.4,side*radius*.25),
        point(-reach*.45,-side*radius*.32+curl),point(-reach*.72,side*radius*.48+curl),point(-reach,side*radius*.38+curl)];
      ctx.globalAlpha=alpha*(i===0?.7:.43);
      ctx.strokeStyle=gradient(ctx,-reach,0,radius*.6,0,[[0,'#7666bd00'],[.35,'#8c79db88'],[.75,'#91d0f1c5'],[1,'#dbf5ff']]);
      ctx.lineWidth=i===0?3.3:1.7;ctx.beginPath();contour(ctx,points);ctx.stroke();
    }
    ctx.globalAlpha=alpha;ctx.shadowColor='#8bbde7';ctx.shadowBlur=reducedMotion?4:9;
    ctx.fillStyle=gradient(ctx,-radius,0,radius,0,[[0,'#788ac855'],[.4,'#a6daefb7'],[.82,'#e0f8f7'],[1,'#fcfff1']]);
    ctx.beginPath();ctx.moveTo(radius*1.05,0);
    ctx.bezierCurveTo(radius*.24,-radius*.26,-radius*.08,-radius*.79,-radius*.42,-radius*.42);
    ctx.lineTo(-radius*.10,-radius*.10);ctx.lineTo(-radius*.92,radius*.12);
    ctx.quadraticCurveTo(-radius*.1,radius*.62,radius*.2,radius*.29);ctx.closePath();ctx.fill();ctx.shadowBlur=0;
    ctx.strokeStyle='#f2ffef';ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(radius*.73,0);
    ctx.quadraticCurveTo(0,-radius*.28,-radius*.24,-radius*.13);ctx.stroke();
    if(!reducedMotion)for(let i=0;i<3;i++){
      const age=fract(number(time)*1.2+seedValue(seed+i)),side=i%2?-1:1;
      ember(ctx,-radius*(.8+age*3),side*radius*(.2+age*.5),radius*.35,1,-radius*.2,
        i%2?'#baa5e6':'#bde4f3',alpha*Math.sin(age*Math.PI)*.45);
    }
  }finally{ctx.restore();}
}

/** Chain effect from engine {x,y,z,to:{x,y,z},ttl,maxTtl}; endpoints are torso XYZ. */
export function drawRunicChain(ctx,effect,time,{reducedMotion=false}={}){
  ctx.save();
  try{
    const e=effect;
    if(!e||!e.to||!Number.isFinite(e.x)||!Number.isFinite(e.y)||!Number.isFinite(e.to.x)||!Number.isFinite(e.to.y)||number(e.ttl)<=0)return;
    const x=e.x,y=e.y-number(e.z),dx=e.to.x-x,dy=e.to.y-number(e.to.z)-y;
    const length=Math.hypot(dx,dy);if(length<1)return;
    const seed=x*.017+y*.011+e.to.x*.013;
    const t=(reducedMotion?0:number(time)*2.1)+seed,maxLife=Math.max(.01,number(e.maxTtl,.18));
    const remaining=clamp(number(e.ttl)/maxLife),fade=remaining**.45;
    const alpha=ctx.globalAlpha*fade;
    ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
    ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;ctx.lineCap='round';ctx.lineJoin='round';
    const segments=clamp(Math.ceil(length/21),4,11),bend=Math.min(13,length*.105),points=[];
    for(let i=0;i<=segments;i++){
      const k=i/segments;
      points.push(point(k*length,i===0||i===segments?0:Math.sin(k*Math.PI)*drift(t+i*.41,seed+i*1.7)*bend));
    }
    ctx.globalAlpha=alpha*.34;ctx.strokeStyle='#7188d0';ctx.lineWidth=6.5;
    ctx.shadowColor='#a1bde9';ctx.shadowBlur=reducedMotion?3:7;
    ctx.beginPath();contour(ctx,points);ctx.stroke();ctx.shadowBlur=0;
    ctx.globalAlpha=alpha*.94;ctx.strokeStyle=gradient(ctx,0,0,length,0,[[0,'#b7c8f3'],[.35,'#d1f1f4'],[.78,'#a0c8ed'],[1,'#e9fff1']]);
    ctx.lineWidth=1.9;ctx.beginPath();contour(ctx,points);ctx.stroke();
    // Small transverse branches distinguish a charged arc from a straight laser.
    for(let i=1;i<=2;i++){
      const index=Math.floor(segments*i/3),p=points[index],side=i%2?-1:1;
      ctx.globalAlpha=alpha*.63;ctx.strokeStyle='#b4a1dc';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(p.x,p.y);
      ctx.quadraticCurveTo(p.x+8,p.y+side*9,p.x+17,p.y+side*5);
      ctx.lineTo(p.x+24,p.y+side*13);ctx.stroke();
    }
  }finally{ctx.restore();}
}
