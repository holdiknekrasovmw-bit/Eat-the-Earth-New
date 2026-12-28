// One jittered world sample per frame. No shutter integration. The hand,
// tines, first-person cake, subtitles and interface are composited later
// at their current positions. Camera and center picking ray are restored
// before returning to input, even when a renderer throws.
import * as T from 'three/webgpu';
import { Fn, If, mix, rtt, texture, textureSize, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';

// Eight stratified subpixel locations, in antipodal pairs. A short cycle
// limits crawl on fine edges. MSAA handles each individual frame.
const sequence=[
  [.125,-.3125],[-.125,.3125],[-.3125,-.0625],[.3125,.0625],
  [-.1875,-.1875],[.1875,.1875],[.0625,.125],[-.0625,-.125]
];

export function temporalCamera(camera){
  const previous=new T.Matrix4(),basis=new T.Matrix4(),inverse=new T.Matrix4();
  const eye=new T.Vector3(),look=new T.Quaternion();
  const fromClip=new T.Matrix4();
  let frame=0,w=0,h=0,size=1,lens=0,lastCut=0;
  function reset(){frame=0}
  function sample(width,height,hold,revision,render){
    const scale=Math.max(.001,camera.bodySize||1);
    const system=camera.coordinateSystem,reversed=camera.reversedDepth;
    camera.updateMatrixWorld(true);
    basis.copy(camera.projectionMatrix);
    inverse.copy(camera.projectionMatrixInverse);
    if(hold||revision!==lastCut||width!==w||height!==h||scale/size>1.037||
       size/scale>1.037||eye.distanceToSquared(camera.position)>.29*scale*scale||
       Math.abs(look.dot(camera.quaternion))<.9986||Math.abs(lens-camera.fov)>1.25)reset();
    w=width;h=height;lastCut=revision;size=scale;lens=camera.fov;
    // Compose in double precision on the CPU. At continent scale even a
    // centimetre of eye translation would be lost in two float matrices.
    if(frame){
      fromClip.copy(previous).multiply(camera.matrixWorld).multiply(inverse);
      const j=sequence[(frame-1)%sequence.length];
      const e=camera.projectionMatrix.elements;
      e[8]+=2*j[0]/w;e[9]+=2*j[1]/h;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }else fromClip.identity();
    try{
      render(fromClip,frame?Math.min(frame/(frame+1),.805):0);
      previous.copy(basis).multiply(camera.matrixWorldInverse);
      eye.copy(camera.position);look.copy(camera.quaternion);
      frame=hold?0:frame+1;
    }catch(error){reset();throw error}
    finally{
      // On the first render Three switches coordinate system and sets
      // reverse depth. Retain that initialization, never the old lens.
      if(camera.coordinateSystem!==system||camera.reversedDepth!==reversed){
        camera.updateProjectionMatrix();reset();
      }else{
        camera.projectionMatrix.copy(basis);
        camera.projectionMatrixInverse.copy(inverse);
      }
    }
  }
  return {sample,reset};
}

export function temporalResolve(renderer,camera,color,depth,lit){
  const timing=temporalCamera(camera);
  const toPrevious=uniform(new T.Matrix4()),weight=uniform(0);
  const history=new T.RenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType});
  const past=texture(history.texture);
  const resolve=Fn(()=>{
    // Fetch the shared center depth before the optional contact-lighting
    // branch. Both the lighting and history paths then reuse the same tap.
    const d=depth.r.toVar(),current=lit.toVar();
    const result=current.toVar();
    If(weight.greaterThan(0),()=>{
      const p=toPrevious.mul(vec4(uv().mul(vec2(2,-2)).add(vec2(-1,1)),d,1)).toVar();
      const ndc=p.xyz.div(p.w.max(.0001));
      const prevUV=ndc.xy.mul(vec2(.5,-.5)).add(.5).toVar();
      const dim=vec2(textureSize(color,0)),px=vec2(1).div(dim);
      const motion=uv().sub(prevUV).mul(dim).length();
      const bounds=prevUV.sub(.5).abs();
      const inside=bounds.x.max(bounds.y).lessThan(.49997).and(p.w.greaterThan(0));
      const motionWeight=motion.smoothstep(.2,29).oneMinus().toVar();
      // A rapid turn can reject history for the entire screen. Only fetch
      // it and the four neighbors where it can contribute to the blend.
      If(inside.and(motionWeight.notEqual(0)),()=>{
        const old=past.sample(prevUV).level(0).toVar();
        const delta=old.a.sub(ndc.z.mul(512)).abs().div(ndc.z.abs().mul(512).add(.00004));
        const confidence=delta.smoothstep(.002,.038).oneMinus().mul(motionWeight);
        const mn=current.toVar(),mx=current.toVar();
        for(const [x,y] of [[-1,0],[1,0],[0,-1],[0,1]]){
          const tap=color.sample(uv().add(px.mul(vec2(x,y)))).level(0).rgb;
          mn.assign(mn.min(tap));mx.assign(mx.max(tap));
        }
        const safe=old.rgb.clamp(mn,mx);
        const lum=vec3(.2126,.7152,.0722);
        const jump=old.rgb.sub(current).abs().dot(lum).div(current.dot(lum).add(.118));
        const stability=jump.smoothstep(.157,1.34).mul(.694).oneMinus();
        result.assign(mix(current,safe,confidence.mul(stability).mul(weight)));
      });
    });
    // Scaled reverse depth fits in the spare half-float channel even at
    // the far side of the valley. No second depth copy or velocity MRT.
    return vec4(result,d.mul(512));
  })();
  const target=rtt(resolve,null,null,{depthBuffer:false,type:T.HalfFloatType});
  target.name='streetTemporalResolve';
  const viewport=new T.Vector2();
  let frame=-1,enabled=true;
  function configure(active){
    // Old samples must not tint the first frame after a lighting change.
    timing.reset();
    weight.value=0;
    enabled=active;
  }
  function draw(render,hold,revision){
    renderer.getDrawingBufferSize(viewport);
    const s=target.getResolutionScale();
    const w=Math.floor(viewport.x*s),h=Math.floor(viewport.y*s);
    if(!w||!h){timing.reset();return}
    // PassNode and RTTNode update once per Three frame, even if a
    // thumbnail or QA capture asks to render the same view twice.
    if(!enabled||frame===renderer.info.frame){render.render();return}
    history.setSize(w,h);
    target.renderTarget.setSize(w,h);
    timing.sample(w,h,hold,revision,(matrix,alpha)=>{
      toPrevious.value.copy(matrix);weight.value=alpha;
      render.render();
      frame=renderer.info.frame;
      // Contact always resets the sequence. No future sample can use
      // this frame as history, including the first frame after release.
      // Keep both texture bindings stable across the intro and gameplay.
      if(!hold)renderer.copyTextureToTexture(target.renderTarget.texture,history.texture);
    });
  }
  function suspend(){
    timing.reset();history.setSize(1,1);target.renderTarget.setSize(1,1);
  }
  function resolution(scale){target.setResolutionScale(scale);timing.reset()}
  return {image:target.rgb,weight,draw,resolution,suspend,configure};
}
