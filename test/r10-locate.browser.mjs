/* Codex Prism R10 · Added 2026-12-31 · GPL-3.0-only · See NOTICE
 * Synthetic sidebar. Never click into a conversation or a project page. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,frames,hostPatch,html} from './r7-harness.mjs';

const config={language:'en',motionLevel:'off',intensity:0,mascot:{enabled:false}};
const opener='#codex-prism-locate',hit='[data-cp-locate-target]';
const bar='<button type="button" data-app-shell-sidebar-toggle="true" aria-controls="app-shell-sidebar" aria-expanded="true">Sidebar</button>'+
  '<div data-app-shell-sidebar-history></div>';
const content=html.replace('<header data-app-shell-titlebar></header>',
  '<header data-app-shell-titlebar="true" style="display:flex;gap:5px;width:100%">'+bar+'</header>')
  .replace('<aside data-app-shell-left-panel-appearance></aside>',`<aside id="app-shell-sidebar" data-app-action-sidebar-scroll
  style="height:300px;overflow:auto;scrollbar-width:none"><section data-app-action-sidebar-section-heading="Projects"
  data-app-action-sidebar-section-collapsed="false"><button type="button" data-app-action-sidebar-section-toggle>Projects</button>
  <div id="group"><div role="button" data-app-action-sidebar-project-id="a" data-app-action-sidebar-project-collapsed="false"
  data-sidebar-project-expandable="true" data-sidebar-project-mode="codex" aria-expanded="true">Project</div>
  <div id="list" data-app-action-sidebar-project-list-id="a" data-app-action-sidebar-project-show-all="false">
    <div style="height:600px"></div>
    <div id="row" data-app-action-sidebar-thread-id="local:one" data-app-action-sidebar-thread-selected="true">
      Same title<button type="button">Show more</button>
    </div><div style="height:650px"></div><button id="more" type="button">Show more</button>
  </div></div></section></aside>`)
  .replace('<div class="ProseMirror"', '<div data-above-composer-conversation-id="one"></div><div class="ProseMirror"');
async function scenario(t,opts={}){
  const p=await fixture(t,config,content,opts);
  await p.evaluate(()=>{
    const get=s=>document.querySelector(s), folder=get('[data-app-action-sidebar-project-id]');
    const side=get('aside'),group=get('#group'),row=get('#row'),list=get('#list');
    window.actions=[];
    row.onclick=()=>actions.push('forbidden');
    get('[data-app-shell-sidebar-toggle]').onclick=e=>{
      side.hidden=!side.hidden;
      e.currentTarget.setAttribute('aria-expanded',String(!side.hidden));
      actions.push('toggle');
    };
    get('[data-app-action-sidebar-section-toggle]').onclick=()=>{
      const section=get('section');
      if(group.isConnected)group.remove();else section.append(group);
      section.dataset.appActionSidebarSectionCollapsed=String(!group.isConnected);
      actions.push('section');
    };
    folder.onclick=()=>{
      if(list.isConnected)list.remove();else group.append(list);
      folder.dataset.appActionSidebarProjectCollapsed=String(!list.isConnected);
      folder.setAttribute('aria-expanded',String(list.isConnected));
      actions.push('folder');
    };
    get('#more').onclick=()=>{
      list.dataset.appActionSidebarProjectShowAll='true';
      requestAnimationFrame(()=>list.firstElementChild.after(row));
      actions.push('more');
    };
  });
  return p;
}

test('locator reopens known ancestors once, reveals the selected row and centers only the sidebar',async t=>{
  const p=await scenario(t);
  await p.locator('[data-app-action-sidebar-project-id]').click();
  await p.locator('[data-app-action-sidebar-section-toggle]').click();
  await p.locator('[data-app-shell-sidebar-toggle]').click();
  await p.locator(opener).focus();
  await p.keyboard.press('Enter');
  await p.locator('#row'+hit).waitFor();
  assert.deepEqual(await p.evaluate(()=>actions),['folder','section','toggle','toggle','section','folder']);
  assert.ok(await p.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const center=s=>rect(s).top+rect(s).height/2;
    return Math.abs(center('#row')-center('aside'))<2 && !scrollY && !document.querySelector('main').scrollTop;
  }));
  assert.equal(await p.locator(opener).evaluate(n=>n===document.activeElement),true);
  await p.evaluate(()=>document.querySelector('#row').remove());
  await p.locator(opener).click();
  await p.locator('#row'+hit).waitFor();
  assert.deepEqual(await p.evaluate(()=>actions.slice(-1)),['more']);
  assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
});

test('composer beats stale selection and rejects ambiguous hosts, hidden triggers ignore toolbar churn',async t=>{
  const p=await scenario(t);
  await p.evaluate(()=>{
    const a=document.querySelector('#row');
    a.dataset.appActionSidebarThreadId='local:stale';
    const b=a.cloneNode(true);
    b.id='fresh';
    b.dataset.appActionSidebarThreadId='local:one';
    b.dataset.appActionSidebarThreadSelected='false';
    a.after(b);
  });
  await p.locator(opener).click();
  await p.locator('#fresh'+hit).waitFor();
  await p.evaluate(()=>{
    const a=document.querySelector('#fresh'),b=a.cloneNode(true);
    b.id='remote';
    b.dataset.appActionSidebarThreadHostId='remote';
    b.dataset.appActionSidebarThreadId='remote:one';
    b.dataset.appActionSidebarThreadSelected='true';
    a.after(b);
  });
  await p.locator(opener).click();
  await p.locator('#codex-prism-locate-status').waitFor();
  assert.equal(await p.locator(hit).count(),0);
  await p.evaluate(()=>document.querySelector('header').replaceChildren());
  await frames(p);
  await p.evaluate(()=>{
    const root=document.querySelector('#root');
    const q=root.querySelectorAll;
    window.probes=0;
    root.querySelectorAll=function(sel){
      if(sel.includes('data-app-shell-sidebar-toggle'))probes++;
      return q.call(this,sel);
    };
    for(let i=0;i<5;i++)document.querySelector('header').append(document.createElement('span'));
  });
  await frames(p);
  assert.equal(await p.evaluate(()=>probes),0);
});

test('the shortcut follows the visible titlebar when the host keeps its old header mounted',async t=>{
  const p=await scenario(t);
  await p.evaluate(bar=>{
    const a=document.querySelector('header'),b=a.cloneNode(false);
    b.id='second';b.innerHTML=bar;a.id='first';a.style.opacity='0';a.after(b);
  },bar);
  await p.locator('#second '+opener).waitFor({timeout:2500});
  await p.evaluate(()=>{
    document.querySelector('#second').style.display='none';
    document.querySelector('#first').style.opacity='1';
  });
  await p.locator('#first '+opener).waitFor({timeout:2500});
  assert.equal(await p.locator(opener).count(),1);
});

test('project, empty, replacement and language states stay local and clean up',async t=>{
  const p=await scenario(t);
  await p.evaluate(()=>{
    document.querySelector('[data-above-composer-conversation-id]').remove();
    document.querySelector('#row').remove();
    document.querySelector('[data-app-action-sidebar-project-id]').setAttribute('aria-current','page');
  });
  await p.locator(opener).click();
  await p.locator('[data-app-action-sidebar-project-id]'+hit).waitFor();
  await p.evaluate(()=>document.querySelector('[aria-current]').removeAttribute('aria-current'));
  await p.locator(opener).click();
  await p.getByText('No active chat or project to locate.').waitFor();
  assert.deepEqual(await p.evaluate(()=>actions),[]);
  await p.evaluate(bar=>{document.querySelector('header').innerHTML=bar;},bar);
  await frames(p,3);
  assert.equal(await p.locator(opener).count(),1);
  await hostPatch(p,{...config,language:'zh-CN'});
  assert.equal(await p.locator(opener).getAttribute('aria-label'),'定位当前对话或项目');
  await p.evaluate(()=>window.__codexPrismDispose());
  assert.equal(await p.locator(opener+','+hit+',#codex-prism-locate-status').count(),0);
});

test('a hidden shortcut allows panel access and does not click project navigation',async t=>{
  const p=await scenario(t,{storage:{'codex-prism:hide-locate-v1':'on'}});
  assert.equal(await p.locator(opener).count(),0);
  await p.evaluate(()=>{
    const trigger=document.querySelector('[data-app-shell-sidebar-toggle]');
    trigger.click();
    const open=trigger.onclick;
    trigger.onclick=()=>setTimeout(()=>open({currentTarget:trigger}),180);
  });
  const locate=async()=>{
    await p.keyboard.press('Alt+Shift+p');
    await p.locator('[data-tab="system"]').click();
    await p.locator('[data-focus="system/locate"]').click();
  };
  await locate();
  await hostPatch(p,{...config,accent:'amber'});
  await p.locator('#row'+hit).waitFor();
  assert.deepEqual(await p.evaluate(()=>actions),['toggle','toggle']);
  await p.evaluate(()=>{
    actions.length=0;
    document.querySelector('#row').remove();
    const project=document.querySelector('[data-app-action-sidebar-project-id]');
    project.dataset.sidebarProjectMode='chatgpt';
    project.setAttribute('aria-current','page');
    project.dataset.appActionSidebarProjectCollapsed='true';
    project.setAttribute('aria-expanded','false');
  });
  await locate();
  await p.locator('#codex-prism-locate-status').waitFor();
  assert.deepEqual(await p.evaluate(()=>actions),[]);
  assert.equal(await p.locator(opener).count(),0);
});
