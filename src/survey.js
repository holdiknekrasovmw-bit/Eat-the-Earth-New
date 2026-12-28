// The valley gets a small relief model of this run's street. Bake its
// actual geometry from above, with the same footprint and missing bites.
import * as T from 'three/webgpu';
import {positionWorld,vec3} from 'three/tsl';
export function surveyPass(renderer,scene,lights,valley){
  const wide=valley?96:60,deep=valley?96:90;
  const camera=new T.OrthographicCamera(-wide,wide,deep,-deep,.05,168);
  camera.position.set(0,100,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);
  camera.updateMatrixWorld(true);
  const height=new T.MeshBasicNodeMaterial({fog:false,side:T.DoubleSide});
  height.colorNode=vec3(positionWorld.y.add(6).div(31.875).saturate());
  function draw(target,high,read){
    // Keep the same fog shader and just thin the air for the survey.
    // Dropping scene.fog would invalidate every material during a bite.
    const density=scene.fog.density,previous=renderer.getRenderTarget();
    const override=scene.overrideMaterial,sky=lights.sky.visible;
    try{
      scene.fog.density=0;lights.sky.visible=false;
      renderer.setRenderTarget(target);scene.overrideMaterial=high?height:null;
      renderer.render(scene,camera);
      if(read)return renderer.readRenderTargetPixelsAsync(target,0,0,target.width,target.height);
    }finally{
      scene.overrideMaterial=override;scene.fog.density=density;
      lights.sky.visible=sky;renderer.setRenderTarget(previous);
    }
  }
  function sheet(w,h,high){
    const target=new T.RenderTarget(w,h,{type:T.UnsignedByteType,samples:0});
    if(!high)target.texture.colorSpace=T.SRGBColorSpace;
    return target;
  }
  function warm(){
    // Have the driver compile this lens before it has to render the
    // last bite. Reusing the exact camera also reuses its render list.
    for(const high of valley?[false]:[false,true]){
      const target=sheet(16,16,high);
      try{draw(target,high,false)}
      finally{target.dispose()}
    }
  }
  async function survey(high,live){
    if(high)await new Promise(resolve=>requestAnimationFrame(resolve));
    const canvas=document.createElement('canvas');
    const w=high?256:valley?1536:1024,h=valley?w:w*1.5;
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const target=sheet(w,h,high);
    try{
      // Never leave the shared renderer or scene in survey mode while a
      // readback or encoding is in flight. The player is still eating.
      const data=await draw(target,high,true);
      const frame=ctx.createImageData(w,h);
      if(renderer.backend.isWebGPUBackend)frame.data.set(data);
      else for(let y=0;y<h;y++)frame.data.set(data.subarray(y*w*4,(y+1)*w*4),(h-1-y)*w*4);
      // A working survey stays in memory. Encode only the final surface
      // that will be saved and restored the next time this game opens.
      if(live)return frame;
      ctx.putImageData(frame,0,0);
      // The small, lossless height field should not queue behind the
      // full-colour WebP encoder waiting for the next idle period.
      if(high)return canvas.toDataURL('image/png');
      return new Promise((resolve,reject)=>{
        canvas.toBlob(blob=>{
          if(!blob){reject(new Error('Could not capture the terrain'));return}
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);
          reader.readAsDataURL(blob);
        },'image/webp',valley?.888:.915);
      });
    }finally{target.dispose()}
  }
  async function capture(live=false){
    try{
      if(valley)return await survey(false,live);
      const [color,heights]=await Promise.all([survey(false,live),survey(true,live)]);
      return {color,heights};
    }finally{lights.sun.shadow.needsUpdate=true}
  }
  return {warm,capture};
}
