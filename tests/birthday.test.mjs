import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three/webgpu';
import {frameBirthday} from '../src/birthday-cameras.js';
import {birthdayPlate} from '../src/birthday-plate.js';

test('the first-person beats stay in frame on tall phones and widescreen',()=>{
  const camera=new PerspectiveCamera(42,1,.005,38);
  const beats=[
    [.92,-.00254,.2225,-.183], // cherry
    [2.36,-.052,.297,-.286], // flame
    [2.93,.209,.08,-.343], [3.98,.209,.08,-.343], // folded card
    [6.22,-.052,.297,-.286], [8.91,.044,.026,.099], // wick, plate
    [13.46,2.293,-.043,-4.436] // the red car
  ];
  for(const [w,h] of [[320,694],[390,844],[768,1024],[1440,900],[2560,1080]]){
    for(const [t,x,y,z] of beats){
      frameBirthday(camera,t,w,h,false);
      const p=new Vector3(x,y,z).project(camera);
      assert(Math.abs(p.x)<.25&&Math.abs(p.y)<.54&&p.z<1&&p.z>0,
        `Lost subject at ${t}s, ${w}×${h}`);
    }
  }
});

test('the entire bakery card is readable throughout the insert',()=>{
  const camera=new PerspectiveCamera(42,1,.005,38),y=new Vector3(0,1,0),x=new Vector3(1,0,0);
  const center=new Vector3(.209,.00085+.0735*Math.cos(.314),-.343);
  for(const [w,h] of [[320,694],[390,844],[768,1024],[1440,900],[2560,1080]]){
    for(let t=2.46;t<4.18;t+=1/60){
      frameBirthday(camera,t,w,h,false);
      for(const side of [-1,1])for(const end of [-1,1]){
        const corner=new Vector3(.08575*side,.0735*end,.00081);
        corner.applyAxisAngle(x,-.314).applyAxisAngle(y,-.224).add(center).project(camera);
        assert(Math.max(Math.abs(corner.x),Math.abs(corner.y))<.96);
        assert(corner.z<1&&corner.z>0);
      }
    }
  }
});

test('both cut faces start in register, with identical red velvet and opposing normals',t=>{
  // The procedural pastry material needs a scratch surface under Node.
  const canvas=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class {
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}}
  };
  t.after(()=>{
    if(canvas)globalThis.OffscreenCanvas=canvas;
    else delete globalThis.OffscreenCanvas;
  });
  const plate=birthdayPlate(),{root,bite,coat,dish}=plate;
  t.after(()=>plate.dispose());
  const gap=root.children.find(m=>m.name==='Red velvet');
  const piece=bite.getObjectByName('Red velvet');
  assert(!gap.visible&&!piece.visible);
  assert.equal(coat.material,dish.material);
  assert.equal(gap.material,piece.material);
  const a=gap.geometry.attributes,b=piece.geometry.attributes;
  assert.deepEqual(a.cakeRest.array,b.cakeRest.array);
  assert.deepEqual(a.uv.array,b.uv.array);
  const v=new Vector3(),w=new Vector3();
  for(let i=0;i<a.position.count;i++){
    v.fromBufferAttribute(a.position,i);
    w.fromBufferAttribute(b.position,i).add(bite.position);
    assert(v.distanceTo(w)<1e-7);
    v.fromBufferAttribute(a.normal,i);w.fromBufferAttribute(b.normal,i);
    assert(v.add(w).length()<.001);
  }
  plate.update(1.16);assert(gap.visible&&piece.visible);
  plate.update(-1);assert(!gap.visible&&!piece.visible);
});
