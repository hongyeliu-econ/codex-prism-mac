/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,frames,hostPatch} from './r7-harness.mjs';

const sample=html.replace('<div data-app-shell-fade',`<article data-turn-transcript>
  <div data-user-message-bubble id="user">Question</div>
  <div data-markdown-text-style="assistant-message">
    <p id="body">正文 <strong id="strong">强调</strong> <code id="inline">id</code></p>
    <section data-markdown-copy="code-block" data-code-block>
      <div data-code-block-source><code id="source"><span id="token" style="color:rgb(122,32,52)">const</span> n = 7</code></div>
      <div data-code-block-preview><pre><code id="preview">Example</code></pre></div>
    </section>
  </div>
  <div data-work-side-chat="true"><div data-dil-response><p data-d-component="text" id="side">Side</p>
    <div data-dil-visual-slot><p id="vis">Embedded tool</p></div>
  </div></div>
  <pre><code id="secondary">x</code></pre>
</article><div data-app-shell-fade`).replace('<p><br></p>','<p id="input"><br></p>');
const settings={language:'en',motionLevel:'smooth',mascot:{enabled:false},wallpaper:{enabled:false}};
const pref='codex-prism:tuning-v1:';
const control=(p,id)=>p.locator('[data-focus="'+id+'"]');
const change=(p,id,value)=>control(p,id).evaluate((el,v)=>{
  el.value=v;
  el.dispatchEvent(new Event('input',{bubbles:true}));
  el.dispatchEvent(new Event('change',{bubbles:true}));
},String(value));
const read=p=>p.evaluate(()=>Object.fromEntries(['body','user','side','strong','inline','vis','input','preview',
  'source','secondary','token'].map(id=>{
    const s=getComputedStyle(document.getElementById(id));
    return [id,{size:s.fontSize,leading:s.lineHeight,weight:s.fontWeight,family:s.fontFamily,color:s.color}];
  })));
async function dock(p,id='appearance'){
  await p.keyboard.press('Alt+Shift+p');
  await p.locator('[data-tab="'+id+'"]').click();
}
test('message typography and code blocks are independent and reset to the original host styles',async t=>{
  const p=await fixture(t,{...settings,enabled:false},sample);
  const native=await read(p);
  await hostPatch(p,settings);
  const original=await read(p);
  await p.evaluate(()=>{window.calls=[];window.__codexPrismHostCall=raw=>calls.push(JSON.parse(raw).type);});
  await dock(p);
  await change(p,'bodySize',18);await change(p,'bodyWeight',500);await change(p,'bodyLeading',175);
  const current=await read(p);
  for(const key of ['body','user','side']){
    assert.equal(current[key].size,'18px',key);
    assert.equal(current[key].weight,'500',key);
    assert.equal(current[key].leading,'31.5px',key);
  }
  assert(+current.strong.weight>+current.body.weight);
  for(const key of ['input','vis','source','preview','secondary'])assert.deepEqual(current[key],original[key],key);
  await control(p,'reading/block').click();
  await control(p,'blockFont/Menlo').click();
  await change(p,'blockSize',16);await change(p,'blockLeading',155);
  const code=await read(p);
  for(const key of ['source','secondary']){
    assert.match(code[key].family,/Menlo/);assert.equal(code[key].size,'16px');assert.equal(code[key].leading,'24.8px');
  }
  for(const key of ['inline','preview','body','user','side','input','vis'])assert.deepEqual(code[key],current[key],key);
  assert.equal(code.token.color,original.token.color);
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),pref+'bodySize'),'18');
  await hostPatch(p,{...settings,enabled:false});
  assert.deepEqual(await read(p),native);
  await hostPatch(p,settings);
  assert.deepEqual(await read(p),code);
  await control(p,'type-reset').click();
  assert.deepEqual(await read(p),current);
  await control(p,'reading/body').click();await control(p,'type-reset').click();
  assert.deepEqual(await read(p),original);
  assert.deepEqual(await p.evaluate(()=>calls.filter(k=>k==='patchConfig')),[]);
});
test('invalid tuning is ignored, lighting zero survives re-render, and presets and storage changes stay local',async t=>{
  const p=await fixture(t,settings,sample,{storage:{[pref+'rimRange']:'900',[pref+'rimLight']:'NaN',
    [pref+'blockFont']:'var(--malformed)',[pref+'bodySize']:'43px'}});
  await dock(p,'motion');
  for(const key of ['rimRange','rimLight'])assert.equal(await control(p,key).inputValue(),'100');
  await change(p,'rimStrength',0);
  assert.equal(await control(p,'rimStrength').inputValue(),'0');
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),pref+'rimStrength'),'0');
  await control(p,'rim-preset/vivid').click();await frames(p,2);
  assert.equal(await control(p,'rimRange').inputValue(),'130');
  await control(p,'rim-reset').click();
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),pref+'rimStrength'),null);
  await p.evaluate(k=>{localStorage.setItem(k,'18');dispatchEvent(new StorageEvent('storage',{key:k,storageArea:localStorage}));},pref+'bodySize');
  assert.equal((await read(p)).side.size,'18px');
  await p.evaluate(()=>window.__codexPrismDispose());
  assert.equal(await p.evaluate(()=>document.documentElement.style.getPropertyValue('--codex-prism-bodySize')),'');
});
