/* Codex Prism R10 · Modified 2026-12-31 · GPL-3.0-only · See NOTICE */
/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
/* Codex Prism R8 · Modified 2026-12-28 · GPL-3.0-only · See NOTICE */
/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {inputs,stage} from '../mac/stage.mjs';
import {testChannel} from './channel.mjs';
import {ACTIVE_PROJECT,PROJECT} from '../src/updates/channel.mjs';
import {compileRuntimeBundle,readUpdateFiles,UI_PARTS,UI_SOURCE_FILES} from '../src/runtime/bundle-compiler.mjs';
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
  assert.equal(published('NOTICE',13884),'f5897166141416efc4fc8742582b08e269508ddb34a042fc3b3e7dedff5f33fa');
  assert.match(fs.readFileSync(path.join(root,'NOTICE'),'utf8'),/R7.*2026-12-27/);
  assert.equal(published('NOTICE',15697),'59c6ae2a950981b66d0110f363870fde4d29d533d16cb876fc771f4e3e13138e');
  assert.match(fs.readFileSync(path.join(root,'NOTICE'),'utf8'),/R8.*2026-12-28/);
  assert.equal(published('NOTICE',16531),'3221ae85fcce9f01c3c364cdef5ff927c36d563312eb038d645142ab07dfccf6');
  assert.match(fs.readFileSync(path.join(root,'NOTICE'),'utf8'),/R9.*2026-12-30/);
  assert.equal(published('NOTICE',17758),'79c823d400f17f0375c53c3e662d534a193f7e22df984ec75ecbaa0bf9f89c25');
  assert.match(fs.readFileSync(path.join(root,'NOTICE'),'utf8'),/R10.*2026-12-31/);
});

test('no donation asset or payment component in the app or an update',()=>{
  const {script}=compileRuntimeBundle();
  assert.doesNotMatch(script,/macSupport|support-codes|alipay|wechat|支持 Mac 版开发|赞助|project-star/i);
  const parts=readUpdateFiles();
  assert.deepEqual(Object.keys(parts),UI_PARTS);
  assert.equal(UI_PARTS.length,30);
  const raw=file=>fs.readFileSync(path.join(root,'src/runtime',file),'utf8');
  const extras={
    'composer-controls.js':['usage-calendar.js','quota.js','model-usage.js','locate.js'],
    'composer-controls.css':['usage-calendar.css','model-usage.css','locate.css'],
    'dock-views.js':['view-tuning.js','pet-gallery.js'],
    'dock.css':['dock-tuning.css','pet-gallery.css','quota.css'],
    'theme-styles.css':['typography.css','surface-polish.css'],
  };
  assert.deepEqual(UI_SOURCE_FILES,[...UI_PARTS,...Object.values(extras).flat()]);
  for(const file of UI_PARTS){
    const expected=[file,...(extras[file]||[])].map(raw).join(file.endsWith('.js')?'\n;\n':'\n');
    assert.equal(parts[file],expected);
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

test('the application staging list is explicit and its assembled UI matches both source and transport',async t=>{
  const app=path.join(dir(t),'Prism');
  stage(app);
  assert.throws(()=>stage(app),/new staging directory/);
  for (const name of ['LICENSE','NOTICE','THIRD_PARTY_NOTICES.md','mac/Launcher.swift','mac/build.sh'])assert(inputs.includes(name));
  const parts=readUpdateFiles();
  for (const name of inputs){
    assert(!name.startsWith('/') && !name.split('/').includes('..'));
    const id=name.startsWith('src/runtime/') && name.slice('src/runtime/'.length);
    const expected=id && Object.hasOwn(parts,id)?Buffer.from(parts[id]):fs.readFileSync(path.join(root,name));
    assert.deepEqual(fs.readFileSync(path.join(app,name)),expected);
  }
  const local=await import(pathToFileURL(path.join(app,'src/runtime/bundle-compiler.mjs')));
  assert.deepEqual(local.UI_SOURCE_FILES,UI_PARTS);
  assert.deepEqual(local.readUpdateFiles(),parts);
  assert.equal(local.compileRuntimeBundle().version,compileRuntimeBundle().version);
  assert.equal(fs.existsSync(path.join(app,'src/updates/publisher.pub')),!!PROJECT);
  const files=fs.readdirSync(app,{recursive:true}).filter(f=>fs.statSync(path.join(app,f)).isFile());
  assert.deepEqual(files.sort(),[...inputs].sort());
});

test('a checkout missing any or all feature modules fails before publishing a partial UI',async t=>{
  const sample=dir(t);
  const src=path.join(sample,'src');
  fs.cpSync(path.join(root,'src'),src,{recursive:true});
  fs.copyFileSync(path.join(root,'package.json'),path.join(sample,'package.json'));
  const file=name=>path.join(src,'runtime',name);
  const compiler=pathToFileURL(file('bundle-compiler.mjs')).href;
  for (const ext of ['js','css']) {
    const name=file('model-usage.'+ext), original=fs.readFileSync(name);
    fs.writeFileSync(name,'');
    const truncated=await import(compiler+'?models-'+ext);
    assert.throws(()=>truncated.readUpdateFiles(),/Incomplete model usage sources/);
    fs.writeFileSync(name,original);
  }
  for (const ext of ['js','css']) {
    const name=file('locate.'+ext), original=fs.readFileSync(name);
    fs.writeFileSync(name,'');
    const truncated=await import(compiler+'?locate-'+ext);
    assert.throws(()=>truncated.readUpdateFiles(),/Incomplete locator sources/);
    fs.writeFileSync(name,original);
  }
  fs.writeFileSync(file('quota.js'),'');
  const empty=await import(compiler+'?empty');
  assert.throws(()=>empty.readUpdateFiles(),/Incomplete quota sources/);
  fs.unlinkSync(file('usage-calendar.css'));
  await assert.rejects(import(compiler+'?one'),/Missing renderer module: usage-calendar.css/);
  for(const n of UI_SOURCE_FILES.slice(UI_PARTS.length))if(n!=='usage-calendar.css')fs.unlinkSync(file(n));
  const both=await import(compiler+'?both');
  assert.throws(()=>both.readUpdateFiles(),/Incomplete calendar sources/);
  assert.throws(()=>both.compileRuntimeBundle(),/Incomplete calendar sources/);
});

test('an app can only ship the pinned public key in canonical form',async t=>{
  if(!ACTIVE_PROJECT)return;
  const checkout=path.join(dir(t),'checkout');
  for(const file of new Set([...inputs,...UI_SOURCE_FILES.map(x=>'src/runtime/'+x)])){
    const target=path.join(checkout,file);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(path.join(root,file),target);
  }
  fs.appendFileSync(path.join(checkout,'src/updates/publisher.pub'),'extra data\n');
  const build=await import(pathToFileURL(path.join(checkout,'mac/stage.mjs')));
  const destination=path.join(checkout,'stage');
  assert.throws(()=>build.stage(destination),/canonical public key/);
  assert.equal(fs.existsSync(destination),false);
});
