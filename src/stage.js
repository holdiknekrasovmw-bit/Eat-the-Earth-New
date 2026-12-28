import {releaseCut} from './cut-lifetime.js';
import * as T from 'three/webgpu';
import {groundPastry,bindCrumb} from './recipes.js';
import {bending} from './impression.js';

// Accumulate the unbent face slopes during the reach. If a live target
// has changed since staging, the carry will compute them again on demand.
function prepareLighting(g,basis){
  const {position,normal,cakeRest}=g.attributes,index=g.index;
  const p=position.version,n=normal.version,c=cakeRest?.version,i=index.version;
  const turn=bending(g,cakeRest?.array,basis);
  return current=>current===g&&g.index===index&&index.version===i&&
    g.attributes.position===position&&position.version===p&&g.attributes.normal===normal&&normal.version===n&&
    g.attributes.cakeRest===cakeRest&&cakeRest?.version===c?turn:null;
}

// Upload the geometry for a prepared cut over several frames. The roots
// are temporarily outside both frusta. Only a few meshes at a time get
// submitted, and neither collision state nor the active street changes.
export function stageCuts(street,hand){
  const make=scene=>{
    const rack=new T.Group();
    // Even a planet-sized shadow frustum must not see pending geometry.
    rack.position.set(0,-1e8,0);
    rack.name='Preparing a cut';
    scene.add(rack);
    return rack;
  };
  const wide=make(street),near=make(hand.scene);
  const mounted=[],visible=[];
  let list=[],last=null,progress=0,lighting=0,passes=0,dense=false;
  function clear(){
    for(const m of visible)m.frustumCulled=true;
    for(const root of mounted){
      if(root.parent===wide||root.parent===near)root.removeFromParent();
    }
    mounted.length=visible.length=0;
  }
  function discard(){
    clear();
    // Some of a partially uploaded cut may share its original paint
    // buffers. Only dispose of buffers created specifically for the cut.
    for(const {mesh,shared,retained} of list)if(!retained)releaseCut(mesh,shared);
    done();
  }
  function done(){
    clear();list=[];last=null;progress=lighting=passes=0;dense=false;
  }
  function heavy(result){
    const meshes=result?.bit?.root.children;
    if(!meshes||meshes.length<=16)return false;
    let count=0;
    for(const m of meshes)if((count+=m.geometry.attributes.position.count)>64000)return true;
    return false;
  }
  // A late worker reply must not turn into one enormous upload on
  // release. Keep the blade planted for at most four staging passes.
  // The player, camera and physics continue to advance during these.
  function preparing(b){
    const data=b.result;
    if(!data)return false;
    return data===last?dense&&passes<4&&progress<list.length:heavy(data);
  }
  function build(b,result){
    last=result;
    dense=heavy(result);
    const contact=result.contactViews=new Map();
    const prior=new Set(b.bit?.root?.children.map(m=>m.geometry)||[]);
    const first=!b.cell&&!b.bit.rig;
    const add=(root,rack,retained=false)=>{
      for(const mesh of root.children){
        const shared=retained||prior.has(mesh.geometry);
        if(!mesh.frustumCulled||shared&&!first)continue;
        if(rack===near){
          bindCrumb(mesh);
          // Share one versioned upload across contact, shadow and hand.
          mesh.geometry.attributes.position.setUsage(T.StreamDrawUsage);
          if(mesh.geometry.attributes.position.count<16000)mesh.geometry.attributes.normal?.setUsage(T.StreamDrawUsage);
        }
        list.push({mesh,rack,root,shared,retained});
        if(rack===near){
          // The contact lens needs a separate object with the same live
          // buffers, lit by the street. Warm it during the reach as well.
          const copy=mesh.clone(false),holder=new T.Group();
          copy.castShadow=false;copy.layers.set(0);holder.add(copy);
          contact.set(mesh,copy);
          list.push({mesh:copy,rack:wide,root:holder,shared:true});
        }
      }
    };
    if(b.cell){
      const material=groundPastry(b.cell.key,b.paving?.tool);
      result.models=new Map();
      result.rimPanels=[];
      for(const [g,rack] of [[result.peel,near],[result.cavity,wide]])if(g){
        const root=new T.Group(),m=new T.Mesh(g,material);
        m.castShadow=m.receiveShadow=true;m.layers.enable(1);root.add(m);
        result.models.set(g,m);add(root,rack);
      }
      // Submit each small sheet separately. No indices are changed until
      // contact, and these very same meshes become the rim and forkful.
      for(const [meshes,rack] of [[result.tops,near],[result.rims,wide]]){
        for(const m of meshes||[]){
          const root=new T.Group();
          root.add(m);m.layers.enable(1);
          result.models.set(m.geometry,m);add(root,rack);
          if(rack===wide)result.rimPanels.push(m);
        }
      }
      // A previously cut prop is about to become a stationary patch.
      // Submit its larger buffers during the reach, biggest first.
      if(result.rigCuts){
        const panels=[...result.rigCuts.values()].filter(row=>row.rest?.attributes.position.count>=1024);
        panels.sort((a,b)=>b.rest.attributes.position.count-a.rest.attributes.position.count);
        for(const {rest,mesh} of panels){
          const root=new T.Group(),m=new T.Mesh(rest,mesh.material);
          m.castShadow=mesh.castShadow;m.receiveShadow=mesh.receiveShadow;m.layers.enable(1);
          root.add(m);result.models.set(rest,m);add(root,wide);
        }
      }
      if(result.cavity)result.rimPanels.push(result.models.get(result.cavity));
    }else if(result.bit){
      // The cavity and the piece use new material variants. Prime them
      // before any of the smaller painted components.
      add(result.bit.root,near);
      const grip=result.grip?.data;
      if(grip?.length>16)for(const [i,mesh] of result.bit.root.children.entries()){
        if(!grip[i]?.flat)continue;
        result.preparedLighting??=new Map();
        result.preparedLighting.set(mesh,prepareLighting(mesh.geometry,grip[i]));
      }
      for(const p of result.parts)add(p.root,wide);
      // The first cut also replaces batched paint with individual
      // wheel, glass and trim meshes. Warm those before the release.
      if(first)for(const p of b.bit.tag.parts){
        if(!p.empty&&p!==b.bit&&p.root&&!p.root.parent)add(p.root,wide,true);
      }
      list.sort((a,b)=>Number(!!b.mesh.material.filling)-Number(!!a.mesh.material.filling));
    }
  }
  function step(b){
    if(!b||b.aim)return;
    const data=b.result||b.paving?.prepared;
    if(!data)return;
    if(last!==data){discard();build(b,data)}
    passes++;
    // A wide cut across old cavities can bring back dozens of small
    // meshes. Split the reference lighting by vertex count as well as
    // mesh count so these don't all land on the contact frame.
    const many=!!data.bit&&data.bit.root.children.length>16;
    let allowance=many?30000:1;
    while(lighting<progress){
      const {rack,mesh}=list[lighting++],g=mesh.geometry;
      if(rack!==near||!g.index||!g.attributes.normal||g.attributes.position.count>=16000||data.preparedLighting?.has(mesh))continue;
      data.preparedLighting??=new Map();
      data.preparedLighting.set(mesh,prepareLighting(g));
      allowance-=g.attributes.position.count;
      if(allowance<=0)break;
    }
    if(progress===list.length)return;
    const item=list[progress],budget=many?12:item.mesh.material.filling?2:5;
    let vertices=0;
    for(let j=0;progress<list.length&&j<budget;j++){
      const {mesh,rack,root}=list[progress++];
      if(!root.parent){rack.add(root);mounted.push(root)}
      mesh.frustumCulled=false;visible.push(mesh);
      vertices+=mesh.geometry.attributes.position.count;
      if(many&&vertices>=64000)break;
    }
  }
  return {clear,step,preparing,discard,done};
}
