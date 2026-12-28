import {store} from './keep.js';

// A small picture of where the player was. The title opens over it, out
// of focus, while the saved world is put back together behind it.
const key='earth-cake.view.v1',width=320;
export function lastView(){
  try{
    const data=store.getItem(key);
    return /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(data??'')?data:null;
  }catch{return null}
}
export function forgetView(){try{store.removeItem(key)}catch{}}
// Call right after a draw, while the canvas still holds the picture.
// The copy is made on the GPU and read back later, so no frame waits.
export function viewKeeper(source,clock=()=>performance.now()){
  let canvas,ctx,busy=false,last=-Infinity,seen;
  return function keep(mark,every=20000){
    const now=clock();
    if(busy||mark===seen||now-last<every||!source.width)return false;
    busy=true;last=now;seen=mark;
    canvas??=document.createElement('canvas');
    canvas.width=width;canvas.height=Math.max(1,Math.round(width*source.height/source.width));
    ctx??=canvas.getContext('2d',{alpha:false});
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    canvas.toBlob(blob=>{
      if(!blob){busy=false;return}
      const reader=new FileReader();
      reader.onloadend=()=>{
        busy=false;
        // The world matters more. Do without a picture if both don't fit.
        if(typeof reader.result==='string')try{store.setItem(key,reader.result)}catch{forgetView()}
      };
      reader.readAsDataURL(blob);
    },'image/jpeg',.72);
    return true;
  };
}
