/* Codex Prism R10 · Added 2026-12-31 · GPL-3.0-only · See NOTICE
 * Synthetic Mac fixtures inspired by XiGuaOhh / Codex Prism v0.4.9. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,frames,hostPatch} from './r7-harness.mjs';

const team={intensity:0,motionLevel:'ultra',taskIsland:true,mascot:{enabled:true,species:'dragon',group:'solo'}};
const stage='#codex-prism-mascot-host';

test('the pet yields a native scroll shortcut, including its icon, without repeated page scans',async t=>{
  const p=await fixture(t,team);
  await p.waitForSelector(stage+' [data-mascot-id]');
  const [x,y]=await p.evaluate(stage=>{
    const panel=document.querySelector('main'),rect=document.querySelector(stage).getBoundingClientRect();
    const x=Math.round(rect.left+rect.width/2),y=Math.round(rect.bottom-18);
    const button=document.createElement('button'),icon=document.createElement('span');
    button.className='group/scroll-to-bottom extra';
    button.style.cssText='position:fixed;pointer-events:auto;z-index:30;width:32px;height:32px;left:'+(x-16)+'px;top:'+(y-16)+'px';
    icon.textContent='↓';icon.id='jump';button.append(icon);panel.append(button);
    button.onclick=()=>button.dataset.used='true';
    const query=panel.querySelectorAll;
    window.fullSearches=0;
    panel.querySelectorAll=function(sel){
      if(sel.includes('scroll-to-bottom'))fullSearches++;
      return query.call(this,sel);
    };
    return [x,y];
  },stage);
  const yielded=()=>p.locator(stage).getAttribute('data-cp-mascot-sb-yield');
  await p.mouse.move(x,y);
  assert.equal(await yielded(),'1');
  await p.mouse.click(x,y);
  assert.equal(await p.locator('[data-used="true"]').count(),1);
  const lookups=await p.evaluate(([x,y])=>{
    fullSearches=0;
    for(let i=0;i<48;i++)document.querySelector('#jump').dispatchEvent(new PointerEvent('pointermove',
      {bubbles:true,clientX:x+i%2,clientY:y,pointerType:'mouse'}));
    return fullSearches;
  },[x,y]);
  assert.equal(lookups,0);
  await p.mouse.move(80,160);
  assert.equal(await yielded(),null);
});

test('recycled rows defer scans with lightweight playback and independent scroll preferences',async t=>{
  const markup=html.replace('<div class="host-footer">','<section id="history">'+
    '<article data-turn-transcript><span>Earlier</span></article>'.repeat(96)+'</section><div class="host-footer">');
  const p=await fixture(t,{performanceMode:true,freezeOnScroll:false,longChat:true,taskIsland:true,
    motionLevel:'off',mascot:{enabled:false}},markup,{storage:{'codex-prism:continuous-motion-v1':'off'}});
  await frames(p,5);
  const counts=await p.evaluate(async()=>{
    const list=document.querySelector('#history'),rail=list.parentElement,root=document.querySelector('#root');
    const counts={row:0,portal:0,shell:0},scan=root.querySelectorAll;
    root.querySelectorAll=function(sel){
      if(sel==='[data-composer-surface-variant]')counts.shell++;
      return scan.call(this,sel);
    };
    for(let i=0;i<12;i++){
      rail.dispatchEvent(new Event('scroll'));
      const row=list.firstElementChild.cloneNode(true);
      const matches=row.matches,query=row.querySelectorAll;
      row.matches=function(sel){
        if(sel.includes('[data-composer-rail]'))counts.row++;
        return matches.call(this,sel);
      };
      row.querySelectorAll=function(sel){
        if(sel.includes('[role="menu"]'))counts.portal++;
        return query.call(this,sel);
      };
      list.firstElementChild.replaceWith(row);
      await new Promise(requestAnimationFrame);
    }
    return {...counts,held:!!root.querySelector('[data-cp-scrolling]')};
  });
  assert.deepEqual(counts,{row:0,portal:0,shell:0,held:true});
  await p.waitForSelector('[data-cp-scrolling]',{state:'detached'});
  await p.waitForSelector('#history article[data-cp-distant]',{state:'attached'});
});

test('nested menus, role reuse, inactive dialogs and teardown update only the affected overlays',async t=>{
  const markup=html.replace('<div class="host-footer">',
    '<article data-turn-transcript data-talvt-turn-state="in_progress"></article><div class="host-footer">');
  const p=await fixture(t,team,markup);
  await p.waitForSelector(stage+' [data-mascot-id]');
  await p.waitForSelector('#codex-prism-task-island');
  const state=()=>p.evaluate(stage=>{
    const visible=s=>getComputedStyle(document.querySelector(s)).visibility;
    return [visible(stage),visible('#codex-prism-task-island')];
  },stage);
  const normal=await state();
  assert.deepEqual(normal,['visible','visible']);
  await p.evaluate(()=>{
    const holder=document.createElement('section');
    holder.id='floating';
    holder.innerHTML='<div><div role="menu" data-state="open"></div></div>';
    document.body.append(holder);
  });
  const layer=p.locator('#floating');
  assert.deepEqual(await state(),['hidden','visible']);
  await layer.evaluate(n=>{
    const panel=n.firstChild.firstChild;
    panel.dataset.state='closed';
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
    document.querySelector('#root').append(n);
  });
  assert.deepEqual(await state(),normal);
  await layer.evaluate(n=>n.firstChild.firstChild.dataset.state='open');
  assert.deepEqual(await state(),['hidden','hidden']);
  await layer.evaluate(n=>n.dataset.appShellActivePage='false');
  assert.deepEqual(await state(),normal);
  await layer.evaluate(n=>n.dataset.appShellActivePage='true');
  assert.deepEqual(await state(),['hidden','hidden']);
  await layer.evaluate(n=>n.firstChild.firstChild.removeAttribute('role'));
  assert.deepEqual(await state(),normal);
  await layer.evaluate(n=>n.firstChild.firstChild.setAttribute('role','dialog'));
  await hostPatch(p,{...team,enabled:false});
  assert.equal(await p.locator('html[data-codex-prism-modal]').count(),0);
  await hostPatch(p,team);
  assert.equal(await p.locator('html[data-codex-prism-modal]').count(),1);
  await layer.evaluate(n=>n.remove());
  assert.equal(await p.locator('html[data-codex-prism-modal]').count(),0);
});
