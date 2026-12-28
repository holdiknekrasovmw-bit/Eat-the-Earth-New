// The first draw of anything builds its shader, uploads its buffers and
// binds its textures. Taken together that held the page for over half a
// second, twice. Take the same hidden draws in short turns: whatever is
// already prepared is skipped, whatever doesn't fit waits for the next
// turn. Every step uses the ordinary render path with the real scene,
// passes and lights, so what is prepared here is exactly what play uses.
// With asynchronous compilation Three leaves out an object
// until its shader is ready, so all of them compile side by side, and a
// view counts as complete once nothing in it had to be left out.
import {learnPatience} from './shader-lanes.js';
import {rest} from './rest.js';
export function shortTurns(renderer,shadowed,lanes=null){
  const pipelines=renderer._pipelines,isReady=pipelines?.isReady;
  const direct=renderer._renderObjectDirect,frame=renderer._nodes?.nodeFrame;
  if(typeof direct!=='function'||typeof isReady!=='function'||!frame||
    Object.hasOwn(renderer,'_renderObjectDirect'))return null;
  // Old WebGL drivers can only link one program synchronously. Leave
  // their linker alone, but still yield between objects. Otherwise the
  // opening street is one continuous multi-second task on the UI thread.
  const backend=renderer.backend;
  const syncGL=backend?.isWebGLBackend&&!backend.parallel?.COMPLETION_STATUS_KHR&&
    typeof backend.createRenderPipeline==='function'&&!Object.hasOwn(backend,'createRenderPipeline');
  const patience=learnPatience(renderer)??(syncGL?{depth:0,compiling:new Map()}:null);
  if(!patience)return null;
  const {compiling}=patience;
  // The absent are shaders that the current view had to do without.
  const seen=new WeakMap(),late=new Set(),missed=new Set(),carried=new Set(),absent=new Set();
  let until=0,hidden=false,whole=false,taken=0,installed=false;
  // The opening film can be dismissed on its first frame. Remember what
  // the real street needed without holding up Play for off-camera samples.
  const onSkip=new Set();
  let later;
  function ready(object){
    const ok=isReady.call(pipelines,object);
    if(!ok){
      absent.add(object.pipeline);
      if(later&&!later.has(object.object))onSkip.add(object.pipeline);
    }
    return ok;
  }
  // Only the hidden draws, and objects nobody can see yet, may be patient.
  // Anything that belongs in a live frame is still drawn in that frame.
  function call(self,wait,args){
    const before=patience.depth;
    patience.depth=wait?1:0;
    try{return direct.apply(self,args)}finally{patience.depth=before}
  }
  function turn(o,m,scene,camera,lights,group,clip,id){
    // A full-screen step holds the passes themselves. Outside a hidden
    // draw only the objects waiting in the wings are subject to turns.
    if(o.isQuadMesh||whole||!hidden&&!late.has(o))
      return call(this,hidden||!!group?.prepareOnly,arguments);
    let list=seen.get(o);
    if(!list)seen.set(o,list=[]);
    for(let i=0;i<list.length;i+=3)if(list[i]===m&&list[i+1]===camera&&list[i+2]===id){
      // A shadow map is drawn on behalf of a lit object. Let one through
      // in each view, or an unfinished map would never be resumed.
      if(hidden&&o.receiveShadow&&!carried.has(camera)){
        carried.add(camera);
        return call(this,true,arguments);
      }
      return;
    }
    // Always take at least one, so that every turn makes progress.
    if(taken&&performance.now()>=until){
      missed.add(camera);
      // The upload queue must offer this object again.
      if(group?.prepareOnly)group.seen?.delete(o);
      return;
    }
    taken++;list.push(m,camera,id);
    if(o.receiveShadow)carried.add(camera);
    return call(this,true,arguments);
  }
  // Tells the main view that this isn't its own hook to replace.
  turn.turns=true;
  function install(on){
    if(on===installed)return;
    installed=on;
    if(on){
      renderer._renderObjectDirect=turn;pipelines.isReady=ready;
    }else{
      delete renderer._renderObjectDirect;delete pipelines.isReady;
    }
  }
  function open(ms){
    missed.clear();carried.clear();taken=0;
    until=performance.now()+ms;
  }
  // An incomplete map must be drawn again, from the start.
  function resume(all){
    for(const light of shadowed())
      if(light?.shadow&&(all||missed.has(light.shadow.camera)))light.shadow.needsUpdate=true;
  }
  // Repeat one hidden view until everything in it has been prepared.
  async function settle(view,{ms=22,enough,background,maxTurns=96}={}){
    later=background;
    // Marks each view for the browser's profiler and the shader recorder.
    globalThis.performance?.mark?.('Prepare view');
    install(true);
    try{
      for(let turn=1;;turn++){
        open(ms);
        // Passes refresh once per frame. A turn counts as a frame.
        frame.update();
        // Dynamic shadow cameras and materials can be new on every
        // pass. Finish one full hidden draw if the list never settles.
        hidden=true;whole=turn>=maxTurns;
        try{view()}finally{hidden=whole=false}
        if(!missed.size||enough?.now())break;
        resume(false);
        await rest();
        if(enough?.now())break;
      }
    }finally{later=null;resume(true);if(!late.size)install(false)}
  }
  // Draw one hidden view in full, and again when the shaders it had to do
  // without are ready. Says whether the last picture has everything in it.
  async function complete(view,{enough,progress}={}){
    install(true);
    try{
      for(;;){
        absent.clear();resume(true);
        frame.update();
        hidden=whole=true;
        try{view()}finally{hidden=whole=false}
        // WebGL links finish on animation frames. Even offscreen programs
        // can then stall the first live frame while binding uniforms. Let
        // those callbacks drain here, before enabling Play or early Skip.
        for(const p of onSkip)absent.add(p);
        const waiting=renderer.backend.isWebGLBackend?[...compiling.keys()]:
          [...absent].filter(p=>compiling.has(p));
        if(!waiting.length){onSkip.clear();return true}
        if(lanes&&onSkip.size){
          const modules=new Set();
          for(const p of waiting){
            const module=p.fragmentProgram&&backend.get(p.fragmentProgram).module?.module;
            if(module)modules.add(module);
          }
          if(modules.size)lanes.prefer(modules);
        }
        // The signal stays settled after the first choice, and that choice
        // may need this very view. So look at it once, then really wait.
        let done=0;
        const finished=Promise.all(waiting.map(p=>{
          const built=compiling.get(p);
          return progress?built.then(()=>progress(++done/waiting.length)):built;
        }));
        if(enough)await Promise.race([finished,enough.signal]);
        if(enough?.now())return false;
        await finished;
      }
    }finally{if(!late.size)install(false)}
  }
  // Prepare unseen objects a few at a time inside the frames of a live
  // view. They are outside every lens and are never drawn twice.
  function follow(objects){
    for(const o of objects)late.add(o);
    install(late.size>0);
  }
  function live(ms){
    if(!late.size)return false;
    const waiting=missed.size>0||compiling.size>0;
    if(waiting)resume(false);
    open(ms);
    return waiting;
  }
  function done(){onSkip.clear();late.clear();missed.clear();install(false)}
  return {settle,complete,follow,live,done};
}

// Some builders can pause between their parts. Run one straight through,
// or give the page a rest whenever a turn has been used up.
export function atOnce(parts){
  for(;;){const {done,value}=parts.next();if(done)return value}
}
export async function inTurns(parts,ms=12){
  let until=performance.now()+ms;
  for(;;){
    const {done,value}=parts.next();
    if(done)return value;
    if(performance.now()<until)continue;
    await rest();
    until=performance.now()+ms;
  }
}
