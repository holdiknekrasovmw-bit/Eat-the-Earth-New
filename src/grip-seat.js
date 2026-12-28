import {Box3,Matrix4,Quaternion} from 'three/webgpu';
import {V,fade,clamp,PI} from './lib.js';
import {gatheredRadius,gatherScale,sampleServing} from './cradle.js';
import {starCenter} from './star.js';

// Match the original stamp to the working end, including cuts made
// sideways or on scaled and mirrored objects. The rim lies in XY.
// Turn the long strip from the pizza wheel across its leading edge.
function alignment(tool,scale,wheel){
  const normal=tool.n.clone().divide(scale).normalize();
  const up=tool.h.clone().multiply(scale).projectOnPlane(normal).normalize();
  const right=V().crossVectors(up,normal);
  const q=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right,up,normal)).invert();
  if(wheel)q.premultiply(new Quaternion().setFromAxisAngle(V(1),PI/2));
  return q;
}

// Press the actual cut into soft folds. Work in the final wire frame
// so neighbouring faces keep their seams and their flavour coordinates.
// Bake the displaced rest points once, never on subsequent carry frames.
function mixSponge(root,m,pin,center,size){
  const inverse=m.clone().invert(),p=V();
  return root.children.map(({geometry:g})=>{
    const attr=g.attributes.cakeRest||g.attributes.position;
    const out=new Float32Array(3*attr.count);
    for(let i=0;i<attr.count;i++){
      p.fromBufferAttribute(attr,i).sub(pin).applyMatrix4(m).sub(center);
      const {x,y,z}=p,h=y/Math.max(.036,size.y);
      const fold=3.8*h+19*x-13*z;
      const c=Math.cos(fold),s=Math.sin(fold);
      const a=x*c+z*s,b=z*c-x*s;
      const pinch=.54+.16*Math.sin(293*a+62*y)+.12*Math.sin(238*b-93*y);
      const depth=.064/Math.max(.046,size.y);
      p.set(a*pinch+.009*Math.sin(5*h+.6),
        y*depth+.008*Math.sin(154*x+51*z)+.004*Math.sin(222*z),
        b*pinch+.009*Math.cos(6*h-.3));
      p.add(center).applyMatrix4(inverse).add(pin).toArray(out,3*i);
    }
    return out;
  });
}

// Measure the actual broken edges once, in the hand's coordinate frame.
// A partial serving can be far off-centre relative to the intact cutter.
export function gripSeat(fork,{tool,root},span,pin,rotation,scale,tracks){
  const {id}=fork.item;
  if(!['star','whisk','tongs','pizza'].includes(id)||!tool?.h||!tool.n||!tool.o||!(span>0))return null;
  const ratio=gatheredRadius(span,id)/span,begin=rotation.clone();
  const end=id==='star'||id==='pizza'?alignment(tool,scale,id==='pizza'):begin.clone();
  if(id==='whisk'){
    // Roll the torn side toward the player as the crust winds around
    // the axis. Either end of the piece can lead into the wire cage.
    const face=tool.n.clone().divide(scale).normalize().applyQuaternion(begin);
    const axis=V(0,face.y<0?-1:1,0);
    end.premultiply(new Quaternion().setFromUnitVectors(face,axis));
  }
  const m=new Matrix4().compose(V(),end,scale.clone().multiplyScalar(ratio));
  const bounds=new Box3(),v=V(),arrays=[];
  const wheel=id==='pizza',jaw=id==='tongs';
  for(const mesh of root.children){
    const attr=mesh.geometry.attributes.cakeRest||mesh.geometry.attributes.position;
    // Sample along Y for the wheel and X for the jaws, using the
    // same projected triangles that support a scoop over a bowl.
    const points=wheel||jaw?new Float32Array(3*attr.count):null;
    for(let i=0;i<attr.count;i++){
      bounds.expandByPoint(v.fromBufferAttribute(attr,i).sub(pin).applyMatrix4(m));
      if(points){
        points[i*3]=wheel?v.x:v.y;
        points[i*3+1]=v.z;
        points[i*3+2]=wheel?v.y:v.x;
      }
    }
    if(points)arrays.push({points,index:mesh.geometry.index.array});
  }
  if(bounds.isEmpty())return null;
  const center=bounds.getCenter(V()),size=bounds.getSize(V());
  const target=fork.position.clone();
  target.y+=fork.extension;
  let spread=0,axis=null,folds=null;
  if(id==='star'){
    // Keep the points registered even if an earlier cut removed a lobe.
    // Small fragments cling to the contact edge instead of floating in
    // the middle of an otherwise empty die.
    if(Math.max(size.x,size.y)<.069)return null;
    center.copy(tool.o).sub(pin).applyMatrix4(m);
    target.y-=starCenter;
    target.z+=center.z-bounds.max.z+.016;
  }else if(id==='pizza'){
    // The y=0 lip leads the 50 mm wheel. Sink it only a little way
    // into the glaze, with the long axis tangent to the exposed rim.
    const rim=[-.032,-.02,-.01,0,.01,.02,.032].map(z=>({
      x:center.x,y:center.z+z,lip:Math.sqrt(.05**2-z*z)-.05,lo:Infinity,hi:-Infinity
    }));
    sampleServing(arrays,rim);
    let support=-Infinity;
    for(const {lo,hi,lip} of rim)if(lo<hi){
      support=Math.max(support,lip-lo-Math.min(.013,.33*(hi-lo)));
    }
    if(!Number.isFinite(support))return null;
    center.y=-support;
    target.z+=.004;
    // Follow the final turn around the axle, keeping the same point
    // of contact. The strip rests slightly above the leading edge.
    const roll=new Quaternion().setFromAxisAngle(V(1),.48);
    const hub=target.clone();hub.y-=.05;
    target.sub(hub).applyQuaternion(roll).add(hub);
    end.premultiply(roll);center.applyQuaternion(roll);
  }else if(id==='whisk'){
    // Wind the cake into the widest section of the balloon. A small
    // serving nests near the closed crown where the wires meet.
    if(Math.max(size.x,size.z)<.037)return null;
    target.y-=clamp(.66*size.y+.013,.022,.045);
    if(Math.min(size.x,size.z)>.043&&size.y>.015)folds=mixSponge(root,m,pin,center,size);
    axis=target;
  }else{
    // Seat the piece between the two opposing pairs of scallops.
    // Let thick servings hold the spring slightly open until release.
    if(size.x<.022)return null;
    target.setScalar(0);
    for(const rail of tracks)target.addScaledVector(rail[7],1/tracks.length);
    target.y+=Math.min(.012,.16*size.y);
    const pads=[4,7,10].map(i=>{
      const p=tracks[0][i],q=tracks[1][i];
      return {x:center.y+p.y-target.y,y:center.z+(p.z+q.z)/2-target.z,
        width:Math.abs(p.x-tracks[3][i].x)*.5,lo:Infinity,hi:-Infinity};
    });
    sampleServing(arrays,pads);
    const pad=pads.reduce((a,b)=>b.hi-b.lo>a.hi-a.lo?b:a);
    if(pad.hi-pad.lo<.012)return null;
    center.x=(pad.hi+pad.lo)*.5;
    spread=clamp((.43*(pad.hi-pad.lo)-pad.width)/.0105,0,.85);
  }
  const offset=target.clone().sub(center);
  // Roll about the piece itself, not the tip of the handle. Let the
  // compression follow the same clock as the deforming sponge.
  const pivot=center.clone().divideScalar(ratio).applyQuaternion(end.clone().invert());
  const start=pivot.clone().applyQuaternion(begin),delta=V();
  return {id,end,offset,spread,axis,folds,seating:[],drape:[],apply(lift,t,chew){
    const seat=fade(.035,.272,t),shrink=gatherScale(ratio,t);
    lift.quaternion.slerpQuaternions(begin,end,seat);
    delta.copy(pivot).applyQuaternion(lift.quaternion);
    lift.position.copy(start).multiplyScalar(1-seat).sub(delta).multiplyScalar(shrink)
      .addScaledVector(target,seat);
    lift.position.y+=(id==='pizza'?.012:.032)*fade(.191,.422,chew);
  }};
}
