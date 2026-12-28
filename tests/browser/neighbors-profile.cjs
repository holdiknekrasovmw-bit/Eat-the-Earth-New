// One stationary, uninterrupted view per actor. The crop includes the
// full head, the elbow, the piece leaving the mailbox and the recovery.
module.exports=async({ev,page,width,height,log,assert,write,file,flags,mix})=>{
  const record=flags.includes('record'),fps=60,size=276,frames=4*size;
  const clip=record?await require('./encoder.cjs')(page,width,height,fps):null;
  const checked=new Set([0,31,58,71,96,121,143,153,164,173,183,201,227,248,275]);
  await ev(()=>{
    document.getElementById('streetMenu').hidden=true;
    lane.audio.wake();
    const shots=[
      [0,1.461,[-.149,1.184,.293,1.25,.049],.51],
      [2,-1.039,[-.081,1.332,.284,1.194,.026],.16],
      [0,1.535,[-.136,1.29,.33,1.19,.027],1.04],
      [2,1.29,[-.083,1.108,.234,1.23,.044],1.13]
    ];
    window.profileTake=async([i,n,size])=>{
      const [tool,yaw,crop,offset]=shots[i];
      const age=n/60,time=age+offset;
      window.soundTime=(size*i+n)/60;
      if(!n)lane.setup({selected:i,center:[-.243,0,22.61],motion:'sample',tool,age,time,yaw,crop});
      else lane.setup({age,time});
      lane.draw();
      await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
      const {parcel}=lane.counter.mounts.get(i);
      return [parcel.visible,lane.cast[i].tool.extension,lane.camera.matrixWorld.elements.slice()];
    };
  });
  for(let i=0;i<4;i++){
    let camera;
    for(let n=0;n<size;n++){
      if(!record&&!checked.has(n))continue;
      const [visible,gap,view]=await ev(x=>profileTake(x),[i,n,size]);
      if(!n)camera=view;
      assert.deepEqual(view,camera);
      assert(gap<.01);
      if(n<58||n>199)assert(!visible);
      if(n>=59&&n<=145)assert(visible);
      const frame=await page.screenshot({type:'jpeg',quality:97,timeout:40000});
      if(checked.has(n))write(file('profile'+i+'_'+n),frame);
      if(clip)await clip.frame(frame);
    }
    log('Profile',i);
  }
  if(clip){
    const sound=file('profile','wav');
    const result=await mix(sound);
    assert(result.peak>.03&&result.peak<1);
    const summary=await clip.finish(file('profile','mp4'),sound);
    log('Profile takes',summary);
    assert.equal(summary.frames,frames);
  }
};
