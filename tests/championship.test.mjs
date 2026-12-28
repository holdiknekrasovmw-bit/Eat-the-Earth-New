import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3,Matrix4} from 'three/webgpu';
import {rivals} from '../src/champ-rivals.js';
import {oneMoreBite} from '../src/champ-fork.js';
import {dessert} from '../src/champ-sun.js';
import {prize} from '../src/champ-audio.js';
import {smash,runtime} from '../src/championship.js';

test('the diners keep their jaws above their jackets during the bite, slump and surrender',()=>{
  const scene=new Group(),pose=rivals(scene),local=new Matrix4(),p=new Vector3();
  const diners=['Blue diner','Sage diner'].map(name=>{
    const diner=scene.getObjectByName(name),head=diner.getObjectByName('Stuffed');
    const skin=head.children.find(o=>o.isMesh).geometry.attributes.position;
    return {name,head,skin,body:diner.getObjectByName('Swollen waistcoat'),neck:diner.getObjectByName('Neck')};
  });
  for(const [start,end] of [[10.2,18.2],[30.54,32.36],[41,43.8]]){
    for(let frame=Math.floor(start*30);frame<=end*30;frame++){
      const t=frame/30;pose(t);
      for(const {name,head,skin,body,neck} of diners){
        assert.ok(neck.matrix.determinant()>0);
        local.copy(body.matrix).invert().multiply(head.matrix);
        let gap=Infinity;
        // Sample the animated lower face in the breathing jacket's space.
        for(let i=0;i<skin.count;i+=7){
          if(skin.getY(i)>-.26)continue;
          p.fromBufferAttribute(skin,i).applyMatrix4(local);
          const shoulder=.067+.575*Math.sqrt(Math.max(0,1-(p.x/.585)**2-((p.z+.025)/.455)**2));
          gap=Math.min(gap,p.y-shoulder);
        }
        assert.ok(Number.isFinite(gap)&&gap>.045,name+' at '+t+'s, clearance '+gap);
      }
    }
  }
});

test('the Golden fork pierces the Sun on all four points and keeps its crest clear',()=>{
  const scene=new Group(),serve=dessert(scene);
  // The glint sprite only needs a pixel buffer in this geometry test.
  const canvas=globalThis.OffscreenCanvas;
  let move;
  try{
    globalThis.OffscreenCanvas=class{
      getContext(){return {
        createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),
        putImageData(){}
      }}
    };
    move=oneMoreBite(scene);
  }finally{
    if(canvas===undefined)delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas=canvas;
  }
  const head=scene.getObjectByName('Golden fork'),sun=scene.getObjectByName('The Sun');
  const p=head.geometry.attributes.position,v=new Vector3(),center=new Vector3();
  function distances(t){
    serve(t);move(t);scene.updateMatrixWorld(true);
    sun.getWorldPosition(center);
    const tips=[Infinity,Infinity,Infinity,Infinity];
    let crest=Infinity;
    for(let i=0;i<p.count;i++){
      const d=v.fromBufferAttribute(p,i).applyMatrix4(head.matrixWorld).distanceTo(center)-sun.scale.x;
      const x=p.getX(i),index=x<-43?0:x<0?1:x<43?2:3;
      if(p.getY(i)>310)tips[index]=Math.min(tips[index],d);
      if(p.getY(i)<130)crest=Math.min(crest,d);
    }
    return {tips,crest};
  }
  const end=distances(smash-.005);
  assert.ok(distances(47.12).tips.every(d=>d>0));
  for(const t of [47.18,47.2,smash-.001]){
    const {tips,crest}=distances(t);
    assert.ok(tips.every(d=>d<0&&d>-.1));
    assert.ok(crest>.02&&Number.isFinite(crest));
  }
  distances(36);assert.equal(head.parent.visible,false);
  assert.deepEqual(distances(smash-.005),end);
});

test('the stereo score covers the opening, contest, dessert service and final hit',()=>{
  assert.equal(prize.fanfare.length,2);
  for(const data of prize.fanfare){
    const pcm=Buffer.from(data,'base64');
    assert.equal(pcm.length,24000*2*runtime);
    for(const t of [0,5,19,29,35,38,42,46,smash]){
      let power=0;
      for(let i=0;i<12000;i++)power+=pcm.readInt16LE(t*48000+i*2)**2;
      assert.ok(Math.sqrt(power/12000)>60,'missing cue at '+t);
    }
  }
});
