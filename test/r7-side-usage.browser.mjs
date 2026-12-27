/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE
 * Local and Work Side Chat usage on synthetic, offline renderer surfaces. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,frames,hostPatch,html} from './r7-harness.mjs';
import {normalizeConfig} from '../src/config/schema.mjs';

const mainTurn='aaaa0001-1111-1111-1111-111111111111';
const sideTurn='bbbb0002-2222-2222-2222-222222222222';
const workTurn='cccc0003-3333-3333-3333-333333333333';
const settings={language:'zh-CN',motionLevel:'off',mascot:{enabled:false},liquidGlass:false,
  intensity:0,deepSleep:true,contextCapsule:true,cacheHitRate:true,outputTps:true};
const toolbar=`<div data-composer-trailing-controls>
  <span data-context-usage aria-label="Context usage 63%" style="display:block;width:16px;height:16px"><svg width="16" height="16"><circle cx="8" cy="8" r="6" stroke-dasharray="10 4"/></svg></span>
  <button data-selected-reasoning-effort aria-haspopup="menu">Model</button>
  <button type="button" aria-label="Send">↑</button></div>`;
const input='<div data-composer-input-layout="single-line"><div class="ProseMirror" contenteditable="true"><p>侧聊输入</p></div></div>';
const styles=`<style>
  [data-app-action-timeline-scroll]{position:absolute;inset:0 760px 0 0}
  [data-composer-trailing-controls]{display:flex;gap:5px;align-items:center;justify-content:end}
  [data-selected-reasoning-effort]{width:80px}button{height:25px}
  .panel{position:absolute;right:0;bottom:12px;width:320px;padding:12px}
  .panel [data-composer-surface-variant]{display:flex;flex-direction:column;position:relative;min-height:0;padding-top:8px}
  .panel [data-composer-body]{display:flex;align-items:center;justify-content:space-between;gap:4px}
  .panel [data-composer-input-layout]{min-width:0;flex:1}
  .panel p{white-space:nowrap}
  .panel article{height:62px}
  #work{right:403px}
</style>`;
const local=`<section role="tabpanel" class="panel" id="local" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:two">
  <article data-turn-transcript data-turn-id="${sideTurn}"></article>
  <div data-composer-placement="thread"><div data-composer-surface-variant="default" data-composer-layout="single-line">
    <div data-composer-body><button data-composer-leading-controls>+</button>${input}${toolbar}</div>
  </div></div></section>`;
const work=`<section role="tabpanel" class="panel" id="work" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:work:local-chatgpt:client">
  <div data-work-side-chat="true">
    <article data-content-search-turn-key="${workTurn}"></article>
    <div data-composer-surface-variant="default">${input}</div>
  </div></section>`;
const markup=html.replace('</style>','</style>'+styles).replace('</aside>',
  '<div data-app-action-sidebar-thread-id="local:one" data-app-action-sidebar-thread-selected="true" data-app-action-sidebar-thread-host-id="local"></div></aside>')
  .replace('<div data-app-shell-fade','<div data-content-search-turn-key="'+mainTurn+'"></div><div data-app-shell-fade')
  .replace('<div data-composer-placement="thread">','<div id="primary" data-composer-placement="thread">')
  .replace('<p><br></p></div></div>','<p><br></p></div></div>'+toolbar)
  .replace('</main>','<div data-app-shell-focus-area="right-panel">'+local+work+'</div></main>');
const sideBar='.cp-usage[data-cp-scope="side"]';
const values=(p,id)=>p.locator('#'+id+' .cp-usage b').allTextContents();
const empty=['—','—','—'];
async function setup(t,config={},storage={}){
  const p=await fixture(t,{...settings,...config},markup,{storage,viewport:{width:1880,height:900}});
  await p.evaluate(([a,b,c])=>{
    window.keys={main:a,side:b,work:c};
    window.sendReport=(id,key,cached,used,total=100,hostId='local')=>{
      const data={type:'mcp-notification',hostId,method:'thread/tokenUsage/updated',params:{threadId:id,turnId:key,
        tokenUsage:{modelContextWindow:1000,total:{outputTokens:total,inputTokens:1000,cachedInputTokens:cached},
          last:{inputTokens:1000,cachedInputTokens:cached/2,totalTokens:used}}}};
      window.dispatchEvent(new MessageEvent('message',{origin:location.origin,source:window,data}));
    };
    window.fillUsage=()=>{
      let tick=1000;
      Object.defineProperty(performance,'now',{configurable:true,value:()=>tick});
      sendReport('one',keys.main,840,750);
      sendReport('two',keys.side,350,500);
      sendReport('server-id',keys.work,660,310);
      tick+=1000;
      sendReport('two',keys.side,360,510,130);
      sendReport('server-id',keys.work,680,320,180);
      sendReport('one',keys.main,860,760,140);
      delete performance.now;
    };
  },[mainTurn,sideTurn,workTurn]);
  await p.waitForSelector('#local '+sideBar+'[data-cp-stats="row"]');
  await p.waitForSelector('#work '+sideBar+'[data-cp-stats="row"]');
  return p;
}

test('Main, local and Work Side Chat bind their own host counters, TPS and cache details at 320 px',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{
    document.querySelector('#local [data-context-usage]').remove();
    sendReport('two',keys.side,970,970,500,'remote');
    fillUsage();
  });
  await frames(p,5);
  assert.deepEqual(await values(p,'primary'),['86%','40.0','63%']);
  assert.deepEqual(await values(p,'local'),['36%','30.0','51%']);
  assert.deepEqual(await values(p,'work'),['68%','80.0','32%']);
  assert.equal(await p.locator('.panel #codex-prism-mascot-host,.panel #codex-prism-task-island').count(),0);
  const ids=new Set();
  for(const [name,cache] of [['primary','86%'],['local','36%'],['work','68%']]){
    const trigger=p.locator('#'+name+' .cp-usage-cache');
    await trigger.focus();
    const id=await trigger.getAttribute('aria-describedby');
    assert.ok(id && !ids.has(id));
    ids.add(id);
    const panel=p.locator('#'+id);
    assert.equal(await panel.locator('.cp-cache-line strong').first().textContent(),cache);
    if(name!=='primary'){
      assert.equal(await panel.getAttribute('data-cp-scope'),'side');
      const r=await panel.boundingBox(),side=await p.locator('#'+name).boundingBox();
      const box=await p.locator('#'+name+' [data-composer-surface-variant]').boundingBox();
      assert.ok(r.x>=side.x && r.x+r.width<=side.x+side.width && r.y+r.height<=box.y,JSON.stringify({r,side,box}));
    }
    await p.keyboard.press('Escape');
    await panel.waitFor({state:'detached'});
    await trigger.blur();
  }
  await p.evaluate(()=>{
    sendReport('one',keys.side,980,980);
    sendReport('two',keys.side,880,880,100,'remote');
    sendReport('two',keys.work,800,800);
    sendReport('one',keys.main,520,960);
  });
  await frames(p,4);
  assert.equal((await values(p,'primary'))[0],'52%');
  assert.deepEqual(await values(p,'local'),['36%','30.0','51%']);
  assert.deepEqual(await values(p,'work'),['68%','80.0','32%']);
});

test('Side statistics wrap under compact and multiline controls with both native rings hidden, then clean up',async t=>{
  const p=await setup(t,{language:'en'},{'codex-prism:hide-native-ring-v1':'on'});
  await p.evaluate(()=>fillUsage());
  await frames(p,4);
  assert.equal(await p.locator('[data-cp-context-source="prism"]').count(),2);
  assert.deepEqual(await values(p,'local'),['36%','30.0','63%']);
  await p.locator('#local .ProseMirror').focus();
  for(const [width,zoom,multi] of [[320,1,false],[320,1.15,true],[280,1,false],[245,1,true],[320,1,false]]){
    await p.evaluate(([width,zoom,multi])=>{
      const pane=document.querySelector('#local');
      pane.style.width=width+'px';pane.style.zoom=zoom;
      const body=pane.querySelector('[data-composer-body]'),input=pane.querySelector('[data-composer-input-layout]');
      body.style.flexWrap=multi?'wrap':'nowrap';
      input.style.flex=multi?'1 0 100%':'1';
      input.dataset.composerInputLayout=multi?'multi-line':'single-line';
    },[width,zoom,multi]);
    await frames(p,5);
    const state=await p.evaluate(()=>{
      const pane=document.querySelector('#local'),bar=pane.querySelector('.cp-usage');
      const r=bar.getBoundingClientRect(),box=pane.querySelector('[data-composer-surface-variant]').getBoundingClientRect();
      const checks=[...pane.querySelectorAll('button,[data-composer-input-layout]')].map(n=>{
        const c=n.getBoundingClientRect();
        return c.bottom<=r.top && n.contains(document.elementFromPoint(c.left+c.width/2,c.top+c.height/2));
      });
      return {shown:bar.checkVisibility({visibilityProperty:true}),mode:bar.dataset.cpStats,
        noOverflow:bar.scrollWidth<=bar.clientWidth+1 && r.left>=box.left && r.right<=box.right && r.bottom<=box.bottom,
        focus:document.activeElement===pane.querySelector('.ProseMirror'),checks};
    });
    assert.ok(state.shown && state.mode==='row' && state.noOverflow && state.focus && state.checks.every(Boolean),
      JSON.stringify({width,zoom,multi,state}));
  }
  await hostPatch(p,{...settings,outputTps:false,contextCapsule:false,cacheHitRate:false});
  await frames(p,4);
  assert.equal(await p.locator('.cp-usage').count(),0);
  assert.equal(await p.locator('[data-cp-context-source="prism"]').count(),2);
  await hostPatch(p,settings);
  await frames(p,4);
  assert.deepEqual(await values(p,'work'),empty);
  await p.locator('#local .cp-usage-cache').focus();
  await p.waitForSelector('.cp-cache-details[data-cp-scope="side"]');
  await p.evaluate(()=>window.__codexPrismDispose());
  assert.equal(await p.locator('.cp-usage,.cp-cache-details,[data-cp-context-source],[data-cp-context]').count(),0);
  await p.evaluate(()=>fillUsage());
  await frames(p,4);
  assert.equal(await p.locator('.cp-usage,.cp-cache-details').count(),0);
});

test('Side sleep, active-tab replacement and composer clones release old popups and restore only verified counters',async t=>{
  const p=await setup(t);
  const sleep=async value=>{
    await p.evaluate(value=>{
      Object.defineProperty(document,'hidden',{value,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    },value);
    await frames(p,5);
  };
  await p.evaluate(()=>{
    document.querySelector('#local [data-context-usage]').remove();
    fillUsage();
  });
  await frames(p,4);
  await p.locator('#local .cp-usage-cache').focus();
  await p.waitForSelector('.cp-cache-details[data-cp-scope="side"]');
  await sleep(true);
  assert.equal(await p.locator('.cp-usage,.cp-cache-details').count(),0);
  await p.evaluate(()=>sendReport('two',keys.side,920,910));
  await sleep(false);
  assert.deepEqual(await values(p,'local'),['36%','30.0','51%']);
  assert.deepEqual(await values(p,'work'),['68%','80.0','32%']);
  await p.locator('#local .cp-usage-cache').focus();
  const oldId=await p.locator('#local .cp-usage-cache').getAttribute('aria-describedby');
  await p.evaluate(()=>{
    const box=document.querySelector('#local [data-composer-surface-variant]');
    box.replaceWith(box.cloneNode(true));
  });
  await frames(p,6);
  assert.equal(await p.locator('#'+oldId).count(),0);
  assert.equal(await p.locator('#local .cp-usage').count(),1);
  assert.deepEqual(await values(p,'local'),['36%','30.0','51%']);
  await p.locator('#local .cp-usage-cache').focus();
  const nextId=await p.locator('#local .cp-usage-cache').getAttribute('aria-describedby');
  assert.ok(nextId && nextId!==oldId);
  assert.equal(await p.locator('#'+nextId+' strong').nth(1).textContent(),'36%');
  await p.evaluate(()=>{
    document.querySelector('#local').dataset.tabId='sidechat:other';
    sendReport('two',keys.side,780,960);
  });
  await frames(p,5);
  assert.deepEqual(await values(p,'local'),empty);
  assert.equal(await p.locator('#'+nextId).count(),0);
  await p.evaluate(()=>{
    const pane=document.querySelector('#local');
    pane.dataset.tabId='sidechat:other';
    pane.querySelector('article').dataset.turnId='ddddeeee-8888-1234-5678-ffffffffffff';
    sendReport('other',pane.querySelector('article').dataset.turnId,240,410);
  });
  await frames(p,4);
  assert.deepEqual(await values(p,'local'),['24%','—','41%']);
  for(const state of ['hidden','inert','aria-hidden']){
    await p.locator('#local').evaluate((n,name)=>n.setAttribute(name,'true'),state);
    await frames(p,4);
    assert.equal(await p.locator('#local .cp-usage').count(),0,state);
    await p.evaluate(()=>sendReport('other','ddddeeee-8888-1234-5678-ffffffffffff',990,810));
    await p.locator('#local').evaluate((n,name)=>n.removeAttribute(name),state);
    await frames(p,5);
    assert.deepEqual(await values(p,'local'),['24%','—','41%']);
  }
  await p.locator('#local').evaluate(n=>n.dataset.tabId='file:other');
  await frames(p,5);
  assert.equal(await p.locator('#local .cp-usage').count(),0);
  assert.deepEqual(await values(p,'primary'),['86%','40.0','63%']);
  assert.deepEqual(await values(p,'work'),['68%','80.0','32%']);
});

test('Unkeyed Side Chat rejects the main sidebar, can use an exact tab ID and never borrows a previous timing sample',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{
    document.querySelectorAll('.panel article').forEach(n=>n.remove());
    document.querySelector('#local [data-context-usage]').remove();
    sendReport('one',keys.main,880,840);
    sendReport('two',keys.side,890,760,200,'remote');
    sendReport('server-id',keys.work,650,560);
  });
  await frames(p,4);
  assert.deepEqual(await values(p,'local'),empty);
  assert.deepEqual(await values(p,'work'),empty);
  await p.evaluate(()=>{
    sendReport('two',keys.side,720,850);
    sendReport('local-chatgpt:client',keys.work,610,840);
  });
  await frames(p,4);
  assert.deepEqual(await values(p,'local'),['72%','—','—']);
  assert.deepEqual(await values(p,'work'),['61%','—','—']);
  await p.evaluate(()=>{
    const local=document.querySelector('#local');
    local.dataset.tabId='sidechat:remote:two';
    sendReport('two',keys.side,990,960);
    sendReport('two',keys.side,740,790,200,'remote');
  });
  await frames(p,4);
  assert.deepEqual(await values(p,'local'),['74%','—','—']);
  await p.evaluate(()=>{
    const parent=document.querySelector('#work [data-work-side-chat]');
    document.querySelector('#work').removeAttribute('data-tab-id');
    parent.dataset.workSideChat='true';
    sendReport('one',keys.main,970,980);
  });
  await frames(p,4);
  assert.deepEqual(await values(p,'work'),empty);
  await p.evaluate(()=>{
    const root=document.querySelector('#work [data-work-side-chat]');
    root.insertAdjacentHTML('afterbegin','<article data-content-search-turn-key="'+keys.work+'"></article>');
    sendReport('server-id',keys.work,450,710);
  });
  await frames(p,4);
  assert.deepEqual(await values(p,'work'),['45%','—','71%']);
});

test('Hidden individual turns lose their readings even when the Side Chat composer stays mounted',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>fillUsage());
  await frames(p,4);
  await p.locator('#work .cp-usage-cache').focus();
  await p.waitForSelector('.cp-cache-details[data-cp-scope="side"]');
  await p.evaluate(()=>{
    document.querySelector('#work article').hidden=true;
    document.querySelector('#local article').setAttribute('aria-hidden','true');
    sendReport('server-id',keys.work,880,920);
    sendReport('two',keys.side,920,880);
  });
  await frames(p,4);
  assert.deepEqual(await values(p,'work'),empty);
  assert.deepEqual(await values(p,'local'),['—','—','63%']);
  assert.equal(await p.locator('.cp-cache-details').count(),0);
  await p.evaluate(()=>{
    document.querySelector('#work article').hidden=false;
    document.querySelector('#local article').removeAttribute('aria-hidden');
  });
  await frames(p,5);
  assert.deepEqual(await values(p,'work'),['68%','80.0','32%']);
  assert.deepEqual(await values(p,'local'),['36%','30.0','63%']);
  assert.deepEqual(await values(p,'primary'),['86%','40.0','63%']);
  await p.locator('#work article').evaluate(n=>n.dataset.state='inactive');
  await frames(p,4);
  assert.deepEqual(await values(p,'work'),empty);
  await p.locator('#work article').evaluate(n=>n.dataset.state='active');
  await frames(p,4);
  assert.deepEqual(await values(p,'work'),['68%','80.0','32%']);
});

test('Dormant panels respect individual opt-outs and can reappear from visibility-only preloading',async t=>{
  const p=await setup(t);
  await p.addStyleTag({content:'.panel.invisible{visibility:hidden}'});
  await p.evaluate(()=>fillUsage());
  await frames(p,4);
  await p.locator('#work').evaluate(n=>n.classList.add('invisible'));
  await frames(p,5);
  assert.equal(await p.locator('#work .cp-usage').count(),0);
  await hostPatch(p,{...settings,outputTps:false,cacheHitRate:false});
  await frames(p,4);
  await hostPatch(p,settings);
  await frames(p,4);
  await p.locator('#work').evaluate(n=>n.classList.remove('invisible'));
  await frames(p,5);
  assert.deepEqual(await values(p,'work'),['—','—','32%']);
  assert.deepEqual(await values(p,'primary'),['—','—','63%']);
  await p.evaluate(()=>fillUsage());
  await frames(p,4);
  await p.locator('#work').evaluate(n=>n.dataset.state='inactive');
  await frames(p,5);
  assert.equal(await p.locator('#work .cp-usage').count(),0);
  await hostPatch(p,{...settings,contextCapsule:false});
  await frames(p,4);
  await hostPatch(p,settings);
  await p.locator('#work').evaluate(n=>n.dataset.state='active');
  await frames(p,5);
  assert.deepEqual(await values(p,'work'),['68%','80.0','—']);
});

test('Side usage switches cleanly between inline and a separate row without a resize feedback loop',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{
    document.querySelector('#work').hidden=true;
    const tab=document.querySelector('#local'),box=tab.querySelector('[data-composer-surface-variant]');
    tab.style.width='570px';
    box.prepend(box.querySelector('[data-composer-input-layout]'));
    box.querySelector('[data-composer-body]').style.height='36px';
    window.transitions=0;
    new MutationObserver(changes=>{transitions+=changes.length}).observe(box.querySelector('.cp-usage'),{attributeFilter:['data-cp-stats']});
    fillUsage();
  });
  await frames(p,6);
  assert.equal(await p.locator('#local .cp-usage').getAttribute('data-cp-stats'),'inline');
  for(const width of [212,224,236,248,260,280,90]){
    await p.locator('#local [data-selected-reasoning-effort]').evaluate((n,w)=>n.style.width=w+'px',width);
    await frames(p,6);
    const count=await p.evaluate(()=>transitions);
    await frames(p,5);
    assert.equal(await p.evaluate(()=>transitions),count,'unstable at '+width+'px');
    const state=await p.evaluate(()=>{
      const bar=document.querySelector('#local .cp-usage'),r=bar.getBoundingClientRect();
      const clear=[...document.querySelectorAll('#local button,#local [data-context-usage],#local [data-composer-input-layout]')].every(n=>{
        const c=n.getBoundingClientRect();
        return r.top>=c.bottom || r.bottom<=c.top || r.left>=c.right || r.right<=c.left;
      });
      return {mode:bar.dataset.cpStats,clear};
    });
    assert.ok(state.clear && state.mode!=='collapsed',JSON.stringify({width,state}));
  }
  assert.equal(await p.locator('#local .cp-usage').getAttribute('data-cp-stats'),'inline');
});

test('Side-only windows forget a metric disabled during deep sleep, even without a main editor',async t=>{
  const p=await setup(t);
  await p.locator('#primary').evaluate(n=>n.remove());
  await frames(p,5);
  const sleep=async value=>{
    await p.evaluate(value=>{
      Object.defineProperty(document,'hidden',{value,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    },value);
    await frames(p,5);
  };
  for(const [key,expected] of [
    ['cacheHitRate',['—','80.0','32%']],['contextCapsule',['68%','80.0','—']],['outputTps',['68%','—','32%']]
  ]){
    await p.evaluate(()=>fillUsage());
    await frames(p,4);
    assert.deepEqual(await values(p,'work'),['68%','80.0','32%']);
    await sleep(true);
    assert.equal(await p.locator('.cp-usage').count(),0);
    await hostPatch(p,{...settings,[key]:false});
    await hostPatch(p,settings);
    await sleep(false);
    assert.deepEqual(await values(p,'work'),expected,key);
  }
  await p.evaluate(()=>fillUsage());
  await frames(p,4);
  await p.locator('#work').evaluate(n=>n.dataset.state='inactive');
  await frames(p,5);
  await hostPatch(p,{...settings,cacheHitRate:false,outputTps:false});
  await hostPatch(p,settings);
  await p.locator('#work').evaluate(n=>n.dataset.state='active');
  await frames(p,5);
  assert.deepEqual(await values(p,'work'),['—','—','32%']);
});

test('Side Chat discards queued pre-opt-out counters independently from other active metrics',async t=>{
  const p=await setup(t);
  await p.evaluate(cfg=>{
    fillUsage();
    window.__codexPrismApplyHostState({...cfg,cacheHitRate:false,outputTps:false},false);
    window.__codexPrismApplyHostState(cfg,false);
  },normalizeConfig(settings));
  await frames(p,5);
  assert.deepEqual(await values(p,'primary'),['—','—','63%']);
  assert.deepEqual(await values(p,'local'),['—','—','63%']);
  assert.deepEqual(await values(p,'work'),['—','—','32%']);
  await p.locator('#work .cp-usage-cache').focus();
  assert.deepEqual(await p.locator('.cp-cache-details .cp-cache-tokens').allTextContents(),['— / —','— / —']);
});
