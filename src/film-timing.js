import {track} from './neighbor-motion.js';
import {fade,mix} from './scalar.js';

// Seconds since the player chose Play. Keep all set changes on the same
// clock as the audio, including when the tab is paused in mid-flight.
export const glow=7.98,hatShot=9.4,hatLift=10.16,reaction=11.94,liftoff=13.36;
export const aboard=15.58,hatLands=17.06,back=34.02;
// Let the player recover before standing up. Keep the last two steps
// locked to the original street camera and the start of live input.
export const stand=back+4.4,filmLength=42.8;
// Let the question finish, then follow the neighbor's eyes to the street.
export const carGlance=stand+.26,carPan=stand+.82;
export const menuToStreet=filmLength-2.376;
export function letterbox(t,aspect,still=false){
  const open=still?Number(t<filmLength-.36):1-fade(menuToStreet,filmLength-.134,t);
  const base=mix(.037,.076,fade(.75,1.48,aspect));
  return open*mix(base,.024,fade(1.615,2.235,aspect));
}
export function framedLens(fov,inset){
  if(!inset)return fov;
  return 360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)/(1-2*inset));
}
// The flame is still lit when the ship arrives. Hold the table rig
// during the flight, then start the two steps back to the street.
const candleTime=track([[0,0],[4.58,3.02],[7.74,5.93],[glow,6.02],[9.4,6.21],[13.37,6.28]]);
export function picnicTime(t){
  if(t<aboard)return candleTime(t);
  if(t<stand)return 11.62;
  return 11.62+(t-stand);
}
export const shots=[
  [2.54,1.46],[4.54,3.34],[5.69,4.97],[hatShot,7.22],
  [reaction,10.63],[liftoff,12.87],[aboard,14.56],
  [19.13,17.12],[21.86,21.35],[23.54,22.67],[27.04,25.43],
  [28.76,27.95],[30.27,29.69],[31.78,31.12],[back,32.84],
  [back+1.6,back+1.21],[stand+1.37,stand+.11],[filmLength,stand+2.23]
];
export function fixedCameraTime(t){
  return shots.find(([end])=>t<end)?.[1]??shots.at(-1)[1];
}
