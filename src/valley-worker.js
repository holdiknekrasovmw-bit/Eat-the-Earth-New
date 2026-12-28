// Construct the watershed while the main thread builds the street.
import * as T from 'three/webgpu';
import {landform,outerRim} from './watershed.js';
import {fieldStencil,fieldColor,fieldPlan,roadPixels} from './meadow.js';
import {grainPixels} from './field-grain.js';
import {populate,plantFarms,surroundings} from './basin.js';
import {maskLookup} from './lanes.js';
import {pack,extents} from './transfer.js';
import {setBounds} from './static.js';
import {bendGeometry} from './valley-curve.js';
import {geography} from './earth-space.js';
import {continents} from './continents.js';
import {unpackElevations} from './shore-grid.js';
import {paintedMaps} from './palette.js';

function packed(mesh,transfers){
  const geometry=pack(mesh.geometry);
  for(const array of Object.values(geometry))transfers.add(array.buffer);
  setBounds(mesh.geometry);
  geometry.bounds=extents(mesh.geometry);
  return geometry;
}

function groundDetail(lite){
  return {road:roadPixels(lite),grain:grainPixels()};
}

async function readFootprint(port){
  try{
    const footprint=await new Promise((resolve,reject)=>{
      port.onmessage=e=>resolve(e.data);
      port.onmessageerror=()=>reject(new Error('Unreadable planting mask'));
    });
    return maskLookup(footprint);
  }finally{port.close()}
}

function packLandscape(scene,transfers,river){
  const paints=[],seen=new Map();
  function paint(mat){
    if(seen.has(mat))return seen.get(mat);
    const {name,side,flatShading,roughness,vertexColors}=mat;
    const item={name,side,flatShading,roughness,vertexColors};
    if(mat===river)item.river=true;
    if(mat.map){
      item.tile=mat.map.image.transferToImageBitmap();
      transfers.add(item.tile);
    }
    const slot=paints.push(item)-1;
    seen.set(mat,slot);
    return slot;
  }
  const pieces=[];
  for(const m of scene.children){
    bendGeometry(m.geometry);
    const geometry=packed(m,transfers);
    const regions=m.regions?.map(({tag,slot,start,end})=>{
      const {frame,regions,...metadata}=tag;
      return {slot,start,end,metadata,frame:frame.toArray()};
    });
    if(m.treeRows)transfers.add(m.treeRows.buffer);
    pieces.push({geometry,regions,treeRows:m.treeRows,paint:paint(m.material),name:m.name,cast:m.castShadow,receive:m.receiveShadow,walkEnd:m.walkEnd});
  }
  return {pieces,paints};
}

// All jobs use this one bundled script. Only the terrain instance needs
// the valley atlas. Farms and continents use the same heights as the valley.
let land,ring,detail,art,landscape;
function plant(lite,split){
  const scene=new T.Scene();
  const river=new T.MeshStandardMaterial({vertexColors:true});
  const farmSlot=populate(scene,land,art,river,!!ring,!split);
  const {h,cross}=land;
  const transfers=new Set([h.buffer,cross.buffer]);
  if(ring){
    transfers.add(ring.buffer);
    detail=groundDetail(lite);
    transfers.add(detail.road.buffer);transfers.add(detail.grain.buffer);
  }
  const payload=packLandscape(scene,transfers,river);
  return {transfers,reply:{...payload,h,cross,ring,detail,farmSlot,split}};
}
self.onmessage=async({data})=>{
  try{
    if(data.paintedMaps){
      const maps=paintedMaps();
      for(const name in maps)maps[name]=maps[name].image.transferToImageBitmap();
      self.postMessage({paintedMaps:maps},Object.values(maps));
      return;
    }
    if(data.slopes){
      land=landform(.5,data.slopes);
      art={feature:await readFootprint(data.port)};
      const {reply,transfers}=plant(data.lite,true);
      self.postMessage(reply,[...transfers]);
      return;
    }
    if(data.details){
      // The second worker can paint these without waiting on elevations.
      detail=groundDetail(data.lite);
      return;
    }
    if(data.packed){
      const reading=unpackElevations(data.packed);
      detail=groundDetail(data.lite);
      data.heights=await reading;
    }
    if(data.heights){
      const scene=new T.Group(),{heights}=data,geo=geography(data);
      continents(scene,geo,new T.MeshBasicMaterial());
      const {ring}=geo.rim;
      const transfers=new Set([heights.levels.buffer,ring.buffer]);
      const patches=scene.children.map(mesh=>packed(mesh,transfers));
      const extras=new T.Group();
      if(detail){
        transfers.add(detail.road.buffer);transfers.add(detail.grain.buffer);
        const plan=fieldPlan(geo.land);
        if(data.port){
          surroundings(extras,geo.land,{...plan,feature:await readFootprint(data.port)});
        }else plantFarms(extras,geo.land,{...plan,compact:data.limited});
      }
      const payload=packLandscape(extras,transfers);
      self.postMessage({patches,heights,ring,detail,...payload},[...transfers]);
      return;
    }
    if(data.begin){
      // Work while the browser decodes the atlas and initializes the GPU.
      land=landform(.5,data.grid);
      // Only the continents need the outer elevations during construction.
      // A second worker returns that ring, unless we must supply our own.
      art=landscape=detail=undefined;
      ring=data.deferRim?undefined:data.grid?.ring||outerRim(land).ring;
      if(data.port){
        const footprint={};
        art=fieldStencil(land,data.lite,footprint);
        data.port.postMessage(footprint);
        data.port.close();
        if(data.forest){
          // The farm fields use the paths in art, never the pixel mask.
          // Transfer the remaining copy to the forest before planting.
          data.forest.postMessage(footprint,[footprint.pixels.buffer]);
          data.forest.close();
          const farms=new T.Group(),transfers=new Set();
          plantFarms(farms,land,art);
          landscape={transfers,reply:packLandscape(farms,transfers)};
          return;
        }
      }
      if(data.share)self.postMessage({edge:{h:land.h,cross:land.cross,ring}});
      if(data.lite!==undefined){
        art??=fieldStencil(land,data.lite,null,data.limited);
        landscape=plant(data.lite,!!data.port);
      }
      return;
    }
    const {lite,atlas}=data;
    art??=fieldStencil(land,lite,null,data.limited);
    const field=fieldColor(art.mask,atlas).image.transferToImageBitmap();
    atlas.close();
    const {transfers,reply}=landscape||plant(lite,false);
    transfers.add(field);
    self.postMessage({...reply,field},[...transfers]);
  }catch(error){self.postMessage({error:String(error.stack||error)})}
};
