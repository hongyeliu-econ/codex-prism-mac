/* Codex Prism R7 · Added 2026-12-27 · GPL-3.0-only · See NOTICE
 * Desktop frame cases adapted from XiGuaOhh/codex-prism v0.4.7.
 * All input, composition and selection are confined to synthetic editors. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fixture, frames, html} from './r7-harness.mjs';

const settings = {intensity:0, liquidGlass:false, smoothCaret:true};
const visible = '.cp-smooth-caret[data-codex-prism-caret-visible="1"]';
const compact = html.replace('</style>', `
  [data-composer-surface-variant]{min-height:0;height:44px;padding:0;display:flex;align-items:center}
  [data-rich-text-layout]{display:flex;width:100%;height:20px}
  [data-composer-placement="thread"] [data-rich-text-layout]{height:36px}
  [data-composer-placement="thread"] [data-rich-text-layout] > *{padding-block:8px}
  [data-rich-text-layout] > *{height:100%!important;min-height:0!important;flex:1;overflow:hidden}
  .ProseMirror{font:26px/32px system-ui}
  .ProseMirror p{position:relative;font:14px/20px system-ui;display:flow-root}
  .ProseMirror p.large{font-size:16px}
  .placeholder::before{position:absolute;inset:0;content:attr(data-placeholder)}
  .placeholder:has([data-cumberbatch])::before{content:none}
  [data-cumberbatch]{float:inline-start;width:100%;margin-inline-end:-100%;height:40px}
</style>`).replace('data-rich-text-layout class','data-rich-text-layout="single-line" class')
  .replace('<p><br></p>','<p class="placeholder" data-placeholder="询问"><br></p>');

async function position(page, hint=false) {
  await frames(page,3);
  // Wait for actual horizontal glides or height transitions, never the
  // independent, infinite blink animation.
  return page.evaluate(async ({visible,hint})=>{
    const ed=document.querySelector('.ProseMirror'), host=ed.parentElement;
    const markers=host.querySelectorAll(visible);
    if (markers.length!==1) throw new Error('Visible stems: '+markers.length);
    const stem=markers[0];
    await Promise.allSettled(stem.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished));
    const mark=stem.getBoundingClientRect(), area=host.getBoundingClientRect();
    const range=getSelection().getRangeAt(0), row=ed.firstElementChild;
    const target=hint ? row.getBoundingClientRect() : range.getBoundingClientRect();
    const line=hint ? parseFloat(getComputedStyle(row).lineHeight)*row.currentCSSZoom : target.height;
    return {dx:mark.left-target.left,dy:mark.top+mark.height/2-target.top-line/2,h:mark.height,
      overflow:host.scrollHeight-host.clientHeight,scroll:host.scrollTop,offset:range.startOffset,
      top:mark.top-area.top,bottom:area.bottom-mark.bottom,native:getComputedStyle(ed).caretColor};
  },{visible,hint});
}

function aligned(pos,height) {
  const report=JSON.stringify({expectedHeight:height,...pos});
  assert.ok(Math.abs(pos.dx)<1 && Math.abs(pos.dy)<1.5,report);
  assert.ok(Math.abs(pos.h-height)<.55,report);
  assert.ok(pos.top>=-.5 && pos.bottom>=-.5,report);
  assert.equal(pos.native,'rgba(0, 0, 0, 0)');
}

for (const deviceScaleFactor of [1,2]) {
  test('compact home and thread carets follow the paragraph at DPR '+deviceScaleFactor,async t=>{
    const page=await fixture(t,settings,compact,{deviceScaleFactor});
    const editor=page.locator('.ProseMirror');
    await editor.focus();
    for(const [placement,zoom,ghost] of [['thread',1,null],['home',.9,0],['thread',1.1,1],['home',1.25,null]]) {
      await editor.evaluate((ed,{placement,zoom,ghost})=>{
        ed.closest('[data-composer-placement]').dataset.composerPlacement=placement;
        ed.closest('[data-composer-surface-variant]').style.zoom=zoom;
        const row=ed.firstElementChild;
        row.innerHTML=ghost===null ? '<br>' : '<span contenteditable="false" data-cumberbatch>建议</span><br>';
        getSelection().collapse(row,ghost??0);
        ed.dispatchEvent(new InputEvent('input',{bubbles:true}));
      },{placement,zoom,ghost});
      const pos=await position(page,true);
      aligned(pos,14*zoom);
      assert.equal(pos.offset,ghost??0);
      assert.equal(pos.overflow,0,JSON.stringify(pos));
    }
    await page.keyboard.type('Prism test 0123456789');
    for(const [zoom,font] of [[1.25,14],[1.25,16],[1.1,16],[.9,14],[1,14]]) {
      // Neither a new selection nor an input event announces this restyle.
      await editor.evaluate((ed,{zoom,font})=>{
        ed.closest('[data-composer-surface-variant]').style.zoom=zoom;
        ed.firstElementChild.classList.toggle('large',font===16);
      },{zoom,font});
      aligned(await position(page),font*zoom);
    }
  });

  test('zoomed multiline composition reveals exactly the edited line at DPR '+deviceScaleFactor,async t=>{
    const page=await fixture(t,settings,html,{deviceScaleFactor});
    const editor=page.locator('.ProseMirror');
    const ime=await page.context().newCDPSession(page);
    await editor.focus();
    for(const zoom of [.9,1.1,1.25]) {
      await editor.evaluate((ed,z)=>{
        document.body.style.zoom=z;
        ed.parentElement.style.maxHeight='48px';
        ed.innerHTML='<p>换行测试</p>'.repeat(9)+'<p style="font:16px/24px system-ui">末行</p>';
        getSelection().collapse(ed.lastChild.firstChild,2);
        ed.parentElement.scrollTop=0;
        ed.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertCompositionText'}));
      },zoom);
      const revealed=await position(page);
      aligned(revealed,16*zoom);
      assert.ok(revealed.scroll>140,JSON.stringify(revealed));
      for (const text of ['ii','WW','nihao']) {
        await ime.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
        aligned(await position(page),16*zoom);
      }
      await ime.send('Input.insertText',{text:'你好'});
      aligned(await position(page),16*zoom);
      assert.equal(await editor.locator('p').last().textContent(),'末行你好');
      await editor.evaluate(ed=>{ ed.parentElement.scrollTop=0; });
      await frames(page,3);
      assert.equal(await editor.evaluate(ed=>ed.parentElement.scrollTop),0);
    }
    await page.keyboard.press('Shift+ArrowLeft');
    await frames(page);
    assert.equal(await page.locator(visible).count(),0);
    await page.keyboard.press('ArrowRight');
    await frames(page);
    assert.equal(await page.locator(visible).count(),1);
  });
}

test('nested zoom follows editor-only scrolling and a second hard break without an input event',async t=>{
  const page=await fixture(t,settings);
  const editor=page.locator('.ProseMirror');
  await editor.focus();
  await editor.evaluate(ed=>{
    ed.parentElement.style.cssText='zoom:1.25;border:2px solid;max-height:88px';
    ed.style.cssText='height:64px;overflow:auto;zoom:1.1';
    ed.innerHTML='<p style="zoom:.9">滚动测试</p>'.repeat(8);
    getSelection().collapse(ed.children[5].firstChild,3);
    ed.scrollTop=80;
    ed.dispatchEvent(new InputEvent('input',{bubbles:true}));
  });
  aligned(await position(page),14*1.25*1.1*.9);
  await editor.evaluate(ed=>{ed.scrollTop-=10;});
  aligned(await position(page),14*1.25*1.1*.9);
  await editor.evaluate(ed=>{ed.scrollTop=0;});
  await frames(page,3);
  assert.equal(await page.locator(visible).count(),0);
  await editor.evaluate(ed=>{ed.scrollTop=80;});
  aligned(await position(page),14*1.25*1.1*.9);
  await editor.evaluate(ed=>{
    ed.innerHTML='<p class="placeholder"><br><br></p>';
    getSelection().collapse(ed.firstChild,1);
  });
  await frames(page,3);
  const dy=await editor.evaluate(ed=>{
    const line=ed.querySelector('br:last-child').getBoundingClientRect();
    const mark=ed.parentElement.querySelector('.cp-smooth-caret').getBoundingClientRect();
    return mark.top+mark.height/2-line.top-line.height/2;
  });
  assert.ok(Math.abs(dy)<1.5,'second hard break dy='+dy);
});

test('regular typing reuses font metrics and pointer paint never remeasures the selection',async t=>{
  const page=await fixture(t,settings);
  await page.locator('.ProseMirror').focus();
  await page.keyboard.insertText('Prism');
  await position(page);
  const counts=await page.evaluate(async()=>{
    const ed=document.querySelector('.ProseMirror'),row=ed.firstChild,box=ed.closest('[data-composer-surface-variant]');
    const css=window.getComputedStyle,rects=Range.prototype.getClientRects;
    const frame=()=>new Promise(requestAnimationFrame);
    let styles=0,ranges=0;
    window.getComputedStyle=function(el,...rest){
      if(el===ed||el===row)styles++;
      return css(el,...rest);
    };
    Range.prototype.getClientRects=function(){
      if(row.contains(this.startContainer))ranges++;
      return rects.call(this);
    };
    try {
      const text=row.firstChild,chars='Prism中文ABCDE';
      for(const c of chars){
        text.appendData(c);
        getSelection().collapse(text,text.length);
        ed.dispatchEvent(new InputEvent('input',{inputType:'insertText',data:c,bubbles:true}));
        await frame();
      }
      await frame();await frame();
      const typed=ranges;
      for(let i=0;i<6;i++) {
        box.style.setProperty('--ag-px',i+'px');
        await frame();
      }
      await frame();
      return {styles,typed,ranges,characters:chars.length};
    } finally {
      window.getComputedStyle=css;
      Range.prototype.getClientRects=rects;
    }
  });
  assert.equal(counts.styles,0);
  assert.equal(counts.typed,counts.characters);
  assert.equal(counts.ranges,counts.typed);
});
