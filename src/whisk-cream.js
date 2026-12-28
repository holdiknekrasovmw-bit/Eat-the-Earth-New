import * as T from 'three/webgpu';
import {V,TAU,Surface,fade,rng} from './lib.js';
import {pastry} from './recipes.js';
import {wirePoint} from './whisk.js';

// All the streaks, torn crumbs and drops share one hand-pass mesh.
// Keep a centreline under each ring so icing can build out of the
// steel, then be stripped towards the tip as the whisk leaves the lips.
function deposits(fork){
  const s=new Surface(),anchors=[],patches=[],rand=rng(4831);
  const p=V(),t=V(),a=V(),b=V(),q=V(),point=V();
  function streak(layer,at,length,radius,icing){
    const rings=length>10?18:8,sides=10;
    const phase=rand()*TAU;
    const first=s.pos.length/3;
    for(let i=0;i<=rings;i++){
      const u=i/rings,k=at+length*(u-.5);
      const angle=wirePoint(p,layer,k);
      wirePoint(q,layer,k-.01);wirePoint(t,layer,k+.01);
      t.sub(q).normalize();
      b.set(-Math.sin(angle),0,Math.cos(angle));
      a.crossVectors(b,t).normalize();b.crossVectors(t,a);
      const f=phase+u*TAU;
      const r=radius*Math.sin(Math.PI*u)**.48*(.84+.17*Math.sin(2*f)+.10*Math.sin(3*f));
      for(let j=0;j<sides;j++){
        const v=j*TAU/sides;
        const rough=icing?.08:.29;
        const h=r*(1+rough*Math.sin(3*v+f)+rough*rand.range(-.6,.6));
        point.copy(p).addScaledVector(a,h*(Math.cos(v)+.34*Math.cos(f)))
          .addScaledVector(b,h*(Math.sin(v)+.43*Math.sin(f+.6)));
        const index=s.vert(point.x,point.y,point.z,1,(icing?-.05:.355)-point.y*.01,rand.range(icing?.94:.69,1.07));
        anchors.push(p.x,p.y,p.z);
        const next=index-j+(j+1)%sides;
        if(i)s.quad(index-sides,next-sides,next,index);
      }
    }
    patches.push({first,last:s.pos.length/3,icing,at,phase});
  }
  for(let layer=0;layer<5;layer++)for(const side of [-1,1]){
    const at=side*rand.range(9,24);
    streak(layer,at,rand.range(15,31),rand.range(8,15),true);
    streak(layer,at+side*rand.range(-6,7),rand.range(6,11),rand.range(10,21),false);
    for(let j=0;j<3;j++)streak(layer,at+side*rand.range(8,20),rand.range(2,5),
      rand.range(5,10),rand()<.64);
  }
  const g=s.geometry(),{position,uv}=g.attributes;
  // Keep the grain in the wire's rest frame as the foam builds up.
  // Sample each streak through either filling or sponge. The roll uses
  // an angular UV instead of horizontal layers.
  const rest=position.clone();
  for(let i=0;i<rest.array.length;i++)rest.array[i]*=.01;
  g.setAttribute('cakeRest',rest);
  const layers=uv.clone(),spiral=uv.clone();
  for(const {first,last,icing} of patches){
    for(let i=first;i<last;i++)spiral.setXY(i,icing?.704:.183,0);
  }
  const draw=new T.Mesh(g,pastry('velvet',true));
  position.setUsage(T.DynamicDrawUsage);
  draw.name='Frosting on the Whisk';draw.frustumCulled=false;
  draw.receiveShadow=true;fork.add(draw);
  let last=null;
  return {draw,update(bite,wires){
    // The moving wire pivot is on the axle. Its extension is expressed
    // in metres, while this mesh uses the casting's local coordinates.
    draw.position.y=fork.extension/fork.scale.y;
    draw.quaternion.copy(wires.quaternion);
    const age=bite.age-bite.sliceTime,phase=(bite.seed%81)*.14;
    if(bite!==last){
      draw.material=pastry(bite.bit.key,true);
      const coords=bite.bit.key==='roll'?spiral:layers;
      if(uv.array[0]!==coords.array[0]){
        uv.copyArray(coords.array);uv.needsUpdate=true;
      }
      for(const patch of patches)patch.size=.88+.19*Math.sin(phase+patch.phase*3);
      last=bite;
    }
    let visible=false;
    for(const {first,last,size,at} of patches){
      const d=Math.abs(at)*.0025;
      const amount=fade(.067+d,.226+d,age)*(1-fade(.336-d,.464-d,bite.chew))*size;
      if(amount>.18)visible=true;
      for(let i=3*first;i<3*last;i++)position.array[i]=anchors[i]+(s.pos[i]-anchors[i])*amount;
    }
    position.needsUpdate=true;
    draw.visible=visible;
  },clear(){draw.visible=false;last=null}};
}

// Nothing is created at startup or for a genuinely tiny fragment.
export function whiskCream(stage){
  let coating;
  const clear=()=>coating?.clear();
  return {clear,update(bite){
    if(!bite?.cradle?.folds||!stage.hasFood||stage.fork.item.id!=='whisk')return clear();
    coating??=deposits(stage.fork);
    coating.update(bite,stage.fork.getObjectByName('Whisk wires'));
  }};
}
