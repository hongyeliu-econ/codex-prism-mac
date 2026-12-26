/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Synthetic imports in a temporary home. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {readPreviews,saveWallpaperBuffer} from '../src/config/store.mjs';
import {MAX_VIDEO_BYTES} from '../src/config/schema.mjs';
import {activeMediaKey,transferWallpaper} from '../src/daemon/wallpaper-media.mjs';

function fixture(t) {
  const home=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'prism-stream-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const buffer=Buffer.alloc(300007);
  for(let i=0;i<buffer.length;i++)buffer[i]=i%251;
  const {config,target}=saveWallpaperBuffer({buffer,name:'demo.mp4',mime:'video/mp4'},home);
  return {home,config,target,buffer};
}

test('imports reach a window intact in bounded reads and close on an interrupted transfer',async t=>{
  const {home,config,buffer}=fixture(t);
  assert(activeMediaKey(config,home));
  const chunks=[],reads=[];
  let closed=0;
  const {readSync,closeSync}=fs;
  t.mock.method(fs,'readSync',function(fd,buf,offset,length,position){
    reads.push(length);
    return readSync(fd,buf,offset,length,position);
  });
  t.mock.method(fs,'closeSync',function(fd){closed++;return closeSync(fd);});
  const window={async evaluate(code){
    const match=code.match(/\.push\("([^"]+)"\)/);
    if(match)chunks.push(Buffer.from(match[1],'base64'));
  }};
  await transferWallpaper(window,config,home);
  assert.deepEqual(reads,[150000,150000,7]);
  assert.deepEqual(Buffer.concat(chunks),buffer);
  assert.equal(closed,1);
  await assert.rejects(transferWallpaper({async evaluate(code){
    if(code.includes('.push('))throw Error('closed');
  }},config,home),/closed/);
  assert.equal(closed,2);
  assert.equal(reads.length,4);
});

test('replaced and unavailable wallpaper files do not prevent mounting the dock',t=>{
  const {home,config,target}=fixture(t);
  fs.mkdirSync(target+'.preview');
  assert.deepEqual(Object.keys(readPreviews(config.wallpaper,home)),[]);
  fs.truncateSync(target,MAX_VIDEO_BYTES+1);
  assert.equal(activeMediaKey(config,home),'');
  fs.truncateSync(target,0);
  assert.equal(activeMediaKey(config,home),'');
});

test('an unreadable or disappearing file cannot leave half a wallpaper in a new window',async t=>{
  const {config,home,target}=fixture(t);
  let received=[];
  const session={async evaluate(code){
    if(code.includes(' = []'))received=[];
    if(code.includes('.push(')){
      received.push(code);
      fs.truncateSync(target,0);
    }
  }};
  assert.equal(await transferWallpaper(session,config,home),false);
  assert.deepEqual(received,[]);
  fs.renameSync(target,target+'.moved');
  assert.equal(await transferWallpaper(session,config,home),false);
  assert.deepEqual(received,[]);
  assert.equal(activeMediaKey(config,home),'');
});

test('short disk reads preserve chunk boundaries for both current and legacy renderers',async t=>{
  const {home,config,buffer}=fixture(t);
  const read=fs.readSync,parts=[];
  t.mock.method(fs,'readSync',(fd,b,o,n,p)=>read(fd,b,o,Math.min(n,32767),p));
  const result=await transferWallpaper({async evaluate(code){
    const hit=code.match(/\.push\("([^"]+)"\)/);
    if(hit)parts.push(hit[1]);
  }},config,home);
  assert.equal(result,true);
  assert.deepEqual(parts.map(s=>s.length),[200000,200000,12]);
  assert.deepEqual(Buffer.from(parts.join(''),'base64'),buffer);
  assert.deepEqual(Buffer.concat(parts.map(s=>Buffer.from(s,'base64'))),buffer);
});
