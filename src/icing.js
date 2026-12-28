// Wide cuts use a closed surface mesh. Coat the outside with the actual
// local paint, sampled at rest positions so lifting or turning the wrist
// never makes the icing slide across the bite.
import * as T from 'three/webgpu';
import {texture,uniform,vec2,vec3,atan,asin,mix} from 'three/tsl';
import {B,fieldUnit,geographic} from './earth-space.js';
import {PI,TAU} from './lib.js';
import {shorePaint} from './shore-paint.js';

let maps;
export function prepareIcing(renderer,scene,land,cached){
  // Bake the original houses, cars, streets and gardens once, before
  // the first cut. Only this little icing texture is used on the fork.
  const target=cached||new T.RenderTarget(512,768,{depthBuffer:true,generateMipmaps:true,
    minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter});
  const camera=new T.OrthographicCamera(-60,60,90,-90,.1,127);
  camera.position.set(0,95,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);
  target.texture.name='Sycamore Lane icing';
  if(!cached){
    const old=renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try{renderer.render(scene,camera)}finally{renderer.setRenderTarget(old)}
  }
  maps={street:target.texture,field:land.field,hills:land.hills,earth:land.skin.map,west:land.west};
  return target.texture;
}
export function coat(position,original){
  if(!maps)return original;
  const q=position.add(vec3(0,B,0));
  const direction=uniform(new T.Matrix3().setFromMatrix4(
    new T.Matrix4().makeRotationFromQuaternion(geographic))).mul(q.normalize());
  const east=atan(direction.z.negate(),direction.x).div(TAU).add(.5);
  const north=asin(direction.y.clamp(-1,1)).div(PI).add(.5);
  const world=texture(maps.earth,vec2(east,north)).rgb;
  const p=q.xz.mul(q.y.max(.1).reciprocal().mul(B/fieldUnit));
  const x=p.x.abs(),z=p.y.abs(),d=x.max(z).max(.01);
  const a=p.x.greaterThan(0).select(p.y.div(d).mul(.5).add(1.5),p.y.div(d).mul(-.5).add(3.5));
  const b=p.y.greaterThan(0).select(p.x.div(d).mul(-.5).add(2.5),p.x.div(d).mul(.5).add(.5));
  const arc=x.greaterThan(z).select(a,b).mul(.25);
  const distance=d.sub(108).max(0);
  const k=distance.mul(.102).add(.25).sqrt().sub(.5).div(.051*82);
  const foothills=texture(maps.hills,vec2(arc,k.oneMinus().saturate())).rgb;
  const basin=texture(maps.field,p.mul(vec2(1,-1)).div(216).add(.5)).rgb;
  const local=mix(basin,foothills,d.smoothstep(107,109));
  const shore=shorePaint(maps.west,q,arc);
  const far=mix(local,mix(shore.paint,world,shore.fade),p.length().smoothstep(125,221).max(q.y.smoothstep(0,900).oneMinus()));
  const lane=texture(maps.street,p.mul(vec2(1/8,-1/12)).add(.5)).rgb;
  const town=mix(lane,original,original.r.greaterThanEqual(0).select(.84,0));
  const edge=x.sub(4).max(z.sub(6));
  const neighborhood=edge.smoothstep(-.118,.04).oneMinus().mul(q.y.smoothstep(0,900));
  return mix(far,town,neighborhood);
}
