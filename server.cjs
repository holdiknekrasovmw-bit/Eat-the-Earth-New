// node server.cjs                  http://127.0.0.1:4173/
// node server.cjs --lan            allow devices on the same network
// node server.cjs --lan --open     also open the host page on this computer
// node server.cjs --port=9000      choose a different port
//
// Only the play build is served. Room memberships are held in memory.
// The relay never loads a player's save or writes guest data to disk.
'use strict';
const {createServer}=require('node:http');
const {randomBytes}=require('node:crypto');
const {createReadStream,stat,statSync}=require('node:fs');
const {spawn}=require('node:child_process');
const {join}=require('node:path');
const {networkInterfaces}=require('node:os');
const gameName='The Earth Is Cake - True Scale.html';
const maxPlayers=4,maxRooms=12,limit=16*1024*1024;
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode=()=>Array.from(randomBytes(6),v=>alphabet[v&31]).join('');
const encode=packet=>JSON.stringify(packet)+'\n';

function serveGame(game,req,res){
  stat(game,(err,file)=>{
    if(err||!file.isFile()){
      res.writeHead(503,{'Content-Type':'text/plain; charset=utf-8'});
      return res.end('Place the True Scale HTML next to server.cjs or run node build.cjs first.');
    }
    const etag='"'+file.size+'-'+file.mtimeMs+'"';
    res.setHeader('Cache-Control','no-cache');
    res.setHeader('ETag',etag);
    if(req.headers['if-none-match']===etag){res.writeHead(304);res.end();return}
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':file.size});
    if(req.method==='HEAD')return res.end();
    const source=createReadStream(game);
    res.on('close',()=>source.destroy());
    source.on('error',()=>res.destroy());
    source.pipe(res);
  });
}
async function read(req,max){
  if(Number(req.headers['content-length'])>max)throw Error();
  const parts=[];
  let bytes=0;
  for await(const part of req){
    bytes+=part.length;
    if(bytes>max)throw Error();
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts,bytes).toString('utf8'));
}

function localAddresses(){
  // Prefer the Wi-Fi or Ethernet address over virtual adapters. Only
  // use private network addresses, and only with an explicit --lan.
  const privateV4=/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
  const virtual=name=>Number(/^(utun|tun|wg|docker|br|vm|tap|veth)/i.test(name));
  return Object.entries(networkInterfaces()).sort(([a],[b])=>virtual(a)-virtual(b))
    .flatMap(([,list])=>list.filter(a=>!a.internal&&a.family==='IPv4'&&privateV4.test(a.address)).map(a=>a.address));
}
function createRoomServer({game=join(__dirname,gameName),lan=false}={}){
  const rooms=new Map(),sessions=new Map();
  function ids(room){return [...room.members.keys()]}
  function send(peer,line){
    if(!sessions.has(peer.token))return;
    if(peer.res.destroyed||peer.res.writableLength+Buffer.byteLength(line)>2*limit+4096){
      // Do not hold snapshots indefinitely for a stalled browser.
      peer.res.destroy();return;
    }
    peer.res.write(line);
  }
  function roster(room,except){
    const line=encode({kind:'roster',ids:ids(room)});
    for(const p of room.members.values())if(p!==except)send(p,line);
  }
  function leave(peer,reason){
    if(!sessions.delete(peer.token))return;
    const {room,res}=peer;
    room.members.delete(peer.id);
    if(!res.destroyed)res.end(encode({kind:'bye',reason}));
    if(peer.id===room.owner){
      rooms.delete(room.code);
      for(const p of room.members.values())leave(p,'The host left the room.');
    }else if(room.members.has(room.owner))roster(room);
  }
  function enter(request,res){
    if(res.destroyed)return;
    res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8',
      'Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'});
    const reject=reason=>res.end(encode({kind:'bye',reason}));
    if(request?.version!==1)return reject('Update the game to join this room.');
    let {code}=request;
    const id=randomBytes(12).toString('hex');
    if(code===null){
      if(rooms.size>=maxRooms)return reject('All rooms are in use. Try again in a moment.');
      do{code=newCode()}while(rooms.has(code));
      rooms.set(code,{code,owner:id,members:new Map()});
    }
    const room=rooms.get(code);
    if(!room)return reject('That room isn’t open. Check the code and try again.');
    if(room.members.size>=maxPlayers)return reject('That room already has four players.');
    const token=randomBytes(24).toString('hex');
    const peer={token,id,res,room,last:Date.now(),hidden:request.hidden===true,seq:0};
    sessions.set(token,peer);
    room.members.set(id,peer);
    res.socket.setKeepAlive(true,10000);
    res.on('close',()=>leave(peer,'The connection to the room was lost.'));
    const address=lan&&res.socket.remoteAddress==='127.0.0.1'&&/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(res.req.headers.host)
      ?localAddresses()[0]:undefined;
    send(peer,encode({kind:'ready',id,code,ids:ids(room),token,lan:address}));
    roster(room,peer);
  }
  function relay(sender,batch){
    if(!Array.isArray(batch)||batch.length!==3)return false;
    const [seq,hidden,packets]=batch;
    if(seq!==sender.seq+1||typeof hidden!=='boolean'||
       !Array.isArray(packets)||packets.length>128)return false;
    const {room,id}=sender;
    for(const item of packets){
      if(!Array.isArray(item)||item.length!==2)return false;
      const [to]=item;
      if(to!==null&&(typeof to!=='string'||to.length!==24))return false;
      if(id!==room.owner&&to!==room.owner)return false;
    }
    sender.last=Date.now();sender.hidden=hidden;sender.seq=seq;
    // A client never chooses its sender ID. A guest can address only
    // the host. Late packets to a departed guest have no recipient.
    for(const [to,body] of packets){
      const line=encode({kind:'packet',from:id,body});
      if(to===null){
        for(const p of room.members.values())if(p!==sender)send(p,line);
      }else if(id!==to&&room.members.has(to))send(room.members.get(to),line);
    }
    return true;
  }
  async function route(req,res){
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    const path=req.url.split('?')[0];
    function done(status){res.writeHead(status);res.end()}
    if(req.method==='GET'||req.method==='HEAD'){
      if(path==='/'||path==='/index.html'||path==='/'+encodeURIComponent(gameName))return serveGame(game,req,res);
      return done(path==='/favicon.ico'?204:404);
    }
    if(req.method!=='POST')return done(405);
    res.setHeader('Cache-Control','no-store');
    const {host,origin}=req.headers;
    if(!host||origin!=='http://'+host&&origin!=='https://'+host||
       req.headers['content-type']?.split(';')[0]!=='application/json')return done(403);
    if(path==='/_earth/room')return enter(await read(req,1024),res);
    if(path!=='/_earth/send'&&path!=='/_earth/leave')return done(404);
    const token=req.headers['x-earth-session'];
    const peer=sessions.get(token);
    if(!peer)return done(path==='/_earth/leave'?204:410);
    if(path==='/_earth/leave'){
      await read(req,64);
      leave(peer,'Room closed.');
      return done(204);
    }
    if(peer.receiving)return done(409);
    peer.receiving=true;
    try{
      const data=await read(req,limit+1024);
      if(!sessions.has(token))return done(410);
      return done(relay(peer,data)?204:400);
    }finally{peer.receiving=false}
  }
  const server=createServer((req,res)=>{
    route(req,res).catch(()=>{
      if(res.destroyed)return;
      if(!res.headersSent)res.writeHead(400,{'Connection':'close'});
      res.end();
    });
  });
  // Blank lines keep quiet feeds moving. A hidden tab's timers may run
  // only once a minute, so give it three ticks before releasing a spot.
  const tick=setInterval(()=>{
    const now=Date.now();
    for(const peer of sessions.values()){
      if(now-peer.last>(peer.hidden?180000:42000))leave(peer,'The connection to the room was lost.');
      else send(peer,'\n');
    }
  },5000);
  tick.unref();
  server.on('close',()=>clearInterval(tick));
  server.closeRooms=()=>{
    for(const peer of sessions.values())leave(peer,'The co-op server closed.');
  };
  return server;
}
module.exports={createRoomServer};

// Only an explicit --open on the command line launches a browser. The
// destination is a fixed loopback address with a validated port. Nothing
// from a URL, connected player or shell is used as a command.
function openHost(url){
  const mac=process.platform==='darwin',windows=process.platform==='win32';
  const system=windows?join(process.env.SystemRoot||'C:\\Windows','System32'):'';
  const app=windows?join(system,'rundll32.exe'):mac?'/usr/bin/open':'/usr/bin/xdg-open';
  const args=windows?[join(system,'url.dll')+',FileProtocolHandler',url]:[url];
  const fallback=()=>console.log('Open '+url+' in your browser.');
  try{
    const child=spawn(app,args,{shell:false,windowsHide:true,stdio:'ignore',cwd:windows?system:'/usr/bin'});
    child.once('error',fallback);
    child.once('exit',n=>{if(n)fallback()});
    child.unref();
  }catch{fallback()}
}

if(require.main===module){
  const opts=process.argv.slice(2);
  const lan=opts.includes('--lan'),open=opts.includes('--open');
  const port=Number(opts.find(s=>s.startsWith('--port='))?.slice(7)??4173);
  if(!Number.isInteger(port)||port<1||port>65535||
    opts.some(s=>s!=='--lan'&&s!=='--open'&&!/^--port=\d+$/.test(s))){
    console.error('Run node server.cjs [--lan] [--open] [--port=4173]');process.exitCode=1;
  }else if(!statSync(join(__dirname,gameName),{throwIfNoEntry:false})?.isFile()){
    console.error('The game is missing. Unzip the whole Play Together folder before starting.');
    process.exitCode=1;
  }else{
    const game=createRoomServer({lan});
    game.on('error',e=>{
      console.error(e.code==='EADDRINUSE'?
        'Port '+port+' is busy. If the game is already running, use its first window. Otherwise close the app using this port and try again.':
        e.message);
      process.exitCode=1;
    });
    game.listen(port,lan?'0.0.0.0':'127.0.0.1',()=>{
      const url='http://127.0.0.1:'+port+'/';
      console.log('Eat the Earth   '+url);
      if(lan){
        console.log('Play with up to three friends on trusted Wi-Fi. Keep this window open.');
        console.log('Choose Co-op > Host a game. Click the room code to copy the invite link.');
        console.log('Friends open the link on the same network and choose Join.');
        const addresses=localAddresses();
        for(const address of addresses)console.log('Friends can also enter the code at http://'+address+':'+port+'/');
        if(!addresses.length)console.log('No network address found. Check your Wi-Fi and restart Start Co-op.');
      }
      console.log('Press Control+C here to stop hosting.');
      if(open)openHost(url);
    });
    const stop=()=>{game.closeRooms();game.close()};
    process.once('SIGINT',stop);process.once('SIGTERM',stop);
  }
}
