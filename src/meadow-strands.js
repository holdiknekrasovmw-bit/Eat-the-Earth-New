import {Color} from 'three/webgpu';
import {rng,TAU} from './lib.js';
import {town,banks,channel,spine,seaLevel,roadCurves} from './watershed.js';
import {nearBuilding} from './homesteads.js';

// Small rooted fans follow the facets of the actual walkable land.
// They share the field mesh, its draw, shadow and bite history. Each
// patch keeps a local triangle order so the cutter can skip distant hills.
export function meadowStrands(s,{altitude:H},art){
  const r=rng(419805),c=new Color();
  const grass=[0x7baf37,0x719635,0x758f26,0x87ad33,0x92b73e,0x99bc4c];
  const bank=[0x4a9441,0x6e9c37,0x709748,0x78a538,0x457934];
  const bloom=[0xffedcb,0xffd85f,0xf8f0ff,0xffa02e,0xfff7df,0xed93aa];
  const plant=(x,z,wet,petals)=>{
    const y=H(x,z);
    if(y<seaLevel(z)+.015||y>10||banks(x,z)<.042||town(x,z)<.035||
       art.feature(x,z)||nearBuilding(x,z,.05))return;
    const height=r.range(.013,.035)*(wet?1.6:1);
    const paint=r.pick(wet?bank:grass);
    const angle=r()*TAU,wide=wet?7:5,dist=x*x+z*z,distant=dist>324;
    // Root each fan at a single point instead of allocating three new
    // vertices per blade. Keep the normals tipped toward the sky, like
    // the small grasses in the front yards.
    const root=s.point(x,y-.0025,z,0,1,0,c.setHex(paint).multiplyScalar(.51),.24,.035);
    for(let i=0;i<wide;i++){
      const a=angle+i*2.4,dx=Math.cos(a),dz=Math.sin(a);
      const h=height*r.range(.48,1.19),w=h*r.range(.093,.189)*(distant?1.25:1);
      const x0=x+dz*w,z0=z-dx*w;
      const leaf=c.setHex(paint),light=r.range(1.64,2.67);
      // The far banks use one fewer, broader blade. Sample its colour
      // anyway so the next fan retains its exact place in saved worlds.
      if(distant&&i===wide-1)continue;
      const k=s.point(x0,H(x0,z0)-.0025,z0,dx*.6,.8,dz*.6,leaf.multiplyScalar(.741),.45,.061);
      const bent=dist<104&&(i===1||i===3);
      if(bent){
        // A few broader, arching blades interrupt the pointed fans beside
        // the road. Use the same three random samples at every distance.
        const d=.148+.17*Math.cos(5*a),b=h*.66;
        const u=x+h*(dx*d+.053),v=z+h*dz*d;
        s.point(u,y+b,v,dx*.8,.6,dz*.8,leaf.multiplyScalar(1.21),.23,.258);
        s.point(u+dz*w*.831,y+b-w*.34,v-dx*w*.831,dx*.8,.6,dz*.8,leaf,.408,.244);
        s.tri(root,k+1,k);s.tri(k,k+1,k+2);
      }
      const tip=s.point(x+h*(dx*.831+.19),y+h,z+h*dz*.831,dx*.28,.96,dz*.28,
        leaf.multiplyScalar(bent?light*.782:light),.25,.46);
      if(bent)s.tri(k+1,tip,k+2);else s.tri(root,tip,k);
    }
    if(petals&&r()<.33){
      const h=y+height*1.19,l=height*.277;
      const k=s.point(x+l*.51,y-.003,z,0,1,0,c.setHex(0x679237),.41,.04);
      s.point(x+l,h+.27*l,z,0,1,0,c,.25,.45);
      s.tri(root,k,k+1);
      const o=s.point(x+l,h+.27*l,z,0,1,0,c.setHex(0xffe294),.75,.75);
      const lobes=dist<144,n=lobes?12:6;
      for(let j=0;j<n;j++){
        const a=angle+TAU*j/n,u=Math.cos(a),v=-Math.sin(a);
        const cut=lobes&&j%2===1,d=cut?.47:1;
        const lift=cut?.17:r.range(.17,.62);
        s.point(x+l+u*l*d,h+l*lift,z+v*l*d,-u*.28,.96,-v*.28,c.setHex(petals),.75+.2*u*d,.75+.2*v*d);
        s.tri(o,o+1+j,o+1+(j+1)%n);
      }
    }
  };
  function drift(x,z,wet=false){
    if(town(x,z)<-.14||art.roadAt(x,z)||art.feature(x,z)||banks(x,z)<.024||H(x,z)>10)return;
    const flower=r()<(wet?.392:.164)?r.pick(bloom):null;
    const a=r()*TAU,dx=Math.cos(a),dz=Math.sin(a);
    const count=wet?10:7;
    for(let j=0;j<count;j++){
      const d=r.range(-.225,.225),e=r.range(-.064,.064);
      plant(x+d*dx-e*dz,z+d*dz+e*dx,wet,flower);
    }
  }
  // Short grass along the lanes. Taller clustered rushes and little
  // drifts of flowers mark the raised banks below the falls.
  for(let i=0;i<1550;i++)drift(r.range(-14,17),r.range(-14,14));
  for(let i=0;i<1240;i++){
    const z=r.range(-47,29),d=.068+r()**1.48*4.93;
    drift(spine(z)+(i%2?1:-1)*(channel(z)+d),z,d<.49);
  }
  for(let i=0;i<1120;i++)drift(r.range(-43,44),r.range(-53,35));
  // The mask reserves the shoulders for passing vehicles. Feather
  // their grassy edges without growing through asphalt or sidewalks.
  for(const path of roadCurves().slice(0,3)){
    for(let i=1;i<path.length;i++){
      const [a,b]=path[i-1],[u,v]=path[i],dx=u-a,dz=v-b;
      const length=Math.hypot(dx,dz);
      if(Math.min(a*a+b*b,u*u+v*v)>325)continue;
      for(let j=0;j<length*18;j++){
        const t=r(),offset=(.512+r()**1.8*1.39)*(j%2?1:-1)/length;
        const x=a+t*dx-offset*dz,z=b+t*dz+offset*dx;
        if(town(x,z)<.47&&Math.abs(Math.abs(z)-3.1)<.571)continue;
        const flower=r()<.28?r.pick(bloom):null;
        for(let k=0;k<5;k++)plant(x+r.range(-.106,.106),z+r.range(-.107,.107),false,flower);
      }
    }
  }
}
