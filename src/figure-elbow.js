import * as T from 'three/webgpu';
import {V,fade,clamp,mix} from './lib.js';
import {spin} from './figure-deform.js';
import {armWidth} from './neighbors.js';

// Sample a smooth normal on the *bent* skin. A rigidly rotated normal
// points out of the fold after the forearm presses into the upper arm.
// Use centred tangents along the ring and from wrist to shoulder.
function normals(points,normals,start,count){
  const stride=3*count,end=start+stride;
  for(let i=start;i<end;i+=3){
    const l=i===start?end-3:i-3,r=i===end-3?start:i+3;
    const x=points[r]-points[l],y=points[r+1]-points[l+1],z=points[r+2]-points[l+2];
    const a=points[i+stride]-points[i-stride],b=points[i+stride+1]-points[i-stride+1],c=points[i+stride+2]-points[i-stride+2];
    const nx=y*c-z*b,ny=z*a-x*c,nz=x*b-y*a;
    const k=1/Math.sqrt(nx*nx+ny*ny+nz*nz||1);
    normals[i]=k*nx;normals[i+1]=k*ny;normals[i+2]=k*nz;
  }
}
const hill=x=>Math.exp(-x*x);

// Skin a continuous arm using the actual plane of flexion. The inside
// has to compress and slide, while the skin across the point of the
// elbow has to stretch. The cloth at the shoulder and the wristband
// stay rigidly attached to their own bones.
export function elbow(arm,a,b,c,count){
  const {geometry:g}=arm,{position,normal,color}=g.attributes;
  const p=position.array,n=normal.array,tone=color.array;
  const rest=p.slice(),restN=n.slice(),restC=tone.slice();
  const {upper:h,lower:l}=c;
  const wool=c.id==='dot',hal=c.id==='hal',width=armWidth(c);
  const size=wool?70:width*(hal?42:38);
  const parts=arm.userData.parts;
  const [[first,last]]=parts.get(wool?'knit':'wrist');
  const lower=[],rows=[];
  // Static accessories are outside the articulated span.
  for(let i=0;i<position.count;i++){
    if((i<first||i>=last)&&rest[3*i+1]<-h)lower.push(3*i);
  }
  for(let j=first;j<last;j+=count){
    const t=-h-position.getY(j),d=Math.abs(t);
    if(t>l-48){for(let i=j;i<j+count;i++)lower.push(i*3);continue}
    if(t< -235)continue;
    const q=clamp(d/(size*1.45),0,1);
    rows.push({start:3*j,t,d,sign:t>0?1:-1,interior:j>first&&j+count<last,
      pressure:hill(d/(size*.87)),ease:fade(t<0?235:l-48,size*1.29,d),
      slide:q*(2-q),tangent:1-(1-q)**5,crease:hill(t/(wool?29:17)),fold:hill(t/(size*1.24)),
      peak:hill((t+82)/62),ridge:hill((t-72)/54),point:hill((t+1)/(size*.39))});
  }
  for(const attr of [position,normal,color])attr.setUsage(T.DynamicDrawUsage);
  g.boundingSphere=new T.Sphere(V(0,-h,0),h+178);
  const rotation=new T.Quaternion(),forward=V();
  return ()=>{
    rotation.copy(a.quaternion).invert().multiply(b.quaternion);
    spin(rotation,h,p,n,rest,restN,lower);
    forward.set(0,-1,0).applyQuaternion(rotation);
    const horizontal=Math.hypot(forward.x,forward.z);
    const nx=horizontal>1e-7?forward.x/horizontal:0,nz=horizontal>1e-7?forward.z/horizontal:1;
    const half=.5*Math.atan2(horizontal,-forward.y),sn=Math.sin(half),cs=Math.cos(half);
    const flex=fade(.051,.91,half);
    for(const row of rows){
      const {start,t,d,sign,slide,crease,fold,peak,ridge,point}=row;
      const angle=half*slide,cos=Math.cos(angle),sin=Math.sin(angle);
      const length=d*(1-.56*sn*(1-slide));
      const alongU=length*Math.sin(half*row.tangent),alongV=length*Math.cos(half*row.tangent);
      const end=start+3*count;
      for(let i=start;i<end;i+=3){
        const x=rest[i],z=rest[i+2];
        let r=nx*x+nz*z,across=nz*x-nx*z;
        const inside=fade(.08,.84,r/size);
        let seam=0;
        if(wool){
          // The knit bunches into short diagonal ridges to either side
          // of the inside fold. Vary the spacing as the elbow closes.
          const f=t-.27*across;
          seam=(hill((f-37)/16)-.73*hill((f-19)/11)
            +.84*hill((f+42)/18)-.62*hill((f+24)/12))*flex*fade(-.91,.18,r/size);
          r*=1+.028*seam;across*=1+.036*seam;
        }
        const outside=fade(.39,.94,-r/size);
        // Soft biceps, flexor mass and the smaller hard point of the
        // ulna. The last sits just below the two sides of the elbow.
        r+=flex*(inside*(peak*(wool?5.6:6*width)+ridge*2.1)-outside*point*size*.068);
        across*=1+flex*fold*(.022+.049*inside);
        // Coordinates along the bisector and across the fold. At the
        // back, roll the skin over the joint on a short rounded arc.
        let u=r*cos+alongU,v=alongV-r*sin;
        v=mix(v,d*cs,row.pressure*fade(-.63,0,r/size));
        if(r>0){
          const w=fade(0,.61,r/size);
          // Keep the two compressed faces apart. Slide skin toward the
          // crease instead of doubling the forearm back through itself.
          const bevel=r*(1-cs)*.984;
          const along=sn*d;
          const into=r*cs+along+bevel*Math.exp(-along/(bevel+.001));
          const squeeze=row.pressure*fade(.975,.008,r/size);
          const gap=Math.min(d*cs,d*(.006+2.2/(d+8.7)));
          const flat=mix(gap,d*cs,squeeze),open=cs*d-r*sn;
          const soft=Math.min(r*sn,14);
          const over=Math.max(0,soft-Math.abs(open-flat));
          const split=Math.max(flat,open)+over*over/(4*soft||1);
          u=mix(u,into,w);v=split;
        }
        // Fade back to the straight bones under the sleeve cap and
        // wristband even if the loose knitted sleeve folds onto itself.
        u=mix(r*cs+d*sn,u,row.ease);v=mix(d*cs-r*sn,v,row.ease);
        const y=sn*u-cs*v*sign;
        const along=cs*u+sn*v*sign;
        p[i]=nx*along+nz*across;p[i+1]=y-h;p[i+2]=nz*along-nx*across;
        const warm=outside*fold*flex*.059;
        const shadow=inside*flex*(.239*crease+.129*fold+.169*fade(29,2,v))-seam*.085;
        tone[i]=restC[i]*(1-shadow+.29*warm);
        tone[i+1]=restC[i+1]*(1-shadow*1.16-warm);
        tone[i+2]=restC[i+2]*(1-shadow*1.14-warm*.69);
      }
    }
    for(const row of rows)if(row.interior)normals(p,n,row.start,count);
    position.needsUpdate=normal.needsUpdate=color.needsUpdate=true;
  };
}
