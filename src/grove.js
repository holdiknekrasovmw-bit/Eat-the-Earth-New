// Sycamore Lane's garden palette. Painted cores, clustered leaf sprays and
// dimensional flowers all share the same soft sunlight and shadow colors.
import { leafy, spray } from './grove-sprays.js';
import {V,C,up,pi,tau,clamp,spun,ring,local,between,tint,Batch,group,spanOf,satin,petalPaint,gouache,
  grounding,branch,blade,floret,rng,paintLeaves} from './grove-shapes.js';

const summer=[
  [0x376a4d,0x618f44,0xa3be59], [0x336844,0x629045,0xa0bf55],
  [0x336247,0x598748,0x97b956], [0x346643,0x638e44,0xa1ba4a]
];
const spring=[
  [0x376b44,0x699847,0xa4c653], [0x336742,0x669141,0xafc753],
  [0x356a49,0x608e47,0xa2bc57]
];
const spruce=[0x164842,0x2f7659,0x62a672];
const honey=C(0xffae15);
const palette=(r,p)=>p[Math.floor(r()*p.length)].map(C);
const gold=pi*(3-Math.sqrt(5));
const ramp=(p,t)=>t<.5 ? between(p[0],p[1],clamp(t*2)) : between(p[1],p[2],clamp(2*t-1));

import {food} from './static.js';
function bough(b,center,extent,palette,level,r,detail,shape=2,flowers=null){
  const far=detail===0;
  const shrub=detail===2;
  const phase=r()*tau;
  const steps=far ? 7 : shrub ? 14 : 10,rows=far ? 4 : 6;
  const size=(extent.x+extent.y+extent.z)/3;
  const skew=V((r()-.5)*.2,0,(r()-.5)*.19);
  const strength=shape>3 ? .41 : .71;
  // Once a vertex enters the plant buffer it owns its values. Keep
  // just two samples alive, preserving the first one to seal each row.
  const sample=()=>({p:V(),n:V(),col:C()});
  const first=sample(),work=sample();
  function skin(a,y,q){
    const radius=Math.sqrt(Math.max(0,1-y*y));
    const x=Math.cos(a)*radius,z=Math.sin(a)*radius;
    const warp=1+strength*(.076*Math.sin(4.1*x+3.2*y+phase)*Math.cos(6.8*z-2*y)
         +.052*Math.sin(4.1*y+5.3*z+phase)+.047*Math.cos(7.9*x+4.3*y+1.6*z));
    const superellipse=(Math.abs(x)**shape+Math.abs(y)**shape+Math.abs(z)**shape)**(-1/shape);
    q.p.set(x,y,z).multiplyScalar(warp*superellipse).addScaledVector(skew,y).multiply(extent).add(center);
    q.n.set(x*Math.abs(x)**(shape-2),y*Math.abs(y)**(shape-2),z*Math.abs(z)**(shape-2)).divide(extent).normalize();
    const shade=clamp(.23+.38*level+.29*y+.44*(warp-1));
    if(shade<.5)q.col.copy(palette[0]).lerp(palette[1],shade*2);
    else q.col.copy(palette[1]).lerp(palette[2],2*shade-1);
    return q;
  }
  // Offset rows and vary their elevations. This allows broad shifts in value
  // along the shoulders of the crown, without a regular sphere silhouette.
  const core=b.body,begin=core.length;
  const inner=far ? .81 : shrub ? .82 : .713;
  const start=V(),normal=V(),color=C(),bend=V(),direction=V(),span=V();
  for(let i=0;i<=rows;i++){
    for(let j=0;j<=steps;j++){
      const y=-Math.cos(pi*(i+(i>0&&i<rows ? .38*(r()-.5) : 0))/rows);
      const u=(j+.35*(i%2))/steps;
      const a=phase+tau*u;
      const q=j===steps ? first : skin(a,y,j?work:first);
      normal.copy(q.n).addScaledVector(up,.19).normalize();
      core.vertex(start.copy(center).lerp(q.p,inner),normal,color.copy(q.col).multiplyScalar(.94+.17*r()),u,i/rows);
      if(i&&j<steps){
        const stride=steps+1,k=begin+i*stride+j,l=k+1;
        if(i>1)core.tri(k-stride,k,l-stride);
        if(i<rows)core.tri(k,l,l-stride);
      }
    }
  }
  const shoots=far ? 17 : shrub ? 183 : 72;
  for(let j=0;j<shoots;j++){
    const y=1-2*(j+.83*r())/shoots;
    const a=phase+gold*j+r()*.32;
    const {p,n,col}=skin(a,y,work);
    spanOf(n,tau*r(),bend);
    const len=size*(shrub ? .42+.21*r() : far ? .68+.18*r() : .59+.228*r());
    start.copy(center).lerp(p,inner-(far ? .26 : shrub ? .098 : .18));
    direction.copy(n).addScaledVector(up,.52).addScaledVector(bend,(shrub ? .92 : far ? .42 : 1.02)+.59*r()).normalize();
    if(shrub||(!far&&j%4!==0))span.crossVectors(n,direction).normalize().applyAxisAngle(direction,(r()-.5)*(shrub?1.49:1.76));
    else spanOf(direction,(r()-.5)*pi,span);
    normal.copy(n).addScaledVector(direction,.57).addScaledVector(up,.66).normalize();
    color.copy(col).multiplyScalar(.958+.30*r());
    spray(b.fringe,start,direction,span,len,normal,color,Math.floor(3*r()),far);
    if(flowers&&y>-.15&&j%7===0){
      const end=local(start,direction,.78*len);
      const face=local(n,up,.57).normalize();
      const c=tint(flowers,.87+.23*r());
      for(let k=0;k<3;k++){
        const dir=spanOf(face,a+k*2.1);
        const base=local(end,dir,.097*size);
        const blossomN=local(face,dir,.42).normalize();
        floret(b,base,blossomN,size*(.104+r()*.04),c,5,a+k,honey);
      }
    }
  }
}

// Crowns overlap in the canopy but only carry load through their own
// wooden limb. Record the spans before the street batches by material.
function crown(leaves,arm,at=null){
  leaves.crowns.push({arm,at,ends:[leaves.body.length,leaves.fringe.length,leaves.length]});
}

function deciduous(bark,leaves,h,r,type,far){
  const birch=type==='birch',oak=type==='oak',dog=type==='dogwood'||type==='blush';
  const p=palette(r,dog||birch ? spring : summer);
  const wood=C(birch ? 0xa37561 : oak ? 0x855344 : dog ? 0x915d4b : 0x8d5a49);
  const bloom=dog ? C(type==='blush' ? 0xff91ae : 0xfff7e3) : null;
  const base=r()*tau;
  const radius=h*(birch ? .023 : dog ? .029 : oak ? .032 : .029);
  const start=dog ? .235 : Math.max(1.84/h,oak ? .217 : .233);
  const axis=spun(base),cross=spun(base+pi/2);
  const spread=h*(dog ? .243 : oak ? .224 : birch ? .16 : .209);
  const offset=local(V(),axis,(.009+r()*.016)*h);
  const trunk=[V(0,-.064,0),V(0,h*.047,0),
    local(local(V(0,h*start*.54,0),offset,.31),cross,-.009*h),
    local(V(0,start*h,0),offset,1),
    local(local(V(0,h*.444,0),offset,.57),cross,.019*h),
    local(local(V(0,h*.615,0),offset,-.28),cross,.021*h),
    local(local(V(0,h*.838,0),offset,-.56),cross,-.016*h)];
  branch(bark,trunk,[1.55,1.12,.98,.91,.67,.42,.078].map(v=>radius*v),far ? 7 : 12,wood,r);
  if(!far)for(let i=0;i<6;i++){
    const a=base+i*tau/6+r()*.44;
    branch(bark,[ring(a,radius*.44,radius*1.47),ring(a+.14,radius*1.21,radius*.32),
      ring(a-.09,radius*(1.7+r()*.79),-.037)],[radius*.49,radius*.38,.012],6,wood,r);
  }
  // Distinct, upright forks leave a clear window below each leafy bough.
  const limbs=far ? 7 : 8;
  const sideCount=far ? 4 : 8;
  for(let j=0;j<=limbs;j++){
    const t=j/limbs;
    const a=base+gold*j+(r()-.5)*.51;
    const dir=spun(a),across=spun(a+pi*.5);
    const size=h*(birch ? .11 : dog ? .139 : oak ? .13 : .122)*(.87+.25*r());
    const xz=spread*(.87+.24*r())*(1-.47*t**3);
    const y=dog ? .473+.346*t : oak ? .491+.334*t : .516+.32*t;
    const point=j===limbs ? trunk[6]:
      local(ring(a,xz,Math.max(dog ? 2.12 : 2.21+size*1.03,h*(y+.071*(r()-.5)))),offset,.33);
    let arm=0;
    if(j<limbs){
      const from=trunk[j<3 ? 3 : j<6 ? 4 : 5];
      const bend=local(between(from,point,.55),across,(r()-.5)*.055*h);
      bend.y-=h*(.023+r()*.046);
      const wid=radius*(.66-.29*t);
      arm=branch(bark,[from,bend,point],[wid,wid*.62,.009],sideCount,wood,r);
      if(!far){
        const side=j%2 ? 1 : -1;
        const elbow=between(from,bend,.68);
        const fork=local(local(between(bend,point,.91),across,side*size*.91),dir,-size*.41);
        fork.y+=h*(.027+r()*.055);
        const mid=local(between(elbow,fork,.54),across,-side*size*.13);
        const twig=branch(bark,[elbow,mid,fork],[wid*.49,wid*.29,.007],6,wood,r,arm);
        const scale=size*(.62+r()*.17);
        bough(leaves,fork,V(scale*1.15,scale*.86,scale*1.04),p,.34+.46*t,r,1,2.06,bloom);
        crown(leaves,twig);
      }
    }
    const ext=V(size*(.99+.15*r()),size*(dog ? .78 : .83+.15*r()),size*(.93+.22*r()));
    if(j===limbs)ext.multiplyScalar(1.05);
    bough(leaves,point,ext,p,.28+.53*t+(r()-.5)*.16,r,far ? 0 : 1,2.05,bloom);
    crown(leaves,arm);
  }
}

function conifer(wood,leaves,h,r,far){
  const bark=C(0x985e43);
  const p=spruce.map(C);
  const phase=r()*tau;
  const breadth=h*(.146+r()*.07);
  const lean=ring(phase,h*r()*.03);
  const at=t=>local(V(0,h*t,0),lean,t*t);
  branch(wood,[at(-.005),at(.055),at(.54),at(.955)],[.031,.022,.014,.003].map(v=>h*v),far ? 6 : 9,bark,r);
  const tiers=far ? 7 : 8;
  for(let i=0;i<tiers;i++){
    const t=i/(tiers-1),n=2*(far ? 8 : 11);
    const y=.162+.685*t;
    const width=breadth*(1-.76*t);
    const top=at(y+.31-.155*t);
    const center=at(y);
    const color=ramp(p,.26+.64*t);
    const base=leaves.length;
    for(let j=0;j<n;j++){
      const a=phase+j*tau/n+i*gold;
      const ridge=j%2===0;
      const d=width*((ridge ? .99 : .71)+r()*.26);
      const tip=local(center,spun(a),d);
      tip.y+=width*((ridge ? -.24 : .12)+r()*.21);
      const normal=spun(a,.45+.31*t).normalize();
      const mid=local(between(tip,top,.48),normal,.12*width);
      const tone=tint(color,(ridge ? .94 : .77)+r()*.15);
      leaves.vertex(top,spun(a,1.36).normalize(),tint(color,1.23));
      leaves.vertex(mid,normal,tint(tone,1.14));
      leaves.vertex(tip,normal,tint(tone,.92));
      leaves.vertex(center,V(0,-1,0),tint(p[0],.72));
      const k=base+4*j,l=base+4*((j+1)%n);
      leaves.tri(k,l+1,k+1);leaves.quad(k+1,l+1,l+2,k+2);leaves.tri(k+2,l+2,k+3);
    }
    for(let j=0;j<(far ? 23 : 45);j++){
      const a=phase+j*gold+i;
      const n=spun(a,.81).normalize();
      const f=.22+r()*.38;
      const start=local(between(center,top,f),spun(a),width*.53*(1-f));
      const d=spun(a,-.42+r()*.35).normalize();
      const span=spanOf(d,(r()-.5)*2.3);
      spray(leaves.fringe,start,d,span,width*(.71+r()*.29),n,tint(color,.97+.26*r()),3,far);
    }
    crown(leaves,0,center.toArray());
  }
}

function grow(parent,x,z,h,seed,type,far){
  const g=group(parent,x,z,type+' canopy');
  food(g,'tree',{h,type});
  // Reserve each layer once. Each near spray uses five vertices and
  // four double-sided faces, each distant one uses four and two.
  const r=rng(seed),pine=type==='pine',bloom=type==='blush'||type==='dogwood';
  const crowns=pine?(far?7:8):(far?8:17);
  const sprays=crowns*(pine?(far?23:45):(far?17:72));
  const trunk=pine?(far?84:198):(far?462:2288);
  const bark=new Batch(trunk,trunk*2);
  const accentCount=pine?crowns*(far?16:22)*4:bloom?crowns*18*31:0;
  const leaves=new Batch(accentCount,accentCount*3);
  g.foodTag.arbor={arms:bark.arms=[],crowns:leaves.crowns=[]};
  leaves.body=pine?new Batch():new Batch(crowns*(far?40:77));
  leaves.fringe=new Batch(sprays*(far?4:5),sprays*(far?12:24));
  if(pine)conifer(bark,leaves,h,r,far);
  else deciduous(bark,leaves,h,r,type,far);
  bark.mesh(g,gouache(),'Painted trunks');
  leaves.body.mesh(g,paintLeaves(),'Painted boughs');
  if(leaves.fringe.length)leaves.fringe.mesh(g,leafy(),'Summer leaves');
  const accents=leaves.mesh(g,satin,'Sculpted foliage');
  if(accents)accents.castShadow=type==='pine';
  if(!far){
    for(const part of g.children)part.userData.tree=true;
    grounding(g,h*.29,h*.29);
  }
  return g;
}
export function addTree(parent,x,z,h,seed,type='maple'){return grow(parent,x,z,h,seed,type,false)}
export function addFarTree(parent,x,z,h,seed){return grow(parent,x,z,h,seed,'maple',true)}
export function addPineStand(parent,x,z,h,seed){return grow(parent,x,z,h,seed,'pine',true)}

const flowerColors=[0xff8b8b,0xffa770,0xffbe91,0xfffad9,0xffdbb1,0xff8699];
export function addBush(parent,x,z,w,h,d,seed,type='shrub'){
  const g=group(parent,x,z,type);
  const flowering=type==='flowering',count=flowering?clamp(Math.round(5*(w+d)),6,18):0;
  const r=rng(seed),b=new Batch(count*31,count*60);
  const center=V(0,.424*h,0),extent=V(w*.46,h*.47,d*.46);
  const colors=palette(r,spring);
  b.body=new Batch(105,420);b.fringe=new Batch((183+count)*5,(183+count)*24);
  bough(b,center,extent,colors,flowering ? .35 : .50+r()*.14,r,2,type==='hedge' ? 6 : 2.32);
  if(flowering){
    const flower=C(r.pick(flowerColors));
    const phase=r()*tau;
    const radius=clamp(h*.093,.046,.091);
    for(let i=0;i<count;i++){
      const u=-.03+.92*i/count;
      const dir=ring(phase+gold*i,Math.sqrt(1-u*u),u);
      const p=dir.clone().multiply(extent).multiplyScalar(1.085).add(center);
      const color=tint(flower,.86+r()*.34);
      const stalk=between(center,p,.61);
      const growth=p.clone().sub(stalk);
      const len=growth.length();
      const axis=growth.normalize();
      spray(b.fringe,stalk,axis,spanOf(axis,i*gold),len*1.12,local(dir,up,.43).normalize(),colors[1],i%3);
      floret(b,p,local(dir,up,.36).normalize(),radius*(.74+r()*.39),color,5,r()*tau,honey);
    }
  }
  b.body.mesh(g,paintLeaves(),'Painted shrub');
  b.fringe.mesh(g,leafy(),'Garden leaves');
  const buds=b.mesh(g,petalPaint,'Garden shrubs');
  if(buds)buds.castShadow=false;
  grounding(g,1.53*w,1.53*d);
  food(g,'bush',{w,h,d,type});
  return g;
}

const field={daisy:0xfff8d9,pink:0xff5880,purple:0xa672ef,yellow:0xffc111};
export function addFlowers(parent,x,z,w,d,seed,type='mixed'){
  const g=group(parent,x,z,type+' flowers');
  const count=clamp(Math.round(w*d*15),5,31);
  const r=rng(seed),b=new Batch(count*111,count*204);
  const phase=r()*tau;
  const h=.24+.117*r();
  for(let i=0;i<count;i++){
    const t=Math.sqrt((i+r()*.8)/count);
    const root=ring(i*gold+phase,t*.49).multiply(V(w,1,d));
    const c=C(0x4c8535).lerp(C(0x90af3a),r());
    const height=h*(.7+.5*r());
    const dir=spun(r()*tau);
    const top=local(local(root,up,height),dir,height*(.04+.23*r()));
    branch(b,[root,top],[.007,.004],4,c,r);
    for(let j=0;j<6;j++){
      const a=phase+j*gold+r();
      const axis=spun(a,.28+.74*r()).normalize();
      const p=between(root,top,j<4 ? 0 : .24+r()*.22);
      const size=height*(j<4 ? .51+r()*.26 : .28+r()*.18);
      const normal=spun(a+pi,.87).normalize();
      blade(b,p,normal,axis,size,.41*size,tint(c,.83+.37*r()));
    }
    const n=local(dir,up,.63+r()*1.3).normalize();
    const kind=field[type] ? type : r.pick(['pink','yellow','daisy','daisy']);
    const col=C(field[kind]);
    floret(b,top,n,.061+.019*r(),col,kind==='daisy' ? 9 : 7,r()*tau,kind==='yellow' ? C(0x88412c) : honey);
  }
  food(g,'flowers',{w,d,type});
  b.mesh(g,petalPaint,'Painted flowers');grounding(g,w*1.38,d*1.38);
  return g;
}
