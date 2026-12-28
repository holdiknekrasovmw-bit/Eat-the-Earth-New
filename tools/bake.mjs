// Optional offline baking. These packed material maps ship in src/terrain
// so the browser only has to decode them. No network data is needed.
import {spawnSync} from 'node:child_process';
import {mkdirSync,statSync} from 'node:fs';
export function write(name,w,h,rgb,q=90){
  mkdirSync('src/terrain',{recursive:true});
  const file='src/terrain/'+name+'.webp';
  const input=Buffer.concat([Buffer.from('P6\n'+w+' '+h+'\n255\n'),Buffer.from(rgb.buffer,rgb.byteOffset,rgb.byteLength)]);
  const r=spawnSync('cwebp',['-quiet','-q',String(q),'-mt','-m','4','-sharp_yuv','-o',file,'--','-'],{input});
  if(r.status!==0)throw Error((r.error?.message||'')+r.stderr?.toString());
  console.log(name,w,h,Math.round(statSync(file).size/1024)+' KiB');
}
