/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE
 * Adapted from the GPL-3.0-only Codex Prism v0.4.7 renderer regressions
 * by XiGuaOhh. Every page and every usage notification is synthetic. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,frames,hostPatch,html} from './r7-harness.mjs';
import {normalizeConfig} from '../src/config/schema.mjs';

const A='aaaaaaaa-1111-1111-1111-111111111111', B='bbbbbbbb-2222-2222-2222-222222222222';
const C='cccccccc-3333-3333-3333-333333333333';
const defaults={language:'zh-CN',intensity:0,motionLevel:'off',mascot:{enabled:false},liquidGlass:false,
  contextCapsule:true,cacheHitRate:true,outputTps:true,deepSleep:true};
const hideKey='codex-prism:hide-native-ring-v1';
const selected='<div id="row" data-app-action-sidebar-thread-id="local:one" data-app-action-sidebar-thread-selected="true" data-app-action-sidebar-thread-host-id="local"></div>';
const toolbar=`<div data-composer-body style="position:relative;z-index:10;display:flex;align-items:center;justify-content:space-between;height:36px">
  <div data-composer-leading-controls><button id="attach" style="width:98px">Attach</button></div>
  <div data-composer-trailing-controls style="display:flex;gap:6px;align-items:center">
    <span id="ring" data-context-usage aria-label="上下文用量：63%" style="width:16px;height:16px"><svg width="16" height="16"><circle cx="8" cy="8" r="6" stroke-dasharray="15 4"/></svg></span>
    <button id="model" data-selected-reasoning-effort style="width:110px" aria-haspopup="menu">Model</button>
    <button id="send">Send</button>
  </div></div>`;
const box='[data-composer-surface-variant]', panel='#codex-prism-cache-details';
const values=page=>page.locator('.cp-usage b').allTextContents();
const empty=['—','—','—'];
const toggleSleep=async (page,hidden)=>{
  await page.evaluate(value=>{
    Object.defineProperty(document,'hidden',{value,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  await frames(page,4);
};
const wake=async page=>{
  await toggleSleep(page,true);
  assert.equal(await page.locator('.cp-usage').count(),0);
  await toggleSleep(page,false);
};
async function usage(t,{settings={},detached=false,hide=false,scale=1}={}){
  const markup=html.replace('</aside>',(detached?'':selected)+'</aside>')
    .replace('<div data-app-shell-fade','<section id="turns"></section><div data-app-shell-fade')
    .replace('<p><br></p></div></div>','<p><br></p></div></div>'+toolbar);
  const page=await fixture(t,{...defaults,...settings},markup,{
    deviceScaleFactor:scale,pathname:detached?'/detached-window.html':'/index.html',storage:hide?{[hideKey]:'on'}:{},
    prepare:async page=>page.evaluate(([a,b,c])=>{
      window.keys=[a,b,c];
      window.selectTurn=key=>{
        let node=document.querySelector('#active');
        if(!node){
          node=document.createElement('article');
          node.id='active';
          node.dataset.turnTranscript='';
          document.querySelector('#turns').append(node);
        }
        node.dataset.contentSearchTurnKey=key;
      };
      window.report=({host='local',id='one',key=a,total=100,cached=760,lastCached=300,used=450,capacity=1000,
        method='thread/tokenUsage/updated',origin=location.origin,source=true,override}={})=>{
        const tokenUsage=override || {total:{outputTokens:total,inputTokens:1000,cachedInputTokens:cached},
          last:{inputTokens:400,cachedInputTokens:lastCached,totalTokens:used},modelContextWindow:capacity};
        const params=method==='turn/started'?{threadId:id,turn:{id:key}}:{threadId:id,turnId:key,tokenUsage};
        window.dispatchEvent(new MessageEvent('message',{origin,source:source?window:null,
          data:{type:'mcp-notification',method,hostId:host,params}}));
      };
    },[A,B,C]),
  });
  await page.waitForSelector('.cp-usage[data-cp-stats="inline"]');
  return page;
}

test('Usage follows model and button widths at fractional and nested zoom without changing native hit targets',async t=>{
  const page=await usage(t,{scale:2});
  for(const [z,body,width,mode] of [[1,1,240,'inline'],[1.25,1,110,'inline'],[0.9,1.1,150,'inline'],
    [1.1,1,420,'row'],[1,1.25,110,'inline']]){
    await page.evaluate(([z,body,width])=>{
      document.body.style.zoom=body;
      document.querySelector('[data-app-shell-frame]').style.height=innerHeight/body+'px';
      document.querySelector('[data-composer-placement]').style.zoom=z;
      document.querySelector('#model').style.width=width+'px';
      document.querySelector('#model').style.height='32px';
    },[z,body,width]);
    await frames(page,5);
    const result=await page.evaluate(()=>{
      const bar=document.querySelector('.cp-usage'),r=bar.getBoundingClientRect();
      const ring=document.querySelector('#ring').getBoundingClientRect();
      const b=document.querySelector('[data-composer-surface-variant]').getBoundingClientRect();
      const misses=['#ring','#model','#send','#attach'].filter(selector=>{
        const el=document.querySelector(selector),c=el.getBoundingClientRect();
        return !el.contains(document.elementFromPoint(c.left+c.width/2,c.top+c.height/2)) ||
          !(r.left>=c.right || r.right<=c.left || r.top>=c.bottom || r.bottom<=c.top);
      });
      return {mode:bar.dataset.cpStats,misses,inside:r.left>=b.left && r.right<=b.right && r.bottom<=b.bottom,
        gap:ring.left-r.right,dy:r.top+r.height/2-ring.top-ring.height/2,zoom:bar.currentCSSZoom};
    });
    assert.equal(result.mode,mode,JSON.stringify(result));
    assert.ok(!result.misses.length && result.inside,JSON.stringify(result));
    if(mode==='inline')assert.ok(Math.abs(result.gap-9*result.zoom)<1.5 && Math.abs(result.dy)<1.5,JSON.stringify(result));
  }
  await page.locator('#attach').evaluate(n=>n.style.width='350px');
  await page.waitForSelector('.cp-usage[data-cp-stats="row"]');
  await page.locator('#attach').evaluate(n=>n.style.width='90px');
  await page.waitForSelector('.cp-usage[data-cp-stats="inline"]');
});

test('Compact usage yields to the editing area, preserves IME and returns after multiline reflow',async t=>{
  const page=await usage(t);
  await page.locator('.ProseMirror').focus();
  await page.evaluate(()=>{
    const ed=document.querySelector('.ProseMirror');
    ed.querySelector('p').textContent='测试文字'.repeat(9);
    getSelection().collapse(ed.querySelector('p').firstChild,8);
    ed.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
  });
  for(const single of [true,false,true,false]){
    await page.evaluate(single=>{
      const box=document.querySelector('[data-composer-surface-variant]');
      box.style.height='143px';box.dataset.composerLayout=single?'single-line':'multi-line';
      const input=box.querySelector('[data-composer-input-layout]');
      input.style.width=single?'71%':'100%';input.style.height=single?'40px':'72px';
      const tools=box.querySelector('[data-composer-body]');
      tools.style.position='absolute';tools.style.inset=(single?12:92)+'px 0 auto';
    },single);
    await frames(page,5);
    const state=await page.evaluate(()=>{
      const bar=document.querySelector('.cp-usage'),ed=document.querySelector('.ProseMirror');
      const r=bar.getBoundingClientRect(),input=document.querySelector('[data-composer-input-layout]').getBoundingClientRect();
      const ring=document.querySelector('#ring').getBoundingClientRect();
      return {visible:bar.checkVisibility({visibilityProperty:true}),mode:bar.dataset.cpStats,
        clear:r.left>=input.right || r.right<=input.left || r.top>=input.bottom || r.bottom<=input.top,
        dy:Math.abs(r.top+r.height/2-ring.top-ring.height/2),focused:document.activeElement===ed,offset:getSelection().anchorOffset};
    });
    assert.ok(state.focused && state.offset===8,JSON.stringify(state));
    if(single)assert.ok(!state.visible && state.mode==='collapsed',JSON.stringify(state));
    else assert.ok(state.visible && state.clear && state.dy<1.5,JSON.stringify(state));
  }
  await page.locator('.ProseMirror').evaluate(ed=>ed.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true})));
  await page.locator('#model').evaluate(n=>n.style.width='430px');
  await page.waitForSelector('.cp-usage[data-cp-stats="collapsed"]',{state:'attached'});
  await page.locator('#model').evaluate(n=>n.style.width='110px');
  await page.waitForSelector('.cp-usage[data-cp-stats="inline"]');
});

test('Cache details stay on screen, clear of the editor and toolbar, and honor keyboard focus at mixed zoom',async t=>{
  const page=await usage(t);
  for(const [width,mode] of [[1350,'inline'],[690,'row']]){
    await page.setViewportSize({width,height:640});
    await page.evaluate(()=>{
      document.body.style.zoom=1.1;
      document.querySelector('[data-app-shell-frame]').style.height=innerHeight/1.1+'px';
      document.querySelector('[data-composer-placement]').style.zoom=0.95;
      document.querySelector('#model').style.height='36px';
      report();
    });
    await frames(page,5);
    const details=await page.evaluate(()=>({
      mode:document.querySelector('.cp-usage').dataset.cpStats,
      area:['.cp-usage','#model','[data-composer-input-layout]','[data-composer-surface-variant]']
        .map(s=>document.querySelector(s).getBoundingClientRect().toJSON())
    }));
    assert.equal(details.mode,mode,JSON.stringify(details));
    await page.locator('.cp-usage-cache').focus();
    const tip=await page.locator(panel).boundingBox(),composer=await page.locator(box).boundingBox();
    assert.ok(tip && tip.x>=0 && tip.x+tip.width<=width && tip.y>=0 && tip.y+tip.height<=composer.y,JSON.stringify({tip,composer}));
    assert.deepEqual(await page.locator('.cp-cache-line strong').allTextContents(),['76%','75%']);
    await page.keyboard.press('Escape');
    await page.locator(panel).waitFor({state:'detached'});
    await page.locator('.cp-usage-cache').blur();
  }
});

test('The native ring and Prism chip toggle independently, preserve native geometry and only relay a hidden hover',async t=>{
  const page=await usage(t);
  const ring=page.locator('#ring'),chip=page.locator('.cp-usage-context');
  const before=await ring.boundingBox();
  const ringState=()=>ring.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return {visible:getComputedStyle(el).visibility,hit:el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};
  });
  assert.deepEqual(await ringState(),{visible:'visible',hit:true});
  await page.keyboard.press('Alt+Shift+p');
  await page.locator('[data-tab=appearance]').click();
  const hide=page.getByRole('switch',{name:'隐藏原生上下文环',exact:true});
  const show=page.getByRole('switch',{name:'上下文胶囊',exact:true});
  assert.equal(await hide.getAttribute('aria-checked'),'false');
  await hide.click();
  await ring.waitFor({state:'hidden'});
  await show.click();
  await chip.waitFor({state:'detached'});
  assert.equal(await ring.getAttribute('data-cp-context-source'),'prism');
  await hide.click();
  await ring.waitFor({state:'visible'});
  await show.click();
  await chip.waitFor({state:'visible'});
  await hide.click();
  await page.keyboard.press('Alt+Shift+p');
  await frames(page,4);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),hideKey),'on');
  assert.deepEqual(await ringState(),{visible:'hidden',hit:false});
  assert.deepEqual(await ring.boundingBox(),before);
  await page.evaluate(()=>{
    window.events=[];
    for(const type of ['pointerover','pointermove','pointerout','pointerleave','click','focus'])
      document.querySelector('#ring').addEventListener(type,()=>events.push(type));
  });
  await chip.hover();
  await page.mouse.move(1,1);
  assert.deepEqual(await page.evaluate(()=>events),['pointerover','pointermove','pointerout','pointerleave']);
  await page.evaluate(()=>window.__codexPrismDispose());
  assert.deepEqual(await ringState(),{visible:'visible',hit:true});
  assert.equal(await page.locator('[data-cp-context-source],[data-cp-context],.cp-usage').count(),0);
});

test('Context-only mode prefers the actual label and marks estimates from validated request counts',async t=>{
  const page=await usage(t,{hide:true,settings:{cacheHitRate:false,outputTps:false}});
  const attr=()=>page.locator('.cp-usage-context').getAttribute('data-cp-estimated');
  await page.evaluate(()=>{selectTurn(keys[0]);report();});
  await frames(page,3);
  assert.deepEqual(await values(page),['63%']);
  assert.equal(await attr(),null);
  await page.locator('#ring').evaluate(n=>n.removeAttribute('aria-label'));
  await page.waitForSelector('[data-cp-estimated]');
  assert.deepEqual(await values(page),['45%']);
  assert.match(await page.locator('.cp-usage-context').getAttribute('title'),/估算/);
  assert.match(await page.locator('.cp-usage-context b').evaluate(n=>getComputedStyle(n,'::before').content),/≈/);
  await page.evaluate(()=>{
    document.querySelector('#ring').remove();
    report({override:{last:{inputTokens:380,outputTokens:100,cachedInputTokens:300},modelContextWindow:1000}});
  });
  await frames(page,4);
  assert.deepEqual(await values(page),['48%']);
  await page.evaluate(()=>{
    selectTurn(keys[1]);report({key:keys[1],capacity:0});
  });
  await frames(page,4);
  assert.deepEqual(await values(page),['—']);
  await page.evaluate(()=>report({key:keys[1],used:1200}));
  await frames(page,4);
  assert.deepEqual(await values(page),['100%']);
  await page.locator('[data-composer-trailing-controls]').evaluate(el=>el.insertAdjacentHTML('afterbegin',
    '<span id="ring" data-context-usage aria-label="Context usage 38,5%" style="width:16px;height:16px"></span>'));
  await frames(page,4);
  assert.deepEqual(await values(page),['38.5%']);
  assert.equal(await attr(),null);
});

test('Visible UUID wins during stale sidebar selection. Reports for older turns, other hosts and Side Chat stay isolated',async t=>{
  const page=await usage(t);
  await page.evaluate(()=>{
    document.querySelector('#ring').remove();
    document.querySelector('main').dataset.appShellActivePage='true';
    document.querySelector('#turns').innerHTML='<article data-content-search-turn-key="'+keys[0]+'"></article>';
    selectTurn(keys[1]);
    document.querySelector('main').insertAdjacentHTML('beforeend',
      '<div data-work-side-chat="true" id="side"><article data-content-search-turn-key="'+keys[2]+'"></article></div>'+
      '<div data-app-shell-active-page="false"><article data-content-search-turn-key="'+keys[0]+'"></article></div>');
    report({key:keys[0],cached:110});
    report({key:keys[1],id:'two',cached:350,used:430});
  });
  await frames(page,4);
  assert.deepEqual(await values(page),['35%','—','43%']);
  await page.evaluate(()=>{
    report({key:keys[0],cached:620});
    report({id:'side',key:keys[2],cached:760});
    report({id:'two',host:'remote',key:keys[1],cached:620});
    report({id:'one',key:keys[1],cached:910});
    report({id:'two',key:keys[1],cached:860,source:false});
    report({id:'two',key:keys[1],cached:720,origin:'https://untrusted.invalid'});
    report({id:'two',key:keys[1],cached:610,host:{bad:true}});
    report({id:'remote:two',key:keys[1],cached:630});
    document.querySelector('#row').dataset.appActionSidebarThreadId='local:two';
  });
  await frames(page,4);
  assert.deepEqual(await values(page),['35%','—','43%']);
  assert.equal(await page.locator('#side .cp-usage').count(),0);
  await page.locator('.cp-usage-cache').hover();
  await page.waitForSelector(panel);
  await page.evaluate(()=>{
    const turn=document.querySelector('#active');
    delete turn.dataset.contentSearchTurnKey;
    turn.dataset.turnId=keys[2];
  });
  await frames(page,4);
  assert.deepEqual(await values(page),empty);
  assert.equal(await page.locator(panel).count(),0);
  await page.evaluate(()=>report({key:keys[2],id:'local:two',used:240}));
  await frames(page,4);
  assert.deepEqual(await values(page),['76%','—','24%']);
  await page.evaluate(()=>{
    const row=document.querySelector('#row');
    row.dataset.appActionSidebarThreadHostId='remote';
    row.dataset.appActionSidebarThreadId='remote:two';
  });
  await frames(page,4);
  assert.deepEqual(await values(page),empty);
  await page.evaluate(()=>report({key:keys[2],host:'remote',id:'two',cached:810}));
  await frames(page,4);
  assert.deepEqual(await values(page),['81%','—','45%']);
  await page.locator('#row').evaluate(n=>n.remove());
  await wake(page);
  assert.deepEqual(await values(page),empty,'Ambiguous detached UUID must not restore a different host');
});

test('A detached composer retains verified values through replacement and sleep without borrowing a timing baseline',async t=>{
  const page=await usage(t,{detached:true});
  await page.evaluate(()=>{
    document.querySelector('[data-composer-trailing-controls]').remove();
    selectTurn(keys[0]);
    let tick=1000;
    Object.defineProperty(performance,'now',{configurable:true,value:()=>tick});
    report({total:100});tick+=500;report({total:100});tick+=500;report({total:160});
    delete performance.now;
  });
  const readings=['76%','60.0','45%'];
  await frames(page,4);
  assert.deepEqual(await values(page),readings);
  await page.evaluate(()=>{
    const old=document.querySelector('[data-composer-surface-variant]');
    const next=document.createElement('div');
    next.setAttribute('data-composer-surface-variant','default');
    next.innerHTML='<div data-composer-input-layout><div class="ProseMirror" contenteditable="true"><p><br></p></div></div>';
    old.replaceWith(next);
  });
  await frames(page,5);
  assert.deepEqual(await values(page),readings);
  await wake(page);
  assert.deepEqual(await values(page),readings);
  await page.locator('.cp-usage-cache').hover();
  assert.deepEqual(await page.locator('.cp-cache-tokens').allTextContents(),['760 / 1,000','300 / 400']);
  await page.mouse.move(1,1);
  await page.evaluate(()=>report({key:keys[1],method:'turn/started'}));
  await frames(page,3);
  assert.deepEqual(await values(page),readings);
  await page.evaluate(()=>selectTurn(keys[1]));
  await frames(page,4);
  assert.deepEqual(await values(page),readings);
  await wake(page);
  assert.deepEqual(await values(page),readings);
  await page.evaluate(()=>{
    Object.defineProperty(performance,'now',{configurable:true,value:()=>12000});
    report({key:keys[1],total:260,cached:310,used:380});
    delete performance.now;
  });
  await frames(page,4);
  assert.deepEqual(await values(page),['31%','60.0','38%']);
  await page.evaluate(()=>{
    Object.defineProperty(performance,'now',{configurable:true,value:()=>13000});
    report({key:keys[1],total:300,cached:420,used:390});
    delete performance.now;
  });
  await frames(page,4);
  assert.deepEqual(await values(page),['42%','40.0','39%']);
  await page.evaluate(()=>selectTurn(keys[2]));
  await frames(page,4);
  assert.equal(await page.locator('.cp-usage').count(),0);
  await page.evaluate(()=>selectTurn(keys[1]));
  await frames(page,4);
  assert.deepEqual(await values(page),['42%','40.0','39%']);
  const store=await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
  assert.doesNotMatch(store,/aaaaaaa|bbbbbbb|local:one|inputTokens|outputTokens/);
  await hostPatch(page,{...defaults,enabled:false});
  await frames(page,3);
  await hostPatch(page,defaults);
  await frames(page,4);
  assert.equal(await page.locator('.cp-usage').count(),0);
});

test('Row replacement, short-key reuse and late sidebar insertion cannot restore unverified context',async t=>{
  const page=await usage(t,{settings:{cacheScope:'request'}});
  await page.evaluate(()=>{
    document.querySelector('#ring').remove();
    document.querySelector('aside').dataset.sidebarNavigationRoot='';
    report({key:'short-key'});
  });
  await frames(page,4);
  assert.deepEqual(await values(page),['75%','—','—']);
  await page.locator('.cp-usage-cache').focus();
  await page.evaluate(()=>{
    const row=document.querySelector('#row'), next=row.cloneNode();
    next.dataset.appActionSidebarThreadId='local:two';row.replaceWith(next);
  });
  await frames(page,4);
  assert.deepEqual(await values(page),empty);
  assert.equal(await page.locator(panel).count(),0);
  await page.evaluate(()=>{
    report({key:'short-key'});
    report({key:'short-key',id:'two',lastCached:200});
  });
  await frames(page,4);
  assert.deepEqual(await values(page),['50%','—','—']);
  await wake(page);
  assert.deepEqual(await values(page),empty);
  await page.evaluate(()=>selectTurn('short-key'));
  await wake(page);
  assert.deepEqual(await values(page),empty);
  await page.evaluate(()=>{
    selectTurn(keys[1]);
    report({key:keys[1],id:'two',method:'turn/started'});
  });
  await frames(page,4);
  assert.deepEqual(await values(page),['50%','—','—']);
  await page.evaluate(()=>{
    document.querySelector('#active').remove();
    document.querySelector('#row').remove();
    report({key:'short-key',id:'two',lastCached:110});
  });
  await frames(page,4);
  assert.deepEqual(await values(page),empty);
  await page.evaluate(row=>{
    document.querySelector('aside').insertAdjacentHTML('afterbegin',row);
    report({key:'short-key',lastCached:80});
  },selected);
  await frames(page,4);
  assert.deepEqual(await values(page),['20%','—','—']);
});

test('Long chat reuses one visible-key lookup and defers virtualized scroll churn until settlement',async t=>{
  const page=await usage(t,{settings:{longChat:true,freezeOnScroll:true}});
  await page.evaluate(()=>{
    const turns=document.querySelector('#turns');
    const fragment=document.createDocumentFragment();
    for(let i=0;i<800;i++){
      const item=document.createElement('div');
      item.dataset.contentSearchTurnKey='turn'+i;
      fragment.append(item);
    }
    turns.append(fragment);selectTurn(keys[0]);
    document.querySelector('#ring').remove();
  });
  await frames(page,6);
  await page.evaluate(()=>{
    const scope=document.querySelector('main');
    const query=scope.querySelectorAll.bind(scope);
    window.scans=0;
    scope.querySelectorAll=sel=>{
      if(sel==='[data-content-search-turn-key],[data-turn-transcript][data-turn-id]')scans++;
      return query(sel);
    };
    for(let i=0;i<70;i++)report({cached:650+i,total:50+i});
  });
  await frames(page,4);
  await page.locator('.cp-usage-cache').hover();
  await page.waitForSelector(panel);
  assert.equal(await page.evaluate(()=>scans),1);
  assert.deepEqual(await values(page),['71.9%','—','45%']);
  await page.mouse.move(1,1);
  const during=await page.evaluate(async()=>{
    const rail=document.querySelector('[data-app-action-timeline-scroll]');
    const model=document.querySelector('#model');
    let rects=0;
    const rect=model.getBoundingClientRect.bind(model);
    model.getBoundingClientRect=()=>{rects++;return rect();};
    scans=0;
    for(let i=0;i<12;i++){
      rail.dispatchEvent(new Event('scroll'));
      const key=i===11?keys[1]:'moving'+i;
      selectTurn(key);
      report({key,cached:800+i*10,used:750});
      await new Promise(requestAnimationFrame);
    }
    return {scans,rects,cache:document.querySelector('.cp-usage-cache b').textContent};
  });
  assert.deepEqual(during,{scans:0,rects:0,cache:'—'});
  await page.waitForFunction(()=>document.querySelector('.cp-usage-cache b').textContent==='91%');
  assert.deepEqual(await values(page),['91%','—','75%']);
  assert.equal(await page.evaluate(()=>scans),1);
});

test('Hide native ring never hides microphone, Stop or upload spinners and recognizes the localized host graphic',async t=>{
  const page=await usage(t,{hide:true});
  await page.evaluate(()=>{
    const group=document.querySelector('[data-composer-trailing-controls]');
    const spinner='<span class="icon-xs text-codex-description" role="img" aria-label="Progress 92%">'+
      '<svg width="12" height="12"><circle/><circle stroke-dasharray="100" stroke-dashoffset="8"/></svg></span>';
    group.insertAdjacentHTML('afterbegin','<button data-dictation-button>'+spinner+'</button>'+
      '<button data-stop-response>'+spinner+'</button><span role="progressbar">'+spinner+'</span>'+
      '<span aria-label="Upload 93%"><svg width="12" height="12"><circle stroke-dasharray="100"/></svg></span>');
  });
  await frames(page,5);
  assert.equal(await page.locator('[data-cp-context-source]').getAttribute('id'),'ring');
  assert.deepEqual(await values(page),['—','—','63%']);
  await page.locator('#ring').evaluate(n=>n.remove());
  await frames(page,5);
  assert.equal(await page.locator('[data-cp-context-source],[data-cp-context]').count(),0);
  assert.deepEqual(await values(page),empty);
  await page.evaluate(()=>{
    const model=document.querySelector('#model');
    model.insertAdjacentHTML('beforebegin','<span id="localized" class="icon-xs text-codex-description" role="img" aria-label="Utilisation du contexte 71 %">'+
      '<svg width="12" height="12"><circle/><circle stroke-dasharray="100" stroke-dashoffset="29"/></svg></span>');
  });
  await frames(page,5);
  assert.equal(await page.locator('[data-cp-context-source]').getAttribute('id'),'localized');
  assert.deepEqual(await values(page),['—','—','71%']);
});

test('A rowless short key keeps its first host and thread until a replacement node or an exact selection',async t=>{
  const page=await usage(t,{detached:true});
  await page.evaluate(()=>{
    selectTurn('short');
    report({id:'two',key:'short',cached:810});
    report({id:'three',key:'short',cached:420});
    report({host:'remote',id:'two',key:'short',cached:230});
  });
  await frames(page,4);
  assert.deepEqual(await values(page),['81%','—','63%']);
  await page.evaluate(()=>{
    report({id:'two',key:'short',cached:790});
    report({id:'three',key:'short',cached:110});
  });
  await frames(page,4);
  assert.equal((await values(page))[0],'79%');
  await page.evaluate(()=>{
    const previous=document.querySelector('#active');
    previous.replaceWith(previous.cloneNode());
    report({id:'three',key:'short',cached:610});
    report({id:'two',key:'short',cached:340});
  });
  await frames(page,4);
  assert.equal((await values(page))[0],'61%');
  await page.evaluate(row=>{
    document.querySelector('aside').insertAdjacentHTML('beforeend',row);
    report({id:'one',key:'short',cached:370});
    report({id:'three',key:'short',cached:460});
  },selected);
  await frames(page,4);
  assert.equal((await values(page))[0],'37%');
});

const afterOptOut={
  cacheHitRate:['—','60.0','45%'],
  outputTps:['76%','—','45%'],
  contextCapsule:['76%','60.0','—'],
};
test('Deep sleep remembers each opt-out even if it was reversed before the composer awakened',async t=>{
  const page=await usage(t);
  await page.evaluate(()=>{
    document.querySelector('#ring').remove();
    selectTurn(keys[0]);
  });
  for(const [key,expected] of Object.entries(afterOptOut)){
    await page.evaluate(()=>{
      let now=1000;
      Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
      report();now+=1000;report({total:160});
      delete performance.now;
    });
    await frames(page,4);
    assert.deepEqual(await values(page),['76%','60.0','45%']);
    await toggleSleep(page,true);
    await hostPatch(page,{...defaults,[key]:false});
    await hostPatch(page,defaults);
    await toggleSleep(page,false);
    assert.deepEqual(await values(page),expected,key);
  }
});

test('A queued notification cannot outlive an off/on cycle or establish a TPS baseline from before opt-in',async t=>{
  const page=await usage(t);
  await page.evaluate(()=>{
    document.querySelector('#ring').remove();
    selectTurn(keys[0]);
  });
  for(const [key,expected] of Object.entries(afterOptOut)){
    await hostPatch(page,{...defaults,enabled:false});
    await hostPatch(page,defaults);
    await frames(page,4);
    await page.evaluate(({key,cfg})=>{
      let now=1000;
      Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
      report();now+=1000;report({total:160});
      // Neither queued microtask has run yet.
      window.__codexPrismApplyHostState({...cfg,[key]:false},false);
      window.__codexPrismApplyHostState(cfg,false);
      delete performance.now;
    },{key,cfg:normalizeConfig(defaults)});
    await frames(page,5);
    assert.deepEqual(await values(page),expected,key);
    if(key==='outputTps'){
      await page.evaluate(()=>{
        Object.defineProperty(performance,'now',{configurable:true,value:()=>3000});
        report({total:290});
        delete performance.now;
      });
      await frames(page,4);
      assert.equal((await values(page))[1],'—');
    }
  }
});

test('Opt-out and teardown erase unowned duplicate bars, ring markers and tooltip contents in cached pages',async t=>{
  const page=await usage(t,{hide:true});
  await page.evaluate(()=>{selectTurn(keys[0]);report();});
  await frames(page,4);
  await page.locator('.cp-usage-cache').focus();
  await page.waitForSelector(panel);
  await page.evaluate(()=>{
    const cache=document.createElement('section');
    cache.id='cached';cache.hidden=true;
    const tip=document.createElement('div');
    tip.setAttribute('data-cp-context-panel','near');
    tip.style.setProperty('--cp-usage','83%');
    cache.append(document.querySelector('[data-composer-surface-variant]').cloneNode(true),
      document.querySelector('.cp-cache-details').cloneNode(true),tip);
    document.body.append(cache);
  });
  const stale='#cached :is(.cp-usage,.cp-cache-details,[data-cp-context],[data-cp-context-source],[data-cp-context-panel])';
  assert.ok(await page.locator(stale).count()>=4);
  await hostPatch(page,{...defaults,cacheHitRate:false});
  await frames(page,4);
  assert.equal(await page.locator(stale).count(),0);
  assert.equal(await page.locator('#cached > div:last-child').evaluate(n=>n.style.getPropertyValue('--cp-usage')),'');
  assert.equal(await page.locator('#root [data-cp-context-source="prism"]').count(),1);
  assert.equal(await page.locator('#root .cp-usage').count(),1);
  const noCounters={...defaults,cacheHitRate:false,contextCapsule:false,outputTps:false};
  await hostPatch(page,noCounters);
  await frames(page,4);
  await page.evaluate(()=>{
    document.querySelector('#cached').append(document.querySelector('#root [data-composer-surface-variant]').cloneNode(true));
  });
  assert.equal(await page.locator(stale).count(),1);
  await hostPatch(page,{...noCounters,enabled:false});
  assert.equal(await page.locator(stale).count(),0);
  await hostPatch(page,defaults);
  await frames(page,4);
  await page.evaluate(()=>{
    document.querySelector('#cached').append(document.querySelector('#root [data-composer-surface-variant]').cloneNode(true));
    window.__codexPrismDispose();
  });
  assert.equal(await page.locator(stale).count(),0);
});
