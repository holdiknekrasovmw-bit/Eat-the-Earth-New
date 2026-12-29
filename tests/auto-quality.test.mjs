import test from 'node:test';
import assert from 'node:assert/strict';
import {autoQuality,qualityLadder,leastPixels,firstLevel,recallQuality,rememberQuality,forgetQuality} from '../src/auto-quality.js';
import {presets,pixelRatio,shadowSize,automaticGraphics,readGraphics,saveGraphics} from '../src/graphics.js';

const desktop=qualityLadder('desktop');
// Play for a while on a machine whose frames cost `cost(level)` ms on a
// 60 Hz screen, and list every level it goes through.
function play(control,seconds,cost,{screen=1000/60,frame=()=>({})}={}){
  const path=[];
  for(let t=0,i=0;t<seconds*1000;i++){
    const at=desktop.indexOf(control.level),ms=Math.max(screen,cost(at,t));
    const next=control.sample(ms,{step:1,draw:2,...frame(i,t)});
    if(next)path.push(desktop.indexOf(next));
    t+=ms;
  }
  return path;
}
const settled=(control,seconds,cost,options)=>{play(control,seconds,cost,options);return desktop.indexOf(control.level)};

test('every step down draws less, and the presets stay on the ladder',()=>{
  for(const profile of ['desktop','phone','light']){
    let pixels=Infinity,shadow=Infinity,lawn=Infinity;
    const levels=qualityLadder(profile);
    assert.equal(new Set(levels.map(l=>l.name)).size,levels.length);
    for(const {values,lawn:grass} of levels){
      const now=pixelRatio(1920,1080,2,2140000,values.scale),size=shadowSize(6656,values.shadows);
      assert(now<=pixels&&size<=shadow&&grass<=lawn);
      assert.deepEqual(Object.keys(values).sort(),Object.keys(presets.Quality).sort());
      pixels=now;shadow=size;lawn=grass;
    }
  }
  for(const name of Object.keys(presets))assert.deepEqual(desktop.find(l=>l.name===name).values,presets[name]);
  assert.deepEqual(qualityLadder('phone')[0].values,presets.Performance);
});

test('a fast machine never leaves Quality, on 60, 120 or 240 Hz',()=>{
  for(const hz of [60,120,240])assert.deepEqual(play(autoQuality({levels:desktop}),300,()=>4,{screen:1000/hz}),[]);
});

test('a slow graphics card settles where it is smooth, and quickly',()=>{
  const cost=[34,27,21,16,11],control=autoQuality({levels:desktop});
  assert.equal(settled(control,12,l=>cost[l]),3);
  // It may try the next step up, but ever more rarely.
  const later=play(control,900,l=>cost[l]);
  assert(later.length<=10,String(later));
  assert.equal(desktop.indexOf(control.level),3);
});

test('a very slow card stays small and asks for the lighter world next time',()=>{
  const control=autoQuality({levels:desktop});
  assert.equal(settled(control,40,l=>[190,140,110,80,55][l]),4);
  assert(control.struggling);
  const fair=autoQuality({levels:desktop});
  settled(fair,60,l=>[60,48,38,30,21][l]);
  assert(!fair.struggling);
});

test('a 30 or 50 Hz cap gets its full picture back once, for good',()=>{
  for(const hz of [30,50]){
    const control=autoQuality({levels:desktop});
    const path=play(control,600,()=>5,{screen:1000/hz});
    assert.equal(desktop.indexOf(control.level),0,hz+' Hz '+path);
    assert(path.length<=5,String(path));
    assert(!control.struggling);
  }
});

test('a slow processor keeps its picture too, but is remembered',()=>{
  const control=autoQuality({levels:desktop});
  play(control,60,()=>45,{frame:()=>({step:8,draw:33})});
  assert.equal(desktop.indexOf(control.level),0);
  assert(control.struggling);
});

test('hitches, big bites, menus and hidden tabs do not cost quality',()=>{
  const cases=[
    ()=>[(l,t)=>t%2500<17?400:8,{}],
    ()=>[(l,t)=>t%600<60?55:8,{frame:(i,t)=>t%600<115?{step:48}:{}}],
    ()=>[()=>70,{frame:()=>({active:false})}],
    ()=>[()=>900,{}]
  ];
  for(const [i,make] of cases.entries()){
    const [cost,options]=make();
    assert.deepEqual(play(autoQuality({levels:desktop}),120,cost,options),[],'case '+i);
  }
});

test('a modest start climbs back on a good machine, but not during a film',()=>{
  const control=autoQuality({levels:desktop,level:2});
  assert.deepEqual(play(control,60,()=>6,{frame:()=>({canRise:false})}),[]);
  assert.deepEqual(play(control,40,()=>6),[1,0]);
});

test('switched off it leaves the player alone',()=>{
  const control=autoQuality({levels:desktop});
  control.on=false;
  assert.deepEqual(play(control,60,()=>90),[]);
  control.on=true;
  assert(play(control,20,()=>90).length);
});

test('small windows keep enough pixels, and manual scales are unchanged',()=>{
  const count=(w,h,scale,least)=>{const r=pixelRatio(w,h,1,2140000,scale,least);return Math.round(w*r*h*r)};
  assert.equal(count(800,600,50,leastPixels(false)),480000);
  assert(count(1920,1080,50,leastPixels(false))>500000);
  assert.equal(count(600,400,50,leastPixels(false)),240000);
  assert.equal(count(800,600,70,0),235200);
});

test('integrated graphics begin lower. Unknown and discrete cards begin at the top',()=>{
  for(const card of [{vendor:'intel',architecture:'gen-9'},{vendor:'intel',architecture:'xe'},{vendor:'qualcomm',architecture:'adreno-7xx'},
    {renderer:'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)'}])assert.equal(firstLevel(card),2,JSON.stringify(card));
  for(const card of [undefined,{},{vendor:'apple',architecture:'metal-3'},{vendor:'nvidia',architecture:'lovelace'},
    {vendor:'intel',architecture:'gen-12-hp'},{renderer:'NVIDIA GeForce RTX 4070'}])assert.equal(firstLevel(card),0,JSON.stringify(card));
});

const storage=()=>{const data=new Map();return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)}};
test('what a machine managed is kept for a week, and the lighter world gets retried',()=>{
  const host={localStorage:storage()},day=86400000;
  assert.deepEqual(recallQuality(host,0),{level:null,light:false});
  assert(rememberQuality('Balanced',false,host,day));
  assert.deepEqual(recallQuality(host,2*day),{level:'Balanced',light:false});
  assert.deepEqual(recallQuality(host,9*day),{level:null,light:false});
  rememberQuality('Light',true,host,10*day);
  // Playing in the lighter world must not extend its own week.
  rememberQuality('Light world',true,host,15*day);
  assert.deepEqual(recallQuality(host,16*day),{level:'Light world',light:true});
  assert.deepEqual(recallQuality(host,18*day),{level:'Light world',light:false});
  forgetQuality(host);
  assert.deepEqual(recallQuality(host,16*day),{level:null,light:false});
  host.localStorage.setItem('earth-cake.auto-quality.v1','{');
  assert.deepEqual(recallQuality(host,0),{level:null,light:false});
  const denied={get localStorage(){throw Error('denied')}};
  assert.deepEqual(recallQuality(denied),{level:null,light:false});
  assert.equal(rememberQuality('Light',true,denied),false);
});

test('automatic lasts until the player applies settings, and can be chosen again',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),local=storage();
  const link=s=>automaticGraphics(new URLSearchParams(s));
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:local});
    assert(link(''));assert(!link('quality=balanced'));
    saveGraphics({...presets.Quality,auto:false});
    assert(!link(''));assert(link('quality=auto'));
    assert.deepEqual(readGraphics(),presets.Quality);
    assert.deepEqual(JSON.parse([...local.data.values()][0]),presets.Quality);
    saveGraphics({...presets.Balanced,auto:true});
    assert(link(''));assert.equal(local.data.size,0);
  }finally{
    if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;
  }
});

test('reloading while Auto tests a smaller picture does not save the temporary setting',()=>{
  const control=autoQuality({levels:desktop});
  play(control,5.4,()=>5,{screen:1000/30});
  assert.equal(control.level.name,'Light');
  assert.equal(control.settled,false);
  play(control,5,()=>5,{screen:1000/30});
  assert.equal(control.level.name,'Quality');
  assert.equal(control.settled,true);
  const weak=autoQuality({levels:desktop});
  play(weak,30,l=>[190,140,110,80,55][l]);
  assert.equal(weak.level.name,'Light');
  assert(weak.settled&&weak.struggling);
});

test('a remembered minimum can recover under a fixed cap without marking the desktop as slow',()=>{
  for(const hz of [30,50]){
    const control=autoQuality({levels:desktop,level:desktop.length-1});
    play(control,90,()=>5,{screen:1000/hz});
    assert.equal(control.level.name,'Quality');
    assert(!control.struggling);
  }
  const slow=autoQuality({levels:desktop,level:desktop.length-1});
  play(slow,70,l=>[150,100,75,60,33][l]);
  assert.equal(slow.level.name,'Light');
  assert(slow.struggling);
});
