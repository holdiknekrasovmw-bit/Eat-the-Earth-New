import * as T from 'three/webgpu';
import {lanes as encodeLanes,readMask} from './lanes.js';
import {canvasTexture,rng,canvas} from './lib.js';
import painted from './terrain/valley.webp';
import {decodeArt} from './bitmap.js';
import {plots,town,banks,roadCurves} from './watershed.js';
const {min,max,abs}=Math;
function road(points,include){
  const path=new Path2D(),n=points.length;
  path.moveTo(...points[0]);
  include?.(...points[0]);
  for(let i=0;i+1<n;i++){
    const a=points[max(0,i-1)],b=points[i],c=points[i+1],d=points[min(n-1,i+2)];
    const x1=b[0]+(c[0]-a[0])/6,z1=b[1]+(c[1]-a[1])/6,x2=c[0]-(d[0]-b[0])/6,z2=c[1]-(d[1]-b[1])/6;
    path.bezierCurveTo(x1,z1,x2,z2,...c);
    include?.(x1,z1);include?.(x2,z2);include?.(...c);
  }
  return path;
}
function lanes(g,paths){
  g.save();g.lineCap='butt';g.lineJoin='round';
  for(const [width,paint] of [[.92,'#6b8838'],[.774,'#bdb390'],[.661,'#ddcdaf'],[.55,'#6d6874'],[.471,'#83808a'],[.437,'#666575'],[.047,'#f7e6ae']]){
    if(width<.1)g.setLineDash([.25,.31]);
    for(const [j,path] of paths.entries()){
      g.lineWidth=width*(j<3?1:.58);g.strokeStyle=paint;
      g.stroke(path);
    }
  }
  // Leave the channel and banks visible under the raised road deck.
  g.translate(12.3,-3.6733);g.rotate(-Math.atan(.111));
  g.clearRect(-3.78,-1.25,7.56,2.5);
  g.restore();
}
// Keep the driveways independent of the road mask. The texture's outer
// texels must interpolate to plain grass along a country shoulder.
const roadSize=lite=>lite?1280:1792;
export function roadPixels(lite){
  const size=roadSize(lite),pixels=size/108;
  const c=canvas(size,size),g=c.getContext('2d',{willReadFrequently:true});
  g.setTransform(pixels,0,0,pixels,size/2,size/2);
  g.lineCap=g.lineJoin='round';g.globalCompositeOperation='lighter';
  g.strokeStyle='rgba(0,0,0,.033)';
  const trails=driveways.map(points=>road(points));
  for(let i=0;i<15;i++){
    g.lineWidth=.363*(1-i/15);
    for(const path of trails)g.stroke(path);
  }
  // Own the bytes so this can transfer even on canvas implementations
  // with non-detachable ImageData.
  const data=new Uint8Array(g.getImageData(0,0,size,size).data);
  return encodeLanes(data,size);
}
export function roadMask(lite,bytes=roadPixels(lite)){
  const size=roadSize(lite);
  const map=new T.DataTexture(bytes,size,size,T.RGBAFormat);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
function furrows(g,r,plot){
  const {x,z,a,w,d,color,type}=plot;
  g.save();g.translate(x,z);g.rotate(a);
  g.beginPath();g.roundRect(-w/2,-d/2,w,d,.14);
  g.strokeStyle='#586c2f';g.lineWidth=.19;g.stroke();
  g.fillStyle=color;g.globalAlpha=.858;g.fill();g.clip();
  const along=type%2===0;
  if(along)g.rotate(Math.PI*.5);
  const step=r.range(.12,.34),depth=along?w:d,width=along?d:w;
  for(let i=-width/2+.06;i<width*.5;i+=step){
    g.globalAlpha=r.range(.08,.23);
    g.fillStyle=r()<.17?'#fffab9':'#48601f';
    g.fillRect(i,-depth/2,step*.66,depth);
    g.fillStyle='#fff5bf';g.fillRect(i,-depth/2,.035,depth);
  }
  g.globalAlpha=1;
  g.fillStyle='#faf4b42a';g.fillRect(-width/2,-depth/2+.094,width,.088);
  g.fillStyle='#2333292d';g.fillRect(-width/2,depth/2-.164,width,.061);
  // A dirt headland and a narrow tramline through taller crops.
  for(const end of [-1,1]){
    g.fillStyle='#4c3a203d';
    g.fillRect(-width*.478,end*(depth*.5-.28)-.042,width*.956,.084);
    g.fillStyle='#ffe79573';
    g.fillRect(-width*.478,end*(depth*.5-.28)-.009,width*.956,.018);
  }
  g.restore();
}

// The small paths meet the larger road network at their endpoints.
const driveways=[
 [[-35.18,-13.52],[-34.05,-12.846],[-31.122,-12.66],[-30.735,-13.462],[-31.72,-14.213]],
 [[-7.8,-3.09],[-7.12,-4.33],[-7.36,-6.28],[-8.51,-7.45],[-10.07,-7.59]],
 [[-12.66,8.55],[-14.12,8.98],[-15.89,9.49],[-17.48,9.59]],
 [[22.47,-1.51],[21.31,-1.64],[20.32,-1.02],[19.67,-.27]],
 [[23.02,-14.68],[25,-14.8],[27.62,-13.64],[29.33,-12.55]],
 [[-26.26,-43.44],[-25.86,-41.44],[-24.82,-39.93]],
 [[40.92,30.91],[37.57,33.17],[33.21,32.4],[30.66,35],[32.72,39.63],[29.64,44.19],[26.62,46.18],[26.56,47.91]],
 [[10.16,18.68],[11,22.28],[12.53,23.19],[11.25,26.24],[7.07,32.54],[1.24,37.32],[.66,41.23]]
];
// Farm placement needs the road footprints and accepted plots, but does
// not need the 4K field atlas. Both workers use the same height samples.
export function fieldPlan({altitude,radius}){
  // Bézier curves stay inside their control hull. Add room for the
  // widest road and for miter joins on the narrower driveway strokes.
  let extent=0;
  const include=(x,z)=>{extent=max(extent,abs(x),abs(z))};
  const path=points=>road(points,include);
  const roads=roadCurves().map(path),paths=driveways.map(path),roadExtent=extent+2;
  const farms=[];
  for(const p of plots()){
    let ok=true;
    for(const u of [-.5,.5])for(const v of [-.5,.5]){
      const x=p.x+p.w*p.c*u-p.d*p.s*v,z=p.z+p.w*p.s*u+p.d*p.c*v;
      include(x,z);
      if(altitude(x,z)>5.8||banks(x,z)<1.3||town(x,z)<0)ok=false;
    }
    if(ok){
      if(p.type===3)p.color=p.x<0&&p.z<2?'#9279b1':'#9c8242';
      if(p.type===1)p.color='#dca739';
      if(p.type===4)p.color='#84aa42';
      farms.push(p);
    }
  }
  // Read the footprints separately so pastel crops and the cream center
  // line cannot fool the planting pass into leaving a tree on a road.
  const S=1536,K=S/2/radius;
  const m=canvas(S,S).getContext('2d',{willReadFrequently:true});
  m.setTransform(K,0,0,K,S/2,S/2);
  m.lineCap='round';m.lineJoin='round';
  for(const [i,path] of roads.entries()){
    m.lineWidth=i<3?1.18:.789;m.stroke(path);
  }
  m.lineWidth=.571;for(const path of paths)m.stroke(path);
  const roadAt=readMask(m,S,K,roadExtent,60);
  return {farms,roadAt,paths,roads,extent};
}
export const fieldArt=bitmap=>decodeArt(painted,bitmap);
// The geometries only need the alpha footprints. Start the road and
// crop pass while the background painting is still being decoded.
export function fieldStencil(land,lite,share,compact=false){
  const r=rng(153131),W=lite?2816:4096,D=W/2/land.radius;
  const {farms,roadAt,paths,roads,extent}=fieldPlan(land);
  const mask=canvas(W,W),m=mask.getContext('2d',{willReadFrequently:true});
  m.setTransform(D,0,0,D,W/2,W/2);
  for(const p of farms)furrows(m,r,p);
  m.lineCap='round';
  for(const [width,color] of [[.34,'#887741'],[.296,'#f2ce89'],[.204,'#bb9d68'],[.141,'#e6c38b'],[.091,'#b69d59']]){
    m.lineWidth=width;m.strokeStyle=color;for(const path of paths)m.stroke(path);
  }
  lanes(m,roads);
  const feature=readMask(m,W,D,extent+2,100,share);
  // Read the original coverage first. Roads, saved positions and plant
  // seeds must match the previous build even when using a smaller atlas.
  if(compact&&W>1920){
    const color=canvas(1920,1920);
    color.getContext('2d').drawImage(mask,0,0,1920,1920);
    mask.width=mask.height=1;
    return {mask:color,feature,farms,roadAt,compact};
  }
  return {mask,feature,farms,roadAt,compact};
}
export function fieldColor(mask,atlas){
  // Keep the original premultiplied roads and crops on top. Drawing the
  // atlas underneath avoids allocating and copying a second 64 MiB map.
  const g=mask.getContext('2d');
  g.save();
  g.resetTransform();
  g.globalCompositeOperation='destination-over';
  g.drawImage(atlas,0,0,mask.width,mask.height);
  g.restore();
  return canvasTexture(mask);
}
export async function fields(land,lite,source,compact=false){
  const {mask,feature,farms,roadAt}=fieldStencil(land,lite,null,compact);
  const color=fieldColor(mask,source||await fieldArt());
  return {color,feature,farms,roadAt,compact};
}
