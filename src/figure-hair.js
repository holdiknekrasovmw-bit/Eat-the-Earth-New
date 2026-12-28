import {Surface,V,mat,clamp,rng,TAU} from './lib.js';
import {sweep,color} from './figure-mesh.js';

// Small groups of ridges follow a swept section all the way through a
// curl. They are continuous in the moving surface, including the tips.
export function comb(parent,dye,knots,depth=.8,plane=[0,0,1],width=18){
  const n=Math.max(width*3,48);
  const strand=sweep(parent,dye,knots,depth,plane,n,6);
  const {position,normal,color:hue}=strand.geometry.attributes;
  const grain=rng(138);
  const point=V(),tangent=V();
  const rows=position.count/n;
  for(let j=0;j<rows;j++){
    const t=j/(rows-1),weight=Math.sin(Math.PI*t)**.5;
    for(let i=0;i<n;i++){
      const k=j*n+i;
      const u=i*TAU/n+.038*Math.sin(6.7*t+.73)+.19*t;
      const streak=Math.sin(10*u+Math.sin(3*u-4*t)*.54+.39*Math.sin(9*t));
      const small=Math.cos(17*u+.43*Math.cos(u*3+3*t));
      const ridge=.064*small+.105*streak;
      const groove=Math.max(0,streak-.32)**4;
      const sheen=.061*Math.sin(22*u-1.4*t+Math.sin(t*6.9))+.067*Math.cos(u*5+3*t);
      const tint=(.967+ridge+sheen-.251*groove+.037*(grain()-.5))*(.84+weight*.18);
      point.fromBufferAttribute(position,k);
      tangent.fromBufferAttribute(normal,k);
      point.addScaledVector(tangent,weight*(ridge*8.8-1.63*groove));
      position.setXYZ(k,point.x,point.y,point.z);
      hue.setXYZ(k,hue.getX(k)*tint,hue.getY(k)*tint,hue.getZ(k)*tint);
    }
  }
  strand.geometry.computeVertexNormals();
  return strand;
}

// One continuous coiled puff. The low frequencies affect the silhouette.
// Minute pigment changes break up the highlights within each curl.
export function gathered(parent,c){
  const N=144,M=80,p=V(),s=new Surface(),tint=color(c.hair),tone=tint.clone();
  const seed=rng(386),lobes=[];
  for(let j=0;j<103;j++){
    const y=1-2*(j+.5)/103,r=Math.sqrt(1-y*y),theta=j*2.39996323;
    const a=.93+seed()*.14;
    lobes.push([r*Math.sin(theta),y,r*Math.cos(theta),a]);
  }
  for(let j=0;j<=M;j++)for(let i=0;i<N;i++){
    const a=TAU*i/N,b=Math.PI*(j/M-.5);
    const x=Math.sin(a)*Math.cos(b),y=Math.sin(b),z=Math.cos(a)*Math.cos(b);
    let max=0,gap=0;
    for(const [u,v,w,h] of lobes){
      const value=(x*u+y*v+z*w)*.887+.113*h;
      if(value>max){gap=max;max=value}else if(value>gap)gap=value;
    }
    const coil=Math.sin(x*33+y*4+Math.sin(y*22))*Math.cos(y*42-z*19+x*.56);
    const lobe=clamp((max-.96)/.046,0,1);
    const curl=1+.015*coil+.093*(lobe-.5)+.017*Math.sin(17*z-y*5)*Math.cos(x*13+y*7);
    p.set(x*156*curl-8*y,24+126*y*curl,z*145*curl-18);
    const shadow=.824+.252*lobe+.082*coil+.106*(seed()-.5)+.069*y+.124*clamp((max-gap)*57,0,1);
    tone.copy(tint).lerp(color(c.light),.083+.194*lobe).multiplyScalar(shadow);
    const k=s.vert(p.x,p.y,p.z,0,0,tone),h=j*N+(i+1)%N;
    if(j)s.quad(k-N,h-N,h,k);
  }
  s.finish(parent,mat(0xffffff,.83,0,{vertexColors:true}));
}
