import {V,clamp,fade,mix,TAU} from './lib.js';
import {scoopRadius} from './portions.js';

// Sample equal solid angles, then equal volumes along each radial segment.
// The cutter's skew is a shear, so it preserves volume. Each sample must
// also be inside the ORIGINAL solid and outside all previous cuts.
const directions=[];
const pairs=768,layers=9;
for(let i=0;i<pairs;i++){
  const f=(i+.5)/pairs,l=Math.sqrt(1-f*f),a=i*TAU*.6180339887498949;
  const x=l*Math.cos(a),y=l*Math.sin(a);
  for(const sign of [1,-1]){
    const strata=[];
    const phase=((2*i+(sign>0?.5:1.5))*.7548776662466927)%1;
    for(let j=0;j<layers;j++)strata.push(Math.cbrt((j+phase)/layers));
    directions.push({x:x*sign,y:y*sign,z:f*sign,strata});
  }
}
// At giant scale a mailbox can fit entirely between two radial samples.
// Integrate over the smaller box if it is thin or mostly enclosed. Keep
// the lattice fixed in object space so the same whole item has the same
// value in every larger forkful, independent of approach and random seed.
function bounded(tool,inside,bounds){
  const lo=tool.box.min,hi=tool.box.max,{min,max}=bounds;
  const x=Math.max(lo.x,min.x),y=Math.max(lo.y,min.y),z=Math.max(lo.z,min.z);
  const dx=Math.min(hi.x,max.x)-x,dy=Math.min(hi.y,max.y)-y,dz=Math.min(hi.z,max.z)-z;
  const volume=dx*dy*dz,r=tool.r;
  if(Math.min(dx,dy,dz)<=0)return 0;
  if(volume>1.55*r*r*r&&Math.min(dx,dy,dz)>.17*r)return null;
  // Three irrational strides distribute a fixed budget over all axes,
  // including long narrow posts and repeated slats.
  const count=16384;
  let hits=0;
  for(let i=1;i<=count;i++){
    const a=x+dx*((.5+i*.8191725133961645)%1);
    const b=y+dy*((.5+i*.6710436067037893)%1);
    const c=z+dz*((.5+i*.5497004779019703)%1);
    if(inside(a,b,c)>0&&tool.distance(a,b,c)<0)hits++;
  }
  return hits*volume/count;
}
export function measure(tool,inside,scale=1,bounds=null){
  if(bounds){
    const volume=bounded(tool,inside,bounds);
    if(volume!=null)return 1e6*scale*volume;
  }
  const {o}=tool,tip=V();
  let sum=0;
  for(const {x,y,z,strata} of directions){
    const radius=tool.project(x,y,z,tip);
    tip.sub(o);
    let hits=0;
    for(const t of strata){
      if(inside(o.x+tip.x*t,o.y+tip.y*t,o.z+tip.z*t)>0)hits++;
    }
    sum+=hits*radius*radius*radius;
  }
  // project() samples the pre-stretch radial coordinates. The normal
  // stretch has determinant plunge. The bounded path above integrates
  // directly in world coordinates and already includes this volume.
  return 1e6*scale*sum*(2*TAU/(3*directions.length*layers))*(tool.plunge||1);
}

// An analytic globe has a known amount of cake. Near the end the small
// sampling errors from a hundred individual bites would otherwise leave
// progress just shy of 100%, or show 100% with a piece still on screen.
// Use the surviving, outward-facing triangles as an independent estimate
// of what is left. Signed tetrahedra work for hollow and separated pieces
// too. Their total surface area distinguishes a visible thin rind from dust.
const surfaceTotals=new WeakMap();
const watchedIndices=new WeakMap();
// An in-flight cutter can accept a temporarily masked panel once the
// original indices are restored. Keep no buffers alive for this check.
export function indexRevision(index){
  const state=watchedIndices.get(index);
  if(state?.live===index.version)return state.start;
  watchedIndices.set(index,{live:index.version,start:index.version});
  return index.version;
}
// A pressure dent hides a handful of faces only for the duration of a
// draw. On exact restoration keep the cached volume and footing. Any
// intervening edit or buffer replacement still forces a fresh measure.
export function restoredIndex(g,before){
  const state=watchedIndices.get(g.index);
  if(state&&state.live===before&&g.index.version===before+2)state.live=g.index.version;
  const old=surfaceTotals.get(g);
  if(old&&old.i===g.index&&old.iv===before&&g.index.version===before+2)old.iv=g.index.version;
}
// Each new cavity can be measured once when the cut is made. Waiting
// for the last 9% to measure thousands of old cavities stalls the hand.
export function surfaceMeasure(g,center){
  const {attributes:{position},index}=g,ix=index.array;
  const old=surfaceTotals.get(g);
  if(old&&old.i===index&&old.iv===index.version&&old.p===position&&
      old.pv===position.version&&old.center.equals(center))return old;
  const a=V(),b=V(),c=V(),cross=V();
  let sum=0,area=0;
  for(let i=0;i<ix.length;i+=3){
    if(ix[i]===ix[i+1])continue;
    a.fromBufferAttribute(position,ix[i]);
    b.fromBufferAttribute(position,ix[i+1]).sub(a);
    c.fromBufferAttribute(position,ix[i+2]).sub(a);
    cross.crossVectors(b,c);
    sum+=a.sub(center).dot(cross);
    area+=cross.length();
  }
  const result={i:index,iv:index.version,p:position,pv:position.version,center:center.clone(),sum,area};
  surfaceTotals.set(g,result);
  return result;
}
function residue(p){
  let sum=0,area=0;
  for(const m of p.root.children){
    const q=surfaceMeasure(m.geometry,p.center);
    sum+=q.sum;area+=q.area;
  }
  return {volume:Math.abs(sum)/6,area:area/2};
}
export function planetServing(part,rest,tool,volume,piece){
  const {radius:r,volumeScale=1}=part.tag,scale=1e6*volumeScale;
  // Match the order used for the progress goal before converting to cm³.
  const total=(2*TAU*r**3/3)*scale;
  // Stroke data already travels with each cut through the worker, undo
  // and replay. Never mutate the previous stroke or the caller's input.
  const eaten=part.cuts.at(-1)?.params[7]?.planetEaten||0;
  const left=Math.max(0,total-eaten);
  // A very thin remnant can fall between all of the radial samples.
  // Measure the cut itself, bounded by its area and extents, before
  // reconciling that portion with the outstanding mass.
  if(!volume&&!piece.empty){
    const q=residue(piece),s=piece.size;
    volume=Math.min(Math.max(q.volume,.002*q.area**1.5),s.x*s.y*s.z,q.area**1.5/(6*Math.sqrt(Math.PI)))*scale;
  }
  if(rest.length&&left-volume<total*.09){
    const q=residue(rest[0]);
    // Bring stray crumbs along with the last real forkful. Check the
    // weight AND surface, so a large thin crescent remains playable.
    const crumbs=left-volume<total*.015&&q.area<.95*r*r&&q.volume<.048*r**3;
    if(crumbs||q.area<.14*r*r&&q.volume<.002*r**3){
      rest.length=0;
    }else{
      // Signed volumes can nearly cancel for a few widely scattered
      // open slivers. Keep a small reserve for their actual surface.
      const estimate=Math.max(q.volume,.005*q.area**1.5)*scale;
      const portion=volume/(volume+estimate||1);
      volume=mix(volume,left*portion,fade(.09,.04,(left-volume)/total));
      volume=clamp(volume,0,left*.99999);
    }
  }
  if(!rest.length)volume=left;
  tool.params[7].planetEaten=eaten+volume;
  return volume;
}

// Game units. Keep the physical spring's safe limits separate from the
// score. Twice as much edible volume earns twice as much before rounding.
export function serving(volume,scale=1){
  const cal=Math.max(1,Math.round(volume/3));
  const amount=clamp(volume/(1e6*(scoopRadius*scale)**3*1.74),.14,1.47);
  return {volume,cal,amount};
}
