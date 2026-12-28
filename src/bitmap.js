// Decode packaged WebP art on the browser's image workers. Keeping the
// decoded bitmap avoids a second large decode at the first GPU upload.
export async function decodeArt(src,bitmap=false){
  if(bitmap&&typeof createImageBitmap==='function'&&Uint8Array.fromBase64&&src.startsWith('data:image/webp;base64,')){
    try{
      const bytes=Uint8Array.fromBase64(src.slice(src.indexOf(',')+1));
      return await createImageBitmap(new Blob([bytes],{type:'image/webp'}));
    }catch{}
  }
  let img=new Image();
  img.src=src;
  try{await img.decode()}catch(error){
    if(!src.startsWith('assets/'))throw error;
    // A failed preload can be reused by Image. Revalidate the exact
    // file once, then decode it independently of the failed image.
    await new Promise(resolve=>setTimeout(resolve,350));
    async function retry(){
      const response=await fetch(src,{cache:'reload'});
      if(!response.ok)throw error;
      const url=URL.createObjectURL(await response.blob());
      try{
        const fresh=new Image();fresh.src=url;await fresh.decode();return fresh;
      }finally{URL.revokeObjectURL(url)}
    }
    // Retry just the interrupted map. Leave the queued Play/Continue,
    // current scene and Patch save handshake in this document.
    img=await (globalThis.__cakeLibrary?.recover?.(retry)??retry());
  }
  return bitmap&&typeof createImageBitmap==='function'?createImageBitmap(img):img;
}
