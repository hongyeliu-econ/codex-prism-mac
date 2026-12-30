/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
// GPL-3.0-only · macOS window lifecycle
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {watch,WINDOW_STATUS} from '../src/daemon/daemon.mjs';
import {readConfig,getPaths,updateConfigPatch} from '../src/config/store.mjs';
import {compileRuntimeBundle,UI_SOURCE_FILES} from '../src/runtime/bundle-compiler.mjs';

import {testChannel} from './channel.mjs';
const feed=await testChannel();
const daemon=await feed.load('daemon/daemon');
const offline=await testChannel({project:'',withKey:false});
const offlineDaemon=await offline.load('daemon/daemon');

const tick=()=>new Promise(resolve=>setImmediate(resolve));
function harness(t,{watch:watcher=watch,WINDOW_STATUS:status=WINDOW_STATUS,compileRuntimeBundle:compile=compileRuntimeBundle}={}) {
  const home=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'prism-'));
  const stop=new AbortController();
  t.mock.timers.enable({apis:['Date','setTimeout'],now:1000});
  const windows=[], version=compile(readConfig(home)).version;
  const pipe={
    pages:['main','detached'],outages:0,ready:0,
    async targets() {
      if(this.outages>0){ this.outages--; throw Error('Target.getTargets 超时'); }
      return this.pages.map(id=>({targetId:id,type:'page',url:'app://-/'+(id==='main'?'index':'detached-window')+'.html'}));
    },
    async attach(id,handle) {
      const session={
        id,handle,closed:false,states:0,live:'',
        async prepare(){},async bind(){},
        close(){this.closed=true;},
        async evaluate(code){
          if(code===status)return this.live;
          if(code.startsWith('window.__codexPrismUpdateState?.(')) { this.update=JSON.parse(code.slice(code.indexOf('(')+1,code.lastIndexOf(',')));return; }
          if(code.includes('const VERSION =')) { this.live=version;return; }
          if(code.startsWith('window.__codexPrismApplyHostState')) {
            this.states++;
            this.last=JSON.parse(code.slice(code.indexOf('(')+1,code.lastIndexOf(',')));
            return true;
          }
          if(code.startsWith('window.__codexPrismMediaError')) {this.mediaError=true;return;}
          if(code.startsWith('window.__codexPrismIncomingMedia'))return true;
          throw Error('Unexpected evaluation');
        }
      };
      windows.push(session);
      return session;
    }
  };
  const done=watcher(pipe,home,()=>pipe.ready++,stop.signal);
  t.after(async()=>{stop.abort();await done;fs.rmSync(home,{recursive:true,force:true});});
  return {home,windows,pipe,stop,done,async advance(ms){t.mock.timers.tick(ms);await tick();}};
}
test('three target timeouts release sessions, back off, then recover once',async t=>{
 const {windows,pipe,advance}=harness(t);
 await tick();assert.equal(pipe.ready,1);
 pipe.outages=3;
 await advance(2500);await advance(1000);await advance(2000);
 assert(windows.every(w=>w.closed));
 await advance(3999);assert.equal(windows.length,2);
 await advance(1);assert.equal(windows.length,4);
 assert(windows.slice(2).every(w=>w.states===1));assert.equal(pipe.ready,1);
});
test('simulated sleep, wake, reload and auxiliary window closure',async t=>{
 const {windows,pipe,advance}=harness(t);
 await tick();
 t.mock.timers.setTime(100000);await advance(2500);
 assert.equal(windows.length,4);assert(windows[0].closed);
 windows[2].live='';pipe.pages=['main'];await advance(2500);
 assert(windows[3].closed);assert.equal(windows[2].states,2);
});
test('settings sync across windows; invalid and retired senders ignored',async t=>{
 const {home,windows,pipe,advance}=harness(t);
 await tick();const [main,aux]=windows;
 const patch=(w,patch)=>w.handle(JSON.stringify({type:'patchConfig',patch}));
 patch(aux,{accent:'mono'});await tick();
 assert.equal(readConfig(home).accent,'mono');assert.equal(main.states,2);
 patch(main,{accent:'amber',wallpaper:[]});
 patch(main,{accent:'amber',unexpected:true});
 pipe.pages=['main'];await advance(2500);
 patch(aux,{accent:'amber'});assert.equal(readConfig(home).accent,'mono');
});
test('abort during launch stops retries and releases sessions',async t=>{
 const {pipe,stop,done,windows}=harness(t);
 pipe.pages=[];await tick();stop.abort();await done;
 assert(windows.every(w=>w.closed));
});
test('steady-state file checks are shared across windows and refreshed on the next poll',async t=>{
  const {home,windows,pipe,advance}=harness(t);
  pipe.pages.push('third','fourth');
  await tick();
  await advance(2500);
  assert.equal(windows.length,4);
  const file=getPaths(home).configFile;
  let reads=0,stats=0,mkdir=0;
  const {openSync,statSync,mkdirSync}=fs;
  t.mock.method(fs,'mkdirSync',function(...args) {
    mkdir++;
    return mkdirSync(...args);
  });
  t.mock.method(fs,'openSync',function(p,...args) {
    if(p===file)reads++;
    return openSync(p,...args);
  });
  t.mock.method(fs,'statSync',function(p,...args) {
    if(p instanceof URL && p.pathname.includes('/src/runtime/'))stats++;
    return statSync(p,...args);
  });
  await advance(2500);
  assert.deepEqual({reads,stats,mkdir},{reads:1,stats:UI_SOURCE_FILES.length,mkdir:0});
  assert(windows.every(w=>w.states===1));
  updateConfigPatch({accent:'iris'},home);
  await advance(2500);
  assert(windows.every(w=>w.states===2 && w.last.accent==='iris'));
});
test('an edit arriving between two window checks invalidates the cached settings',async t=>{
  const {windows,advance}=harness(t);
  await tick();
  const [main,aux]=windows;
  const evaluate=aux.evaluate.bind(aux);
  let changed=false;
  aux.evaluate=async code=>{
    if(code===WINDOW_STATUS && !changed){
      changed=true;
      main.handle(JSON.stringify({type:'patchConfig',patch:{accent:'mono'}}));
      await tick();
    }
    return evaluate(code);
  };
  await advance(2500);
  await tick();
  assert.equal(aux.last.accent,'mono');
  assert.equal(aux.states,2);
});
test('a failed sync does not drop a subsequent queued edit',async t=>{
  const {windows}=harness(t);
  await tick();
  const [main,aux]=windows;
  const evaluate=aux.evaluate.bind(aux);
  const stall=Promise.withResolvers();
  let stalled=false;
  aux.evaluate=async code=>{
    if(!stalled && code.startsWith('window.__codexPrismApplyHostState')){
      stalled=true;
      await stall.promise;
      return false;
    }
    return evaluate(code);
  };
  const change=accent=>main.handle(JSON.stringify({type:'patchConfig',patch:{accent}}));
  change('mono');await tick();
  change('iris');await tick();
  stall.resolve();await tick();
  assert.equal(aux.last.accent,'iris');
});
test('an interrupted upload expires, and a fresh multipart upload keeps every byte',async t=>{
  const {home,windows,advance}=harness(t);
  await tick();
  const [main]=windows;
  const send=(id,type,fields)=>main.handle(JSON.stringify({type:'wallpaper'+type,id,...fields}));
  const start=id=>send(id,'Start',{totalChunks:2,name:'sample.mp4',mime:'video/mp4'});
  const first=Buffer.alloc(150000,23),last=Buffer.from([30,99,45,128]);
  const chunk=(id,index,data)=>send(id,'Chunk',{index,data:data.toString('base64')});
  start('old');chunk('old',0,first);
  for(let i=0;i<24;i++)await advance(2500);
  chunk('old',1,last);send('old','Commit');
  await tick();
  assert.equal(main.mediaError,true);
  assert.equal(readConfig(home).wallpaper.library.length,0);
  start('new');chunk('new',1,last);chunk('new',0,first);send('new','Commit');
  await tick();
  const {wallpaper}=readConfig(home);
  assert.equal(wallpaper.library.length,1);
  const saved=path.join(getPaths(home).wallpapersDir,wallpaper.file);
  assert.deepEqual(fs.readFileSync(saved),Buffer.concat([first,last]));
});
test('a sender that missed a revision catches up even if it edits before the next poll',async t=>{
  const {home,windows,advance}=harness(t);
  await tick();
  const [main,aux]=windows;
  updateConfigPatch({themeMode:'light'},home);
  aux.handle(JSON.stringify({type:'patchConfig',patch:{accent:'mono'}}));
  await tick();
  await advance(2500);
  for(const w of [main,aux]){
    assert.equal(w.last.themeMode,'light');
    assert.equal(w.last.accent,'mono');
  }
});
test('a window receives edits made during its initial media transfer',async t=>{
  const {windows,advance}=harness(t);
  await tick();
  const [main,aux]=windows;
  aux.live='';
  const evaluate=aux.evaluate.bind(aux);
  let changed=false;
  aux.evaluate=async code=>{
    if(!changed && code.startsWith('window.__codexPrismApplyHostState')){
      changed=true;
      main.handle(JSON.stringify({type:'patchConfig',patch:{accent:'iris'}}));
    }
    return evaluate(code);
  };
  await advance(2500);
  assert.equal(aux.last.accent,'iris');
});
test('auxiliary window can reopen after a failed connection',async t=>{
 const {windows,pipe,advance}=harness(t);
 await tick();
 windows[1].closed=true;
 const attach=pipe.attach;
 pipe.attach=async()=>{throw Error('window changed');};
 await advance(2500);
 pipe.attach=attach;
 await advance(2500);
 assert.equal(windows.length,3);
 assert.equal(windows[2].id,'detached');
 assert.equal(windows[2].states,1);
 assert.equal(windows[0].closed,false);
});
test('R6 ignores legacy caches and bridge requests without an active publisher',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{calls.push(url);throw Error('unexpected network');});
  const {windows,home,advance}=harness(t,{...offlineDaemon,...offline.compiler});
  await tick();
  for (const w of windows) {
    for(const action of ['check','install','rollback']){
      w.handle(JSON.stringify({type:'uiUpdate',access:offline.compiler.UPDATE_ACCESS,action,version:'1.0.0'}));
    }
  }
  await advance(2500);
  assert.deepEqual(calls,[]);
  assert.ok(windows.every(w=>w.update.phase==='bundled'));
  assert.equal(fs.existsSync(path.join(getPaths(home).root,'ui-r6-update.json')),false);
});
test('configured bridge ignores invalid senders, calls only the fixed feed and shares status',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{calls.push(url);return new Response(null,{status:404});});
  const {windows,advance,pipe}=harness(t,{...daemon,...feed.compiler});
  await tick();
  const [main,aux]=windows;
  const check=(w,props)=>w.handle(JSON.stringify({type:'uiUpdate',access:feed.compiler.UPDATE_ACCESS,action:'check',...props}));
  check(main,{access:'wrong'});
  check(aux,{url:'https://invalid.example'});
  assert.deepEqual(calls,[]);
  check(main);
  await tick();
  assert.deepEqual(calls,['https://api.github.com/repos/example/prism-test/releases/latest']);
  assert.equal(main.update.phase,'unpublished');
  assert.deepEqual(aux.update,main.update);
  pipe.pages=['main'];await advance(2500);
  check(aux);assert.equal(calls.length,1);
});

test('changing smart video keeps a dual-track stream in both windows until a real source change',async t=>{
  const {windows,advance}=harness(t);await tick();
  const count=new Map(windows.map(w=>[w,0]));
  for(const w of windows) {
    const original=w.evaluate.bind(w);
    w.evaluate=async(code,...args)=>{
      if(code.startsWith('window.__codexPrismIncomingMedia = []'))count.set(w,count.get(w)+1);
      return original(code,...args);
    };
  }
  const edit=patch=>windows[0].handle(JSON.stringify({type:'patchConfig',patch}));
  edit({smartVideo:true,wallpaper:{enabled:true,file:'@spectrum',scene:''}});
  await tick();assert.deepEqual([...count.values()],[1,1]);
  for(const smartVideo of [false,true,false]){
    edit({smartVideo});
    await tick();await advance(2500);
    assert.deepEqual([...count.values()],[1,1]);
    assert.equal(windows[1].last.smartVideo,smartVideo);
  }
  edit({wallpaper:{enabled:false}});await tick();
  edit({wallpaper:{enabled:true}});await tick();
  assert.deepEqual([...count.values()],[2,2]);
  edit({smartVideo:true});await tick();
  assert.deepEqual([...count.values()],[3,3]);
});
