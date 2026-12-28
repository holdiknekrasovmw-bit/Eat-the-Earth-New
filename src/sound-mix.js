import {base64Bytes} from './decode-bytes.js';
import {taps} from './tap-samples.js';

// One output from the first title press through the last scene. The title
// can play before the street, its much larger effects bank or the HUD exist.
export function soundMix(readSong,doc=globalThis.document){
  let ctx,output,muted=false,home=false,voice,track,loading=false,pending;
  const buttons=[];
  function wake(prime=false){
    if(muted)return;
    try{
      if(!ctx){
        ctx=new AudioContext({sampleRate:44100,latencyHint:'interactive'});
        output=ctx.createGain();
        output.gain.value=.8;
        output.connect(ctx.destination);
        ctx.addEventListener('statechange',sync);
      }
      if(!prime&&ctx.state!=='running'&&ctx.state!=='closed')ctx.resume().catch(()=>{});
      sync();
    }catch{muted=true}
  }
  function toggle(){
    muted=!muted;
    if(!muted)wake();
    output?.gain.setTargetAtTime(muted?0:.8,ctx.currentTime,.006);
    sync();
    return muted;
  }
  function sync(){
    if(pending){
      if(muted||doc?.hidden||performance.now()-pending.at>150)pending=null;
      else if(ctx.state==='running'){
        const {index}=pending;
        pending=null;
        tap(index);
      }
    }
    if(!home||muted||doc?.hidden||ctx?.state!=='running'){
      if(voice){
        const now=ctx.currentTime;
        voice.fader.gain.setTargetAtTime(0,now,.035);
        voice.source.stop(now+.22);
        voice=null;
      }
      return;
    }
    if(voice||loading||!readSong)return;
    if(!track){
      // A slow decode can finish after Play, or after a round trip home.
      // Check the current screen again before starting the single loop.
      loading=true;
      Promise.resolve().then(readSong).then(data=>ctx.decodeAudioData(base64Bytes(data).buffer))
        .then(buffer=>{track=buffer;loading=false;sync()})
        .catch(()=>{readSong=null;loading=false});
      return;
    }
    const source=ctx.createBufferSource(),fader=ctx.createGain();
    source.buffer=track;source.loop=true;
    fader.gain.value=0;
    source.connect(fader).connect(output);
    fader.gain.setTargetAtTime(.245,ctx.currentTime,.18);
    source.start();
    voice={source,fader};
  }
  function title(open){
    home=open;
    if(home&&!ctx&&!doc?.hidden){
      // Let the first menu paint before opening the audio device.
      requestAnimationFrame(()=>{if(home&&!doc?.hidden)wake(true)});
    }else sync();
  }
  function visibility(){
    if(home&&!doc?.hidden&&!ctx)wake(true);
    else sync();
  }
  function press(right=false){
    if(muted||doc?.hidden)return;
    wake();
    if(!ctx||muted)return;
    const index=right?1:0;
    // Chrome can wait for a user gesture. Never let an entire series
    // of blocked clicks sound together when the device finally starts.
    if(ctx.state!=='running'){pending={index,at:performance.now()};return}
    tap(index);
  }
  function tap(index){
    if(!buttons[index]){
      const raw=base64Bytes(taps[index]),bytes=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
      const sample=buttons[index]=ctx.createBuffer(1,raw.length/2,24000);
      const channel=sample.getChannelData(0);
      // Bake the quiet level into the two tiny buffers once.
      for(let i=0;i<channel.length;i++)channel[i]=bytes.getInt16(i*2,true)*.052/32768;
    }
    const source=ctx.createBufferSource();
    source.buffer=buttons[index];
    source.connect(output);
    source.start();
  }
  return {wake,toggle,title,press,visibility,get muted(){return muted},
    get context(){return ctx},get output(){return output}};
}

// Capture once, after the loading guard and before any menu consumes a
// press. Leave pointer capture, native context menus and game actions alone.
export function listenForClicks(mix,doc=document){
  const listen=(type,fn)=>doc.addEventListener(type,fn,{capture:true,passive:true});
  const enabled=e=>!doc.hidden&&!e.target.closest?.(':disabled,[inert],[aria-disabled="true"]');
  listen('visibilitychange',mix.visibility);
  let finger;
  listen('pointerdown',e=>{
    if(!enabled(e))return;
    if(e.pointerType==='touch'){
      if(e.isPrimary)finger={id:e.pointerId,x:e.clientX,y:e.clientY};
    }else mix.press(e.button===2||e.button===0&&e.ctrlKey);
  });
  // Touch browsers unlock audio on release. Stay quiet during pans,
  // walking, and scrolling, even on a canvas that captures the pointer.
  listen('pointercancel',e=>{if(e.pointerId===finger?.id)finger=null});
  listen('pointerup',e=>{
    if(!finger||e.pointerId!==finger.id)return;
    const distance=Math.hypot(e.clientX-finger.x,e.clientY-finger.y);
    finger=null;
    if(distance<10&&enabled(e))mix.press();
  });
  // Keyboard and assistive activation have no pointer press. Ignore
  // the second zero-detail click a label forwards to its own input.
  listen('click',e=>{
    if(!e.detail&&e.target.closest?.('button,[role="button"],a,summary')&&enabled(e))mix.press();
  });
  listen('keydown',e=>{
    if(!e.repeat&&enabled(e)&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&mix.context?.state!=='running')mix.wake();
  });
}
