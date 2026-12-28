// A riveted standpipe and steel tank above the little park at Briar Avenue.
import * as T from 'three/webgpu';
import { TAU, PI, half, box, group, mesh, cyl, rod, ring, tube, ball, mat, metal, tex } from './lib.js';
import { batch,food } from './static.js';
import { G } from './plan.js';
import {pumpHouse} from './pump-house.js';
import {towerPoint as pt} from './tower-support.js';

function tankPaint(limited){
  const w=3072,h=1024,scale=limited?.5:1;
  const map=tex(w*scale,h*scale,g=>{
    if(limited)g.scale(scale,scale);
    g.fillStyle='#fff8e6';g.fillRect(0,0,w,h);
    for(const [y,d,paint] of [[.84,.12,'#139b9a'],[.817,.012,'#176373'],[.303,.012,'#1c9691'],[.274,.02,'#188682']]){
      g.fillStyle=paint;g.fillRect(0,y*h,w,d*h);
    }
    // Broad local sign-painter's lettering on both sides of the tank.
    for(const x of [0,w/2,w]){
      g.save();g.translate(x,0);
      const y=408;
      g.fillStyle='#ffae29';g.beginPath();g.arc(0,y,76,0,Math.PI,true);g.fill();
      g.fillStyle='#14797d';
      for(let i=0;i<3;i++){
        const r=147-23*i;g.beginPath();g.roundRect(-r,y+4+i*14,2*r,8,4);g.fill();
      }
      g.translate(0,556);
      g.scale(1,1.08);
      g.font='900 131px Helvetica Neue, Arial, sans-serif';
      g.textAlign='center';g.fillStyle='#124f61';
      g.fillText('SYCAMORE',0,0);
      g.restore();
    }
    // Lap joints and rivets stay legible from the catwalk and filter out
    // in the skyline. Keep the middle courses clear behind the lettering.
    for(let j=0;j<24;j++){
      const x=(j+.5)*w/24;
      for(const [start,end] of [[0,206],[206,349],[640,827],[827,1024]]){
        const u=x+(start===206||start===827?42:0);
        g.fillStyle='#76533723';g.fillRect(u,start,2,end-start);
        g.fillStyle='#ffffff5c';g.fillRect(u+2,start,2,end-start);
        for(let y=start+9;y<end;y+=24){
          g.fillStyle='#51382e5c';g.fillRect(u-5,y,3,4);
          g.fillStyle='#ffffff9c';g.fillRect(u-5,y,3,2);
        }
      }
    }
    for(let x=0;x<w;x+=16){
      g.fillStyle='#52433154';g.fillRect(x,191,3,4);g.fillRect(x,645,3,4);
      g.fillStyle='#ffffff8c';g.fillRect(x,191,3,2);g.fillRect(x,645,3,2);
    }
  });
  map.wrapS=T.RepeatWrapping;
  return mat(0xffffff,.5,.075,{map});
}

function standpipe(p,white,shadow,dark,accent){
  cyl(p,shadow,0,7.95,0,.86,15.9,28,.75);
  // Only the tank needs full-size ring tessellation. The riser is less
  // than two metres across and its collars share the pipe's 28 sides.
  for(let y=1.87;y<=15.5;y+=1.87)
    ring(p,white,0,y,0,.86-.0069*y,.045,28,5).rotation.x=half;
  cyl(p,0x9b9185,0,.071,0,1.154,.213,20,1.092);
  cyl(p,accent,0,.247,0,1.016,.147,24);
  for(let i=0;i<12;i++){
    const a=TAU*i/12;
    cyl(p,dark,.928*Math.sin(a),.34,.928*Math.cos(a),.044,.068,6);
  }
  const pipe=group(p,0,.712,0,.572);
  // Continuous samples along the buried ends join the pump room to the
  // riser in the cutter's support grid, even after a bite in the doorway.
  tube(pipe,accent,[[0,0,.72],[0,0,4.75]],.179,12,12);
  for(const z of [.96,2.13,2.24,4.22]){
    rod(pipe,dark,[0,0,z],[0,0,z+.097],.237,12);
  }
  box(pipe,0x998d7b,0,-.424,2.184,.43,.659,.481);
  // Inspection port faces the park path, between the two nearest legs.
  const cover=group(p,0,1.084,0,-.445);
  for(const [z,r,h,m] of [[.822,.527,.32,accent],[.983,.46,.083,white],[1.021,.34,.071,shadow]])
    cyl(cover,m,0,0,z,r,h,20).rotation.x=half;
  for(let i=0;i<10;i++){
    const a=TAU*i/10;
    cyl(cover,dark,.41*Math.cos(a),.41*Math.sin(a),1.036,.042,.053,6).rotation.x=half;
  }
  for(const x of [-.129,.129])rod(cover,dark,[x,0,1.046],[x,0,1.194],.032);
  rod(cover,accent,[-.162,0,1.19],[.162,0,1.19],.036);
}

function ladder(p,pt,white,shadow,dark){
  const rail=y=>5.9+(y-.95)*.96/19.8;
  box(p,0xaba08f,rail(0),.031,0,.787,.137,.837);
  // Return both gallery rails to the stiles, leaving the landing open.
  const gap=Math.asin(.22/6.78),end=6.78*Math.cos(gap);
  for(const [y,r,c] of [[20.25,.035,shadow],[20.73,.045,white]]){
    const guard=new T.TorusGeometry(6.78,r,4,80,TAU-2*gap);
    mesh(p,guard.rotateZ(gap).rotateX(half),c,0,y,0);
    for(const z of [-.22,.22])rod(p,c,[end,y,z],[rail(y),y,z],r);
  }
  for(const z of [-.22,.22]){
    rod(p,shadow,[rail(.063),.063,z],[rail(20.75),20.75,z],.048);
    // Tie the rails back to the chord between the two eastern columns.
    for(const y of [1.4,8.77,16.2]){
      const a=pt(1,y),b=pt(2,y),x=a[0]+(b[0]-a[0])*(z-a[2])/(b[2]-a[2]);
      rod(p,shadow,[x,y,z],[rail(y),y,z],.055);
    }
  }
  for(let i=-2;i<61;i++){
    const y=1+.318*i,x=rail(y);
    rod(p,dark,[x,y,-.23],[x,y,.23],.031,5);
  }
  const hoop=new T.TorusGeometry(.408,.028,5,10,PI).rotateX(half).rotateY(half);
  for(let i=0;i<=10;i++){
    const y=3.65+i*1.56,x=rail(y);
    mesh(p,hoop,white,x,y,0);
    rod(p,white,[x,y,-.41],[x,y,-.22],.029,5);
    rod(p,white,[x,y,.41],[x,y,.22],.029,5);
  }
  for(const a of [-PI/5,0,PI/5]){
    const at=y=>[rail(y)+.408*Math.cos(a),y,.408*Math.sin(a)];
    rod(p,shadow,at(3.65),at(19.25),.024,5);
  }
}
export function waterTower(scene,map,limited=false){
  const p=group(scene,1.4,G,-77.2,-.008,'Sycamore water tower');
  p.scale.setScalar(.84);
  const white=mat(0xeff0e9,.64,.11),shadow=mat(0xb9c6c2,.55,.18),dark=metal(0x617778),accent=mat(0x168b8e,.51,.13);
  const profile=[[.01,15.52],[.8,15.57],[1.8,15.77],[3.0,16.16],[4.25,16.78],[5.26,17.59],
    [5.92,18.48],[6.22,19.26],[6.30,19.90],[6.30,25.32],[6.24,25.57],[6.0,25.78],
    [4.84,26.16],[.90,27.35],[.01,27.39]];
  const body=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),96,-PI,TAU);
  const uv=body.attributes.uv;
  for(let i=0;i<uv.count;i++){
    const y=body.attributes.position.getY(i);
    uv.setY(i,(y-15.4)/12);
  }
  mesh(p,body,tankPaint(limited));
  function rim(y,r,t,c){
    ring(p,c,0,y,0,r,t,88,t<.05?4:6).rotation.x=half;
  }
  rim(25.49,6.3,.118,accent);
  for(const y of [19.75,20.78,23.35,25.32])rim(y,6.31,y===19.75?.065:.017,white);
  cyl(p,accent,0,26.55,0,6.4,1.99,80,.61);
  // Raised standing seams radiate from the ventilator to the drip edge.
  const seam=mat(0x53aba6,.51,.13);
  for(let i=0;i<24;i++){
    const a=TAU*i/24,x=Math.sin(a),z=Math.cos(a);
    rod(p,seam,[x*.61,27.56,z*.61],[6.355*x,25.58,6.355*z],.034,5);
  }
  cyl(p,shadow,0,27.79,0,.62,.58,24);
  for(let j=0;j<5;j++)cyl(p,dark,0,27.60+j*.096,0,.631,.038,24);
  cyl(p,white,0,28.23,0,.82,.34,32,.14);
  rod(p,dark,[0,28.32,0],[0,30.6,0],.036);
  ball(p,0xf23924,0,30.59,0,.08,.12,.08);
  standpipe(p,white,shadow,dark,accent);
  for(let i=0;i<6;i++){
    const a=pt(i,0);
    cyl(p,0x998b77,a[0],.049,a[2],.771,.162,12,.734);
    cyl(p,0xc5b69e,a[0],.336,a[2],.694,.45,12,.62);
    cyl(p,dark,a[0],.57,a[2],.532,.105,16);
    cyl(p,accent,a[0],.704,a[2],.334,.18,12,.299);
    for(let j=0;j<6;j++){
      const t=TAU*j/6;
      cyl(p,shadow,a[0]+.425*Math.sin(t),.656,a[2]+.425*Math.cos(t),.048,.081,6);
    }
    rod(p,white,pt(i,.55),pt(i,17.54),.247,14,.202);
    for(const y of [1.4,8.77,16.2]){
      // The first diagonal used to pass through the pump house. Lift
      // this one bay over the ridge and keep the column footings fixed.
      const level=!i&&y===1.4?5:y;
      // Subdivide the lowest ties at roughly the support grid spacing.
      if(y===1.4)tube(p,shadow,[pt(i,level),pt(i+1,level)],.091,16,8);
      else rod(p,shadow,pt(i,level),pt(i+1,level),.091);
      rod(p,white,pt(i,y-.15),pt(i,y+.15),.284,12);
      rod(p,accent,pt(i,y-.171),pt(i,y-.114),.295,12);
      if(level!==y)for(const post of [i,i+1])rod(p,shadow,pt(post,level-.14),pt(post,level+.14),.29,12);
      if(y>10)continue;
      rod(p,dark,pt(i,level+.11),pt(i+1,y+7.24),.034);
      rod(p,dark,pt(i+1,level+.11),pt(i,y+7.24),.034);
    }
    rod(p,shadow,pt(i,15.06),pt(i,18.8,6.11),.088);
    rod(p,shadow,pt(i,14.81),pt(i,16.93,3.76),.089);
  }
  mesh(p,new T.RingGeometry(6.159,6.78,88).rotateX(-half),dark,0,19.713,0);
  rim(19.66,6.53,.17,shadow);
  rim(19.69,6.78,.064,white);
  for(let j=0;j<40;j++){
    const a=j*6/40;
    rod(p,white,pt(a,19.7,6.78),pt(a,20.73,6.78),.032);
    if(!(j%2))rod(p,shadow,pt(a,19.7,6.78),pt(a,18.68,5.97),.051);
  }
  ladder(p,pt,white,shadow,dark);
  pumpHouse(p);
  const tag=food(p,'tower');
  tag.blocks.push(map.disk(p,0,0,.86),map.rect(p,.77,3.765,6.17,8.335));
  for(let i=0;i<6;i++){
    const [x,,z]=pt(i,0);
    tag.blocks.push(map.disk(p,x,z,.69));
  }
  return batch(p);
}
