import {unpackBounce,unpackCapture} from './capture-planes.js';
export {unpackPlanes} from './capture-planes.js';
import * as T from 'three/webgpu';
import capture from './prelit.js';

// Both captures are immutable: they are made before the first footprint,
// bite, vehicle or player. Ship the original half-float mip chain and
// the overhead icing as lossless deltas. No shader, canvas or readback
// is needed to reconstruct them on the player's machine.
async function backgroundCapture(input){
  const url=URL.createObjectURL(new Blob([__CAPTURE_WORKER__],{type:'application/javascript'}));
  let worker,timer;
  try{
    worker=new Worker(url);
    return await new Promise((resolve,reject)=>{
      worker.onerror=e=>{e.preventDefault();reject(new Error(e.message))};
      worker.onmessageerror=()=>reject(new Error('Unreadable street capture'));
      worker.onmessage=({data})=>{
        if(data?.reflection&&data.paint)resolve(data);
        else reject(new Error(data?.error||'Incomplete street capture'));
      };
      timer=setTimeout(()=>reject(new Error('Street capture timed out')),3000);
      worker.postMessage(input);
    });
  }finally{
    clearTimeout(timer);worker?.terminate();URL.revokeObjectURL(url);
  }
}
export function readBounce(res){
  const data=capture.bounce?.[res];
  return typeof data==='function'?data().then(bytes=>unpackBounce(bytes,res)):unpackBounce(data,res);
}
export function readStreetCapture(options){
  if(options.probe!==(options.lite?128:256)||!options.bounce||
     (!options.localShadows&&!options.webglCapture))return null;
  return prepareCapture(options);
}
async function prepareCapture(options){
  // Three filters both the 128 and 256 capture into a 256 PMREM. Reuse
  // the full-quality source on compact devices at the same GPU footprint.
  const res=options.bounce;
  // The hosted build supplies fetch functions. Start these in parallel
  // with street construction, before starting the worker's decode timer.
  const [reflection,paint,bounce]=await Promise.all([capture.reflection,capture.paint,capture.bounce?.[res]]
    .map(data=>typeof data==='function'?data():data));
  const input={n:256,count:capture.lod,reflection,paint,res,bounce};
  const local=()=>unpackCapture(input).catch(()=>null);
  if(!options.background||typeof __CAPTURE_WORKER__==='undefined'||typeof Worker==='undefined')return local();
  return backgroundCapture(input).catch(e=>{
    console.info('Preparing street capture locally',e.message);
    return local();
  });
}

// WebGL2 can sample the original HDR bake as an ordinary cubemap. Three
// applies the same X convention to a loaded cube as to a WebGPU target.
// CompressedCubeTexture with RGBA accepts raw typed arrays on this backend
// and includes the base level in each face's mip chain, as PMREM expects.
function webglMaps(renderer,{n,count,reflection,paint}){
  const faces=Array.from({length:6},()=>({width:n,height:n,mipmaps:[]}));
  let sky,icing;
  try{
    let offset=0;
    for(let i=0;i<count;i++){
      const w=n>>i,size=w*w*4;
      for(const face of faces){
        const data=new Uint16Array(reflection.buffer,reflection.byteOffset+offset,size);
        face.mipmaps.push({width:w,height:w,data});
        offset+=size*2;
      }
    }
    if(offset!==reflection.byteLength||paint.byteLength!==512*768*4)return null;
    sky=new T.CompressedCubeTexture(faces,T.RGBAFormat,T.HalfFloatType);
    sky.colorSpace=T.LinearSRGBColorSpace;
    sky.minFilter=T.LinearMipmapLinearFilter;
    sky.isPMREMTexture=true;
    sky.needsUpdate=true;
    // The saved rows already start at the top. An ordinary data texture
    // needs neither a copy nor WebGL's render-target Y inversion.
    icing=new T.DataTexture(paint,512,768);
    icing.generateMipmaps=true;
    icing.minFilter=T.LinearMipmapLinearFilter;
    icing.magFilter=T.LinearFilter;
    icing.needsUpdate=true;
    renderer.initTexture(sky);
    renderer.initTexture(icing);
    return {cube:{texture:sky},street:{texture:icing}};
  }catch{
    sky?.dispose();icing?.dispose();
    return null;
  }
}

// These render targets match the orientation, filtering and mip sizes of
// Three's PMREM and the scene camera. Respect custom probe sizes and fall
// back to the live captures on other backends.
export function uploadStreetCapture(renderer,source){
  if(!source)return null;
  const {backend}=renderer;
  if(backend.isWebGLBackend)return webglMaps(renderer,source);
  const {n,count,reflection,paint}=source;
  const cube=new T.CubeRenderTarget(n,{
    type:T.HalfFloatType,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:false,
    colorSpace:T.LinearSRGBColorSpace,depthBuffer:false});
  const street=new T.RenderTarget(512,768,{depthBuffer:false,generateMipmaps:true,
    minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter});
  try{
    const map=cube.texture;
    for(let i=0;i<count;i++)map.mipmaps.push({width:n>>i,height:n>>i});
    map.name='PMREM';map.isPMREMTexture=true;
    renderer.initRenderTarget(cube);renderer.initRenderTarget(street);
    const radiance=backend.get(map).texture;
    const icing=backend.get(street.texture).texture;
    if(radiance.format!=='rgba16float'||radiance.mipLevelCount<count||
      icing.format!=='rgba8unorm'||icing.mipLevelCount<2)throw Error('Unexpected target format');
    const q=backend.device.queue;
    for(let i=0,k=0;i<count;i++){
      const w=n>>i;
      q.writeTexture({texture:radiance,mipLevel:i},reflection.subarray(k,k+w*w*48),
        {bytesPerRow:w*8,rowsPerImage:w},[w,w,6]);
      k+=w*w*48;
    }
    q.writeTexture({texture:icing},paint,{bytesPerRow:2048},[512,768]);
    backend.generateMipmaps(street.texture);
    return {cube,street};
  }catch{
    cube.dispose();street.dispose();
    return null;
  }
}
