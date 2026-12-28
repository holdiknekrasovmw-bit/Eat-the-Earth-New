// Run a complete game with just the normal camera, fork and upgrade inputs.
const {join}=require('node:path');
module.exports=async({page,ev,assert,load,snap,log,read,logJSON,write,file,flags,dir,data})=>{
 await load(false);
 await ev('('+read(join(dir,'roam.js'),'utf8')+')()');
 const max=Number(data)||10000;
 const stages=[1.65,3,5,8,13,20,30,50,80,115,180,300,520,950,1700,3200,6000,11500,22000,42000,80000,150000,275000,460000,680000,900000,1120000,1350000,1610000,1850000,2180000,2550000,3020000,3300000,3370000];
 const qsave=async()=>{
    const cp=await ev(()=>{
      const {camera:c,world:w,cuts:k,game:g,route:r}=lane;
      const here={...r.here,view:[...w.orbit.remember(),c.fov]};
      return {version:r.version||2,here,hits:[.29,.39,.5,.61,.71].map(x=>g.pick(x,.5)?.point?.toArray()),pose:c.position.toArray()};
    });
    logJSON('save'+cp.here.events.length,cp);
    log('CHECKPOINT',cp.here.events.length,JSON.stringify(cp.here).length);
 };
 let prev=0,step,prior;
 const stop=new Set([25,250,650,1000,1500,2000,2500,3000,3500,4000,4500,5000,5500]);
 const depths=[.001,.01,.1,.5,.9,.99];
 for(let i=0;i<max;i++){
   step=await ev('roam.attempt()');
   const {n,s,ratio,key,clock,prep,peak,miss,valid,floor,supported}=step;
   if(step.tool!==prior){log('TOOL',step.tool,n,clock,s,step.local,step.span);prior=step.tool}
   if(!(n%40)||miss>1||peak>540||prep>3500||ratio===1)log('Run',n,s.toFixed(3)+'x',(100*ratio).toFixed(5)+'%',key,clock+'s',prep,peak,'ms','miss',miss,'in reach',valid,'ground',floor.toFixed(2),'support',supported);
   if(!miss&&(stop.has(n)||ratio===1))await qsave();
   if(!miss&&ratio<1&&ratio>=depths[0]){
     const milestone=depths.shift();await qsave();
     log('EATEN',milestone,n,clock,s,ratio);
   }
   if(s>=stages[0]){
     const mark=stages.shift();log('SIZE',mark,n,clock,s,ratio);
     if(!flags.includes('quiet'))await snap('at'+mark);
   }
   if(n>=prev+100){
     prev=n;
     const stats=await ev(()=>{
       let bytes=0,v=0,m=0,patches=0;
       for(const h of lane.cuts.ground.cells){
         if(!h.patch)continue;
         patches++;
         for(const o of h.patch.children){
           const g=o.geometry;m++;v+=g.attributes.position.count;
           for(const b of Object.values(g.attributes))bytes+=b.array.byteLength;
           bytes+=g.index.array.byteLength;
         }
       }
       return {patches,m,vertices:v,mb:Math.round(bytes/1048576),heap:Math.round(performance.memory.usedJSHeapSize/1048576),points:lane.route.here.picks.length};
     });
     log('Status',n,s.toFixed(2)+'x',clock,JSON.stringify(stats));
     logJSON('',await ev('roam.summary()'));
   }
   if(ratio>=1||miss>=18)break;
 }
 const state=await ev('roam.summary()');logJSON('',state);delete state.entries;log('DONE',JSON.stringify(state));await snap('end');
 if(state.ratio===1)assert(!await ev('lane.game.active'));
 assert(await ev('lane.game.prep.enabled')||flags.includes('localcut')||!flags.includes('threaded'));
 assert.equal(state.scenes,1);assert.equal(state.cameras,1);
 if(max>=10000){
   assert.equal(state.ratio,1);
   assert(state.seconds>=2*3600,'A normal complete route should reach at least two hours of active play');
 }
 if(state.ratio===1){
   await ev('lane.game.undo();roam.run(.08)');await snap('undoEnd');
   const undone=await ev('[lane.route.here.ratio,lane.route.score.bites,lane.camera.bodySize]');
   log('UNDO',undone);assert(undone[0]<1&&undone[1]===state.bites-1);
   let end;
   for(let a=0;a<6;a++){end=await ev('roam.attempt()');if(end.ratio===1)break}
   log('RETAKE',JSON.stringify(end));await snap('redoEnd');
   assert.equal(end.ratio,1);// The walking player can target another nearby sliver after undo.
   assert(end.n>=state.bites&&end.n<state.bites+6);
 }
};
