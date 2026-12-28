import * as T from 'three/webgpu';
import {V} from './lib.js';

// The structural grid is several centimetres across. A strip of icing
// can lose its last connection entirely inside one structural cell.
// Weld the cut faces to the actual painted triangles at crumb scale, in
// a small window around the cut. A path out of the window is support.
// Work on each structural part separately so a severed post still falls.
// Use a sparse table so the resolution stays finer than a millimetre
// even on a deep cut. Cells only exist on the rendered surface.
const neighbors=[];
for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
  const d=i+(j<<10)+(k<<20);
  if(d)neighbors.push(d);
}
export function subset(g,faces){
  const total=g.attributes.position.count;
  const used=new Uint32Array(Math.min(faces.length,total));
  // A single flake coming loose can leave hundreds of thousands of
  // painted triangles on the parent. Remap in one pass in face order.
  let index=used.length>=65535?new Uint32Array(faces.length):new Uint16Array(faces.length);
  let size=0;
  // One tree in a valley draw can use a few hundred of a million
  // vertices. Keep those remaps proportional to the affected patch.
  if(total>24000&&faces.length*16<total){
    const ids=new Map();
    for(let j=0;j<faces.length;j++){
      const i=faces[j];
      let id=ids.get(i);
      if(id===undefined){id=size;ids.set(i,id);used[size++]=i}
      index[j]=id;
    }
  }else{
    const ids=new Uint32Array(total);
    for(let j=0;j<faces.length;j++){
      const i=faces[j];
      if(!ids[i]){used[size]=i;ids[i]=++size}
      index[j]=ids[i]-1;
    }
  }
  const out=new T.BufferGeometry();
  if(size<65535&&index instanceof Uint32Array)index=new Uint16Array(index);
  out.setIndex(new T.BufferAttribute(index,1));
  for(const [key,a] of Object.entries(g.attributes)){
    const n=a.itemSize,attr=new Float32Array(n*size),src=a.array;
    if(n===3)for(let i=0;i<size;i++){
      const p=i*3,q=used[i]*3;
      attr[p]=src[q];attr[p+1]=src[q+1];attr[p+2]=src[q+2];
    }else if(n===2)for(let i=0;i<size;i++){
      const p=i*2,q=used[i]*2;
      attr[p]=src[q];attr[p+1]=src[q+1];
    }else for(let i=0;i<size;i++){
      const p=i*n,q=used[i]*n;
      for(let j=0;j<n;j++)attr[p+j]=src[q+j];
    }
    out.setAttribute(key,new T.BufferAttribute(attr,n));
  }
  return out;
}

// Store the vacated region of each broken-off piece. Opposing planes
// keep this much tighter than a world-aligned box. They stay in local
// space so rotating the parent or undoing a stroke preserves the gaps.
const directions=[[1,0,0],[0,1,0],[0,0,1]];
for(const s of [-1,1]){
  directions.push([1,s,0],[1,0,s],[0,1,s]);
  for(const t of [-1,1])directions.push([1,s,t]);
}
export function missing(piece){
  const limits=new Float32Array(2*directions.length).fill(-Infinity);
  for(const mesh of piece.root.children){
    const a=mesh.geometry.attributes.position.array;
    for(let j=0;j<directions.length;j++){
      const [dx,dy,dz]=directions[j];
      let top=-Infinity,bottom=Infinity;
      for(let i=0;i<a.length;i+=3){
        const d=a[i]*dx+a[i+1]*dy+a[i+2]*dz;
        if(d>top)top=d;if(d<bottom)bottom=d;
      }
      limits[2*j]=Math.max(limits[2*j],top);
      limits[2*j+1]=Math.max(limits[2*j+1],-bottom);
    }
  }
  return limits;
}
export function nearbyGaps(gaps,{min:a,max:b}){
  return gaps?.filter(s=>s[0]>=a.x&&-s[1]<=b.x&&s[2]>=a.y&&-s[3]<=b.y&&s[4]>=a.z&&-s[5]<=b.z)||[];
}
export function inGap(s,x,y,z){
  if(x>s[0]||x< -s[1]||y>s[2]||y< -s[3]||z>s[4]||z< -s[5])return false;
  for(let j=3;j<directions.length;j++){
    const axis=directions[j],d=axis[0]*x+axis[1]*y+axis[2]*z;
    if(d>s[2*j]||-d>s[2*j+1])return false;
  }
  return true;
}

// An inset detail (a hub cap, bolt, window frame, etc.) can sit across
// a larger triangle without sharing a single vertex with that panel.
// Test the surviving painted faces at those contacts. Only index the
// suspect pieces and only in this bite's neighborhood.
function joinTrim(data,area,find,join,r,timber,n){
  const outer=data.filter(q=>!q.mesh.material.filling);
  // A giant fork can enclose the whole structure. In that case no vertex
  // touches the outer boundary, so label 1 is empty. Leave the largest
  // component out of the index and query it against the smaller ones.
  // Every pair still gets tested, with no triangle / self comparisons.
  const sizes=new Int32Array(n);
  let anchor=0,biggest=0,total=0,groups=0;
  for(const {ix,labels} of outer){
    for(let j=0;j<ix.length;j+=3){
      const key=find(labels[ix[j]]),size=++sizes[key];
      if(size===1)groups++;
      total++;
      if(size>biggest){anchor=key;biggest=size}
    }
  }
  if(groups<2)return;
  const buckets=new Map(),a=new T.Triangle(),box=new T.Box3(),point=V(),ray=new T.Ray();
  const contacts=new T.Box3();
  // The fasteners on a picket bridge the 2.5 mm reveal between its
  // face and the back rail. Keep that joint below the gap between boards.
  const tolerance=timber&&!timber.solid&&!timber.ranch?Math.max(.0026,r*.0025):r*.0025;
  const epsilon=tolerance*tolerance,lo=area.min;
  const width=area.getSize(V()),bins=Math.min(56,Math.max(14,Math.ceil(Math.sqrt(total/16))));
  const step=Math.max(width.x,width.y,width.z,1e-6)/bins;
  function touches(p,q,face){
    if(face.closestPointToPoint(p,point).distanceToSquared(p)<=epsilon)return true;
    ray.origin.copy(p);ray.direction.subVectors(q,p);
    return !!ray.intersectTriangle(face.a,face.b,face.c,false,point)&&
      point.distanceToSquared(p)<=ray.direction.lengthSq()+epsilon;
  }
  const intersects=(s,t)=>touches(s.a,s.b,t)||touches(s.b,s.c,t)||touches(s.c,s.a,t);
  let stamp=0;
  function scan(indexing){
    // The remaining suspect is often just a millimetre-wide strip.
    // Its expanded faces bound every possible contact. Avoid walking
    // bins across a whole roof full of fine triangles to find it.
    const {min:low,max:high}=indexing?area:contacts.intersect(area);
    for(const {a:pos,ix,labels} of outer){
      for(let j=0;j<ix.length;j+=3){
        const key=find(labels[ix[j]]);
        if(indexing&&key===anchor)continue;
        const u=3*ix[j],v=3*ix[j+1],w=3*ix[j+2];
        // Reject triangles wholly beyond one wall before materializing
        // their vectors. A long roof still includes every distant tile.
        if(Math.min(pos[u],pos[v],pos[w])>high.x||Math.max(pos[u],pos[v],pos[w])<low.x||
            Math.min(pos[u+1],pos[v+1],pos[w+1])>high.y||Math.max(pos[u+1],pos[v+1],pos[w+1])<low.y||
            Math.min(pos[u+2],pos[v+2],pos[w+2])>high.z||Math.max(pos[u+2],pos[v+2],pos[w+2])<low.z)continue;
        a.a.fromArray(pos,u);a.b.fromArray(pos,v);a.c.fromArray(pos,w);
        box.min.copy(a.a).min(a.b).min(a.c);
        box.max.copy(a.a).max(a.b).max(a.c);
        if(indexing)contacts.union(box.expandByScalar(tolerance));
        const cell=indexing?{face:a.clone(),box:box.clone(),seen:0}:null;
        // A single wall triangle may otherwise probe every bin even
        // though the indexed faces collectively fit in one corner.
        const x0=Math.floor((Math.max(box.min.x,low.x)-lo.x)/step);
        const y0=Math.floor((Math.max(box.min.y,low.y)-lo.y)/step);
        const z0=Math.floor((Math.max(box.min.z,low.z)-lo.z)/step);
        const x1=Math.floor((Math.min(box.max.x,high.x)-lo.x)/step);
        const y1=Math.floor((Math.min(box.max.y,high.y)-lo.y)/step);
        const z1=Math.floor((Math.min(box.max.z,high.z)-lo.z)/step);
        stamp++;
        for(let z=z0;z<=z1;z++)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
          const id=x+(y<<6)+(z<<12);
          let bin=buckets.get(id);
          if(indexing){
            if(!bin)buckets.set(id,bin=new Map());
            let list=bin.get(key);
            if(!list)bin.set(key,list=[]);
            list.push(cell);continue;
          }
          if(!bin)continue;
          // Once two props touch, skip their entire list in subsequent
          // cells. A wheel spoke can have thousands of nearby triangles.
          for(const [other,list] of bin){
            if(find(other)===find(key))continue;
            for(const ref of list){
              if(ref.seen===stamp)continue;
              ref.seen=stamp;
              if(!ref.box.intersectsBox(box))continue;
              if(intersects(a,ref.face)||intersects(ref.face,a)){
                join(key,other);
                if(--groups===1)return;
                break;
              }
            }
          }
        }
      }
    }
  }
  scan(true);
  if(buckets.size)scan(false);
}


export function supportWindow(tool){
  const {o,r}=tool,span=2.86*r;
  return new T.Box3().setFromCenterAndSize(o,V(span*2,span*2,span*2));
}
export function loosen(p,tool){
  const {r}=tool,area=supportWindow(tool);
  const partial=!area.containsBox(p.bounds);
  area.intersect(p.bounds.clone().expandByScalar(r*.14));
  const lo=area.min,hi=area.max;
  if(area.isEmpty())return [];
  // A gap as thin as a millimetre is visible against the sky. Limit the
  // maximum separation of adjacent samples to about that much, keeping
  // the window below 900 cells per 10-bit axis.
  const unit=.0064*r;
  const data=[];
  let count=2;
  for(const mesh of p.root.children){
    const g=mesh.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    if(g.boundingBox.intersectsBox(area)){
      const a=g.attributes.position;
      data.push({mesh,g,a:a.array,ix:g.index.array,labels:new Int32Array(a.count)});
      count+=a.count;
    }
  }
  // The outside boundary has a permanent, common label 1. Mesh indices
  // may repeat at UV seams or change completely at a material boundary.
  const parent=new Int32Array(count),at=new Int32Array(count);
  const bits=Math.ceil(Math.log2(2*count)),mask=(1<<bits)-1,slots=new Int32Array(mask+1);
  function bucket(code){
    let j=Math.imul(code,0x9e3779b1) >>> (32-bits);
    while(slots[j]&&at[slots[j]]!==code)j=(j+1)&mask;
    return j;
  }
  parent[1]=1;
  function find(i){
    while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}
    return i;
  }
  function join(a,b){
    if(a===b)return;
    a=find(a);b=find(b);
    if(a<b)parent[b]=a;
    else if(b<a)parent[a]=b;
  }
  let n=2;
  for(const {a,ix,labels} of data){
    for(let j=0;j<labels.length;j++){
      const x=a[3*j],y=a[3*j+1],z=a[3*j+2];
      if(x<lo.x||x>hi.x||y<lo.y||y>hi.y||z<lo.z||z>hi.z){labels[j]=1;continue}
      const cell=(Math.floor((x-lo.x)/unit)+2)+((Math.floor((y-lo.y)/unit)+2)<<10)+((Math.floor((z-lo.z)/unit)+2)<<20);
      const k=bucket(cell);
      let id=slots[k];
      if(!id){id=slots[k]=n++;parent[id]=id;at[id]=cell}
      labels[j]=id;
    }
    for(let k=0;k<ix.length;k+=3){
      const j=labels[ix[k]];
      join(j,labels[ix[k+1]]);join(j,labels[ix[k+2]]);
    }
  }
  let separate=false;
  for(let j=2;j<n;j++){
    if(find(j)===1)continue;
    const a=at[j];
    for(let k=0;k<26;k++){
      const b=slots[bucket(a+neighbors[k])];
      if(b)join(j,b);
    }
    if(find(j)!==1)separate=true;
  }
  // Everything connects to the permanent boundary. There is no
  // remaining candidate for the more expensive trim contact pass.
  if(!separate)return [];
  joinTrim(data,area,find,join,r,p.tag?.timber,n);
  let largest=0;
  const weight=new Int32Array(n);
  for(let j=2;j<n;j++){
    const key=parent[j]=find(j);
    if(++weight[key]>weight[largest])largest=key;
  }
  if(n===2||weight[1]===n-2)return [];
  const keep=partial?1:largest;
  const fragments=new Map();
  for(const {mesh,g,ix,labels} of data){
    const drops=new Map();
    let retained=null,used=0;
    for(let k=0;k<ix.length;k+=3){
      const key=parent[labels[ix[k]]];
      if(key===1||key===keep){
        if(retained){retained[used++]=ix[k];retained[used++]=ix[k+1];retained[used++]=ix[k+2]}
        continue;
      }
      if(!retained){
        retained=new ix.constructor(ix.length);
        retained.set(ix.subarray(0,k));
        used=k;
      }
      // Flecks smaller than the visible crumb particles use the existing
      // particle spray. Larger fragments retain their own paint and layers.
      if(weight[key]<5)continue;
      let out=drops.get(key);if(!out)drops.set(key,out=[]);
      out.push(ix[k],ix[k+1],ix[k+2]);
    }
    if(!retained)continue;
    if(used)mesh.geometry=subset(g,retained.subarray(0,used));
    else mesh.removeFromParent();
    for(const [key,indices] of drops){
      let piece=fragments.get(key);
      if(!piece){
        piece={root:new T.Group(),bounds:new T.Box3()};
        fragments.set(key,piece);
      }
      const geom=subset(g,indices);
      geom.computeBoundingBox();
      piece.bounds.union(geom.boundingBox);
      const m=new T.Mesh(geom,mesh.material);
      m.receiveShadow=m.castShadow=true;m.renderOrder=mesh.renderOrder;m.layers.enable(1);
      piece.root.add(m);
    }
  }
  return [...fragments.values()].filter(chunk=>{
    chunk.size=chunk.bounds.getSize(V());chunk.center=chunk.bounds.getCenter(V());
    return chunk.size.length()>.064*r;
  }).sort((a,b)=>b.size.lengthSq()-a.size.lengthSq());
}
