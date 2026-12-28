import * as T from 'three/webgpu';
import {V,fade,clamp} from './lib.js';

// The initial grip comes from a metal/cake intersection in the world.
// Once the lip tears free, a broad blade or bowl can roll underneath it.
// The loose piece settles with its torn underside against the working end.
// The working end determines how much space a serving can occupy in
// the hand. Only compress after separation. Leave the cut, material
// coordinates and payout intact, including at giant player scales.
const capacity={dessert:.04,mint:.042,cherry:.037,honey:.052,plum:.045,tongs:.036,
  scoop:.052,melon:.028,tide:.055,pizza:.044,ember:.064,icecream:.047,whisk:.037,star:.044,golden:.065};
export function gatheredRadius(span,id){
  const limit=capacity[id]||.084,start=capacity[id]?limit*.8:.066;
  return span<=start?span:limit-(limit-start)*Math.exp(-(span-start)/(limit-start));
}
export const gatherScale=(ratio,t)=>ratio<1?Math.exp(Math.log(ratio)*fade(.017,.263,t)):1;
const contacts=new WeakMap();
// Worker predictions only contain triangle indices. The live intersection
// is in the current hand frame and lives just as long as this grip.
export const gripContacts=locked=>contacts.get(locked)||[];
export function pinContact(locked,i,point){
  if(!contacts.has(locked))contacts.set(locked,[]);
  contacts.get(locked)[i]=point;
}
const carriers={mint:-.017,cherry:-.021,honey:-.032,scoop:-.029,tide:-.031,ember:-.04,melon:-.010688,icecream:-.03615};
const surfaces=new WeakMap();
// A one-millimetre height field in hand space. Cache one per casting.
// The plate includes the raised edges, rolled lips and the full heel,
// not just the leading few centimetres used to pierce the surface.
export function bearingSurface(fork,metal){
  if(!Object.hasOwn(carriers,fork.item.id))return null;
  const geom=fork.children[0].geometry;
  if(surfaces.has(geom))return surfaces.get(geom);
  const w=217,h=257,cx=108,cy=190;
  const grid=new Float32Array(w*h).fill(-1);
  // Distance from the actual plate in quarter millimetres. A free
  // overhang on the butter knife should bend further than the edge
  // of a spoonful cradled by the sides of a bowl.
  const free=new Uint8Array(w*h).fill(255);
  const s=fork.scale,o=fork.position;
  const {min,max}=geom.boundingBox;
  const x0=Math.max(0,Math.floor((min.x*s.x+o.x)*1000)+cx),x1=Math.min(w-1,Math.ceil((max.x*s.x+o.x)*1000)+cx);
  const y0=Math.max(0,Math.floor((min.y*s.y+o.y)*1000)+cy),y1=Math.min(h-1,Math.ceil((max.y*s.y+o.y)*1000)+cy);
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
    const p=metal(((i-cx)*.001-o.x)/s.x,((j-cy)*.001-o.y)/s.y);
    if(p){grid[j*w+i]=p.height*s.z+o.z;free[j*w+i]=0}
  }
  // Include the very rim between texels. Let overhanging sponge drape
  // down past the edge without stretching triangles at a hard boundary.
  const pos=geom.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=Math.round((pos.getX(i)*s.x+o.x)*1000)+cx;
    const y=Math.round((pos.getY(i)*s.y+o.y)*1000)+cy;
    if(y<0||y>=h||x<0||x>=w)continue;
    const k=y*w+x;
    grid[k]=Math.max(grid[k],pos.getZ(i)*s.z+o.z);
  }
  const drop=.00149,diag=drop*Math.SQRT2;
  for(const d of [1,-1]){
    for(let y=d===1?1:h-2;y>0&&y<h-1;y+=d){
      for(let x=d===1?1:w-2;x>0&&x<w-1;x+=d){
        const k=y*w+x,r=k-d*w;
        grid[k]=Math.max(grid[k],grid[k-d]-drop,grid[r]-drop,grid[r-1]-diag,grid[r+1]-diag);
        free[k]=Math.min(free[k],free[k-d]+4,free[r]+4,free[r-1]+6,free[r+1]+6);
      }
    }
  }
  const top=readPlate({grid,free,w,h,cx,cy});
  surfaces.set(geom,top);
  return top;
}

// The cutter can seat a piece on the same sampled metal while the
// wrist is still reaching. The maps are sent once per casting.
export function readPlate(samples){
  const {grid,free,w,h,cx,cy}=samples;
  function top(x,y,inside=false){
    const u=x*1000+cx,v=y*1000+cy;
    if(u<0||u>=w-1||v<0||v>=h-1)return -1;
    const i=Math.floor(u),j=Math.floor(v),k=j*w+i;
    // The small skirt outside the metal eases deformation only. Never
    // choose a point there as a physical support for the entire load.
    if(inside&&(free[k]||free[k+1]||free[k+w]||free[k+w+1]))return -1;
    const a=grid[k]+(u-i)*(grid[k+1]-grid[k]);
    const b=grid[k+w]+(u-i)*(grid[k+w+1]-grid[k+w]);
    return a+(v-j)*(b-a);
  }
  top.overhang=(x,y)=>{
    const u=x*1000+cx,v=y*1000+cy;
    if(u<0||u>=w-1||v<0||v>=h-1)return .06375;
    const i=Math.floor(u),j=Math.floor(v),k=j*w+i;
    const a=free[k]+(u-i)*(free[k+1]-free[k]);
    const b=free[k+w]+(u-i)*(free[k+w+1]-free[k+w]);
    return (a+(v-j)*(b-a))*.00025;
  };
  top.samples=samples;
  return top;
}
export function sampleServing(arrays,supports){
  // Intersect parallel lines through the actual metal with the actual
  // triangles. No ray object allocations per face, no screen-space guess.
  for(const {points:p,index} of arrays){
    for(let j=0;j<index.length;j+=3){
      const i=index[j]*3,l=index[j+1]*3,k=index[j+2]*3;
      const ax=p[i],ay=p[i+1],bx=p[l],by=p[l+1],cx=p[k],cy=p[k+1];
      const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay,den=ux*vy-uy*vx;
      if(Math.abs(den)<1e-13)continue;
      const x0=Math.min(ax,bx,cx),x1=Math.max(ax,bx,cx),y0=Math.min(ay,by,cy),y1=Math.max(ay,by,cy);
      for(const sample of supports){
        const {x,y}=sample;
        if(x<x0||x>x1||y<y0||y>y1)continue;
        const a=((x-ax)*vy-(y-ay)*vx)/den,b=((y-ay)*ux-(x-ax)*uy)/den;
        if(a<0||b<0||a+b>1)continue;
        const z=p[i+2]*(1-a-b)+p[l+2]*a+p[k+2]*b;
        if(z<sample.lo)sample.lo=z;
        if(z>sample.hi)sample.hi=z;
      }
    }
  }
}
export function fitCradle(id,bit,span,normal,seat,rotation,scale,tracks,top){
  if(!Object.hasOwn(carriers,id))return null;
  const ratio=gatheredRadius(span,id)/span;
  // Roll just far enough to support the centre. Keep the top of the
  // cake facing up and away, revealing the torn side in one turn.
  const dest=V(clamp(.036+.68*normal.x,-.222,.14),-.409,.914).normalize();
  const tumble=new T.Quaternion().setFromUnitVectors(normal,dest);
  const end=tumble.clone().multiply(rotation);
  const box=new T.Box3(),v=V();
  const arrays=[];
  // Work relative to the food's grip. The rest attribute includes the
  // real cut and every separate bit of shell kept on that mouthful.
  const m=new T.Matrix4().compose(V(),end,scale.clone().multiplyScalar(ratio));
  for(const mesh of bit.root.children){
    const g=mesh.geometry,attr=g.attributes.cakeRest||g.attributes.position;
    const points=new Float32Array(3*attr.count);
    for(let i=0;i<attr.count;i++){
      v.fromBufferAttribute(attr,i).sub(seat).applyMatrix4(m);
      v.toArray(points,i*3);box.expandByPoint(v);
    }
    arrays.push({points,index:g.index.array});
  }
  const offset=box.getCenter(V()).negate();
  offset.y+=carriers[id];
  // For a scrap narrower than a spatula slot, use the nearest strip
  // of metal. The middle of a broad serving can bridge that opening.
  if(top&&top(0,carriers[id],true)<-.5&&box.max.x-box.min.x<.018){
    for(const x of [-.005,.005,-.009,.009,-.013,.013]){
      if(top(x,carriers[id],true)>-.5){offset.x+=x;break}
    }
  }
  const supports=[];
  if(top)for(const x of [0,-.008,.008]){
    const y=carriers[id],z=top(x,y,true);
    if(z>-.5)supports.push({x:x-offset.x,y:y-offset.y,z,lo:Infinity,hi:-Infinity});
  }
  for(const curve of tracks)for(const j of [1,4,7,9,11,12]){
    const point=curve[j];
    supports.push({x:point.x-offset.x,y:point.y-offset.y,z:point.z,lo:Infinity,hi:-Infinity});
  }
  sampleServing(arrays,supports);
  let height=-Infinity;
  for(const {z,lo,hi} of supports){
    if(lo<hi)height=Math.max(height,z-lo-Math.min(.0045,(hi-lo)*.32));
  }
  // Lift the bulk of the piece just enough to take the load. The
  // remaining pressure is local to the bowl or rim, including during a
  // quick turn. A tall tree on the icing mustn't elevate the whole bite.
  let edge=-Infinity;
  const seating=[],drape=[];
  if(top){
    for(const {points:p} of arrays){
      const gaps=new Float32Array(p.length/3);
      const bend=new Float32Array(gaps.length);
      seating.push(gaps);drape.push(bend);
      for(let j=0;j<p.length;j+=3){
        const x=p[j]+offset.x,y=p[j+1]+offset.y;
        edge=Math.max(edge,top(x,y,true)-p[j+2]);
        gaps[j/3]=p[j+2]-top(x,y);
        bend[j/3]=fade(.003,.051,top.overhang(x,y));
      }
    }
    // Small pieces and flat skins can miss every sampled line. They
    // can still rest on a real vertex over the metal.
    if(edge>-.08){
      if(!Number.isFinite(height))height=edge;
      else height+=clamp(edge-height-.003,-.006,.010);
    }
    // Pin the underside against lateral slip. The soft outer edge can
    // still flex under weight and inertia when the player looks around.
    for(const gaps of seating)for(let j=0;j<gaps.length;j++){
      gaps[j]=1-fade(.002,.016,gaps[j]+height);
    }
  }
  offset.z=height;
  // A crescent can have its centre outside the solid. Keep an initial
  // pin on fragments that hang too far past the bowl's edge.
  if(!Number.isFinite(height)||offset.length()>.119||height<-.046)return null;
  const roll=id==='melon'||id==='icecream';
  const center=roll?box.getCenter(V()):null;
  const size=roll?box.getSize(V()):null;
  // A round bowl curls the flat outer layer around the center of the
  // load. Keep tiny loose fragments and thin scraps as they were cut.
  const ball=roll&&Math.min(size.x,size.y,size.z)>.014?
    [center.x,center.y,center.z,.5*Math.cbrt(size.x*size.y*size.z)]:null;
  return {end:end.toArray(),offset:offset.toArray(),seating,drape,ball};
}

// A fork keeps a real puncture on the metal as the serving contracts.
// The innermost engaged tine is the most stable one for a partial cut.
// The same grip anchors a crescent too narrow to roll onto a plate.
function pierced(id,span,rotation,tracks,locked){
  const points=gripContacts(locked);
  let rail=-1;
  for(const i of points.keys())if(points[i]&&(rail<0||Math.abs(points[i].x)<Math.abs(points[rail].x)))rail=i;
  if(rail<0)return null;
  const pin=points[rail],ratio=gatheredRadius(span,id)/span;
  const path=tracks[rail],travel=V();
  // Slide along the shank just enough to leave some tine embedded at
  // the tip. Fragments on a blade stay at their point of purchase.
  if(!Object.hasOwn(carriers,id)){
    const mid=path[Math.floor(path.length*.54)];
    if(pin.y>mid.y)travel.subVectors(mid,pin).clampLength(0,.013);
  }
  const offset=pin.clone().multiplyScalar(1-ratio).add(travel);
  const end=rotation.clone();
  return {id,end,offset,pierced:true,seating:[],drape:[],apply(lift,t){
    lift.position.copy(pin).multiplyScalar(1-gatherScale(ratio,t)).addScaledVector(travel,fade(.082,.283,t));
  }};
}
export function cradle(id,bit,span,normal,seat,rotation,scale,tracks,top,prepared,locked){
  const fit=prepared===undefined?fitCradle(id,bit,span,normal,seat,rotation,scale,tracks,top):prepared;
  if(!fit)return pierced(id,span,rotation,tracks,locked);
  const {seating,drape}=fit;
  const begin=rotation.clone(),end=new T.Quaternion().fromArray(fit.end);
  const offset=V().fromArray(fit.offset),delta=V();
  return {id,end,offset,top,seating,drape,ball:fit.ball,apply(lift,t,chew){
    const u=fade(.024,.263,t);
    lift.quaternion.slerpQuaternions(begin,end,u);
    delta.copy(offset).multiplyScalar(u);
    // Let the metal slide under the bite in the direction of travel.
    delta.y+=clamp(span*.093,.001,.007)*Math.sin(u*Math.PI);
    // Tip the load out over the front edge at the mouth. Keep the
    // vertical support instead of pushing the food into the metal.
    delta.y+=(.011-carriers[id]*.74)*fade(.191,.422,chew);
    lift.position.copy(delta);
  }};
}
