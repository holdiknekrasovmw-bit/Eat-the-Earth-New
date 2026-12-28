// Use explicit times and the actual rendering and voice paths. Seeks
// are deterministic and stay isolated from saves, just like intro.cjs.
module.exports=async({page,load,ev,snap,assert,data,log})=>{
  await load(false,false,'&menu');
  await page.locator('#menuPlay').click();
  assert(await ev('lane.intro.playing'));
  await page.waitForTimeout(708);
  const times=data?data.split(',').map(Number):
    [.57,.93,1.46,2.38,2.83,3.78,4.95,5.31,5.72,6.64,7.36,8.09,8.28,8.46,8.99,9.31,9.4,9.55,10.16,
    10.6,10.86,11.12,11.63,12.11,12.43,12.83,13.29,13.47,13.98,14.18,14.73,15.15,15.88,16.17,16.52,16.67,16.86,17.06,17.53,18.15,
    19.45,20.27,21.54,22.74,23.88,25.93,27.87,29.95,31.21,32.78,34.02,34.31,34.5,34.83,35.21,
    36.06,36.36,36.92,37.86,38.16,38.99,39.69,40.47,41.02,41.7,42.65];
  for(const t of times){
    await ev(t=>lane.intro.step(t-lane.intro.time),t);
    await snap(String(Math.round(t*100)).padStart(4,'0'),true,16);
  }
  log('At the end',await ev('({time:lane.intro.time,playing:lane.intro.playing})'));
};
