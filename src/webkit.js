// Safari can lose the whole graphics device when a transient render target
// is used in the same turn as a texture upload: Metal answers "Invalid
// Resource" and the game never starts. Transient targets only save memory,
// so Safari gets ordinary ones. Every browser on an iPhone is Safari inside.
export const isWebKit=(agent=globalThis.navigator?.userAgent||'')=>
  /AppleWebKit\//.test(agent)&&!/Chrom(e|ium)\//.test(agent);
export function ordinaryTargets(scope=globalThis,agent){
  const usage=scope.GPUTextureUsage;
  if(!usage||usage.TRANSIENT_ATTACHMENT===undefined||!isWebKit(agent))return false;
  // The browser's own constants are read-only. Three looks them up by name.
  const plain={};
  for(const k of ['COPY_SRC','COPY_DST','TEXTURE_BINDING','STORAGE_BINDING','RENDER_ATTACHMENT'])plain[k]=usage[k];
  Object.defineProperty(scope,'GPUTextureUsage',{value:Object.freeze(plain),configurable:true,writable:true});
  return true;
}
