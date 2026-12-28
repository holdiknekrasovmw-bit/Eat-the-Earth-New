import * as T from 'three/webgpu';
import {decoded,vector,pack,extents,bounded,unpack,shape} from './transfer.js';
import {stock} from './stock.js';
import {hollow} from './scoop.js';
import {fragmentAt} from './carve.js';
import {branchExtents} from './branches.js';

// The interior and attachment samples are needed on the main thread,
// but the functions that sample the field live only in the cutter.
export function bare(form){
  const {depth,nearest,edge,min,...rest}=form;
  return {...rest,edge:edge.toArray(),min:min.toArray()};
}

function bounds(p){
  return {lo:p.bounds.min.toArray(),hi:p.bounds.max.toArray()};
}

// Capture only immutable metadata at payment, after the transient payload
// has been released. Never retain the hand, tag, collider or undo graph.
export function paidPiece(bit){
  const {key,step,volume,cal,amount}=bit;
  return {...bounds(bit),key,step,volume,cal,amount,meshes:[]};
}

// A one-piece roof already has the exact final paint, icing and collider.
// Read them at idle instead of making a background cutter repeat the game.
// Each surviving brush must belong to the same uninterrupted saved run.
export function fixedHouse(tag,steps,bit){
  if(!bit||tag.kind!=='house'||tag.parts.length!==1||tag.rigs?.size!==1||
     tag.largeCut||tag.uprooted||steps.length<2||bit.volume!==steps.at(-1).vol)return;
  const rig=tag.rigs.values().next().value,base=tag.parts[0],part=rig.group[0];
  if(!rig.fixed||rig.group.length!==1||!part?.fixed||part.slot!==0||!base.form||
     part.zones?.length||part.cuts.length!==steps.length||!part.root.children.length)return;
  const old=base.root.children,history=[];
  for(const [i,{recipe,seed,vol}] of steps.entries()){
    const tool=part.cuts[i].params;
    if(recipe.slot!==0||tool[4]!==seed||tool[5]||
       [recipe.p,recipe.n,recipe.u].some((v,j)=>!v?.every((x,k)=>tool[j][k]===x)))return;
    history.push({tool,bit:{volume:vol}});
  }
  const meshes=[];
  for(const o of part.root.children){
    const g=o.geometry;
    const same=old.findIndex(m=>g===m.geometry&&o.material===m.material);
    if(same>=0){
      meshes.push({source:same,bounds:null,data:null});
      continue;
    }
    const source=old.findIndex(m=>o.material===m.material&&o.name===m.name&&
      o.castShadow===m.castShadow&&o.receiveShadow===m.receiveShadow&&o.renderOrder===m.renderOrder);
    if(source<0&&(!o.material.filling||!o.material.recipe))return;
    meshes.push({source,flavor:source<0?o.material.recipe:undefined,bounds:extents(g),data:pack(g)});
  }
  const row=history.at(-1);
  Object.assign(row,{from:0,bit,loose:[],crumbs:true,
    parts:[{...bounds(part),ids:part.ids,fixed:true,gaps:part.gaps,meshes}]});
  return {bases:[bare(base.form)],history,joined:steps.length,reused:0};
}

// Solve one object's strokes together, entirely in mesh coordinates.
// Neither the camera nor gravity changes which triangles are removed.
// Return enough information to replay every impulse and attachment in
// the original global order, with paint only on the parts that survive.
// A later play session can cut the final shell just like any live one.
export function checkpoint(bases,steps,prefix,join=false){
  const original=bases.map(raw=>{
    if(!raw)return null;
    const part=decoded(raw);
    part.form=stock(part);
    part.ids=part.form.ids;
    return part;
  });
  let group=original.filter(Boolean);
  const indices=new WeakMap(),records=new WeakMap(),history=[];
  let next=original.length,joined=prefix?.joined||0;
  const house=join&&original.length===1&&original[0]?.tag.kind==='house';
  if(joined&&(!house||joined>prefix.history.length))throw Error('Mismatched house checkpoint');
  original.forEach((p,i)=>{if(p)indices.set(p,i)});
  // A growing save can start from the previous painted fragments.
  // Restore lineage and brush parameters, without clipping old faces.
  if(prefix){
    // Only materialize the surviving shells. Following parent links
    // once at the end avoids copying the entire growing brush list on
    // every historical stroke of a long tree or car series.
    const nodes=original.map(part=>part&&{base:part});
    const active=new Set(group.map(p=>indices.get(p)));
    const brushes=new Map();
    function brush(row){
      if(!brushes.has(row))brushes.set(row,shape(row.tool));
      return brushes.get(row);
    }
    history.push(...prefix.history);
    for(let i=Math.max(0,joined-1);i<history.length;i++){
      const row=history[i],parent=nodes[row.from];
      if(!parent||!active.delete(row.from))throw Error('Invalid checkpoint lineage');
      for(const raw of row.parts){
        nodes.push({base:parent.base,parent,row,raw});
        active.add(next++);
      }
    }
    group=[];
    for(const id of active){
      const node=nodes[id],{raw,base}=node;
      if(!raw){group.push(base);continue}
      const cuts=[];
      for(let p=node;p.parent;p=p.parent)cuts.push(brush(p.row));
      for(let i=joined-2;i>=0;i--)cuts.push(brush(history[i]));
      cuts.reverse();
      const box=new T.Box3(vector(raw.lo),vector(raw.hi));
      const part={...base,cuts,ids:raw.ids,fixed:raw.fixed,zones:raw.zones,gaps:raw.gaps,
        bounds:box,center:box.getCenter(new T.Vector3()),size:box.getSize(new T.Vector3()),root:new T.Group()};
      for(const m of raw.meshes){
        const ref=base.root.children[m.source];
        const geometry=m.data?bounded(unpack(m.data),m.bounds):ref.geometry;
        const mesh=new T.Mesh(geometry,ref?.material||{source:-1,filling:true,flavor:m.flavor});
        mesh.name=ref?.name||'Freshly exposed sponge';
        part.root.add(mesh);
      }
      group.push(part);indices.set(part,id);records.set(part,raw);
    }
  }
  const reused=history.length;
  for(let i=reused;i<steps.length;i++){
    const {recipe,seed,vol}=steps[i];
    const {slot,p,n,u,stroke}=recipe,point=vector(p);
    const source=fragmentAt({rigs:[{group}]},slot,point);
    if(!source)break;
    const icing={source:-1,filling:true};
    const cut=hollow(source,point,vector(n),vector(u),seed,icing,stroke,vol);
    if(!cut.bit||cut.bit.volume!==vol)break;
    const {bit,parts,tool}=cut;
    icing.flavor=bit.key;
    // Only the first continuously grounded run can be merged. Keep
    // every physical transition after a split or released support.
    const merge=house&&joined===i&&source.fixed&&parts.length===1&&parts[0].fixed&&!parts[0].zones?.length;
    const prior=records.get(source);
    // A branch's physics also depends on the limits of its wood and
    // foliage. Keep these in case a ground cut dislodges a standing tree.
    if(prior){
      if(source.tag.arbor)prior.branchFit=branchExtents(source,true);
      prior.meshes=[];delete prior.gaps;delete prior.zones;
    }
    if(merge){
      if(i){
        const before=history[i-1];
        history[i-1]={tool:before.tool,bit:{volume:before.bit.volume}};
        next=1;
      }
      joined=i+1;
    }
    const row={
      from:merge?0:indices.get(source),tool:tool.params,
      bit:{...bounds(bit),key:bit.key,step:bit.step,volume:bit.volume,cal:bit.cal,amount:bit.amount,meshes:[]},
      // Loose crumbs are already included in gaps. They only animate on
      // a live bite. Preserve their presence for shadow invalidation.
      loose:[],crumbs:!!cut.loose.length,
      parts:parts.map(part=>{
        const raw={...bounds(part),ids:part.ids,fixed:part.fixed,meshes:[]};
        indices.set(part,next++);records.set(part,raw);
        return raw;
      })
    };
    history.push(row);
    group=group.filter(p=>p!==source).concat(parts);
  }
  // If a legacy stroke cannot be reproduced, commit only the valid
  // prefix and give the ordinary cutter its complete, editable shell.
  for(const part of group){
    const raw=records.get(part);
    if(!raw)continue;
    raw.gaps=part.gaps;raw.zones=part.zones;
    raw.meshes=part.root.children.map(m=>{
      const g=m.geometry;
      return {source:m.material.source,flavor:m.material.flavor,
        bounds:g.source==null?extents(g):null,data:g.source==null?pack(g):null};
    });
  }
  return {bases:original.map(p=>p&&bare(p.form)),history,reused,...(joined>1?{joined}:{})};
}
