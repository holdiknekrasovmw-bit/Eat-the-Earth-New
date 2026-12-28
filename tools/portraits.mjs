// Bake small transparent menu images from the actual indexed meshes.
// A deterministic software pass lets a plain Node install regenerate
// all of them. The lighting here is a studio with two broad softboxes,
// a warm strip from the table, and a dark flag beside the top light.
import {Matrix3, Matrix4, Vector3, Euler, Box3} from 'three/webgpu';
import {utensil} from '../src/flatware.js';
import {tools} from '../src/cutlery.js';
import {writeFileSync} from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';

const {min,max,sqrt,sin,cos,abs,ceil,floor,exp,pow}=Math;
const clamp=x=>max(0,min(1,x));
const m=(a,b,x)=>a+(b-a)*x;
const fade=(a,b,x)=>{const f=clamp((x-a)/(b-a));return f*f*(3-2*f)};
const rect=(x,a,b,w)=>fade(a-w,a+w,x)*fade(b+w,b-w,x);
function png(w,h,src){
  const uint=v=>Buffer.of(v>>>24,v>>>16,v>>>8,v);
  const part=(type,pixels)=>{
    const data=Buffer.concat([Buffer.from(type),pixels]);
    return Buffer.concat([uint(pixels.length),data,uint(crc32(data))]);
  };
  const stride=w*4;
  const out=Buffer.alloc((1+stride)*h);
  for(let y=0;y<h;y++)out.set(src.subarray(y*stride,y*stride+stride),y*(stride+1)+1);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    part('IHDR',Buffer.concat([uint(w),uint(h),Buffer.of(8,6,0,0,0)])),
    part('IDAT',deflateSync(out,{level:9})),part('IEND',Buffer.alloc(0))]);
}
const model=utensil();
function draw(item,n,full=false){
  model.fit(item);
  model.animate(.34,0);model.updateMatrixWorld(true);
  const ss=4,N=n*ss;
  const depth=new Float32Array(N*N).fill(-Infinity);
  const normals=new Float32Array(N*N*3);
  const mask=new Uint8Array(N*N);
  const px=new Uint8ClampedArray(n*n*4);
  const size=new Matrix4().makeScale(.394,.57,.443);
  const frame=new Matrix4().makeRotationFromEuler(new Euler(.22,item.id==='pizza'?.99:-.181,full?0:-.764,'ZXY'));
  const view=frame.multiply(size);
  const box=new Box3();
  // Use the exact casting, including the rolled collars and two jaws.
  const pieces=[];
  for(const [j,mesh] of model.children.entries()){
    if(!mesh.visible)continue;
    const g=mesh.geometry,mat=view.clone().multiply(mesh.matrix);
    const v=g.attributes.position.clone().applyMatrix4(mat),c=g.attributes.color;
    const norm=g.attributes.normal.clone().applyNormalMatrix(new Matrix3().getNormalMatrix(mat));
    box.union(new Box3().setFromBufferAttribute(v));
    pieces.push({id:j>3?0:j,v,c,norm,index:g.index.array});
  }
  const span=box.getSize(new Vector3()),mid=box.getCenter(new Vector3());
  const zoom=(full?.942*N/369:.914*N/max(span.x,span.y));
  for(const {id,v,c,norm,index} of pieces){
    const p=v.array,normal=norm.array;
    for(let i=0;i<p.length;i+=3){
      p[i]=(p[i]-mid.x)*zoom+.5*N;
      p[i+1]=full?.965*N-(p[i+1]-box.min.y)*zoom:(mid.y-p[i+1])*zoom+.5*N;
    }
    for(let j=0;j<index.length;j+=3){
      const a=3*index[j],b=3*index[j+1],k=3*index[j+2];
      const x0=p[a],y0=p[a+1],x1=p[b],y1=p[b+1],x2=p[k],y2=p[k+1];
      const m1=x1-x0,l1=y1-y0,m2=x2-x0,l2=y2-y0,det=m1*l2-m2*l1;
      if(det>=-1e-6)continue;
      const xmin=max(0,floor(min(x0,x1,x2))),xmax=min(N-1,ceil(max(x0,x1,x2)));
      const ymin=max(0,floor(min(y0,y1,y2))),ymax=min(N-1,ceil(max(y0,y1,y2)));
      for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
        const u=x+.5-x0,q=y+.5-y0;
        const B=(u*l2-q*m2)/det,C=(m1*q-l1*u)/det,A=1-B-C;
        if(A<-.000001||B<-.000001||C<-.000001)continue;
        const i=y*N+x,z=p[a+2]*A+p[b+2]*B+p[k+2]*C;
        if(z<depth[i])continue;
        depth[i]=z;
        // The final fork carries a teal enamel globe in a gold bezel.
        mask[i]=item.id==='golden'&&id===0&&c&&
          c.array[a]*A+c.array[b]*B+c.array[k]*C<.10?2:id+1;
        const j3=i*3;
        for(let f=0;f<3;f++)normals[j3+f]=normal[a+f]*A+normal[b+f]*B+normal[k+f]*C;
      }
    }
  }
  const scale=full?0:-.764,cs=cos(scale),sn=sin(scale);
  const studio=(x,y,z,u,v,id)=>{
    const d=1/sqrt(x*x+y*y+z*z||1);
    const tx=(cs*x+sn*y)*d,ty=(cs*y-sn*x)*d,tz=abs(z*d);
    const rx=2*tx*tz,ry=2*ty*tz,rz=2*tz*tz-1;
    const angle=rx+.293*ry+.59*(u-.5)-.14*(v-.5);
    const top=rect(angle,-.827,-.36,.074)*fade(-.77,-.29,rz);
    const flag=rect(angle,-.336,-.142,.06);
    const right=rect(angle,.466,.67,.073);
    const card=rect(ry+.301*rx-.63*(v-.5),.513,1.3,.105);
    const back=rect(ry-.168*rx,-.958,-.727,.071);
    let light=.485+.147*rz+.136*ty+.123*rx;
    light=m(light,.98,top);
    light=m(light,.205,.947*flag);
    light=m(light,.94,right);
    light=m(light,.899,card);
    light=m(light,.238,back);
    light+=.202*fade(.25,.014,abs(.92+ry))+.138*fade(.11,0,abs(angle+.354));
    light+=.199*fade(.09,0,abs(angle-.451));
    const edge=fade(.41,.02,tz);
    light*=1-.544*edge;
    if(id===1||id===3){
      const warm=clamp(.27-.68*ry+.19*rx);
      const t=id===3||item.id==='golden';
      return [(t?1.22:.925+.099*warm)*light,(t?.946:.996+.018*warm)*light,(t?.52:1.086-.14*warm)*light];
    }
    const key=clamp(-.4*tx+.685*ty+.563*tz);
    const a=.369+.694*key;
    const stripe=rect(angle,-.869,-.749,.078)+.47*rect(angle,.349,.482,.071);
    const gloss=stripe*fade(-.5,.1,rz)*.45+.115*card;
    return [.028*a+gloss,.41*a+gloss,.456*a+gloss*1.045];
  };
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let r=0,g=0,b=0,coverage=0;
    for(let i=0;i<ss;i++)for(let j=0;j<ss;j++){
      const k=(ss*y+i)*N+ss*x+j,id=mask[k];if(!id)continue;
      const q=k*3;
      const c=studio(normals[q],normals[q+1],normals[q+2],x/n,y/n,id);
      // Contact and silhouette darkening keep the narrow tines readable
      // at the small sizes used by the in-game selector.
      let lit=1;
      const delta=max(1,floor(.002*N));
      for(const off of [-delta,delta,delta*N,-delta*N]){
        if(!mask[k+off])lit-=.117;
        else if(depth[k+off]-depth[k]>2.35)lit-=.085;
      }
      r+=c[0]*lit;g+=c[1]*lit;b+=c[2]*lit;coverage++;
    }
    if(!coverage)continue;
    const i=4*(y*n+x);
    px[i]=r/coverage*255;px[i+1]=g/coverage*255;px[i+2]=b/coverage*255;px[i+3]=coverage*255/(ss*ss);
  }
  return png(n,n,px);
}
const catalog=process.argv.includes('--catalog');
const out=tools.map(item=>'data:image/png;base64,'+draw(item,catalog?688:608,catalog).toString('base64'));
const js='// Generated by tools/portraits.mjs from the in-game models.\nexport const portraits=[\n'+
  out.map(v=>'  '+JSON.stringify(v)).join(',\n')+'\n];\n';
writeFileSync(new URL(catalog?'../catalog.mjs':'../src/portraits.js',import.meta.url),js);
console.log(out.length,'portraits',js.length,'bytes');
