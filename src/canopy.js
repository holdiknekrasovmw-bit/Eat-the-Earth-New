// Render small openings in the crowns into the sunlight depth map. The
// pattern follows light rays, so all receiving surfaces see the same gaps,
// including the branches and leaves below the top of a crown.
import * as T from 'three/webgpu';
import { Fn, If, float, renderGroup, mix as blend, uniform, texture, vec2, vec3, vec4, modelWorldMatrix,
  positionGeometry, positionWorld, normalWorld, shadowPositionWorld, reference } from 'three/tsl';
import { V, rng, mix, sCurve } from './lib.js';
import { sunlight } from './day.js';
import { terrainDraw } from './terrain-view.js';
import { CutDraws } from './cut-draws.js';
import { SunMotion } from './sun-motion.js';

// A translation doesn't move a directional shadow on the ground. Reuse
// the street projection while its centre has moved at most 3 m (the
// shortest orthographic half-span is 49 m). Never delay a pending redraw,
// a growth refit, or a change in the sun's aim or roll over 0.1 texel
// across the depth range. Keep the original fit beyond street scale.
const rayDelta=V();
export function refitSun(sun,look,sunPoint,up,scale,cached){
  if(Math.abs(cached-scale)>.005*cached)return true;
  const shift=sun.target.position.distanceToSquared(look),sh=sun.shadow;
  if(sh.needsUpdate||scale>2){
    return shift>(scale*.47)**2||sun.position.distanceToSquared(sunPoint)>(scale*.52)**2;
  }
  if(shift>(3*scale)**2)return true;
  const tolerance=.1*(sh.camera.right-sh.camera.left)/(sh.mapSize.x*sh.camera.far);
  if(sh.camera.up.distanceToSquared(up)>tolerance*tolerance)return true;
  rayDelta.subVectors(sunPoint,look).multiplyScalar(1/scale)
    .addScaledVector(sun.target.position,1/cached).addScaledVector(sun.position,-1/cached);
  return rayDelta.lengthSq()>(106*tolerance)**2;
}

function crownDensity(){
  const n=384,random=rng(9328),data=new Float32Array(n*n);
  for(const [size,amp] of [[7,.18],[21,.23],[45,.32],[74,.19],[148,.08]]){
    const values=Float32Array.from({length:size*size},()=>random()-.5);
    for(let y=0;y<n;y++){
      const z=y*size/n,k=Math.floor(z),v=sCurve(z-k);
      const row=k*size,next=((k+1)%size)*size;
      for(let x=0;x<n;x++){
        const a=x*size/n,i=Math.floor(a),j=(i+1)%size,u=sCurve(a-i);
        data[y*n+x]+=amp*mix(mix(values[row+i],values[row+j],u),
                                mix(values[next+i],values[next+j],u),v);
      }
    }
  }
  const bytes=Uint8Array.from(data,v=>255*(.5+v));
  const map=new T.DataTexture(bytes,n,n,T.RedFormat);
  map.name='Gaps between sunlit boughs';
  map.minFilter=map.magFilter=T.LinearFilter;
  map.wrapT=map.wrapS=T.RepeatWrapping;
  map.needsUpdate=true;
  return map;
}

export function canopyShadows(scene){
  const across=V().crossVectors(sunlight,V(0,1,0)).normalize();
  const vertical=V().crossVectors(across,sunlight);
  const holes=uniform(.397),drift=uniform(.018);
  // Interpolate the undeformed position, keeping each gap attached to its
  // branch as the crown bends. The shadow pass moves the actual vertices.
  const rest=modelWorldMatrix.mul(vec4(positionGeometry,1)).xyz.toVarying('crownRest');
  const s=rest.dot(vec3(...across.toArray()));
  const t=rest.dot(vec3(...vertical.toArray()));
  const coord=vec2(s.add(rest.y.mul(drift)),t).div(7.3);
  const density=texture(crownDensity(),coord).level(0).r;
  const mask=density.greaterThan(holes).or(rest.y.lessThan(1.65));
  scene.traverse(o=>{
    if(!o.isMesh||!o.castShadow)return;
    const m=o.material;
    if(m.name==='Painted foliage'||m.name==='Folded leaves'){
      m.maskShadowNode=mask;
      // The standing crown leaves its wind material at the first cut.
      // Retain the same sun gaps on the exposed branch and its stump.
      if(m.userData.staticSkin)m.userData.staticSkin.maskShadowNode=mask;
    }
  });
  return {holes,drift};
}

// The hand owns layer 3, including the moving food and cutout leaves.
// Wind and foot contact only need layers 2 and 4 respectively. Don't walk
// thousands of old cuts or whole unrelated scenery groups just to reject
// them by layer. New actors and props still go through normal culling.
class ShadowDraws extends T.StandardDrawingPipeline{
  constructor(camera,root,scenery){
    super();this.camera=camera;this.root=root;this.scenery=scenery;
  }
  project(o,camera,order,list,clip){
    if(camera===this.camera){
      const mask=camera.layers.mask;
      if(this.root&&mask===(1<<3)&&o.isScene&&o.visible&&o===this.root.parent)o=this.root;
      if(this.scenery&&(mask===(1<<2)||mask===(1<<4))&&o.parent?.isScene){
        if(o.name==='Excavations'||((this.scenery.get(o)??mask)&mask)===0)return;
      }
    }
    super.project(o,camera,order,list,clip);
  }
}

// PCF reads only the depth texture. Keep the full depth attachment, but
// use a single channel for the unused color output on WebGPU. Three still
// uses this attachment for sizing, including live shadow-quality changes.
class StreetShadow extends T.ShadowNode{
  updateBefore(frame){
    // Wait until the regular draw. A second invalidation (growth, a
    // changed camera, Undo or a bite) must always win over a patch.
    if(!this.motion?.pending||this.shadow.needsUpdate||this.shadow.autoUpdate)return super.updateBefore(frame);
    this.patch=true;this.shadow.needsUpdate=true;
    try{super.updateBefore(frame)}
    finally{this.patch=false}
  }
  dispose(){
    this.motion?.dispose();
    super.dispose();
  }
  renderShadow(frame){
    const {renderer}=frame,prior=renderer.drawingPipeline;
    if(this.motion){
      const {shadow,shadowMap,motion}=this;
      if(this.patch&&(prior.constructor===T.StandardDrawingPipeline||prior instanceof CutDraws)){
        shadow.updateMatrices(this.light);
        if(motion.canPatch(renderer,shadow,shadowMap)){
          // ShadowNode.renderShadow calls setSize even when dimensions
          // agree. That resets the scissor to the full target. Matrices
          // are current and canPatch has already verified the map size.
          motion.render(renderer,shadowMap,()=>renderer.render(frame.scene,shadow.camera));
          motion.reset();
          return;
        }
      }
      super.renderShadow(frame);
      motion.remember(renderer,shadow.camera,shadowMap);
      return;
    }
    if(!this._draws||prior.constructor!==T.StandardDrawingPipeline&&!(prior instanceof CutDraws)){
      return super.renderShadow(frame);
    }
    renderer.drawingPipeline=this._draws;
    try{super.renderShadow(frame)}
    finally{renderer.drawingPipeline=prior}
  }
  setupShadowPosition(builder){
    super.setupShadowPosition(builder);
    const m=builder.material;
    if(m.name!=='Folded leaves'||!m.alphaTest)return;
    // A sprig's painted normal follows its bough, often pointing
    // through the thin sheet itself. Three adds normalWorld * normalBias
    // after this hook. Redirect that same offset along the light ray so
    // the receiver stays on the lit side without shifting the silhouette.
    const bias=reference('normalBias','float',this.shadow).setGroup(renderGroup);
    shadowPositionWorld.addAssign(this.toLight.sub(normalWorld).mul(bias));
  }
  getShadowRenderObjectFunction(renderer,shadow){
    // The sun sees a different part of the terrain than the player's eye.
    return this.submit??=terrainDraw(super.getShadowRenderObjectFunction(renderer,shadow));
  }
  setupRenderTarget(shadow,builder){
    const target=super.setupRenderTarget(shadow,builder);
    const {backend,shadowMap}=builder.renderer;
    if(backend.isWebGPUBackend&&shadowMap.type===T.PCFShadowMap&&!shadowMap.transmitted){
      target.shadowMap.texture.format=T.RedFormat;
    }
    return target;
  }
}

// Three checks xy and z <= 1 on a shadow lookup. With reversed depth,
// receivers beyond a light's far plane have z < 0 and would read even
// the clear depth as a solid occluder. Bound every light in depth too.
function bounded(light,casters,scenery,motion){
  const c=light.shadow.camera,axis=V();
  const equation=new T.Vector4();
  const depth=uniform(equation).setGroup(renderGroup).onRenderUpdate(()=>{
    axis.subVectors(light.position,light.target.position).normalize();
    const k=1/(c.far-c.near);
    return equation.set(-axis.x*k,-axis.y*k,-axis.z*k,(axis.dot(light.position)-c.near)*k);
  });
  const z=depth.dot(vec4(positionWorld,1));
  const w=z.smoothstep(0,.027).mul(z.smoothstep(.959,1).oneMinus());
  const shade=new StreetShadow(light);
  if(motion)shade.motion=motion;
  if(casters||scenery)shade._draws=new ShadowDraws(c,casters,scenery);
  shade.toLight=depth.xyz.negate().normalize();
  return blend(1,shade,w);
}
// The contact maps remain bound so a step, bite or teammate can light up
// immediately. Branch on the uniform before projecting into a dormant map.
// Even the faintest nonzero fade still uses the full filtered shadow.
function contactShade(light,gain,casters,scenery){
  const shade=bounded(light,casters,scenery);
  return Fn(()=>{
    const result=float(1).toVar();
    If(gain.notEqual(0),()=>{result.assign(blend(1,shade,gain))});
    return result;
  })();
}
// A bite out of a fixed building only changes a small set of sun rays.
// Update the original street depth in place when possible. Keep the
// close-up shadow camera available for renderers without partial clears.
export function localShade(sun,wind){
  const motion=new SunMotion(wind),dirty=new T.Box3();
  const light=new T.DirectionalLight(),sh=light.shadow,c=sh.camera;
  light.castShadow=true;light.name='Fresh cut';
  const span=6,spot=V(),axis=V(),delta=V();
  Object.assign(c,{left:-span,right:span,top:span,bottom:-span});
  c.layers.set(1);c.updateProjectionMatrix();
  sh.radius=sun.shadow.radius;sh.autoUpdate=false;
  const gain=uniform(0).setGroup(renderGroup);
  const origin=uniform(spot).setGroup(renderGroup),direction=uniform(axis).setGroup(renderGroup);
  let active=false;
  function reset(){
    active=false;gain.value=0;sh.needsUpdate=false;
    motion.reset();
  }
  function size(width){
    // This small map stays bound even when there are no fresh cuts.
    // Reallocating it on the next bite retires a texture that cached
    // street draws still sample. Allocate it once at full detail.
    const n=Math.max(128,Math.ceil(width*span/69/16)*16);
    sh.mapSize.set(n,n);
    reset();
  }
  function stamp(center,radius){
    if(sun.shadow.needsUpdate||motion.pending||radius>span*.65)return false;
    if(!active){
      const base=sun.shadow.camera;
      if(base.right>110)return false;
      // Switching to a different texel grid shifts dormer and branch
      // shadows across even untouched shingles. Repaint the same rays
      // with the same filter footprint. Once the fallback is in use,
      // keep it authoritative until the next full refresh.
      if(motion.depth&&motion.clear){
        dirty.min.copy(center).addScalar(-radius);dirty.max.copy(center).addScalar(radius);
        return motion.request(dirty);
      }
      spot.copy(center);
      axis.subVectors(sun.position,sun.target.position).normalize();
      // Match the street pass's near and far planes even for receivers
      // many metres down-sun, for example the sidewalk below a roof.
      delta.subVectors(spot,sun.target.position).projectOnPlane(axis);
      light.position.copy(sun.position).add(delta);
      light.target.position.copy(sun.target.position).add(delta);
      light.updateMatrixWorld();light.target.updateMatrixWorld();
      c.near=base.near;c.far=base.far;c.up.copy(base.up);c.updateProjectionMatrix();
      sh.bias=sun.shadow.bias;sh.normalBias=sun.shadow.normalBias;
      active=true;gain.value=1;
    }else if(delta.subVectors(center,spot).projectOnPlane(axis).length()+radius>span*.8)return false;
    sh.needsUpdate=true;
    return true;
  }
  const d=positionWorld.sub(origin);
  const planar=d.sub(direction.mul(d.dot(direction)));
  const weight=planar.dot(planar).smoothstep((span*.82)**2,(span*.97)**2).oneMinus().mul(gain);
  const street=bounded(sun,null,null,motion),fresh=bounded(light);
  const detail=Fn(()=>{
    const result=street.toVar();
    If(gain.notEqual(0),()=>{result.assign(blend(result,fresh,weight))});
    return result;
  })();
  // The planet and valley shaders already use all 16 texture bindings.
  // Wind-blown plants also have a static skin, but their live vertices
  // receive nearby moving shadows just like their severed branches.
  const shade=Fn(({material})=>{
    const {staticSkin,staticIcing}=material.userData;
    return (staticSkin&&!material.positionNode)||staticIcing||material.carried?street:detail;
  })();
  function sweep(bounds){
    if(active||sun.shadow.needsUpdate||!motion.depth)return false;
    return motion.request(bounds);
  }
  return {shade,stamp,sweep,reset,size};
}

// Two depth maps face the same sun, restricted to the moving trees. Roll the
// camera so the long texture dimension follows the street. Cars and houses
// retain their original high-resolution cached shadows.
export function movingShadows(scene,sun,wind,options){
  const soles=options.stepLight;
  const scenery=new WeakMap();
  const steps=soles?contactShade(soles.light,soles.gain,null,scenery):1;
  if(!wind){sun.shadow.shadowNode=bounded(sun).mul(steps);return null}
  const moving=new T.DirectionalLight();
  moving.position.copy(sun.position);
  moving.target.position.copy(sun.target.position);
  moving.castShadow=true;
  moving.updateMatrixWorld();moving.target.updateMatrixWorld();
  const sh=moving.shadow,c=sh.camera;
  c.up.set(0,0,1);
  sh.updateMatrices(moving);
  const bounds=new T.Box3(),box=new T.Box3(),m=new T.Matrix4();
  scene.updateMatrixWorld(true);
  // Only the original scenery owns swaying trees. Shoes, co-op players
  // and portrait rigs are separate scene children added after this pass.
  for(const root of scene.children)scenery.set(root,0);
  scene.traverse(obj=>{
    if(obj.userData.sway||obj.layers.isEnabled(2)||obj.layers.isEnabled(4)){
      let root=obj;
      while(root.parent&&root.parent!==scene)root=root.parent;
      scenery.set(root,scenery.get(root)|obj.layers.mask|(obj.userData.sway?1<<2:0));
    }
    if(!obj.isMesh||!obj.castShadow||obj.layers.isEnabled(3))return;
    if(!obj.userData.sway){obj.layers.enable(1);return}
    obj.layers.enable(2);
    const g=obj.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    m.multiplyMatrices(c.matrixWorldInverse,obj.matrixWorld);
    bounds.union(box.copy(g.boundingBox).applyMatrix4(m));
  });
  bounds.expandByScalar(.28);
  const {min,max}=bounds;
  Object.assign(c,{left:min.x,right:max.x,top:max.y,bottom:min.y,near:-max.z,far:-min.z+24});
  c.updateProjectionMatrix();
  c.layers.set(2);
  const w=max.x-min.x,h=max.y-min.y;
  sh.bias=-.000058;sh.normalBias=.011;sh.radius=1.1;
  sh.autoUpdate=false;
  sun.shadow.camera.layers.set(1);

  // Interpolate two actual casts bracketing the current time. This lets a
  // tiny gap in a leaf travel less than a texel per step without sparkling.
  // Alternate which map gets refreshed, including when scrubbing backwards.
  const next=moving.clone(),samples=[moving,next],rate=6;
  const local=options.localShadows?localShade(sun,wind):null;
  local?.size(options.shadowBudget??options.shadow);
  function setShadowSize(size){
    local?.reset();
    const height=Math.min(size,options.lite?3584:5376);
    for(const {shadow} of samples){
      shadow.mapSize.set(Math.ceil(height*w/h/16)*16,height);
      shadow.needsUpdate=true;
    }
  }
  setShadowSize(options.shadow);
  let fraction=0;
  const phase=uniform(0).setGroup(renderGroup).onRenderUpdate(()=>fraction);
  next.updateMatrixWorld();next.target.updateMatrixWorld();
  moving.name="Tree shade A";next.name="Tree shade B";
  const treeShade=blend(bounded(moving,null,scenery),bounded(next,null,scenery),phase);
  const hand=options.hand;
  // The hand casts in the same sun direction, on its own close layer.
  // Its shadow softens as the elbow returns to the body.
  const fingerShade=hand?contactShade(hand.castLight,hand.castGain,hand.reaching):1;
  sun.shadow.shadowNode=(local?.shade||bounded(sun)).mul(treeShade).mul(fingerShade).mul(steps);
  function update(t){
    const step=t*rate,k=Math.floor(step),odd=k&1;
    fraction=odd?1-(step-k):step-k;
    for(let i=k;i<=k+1;i++){
      const s=samples[i&1].shadow;
      if(s.camera.userData.treeTime===i/rate)continue;
      s.camera.userData.treeTime=i/rate;
      s.needsUpdate=true;
    }
  }
  update(wind.time);
  return {samples,phase,update,setShadowSize,local};
}
