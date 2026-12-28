import {releaseCut} from './cut-lifetime.js';
import {V} from './lib.js';
import {gather} from './crust.js';
import {overlaps,trimStride} from './replay-rims.js';

// Only predict the expensive interior of a cut. Terrain masks, loose
// objects and the collision map always change in the original bite order.
// A saved brush with links already carries its exact shape, so adjacent
// strokes can be sampled on separate workers before either one lands.
function input(event){
  if(!event.cell)return {event};
  const {cell,stroke}=event;
  return {event,cell:{...cell,entry:cell.entry&&V().fromArray(cell.entry)},
    up:V().fromArray(event.up),stroke:stroke?.links?{...stroke,restoring:event.vol}:stroke};
}

function same(a,b){
  if(a===b)return true;
  if(!a||!b||a.length!==b.length)return false;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
  return true;
}

function sameProfile(a,b){
  return a===b||!!(a&&b&&a.cap===b.cap&&same(a.data,b.data)&&same(a.low,b.low)&&same(a.owners,b.owners)&&sameProfile(a.ground,b.ground));
}

function predict(queue,item,ground,worker,brushes){
  const {cell,event,up,stroke}=item;
  const saved=brushes?.get(event);
  const intersects=(a,b)=>a.o.distanceToSquared(b.o)<(a.max+b.max)**2;
  // Project a second cut through a wall as a continuation if a touching
  // brush is still being prepared. The committed plan verifies it below.
  const pending=!!saved&&queue.some(job=>intersects(job.estimate.tool,saved));
  const plan=ground.plan(cell,event.seed,up,stroke,false,saved,null,pending);
  const {tool,older}=plan;
  for(const job of queue){
    const prior=job.estimate.tool;
    if(intersects(prior,tool))older.push(prior);
  }
  if(older.length>14)older.sort((a,b)=>(a.o.distanceTo(tool.o)-a.r)-(b.o.distanceTo(tool.o)-b.r));
  return {item,estimate:plan,pending:worker.reline(plan)};
}

// The original bounds, masks and brush history stay on the main thread.
// Only the replaceable triangles inside old patches are independent.
// Gather a bounded batch so a strip of pavement crossed by many bites
// travels to a worker once, and wait before any closed/legacy stroke.
function pendingTrims(nextWorker,limit,forecasts){
  const patches=new Map();
  const running=new Map();
  function add(tile,tool,triangles){
    if(!tile.patch.children.length)return;
    if(!patches.has(tile))patches.set(tile,{tools:[],surfaces:[]});
    const pending=patches.get(tile);
    pending.tools.push(tool);pending.surfaces.push(triangles);
  }
  async function finish(tile,{tools,surfaces}){
    const {patch}=tile;
    if(!patch)return;
    const objects=[],meshes=[],prepared=[];
    let paving=false;
    for(const o of patch.children){
      const g=o.geometry;
      if(!g.boundingBox)g.computeBoundingBox();
      const projected=!!o.sheet&&!o.edge&&!o.earthLayer;
      const intersects=tool=>overlaps(g.boundingBox,tool.box,projected);
      if(!tools.some(intersects))continue;
      // The exact, still-unmodified geometry and every touching brush
      // must match. A changed lot, a retired patch or a different batch
      // boundary simply takes the regular worker path.
      const forecast=forecasts?.get(g);
      if(forecast){
        forecasts.delete(g);
        let n=0,valid=forecast.projected===projected&&forecast.sheet===!!o.sheet&&forecast.radius===tile.tool.r;
        for(let i=0;valid&&i<tools.length;i++){
          if(!intersects(tools[i]))continue;
          valid=forecast.tools[n]===tools[i]&&(!projected||same(forecast.surfaces[n],surfaces[i]));
          n++;
        }
        if(valid&&n===forecast.tools.length){
          prepared.push([o,forecast.result]);continue;
        }
      }
      paving||=projected;
      objects.push(o);
      meshes.push({geometry:g,sheet:!!o.sheet,projected});
    }
    if(!objects.length&&!prepared.length)return;
    const changed=objects.length?await nextWorker().trim(meshes,tile.tool.r,tools,paving?surfaces:[]):[];
    for(const [o,result] of prepared){objects.push(o);changed.push(result)}
    if(tile.patch!==patch)return;
    for(const [i,g] of changed.entries()){
      if(g===undefined)continue;
      const o=objects[i];
      if(g){o.geometry.dispose();o.geometry=g}
      else {releaseCut(o);patch.remove(o)}
    }
  }
  async function flush(wait=true){
    // A dense curb can take much longer than neighboring patches. Order
    // updates to the same patch, but let all other patches run ahead.
    for(const [tile,cuts] of patches){
      const before=running.get(tile);
      const task=before?before.then(()=>finish(tile,cuts)):finish(tile,cuts);
      running.set(tile,task);
      // Keep a failed task in the map so the next barrier reports it.
      task.then(()=>{if(running.get(tile)===task)running.delete(tile)},()=>{});
    }
    patches.clear();
    if(wait)await Promise.all(running.values());
    else while(running.size>limit){
      // Bound the amount of copied geometry waiting on slower devices.
      await Promise.race([...running.values()].slice(0,8));
    }
  }
  return {add,flush};
}

// Early and late passes share a result map keyed by the live sheet.
export function addCoating(job,upcoming){
  const {coating}=job;
  job.coating=coating?Promise.all([coating,upcoming]).then(([road,lot])=>{
    if(!road)return lot;
    if(lot)for(const [o,hit] of lot)road.set(o,hit);
    return road;
  }):upcoming;
}

// Also handle small pools and cuts outside the early street pass.
// Use one spare worker so each layer keeps its own ordered private mask.
// The live mask still has to match every offset at commit time.
function streetCoatings(ground,worker){
  if(!worker?.resurface||!ground.layers)return;
  const lots=ground.layers.filter(f=>!f.blades&&!f.decoration&&
    (f.o.name==='Matcha turf'||f.o.name==='Lemon paving'||!f.o.name));
  const layers=lots.concat(ground.layers.filter(f=>f.o.name==='Subgrade'||f.o.name==='Road surface'));
  return job=>{
    const {estimate,item,coating}=job;
    const {tool,triangles}=estimate;
    if(job.lotsReady||item.stroke.closed||tool.r>.94||!worker.enabled)return;
    const fields=coating?lots:layers;
    const surfaces=estimate.surfaces?.filter(({f})=>fields.includes(f))||gather(fields,tool).surfaces;
    if(!surfaces.length)return;
    const upcoming=worker.resurface(tool,triangles,surfaces,true);
    addCoating(job,upcoming);
  };
}

export async function* restoreOrder(events,ground,prep,spawn,limit,brushes,early,tiles,capture){
  // The log applies each edit before advancing the physics world.
  // A replacement body gets its own entry. Never keep one across loads.
  const rigBounds=new WeakMap();
  const threaded=prep.enabled&&events.length>=96&&events.some(e=>e.cell&&e.stroke?.links&&!tiles?.has(e));
  const workers=early?.finish(ground,threaded?limit:0)||[];
  if(threaded){
    workers.unshift(prep);
    while(workers.length<limit)workers.push(spawn());
  }
  // A crowded patch can take much longer than a clean scoop. Send the
  // next job to the shortest live queue, rotating ties fairly. If all
  // workers have failed, the original cutter still retries locally.
  let round=0;
  function nextWorker(){
    let best=round,shortest=Infinity;
    for(let j=0;j<workers.length;j++){
      const i=(round+j)%workers.length,w=workers[i];
      if(!w.enabled)continue;
      const pending=w.pending??0;
      if(pending<shortest){best=i;shortest=pending}
      if(!pending)break;
    }
    round=(best+1)%workers.length;
    return workers[best];
  }
  const trims=workers.length>1&&workers.every(w=>w.trim)?pendingTrims(nextWorker,workers.length*24,early?.rims):null;
  const coat=streetCoatings(ground,workers[1]);
  const queue=[];
  let i=0,batch=0;
  try{
    while(i<events.length||queue.length){
      if(!queue.length&&tiles?.has(events[i])){
        const event=events[i++];
        yield {event,cell:event.cell,tile:tiles.get(event)};
        continue;
      }
      while(i<events.length&&queue.length<workers.length*3){
        const next=events[i];
        if(!next.cell||!next.stroke?.links||next.vol==null||tiles?.has(next))break;
        const ahead=early?.jobs.get(next);
        if(ahead){
          early.jobs.delete(next);
          queue.push({...ahead,item:input(next)});
        }else queue.push(predict(queue,input(next),ground,nextWorker(),brushes));
        coat?.(queue[queue.length-1]);
        i++;
      }
      if(!queue.length){
        const item=input(events[i++]);
        if(item.cell&&batch){await trims.flush();batch=0}
        if(brushes?.has(item.event))item.plan=ground.plan(item.cell,item.event.seed,item.up,item.stroke,false,brushes.get(item.event));
        yield item;continue;
      }
      const {item,estimate,pending,coating}=queue.shift();
      // Overlapping cuts can retire a previous patch, hide an object
      // or reveal different icing. Re-read the actual surface and older
      // brushes just before committing, using the same saved brush.
      const plan=ground.plan(item.cell,item.event.seed,item.up,item.stroke,false,estimate.tool,estimate);
      if(plan.tool.r>.94)plan.rigBounds=rigBounds;
      const result=await pending;
      if(result&&result.volume===item.event.vol&&same(estimate.older,plan.older)&&same(estimate.triangles,plan.triangles)
          &&sameProfile(estimate.profile,plan.profile)){
        if(coating)result.coating=await coating;
        plan.prepared=result;
      }else result?.cavity?.dispose();
      if(trims){
        // A severed landmark needs every previous rim in its committed
        // state before we partition it between the ground and the fall.
        if(item.stroke.closed||plan.tool.r>.94||plan.structures||plan.trees||item.event===capture){
          if(batch){await trims.flush();batch=0}
        }else{
          if(batch>=trimStride){await trims.flush(false);batch=0}
          plan.deferTrim=trims.add;batch++;
        }
      }
      item.plan=plan;
      yield item;
    }
  }finally{
    try{if(batch)await trims.flush()}
    finally{for(const worker of workers)if(worker!==prep)worker.dispose()}
  }
}
