import {write} from './bake.mjs';
import {rng,TAU,mix,fade,clamp} from '../src/lib.js';
import {noise,folds} from '../src/land-noise.js';
import {sunlight} from '../src/day.js';
const {sin,cos,sqrt,atan2,min,max,PI,floor,abs,exp}=Math;
const rad=PI/180,W=4320,H=1260,px=12,sky=new Uint8ClampedArray(W*H*3),r=rng(49837);
const az=atan2(sunlight.x,-sunlight.z),el=Math.asin(sunlight.y);
const palette=[[-15,194,227,245],[0,183,224,245],[4,156,216,250],[12,117,194,251],[27,74,163,240],[44,55,132,222],[67,49,113,206],[90,42,92,192]];
for(let j=0,k=0;j<H;j++){
  const a=90-(j+.5)/px;
  const stop=palette.findIndex(([e])=>e>a);
  const lo=palette[stop-1],hi=palette[stop],t=(a-lo[0])/(hi[0]-lo[0]);
  for(let i=0;i<W;i++,k+=3){
    const b=(i+.5)/px-180;
    const x=cos(b*rad)*cos(a*rad),z=sin(b*rad)*cos(a*rad);
    const dot=clamp(sin(a*rad)*sin(el)+cos(a*rad)*cos(el)*cos(b*rad-az),0,1);
    const f=folds(x*3+z*5,14*sin(a*rad)+z*2),v=noise(x*7-z*4,sin(a*rad)*68+z*7+f*3);
    const cirrus=fade(.33,.82,f+.21*v)*fade(8,41,a)*fade(83,56,a)*.264;
    const light=.084*dot**6+.14*dot**43+.35*dot**395+.51*dot**2260+dot**9240;
    for(let q=0;q<3;q++)sky[k+q]=mix(mix(lo[q+1],hi[q+1],t),[243,248,255][q],cirrus)+[195,136,71][q]*light+(r()-.5)*1.286;
  }
}
// Render intersecting banks of sunlit billows at several angular scales.
// The apparent light direction changes across the equirectangular sky.
function cloud(theta,base,w,h,distance=0){
  const cells=[],seed=r.range(24,241);
  const push=(u,v,d,rx,ry,rz)=>cells.push([u,v,d,rx,ry,rz]);
  const main=r.range(-.106,.158);
  push(0,.071,0,.491,.121,.247);
  push(main,.325,.032,.192,.473,.572);
  for(let j=0;j<10;j++){
    const u=r.range(-.397,.397),a=exp(-((u-main)**2)*18);
    const rise=r.range(.041,.187)+a*r.range(.078,.224),scale=r.range(.09,.168)*(.723+.284*a);
    push(u,rise,r.range(-.19,.28),scale,rise+r.range(.086,.259),scale*2.241);
  }
  const bases=cells.slice(1);
  for(let j=0;j<51;j++){
    const [u,v,d,rx,ry,rz]=r.pick(bases);
    const a=r()*TAU;
    const f=r.range(.23,.53);
    push(u+sin(a)*rx*.863,v+cos(a)*ry*.847,d+r.range(-.473,.962)*rz,rx*f,ry*f,rz*f);
  }
  const step=px*w/cos(base*rad),rise=h*px;
  const sx=sin(az-theta*rad),sy=.71,sz=-cos(az-theta*rad)*cos(el);
  for(let j=floor(-rise*.148);j<=rise*1.291;j++){
    const y=floor((90-base)*px)-j;
    if(y>=H||y<0)continue;
    const Y=j/rise;
    const row=cells.filter(([u,v,d,rx,ry,rz])=>abs(Y-v)<ry+.171);
    for(let i=floor(-step*.619);i<=step*.619;i++){
      const X=i/step;
      const a=folds(seed+X*23,6.6*Y+3),b=folds(X*12+seed+9,Y*5+7.62);
      const x=X+a*.026+b*.013,z=Y+(b*.063+a*.045)*fade(-.07,.33,Y);
      let best=-1.36,light=0,field=-3;
      for(const [u,v,d,rx,ry,rz] of row){
        const du=(x-u)/rx,dv=(z-v)/ry;
        const f=1-du*du-dv*dv;
        field=max(field,min(ry,rx*w/h)*f);
        if(f<0)continue;
        const fz=sqrt(f),q=d+rz*fz;
        if(q<best)continue;
        const l=du*sx+dv*sy+fz*sz;
        light=mix(light,l,best< -1?.988:fade(-.035,.095,q-best));
        best=q;
      }
      const opacity=fade(-.005,.023,field+noise(X*82,Y*32)*.008)*fade(-.068,.037,z+.022*a);
      if(opacity<=0)continue;
      const rim=fade(.083,.004,field)*fade(.01,.17,z);
      const bright=clamp(.28+.42*light+.642*Y+.142*a+.169*b+rim*.44,0,1);
      const dither=folds(seed+X*64,Y*23)*3.3;
      const k=(y*W+((Math.floor((theta+180)*px)+i)%W+W)%W)*3;
      for(let q=0;q<3;q++){
        const c=mix([147,186,234][q],[259,254,244][q],bright)+dither;
        sky[k+q]=mix(sky[k+q],c,opacity*(.98-distance*.56));
      }
    }
  }
}
for(let j=0;j<29;j++)cloud(-180+j*12.41,r.range(.69,2.58),r.range(10,29),r.range(1.88,5.88),r.range(.493,.881));
for(const args of [[-170,6.8,22,6.4],[-151,5,36,13.6],[-119,10,18,4.6],[-106,6,25,9.3],[-83,13,36,14],[-60,22,16,5.7],[-41,6,19,8.6],[-29,19,27,9.3],[7,12,31,11.2],[36,28,29,11.4],[58,12.9,40,16.8],[75,11.5,15,6.8],[93,5,19,4.6],[106,10,38,13.2],[133,5.7,26,8.3],[156,11.6,27,11],[173,4,34,8.8],[157,30,35,6.5],[-114,36,46,13],[12,48,43,12]])cloud(...args);
write('afternoon',W,H,sky,90);
