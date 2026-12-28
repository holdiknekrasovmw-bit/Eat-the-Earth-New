import {V,PI,TAU,fade,mix} from './lib.js';

// Make the strip in physical millimetres so the open die and its rolled
// edge stay concentric even at the five concave bends. One point faces
// out along the handle. The two rear lobes flank the welded socket.
const radius=63,round=4.1;
const points=Array.from({length:10},(_,i)=>{
  const a=PI/2+i*TAU/10,r=i%2?.51*radius:radius;
  return V(Math.cos(a)*r,Math.sin(a)*r);
});
function fillet(p,i){
  const a=points[(i+9)%10].clone().sub(p).normalize();
  const b=points[(i+1)%10].clone().sub(p).normalize();
  const half=a.angleTo(b)/2;
  const center=p.clone().addScaledVector(a.clone().add(b).normalize(),round/Math.sin(half));
  const start=p.clone().addScaledVector(a,round/Math.tan(half));
  const angle=Math.atan2(start.y-center.y,start.x-center.x);
  const sign=i%2?-1:1;
  return t=>{
    const u=angle+sign*(PI-2*half)*t,x=Math.cos(u),y=Math.sin(u);
    return [center.x+round*x,center.y+round*y,sign*x,sign*y];
  };
}
const arcs=points.map(fillet);
const tip=arcs[0](.5)[1]+1.86;
const frame=([x,y,nx,ny],offset,z)=>V((x+nx*offset)/.394,(y+ny*offset-tip)/.57,z/.443);
// Thin cutting lip, pressed bead, folded rim and satin inner wall.
const profile=[
  [.05,-10,1],[.29,-9.84,1],[.8,-8.4,.91],[.8,-6.62,.97],
  [.93,-6.31,.97],[1.13,-6.07,1],[1.13,-5.76,1],[.89,-5.52,.94],
  [.8,-5.32,.84],[.8,6.6,.96],[.8,7.54,.78],[1.24,7.74,.88],
  [1.66,8.15,1],[1.86,8.77,1],[1.86,9.23,1],[1.64,9.91,1],
  [1.17,10.44,1],[.43,10.7,1],[-.32,10.72,1],[-1.04,10.48,.98],
  [-1.58,9.97,.92],[-1.78,9.17,.89],[-1.61,8.35,.84],[-.82,7.65,.67],
  [-.78,7.27,.66],[-.78,-7.71,.79],[-.56,-9.35,.85],[-.32,-9.86,.97]
];
export function star({steel,loft,base}){
  const ring=[];
  for(const [i,arc] of arcs.entries()){
    for(let j=0;j<=18;j++)ring.push(arc(j/18));
    const a=arc(1),b=arcs[(i+1)%10](0);
    for(let j=1;j<12;j++)ring.push(a.map((x,k)=>mix(x,b[k],j/12)));
  }
  const bands=ring.map((pt,i)=>profile.map(([offset,z,shade],j)=>{
    const p=frame(pt,offset,z);
    return steel.vert(p.x,p.y,p.z,i/60,j/profile.length,shade);
  }));
  for(const [i,a] of bands.entries()){
    const b=bands[(i+1)%bands.length];
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length;
      steel.quad(a[j],b[j],b[k],a[k]);
    }
  }
  // A shallow stamped rib runs up the neck to the flared socket.
  const end=(-tip-radius*.51)/.57;
  const shape=[[base,11,5.2],[base+23,10.2,5],[base+66,8.9,4.5],
    [-278,9.5,4.5],[-219,11.9,4.8],[-194,15,5.8],[-181,20,8],
    [end-11,26,10],[end-7,27,10],[end-4,22,9],[end-2,14,7],[end,4,5]];
  loft(steel,shape,(y,x,z,u,v)=>{
    const ridge=fade(base,base+80,y)*fade(end,end-22,y)*Math.exp(-9*u*u);
    return {x,z:z+v*ridge*2.8,c:1-.17*ridge};
  },48);
  // Record real edge vertices from heel to point on each leading flank.
  const rail=(i,dir)=>Array.from({length:13},(_,j)=>
    frame(ring[(i*30+9+dir*Math.round(21-1.6*j)+ring.length)%ring.length],.05,-10));
  return [rail(2,1),rail(0,1),rail(0,-1),rail(8,-1)];
}

export const starCenter=tip*.001;
