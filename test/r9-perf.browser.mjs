/* Codex Prism R9 · Added 2026-12-30 · GPL-3.0-only · See NOTICE
 * Measure structural work in a synthetic long conversation. No wall-time
 * thresholds, client attachment, stored conversations or account data. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,frames} from './r7-harness.mjs';

const old='defc0001-aaaa-4001-8000-123456789abc';
const fresh='defc0002-aaaa-4001-8000-123456789abc';
const pageWithHistory=html
  .replace('<aside data-app-shell-left-panel-appearance></aside>',
    '<aside data-app-action-sidebar-scroll><div data-app-action-sidebar-thread-id="local:demo" data-app-action-sidebar-thread-selected="true"></div></aside>')
  .replace('<div class="host-footer">','<section id="log">'+
    '<article data-turn-transcript data-turn-status="completed"></article>'.repeat(500)+
    '<div id="last"><article data-turn-transcript data-turn-id="'+old+'"><span data-activity-text-slot>Editing</span></article></div></section><div class="host-footer">')
  .replace('<p><br></p></div></div>','<p><br></p></div></div><div data-composer-body style="display:flex;justify-content:flex-end;height:36px">'+
    '<button id="model" data-selected-reasoning-effort style="width:110px">Model</button></div>');

async function open(t,storage={}){
  const p=await fixture(t,{language:'en',intensity:0,longChat:true,motionLevel:'off',taskIsland:true,
    cacheHitRate:true,contextCapsule:false,outputTps:false,mascot:{enabled:false}},pageWithHistory,{storage});
  await p.evaluate(id=>{
    window.rail=document.querySelector('[data-app-action-timeline-scroll]');
    window.mark=el=>el.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:50}));
    window.report=(turnId,cachedInputTokens)=>{
      const data={type:'mcp-notification',method:'thread/tokenUsage/updated',hostId:'local',
        params:{threadId:'demo',turnId,tokenUsage:{total:{inputTokens:100,cachedInputTokens}}}};
      dispatchEvent(new MessageEvent('message',{origin:location.origin,source:window,data}));
    };
    report(id,24);
  },old);
  await p.waitForSelector('.cp-usage-cache b:text-is("24%")',{state:'attached'});
  await frames(p,5);
  await p.evaluate(()=>{
    window.probes={keys:0,layout:0,markers:0,toolbar:0,rows:0};
    for(const node of [document.getElementById('root'),document.querySelector('main')]){
      const query=node.querySelectorAll;
      node.querySelectorAll=function(s){
        if(s==='[data-composer-surface-variant]')probes.layout++;
        if(s==='[data-content-search-turn-key],[data-turn-transcript][data-turn-id]')probes.keys++;
        return query.call(this,s);
      };
      const find=node.querySelector;
      node.querySelector=function(s){
        if(s.includes('[data-talvt-turn-state="in_progress"]'))probes.markers++;
        return find.call(this,s);
      };
    }
    const model=document.getElementById('model'),measure=model.getBoundingClientRect;
    model.getBoundingClientRect=function(){probes.toolbar++;return measure.call(this);};
  });
  return p;
}

test('plain scrolling reuses usage measurements, structural changes still refresh on settlement',async t=>{
  const p=await open(t,{'codex-prism:continuous-motion-v1':'off'});
  assert.ok(await p.evaluate(()=>{mark(rail);return !!document.querySelector('[data-cp-scrolling]');}));
  await p.waitForSelector('[data-cp-scrolling]',{state:'detached'});
  await frames(p,3);
  const result=await p.evaluate(()=>[probes.keys,probes.toolbar]);
  assert.deepEqual(result,[0,0]);
  await p.evaluate(id=>{
    mark(rail);
    const next=document.createElement('article');
    next.dataset.turnTranscript='';
    next.dataset.turnId=id;
    document.getElementById('log').append(next);
    report(id,65);
  },fresh);
  await p.waitForSelector('.cp-usage-cache b:text-is("65%")',{state:'attached'});
  assert.equal(await p.evaluate(()=>probes.keys),1);
});

test('idle activity checks stay local to the last turn and still catch its native parent',async t=>{
  const p=await open(t);
  await p.evaluate(async()=>{
    const item=document.querySelector('#last article');
    for(let i=1;i<=12;i++){
      item.dataset.changedFileCount=String(i);
      await new Promise(requestAnimationFrame);
    }
  });
  await frames(p,2);
  assert.equal(await p.evaluate(()=>probes.markers),0);
  await p.evaluate(()=>{
    mark(rail);
    document.getElementById('last').dataset.talvtTurnState='in_progress';
  });
  await p.waitForSelector('#codex-prism-task-island[data-phase="editing"]');
  assert.equal(await p.evaluate(()=>probes.markers),0);
});

test('sidebar selection churn during a wheel burst needs no full shell scan',async t=>{
  const p=await open(t);
  await p.evaluate(()=>document.getElementById('last').dataset.talvtTurnState='in_progress');
  await p.waitForSelector('#codex-prism-task-island[data-phase="editing"]');
  await frames(p,4);
  await p.evaluate(()=>{
    const nav=document.querySelector('aside');
    mark(nav);
    nav.firstElementChild.replaceWith(nav.firstElementChild.cloneNode(true));
    for(let i=0;i<60;i++){
      const group=document.createElement('div'),find=group.querySelector;
      group.innerHTML='<span>Unselected item</span>';
      group.querySelector=function(s){
        if(s.startsWith('[data-app-action-sidebar-thread-selected'))probes.rows++;
        return find.call(this,s);
      };
      nav.append(group);
    }
  });
  await p.waitForSelector('.cp-usage-cache b:text-is("24%")',{state:'attached'});
  await frames(p,3);
  const result=await p.evaluate(()=>[probes.rows,probes.layout]);
  assert.deepEqual(result,[0,0]);
  assert.equal(await p.locator('.cp-usage-cache b').innerText(),'24%');
  await p.evaluate(()=>{
    const nav=document.querySelector('aside');
    window.backup=nav.cloneNode(true);
    nav.remove();
  });
  await frames(p,4);
  await p.evaluate(()=>{
    probes.keys=0;
    document.querySelector('main').before(backup);
  });
  await frames(p,4);
  assert.equal(await p.evaluate(()=>probes.keys),1);
});
