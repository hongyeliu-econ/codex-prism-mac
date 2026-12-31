/* Codex Prism R10 · Modified 2026-12-31 · GPL-3.0-only · See NOTICE
 * Portal and scroll handling adapted from XiGuaOhh / Codex Prism v0.4.9. */
/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
/* Codex Prism R8 · Modified 2026-12-28 · GPL-3.0-only · See NOTICE
 * Cached page handoff inspired by Codex Prism #24, stone1524 and XiGuaOhh. */
/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · modified for macOS 2026-12-17
 * Bind the upstream horizon, ripple field and pointer optics to visible Codex
 * surfaces. Never replace transcript nodes or animate historical turns. */
function mountConversation() {
  let pane, fieldHost, composer, historyScope, rim, layer, sky, glyphs, waves, gridKey;
  let switching=false;
  let streaming = false, home = false, focused = false;
  let rescanId = 0, frameId = 0, last = 0, wakeUntil = 0, finishAt = 0;
  let pointer = null, lastPointer = 0, skyKey = '', fieldWidth=0, fieldHeight=0;
  let driftTimer=0, driftFrame=0, lastGlyph=0, scrollingList=false;
  let holdUntil = 0, idleTimer = 0, scrolled = false, inChat = false, pickerOpen = false;
  let timelineChanged=false;
  const settle=createScrollSettle(endScroll);
  let pendingScan = false, taskOnly = false, rimDirty = true, needsPaint = false, sleeping = false;
  let away = false, typing = false, composing = false, typeTimer = 0;
  // Keep raw interaction state for coalescing layout and for live changes to
  // the preference. Only the effective holds may suspend visual work.
  const motionHeld = () => !preferences.continuousMotion && (scrolled || typing);
  const paused = () => motionHeld() || pickerOpen || !!idleTimer || away;
  function focusBudget() {
    const next = config.enabled && config.blurSaver && (doc.hidden || !doc.hasFocus());
    if (next === away) return;
    away = next;
    syncRest();
    setAttr(de,'data-codex-prism-win-blur',away?'1':null);
    if (away) {
      cancelAnimationFrame(frameId); frameId=wakeUntil=0;
      rim?.cancelPendingRaf();
      feedback.stopFlow();
    } else if (!sleeping) resume();
    syncDrift();
  }
  const host = doc.getElementById('root');
  let resting=false, readingIdle=false, lastPetActivity=-Infinity;
  function syncRest(){
    // Scrolling an idle page should keep the low-FPS video track playing.
    // Only wake the decorations, without changing the decoder's clock.
    const active=preferences.continuousMotion && !away && (scrolled || typing);
    const next=readingIdle && config.onDemand && !active;
    if(resting===next)return;
    resting=next;
    mascot.rest(resting);
    if (resting && !streaming) {
      rim?.cancelPendingRaf();
      if (last) {cancelAnimationFrame(frameId); frameId=wakeUntil=0;}
    }
  }
  const readingClock=mountReadingClock(reading=>{
    paper.reading(reading);
    caret.reading(reading);
    readingIdle=reading;
    syncRest();
  },()=>scrolled);
  const pacer=createFramePacer();
  const pointerFrames=createPointerFrames();
  const glass = mountLiquidGlass(pacer,motionHeld,(target,now)=>rim?.measuredBox(target,now),pointerFrames);
  const feedback=mountTaskFeedback(()=>away);
  const portals=createPortalTracker();
  const historyWindow=mountHistoryWindow(()=>{
    if(!rim || sleeping || disposed)return;
    rimDirty=true;
    if(!scrolled && !paused())syncRim();
  });
  const menus=new Set();
  function picker(id,open) {
    if(open)menus.add(id);else menus.delete(id);
    pickerOpen=!!menus.size;
    hold(180);
  }
  const controls=mountComposerControls(open=>picker(host,open));
  // Side Chat can be portalled outside main. Restrict its decoration to its
  // editor. Never bind a second clock, pet, background or animation loop.
  const sides=new Map();
  const tabSelector='[role="tabpanel"][data-app-shell-tab-panel-controller="right"]';
  const sideData='data-cp-side-composer';
  const sideVisibilityOptions={visibilityProperty:true,opacityProperty:true};
  // Preloaded tabs can enter and leave the layout by toggling visibility
  // alone. Observe their shells, never class or style on the transcript.
  const sideVisibility=new MutationObserver(changes=>{
    // Translations can move a mounted pane without firing ResizeObserver.
    // Invalidate before the next paint, even if scrolling delays the scan.
    for(const side of sides.values()){
      if(!changes.some(change=>change.target.contains(side.box)))continue;
      // A cached pane can keep scrolling while the full scan is deferred.
      if(scrolled)side.visible=null;
      const pointer=rim?.sideMoved(side.box);
      if(pointer && side.light)glass.move(pointer,side);
    }
    scheduleScan();
  });
  let shells=new Set();
  function observeShells(next){
    if(next.size===shells.size && [...next].every(el=>shells.has(el)))return;
    sideVisibility.disconnect();
    for(const el of next)sideVisibility.observe(el,{attributeFilter:['class','style','data-state']});
    shells=next;
  }
  const sideBoxes=()=>Array.from(sides.values(),s=>s.box);
  const rightSurface=sideChatSurface+','+tabSelector;
  const scrollPanel=sidebarSurface+','+rightSurface;
  const inactiveSide='[inert],.invisible,.hidden,[data-state="inactive"]';
  function clearSideClone(box){
    // Cloning a cached tab copies attributes and children, not the canvas
    // bitmap or the listeners. A hidden file preview must not keep a copy.
    box.removeAttribute(sideData);
    box.removeAttribute('data-codex-prism-prism-cv');
    clearBox(box);
    clearUsageClones(box);
    box.querySelectorAll(':scope > .cp-prism-rim-cv,:scope > .cp-glass-light').forEach(n=>n.remove());
  }
  function clearBox(box){
    if(!box)return;
    box.removeAttribute('data-codex-prism-prism-box');
    for(const key of ['--ag-px','--ag-py'])box.style.removeProperty(key);
  }
  function dropSide(panel) {
    const state=sides.get(panel);
    glass.forgetSide(state);
    state.controls.destroy();
    state.light?.remove();
    state.box.removeAttribute(sideData);
    clearBox(state.box);
    rim?.forgetSide(state.box);
    sides.delete(panel);
    menus.delete(panel);pickerOpen=!!menus.size;
    rimDirty=true;
  }
  function syncSides(next) {
    for(const [panel,state] of sides)if(state.box!==next.get(panel))dropSide(panel);
    for(const [panel,box] of next){
      let side=sides.get(panel);
      if(!side){
        side={box,controls:mountComposerControls(open=>picker(panel,open),panel)};
        sides.set(panel,side);
        setAttr(box,sideData,getComputedStyle(box).position==='static'?'relative':'1');
        rimDirty=true;
      }
      side.visible=true;
      side.controls.apply(box);
      // Share the glass controller's specular pass. No extra backdrop blur
      // or displacement map just to paint a small moving highlight.
      if(moving() && de.hasAttribute('data-codex-prism-glass')){
        if(!side.light?.isConnected || side.light.parentElement!==box){
          box.querySelectorAll(':scope > .cp-glass-light').forEach(node=>node.remove());
          box.append(side.light=createGlassLight());
        }
      }else if(side.light){glass.forgetSide(side);side.light.remove();side.light=null;}
    }
  }
  const tasks = mountTaskSignals(scheduleTask);
  const liveBlock = '[data-live-response-surface] :is(p,li,pre,h1,h2,h3), [data-response-update-host]';
  const surfaces=[composerSel,titlebarSel,'[data-composer-rail]','[data-user-message-bubble]',
    '[data-app-shell-main-surface]','[data-live-response-surface]','[data-turn-transcript]'].join(',');
  // A whole navigation tree can mount after a page with a known turn UUID.
  const mainIdentity=taskKeyNode+','+taskRow;
  const watchFor=[surfaces,taskMarkers,mainIdentity].join(',');
  const watchWithDetails=watchFor+','+taskDetails;
  const removedMarkers=[taskApproval,taskRequestMarkers,nativeTurn,taskTerminal].join(',');
  const removedWithDetails=removedMarkers+','+taskDetails;
  const inside=(node,selector)=>node.matches(selector) || !!(node.firstElementChild && node.querySelector(selector));
  const ownDecoration='#codex-prism-heatmap,#codex-prism-mascot-host,.cp-atmosphere,.cp-smooth-caret,.cp-usage';
  const active = new Set();
  const resize = new ResizeObserver(scheduleScan);
  const observed = new Set();
  function animate(el, frames, opts) {
    if (!moving() || config.reduceCodexMotion || paused() || !el?.animate) return;
    const anim = el.animate(frames, opts);
    active.add(anim);
    anim.onfinish = anim.oncancel = () => active.delete(anim);
  }
  function releaseRim() {
    rim?.teardown();
    rim = null;
    clearBox(composer);
    for(const side of sides.values())clearBox(side.box);
  }
  function syncRim() {
    if ((!composer && !sides.size) || !moving() || config.performanceMode || !config.intensity) {rimDirty=false;return releaseRim();}
    if (rim && !rimDirty) return;
    if (paused()) {rimDirty=true;return;}
    rimDirty=false;
    if(composer)setAttr(composer,'data-codex-prism-prism-box',1);
    for(const side of sides.values())setAttr(side.box,'data-codex-prism-prism-box',1);
    if (!rim) {
      rim = rimCore.createPrismRimCanvasController({
        pointerFrames,
        isDestroyed: () => disposed, isDarkTheme: () => mode() === 'dark',
        motionReduced: () => !moving(), isSuspended:paused, getMinFrameGapMs:pacer.gap,
        getBubbles:()=>historyWindow.bubbles() ?? [...(historyScope?.querySelectorAll('[data-user-message-bubble]')||[])].filter(taskVisible),
        getActiveBox:()=>composer, getSideBoxes:sideBoxes,
        getAmbientIntensity: () => config.intensity / 100, getAccentTone: spectrum,
        canMountRealCanvas: el => el===composer || el.hasAttribute(sideData) || el.hasAttribute('data-user-message-bubble'),
        setAttrIfChanged: setAttr, runGuardedMut: fn => fn(), onComposerRimUpdate: mascot.light,
      });
    }
    rim.rescanNow();
  }
  // The home field keeps a slow clock of its own. Typing and sidebar
  // traversal may cancel the full scene without cancelling the next glyph.
  function canDrift(){
    return (home || (preferences.threadDrift && config.ripple==='all' && !motionHeld())) &&
      glyphs && glyphs.mode!=='none' && !disposed && !sleeping && !doc.hidden &&
      !away && (!scrollingList || preferences.continuousMotion) && !config.performanceMode && moving();
  }
  function stopDrift(){
    clearTimeout(driftTimer);
    cancelAnimationFrame(driftFrame);
    driftTimer=driftFrame=0;
  }
  function syncDrift(){
    if(!canDrift())return stopDrift();
    if(driftTimer || driftFrame)return;
    const delay=!home?(resting?330:200):glyphs.mode==='2d'?200:resting?160:100;
    driftTimer=setTimeout(()=>{
      driftTimer=0;
      if(!canDrift())return;
      if(frameId)return syncDrift();
      driftFrame=requestAnimationFrame(now=>{
        driftFrame=0;
        if(!canDrift())return;
        if(!frameId && now-lastGlyph>=delay-1 && glyphs.needsDraw(now,false))paintGlyphs(now,false);
        syncDrift();
      });
    },delay);
  }
  function releaseSky() {
    stopDrift();lastGlyph=0;
    cancelAnimationFrame(frameId);
    frameId = 0;
    sky?.dispose();
    glyphs?.dispose();
    layer?.remove();
    sky = glyphs = waves = layer = gridKey = pointer = null;
    skyKey=''; needsPaint=false; wakeUntil=last=0;
  }
  function syncSky() {
    const field = !config.performanceMode && (config.ripple === 'all' || (home && config.ripple === 'home'));
    if (config.performanceMode && (sky || glyphs)) releaseSky();
    if (!fieldHost || !config.enabled || config.intensity === 0 || (!config.ambientGlow && !field)) return releaseSky();
    if (!layer) {
      layer = doc.createElement('div');
      layer.className = 'cp-atmosphere';
      layer.setAttribute('aria-hidden','true');
      fieldHost.prepend(layer);
    }
    setAttr(layer,'data-home',+home);
    if (config.performanceMode) return;
    const w = fieldHost.clientWidth, h = fieldHost.clientHeight;
    // Keep settled GPU surfaces across unrelated host updates. Wallpaper
    // sampling has its own tintChanged callback for asynchronous changes.
    const key=[w,h,devicePixelRatio,home,field,config.ambientGlow,config.intensity,mode(),spectrum(),motion()].join('/');
    if (!w || !h || skyKey===key) return;
    skyKey=key;
    if (config.ambientGlow && !sky) {
      const cv = doc.createElement('canvas');
      cv.className = 'cp-horizon';
      layer.prepend(cv);
      sky = rippleCore.mountBrandHorizonGlow(cv, { width:0, height:0, conv:!home });
    } else if (!config.ambientGlow && sky) {
      sky.dispose(); sky = null;
      layer.querySelector('.cp-horizon')?.remove();
    }
    sky?.resize(w, Math.min(h, home ? 540 : 340), Math.min(home ? 1 : .85, devicePixelRatio));
    sky?.invalidate();
    if (field && gridKey !== w + '/' + h) {
      fieldWidth=w;fieldHeight=h;
      const cols = Math.ceil(w / rippleCore.RIPPLE.cellWidth), rows = Math.ceil(h / rippleCore.RIPPLE.cellHeight);
      const cv = layer.querySelector('.cp-runes') || doc.createElement('canvas');
      cv.className = 'cp-runes';
      if (!cv.isConnected) layer.append(cv);
      cv.width = w; cv.height = h;
      waves = rippleCore.createWaveField(cols,rows);
      if (glyphs) glyphs.resize(cols,rows,waves,1);
      else glyphs = rippleCore.createGlyphField(cv,cols,rows,waves,{});
      gridKey = w + '/' + h;
    } else if (!field && glyphs) {
      glyphs.dispose();
      lastGlyph=0;
      glyphs = gridKey = waves = pointer = null;
      layer.querySelector('.cp-runes')?.remove();
    }
    glyphs?.invalidate();
    syncDrift();
    wake();
  }

  // Input must not start a WebGL burst. Only defer decorative work. Native
  // events, IME composition, scroll position and the caret stay synchronous.
  function suspendPaint() {
    if (frameId && !last) needsPaint=true;
    cancelAnimationFrame(frameId); frameId=0; wakeUntil=0;
    rim?.cancelPendingRaf();
    glass.suspend();
  }
  function hold(ms) {
    holdUntil=Math.max(holdUntil,performance.now()+ms);
    if (idleTimer) return;
    suspendPaint();
    idleTimer=setTimeout(resume,ms);
  }
  function keepPetActive(){
    if(!preferences.continuousMotion || !config.mascot.enabled || away || sleeping || doc.hidden)return;
    const now=performance.now();
    if(now-lastPetActivity<1000 || !doc.hasFocus())return;
    lastPetActivity=now;
    mascot.notify('activity');
  }
  function syncMotion(){
    const hold=!preferences.continuousMotion;
    // Another window can change the preference mid-composition. The old
    // non-priority path only waits for a brief input, never compositionend.
    if(hold && !config.inputPriority && composing)clearTyping();
    paper.activity(hold && typing,hold && scrolled);
    if(composer)setAttr(composer,'data-cp-scrolling',hold && inChat?'':null);
    mascot.scrollHold(hold && scrolled && config.adaptiveFps);
    if(disposed || sleeping || !config.enabled)return;
    syncRest();
    syncDrift();
    if(motionHeld())suspendPaint();
    else {
      if(scrolled || typing)keepPetActive();
      glass.flush();
      resume();
    }
  }
  function endScroll(){
    if(!scrolled)return;
    settle.cancel();
    // A cached pane can scroll after being hidden. Retire its known stale
    // canvas before the first resumed paint, without another visibility read.
    for(const [panel,side] of sides){
      if(side.visible===false)dropSide(panel);
      else side.controls.scrollHold(false);
    }
    scrolled=false;
    scrollingList=false;
    // A plain scroll never changes turn identity. Check it once only when
    // virtualization bypassed the normal structural checks during the hold.
    if(timelineChanged){
      timelineChanged=false;
      controls.turnChanged();
    }
    if(inChat){
      inChat=false;
      rim?.invalidateGeometry();
    }
    controls.scrollHold(false);
    // A picker may have closed by unmounting its entire panel. Reconcile
    // structure even when its old open flag still suppresses painting.
    if(pendingScan && pickerOpen)scheduleScan();
    syncMotion();
  }
  function resume() {
    clearTimeout(idleTimer); idleTimer=0;
    if(disposed) return;
    const remaining=holdUntil-performance.now();
    if(remaining>1){idleTimer=setTimeout(resume,remaining);return;}
    if(paused()) return;
    if(!scrolled){
      if(pendingScan) scheduleScan();
      else if(rimDirty) syncRim();
    }
    if(needsPaint) wake();
  }
  function beginScroll(chat,hover=false){
    const changed=!scrolled || (chat && !inChat) || (!hover && !scrollingList);
    if(!hover)scrollingList=true;
    if(!scrolled) {
      scrolled=true;
      controls.scrollHold(true);
      for(const side of sides.values())side.controls.scrollHold(true);
    }
    if(chat)inChat=true;
    if(changed)syncMotion();
    else keepPetActive();
    settle.extend();
  }
  function scroll(ev) {
    // Defer virtualized rows even in lightweight mode. The video engine
    // independently honors freezeOnScroll and the continuous-motion switch.
    if(!config.enabled || disposed || sleeping || doc.hidden)return;
    const node=ev.target;
    if(!node?.nodeType || (node.nodeType===1 && inactiveSurface(node)))return;
    if(ev.type==='wheel' && (ev.ctrlKey || (!ev.deltaX && !ev.deltaY)))return;
    if(node.closest?.(menuSurface+',[role="dialog"]'))return;
    const panel=node.closest?.(scrollPanel);
    if(panel){
      if(panel.matches(sidebarSurface))return beginScroll(false);
      // Work can scroll its outer tab as well as the nested chat. Reuse the
      // last scan unless a shell mutation invalidated it mid-scroll.
      if(node.closest(inactiveSide))return;
      let side=sides.get(panel);
      if(!side)for(const child of sides.values())if(panel.contains(child.box)){side=child;break;}
      if(side && (side.visible ??= side.box.checkVisibility(sideVisibilityOptions)))return beginScroll(false);
      return;
    }
    if(!composer || !pane || composer.contains(node) ||
       (node!==doc && !pane.contains(node) && !node.contains?.(pane)))return;
    beginScroll(true);
  }
  function wake(duration = 0) {
    if (!layer || doc.hidden || disposed || config.performanceMode) return;
    if (paused() && !(away && !last)) {needsPaint=true;return;}
    needsPaint=false;
    if (moving() && doc.hasFocus() && (!resting || streaming)) wakeUntil = Math.max(wakeUntil, performance.now() + duration);
    if (!frameId) frameId = requestAnimationFrame(draw);
  }
  function draw(now) {
    frameId = 0;
    if (disposed || !layer || doc.hidden) return;
    const still = !moving() || !doc.hasFocus() || now >= wakeUntil;
    const dt = now - last;
    if (!still && dt < pacer.gap(now,'sky')) return wake();
    last = now;
    const dark = mode() === 'dark';
    const intensity = config.intensity / 100;
    const spectrumKey = spectrum();
    const complete = moving() ? Math.max(0, 1-(now-finishAt)/1250) : 0;
    const lift = streaming ? .16 : focused ? .12 : 0;
    sky?.draw(now, {
      dark, still, conv: !home, ambientIntensity: intensity, spectrum: spectrumKey,
      wpPalette: colors.colors, wpPaletteKey: colors.colors?.join(''),
      reach: (home ? .8 : .64) + lift, strength: (home ? .96 : .69) + lift,
      prism: .42 + lift, surge: finishAt ? complete*.58 : 0, speed: streaming ? 1.45 : .85,
    });
    if (glyphs) paintGlyphs(now,still && !canDrift());
    if (!still) wake();
  }
  function paintGlyphs(now,still){
    const dark=mode()==='dark',intensity=config.intensity/100;
    const dt=Math.min(.05,Math.max(0,now-lastGlyph)/1000);
    lastGlyph=now;
    waves.advance(still && waves.active() ? .05 : dt,12);
    const strength=still?0:Math.max(0,1-(now-lastPointer)/720);
    glyphs.draw(now, {
      dark, conv:!home, da:1, ink: dark ? [144,154,177] : [97,115,137],
      wave:dark ? [198,219,242] : [55,112,196], fontFamily:'Consolas, monospace',
      alphaScale:home ? .88 : .38, nebulaLiftScale:home ? 1 : .44,
      auraLiftScale:.8, prismStrength:intensity, ambientIntensity:intensity, spectrum:spectrum(),
      aura: pointer && strength ? { ...pointer, active:true, strength:strength*intensity, radius:198 } : null,
      auraPhase:now*.0006,
    },still);
  }
  let overNav=false, navY=0, navAt=0;
  function onPointer(ev) {
    if ((!fieldHost && !sides.size) || !config.enabled || sleeping || doc.hidden || ev.target.closest?.('#codex-prism-heatmap')) return;
    const press = ev.type === 'pointerdown';
    if(!press && ev.target.closest?.(sidebarSurface)){
      const now=performance.now(), distance=Math.abs(ev.clientY-navY);
      if(!overNav){
        rim?.onLeave();
        glass.resetLight();
        overNav=true;
      }else if(config.adaptiveFps && !ev.buttons && now-navAt<130 && distance>=24){
        beginScroll(false,true);
      }
      if(!navAt || now-navAt>=130 || distance>=24){
        navAt=now;navY=ev.clientY;
      }
      return;
    }
    overNav=false;navAt=0;
    const right=ev.target.closest?.(rightSurface);
    const side=right && sides.get(right);
    if(right && !side){
      if(!press){rim?.onLeave();glass.resetLight();}
      return;
    }
    if (!moving() || paused() || config.performanceMode) return;
    // A portal can sit directly over the editor. Skip backdrop hit testing
    // and painting while traversing its trigger, slider or menu items.
    if (!press) {
      if (ev.target.closest?.(menuTarget)) return;
      rim?.onPointerMove(ev,side?.box);
      glass.move(ev,side);
    }
    if (right || !fieldHost?.contains(ev.target) || ev.target.closest('button,input,textarea,[role="button"],[contenteditable="true"],a')) return;
    if (press && home) mascot.notify('ripple', { x: ev.clientX - composer.getBoundingClientRect().left });
    if (!glyphs) return;
    const now = performance.now();
    if (!press && now - lastPointer < 30) return;
    const r = layer.getBoundingClientRect();
    if(!r.width || !r.height)return;
    pointer = { x:(ev.clientX-r.left)*fieldWidth/r.width, y:(ev.clientY-r.top)*fieldHeight/r.height };
    lastPointer = now;
    if (press) waves.disturb(Math.floor(pointer.x/7), Math.floor(pointer.y/15));
    glyphs.invalidate();
    wake(press ? 2050 : 790);
  }
  function scan() {
    rescanId = 0;
    if (disposed || sleeping) return;
    const handoff=switching;
    switching=false;
    // Native activity text and tool state can change on every streamed update.
    // Reuse the active composer and geometry unless a layout scan also arrived.
    const reuse=taskOnly && (!pendingScan || scrolled) &&
      composer?.isConnected && pane?.contains(composer) && !inactiveSurface(composer) && !inSideChat(composer);
    taskOnly=false;
    if (reuse) return syncTask(true,scrolled ? tasks.refresh(composer,pane,historyWindow.last() || historyWindow.taskTurn) :
      tasks.read(composer,pane,historyWindow.taskTurn()));
    const candidates = config.enabled ? [...host.querySelectorAll(composerSel)] : [];
    const nextSides=new Map(),nextShells=new Set(),targets=new Set();
    const visible = candidates.filter(el => {
      if(el.hasAttribute(sideData) && ![...sides.values()].some(s=>s.box===el))clearSideClone(el);
      if (el.closest('[role="dialog"]') || inactiveSurface(el)) return false;
      const panel=el.closest(sideChatSurface);
      const tab=el.closest(tabSelector);
      // File previews and loading tabs can briefly retain a recycled editor.
      if(tab && (!panel || (tab.dataset.tabId && !tab.dataset.tabId.startsWith('sidechat:'))))return false;
      if(panel){
        for(let shell=el;shell && shell!==host && !shell.matches('main,[data-app-shell-main-surface],[data-app-shell-frame]');shell=shell.parentElement){
          nextShells.add(shell);
        }
        if(el.closest(inactiveSide) || !el.checkVisibility(sideVisibilityOptions))return false;
      }
      targets.add(el);
      const r = el.getBoundingClientRect();
      if(r.width<=90 || r.height<=10 || r.top>=innerHeight || r.bottom<=0 || r.right<=0 || r.left>=innerWidth ||
          !el.querySelector('.ProseMirror,[contenteditable="true"],textarea'))return false;
      if(!panel)return true;
      if(!nextSides.get(panel)?.contains(doc.activeElement))nextSides.set(panel,el);
      return false;
    });
    const next = visible.find(el => el.contains(doc.activeElement)) || visible.at(-1);
    // Only bridge a transient empty frame. A switch with a ready editor
    // commits immediately, including if the sidebar is still scrolling.
    if(handoff && !next && composer?.isConnected && inactiveSurface(composer)){
      rescanId=requestAnimationFrame(scan);
      return;
    }
    observeShells(nextShells);
    const main = next?.closest('[data-app-shell-main-surface],main') || next?.closest('[data-app-shell-main-pane]');
    const page=taskPage(next,main);
    const scope=main?.contains(page) ? page : main;
    const same = next && composer===next && historyScope===scope;
    const split=next?.closest('[data-app-shell-main-pane][data-app-shell-workspace-layout="split"]');
    const field=split && main?.contains(split) && split.clientWidth && split.clientHeight ? split : main;
    // A single main surface may retain many hidden conversations. Share the
    // visible page's tail and read native controls before replacing overlays.
    const historyChanged=historyWindow.sync(scope);
    const task=tasks.read(next,main,historyWindow.taskTurn());
    pendingScan=false;
    if(handoff || composer!==next)endScroll();
    if (composer !== next) {
      endTyping(); releaseRim(); composer=next; rimDirty=true;
      menus.delete(host);pickerOpen=!!menus.size;
    }
    if(historyChanged || historyScope!==scope)rimDirty=true;
    historyScope=scope;
    if (pane !== main) { releaseSky(); pane = main; }
    // The split can resize or move independently of the outer conversation.
    fieldHost=field;
    if(layer && layer.parentElement!==fieldHost)releaseSky();
    if(pane){targets.add(pane);targets.add(fieldHost);}
    if(split)targets.add(split);
    for (const el of observed) if (!targets.has(el)) { resize.unobserve(el); observed.delete(el); }
    for (const el of targets) if (!observed.has(el)) { observed.add(el); resize.observe(el); }
    home = !!composer && !composer.closest('[data-composer-placement="thread"],[data-thread-find-composer],[data-thread-scroll-footer]');
    heat?.place(home ? composer : null,pane);
    syncTask(same,task,nextSides);
  }
  function syncTask(same,task,nextSides) {
    const running=task.busy;
    const finished = same && streaming && !running;
    const start = same && !streaming && running;
    if (start || finished) readingClock.touch();
    streaming = running;
    focused = !!composer?.contains(doc.activeElement);
    feedback.apply(composer,pane,task,!!nextSides);
    if (nextSides) {
      controls.apply(composer);
      glass.apply(composer);
      syncSides(nextSides);
      syncRim();
      syncSky();
    }
    if (start) {
      glyphs?.triggerLiftoffBurst();
      wake(1420);
    } else if (finished && task.phase==='done') {
      finishAt = performance.now();
      wake(1320);
    }
    if (!moving()) for (const anim of active) anim.cancel();
  }
  function scheduleTask() { enqueueScan(true); }
  function scheduleScan() { enqueueScan(false); }
  function enqueueScan(partial,reconcile=true) {
    if (sleeping || disposed) return;
    // Existing task feedback can update during a scroll. A full layout
    // reconciliation still waits until the list settles.
    if (scrolled && composer?.isConnected) {
      if(reconcile)pendingScan=true;
      if(!partial)return;
    }
    if (!rescanId) {taskOnly=partial;rescanId=requestAnimationFrame(scan);}
    else if (!partial) taskOnly=false;
  }
  const observer = new MutationObserver(changes => {
    if (disposed || !config.enabled) return;
    portals.update(changes);
    // Cached tabs can commit visibility, scroll and editor changes separately.
    // Reconcile the final page once. Bypass the scroll hold for the handoff,
    // without disturbing independent, already mounted right-hand tabs.
    if(!switching && changes.some(c=>c.attributeName==='data-app-shell-active-page' && host.contains(c.target) && !c.target.closest(rightSurface))){
      switching=true;
      taskOnly=false;
      controls.turnChanged();
      historyWindow.dirty();
      if(!rescanId)rescanId=requestAnimationFrame(scan);
      dock?.schedulePosition();
    }
    if(switching && !sides.size)return;
    const details=needsTaskDetails();
    const added=details?watchWithDetails:watchFor, removed=details?removedWithDetails:removedMarkers;
    let count=0,selectionChanged=false,checkedRemoved=false;
    for (const change of changes) {
      const {target,attributeName:attr,addedNodes:add,removedNodes:drop}=change;
      if(attr==='role' || attr==='aria-modal' || attr==='data-state' || !host.contains(target))continue;
      if(target.id==='codex-prism-mascot-host')continue;
      if(switching && !target.closest(rightSurface))continue;
      // A simple text replacement cannot insert new controls. Dedicated
      // activity slots are observed separately by the task reader.
      if(!attr && add.length<=1 && drop.length<=1 && add[0]?.nodeType!==1 && drop[0]?.nodeType!==1)continue;
      if(!details && (attr==='data-tool-kind' || attr==='data-test-status' || attr==='data-changed-file-count'))continue;
      if(attr?.startsWith('data-app-action-sidebar-thread-')){
        if(attr==='data-app-action-sidebar-thread-selected' || target.matches(taskRow))selectionChanged=true;
        continue;
      }
      // A batch can recycle many turns. Test detached references once
      // against the final DOM, even if an earlier removal was unrelated.
      if(!checkedRemoved && drop.length){
        checkedRemoved=true;
        controls.checkView();
        if(tasks.lostControl)scheduleTask();
      }
      // The host keeps inactive pages and virtualized lists in the tree.
      // Never traverse them for foreground turn metrics or presentation.
      if(target.closest?.(sidebarSurface)){
        // React can replace the selected row in a single DOM operation.
        // Examine each replacement locally, never the full navigation tree.
        if(!attr && !selectionChanged)selectionChanged=hasSelection(add) || hasSelection(drop);
        continue;
      }
      if(target.closest?.(ownDecoration) ||
         (attr!=='data-app-shell-active-page' && target.closest?.('[data-app-shell-active-page="false"]')))continue;
      if(attr==='data-tab-id' || attr==='data-work-side-chat'){
        if(target.matches(tabSelector) || attr==='data-work-side-chat'){
          for(const [root,side] of sides)if(target===root || target.contains(root))side.controls.turnChanged();
          scheduleScan();
        }
        continue;
      }
      const sideRoot=target.closest?.(sideChatSurface);
      if(sideRoot){
        const side=sides.get(sideRoot);
        if(attr==='hidden' || attr==='inert' || attr==='aria-hidden' || attr==='data-app-shell-active-page' ||
          attr==='data-composer-placement'){
          if(side && inside(target,taskKeyNode))side.controls.turnChanged();
          if(target===sideRoot || (side && target.contains(side.box)) || inside(target,composerSel))scheduleScan();
        }else if(attr==='data-turn-id' || attr==='data-content-search-turn-key')side?.controls.turnChanged();
        else if(!attr){
          if(drop.length){
            side?.controls.checkView();
            if(side && (!side.box.isConnected || (side.light && !side.light.isConnected) ||
               (side.box.contains(target) && !side.box.querySelector('.ProseMirror,[contenteditable="true"],textarea'))))scheduleScan();
          }
          for(const node of add){
            if(node.nodeType!==1 || node.matches('canvas,'+ownDecoration+',.cp-glass-light'))continue;
            if(inside(node,composerSel) || (!side && target.closest?.(composerSel) && inside(node,'.ProseMirror,[contenteditable="true"],textarea')))scheduleScan();
            else if(side && !side.box.contains(node) && inside(node,taskKeyNode))side.controls.turnChanged();
          }
        }
        continue;
      }
      if(!attr && scrolled && composer?.isConnected && target.closest?.('[data-app-action-timeline-scroll]') &&
          !composer.contains(target) && !target.closest('[data-thread-scroll-footer]')){
        timelineChanged=pendingScan=rimDirty=true;
        if(config.longChat && !target.closest('[data-turn-transcript]'))historyWindow.dirty();
        if(tasks.affectsTask(change))scheduleTask();
        continue;
      }
      if(attr) {
        if(attr==='hidden' || attr==='inert' || attr==='aria-hidden'){
          if(target===host)continue;
          if(inside(target,taskKeyNode))controls.turnChanged();
          if(config.longChat && inside(target,'[data-turn-transcript]'))historyWindow.dirty();
          if((composer && target.contains(composer)) || inside(target,composerSel+','+sideChatSurface))scheduleScan();
          else if(inside(target,nativeTurn+','+taskApprovalNode+','+taskRequestMarkers+','+taskControls+',[data-turn-transcript]'))scheduleTask();
          continue;
        }
        if(attr==='data-content-search-turn-key' || attr==='data-turn-id')controls.turnChanged();
        if(attr==='data-app-shell-active-page' || attr==='data-composer-placement' ||
           attr==='data-composer-rail-placement' || attr==='data-app-shell-workspace-layout')scheduleScan();
        else if(attr!=='aria-label' || (details && tasks.active && target.closest('[data-turn-summary-slot],[data-turn-disclosure-button]')) ||
          (composer?.contains(target) && (target.matches(taskControls) || (tasks.active && target.matches('button')))))scheduleTask();
        continue;
      }
      if(composer && !composer.isConnected)scheduleScan();
      if(drop.length && sides.size)for(const [panel,side] of sides)if(!panel.isConnected || !side.box.isConnected)scheduleScan();
      const inComposer=composer?.contains(target);
      for(const node of drop){
        if(node.nodeType!==1 || node.matches(ownDecoration+',canvas'))continue;
        if(config.longChat && pane && !inComposer && !target.closest?.('[data-turn-transcript]') && inside(node,'[data-turn-transcript]')){
          historyWindow.dirty();scheduleScan();
        }
        if((inComposer && inside(node,taskControls)) || (tasks.active && inside(node,removed)))scheduleTask();
      }
      for(const el of add) {
        if(el.nodeType!==1 || el.matches('canvas,'+ownDecoration+',.cp-glass-light'))continue;
        if(el.matches(sideChatSurface)){scheduleScan();continue;}
        if(inside(el,added)) {
          if(!inComposer && inside(el,mainIdentity))controls.turnChanged();
          if(inside(el,titlebarSel))dock?.schedulePosition();
          if(config.longChat && inside(el,'[data-turn-transcript]'))historyWindow.dirty();
          if(inside(el,'[data-user-message-bubble]'))rimDirty=true;
          if(!inside(el,surfaces) || (scrolled && (inComposer || el.closest(taskRequestScope) || tasks.affectsTask(change))))scheduleTask();
          else scheduleScan();
        }
        if(moving() && !config.reduceCodexMotion && !paused() && streaming && count<4 && el.matches(liveBlock) && pane?.contains(el) &&
            !el.closest('[data-app-shell-active-page="false"]')) {
          animate(el,[{opacity:.35,translate:'0 3px'},{opacity:1,translate:'0 0'}],
            {duration:motion()==='ultra'?300:190,delay:count++*22,easing:'cubic-bezier(.22,1,.36,1)'});
          wake(480);
        }
      }
    }
    // A single observer delivery has one final selection, regardless of
    // how many rows were recycled. A sidebar change alone cannot move the
    // editor. An independently scheduled layout scan still takes priority.
    if(selectionChanged){
      controls.turnChanged();
      if(tasks.active)enqueueScan(true,false);
    }
    if(selectionChanged || switching)for(const side of sides.values())side.controls.mainChanged();
  });
  function hasSelection(nodes){
    for(const node of nodes)if(node.nodeType===1 && inside(node,taskRow))return true;
    return false;
  }
  let observedRoot=null;
  function observe(enabled){
    const overlays=enabled && (config.mascot.enabled || config.taskIsland);
    const root=overlays ? doc.body : enabled ? host : null;
    if(observedRoot===root)return;
    observedRoot=root;
    observer.disconnect();
    portals.apply(overlays);
    if(!root)return;
    historyWindow.dirty();
    if(overlays)observer.observe(doc.body,{childList:true,subtree:true,attributeFilter:portals.fields});
    observer.observe(host, {childList:true,subtree:true,attributes:true,
    attributeFilter:['data-app-shell-active-page','aria-label','hidden','aria-hidden','inert','data-composer-placement','data-composer-rail-placement',
      'data-app-shell-workspace-layout','data-tab-id','data-work-side-chat',
      'data-stop-response','data-turn-status','data-final-response','data-turn-error',
      'data-response-error','data-tool-kind','data-test-status','data-changed-file-count','data-talvt-turn-state',
      'data-codex-approval-surface','data-approval-pending','data-approval-request','data-approval-prompt',
      'data-request-input-submit','data-composer-request-card','data-question-open',
      'data-content-search-turn-key','data-turn-id','data-app-action-sidebar-thread-selected',
      'data-app-action-sidebar-thread-id','data-app-action-sidebar-thread-host-id']});
  }
  listen(doc,'pointermove',onPointer,{passive:true});
  listen(doc,'pointerdown', ev => {
    if(scrolled && (ev.target.closest?.(sidebarSurface) || composer?.contains(ev.target))){
      endScroll();resume();
    }
    if(ev.target.closest?.(menuTarget)) { hold(260);return; }
    onPointer(ev);
    const button = ev.target.closest('button');
    if (motion() === 'ultra' && button && composer?.contains(button)) {
      animate(button,[{scale:1},{scale:.93},{scale:1}],{duration:280, easing:'ease-out'});
    }
  }, {passive:true});
  for (const event of ['focusin','focusout']) listen(doc,event,ev => {
    if (event==='focusin' && ev.target.closest?.(menuSurface)) hold(180);
    if (composer?.contains(ev.target)) focused=event==='focusin';
    else if (ev.target.closest?.(composerSel) && !inSideChat(ev.target)) scheduleScan();
  });
  function clearTyping() {
    clearTimeout(typeTimer); typeTimer=0;
    composing=typing=false;
  }
  function endTyping() {
    if (!typing) return;
    clearTyping();
    syncMotion();
  }
  function prioritize(ev) {
    if (!composer?.contains(ev.target)) return;
    if (!ev.target.closest?.(editorSel)) return;
    const track=config.inputPriority || preferences.continuousMotion;
    if (!track && ev.type!=='input') return;
    if (ev.type==='compositionstart') composing=true;
    if (ev.type==='compositionend') composing=false;
    if (!typing) {
      typing=true;
      syncMotion();
    } else if(composing)keepPetActive();
    clearTimeout(typeTimer);
    // Bound orphaned IME activity even if compositionend and blur go missing.
    typeTimer=setTimeout(endTyping,!track ? 180 : composing ? 60000 : 300);
  }
  for (const name of ['beforeinput','input','compositionstart','compositionupdate','compositionend'])
    listen(doc,name,prioritize,{capture:true,passive:true});
  listen(doc,'focusout',ev=>{ if (typing && composer?.contains(ev.target)) endTyping(); });
  listen(win,'blur',endTyping);
  for(const type of ['wheel','scroll'])listen(win,type,scroll,{capture:true,passive:true});
  listen(win,'resize',scheduleScan);
  listen(win,'blur',focusBudget);
  listen(win,'focus',()=>{focusBudget();scheduleScan();});
  function release() {
    cancelAnimationFrame(rescanId);rescanId=0;
    endTyping(); clearTimeout(idleTimer);idleTimer=holdUntil=0;endScroll();
    resize.disconnect();observed.clear();observe(false);
    sideVisibility.disconnect();shells.clear();
    for(const anim of active)anim.cancel();
    if(sleeping && !disposed)feedback.suspend();else feedback.clear();
    for(const panel of sides.keys())dropSide(panel);
    host?.querySelectorAll('['+sideData+']').forEach(clearSideClone);
    menus.clear();
    controls.destroy();tasks.destroy();glass.destroy();
    heat?.place(null,null);
    historyWindow.clear();releaseRim();releaseSky();
    composer=fieldHost=historyScope=pane=null;streaming=pickerOpen=pendingScan=switching=false;finishAt=0;
  }
  function refresh() {
    readingClock.apply();
    if (!config.enabled || (!config.inputPriority && !preferences.continuousMotion)) endTyping();
    if (scrolled)mascot.scrollHold(!preferences.continuousMotion && config.adaptiveFps);
    focusBudget();
    const hidden=config.enabled && config.deepSleep && doc.hidden;
    if(hidden) {
      if(!sleeping){
        sleeping=true;
        release();mascot.suspend();caret.destroy();
      }
      return;
    }
    if(sleeping){sleeping=false;caret.apply();}
    observe(config.enabled);
    cancelAnimationFrame(rescanId);taskOnly=false;pacer.reset();rimDirty=true;scan();
  }
  listen(doc,'visibilitychange',()=>{
    focusBudget();
    if(sleeping || config.deepSleep)refresh();
    else if(doc.hidden){stopDrift();cancelAnimationFrame(frameId);frameId=wakeUntil=0;feedback.suspend();}
    else {syncDrift();scheduleScan();}
  });
  return {
    apply:refresh, syncMotion, syncDrift, preview:feedback.preview,
    syncControls(){
      if(sleeping || disposed)return;
      controls.apply(composer);
      for(const side of sides.values())side.controls.apply(side.box);
    },
    tintChanged() { rim?.refreshWpSpec(); sky?.invalidate(); glyphs?.invalidate(); wake(280); },
    destroy(){ readingClock.stop(); release(); },
  };
}
