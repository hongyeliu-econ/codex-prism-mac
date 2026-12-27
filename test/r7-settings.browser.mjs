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

// A profile route or tab uses the desktop page layout, not the embedded
// settings form. Only the native profile scroller is a direct child.
const profileLayout=`<div class="relative flex h-full min-h-0 min-w-0 flex-1 flex-col bg-surface" id="profile-page">
  <div id="profile-top" class="border-subtle bg-surface/80 backdrop-blur-xl">Profile</div>
  <div data-profile-scroll="true" class="@container min-h-0 flex-1 scrollbar-stable overflow-y-auto" id="profile-scroll">
    <div style="height:1300px"><h1>Example</h1><p id="bio">Biography</p>
      <button id="edit">Edit</button>
      <div class="bg-surface" id="edit-panel"><input id="profile-input" aria-label="Display name"></div>
      <div role="alertdialog" class="bg-surface" id="profile-confirm">Confirm</div>
    </div>
  </div>
</div>`;
const profileMarkup=html.replace(/<div data-app-shell-fade[\s\S]*?<\/main>/,`<style>
  html[data-theme="dark"]{--color-surface:#22232b;--color-text:#fafafa}
  html[data-theme="light"]{--color-surface:#fafafa;--color-text:#22232b}
  .bg-surface{background-color:var(--color-surface)}
  .tab-parent::before,#not-profile,#modal-profile{background-color:#22232b}
  .tab-parent::before{content:''}
  [class~="bg-surface/80"]{background-color:color-mix(in oklab,var(--color-surface) 80%,transparent)}
  #profile-scroll{height:380px;overflow:auto} #bio{color:var(--color-text-secondary)}
  #profile-input{background:white;color:black}
  .settings-dialog{background-color:#101116}
  #stack,#nested-tool{background-color:var(--app-shell-panel-background,#292a2f)}
  </style>
  <div data-app-shell-main-pane><div id="active" data-app-shell-active-page="true">`+profileLayout+`</div></div>
  <div id="not-profile" class="h-full flex-col bg-surface"><div><div data-profile-scroll></div></div></div>
  <div role="dialog" aria-modal="true"><div id="modal-profile" class="relative flex h-full flex-col bg-surface"><div data-profile-scroll></div></div></div>
  </main>
  <div data-app-shell-focus-area="right-panel" class="tab-parent electron:before:bg-surface">
    <div id="stack"><div role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="profile:sample" id="profile-tab">
      <div id="nested-tool"></div>
    </div></div>
  </div>
  <div class="settings-dialog" id="reference" hidden></div>`);
const profilePaint=p=>p.evaluate(()=>{
  const style=(id,pseudo)=>getComputedStyle(document.getElementById(id),pseudo);
  const colors=['reference','profile-page','profile-top','profile-scroll','edit-panel','profile-confirm','profile-input',
    'not-profile','modal-profile','stack','nested-tool'];
  return {...Object.fromEntries(colors.map(id=>[id,style(id).backgroundColor])),
    pageInk:style('profile-page').color,settingsInk:style('reference').color,
    frame:getComputedStyle(document.querySelector('.tab-parent'),'::before').backgroundColor};
});

test('standalone profiles match Settings and leave controls and unrelated pages intact',async t=>{
  const p=await fixture(t,{...settings,enabled:false},profileMarkup);
  const before=await profilePaint(p);
  await hostPatch(p,settings);
  await p.waitForSelector('.cp-wp-media');
  await p.evaluate(()=>window.firstMedia=document.querySelector('.cp-wp-media'));
  for(const themeMode of ['dark','light']){
    await hostPatch(p,{...settings,themeMode});
    for(const reading of ['auto','strong','manual']){
      await p.evaluate(mode=>{
        const key='codex-prism:reading-v1';
        localStorage.setItem(key,mode);
        dispatchEvent(new StorageEvent('storage',{key,newValue:mode}));
      },reading);
      await frames(p,3);
      const c=await profilePaint(p);
      assert.notEqual(c.reference,before.reference);
      assert.equal(c['profile-page'],c.reference);
      assert.equal(c.pageInk,c.settingsInk);
      for(const key of ['profile-scroll','profile-input',
        'not-profile','modal-profile','stack','nested-tool','frame'])assert.equal(c[key],before[key],key);
      assert.equal(await p.locator('html').getAttribute('data-codex-prism-reading'),reading);
      assert.equal(await p.evaluate(()=>document.querySelectorAll('.cp-wp-media').length===1&&
        window.firstMedia===document.querySelector('.cp-wp-media')),true);
    }
  }
  await p.locator('#profile-input').fill('Example');
  await p.locator('#profile-scroll').evaluate(e=>e.scrollTop=211);
  await p.locator('#profile-scroll').evaluate(e=>e.removeAttribute('data-profile-scroll'));
  const plain=await profilePaint(p);
  assert.equal(plain['profile-page'],plain['edit-panel']);
  assert.notEqual(plain['profile-page'],plain.reference);
  await p.locator('#profile-scroll').evaluate(e=>e.setAttribute('data-profile-scroll','true'));
  await p.locator('#active').evaluate(e=>e.setAttribute('role','dialog'));
  assert.equal((await profilePaint(p))['profile-page'],(await profilePaint(p)).reference);
  assert.equal(await p.locator('#profile-input').inputValue(),'Example');
  assert.equal(await p.locator('#profile-scroll').evaluate(e=>e.scrollTop),211);
});

test('only the active main Profile replaces the chat overlay, even with a cached transcript',async t=>{
  const p=await fixture(t,{...settings,wallpaper:{...settings.wallpaper,convOverlay:85}},profileMarkup);
  const active=p.locator('#active');
  await active.evaluate(n=>{
    n.insertAdjacentHTML('afterend','<div hidden data-turn-transcript></div>');
    document.querySelector('main').append(document.querySelector('.tab-parent'));
  });
  const paints=()=>p.evaluate(()=>{
    const shell=getComputedStyle(document.querySelector('main'));
    const pane=getComputedStyle(document.querySelector('[data-app-shell-main-pane]'));
    return [shell.backgroundColor,shell.backgroundImage,pane.backgroundImage];
  });
  const clear=['rgba(0, 0, 0, 0)','none','none'];
  assert.deepEqual(await paints(),clear);
  await active.evaluate(n=>n.dataset.appShellActivePage='false');
  const chat=await paints();
  assert.notEqual(chat[0],clear[0]);
  assert.match(chat[2],/gradient/);
  await active.evaluate(n=>n.dataset.appShellActivePage='true');
  assert.deepEqual(await paints(),clear);
  await p.locator('#profile-tab').evaluate(t=>t.append(document.getElementById('profile-page')));
  assert.deepEqual(await paints(),chat);
});

test('a Profile tab clears the shell backing only while visible, independently of Side Chat',async t=>{
  const p=await fixture(t,settings,profileMarkup,{storage:{'codex-prism:side-chat-v1':'off'}});
  const base=await profilePaint(p);
  assert.equal(await p.locator('html').getAttribute('data-codex-prism-side-chat'),'off');
  const tab=p.locator('#profile-tab');
  const check=async active=>{
    const c=await profilePaint(p),clear='rgba(0, 0, 0, 0)';
    assert.equal(c.stack,active?clear:base.stack);
    assert.equal(c.frame,active?clear:base.frame);
    assert.equal(c['nested-tool'],base['nested-tool']);
    if(active)assert.equal(c['profile-page'],c.reference);
  };
  await tab.evaluate(t=>t.append(document.getElementById('profile-page')));
  await check(true);
  for(const [key,value] of [['aria-hidden','true'],['inert',''],['hidden',''],['data-state','inactive'],['class','hidden']]){
    await tab.evaluate((n,[k,v])=>n.setAttribute(k,v),[key,value]);await check(false);
    await tab.evaluate((n,k)=>n.removeAttribute(k),key);await check(true);
  }
  await tab.evaluate(t=>{t.dataset.tabId='restored';});
  await check(true);
  await tab.evaluate(t=>document.getElementById('active').append(t.querySelector('#profile-page')));
  await check(false);
});

test('Profile controls retain their own opacity and readable ink with mismatched palettes',async t=>{
  const p=await fixture(t,settings,profileMarkup);
  for(const host of ['dark','light'])for(const themeMode of ['dark','light']){
    await p.evaluate(v=>document.documentElement.dataset.theme=v,host);
    await hostPatch(p,{...settings,themeMode});await frames(p,3);
    const results=await p.evaluate(()=>{
      const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      const rgba=c=>{
        ctx.clearRect(0,0,1,1);ctx.fillStyle=c;ctx.fillRect(0,0,1,1);
        return Array.from(ctx.getImageData(0,0,1,1).data,x=>x/255);
      };
      const y=rgb=>[.2126,.7152,.0722].reduce((s,v,i)=>{
        const c=rgb[i];
        return s+v*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
      },0);
      return ['profile-top','edit-panel','profile-confirm','profile-input'].map(id=>{
        const s=getComputedStyle(document.getElementById(id));
        const bg=rgba(s.backgroundColor),fg=y(rgba(s.color));
        const ratio=wall=>{
          const back=y(bg.map(c=>c*bg[3]+wall*(1-bg[3])));
          return (Math.max(fg,back)+.05)/(Math.min(fg,back)+.05);
        };
        return {id,alpha:bg[3],min:Math.min(ratio(0),ratio(1))};
      });
    });
    for(const item of results){
      assert.equal(item.alpha,item.id==='profile-top' ? .8 : 1);
      assert.ok(item.min>=4.5,JSON.stringify({host,themeMode,item}));
    }
  }
});

test('Profile follows native wallpaper, accessibility and cleanup boundaries',async t=>{
  const p=await fixture(t,{...settings,enabled:false},profileMarkup);
  await p.locator('#profile-tab').evaluate(t=>t.append(document.getElementById('profile-page')));
  const baseline=await profilePaint(p);
  const original=async()=>{
    const c=await profilePaint(p);
    assert.equal(c['profile-page'],c['edit-panel']);
    for(const key of ['stack','frame'])assert.equal(c[key],baseline[key],key);
  };
  for(const opt of [{darkPalette:'host'},{wallpaper:{enabled:false}},{enabled:false}]){
    await hostPatch(p,settings);
    assert.equal((await profilePaint(p))['profile-page'],(await profilePaint(p)).reference);
    await hostPatch(p,{...settings,...opt});await original();
  }
  await hostPatch(p,settings);
  const client=await p.context().newCDPSession(p);
  await client.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
  if(await p.evaluate(()=>matchMedia('(prefers-reduced-transparency:reduce)').matches))await original();
  await client.send('Emulation.setEmulatedMedia',{features:[]});await client.detach();
  await p.emulateMedia({forcedColors:'active'});
  assert.equal((await profilePaint(p))['profile-page'],(await profilePaint(p))['not-profile']);
  await p.emulateMedia({forcedColors:'none'});
  await p.evaluate(()=>window.__codexPrismDispose());await original();
});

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
