import {Matrix3,Sphere,StaticDrawUsage,Vector3} from 'three/webgpu';

// A street and its cuts are thousands of small meshes. With five buffers
// each, most of a frame goes into switching between them, not into drawing.
// Keep the vertices of everything that stands still side by side in a few
// large GPU buffers. The meshes stay the only copy in memory: picking,
// cutting and Undo keep working on them, and only the bytes that they
// change are sent again.
//
// A page is divided into windows. All triangles in a window count their
// vertices from its start, as far as a short index can reach, so pieces that
// lie next to each other there can be drawn as one. A material that grows
// large gets windows to itself, and the others share.
export const keys=['position','normal','color','uv'];
const sizes=[3,3,3,2];
export const windowVertices=1<<16,windowIndices=6<<16;
const windows=16,pageVertices=windows*windowVertices;
export const pageIndices=windows*windowIndices;
// The highest short index means something else to a GPU. Never reach it.
const reach=windowVertices-1,large=windowVertices/2;
const VERTEX=32,INDEX=16,COPY_DST=8;

// First fit over one buffer. Neighbouring gaps always join up again.
export class Gaps{
  constructor(size){this.list=[{at:0,size}]}
  take(n){
    for(let i=0;i<this.list.length;i++){
      const gap=this.list[i];
      if(gap.size<n)continue;
      const at=gap.at;
      gap.at+=n;gap.size-=n;
      if(!gap.size)this.list.splice(i,1);
      return at;
    }
    return -1;
  }
  give(at,size){
    const {list}=this;
    let l=0,r=list.length;
    while(l<r){const i=l+r>>1;if(list[i].at<at)l=i+1;else r=i}
    const before=list[l-1],after=list[l];
    const joins=before&&before.at+before.size===at,meets=after&&at+size===after.at;
    if(joins&&meets){before.size+=size+after.size;list.splice(l,1)}
    else if(joins)before.size+=size;
    else if(meets){after.at=at;after.size+=size}
    else list.splice(l,0,{at,size});
  }
}

// The one vertex layout shared by the street, the props and every cut.
export function sharedLayout(g){
  const p=g.attributes.position,ix=g.index;
  if(!p||!ix||!(ix.array instanceof Uint16Array)||ix.usage!==StaticDrawUsage||
     !ix.count||ix.count%3||ix.count>windowIndices||p.count>reach||g.groups.length||
     g.isInstancedBufferGeometry||g.morphAttributes.position||g.indirect)return false;
  let n=0;
  for(const k in g.attributes)n++;
  return n===4&&keys.every((k,i)=>{
    const a=g.attributes[k];
    return a&&a.itemSize===sizes[i]&&a.count===p.count&&a.array instanceof Float32Array&&
      !a.normalized&&!a.isInterleavedBufferAttribute&&a.usage===StaticDrawUsage;
  });
}

const total=g=>{
  const a=g.attributes;
  return g.index.version+a.position.version+a.normal.version+a.color.version+a.uv.version;
};
export const weight=g=>g.attributes.position.count*44+g.index.count*2;

const turned=new Matrix3(),point=new Vector3(),ball=new Sphere();
let scratch=new Float32Array(0),order=new Uint16Array(0);
const room=n=>scratch.length<n?scratch=new Float32Array(Math.ceil(n*1.5)):scratch;
const slots=n=>order.length<n?order=new Uint16Array(Math.ceil(n*1.5/2)*2):order;
// Whole triangles, and an index write starts and ends on four bytes.
const even=n=>n+(n&1)*3;

export class SharedBuffers{
  constructor(backend){
    this.backend=backend;this.device=backend.device;
    this.pages=[];this.parts=new Set();
    this.free=[];this.shared=[];this.idle=[];this.retired=new Set();
  }
  page(){
    const {device}=this,made={id:this.pages.length};
    made.buffers=keys.map((k,i)=>device.createBuffer({label:'Still '+k,size:pageVertices*sizes[i]*4,usage:VERTEX|COPY_DST}));
    made.index=device.createBuffer({label:'Still triangles',size:pageIndices*2,usage:INDEX|COPY_DST});
    this.pages.push(made);
    for(let i=windows;i--;)this.free.push({page:made,base:i*windowVertices,first:i*windowIndices,
      vertices:new Gaps(reach),indices:new Gaps(windowIndices),used:0,list:null});
  }
  // The latest window first, so that what comes in together stays together.
  settle(part){
    const {vertices:n,room:triangles,shelf}=part,list=shelf.windows??this.shared;
    let at=-1,first=-1,w;
    for(let i=list.length;i--;){
      w=list[i];
      at=w.vertices.take(n);
      if(at<0)continue;
      first=w.indices.take(triangles);
      if(first>=0)break;
      w.vertices.give(at,n);at=-1;
    }
    if(at<0){
      if(!this.free.length)this.page();
      w=this.free.pop();w.list=list;list.push(w);
      at=w.vertices.take(n);first=w.indices.take(triangles);
    }
    w.used++;
    part.window=w;part.page=w.page;part.base=w.base;
    part.at=at;part.first=w.first+first;
  }
  // A pass that has been recorded but not sent may still read this space.
  // Leave it alone until the next frame.
  leave({window,at,vertices,first,room:triangles}){
    this.idle.push({window,at,vertices,first:first-window.first,triangles});
  }
  tidy(){
    for(const {window:w,at,vertices,first,triangles} of this.idle){
      w.vertices.give(at,vertices);w.indices.give(first,triangles);
      if(--w.used)continue;
      w.list.splice(w.list.indexOf(w),1);w.list=null;
      this.free.push(w);
    }
    this.idle.length=0;
    // A prop can lose its last cut, then receive another in the same
    // frame. Retire only empty draws, after the GPU pass has finished.
    for(const shelf of this.retired)if(!shelf.vertices){
      const i=shelf.list.indexOf(shelf);
      if(i!==-1)shelf.list.splice(i,1);
      shelf.mesh.dispose();
    }
    this.retired.clear();
  }
  // The matrix tracks placement and transforms the bounds. For a local
  // shelf the draw applies it, so positions, normals and winding stay
  // in the model frame. Other shelves bake it into the vertex buffers.
  // A piece that may yet be knocked over keeps the upload of its own.
  add(mesh,placed,own,shelf){
    const g=mesh.geometry,n=g.attributes.position.count,count=g.index.count;
    // Drop the separate upload, if an earlier pass has already made one.
    if(!own&&this.uploaded(g.index)){g.dispose();mesh.dispose()}
    const part={mesh,geometry:g,window:null,page:null,base:0,at:0,first:0,count,vertices:n,room:even(count),
      matrix:placed?mesh.matrixWorld.clone():null,mirrored:!!placed&&!shelf.local&&mesh.matrixWorld.determinant()<0,
      index:g.index,sources:keys.map(k=>g.attributes[k]),
      indexVersion:-1,versions:[-1,-1,-1,-1],total:-1,
      x:0,y:0,z:0,radius:0,shelf,release:null};
    part.release=()=>this.drop(part);
    g.addEventListener('dispose',part.release);
    mesh.addEventListener('dispose',part.release);
    this.parts.add(part);
    mesh.still=part;
    this.settle(part);
    this.refresh(part);
    shelf.vertices+=n;
    if(!shelf.windows&&shelf.vertices>large){
      shelf.windows=[];
      for(const p of this.parts)if(p.shelf===shelf)this.move(p);
    }
    return part;
  }
  move(part){
    this.leave(part);
    this.settle(part);
    part.versions.fill(-1);part.indexVersion=-1;
    this.refresh(part);
  }
  drop(part){
    if(!this.parts.delete(part))return;
    const {mesh,geometry,shelf}=part;
    geometry.removeEventListener('dispose',part.release);
    mesh.removeEventListener('dispose',part.release);
    this.leave(part);
    shelf.vertices-=part.vertices;
    if(shelf.local&&!shelf.vertices)this.retired.add(shelf);
    if(mesh.still===part)mesh.still=undefined;
  }
  // The same buffers, attribute by attribute, that this part was made from.
  holds(part,g){
    const {sources}=part,a=g.attributes;
    return part.geometry===g&&part.index===g.index&&part.count===g.index.count&&
      sources[0]===a.position&&sources[1]===a.normal&&sources[2]===a.color&&sources[3]===a.uv;
  }
  current(part){return part.total===total(part.geometry)}
  refresh(part){
    const {geometry:g,page,matrix,sources,versions}=part,{queue}=this.device,start=part.base+part.at;
    for(let i=0;i<4;i++){
      const a=sources[i];
      if(versions[i]===a.version)continue;
      versions[i]=a.version;
      const size=sizes[i];
      let {array}=a;
      if(matrix&&!part.shelf.local&&i<2){
        array=room(array.length);
        const m=i?turned.getNormalMatrix(matrix).elements:matrix.elements,s=a.array;
        const [xx,xy,xz]=m,k=i?3:4;
        const yx=m[k],yy=m[k+1],yz=m[k+2],zx=m[2*k],zy=m[2*k+1],zz=m[2*k+2];
        const tx=i?0:m[12],ty=i?0:m[13],tz=i?0:m[14];
        for(let j=0;j<s.length;j+=3){
          const x=s[j],y=s[j+1],z=s[j+2];
          array[j]=xx*x+yx*y+zx*z+tx;
          array[j+1]=xy*x+yy*y+zy*z+ty;
          array[j+2]=xz*x+yz*y+zz*z+tz;
        }
      }
      queue.writeBuffer(page.buffers[i],start*size*4,array,0,part.vertices*size);
      this.spent(a);
    }
    if(part.indexVersion!==part.index.version){
      part.indexVersion=part.index.version;
      this.triangles(part);
      this.spent(part.index);
    }
    part.total=total(g);
    if(!g.boundingSphere)g.computeBoundingSphere();
    ball.copy(g.boundingSphere);
    if(matrix)ball.applyMatrix4(matrix);
    point.copy(ball.center);
    part.x=point.x;part.y=point.y;part.z=point.z;part.radius=ball.radius;
  }
  triangles(part){
    const {page,first,count,room:size,mirrored,at}=part,from=part.index.array,array=slots(size);
    // A mirror image turns every face inside out. Turn it back here,
    // once, instead of keeping a second state for it on the GPU.
    const b=mirrored?2:1,c=3-b;
    for(let i=0;i<count;i+=3){
      array[i]=from[i]+at;array[i+1]=from[i+b]+at;array[i+2]=from[i+c]+at;
    }
    // One point three times over covers nothing.
    array.fill(at,count,size);
    this.device.queue.writeBuffer(page.index,first*2,array,0,size);
  }
  uploaded(a){return !!this.backend.has(a)&&this.backend.get(a).buffer!==undefined}
  // Nobody else will read these ranges unless Three has its own copy.
  spent(a){if(a.updateRanges.length&&!this.uploaded(a))a.clearUpdateRanges()}
  get bytes(){return this.pages.length*(pageVertices*44+pageIndices*2)}
}
