/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE
 * Synthetic, offline home and usage reports. Cases adapted from
 * XiGuaOhh/codex-prism v0.4.7, test/renderer.browser.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {browser,offline,fixture,html,hostPatch,frames} from './r7-harness.mjs';

const key='codex-prism:heat-v2',history='codex-prism:heat-days-v2',panel='#codex-prism-heatmap';
const config={motionLevel:'off',mascot:{enabled:false},taskIsland:false,language:'zh-CN'};
const enabled={[key]:JSON.stringify({enabled:true,show:true,range:'365',revision:1})};
const home=html.replace('class="host-footer"','style="margin:100px auto 0;max-width:768px"')
  .replace('<div data-thread-scroll-footer>','<div data-home-footer style="padding:0 16px;display:flex;flex-direction:column;gap:8px">')
  .replace('data-thread-composer-backdrop','data-home-feed-composer style="display:contents"')
  .replace('data-composer-placement="thread">','data-composer-placement="home"><div data-composer-utility-rail style="height:40px">Projects</div>')
  .replace('</main>','<div data-home-below-composer></div></main>');
const waitTotal=(p,n)=>p.waitForFunction(({panel,n})=>document.querySelector(panel+' [data-total]')?.dataset.total===String(n),{panel,n});
const read=(p,k=history)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
const toggle=(p,name,checked)=>p.getByRole('switch',{name,checked,exact:true});
const tracking='记录每日 Token 用量',display='首页显示热力图';
const open=async p=>{
  await p.keyboard.press('Alt+Shift+p');
  const tab=p.locator('[data-tab="appearance"]');
  if(await tab.getAttribute('aria-current')!=='page')await tab.click();
};
const count=(inputTokens,outputTokens)=>({inputTokens,outputTokens,cachedInputTokens:3,reasoningOutputTokens:2});
const start=(id,extra={})=>({id,start:true,...extra});
const usage=(id,total,last,extra={})=>({id,total,last,...extra});
const send=(p,...samples)=>p.evaluate(samples=>{
  for(const {id,total,last,start,at=Date.now(),seconds,host='local',turn='private-turn',foreign,other} of samples) {
    const state=start?{turn:seconds?{id:turn,startedAt:Math.floor(at/1000)}:{id:turn,startedAtMs:at}}:
      {turnId:turn,tokenUsage:{total,last}};
    const data={type:'mcp-notification',method:start?'turn/started':'thread/tokenUsage/updated',hostId:host,
      params:{threadId:id,...state,text:'never save this text'}};
    window.dispatchEvent(new MessageEvent('message',{source:other?null:window,origin:foreign?'https://other.invalid':location.origin,data}));
  }
},samples);
async function shared(t) {
  const context=await browser.newContext({...offline,timezoneId:'America/Los_Angeles'});
  t.after(()=>context.close());
  return (opts={})=>fixture(t,config,home,{context,...opts});
}
const snapshots=async p=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('codex-prism:heat')));
const clear=async p=>{
  await p.getByRole('button',{name:'清空记录',exact:true}).click();
  await p.getByRole('button',{name:'确认清空',exact:true}).click();
};

test('calendar opt-in uses live starts, cumulative deltas and only daily aggregates',async t=>{
  const p=await fixture(t,config,home);
  await p.evaluate(()=>{
    window.events=[];
    window.__codexPrismHostCall=message=>window.events.push(message);
    const post=BroadcastChannel.prototype.postMessage;
    BroadcastChannel.prototype.postMessage=function(data){
      if(this.name.startsWith('codex-prism:heat:'))window.events.push(data);
      return post.call(this,data);
    };
  });
  await send(p,start('private-A'),usage('private-A',count(8800,200),count(30,5)));
  assert.deepEqual(await snapshots(p),[]);
  assert.equal(await p.locator(panel).count(),0);
  await open(p);
  await toggle(p,tracking,false).click();
  await toggle(p,tracking,true).waitFor();
  await toggle(p,display,true).waitFor();
  await waitTotal(p,0);
  await send(p,
    // First snapshot has no matching live start. Only the 40-token delta counts.
    usage('private-A',count(8800,200),count(30,5)),usage('private-A',count(8830,210),count(30,10)),
    usage('private-A',count(8830,210),count(30,10)),usage('private-A',count(8810,200),count(10,0)),
    // A fresh start qualifies only the latest request, never the entire thread.
    start('private-B'),usage('private-B',count(800,100),count(60,15)),
    usage('private-B',count(890,110),null,{foreign:true}),usage('private-B',count(890,110),null,{other:true}),
    usage('private-B',count(1010,-1)),usage('private-B',count(1100,50)),usage('private-B',count(3.2,10)),
    start('private-C',{at:1}),usage('private-C',count(400,100),count(35,5)),
    start('private-D'),usage('private-D',count(400,100),count(35,5),{turn:'different-turn'}),
    start('private-F',{at:null}),usage('private-F',count(400,100),count(35,5)));
  await waitTotal(p,115);
  await frames(p,3);
  assert.deepEqual(Object.values(await read(p)),[[115,90,25,2]]);
  assert.equal(await p.locator(panel+' [data-active]').textContent(),'1');
  assert.equal(await p.locator(panel+' [data-sessions]').textContent(),'2');
  assert.match(await p.locator(panel+' output').textContent(),/输入 90.*输出 25/);
  await send(p,usage('private-E',{totalTokens:300}),usage('private-E',{totalTokens:320}));
  await waitTotal(p,135);
  assert.deepEqual(Object.values(await read(p)),[[135,90,25,3]]);
  assert.match(await p.locator(panel+' output').textContent(),/明细不完整/);
  assert.deepEqual((await snapshots(p)).sort(),[key,history].sort());
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify([localStorage,window.events])),/private-|never save|different-turn/);
  assert.deepEqual(Object.keys(await read(p,key)).sort(),['enabled','range','revision','show']);
});

test('overlapping windows merge host-scoped snapshots and hand off to a late detached window',async t=>{
  const create=await shared(t);
  const a=await create(),b=await create({pathname:'/detached-window.html'});
  await open(a);await toggle(a,tracking).click();
  await Promise.all([a,b].map(p=>waitTotal(p,0)));
  await Promise.all([a,b].map(p=>send(p,start('same'),usage('same',count(1000,100),count(60,40)))));
  await Promise.all([a,b].map(p=>waitTotal(p,100)));
  await send(b,usage('local:same',count(1040,120)),start('same',{host:'remote'}),usage('same',count(700,80),count(20,5),{host:'remote'}));
  await Promise.all([a,b].map(p=>waitTotal(p,185)));
  const c=await create({pathname:'/detached-window.html'});
  await waitTotal(c,185);await frames(c,3);
  await a.close();await b.close();
  await c.waitForFunction(async()=>(await navigator.locks.query()).held.some(lock=>lock.name.startsWith('codex-prism:heat:')));
  await send(c,usage('same',count(1000,100)),usage('same',count(1070,130)));
  await waitTotal(c,225);
  assert.deepEqual(Object.values(await read(c)),[[225,150,75,2]]);
  await c.close();
  const again=await create();
  await waitTotal(again,225);
  await send(again,usage('same',count(1070,130),count(30,10)),usage('same',count(1090,140),count(20,10)));
  await waitTotal(again,255);
  assert.deepEqual(Object.values(await read(again)),[[255,170,85,3]]);
});

test('hiding, pausing and confirmed clear synchronize independently and stale work cannot undo clear',async t=>{
  const create=await shared(t);
  const a=await create({storage:enabled}),b=await create({pathname:'/detached-window.html'});
  await Promise.all([a,b].map(p=>waitTotal(p,0)));
  await open(a);await open(b);
  await toggle(a,display).click();
  await toggle(b,display,false).waitFor();
  await b.locator(panel).waitFor({state:'detached'});
  await send(b,start('hidden'),usage('hidden',count(65,5),count(65,5)));
  await a.waitForFunction(k=>localStorage.getItem(k)!=null,history);
  await toggle(b,display).click();
  await Promise.all([a,b].map(p=>waitTotal(p,70)));
  await toggle(b,tracking).click();
  await toggle(a,tracking,false).waitFor();
  await a.locator(panel+' .cp-heat-paused').waitFor();
  await send(a,usage('hidden',count(3065,5),count(3000,0)));
  await toggle(a,tracking).click();
  await toggle(b,tracking,true).waitFor();
  await send(b,usage('hidden',count(3065,5),count(3000,0)),usage('hidden',count(3080,10)));
  await Promise.all([a,b].map(p=>waitTotal(p,90)));
  await a.getByRole('button',{name:'清空记录',exact:true}).click();
  await a.getByRole('button',{name:'取消',exact:true}).click();
  assert.equal(Object.values(await read(a))[0][0],90);
  await b.evaluate(()=>{
    const original=crypto.subtle.digest.bind(crypto.subtle);
    const hold=new Promise(resolve=>{window.releaseDigest=resolve;});
    crypto.subtle.digest=async(...args)=>{await hold;return original(...args);};
  });
  await send(b,usage('hidden',count(5000,100)));
  await clear(a);
  await Promise.all([a,b].map(p=>waitTotal(p,0)));
  await b.evaluate(()=>window.releaseDigest());await frames(b,4);
  assert.equal(await read(a),null);
  assert.equal((await read(a,key)).enabled,true);
  await send(b,usage('hidden',count(5000,100),count(1920,90)),usage('hidden',count(5020,110)));
  await Promise.all([a,b].map(p=>waitTotal(p,30)));
  await a.evaluate(()=>localStorage.clear());
  for(const page of [a,b]) {
    await page.locator(panel).waitFor({state:'detached'});
    await toggle(page,tracking,false).waitFor();
    assert.deepEqual(await snapshots(page),[]);
  }
});

test('the local midnight timer handles a 23-hour day and history expires even without activity',async t=>{
  const create=await shared(t);
  const p=await create({storage:{...enabled,[history]:JSON.stringify({'2025-03-09':[10,8,2,1]})},
    prepare:p=>p.clock.install({time:new Date('2026-03-08T08:30:00Z')})});
  const today=p.locator(panel+' [aria-current=date]');
  await waitTotal(p,10);
  assert.equal(await today.getAttribute('data-day'),'2026-03-08');
  await p.clock.fastForward(2500);
  await send(p,start('daily',{seconds:true}),usage('daily',count(110,10),count(110,10)));
  await waitTotal(p,130);
  await p.clock.fastForward(23*3600000);
  await waitTotal(p,120);
  assert.equal(await today.getAttribute('data-day'),'2026-03-09');
  await send(p,usage('daily',count(130,20),null,{turn:null}));
  await waitTotal(p,150);
  assert.deepEqual(await read(p),{'2026-03-08':[120,110,10,1],'2026-03-09':[30,20,10,1]});
  await frames(p,3);
  await p.evaluate(panel=>{
    const node=document.querySelector(panel);
    window.idleChanges=0;
    new MutationObserver(()=>window.idleChanges++).observe(node,{subtree:true,attributes:true,childList:true});
  },panel);
  await frames(p,6);
  assert.equal(await p.evaluate(()=>window.idleChanges),0);
  assert.equal(await p.locator(panel).evaluate(n=>n.getAnimations({subtree:true}).length),0);
});

test('local 7, 30 and 365-day ranges, exact hover and keyboard details and expired record pruning',async t=>{
  const create=await shared(t);
  // It is still December 18 locally, even though UTC has advanced to the 19th.
  const clock=new Date('2026-12-19T07:30:00Z');
  const records={
    '2025-12-18':[101,100,1,1],'2025-12-19':[1,0,1,1],
    '2026-11-18':[5,4,1,1],'2026-11-19':[300,280,20,1],
    '2026-12-11':[20,10,10,1],'2026-12-12':[70,60,10,1],'2026-12-18':[1000,930,70,2],
    '2026-12-19':[900,850,50,3],'2026-09-31':[900,850,50,3],
    '2026-10-03':[100,100,20,1],'2026-10-02':[100,100,0,-1],
  };
  const p=await create({storage:{...enabled,[history]:JSON.stringify(records)},
    prepare:p=>p.clock.setFixedTime(clock)});
  await waitTotal(p,1396);
  const card=p.locator(panel),today=card.locator('[aria-current=date]'),output=card.locator('output');
  assert.equal(Object.keys(await read(p)).length,6);
  assert.equal(await card.locator('[data-day]').count(),365);
  assert.equal(await card.locator('[data-day][tabindex="0"]').count(),1);
  assert.equal(await card.locator('[data-active]').textContent(),'6');
  assert.equal(await today.getAttribute('data-day'),'2026-12-18');
  assert.equal(await card.locator('[data-day]').first().getAttribute('data-day'),'2025-12-19');
  assert.deepEqual(await card.locator('[data-day]').evaluateAll(nodes=>{
    const rects=nodes.map(n=>n.getBoundingClientRect());
    return [new Set(rects.map(r=>r.x)).size,new Set(rects.map(r=>r.y)).size,rects.at(-1).top===rects[0].top];
  }),[53,7,true]);
  await today.hover();
  assert.match(await output.textContent(),/12.*18.*1,000 tokens.*930.*70/);
  assert.equal(await today.getAttribute('aria-describedby'),await output.getAttribute('id'));
  await today.focus();await p.keyboard.press('ArrowUp');
  assert.match(await output.textContent(),/12.*17.*0 tokens/);
  await p.keyboard.press('ArrowLeft');
  assert.match(await output.textContent(),/12.*10.*0 tokens/);
  await p.keyboard.press('Home');
  assert.equal(await p.locator(':focus').first().getAttribute('data-day'),'2025-12-19');
  await p.keyboard.press('End');
  assert.equal(await today.evaluate(n=>n.matches(':focus')),true);
  await p.keyboard.press('Escape');
  assert.equal(await today.getAttribute('aria-describedby'),null);
  for(const [span,total] of [[7,1070],[30,1390],[365,1396]]) {
    const button=card.getByRole('button',{name:'近 '+span+' 天',exact:true});
    await button.click();
    await waitTotal(p,total);
    assert.equal(await card.locator('[data-day]').count(),span);
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    assert.equal((await read(p,key)).range,String(span));
    assert.equal(await button.evaluate(n=>n.matches(':focus')),true);
    if(span===7){
      await today.focus();await p.keyboard.press('ArrowLeft');
      assert.match(await output.textContent(),/12.*17.*0 tokens/);
    }
  }
  await hostPatch(p,{...config,language:'en'});
  await card.getByRole('button',{name:'Last 365 days'}).waitFor();
  assert.match(await today.getAttribute('aria-label'),/Dec 18, 2026.*1,000 tokens/);
  await today.focus();
  await today.evaluate(n=>{window.todayCell=n;});
  await send(p,start('refresh'),usage('refresh',count(40,5),count(40,5)));
  await waitTotal(p,1441);
  assert.equal(await today.evaluate(n=>n===window.todayCell && n===document.activeElement),true);
  assert.match(await output.textContent(),/1,045 tokens.*970.*75/);
});

test('the calendar yields to tall attachments, keeps native home geometry and never follows Side Chat',async t=>{
  const side='<aside data-work-side-chat="true" style="width:150px;position:absolute;right:0"><div data-composer-placement="home">'+
    '<div data-composer-surface-variant><textarea></textarea></div></div></aside>';
  const p=await fixture(t,config,home.replace('</main>',side+'</main>'),{storage:enabled});
  const card=p.locator(panel),box=p.locator('[data-home-footer] [data-composer-surface-variant]');
  await waitTotal(p,0);
  assert.equal(await p.locator('[data-work-side-chat] '+panel).count(),0);
  for(const width of [1280,740,600,556,1060]) {
    await p.setViewportSize({width,height:720});
    await frames(p,4);
    const r=await card.evaluate(n=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const c=n.getBoundingClientRect(),b=rect('[data-home-footer] [data-composer-surface-variant]'),rail=rect('[data-composer-utility-rail]');
      const today=n.querySelector('[aria-current=date]').getBoundingClientRect();
      return {gap:rail.top-c.bottom,left:c.left-b.left,right:c.right-b.right,top:c.top,bottom:b.bottom,
        overflow:n.scrollWidth-n.clientWidth,seen:today.right<=c.right && today.left>=c.left};
    });
    assert.ok(r.gap>=44 && r.gap<64 && r.top>=0 && r.bottom<=720 && r.overflow<2,JSON.stringify(r));
    assert.ok(Math.abs(r.left)<1 && Math.abs(r.right)<1 && r.seen,JSON.stringify(r));
    assert.equal(await card.count(),1);
  }
  await p.setViewportSize({width:1060,height:620});
  await box.evaluate(n=>{
    const tray=document.createElement('div');tray.setAttribute('data-composer-attachments','');
    tray.style.height='260px';n.prepend(tray);
  });
  await card.waitFor({state:'hidden'});await frames(p,5);
  assert.equal(await card.isVisible(),false);
  assert.ok(await box.evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight));
  await box.locator('[data-composer-attachments]').evaluate(n=>n.remove());
  await card.waitFor({state:'visible'});
  await box.evaluate(n=>n.closest('[data-composer-placement]').dataset.composerPlacement='thread');
  await card.waitFor({state:'detached'});
  await box.evaluate(n=>n.closest('[data-composer-placement]').dataset.composerPlacement='home');
  await waitTotal(p,0);
  await hostPatch(p,{...config,enabled:false});
  await card.waitFor({state:'detached'});
  await send(p,start('disabled'),usage('disabled',count(80,10),count(80,10)));
  await hostPatch(p,config);
  await waitTotal(p,0);
  assert.equal(await read(p),null);
  await p.evaluate(()=>window.__codexPrismDispose());
  assert.equal(await card.count(),0);
  await p.waitForFunction(async()=>!(await navigator.locks.query()).held.some(lock=>lock.name.startsWith('codex-prism:heat:')));
});

test('tracking fails closed without the cross-window channel or local storage',async t=>{
  const p=await fixture(t,config,home,{storage:enabled,prepare:p=>p.evaluate(()=>{
    Object.defineProperty(window,'BroadcastChannel',{value:undefined});
  })});
  await waitTotal(p,0);
  await send(p,start('disabled'),usage('disabled',count(80,10),count(80,10)));
  await open(p);
  assert.match(await p.locator('#prism-panel').innerText(),/无法在多窗口间去重/);
  assert.equal(await read(p),null);
  const q=await fixture(t,config,home,{prepare:p=>p.evaluate(()=>{
    Object.defineProperty(window,'localStorage',{get(){throw new Error('Blocked');}});
  })});
  await open(q);await toggle(q,tracking,false).click();
  await frames(q,3);
  assert.equal(await toggle(q,tracking,false).count(),1);
  assert.equal(await q.locator(panel).count(),0);
});

test('the next writer commits pending totals once if a window exits before its transaction',async t=>{
  const create=await shared(t),a=await create({storage:enabled});
  await waitTotal(a,0);
  const b=await create({pathname:'/detached-window.html'});
  await waitTotal(b,0);
  await b.evaluate(k=>{
    navigator.locks.request(k,()=>new Promise(resolve=>{window.release=resolve;}));
  },history);
  await b.waitForFunction(()=>!!window.release);
  await send(a,start('A'),usage('A',count(100,0),count(100,0)));
  await b.waitForFunction(async k=>(await navigator.locks.query()).pending.some(lock=>lock.name===k),history);
  await a.close();
  await b.waitForFunction(async()=>(await navigator.locks.query()).held.some(lock=>lock.name.startsWith('codex-prism:heat:')));
  await b.evaluate(()=>window.release());
  await waitTotal(b,100);
  await send(b,usage('A',count(100,0),count(100,0)),usage('A',count(120,0),count(20,0)));
  await waitTotal(b,120);
  await send(b,usage('A',count(135,0),count(15,0)));
  await waitTotal(b,135);
  assert.deepEqual(Object.values(await read(b)),[[135,135,0,1]]);
});

test('transient storage failures retain valid session counts and hosts containing colons stay distinct',async t=>{
  const p=await fixture(t,config,home,{storage:enabled});
  await waitTotal(p,0);
  await p.evaluate(k=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(name,value){
      if(name===k){
        Storage.prototype.setItem=set;
        window.failedOnce=true;
        throw new DOMException('Synthetic quota','QuotaExceededError');
      }
      return set.call(this,name,value);
    };
  },history);
  await send(p,start('alice:thread',{host:'ssh'}),usage('alice:thread',count(1000,0),count(10,0),{host:'ssh'}));
  await p.waitForFunction(()=>window.failedOnce);
  await send(p,usage('alice:thread',count(1020,0),count(20,0),{host:'ssh'}));
  await waitTotal(p,30);
  await send(p,start('thread',{host:'ssh:alice'}),usage('thread',count(1100,0),count(2,0),{host:'ssh:alice'}));
  await waitTotal(p,32);
  assert.deepEqual(Object.values(await read(p)),[[32,32,0,2]]);
});

test('a synchronous high-rate burst keeps the first baseline and final cumulative endpoint with bounded work',async t=>{
  const p=await fixture(t,config,home,{storage:enabled});
  await waitTotal(p,0);
  await p.evaluate(k=>{
    const digest=crypto.subtle.digest.bind(crypto.subtle),set=Storage.prototype.setItem;
    window.cost={hashes:0,writes:0};
    crypto.subtle.digest=(...args)=>{cost.hashes++;return digest(...args);};
    Storage.prototype.setItem=function(name,value){
      if(name===k)cost.writes++;
      return set.call(this,name,value);
    };
  },history);
  await send(p,...Array.from({length:241},(_,i)=>usage('burst',count(i+500,100),count(1,0))));
  await waitTotal(p,240);
  assert.deepEqual(Object.values(await read(p)),[[240,240,0,1]]);
  assert.deepEqual(await p.evaluate(()=>window.cost),{hashes:2,writes:1});
});

test('hidden startup tracks only after opt-in and never creates a background card',async t=>{
  const create=await shared(t);
  const p=await create({storage:{[key]:JSON.stringify({enabled:true,show:false,range:'30',revision:4})},
    prepare:p=>p.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}))});
  assert.equal(await p.locator(panel).count(),0);
  await send(p,usage('hidden-tab',count(200,20),count(20,10)),usage('hidden-tab',count(250,30)));
  await p.waitForFunction(k=>!!localStorage.getItem(k),history);
  assert.deepEqual(Object.values(await read(p)),[[60,50,10,1]]);
  const q=await create({pathname:'/detached-window.html'});
  await open(q);
  await toggle(q,display,false).click();
  await waitTotal(q,60);
  assert.equal(await p.locator(panel).count(),0);
  await p.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await waitTotal(p,60);
  assert.equal(await p.locator(panel+' [data-day]').count(),30);
  await toggle(q,tracking,true).click();
  await p.locator(panel+' .cp-heat-paused').waitFor();
  await q.close();await p.close();
  const again=await create({prepare:p=>p.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}))});
  await send(again,start('after-pause'),usage('after-pause',count(65,10),count(30,5)));
  await again.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await waitTotal(again,60);
  assert.deepEqual(Object.values(await read(again)),[[60,50,10,1]]);
});

test('cached home clones lose all daily labels on remote clear, route activation, hide, disable and disposal',async t=>{
  const create=await shared(t),p=await create({storage:enabled}),q=await create({pathname:'/detached-window.html'});
  await Promise.all([p,q].map(page=>waitTotal(page,0)));
  await send(p,start('clone'),usage('clone',count(1200,34),count(1200,34)));
  await Promise.all([p,q].map(page=>waitTotal(page,1234)));
  const clone=async activate=>{
    const copied=await p.evaluate(({panel,activate})=>{
      const source=document.querySelector(panel).closest('[data-home-footer]').parentElement;
      const next=source.cloneNode(true);
      next.hidden=!activate;
      next.dataset.appShellActivePage=String(activate);
      source.after(next);
      const copy=window.cachedCard=next.querySelector(panel);
      const current=copy.querySelector('[aria-current=date]');
      if(activate) {
        source.hidden=true;
        source.dataset.appShellActivePage='false';
        next.id='restored-home';
      }
      return [current.dataset.count,current.getAttribute('aria-label')];
    },{panel,activate});
    assert.equal(copied[0],'1234');assert.match(copied[1],/1,234 tokens/);
  };
  const clean=async n=>p.waitForFunction(({panel,n})=>
    document.querySelectorAll(panel).length===n && !window.cachedCard.isConnected &&
    !window.cachedCard.querySelector('[data-count],[aria-label]'),{panel,n});
  await clone(false);
  await open(q);await clear(q);
  await clean(1);await waitTotal(p,0);
  assert.equal(await p.locator(panel+' [data-count="1234"]').count(),0);
  await send(p,start('after-clear'),usage('after-clear',count(1200,34),count(1200,34)));
  await waitTotal(p,1234);
  await clone(true);
  await clean(1);await waitTotal(p,1234);
  await p.locator('#restored-home '+panel+' button[data-range="7"]').click();
  await p.waitForFunction(panel=>document.querySelector(panel)?.dataset.range==='7',panel);
  await clone(false);
  await open(p);await toggle(p,display,true).click();
  await clean(0);
  await toggle(p,display,false).click();await waitTotal(p,1234);
  await clone(false);
  await hostPatch(p,{...config,enabled:false});
  await clean(0);
  await hostPatch(p,config);await waitTotal(p,1234);
  await clone(false);
  await p.evaluate(()=>window.__codexPrismDispose());
  await clean(0);
});

test('layout and usage updates avoid document sweeps and zoom converts editor width to card CSS pixels',async t=>{
  const p=await fixture(t,config,home,{storage:enabled,viewport:{width:1500,height:1020}});
  await waitTotal(p,0);await frames(p,3);
  await p.evaluate(()=>{
    window.sweeps=0;
    const query=document.querySelectorAll;
    document.querySelectorAll=function(selector) {
      if(selector.includes('codex-prism-heatmap'))window.sweeps++;
      return query.call(this,selector);
    };
  });
  await send(p,start('zoom'),usage('zoom',count(50,10),count(50,10)));
  await waitTotal(p,60);
  const readings=[];
  for(const [outer,inner] of [[.9,1],[1.25,1],[.9,1.25],[1.25,.9]]) {
    await p.evaluate(({outer,inner})=>{
      document.querySelector('main').style.zoom=outer;
      document.querySelector('[data-composer-placement]').style.zoom=inner;
      document.querySelector('[data-composer-surface-variant]').style.maxWidth='520px';
      window.dispatchEvent(new Event('resize'));
    },{outer,inner});
    await frames(p,5);
    const sizes=await p.evaluate(panel=>{
      const card=document.querySelector(panel),box=document.querySelector('[data-composer-surface-variant]');
      return [card.getBoundingClientRect().width,box.getBoundingClientRect().width];
    },panel);
    readings.push([outer,inner,...sizes]);
    assert.ok(sizes[1]>300 && Math.abs(sizes[0]-sizes[1])<1,JSON.stringify(readings));
  }
  t.diagnostic('Calendar zoom, editor zoom, card width and editor width '+JSON.stringify(readings));
  assert.equal(await p.evaluate(()=>window.sweeps),0);
});

test('master off and both heatmap switches off leave saved history untouched until reactivated',async t=>{
  for(const master of [false,true]) {
    const storage={[key]:JSON.stringify({enabled:!master,show:!master,range:'365',revision:1}),
      [history]:JSON.stringify({'2010-01-01':[40,35,5,1]})};
    const p=await fixture(t,{...config,enabled:master},home,{storage,prepare:p=>p.evaluate(k=>{
      window.historyCalls=[];
      for(const name of ['getItem','setItem','removeItem']){
        const fn=Storage.prototype[name];
        Storage.prototype[name]=function(key,...args) {
          if(key===k)window.historyCalls.push(name);
          return fn.call(this,key,...args);
        };
      }
    },history)});
    await send(p,start('off'),usage('off',count(10,2),count(10,2)));
    await p.evaluate(()=>{
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pageshow'));
      window.dispatchEvent(new Event('focus'));
    });
    await frames(p,4);
    assert.deepEqual(await p.evaluate(()=>window.historyCalls),[]);
    assert.equal(await p.locator(panel).count(),0);
    if(master){await open(p);await toggle(p,display,false).click();}
    else await hostPatch(p,config);
    await waitTotal(p,0);
    await p.waitForFunction(()=>window.historyCalls.includes('removeItem'));
  }
});
