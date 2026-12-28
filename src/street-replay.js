// The road and lots exist before the first house. Start the expensive
// filling jobs then, without waiting for the valley or the GPU. These are
// predictions only. Restore still applies cuts, masks and physics in order.
import {V} from './lib.js';
import {outward} from './earth-space.js';
import {spoon} from './tear.js';
import {gather,worldGeometry} from './crust.js';
import {scoopRadius} from './portions.js';
import {underlay} from './ground.js';
import {section} from './topography.js';
import {baker} from './baker.js';
import {addCoating} from './restore.js';
import {prepareRims} from './replay-rims.js';
import {resumeStroke} from './resume-stroke.js';

export function replayThreads(count,cores){
  return Math.min(6,Math.ceil(count/64),Math.max(1,(cores||2)-1));
}

function pavement(group,fields,lots=false){
  group.updateMatrixWorld(true);
  group.traverse(o=>{
    if(!o.isMesh||o.regions||o.isInstancedMesh||!o.geometry.index||o.material.polygonOffset)return;
    if(o.name==='Subgrade'){
      underlay(o);
    }else if(!['Road surface','Matcha turf','Lemon paving',''].includes(o.name))return;
    const f=section(o);
    // The final lot batch stores sidewalk joints as Float32 in lot space
    // first. Match that rounding so exact replay checks can reuse the cut.
    if(lots&&!o.name&&o.parent?.parent===group){
      const parent=o.parent.matrixWorld;
      const local=parent.clone().invert().multiply(o.matrixWorld);
      const geometry=worldGeometry({geometry:o.geometry,matrixWorld:local});
      f.world=worldGeometry({geometry,matrixWorld:parent});
      f.box=geometry.boundingBox.clone().applyMatrix4(parent);
    }
    // As in ground.plan, project flat paint and cut curb faces in 3D.
    f.edge=f.box.max.y-f.box.min.y>.085;
    f.primary=!lots;
    fields.push(f);
  });
}

export function previewStreet(events,lite,cores,spawn=()=>baker(true),size){
  // Leave at least one core for the landscape and one for the main
  // thread. Do not speculate on long-retired patches or legacy cuts.
  if(cores<4||events.length<96)return;
  const limit=Math.min(replayThreads(events.length,cores)-1,cores-3,lite?2:5);
  if(limit<1)return;
  const list=[],budget=limit*(lite?48:cores>=12?208:168);
  for(const event of events){
    const {cell,stroke}=event;
    if(!cell)continue;
    if(!stroke?.links||event.vol==null||stroke.biteScale*scoopRadius>350)return;
    if(list.length>=budget||stroke.closed||stroke.biteScale*scoopRadius>.94)continue;
    // Include both cross streets and their sidewalks. The final pass
    // still compares the sampled triangles before using a prediction.
    if(Math.abs(cell.x)>46||Math.abs(cell.z)>49||Math.abs(cell.y)>4)continue;
    list.push(event);
  }
  if(list.length<64)return;
  const jobs=new Map(),brushes=new Map(),pool=[];
  const rims=new WeakMap(),edges=new WeakSet();
  let stopped=false,pavementWorker,finalLots,stopRims;
  function forecast(){
    if(!lite&&finalLots&&brushes.size===list.length&&!stopRims)stopRims=prepareRims(jobs,pool,rims,edges);
  }
  // House batching replaces lot meshes. Send the replacement sheets as
  // soon as they exist, in the same order as the original road masks.
  function coatLots(job){
    const {tool,triangles}=job.estimate;
    const {surfaces}=gather(finalLots,tool);
    job.lotsReady=true;
    if(!surfaces.length)return;
    addCoating(job,pavementWorker.resurface(tool,triangles,surfaces,true));
  }
  function lots(blocks){
    if(!pavementWorker||stopped||finalLots)return;
    finalLots=[];
    for(const block of blocks)pavement(block,finalLots);
    for(const f of finalLots)if(f.edge)edges.add(f.o);
    for(const job of jobs.values())coatLots(job);
    forecast();
  }
  function start(road,staging){
    const fields=[];
    pavement(road,fields);pavement(staging,fields,true);
    for(const f of fields)if(f.edge)edges.add(f.o);
    for(let i=0;i<limit;i++){
      const worker=spawn();
      if(!worker.enabled)break;
      pool.push(worker);
    }
    if(!pool.length)return;
    const liners=pool.length>=4?pool.slice(1):pool;
    pavementWorker=liners===pool?null:pool[0];
    let offset=0;
    function schedule(){
      if(stopped)return;
      const until=performance.now()+(lite?7:12);
      do{
        const event=list[offset++],{cell,seed,up,stroke}=event;
        const p=V(cell.x,cell.y,cell.z),scale=stroke.biteScale||1;
        const tool=spoon(p,cell.entry?V().fromArray(cell.entry):outward(p),V().fromArray(up),
          scoopRadius*scale,seed,true,1,resumeStroke(event,size),cell.key,stroke.links);
        // Match profileDepth's street band. Even a stroke centred well
        // below the pavement can cross the surface or affect later cuts.
        // Save its shape for those cuts, leaving deep linings to terrain.
        if(tool.box.max.y<=-.54||tool.box.min.y>=.44){
          brushes.set(event,tool);
          continue;
        }
        const older=[];
        for(const previous of brushes.values()){
          if(tool.o.distanceToSquared(previous.o)<(tool.max+previous.max)**2)older.push(previous);
        }
        if(older.length>14)older.sort((a,b)=>(a.o.distanceTo(tool.o)-a.r)-(b.o.distanceTo(tool.o)-b.r));
        const {triangles,surfaces}=gather(fields,tool);
        const estimate={tool,older,triangles,step:.028*scale,profile:null};
        const pending=liners[(offset-1)%liners.length].reline(estimate,true);
        const coating=pavementWorker?.resurface(tool,triangles,surfaces);
        const job={estimate,pending,coating};
        if(finalLots)coatLots(job);
        jobs.set(event,job);
        brushes.set(event,tool);
      }while(offset<list.length&&performance.now()<until);
      if(offset<list.length)setTimeout(schedule,0);
      else forecast();
    }
    schedule();
  }
  function finish(ground,n){
    stopped=true;
    stopRims?.();
    const workers=pool.splice(0,Math.max(0,n-1));
    if(pool.length)jobs.clear();
    for(const w of pool)w.dispose();
    for(const w of workers)w.useTerrain(ground);
    return workers;
  }
  return {start,lots,finish,brushes,jobs,rims};
}
