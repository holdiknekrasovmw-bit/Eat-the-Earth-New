const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--disable-background-networking']});
 try{
   const page=await browser.newPage({viewport:{width:768,height:480}});
   page.setDefaultTimeout(25000);
   await page.goto(pathToFileURL(resolve(process.argv[2])).href);
   await page.waitForFunction('document.querySelector("video")?.readyState>=2');
   const summary=await page.evaluate(()=>{
     const v=document.querySelector('video');
     v.pause();v.controls=false;
     return {width:v.videoWidth,height:v.videoHeight,seconds:v.duration,error:v.error?.code};
   });
   console.log(summary);
   const middle=process.argv[3]==='middle';
   const room=process.argv[3]==='room',profile=process.argv[3]==='profile',cast=process.argv[3]==='neighbors',hands=process.argv[3]==='hands';
   const close=process.argv[3]==='close',bite=process.argv[3]==='bite',lap=process.argv[3]==='lap',gear=process.argv[3]==='gear',look=process.argv[3]==='look',air=process.argv[3]==='air';
   assert(!summary.error&&summary.width===(middle?1600:hands?1280:room||profile||cast||close||bite||gear||look||air?1440:lap?1280:1536)&&summary.height===(middle?900:hands?800:room||profile||cast||close||bite||gear||look||air?900:lap?800:960));
   assert(Math.abs(summary.seconds-(middle?540:room?493/2:profile?552:hands?378:cast?765:air?480:close?240:bite?630:look?450:gear?1200:lap?1274:1163)/30)<.002);
   let prev;
   const sixTakes=[0,3,6,9,12,15].flatMap(start=>[.12,1.29,2.77].map(t=>start+t));
   for(const t of (middle?sixTakes:room?[.01,.48,.86,1.09,1.2,1.45,1.72,1.91,2.32,3.43,4.31,5.11,5.37,5.77,5.96,6.42,7.52,8.13]:profile?[.01,.54,.97,1.56,2.39,2.71,3.13,4.25,4.7,5.35,5.66,6.61,7.09,7.68,8.89,9.35,10.17,11.01,11.95,12.71,13.61,13.87,14.78,15.52,16.64,17.12,17.84,18.36]:hands?[.01,.62,1.29,1.67,1.96,2.37,3.61,4.78,5.21,5.76,6.44,6.61,7.3,8.22,8.49,9.13,10.05,11.14,11.59,12.01,12.52]:cast?[.02,.91,1.67,3.09,3.94,4.58,4.86,5.48,6.3,7.24,8.71,9.46,10.86,11.78,13.61,14.78,15.23,16.47,17.6,18.33,19.4,19.99,20.84,21.45,22.97,23.7,25.21]:air?[.01,.55,1.52,2.53,3.75,4.87,5.44,6.64,7.61,8.72,9.92,11.24,12.28,13.12,13.44,13.64,13.91,14.28,14.7,15.28,15.95]:close?[.07,.89,1.23,1.57,1.7,1.91,2.1,2.35,2.6,2.86,3.19,3.4,3.71,4.09,4.51,4.89,5.46,5.99,6.45,6.89,7.27,7.93]:bite?[.12,.92,1.41,1.72,3.51,4.25,6.4,6.67,8.94,9.32,10.19,11.62,12.25,13.30,14.81,15.24,15.9,17.69,18.68,19.8,20.89]:look?[.1,1.6,1.87,3.1,4.2,5.86,7.1,8.22,9.65,11.05,12.46,13.67,14.9]:gear?[0.12,1.18,2.78,4.25,5.85,7.31,8.91,10.38,11.73,13.98,16.5,19.31,20.91,22.88,25.4,28.78,30.38,32.11,34.63,36.71,38.03,39.6,39.91]:lap?[.02,4.1,6.3,12.8,21.44,24.23,31,38.2,42.28]:[.02,6.2,12.7,18.2,23.9,25.9,30,34.75,38.57])){
     await page.evaluate(t=>new Promise((yes,no)=>{
       const v=document.querySelector('video');
       v.addEventListener('seeked',()=>yes(),{once:true});
       v.addEventListener('error',()=>no(new Error('Invalid video')),{once:true});
       v.currentTime=t;
     }),t);
     await page.waitForTimeout(95);
     const img=await page.screenshot({path:resolve(process.env.FRAME_DIR||__dirname,(middle?'middle_':room?'room_':profile?'profile_':hands?'hands_':cast?'cast_':air?'air_':close?'close_':bite?'bite_':look?'look_':gear?'gear_':lap?'lap_':'')+'decoded_'+t+'.jpg'),quality:91});
     console.log(t,img.length);
     assert(img.length>12000&&(!prev||!img.equals(prev)));prev=img;
   }
   if(bite||process.argv.includes('--audio')){
     const sound=await page.evaluate(async()=>{
       const v=document.querySelector('video');v.currentTime=.6;
       v.muted=true;
       await v.play();
       await new Promise(resolve=>setTimeout(resolve,720));
       v.pause();
       return {decoded:v.webkitAudioDecodedByteCount,time:v.currentTime,error:v.error?.message};
     });
     console.log('Audio stream',sound);
     assert(!sound.error&&sound.time>.9&&sound.decoded>1000);
   }
   console.log('Validated MP4 metadata and frame seeks');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
