import {Frustum,Matrix4,Mesh,StaticDrawUsage} from 'three/webgpu';
import {preparedSections} from './ray-sections.js';

// A batch can span a whole garden or both sides of the road. The
// original sphere then extends far above and below the actual surface.
// Retain that test, and reject only if the complete geometry also lies
// beyond one of the side planes. Leave near and far to Three and the GPU.
function outside(planes,box){
  const {min,max}=box;
  for(let i=0;i<4;i++){
    const {normal:{x,y,z},constant}=planes[i];
    const d=constant+x*(x<0?min.x:max.x)+y*(y<0?min.y:max.y)+z*(z<0?min.z:max.z);
    if(d<-.125)return true;
  }
  return false;
}

// Share the contact hierarchy, when present, rather than scanning any
// vertices while loading. The bounds include all original triangles, so
// hiding or restoring a region, including during Undo, can only fit inside.
function islands(nodes,matrix,pad){
  const parts=[];
  for(const {leaf,start,end,box} of nodes)if(leaf){
    parts.push({start,end,box:box.clone().applyMatrix4(matrix).expandByScalar(pad)});
  }
  return parts;
}

// Clipping a lot to a single contiguous index range avoids submitting
// several whole trees when only its last few branches are in view. The
// same checks run independently for the eye and each shadow camera.
const batches=new WeakMap(),minimum=3*4096;
export function streetRanges(){
  const frustum=new Frustum(),projection=new Matrix4(),view=new Matrix4(),matrix=new Matrix4();
  let last;
  return (object,camera,g,material)=>{
    const data=batches.get(object);
    if(!data||!object.frustumCulled||camera.isArrayCamera||material.transparent||
       g!==data.g||material!==object.material||g.drawRange.start||!g.index||g.drawRange.count<g.index.count||
       !data.valid(material))return null;
    const parts=data.parts();
    if(!parts)return null;
    if(camera!==last||!projection.equals(camera.projectionMatrix)||!view.equals(camera.matrixWorldInverse)){
      last=camera;projection.copy(camera.projectionMatrix);view.copy(camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(projection,view),camera.coordinateSystem,camera.reversedDepth);
    }
    const planes=frustum.planes;
    if(Math.abs(planes[5].constant)>4096)return null;
    let l=0,r=parts.length-1;
    while(l<r&&outside(planes,parts[l].box))l++;
    while(r>l&&outside(planes,parts[r].box))r--;
    if(!l&&r===parts.length-1)return null;
    const start=parts[l].start;
    return {start,count:parts[r].end-start};
  };
}

function checks(mesh){
  const g=mesh.geometry,position=g.attributes.position,version=position.version;
  const index=g.index;
  const sphere=g.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
  const box=g.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
  // The tree wind shader displaces at most .11 m, including the
  // rustle at the leaf tips. Never assume bounds for arbitrary shaders.
  const sway=mesh.userData.sway?mesh.material.positionNode:null,pad=sway?.28:0;
  box.expandByScalar(pad);
  const valid=m=>g.attributes.position===position&&position.version===version&&
    (!m.positionNode||m.positionNode===sway)&&!m.vertexNode&&!m.displacementMap&&!Array.isArray(m);
  let parts;
  function sections(){
    if(!index||g.index!==index||index.count<minimum)return;
    if(parts)return parts;
    // A hierarchy first prepared during a mask may exclude hidden
    // faces. Only cache parts while the original index is pristine.
    if(index.version!==0)return;
    const nodes=preparedSections(g);
    if(nodes)parts=islands(nodes,mesh.matrixWorld,pad);
    return parts;
  }
  if(index?.count>=minimum)batches.set(mesh,{g,valid,parts:sections});
  return function intersectsFrustum(frustum){
    if(!frustum.planes||this.geometry!==g||!valid(this.material))return frustum.intersectsObject(this);
    if(!frustum.intersectsSphere(sphere))return false;
    // At continental scale the eye can be millions of metres away.
    // Fall back to the ordinary sphere rather than resolve sub-metre gaps.
    const planes=frustum.planes;
    if(Math.abs(planes[5].constant)>4096)return true;
    if(outside(planes,box))return false;
    if(sections()){
      for(const piece of parts)if(!outside(planes,piece.box))return true;
      return false;
    }
    return true;
  };
}

// Called after the last utility poles have been fitted to the terrain.
// The authored street stays fixed at the world origin. The cutter masks
// indices in place and creates separate, movable pieces. Keep ordinary
// child traversal so temporary pressure patches still follow their parent.
export function fixStreetTransforms(street){
  street.updateMatrixWorld(true);
  function visit(o){
    if(o.userData.live||o.foodTag?.live||o.isSkinnedMesh)return;
    if(o.isMesh&&!o.isInstancedMesh&&!o.morphTargetInfluences){
      const g=o.geometry;
      if(o.regions?.some(r=>r.tag?.live)||g.attributes.position?.usage!==StaticDrawUsage)return;
      o.matrixAutoUpdate=o.matrixWorldAutoUpdate=false;
      if(o.intersectsFrustum===Mesh.prototype.intersectsFrustum&&g.boundingSphere&&g.boundingBox&&
         (!o.material.positionNode||o.userData.sway)&&!o.material.displacementMap){
        o.intersectsFrustum=checks(o);
      }
    }
    for(const c of o.children)visit(c);
  }
  visit(street);
}
