import {rng,TAU} from './lib.js';

const cream=0xfff5dc,ivory=0xfffefa,steel=0x8c9ca9,navy=0x183451;
const cedar=0x956041,rope=0xe2b571,rust=0xd93b24;

// The board seams are grooves in one continuous solid. The fork never
// hits a second, hidden skin between the planks and their timber base.
function deck(kit,p,paint,detail){
  const {surface}=kit;
  let last,count;
  function end(k,n,back){
    for(let i=0;i<n-1;i++){
      const a=k+i,b=k+2*n-i-1;
      if(back)surface.quad(a,b,b-1,a+1);else surface.quad(a,a+1,b-1,b);
    }
  }
  function section(x,top,paint,shadow){
    const rows=[
      [.008,.18,0x553629],[.212,.186,0x815037],[.229,.19,0x4f3127],
      [.244,.19,0x5e3823],[top-.004,.201,paint],[top,.197,paint]
    ];
    const n=rows.length,k=surface.pos.length/3;
    for(const s of [-1,1])for(let i=0;i<n;i++){
      const [y,z,color]=rows[s<0?i:n-i-1];
      p.vertex(x,y,s*z,color,y>.245?shadow:1);
    }
    if(last===undefined)end(k,n,true);else p.join(last,2*n,false);
    last=k;count=n;
  }
  for(let i=0;i<27;i++){
    const x=-.228+i*.093,c=paint[i];
    if(!i)section(x-.0465,.253,0x754d31,.6);
    section(x-.042,.2775,c,.9);
    section(x+.042,.2775,c,1.08);
    section(x+.0465,.253,0x754d31,.6);
  }
  end(last,count,false);
  // Join reads the next consecutive ring, so keep all hardware after it.
  for(let i=0;i<27;i++){
    const x=-.228+i*.093;
    for(const s of [-1,1]){
      p.lathe(x,.125*s,[[.276,.006,.5],[.279,.005]],steel,6);
      const u=x+detail.range(.011,.032)*s,v=detail.range(-.16,.025);
      p.beam([u,.2776,v],[u+.002,.2776,v+detail.range(.06,.16)],.002,.0014,0xb48455);
    }
  }
}

// The lid, rolled lip, seal and red shell share their boundary rings.
// Capping the lid separately would leave a false bottom under a scoop.
function iceChest(p){
  const box=p.child(.356,-.069);
  const done=box.structure('Ice chest','berry',.09,.43,true);
  const bands=[
    [.2775,.071,.055,0x812d26],[.284,.078,.062,0xab3928],
    [.297,.078,.062,rust],[.302,.074,.058,0xbd311f],
    [.383,.08,.064,0xf14b31],[.388,.082,.066,rust],
    [.399,.082,.066,0xf65b37],[.402,.079,.063,0x642f2c],
    [.406,.079,.063,navy],[.407,.086,.071,0xd9c9aa],
    [.422,.086,.071,cream],[.428,.079,.064,ivory],
    [.429,.072,.057,cream],[.426,.067,.052,0xf4e8cf]
  ];
  let last;
  for(const [y,w,d,c] of bands){
    const r=.009;
    const k=box.vertex(-w,y,-d+r,c);
    for(const [x,z] of [[-w,d-r],[-w+r,d],[w-r,d],[w,d-r],[w,-d+r],[w-r,-d],[-w+r,-d]])box.vertex(x,y,z,c);
    if(last===undefined)box.cap(k,8);else box.join(last,8,y===.426);
    last=k;
  }
  for(const s of [-1,1]){
    // Folded side handles, catches and lid hinges.
    for(const f of [-1,1]){
      box.box(.081*s,.38,.028*f,.011,.021,.011,cream);
      box.beam([.084*s,.38,.028*f],[.093*s,.354,.028*f],.006,.007,steel);
    }
    box.box(.093*s,.354,0,.009,.01,.063,navy);
    box.box(.048*s,.4,.068,.018,.031,.01,steel);
    box.box(.048*s,.393,.074,.012,.009,.004,navy);
    box.box(.048*s,.404,-.068,.024,.018,.009,steel);
  }
  // A stamped fish on the lid and a white enamel maker's plate.
  box.box(0,.35,.062,.066,.026,.006,cream);
  box.box(0,.35,.066,.046,.008,.003,0x227d9f);
  box.lathe(.006,0,[[.425,.032],[.4269,.029]],0x238a9c,12,0,.48);
  box.beam([-.019,.4264,0],[-.042,.4264,.013],.009,.0018,0x19768b);
  box.beam([-.019,.4264,0],[-.042,.4264,-.013],.009,.0018,0x19768b);
  box.lathe(.023,0,[[.426,.004],[.4276,.003]],ivory,7);
  done();
}

function mooring(p,x,z){
  // Dark tide line, two turns of coir, and a painted metal cap.
  const rings=[
    [-.127,.052,0x392e32],[.072,.052,0x5f3a2a],[.078,.052,cedar],
    [.321,.05,0xa56c43],[.325,.055,0xa67547],[.331,.056,rope],
    [.336,.052,0xb68046],[.341,.056,rope],[.347,.055,0xd8a55d],
    [.351,.05,cedar],[.379,.049,0x835436],[.381,.055,navy],
    [.389,.055,steel],[.391,.055,cream],[.41,.054,ivory],[.416,.047,cream]
  ];
  let last;
  const n=12;
  for(const [y,r,c] of rings){
    let k;
    for(let j=0;j<n;j++){
      const a=TAU*j/n;
      const id=p.vertex(x+r*Math.cos(a),y,z-r*Math.sin(a),c,j%3===1?.88:1);
      if(!j)k=id;
    }
    if(last===undefined)p.cap(k,n);else p.join(last,n,y===.416);
    last=k;
  }
  p.lathe(x,z,[[.415,.013],[.42,.01]],steel,6);
}

function lifeRing(kit,p){
  const {surface}=kit,n=24,m=8,k=surface.pos.length/3;
  for(let i=0;i<n;i++){
    const a=TAU*i/n,c=i%6<2?cream:0xfe5d27;
    for(let j=0;j<m;j++){
      const b=TAU*j/m,r=.071+.023*Math.cos(b);
      p.vertex(.968+r*Math.cos(a),.235+r*Math.sin(a),-.217+.023*Math.sin(b),c);
    }
  }
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const a=k+i*m,b=k+(i+1)%n*m,t=(j+1)%m;
    surface.quad(a+j,b+j,b+t,a+t);
  }
  p.box(.968,.272,-.203,.026,.074,.019,navy);
}

export function jetty(kit,paint){
  const p=kit.place(2.23,41.68,.067,1,0);
  // Keep the spaces above the deck open between individual supports.
  const deckReady=p.child(.93,0).structure('Pier deck','caramel',.2,.278,true);
  deck(kit,p,paint,rng(39186));
  deckReady();
  for(let j=0;j<6;j++)for(const s of [-1,1]){
    const x=2.176-j*.482,z=.19*s;
    const done=p.child(x,z).structure('Mooring','caramel',.056,.42,true);
    mooring(p,x,z);done();
  }
  iceChest(p);
  lifeRing(kit,p);
  // Rod in a brass holder with a spool, cork grip and a line to the float.
  const rod=p.child(1.089,-.149,-1.145);
  rod.lathe(0,0,[[.277,.029],[.284,.027],[.287,.016],[.349,.013]],0xb77a39,9);
  rod.beam([-.061,.299,0],[.041,.365,0],.014,.015,rope);
  rod.beam([.037,.363,0],[.246,.49,0],.008,.009,navy);
  rod.beam([.243,.489,0],[.489,.564,0],.005,.006,0x185572);
  rod.beam([.487,.563,0],[.667,.546,0],.004,.004,rust);
  rod.lathe(.062,.009,[[.336,.021],[.342,.023],[.359,.017],[.366,.02],[.37,.019]],steel,10);
  rod.beam([.667,.546,0],[.671,.069,0],.0015,.0015,0xf6e9b5);
  rod.lathe(.671,0,[[.033,.007],[.057,.021],[.068,.021],[.088,.007]],rust,9);
  rod.lathe(.671,0,[[.063,.022],[.073,.02]],cream,9);
}
