// The contact shadow pass looks up the depth at 36 points around every
// pixel, up to hundreds of pixels away, and each neighbour searches in
// another direction. In the multisample buffer those points lie so far
// apart that the pass spends most of its time waiting for memory.
//
// It only ever reads the first sample. Copy that into a picture of its own
// first. Close to the pixel, where a fraction of a millimetre decides, it
// reads the same numbers as before. Farther out two bytes on a logarithmic
// scale are plenty, and twice as many of them fit in the GPU's cache.
import * as T from 'three/webgpu';
import {Fn,If,ivec2,outputStruct,screenCoordinate,texture,textureLoad,textureSize,uniform,uv,vec2,vec4} from 'three/tsl';
import GTAONode from 'three/addons/tsl/display/GTAONode.js';

export const close=16,levels=65535;
const quad=new T.QuadMesh();
let state;

// How many times the distance doubles between the lens and the farthest
// point that still searches beyond the exact pixels. Everything past the
// end of the scale is too far behind that point to touch it.
export function depthSpan({near,focal,radius,thickness,steps}){
  const longest=radius*((steps+2)/steps)**2;
  return Math.log2(Math.max(2,1.25*(longest*focal/close+thickness)/near));
}
// The same rounding as on the GPU, for tests.
export const encode=(depth,span)=>Math.round(Math.min(1,Math.max(0,-Math.log2(Math.max(depth,1e-30))/span))*levels);
export const decode=(n,span)=>2**(-n*span/levels);

export class ContactShadows extends GTAONode{
  constructor(depth,camera,plate,hand){
    const flat=new T.RenderTarget(1,1,{count:2,depthBuffer:false,generateMipmaps:false,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter});
    const [exact,coarse]=flat.textures;
    exact.name='Contact depth';exact.format=T.RedFormat;exact.type=T.FloatType;
    coarse.name='Contact depth, far';coarse.format=T.RGFormat;coarse.type=T.UnsignedByteType;
    const span=uniform(12);
    super(lookups(exact,coarse,span),null,camera);
    this.street=depth.passNode;this.plate=plate;this.flat=flat;this.span=span;
    const d=depth.load(ivec2(screenCoordinate.xy)).r.toVar();
    // A lifted bite appears in both lenses for a moment. Its duplicate
    // used to darken the whole slope, then vanish in one frame. Identify
    // just those shared pixels by depth and ease them behind the surface
    // for distant AO taps only. Keep exact depth for contact and normals.
    const distant=plate?Fn(()=>{
      const sample=d.toVar();
      If(hand.paired.greaterThan(0).and(hand.aoPull.greaterThan(0)),()=>{
        const z=this.street.getViewZNode().div(hand.unit).toVar();
        const match=plate.getViewZNode().sub(z).abs().lessThan(.00035);
        // Reversed depth is proportional to inverse distance near the eye.
        If(match,()=>{sample.mulAssign(z.div(z.sub(hand.aoPull.mul(.18))))});
      });
      return sample;
    })():d;
    // Two bytes in two channels. Every GPU can draw and read those.
    const n=distant.max(1e-30).log2().negate().div(span).clamp(0,1).mul(levels).round().toVar();
    const high=n.div(256).floor().toVar();
    this.copy=new T.NodeMaterial();
    this.copy.name='Contact depth';
    this.copy.fragmentNode=outputStruct(vec4(d,0,0,1),vec4(high.div(255),n.sub(high.mul(256)).div(255),0,1));
  }
  updateBefore(frame){
    const {renderer}=frame,{flat}=this;
    // The street itself has to be drawn before its depth can be copied.
    frame.updateBeforeNode(this.street);
    if(this.plate)frame.updateBeforeNode(this.plate);
    const {width,height}=this.street.renderTarget;
    flat.setSize(width,height);
    this.span.value=depthSpan({near:this._camera.near,focal:this._camera.projectionMatrix.elements[5]*height/2,
      radius:this.radius.value,thickness:this.thickness.value,steps:Math.ceil(this.samples.value/3)});
    state=T.RendererUtils.resetRendererState(renderer,state);
    quad.material=this.copy;quad.name='Contact depth';
    renderer.setRenderTarget(flat);
    quad.render(renderer);
    T.RendererUtils.restoreRendererState(renderer,state);
    super.updateBefore(frame);
  }
  // Give the memory back between visits. The next frame sizes it again.
  suspend(){this.flat.setSize(1,1)}
  dispose(){super.dispose();this.flat.dispose();this.copy.dispose()}
}

// Stands in for the depth buffer in Three's pass, and rounds every position
// to a texel the way Three does for a multisample buffer.
function lookups(exact,coarse,span){
  const node=texture(exact),size=vec2(textureSize(texture(exact),0));
  node.sample=at=>{
    const texel=ivec2(at.clamp(0,1).mul(size).floor().clamp(vec2(0),size.sub(1)));
    const away=at.mul(size).sub(uv().mul(size)).abs();
    const pair=textureLoad(coarse,texel).rg;
    const far=pair.x.mul(255*256).add(pair.y.mul(255)).mul(span.div(-levels)).exp2();
    return away.x.max(away.y).lessThan(close).select(textureLoad(exact,texel).r,far);
  };
  node.gather=()=>({sample:at=>{
    const corner=ivec2(at.mul(size).sub(.5).floor()),last=ivec2(size).sub(1);
    const tap=(x,y)=>textureLoad(exact,corner.add(ivec2(x,y)).clamp(ivec2(0),last)).r;
    return vec4(tap(0,1),tap(1,1),tap(1,0),tap(0,0));
  }});
  return node;
}
