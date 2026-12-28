// A sequence of actual street-camera views. All the movements, contact,
// cut geometry and eating sounds come from the standalone preview.
module.exports=async({ev,page,width,height,log,assert,write,file,flags,mix})=>{
  const recording=flags.includes('record'),fps=60,frames=1530;
  const clip=recording?await require('./encoder.cjs')(page,width,height,fps):null;
  await ev(async()=>{
    document.getElementById('streetMenu').hidden=true;
    const caption=document.createElement('div');
    caption.style.cssText='position:fixed;left:4.8%;top:6.9%;pointer-events:none;text-shadow:0 .037em #743847,var(--punch);color:var(--cream);font:700 4.5vw/1 var(--display)';
    const shadow=document.createElement('div');
    shadow.style.cssText='position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse 40% 25% at 5% 0%,#2b162976,transparent)';
    document.body.append(shadow,caption);
    await document.fonts.ready;
    lane.audio.wake();
    const smooth=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};
    const fade=(a,b,t)=>smooth((t-a)/(b-a));
    const blend=(x,y,f)=>x.map((v,i)=>v+(y[i]-v)*f);
    const stops=[0,216,498,748,1026,1318,1530];
    const portraits=[
      {tool:0,start:.98,end:.154,wide:[-.189,1.149,.343,1.393,.163],close:[-.114,1.292,.18,1.144,.11]},
      {tool:2,start:.643,end:-.084,wide:[-.135,1.236,.323,1.559,.221],close:[-.126,1.425,.123,1.173,.1]},
      {tool:3,start:1.13,end:.395,wide:[-.158,1.25,.337,1.531,.171],close:[-.114,1.393,.146,1.204,.09]},
      {tool:5,start:.84,end:-.159,wide:[-.134,1.04,.31,1.419,.174],close:[-.106,1.119,.148,1.186,.09]}
    ];
    let old=-5;
    window.reel=async frame=>{
      const t=frame/60,cast=lane.cast;
      window.soundTime=t;
      const index=stops.findIndex(v=>v>frame)-2;
      const age=(frame-stops[index+1])/60;
      const duration=(stops[index+2]-stops[index+1])/60;
      const single=index>=0&&index<4;
      const shot=portraits[index];
      const time=t+.32;
      if(old!==index){
        old=index;
        caption.textContent=single?cast[index].look.name:index===-1?'Sycamore Lane':'Eat the Earth';
        if(index===-1)lane.setup({center:[-.08,0,20.04],selected:-1,zoom:0,yaw:0,motion:'walk',time,age:0});
        else lane.setup({center:[-.243,0,22.61],selected:single?index:-1,motion:single?'sample':'bite',
          zoom:single?.68:0,tool:single?shot.tool:0,time,age:0});
      }
      if(single){
        // Keep wrist, elbow and cutting edge together for the full
        // forward stroke. Ease around to the face only after the lift.
        const approach=fade(.796,duration-.53,age);
        const zoom=fade(1.15,2.93,age);
        const crop=blend(shot.wide,shot.close,zoom);
        lane.setup({time,age,yaw:shot.start+(shot.end-shot.start)*approach,crop});
      }else if(index===4){
        lane.setup({time,age:age+.781,yaw:0,crop:null});
      }else if(frame)lane.step(1/60);
      const from=.04;
      const off=single?duration-.069:index===4?duration+.55:duration-.04;
      caption.style.opacity=shadow.style.opacity=String(fade(from,from+.23,age)*fade(off,off-.212,age));
      caption.style.translate='0 '+(8*(1-fade(from,from+.28,age)))+'px';
      lane.draw();
      await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
      const bit=single?lane.counter.mounts.get(index):null;
      return {index,age,tool:cast[0].tool.fork.item.id,selected:lane.state.selected,
        present:single?Number(bit.parcel.visible):cast.filter(a=>a.root.visible&&a.tool.bite.visible).length};
    };
  });
  const sample={0:'line',54:'walk',147:'march',210:'rest',233:'hal',258:'reach',275:'touch',292:'tear',
    325:'lift',375:'halBite',432:'pat',487:'halDone',518:'nia',561:'scoop',613:'niaLift',655:'niaBite',
    711:'sideEye',776:'mack',813:'serve',880:'smell',916:'mackBite',970:'chew',1045:'dot',
    1089:'tongs',1158:'dotLift',1202:'dotBite',1231:'adjust',1305:'dotDone',1329:'all',1369:'allBite',1517:'last'};
  const seen=new Set();
  for(let i=0;i<frames;i++){
    const name=sample[i];
    if(!recording&&!name){
      if(i<216)await ev(()=>lane.step(1/60));
      continue;
    }
    const status=await ev(i=>reel(i),i);
    seen.add(status.tool);
    if(name){
      if(['lift','niaLift','smell','dotLift'].includes(name))assert.equal(status.present,1);
      if(['pat','sideEye','chew','adjust','last'].includes(name))assert.equal(status.present,0);
      log(name,status.index,status.tool,status.present);
    }
    const frame=await page.screenshot({type:'jpeg',quality:97,timeout:40000});
    if(name)write(file(name),frame);
    if(clip)await clip.frame(frame);
  }
  assert.equal(seen.size,4);
  if(clip){
    const sound=mix?file('foley','wav'):null;
    if(mix){
      const {peak,bins}=await mix(sound);
      log('Sound',peak,bins.filter(v=>v>.001).length);
      assert(peak>.033&&peak<1);
    }
    const summary=await clip.finish(file('neighbors','mp4'),sound);
    log('Film',summary);assert.equal(summary.frames,frames);
  }
};
