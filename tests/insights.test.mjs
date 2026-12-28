import {test} from 'node:test';
import assert from 'node:assert/strict';
import {insights} from '../src/insights.js';
import {tools} from '../src/cutlery.js';
import {flavors} from '../src/flavors.js';

function fixture({guest=false,initial=0}={}){
  const rows=[];
  let clock=300;
  const route={guest,here:{seconds:0,ratio:0,size:1,picks:[],townSeconds:0},score:{bites:initial},
    book:new Map(),extras:{gear:{next:tools[2]},levels:{wide:1},available:0},canSave:!guest};
  const report=insights(route,{track(name,props){rows.push({name,props,clock})}},()=>clock);
  const step=ms=>{clock+=ms;report.frame(false,false,false,guest?2:1)};
  const fire=(n,tool=0,found=[],ratio=0,size=1)=>{
    const key=Object.keys(flavors)[n%20];
    const {size:old,ratio:before}=route.here;
    route.here.seconds+=6;route.here.ratio=ratio;route.here.size=size;
    const first=!route.book.has(key);
    route.book.set(key,1);
    route.score.bites=n;
    report.earned({first,foundForks:found},{key,stroke:{tool:tools[tool].id}},guest?2:1,old,before);
  };
  const list=name=>rows.filter(r=>r.name===name).map(r=>r.props);
  const start=()=>{
    report.menu();report.request(guest?'join':'play',false);
    clock+=3000;report.world({world:clock},'WebGPU','Balanced',true,false);
    report.begin(!initial&&!guest);step(16);report.control(initial||guest?'none':'skipped',0);
  };
  return {rows,route,step,report,fire,list,start};
}

test('No tracker in the lab or without Patch. A broken SDK cannot stop a scoop',()=>{
  assert.equal(insights({lab:true},{track(){}}),undefined);
  assert.equal(insights({},undefined),undefined);
  const {route}=fixture();
  assert.doesNotThrow(()=>insights(route,{track(){throw Error('unavailable')}}).menu());
});
test('Continue reports the whole launch wait, keeps earned time and never replays old milestones',()=>{
  const {start,fire,route,list,report}=fixture({initial:220});
  route.here.seconds=4900;start();fire(221,5,[tools[6]]);fire(221,5,[tools[6]]);
  assert.equal(list('play_started')[0].wait_ms,3016);
  assert.equal(list('first_scoop')[0].path,'resume');
  assert.equal(list('first_scoop')[0].active_s,6);
  assert.deepEqual(list('progress_step').map(r=>[r.stage,r.run_s]),[['Steel spatula',4906]]);
  assert.equal(list('tool_used').length,1);
  report.upgrade('wide',false);report.upgrade('wide',false);
  assert.equal(list('upgrade_choice').length,1);
});
test('Guests report their own start but not an extra copy of shared progress',()=>{
  const {start,fire,route,list,report}=fixture({guest:true});start();
  fire(1,1,[tools[2]],1);report.pause();report.ending('watched');report.upgrade('wide',false);
  assert.equal(list('controls_ready')[0].mode,'guest');
  for(const name of ['progress_step','game_completed','tool_used','first_scoop','play_sample','results_seen','upgrade_choice'])assert.deepEqual(list(name),[]);
});
test('A long world covers every tool and finish only once within Patch budgets',()=>{
  const {rows,route,step,report,fire,list,start}=fixture();start();
  for(let n=1;n<=15;n++){
    route.extras.gear.next=tools[Math.max(2,n)];
    if(n===4)report.graphics('Quality');
    fire(n,n-1,n>2?[tools[n-1]]:[]);
  }
  for(let i=0;i<5;i++)step(62000);
  for(let n=16;n<=1800;n++){
    for(let j=0;j<10;j++)step(600);
    fire(n,14,[],n>=1790?(n-1790)/10:0,1000000);
  }
  report.ending('watched');report.ending('skipped');report.pause();
  for(let i=0;i<3;i++)step(62000);
  assert.equal(list('game_completed').length,1);
  assert.equal(list('results_seen').length,1);
  assert.equal(list('progress_step').filter(s=>s.step>=3&&s.step<=15).length,13);
  assert.equal(list('tool_used').length,15);
  assert.equal(list('flavor_found').length,20);
  assert.equal(list('progress_step').at(-1).stage,'Earth eaten');
  assert.equal(list('play_sample').at(-1).leader,'Golden fork');
  assert.ok(rows.length<200);
  for(const {props,name,clock} of rows){
    assert.ok(rows.filter(r=>r.clock<=clock&&r.clock>clock-60000).length<=20);
    assert.ok(Object.keys(props).length<=12,name);
    for(const v of Object.values(props))assert.ok(typeof v==='boolean'||Number.isFinite(v)||typeof v==='string'&&v.length<=100,name);
  }
});
test('A tab switch does not count as a slow cutting frame',()=>{
  const {report,list,start,step}=fixture();start();
  for(let i=0;i<99;i++)step(16);
  report.frame(true,false,false,1);step(5000);
  for(let i=0;i<204;i++)step(16);
  assert.equal(list('frame_sample')[0].slow,0);
});
