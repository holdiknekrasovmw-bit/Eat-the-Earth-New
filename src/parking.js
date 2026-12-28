import * as T from 'three/webgpu';
import {half, PI, group} from './lib.js';
import {G} from './plan.js';
import {food, batch, propPaint} from './static.js';
import {buildCar} from './cars.js';
import {shadowPaint} from './cars-form.js';
import {makeTread, raisedLettering} from './cars-wheels.js';
import {platePaint} from './cars-lamps.js';
import {bounded, unpack} from './transfer.js';

// Material data is tiny compared to the merged panel buffers. Resolve
// the seven maps in the page so local text rasterization, mipmaps and
// canvas orientation match the normal scene builder on both backends.
function carMaterial(json){
  const textures={};
  if(json.map){
    const key=json.textures.find(t=>t.uuid===json.map).name;
    if(key==='tread')textures[json.map]=makeTread().map;
    else if(key==='tires')textures[json.map]=raisedLettering().map;
    else if(key==='shadow')textures[json.map]=shadowPaint().map;
    else if(key.startsWith('plate:'))textures[json.map]=platePaint(key.slice(6));
    else throw new Error('Unexpected car finish');
  }
  const paint=new T.MaterialLoader().setTextures(textures).parse(json);
  // Three's serialized reflectivity clamps at one. Keep the original
  // index of refraction for high-index windshields.
  if(json.ior!==undefined)paint.ior=json.ior;
  return propPaint(paint);
}

export function unpackParking({materials,cars}){
  const paints=materials.map(carMaterial);
  return cars.map(car=>car.map(({name,shape,bounds,material,receiveShadow,castShadow,renderOrder,regions})=>{
    const mesh=new T.Mesh(bounded(unpack(shape),bounds),paints[material]);
    Object.assign(mesh,{name:name||mesh.material.name,receiveShadow,castShadow,renderOrder,regions});
    return mesh;
  }));
}

export function park(parent,map,ready=null,record=null){
  const vehicles=group(parent,0,0,0,0,'Parked cars');
  const wagons={};
  function vehicle(x,y,z,yaw,type,color,plate){
    const meshes=ready?.[vehicles.children.length];
    const p=group(vehicles,x,y,z,yaw,type);
    const item=food(p,'car',{type,color,plate});
    if(meshes){
      p.updateWorldMatrix(true,false);
      item.name=p.name;item.frame=p.matrixWorld.clone();
      for(const mesh of meshes){
        p.add(mesh);
        for(const r of mesh.regions){
          r.tag=item;r.mesh=mesh;item.regions.push(r);
        }
      }
    }else{
      buildCar(p,{type,color,plate},type==='wagon'?wagons:null);
      batch(p,record);
    }
    const l=type==='pickup'?2.75:type==='wagon'?2.36:1.915,w=type==='pickup'?1.05:.965;
    const block=map.rect(p,-w,-l,w,l);
    block.corner=.416;item.blocks.push(block);
  }
  vehicle(2.94,0,10,0,'hatch',0xe71e21,'EJX 624');
  vehicle(-2.95,0,-17,PI,'wagon',0x15516c,'BAY 719');
  vehicle(-11.9,G+.007,24.4,half,'pickup',0xcde5de,'HPS 301');
  vehicle(11.75,G+.007,-24.4,-half,'wagon',0xf3eadc,'MLY 040');
  return vehicles;
}
