import * as T from 'three/webgpu';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {flavors,keys,pastry} from '../src/recipes.js';
import {rng} from '../src/scalar.js';
import {layers} from '../src/portions.js';

// These small sugar decorations appear only on the book's plated samples.
// All dimensions below are millimetres from the top of the buttercream.
function decorate(group,key,seed){
  const root=new T.Group();
  root.position.y=.0535;root.scale.setScalar(.001);group.add(root);
  const paints=new Map();
  function add(shape,color,x,y,z,parent=root){
    if(!paints.has(color))paints.set(color,new T.MeshStandardMaterial({color,roughness:.59}));
    const part=new T.Mesh(shape,paints.get(color));part.position.set(x,y,z);parent.add(part);return part;
  }
  const disc=(r,h)=>new T.CylinderGeometry(r,r,h,40);
  const drop=(color,x,y,z,w,h,d,parent)=>{
    const p=add(new T.SphereGeometry(1,24,14),color,x,y,z,parent);
    p.scale.set(w,h,d);return p;
  };
  function scatter(colors,n=30,k=1){
    for(let i=0;i<n;i++){
      const size=seed.range(1.4,3.2)*k;
      const p=add(new T.IcosahedronGeometry(size,0),colors[i%colors.length],seed.range(-50,50),.4,seed.range(-38,38));
      p.rotation.set(seed()*.4,seed()*Math.PI,seed()*.27);p.scale.set(1.48,.74,1);
    }
  }
  function rosette(x,z,color,r=13){
    const g=new T.SphereGeometry(1,72,22),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const t=(p.getY(i)+1)/2,angle=Math.atan2(p.getZ(i),p.getX(i));
      const w=r*(1.41-t)*(1+.129*Math.sin(8*angle+t*9));
      p.setXYZ(i,p.getX(i)*w+t**5*r*.26,(t-.21)*r*1.65,p.getZ(i)*w);
    }
    g.computeVertexNormals();add(g,color,x,0,z);
  }
  if(key==='cookies'){
    scatter(['#261516','#50332b','#71483a'],45);
    for(const x of [-16,18]){
      const disk=new T.Group();root.add(disk);
      disk.position.set(x,7,x<0?-5:5);disk.rotation.set(1.29,x/40,-.23);
      add(disc(14,4),0xfff5df,0,0,0,disk);
      for(const y of [-4,4])add(disc(16,4.5),0x321f21,0,y,0,disk);
      add(disc(13,1),0x4c3028,0,6.2,0,disk);
      add(disc(11,1),0x251419,0,6.8,0,disk);
      for(let i=0;i<6;i++)add(disc(2.2,.8),0x583626,7*Math.sin(i*1.047),7.6,7*Math.cos(i*1.047),disk);
    }
  }else if(key==='pistachio'){
    scatter([0x697c21,0x9ec347,0xbbd754],52);
    for(const [x,z] of [[-13,3],[13,-6]]){
      for(let i=0;i<13;i++){
        const a=i*2.4,r=Math.sqrt(i)*3.2;
        const petal=drop(i<5?0xc93451:0xfd7888,x+r*Math.cos(a),8-i*.24,z+r*Math.sin(a),3,8,7);
        petal.rotation.order='YXZ';petal.rotation.y=-a;petal.rotation.z=-.15-i*.053;
      }
      drop(0x698729,x+12,3,z+8,13,3,5).rotation.y=-.49;
    }
  }else if(key==='carrot'){
    scatter([0xc18847,0x895432,0xa55d2d],28,1.27);
    for(const x of [-15,15]){
      const carrot=new T.Group();root.add(carrot);
      carrot.rotation.y=-.37;carrot.position.set(x,4,4);
      const body=add(new T.CylinderGeometry(1,8,35,28),0xff7412,0,0,0,carrot);
      body.rotation.x=1.72;
      for(const k of [-1,0,1])drop(0x62821d,k*5,6,-23,3,3,10,carrot).rotation.y=-k*.55;
    }
  }else if(key==='coconut'){
    scatter([0xfff9e5,0xfffdf1,0xf3d5a9],96);
    rosette(-16,3,0xfffdef);rosette(14,-3,0xfffdef);
    for(let i=0;i<6;i++)add(new RoundedBoxGeometry(8,8,8,2,1),0xffc837,seed.range(-22,22),4,seed.range(9,22)).rotation.y=i;
  }else if(key==='tiramisu'){
    add(new RoundedBoxGeometry(111,4.2,85,3,2),0x80411e,0,1,0);
    scatter([0x834622,0x90542b,0x80401e],160,1.4);
    for(const [x,z,a] of [[-18,8,.35],[0,-12,2.7],[18,8,-.48]]){
      const bean=drop(0x341817,x,6,z,8,5,12);bean.rotation.y=a;
      drop(0x995434,0,.97,0,.12,.066,.8,bean);
    }
  }else if(key==='lime'){
    scatter([0x73ac20,0x99d24a,0xe1ad36],35);
    rosette(-18,3,0xfffae0);rosette(17,-7,0xfffae0);
    const lime=new T.Group();root.add(lime);lime.position.set(3,6,10);lime.rotation.set(1.28,.23,-.06);
    add(disc(20,5),0x4a9318,0,0,0,lime);
    add(disc(18,1),0xffffbc,0,2.8,0,lime);
    for(let i=0;i<9;i++)add(new T.CylinderGeometry(15.5,15.5,1,12,1,false,i*Math.PI*2/9,.621),0xb6db34,0,3.43,0,lime);
  }else if(key==='ube'){
    scatter([0x592680,0xb580de,0xfff7e4],50);
    for(const [x,z] of [[-24,7],[1,-11],[24,8]])rosette(x,z,0x914fc1,15);
  }else if(key==='neapolitan'){
    for(const [x,color] of [[-34,0xfc8592],[0,0xfff0d4],[34,0x542519]]){
      add(new RoundedBoxGeometry(37,9,85,5,4.2),color,x,0,0);
      rosette(x,0,color,14);
    }
  }
}

async function samples(){
  const renderer=new T.WebGPURenderer({alpha:true,antialias:true});
  await renderer.init();renderer.setClearColor(0,0);
  const edge=288;
  renderer.setSize(edge,edge);
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-.088,.088,.088,-.088,.01,3);
  cam.position.set(.36,.33,.72);cam.lookAt(0,.002,0);
  const sun=new T.DirectionalLight(0xffefd7,2.4);sun.position.set(-2,4,3);
  const rim=new T.DirectionalLight(0xffe6cc,2.1);rim.position.set(1,1.2,-3);
  scene.add(new T.HemisphereLight(0xfffffc,0xe0edff,1.34),sun,rim);
  const out={};
  for(const [i,key] of keys.entries()){
    const [,base,cream,fruit,kind]=flavors[key],roll=kind==='swirl';
    const seed=rng(i*941+1143);
    const group=new T.Group();
    const add=(g,m,x=0,y=0,z=0)=>{
      const o=new T.Mesh(g,m);o.position.set(x,y,z);group.add(o);return o;
    };
    // The cross section is cut from the same volume used for a forkful.
    const cake=roll?new T.CylinderGeometry(.056,.056,.085,96,1).rotateX(Math.PI/2):
      new RoundedBoxGeometry(.111,.092,.085,7,.0035);
    const p=cake.attributes.position,uv=cake.attributes.uv;
    const col=new Float32Array(p.count*3).fill(1);
    for(let j=0;j<p.count;j++){
      const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
      if(roll)uv.setXY(j,x*52,y*52);else uv.setXY(j,31,-.06);
      const d=.00072*Math.sin(x*373+z*199)*Math.cos(y*457-z*156);
      p.setXYZ(j,x+d,y-d*1.7,z+d*.82);
    }
    cake.setAttribute('color',new T.BufferAttribute(col,3));
    add(cake,pastry(key));
    const icing=new T.MeshStandardMaterial({color:cream,roughness:.69});
    if(!roll){
      const top=new RoundedBoxGeometry(.1115,.011,.0855,5,.004);
      const t=top.attributes.position;
      for(let j=0;j<t.count;j++){
        const x=t.getX(j),z=t.getZ(j);
        t.setY(j,t.getY(j)+.0013*Math.sin(180*x)*Math.cos(z*245)+.0007*Math.sin(x*311+z*467));
      }
      top.computeVertexNormals();add(top,icing,0,.048);
      if(layers[key])decorate(group,key,seed);
      else{
        const colors=kind==='sprinkles'?['#da5545','#ebbc41','#5aafb2','#fa6594']:[fruit,base];
        const chips=colors.map(c=>new T.MeshStandardMaterial({color:c,roughness:.63}));
        const tiny=kind==='sprinkles',count=tiny?94:24;
        for(let j=0;j<count;j++){
          const size=(.6+seed()*.8)*(tiny?.0013:.0028);
          const crumb=add(new T.IcosahedronGeometry(size,0),chips[j%chips.length],seed.range(-.05,.05),.054,seed.range(-.039,.039));
          crumb.scale.set(tiny?2.7:1.4,seed.range(.56,1),1);
          crumb.rotation.set(.25,seed()*Math.PI,.15);
        }
        if(['blue','berry','ruby'].includes(kind)){
          const fruitMat=new T.MeshStandardMaterial({color:kind==='blue'?'#433b77':fruit,roughness:.35});
          for(let j=0;j<4;j++){
            const b=add(new T.SphereGeometry(.0085,24,12),fruitMat,seed.range(-.024,.024),.058,seed.range(-.023,.018));
            b.scale.y=seed.range(.74,1.1);
          }
        }
      }
    }else{group.rotation.y=.28}
    scene.add(group);renderer.render(scene,cam);
    await renderer.backend.device?.queue?.onSubmittedWorkDone();
    out[key]=renderer.domElement.toDataURL('image/webp',.965);
    scene.remove(group);
  }
  renderer.dispose();return out;
}
window.samples=samples();
