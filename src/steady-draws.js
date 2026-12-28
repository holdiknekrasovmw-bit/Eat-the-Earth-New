import {DynamicDrawUsage,Mesh} from 'three/webgpu';
import {modelNormalMatrix,modelWorldMatrixInverse} from 'three/tsl';

// From one frame to the next, little in a street changes except the camera,
// and the camera lives in buffers that all draws share. Three still reads
// every shader value of every object to find that out, which takes longer
// than drawing it. Remember what each draw was made from instead, compare
// that, and go straight to the draw while it is all the same. Anything that
// changed, and anything unfamiliar, takes Three's own route.

// A row of values, and whether any differs from the last time.
class Ledger{
  constructor(){this.slots=[];this.at=0;this.changed=false}
  open(){this.at=0;this.changed=false;return this}
  put(v){
    const {slots}=this,i=this.at++;
    if(slots[i]!==v){slots[i]=v;this.changed=true}
  }
}

// What a pipeline is made from, besides the shader and the target.
function pipelineState(l,m){
  l.put(m.version);l.put(m.side);l.put(m.transparent);l.put(m.wireframe);
  l.put(m.blending);l.put(m.premultipliedAlpha);
  l.put(m.blendSrc);l.put(m.blendDst);l.put(m.blendEquation);
  l.put(m.blendSrcAlpha);l.put(m.blendDstAlpha);l.put(m.blendEquationAlpha);
  l.put(m.colorWrite);l.put(m.depthWrite);l.put(m.depthTest);l.put(m.depthFunc);
  l.put(m.stencilWrite);l.put(m.stencilFunc);l.put(m.stencilFail);
  l.put(m.stencilZFail);l.put(m.stencilZPass);l.put(m.stencilFuncMask);l.put(m.stencilWriteMask);
  l.put(m.polygonOffset);l.put(m.polygonOffsetFactor);l.put(m.polygonOffsetUnits);
  l.put(m.alphaToCoverage);
}

const {onBeforeRender,onAfterRender}=Mesh.prototype;
const ordinary=o=>o.isMesh===true&&!o.isSkinnedMesh&&!o.isInstancedMesh&&!o.isBatchedMesh&&
  !o.morphTargetInfluences&&!Array.isArray(o.material)&&
  o.onBeforeRender===onBeforeRender&&o.onAfterRender===onAfterRender;
const upload=a=>a.isInterleavedBufferAttribute?a.data:a;

// Takes the place of the renderer's own draw for one view of one scene.
export function steadyDraws(renderer,scene,camera){
  const direct=Object.getPrototypeOf(renderer)._renderObjectDirect;
  const {backend,info}=renderer,nodes=renderer._nodes,frame=nodes.nodeFrame;
  const textures=renderer._textures,buffers=renderer._geometries.attributes;
  const alive=renderer._objects._renderObjects;
  const states=new WeakMap(),sheets=new WeakMap(),chores=new WeakMap(),commons=new Map();
  const whole=new Ledger(),view={object:null,material:null,scene,camera,renderer};
  // The stamp counts renders. A render nested in this one starts a new one,
  // because it leaves shared values set for its own camera.
  let stamp=0,calls=-1,epoch=0,on=false;

  function sheet(t){
    let s=sheets.get(t);
    if(s===undefined)sheets.set(t,s={stamp:-1,epoch:0,ledger:new Ledger()});
    if(s.stamp!==stamp){
      s.stamp=stamp;
      const l=s.ledger.open();
      l.put(t.version);l.put(textures.get(t).generation);l.put(t.matrixAutoUpdate);
      if(t.matrixAutoUpdate){
        const {offset,repeat,center}=t;
        l.put(offset.x);l.put(offset.y);l.put(repeat.x);l.put(repeat.y);
        l.put(center.x);l.put(center.y);l.put(t.rotation);
      }else for(const e of t.matrix.elements)l.put(e);
      if(l.changed)s.epoch++;
    }
    return s.epoch;
  }
  function note(l,v){
    if(typeof v!=='object'||v===null)l.put(v);
    else if(v.isColor){l.put(v.r);l.put(v.g);l.put(v.b)}
    else if(v.isTexture){l.put(v);l.put(sheet(v))}
    else if(v.isVector2){l.put(v.x);l.put(v.y)}
    else if(v.isVector3){l.put(v.x);l.put(v.y);l.put(v.z)}
    else if(v.isVector4){l.put(v.x);l.put(v.y);l.put(v.z);l.put(v.w)}
    else if(v.elements)for(const e of v.elements)l.put(e);
    // Not a number is never equal to itself, so this never counts as steady.
    else l.put(NaN);
  }

  // Work that Three does once per frame or render, for whichever draw comes
  // first: shadows, lights, the camera's buffers. One that waits on any of
  // it takes the long way. It is then done for the others too.
  function chore(key,maps,type){
    let c=chores.get(key);
    if(c===undefined)chores.set(key,c={node:key,maps,type,done:-1});
    return c;
  }
  function finished({node,maps,type}){
    if(!maps)return true;
    const at=maps.get(node.updateReference(frame));
    return at!==undefined&&(type==='frame'?at.frameId===frame.frameId:at.renderId===frame.renderId);
  }
  function ready(s){
    for(const c of s.chores)if(c.done!==stamp)return false;
    s.stamp=stamp;
    return true;
  }

  // A value the game sets by hand, the same for all objects with a shader.
  function common(node,s){
    let c=commons.get(node);
    if(c===undefined){commons.set(node,c={node,ledger:new Ledger(),states:[]});note(c.ledger,node.value)}
    if(!c.states.includes(s))c.states.push(s);
  }
  function forget(){
    for(const [node,c] of commons){
      c.states=c.states.filter(s=>s.source.usedTimes>0);
      if(!c.states.length)commons.delete(node);
    }
  }

  // Which parts of an object a value is worked out from.
  function reads(f,item){
    const seen=new Set(),from={object:item.object,material:item.material,scene,camera,renderer};
    f(new Proxy(from,{get(o,k){seen.add(k);return o[k]}}));
    return seen;
  }
  function describe(source,item){
    const s={source,known:false,epoch:0,stamp:-1,chores:[],names:[],calls:[],own:[],looks:new WeakMap()};
    states.set(source,s);
    forget();
    if(source.updateAfterNodes.length)return s;
    for(const a of source.nodeAttributes)if(a.node?.attribute)return s;
    const mine=n=>reads(f=>n.updateReference(f),item);
    const shared=(n,maps,type)=>{
      const seen=mine(n);
      if(type==='object'||seen.has('object')||seen.has('material'))return false;
      s.chores.push(chore(n,maps,type));
      return true;
    };
    for(const n of source.updateBeforeNodes)
      if(!shared(n,frame.updateBeforeMap,n.getUpdateBeforeType()))return s;
    const owned=new Set(),timed=new Set(),loose=[];
    for(const n of source.updateNodes){
      const type=n.getUpdateType();
      if(type==='none')continue;
      if(type!=='object'){
        if(!shared(n,frame.updateMap,type))return s;
        timed.add(n);
      }else if(n.isUniformGroup)continue;
      else if(n.isMaterialReferenceNode){
        if(n.material!==null||n.properties.length!==1)return s;
        s.names.push(n.property);owned.add(n.node);
      }else if(n.type==='ReferenceNode'){
        // Light and fog settings, all of them in buffers that draws share.
        if(n.object===null||!n.node.groupNode?.shared)return s;
      }else if(n.type==='ModelNode'){
        if(n.scope==='viewPosition'||n.scope==='radius')return s;
        owned.add(n.uniformNode);
      }else if(n===modelNormalMatrix||n===modelWorldMatrixInverse)owned.add(n);
      else if(n.isUniformNode){
        const seen=reads(f=>n.update(f),item);
        owned.add(n);
        if(!seen.size)loose.push(n);
        else if([...seen].some(k=>k!=='object'&&k!=='material'&&k!=='scene'))return s;
        else (seen.has('object')?s.own:s.calls).push(n);
      }else return s;
    }
    const bases=[];
    for(const group of item.getBindings()){
      if(group.bindings[0].groupNode.shared){s.chores.push(chore(group));continue}
      for(const b of group.bindings){
        if(b.isNodeUniformsGroup)for(const {nodeUniform:{node}} of b.uniforms){
          if(timed.has(node))return s;
          if(!owned.has(node))common(node,s);
        }else if(b.textureNode){
          bases.push(b.textureNode.getBase());
          if(!owned.has(b.textureNode))common(b.textureNode,s);
        }else return s;
      }
    }
    // A texture brings its own transform along, and its sheet covers that.
    if(loose.some(n=>!bases.some(b=>b._matrixUniform===n||b._flipYUniform===n)))return s;
    s.known=true;
    return s;
  }

  // One material as one shader sees it.
  function review(look){
    look.stamp=stamp;
    const {material,state}=look,l=look.ledger.open();
    pipelineState(l,material);
    for(const name of state.names)note(l,material[name]);
    if(state.calls.length){
      view.material=material;view.object=null;
      for(const n of state.calls){n.update(view);note(l,n.value)}
    }
    if(l.changed)look.epoch++;
  }
  function watch(l,s,object,material){
    view.object=object;view.material=material;l.open();
    for(const n of s.own){n.update(view);note(l,n.value)}
    return l.changed;
  }

  // Things that every draw depends on.
  function start(lights){
    stamp++;calls=info.calls;
    const context=renderer._currentRenderContext,mrt=renderer.getMRT(),{utils}=backend,l=whole.open();
    on=!mrt?.has('velocity');
    l.put(context);l.put(lights);l.put(mrt);l.put(renderer.getRenderTarget());
    l.put(context.width);l.put(context.height);
    l.put(utils.getSampleCountRenderContext(context));l.put(utils.getCurrentColorSpace(context));
    l.put(utils.getCurrentColorFormat(context));l.put(utils.getCurrentDepthStencilFormat(context));
    l.put(nodes.getCacheKey(scene,lights));
    l.put(renderer.contextNode.id);l.put(renderer.contextNode.version);
    note(l,scene.environment);
    for(const light of lights.getBuiltinLights()){
      l.put(light);l.put(light.castShadow);
      if(light.map)note(l,light.map);
      if(light.shadow){l.put(light.shadow.mapSize.width);l.put(light.shadow.mapSize.height)}
    }
    if(l.changed)epoch++;
    for(const c of commons.values()){
      note(c.ledger.open(),c.node.value);
      if(c.ledger.changed)for(const s of c.states)s.epoch++;
    }
  }

  function holds(memo,object,material,lights,clip){
    const {item,state,look}=memo;
    if(memo.epoch!==epoch||memo.material!==material||memo.lights!==lights||memo.clip!==clip||
      memo.receive!==object.receiveShadow||item.geometry!==object.geometry||
      item.attributes!==memo.attributes||!alive.has(item))return false;
    if(state.stamp!==stamp&&!ready(state)||memo.stateEpoch!==state.epoch)return false;
    if(look.stamp!==stamp)review(look);
    if(memo.lookEpoch!==look.epoch)return false;
    const e=object.matrixWorld.elements,{matrix,attributes,names,versions,index}=memo;
    for(let i=0;i<16;i++)if(e[i]!==matrix[i])return false;
    const g=item.geometry;
    for(let i=0;i<attributes.length;i++){
      const a=attributes[i];
      if(g.attributes[names[i]]!==a||upload(a).version!==versions[i])return false;
    }
    if(g.index!==index||index!==null&&index.version!==memo.indexVersion)return false;
    if(memo.disposed!==buffers.disposeVersion){
      for(const b of item.vertexBuffers)if(!buffers.has(b))return false;
      if(index!==null&&!buffers.has(index))return false;
      memo.disposed=buffers.disposeVersion;
    }
    return !state.own.length||!watch(memo.ledger,state,object,material);
  }

  // Three has just brought this one up to date. Note what it was made from.
  function learn(item,object,material,lights,clip){
    const source=item.getNodeBuilderState(),state=states.get(source)??describe(source,item);
    if(!state.known)return;
    if(state.stamp!==stamp)for(const c of state.chores)if(c.done!==stamp&&finished(c))c.done=stamp;
    if(!ordinary(object)||material.wireframe||clip!==null&&clip.cacheKey!==item.clippingContextCacheKey)return;
    let look=state.looks.get(material);
    if(look===undefined)state.looks.set(material,look={material,state,stamp:-1,epoch:0,ledger:new Ledger()});
    if(look.stamp!==stamp)review(look);
    const g=item.geometry,attributes=item.getAttributes(),names=[],versions=[],{index}=g;
    if(g.isInstancedBufferGeometry||g.indirect)return;
    for(const {name} of source.nodeAttributes)if(g.attributes[name]!==undefined)names.push(name);
    if(names.length!==attributes.length)return;
    for(const a of attributes){
      const b=upload(a);
      if(b.usage===DynamicDrawUsage)return;
      versions.push(b.version);
    }
    const memo=object.steady??={matrix:new Float64Array(16),ledger:new Ledger()};
    memo.item=item;memo.state=state;memo.look=look;memo.material=material;
    memo.epoch=epoch;memo.stateEpoch=state.epoch;memo.lookEpoch=look.epoch;
    memo.lights=lights;memo.clip=clip;memo.receive=object.receiveShadow;
    memo.matrix.set(object.matrixWorld.elements);
    memo.attributes=attributes;memo.names=names;memo.versions=versions;
    memo.index=index;memo.indexVersion=index?.version;memo.disposed=buffers.disposeVersion;
    if(state.own.length)watch(memo.ledger,state,object,material);
  }

  function draw(object,material,from,eye,lights,group,clip,pass){
    if(eye!==camera||from!==scene||pass!==null||group?.prepareOnly||
      renderer._currentSourceMaterial!==null||renderer._currentRenderBundle!==null)
      return direct.call(renderer,object,material,from,eye,lights,group,clip,pass);
    if(info.calls!==calls)start(lights);
    const memo=object.steady;
    if(on&&memo!==undefined&&holds(memo,object,material,lights,clip)){
      const {item}=memo;
      item.drawRange=item.geometry.drawRange;
      item.group=group;
      backend.draw(item,info);
      return;
    }
    // A pipeline that isn't ready yet draws nothing, and leaves nothing to note.
    backend.drawn=null;
    direct.call(renderer,object,material,from,eye,lights,group,clip,pass);
    if(info.calls!==calls)start(lights);
    const item=backend.drawn;
    if(on&&item!==null&&item.object===object&&item.material===material&&item.camera===camera&&
      item.context===renderer._currentRenderContext)learn(item,object,material,lights,clip);
  }
  // This view was drawn some other way. Nothing noted before that counts.
  draw.renew=()=>{epoch++};
  return draw;
}
