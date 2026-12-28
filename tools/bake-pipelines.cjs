// Offline only. tools/record-pipelines.cjs plays a build and saves one file
// each for a restored street and for a new game, from the launch through
// the first turns and bites. Only shader sources and descriptors are kept.
// Record again whenever a material, light or pass has changed. A recipe
// that no longer matches is wasted work, and what is missing starts late.
//
// node tools/bake-pipelines.cjs saved.json fresh.json > src/pipeline-recipes.js
const fs=require('node:fs');
const {deflateSync}=require('node:zlib');

function intern(list,value){
  const i=list.indexOf(value);
  return i>=0?i:list.push(value)-1;
}
function capture(device){
  const rows={module:[],bind:[],layout:[],pipe:[]},ids=new WeakMap(),restore=[];
  const simplify=(key,value)=>key==='label'?undefined:ids.has(value)?ids.get(value):value;
  // Accepts a device, or the prototype before the game asks for one.
  const methods=[['module','createShaderModule'],['bind','createBindGroupLayout'],
    ['layout','createPipelineLayout'],['pipe','createRenderPipeline'],['pipe','createRenderPipelineAsync']];
  for(const [kind,name] of methods){
    const own=Object.getOwnPropertyDescriptor(device,name),original=device[name];
    Object.defineProperty(device,name,{configurable:true,writable:true,value(descriptor){
      const row=intern(rows[kind],JSON.stringify(descriptor,simplify));
      const result=original.call(this,descriptor);
      ids.set(result,row);
      return result;
    }});
    restore.push(()=>own?Object.defineProperty(device,name,own):delete device[name]);
  }
  const finish=()=>{
    for(const undo of restore)undo();
    return rows;
  };
  finish.rows=()=>rows;
  return finish;
}
function pack(saved,intro){
  // The later lists hold what the launch itself could do without.
  const recipe={code:[],groups:[],layouts:[],pipes:[],restored:[],fresh:[],restoredLater:[],freshLater:[]};
  const chars=i=>recipe.code[JSON.parse(recipe.pipes[i]).fragment.module].length;
  // Shaders are needed view by view. The recorder marks where each view
  // begins. Within one, the slowest shader is worth starting first.
  function record(set,name){
    const list=[],ends=new Set(set.marks.map(([,at])=>at));
    const played=set.marks.find(([what])=>what==='film')[1];
    let from=0,launch;
    const slowest=()=>{
      const view=list.splice(from).sort((a,b)=>chars(b)-chars(a));
      list.push(...view);from=list.length;
    };
    for(const [at,row] of set.pipe.entries()){
      if(ends.has(at))slowest();
      if(at===played)launch=list.length;
      const p=JSON.parse(row);
      // Skip automatic mipmap passes and any platform-specific swapchain.
      if(p.layout==='auto'||!p.fragment||p.fragment.targets.some(t=>t.format==='bgra8unorm'))continue;
      const layout=JSON.parse(set.layout[p.layout]);
      layout.bindGroupLayouts=layout.bindGroupLayouts.map(i=>intern(recipe.groups,set.bind[i]));
      p.layout=intern(recipe.layouts,JSON.stringify(layout));
      for(const stage of [p.vertex,p.fragment]){
        const module=JSON.parse(set.module[stage.module]);
        if(module.compilationHints?.length)throw Error('Unsupported shader compilation hints');
        stage.module=intern(recipe.code,module.code);
      }
      const i=intern(recipe.pipes,JSON.stringify(p));
      if(!list.includes(i))list.push(i);
    }
    slowest();
    recipe[name]=list.slice(0,launch);
    recipe[name+'Later']=launch===undefined?[]:list.slice(launch);
  }
  record(saved,'restored');
  record(intro,'fresh');
  for(const k of ['pipes','layouts','groups'])recipe[k]=recipe[k].map(v=>JSON.parse(v));
  // WGSL from related materials shares long sequences of identical lines.
  // Preserve even the empty lines, so drivers see byte-identical source.
  const ids=new Map();
  recipe.code=recipe.code.map(code=>code.split('\n').map(line=>{
    if(!ids.has(line))ids.set(line,ids.size);
    return ids.get(line);
  }));
  recipe.lines=Array.from(ids.keys());
  return deflateSync(JSON.stringify(recipe),{level:9}).toString('base64');
}
module.exports={capture,pack,intern};
if(require.main===module){
  const paths=process.argv.slice(2);
  if(paths.length!==2)throw Error('Expected saved.json fresh.json');
  const encoded=pack(...paths.map(file=>JSON.parse(fs.readFileSync(file,'utf8'))));
  process.stdout.write("// Three.js r187 WebGPU descriptors from the Quality street, birthday and first turns.\n"+
    "// Only identical recipes can hit a driver cache. Three still owns every real draw.\n"+
    "export default '"+encoded+"';\n");
}
