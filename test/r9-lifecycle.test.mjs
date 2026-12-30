/* Codex Prism R9 · Added 2026-12-30 · GPL-3.0-only · See NOTICE
 * Disposable homes, in-memory streams and fake children only. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import {appendLog,getPaths,readConfig,readLocalFile,readPreviews,reserveLaunch,
  saveWallpaperBuffer,updateConfigPatch} from '../src/config/store.mjs';
import {activeMediaKey,transferWallpaper} from '../src/daemon/wallpaper-media.mjs';
import {connect} from '../src/cdp/pipe.mjs';
import {watch} from '../src/daemon/daemon.mjs';

function tempHome(t){
  const dir=fs.mkdtempSync(join(fs.realpathSync(tmpdir()),'prism-r9-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('a concurrent Mac launch is declined and the same lock is reusable after cleanup',
  {skip:process.platform!=='darwin'},t=>{
    const dir=tempHome(t),release=reserveLaunch(dir);
    t.after(release);
    assert.throws(()=>reserveLaunch(dir),/正在启动/);
    release();
    const next=reserveLaunch(dir);
    try {
      release();
      assert.throws(()=>reserveLaunch(dir),/正在启动/);
      const st=fs.statSync(join(getPaths(dir).root,'launch.lock'));
      assert.equal(st.size,0);
      assert.equal(st.mode&0o077,0);
    } finally {next();}
  });

test('private files reject aliases, linked imports and unsafe previews without blocking other settings',async t=>{
  const dir=tempHome(t);
  const saved=saveWallpaperBuffer({buffer:Buffer.of(1,2,3),name:'sample',mime:'image/png'},dir);
  const {configFile,logFile}=getPaths(dir);
  const foreign=join(dir,'unrelated');
  fs.writeFileSync(foreign,'preserve');
  fs.linkSync(foreign,logFile);
  appendLog('ignored',dir);
  assert.equal(fs.readFileSync(foreign,'utf8'),'preserve');
  fs.symlinkSync(foreign,saved.target+'.preview');
  assert.deepEqual(Object.keys(readPreviews(saved.config.wallpaper,dir)),[]);
  fs.linkSync(saved.target,join(dir,'alias'));
  assert.equal(activeMediaKey(saved.config,dir),'');
  const calls=[];
  assert.equal(await transferWallpaper({async evaluate(cmd){calls.push(cmd);}},saved.config,dir),false);
  assert.ok(calls.every(x=>!x.includes('.push(')));
  fs.renameSync(configFile,configFile+'.old');
  fs.symlinkSync(foreign,configFile);
  assert.throws(()=>updateConfigPatch({enabled:false},dir));
  assert.equal(fs.readFileSync(foreign,'utf8'),'preserve');
  assert.ok(fs.lstatSync(configFile).isSymbolicLink());
});

test('a bounded settings read tolerates short reads but rejects changes and oversized files before edits',t=>{
  const dir=tempHome(t);
  readConfig(dir);
  const {configFile,root}=getPaths(dir);
  const original=fs.readFileSync(configFile);
  const read=fs.readSync;
  let change=false;
  t.mock.method(fs,'readSync',function(fd,b,start,len,at) {
    const n=read(fd,b,start,Math.min(87,len),at);
    if(change && at===0) fs.appendFileSync(configFile,' ');
    return n;
  });
  assert.deepEqual(readLocalFile(configFile,original.length),original);
  change=true;
  assert.throws(()=>updateConfigPatch({intensity:3},dir),/changed during read/);
  assert.equal(fs.statSync(configFile).size,original.length+1);
  fs.truncateSync(configFile,1024*1024+1);
  assert.throws(()=>updateConfigPatch({intensity:4},dir),/size limit/);
  assert.equal(fs.statSync(configFile).size,1024*1024+1);
  assert.ok(!fs.readdirSync(root).some(n=>n.includes('.invalid-')));
});

function client(){
  const child=new EventEmitter(),input=new PassThrough(),output=new PassThrough();
  child.stdio=[null,null,null,input,output];
  return {child,input,output,pipe:connect(child)};
}
test('closing either end wakes the daemon, drops pending calls and releases the peer stream',async t=>{
  const dir=tempHome(t);
  const {child,input,output,pipe}=client();
  const pending=pipe.targets();
  output.write('{"id":');
  output.destroy();
  await assert.rejects(pending,/关闭/);
  assert.ok(pipe.closed && pipe.signal.aborted && input.destroyed);
  assert.equal(child.listenerCount('exit'),0);
  assert.equal(output.listenerCount('data'),0);
  pipe.close();

  const second=client(),stop=new AbortController();
  t.mock.timers.enable({apis:['setTimeout']});
  const done=watch(second.pipe,dir,()=>assert.fail(),stop.signal);
  second.output.write('{"id":1,"result":{"targetInfos":[]}}\0');
  await new Promise(resolve=>setImmediate(resolve));
  second.input.destroy();
  await done; // The 500 ms poll timer is deliberately never advanced.
  assert.ok(second.output.destroyed);
  assert.ok(!stop.signal.aborted);
});
