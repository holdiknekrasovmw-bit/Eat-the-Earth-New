import * as T from 'three/webgpu';
import {V,TAU,fade,clamp} from './lib.js';
import {outward} from './earth-space.js';
import {spongeOf} from './portions.js';
import {palette} from './recipes.js';

// The two low spots on the near side of the rolled lip. Use the actual
// casting, including the longer shank, and keep the anchors in steel space.
function lip(fork,x,y){
  const p=fork.children[0].geometry.attributes.position,s=fork.scale;
  let best=-Infinity,index=0;
  for(let i=0;i<p.count;i++){
    const d=x*s.x*p.getX(i)+y*s.y*p.getY(i)+.034*s.z*p.getZ(i);
    if(d>best){best=d;index=i}
  }
  return V().fromBufferAttribute(p,index);
}

// A short pour in the hand pass. Each strand has a rounded bead at its
// end. Once the neck pinches off, the bead follows its own world-space arc.
export function ladlePour(stage,camera){
  const lanes=[
    {x:-.73,y:.68,start:.185,split:.394,size:1},
    {x:-.99,y:.14,start:.275,split:.498,size:.76}
  ];
  const sides=12,rings=12,stride=(rings+1)*sides,parts=lanes.length*2;
  const g=new T.BufferGeometry(),idx=[];
  for(let k=0;k<parts;k++)for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){
    const a=k*stride+i*sides+j,b=a-j+(j+1)%sides;
    idx.push(a,b,a+sides,b,b+sides,a+sides);
  }
  g.setIndex(idx);
  const attr=()=>new T.BufferAttribute(new Float32Array(parts*stride*3),3).setUsage(T.DynamicDrawUsage);
  const pos=attr(),color=attr();
  g.setAttribute('position',pos);g.setAttribute('normal',attr());g.setAttribute('color',color);
  const draw=new T.Mesh(g,new T.MeshStandardMaterial({roughness:.21,vertexColors:true}));
  draw.name='Ladle drizzle';draw.visible=false;draw.frustumCulled=false;draw.receiveShadow=true;
  stage.scene.add(draw);
  const a=V(),p=V(),radial=V(),down=V(),axis=V(),across=V(),side=V(),v=V(),tip=V();
  const circle=Array.from({length:sides},(_,j)=>[Math.cos(j*TAU/sides),Math.sin(j*TAU/sides)]);
  let current=null,cursor=0;
  function ring(r){
    across.crossVectors(axis,side).normalize();
    for(let j=0;j<sides;j++){
      v.copy(p).addScaledVector(side,r*circle[j][0]).addScaledVector(across,r*circle[j][1]);
      pos.setXYZ(cursor++,v.x,v.y,v.z);
    }
  }
  function clear(){draw.visible=false;current=null}
  function update(bite){
    if(!bite?.aim||bite.paid||stage.fork.item?.id!=='tide')return clear();
    const age=bite.age-bite.sliceTime;
    if(age<lanes[0].start||age>.715)return clear();
    const {body,bit}=bite;
    if(current!==bite){
      current=bite;
      const [,cream,accent]=palette(bit.key),shade=new T.Color();
      // A vein of filling winds through the darker fruit or ganache.
      for(let i=0;i<=rings;i++)for(let j=0;j<sides;j++){
        const t=2*j*TAU/sides+.23*i;
        shade.copy(accent).lerp(cream,.09+.47*Math.max(0,Math.cos(t))**6);
        for(let k=0;k<parts;k++)color.setXYZ(k*stride+i*sides+j,shade.r,shade.g,shade.b);
      }
      color.needsUpdate=true;
      for(const f of lanes){
        f.lip??=lip(stage.fork,f.x,f.y);
        f.origin=null;f.last=null;
      }
    }
    cursor=0;
    const size=clamp(bite.fleck/(body*.055),.44,1)*(spongeOf(bit.key)==='blueberry'?1.18:1);
    outward(camera.position,down).negate().transformDirection(camera.matrixWorldInverse);
    for(const f of lanes){
      const time=age-f.split;
      if(age<=f.start||time>=.211)continue;
      const u=clamp((age-f.start)/(f.split-f.start),0,1),flow=fade(0,.47,u);
      const reach=size*f.size,r=.0069*reach*flow;
      a.copy(f.lip).applyMatrix4(stage.fork.matrixWorld);
      radial.set(f.x,f.y,-.56).normalize().applyQuaternion(stage.handle.quaternion);
      const run=.044*reach*u,fall=.036*reach*u*u;
      side.crossVectors(radial,down);
      if(side.lengthSq()<.0001)side.crossVectors(radial,v.set(1,0,0));
      side.normalize();
      // Gather over the rim, thin as the wrist lifts, then recoil.
      const recoil=1-fade(0,.072,time);
      if(recoil)for(let i=0;i<=rings;i++){
        const t=Math.max(0,i-1)/(rings-1),q=t*recoil;
        p.copy(a).addScaledVector(radial,run*q).addScaledVector(down,fall*q*q);
        if(!i)p.addScaledVector(radial,-.67*r*recoil);
        axis.copy(radial).multiplyScalar(run).addScaledVector(down,2*fall*q);
        const neck=.57-.46*fade(.64,1,u)*t;
        ring(i?r*recoil*(1.11*(1-t)**5+neck)*(1-t**9):0);
      }
      tip.copy(a).addScaledVector(radial,run).addScaledVector(down,fall);
      axis.copy(radial).multiplyScalar(run).addScaledVector(down,2*fall).normalize();
      if(!f.origin){
        v.copy(tip).multiplyScalar(body).applyMatrix4(camera.matrixWorld);
        if(time>=0){
          f.origin=v.clone();f.side=side.clone().transformDirection(camera.matrixWorld);
          f.gravity=outward(v).negate();
          f.velocity=axis.clone().transformDirection(camera.matrixWorld).multiplyScalar(.2*body);
          if(f.last&&age>f.age){
            // A slow frame can cross the break. Release from the crossing.
            v.sub(f.last).divideScalar(age-f.age).clampLength(0,.52*body);
            f.origin.addScaledVector(v,-time);f.velocity.add(v);
          }
        }else{
          (f.last??=V()).copy(v);f.age=age;
        }
      }
      if(f.origin){
        tip.copy(f.origin).addScaledVector(f.velocity,time).addScaledVector(f.gravity,4.905*body*time*time)
          .applyMatrix4(camera.matrixWorldInverse).divideScalar(body);
        if(tip.z>-.064)continue;
        axis.copy(f.velocity).addScaledVector(f.gravity,9.81*body*time).transformDirection(camera.matrixWorldInverse);
        side.copy(f.side).transformDirection(camera.matrixWorldInverse).projectOnPlane(axis).normalize();
      }
      const radius=r*(1-fade(.116,.211,time)),stretch=1+.38*fade(.47,1,u)*(1-fade(0,.07,time));
      for(let i=0;i<=rings;i++){
        const t=Math.PI*i/rings;
        p.copy(tip).addScaledVector(axis,-radius*stretch*Math.cos(t));
        ring(radius*Math.sin(t)/Math.sqrt(stretch));
      }
    }
    draw.visible=cursor>0;
    if(!cursor)return;
    g.setDrawRange(0,cursor/stride*rings*sides*6);
    pos.needsUpdate=true;g.computeVertexNormals();
  }
  return {update,clear,warm(){draw.visible=true}};
}
