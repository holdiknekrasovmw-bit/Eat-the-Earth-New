const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium,webkit,devices}=require('playwright');
const [target='dist',tag='phone',test='first',device='iPhone 13',flags='',speed='1',rate='0']=process.argv.slice(2);
const folder=path.resolve(target);
const out=path.resolve(process.env.MOBILE_RESULTS||'mobile-results');
assert(/^[a-zA-Z0-9_-]+$/.test(tag));
assert(['first','hands','frame','handoff','link','memory','worker','late','ending','webgpu','world','excavation','leaderboard'].includes(test));
assert(devices[device]?.hasTouch,'Choose a Playwright touch device');
fs.mkdirSync(out,{recursive:true});
const types={html:'text/html;charset=utf-8',webp:'image/webp',jpg:'image/jpeg',js:'text/javascript',bin:'application/octet-stream',mp3:'audio/mpeg'};
const stamp=Date.now(),log=(...s)=>console.log(((Date.now()-stamp)/1000).toFixed(2),...s);
const bad=[],notes={},requests=[],name=(s,ext='jpg')=>path.join(out,tag+'-'+s+'.'+ext);
let fault;
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://local').pathname;
 if(url==='/wrap'){
   res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><style>*{margin:0;border:none}</style><iframe sandbox="allow-scripts allow-same-origin" width="100%" height="100%" src="/?'+flags+'"></iframe>');return;
 }
 const file=path.join(folder,url==='/'?'index.html':url),bytes=file.startsWith(folder+'/')&&fs.existsSync(file)&&fs.statSync(file).isFile()?fs.statSync(file).size:0;
 if(!bytes){res.writeHead(404);res.end();return}
 requests.push({url,bytes,ts:Date.now()-stamp});
 if(fault?.(req,res,url))return;
 res.writeHead(200,{'Content-Length':bytes,'Cache-Control':'public, max-age=86400','Content-Type':types[file.split('.').at(-1)]||'application/octet-stream'});
 fs.createReadStream(file).pipe(res);
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url=target.endsWith('html')?require('node:url').pathToFileURL(folder).href+'?'+flags:'http://127.0.0.1:'+server.address().port+'/?'+flags;
  const wk=!!process.env.WEBKIT;
  const browser=wk?await webkit.launch({headless:true}):await chromium.launch({headless:true,channel:'chrome',args:['--disable-background-networking','--mute-audio','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
  try{
    const {defaultBrowserType,...props}=devices[device]||{};
    const p=await browser.newPage({...props,locale:'en-US'});
    const cdp=wk?null:await p.context().newCDPSession(p);
    p.setDefaultTimeout(90000);
    if(cdp&&+speed>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:+speed});
    if(cdp&&+rate>0)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:60,downloadThroughput:+rate*125000,uploadThroughput:128000});
    const ev=p.evaluate.bind(p),wait=p.waitForTimeout.bind(p),snap=(s)=>p.screenshot({path:name(s),quality:90,scale:'css'}),until=(s,t=90000)=>p.waitForFunction(s,null,{timeout:t}),tap=async(selector)=>{await p.locator(selector).first().tap({timeout:12000});await wait(130)};
    const save=async(s,data)=>fs.writeFileSync(name(s,'json'),JSON.stringify(data,null,2));
    p.on('crash',()=>{bad.push('crash');log('CRASH')});
    p.on('pageerror',e=>{bad.push('page:'+e.message.slice(0,180));log('ERROR',e.message.slice(0,280))});
    p.on('console',c=>{
       const msg=c.text().slice(0,240);
       if(c.type()==='error'||/GPUValidationError|device was lost/i.test(msg))bad.push(msg);
       if(['warning','error','info'].includes(c.type())||process.env.VERBOSE)log(c.type(),msg);
    });
    p.on('requestfailed',r=>log('FAIL',r.url().slice(0,128),r.failure()?.errorText));
    await p.addInitScript(({cores})=>{
      // All audio stays in this isolated test page.
      if (window.AudioNode) {
        const connect=AudioNode.prototype.connect;
        AudioNode.prototype.connect=function(output,...args){
          if(output===this.context.destination){window.redirections=(window.redirections||0)+1;return output}
          return connect.call(this,output,...args);
        };
      }
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args){this.muted=true;return play.call(this,...args)};
      Object.defineProperty(navigator,'hardwareConcurrency',{value:cores});Object.defineProperty(navigator,'deviceMemory',{value:cores<=4?3:8});
      window.stats={frames:[],long:[],marks:{}};
      if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(l=>stats.long.push(...l.getEntries().map(t=>[Math.round(t.startTime),Math.round(t.duration)]))).observe({type:'longtask'});
      let before=0;
      requestAnimationFrame(function cb(t){if(before)stats.frames.push([Math.round(t),Math.round(t-before)]);before=t;requestAnimationFrame(cb)});
    },{cores:Number(process.env.CORES)||4});
    const diag=async(label)=>{
     const data=await ev(label=>{
      stats.marks[label]=performance.now();const l=globalThis.lane;
      const entries=Object.fromEntries(performance.getEntriesByType('resource').map(e=>[e.name.split('/').pop(),e.transferSize]));
      const ms=stats.frames.slice(-60).map(p=>p[1]).sort((a,b)=>a-b);
      return {label,t:Math.round(performance.now()),heap:Math.round((performance.memory?.usedJSHeapSize||0)/1048576),drawing:l?.info().drawing,triangles:l?.info().visible,calls:l?.info().render,bites:l?.route.score.bites,slow:stats.long.length,longest:Math.max(0,...stats.long.map(e=>e[1])),p50:ms[Math.floor(ms.length/2)],p95:ms[Math.floor(ms.length*.95)],MBytes:(Object.values(entries).reduce((a,b)=>a+b,0)/1e6).toFixed(2)};
     },label);
     if(cdp){let usage=await cdp.send('Runtime.getHeapUsage');data.buffers=Math.round(usage.backingStorageSize/1048576);data.heapJS=Math.round(usage.usedSize/1048576)}
     data.network=(requests.reduce((a,{bytes})=>a+bytes,0)/1e6).toFixed(2);notes[label]=data;log(JSON.stringify(data));
    };
    const ready=async()=>{await until('window.lane?.ready||window.failed');assert(!await ev('window.failed'))};
    const touch=(type,list=[])=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:list.map(([x,y,id=1])=>({x,y,id,radiusX:4,radiusY:4,force:1}))});
    try{
      await require('./'+test+'.cjs')({p,browser,ev,wait,snap,until,tap,save,log,ready,diag,url,cdp,touch,requests,bad,setFault(f){fault=f},assert,name,folder,props});
      assert.deepEqual(bad,[]);log('PASS',tag);
    }catch(e){
      await snap('error').catch(()=>{});throw e
    }finally{
      await save('run',{requests,bad,notes,stats:await ev('window.stats').catch(()=>null)});
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,1350));process.exitCode=1}).finally(()=>{server.closeAllConnections();server.close()});
