// A rectangular strip unwrapped around the valley. The first column
// meets the last. Each doubling in distance has the same texel budget.
// All values are in metres in the tangent frame of Sycamore Lane.
import {clamp,fade,mix} from './scalar.js';
export const nearShore=1520,farShore=540000;
export const innerBlend=225000,outerBlend=510000;
export const shoreLog=Math.log(farShore/nearShore);
export const shoreWidth=1728,shoreRows=896;
export const atlasWidth=1080,atlasRows=540;
// Use this decoder on either thread. Keep the encoded height map out
// of worker bundles, including the one used for individual scoops.
export async function unpackElevations(bytes){
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const data=new DataView(await new Response(stream).arrayBuffer());
  const split=shoreWidth*shoreRows,n=split+atlasWidth*atlasRows;
  if(data.byteLength!==2*n)throw Error('Bad height map');
  const q=new Uint16Array(n);
  for(let i=0,v=0;i<n;i++)q[i]=v=(v+data.getUint16(i*2,true))&65535;
  return {shore:q.subarray(0,split),levels:q.subarray(split),width:atlasWidth,height:atlasRows};
}
export function strip(x,z,d=Math.max(Math.abs(x),Math.abs(z))){
  if(d===0)return 0;
  if(Math.abs(x)>Math.abs(z))return (x>0?1.5+.5*z/d:3.5-.5*z/d)*.25;
  return (z>0?2.5-.5*x/d:.5+.5*x/d)*.25;
}
export const offsetAt=d=>Math.log(Math.max(nearShore,d)/nearShore)/shoreLog;
export const outerWeight=d=>fade(innerBlend,outerBlend,d);
export function sampleShore(levels,x,z,d){
  const u=strip(x,z,d)*shoreWidth-.5;
  const v=clamp(offsetAt(d)*shoreRows-.5,0,shoreRows-1.00001);
  const i=Math.floor(u),j=Math.floor(v),k=j*shoreWidth;
  const p=k+(i+shoreWidth)%shoreWidth,q=k+(i+1)%shoreWidth;
  return .25*mix(mix(levels[p],levels[q],u-i),
    mix(levels[p+shoreWidth],levels[q+shoreWidth],u-i),v-j);
}
