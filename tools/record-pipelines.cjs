// Offline only. Plays a build in headless Chrome and saves the shaders it
// creates, in the order they are needed, for tools/bake-pipelines.cjs.
//
// node tools/record-pipelines.cjs game.html fresh.json
// node tools/record-pipelines.cjs game.html saved.json --save checkpoint.json
// node tools/bake-pipelines.cjs saved.json fresh.json > src/pipeline-recipes.js
//
// Three numbers a material's textures in the order in which the launch met
// them, so a new and a returning player need different source for the same
// materials. Within one kind of launch the source never varies.
const fs=require('node:fs'),os=require('node:os');
const {join,resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {capture,intern}=require('./bake-pipelines.cjs');

const args=process.argv.slice(2);
const flag=name=>args.includes('--'+name);
const value=(name,other)=>flag(name)?args[args.indexOf('--'+name)+1]:other;
const [game,out]=args;
const [width,height]=value('size','1736x885').split('x').map(Number);

async function main(){
  const dir=fs.mkdtempSync(join(os.tmpdir(),'cake-shaders-'));
  const context=await chromium.launchPersistentContext(dir,{channel:'chrome',headless:true,
    viewport:{width,height},deviceScaleFactor:Number(value('dpr','2')),args:['--mute-audio','--no-first-run','--enable-gpu']});
  try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const save=value('save')&&fs.readFileSync(value('save'),'utf8');
    await page.addInitScript({content:`(()=>{
      Element.prototype.requestPointerLock=function(){};
      ${save?`localStorage.setItem('earth-cake.scale.v1',${JSON.stringify(save)});`:''}
      if(!globalThis.GPUDevice)return;
      ${intern}
      const finish=(${capture})(GPUDevice.prototype),marks=[];
      window.shaderMark=name=>marks.push([name,finish.rows().pipe.length]);
      const mark=performance.mark;
      performance.mark=function(name){shaderMark(name);return mark.apply(this,arguments)};
      window.shaderRows=()=>({...finish.rows(),marks});
    })()`});
    // Without the early list and its queue, shaders appear in the order in
    // which the views ask for them.
    const query=['noearlygpu','nolanes',...value('query')?[value('query')]:[]].join('&');
    await page.goto(pathToFileURL(resolve(game)).href+'?'+query,{waitUntil:'commit'});
    await page.waitForFunction(()=>window.lane?.ready||window.failed,null,{timeout:90000});
    await page.waitForTimeout(2500);
    // Drive the clock by hand from here. Every step is an ordinary frame.
    await page.evaluate(()=>{
      window.requestAnimationFrame=()=>0;
      window.runGame=async(seconds,step=1/15,each)=>{
        for(let t=0;t<seconds;t+=step){
          each?.(t);
          lane.step(step);lane.renderer._nodes.nodeFrame.update();lane.draw();
          if(lane.game.active?.pending)await new Promise(r=>setTimeout(r,3));
          await lane.renderer.backend.device.queue.onSubmittedWorkDone();
        }
      };
    });
    const mark=name=>page.evaluate(n=>shaderMark(n),name);
    await mark('film');
    const film=await page.evaluate(async()=>{
      document.getElementById('menuPlay').click();
      let seconds=0;
      for(;lane.intro.playing&&seconds<60;seconds++)await runGame(1);
      return seconds;
    });
    console.log('film',film,'seconds');
    {
      await mark('walk');
      await page.evaluate(async()=>{
        lane.nav.dismiss();
        const n=lane.nav,g=lane.game,{x,y,z}=lane.camera.position,fov=lane.camera.fov;
        // Look all the way round, up and down.
        for(const tilt of [-.12,-.75,.45])for(let i=0;i<12;i++){
          const a=i/12*2*Math.PI;
          n.setPose([x,y,z,x+Math.sin(a),y+tilt,z+Math.cos(a),fov]);await runGame(.14);
        }
        n.setPose([x,y,z,x,y-.2,z-1,fov]);
      });
    }
    {
      await mark('bites');
      // The first things people bite: the car, a hedge, the mailbox, the
      // hydrant and the ground.
      const notes=await page.evaluate(async()=>{
        const g=lane.game,n=lane.nav,notes=[];

        const {x,y,z}=lane.camera.position;
        const spots=[[x,y,z,x+.05,y-1.1,z-.5,60],[19.41,1.42,19.60,19.37,1.31,19.93,57],[4.074,1.47,-5.657,4.457,1.283,-6.047,60],
          [-4.55,1.039,2.958,-4.89,.808,2.58,61],[0,1.5,4,.2,0,3.2,60]];
        for(const pose of spots){
          n.setPose(pose);
          await runGame(.4,1/30);
          for(let k=0;k<2;k++){notes.push(g.take(.5,.5,k>0));await runGame(1.6,1/30)}
        }
        return notes;
      });
      console.log('bites',notes.map(Number).join(''));
    }
    const rows=await page.evaluate(()=>shaderRows());
    fs.writeFileSync(out,JSON.stringify(rows));
    console.log(out,rows.pipe.length,'pipelines',rows.module.length,'modules',JSON.stringify(rows.marks),errors.length?errors.slice(0,3):'no errors');
  }finally{
    await context.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
