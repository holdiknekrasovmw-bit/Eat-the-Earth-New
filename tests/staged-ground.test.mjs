import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {Streetscape} from '../src/plan.js';
import {groundMaterials,roadways} from '../src/paving.js';
import {edibleGround} from '../src/ground.js';
import {groundLining,surfaceAt} from '../src/crust.js';
import {stageCuts} from '../src/stage.js';

test('a staged cake server bite between older sidewalk cuts stays visible and pickable',()=>{
  const scene=new T.Scene(),hand={scene:new T.Scene()},staged=stageCuts(scene,hand);
  roadways(scene,groundMaterials({road:null,pavement:null,turf:null,bark:null}));
  const world={geo:{depth:(_x,y)=>-y}};
  const ground=edibleGround({scene,map:new Streetscape(),world,tags:[]});
  const stroke={tool:'honey',body:4.1,biteScale:6.04,detail:18,plunge:1.2,
    press:.604,cant:-.53,rake:.702,edge:[-.02757,-.01275,.02114,.00215]};
  const up=V(-1,0,-.025).normalize(),seed=1478962850;
  function bite(z){
    const ray=new T.Raycaster(V(20,1,z),V(0,-1,0));
    const [hit]=ray.intersectObjects([...ground.targets,ground.root]);
    const cell=ground.hit(hit,stroke.body);
    const paving=ground.plan(cell,seed,up,stroke);
    const {tool,older,triangles,step,profile}=paving;
    paving.prepared=groundLining(tool,older,surfaceAt(triangles),step,world.geo,profile);
    // Exercise the same offscreen upload and reparent as a worker reply.
    for(let i=0;i<3;i++){
      staged.step({cell,paving});
      scene.updateMatrixWorld();hand.scene.updateMatrixWorld();
    }
    staged.done();
    const cut=ground.take(cell,seed,up,stroke,paving);
    cut.release();
    return cut.edges[0];
  }
  const first=bite(39.3);
  bite(38.7);
  const middle=bite(39);
  // The first cut already owns the surrounding paving triangles. The
  // last patch contains only the lining and can disappear as a whole.
  assert.ok(first.children.some(m=>m.sheet));
  assert.ok(middle.children.length&&middle.children.every(m=>m.tile));
  for(const eye of [V(20,6,39),V(22,5.8,39.1)]){
    ground.prepareView(eye);
    assert.ok(middle.visible);
    for(const dx of [-.04,0,.04])for(const dz of [-.03,0,.03]){
      const ray=new T.Raycaster(eye,V(20+dx,.144,39+dz).sub(eye).normalize());
      const visible=[...ground.along(ray.ray)].filter(p=>p.visible);
      const [hit]=ray.intersectObjects(visible);
      assert.ok(hit?.object.tile?.patch===middle,'ray through the bite should meet fresh filling');
    }
  }
  for(const patch of ground.root.children){
    assert.ok(patch.cutBounds.min.y>-1&&patch.cutBounds.max.y<1);
  }
});
