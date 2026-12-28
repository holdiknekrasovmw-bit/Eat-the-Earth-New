import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {idleTiles,previewTiles,matchTiles,streetSnapshot,prefixEnd} from '../src/street-checkpoint.js';
import {restoreOrder} from '../src/restore.js';

function street(){
  const events=[],cells=new Set(),brushes=new Map();
  const geometry=new T.PlaneGeometry(1,1);
  geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(12),3));
  geometry.computeBoundingBox();
  const f={o:new T.Mesh(geometry),original:geometry,box:geometry.boundingBox,hidden:new Uint8Array([0,1]),count:1};
  const ground={cells,layers:[f],shells:[]};
  for(let i=0;i<96;i++){
    const event={seed:42+i,cell:{x:i*.05,y:0,z:0},stroke:{links:[]},vol:1,up:[0,0,1]};
    const tool={r:.07};
    const patch={cutBounds:f.box,children:[{sheet:f,geometry}]};
    events.push(event);cells.add({tool,patch});brushes.set(event,tool);
  }
  const {keys,layers,groups}=streetSnapshot(ground,events);
  f.hidden=null;f.count=0;
  return {events,ground,brushes,data:{header:{keys,layers},rows:groups.flat()}};
}

test('street pages require intact, matching strokes and masks before changing the scene',()=>{
  const {data,events,ground,brushes}=street();
  const read=()=>matchTiles(data,events,ground,brushes);
  assert.equal(read().size,96);
  assert.deepEqual(read().get(events[0]).masks[0].offsets,Uint32Array.of(3));
  events[57].seed++;
  assert.equal(read(),undefined);
  events[57].seed--;
  const offsets=data.header.layers[0].offsets;
  offsets[0]=4;assert.equal(read(),undefined);
  offsets[0]=6;assert.equal(read(),undefined);
  offsets[0]=3;assert.equal(read().size,96);
  data.rows.at(-1).parts[0].sheet=99;
  assert.equal(read(),undefined);
  assert.equal(ground.layers[0].hidden,null);
});

test('small memory budgets stop at a whole street prefix and keep desktop coverage independent',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  t.after(()=>old?Object.defineProperty(globalThis,'navigator',old):delete globalThis.navigator);
  const device={hardwareConcurrency:8,deviceMemory:2};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:device});
  const events=Array.from({length:2300},()=>({cell:{x:0,z:0},stroke:{links:[]}}));
  const brushes=new Map(events.map(e=>[e,{r:.14,params:{7:{detail:6}}}]));
  const count=limited=>events.indexOf(prefixEnd(events,brushes,limited));
  const small=count(true);
  assert(small>=96&&small<768);
  device.deviceMemory=4;
  assert(count(true)>small);
  assert.equal(count(false),1536);
  events[250].cell.x=86;
  assert.equal(count(true),250);
  events[73].stroke.closed=true;
  assert.equal(count(true),73);
});

test('a compact street uses one bounded worker, reuses unchanged pages and rejects incomplete writes',async t=>{
  const database=new Map(),writes=[];
  let count=0,posted,failed=false,finished;
  const globals={
    navigator:{hardwareConcurrency:4,deviceMemory:2},
    __TILE_WORKER__:new Blob(['']),__STREET_REVISION__:'unit',
    requestIdleCallback(run){return setImmediate(run,{timeRemaining:()=>5})},
    self:{postMessage(data,transfer=[]){posted(structuredClone(data,{transfer}))}},
    indexedDB:{open(){
      const req={result:{transaction(){
        const reads=[];
        const tx={objectStore(){return {
          get(key){const q={result:structuredClone(database.get(key))};reads.push(q);return q},
          put(data,key){database.set(key,structuredClone(data));return {result:key}},
          delete(key){database.delete(key)}
        }}};
        queueMicrotask(()=>{for(const q of reads)q.onsuccess?.();tx.oncomplete()});
        return tx;
      }}};
      queueMicrotask(()=>req.onsuccess());return req;
    }},
    Worker:class{
      constructor(){count++;assert.equal(count,1)}
      async postMessage(message,transfer){
        if(message.write)writes.push(message.page);
        posted=data=>this.onmessage({data:failed?null:data});
        await self.onmessage({data:structuredClone(message,{transfer})});
      }
      terminate(){count--;finished?.()}
    }
  };
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  await import('../src/tile-worker.js');
  const {ground,events,brushes}=street(),layer=ground.layers[0];
  const cache=idleTiles({events},ground,true,()=>true,true);
  t.after(()=>cache.clear());
  async function save(){
    layer.hidden=new Uint8Array([0,1]);layer.count=1;
    const done=new Promise(resolve=>{finished=resolve});
    cache.savePrefix();cache.changed();
    await done;finished=null;
    layer.hidden=null;layer.count=0;
    assert.equal(count,0);
  }
  const read=()=>previewTiles(events,true,true).ready;
  await save();
  assert.equal(writes.length,8);
  const initial=await read();
  assert.equal(await previewTiles(events,true,false).ready,undefined);
  assert.equal(matchTiles(initial,events,ground,brushes).size,96);
  assert.equal(initial.rows[0].parts[0].data.position.length,12);
  assert.equal(count,0);
  cache.adopt(initial.header.pages);
  const last=[...ground.cells].at(-1).patch.children[0];
  last.geometry=last.geometry.clone();
  failed=true;await save();failed=false;
  assert.equal(writes.length,9);
  assert.notEqual(writes[8],writes[7]);
  assert.deepEqual((await read()).header.pages,initial.header.pages);
  events[7].seed++;
  assert.equal(await read(),undefined);
  events[7].seed--;
  const entry=database.get('street.head');
  entry.pages[0].size=64*1048576;
  assert.equal(await read(),undefined);
  entry.pages[0].size=initial.header.pages[0].size;
  database.get('street.'+writes[0]).skeleton[0].parts.length=0;
  assert.equal(await read(),undefined);
  assert.equal(count,0);
  assert.equal(layer.hidden,null);
});

test('a restored prefix preserves interleaved props and pays only the remaining replay cost',async()=>{
  const {data,events,ground,brushes}=street();
  const prop={recipe:{tag:30}},tail={cell:{x:0,y:0,z:180},up:[0,0,1],vol:30,stroke:{links:[]}};
  events.splice(7,0,prop);events.push(tail);brushes.set(tail,{r:1});
  const tiles=matchTiles(data,events,ground,brushes);
  assert.equal(prefixEnd(events,brushes),tail);
  let plans=0,restored=0;
  ground.plan=cell=>{plans++;assert.equal(cell.z,180);return {}};
  const applied=[];
  for await(const item of restoreOrder(events,ground,{enabled:false},()=>assert.fail(),1,brushes,null,tiles)){
    if(item.tile)restored++;
    applied.push(item.event);
  }
  assert.deepEqual(applied,events);
  assert.equal(plans,1);assert.equal(restored,96);
});
