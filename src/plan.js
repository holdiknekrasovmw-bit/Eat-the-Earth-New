import { group, half, V, clamp, fade, mix } from './lib.js';
export const G=.14, front=16.2, pathZ=8.25, walkZ=9.85, lipZ=12.10, gutterZ=12.46;
export const crossZ=46.50;
// Shared by the straight sidewalk openings and the two curved returns.
export const courtEntry={cx:41,halfRoad:2.91,bend:4.43};
export const halfX=60,halfZ=90;
export const parcels=[
  // east side, from the entrance toward the tower
  {id:0,side:1,center: 30,style:2,number:112,mirror:false},
  {id:1,side:1,center: 10,style:0,number:116,mirror:false},
  {id:2,side:1,center:-10,style:1,number:120,mirror:true},
  {id:3,side:1,center:-30,style:4,number:124,mirror:false},
  {id:4,side:-1,center: 30,style:5,number:111,mirror:false},
  {id:5,side:-1,center: 10,style:3,number:115,mirror:true},
  {id:6,side:-1,center:-10,style:6,number:119,mirror:true},
  {id:7,side:-1,center:-30,style:7,number:123,mirror:false},
];
export function lot(parent,q){
  const p=group(parent,front*q.side,G,q.center,-q.side*half,q.number+' Sycamore Ln');
  if(q.mirror)p.scale.x=-1;
  return p;
}
export function apron(x){return fade(3.16,2.33,Math.abs(x-5.6))}
export function heightAt(x,z){
  const dx=Math.abs(x),dz=Math.abs(z);
  if(dz>=50.6)return G;
  if(dx<3.74||dz>=42.4)return 0;
  if(dz>39.8 && dx<6.7 && Math.hypot(6.7-dx,dz-39.8)>2.60)return 0;
  if(dx<4.1)return -.012;
  if(dx>6.35 ||dz>40)return G;
  const lot=parcels[(x>0?0:4)+Math.max(0,Math.min(3,Math.floor((40-z)/20)))];
  const u=(z-lot.center)*lot.side*(lot.mirror?-1:1);
  return G-.124*apron(u)*clamp((6.35-dx)/2.08,0,1);
}

export class Streetscape{
  constructor(place){
    this.place=place;
    this.halfX=halfX;this.halfZ=halfZ;
    this.bodySize=place?.start||1;
    this.base=place?.index?()=>0:heightAt;
  }
  blocks=[];
  steps=[];
  stepBins=new Map();
  rect(parent,x0,z0,x1,z1,top=null){
    parent.updateWorldMatrix(true,false);
    const a=parent.localToWorld(V(x0,0,z0)),b=parent.localToWorld(V(x1,0,z1));
    // Parcels and their fixtures have right-angle rotations on the master plan.
    const bounds=[Math.min(a.x,b.x),Math.min(a.z,b.z),Math.max(a.x,b.x),Math.max(a.z,b.z)];
    if(top==null){this.blocks.push(bounds);return bounds}
    // Retain live rows so cutting and restoring a step immediately
    // changes its support, even on the exact boundary between cells.
    const row=[...bounds,top+a.y];
    this.steps.push(row);
    for(let i=Math.floor(row[0]/4);i<=Math.floor(row[2]/4);i++){
      for(let j=Math.floor(row[1]/4);j<=Math.floor(row[3]/4);j++){
        const k=i*4096+j;
        if(!this.stepBins.has(k))this.stepBins.set(k,[]);
        this.stepBins.get(k).push(row);
      }
    }
    return row;
  }
  disk(parent,x,z,r){
    parent.updateWorldMatrix(true,false);
    const a=parent.localToWorld(V(x,0,z));
    this.blocks.push([a.x,a.z,r]);return this.blocks.at(-1);
  }
  floor(x,z,drop=this.drop?.(x,z)||0){
    let y=this.base(x,z)-drop;
    const steps=this.stepBins.get(Math.floor(x/4)*4096+Math.floor(z/4));
    if(steps)for(const row of steps){
      if(!row.off&&x>=row[0]&&z>=row[1]&&x<=row[2]&&z<=row[3])y=Math.max(y,row[4]);
    }
    return y;
  }
  footing(x,z,yaw=0){
    const drop=this.drop?.(x,z)||0,floor=this.floor(x,z,drop);
    if(!drop)return floor;
    // The eyes are over the cut when leaning down. The weight is on
    // two heels a little farther back. A player straddles a fork-sized
    // hole, but still steps down when the support on both sides is gone.
    const s=this.bodySize,sn=Math.sin(yaw),cs=Math.cos(yaw);
    const x0=x+.083*s*sn,z0=z+.083*s*cs;
    const heel=side=>{
      const u=x0+side*.124*s*cs,v=z0-side*.124*s*sn;
      if(Math.abs(u)>this.halfX||Math.abs(v)>this.halfZ)return floor;
      return this.floor(u,v);
    };
    return Math.max(floor,Math.min(this.base(x,z),Math.max(heel(-1),heel(1))));
  }
  move(p,dx,dz,feet,terrain){
    const r=.24;
    // walkingSurfaces takes permanent ownership of tagged footprints.
    // Only the remaining solid blockers need the simple circle test.
    if(this.blockCount!==this.blocks.length||this.walker!==this.obstacles){
      this.solids=this.blocks.filter(b=>!b.surface);
      this.blockCount=this.blocks.length;this.walker=this.obstacles;
    }
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/(.05*Math.min(this.bodySize,10))));
    for(let i=0;i<steps;i++){
      let x=p.x+dx/steps,z=p.z+dz/steps;
      for(const b of this.solids){
        if(b.off||b.surface)continue;
        const round=b.length===3;
        const f=b.corner||0;
        const cx=round?b[0]:clamp(x,b[0]+f,b[2]-f),cz=round?b[1]:clamp(z,b[1]+f,b[3]-f);
        const d2=(x-cx)**2+(z-cz)**2,rad=r+(round?b[2]:f);
        if(d2<rad*rad){
          if(d2<1e-10){x=p.x;z=p.z;continue}
          const t=rad/Math.sqrt(d2);
          x=cx+(x-cx)*t;z=cz+(z-cz)*t;
        }
      }
      if(this.obstacles)[x,z]=this.obstacles(x,z,p,feet,terrain);
      p.x=x;p.z=z;
    }
  }
}
