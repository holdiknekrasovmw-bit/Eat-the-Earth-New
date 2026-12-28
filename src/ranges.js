// Three real mountain ranges behind the street, with the same snow and
// sun direction as the larger valley. The trees break the distant skyline.
import * as T from 'three/webgpu';
import {individual} from './static.js';
import {Surface,TAU,clamp,rng} from './lib.js';
import {terrainPoint} from './skyline.js';
import foothills from './terrain/foothills.webp';
const {sin,cos}=Math;

function hillTree(s,pos,height,tone,r){
  const a0=r()*TAU,k=4;
  const radial=height*r.range(.12,.197),b=tone.clone().multiplyScalar(.79);
  const layers=3;
  for(let layer=0;layer<layers;layer++){
    const v=layer/layers,w=radial*(1-.76*v);
    const root=pos.y+height*(layer*.226-.055);
    const tip=s.vert(pos.x+.046,root+height*(.523-.041*v),pos.z,0,0,tone);
    for(let j=0;j<k;j++){
      const a=j*TAU/k+a0+layer*.4;
      const sh=.42*cos(a+1.38)+.72;
      s.vert(pos.x+sin(a)*w*r.range(.89,1.16),root+r.range(-.041,.03)*height,pos.z+cos(a)*w,0,0,b.clone().multiplyScalar(.84+sh*.27));
    }
    for(let j=0;j<k;j++)s.tri(tip,tip+j+1,tip+1+(j+1)%k);
  }
}
export async function ranges(scene){
  const map=await new T.TextureLoader().loadAsync(foothills);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  map.wrapS=T.RepeatWrapping;
  const terrain=new T.MeshBasicMaterial({map,vertexColors:true,fog:false,side:T.DoubleSide});
  const r=rng(36074),m=new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide});
  for(let i=2;i>=0;i--){
    const g=new Surface(),n=i===2?867:411,rows=i===2?48:25;
    for(let j=0;j<=rows;j++)for(let k=0;k<=n;k++){
      const a=TAU*k/n,f=j/rows,v=terrainPoint(i,a,f);
      const t=g.vert(v.x,v.y,v.z,k/n+.5/3072,1-(i*196+f*195+.5)/588);
      if(j&&k)g.quad(t-n-2,t-n-1,t,t-1);
    }
    const ground=g.finish(scene,terrain,false,false);
    ground.name=['Foothills','High ridge','Snow line'][i];
    individual(ground,'hills',{flavor:['matcha','blueberry','vanilla'][i]});
    if(i===2)continue;
    // Break the skyline irregularly. Leave strips of meadow between stands.
    const pines=new Surface(),tone=new T.Color(i?0x598095:0x366556);
    for(let j=0;j<(i?164:138);j++){
      const center=r()*TAU;
      const shoulder=r.range(.45,.914);
      const n=r.int(7,24);
      for(let k=0;k<n;k++){
        const f=clamp(shoulder+r.range(-.15,.12),.15,.97);
        const a=center+r.range(-.074,.074);
        const v=terrainPoint(i,a,f);
        const c=tone.clone().lerp(new T.Color(i?0x82a9ae:0x689265),r.range(.12,.75));
        hillTree(pines,v,r.range(1.84,5.62),c,r);
      }
    }
    const trees=pines.finish(scene,m,false,false);
    trees.name='Pines';individual(trees,'hills',{flavor:'matcha'});
  }
}
