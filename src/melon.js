import {V,TAU,half,fade,mix} from './lib.js';

// Turn the cup in millimetres. The three axes of the maker's frame
// have different scales, so tilt the finished hemisphere first.
const {sin,cos,sqrt,asin,acos,abs,exp}=Math;
const X=.394,Y=.57,Z=.443;
const inner=22,outer=23,center=10.5,tilt=.26;
const lipRadius=23.58,lipHeight=-.37;
const c=cos(tilt),s=sin(tilt);
const cup=(x,y,z)=>V(x/X,(y*c-z*s-outer)/Y,(center+y*s+z*c)/Z);

// An oval tang rolls into a round stem. Two turned grooves precede
// the flattened saddle, which terminates inside the back wall.
function stem({steel,loft,base}){
  const b=base*Y;
  const sections=[
    [b,4.32,2.28,.68],[b+9,4.12,2.32,.71],[b+14,3.71,2.46,.79],
    [b+21,3.28,2.62,.91],[b+31,2.98,2.77],[b+49,2.82,2.81],
    [-86,2.82,2.81],[-74,2.91,2.9],[-70,3.04,3.02],
    ...[-69.4,-67.2].flatMap(y=>[
      [y,3.07,3.05],[y+.16,2.92,2.9,1,.76],[y+.48,2.92,2.9,1,.76],[y+.67,3.08,3.06]
    ]),
    [-65,3.08,3.05],[-62,3.12,2.93],[-58,3.31,2.66,.89],
    [-54,3.82,2.23,.78],[-50,4.8,1.93,.68],[-47,5.81,1.82,.64],
    [-45.6,6.04,1.77,.64],[-44.7,5.94,1.69,.71],[-44,5.34,1.49,.82],
    [-43.3,4.15,.76,.93]
  ];
  loft(steel,sections.map(([y,w,h,p=1,k])=>[y/Y,w/X,h/Z,p,k]),(y,x,z,u,v)=>{
    const a=fade(-62,-48,y*Y),ridge=a*fade(-43.4,-46,y*Y);
    const channel=exp(-(((abs(u)-.65)*9)**2))*ridge;
    return {x,z:z+(1.05*a+v*(.32*ridge*(1-u*u)-.15*channel))/Z,c:1-.13*channel};
  },56);
}

export function melon(kit){
  const {steel}=kit;
  stem(kit);
  // One closed profile around the air hole, up the inside, over
  // the rolled cutting lip and back down the outside of the cup.
  const profile=[];
  function arc(r,from,to,shade){
    for(let j=0;j<=32;j++){
      const t=mix(from,to,j/32);
      profile.push([r*sin(t),-r*cos(t),1-shade*cos(t)]);
    }
  }
  arc(inner,asin(3.1/inner),half,.185);
  profile.push([22.02,.19],[22.13,.37],[22.36,.47],[22.74,.48],
    [23.06,.41],[23.34,.23],[23.52,-.05],[lipRadius,lipHeight],[23.54,-.68],
    [23.4,-.94],[23.15,-1.12,.88],[23.01,-1.19,.78],[22.95,-1.31,.87]);
  arc(outer,acos(1.53/outer),asin(3.1/outer),.075);
  // Chamfer both sides of the punch. The bore stays open all the way
  // through the steel, including for the shadow and support meshes.
  profile.push([2.88,-22.8,.96],[2.71,-22.73,.81],[2.64,-22.6,.59],
    [2.64,-22.14,.53],[2.69,-21.98,.68],[2.85,-21.86,.87]);
  const n=104,first=steel.pos.length/3;
  for(const [j,[r,z,shade]] of profile.entries()){
    const start=first+j*n,last=j?start-n:first+(profile.length-1)*n;
    for(let i=0;i<n;i++){
      const a=TAU*i/n,p=cup(r*sin(a),-r*cos(a),z);
      steel.vert(p.x,p.y,p.z,i/n,j/profile.length,shade);
      const k=(i+1)%n;
      steel.quad(last+i,start+i,start+k,last+k);
    }
  }

  // Longitudinal sections of the same sphere. The two centre tracks
  // straddle the punch and all four end on the leading rolled edge.
  return [-13.2,-3.6,3.6,13.2].map(x=>{
    const r=sqrt(inner*inner-x*x);
    const line=Array.from({length:12},(_,j)=>{
      const a=mix(-1.05,1.17,(j/11)**1.28);
      return cup(x,r*sin(a),-r*cos(a));
    });
    line.push(cup(x,sqrt(lipRadius*lipRadius-x*x),lipHeight));
    return line;
  });
}
