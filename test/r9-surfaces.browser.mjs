/* Codex Prism R9 · Added 2026-12-30 · GPL-3.0-only · See NOTICE
 * Synthetic desktop controls and documents only. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,hostPatch,frames} from './r7-harness.mjs';

const settings={language:'zh-CN',motionLevel:'off',mascot:{enabled:false},themeMode:'dark',
  darkPalette:'obsidian',lightPreset:'crystal',immersiveTitle:true,titleStyle:'clear',
  wallpaper:{enabled:true,scene:'aurora',dim:0,blur:0,convOverlay:0}};

const luminance=rgb=>[.2126,.7152,.0722].reduce((sum,w,i)=>{
  const v=rgb[i]/255;
  return sum+w*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
},0);

test('R9 effort color tracks native layers without moving the button or animating the slider',async t=>{
  const p=await fixture(t,settings,html.replace('<p><br></p></div></div>',`$&
    <button type="button" data-composer-navigation-target="reasoning" data-selected-reasoning-effort="low">
      <span data-reasoning-effort="low">低</span><span data-reasoning-effort="medium">Medium</span>
    </button>`)+`<div role="menu"><div data-model-picker-power-slider>
      <div data-locked="false"><div class="Track-native"><div class="Range-native"></div></div></div>
    </div></div>`);
  await p.emulateMedia({reducedMotion:'reduce'});
  for(const themeMode of ['dark','light']){
    await hostPatch(p,{...settings,themeMode});await frames(p);
    const result=await p.evaluate(()=>{
      const btn=document.querySelector('button[data-selected-reasoning-effort]');
      const [first,second]=btn.children;
      const color=el=>getComputedStyle(el).color;
      const base=color(second),width=btn.offsetWidth;
      const levels=['minimal','low','medium','high','xhigh','max','ultra','persistent'];
      const tones=levels.map(level=>{
        first.dataset.reasoningEffort=btn.dataset.selectedReasoningEffort=level;
        return color(first);
      });
      const inactive=color(second);
      btn.disabled=true;
      const disabled=color(first);
      btn.disabled=false;
      btn.dataset.selectedReasoningEffort='future';
      const slider=document.querySelector('[data-model-picker-power-slider] > div');
      slider.dataset.locked='false';
      const range=slider.querySelector('.Range-native');
      const fill=getComputedStyle(range).backgroundImage;
      slider.dataset.locked='true';
      return {tones,base,inactive,disabled,unknown:color(first),width,after:btn.offsetWidth,fill,
        locked:getComputedStyle(slider.firstElementChild).backgroundImage,animations:range.getAnimations().length};
    });
    assert.equal(new Set(result.tones).size,8);
    // Reference swatches of an 80% card over opposite-polarity wallpaper.
    const bg=luminance(themeMode==='dark'?[70,71,75]:[204,204,204]);
    for(const color of result.tones){
      const ink=luminance(color.match(/\d+/g).map(Number));
      assert.ok((Math.max(bg,ink)+.05)/(Math.min(bg,ink)+.05)>=4.5,color);
    }
    for(const key of ['inactive','disabled','unknown'])assert.equal(result[key],result.base,key);
    assert.equal(result.width,result.after);
    assert.equal(result.animations,0);
    assert.equal(result.fill.match(/linear-gradient/g)?.length,2);
    assert.match(result.locked,/repeating-linear-gradient/);
  }
});

test('R9 foreground tools match Settings while inline content and side panels retain their surfaces',async t=>{
  const tool='data-mcp-extension-surface class="flex h-full min-h-0 flex-col bg-surface text-default"';
  const p=await fixture(t,settings,html.replace('<div data-app-shell-fade="true"></div>',`
    <style>.bg-surface, .native-widget {background:#303030}</style>
    <div data-app-shell-fade="true" aria-hidden="true"></div>
    <section id="page" data-app-shell-active-page="true">
      <div id="tool" ${tool}><div id="widget" class="native-widget"></div></div>
      <aside class="bg-surface" id="plugins" data-plugin-contextual-sidebar data-sidebar-collapsed="false"></aside>
      <div style="display:flex;width:160px"><div data-plugin-description-table role="region" tabindex="0">
        <div style="width:540px">Wide table</div>
      </div></div>
    </section>
    <section data-work-side-chat="true"><div id="side" ${tool}></div></section>
    <div data-turn-transcript><div id="inline" ${tool}></div></div>`)+
    '<section id="prefs" hidden class="settings-dialog"></section>');
  const read=()=>p.evaluate(()=>{
    const bg=id=>getComputedStyle(document.getElementById(id)).backgroundColor;
    const table=document.querySelector('[data-plugin-description-table]');
    return {sheet:bg('prefs'),tool:bg('tool'),plugins:bg('plugins'),widget:bg('widget'),side:bg('side'),inline:bg('inline'),
      backing:getComputedStyle(document.querySelector('main')).backgroundImage,
      blur:getComputedStyle(document.querySelector('[data-app-shell-fade]')).backdropFilter,
      table:[table.clientWidth,table.scrollWidth,getComputedStyle(table).overflowX]};
  });
  const current=await read();
  assert.notEqual(current.sheet,current.widget);
  assert.equal(current.tool,current.sheet);
  assert.equal(current.plugins,current.sheet);
  assert.equal(current.side,current.widget);
  assert.equal(current.inline,current.widget);
  assert.equal(current.backing,'none');
  assert.equal(current.blur,'none');
  assert.deepEqual(current.table,[160,540,'auto']);
  await p.evaluate(()=>{
    document.querySelector('#page').dataset.appShellActivePage='false';
    document.querySelector('#plugins').dataset.sidebarCollapsed='true';
  });
  const cached=await read();
  assert.notEqual(cached.backing,'none');
  assert.match(cached.blur,/blur/);
  assert.equal(cached.plugins,current.widget);
  await hostPatch(p,{...settings,wallpaper:{enabled:false}});await frames(p);
  assert.equal((await read()).tool,current.widget);
});

test('R9 cached previews yield the opener and only final failed image grids lose empty space',async t=>{
  const p=await fixture(t,settings,html.replace('</main>',`
    <div id="viewer"><div data-image-preview-toolbar></div></div>
    <article data-turn-transcript>
      <div data-w-component="grid" style="display:grid;height:240px;min-height:240px;grid-template-rows:repeat(2,120px)">
        <div data-w-component="grid-item"><span hidden data-w-image-load-failed></span></div>
        <div data-w-component="grid-item"><span hidden data-w-image-load-failed></span></div>
      </div>
    </article></main>`));
  const result=await p.evaluate(()=>{
    const host=document.getElementById('codex-prism-dock-host'),viewer=document.getElementById('viewer');
    const yielded=()=>getComputedStyle(host).getPropertyValue('--cp-preview-trigger-display').trim()==='none';
    const states=[yielded()];
    viewer.inert=true;states.push(yielded());viewer.inert=false;
    viewer.dataset.state='inactive';states.push(yielded());delete viewer.dataset.state;
    viewer.className='invisible';states.push(yielded());viewer.className='';states.push(yielded());
    const grid=document.querySelector('[data-w-component="grid"]');
    const marker=grid.querySelector('span'),height=()=>grid.getBoundingClientRect().height;
    const heights=[height()];
    marker.dataset.wImageLoadRecoveryPending='';heights.push(height());
    delete marker.dataset.wImageLoadRecoveryPending;heights.push(height());
    marker.replaceWith(document.createElement('button'));heights.push(height());
    return {states,heights};
  });
  assert.deepEqual(result.states,[true,false,false,false,true]);
  assert.deepEqual(result.heights,[0,240,0,240]);
});
