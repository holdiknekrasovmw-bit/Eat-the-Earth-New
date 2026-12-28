import {streetEntry,deflateCheckpoint,inflateCheckpoint} from './replay-cache.js';

// One bounded page per job. Compression, DB copies, and decompression
// happen outside both the rendering thread and the live cutter.
self.onmessage=async({data:{page,id,size,write,compact,read}})=>{
  try{
    if(read){
      for(const data of read)await load(data,true);
      return;
    }
    if(write){
      if(compact&&(!Number.isSafeInteger(size)||size<0||size>12*1048576))throw Error('Invalid mobile page');
      const encoded=await deflateCheckpoint(write);
      const bytes=encoded.payload.byteLength+JSON.stringify(encoded.skeleton).length*2;
      await streetEntry(page,{id,...encoded},bytes);
      self.postMessage({bytes});
      return;
    }
    await load({page,id,size},compact);
  }catch{self.postMessage(null)}
};
async function load({page,id,size},compact){
  if(compact&&(!Number.isSafeInteger(size)||size<0||size>12*1048576))throw Error('Invalid mobile page');
  const saved=await streetEntry(page);
  if(saved?.id!==id)throw Error('Stale street page');
  const rows=await inflateCheckpoint(saved),buffers=new Set();
  let length=0;
  for(const row of rows)for(const mesh of row.parts){
    const {index,position,normal,color,uv}=mesh.data,n=position.length;
    if(!(index instanceof Uint16Array||index instanceof Uint32Array)||index.length%3||!n||n%3||
      normal.length!==n||color.length!==n||uv.length*3!==n*2)throw Error('Incomplete street');
    for(const a of Object.values(mesh.data)){
      if(!ArrayBuffer.isView(a))throw Error('Invalid street buffer');
      buffers.add(a.buffer);length+=a.byteLength;
    }
  }
  if(length!==size)throw Error('Incomplete street page');
  self.postMessage({rows},[...buffers]);
}
