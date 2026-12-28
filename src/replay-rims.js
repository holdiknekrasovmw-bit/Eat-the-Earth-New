// A saved street can be cut several times along one seam. The lining
// workers can finish before the houses, physics and shaders are ready.
// Use any gap to clip the first overlapping batch on each new mesh.
// This is scratch space for one load. Nothing is written to the save.
export const trimStride=8;

export function overlaps({min:a,max:b},{min,max},projected){
  return a.x<=max.x&&b.x>=min.x&&a.z<=max.z&&b.z>=min.z&&
    (projected||a.y<=max.y&&b.y>=min.y);
}

export function prepareRims(jobs,workers,rims,edges){
  const list=[...jobs.values()];
  const cursor=[0,0];
  let closed=false,remaining=64*1024*1024;
  async function clip(worker,i,geometry,sheet,projected){
    if(!geometry||closed||remaining<=0||worker.enabled===false)return;
    if(!geometry.boundingBox)geometry.computeBoundingBox();
    const tools=[],surfaces=[];
    // Only look a few batches ahead. Out-of-order or skipped events
    // cannot affect the world until restore verifies the inputs again.
    let end=Math.min(list.length,i+1+trimStride*4);
    for(let j=i+1;j<end;j++){
      const {tool,triangles}=list[j].estimate;
      if(!overlaps(geometry.boundingBox,tool.box,projected))continue;
      if(!tools.length)end=Math.min(end,j+trimStride-j%trimStride);
      tools.push(tool);
      if(projected)surfaces.push(triangles);
    }
    if(!tools.length)return;
    const radius=list[i].estimate.tool.r;
    const [result]=await worker.trim([{geometry,sheet,projected}],radius,tools,surfaces);
    if(closed||remaining<=0)return;
    if(result){
      remaining-=result.index.array.byteLength;
      for(const a of Object.values(result.attributes))remaining-=a.array.byteLength;
      if(remaining<0)return;
    }
    rims.set(geometry,{radius,sheet,projected,tools,surfaces,result});
  }
  // Don't hold the first linings behind the final lot batch. Each
  // worker has at most one lining and one pavement mesh in flight.
  async function run(worker,lane){
    while(!closed&&remaining>0&&worker.enabled!==false&&cursor[lane]<list.length){
      const i=cursor[lane]++,job=list[i];
      if(!lane){
        const lining=await job.pending;
        await clip(worker,i,lining?.cavity,false,false);
      }else{
        const coat=await job.coating;
        if(coat)for(const [o,hit] of coat){
          if(hit?.rest)await clip(worker,i,hit.rest,true,!o.earthLayer&&!edges.has(o));
        }
      }
    }
  }
  // A failed prediction never enters the map. The ordered replay can
  // always send the original meshes again, even on a worker failure.
  function close(){closed=true;list.length=0}
  for(const worker of workers)if(worker.trim){
    for(let lane=0;lane<2;lane++)run(worker,lane).catch(close);
  }
  return close;
}
