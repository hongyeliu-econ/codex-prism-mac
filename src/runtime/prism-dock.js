/* Codex Prism R10 · Modified 2026-12-31 · GPL-3.0-only · See NOTICE */
/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
/* Codex Prism R8 · Modified 2026-12-28 · GPL-3.0-only · See NOTICE */
/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* macOS port · modified 2026-12-16 · GPL-3.0-only */
/* Codex Prism Dock · GPL-3.0-only · 2026-12-14
 * Port of the RMvdesi/obsidian-prism drawer, adapted to Codex window controls. */
// Only the opener moves. Keep the drawer and its titlebar inset in viewport
// coordinates, even while dragging with a pinned dock or a different zoom.
function movablePrismTrigger(host,opener,toggle,toast) {
  const key='codex-prism:trigger-position-v1';
  const unit=v=>Number.isFinite(v) && v>=0 && v<=1;
  const width=38, height=36;
  let saved=read(), bounds, gesture, frame=0, suppressClick=false;
  function read() {
    try {
      const raw=win.localStorage.getItem(key);
      if (!raw || raw.length>128) return null;
      const p=JSON.parse(raw);
      return unit(p?.x) && unit(p?.y) ? {x:p.x,y:p.y} : null;
    } catch { return null; }
  }
  function pixels(p) {
    const {xMax,yMax,left,right,below}=bounds;
    const y=Math.round(p.y*yMax);
    const x=Math.round(p.x*xMax);
    // The macOS stoplights have no DOM hit targets. Leave them clear.
    if (y<below) return {x:Math.min(right,Math.max(left,x)),y};
    return {x,y};
  }
  function position(x,y) {
    const {xMax,yMax}=bounds;
    const ratio=(v,max)=>max ? Math.min(1,Math.max(0,v/max)) : 0;
    return {x:ratio(x,xMax),y:ratio(y,yMax)};
  }
  function paint() {
    if (frame) cancelAnimationFrame(frame);
    frame=0;
    if (disposed) return;
    const p=gesture?.preview || saved;
    const {bar,anchor,home,xMax}=bounds;
    if (bar) setAttr(bar,'data-codex-prism-titlebar-anchor',anchor && !saved ? '' : null);
    setAttr(host,'data-trigger-float',p ? '1' : null);
    const point=p && pixels(p);
    host.style.right=(point ? xMax-point.x : home.right)+'px';
    host.style.top=(point ? point.y : home.top)+'px';
    host.style.height=(point ? height : home.height)+'px';
  }
  function layout(bar,anchor,home,cap,left) {
    const xMax=Math.max(0,innerWidth-width), yMax=Math.max(0,innerHeight-height);
    if (gesture && (xMax!==bounds.xMax || yMax!==bounds.yMax)) cancel();
    const right=Math.max(0,Math.min(xMax,Math.floor((cap?.right ?? innerWidth)-width)));
    bounds={bar,anchor,home,xMax,yMax,right,left:Math.min(right,Math.ceil(Math.max(0,cap?.left ?? left))),
      below:Math.ceil(cap?.bottom ?? Math.max(32,home.top+home.height))};
    paint();
  }
  function save(p) {
    saved=p;
    paint();
    try {
      if (p) win.localStorage.setItem(key,JSON.stringify(p));
      else win.localStorage.removeItem(key);
    } catch { toast(text('位置仅在当前窗口生效','Position saved for this window only.')); }
  }
  function finish(commit) {
    if (!gesture) return;
    const {id,preview}=gesture;
    gesture=null;
    cancelAnimationFrame(frame);
    setAttr(host,'data-trigger-moving',null);
    if (opener.hasPointerCapture(id)) opener.releasePointerCapture(id);
    if (commit && preview) save(preview);
    else paint();
  }
  function cancel() { if (gesture) {suppressClick=true;finish(false);} }
  function reset() { cancel();save(null); }
  function move(e) {
    if (!gesture || e.pointerId!==gesture.id) return;
    const dx=e.clientX-gesture.startX, dy=e.clientY-gesture.startY;
    if (!gesture.preview && dx*dx+dy*dy<25) return;
    suppressClick=true;
    gesture.preview=position(gesture.x+dx,gesture.y+dy);
    setAttr(host,'data-trigger-moving','1');
    if (!frame) frame=requestAnimationFrame(paint);
  }
  opener.onpointerdown=e=>{
    if (!e.isPrimary || e.button!==0 || e.ctrlKey || gesture) return;
    suppressClick=false;
    const r=host.getBoundingClientRect();
    opener.setPointerCapture(e.pointerId);
    gesture={id:e.pointerId,startX:e.clientX,startY:e.clientY,x:r.left,y:r.top+(r.height-height)/2};
    e.preventDefault();
  };
  opener.onpointermove=move;
  opener.onpointerup=e=>{ if (e.pointerId===gesture?.id) {move(e);finish(true);} };
  opener.onlostpointercapture=opener.onpointercancel=e=>{ if (e.pointerId===gesture?.id) cancel(); };
  opener.onclick=e=>{
    if (e.detail && (suppressClick || e.ctrlKey)) {e.preventDefault();e.stopPropagation();return;}
    toggle();
  };
  listen(win,'blur',cancel);
  listen(doc,'visibilitychange',()=>{ if (doc.hidden) cancel(); });
  listen(win,'storage',e=>{
    if (e.storageArea) {
      try { if (e.storageArea!==win.localStorage) return; } catch { return; }
    }
    if (e.key===null || e.key===key) {saved=read();if (!gesture) paint();}
  });
  function keydown(e) {
    if (gesture && e.key==='Escape') cancel();
    else {
      if (gesture || e.composedPath()[0]!==opener || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return false;
      const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
      if (e.key==='Home') reset();
      else if (Object.hasOwn(dirs,e.key)) {
        const [dx,dy]=dirs[e.key], step=e.shiftKey ? 10 : 1;
        const r=host.getBoundingClientRect();
        save(position(r.left+dx*step,r.top+(r.height-height)/2+dy*step));
      } else return false;
    }
    e.preventDefault();e.stopPropagation();
    return true;
  }
  return {layout,keydown,reset,cancel};
}

function mountPrismDock() {
  const host = el('div');
  host.id = 'codex-prism-dock-host';
  const shadow = host.attachShadow({mode:'open'});
  let open = false, activeTab = 'appearance', previous, titlebar;
  let importing = false, checkingHere = false, updateTimer;
  let toastTimer, busyTimer, confirmNode, confirmFocus, dragging, lastRender, lastWidth, positionId;
  let tabMotion, editingPointer, deferredRender=false, renderFrame=0;
  const views = {appearance:appearanceView,wallpaper:wallpaperView,motion:motionView,mascot:mascotView,system:systemView};
  const opener = button('trigger','Prism Dock',null,mark());
  const trigger=movablePrismTrigger(host,opener,()=>setOpen(!open),toast);
  opener.setAttribute('aria-keyshortcuts','Alt+Shift+P');
  opener.setAttribute('aria-controls','prism-panel');
  const head = el('header','dock-head');
  const rail = el('nav','dock-rail');
  const main = el('main','dock-main');
  const handle = el('div','dock-resize-handle');
  handle.tabIndex = 0;
  for (const [key,value] of Object.entries({role:'separator','aria-orientation':'vertical','aria-valuemin':380,'aria-valuemax':560})) setAttr(handle,key,value);
  const notice = el('div','notice');
  notice.setAttribute('role','status');
  notice.hidden = true;
  const panel = el('section','prism-dock',handle,head,rail,main,notice);
  panel.id='prism-panel';
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-label','Prism Dock');
  panel.tabIndex=-1;
  panel.inert = true;
  host.dataset.dockOpen='0';
  const upload = el('input');
  upload.type='file'; upload.hidden=true;
  upload.accept='image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm';
  shadow.append(el('style','',DOCK_CSS),opener,panel,upload);
  doc.body.append(host);
  const ui = {
    filter:'all',busy:false,toast,hide,ask,installHelp,refresh:()=>render(true),
    update:{phase:'idle',current:UI_VERSION,bytes:0},requestUpdate,
    resetTrigger:()=>{trigger.reset();toast(text('入口已回到标题栏','Button returned to the title bar.'));},
    locate:()=>{setOpen(false);locator?.locate();},
    pick:()=>upload.click(),
    loading() {
      ui.busy=true;
      clearTimeout(busyTimer);
      busyTimer=setTimeout(()=>mediaError('failed'),35000);
    },
  };
  const observer = new ResizeObserver(schedulePosition);
  const watchedBars=new Set();
  const visibility=new MutationObserver(schedulePosition);
  const visibilityAttrs=['hidden','aria-hidden','inert','class','style','data-app-shell-active-page'];
  function watchBars(bars) {
    // A hidden bar may return without a route event. Keep its size observer
    // alive and watch visibility on its ancestor path, not the chat subtree.
    for (const bar of watchedBars) if (!bars.includes(bar)) {
      observer.unobserve(bar);
      watchedBars.delete(bar);
    }
    visibility.disconnect();
    const parents=new Set();
    for (const bar of bars) {
      if (!watchedBars.has(bar)) { watchedBars.add(bar);observer.observe(bar); }
      for(let n=bar;n && n!==doc.body && !parents.has(n);n=n.parentElement){
        parents.add(n);
        visibility.observe(n,{attributes:true,attributeFilter:visibilityAttrs});
        if(n.hasAttribute('data-app-shell-workspace-row'))break;
      }
    }
  }
  listen(doc,'transitionend',event=>{
    if (event.propertyName==='opacity' && [...watchedBars].some(bar=>event.target.contains(bar))) schedulePosition();
  },{capture:true,passive:true});
  function syncPosition() {
    positionId=0;
    if (disposed) return;
    const wco=navigator.windowControlsOverlay;
    const cap=wco?.visible ? wco.getTitlebarAreaRect() : null;
    // Codex keeps inactive pages before the live header in the workspace.
    const bars=[...doc.querySelectorAll(titlebarSel)];
    watchBars(bars);
    let r;
    const bar=bars.find(node=>{
      if (inactiveSurface(node) || !node.checkVisibility({visibilityProperty:true,opacityProperty:true})) return false;
      const rect=node.getBoundingClientRect();
      if (!(rect.width>0 && rect.height>0 && rect.bottom>0 && rect.top<innerHeight && rect.right>0 && rect.left<innerWidth)) return false;
      r=rect;
      return true;
    });
    if (bar!==titlebar) {
      titlebar?.removeAttribute('data-codex-prism-titlebar-anchor');
      titlebar?.removeAttribute('data-cp-fixed-title');
      titlebar=bar;
    }
    const safe=r && r.top>=0 && r.top<16 && r.height>0 && r.height<=80;
    const overlay=cap?.width>0 && cap.height>0;
    const headerStyle=getComputedStyle(bar || de);
    const right=overlay ? innerWidth-cap.right :
      parseFloat(headerStyle.getPropertyValue('--spacing-token-safe-header-right')) || 138;
    const left=parseFloat(headerStyle.getPropertyValue('--spacing-token-safe-header-left')) || 84;
    const top=overlay ? cap.top : safe ? r.top : 0;
    const height=Math.min(48,Math.max(24,overlay ? cap.height : safe ? r.height : 36));
    trigger.layout(bar,!overlay && safe,{right:Math.max(0,Math.min(innerWidth-38,Math.round(right))),
      top:Math.round(top),height:Math.round(height)},overlay ? cap : null,left);
    host.style.setProperty('--dock-titlebar-inset',Math.round(top+height)+'px');
    syncDockSpace(r);
    locator?.sync();
  }
  function schedulePosition() {
    if (!positionId && !disposed) positionId=requestAnimationFrame(syncPosition);
  }
  // Only the workspace row participates in a pinned split. Never apply
  // padding to the full-window menu root or cover the system caption buttons.
  function syncDockSpace(rect) {
    const max = innerWidth - 680;
    const split = open && config.keepOpen && max >= 380 && doc.querySelector('[data-app-shell-workspace-row]');
    const space = split ? Math.min(max,lastWidth || config.dockWidth) : 0;
    setAttr(de,'data-codex-prism-docked',space ? '1' : null);
    setAttr(handle,'aria-valuemax',split ? Math.min(max,560) : 560);
    setAttr(handle,'aria-valuenow',space || lastWidth || config.dockWidth);
    styleVar('dock-space',space+'px');
    if (space) host.style.setProperty('--dock-width',space+'px');
    else host.style.removeProperty('--dock-width');
    if (titlebar) setAttr(titlebar,'data-cp-fixed-title',space && (rect || titlebar.getBoundingClientRect()).top >= 20 ? '1' : null);
  }
  function width(px) {
    const limit = dragging && de.dataset.codexPrismDocked ? Math.min(560,innerWidth-680) : 560;
    lastWidth=Math.max(380,Math.min(limit,Math.round(px)));
    host.style.setProperty('--ag-dock-user-width',lastWidth+'px');
    syncDockSpace();
  }
  function setOpen(next,restore=true) {
    if (open===next) return;
    open=next;
    setAttr(host,'data-dock-open',+open);
    setAttr(opener,'aria-expanded',open);
    setAttr(de,'data-codex-prism-open',open ? 1 : null);
    panel.inert=!open;
    syncDockSpace();
    mascot.avoidDock();
    if (open) {
      schedulePosition();
      previous=doc.activeElement===host ? null : doc.activeElement;
      render(true);
      panel.focus({preventScroll:true});
    } else {
      checkingHere=false;
      stopTransition();
      clearEdit();
      if(typeof stopPetGallery==='function')stopPetGallery();
      dismiss();
      notice.hidden=true;
      if (restore) (previous?.isConnected ? previous : opener).focus({preventScroll:true});
      previous=null;
    }
  }
  function updateState(state,restore=false) {
    if (!catalogs.releaseProject) return;
    clearTimeout(updateTimer);
    const checked=checkingHere && state.phase!=='checking';
    if (checked) checkingHere=false;
    ui.update=state;
    if (['checking','fetching','applying'].includes(state.phase)) {
      updateTimer=setTimeout(()=>updateState({...state,phase:'offline'}),state.phase==='checking'?15000:90000);
    }
    if (restore && !open && !doc.hidden) { activeTab='system';setOpen(true); }
    else if (activeTab==='system') render(true);
    if (!open || activeTab!=='system' || confirmNode || doc.hidden) return;
    const checkedAgain=checked && state.phase==='current';
    const justInstalled=restore && state.phase==='installed';
    if ((checked && state.phase==='incompatible') || (legacyLauncher(state) && (justInstalled || checkedAgain))) installHelp();
  }
  function systemClick(event) {
    return event instanceof MouseEvent && event.isTrusted && panel.contains(event.currentTarget) &&
      open && activeTab==='system' && !disposed;
  }
  function requestUpdate(event,action,version,current) {
    if(!catalogs.releaseProject || !systemClick(event)) return;
    checkingHere=action==='check';
    const phase=action==='check'?'checking':action==='install'?'fetching':'applying';
    updateState({...ui.update,phase});
    if(!sendHost({type:'uiUpdate',action,access:updateAccess,version,current}))updateState({...ui.update,phase:'offline'});
  }
  function toast(message,actionLabel,run) {
    clearTimeout(toastTimer);
    notice.hidden=false;
    notice.replaceChildren(el('span','',message));
    if (actionLabel) notice.append(button('text-button',actionLabel,()=>{notice.hidden=true;run();}));
    toastTimer=setTimeout(()=>{notice.hidden=true;},actionLabel?5300:2750);
  }
  function restoreFocus(key) {
    const target=key && shadow.querySelector('[data-focus="'+CSS.escape(key)+'"]');
    (target && !target.disabled ? target : panel).focus({preventScroll:true});
  }
  function dismiss(restore=false) {
    if (!confirmNode) return;
    confirmNode.remove();
    confirmNode=null;
    main.inert=rail.inert=head.inert=handle.inert=notice.inert=false;
    if (restore && open) restoreFocus(confirmFocus);
    confirmFocus=null;
  }
  function ask(message,yes,run) {
    const okay = button('chip primary',yes,event=>{
      if(!(event instanceof MouseEvent) || !event.isTrusted || event.currentTarget!==okay) return;
      run(event);dismiss(true);
    });
    question(message,okay,text('取消','Cancel'));
  }
  function installHelp() {
    if (!catalogs.releaseProject) return;
    const reason=legacyLauncher(ui.update) ?
      text('界面热更新不会替换启动器。你的启动器 v'+ui.update.base+' 缺少麦克风用途说明，使用听写或语音时可能闪退。',
        'A UI update cannot replace launcher v'+ui.update.base+'. It lacks a microphone usage description, so dictation or voice mode may crash.') :
      text('当前版本无法通过界面热更新安装。热更新只能更换界面，无法替换启动器或后台程序。',
        'This release needs a full install. Live updates can only replace the interface, not the launcher or service.');
    const steps=el('ol','install-steps',
      el('li','',text('在发布页下载并解压 Codex-Prism-R10-macOS-arm64.zip。','Download and unzip Codex-Prism-R10-macOS-arm64.zip from Releases.')),
      el('li','',text('保存工作，按 ⌘Q 完全退出 ChatGPT / Codex。','Save your work and quit ChatGPT / Codex with ⌘Q.')),
      el('li','',text('用新版替换原来的 Codex Prism.app，再从它启动。','Replace the old Codex Prism.app and relaunch it.')));
    const link=el('a','chip primary',text('打开发布页','Open release page'));
    Object.assign(link,{href:'https://github.com/'+catalogs.releaseProject+'/releases/latest',target:'_blank',rel:'noopener noreferrer'});
    question(text('需要替换完整应用','Full app update required'),link,text('稍后','Later'),note(reason),steps);
  }
  function question(message,primary,cancelLabel,...details) {
    dismiss();
    confirmFocus=shadow.activeElement?.dataset.focus;
    const cancel=button('chip',cancelLabel,()=>dismiss(true));
    confirmNode=el('div','question',el('div','dock-group',el('strong','',message),...details,el('div','wrap',cancel,primary)));
    confirmNode.setAttribute('role','alertdialog');
    confirmNode.setAttribute('aria-label',message);
    // This sheet always has two actions. Neither direction of Tab should
    // reach the hidden resize handle or the chat underneath.
    confirmNode.onkeydown=ev=>{
      if (ev.key!=='Tab' || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      ev.preventDefault();ev.stopPropagation();
      (ev.target===cancel ? primary : cancel).focus();
    };
    main.inert=rail.inert=head.inert=handle.inert=notice.inert=true;
    panel.append(confirmNode);
    cancel.focus();
  }
  function hide(id,hidden) {
    if (id==='system') return;
    const list=new Set(config.hiddenTabs);
    if (hidden) list.add(id); else list.delete(id);
    if (list.has(activeTab)) activeTab='system';
    patchConfig({hiddenTabs:[...list]});
    if (hidden) toast(tabInfo().find(t=>t[0]===id)[1]+text('页签已隐藏',' tab hidden'),text('撤销','Undo'),()=>{hide(id,false);show(id);});
  }
  // One short transition on the scrollport, never on the glass behind it.
  // WAAPI animations must also follow a mid-transition motion preference change.
  function stopTransition() {
    tabMotion?.cancel();
    tabMotion=null;
  }
  // Replacing a native range mid-gesture loses capture. A font input also
  // commits on pointerdown, before the next control receives its click.
  function clearEdit() {
    editingPointer=null;
    deferredRender=false;
    if (renderFrame) cancelAnimationFrame(renderFrame);
    renderFrame=0;
  }
  listen(panel,'pointerdown',event=>{
    if (event.isPrimary && event.button===0 && (event.target.matches?.('input[type="range"]:enabled') ||
        shadow.activeElement?.matches('.font-input'))) editingPointer=event.pointerId;
  },{capture:true,passive:true});
  function flushEdit() {
    if (deferredRender && !renderFrame) renderFrame=requestAnimationFrame(()=>{
      renderFrame=0;
      if (deferredRender) render(true);
    });
  }
  function endEdit(event) {
    if (editingPointer==null || (event.type!=='blur' && event.pointerId!==editingPointer)) return;
    editingPointer=null;
    flushEdit();
  }
  // A second window's refresh must not replace a font field in the middle
  // of typing or IME composition. Commit or cancel the edit before repainting.
  listen(panel,'focusout',event=>{
    if(editingPointer==null && event.target.matches?.('input.tune-font'))flushEdit();
  });
  listen(win,'pointerup',endEdit,{capture:true,passive:true});
  listen(win,'pointercancel',endEdit,{capture:true,passive:true});
  listen(win,'blur',endEdit);
  function show(id) {
    if (!views[id] || config.hiddenTabs.includes(id) || confirmNode) return;
    if (id!=='system') checkingHere=false;
    const changed=activeTab!==id;
    const refresh=changed || deferredRender;
    const order=Object.keys(views);
    const step=order.indexOf(id)>order.indexOf(activeTab) ? 1 : -1;
    stopTransition();
    clearEdit();
    activeTab=id;
    if (refresh) render(true,true);
    else main.scrollTop=0;
    rail.querySelector('.is-active')?.focus({preventScroll:true});
    if (changed && moving() && open && !doc.hidden) {
      const anim=tabMotion=main.animate([{opacity:.78,translate:'0 '+step*5+'px'},{opacity:1,translate:'0 0'}],
        {duration:160,easing:'cubic-bezier(.2,.8,.25,1)'});
      anim.onfinish=()=>{if(tabMotion===anim)tabMotion=null;};
    }
  }
  function render(force=false,resetScroll=false) {
    if (!open || disposed) return;
    if ((editingPointer!=null || (!resetScroll && shadow.activeElement?.matches('input.tune-font'))) &&
        !config.hiddenTabs.includes(activeTab) && config.enabled) {
      deferredRender=true;
      return;
    }
    if (config.hiddenTabs.includes(activeTab)) activeTab='system';
    force=force || deferredRender;
    clearEdit();
    const current=JSON.stringify([activeTab,config,mode(),preferences.reading,preferences.sideChat,preferences.continuousMotion,preferences.hideLocate,
      activeTab==='appearance' || activeTab==='motion' ? tuning : null,
      preferences.hideNativeRing,preferences.portraitFit,preferences.threadDrift,heat?.prefs,de.lang,motion(),ui.busy,ui.filter]);
    if (!force && current===lastRender) return;
    lastRender=current;
    const focus=!resetScroll && shadow.activeElement?.dataset.focus;
    const scroll=resetScroll ? 0 : main.scrollTop;
    const tabs=tabInfo();
    panel.dataset.activeTab=activeTab;
    const keep=text('固定面板','Pin dock');
    const pin=pressed(action('pin',keep,()=>patchConfig({keepOpen:!config.keepOpen})),config.keepOpen);
    const on=text('启用 Codex Prism','Enable Codex Prism');
    const close=action('close',text('关闭','Close'),()=>setOpen(false));
    const name=tabs.find(t=>t[0]===activeTab)[1];
    head.replaceChildren(el('div','dock-head-top',el('h2','dock-title',mark(),'Prism Dock',el('small','',name)),
      el('div','dock-head-actions',pin,prismSwitch(on),close)));
    const top=el('div','rail-top-group'), bottom=el('div','rail-bottom-group');
    const visible=tabs.filter(t=>!config.hiddenTabs.includes(t[0]));
    for (const [idx,[id,label]] of tabs.entries()) {
      if (config.hiddenTabs.includes(id)) continue;
      const b=button('rail-btn'+(id===activeTab?' is-active':''),label,()=>show(id),icon(id,19),el('span','',label));
      b.title=label+'   ·   '+(idx+1)+(id==='system'?'':text('   ·   右键隐藏','   ·   Right-click to hide'));
      b.dataset.tab=id; b.dataset.focus='tab/'+id;
      setAttr(b,'aria-current',id===activeTab?'page':null);
      if (id!=='system') b.oncontextmenu=e=>{e.preventDefault();hide(id,true);};
      b.onkeydown=e=>{
        if (e.key==='ArrowUp'||e.key==='ArrowDown') {
          e.preventDefault();
          const i=visible.findIndex(t=>t[0]===id);
          show(visible[(i+visible.length+(e.key==='ArrowDown'?1:-1))%visible.length][0]);
        }
      };
      (id==='system'?bottom:top).append(b);
    }
    rail.replaceChildren(top,bottom);
    if(typeof stopPetGallery==='function')stopPetGallery();
    const content=views[activeTab](ui);
    if (!config.enabled && activeTab!=='system') content.unshift(button('upload',text('已暂停 · 点击恢复','Paused · Enable Prism'),()=>patchConfig({enabled:true})));
    main.replaceChildren(...content);
    main.scrollTop=scroll;
    if (focus && !confirmNode) restoreFocus(focus);
  }
  function apply(newPreviews=false) {
    setAttr(host,'data-theme',mode());
    setAttr(host,'data-light-paper',config.lightPreset);
    setAttr(host,'data-dark-tone',config.darkPalette);
    setAttr(host,'data-accent',config.accent);
    setAttr(host,'data-tinted',colors.colors?'1':null);
    setAttr(host,'data-glass',config.performanceMode?'solid':config.liquidGlass && config.glassStrength>0?'1':null);
    if (!moving()) stopTransition();
    setAttr(host,'data-motion',motion());
    setAttr(handle,'aria-label',text('面板宽度','Resize dock'));
    setAttr(rail,'aria-label',text('设置分类','Settings tabs'));
    const hint=text('拖动移位，方向键微调，Home 复位','Drag to move, arrow keys to adjust, Home to reset');
    setAttr(opener,'title','Prism Dock   ·   ⌥ ⇧ P   ·   '+hint);
    setAttr(opener,'aria-description',hint);
    setAttr(opener,'aria-expanded',open);
    if (!dragging) width(config.dockWidth);
    if (!titlebar?.isConnected) schedulePosition();
    render(newPreviews && (activeTab==='wallpaper' || activeTab==='appearance'));
  }
  function mediaError(reason) {
    clearTimeout(busyTimer); importing=false; ui.busy=false;render();
    toast(reason==='full' ? text('图库已满，请先移除一项','Gallery full. Remove an item first.') :
      reason==='spectrum' ? text('极光流光视频缺失或损坏，请更新插件。','Prism Spectrum is missing or corrupt. Update Codex Prism.') :
      reason==='offline' ? text('未连接到 Prism 后台，设置仅在当前窗口生效','Prism offline. Changes are temporary.') :
      text('载入失败，请检查媒体格式和大小','Cannot load media. Check format and size.'));
  }
  upload.onchange=async()=>{
    const file=upload.files?.[0];
    upload.value='';
    if (!file || ui.busy) return;
    importing=true;ui.loading();render();
    toast(text('正在导入…','Importing…'));
    try {
      await paper.uploadMediaFile(file,sendHost);
    } catch (error) {mediaError(error.message);}
  };
  handle.onpointerdown=e=>{
    if (e.button!==0 || !open) return;
    dragging={x:e.clientX,initial:panel.offsetWidth};
    handle.setPointerCapture(e.pointerId);
    panel.classList.add('is-resizing');
  };
  handle.onpointermove=e=>{ if (dragging) width(dragging.initial+dragging.x-e.clientX); };
  handle.onlostpointercapture=()=>{
    if (!dragging) return;
    dragging=null;
    panel.classList.remove('is-resizing');
    patchConfig({dockWidth:lastWidth});
  };
  handle.ondblclick=()=>patchConfig({dockWidth:424});
  handle.onkeydown=e=>{
    if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();width(panel.offsetWidth+(e.key==='ArrowLeft'?10:-10));patchConfig({dockWidth:lastWidth});
  };
  listen(win,'keydown',ev=>{
    if (trigger.keydown(ev)) return;
    const inside=ev.composedPath().includes(host);
    if (!ev.isComposing && ev.altKey && ev.shiftKey && !ev.ctrlKey && !ev.metaKey && ev.code==='KeyP') {
      ev.preventDefault();ev.stopPropagation();
      if (!ev.repeat) {trigger.cancel();setOpen(!open);}
      return;
    }
    if (!open || !inside || ev.isComposing || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key==='Escape') {
      const input=ev.composedPath()[0];
      if (!confirmNode && input?.matches?.('input.tune-font') && input.value!==tuning.blockFont) return;
      ev.preventDefault();ev.stopPropagation();
      if (confirmNode) dismiss(true); else setOpen(false);
    } else if (!confirmNode && /^[1-5]$/.test(ev.key) && !ev.composedPath()[0]?.matches?.('input:not([type="range"]),textarea,[contenteditable]')) {
      ev.preventDefault();ev.stopPropagation();
      show(tabInfo()[Number(ev.key)-1][0]);
    }
  },{capture:true});
  listen(doc,'pointerdown',ev=>{
    if (open && !config.keepOpen && !ev.composedPath().includes(host)) setOpen(false,false);
  },{capture:true});
  listen(win,'resize',schedulePosition);
  listen(navigator.windowControlsOverlay,'geometrychange',schedulePosition);
  listen(win,bondCore.EVENT_NAME,()=>{
    if (open && activeTab==='mascot') main.querySelector('.bond')?.replaceWith(bondPanel());
  });
  syncPosition();
  return {
    get activeTitlebar(){return titlebar;},
    apply, updateState, toast, schedulePosition, resetTrigger:trigger.reset, offline:()=>mediaError('offline'),mediaError,
    synced(media) {
      if (media && ui.busy) {
        clearTimeout(busyTimer);ui.busy=false;
        if (importing) {
          ui.filter='local';
          mascot.notify('files-changed');
          importing=false;
        }
        toast(text('已应用壁纸','Wallpaper applied'));
      }
    },
    destroy() {
      trigger.cancel();
      stopTransition();
      clearEdit();
      if(typeof stopPetGallery==='function')stopPetGallery();
      clearTimeout(updateTimer); clearTimeout(busyTimer); clearTimeout(toastTimer); cancelAnimationFrame(positionId);
      visibility.disconnect(); watchedBars.clear();
      observer.disconnect(); titlebar?.removeAttribute('data-codex-prism-titlebar-anchor');
      titlebar?.removeAttribute('data-cp-fixed-title');
      host.remove();
    },
  };
}
