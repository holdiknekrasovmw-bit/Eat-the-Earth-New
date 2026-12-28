import {V,fade,rng} from './lib.js';
import {outward} from './earth-space.js';

// The original and skinned meshes share their vertex order. Find the
// contact in the original span, then track both moving vertices directly.
// A very wide spoon can divide a thin shell between two lining samples.
const keyAt=(p,i)=>p.getX(i)+','+p.getY(i)+','+p.getZ(i);
function contact(bit,part,radius,creamAt,shared){
  const p=V(),q=V();
  for(const filling of [true,false]){
    const face=part.root.children.findLastIndex(m=>!!m.material.filling===filling);
    const lifted=bit.root.children.findLast(m=>!!m.material.filling===filling);
    if(face<0||!lifted)continue;
    const edge=part.root.children[face].geometry.attributes;
    const attr=lifted.geometry.attributes,rest=attr.cakeRest||attr.position;
    // The two lining meshes have different loose crumbs. Only the
    // original seam has identical material coordinates on both faces.
    if(filling&&!shared.size)for(let i=0;i<rest.count;i++)shared.set(keyAt(rest,i),i);
    let best=Infinity,anchor=-1,index=-1;
    for(let j=0;j<edge.position.count;j++){
      p.fromBufferAttribute(edge.position,j);
      const d=p.distanceToSquared(bit.tool.o);
      // Prefer a cream band near the core of this chocolate roll.
      const cost=filling?Math.hypot(edge.uv.getX(j),edge.uv.getY(j))+
        4*creamAt(edge,j,true)+d/(bit.tool.r*bit.tool.r):d;
      if(cost>=best)continue;
      if(filling){
        const hit=shared.get(keyAt(edge.position,j));
        if(hit===undefined)continue;
        index=hit;
      }
      best=cost;anchor=j;
    }
    if(anchor<0)continue;
    if(!filling){
      p.fromBufferAttribute(edge.position,anchor);
      best=(radius*.75)**2;
      for(let j=0;j<rest.count;j++){
        const d=q.fromBufferAttribute(rest,j).distanceToSquared(p);
        if(d<best){best=d;index=j;if(!d)break}
      }
    }
    if(index>=0)return {mesh:part.skin.children[face],anchor,attr:attr.position,index};
  }
}

// One glossy thread per surviving cut face. No additional physics
// bodies or changes to the saved sweep, even when a pole is falling.
export function wireIcing(bite,creamAt){
  const {wireEnds,bit,body,seed}=bite;
  const radius=bit.tag.cord.radius,random=rng(seed^43971);
  const pulls=[],shared=new Map();
  for(const part of wireEnds){
    const end=contact(bit,part,radius,creamAt,shared);
    if(!end)continue;
    const length=Math.min(.09*body,25*radius)*random.range(.93,1.07);
    const width=Math.min(.0029*body,.53*radius)*random.range(.88,1.04);
    const previous=V().fromBufferAttribute(end.mesh.geometry.attributes.position,end.anchor);
    pulls.push({...end,length,width,previous,distance:0});
    if(pulls.length===2)break;
  }
  if(!pulls.length)return;
  const a=V(),b=V(),up=V(),neck=V(),velocity=V(),side=V();
  return (dt,age,camera,threads,drops,color)=>{
    bit.root.updateWorldMatrix(true,false);
    for(const [i,end] of pulls.entries()){
      const {mesh,anchor,attr,index,length,width}=end;
      if(end.done||!mesh.parent?.parent)continue;
      a.fromBufferAttribute(mesh.geometry.attributes.position,anchor);
      b.fromBufferAttribute(attr,index).applyMatrix4(bit.root.matrixWorld)
        .multiplyScalar(body).applyMatrix4(camera.matrixWorld);
      const d=a.distanceTo(b);
      if(!end.snap){
        // A fast turn must never draw a thread across the whole view.
        if(d>Math.max(2*length,.19*body)){end.done=true;continue}
        const strain=Math.max(d/length,fade(.167,.231,age));
        const sag=Math.min(.087*d,radius*.92);
        outward(a,up);
        neck.lerpVectors(a,b,4.5/11).addScaledVector(up,-.96*sag);
        if(strain<1){
          end.previous.copy(neck);end.distance=d;
          if(d>width*.85)threads[i].draw(a,b,width,sag,color,strain,0,end);
          continue;
        }
        if(d<width){end.done=true;continue}
        end.snap=b.clone().sub(a).clampLength(0,length);
        end.time=age;end.sag=sag;
        // Release two beads from the thinning neck. Their momentum is
        // measured before the spring recoils, independent of later turns.
        velocity.subVectors(neck,end.previous).multiplyScalar(.68/Math.max(.006,dt)).clampLength(0,.49*body);
        // A slow frame can pass the breaking length. Place the drops
        // at that crossing instead of wherever the hand ended up.
        if(d>length)neck.lerp(end.previous,(d-length)/(d-end.distance));
        side.crossVectors(end.snap,up);
        if(side.lengthSq()<1e-10)side.set(1,0,0);
        side.normalize();
        for(const sign of [-1,1]){
          const v=velocity.clone().addScaledVector(side,sign*body*random.range(.064,.131))
            .addScaledVector(up,body*random.range(-.039,.085));
          drops.add(neck.clone(),v,width*(sign<0?.87:.54),color,.72,0,1);
        }
      }
      const t=(age-end.time)/.068;
      if(t>=1){end.done=true;continue}
      // Each end retracts along its own last line of tension. The gap
      // can grow as the wrist turns away and the cut cable drops.
      const recoil=1-.91*(1-t)**2;
      threads[i].draw(a,b,width*(1-t*t),end.sag,color,1,recoil,end);
    }
  };
}
