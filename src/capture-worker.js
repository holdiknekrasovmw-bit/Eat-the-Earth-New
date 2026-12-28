import {unpackCapture} from './capture-planes.js';

// Receive only the selected lighting volume. The large encoded maps
// live in the page once, and decoded buffers transfer back without copies.
self.onmessage=async({data})=>{
  try{
    const result=await unpackCapture(data);
    const transfer=[result.reflection.buffer,result.paint.buffer];
    if(result.bounce)transfer.push(result.bounce.field.buffer);
    self.postMessage(result,transfer);
  }catch(error){self.postMessage({error:String(error)})}
};
