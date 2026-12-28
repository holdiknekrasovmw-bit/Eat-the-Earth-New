import {unpackParking} from './parking.js';

let pending;
async function build(){
  const url=URL.createObjectURL(new Blob([__STREET_WORKER__],{type:'application/javascript'}));
  let worker,timer;
  try{
    worker=new Worker(url);
    return await new Promise((resolve,reject)=>{
      worker.onerror=e=>{e.preventDefault();reject(new Error(e.message))};
      worker.onmessageerror=()=>reject(new Error('Unreadable street data'));
      worker.onmessage=e=>resolve(e.data);
      timer=setTimeout(()=>reject(new Error('Street preparation timed out')),3000);
    });
  }finally{
    clearTimeout(timer);worker?.terminate();URL.revokeObjectURL(url);
  }
}

// The renderer can start this before its device and textures are ready.
// Fall back to the same builders on the page if workers are unavailable.
export function startStreetWork(){
  if(typeof __STREET_WORKER__==='undefined'||typeof Worker==='undefined')return null;
  return pending??=build().catch(e=>{
    console.info('Preparing street locally',e.message);
    return null;
  });
}
// Masks edit index buffers in place. Only one world may own a result.
export function takeStreetWork(){
  const task=startStreetWork();
  pending=null;
  return task;
}
export async function readyStreetWork(task){
  if(!task)return null;
  const data=await task;
  if(!data)return null;
  try{return unpackParking(data)}
  catch(e){console.info('Preparing street locally',e.message);return null}
}
