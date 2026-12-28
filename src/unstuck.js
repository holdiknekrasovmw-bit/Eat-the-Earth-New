import {Quaternion} from 'three/webgpu';
import {V,clamp,TAU} from './lib.js';
import {walkUnit} from './dimensions.js';
import {B,R} from './earth-space.js';

// Probe without moving the player. A ray alone can miss a thin wall or
// start inside a solid, so also keep clear of active prop footprints.
function clearStreet(map,x,z,y,pad,head){
  if((map.drop?.(x,z)||0)>.12)return false;
  for(const b of map.blocks){
    if(b.off)continue;
    const round=b.length===3;
    const dx=x-(round?b[0]:clamp(x,b[0],b[2]));
    const dz=z-(round?b[1]:clamp(z,b[1],b[3]));
    if(dx*dx+dz*dz<=(pad+(round?b[2]:0))**2)return false;
  }
  return map.obstacles?.rayHeight?.(x,z,y+.06,y+head)==null;
}

export function relocate({orbit,map,camera,ratio,kneeling=false}){
  const s=camera.bodySize;
  if(ratio>=1||!camera.footing||!(s>0))return false;
  const {up,back,right,frame}=camera.footing;
  const unit=walkUnit(s),step=clamp(1.15*unit,1,R*.11);
  const pad=.32*Math.min(s,2.35),head=orbit.eye(s)*1.1;
  const normal=V(),n=V(),p=V();
  function support(dir,margin){
    const r=orbit.groundAt(dir,normal);
    if(!(r>0)||normal.dot(dir)<.58)return 0;
    if(s<320&&dir.y>0){
      const x=B*dir.x/dir.y,z=B*dir.z/dir.y;
      if(Math.abs(x)<map.halfX&&Math.abs(z)<map.halfZ){
        // A jump can be perched on a car. Test from the actual street
        // floor, since land() releases the perch.
        const y=map.floor(x,z);
        if(Math.abs(r*dir.y-B-y)>.12||!clearStreet(map,x,z,y,margin,head))return 0;
      }else if(map.obstacles?.inValley?.(x,z)){
        // A farm wall can surround the entire probe. Check for the roof
        // above the player's head as well before placing them on the soil.
        const y=r*dir.y-B;
        if(map.obstacles.rayHeight(x,z,y+.06,y+Math.max(head,64))!=null)return 0;
      }
    }
    return r;
  }
  // Try stepping backwards first, then expand around the local tangent
  // plane. Check room to take a step in every direction before landing.
  const width=clamp(.38*unit,.36,R*.04);
  const sides=[right,back];
  for(const ring of [1,1.8,3,5,9,16,30]){
    const offset=ring*step/Math.max(R*.4,orbit.ground);
    if(offset>1.5)break;
    for(let i=0;i<12;i++){
      const a=i*TAU/12;
      n.copy(up).addScaledVector(back,offset*Math.cos(a)).addScaledVector(right,offset*Math.sin(a)).normalize();
      const r=support(n,pad);
      if(!r)continue;
      const safe=sides.every(axis=>[-1,1].every(sign=>{
        p.copy(n).addScaledVector(axis,sign*width/r).normalize();
        const h=support(p,0);
        return h>0&&Math.abs(h-r)<.58*width;
      }));
      if(!safe)continue;
      const spin=new Quaternion().setFromUnitVectors(up,n);
      orbit.land(spin.clone().multiply(frame),orbit.pitch,kneeling,null,spin.multiply(orbit.sky));
      return true;
    }
  }
  // A nearly consumed planet may have only a distant sliver left.
  return s>=58&&!orbit.settling&&orbit.findEdge(true,ratio>.79);
}
