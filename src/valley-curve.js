import * as T from 'three/webgpu';
import {B,fieldUnit,onEarth,outward} from './earth-space.js';
import {V} from './lib.js';

// Bake the curve into the vertices the fork will actually cut. The worker
// does this before transferring the arrays. Local terrain uses the same
// arithmetic on the same Float32 positions, exactly once in either case.
export function bendGeometry(g){
  const pos=g.attributes.position.array,n=g.attributes.normal.array,p=V();
  for(let i=0;i<pos.length;i+=3){
    onEarth(pos[i],pos[i+1],pos[i+2],p);
    pos[i]=p.x;pos[i+1]=p.y;pos[i+2]=p.z;
    // All valley meshes use packed XYZ and lie on the upper hemisphere.
    // The quaternion from +Y to the radial normal has zero Y component.
    // Retain double precision until writing the rotated normal.
    const x=p.x,y=p.y+B,z=p.z,s=1/Math.sqrt(x*x+y*y+z*z);
    const a=z*s,b=-x*s,c=y*s+1,k=1/Math.sqrt(a*a+b*b+c*c);
    const qx=a*k,qz=b*k,qw=c*k;
    const u=n[i],v=n[i+1],w=n[i+2];
    const tx=-2*qz*v,ty=2*(qz*u-qx*w),tz=2*qx*v;
    n[i]=u+qw*tx-qz*ty;
    n[i+1]=v+qw*ty+qz*tx-qx*tz;
    n[i+2]=w+qw*tz+qx*ty;
  }
  g.boundingSphere=g.boundingBox=null;
}

// Keep object references, layers and landmark frames on the main thread.
export function placeLandscape(landscape,material){
  const p=V(),up=V(),Y=V(0,1,0);
  const rotation=new T.Quaternion();
  for(const mesh of landscape.children){
    mesh.earthLayer=mesh.material===material?'terrain':'detail';
    mesh.layers.enable(1);
    if(!mesh.regions)continue;
    mesh.landmarks=mesh.regions;
    for(const {tag} of mesh.landmarks){
      const frame=tag.frame;
      p.setFromMatrixPosition(frame);
      onEarth(p.x,p.y,p.z,p);
      rotation.setFromUnitVectors(Y,outward(p,up));
      frame.premultiply(new T.Matrix4().makeRotationFromQuaternion(rotation).scale(V(fieldUnit,fieldUnit,fieldUnit)));
      frame.setPosition(p);
    }
    delete mesh.regions;
  }
}
