// The fork keeps its full width at every size. As the tip approaches the
// last layer of cake, squeeze the same irregular stroke vertically. This
// preserves the ragged rim and the four tooth marks even on a deep cut.
export const groundBottom=-5.9;
export function groundShape(tool){
  if(tool.groundScale)return tool;
  const y=tool.p.y;
  const scale=Math.max(.001,Math.min(1,(y-groundBottom)/(y-tool.box.min.y)));
  if(scale===1)return tool;
  const stretch=v=>y+(v-y)*scale;
  const box=tool.box.clone(),o=tool.o.clone();
  box.min.y=stretch(box.min.y);
  box.max.y=stretch(box.max.y);
  o.y=stretch(o.y);
  function project(u,v,f,out){
    // measure() integrates radius cubed in the original space, then
    // applies the determinant once, independently of the clipping tests.
    const radius=tool.project(u,v,f,out);
    out.y=stretch(out.y);
    return radius;
  }
  const shell=(u,v,f,out)=>{project(u,v,f,out);return out};
  const distance=(x,b,z)=>tool.distance(x,y+(b-y)/scale,z);
  return {...tool,o,box,project,shell,distance,groundScale:scale};
}
