/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
/* GPL-3.0-only · Local macOS regressions using a clean, offline Chromium.
 * Fake shell markup only. No private profile, host pipe or real messages. */
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {normalizeConfig} from '../src/config/schema.mjs';
import {compileRuntimeBundle} from '../src/runtime/bundle-compiler.mjs';
import {SPECTRUM} from '../src/config/spectrum.mjs';
import {transferWallpaper} from '../src/daemon/wallpaper-media.mjs';
const {chromium}=createRequire(import.meta.url)('playwright-core');
let browser;
before(async()=>{
  const executable=process.env.PRISM_BROWSER_PATH ? {executablePath:process.env.PRISM_BROWSER_PATH} : {channel:'chrome'};
  browser=await chromium.launch({...executable,headless:true,chromiumSandbox:true,
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
});
after(()=>browser?.close());

const position='codex-prism:trigger-position-v1', side='codex-prism:side-chat-v1';
const wallpaper={enabled:true,scene:'dune',dim:21,blur:3,panelAlpha:51,bubbleAlpha:48,convOverlay:17};
const cfg=(change={})=>normalizeConfig({themeMode:'dark',darkPalette:'obsidian',language:'zh-CN',
  wallpaper,motionLevel:'off',intensity:0,mascot:{enabled:false},...change});
const markup=`<!doctype html><html lang="zh-CN" data-theme="light"><meta charset="utf-8"><style>
 *{box-sizing:border-box}body,p{margin:0}header{height:36px}
 html{--color-text:#181818;--color-surface:#fff;--composer-editor-placeholder-opacity:.5}
 #workspace{position:relative;isolation:isolate;display:flex;height:calc(100vh - 36px)}
 [class~="electron:before:bg-surface"]::before{content:"";position:absolute;inset:0;z-index:-1;background-color:var(--color-surface)}
 #thread{flex:1;overflow:hidden}aside{width:39%}#outer,#stack,[role=tabpanel]{height:100%}
 .panel{background:var(--app-shell-panel-background,var(--color-surface))}.hidden{display:none}.invisible{visibility:hidden}
 article{padding:40px 20px;color:var(--color-text)}.card{background:var(--color-surface)}
 .ProseMirror{min-height:42px;color:var(--color-text)}
 .ProseMirror [data-cumberbatch],.placeholder::before,.composer-placeholder,textarea::placeholder{color:var(--color-text-tertiary,#888)}
 .ProseMirror .placeholder::before{content:attr(data-placeholder)}
 .ProseMirror .placeholder:has([data-cumberbatch])::before{content:none}
 .ProseMirror .cumberbatch-content,.ProseMirror .placeholder::before,.composer-placeholder,textarea::placeholder{opacity:var(--composer-editor-placeholder-opacity,.5)}
 .key{color:rgb(115,143,177)}[data-composer-surface-variant]{margin:20px;padding:14px}
 </style><body><div id="root"><div data-app-shell-frame>
 <header data-app-shell-titlebar="true"></header><main data-app-shell-main-surface>
 <div id="workspace" data-app-shell-workspace-row class="electron:before:bg-surface">
 <div id="thread" data-app-shell-main-pane><article data-turn-transcript>主聊天</article>
 <section data-composer-surface-variant="default"><div data-composer-input-layout>
 <div id="editor" class="ProseMirror" contenteditable="true"><p id="typed">正文</p></div></div>
 <textarea placeholder="输入"></textarea><span class="composer-placeholder">空白输入提示</span></section></div>
 <aside data-app-shell-focus-area="right-panel"><div id="outer"><div id="stack" class="panel">
 <div role="tabpanel" id="chat" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:local">
 <div data-app-shell-pane-content-viewport><article data-turn-transcript><div data-dil-response data-theme="light">
 <span data-d-component="text" id="answer">侧聊</span></div></article>
 <div class="card" id="card">独立卡片</div><section data-composer-surface-variant="default">
 <div class="ProseMirror" contenteditable="true"><p data-placeholder="侧聊输入" class="placeholder"><br></p></div>
 </section></div></div>
 <div role="tabpanel" id="file" hidden data-app-shell-tab-panel-controller="right" data-tab-id="file:test">文件预览</div>
 </div></div></aside></div></main></div></div></body></html>`;
const tick=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
const set=(page,patch)=>page.evaluate(c=>window.__codexPrismApplyHostState(c,false),cfg(patch));
const read=(page,key)=>page.evaluate(k=>localStorage.getItem(k),key);
const dock=page=>page.locator('#codex-prism-dock-host');
const trigger=page=>dock(page).locator('.trigger');
const box=page=>trigger(page).boundingBox();
const opened=page=>dock(page).getAttribute('data-dock-open');
const near=(value,want)=>assert.ok(Math.abs(value-want)<2,value+' differs from '+want);
const colors=async(page,selector,pseudo)=>page.locator(selector).evaluate((node,p)=>{
  const style=getComputedStyle(node,p);
  return [style.color,style.webkitTextFillColor,style.opacity];
},pseudo);
async function setup(t,options={}) {
  const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:1200,height:720}});
  const errors=[];
  const url='https://prism.invalid/index.html';
  await context.route('**/*',route=>{
    if(route.request().url()===url && route.request().isNavigationRequest())return route.fulfill({body:markup,contentType:'text/html'});
    errors.push(route.request().resourceType());return route.abort();
  });
  t.after(async()=>{await context.close();assert.deepEqual(errors,[]);});
  const {script}=compileRuntimeBundle(cfg(options));
  async function create(seed) {
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(3500);
    await page.goto(url);
    await page.evaluate(({script,seed})=>{
      for(const [k,v] of Object.entries(seed||{}))localStorage.setItem(k,v);
      window.messages=[];
      window.__codexPrismHostCall=s=>messages.push(JSON.parse(s));
      Function('location',script)({protocol:'app:',host:'-',pathname:'/index.html',search:''});
    },{script,seed});
    await trigger(page).waitFor();await tick(page);
    return page;
  }
  return {page:await create(),create};
}
async function move(page,x,y,finish=true) {
  const b=await box(page);
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await page.mouse.down();await page.mouse.move(x,y,{steps:5});
  if(finish)await page.mouse.up();
  await tick(page);
}

test('floating opener preserves the drawer inset, cancels on Esc, scales and resets across windows',async t=>{
  const {page,create}=await setup(t),peer=await create();
  const home=await box(page);
  await trigger(page).click();
  const initial=await dock(page).locator('.prism-dock').boundingBox();
  await trigger(page).click();
  assert.equal(await read(page,position),null);
  await move(page,398,300);
  assert.equal(await opened(page),'0');
  const b=await box(page),saved=await read(page,position);
  near(b.x+b.width/2,398);near(b.y+b.height/2,300);
  assert.ok(saved);await peer.waitForSelector('[data-trigger-float]');assert.deepEqual(await box(peer),b);
  assert.equal(await page.locator('[data-codex-prism-titlebar-anchor]').count(),0);
  await move(page,770,430,false);
  assert.equal(await read(page,position),saved);
  await page.keyboard.press('Escape');await page.mouse.up();
  assert.deepEqual(await box(page),b);assert.equal(await opened(page),'0');
  await page.setViewportSize({width:390,height:420});await tick(page);
  const small=await box(page);
  near(small.x/(390-small.width)*100,JSON.parse(saved).x*100);
  near(small.y/(420-small.height)*100,JSON.parse(saved).y*100);
  assert.equal(await read(page,position),saved);
  await page.setViewportSize({width:1200,height:720});await tick(page);
  await trigger(page).click();
  assert.deepEqual(await dock(page).locator('.prism-dock').boundingBox(),initial);
  await dock(page).locator('[data-tab=system]').click();
  await page.getByRole('button',{name:'恢复入口位置'}).click();
  await page.keyboard.press('Escape');
  assert.equal(await read(page,position),null);
  await peer.waitForSelector('[data-trigger-float]',{state:'detached'});
  assert.deepEqual(await box(peer),home);assert.deepEqual(await box(page),home);
  assert.deepEqual(await page.evaluate(()=>messages.map(m=>m.type)),['requestSync']);
});

test('moving does not steal typing and a damaged preference cannot strand the launcher',async t=>{
  const {create}=await setup(t);
  const page=await create({[position]:'{"x":-2,"y":4}'});
  const initial=await box(page);
  assert.ok(initial.x>700 && initial.y===0);
  await move(page,1,2);const corner=await box(page);
  assert.ok(corner.x>=72 || corner.y>=30);
  await move(page,200,360);
  const b=await box(page);
  await trigger(page).focus();await page.keyboard.press('Shift+ArrowRight');
  near((await box(page)).x,b.x+10);
  await page.locator('#editor').focus();await page.keyboard.press('Home');await page.keyboard.press('ArrowRight');
  near((await box(page)).x,b.x+10);
  await trigger(page).focus();await page.keyboard.press('Home');
  assert.deepEqual(await box(page),initial);
  await set(page,{enabled:false});await move(page,460,310);
  assert.equal(await opened(page),'0');
  await page.keyboard.press('Alt+Shift+p');assert.equal(await opened(page),'1');
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(()=>messages.map(m=>m.type)),['requestSync']);
});

test('only a visible Side Chat reveals the existing wallpaper and contrast layer',async t=>{
  const {page,create}=await setup(t),peer=await create();
  const bg=()=>page.evaluate(()=>{
    const pick=(id,pseudo)=>getComputedStyle(document.getElementById(id),pseudo).backgroundColor;
    return ['stack','outer','chat','card'].map(id=>pick(id)).concat(pick('workspace','::before'));
  });
  const clear='rgba(0, 0, 0, 0)';
  const base=await bg();
  assert.equal(base[0],clear);assert.equal(base[1],clear);assert.notEqual(base[2],clear);
  assert.notEqual(base[3],clear);assert.equal(base[4],clear);
  assert.equal(await page.locator('.cp-wp-media').count(),1);
  await page.evaluate(()=>{document.getElementById('outer').className='panel';});
  for(const id of ['sidechat:work:one','sidechat-loading:one','sidechat-failed:one','sidechat:local']){
    await page.locator('#chat').evaluate((n,id)=>n.dataset.tabId=id,id);
    assert.deepEqual(await bg(),base);
  }
  const initialWidth=(await page.locator('#chat').boundingBox()).width;
  for(const state of ['hidden','invisible','inert','aria-hidden','parent','cached','file']){
    await page.evaluate(state=>{
      const n=document.getElementById('chat'),p=document.getElementById('outer');
      n.className=state==='invisible'?'invisible':'';
      n.inert=state==='inert';n.hidden=state==='hidden';
      if(state==='aria-hidden')n.setAttribute('aria-hidden','true');else n.removeAttribute('aria-hidden');
      p.inert=state==='parent';p.dataset.appShellActivePage=state==='cached'?'false':'true';
      n.dataset.tabId=state==='file'?'file:test':'sidechat:work:one';
    },state);
    const current=await bg();
    assert.notEqual(current[0],clear,state);assert.notEqual(current[1],clear,state);assert.notEqual(current[4],clear,state);
  }
  await page.locator('#chat').evaluate(n=>n.dataset.tabId='sidechat:local');
  assert.deepEqual(await bg(),base);
  await page.locator('#root').evaluate(n=>n.setAttribute('aria-hidden','true'));
  assert.deepEqual(await bg(),base);
  await page.locator('#root').evaluate(n=>n.removeAttribute('aria-hidden'));
  await page.locator('#card').evaluate(n=>n.className='panel');
  assert.deepEqual(await bg(),base);
  assert.equal((await page.locator('#chat').boundingBox()).width,initialWidth);
  await page.keyboard.press('Alt+Shift+p');
  const contrast=page.getByRole('group',{name:'阅读对比度'});
  await contrast.getByRole('button',{name:'增强'}).click();
  assert.notEqual((await bg())[2],base[2]);
  await contrast.getByRole('button',{name:'手动'}).click();assert.equal((await bg())[2],clear);
  await contrast.getByRole('button',{name:'自动'}).click();
  const toggle=page.getByRole('switch',{name:'侧聊背景'});
  await toggle.click();
  assert.notEqual((await bg())[0],clear);
  assert.equal(await read(page,side),'off');
  await peer.waitForSelector('html[data-codex-prism-side-chat=off]');
  await toggle.click();assert.equal(await read(page,side),null);assert.deepEqual(await bg(),base);
  await set(page,{wallpaper:{...wallpaper,enabled:false}});
  assert.notEqual((await bg())[0],clear);assert.equal(await page.locator('.cp-wp-media').count(),0);
  await set(page,{});await page.emulateMedia({forcedColors:'active'});
  assert.notEqual((await bg())[0],clear);
});

test('unaccepted suggestions are grey, accepted text, IME and keycaps keep their own ink',async t=>{
  const {page}=await setup(t);
  await page.locator('#editor').evaluate(e=>{
    e.insertAdjacentHTML('beforeend','<p class="placeholder before:composer-placeholder" data-placeholder="输入消息">'+
      '<span data-cumberbatch inert aria-hidden="true"><span class="cumberbatch-content"></span>'+
      '<span class="key">Tab</span></span></p><p id="composition">正在组词</p>');
    // The host serializes a fragment into the inline widget through the DOM.
    // A literal nested paragraph in HTML would close its parent during parsing.
    const suggestion=document.createElement('p');
    suggestion.textContent='建议内容';e.querySelector('.cumberbatch-content').append(suggestion);
    e.dispatchEvent(new CompositionEvent('compositionstart',{data:'zhong',bubbles:true}));
  });
  await page.keyboard.press('Alt+Shift+p');
  for(const [skin,theme] of [['obsidian','dark'],['warm','dark'],['crystal','light'],['alabaster','light']]){
    await set(page,{themeMode:theme,[theme==='dark'?'darkPalette':'lightPreset']:skin});
    for(const mode of ['增强','手动','自动']){
      await page.getByRole('group',{name:'阅读对比度'}).getByRole('button',{name:mode}).click();
      const ink=await colors(page,'#typed'),gray=await colors(page,'.cumberbatch-content > p');
      const rgb=s=>s.match(/\d+/g).slice(0,3).map(Number);
      const channel=theme==='dark'?1:-1;
      assert.ok(rgb(ink[0]).every((n,i)=>channel*(n-rgb(gray[0])[i])>28),[ink[0],gray[0]].join('/'));
      assert.equal(gray[0],gray[1]);assert.equal(gray[2],'1');
      assert.deepEqual(await colors(page,'#composition'),ink);
      assert.equal((await colors(page,'.key'))[0],'rgb(115, 143, 177)');
      assert.deepEqual(await colors(page,'#chat .placeholder','::before'),gray);
      assert.deepEqual(await colors(page,'#thread textarea','::placeholder'),gray);
      assert.deepEqual(await colors(page,'.composer-placeholder'),gray);
    }
  }
  await page.keyboard.press('Escape');
  await page.locator('#editor').evaluate(e=>{
    e.dispatchEvent(new CompositionEvent('compositionend',{data:'中',bubbles:true}));
    const ghost=e.querySelector('[data-cumberbatch]');
    ghost.inert=false;ghost.dataset.inlinePrompt='';ghost.removeAttribute('aria-hidden');ghost.setAttribute('role','button');
  });
  const ink=await colors(page,'#typed');
  assert.notEqual((await colors(page,'.cumberbatch-content'))[0],ink[0]);
  await page.locator('#editor').evaluate(e=>{
    const n=e.querySelector('.cumberbatch-content > p');
    n.id='accepted';e.querySelector('.placeholder').replaceWith(n);
  });
  assert.deepEqual(await colors(page,'#accepted'),ink);
  await set(page,{themeMode:'dark',darkPalette:'host'});
  assert.equal((await colors(page,'#chat .placeholder','::before'))[2],'0.5');
  await set(page,{enabled:false});
  assert.equal((await colors(page,'#thread textarea','::placeholder'))[2],'0.5');
});

test('the confirm sheet keeps keyboard focus and restoring settings clears only Prism choices',async t=>{
  const {page}=await setup(t,{performanceMode:true});
  await move(page,330,220);
  await page.evaluate(()=>localStorage.setItem('other','stay'));
  await page.keyboard.press('Alt+Shift+p');
  assert.equal(await dock(page).locator('.prism-dock').evaluate(n=>getComputedStyle(n).backdropFilter),'none');
  await page.getByRole('switch',{name:'侧聊背景'}).click();
  await page.getByRole('group',{name:'阅读对比度'}).getByRole('button',{name:'增强'}).click();
  await dock(page).locator('[data-tab=system]').click();
  const reset=page.getByRole('button',{name:'重置界面设置'});
  const focus=()=>dock(page).evaluate(h=>h.shadowRoot.activeElement?.getAttribute('aria-label'));
  await reset.click();assert.equal(await focus(),'取消');
  await page.keyboard.press('Shift+Tab');assert.equal(await focus(),'重置');
  await page.keyboard.press('Tab');assert.equal(await focus(),'取消');
  await page.keyboard.press('Escape');assert.equal(await focus(),'重置界面设置');
  assert.ok(await read(page,position));assert.equal(await read(page,side),'off');
  await reset.click();await page.keyboard.press('Tab');await page.keyboard.press('Enter');
  assert.equal(await focus(),'重置界面设置');
  assert.deepEqual(await page.evaluate(()=>({...localStorage})),{other:'stay'});
  assert.deepEqual(await page.evaluate(()=>messages.map(m=>m.type)),['requestSync','resetConfig']);
});

test('a sibling clearing preferences preserves a local preview and clears pending view settings',async t=>{
  const {page,create}=await setup(t);
  const key='codex-prism:view-v1';
  const peer=await create({
    [position]:'{"x":0.1,"y":0.8}',[side]:'off',
    'codex-prism:reading-v1':'strong','codex-prism:usage-v1':JSON.stringify({
      cacheScope:'request',contextCapsule:false,cacheHitRate:false,outputTps:false}),
    [key]:JSON.stringify({dotBackground:false,titleStyle:'mist',immersiveTitle:true,
      mascot:{customTeam:false,lineup:[],snow:false,winter:false,winterPets:[]}}),
  });
  const html=peer.locator('html');
  assert.equal(await html.getAttribute('data-codex-prism-title-style'),'mist');
  await peer.keyboard.press('Alt+Shift+p');
  await dock(peer).locator('[data-tab=wallpaper]').click();
  await dock(peer).locator('input[data-focus=dim]').evaluate(n=>{
    n.value='33';n.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.evaluate(()=>localStorage.clear());
  await peer.waitForSelector('html[data-codex-prism-reading=auto]');
  assert.equal(await html.getAttribute('data-codex-prism-side-chat'),null);
  assert.equal(await dock(peer).getAttribute('data-trigger-float'),null);
  assert.equal(await html.getAttribute('data-codex-prism-title-style'),cfg().titleStyle);
  assert.equal(await html.evaluate(n=>n.style.getPropertyValue('--codex-prism-dim')),'0.33');
  await dock(peer).locator('[data-tab=appearance]').click();
  await peer.getByRole('button',{name:'暖炭',exact:true}).click();
  const patch=await peer.evaluate(()=>messages.at(-1).patch);
  assert.equal(patch.titleStyle,undefined);assert.equal(patch.cacheScope,undefined);
});

test('import reads file slices, keeps chunk boundaries intact and commits exactly once',async t=>{
  const {page}=await setup(t);
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  const data=Buffer.concat([png,Buffer.alloc(610006,16)]);
  await page.evaluate(()=>{
    const read=Blob.prototype.arrayBuffer;
    window.sizes=[];
    Blob.prototype.arrayBuffer=function(...args){sizes.push(this.size);return read.apply(this,args);};
  });
  await dock(page).locator('input[type=file]').setInputFiles({name:'picture.png',mimeType:'image/png',buffer:data});
  await page.waitForFunction(()=>messages.at(-1)?.type==='wallpaperCommit');
  const {all,sizes}=await page.evaluate(()=>({all:messages.slice(1),sizes}));
  assert.deepEqual(sizes,[150000,150000,150000,150000,data.length-600000]);
  assert.equal(all[0].type,'wallpaperStart');assert.equal(all[0].totalChunks,sizes.length);
  assert.equal(all.length,sizes.length+2);
  const parts=all.slice(1,-1);
  assert.ok(parts.every((m,i)=>m.type==='wallpaperChunk' && m.index===i && m.id===all[0].id));
  assert.ok(Buffer.concat(parts.map(m=>Buffer.from(m.data,'base64'))).equals(data));
});


test('an empty main composer keeps its own backing beside active and cached side chats', async t=>{
  const {page}=await setup(t,{liquidGlass:false,performanceMode:false,
    wallpaper:{...wallpaper,dim:0,convOverlay:0,panelAlpha:0}});
  const alpha=()=>page.evaluate(()=>{
    const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    return ['#thread','#chat'].map(id=>{
      const editor=document.querySelector(id+' [data-composer-surface-variant]');
      c.clearRect(0,0,1,1);
      c.fillStyle=getComputedStyle(editor).backgroundColor;
      c.fillRect(0,0,1,1);
      return c.getImageData(0,0,1,1).data[3]/255;
    });
  });
  const [main,side]=await alpha();
  await page.locator('#thread article').evaluate(n=>n.remove());
  const [empty,activeSide]=await alpha();
  assert.ok(empty>main+.15 && empty>=.85);
  assert.equal(activeSide,side);
  await page.locator('#chat').evaluate(n=>{n.inert=true;n.hidden=true;});
  assert.equal((await alpha())[0],empty);
});

test('light model picker and context panel ignore dark portal ink, native menus retain it',async t=>{
  const {page}=await setup(t);
  await page.evaluate(()=>{
    const area=document.createElement('div');
    area.setAttribute('data-radix-popper-content-wrapper','');area.dataset.theme='dark';
    area.style.cssText='color-scheme:dark;--color-text:#ededed;--app-color-text-foreground:#ededed;'+
      '--color-text-secondary:#ccc;--color-text-tertiary:#aaa';
    area.innerHTML='<div role="menu"><div data-model-picker-view><div data-model-picker-list id="picker"></div></div></div>'+
      '<div id="usage" role="tooltip" data-cp-context-panel="high"></div><div id="native" role="menu"></div>';
    for(const node of area.querySelectorAll('[id]')) {
      for(const token of ['--color-text','--color-text-secondary','--color-text-tertiary','--app-color-text-foreground']) {
        const span=document.createElement('span');
        span.style.color='var('+token+')';span.textContent=token;node.append(span);
      }
    }
    document.body.append(area);
  });
  const ink=sel=>page.locator(sel+' span').evaluateAll(spans=>spans.map(n=>getComputedStyle(n).color));
  const native=await ink('#native');
  for(const lightPreset of ['crystal','alabaster']){
    await set(page,{themeMode:'light',lightPreset});
    const palette=await page.evaluate(()=>['--cp-ink','--cp-muted','--cp-dim','--cp-ink'].map(token=>{
      const node=document.createElement('span');
      node.style.color='var('+token+')';document.body.append(node);
      const c=getComputedStyle(node).color;node.remove();return c;
    }));
    assert.equal(new Set(palette).size,3);
    assert.deepEqual(await ink('#picker'),palette);
    assert.deepEqual(await ink('#usage'),palette);
    assert.deepEqual(await ink('#native'),native);
    assert.equal(await page.locator('#native').evaluate(el=>getComputedStyle(el).getPropertyValue('--cp-label-accent')),'');
    assert.ok(await page.locator('#picker').evaluate(el=>getComputedStyle(el).getPropertyValue('--cp-label-accent')));
  }
  await set(page,{themeMode:'light',lightPreset:'host'});
  assert.deepEqual(await ink('#picker'),await ink('#native'));
  assert.deepEqual(await ink('#picker'),['rgb(237, 237, 237)','rgb(204, 204, 204)','rgb(170, 170, 170)','rgb(237, 237, 237)']);
});

test('light Side Chat accounts for chat tint only inside the actual main surface',async t=>{
  const {page}=await setup(t);
  const alpha=()=>page.locator('#chat').evaluate(node=>{
    const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    ctx.fillStyle=getComputedStyle(node).backgroundColor;ctx.fillRect(0,0,1,1);
    return ctx.getImageData(0,0,1,1).data[3]/255;
  });
  for(const lightPreset of ['crystal','alabaster']){
    const state={themeMode:'light',lightPreset,wallpaper:{...wallpaper,dim:0,convOverlay:85,panelAlpha:0}};
    await set(page,state);
    assert.equal(await alpha(),0);
    await page.evaluate(()=>document.querySelector('[data-app-shell-frame]').append(document.querySelector('aside')));
    assert.ok(await alpha()>=.75);
    await set(page,{...state,wallpaper:{...state.wallpaper,dim:90}});
    assert.equal(await alpha(),0);
    await page.evaluate(()=>document.querySelector('#workspace').append(document.querySelector('aside')));
  }
});

test('model picker and usage warnings match Prism when the portal has its own theme',async t=>{
  const {page}=await setup(t,{accent:'mono',autoTint:false});
  await page.addStyleTag({content:'[data-test-portal] { color-scheme:light }'});
  const schemes=()=>page.evaluate(()=>{
    const area=document.createElement('div');area.setAttribute('data-test-portal','');
    area.innerHTML='<div role="menu"><div data-model-picker-view><div data-model-picker-list>Model</div></div></div>'+
      '<div role="tooltip" data-cp-context-panel="high">Usage</div><div role="menu">Native</div>';
    document.body.append(area);
    const values=['[data-model-picker-list]','[role="tooltip"]','[role="menu"]:last-child']
      .map(key=>getComputedStyle(area.querySelector(key)).colorScheme);
    area.remove();return values;
  });
  assert.deepEqual(await schemes(),['dark','dark','light']);
  await set(page,{themeMode:'dark',darkPalette:'host'});
  assert.deepEqual(await schemes(),['light','light','light']);
});

test('Side Chat, settings and opener share one live Spectrum video without resetting its clock',async t=>{
  const options={liquidGlass:true,glassStrength:54,smartVideo:true,autoTint:true,intensity:81,
    motionLevel:'ultra',wallpaper:{...wallpaper,...SPECTRUM,kind:'video',scene:'',pauseOnBlur:false}};
  const {page}=await setup(t,options);
  const config=cfg(options);
  await transferWallpaper({evaluate:script=>page.evaluate(script)},config);
  await page.evaluate(settings=>window.__codexPrismApplyHostState(settings,true),config);
  await page.waitForFunction(()=>document.querySelector('.cp-wp-media')?.currentTime>0,undefined,{timeout:8000});
  const video=page.locator('video.cp-wp-media');
  await video.evaluate(v=>{
    window.videoAtStart=v;window.firstTime=v.currentTime;window.originalSource=v.src;
    window.timelineSeeks=0;v.addEventListener('seeking',()=>timelineSeeks++);
  });
  await move(page,195,430);
  await trigger(page).click();
  const toggle=page.getByRole('switch',{name:'侧聊背景'});
  await toggle.click();await toggle.click();
  await page.keyboard.press('Escape');
  await page.locator('#chat').evaluate(n=>n.dataset.tabId='file:preview');await tick(page);
  await page.locator('#chat').evaluate(n=>n.dataset.tabId='sidechat:work:demo');await tick(page);
  await set(page,{...options,smartVideo:false});
  await set(page,options);
  await page.waitForFunction(()=>videoAtStart.currentTime>firstTime+.25,undefined,{timeout:4500});
  assert.equal(await page.locator('video').count(),1);
  assert.equal(await page.locator('#codex-prism-wallpaper-layer').count(),1);
  assert.deepEqual(await video.evaluate(v=>[v===videoAtStart,v.src===originalSource,v.paused,v.playbackRate,timelineSeeks,
    v.videoWidth,v.videoHeight,window.__codexPrismIncomingMedia]),[true,true,false,1,0,1920,1080,undefined]);
  assert.equal(await page.locator('#stack').evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(0, 0, 0, 0)');
  assert.deepEqual(await page.evaluate(()=>messages.map(m=>m.type)),['requestSync']);
});
