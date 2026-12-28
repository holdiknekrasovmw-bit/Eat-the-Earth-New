// Audio, lighting and terrain all contain large byte strings. Avoid the
// temporary array of individual characters on browsers without fromBase64.
export function base64Bytes(encoded){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded);
  const raw=atob(encoded),bytes=new Uint8Array(raw.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes;
}

// A leading ~ is outside the base64 alphabet. Only the story's
// lossless PCM16 blocks carry this marker. Restore signed differences
// modulo 65536 so even a jump across the full range is bit-exact.
export function decodeBytes(encoded){
  if(encoded[0]!=='~')return base64Bytes(encoded);
  const raw=base64Bytes(encoded.slice(1));
  const count=new DataView(raw.buffer,raw.byteOffset,raw.length).getUint32(0,true);
  const out=new Uint8Array(count*2);
  let p=4,k=0,sample=0;
  while(k<out.length){
    const width=raw[p++],shift=32-width,end=Math.min(k+128,out.length);
    let bits=0,word=0;
    while(k<end){
      while(bits<width){word|=raw[p++]<<bits;bits+=8}
      sample+=word<<shift>>shift;
      out[k++]=sample;out[k++]=sample>>8;
      word>>>=width;bits-=width;
    }
  }
  return out;
}
