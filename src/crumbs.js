import {releaseCut} from './cut-lifetime.js';
import * as T from 'three/webgpu';
import {V,clamp,rng,TAU,fade} from './lib.js';
import {outward} from './earth-space.js';
import {releaseTime} from './gesture.js';
import {palette} from './recipes.js';
import {gatheredRadius} from './cradle.js';
import {wireIcing} from './wire-icing.js';
import {whiskCream} from './whisk-cream.js';
import {ladlePour} from './ladle-pour.js';

const axis=V();

// Sample the same material coordinates used by the cut, including
// the spiral filling inside a tyre or the trunk of a tree.
function creamAt(attr,i,rolled){
  const a=attr.uv.getX(i),b=attr.uv.getY(i);
  const layer=(rolled?Math.hypot(a,b)-Math.atan2(b,a+.0001)/TAU+.238:
    (attr.cakeRest||attr.position).getY(i)*a+b)+.06;
  return Math.abs(layer-Math.round(layer));
}

function pool(parent,n,geo,near=false,wet=false){
  const mat=new T.MeshStandardMaterial({roughness:wet?.27:.92,vertexColors:!wet});
  if(wet)mat.emissive.copy(palette('roll')[1]).multiplyScalar(.17);
  const draw=new T.InstancedMesh(geo,mat,n);
  draw.name=wet?'Drops of icing':'Cake crumbs';draw.frustumCulled=false;draw.receiveShadow=true;
  draw.instanceMatrix.setUsage(T.DynamicDrawUsage);
  draw.setColorAt(0,new T.Color(0xffffff));
  draw.count=0;parent.add(draw);
  const items=[];
  const item=new T.Object3D();
  function add(p,v,size,color,life,spin,aspect,surface=null){
    if(items.length>=n)items.shift();
    items.push({p,v,size,color,life,spin,aspect,surface,t:0,turn:0,dead:false,fresh:true});
  }
  function update(elapsed,floor,eye){
    if(!items.length){draw.count=0;return}
    const unit=near?eye.bodySize:1;
    const force=wet?9.81:9.81*Math.max(1,floor.bodySize*.71);
    let j=0;
    for(let i=items.length-1;i>=0;i--){
      const a=items[i],{p,v,life,size,aspect,spin}=a;
      // The frame that made the cut ends at the release point. Starting
      // there avoids an entire frame of lost motion at low frame rates.
      const dt=a.fresh?0:elapsed;
      a.fresh=false;
      a.t+=dt;
      if(a.t>=life){items.splice(i,1);continue}
      if(!a.dead){
        // Integrate a ballistic arc. A flake next to the cut can graze
        // the outside of the object before it drops to the street.
        outward(p,axis);
        p.addScaledVector(v,dt);
        v.addScaledVector(axis,-dt*force);p.addScaledVector(axis,-force*dt*dt*.5);
        if(a.surface){
          const {normal,point,span}=a.surface;
          if(a.t>.19||point.distanceToSquared(p)>span*span)a.surface=null;
          else{
            const d=p.dot(normal)-point.dot(normal),speed=v.dot(normal);
            if(d<size&&speed<0){
              if(!a.surface.open?.(p,d)){
                p.addScaledVector(normal,size-d);
                v.addScaledVector(normal,-1.38*speed).multiplyScalar(.77);
              }
              a.surface=null;
            }
          }
        }
        const ground=wet&&floor.outskirtsGrade&&Math.abs(p.x)>floor.halfX?floor.outskirtsGrade(p.x,p.z):
          near||Math.abs(p.x)>60||Math.abs(p.z)>90||p.y< -30?-Infinity:floor.floor(p.x,p.z);
        const y=ground+size*(wet?1:.8);
        if(p.y<y&&v.y<0){
          p.y=y;v.y*=-.286;v.x*=.59;v.z*=.59;
          if(wet||v.y<.39)a.dead=true;
        }
        a.turn=a.t;
      }
      // Integrate every flake in world space. A quick look to one side
      // leaves fallen crumbs behind, even if they started on the fork.
      item.position.copy(p);
      if(near){
        item.position.applyMatrix4(eye.matrixWorldInverse).divideScalar(unit);
        if(item.position.z>-.042||item.position.lengthSq()>.43)continue;
      }
      const angular=clamp(p.distanceTo(eye.position)*(near?.013:.029)/size,0,1);
      const f=size*angular*(1-fade(.65,1,a.t/life))/unit;
      if(wet){
        // Round in flight, then spread the same volume on impact.
        const stretch=a.dead?1-.77*fade(0,.042,a.t-a.turn):1+Math.min(.59,v.length()*.129);
        const wide=f/Math.sqrt(stretch);
        item.scale.set(wide,f*stretch,wide);
        item.quaternion.setFromUnitVectors(item.up,a.dead?item.up:axis.copy(v).normalize());
        if(a.dead)item.position.y+=f*stretch-size;
      }else{
        item.scale.set(f*aspect,f,f*.92);
        item.rotation.set(a.turn*spin,spin*.12,.61*a.turn*spin);
      }
      item.updateMatrix();draw.setMatrixAt(j,item.matrix);draw.setColorAt(j,a.color);j++;
    }
    if(j){draw.instanceMatrix.needsUpdate=true;draw.instanceColor.needsUpdate=true}
    draw.count=j;
  }
  return {add,update,draw,clear:()=>{items.length=draw.count=0}};
}
// Buttercream catches on the edges of the tines. Lay the flecks on the
// curved metal in fork space, so the last trace moves with the next reach.
function traces(stage,geometry,material,close,camera,options){
  const marks=new T.InstancedMesh(geometry,material,48);
  marks.name='Crumbs on the steel';marks.count=0;marks.frustumCulled=false;
  marks.setColorAt(0,new T.Color());marks.receiveShadow=true;
  marks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  stage.fork.add(marks);
  const nodes=[],spot=new T.Object3D(),previous=V(),current=V();
  let age=0;
  function deposit(bite,colors){
    clear();
    const item=stage.fork.item?.id;
    // Opening the two jaws clears both pads.
    if(item==='tongs')return;
    const rand=rng(4339+(bite.bit.tool?.seed||0));
    const wet=clamp(bite.reaction.tack,.76,1.29),bulk=Math.cbrt(bite.bit.amount);
    for(let tine=0;tine<4;tine++){
      const caught=bite.aim.locked;
      if(!caught[tine]||nodes.length&&rand()<.182)continue;
      const sample=stage.fork.rails[tine][rand.int(5,10)];
      const center=sample.x;
      const y=sample.y,side=rand()<.5?-1:1;
      const base=center+side*(1.48-y*.026);
      const n=clamp(Math.round(rand.range(3.8,7.4)*bulk*wet),2,9);
      for(let i=0;i<n;i++){
        const icing=i===0||rand()<.23;
        const length=i===0?rand.range(5.71,10.1)*wet*bulk:rand.range(.89,2.74);
        const x=(i?base:center)+rand.range(-1.08,1.12);
        const v=y+rand.range(-8.78,6.1);
        const contact=stage.metal(x,v);
        if(!contact)continue;
        const {height,pitch,roll}=contact;
        const s=i===0?rand.range(1.61,2.63):length*rand.range(.67,1.32);
        const c=colors[icing?1:0].clone().multiplyScalar(rand.range(.75,1.12));
        nodes.push({x,y:v,z:height+.04,pitch,roll,tilt:rand.range(-.16,.18),s,length,h:icing?s*.64:s,
          icing,c,life:rand.range(2.3,4.8)*wet});
      }
    }
    // A little of the loose sponge trails over the side of the steel.
    // The cream stays spread over it as the wrist turns back down.
    if(nodes.length>4&&!options.still){
      const grain=nodes.find(m=>!m.icing&&m.s>1.36);
      if(grain)grain.shed=rand.range(.33,.414)/bite.perks.tempo;
    }
  }
  function update(dt){
    if(!nodes.length)return;
    age+=dt;
    if(age>6.2){clear();return}
    let index=0;
    for(const m of nodes){
      if(m.gone)continue;
      if(age>=m.life){m.gone=true;continue}
      const k=1-fade(m.life*.53,m.life,age);
      spot.position.set(m.x,m.y,m.z);
      if(m.shed){
        const unit=camera.bodySize;
        current.copy(spot.position).applyMatrix4(stage.fork.matrixWorld).multiplyScalar(unit).applyMatrix4(camera.matrixWorld);
        if(age>=m.shed&&dt>0){
          const impulse=V().subVectors(current,previous).multiplyScalar(.61/dt).clampLength(0,.31*unit);
          close.add(current.clone(),impulse,m.s*stage.fork.scale.x*unit,m.c,.23,22,1.18);
          m.gone=true;
          continue;
        }
        previous.copy(current);
      }
      spot.rotation.set(m.pitch,m.roll,m.tilt);
      spot.scale.set(m.s*k,m.length*k,m.h*k);
      spot.updateMatrix();marks.setMatrixAt(index,spot.matrix);marks.setColorAt(index++,m.c);
    }
    if(!index){clear();return}
    marks.count=index;marks.instanceMatrix.needsUpdate=marks.instanceColor.needsUpdate=true;
  }
  function clear(){age=marks.count=nodes.length=0}
  return {clear,deposit,update};
}
// A cream thread needs two real ends, especially when a fence board
// falls or a cut removes a whole object. The matching surface is the
// inside face of this very cut in the remaining object.
function attach(bite,spot){
  const local=spot.local,probe=V();
  let distance=(.038*bite.bit.tool.r)**2;
  for(const root of bite.edges){
    const face=root.children.findLast(m=>m.material?.filling);
    if(!face)continue;
    const p=face.geometry.attributes.position;
    function test(i){
      const d=probe.fromBufferAttribute(p,i).distanceToSquared(local);
      if(d>=distance)return;
      distance=d;
      spot.base=probe.clone();
      spot.edge=face;
    }
    // Most bites use two copies of the same lining. Only disconnected
    // pieces need a search to find the vertex in a newly indexed face.
    if(spot.index<p.count)test(spot.index);
    if(!distance)break;
    for(let i=0;i<p.count&&distance;i++)test(i);
    if(!distance)break;
  }
  return !!spot.edge;
}
function pull(parent){
  const g=new T.BufferGeometry(),n=11,m=7,neckRing=4;
  const buf=new Float32Array(3*m*(n+1)),idx=[],link=[];
  g.setAttribute('position',new T.BufferAttribute(buf,3));
  // Keep the triangles across the neck last. On rupture the two
  // remaining ends can recoil without creating another mesh.
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const a=i*m+j,b=i*m+(j+1)%m;
    (i===neckRing?link:idx).push(a,b,a+m,b,b+m,a+m);
  }
  g.setIndex(idx.concat(link));
  const glaze=new T.MeshStandardMaterial({roughness:.27,side:T.DoubleSide});
  const o=new T.Mesh(g,glaze);o.visible=false;o.frustumCulled=false;parent.add(o);
  o.name='Buttercream';o.receiveShadow=true;
  g.attributes.position.setUsage(T.DynamicDrawUsage);
  const d=V(),side=V(),up=V(),vertical=V(),p=V(),v=V(),shift=V();
  function draw(a,b,thick,sag,c,tension=0,recoil=0,wire=null){
    const snap=wire?.snap;
    d.subVectors(b,a);
    if(snap){shift.subVectors(d,snap);d.copy(snap)}
    outward(a,vertical);
    side.crossVectors(d,vertical);
    if(side.lengthSq()<.0001*d.lengthSq())side.crossVectors(d,v.set(0,0,1));
    if(side.lengthSq()<.0001*d.lengthSq())side.crossVectors(d,v.set(1,0,0));
    side.normalize();up.crossVectors(side,d).normalize();
    o.position.copy(a);
    const waist=.56-.19*tension;
    g.setDrawRange(0,recoil?idx.length:g.index.count);
    for(let i=0;i<=n;i++){
      const u=i/n;
      const source=i<=neckRing;
      const reach=source?u*(1-recoil):u+(1-u)*recoil;
      p.copy(d).multiplyScalar(reach).addScaledVector(vertical,-Math.sin(reach*Math.PI)*sag);
      if(snap&&!source)p.add(shift);
      const base=1.26*(1-u)**6+1.04*u**5;
      const neck=1-.66*tension*Math.exp(-32*(u-waist)**2);
      const tip=source?i/neckRing:(n-i)/(n-neckRing-1);
      // The cream inside a cable gathers into a bead on each side
      // of its narrowest point just before the two ends pull apart.
      const bead=wire?.34*tension**2*Math.exp(-52*(tip-.78)**2):0;
      const r=thick*(base+neck*(.85-.49*tension)+bead)*(recoil?1-tip**5:1);
      for(let j=0;j<m;j++){
        const t=j*TAU/m,k=i*m+j;
        const radius=r*(1+.123*Math.sin(3*t+6*u)+.073*Math.cos(4*t-4*u));
        v.copy(p).addScaledVector(side,Math.cos(t)*radius).addScaledVector(up,Math.sin(t)*radius*.83).toArray(buf,k*3);
      }
    }
    g.attributes.position.needsUpdate=true;g.computeVertexNormals();glaze.color.copy(c);
    // A thin thread transmits some daylight even on its shaded side.
    glaze.emissive.copy(c).multiplyScalar(wire?.29:0);
    o.visible=true;
  }
  return {draw,o};
}
export function crumbs(scene,stage,map,camera,options){
  const r=rng(33092),geo=new T.IcosahedronGeometry(1,1);
  const pos=geo.attributes.position,tones=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const f=.83+.238*Math.sin(x*11.43+y*8.7+z*7.91)+.167*Math.sin(y*9.02-x*6.1);
    pos.setXYZ(i,x*f,y*f,z*f);
    const k=f*.61+r.range(.12,.54);tones.push(k,k*.956,k*.91);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(tones,3));geo.computeVertexNormals();
  const body=pool(scene,128,geo),close=pool(stage.scene,16,geo,true);
  const drops=pool(scene,12,new T.SphereGeometry(1,9,6),false,true);
  const strands=[pull(scene),pull(scene)];
  const pour=ladlePour(stage,camera),coating=whiskCream(stage);
  const residue=traces(stage,geo,close.draw.material,close,camera,options);
  const shade=(colors,i)=>colors[i%5===2?1:i%7===0?2:0].clone().multiplyScalar(r.range(.76,1.33));
  // A chip separated from the rim still has the original colored shell,
  // sponge and filling. Spin it about its own center, independent of the
  // fork, and dispose of it on the ground or immediately on undo.
  const falling=[];
  function dropPieces(bite,frame){
    const chunks=bite.loose;
    if(!chunks?.length)return;
    const roll=rng((bite.bit.tool?.seed||0)+3741);
    for(const chunk of chunks){
      const {root,center,size}=chunk;
      const pivot=new T.Group();
      pivot.name='Loose cake';pivot.position.copy(center).applyMatrix4(frame);
      pivot.quaternion.copy(bite.state.rotation);pivot.scale.copy(bite.state.scale);
      root.position.copy(center).negate();pivot.add(root);scene.add(pivot);
      const velocity=V(roll.range(-.055,.055),roll.range(-.043,.065),roll.range(-.055,.055));
      if(camera.footing)velocity.applyQuaternion(camera.footing.frame);
      velocity.addScaledVector(bite.normal,roll.range(.135,.241));
      const axis=V(roll()-.5,roll()-.5,roll()-.5).normalize();
      const debris={pivot,root,velocity,axis,t:0,scale:pivot.scale.clone(),rate:roll.range(4,14),
        radius:.29*size.length()*frame.getMaxScaleOnAxis()};
      // Tall landmarks land on their own stumps, often well outside the
      // street or below its elevation. Keep the full size until impact.
      if(chunk.landing!=null){
        debris.structure=chunk;
        debris.rate=roll.range(.19,.41);
        debris.radius=.5*size.y;
        velocity.multiplyScalar(Math.min(5,Math.max(1,size.y*.25)));
      }
      falling.push(debris);
    }
  }
  function free(i){
    const {pivot,root}=falling[i];pivot.removeFromParent();
    for(const mesh of root.children)releaseCut(mesh);
    // Undo retains the cancellation flag, not a second copy of the
    // fallen landmark and all its transferred paint buffers.
    if(falling[i].structure){root.clear();pivot.remove(root)}
    falling.splice(i,1);
  }
  function fall(dt){
    for(let i=falling.length-1;i>=0;i--){
      const f=falling[i],{pivot,velocity:v}=f,p=pivot.position;
      f.t+=dt;
      const building=f.structure;
      if(building?.cancelled||f.t>(building?(f.impact??Infinity)+1.45:1.42)){free(i);continue}
      p.addScaledVector(v,dt);
      outward(p,axis);
      v.addScaledVector(axis,-dt*9.81);p.addScaledVector(axis,-4.905*dt*dt);
      if(building||Math.abs(p.x)<60&&Math.abs(p.z)<90&&p.y> -30){
        const y=(building?building.landing:map.floor(p.x,p.z))+f.radius;
        if(p.y<=y&&v.y<0){
          f.impact??=f.t;
          p.y=y;v.y*=-.23;v.x*=.52;v.z*=.52;f.rate*=.43;
        }
      }
      pivot.rotateOnAxis(f.axis,f.rate*dt);
      const fadeAt=building?(f.impact??Infinity)+.95:.92;
      if(f.t>fadeAt)pivot.scale.copy(f.scale).multiplyScalar(1-fade(fadeAt,fadeAt+.5,f.t));
    }
  }
  // A few flecks shear out around the points before the whole mouthful
  // comes free. Follow each curved edge back to where it actually
  // crosses the surface. Tines that haven't touched it shed nothing.
  function pierce(bite){
    if(options.still)return;
    const {body:unit,point,normal}=bite;
    const colors=palette(bite.cell?.key||bite.result?.bit?.key||bite.bit?.key||'vanilla');
    const q=rng(bite.seed^75493),j=bite.reaction;
    const v=V(),prev=V(),frame=camera.matrixWorld.clone().scale(V().setScalar(unit)).multiply(stage.handle.matrixWorld);
    const side=V().crossVectors(bite.up,normal).normalize();
    const surface=bite.surface={normal,point,span:unit*Math.min(.11,bite.radius*2)};
    for(const [i,path] of stage.tracks.entries()){
      let d=Infinity;
      for(let k=path.length-1;k>=0;k--){
        v.copy(path[k]).applyMatrix4(frame);
        const height=normal.dot(v)-normal.dot(point);
        if(d<=0&&height>0){
          v.lerpVectors(prev,v,d/(d-height));
          d=0;break;
        }
        d=height;prev.copy(v);
      }
      if(d>0)continue;
      const size=unit*q.range(.00082,.00184)*(j.exposed?.85:1);
      v.addScaledVector(normal,-d+size*.84);
      const velocity=normal.clone().multiplyScalar((.129+.132*q())*j.resistance)
        .addScaledVector(side,(i<2?-1:1)*q.range(.095,.223))
        .addScaledVector(bite.up,q.range(-.09,.124)).multiplyScalar(unit);
      body.add(v.clone(),velocity,size,shade(colors,i),q.range(.65,1.16),q.range(-22,22),q.range(.68,1.24),surface);
    }
  }
  function breakOff(bite){
    residue.clear();
    const {bit,point,state}=bite,colors=palette(bit.key);
    const mass=clamp(bit.amount,.23,1.29);
    const unit=bite.body||1;
    // Recorded volume is in cm³, while the edge and scene are in metres.
    const span=Math.min(gatheredRadius(bite.radius,bite.reaction?.id)*unit,Math.cbrt(bit.volume/1.74e6));
    bite.fleck=clamp(span/unit,.009,.063)*unit;
    const scale=bite.fleck/.0445;
    const n=options.still?0:Math.round(2+mass*2);
    const fixed=new T.Matrix4().compose(state.position,state.rotation,state.scale);
    // Once the cut opens there is no longer a surface under the
    // middle of it. This applies to flecks from the piercing step too.
    if(bite.cell||!bite.edges?.length){
      if(bite.surface)bite.surface.span=0;
      bite.surface=null;
    }else if(!options.still){
      const back=fixed.clone().invert(),hit=V(),{normal}=bite;
      const surface=bite.surface??={normal,point};
      surface.span=bite.fleck*2.72;
      if(bit.tool?.distance)surface.open=(p,d)=>{
        hit.copy(p).addScaledVector(normal,-d).applyMatrix4(back);
        return bit.tool.distance(hit.x,hit.y,hit.z)<0;
      };
    }
    dropPieces(bite,fixed);
    if(!options.still&&bite.wireEnds)bite.wireCream=wireIcing(bite,creamAt);
    const crust=[],bands=[];
    // Save points from the real fracture surface, before spring forces
    // change it. Use the same layer coordinates as the cream shader.
    const cut=bit.root.children.filter(m=>m.material.filling).at(-1);
    if(cut&&bit.tool&&!options.still){
      const attr=cut.geometry.attributes;
      const {n,w,h,o,r:radius}=bit.tool;
      const v=V(),q=V(),rolled=cut.material.recipe==='roll',relative=V();
      const view=new T.Matrix3().setFromMatrix4(camera.matrixWorldInverse.clone().multiply(fixed));
      bite.shedFace={attr,rolled};
      for(let i=0;i<attr.position.count;i+=2){
        v.fromBufferAttribute(attr.cakeRest||attr.position,i);
        q.copy(v).sub(o).divideScalar(radius);
        const depth=-q.dot(n),x=q.dot(w),y=q.dot(h);
        if(depth<-.06||depth>1.07)continue;
        if(depth<.31&&x*x+y*y>.238)crust.push(i);
        if(depth<.024||depth>.67||attr.glaze?.getW(i)>.3||bite.last)continue;
        if(creamAt(attr,i,rolled)>.073)continue;
        relative.copy(q).applyMatrix3(view).normalize();
        bands.push({x:relative.x,y:relative.y,z:relative.z,index:i,depth});
      }
      const vertex=index=>({index,attr:attr.position,source:V().fromBufferAttribute(attr.cakeRest||attr.position,index).applyMatrix4(fixed)});
      if(bands.length>4&&bite.edges?.length&&bite.radius<=.154){
        const stick=bite.reaction.tack,pulls=[];
        const count=mass*stick<.67?1:2;
        const seed=rng(bite.seed^982);
        // Prefer the trailing lip where the cream is still in contact.
        // Wide bites can pull a second, shorter ribbon on the other side.
        for(let k=0;k<count;k++){
          let best=-Infinity,index;
          for(const a of bands){
            const d=(k?.82:-.69)*a.x-.81*a.y+.47*a.z-.49*a.depth+.22*seed();
            if(d>best){best=d;index=a.index}
          }
          const grip=vertex(index);
          grip.local=V().fromBufferAttribute(attr.cakeRest||attr.position,index);
          if(pulls.length&&grip.local.distanceTo(pulls[0].local)<radius*.45)continue;
          if(!attach(bite,grip))continue;
          grip.length=(k?seed.range(.64,.85):seed.range(1.01,1.21))*stick;
          grip.broken=false;
          pulls.push(grip);
        }
        if(pulls.length)bite.pull=pulls;
      }
      if(crust.length){
        bite.rim=Array.from({length:12},(_,i)=>{
          const index=crust[Math.floor(crust.length*(i+r())/12)];
          return vertex(index);
        });
      }
    }
    // A few fine crumbs trickle out at penetration. Larger fragments
    // stay caught in the ragged edge until the last of the filling gives.
    for(let i=0;i<n;i++){
      const edge=bite.rim?.[i];
      const p=(edge?.source||point).clone().addScaledVector(bite.normal,.0017*scale);
      const v=V(r.range(-.109,.109),r.range(.047,.186),r.range(-.117,.117));
      if(camera.footing)v.applyQuaternion(camera.footing.frame);
      v.addScaledVector(bite.normal,r.range(.168,.281)).multiplyScalar(unit);
      body.add(p,v,(.00094+.00109*r()**2)*scale,shade(colors,i),r.range(.7,1.84),r.range(-22,22),r.range(.68,1.38),bite.surface);
    }
  }
  function separate(bite,colors){
    const count=Math.round(2+3*clamp(bite.bit.amount,.19,1.2));
    const localToWorld=camera.matrixWorld.clone().scale(V().setScalar(bite.body||1)).multiply(bite.bit.root.matrixWorld);
    const unit=bite.body||1,side=V();
    for(let i=0;i<count;i++){
      const rim=bite.rim?.[(i*5+3)%12];
      const p=rim?V().fromBufferAttribute(rim.attr,rim.index).applyMatrix4(localToWorld)
        :bite.point.clone().lerp(bite.center,r()*.45);
      const velocity=V(r.range(-.179,.179),r.range(-.126,.189),r.range(-.151,.151));
      if(camera.footing)velocity.applyQuaternion(camera.footing.frame);
      if(rim){
        // A quick turn between frames can carry the utensil well past
        // the break. In that case the crumbs fall directly from the cut.
        side.subVectors(p,rim.source).multiplyScalar(1/unit);
        const blend=r.range(.05,.51);
        if(side.lengthSq()>Math.max(.082,bite.radius*1.85)**2)p.copy(rim.source);
        else{
          velocity.addScaledVector(side.clampLength(0,.039),6.17);
          p.lerp(rim.source,blend);
        }
      }
      velocity.addScaledVector(bite.normal,r.range(.089,.225)).multiplyScalar(unit);
      const size=r.range(.034,.081)*bite.fleck;
      body.add(p,velocity,size,shade(colors,i),r.range(.81,1.99),r.range(-26,28),r.range(.73,1.46),bite.surface);
    }
  }
  // A rough crumb catches for a moment, then the turn of the wrist
  // shakes it off. Pick an exposed point on the *moving* torn face.
  // The drop inherits the motion of that point before gravity takes it.
  const carried=new T.Matrix4(),last=new T.Matrix4(),sample=V(),motion=V();
  function shed(bite,colors,dt,taste){
    const {attr,rolled}=bite.shedFace;
    const {position}=attr,m=bite.bit.root.matrixWorld;
    const side=(bite.seed&4?-1:1)*(taste?-1:1);
    const v=V(),point=V(),unit=bite.body;
    let best=-Infinity,index=-1;
    const stride=Math.max(1,Math.ceil(position.count/214));
    for(let i=0;i<position.count;i+=stride){
      if(attr.glaze?.getW(i)>.27)continue;
      v.fromBufferAttribute(position,i).applyMatrix4(m);
      if(v.z>-.087)continue;
      const score=-v.y+.52*side*v.x+.51*v.z;
      if(score>best){best=score;index=i}
    }
    if(index<0)return;
    sample.fromBufferAttribute(position,index);
    point.copy(sample).applyMatrix4(carried);
    motion.copy(sample).applyMatrix4(last).sub(point).multiplyScalar(-.82/dt).clampLength(0,.57*unit);
    const cream=creamAt(attr,index,rolled)<.08;
    const count=1+Number(bite.bit.amount>(taste?.74:.46));
    for(let i=0;i<count;i++){
      const size=bite.fleck*(i?.019:taste?.026:.052);
      const velocity=V(side*r.range(.067,.129),r.range(-.084,.013),-r.range(.039,.123))
          .applyQuaternion(camera.quaternion).multiplyScalar(unit).add(motion);
      const color=colors[cream?1:0].clone().multiplyScalar(r.range(.85,1.37));
      close.add(point.clone(),velocity,size,color,taste?.19:.29,r.range(-27,27),r.range(.86,1.32));
    }
  }
  function finish(bite){
    residue.deposit(bite,palette(bite.bit.key));
  }
  function update(dt,bite){
    fall(dt);
    pour.update(options.still?null:bite);
    coating.update(bite);
    for(const s of strands)s.o.visible=false;
    if(!options.still&&bite?.aim&&!bite.paid){
      const age=bite.age-bite.sliceTime;
      const colors=palette(bite.bit.key);
      if(age<.31&&bite.wireCream&&stage.mass.visible)bite.wireCream(dt,age,camera,strands,drops,colors[1]);
      if(age<.24&&bite.pull&&stage.mass.visible){
        const R=bite.fleck;
        bite.bit.root.updateWorldMatrix(true,false);
        for(const [i,strand] of bite.pull.entries()){
          if(strand.broken&&strand.splitAt===undefined)continue;
          const {source,attr,index,length,edge}=strand;
          if(!edge.parent?.parent){strand.broken=true;continue}
          edge.updateWorldMatrix(true,false);
          source.copy(strand.base).applyMatrix4(edge.matrixWorld);
          const p=V().fromBufferAttribute(attr,index).applyMatrix4(bite.bit.root.matrixWorld).multiplyScalar(bite.body||1).applyMatrix4(camera.matrixWorld);
          const distance=p.distanceTo(source),u=distance/(R*length);
          const thick=(i===0?.067:.044)*R;
          if(u>=1&&!strand.broken){
            strand.broken=true;
            if(!strand.stretched||u>=1.9)continue;
            strand.splitAt=age;
            // A drop comes off the thinning end, carrying some of the
            // motion of the layer and none of the next turn of the fork.
            if(i===0){
              const v=V().subVectors(p,source).multiplyScalar(3.9).clampLength(0,.29*bite.body);
              const drop=source.clone().lerp(p,.48/u);
              if(camera.footing)drop.addScaledVector(camera.footing.up,-.071*R);
              else drop.y-=.071*R;
              body.add(drop,v,R*.051,colors[1],.91,16,.87,bite.surface);
            }
          }
          if(strand.broken){
            const snap=(age-strand.splitAt)/.055;
            if(snap>=1||u>2.65||u<.74){strand.splitAt=undefined;continue}
            const recoil=1-.91*(1-snap)**2/Math.max(1,u);
            strands[i].draw(source,p,thick*(1-snap*snap),.096*R,colors[1],1,recoil);
          }else if(u>.071&&bite.reaction.torn>.18){
            strand.stretched=true;
            strands[i].draw(source,p,thick,.096*R*u,colors[1],u);
          }
        }
      }
      const strain=bite.strain||0;
      bite.peak=Math.max(bite.peak||0,strain);
      if(!bite.snapped&&(bite.reaction?.broken||age>releaseTime*1.8)){
        bite.snapped=true;
        separate(bite,colors);
      }
      if(bite.shedFace&&dt>0&&!bite.tastingCrumb){
        carried.copy(camera.matrixWorld).scale(sample.setScalar(bite.body)).multiply(bite.bit.root.matrixWorld);
        if(!bite.shed&&bite.snapped&&age>.295){
          bite.shed=true;
          if(bite.bit.amount>.29)shed(bite,colors,dt,false);
        }
        if(bite.leading>-.134){
          bite.tastingCrumb=true;
          shed(bite,colors,dt,true);
        }
        last.copy(carried);
      }
    }
    body.update(dt,map,camera);
    drops.update(dt,map,camera);
    residue.update(dt);close.update(dt,map,camera);
  }
  function warm(){
    pour.warm();
    for(const pool of [body,close,drops]){
      pool.draw.setMatrixAt(0,new T.Matrix4().makeTranslation(0,-500,0));
      pool.draw.count=1;
    }
    const a=V(0,-500,15),b=V(0,-501,15);
    strands[0].draw(a,b,.007,.01,new T.Color(0xffffff));
    return [body.draw,close.draw,drops.draw,strands[0].o];
  }
  return {warm,pierce,breakOff,update,finish,wipe:residue.clear,clear(){while(falling.length)free(falling.length-1);residue.clear();body.clear();close.clear();drops.clear();pour.clear();coating.clear();for(const s of strands)s.o.visible=false}};
}
