import {Color,MeshStandardMaterial,DoubleSide} from 'three/webgpu';
import {PlantBuffer} from './plant-buffer.js';
import {wildflowers,plantSeed} from './wildflowers.js';
import {vergePaint} from './verge-paint.js';
import {meadowStrands} from './meadow-strands.js';
import {scenery} from './scenery.js';
import {beehives} from './farm-equipment.js';
import {nearBuilding} from './homesteads.js';
import {banks,town,spine,seaLevel,channel} from './watershed.js';
import {TAU,V,mesh} from './lib.js';
const {sin,cos,abs}=Math;
const light=0xfff0cb,white=0xffffe6;
const foliage=[0x69872a,0x7ca82e,0x819a27,0x398539,0xa1bf45];
const petals=[0xffac11,0xf86c35,0xffdd32,white,white,0xe694cf,0xff3736];
// Give boards hard edges in the same smooth-shaded draw as the leaves.
// Align the wood grain with the long dimension of each cuttable face.
function boards(s,{pos,rgb,idx}){
  const a=V(),b=V(),c=V(),ink=new Color();
  for(let i=0;i<idx.length;i+=3){
    a.fromArray(pos,idx[i]*3);
    b.fromArray(pos,idx[i+1]*3).sub(a);
    c.fromArray(pos,idx[i+2]*3).sub(a);
    const tall=Math.max(abs(b.y),abs(c.y))>.13&&Math.max(abs(b.x),abs(b.z),abs(c.x),abs(c.z))<.092;
    const n=b.cross(c).normalize(),along=abs(n.z)>abs(n.x);
    const k=s.length;
    for(let j=0;j<3;j++){
      const u=idx[i+j]*3,x=pos[u],y=pos[u+1],z=pos[u+2];
      const grain=tall?y:along?x:z;
      const cross=tall?(along?x:z):abs(n.y)>.86?(along?z:x):y;
      s.point(x,y,z,n.x,n.y,n.z,ink.fromArray(rgb,u),
        .75+.222*sin(grain*4.84),.375+.105*sin(cross*14.57));
    }
    s.tri(k,k+1,k+2);
  }
}
function apiary(kit,s,garden){
  const p=kit.place(0,0,0,1,0);
  const {rand:r,height:H}=kit;
  const left=-10.76,right=-5.017,top=-1.664,edge=2.167;
  p.rail([left,top],[right,top],.51,light);
  p.rail([left,edge],[right,edge],.51,light);
  p.rail([left,top],[left,edge],.5,light);
  p.rail([right,top],[right,-.21],.5,light);
  p.rail([right,.658],[right,edge],.5,light);
  beehives(kit);
  boards(s,kit.surface);
  const walkEnd=s.count;
  // Leave a path between the sunflowers and the apiary.
  for(let j=0;j<8;j++)for(let i=0;i<10;i++){
    if(r()<.061)continue;
    const x=-10.41+i*.344+r.range(-.048,.048),z=-1.199+j*.41+r.range(-.036,.036);
    const h=r.range(.213,.382),k=r.range(.079,.121);
    garden.sunflower(x,H(x,z),z,r.range(-.79,.214),h,k,r.range(.088,.804),r.pick([0xed8116,0xffad12,0xffcd1c,0xffde23]));
  }
  for(let j=0;j<46;j++){
    const x=r.range(-6.612,-5.436),z=r.range(1.386,1.831),y=H(x,z);
    const w=r.range(.129,.24);
    garden.bush(x,y,z,w,.161,w*.71,r.pick(foliage),plantSeed(r,5));
    garden.flower(x,y,z,x,z,.159,.074,r.pick(petals),plantSeed(r,4));
  }
  return walkEnd;
}
// Small banks of flowers follow paths, the rocky headland, the landing
// and the creek. Each stem enters the mesh so a cut removes its base.
export function verges(scene,land,art){
  const kit=scenery(land,8987),{rand:r,height:H}=kit;
  // Reserve the measured desktop bed with headroom for mask antialiasing.
  const buffer=art.compact?new PlantBuffer(200000,475000):new PlantBuffer(400000,820000);
  const garden=wildflowers(buffer,art.compact);
  const walkEnd=apiary(kit,buffer,garden);
  function posy(x,z,s,flowers,leaves=foliage){
    const y=H(x,z);
    if(art.feature(x,z)||town(x,z)<.091||banks(x,z)<.069||y<seaLevel(z)+.018||nearBuilding(x,z,s*1.24))return;
    if(abs(H(x+s*.81,z)-y)>.118||abs(H(x,z+s*.81)-y)>.119)return;
    const h=s*r.range(.55,1.12),t=r.pick(leaves);
    garden.bush(x,y,z,s,h,s*r.range(.63,.96),t,plantSeed(r,5));
    if(flowers){
      for(let i=0;i<3;i++){
        const u=x+s*r.range(-.546,.623),v=z+s*r.range(-.49,.58);
        garden.flower(x,y,z,u,v,h,s*.359,r.pick(flowers),plantSeed(r,4));
      }
    }
  }
  const pink=[0xf7616e,0xdb3963,0xffb69a,0xffe4b1,0xe06f95];
  const sea=[0xffc246,0xf4ab27,0xffefe6,0xffbf81,0xe499db];
  const heath=[0x487337,0x528152,0x799636,0x92ad37,0x67994c];
  function drift(x,z,w,d,count,flowers,lo=.064,hi=.134){
    for(let j=0;j<count;j++){
      const a=r()*TAU,t=Math.sqrt(r());
      posy(x+t*w*cos(a),z+t*d*sin(a),r.range(lo,hi),r()<.54?flowers:null);
    }
  }
  for(const [x,z,w,d,count] of [[-6.217,-6.669,.418,.731,39],[-6.149,-5.19,.68,.294,28],
    [-8.04,-5.69,.532,.314,17],[-9.19,-6.76,.168,.287,8],[-4.07,-6.35,.875,.221,28],
    [-31.72,-13.31,1.18,.282,36],[-30.86,-14.61,.323,.879,42],
    [18.69,-1.04,.813,.486,27],[19.84,.507,.619,.381,36],[-16.611,8.81,.441,.924,23],
    [-5.847,-1.832,.845,.39,32],[5.75,-3.951,1.619,.39,29]]){
    drift(x,z,w,d,count,r()<.621?pink:petals);
  }
  for(const [x,z,w,d] of [[26,49.196,1.21,.548],[25.191,47.619,.417,1.531],[28.7,48.9,.943,.356],[1.208,42.01,.689,.261],
    [27.897,46.615,.581,.341],[25.5,45.89,.523,.517],[.14,42.1,.51,.456]]){
    drift(x,z,w,d,46,sea,.078,.172);
  }
  for(let j=0;j<260;j++){
    const x=r.range(-14,10),z=r.range(-11.5,4.26);
    if(town(x,z)<.17||!art.roadAt(x,z))continue;
    drift(x,z,.338,.359,7,petals,.056,.105);
  }
  for(let i=0;i<165;i++){
    const sign=r()<.5?1:-1,z=r.range(-45.3,38.8);
    const x=spine(z)+sign*(channel(z)+r.range(.164,1.048));
    for(let j=0;j<6;j++){
      const u=x+r.range(-.366,.366),v=z+r.range(-.414,.414);
      posy(u,v,r.range(.062,.218),r()<.191?sea:null,heath);
    }
  }
  meadowStrands(buffer,land,art);
  const material=new MeshStandardMaterial({name:'Orchard colors',map:vergePaint(),
    vertexColors:true,side:DoubleSide,roughness:.888});
  const bed=mesh(scene,buffer.geometry(),material);
  bed.name='Matcha turf';
  // The boards and hives lead this draw. Flowers and meadow blades
  // after them stay edible but don't trap the walker inside the field.
  bed.walkEnd=walkEnd;
}
