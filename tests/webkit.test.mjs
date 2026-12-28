import test from 'node:test';
import assert from 'node:assert/strict';
import {isWebKit,ordinaryTargets} from '../src/webkit.js';
const phone='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
const phoneChrome=phone.replace('Version/27.2','CriOS/143.0.0.0');
const chrome='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const scope=()=>({GPUTextureUsage:Object.freeze({COPY_SRC:1,COPY_DST:2,TEXTURE_BINDING:4,STORAGE_BINDING:8,RENDER_ATTACHMENT:16,TRANSIENT_ATTACHMENT:32})});
test('every browser on an iPhone counts as Safari, and Chrome elsewhere does not',()=>{
  assert.equal(isWebKit(phone),true);assert.equal(isWebKit(phoneChrome),true);
  assert.equal(isWebKit(chrome),false);assert.equal(isWebKit('Mozilla/5.0 Firefox/146.0'),false);
});
test('Safari renders without transient targets, and others keep them',()=>{
  const a=scope();assert.equal(ordinaryTargets(a,phone),true);
  assert.equal(a.GPUTextureUsage.TRANSIENT_ATTACHMENT,undefined);
  assert.equal(a.GPUTextureUsage.RENDER_ATTACHMENT,16);assert.equal(a.GPUTextureUsage.STORAGE_BINDING,8);
  const b=scope();assert.equal(ordinaryTargets(b,chrome),false);assert.equal(b.GPUTextureUsage.TRANSIENT_ATTACHMENT,32);
  assert.equal(ordinaryTargets({},phone),false);
});
