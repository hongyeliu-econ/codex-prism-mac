/* Codex Prism R9 · Added 2026-12-30 · GPL-3.0-only · See NOTICE
 * Synthetic fork and compact question scenarios inspired by jjj-n's
 * Codex Prism #26 and #25. No real host messages or account data. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,frames,html} from './r7-harness.mjs';

const ids=['10','20','30','40'].map(x=>x.repeat(4)+'-0000-4000-9000-000000000000');
const main='#anchor .cp-usage',side='#other .cp-usage';
const settings={language:'en',motionLevel:'off',intensity:0,mascot:{enabled:false},
  cacheHitRate:true,contextCapsule:true,outputTps:true,liquidGlass:false};
const body=html.replace('</aside>','<div data-app-action-sidebar-scroll><div id="row" '+
  'data-app-action-sidebar-thread-id="local:'+ids[0]+'" data-app-action-sidebar-thread-selected="true"></div></div></aside>')
  .replace('<div data-app-shell-fade','<article id="turn" data-content-search-turn-key="'+ids[2]+'"></article><div data-app-shell-fade')
  .replace('<div data-thread-composer-backdrop>','<div id="anchor" data-thread-composer-backdrop>')
  .replace('<p><br></p></div></div>','<p><br></p></div></div>'+
    '<div data-composer-body style="display:flex;justify-content:end;height:36px"><button id="picker" data-selected-reasoning-effort>Model</button></div>')
  .replace('</main>','<section id="other" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:other" '+
    'style="position:absolute;right:0;top:60px;width:300px"><article data-content-search-turn-key="'+ids[3]+'"></article>'+
    '<div data-composer-surface-variant="default"><div class="ProseMirror" contenteditable="true"></div></div></section></main>');
async function setup(t){
  const p=await fixture(t,settings,body);
  await p.waitForSelector(main);
  await p.evaluate(ids=>{
    let tick=0;
    window.pick=i=>document.querySelector('#row').dataset.appActionSidebarThreadId='local:'+ids[i];
    window.send=(i,out,hit,hostId='local')=>{
      const params={threadId:i===3?'other':ids[i],turnId:i===3?ids[3]:ids[2],
        tokenUsage:{modelContextWindow:1000,total:{inputTokens:1000,cachedInputTokens:hit,outputTokens:out},
          last:{totalTokens:out}}};
      tick+=1000;
      Object.defineProperty(performance,'now',{configurable:true,value:()=>tick});
      dispatchEvent(new MessageEvent('message',{origin:location.origin,source:window,
        data:{type:'mcp-notification',hostId,method:'thread/tokenUsage/updated',params}}));
      delete performance.now;
    };
  },ids);
  return p;
}
async function expect(p,expected,selector=main){
  await frames(p,4);
  assert.deepEqual(await p.locator(selector+' b').allTextContents(),expected);
}

test('fork and parent can reuse a turn node without mixing reports, timing or cache details',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{pick(1);send(1,100,720);send(1,150,720);});
  await expect(p,['72%','50.0','15%']);
  await p.locator(main+' .cp-usage-cache').focus();
  await p.waitForSelector('#codex-prism-cache-details');
  await p.evaluate(()=>send(0,330,890));
  await expect(p,['72%','50.0','15%']);
  await p.evaluate(()=>send(1,210,770));
  await expect(p,['77%','30.0','21%']);
  await p.evaluate(()=>pick(0));
  await expect(p,['89%','—','33%']);
  assert.equal(await p.locator('#codex-prism-cache-details').count(),0);
  await p.evaluate(()=>pick(1));
  await expect(p,['77%','30.0','21%']);
  assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
});

test('early fork report waits for its own row, even if the sidebar briefly disappears',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{send(1,210,700);send(1,300,920,'remote');});
  const empty=['—','—','—'];
  await expect(p,empty);
  await p.evaluate(()=>{window.rowCopy=document.querySelector('#row');rowCopy.remove();});
  await expect(p,empty);
  await p.evaluate(()=>{document.querySelector('[data-app-action-sidebar-scroll]').append(rowCopy);pick(1);});
  await expect(p,['70%','—','21%']);
  await p.evaluate(()=>{document.querySelector('[data-app-action-timeline-scroll]').dispatchEvent(new Event('scroll'));pick(0);});
  await expect(p,empty);
  await p.evaluate(()=>send(0,100,400));
  await p.waitForSelector(main+' .cp-usage-cache b:text-is("40%")');
  await expect(p,['40%','—','10%']);
});

test('question anchor yields only its own row and tooltip while keeping background counters',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{send(0,150,770);send(3,340,510);document.querySelector('#picker').remove();});
  await p.waitForSelector(main+'[data-cp-stats="row"]');
  await p.locator(main+' .cp-usage-cache').focus();
  await p.waitForSelector('#codex-prism-cache-details');
  await p.evaluate(()=>{
    document.querySelector('#anchor').dataset.questionOpen='true';
    document.querySelector('#anchor .ProseMirror').focus();
    send(0,230,840);send(3,360,520);
  });
  await expect(p,[]);
  await expect(p,['52%','10.0','36%'],side);
  assert.equal(await p.locator('#codex-prism-cache-details').count(),0);
  await p.evaluate(()=>document.querySelector('#anchor').removeAttribute('data-question-open'));
  await expect(p,['84%','40.0','23%']);
  assert.ok(await p.locator('#anchor .ProseMirror').evaluate(n=>n===document.activeElement));
  await p.evaluate(()=>document.querySelector('#other [data-composer-surface-variant]').dataset.questionOpen='true');
  await expect(p,[],side);
  await expect(p,['84%','40.0','23%']);
});
