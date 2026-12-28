import {decodeBytes} from './decode-bytes.js';

// Preserve the exact interleaved half-float and RGBA bytes of the
// original captures. The worker and local fallback use the same decoder.
export async function unpackPlanes(encoded,stride,size){
  const bytes=typeof encoded==='string'?decodeBytes(encoded):encoded;
  const source=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const data=new Uint8Array(await new Response(source).arrayBuffer());
  if(data.byteLength!==size)throw Error('Invalid street capture size');
  const out=new Uint8Array(size);
  for(let i=0,j=0;i<stride;i++){
    let value=0;
    for(let k=i;k<size;k+=stride)out[k]=value=(value+data[j++])&255;
  }
  return out;
}

export function unpackBounce(encoded,res){
  if(!encoded)return;
  const nx=48*res,nz=96*res,ny=12*res;
  return unpackPlanes(encoded,4,nx*nz*ny*4).then(field=>({field,nx,nz,ny})).catch(()=>undefined);
}

export async function unpackCapture(input){
  const {n,count,res}=input;
  let size=0;
  for(let i=0;i<count;i++)size+=(n>>i)**2*48;
  const [reflection,paint,bounce]=await Promise.all([
    unpackPlanes(input.reflection,8,size),
    unpackPlanes(input.paint,4,512*768*4),
    unpackBounce(input.bounce,res)
  ]);
  return {reflection,paint,n,count,bounce};
}
