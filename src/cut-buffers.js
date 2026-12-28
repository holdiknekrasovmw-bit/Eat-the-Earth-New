import {pack} from './transfer.js';
import {indexRevision} from './serving.js';

// Keep at most one request's immutable mesh buffers in the cutter. On the
// next cut of that object the unchanged cavities cost one integer apiece.
// The main thread only keeps weak keys and never transfers the live mesh.
const maxBytes=64*1024*1024;
export function cutBuffers(){
  let previous=new WeakMap(),serial=0;
  function batch(){
    const next=new WeakMap();
    let remaining=maxBytes;
    function encode(g){
      const ix=g.index,version=indexRevision(ix);
      const prior=previous.get(g);
      if(prior&&prior.ix===ix&&prior.version===version&&prior.bytes<=remaining&&
        prior.attrs.every(([k,a,v])=>g.attributes[k]===a&&a.version===v)&&
        Object.keys(g.attributes).length===prior.attrs.length){
        next.set(g,prior);remaining-=prior.bytes;
        return {reuse:prior.id};
      }
      const raw=pack(g);
      let bytes=0;
      for(const a of Object.values(raw))bytes+=a.buffer.byteLength;
      if(bytes>=16384&&bytes<=remaining){
        remaining-=bytes;
        const attrs=Object.entries(g.attributes).map(([k,a])=>[k,a,a.version]);
        next.set(g,{id:++serial,ix,version,bytes,attrs});
        raw.keep=serial;
      }
      return raw;
    }
    return {encode,commit(){previous=next}};
  }
  return {batch,clear(){previous=new WeakMap()}};
}

// Resolve references before a job can yield. The following message may
// already describe another target, a re-aim or a full structural split.
export function cutReader(){
  let previous=new Map();
  const protectedBuffers=new WeakSet();
  function read(data){
    if(!data.dictionary)return;
    const next=new Map();
    function hydrate(raw){
      if(!raw)return;
      if(raw.reuse){
        const saved=previous.get(raw.reuse);
        if(!saved)throw Error('Missing previous surface');
        Object.assign(raw,saved);
        next.set(raw.reuse,saved);
      }else if(raw.keep){
        const saved={};
        for(const [k,a] of Object.entries(raw))if(ArrayBuffer.isView(a)){
          saved[k]=a;protectedBuffers.add(a.buffer);
        }
        next.set(raw.keep,saved);
      }
    }
    if(data.source)for(const raw of data.source.meshes)hydrate(raw);
    else for(const row of data.paving.work.rigs)hydrate(row.geometry);
    previous=next;
  }
  return {read,clear(){previous.clear()},transfers:list=>[...new Set(list)].filter(b=>!protectedBuffers.has(b))};
}
