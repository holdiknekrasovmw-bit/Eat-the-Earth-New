// Clip the street's actual triangles, including paint, curbs and paving
// joints. Only triangles in the path of the fork leave their original draw.
import * as T from 'three/webgpu';
import {heightAt} from './plan.js';
import {split,lining} from './scoop.js';
import {measure} from './serving.js';
import {forkful} from './forkful.js';
import {profileDepth} from './topography.js';
import {subset} from './support.js';
import {treeAt,markTreeLining} from './tree-ranges.js';
import {maskedSurface,preparedSections,visitSections} from './ray-sections.js';

const identity=new T.Matrix4();
export function worldGeometry(o){
  // The fields, foliage, river and stone already use world coordinates.
  // Keep their original buffers for reads. Each cut allocates its own
  // writable set of indices in portion(), leaving these buffers intact.
  const {attributes:a}=o.geometry;
  if(a.normal&&a.color&&a.uv&&o.matrixWorld.equals(identity))return o.geometry;
  const g=o.geometry.clone(),ix=g.index.array;
  if(!g.attributes.normal)g.computeVertexNormals();
  const count=g.attributes.position.count;
  if(!g.attributes.color)g.setAttribute('color',new T.BufferAttribute(new Float32Array(count*3).fill(1),3));
  if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(count*2),2));
  if(o.matrixWorld.determinant()<0)for(let j=0;j<ix.length;j+=3){
    const tmp=ix[j+1];ix[j+1]=ix[j+2];ix[j+2]=tmp;
  }
  return g.applyMatrix4(o.matrixWorld);
}

// Cache the projected bounds of consecutive triangles. This keeps fine
// cuts on a 200-metre road local without duplicating any vertex data.
function chunks(g){
  const a=g.attributes.position.array,ix=g.index.array,blocks=[];
  for(let start=0;start<ix.length;start+=144){
    const end=Math.min(start+144,ix.length);
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
    for(let i=start;i<end;i++){
      const k=3*ix[i],u=a[k],h=a[k+1],v=a[k+2];
      if(h<y)y=h;if(h>Y)Y=h;
      if(u<x)x=u;if(u>X)X=u;if(v<z)z=v;if(v>Z)Z=v;
    }
    blocks.push({start,end,x,y,z,X,Y,Z});
  }
  return blocks;
}
// A worker can commit an index mask before the first local scan.
function uncut(f){
  return f.world??=worldGeometry({geometry:f.original,matrixWorld:f.o.matrixWorld});
}
export function scan(f,box,write){
  const g=uncut(f),a=g.attributes.position.array,ix=g.index.array;
  const {min,max}=box;
  // World-space hills and foliage already have an ordered picking tree.
  // Skip whole branches here too. Its bounds describe the uncut surface
  // even when a previous bite has hidden some triangles in the draw index.
  const nodes=preparedSections(g);
  if(nodes)return visitSections(nodes,box,0,ix.length,visit);
  const blocks=f.chunks??=chunks(g);
  for(const b of blocks){
    if(b.x>max.x||b.X<min.x||b.y>max.y||b.Y<min.y||b.z>max.z||b.Z<min.z)continue;
    visit(b.start,b.end);
  }
  function visit(start,end){
    for(let i=start;i<end;i+=3){
      const j=3*ix[i],k=3*ix[i+1],l=3*ix[i+2];
      const x=a[j],z=a[j+2];
      if(Math.min(x,a[k],a[l])>max.x||Math.max(x,a[k],a[l])<min.x||
         Math.min(a[j+1],a[k+1],a[l+1])>max.y||Math.max(a[j+1],a[k+1],a[l+1])<min.y||
         Math.min(z,a[k+2],a[l+2])>max.z||Math.max(z,a[k+2],a[l+2])<min.z)continue;
      write(i,a,j,k,l);
    }
  }
}

// The fresh filling is prepared in a worker, so send just nine packed
// floats per triangle. The scene and its materials stay on the main thread.
export function gather(layers,tool){
  const coords=[],surfaces=[],sample=tool.box.clone();
  sample.min.y=-Infinity;sample.max.y=Infinity;
  const top=tool.box.max.y>-.5;
  for(const f of layers){
    if(!f.box.intersectsBox(sample))continue;
    if(tool.r>8){
      if(top&&f.o.visible)surfaces.push({f,offsets:null});
      continue;
    }
    const support=!f.blades&&!f.decoration;
    const offsets=[];
    if(support||top)scan(f,sample,(i,a,j,k,l)=>{
      if(top&&f.o.visible&&!f.hidden?.[i/3])offsets.push(i);
      if(!support)return;
      const x=a[j],z=a[j+2];
      const d=(a[k]-x)*(a[l+2]-z)-(a[l]-x)*(a[k+2]-z);
      if(Math.abs(d)<1e-10)return;
      coords.push(x,a[j+1],z,a[k],a[k+1],a[k+2],a[l],a[l+1],a[l+2]);
    });
    if(offsets.length)surfaces.push({f,offsets});
  }
  return {triangles:new Float32Array(coords),surfaces};
}

// The road, kerb and subgrade grids emit adjoining pairs of triangles.
// A solid rectangle on the highest level answers most of the thousands
// of height queries for a bite. Only join complete rows, with no gaps.
// Keep the triangle test (including its edge tolerance) everywhere else.
function levelRoad(p){
  let high=-Infinity;
  for(let i=0;i<p.length;i+=9){
    const h=p[i+1];
    if(p[i+4]!==h||p[i+7]!==h)return;
    high=Math.max(high,h);
  }
  let left,top,right,bottom,rowZ,end;
  for(let i=0;i<p.length;i+=9){
    if(p[i+1]!==high)continue;
    const x=p[i],z=p[i+2],X=p[i+6],Z=p[i+5];
    if(!(x<X&&z<Z&&p[i+3]===x&&p[i+8]===z&&p[i+10]===high&&
      p[i+9]===x&&p[i+11]===Z&&p[i+12]===X&&p[i+14]===Z&&p[i+15]===X&&p[i+17]===z))return;
    if(left===undefined){left=x;top=z}
    else if(x===left&&z===bottom){
      end??=right;
      if(right!==end)return;
    }else if(x!==right||z!==rowZ||Z!==bottom)return;
    right=X;bottom=Z;rowZ=z;
    i+=9;
  }
  if(end===undefined||right===end)return {x:left,z:top,X:right,Z:bottom,high};
}

export function surfaceAt(coords){
  // A fixed fine grid makes a very large driveway expensive to query.
  // Size the bins to the cut and keep very broad triangles separately.
  const count=coords.length/9;
  if(!count)return heightAt;
  const step=count<100?4:count<1200?2:1;
  const bins=new Map(),wide=[];
  const key=(x,z)=>Math.floor(x*step)+4096*Math.floor(z*step);
  const data=new Float64Array(coords.length);
  for(let i=0;i<coords.length;i+=9){
    const x=coords[i],y=coords[i+1],z=coords[i+2];
    const X=coords[i+3],Z=coords[i+5],u=coords[i+6],v=coords[i+8];
    const inv=1/((X-x)*(v-z)-(Z-z)*(u-x));
    data[i]=x;data[i+1]=y;data[i+2]=z;
    data[i+3]=(v-z)*inv;data[i+4]=(x-u)*inv;data[i+5]=(z-Z)*inv;data[i+6]=(X-x)*inv;
    data[i+7]=coords[i+4]-y;data[i+8]=coords[i+7]-y;
    const a=Math.floor(Math.min(x,X,u)*step-.001),b=Math.floor(Math.max(x,X,u)*step+.001);
    const c=Math.floor(Math.min(z,Z,v)*step-.001),d=Math.floor(Math.max(z,Z,v)*step+.001);
    if(count<=32||(b-a+1)*(d-c+1)>420){wide.push(i);continue}
    for(let t=c;t<=d;t++)for(let s=a;s<=b;s++){
      const k=s+t*4096;
      if(!bins.has(k))bins.set(k,[]);
      bins.get(k).push(i);
    }
  }
  function highest(list,x,z,value){
    if(!list)return value;
    for(let n=0;n<list.length;n++){
      const i=list[n];
      if(data[i+1]<=value&&!data[i+7]&&!data[i+8])continue;
      const a=x-data[i],b=z-data[i+2];
      const u=data[i+3]*a+data[i+4]*b;if(u<-.00005||u>1.00005)continue;
      const v=data[i+5]*a+data[i+6]*b;if(v<-.00005||u+v>1.00005)continue;
      value=Math.max(value,data[i+1]+data[i+7]*u+data[i+8]*v);
    }
    return value;
  }
  const sample=bins.size?(x,z)=>{
    let value=highest(bins.get(key(x,z)),x,z,-Infinity);
    if(wide.length)value=highest(wide,x,z,value);
    return value===-Infinity?heightAt(x,z):value;
  }:(x,z)=>{
    const value=highest(wide,x,z,-Infinity);
    return value===-Infinity?heightAt(x,z):value;
  };
  const flat=levelRoad(coords);
  if(!flat)return sample;
  const {x:x0,z:z0,X,Z,high}=flat;
  return (x,z)=>x>=x0&&x<=X&&z>=z0&&z<=Z?high:sample(x,z);
}

// Preserve exact painted edges on both parts. Paving, ground and decals
// can sit a few millimeters apart. Remove their shared footprint together,
// otherwise a lower sheet can appear as a floating island over the hole.
export function stamp(tool,surface){
  const box=tool.box.clone();
  box.min.y=-Infinity;box.max.y=Infinity;
  return {...tool,box,distance:(x,y,z)=>tool.distance(x,surface(x,z),z)};
}
export function portion(f,offsets,tool,changes){
  const g=f.world,o=f.o;
  const ix=g.index.array,arr=new Uint32Array(offsets.length*3);
  for(let k=0;k<offsets.length;k++){
    const i=offsets[k];
    arr[k*3]=ix[i];arr[k*3+1]=ix[i+1];arr[k*3+2]=ix[i+2];
  }
  const local=new T.BufferGeometry();
  local.setIndex(new T.BufferAttribute(arr,1));
  local.attributes=g.attributes;
  local.boundingBox=f.box;
  let source=local;
  if(f.treeRanges){
    // Tag just the clipped band, never a second copy of a whole forest.
    source=subset(local,arr);
    const path=new Float32Array(source.attributes.position.count),index=source.index.array;
    for(let k=0;k<offsets.length;k++){
      const owner=treeAt(f.treeRanges,offsets[k]);
      if(owner)path[index[3*k]]=path[index[3*k+1]]=path[index[3*k+2]]=-owner;
    }
    source.setAttribute('twig',new T.BufferAttribute(path,1));
  }
  const result=split(source,tool);
  if(!result.take&&!result.removed)return;
  maskLayer(f,offsets,changes);
  return result;
}
export function activeOffsets(f,tool){
  const offsets=[];
  const indices=f.o.geometry.index.array;
  scan(f,tool.box,i=>{
    if(!f.hidden?.[i/3]&&(indices[i]!==indices[i+1]||indices[i]!==indices[i+2]))offsets.push(i);
  });
  return offsets;
}

// The solid forkful already contains everything inside the stroke.
// Consume whole runs of triangles in place. Only a narrow band across
// the cut edge needs new vertices, paint or subdivision.
export function trimLayer(f,tool,changes){
  const o=f.o,{min,max}=tool.box,{r,distance}=tool;
  if(tool.finished){
    const entry=tool.finished.get(f.order);
    if(!entry)return;
    if(entry.whole){
      o.visible=false;f.consumed=true;
      changes.push(()=>{f.consumed=false;o.visible=true});
    }
    if(entry.count)maskSpans(f,entry.ranges,entry.count,changes);
    if(entry.offsets)maskLayer(f,entry.offsets,changes);
    return {rest:entry.rest,changed:true};
  }
  if(!o.visible)return;
  const margin=r*.112;
  function classify(a,b,c,d,e,h){
    const x=.5*(a+d),y=.5*(b+e),z=.5*(c+h);
    const len=Math.sqrt((d-a)**2+(e-b)**2+(h-c)**2);
    if(len>r*1.55)return 0;
    const gap=distance(x,y,z);
    if(gap>len*1.15+margin)return 1;
    if(gap<-len*1.15-margin)return -1;
    return 0;
  }
  const a=f.box.min,b=f.box.max;
  const whole=classify(a.x,a.y,a.z,b.x,b.y,b.z)||tool.boxSide?.(f.box,tool.seam);
  if(whole>0)return;
  if(whole<0){
    if(f.record){f.record.whole=true;return {changed:true}}
    o.visible=false;f.consumed=true;
    changes.push(()=>{f.consumed=false;o.visible=true});
    return {changed:true};
  }
  const g=uncut(f),p=g.attributes.position.array,ix=g.index.array;
  const blocks=f.chunks??=chunks(g),visible=o.geometry.index.array;
  const spans=[],outline=[];
  let last=-3,count=0;
  let lastX,lastY,lastZ,gap;
  function remove(start,end){
    count+=(end-start)/3;
    if(start===last)spans[spans.length-1]=end;
    else spans.push(start,end);
    last=end;
  }
  for(const q of blocks){
    if(q.x>max.x||q.X<min.x||q.y>max.y||q.Y<min.y||q.z>max.z||q.Z<min.z)continue;
    const side=classify(q.x,q.y,q.z,q.X,q.Y,q.Z);
    if(side>0)continue;
    if(side<0&&!f.hidden&&!o.regions){remove(q.start,q.end);continue}
    for(let i=q.start;i<q.end;i+=3){
      if(f.hidden?.[i/3]||visible[i]===visible[i+1]&&visible[i]===visible[i+2])continue;
      if(side<0){remove(i,i+3);continue}
      const j=ix[i]*3,k=ix[i+1]*3,l=ix[i+2]*3;
      const x=p[j],y=p[j+1],z=p[j+2];
      const x0=Math.min(x,p[k],p[l]),x1=Math.max(x,p[k],p[l]);
      if(x0>max.x||x1<min.x)continue;
      const y0=Math.min(y,p[k+1],p[l+1]),y1=Math.max(y,p[k+1],p[l+1]);
      if(y0>max.y||y1<min.y)continue;
      const z0=Math.min(z,p[k+2],p[l+2]),z1=Math.max(z,p[k+2],p[l+2]);
      if(z0>max.z||z1<min.z)continue;
      const len=Math.sqrt((x1-x0)**2+(y1-y0)**2+(z1-z0)**2);
      // Two halves of a paving quad usually share their centre, even
      // when their edge lengths differ. Sample the same brush just once.
      const cx=(x0+x1)*.5,cy=(y0+y1)*.5,cz=(z0+z1)*.5;
      if(cx!==lastX||cy!==lastY||cz!==lastZ){
        gap=distance(cx,cy,cz);
        lastX=cx;lastY=cy;lastZ=cz;
      }
      const d=gap;
      if(len<.017*r){
        if(d<0)remove(i,i+3);
      }else if(d<-len*1.12-r*.045)remove(i,i+3);
      else if(d<len*1.12+r*.045)outline.push(i);
    }
  }
  if(count)maskSpans(f,Uint32Array.from(spans),count,changes);
  const result=outline.length?portion(f,outline,tool,changes):null;
  result?.take?.dispose();
  return result||count?{rest:result?.rest,changed:true}:null;
}
export function maskSpans(f,ranges,count,changes){
  if(f.record){Object.assign(f.record,{ranges,count});return}
  const o=f.o;
  const index=ensureLayer(f),data=index.array,source=f.original.index.array;
  function apply(hide){
    for(let k=0;k<ranges.length;k+=2){
      const i=ranges[k],end=ranges[k+1];
      if(hide)data.fill(0,i,end);
      else data.set(source.subarray(i,end),i);
      f.hidden.fill(hide?1:0,i/3,end/3);
    }
    f.count+=hide?count:-count;
    o.visible=f.count!==f.hidden.length;
    index.addUpdateRange(ranges[0],ranges.at(-1)-ranges[0]);index.needsUpdate=true;
  }
  apply(true);
  changes.push(()=>{apply(false);if(!f.count)restoreLayer(f)});

}
function ensureLayer(f){
  const o=f.o,ix=f.original.index.array;
  if(!f.hidden){
    // Several curbs can share a source geometry. Own the writable indices
    // without cloning paint or normal attributes on every stroke.
    const geo=new T.BufferGeometry();
    geo.attributes={...f.original.attributes};
    geo.setIndex(f.original.index.clone());
    maskedSurface(geo,f.original);
    geo.boundingBox=f.original.boundingBox;
    geo.boundingSphere=f.original.boundingSphere;
    o.geometry=geo;
    f.hidden=new Uint8Array(ix.length/3);f.count=0;
  }
  return o.geometry.index;
}
export function maskLayer(f,offsets,changes){
  if(f.record){f.record.offsets=Uint32Array.from(offsets);return}
  const o=f.o,index=ensureLayer(f),saved=f.original.index.array;
  const changed=offsets instanceof Uint32Array?offsets:Uint32Array.from(offsets);
  function apply(hide){
    for(const i of changed){
      index.array[i]=hide?0:saved[i];
      index.array[i+1]=hide?0:saved[i+1];
      index.array[i+2]=hide?0:saved[i+2];
      f.hidden[i/3]=hide?1:0;
    }
    f.count+=changed.length*(hide?1:-1);
    o.visible=f.count!==f.hidden.length;
    const a=changed[0],b=changed.at(-1)+3;
    index.addUpdateRange(a,b-a);index.needsUpdate=true;
  }
  apply(true);
  changes.push(()=>{
    apply(false);
    if(!f.count)restoreLayer(f);
  });
}
function restoreLayer(f){
  f.o.geometry.dispose();f.o.geometry=f.original;
  f.o.visible=true;f.hidden=null;f.count=0;
}
export function resetEdges(layers){
  for(const f of layers){
    if(f.hidden)restoreLayer(f);
    if(f.consumed){f.o.visible=true;f.consumed=false}
  }
}

// A continent-sized scoop can span thousands of small holes. Bin their
// conservative influence boxes once instead of testing every earlier
// hole at every sample. Preserve the order of overlapping surfaces.
export function cutNeighborhood(tool,older){
  if(older.length<18)return ()=>older;
  const n=older.length<100?6:12,grid=new Array(n*n*n);
  const {min,max}=tool.box,scale=n/(max.x-min.x);
  const index=d=>Math.max(0,Math.min(n-1,Math.floor(d*scale)));
  for(const t of older){
    const a=t.box.min,b=t.box.max;
    const lx=index(a.x-min.x),hx=index(b.x-min.x);
    const ly=index(a.y-min.y),hy=index(b.y-min.y);
    const lz=index(a.z-min.z),hz=index(b.z-min.z);
    for(let z=lz;z<=hz;z++)for(let y=ly;y<=hy;y++){
      const row=(z*n+y)*n;
      for(let x=lx;x<=hx;x++)(grid[row+x]??=[]).push(t);
    }
  }
  const none=[];
  // Exterior lighting probes clamp to the edge bin, which includes
  // every cut extending beyond that side of the sample box.
  return (a,b,c)=>grid[(index(c-min.z)*n+index(b-min.y))*n+index(a-min.x)]||none;
}

// The same triangles and earlier cuts suffice to prepare the filling
// off the main thread. No map or scene mutation until the actual pull.
export function groundLining(tool,older,surface,step,geo,profile){
  const depth=profileDepth(geo,tool,profile,surface);
  const candidates=older.length?cutNeighborhood(tool,older):null;
  function remaining(a,b,c,d,pad){
    for(const t of candidates(a,b,c)){
      const x=a-t.o.x,y=b-t.o.y,z=c-t.o.z;
      if(x*x+y*y+z*z>t.max*t.max)continue;
      d=Math.min(d,t.distance(a,b,c)+Math.min(.021*t.r,pad));
      if(d<0)break;
    }
    return d;
  }
  // At world scale the overlapping icing conceals the joint. Recess
  // its lining by a few metres so it cannot shine through the ocean.
  const bias=Math.max(.00035,tool.r*.00015)-Math.min(5,Math.max(0,tool.r-400)*.00175);
  const seam=Math.max(.00011,tool.r*.021);
  function inside(a,b,c){
    const d=depth(a,b,c)+bias;
    return !candidates||d<=0?d:remaining(a,b,c,d,seam);
  }
  const replay=tool.params[7].restoring;
  const volume=replay??measure(tool,!candidates?depth:(x,y,z)=>{
    const d=depth(x,y,z);
    return d<=0?d:remaining(x,y,z,d,0);
  });
  const result=lining(tool,inside,step,.31,tool.box,replay!=null);
  if(result.cavity)markTreeLining(result.cavity,profile,tool,geo,surface);
  if(tool.params[7].compound&&replay==null){
    const solid=forkful(tool,inside,depth,step,profile);
    if(solid){result.peel?.dispose();result.peel=solid}
  }
  return {...result,volume};
}

// A continuous, lower sheet of soil is useful for the intact scenery.
// Once the actual frosting is lifted, that hidden sheet must never be
// carried as a second floating slab beneath the fork.
export function lifts(f,surface,tool){
  if(f.overlay)return false;
  if(f.o.earthLayer)return true;
  if(f.backing&&surface(tool.p.x,tool.p.z)>f.box.max.y+.0007)return false;
  return f.box.max.y>=tool.box.min.y||!!f.decoration;
}
export function liftSheet(g,f,surface,tool,make){
  if(!lifts(f,surface,tool)){g.dispose();return}
  const o=make(g,f.topping||f.mat);
  o.renderOrder=f.o.renderOrder;
}
// Advance only the mask of a worker's private road copy. The renderer
// checks the exact sequence of original triangles again before applying it.
export function paveAhead(f,candidates,brush){
  const offsets=candidates.filter(i=>!f.hidden[i/3]);
  if(!offsets.length)return;
  f.record={};
  const result=portion(f,offsets,brush,[]);
  if(!result)return;
  for(const i of offsets)f.hidden[i/3]=1;
  return {offsets:f.record.offsets,rest:result.rest};
}

function matchedPortion(f,offsets,brush,changes,coating){
  const hit=coating?.get(f.o);
  if(hit===null)return;
  if(hit&&offsets.length===hit.offsets.length&&offsets.every((v,i)=>hit.offsets[i]===v)){
    maskLayer(f,offsets,changes);
    return hit;
  }
  return portion(f,offsets,brush,changes);
}

export function streetSkin(f){
  if(f.mat.isNodeMaterial&&!f.mat.userData.staticIcing){
    f.topping??=f.mat.userData.staticSkin||new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,color:f.mat.color});
  }
  return f.mat.userData.staticSkin?f.mat:f.topping||f.mat;
}

export function crust(surfaces,tool,surface,make,changes,coating){
  // An earlier cut can own the entire visible lawn or paving triangle.
  // Ground.take still needs this projection to cut its surviving sheet,
  // even when all the original triangles in this footprint are masked.
  const projected=stamp(tool,surface);
  for(const {f,offsets} of surfaces){
    const brush=f.edge||tool.r>8?tool:projected;
    const result=tool.closed?trimLayer(f,brush,changes):matchedPortion(f,offsets||activeOffsets(f,brush),brush,changes,coating);
    if(!result)continue;
    let {rest,take}=result;
    const mat=streetSkin(f);
    if(rest)make(rest,mat,f);
    if(take)liftSheet(take,f,surface,tool,make);
  }
  return projected;
}
