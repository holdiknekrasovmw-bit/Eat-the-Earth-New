import * as T from 'three';
import {contactDye} from '../src/figure-contact.js';
import {makeNeighbor} from '../src/neighbor-rig.js';
import {neighbors,portraitPose} from '../src/neighbors.js';

window.standees=(test)=>{
  const w=672,h=1152;
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(w*2,h*2);
  renderer.setClearColor(0,0);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(15,w/h,.1,17);
  camera.position.set(0,1.09,7.87);
  camera.lookAt(0,.963,0);
  const key=new T.DirectionalLight(0xfff0d9,2.36);
  key.position.set(-2.8,4.4,4.9);key.target.position.y=.86;
  key.castShadow=true;
  key.shadow.mapSize.setScalar(2048);
  Object.assign(key.shadow.camera,{left:-1.05,right:1.05,top:1.05,bottom:-1.05,near:3,far:10});
  key.shadow.bias=-.00026;key.shadow.normalBias=.0018;key.shadow.radius=3;
  const rim=new T.DirectionalLight(0xffeac2,3.05);rim.position.set(2.2,2,-2.8);
  const fill=new T.DirectionalLight(0xdedfff,.6);fill.position.set(2.2,.4,2.8);
  scene.add(new T.HemisphereLight(0xfff7ff,0xffd6cf,1.42),key,key.target,rim,fill);
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  return neighbors.flatMap(({id},i)=>{
    if(test&&!test.includes(id))return [];
    const actor=contactDye(makeNeighbor(id));
    actor.root.rotation.y=portraitPose[i].turn;
    actor.root.position.x=portraitPose[i].offset;
    actor.pose({t:.32,blink:0,look:-actor.root.rotation.y*.26});
    scene.add(actor.root);renderer.render(scene,camera);
    ctx.clearRect(0,0,w,h);ctx.drawImage(renderer.domElement,0,0,w,h);
    const bytes=ctx.getImageData(0,0,w,h).data;
    let x=w,y=h,X=0,Y=0;
    for(let j=0;j<w*h;j++)if(bytes[j*4+3]>5){
      const u=j%w,v=Math.floor(j/w);
      x=Math.min(x,u);y=Math.min(y,v);X=Math.max(X,u);Y=Math.max(Y,v);
    }
    scene.remove(actor.root);
    return {id,data:canvas.toDataURL('image/webp',.965),box:[x,y,X,Y]};
  });
};
