/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE
 * Offline, synthetic notices only. Never contact an account or a desktop window. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './r7-harness.mjs';

const key='codex-prism:heat-v2',panel='.cp-quota';
async function open(t,enabled=true,language='en') {
  const prefs=JSON.stringify({enabled,show:false,range:'7',revision:1});
  const page=await fixture(t,{language,dockWidth:380,motionLevel:'off',mascot:{enabled:false}},
    undefined,{storage:{[key]:prefs},prepare:p=>p.evaluate(()=>{
      window.started=Date.now();window.tick=0;
      Date.now=()=>started+tick*60000;
      window.emit=(percentage,options={})=>{
        const primary={usedPercent:percentage,windowDurationMins:300,
          resetsAt:Math.floor(started/1000)+14400,...options.primary};
        const rateLimits={limitId:'codex',primary,secondary:options.secondary,...options.limit};
        const data={type:'mcp-notification',method:'account/rateLimits/updated',hostId:'local',
          params:{rateLimits,accountId:'test-opaque-id',...options.params},...options.data};
        window.dispatchEvent(new MessageEvent('message',{data,origin:location.origin,source:window,...options.event}));
      };
    })});
  await page.keyboard.press('Alt+Shift+p');
  await page.locator('[data-tab=appearance]').click();
  return page;
}
test('quota pace uses local Codex windows, guarded samples and independent reset times',async t=>{
  const p=await open(t),box=p.locator(panel);
  await p.evaluate(()=>{
    emit(51,{data:{hostId:'remote'}});emit(51,{event:{source:null}});
    emit(51,{event:{origin:'https://other.invalid'}});emit(51,{limit:{limitId:'other'}});
    emit(51,{limit:{limitId:null}});emit(51,{limit:{accountId:'mismatched'}});
    emit(51,{primary:{resetsAt:Date.now()}});emit(51,{primary:{resetsAt:Date.now()/1000-1}});
    emit(-1);emit(101);emit(null);emit('50');
    emit(51,{primary:{windowDurationMins:null}});
  });
  assert.equal(await box.locator('.cp-quota-row').count(),0);
  await p.evaluate(()=>{
    window.next=(min,used)=>{
      tick=min;
      emit(used,{secondary:{usedPercent:8,windowDurationMins:10080,resetsAt:Math.floor(started/1000)+86400}});
    };
    next(0,90);next(5,91);next(5,91);
  });
  assert.equal(await box.locator('.cp-quota-pace').count(),0);
  await p.evaluate(()=>next(10,92));
  assert.match(await box.textContent(),/5h8% left/);
  assert.match(await box.textContent(),/7d92% left/);
  assert.match(await box.textContent(),/Updated \d\d:\d\d/);
  assert.equal(await box.locator('.cp-quota-pace').count(),1);
  assert.match(await box.textContent(),/12 pp\/h over 10 min.*Estimated limit at/);
  assert.ok(await box.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await p.evaluate(()=>{tick=11;emit(99,{data:{receivedAtMs:started}})});
  assert.match(await box.textContent(),/5h8% left/);
  await p.evaluate(()=>{tick=12;emit(95,{primary:{resetsAt:Math.floor(started/1000)+15000}})});
  assert.equal(await box.locator('.cp-quota-pace').count(),0);
  assert.match(await box.textContent(),/5h5% left/);
});
test('account changes, reconnects, expiry and clearing discard transient forecasts',async t=>{
  const p=await open(t),box=p.locator(panel);
  const store=()=>p.evaluate(()=>JSON.stringify(localStorage));
  const initial=await store();
  await p.evaluate(()=>{
    emit(5);tick=5;emit(6);tick=10;emit(7);
  });
  assert.match(await box.textContent(),/Estimated to last until reset/);
  assert.doesNotMatch(await box.textContent(),/test-opaque/);
  assert.equal(await store(),initial);
  await p.evaluate(()=>{tick=15;emit(8,{params:{accountId:'second'}})});
  assert.equal(await box.locator('.cp-quota-pace').count(),0);
  await p.evaluate(()=>{
    window.other={accountId:'third',rateLimitsByLimitId:{other:{limitId:'other'}}};
    const receivedAtMs=Date.now()-500;
    emit(0,{params:other,data:{receivedAtMs}});
    emit(0,{data:{method:'account/updated',receivedAtMs}});
  });
  assert.match(await box.textContent(),/92% left/);
  await p.evaluate(()=>{tick=16;emit(0,{params:other})});
  assert.equal(await box.locator('.cp-quota-row').count(),0);
  await p.evaluate(()=>emit(8,{params:{accountId:'second'},data:{receivedAtMs:Date.now()-500}}));
  assert.equal(await box.locator('.cp-quota-row').count(),0);
  await p.evaluate(()=>{emit(45);emit(0,{data:{method:'account/updated'}})});
  assert.equal(await box.locator('.cp-quota-row').count(),0);
  await p.evaluate(()=>{emit(82);emit(0,{data:{type:'codex-app-server-connection-changed'}})});
  assert.equal(await box.locator('.cp-quota-row').count(),0);
  await p.evaluate(()=>{emit(82);tick=50;document.dispatchEvent(new Event('visibilitychange'))});
  assert.equal(await box.locator('.cp-quota-row').count(),0);
  await p.evaluate(()=>emit(20));
  assert.equal(await box.locator('.cp-quota-row').count(),1);
  await p.getByRole('button',{name:'Clear history',exact:true}).click();
  await p.getByRole('button',{name:'Clear data',exact:true}).click();
  await box.locator('.cp-quota-row').waitFor({state:'detached'});
});
test('quota follows recording opt-in even with the home card hidden',async t=>{
  const p=await open(t,false,'zh-CN'),box=p.locator(panel);
  const toggle=p.getByRole('switch',{name:'记录每日 Token 用量',exact:true});
  await p.evaluate(()=>emit(12));
  assert.equal(await box.count(),0);
  await toggle.click();await box.waitFor();
  assert.equal(await box.locator('.cp-quota-row').count(),0);
  await p.evaluate(()=>emit(13));
  assert.match(await box.textContent(),/剩余 87%/);
  await toggle.click();await box.waitFor({state:'detached'});
  await p.evaluate(()=>emit(14));
  await toggle.click();await box.waitFor();
  assert.equal(await box.locator('.cp-quota-row').count(),0);
});
