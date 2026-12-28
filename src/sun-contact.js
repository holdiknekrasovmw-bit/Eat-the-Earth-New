// Short, screen-space solar contact rays. The cached shadow map spans
// the street, so a tine, spoke, railing or loose crust can be narrower
// than one sun texel. Recheck just the last few centimetres on the depth
// buffer. Gaps and moving objects participate without another scene draw.
import * as T from 'three/webgpu';
import {Fn,If,uniform,float,uv,vec2,vec4,textureSize} from 'three/tsl';

export function contactRays(camera,options,depth,params){
  const sun=new T.Vector3(),clip=uniform(new T.Vector4());
  const lens=uniform(new T.Vector2()),strength=uniform(.41);
  const steps=options.lite?[.12,.29,.57,.97]:[.062,.138,.24,.374,.543,.741,.971];
  params.contactStrength=strength;
  params.alignShadows=()=>{
    const matrix=camera.projectionMatrix;
    const e=matrix.elements;
    const length=.154*(1+.15*(Math.min(camera.bodySize||1,139)-1));
    sun.copy(options.sunDirection.value).transformDirection(camera.matrixWorldInverse);
    clip.value.set(sun.x,sun.y,sun.z,0).applyMatrix4(matrix);
    lens.value.set(e[10],length/e[14]);
  };
  return Fn(()=>{
    const d=depth.r.toVar();
    const dim=vec2(textureSize(depth,0)),pixel=dim.y.reciprocal();
    const scale=d.add(lens.x).mul(lens.y).min(.057).toVar();
    const shadow=float(0).toVar();
    If(scale.greaterThan(pixel.mul(2)).and(d.greaterThan(.000001)),()=>{
      const ndc=vec4(uv().mul(vec2(2,-2)).add(vec2(-1,1)),d,1);
      const bias=pixel.mul(.83).add(scale.mul(.023));
      for(const t of steps){
        const at=ndc.add(clip.mul(scale.mul(t))).toVar();
        const delta=at.xy.div(at.w).mul(vec2(.5,-.5));
        const sample=depth.sample(delta.add(.5)).level(0).r.toVar();
        const gap=sample.sub(at.z.div(at.w)).div(sample.add(lens.x).max(.000001));
        const hit=gap.smoothstep(bias,bias.mul(2.1))
          .mul(gap.smoothstep(scale.mul(.42),scale.mul(1.19)).oneMinus());
        const margin=delta.abs();
        const edge=margin.x.max(margin.y).smoothstep(.482,.5).oneMinus();
        shadow.assign(shadow.max(hit.mul(edge).mul(1-.53*t)));
      }
    });
    return shadow.mul(strength).mul(scale.smoothstep(pixel.mul(2),pixel.mul(6)));
  })();
}
