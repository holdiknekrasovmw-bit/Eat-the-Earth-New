// Metres in the common tangent plane. Carve the river and inlets once,
// upstream of both the collision grid and its logarithmic paint atlas.
import {noise,folds,rockFace} from '../src/land-noise.js';
import {mix,clamp,fade} from '../src/scalar.js';
const {abs,sqrt,max,min,sin,cos,exp,floor}=Math;
const bell=t=>exp(-t*t);
const oval=(x,z,w,h)=>max(0,1-(x/w)**2-(z/h)**2);
const river=[11.35,10.65,9,8.15,7.98,7.18,5.73,5.32,5.94,7.51,7.79,7.43,7.62,8.52,10.44,11.86,12.02,11.64,12.3,14.7,15.72,16.15,17.31,18.02,17.92,18.91,19.23,20,21.1,22.5,22.78,23.62,24.81,25.4,25.8,26.68,27.5,28.2];
function bend(t){
  t=clamp(t+3,1,river.length-2.0001);
  const i=floor(t),s=t-i,a=river[i],b=river[i+1];
  const m=(b-river[i-1])*.5,n=(river[i+2]-a)*.5;
  return a+(m+(3*(b-a)-2*m-n+(2*(a-b)+n+m)*s)*s)*s;
}
const out={};
export function range(x,z,d,info){
  const u=x*.001,v=z*.001,r=d*.001;
  const a=folds(.183*u+.094*v+3.6,.171*v-.06*u);
  const b=folds(.43*u+.63*a-.311*v,.45*v+.21*u-.37*a);
  const c=folds(.94*u-.64*v+b*.27,1.16*v+.753*u-.48*a);
  const q=noise(3.89*u+2.11*v,-1.76*u+4.39*v);
  const near=fade(57000,24800,d);
  const riverT=-v;
  const streamX=bend(riverT)+.078*c+.016*q;
  const across=(u-streamX)*.82;
  const waterWidth=.16+.107*fade(14,1,riverT)+.06*b+.022*c
    +.68*bell((riverT-6.18)/1.24)+.4*bell((riverT-12.63)/.97);
  const stream=abs(across)-waterWidth*fade(32,21,riverT);
  // Coast Range ridges wrap the valley. Successive folds carry less
  // amplitude, leaving a legible silhouette and quiet patches between.
  const X=u+.8*a+.25*b+.092*c,Z=v+1.08*a+.34*b+.083*c;
  const U=X*.79-Z*.61,V=X*.61+Z*.79;
  const m=fade(4.8,2.45,abs(V-.37*U+6.9+1.18*sin(.71*U)))*fade(26,8,U);
  const spur=fade(4,0,abs(V-.96*U+6.15))*.67;
  const ridge=.5+.5*cos(1.82*V+.37*U+.82*sin(.94*U));
  const folds1=1-abs(noise(.33*X+.07*Z,.28*Z-.143*X));
  const rock=1-abs(noise(1.03*X+.29*Z,.92*Z-.42*X));
  const apron=fade(3,10,r);
  const peaks=2.7*oval(U-17,V+9,8.3,5.4)+2.09*oval(U-24,V-1.2,6.9,7.9)
    +1.47*oval(U-15,V-4.5,4.1,3.4)+2.11*oval(X+15,Z+11,6.1,6.8);
  const coastBend=2.02*bell((u-9)/2.55)+1.6*bell((u-20)/3.5)+2.51*bell((u+12)/3.5)
    -1.23*bell((u-5.8)/1.16)-1.85*bell((u-14.6)/1.84)-1.64*bell((u+7.2)/1.73);
  let sea=mix(691-z,info.shore,fade(3200,13800,d))*.001
    +(.79*b+.31*c+.086*q+1.23*a*fade(3000,15000,d))*.76-coastBend*near;
  // Let the mouth flare into the sound, with small offshore stacks.
  const cut=fade(2600,4400,d)*fade(34,26,riverT)*fade(-4,-1.8,riverT);
  const bank=stream-.37*fade(2.6,.83,riverT);
  const coast=sea;
  sea=mix(sea,min(sea,bank),cut);
  const isle=(h,k,w,f)=>min(w,f)*(1-sqrt(((u-h)/w)**2+((v-k)/f)**2))+.118*c+.079*b;
  const islet=r<30?max(isle(11.47,1.08,.89,.43),isle(10.26,.75,.27,.47),isle(9.61,.14,.16,.1),
    isle(13.57,2.19,.31,.19),isle(6.25,1.9,.44,.189),isle(-9,2.1,1.04,.62),isle(-11.6,1.72,.61,.28)):-10;
  sea=max(sea,islet);
  const channel=fade(4.1,.045,bank)*cut;
  const ranges=(.48+.84*folds1*folds1+.24*rock+.1*ridge+.069*b+.034*c);
  const chain=(.29+.25*apron+.46*m+.65*spur+.42*ridge+.74*peaks)*ranges;
  // Keep the broad inland valley floor between the coastal ridges
  // and the continental range. Bring back high relief on its far side.
  const meadow=oval(X+5.22,Z+14.82,7.1,4.8);
  const rim=fade(24,43,r)*fade(81,46,r)*(.39+.76*folds1+.29*ridge)*(.56+.84*rock);
  const realistic=max(.01,info.m*.001)*(.69+.47*folds1+.17*rock+.094*b+.037*c)+rim*.94;
  const summit=mix(realistic,max(.02,chain*.89),near)*(1-.824*meadow);
  // A softer foot where a ridge ends prevents a sheer pedestal.
  const toe=1-.27*fade(7,3,r);
  const plain=fade(1.3,3.2,sea)*fade(.38,.09,summit);
  const rockiness=fade(-.1,.8,.72*b+.54*a+.28*c);
  const coastalRise=.094*fade(0,.12,sea)+.91*fade(.08,2.9+.86*a,sea);
  const slope=mix(coastalRise,.52*fade(0,.3,sea)+.48*fade(.2,1.7,sea),rockiness);
  const mountain=summit*toe*(1-.96*channel)*mix(1,slope,fade(3.5,.65,sea)*(1-.88*channel));
  const valley=channel*(.021+.047*fade(3.6,13,riverT)+.12*fade(9,27,riverT));
  const island=islet>0&&islet>coast;
  const lowland=near*fade(.27,.75,sea)*fade(.45,1,channel);
  let h=mountain+valley;
  if(island)h=(.25+.2*rock)*fade(0,.48,islet);
  const riverwater=channel*fade(1.2,2.4,riverT);
  let height=sea>0?max(1,h*1000*fade(0,.13,sea)):0;
  if(r>58){
    // Preserve the same surveyed continental relief as the global map.
    const blend=fade(58000,127000,d);
    const oldA=folds(x*.000094+.83,z*.000087+1.9);
    const oldB=folds(.000337*x-.21*oldA,z*.000395+.67*oldA);
    const oldC=folds(.00113*x-.7*oldB,.00149*z-.51*oldA);
    const grain=noise(.0052*x+.013*z,.009*z-.007*x);
    const edge=info.shore+635*oldB+224*oldC+49*grain+1431*oldA+15*noise(x*.035,z*.027);
    const crags=rockFace(.0016*x+.83*oldB,z*.0013+.19*oldA);
    const ridged=.34*oldA+.64*oldB+.47*oldC+.83*crags+.068*grain;
    const g=max(12+6*oldA,info.m);
    const relief=max(0,g*(1+ridged*.89)+(.2+.8*fade(1100,350,info.m))*115*ridged+
      180*fade(860,3200,g)*crags);
    const wind=sin(.000136*x+.21+.75*oldA)*.7+cos(.000112*z+.38*oldB)*.55;
    const crease=abs(.9*noise(x*.000169+.18*oldB+.64*oldA,z*.000139+.38*oldB)+.089*oldC+.068*wind);
    const ravine=fade(.137,0,crease)*fade(65,300,g);
    const old=edge>0?max(1.3,relief*(1-.77*ravine)*(1-.21*info.stream)
      *(.16+.84*fade(-40,1400,edge))*fade(-12,95,edge)):0;
    height=mix(height,old,blend);
    sea=mix(sea,edge*.001,blend);
  }
  out.height=height;out.shore=sea*1000;out.a=a;out.b=b;out.c=c;out.q=q;
  out.ridge=rock;out.plain=max(plain,lowland);out.channel=channel;
  out.river=riverwater;out.coast=coast;out.island=island;
  return out;
}
