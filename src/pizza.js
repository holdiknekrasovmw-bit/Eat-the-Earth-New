import {ShapeUtils,Vector2} from 'three/webgpu';
import {Surface,TAU,V,fade,tint} from './lib.js';

// The rim and the guard are circular in millimetres. Convert to the
// maker's frame only after measuring from the common axle.
const X=.394,Y=.57,Z=.443,R=50,rise=4;
const {sin,cos,abs,exp}=Math;
const mirror=profile=>[...profile,...profile.slice().reverse().map(([r,x,c])=>[r,-x,c])];

// Turn a cross-section about X. Return the first and last rings so the
// flats of the blade can share vertices with the polished bevels.
function turn(s,profile,n,section=(r,a)=>[r*cos(a),r*sin(a)]){
  let first,last;
  for(const [r,x,c] of profile){
    const ring=Array.from({length:r?n:1},(_,i)=>{
      const [y,z]=section(r,TAU*i/n);
      return s.vert(x/X,(y-R)/Y,(z+rise)/Z,.5+y/(2*R),.5+z/(2*R),c);
    });
    if(last)for(let j=0;j<n;j++){
      const k=(j+1)%n;
      if(last.length===1)s.tri(last[0],ring[j],ring[k]);
      else if(!r)s.tri(last[j],ring[0],last[k]);
      else s.quad(last[j],ring[j],ring[k],last[k]);
    }
    first??=ring;last=ring;
  }
  return [first,last];
}

function blade(s){
  // A shallow dish around the bearing and a fine score just inside
  // the ground edge catch separate highlights as the wrist rolls.
  const rim=turn(s,mirror([[36,.85],[41.9,.87],[42.44,.85],[42.75,.72,.69],
    [43.06,.85],[43.57,.87],[44.8,.85],[45.18,.8,.94],[49.2,.32],[49.94,.15],[R,.08]]),120);
  const hub=turn(s,mirror([[15,-.85],[12.7,-.86],[11.9,-1.04],[10.8,-1.69],
    [9.65,-1.88],[8.9,-1.81],[8.5,-1.55,.78],[4.3,-1.55,.7],[3.23,-1.24,.46]]),80);
  // Five punched vents make the turn legible, even with an unbroken
  // circular cutting edge. Roll each opening back through the sheet.
  const holes=[hub.reverse()];
  for(let i=0;i<5;i++){
    const a=TAU*(i+.21)/5;
    const lip=turn(s,mirror([[1,-.85],[.926,-.82],[.837,-.51,.82],[.82,-.34,.54]]),32,(r,t)=>{
      const u=23.7+r*(3.54*cos(t)+1.13*sin(t)),v=6.3*r*sin(t);
      return [u*cos(a)-v*sin(a),u*sin(a)+v*cos(a)];
    });
    holes.push(lip.reverse());
  }
  const points=ring=>ring.map(i=>new Vector2(s.pos[3*i+1],s.pos[3*i+2]));
  const faces=ShapeUtils.triangulateShape(points(rim[0]),holes.map(h=>points(h[0])));
  const [front,back]=rim.map((ring,k)=>ring.concat(...holes.map(h=>h[k])));
  for(const [i,j,k] of faces){
    s.tri(front[i],front[j],front[k]);
    s.tri(back[k],back[j],back[i]);
  }
}

function guard({steel,loft,base}){
  const shank=[[base*Y,4.31,2.27],[-183,4.17,2.32],[-162,3.88,2.46],
    [-141,3.94,2.51],[-127,4.34,2.74],[-119,4.91,3.12],[-113,5.91,3.96],
    [-109,6.39,4.93],[-105,6.43,5.12]];
  loft(steel,shank.map(([y,w,h])=>[y/Y,w/X,h/Z,.58]),(y,x,z,u,v)=>{
    const t=fade(base,-108/Y,y);
    const groove=exp(-((8*(abs(u)-.63))**2))*sin(Math.PI*t);
    return {x,z:z+(rise*t+v*(.54*(1-u*u)-.42*groove))/Z,c:1-.23*groove};
  },44);
  // Bend the finger guard into a concentric arch, leaving daylight
  // between its rolled underside and the back of the spinning edge.
  const start=steel.pos.length;
  const arch=Array.from({length:65},(_,i)=>{
    const t=(i-32)/32,end=fade(.86,1,abs(t));
    return [t*48,6.91-3.66*end,2.93-1.96*end,.48];
  });
  loft(steel,arch,(y,x,z,u,v)=>{
    const fold=exp(-((14*(abs(v)-.59))**2))*u*u;
    return {x:(x-.49*u*fold)/X,z:55.35+z,c:.93+.07*v-.31*fold};
  },36);
  for(let i=start;i<steel.pos.length;i+=3){
    const a=steel.pos[i+1]/55.35,r=steel.pos[i+2];
    steel.pos[i+1]=(-R-r*cos(a))/Y;
    steel.pos[i+2]=(rise+r*sin(a))/Z;
  }
  // A pair of pressed cheeks straddles the blade. Both flare to
  // support the washer, then round off beyond the axle.
  const cheeks=[[-106,4.8],[-99,4.48],[-84,3.82],[-72,3.98],[-64,4.87],
    [-59,6.21],[-54,7.68],[-50,8.06],[-47,7.5],[-44,5.42],[-42.4,2.68],[-42,.59]];
  for(const side of [-1,1]){
    loft(steel,cheeks.map(([y,h])=>[y/Y,1.26/X,h/Z,.44]),(y,x,z,u,v)=>{
      const t=fade(-106,-50,y*Y),rib=sin(Math.PI*t);
      return {x:x+(side*4.54+.52*u*(1-v*v)*rib)/X,z:z+(rise+2.68*rib)/Z,
        c:.86+.14*side*u};
    },32);
  }
  const gold=tint(0xffc66b,1),shadow=tint(0x98652e,.87);
  turn(steel,mirror([[0,8.26,gold],[2.73,8.17,gold],[4.32,7.72,gold],[4.84,7.11,shadow],
    [5.05,6.94,.5],[5.88,6.94],[6.43,6.61],[6.46,6.06],[6.22,5.52,.6],[3,5.49,.5]]),56);
  turn(steel,mirror([[0,7.76,gold],[1.72,7.63,gold],[2.44,7.27,gold],[2.66,6.81,shadow],
    [2.66,6.53,.56]]),32,(r,a)=>[r*cos(a)-55.35,r*sin(a)]);
}

export function pizza(kit){
  guard(kit);
  const s=new Surface(),pivot=V(0,-R/Y,rise/Z);
  blade(s);
  kit.moving.push({s,pivot,axis:'x',spin:1,name:'Pizza wheel'});
  // The contact envelope stays fixed as the steel turns through it.
  // Sample both exposed arcs and the solid strip ahead of the vents.
  return [-1,-.25,.25,1].map(side=>Array.from({length:13},(_,i)=>{
    const t=1-i/12;
    if(abs(side)<1)return V(.32*side/X,(-.12-21*t)/Y,rise/Z);
    const a=side*t*TAU/5;
    return V(.32*side/X,(49.2*cos(a)-R)/Y,(rise+49.2*sin(a))/Z);
  }));
}
