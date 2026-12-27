/* Codex Prism R7 · Added 2026-12-27 · GPL-3.0-only · See NOTICE
 * Adapted from XiGuaOhh/codex-prism v0.4.7 renderer tests by XiGuaOhh,
 * jjj-n and contributors. Synthetic main and Side Chat surfaces only. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,hostPatch,frames} from './r7-harness.mjs';

const stage='#codex-prism-mascot-host';
const editor='[data-composer-surface-variant]';
const rail='[data-app-action-timeline-scroll]';
const team=['whale','cat','dragon','clawd'];
const settings={intensity:0,motionLevel:'off',mascot:{enabled:true,customTeam:true,lineup:team,habitat:'lantern'}};
const home=page=>page.waitForFunction(selector=>{
  const style=getComputedStyle(document.querySelector(selector));
  return style.top==='-75px' && style.visibility==='visible';
},stage);
const clear=(page,id)=>page.waitForFunction(([selector,id])=>{
  const pets=document.querySelector(selector), obstruction=document.querySelector(id);
  const gap=obstruction.getBoundingClientRect().top-pets.getBoundingClientRect().bottom;
  return getComputedStyle(pets).visibility==='visible' && gap>=2 && gap<9;
},[stage,id]);
const order=page=>page.locator('[data-mascot-id]').evaluateAll(nodes=>
  nodes.sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left).map(n=>n.dataset.mascotId));

test('Typing snow avoids panel and queue searches while a real queued instruction still moves the team',async t=>{
  const page=await fixture(t,{...settings,motionLevel:'smooth',mascot:{...settings.mascot,snow:true,size:'sm'}});
  await home(page);
  const snow=await page.locator(stage).evaluate(async host=>{
    const proto=Element.prototype,{matches,closest}=proto;
    let checks=0;
    proto.matches=function(selector){
      if(this.classList.contains('cp-flake') && /data-composer-rail|data-work-side-chat/.test(selector))checks++;
      return matches.call(this,selector);
    };
    proto.closest=function(selector){
      if(this===host && selector.includes('data-app-action-sidebar-scroll'))checks++;
      return closest.call(this,selector);
    };
    try{
      document.querySelector('.ProseMirror').dispatchEvent(new InputEvent('input',{bubbles:true,data:'!'}));
      const dots=Array.from(host.querySelectorAll('.cp-flake'));
      const frames=dots.map(dot=>{
        const [animation]=dot.getAnimations(),keys=animation.effect.getKeyframes();
        return {duration:animation.effect.getTiming().duration,opacity:keys.map(k=>Number(k.opacity)),
          ignored:dot.getAttribute('aria-hidden')==='true',drift:!!keys.at(-1).translate};
      });
      await Promise.resolve();
      // Real host additions in the same batch as flake removals still count.
      dots.forEach(dot=>dot.remove());
      host.parentElement.parentElement.insertAdjacentHTML('afterbegin',
        '<div id="queue" data-composer-rail data-composer-rail-placement="above" style="margin-bottom:-6px"><div data-composer-rail-item>Pending</div></div>');
      await Promise.resolve();
      return {checks,frames};
    }finally{proto.matches=matches;proto.closest=closest;}
  });
  assert.equal(snow.frames.length,3);
  for(const flake of snow.frames){
    assert.ok(flake.ignored && flake.drift && flake.duration>=460 && flake.duration<=910);
    assert.deepEqual(flake.opacity,[0,1,0]);
  }
  await clear(page,'#queue');
  assert.equal(snow.checks,0);
});

test('Queued instructions wrap, translate, collapse and leave the original team in place',async t=>{
  const page=await fixture(t,{...settings,mascot:{...settings.mascot,size:'sm'}});
  const before=await page.locator(editor).boundingBox();
  await page.locator(stage).evaluate(el=>{
    window.original=el;
    const root=el.parentElement.parentElement;
    root.style.zoom='1.25';
    root.insertAdjacentHTML('afterbegin','<div id="move"><div id="queue" data-composer-rail data-composer-rail-placement="above" style="margin-bottom:-6px"><div id="item" data-composer-rail-item style="max-width:210px">One</div></div></div>');
  });
  await clear(page,'#queue');
  const item=page.locator('#item'), queue=page.locator('#queue');
  await item.evaluate(n=>n.textContent='A wrapped instruction. '.repeat(10));
  await clear(page,'#queue');
  assert.ok((await item.boundingBox()).height>100);
  await item.evaluate(n=>n.textContent='One');
  await clear(page,'#queue');
  await page.locator('#move').evaluate(n=>n.style.transform='translateY(-160px)');
  await home(page);
  await page.locator('#move').evaluate(n=>n.style.transform='');
  await clear(page,'#queue');
  for(const attr of ['hidden','inert','aria-hidden']){
    await queue.evaluate((n,k)=>n.setAttribute(k,'true'),attr);
    await home(page);
    await queue.evaluate((n,k)=>n.removeAttribute(k),attr);
    await clear(page,'#queue');
  }
  await queue.evaluate(n=>n.dataset.composerRailPlacement='below');
  await home(page);
  await queue.evaluate(n=>n.dataset.composerRailPlacement='above');
  await clear(page,'#queue');
  await page.locator('#move').evaluate(n=>{n.parentElement.style.zoom='';n.remove();});
  await home(page);
  assert.equal(await page.locator(stage).evaluate(el=>window.original===el),true);
  assert.deepEqual(await order(page),team);
  assert.deepEqual(await page.locator(editor).boundingBox(),before);
});

test('A pair of queued rails follows visual order during a finite transition and stops measuring afterwards',async t=>{
  const page=await fixture(t,{...settings,motionLevel:'smooth',reduceCodexMotion:false});
  await page.locator(stage).evaluate(el=>el.parentElement.insertAdjacentHTML('afterbegin',`
    <div id="lower" data-composer-rail style="position:absolute;top:-42px;width:320px;height:42px">Lower</div>
    <div id="upper" data-composer-rail style="position:absolute;top:-134px;width:320px;height:78px;transition:transform .65s linear">Upper</div>`));
  await clear(page,'#upper');
  const updates=await page.locator('#upper').evaluate(async n=>{
    const positions=new Set(),pet=document.querySelector('#codex-prism-mascot-host');
    const obs=new MutationObserver(()=>positions.add(pet.style.top));
    obs.observe(pet,{attributeFilter:['style']});
    n.style.transform='translateY(-40px)';
    await Promise.all(n.getAnimations().map(animation=>animation.finished));
    obs.disconnect();
    return positions.size;
  });
  assert.ok(updates>=3,'the stage must follow intermediate positions');
  await clear(page,'#upper');
  await frames(page,4);
  const reads=await page.locator('#upper').evaluate(async n=>{
    const original=n.getBoundingClientRect;
    let count=0;
    n.getBoundingClientRect=function(){count++;return original.call(this);};
    for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);
    n.getBoundingClientRect=original;
    return count;
  });
  assert.equal(reads,0);
  await page.locator('#upper').evaluate(n=>n.remove());
  await clear(page,'#lower');
});

const live=html.replace('<div class="host-footer">',`
  <article id="turn" data-turn-transcript data-talvt-turn-state="in_progress"
    style="position:fixed;bottom:121px;right:320px;width:300px">
    <span data-activity-text-slot>Working</span>
    <div id="prompt" data-user-message-bubble style="height:52px">A</div>
  </article><div class="host-footer">`);

test('The last active bubble yields to a reply or a newer instruction, including movement without resizing',async t=>{
  const page=await fixture(t,settings,live);
  const turn=page.locator('#turn');
  await clear(page,'#prompt');
  await turn.evaluate(n=>n.style.transform='translateY(-165px)');
  await home(page);
  await turn.evaluate(n=>n.style.transform='');
  await clear(page,'#prompt');
  await turn.evaluate(n=>n.insertAdjacentHTML('beforeend','<div id="next" data-user-message-bubble style="height:84px">B</div>'));
  await clear(page,'#next');
  await page.locator('#next').evaluate(n=>n.remove());
  await clear(page,'#prompt');
  await turn.evaluate(n=>n.insertAdjacentHTML('beforeend','<div id="reply" style="height:125px">Reply</div>'));
  await home(page);
  await page.locator('#reply').evaluate(n=>n.remove());
  await clear(page,'#prompt');
  await turn.evaluate(n=>{n.dataset.talvtTurnState='complete';n.dataset.turnStatus='completed';});
  await home(page);
});

test('Timeline scrolling alone can move a live bubble away from a fixed composer and back',async t=>{
  const markup=live.replace('<div data-app-action-timeline-scroll>',
    '<div data-app-action-timeline-scroll style="height:100%;overflow:auto;position:relative"><div style="height:1800px"></div>')
    .replace('position:fixed;bottom:121px','position:absolute;bottom:121px')
    .replace('<div class="host-footer">','<div class="host-footer" style="position:fixed;left:268px">');
  const page=await fixture(t,settings,markup);
  await clear(page,'#prompt');
  await page.locator(rail).evaluate(n=>n.scrollTop=180);
  await home(page);
  await page.locator(rail).evaluate(n=>n.scrollTop=0);
  await clear(page,'#prompt');
});

test('No room parks GPU buffers without moving the editor, then restores the same actors',async t=>{
  const page=await fixture(t,settings,live);
  await clear(page,'#prompt');
  const before=await page.locator(editor).boundingBox();
  const pets=page.locator(stage);
  await pets.evaluate(el=>window.firstTeam=Array.from(el.querySelectorAll('[data-mascot-id] canvas')));
  const prompt=page.locator('#prompt');
  await prompt.evaluate(n=>n.style.height='1300px');
  await pets.waitFor({state:'hidden'});
  assert.equal(await pets.count(),1);
  assert.equal(await page.evaluate(()=>firstTeam.length===4 && firstTeam.every(c=>c.isConnected && !c.width && !c.height)),true);
  assert.deepEqual(await page.locator(editor).boundingBox(),before);
  await prompt.evaluate(n=>n.style.height='100px');
  await clear(page,'#prompt');
  assert.equal(await page.evaluate(()=>firstTeam.every(c=>c.isConnected && c.width && c.height)),true);
  assert.deepEqual(await order(page),team);
});

test('Streaming text reuses the cached bubble and Side Chat cannot displace the main team',async t=>{
  const page=await fixture(t,{...settings,motionLevel:'smooth'},live);
  await clear(page,'#prompt');
  await page.locator('#turn').evaluate(turn=>{
    turn.insertAdjacentHTML('beforeend','<section data-work-side-chat="true" style="position:fixed;bottom:121px;right:320px;width:300px"><div data-user-message-bubble style="height:127px">Side</div></section>');
    const root=document.querySelector('[data-thread-composer-backdrop]');
    root.insertAdjacentHTML('afterbegin','<div role="tabpanel" data-tab-id="sidechat:1" data-app-shell-tab-panel-controller="right" style="position:fixed;bottom:121px;right:320px;width:300px"><div data-composer-rail style="height:200px">Side</div></div>');
  });
  await frames(page,5);
  await clear(page,'#prompt');
  const counts=await page.evaluate(async()=>{
    const turn=document.querySelector('#turn'),bubble=document.querySelector('#prompt');
    const slot=turn.querySelector('[data-activity-text-slot]');
    const original=turn.querySelectorAll,rect=bubble.getBoundingClientRect;
    let scans=0,reads=0,registrations=0;
    turn.querySelectorAll=function(selector){
      if(selector.includes('[data-user-message-bubble]'))scans++;
      return original.call(this,selector);
    };
    bubble.getBoundingClientRect=function(){reads++;return rect.call(this);};
    for(const observer of [ResizeObserver,MutationObserver]){
      const observe=observer.prototype.observe;
      observer.prototype.observe=function(node,options){
        if(node===bubble || node===turn)registrations++;
        return observe.call(this,node,options);
      };
    }
    for(let i=0;i<12;i++){
      slot.textContent='Working '+i;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    }
    return {scans,reads,registrations};
  });
  assert.deepEqual(counts,{scans:0,reads:0,registrations:0});
  assert.equal(await page.locator(stage).count(),1);
  await page.locator('#prompt').evaluate(n=>n.remove());
  await home(page);
});

const split=html.replace('<div data-app-action-timeline-scroll>','<div data-app-action-timeline-scroll style="height:100%;overflow:auto">')
  .replace('<div class="host-footer">',`
    <div style="min-height:100%;display:flex;flex-direction:column">
      <div data-thread-user-message-navigation-content style="display:flex;flex-direction:column;padding-bottom:32px;flex:1 0 auto">
        <div id="tail" data-user-message-bubble style="margin-top:auto">Latest</div>
      </div><div style="flex:none;height:114px"></div>
    </div><div class="host-footer">`);
test('Split transcripts gain clearance only at the bottom and keep a manual reading position',async t=>{
  const page=await fixture(t,settings,split);
  const timeline=page.locator(rail);
  const gap=()=>page.evaluate(selector=>document.querySelector(selector).getBoundingClientRect().top-
    document.querySelector('#tail').getBoundingClientRect().bottom,editor);
  const off=()=>hostPatch(page,{...settings,mascot:{enabled:false}});
  assert.ok(await gap()>=64);
  await off();
  assert.equal(await gap(),32);
  await timeline.evaluate(n=>{
    n.querySelector('[data-thread-user-message-navigation-content]').style.minHeight='1800px';
    n.scrollTop=237;
  });
  await hostPatch(page,settings);
  await frames(page,3);
  assert.deepEqual(await timeline.evaluate(n=>[n.scrollTop,n.hasAttribute('data-cp-pet-clearance')]),[237,false]);
  await timeline.evaluate(n=>n.scrollTop=n.scrollHeight);
  await page.waitForSelector('[data-cp-pet-clearance]',{state:'attached'});
  assert.ok(await gap()>=64);
  const scroll=await timeline.evaluate(n=>{
    n.scrollTop-=8;
    n.dispatchEvent(new Event('scrollend'));
    const small=n.scrollHeight-n.clientHeight-n.scrollTop;
    n.scrollTop=237;
    n.dispatchEvent(new Event('scrollend'));
    return [small,n.scrollTop,n.hasAttribute('data-cp-pet-clearance')];
  });
  assert.deepEqual(scroll,[8,237,false]);
  await off();
  await timeline.evaluate(n=>n.scrollTop=n.scrollHeight);
  await hostPatch(page,settings);
  assert.ok(await gap()>=64);
  assert.equal(await timeline.evaluate(n=>n.scrollHeight-n.clientHeight-n.scrollTop),0);
  await page.evaluate(()=>window.__codexPrismDispose());
  assert.equal(await page.locator('[data-cp-pet-clearance],[data-cp-stage-parent]').count(),0);
});

test('When the host moves the same editor to another timeline, only the new one owns the reserve',async t=>{
  const page=await fixture(t,settings,split);
  await page.locator('[data-cp-pet-clearance]').evaluate(old=>{
    window.retained=old.querySelector('#codex-prism-mascot-host');
    const next=document.createElement('div');
    next.dataset.appActionTimelineScroll='';
    next.style.cssText=old.style.cssText;
    next.append(old.firstElementChild.cloneNode(true),old.querySelector('.host-footer'));
    old.after(next);
    old.hidden=true;
  });
  await hostPatch(page,settings);
  assert.deepEqual(await page.locator(rail).evaluateAll(nodes=>nodes.map(n=>
    [n.hasAttribute('data-cp-pet-clearance'),n.contains(window.retained)])),[[false,false],[true,true]]);
});

test('A desktop switch releases backing stores and restores the same stack before focus, even after repeated sleep',async t=>{
  const page=await fixture(t,{...settings,language:'zh-CN',motionLevel:'smooth',deepSleep:true});
  await page.keyboard.press('Alt+Shift+p');
  await page.locator('[data-tab=mascot]').click();
  await page.getByRole('button',{name:'叠叠乐',exact:true}).click();
  await page.waitForFunction(()=>{
    const y=Array.from(document.querySelectorAll('[data-mascot-id]'),n=>n.getBoundingClientRect().top);
    return y.length===4 && Math.max(...y)-Math.min(...y)>10;
  });
  const state=await page.evaluate(selector=>{
    const original=document.querySelector(selector),prop=original.querySelector('.cp-rig-habitat-prop');
    const actors=Array.from(original.querySelectorAll('[data-mascot-id]'));
    const pixels=actors.map(n=>n.querySelector('canvas'));
    Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>false});
    dispatchEvent(new Event('blur'));
    function visibility(value){
      Object.defineProperty(document,'hidden',{configurable:true,value});
      document.dispatchEvent(new Event('visibilitychange'));
    }
    const result=[];
    for(let i=0;i<2;i++){
      visibility(true);
      const released=!original.isConnected && pixels.every(n=>!n.width && !n.height);
      visibility(false);
      const tops=actors.map(n=>n.getBoundingClientRect().top);
      result.push({released,same:document.querySelector(selector)===original && prop.isConnected,
        habitat:prop.dataset.habitatMode,stack:Math.max(...tops)-Math.min(...tops)>10,
        drawn:pixels.every(n=>n.isConnected && n.width>0 && n.height>0 &&
          n.getContext('2d').getImageData(0,0,n.width,n.height).data.some((value,i)=>i%4===3 && value>0))});
    }
    visibility(true);
    window.__codexPrismDispose();
    visibility(false);
    return {result,disposed:!document.querySelector(selector) && !original.querySelector('[data-mascot-id],.cp-rig-habitat-prop')};
  },stage);
  const cycle={released:true,same:true,habitat:'lantern',stack:true,drawn:true};
  assert.deepEqual(state,{result:[cycle,cycle],disposed:true});
});

test('The home calendar leaves the team and project controls accessible at narrow and wide widths',async t=>{
  const markup=html.replace('class="host-footer"','style="margin:100px auto 0;max-width:768px"')
    .replace('<div data-thread-scroll-footer>','<div data-home-footer style="padding:0 16px;display:flex;flex-direction:column;gap:8px">')
    .replace('<div data-thread-composer-backdrop>','<div data-home-feed-composer style="display:contents">')
    .replace('data-composer-placement="thread">','data-composer-placement="home"><div data-composer-utility-rail style="height:40px">Projects</div>');
  const page=await fixture(t,settings,markup,{storage:{
    'codex-prism:heat-v2':JSON.stringify({enabled:false,show:true,range:'365',revision:1}),
  }});
  await page.locator('#codex-prism-heatmap').waitFor();
  for(const width of [1082,740,1380]){
    await page.setViewportSize({width,height:747});
    await frames(page,5);
    const state=await page.evaluate(()=>{
      const rect=selector=>document.querySelector(selector).getBoundingClientRect();
      const map=rect('#codex-prism-heatmap'),projects=rect('[data-composer-utility-rail]');
      const box=rect('[data-composer-surface-variant]');
      const nodes=Array.from(document.querySelectorAll('[data-mascot-id]'));
      const tops=nodes.map(n=>n.getBoundingClientRect().bottom-parseFloat(getComputedStyle(n,'::before').height));
      const hit=nodes.some(n=>document.elementFromPoint(n.getBoundingClientRect().left+48,projects.top+1)===n);
      return {count:nodes.length,above:Math.min(...tops)-map.bottom,hit,
        rail:projects.top-map.bottom,visible:box.bottom<=innerHeight && map.top>=0};
    });
    assert.ok(state.count===4 && state.above>=0 && !state.hit && state.rail>=36 && state.visible,JSON.stringify(state));
  }
});
