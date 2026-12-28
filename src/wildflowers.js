import {Color} from 'three/webgpu';
import {rng,TAU} from './lib.js';
const {sin,cos,sqrt}=Math;

// Use the first draw of the old two-ring clump to seed its replacement.
// Its phase, lean and six samples per spoke must still advance the common
// stream, otherwise changing one petal relocates every downstream bed.
export function plantSeed(rand,n){
  const seed=rand()*4294967296;
  for(let i=0;i<1+6*n;i++)rand();
  return rng(seed);
}

export function wildflowers(s,compact=false){
  const color=new Color();
  function point(x,y,z,nx,ny,nz,paint,light,u,v){
    const k=1/sqrt(nx*nx+ny*ny+nz*nz);
    return s.point(x,y,z,nx*k,ny*k,nz*k,color.setHex(paint).multiplyScalar(light),u/512,1-v/512);
  }
  function stem(x,y,z,a,b,c,w,n){
    const base=s.length;
    for(let j=0;j<n;j++){
      const u=cos(j*TAU/n),v=-sin(j*TAU/n);
      point(x+u*w,y,z+v*w,u,0,v,0x56761c,.69,276+j*86/n,492);
      point(a+u*w*.73,b,c+v*w*.73,u,0,v,0x80a42c,1.1,276+j*86/n,409);
    }
    for(let j=0;j<n;j++){
      const i=base+2*j,k=base+2*((j+1)%n);
      s.tri(i,k,i+1);s.tri(i+1,k,k+1);
    }
  }
  // Bent along a central vein. The lower row spreads out, the upright
  // leaves grow from inside the same cuttable centre.
  function leaf(x,y,z,a,length,w,h,bend,paint,light,broad){
    const u=cos(a),v=sin(a),grade=h/length;
    const curl=broad?.23*sin(3*a+31*x-11*z):0;
    function p(t,across,dy,gain){
      const d=length*t,b=w*(across+curl*t*t);
      const lean=grade+(1-2*t)*(broad?3.52:2)*bend/length;
      const roll=across*.53-curl*t;
      return point(x+u*d-v*b,y+t*h+bend*dy+w*curl*across*t,z+v*d+u*b,
        -u*lean-v*roll,1,-v*lean+u*roll,paint,light*gain,128+117*across,499-230*t);
    }
    const root=p(0,0,0,.47),tip=p(1,0,0,1.22);
    if(broad){
      // Three cross sections follow the painted midrib, letting the tip
      // roll away from the sun independently of the cupped root.
      const first=s.length;
      for(let i=0;i<3;i++){
        const t=.204+i*.29,k=4*t*(1-t),wide=i===1?1:i?.644:.71;
        const level=.88+i*.121;
        const j=p(t+.027,wide,.77*k,level);
        p(t,0,k,level*1.13);
        p(t-.024,-wide*.962,.803*k,level*1.017);
        if(!i){s.tri(root,j,j+1);s.tri(root,j+1,j+2)}
        else for(let f=j;f<j+2;f++){
          s.tri(f-3,f,f-2);s.tri(f-2,f,f+1);
        }
      }
      s.tri(first+6,tip,first+7);s.tri(first+7,tip,first+8);
    }else{
      const mid=p(.48,0,1,1.21),left=p(.351,1,.52,.87),right=p(.38,-1,.58,1.09);
      s.tri(mid,root,left);s.tri(mid,right,root);
      s.tri(mid,left,tip);s.tri(mid,tip,right);
    }
  }
  function head(x,y,z,yaw,tilt,radius,paint,r,sun,full=sun){
    const u=cos(yaw),v=sin(yaw),c=cos(tilt),d=sin(tilt);
    const n=sun?16:r.int(6,8),phase=TAU*r();
    // The local disc is perpendicular to the stem's nod. Lift and
    // twist vary per petal, including the edge that catches the light.
    function p(a,t,h,lean,ink,light,seed=false,cup=false){
      const i=t*cos(a),j=t*sin(a),k=j*c-h*d;
      const ny=(cup?-c:c)-lean*j*d,nz=(cup?-d:d)+lean*j*c;
      return point(x+radius*(u*i+v*k),y+radius*(j*d+h*c),z+radius*(v*i-u*k),
        -u*i*lean-v*nz,ny,-v*i*lean+u*nz,ink,light,
        cup?128+220*i:seed?448+125*i:384+111*i,cup?128-220*j:seed?448-125*j:128-111*j);
    }
    const face=p(0,0,sun?.258:.211,0,0xffffff,1.11,sun);
    if(full){
      // The green cup follows the seed disc without dragging the seed
      // pattern or the front-facing normal around to its underside.
      const back=p(0,0,-.117,0,0x58721c,.83,false,true);
      for(let i=0;i<n;i++){
        p(phase+i*TAU/n,sun?.445:.297,.093,-.74,0x78ac39,1.2,false,true);
        s.tri(back,back+1+(i+1)%n,back+1+i);
      }
    }
    const first=s.length;
    for(let i=0;i<n;i++){
      const a=phase+i*TAU/n;
      if(full)p(a,sun?.445:.297,.093,-.61,0xffffff,1.11,sun);
      p(a,sun?.445:full?.297:.409,full?.093:.022,.1,paint,.94);
    }
    for(let i=0;i<n;i++){
      const a=phase+i*TAU/n,step=TAU/n;
      const j=first+(full?2:1)*i,l=first+(full?2:1)*((i+1)%n);
      const t=r.range(.86,1.08),lift=r.range(.041,.312);
      if(full){
        const inner=sun?.746:.612;
        const left=p(a+step*.029,inner*t,lift*.68+.094,.22,paint,1.09);
        const leftLip=p(a+step*(sun?.229:.117),.891*t,lift+.053,.27,paint,1.17);
        const tip=p(a+step*.477,t,lift+.069,.353,paint,1.29);
        const rightLip=p(a+step*(sun?.726:.837),.919*t,lift-.012,.34,paint,1.27);
        const right=p(a+step*.971,inner*t,lift*.68+.008,.18,paint,1.16);
        const fold=p(a+step*.51,inner*t,lift*.61-.003,-.137,paint,1.03);
        s.tri(face,j,l);
        s.tri(j+1,left,fold);s.tri(left,leftLip,fold);s.tri(leftLip,tip,fold);
        s.tri(fold,tip,rightLip);s.tri(fold,rightLip,right);
        s.tri(fold,right,l+1);s.tri(j+1,fold,l+1);
      }else{
        // The inner vertex is pulled in between two rounded petals.
        const left=p(a+step*.134,.911*t,lift,.29,paint,1.15);
        const right=p(a+step*.842,.872*t,lift-.07,.23,paint,1.21);
        s.tri(face,j,left);s.tri(face,left,right);s.tri(face,right,l);
      }
    }
  }
  function sunflower(x,y,z,yaw,h,k,tilt,paint){
    const dx=cos(yaw)*.022,dz=sin(yaw)*.022;
    stem(x,y-.054,z,x+dx,y+h,z+dz,.011,7);
    for(let i=0;i<5;i++){
      const t=.21+i*.122;
      leaf(x+t*dx,y+h*t,z+t*dz,yaw+i*2.38+h*13,1.19*k,.348*k,.215*k,.27*k,0x77a928,1,true);
    }
    head(x+dx,y+h,z+dz,yaw,Math.PI*.5-tilt,k,paint,rng((x*2113+z*8731)*1e6),true);
  }
  function bush(x,y,z,w,h,d,paint,r){
    const a=r()*TAU,near=!compact&&x*x+z*z<240,n=near?9:6;
    const root=point(x,y-.37*h,z,0,-1,0,paint,.43,128,128);
    const top=point(x,y+.769*h,z,0,1,0,paint,1.33,128,128);
    for(let i=0;i<n;i++){
      const angle=a+TAU*i/n,u=cos(angle),v=-sin(angle);
      const t=r.range(.572,.769);
      point(x+u*w*t,y+h*r.range(.246,.369),z+v*d*t,u,.08,v,paint,.81,128+107*u,128+107*v);
    }
    if(near)for(let i=0;i<n;i++){
      const angle=a+TAU*(i+.39)/n,u=cos(angle),v=-sin(angle);
      const t=r.range(.391,.51);
      point(x+u*w*t,y+h*r.range(.52,.696),z+v*d*t,u,1.03,v,paint,1.07,128+63*u,128+63*v);
    }
    for(let i=0;i<n;i++){
      const j=top+1+i,k=top+1+(i+1)%n;
      if(near){s.tri(j,k,j+n);s.tri(k,k+n,j+n);s.tri(top,j+n,k+n)}
      else s.tri(top,j,k);
      s.tri(root,k,j);
    }
    const count=near?10:compact?3:7;
    for(let j=0;j<count;j++){
      const angle=a+j*2.39996+sin(a+8.2*j)*.159,u=cos(angle),v=sin(angle);
      const t=j/count,length=r.range(.938,1.115)*(1-.39*t*t)*sqrt((w*u)**2+(d*v)**2);
      leaf(x,y+h*(.164+.34*t),z,angle,length,w*r.range(.193,.309),
        h*(r.range(.021,.315)+.427*t),h*r.range(.239,.427),paint,.88+t*.456,near);
    }
  }
  function flower(x,y,z,u,v,h,k,paint,r){
    const at=y+h*r.range(1.138,1.47),near=!compact&&x*x+z*z<240;
    stem(x,y+.187*h,z,u,at,v,k*.117,3);
    const yaw=near?Math.atan2(x,-z)+r.range(-.86,.86):r()*TAU;
    head(u,at,v,yaw,r.range(.22,.81),k,paint,r,false,near);
  }
  return {sunflower,bush,flower};
}
