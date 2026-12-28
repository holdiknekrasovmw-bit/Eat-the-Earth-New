// Headless regression harness for the two standalone games. No server needed.
const {chromium}=require('playwright');
const {readFileSync:read,writeFileSync:write}=require('node:fs');
const {join,resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const [type='journey',tag='run_',w='948',flags='lite&threaded&shadow=1760&ahead',data='',ht='']=process.argv.slice(2);
const width=Number(w),height=Number(ht)||Math.floor(width*.625);
const start=Date.now(),log=(...a)=>console.log(((Date.now()-start)/1000).toFixed(2),...a);
const file=(name,ext='jpg')=>join(__dirname,tag+name+'.'+ext);
const logJSON=(name,raw)=>write(file(name,'json'),JSON.stringify(raw));
const output=join(__dirname,'../..');
async function main(){
 const browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-background-networking','--mute-audio','--enable-unsafe-swiftshader']});
 try{
   const page=await browser.newPage({viewport:{width,height}});
   page.setDefaultTimeout(300000);
   const ev=page.evaluate.bind(page),wait=page.waitForTimeout.bind(page),errors=[];
   page.on('crash',()=>{log('CRASH');errors.push('crash')});
   page.on('pageerror',e=>{log('EXCEPTION',e.message.slice(0,300));errors.push(e.message.slice(0,180))});
   page.on('console',c=>{
     const msg=c.text();
     if(c.type()==='error'||/GPUValidationError|device was lost/i.test(msg))errors.push(msg.slice(0,220));
     if(['warning','error','debug','info'].includes(c.type()))log(c.type(),msg.slice(0,270));
   });
   async function load(preview=false,auto=false,extra=''){
     const game=join(output,'The Earth Is Cake - '+(type==='neighbors'?'Neighbors':preview?'Scale Test':'True Scale')+'.html');
     const legacy=auto&&!new URLSearchParams(flags).has('menu')?'skipmenu&':'';
     await page.goto(pathToFileURL(resolve(game)).href+'?'+(auto?legacy:'frames&')+flags+extra,{waitUntil:'domcontentloaded'});
     await page.waitForFunction('window.lane?.ready||window.failed');
     assert(!(await ev('window.failed')));
     log('READY',await ev('({gpu:lane.info().gpu,renderer:lane.info().revision,canvas:lane.info().drawing,preview:!!lane.lab,storage:lane.route.canSave,video:typeof VideoEncoder})'));
     await wait(520);
   }
   async function snap(name,draw=true,delay=72){
     if(draw)await ev(async()=>{lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone()});
     if(delay)await wait(delay);
     await page.screenshot({path:file(name),quality:94,timeout:32000});
     log('SNAP',name);
   }
   const common={page,ev,wait,assert,load,snap,log,logJSON,read,write,file,tag,width,height,flags,data,errors,dir:__dirname};
   await require('./'+(type==='journey'?'marathon':type)+'.cjs')(common);
   assert.deepEqual(errors,[]);
   log('VERIFIED',type);
   await page.close();
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
