// Small butterflies forage just above three beds. Wing roots rotate around the
// thorax and the slower curves govern each insect's flight between blossoms.
import * as T from 'three/webgpu';
import {individual} from './static.js';
import { TAU, half, ball, group, mesh, tex, mix, sCurve, clamp } from './lib.js';

function wing(color){
  const edge=[
    [.003,-.008],[.026,-.031],[.052,-.041],[.063,-.041],[.065,-.036],
    [.064,-.024],[.054,-.004],[.043,.002],[.052,.012],[.049,.026],
    [.034,.036],[.02,.034],[.007,.015],[.003,.006]
  ];
  const shape=new T.Shape(edge.map(([x,y])=>new T.Vector2(x,y)));
  const geo=new T.ExtrudeGeometry(shape,{depth:.0038,bevelEnabled:false,steps:1});
  geo.translate(0,0,-.0019);
  const map=tex(256,256,g=>{
    g.fillStyle='#252039';g.fillRect(0,0,256,256);
    const grad=g.createLinearGradient(0,210,183,68);
    grad.addColorStop(0,'#fffbde');grad.addColorStop(.51,color);grad.addColorStop(1,color);
    g.fillStyle=grad;g.beginPath();
    for(let i=0;i<edge.length;i++){
      const [x,y]=edge[i];const u=x*3120+5,v=145-y*2440;
      if(i)g.lineTo(u,v);else g.moveTo(u,v);
    }
    g.closePath();g.fill();
    g.lineWidth=2.5;g.strokeStyle='#251e3773';
    for(const [x,y] of [[207,220],[211,146],[181,124],[157,80],[107,38]]){
      g.beginPath();g.moveTo(12,137);g.quadraticCurveTo(67,137,x,y);g.stroke();
    }
    for(const [x,y,r] of [[190,231,7],[210,228,6],[219,214,5],[208,190,7],[184,153,5],[161,75,5],[127,54,7],[94,53,6]]){
      g.fillStyle='#fff8d6';g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
    }
  });
  const uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*13.5,.435+uv.getY(i)*10);
  geo.rotateX(half);
  const mat=new T.MeshLambertMaterial({map,side:T.DoubleSide,emissive:0x161311});
  return {geo,mat};
}
export function pollinators(scene){
  const flock=group(scene,0,0,0,0,'Garden visitors');
  const blue=wing('#4fc8fd'),orange=wing('#ff9a22'),yellow=wing('#ffe94f');
  function insect({geo,mat},x,y,z,span,speed,t0,size,perch=false){
    const p=group(flock,x,y,z,0,'Sugar butterfly');
    p.scale.setScalar(size);
    ball(p,0x352637,0,0,0,.0048,.0055,.023,8).castShadow=false;
    const wings=[-1,1].map(d=>{
      const w=mesh(p,geo,mat,0,0,0,false,true);
      w.scale.x=d;return w;
    });
    const candy=individual(p,'sweet',{live:true,flavor:'birthday'});
    return time=>{
      if(candy.carved)return;
      const t=(time+t0)*speed;
      const n=TAU*t;
      const hover=mix(perch?0:.42,1,sCurve(clamp(.46-.89*Math.cos(n),0,1)));
      const across=Math.sin(n*2+.36)*.63+Math.sin(n)*.39;
      const along=Math.sin(n*3)*.37+Math.cos(n)*.62;
      const rise=.23+.12*Math.sin(n*3)+.055*Math.cos(n*6)+.038*Math.sin(n*13);
      p.position.set(x+across*span*hover*(perch?1:.33),y+(rise+.012*Math.cos(n*4))*hover,z+along*span*hover);
      p.rotation.set(-.24+.17*hover*Math.cos(n*7),.41+hover*(1.82*Math.sin(n)+.79*Math.sin(2*n)),.18*hover*Math.cos(n*4),'YXZ');
      const flap=mix(.88+.31*Math.sin(n*5),.48+.83*Math.sin(n*53+.41*Math.sin(4*n)),hover);
      wings[0].rotation.z=-flap;wings[1].rotation.z=flap;
      p.updateWorldMatrix(true,true);candy.frame.copy(p.matrixWorld);
    };
  }
  const visits=[
    insect(blue,8.333,1.398,5.632,.61,.122,1.48,.88,true),
    insect(orange,8.32,.647,10.97,.85,.146,3.12,1.05),
    insect(yellow,-8.1,.632,3.42,.54,.134,.7,.8)
  ];
  return t=>{for(const visit of visits)visit(t)};
}
