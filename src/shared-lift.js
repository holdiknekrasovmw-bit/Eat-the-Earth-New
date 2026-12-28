import {releaseCut} from './cut-lifetime.js';
import * as T from 'three/webgpu';
import {V,clamp,fade,mix} from './lib.js';
import {carve,maskPaint,fragmentAt} from './carve.js';

// From the moment another player's utensil breaks the surface until
// their bite is swallowed, the cake is on the wrong side of the fork
// for a score-only update. Render a reversible view of that exact cut.
// Never advance a collider, bill a bite or start a save in this layer.
export function sharedLift({scene,cuts,game,camera},actors){
  const pending=new Map(),shown=[],used=new Set();
  const point=V(),temp=V();
  function current(entry){
    const {tag,source,rig,original}=entry;
    return source.root===original&&source.rig===rig&&
      (!rig?!tag.rigs:tag.rigs?.has(rig)&&rig.group.includes(source));
  }
  function remove(id,serial,commit){
    const e=pending.get(id);
    if(!e||serial!=null&&serial!==e.serial)return null;
    pending.delete(id);
    const {source,result,original}=e;
    if(!result)return null;
    for(const p of result.parts)p.root.removeFromParent();
    // What remains in the frame are cloned siblings sharing live paint.
    e.frame?.traverse(o=>{if(o.isMesh)releaseCut(o,true)});
    const ok=commit&&commit.seed===e.seed&&current(e)&&
      JSON.stringify(commit.recipe)===e.fingerprint;
    // A committed cut can use the worker's original result directly.
    // Never use a stale preview when two people have cut the same car.
    if(ok)return {source,result};
    const shared=new Set(original.children.map(m=>m.geometry));
    for(const p of [result.bit,...result.parts,...result.loose]){
      for(const mesh of p.root.children)releaseCut(mesh,shared.has(mesh.geometry));
    }
    return null;
  }
  function begin(id,serial,event){
    remove(id);
    const {recipe:r,seed}=event,tag=cuts.tags[r.tag];
    if(!tag||tag.live||tag.kind==='planet'||!tag.parts[r.slot]||!game.prep)return;
    carve(tag,game.prep.enabled);
    point.fromArray(r.p);
    const source=fragmentAt(tag,r.slot,point);
    // A slack cable has no single rigid preview frame. Keep its live skin
    // visible until the shared cut replaces it with two falling ends.
    if(!source?.root||source.empty||source.rig?.skin)return;
    const rig=source.rig,world=rig?.root.matrixWorld||tag.frame;
    if(source.bounds.distanceToPoint(point)>.12*r.stroke.biteScale||
       camera.position.distanceTo(point.applyMatrix4(world))>8*r.stroke.body)return;
    const entry={id,serial,tag,rig,source,original:source.root,seed,
      fingerprint:JSON.stringify(r),until:game.time+5.2};
    pending.set(id,entry);
    game.prep.preview(source,r,seed,()=>pending.get(id)===entry&&current(entry)).then(result=>{
      if(!result?.bit){if(pending.get(id)===entry)pending.delete(id);return}
      entry.result=result;
      if(pending.get(id)!==entry||!current(entry)){remove(id,serial);return}
      const frame=entry.frame=new T.Group();
      frame.matrixAutoUpdate=false;
      frame.name='Shared cut';
      if(!rig){
        // The uncut material of a first bite is batched with the street.
        // Copy only draw nodes for the unaffected pieces and wheels.
        for(const part of tag.parts)if(part!==source&&!part.empty)frame.add(part.root.clone());
      }
      for(const p of result.parts)frame.add(p.root);
    }).catch(()=>{
      // The host still measures the final cut if a draw preview fails.
      remove(id,serial);
    });
  }
  function grip(e,peer){
    const {actor,stroke:b}=peer;
    const {bit}=e.result,{mount,bite}=actor.tool;
    if(!bite.visible||b.k>.56||actor.fade<.98)return;
    if(!e.payload){
      mount.updateWorldMatrix(true,false);
      const relative=mount.matrixWorld.clone().invert().multiply(e.frame.matrix);
      const center=bit.center.clone().applyMatrix4(relative);
      const size=bit.size.length()*relative.getMaxScaleOnAxis();
      const width=clamp(77/Math.max(1,size),.09,1);
      // Freeze the contact frame once. The same patch of icing stays
      // under the same tine while the hand, tool and camera all turn.
      e.payload=new T.Group();e.payload.name='Shared forkful';
      e.payload.matrixAutoUpdate=false;
      const piece=bit.root;
      e.payload.add(piece);
      e.center=center;e.relative=relative;e.width=width;
    }
    const settle=fade(.087,.262,b.k),mouth=fade(.559,.482,b.k);
    const amount=mouth*mix(1,e.width,fade(.24,.473,b.k));
    const s=point.setScalar(Math.max(.001,amount));
    const target=temp.copy(bite.position);
    target.z+=9*amount;
    const pos=target.lerp(e.center,1-settle).addScaledVector(e.center,-amount);
    const offset=e.payload.matrix.makeScale(s.x,s.y,s.z);
    offset.setPosition(pos).multiply(e.relative);
    e.payload.matrixWorldNeedsUpdate=true;
    bite.visible=false;
    e.hidden=bite;
    mount.add(e.payload);
  }
  function present(){
    if(!pending.size)return;
    const now=game.time;
    for(const [id,e] of pending){
      if(now>=e.until||!current(e)){remove(id);continue}
      const peer=actors.peerFor(id),b=peer?.stroke;
      if(!e.frame||used.has(e.tag)||!peer?.actor?.root.visible||
        b?.serial!==e.serial||b.canceled||b.u<.59||peer.range>9)continue;
      // Geometry masks are valid for one renderer call, including its
      // shadow pass. Input and physics always see the authoritative mesh.
      shown.push(e);used.add(e.tag);
      if(e.rig){
        e.wasVisible=e.original.visible;e.original.visible=false;
        e.frame.matrix.copy(e.rig.root.matrixWorld);
      }else{
        maskPaint(e.tag,true);e.frame.matrix.copy(e.tag.frame);
      }
      e.frame.matrixWorldNeedsUpdate=true;
      scene.add(e.frame);
      grip(e,peer);
    }
  }
  function restore(){
    for(const e of shown){
      if(e.rig)e.original.visible=e.wasVisible;
      else maskPaint(e.tag,false);
      e.frame.removeFromParent();
      if(e.hidden){
        e.payload.removeFromParent();e.hidden.visible=true;e.hidden=null;
      }
    }
    shown.length=0;used.clear();
  }
  function close(){restore();for(const id of pending.keys())remove(id)}
  return {begin,remove,close,present,restore};
}
