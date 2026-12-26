/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Offline regression tests */
// Synthetic callbacks for testing presentation guards, no browser or real files needed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const runtime = fs.readFileSync(new URL('../src/runtime/reading-frame.js',import.meta.url),'utf8');

function fixture(cost=.3) {
  let scheduled, clock=0, id=0, watcher=null, canvas=null, painted=0;
  const video={
    videoWidth:1920,videoHeight:1080,paused:false,playbackRate:1,
    style:{opacity:'',removeProperty(name){this[name]='';}},
    requestVideoFrameCallback(cb){scheduled=cb;return ++id;},
    cancelVideoFrameCallback(token){if(id===token)scheduled=null;},
    addEventListener(type,fn){assert.equal(type,'timeupdate');watcher=fn;},
    removeEventListener(type,fn){assert.equal(type,'timeupdate');assert.equal(watcher,fn);watcher=null;},
    after(node){node.isConnected=true;canvas=node;},
  };
  const cap=vm.runInNewContext(runtime+'\n;capImportedVideo',{
    config:{wallpaper:{fit:'cover',blur:4,mime:'video/mp4'}},innerWidth:1920,innerHeight:1032,devicePixelRatio:1,
    performance:{now:()=>clock},
    doc:{createElement(name){assert.equal(name,'canvas');return {
      isConnected:false,
      getContext(){return {drawImage(element){assert.equal(element,video);painted++;clock+=cost;}}},
      remove(){this.isConnected=false;canvas=null;}
    }}}
  })(video);
  return {
    video,cap,
    play(hz,frames){for(let frame=0;frame<frames&&scheduled;frame++){
      const cb=scheduled;scheduled=null;
      clock=1000*frame/hz;cb(clock,{mediaTime:frame/hz});
    }},
    stall(){clock+=460;watcher?.();},
    active:()=>!!canvas,painted:()=>painted,
    clean(){assert.equal(canvas,null);assert.equal(video.style.opacity,'');assert(!scheduled);assert(!watcher);assert.equal(video.paused,false);assert.equal(video.playbackRate,1);}
  };
}

for(const hz of [30,36]){
  test(hz+' fps leaves the original surface visible and stops sampling',()=>{
    const f=fixture();f.play(hz,20);assert.equal(f.painted(),0);f.clean();
  });
}
test('60 Hz healthy playback limits the overlay to 30 draws per second and clears it on dispose',()=>{
 const f=fixture();f.play(60,129);assert(f.active());assert.equal(f.video.style.opacity,'0');
 assert.equal(f.painted(),60);f.cap.dispose();f.cap.dispose();f.clean();
});
test('four consecutive costly copies remove the overlay without touching the decoder',()=>{
 const f=fixture(4.8);f.play(60,129);assert.equal(f.painted(),4);f.clean();
});
test('a stalled compositor returns to the source on timeupdate',()=>{
 const f=fixture();f.play(60,16);assert(f.active());f.stall();f.clean();
});
