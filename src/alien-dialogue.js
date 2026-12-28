import {speech} from './briefing-speech.js';
import {mix} from './scalar.js';
import {voiceAt} from './party-lines.js';

export const championshipVoices={host:18.49,earth:23.96,waiter:37.92};
const windows={...voiceAt,...championshipVoices};
export function articulation(key,time){
  const a=speech[key];
  if(!a)return null;
  const f=(time-windows[key])*60;
  if(f<0||3*f>=a.length)return null;
  const n=Math.floor(f),i=3*n;
  const v=j=>.01*mix(a[i+j],a[i+j+3]||0,f-n);
  return {open:v(0),round:v(1),wide:v(2)};
}
