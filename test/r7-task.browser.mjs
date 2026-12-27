/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE
 * Offline Mac task fixtures based on Codex Prism v0.4.7 renderer regressions.
 * Synthetic controls and state notifications only. No desktop connection. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-27 by XiGuaOhh. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-26 by jayjay9191. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-25 by jjj-n. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-24 by jjj-n. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-23 by XiGuaOhh. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-21 by XiGuaOhh for v0.4.2. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-21 by XiGuaOhh for v0.4.1. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-21 by XiGuaOhh for v0.3.11. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-21 by XiGuaOhh for Wallpaper Engine support. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-20. Rendering optimizations by wmy5555 (#13). */
/* Codex Prism · GPL-3.0-only · desktop renderer regressions.
 * Run with npm run test:renderer. Only this optional suite uses playwright-core.
 * It creates an isolated browser context, never connects to a Codex session. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {browser,offline,fixture,frames,hostPatch} from './r7-harness.mjs';
import {compileRuntimeBundle,UI_INSTANCE} from '../src/runtime/bundle-compiler.mjs';

const cfg={language:'en',taskIsland:true,taskFlow:true,deepSleep:true,motionLevel:'smooth',
  contextCapsule:false,outputTps:false,cacheHitRate:false,mascot:{enabled:false},intensity:0};
const a='550e8400-e29b-41d4-a716-446655440001',b='550e8400-e29b-41d4-a716-446655440002';
const chip='#codex-prism-task-island',editor='[data-composer-surface-variant]';
const stage=(page,phase)=>page.locator(chip+'[data-phase="'+phase+'"]').waitFor({state:'attached'});
const idle=page=>page.locator(chip).waitFor({state:'detached'});
const elapsed=page=>page.locator('.cp-status-clock').evaluate(n=>
  n.textContent.split(':').reduce((seconds,part)=>seconds*60+Number(part),0));
async function age(page,seconds){
  const actual=await elapsed(page);
  assert.ok(Math.abs(actual-seconds)<5,'expected about '+seconds+'s, displayed '+actual+'s');
}
async function open(t,options={},settings=cfg){
  return fixture(t,settings,undefined,{
    prepare:page=>page.evaluate(()=>{
      window.template=document.querySelector('main').cloneNode(true);
      window.sync=[];
      const post=BroadcastChannel.prototype.postMessage;
      BroadcastChannel.prototype.postMessage=function(value){
        if(this.name.startsWith('codex-prism:task-clock-'))sync.push([this.name,value]);
        return post.call(this,value);
      };
    }),
    ...options,
  });
}
function notice(page,thread,id,seconds,opts={}){
  return page.evaluate(({thread,id,seconds,opts})=>{
    const time=Date.now()-seconds*1000;
    const turn=opts.seconds?{id,startedAt:Math.floor(time/1000)}:{id,startedAtMs:time};
    dispatchEvent(new MessageEvent('message',{source:opts.foreign?null:window,origin:opts.origin||location.origin,
      data:{type:'mcp-notification',method:opts.method||'turn/started',hostId:opts.host||'local',params:{threadId:thread,turn}}}));
  },{thread,id,seconds,opts});
}
function show(page,thread,id,opts={}){
  return page.evaluate(({thread,id,opts})=>{
    const nav=document.querySelector('aside');
    if(opts.row!=='keep'){
      nav.replaceChildren();
      if(opts.row!==false){
        const row=document.createElement('div');
        const host=opts.host||'local';
        Object.assign(row.dataset,{appActionSidebarThreadHostId:host,appActionSidebarThreadId:host+':'+thread,
          appActionSidebarThreadSelected:'true'});
        nav.append(row);
      }
    }
    let main=document.getElementById(thread);
    if(!main){
      main=document.querySelector('main:not([id])');
      if(!main){
        main=template.cloneNode(true);
        document.querySelector('main').after(main);
      }
      main.id=thread;
      const rail=main.querySelector('[data-app-action-timeline-scroll]');
      const slot=document.createElement('span');
      slot.dataset.activityTextSlot='';
      slot.textContent=opts.caption||'Editing';
      const turn=document.createElement('article');
      turn.dataset.turnTranscript='';
      turn.append(slot);
      if(!opts.control)turn.dataset.talvtTurnState='in_progress';
      if(opts.direct){
        turn.dataset.turnId=id;
        rail.prepend(turn);
      }else{
        const wrap=document.createElement('div');
        if(id)wrap.dataset.contentSearchTurnKey=id;
        wrap.append(turn);
        rail.prepend(wrap);
      }
      if(opts.control)main.querySelector('[data-composer-surface-variant]').insertAdjacentHTML('beforeend','<button aria-label="Stop"></button>');
    }
    for(const n of document.querySelectorAll('main')){
      n.hidden=n!==main;
      n.dataset.appShellActivePage=String(n===main);
    }
  },{thread,id,opts});
}
const hide=(page,hidden)=>page.evaluate(value=>{
  Object.defineProperty(document,'hidden',{configurable:true,value});
  document.dispatchEvent(new Event('visibilitychange'));
},hidden);

test('Mac clocks separate host/thread pairs with the same short ID, survive remount, and reset on the next turn',async t=>{
  const p=await open(t);
  await notice(p,'first','turn-1',73,{seconds:true});
  await notice(p,'second','turn-1',21,{host:'remote'});
  await show(p,'first','turn-1',{direct:true});
  await stage(p,'editing');await age(p,73);
  await show(p,'second','turn-1',{direct:true,host:'remote',caption:'Running tests'});
  await stage(p,'testing');await age(p,21);
  await show(p,'first','turn-1');
  await stage(p,'editing');await age(p,73);
  await p.locator('#first '+editor).evaluate(n=>n.replaceWith(n.cloneNode(true)));
  await frames(p,4);await age(p,73);
  await p.locator('#first article').evaluate(n=>n.dataset.turnId='turn-2');
  await frames(p,4);await age(p,0);
  await notice(p,'first','turn-2',77,{origin:'https://foreign.invalid'});
  await notice(p,'first','turn-2',77,{foreign:true});
  await notice(p,'first','turn-2',9999999);
  await age(p,0);
  await notice(p,'first','turn-2',48);
  await age(p,48);
});

test('UUID survives a lagging sidebar, a late host report, and bounded background history',async t=>{
  const p=await open(t);
  await notice(p,'first',a,92);
  await notice(p,'second',b,33);
  await show(p,'first',a);
  await stage(p,'editing');await age(p,92);
  await show(p,'second',b,{row:'keep',caption:'Running tests'});
  await stage(p,'testing');await age(p,33);
  await p.locator('#second article').evaluate(n=>n.dataset.changedFileCount='3');
  await frames(p,3);await age(p,33);
  await show(p,'second',b);
  await frames(p,3);await age(p,33);
  await p.evaluate(()=>{
    document.querySelector('aside').remove();
    document.querySelector('#second [data-content-search-turn-key]').dataset.contentSearchTurnKey='550e8400-e29b-41d4-a716-446655440003';
  });
  await frames(p,4);await age(p,0);
  await notice(p,'second','550e8400-e29b-41d4-a716-446655440003',80);
  await age(p,80);
  await p.evaluate(()=>{
    for(let i=0;i<130;i++){
      const params={threadId:'background',turn:{id:'other-'+i}};
      for(const method of i<65?['turn/started','turn/completed']:['turn/started']){
        window.dispatchEvent(new MessageEvent('message',{source:window,origin:location.origin,
          data:{type:'mcp-notification',hostId:'local',method,params}}));
      }
    }
    const main=document.querySelector('#second');
    main.replaceWith(main.cloneNode(true));
  });
  await frames(p,5);await stage(p,'testing');await age(p,80);
});

test('detached windows exchange opaque, session-scoped corrections and cannot relay a clock to another owner',async t=>{
  const context=await browser.newContext(offline);
  t.after(()=>context.close());
  const p=await open(t,{context});
  await notice(p,'private-thread',a,94);
  await show(p,'private-thread',a);
  await stage(p,'editing');await age(p,94);
  const second=await open(t,{context,pathname:'/detached-window.html'});
  await show(second,'detached',a,{row:false});
  await stage(second,'editing');
  await second.waitForFunction(()=>document.querySelector('.cp-status-clock')?.textContent.startsWith('1:'));
  await age(second,94);
  const unrelated=await open(t,{context});
  await show(unrelated,'different-thread',a);
  await stage(unrelated,'editing');
  const compile=settings=>{
    const {script}=compileRuntimeBundle(settings);
    return {script:script.replace("const instance = '"+UI_INSTANCE+"'","const instance = '0123456789abcdef'")};
  };
  const separate=await open(t,{context,compile});
  await show(separate,'private-thread',a);
  await stage(separate,'editing');
  await frames(separate,5);
  await age(unrelated,0);await age(separate,0);
  for(const page of [p,second,unrelated,separate]){
    const {messages,storage}=await page.evaluate(()=>({messages:sync,storage:[{...localStorage},{...sessionStorage}]}));
    assert.ok(messages.length>0 && messages.length<10);
    assert.doesNotMatch(JSON.stringify({messages,storage}),/private-thread|different-thread|550e8400-|Editing/);
    for(const [,msg] of messages){
      assert.deepEqual(Object.keys(msg).sort(),['ask','at','group','reported','turn']);
      assert.match(msg.turn,/^[a-f0-9]{32}$/);
      assert.match(msg.group,/^(?:[a-f0-9]{32})?$/);
    }
  }
  await notice(p,'private-thread',a,0);
  // Two host timestamps resolve to the earlier one.
  await age(p,94);await age(second,94);
  await p.evaluate(()=>window.__codexPrismDispose());
  await second.evaluate(()=>window.__codexPrismDispose());
  await idle(p);await idle(second);
});

test('a host timestamp overrides an older visual estimate across windows and an invalid timestamp cannot reverse it',async t=>{
  const context=await browser.newContext(offline);
  t.after(()=>context.close());
  const p=await open(t,{context}),other=await open(t,{context,pathname:'/detached-window.html'});
  await show(p,'main-chat',b);
  await stage(p,'editing');
  await p.waitForTimeout(2100);
  await show(other,'peer',b,{row:false});
  await other.waitForFunction(()=>Number(document.querySelector('.cp-status-clock')?.textContent.split(':')[1])>=2);
  await notice(p,'main-chat',b,0);
  await other.waitForFunction(()=>document.querySelector('.cp-status-clock')?.textContent==='0:00');
  await notice(other,'main-chat',b,8640000);
  await frames(other,4);
  assert.ok(Math.abs(await elapsed(p)-await elapsed(other))<=1);
  await notice(other,'main-chat',b,64);
  await other.waitForFunction(()=>document.querySelector('.cp-status-clock')?.textContent.startsWith('1:'));
  await frames(p,3);
  await age(other,64);await age(p,64);
});

test('unowned short IDs stay local, including on wake without a channel',async t=>{
  const context=await browser.newContext(offline);
  t.after(()=>context.close());
  const p=await open(t,{context}),other=await open(t,{context,pathname:'/detached-window.html'});
  await show(p,'alpha','same-id',{row:false});await stage(p,'editing');
  await hide(p,true);await idle(p);
  await p.waitForTimeout(1150);
  await hide(p,false);await stage(p,'editing');
  assert.ok(await elapsed(p)>=1);
  await show(other,'peer','same-id',{row:false});await stage(other,'editing');
  assert.equal(await elapsed(other),0);
  await show(p,'beta','same-id',{row:false,caption:'Running tests'});await stage(p,'testing');
  assert.equal(await elapsed(p),0);
  assert.equal(await p.evaluate(()=>sync.length),0);
  await p.evaluate(()=>Object.defineProperty(window,'BroadcastChannel',{value:undefined}));
  await notice(p,'sleep','sleep-id',80);
  await show(p,'sleep','sleep-id');await stage(p,'editing');await age(p,80);
  await hide(p,true);await idle(p);
  await p.locator('#sleep').evaluate(n=>n.replaceWith(n.cloneNode(true)));
  await hide(p,false);await stage(p,'editing');await age(p,80);
});

test('a late transcript adopts only its own pending start and an explicit error wins over stale Stop',async t=>{
  const p=await open(t);
  await notice(p,'first',a,74);
  await p.evaluate(()=>{
    document.querySelector('aside').innerHTML='<div data-app-action-sidebar-thread-selected="true" data-app-action-sidebar-thread-id="local:second"></div>';
    document.querySelector('[data-composer-surface-variant]').insertAdjacentHTML('beforeend','<button aria-label="Stop"></button>');
  });
  await stage(p,'working');await age(p,0);
  await notice(p,'second',b,23);
  await age(p,23);
  await p.evaluate(id=>{
    const item=document.createElement('div');
    item.dataset.contentSearchTurnKey=id;
    item.innerHTML='<article data-turn-transcript><span data-activity-text-slot>Running tests</span></article>';
    document.querySelector('main').append(item);
  },b);
  await stage(p,'testing');await age(p,23);
  await p.locator('article').evaluate(n=>n.dataset.turnStatus='failed');
  await stage(p,'error');
  const stopped=await elapsed(p);
  await p.waitForTimeout(1050);
  await p.locator('article').evaluate(n=>n.dataset.changedFileCount='4');
  await frames(p,3);
  assert.equal(await p.locator(chip).getAttribute('data-phase'),'error');
  assert.equal(await elapsed(p),stopped);
  await idle(p);
  assert.equal(await p.locator('.cp-task-flow').count(),0);
});

test('approval survives editor replacement, switching the same composer between pages, Side Chat activity and wake',async t=>{
  const p=await open(t);
  await notice(p,'alpha',a,79);
  await show(p,'alpha',a,{control:true});
  await stage(p,'editing');
  await p.evaluate(()=>{
    document.querySelector('#alpha article').insertAdjacentHTML('beforeend','<div data-codex-approval-surface="true"></div>');
    document.querySelector('button[aria-label="Stop"]').remove();
  });
  await stage(p,'approval');
  await p.evaluate(()=>{
    const alpha=document.querySelector('#alpha'),beta=template.cloneNode(true);
    beta.id='beta';
    beta.querySelector('[data-composer-surface-variant]').replaceWith(alpha.querySelector('[data-composer-surface-variant]'));
    beta.insertAdjacentHTML('beforeend','<aside data-work-side-chat="true"><article data-turn-transcript data-talvt-turn-state="in_progress" data-approval-pending="true"></article></aside>');
    alpha.hidden=true;alpha.dataset.appShellActivePage='false';
    beta.dataset.appShellActivePage='true';
    alpha.after(beta);
    document.querySelector('aside div').dataset.appActionSidebarThreadId='local:beta';
  });
  await idle(p);
  await p.evaluate(()=>{
    const alpha=document.querySelector('#alpha'),beta=document.querySelector('#beta');
    alpha.querySelector('[data-composer-placement]').append(beta.querySelector('[data-composer-surface-variant]').cloneNode(true));
    beta.remove();alpha.hidden=false;alpha.dataset.appShellActivePage='true';
    document.querySelector('aside div').dataset.appActionSidebarThreadId='local:alpha';
  });
  await stage(p,'approval');await age(p,79);
  await hide(p,true);await idle(p);await hide(p,false);
  await stage(p,'approval');await age(p,79);
  await p.evaluate(()=>{
    document.querySelector('[data-codex-approval-surface]').remove();
    document.querySelector('article').dataset.turnStatus='cancelled';
  });
  await stage(p,'stopped');
  assert.equal(await p.locator('.cp-task-flow').count(),0);
});

for(const continuous of [true,false])test('mid-scroll Mac task, approval, and replaced terminal turn bypass shell scans, continuous motion '+continuous,async t=>{
  const p=await open(t,{storage:continuous?{}:{'codex-prism:continuous-motion-v1':'off'}},{...cfg,longChat:true});
  await notice(p,'alpha',a,43);
  await p.evaluate(()=>{
    document.querySelector('[data-app-action-timeline-scroll]').insertAdjacentHTML('afterbegin','<article data-turn-transcript></article>'.repeat(32));
  });
  await frames(p,5);
  await p.evaluate(({id,continuous})=>{
    const root=document.querySelector('#root'),find=root.querySelectorAll;
    window.layoutScans=0;
    root.querySelectorAll=function(selector){
      if(selector==='[data-composer-surface-variant]')layoutScans++;
      return find.call(this,selector);
    };
    const rail=document.querySelector('[data-app-action-timeline-scroll]');
    const scroll=()=>rail.dispatchEvent(new Event('scroll'));
    scroll();window.scrollLoop=setInterval(scroll,32);
    const item=document.createElement(continuous?'div':'article');
    if(continuous){
      item.dataset.contentSearchTurnKey=id;
      item.innerHTML='<article id="active-turn" data-turn-transcript data-talvt-turn-state="in_progress"><span data-activity-text-slot>Editing</span></article>';
    }else{
      item.id='active-turn';item.dataset.turnTranscript='';item.dataset.turnId=id;
      item.innerHTML='<div data-talvt-turn-state="in_progress"><span data-activity-text-slot>Editing</span></div>';
    }
    rail.append(item);
  },{id:a,continuous});
  await stage(p,'editing');await age(p,43);
  await p.locator('#active-turn').evaluate(n=>n.insertAdjacentHTML('beforeend','<div data-approval-request></div>'));
  await stage(p,'approval');
  await p.locator('#active-turn').evaluate(n=>n.outerHTML='<article data-turn-transcript data-talvt-turn-state="failed"></article>');
  await stage(p,'error');
  const status=await p.evaluate(()=>{
    clearInterval(scrollLoop);
    return {scans:layoutScans,held:!!document.querySelector('[data-cp-scrolling]')};
  });
  assert.deepEqual(status,{scans:0,held:!continuous});
  await p.waitForTimeout(360);
  assert.equal(await p.locator(chip).getAttribute('data-phase'),'error');
});

test('Steer and Queue extend a live task through a transient missing control, never create one, then yield to cancellation',async t=>{
  const p=await open(t,{storage:{'codex-prism:continuous-motion-v1':'off'}});
  await p.evaluate(()=>{
    const rail=document.querySelector('[data-app-action-timeline-scroll]');
    const scroll=()=>rail.dispatchEvent(new Event('scroll'));
    scroll();window.scrollLoop=setInterval(scroll,35);
    rail.insertAdjacentHTML('afterbegin','<article data-turn-transcript><span data-activity-text-slot>Editing</span></article>');
    document.querySelector('[data-composer-surface-variant]').insertAdjacentHTML('beforeend','<button id="draft" aria-label="Queue"></button>');
  });
  const label=value=>p.locator('#draft').evaluate((n,v)=>n.setAttribute('aria-label',v),value);
  await p.waitForTimeout(220);
  assert.equal(await p.locator(chip).count(),0);
  await label('Stop');await stage(p,'editing');
  await label('Send');await p.waitForTimeout(220);
  await label('Steer');await p.waitForTimeout(1250);
  assert.equal(await p.locator(chip).getAttribute('data-phase'),'editing');
  await label('排队');
  await p.locator('article').evaluate(n=>n.dataset.turnStatus='cancelled');
  await stage(p,'stopped');
  assert.equal(await p.locator('.cp-task-flow').count(),0);
  assert.equal(await p.locator('[data-cp-scrolling]').count(),1);
  await p.evaluate(()=>clearInterval(scrollLoop));
});

test('an unconfirmed draft returns to idle and a manual stop never sweeps for success',async t=>{
  const p=await open(t);
  await notice(p,'alpha','one',67);
  await show(p,'alpha','one',{control:true});
  await stage(p,'editing');await age(p,67);
  await p.locator('button[aria-label="Stop"]').evaluate(n=>n.setAttribute('aria-label','引導'));
  await frames(p,4);
  await p.locator('button[aria-label="引導"]').evaluate(n=>n.setAttribute('aria-label','Send'));
  await idle(p);
  assert.equal(await p.locator('.cp-task-flow').count(),0);
  await p.locator('button[aria-label="Send"]').evaluate(n=>n.setAttribute('aria-label','Stop'));
  await stage(p,'editing');await age(p,0);
  await p.evaluate(()=>{
    const stop=document.querySelector('button[aria-label="Stop"]');
    stop.click();stop.remove();
    document.querySelector('article').dataset.turnStatus='completed';
  });
  await stage(p,'stopped');
  assert.equal(await p.locator('.cp-task-flow').count(),0);
});

test('only the observed Steer turn can reattach after a view switch or deep sleep',async t=>{
  const p=await open(t);
  await notice(p,'alpha',a,65);
  await show(p,'alpha',a,{control:true});await stage(p,'editing');
  await p.locator('button[aria-label="Stop"]').evaluate(n=>n.setAttribute('aria-label','Steer'));
  await frames(p,3);
  await show(p,'beta',b,{caption:'Running tests'});await stage(p,'testing');
  await show(p,'alpha',a);await stage(p,'editing');await age(p,65);
  await hide(p,true);await idle(p);
  await hide(p,false);await stage(p,'editing');await age(p,65);
  await p.locator('#alpha [data-content-search-turn-key]').evaluate(n=>n.dataset.contentSearchTurnKey='new-id');
  await idle(p);
  assert.equal(await p.locator('.cp-task-flow').count(),0);
});

test('a stale native in-progress attribute cannot restart a failed turn',async t=>{
  const p=await open(t);
  await show(p,'alpha',a);await stage(p,'editing');
  await p.locator('article').evaluate(n=>n.dataset.turnStatus='failed');
  await stage(p,'error');
  await p.locator('article').evaluate(n=>n.dataset.changedFileCount='4');
  await frames(p,4);
  assert.equal(await p.locator(chip).getAttribute('data-phase'),'error');
});

test('hidden detail surfaces release the caption observer and do no metric or layout scans',async t=>{
  const hidden={...cfg,taskIsland:false,petWorkbench:true};
  const p=await open(t,{},hidden);
  await show(p,'alpha',a,{control:true});
  await p.locator('.cp-task-flow').waitFor({state:'attached'});
  const counts=await p.evaluate(async()=>{
    const settle=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await settle();
    const root=document.getElementById('root'),turn=root.querySelector('[data-turn-transcript]');
    const slot=turn.querySelector('[data-activity-text-slot]');
    let scans=0,details=0;
    const find=root.querySelectorAll,query=turn.querySelectorAll;
    root.querySelectorAll=function(s){if(s==='[data-composer-surface-variant]')scans++;return find.call(this,s)};
    turn.querySelectorAll=function(s){details++;return query.call(this,s)};
    try{
      slot.firstChild.data='Running command';await settle();
      slot.textContent='Running tests';await settle();
      turn.dataset.changedFileCount='6';
      turn.insertAdjacentHTML('beforeend','<span data-turn-summary-slot aria-label="Changed 6 files"></span>');
      await settle();
      return {scans,details,messages:sync.length};
    }finally{root.querySelectorAll=find;turn.querySelectorAll=query;}
  });
  assert.deepEqual(counts,{scans:0,details:0,messages:0});
  await hostPatch(p,cfg);await stage(p,'testing');
  assert.match(await p.locator(chip).innerText(),/6 files/);
  await hostPatch(p,hidden);await idle(p);
  await p.evaluate(()=>{
    document.querySelector('article').dataset.turnStatus='completed';
    document.querySelector('button[aria-label="Stop"]').remove();
  });
  await p.locator('.cp-task-flow[data-finish=true]').waitFor({state:'attached'});
});

test('visible progress animates on blur while sweeps, reduced motion and hidden windows stay quiet',async t=>{
  const p=await open(t,{}, {...cfg,blurSaver:true});
  await show(p,'alpha',a);
  await stage(p,'editing');
  await p.evaluate(()=>{
    Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>false});
    dispatchEvent(new Event('blur'));
  });
  const first=p.locator('.cp-status-glyph i').first();
  const time=()=>first.evaluate(n=>n.getAnimations()[0]?.currentTime);
  const before=await time();
  await p.waitForTimeout(200);
  assert.ok(await time()>before);
  assert.equal(await p.locator('.cp-task-flow').count(),0);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.locator(chip+'[data-still]').waitFor({state:'attached'});
  assert.equal(await first.evaluate(n=>n.getAnimations().length),0);
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.locator('article').evaluate(n=>n.dataset.talvtTurnState='complete');
  await p.waitForTimeout(160);
  assert.notEqual(await p.locator(chip).getAttribute('data-phase'),'done');
  await p.locator('article').evaluate(n=>n.dataset.finalResponse='true');
  await stage(p,'done');
  assert.equal(await p.locator('.cp-task-flow').count(),0);
  await hide(p,true);await idle(p);
});

test('replacing a lagging sidebar row rebinds a reused short turn ID with no shell layout scan',async t=>{
  const p=await open(t);
  await p.locator('aside').evaluate(nav=>nav.dataset.sidebarNavigationRoot='');
  await notice(p,'alpha','common',88);await notice(p,'beta','common',37);
  await show(p,'alpha','common',{direct:true});await stage(p,'editing');await age(p,88);
  await show(p,'beta','common',{direct:true,row:'keep',caption:'Running tests'});await stage(p,'testing');
  await frames(p,4);await age(p,0);
  await p.evaluate(()=>{
    const root=document.getElementById('root'),find=root.querySelectorAll;
    window.layoutScans=0;
    root.querySelectorAll=function(selector){
      if(selector==='[data-composer-surface-variant]')layoutScans++;
      return find.call(this,selector);
    };
    const replacement=document.createElement('div');
    Object.assign(replacement.dataset,{appActionSidebarThreadSelected:'true',appActionSidebarThreadId:'local:beta'});
    document.querySelector('aside').replaceChildren(replacement);
  });
  await frames(p,4);await age(p,37);
  assert.equal(await p.evaluate(()=>layoutScans),0);
});

test('removing only a nested native running marker returns a task to idle without a false success sweep',async t=>{
  const p=await open(t);
  await p.evaluate(()=>document.querySelector('main').insertAdjacentHTML('beforeend',
    '<article data-turn-transcript><div data-talvt-turn-state="in_progress"></div></article>'));
  await stage(p,'working');
  await p.locator('[data-talvt-turn-state]').evaluate(n=>n.remove());
  await idle(p);
  assert.equal(await p.locator('.cp-task-flow').count(),0);
});

test('visibility and inert changes update a mounted approval in place',async t=>{
  const p=await open(t);
  await show(p,'alpha',a);await stage(p,'editing');
  await p.locator('article').evaluate(n=>n.insertAdjacentHTML('beforeend','<div data-codex-approval-surface="true"></div>'));
  await stage(p,'approval');
  const surface=p.locator('[data-codex-approval-surface]');
  for(const attr of ['hidden','inert']){
    await surface.evaluate((n,key)=>n.setAttribute(key,''),attr);
    await stage(p,'editing');
    await surface.evaluate((n,key)=>n.removeAttribute(key),attr);
    await stage(p,'approval');
  }
});

test('an explicit nested turn error beats a stale Stop while a generic tool alert does not',async t=>{
  const p=await open(t);
  await show(p,'alpha',a,{control:true});await stage(p,'editing');
  await p.locator('article').evaluate(n=>n.insertAdjacentHTML('beforeend','<div role="alert" data-type="error"></div>'));
  await frames(p,3);
  assert.equal(await p.locator(chip).getAttribute('data-phase'),'editing');
  await p.locator('article').evaluate(n=>n.insertAdjacentHTML('beforeend','<div data-turn-error="true"></div>'));
  await stage(p,'error');
  await p.locator('article').evaluate(n=>n.dataset.changedFileCount='4');
  await frames(p,3);
  assert.equal(await p.locator(chip).getAttribute('data-phase'),'error');
  assert.equal(await p.locator('button[aria-label="Stop"]').count(),1);
});

test('removing the active keyed turn never borrows the preceding answer, metrics, or success sweep',async t=>{
  const p=await open(t);
  await show(p,'alpha','live',{direct:true});await stage(p,'editing');
  await p.locator('article').evaluate(n=>{
    n.insertAdjacentHTML('beforebegin','<article data-turn-transcript data-turn-id="old" data-turn-status="completed" data-changed-file-count="84"></article>');
  });
  await frames(p,3);
  await p.locator('[data-turn-id="live"]').evaluate(n=>{
    n.parentElement.dispatchEvent(new Event('scroll'));
    n.remove();
  });
  await frames(p,4);
  assert.equal(await p.locator(chip+'[data-phase=done],.cp-task-flow[data-finish=true]').count(),0);
  assert.doesNotMatch(await p.locator(chip).innerText(),/84/);
  await idle(p);
});

test('a late native state on the next short-chat transcript takes over during continuous scrolling',async t=>{
  const p=await open(t);
  await notice(p,'alpha','live',82);
  await notice(p,'alpha','next',24);
  await show(p,'alpha','live',{direct:true});await stage(p,'editing');await age(p,82);
  await p.locator('article').evaluate(n=>{
    const scroll=()=>n.parentElement.dispatchEvent(new Event('scroll'));
    scroll();window.scrollLoop=setInterval(scroll,35);
    n.insertAdjacentHTML('afterend','<article data-turn-transcript data-turn-id="next"><span data-activity-text-slot>Testing</span></article>');
  });
  await frames(p,4);
  await p.evaluate(()=>{
    const previous=document.querySelector('[data-turn-id="live"]');
    previous.dataset.talvtTurnState='complete';previous.dataset.turnStatus='completed';
    document.querySelector('[data-turn-id="next"]').dataset.talvtTurnState='in_progress';
  });
  await frames(p,4);
  assert.equal(await p.locator(chip).getAttribute('data-phase'),'testing');
  assert.equal(await p.locator('.cp-task-flow[data-finish=true]').count(),0);
  await age(p,24);
  await p.evaluate(()=>clearInterval(scrollLoop));
});

test('a reduced-motion transition during a terminal fade cannot hide the next task',async t=>{
  const p=await open(t);
  await show(p,'alpha','live',{direct:true});await stage(p,'editing');
  await p.locator('article').evaluate(n=>{
    n.dataset.turnStatus='completed';n.dataset.talvtTurnState='complete';
  });
  await stage(p,'done');
  await p.waitForFunction(()=>document.querySelector('.cp-task-island')?.getAnimations()
    .some(anim=>anim.effect.getTiming().fill==='forwards'));
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.locator('article').evaluate(n=>{
    n.dataset.turnId='next';n.dataset.turnStatus='running';n.dataset.talvtTurnState='in_progress';
  });
  await stage(p,'editing');
  await p.waitForTimeout(250);
  assert.equal(await p.locator(chip).evaluate(n=>getComputedStyle(n).opacity),'1');
  assert.equal(await p.locator(chip).evaluate(n=>n.getAnimations().length),0);
});

for(const busy of [false,true])test('recycling historical keys skips transcript, metric and layout queries, busy '+busy,async t=>{
  const p=await open(t,{}, {...cfg,longChat:true});
  if(busy){await show(p,'alpha','live',{direct:true});await stage(p,'editing');}
  await p.evaluate(()=>{
    document.querySelector('[data-app-action-timeline-scroll]').insertAdjacentHTML('afterbegin',
      '<article data-turn-transcript><span>History</span></article>'.repeat(360));
  });
  await frames(p,10);
  const scans=await p.evaluate(async()=>{
    const main=document.querySelector('main'),root=document.getElementById('root');
    const rail=document.querySelector('[data-app-action-timeline-scroll]'),last=document.querySelector('[data-turn-id="live"]');
    const count={transcripts:0,activity:0,layout:0,details:0};
    function monitor(node,method,key,pattern){
      if(!node)return;
      const original=node[method];
      node[method]=function(selector){
        if(selector.includes(pattern))count[key]++;
        return original.call(this,selector);
      };
    }
    monitor(main,'querySelectorAll','transcripts','[data-turn-transcript]');
    monitor(main,'querySelector','activity','data-talvt-turn-state');
    monitor(root,'querySelectorAll','layout','[data-composer-surface-variant]');
    monitor(last,'querySelectorAll','details','data-activity-text-slot');
    const frame=()=>new Promise(requestAnimationFrame);
    for(let i=0;i<12;i++){
      rail.dispatchEvent(new Event('scroll'));
      const item=document.createElement('div');
      item.dataset.contentSearchTurnKey='old-'+i;
      item.innerHTML='<article data-turn-transcript data-turn-status="completed">Already done</article>';
      rail.firstElementChild.replaceWith(item);
      await frame();
    }
    await frame();await frame();
    return count;
  });
  assert.deepEqual(scans,{transcripts:0,activity:0,layout:0,details:0});
});

test('the active task repositions when a live titlebar is replaced',async t=>{
  const p=await open(t);
  await show(p,'alpha',a);await stage(p,'editing');
  await p.evaluate(()=>{
    const old=document.querySelector('header'),next=old.cloneNode();
    next.dataset.appShellTitlebar='true';
    next.style.cssText='position:absolute;top:0;height:42px;left:0;right:0';
    next.innerHTML='<button id="action" style="position:absolute;left:730px;top:0;height:39px;width:250px">Header action</button>';
    old.replaceWith(next);
  });
  await frames(p,5);
  const task=await p.locator(chip).boundingBox(),button=await p.locator('#action').boundingBox();
  assert.ok(task.x+task.width<=button.x || task.x>=button.x+button.width);
});

test('body zoom preserves task alignment with the conversation and titlebar',async t=>{
  const p=await open(t,{}, {...cfg,motionLevel:'off'});
  await p.locator('[data-app-shell-frame]').evaluate(n=>n.style.height='620px');
  await show(p,'alpha',a);await stage(p,'editing');
  for(const zoom of [.9,1.1,1.25,1]){
    await p.evaluate(value=>{
      document.body.style.zoom=String(value);
      dispatchEvent(new Event('resize'));
    },zoom);
    await frames(p,5);
    const offset=await p.evaluate(()=>{
      const rect=selector=>document.querySelector(selector).getBoundingClientRect();
      const main=rect('main'),header=rect('header'),task=rect('.cp-task-island');
      return {x:(task.left+task.right-main.left-main.right)/2,y:(task.top+task.bottom-header.top-header.bottom)/2};
    });
    assert.ok(Math.abs(offset.x)<=1 && Math.abs(offset.y)<=1,'offset at '+zoom+'x '+JSON.stringify(offset));
  }
});
