import {Surface,V,PI,TAU,fade,mix} from './lib.js';

// The maker's frame stretches y relative to both transverse axes.
// Sweep round wire at the mean transverse gauge, then undo that stretch.
const gauge=.57/((.394+.443)/2),wire=3.64;
const shoulder=100,root=333,crown=28,steps=crown+32,sides=12;
const twist=depth=>-.105+.56*fade(0,root,depth);

// Both the steel and the clinging icing follow these same five loops.
// k=0 is the tip. Positive and negative k run up opposite sides.
const slots=[2,0,3,1,4];
export function wirePoint(p,layer,k){
  const radius=112-2.7*layer,tip=(1+2.08*layer)*wire/gauge;
  const f=PI*.5*k/crown,u=fade(crown,steps,Math.abs(k));
  const r=Math.abs(k)<=crown?radius*Math.sin(f):Math.sign(k)*mix(radius,16.3,u);
  const depth=Math.abs(k)<=crown?mix(shoulder,tip,Math.cos(f)):
    mix(shoulder,root,(Math.abs(k)-crown)/(steps-crown));
  const a=slots[layer]*PI/5+twist(depth);
  p.set(r*Math.cos(a),-depth,r*Math.sin(a));
  return a;
}

// A short reversing turn rather than a motor driving the handle.
export function whiskTurn(t){
  const u=fade(0,.39,t);
  return .77*Math.sin(u*TAU)*(1-u*.65);
}

function loop(s,layer){
  const path=[],angles=[];
  for(let k=-steps;k<=steps;k++){
    const p=V();
    angles.push(wirePoint(p,layer,k));
    p.y*=gauge;
    path.push(p);
  }
  const a=V(),b=V(),t=V(),point=V(),start=s.pos.length/3;
  for(const [i,p] of path.entries()){
    t.subVectors(path[i+1]||p,path[i-1]||p).normalize();
    b.set(-Math.sin(angles[i]),0,Math.cos(angles[i]));
    a.crossVectors(b,t).normalize();
    b.crossVectors(t,a);
    const first=s.pos.length/3;
    for(let j=0;j<sides;j++){
      const v=j*TAU/sides;
      point.copy(p).addScaledVector(a,wire*Math.cos(v)).addScaledVector(b,wire*Math.sin(v));
      point.y/=gauge;
      const k=s.vert(point.x,point.y,point.z,j/sides,i/steps,.82+.18*fade(root,root-33,-point.y));
      const next=first+(j+1)%sides;
      if(i)s.quad(k-sides,next-sides,next,k);
    }
  }
  for(const i of [0,path.length-1]){
    const p=path[i],first=start+i*sides;
    const center=s.vert(p.x,p.y/gauge,p.z);
    for(let j=0;j<sides;j++){
      const k=first+(j+1)%sides;
      if(i)s.tri(center,first+j,k);else s.tri(center,k,first+j);
    }
  }
  return start;
}

export function whisk({steel,base,loft,moving}){
  const pivot=V(0,-353,0),s=new Surface();
  moving.push({s,pivot,axis:'y',spin:1,name:'Whisk wires'});
  // The flat shank flares into a stationary bell with a recessed bearing.
  loft(steel,[[base,11,5.2],[base+14,10.5,5.8,.73],[-381,11.2,8.6,.9],
    [-372,13.1,12.6,1],[-367,16.5,16.5,1],[-363,20.8,20.8,1],
    [-361,22.6,22.6,1],[-359,23,23,1],[-357,22.6,22.6,1],
    [-356,21.7,21.7,1],[-355.2,18.4,18.4,1,.72],[-350,18.4,18.4,1,.61]],
    (y,x,z)=>({x,z}),60);
  // A fluted rotating ferrule with rolled lips seizes the ten wire ends.
  const profile=[[-353,20.6,.72],[-352.3,23.1],[-351,24.1],[-349.6,24.1],
    [-348.3,23.4],[-347.9,22.7,.82],[-346.6,22.7],[-345.2,23.4],
    [-335,23.4],[-333.8,22.7],[-332.9,22.7,.82],[-332.1,23.9],
    [-331,24.4],[-329.8,24.1],[-328.7,22.8],[-328.2,20.7],[-328,19.3,.81]];
  loft(s,profile.map(([y,r,c])=>[y,r,r,1,c]),(y,x,z,u,v)=>{
    const flute=fade(-347.9,-345.2,y)*fade(-332.9,-335,y)*
      (.5-.5*Math.cos(10*(Math.atan2(v,u)-twist(root))));
    return {x:x*(1-.067*flute),z:z*(1-.067*flute),c:1-.16*flute};
  },80);

  // Take contacts from the outward vertices of the two leading loops.
  // The inner pair reaches the pole, the outer pair spans the curved lip.
  const inner=loop(s,0),outer=loop(s,1);
  loop(s,2);loop(s,3);loop(s,4);
  const rail=(start,side,end)=>Array.from({length:13},(_,i)=>{
    const ring=steps+side*(end+2*(12-i));
    return V().fromArray(s.pos,3*(start+ring*sides));
  });
  return [rail(outer,-1,4),rail(inner,-1,1),rail(inner,1,1),rail(outer,1,4)];
}
