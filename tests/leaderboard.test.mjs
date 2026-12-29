import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {finishTimes,finishTime,runMode,statKeys,clockText,withDeadline} from '../src/finish-times.js';
import {biteLog} from '../src/bite-log.js';
import {journey} from '../src/journey.js';

const disk=()=>{
  const values=new Map();
  return {setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k)};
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
