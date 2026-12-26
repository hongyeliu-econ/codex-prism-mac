/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Local reading and paint regressions.
 * Run with node --test test/prism-reading.browser.mjs. Uses a new offline
 * profile and a simulated app. Never connect to a running chat window. */
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {normalizeConfig} from '../src/config/schema.mjs';
import {compileRuntimeBundle, readUpdateFiles, BASE_VERSION} from '../src/runtime/bundle-compiler.mjs';

const {chromium}=createRequire(import.meta.url)('playwright-core');
let browser;
before(async()=>{
  const target=process.env.PRISM_BROWSER_PATH ? {executablePath:process.env.PRISM_BROWSER_PATH} : {channel:'chrome'};
  browser=await chromium.launch({...target,headless:true,chromiumSandbox:true,
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
});
after(()=>browser?.close());
const html=`<!doctype html><html lang="zh-CN" data-theme="light"><meta charset="utf-8">
<style>
  *{box-sizing:border-box}body{margin:0}body,#root,[data-app-shell-frame],main{height:100vh}
  [data-theme=light]{color-scheme:light;--color-text:#1a1c1f;--color-text-prose:#1a1c1f;--color-surface:#fff}
  [data-theme=dark]{color-scheme:dark;--color-text:#dedede;--color-text-prose:#dedede;--color-surface:#101010}
  [data-app-shell-surface-backing]::before{content:"";position:absolute;inset:0;background:white}
  main{position:relative;display:flex}#thread{flex:1}#right{width:200px}
  [data-d-component=text],.katex{color:var(--color-text-prose)}
  th{background:var(--color-surface);color:var(--color-text)}
  #island{color:var(--color-text);background:var(--color-surface)}
  .hljs-keyword{color:var(--color-codex-syntax-keyword)}
  .cumberbatch-content{opacity:var(--composer-editor-placeholder-opacity,.5)}
</style><body><div id="root"><div data-app-shell-frame>
  <header data-app-shell-titlebar="true"></header><div data-app-shell-surface-backing></div>
  <main data-app-shell-main-surface><div data-app-shell-main-pane id="thread">
    <div data-app-action-timeline-scroll><div data-turn-transcript>
      <div data-theme="light">
        <div data-markdown-text-style="assistant-message" data-theme="light" id="md">回答
          <div data-markdown-copy="code-block"><pre><code><span class="hljs-keyword">return</span> 1</code></pre></div>
        </div>
        <div data-dil-response data-theme="light">
          <div data-d-component="text">阅读 <span class="katex">x²</span></div>
          <table><tr><th>样本数</th></tr></table>
          <div data-dil-visual-slot data-theme="light" id="island">independent</div>
        </div>
      </div>
    </div></div>
    <section data-composer-surface-variant="default"><div data-composer-input-layout>
      <div class="ProseMirror" contenteditable="true"><p data-placeholder><span data-cumberbatch><span class="cumberbatch-content">提问</span></span></p></div>
    </div></section>
  </div><aside id="right" data-app-shell-main-pane>Preview</aside></main>
</div></div></body></html>`;
const wallpaper={enabled:true,scene:'dune',dim:21,blur:3,panelAlpha:51,bubbleAlpha:48,convOverlay:17};
const settings={themeMode:'dark',darkPalette:'obsidian',language:'zh-CN',motionLevel:'off',
  mascot:{enabled:false},intensity:0,wallpaper};
const key='codex-prism:reading-v1';
async function fixture(t, cfg={}, compiler=compileRuntimeBundle) {
  const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:1200,height:720}});
  const errors=[];
  await context.route('**/*',route=>{
    if(route.request().url()==='https://prism.invalid/index.html')
      return route.fulfill({contentType:'text/html',body:html});
    errors.push(route.request().resourceType());return route.abort();
  });
  t.after(async()=>{await context.close();assert.deepEqual(errors,[]);});
  const {script}=compiler({...settings,...cfg});
  const create=async()=>{
    const page=await context.newPage();
    page.setDefaultTimeout(3500);
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('https://prism.invalid/index.html');
    await page.evaluate(source=>{
      window.messages=[];
      window.__codexPrismHostCall=raw=>window.messages.push(JSON.parse(raw));
      Function('location',source)({protocol:'app:',host:'-',pathname:'/index.html',search:''});
    },script);
    await page.locator('#codex-prism-dock-host').waitFor({state:'attached'});
    return page;
  };
  return {page:await create(),create};
}
const update=(page,patch)=>page.evaluate(cfg=>window.__codexPrismApplyHostState(cfg,false),normalizeConfig({...settings,...patch}));
const tone=page=>page.evaluate(()=>[...document.querySelectorAll('#md,[data-d-component="text"],.katex,th,.ProseMirror')].map(el=>getComputedStyle(el).color));
const reading=page=>page.locator('html').getAttribute('data-codex-prism-reading');
const mask=page=>page.locator('#thread').evaluate(el=>getComputedStyle(el).backgroundImage);
const control=page=>page.getByRole('group',{name:'阅读对比度'});

test('nested reply themes, late rendering, four palettes and an independent card',async t=>{
  const {page}=await fixture(t);
  const colors={obsidian:[241,242,245],warm:[245,240,230],crystal:[16,24,39],alabaster:[31,24,19]};
  for(const [name,rgb] of Object.entries(colors)){
    const dark=['obsidian','warm'].includes(name);
    await page.evaluate(value=>document.querySelectorAll('[data-theme]:not(#island)').forEach(n=>n.dataset.theme=value),dark?'light':'dark');
    await update(page,dark?{themeMode:'dark',darkPalette:name}:{themeMode:'light',lightPreset:name});
    const ink='rgb('+rgb.join(', ')+')';
    assert.deepEqual(await tone(page),Array(5).fill(ink));
    assert.equal(await page.locator('#island').evaluate(n=>getComputedStyle(n).color),'rgb(26, 28, 31)');
    assert.equal(await page.locator('.cumberbatch-content').evaluate(n=>getComputedStyle(n).opacity),'1');
    assert.notEqual(await page.locator('.hljs-keyword').evaluate(n=>getComputedStyle(n).color),ink);
    assert.equal(await page.locator('[data-app-shell-surface-backing]').evaluate(n=>getComputedStyle(n,'::before').backgroundColor),'rgba(0, 0, 0, 0)');
    assert.equal(await page.evaluate(()=>{
      const n=document.createElement('div');
      n.dataset.dComponent='text';document.querySelector('[data-dil-response]').append(n);
      const result=getComputedStyle(n).color;n.remove();return result;
    }),ink);
  }
  await update(page,{themeMode:'dark',darkPalette:'host'});
  assert.equal((await tone(page))[1],'rgb(222, 222, 222)');
  assert.equal(await mask(page),'none');
  await update(page,{enabled:false});
  assert.equal(await reading(page),null);
  assert.equal(await page.locator('[data-app-shell-surface-backing]').evaluate(n=>getComputedStyle(n,'::before').backgroundColor),'rgb(255, 255, 255)');
  await page.evaluate(()=>window.__codexPrismDispose());
  assert.deepEqual(await page.evaluate(()=>[...document.documentElement.attributes].filter(a=>a.name.startsWith('data-codex-prism-'))),[]);
  assert.equal(await page.locator('#codex-prism-styles,#codex-prism-dock-host,#codex-prism-wallpaper-layer').count(),0);
});

test('a chat veil follows the chat column, never the file pane, and clears when empty',async t=>{
  const {page}=await fixture(t);
  assert.equal(await reading(page),'auto');
  const initial=await mask(page);
  assert.match(initial,/linear-gradient/);
  const size=()=>page.locator('#thread').boundingBox();
  const before=await size();
  await page.keyboard.press('Alt+Shift+p');
  await control(page).getByRole('button',{name:'增强'}).click();
  assert.notEqual(await mask(page),initial);
  assert.equal(await page.locator('#right').evaluate(n=>getComputedStyle(n).backgroundImage),'none');
  await control(page).getByRole('button',{name:'手动'}).click();
  assert.equal(await mask(page),'none');
  assert.equal((await tone(page))[1],'rgb(241, 242, 245)');
  await control(page).getByRole('button',{name:'自动'}).click();
  await page.keyboard.press('Alt+Shift+p');
  assert.equal(await mask(page),initial);
  assert.deepEqual(await size(),before);
  await page.evaluate(()=>document.querySelector('[data-turn-transcript]').remove());
  assert.equal(await mask(page),'none');
  await page.evaluate(()=>document.querySelector('#thread').insertAdjacentHTML('afterbegin','<div data-turn-transcript></div>'));
  assert.equal(await mask(page),initial);
  await page.evaluate(()=>document.querySelectorAll('[data-app-shell-main-pane]').forEach(el=>el.removeAttribute('data-app-shell-main-pane')));
  assert.equal(await page.locator('[data-app-shell-main-surface]').evaluate(n=>getComputedStyle(n).backgroundImage.match(/linear-gradient/g)?.length),2);
  await update(page,{wallpaper:{enabled:false}});
  assert.equal(await page.locator('#codex-prism-wallpaper-layer').count(),0);
});

test('reading preference is local, validated, shared across windows and resettable',async t=>{
  const {page,create}=await fixture(t);
  const other=await create();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
  await page.keyboard.press('Alt+Shift+p');
  const high=control(page).getByRole('button',{name:'增强'});
  await high.press('Enter');
  assert.equal(await high.getAttribute('aria-pressed'),'true');
  await other.waitForSelector('html[data-codex-prism-reading=strong]');
  assert.equal(await reading(await create()),'strong');
  assert.deepEqual(await page.evaluate(()=>messages.map(m=>m.type)),['requestSync']);
  await other.evaluate(k=>localStorage.setItem(k,'invalid'),key);
  await page.waitForSelector('html[data-codex-prism-reading=auto]');
  await page.locator('[data-tab=wallpaper]').click();
  await control(page).getByRole('button',{name:'手动'}).click();
  await other.waitForSelector('html[data-codex-prism-reading=manual]');
  await page.locator('[data-tab=system]').click();
  await page.getByRole('button',{name:'重置界面设置'}).click();
  await page.getByRole('button',{name:'重置',exact:true}).click();
  await other.waitForSelector('html[data-codex-prism-reading=auto]');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
  assert.deepEqual(await page.evaluate(()=>messages.map(m=>m.type)),['requestSync','resetConfig']);
});

test('auto uses the OS only when the host has no explicit theme',async t=>{
  const {page}=await fixture(t,{themeMode:'auto'});
  const theme=async value=>page.waitForSelector('html[data-codex-prism-theme='+value+']');
  await page.emulateMedia({colorScheme:'dark'});await theme('light');
  await page.evaluate(()=>document.documentElement.removeAttribute('data-theme'));await theme('dark');
  await page.emulateMedia({colorScheme:'light'});await theme('light');
  await update(page,{themeMode:'dark'});
  await page.evaluate(()=>document.documentElement.dataset.theme='light');await theme('dark');
});

test('120 live slider changes use paint only, followed by five normal commits',async t=>{
  const {page}=await fixture(t);
  await page.keyboard.press('Alt+Shift+p');
  await page.locator('[data-tab=wallpaper]').click();
  const metrics=await page.evaluate(()=>{
    const root=document.getElementById('root'), dock=document.getElementById('codex-prism-dock-host').shadowRoot;
    const media=document.querySelector('.cp-wp-media'), query=root.querySelectorAll;
    let visits=0,preview=0,commits=0,steps=0;
    root.querySelectorAll=function(sel){
      if(sel==='[data-composer-surface-variant]')visits++;
      return query.call(this,sel);
    };
    const names={dim:'dim',blur:'blur',panelAlpha:'panel-alpha',bubbleAlpha:'bubble-alpha',convOverlay:'conv-overlay'};
    try {
      for (const [key,name] of Object.entries(names)){
        const ctl=dock.querySelector('input[data-focus='+key+']');
        visits=0;
        for (let n=1;n<=24;n++){
          ctl.value=String(n);ctl.dispatchEvent(new Event('input',{bubbles:true}));
          const val=document.documentElement.style.getPropertyValue('--codex-prism-'+name);
          if(val===(key==='blur'?n+'px':String(n/100)))steps++;
        }
        preview+=visits;visits=0;
        ctl.dispatchEvent(new Event('change',{bubbles:true}));commits+=visits;
      }
    } finally {root.querySelectorAll=query;}
    return {preview,commits,steps,same:media===document.querySelector('.cp-wp-media'),
      types:messages.map(m=>m.type),keys:messages.filter(m=>m.patch).map(m=>Object.keys(m.patch.wallpaper))};
  });
  assert.equal(metrics.preview,0);
  assert.equal(metrics.steps,120);
  assert.ok(metrics.same);
  assert.deepEqual(metrics.types,['requestSync',...Array(5).fill('patchConfig')]);
  assert.deepEqual(metrics.keys,[['dim'],['blur'],['panelAlpha'],['bubbleAlpha'],['convOverlay']]);
  assert.ok(metrics.commits>0);
});

test('code blocks with a native theme keep readable source, streamed tails and editor ink',async t=>{
  const {page}=await fixture(t);
  // The desktop app inserts an additional theme stylesheet at runtime.
  // A local [data-theme] resets the ink even if the outer reply is correct.
  await page.addStyleTag({content:`
    @layer theme {
      [data-theme="light"]{--app-color-text-foreground:#0d0d0d;--app-color-background-surface:#fcfcfc}
      [data-theme="dark"]{--app-color-text-foreground:#ededed;--app-color-background-surface:#000}
    }
    [data-code-block][data-theme]{
      --color-text:var(--app-color-text-foreground);--color-surface:var(--app-color-background-surface);
      --color-codex-editor-cursor:var(--app-color-text-foreground);background:var(--color-surface)
    }
    .text-default,.cm-editor{color:var(--color-text)}
    .cm-content{caret-color:var(--color-codex-editor-cursor)}
    .hljs-comment{color:var(--color-codex-syntax-comment)}
    .hljs-string{color:var(--color-codex-syntax-string)}
    .hljs-variable{color:var(--color-codex-syntax-variable)}
    .hljs-deletion{color:var(--color-codex-syntax-error)}
    .text-codex-syntax-name{color:var(--color-codex-syntax-name)}
    .text-codex-syntax-literal{color:var(--color-codex-syntax-literal)}
    .text-codex-syntax-attribute{color:var(--color-codex-syntax-attribute)}
  `});
  const root='<div class="text-default" data-code-block data-theme="light" data-markdown-copy="code-block">';
  await page.locator('#md').evaluate((el,start)=>{
    el.insertAdjacentHTML('beforeend',start+`
      <div class="text-default" data-markdown-copy="exclude" id="code-title">Python</div>
      <div data-code-block-source><code data-language="python"><span><span class="hljs-keyword" data-token>def</span>
        <span data-token class="hljs-variable">f</span><span id="punct">(a): </span>
        <span class="hljs-string" data-token>"sample"</span> <span class="hljs-comment" data-token># 注释</span></span></code></div>
      <div data-code-block-preview><div data-theme="light" class="text-default" id="untouched">preview</div></div></div>`);
  },root);
  await page.locator('[data-dil-response]').evaluate((el,start)=>{
    el.insertAdjacentHTML('beforeend','<div data-theme="light">'+start+`
      <div class="chatgpt-code-scrollport"><pre class="text-default"><code id="stream"><span data-token class="text-codex-syntax-name">div</span>
        <span class="text-codex-syntax-attribute" data-token>title</span>
        <span class="text-codex-syntax-literal" data-token>42</span><span class="hljs-deletion" data-token>-</span></code></pre></div>
      <div class="cm-editor"><div class="cm-content" id="edit">plaintext</div></div></div></div>`);
  },root);
  await page.locator('#stream').evaluate(el=>el.append('plain text'));
  await page.locator('#island,#right').evaluateAll((els,start)=>{
    for (const el of els) el.insertAdjacentHTML('beforeend',start+'<code data-external>widget</code></div>');
  },root);
  const source='#code-title,#punct,#stream,#edit';
  const color=n=>getComputedStyle(n).color;
  const colors=sel=>page.locator(sel).evaluateAll(els=>els.map(n=>getComputedStyle(n).color));
  for (const [name,ink,dark] of [['obsidian','rgb(241, 242, 245)',true],['crystal','rgb(16, 24, 39)',false],
    ['warm','rgb(245, 240, 230)',true],['alabaster','rgb(31, 24, 19)',false]]){
    await page.locator('[data-code-block]:not(#island *,#right *)').evaluateAll((els,theme)=>{
      for (const el of els) el.dataset.theme=theme;
    },dark?'light':'dark');
    await update(page,dark?{themeMode:'dark',darkPalette:name}:{themeMode:'light',lightPreset:name});
    assert.deepEqual(await colors(source),Array(4).fill(ink),name);
    assert.equal(await page.locator('#edit').evaluate(el=>getComputedStyle(el).caretColor),ink);
    const syntax=await colors('[data-token]');
    assert.equal(new Set([...syntax,ink]).size,9);
    for(const value of syntax){
      const [r,g,b]=value.match(/\d+/g).map(Number);
      assert.ok((.2126*r+.7152*g+.0722*b>140)===dark,name+' '+value);
    }
    assert.deepEqual(await colors('[data-external]'),Array(2).fill('rgb(13, 13, 13)'));
    assert.equal(await page.locator('#untouched').evaluate(color),'rgb(26, 28, 31)');
  }
  await update(page,{themeMode:'dark',darkPalette:'host'});
  assert.deepEqual(await colors(source),Array(4).fill('rgb(237, 237, 237)'));
  await update(page,{enabled:false});
  assert.deepEqual(await colors(source),Array(4).fill('rgb(237, 237, 237)'));
});

test('light reading covers split columns and the home composer when the host width is unset',async t=>{
  const {page}=await fixture(t);
  const state=()=>page.evaluate(()=>{
    const get=sel=>getComputedStyle(document.querySelector(sel));
    const css=get('#thread');
    return {floor:+css.getPropertyValue('--cp-floor'),side:+css.getPropertyValue('--cp-side-floor'),
      pane:css.backgroundImage,right:get('#right').backgroundImage,shadow:get('#md')?.textShadow};
  });
  for (const lightPreset of ['crystal','alabaster']) {
    const light={themeMode:'light',lightPreset,wallpaper:{...wallpaper,dim:0,convOverlay:0,panelAlpha:0}};
    await update(page,light);
    for (const w of ['none','40rem','60rem','1200px','86%']) {
      await page.locator('#thread').evaluate((n,v)=>n.style.setProperty('--thread-content-max-width',v),w);
      const snapshot=await state();
      assert.match(snapshot.pane,/linear-gradient/);
      const edge=await page.locator('#thread').evaluate(n=>{
        const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
        ctx.fillStyle='transparent';
        ctx.fillStyle=getComputedStyle(n).getPropertyValue('--cp-veil-edge');
        ctx.fillRect(0,0,1,1);return ctx.getImageData(0,0,1,1).data[3]/255;
      });
      assert.ok(edge>=.69 && edge<snapshot.floor);
      assert.equal(snapshot.shadow,'none');
      assert.equal(snapshot.right,'none');
      assert.ok(snapshot.floor>=.75 && snapshot.side>=.78);
    }
    await page.keyboard.press('Alt+Shift+p');
    await control(page).getByRole('button',{name:'增强'}).click();
    const strong=await state();
    assert.ok(strong.floor>.83&&strong.side>.80);
    await control(page).getByRole('button',{name:'手动'}).click();
    assert.equal(await mask(page),'none');
    await control(page).getByRole('button',{name:'自动'}).click();
    await page.keyboard.press('Alt+Shift+p');
  }
  await page.locator('[data-turn-transcript]').evaluate(n=>n.remove());
  assert.equal(await mask(page),'none');
  await page.locator('#thread [data-composer-surface-variant]').evaluate(n=>n.dataset.composerPlacement='home');
  assert.match(await mask(page),/linear-gradient/);
  await page.emulateMedia({forcedColors:'active'});
  assert.equal(await mask(page),'none');
  await page.emulateMedia({forcedColors:'none'});
  await update(page,{themeMode:'light',lightPreset:'host'});
  assert.equal(await mask(page),'none');
  await update(page,{themeMode:'dark'});
  assert.equal(await mask(page),'none');
});

if(process.env.PRISM_PREVIOUS_DIR) test('previous daemon compiles and mounts the local renderer on a simulated window',async t=>{
  const {compileRuntimeBundle:prior}=await import(pathToFileURL(path.join(process.env.PRISM_PREVIOUS_DIR,'src/runtime/bundle-compiler.mjs')));
  const {page}=await fixture(t,{},cfg=>prior(cfg,{version:BASE_VERSION,files:readUpdateFiles()}));
  assert.deepEqual(await tone(page),Array(5).fill('rgb(241, 242, 245)'));
  assert.equal(await reading(page),'auto');
  assert.match(await mask(page),/linear-gradient/);
});
