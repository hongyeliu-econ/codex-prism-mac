/* Codex Prism R10 · Modified 2026-12-31 · GPL-3.0-only · See NOTICE
 * Portal tracking inspired by XiGuaOhh / Codex Prism v0.4.9. */
/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only
 * Observe only frames the optics already requested. No polling, synthetic
 * pointer events or changes to the app's animation clock. */
function createFramePacer() {
  const rates=[60,72,75,80,90,100,120,144,165,180,200,240];
  let prev, hz, tier, good, bad, elapsed, samples;
  function reset() {
    prev=null; hz=60; tier=good=bad=elapsed=0; samples=[];
  }
  reset();
  function sample(now) {
    if (prev===now) return;
    const dt=now-prev, first=prev===null;
    prev=now;
    // An idle gap isn't congestion. Keep the last refresh estimate.
    if (first || dt>125 || dt<3) {
      samples.length=0; elapsed=0;
      if(dt>1500) tier=good=bad=0;
      return;
    }
    samples.push(dt);
    elapsed+=dt;
    if (samples.length<12 || elapsed<92) return;
    const sorted=samples.sort((a,b)=>a-b);
    const fast=sorted[Math.floor(sorted.length*.2)];
    const next=rates.reduce((best,n)=>Math.abs(1000/n-fast)<Math.abs(1000/best-fast)?n:best);
    // Use a fast percentile so an occasional missed refresh can't halve the target.
    if (next>=hz || Math.abs(sorted.at(-1)-fast)<1.8) hz=next;
    const dropped=sorted.filter(ms=>ms>1.48*1000/hz).length/sorted.length;
    if (dropped>=.22 || elapsed/sorted.length>22) {
      good=0;
      if (++bad>=2) {tier=Math.min(2,tier+1);bad=0;}
    } else {
      bad=0;
      if (++good>=5) {tier=Math.max(0,tier-1);good=0;}
    }
    samples.length=0;elapsed=0;
  }
  function gap(now,kind='pointer') {
    const high=config.highRefresh, adaptive=config.adaptiveFps, ultra=motion()==='ultra';
    if(!high && !adaptive) return ultra?16:32;
    sample(now);
    // Prefer whole refresh intervals. Full-rate pointer optics are cheap,
    // large backgrounds run at most once per two refreshes on fast displays.
    const limit=high && hz>60 ? (kind==='sky' ? (ultra?90:60) : (ultra?240:120)) : (ultra?60:30);
    const divisor=Math.max(1,Math.ceil(hz/limit-.01),high && kind==='sky' && hz>=100 ? 2 : 1);
    const step=adaptive ? tier : 0;
    return 1000/hz * Math.max(divisor+step,Math.ceil(hz/[240,60,30][step]-.01)) - .6;
  }
  return {gap,reset,stats:()=>({hz,tier})};
}

// The right panel may be portalled into the same main/active page as the
// primary conversation. Tab headers share data-tab-id with their content.
const sideChatSurface='[data-work-side-chat="true"],[role="tabpanel"][data-app-shell-tab-panel-controller="right"]:is([data-tab-id^="sidechat:"],[data-tab-id^="sidechat-loading:"],[data-tab-id^="sidechat-failed:"])';
const inSideChat=node=>!!node?.closest?.(sideChatSurface);

// Modal menus temporarily hide the app root from assistive technology. It
// remains painted. A hidden page, turn or control inside it is still inactive.
// Never write to the host's aria-hidden, inert or scroll-lock attributes.
function inactiveSurface(node) {
  const selector='[hidden],[data-app-shell-active-page="false"],[aria-hidden="true"]';
  for(let mask=node.closest(selector);mask;mask=mask.parentElement?.closest(selector)) {
    if (mask.hidden || mask.getAttribute('data-app-shell-active-page')==='false') return true;
    if (mask.id!=='root' && !(mask.hasAttribute('data-aria-hidden') && doc.body.hasAttribute('data-scroll-locked'))) return true;
  }
  return false;
}

// Native menus and dialogs can be mounted outside #root and later reused.
// Share the conversation observer. Only inspect a newly inserted subtree,
// never re-run a document-wide :has() when a transcript row is recycled.
function createPortalTracker() {
  const roles='[role="menu"],[role="dialog"]';
  const inactive='[hidden],[inert],[aria-hidden="true"],[data-state="inactive"],[data-state="closed"],[data-app-shell-active-page="false"]';
  const omit='[data-turn-transcript],[data-content-search-turn-key],[data-user-message-bubble],[data-app-action-sidebar-thread-id],.ProseMirror,#codex-prism-mascot-host,#codex-prism-heatmap,.cp-usage';
  const candidates=new Set();
  const fields=['role','aria-modal','data-state','hidden','inert','aria-hidden','data-app-shell-active-page'];
  let enabled=false;
  function sync(){
    let modal=false,menu=false;
    for(const node of candidates){
      if(!node.isConnected || !node.matches(roles)){candidates.delete(node);continue;}
      if(node.closest(inactive))continue;
      if(node.getAttribute('role')==='dialog')modal ||= node.getAttribute('aria-modal')==='true';
      else menu ||= node.dataset.state==='open';
    }
    setAttr(de,'data-codex-prism-modal',modal?'1':null);
    setAttr(de,'data-codex-prism-menu',menu?'1':null);
  }
  function apply(on){
    if(enabled===on)return;
    enabled=on;
    candidates.clear();
    if(enabled)for(const node of doc.body.querySelectorAll(roles))candidates.add(node);
    sync();
  }
  function update(records) {
    if(!enabled)return;
    let dirty=false;
    for(const {target,attributeName:attr,addedNodes:add,removedNodes:drop} of records){
      if(attr){
        if(!fields.includes(attr))continue;
        if(attr==='role' && target.matches(roles)){candidates.add(target);dirty=true;}
        else if(!dirty)for(const node of candidates)if(target.contains(node)){dirty=true;break;}
        continue;
      }
      if(!dirty && drop.length && candidates.size && (drop.length>1 || drop[0].nodeType===1)){
        for(const node of candidates)if(!node.isConnected){dirty=true;break;}
      }
      if(!add.length || (add.length===1 && add[0].nodeType!==1))continue;
      for(const node of add){
        if(node.nodeType!==1 || !node.isConnected)continue;
        if(node.matches(roles)){candidates.add(node);dirty=true;}
        if(!node.firstElementChild || node.closest(omit))continue;
        for(const el of node.querySelectorAll(roles)){candidates.add(el);dirty=true;}
      }
    }
    if(dirty)sync();
  }
  return {apply,update,fields};
}

// Only Prism decorations are culled. Keep transcript nodes, selection, search,
// native scroll anchoring, layout and accessibility in the hands of the host.
function mountHistoryWindow(onChange) {
  const selector='[data-turn-transcript]', attr='data-cp-distant';
  const ranks=new Map(), near=new Set(), inside=new Set();
  let scope, io, tail, pendingTail, dirty=true, active=false;
  function clear() {
    io?.disconnect();io=null;
    for(const t of ranks.keys()) t.removeAttribute(attr);
    near.clear();inside.clear();ranks.clear();scope=tail=pendingTail=null;active=false;dirty=true;
  }
  function visibility(t,visible) {
    if(visible===near.has(t) && t.hasAttribute(attr)===!visible) return false;
    setAttr(t,attr,visible?null:'');
    if(visible) near.add(t);else near.delete(t);
    return true;
  }
  function sync(pane) {
    if(!config.longChat || !pane || !win.IntersectionObserver) {
      if(scope) {clear();return true;}
      return false;
    }
    if(scope!==pane) {clear();scope=pane;}
    if(!dirty) return false;
    dirty=false;
    const turns=Array.from(scope.querySelectorAll(selector)).filter(taskVisible);
    const previous=tail;
    tail=turns.at(-1);
    pendingTail=null;
    if(previous && previous!==tail && ranks.has(previous)) visibility(previous,inside.has(previous));
    if(turns.length<24) {
      if(active) {clear();return true;}
      return false;
    }
    active=true;
    if(!io) io=new IntersectionObserver((entries,current)=>{
      if(current!==io) return;
      let changed=false;
      for(const {target,isIntersecting} of entries) {
        if(!ranks.has(target))continue;
        if(isIntersecting) inside.add(target);else inside.delete(target);
        if(visibility(target,isIntersecting || target===tail)) changed=true;
      }
      if(changed) onChange();
    },{rootMargin:'680px 0px'});
    const keep=new Set(turns);
    for(const t of ranks.keys()) if(!keep.has(t)) {
      io.unobserve(t);inside.delete(t);near.delete(t);ranks.delete(t);t.removeAttribute(attr);
    }
    turns.forEach((t,i)=>{
      if(!ranks.has(t)) io.observe(t);
      ranks.set(t,i);
      if(t===tail) visibility(t,true);
    });
    return true;
  }
  function bubbles(){
    if(!active)return null;
    return [...near].sort((a,b)=>ranks.get(a)-ranks.get(b))
      .flatMap(t=>Array.from(t.querySelectorAll('[data-user-message-bubble]')));
  }
  function taskTurn(){
    if(!active)return null;
    if(!dirty)return tail;
    // A virtualized list can replace the latest turn during a scroll.
    // Refresh this one reference only on an actual task update, leaving
    // observer reconciliation and bubble geometry until scrolling ends.
    if(!pendingTail?.isConnected)pendingTail=latestTranscript(scope);
    return pendingTail;
  }
  return {sync,bubbles,clear,taskTurn,dirty(){dirty=true;pendingTail=null;},last:()=>active && !dirty?tail:null};
}

const sidebarSurface='[data-app-action-sidebar-scroll],[data-sidebar-navigation-root]';

// An overdue timeout can run before a backlog of wheel/scroll events. Let
// those events and two consecutive paints through before restoring effects.
// One deadline per burst, with a bounded fallback for throttled windows.
function createScrollSettle(done) {
  let timer=0, frame=0, deadline=0, prior=0;
  function cancel(){
    clearTimeout(timer);cancelAnimationFrame(frame);
    timer=frame=deadline=prior=0;
  }
  function finish(){cancel();done();}
  function checkFrame(){
    const now=performance.now();
    if(prior && now-prior<50) return finish();
    prior=now;
    frame=requestAnimationFrame(checkFrame);
  }
  function checkTime(){
    const left=deadline-performance.now();
    if(left>1){timer=setTimeout(checkTime,left);return;}
    timer=setTimeout(finish,400);
    frame=requestAnimationFrame(checkFrame);
  }
  function extend(){
    if(frame)cancel();
    deadline=performance.now()+250;
    if(!timer)timer=setTimeout(checkTime,250);
  }
  return {extend,cancel};
}

// Reading through a list should not restart video decoding at full speed.
function mountReadingClock(change,held) {
  const delay=4800;
  let timer=0, deadline=0, enabled=false, reading=false;
  let demand, source;
  function expire() {
    timer=0;
    const left=deadline-performance.now();
    if (left>1) { timer=setTimeout(expire,left); return; }
    reading=true; change(true);
  }
  function touch() {
    if (!enabled || doc.hidden) return;
    deadline=performance.now()+delay;
    if (!timer) timer=setTimeout(expire,delay);
    if (reading) { reading=false; change(false); }
  }
  function stop() {
    clearTimeout(timer); timer=0; enabled=false;
    if (reading) { reading=false; if(!disposed) change(false); }
  }
  function apply() {
    const video=config.smartVideo && config.wallpaper.enabled && !config.wallpaper.scene && config.wallpaper.kind==='video';
    if (!config.enabled || doc.hidden || !(config.onDemand || video)) return stop();
    // Host syncs, including another window's edits, aren't local activity.
    // Keep a running deadline or settled frame across unrelated updates.
    // Fit and softness can change the imported video's sampling surface.
    const next=video ? [config.wallpaper.file,config.wallpaper.fit,config.wallpaper.blur>=3].join(':') : '';
    if (enabled && demand===config.onDemand && source===next) return;
    demand=config.onDemand; source=next;
    enabled=true; touch();
  }
  listen(doc,'pointermove',ev=>{
    if(!held() && (!reading || !ev.target.closest?.(sidebarSurface)))touch();
  },{passive:true,capture:true});
  for(const type of ['pointerdown','keydown','beforeinput','compositionend','touchstart'])
    listen(doc,type,touch,{passive:true,capture:true});
  listen(win,'focus',touch);
  listen(doc,'visibilitychange',apply);
  return {apply,touch,stop};
}
