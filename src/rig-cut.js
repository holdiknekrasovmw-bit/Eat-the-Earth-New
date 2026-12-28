import {Box3,Matrix4} from 'three/webgpu';
import {worldGeometry} from './crust.js';
import {split} from './scoop.js';
import {clearOf} from './tear.js';
import {indexRevision} from './serving.js';
import {bounded,extents,pack,unpack} from './transfer.js';

// At street scale a single stroke can span both a prop and the ground.
// An earlier cut has already replaced the prop's original draw with one
// or more bodies. Use the same broad phase at prediction and contact.
export function* crossingRigs(rigs,tool,rigBounds){
  if(!rigs||tool.r<=.94)return;
  for(const rig of [...rigs]){
    let bounds=rigBounds?.get(rig);
    if(!bounds){
      const visible=rig.skin||rig.root;
      visible.updateWorldMatrix(true,true);
      bounds=new Box3().setFromObject(visible);
      // Only the static phase of restoring a save supplies this map.
      // A deforming cable can move even before the first physics step.
      if(!rig.skin&&!rig.tag?.live)rigBounds?.set(rig,bounds);
    }
    if(!bounds.intersectsBox(tool.box)||clearOf(tool,bounds))continue;
    const side=tool.closed&&tool.boxSide?.(bounds,tool.seam);
    if(side>0)continue;
    yield {rig,whole:side<0};
  }
}

// A car with many small cuts can have hundreds of thousands of faces.
// Send local buffers alongside the terrain job. Keep the originals live
// for collisions and Undo. Wires have deforming skins, so stay local.
export function requestRigs(plan,encode=pack){
  const {rigs,tool}=plan;
  if(!rigs?.size)return;
  const meshes=[],snapshots=plan.snapshots=[];
  for(const {rig,whole} of crossingRigs(rigs,{...tool,closed:true,seam:.017*tool.r})){
    if(whole||rig.skin||rig.tag?.live||rig.fixed&&plan.trees?.has(rig.tag.treeId))continue;
    for(const p of rig.group)for(const mesh of p.root.children){
      const g=mesh.geometry,a=g.attributes;
      if(!g.index||!a.normal||!a.uv||!a.color)continue;
      const pose=mesh.matrixWorld.clone();
      snapshots.push({mesh,g,pose,index:g.index,version:indexRevision(g.index),
        attrs:Object.entries(a).map(([name,attr])=>[name,attr,attr.version])});
      if(g.boundingBox&&tool.coversBox){
        const b=g.boundingBox.clone().applyMatrix4(pose);
        // worldGeometry writes Float32 positions after transformation.
        b.expandByScalar(2e-7*Math.max(1,b.min.length(),b.max.length()));
        if(tool.coversBox(b,.017*tool.r)){meshes.push({});continue}
      }
      meshes.push({matrix:pose.elements,geometry:encode(g)});
    }
  }
  return meshes;
}

// The closed piece on the tool already includes the entire interior.
// Only retain the world-space faces still on the street. Compute bounds
// here too, so mounting a pre-cut body needn't rescan every vertex.
export function trimRigs(meshes,inset){
  if(!meshes?.length)return;
  const brush={...inset,restOnly:true};
  return meshes.map(({geometry,matrix})=>{
    if(!geometry)return {removed:true};
    const g=worldGeometry({geometry:unpack(geometry),matrixWorld:new Matrix4().fromArray(matrix)});
    const {rest,removed}=split(g,brush);
    if(!rest)return {removed};
    if(!rest.boundingBox)rest.computeBoundingBox();
    if(!rest.boundingSphere)rest.computeBoundingSphere();
    return {removed,bounds:extents(rest),data:pack(rest)};
  });
}

export function finishRigs(plan,output){
  if(!output)return;
  const cuts=new Map();
  for(const [i,{data,removed,bounds}] of output.entries()){
    const snapshot=plan.snapshots[i];
    cuts.set(snapshot.mesh,{...snapshot,rest:data?bounded(unpack(data),bounds):null,removed});
  }
  return cuts;
}

// Physics can still move a body during the reach. Reject only the
// affected meshes and cut them against their actual pose on contact.
export function currentRigCut(mesh,tool){
  const row=tool.rigCuts?.get(mesh);
  if(row&&row.g===mesh.geometry&&row.index===row.g.index&&row.version===indexRevision(row.index)&&
     row.pose.equals(mesh.matrixWorld)&&row.attrs.every(([name,a,v])=>row.g.attributes[name]===a&&a.version===v))return row;
  return split(worldGeometry(mesh),tool);
}
