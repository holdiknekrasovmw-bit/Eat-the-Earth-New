// Replay the same checkpoint both ways and compare all the geometry inside
// every hole before the player moves. These are isolated file:// profiles.
const {join}=require('node:path');
module.exports=async({page,ev,wait,assert,load,snap,log,read,dir,data})=>{
 const [source,...stops]=data.split(',');
 assert(stops.length);
 for(const id of stops){
   const {here,version}=JSON.parse(read(join(dir,source+'save'+id+'.json'),'utf8'));
   let baseline;
   await page.addInitScript(({id,seed})=>{
     if(location.protocol!=='file:'||new URLSearchParams(location.search).get('rebuild')!==id)return;
     localStorage.clear();localStorage.setItem('earth-cake.scale.v1',seed);
     function check(){
       if(!window.lane?.ready)return requestAnimationFrame(check);
       const {game:g,cuts:k,route:r}=lane;
       const elapsed=performance.now();
       function inspect(buffer){
         const view=new Uint32Array(buffer.buffer,buffer.byteOffset,buffer.length*buffer.BYTES_PER_ELEMENT>>2);
         let sum=0,weight=0;
         for(let i=0;i<view.length;i++){
           sum=(sum+view[i])>>>0;weight=(weight+sum)>>>0;
         }
         return [view.length,sum,weight,buffer.at(-1)];
       }
       let vertices=0,meshes=0;
       const patches=Array.from(k.ground.cells,c=>c.patch?.children.map(o=>{
         const m=o.geometry;
         vertices+=m.attributes.position.count;meshes++;
         return [inspect(m.index.array),...Object.keys(m.attributes).sort().map(key=>inspect(m.attributes[key].array))];
       }));
       const hits=[.29,.39,.5,.61,.71].map(x=>g.pick(x,.5)?.point?.toArray()??null);
       window.compare={elapsed,threaded:g.prep.enabled,body:r.absolute,fork:r.extras.gear.current.id,
        score:r.score.cal,bites:r.score.bites,perks:r.here.picks,vertices,meshes,hits,patches};
     }
     requestAnimationFrame(check);
   },{id,seed:JSON.stringify({here,version})});
   for(const threaded of [false,true]){
     await load(false,true,'&rebuild='+id+(threaded?'':'&localcut'));
     await page.waitForFunction('window.compare');
     const {elapsed,threaded:method,...state}=await ev('compare');
     log('RESTORE',id,method?'threaded':'local',Math.round(elapsed),state.vertices,state.meshes,state.fork);
     assert.equal(method,threaded);assert.equal(state.bites,here.events.length);
     if(!baseline)baseline=state;
     else{
       assert.equal(baseline.patches.length,state.patches.length);
       for(const [i,p] of baseline.patches.entries())assert.deepEqual(state.patches[i],p,'Mismatched patch '+i);
       delete baseline.patches;delete state.patches;
       assert.deepEqual(state,baseline);
       log('IDENTICAL',id,'geometry, five rays, size, scores, upgrades and fork');
       await snap(id+'faster',false,150);
     }
     await page.goto('about:blank');await wait(240);
   }
 }
};
