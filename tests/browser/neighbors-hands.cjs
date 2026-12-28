// Two uninterrupted half-speed takes. Move the actual 3D camera past
// the utensil, so the cut can be checked from either side of the grip.
module.exports=async({ev,page,width,height,log,assert,write,file,flags,mix})=>{
  const recording=flags.includes('record'),fps=60,frames=756;
  const clip=recording?await require('./encoder.cjs')(page,width,height,fps):null;
  await ev(()=>{
    document.getElementById('streetMenu').hidden=true;
    lane.audio.wake();
    const shots=[
      [[-.281,1.193,.357,.963,.135,1.158],[-.346,1.038,.525,.703,.173,1.067],
       [-.248,1.27,.356,.794,.112,.832],[-.178,1.327,.218,.847,.081,1.081]],
      [[-.179,1.199,.354,.904,.57,-1.205],[-.235,1.013,.491,.435,.562,-1.452],
       [-.178,1.331,.326,.713,.232,-1.214],[-.083,1.449,.224,.902,.077,-1.071]]
    ];
    const ease=(lo,hi,v)=>{
      const q=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));
      return q*q*(3-2*q);
    };
    let previous=-1;
    window.hands=async n=>{
      const i=Number(n>=198);
      const t=(n-198*i)/60+(i?.11:.15),time=t+.32;
      window.soundTime=n/30;
      const [a,b,c,d]=shots[i];
      const down=ease(.11,.858,t),raise=ease(.98,1.866,t),taste=ease(1.729,2.83,t);
      const track=a.map((v,j)=>v+(b[j]-v)*down+(c[j]-b[j])*raise+(d[j]-c[j])*taste);
      if(i!==previous){
        previous=i;
        lane.setup({center:[-.243,0,22.61],selected:i,motion:'sample',tool:i?2:0,age:t,time});
      }
      lane.setup({time,age:t,crop:track.slice(0,5),yaw:track[5]});
      lane.draw();
      await lane.renderer.backend.device?.queue.onSubmittedWorkDone();
      const plate=lane.counter.mounts.get(i);
      return [i,t,plate.parcel.visible,plate.item];
    };
  });
  const samples=new Set([0,21,39,49,58,72,98,124,143,156,166,186,197,
    198,222,241,250,257,274,299,324,340,349,361,377]);
  for(let frameIndex=0;frameIndex<frames;frameIndex++){
    const n=frameIndex/2,checked=samples.has(n);
    if(!recording&&!checked)continue;
    const [actor,t,carried,tool]=await ev(n=>hands(n),n);
    assert.equal(tool,actor?'cherry':'dessert');
    if(checked){
      log('close',n,tool,t,carried);
      if(t<.96||t>3.02)assert(!carried);
      if(t>.98&&t<2.56)assert(carried);
    }
    const frame=await page.screenshot({type:'jpeg',quality:98,timeout:40000});
    if(checked)write(file('hand'+n),frame);
    if(clip)await clip.frame(frame);
  }
  if(clip){
    const sound=file('hands','wav');
    const result=await mix(sound);
    assert(result.peak>.03&&result.peak<1);
    const summary=await clip.finish(file('hands','mp4'),sound);
    log('Half-speed takes',summary);assert.equal(summary.frames,frames);
  }
};
