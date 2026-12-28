// One birthday candle in both shots. Model in millimetres, expose a
// metre-scale root, with a zero at the bottom of the wax and Y up.
import * as T from 'three/webgpu';
import {attribute,mix as blend,normalViewGeometry,positionLocal,positionViewDirection,uniform,uv,vec3} from 'three/tsl';
import {fade,mix} from './scalar.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const tau=2*Math.PI;
const {sin,cos}=Math;

// Wrapped rings, with a single shared normal on the back seam.
function rings(parent,name,material,cols,rows){
  const g=new T.BufferGeometry(),indices=[];
  const count=cols*(rows+1);
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=j*cols+i,b=j*cols+(i+1)%cols;
    indices.push(a,b,a+cols,b,b+cols,a+cols);
  }
  g.setIndex(indices);
  const mesh=new T.Mesh(g,material);
  mesh.name=name;parent.add(mesh);
  return mesh;
}

// The coloured and ivory waxes are wound around one another. Lay the
// vertices on helices so the raised edges follow the pattern precisely.
function mould(parent,spare,heat,base){
  const tint=new T.Color(spare?0x009d9f:0xe32e46);
  const pale=new T.Color(spare?0x55dfd2:0xff7862);
  const cream=new T.Color(0xffeabc),gold=new T.Color(0xf8ad37);
  const wax=new T.MeshStandardNodeMaterial({roughness:.352});
  // Fold the hidden base into the cream during the reveal. This keeps
  // the spiral at its natural pitch while the candle rises through it.
  wax.positionNode=vec3(positionLocal.x,positionLocal.y.max(base),positionLocal.z);
  const hot=attribute('warmth','float').mul(heat);
  const surface=attribute('color','vec3'),normal=normalViewGeometry;
  // Soft reflections along the satin finish carry the form in both
  // the bright street and the much darker last shot.
  const edge=normal.dot(positionViewDirection).abs().saturate();
  const reflection=normal.dot(vec3(-.436,.069,.897)).saturate().pow(51);
  const bounce=normal.dot(vec3(.861,.121,.49)).saturate().pow(17);
  wax.colorNode=surface.mul(edge.pow(.64).mul(.414).add(.583));
  wax.emissiveNode=vec3(.53,.147,.024).mul(hot).add(surface.mul(.046))
    .add(vec3(.085,.071,.064).mul(reflection)).add(vec3(.041,.049,.069).mul(bounce));
  const profile=[[0,.01],[0,5.02],[.052,5.27],[.204,5.43],[.4,5.5]];
  for(let i=1;i<=104;i++)profile.push([mix(.4,67,i/104),5.5]);
  for(let i=1;i<=72;i++)profile.push([mix(67,83.9,i/72),5.5]);
  const rim=profile.length;
  profile.push([84.25,5.47],[84.58,5.35],[84.87,5.1],[85,4.78],[84.96,4.39],
    [84.78,4.11],[84.28,3.78],[83.98,3.6],[83.86,3.41],[83.8,3.1],[83.79,2],[83.8,.01]);
  const cols=84;
  const body=rings(parent,'Twisted wax',wax,cols,profile.length-1);
  const g=body.geometry,p=g.attributes.position;
  const colour=new T.BufferAttribute(new Float32Array(p.count*3),3);
  const warmth=new T.BufferAttribute(new Float32Array(p.count),1);
  const c=new T.Color(),wet=[];
  function run(a,h,angle,height,width){
    const t=(85-h)/height;
    const d=2*sin(.5*(a-angle-.045*sin(4*t)-.088*t));
    const w=width*(.5+.53*fade(.67,.02,t)+.47*fade(.64,.88,t));
    return fade(1.07,0,(d/w)**2+Math.max(0,(t-.854)/.17)**2);
  }
  function drip(a,h){
    return Math.max(run(a,h,.49,13.25,.318),run(a,h,-.967,6.8,.272),
      run(a,h,2.389,9.1,.285))*fade(83.91,82.18,h);
  }
  for(const [j,[h,r]] of profile.entries())for(let i=0;i<cols;i++){
    const n=j*cols+i,u=i/cols;
    const a=tau*(u+h/16.45+.13)+.055*sin(h*.33);
    const groove=fade(.518,.532,u)*fade(.843,.82,u);
    const band=fade(.539,.548,u)*fade(.795,.785,u);
    const trim=fade(.442,.455,u)*fade(.492,.481,u);
    const edge=j<rim?fade(.14,1,h)*fade(83.91,81.32,h):0;
    const liquid=h<70||j>=rim?0:drip(a,h);
    const ripple=.028*sin(3*a+.52*h)+.024*sin(5*a+.066*h)+.012*sin(7*a-.424*h);
    const ridge=.098*cos(tau*(u-.128))-.103*groove+.153*band+.029*trim;
    const radius=r+edge*(ripple+ridge*(1-liquid));
    if(liquid>0)wet.push({n,a,h,radius,liquid});
    const height=h+fade(80.77,85,h)*(.283*cos(3*a-.11)+.18*sin(a+.18)+.126*sin(5*a))*fade(3,4.6,r);
    p.setXYZ(n,radius*sin(a),height,radius*cos(a));
    const lip=fade(81,85,h)*fade(3,4.8,r);
    c.copy(tint).lerp(cream,band*edge).lerp(gold,trim*edge)
      .lerp(pale,.053+.452*lip+.145*liquid)
      .lerp(tint,.86*liquid)
      .multiplyScalar((1-.179*groove*(1-band)*edge)*(.843+.157*fade(0,14,h)));
    colour.setXYZ(n,c.r,c.g,c.b);
    warmth.setX(n,fade(70,85,h)**3*(1-.3*band));
  }
  g.setAttribute('warmth',warmth);g.setAttribute('color',colour);
  g.computeVertexNormals();
  // The little rivulets run across the helical mesh. Bend its normals
  // by the slope of the liquid to keep their reflections continuous.
  const norm=g.attributes.normal,dir=V();
  for(const {n,a,h,radius,liquid} of wet){
    const x=sin(a),z=cos(a),size=radius+.791*liquid;
    p.setXYZ(n,size*x,p.getY(n),size*z);
    const across=(drip(a+.021,h)-drip(a-.021,h))/(.042*size);
    const along=(drip(a,h+.077)-drip(a,h-.077))/.154;
    dir.fromBufferAttribute(norm,n);
    const depth=.791*(x*dir.x+z*dir.z);
    dir.set(dir.x-depth*z*across,dir.y-depth*along,dir.z+depth*x*across).normalize();
    norm.setXYZ(n,dir.x,dir.y,dir.z);
  }
  body.castShadow=body.receiveShadow=true;
  const puddle=new T.Mesh(new T.SphereGeometry(3.53,40,12),
    new T.MeshStandardMaterial({roughness:.147,color:pale}));
  puddle.name='Pool of melted wax';puddle.scale.y=.071;puddle.position.y=83.757;
  parent.add(puddle);
}

function wick(parent){
  const line=new T.CubicBezierCurve3(V(0,83.6,0),V(-.32,87.8,.01),V(-.37,89.72,.15),V(.765,90.37,.219));
  const g=new T.TubeGeometry(line,32,.507,18);
  const p=g.attributes.position,v=V(),c=[];
  for(let j=0;j<=32;j++){
    const center=line.getPointAt(j/32);
    for(let i=0;i<=18;i++){
      const k=j*19+i,t=j/32;
      const braid=sin(i*tau/6-j*.926+.181*sin(j*1.55));
      v.fromBufferAttribute(p,k).lerp(center,.067*braid-.063*fade(0,.67,t));
      p.setXYZ(k,v.x,v.y,v.z);
      const shade=.042+.246*fade(.64,.04,t)+.023*braid;
      c.push(shade,.378*shade,.193*shade);
    }
  }
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.956}));
  mesh.name='Charred cotton';parent.add(mesh);
  const fragment=new T.IcosahedronGeometry(.711,2),r=fragment.attributes.position;
  const colours=[];
  for(let i=0;i<r.count;i++){
    const x=r.getX(i),y=r.getY(i),z=r.getZ(i);
    const grain=sin(11*x+7*y+4*z)*cos(9*z-3*x);
    const bright=.6+.39*fade(-.47,.52,y+x*.31)+.212*grain;
    colours.push(bright,bright*bright,bright*bright*bright);
    r.setXYZ(i,x*(1+.12*grain),y*(1+.073*grain),z*(1+.164*grain));
  }
  fragment.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  const coal=new T.Mesh(fragment,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  coal.name='Ember';coal.position.copy(line.v3);coal.scale.set(1.11,.839,.834);
  parent.add(coal);return coal;
}

// A soft lens halo centred on the burning vapour. The same texture also
// supplies the tiny glow of the hot thread after the flame is gone.
function lights(parent,spare){
  const n=128,data=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const r=Math.hypot(i+.5-n*.5,j+.5-n*.5)*2/n;
    const a=(.28*Math.exp(-r*r*5)+.72*Math.exp(-5.22*r))*fade(1,.58,r);
    const k=4*(i+j*n);
    data[k]=255;data[k+1]=255;data[k+2]=255;data[k+3]=Math.round(255*a);
  }
  const map=new T.DataTexture(data,n,n);
  map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
  const gold=new T.Color(0xffae28),red=new T.Color(0xff5e15);
  const halo=new T.Sprite(new T.SpriteMaterial({map,transparent:true,
    depthWrite:false,toneMapped:false,fog:false}));
  halo.name='Candlelight';halo.renderOrder=3;parent.add(halo);
  halo.frustumCulled=false;
  const light=new T.PointLight(0xff993f,0,.06,0);
  light.name='Light from the wick';parent.add(light);
  const reach=spare?85:71;
  return {light,update(center,tip,fire,ember,units){
    light.position.copy(center);
    light.distance=.056*units;
    light.intensity=fire*(spare?2.75:2.08)+.143*ember;
    // As the light dies it concentrates on the still-glowing fibre.
    const burning=fade(.02,.548,fire);
    halo.position.lerpVectors(tip,center,burning);
    halo.material.color.lerpColors(red,gold,burning);
    halo.scale.setScalar(mix(13.41,reach*(.37+.63*fire),burning));
    halo.material.opacity=mix(ember*.72,Math.min(1,fire*(spare?.962:.827)),burning);
    halo.visible=halo.material.opacity>.001;
  }};
}

// The hot part of a candle flame surrounds a cooler blue cup. Vary
// opacity with the length through the luminous gas for any camera angle.
function fireMaterial(){
  const m=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,fog:false,toneMapped:false});
  const facing=normalViewGeometry.dot(positionViewDirection).abs().saturate();
  const y=attribute('axial','float');
  const body=facing.pow(3.63).mul(y.smoothstep(.143,.478)).mul(y.smoothstep(.523,.99).oneMinus());
  const base=blend(vec3(1.44,.096,.007),vec3(1.49,.65,.032),facing.smoothstep(.195,.934));
  const hot=blend(base,vec3(1.62,1.21,.705),body.smoothstep(.094,.965));
  const edge=y.add(facing.oneMinus().mul(.216)).smoothstep(.086,.322);
  const blue=blend(vec3(.079,.326,1),vec3(.344,.093,.041),y.smoothstep(.049,.231));
  m.colorNode=blend(blue,hot,edge);
  m.opacityNode=facing.smoothstep(.017,.589).mul(edge.mul(.825).add(.175))
    .mul(y.smoothstep(0,.088)).mul(y.smoothstep(.935,1).oneMinus());
  return m;
}

// A circular section swept along the moving hot gas. With the normals
// kept radial, looking down into a bent flame never reveals flat cards.
function plume(parent,name,material,cols,rows){
  const mesh=rings(parent,name,material,cols,rows);
  const g=mesh.geometry,p=g.attributes.position;
  const normal=new T.BufferAttribute(new Float32Array(p.count*3),3);
  const axis=new T.BufferAttribute(new Float32Array(p.count),1);
  g.setAttribute('normal',normal);g.setAttribute('axial',axis);
  p.setUsage(T.DynamicDrawUsage);normal.setUsage(T.DynamicDrawUsage);
  for(let i=0;i<p.count;i++)axis.setX(i,Math.floor(i/cols)/rows);
  mesh.frustumCulled=false;
  const points=Array.from({length:rows+1},()=>V());
  const along=V(),side=V(),up=V(),view=V(0,0,1);
  const radial=Array.from({length:cols},(_,i)=>[sin(i*tau/cols),cos(i*tau/cols)]);
  function draw(center,radius){
    mesh.visible=true;
    for(let j=0;j<=rows;j++)center(points[j],j/rows);
    for(let j=0;j<=rows;j++){
      along.subVectors(points[Math.min(rows,j+1)],points[Math.max(0,j-1)]).normalize();
      side.crossVectors(along,view).normalize();up.crossVectors(side,along);
      const c=points[j],r=radius(j/rows);
      for(let i=0;i<cols;i++){
        const [a,b]=radial[i],k=j*cols+i;
        const x=a*side.x+b*up.x,y=a*side.y+b*up.y,z=a*side.z+b*up.z;
        p.setXYZ(k,c.x+r*x,c.y+r*y,c.z+r*z);normal.setXYZ(k,x,y,z);
      }
    }
    p.needsUpdate=normal.needsUpdate=true;
  }
  return {mesh,draw};
}

// Two filaments of warm wax vapour. Each element leaves the hot wick
// at a different point in the gust. Overlapping soft volumes preserve
// the curl from either camera as it turns back through itself.
function smoke(parent){
  const samples=88,count=samples*2;
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry());
  const path=new T.InstancedBufferAttribute(new Float32Array(count*4),4);
  const tint=new T.InstancedBufferAttribute(new Float32Array(count*2),2);
  path.setUsage(T.DynamicDrawUsage);tint.setUsage(T.DynamicDrawUsage);
  g.setAttribute('puff',path);g.setAttribute('vapour',tint);g.instanceCount=count;
  const mat=new T.SpriteNodeMaterial({depthWrite:false,toneMapped:false,fog:false});
  const p=attribute('puff','vec4'),colour=attribute('vapour','vec2');
  const xy=uv().mul(2).sub(1),radial=xy.dot(xy).oneMinus().saturate();
  mat.positionNode=p.xyz;mat.scaleNode=p.w;
  mat.colorNode=blend(vec3(.901,.816,.712),vec3(.573,.663,.886),colour.y);
  mat.opacityNode=radial.pow(3.1).mul(colour.x);
  const curl=new T.Mesh(g,mat);
  curl.name='Curl of smoke';curl.renderOrder=6;curl.frustumCulled=false;
  parent.add(curl);
  const point=V(),previous=V();
  return age=>{
    const t=age-.168;
    curl.visible=t>0&&t<1.98;
    if(!curl.visible)return;
    const density=fade(0,.094,t)*fade(1.98,.819,t);
    const low=Math.max(0,t-1.014),span=Math.min(1.31,t)-low;
    for(let j=0;j<2;j++)for(let i=0;i<samples;i++){
      const s=low+span*i/(samples-1),birth=t-s;
      const gust=fade(.539,-.051,birth),push=25.06*gust*(1-Math.exp(-7.12*s));
      const theta=15.55*s-7.07*t+.71*sin(6.5*s-4.73*t);
      const eddy=fade(.009,.615,s);
      const peel=j*fade(.043,.377,s);
      const x=push+4.44*s+(2.9*s+3.44*eddy)*sin(theta)+peel*3.777*sin(theta+.83);
      const y=58.41*s+5.16*eddy*sin(theta+.916)+peel*2.95*cos(theta-.18);
      const z=6.01*s*cos(theta)+peel*4.51*sin(2.64+theta);
      point.set(.765+x,90.37+y,.219+z);
      const width=(3.59+9.33*s+9.25*s*s)*(j?.652:1);
      const weight=density*fade(0,.172,birth)*fade(1.014,.465,birth)*fade(1.31,.083,s)
        *(1-.46*fade(.073,.539,s));
      // Normalise by distance travelled so density is independent of
      // sampling rate, even when a wisp doubles back near the tip.
      const step=i?previous.distanceTo(point):0;
      const alpha=step/width*weight*(j?.716:1.525);
      const k=j*samples+i;
      path.setXYZW(k,point.x,point.y,point.z,width);
      tint.setXY(k,Math.min(.365,alpha),fade(.013,.505,s));
      previous.copy(point);
    }
    path.needsUpdate=tint.needsUpdate=true;
  };
}

export function birthdayCandle({spare=false}={}){
  const root=new T.Group(),model=new T.Group();
  root.name=spare?'The spare candle':'Birthday candle';
  root.add(model);model.scale.setScalar(.001);
  const heat=uniform(0),base=uniform(0);
  mould(model,spare,heat,base);
  const coal=wick(model),glow=lights(model,spare);
  const flame=plume(model,'Flame',fireMaterial(),32,38);
  flame.mesh.renderOrder=5;
  const wisp=smoke(model),center=V(),scale=V();
  // All ages are seconds. Evaluate directly so an intro replay, a skip
  // or a captured frame sees precisely the same wick, flame and smoke.
  function update(time=0,blowAge=-1,igniteAge=1,buried=0){
    base.value=1000*buried;
    const t=time+(spare?.763:0);
    const rise=fade(.002,.223,igniteAge),wind=fade(.003,.19,blowAge);
    const lit=rise*fade(.222,.127,blowAge);
    const flicker=1+.047*sin(11.7*t)+.029*sin(16.98*t-1.8)+.021*cos(28.47*t);
    const power=lit*(.63+.37*flicker)*(1-.34*wind);
    const ember=fade(-.047,.017,igniteAge)*fade(1.24,.24,blowAge)*(.565+.405*wind);
    heat.value=power;
    coal.material.color.setRGB(.027+1.391*ember,.011+.294*ember*ember,.007+.027*ember);
    const length=27.89*flicker*(.007+.993*lit);
    function line(v,u){
      const bend=1.325*wind*(.83+.17*u);
      const sway=u*u*(2.34*sin(6.67*t-3.68*u)+1.01*sin(11.21*t+.513)-.61*cos(18*t-u));
      // Keep the hot cup wrapped around the wick as the gust pushes
      // its tip sideways. The base rises clear of the pool beneath it.
      const lean=length*u;
      return v.set(.765-.45*lit+sin(bend)*(lean-.91*lit)+sway*lit,90.37+cos(bend)*(lean-3.51*lit),
        .154+lit*u*u*(1.1*sin(8.81*t-u)-.52*cos(19.67*t)));
    }
    line(center,.387);
    if(lit>.001){
      flame.draw(line,u=>6.107*(1-u)**1.27*(1-Math.exp(-10*u))**.611*
        (1.287+.177*sin(6*u-.264)-.248*wind)*(.94+.06*cos(t*11.072-u*4))*(.002+.998*lit));
    }else flame.mesh.visible=false;
    glow.update(center,coal.position,power,ember,root.getWorldScale(scale).length()/Math.sqrt(3));
    wisp(blowAge);
  }
  function dispose(){
    root.removeFromParent();
    const maps=new Set();
    root.traverse(o=>{
      if(o.geometry&&!o.isSprite)o.geometry.dispose();
      if(o.material?.map)maps.add(o.material.map);
      o.material?.dispose();
    });
    for(const map of maps)map.dispose();
    glow.light.dispose();
  }
  update();
  return {root,light:glow.light,update,dispose};
}
