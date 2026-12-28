// Give the browser a turn between two pieces of work. scheduler.yield()
// returns ahead of everything else that is waiting, including the news
// that a shader is ready. A chain of such pauses would keep the next
// shaders from starting. A message takes its place at the end of the line.
let port;
const waiting=[];
export function rest(){
  if(typeof MessageChannel==='undefined')return new Promise(resolve=>setTimeout(resolve,0));
  if(!port){
    const channel=new MessageChannel();
    channel.port1.onmessage=()=>waiting.shift()();
    channel.port1.unref?.();
    port=channel.port2;
  }
  return new Promise(resolve=>{waiting.push(resolve);port.postMessage(0)});
}
