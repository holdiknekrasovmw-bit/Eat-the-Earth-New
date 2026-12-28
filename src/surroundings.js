import {rest} from './rest.js';
import {PI,rng,group,mix,Surface,tint} from './lib.js';
import { batch } from './static.js';
import { G } from './plan.js';
import { buildHome } from './homes.js';
import { addTree, addFarTree, addBush, addPineStand } from './grove.js';
import { waterTower } from './tower.js';
import { fence } from './fence.js';

// One continuous surface with recessed joints. A cut across a seam takes
// both neighbours and their bevels, including the contrasting border.
function paving(parent,material,x,width,z0,z1,rows,columns,color,trim,park=false){
  const s=new Surface(),left=x-width/2,right=x+width/2;
  const border=park?.221:.173,top=park?.0095:.018,bed=top-.007;
  const xs=[left],base=park?-.0155:-.004;
  for(let i=0;i<=columns;i++)xs.push(mix(left+border,right-border,i/columns));
  xs.push(right);
  const vert=(x,y,z,c)=>s.vert(x,y,z,x/3.65,-z/3.65,c);
  const joint=tint(trim,.52);
  for(let j=0;j<rows;j++){
    const a=mix(z0,z1,j/rows),b=mix(z0,z1,(j+1)/rows);
    for(let i=1;i<xs.length;i++){
      const l=xs[i-1],r=xs[i],side=i===1||i===xs.length-1;
      const tone=tint(side?trim:color,1+.048*Math.sin(7.81*i+j*3.62+x));
      const corners=[[l,a],[l,b],[r,b],[r,a]];
      const outside=[i===1,j===rows-1,i===xs.length-1,j===0];
      const rim=corners.map(([u,v])=>vert(u,bed,v,joint));
      const slab=corners.map(([u,v])=>vert(u+(u===l?.017:-.017),top,v+(v===a?.017:-.017),tone));
      s.quad(...slab);
      for(let k=0;k<4;k++){
        const n=(k+1)%4;
        s.quad(rim[k],rim[n],slab[n],slab[k]);
        if(!outside[k])continue;
        const down=h=>vert(corners[h][0],base,corners[h][1],joint);
        s.quad(down(k),down(n),rim[n],rim[k]);
      }
      s.quad(vert(l,base,a,joint),vert(r,base,a,joint),vert(r,base,b,joint),vert(l,base,b,joint));
    }
  }
  s.finish(parent,material,park).name=park?'Park path':'Lemon paving';
}

function sceneryLot(scene,m,x,z,style,r,map){
  const g=group(scene,x,G,z,z<0?0:PI,'Beyond the block');
  const number=200+style*4;
  const {tag,walls,floors}=buildHome(g,{id:style+12,style,number,scenery:true});
  for(const a of [...walls,...floors])tag.blocks.push(map.rect(g,...a));
  const border=[0xbc8772,0x9a8c80,0xc59a86,0xb9846e][style%4];
  paving(g,m.stone,5.6,4.58,0,8.2,5,2,0xcfc8b9,border);
  paving(g,m.stone,-2.2,1.6,0,8.2,9,1,0xe1d3bc,border);
  for(const i of [-8,-6.5,-4.82,-3.95,.45,1.7,2.64,8.9]){
    addBush(g,i,i===.45?2.7:1.95,1.4,r.range(.84,1.46),1.19,r.int(33,1e7),'hedge');
  }
  if(r()>.41)addTree(g,-6.23,5.9,r.range(7.3,12.5),r.int(33,1e7),r.pick(['birch','maple','oak']));
  else addTree(g,1.28,5.8,r.range(6.3,8.7),r.int(33,1e7),r.pick(['birch','maple']));
  batch(g);
}
function park(scene,r,map,m,limited){
  const p=group(scene,0,G,-54.6,0,'Briar Avenue park');
  for(const d of [-1,1]){
    fence(p,[1.44*d,0],[10*d,0],{style:'rail',height:1.2,low:true});
    fence(p,[10*d,0],[10*d,-15],{style:'rail',height:1.17,low:true});
    for(let i=0;i<8;i++)addBush(p,d*(2.3+i),r.range(-3,-1.2),1.8,r.range(1.04,1.68),1.6,r.int(12,1e6),'shrub');
    addTree(p,d*8.6,-4.4,r.range(9,12),r.int(23,1e5),d===1?'maple':'oak');
    addTree(p,d*7.3,-9.7,r.range(6,8),r.int(23,1e5),'birch');
  }
  paving(p,m.stone,0,2.88,-20,0,34,3,0xe1bb8d,0xb4785b,true);
  batch(p);
  waterTower(scene,map,limited);
}
export async function outskirts(scene,m,map,limited){
  const r=rng(417);
  // Leave the two courts clear. Keep the original sequence of random
  // draws, moving the affected background trees behind the new houses.
  function timberline(x,z){
    const sign=Math.sign(x),along=z*sign;
    const inStreet=Math.abs(z)>40.2&&Math.abs(z)<55.8;
    if(((along>=-3.2&&along<43.5)||inStreet)&&Math.abs(x)<62)
      return [sign*(62.8+(Math.abs(x)-31)*.467),z];
    return [x,z];
  }
  for(const [x,style] of [[-40,6],[-20,3],[20,2],[40,5]])sceneryLot(scene,m,x,-62.4,style,r,map);
  for(const [x,style] of [[-30,1],[-10,4],[10,6],[30,0]])sceneryLot(scene,m,x,62.4,style,r,map);
  await rest();
  park(scene,r,map,m,limited);
  await rest();
  for(const side of [1,-1])for(const z of [-1,1]){
    const beyond=group(scene,0,G,0,0,'Tree line');
    const plant=(fn,x,z,h,seed)=>{
      // The woodland beyond the property line grows on the valley mesh.
      if(Math.abs(x)>59||Math.abs(z)>89)return;
      if(Math.abs(x)>31&&Math.abs(Math.abs(z)-46.5)<6.1)return;
      if(Math.abs(x)>31&&Math.abs(z)>37.7&&Math.abs(z)<40.4)z=Math.sign(z)*35.36;
      fn(beyond,x,z,h,seed);
    };
    for(let i=0;i<19;i++)plant(addFarTree,...timberline(side*r.range(32,52),z*(1+i*2.9)),r.range(7.5,13.21),r.int(33,1e7));
    for(let i=0;i<22;i++)plant(addFarTree,side*(i*3.12+.3),z*r.range(76,86),r.range(6.6,11.76),r.int(93,1e7));
    for(let i=0;i<8;i++)plant(addFarTree,...timberline(side*r.range(57,79),z*r.range(34,59)),r.range(9.2,17.4),r.int(11,1e7));
    for(let i=0;i<19;i++)plant(addPineStand,side*(.3+5.21*i),z*r.range(81,97),r.range(9,17.8),r.int(15,1e7));
    for(let i=0;i<11;i++)plant(addPineStand,...timberline(side*r.range(48,70),z*(.3+6.73*i)),r.range(10,17.1),r.int(15,1e7));
    batch(beyond);
    beyond.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true});
  }
  await rest();
  for(let side of [-1,1]){
    const edges=group(scene,0,G,0,0,'Backyard fences');
    // Keep each rear fence attached to the back yard it stands on.
    for(let z=-40;z<40;z+=20){
      const x=side*30.97;
      const start=Math.max(-38.38,z+.064),end=Math.min(38.38,z+19.936);
      const section=fence(edges,[x,start],[x,end],{
        height:1.86,color:0xb08662,style:'cedar',low:true,seed:575+z
      });
      section.foodTag.extension=z!==-40;
    }
    for(let i=0;i<7;i++){
      const u=r.range(31,37),v=-36+i*11.2;
      const court=side*v>=-3.2;
      const x=side*(court?32.026+(u-31)*.095:u);
      const z=court?side*(side>0?[-2.4,8.8,26.4,32.2][i-3]:[36,26.8,11.4,2.4][i]):v;
      addTree(edges,x,z,r.range(6.3,10.5),r.int(781,1e7),r.pick(['maple','oak','pine']));
    }
    for(let j=0;j<2;j++)for(let i=0;i<7;i++){
      const sign=j?1:-1;
      const [x,z,w]=sign===side?[[32,39.08,3.5],[34.27,39.08,2.12],[32.61,29.7,3.19],[32.7,35.19,3.47],
        [49.46,38.71,2.85],[53.48,39.08,3.47],[56.78,39.08,4]][i]:[32+i*3.35,39.08,4];
      // Keep both the hedge and its outer leaves in the garden. The
      // cross-street walk begins at 38.55 m from the block centre.
      const edge=z>38;
      addBush(edges,side*x,sign*(edge?36.96:z),w,r.range(1.7,2.9),edge?2.18:2.8,r.int(20,1e7),'hedge');
    }
    batch(edges);
  }
}
