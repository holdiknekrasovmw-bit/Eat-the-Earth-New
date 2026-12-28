import {decodeBytes} from './decode-bytes.js';

// The regular half-unit grid, high-resolution bridge crossing and 83
// concentric rows are transferred to different workers. Return independent
// buffers so one worker can never detach the other's inputs.
export function valleyRelief(encoded){
  if(!encoded)return null;
  try{
    const h=new Float32Array(433*433),cross=new Float32Array(209*81),ring=new Float32Array(83*4*432);
    const bytes=decodeBytes(encoded),data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
    let i=0,k=Math.ceil((h.length+cross.length+ring.length)/8);
    for(const grid of [h,cross,ring])for(let j=0;j<grid.length;j++,i++){
      if(bytes[i>>3]&(1<<(i&7)))grid[j]=.055;
      else {grid[j]=data.getFloat32(k,true);k+=4}
    }
    return k===bytes.length?{h,cross,ring}:null;
  }catch{
    // Unpacked builds and older engines retain the procedural path.
    return null;
  }
}
