// Use real game sound events at simulation time, independently of the
// time WebGPU takes to draw or the capture computer's speakers.
const {writeFileSync}=require('node:fs');
module.exports=async function offline(page,seconds){
  await page.addInitScript(seconds=>{
    window.soundTime=0;
    const rate=44100;
    window.AudioContext=function(){
      const ctx=new OfflineAudioContext(1,Math.ceil(seconds*rate),rate);
      window.biteMix=ctx;
      // Scheduling reads the external frame clock. Audio nodes still
      // run normally against the engine's own sample-accurate clock.
      // Warm-up frames can precede the first recorded frame. A real
      // AudioContext starts at zero even when a simulation pre-rolls.
      Object.defineProperty(ctx,'currentTime',{get(){return Math.max(0,window.soundTime)}});
      Object.defineProperty(ctx,'resume',{value:async()=>{}});
      return ctx;
    };
  },seconds);
  return async function finish(name){
    const packet=await page.evaluate(async()=>{
      const ctx=window.biteMix;
      if(!ctx)throw Error('missing audio');
      const result=await ctx.startRendering();
      const a=result.getChannelData(0),b=new Int16Array(a.length);
      let peak=0;
      const w=Math.floor(result.sampleRate*.05),bins=[];
      for(let i=0;i<a.length;i++){
        if(!Number.isFinite(a[i]))throw Error('bad sample');
        peak=Math.max(peak,Math.abs(a[i]));
        b[i]=Math.round(Math.max(-1,Math.min(1,a[i]))*32766);
        const j=Math.floor(i/w);
        bins[j]=(bins[j]||0)+a[i]*a[i];
      }
      const u=new Uint8Array(b.buffer);
      const bytes=u.toBase64?u.toBase64():btoa(Array.from({length:Math.ceil(u.length/4096)},(_,i)=>String.fromCharCode(...u.subarray(i*4096,i*4096+4096))).join(''));
      return {bytes,peak,bins:bins.map(p=>+Math.sqrt(p/w).toFixed(5)),rate:result.sampleRate};
    });
    const {rate,peak,bins}=packet,pcm=Buffer.from(packet.bytes,'base64');
    const h=Buffer.alloc(44);
    h.write('RIFF');h.writeUInt32LE(pcm.length+36,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);
    h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);
    h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);
    writeFileSync(name,Buffer.concat([h,pcm]));
    return {rate,peak,bins};
  };
}
