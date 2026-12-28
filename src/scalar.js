// Shared by the main scene and the terrain worker. This module has
// no graphics imports, so a terrain job never creates a second renderer.
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export const sCurve=x=>x*x*(3-2*x);
export const fade=(a,b,x)=>sCurve(clamp((x-a)/(b-a),0,1));
export function rng(seed=451){
  let state=seed|0;
  const r=()=>{state=(Math.imul(1664525,state)+1013904223)|0;return (state>>>0)/4294967296};
  r.range=(a,b)=>mix(a,b,r());
  r.int=(a,b)=>Math.floor(r.range(a,b+1));
  r.pick=arr=>arr[Math.floor(r()*arr.length)];
  return r;
}
