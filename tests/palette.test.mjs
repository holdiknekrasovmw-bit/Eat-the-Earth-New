import test from 'node:test';
import assert from 'node:assert/strict';
import {paintedMaps,streetPaint,wash} from '../src/palette.js';
import {groundMaterials} from '../src/paving.js';

function mockCanvas(t){
  const rows=new Uint32Array(8);
  const before={Path2D:globalThis.Path2D,OffscreenCanvas:globalThis.OffscreenCanvas};
  t.after(()=>{
    for(const [key,value] of Object.entries(before)){
      if(value===undefined)delete globalThis[key];
      else globalThis[key]=value;
    }
  });
  globalThis.Path2D=class{moveTo(){} lineTo(){} closePath(){}};
  globalThis.OffscreenCanvas=class{
    constructor(width,height){this.width=width;this.height=height}
    getContext(){
      const {width,height}=this;
      return {
        drawImage:image=>{this.copy=image},
        fillRect(){},save(){},restore(){},rotate(){},scale(){},fill(){},
        translate(x,y){
          // Ignore duplicate stamps across the edges of a repeating tile.
          if(x>=0&&x<width&&y>=0&&y<height)rows[Math.floor(y*rows.length/height)]++;
        }
      };
    }
  };
  return rows;
}
test('fine brush strokes cover the full tile, including the middle and bottom rows',t=>{
  const rows=mockCanvas(t);
  const tile=wash('grass','#78a34c',['#6f9c32'],677,[[512,8,40,2.5,8,.11,.31,1,1.66,true]]);
  assert.equal(rows.reduce((sum,count)=>sum+count,0),512);
  assert(rows.every(count=>count>0));
  tile.dispose();
});

for(const gpu of [true,false])test('street paint binds before the '+(gpu?'WebGPU':'WebGL')+' handoff',async t=>{
  const rows=mockCanvas(t);
  const tiles=paintedMaps(()=>({width:1024,height:1024,close(){this.closed=true}}));
  const maps=streetPaint(Promise.resolve(tiles)),materials=groundMaterials(maps);
  const bindings={road:materials.road,pavement:materials.stone,turf:materials.grass,bark:materials.mulch};
  const clone=maps.turf.clone();
  assert.equal(clone.image,null);
  await maps.ready(gpu);
  assert.equal(clone.image,maps.turf.image);
  assert(rows.every(n=>n===0),'the main thread should not paint a second copy');
  const expected=paintedMaps();
  for(const key in bindings){
    const map=bindings[key].map;
    assert.equal(map,maps[key]);
    assert.equal(map,bindings[key].bumpMap);
    assert.equal(gpu?map.image:map.image.copy,tiles[key]);
    assert.equal(!!tiles[key].closed,!gpu);
    for(const prop of ['name','isCanvasTexture','colorSpace','anisotropy','wrapS','wrapT','flipY','generateMipmaps']){
      assert.equal(map[prop],expected[key][prop]);
    }
  }
});
test('a failed worker repaints all four street textures on their original bindings',async t=>{
  const rows=mockCanvas(t);
  const maps=streetPaint(Promise.reject(new Error('no canvas')));
  const road=maps.road;
  await maps.ready(true);
  assert.equal(road,maps.road);
  assert(rows.every(n=>n>0));
  for(const key of ['road','pavement','turf','bark']){
    assert.equal(maps[key].image.width,1024);
    assert.equal(maps[key].image.height,1024);
  }
});
