/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE */
import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,frames,hostPatch} from './r7-harness.mjs';

const split=html.replace('<main data-app-shell-main-surface>','<main data-app-shell-main-surface style="margin-right:350px">')
  .replace('<div data-composer-surface-variant','<div id="primary" data-composer-surface-variant')
  .replace('</main>',`</main><section data-work-side-chat="true" style="position:fixed;right:0;width:342px;bottom:15px">
    <div id="side" data-composer-surface-variant="default">
      <div data-composer-input-layout><div class="ProseMirror" contenteditable="true"><p>Side</p></div></div>
    </div>
  </section>`);
const settings={intensity:70,liquidGlass:true,motionLevel:'ultra',themeMode:'dark',mascot:{enabled:false},
  wallpaper:{enabled:true,scene:'aurora',blur:4}};
async function tune(p,values){
  await p.evaluate(values=>{
    for(const [key,value] of Object.entries(values)){
      const name='codex-prism:tuning-v1:'+key;
      if(value==null)localStorage.removeItem(name);else localStorage.setItem(name,String(value));
      dispatchEvent(new StorageEvent('storage',{key:name,storageArea:localStorage,newValue:localStorage.getItem(name)}));
    }
  },values);
  await frames(p,5);
}
async function point(p,id,dy=4){
  const r=await p.locator(id).boundingBox();
  await p.mouse.move(r.x+r.width/2,r.y+dy);
  await frames(p,5);
}
const state=(p,id)=>p.locator(id).evaluate(box=>{
  const cv=box.querySelector('.cp-prism-rim-cv'),light=box.querySelector('.cp-glass-light');
  const data=cv.width && cv.height ? cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data : [];
  let alpha=0,brightness=0;
  for(let i=0;i<data.length;i+=4){
    alpha+=data[i+3];
    brightness+=(data[i]+data[i+1]+data[i+2])*data[i+3];
  }
  return {alpha,brightness,hot:+light.style.getPropertyValue('--cp-hot'),
    range:+light.style.getPropertyValue('--cp-rim-range')||1};
});

test('rim exposure, reach and intensity are independent and keep the wallpaper and glass intact',async t=>{
  const p=await fixture(t,settings,split);
  await point(p,'#primary');
  const base=await state(p,'#primary');
  assert.ok(base.alpha>0 && base.hot===1);
  await p.evaluate(()=>{
    window.oldMedia=document.querySelector('#codex-prism-wallpaper-layer img');
    window.oldLens=document.querySelector('#codex-prism-lens-defs');
    window.oldCanvas=document.querySelector('#primary .cp-prism-rim-cv');
  });
  await tune(p,{rimLight:50});
  const dim=await state(p,'#primary');
  assert.ok(dim.brightness<base.brightness*.7);
  assert.equal(dim.alpha,base.alpha);
  await tune(p,{rimLight:null,rimStrength:50});
  const soft=await state(p,'#primary');
  assert.ok(soft.alpha<base.alpha*.8 && soft.hot===.5);
  await tune(p,{rimStrength:null,rimRange:50});
  const narrow=await state(p,'#primary');
  assert.ok(narrow.alpha<base.alpha && narrow.hot===1 && narrow.range===.5);
  await tune(p,{rimRange:180});
  assert.ok((await state(p,'#primary')).alpha>base.alpha);
  await point(p,'#primary',-380);
  assert.ok((await state(p,'#primary')).alpha>0);
  await tune(p,{rimRange:null});
  assert.equal((await state(p,'#primary')).alpha,0);
  await point(p,'#primary');
  assert.deepEqual(await state(p,'#primary'),base);
  assert.ok(await p.evaluate(()=>oldMedia?.isConnected && oldLens?.isConnected && oldCanvas.isConnected));
  await p.evaluate(()=>{
    const old=document.querySelector('main'),fresh=old.cloneNode(true);
    window.oldMap=oldLens.querySelector('feImage');
    fresh.querySelector('#primary').id='fresh';
    fresh.querySelectorAll('.cp-glass-light,.cp-prism-rim-cv,.cp-atmosphere').forEach(n=>n.remove());
    old.after(fresh);old.hidden=true;
    old.dataset.appShellActivePage='false';fresh.dataset.appShellActivePage='true';
  });
  // A cloned surface already copied the lens attribute. Wait for the new
  // highlight itself so the deferred conversation switch has completed.
  await p.waitForSelector('#fresh[data-cp-glass="lens"] > .cp-glass-light',{state:'attached'});
  assert.ok(await p.evaluate(()=>oldMap.isConnected && oldLens.isConnected));
  assert.equal(await p.locator('#primary[data-cp-glass],#primary .cp-glass-light').count(),0);
  assert.equal(await p.locator('#codex-prism-lens-defs').count(),1);
});

test('a shared slider adjusts only the lit pane and never revives disabled motion',async t=>{
  const cfg={...settings,themeMode:'light',wallpaper:{enabled:false}};
  const p=await fixture(t,cfg,split,{deviceScaleFactor:2});
  await point(p,'#side');
  const base=await state(p,'#side');
  await tune(p,{rimLight:145});
  assert.ok((await state(p,'#side')).brightness>base.brightness);
  assert.equal((await state(p,'#primary')).alpha,0);
  await tune(p,{rimStrength:0});
  const off=await state(p,'#side');
  assert.equal(off.alpha+off.hot,0);
  await point(p,'#primary');
  assert.equal((await state(p,'#primary')).hot,0);
  await tune(p,{rimStrength:150});
  assert.ok((await state(p,'#primary')).alpha>0);
  assert.equal((await state(p,'#side')).alpha,0);
  await hostPatch(p,{...cfg,performanceMode:true});
  await tune(p,{rimRange:180});
  assert.equal(await p.locator('.cp-prism-rim-cv,.cp-glass-light').count(),0);
  await hostPatch(p,{...cfg,motionLevel:'off'});
  await tune(p,{rimLight:100});
  assert.equal(await p.locator('.cp-prism-rim-cv').count(),0);
  await p.evaluate(()=>window.__codexPrismDispose());
  await tune(p,{rimStrength:100});
  assert.equal(await p.locator('.cp-prism-rim-cv,.cp-glass-light').count(),0);
});
