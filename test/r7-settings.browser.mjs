/* Codex Prism R7 · Added 2026-12-27 · GPL-3.0-only · See NOTICE
 * Synthetic native settings surfaces. No client scripts or account data. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,hostPatch,frames} from './r7-harness.mjs';

const settings={language:'zh-CN',motionLevel:'off',mascot:{enabled:false},themeMode:'dark',
  darkPalette:'obsidian',lightPreset:'crystal',wallpaper:{enabled:true,scene:'aurora',dim:0,blur:0,convOverlay:0}};
const native=`<style>
  .settings-dialog-backdrop{background-color:#0003;backdrop-filter:blur(3px)}
  .settings-dialog{background-color:#16171a;position:fixed;inset:70px 12%;z-index:50;display:flex}
  .settings-dialog-sidebar{background-color:#191b20;flex:0 0 24%}
  .settings-dialog-content,.surface,[class~="electron:bg-surface"]{background-color:#16171a;flex:1}
  .settings-dialog-content{padding:24px}
  .settings-dialog-content .note{color:var(--color-text-secondary)}
  .settings-dialog-content button{color:white;background:#004ab2}
  .settings-dialog-content input{background-color:white;color:#121212}
  .settings-dialog-content .card{background-color:#34323c}
  .native{background-color:#373939}
  </style><div class="settings-dialog-backdrop" id="shade"></div>
  <section class="settings-dialog" role="dialog" aria-label="Settings" id="prefs">
    <div class="sidebar settings-dialog-sidebar" id="nav">Settings</div>
    <div data-settings-panel="true" style="flex:1">
      <div class="settings-dialog-content h-full flex-col electron:bg-surface" id="sheet">
        <h1>General</h1><p class="note">Description</p><input id="entry" aria-label="Name">
        <button id="save">Save</button><div id="card" class="card">Card</div>
        <div id="nested" role="alertdialog" class="surface">Confirmation</div>
      </div>
    </div>
    <div class="h-full flex-col electron:bg-surface" data-settings-search-root="true" id="profile" hidden>
      <div data-profile-scroll="true"></div>
    </div>
  </section><div id="normal" class="native" role="dialog">Other modal</div>`;
const routed=`<section data-settings-panel="true">
  <div id="route" class="flex h-full min-h-0 flex-col electron:overflow-hidden electron:bg-surface">
    <div class="surface" id="footer">Footer</div>
    <div role="dialog"><div class="h-full flex-col electron:bg-surface" id="inner">Nested</div></div>
    <div data-settings-panel="general"><div class="h-full flex-col electron:bg-surface" id="child">Embedded page</div></div>
  </div>
</section><div id="other" class="flex h-full flex-col electron:bg-surface">Other page</div>`;
const demo=html.replace('</main>',routed+'</main>').replace('</html>',native+'</html>');
const sample=p=>p.evaluate(()=>{
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  const rgba=(id,attr='backgroundColor')=>{
    const style=getComputedStyle(document.getElementById(id));
    ctx.clearRect(0,0,1,1);ctx.fillStyle=style[attr];ctx.fillRect(0,0,1,1);
    return [...ctx.getImageData(0,0,1,1).data];
  };
  const rgbaList=['prefs','nav','sheet','profile','shade','entry','card','save','normal','nested','route','inner','footer','other','child'];
  return {...Object.fromEntries(rgbaList.map(id=>[id,rgba(id)])),ink:rgba('prefs','color')};
});
const controls=['shade','entry','card','save','normal','nested','inner','footer','other','child'];

test('desktop settings use one tinted sheet, retain controls and reuse the sole wallpaper',async t=>{
  const p=await fixture(t,{...settings,wallpaper:{enabled:false}},demo);
  const base=await sample(p);
  await hostPatch(p,settings);
  await p.waitForSelector('#codex-prism-wallpaper-layer .cp-wp-media');
  await p.evaluate(()=>{window.initialWallpaper=document.querySelector('.cp-wp-media');});
  for(const themeMode of ['dark','light']){
    await hostPatch(p,{...settings,themeMode});
    await frames(p,4);
    const actual=await sample(p);
    for(const id of controls)assert.deepEqual(actual[id],base[id],id);
    assert.ok(actual.prefs[3]>=180 && actual.prefs[3]<=215,JSON.stringify(actual));
    assert.ok(actual.nav[3]>0 && actual.nav[3]<150);
    assert.equal(actual.sheet[3],0);
    assert.equal(actual.profile[3],0);
    assert.deepEqual(actual.route,actual.prefs);
    assert.equal(actual.ink[0]>actual.prefs[0],themeMode==='dark');
    assert.equal(await p.evaluate(()=>document.querySelectorAll('.cp-wp-media').length===1 &&
      document.querySelector('.cp-wp-media')===initialWallpaper),true);
  }
  await p.locator('#entry').fill('Local');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'save');
  await p.evaluate(()=>document.querySelector('#save').addEventListener('click',()=>window.saved=true));
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(()=>window.saved),true);
  assert.equal(await p.locator('#entry').inputValue(),'Local');
  assert.equal(await p.locator('.settings-dialog :is(.cp-atmosphere,.cp-prism-rim-cv,#codex-prism-mascot-host,.cp-usage)').count(),0);
});

test('opaque native settings children stay legible across opposite host and Prism palettes',async t=>{
  const styles=`<style>
    html[data-theme="light"] .settings-dialog-content .card{background-color:#fff}
    html[data-theme="light"] :is(.surface,[class~="electron:bg-surface"]){background-color:#f5f6fa}
    .settings-dialog [data-neutral] {background:var(--color-surface);color:var(--color-text)}
    .settings-dialog [data-neutral] small{color:var(--color-text-secondary)}
    .settings-dialog [data-danger]{background:#8d1010;color:#fff}
  </style>`;
  const p=await fixture(t,settings,demo.replace('<h1>General',styles+`
    <section data-neutral id="neutral">System<small id="neutral-note">Description</small></section>
    <button id="danger" data-danger>Delete</button><h1>General`));
  for(const host of ['dark','light'])for(const themeMode of ['dark','light']){
    await p.evaluate(host=>document.documentElement.dataset.theme=host,host);
    await hostPatch(p,{...settings,themeMode});
    await frames(p,3);
    const checks=await p.evaluate(()=>{
      const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      const luminance=color=>{
        ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
        const [r,g,b,a]=[...ctx.getImageData(0,0,1,1).data].map(c=>c/255);
        if(a!==1)throw Error('Expected an opaque settings control. '+color);
        const y=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
        return .2126*y(r)+.7152*y(g)+.0722*y(b);
      };
      const targets=['entry','save','danger','card','nested','inner','footer','child','neutral','neutral-note'];
      return targets.map(id=>{
        const el=document.getElementById(id);
        const fg=getComputedStyle(el).color;
        const bg=getComputedStyle(id==='neutral-note'?el.parentElement:el).backgroundColor;
        const a=luminance(fg),b=luminance(bg);
        return {id,fg,bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
      });
    });
    for(const result of checks)assert.ok(result.ratio>=4.5,JSON.stringify({host,themeMode,result}));
    assert.deepEqual(checks.slice(0,3).map(r=>r.bg),['rgb(255, 255, 255)','rgb(0, 74, 178)','rgb(141, 16, 16)']);
  }
});

test('settings restore native materials when disabled, in host colors, for accessibility and on teardown',async t=>{
  const p=await fixture(t,{...settings,enabled:false},demo);
  const base=await sample(p);
  const original=async()=>{
    await frames(p,3);
    const actual=await sample(p);
    for(const k of ['prefs','sheet','profile','nav','route',...controls])assert.deepEqual(actual[k],base[k],k);
  };
  for(const alt of [{darkPalette:'host'},{wallpaper:{enabled:false}},{enabled:false}]){
    await hostPatch(p,settings);
    await frames(p,3);assert.equal((await sample(p)).sheet[3],0);
    await hostPatch(p,{...settings,...alt});await original();
  }
  await hostPatch(p,settings);
  const client=await p.context().newCDPSession(p);
  await client.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
  if(await p.evaluate(()=>matchMedia('(prefers-reduced-transparency:reduce)').matches))await original();
  await client.send('Emulation.setEmulatedMedia',{features:[]});
  await client.detach();
  await p.emulateMedia({forcedColors:'active'});
  await frames(p,3);
  assert.equal((await sample(p)).sheet[3],255);
  await p.emulateMedia({forcedColors:'none'});
  await frames(p,3);assert.equal((await sample(p)).sheet[3],0);
  await p.evaluate(()=>window.__codexPrismDispose());
  await original();
});

test('only a modal over an already suspended workspace hides chat ink and preserves its draft and scroll',async t=>{
  const content=demo.replace('<main data-app-shell-main-surface>','<div data-app-shell-workspace-row style="display:flex;flex:1"><main data-app-shell-main-surface>')
    .replace('</main>','</main></div>');
  const p=await fixture(t,settings,content);
  const state=()=>p.evaluate(()=>{
    const rail=document.getElementById('route');
    return [getComputedStyle(document.querySelector('[data-app-shell-workspace-row]')).opacity,
      rail.scrollTop,document.querySelector('.ProseMirror').textContent];
  });
  await p.evaluate(()=>{
    document.getElementById('prefs').setAttribute('aria-modal','true');
    document.querySelector('.ProseMirror').textContent='Keep draft';
    const rail=document.getElementById('route');
    rail.style.cssText='height:64px;overflow:auto';
    rail.firstElementChild.style.minHeight='600px';
    rail.scrollTop=124;
  });
  assert.deepEqual(await state(),['1',124,'Keep draft']);
  await p.evaluate(()=>{
    document.body.dataset.scrollLocked='1';
    document.getElementById('root').setAttribute('aria-hidden','true');
    document.getElementById('prefs').dataset.state='open';
  });
  assert.deepEqual(await state(),['0',124,'Keep draft']);
  assert.equal(await p.locator('#entry').isVisible(),true);
  await p.locator('#prefs').evaluate(n=>n.dataset.state='closed');
  assert.deepEqual(await state(),['1',124,'Keep draft']);
  await p.locator('#prefs').evaluate(n=>{
    n.dataset.state='open';
    const shell=document.createElement('div');
    shell.id='cached-settings';n.before(shell);shell.append(n);
  });
  for(const [attr,value] of [['class','hidden'],['class','invisible'],['data-state','closed'],
    ['data-state','inactive'],['data-app-shell-active-page','false'],['hidden',''],['inert','']]){
    const shell=p.locator('#cached-settings');
    await shell.evaluate((s,[key,value])=>s.setAttribute(key,value),[attr,value]);
    assert.deepEqual(await state(),['1',124,'Keep draft'],attr+' '+value);
    await shell.evaluate((s,key)=>s.removeAttribute(key),attr);
    assert.deepEqual(await state(),['0',124,'Keep draft']);
  }
  await p.locator('#prefs').evaluate(n=>{n.dataset.state='open';document.querySelector('[data-app-shell-workspace-row]').append(n);});
  assert.deepEqual(await state(),['1',124,'Keep draft']);
  await p.locator('#prefs').evaluate(n=>n.remove());
  assert.deepEqual(await state(),['1',124,'Keep draft']);
  assert.equal(await p.locator('#root').getAttribute('aria-hidden'),'true');
});

test('a portalled Side Chat keeps its own reading tint even with a fully shaded main conversation',async t=>{
  const tab=`<section id="prefs" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:local">
    <div id="nav" data-work-side-chat="true">Side</div>
  </section><div id="sheet" data-work-side-chat="true">Detached Work</div>`;
  const p=await fixture(t,settings,html.replace('</main>','</main>'+tab));
  const read=()=>p.evaluate(()=>['prefs','nav','sheet'].map(k=>getComputedStyle(document.getElementById(k)).backgroundColor));
  const clear='rgba(0, 0, 0, 0)';
  for(const themeMode of ['dark','light']){
    for(const convOverlay of [0,100]){
      await hostPatch(p,{...settings,themeMode,wallpaper:{...settings.wallpaper,convOverlay}});
      await frames(p,3);
      const [local,child,work]=await read();
      assert.notEqual(local,clear);
      assert.equal(child,clear);
      assert.equal(work,local);
    }
  }
  await p.locator('#prefs').evaluate(n=>n.dataset.tabId='file:1');
  await frames(p,3);assert.deepEqual((await read()).slice(0,2),[clear,clear]);
  await p.locator('#sheet').evaluate(n=>n.setAttribute('inert',''));
  assert.equal((await read())[2],clear);
});

test('adjusting the chat veil by keyboard keeps the gallery scroll until an explicit tab reset',async t=>{
  const p=await fixture(t,settings,html,{viewport:{width:1080,height:650}});
  await p.keyboard.press('Alt+Shift+p');
  const tab=p.locator('[data-tab=wallpaper]'),main=p.locator('.dock-main');
  await tab.click();await frames(p,5);
  const slider=p.locator('input[data-focus=convOverlay]');
  await main.evaluate(m=>m.scrollTop=m.scrollHeight);
  await frames(p,5);
  const top=()=>main.evaluate(m=>m.scrollTop),before=await top(),value=await slider.inputValue();
  assert.ok(before>0);
  await slider.press('ArrowRight');await p.waitForTimeout(480);
  assert.notEqual(await slider.inputValue(),value);
  assert.ok(Math.abs((await top())-before)<=1);
  await tab.click();await frames(p,5);
  assert.equal(await top(),0);
});
