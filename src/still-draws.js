import {BufferAttribute,BufferGeometry,Mesh,NormalBlending} from 'three/webgpu';
import {CutDraws} from './cut-draws.js';
import {SharedBuffers,keys,pageIndices,sharedLayout,weight} from './shared-buffers.js';
import {streetRanges} from './street-draws.js';

// Draw everything that stands still by material. Each visible mesh adds one
// run of triangles from the shared buffers to its material's lot, and Three
// sets up one draw per lot rather than one per mesh. Visibility, shaders,
// textures and triangles are exactly those of the separate meshes.

// Seen for this many frames without moving, a severed piece counts as still.
const rest=24;
const plain=m=>m.visible&&m.depthTest&&m.depthWrite&&!m.transparent&&!m.transmission&&
  !m.transmissionNode&&!m.backdropNode&&!m.positionNode&&!m.vertexNode&&!m.displacementMap&&
  !m.wireframe&&!m.alphaHash&&!m.stencilWrite&&!m.normalMapType&&m.blending===NormalBlending;

const atOrigin=e=>e[12]===0&&e[13]===0&&e[14]===0&&e[0]===1&&e[5]===1&&e[10]===1&&
  e[1]===0&&e[2]===0&&e[6]===0&&e[4]===0&&e[8]===0&&e[9]===0;
function same(a,b){
  for(let i=0;i<16;i++)if(a[i]!==b[i])return false;
  return true;
}
// The ground keeps its cuts at the world's own origin, two levels down.
// A piece on the fork, or one that has yet to land, hangs elsewhere.
const settled=o=>(o.tile||o.sheet)&&o.parent?.parent?.name==='Excavations'&&atOrigin(o.matrixWorld.elements);
const fixed=o=>!o.matrixAutoUpdate&&!o.matrixWorldAutoUpdate;
// Still where its vertices were stored. Only then do its bounds hold.
const stays=(part,e)=>part.matrix===null?atOrigin(e):same(part.matrix.elements,e);
const stands=(o,part)=>part!==undefined&&part.geometry===o.geometry&&o.frustumCulled&&
  stays(part,o.matrixWorld.elements);
const {intersectsFrustum}=Mesh.prototype;

// Three only needs something with the right layout to choose a shader.
function sample(){
  const g=new BufferGeometry();
  for(const k of keys)g.setAttribute(k,new BufferAttribute(new Float32Array(k==='uv'?6:9),k==='uv'?2:3));
  g.setIndex(new BufferAttribute(new Uint16Array([0,1,2]),1));
  g.computeBoundingSphere();
  return g;
}

const byAddress=(a,b)=>a.address-b.address;
const byPlace=(a,b)=>a.page.id-b.page.id||a.near-b.near;

// Draw neighbours in the buffers as one. What is left goes from the nearest
// to the farthest, and from page to page.
function join(runs){
  runs.sort(byAddress);
  let last=runs[0],n=1;
  for(let i=1;i<runs.length;i++){
    const run=runs[i];
    if(run.first===last.end&&run.base===last.base&&run.page===last.page){
      last.end=run.end;
      if(run.near<last.near)last.near=run.near;
    }else runs[n++]=last=run;
  }
  runs.length=n;
  if(n>1)runs.sort(byPlace);
}

export class StillDraws extends CutDraws{
  constructor(backend){
    super();
    this.buffers=new SharedBuffers(backend);
    this.sample=sample();
    this.shelves=new WeakMap();
    this.street=streetRanges();
    // Lots and runs are recycled from one frame to the next.
    this.lots=[];this.lotCount=0;
    this.runs=[];this.runCount=0;
    this.open=[];this.frame=0;
    this.planes=new Float64Array(24);
    drawLots(backend);
  }
  // One picture may contain several passes, one inside the other. None of
  // them may reuse a list before the outermost one has been drawn.
  nextFrame(){this.frame++;this.lotCount=this.runCount=0;this.buffers.tidy()}
  prepare(){}
  // A turn towards town can expose hundreds of MB of old cuts together.
  // Place them in their final GPU slots during the yielding restore pass.
  // No placeholder geometry, duplicate buffers, or new scene objects.
  primeCuts(root,vertices,camera){
    const patches=root.children;
    if(patches.length<512)return false;
    const state=this.priming??={at:0,bytes:560*1024*1024};
    while(state.at<patches.length&&state.bytes>0){
      const patch=patches[state.at++];
      if(!patch.visible||patch.extent?.distanceToPoint(camera.position)>2400)continue;
      for(const o of patch.children){
        const g=o.geometry;
        if(!settled(o)||o.still?.geometry===g||!sharedLayout(g))continue;
        if(!this.place(o,g,o.material,patch.renderOrder))continue;
        vertices-=g.attributes.position.count;state.bytes-=weight(g);
      }
      if(vertices<=0&&state.bytes>0)return true;
    }
    this.priming=null;
    return false;
  }
  begin(camera,context){
    super.begin(camera,context);
    this.camera=camera;
    this.aim(this._frustum);
  }
  aim(frustum){
    const {planes}=this;
    for(let i=0;i<6;i++){
      const {normal,constant}=frustum.planes[i],k=i*4;
      planes[k]=normal.x;planes[k+1]=normal.y;planes[k+2]=normal.z;planes[k+3]=constant;
    }
  }
  outside(x,y,z,radius){
    const p=this.planes;
    for(let i=0;i<24;i+=4)if(p[i]*x+p[i+1]*y+p[i+2]*z+p[i+3]<-radius)return true;
    return false;
  }
  project(o,camera,order,list,clip){
    const plain=!this.arrival&&!camera.isArrayCamera;
    if(plain&&!o.children.length&&stands(o,o.still))this.piece(o,camera,order,list,clip);
    else if(plain&&o.name==='Excavations')this.cuts(o,camera,order,list,clip);
    else super.project(o,camera,order,list,clip);
  }
  // Street batches bring a tighter test of their own.
  piece(o,camera,order,list,clip){
    const {still:part,material}=o,m=this._projScreenMatrix.elements;
    if(!o.visible||!material.visible||(o.layers.mask&camera.layers.mask)===0||
      this.outside(part.x,part.y,part.z,part.radius)||
      o.intersectsFrustum!==intersectsFrustum&&!o.intersectsFrustum(this._frustum))return;
    this.pushRenderItem(list,o,part.geometry,material,order,m[2]*part.x+m[6]*part.y+m[10]*part.z+m[14],null,clip);
  }
  // The usual walk, for thousands of patches that never leave the origin.
  // A patch keeps the bounds it was cut with, so most fall in one test.
  // Whatever is out of the ordinary goes through the usual walk itself.
  cuts(root,camera,order,list,clip,walk=this){
    if(!root.visible)return;
    for(const patch of root.children){
      if(!patch.visible)continue;
      const {extent}=patch;
      if(extent){
        const {center,radius}=extent;
        if(this.outside(center.x,center.y,center.z,radius))continue;
      }
      for(const o of patch.children){
        if(!o.children.length&&stands(o,o.still))this.piece(o,camera,order,list,clip);
        else walk.project(o,camera,order,list,clip);
      }
    }
  }
  beginRenderList(list){
    super.beginRenderList(list);
    this.open.length=0;
  }
  shelf(o,m,order){
    // The pastry shader samples the untransformed vertex position for
    // both layer height and crumb noise. Keep cuts on the same prop in
    // its own frame, even after they settle into the shared buffers.
    // Ground cuts already use world coordinates and can all draw together.
    const local=!!m.filling&&!atOrigin(o.matrixWorld.elements);
    const key=local?(o.parent??o):m;
    let list=this.shelves.get(key);
    if(!list)this.shelves.set(key,list=[]);
    for(const s of list)if(s.cast===o.castShadow&&s.receive===o.receiveShadow&&
      s.layer===o.renderOrder&&s.order===order&&s.mesh.material===m&&
      (!local||s.mesh.matrixWorld.equals(o.matrixWorld)))return s;
    const mesh=new Mesh(this.sample,m);
    mesh.name=m.name;
    mesh.castShadow=o.castShadow;mesh.receiveShadow=o.receiveShadow;mesh.renderOrder=o.renderOrder;
    mesh.frustumCulled=mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false;
    if(local)mesh.matrixWorld.copy(o.matrixWorld);
    const s={mesh,local,list,cast:o.castShadow,receive:o.receiveShadow,layer:o.renderOrder,order,
      pass:-1,lot:null,checked:-1,plain:false,vertices:0,windows:null};
    list.push(s);
    return s;
  }
  // The shelf this mesh is drawn from, or null if it needs its own draw.
  place(o,g,m,order){
    const part=o.still;
    if(part!==undefined&&part.geometry===g){
      const s=part.shelf;
      if(s.mesh.material===m&&s.cast===o.castShadow&&s.receive===o.receiveShadow&&
         s.layer===o.renderOrder&&s.order===order&&this.buffers.holds(part,g)&&
         !g.drawRange.start&&g.drawRange.count>=part.count&&stays(part,o.matrixWorld.elements)){
        if(s.checked!==this.pass){s.checked=this.pass;s.plain=plain(m)}
        if(!s.plain)return null;
        if(!this.buffers.current(part))this.buffers.refresh(part);
        return s;
      }
    }
    return this.admit(o,g,m,order);
  }
  admit(o,g,m,order){
    if(!o.isMesh||Array.isArray(m)||!plain(m)||o.isInstancedMesh||o.isSkinnedMesh||o.isBatchedMesh||
      !o.frustumCulled||o.earthLayer&&!o.sheet||o.morphTargetInfluences||
      g.drawRange.start||g.drawRange.count<g.index?.count||!sharedLayout(g))return null;
    let part=o.still,placed=false,own=false;
    if(!settled(o)){
      placed=true;
      if(!fixed(o)){
        // Neither street nor ground. Let it prove that it has come to rest,
        // and keep its own buffers for when something knocks it over.
        own=true;
        const e=o.matrixWorld.elements,watch=part;
        if(!watch||!watch.pose||!same(watch.pose,e)){
          if(part?.geometry)this.buffers.drop(part);
          o.still={geometry:null,pose:Float64Array.from(e),since:this.frame};
          return null;
        }
        if(this.frame-watch.since<rest)return null;
        part=undefined;
      }
    }
    if(part?.geometry)this.buffers.drop(part);
    part=this.buffers.add(o,placed,own,this.shelf(o,m,order));
    if(own)part.pose=Float64Array.from(o.matrixWorld.elements);
    return part.shelf;
  }
  isCulled(o,camera){
    const part=o.still;
    if(!stands(o,part))return super.isCulled(o,camera);
    const culled=o.intersectsFrustum!==intersectsFrustum?!o.intersectsFrustum(this._frustum):
      this.outside(part.x,part.y,part.z,part.radius);
    const idle=this.arrival;
    if(!idle||camera!==idle.eye)return culled;
    const stand=part.shelf.mesh;
    if(!idle.seen.ready(stand)){
      if(culled)idle.queue[1].push(o);
      else idle.seen.remember(stand,stand.geometry,stand.material);
    }
    return culled;
  }
  pushRenderItem(list,o,g,m,order,z,group,clip){
    const shelf=group?null:this.place(o,g,m,order);
    if(!shelf)return super.pushRenderItem(list,o,g,m,order,z,group,clip);
    let {lot}=shelf;
    if(shelf.pass!==this.pass){
      shelf.pass=this.pass;
      lot=this.lots[this.lotCount]??=({start:0,count:0,near:0,z:0,clip:null,shelf:null,runs:[]});
      this.lotCount++;
      lot.count=0;lot.near=Infinity;lot.clip=clip;lot.shelf=shelf;lot.runs.length=0;
      shelf.lot=lot;this.open.push(lot);
    }else if(lot.clip!==clip)return super.pushRenderItem(list,o,g,m,order,z,group,clip);
    const part=o.still,run=this.runs[this.runCount]??=({page:null,base:0,first:0,end:0,address:0,near:0});
    this.runCount++;
    let {first,room,count}=part;
    if(count>=12288){
      const range=this.street(o,this.camera,g,m);
      if(range){first+=range.start;room=count=range.count}
    }
    run.page=part.page;run.base=part.base;
    run.first=first;run.end=first+room;
    run.address=part.page.id*pageIndices+first;
    run.near=this.camera.reversedDepth===true?-z:z;
    lot.count+=count;lot.runs.push(run);
    if(run.near<lot.near){lot.near=run.near;lot.z=z}
  }
  finishRenderList(list){
    for(const lot of this.open){
      const {mesh,order}=lot.shelf;
      if(lot.runs.length>1)join(lot.runs);
      list.push(mesh,mesh.geometry,mesh.material,order,lot.z,lot,lot.clip);
    }
    this.open.length=0;
    super.finishRenderList(list);
  }
  // Uploads ahead of the view go straight into the shared buffers. Only the
  // first piece of a material has anything left to prepare.
  offer(o,idle,list){
    const g=o.geometry,m=o.material;
    const waiting=!(o.still?.geometry===g);
    if(waiting&&(settled(o)||fixed(o))&&plain(m)&&sharedLayout(g)&&weight(g)>Math.min(idle.bytes,idle.capacity))return;
    const shelf=this.place(o,g,m,o.still?.shelf?.order??0);
    if(!shelf)return super.offer(o,idle,list);
    if(waiting){
      const bytes=weight(g);
      idle.bytes-=bytes;idle.capacity-=bytes;idle.count-=.25;
    }
    const {mesh}=shelf;
    if(idle.seen.ready(mesh))return;
    idle.seen.remember(mesh,mesh.geometry,m);idle.count--;
    list.push(mesh,mesh.geometry,m,shelf.order,0,idle.empty,idle.clip);
  }
}

// Three's own draw sets one pipeline, its bindings and one set of buffers,
// then draws one range. For a lot only the last step differs.
export function drawLots(backend){
  if(Object.hasOwn(backend,'draw'))return;
  const {draw}=backend;
  backend.draw=function(object,info){
    this.drawn=object;
    const {group:lot}=object;
    if(!lot||lot.runs===undefined)return draw.call(this,object,info);
    const {pipeline,error}=this.get(object.pipeline);
    if(error===true)return;
    const {currentPass:pass,currentSets:sets}=this.get(object.context);
    if(!pass)return;
    if(sets.pipeline!==pipeline){pass.setPipeline(pipeline);sets.pipeline=pipeline}
    const groups=object.getBindings(),bound=sets.bindingGroups;
    for(let i=0;i<groups.length;i++){
      const {group}=this.get(groups[i]);
      if(bound[i]!==group){pass.setBindGroup(i,group);bound[i]=group}
    }
    const slots=object.getVertexBuffers(),{attributes}=lot.shelf.mesh.geometry;
    let current=null;
    for(const {page,base,first,end} of lot.runs){
      if(page!==current){
        current=page;
        for(let i=0;i<slots.length;i++){
          const buffer=page.buffers[attributes[keys[0]]===slots[i]?0:attributes[keys[1]]===slots[i]?1:attributes[keys[2]]===slots[i]?2:3];
          if(sets.attributes[i]!==buffer){pass.setVertexBuffer(i,buffer);sets.attributes[i]=buffer}
        }
        if(sets.index!==page.index){pass.setIndexBuffer(page.index,'uint16');sets.index=page.index}
      }
      pass.drawIndexed(end-first,1,first,base,0);
    }
    info.update(object.object,lot.count,1);
  };
}
