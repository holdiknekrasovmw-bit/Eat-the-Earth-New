import {Color} from 'three/webgpu';
import {PI,TAU,V,fade,mix} from './lib.js';

// The shank, pierced shoulders and four blades share the same shallow
// dish. Use that neutral surface for the rail down the middle of each tine.
function dish(x,y){
  const rise=Math.max(0,(y+165)/165);
  return -12*fade(-348,-167,y)+41*rise**2+
    .0009*x*x*fade(-319,-178,y)*(1-.88*fade(-127,-5,y));
}
const hollow=t=>Math.exp(-t*t);
const center=-231,aspect=.394/.57;

// A little globe in a sunburst setting, visible from either side. Work
// in physical circles here, compensating for the fork's unequal axes.
function medallion(s){
  function point(x,y,z,u,v,c){
    y=center+y*aspect;
    return s.vert(x,y,dish(x,y)+z,u,v,c);
  }
  const n=64;
  const bezel=[
    [25,11,.48],[27,13,.61],[28,15.2,1],[29,15.8,1.12],[30.5,15.4,1],
    [32,13.1,.81],[32.7,12.3,.48],[33.6,12.35,.55],[34.7,13.8,1.05],
    [35.8,13.7,1],[36.8,12.3,.86],[37.4,11,.72],[39,10,.85,1]
  ];
  // Alternate long and short rays. At the two poles the rays extend
  // along the stem, and on the sides they stop before the openwork.
  const profile=[...bezel,...bezel.slice().reverse().map(([r,z,c,f])=>[r,-z,c,f])];
  const first=s.pos.length/3;
  for(const [k,[r,z,c,star]] of profile.entries()){
    const row=s.pos.length/3,prev=k?row-n:first+n*(profile.length-1);
    for(let i=0;i<n;i++){
      const a=TAU*i/n,b=Math.sin(a),ray=i%4===0;
      const length=star&&ray?(i%8?9:14+24*b**8):0;
      const radius=r+length;
      point(radius*Math.cos(a),radius*b,z*(length?.76:1),i/n,k/profile.length,star&&!ray?.56:c);
      const j=(i+1)%n;
      s.quad(prev+i,row+i,row+j,prev+j);
    }
  }

  // Meridian and parallel bands are raised into the stone itself.
  // The dial is inclined with respect to the fork, like a globe on a stand.
  function angles(start,end,wire){
    const values=[];
    for(let i=start;i<end;i++){
      if(wire(i))values.push(i-.57,i-.38,i,i+.38,i+.57);
      else values.push(i);
    }
    return values;
  }
  const longitude=angles(0,64,i=>i%32===6||i%32===26);
  const latitude=angles(-15,16,j=>j===0);
  const sea=new Color();
  const ca=Math.cos(.41),sa=Math.sin(.41);
  const pole=sign=>point(-sa*34*sign,ca*34*sign,0,.5,sign>0?1:0,.72);
  const south=pole(-1),north=pole(1);
  for(const v of latitude){
    const lat=PI*v/32,row=s.pos.length/3,prev=row-longitude.length;
    for(const [i,u] of longitude.entries()){
      const lon=TAU*u/64;
      const d=Math.min(Math.abs(u%32-6),Math.abs(u%32-26),Math.abs(v));
      const radius=34+.87*fade(.57,0,d);
      const x=radius*Math.cos(lat)*Math.sin(lon),y=radius*Math.sin(lat);
      const z=.69*radius*Math.cos(lat)*Math.cos(lon);
      const light=fade(10,23,Math.abs(z));
      // The same material covers gold and enamel. Cool the inlay in
      // linear space before multiplying it by the warm metal tint.
      sea.setRGB(.014,.19+.56*light,2.2+5*light);
      point(ca*x-sa*y,sa*x+ca*y,z,u/64,.5+v/32,d<.4?1.12:sea);
      const k=(i+1)%longitude.length;
      if(v===latitude[0])s.tri(south,row+k,row+i);
      else s.quad(prev+i,prev+k,row+k,row+i);
      if(v===latitude.at(-1))s.tri(row+i,row+k,north);
    }
  }
}

export function golden({steel,loft,base}){
  // Two rolled beads above the long fluted neck. The centre of the
  // casting swells around the globe and flares to meet the outer arms.
  const shank=[
    [base,11,5.3],[base+15,11.4,5.7],[-437,12.7,6.8],[-420,14.1,7.6],
    [-395,14.4,7.8],[-374,13.5,7.5],[-355,12.3,6.9],[-345,12.7,7.2],
    [-340,14,8],[-337,14.7,8.7],[-336,17.2,10],[-334,18,10.6],
    [-332,17.4,10.1],[-331,15.6,9],[-329,15.6,9],[-328,17.4,10.1],
    [-326,18,10.6],[-324,17.2,10],[-323,15.6,9],[-317,16,8.9],
    [-306,20,9],[-296,26,9.1],[-283,35,9.1],[-271,43,8.7],
    [-258,49.5,8.3],[-244,53.6,8.1],[-228,55,8.1],[-217,56.8,8.2],
    [-208,60.4,8.3],[-199,68,8.4],[-191,79,8.3],[-184,87,7.9],
    [-178,89,7.4],[-172,87,6.7],[-167,81,6],[-163,72,5.4],
    [-160,60,4.8],[-158,45,4.2],[-157,28,3.3],[-156.7,12,2.2]
  ];
  loft(steel,shank.map(([y,w,h])=>[y,w,h,.62]),(y,x,z,u,v)=>{
    const a=Math.abs(u),stem=fade(base+10,-409,y)*fade(-339,-368,y);
    const groove=hollow((a-.5)*8)*stem;
    const edge=fade(-321,-268,y)*fade(-171,-217,y)*hollow((a-.83)*14);
    const rolled=fade(-336,-333,y)*fade(-326,-329,y);
    return {x,z:dish(x,y)+z+v*(1.4*edge-1.6*groove),c:1-.38*groove-.29*rolled-.095*edge};
  },64);
  medallion(steel);

  // Each outer tine curls all the way back into the neck. The slivers
  // of sky between these arches and the centre are actual openings.
  const arch=[
    [-303,16,4,3],[-296,23,8,5.1],[-288,34,12,6.3],[-279,49,14.7,7.1],
    [-269,65,15.8,7.5],[-258,80,15.8,7.7],[-246,92.5,15,7.8],[-235,100,14.4,7.8],
    [-225,104,14.4,7.7],[-215,105.5,15,7.5],[-204,104,16.3,7.35],[-193,100,18.3,7.25],
    [-182,94,20,7.1],[-172,90.8,21,6.9],[-164,90,21.2,6.7]
  ];
  const root=[[-216,43,2,6.8],[-210,41,4,8.5],[-201,37,8,9.1],[-192,32,12,8.65],
    [-182,28.2,17,7.8],[-172,27,20,7.1],[-164,27,21,6.7]];
  return [-3,-1,1,3].map(lane=>{
    const outer=Math.abs(lane)===3,side=Math.sign(lane);
    const axis=y=>side*(outer?
      90+11*fade(-164,-86,y)-15*fade(-86,0,y):
      27+4*fade(-164,-83,y)-6*fade(-83,0,y));
    const sections=outer?arch:root;
    const offsets=new Map(sections.map(([y,x])=>[y,side*x]));
    const rings=sections.map(([y,,w,h])=>[y,w,h,.58]);
    for(let i=1;i<=36;i++){
      const t=i/36;
      const h=6.7-4.77*t-.69*fade(0,.3,t)*fade(.8,.35,t);
      rings.push([mix(-164,-9,t),21-17.6*t**1.19,h,.55+.28*t]);
    }
    rings.push([-6,2.74,1.62,.86],[-3.3,2.03,1.31,.9],[-1.6,1.4,.99,.94],
      [-.72,.88,.69,.98],[-.27,.48,.38,1],[-.09,.19,.17,1]);
    loft(steel,rings,(y,w,z,u,v)=>{
      const x=w+(offsets.get(y)??axis(y)),a=Math.abs(u);
      const relief=fade(-14,-119,y)*fade(outer?-303:-216,outer?-277:-195,y);
      const channel=hollow((a-.66)*10),spine=(1-a)**1.65*(.58+.86*fade(-125,-169,y));
      return {x,z:dish(x,y)+z+v*relief*(spine-.94*channel),
        c:1+relief*(.07*spine-.28*channel)};
    },36);
    return Array.from({length:13},(_,i)=>{
      const y=mix(-125,-1.6,i/12),x=axis(y);
      return V(x,y,dish(x,y));
    });
  });
}
