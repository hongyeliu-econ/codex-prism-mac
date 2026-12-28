/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE
 * Offline cache handoff scenarios inspired by Codex Prism #24,
 * stone1524 and XiGuaOhh. No host connection or real conversation data. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,frames} from './r7-harness.mjs';

const pet='#codex-prism-mascot-host',chip='#codex-prism-task-island';
const rail='[data-app-action-timeline-scroll]';
const settings={language:'en',motionLevel:'smooth',taskIsland:true,petWorkbench:true,
  mascot:{enabled:true},longChat:true,intensity:0};
const footer=html.slice(html.indexOf('<div class="host-footer">'),html.indexOf('</main>'));
function pane(id,running,active){
  return '<section style="height:100%;position:relative" id="'+id+'" data-app-shell-active-page="'+active+'"'+
    (active?'':' hidden')+'><div data-app-action-timeline-scroll style="height:100%;overflow:auto">'+
    '<div><div data-thread-user-message-navigation-content style="min-height:1850px">'+
    '<article data-turn-transcript></article>'.repeat(40)+
    '<article data-turn-transcript data-talvt-turn-state="in_progress" data-turn-id="turn-'+id+'">'+
    '<span data-activity-text-slot>'+running+'</span></article></div></div>'+footer+'</section>';
}
const pages=html.replace(/<div data-app-shell-fade[\s\S]*?<\/main>/,
  pane('one','Editing',true)+pane('two','Running tests',false)+'</main>')
  .replace('<aside data-app-shell-left-panel-appearance></aside>',
    '<aside data-app-action-sidebar-scroll><div data-app-action-sidebar-thread-selected="true" data-app-action-sidebar-thread-id="local:one"></div></aside>');
async function switchTab(page,id,manual){
  await page.evaluate(({id,manual,rail})=>{
    const nav=document.querySelector('aside');
    const wheel=()=>nav.dispatchEvent(new WheelEvent('wheel',{deltaY:20,bubbles:true}));
    wheel();
    document.querySelector('aside div').dataset.appActionSidebarThreadId='local:'+id;
    const old=document.querySelector('section:not([hidden])'),next=document.getElementById(id);
    old.hidden=true;old.dataset.appShellActivePage='false';
    const show=()=>{
      next.hidden=false;next.dataset.appShellActivePage='true';
      const log=next.querySelector(rail);
      log.scrollTop=manual ?? log.scrollHeight;
    };
    // The return trip has one empty paint between host commits.
    if(manual==null)show();
    else queueMicrotask(()=>requestAnimationFrame(show));
    queueMicrotask(wheel);
    window.scrollLoop=setInterval(wheel,50);
  },{id,manual,rail});
}
for(const performanceMode of [false,true])test('one live team follows cached pages during sidebar scrolling, lightweight '+performanceMode,async t=>{
  const p=await fixture(t,{...settings,performanceMode},pages);
  await p.waitForSelector('#one '+pet+' [data-mascot-id] canvas');
  await p.waitForSelector(chip+'[data-phase=editing]');
  await frames(p,4);
  await p.evaluate(selector=>{
    window.original=document.querySelector(selector);
    window.canvas=original.querySelector('[data-mascot-id] canvas');
    window.counter=document.querySelector('.cp-status-clock').firstChild;
    window.broad=0;
    const main=document.querySelector('main'),query=main.querySelectorAll;
    main.querySelectorAll=function(s){if(s==='[data-turn-transcript]')broad++;return query.call(this,s)};
  },pet);
  for(const [id,kind,manual] of [['two','testing',null],['one','editing',237]]){
    await switchTab(p,id,manual);
    await p.waitForSelector(chip+'[data-phase="'+kind+'"]');
    await frames(p,4);
    const result=await p.evaluate(({id,pet,rail})=>{
      clearInterval(scrollLoop);
      const tab=document.getElementById(id),log=tab.querySelector(rail);
      return {single:document.querySelectorAll(pet).length===1,stage:tab.querySelector(pet)===original,
        actor:tab.querySelector(pet+' [data-mascot-id] canvas')===canvas,scans:broad,
        clock:document.querySelector('.cp-status-clock').firstChild===counter,
        top:log.scrollTop,bottom:log.scrollHeight-log.clientHeight-log.scrollTop,
        oldReserve:!!document.querySelector('section[hidden] [data-cp-pet-clearance]')};
    },{id,pet,rail});
    assert.ok(result.single && result.stage && result.actor && result.clock && !result.oldReserve,JSON.stringify(result));
    assert.equal(result.scans,0);
    if(manual==null)assert.ok(result.top>0 && result.bottom<=1);
    else assert.equal(result.top,manual);
  }
  await p.evaluate(()=>{
    const page=document.getElementById('one');
    page.replaceWith(page.cloneNode(true));
  });
  await frames(p,6);
  assert.equal(await p.locator(pet).count(),1);
  assert.ok(await p.locator(pet+' [data-mascot-id] canvas').count()>0);
  await p.evaluate(()=>window.__codexPrismDispose());
  assert.equal(await p.locator(pet+',[data-cp-stage-parent],[data-cp-pet-clearance]').count(),0);
});

test('task ticks retain a single text node and progress-only captions skip metadata scans',async t=>{
  const p=await fixture(t,settings,pages);
  await p.waitForSelector(chip+'[data-phase=editing]');
  await frames(p,6);
  await p.evaluate(()=>{
    window.tickNode=document.querySelector('.cp-status-clock').firstChild;
    window.initialTick=tickNode.data;
    window.caption=document.querySelector('#one [data-activity-text-slot]');
    const turn=caption.closest('article'),query=turn.querySelectorAll;
    window.metrics=0;
    turn.querySelectorAll=function(selector){
      if(selector.includes('[data-activity-text-slot]'))metrics++;
      return query.call(this,selector);
    };
  });
  for(let i=1;i<=6;i++){
    await p.evaluate(i=>{
      if(i%2)caption.firstChild.data='Editing '+i;
      else caption.textContent='Editing '+i;
    },i);
    await frames(p,2);
  }
  assert.equal(await p.evaluate(()=>metrics),0);
  await p.waitForFunction(()=>document.querySelector('.cp-status-clock').textContent!==initialTick);
  assert.ok(await p.evaluate(()=>document.querySelector('.cp-status-clock').firstChild===tickNode));
  await p.evaluate(()=>caption.textContent='Waiting for approval');
  await p.waitForSelector(chip+'[data-phase=approval]');
  await p.evaluate(()=>caption.firstChild.data='Running tests');
  await p.waitForSelector(chip+'[data-phase=testing]');
  await p.evaluate(()=>{
    const stop=document.createElement('button');
    stop.dataset.stopResponse='';stop.textContent='Stop';
    document.querySelector('#one [data-composer-surface-variant]').append(stop);
    window.turn=caption.closest('article');
    window.timeline=turn.parentElement;
    timeline.replaceChildren();
  });
  await p.waitForSelector(chip+'[data-phase=working]',{timeout:1900});
  await p.evaluate(()=>caption.textContent='Editing');
  await frames(p,3);
  assert.equal(await p.locator(chip).getAttribute('data-phase'),'working');
  await p.evaluate(()=>timeline.append(turn));
  await p.waitForSelector(chip+'[data-phase=editing]',{timeout:1900});
  assert.ok(await p.evaluate(()=>document.querySelector('.cp-status-clock').firstChild===tickNode));
});
