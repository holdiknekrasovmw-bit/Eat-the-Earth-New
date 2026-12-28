// Only bundled with --bake-light. The probe hides vehicles and uses the
// unmodified street. Both textures must come from the same renderer.
import {PMREMGenerator} from 'three/webgpu';

export async function packPlanes(source,n){
  const delta=new Uint8Array(source.length);
  for(let c=0,w=0;c<n;c++){
    let v=0;
    for(let k=c;k<source.length;k+=n){delta[w++]=source[k]-v;v=source[k]}
  }
  const stream=new Blob([delta]).stream().pipeThrough(new CompressionStream('deflate'));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  if(bytes.toBase64)return bytes.toBase64();
  let bin='';
  for(let j=0;j<bytes.length;j+=16384)bin+=String.fromCharCode(...bytes.subarray(j,j+16384));
  return btoa(bin);
}

export async function bakeLight(renderer,probe,icing,volumes){
  const {backend}=renderer,d=backend.device;
  if(!d||probe?.width!==256||probe.texture.isPMREMTexture)throw Error('Use the desktop WebGPU bake build');
  async function read(map,depth,level,out,offset){
    const tex=backend.get(map).texture;
    const width=tex.width>>level,height=tex.height>>level;
    const bytes=width*(depth===6?8:4),pitch=Math.ceil(bytes/256)*256;
    if(tex.format!==(depth===6?'rgba16float':'rgba8unorm'))throw Error('Unexpected light map');
    const rows=height*depth;
    const b=d.createBuffer({size:pitch*rows,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    try{
      const enc=d.createCommandEncoder();
      enc.copyTextureToBuffer({texture:tex,mipLevel:level},{buffer:b,bytesPerRow:pitch,rowsPerImage:height},[width,height,depth]);
      d.queue.submit([enc.finish()]);
      await b.mapAsync(GPUMapMode.READ);
      const src=new Uint8Array(b.getMappedRange());
      for(let y=0;y<rows;y++)out.set(src.subarray(y*pitch,y*pitch+bytes),offset+y*bytes);
      return offset+rows*bytes;
    }finally{b.destroy()}
  }
  const filter=new PMREMGenerator(renderer),target=filter.fromCubemap(probe.texture);
  try{
    const lod=target.texture.mipmaps.length;
    const cube=new Uint8Array(4193280),paint=new Uint8Array(512*768*4);
    let n=0;
    for(let i=0;i<lod;i++)n=await read(target.texture,6,i,cube,n);
    if(n!==cube.length||lod!==6||await read(icing,1,0,paint,0)!==paint.length)throw Error('Unexpected light map size');
    const bounce={};
    for(const [res,field] of Object.entries(volumes))bounce[res]=await packPlanes(field,4);
    return {lod,reflection:await packPlanes(cube,8),paint:await packPlanes(paint,4),bounce};
  }finally{target.dispose();filter.dispose()}
}
