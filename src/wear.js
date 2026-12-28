// Restrained, localized aging. All marks stay attached to their real surfaces.
import * as T from 'three/webgpu';
import { half, TAU, PI, group, V, rng, Surface, mat, flat, shade, mesh, box, ring, cyl, tex, tint, mix, clamp, cache, readPixels } from './lib.js';
import { batch,food } from './static.js';
import { G, pathZ } from './plan.js';

const get=cache();
function seal(s,r,x,z,dx,dz,count,width,tone,depth=1,bounds=3.725){
  const len=Math.hypot(dx,dz),u=dx/len,v=dz/len,h=len/count;
  let prev,drift=0;
  for(let j=0;j<=count;j++){
    const f=j/count;
    drift=drift*.78+r.range(-.39,.39);
    const k=(1-f)*f*2.7+.33;
    const a=clamp(x+dx*f-v*drift*h*k,-bounds,bounds),b=z+dz*f+u*drift*h*k;
    const radius=width*r.range(.57,1.34)*(.16+.84*Math.sin(f*PI)**.47);
    const col=tone*r.range(.81,1.17);
    const t=s.vert(a-v*radius,.002,b+u*radius,a/2.1,b/2.1,col);
    s.vert(a+v*radius,.002,b-u*radius,a/2.1,b/2.1,col*.96);
    if(j)s.quad(prev,prev+1,t+1,t);
    prev=t;
    if(depth&&r()<.082&&j!==0&&j!==count){
      const shift=r.range(-1.19,1.16),l=r.range(.142,.56);
      seal(s,r,a,b,(u-v*shift)*l,(v+u*shift)*l,r.int(5,10),width*.42,tone*.88,0,bounds);
    }
    if(j<count){
      x+=r.range(-.18,.18)*h;z+=r.range(-.21,.21)*h;
    }
  }
}
function stormCover(p,x,z){
  const g=group(p,x,0,z,.33,'Ironwork');
  food(g,'detail',{flavor:'cocoa'});
  const cast=mat(0x585255,.69,.42),lip=mat(0x696362,.54,.54),black=mat(0x312d31,.8,.17);
  for(const [r,y,c] of [[.446,.0015,black],[.429,.004,lip],[.401,.005,black],[.391,.006,cast]]){
    cyl(g,c,0,y-.012,0,r,.024,56).castShadow=false;
  }
  for(let r of [.112,.129,.355,.371])ring(g,lip,0,.008,0,r,.006,56,4).rotation.x=half;
  for(let i=0;i<8;i++){
    const a=i*PI/4;
    cyl(g,cast,Math.sin(a)*.417,.007,Math.cos(a)*.417,.013,.006,6);
    if(i%4===0)box(g,black,0,.008,Math.cos(a)*.32,.063,.003,.021,.001);
  }
  for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){
    const r=Math.hypot(i,j);
    if(r>8.43||r<3.65||(!i&&Math.abs(j)===8))continue;
    const o=box(g,lip,i*.040,.01,j*.040,.025,.006,.012);
    o.rotation.y=(i+j)%2===0?.75:-.75;
  }
  const badge=get('badge',()=>mat(0xeee9db,.66,.45,{map:tex(160,160,(c,w,h)=>{
    c.fillStyle='#554f51';c.fillRect(0,0,w,h);
    c.fillStyle='#969392';c.beginPath();c.arc(80,67,31,0,PI,true);c.fill();
    for(let i=0;i<3;i++)c.fillRect(26+i*6,75+i*8,108-i*12,4);
    c.font='bold 15px Arial';c.textAlign='center';c.fillText('SYCAMORE',80,118);
  })}));
  mesh(g,new T.CircleGeometry(.106,48),badge,0,.007,0,false).rotation.x=-half;
  shade(g,0,.001,0,1.35,1.34,.22);
}
function stainMap(){
  return get('stains',()=>tex(512,512,(g,w,h)=>{
    const r=rng(471);
    for(let i=0;i<165;i++){
      const a=r()*TAU,d=r()**.66;
      const x=256+194*Math.sin(a)*d,y=256+181*Math.cos(a)*d;
      const size=r.range(6,57);
      const grad=g.createRadialGradient(x,y,.01,x,y,size);
      grad.addColorStop(0,'rgba(255,255,255,'+r.range(.21,.73)+')');
      grad.addColorStop(.82,'rgba(255,255,255,.10)');grad.addColorStop(1,'rgba(255,255,255,0)');
      g.fillStyle=grad;g.fillRect(x-size,y-size,size*2,size*2);
    }
    const im=g.getImageData(0,0,w,h);
    for(let i=0;i<w*h;i++)im.data[4*i+3]*=r.range(.39,1);
    g.putImageData(im,0,0);
  },false,readPixels));
}
function stain(p,x,y,z,w,h,a,alpha){
  const m=get('dirt'+alpha,()=>mat(0x2e2623,.79,0,{map:stainMap(),transparent:true,opacity:alpha,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  const o=flat(p,m,x,y,z,w,h);o.rotation.z=a;o.name='Surface wear';
}
export function streetWear(scene,m){
  const p=group(scene,0,0,0,0,'Utility covers and worn edges'),r=rng(13297);
  const seams=new Surface(),patches=new Surface();
  const add=(x,z,dx,dz,width,tone=.58)=>seal(seams,r,x,z,dx,dz,Math.ceil(Math.hypot(dx,dz)*12),width,tone);
  for(const sign of [1,-1]){
    for(let i=0;i<3;i++){
      const z=r.range(-39,37.3);
      add(sign*3.71,z,-sign*r.range(.35,2.07),r.range(-.8,1.12),r.range(.006,.01),r.range(.33,.72));
    }
    for(let j=0;j<5;j++){
      const x=sign*r.range(.21,3.53),z=r.range(-39,36.8);
      add(x,z,r.range(-.2,.18),r.range(.79,2.58),r.range(.006,.012),r.range(.41,.67));
      stain(p,x,.002,z,r.range(.58,1.64),r.range(.83,2.22),r.range(-.14,.16),.12);
    }
  }
  for(const [x,z,w,d] of [[-1.96,13.94,1.37,.944],[3.15,-21.4,.953,1.83],[-2.81,32.3,1.36,1.93],[2.965,3.96,1.473,.91],[.36,-11.32,1.55,1.8]]){
    const c=r.range(.84,.95);
    function pt(a,b){return patches.vert(a,.001,b,a*.289,b*.289,c*r.range(.94,1.07))}
    const X=x-w*.5,Z=z-d*.5;
    patches.quad(pt(X,Z),pt(X+.028,Z+d),pt(X+w,Z+d+.017),pt(X+w-.018,Z));
    add(X,Z,0,d,.017,.41);add(X+w,Z,0,d,.014,.47);
    add(X,Z,w,0,.013,.49);add(X,Z+d,w,0,.012,.47);
  }
  
  for(const [x,z] of [[.21,21.78],[-.62,1.47],[.54,-26.17]]){
    stormCover(p,x,z);
    for(let j=0;j<3;j++){
      const a=r()*TAU;
      add(x+Math.sin(a)*.44,z+Math.cos(a)*.44,Math.sin(a)*.43,Math.cos(a)*.43,.008,.64);
    }
  }
  for(const [s,y] of [[patches,-1],[seams,-2]]){
    const surf=mat(0xffffff,.824,0,{map:m.road.map,vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:y,polygonOffsetUnits:y});
    s.finish(p,surf,false);
  }
  batch(p);
}
function windfall(p,q){
  const r=rng(q.id*478+812),leaf=new Surface();
  const palette=[0x7c9423,0xa3a82c,0x958c2c,0xa5682b,0xd5ae45,0xdfbe5d,0x9d7836,0x647a21,0x55712c];
  function blade(x,y,z){
    const a=r()*TAU,dx=Math.sin(a),dz=Math.cos(a);
    const c=tint(r.pick(palette),r.range(.67,1.1)),len=r.range(.058,.14),w=len*r.range(.26,.44);
    const v=(u,b,h,m)=>leaf.vert(x+u*w*dz+b*len*dx,y+h*len,z-u*w*dx+b*len*dz,0,0,c.clone().multiplyScalar(m));
    const t=v(.1,-.53,.018,.58),k=v(.04,0,.096,1),j=v(r.range(-.45,.45),.59,.11,.98);
    const a0=v(-1,-.14,.032,.86),a1=v(-.75,.19,.004,.68);
    const b0=v(.97,-.18,.008,.97),b1=v(.61,.14,.052,.84);
    leaf.tri(t,a0,k);leaf.quad(a0,a1,j,k);leaf.tri(k,b0,t);leaf.quad(k,j,b1,b0);
  }
  for(let k=0;k<3;k++){
    const center=r.range(-9.12,9.08);
    for(let i=0;i<9;i++){
      const x=center+r.range(-.95,.95),t=r()**2;
      const z=12.115+t*.331;
      blade(x,(-G-.004)+t*.006,z);
    }
    for(let i=0;i<9;i++)blade(center+r.range(-.73,.73),-G+.003,12.54+r()**1.9*1.39);
    for(let i=0;i<6;i++)blade(center+r.range(-.93,.93),.011,pathZ+.074+r()**2*1.43);
  }
  const m=get('leaves',()=>mat(0xffffff,.82,0,{side:T.DoubleSide,vertexColors:true}));
  leaf.finish(p,m,true).name='Fallen leaves';
}
export function parcelWear(p,q,m){
  const r=rng(881+q.id*13),s=new Surface();
  for(let i=0;i<5;i++){
    const x=r.range(-9.5,9.5);
    const z=9.18+r.range(-.63,.57);
    const direction=i%2?1:-1;
    seal(s,r,x,z,direction*r.range(.22,1.0),r.range(-.351,.351),r.int(6,11),r.range(.0019,.0047),r.range(.26,.49),1,9.99);
    stain(p,x,.009,z,r.range(.26,.71),r.range(.47,.92),r.range(0,1.1),.078);
  }
  for(let i=0;i<5;i++){
    const x=i%2?3.36:7.84;
    seal(s,r,x,r.range(1.14,6.71),(i%2?1:-1)*r.range(.33,1.46),r.range(-1.13,.71),13,.005,r.range(.41,.62),1,9.91);
  }
  for(let i=1;i<s.pos.length;i+=3)s.pos[i]+=.0068;
  const f=mat(0xffffff,.95,0,{map:m.stone.map,vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  s.finish(p,f,false);
  for(let i of [-1,1])stain(p,5.6+.8*i,.008,4.65,.615,7.2,r.range(-.025,.025),.08);
  stain(p,5.42,.008,2.6,.98,1.22,r.range(.04,.59),.17);
  windfall(p,q);
}
