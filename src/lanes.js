import {clamp,fade} from './scalar.js';
import {roadCurves} from './watershed.js';

// Read just the occupied square of the full-resolution mask. Keep the
// original pixel origin and scale, even at the edge of the square.
export function readMask(g,size,scale,extent,threshold,share){
  const middle=size/2;
  const half=Math.min(middle,Math.ceil(scale*extent)+1);
  const start=middle-half,width=2*half;
  const data=g.getImageData(start,start,width,width).data;
  if(share){
    // Trees and roadside props must agree on every painted edge. Send
    // the occupied texels to the other worker without copying the art.
    const pixels=new Uint8Array(width*width);
    for(let i=0;i<pixels.length;i++)pixels[i]=data[i*4+3]>threshold?1:0;
    Object.assign(share,{pixels,width,start,scale,middle});
    return maskLookup(share);
  }
  return (x,z)=>{
    const i=Math.floor(x*scale+middle)-start,j=Math.floor(z*scale+middle)-start;
    return i>=0&&j>=0&&i<width&&j<width&&data[4*(i+j*width)+3]>threshold;
  };
}
export function maskLookup({pixels,width,start,scale,middle}){
  return (x,z)=>{
    const i=Math.floor(x*scale+middle)-start,j=Math.floor(z*scale+middle)-start;
    return i>=0&&j>=0&&i<width&&j<width&&pixels[i+j*width]===1;
  };
}

// These splines also draw the distant road in the colour atlas. Store
// signed distance in two channels, plus the distance to a painted dash,
// so the verge and paint are as sharp as the road under the first car.
function trace(path){
  const samples=[];
  let x=path[0][0],z=path[0][1],length=0;
  const value=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)-a+d)));
  for(let i=0;i<path.length-1;i++){
    const a=path[Math.max(0,i-1)],b=path[i],c=path[i+1],d=path[Math.min(path.length-1,i+2)];
    const n=Math.ceil(Math.hypot(b[0]-c[0],b[1]-c[1])*10);
    for(let j=1;j<=n;j++){
      const u=value(a[0],b[0],c[0],d[0],j/n);
      const v=value(a[1],b[1],c[1],d[1],j/n);
      const dx=u-x,dz=v-z,len=Math.hypot(dx,dz);
      if(len>1e-6)samples.push({x,z,dx,dz,len,length});
      x=u;z=v;length+=len;
    }
  }
  return {samples,length};
}

export function lanes(data,size){
  const pixels=size/108,mid=size/2,nearest=new Float32Array(size*size).fill(4);
  const paths=roadCurves();
  for(let n=0;n<paths.length;n++){
    const {length,samples}=trace(paths[n]);
    const w=n<3?1:.58,pad=.56*w;
    // The southern loop leaves town to the west and returns from the
    // east. Fit an integral number of repeats between the two ends.
    const repeats=(length*15+120)/7.9;
    const period=n===1?(7.9*Math.round(repeats)-120)/length:15;
    for(const {x,z,dx,dz,len,length:s} of samples){
      const x0=Math.floor((Math.min(x,x+dx)-pad)*pixels+mid),x1=Math.ceil((Math.max(x,x+dx)+pad)*pixels+mid);
      const z0=Math.floor((Math.min(z,z+dz)-pad)*pixels+mid),z1=Math.ceil((Math.max(z,z+dz)+pad)*pixels+mid);
      for(let j=z0;j<z1;j++){
        const b=(j+.5-mid)/pixels-z;
        for(let i=x0;i<x1;i++){
          const a=(i+.5-mid)/pixels-x;
          const dot=(a*dx+b*dz)/len;
          const t=clamp(dot,0,len);
          const side=(dx*b-dz*a)/len;
          const square=(side*side+(dot-t)**2)/(w*w);
          const k=j*size+i;
          if(square>.55*.55||square>=nearest[k])continue;
          // The bridge itself owns the pavement on the crossing.
          if(x>8&&x<16.4&&z< -1.9&&z> -5.5){
            const along=((i+.5-mid)/pixels-12.3)-.111*((j+.5-mid)/pixels+3.6733);
            if(Math.abs(along)<3.803)continue;
          }
          nearest[k]=square;
          const off=Math.round(32767.5*(1+side/(.56*w)));
          const phase=(60+(s+dot)*period)/7.9;
          const tip=Math.min(s,length-s)*15;
          const end=n>=3?fade(2,6,tip):1;
          data[4*k]=off>>8;data[4*k+1]=off&255;
          const dash=1-end+end*2*Math.abs(phase-Math.round(phase));
          data[4*k+2]=128+(Math.abs(side)<.18*w?Math.round(127*dash):0);
        }
      }
    }
  }
  return data;
}
