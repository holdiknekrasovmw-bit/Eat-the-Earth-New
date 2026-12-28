// Rebuild after changing the street layout or a prop's recipe:
// node tools/bake-fillings.cjs game.html > src/street-fillings.js
// The runtime never projects meshes or walks cut history to match a flavor.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');

function bake({keys,scale}){
  const {layers,objects}=window.lane.cuts.ground;
  const {halfX,halfZ}=lane.map;
  const width=2*halfX*scale,height=2*halfZ*scale,count=width*height;
  const data=new Uint8Array(count*4),floor=new Float32Array(count).fill(-Infinity);
  const id=key=>keys.indexOf(key)+1;
  const heights=new Float32Array(count).fill(-Infinity);
  const canopies=new Float32Array(count).fill(-Infinity);
  const a={},b={},c={};
  function render({o,original:g},start,end,visit){
    const mat=o.matrixWorld.elements,idx=g.index.array,p=g.attributes.position.array;
    function project(v,i){
      const j=idx[i]*3,x=p[j],y=p[j+1],z=p[j+2];
      v.x=(mat[0]*x+mat[4]*y+mat[8]*z+mat[12]+halfX)*scale-.5;
      v.z=(mat[2]*x+mat[6]*y+mat[10]*z+mat[14]+halfZ)*scale-.5;
      v.y=mat[1]*x+mat[5]*y+mat[9]*z+mat[13];
    }
    for(let i=start;i<end;i+=3){
      project(a,i);project(b,i+1);project(c,i+2);
      const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))),x1=Math.min(width-1,Math.floor(Math.max(a.x,b.x,c.x)));
      const z0=Math.max(0,Math.ceil(Math.min(a.z,b.z,c.z))),z1=Math.min(height-1,Math.floor(Math.max(a.z,b.z,c.z)));
      if(x0>x1||z0>z1)continue;
      const s=b.x-a.x,t=b.z-a.z,u=c.x-a.x,v=c.z-a.z,det=s*v-t*u;
      if(Math.abs(det)<1e-9)continue;
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
        const j=((x-a.x)*v-(z-a.z)*u)/det,k=((z-a.z)*s-(x-a.x)*t)/det;
        if(j<-.00001||k<-.00001||j+k>1.00001)continue;
        visit(x+width*z,a.y+j*(b.y-a.y)+k*(c.y-a.y),(x+.5)/scale-halfX,(z+.5)/scale-halfZ);
      }
    }
  }
  // The top sidewalk slab wins over the lawn and underlying road. Skip
  // painted markings and blades of grass, which aren't separate fillings.
  for(const f of layers){
    const key=id(f.o.groundKey);
    if(!key||f.blades||f.o.name==='Road paint')continue;
    render(f,0,f.original.index.count,(i,y)=>{
      if(y>floor[i]){floor[i]=y;data[i*4]=key}
    });
  }
  for(let i=0;i<count;i++)if(!data[i*4])data[i*4]=id('matcha');
  // A house or parked car can share a column with a tree overhead.
  // Keep them apart, and keep both out of the soil below the sidewalk.
  for(const f of objects)for(const {tag,slot,start,end} of f.o.regions){
    const part=tag.parts[slot];
    if(!part||tag.live)continue;
    const inv=tag.frame.clone().invert().elements,base=id(part.key);
    const high=tag.kind==='tree'||tag.kind==='tower';
    const split=tag.frame.elements[13]+(tag.kind==='tower'?15.5:tag.h*.36);
    render(f,start,end,(i,y,x,z)=>{
      const j=i*4;
      if(high){
        if(y>canopies[i]){
          canopies[i]=y;
          data[j+2]=base;data[j+3]=Math.min(255,Math.round(split*10));
        }
        return;
      }
      if(y<=heights[i]||y<=.14)return;
      heights[i]=y;
      const garage=tag.kind==='house'&&x*inv[0]+y*inv[4]+z*inv[8]+inv[12]>3.01;
      data[j+1]=garage?id('vanilla'):base;
    });
  }
  for(let i=0;i<count;i++){
    const j=i*4;
    if(!data[j+2])continue;
    // Preserve taller structures under the canopy, never painting tree
    // rings down through every house, parked car or lawn underneath.
    if(heights[i]>=canopies[i])data[j+2]=data[j+3]=0;
    else if(heights[i]>0)data[j+3]=Math.max(data[j+3],Math.round(heights[i]*10));
    else data[j+1]=id(data[j+2]===id('mint')?'vanilla':'roll');
  }
  // Most columns continue across rows. Store only changed spans.
  const words=new Uint32Array(data.buffer),colors=new Map(),runs=[];
  const number=n=>{if(n>=128)runs.push(128|(n&127),n>>7);else runs.push(n)};
  for(let row=0;row<count;row+=width){
    let last=row;
    for(let i=row;i<row+width;){
      if(words[i]===words[i-width]){i++;continue}
      const start=i,v=words[i++];
      while(i<row+width&&words[i]===v)i++;
      if(!colors.has(v))colors.set(v,colors.size);
      number(i-start);number(start-last);number(colors.get(v));last=i;
    }
    runs.push(0);
  }
  return {width,height,scale,runs,colors:[...colors.keys()]};
}

async function main(){
  const {keys}=await import('../src/flavors.js');
  const browser=await chromium.launch({headless:true,channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:640,height:400}});
    page.on('pageerror',error=>console.error(error.message.slice(0,240)));
    await page.goto(pathToFileURL(resolve(process.argv[2])).href+'?skipmenu&frames&threaded&quality=Quality');
    await page.waitForFunction('window.lane?.ready||window.failed',null,{timeout:90000});
    const {width,height,scale,runs,colors}=await page.evaluate(bake,{keys,scale:8});
    console.log('// Generated with tools/bake-fillings.cjs from the original street and props.');
    console.log('export const width='+width+',height='+height+',scale='+scale+';');
    console.log('export const colors='+JSON.stringify(colors)+';');
    console.log("export const runs='"+Buffer.from(runs).toString('base64')+"';");
  }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
