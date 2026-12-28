import {streetRanges} from './street-draws.js';
import {CutDraws,PreparedDraws} from './cut-draws.js';
import {StillDraws} from './still-draws.js';
import {steadyDraws} from './steady-draws.js';
import {StandardDrawingPipeline,Box3,Frustum,Matrix4,PassNode,Sphere,Vector2,WebGLCoordinateSystem} from 'three/webgpu';
import {preparedSections} from './ray-sections.js';
import {patient} from './shader-lanes.js';

// Each landscape mesh can span a whole valley or a face of the planet.
// Reuse the picking hierarchy to submit consecutive runs of the original
// triangles. Keep small gaps in those runs to avoid excessive draw calls.
const block=3*1024,gap=3*8192,identity=new Matrix4();
export function terrainDraw(draw){
  const street=streetRanges();
  const frustum=new Frustum(),matrix=new Matrix4(),bounds=new Box3();
  return function(object,scene,camera,g,material,group,lights,clip,id){
    // Some view-dependent batches have no active triangles this frame.
    // Skip the empty command before creating a draw state or uploading it.
    if(group?.prepareOnly){
      // The queue limits bytes and objects, but a new material can take
      // longer than all of them. Offer what doesn't fit again next frame.
      const now=performance.now();
      group.until||=now+group.share;
      if(now>group.until){group.seen.delete(object);return}
      return patient(this,()=>draw.call(this,object,scene,camera,g,material,group,lights,clip,id));
    }
    if(g.drawRange.count===0||g.index?.count===0||group?.count===0)return;
    // Only intact, world-space terrain and its cut index masks have these
    // bounds. Leave new rims, animated meshes and other draws unchanged.
    const nodes=object.earthLayer&&!object.sheet&&!group&&object.frustumCulled&&
      !camera.isArrayCamera&&!object.isInstancedMesh&&!object.isSkinnedMesh&&
      !material.transparent&&!material.positionNode&&!material.displacementMap&&
      g.index?.count>=4*block&&!g.drawRange.start&&g.drawRange.count>=g.index.count&&
      object.matrixWorld.equals(identity)&&preparedSections(g);
    if(!nodes){
      if(!group&&g.index?.count>=4*block)group=street(object,camera,g,material)??group;
      return draw.call(this,object,scene,camera,g,material,group,lights,clip,id);
    }

    // Use the current projection, including temporal offsets. Expand the
    // CPU planes for float precision at planet scale. Conventional depth
    // can lose precision near the far plane, so leave that test to the GPU.
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix,camera.coordinateSystem,camera.reversedDepth);
    const {min,max}=nodes[0].box;
    const pad=.125+.000016*(camera.position.length()+Math.max(min.length(),max.length()));
    for(const plane of frustum.planes)plane.constant+=pad;
    if(camera.isPerspectiveCamera&&!camera.reversedDepth)frustum.planes[4].constant=Infinity;
    // A long terrain row can cross each plane separately yet lie beyond
    // the outermost corner of the view. Only use corners at a reliable
    // far plane. Invert the current projection so jitter is included.
    const bounded=camera.isOrthographicCamera||
      camera.isPerspectiveCamera&&camera.reversedDepth&&Number.isFinite(camera.far);
    if(bounded){
      bounds.min.set(-1,-1,camera.coordinateSystem===WebGLCoordinateSystem&&!camera.reversedDepth?-1:0);
      bounds.max.set(1,1,1);
      matrix.copy(camera.projectionMatrix).invert().premultiply(camera.matrixWorld);
      bounds.applyMatrix4(matrix).expandByScalar(pad);
    }

    let first=-1,last=0;
    for(let i=0;i<nodes.length;){
      const node=nodes[i];
      if(bounded&&!bounds.intersectsBox(node.box)||!frustum.intersectsBox(node.box)){i=node.skip;continue}
      if(node.end-node.start>block){i++;continue}
      i=node.skip;
      if(first<0)first=node.start;
      else if(node.start-last>gap){
        draw.call(this,object,scene,camera,g,material,{start:first,count:last-first},lights,clip,id);
        first=node.start;
      }
      last=node.end;
    }
    // Three requires a renderObject call. If entirely outside, use one
    // clipped triangle to prepare the material and dependent passes.
    // Groups only affect this draw, never picking or a nested shadow.
    if(first<0){first=0;last=3}
    draw.call(this,object,scene,camera,g,material,{start:first,count:last-first},lights,clip,id);
  };
}

export class TerrainPass extends PassNode{
  constructor(scene,camera,options){super(PassNode.COLOR,scene,camera,options)}
  // WebGPU draws fixed scenery and cuts from shared buffers. The WebGL2
  // fallback has no base vertex, and goes on packing the cuts by itself.
  share(backend){
    if(backend?.isWebGPUBackend&&backend.device)this.cuts=this.still=new StillDraws(backend);
  }
  refreshShadows(renderer){
    // A house can go out of view on High, miss Low, and reappear on
    // High. Three r187 compares dimensions, but that original GPU texture
    // has been destroyed. Forget the draw observations, including hidden
    // objects, so their next draw also refreshes the texture bindings.
    // Keep the shader pipelines and shared geometry.
    this.steady?.renew();
    for(const item of renderer._objects._renderObjects){
      if(item.scene===this.scene&&item.camera===this.camera)item._monitor?.renderObjects.delete(item);
    }
  }
  openStreet(){
    if(this.directGeometry)return;
    this.stream=this.arrival={eye:this.camera,center:this.camera.position.clone(),sphere:new Sphere(),
      seen:this.primed??new PreparedDraws(),uploaded:new WeakSet(),capacity:160*1024*1024,
      queue:[[],[],[]],empty:{start:0,count:0,prepareOnly:true,until:0,share:4}};
    this.stream.empty.seen=this.stream.seen;
    this.primed=null;
  }
  prepareCuts(root,budget){
    if(this.directGeometry||!root?.visible||root.children.length<64)return false;
    // During restore the caller supplies a budget and yields between
    // batches. Live rendering never drains a restore queue.
    if(this.still)return budget?this.still.primeCuts(root,budget,this.camera):false;
    this.cuts??=new CutDraws();
    return this.cuts.prepare(root,budget);
  }
  updateBefore(frame){
    const {renderer}=frame;
    // The opaque observation deck covers this pass for the entire shot.
    // Keep the street's textures bound, refreshing them on the first
    // draw and on a resize. The first frame back renders normally.
    if(this.coveredByCabin&&this.hasStreetImage){
      const size=renderer.getDrawingBufferSize(this.checkSize??=new Vector2());
      const scale=this.getResolutionScale();
      if(this.renderTarget.width===Math.floor(size.x*scale)&&
         this.renderTarget.height===Math.floor(size.y*scale))return;
    }
    const previous=renderer.getRenderObjectFunction();
    if(previous||this.directGeometry)return super.updateBefore(frame);
    let submit=this.submit;
    if(!submit){
      const draw=this.submit=terrainDraw(renderer.renderObject);
      submit=draw;
      // The first hidden wide-angle view is already a full render. Hand
      // its submitted draws to the queue so a downward save doesn't spend
      // hundreds of frames preparing the same objects a second time.
      if(!this.stream&&renderer.backend?.isWebGPUBackend){
        const seen=this.primed=new PreparedDraws(),eye=this.camera;
        submit=function(o,scene,camera,g,m,group,lights,clip,id){
          if(camera===eye&&o.isMesh&&g.drawRange.count&&g.index?.count!==0&&group?.count!==0)
            seen.remember(o,g,m);
          return draw.call(this,o,scene,camera,g,m,group,lights,clip,id);
        };
      }
    }
    const prior=renderer.drawingPipeline;
    const root=this.scene.children.find(o=>o.name==='Excavations');
    this.still?.nextFrame();
    // Undo can take the history below the packing threshold. Continue
    // drawing surviving batches so we never re-upload all their originals.
    if((this.still||root?.visible&&(root.children.length>=64||this.cuts?.used||this.stream))&&prior?.constructor===StandardDrawingPipeline){
      this.prepareCuts(root);
      this.cuts??=new CutDraws();
      if(this.stream){
        // An immediate Continue should not strand the entire upload queue
        // until the first turn. Retire it a few objects at a time in play.
        this.stream.turning=!this.arrival;
        this.stream.empty.until=0;this.stream.empty.share=this.arrival?4:1.5;
        this.stream.limit=this.stream.count=this.arrival?36:3;
        this.stream.bytes=(this.arrival?4:1)*1024*1024;
        this.cuts.arrival=this.stream;
      }
      renderer.drawingPipeline=this.cuts;
    }
    renderer.setRenderObjectFunction(submit);
    // Shadows and probes drawn from inside this view pass straight through.
    // While a view is prepared in short turns, the turns decide what to draw.
    const held=renderer._renderObjectDirect.turns===true;
    if(held)this.steady?.renew();
    else if(this.still)renderer._renderObjectDirect=this.steady??=steadyDraws(renderer,this.scene,this.camera);
    try{
      super.updateBefore(frame);
      this.hasStreetImage=true;
    }
    finally{
      renderer.setRenderObjectFunction(previous);
      if(!held)delete renderer._renderObjectDirect;
      if(this.cuts?.arrival){
        if(this.stream.count===this.stream.limit)this.stream=this.arrival=null;
        this.cuts.arrival=null;
      }
      if(renderer.drawingPipeline!==prior)renderer.drawingPipeline=prior;
    }
  }
}
