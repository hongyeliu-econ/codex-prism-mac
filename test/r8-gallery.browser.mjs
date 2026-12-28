/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './r7-harness.mjs';

const key='codex-prism:mascot-bond-v1';
const saved=JSON.stringify({v:1,pets:{dragon:{xp:105},cat:{xp:9}},codex:{}});
async function openGallery(t,reduced=false) {
  const page=await fixture(t,{
    themeMode:reduced?'light':'dark',language:reduced?'zh':'en',
    mascot:{enabled:false,customTeam:true,lineup:['dragon','cat'],winter:true,winterPets:['dragon']},
  },undefined,{
    storage:{[key]:saved},viewport:{width:reduced?338:1160,height:820},
    prepare:p=>p.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'}),
  });
  await page.evaluate(()=>{
    window.writes=0;
    window.__codexPrismHostCall=s=>{if(JSON.parse(s).type==='patchConfig')writes++};
    const clear=CanvasRenderingContext2D.prototype.clearRect;
    window.paints=0;
    CanvasRenderingContext2D.prototype.clearRect=function(...args){
      if(this.canvas.classList.contains('folio-sprite'))paints++;
      return clear.apply(this,args);
    };
  });
  await page.keyboard.press('Alt+Shift+p');
  await page.locator('[data-tab=mascot]').click();
  const card=page.locator('.pet-folio');
  await card.waitFor();
  return {page,card};
}

test('the gallery reads the roster and plays local sprite clips without a live pet or XP changes',async t=>{
  const {page,card}=await openGallery(t);
  assert.equal(await card.getAttribute('data-pet'),'dragon');
  assert.equal(await card.locator('.folio-role').textContent(),'Leader · Winter');
  assert.deepEqual(await card.locator('.folio-bond span').allTextContents(),['Lv. 3','105 / 200 XP']);
  const before=await page.evaluate(()=>window.paints);
  await card.getByRole('button',{name:'Preview Plan'}).click();
  await page.waitForFunction(start=>window.paints>=start+2,before);
  assert.equal(await card.getAttribute('data-playing'),'slashPlan');
  const next=card.getByRole('button',{name:'Next pet'});
  await next.click();
  assert.equal(await card.getAttribute('data-playing'),'whaleSpout');
  await next.press('ArrowRight');
  assert.equal(await card.getAttribute('data-pet'),'cat');
  assert.equal(await card.locator('.folio-role').textContent(),'Slot 2');
  await next.press('ArrowRight');
  assert.equal(await card.getAttribute('data-playing'),'cheerSticks');
  assert.equal(await page.locator('#codex-prism-mascot-host').count(),0);
  assert.equal(await page.evaluate(()=>window.writes),0);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),saved);
  await page.keyboard.press('Escape');
  assert.equal(await card.getAttribute('data-playing'),null);
  const count=await page.evaluate(()=>window.paints);
  await page.waitForTimeout(175);
  assert.equal(await page.evaluate(()=>window.paints),count);
});

test('the narrow reduced-motion gallery uses static action frames and leaves no off-card sprite pixels',async t=>{
  const {page,card}=await openGallery(t,true);
  const next=card.getByRole('button',{name:'下一只伙伴'});
  for(const pet of ['dragon','whale','cat','clawd']){
    assert.equal(await card.getAttribute('data-pet'),pet);
    assert.equal(await card.evaluate(c=>c.scrollWidth<=c.clientWidth),true);
    const frames=new Set();
    for(const button of await card.locator('.folio-clips button').all()){
      await button.click();
      assert.equal(await card.getAttribute('data-playing'),null);
      const result=await card.locator('canvas').evaluate(c=>{
        const {width:w,height:h}=c;
        const pixels=c.getContext('2d').getImageData(0,0,w,h).data;
        const clipped=pixels.some((n,i)=>n && i%4===3 && (
          i<4*w || i>=4*w*(h-1) || i%(4*w)===3 || i%(4*w)===4*w-1));
        return {clipped,url:c.toDataURL()};
      });
      assert.equal(result.clipped,false);
      frames.add(result.url);
    }
    assert.equal(frames.size,3);
    await next.click();
  }
  assert.equal(await page.evaluate(()=>window.writes),0);
});
