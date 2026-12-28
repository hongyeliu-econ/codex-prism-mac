/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE
 * Synthetic home, cache counters, sampling and cached composer labels. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {browser,offline,fixture,html,frames,hostPatch} from './r7-harness.mjs';

const prefs='codex-prism:heat-v2',daily='codex-prism:heat-days-v2',samples='codex-prism:usage-samples-v1';
const config={language:'en',motionLevel:'off',mascot:{enabled:false},intensity:0,cacheHitRate:true,outputTps:true};
const home=html.replace('class="host-footer"','style="margin:50px auto"')
  .replace('<div data-thread-scroll-footer>','<div data-home-footer>')
  .replace('data-composer-placement="thread"','data-composer-placement="home"');
const enabled={[prefs]:JSON.stringify({enabled:true,show:true,range:'7',revision:1})};
const scope='#codex-prism-heatmap';
const totals=(p,n)=>p.waitForFunction(n=>document.querySelector('[data-total]')?.dataset.total===String(n),n);
const metrics=p=>p.locator(scope+' .cp-heat-averages strong').allTextContents();
const show=(p,chart)=>p.locator(scope+' button[data-chart="'+chart+'"]').click();
const prepare=p=>p.clock.setFixedTime(new Date('2026-12-30T19:00:00Z'));
async function shared(t){
  const context=await browser.newContext({...offline,timezoneId:'America/Los_Angeles'});
  t.after(()=>context.close());
  return (storage,pathname)=>fixture(t,config,home,{context,storage,pathname,prepare});
}
async function report(p,inputTokens,cachedInputTokens,outputTokens,turnId='private-turn',threadId='private-chat') {
  await p.evaluate(({turnId,threadId,total})=>{
    const data={type:'mcp-notification',method:'thread/tokenUsage/updated',hostId:'local',
      params:{threadId,turnId,tokenUsage:{total},text:'not a message to keep'}};
    dispatchEvent(new MessageEvent('message',{origin:location.origin,source:window,data}));
  },{turnId,threadId,total:{inputTokens,cachedInputTokens,outputTokens}});
}
test('weekly buckets clip at Monday boundaries, reuse R7 totals and skip missing or stale sample ratios',async t=>{
  const page=await shared(t);
  const p=await page({...enabled,
    [daily]:JSON.stringify({'2026-12-22':[40,30,10,1],'2026-12-24':[100,90,10,1],
      '2026-12-27':[300,280,20,1],'2026-12-28':[100,90,10,1],'2026-12-30':[1100,900,200,1]}),
    [samples]:JSON.stringify({revision:1,days:{'2026-12-24':[99,10,10,10,500],'2026-12-27':[300,100,10,20,1000],
      '2026-12-30':[1100,900,810,200,4000]}})});
  await totals(p,1600);
  assert.deepEqual(await metrics(p),['44 TPS','82%']);
  await show(p,'day');
  const chart=p.locator(scope+' .cp-heat-bars');
  await chart.waitFor();
  assert.equal(await chart.locator('[data-day]').count(),7);
  await chart.locator('[data-day]').first().focus();
  assert.deepEqual(await metrics(p),['—','—']);
  await show(p,'week');
  await p.waitForSelector(scope+'[data-chart=week]');
  assert.deepEqual(await chart.locator('[data-day]').evaluateAll(bars=>bars.map(n=>n.dataset.count)),['400','1200']);
  await chart.locator('[data-day]').first().focus();
  assert.deepEqual(await metrics(p),['20 TPS','10%']);
  await hostPatch(p,{...config,language:'zh-CN'});
  await p.getByRole('button',{name:'按周',exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.day),'2026-12-27');
  assert.deepEqual(await metrics(p),['20 TPS','10%']);
  await p.keyboard.press('End');assert.deepEqual(await metrics(p),['50 TPS','90%']);
  await p.keyboard.press('Escape');assert.deepEqual(await metrics(p),['44 TPS','82%']);
  await p.setViewportSize({width:560,height:750});await frames(p,4);
  assert.ok(await p.locator(scope).evaluate(n=>n.getBoundingClientRect().height>0 && n.scrollWidth<=n.clientWidth+1));
  await show(p,'heat');await p.waitForSelector(scope+'[data-chart=heat]');
  assert.equal(await chart.count(),0);
});
test('mirrored cumulative cache and time samples count once, exclude turn changes and clear with history',async t=>{
  const page=await shared(t),a=await page(enabled),b=await page(undefined,'/detached-window.html');
  const both=async fn=>Promise.all([a,b].map(fn));
  await both(p=>totals(p,0));
  await both(p=>report(p,1000,500,100));
  await both(p=>p.clock.setFixedTime(new Date('2026-12-30T19:00:02Z')));
  await both(p=>report(p,1100,575,140));
  await both(p=>totals(p,140));
  for(const p of [a,b])assert.deepEqual(await metrics(p),['20 TPS','75%']);
  await report(b,1300,600,220,'next');await totals(a,420);
  await report(a,1400,9999,225,'next');await totals(a,525);
  assert.deepEqual(await metrics(a),['20 TPS','33.3%']);
  const saved=await a.evaluate(([a,b])=>[JSON.parse(localStorage.getItem(a)),JSON.parse(localStorage.getItem(b))],[daily,samples]);
  assert.deepEqual(saved,[{'2026-12-30':[525,400,125,1]},{revision:1,days:{'2026-12-30':[525,300,100,40,2000]}}]);
  assert.doesNotMatch(await a.evaluate(()=>JSON.stringify(localStorage)),/private-|not a message/);
  await a.keyboard.press('Alt+Shift+p');await a.locator('[data-tab=appearance]').click();
  const toggle=a.getByRole('switch',{name:'Track daily token usage'});
  for(const checked of [false,true]){
    await toggle.click();
    await b.waitForFunction(({prefs,checked})=>JSON.parse(localStorage.getItem(prefs)).enabled===checked,{prefs,checked});
    await frames(b,3);assert.deepEqual(await metrics(b),['20 TPS','33.3%']);
  }
  await a.getByRole('button',{name:'Clear history',exact:true}).click();
  await a.getByRole('button',{name:'Clear data',exact:true}).click();
  await both(p=>totals(p,0));
  assert.deepEqual(await metrics(b),['—','—']);
  assert.equal(await a.evaluate(k=>localStorage.getItem(k),samples),null);
});
test('an R7 clear and identical new total cannot revive an older R8 sample',async t=>{
  const page=await shared(t);
  const p=await page({...enabled,[daily]:JSON.stringify({'2026-12-30':[140,100,40,1]}),
    [samples]:JSON.stringify({revision:0,days:{'2026-12-30':[140,100,75,40,2000]}})});
  await totals(p,140);
  assert.deepEqual(await metrics(p),['—','—']);
  await p.waitForFunction(k=>localStorage.getItem(k)===null,samples);
});
test('cache changes update the original text node in place',async t=>{
  const body=html.replace('</aside>','<div data-app-action-sidebar-thread-id="local:private-chat" data-app-action-sidebar-thread-selected="true"></div></aside>')
    .replace('<p><br></p></div></div>','<p><br></p></div></div><span data-context-usage aria-label="Context usage 60%"></span>');
  const p=await fixture(t,config,body);
  await p.waitForSelector('.cp-usage-cache b',{state:'attached'});
  await p.evaluate(()=>window.originalCache=document.querySelector('.cp-usage-cache b').firstChild);
  await report(p,100,67,5);await frames(p,5);
  assert.deepEqual(await p.evaluate(()=>[originalCache.data,originalCache===document.querySelector('.cp-usage-cache b').firstChild]),['67%',true]);
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),samples),null);
});
