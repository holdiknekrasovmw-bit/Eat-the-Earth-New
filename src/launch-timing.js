// performance.now() already counts from navigation, including the time
// spent reading and parsing the standalone file before this module ran.
// Only record the first launch. Never include time the player spends
// choosing a character or reading the menu in either duration.
export function launchTiming(clock=()=>performance.now()){
  const phases=[],objects={count:0,ms:0,reused:0};
  let previous=0,ready,world,play,first,frames=0,lastFrame,longest=0;
  function mark(label){
    const now=clock();
    phases.push([label,now-previous]);
    previous=now;
  }
  return {
    phases,objects,mark,
    get ready(){return ready},
    get world(){return world},
    get first(){return first},
    get longest(){return frames===61?longest:undefined},
    get sampling(){return play!==undefined&&frames<61},
    object(ms,reused){
      objects.count++;
      objects.ms+=ms;
      if(reused)objects.reused++;
    },
    // The title can open long before the street behind it is finished.
    greet(){ready??=clock()},
    unlock(){
      mark('Show menu');
      world=previous;ready??=world;
    },
    begin(){
      if(ready!==undefined&&play===undefined)play=clock();
    },
    frame(queue){
      if(play===undefined||frames>=61)return;
      const now=clock();
      if(!frames){
        // Never gate the next frame on the GPU. This one fence is only
        // for measuring the first controllable frame after Continue.
        if(queue)queue.onSubmittedWorkDone().then(()=>{first=clock()-play},()=>{});
        else first=now-play;
      }else longest=Math.max(longest,now-lastFrame);
      lastFrame=now;
      frames++;
    },
    interrupt(){
      // A tab switch or re-opening the menu invalidates the sample.
      if(frames<61&&play!==undefined)frames=62;
    }
  };
}
