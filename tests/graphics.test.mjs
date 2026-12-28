import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {lights,texture,uniform} from 'three/tsl';
import {temporalResolve} from '../src/temporal.js';
import {movingShadows} from '../src/canopy.js';
import {TerrainPass} from '../src/terrain-view.js';
import {
  presets,graphicsPreset,readGraphics,saveGraphics,shadowSize,pixelRatio
} from '../src/graphics.js';

test('quality keeps existing caps, while lower scales reduce both axes after device clamping',()=>{
  for(const [w,h,dpr,budget,limit] of [[390,844,3,1100000,3584],[1920,1080,2,2140000,6656],[1280,720,1,2140000,4096]]){
    const native=Math.min(dpr,Math.sqrt(budget/(w*h)));
    let pixels=0,previous=0;
    for(const [preset,values] of Object.entries(presets)){
      assert.equal(graphicsPreset(values),preset);
      const ratio=pixelRatio(w,h,dpr,budget,values.scale);
      const count=Math.floor(w*ratio)*Math.floor(h*ratio);
      const width=shadowSize(limit,values.shadows);
      assert(count>pixels&&count<=budget);
      assert(width>previous&&width<=limit);
      pixels=count;previous=width;
      if(preset==='Quality'){
        assert.equal(ratio,native);
        assert.equal(width,limit);
      }
    }
  }
  const ratio=pixelRatio(1280,720,1,2140000,70);
  assert.deepEqual([Math.floor(1280*ratio),Math.floor(720*ratio)],[896,504]);
});

test('unsupported post effects do not force the preset to Custom on fallback hardware',()=>{
  const profile={...presets.Quality,ambient:false,temporal:false};
  assert.equal(graphicsPreset(profile),'Custom');
  assert.equal(graphicsPreset(profile,{ambient:false,temporal:false}),'Quality');
  assert.equal(graphicsPreset({...profile,glow:false},{ambient:false,temporal:false}),'Custom');
});

test('launch presets override saved graphics without changing the device or the preset',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const saved={...presets.Balanced,glow:false};
  const data=new Map([['earth-cake.graphics.v1',JSON.stringify(saved)]]);
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)
    }});
    for(const [name,values] of Object.entries(presets)){
      const current=readGraphics(new URLSearchParams('room=ABC123&quality='+name.toLowerCase()));
      assert.deepEqual(current,values);
      assert.notEqual(current,values);
    }
    for(const flags of ['','quality=','quality=Custom','quality=constructor','lite']){
      assert.deepEqual(readGraphics(new URLSearchParams(flags)),saved);
    }
    Object.defineProperty(globalThis,'localStorage',{get(){throw Error('storage disabled')}});
    assert.deepEqual(readGraphics(new URLSearchParams('quality=Performance')),presets.Performance);
  }finally{
    if(original)Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  }
});

test('graphics survive outside world saves and tolerate malformed or denied storage',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const data=new Map([['world','unchanged']]);
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)
    }});
    assert.deepEqual(readGraphics(),presets.Quality);
    const custom={...presets.Balanced,ambient:true,glow:false};
    assert.equal(saveGraphics(custom),true);
    assert.deepEqual(readGraphics(),custom);
    assert.equal(data.get('world'),'unchanged');
    assert.equal(data.size,2);
    const key='earth-cake.graphics.v1';
    data.set(key,'{');
    assert.deepEqual(readGraphics(),presets.Quality);
    data.set(key,'{"scale":-1,"ambient":"no","shadows":"Ultra","temporal":false,"other":4}');
    assert.deepEqual(readGraphics(),{...presets.Quality,temporal:false});
    Object.defineProperty(globalThis,'localStorage',{get(){throw Error('storage disabled')}});
    assert.equal(saveGraphics(custom),false);
    assert.deepEqual(readGraphics(),presets.Quality);
  }finally{
    if(original)Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  }
});

test('changing shadow quality refreshes both sway samples even if wind time stands still',()=>{
  const scene=new T.Scene(),sun=new T.DirectionalLight();
  const tree=new T.Mesh(new T.BoxGeometry(5,14,7),new T.MeshStandardMaterial());
  tree.castShadow=true;tree.userData.sway=true;scene.add(tree);
  const moving=movingShadows(scene,sun,{time:0},{shadow:6656,lite:false,localShadows:true});
  // The first bite after switching must not destroy the depth texture
  // used by cached street draws. Keep the contact target allocated.
  let resized=false,cleared=0;
  const {reset}=moving.local;
  moving.local.size=()=>{resized=true};
  moving.local.reset=()=>{cleared++;reset()};
  const original=moving.samples.map(({shadow})=>shadow.mapSize.clone());
  for(const {shadow} of moving.samples)shadow.needsUpdate=false;
  moving.setShadowSize(2400);moving.update(0);
  for(const {shadow} of moving.samples){
    assert(shadow.needsUpdate);
    assert.equal(shadow.mapSize.y,2400);
    assert.equal(shadow.mapSize.x%16,0);
  }
  moving.setShadowSize(6656);
  assert(!resized);
  assert.equal(cleared,2);
  assert.deepEqual(moving.samples.map(({shadow})=>shadow.mapSize),original);
});

test('returning to the same shadow size rebinds even previously hidden street objects',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const pass=new TerrainPass(scene,camera,{});
  let renewals=0;
  pass.steady={renew(){renewals++}};
  const hidden=new T.Mesh();
  hidden.visible=false;
  const _monitor={renderObjects:new WeakMap()};
  const street={scene,camera,_monitor,object:hidden},other={scene,camera:camera.clone(),_monitor};
  _monitor.renderObjects.set(street,{}).set(other,{});
  pass.refreshShadows({_objects:{_renderObjects:new Set([street,other,{scene,camera}])}});
  assert.equal(renewals,1);
  assert(!_monitor.renderObjects.has(street));
  assert(_monitor.renderObjects.has(other));
});

test('street shadows retain every depth map and PCF tap when spare color channels are dropped',()=>{
  // Compile with the installed Three shader generator, without a window or GPU.
  const renderer=new T.WebGPURenderer({canvas:{width:1,height:1}});
  renderer._bindings={getSharedBindGroup:group=>group};
  renderer.backend.capabilities.getUniformBufferLimit=()=>65536;
  renderer.hasCompatibility=()=>true;renderer.hasFeature=()=>false;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),sun=new T.DirectionalLight(),camera=new T.PerspectiveCamera();
  camera.coordinateSystem=T.WebGPUCoordinateSystem;
  const tree=new T.Mesh(new T.BoxGeometry(5,14,7),new T.MeshStandardMaterial());
  tree.castShadow=tree.receiveShadow=tree.userData.sway=true;
  const hand={castLight:new T.DirectionalLight(),castGain:uniform(0)};
  const stepLight={light:new T.DirectionalLight(),gain:uniform(0)};
  sun.castShadow=hand.castLight.castShadow=stepLight.light.castShadow=true;
  sun.shadow.mapSize.set(6656,4968);
  scene.add(sun,tree);
  movingShadows(scene,sun,{time:0},{shadow:6656,lite:false,hand,stepLight,localShadows:true});
  const builder=new T.WGSLNodeBuilder(tree,renderer);
  builder.scene=scene;builder.camera=camera;builder.lightsNode=lights([sun]);
  builder.build();
  const passes=builder.updateBeforeNodes.filter(node=>node.isShadowNode);
  assert.equal(passes.length,6);
  assert.equal(builder.fragmentShader.match(/textureSampleCompare\(/g).length,6*5);
  for(const node of passes){
    const {shadow,shadowMap}=node;
    const standard=new T.ShadowNode(node.light).setupRenderTarget(shadow,builder);
    assert.equal(shadowMap.texture.format,T.RedFormat);
    const depth=shadowMap.depthTexture;
    assert.deepEqual([depth.image.width,depth.image.height],shadow.mapSize.toArray());
    assert.equal(depth.type,standard.depthTexture.type);
    assert.equal(depth.compareFunction,standard.depthTexture.compareFunction);
    assert.equal(depth.minFilter,T.LinearFilter);assert.equal(depth.magFilter,T.LinearFilter);
    renderer.shadowMap.transmitted=true;
    assert.equal(node.setupRenderTarget(shadow,builder).shadowMap.texture.format,T.RGBAFormat);
    renderer.shadowMap.transmitted=false;
  }
});

test('turning temporal AA off removes jitter and copies, then re-enabling starts with fresh history',()=>{
  const camera=new T.PerspectiveCamera(54,16/9,.03,1000),base=camera.projectionMatrix.clone();
  let copies=0,jittered;
  const renderer={
    getDrawingBufferSize:target=>target.set(960,540),info:{frame:0},
    copyTextureToTexture:()=>{copies++}
  };
  const color=texture(new T.Texture()),depth=texture(new T.DepthTexture(960,540));
  const taa=temporalResolve(renderer,camera,color,depth,color.rgb);
  function draw(){
    renderer.info.frame++;
    taa.draw({render(){jittered=!base.equals(camera.projectionMatrix)}},false,0);
    assert(camera.projectionMatrix.equals(base));
    return taa.weight.value;
  }
  assert.equal(draw(),0);assert(draw()>0);assert(jittered);
  taa.configure(false);
  assert.equal(draw(),0);assert.equal(draw(),0);assert(!jittered);assert.equal(copies,2);
  taa.configure(true);
  assert.equal(draw(),0);assert(!jittered);
  assert(draw()>0);assert(jittered);assert.equal(copies,4);
});

test('held cuts still draw every frame, but only the first released frame seeds new history',()=>{
  const camera=new T.PerspectiveCamera(54,16/9,.03,1000),base=camera.projectionMatrix.clone();
  const copies=[];
  const renderer={
    getDrawingBufferSize:target=>target.set(1920,1080),info:{frame:0},
    copyTextureToTexture:(source,destination)=>copies.push({source,destination})
  };
  const color=texture(new T.Texture()),depth=texture(new T.DepthTexture(1920,1080));
  const taa=temporalResolve(renderer,camera,color,depth,color.rgb);
  let draws=0;
  function draw(hold,revision,accumulate){
    renderer.info.frame++;
    taa.draw({render(){
      draws++;
      assert.equal(taa.weight.value>0,accumulate);
      assert.equal(!base.equals(camera.projectionMatrix),accumulate);
    }},hold,revision);
    assert(camera.projectionMatrix.equals(base));
  }
  draw(false,0,false);draw(false,0,true);
  for(let i=0;i<60;i++)draw(true,i<24?0:1,false);
  assert.equal(draws,62);assert.equal(copies.length,2);
  draw(false,1,false);draw(false,1,true);
  assert.equal(draws,64);assert.equal(copies.length,4);
  for(const {source,destination} of copies){
    assert.notEqual(source,destination);
    assert.equal(source,copies[0].source);assert.equal(destination,copies[0].destination);
    assert.equal(source.type,T.HalfFloatType);assert.equal(destination.type,T.HalfFloatType);
  }
});
