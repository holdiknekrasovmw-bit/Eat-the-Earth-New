import {Vector3,Quaternion} from 'three/webgpu';
import {R,center} from './earth-space.js';
import {fade,mix} from './scalar.js';

// All heights are measured from the live camera. A bite can leave the eyes
// far above a crater floor while the horizon itself is already below sea level.
export function airProfile(height,size,finished=false){
  const h=Math.max(height,0);
  const air=finished?0:Math.exp(-Math.max(h-400,0)/25300);
  return {
    air,
    dip:Math.acos(R/(R+h)),
    width:.042+.287*air,
    clear:finished?1:fade(1600,11500,h),
    stars:finished?1:fade(12500,79200,h),
    // The valley and ocean grades from the Surface Cut meet gradually
    // as the camera climbs. The first blocks keep the street palette.
    grade:fade(14,85,size)*mix(.48,.345,fade(1400,12600,h))
  };
}

// The shader measures the height of each viewing ray above the sphere.
// Store the drop in the apparent radius, with more precision near the edge.
// A cut through the exact tangent can still leave ocean just in front of it.
export const maxRecession=230000;

// Air spreads beyond the edge of a cut. Average over the full azimuth
// ring so even a cut that crosses north has a continuous falloff. Keep
// the geometric horizon untouched for the next terrain revision.
export function diffuseHorizon(raw){
  const n=raw.length,r=Math.max(1,Math.round(n*.027));
  const a=new Float32Array(n),b=new Float32Array(n),values=new Uint8Array(n);
  function blur(input,output){
    let sum=0;
    for(let j=-r;j<=r;j++)sum+=input[(j+n)%n];
    for(let i=0;i<n;i++){
      output[i]=sum/(2*r+1);
      sum+=input[(i+r+1)%n]-input[(i+n-r)%n];
    }
  }
  function update(){
    blur(raw,a);blur(a,b);blur(b,a);
    for(let i=0;i<n;i++)values[i]=Math.round(a[i]);
  }
  update();
  return {values,update};
}
export function horizonMask(samples=768){
  const values=new Uint8Array(samples).fill(255);
  const ring=new Float64Array(2*samples);
  for(let i=0;i<samples;i++){
    const a=2*Math.PI*((i+.5)/samples-.5);
    ring[2*i]=Math.sin(a);ring[2*i+1]=-Math.cos(a);
  }
  const east=new Vector3(),south=new Vector3(),up=new Vector3(),p=new Vector3();
  const normal=new Vector3(),side=new Vector3(),axes=new Quaternion(),candidates=[];
  const steps=10,axial=new Float64Array(steps+1),radial=new Float64Array(steps+1);
  function edge(){
    let inside=0;
    for(let j=0;j<=steps;j++){
      p.copy(center).addScaledVector(up,axial[j]).addScaledVector(side,radial[j]);
      let distance=Infinity;
      for(const tool of candidates){
        if(p.distanceToSquared(tool.o)>tool.max**2)continue;
        // The visible outer shell overlaps the scoop's inner lining.
        distance=Math.min(distance,tool.distance(p.x,p.y,p.z)+.017*tool.r);
        if(distance<0)break;
      }
      if(distance>=0){
        if(!j)return 255;
        // Interpolate across the cut so the light slides as we walk.
        const outside=Math.min(distance,radial[j-1]-radial[j]);
        return Math.round(255*(1-(j-1+inside/(inside+outside))/steps));
      }
      inside=-distance;
    }
    return 0;
  }
  let solid=true,previous=null,lastRevision=-1,eyeDistance=-1;
  function fill(){
    if(solid)return false;
    values.fill(255);solid=true;
    return true;
  }
  function update(eye,frame,cells,revision=cells?.size){
    // Azimuth is measured in the carried sky frame. Looking around
    // changes only the in-shader lookup, never the shape of the mask.
    const d=eye.distanceTo(center);
    if(!cells?.size||d<R+400){
      lastRevision=-1;previous=null;return fill();
    }
    if(cells===previous&&lastRevision===revision&&Math.abs(d-eyeDistance)<.25&&axes.equals(frame))return false;
    previous=cells;lastRevision=revision;eyeDistance=d;axes.copy(frame);
    up.set(0,1,0).applyQuaternion(frame);
    // For a ray whose nearest point to Earth's centre is b, its first
    // intersection with the crust is acos(b/d) - acos(b/R) from up.
    const tangent=Math.acos(R/d);
    const lower=Math.acos((R-maxRecession)/d)-Math.acos((R-maxRecession)/R);
    const top=R*R/d,rim=R*Math.sin(tangent);
    candidates.length=0;
    let hit=false;
    for(const {tool} of cells){
      if(tool.r<5000)continue;
      normal.subVectors(tool.o,center);
      const h=normal.dot(up),r=Math.sqrt(Math.max(0,normal.lengthSq()-h*h));
      const a=Math.min(tangent,Math.max(lower,Math.atan2(r,h)));
      if((R*Math.cos(a)-h)**2+(R*Math.sin(a)-r)**2>tool.max**2)continue;
      if((top-h)**2+(rim-r)**2<=tool.max**2)hit=true;
      candidates.push(tool);
    }
    if(!hit)return fill();
    for(let j=0;j<=steps;j++){
      const b=R-maxRecession*(j/steps)**2;
      const a=Math.acos(b/d)-Math.acos(b/R);
      axial[j]=R*Math.cos(a);radial[j]=R*Math.sin(a);
    }
    east.set(1,0,0).applyQuaternion(frame);
    south.set(0,0,1).applyQuaternion(frame);
    let changed=false;
    solid=true;
    for(let i=0;i<samples;i++){
      side.copy(east).multiplyScalar(ring[2*i]).addScaledVector(south,ring[2*i+1]);
      const k=edge();
      if(k!==values[i]){changed=true;values[i]=k}
      if(k!==255)solid=false;
    }
    return changed;
  }
  return {values,update};
}
