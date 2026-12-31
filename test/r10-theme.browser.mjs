/* Codex Prism R10 · Added 2026-12-31 · GPL-3.0-only · See NOTICE
 * Synthetic Mac surfaces. Orbit and voice cases inspired by XiGuaOhh v0.4.9. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,frames,hostPatch,html} from './r7-harness.mjs';

const config={themeMode:'auto',darkPalette:'obsidian',lightPreset:'crystal',motionLevel:'smooth',
  mascot:{enabled:false},intensity:0,language:'en',bubbleStyle:'prism',wallpaper:{enabled:true,scene:'aurora'}};
const markup=html.replace('<div data-app-shell-fade="true"></div>',`
  <div data-turn-transcript><div data-user-message-bubble>
    <div id="prompt" data-markdown-text-tone="user-message" data-markdown-text-style="user-message"
       data-theme="light" style="color:#000;color-scheme:light"><p>Prompt</p></div>
    <button id="copy" style="opacity:.7">Copy</button></div></div>`)
  .replace('<p><br></p></div></div>',`$&<div data-composer-trailing-controls>
    <button class="size-token-button-composer rounded-full" data-composer-voice-start>Talk</button>
    <button class="size-token-button-composer rounded-full" data-dictation-button>Record</button>
    <div data-dictation-recording-controls><button type="submit">Finish dictating</button></div>
    <button type="submit" data-composer-voice-start disabled>Talk</button>
    <button class="size-token-button-composer rounded-full" data-stop-response>Stop</button>
    <button type="submit">Send</button></div>`)
  .replace('</html>',`
  <div data-theme="light" style="color-scheme:light">
    <div id="native" role="menu">Native</div>
    <div id="choices" role="menu"><div data-active="true"><div data-model-picker-power-slider>
      <div data-locked="false" data-css-animations="true" data-fast-mode="true">
        <div id="base" class="Track-test"></div>
        <div data-model-picker-power-slider-orbit-field style="position:relative;width:210px;height:30px">
          <div id="clip" class="Track-test" style="position:absolute;inset:0;overflow:hidden">
            <div id="fill" class="Range-test" style="width:100%;height:100%;transform:translateX(-50%)">
              <div class="Field-test"><canvas data-renderer-status="ready" width="80" height="20"></canvas></div>
            </div>
          </div>
          <svg id="lens" width="14" height="14"></svg>
        </div>
        <div data-in-field="true">
          <button class="Tick-test" data-selected="true" style="opacity:0;transform:translateX(-85px)">Tick</button>
          <button class="Tick-test" data-locked="true" style="opacity:.5">Locked</button>
        </div>
        <div id="thumb" class="Thumb-test" style="width:16px;height:16px"></div>
        <span id="burst" data-model-picker-power-slider-max-burst style="animation:cp-blink 1s infinite"></span>
      </div>
    </div></div></div>
  </div></html>`);

test('one resolved palette drives the dock, prompts and slider without reacting to duplicate host writes',async t=>{
  const p=await fixture(t,config,markup);
  const check=async(mode,skin)=>{
    await frames(p,3);
    const result=await p.evaluate(()=>{
      const root=document.documentElement;
      const scheme=sel=>getComputedStyle(document.querySelector(sel)).colorScheme;
      return [root.dataset.codexPrismTheme,root.dataset.codexPrismSkin,
        document.querySelector('#codex-prism-dock-host').dataset.theme,scheme('#native'),
        scheme('#choices'),scheme('#prompt')];
    });
    assert.deepEqual(result,[mode,skin,mode,'light',mode,mode]);
  };
  await check('dark','obsidian');
  await p.evaluate(()=>{
    const root=document.documentElement;
    const style=root.style,get=style.getPropertyValue.bind(style);
    window.applies=0;
    style.getPropertyValue=key=>{if(key==='--codex-prism-ui-font')window.applies++;return get(key);};
    root.dataset.theme='dark';
  });
  await frames(p);assert.equal(await p.evaluate(()=>window.applies),0);
  await p.evaluate(()=>document.documentElement.dataset.theme='light');
  await check('light','crystal');
  assert.equal(await p.evaluate(()=>window.applies),1);
  await hostPatch(p,{...config,themeMode:'dark'});await check('dark','obsidian');
  await p.emulateMedia({colorScheme:'dark'});await check('dark','obsidian');
  await hostPatch(p,{...config,themeMode:'dark',darkPalette:'host'});
  await check('light','host');
  await p.evaluate(()=>document.documentElement.removeAttribute('data-theme'));
  await frames(p);
  assert.equal(await p.locator('html').getAttribute('data-codex-prism-theme'),'dark');
  assert.equal(await p.locator('html').getAttribute('data-theme'),null);
});

test('voice and dictation actions stay native and the dark Markdown treatment respects paper contrast',async t=>{
  const p=await fixture(t,config,markup);
  const state=()=>p.evaluate(()=>{
    const style=sel=>getComputedStyle(document.querySelector(sel));
    return [style('#prompt p').color,style('#prompt p').textShadow,style('#copy').opacity,
      ...Array.from(document.querySelectorAll('[data-composer-trailing-controls] button'),
        el=>getComputedStyle(el).backgroundImage!=='none')];
  });
  const dark=await state();
  assert.equal(dark[0],'rgb(241, 242, 245)');
  assert.notEqual(dark[1],'none');
  assert.deepEqual(dark.slice(2),['0.7',false,false,false,false,false,true]);
  await hostPatch(p,{...config,themeMode:'light'});await frames(p);
  assert.deepEqual((await state()).slice(0,2),['rgb(16, 24, 39)','none']);
  await hostPatch(p,{...config,enabled:false});
  assert.deepEqual((await state()).slice(0,2),['rgb(0, 0, 0)','none']);
});

test('reduced Orbit keeps keyboard control, range clipping, tick and lens while hiding only decorations',async t=>{
  const p=await fixture(t,config,markup);
  const read=()=>p.evaluate(()=>{
    const node=sel=>document.querySelector(sel);
    const style=sel=>getComputedStyle(node(sel));
    const field='[data-model-picker-power-slider-orbit-field]';
    return [node(field+' canvas').checkVisibility(),style('#burst').animationName,
      style('.Tick-test').opacity,style('.Tick-test[data-locked]').opacity,
      node('#thumb').checkVisibility(),node('#lens').checkVisibility(),
      style('#base').boxShadow!=='none',style('#clip').boxShadow,
      style('#fill').backgroundImage.includes('linear-gradient'),
      node('#fill').getBoundingClientRect().right-node(field).getBoundingClientRect().left,
      style('[data-model-picker-power-slider]').animationName];
  });
  const geometry=['0.5',true,true,true,'none',true,105,'none'];
  const animated=[true,'cp-blink','0',...geometry],reduced=[false,'none','1',...geometry];
  assert.deepEqual(await read(),animated);
  for(const policy of [{reduceCodexMotion:true},{performanceMode:true},{motionLevel:'reduced'}]){
    await hostPatch(p,{...config,...policy});await frames(p);
    assert.deepEqual(await read(),reduced);
  }
  await hostPatch(p,config);await frames(p);assert.deepEqual(await read(),animated);
  await p.emulateMedia({reducedMotion:'reduce'});await frames(p);assert.deepEqual(await read(),reduced);
  await p.locator('.Tick-test').first().focus();
  await p.locator('#fill').evaluate(n=>n.style.transform='translateX(-30%)');
  assert.equal((await read())[9],147);
  assert.ok(await p.locator('.Tick-test').first().evaluate(n=>document.activeElement===n));
});
