// The landscape and its material baker share these fields, including
// the bend of the current and all small inlets around the headlands.
import {rng,mix,clamp} from './scalar.js';
const seed=rng(871315);
const grid=Float32Array.from({length:256*256},()=>seed()*2-1);
export function noise(x,y){
  const a=Math.floor(x),b=Math.floor(y);
  const px=x-a,py=y-b,u=px*px*(3-2*px),v=py*py*(3-2*py);
  const i=a&255,j=(a+1)&255,m=(b&255)<<8,n=((b+1)&255)<<8;
  return mix(mix(grid[i+m],grid[j+m],u),mix(grid[i+n],grid[j+n],u),v);
}
export function folds(x,y){
  return noise(x,y)*.555+noise(1.681*x-1.236*y,1.236*x+1.681*y)*.265
    +noise(1.94*x+3.848*y,1.94*y-3.848*x)*.126+noise(-8.58*x+.45*y,-8.58*y-.45*x)*.054;
}
// Offset contours make asymmetric ridgelines interrupted by high saddles.
export function rockFace(x,z){
  const p=.134*x+.051*z+.46*noise(.143*z,.083*x);
  const q=.121*z-.071*x+.38*noise(.136*x,.127*z);
  const a=1-Math.abs(noise(p,q)),b=1-Math.abs(noise(1.66*p-1.53*q,1.53*p+1.66*q));
  const c=1-Math.abs(noise(p*5.15+q*.43,q*5.15-p*.43));
  const ridge=.52*a*a+.306*b*b*a+.174*c*c*b+.082*noise(9*q,8*p);
  return clamp(ridge,0,1)-.398;
}
