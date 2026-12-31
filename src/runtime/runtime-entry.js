/* Codex Prism R10 · Modified 2026-12-31 · GPL-3.0-only · See NOTICE */
/* Codex Prism R8 · Modified 2026-12-28 · GPL-3.0-only · See NOTICE */
/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Renderer coordinator · Codex Prism · GPL-3.0-only · 2026-12-14 */
let config = initial, disposed = false, dock, effects, mascot, caret, paper, colors, heat, locator, styleEl;
let thumbs = Object.create(null);
const lifetime = new AbortController();
const reducedQuery = win.matchMedia('(prefers-reduced-motion: reduce)');
const darkQuery = win.matchMedia('(prefers-color-scheme: dark)');
const listen = (target, event, fn, options = {}) =>
  target?.addEventListener(event, fn, { ...options, signal: lifetime.signal });
const setAttr = (el, name, val) => {
  if (val == null) el.removeAttribute(name);
  else if (el.getAttribute(name) !== String(val)) el.setAttribute(name, String(val));
};
// Resolve the host once per change, not on every frame of a glint or ripple.
// Native colors always come from the actual host, including after restoring
// a config with a pinned mode and an inherited palette. Never edit data-theme.
let activeMode, activePalette;
function syncTheme() {
  const root=de.dataset.theme;
  const host=root==='dark' || root==='light' ? root : darkQuery.matches ? 'dark' : 'light';
  const chosen=config.themeMode==='auto' ? host : config.themeMode;
  const skin=chosen==='dark' ? config.darkPalette : config.lightPreset;
  const next=skin==='host' ? host : chosen;
  if(activeMode===next && activePalette===skin)return false;
  activeMode=next;activePalette=skin;
  return true;
}
const mode = () => activeMode;
const palette = () => activePalette;
const spectrum = () => config.accent !== 'follow' ? config.accent :
  ['warm', 'alabaster'].includes(palette()) ? 'warm' : 'default';
const motion = () => config.enabled && !reducedQuery.matches && de.dataset.reducedMotion !== 'true' ? config.motionLevel : 'off';
const moving = () => ['smooth', 'ultra'].includes(motion());
const text = (zh, en) => (config.language === 'auto' ? de.lang || navigator.language : config.language).startsWith('zh') ? zh : en;
const composerSel = '[data-composer-surface-variant]';
const titlebarSel = 'header[data-app-shell-titlebar="true"]';
// Both the caret and the rim follow sidebar width changes, including 26.1212.
const layoutSel = '[data-app-shell-main-pane],[data-app-shell-left-panel-appearance],[data-app-shell-workspace-row] > aside:has([data-sidebar-navigation-root])';
const editorSel = composerSel + ' :is(.ProseMirror, [contenteditable="true"], textarea)';
const styleVar = (name, value) => {
  const key='--codex-prism-'+name;
  if(de.style.getPropertyValue(key)!==String(value))de.style.setProperty(key,value);
};

function sendHost(payload) {
  if (disposed || typeof win.__codexPrismHostCall !== 'function') return false;
  win.__codexPrismHostCall(JSON.stringify(payload));
  return true;
}

// A signed UI can run on the unmodified 0.2.0 daemon. It only understands
// the old, combined winter flag. Keep that flag intact for offline rollback.
// This key contains appearance choices only, never host state or media.
function viewPreferences() {
  const key='codex-prism:view-v1';
  // A local preference so an already-running, older daemon can use this UI.
  // Never send unknown keys in a host patch or persist anything on startup.
  const readingKey='codex-prism:reading-v1';
  const sideKey='codex-prism:side-chat-v1';
  // Independent of the two host video preferences, including on rollback.
  const motionKey='codex-prism:continuous-motion-v1';
  // Keep the switches independent so concurrent changes in two windows
  // cannot overwrite each other. An absent key always gives R6 behaviour.
  const features={
    hideLocate:'codex-prism:hide-locate-v1',
    hideNativeRing:'codex-prism:hide-native-ring-v1',
    portraitFit:'codex-prism:portrait-fit-v1',
    threadDrift:'codex-prism:thread-drift-v1',
  };
  function readFeature(name) {
    try { return win.localStorage.getItem(features[name])==='on'; }
    catch { return false; }
  }
  const choices=Object.fromEntries(Object.keys(features).map(k=>[k,readFeature(k)]));
  function feature(name,value,persist=true) {
    if(disposed || !Object.hasOwn(features,name))return;
    const next=!!value;
    if(persist)try {
      if(next)win.localStorage.setItem(features[name],'on');
      else win.localStorage.removeItem(features[name]);
    } catch { dock?.toast(text('仅在当前窗口生效','This change applies to this window only.')); }
    if(choices[name]===next)return;
    choices[name]=next;
    if(name==='portraitFit')paper?.syncPortrait();
    if(name==='threadDrift')effects?.syncDrift();
    if(name==='hideNativeRing')effects?.syncControls();
    if(name==='hideLocate')locator?.apply();
    dock?.apply();
  }
  function readMotion() {
    try { return win.localStorage.getItem(motionKey)!=='off'; }
    catch { return true; }
  }
  let continuousMotion=readMotion();
  function setContinuousMotion(value,persist=true) {
    if(disposed)return;
    const changed=continuousMotion!==!!value;
    continuousMotion=!!value;
    if(persist)try {
      if(continuousMotion)win.localStorage.removeItem(motionKey);
      else win.localStorage.setItem(motionKey,'off');
    } catch { dock?.toast(text('仅在当前窗口生效','This change applies to this window only.')); }
    if(changed){
      effects?.syncMotion();
      dock?.apply();
    }
  }
  function readSide() {
    try { return win.localStorage.getItem(sideKey)!=='off'; }
    catch { return true; }
  }
  let sideChat=readSide();
  function sideBackground(value,persist=true) {
    if(disposed)return;
    sideChat=!!value;
    if(persist)try {
      if(sideChat)win.localStorage.removeItem(sideKey);
      else win.localStorage.setItem(sideKey,'off');
    } catch { dock?.toast(text('仅在当前窗口生效','This change applies to this window only.')); }
    setAttr(de,'data-codex-prism-side-chat',config.enabled && !sideChat ? 'off' : null);
    dock?.apply();
  }
  const readingValue=v=>v==='manual'||v==='strong' ? v : 'auto';
  function readContrast() {
    try { return readingValue(win.localStorage.getItem(readingKey)); }
    catch { return 'auto'; }
  }
  let reading=readContrast();
  function contrast(value,persist=true) {
    if(disposed)return;
    reading=readingValue(value);
    if(persist)try {
      if(reading==='auto')win.localStorage.removeItem(readingKey);
      else win.localStorage.setItem(readingKey,reading);
    } catch { dock?.toast(text('仅在当前窗口生效','This change applies to this window only.')); }
    setAttr(de,'data-codex-prism-reading',config.enabled ? reading : null);
    dock?.apply();
  }
  const legacy=!Object.hasOwn(initial.mascot,'winterPets');
  // Keep 0.2.x rollback independent of the 0.2.0 appearance migration.
  // Persist only display choices. Usage samples never leave the renderer.
  const usageKey='codex-prism:usage-v1';
  const switches=['contextCapsule','cacheHitRate','outputTps'];
  const usageKeys=[...switches,'cacheScope'];
  const oldUsage=!Object.hasOwn(initial,'cacheScope');
  const topKeys=['dotBackground','immersiveTitle','titleStyle'];
  const petKeys=['customTeam','lineup','winter','winterPets','snow'];
  const pick=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,obj[k]]));
  const select=cfg=>({...pick(cfg,topKeys),mascot:pick(cfg.mascot,petKeys)});
  const list=items=>Array.isArray(items) && items.length<=petKinds.length &&
    new Set(items).size===items.length && items.every(k=>petKinds.includes(k));
  function read() {
    try {
      const raw=win.localStorage.getItem(key);
      if(!raw || raw.length>1024)return null;
      const obj=JSON.parse(raw), pet=obj?.mascot;
      if(!pet || !['clear','mist','veil'].includes(obj.titleStyle) ||
        ![obj.dotBackground,obj.immersiveTitle,pet.customTeam,pet.winter,pet.snow].every(v=>typeof v==='boolean') ||
        !list(pet.lineup) || (pet.customTeam && !pet.lineup.length) ||
        !list(pet.winterPets) || (pet.winter && !pet.winterPets.length))return null;
      return select(obj);
    } catch { return null; }
  }
  function readSwitches() {
    try {
      const raw=win.localStorage.getItem(usageKey);
      if(!raw || raw.length>160)return null;
      const data=JSON.parse(raw);
      if(switches.every(k=>typeof data?.[k]==='boolean'))return {
        ...pick(data,switches),cacheScope:data.cacheScope==='request'?'request':'session'
      };
    } catch {}
    return null;
  }
  function clearSwitches(){
    pending=null;
    try { win.localStorage.removeItem(usageKey); } catch {}
  }
  let saved=read(), pending=readSwitches(), host=initial;
  const usage=()=>pending || {
    contextCapsule:host.contextCapsule!==false,cacheHitRate:host.cacheHitRate!==false,
    outputTps:host.outputTps!==false,cacheScope:host.cacheScope==='request'?'request':'session'
  };
  const merge=(cfg,view)=>({...cfg,...view,mascot:{...cfg.mascot,...view.mascot}});
  function receive(next) {
    host=next;
    next={...next,...usage()};
    if(saved)return merge(next,saved);
    if(!legacy)return next;
    return merge(next,{dotBackground:true,immersiveTitle:true,titleStyle:'veil',
      mascot:{customTeam:false,lineup:[],winterPets:petKinds,snow:next.mascot.winter}});
  }
  function clear() {
    saved=null;
    try { win.localStorage.removeItem(key); } catch {}
  }
  function reset() {
    if(sendHost({type:'resetConfig'})){
      clear();clearSwitches();dock.resetTrigger();
      viewTuning.reset();
      sideBackground(true);contrast('auto');setContinuousMotion(true);
      for(const name of Object.keys(features))feature(name,false);
      if(heat && (heat.prefs.enabled || heat.prefs.show || heat.prefs.range!=='365'))
        heat.change({enabled:false,show:false,range:'365'});
    }
    else dock.offline();
  }
  function save(patch) {
    if(oldUsage && usageKeys.some(k=>Object.hasOwn(patch,k))){
      pending=pick(config,usageKeys);
      try {win.localStorage.setItem(usageKey,JSON.stringify(pending));}
      catch {dock.toast(text('仅在当前窗口生效','Changes apply to this window only.'));}
      patch={...patch};
      for(const k of usageKeys)delete patch[k];
      if(!Object.keys(patch).length)return;
    }
    const migrate=!oldUsage && pending;
    if(migrate)patch={...patch,...pick(config,usageKeys)};
    if(!legacy){
      // After installing the full build, carry over the hot UI choices on
      // the first explicit save. No writes during startup or host sync.
      const out=saved ? merge(patch,select(config)) : patch;
      if(!sendHost({type:'patchConfig',patch:out}))return dock.offline();
      if(saved)clear();
      if(migrate)clearSwitches();
      return;
    }
    const out={...patch,mascot:{...patch.mascot}};
    let changed=false;
    for(const [obj,keys] of [[out,topKeys],[out.mascot,petKeys]]){
      for(const k of keys)if(Object.hasOwn(obj,k)){delete obj[k];changed=true;}
    }
    if(!Object.keys(out.mascot).length)delete out.mascot;
    if(changed){
      saved=select(config);
      try {win.localStorage.setItem(key,JSON.stringify(saved));}
      catch {dock.toast(text('本地存储不可用，本次调整仅在当前窗口生效','Storage unavailable. Changes apply to this window only.'));}
    }
    if(Object.keys(out).length && !sendHost({type:'patchConfig',patch:out}))dock.offline();
  }
  listen(win,'storage',event=>{
    if(disposed)return;
    if(event.storageArea){
      try { if(event.storageArea!==win.localStorage)return; } catch { return; }
    }
    // A sibling's clear() sends a single event with a null key. A full
    // install tracks removals only while migration is still pending.
    const all=event.key===null, removed=all || event.newValue===null;
    const syncUsage=(all || event.key===usageKey) && (oldUsage || (pending && removed));
    const syncView=(all || event.key===key) && (legacy || (saved && removed));
    for(const name of Object.keys(features)){
      if(all || event.key===features[name])feature(name,readFeature(name),false);
    }
    if(all || event.key===motionKey)setContinuousMotion(readMotion(),false);
    if(all || event.key===sideKey){
      const next=readSide();
      if(syncUsage || syncView)sideChat=next;
      else if(sideChat!==next)sideBackground(next,false);
    }
    if(all || event.key===readingKey){
      const next=readContrast();
      if(!syncUsage && !syncView){
        if(reading!==next)contrast(next,false);
        return;
      }
      reading=next;
    }
    if(syncUsage){
      pending=readSwitches();
      config={...config,...usage()};
    }
    if(syncView){
      saved=read();
      // Refresh only migrated settings. Keep edits made since the last sync.
      config=merge(config,select(receive(host)));
    }
    if((syncUsage || syncView) && dock)applyAll();
  });
  return {receive,save,reset,contrast,sideBackground,setContinuousMotion,feature,
    get hideLocate(){return choices.hideLocate;},
    get hideNativeRing(){return choices.hideNativeRing;},get portraitFit(){return choices.portraitFit;},
    get threadDrift(){return choices.threadDrift;},
    get continuousMotion(){return continuousMotion;},get reading(){return reading;},get sideChat(){return sideChat;}};
}
const preferences=viewPreferences();
config=preferences.receive(initial);
// A still-running pre-R8 daemon may re-read an unpacked checkout without
// knowing about the new modules. Keep its existing controls operational.
const viewTuning=typeof createViewTuning==='function' ? createViewTuning() :
  {values:{rimStrength:100,rimRange:100,rimLight:100},apply(){},reset(){}};
const tuning=viewTuning.values;

function patchConfig(patch, save = true) {
  if (disposed) return;
  config = { ...config, ...patch,
    wallpaper: { ...config.wallpaper, ...patch.wallpaper },
    mascot: { ...config.mascot, ...patch.mascot },
  };
  // During a drag, paint the changed value without rescanning the conversation,
  // reapplying caret effects or interrupting video. Commit normally on change.
  if (!save && patch.wallpaper && Object.keys(patch).length===1 &&
      paper.preview(patch.wallpaper)) return;
  applyAll(save);
  if (save) preferences.save(patch);
}

function applyAll(refreshDock = true) {
  if (disposed) return;
  syncTheme();
  syncUsagePreferences();
  const on = config.enabled;
  const attrs = {
    enabled: +on, palette: config.darkPalette, 'light-preset': config.lightPreset,
    theme: mode(), skin: palette(), reading: preferences.reading, accent: config.accent, motion: motion(),
    'perf-mode': config.performanceMode ? 'performance' : null,
    'reduce-codex-motion': config.reduceCodexMotion ? '1' : null,
    'dot-background':config.dotBackground?'1':null,
    'video-backdrop':config.wallpaper.enabled && !config.wallpaper.scene && config.wallpaper.kind==='video'?'1':null,
    'side-chat':preferences.sideChat?null:'off',
    'title-style':config.immersiveTitle?config.titleStyle:null,
    corners: config.cornerStyle, bubble: config.bubbleStyle, glow: +(config.ambientGlow && config.intensity > 0),
    ligatures: +config.codeLigatures, 'ui-font': +(config.uiFont !== 'default'),
    'code-font': +(config.codeFont !== 'default'),
  };
  for (const [k, v] of Object.entries(attrs)) setAttr(de, 'data-codex-prism-' + k, on || k === 'enabled' ? v : null);
  styleVar('ui-font', config.uiFont);
  styleVar('code-font', config.codeFont);
  styleVar('intensity', config.intensity / 100);
  styleVar('spring', moving() ? springLinear(motion() === 'ultra' ? 'default' : 'snappy').easing : 'ease-out');
  viewTuning.apply();
  paper.apply(config);
  colors.apply(paper.media);
  caret.apply();
  heat?.apply();
  effects.apply();
  locator?.apply();
  if (refreshDock) dock.apply();
}

function dispose() {
  if (disposed) return;
  disposed = true;
  lifetime.abort();
  for (const object of [locator, dock, effects, heat, mascot, caret, colors, paper]) {
    try { object?.destroy(); } catch (error) { console.warn('Prism cleanup', error.name); }
  }
  styleEl?.remove();
  // The host may preserve cloned, inactive pages across route transitions.
  clearUsageClones(doc);
  doc.querySelectorAll('#codex-prism-heatmap,.cp-usage,.cp-cache-details').forEach(el=>el.remove());
  const markers=['data-codex-prism-prism-box','data-codex-prism-prism-mirror','data-cp-stage-parent','data-cp-pet-clearance','data-cp-side-composer'];
  for (const el of doc.querySelectorAll(markers.map(a=>'['+a+']').join(','))) {
    for (const attr of markers) el.removeAttribute(attr);
  }
  for (const name of de?.getAttributeNames() || []) if (name.startsWith('data-codex-prism-')) de.removeAttribute(name);
  for (const name of [...(de?.style || [])]) if (name.startsWith('--codex-prism-')) de.style.removeProperty(name);
  for (const key of ['Version', 'Instance', 'StateRevision', 'Dispose', 'ApplyHostState', 'IncomingMedia', 'MediaError', 'UpdateState']) {
    delete win['__codexPrism' + key];
  }
}

function boot() {
  de = doc.documentElement;
  if (disposed || excluded() || !doc.getElementById('root')) return dispose();
  try {
    syncTheme();
    styleEl = doc.createElement('style');
    styleEl.id = 'codex-prism-styles';
    styleEl.textContent = STYLE_CSS;
    doc.head.append(styleEl);
    paper = mountWallpaperEngine({ doc, win });
    colors = mountWallpaperColors();
    caret = mountSmoothCaret();
    mascot = mountMascotCompanion();
    // A running R6 service launched from an unpacked git checkout can
    // see the new UI before a restart gives it the updated file manifest.
    if(typeof mountTokenCalendar==='function')heat=mountTokenCalendar();
    effects = mountConversation();
    dock = mountPrismDock();
    if(typeof mountLocate==='function')locator=mountLocate();
    // The host reasserts data-theme on unrelated appearance edits. A
    // duplicate notification must not remeasure the chat or rebuild a menu.
    const hostChanges = new MutationObserver(records => {
      if(excluded())return dispose();
      if(records.some(r=>r.attributeName!=='data-theme') || syncTheme())applyAll();
    });
    hostChanges.observe(de, { attributes: true, attributeFilter: ['data-theme', 'lang', 'data-codex-window-type', 'data-reduced-motion'] });
    const styleChanges = new MutationObserver(() => {
      if (!disposed && !styleEl.isConnected) doc.head.append(styleEl);
    });
    styleChanges.observe(doc.head, { childList: true });
    lifetime.signal.addEventListener('abort', () => { hostChanges.disconnect(); styleChanges.disconnect(); });
    listen(reducedQuery, 'change', applyAll);
    listen(darkQuery,'change',()=>{if(syncTheme())applyAll();});
    win.__codexPrismApplyHostState = (next, includesMedia) => {
      if (disposed || !next) return false;
      const { _revision, _thumbs, ...settings } = next;
      if (_thumbs) thumbs = _thumbs;
      config = preferences.receive(settings);
      win.__codexPrismStateRevision = String(_revision || '');
      if (includesMedia) {
        const parts = win.__codexPrismIncomingMedia;
        delete win.__codexPrismIncomingMedia;
        paper.setMedia(parts,config);
      }
      // Settle the import before rebuilding the dock. A new gallery or a
      // thumbnail refresh needs at most one render, even on other windows.
      applyAll(false);
      const wp = config.wallpaper;
      if (includesMedia && config.enabled && wp.enabled && !wp.scene &&
          wp.file && !paper.getPreviewUrl(wp.file)) {
        dock.mediaError(wp.file===catalogs.spectrum.file?'spectrum':'failed');
      } else dock.synced(includesMedia);
      dock.apply(!!_thumbs);
      return true;
    };
    win.__codexPrismMediaError = reason => dock.mediaError(reason);
    win.__codexPrismUpdateState = dock.updateState;
    applyAll();
    win.__codexPrismInstance = instance;
    win.__codexPrismVersion = VERSION;
    sendHost({ type: 'requestSync' });
  } catch (error) {
    dispose();
    throw error;
  }
}
win.__codexPrismDispose = dispose;
if (doc.readyState === 'loading') listen(doc, 'DOMContentLoaded', boot, { once: true });
else boot();
