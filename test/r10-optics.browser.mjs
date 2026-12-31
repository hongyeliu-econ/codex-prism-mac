/* Codex Prism R10 · Added 2026-12-31 · GPL-3.0-only · See NOTICE */
import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,frames} from './r7-harness.mjs';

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
