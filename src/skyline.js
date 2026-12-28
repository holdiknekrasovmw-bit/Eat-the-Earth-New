import {V,PI,fade} from './lib.js';
import {noise,folds,rockFace} from './land-noise.js';
const sin=Math.sin,cos=Math.cos;
const gaussian=(x,k)=>Math.exp(-x*x*k);
const delta=(a,b)=>Math.atan2(sin(a-b),cos(a-b));
const terrain=(a,x)=>{
  const q=a+.048*sin(x*4.8+4.6*a);
  return .40*sin(7*q+1.2)+.235*cos(4.0*q-x)+.16*sin(15*q-2.6)
    +.1*cos(23*q+6*x+3.4)+.088*sin(35*q+x*4.8)-.048*cos(47*q+x*5.3);
};
function alpine(t,f){
  const a=t+.024*sin(5*f+8*t)+.008*cos(9*f+17*t);
  let h=37+.2*terrain(a,f)*21+4*sin(17*a)+2*cos(36*a)+.68*sin(61*a);
  for(const [where,size,width] of [[-17,41,8],[7,35,6],[16,19,5],[40,26,9],[96,37,12],[119,22,8],[152,32,11],[184,37,7],[198,24,6],[240,32,9],[279,36,10],[317,26,10]]){
    const x=Math.abs(delta(a,where*PI/180))*180/PI/width;
    if(x<2.26)h+=size*gaussian(x,.82)*(1-.19*Math.min(x*2.4,1));
  }
  return h;
}
export function terrainPoint(i,a,f){
  const far=i===2;
  const d=[81,109,174][i]+[42,54,67][i]*f+4*cos(7*a+i)+6*sin(3*a+2*i);
  const hump=terrain(a+i*.41,f);
  let h;
  if(far){
    const row=f-.83;
    h=(alpine(a,f)+2.4*sin(a*45+4*f))*fade(-.14,.87,f)-Math.abs(row)**1.55*27;
    h+=f<.86?f*1.6*sin(160*a+f*8):-(f-.86)*95;
  }else{
    const slope=i?fade(-.1,.865,f):fade(.03,.914,f);
    const hill=(i===0?19:33)+hump*(i===0?10.7:12.4);
    h=slope*hill-2.5-Math.max(0,f-.90)*52;
  }
  const x=sin(a)*d,z=-cos(a)*d;
  const twist=folds(x*.112+z*.093,z*.108);
  const rocks=rockFace(x*.744,z*.702);
  if(far){
    h+=(twist*2.689+5.108*rocks+noise(x*.376,z*.272)*1.25)*fade(.09,.697,f);
    h+=1.718*Math.cos(a*96+f*3.999+twist)*fade(33,66,h);
  }else h+=(1.759*twist+1.929*rocks)*fade(.118,.75,f);
  return V(x,h,z);
}
