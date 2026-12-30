/* Codex Prism R9 · Added 2026-12-30 · GPL-3.0-only · See NOTICE
 * Offline synthetic owner, settings, reroute and token reports only. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {browser,fixture,frames,html,offline,hostPatch} from './r7-harness.mjs';

const prefs='codex-prism:heat-v2',history='codex-prism:heat-days-v2',models='codex-prism:usage-models-v1';
const active={[prefs]:JSON.stringify({enabled:true,show:true,range:'7',revision:1})};
const settings={language:'en',motionLevel:'off',intensity:0,mascot:{enabled:false}};
const home=html.replace('class="host-footer"','style="margin:48px auto"')
  .replace('<div data-thread-scroll-footer>','<div data-home-footer>')
  .replace('data-composer-placement="thread"','data-composer-placement="home"');
const root='#codex-prism-heatmap';
const rows='.cp-model-group > .cp-model-line';
const wait=(p,n)=>p.waitForFunction(n=>document.querySelector('[data-total]')?.dataset.total===String(n),n);
const counts=p=>p.locator(rows).evaluateAll(all=>all.map(n=>[n.firstChild.textContent,Number(n.dataset.tokens)]));
const tick=(p,seconds)=>p.clock.setFixedTime(new Date(Date.UTC(2026,11,30,13,0,seconds)));
async function open(t,storage=active,context){
  const p=await fixture(t,settings,home,{storage,context,prepare:p=>tick(p,0)});
  await p.locator(root+' button[data-chart=models]').click();
  await p.locator('.cp-model-list').waitFor();
  await p.evaluate(()=>{
    window.send=(method,params,hostId='local',source=window)=>{
      const data={type:'mcp-notification',method,hostId,params};
      dispatchEvent(new MessageEvent('message',{source,origin:location.origin,data}));
    };
    window.begin=(threadId,turnId)=>send('turn/started',{threadId,turn:{id:turnId,startedAtMs:Date.now()}});
    window.report=(threadId,turnId,inputTokens,outputTokens,cachedInputTokens,previous=[0,0,0])=>{
      const total={inputTokens,outputTokens,cachedInputTokens};
      const last={inputTokens:inputTokens-previous[0],outputTokens:outputTokens-previous[1],cachedInputTokens:cachedInputTokens-previous[2]};
      send('thread/tokenUsage/updated',{threadId,turnId,tokenUsage:{total,last}});
    };
  });
  return p;
}

test('per-model totals keep settings fixed per turn and expose weighted effort detail without clipping',async t=>{
  const p=await open(t);
  await p.evaluate(()=>{
    send('thread/started',{thread:{id:'sample',model:'gpt-6.1-terra',reasoningEffort:'high'}});
    begin('sample','first');report('sample','first',100,20,80);
  });
  await wait(p,120);await tick(p,2);
  await p.evaluate(()=>{
    send('thread/settings/updated',{threadId:'sample',threadSettings:{
      collaborationMode:{settings:{model:'gpt-6.1-terra',reasoning_effort:'low'}}}});
    report('sample','first',200,60,150,[100,20,80]);
    begin('sample','second');report('sample','second',300,100,220,[200,60,150]);
  });
  await wait(p,400);
  assert.deepEqual(await counts(p),[['GPT-6.1 Terra',400]]);
  const first=p.locator(rows).first();
  assert.match(await first.getAttribute('aria-label'),/100%.*TPS 20.*73.3%/);
  await first.focus();await p.keyboard.press('Enter');
  const high=p.locator('[data-effort=high]');
  assert.equal(await high.getAttribute('data-tokens'),'260');
  assert.match(await high.getAttribute('aria-label'),/65%.*TPS 20.*75%/);
  assert.equal(await p.locator('[data-effort=low]').getAttribute('data-tokens'),'140');
  await tick(p,3);await p.evaluate(()=>report('sample','second',310,120,225,[300,100,220]));
  await wait(p,430);
  assert.ok(await first.evaluate(n=>n===document.activeElement && n.getAttribute('aria-expanded')==='true'));
  await p.keyboard.press('Escape');assert.ok(await high.isHidden());
  await hostPatch(p,{...settings,language:'zh-CN',themeMode:'light'});
  await p.setViewportSize({width:560,height:735});
  await p.locator(rows).first().click();await frames(p,4);
  assert.equal(await high.locator('span').first().textContent(),'高');
  await p.evaluate(()=>{
    for(const [i,effort] of ['max','ultra','persistent','custom-effort'].entries()){
      const id='extra'+i;
      send('thread/settings/updated',{threadId:id,threadSettings:{model:'gpt-6.1-terra',effort}});
      begin(id,'first');report(id,'first',6,4,1);
    }
  });
  await wait(p,470);
  for(const effort of ['max','ultra','persistent','unknown'])
    assert.equal(await p.locator('[data-effort='+effort+']').getAttribute('data-tokens'),'10');
  for(const css of [root,'.cp-model-list'])assert.ok(await p.locator(css).evaluate(n=>n.clientWidth>0 && n.scrollWidth<=n.clientWidth+1));
});

test('mirrored windows store only daily numeric groups, ignore private names and scope reroutes to the right thread',async t=>{
  const context=await browser.newContext(offline);
  t.after(()=>context.close());
  const a=await open(t,active,context),b=await open(t,{},context);
  await Promise.all([a,b].map(p=>p.evaluate(()=>{
    send('thread/settings/updated',{threadId:'private-id',threadSettings:{model:'gpt-5.4',effort:'xhigh'}});
    begin('private-id','shared');report('private-id','shared',80,20,50);
    send('thread/settings/updated',{threadId:'private-second',threadSettings:{model:'gpt-5.4-private-alias',effort:'low'}});
    begin('private-second','shared');report('private-second','shared',20,20,10);
  })));
  await wait(a,140);await wait(b,140);
  await b.evaluate(()=>{
    send('model/rerouted',{threadId:'private-id',turnId:'shared',toModel:'gpt-5.5'});
    report('private-id','shared',120,40,80,[80,20,50]);
    send('model/rerouted',{threadId:'private-second',turnId:'shared',toModel:'gpt-5.5'},'local',null);
    report('private-second','shared',30,30,20,[20,20,10]);
  });
  await wait(a,220);await wait(b,220);
  assert.deepEqual(await counts(a),[['GPT-5.4',100],['GPT-5.5',60],['Unclassified',60]]);
  assert.deepEqual(await counts(b),await counts(a));
  assert.doesNotMatch(await a.evaluate(()=>JSON.stringify(localStorage)),/gpt-|private-|shared|xhigh/i);
  await a.keyboard.press('Alt+Shift+p');await a.locator('[data-tab=appearance]').click();
  const toggle=a.getByRole('switch',{name:'Track daily token usage'});
  for(const checked of [false,true]){
    await toggle.click();
    await b.waitForFunction(([k,c])=>JSON.parse(localStorage.getItem(k)).enabled===c,[prefs,checked]);
    await frames(b,4);assert.deepEqual(await counts(b),[['GPT-5.4',100],['GPT-5.5',60],['Unclassified',60]]);
  }
  await a.getByRole('button',{name:'Clear history',exact:true}).click();
  await a.getByRole('button',{name:'Clear data',exact:true}).click();
  await wait(b,0);assert.equal(await b.evaluate(k=>localStorage.getItem(k),models),null);
  assert.deepEqual(await counts(b),[]);
});

test('a delayed turn start never adopts a newer setting, including mirrored replays',async t=>{
  const context=await browser.newContext(offline);
  t.after(()=>context.close());
  const a=await open(t,active,context),b=await open(t,{},context);
  await tick(a,2);
  await Promise.all([a,b].map(p=>p.evaluate(()=>{
    send('thread/settings/updated',{threadId:'late',threadSettings:{model:'gpt-5.4',effort:'high'}});
  })));
  await tick(a,4);
  await Promise.all([a,b].map(p=>p.evaluate(()=>{
    send('turn/started',{threadId:'late',turn:{id:'older',startedAtMs:Date.now()-3000}});
    report('late','older',80,20,50);
    begin('late','newer');report('late','newer',100,40,60,[80,20,50]);
  })));
  await wait(a,140);await wait(b,140);
  assert.deepEqual(await counts(a),[['GPT-5.4',40],['Unclassified',100]]);
  assert.deepEqual(await counts(b),await counts(a));
  // Force the other window's older reroute to arrive after a fresh
  // same-model confirmation. Its timestamp must still advance the binding.
  await tick(a,5);
  await a.evaluate(()=>{
    send('model/safetyBuffering/updated',{threadId:'late',turnId:'newer',model:'gpt-5.4'});
    report('late','newer',101,40,60,[100,40,60]);
  });
  await wait(b,141);
  await tick(b,4); // Playwright's fixed clock applies to the whole context.
  await b.evaluate(()=>send('model/rerouted',{threadId:'late',turnId:'newer',toModel:'gpt-5.5'}));
  await tick(b,6);
  await b.evaluate(()=>report('late','newer',121,60,70,[101,40,60]));
  await wait(a,181);await wait(b,181);
  assert.deepEqual(await counts(a),[['GPT-5.4',81],['Unclassified',100]]);
  assert.deepEqual(await counts(b),await counts(a));
});

test('a late writer separates the live model from the previous cursor for reroutes and cross-turn gaps',async t=>{
  const context=await browser.newContext(offline);
  t.after(()=>context.close());
  const a=await open(t,active,context);
  await a.evaluate(()=>{
    send('thread/started',{thread:{id:'switch',model:'gpt-5.4',reasoningEffort:'medium'}});
    begin('switch','turn');report('switch','turn',80,20,50);
    send('model/rerouted',{threadId:'switch',turnId:'turn',toModel:'gpt-5.5'});
    begin('one','first');
    send('model/safetyBuffering/updated',{threadId:'one',turnId:'first',model:'gpt-5.4'});
    report('one','first',80,20,50);
  });
  await wait(a,200);
  const b=await open(t,{},context);await wait(b,200);await frames(b,3);
  await a.close();
  await b.waitForFunction(async()=>(await navigator.locks.query()).held.some(lock=>lock.name.startsWith('codex-prism:heat:')));
  await b.evaluate(()=>{
    // The first 200-token jump includes an unseen request before or
    // after rerouting. The next 40 tokens have a stable model binding.
    report('switch','turn',240,60,120,[200,50,100]);
    report('switch','turn',240,60,120,[200,50,100]);
    report('switch','turn',260,80,125,[255,75,120]);
    report('one','first',100,40,65,[80,20,50]);
    send('thread/started',{thread:{id:'one',model:'gpt-5.5',reasoningEffort:'medium'}});
    begin('one','later');report('one','later',200,100,120,[180,90,110]);
  });
  await wait(b,640);
  assert.deepEqual(await counts(b),[['GPT-5.4',240],['GPT-5.5',40],['Unclassified',360]]);
});

test('stale R8 rollbacks and expired model buckets cannot label old daily totals',async t=>{
  const p=await open(t,{...active,
    [history]:JSON.stringify({'2026-12-29':[220,200,20,1],'2026-12-12':[150,120,30,1]}),
    [models]:JSON.stringify({revision:0,days:{'2026-12-29':[220,[[80,220,0,0,0,0]]]}})});
  await wait(p,220);assert.deepEqual(await counts(p),[['Unclassified',220]]);
  await p.waitForFunction(k=>localStorage.getItem(k)===null,models);
  await p.locator(root+' button[data-range="30"]').click();
  await wait(p,370);assert.deepEqual(await counts(p),[['Unclassified',370]]);
  await p.locator(root+' button[data-chart=day]').click();
  await p.locator(root+' .cp-heat-bars').waitFor();assert.equal(await p.locator('.cp-model-list').count(),0);
});
