/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · modified for macOS 2026-12-17
 * Bind the upstream horizon, ripple field and pointer optics to visible Codex
 * surfaces. Never replace transcript nodes or animate historical turns. */
function mountConversation() {
  let pane, composer, rim, layer, sky, glyphs, waves, gridKey;
  let streaming = false, home = false, focused = false;
  let rescanId = 0, frameId = 0, last = 0, wakeUntil = 0, finishAt = 0;
  let pointer = null, lastPointer = 0, skyKey = '';
  let driftTimer=0, driftFrame=0, lastGlyph=0, scrollingList=false;
  let holdUntil = 0, idleTimer = 0, scrolled = false, inChat = false, pickerOpen = false;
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
  const glass = mountLiquidGlass(pacer,motionHeld);
  const feedback=mountTaskFeedback();
  const historyWindow=mountHistoryWindow(()=>{
    if(!rim || sleeping || disposed)return;
    rimDirty=true;
    if(!scrolled && !paused())syncRim();
  });
  const controls = mountComposerControls(open => { pickerOpen = open; hold(180); });
  const tasks = mountTaskSignals(scheduleTask);
  const liveBlock = '[data-live-response-surface] :is(p,li,pre,h1,h2,h3), [data-response-update-host]';
  const watchFor = composerSel + ', ' + titlebarSel + ', [data-user-message-bubble], [data-app-shell-main-surface], [data-live-response-surface], ' + taskMarkers;
  const turnSignals=[taskDone,taskError,taskStop,taskDetails,nativeTurn].join(',');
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
    if (composer) {
      composer.removeAttribute('data-codex-prism-prism-box');
      for (const key of ['--ag-px','--ag-py']) composer.style.removeProperty(key);
    }
  }
  function syncRim() {
    if (!composer || !moving() || config.performanceMode || !config.intensity) {rimDirty=false;return releaseRim();}
    if (rim && !rimDirty) return;
    if (paused()) {rimDirty=true;return;}
    rimDirty=false;
    if (!rim) {
      setAttr(composer, 'data-codex-prism-prism-box', 1);
      rim = rimCore.createPrismRimCanvasController({
        isDestroyed: () => disposed, isDarkTheme: () => mode() === 'dark',
        motionReduced: () => !moving(), isSuspended:paused, getMinFrameGapMs:pacer.gap,
        getBubbles:()=>historyWindow.bubbles() ?? [...(pane?.querySelectorAll('[data-user-message-bubble]')||[])].filter(el=>!inSideChat(el)),
        getActiveBox:()=>historyWindow.last()?composer:null,
        getAmbientIntensity: () => config.intensity / 100, getAccentTone: spectrum,
        canMountRealCanvas: el => el === composer || el.hasAttribute('data-user-message-bubble'),
        setAttrIfChanged: setAttr, runGuardedMut: fn => fn(), onComposerRimUpdate: mascot.light,
      });
    }
    rim.rescanNow();
    rim.mountNewBoxes();
  }
  // The home field keeps a slow clock of its own. Typing and sidebar
  // traversal may cancel the full scene without cancelling the next glyph.
  function canDrift(){
    return home && glyphs && glyphs.mode!=='none' && !disposed && !sleeping && !doc.hidden &&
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
    const delay=glyphs.mode==='2d'?200:resting?160:100;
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
    if (!pane || !config.enabled || config.intensity === 0 || (!config.ambientGlow && !field)) return releaseSky();
    if (!layer) {
      layer = doc.createElement('div');
      layer.className = 'cp-atmosphere';
      layer.setAttribute('aria-hidden','true');
      pane.prepend(layer);
    }
    setAttr(layer,'data-home',+home);
    if (config.performanceMode) return;
    const w = pane.clientWidth, h = pane.clientHeight;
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
    scrolled=false;
    scrollingList=false;
    if(inChat){
      inChat=false;
      rim?.invalidateGeometry();
    }
    controls.scrollHold(false);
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
    }
    if(chat)inChat=true;
    if(changed)syncMotion();
    else keepPetActive();
    settle.extend();
  }
  function scroll(ev) {
    if(!config.enabled || disposed || sleeping || doc.hidden ||
       (config.performanceMode && !config.freezeOnScroll && !preferences.continuousMotion))return;
    const node=ev.target;
    if(!node?.nodeType)return;
    if(ev.type==='wheel' && (ev.ctrlKey || (!ev.deltaX && !ev.deltaY)))return;
    if(node.closest?.(menuSurface+',[role="dialog"]'))return;
    if(node.closest?.(sidebarSurface) || inSideChat(node))return beginScroll(false);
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
    if (!pane || !config.enabled || sleeping || doc.hidden) return;
    const press = ev.type === 'pointerdown';
    if(!press && ev.target.closest?.(sidebarSurface)){
      const now=performance.now(), distance=Math.abs(ev.clientY-navY);
      if(!overNav){
        rim?.onPointerMove(ev);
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
    if (!moving() || paused() || config.performanceMode) return;
    // A portal can sit directly over the editor. Skip backdrop hit testing
    // and painting while traversing its trigger, slider or menu items.
    if (!press) {
      if (ev.target.closest?.(menuTarget)) return;
      rim?.onPointerMove(ev);
      glass.move(ev);
    }
    if (!pane.contains(ev.target) || inSideChat(ev.target) || ev.target.closest('button,input,textarea,[role="button"],[contenteditable="true"],a')) return;
    if (press && home) mascot.notify('ripple', { x: ev.clientX - composer.getBoundingClientRect().left });
    if (!glyphs) return;
    const now = performance.now();
    if (!press && now - lastPointer < 30) return;
    const r = pane.getBoundingClientRect();
    pointer = { x: ev.clientX-r.left,y:ev.clientY-r.top };
    lastPointer = now;
    if (press) waves.disturb(Math.floor(pointer.x/7), Math.floor(pointer.y/15));
    glyphs.invalidate();
    wake(press ? 2050 : 790);
  }
  function scan() {
    rescanId = 0;
    if (disposed || sleeping) return;
    // Native activity text and tool state can change on every streamed update.
    // Reuse the active composer and geometry unless a layout scan also arrived.
    const reuse=taskOnly && (!pendingScan || (scrolled && preferences.continuousMotion)) &&
      composer?.isConnected && pane?.contains(composer) && !inactiveSurface(composer) && !inSideChat(composer);
    taskOnly=false;
    if (reuse) return syncTask(true,false);
    const candidates = config.enabled ? [...host.querySelectorAll(composerSel)].filter(el=>!inSideChat(el)) : [];
    const visible = candidates.filter(el => {
      if (el.closest('[role="dialog"]') || inactiveSurface(el)) return false;
      const r = el.getBoundingClientRect();
      return r.width > 90 && r.height > 10 && r.top < innerHeight && r.bottom > 0 && el.querySelector('.ProseMirror,[contenteditable="true"],textarea');
    });
    const next = visible.find(el => el.contains(doc.activeElement)) || visible.at(-1);
    const main = next?.closest('[data-app-shell-main-surface],main') || next?.closest('[data-app-shell-main-pane]');
    const same = next && composer === next;
    pendingScan=false;
    if (composer !== next) { endTyping(); endScroll(); releaseRim(); composer = next; rimDirty=true;pickerOpen=false; }
    if (pane !== main) { releaseSky(); pane = main; }
    const targets = new Set([...candidates, ...(pane ? [pane] : [])]);
    for (const el of observed) if (!targets.has(el)) { resize.unobserve(el); observed.delete(el); }
    for (const el of targets) if (!observed.has(el)) { observed.add(el); resize.observe(el); }
    home = !!composer && !composer.closest('[data-composer-placement="thread"],[data-thread-find-composer],[data-thread-scroll-footer]');
    if(historyWindow.sync(pane)) rimDirty=true;
    syncTask(same,true);
  }
  function syncTask(same,layout) {
    const task=tasks.read(composer,pane,historyWindow.taskTurn());
    const running=task.busy;
    const finished = same && streaming && !running;
    const start = same && !streaming && running;
    if (start || finished) readingClock.touch();
    streaming = running;
    focused = !!composer?.contains(doc.activeElement);
    feedback.apply(composer,pane,task);
    if (layout) {
      controls.apply(composer);
      glass.apply(composer);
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
  function enqueueScan(partial) {
    if (sleeping || disposed) return;
    // Existing task feedback can update during a scroll. A full layout
    // reconciliation still waits until the list settles.
    if (scrolled && composer?.isConnected && !(partial && preferences.continuousMotion)) {pendingScan=true;return;}
    if (!rescanId) {taskOnly=partial;rescanId=requestAnimationFrame(scan);}
    else if (!partial) taskOnly=false;
  }
  const observer = new MutationObserver(changes => {
    if (disposed || !config.enabled) return;
    let count = 0;
    for (const change of changes) {
      // Virtualized navigation rows never contain a conversation surface.
      if (change.target.closest?.(sidebarSurface) || inSideChat(change.target)) continue;
      // One reconciliation after a burst of recycled turns. Don't walk each
      // newly added subtree for markers that cannot be painted mid-scroll.
      if(scrolled && change.type==='childList' && composer?.isConnected &&
          change.target.closest?.('[data-app-action-timeline-scroll]') &&
          !composer.contains(change.target) && !change.target.closest('[data-thread-scroll-footer]')){
        pendingScan=rimDirty=true;
        const turn=change.target.closest('[data-turn-transcript]');
        if(config.longChat && !turn)historyWindow.dirty();
        if(preferences.continuousMotion){
          const current=tasks.turn;
          // Only inspect direct markers. Recycled rows can contain many
          // thousands of descendants, most of them unrelated to this task.
          if(current && !current.isConnected)scheduleTask();
          else if(!turn || turn===current){
            const selector=turn ? turnSignals : '[data-talvt-turn-state="in_progress"]';
            for(const node of change.addedNodes){
              if(node.nodeType===1 && node.matches(selector)){scheduleTask();break;}
            }
          }
        }
        continue;
      }
      if (change.type === 'attributes') {
        if(change.attributeName==='data-app-shell-active-page'){
          endScroll();
          historyWindow.dirty();
          dock?.schedulePosition();
        }
        if (change.attributeName==='data-app-shell-active-page' || change.attributeName==='data-composer-placement') scheduleScan();
        else if (change.attributeName !== 'aria-label' || (streaming && change.target.closest('[data-turn-summary-slot],[data-turn-disclosure-button]')) || (composer?.contains(change.target) &&
            (change.target.matches(stopControl) || (streaming && change.target.matches('button'))))) scheduleTask();
        continue;
      }
      if(config.longChat && pane && change.removedNodes.length && !change.target.closest?.('[data-turn-transcript],'+composerSel)) {
        for(const node of change.removedNodes) if(node.nodeType===1 &&
            (node.hasAttribute('data-turn-transcript') || node.querySelector('[data-turn-transcript]'))) {
          historyWindow.dirty();scheduleScan();break;
        }
      }
      if(streaming && (change.target.closest?.('[data-activity-text-slot]') ||
        (change.removedNodes.length && [...change.removedNodes].some(n=>n.nodeType===1 && n.matches(taskDetails)))))scheduleTask();
      const liveControls=scrolled && preferences.continuousMotion && composer?.contains(change.target);
      if (composer && !composer.isConnected) scheduleScan();
      else if (change.removedNodes.length && composer?.contains(change.target) &&
          [...change.removedNodes].some(node=>node.nodeType===1 && (node.matches(stopControl+','+taskApproval) || node.querySelector(stopControl+','+taskApproval)))){
        if(liveControls)scheduleTask();
        scheduleScan();
      }
      for (const el of change.addedNodes) {
        if (el.nodeType !== 1 || el.matches('canvas,.cp-smooth-caret,.cp-atmosphere,#codex-prism-mascot-host') || el.closest('#codex-prism-mascot-host') || el.matches(sideChatSurface)) continue;
        if (el.matches(watchFor) || el.querySelector(watchFor)) {
          if (el.matches(titlebarSel) || el.querySelector(titlebarSel)) dock?.schedulePosition();
          if(config.longChat && (el.hasAttribute('data-turn-transcript') || el.querySelector('[data-turn-transcript]')))historyWindow.dirty();
          if(el.matches('[data-user-message-bubble]') || el.querySelector('[data-user-message-bubble]')) rimDirty=true;
          if(liveControls && (el.matches(stopControl+','+taskApproval) || el.querySelector(stopControl+','+taskApproval)))scheduleTask();
          scheduleScan();
        }
        if (moving() && !config.reduceCodexMotion && !paused() && streaming && count < 4 && el.matches(liveBlock) && pane?.contains(el) && !el.closest('[data-app-shell-active-page="false"]')) {
          animate(el,[{opacity:.35,translate:'0 3px'},{opacity:1,translate:'0 0'}],
            { duration:motion()==='ultra'?300:190, delay:count++ * 22, easing:'cubic-bezier(.22,1,.36,1)' });
          wake(480);
        }
      }
    }
  });
  const observe=()=>observer.observe(host, {childList:true,subtree:true,attributes:true,
    attributeFilter:['data-app-shell-active-page','aria-label','data-composer-placement','data-stop-response','data-turn-status',
      'data-final-response','data-turn-error','data-response-error','data-tool-kind','data-test-status','data-changed-file-count',
      'data-talvt-turn-state','data-codex-approval-surface','data-approval-pending','data-approval-request','data-approval-prompt']});
  observe();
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
    resize.disconnect();observed.clear();observer.disconnect();
    for(const anim of active)anim.cancel();
    if(sleeping && !disposed)feedback.suspend();else feedback.clear();
    controls.destroy();tasks.destroy();glass.destroy();
    historyWindow.clear();releaseRim();releaseSky();
    composer=pane=null;streaming=pickerOpen=pendingScan=false;finishAt=0;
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
        release();mascot.destroy();caret.destroy();
      }
      return;
    }
    if(sleeping){sleeping=false;observe();caret.apply();}
    cancelAnimationFrame(rescanId);taskOnly=false;pacer.reset();rimDirty=true;scan();
  }
  listen(doc,'visibilitychange',()=>{
    focusBudget();
    if(sleeping || config.deepSleep)refresh();
    else if(doc.hidden){stopDrift();cancelAnimationFrame(frameId);frameId=wakeUntil=0;feedback.suspend();}
    else {syncDrift();scheduleScan();}
  });
  return {
    apply:refresh, syncMotion, preview:feedback.preview,
    tintChanged() { rim?.refreshWpSpec(); sky?.invalidate(); glyphs?.invalidate(); wake(280); },
    destroy(){ readingClock.stop(); release(); },
  };
}
