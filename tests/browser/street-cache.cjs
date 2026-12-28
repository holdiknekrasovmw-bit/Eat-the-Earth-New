// Compare a complete replay against an exact street checkpoint, then
// append a new cut. Use isolated profiles, with a recorded street save.
const {resolve}=require('node:path');
module.exports=async({page,ev,assert,load,log,read,dir,data})=>{
  const seed=JSON.parse(read(resolve(dir,data),'utf8'));
  const count=seed.here.events.length;
  const cells=seed.here.events.filter(e=>e.cell).length;
  assert(cells>=96);
  await page.addInitScript(text=>{
    if(location.protocol!=='file:')return;
    localStorage.clear();localStorage.setItem('earth-cake.scale.v1',text);
  },JSON.stringify(seed));
  function compare(){
    const {cuts,route}=lane,g=cuts.ground;
    function checksum(a){
      const v=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
      let s=0,t=0;
      for(let i=0;i<v.length;i++){s=s+v[i]>>>0;t=t+s>>>0}
      return [a.constructor.name,v.length,s,t];
    }
    const meshes=Array.from(g.cells,t=>t.patch.children.map(o=>{
      const {attributes,index}=o.geometry;
      return [o.material.recipe,o.material.streetTier,o.sheet?.order,checksum(index.array),
        ...Object.keys(attributes).sort().map(k=>checksum(attributes[k].array))];
    }));
    const masks=g.layers.map(f=>f.count?[f.o.visible,checksum(f.o.geometry.index.array)]:null);
    const depths=Array.from(g.cells,({tool:{o}})=>g.drop(o.x,o.z));
    return {meshes,masks,depths,cal:route.score.cal,count:route.score.bites};
  }
  await load(false,true,'&threaded');
  const original=await ev(compare);
  assert.equal(original.count,count);
  const pages=await ev(async()=>{
    const db=await new Promise(resolve=>{
      const request=indexedDB.open('earth-cake.replay',1);
      request.onsuccess=()=>resolve(request.result);
    });
    for(let n=0;n<300;n++){
      const head=await new Promise(resolve=>{
        const q=db.transaction('series').objectStore('series').get('street.head');
        q.onsuccess=()=>resolve(q.result);
      });
      if(head){db.close();return head.pages.length}
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    db.close();
  });
  assert.ok(pages,'No street snapshot');
  await page.reload({waitUntil:'commit'});
  await page.waitForFunction(()=>window.lane?.ready);
  assert.equal(await ev(()=>lane.cuts.ground.restored),Math.min(1536,cells));
  const restored=await ev(compare);
  for(let i=0;i<cells;i++)assert.deepEqual(restored.meshes[i],original.meshes[i],'patch '+i);
  assert.deepEqual(restored.masks,original.masks);
  assert.deepEqual(restored.depths,original.depths);
  assert.equal(restored.cal,original.cal);
  assert.equal(restored.count,count);
  log('IDENTICAL',pages,'pages',cells,'excavations, surface buffers, pavement masks, heights and calories');
  if(cells>1536)return;
  // Take a real overlapping cut using the restored cells before Undo.
  const after=await ev(async()=>{
    const {game,cuts,route,nav}=lane;
    const o=[...cuts.ground.cells][0].tool.o;
    nav.setPose([o.x,o.y+1.8,o.z+.12,o.x,o.y,o.z,58]);
    if(!game.take(.5,.5))throw Error('Missed old cut');
    const until=performance.now()+8000;
    while(game.active){
      if(performance.now()>until)throw Error('Stalled cut');
      await new Promise(requestAnimationFrame);
    }
    const result=route.score.bites;
    game.undo();
    return result;
  });
  assert.equal(after,count+1);
  const undo=await ev(compare);
  assert.deepEqual(undo,original);
  log('IDENTICAL','continued cutting and undo');
};
