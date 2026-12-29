// Preferences belong to this device. Never write them to a world save or
// include them in a co-op update. "Quality" preserves the existing budget,
// including the lower cap on small screens and older graphics backends.
import {store} from './keep.js';
const storageKey='earth-cake.graphics.v1';
export const presets={
  Performance:{scale:70,shadows:'Low',temporal:false,ambient:false,glow:false},
  Balanced:{scale:85,shadows:'Medium',temporal:true,ambient:false,glow:true},
  Quality:{scale:100,shadows:'High',temporal:true,ambient:true,glow:true}
};
export function graphicsPreset(values,features={}){
  return Object.keys(presets).find(name=>Object.keys(presets[name]).every(key=>
    features[key]===false||values[key]===presets[name][key]))||'Custom';
}
const requestedPreset=query=>{
  const requested=query?.get('quality')?.trim().toLowerCase();
  return Object.keys(presets).find(name=>name.toLowerCase()===requested);
};
// Until the player applies settings of their own, the game picks them.
export function automaticGraphics(query){
  if(requestedPreset(query))return false;
  if(query?.get('quality')?.trim().toLowerCase()==='auto')return true;
  try{return !store.getItem(storageKey)}catch{return true}
}
export function readGraphics(query,fallback='Quality'){
  // A launch link can pick a preset before the first frame. Only Apply
  // in the graphics panel should replace this device's saved settings.
  const preset=requestedPreset(query);
  if(preset)return {...presets[preset]};
  const values={...presets[fallback]};
  try{
    const saved=JSON.parse(store.getItem(storageKey));
    if(saved)for(const key of Object.keys(values)){
      if(Object.values(presets).some(p=>p[key]===saved[key]))values[key]=saved[key];
    }
  }catch{}
  return values;
}
export function saveGraphics(values){
  // No saved settings means automatic, as on a first visit.
  try{
    if(values.auto)store.removeItem(storageKey);
    else store.setItem(storageKey,JSON.stringify(values,Object.keys(presets.Quality)));
    return true;
  }
  catch{return false}
}
export function shadowSize(budget,quality){
  const fraction={Low:.4,Medium:.68,High:1}[quality];
  return Math.max(1,Math.round(budget*fraction));
}
export function pixelRatio(w,h,device,maxPixels,scale,least=0){
  // Apply the percentage to both axes after capping for the device.
  // Keep at least a single pixel if the viewport is temporarily tiny.
  const native=Math.min(device,Math.sqrt(maxPixels/(w*h)));
  // Three rounds down. Avoid losing a row to e.g. 720 * .7 = 503.999999.
  return Math.max(1/Math.min(w,h),Math.min(native,Math.sqrt(least/(w*h))),scale===100?native:native*(scale/100)+Number.EPSILON);
}
