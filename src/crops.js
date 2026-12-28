// Deliberately leave gaps along the field edges for the lane, footpaths and
// turning equipment. Every row follows the actual cuttable terrain.
import {scenery} from './scenery.js';
import {reserved,nearBuilding} from './homesteads.js';
import {orchard} from './orchard.js';
import {plantSeed} from './wildflowers.js';
import {banks,town} from './watershed.js';
import {TAU,tint} from './lib.js';
const {PI,sin,cos}=Math;
export function cropland(scene,land,art){
  const kit=scenery(land,21786),{rand:r,place,surface}=kit;
  const paint=orchard(surface,art.compact);
  const trees=[];
  const seen=new Set();
  const clear=(x,z)=>!reserved(x,z,.022)&&!art.roadAt(x,z)&&banks(x,z)>1.067&&town(x,z)>.173;
  for(const [id,p] of art.farms.entries()){
    const {x,z,w,d,a,type}=p;
    const frame=place(x,z,a);
    const across=type%2===0;
    const rows=across?frame.child(0,0,PI*.5):frame;
    const width=across?d:w,depth=across?w:d;
    const usable=(u,v)=>clear(...rows.point(u,v));
    const orchard=type===4;
    const blossoms=orchard&&(id%4===2&&z>0||x<-1&&z>-12&&z<-8&&x>-9);
    const ripe=type===1;
    const blue=type===3&&x<0&&z<2;
    const step=orchard?.64:ripe?.283:type===3?.26:.276;
    const count=Math.floor((width-.1)/step);
    const margin=(width-step*(count-1))*.5;
    const crop=blue?0x9862cb:ripe?0xe6a735:type===3?0xf9b427:type===2?0x76a933:0x82b33a;
    // Neighboring plots can meet at an angle. Keep the new vines well
    // inside their own lot, clear of orchard fences and nearby drives.
    const neighbors=type===5?art.farms.filter(q=>q!==p&&
      Math.hypot(x-q.x,z-q.z)<.5*(Math.hypot(w,d)+Math.hypot(q.w,q.d))+.4):[];
    function room(u,v){
      const [a,b]=rows.point(u,v);
      if(!clear(a,b)||nearBuilding(a,b,.317))return false;
      return !neighbors.some(q=>{
        const dx=a-q.x,dz=b-q.z,c=cos(q.a),s=sin(q.a);
        return Math.abs(dx*c+dz*s)<q.w*.5+.22&&Math.abs(dz*c-dx*s)<q.d*.5+.22;
      });
    }
    for(let i=0;i<count;i++){
      const u=margin-width*.5+i*step;
      if(orchard){
        const pallet=blossoms?[0xffe6d5,0xffcec7,0xffbfc5,0xffeadf]:
          id%3===1?[0x478239,0x5a8d2b,0x8db636]:[0x6c9221,0x478639,0x67aa2a,0x89b835];
        for(let v=.326-depth*.5;v<depth*.5-.182;v+=.553){
          if(!usable(u,v)||r()<.051)continue;
          const [a,b]=rows.point(u,v),k=Math.floor(2*a)*4096+Math.floor(2*b);
          if(seen.has(k))continue;
          seen.add(k);
          const y=rows.base(u,v),R=r.range(.163,.241),h=r.range(.193,.294);
          const lift=h+.036,an=r()*TAU;
          const near=a*a+b*b<337;
          const start=surface.idx.length;
          rows.lathe(u,v,near?[[y-.127,.047,.57],[y+.007,.038,.79],[y+.044,.027],
            [y+h*.65,.022],[y+lift,.012]]:[[y-.127,.038,.57],[y+.072,.027],[y+lift,.017]],
            0x714833,near?8:6,an);
          // The lower leaves show through three overlapping crowns. Break
          // up the straight lines of the orchard with asymmetric offshoots.
          const hero=blossoms||Math.abs(a)<8&&Math.abs(b)<17;
          paint.leaves(rows,u,y+lift-.027,v,R*.87,R*.612,R*.83,blossoms?0x547d2a:0x507b21,5,plantSeed(r,5));
          paint.leaves(rows,u,y+lift+.064,v,R*.884,R*.899,R*.832,r.pick(pallet),6,plantSeed(r,6),blossoms);
          const sides=hero?4:2;
          for(let q=0;q<sides;q++){
            const angle=an+q*TAU/sides+.237*sin(an*4+q*7.61);
            const reach=near?.756+.076*cos(q*5+an*3):.668;
            const x=u+R*cos(angle)*reach,z=v+R*sin(angle)*reach;
            const mid=y+lift+r.range(-.027,.104),rad=R*r.range(.53,.741);
            if(near){
              const t=.31+q*.08,lean=.134*sin(q+an);
              const elbow=[u+(x-u)*.524+R*lean*sin(angle),y+h*t+(mid-y-h*t)*.377,
                v+(z-v)*.524-R*lean*cos(angle)];
              rows.beam([u,y+h*t,v],elbow,.029,.028,0x765132);
              rows.beam(elbow,[x,mid,z],.018,.017,0x805235);
            }else if(q<2)rows.beam([u,y+h*.31,v],[x,mid,z],.028,.028,0x765132);
            const bud=blossoms&&r()<.23?0xffe6ca:r.pick(pallet);
            const spokes=hero?5:4;
            paint.leaves(rows,x,mid,z,rad,rad*.956,rad,bud,spokes,plantSeed(r,spokes),blossoms);
            if(blossoms){
              const pink=r.pick([0xf79982,0xffd0c0,0xffefda,0xff8974]);
              paint.bloom(rows,x+cos(angle)*rad*.641,mid+rad*.469,z+sin(angle)*rad*.641,
                pink,plantSeed(r,4),true,false,-angle);
            }else if(r()<.54){
              paint.fruit(rows,x+cos(angle)*rad*.739,mid,z+sin(angle)*rad*.739,
                r()<.71?0xf44818:0xffb128,plantSeed(r,4),PI-angle);
            }
          }
          trees.push(start,surface.idx.length,a,land.altitude(a,b),b,lift,0,0,.032);
        }
      }else if(ripe||type===2&&id%2===0){
        if(i%3)continue;
        for(let j=0;j<2;j++){
          const v=r.range(-.42,.42)*depth;
          if(!usable(u,v)||r()<.42)continue;
          const size=r.range(.144,.216);
          const hay=r.pick([0xe6a442,0xe2ad52,0xe8c261,0xd99a38]);
          paint.bale(rows,u,v,size,hay);
        }
      }else if(type===5){
        // The green plots used to be empty. Leave space between squash
        // rows for the player, and keep the original farm seed sequence.
        if(i%4!==2)continue;
        const lane=Math.sign(u)*Math.min(Math.abs(u),width*.5-.374);
        paint.runner(rows,lane,depth,room);
        for(let j=0;j<Math.floor(depth);j++){
          const phase=2.117*i+4.76*j+id*9.42;
          if(cos(phase)<-.68)continue;
          const v=j+.5-depth*.5+.167*sin(phase),x=lane+.069*cos(phase*7);
          if(!room(x,v))continue;
          const color=sin(phase*13)>.54?0xf6b73f:cos(phase*5)>.86?0x79a044:0xee701f;
          const size=.121+.022*sin(phase*3);
          paint.squash(rows,x,v,size,phase,color);
          const end=v-.21*Math.sign(v);
          if(sin(phase*5)<.22&&room(lane,end))
            paint.squash(rows,lane,end,size*.615,phase+2.711,color===0xee701f?0xfec655:0xf7802b,true);
        }
      }else{
        // Low green furrows with a broken skyline of leaves and blooms.
        let last,lastV,connected=false;
        function close(){
          if(connected)surface.tri(last+2,last+1,last);
          else if(last!=null){
            // A single stalk between two paths still needs a base.
            for(const sign of [-1,1]){
              const z=lastV+sign*.071,k=rows.vertex(u,rows.base(u,z)-.024,z,0x44712a,.81);
              const a=sign<0?last:last+2,b=sign<0?last+2:last;
              surface.tri(a,last+1,k);surface.tri(k,last+1,b);surface.tri(a,k,b);
            }
          }
          last=null;connected=false;
        }
        const n=Math.ceil((depth-.52)/.217);
        const h=blue?.152:type===3?.156:r.range(.052,.11);
        const stem=tint(crop,r.range(.83,1.15));
        for(let j=0;j<=n;j++){
          const v=(j/n-.5)*(depth-.49);
          if(!usable(u,v)){close();continue}
          const start=surface.idx.length,blocked=nearBuilding(...rows.point(u,v),.18);
          const top=rows.base(u,v)+h*r.range(.76,1.21);
          const q=step*.388;
          const k=rows.vertex(u-q,rows.base(u-q,v)-.023,v,0x44712a,.71);
          const crown=type===3?0x8dbd42:stem;
          // A slight lean towards the light breaks up the long rows.
          const lean=sin(1.871*j+i*4.137)*q*.118;
          rows.vertex(u+lean,top,v,crown,r.range(.96,1.36));
          rows.vertex(u+q,rows.base(u+q,v)-.024,v,0x536d2d,.89);
          if(!blocked)paint.hedge(j,rows,u,top,v,q,crown);
          if(last!=null&&!blocked){
            if(!connected)surface.tri(last,last+1,last+2);
            connected=true;
            surface.quad(last,k,k+1,last+1);
            surface.quad(last+1,k+1,k+2,last+2);
            // The ground beneath the foliage can be removed as well.
            surface.quad(last+2,k+2,k,last);
          }
          if(type===3&&r()<.83){
            const color=blue?r.pick([0xb783df,0x8252ba,0x9874e1]):r.pick([0xffbf13,0xffdd4d,0xe99913]);
            const seed=plantSeed(r,4);
            if(!blocked)paint.bloom(rows,u,top+.026,v,color,seed,false,blue);
          }
          // Trim back the entire stalk and both faces of this furrow.
          // Keep its random draws so later rows stay put in saved runs.
          if(blocked){
            surface.idx.length=start;
            surface.pos.length=surface.rgb.length=3*k;surface.uv.length=2*k;
            close();
          }else{last=k;lastV=v}
        }
        close();
      }
    }
    for(const side of [-1,1]){
      if(r()<.273||type===3)continue;
      const x=side*(width*.5-.033),n=Math.round(depth/.52),y=rows.base;
      let end=null;
      for(let j=0;j<=n;j++){
        const z=(j/n-.5)*(depth-.07);
        if(!usable(x,z)){end=null;continue}
        const h=y(x,z),post=r.pick([0xb98d58,0xb38853,0xb89770]);
        const profile=end?[[h-.039,.028,.63],[h+.145,.025,1.13]]:
          [[h-.039,.0276,.58],[h+.135,.0276],[h+.146,.019,1.37]];
        rows.lathe(x,z,profile,post,4,PI/4);
        if(end){
          for(const level of [.05,.118])rows.beam([x,end[1]+level,end[0]],[x,h+level,z],.026,.032,0xc9a875);
        }
        end=[z,h];
      }
    }
    if(id%4===1||ripe&&x>-13&&z<0){
      const v=-depth*.5-.097;
      for(let u=.29-width*.5;u<width*.5;u+=.47){
        if(!usable(u,v)||r()<.091)continue;
        const h=rows.base(u,v);
        const l=r.range(.362,.67);
        paint.leaves(rows,u,h+.382*l,v,.194,l,.192,r.pick([0x3b782c,0x4e8d25,0x639625]),6,plantSeed(r,6));
      }
    }
  }
  const field=kit.finish(scene,'Matcha turf',paint.finish());
  if(trees.length)field.treeRows=Float64Array.from(trees);
}
