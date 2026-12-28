// Orthographic cutaway. Both radial planes, the cake layers and the map
// share a single rotating frame. The missing piece has real depth, even
// where the back of the planet is visible through the open wedge.
const vertex=`#version 300 es
out vec2 xy;
void main(){
  xy=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  gl_Position=vec4(xy,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 xy;
out vec4 color;
uniform sampler2D earth,clouds,grain;
uniform float time,pixel;
const float PI=3.14159265;
mat2 rot(float a){
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
vec3 local(vec3 p){
  p.xy=rot(.15+.04*sin(time*.23))*p.xy;
  p.yz=rot(-.723+.045*sin(time*.33))*p.yz;
  p.xz=rot(.155*sin(time*.285))*p.xz;
  return p;
}
float noise(vec2 v){return texture(grain,v/256.).r-.5;}
vec3 icing(vec3 q,vec3 n){
  q.yz=rot(.382)*q.yz;
  vec2 uv=vec2(.326+atan(q.x,q.z)/(2.*PI),.5-asin(clamp(q.y,-1.,1.))/PI);
  // Across the longitude seam the neighbouring sample is a fraction
  // of a texel away, even though its U coordinate just wrapped by one.
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=round(dx.x);dy.x-=round(dy.x);
  vec3 paint=textureGrad(earth,uv,dx,dy).rgb;
  float land=smoothstep(-.04,.085,paint.g-paint.b);
  float ice=smoothstep(.48,.93,min(paint.r,paint.b));
  vec3 sea=mix(vec3(.023,.112,.39),vec3(.005,.65,.94),smoothstep(.08,.59,paint.g));
  sea+=vec3(.08,.34,.22)*smoothstep(.46,.76,paint.g);
  vec3 ground=paint*vec3(1.1,1.19,.8)+vec3(.015,.03,.0);
  vec3 albedo=mix(mix(sea,ground,land),vec3(.96,.99,1.),ice);
  vec2 w=uv+vec2(time*.00057,.003);
  float puff=textureGrad(clouds,w,dx,dy).r;
  float shade=textureGrad(clouds,w-vec2(.0011,.0027),dx,dy).r;
  float white=smoothstep(.035,.84,puff);
  albedo=mix(albedo*(1.-shade*.32),vec3(1.,1.,1.04)*(.95+.31*(puff-shade)),white*.94);
  vec3 light=normalize(vec3(.48,.81,.54));
  float diffuse=smoothstep(-.45,.93,dot(light,n));
  float rim=1.-n.z;
  float gloss=pow(max(0.,dot(normalize(vec3(-.32,.53,1.)),n)),46.);
  vec3 rgb=albedo*mix(vec3(.17,.26,.49),vec3(1.07,1.09,1.02),diffuse);
  rgb+=vec3(.05,.38,.79)*pow(rim,2.)+vec3(.66,.78,.85)*pow(rim,9.);
  rgb+=vec3(.82,.96,1.)*gloss*mix(.19,.042,max(land,white));
  return rgb;
}
vec3 filling(vec3 h,bool left){
  float radius=length(h.xz);
  vec2 st=vec2(left?-radius:radius,h.y);
  // Crumb pores stay in the cake as it turns. Distort only the sauces,
  // so the knife edge remains straight and the layers meet at the spine.
  float crumb=noise(st*327.);
  float pore=noise(st*133.+.42*crumb);
  float fleck=noise(st*63.+.57*pore);
  float broad=noise(st*17.);
  float layer=st.y+.012*broad+.007*fleck+.003*crumb+.004*sin(26.*st.x+st.y*20.);
  float d=abs(mod(layer+.273,.546)-.273);
  float lit=clamp(.79+.43*crumb+.39*pore+.28*fleck+.21*broad,0.,1.28);
  lit*=1.-.62*smoothstep(.23,.40,pore+.24*crumb);
  lit*=1.-.39*smoothstep(.29,.47,fleck+.34*pore);
  vec3 sponge=vec3(.77,.359,.148)*lit+vec3(.094,.033,.025);
  float cream=1.-smoothstep(.066,.075,d);
  float groove=smoothstep(.055,.075,d)*(1.-smoothstep(.074,.102,d));
  float jam=1.-smoothstep(.012,.019,d+.007*fleck+.002*crumb);
  vec3 frosting=vec3(1.06,.91,.675)*(1.0+.08*broad+.06*fleck+.054*crumb-.18*groove);
  vec3 sauce=vec3(.82,.045,.075)*(.94+.33*pore+.41*broad);
  sauce+=vec3(.53,.39,.32)*smoothstep(.24,.45,noise(st*78.)+.1*crumb);
  vec3 cake=mix(sponge*(1.-.27*groove),mix(frosting,sauce,jam),cream);
  float crust=1.-length(h)+.004*fleck+.003*crumb;
  cake=mix(cake,frosting,1.-smoothstep(.022,.029,crust));
  cake=mix(vec3(.055,.63,.89),cake,smoothstep(.003,.008,crust));
  float key=left?1.:.83;
  float ao=(.51+.5*smoothstep(-.01,.72,radius))*(.67+.35*smoothstep(-1.,.18,h.y));
  return cake*vec3(1.06,1.0,1.0)*key*ao+vec3(.048,.019,.026);
}
void main(){
  vec2 p=xy*1.006;
  float r=length(p);
  if(r>=1.){color=vec4(0.);return;}
  float depth=sqrt(1.-r*r);
  vec3 n=vec3(p,depth);
  vec3 q=local(n),view=local(vec3(0.,0.,1.));
  float a=radians(-19.),b=radians(68.);
  vec3 one=vec3(cos(a),0.,-sin(a)),two=vec3(-cos(b),0.,sin(b));
  vec3 rgb;
  float edge=1.-r;
  if(dot(q,one)>0.&&dot(q,two)>0.){
    float t0=dot(q,one)/dot(view,one),t1=dot(q,two)/dot(view,two);
    float t=min(t0,t1);
    if(t>2.*depth){color=vec4(0.);return;}
    vec3 h=q-view*t;
    rgb=filling(h,t0<t1);
    edge=min(edge,1.-length(h));
  }else rgb=icing(q,n);
  float alpha=smoothstep(0.,pixel*.85,edge);
  color=vec4(rgb*alpha,alpha);
}`;

export function globe(canvas,land,vapor){
  const gl=canvas.getContext('webgl2',{alpha:true,depth:false,antialias:false});
  if(!gl)return null;
  const program=gl.createProgram();
  for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)+
    gl.getAttachedShaders(program).map(s=>gl.getShaderInfoLog(s)).join(' '));
  gl.useProgram(program);
  const textures=[];
  const uniform=name=>gl.getUniformLocation(program,name);
  const time=uniform('time'),pixel=uniform('pixel');
  let seed=157;
  const noise=Uint8Array.from({length:256*256},()=>((seed=Math.imul(1664525,seed)+1013904223)>>>24));
  for(const [name,src] of [['earth',land],['clouds',vapor],['grain',null]]){
    const tex=gl.createTexture();
    gl.uniform1i(uniform(name),textures.length);
    gl.activeTexture(gl.TEXTURE0+textures.length);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    textures.push(tex);
    if(src){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }else gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,noise);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  }
  return {
    draw(t){
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform1f(time,t);gl.uniform1f(pixel,2/canvas.width);
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose(){
      gl.useProgram(null);
      textures.forEach(tex=>gl.deleteTexture(tex));
      gl.deleteProgram(program);
    }
  };
}
