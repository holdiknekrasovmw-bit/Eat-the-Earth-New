import {TAU} from './lib.js';

// Shared with the mesh builder. The water and service pipes, cable stays
// and access ladder are not columns. At the scale of the tank a whole leg
// is only one support cell across, so a grid cannot distinguish the two.
export function towerPoint(i,y,r=5.49-y*.049){
  const a=TAU*i/6+.11;
  return [r*Math.sin(a),y,r*Math.cos(a)];
}

const rim=Array.from({length:14},(_,i)=>[Math.sin(i*TAU/14),Math.cos(i*TAU/14)]);
function breakHeight(i,cuts){
  const [dx,,dz]=towerPoint(i,0,1);
  const tools=cuts.filter(({box:{min:a,max:b}})=>{
    const l=Math.max(0,a.y),h=Math.min(17.54,b.y);
    if(l>h)return false;
    const r=l<.56?.78:.26,start=5.49-l*.049,end=5.49-h*.049;
    return Math.max(dx*start,dx*end)+r>=a.x&&Math.min(dx*start,dx*end)-r<=b.x&&
      Math.max(dz*start,dz*end)+r>=a.z&&Math.min(dz*start,dz*end)-r<=b.z;
  });
  // Test the centre, interior and skin against the union of cuts. A deep
  // notch may leave a load-bearing strip on the other side of the leg.
  function gone(x,y,z){
    for(const c of tools)if(y>=c.box.min.y&&y<=c.box.max.y&&c.distance(x,y,z)<0)return true;
    return false;
  }
  for(const c of tools){
    const lo=Math.max(0,c.box.min.y),hi=Math.min(17.54,c.box.max.y);
    for(let y=lo;y<=hi;y+=.025){
      const a=5.49-.049*Math.max(.55,y),x=dx*a,z=dz*a;
      if(!gone(x,y,z))continue;
      const r=y<.56?.69:y<.795?.314:.247-.045*(y-.55)/16.99;
      if(rim.every(([u,v])=>gone(x+r*u,y,z+r*v)&&gone(x+r*.5*u,y,z+r*.5*v)))return y;
    }
  }
  return null;
}

export function towerGroups(part,tool,live){
  if(!tool.box||tool.box.min.y>17.54)return;
  const cuts=[tool,...part.cuts],breaks=[];
  for(let i=0;i<6;i++){
    const y=breakHeight(i,cuts);
    if(y===null)return;
    breaks.push(y);
  }
  // The riser tears loose at the flange and the ladder comes away with
  // its gallery. Keep the separate brick pump room and cut stumps planted.
  // Each leg can have been severed at a different height.
  const nearest=(x,z)=>(Math.round((Math.atan2(x,z)-.11)*6/TAU)+6)%6;
  function classify(x,y,z){
    if(y>17.54)return 0;
    if(x*x+z*z<1.26*1.26)return y<.34?1:0;
    if(x>5.37&&Math.abs(z)<.65)return y<.14?1:0;
    if(y<4.86&&x>.84&&z>3.24)return 1;
    if(y<1.1&&x*x+z*z<4.6*4.6)return 1;
    return y<=breaks[nearest(x,z)]?1:0;
  }
  const {xyz,count,step}=part.form,owner=new Uint8Array(count);
  // Silhouettes of diagonal stays can fill several metres of *air*
  // between the post and the pump room. Those voxels would interlock
  // when the frame started to tip. Use the actual columns and riser for
  // contacts below the bowl, allowing the ends to clear the torn joint.
  const axes=breaks.map((_,i)=>towerPoint(i,0,1));
  function frame(i){
    const x=xyz[3*i],y=xyz[3*i+1],z=xyz[3*i+2];
    if(y>=15.52||y>1.55&&x*x+z*z<.77*.77)return true;
    const leg=nearest(x,z),[dx,,dz]=axes[leg],a=5.49-.049*y;
    return y>breaks[leg]+step*1.85&&(x-dx*a)**2+(z-dz*a)**2<.26*.26;
  }
  for(let i=0;i<count;i++)owner[i]=1+classify(xyz[3*i],xyz[3*i+1],xyz[3*i+2]);
  const groups=[];
  for(let j=0;j<2;j++){
    const ids=part.ids.filter(i=>live[i]&&owner[i]===j+1&&(j||frame(i)));
    if(ids.length)groups.push({ids,fixed:j===1});
  }
  if(groups.length>1){groups.owner=owner;groups.classify=classify}
  return groups;
}
