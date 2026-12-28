// Three periodic detail channels. The first two carry eroded ridges
// and fields, the last is the long narrow reflection on the open ocean.
import {write} from './bake.mjs';
import {clamp,fade,mix,rng} from '../src/lib.js';
import {folds,noise} from '../src/land-noise.js';
const {min,max,abs,floor,sin,cos,PI}=Math;
const W=768,area=W*W;
const rgb=new Uint8ClampedArray(area*3),random=rng(408134);
const heights=new Float32Array(area),terrain=new Float32Array(area);
function tile(x,y,n,m=n,fn=noise){
  const u=x*n,v=y*m,X=fade(.32,.96,x),Y=fade(.32,.96,y);
  return mix(mix(fn(u,v),fn(u-n,v),X),mix(fn(u,v-m),fn(u-n,v-m),X),Y);
}
function crops(x,y,n,m){
  const a=27*x+2*y+n,b=17*y-3*x+m;
  const i=floor(a),j=floor(b);
  const field=noise((i+27*5)%27,(j+17*5)%17);
  const edge=min(a-i,1-a+i,b-j,1-b+j);
  return .53*field-.157*fade(.068,.008,edge)+.084*sin(2*PI*(field>0?a*3:b*4));
}
for(let j=0,k=0;j<W;j++)for(let i=0;i<W;i++,k++){
  const u=i/W,v=j/W;
  const a=tile(u,v,5,5,folds),b=tile(u,v,13,12,folds);
  const x=(u+.057*a+.014*b+1)%1,y=(v-.043*b+.024*a+1)%1;
  const ridge=1-abs(tile(x,y,9,7,folds));
  const cut=1-abs(tile(x,y,27,24,folds));
  const grain=tile(x,y,75,71),stone=tile(u,v,186,164);
  const t=.24*a+.13*b+.29*grain+.214*stone;
  heights[k]=ridge**3*(.514+.268*cut**4)+.172*cut**3+.037*grain+.014*stone;
  const patch=crops(u,v,.196*b,.169*a)*fade(.26,-.25,b+.52*a);
  const tree=fade(-.043,.376,t);
  terrain[k]=.48+.24*t+.47*patch+.205*tree-.294*fade(-.34,-.71,a)+.085*(random()-.5);
  const wave=tile(u,(v+.094*a+1)%1,24,158);
  const swell=tile(u,v,9,39,folds);
  rgb[k*3+2]=255*(.427+.237*wave+.192*swell+.061*stone+.057*(random()-.5)
     +.237*fade(.627,.92,wave+.41*swell-.13*a));
}
const h=(x,y)=>heights[(x+W)%W+(y+W)%W*W];
for(let j=0,k=0;j<W;j++)for(let i=0;i<W;i++,k++){
  const edge=(h(i+1,j+1)-h(i-1,j-1))+.346*(h(i+2,j)-h(i-2,j))+.186*(h(i+3,j+4)-h(i-3,j-4));
  rgb[k*3]=255*(.474+clamp(.94*edge,-.412,.398)+.228*(heights[k]-.42));
  rgb[k*3+1]=255*terrain[k];
}
write('granite',W,W,rgb,94);
