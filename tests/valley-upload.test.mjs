import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {buildSync} from 'esbuild';
import * as T from 'three/webgpu';
import {Surface} from '../src/lib.js';
import {pack,extents} from '../src/transfer.js';

// Supply tiny transferred meshes and stand-in bitmaps. Construct the real
// landscape materials without a browser, graphics device or artwork decode.
const code=buildSync({
  entryPoints:[fileURLToPath(new URL('../src/prepare-valley.js',import.meta.url))],
  bundle:true,write:false,minify:true,target:'es2022',format:'iife',globalName:'valley',loader:{'.webp':'empty'}
}).outputFiles[0].text;
const prepare=new Function('document',code+';return valley.prepareValley;');

for(const [bitmap,split] of [[true,false],[false,false],[true,true]])test(
  'farm order and bitmap sampling survive the '+(split?'three-worker ':'')+(bitmap?'WebGPU':'WebGL')+' handoff',async()=>{
  const copies=[],closed=[];
  const prepareValley=prepare({createElement:()=>({getContext:()=>({drawImage:image=>copies.push(image)})})});
  const tile=()=>({width:8,height:4,close(){closed.push(this)}});
  const field=tile(),fruit=tile();
  const surface=new Surface();
  surface.vert(0,1,1,0,0);surface.vert(1,1,1,1,0);surface.vert(1,1,0,1,1);surface.tri(0,1,2);
  const g=surface.geometry();
  g.computeBoundingBox();g.computeBoundingSphere();
  const geometry={...pack(g),bounds:extents(g)};
  const piece=(name,paint)=>({name,paint,geometry});
  const scenery={pieces:[piece('rocks',0)],paints:[{name:'stone'}]};
  const terrain={field,h:new Float32Array(433*433),cross:new Float32Array(209*81),farmSlot:1,split,
    pieces:[piece('river',0)],paints:[{river:true}]};
  if(!split){terrain.pieces.push(piece('rocks',1));terrain.paints.push(...scenery.paints)}
  const farms={pieces:[piece('house',0),piece('orchard',1)],paints:[{name:'wall'},{tile:fruit}]};
  const extra={ring:new Float32Array(83*4*432),detail:{road:new Uint8Array(4),grain:new Uint8Array(4)},
    ...(split?scenery:farms)};
  const scene=new T.Group(),streetPaint={road:new T.Texture(),turf:new T.Texture()};
  await prepareValley(scene,{bitmap,streetPaint},()=>{},terrain,[new T.Texture(),new T.Texture()],extra,split?farms:null);
  assert.deepEqual(scene.children.map(m=>m.name),['river','house','orchard','rocks']);
  const [river,house,orchard,rocks]=scene.children;
  assert.equal(house.material.name,'wall');
  assert.equal(rocks.material.name,'stone');
  assert.deepEqual(extents(orchard.geometry),geometry.bounds);
  assert.deepEqual(orchard.geometry.attributes.uv.array,geometry.uv);
  for(const [mesh,image,wrap] of [[river,field,T.ClampToEdgeWrapping],[orchard,fruit,T.RepeatWrapping]]){
    const {map}=mesh.material;
    assert.equal(map.image===image,bitmap);
    assert.equal(map.wrapS,wrap);assert.equal(map.wrapT,wrap);
    assert.equal(map.flipY,true);assert.equal(map.anisotropy,8);
    assert.equal(map.colorSpace,T.SRGBColorSpace);
  }
  assert.deepEqual(copies,bitmap?[]:[field,fruit]);
  assert.deepEqual(closed,copies);
});
