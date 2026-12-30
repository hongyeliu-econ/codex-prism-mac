/* Codex Prism R9 · Added 2026-12-30 · GPL-3.0-only · See NOTICE
 * Offline rolling limit snapshots. No account access or host connection. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './r7-harness.mjs';

async function setup(t,language='en'){
  const p=await fixture(t,{language,dockWidth:380,motionLevel:'off',mascot:{enabled:false}},
    undefined,{storage:{'codex-prism:heat-v2':JSON.stringify({enabled:true,show:false,range:'7',revision:1})},
      prepare:page=>page.evaluate(()=>{
        const epoch=Date.now();
        window.mins=0;
        Date.now=()=>epoch+60000*mins;
        window.period=(usedPercent,windowDurationMins=300,seconds=10800)=>({
          usedPercent,windowDurationMins,resetsAt:Math.floor(epoch/1000)+seconds});
        window.week=period(55,10080,86400);
        window.snapshot=(used,secondary=week,extra={})=>({
          limitId:'codex',limitName:null,normalModelSlug:null,primary:period(used),secondary,credits:null,
          individualLimit:null,spendControlReached:null,planType:'plus',rateLimitReachedType:null,...extra});
        window.notify=(rateLimits,params={},fields={})=>dispatchEvent(new MessageEvent('message',{
          source:window,origin:location.origin,data:{type:'mcp-notification',method:'account/rateLimits/updated',
            hostId:'local',params:{rateLimits,...params},...fields}}));
      })});
  await p.keyboard.press('Alt+Shift+p');
  await p.locator('[data-tab=appearance]').click();
  await p.locator('.cp-quota').waitFor({state:'attached'});
  return p;
}
const values=p=>p.locator('.cp-quota-row b').allTextContents();

test('a sparse report preserves the other timestamp and expires each period independently',async t=>{
  const p=await setup(t),box=p.locator('.cp-quota');
  await p.evaluate(()=>{
    window.account={accountId:'local-synthetic'};
    notify(snapshot(18),account);
  });
  const stamp=(await box.locator('.cp-quota-asof').textContent()).slice(-5);
  await p.evaluate(()=>{
    mins=5;notify(snapshot(19,null),account);
    mins=10;notify({limitId:'codex',primary:period(20)},account);
  });
  assert.deepEqual(await values(p),['80% left','45% left']);
  assert.equal(await box.locator('.cp-quota-last').textContent(),'Last read '+stamp);
  assert.equal(await box.locator('.cp-quota-pace').count(),1);
  await p.evaluate(()=>{
    mins=29;notify(snapshot(22,null),account);
    mins=30;document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.deepEqual(await values(p),['78% left']);
  await p.evaluate(()=>{
    mins=31;notify({limitId:'codex',secondary:week},account);
  });
  assert.deepEqual(await values(p),['78% left','45% left']);
  assert.match(await box.locator('.cp-quota-row').first().textContent(),/Last read/);
  await p.evaluate(()=>{
    mins=32;notify(snapshot(27,period(60,10080,1980)),account);
    mins=33;notify(snapshot(28,null),account);
  });
  assert.deepEqual(await values(p),['72% left']);
  await p.evaluate(()=>notify(snapshot(34,null),{accountId:'another'}));
  assert.deepEqual(await values(p),['66% left']);
  assert.equal(await box.locator('.cp-quota-pace,.cp-quota-last').count(),0);
});

test('native account-less reports need a named bucket, stable plan, connection and matching period',async t=>{
  const p=await setup(t,'zh-CN'),box=p.locator('.cp-quota');
  await p.evaluate(()=>{notify(snapshot(25));mins=3;notify(snapshot(27,null))});
  assert.deepEqual(await values(p),['剩余 73%','剩余 45%']);
  assert.match(await box.textContent(),/上次读数/);
  await p.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
  assert.ok(await box.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await p.evaluate(()=>{mins=4;notify(snapshot(28,null,{primary:period(28,300,11000)}))});
  assert.deepEqual(await values(p),['剩余 72%']);
  await p.evaluate(()=>{notify(snapshot(25));mins++;notify(snapshot(10,null))});
  assert.deepEqual(await values(p),['剩余 90%']);
  for(const patch of [{planType:'pro'},{planType:null},{limitId:null},{normalModelSlug:'other'}]){
    await p.evaluate(patch=>{notify(snapshot(25));mins++;notify(snapshot(30,null,patch))},patch);
    assert.deepEqual(await values(p),['剩余 70%']);
  }
  await p.evaluate(()=>{
    notify(snapshot(25));mins++;
    notify(null,{}, {type:'codex-app-server-connection-changed'});
    notify(snapshot(26,null));
  });
  assert.deepEqual(await values(p),['剩余 74%']);
  await p.evaluate(()=>{
    notify(snapshot(27));mins++;
    notify(null,{}, {method:'account/updated'});
    notify(snapshot(28),{},{receivedAtMs:Date.now()});
  });
  assert.deepEqual(await values(p),[]);
});

test('invalid, disabled and conflicting snapshots cannot resurrect a period or join forecasts',async t=>{
  const p=await setup(t);
  const data=await p.evaluate(()=>JSON.stringify(localStorage));
  await p.evaluate(()=>{
    window.a={accountId:'demo-only'};
    notify(snapshot(12),a);
    notify(snapshot(13,{...week,usedPercent:104}),a);
  });
  assert.deepEqual(await values(p),['87% left']);
  await p.evaluate(()=>{
    notify(snapshot(14),a);
    notify(snapshot(15,{...week,disabled:true}),a);
    notify(snapshot(16,null),a);
  });
  assert.deepEqual(await values(p),['84% left']);
  await p.evaluate(()=>notify(null,{...a,rateLimitsByLimitId:{codex:snapshot(17,week,{enabled:false})}}));
  assert.deepEqual(await values(p),[]);
  await p.evaluate(()=>{notify(snapshot(18),a);notify(snapshot(19,null,{spendControlReached:true}),a)});
  assert.deepEqual(await values(p),['81% left']);
  assert.match(await p.locator('.cp-quota').textContent(),/current readings only/);
  await p.evaluate(()=>{
    ++mins;notify(snapshot(18),a);
    notify(snapshot(19,null,{accountId:'mismatch'}),a);
  });
  assert.deepEqual(await values(p),[]);
  await p.evaluate(()=>{
    ++mins;notify(snapshot(20),a);
    notify(snapshot(22,null),{accountId:'new'});
    notify(snapshot(23),a,{receivedAtMs:Date.now()});
  });
  assert.deepEqual(await values(p),['78% left']);
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage)),data);
  assert.doesNotMatch(await p.locator('.cp-quota').textContent(),/demo-only|mismatch/);
});
