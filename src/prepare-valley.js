import * as T from 'three/webgpu';
import {mesh,tex} from './lib.js';
import {bounded,unpack} from './transfer.js';
import {fieldArt,fieldPlan,fieldStencil} from './meadow.js';
import {plantFarms,surroundings} from './basin.js';
import {bendGeometry} from './valley-curve.js';
import {riverMaterial} from './current.js';
import {geography} from './earth-space.js';
import {elevations,packedElevations} from './elevations.js';
import {valleyRelief} from './valley-relief.js';

async function runWorker(send,share){
  const url=URL.createObjectURL(new Blob([__VALLEY_WORKER__],{type:'application/javascript'}));
  let worker,timer;
  try{
    worker=new Worker(url);
    const done=new Promise((resolve,reject)=>{
      worker.onerror=e=>{e.preventDefault();reject(new Error(e.message))};
      worker.onmessageerror=()=>reject(new Error('Unreadable valley data'));
      worker.onmessage=({data})=>{
        if(data.edge)share?.(data.edge);
        else if(data.error)reject(new Error(data.error));
        else resolve(data);
      };
      timer=setTimeout(()=>reject(new Error('Valley preparation timed out')),30000);
    });
    const input=send((message,transfer)=>worker?.postMessage(message,transfer));
    return (await Promise.all([done,input]))[0];
  }finally{
    clearTimeout(timer);worker?.terminate();worker=null;URL.revokeObjectURL(url);
  }
}
export async function preparePaint(){
  const {paintedMaps}=await runWorker(post=>post({paintedMaps:true}));
  return paintedMaps;
}
// Start independently of renderer setup. Handle worker failures here,
// even if the renderer fails before the result can be consumed.
export function startTerrain({background,lite,limited=false}){
  const basis=valleyRelief(typeof __VALLEY_RELIEF__==='undefined'?null:__VALLEY_RELIEF__);
  if(!background||typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap!=='function')return {basis};
  let share;
  const cores=globalThis.navigator?.hardwareConcurrency||2;
  const separate=cores>=4;
  const edge=separate&&!basis?new Promise(resolve=>{share=resolve}):null;
  // On a larger CPU, keep the farm and its atlas on the same worker.
  // The forest and the globe take only the occupied footprint, letting
  // the full-resolution painting finish alongside the denser geometry.
  const link=cores>=8&&!lite&&basis&&typeof MessageChannel!=='undefined'?new MessageChannel():null;
  const forest=link?new MessageChannel():null;
  const field=runWorker(async post=>{
    const grid=link?{h:basis.h,cross:basis.cross}:basis;
    post({begin:true,share:!!share,deferRim:separate,grid,lite,limited,port:link?.port1,forest:forest?.port1},
      link?[link.port1,forest.port1]:[]);
    const atlas=await fieldArt(true);
    try{post({atlas,lite,limited},[atlas])}finally{atlas.close()}
  },share).catch(e=>{
    console.info('Preparing terrain locally',e.message);
    return null;
  }).finally(()=>share?.(null));
  const farms=link?field:null;
  const terrain=forest?runWorker(async post=>{
    post({slopes:{h:basis.h,cross:basis.cross},lite,port:forest.port2},[forest.port2]);
    if(!(await field))throw new Error('Missing valley footprint');
  }).then(async data=>({...data,field:(await field).field})).catch(()=>null):field;
  // Start the entire survey before the foreground builds the street.
  // Transfer the one compressed data block and let the worker inflate
  // it. The two terrain jobs exchange the footprint without going back
  // through the event loop of the busy foreground thread.
  const survey=separate&&basis?runWorker(async post=>{
    const packed=packedElevations(),port=link?.port2;
    post({...basis,packed,lite,limited,port},port?[packed.buffer,port]:[packed.buffer]);
    if(link&&!(await field))throw new Error('Missing valley footprint');
  }).catch(async e=>{
    console.info('Preparing continents locally',e.message);
    return {heights:await elevations()};
  }):edge?prepareContinents(edge,lite,limited):null;
  survey?.catch(()=>{}); // Rendering can fail before buildValley awaits it.
  return {terrain,survey,basis,farms};
}

export async function prepareContinents(edge,lite=false,limited=false){
  if(!edge)return {heights:await elevations()};
  const inputs=Promise.all([elevations(),edge]);
  try{
    // Both elevation views share a single buffer. Loan it to the worker
    // and receive it back with the patches for walking and eating.
    return await runWorker(async post=>{
      post({details:true,lite});
      const [heights,basis]=await inputs;
      if(!basis)throw new Error('Missing valley grid');
      const transfer=[basis.h.buffer,basis.cross.buffer,heights.levels.buffer];
      if(basis.ring)transfer.push(basis.ring.buffer);
      post({...basis,heights,limited},transfer);
    });
  }catch(e){
    console.info('Preparing continents locally',e.message);
    const [heights]=await inputs;
    return {heights:heights.levels.byteLength?heights:await elevations()};
  }
}
function paint(bitmap,repeat,native){
  // WebGPU applies flipY to either source. Keep the transferred bitmap
  // alive for rendering and context recovery without a second 4K copy.
  // WebGL ignores unpack flipY for ImageBitmap, so it still needs canvas.
  if(native){
    const map=new T.Texture(bitmap);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping;
    map.needsUpdate=true;
    return map;
  }
  const result=tex(bitmap.width,bitmap.height,g=>g.drawImage(bitmap,0,0),repeat);
  bitmap.close();
  return result;
}
export async function prepareValley(scene,options,progress,data,maps,extra,farms){
  function insert(packageData){
    for(const m of packageData.pieces)m.paint+=data.paints.length;
    data.paints.push(...packageData.paints);
    data.pieces.splice(data.farmSlot,0,...packageData.pieces);
  }
  if(extra?.ring){
    data.ring=extra.ring;data.detail=extra.detail;
    insert(extra);
  }
  // Both packages begin at the same slot. Insert the farms last to
  // preserve the original order of all subsequent cuttable surfaces.
  if(farms)insert(farms);
  const geo=geography(data);
  const river=await riverMaterial(paint(data.field,false,options.bitmap),options.still,options.lite,options.streetPaint,maps,data.detail);
  await progress('Lighting the river');
  const paints=[];
  function material(id){
    if(paints[id])return paints[id];
    const {tile,river:flow,...params}=data.paints[id];
    if(flow)return river.material;
    if(tile)params.map=paint(tile,true,options.bitmap);
    return paints[id]=new T.MeshStandardMaterial(params);
  }
  // Commit only after all buffers have arrived. Preserve index ranges
  // exactly so both construction paths produce identical cut records.
  const meshes=data.pieces.map(({geometry,regions,treeRows,paint,name,cast,receive,walkEnd})=>{
    const m=mesh(null,bounded(unpack(geometry),geometry.bounds),material(paint),0,0,0,cast,receive);
    m.name=name;
    if(treeRows)m.treeRows=treeRows;
    if(walkEnd!=null)m.walkEnd=walkEnd;
    if(regions)m.regions=regions.map(({metadata,frame,slot,start,end})=>{
      const tag={...metadata,frame:new T.Matrix4().fromArray(frame)};
      const region={mesh:m,tag,slot,start,end};
      tag.regions=[region];
      return region;
    });
    return m;
  });
  if(data.split&&!data.ring){
    const tail=new T.Group();
    surroundings(tail,geo.land,fieldStencil(geo.land,options.lite,null,options.limited));
    for(const m of tail.children)bendGeometry(m.geometry);
    meshes.push(...tail.children);
  }
  const missingFarms=data.split?!farms:!data.ring;
  if(missingFarms){
    // Only regenerate the missing farm strip if a worker failed.
    const strip=new T.Group();
    plantFarms(strip,geo.land,{...fieldPlan(geo.land),compact:options.limited});
    for(const m of strip.children)bendGeometry(m.geometry);
    meshes.splice(data.farmSlot,0,...strip.children);
  }
  scene.add(...meshes);
  return {geo,weather:river.weather,material:river.material};
}
