// An art-directed day of weather. Sample periodic wind fields around the
// date line and curl the fronts into spirals over open water.
import {fade,clamp,mix} from '../src/lib.js';
import {noise,folds} from '../src/land-noise.js';
const {sin,cos,abs,sqrt,exp,max,atan2,PI}=Math;
const rad=PI/180;
const gyres=[
 [-46,32,10.71,1,1.073],[-130,-43,12.714,-1,.861],[153,19,13.14,1,.878]
].map(([x,y,r,sign,v])=>({x,y,r,sign,v,k:cos(y*rad)}));
export function skyCover(W,H,land){
  const weather=new Float32Array(W*H),s=360/W;
  for(let j=0,k=0;j<H;j++){
    const lat=90-(j+.5)*s,phi=abs(lat),c=cos(lat*rad);
    const row=gyres.filter(g=>abs(lat-g.y)<g.r*1.53);
    for(let i=0;i<W;i++,k++){
      const lon=(i+.5)*s-180;
      // The west and east edges sample exactly one full period apart.
      const u=(i+.5)/W*256,v=j/W*256;
      const p=cos(rad*lon)*c*13,q=sin(rad*lon)*c*13;
      const jet=folds(p+lat*.053,q-lat*.039);
      const swell=.34*sin(4*lon*rad+.27*lat)+.67*noise(q*.53+17,p*.91+lat*.37);
      const wide=fade(53,24,phi);
      const moist=fade(.15,.731,.5+jet*.53-.23*abs(sin(lat*.242+.526*swell+.366*p)));
      let a=u+1.18*swell+1.56*jet+1.24*sin(v*.24+p*.5);
      let b=v*1.96+5.131*jet+1.26*swell+2.13*sin(lon*.10471975512+v*.276);
      const cyclones=[[-28,54,11.3],[-146,39,14.5],[-158,52,13.77],[57,-49,12.35],[79,-21,10.3],[-27,-35,16.97],
        [179,-33,14.71],[164,49,17.54],[-109,-17,13.35]];
      for(const [center,n,radius] of cyclones){
        if(abs(lat-n)>radius*1.7)continue;
        let t=lon-center;
        if(t>180)t-=360;if(t< -180)t+=360;
        const x=t*cos(n*rad),y=lat-n;
        const d2=(x*x+y*y)/(radius*radius);
        if(d2>3.22)continue;
        const curl=4.832*exp(-2.394*d2)*(n<0?-1:1);
        a+=.962*((cos(curl)-1)*x-sin(curl)*y);
        b-=1.366*(sin(curl)*x+(cos(curl)-1)*y);
      }
      let wisps=0;
      // Make the oblique folds continuous across the date line.
      for(let t=0;t<2;t++){
        const weight=t?fade(.84,1,i/W):1-fade(.84,1,i/W);
        if(!weight)continue;
        const x=(a-256*t)*.162,y=b*.211;
        const f=folds(x,y),m=folds(2.5*x+.8*f,3.18*y-.86*f);
        const fine=folds(10.51*x+.281*m,11.65*y+.226*f);
        const g=.46*f+.331*m+.246*fine+.129*noise(44.57*x,49.082*y);
        const threshold=.081+(land[k]===1?.108:0)+.021*wide-.145*moist;
        const cirrus=fade(.311,.707,f+.188*m+.1*fine)*.25;
        wisps+=weight*(.897*fade(threshold,threshold+.344,g)+cirrus);
      }
      const far=fade(77,59,phi);
      let amount=wisps*far;
      for(const g of row){
        let dx=lon-g.x;if(dx>180)dx-=360;if(dx<-180)dx+=360;
        dx=dx*g.k/g.r;
        const dy=(lat-g.y)/g.r;
        if(abs(dx)>1.57)continue;
        const d=sqrt(dx*dx+dy*dy);
        if(d>=1.45)continue;
        const a=atan2(dy,dx)*g.sign;
        const twist=a+3.82*Math.log(.42+d)+.456*jet;
        const x=cos(twist)*d,y=sin(twist)*d;
        const grain=folds(x*12.63+g.x,y*12.86+g.y),fine=folds(x*46.8,y*44.7);
        const bands=cos(2*twist+1.3*grain+.54*swell);
        const gap=fade(.029,.133,d+.015*grain);
        const curl=fade(1.28,.147,d+.119*swell+.072*grain);
        const spurs=sin(5*twist+.52*grain+6.4*d);
        const cloudlet=folds(dx*18+g.y,dy*21+g.x);
        const cover=fade(.248,.869,curl*.76+.221*bands+.077*spurs+.431*grain+.18*fine+.067+.397*cloudlet);
        const bank=clamp(.129*curl+.945*cover,0,1)*gap*fade(1.4,.823,d)*g.v;
        amount=mix(amount,max(amount*.835,bank),fade(1.44,.771,d));
      }
      weather[k]=clamp(amount,0,1);
    }
  }
  return weather;
}
