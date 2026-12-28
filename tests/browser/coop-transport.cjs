// node tests/browser/coop-transport.cjs
// Real file tabs and separate HTTP browser contexts, independent of the GPU.
const {chromium}=require('playwright');
const {createRoomServer}=require('../../server.cjs');
const {readFileSync,writeFileSync,mkdtempSync,unlinkSync,rmdirSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const source=Buffer.from(require('esbuild').buildSync({entryPoints:[join(__dirname,'../../src/coop-link.js')],
  bundle:true,write:false,format:'esm',target:'es2022'}).outputFiles[0].contents);
const moduleURL='data:text/javascript;base64,'+source.toString('base64');

async function run(browser,url,network){
  const errors=[];
  const shared=await browser.newContext();
  const pages=[];
  try{
    async function visit(){
      const p=await (network?browser:shared).newPage();
      pages.push(p);
      p.on('pageerror',e=>errors.push(e.message));
      p.setDefaultTimeout(20000);
      await p.goto(url);
      assert.equal(await p.evaluate(async path=>{
        const {openRoom,roomMode,roomSupported}=await import(path);
        if(!roomSupported())throw Error('Unsupported');
        window.join=async(code=null)=>{
          window.messages=[];window.seats=[];window.departed=[];
          window.link=await openRoom({code,
            onPeers:({ids})=>{
              if(!link)throw Error('Roster arrived before openRoom resolved');
              seats.push(ids.length);
              if(link.id===link.host)for(const x of ids.slice(1))link.send('hello',x);
            },
            onClose:r=>departed.push(r),
            onMessage:(sender,value)=>{
              if(value?.snapshot){
                if(value.snapshot!=='🍰'.repeat(1800000)||value.precision!==Math.PI/6e12)
                  throw Error('Changed snapshot');
                messages.push('snapshot');
              }else messages.push(value);
            }
          });
          return {id:link.id,code:link.code};
        };
        return roomMode();
      },moduleURL),network?'network':'local');
      return p;
    }
    const a=await visit();
    const {code}=await a.evaluate(()=>join());
    assert.equal(await a.evaluate(()=>link.invite),network?new URL('/?room='+code,url).href:null);
    const [b,c,d,e]=await Promise.all([visit(),visit(),visit(),visit()]);
    const {id}=await b.evaluate(code=>join(code),code);
    await b.waitForFunction(()=>messages[0]==='hello');
    await Promise.all([c,d].map(p=>p.evaluate(code=>join(code),code)));
    await Promise.all([a,b,c,d].map(p=>p.waitForFunction(()=>link.ids.length===4)));
    await assert.rejects(e.evaluate(code=>join(code),code),/four players/);
    assert(await a.evaluate(to=>{
      if(!link.send({snapshot:'🍰'.repeat(1800000),precision:Math.PI/6e12},to))return false;
      for(let i=0;i<350;i++)if(!link.send(i,to))return false;
      return link.send('end');
    },id));
    await Promise.all([b,c,d].map(p=>p.waitForFunction(()=>messages.at(-1)==='end')));
    const got=await b.evaluate(()=>messages.filter(m=>m!=='hello'));
    assert.deepEqual(got,['snapshot',...Array.from({length:350},(_,i)=>i),'end']);
    for(const p of [c,d])assert.deepEqual(await p.evaluate(()=>messages.filter(m=>m!=='hello')),['end']);
    await b.evaluate(()=>{link.send('last bite');link.close()});
    await a.waitForFunction(()=>link.ids.length===3&&messages.includes('last bite'));
    const replacement=await e.evaluate(code=>join(code),code);
    assert.notEqual(replacement.id,id);
    await a.waitForFunction(()=>link.ids.length===4);
    await e.close();
    await a.waitForFunction(()=>link.ids.length===3);
    await a.evaluate(()=>{link.send('final state');link.close()});
    for(const p of [c,d]){
      await p.waitForFunction(()=>departed.length===1);
      assert.equal(await p.evaluate(()=>messages.at(-1)),'final state');
      assert.match(await p.evaluate(()=>departed[0]),/host/i);
    }
    assert.deepEqual(errors,[]);
    console.log(network?'HTTP':'File','4 players, 7.2 MB snapshot, 350 ordered updates, rejoin and close OK');
  }finally{
    await shared.close();
    if(network)for(const p of pages)if(!p.isClosed())await p.close();
  }
}

async function main(){
  const dir=mkdtempSync(join(tmpdir(),'earth-room-')),game=join(dir,'room.html');
  writeFileSync(game,'<!doctype html><title>Room test</title>');
  const server=createRoomServer({game});
  let browser;
  try{
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    assert.equal((await fetch(base+'/server.cjs')).status,404);
    const invalid=await fetch(base+'/_earth/room',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://invalid.example'},body:'{}'});
    assert.equal(invalid.status,403);
    browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-background-networking','--mute-audio']});
    await run(browser,pathToFileURL(game).href,false);
    await run(browser,base,true);
  }finally{
    await browser?.close();
    server.closeRooms();
    server.closeAllConnections();
    server.close();
    unlinkSync(game);rmdirSync(dir);
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});
