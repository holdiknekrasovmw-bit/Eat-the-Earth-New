import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {gatheredRadius,gripContacts,cradle} from '../src/cradle.js';
import {findPurchase,sponge} from '../src/sponge.js';
import {toolById} from '../src/cutlery.js';

test('a serving gathers smoothly according to the size of the working end',()=>{
  for(const id of Object.keys(toolById)){
    let prev=0;
    for(let i=1;i<=500;i++){
      const span=i/1000,held=gatheredRadius(span,id);
      assert(held>=prev&&held<=span&&held-prev<=.00100001,id);
      if(span<=.02)assert.equal(span,held);
      prev=held;
    }
    assert(prev<.07,id);
  }
  assert(gatheredRadius(.14,'melon')<gatheredRadius(.14,'cherry'));
  assert(gatheredRadius(.14,'cherry')<gatheredRadius(.14,'tide'));
  assert(gatheredRadius(.14,'star')<=.044);
});

test('an off-centre puncture stays on its tine as a giant cut folds in',()=>{
  const root=new T.Group(),lift=new T.Group(),hand=new T.Group();
  hand.add(lift);lift.add(root);
  const q=new T.Quaternion(),s=V(-1,1,1);
  lift.scale.copy(s);
  const g=new T.PlaneGeometry(.024,.02,2,2).translate(-.016,-.011,0);
  const rest=g.attributes.position.clone();
  root.add(new T.Mesh(g));
  const piece={root,amount:.95,key:'velvet',tool:{o:V(),w:V(1),h:V(0,1),n:V(0,0,1),r:.15,seed:32}};
  const rails=[-.011,.016].map(x=>[V(x,-.011,.02),V(x,-.011,-.02)]);
  const locked=findPurchase(piece,V(),q,s,rails);
  assert.deepEqual(locked,[false,true]);
  const pin=gripContacts(locked)[1];
  assert(pin.distanceTo(V(.016,-.011,0))<1e-8);
  for(const id of ['dessert','plum','golden']){
    const dish=cradle(id,piece,.15,V(0,0,1),V(),q,s,rails,null,null,locked);
    const flex=sponge(piece,V(),q,s,true,rails,locked,{position:V(),rotation:q,scale:s});
    for(const age of [.18,.22,.26,.3,.62]){
      dish.apply(lift,age,0);
      flex(1/60,{age,sliceTime:0,chew:0,radius:.15,cradle:dish,reaction:{id},meal:{begin:()=>false}},hand,new T.Matrix4());
      const p=V().fromBufferAttribute(g.attributes.position,4);
      assert(root.localToWorld(p).distanceTo(pin)<1e-7,id);
    }
    g.attributes.position.copy(rest);
  }
  g.dispose();root.children[0].material.dispose();
});

test('a tiny scrap rests on solid spatula metal even between its cutting rails',()=>{
  const g=new T.PlaneGeometry(.004,.004),root=new T.Group();
  root.add(new T.Mesh(g));
  const top=(x,y)=>Math.abs(x)<.003?-1:.001;
  top.overhang=()=>0;
  const face=V(.112,-.409,.914).normalize();
  const dish=cradle('scoop',{root},.1,face,V(),new T.Quaternion(),V(1,1,1),[],top);
  assert(dish&&dish.top);
  assert(Math.abs(dish.offset.x)>.003);
  assert(Math.abs(dish.offset.z-.001)<1e-5);
  g.dispose();root.children[0].material.dispose();
});
