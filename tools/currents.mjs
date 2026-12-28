// R marks the water, G the surf and B the vertical drop. Layer the two
// channels separately so fast falling water can meet a slow eddy.
import {write} from './bake.mjs';
import {landform,banks,seaLevel,shelfBend} from '../src/watershed.js';
import {fade,mix,rng} from '../src/lib.js';
import {noise,folds} from '../src/land-noise.js';
const {abs,max}=Math;
const {radius,altitude}=landform();
{
 const W=1536,art=new Uint8ClampedArray(W*W*3);
 const at=(i)=>(i+.5)*2*radius/W-radius;
 for(let j=0,k=0;j<W;j++)for(let i=0;i<W;i++,k+=3){
   const x=at(i),z=at(j),d=banks(x,z);
   if(d>.43)continue;
   const drop=fade(.36,1.65,abs(seaLevel(z-.55)-seaLevel(z+.55)));
   const bed=altitude(x,z)-seaLevel(z+shelfBend(x,z));
   const splash=fade(2.38,.2,abs(z+48.36))+.77*fade(1.56,0,abs(z+33.85));
   const wet=max(0,fade(.078,-.169,d)*fade(.46+drop*.61,.023+drop*.31,abs(bed)));
   art[k]=wet*255;
   art[k+1]=wet*255*max(splash,.89*fade(-1.261,-.086,d));
   art[k+2]=wet*drop*255;
 }
 write('currents',W,W,art,92);
}
{
 const W=512,pix=new Uint8ClampedArray(W*W*3);
 const r=rng(8461);
 // Periodic nested fields for waves, foliage dapple and granite inclusions.
 function tile(x,y,n,f=noise){
   const u=x*n,v=y*n,X=fade(.31,1,x),Y=fade(.31,1,y);
   return mix(mix(f(u,v),f(u-n,v),X),mix(f(u,v-n),f(u-n,v-n),X),Y);
 }
 for(let j=0,k=0;j<W;j++)for(let i=0;i<W;i++,k+=3){
   const x=i/W,y=j/W;
   const a=tile(x,y,8,folds),b=tile(x,y,22,folds),c=tile(x,y,82),f=tile(x,y,209);
   const ridge=abs(a+.34*b+.14*c);
   pix[k]=125+159*a+55*b+23*c+11*f;
   pix[k+1]=255*(fade(.164,.018,ridge)*.828+.177*fade(-.2,.6,c+.31*f));
   pix[k+2]=125+92*b+53*c+51*f+67*(r()-.5);
 }
 write('disturbance',W,W,pix,95);
}
