import {BufferAttribute,BufferGeometry,Matrix4,Mesh,StandardDrawingPipeline,StaticDrawUsage} from 'three/webgpu';
import {releaseCut} from './cut-lifetime.js';

// Most draws along a well-travelled street are small pieces of the same
// paving or filling. Keep the real meshes for picking, trimming and Undo.
// Pack only the static, opaque ones, with a fixed ceiling on extra memory.
const identity=new Matrix4(),keys=['position','normal','color','uv'];
const limit=64*1024*1024,perFrame=16384;
// Never span the reserved 16-bit restart index, even if the last
// addition to the batch is the largest allowed surface.
const maxPiece=16384,denseBatch=32768;
function eligible(o,g,m){
  if(!o.isMesh||!(o.tile||o.sheet)||o.children.length||!o.frustumCulled||
    o.isInstancedMesh||o.isSkinnedMesh||!o.matrixWorld.equals(identity)||
    !m.depthTest||!m.depthWrite||m.transparent||m.transmission||m.transmissionNode||m.backdropNode||
    m.positionNode||m.displacementMap||m.wireframe||m.polygonOffset||
    !g.index||g.index.usage!==StaticDrawUsage||g.groups.length||g.drawRange.start||g.drawRange.count<g.index.count||
    g.attributes.position.count>maxPiece)return false;
  return true;
}
function staticBuffer(g){
  return Object.keys(g.attributes).length===4&&keys.every(k=>{
    const a=g.attributes[k];
    return a&&a.itemSize===(k==='uv'?2:3)&&a.count===g.attributes.position.count&&
      a.array instanceof Float32Array&&!a.normalized&&a.usage===StaticDrawUsage;
  });
}

function unchanged(part,g){
  if(part.index!==g.index||part.changedAt===g.index.version)return false;
  for(let i=0;i<keys.length;i++){
    const a=g.attributes[keys[i]];
    if(a!==part.attributes[i]||a.version!==part.versions[i])return false;
  }
  // Pressing the tool temporarily masks triangles. On release the index
  // version has changed even when the mask was restored byte for byte.
  // Check against the packed copy once per edit, never guess from age.
  if(part.version!==g.index.version){
    const a=g.index.array,packed=part.batch.mesh.geometry.index.array;
    if(a.length!==part.count)return false;
    for(let i=0;i<a.length;i++)if(a[i]+part.base!==packed[part.start+i]){
      part.changedAt=g.index.version;
      return false;
    }
    part.version=g.index.version;
  }
  return true;
}

// Remember the exact binding seen by this eye. A cut can replace the
// geometry on an existing mesh and a new surface can reuse its vertices.
// Keep only numeric IDs so old buffers can be collected immediately.
export class PreparedDraws extends WeakMap{
  remember(o,g,m){this.set(o,{geometry:g.id,material:m.id})}
  ready(o){
    const t=this.get(o);
    return t!==undefined&&t.geometry===o.geometry.id&&t.material===o.material.id;
  }
}

export class CutDraws extends StandardDrawingPipeline{
  constructor(){
    super();
    this.parts=new WeakMap();
    this.used=0;this.pass=0;
    this.scanned=0;this.pending=new Set();
  }
  begin(camera,context){
    super.begin(camera,context);
    if(this.arrival?.eye===camera)this.arrival.clip=context.clippingContext??null;
  }
  // Let the normal scene traversal feed a small upload queue. In particular
  // walls without food tags and lawn instances using custom box culling must
  // be included. Otherwise looking up at the horizon after loading a save
  // can create hundreds of buffers in one frame. Nothing hidden by a parent,
  // its layers, a mask or an inactive material enters the queue.
  isCulled(o,camera){
    const culled=super.isCulled(o,camera),idle=this.arrival;
    if(!idle||camera!==idle.eye||!o.isMesh)return culled;
    const g=o.geometry,draw=(o.tile||o.sheet)&&this.parts.get(g)?.batch.mesh||o;
    if(idle.seen.ready(draw))return culled;
    if(!culled){idle.seen.remember(draw,draw.geometry,draw.material);return false}
    if(!g.drawRange.count||g.index?.count===0||o.count===0||
       !o.material.visible||o.isBatchedMesh||o.isSkinnedMesh||
       !(o.tile||o.sheet||o.regions||o.portion||o.userData.sway||o.isInstancedMesh||
         !o.matrixWorldAutoUpdate||o.earthLayer))return true;
    const source=o.isInstancedMesh?o:g;
    const ball=source.boundingSphere||source.boundingBox?.getBoundingSphere(idle.sphere);
    if(!ball)return true;
    idle.center.copy(ball.center).applyMatrix4(o.matrixWorld);
    const r=ball.radius*o.matrixWorld.getMaxScaleOnAxis();
    const d=idle.center.distanceToSquared(camera.position);
    if(r>90||d>(112+r)**2)return true;
    // During a turn favor objects just beyond the screen over ones
    // behind the player. Only the queue order uses the expanded planes.
    // Real visibility was already resolved by the unmodified frustum.
    let bin=d<=(48+r)**2?1:2;
    if(idle.turning&&camera.isPerspectiveCamera&&!camera.isArrayCamera){
      const margin=r+.35*Math.sqrt(d);
      let near=true;
      for(const plane of this._frustum.planes){
        if(plane.distanceToPoint(idle.center)<-margin){near=false;break}
      }
      if(near)bin=0;
    }
    idle.queue[bin].push(draw);
    return true;
  }
  finishRenderList(list){
    const idle=this.arrival;
    if(idle&&idle.queue.some(q=>q.length)){
      for(const queue of idle.queue){
        for(const o of queue){
          if(idle.count<=0||idle.bytes<=0)break;
          if(!idle.seen.ready(o))this.offer(o,idle,list);
        }
        queue.length=0;
      }
    }
    super.finishRenderList(list);
  }
  offer(o,idle,list){
    // The shadow pass and neighbouring patches can already own buffers.
    // Charge just the attributes still due on the GPU, once per upload.
    const {backend}=this.renderer,g=o.geometry;
    const cost=a=>a&&!backend?.has?.(a)&&!idle.uploaded.has(a)?a.array.byteLength:0;
    let bytes=cost(g.index)+cost(o.instanceMatrix)+cost(o.instanceColor);
    for(const k in g.attributes)bytes+=cost(g.attributes[k]);
    if(bytes>idle.bytes||bytes>idle.capacity)return;
    if(g.index)idle.uploaded.add(g.index);
    for(const k in g.attributes)idle.uploaded.add(g.attributes[k]);
    idle.seen.remember(o,g,o.material);idle.count--;idle.bytes-=bytes;idle.capacity-=bytes;
    // Three prepares real geometry, bindings and pipelines before
    // applying a draw group. Zero vertices means no offscreen vertex
    // processing, including for large instanced foliage. Never mutate
    // the draw range used by the real view, shadows or picking.
    list.push(o,g,o.material,0,0,idle.empty,idle.clip);
  }
  // Build in small increments, only when the history has changed. Skip
  // the newest cuts while the fork is still working on their neighbours.
  prepare(root,budget=perFrame){
    const patches=root.children,end=Math.max(0,patches.length-4);
    if(this.tail===patches.at(-1)?.id&&this.count===patches.length)return;
    // The ground appends in bite order. A big scoop or Undo can also
    // retire older patches. Restart if the previous boundary has moved.
    let index=this.scanned;
    if(index>end||index&&patches[index-1]?.id!==this.anchor)index=0;
    // Keep only patch indices between frames. Previous partial batches
    // are checked against the current geometry again, so a trim, mask or
    // released world can never leave a stale pending mesh here.
    const retry=index?[...this.pending].filter(i=>i<index).sort((a,b)=>a-b):[];
    this.pending.clear();
    // During loading scan several batches at a time. The per-mesh
    // packing limits and the live-play budget stay unchanged.
    let left=budget;
    const queues=new Map();
    let cursor=0;
    while(cursor<retry.length||index<end){
      const i=cursor<retry.length?retry[cursor++]:index++;
      for(const o of patches[i].children){
        const {geometry:g,material:m}=o;
        if(this.parts.has(g)||!eligible(o,g,m)||!staticBuffer(g))continue;
        let q=queues.get(m);
        if(!q)queues.set(m,q={items:[],slots:[],vertices:0,indices:0});
        const first=q.items[0];
        if(first&&(first.castShadow!==o.castShadow||first.receiveShadow!==o.receiveShadow||
          first.renderOrder!==o.renderOrder||first.layers.mask!==o.layers.mask))continue;
        q.items.push(o);q.slots.push(i);q.vertices+=g.attributes.position.count;q.indices+=g.index.count;
        const target=q.vertices>3072*q.items.length?denseBatch:perFrame;
        if(q.vertices<target&&q.items.length<32)continue;
        queues.delete(m);
        // Only the rebased indices are extra. Each original mesh
        // keeps a view of its own vertices in the assembled buffer.
        const bytes=q.indices*2;
        if(this.used+bytes>limit)continue;
        this.pack(q,bytes);
        left-=q.vertices;
      }
      if(left<=0)break;
    }
    const more=cursor<retry.length||index<end;
    for(;cursor<retry.length;cursor++)this.pending.add(retry[cursor]);
    for(const q of queues.values())for(const i of q.slots)this.pending.add(i);
    this.scanned=index;this.anchor=patches[index-1]?.id;
    if(more){this.tail=this.count=undefined;return true}
    this.tail=patches.at(-1)?.id;this.count=patches.length;
  }
  pack({items,slots,vertices,indices},bytes){
    const first=items[0],g=new BufferGeometry(),mesh=new Mesh(g,first.material);
    mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
    mesh.renderOrder=first.renderOrder;mesh.layers.mask=first.layers.mask;
    for(const k of keys){
      const d=first.geometry.attributes[k].itemSize;
      g.setAttribute(k,new BufferAttribute(new Float32Array(vertices*d),d));
    }
    const ix=new Uint16Array(indices);g.setIndex(new BufferAttribute(ix,1));
    const batch={mesh,pass:-1};
    this.used+=bytes;
    let base=0,start=0,remaining=items.length;
    for(let i=0;i<items.length;i++){
      const o=items[i],source=o.geometry,slot=slots[i];
      for(const k of keys){
        const a=source.attributes[k];
        const values=g.attributes[k].array,offset=base*a.itemSize;
        values.set(a.array,offset);
        // The CPU cutter must still see the original local indices and
        // exactly the same vertex data. Share storage, including when an
        // old cut is restored by Undo. Keep BufferAttribute identity and
        // versions for the normal pressure and trim invalidation checks.
        a.array=values.subarray(offset,offset+a.array.length);
      }
      const a=source.index.array;
      for(let j=0;j<a.length;j++)ix[start+j]=a[j]+base;
      // Release any individual GPU upload. CPU arrays stay in place.
      releaseCut(o);
      const attributes=keys.map(k=>source.attributes[k]);
      const part={batch,start,base,count:a.length,index:source.index,version:source.index.version,
        attributes,versions:attributes.map(a=>a.version)};
      this.parts.set(source,part);
      // A subsequent bite may remove a single piece from the middle.
      // Leave a gap instead of uploading the entire street all over again.
      const drop=()=>{
        source.removeEventListener('dispose',drop);
        this.parts.delete(source);
        if(!--remaining){
          // Space freed at the memory ceiling can admit older batches.
          releaseCut(mesh);this.used-=bytes;this.scanned=0;
        }else this.pending.add(slot);
      };
      source.addEventListener('dispose',drop);
      base+=source.attributes.position.count;start+=a.length;
    }
  }
  beginRenderList(list){
    super.beginRenderList(list);
    this.pass++;
  }
  pushRenderItem(list,o,g,m,order,z,group,clip){
    // Three has already checked the exact current camera, layers, parent
    // visibility and frustum. Merge consecutive visible ranges only. An
    // active impression with its own index mask uses the original mesh.
    const part=(o.sheet||o.tile)&&this.parts.get(g);
    if(part&&!group&&eligible(o,g,m)&&unchanged(part,g)){
      const {batch,start,count}=part,{mesh}=batch;
      if(mesh.material===m&&mesh.castShadow===o.castShadow&&mesh.receiveShadow===o.receiveShadow&&
        mesh.renderOrder===o.renderOrder&&mesh.layers.mask===o.layers.mask){
        if(batch.pass===this.pass&&batch.clip===clip&&batch.order===order&&batch.end===start){
          batch.group.count+=count;
        }else{
          batch.pass=this.pass;batch.clip=clip;batch.order=order;
          batch.group={start,count};
          list.push(mesh,mesh.geometry,m,order,z,batch.group,clip);
        }
        batch.end=start+count;
        return;
      }
    }
    super.pushRenderItem(list,o,g,m,order,z,group,clip);
  }
}
