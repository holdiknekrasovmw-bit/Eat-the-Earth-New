import * as T from 'three/webgpu';
import {V,Surface,mat,mix,fade} from './lib.js';
import {color,dark} from './figure-mesh.js';
import {normalsOf} from './figure-deform.js';

// The teeth stay with the skull. The jaw rotates at the ear and the
// joint slides a little forward as it opens. Each profile has a different
// fulcrum, chin landmark, travel and relaxed distance between the lips.
const setting={
  hal: {joint:[-83,18],chin:[-199,205],drop:24,width:40},
  nia: {joint:[-49,1],chin:[-120,117],drop:17,width:34},
  mack:{joint:[-65,7],chin:[-164,130],drop:20,width:35},
  dot: {joint:[-52,12],chin:[-118,169],drop:19,width:36}
};
const bell=(a,w)=>Math.exp(-((a/w)**2));
export function lowerFace(parent,skin,c,f){
  const {joint:[jy,jz],chin:[cy,cz],drop,width}=setting[c.id];
  const {lipLine:{seam,w},depth}=skin.userData;
  const hal=c.id==='hal',mack=c.id==='mack';
  const face=skin.geometry,mask=face.attributes.position;
  const base=mask.array.slice();
  mask.setUsage(T.DynamicDrawUsage);
  const H=f.columns,N=2*H,cols=N+1;
  // Open one strip in the existing facial topology. The two borders
  // below are also the first and last row of the lip mesh. The inset
  // between them is real space, visible from either side of the nose.
  const indices=[];
  for(let p=0;p<face.index.count;p+=3){
    // Each successive pair of triangles spans one cell on the lathe.
    const cell=Math.floor(p/6),col=cell%w;
    if(Math.floor(cell/w)===seam&&(col<H||col>=w-H))continue;
    indices.push(face.index.getX(p),face.index.getX(p+1),face.index.getX(p+2));
  }
  face.setIndex(indices);
  const lip=dark(f.tint,hal||mack?.92:1),darkness=0x300f19;
  const colors=[dark(lip,.82),lip,lip,dark(lip,.72),0x641827,0x9f3744,0xc8585c,
    0x772537,darkness,0x200d14,0x200d14,0x57202a,0xffddae,0xfff1db,0x5d1e29,
    dark(lip,.8),lip,dark(lip,.79)];
  const rows=colors.length,band=new Surface();
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const k=band.vert(0,0,0,0,0,color(colors[j]).multiplyScalar(1-.32*(i/H-1)**4),[0,0,1]);
    if(j&&i)band.quad(k-cols-1,k-cols,k,k-1);
  }
  const lips=band.finish(parent,mat(0xffffff,.54,0,{vertexColors:true,side:T.DoubleSide}),false,true);
  lips.name='Expression';lips.frustumCulled=false;
  const {position,color:hue}=lips.geometry.attributes;
  const palette=hue.array.slice();
  position.setUsage(T.DynamicDrawUsage);hue.setUsage(T.DynamicDrawUsage);
  const border=[[],[]];
  for(let j=0;j<=1;j++)for(let i=-H;i<=H;i++)border[j].push((seam+j)*w+(w+i)%w);
  skin.userData.border=border;

  const vertices=[],edgeZone=[];
  const feather=hal?64:mack?40:46;
  const seamY=border.map(r=>mask.getY(r[0]));
  for(let i=0;i<mask.count;i++){
    const x=mask.getX(i),y=mask.getY(i),z=mask.getZ(i);
    const col=i%w,dx=col>w/2?col-w:col;
    const top=+(i>=(seam+1)*w),gap=Math.abs(seamY[top]-y);
    const extent=top?feather:feather+9;
    const inEdge=gap<extent&&Math.abs(dx)<H+9;
    if(inEdge){
      const k=H+Math.max(-H,Math.min(H,dx));
      const along=fade(H+9,H,Math.abs(dx)),vertical=gap/extent;
      const gain=(1-vertical)**2*(1+vertical*.99)*along;
      edgeZone.push([i,k,top,gain]);
    }
    // The hinge influence crosses the entire mandible, including the
    // underside. Leaving a stationary ring under the lip makes a dimple.
    const jaw=fade(f.y+28,f.y-24,y)*fade(hal?-125:-83,hal?95:51,z+Math.max(0,f.y-y)*.31);
    const cheek=bell(y-f.y-4,hal?41:30)*bell(Math.abs(x)-(hal?80:51),hal?45:31)*fade(0,69,z);
    if(inEdge||jaw+cheek>.00001)vertices.push([i,x,y,z,jaw,cheek]);
  }
  // Deltas at the lip vermilion borders propagate into nearby cheek and
  // chin rings. The outer contour of the jaw is not scaled by the mouth.
  const offsets=border.map(row=>row.map(()=>V()));
  const noseRoom=hal?1.6:mack?1.15:1.38;
  const target=V();
  let last;
  function move(open,nod,pressure,joy,swallow,round=0,wide=0){
    if(last&&last[0]===open&&last[1]===nod&&last[2]===pressure&&last[3]===joy&&last[4]===swallow&&last[5]===round&&last[6]===wide)return;
    last=[open,nod,pressure,joy,swallow,round,wide];
    const fullness=pressure*(hal?8:mack?5.8:5)+.86*joy;
    const side=nod*(hal?2.15:1.71)-.77*pressure;
    const jawY=drop*open+pressure*3.16-2.22*nod+.85*swallow;
    const theta=jawY*.61/(cz-jz),sn=Math.sin(theta),cs=Math.cos(theta)-1;
    const advance=.86*open+.7*pressure;
    const hy=-jawY-(cy-jy)*cs+(cz-jz)*sn;
    const hz=advance-(cy-jy)*sn-(cz-jz)*cs;
    for(const [i,x,y,z,a,b] of vertices){
      const dy=(y-jy)*cs-(z-jz)*sn+hy,dz=(y-jy)*sn+(z-jz)*cs+hz;
      mask.setXYZ(i,x+a*side+Math.sign(x)*b*fullness*.35,
        y+a*dy+b*(joy*2.4+.85*nod),z+a*dz+b*fullness);
    }
    // Round vowels come forward at the lips without scaling the chin.
    const narrow=1-.091*pressure-.061*swallow-.29*round+.132*wide;
    const lights=fade(.19,.61,open);
    for(let i=0;i<=N;i++){
      const t=i/H-1,u=t*(1.16-.16*t*t),x=u*mix(t<0?f.left:f.right,width,open)*narrow;
      const v=Math.sqrt(Math.max(0,1-u*u)),edge=u*u;
      const corners=edge*(f.wing+4*joy-4*pressure+2.4*wide)+u*f.smirk;
      const baseline=f.y+mix(corners,-3.7*edge,open)+pressure*.34+nod*.54;
      const widthLip=f.lip*v*(.95+.08*pressure);
      const hi=baseline+(noseRoom+open*f.up)*v+.047*widthLip*Math.cos(3*Math.PI*u);
      const lo=baseline-(1.14+open*f.down)*v-.57*pressure*v;
      const top=hi+widthLip*.61,bottom=lo-widthLip;
      const ix=x+side*(.61-.26*v);
      const z0=depth(x,baseline)+1.23+pressure*1.07;
      const z1=depth(x,bottom+jawY*v)+1.24+advance+pressure*1.07;
      const pout=4.5*round*v;
      const zLo=mix(z0,z1,v)+pout,zHi=mix(z0,depth(x,top)+1.22+pressure*1.35,v)+pout;
      offsets[0][i].fromBufferAttribute(mask,border[0][i]).negate().add(target.set(ix,bottom,zLo));
      offsets[1][i].fromBufferAttribute(mask,border[1][i]).negate().add(target.set(ix,top,zHi));

      const gap=hi-lo,volume=v*open,depthLip=widthLip*.64+1.41*v;
      // Broad lip rolls lead back to a recessed tongue, mouth cavity,
      // and the short cream-colored edge of a single upper tooth plate.
      const trough=(hal?25:21)*volume;
      for(let j=0;j<rows;j++){
        let y=lo,z=zLo;
        switch(j){
          case 0:y=bottom;break;
          case 1:y-=widthLip*.59;z+=depthLip*.8;break;
          case 2:y-=widthLip*.19;z+=depthLip;break;
          case 3:y+=gap*.029;z+=depthLip*.41;break;
          case 4:y+=gap*.074;z-=trough*.51;break;
          case 5:y+=gap*.14;z-=trough*.56;break;
          case 6:y+=gap*(.19+.09*v);z-=trough*.6;break;
          case 7:y+=gap*(.21+.119*v);z-=trough*.79;break;
          case 8:y+=gap*.35;z-=trough*1.38;break;
          case 9:y+=gap*.55;z=mix(zLo,zHi,.55)-trough*1.51;break;
          case 10:y+=gap*.78;z=zHi-trough*1.28;break;
          case 11:y+=gap*.79;z=zHi-trough*.41;break;
          case 12:y+=gap*.816;z=zHi-trough*.29;break;
          case 13:y+=gap*.975;z=zHi-trough*.24;break;
          case 14:y=hi;z=zHi;break;
          case 15:y=hi+widthLip*.065;z=zHi+.67*depthLip;break;
          case 16:y=hi+widthLip*.353;z=zHi+.74*depthLip;break;
          case 17:y=top;z=zHi;break;
        }
        const p=j*cols+i;
        position.setXYZ(p,ix,y,z);
        if(j>=5&&j<=7||j===12||j===13){
          const r=p*3,k=j>=12?lights*fade(.86,.428,Math.abs(u)):lights;
          hue.setXYZ(p,mix(.059,palette[r],k),mix(.008,palette[r+1],k),mix(.016,palette[r+2],k));
        }
      }
    }
    for(const [i,k,top,gain] of edgeZone){
      const v=offsets[top][k],j=i*3;
      mask.array[j]+=v.x*gain;mask.array[j+1]+=v.y*gain;mask.array[j+2]+=v.z*gain;
    }
    mask.needsUpdate=position.needsUpdate=hue.needsUpdate=true;
    normalsOf(face);normalsOf(lips.geometry);
  }
  return move;
}
