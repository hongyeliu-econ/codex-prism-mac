/* Codex Prism R7 · Added 2026-12-27 · GPL-3.0-only · See NOTICE
 * Offline tests for the cross-component contracts of the macOS edition. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html,hostPatch,frames,browser,offline} from './r7-harness.mjs';
import {compileRuntimeBundle,readUpdateFiles,BASE_VERSION} from '../src/runtime/bundle-compiler.mjs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const chat='[data-composer-surface-variant]';
const settings={language:'zh-CN',motionLevel:'ultra',performanceMode:false,smoothCaret:true,
  taskIsland:true,taskFlow:true,ambientGlow:true,ripple:'all',liquidGlass:true,glassStrength:52,intensity:81,
  deepSleep:true,contextCapsule:true,cacheHitRate:true,outputTps:true,
  mascot:{enabled:true,species:'cat',group:'solo'},wallpaper:{enabled:true,scene:'aurora',blur:0}};
const side=`<aside id="side" style="position:absolute;z-index:3;width:340px;right:0;inset-block:50px 0;">
<div id="right" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:aux"
  style="position:relative;display:flex;align-items:end;height:100%;padding:8px 12px 16px">
  <section data-turn-transcript data-turn-id="side-id" style="position:absolute;top:0">Preview</section>
  <div id="aux" data-composer-surface-variant="default" style="width:100%">
    <div data-composer-input-layout><div class="ProseMirror" contenteditable="true"><p>Second</p></div></div>
    <button style="height:26px" aria-label="Send to Side Chat">↑</button>
  </div>
</div></aside>`;
const shared=html.replace('<main data-app-shell-main-surface>','<main style="margin-right:340px" data-app-shell-main-surface>')
  .replace('<div data-composer-surface-variant','<div id="primary" data-composer-surface-variant').replace('</main>','</main>'+side);
const lit=async(p,id)=>p.evaluate(id=>{
  const el=document.querySelector(id),cv=el.querySelector('.cp-prism-rim-cv'),s=el.querySelector('.cp-glass-light')?.style;
  const visible=cv && cv.width>0 && cv.height>0 && getComputedStyle(cv).display!=='none';
  const hasPixels=visible && new Uint32Array(cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data.buffer).some(v=>v>>>24);
  return {hasPixels:!!hasPixels,hot:s?.getPropertyValue('--cp-hot'),x:s?.getPropertyValue('--cp-x')};
},id);
const point=async(p,id,x=65,y=5)=>{
  const r=await p.locator(id).boundingBox();
  await p.mouse.move(r.x+x,r.y+y);
  await frames(p,5);
};
const clean='#side :is(#codex-prism-mascot-host,#codex-prism-task-island,.cp-task-flow,.cp-atmosphere,[data-cp-distant])';

test('the Side Chat pointer lights only its own canvas and glint without a new glass filter or pet',async t=>{
  const p=await fixture(t,settings,shared,{deviceScaleFactor:2});
  await p.locator('#aux .cp-usage[data-cp-scope=side]').waitFor({state:'visible'});
  assert.equal(await p.locator(clean).count(),0);
  await point(p,'#primary');
  assert.deepEqual(await lit(p,'#primary'),{hasPixels:true,hot:'1.00',x:'65px'});
  assert.equal((await lit(p,'#aux')).hasPixels,false);
  await point(p,'#aux',51);
  assert.deepEqual(await lit(p,'#aux'),{hasPixels:true,hot:'1.00',x:'51px'});
  assert.deepEqual(await lit(p,'#primary'),{hasPixels:false,hot:'',x:'65px'});
  await point(p,'#aux',176);
  assert.deepEqual(await lit(p,'#aux'),{hasPixels:true,hot:'1.00',x:'176px'});
  assert.equal(await p.locator('#codex-prism-lens-defs,#codex-prism-mascot-host').count(),2);
  assert.equal(await p.locator('#side [data-cp-glass],#side #codex-prism-wallpaper-layer').count(),0);
  await p.locator('#side button[aria-label="Send to Side Chat"]').click();
  await p.locator('#aux .ProseMirror').focus();
  await p.keyboard.type('Side input');
  assert.match(await p.locator('#aux .ProseMirror').textContent(),/Side input/);
  await p.mouse.move(42,70);await frames(p,5);
  assert.equal((await lit(p,'#aux')).hasPixels,false);
  assert.equal((await lit(p,'#aux')).hot,'');
  assert.equal(await p.locator(clean).count(),0);
});

test('switching, moving and hiding side tabs retires only their own controls, canvas and highlight',async t=>{
  const p=await fixture(t,settings,shared);
  const check=async(on)=>{
    await frames(p,5);
    assert.equal(await p.locator('#aux :is(.cp-glass-light,.cp-prism-rim-cv,.cp-usage)').count(),on?3:0);
    assert.equal(await p.locator('#primary :is(.cp-prism-rim-cv,.cp-glass-light)').count(),2);
    assert.equal(await p.locator(clean).count(),0);
    assert.equal(await p.locator('#codex-prism-mascot-host').count(),1);
  };
  await check(true);
  const tab=p.locator('#right');
  for(const [attr,value] of [['hidden',''],['inert',''],['aria-hidden','true'],['class','invisible'],['data-state','inactive']]){
    await tab.evaluate((n,[k,v])=>n.setAttribute(k,v),[attr,value]);await check(false);
    await tab.evaluate((n,k)=>n.removeAttribute(k),attr);await check(true);
  }
  for(const id of ['file:local','sidechat-loading:aux','sidechat-failed:aux','sidechat:aux']){
    await tab.evaluate((n,v)=>n.dataset.tabId=v,id);await check(id==='sidechat:aux');
  }
  await tab.evaluate(n=>{n.dataset.workSideChat='true';n.removeAttribute('data-tab-id');});await check(true);
  await tab.evaluate(n=>document.querySelector('main').append(n.parentElement));await check(true);
  await tab.evaluate(n=>n.replaceWith(n.cloneNode(true)));await check(true);
  await hostPatch(p,{...settings,performanceMode:true});await frames(p,3);
  assert.equal(await p.locator('#aux .cp-usage').count(),1);
  assert.equal(await p.locator('.cp-prism-rim-cv,.cp-glass-light').count(),0);
  await hostPatch(p,settings);await check(true);
  await p.evaluate(()=>{document.documentElement.dataset.reducedMotion='true';});await frames(p,4);
  assert.equal(await p.locator('#aux :is(.cp-prism-rim-cv,.cp-glass-light)').count(),0);
  await p.evaluate(()=>{delete document.documentElement.dataset.reducedMotion;});await check(true);
  await p.evaluate(()=>window.__codexPrismDispose());
  assert.equal(await p.locator('[data-cp-side-composer],.cp-usage,.cp-prism-rim-cv,.cp-glass-light,#codex-prism-mascot-host').count(),0);
});

test('a full-window side tab works when no primary composer is mounted, then yields to a file preview',async t=>{
  const markup=html.replace(/<main data-app-shell-main-surface>[\s\S]*?<\/main>/,side);
  const p=await fixture(t,settings,markup);
  await p.locator('#aux .cp-usage').waitFor({state:'visible'});
  await point(p,'#aux');
  assert.equal(await p.evaluate(()=>document.documentElement.style.getPropertyValue('--codex-prism-glass')),'0.52');
  await p.evaluate(()=>window.dispatchEvent(new Event('resize')));
  await frames(p,5);
  assert.deepEqual(await lit(p,'#aux'),{hasPixels:true,hot:'1.00',x:'65px'});
  assert.equal(await p.locator('#codex-prism-task-island,#codex-prism-mascot-host,.cp-atmosphere').count(),0);
  await p.locator('#right').evaluate(n=>{
    window.retained=n.querySelector('#aux');
    n.replaceChildren(document.createElement('div'));
  });
  await frames(p,3);
  assert.equal(await p.locator('.cp-usage,.cp-prism-rim-cv,.cp-glass-light,[data-cp-side-composer]').count(),0);
  assert.equal(await p.evaluate(()=>retained.querySelectorAll('.cp-usage,.cp-prism-rim-cv,.cp-glass-light').length),0);
});

test('a suspended right pane clears on leave and an unmounted picker cannot hold the main rim',async t=>{
  const markup=shared.replace('<button style=','<button aria-haspopup="menu" style=')
    .replace('<p><br></p></div></div>','<p><br></p></div></div><button data-selected-reasoning-effort>Model</button>');
  const p=await fixture(t,settings,markup,{
    storage:{'codex-prism:continuous-motion-v1':'off'}});
  await p.waitForSelector('#primary .cp-usage',{state:'attached'});
  await point(p,'#aux');
  assert.equal((await lit(p,'#aux')).hasPixels,true);
  await p.evaluate(()=>{
    const box=document.querySelector('#right');
    box.dispatchEvent(new Event('scroll'));
    document.documentElement.dispatchEvent(new PointerEvent('pointerleave'));
    box.querySelector('button').setAttribute('aria-expanded','true');
  });
  await frames(p,4);
  assert.equal((await lit(p,'#aux')).hasPixels,false);
  assert.equal((await lit(p,'#aux')).hot,'');
  await p.locator('#side').evaluate(n=>n.remove());
  await p.waitForTimeout(620);
  await point(p,'#primary');
  assert.equal((await lit(p,'#primary')).hasPixels,true);
  assert.equal(await p.locator('.cp-usage').count(),1);
});

test('inactive clones, unloaded tabs, opacity and zoom never leave a ghost editor',async t=>{
  const p=await fixture(t,settings,shared,{deviceScaleFactor:2});
  await p.waitForSelector('#aux .cp-usage');
  await p.evaluate(()=>{
    const source=document.getElementById('right'),file=source.cloneNode(true);
    file.querySelector('#aux').removeAttribute('id');
    file.dataset.tabId='file:preview';file.id='copy';file.hidden=true;
    source.after(file);
    source.parentElement.style.opacity=0;
  });
  await frames(p,5);
  assert.equal(await p.locator('#side :is([data-cp-side-composer],.cp-usage,.cp-prism-rim-cv,.cp-glass-light)').count(),0);
  await p.evaluate(()=>{
    document.getElementById('side').style.opacity=1;
    document.getElementById('aux').style.zoom='1.25';
  });
  await p.waitForSelector('#aux .cp-usage');
  await point(p,'#aux',90,6);
  assert.deepEqual(await lit(p,'#aux'),{hasPixels:true,hot:'1.00',x:'72px'});
  await p.locator('#right').evaluate(n=>n.dataset.tabId='sidechat-loading:aux');
  await frames(p,5);
  await point(p,'#primary');
  assert.equal((await lit(p,'#primary')).hasPixels,true);
  await p.evaluate(()=>{
    const r=document.getElementById('primary').getBoundingClientRect();
    document.getElementById('right').dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:r.right-12,clientY:r.top+6}));
  });
  await frames(p,5);
  assert.equal((await lit(p,'#primary')).hasPixels,false);
  assert.equal((await lit(p,'#primary')).hot,'');
});

test('Side Chat glint and rim follow a translated ancestor without a resize or another pointer event',async t=>{
  const p=await fixture(t,settings,shared,{deviceScaleFactor:2});
  await p.addStyleTag({content:'#right.shifted{transform:translateX(-36px)}'});
  await p.waitForSelector('#aux .cp-usage');
  const result=await p.evaluate(async()=>{
    const shell=document.getElementById('side'),tab=document.getElementById('right');
    const box=document.getElementById('aux'),cv=box.querySelector('.cp-prism-rim-cv');
    const light=box.querySelector('.cp-glass-light'),r=box.getBoundingClientRect();
    const move=x=>box.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',
      clientX:r.left+x,clientY:r.top+6}));
    const settle=async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);};
    const x=()=>light.style.getPropertyValue('--cp-x');
    move(100);await settle();
    const start=x(),original=cv.toDataURL();
    // A single pointer event arrives before the shell mutation is delivered.
    shell.style.translate='-80px 0';move(20);await settle();
    const moved=x(),same=cv.toDataURL()===original;
    // Now the pane shifts without another event. The cursor stays at x=20.
    tab.classList.add('shifted');await settle();
    const stationary=x(),changed=cv.toDataURL()!==original;
    shell.remove();await settle();
    return {start,moved,same,stationary,changed,clean:!box.querySelector('.cp-glass-light,.cp-prism-rim-cv,.cp-usage') &&
      !box.hasAttribute('data-cp-side-composer') && !cv.width && !cv.height};
  });
  assert.deepEqual(result,{start:'100px',moved:'100px',same:true,stationary:'136px',changed:true,clean:true});
});

test('cached Side Chat scrolls never hold motion while the active pane, sidebar and timeline still do',async t=>{
  const p=await fixture(t,{...settings,adaptiveFps:true},shared,{
    storage:{'codex-prism:continuous-motion-v1':'off'}});
  await p.waitForSelector('#aux .cp-usage');
  await p.waitForSelector('#codex-prism-mascot-host',{state:'attached'});
  const state=selector=>p.evaluate(selector=>{
    const target=document.querySelector(selector),stage=document.getElementById('codex-prism-mascot-host');
    target.dispatchEvent(new Event('scroll'));
    target.dispatchEvent(new WheelEvent('wheel',{deltaY:8,bubbles:true}));
    return [stage.hasAttribute('data-cp-scroll-hold'),document.getElementById('primary').hasAttribute('data-cp-scrolling')];
  },selector);
  const panel=p.locator('#right');
  for(const [attr,value] of [['data-state','inactive'],['class','invisible'],['inert',''],['style','opacity:0']]){
    const prior=await panel.getAttribute(attr);
    await panel.evaluate((n,[k,v])=>{
      if(k==='style')n.style.opacity='0';else n.setAttribute(k,v);
    },[attr,value]);
    await frames(p,4);
    assert.deepEqual(await state('#right section'),[false,false],attr);
    await panel.evaluate((n,[k,v])=>v==null?n.removeAttribute(k):n.setAttribute(k,v),[attr,prior]);
    await p.waitForSelector('#aux .cp-usage');
  }
  await p.locator('aside[data-app-shell-left-panel-appearance]').evaluate(n=>n.setAttribute('data-sidebar-navigation-root',''));
  for(const selector of ['#right section','[data-sidebar-navigation-root]','[data-app-action-timeline-scroll]']){
    assert.deepEqual(await state(selector),[true,selector==='[data-app-action-timeline-scroll]'],selector);
    await p.waitForSelector('[data-cp-scroll-hold]',{state:'detached'});
  }
  // The ongoing scroll itself defers layout. Hiding the pane must break the
  // hold even if its virtual list keeps sending programmatic scroll events.
  const reads=await p.evaluate(async()=>{
    const box=document.getElementById('aux'),shell=document.getElementById('side');
    const target=document.querySelector('#right section'),read=box.checkVisibility.bind(box);
    const scroll=()=>target.dispatchEvent(new Event('scroll'));
    let count=0;
    box.checkVisibility=opts=>{count++;return read(opts);};
    scroll();
    shell.style.opacity='0';
    await new Promise(requestAnimationFrame);
    for(let i=0;i<24;i++)scroll();
    delete box.checkVisibility;
    window.cachedScroll=setInterval(scroll,40);
    return count;
  });
  assert.ok(reads<=1,'repeated side visibility reads: '+reads);
  await p.waitForSelector('[data-cp-scroll-hold]',{state:'detached',timeout:1600});
  await p.evaluate(()=>clearInterval(window.cachedScroll));
  assert.equal(await p.locator('#aux .cp-prism-rim-cv').count(),0);
});

test('Side Chat removal during primary IME releases its retained canvas before motion resumes',async t=>{
  const p=await fixture(t,{...settings,inputPriority:true},shared,{
    storage:{'codex-prism:continuous-motion-v1':'off'}});
  await p.waitForSelector('#aux .cp-usage');
  await point(p,'#aux');
  const input=p.locator('#primary .ProseMirror');
  await input.focus();
  await input.dispatchEvent('compositionstart');
  await p.evaluate(()=>{
    window.detachedSide=document.getElementById('side');
    window.detachedRim=detachedSide.querySelector('.cp-prism-rim-cv');
    detachedSide.remove();
  });
  await frames(p,4);
  assert.deepEqual(await p.evaluate(()=>[
    detachedSide.querySelectorAll('[data-cp-side-composer],.cp-glass-light,.cp-prism-rim-cv,.cp-usage').length,
    detachedRim.width,detachedRim.height]),[0,0,0]);
  await input.dispatchEvent('compositionend');
  await input.blur();
  await point(p,'#primary');
  assert.equal((await lit(p,'#primary')).hasPixels,true);
});

test('steady pointer movement shares viewport geometry between the glint and canvas',async t=>{
  const p=await fixture(t,settings,shared);
  await point(p,'#aux');
  const reads=await p.evaluate(async()=>{
    const box=document.getElementById('aux'),base=box.getBoundingClientRect.bind(box);
    const r=base();
    let count=0;
    box.getBoundingClientRect=()=>{count++;return base();};
    for(let i=0;i<20;i++){
      box.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:r.left+60+i*4,clientY:r.top+7}));
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    delete box.getBoundingClientRect;
    return count;
  });
  await frames(p,3);
  assert.ok(reads<8,'avoidable geometry reads across 20 frames: '+reads);
  assert.deepEqual(await lit(p,'#aux'),{hasPixels:true,hot:'1.00',x:'136px'});
});

test('every visible image-preview marker yields the opener and restores its exact floating position',async t=>{
  const key='codex-prism:trigger-position-v1',saved='{"x":0.69,"y":0.57}';
  const p=await fixture(t,{motionLevel:'off'},html,{storage:{[key]:saved}});
  for(const [attr,value] of [['data-image-preview-toolbar',''],['data-image-preview-navigation',''],['data-testid','image-preview-dismiss-area']]){
    const result=await p.evaluate(([k,v,key])=>{
      const host=document.getElementById('codex-prism-dock-host'),button=host.shadowRoot.querySelector('.trigger');
      const r=button.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      const hit=()=>document.elementFromPoint(x,y),isTrigger=()=>hit()===host;
      const modal=document.createElement('section'),target=document.createElement('button');
      target.setAttribute(k,v);
      target.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;z-index:99999';
      modal.append(target);document.body.append(modal);
      const captures=hit()===target,hidden=[];
      for(const [key,v] of [['hidden',''],['aria-hidden','true'],['data-state','closed'],['data-app-shell-active-page','false']]){
        for(const n of [modal,target]){
          n.setAttribute(key,v);hidden.push(isTrigger());n.removeAttribute(key);
        }
      }
      modal.remove();
      const current=button.getBoundingClientRect();
      return [captures,hidden.every(Boolean),isTrigger(),current.x===r.x,current.y===r.y,localStorage.getItem(key)];
    },[attr,value,key]);
    assert.deepEqual(result,[true,true,true,true,true,saved]);
  }
});

test('split pane resize, zoom, topology and geometry changes keep one field aligned to the chat',async t=>{
  const markup=html.replace('<main data-app-shell-main-surface>',
    '<main data-app-shell-main-surface><div id="split" data-app-shell-main-pane data-app-shell-workspace-layout="split" style="position:relative;height:100%;width:65%;isolation:isolate">')
    .replace('</main>','</div><section style="position:absolute;inset:0 0 0 75%">Details</section></main>');
  const p=await fixture(t,settings,markup);
  for(const [width,zoom,split] of [[72,1,true],[60,.9,true],[85,1,true],[76,1,false],[76,1,true]]){
    await p.locator('#split').evaluate((n,[w,z,on])=>{
      n.style.width=w+'%';n.style.zoom=z;n.dataset.appShellWorkspaceLayout=on?'split':'single';
    },[width,zoom,split]);
    await frames(p,6);
    const delta=await p.evaluate(split=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const c=rect(split?'#split':'main'),field=rect('.cp-runes'),horizon=rect('.cp-horizon');
      return Math.max(...[field,horizon].flatMap(r=>[Math.abs(c.left-r.left),Math.abs(c.right-r.right),Math.abs(c.bottom-r.bottom)]));
    },split);
    assert(delta<1,'field offset '+delta);
    assert.equal(await p.locator('.cp-atmosphere,.cp-runes,.cp-horizon').count(),3);
  }
});

test('the model menu uses Prism text tokens across both portal polarities without recoloring another native menu',async t=>{
  const portal=`<div data-radix-popper-content-wrapper id="outside">
    <div role="menu" id="models"><div data-model-picker-view>
      <span style="color:var(--color-text)">Model</span>
      <span style="color:var(--color-text-secondary)">Reasoning</span>
      <span style="color:var(--color-text-tertiary)">Details</span>
    </div></div>
    <div role="menu" id="untouched"><b style="color:var(--color-text)">Native</b></div>
  </div>`;
  const p=await fixture(t,{motionLevel:'off'},html.replace('</html>',portal+'</html>'));
  for(const dark of [false,true]){
    await p.evaluate(dark=>{
      const shell=document.getElementById('outside');
      shell.dataset.theme=dark?'light':'dark';
      shell.style.cssText='color-scheme:'+shell.dataset.theme+';--color-text:'+(dark?'#121314':'#ebebeb')+
        ';--color-text-secondary:var(--color-text);--color-text-tertiary:var(--color-text)';
    },dark);
    await hostPatch(p,{motionLevel:'off',themeMode:dark?'dark':'light',darkPalette:'obsidian',lightPreset:'crystal'});
    await frames(p,3);
    const result=await p.evaluate(()=>{
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
      const luminance=color=>{
        ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
        const [r,g,b]=Array.from(ctx.getImageData(0,0,1,1).data,v=>v/255).map(x=>x<.04045?x/12.92:((x+.055)/1.055)**2.4);
        return .05+.2126*r+.7152*g+.0722*b;
      };
      const bg=luminance(getComputedStyle(document.getElementById('models')).backgroundColor);
      return {host:getComputedStyle(document.querySelector('#untouched b')).color,
        ratios:Array.from(document.querySelectorAll('#models span'),el=>{
          const fg=luminance(getComputedStyle(el).color);
          return Math.max(fg/bg,bg/fg);
        })};
    });
    assert.deepEqual(result.host,dark?'rgb(18, 19, 20)':'rgb(235, 235, 235)');
    assert.ok(result.ratios.length===3 && Math.min(...result.ratios)>4.5,JSON.stringify(result));
  }
});

for(const continuous of [true,false])test('thread drift follows the independent scroll/IME preference and sleeps when hidden ('+continuous+')',async t=>{
  const storage={'codex-prism:thread-drift-v1':'on'};
  if(!continuous)storage['codex-prism:continuous-motion-v1']='off';
  const p=await fixture(t,{...settings,motionLevel:'smooth',ambientGlow:false,mascot:{enabled:false}},html,{storage});
  await p.waitForSelector('.cp-runes');
  await p.evaluate(()=>{
    window.draws=0;
    for(const [ctor,key] of [[window.WebGL2RenderingContext,'drawArrays'],[window.WebGLRenderingContext,'drawArrays'],[window.CanvasRenderingContext2D,'putImageData']]){
      const original=ctor?.prototype[key];
      if(!original)continue;
      ctor.prototype[key]=function(...args){
        if(this.canvas.matches?.('.cp-runes'))window.draws++;
        return original.apply(this,args);
      };
    }
  });
  const sample=async(active,phase)=>{
    await frames(p,3);
    const start=await p.evaluate(()=>window.draws);
    await p.waitForTimeout(active?840:440);
    const count=await p.evaluate(start=>window.draws-start,start);
    assert.equal(count>0,active,phase+' drew '+count+' frames');
  };
  const hide=hidden=>p.evaluate(value=>{
    Object.defineProperty(document,'hidden',{configurable:true,value});
    document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  await sample(true,'idle');
  await p.evaluate(()=>{
    const rail=document.querySelector('[data-app-action-timeline-scroll]'),scroll=()=>rail.dispatchEvent(new Event('scroll'));
    scroll();window.scrollTimer=setInterval(scroll,40);
  });
  await sample(continuous,'scroll');
  await p.evaluate(()=>clearInterval(window.scrollTimer));
  await p.waitForTimeout(420);
  const editor=p.locator('.ProseMirror');
  await editor.focus();await editor.dispatchEvent('compositionstart');
  await sample(continuous,'IME');
  await editor.dispatchEvent('compositionend');
  await hide(true);await sample(false,'hidden');
  await hide(false);await sample(true,'shown');
  await p.emulateMedia({reducedMotion:'reduce'});await sample(false,'reduced motion');
  await p.emulateMedia({reducedMotion:'no-preference'});await frames(p,4);
  await p.evaluate(()=>window.__codexPrismDispose());
  await sample(false,'disposed');
});

test('the four palette cards share a static preview and use their own ink, accent and keyboard action',async t=>{
  const cfg={...settings,keepOpen:true};
  const p=await fixture(t,cfg,html,{viewport:{width:780,height:720}});
  await p.keyboard.press('Alt+Shift+p');
  const images=p.locator('.theme-card .model-wall');
  await images.first().waitFor();
  assert.equal(await images.count(),4);
  assert.equal(await images.evaluateAll(els=>new Set(els.map(x=>x.src)).size),1);
  assert.equal(await p.locator('video').count(),0);
  assert.equal(await p.locator('#codex-prism-wallpaper-layer img').count(),1);
  const skins=['obsidian','crystal','warm','alabaster'];
  assert.deepEqual(await p.locator('.theme-card').evaluateAll(es=>es.map(e=>e.dataset.themeKey)),skins);
  const colors=['rgb(241, 242, 245)','rgb(16, 24, 39)','rgb(245, 240, 230)','rgb(31, 24, 19)'];
  assert.deepEqual(await p.locator('.model-sample span').evaluateAll(es=>es.map(e=>getComputedStyle(e).color)),colors);
  for(const skin of skins){
    const b=p.locator('[data-theme-key="'+skin+'"]');
    await b.press('Space');await frames(p,3);
    assert.equal(await b.getAttribute('aria-pressed'),'true');
    assert.equal(await p.locator('html').getAttribute('data-codex-prism-skin'),skin);
    assert(await b.evaluate(n=>n.getRootNode().activeElement===n));
  }
  await hostPatch(p,{...cfg,wallpaper:{enabled:false}});
  assert.equal(await images.count(),0);
});

test('the three new switches are local-only, independent, mirrored, and reset without touching the R6 host schema',async t=>{
  const ctx=await browser.newContext(offline);
  t.after(()=>ctx.close());
  const cfg={...settings,keepOpen:true};
  const p=await fixture(t,cfg,html,{context:ctx}),other=await fixture(t,cfg,html,{context:ctx});
  for(const page of [p,other]){
    await page.evaluate(()=>{window.calls=[];window.__codexPrismHostCall=s=>calls.push(JSON.parse(s).type);});
    await page.keyboard.press('Alt+Shift+p');
  }
  for(const [key,where] of [['hideNativeRing','appearance'],['threadDrift','appearance'],['portraitFit','wallpaper']]){
    for(const page of [p,other])await page.locator('[data-tab="'+where+'"]').click();
    const control='[data-setting="'+key+'"]';
    assert.equal(await p.locator(control).getAttribute('aria-checked'),'false');
    await p.locator(control).press('Space');
    await other.locator(control+'[aria-checked=true]').waitFor({state:'attached'});
    assert(await p.locator(control).evaluate(n=>n.getRootNode().activeElement===n));
  }
  const stored=page=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('codex-prism:')).sort());
  assert.deepEqual(await stored(p),['codex-prism:hide-native-ring-v1','codex-prism:portrait-fit-v1','codex-prism:thread-drift-v1']);
  await other.locator('[data-tab="system"]').click();
  await other.getByRole('button',{name:'重置界面设置',exact:true}).click();
  await other.getByRole('button',{name:'重置',exact:true}).click();
  await frames(p,5);
  assert.deepEqual(await stored(p),[]);
  assert.deepEqual(await p.evaluate(()=>calls),[]);
  assert.deepEqual(await other.evaluate(()=>calls),['resetConfig']);
});

test('R6 and R7 compilers can apply the same signed-entry layout, including the calendar',async t=>{
  if(!process.env.PRISM_PREVIOUS_DIR)return t.skip('Set PRISM_PREVIOUS_DIR to an R6 source tree');
  const prior=await import(pathToFileURL(resolve(process.env.PRISM_PREVIOUS_DIR,'src/runtime/bundle-compiler.mjs')));
  const update={version:BASE_VERSION,files:readUpdateFiles()};
  const compile=cfg=>prior.compileRuntimeBundle(cfg,update);
  assert.deepEqual(prior.UI_PARTS,Object.keys(update.files));
  assert.equal(compile(settings).version,compileRuntimeBundle(settings).version);
  const p=await fixture(t,settings,shared,{compile});
  await p.keyboard.press('Alt+Shift+p');
  assert.equal(await p.getByRole('switch',{name:'记录每日 Token 用量',exact:true}).getAttribute('aria-checked'),'false');
  assert.equal(await p.locator('#aux .cp-usage').count(),1);
});
