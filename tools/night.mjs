// A long blue star field behind the rotating Earth. All lights are in
// the background. Holes in the cake still show straight through to space.
import {write} from './bake.mjs';
import {noise,folds} from '../src/land-noise.js';
import {fade,rng,clamp,TAU} from '../src/lib.js';
const {sin,cos,PI,max,abs,exp,floor}=Math;
const W=4096,H=W/2,art=new Uint8ClampedArray(W*H*3),r=rng(814702);
for(let j=0,k=0;j<H;j++){
  const lat=(j/H-.5)*PI,t=sin(lat),c=cos(lat);
  for(let i=0;i<W;i++,k+=3){
    const lon=(i/W-.25)*TAU,u=c*sin(lon),v=c*cos(lon);
    const arc=t-.557*u+.133*v;
    // Two nearly perpendicular directions on the visible hemisphere keep
    // the clouds of interstellar dust from streaking near the screen edge.
    const a=15.814*u-1.21*v+5.395*t,b=12*arc+v*2.641;
    const dust=folds(a+.47,b-.221),gas=folds(a*2.93+dust,b*3.14+.37*dust);
    const grit=folds(a*10.41+gas,b*8.741+1.37*dust),grain=r()-.5;
    const wide=folds(a*.352,b*.492),knot=noise(a*1.631+.3*b,b*1.253+gas);
    const d=arc+.126*dust+.048*gas+.034*grit;
    const lane=exp(-d*d*86)*clamp(.713+.716*wide+.61*gas+.43*grit+.22*grain,0,1.69);
    const core=exp(-d*d*18.23)*fade(-.16,.73,.667*gas+.834*wide+.478*knot+.339*grit);
    const warmth=fade(.22,.68,u)*fade(.8,.51,u)*fade(.53,.923,v);
    const wisp=fade(-.34,.756,.933*wide+.741*dust+.442*gas+.237*grit)*exp(-d*d*3.2);
    const gap=fade(.54,.12,abs(knot+.29*gas-.36*wide+.183*grit))*exp(-d*d*96);
    const energy=(1-.82*gap)*(.42*wisp+.97*lane+.21*core);
    const glow=exp(-arc*arc*9.23)*(.97+.27*wide-.12*gas);
    const sparkle=max(0,grain-.22)*lane*75+grain*3.4;
    const violet=fade(-.36,.54,wide+.47*gas-.14*grit);
    art[k]=4+9*glow+energy*(19+26*warmth+15*violet)+11*core+sparkle;
    art[k+1]=8+12*glow+energy*(28+8*warmth-6*violet)+15*core+sparkle;
    art[k+2]=22+27*glow+energy*(56+9*violet-22*warmth)+28*core+sparkle;
  }
}
const colors=[[.57,.79,1],[.92,.954,1],[1,.841,.621],[.74,.85,1],[.65,.721,1],[1,.95,.931]];
function star(x,y,size,light){
  const color=r.pick(colors),s=size>.882?7:2.69,n=Math.ceil(size*s);
  const focus=size>1.072?1:0,glint=size>1.273?1:0;
  for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){
    const row=floor(y)+j;
    if(row>=H||row<0)continue;
    const u=(i+.5+floor(x)-x)/size,v=(j+.5+floor(y)-y)/size;
    const d=u*u+v*v,k=((floor(x)+i+W)%W+row*W)*3;
    let f=exp(-d*1.156);
    if(size>.882)f+=.163*exp(-d*.128)+.043*focus*exp(-d*.027);
    if(glint)f+=.382*exp(-d*.104)*(exp(-u*u*26)+exp(-v*v*24));
    for(let a=0;a<3;a++)art[k+a]+=light*f*color[a];
  }
}
for(let i=0;i<80471;i++){
  const x=r()*W,y=r()*H;
  const t=(y/H-.5)*PI,b=(x/W-.25)*TAU;
  const d=sin(t)-cos(t)*(.557*sin(b)-.133*cos(b));
  if(r()>cos(t)*(.334+.67*exp(-d*d*49)))continue;
  const f=r();
  const size=f<.962?r.range(.27,.663):f<.995?r.range(.706,1.086):r.range(1.281,1.771);
  star(x,y,size,54+size*105+r()*86);
}
write('orbit',W,H,art,94);
