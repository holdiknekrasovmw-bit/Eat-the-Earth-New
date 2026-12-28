import {Group} from 'three/webgpu';
import {park} from './parking.js';
import {Streetscape} from './plan.js';
import {pack,extents} from './transfer.js';

// Layout, wheel slots and batching use the real car builder. Transfer
// only the final attribute buffers, never a clone of the scene graph.
const drafts=new WeakMap();
const garage=park(new Group(),new Streetscape(),null,(mesh,material,name)=>drafts.set(mesh,{material,name}));
const ids=new Map(),materials=[],buffers=[];
const cars=garage.children.map(car=>car.children.map(mesh=>{
  const {geometry,castShadow,receiveShadow,renderOrder}=mesh;
  const {name,material}=drafts.get(mesh);
  if(!ids.has(material)){
    ids.set(material,materials.length);
    materials.push({...material.toJSON(),ior:material.ior});
  }
  const shape=pack(geometry);
  for(const a of Object.values(shape))buffers.push(a.buffer);
  const regions=mesh.regions.map(({slot,start,end})=>({slot,start,end}));
  return {name,shape,bounds:extents(geometry),material:ids.get(material),castShadow,receiveShadow,renderOrder,regions};
}));
self.postMessage({cars,materials},buffers);
