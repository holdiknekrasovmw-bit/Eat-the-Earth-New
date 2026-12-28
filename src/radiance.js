// The painter's panorama supplies cloud placement and the colour of the
// sky. Restore the radiance of sunlit vapour and the solar aureole in
// linear light, before either the reflection capture or the film curve.
import { Fn, fog, mix, pmremTexture, positionView, positionWorld, reference, renderGroup,
  cameraPosition, uniform, vec3 } from 'three/tsl';
import {sunlight} from './day.js';

export function summerSky(cloud,higher,local){
  const sun=local.dot(vec3(sunlight)).clamp(0,1);
  const forward=sun.oneMinus();
  const aureole=forward.mul(42).add(1).pow(-1.6);
  const disc=sun.smoothstep(.99978,.99994);
  // A second, slightly higher sightline separates the warm edges of
  // the cumulus from their cool undersides, including in reflections.
  const sky=cloud.mul(vec3(.638,.795,.971));
  const horizon=local.y.smoothstep(.025,.32).oneMinus();
  const bank=cloud.r.smoothstep(.445,.781);
  const crest=cloud.r.smoothstep(.57,1);
  const cover=higher.r.smoothstep(.29,.93);
  const shade=mix(vec3(.441,.565,.773),vec3(1.129,1.153,1.218),crest);
  const rim=cover.oneMinus().mul(crest);
  const vapor=cloud.mul(shade).add(vec3(.491,.438,.395).mul(rim));
  return mix(sky,vapor,bank)
    .add(vec3(.136,.105,.078).mul(horizon).mul(bank.oneMinus()))
    .add(vec3(1,.87,.713).mul(disc.mul(108).add(aureole.mul(2.42)).add(sun.pow(4).mul(.137))));
}

// Use optical distance instead of filling everything beyond the block
// with one flat opaque colour. A thin low aerosol layer contributes most
// near the ground. A blue molecular tail keeps the high peaks distinct.
// The orthographic survey temporarily sets the same fog density to zero.
export function aerialPerspective(scene){
  const sun=uniform(sunlight.clone()).setGroup(renderGroup);
  const ray=positionWorld.sub(cameraPosition).normalize();
  const path=positionView.length().mul(reference('density','float',scene.fog).setGroup(renderGroup));
  const low=path.mul(.59).div(path.mul(.54).add(1));
  const optical=path.mul(.151).add(low).mul(path.smoothstep(.003,.119));
  const haze=optical.negate().exp().oneMinus();
  const distance=path.smoothstep(.045,2.29);
  const air=mix(vec3(.168,.272,.412),vec3(.323,.519,.725),distance);
  const forward=ray.dot(sun).max(0);
  const scatter=vec3(.51,.335,.112).mul(forward.pow(5).add(forward.mul(.19)));
  scene.fogNode=fog(air.add(scatter),haze);
  return sun;
}

// Cubemap parallax correction for shiny surfaces near the capture. Project
// the reflected ray onto the two building lines, tarmac and end of the
// street. Rays above the roofs see the sky at infinity. Retain Three's
// roughness-dependent GGX prefilter, Fresnel and clear-coat lobes.
export function streetEnvironment(map,eye){
  const fromEye=positionWorld.sub(vec3(eye));
  const local=fromEye.length().smoothstep(2.5,7.5).oneMinus();
  const direction=Fn(builder=>{
    const ray=builder.context.getUV(),rough=builder.context.getTextureLevel();
    // The sky already contributes diffuse energy via the street's baked
    // visibility and bounce field. Keep the specular lobe at full strength.
    if(rough.isConstNode&&rough.value===1)return ray;
    const plane=mix(vec3(-16,-eye.y,-14),vec3(10,1000,14),ray.sign().mul(.5).add(.5));
    const span=plane.sub(fromEye).abs().div(ray.abs().max(.0001));
    const t=span.x.min(span.y).min(span.z);
    const hit=fromEye.add(ray.mul(t));
    const below=hit.y.smoothstep(3.1,6.5).oneMinus();
    const gloss=rough.smoothstep(.23,.81).oneMinus();
    return mix(ray,hit.normalize(),below.mul(local).mul(gloss)).normalize();
  })();
  const energy=Fn(builder=>builder.context.getTextureLevel().smoothstep(.19,.709).oneMinus().mul(2.69).add(1))();
  return pmremTexture(map,direction).mul(energy);
}
