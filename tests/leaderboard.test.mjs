import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {finishTimes,finishTime,runMode,statKeys,clockText,withDeadline} from '../src/finish-times.js';
import {biteLog} from '../src/bite-log.js';
import {journey} from '../src/journey.js';

const disk=()=>{
  const values=new Map();
  return {setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k),
    keys:prefix=>Array.from(values.keys()).filter(k=>k.startsWith(prefix))};
};
const route=(seconds,players=1)=>({here:{ratio:1,seconds,events:[{players}]}});
function backend(){
  const stats={},calls=[];
  return {
    stats,calls,player:{id:'alpha'},
    async getPlayer(){return this.player},
    async score(key,value){
      calls.push([key,value]);
      if(this.failed)throw Error('unavailable');
      return stats[key]=Math.min(stats[key]??Infinity,value);
    },
    async leaderboard(key){
      const v=stats[key];
      return v?{entries:[{rank:1,player:this.player,value:v}],total:1}:{entries:[],total:0};
    }
  };
}

test('both Patch boards keep the fastest all-time result in seconds',()=>{
  const settings=JSON.parse(readFileSync(new URL('../leaderboards.json',import.meta.url)));
  assert.deepEqual(settings.map(s=>s.key),Object.values(statKeys));
  for(const {order,format,keep,period,writes} of settings)
    assert.deepEqual({order,format,keep,period,writes},{order:'asc',format:'time',keep:'best',period:'none',writes:'players'});
  assert.equal(clockText(3599.999),'1:00:00.00');
  assert.equal(clockText(7325.427),'2:02:05.43');
  assert.equal(clockText(0),'—');
  assert.equal(clockText(216026.8),'60:00:26.80');
});
test('only timed, completed runs can score',()=>{
  const a=route(8043.256);
  assert.deepEqual(finishTime(a),{mode:'solo',time:8043.26});
  for(const patch of [{seconds:0},{seconds:-4},{seconds:Infinity},{seconds:NaN},{seconds:'13'},
    {priorRun:true},{ratio:.9999},{events:[]}])assert.equal(finishTime({here:{...a.here,...patch}}),null);
  for(const patch of [{lab:true},{preview:true},{guest:true}])assert.equal(finishTime({...a,...patch}),null);
});
test('a co-op scoop remains in the board classification across save pages and a solo finish',()=>{
  const session=biteLog(disk()),events=Array.from({length:450},(_,i)=>({key:'matcha',vol:1,cal:1,seed:i}));
  events[1].players=3;
  session.write(4,{...route(7000).here,events});
  const restored=session.read();
  assert.equal(finishTime(restored).mode,'coop');
  const own=journey(new URLSearchParams('frames'));
  own.here.events.push({key:'lemon'});
  own.setGuest();assert.equal(runMode(own),'coop');
  own.here.events.push({key:'matcha',players:2});
  own.setGuest(false);assert.equal(runMode(own),'solo');
});
test('co-op players share the host time, and the two modes have independent personal bests',async()=>{
  const api=backend(),other=backend(),storage=disk();
  const board=finishTimes(api,storage),guest=finishTimes(other,disk());
  await board.record(route(8000.8));
  const team=route(6400.237,4);
  await Promise.all([board.record(team),guest.record({...team,guest:true})]);
  await finishTimes(api,storage).record(route(9000.4));
  await board.record(route(7612.003));
  assert.deepEqual(api.calls,[['earth-solo',8000.8],['earth-coop',6400.24],['earth-solo',7612]]);
  assert.deepEqual(other.calls,[['earth-coop',6400.24]]);
  assert.equal((await board.load('coop')).local.time,6400.24);
  assert.equal((await board.load('solo')).local.time,7612);
});
test('a failed post survives reload, is scoped to the player, and is retried only until accepted',async()=>{
  const storage=disk(),api=backend();
  api.failed=true;
  await finishTimes(api,storage).record(route(9001,2));
  const next=finishTimes(api,storage);
  api.failed=false;
  api.player={id:'bravo'};
  assert.equal((await next.load('coop')).local,undefined);
  assert.equal(api.calls.length,1);
  api.player={id:'alpha'};
  const stale=await next.load('coop');
  assert.equal(stale.updating,true);
  assert.equal(stale.local.time,9001);
  const fresh=await next.load('coop');
  assert.equal(fresh.rank,1);
  assert.equal(fresh.updating,false);
  assert.equal(api.calls.length,2);
});
test('a guest can read the board and explicitly sign in to keep a finish',async()=>{
  const api=backend(),storage=disk();
  api.player=null;
  api.getPlayer=async opts=>opts?.signIn?(api.player={id:'new'}):api.player;
  const times=finishTimes(api,storage);
  await times.record(route(5411));
  assert.equal((await times.load('solo')).local.time,5411);
  assert.deepEqual(api.calls,[]);
  await times.signIn('solo');
  assert.deepEqual(api.calls,[['earth-solo',5411]]);
  assert.equal((await times.load('solo')).rank,1);
  const offline=finishTimes(null,storage);
  await offline.record(route(7654,2));
  assert.equal((await offline.load('coop')).local.time,7654);
  assert.equal((await offline.load('coop')).offline,true);
});
test('players below the first page see their own rank without inserting a fake top result',async()=>{
  const api=backend();
  api.leaderboard=async(key,opts)=>{
    assert.equal(key,'earth-solo');
    if(opts.around==='me')return {me:{rank:401,value:9500}};
    return {entries:[{rank:1,player:{id:'other'},value:4500}],total:500};
  };
  const page=await finishTimes(api,disk()).load('solo');
  assert.equal(page.rank,401);
  assert.equal(page.local.time,9500);
  assert.equal(page.entries.length,1);
  await assert.rejects(withDeadline(new Promise(()=>{}),5),/timed out/);
});

function completed(seconds=6201.237,players=1){
  const events=Array.from({length:450},(_,seed)=>({key:'lemon',cal:1,vol:1,seed}));
  if(players!==1)events[1].players=players;
  const log=biteLog(disk());
  log.write(4,{seconds,events,townSeconds:120,ratio:1,volume:1e6,size:10,cal:450});
  return {...log.read(),place:{goal:1},canSave:true};
}
test('recover a completed solo or mixed world exactly once, even across account changes',async()=>{
  for(const [count,mode] of [[1,'solo'],[3,'coop']]){
    const api=backend(),storage=disk(),world=completed(6201.237,count);
    const snapshot=structuredClone(world);
    const board=finishTimes(api,storage);
    await Promise.all([board.recover(world),board.recover(world),board.load(mode)]);
    assert.deepEqual(snapshot,world);
    await finishTimes(api,storage).recover(world);
    api.player={id:'bravo'};
    await finishTimes(api,storage).recover(world);
    assert.deepEqual(api.calls,[[statKeys[mode],6201.24]]);
  }
});
test('new game or joining while Patch answers cannot change the recovered result',async()=>{
  const api=backend(),storage=disk(),world=completed();
  const task=finishTimes(api,storage).recover(world);
  world.here=completed(3000,2).here;world.guest=true;
  await task;
  assert.deepEqual(api.calls,[['earth-solo',6201.24]]);
});
test('recovery rejects partial timers, invalid history, guest visits and test worlds',async()=>{
  const api=backend(),world=completed();
  for(const patch of [{ratio:.9999},{seconds:undefined},{seconds:0},{seconds:NaN},{seconds:100},{priorRun:true},
    {volume:1},{cal:449},{events:[]},{events:[{cal:450,seed:1,players:5}]},{events:[{cal:450,seed:3,reachedAt:8300}]}]){
    await finishTimes(api,disk()).recover({...world,here:{...world.here,...patch}});
  }
  for(const patch of [{lab:true},{preview:true},{guest:true},{canSave:false}]){
    await finishTimes(api,disk()).recover({...completed(7000,2),...patch});
  }
  assert.deepEqual(api.calls,[]);
});
test('a quicker personal best wins and a slower recovered world stays assigned',async()=>{
  const api=backend(),storage=disk(),world=completed();
  await finishTimes(api,storage).record(completed(5500));
  await finishTimes(api,storage).recover(world);
  api.player={id:'other'};
  await finishTimes(api,storage).recover(world);
  assert.deepEqual(api.calls,[['earth-solo',5500]]);
});
test('retry pending times from both boards on return, even after replacing the save',async()=>{
  const api=backend(),storage=disk(),empty={canSave:true,here:{ratio:0,events:[]}};
  api.failed=true;
  await finishTimes(api,storage).recover(completed(7000,2));
  await finishTimes(api,storage).record(completed(8000));
  api.failed=false;api.calls.length=0;
  api.player={id:'bravo'};
  await finishTimes(api,storage).recover(empty);
  assert.deepEqual(api.calls,[]);
  api.player={id:'alpha'};
  await finishTimes(api,storage).recover(empty);
  await finishTimes(api,storage).recover(empty);
  assert.deepEqual(api.calls,[['earth-solo',8000],['earth-coop',7000]]);
});
test('a 1.2.37 finish already credited to a different player stays with them',async()=>{
  const api=backend(),storage=disk();
  storage.setItem('earth-cake.time.v1.player.other.solo',JSON.stringify({time:6201.24,pending:false}));
  await finishTimes(api,storage).recover(completed());
  assert.deepEqual(api.calls,[]);
});
test('a signed-out recovery can be claimed after a reload, without a forced sign-in',async()=>{
  const api=backend(),storage=disk(),world=completed(7000,2);
  api.player=null;
  api.getPlayer=async opts=>opts?.signIn?(api.player={id:'new'}):api.player;
  await finishTimes(api,storage).recover(world);
  const next=finishTimes(api,storage);
  await next.recover(world);
  assert.equal(api.player,null);
  assert.equal((await next.load('coop')).local.time,7000);
  await next.signIn('coop');
  api.player={id:'bravo'};
  await finishTimes(api,storage).recover(world);
  assert.deepEqual(api.calls,[['earth-coop',7000]]);
});
test('old device-only records require a matching explicit submission, independently per board',async()=>{
  const storage=disk(),api=backend();
  for(const mode of ['solo','coop'])
    storage.setItem('earth-cake.time.v1.device.'+mode,JSON.stringify({time:7000,pending:false}));
  const board=finishTimes(api,storage);
  await board.recover({here:{ratio:0},canSave:true});
  assert.equal((await board.load('coop')).offer,7000);
  await board.signIn('coop',6000);
  assert.deepEqual(api.calls,[]);
  await board.signIn('coop',7000);
  api.player={id:'bravo'};
  const next=finishTimes(api,storage);
  assert.equal(next.get(null,'coop'),undefined);
  assert.equal((await next.load('solo')).offer,7000);
  await next.signIn('coop');
  assert.deepEqual(api.calls,[['earth-coop',7000]]);
});
test('claiming a faster device record leaves the newer saved Earth assigned',async()=>{
  const storage=disk(),api=backend(),current=completed(7000);
  await finishTimes(null,storage).recover(completed(6000));
  const board=finishTimes(api,storage);
  await board.recover(current);
  assert.equal((await board.load('solo')).offer,6000);
  await board.signIn('solo',6000);
  api.player={id:'other'};
  await finishTimes(api,storage).recover(current);
  assert.deepEqual(api.calls,[['earth-solo',7000],['earth-solo',6000]]);
});
