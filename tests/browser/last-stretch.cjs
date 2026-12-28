// Restore a real browser checkpoint through the ordinary page format,
// pause the first animation callback, then use the normal game stepper.
const {join}=require('node:path');
const {biteLog}=require('../../src/bite-log.js');
module.exports=async({page,ev,assert,load,log,read,dir,snap,data,logJSON,flags})=>{
 const {here,version}=JSON.parse(read(join(dir,data+'.json'),'utf8'));
 const items=new Map();
 const storage={getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
 biteLog(storage).write(version,here);
 assert.deepEqual(biteLog(storage).read().here,here);
 await page.addInitScript(rows=>{
   if(location.protocol!=='file:')return;
   localStorage.clear();for(const [k,v] of rows)localStorage.setItem(k,v);
   const raf=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=fn=>{
     if(!window.lane?.ready)return raf(fn);
     window.requestAnimationFrame=raf;window.manualStep=true;return 0;
   };
 },[...items]);
 await load(false,true);
 assert(await ev('window.manualStep&&lane.route.canSave'));
 assert.equal(await ev('lane.route.score.bites'),here.events.length);
 await ev('('+read(join(dir,'roam.js'),'utf8')+')()');
 await ev(()=>{
   const g=lane.game,grab=g.hand.grab;
   window.contacts=[];
   g.hand.grab=b=>{
     const result=grab(b);
     contacts.push({n:lane.route.score.bites+1,closed:b.bit.closed,compound:!!b.bit.tool.params[7].compound,volume:b.bit.volume,
       mesh:b.bit.root.children.length,ok:result,second:!!b.stroke.surfaceOnly,seed:b.seed});
     return result;
   };
 });
 if(flags.includes('landings'))await ev(()=>{
   const {game:g,route:r,world:w,cuts:k}=lane;
   const old=g.pick.edge;
   window.landings=[];
   g.pick.edge=(up,finish)=>{
     const samples=[],t0=performance.now();
     const landing=old(up,finish);
     samples.push(performance.now()-t0);
     // A second lookup should give exactly the same hit on warm buffers.
     const t1=performance.now(),repeat=old(up,finish);
     samples.push(performance.now()-t1);
     if(landing?!landing.equals(repeat):!!repeat)throw Error('unstable footing');
     landings.push({n:r.score.bites,up:up.toArray(),finish,target:landing?.toArray(),samples,
       cells:k.ground.cells.size,patches:k.ground.root.children.length,ground:w.orbit.ground});
     return landing;
   };
 });
 const start=here.events.length;
 let bite;
 for(let i=0;i<520;i++){
   bite=await ev('roam.attempt()');
   if(i<2||i%12===0||bite.miss>=2||bite.ratio===1)log('LAST',i,bite.n,bite.ratio,bite.valid,bite.started,bite.miss,bite.key,bite.wall);
   if(bite.ratio>=1||bite.miss>=18)break;
 }
 const record=await ev('({contacts,current:roam.summary(),can:lane.route.canSave,stored:JSON.parse(localStorage.getItem("earth-cake.scale.v1"))?.count})');
 if(flags.includes('landings')){
   const edge=await ev('window.landings');
   const times=edge.flatMap(q=>q.samples).sort((a,b)=>a-b);
   logJSON('landings',edge);
   log('LANDINGS',edge.length,'first',edge[0]?.n,'ms median',times[times.length>>1],'slowest',times.at(-1));
 }
 const actual=record.contacts.filter(c=>c.ok),retry=record.contacts.filter(c=>c.second);
 log('CONTACT',actual.length,'purchases',retry.length,'second passes',retry.filter(c=>c.ok).length,'recovered');
 logJSON('tail',record);
 await snap('finish');
 assert(record.can&&record.current.bites===record.stored);
 assert(bite.ratio===1&&bite.n>start,'Unfinished late route');
 assert(actual.length>=bite.n-start&&actual.every(c=>c.volume>0&&c.mesh));
 await ev('lane.game.undo();roam.run(.08)');
 assert(await ev('lane.route.here.ratio<1'));
 for(let a=0;a<6;a++)if((await ev('roam.attempt()')).ratio===1)break;
 assert.equal(await ev('lane.route.here.ratio'),1);
 await page.keyboard.press('g');
 await page.locator('.splits summary').click();
 await snap('record',true,350);
};
