/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Deterministic clock and idle activity tests. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../src/runtime/scheduling.js',import.meta.url),'utf8');

function fixture(){
  let time=0, serial=0, timer=null, scrolling=false;
  const config={enabled:true,onDemand:true,smartVideo:true,
    wallpaper:{enabled:true,kind:'video',scene:'',file:'@spectrum',fit:'cover',blur:3}};
  const doc={hidden:false}, win={}, log=[];
  const make=vm.runInNewContext(source+'\n;mountReadingClock',{
    performance:{now:()=>time},doc,win,config,disposed:false,
    listen(target,name,fn){target[name]=fn;},
    setTimeout(fn,delay){assert.equal(timer,null); timer={fn,at:time+delay,id:++serial};return serial;},
    clearTimeout(id){if(timer?.id===id) timer=null;}
  });
  const clock=make(value=>log.push([time,value]),()=>scrolling);
  function advance(ms){
    const end=time+ms;
    while(timer && timer.at<=end){
      const current=timer; time=current.at; timer=null; current.fn();
    }
    time=end;
  }
  clock.apply();
  return {config,doc,win,clock,advance,log,hold:v=>scrolling=v,armed:()=>!!timer};
}

test('unrelated settings keep the current reading deadline and settled frame',()=>{
  const {clock,config,advance,log,armed,doc}=fixture();
  for(let i=0;i<10;i++){
    advance(1200);
    config.language=i%2?'zh-CN':'en';
    config.wallpaper.dim=i;
    clock.apply();
  }
  assert.deepEqual(log,[[4800,true]]);
  assert.equal(armed(),false);
  doc.keydown();
  advance(4799);
  assert.deepEqual(log,[[4800,true],[12000,false]]);
  advance(1);
  assert.deepEqual(log.at(-1),[16800,true]);
});

test('scroll holds, genuine activity, policy changes and visibility still take effect',()=>{
  const {clock,config,doc,win,advance,log,hold,armed}=fixture();
  const move=()=>doc.pointermove({target:{closest:()=>null}});
  advance(4800);
  hold(true);move();hold(false);
  doc.pointermove({target:{closest:()=>({})}});
  assert.deepEqual(log,[[4800,true]]);
  move();assert.equal(log.at(-1)[1],false);
  advance(4800);
  config.onDemand=false; clock.apply();assert.equal(log.at(-1)[1],false);
  advance(4800);
  config.smartVideo=false; clock.apply();assert.equal(log.at(-1)[1],false);
  assert.equal(armed(),false);
  config.smartVideo=true;clock.apply();advance(4800);
  assert.equal(log.at(-1)[1],true);
  doc.hidden=true; doc.visibilitychange();assert.equal(log.at(-1)[1],false);
  win.focus();clock.apply();advance(12000);assert.equal(armed(),false);
  doc.hidden=false;doc.visibilitychange();advance(4800);
  win.focus();assert.equal(log.at(-1)[1],false);
  advance(4800);
  config.wallpaper.file='other.mp4';clock.apply();assert.equal(log.at(-1)[1],false);
  advance(4800);
  config.wallpaper.blur=0;clock.apply();assert.equal(log.at(-1)[1],false);
  clock.stop();assert.equal(armed(),false);
});
