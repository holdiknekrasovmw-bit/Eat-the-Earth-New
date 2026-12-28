import {BufferGeometry,BufferAttribute} from 'three/webgpu';

// An old cavity can have finer sampling than the entire tool that lifts
// it. The full surface stays in the world, the cut solver and Undo. Only
// the moving copy uses a vertex grid in the new tool's local units.
export function liftedMesh(g,origin,pitch){
  const attrs=g.attributes,pos=attrs.position.array,normal=attrs.normal.array;
  const count=attrs.position.count,ix=g.index.array;
  // At an interior vertex the two neighbouring triangles of each edge
  // visit its opposite endpoint twice. Leave open seams at full precision.
  const border=new Int32Array(count);
  for(let i=0;i<ix.length;i+=3){
    const a=ix[i],b=ix[i+1],c=ix[i+2];
    border[a]^=b^c;border[b]^=a^c;border[c]^=a^b;
  }
  const mask=2**Math.ceil(Math.log2(2*count))-1;
  const keys=new Float64Array(mask+1),slots=new Uint32Array(mask+1);
  const keep=new Uint32Array(count),remap=new Uint32Array(count);
  let n=0;
  const inv=1/pitch;
  for(let i=0;i<count;i++){
    if(border[i]){remap[i]=n;keep[n++]=i;continue}
    const j=3*i;
    const x=Math.floor((pos[j]-origin.x)*inv),y=Math.floor((pos[j+1]-origin.y)*inv),z=Math.floor((pos[j+2]-origin.z)*inv);
    if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>=8192)return g;
    const a=Math.abs(normal[j]),b=Math.abs(normal[j+1]),c=Math.abs(normal[j+2]);
    const axis=a>b&&a>c?0:b>c?1:2;
    const face=axis*2+(normal[j+axis]>0?1:0);
    const key=((x*16384+y)*16384+z)*8+face;
    let slot=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)^face)&mask;
    while(slots[slot]&&keys[slot]!==key)slot=(slot+1)&mask;
    if(!slots[slot]){
      keys[slot]=key;keep[n]=i;slots[slot]=++n;
    }
    remap[i]=slots[slot]-1;
  }
  if(n>count*.85)return g;
  const Index=n>=65535?Uint32Array:Uint16Array;
  const compact=new Index(ix.length);
  let length=0;
  for(let i=0;i<ix.length;i+=3){
    const a=remap[ix[i]],b=remap[ix[i+1]],c=remap[ix[i+2]];
    if(a===b||b===c||c===a)continue;
    compact[length++]=a;compact[length++]=b;compact[length++]=c;
  }
  if(!length)return g;
  const result=new BufferGeometry();
  result.setIndex(new BufferAttribute(compact.slice(0,length),1));
  for(const [name,a] of Object.entries(attrs)){
    const size=a.itemSize,copy=new a.array.constructor(n*size);
    for(let i=0;i<n;i++){
      const from=keep[i]*size;
      for(let k=0;k<size;k++)copy[i*size+k]=a.array[from+k];
    }
    result.setAttribute(name,new BufferAttribute(copy,size,a.normalized));
  }
  return result;
}

export function prepareLift(bit){
  const meshes=bit.root.children;
  const {o,r}=bit.tool;
  if(r<.22||bit.tag.kind==='planet'||bit.tag.arbor)return;
  let size=0;
  for(const mesh of meshes)size+=mesh.geometry.attributes.position.count;
  if(size<85000)return;
  // Increase sampling distance with the amount of fine detail that
  // fits on the tool. Even on a crowded spoon, retain at least 120
  // cells across its diameter, and every sample on the open perimeter.
  const pitch=r/Math.max(60,105*Math.sqrt(85000/size));
  let originals;
  for(const mesh of meshes){
    const g=mesh.geometry;
    // The new cut face, tiny trim and any shared original stay exact.
    if(mesh.material.source<0||g.source!=null||!g.index||g.attributes.twig||g.attributes.position.count<1500)continue;
    const reduced=liftedMesh(g,o,pitch);
    if(reduced===g)continue;
    (originals??=[]).push([mesh,g]);
    mesh.geometry=reduced;
  }
  if(originals)return ()=>{for(const [mesh,g] of originals)mesh.geometry=g};
}
