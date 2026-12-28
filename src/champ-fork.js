// The final fork is the actual engraved championship casting. This close to
// the lens, its reflected stadium lights travel with the roll of the wrist.
import * as T from 'three/webgpu';
import {toolById} from './cutlery.js';
import {castHead} from './flatware.js';
import {group,mesh,tex,fade,TAU} from './lib.js';
import {polish} from './champ-sun.js';

const {sin,abs,exp,PI}=Math;

function glimmer(parent){
  const map=tex(128,128,(g,w,h)=>{
    const pixels=g.createImageData(w,h);
    for(let i=0;i<w*h;i++){
      const x=(i%w-63.5)/64,y=((i>>7)-63.5)/64,d=Math.hypot(x,y);
      const ray=exp(-abs(x*y)*216)*fade(1,0,d)**2;
      pixels.data.set([255,244,213,Math.min(255,255*(1.17*ray+1.8*exp(-d*d*39)))],4*i);
    }
    g.putImageData(pixels,0,0);
  });
  const hit=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,
    fog:false,blending:T.AdditiveBlending}));
  parent.add(hit);
  return hit;
}

export function oneMoreBite(parent){
  const fork=group(parent,0,0,0,0,'One more bite'),item=toolById.golden;
  const silver=polish(false),gold=polish(true);
  const {geometry}=castHead(item).pieces[0],{position:p,color:c}=geometry.attributes;
  const offset=(item.length-187)/.57;
  // Mask out the enamel globe, then gild the bevels and the open arches.
  // The cold silver cutting edges stay readable against the solar disc.
  for(let i=0;i<c.count;i++){
    const y=p.getY(i)-offset;
    const a=c.getX(i),b=c.getY(i),blue=c.getZ(i);
    if(blue>1.5)c.setXYZ(i,a,b*1.17,blue*.257);
    else{
      const warm=fade(-130,-168,y)*fade(-390,-327,y);
      const recess=1-.24*fade(-301,-388,y);
      c.setXYZ(i,a*recess*(1.13+.37*warm),b*recess*(1-.39*warm),blue*recess*(.99-.91*warm));
    }
  }
  const head=mesh(fork,geometry,new T.MeshMatcapMaterial({matcap:silver.matcap,vertexColors:true}));
  head.name=item.name;
  head.scale.set(.00094,.00131,.00116);
  head.position.y=.421-offset*head.scale.y;
  head.rotation.y=PI;
  const ferrule=head.position.y-.133*1.31;
  const pen=new T.MeshMatcapMaterial({color:0x048095,matcap:silver.matcap});
  const turn=(m,path)=>{
    const o=mesh(fork,new T.LatheGeometry(path.map(([x,y])=>new T.Vector2(x,y+ferrule)),56),m);
    o.scale.z=.76;
  };
  turn(pen,[[0,-.58],[.019,-.58],[.029,-.56],[.034,-.498],[.035,-.39],[.023,-.11],[.02,-.055],[.018,-.021],[.012,0],[0,0]]);
  turn(gold,[[.019,-.046],[.021,-.044],[.021,-.04],[.019,-.038],[.018,-.021],[.021,-.019],[.021,-.014],[.019,-.012],[.017,.007],[.015,.009],[.006,.009]]);
  for(const y of [-.069,-.085])turn(gold,[[.02,y-.003],[.0225,y-.002],[.0225,y+.002],[.02,y+.003]]);
  const shine=glimmer(fork),flash=glimmer(fork);
  shine.position.set(-.096,.145,.025);flash.position.set(0,.119,.046);
  const contact=shine.clone();
  contact.material=shine.material.clone();
  contact.material.depthTest=false;
  contact.position.set(.01,.36,-.012);
  fork.add(contact);
  return t=>{
    fork.visible=t>=45.1;
    if(!fork.visible)return;
    const up=fade(45.16,46.37,t),poise=fade(46.22,46.59,t),pull=fade(46.79,47.01,t);
    // Stop on the first puncture. Hold the globe and open arches clear
    // of the photosphere until the cut to the title.
    const thrust=.596*fade(46.99,47.215,t),twist=fade(46.17,46.42,t)*fade(46.91,46.45,t);
    fork.position.set(.557-.058*up+.021*pull-.275*thrust,
      -.606+.923*up-.036*poise-.026*pull+.171*thrust,
      .98-.075*up+.044*pull-.53*thrust);
    fork.rotation.set(-.28-.23*thrust,.164,.42+.25*up+.085*poise+.255*thrust);
    fork.rotateY(-.14+.26*sin(2*t)+.51*sin((t-46.28)*13)*twist);
    const spark=fade(.139,0,abs(t-46.507)),second=fade(.117,0,abs(t-46.61));
    shine.scale.setScalar(.155*spark);shine.material.rotation=.24*TAU+(t-46.5)*2.2;
    flash.scale.setScalar(.097*second);flash.material.rotation=.22+(t-46.6)*2;
    contact.visible=t>=47.154;
    contact.scale.setScalar(.25*fade(47.154,47.24,t));
    contact.material.rotation=.14+(t-47.16)*3;
  };
}
