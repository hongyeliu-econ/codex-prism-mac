/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Synthetic segmented video, no decoder needed. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=['spectrum-loop.js','wallpaper-engine.js'].map(name=>
  fs.readFileSync(new URL('../src/runtime/'+name,import.meta.url),'utf8')).join('\n');

function source({compatible=true,fault=false,legacy=false}={}){
  let id=0, buffer;
  const urls=new Map(),pieces=[],times=[];
  class MediaSource extends EventTarget{
    readyState='open';
    static isTypeSupported(){return compatible;}
    addSourceBuffer(){
      if(fault) throw Error('unavailable');
      buffer=Object.assign(new EventTarget(),{
        buffered:{length:0},appendBuffer(view){pieces.push(view);times.push(this.timestampOffset??0);}
      });
      return buffer;
    }
  }
  class Node extends EventTarget{
    constructor(tagName){super();this.tagName=tagName.toUpperCase();}
    style={setProperty(){},[Symbol.iterator]:function*(){}};
    dataset={};paused=true;isConnected=true;currentTime=0;playbackRate=1;
    appendChild(){} insertBefore(){} prepend(){} setAttribute(){} removeAttribute(){}
    play(){this.paused=false;} pause(){this.paused=true;} remove(){this.isConnected=false;}
  }
  const URL={createObjectURL(obj){const key='blob:'+(++id);urls.set(key,obj);return key;},
    revokeObjectURL(key){urls.delete(key);}};
  const win=Object.assign(new EventTarget(),{MediaSource});
  const doc=Object.assign(new EventTarget(),{documentElement:new Node('html'),hidden:false,
    createElement:t=>new Node(t),getElementById:()=>null,hasFocus:()=>true});
  const config={enabled:true,smartVideo:true,wallpaper:{enabled:true,file:'@spectrum',mime:'video/mp4'}};
  const catalogs={spectrum:{file:'@spectrum'},videoPreview:'poster'};
  let engine;
  const setup=legacy?'Uint8Array.prototype.setFromBase64=undefined; Uint8Array.fromBase64=undefined;\n':'';
  const make=vm.runInNewContext(setup+code+'\n;mountWallpaperEngine',{doc,win,config,catalogs,URL,Blob,
    AbortController,disposed:false,atob,sceneCache:new Map(),applyAll:()=>engine.apply(config)});
  engine=make({doc,win});
  function track(tag){
    const bytes=Buffer.from([tag,255,...Array.from({length:12},(_,i)=>i+tag)]);
    const chunks=[bytes.subarray(0,3),bytes.subarray(3,9),bytes.subarray(9)].map(b=>b.toString('base64'));
    return {bytes,chunks,cuts:Array.from({length:13},(_,i)=>i+2)};
  }
  const main=track(1),low=track(20);
  const payload=Object.assign(main.chunks,{index:[main.cuts,low.cuts],low:low.chunks});
  const load=()=>{engine.setMedia(payload,config);engine.apply(config);};
  return {config,engine,load,urls,pieces,times,main,low,payload,
    open(){urls.get(engine.media.src).dispatchEvent(new Event('sourceopen'));},
    fail(){buffer.dispatchEvent(new Event('error'));}};
}

for(const legacy of [false,true]) test('Spectrum shares compressed fragments for both tracks and across seams, legacy='+legacy,()=>{
  const f=source({legacy});f.load();f.open();
  const video=f.engine.media;
  for(let i=1;i<38;i++){
    f.engine.reading(i>=6 && i<24);
    video.dispatchEvent(new Event('timeupdate'));
  }
  assert.equal(f.pieces.length,38);
  for(const [i,view] of f.pieces.entries()){
    const base=i>=6 && i<24 ? 20 : 1;
    const init=i===0 || i===6 || i===24;
    assert.deepEqual([...view],[...(init?[base,255]:[]),base+i%12]);
    assert.equal(f.times[i],Math.floor(i/12)*12);
    if(i!==6)assert.equal(view.buffer,f.pieces[base===20?7:0].buffer);
  }
  assert.equal(f.urls.size,1);
  assert.equal(f.engine.getPreviewUrl('@spectrum'),video.src);
  f.engine.destroy();assert.equal(f.urls.size,0);
  video.dispatchEvent(new Event('timeupdate'));assert.equal(f.pieces.length,38);
});

for(const reason of ['legacy-index','sparse-index','unsupported','startup','playback','unindexed','imported']){
  test('native media fallback owns a single Blob and releases it on disposal, '+reason,async()=>{
    const f=source({compatible:reason!=='unsupported',fault:reason==='startup'});
    if(reason==='legacy-index') f.payload.index[0][2]=NaN;
    if(reason==='sparse-index') delete f.payload.index[0][3];
    if(reason==='unindexed')delete f.payload.index;
    if(reason==='imported')f.config.wallpaper.file='local.mp4';
    f.load();
    if(reason==='startup' || reason==='playback')f.open();
    if(reason==='playback')f.fail();
    assert.equal(f.urls.size,1);
    const native=f.urls.get(f.engine.media.src);
    assert(native instanceof Blob);assert.equal(native.type,'video/mp4');
    assert.deepEqual(Buffer.from(await native.arrayBuffer()),f.main.bytes);
    assert.equal(f.engine.media.paused,false);
    f.engine.destroy();assert.equal(f.urls.size,0);
  });
}
for(const reason of ['missing','damaged','legacy'])test('a broken or absent optional track keeps high quality playback, '+reason,()=>{
  const f=source({legacy:reason==='legacy'});
  if(reason==='missing')delete f.payload.index[1];
  else f.payload.low[1]='!!!!';
  f.load();f.open();const old=f.engine.media.src;
  f.engine.reading(true);f.engine.media.dispatchEvent(new Event('timeupdate'));
  assert.deepEqual([...f.pieces.at(-1)],[2]);
  f.config.wallpaper.enabled=false; f.engine.apply(f.config);
  assert.equal(f.urls.size,0);
  f.config.wallpaper.enabled=true;f.engine.apply(f.config);
  assert.notEqual(f.engine.media.src,old);f.open();
  assert.deepEqual([...f.pieces.at(-1)],[1,255,1]);
  f.engine.destroy();assert.equal(f.urls.size,0);
});
