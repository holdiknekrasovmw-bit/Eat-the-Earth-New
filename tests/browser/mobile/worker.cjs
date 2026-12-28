module.exports=async({p,ev,url,diag,log,ready,snap,until,tap,wait,assert,save,bad,setFault,requests})=>{
 await p.addInitScript(()=>{
  let send=Worker.prototype.postMessage;
  globalThis.mirror={warm:0,cuts:0,n:0};
  Worker.prototype.postMessage=function(job,...rest){
   const d=job?.data;
   for(const [key,list] of [['warm',d?.preload?.fields],['cuts',d?.added]]){
    if(!Array.isArray(list))continue;
    for(const it of list)if(it.paint&&it.indices){
      mirror[key]+=it.indices.byteLength+Object.values(it.paint).reduce((n,m)=>n+m.byteLength,0);mirror.n++;
    }
   }
   return send.call(this,job,...rest);
  }
 });
 await p.goto(url,{waitUntil:'commit'});await ready();await until('window.lane?.nav.enabled',12000);await wait(800);await diag('ready');
 await ev(()=>{
  const {route,nav,camera,game,cuts}=lane;
  if(route.canSave||!route.extras.testGear()||!route.extras.equip('ember'))throw Error('Wrong preview');
  game.ui.stats();
  nav.step=()=>{};
  const tree=cuts.tags.find(t=>t.kind==='tree'&&Math.abs(t.frame.elements[12]+47.235)<.01&&Math.abs(t.frame.elements[14]-15.5)<.01);
  const base=camera.position.clone().setFromMatrixPosition(tree.frame);
  const at=(x,y,z)=>[base.x+x,base.y+y,base.z+z];
  nav.setPose([...at(9,9,3),...at(0,1,0),61]);
 });
 await wait(250);await snap('initial');log('pick',await ev('lane.game.pick(.5,.5)?.bit?.tag.kind'));
 await p.touchscreen.tap(200,325);await until('lane.route.score.bites>0&&!lane.game.active',20000);await wait(7000);await diag('cut');log('mirror',await ev('mirror'));await snap('cut');
 await p.touchscreen.tap(200,325);await wait(1500);await diag('second');log('mirror',await ev('mirror'));
 assert.equal(await ev('lane.route.score.bites'),2);
 assert((await ev('mirror.warm'))<20*1024*1024,'The worker preloaded more than 20 MiB of geometry');
};
