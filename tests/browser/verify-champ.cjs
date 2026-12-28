// Inspect the exported MP4 independently of the renderer and the WAV.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {chromium}=require('playwright');

async function main(){
  const [input,rate='30']=process.argv.slice(2),fps=Number(rate);
  assert(input,'Pass the ending MP4 and optionally its frame rate');
  const file=resolve(input),bytes=readFileSync(file);
  // encoder.cjs writes one constant-duration video run before the audio
  // track. Verify both the run and the actual packet count.
  const field=(name,offset)=>{
    const i=bytes.indexOf(name);
    assert(i>0&&i<bytes.indexOf('mdat'),'Missing MP4 box '+name);
    return bytes.readUInt32BE(i+offset);
  };
  assert.equal(field('stts',8),1);
  assert.equal(field('mdhd',16)/field('stts',16),fps);
  assert.equal(field('stts',12),53*fps);
  assert.equal(field('stsz',12),53*fps);
  assert(bytes.includes('avc1')&&bytes.includes('mp4a'),'Expected H.264 and AAC');

  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--disable-background-networking']});
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(25000);
    // The local file stays in Chrome. A blob URL lets the test read
    // decoded pixels without disabling file-origin security.
    await page.setContent('<body style="margin:0"><input type="file" hidden><video muted style="display:block"></video>');
    await page.setInputFiles('input',file);
    await page.evaluate(()=>{
      const video=document.querySelector('video');
      video.src=URL.createObjectURL(document.querySelector('input').files[0]);
    });
    const ready=()=>page.waitForFunction(()=>{
      const v=document.querySelector('video');
      if(v.error)throw Error(v.error.message);
      return !v.seeking&&v.readyState>=2;
    });
    await ready();
    const {width,height,seconds}=await page.evaluate(()=>{
      const v=document.querySelector('video');
      return {width:v.videoWidth,height:v.videoHeight,seconds:v.duration};
    });
    assert(width>0&&height>0&&Math.abs(seconds-53)<.003);
    console.log({width,height,seconds,fps,frames:53*fps});
    if(process.env.FRAME_DIR)await page.setViewportSize({width,height});
    let previous;
    for(const t of [1.85,4.6,8.22,12.33,16.4,20.57,25.35,30.4,38.55,44.2,48.6,50.04,51.5,52.94]){
      await page.evaluate(t=>{document.querySelector('video').currentTime=t},t);
      await ready();
      const pixels=await page.evaluate(()=>{
        const c=document.createElement('canvas');c.width=128;c.height=80;
        const ctx=c.getContext('2d');
        ctx.drawImage(document.querySelector('video'),0,0,c.width,c.height);
        const {data}=ctx.getImageData(0,0,c.width,c.height),luma=[];
        for(let i=0;i<data.length;i+=4)luma.push((data[i]+2*data[i+1]+data[i+2])/4);
        return luma;
      });
      assert(Math.max(...pixels)-Math.min(...pixels)>12,'Blank decoded frame at '+t);
      if(previous){
        const change=pixels.reduce((sum,l,i)=>sum+Math.abs(l-previous[i]),0)/pixels.length;
        if(t>51)assert(change<2,'Results moved during the score hold at '+t);
        else assert(change>.25,'Repeated scene at '+t);
      }
      if(t<51)previous=pixels;
      if(process.env.FRAME_DIR)await page.screenshot({path:resolve(process.env.FRAME_DIR,'champ_decoded_'+t+'.jpg'),quality:96});
    }
    await page.evaluate(async()=>{
      const v=document.querySelector('video');v.currentTime=38.05;await v.play();
    });
    await page.waitForFunction(()=>document.querySelector('video').currentTime>38.95);
    const decoded=await page.evaluate(()=>{
      const v=document.querySelector('video');v.pause();
      return v.webkitAudioDecodedByteCount;
    });
    assert(decoded>1000,'Chrome did not decode the AAC track');
    console.log('Verified 14 frame seeks, three-second score hold and audio decoding');
  }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
