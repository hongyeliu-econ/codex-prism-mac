/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Offline regression tests */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {compileRuntimeBundle} from '../src/runtime/bundle-compiler.mjs';
import {readConfig} from '../src/config/store.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
import {watch,WINDOW_STATUS} from '../src/daemon/daemon.mjs';
test('a later window keeps its own accent update during a slow theme broadcast', async t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'prism-window-race-'));
 t.mock.timers.enable({apis:['Date','setTimeout'],now:1000});
 const version=compileRuntimeBundle(readConfig(home)).version;
 const windows=[], stop=new AbortController();
 const pipe={async targets(){return ['A','B','C'].map(id=>({targetId:id,type:'page',url:'app://-/'+(id==='A'?'index':'detached-window')+'.html'}));},
 async attach(id,handle) {
   const session={id,handle,closed:false,live:'',states:[],
    async prepare(){},async bind(){},close(){this.closed=true;},
    patch(change){this.current={...this.current,...change};this.handle(JSON.stringify({type:'patchConfig',patch:change}));},
    async evaluate(code){
      if(code===WINDOW_STATUS)return this.live;
      if(code.startsWith('window.__codexPrismUpdateState?.('))return;
      if(code.includes('const VERSION =')){this.live=version;return;}
      if(code.startsWith('window.__codexPrismApplyHostState')){
       const obj=JSON.parse(code.slice(code.indexOf('(')+1,code.lastIndexOf(',')));
       this.states.push(obj);this.current=obj;
       if(this.stall)await this.stall.promise;
       return true;
      }
      throw Error('Unexpected evaluation');
    }};
   windows.push(session);return session;
 }};
 const done=watch(pipe,home,()=>{},stop.signal);
 t.after(async()=>{stop.abort();await done;fs.rmSync(home,{recursive:true,force:true})});
 await tick();
 const [a,b,c]=windows;
 const slow=b.stall=Promise.withResolvers();
 a.patch({themeMode:'light'});await tick();
 c.patch({accent:'mono'});await tick();
 assert.equal(readConfig(home).accent,'mono');
 b.stall=null;slow.resolve();await tick();await tick();
 const actual=windows.map(w=>[w.current.themeMode,w.current.accent].join(':'));
 c.patch({intensity:63});await tick();await tick();
 t.mock.timers.tick(2500);await tick();await tick();
 const after=windows.map(w=>[w.current.themeMode,w.current.accent,w.current.intensity].join(':'));
 assert.equal(readConfig(home).accent,'mono');
 assert.deepEqual(actual,['light:mono','light:mono','light:mono']);
 assert.deepEqual(after,['light:mono:63','light:mono:63','light:mono:63']);
});
