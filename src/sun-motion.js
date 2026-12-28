import * as T from 'three/webgpu';

// When two pieces fall at opposite ends of the block the little close-up
// lamp cannot cover both. Keep the exact full-resolution street texture.
// Clear and repaint only the light rays through the old and new bounds.
// WebGPU render-pass clears ignore the scissor. Clear only this rectangle
// to the far plane first, even when no caster remains in the rectangle.
// Keep this pass independent of the engine's material and lighting graph.
function eraser(device,format){
  const module=device.createShaderModule({code:`
    @vertex fn main(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
      let p = array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
      return vec4f(p[i], 0, 1);
    }`});
  return device.createRenderPipelineAsync({
    label:'Clear moving shadow rays',layout:'auto',vertex:{module,entryPoint:'main'},
    depthStencil:{format,depthCompare:'always',depthWriteEnabled:true}
  });
}

export class SunMotion extends T.StandardDrawingPipeline{
  constructor(wind){
    super();
    this.wind=wind;
    this.bounds=new T.Box3();
    this.clip=new T.Box3();
    this.projection=new T.Matrix4();
    this.crop=new T.Matrix4();
    this.scissor=new T.Vector4();
    this.saved=new T.Vector4();
  }
  get pending(){return !this.bounds.isEmpty()}
  request(bounds){this.bounds.union(bounds);return true}
  reset(){this.bounds.makeEmpty()}
  begin(camera,context){
    this.prior.begin(camera,context);
    super.begin(camera,context);
    // Only cull with the tighter planes. Vertices still render with
    // the full, unchanged sun projection, down to the pixel centre.
    this._frustum.setFromProjectionMatrix(this.crop.multiply(this._projScreenMatrix),
      camera.coordinateSystem,camera.reversedDepth);
  }
  beginRenderList(list){
    this.prior.beginRenderList(list);
  }
  finishRenderList(list){
    this.prior.finishRenderList(list);
  }
  pushRenderItem(list,o,g,m,order,z,group,clip){
    // Retain the same packed pavement buffers and masked ranges.
    if(o.castShadow)this.prior.pushRenderItem(list,o,g,m,order,z,group,clip);
  }
  region(w,h){
    const {min,max}=this.clip.copy(this.bounds).expandByScalar(.1).applyMatrix4(this.projection);
    // A positive clip Y points up, but the scissor starts at top left.
    const x=Math.max(0,Math.floor((1+min.x)*w*.5)-3);
    const y=Math.max(0,Math.floor((1-max.y)*h*.5)-3);
    const a=Math.min(w,Math.ceil((1+max.x)*w*.5)+3)-x;
    const b=Math.min(h,Math.ceil((1-min.y)*h*.5)+3)-y;
    if(!(a>0&&b>0&&a*b<w*h*.4))return false;
    this.scissor.set(x,y,a,b);
    // One extra texel of conservative culling margin on all sides.
    this.crop.set(w/(a+2),0,0,(w-2*x-a)/(a+2),
      0,h/(b+2),0,(2*y+b-h)/(b+2),0,0,1,0,0,0,0,1);
    return true;
  }
  canPatch(renderer,shadow,map){
    const {camera,mapSize}=shadow,prior=renderer.drawingPipeline;
    if(!this.clear||!this.depth||this.camera!==camera||this.depth!==renderer.backend.get(map.depthTexture).texture||
       renderer._textures?.get(map)?.depthInitialized!==true||
       !renderer.backend.isWebGPUBackend||!renderer.reversedDepthBuffer||renderer.getClearDepth()!==0||
       renderer.shadowMap.type!==T.PCFShadowMap||renderer.shadowMap.transmitted||
       map.scissorTest||map.samples>1||
       map.width!==mapSize.x||map.height!==mapSize.y||camera.layers.mask!==2||
       !camera.isOrthographicCamera||!(prior instanceof T.StandardDrawingPipeline))return false;
    const view=this.crop.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    return view.equals(this.projection)&&this.region(map.width,map.height);
  }
  render(renderer,map,draw){
    const device=renderer.backend.device;
    const encoder=device.createCommandEncoder();
    const pass=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:{
      view:this.depth.createView(),depthLoadOp:'load',depthStoreOp:'store'
    }});
    const {x,y,width,height}=this.scissor;
    pass.setScissorRect(x,y,width,height);
    pass.setPipeline(this.clear);pass.draw(3);pass.end();
    device.queue.submit([encoder.finish()]);
    const clear=renderer.autoClearDepth;
    // Ornamental leaves share the cached street map. Use the same phase
    // on both sides of the scissor. The eye and both animated tree maps
    // keep their own clocks, as does the next full street draw.
    const data=this.camera.userData;
    const pin=this.treeTime!=null&&!('treeTime' in data);
    this.saved.copy(map.scissor);
    this.prior=renderer.drawingPipeline;
    try{
      renderer.autoClearDepth=false;
      map.scissor.copy(this.scissor);map.scissorTest=true;
      renderer.drawingPipeline=this;
      if(pin)data.treeTime=this.treeTime;
      draw();
    }finally{
      if(pin)delete data.treeTime;
      renderer.drawingPipeline=this.prior;this.prior=null;
      renderer.autoClearDepth=clear;
      map.scissor.copy(this.saved);map.scissorTest=false;
    }
  }
  remember(renderer,camera,map){
    this.reset();
    this.camera=camera;
    this.treeTime=camera.userData.treeTime??this.wind?.time;
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.depth=renderer.backend.isWebGPUBackend&&renderer.backend.get(map.depthTexture).texture;
    if(!this.depth||!renderer.backend.device?.createRenderPipelineAsync)return;
    const {format}=this.depth,device=renderer.backend.device;
    if(this.device===device&&format===this.format)return;
    this.clear=null;this.device=device;this.format=format;
    if(!['depth32float','depth24plus','depth16unorm'].includes(format))return;
    eraser(device,format).then(p=>{
      if(this.device===device&&format===this.format)this.clear=p;
    }).catch(()=>{}); // leave the ordinary full draw enabled
  }
  dispose(){
    this.camera=this.depth=this.device=this.clear=null;
  }
}
