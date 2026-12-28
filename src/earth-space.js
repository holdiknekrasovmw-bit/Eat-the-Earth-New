// All lengths in the simulation are metres. The origin is on the road
// between the houses, so the fork keeps sub-millimetre precision at 1×.
import * as T from 'three/webgpu';
import {folds} from './land-noise.js';
import {V,PI,TAU,fade,clamp,mix} from './lib.js';
import {landform,outerRim,recipeAt,town} from './watershed.js';
import {planetRadius,baseRadius,fieldUnit,streetHeight,totalVolume} from './dimensions.js';
export {fieldUnit,streetHeight,totalVolume};
import {sampleShore,outerWeight,outerBlend,innerBlend} from './shore-grid.js';

export const R=planetRadius;
export const B=baseRadius;
export const center=V(0,-B,0);
export const radiusAt=p=>Math.hypot(p.x,p.y+B,p.z);
export const outward=(p,result=V())=>result.subVectors(p,center).normalize();
const rad=PI/180,Y=V(0,1,0);
export function horizonAt(lon,lat,heading=0){
  const a=lon*rad,b=lat*rad,c=Math.cos(a),s=Math.sin(a),t=Math.cos(b),v=Math.sin(b);
  const east=V(-s,0,-c),up=V(c*t,v,-s*t),south=V(c*v,-t,-s*v);
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(east,up,south))
    .multiply(new T.Quaternion().setFromAxisAngle(Y,heading)).normalize();
}
// Coast on the southwest side, mountain ridge to the northeast.
export const geographic=horizonAt(-121.558,36.0444,-.95);
const fromGeo=geographic.clone().invert();
export const atCoordinates=(lon,lat,heading=0)=>horizonAt(lon,lat,heading).premultiply(fromGeo);
export function coordinates(p){
  const d=outward(p).applyQuaternion(geographic);
  return [Math.atan2(-d.z,d.x)/rad,Math.asin(clamp(d.y,-1,1))/rad];
}
export function valleyPoint(p,out=V()){
  const k=B/(fieldUnit*Math.max(.00001,p.y+B));
  return out.set(p.x*k,(radiusAt(p)-R)/fieldUnit,p.z*k);
}
// A very shallow terrace joins the four street exits exactly at grade.
// The valley, surf and high country all follow the radial normal.
function terrace(u,v){
  const edge=town(u,v);
  if(edge>4)return 0;
  const d=(u*u+v*v)*fieldUnit**2;
  return d/(Math.sqrt(B*B+d)+B)*(1-fade(0,4,edge));
}
export function onEarth(u,h,v,out=V()){
  const x=u*fieldUnit,z=v*fieldUnit;
  const k=(R+fieldUnit*h+terrace(u,v))/Math.hypot(x,B,z);
  return out.set(x*k,(k-1)*B,z*k);
}
// Keep the two triangular grids identical for drawing, measuring cake and
// walking. The outer flange runs down to sea level in the same coordinates.
export function geography(data){
  const land=landform(.5,data),{radius,altitude}=land;
  const rim=outerRim(land,data?.ring);
  const outer=rim.radii[65];
  // The high country runs into a second, lower chain of hills.
  // Follow ridges and valleys instead of drawing a rectangular border.
  function plateau(x,z){
    const edge=Math.max(Math.abs(x),Math.abs(z));
    if(edge<=radius)return 0;
    if(edge>=outer)return 1;
    const variation=folds(.026*x,.031*z)*17+folds(.068*x,.049*z)*6;
    const d=Math.hypot(x,z)+variation;
    return fade(radius,radius+22,edge)*fade(121,221,d);
  }
  function elevation(u,v){
    const d=Math.max(Math.abs(u),Math.abs(v));
    if(d>=outer)return 0;
    if(d<=radius)return altitude(u,v);
    return rim.lookup(u,v)*(1-plateau(u,v));
  }
  function relief(u,v){
    return fieldUnit*elevation(u,v)+terrace(u,v);
  }
  let heights=data?.heights;
  const globePoint=V();
  function globalHeight(x,y,z){
    const {width:w,height:h,levels:t}=heights;
    const q=globePoint.set(x,y,z).normalize().applyQuaternion(geographic);
    const u=(Math.atan2(-q.z,q.x)/TAU+.5)*w-.5;
    const v=clamp((.5-Math.asin(clamp(q.y,-1,1))/PI)*h-.5,0,h-1.000001);
    const i=Math.floor(u),j=v|0;
    const x0=(i+w)%w,x1=(x0+1)%w,s=j*w;
    return mix(mix(t[x0+s],t[x1+s],u-i),mix(t[x0+s+w],t[x1+s+w],u-i),v-j);
  }
  function continent(x,y,z){
    if(!heights)return 0;
    if(y>0&&heights.shore){
      const f=B/y,u=x*f,v=z*f,d=Math.max(Math.abs(u),Math.abs(v));
      if(u*u+v*v<outerBlend*outerBlend){
        const local=sampleShore(heights.shore,u,v,d);
        const radial=Math.sqrt(u*u+v*v);
        return radial<=innerBlend?local:mix(local,globalHeight(x,y,z),outerWeight(radial));
      }
    }
    return globalHeight(x,y,z);
  }
  function height(n){
    return surfaceRadius(n.x,n.y,n.z);
  }
  function surfaceRadius(x,d,z){
    if(d>0&&Math.max(Math.abs(x),Math.abs(z))*B<outer*fieldUnit*d){
      const f=B/(fieldUnit*d);
      const u=x*f,v=z*f,weight=plateau(u,v);
      return R+relief(u,v)+(weight>0?weight*continent(x,d,z):0);
    }
    return R+continent(x,d,z);
  }
  function depth(x,y,z){
    const d=y+B;
    return surfaceRadius(x,d,z)-Math.sqrt(x*x+d*d+z*z);
  }
  function flavor(p,keyAt){
    const r=radiusAt(p);
    if(r<R*.57)return 'velvet';
    // A triangle is the chord of a sphere. At a planetary radius its
    // center can sit tens of metres below sea level in open water.
    if(r<R*.91)return 'birthday';
    const q=valleyPoint(p);
    if(p.y>-B){
      const d=Math.max(Math.abs(q.x),Math.abs(q.z));
      if(q.y>-.35&&d<outer&&plateau(q.x,q.z)<.45)return recipeAt(q);
      if(heights?.shore&&(q.x*q.x+q.z*q.z)*fieldUnit*fieldUnit<outerBlend*outerBlend){
        const h=continent(p.x,p.y+B,p.z);
        return h<.75?'blueberry':h>2700?'vanilla':h>410?'forest':'matcha';
      }
    }
    return keyAt(...coordinates(p));
  }
  return {land,rim,outer,plateau,elevation,height,depth,flavor,continent,
    get heights(){return heights},set heights(data){heights=data}};
}
