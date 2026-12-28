import test from 'node:test';
import assert from 'node:assert/strict';
import {renderSession,constrainedDevice,discardScene} from '../src/render-session.js';
import {readGraphics,presets} from '../src/graphics.js';

function tab(){
  const data=new Map();
  return {
    sessionStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},
    location:{href:'https://game.test/start?room=123#title',reload(){this.reloaded=true},replace(url){this.href=url}},
    addEventListener(type,listener){this[type]=listener}
  };
}

test('touch and low-memory devices default to Performance without forcing a saved choice',()=>{
  assert(constrainedDevice(true,{}));
  assert(constrainedDevice(false,{deviceMemory:4}));
  assert(constrainedDevice(false,{userAgent:'Macintosh',maxTouchPoints:5}));
  assert(constrainedDevice(false,{userAgent:'Android'}));
  assert(!constrainedDevice(false,{deviceMemory:8}));
  assert(!constrainedDevice(false,{}));
  assert.deepEqual(readGraphics(null,'Performance'),presets.Performance);
  assert.deepEqual(readGraphics(new URLSearchParams('quality=Balanced'),'Performance'),presets.Balanced);
});

test('unclean startup backs off for one launch, clean navigation and stable runs do not',()=>{
  const host=tab();
  assert(!renderSession(host,10000).recovering);
  const second=renderSession(host,16000);
  assert(second.recovering);
  second.clear();
  assert(!renderSession(host,18000).recovering);
  host.pagehide();
  assert(!renderSession(host,20000).recovering);
  assert(!renderSession(host,150000).recovering);
  assert(!host.location.reloaded);
});

test('a voluntary retry survives pagehide without changing the URL or permanently overriding preferences',()=>{
  const host=tab(),session=renderSession(host);
  session.clear();
  session.reload();
  assert(host.location.reloaded);
  host.pagehide();
  session.clear();
  assert(renderSession(host).recovering);
  host.pagehide();
  assert(!renderSession(host).recovering);
});

test('manual refresh after a frame interruption retries safely for one load without an automatic reload',()=>{
  const host=tab(),s=renderSession(host);
  s.clear();
  assert(s.mark());
  host.pagehide();
  assert(!host.location.reloaded);
  assert(renderSession(host).recovering);
  host.pagehide();
  assert(!renderSession(host).recovering);
});

test('embedded games can retry when storage is denied, retaining the room and fragment',()=>{
  const host=tab();
  Object.defineProperty(host,'sessionStorage',{get(){throw Error('unavailable')}});
  const session=renderSession(host);
  assert(!session.recovering);
  session.clear();
  session.reload();
  assert.equal(host.location.href,'https://game.test/start?room=123&safeGraphics=1#title');
});

function room(){
  const shared=new Float32Array(2048),indices=new Uint16Array(4096),hand=new Float32Array(2048);
  const scene={traverse:visit=>{
    visit({});
    visit({geometry:{index:{array:indices},attributes:{position:{array:shared},
      normal:{isInterleavedBufferAttribute:true,data:{array:shared}}}}});
  }};
  const equipment={scene:{traverse:visit=>visit({geometry:{attributes:{position:{array:hand}}}})}};
  const level={ready:true,options:{limited:true,hand:equipment},game:{prep:{pending:0}},scene};
  return {level,shared,indices,hand};
}
const away={isTrusted:true,persisted:false};

test('only a confirmed mobile page discard can release scene and utensil geometry',()=>{
  for(const event of [{isTrusted:false,persisted:false},{isTrusted:true,persisted:true},{isTrusted:true}]){
    const {level,shared,indices,hand}=room();
    assert.equal(discardScene(event,level),false);
    assert.equal(shared.length,2048);assert.equal(indices.length,4096);assert.equal(hand.length,2048);
  }
  const {level,shared,indices,hand}=room();
  const supported=typeof ArrayBuffer.prototype.transfer==='function';
  assert.equal(discardScene(away,level),supported);
  assert.equal(shared.length,supported?0:2048);
  assert.equal(indices.length,supported?0:4096);
  assert.equal(hand.length,supported?0:2048);
});

test('desktop and in-flight game operations retain their buffers on departure',()=>{
  for(const edit of [l=>l.options.limited=false,l=>l.ready=false,l=>l.party={},l=>l.intro={playing:true},
      l=>l.game.active={},l=>l.game.prep.pending=1]){
    const {level,shared,indices,hand}=room();
    edit(level);
    assert.equal(discardScene(away,level),false);
    assert.equal(shared.length,2048);assert.equal(indices.length,4096);assert.equal(hand.length,2048);
  }
});
