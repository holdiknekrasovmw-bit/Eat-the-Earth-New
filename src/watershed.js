// North is up the valley. The river meanders down from the high country
// and cuts a small estuary in the bluffs below the last row of houses.
import {mix,clamp,fade,rng} from './scalar.js';
import {noise,folds,rockFace} from './land-noise.js';
const {sin,cos,min,max,abs,exp,sqrt}=Math;
export const spine=z=>13.6+5.63*sin(z*.104+.15)+1.27*sin(z*.218+1.21)+.43*cos(z*.368);
export const channel=z=>1.48+.34*sin(z*.175+.7)+.35*fade(-26,15,z)+2.05*fade(15,51,z)+.54*fade(-10,-37,z)
  +.59*fade(6.82,1.75,abs(z+48.3))
  +3.74*fade(-53,-61,z)*fade(-78,-66,z)+3.2*fade(-92,-102,z);
export const shore=x=>41.22+5.7*cos(.111*x-1.28)+3.25*sin(.236*x+.63)+1.25*sin(.41*x+2.84)+7.9*sin(.041*x+.82)+.45*cos(x*.634);
export const shelfBend=(x,z)=>z>=-42||z<=-58?0:
  .75*fade(-42,-48,z)*fade(-58,-51,z)*fade(1.7,8,abs(x-spine(z)))*(.84*noise(x*.62,z*.28)+.72*noise(x*.24,z*.13));
export const seaLevel=z=>.055+fade(-20,-36,z)*.34+fade(-33,-36.5,z)*1.15+fade(-36,-49,z)*.52+
   fade(-48.35,-50.4,z)*6.65+fade(-50,-59,z)*.76+fade(-76,-87,z)*2.47;
// A few rocky islets off the coast. Each shore and its breaking surf
// use the same signed distance as the cuttable height field.
export const islands=[
  [-61,45,5.1,2.5,2.7,.26],[-58,49,1.75,1.3,1.55,.69],[-68,44,2.4,1.7,1.68,-.55],
  [-35,54.7,4.9,4.2,3.92,.44],[-29,59,3.3,1.4,2.1,.32],[-37.5,59.9,1.58,1.63,1.73,-.16],
  [-14,46.4,1.44,1.15,1.86,-.75],[-11.8,48.3,.82,.87,1.13,.14],
  [-2.5,67,6.5,2.93,3.5,.59],[3.4,71,1.8,2.12,1.7,-.14],[-8,64,1.8,1.2,1.4,.36],
  [20,66.9,1.95,1.6,2.28,.37],[22.8,65.33,1.36,.92,1.32,-.52],
  [39.8,54.7,4.4,2.7,3.7,-.32],[36.8,57.5,2.8,1.34,2.09,-.66],[45.6,53.3,1.4,1.5,1.55,.81],
  [50.2,71,2.3,2.35,3.42,1.12],[54.9,69.8,1.6,1.75,1.86,.33],
  [80,49,6.6,4,3.15,-.13],[86,42,2.5,2.3,1.68,-.22],[-85,72,4.3,6,4.7,-1.3]
].map(([x,z,w,h,r,a])=>({x,z,w,h,r,c:cos(a),s:sin(a)}));
const buckets=Array.from({length:16*16},()=>[]);
for(const p of islands){
  const b=12+max(p.w,p.h)*1.5;
  for(let i=Math.floor((p.x-b)/16);i<=Math.floor((p.x+b)/16);i++)for(let j=Math.floor((p.z-b)/16);j<=Math.floor((p.z+b)/16);j++)
    buckets[(i+8)+16*(j+8)]?.push(p);
}
function islandAt(x,z,high){
  if(Math.abs(x)>106||z>102)return high?0:-30;
  const list=buckets[(Math.floor(x/16)+8)+16*(Math.floor(z/16)+8)];
  let best=-30,rise=0;
  if(list)for(const a of list){
    const u=x-a.x,v=z-a.z,q=(u*a.c+v*a.s)/a.w,p=(v*a.c-u*a.s)/a.h;
    const d=(1-sqrt(p*p+q*q))*min(a.h,a.w);
    if(d>best){best=d;rise=a.r}
  }
  return high?rise:best;
}
export function banks(x,z,axis=spine(z),width=channel(z)){
  const dx=abs(x-axis);
  const braid=dx<12?.19*noise(.55*x,1.16*z)+.113*noise(1.85*x+.6*z,2.61*z):0;
  const fluvial=dx-width+braid*fade(.62,2.8,abs(z+3.6));
  if(z<14)return z<-90?max(fluvial,-99.5-z+.35*noise(x*.52,z*.41)):fluvial;
  const wind=noise(x*.23,z*.49)*.62+noise(x*.83,z*.931)*.2+.092*noise(x*2.27,z*1.67);
  const land=shore(x)-z+wind;
  const islet=z>28?islandAt(x,z,false)+.54*wind:-96;
  return max(islet,min(fluvial,land));
}
export const cape=(x,z)=>fade(9,1.8,Math.sqrt((x-26.56)**2+(z-47.91)**2));
export const town=(x,z)=>max(abs(x)-4,abs(z)-6);
const peaks=[
  [-45,-73,25,26,20],[-59,-53,21,16,7],[-76,-50,23,14,16],
  [-14,-76,19,20,14],[-22,-90,33,28,26],[-13,-57,9,14,14],
  [39,-68,28,26,21],[62,-60,22,30,19],[71,-82,32,18,14],
  [78,-29,12,25,18],[52,-39,14,14,13],[84,2,17,22,21],
  [-62,-21,17,22,17],[-69,8,11,29,16],[-75,31,11,17,21],
  [-35,27,6,16,11],[53,34,7,28,18],[73,21,10,16,17],
  [-17,-26,5.7,12,11],[-37,-6,3.5,16,12],[21,17,3.8,8,12],
  [33,-23,5.9,11,17],[-49,38,7,13,11],[-12,39,3.3,14,12],
  // Continue the mountain chains towards the Pacific Northwest. Both
  // the close grid and the wider mesh evaluate these same slopes.
  [-93,-42,13,22,24],[-109,-20,22,24,28],[-132,-32,15,30,37],
  [-111,9,14,21,16],[-148,11,19,27,24],[-134,32,12,24,13],
  [-64,-93,10,37,30],[-42,-117,19,24,13],[-69,-135,14,35,28],
  [6,-113,19,14,27],[44,-126,14,29,34],[20,-152,11,19,21],
  [110,-102,12,46,31],[103,-65,22,25,16],[139,-82,14,15,28],
  [97,-20,18,28,19],[133,-2,13,29,18],[113,9,9,18,12],
  [125,37,14,16,13],[155,21,9,14,23],[-181,-24,15,21,29]
];
// A peak's support ends at squared radius 4.4. Keep the candidates in
// declaration order so overlapping ridges add in exactly the same order.
const peakCells=new Map(),noPeaks=[];
const peakCell=x=>Math.floor(x/16);
for(const peak of peaks){
  const [x,z,,w,d]=peak;
  for(let j=peakCell(z-2.1*d);j<=peakCell(z+2.1*d);j++){
    for(let i=peakCell(x-2.1*w);i<=peakCell(x+2.1*w);i++){
      const cell=j*128+i;
      if(!peakCells.has(cell))peakCells.set(cell,[]);
      peakCells.get(cell).push(peak);
    }
  }
}
export const ripple=(x,z)=>.53*sin(.154*x+.211*z+.5*sin(x*.23))+.32*sin(.38*x-.174*z)+.15*cos(.37*x+.61*z);
const bridgeLine=(x,z)=>abs(z+3.64+.111*(x-12));
// Only the approaches rise to the road. The river runs under the five vaults.
const abutment=(x,z)=>fade(.76,.412,bridgeLine(x,z))*fade(5.27,3.72,abs(x-12.3))*fade(3.46,3.84,abs(x-12.3));
const crossing=(x,z)=>x>=6&&x<19&&z>=-6.5&&z< -1.5;
function height(x,z,axis=spine(z),width=channel(z)){
  // Beyond all shore and island buckets the sea is level, including
  // the southern side of each outer ring.
  if(z>102)return .055;
  const t=town(x,z);
  if(t<.001)return 1.08;
  const d=banks(x,z,axis,width);
  const bridge=abs(x-12.3)<5.27?abutment(x,z):0,level=1.135;
  const river=z>=-20?.055:seaLevel(z+shelfBend(x,z)),stream=fade(14,2,abs(x-axis));
  if(d<0)return mix(river,level,bridge);
  if(z>28&&islandAt(x,z,false)>-1.5&&shore(x)-z<-.5){
    const h=islandAt(x,z,true);
    return .055+fade(0,h*.71,d)*(h*(.85+.32*folds(x*.85,z*.98))+.19*noise(x*1.83,z*2.11));
  }
  const a=ripple(x,z),b=ripple(2.42*z,1.87*x);
  const nx=x+2.5*a+.95*b,nz=z+2*ripple(z,x);
  let h=0,secondary=0;
  const local=peakCells.get(peakCell(nz)*128+peakCell(nx))??noPeaks;
  for(const peak of local){
    const u=(nx-peak[0])/peak[3],v=(nz-peak[1])/peak[4];
    const r=u*u+v*v;
    if(r>4.4)continue;
    const m=peak[2]*max(0,exp(-r*.94)-.016);
    secondary+=m;
    if(m>h)h=m;
  }
  const rock=fade(2,13,h);
  const roughness=.44*cos(.7*x+.24*z+1.3*a)+.49*sin(.97*x-.57*z+b)+.18*cos(1.7*x+.93*z);
  const toes=fade(.54,16,d),valley=fade(2,22,d);
  const raw=(h*.64+.36*secondary)*(1+.12*a+.062*b+.032*roughness*rock);
  const ridge=raw*mix(.24*toes,1,valley);
  const alpine=fade(2.25,16,ridge);
  const face=alpine||d<1.32?rockFace(x,z):0;
  let highlands=0;
  if(alpine){
    const crags=(abs(sin(x*.5+z*.413+b*.48))-.56)*1.62+.53*sin(z*.993-x*.864);
    highlands=alpine*(crags*.61+face*(3.47+.12*h)+2.42*folds(x*.07+z*.06,z*.19));
  }
  const slope=1.19+ridge+.58*a+.18*b+.27*roughness*rock+highlands+.121*folds(x*.72,z*.51);
  const nearCoast=fade(18,34,z),tide=fade(0,.41,d);
  const headland=abs(x-26.56)<9&&abs(z-47.91)<9;
  let wall=0;
  if(headland||nearCoast&&d<8){
    const cliff=nearCoast*fade(-.17,.47,noise(x*.077,42.219)+.24*cos(.66*x));
    wall=(cliff*fade(8,2,d)*(.78+.47*noise(.69*x,z*.42))+.87*cape(x,z))*2.94;
  }
  const gorge=stream&&z<-32?stream*fade(-32,-51,z)*(1.77+1.52*folds(x*.36,z*.28)):0;
  const beach=mix(.055+.126*min(d,1.24),slope,fade(.49,3.65,d));
  const shelf=mix(face*.21,.0,fade(0,1.32,d));
  const ground=max(.055,beach)+tide*wall+fade(0,1.48,d)*gorge-.21*stream*(1-nearCoast)*fade(4,1,d)*tide;
  const apron=headland?mix(ground,3.88,fade(2.77,1.45,Math.hypot(x-26.56,z-47.91))):ground;
  // Ease the four approaches into the slope over several car lengths.
  // Keep the bridge abutment and waterline at their surveyed elevations.
  const exit=fade(2.17,.46,abs(abs(z)-3.1))*fade(3.96,4.08,abs(x));
  const grade=fade(0,mix(1.58,x>0&&z<0?5.6:4.49,exit),t);
  return mix(mix(1.08,max(.055,apron+tide*shelf)+(river-.055)*fade(25,3,d),grade),level,bridge);
}
export const snowline=(x,z)=>16.82+1.58*sin(.46*x-.52*z)+1.31*ripple(x*.51,z*.51)+2.15*folds(x*.28,z*.24);
function heights(radius,step,N,stride){
  const h=new Float32Array(stride*stride);
  for(let j=0,k=0;j<=N;j++){
    const z=j*step-radius,axis=spine(z),width=channel(z);
    for(let i=0;i<=N;i++,k++)h[k]=height(i*step-radius,z,axis,width);
  }
  for(let t=0;t<2;t++){
    const a=h.slice();
    for(let k=stride+1;k<h.length-stride-1;k++)if(a[k]>10&&k%stride!==0&&k%stride!==N){
      h[k]=mix(a[k],(a[k-1]+a[k+1]+a[k-stride]+a[k+stride])*.25,.639*fade(10,18,a[k]));
    }
  }
  // Grade the whole footprint, including front steps and outbuildings,
  // into the walkable height field. Leave the riverbed untouched.
  for(const [x,z,y,w,d] of [
      [-9,-7.95,1.405,2.5,1.55],[-18.25,8.75,1.67,1.75,1.98],
      [19.97,-.18,.865,.85,.87],[29.32,-12.68,5.45,1.44,1.24],
      [-24.71,-39.79,3.13,1.1,.895],[.35,41.411,1.074,.9,.854],
      [28.25,47.28,3.88,1.25,1.22],[-31.72,-14.213,4.29,1.15,1.15]]){
    for(let j=Math.floor((z+radius-d-1.27)/step);j<=(z+radius+d+1.27)/step;j++)
      for(let i=Math.floor((x+radius-w-1.27)/step);i<=(x+radius+w+1.27)/step;i++){
        const X=i*step-radius,Z=j*step-radius,k=j*stride+i;
        if(banks(X,Z)<.053)continue;
        h[k]=mix(h[k],y,fade(.98,0,max(abs(X-x)-w,abs(Z-z)-d)));
      }
  }
  return h;
}
export function landform(step=.5,built=null){
  // One indexed continuous height field. Topography queried by walking
  // uses the same diagonal as the two facets at every grid location.
  const radius=108,N=Math.round(radius*2/step),stride=N+1;
  const h=built?.h??heights(radius,step,N,stride);
  const base=(x,z)=>{
    // At the positive edges use the last facet with unit barycentric
    // weight. This makes its vertices identical to the outer mesh.
    const a=clamp((x+radius)/step,0,N),b=clamp((z+radius)/step,0,N);
    const i=min(N-1,a|0),j=min(N-1,b|0),k=j*stride+i,u=a-i,v=b-j;
    if(u+v<1)return h[k]*(1-u-v)+h[k+1]*u+h[k+stride]*v;
    return h[k+stride+1]*(u+v-1)+h[k+1]*(1-v)+h[k+stride]*(1-u);
  };
  // The narrow crossing needs its own fine grid. Match every point on
  // the perimeter to the adjacent coarse grid, including the diagonals.
  const nx=208,nz=80,cross=built?.cross??new Float32Array((nx+1)*(nz+1));
  if(!built)for(let j=0,l=0;j<=nz;j++){
    const z=-6.5+j/16,axis=spine(z),width=channel(z);
    for(let i=0;i<=nx;i++,l++){
      const x=6+i/16;
      const f=fade(0,7,Math.min(i,j,nx-i,nz-j));
      cross[l]=mix(base(x,z),height(x,z,axis,width),f);
    }
  }
  const altitude=(x,z)=>{
    if(!crossing(x,z))return base(x,z);
    const a=(x-6)*16,b=(z+6.5)*16,i=a|0,j=b|0,k=j*(nx+1)+i,u=a-i,v=b-j;
    if(u+v<1)return cross[k]*(1-u-v)+cross[k+1]*u+cross[k+nx+1]*v;
    return cross[k+nx+2]*(u+v-1)+cross[k+1]*(1-v)+cross[k+nx+1]*(1-u);
  };
  return {radius,altitude,N,stride,h,step,crossing,nx,nz,cross};
}
export function plots(){
  // A few families of straight fields following the road, and small
  // rectangular orchards. Long strips leave the slopes free for trees.
  const r=rng(42071);
  const list=[];
  const colors=['#819f31','#d2af40','#9caf43','#d6a549','#77a852','#8dbb53',
    '#54954e','#b3bd45','#ccb045','#8caa2c','#c29348','#67a95e'];
  function farms(x0,z0,count,rows,w,d,a){
    const c=cos(a),s=sin(a);
    let offset=0;
    for(let j=0;j<rows;j++){
      const length=d*r.range(.72,1.22);
      let dx=r.range(-.6,.6);
      for(let i=0;i<count;i++){
        const width=w*r.range(.68,1.24),gap=r.range(.14,.39);
        const x=x0+c*(dx+width*.5)-s*(offset+length*.5),z=z0+s*(dx+width*.5)+c*(offset+length*.5);
        dx+=width;
        if(town(x,z)<3||banks(x,z)<min(length,width)*.5+.3||r()<.13)continue;
        list.push({x,z,c,s,w:width-gap,d:length-gap,a,color:r.pick(colors),type:r.int(0,5)});
      }
      offset+=length;
    }
  }
  farms(-31,-8,3,4,7.6,5.4,-.023);
  farms(-21,16,5,2,6.4,5.3,-.13);
  farms(-44,8,3,3,6.5,5.8,.21);
  farms(-8,-29,3,3,6.4,5.9,-.12);
  farms(-4,6.82,3,2,5.2,3.69,.018);
  farms(23,-9,4,4,6.27,5.8,.09);
  farms(32,14,5,3,6.7,5.4,-.13);
  farms(4,29,2,2,6.8,6.1,-.31);
  farms(-39,-43,4,3,5.9,5.4,.27);
  for(const [x,z,w,d,a,color,type] of [
    [-9.228,-11.81,5.27,4.11,-.072,'#cd9c33',1],[-14.58,-11.61,4.91,3.68,-.072,'#88ae4b',4],
    [-9.91,-16.025,4.34,3.66,-.074,'#739d39',3],[-4.37,-10.04,4.07,4.473,-.097,'#74a645',4],
    [3.292,-10.9,6.933,4.43,-.12,'#d8a948',1],[3.273,-15.247,6.45,3.52,-.12,'#79b339',0],
    [16.38,-13.53,4.383,4.71,-.28,'#92be3f',4],[26.546,-16.78,5.16,5.67,.13,'#dba439',1],
    [32.528,-15.968,6.185,4.735,.131,'#86a637',0],[29.85,-21.46,7.524,4.93,.13,'#829c3d',3]
  ])list.push({x,z,w,d,a,color,type,c:cos(a),s:sin(a)});
  return list;
}
export function roadCurves(){
  return [
    [[-4,-3.1],[-7.66,-3.1],[-10,-2.66],[-13.7,-2.9],[-23.1,-3.04],[-27.7,-4.1],[-33,-10.6],[-37.6,-17.5],[-36,-27.13],[-31.8,-40.4],[-28,-43.1],[-24,-44.6],[-15,-46.4],[-2.6,-48.2]],
    [[-4,3.1],[-7.6,3.1],[-10.86,3.6],[-12.6,6.59],[-12.7,11.32],[-14,16.38],[-12.9,24.3],[-8.7,27.8],[-3.7,28.5],[5.5,27.2],[10,24],[10.2,18.5],[8.79,12.9],[8.3,8.7],[6.7,4.18],[5.37,3.1],[4,3.1]],
    [[4,-3.1],[6,-3.1],[10.8,-3.52],[15,-4],[19.65,-4.31],[22.5,-3.5],[23.11,3.91],[25,12.63],[31.25,14.38],[32.72,21.8],[34.72,28.1],[41.2,31.12]],
    [[-12.65,10.91],[-17.29,11.39],[-25.8,11.54],[-32.93,10.63],[-37.72,9.8],[-43.38,8.33],[-47.8,4.12],[-48,-3.09],[-46.37,-10.86],[-39.7,-16.97],[-37.4,-17.78]],
    [[22.5,-3.5],[22.4,-10.31],[23.16,-16.11],[22.12,-25.87],[20.64,-31.58],[23.5,-39.3],[31.5,-42.7]]
  ];
}
export function recipeAt(p){
  const {x,y,z}=p;
  if(abs(x)<=4&&abs(z)<=6){
    if(abs(x-1.4/15)<.39&&abs(z+77.2/15)<.42)return 'mint';
    if(abs(x)<.26&&abs(z)<3.1||abs(abs(z)-3.1)<.27)return 'cocoa';
    if(y>1.68)return 'matcha';
    if(y>1.19)return x<0?'lemon':'birthday';
    return 'matcha';
  }
  if(y>snowline(x,z))return 'vanilla';
  if(y>10.7)return 'forest';
  const d=banks(x,z);
  if(abutment(x,z)>.55)return 'caramel';
  if(d<0)return 'blueberry';
  if(d<1.11)return 'caramel';
  if(y>3.16)return 'forest';
  return ripple(x*.67,z*.67)>.42?'lemon':'matcha';
}

// Continue the walked terrain well beyond the fork's reach. The first
// ring shares every position with the square landscape. Later bands
// spread out with distance so the sea stays open up to the horizon.
const rimStep=j=>.5*j+.0164*j*j+.000116*j*j*j;
export function outerRim(land,builtRing){
  const {radius,N}=land,rows=82,count=4*N;
  const ring=builtRing??new Float32Array((rows+1)*count),radii=[];
  function point(i,r){
    const t=((i%N)/N*2-1)*r;
    return i<N?[t,-r]:i<2*N?[r,t]:i<3*N?[-t,r]:[-r,-t];
  }
  for(let j=0;j<=rows;j++){
    const depth=rimStep(j),r=radius+depth;
    radii.push(r);
    // The terrain worker can send all the heights. Only the ring radii
    // and the sampling functions need to be reconstructed on receipt.
    if(builtRing)continue;
    for(let i=0;i<count;i++){
      const [x,z]=point(i,r);
      ring[i+count*j]=j?height(x,z):land.altitude(x,z);
    }
  }
  function lookup(x,z){
    const a=abs(x),b=abs(z),r=max(a,b);
    if(r<=radius)return land.altitude(x,z);
    const off=a>b?(x>0?1.5+.5*z/r:3.5-.5*z/r):(z>0?2.5-.5*x/r:.5+.5*x/r);
    const n=off*N,k=Math.floor(n),i=k%count,l=(i+1)%count,u=n-k;
    let low=0,high=rows;
    while(high-low>1){
      const p=(low+high)>>1;
      if(radii[p]<r)low=p;else high=p;
    }
    const f=low*count,t=clamp((r-radii[low])/(radii[high]-radii[low]),0,1);
    return mix(mix(ring[f+i],ring[f+l],u),mix(ring[f+count+i],ring[f+count+l],u),t);
  }
  return {ring,point,rows,count,radii,rimStep,lookup};
}
