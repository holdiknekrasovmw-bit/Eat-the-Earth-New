import {releaseCut} from './cut-lifetime.js';
// Original pavement, frosting and older cavities all follow the same cut.
// A nibble and a crater use the same tool in world coordinates.
import * as T from 'three/webgpu';
import {outward,center,R,B,radiusAt} from './earth-space.js';
import {section,streetShells,profileOf,cutShell,remainingSurface,edgeOf,prepareFooting} from './topography.js';
import {enclosed,previousSide} from './terrain-cut.js';
import {streetGrassCover as grassCover} from './verges.js';
import {nearStructures,releaseStructures} from './valley-support.js';
import {treeIndex,dropTrees} from './tree-support.js';

import {V,Surface,rng,clamp,TAU} from './lib.js';
import {parcels} from './plan.js';
import {groundPastry} from './recipes.js';
import {streetFlavor} from './filling-map.js';
import {resumeStroke} from './resume-stroke.js';
import {scoopRadius,layers as fillings,spongeOf} from './portions.js';
import {inValley,onBlock} from './cutlery.js';
import {planetServing,serving} from './serving.js';

import {split,disposePayload} from './scoop.js';
import {spoon,clearOf} from './tear.js';
import {crust,resetEdges,gather,surfaceAt,groundLining,liftSheet,maskLayer,streetSkin} from './crust.js';
import {unpack} from './transfer.js';

// Resolve the reward at the first contact with intact terrain. A wide cut
// can show multiple fillings but still saves one key, including in co-op.
export function landscapeFlavor(key,p,size){
  if(!(size>=fillings.cookies.size))return key;
  if(onBlock(p)){
    // The cross streets and park stay chocolate and matcha.
    if(Math.abs(p.z)<40){
      if(key==='cocoa')return 'cookies';
      if(key==='matcha'&&size>=fillings.pistachio.size)return 'pistachio';
    }
    return key;
  }
  if(key==='vanilla'&&size>=fillings.coconut.size)return 'coconut';
  if(key==='forest'&&size>=fillings.tiramisu.size)return 'tiramisu';
  if(key==='blueberry'&&size>=fillings.lime.size)
    return size>=fillings.ube.size&&!inValley(p)?'ube':'lime';
  if((key==='matcha'||key==='lemon')&&size>=fillings.carrot.size&&inValley(p))return 'carrot';
  if(key==='matcha'&&size>=fillings.neapolitan.size)return 'neapolitan';
  return key;
}
function groundType(x,z){
  if(Math.abs(z)>50.6)return Math.abs(z)<54.4?'vanilla':'matcha';
  if(Math.abs(x)<4||Math.abs(z)>=40)return 'cocoa';
  const q=parcels[(x>0?0:4)+clamp(Math.floor((40-z)/20),0,3)];
  const u=(z-q.center)*q.side*(q.mirror?-1:1),v=16.2-Math.abs(x);
  if(v>=8.25&&v<=9.85||v<=8.25&&u>=-3&&u<=-1.4
     ||u>=3.3&&u<=7.9)return 'vanilla';
  return 'matcha';
}
function sprigs(parent,tool,prior,surface){
  const s=new Surface(),rand=rng(tool.seed+3709),{o,r}=tool;
  for(let i=0;i<81;i++){
    const x=o.x+rand.range(-r,r),z=o.z+rand.range(-r,r);
    const y=surface(x,z)-.003;
    if(tool.distance(x,y,z)>-.003||prior.some(t=>t.distance(x,y,z)<.004))continue;
    const h=rand.range(.002,.011),a=rand()*TAU,u=Math.cos(a)*.00083,v=Math.sin(a)*.00083;
    const color=new T.Color(rand.pick([0x77a238,0x9bb949,0x4b7a2c,0x538629]));
    const k=s.vert(x-u,y,z-v,0,0,color);
    s.vert(x+u,y,z+v,0,0,color);
    s.vert(x+v*2,y+h,z-u*2.55,0,0,color.clone().multiplyScalar(1.38));
    s.tri(k,k+1,k+2);
  }
  if(s.idx.length)s.finish(parent,grassTips,false,true);
}
const grassTips=new T.MeshLambertMaterial({color:0xffffff,vertexColors:true,side:T.DoubleSide});

// Reject only geometry behind the part of Earth no bite has touched.
// Every sight line to the patch crosses the same fraction of the way
// from eye to target. At that fraction the patch spans at most t*r.
export function behindCake(eye,sphere,core){
  const p=sphere.center,a=eye.x,b=eye.y+B,c=eye.z;
  const x=p.x-eye.x,y=p.y-eye.y,z=p.z-eye.z;
  const length=x*x+y*y+z*z,projection=-(x*a+y*b+z*c);
  if(projection<=0||projection>=length)return false;
  const t=projection/length,limit=core-t*sphere.radius;
  return limit>0&&(a+t*x)**2+(b+t*y)**2+(c+t*z)**2<limit*limit;
}

// Successive forkfuls usually follow a short stretch of the same path.
// Keep that ordering for edge joins and ties. Bounds are conservative
// across trimming and retirement, so undo only has to remove the tail.
export function cutIndex(){
  const blocks=[];
  function add(c){
    let block=blocks.at(-1);
    if(!block||block.items.length===32){
      block={bounds:new T.Box3(),items:[]};
      blocks.push(block);
    }
    block.items.push(c);block.bounds.union(c.bounds);
  }
  function pop(){
    const block=blocks.at(-1);
    block.items.pop();
    if(!block.items.length)blocks.pop();
    else{
      block.bounds.makeEmpty();
      for(const c of block.items)block.bounds.union(c.bounds);
    }
  }
  function* along(ray){
    for(const b of blocks){
      if(!ray.intersectsBox(b.bounds))continue;
      for(const c of b.items){
        const p=c.patch;
        if(p?.children.length&&ray.intersectsBox(p.cutBounds))yield p;
      }
    }
  }
  return {blocks,add,pop,along,clear(){blocks.length=0}};
}

// The underlay is a single very large box in the uncut scene. Only its
// upper face can ever be visible. Subdivide it so a tiny fork need not
// bisect the full width of the world to find the edge of a bite.
export function underlay(o){
  const g=o.geometry;
  if(g.type==='PlaneGeometry')return;
  if(!g.boundingBox)g.computeBoundingBox();
  const dims=g.boundingBox.getSize(V());
  const center=g.boundingBox.getCenter(V());
  const nx=Math.ceil(Math.abs(dims.x*o.scale.x)/3.5);
  const nz=Math.ceil(Math.abs(dims.z*o.scale.z)/3.5);
  const surface=new T.PlaneGeometry(dims.x,dims.z,nx,nz);
  surface.rotateX(-Math.PI/2);
  surface.translate(center.x,g.boundingBox.max.y,center.z);
  o.geometry=surface;
}

export function edibleGround({scene,map,world,tags}){
  const {halfX,halfZ,base}=map;
  const {geo,keyAt}=world;
  const shells=[],solids=[],objects=[];
  const town=new T.Box3(V(-halfX,-.52,-halfZ),V(halfX,.45,halfZ));
  const nearbyShells=streetShells(shells,town);
  const district=new T.Box3(V(-halfX-5,-1,-halfZ-5),V(halfX+5,32,halfZ+5));
  map.groundBottom=-6;
  const textures={},cells=new Set(),targets=[],layers=[],blades=[],wear=[];
  let revision=0;
  const index=cutIndex();
  const root=new T.Group();root.name='Excavations';root.matrixAutoUpdate=false;scene.add(root);
  // Every cut has its place worked out when it is made, and never moves.
  // Don't ask thousands of them again in each frame.
  root.updateMatrixWorld=function(force){
    if(force||this.matrixWorldNeedsUpdate)T.Group.prototype.updateMatrixWorld.call(this,force);
  };
  const untouched=R-500;
  let core=untouched;
  function prepareView(eye){
    const occluder=radiusAt(eye)>core?core:0;
    for(const patch of root.children){
      patch.visible=patch.children.length>0&&(!occluder||!behindCake(eye,patch.extent,occluder));
    }
  }
  scene.updateMatrixWorld(true);
  scene.traverse(o=>{
    if(!o.isMesh||o.name==='August afternoon'||o.isSkinnedMesh)return;
    if(o.earthLayer){
      o.groundKey='auto';
      targets.push(o);shells.push(section(o));
      if(o.earthLayer!=='detail')solids.push(o);
      return;
    }
    if(o.regions){
      if(!o.isInstancedMesh&&!o.regions[0].tag.live)objects.push(section(o));
      return;
    }
    let key=null;
    if(o.name==='Road surface'||o.name==='Road paint')key='cocoa';
    if(o.name==='Matcha turf')key='matcha';
    if(o.name==='Lemon paving')key='vanilla';
    if(o.name==='Bay water')key='blueberry';
    if(key&&(!textures[key]||o.parent.name.endsWith('Sycamore Ln')))textures[key]=o.material;
    if(o.name==='Park path')key='caramel';
    if(o.name==='Fringe grass'||o.name==='Cut lawn')key='matcha';
    if(o.name==='Subgrade')underlay(o);
    const g=o.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    const box=g.boundingBox.clone().applyMatrix4(o.matrixWorld);
    const low=box.max.y<.294&&box.min.y>-.5;
    if(!(key||low)||!g.index)return;
    const old=o.material;
    const grass=o.name==='Cut lawn'||o.name==='Fringe grass';
    if(o.isInstancedMesh){if(grass){o.groundKey=key;blades.push(o)}return}
    // Translucent tyre marks share the paving's footprint. Clip their
    // paint along with every bite, but never aim at the clear rectangle.
    if(o.name==='Surface wear'){
      wear.push({o,box,mat:old,decoration:true,overlay:true,original:g});
      return;
    }
    if(old.transparent&&!old.depthWrite&&o.name!=='Road paint')return;
    o.groundKey=key||'auto';
    if(!grass&&o.name!=='Road paint')targets.push(o);
    const decoration=o.name==='Fallen leaves'||old.polygonOffset;
    const edge=!decoration&&!grass&&box.max.y-box.min.y>.085;
    if(edge)o.edge=true;
    layers.push({o,box,mat:old,blades:grass,decoration,original:g,edge,backing:o.name==='Subgrade'});
  });
  [...layers,...shells,...objects,...wear].forEach((f,i)=>{f.order=i});
  const forest=treeIndex(objects,shells);
  layers.push(...wear);
  const grass=grassCover(blades,base);
  const valid=(x,z)=>Math.abs(x)<=halfX&&Math.abs(z)<=halfZ;
  // Floor and physics query a sparse set of exact columns. Index brushes,
  // not occupied pixels, so the number and size of other digs are immaterial.
  const byPatch=new Map(),floors=new Map(),profiles=new Map();
  const stride=4;
  const spatial=(x,z)=>Math.floor(x/stride)*4096+Math.floor(z/stride);
  function register(tool){
    const {min,max}=tool.box,entries=[];
    if(!tool.box.intersectsBox(town)||clearOf(tool,town))return ()=>{};
    for(let i=Math.floor(Math.max(-halfX,min.x)/stride);i<=Math.floor(Math.min(halfX,max.x)/stride);i++){
      for(let j=Math.floor(Math.max(-halfZ,min.z)/stride);j<=Math.floor(Math.min(halfZ,max.z)/stride);j++){
        const key=i*4096+j;
        if(!byPatch.has(key))byPatch.set(key,[]);
        const list=byPatch.get(key);
        list.push(tool);entries.push(list);
      }
    }
    const restoreGrass=grass.cut(tool);
    floors.clear();
    return ()=>{
      for(const list of entries)list.pop();
      restoreGrass();floors.clear();
    };
  }
  // Use one copy of the uncut topography per visited patch. The worker
  // and the feet interpolate the very same original paving triangles.
  function initialHeight(x,z){
    const k=spatial(x,z);
    if(!profiles.has(k)){
      const a=Math.floor(x/stride)*stride,b=Math.floor(z/stride)*stride;
      const box=new T.Box3(V(a,-.51,b),V(a+stride,-.5,b+stride));
      profiles.set(k,surfaceAt(gather(layers,{box}).triangles));
    }
    return profiles.get(k)(x,z);
  }
  function drop(x,z){
    if(!valid(x,z))return 0;
    const cuts=byPatch.get(spatial(x,z));
    if(!cuts?.length)return 0;
    const id=Math.floor(x*1600)*1048576+Math.floor(z*1600);
    const cached=floors.get(id);
    if(cached&&cached.x===x&&cached.z===z)return cached.depth;
    const original=base(x,z);
    let y,depth=0;
    // A later bite may expose a void under an older overhang. Descend
    // through every connected interval, regardless of the order of cuts.
    for(let pass=0;pass<cuts.length;pass++){
      let changed=false;
      for(const tool of cuts){
        const {min,max}=tool.box;
        if(x<min.x||x>max.x||z<min.z||z>max.z)continue;
        y??=initialHeight(x,z);
        if(y>max.y||y<=min.y||tool.distance(x,y,z)>=0)continue;
        let high=y,low=min.y;
        for(let k=0;k<11;k++){
          const mid=(low+high)*.5;
          if(tool.distance(x,mid,z)<0)high=mid;else low=mid;
        }
        if(low<y-.00035){
          y=low;
          depth=Math.max(.0005,original-y);
          changed=true;
        }
      }
      if(!changed)break;
    }
    if(floors.size>=65536)floors.clear();
    floors.set(id,{x,z,depth});
    return depth;
  }
  map.drop=drop;
  function choose(x,z,key,point){
    const y=point?.y??base(x,z)-drop(x,z);
    return {key:key||(valid(x,z)&&Math.abs(y)<1?groundType(x,z):geo.flavor(V(x,y,z),keyAt)),x,y,z};
  }
  function hit(h,size=1){
    const {object:o,point:p}=h;
    if(o.grassTrim)return null;
    let key=o.groundKey;
    if(key==='auto')key=null;
    if(o.tile){
      key=radiusAt(p)<R*.57?'velvet':radiusAt(p)<R*.91?'birthday':
        streetFlavor(o.tile.key,o.material?.streetTier,p);
    }
    const landmark=o.landmarks?.find(q=>3*h.faceIndex>=q.start&&3*h.faceIndex<q.end)?.tag;
    if(landmark)key=landmark.flavor;
    const cell=choose(p.x,p.z,key,p);
    if(landmark)cell.landmark=landmark;
    else if(!o.tile)cell.key=landscapeFlavor(cell.key,p,size);
    if(o.earthLayer||o.tile||o.edge){
      const n=h.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(o.matrixWorld));
      if(o.earthLayer||o.tile||Math.abs(n.y)<.72)cell.entry=n;
    }
    return cell;
  }
  let landscapeVersion=0;
  function plan({x,y,z,key,entry},seed=937,up=V(0,0,-1),stroke={},defer=false,reuse=null,prediction,pending){
    const r=scoopRadius*(stroke.biteScale||1),p=V(x,y,z);
    const nearby=[];
    if(!stroke.links)for(const block of index.blocks){
      if(block.bounds.distanceToPoint(p)>=4*r)continue;
      for(const c of block.items)if(c.patch&&c.tool.o.distanceToSquared(p)<16*r*r)nearby.push(c.tool);
    }
    const tool=reuse||spoon(p,entry||outward(p),up,r,seed,true,1,
      {...stroke,unit:stroke.body||1},key,stroke.links,nearby);
    const previous=[],older=[];
    let touches=0;
    for(const block of index.blocks){
      if(!block.bounds.intersectsBox(tool.box))continue;
      for(const c of block.items){
        // Both bounds include the whole brush. Disjoint boxes cannot
        // contribute an old lining or an overlap in the volume sum.
        if(!c.patch||!c.bounds.intersectsBox(tool.box))continue;
        touches++;
        if(clearOf(tool,c.bounds))continue;
        if(c.tool.o.distanceToSquared(tool.o)<(tool.max+c.tool.max)**2)older.push(c.tool);
        previous.push(c);
      }
    }
    // Most late samples hit a nearby cavity. Test that space first.
    if(older.length>14)older.sort((a,b)=>(a.o.distanceTo(tool.o)-a.r)-(b.o.distanceTo(tool.o)-b.r));
    const step=.028*(stroke.biteScale||1);
    const covers=box=>tool.box.intersectsBox(box)&&(tool.r<=1040||!clearOf(tool,box));
    const outer=(stroke.closed?shells:nearbyShells(tool)).filter(f=>covers(f.box));
    const props=tool.r>.94&&covers(district)?objects.filter(f=>covers(f.box)):[];
    tool.params[7].compound=!stroke.surfaceOnly&&r>.94&&(props.some(f=>f.o.visible)||outer.some(f=>f.o.visible&&(f.kind==='detail'||f.kind==='terrain'))||
      touches>=4||r>1040);
    let roof=props;
    if(props.length&&r<=1040){
      const column=tool.box.clone();column.max.y=40;
      roof=objects.filter(f=>f.box.intersectsBox(column));
    }
    const sample=tool.box.clone();sample.min.y=-Infinity;sample.max.y=Infinity;
    const street=covers(town)?layers.filter(f=>f.box.intersectsBox(sample)):[];
    const structures=nearStructures(outer,tool);
    const trees=forest.affected(tool,older);
    if(defer&&tool.params[7].compound){
      return {tool,previous,older,step,outer,props,roof,street,structures,trees,rigs:api.physics?.rigs,waiting:true};
    }
    const {triangles,surfaces}=gather(street,tool);
    // Ground profiles project the original terrain, ignoring the draw mask.
    // Only a fallen tree or structure changes that projection. Never reuse
    // the profile of a movable body, or across a change in overlap status.
    const continuing=!!pending||older.length>0;
    const stable=prediction?.tool===tool&&prediction.landscapeVersion===landscapeVersion&&
      !roof.length&&prediction.continuing===continuing;
    const profile=stable?prediction.profile:profileOf(tool,outer,roof,continuing);
    return {tool,previous,older,triangles,surfaces,step,outer,props,profile,structures,trees,
      landscapeVersion:roof.length?null:landscapeVersion,continuing};
  }
  function attach(m,tile,sheet){
    m.castShadow=m.receiveShadow=true;
    if(sheet){
      m.sheet=sheet;m.groundKey=sheet.o.groundKey;
      m.edge=sheet.edge;m.grassTrim=sheet.blades;
      m.earthLayer=sheet.o.earthLayer||sheet.kind;
      if(m.earthLayer)m.groundKey=sheet.o.groundKey||'auto';
      m.castShadow=sheet.o.castShadow;m.receiveShadow=sheet.o.receiveShadow;
      m.renderOrder=sheet.o.renderOrder;
    }else m.tile=tile;
    m.layers.enable(1);tile.patch.add(m);
  }
  function mount(tile,bounds){
    const {patch,tool}=tile;
    // Cut surfaces are in world space. Refresh any reparented staging
    // transform before caching conservative bounds for all later trims.
    patch.matrixAutoUpdate=false;
    for(const m of patch.children)m.matrixAutoUpdate=false;
    patch.updateMatrixWorld(true);
    patch.cutBounds=bounds||new T.Box3().setFromObject(patch);
    patch.extent=patch.cutBounds.getBoundingSphere(new T.Sphere());
    core=Math.max(0,Math.min(core,radiusAt(tool.o)-tool.max-8));
    tile.bounds=patch.cutBounds.clone().union(tool.box);
    index.add(tile);
  }
  function restoreTile({key},{tool,row,masks}){
    if(masks)for(const {f,offsets} of masks)maskLayer(f,offsets,[]);
    const patch=new T.Group(),tile={tool,key,patch};
    root.add(patch);cells.add(tile);revision++;
    for(const part of row.parts){
      const sheet=layers[part.sheet];
      const m=new T.Mesh(unpack(part.data),sheet?streetSkin(sheet):groundPastry(key,tool));
      attach(m,tile,sheet);
    }
    register(tool);
    mount(tile,new T.Box3(V().fromArray(row.box),V().fromArray(row.box,3)));
    api.restored++;
  }
  function take(cell,seed,up,stroke,proposal){
    const {x,y,z,key}=cell;
    const replay=stroke?.restoring!=null;
    if(proposal?.waiting&&!proposal.prepared||proposal?.epoch!=null&&proposal.epoch!==revision)proposal=null;
    const {tool,previous,older,triangles,surfaces,step,prepared,outer,props,profile,structures,trees}=proposal||plan(cell,seed,up,stroke);
    const surface=surfaceAt(triangles),r=tool.r;
    const payload=new T.Group();payload.name='Scoop of '+key;
    const patch=new T.Group(),tile={tool,key,patch};root.add(patch);cells.add(tile);
    revision++;
    let {peel,cavity,volume}=prepared||groundLining(tool,older,surface,step,geo,profile);
    const changes=[];
    function make(g,mat,sheet=null,inside=false){
      if(!g)return;
      if(!inside&&!sheet&&(replay||g!==peel&&peel?.attributes.glaze)){
        g.dispose();return {renderOrder:0};
      }
      const m=prepared?.models?.get(g)||new T.Mesh(g,mat);
      if(sheet||inside)attach(m,tile,sheet);
      else{m.castShadow=m.receiveShadow=true;m.layers.enable(1);payload.add(m)}
      return m;
    }
    // The lining and the outer shell tessellate independently. Let the
    // shell overlap the new edge by a fraction of one sample. The worker,
    // walking surface and volume all use the exact unpadded tool.
    const overlap=seam=>({...tool,seam,restOnly:replay,distance:(x,y,z)=>tool.distance(x,y,z)+seam});
    const inset=overlap(.017*r);inset.closed=replay?stroke.closed:!!peel?.attributes.glaze;
    inset.trees=trees;
    if(inset.closed&&prepared?.finished){
      inset.finished=prepared.finished;
      inset.rigCuts=prepared.rigCuts;
    }
    const stamp=crust(surfaces,inset,surface,make,changes,prepared?.coating);
    cutShell(outer,props,inset,make,changes,api.physics,proposal?.rigBounds);
    // A moving target may have invalidated a staged upload. Its fresh
    // cut uses the new pose, so retire the unused preview immediately.
    if(inset.rigCuts&&prepared.models)for(const {rest} of inset.rigCuts.values()){
      const mesh=prepared.models.get(rest);
      if(mesh&&mesh.parent!==patch)releaseCut(mesh);
    }
    // Undo restores the exact previous draw and picking order, even if
    // a large cut removed multiple sheets of one older excavation.
    function detach(parent,child){
      const index=parent.children.indexOf(child);
      parent.remove(child);
      return ()=>{
        parent.add(child);
        const list=parent.children;
        if(index<list.length-1)list.splice(index,0,list.pop());
      };
    }
    // An early footprint may fit thousands of times inside a late bite.
    // Retire the entire cut when both it and its lining are well inside
    // the new one. Its geometry only has to live until Undo expires.
    function retire(c){
      const retired=c.patch;
      const reattach=detach(root,retired);c.patch=null;
      for(const o of retired.children)releaseCut(o);
      changes.push(()=>{c.patch=retired;reattach()});
    }
    for(const c of previous){
      if((inset.closed||c.tool.r<.025*r)&&enclosed(tool,c.bounds)){retire(c);continue}
      if(proposal?.deferTrim){proposal.deferTrim(c,tool,triangles);continue}
      for(const o of [...c.patch.children]){
        const brush=o.sheet?(o.earthLayer||o.edge?inset:stamp):overlap(.009*Math.min(c.tool.r,r));
        if(!brush)continue;
        if(inset.closed&&o.geometry.boundingBox&&clearOf(tool,o.geometry.boundingBox))continue;
        const side=inset.closed&&!prepared?.patches&&o.geometry.boundingBox?
          previousSide(tool,o.geometry.boundingBox,brush.seam,brush===stamp):0;
        if(side>0)continue;
        if(inset.closed&&o.geometry.boundingBox&&(side<0||enclosed(tool,o.geometry.boundingBox))){
          releaseCut(o);changes.push(detach(c.patch,o));
          continue;
        }
        let rest;
        if(prepared?.patches){
          if(!prepared.patches.has(o.id))continue;
          rest=prepared.patches.get(o.id);
        }else{
          const splitEdge=prepared?.trims?prepared.trims.get(o):split(o.geometry,brush);
          if(!splitEdge)continue;
          if(!splitEdge.take&&!splitEdge.removed)continue;
          rest=splitEdge.rest;
          if(splitEdge.take){
            if(o.sheet)liftSheet(splitEdge.take,o.sheet,surface,tool,make);
            else make(splitEdge.take,o.material).renderOrder=o.renderOrder;
          }
        }
        const geometry=o.geometry;geometry.dispose();
        if(rest){
          o.geometry=rest;if(r>.94)prepareFooting(o);
          changes.push(()=>{rest.dispose();o.geometry=geometry});
        }else{
          o.dispose();changes.push(detach(c.patch,o));
        }
      }
    }
    // A thin rail can be gone by the time a prepared stroke arrives.
    // A lining alone must never give the fork something to grab. Empty
    // strokes follow the usual missed-grip path, including in co-op.
    if(!replay&&profile?.low&&!changes.length){
      for(const g of [peel,cavity])if(g){
        const mesh=prepared?.models?.get(g);
        if(mesh)releaseCut(mesh);else g.dispose();
      }
      peel=cavity=null;
      volume=0;
    }else if(!replay&&valid(x,z)&&r<.36&&spongeOf(key)==='matcha'&&y>=surface(x,z)-r*.21){
      sprigs(payload,tool,older,surface);
    }
    const material=groundPastry(key,tool);
    make(peel,material);make(cavity,material,null,true);
    if(structures||trees)landscapeVersion++;
    const loose=structures&&changes.length?releaseStructures(structures,index,tool,patch,changes,replay):[];
    if(trees&&changes.length)dropTrees(trees,index,patch,changes,loose,replay,tool);
    // edgeOf can measure little holes on demand. Until the player
    // leaves the ground, only larger cuts need the planet landing bins.
    if(r>.94)for(const m of patch.children)prepareFooting(m);
    const restore=register(tool);
    const uncut=core;
    mount(tile);
    const box=new T.Box3().setFromObject(payload),center=box.getCenter(V());
    const state={position:V(),scale:V(1,1,1),rotation:new T.Quaternion()};
    const bit={key,tag:{kind:'ground'},root:payload,step,tool,size:box.getSize(V()),center,empty:box.isEmpty(),closed:inset.closed};
    const eaten=api.eaten;
    const late=!replay&&eaten+volume>4*Math.PI*R**3/3*1e6*.88;
    const rest=late?remainingSurface(solids,cells):[true];
    if(late){
      volume=planetServing({tag:{radius:R},cuts:[{params:{7:{planetEaten:eaten}}}]},rest,tool,volume,bit);
    }
    const last=!rest.length;
    if(last){
      for(const m of [world.street,world.landscape,world.planet,root]){
        m.visible=false;changes.push(()=>{m.visible=true});
      }
    }
    api.eaten+=volume;
    Object.assign(bit,serving(volume,stroke?.biteScale));
    function undo(){
      api.eaten=eaten;core=uncut;
      for(let i=changes.length-1;i>=0;i--)changes[i]();
      restore();cells.delete(tile);index.pop();root.remove(patch);
      revision++;
      for(const o of patch.children)releaseCut(o);
    }
    const grip=prepared?.grip;
    const fit=grip&&grip.data.length===payload.children.length&&
      grip.data.every((binding,i)=>binding.weights.length===payload.children[i].geometry.attributes.position.count);
    return {state,center,undo,bit,last,loose,groundGrip:fit?grip:null,edges:[patch],release:()=>disposePayload(bit)};
  }
  // The log keeps every score, gift and upgrade. Only reconstruct cuts
  // whose original surface can still be seen. A later bite must safely
  // enclose the whole earlier brush before it may replace it.
  function history(events,brushes,size,limited=false){
    if(events.some(e=>e.cell&&!e.stroke?.links))return events;
    const retained=[],later=[];
    const compact=limited&&events.length>=96;
    let swallowedTown=false,largest=0;
    for(let i=events.length-1;i>=0;i--){
      const e=events[i];
      if(!e.cell){if(!swallowedTown)retained.push(e);continue}
      const {x,y,z,key,entry}=e.cell,p=V(x,y,z);
      const tool=brushes?.get(e)||spoon(p,entry?V().fromArray(entry):outward(p),V().fromArray(e.up),
        scoopRadius*(e.stroke.biteScale||1),e.seed,true,1,resumeStroke(e,size,compact),key,e.stroke.links);
      // Thousands of similarly sized scoops cannot enclose one another
      // under the 6x retirement rule. Reject the full suffix at once.
      if(largest>tool.r*6&&later.some(t=>t.r>tool.r*6&&t.box.containsBox(tool.box)&&enclosed(t,tool.box)))continue;
      largest=Math.max(largest,tool.r);
      brushes?.set(e,tool);
      retained.push(e);later.push(tool);
      if(!swallowedTown&&tool.r>350&&enclosed(tool,district))swallowedTown=true;
    }
    return retained.reverse();
  }
  function conclude(){
    for(const m of [world.street,world.landscape,world.planet,root])m.visible=false;
  }
  function reset(){
    for(const c of cells)if(c.patch)for(const o of c.patch.children)releaseCut(o);
    api.eaten=0;api.restored=0;core=untouched;index.clear();
    world.street.visible=world.landscape.visible=world.planet.visible=root.visible=true;
    for(const tag of tags)tag.largeCut=false;
    forest.reset();
    for(const f of shells)f.freeHeights=undefined;
    resetEdges([...layers,...shells,...objects]);root.clear();cells.clear();floors.clear();profiles.clear();byPatch.clear();
    revision++;
    grass.reset();
  }
  const api={root,targets,cells,hit,choose,drop,plan,take,textures,grassTips,history,conclude,reset,layers,solids,geo,shells,objects,eaten:0,prepareView,
    restoreTile,restored:0,get revision(){return revision},
    along:index.along,
    edge:(up,finish)=>edgeOf(solids,cells,up,finish),
    dug(n){return !!byPatch.get(spatial(n.x*B/n.y,n.z*B/n.y))?.length}};
  return api;
}
