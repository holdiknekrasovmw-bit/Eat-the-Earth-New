// Record the exact browser frames. Each screen capture is one AVC access
// unit. Keep the MP4 movie atom at the front so even local scrubbing is fast.
const {readFileSync,writeFileSync}=require('node:fs');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
module.exports=async function recorder(page,width,height,fps){
 const out=[];
 let count=0,config;
 await page.evaluate(async ([width,height,fps])=>{
   const opts={codec:'avc1.42E02A',width,height,bitrate:Math.round(width*height*fps*.55),framerate:fps,
     latencyMode:'realtime',avc:{format:'avc'}};
   if(!(await VideoEncoder.isConfigSupported(opts)).supported)throw Error('No H.264 support');
   let ready=[],header,failed;
   const b64=q=>q.toBase64?q.toBase64():btoa(Array.from({length:Math.ceil(q.length/2048)},(_,i)=>String.fromCharCode(...q.subarray(i*2048,i*2048+2048))).join(''));
   const encoder=new VideoEncoder({
     output(chunk,meta){
       if(meta?.decoderConfig?.description)header=b64(new Uint8Array(meta.decoderConfig.description));
       const bytes=new Uint8Array(chunk.byteLength);chunk.copyTo(bytes);
       ready.push([chunk.type,Math.round(chunk.timestamp*fps/1e6),b64(bytes)]);
     },
     error(e){failed=String(e)}
   });
   encoder.configure(opts);
   let n=0;
   window.pushFrame=async([src,repeat])=>{
     if(failed)throw Error(failed);
     if(src){
       const data=Uint8Array.fromBase64?Uint8Array.fromBase64(src):Uint8Array.from(atob(src),x=>x.charCodeAt(0));
       const image=await createImageBitmap(new Blob([data],{type:'image/jpeg'}));
       for(let k=0;k<repeat;k++){
         if(encoder.encodeQueueSize>2)await encoder.flush();
         const frame=new VideoFrame(image,{timestamp:Math.round(n*1e6/fps),duration:Math.round(1e6/fps)});
         encoder.encode(frame,{keyFrame:n%(fps*2)===0});frame.close();n++;
       }
       image.close();
     }else{await encoder.flush();encoder.close()}
     if(failed)throw Error(failed);
     const result={ready,header};ready=[];return result;
   };
 },[width,height,fps]);
 async function push(bytes,repeat=1){
   let result=await page.evaluate(pair=>pushFrame(pair),[bytes?.toString('base64')||null,repeat]);
   if(result.header)config=Buffer.from(result.header,'base64');
   for(const [type,n,data] of result.ready){
     assert.equal(n,out.length,'skipped or reordered frame');
     out.push({key:type==='key',bytes:Buffer.from(data,'base64')});
   }
   if(bytes)count+=repeat;
 }
 return {frame:push,async finish(target,sound=null){
   await push(null);
   assert.equal(count,out.length);assert(config&&out[0].key);
   const mp4=movie(out,config,width,height,fps,sound?packSound(sound):null);
   writeFileSync(target,mp4);
   return {frames:out.length,seconds:out.length/fps,bytes:mp4.length};
 }};
};
function packSound(wav){
 const target=wav+'.aac';
 execFileSync('afconvert',['-f','adts','-d','aac ','-b','128000',wav,target]);
 const bytes=readFileSync(target),frames=[];
 for(let i=0;i<bytes.length;){
   assert.equal(bytes.readUInt16BE(i)&0xfff6,0xfff0);
   assert.equal(bytes[i+2]>>6,1,'AAC LC');
   assert.equal(bytes[i+2]>>2&15,4,'44.1 kHz');
   assert.equal((bytes[i+2]&1)*4+(bytes[i+3]>>6),1,'mono');
   const n=((bytes[i+3]&3)<<11)+(bytes[i+4]<<3)+(bytes[i+5]>>5);
   const header=bytes[i+1]&1?7:9;
   assert(n>header&&i+n<=bytes.length);
   frames.push(bytes.subarray(i+header,i+n));i+=n;
 }
 return frames;
}
function movie(packets,description,width,height,fps,sound=null){
 const join=(...b)=>Buffer.concat(b),str=s=>Buffer.from(s,'ascii'),zero=n=>Buffer.alloc(n);
 function u32(...v){const b=zero(4*v.length);v.forEach((x,i)=>b.writeUInt32BE(x,4*i));return b}
 function u16(...v){const b=zero(2*v.length);v.forEach((x,i)=>b.writeUInt16BE(x,2*i));return b}
 const box=(type,...parts)=>join(u32(8+parts.reduce((s,p)=>s+p.length,0)),str(type),...parts);
 const atom=(type,flags,...content)=>box(type,u32(flags),...content);
 const matrix=u32(65536,0,0,0,65536,0,0,0,0x40000000);
 const ftyp=box('ftyp',str('isom'),u32(512),str('isomiso2avc1mp41'));
 const n=packets.length,duration=n*1000,rate=fps*1000;
 const mvhd=atom('mvhd',0,u32(0,0,rate,duration,65536),u16(256),zero(10),matrix,zero(24),u32(sound?3:2));
 const tkhd=atom('tkhd',7,u32(0,0,1,0,duration),zero(16),matrix,u32(width*65536,height*65536));
 const mdhd=atom('mdhd',0,u32(0,0,rate,duration),u16(0x55c4,0));
 const hdlr=atom('hdlr',0,u32(0),str('vide'),zero(12),str('VideoHandler\0'));
 const vmhd=atom('vmhd',1,zero(8));
 const dinf=box('dinf',atom('dref',0,u32(1),atom('url ',1)));
 const codec=box('avc1',zero(6),u16(1),zero(16),u16(width,height),u32(72<<16,72<<16,0),u16(1),zero(32),
     u16(24,65535),box('avcC',description));
 const stsd=atom('stsd',0,u32(1),codec);
 const stts=atom('stts',0,u32(1,n,1000));
 const keys=packets.flatMap((p,i)=>p.key?[i+1]:[]);
 const stss=atom('stss',0,u32(keys.length,...keys));
 const stsc=atom('stsc',0,u32(1,1,n,1));
 const stsz=atom('stsz',0,u32(0,n,...packets.map(p=>p.bytes.length)));
 const videoBytes=packets.reduce((n,p)=>n+p.bytes.length,0);
 const soundTrack=offset=>{
   // Core Audio AAC-LC uses 2112 samples of priming. Trim those and
   // the last packet's padding on the movie timeline.
   const total=sound.length*1024,skip=2112;
   assert(total>=skip+Math.round(duration/rate*44100));
   const head=atom('tkhd',7,u32(0,0,2,0,duration),zero(12),u16(256,0),matrix,u32(0,0));
   const trim=box('edts',atom('elst',0,u32(1,duration,skip),u16(1,0)));
   const clock=atom('mdhd',0,u32(0,0,44100,total),u16(0x55c4,0));
   const handler=atom('hdlr',0,u32(0),str('soun'),zero(12),str('SoundHandler\0'));
   const descriptor=(id,...parts)=>{const p=join(...parts);assert(p.length<128);return join(Buffer.from([id,p.length]),p)};
   const config=descriptor(5,u16(0x1208));
   const decoder=descriptor(4,Buffer.from([0x40,0x15,0,3,0]),u32(128000,128000),config);
   const esds=atom('esds',0,descriptor(3,u16(2),zero(1),decoder,descriptor(6,Buffer.from([2]))));
   const mp4a=box('mp4a',zero(6),u16(1),zero(8),u16(1,16,0,0),u32(44100*65536),esds);
   const table=box('stbl',atom('stsd',0,u32(1),mp4a),atom('stts',0,u32(1,sound.length,1024)),
     atom('stsc',0,u32(1,1,sound.length,1)),atom('stsz',0,u32(0,sound.length,...sound.map(frame=>frame.length))),
     atom('stco',0,u32(1,offset)));
   const media=box('mdia',clock,handler,box('minf',atom('smhd',0,u32(0)),dinf,table));
   return box('trak',head,trim,media);
 };
 const moov=offset=>{
   const stco=atom('stco',0,u32(1,offset));
   const stbl=box('stbl',stsd,stts,stss,stsc,stsz,stco);
   const minf=box('minf',vmhd,dinf,stbl);
   const trak=box('trak',tkhd,box('mdia',mdhd,hdlr,minf));
   return box('moov',mvhd,trak,...(sound?[soundTrack(offset+videoBytes)]:[]));
 };
 return join(ftyp,moov(ftyp.length+moov(0).length+8),box('mdat',...packets.map(p=>p.bytes),...(sound||[])));
}
