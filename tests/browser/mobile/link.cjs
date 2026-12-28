module.exports=async({p,ev,url,diag,log,ready,snap,until,tap,wait,assert,save,bad,setFault,requests})=>{
 const broken=new Set();
 let n=0;
 setFault((req,res,path)=>{ if(path.startsWith('/assets/small-')&&broken.size<2)broken.add(path); if(broken.has(path)){n++; res.writeHead(503);res.end();return true} });
 await p.goto(url,{waitUntil:'commit'});await p.locator('#menuPlay').waitFor();await diag('menu');
 await tap('#menuPlay');await p.locator('#gameFileRetry').waitFor({timeout:16000});await wait(1100);await snap('blocked');assert(n>=4);
 assert.equal(await p.locator('#gameFileRetry').count(),1);
 setFault(null);await tap('#gameFileRetry');await ready();await wait(1800);await diag('ready');await snap('film');
 await p.touchscreen.tap(190,260);await until('lane.nav.enabled');await wait(800);await diag('play');await snap('play');
 await p.touchscreen.tap(210,330);await until('lane.route.score.bites===1&&!lane.game.active',15000);
 assert.equal(await p.locator('#gameFileRetry').count(),0);
 for(let k=bad.length-1;k>=0;k--)if(/503|service unavailable/i.test(bad[k]))bad.splice(k,1);
 const docs=requests.filter(x=>x.url==='/').length;log('document requests',docs,'injected failures',n);
 assert.equal(docs,1);
};
