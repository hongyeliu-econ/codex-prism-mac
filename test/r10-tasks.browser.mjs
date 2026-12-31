/* Codex Prism R10 · Added 2026-12-31 · GPL-3.0-only · See NOTICE
 * Offline Mac cases inspired by XiGuaOhh's v0.4.9 task regressions. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,frames,html} from './r7-harness.mjs';

const settings={language:'en',taskIsland:true,taskFlow:false,mascot:{enabled:false},motionLevel:'off',
  intensity:0,contextCapsule:false,cacheHitRate:false,outputTps:false};
const chip='#codex-prism-task-island',clock='.cp-status-clock';
const phase=(page,value)=>page.locator(chip+'[data-phase="'+value+'"]').waitFor({state:'attached',timeout:1800});
const turnId='0f79d69b-e507-444e-b0cd-a999ec4f0101';
const active=html.replace('<div data-composer-placement="thread">','<div data-codex-composer-root data-composer-placement="thread"><div id="requests"></div>')
  .replace('<div class="host-footer">','<article data-turn-transcript data-turn-id="'+turnId+'"><span data-activity-text-slot>Editing</span></article><div class="host-footer">')
  .replace('<p><br></p></div></div>','<p><br></p></div></div><button aria-label="Stop">Stop</button>');

test('a sibling request holds the same clock through Stop removal and resumes only its own task',async t=>{
  const p=await fixture(t,settings,active);
  await phase(p,'editing');
  await p.evaluate(()=>{
    window.face=document.querySelector('.cp-status-clock').firstChild;
    document.querySelector('#requests').innerHTML='<section data-question-open="true"><div data-composer-request-card><button data-request-input-submit>Next</button></div></section>';
    document.querySelector('[aria-label=Stop]').remove();
  });
  await phase(p,'approval');
  await p.waitForTimeout(1180);
  await phase(p,'approval');
  await p.evaluate(()=>{
    document.querySelector('[data-composer-surface-variant]').insertAdjacentHTML('beforeend','<button aria-label="Stop">Stop</button>');
    document.querySelector('#requests').innerHTML='<section style="display:none"><div data-composer-request-card data-codex-approval-surface><button>Review</button></div></section>';
  });
  await phase(p,'editing');
  const group=p.locator('#requests section');
  await group.evaluate(n=>n.style.display='block');
  await phase(p,'approval');
  await group.evaluate(n=>n.inert=true);
  await phase(p,'editing');
  await group.evaluate(n=>n.inert=false);
  await phase(p,'approval');
  await group.evaluate(n=>n.remove());
  await phase(p,'editing');
  assert.ok(await p.locator(clock).evaluate(n=>n.firstChild===face && n.textContent!=='0:00'));
});

test('only explicit host summary controls can count files, including text mutations on a reused label',async t=>{
  const p=await fixture(t,settings,active);
  await phase(p,'editing');
  const turn=p.locator('article');
  await turn.evaluate(n=>n.insertAdjacentHTML('beforeend',
    '<div data-markdown-text-style><button class="text-size-chat"><span class="truncate-text">This agent changed 89 files</span></button><b data-changed-file-count="10"></b></div>'+
    '<div data-turn-summary-slot><button data-turn-disclosure-button>Read 12 files</button></div>'));
  const count=async expected=>{
    await frames(p,4);
    assert.equal(await p.locator('.cp-status-meta').innerText(),expected);
  };
  await count('');
  await p.locator('[data-turn-disclosure-button]').evaluate(n=>n.firstChild.data='已编辑一个文件');
  await count('1 file');
  await p.locator('[data-turn-disclosure-button]').evaluate(n=>n.textContent='Modified 3 files');
  await count('3 files');
  await turn.evaluate(n=>n.insertAdjacentHTML('beforeend',
    '<button class="text-size-chat" id="diff"><span class="truncate-text">此智能体修改了 5 个文件</span><span>+20</span></button>'));
  await count('5 files');
  await p.locator('#diff').evaluate(n=>n.firstChild.firstChild.data='This agent changed 7 files');
  await count('7 files');
  await p.locator('#diff').evaluate(n=>n.remove());
  await count('3 files');
});

test('the live clock yields to tabs, menus and a relocated Prism opener, then reappears without losing its owner',async t=>{
  const body=active.replace('<header data-app-shell-titlebar></header>',
    '<div data-app-shell-application-menu-bar style="position:absolute;inset:0 0 auto;height:36px"><div role="menubar" style="width:314px;height:36px"></div></div>'+
    '<header data-app-shell-titlebar style="left:268px;top:36px;height:46px;display:flex"><div id="tab" role="tab" style="flex:1"></div></header>');
  const p=await fixture(t,settings,body);
  await p.setViewportSize({width:1090,height:770});
  await phase(p,'editing');
  await p.evaluate(()=>window.face=document.querySelector('.cp-status-clock').firstChild);
  const fits=async row=>{
    await frames(p,6);
    assert.ok(await p.evaluate(row=>{
      const island=document.querySelector('.cp-task-island');
      if(!island.checkVisibility({visibilityProperty:true}) || island.querySelector('.cp-status-clock').firstChild!==face)return false;
      const r=island.getBoundingClientRect(),area=document.querySelector(row).getBoundingClientRect();
      return r.top>=area.top && r.bottom<=area.bottom && !Array.from(document.querySelectorAll(
        '[role=tab],[role=menubar],#codex-prism-dock-host')).some(n=>{
        const b=n.getBoundingClientRect();
        return b.width && r.right>b.left && r.left<b.right && r.top<b.bottom && r.bottom>b.top;
      });
    },row),row);
  };
  await fits('[data-app-shell-application-menu-bar]');
  await p.locator('#tab').evaluate(n=>n.style.flex='0 0 180px');
  await fits('header');
  await p.locator('header[data-app-shell-titlebar]').evaluate(n=>n.hidden=true);
  await fits('[data-app-shell-application-menu-bar]');
  await p.locator('header[data-app-shell-titlebar]').evaluate(n=>n.hidden=false);
  await fits('header');
  await p.evaluate(()=>{
    const key='codex-prism:trigger-position-v1';
    localStorage.setItem(key,JSON.stringify({x:.65,y:36/(innerHeight-36)}));
    dispatchEvent(new StorageEvent('storage',{key}));
  });
  await fits('header');
  await p.locator('#tab').evaluate(n=>n.style.flex='1');
  await fits('[data-app-shell-application-menu-bar]');
  await p.setViewportSize({width:460,height:770});
  await frames(p,5);
  assert.equal(await p.locator(chip).isVisible(),false);
  await p.setViewportSize({width:1090,height:770});
  await fits('[data-app-shell-application-menu-bar]');
});

test('subagent reports and right-hand transcripts cannot take over an unowned main task',async t=>{
  const p=await fixture(t,settings,html);
  await p.evaluate(id=>{
    const send=(method,params)=>dispatchEvent(new MessageEvent('message',{origin:location.origin,source:window,
      data:{type:'mcp-notification',hostId:'local',method,params}}));
    send('thread/started',{thread:{id:'worker',source:{subAgent:{thread_spawn:{}}}}});
    send('turn/started',{threadId:'worker',turn:{id,startedAtMs:Date.now()-91000}});
    document.querySelector('main').insertAdjacentHTML('afterbegin','<article data-turn-transcript data-turn-id="'+id+'" data-talvt-turn-state="in_progress"><span data-activity-text-slot>Editing</span></article>'+
      '<div role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="worker"><article data-turn-transcript data-talvt-turn-state="waiting_for_approval" data-changed-file-count="88"></article></div>');
  },turnId);
  await phase(p,'editing');
  assert.match(await p.locator(clock).textContent(),/^0:0\d$/);
  assert.equal(await p.locator('.cp-status-meta').textContent(),'');
  await p.evaluate(()=>document.querySelector('aside').insertAdjacentHTML('beforeend',
    '<div data-app-action-sidebar-thread-selected="true" data-app-action-sidebar-thread-id="worker"></div>'));
  await frames(p,5);
  assert.match(await p.locator(clock).textContent(),/^1:3\d$/);
});

test('a rowless clock rejects a mounted Side Chat and revokes a late worker match with metrics off',async t=>{
  const panel='<section role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:side" '+
    'style="position:absolute;right:0;top:60px;width:300px"><article data-content-search-turn-key="'+turnId+'"></article>'+
    '<div data-composer-surface-variant="default"><div class="ProseMirror" contenteditable="true"></div></div></section>';
  const p=await fixture(t,settings,active.replace('</main>',panel+'</main>'));
  await phase(p,'editing');
  await frames(p,4);
  await p.evaluate(id=>{
    window.send=(method,params)=>dispatchEvent(new MessageEvent('message',{origin:location.origin,source:window,
      data:{type:'mcp-notification',hostId:'local',method,params}}));
    window.start=threadId=>send('turn/started',{threadId,turn:{id,startedAtMs:Date.now()-91000}});
    start('side');
  },turnId);
  await frames(p,3);
  assert.match(await p.locator(clock).textContent(),/^0:0\d$/);
  await p.evaluate(()=>start('worker'));
  await frames(p,3);
  assert.match(await p.locator(clock).textContent(),/^1:3\d$/);
  await p.evaluate(()=>send('thread/started',{thread:{id:'worker',source:{subAgent:{thread_spawn:{}}}}}));
  await frames(p,3);
  assert.match(await p.locator(clock).textContent(),/^0:0\d$/);
});
