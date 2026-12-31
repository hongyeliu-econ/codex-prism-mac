/* Codex Prism R10 · Added 2026-12-31 · GPL-3.0-only · See NOTICE */
import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,frames,hostPatch} from './r7-harness.mjs';

test('only the two glints translate across the lens and both retain their original reach',async t=>{
  const p=await fixture(t,{liquidGlass:true,themeMode:'dark',motionLevel:'ultra',intensity:80,
    wallpaper:{enabled:true,scene:'aurora'},mascot:{enabled:false}},html,{deviceScaleFactor:2});
  const box=p.locator('[data-composer-surface-variant]');
  await box.locator('.cp-glass-edge').waitFor({state:'attached'});
  const r=await box.boundingBox();
  const sample=async x=>{
    await p.mouse.move(r.x+x,r.y+8);await frames(p,4);
    return box.evaluate(b=>{
      const body=b.querySelector('.cp-glass-light'),edge=body.firstElementChild;
      const read=layer=>{
        const s=getComputedStyle(layer,'::before'),t=new DOMMatrixReadOnly(s.transform);
        const w=parseFloat(s.width),h=parseFloat(s.height);
        return [w,h,t.m41+w/2,t.m42+h/2];
      };
      const lens=document.querySelector('#codex-prism-lens-defs');
      window.firstLens??=lens;
      return {body:read(body),edge:read(edge),opacity:getComputedStyle(edge,'::before').opacity,
        mask:getComputedStyle(edge).backgroundImage,lens:!!lens && lens===window.firstLens,
        inert:body.getAttribute('aria-hidden')==='true' && getComputedStyle(edge).pointerEvents==='none'};
    });
  };
  const a=await sample(53),b=await sample(234);
  assert.deepEqual(a.body,[288,160,53,8]);assert.deepEqual(b.body,[288,160,234,8]);
  assert.deepEqual(a.edge,[284,184,53,8]);assert.deepEqual(b.edge,[284,184,234,8]);
  assert.equal(a.opacity,'0.84');assert.equal(b.opacity,a.opacity);
  assert.ok(a.lens && b.lens && a.inert && b.inert);
  assert.ok(a.mask.includes('linear-gradient') && !a.mask.includes('radial-gradient'));
  assert.equal(b.mask,a.mask);
  await p.mouse.move(10,46);await frames(p,4);
  assert.equal(await box.locator('.cp-glass-edge').evaluate(n=>getComputedStyle(n,'::before').opacity),'0');
});

test('switching wallpapers chooses the video lighting path for both composers and restores static glints',async t=>{
  const split=html.replace('<main data-app-shell-main-surface>','<main data-app-shell-main-surface style="margin-right:350px">')
    .replace('</main>',`</main><section data-work-side-chat="true" style="position:fixed;right:0;width:342px;bottom:15px">
      <div data-composer-surface-variant="default"><div data-composer-input-layout>
      <div class="ProseMirror" contenteditable="true"><p>Side</p></div></div></div></section>`);
  const config={liquidGlass:true,themeMode:'dark',motionLevel:'ultra',intensity:80,mascot:{enabled:false}};
  const wp={enabled:true,scene:'aurora'},video={enabled:true,file:'@spectrum',kind:'video',mime:'video/mp4',scene:''};
  const p=await fixture(t,{...config,wallpaper:wp},split);
  const lights=p.locator('.cp-glass-light');
  const state=async wallpaper=>{
    await hostPatch(p,{...config,wallpaper});await frames(p,4);
    return lights.evaluateAll(els=>els.map(n=>[
      getComputedStyle(n.firstElementChild).display==='none',
      getComputedStyle(n,'::after').backgroundImage.includes('radial-gradient'),
      getComputedStyle(n,'::before').transform!=='none'
    ]));
  };
  const tiled=[false,false,true],direct=[true,true,false];
  assert.deepEqual(await state(wp),[tiled,tiled]);
  assert.deepEqual(await state(video),[direct,direct]);
  assert.deepEqual(await state({...video,scene:'aurora'}),[tiled,tiled]);
});
