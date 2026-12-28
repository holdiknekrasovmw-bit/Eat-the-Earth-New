// On a saved cut most vertices of the new shell are exact copies of
// vertices on the previous one. Positive runs refer to a contiguous span
// on that mesh. Negative runs consume new vertices, in draw order. The
// actual index buffer stays intact, including its original integer width.
const pending=new WeakMap();
const fields=['position','normal','color','uv'];
const withTwig=[...fields,'twig'];
const words=a=>new Uint32Array(a.buffer,a.byteOffset,a.length);

// Called only by the restore cutter while the split's vertex list exists.
// Don't retain the list, which also contains the temporary edge graph.
// A later structural split or trim replaces the geometry, so those pieces
// never accidentally look up a remap for the wrong set of triangles.
export function stageMesh(geometry,source,vertices){
  const size=vertices.length;
  if(size<64)return;
  const runs=[size,source.attributes.position.count];
  let literals=0;
  for(let i=0;i<size;){
    const start=i,first=vertices[i++];
    if(typeof first==='number'){
      while(i<size&&vertices[i]===first+(i-start))i++;
      runs.push(i-start,first);
    }else{
      while(i<size&&typeof vertices[i]!=='number')i++;
      literals+=i-start;
      runs.push(start-i);
    }
  }
  const stride=geometry.attributes.twig?12:11;
  // Small savings don't justify a second copy on the render thread.
  if((size-literals)*stride-runs.length<Math.max(512,size*stride*.2))return;
  pending.set(geometry,{source,remap:Int32Array.from(runs),literals});
}

export function compactMesh(geometry){
  const record=pending.get(geometry);
  if(!record)return null;
  pending.delete(geometry);
  const {source,remap,literals}=record;
  const attrs=geometry.attributes,old=source.attributes;
  if(attrs.glaze||!!attrs.twig!==!!old.twig)return null;
  const data={index:geometry.index.array,remap};
  for(const name of attrs.twig?withTwig:fields){
    const attr=attrs[name],base=old[name];
    if(!attr||!base||attr.itemSize!==base.itemSize||attr.count!==remap[0]||base.count!==remap[1]||
       !(attr.array instanceof Float32Array)||!(base.array instanceof Float32Array))return null;
    const width=attr.itemSize,input=words(attr.array),original=words(base.array);
    const fresh=new Float32Array(literals*width),out=words(fresh);
    // Compare raw words to catch even a changed sign bit or in-place edit.
    // An edited shell can always use the standard full mesh transfer.
    let offset=0,write=0;
    for(let i=2;i<remap.length;){
      const n=remap[i++]*width;
      if(n>0){
        let read=remap[i++]*width;
        const end=offset+n;
        while(offset<end)if(input[offset++]!==original[read++])return null;
      }else{
        const end=offset-n;
        while(offset<end)out[write++]=input[offset++];
      }
    }
    data[name]=fresh;
  }
  return data;
}

// Expand into the regular pack() layout. Never share vertex buffers with
// a previous fragment, since it can still belong to an undo snapshot.
export function expandMesh(data,sourceGeometry){
  const {remap,index}=data,attrs=sourceGeometry.attributes;
  const size=remap[0],sourceSize=remap[1];
  if(size<=0||sourceSize!==attrs.position.count||!!data.twig!==!!attrs.twig)
    throw new Error('Mismatched replay mesh');
  const result={index};
  for(const name of data.twig?withTwig:fields){
    const {array,itemSize:width}=attrs[name],fresh=words(data[name]),original=words(array);
    const out=words(result[name]=new Float32Array(size*width));
    let offset=0,next=0;
    for(let i=2;i<remap.length;){
      const n=remap[i++],input=n>0?original:fresh;
      const read=n>0?remap[i++]*width:next,length=Math.abs(n)*width;
      if(!length||!(read>=0&&read+length<=input.length))throw new Error('Invalid replay span');
      if(length>=32)out.set(input.subarray(read,read+length),offset);
      else for(let j=0;j<length;j++)out[offset+j]=input[read+j];
      if(n<0)next+=length;
      offset+=length;
    }
    if(offset!==out.length||next!==fresh.length)throw new Error('Incomplete replay mesh');
  }
  return result;
}
