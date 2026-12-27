/* Codex Prism R7 · Added 2026-12-27 · GPL-3.0-only · See NOTICE
 * Synthetic imports in a private offline renderer. No files or host session. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {browser,offline,fixture,html,hostPatch,frames} from './r7-harness.mjs';
import {normalizeConfig} from '../src/config/schema.mjs';

const key='codex-prism:portrait-fit-v1', layer='#codex-prism-wallpaper-layer';
const viewport={width:960,height:600};
const settings=(wallpaper={},extra={})=>normalizeConfig({
  language:'zh-CN',themeMode:'dark',motionLevel:'off',mascot:{enabled:false},
  accent:'follow',autoTint:true,ambientGlow:false,...extra,
  wallpaper:{enabled:true,file:'test.png',mime:'image/png',blur:0,dim:0,...wallpaper}
});
async function prepare(page) {
  await page.evaluate(()=>{
    window.stats={reads:0,videos:0,urls:0,revokes:0,writes:0};
    const read=CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData=function(...args){
      if (this.canvas.width===40 && this.canvas.height===28) {
        stats.reads++;
        if(window.blockSample) throw new DOMException('Unavailable','SecurityError');
      }
      return read.apply(this,args);
    };
    const create=document.createElement;
    document.createElement=function(name,...args){
      if (name==='video') stats.videos++;
      return create.call(this,name,...args);
    };
    for (const [method,metric] of [['createObjectURL','urls'],['revokeObjectURL','revokes']]) {
      const original=URL[method];
      URL[method]=function(...args){ stats[metric]++; return original.apply(this,args); };
    }
    const write=CSSStyleDeclaration.prototype.setProperty;
    CSSStyleDeclaration.prototype.setProperty=function(name,...args){
      if (/^--codex-prism-(dim|blur|fit|pos|panel-alpha|bubble-alpha|conv-overlay)$/.test(name)) stats.writes++;
      return write.call(this,name,...args);
    };
  });
}
async function setup(t,cfg,portrait=false,clock=false) {
  const page=await fixture(t,cfg,html,{viewport,storage:portrait?{[key]:'on'}:{},
    prepare:async page=>{
      if (clock) await page.clock.install({time:new Date('2026-12-27T12:00:00Z')});
      await prepare(page);
    }});
  await page.evaluate(()=>{
    window.sent=[];
    window.__codexPrismHostCall=raw=>sent.push(JSON.parse(raw).type);
  });
  return page;
}

async function loadImage(page,cfg,width=120,height=240,solid) {
  await page.evaluate(({cfg,width,height,solid})=>{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    canvas.width=width;canvas.height=height;
    ['#ec6048','#3cca82','#445cee','#f2b240'].forEach((color,i)=>{
      ctx.fillStyle=solid || color;
      ctx.fillRect((i%2)*width/2,Math.floor(i/2)*height/2,width/2,height/2);
    });
    window.__codexPrismIncomingMedia=[canvas.toDataURL().split(',')[1]];
    window.__codexPrismApplyHostState(cfg,true);
  },{cfg,width,height,solid});
  await page.locator('img.cp-wp-media').evaluate(node=>node.decode());
  await frames(page);
}
async function openPanel(page) {
  await page.keyboard.press('Alt+Shift+p');
  await page.locator('[data-tab=wallpaper]').click();
  return page.getByRole('switch',{name:'竖屏壁纸完整显示',exact:true});
}
const metrics=page=>page.evaluate(()=>({...stats}));
const mediaStyle=page=>page.locator('.cp-wp-media').first().evaluate(node=>{
  const style=getComputedStyle(node), {x,y,width,height}=node.getBoundingClientRect();
  return [style.objectFit,style.filter,x,y,width,height];
});
const preview=async(page,value)=>page.locator('input[data-focus=blur]').evaluate((input,value)=>{
  input.value=String(value);
  input.dispatchEvent(new Event('input',{bubbles:true}));
},value);

async function pixelsAt(page,points) {
  const png=await page.screenshot();
  return page.evaluate(async ({data,points})=>{
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
    const cv=document.createElement('canvas');cv.width=bitmap.width;cv.height=bitmap.height;
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);bitmap.close();
    return points.map(([x,y])=>[...ctx.getImageData(x,y,1,1).data].slice(0,3));
  },{data:png.toString('base64'),points});
}

test('portrait is opt-in and reversible without another read, remount or host patch',async t=>{
  const cfg=settings();
  const page=await setup(t,cfg);
  await loadImage(page,cfg);
  assert.deepEqual(await mediaStyle(page),['cover','none',0,0,960,600]);
  assert.equal((await metrics(page)).reads,1);
  await page.evaluate(()=>{window.original=document.querySelector('.cp-wp-media');window.originalURL=original.src;});
  const toggle=await openPanel(page);
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  await toggle.click();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),'on');
  assert.deepEqual(await mediaStyle(page),['contain','none',330,0,300,600]);
  await preview(page,15);
  assert.deepEqual(await mediaStyle(page),['contain','blur(15px)',330,0,300,600]);
  await preview(page,0);
  assert.deepEqual(await mediaStyle(page),['contain','none',330,0,300,600]);
  await toggle.click();
  assert.deepEqual(await mediaStyle(page),['cover','none',0,0,960,600]);
  await toggle.click();
  await toggle.click();
  assert.deepEqual(await page.evaluate(k=>[localStorage.getItem(k),sent,original===document.querySelector('.cp-wp-media'),
    original.src===originalURL,stats.reads,stats.urls,stats.videos],key),[null,[],true,true,1,1,0]);
  const writes=(await metrics(page)).writes;
  await hostPatch(page,cfg);
  assert.equal((await metrics(page)).writes,writes);
  await page.evaluate(()=>document.documentElement.removeAttribute('style'));
  await hostPatch(page,cfg);
  assert.equal((await metrics(page)).writes,writes+7);
  assert.deepEqual(await mediaStyle(page),['cover','none',0,0,960,600]);
  await hostPatch(page,settings({fit:'contain'}));
  assert.deepEqual(await mediaStyle(page),['contain','none',0,0,960,600]);
  assert.equal(await page.locator(layer).evaluate(n=>n.style.length),0);
});

test('portrait edges remain visible and extend as a static color wash using one sample',async t=>{
  const cfg=settings({},{autoTint:false});
  const page=await setup(t,cfg,true);
  await loadImage(page,cfg);
  assert.deepEqual(await mediaStyle(page),['contain','none',330,0,300,600]);
  assert.equal(await page.locator('html').getAttribute('data-codex-prism-tint'),null);
  assert.deepEqual(await page.locator(layer).evaluate(node=>[node.childElementCount,node.getAnimations({subtree:true}).length,
    getComputedStyle(node).filter,getComputedStyle(node).backgroundImage.includes('radial-gradient')]),[2,0,'none',true]);
  // Hide only the synthetic editor to sample the wallpaper's actual pixels.
  await page.locator('#root').evaluate(n=>n.style.visibility='hidden');
  const [nw,ne,sw,se,left,right]=await pixelsAt(page,[[334,2],[625,2],[334,597],[625,597],[12,12],[947,12]]);
  assert.deepEqual([nw,ne,sw,se],[[236,96,72],[60,202,130],[68,92,238],[242,178,64]]);
  assert.ok(left[0]>left[1]+36 && left[0]<nw[0] && right[1]>right[0]+36 && right[1]<ne[1]);
  await page.locator('#root').evaluate(n=>n.style.removeProperty('visibility'));
  for (const [position,x] of [['left',0],['right',660],['center',330]]) {
    await hostPatch(page,settings({position,blur:24},{themeMode:'light'}));
    assert.deepEqual(await mediaStyle(page),['contain','blur(24px)',x,0,300,600]);
  }
  await page.setViewportSize({width:260,height:680});
  for (const [position,y] of [['top',0],['bottom',160],['center',80]]) {
    await hostPatch(page,settings({position}));
    assert.deepEqual(await mediaStyle(page),['contain','none',0,y,260,520]);
  }
  assert.equal((await metrics(page)).reads,1);
});

test('source swaps, unavailable pixels and built-ins do not leave stale portrait state',async t=>{
  const cfg=settings({},{autoTint:false});
  const page=await setup(t,cfg,true);
  await page.evaluate(()=>window.blockSample=true);
  await loadImage(page,cfg);
  assert.deepEqual(await mediaStyle(page),['contain','none',330,0,300,600]);
  await page.evaluate(()=>window.blockSample=false);
  await loadImage(page,cfg,240,120);
  assert.deepEqual(await mediaStyle(page),['cover','none',0,0,960,600]);
  await loadImage(page,cfg,120,120);
  assert.equal((await metrics(page)).reads,1);
  assert.equal(await page.locator(layer).getAttribute('data-cp-portrait'),null);
  await loadImage(page,cfg);
  assert.equal((await metrics(page)).reads,2);
  await hostPatch(page,settings({scene:'dune',blur:6},{autoTint:false}));
  assert.deepEqual(await mediaStyle(page),['cover','blur(6px)',-12,-12,984,624]);
  assert.equal(await page.locator(layer).evaluate(n=>n.style.length),0);
  await hostPatch(page,settings({enabled:false}));
  assert.equal(await page.locator(layer).count(),0);
  await page.evaluate(()=>window.__codexPrismDispose());
  const {urls,revokes}=await metrics(page);
  assert.equal(urls,revokes);
});

async function loadVideo(page,cfg) {
  // A short, silent WebM made locally. No prerecorded content or network.
  await page.evaluate(async cfg=>{
    const cv=document.createElement('canvas');
    cv.width=480;cv.height=960;
    const ctx=cv.getContext('2d');
    const stream=cv.captureStream(24), chunks=[];
    try {
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
      const done=new Promise((resolve,reject)=>{
        recorder.ondataavailable=event=>chunks.push(event.data);
        recorder.onstop=resolve;recorder.onerror=reject;
      });
      recorder.start();
      for(let i=0;i<18;i++) {
        ctx.fillStyle='#8cdbb1';ctx.fillRect(0,0,480,960);
        ctx.fillStyle='#ad507f';ctx.fillRect(0,400+i*4,480,560);
        await new Promise(resolve=>setTimeout(resolve,50));
      }
      recorder.stop();await done;
    } finally {stream.getTracks().forEach(track=>track.stop());}
    const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());
    window.__codexPrismIncomingMedia=[btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))];
    window.__codexPrismApplyHostState(cfg,true);
    window.player=document.querySelector('video.cp-wp-media');
    player.playbackRate=.25;
    window.source=player.src;
  },cfg);
  await page.waitForFunction(()=>player.currentTime>0 && player.readyState>=2);
  await page.evaluate(()=>{
    window.events=[];
    for(const event of ['play','pause','seeking','emptied','loadstart']){
      player.addEventListener(event,()=>events.push(event));
    }
  });
}

test('the portrait WebM keeps one player and playhead across fit and blur changes',async t=>{
  const cfg=settings({file:'tall.webm',mime:'video/webm',blur:4},{smartVideo:false});
  const page=await setup(t,cfg,true);
  await loadVideo(page,cfg);
  assert.deepEqual(await mediaStyle(page),['contain','blur(4px)',330,0,300,600]);
  const toggle=await openPanel(page);
  const start=await page.evaluate(()=>player.currentTime);
  await toggle.click();
  assert.deepEqual(await mediaStyle(page),['cover','blur(4px)',-8,-8,976,616]);
  await preview(page,0);
  assert.deepEqual(await mediaStyle(page),['cover','none',0,0,960,600]);
  await toggle.click();
  assert.deepEqual(await mediaStyle(page),['contain','none',330,0,300,600]);
  await frames(page,3);
  assert.deepEqual(await page.evaluate(begin=>[player===document.querySelector('.cp-wp-media'),
    player.src===source,player.playbackRate,player.currentTime>begin,player.paused,events,
    document.querySelectorAll('video').length,stats.videos,stats.urls,stats.reads],start),
    [true,true,.25,true,false,[],1,1,1,1]);
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    window.pauseCalls=0;
    const pause=player.pause;
    player.pause=function(){window.pauseCalls++;return pause.call(this);};
  });
  await hostPatch(page,cfg);
  await hostPatch(page,cfg);
  await toggle.click();
  await toggle.click();
  assert.deepEqual(await page.evaluate(()=>[player.paused,window.pauseCalls]),[true,0]);
  await page.evaluate(()=>{
    delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(()=>!player.paused);
  await page.evaluate(()=>window.__codexPrismDispose());
  assert.deepEqual(await page.evaluate(()=>[player.isConnected,player.hasAttribute('src'),player.paused,stats.revokes]),[false,false,true,1]);
});

test('the reading canvas uses the portrait size, alignment and filter on the existing video clock',async t=>{
  const cfg=settings({file:'reading.webm',mime:'video/webm',position:'right',blur:4},
    {smartVideo:true,onDemand:false});
  const page=await setup(t,cfg,true,true);
  await loadVideo(page,cfg);
  // Keep actual media decoding but supply deterministic 60 Hz presentation
  // callbacks. On slow CI, a native frame may miss the 38 Hz threshold.
  await page.evaluate(()=>{
    player.requestVideoFrameCallback=cb=>{window.draw=cb;return 1;};
    player.cancelVideoFrameCallback=()=>{window.draw=null;};
  });
  await page.clock.fastForward(5100);
  await page.evaluate(()=>{
    const now=performance.now();
    for (let i=0;i<11;i++) window.draw(now+i*1000/60,{mediaTime:i/60});
  });
  const canvas=page.locator('canvas.cp-reading-frame');
  assert.deepEqual(await canvas.evaluate(node=>{
    const {x,y,width,height}=node.getBoundingClientRect();
    return [node.width,node.height,x,y,width,height,getComputedStyle(node).objectFit,
      getComputedStyle(node).filter,player.style.opacity,stats.videos,stats.reads];
  }),[225,450,660,0,300,600,'contain','blur(4px)','0',1,1]);
  await page.mouse.move(400,420);
  assert.equal(await canvas.count(),0);
  assert.deepEqual(await page.evaluate(()=>[player.style.opacity,player.src===source,player.paused]),['',true,false]);
});

test('dark and light margins keep secondary text readable even on black or white at zero tint',async t=>{
  const page=await setup(t,settings(),true);
  await page.evaluate(()=>{
    document.querySelector('#root').style.visibility='hidden';
    const chip=document.createElement('div');
    chip.style.cssText='position:fixed;left:470px;top:0;width:20px;height:10px;background:var(--cp-dim)';
    document.body.append(chip);
  });
  const luma=rgb=>rgb.reduce((y,v,i)=>{
    const s=v/255;
    return y+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4);
  },.05);
  const ratios=[];
  for(const themeMode of ['dark','light']) {
    const base=settings({},{themeMode});
    await loadImage(page,base,120,240,themeMode==='light'?'#000':'#fff');
    for(const skin of themeMode==='dark'?['obsidian','warm']:['crystal','alabaster']) {
      await hostPatch(page,settings({},{themeMode,darkPalette:skin,lightPreset:skin}));
      const [ink,...bands]=await pixelsAt(page,[[480,4],[2,2],[957,2],[2,597],[957,597]]);
      const min=Math.min(...bands.map(rgb=>Math.max(luma(ink),luma(rgb))/Math.min(luma(ink),luma(rgb))));
      assert.ok(min>=4.5,skin+' margin contrast '+min);
      ratios.push(skin+' '+min.toFixed(2));
    }
  }
  assert.equal((await metrics(page)).reads,2);
  t.diagnostic('Lowest measured corner contrast against --cp-dim at zero wallpaper tint, '+ratios.join(', '));
});

test('a sibling window can enable and clear portrait fit without losing a live blur preview',async t=>{
  const context=await browser.newContext({...offline,viewport});
  const cfg=settings({blur:5},{autoTint:false});
  const page=await fixture(t,cfg,html,{viewport,prepare,context});
  const peer=await fixture(t,cfg,html,{viewport,context});
  t.after(()=>context.close());
  await loadImage(page,cfg);
  assert.equal((await metrics(page)).reads,0);
  await openPanel(page);await preview(page,0);
  const toggle=await openPanel(peer);
  await toggle.click();
  await page.waitForSelector(layer+'[data-cp-portrait]');
  assert.deepEqual(await mediaStyle(page),['contain','none',330,0,300,600]);
  await peer.evaluate(()=>localStorage.clear());
  await page.waitForSelector(layer+':not([data-cp-portrait])');
  assert.deepEqual(await mediaStyle(page),['cover','none',0,0,960,600]);
  assert.equal((await metrics(page)).reads,1);
  assert.equal((await metrics(page)).urls,1);
});
