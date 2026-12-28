import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {readBounce,readStreetCapture,unpackPlanes} from '../src/street-capture.js';
import {packPlanes} from '../tools/bake-light.mjs';
const desktop={probe:256,bounce:3,localShadows:true};

test('lighting bake preserves interleaved half-float and paint bytes through delta packing',async()=>{
  const original=Uint8Array.from({length:65536},(_,i)=>(Math.imul(i+5,127)^(i>>7))&255);
  for(const stride of [4,8]){
    const bytes=await packPlanes(original,stride);
    assert.deepEqual(await unpackPlanes(bytes,stride,original.length),original);
    assert.deepEqual(await unpackPlanes(Buffer.from(bytes,'base64'),stride,original.length),original);
    await assert.rejects(unpackPlanes(bytes,stride,12),/size/);
  }
});

test('all six HDR levels and the icing map arrive intact at both WebGPU sizes',async()=>{
  const {n,count,reflection,paint}=await readStreetCapture(desktop);
  assert.equal(n,256);assert.equal(count,6);assert.equal(paint.length,512*768*4);
  assert.ok(paint.some((v,i)=>i%4!==3&&v>15));
  let k=0;
  for(let i=0;i<count;i++){
    const size=(n>>i)**2*6*4;
    const mip=new Uint16Array(reflection.buffer,reflection.byteOffset+k,size);
    assert.ok(mip.some((v,j)=>j%4!==3&&v>0));
    assert.ok(!mip.some(v=>(v&0x7c00)===0x7c00),'invalid half-float in mip '+i);
    if(i===0)assert.ok(mip.some((v,j)=>j%4!==3&&v>0x3c00&&v<0x7c00),'missing HDR');
    k+=2*size;
  }
  assert.equal(k,reflection.byteLength);
  const small=await readStreetCapture({...desktop,probe:128,lite:true,bounce:2});
  assert.deepEqual(small.reflection,reflection);
  assert.deepEqual(small.paint,paint);
});
test('both street volumes match the texture axes and have actual light and shade',async()=>{
  for(const res of [2,3]){
    const {field,nx,nz,ny}=await readBounce(res);
    assert.deepEqual([nx,nz,ny],[48*res,96*res,12*res]);
    assert.equal(field.byteLength,nx*ny*nz*4);
    assert.ok(field.some((x,i)=>i%4===3&&x>0));
    assert.ok(field.some((x,i)=>i%4!==3&&x>0));
  }
  assert.equal(readBounce(0),undefined);
});

test('nonstandard and fallback renderers keep live lighting',()=>{
  for(const flags of [{probe:512},{localShadows:false},{bounce:0}]){
    assert.equal(readStreetCapture({...desktop,...flags}),null);
  }
});

test('lighting worker transfers the exact three maps and falls back if blocked',async()=>{
  const url=new URL('../src/capture-worker.js',import.meta.url);
  const local=await readStreetCapture(desktop);
  assert.deepEqual(local.bounce,await readBounce(3));
  const oldWorker=globalThis.Worker;
  let reply,terminated=false,blocked=false;
  globalThis.__CAPTURE_WORKER__='';
  try{
    globalThis.Worker=class {
      constructor(){
        if(blocked)throw Error('Worker unavailable');
        this.thread=new Worker(`
          const {parentPort}=require('node:worker_threads');
          globalThis.self=parentPort;
          import(${JSON.stringify(url.href)}).then(()=>{
            parentPort.on('message',data=>self.onmessage({data}));
          });
        `,{eval:true});
        this.thread.on('message',data=>{reply=data;this.onmessage({data})});
        this.thread.on('error',e=>this.onerror({message:e.message,preventDefault(){}}));
      }
      postMessage(input){this.thread.postMessage(input)}
      terminate(){terminated=true;this.thread.terminate()}
    };
    const options={...desktop,background:true};
    const result=await readStreetCapture(options);
    assert.ok(terminated);
    assert.equal(result,reply);
    assert.deepEqual(reply,local);
    blocked=true;
    assert.deepEqual(await readStreetCapture(options),local);
  }finally{
    delete globalThis.__CAPTURE_WORKER__;
    if(oldWorker===undefined)delete globalThis.Worker;
    else globalThis.Worker=oldWorker;
  }
});
