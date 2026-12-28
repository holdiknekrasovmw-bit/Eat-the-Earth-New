// At town scale a bite can cross thousands of overlapping walls, blades
// of grass and roof tiles. Build a closed piece of sponge from the same
// clipped solid as the cavity. Tiny scraps are crumbs, never sheets of
// geometry hanging beside the tines.
import * as T from 'three/webgpu';
import {V,Surface,fade,clamp,mix} from './lib.js';
import {scatter} from './scoop.js';

const N=48,W=N+1,H=W*W,offsets=[0,1,W,W+1,H,H+1,H+W,H+W+1];
const edges=[];
for(let i=0;i<8;i++)for(let k=0;k<3;k++)if(!(i&(1<<k)))edges.push([i,i|(1<<k),k]);
// The ray records a more precise surface sample than the coarse mesh
// used for a wide bite. Constrain the nearest face to that sample. The
// correction falls to zero within a few cells and is made once, before
// calculating normals, binding crumbs, or testing the physical tines.
function preserveContact(s,point,spacing){
  const face=new T.Triangle(),q=V(),pin=V();
  let best=(1.42*spacing)**2;
  const {pos,idx}=s;
  for(let i=0;i<idx.length;i+=3){
    const j=3*idx[i];
    if(Math.abs(pos[j]-point.x)>4*spacing||
       Math.abs(pos[j+1]-point.y)>4*spacing||
       Math.abs(pos[j+2]-point.z)>4*spacing)continue;
    face.a.fromArray(pos,j);
    face.b.fromArray(pos,3*idx[i+1]);
    face.c.fromArray(pos,3*idx[i+2]);
    face.closestPointToPoint(point,q);
    const d=q.distanceToSquared(point);
    if(d<best){pin.copy(q);best=d}
  }
  if(best===(1.42*spacing)**2||best<spacing*spacing*1e-9)return;
  const push=V().subVectors(point,pin);
  for(let i=0;i<pos.length;i+=3){
    q.fromArray(pos,i);
    const k=fade(4.74,2.46,q.distanceTo(pin)/spacing);
    if(k)q.addScaledVector(push,k).toArray(pos,i);
  }
}
export function forkful(tool,inside,depth,step,profile){
  const {r,o}=tool;
  // Follow the prongs with the sampling grid. A deep cut should have
  // just as many samples across the fork as the shallow original.
  const edge=1.715*r,delta=2*edge/N;
  const pl=(tool.plunge||1)-1,norm=tool.n;
  const amount=(x,y,z)=>pl*((x-o.x)*norm.x+(y-o.y)*norm.y+(z-o.z)*norm.z);
  const x0=o.x-edge,y0=o.y-edge,z0=o.z-edge;
  const values=new Float32Array(W*H),names=new Int32Array(W*H);
  const radius2=edge*edge;
  values.fill(-delta);names.fill(-1);
  let count=0;
  for(let k=1;k<N;k++){
    const z=z0+delta*k;
    for(let j=1;j<N;j++){
      const y=y0+delta*j,d2=(y-o.y)**2+(z-o.z)**2;
      if(d2>radius2)continue;
      const t=j*W+k*H;
      for(let i=1;i<N;i++){
        const x=x0+delta*i;
        if(d2+(x-o.x)**2>radius2)continue;
        const a=amount(x,y,z),tx=x+a*norm.x,ty=y+a*norm.y,tz=z+a*norm.z;
        const d=-tool.distance(tx,ty,tz);
        if(d<-delta*1.7)continue;
        const h=Math.min(inside(tx,ty,tz),d);
        values[t+i]=h;
        if(h>0)count++;
      }
    }
  }
  if(count<5)return null;
  const s=new Surface(),glaze=[];
  const sample=new Float32Array(8);
  const parents=[];
  function root(v){
    while(parents[v]!==v){parents[v]=parents[parents[v]];v=parents[v]}
    return v;
  }
  function quad(a,b,c,d,flip){
    if(a<0||b<0||c<0||d<0)return;
    const p=root(a);parents[root(b)]=parents[root(c)]=parents[root(d)]=p;
    if(flip)s.quad(a,d,c,b);
    else s.quad(a,b,c,d);
  }
  // One dual vertex per crossed cell. Adjacent voxels share it on
  // all three axes, so the exposed cream and the icing cannot pull apart.
  for(let k=0;k<N;k++)for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const id=i+W*j+H*k;
    let mask=0;
    for(let a=0;a<8;a++){
      const d=sample[a]=values[id+offsets[a]];
      if(d>0)mask|=1<<a;
    }
    if(!mask||mask===255)continue;
    let u=0,v=0,w=0,total=0;
    for(let a=0;a<12;a++){
      const [p,q,axis]=edges[a],da=sample[p],db=sample[q];
      if((da>0)===(db>0))continue;
      const t=da/(da-db);
      u+=axis===0?t:p&1;v+=axis===1?t:(p>>1)&1;w+=axis===2?t:(p>>2)&1;
      total++;
    }
    const tx=x0+(i+u/total)*delta,ty=y0+(j+v/total)*delta,tz=z0+(k+w/total)*delta;
    const amt=amount(tx,ty,tz),x=tx+amt*norm.x,y=ty+amt*norm.y,z=tz+amt*norm.z;
    const l=names[id]=s.vert(x,y,z,1/step,.31,.99);
    parents.push(l);
    const above=sample[0]<=0;
    if(above!==(sample[1]<=0))quad(l,names[id-W],names[id-W-H],names[id-H],above);
    if(above!==(sample[2]<=0))quad(l,names[id-H],names[id-H-1],names[id-1],above);
    if(above!==(sample[4]<=0))quad(l,names[id-1],names[id-1-W],names[id-W],above);
    const outside=depth(x,y,z);
    const cover=fade(.071,-.011,(outside+tool.distance(x,y,z))/r)*fade(.135,.037,outside/r);
    let red=-1,green=-1,blue=-1;
    if(profile?.tints&&cover>.001){
      const {x:X,z:Z,scale,tints,n}=profile,a=x-o.x,b=y-o.y,c=z-o.z;
      const p=Math.round((a*X[0]+b*X[1]+c*X[2])*scale+n/2);
      const q=Math.round((a*Z[0]+b*Z[1]+c*Z[2])*scale+n/2);
      const h=(p+q*(n+1))*3;
      if(tints[h]>=0){
        red=tints[h];green=tints[h+1];blue=tints[h+2];
      }
    }
    glaze.push(red,green,blue,cover);
  }
  if(!s.idx.length)return null;
  // A ray can hit a few leaves well above the surface that holds most
  // of the cut. Prefer the point of contact unless another connected
  // piece accounts for substantially more of the cake.
  const spacing=delta*(1+pl*.55);
  const distances=new Float64Array(parents.length);
  distances.fill(Infinity);
  let seed=0,components=0,patch=spacing;
  const {pos,idx}=s;
  for(let i=0;i<parents.length;i++){
    const k=parents[i]=root(i),j=3*i;
    if(distances[k]===Infinity)components++;
    const cost=(pos[j]-tool.p.x)**2+(pos[j+1]-tool.p.y)**2+(pos[j+2]-tool.p.z)**2;
    if(cost<distances[k])distances[k]=cost;
    if(distances[k]<distances[seed])seed=k;
  }
  if(components>1){
    // Six times each enclosed volume, from the signed XZ projection
    // of the existing triangles. Work relative to the cut at Earth scale.
    // No extra terrain queries, even over a long history of older cuts.
    const volumes=new Float64Array(parents.length);
    for(let i=0;i<idx.length;i+=3){
      const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2];
      const area=(pos[b]-pos[a])*(pos[c+2]-pos[a+2])-(pos[c]-pos[a])*(pos[b+2]-pos[a+2]);
      volumes[parents[idx[i]]]+=area*(pos[a+1]+pos[b+1]+pos[c+1]-3*o.y);
    }
    const hit=seed;
    let best=Math.max(4*Math.abs(volumes[hit]),6*spacing**3);
    for(let k=0;k<volumes.length;k++){
      if(!volumes[k])continue;
      // Distance breaks ties continuously rather than cutting off the
      // main piece at a fixed number of cells below a roof or tree.
      const score=Math.abs(volumes[k])/(1+3*distances[k]/(r*r));
      if(score>best){best=score;seed=k}
    }
    if(seed!==hit)patch=Math.max(spacing,Math.sqrt(distances[seed])*.82);
  }
  const out=new Surface(),mapping=new Map(),paint=[];
  function vertex(i){
    if(mapping.has(i))return mapping.get(i);
    const k=i*3,v=out.vert(s.pos[k],s.pos[k+1],s.pos[k+2],1/step,.31,.99);
    paint.push(glaze[4*i],glaze[4*i+1],glaze[4*i+2],glaze[4*i+3]);
    mapping.set(i,v);return v;
  }
  for(let i=0;i<s.idx.length;i+=3){
    const a=s.idx[i];
    if(parents[a]===seed)out.tri(vertex(a),vertex(s.idx[i+1]),vertex(s.idx[i+2]));
  }
  if(out.idx.length<30)return null;
  preserveContact(out,tool.p,patch);
  const g=out.geometry();
  scatter(g,tool,8561,r);
  const color=new Float32Array(g.attributes.position.count*4);
  color.set(paint);
  g.setAttribute('glaze',new T.BufferAttribute(color,4));
  return g;
}
