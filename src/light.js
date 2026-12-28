import {cameraPosition,positionWorld,texture,atan,asin} from 'three/tsl';
import {R,B,center,radiusAt} from './earth-space.js';
import {airProfile,horizonMask,diffuseHorizon,maxRecession} from './atmosphere.js';
import {totalVolume} from './dimensions.js';
import {fade} from './scalar.js';
import {night} from './atlas.js';
import { summerSky,aerialPerspective,streetEnvironment } from './radiance.js';
import { sunlight } from './day.js';
import { refitSun } from './canopy.js';
import * as T from 'three/webgpu';
import { If, Fn,pass, vec2, vec3, vec4, getViewPosition, mix, uv, uniform, textureSize } from 'three/tsl';
import BloomNode from 'three/addons/tsl/display/BloomNode.js';
import GTAONode from 'three/addons/tsl/display/GTAONode.js';
import { Surface, PI, TAU, V } from './lib.js';
import { skyMap } from './sky.js';
import { contactRays } from './sun-contact.js';
import { ContactShadows } from './contact-depth.js';
import { temporalResolve } from './temporal.js';
import { TerrainPass } from './terrain-view.js';
import { finish } from './finish.js';
import { focusTable,projectFilm } from './film-lens.js';
import { streetPaint } from './palette.js';
import { preparePaint } from './prepare-valley.js';

export async function textures(lite,gpu,background=false){
  const threaded=background&&gpu&&globalThis.navigator?.hardwareConcurrency>=6&&
    typeof Worker==='function'&&typeof OffscreenCanvas==='function';
  const [sky,stars,maps]=await Promise.all([skyMap(),night(lite,gpu),
    Promise.resolve().then(()=>streetPaint(threaded?preparePaint():null))]);
  return {sky,stars,...maps};
}
// The light path through the atmosphere shortens as actual altitude
// increases. The sky clears at the zenith first. The blue tangent rim
// follows the real limb, including when looking back at the horizon.
function skyDome(scene,{sky,stars}){
  const air=uniform(1),dip=uniform(0),width=uniform(.5);
  const clear=uniform(0),visibleStars=uniform(0),shell=uniform(1);
  const mask=horizonMask(),diffuse=diffuseHorizon(mask.values),loss=uniform(0);
  const strip=new T.DataTexture(diffuse.values,mask.values.length,1,T.RedFormat);
  strip.name='Air over intact cake';
  strip.wrapS=T.RepeatWrapping;
  strip.minFilter=strip.magFilter=T.LinearFilter;
  strip.needsUpdate=true;
  const rotation=uniform(new T.Matrix3());
  const ray=positionWorld.sub(cameraPosition).normalize();
  const local=rotation.mul(ray);
  const latitude=asin(local.y.clamp(-1,1));
  const v=latitude.add(PI/12).add(clear.mul(.38)).div(PI*105/180).saturate();
  const u=atan(local.x,local.z.negate()).div(TAU).add(.5);
  const cloud=texture(sky,vec2(u,v)).level(0).rgb;
  const az=atan(ray.x,ray.z.negate()).div(TAU).add(.5);
  const starsUV=vec2(az,asin(ray.y.clamp(-1,1)).div(PI).add(.5));
  const cosmos=texture(stars,starsUV).level(0).rgb;
  const above=latitude.add(dip);
  const span=above.abs().div(width);
  const rim=span.mul(span).mul(-2).exp().mul(air.sqrt());
  const delta=texture(strip,vec2(u,.5)).level(0).r.oneMinus();
  const drop=delta.mul(delta).mul(loss);
  const distant=drop.smoothstep(0,1).oneMinus().mul(drop.mul(-2.15).exp()).mul(shell);
  const glow=vec3(.085,.322,.781).mul(rim.mul(air.oneMinus())).mul(distant);
  // Clear the near cumulus before the stars appear. Looking straight up
  // gives a shorter path through the air than looking across the ridges.
  const zenith=above.smoothstep(.035,.68);
  const blue=mix(vec3(.358,.669,1),vec3(.024,.205,.715),above.smoothstep(0,.208));
  const high=mix(blue,vec3(.003,.053,.242),zenith).mul(mix(1,air,zenith));
  const higher=texture(sky,vec2(u,v.add(.013))).level(0).rgb;
  const space=cosmos.mul(.68).mul(visibleStars);
  // The closest approach of the sightline to Earth's centre gives the
  // column height in metres. Keep the bright inner edge and long blue
  // falloff from the film, including when facing away from Sycamore Lane.
  const eye=cameraPosition.add(vec3(0,B,0));
  const along=ray.dot(eye).negate().div(eye.length().max(1));
  const height=eye.cross(ray).length().sub(R).add(drop.mul(maxRecession));
  const column=height.max(0).div(-47500).exp().mul(along.smoothstep(0,.21)).mul(air.oneMinus());
  const scattering=vec3(.027,.225,.86).mul(column)
    .add(vec3(.19,.55,.82).mul(column.pow(4.3)))
    .add(vec3(.005,.021,.096).mul(column.pow(.32)));
  const outer=scattering.mul(height.smoothstep(-16800,-1800)).mul(distant);
  const m=new T.MeshBasicNodeMaterial({side:T.BackSide,depthWrite:false,fog:false});
  // At street altitude air is exactly one, so the atmosphere has no
  // outer rim, the stars have zero gain and the clouds are fully visible.
  // After the clouds clear their two texture reads can also be skipped.
  m.colorNode=Fn(()=>{
    const color=vec3(0).toVar();
    If(clear.lessThan(1),()=>{color.assign(summerSky(cloud,higher,local))});
    If(air.lessThan(1),()=>{
      color.assign(mix(color,high,clear).mul(air).add(space).add(glow).add(outer));
    });
    return color;
  })();
  const skyMesh=new T.Mesh(new T.SphereGeometry(1,64,40),m);
  skyMesh.name='August afternoon';skyMesh.renderOrder=-1000;
  skyMesh.scale.setScalar(460);skyMesh.frustumCulled=false;
  scene.add(skyMesh);
  const rot=new T.Matrix4();
  skyMesh.weather=(camera,frame,h,ground,params)=>{
    skyMesh.position.copy(camera.position);skyMesh.scale.setScalar(.88*camera.far);
    rotation.value.setFromMatrix4(rot.makeRotationFromQuaternion(frame)).transpose();
    const finished=ground?.root.visible===false;
    const profile=airProfile(h,camera.bodySize,finished);
    air.value=profile.air;dip.value=profile.dip;width.value=profile.width;
    clear.value=profile.clear;visibleStars.value=profile.stars;
    shell.value=finished?0:1;
    // A few missing mountains don't punch holes in the entire sky.
    // Recede towards the remaining crust only as the globe breaks up.
    loss.value=fade(.003,.24,(ground?.eaten||0)/(totalVolume*1e6));
    if(!finished&&loss.value>0&&mask.update(camera.position,frame,ground?.cells,ground?.revision)){
      diffuse.update();strip.needsUpdate=true;
    }
    if(params?.grade)params.grade.value=profile.grade;
  };
  return skyMesh;
}
export function daylight(renderer,scene,tex,options){
  scene.background=new T.Color(0xa6d5f4);
  scene.fog=new T.FogExp2(0xa5d6ed,.00316);
  const sky=skyDome(scene,tex),sunRay=aerialPerspective(scene);
  options.sunDirection=sunRay;
  renderer.toneMapping=T.NoToneMapping;
  renderer.toneMappingExposure=1;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const sun=new T.DirectionalLight(0xffe8c9,5.52);
  const target=V(0,3,0);
  sun.position.copy(sunlight.clone().multiplyScalar(106)).add(target);
  sun.target.position.copy(target);sun.castShadow=true;
  const sh=sun.shadow,extent=69;
  Object.assign(sh.camera,{left:-extent,right:extent,top:54,bottom:-49,near:1,far:206});
  sh.camera.updateProjectionMatrix();
  const c=sh.camera;
  let cached=1,baseBias;
  function setShadowSize(width){
    sh.mapSize.set(width,Math.round(width*(c.top-c.bottom)/(c.right-c.left)));
    // Keep the shadow test clear of the cut surface at lower resolutions.
    // Otherwise each tiny wall can draw a diagonal band over a flat panel.
    const texelScale=T.MathUtils.clamp(6656/width,1,2.1);
    sh.bias=-.000025*texelScale;
    baseBias=.0118*texelScale+.0012*(texelScale-1);
    sh.normalBias=baseBias*cached;
    sh.needsUpdate=true;
  }
  setShadowSize(options.shadow);
  sh.radius=.68;
  sh.autoUpdate=false;
  const hemi=new T.HemisphereLight(0xafccff,0xffba83,.69);
  scene.add(sun,sun.target,hemi);
  const local=V(),look=V(),sunPoint=V(),up=V();
  function clip(camera){
    // Inside a deep bite, keep both the opposite rim and nearby
    // filling visible. The street's fog distance is too short for
    // someone whose eyes are a kilometre above a crater floor.
    const altitude=Math.max(0,radiusAt(camera.position)-R-16.2,
      (radiusAt(camera.position)-camera.footing.ground)*fade(42,800,camera.bodySize));
    const size=camera.bodySize;
    // Haze is distance based. Mountains remain on the horizon through
    // the entire climb. Every mesh uses the same lens and depth buffer.
    const density=.00316/(1+altitude/19+altitude**2/54600);
    const far=Math.min(2.12*R+altitude+1450,Math.max(2360,4.3/density));
    const near=Math.max(renderer.reversedDepthBuffer?.036:.083,.0044*size);
    if(camera.far!==far||camera.near!==near){
      camera.near=near;camera.far=far;camera.updateProjectionMatrix();
    }
    return {altitude,density};
  }
  function update(camera,frame,params,ground){
    const size=camera.bodySize,{altitude,density}=clip(camera);
    sky.weather(camera,frame,altitude,ground,params);
    scene.fog.density=density*Math.exp(-altitude/23500);
    sunRay.value.copy(sunlight).applyQuaternion(frame);
    if(params?.occ){
      const reach=1+.22*(size-1);
      params.occ.radius.value=.617*reach;params.occ.thickness.value=.753*reach;
    }
    const stride=Math.min(1.86*R,Math.max(0,size-4)*1.56);
    const scale=1+stride/extent;
    local.set(0,1,0).applyQuaternion(frame);
    hemi.position.copy(local);
    up.set(0,1,0).applyQuaternion(frame);
    look.copy(local).multiplyScalar(camera.footing.ground).add(center);
    // Keep the full street shadow cache stable while walking on the block.
    const follow=fade(13,52,look.length())*fade(1.4*R,.81*R,stride);
    look.lerp(target,1-follow);
    if(stride>R*.81)look.lerp(center,fade(.81*R,1.4*R,stride));
    sunPoint.copy(sunlight).applyQuaternion(frame).multiplyScalar(106*scale).add(look);
    if(refitSun(sun,look,sunPoint,up,scale,cached)){
      cached=scale;
      sun.position.copy(sunPoint);sun.target.position.copy(look);
      Object.assign(c,{left:-extent*scale,right:extent*scale,top:54*scale,bottom:-49*scale,
        near:scale,far:206*scale});
      c.up.copy(up);c.updateProjectionMatrix();
      sh.normalBias=baseBias*scale;
      sh.needsUpdate=true;
    }
  }
  return {sun,hemi,sky,clip,update,setShadowSize};
}
export function reflections(renderer,scene,vehicles,lights,options,cached){
  const probe=cached||new T.CubeRenderTarget(options.probe,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipMapLinearFilter
  });
  const camera=new T.CubeCamera(.09,2400,probe);
  camera.position.set(2.97,1.27,10);
  probe.texture.name='August street / linear HDR';
  if(!cached){
    const shown=vehicles.visible;
    vehicles.visible=false;
    try{camera.update(renderer,scene)}finally{vehicles.visible=shown}
  }
  scene.environment=probe.texture;
  scene.environmentNode=streetEnvironment(probe.texture,camera.position);
  scene.environmentIntensity=.193;
  lights.sun.shadow.needsUpdate=true;
  return probe;
}
// Clean up the low-resolution occlusion without blurring the color image or
// sun shadows. Relative inverse depth rejects taps across silhouette edges.
function contact(aoMap,depth,params,renderer){
  const pixel=vec2(1).div(textureSize(aoMap)).mul(1.17);
  const center=(renderer.reversedDepthBuffer?depth.r:depth.r.oneMinus()).add(.00008);
  let sum=aoMap.r.mul(2.1),total=2.1;
  for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
    const pos=uv().add(pixel.mul(vec2(x,y)));
    const sample=depth.sample(pos).r;
    const diff=depth.r.sub(sample).abs().div(center);
    const w=diff.smoothstep(.002,.024).oneMinus().mul(x*y===0?1:.67);
    sum=sum.add(aoMap.sample(pos).r.mul(w));
    total=w.add(total);
  }
  params.clean=uniform(.91);
  return mix(aoMap.r,sum.div(total),params.clean);
}
// Keep the film graph (and its live story uniforms) in place. When an
// effect is switched off, skip both its GPU passes and its contribution
// to the image. Prime each target once so its texture binding is valid.
function optionalPass(Pass){
  return class extends Pass{
    enabled=uniform(1);
    updateBefore(frame){
      if(this.enabled.value||!this.primed){
        super.updateBefore(frame);
        this.primed=true;
      }
    }
  };
}
const ContactPass=optionalPass(GTAONode),FlatContactPass=optionalPass(ContactShadows);
const BloomPass=optionalPass(BloomNode);
export function film(renderer,scene,camera,options){
  const render=new T.RenderPipeline(renderer);
  // Both scenes clear and redraw the entire frame. Only the resolved
  // colors are read later, so the GPU can drop the individual color
  // samples after resolving. Keep multisample depth for contact and AO.
  const sceneTarget={samples:options.sceneSamples,storeMultisampledColorBuffer:false};
  const main=new TerrainPass(scene,camera,sceneTarget);
  main.share(renderer.backend);
  const plate=options.hand?pass(options.hand.scene,options.hand.camera,{...sceneTarget}):null;
  const color=main.getTextureNode('output'),depth=main.getTextureNode('depth');
  const params={dark:uniform(.216),gain:uniform(1.102),vignette:uniform(.231)};
  let rgb=color.rgb;
  if(options.ambient){
    // Drawing into a float picture is not certain in compatibility mode.
    const occ=renderer.reversedDepthBuffer&&!renderer.backend.compatibilityMode?
      new FlatContactPass(depth,camera,plate,options.hand):new ContactPass(depth,null,camera);
    occ.resolutionScale=options.aoScale;
    occ.radius.value=.617;occ.thickness.value=.753;
    occ.scale.value=1.83;occ.samples.value=options.lite?8:16;
    const visibility=contact(occ.getTextureNode(),depth,params,renderer);
    let shade=mix(params.dark,1,visibility);
    if(renderer.reversedDepthBuffer&&options.sunDirection){
      const close=contactRays(camera,options,depth,params);
      const lit=color.rgb.dot(vec3(.22,.68,.1)).smoothstep(.013,.29);
      shade=shade.mul(close.mul(lit.mul(.73).add(.27)).oneMinus());
    }
    rgb=Fn(()=>{
      const result=color.rgb.toVar();
      If(occ.enabled.greaterThan(0),()=>{result.mulAssign(shade)});
      return result;
    })();
    params.occ=occ;
  }
  if(options.glow){
    const glow=new BloomPass(color,.124,.385,1.028);
    glow.setResolutionScale(options.lite?.212:.328);
    const base=rgb;
    rgb=Fn(()=>{
      const result=base.toVar();
      If(glow.enabled.greaterThan(0),()=>{result.addAssign(glow.rgb.mul(vec3(1,.858,.691)))});
      return result;
    })();
    params.glow=glow;
  }
  const temporal=options.temporal?temporalResolve(renderer,camera,color,depth,rgb):null;
  if(temporal){rgb=temporal.image;params.temporal=temporal.weight}
  if(options.portraits)rgb=options.portraits.sample(main,rgb);
  if(options.hand){
    const hand=options.hand;
    const over=plate.getTextureNode('output');
    const lens=params.filmLens=uniform(new T.Vector4(0,0,0,0));
    if(renderer.backend.isWebGPUBackend){
      // During the picnic, focus on the tabletop. Reuse the
      // existing street pass and leave the food/hand layer untouched.
      // No extra targets or sample taps in the street game.
      const focus=params.introFocus=uniform(0),sharp=rgb;
      rgb=Fn(()=>{
        const result=sharp.toVar();
        If(focus.greaterThan(.00003).and(over.a.lessThan(.999)),()=>{
          const size=vec2(textureSize(color,0));
          const step=vec2(size.y.div(size.x),1).mul(focus).mul(options.lite?.575:1);
          const sum=color.rgb.toVar();
          const n=options.lite?13:24;
          for(let i=0;i<n;i++){
            const a=2.399963*i,r=Math.sqrt((i+.5)/n);
            const sample=uv().add(step.mul(vec2(Math.cos(a)*r,Math.sin(a)*r)));
            sum.addAssign(color.sample(sample).level(0).rgb);
          }
          result.assign(mix(result,sum.div(n+1),focus.smoothstep(0,.0014)));
        });
        return result;
      })();
    }
    // The open cut remains in the street pass. Keep the crumb, paint
    // and sunlit rim sharp throughout pickup and the trip to the lips.
    // View-space depths let the actual points of the tines pass under
    // the shell without a change of lens or an abrupt relighting.
    const handZ=plate.getViewZNode(),surfaceZ=main.getViewZNode();
    const projection=uniform(camera.projectionMatrixInverse);
    const contactField=Fn(()=>{
      const result=vec2(1,0).toVar();
      If(hand.contactBlend.greaterThan(.001),()=>{
        // Evaluate only where a visible world point is near the utensil.
        // Use the actual curved metal in fork space, including the space
        // between the tines. A raised curb and a vertical door need no
        // special case and the impressions never slide across the view.
        const surface=getViewPosition(uv(),depth.r,projection);
        const p=hand.intoFork.mul(vec4(surface.div(hand.unit).add(hand.eyeShift),1)).xyz.toVar();
        const radius=p.length().toVar();
        If(radius.lessThan(.108),()=>{
          // The same rails that bind the cake also shade the working
          // edge. Uniforms point to live tool coordinates across swaps.
          const nearest=vec3(0).toVar();
          const d2=radius.mul(radius).add(1).toVar();
          for(const path of hand.tracks){
            let a=uniform(path[0]);
            for(const j of [4,8,12]){
              const b=uniform(path[j]);
              const segment=b.sub(a);
              const t=p.sub(a).dot(segment).div(segment.dot(segment).max(.000000001)).clamp(0,1);
              const closest=a.add(segment.mul(t));
              const dir=p.sub(closest),test=dir.dot(dir);
              nearest.assign(test.lessThan(d2).select(closest,nearest));
              d2.assign(test.min(d2));
              a=b;
            }
          }
          const x=nearest.x,d=d2.sqrt();
          const groove=d.smoothstep(.00041,.0049).oneMinus();
          const shadow=d.smoothstep(.0007,.0126).oneMinus().mul(.24)
             .add(d.smoothstep(.00052,.00375).oneMinus().mul(.289));
          const edge=p.x.sub(x).mul(67).mul(groove).mul(hand.pressure);
          const underneath=radius.smoothstep(.024,.094).oneMinus();
          const dim=shadow.add(underneath.mul(.086).add(edge)).mul(hand.contactBlend);
          result.assign(vec2(dim.oneMinus(),groove.mul(hand.pressure).mul(.0015)));
        });
      });
      return result;
    })();
    // With the food present in both passes, equal depths must prefer
    // the street. As the fork clears the cut, dissolve only those matching
    // fragments. The tines themselves stay in front when they're exposed.
    const gap=handZ.sub(surfaceZ.div(hand.unit));
    const pierced=gap.add(contactField.y).smoothstep(-.00039,.00019);
    const seated=mix(pierced,gap.smoothstep(.000035,.00031),hand.paired);
    const street=rgb;
    const close=renderer.backend.isWebGPUBackend?focusTable(over,handZ,lens,options.lite):over;
    rgb=Fn(()=>{
      const base=street.toVar(),coverage=vec2(1).toVar();
      // At rest the utensil is wholly in front. Avoid both full-screen
      // depth fetches until the very first nonzero fraction of contact.
      If(hand.contactBlend.notEqual(0),()=>{
        coverage.assign(vec2(mix(1,seated,hand.contactBlend),contactField.x));
      });
      return base.mul(coverage.y).mul(close.a.mul(coverage.x).oneMinus()).add(close.rgb.mul(coverage.x));
    })();
    params.plate=plate;
  }
  const q=uv().sub(.5);
  const falloff=q.dot(q).mul(params.vignette).oneMinus();
  render.outputColorTransform=false;
  render.outputNode=projectFilm(finish(rgb.mul(falloff).mul(params.gain),params),params);
  // Views keep their cut geometry for visits and undo. Full resolution
  // multisample buffers can be discarded between visits. PassNode resizes
  // both targets before it draws the next frame at the current viewport.
  function suspend(){
    main.setSize(1,1);
    params.plate?.setSize(1,1);
    params.occ?.suspend?.();
    temporal?.suspend();
  }
  function resolution(f){
    main.setResolutionScale(f);
    params.plate?.setResolutionScale(f);
    temporal?.resolution(f);
  }
  const snapshot={};
  function draw(hold=false,revision=0){
    // A thrown draw skips Three r187's normal end-of-pass cleanup. A
    // retry must target the canvas, never sample the same texture it is
    // writing. Keep one reusable snapshot at the outermost render only.
    T.RendererUtils.saveRendererAndSceneState(renderer,scene,snapshot);
    const {contextNode,lighting,_callDepth,_currentRenderContext,_currentRenderObjectFunction,
      _handleObjectFunction,_currentRenderBundle,_currentSourceMaterial}=renderer;
    const mask=camera.layers.mask,depth=lighting._cache.length,frame=renderer._nodes.nodeFrame;
    const renderId=frame.renderId;
    try{
      params.alignShadows?.();
      if(temporal)temporal.draw(render,hold,revision);
      else render.render();
    }catch(error){
      T.RendererUtils.restoreRendererAndSceneState(renderer,scene,snapshot);
      Object.assign(renderer,{contextNode,lighting,_callDepth,_currentRenderContext,_currentRenderObjectFunction,
        _handleObjectFunction,_currentRenderBundle,_currentSourceMaterial});
      camera.layers.mask=mask;
      lighting._cache.length=depth;
      frame.renderId=renderId;
      throw error;
    }
  }
  function effects(settings){
    if(params.occ)params.occ.enabled.value=Number(settings.ambient);
    if(params.glow)params.glow.enabled.value=Number(settings.glow);
    temporal?.configure(settings.temporal);
  }
  return {render:draw,params,main,suspend,resolution,effects};
}
