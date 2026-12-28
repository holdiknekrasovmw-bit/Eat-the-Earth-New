import test from 'node:test';
import assert from 'node:assert/strict';
import {HalfFloatType,LinearMipmapLinearFilter} from 'three/webgpu';
import {learnPatience,patient} from '../src/shader-lanes.js';
import {uploadStreetCapture} from '../src/street-capture.js';

test('WebGL2 uses the parallel linker for hidden preparation only',async()=>{
  const calls=[];
  const backend=Object.assign(Object.create({
    createRenderPipeline(object,work){
      calls.push([object.pipeline,!!work]);
      work?.push(Promise.resolve());
    }
  }),{isWebGLBackend:true});
  const renderer={backend};
  assert.equal(learnPatience(renderer),null);
  backend.parallel={COMPLETION_STATUS_KHR:37297};
  const state=learnPatience(renderer);
  patient(renderer,()=>backend.createRenderPipeline({pipeline:'hidden'},null));
  backend.createRenderPipeline({pipeline:'visible'},null);
  assert.deepEqual(calls,[['hidden',true],['visible',false]]);
  assert.equal(state.compiling.size,1);
  await state.compiling.get('hidden');
  assert.equal(state.compiling.size,0);
});

test('WebGL2 reads every face at every HDR level without repacking or inverting the icing',()=>{
  const uploaded=[],renderer={backend:{isWebGLBackend:true},initTexture:t=>uploaded.push(t)};
  const n=16,count=3,paint=new Uint8Array(512*768*4);
  const levels=[16,8,4];
  const bytes=levels.reduce((v,w)=>v+48*w*w,0);
  const reflection=new Uint8Array(new ArrayBuffer(bytes+12),12,bytes);
  const {cube,street}=uploadStreetCapture(renderer,{n,count,reflection,paint});
  const sky=cube.texture;
  assert.deepEqual(uploaded,[sky,street.texture]);
  assert(sky.isPMREMTexture&&sky.isCubeTexture&&sky.isCompressedCubeTexture);
  assert.equal(sky.type,HalfFloatType);
  assert.equal(sky.minFilter,LinearMipmapLinearFilter);
  let offset=reflection.byteOffset;
  for(const [i,w] of levels.entries()){
    assert.equal(sky.image.length,6);
    for(const {mipmaps} of sky.image){
      const {width,height,data}=mipmaps[i];
      assert.deepEqual([width,height,data.length],[w,w,w*w*4]);
      assert.equal(data.buffer,reflection.buffer);
      assert.equal(data.byteOffset,offset);
      offset+=data.byteLength;
    }
  }
  assert.equal(offset,reflection.buffer.byteLength);
  assert.equal(street.texture.image.data,paint);
  assert.equal(street.texture.flipY,false);
  assert.equal(street.texture.generateMipmaps,true);
  assert.equal(uploadStreetCapture(renderer,{n,count,paint,reflection:reflection.subarray(0,8)}),null);
  const failed={backend:renderer.backend,initTexture(){throw Error('Unsupported upload')}};
  assert.equal(uploadStreetCapture(failed,{n,count,reflection,paint}),null);
});
