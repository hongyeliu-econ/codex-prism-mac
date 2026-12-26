/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {inputs,stage} from '../mac/stage.mjs';
import {testChannel} from './channel.mjs';
import {ACTIVE_PROJECT,PROJECT} from '../src/updates/channel.mjs';
import {compileRuntimeBundle,readUpdateFiles,UI_PARTS} from '../src/runtime/bundle-compiler.mjs';
import {createUpdater} from '../src/updates/service.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const offline=await testChannel({project:'',withKey:false});
const noPin=await testChannel({withKey:false});
const dir=t=>{
  const home=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'prism-edition-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  return home;
};

test('upstream notices and license remain intact',()=>{
  const published=(name,limit)=>createHash('sha256').update(fs.readFileSync(path.join(root,name)).subarray(0,limit)).digest('hex');
  assert.equal(published('LICENSE'),'ebdc0e5b7005f8b7597d69cdbf3d11a57d7c8b8fce39236e62e8b90882f4875c');
  assert.equal(published('THIRD_PARTY_NOTICES.md'),'3c6bb79380b0a1d0e86516c6aefec075f5f187faef8e9100c12d1e6224ea25e5');
  assert.equal(published('NOTICE',12364),'993eb64d7b01c4d1de45f2ca19d1b8fe25bea52458fbb1dcc9e2ffc1a7d9c644');
  assert.match(fs.readFileSync(path.join(root,'NOTICE'),'utf8'),/R6.*2026-12-26/);
});

test('no donation asset or payment component in the app or an update',()=>{
  const {script}=compileRuntimeBundle();
  assert.doesNotMatch(script,/macSupport|support-codes|alipay|wechat|支持 Mac 版开发|赞助|project-star/i);
  const parts=readUpdateFiles();
  assert.deepEqual(Object.keys(parts),UI_PARTS);
  for(const file of UI_PARTS){
    assert.equal(parts[file],fs.readFileSync(path.join(root,'src/runtime',file),'utf8'));
  }
  for (const name of inputs) assert.doesNotMatch(name,/support[-/]|\.key$|\.p12$|config\.json$|\.log$/);
});

test('missing project or pin stays offline and never reads or replaces either UI cache',async t=>{
  for(const mock of [offline,noPin]){
    const home=dir(t), data=path.join(home,'.codex-prism');
    fs.mkdirSync(data);
    const files=['ui-update.json','ui-r6-update.json'].map(f=>path.join(data,f));
    for(const p of files)fs.writeFileSync(p,'leave untouched');
    const service=await mock.load('updates/service');
    const transport=await mock.load('updates/github');
    let count=0;
    const request=async()=>{count++;throw Error('unexpected request')};
    const instance=service.createUpdater({homeDir:home,request});
    for(const action of ['check','install','rollback'])await instance.command({}, {action});
    assert.equal(instance.state().phase,'bundled');
    assert.equal(instance.ui,null);
    assert.equal(instance.pending,false);
    await assert.rejects(transport.latest(request),/No release channel/);
    await assert.rejects(transport.download({id:1,size:10},request),/No release channel/);
    assert.equal(count,0);
    for(const p of files)assert.equal(fs.readFileSync(p,'utf8'),'leave untouched');
  }
});

test('the actual edition ignores the upstream cache and only checks its pinned feed on demand',async t=>{
  const home=dir(t), data=path.join(home,'.codex-prism');
  fs.mkdirSync(data);
  const old=path.join(data,'ui-update.json');
  fs.writeFileSync(old,'legacy');
  const calls=[];
  const service=createUpdater({homeDir:home,request:async url=>{calls.push(url);return new Response(null,{status:404})}});
  assert.deepEqual(calls,[]);
  assert.equal(ACTIVE_PROJECT,PROJECT);
  assert.equal(service.state().phase,PROJECT?'idle':'bundled');
  await service.command({}, {action:'check',url:'https://example.invalid'});
  assert.deepEqual(calls,PROJECT?['https://api.github.com/repos/'+PROJECT+'/releases/latest']:[]);
  assert.equal(fs.readFileSync(old,'utf8'),'legacy');
  assert.equal(service.ui,null);
  assert.equal(service.state().phase,PROJECT?'unpublished':'bundled');
});

test('the application staging list is explicit, includes notices and matches source bytes',t=>{
  const app=path.join(dir(t),'Prism');
  stage(app);
  assert.throws(()=>stage(app),/new staging directory/);
  for (const name of ['LICENSE','NOTICE','THIRD_PARTY_NOTICES.md','mac/Launcher.swift','mac/build.sh'])assert(inputs.includes(name));
  for (const name of inputs){
    assert(!name.startsWith('/') && !name.split('/').includes('..'));
    assert.deepEqual(fs.readFileSync(path.join(app,name)),fs.readFileSync(path.join(root,name)));
  }
  assert.equal(fs.existsSync(path.join(app,'src/updates/publisher.pub')),!!PROJECT);
  const files=fs.readdirSync(app,{recursive:true}).filter(f=>fs.statSync(path.join(app,f)).isFile());
  assert.deepEqual(files.sort(),[...inputs].sort());
});
