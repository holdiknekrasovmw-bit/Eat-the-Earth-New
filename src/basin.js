import {riverbed} from './crossing.js';
import {terrainOrder} from './terrain-order.js';
import {woodland} from './copse.js';
import {homesteads,reserved} from './homesteads.js';
import {cropland} from './crops.js';
import {geology} from './geology.js';
import {sailing} from './coast.js';
import {roadside} from './roadside.js';
import {verges} from './verge.js';
import {noise,folds} from './land-noise.js';
import * as T from 'three/webgpu';
import {Surface,fade,rng,indexedNormals} from './lib.js';
import {ripple,town,banks,cape,spine,seaLevel} from './watershed.js';

// The ground is a grid with extra root collars and one inset for the
// riverbed. Each extra collar vertex contributes exactly two triangles.
// Preserve full precision on colors until every tree has shaded the soil.
class Soil extends Surface{
  length=0;
  count=0;
  constructor(size){
    super();
    this.reserve(size);
  }
  reserve(size){
    for(const [key,Type,n] of [['pos',Float32Array,3],['uv',Float32Array,2],['rgb',Float64Array,3],['idx',Uint32Array,6]]){
      const data=new Type(n*size);
      data.set(this[key]);
      this[key]=data;
    }
    this.capacity=size;
  }
  vert(x,y,z,u,v,c=1){
    const i=this.length++,p=i*3;
    if(i===this.capacity)this.reserve(this.capacity*2);
    this.pos[p]=x;this.pos[p+1]=y;this.pos[p+2]=z;
    this.uv[2*i]=u;this.uv[2*i+1]=v;
    this.rgb[p]=this.rgb[p+1]=this.rgb[p+2]=c;
    return i;
  }
  tri(a,b,c){
    const k=this.count;
    this.idx[k]=a;this.idx[k+1]=b;this.idx[k+2]=c;
    this.count+=3;
  }
  quad(a,b,c,d){this.tri(a,b,d);this.tri(b,c,d)}
  geometry(){
    const g=new T.BufferGeometry(),n=this.length;
    g.setAttribute('position',new T.BufferAttribute(this.pos.subarray(0,n*3),3));
    g.setAttribute('uv',new T.BufferAttribute(this.uv.subarray(0,n*2),2));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb.subarray(0,n*3),3));
    g.setIndex(new T.BufferAttribute(this.idx.subarray(0,this.count),1));
    indexedNormals(g);
    return g;
  }
}

function slopes(scene,land,art,mat){
  const {radius,step,N,stride,h}=land;
  const r=rng(411253);
  const s=new Soil(h.length+land.cross.length+65536),{feature}=art;
  // Reserve room for the usual million vertices. The buffer grows as
  // needed, so the road mask never changes the planting density.
  const trees=woodland(s,art.compact?580000:1<<20,art.compact);
  const soilOrder=terrainOrder(),treeOrder=terrainOrder();
  for(let j=0,k=0;j<=N;j++)for(let i=0;i<=N;i++,k++){
    const x=i*step-radius,z=j*step-radius;
    s.vert(x,h[k],z,i/N,1-j/N,r.range(.963,1.028));
  }
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    soilOrder.mark(i,j,s.count);
    treeOrder.mark(i,j,trees.canopy.count);
    const x=(i+.5)*step-radius,z=(j+.5)*step-radius,k=j*stride+i;
    const inset=town(x,z);
    if(inset<0||land.crossing(x,z))continue;
    if(inset>.27&&h[k]>.30+seaLevel(z)&&h[k]<16.2&&r()<.656){
      const A=h[k],B=h[k+stride],C=h[k+stride+1],D=h[k+1];
      const slope=Math.max(A,B,C,D)-Math.min(A,B,C,D);
      if(slope>=.495||cape(x,z)>.59||reserved(x,z,.045)){
        s.quad(k,k+stride,k+stride+1,k+1);continue;
      }
      const shade=ripple(x*.76-.37*z,z*.73+.28*x)+.22*ripple(x*2,z*2);
      const meadow=fade(23,6,Math.hypot(x,z));
      const clump=folds(x*.304,z*.29)+.35*noise(x*.137,z*.12);
      const cold=fade(2.7,8,h[k]);
      const nearRoad=feature(x+.61,z)||feature(x-.61,z)||feature(x,z+.61)||feature(x,z-.61);
      const distance=banks(x,z),shore=fade(3.6,1.1,distance);
      const tarn=fade(-49,-58,z)*fade(-87,-72,z)*fade(11,3,Math.abs(x-spine(z)));
      const odds=fade(-.01,.65,shade+.58*clump)*(.64+.46*cold)+.025+meadow*.077+shore*.43+.18*nearRoad+.447*tarn;
      const garden=x>-10.93&&x< -4.62&&z> -2.02&&z<2.43;
      if(r()<odds&&!garden&&distance>.87&&!feature(x,z)&&!feature(x+.23,z)&&!feature(x-.23,z)&&!feature(x,z+.24)&&!feature(x,z-.24)){
        if(Math.abs(x)<.66&&z> -12&&z< -6){s.quad(k,k+stride,k+stride+1,k+1);continue}
        for(const n of [k,k+stride,k+stride+1,k+1]){
          s.rgb[3*n]*=.83;s.rgb[3*n+1]*=.86;s.rgb[3*n+2]*=.89;
        }
        trees.grow([k,k+stride,k+stride+1,k+1],x,z,step,(A+B+C+D)*.25,slope,Math.max(shore,nearRoad ? .6 : 0));
        continue;
      }
    }
    s.quad(k,k+stride,k+stride+1,k+1);
  }
  const gridEnd=s.count;
  riverbed(s,land);

  trees.finish(scene,treeOrder);
  const field=s.finish(scene,mat);
  field.name='Matcha turf';
  const index=field.geometry.index;
  index.array=soilOrder.arrange(index.array,gridEnd);
}
export function plantFarms(scene,land,art){
  homesteads(scene,land);
  cropland(scene,land,art);
}
export function surroundings(scene,land,art){
  geology(scene,land,art);
  sailing(scene,land);
  roadside(scene,land);
  verges(scene,land,art);
}
// Saved cut records refer to this order on both construction paths.
// Reserve the original slot when a second worker provides the farms.
export function populate(scene,land,art,material,includeFarms=true,includeSurroundings=true){
  slopes(scene,land,art,material);
  const farmSlot=scene.children.length;
  if(includeFarms)plantFarms(scene,land,art);
  if(includeSurroundings)surroundings(scene,land,art);
  return farmSlot;
}
