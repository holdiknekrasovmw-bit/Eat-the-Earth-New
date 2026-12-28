import test from 'node:test';
import assert from 'node:assert/strict';
import {onTheWay,memoryAt} from '../src/story.js';

function player(run){
  const plates=new Set(),prior=globalThis.document;
  const node=()=>({
    classList:{toggle(){}},setAttribute(){},style:{},append(el){this.ink=el},
    remove(){plates.delete(this)}
  });
  const document=globalThis.document={createElement:node,addEventListener(){},body:{append(el){plates.add(el)}}};
  const route={here:{events:[],size:1,ratio:0}},ui={open:false};
  const game={ui};
  const story=onTheWay({route,game});
  story.begin();
  const text=()=>[...plates].map(p=>p.hidden?'':p.ink.textContent).join('');
  const advance=seconds=>{for(let i=0;i<Math.round(seconds*50);i++)story.step(.02);return text()};
  const taste=(size=1,n=1,tag=1)=>{
    route.here.size=size;
    for(let i=0;i<n;i++)route.here.events.push({recipe:{tag}});
  };
  try{run({route,ui,game,story,taste,advance,document,plates})}
  finally{story.stop();globalThis.document=prior}
}
test('the realization belongs to the opening and is never repeated after six bites',()=>{
  player(({route,taste,advance,story,plates})=>{
    taste();assert.equal(advance(4),'');
    taste(1.05,1,0);assert.equal(advance(2.1),'');
    assert.equal(advance(.5),'');
    assert.equal(advance(2.1),'');assert.equal(plates.size,0);
    route.here.events.pop();advance(.1);
    taste(1.05,1,0);
    assert.equal(advance(7),'');
    story.stop();story.begin();
    taste(1.2,3,0);assert.equal(advance(4),'');
    taste(1.21);assert.equal(advance(1.4),'');
    assert.equal(advance(2.1),'');
    taste(2.69,28);assert.equal(advance(1.32),'');
    taste(2.71);assert.match(advance(1.2),/bike/);
  });
});
test('a thought stays out of the menu and resumes with the player',()=>{
  player(({story,ui,document,advance,taste,plates})=>{
    taste(2.83,64);assert.match(advance(1.1),/bike/);
    ui.open=true;assert.equal(advance(9),'');
    ui.open=false;document.hidden=true;assert.equal(advance(3),'');
    document.hidden=false;assert.match(advance(.11),/bike/);
    story.stop();assert.equal(plates.size,0);
    assert.equal(advance(8),'');
  });
});
test('a checkpoint, a visit to another world and undo do not replay the journey',()=>{
  player(({route,taste,advance,story})=>{
    taste(44,1600);story.begin();assert.equal(advance(7),'');
    const solo=route.here;
    route.here={events:Array(3837).fill({}),size:1521000,ratio:.36};
    assert.equal(advance(4),'');
    taste(2000000);assert.match(advance(1.5),/One more bite/);
    route.here.ratio=1;assert.equal(advance(.04),'');
    route.here=solo;assert.equal(advance(15),'');
    taste(681);assert.match(advance(1.2),/my street/);
    advance(9);route.here.events.pop();route.here.size=650;advance(.04);
    taste(683);assert.equal(advance(2),'');
  });
  assert.equal(memoryAt(1,1),0);assert.equal(memoryAt(2,6),0);
  assert.equal(memoryAt(3,111),1);assert.equal(memoryAt(7,400),1);
  assert.equal(memoryAt(53,1325),1);assert.equal(memoryAt(700,3000),2);
  assert.equal(memoryAt(2060000,4000),3);
});

const redCar={kind:'car',plate:'EJX 624'};
test('the neighbor speaks only once, after the first piece of his car comes loose',()=>{
  player(({story,game,advance,taste,route,ui})=>{
    story.landed();
    assert.equal(advance(6),'');
    game.active={sourceTag:redCar,touched:true};
    assert.equal(advance(.4),'');
    game.active.torn=true;
    assert.equal(advance(.06),'');
    assert.equal(advance(.18),'Hey. That’s my car.');
    ui.open=true;assert.equal(advance(5),'');
    ui.open=false;assert.match(advance(.12),/That’s my car/);
    taste();assert.equal(advance(3),'');
    route.here.events.pop();advance(.02);
    game.active={sourceTag:redCar,torn:true};
    assert.equal(advance(.7),'');
  });
});
test('no car complaint after Skip, Continue, an unrelated first cut or a visit to the menu',()=>{
  for(const cause of ['skip','continue','other car','table','ground','title']){
    player(({story,game,advance,taste})=>{
      if(cause==='continue'){taste();story.begin()}
      if(cause!=='skip')story.landed();
      if(cause==='title'){story.stop();story.begin()}
      if(['other car','table','ground'].includes(cause)){
        const sourceTag=cause==='ground'?null:cause==='table'?{kind:'table'}:{kind:'car',plate:'BAY 719'};
        game.active={sourceTag,torn:true};
        assert.equal(advance(.42),'',cause);
      }
      game.active={sourceTag:redCar,torn:true};
      assert.equal(advance(.4),'',cause);
    });
  }
});
