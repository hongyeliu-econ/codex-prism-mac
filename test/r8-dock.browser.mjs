/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE
 * Local synthetic controls and modal portals. No desktop client connection. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,frames,html,hostPatch} from './r7-harness.mjs';
const cfg={language:'en',motionLevel:'smooth',liquidGlass:true,glassStrength:62,
  mascot:{enabled:false},wallpaper:{enabled:true,scene:'aurora'}};
const toggle=p=>p.keyboard.press('Alt+Shift+p');

test('rapid tab changes keep a single entrance and obey motion, focus and high contrast',async t=>{
  const p=await fixture(t,cfg);
  await p.locator('.ProseMirror').focus();
  await toggle(p);
  const panel=p.locator('#prism-panel');
  const result=await panel.evaluate(el=>{
    const main=el.querySelector('main');
    const show=key=>el.querySelector('[data-tab="'+key+'"]').click();
    const counts=[];
    for(const id of ['motion','wallpaper','appearance','system']){
      show(id);
      counts.push(main.getAnimations().length);
    }
    const active=el.getRootNode().activeElement.dataset.tab;
    const node=main.firstElementChild;
    main.scrollTop=48;
    show('system');
    return {counts,active,same:node===main.firstElementChild,top:main.scrollTop,animations:main.getAnimations().length,
      widthTransition:getComputedStyle(el).transitionProperty.includes('width')};
  });
  assert.deepEqual(result,{counts:[1,1,1,1],active:'system',same:true,top:0,animations:0,widthTransition:false});
  await panel.evaluate(el=>el.querySelector('[data-tab="motion"]').click());
  await hostPatch(p,{...cfg,motionLevel:'reduced'});
  assert.equal(await p.locator('.dock-main').evaluate(n=>n.getAnimations().length),0);
  await p.emulateMedia({forcedColors:'active'});
  assert.equal(await panel.evaluate(n=>getComputedStyle(n).backdropFilter),'none');
  await toggle(p);
  assert.equal(await p.evaluate(()=>document.activeElement.matches('.ProseMirror')),true);
  assert.equal(await panel.evaluate(n=>n.inert && getComputedStyle(n).visibility==='hidden'),true);
});

test('peer refresh preserves a live drag, reading position, first click after editing, and Escape',async t=>{
  const opts={...cfg,motionLevel:'off',dockWidth:380};
  const p=await fixture(t,opts,html,{viewport:{width:1120,height:620}});
  await toggle(p);
  const slider=p.locator('input[data-focus="bodySize"]'),main=p.locator('.dock-main');
  await slider.evaluate(n=>{n.scrollIntoView({block:'center'}); window.originalSlider=n;});
  const top=await main.evaluate(n=>n.scrollTop);
  const rect=await slider.boundingBox();
  await p.mouse.move(rect.x+rect.width*.15,rect.y+rect.height/2);
  await p.mouse.down();
  await hostPatch(p,{...opts,accent:'iris'});
  assert.equal(await slider.evaluate(n=>n===window.originalSlider),true);
  await p.mouse.move(rect.x+rect.width*.9,rect.y+rect.height/2);
  await p.mouse.up();
  await frames(p,3);
  assert.ok(+(await slider.inputValue())>=21);
  assert.equal(await slider.evaluate(n=>n===n.getRootNode().activeElement),true);
  assert.ok(Math.abs(await main.evaluate(n=>n.scrollTop)-top)<=1);
  await p.locator('[data-focus="reading/block"]').click();
  const field=p.locator('input.tune-font');
  await field.fill('Monaco');
  await hostPatch(p,{...opts,accent:'jade'});
  assert.equal(await field.inputValue(),'Monaco');
  await field.press('Escape');
  assert.equal(await field.inputValue(),'');
  assert.equal(await p.locator('#prism-panel').evaluate(n=>n.inert),false);
  await field.fill('Monaco');
  await p.locator('[data-focus="blockFont/Menlo"]').click();
  assert.equal(await field.inputValue(),'Menlo');
});

test('modal and image preview keep the input frost and restore only its refraction',async t=>{
  const p=await fixture(t,cfg);
  await p.waitForSelector('[data-cp-glass="lens"]');
  const state=await p.evaluate(()=>{
    const root=document.getElementById('root'),box=root.querySelector('[data-cp-glass="lens"]');
    const glass=()=>getComputedStyle(box).backdropFilter;
    const color=getComputedStyle(box).backgroundColor;
    const modal=document.createElement('section'),area=document.createElement('button');
    modal.setAttribute('role','dialog'); modal.dataset.state='open';
    area.style.cssText='position:fixed;inset:0;background:#123456;z-index:1000;backdrop-filter:blur(3px)';
    modal.append(area);
    const normal=glass();
    document.body.append(modal);
    const unrelated=glass();
    area.dataset.testid='image-preview-dismiss-area';
    const photo=glass();
    const untouched=area===document.elementFromPoint(80,80) && getComputedStyle(area).backdropFilter==='blur(3px)' &&
      getComputedStyle(box).backgroundColor===color;
    modal.hidden=true;
    const cached=glass();
    modal.remove();
    root.inert=true;
    const blocked=glass();
    root.inert=false;
    return {normal,unrelated,photo,untouched,cached,blocked,restored:glass()};
  });
  assert.match(state.normal,/codex-prism-lens/);
  assert.ok(state.untouched);
  for(const key of ['unrelated','cached','restored'])assert.equal(state[key],state.normal,key);
  assert.match(state.photo,/blur\(9px\)/);
  assert.doesNotMatch(state.photo,/url\(/);
  assert.equal(state.photo,state.blocked);
});
