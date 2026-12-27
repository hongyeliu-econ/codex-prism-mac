/* Codex Prism R7 · Added 2026-12-27 · GPL-3.0-only · See NOTICE
 * Shared offline test harness. All documents are synthetic. */
import {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {compileRuntimeBundle} from '../src/runtime/bundle-compiler.mjs';
import {normalizeConfig} from '../src/config/schema.mjs';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const launch = process.env.PRISM_BROWSER_PATH
  ? { executablePath:process.env.PRISM_BROWSER_PATH } : { channel:'chrome' };
let browser;
const offline={offline:true,serviceWorkers:'block'};
before(async () => { browser = await chromium.launch({ ...launch, headless:true,chromiumSandbox:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND'] }); });
after(async () => { await browser?.close(); });

// The windows app paints a sibling behind main and two inset pseudo-elements
// on a wrapper outside the footer. A simple <main> fixture misses all three.
const html = `<!doctype html><html data-theme="dark" lang="zh-CN"><style>
  *{box-sizing:border-box} body,p{margin:0} body{font:14px/20px system-ui}
  [data-app-shell-frame]{display:flex;height:100vh;padding-top:36px}
  header{position:absolute;inset:0 0 auto;height:36px}
  [data-app-shell-surface-backing]{position:absolute;inset:36px 0 0 268px;background:#0e0e11}
  aside{width:268px} main{flex:1;position:relative;isolation:isolate}
  [data-app-shell-fade]{position:absolute;inset:46px 0 auto;height:40px;background:linear-gradient(#0e0e11,transparent)}
  .host-footer{position:absolute;inset:auto 0 0;pointer-events:none}
  .host-footer::before,.host-footer::after{content:"";position:absolute;inset:49px 16px 16px;background:linear-gradient(transparent,#0e0e11)}
  .host-footer::after{inset:auto 16px 0;height:16px;background:#0e0e11}
  [data-thread-scroll-footer]{position:relative;padding:0 16px 16px}
  [data-composer-surface-variant]{position:relative;pointer-events:auto;margin:auto;max-width:736px;min-height:98px;padding-top:12px}
  [data-composer-input-layout]{overflow:auto;padding:0 12px;max-height:72px}
  /* Desktop applies its two-row minimum to every child, including overlays. */
  [data-rich-text-layout] > * {min-height:var(--composer-editor-min-height,40px)}
  .vertical-scroll-fade-mask {mask-image:linear-gradient(black calc(100% - 10px),transparent)}
  .ProseMirror{min-height:40px;outline:0;white-space:pre-wrap;overflow-wrap:anywhere}
</style><div id="root"><div data-app-shell-frame data-app-shell-page-surface="true">
  <header data-app-shell-titlebar></header><div data-app-shell-surface-backing></div>
  <aside data-app-shell-left-panel-appearance></aside><main data-app-shell-main-surface>
  <div data-app-shell-fade="true"></div><div data-app-action-timeline-scroll>
    <div class="host-footer"><div data-thread-scroll-footer><div data-thread-composer-backdrop>
      <div data-composer-placement="thread"><div data-composer-surface-variant="default">
        <div data-composer-input-layout data-rich-text-layout class="vertical-scroll-fade-mask"><div class="ProseMirror" contenteditable="true"><p><br></p></div></div>
      </div></div>
    </div></div></div>
  </div></main></div></div></html>`;


async function fixture(t, settings={}, markup=html, opts={}) {
  const {viewport={width:1440,height:830},deviceScaleFactor=1,storage={},pathname='/index.html',context,compile=compileRuntimeBundle,prepare}=opts;
  const page = context ? await context.newPage() : await browser.newPage({...offline,viewport,deviceScaleFactor});
  if(context)await page.setViewportSize(viewport);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{ await page.close();assert.deepEqual(errors,[]); });
  page.setDefaultTimeout(5000);
  const url='https://prism.invalid'+pathname;
  await page.route(url,r=>r.fulfill({contentType:'text/html; charset=utf-8',body:markup}));
  await page.goto(url);
  if(Object.keys(storage).length) await page.evaluate(values=>{for (const [k,v] of Object.entries(values))localStorage.setItem(k,v);},storage);
  if(prepare)await prepare(page);
  const {script}=compile({motionLevel:'ultra',mascot:{enabled:false},...settings});
  await page.evaluate(({script,pathname})=>{
    window.__codexPrismHostCall=()=>{};
    Function('location',script)({protocol:'app:',host:'-',pathname,search:''});
  },{script,pathname});
  await page.waitForSelector('#codex-prism-dock-host',{state:'attached'});
  return page;
}
// Replaces settings as a full daemon snapshot. Pass all options to retain.
const hostPatch=(page,settings)=>page.evaluate(cfg=>window.__codexPrismApplyHostState(cfg,false),normalizeConfig(settings));
const frames=(page,count=2)=>page.evaluate(n=>new Promise(resolve=>{
  const step=()=>--n>0?requestAnimationFrame(step):resolve();
  requestAnimationFrame(step);
}),count);
export {browser,offline,fixture,html,hostPatch,frames};
