import * as T from 'three/webgpu';

// Vegetation supplies its own normals and never edits a completed vertex.
// Write each component directly at its final precision, avoiding millions
// of JS numbers and a second conversion at the end of the planting pass.
function resized(previous,Type,size){
  const array=new Type(size);
  if(previous)array.set(previous);
  return array;
}
export class PlantBuffer{
  length=0;
  count=0;
  capacity=0;
  constructor(capacity=0,indexCapacity=capacity*5){
    if(capacity)this.reserve(capacity,indexCapacity);
  }
  reserve(n,indexCapacity=n*5){
    this.positions=resized(this.positions,Float32Array,n*3);
    this.normals=resized(this.normals,Float32Array,n*3);
    this.colors=resized(this.colors,Float32Array,n*3);
    this.uvs=resized(this.uvs,Float32Array,n*2);
    if(!this.indices)this.indices=new Uint32Array(Math.max(6,indexCapacity));
    this.capacity=n;
  }
  get pos(){return this.positions?.subarray(0,this.length*3)??new Float32Array()}
  point(x,y,z,nx,ny,nz,c,u,v){
    const i=this.length;
    if(i===this.capacity)this.reserve(Math.max(i*2,128));
    const a=i*3,b=i*2;
    this.positions[a]=x;this.positions[a+1]=y;this.positions[a+2]=z;
    this.normals[a]=nx;this.normals[a+1]=ny;this.normals[a+2]=nz;
    this.colors[a]=c.r;this.colors[a+1]=c.g;this.colors[a+2]=c.b;
    this.uvs[b]=u;this.uvs[b+1]=v;
    return this.length++;
  }
  tri(a,b,c,both=false){
    let k=this.count;
    if(k+(both?6:3)>this.indices.length)this.indices=resized(this.indices,Uint32Array,this.indices.length*2);
    const ids=this.indices;
    ids[k++]=a;ids[k++]=b;ids[k++]=c;
    if(both){ids[k++]=c;ids[k++]=b;ids[k++]=a}
    this.count=k;
  }
  geometry(){
    if(!this.capacity)this.reserve(1);
    const g=new T.BufferGeometry();
    const attribute=(name,array,size)=>g.setAttribute(name,new T.BufferAttribute(array.subarray(0,this.length*size),size));
    attribute('position',this.positions,3);
    attribute('uv',this.uvs,2);
    attribute('color',this.colors,3);
    attribute('normal',this.normals,3);
    const index=this.indices.subarray(0,this.count);
    g.setIndex(new T.BufferAttribute(this.length>65535?index:new Uint16Array(index),1));
    return g;
  }
}
