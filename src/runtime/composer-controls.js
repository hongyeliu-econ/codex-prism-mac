/* Codex Prism R10 · Modified 2026-12-31 · GPL-3.0-only · See NOTICE
 * Durable and fork identity handling adapted from jjj-n #27 and
 * XiGuaOhh/codex-prism v0.4.10. */
/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE
 * Fork isolation and question layout inspired by jjj-n, Codex Prism #26 and #25. */
/* Codex Prism R8 · Modified 2026-12-28 · GPL-3.0-only · See NOTICE
 * Text node reuse adapted from stone1524 and XiGuaOhh, codex-prism #24. */
/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-23 by XiGuaOhh. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-21 by XiGuaOhh for v0.4.1. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-21 by XiGuaOhh for v0.3.11. */
/* Codex Prism · GPL-3.0-only · 2026-12-14 · Modified 2026-12-18
 * Keep native editing, removal, slider and model actions. Observe only the
 * visible composer and the tooltip that its context gauge actually describes. */
const menuTrigger='[aria-haspopup="menu"],[aria-haspopup="listbox"],[data-selected-reasoning-effort],[data-composer-navigation-target="reasoning"]';
const menuSurface='[data-radix-popper-content-wrapper],[role="menu"],[role="listbox"],[role="tooltip"],[data-model-picker-view]';
const menuTarget=menuTrigger+','+menuSurface+',[data-model-picker-view-toggle],[data-cp-context],.cp-usage';
const usageActions='button,[role="button"],[data-composer-leading-controls],'+menuTrigger;
const usageInputs='[data-composer-input-layout],[data-rich-text-layout],.ProseMirror,[contenteditable="true"],textarea';
const usageGauge='[data-context-usage],span[aria-label^="上下文用量"],span[aria-label^="Context usage" i]';
// Other languages use the same two-circle graphic and labelled image role.
// An arbitrary dashed SVG (upload, voice, stop) is not a context indicator.
const localizedGauge='span.icon-xs.text-codex-description[role="img"][aria-label]:has(> svg > circle + circle[stroke-dasharray="100"][stroke-dashoffset])';
let sideUsageSerial=0, sideUsageHistory=new WeakMap();
// Keep track of the real nodes, not attributes that cloneNode also copies.
// Restrict cleanup to host replacements, opt-outs and teardown.
const mountedUsage=new WeakSet();
// A rowless main window can share a turn UUID with a live Side Chat.
// Compare only mounted tab IDs, without scanning the timeline on each tick.
const sideUsageTabs=new Set();
function inSideUsageTab(thread){
  for(const node of sideUsageTabs){
    const tab=node.dataset.tabId;
    if(!tab || !node.isConnected)continue;
    if(tab==='sidechat:'+thread || (thread.startsWith('local:') &&
        (tab==='sidechat:'+thread.slice(6) || tab==='sidechat:work:'+thread.slice(6))))return true;
  }
  return false;
}
// A changed digit should not trigger a child-list change and a new lookup
// of the composer, its task or its attachments. Also used by the calendar.
function usageText(field,value){
  if(!field)return;
  const node=field.firstChild;
  if(node?.nodeType===3 && !node.nextSibling){
    if(node.data!==value)node.data=value;
  }else if(node || value)field.textContent=value;
}
function clearUsageClones(root){
  const markers='.cp-usage,.cp-cache-details,[data-cp-context],[data-cp-context-source],[data-cp-context-panel]';
  function clean(node){
    if(mountedUsage.has(node))return;
    if(node.matches('.cp-usage,.cp-cache-details')){
      node.remove();
      node.replaceChildren();
      node.style.removeProperty('--cp-pct');
      return;
    }
    node.removeAttribute('data-cp-context');
    node.removeAttribute('data-cp-context-source');
    node.removeAttribute('data-cp-context-panel');
    node.style.removeProperty('--cp-usage');
  }
  if(root?.matches?.(markers))clean(root);
  root?.querySelectorAll(markers).forEach(clean);
}
// A setting may change with no editor mounted, even during deep sleep.
// Replace the revision object only on an actual opt-out. Queued reports
// and suspended views retain their own immutable snapshot for comparison.
let usageFlags=null, usageOff={cache:0,speed:0,context:0};
function syncUsagePreferences(){
  if(!trackChildren())childThreads.clear();
  const next={cache:!!(config.enabled && config.cacheHitRate),speed:!!(config.enabled && config.outputTps),
    context:!!(config.enabled && config.contextCapsule)};
  const stopped=Object.keys(next).filter(name=>usageFlags?.[name] && !next[name]);
  if(stopped.length){
    usageOff={...usageOff};
    for(const name of stopped)usageOff[name]++;
    if(!next.cache && !next.speed && !next.context)sideUsageHistory=new WeakMap();
  }
  if(!usageFlags || stopped.length || (usageFlags.enabled && !config.enabled))clearUsageClones(doc);
  usageFlags={...next,enabled:config.enabled};
}
// Only consume usage counters already delivered to this window. Do not read
// transcripts or request session history. No timer, network, or host writes.
function mountUsageCapsule(schedule,isHeld,sideRoot) {
  let box, bar, fields, listener=false, flags='', sample=null, view=null, displayed=null;
  let renderMeter=null, relayed=null, registeredTab;
  const panelId=sideRoot?'codex-prism-side-cache-details-'+(++sideUsageSerial):'codex-prism-cache-details';
  const size=new ResizeObserver(schedule), watched=new Set();
  function watchControls(nodes){
    const next=new Set(nodes);
    for(const node of watched)if(!next.has(node)){size.unobserve(node);watched.delete(node);}
    for(const node of next)if(!watched.has(node)){size.observe(node,{box:'border-box'});watched.add(node);}
  }
  // Window-local snapshots contain counters and scoped IDs only. Never retain
  // DOM references, timing baselines or transcript contents across remounts.
  // Side controllers are torn down on sleep. Weak ownership allows a panel
  // to resume without retaining closed tabs or sharing with its neighbours.
  const previous=sideRoot && sideUsageHistory.get(sideRoot);
  const history=previous?.history || new Map(), deferred=[];
  let revisions=previous?.revisions || usageOff, generation=0;
  const count=n=>Number.isSafeInteger(n) && n>=0;
  function remember(data){
    history.delete(data.thread);
    history.set(data.thread,data);
    if(history.size>256)history.delete(history.keys().next().value);
  }
  const currentPage=()=>sideRoot || taskPage(box,box?.closest('main,[data-app-shell-main-surface],[data-app-shell-main-pane]') || box?.parentElement);
  const tabPanel='[role="tabpanel"][data-app-shell-tab-panel-controller="right"]';
  const tabId=()=>sideRoot?.closest(tabPanel)?.dataset.tabId||'';
  const inScope=node=>sideRoot?node.closest(sideChatSurface)===sideRoot:!inSideChat(node) && !node.closest(tabPanel);
  const inactiveSide='[inert],.invisible,.hidden,[data-state="inactive"]';
  const validTurn=node=>{
    if(!node.isConnected || !taskKey(node) || !inScope(node) || inactiveSurface(node) ||
        (sideRoot && node.closest(inactiveSide)))return false;
    // Embedded transcripts may contain a different agent's last turn.
    const parent=node.parentElement?.closest(taskKeyNode);
    return !parent || !inScope(parent);
  };
  // A local Side Chat tab contains the conversation ID. A Work tab instead
  // carries a client-side ID, which can differ from the reported thread.
  // Neither panel is allowed to use a selection from the main sidebar.
  function sideOwner(tab){
    const work=!tab || tab.startsWith('sidechat:work:');
    const raw=tab.slice(work?'sidechat:work:'.length:'sidechat:'.length);
    const split=work?-1:raw.lastIndexOf(':');
    const id=raw.slice(split+1);
    const host=split>0?raw.slice(0,split):work?'':'local';
    // An unmatched Work alias may rely on a visible UUID, but a report for
    // the known main selection must never establish its first binding.
    return {work,id,host,main:'',stale:work};
  }
  // A reused Work tab can outlive a main conversation switch. Recheck the
  // main exclusion once, without re-reading the side transcript. If the row
  // disappears mid-switch, keep excluding its last confirmed owner.
  function mainSelection(side){
    if(side.stale){
      side.main=rowThread(selectedTaskRow(box)) || side.main;
      side.stale=false;
    }
    return side.main;
  }
  function mainChanged(){
    if(!view?.side?.work || view.side.stale)return;
    view.side.stale=true;
    if(listener && (sample || displayed))schedule();
  }
  const identity=new MutationObserver(records=>{
    if(!sideRoot || records.some(({target})=>target===view?.node ||
        target.matches(taskKeyNode) || (target.firstElementChild && target.querySelector(taskKeyNode))))invalidate();
  });
  function invalidate(){
    if(displayed && view && ((sideRoot && view.tab!==tabId()) ||
        (view.node && (!view.node.isConnected || taskKey(view.node)!==view.key || (sideRoot && view.node.closest(inactiveSide)))) ||
        (isHeld() && view.row && (!view.row.isConnected || !view.row.matches(taskRow) || rowThread(view.row)!==view.thread)))){
      // Geometry can wait for scroll settlement. Stale counters cannot.
      clearReading();
    }
    view=null;
    if(listener && (sample || history.size || deferred.length))schedule();
  }
  function checkView(){
    if(view && (view.node?.isConnected===false || view.row?.isConnected===false ||
        !view.page.isConnected || (sideRoot && view.tab!==tabId())))invalidate();
  }
  function clearReading(){
    closeDetails();
    sample=displayed=null;
    for(const field of Object.values(fields||{}))usageText(field,'—');
    if(fields?.context){
      fields.context.parentElement.removeAttribute('data-cp-estimated');
      fields.context.parentElement.removeAttribute('aria-label');
      bar.style.setProperty('--cp-pct','0%');
    }
  }
  function reset(){
    generation++;
    clearReading();
    identity.disconnect();
    deferred.length=0;
    view=null;
  }
  // The conversation observer invalidates this one lookup on key changes.
  // Reuse it across all counters, live updates, hover and toolbar reflows.
  function locate(){
    identity.disconnect();
    const page=currentPage();
    const tab=tabId();
    if(!page || !box?.isConnected || inactiveSurface(box) || !inScope(box) ||
       (sideRoot && ((tab && !tab.startsWith('sidechat:')) || sideRoot.closest(inactiveSide))))return view=null;
    const nodes=page.querySelectorAll(taskKeyNode);
    let node=null;
    for(let i=nodes.length-1;i>=0;i--){
      const n=nodes[i];
      if(validTurn(n) && !box.contains(n)){node=n;break;}
    }
    const row=sideRoot?null:selectedTaskRow(box);
    if(sideRoot)identity.observe(sideRoot,{subtree:true,attributeFilter:['data-state']});
    if(row)identity.observe(row,{attributes:true,attributeFilter:['data-app-action-sidebar-thread-id',
      'data-app-action-sidebar-thread-selected','data-app-action-sidebar-thread-host-id']});
    const key=taskKey(node)||'', thread=rowThread(row);
    const side=sideRoot?sideOwner(tab):null;
    if(side && !node && nodes.length)side.masked=true;
    const host=side?.host || row?.dataset.appActionSidebarThreadHostId || thread.slice(0,thread.lastIndexOf(':'));
    const stable=!!thread && taskUUID(thread.slice(thread.lastIndexOf(':')+1));
    return view={page,node,key,row,thread,host,stable,uuid:taskUUID(key),tab,side};
  }
  function forTurn(entry,v){
    if(!entry || entry.tab!==v.tab)return null;
    if(entry.turn===v.key)return entry;
    if(entry.early?.turn===v.key)return entry.early;
    return entry.nextTurn===v.key?entry:null;
  }
  function accepts(v,thread,turn,host){
    if(!v || (v.host && v.host!==host))return false;
    if(v.key && v.key!==turn)return false;
    if(v.side){
      const same=v.side.id && taskThread(host,v.side.id)===thread;
      if(!same && (isChildThread(thread) || mainSelection(v.side)===thread))return false;
      // Without a visible UUID require an exact tab identity, including host.
      // An unkeyed Work composer alone is never proof of conversation scope.
      if(!v.uuid)return !v.side.masked && !!same && host===(v.host||'local');
      if(!v.side.work && !same)return false;
    }else{
      // A stable selection owns the shared turn even before its first
      // report. Only consult sibling panels for weaker identities.
      if(v.stable || !v.key || isChildThread(thread) || inSideUsageTab(thread))return v.thread===thread;
    }
    if(!v.uuid){
      if(v.thread)return v.thread===thread;
      // A detached short key can supply a first sample. Subsequent reports
      // must agree until a different node or a selected row establishes scope.
      return !sample || sample.node!==v.node || sample.turn!==turn ||
        (sample.thread===thread && sample.host===host);
    }
    if(!v.thread && !v.side){
      // An unmounted sidebar is not permission to keep showing the most
      // recent report when two threads share the same transcript UUID.
      for(const entry of history.values())if(entry.thread!==thread &&
          forTurn(entry,v) && !isChildThread(entry.thread) && !inSideUsageTab(entry.thread))return false;
      return true;
    }
    // A short sidebar ID can lag the transcript. Honor a previously
    // matched row, otherwise keep the first binding until the row catches up.
    if(v.thread && v.thread!==thread && retained(v))return false;
    return !sample || sample.tab!==v.tab || sample.node!==v.node || sample.turn!==turn || sample.thread===thread ||
      (v.host===host && sample.host!==host);
  }
  function retained(v){
    if(!v?.uuid)return null;
    if(v.thread)return forTurn(history.get(v.thread),v);
    // Detached windows have no row. Require an unambiguous UUID match.
    let found=null;
    for(const entry of history.values()){
      const data=forTurn(entry,v);
      if(!data)continue;
      if(!v.side && inSideUsageTab(data.thread))continue;
      if(isChildThread(data.thread) && !(v.side?.id && taskThread(data.host,v.side.id)===data.thread))continue;
      if(v.side?.work && mainSelection(v.side)===data.thread)continue;
      if(found || data.awaitingRow)return null;
      found=data;
    }
    return found;
  }
  function reading(){
    if(!listener)return displayed=null;
    if(deferred.length){
      for(const data of deferred)acceptReport(data);
      deferred.length=0;
    }
    if(!sample && !history.size)return displayed=null;
    const v=view||locate();
    if(sample && (sample.page!==v?.page || sample.node!==v?.node || sample.tab!==v.tab || (sample.row && !v.row) ||
        (!v.uuid && sample.row!==v.row) || !accepts(v,sample.thread,sample.turn,sample.host)))sample=null;
    const next=sample || retained(v);
    if(displayed && displayed.thread!==next?.thread)closeDetails();
    return displayed=next;
  }
  function cacheData(counts){
    if(!config.cacheHitRate)return null;
    const input=counts?.inputTokens, cached=counts?.cachedInputTokens;
    if(!Number.isSafeInteger(input) || !Number.isSafeInteger(cached) || cached<0 || cached>input)return null;
    return {input,cached,rate:input>0?cached/input*100:null};
  }
  const format=v=>v==null?'—':Math.round(v*10)/10+'%';
  let details=null;
  function closeDetails(){
    if(!details)return;
    details.trigger.removeAttribute('aria-describedby');
    mountedUsage.delete(details.panel);
    details.panel.remove();
    details.panel.replaceChildren();
    details=null;
    win.removeEventListener('keydown',dismiss,true);
    win.removeEventListener('resize',positionDetails);
    win.removeEventListener('blur',closeDetails);
    box?.removeEventListener('scroll',closeDetails);
  }
  function dismiss(ev){
    if(ev.key==='Escape' && !ev.isComposing){
      ev.preventDefault();ev.stopPropagation();closeDetails();
    }
  }
  function positionDetails(){
    if(!details)return;
    const {trigger,panel}=details;
    const r=trigger.getBoundingClientRect();
    if(!r.width || !r.height)return closeDetails();
    // This fixed portal and the composer may have different CSS zoom.
    // Measure in viewport units, then convert its own insets back to CSS px.
    const zoom=panel.currentCSSZoom || 1, gap=8*zoom;
    const side=sideRoot?.getBoundingClientRect();
    const limit=side?.width>=160?Math.min(innerWidth,side.width):innerWidth;
    const maxWidth=Math.max(0,limit/zoom-16)+'px';
    if(panel.style.maxWidth!==maxWidth)panel.style.maxWidth=maxWidth;
    const bounds=box.getBoundingClientRect();
    // Leave both the editor and the entire native toolbar accessible,
    // including when the model button is taller than the usage strip.
    const top=Math.min(innerHeight,bounds.top,r.top), bottom=Math.max(0,bounds.bottom,r.bottom);
    const above=top>=innerHeight-bottom;
    const space=(above?top:innerHeight-bottom)-2*gap;
    if(space<44*zoom)return closeDetails();
    const maxHeight=space/zoom+'px';
    if(panel.style.maxHeight!==maxHeight)panel.style.maxHeight=maxHeight;
    const {width:w,height:h}=panel.getBoundingClientRect();
    const frame=side?.width>=w?side:bounds;
    const start=Math.max(gap,frame.left), end=Math.min(innerWidth-gap,frame.right);
    const preferred=r.left+(r.width-w)/2;
    const x=end-start>=w?Math.max(start,Math.min(preferred,end-w)):preferred;
    setAttr(panel,'data-side',above?'top':'bottom');
    panel.style.left=Math.max(gap,Math.min(x,innerWidth-w-gap))/zoom+'px';
    panel.style.top=(above?top-h-gap:bottom+gap)/zoom+'px';
  }
  function updateDetails(){
    if(!details)return;
    for(const [scope,row] of Object.entries(details.rows)){
      const data=displayed?.[scope];
      usageText(row.value,format(data?.rate));
      usageText(row.tokens,data ? data.cached.toLocaleString('en-US')+' / '+data.input.toLocaleString('en-US') : '— / —');
      row.fill.style.width=(data?.rate??0)+'%';
      setAttr(row.item,'data-current',config.cacheScope===scope?'true':null);
    }
    positionDetails();
  }
  function bindDetails(trigger){
    trigger.tabIndex=0;
    const leave=ev=>{
      if(!details || trigger.matches(':focus-visible'))return;
      const next=ev.relatedTarget;
      if(!(next instanceof Node) || (!details.panel.contains(next) && !trigger.contains(next)))closeDetails();
    };
    function show(){
      if(details || disposed || !trigger.isConnected)return;
      const panel=el('div','cp-cache-details',el('div','cp-cache-heading',
        el('strong','',text('缓存命中率','Cache hit rate')),
        el('span','',text('已缓存 / 总输入 · token','Cached / input · tokens'))));
      panel.id=panelId;
      if(sideRoot)panel.dataset.cpScope='side';
      panel.setAttribute('role','tooltip');
      const rows={};
      for(const [scope,label] of [['session',text('会话累计','Session')],['request',text('本次请求','Latest request')]]){
        const value=el('strong'), tokens=el('span','cp-cache-tokens'), fill=el('i');
        const item=el('div','cp-cache-line',el('span','',label),value,tokens,el('span','cp-cache-track',fill));
        rows[scope]={item,value,tokens,fill};
        panel.append(item);
      }
      details={trigger,panel,rows};
      mountedUsage.add(panel);
      doc.body.append(panel);
      trigger.setAttribute('aria-describedby',panel.id);
      panel.onpointerleave=leave;
      win.addEventListener('keydown',dismiss,true);
      win.addEventListener('resize',positionDetails);
      win.addEventListener('blur',closeDetails);
      box.addEventListener('scroll',closeDetails,{passive:true});
      updateDetails();
    }
    trigger.onpointerenter=trigger.onfocus=show;
    trigger.onpointerleave=leave;
    trigger.onblur=closeDetails;
  }
  function onUsage(event){
    const msg=event.data;
    if(msg?.type!=='mcp-notification' || (msg.method!=='thread/tokenUsage/updated' && msg.method!=='turn/started' && msg.method!=='thread/started'))return;
    if(event.source!==win || event.origin!==win.location.origin || doc.hidden ||
       !box?.isConnected || disposed || !config.enabled)return;
    if(msg.method==='thread/started'){
      if(isChildThread(displayed?.thread))schedule();
      return;
    }
    const {threadId,turnId,turn,tokenUsage}=msg.params||{};
    const host=msg.hostId??'local', key=turnId || turn?.id;
    if(typeof host!=='string' || !/^[\w.:-]{1,160}$/.test(host) || typeof threadId!=='string')return;
    if(sideRoot && (!sideRoot.isConnected || !inScope(box) || inactiveSurface(box) ||
        sideRoot.closest(inactiveSide)))return;
    const thread=taskThread(host,threadId),id=thread.slice(host.length+1);
    if(typeof key!=='string' || !/^[\w-]{1,100}$/.test(key) ||
        !/^[\w-]{1,100}$/.test(id) && !(sideRoot && /^local-chatgpt:[\w-]{1,100}$/.test(id)))return;
    const slot=box, binding=generation;
    const data={host,thread,key,tab:tabId(),started:msg.method==='turn/started',
      at:performance.now(),received:usageOff};
    if(!data.started){
      // Session counts are inclusive. Context is estimated from one request.
      const {total,last,modelContextWindow:capacity}=tokenUsage||{};
      const used=count(last?.totalTokens)?last.totalTokens:
        count(last?.inputTokens) && count(last?.outputTokens)?last.inputTokens+last.outputTokens:null;
      data.context=config.contextCapsule && count(capacity) && capacity>0 && count(used)
        ? Math.min(100,used/capacity*100) : null;
      data.session=cacheData(total);
      data.request=cacheData(last);
      data.total=config.outputTps && count(total?.outputTokens)?total.outputTokens:null;
    }
    // Let already-queued DOM mutations invalidate the turn key first. Capture
    // timing at receipt, including bursts of synchronous host notifications.
    queueMicrotask(()=>{
      if(!listener || disposed || !config.enabled || binding!==generation || slot!==box || !box?.isConnected || doc.hidden)return;
      if(isHeld()){
        // Virtualized turns can change every frame. Keep only the most recent
        // numeric snapshots and resolve the final visible owner once on settle.
        if(deferred.length===64)deferred.shift();
        deferred.push(data);
        schedule();
      }else if(acceptReport(data) && !answering)schedule();
    });
  }
  function acceptReport({host,thread,key,tab,started,at,session,request,total,context,received}){
    if(sideRoot && tab!==tabId())return;
    // An opt-out can run after the event but before its microtask, or while
    // scrolling defers a report. A later opt-in cannot revive those counters.
    if(!started && received!==usageOff){
      if(received.cache!==usageOff.cache)session=request=null;
      if(received.context!==usageOff.context)context=null;
      if(received.speed!==usageOff.speed)total=null;
      if(!session && !request && total==null && context==null)return;
    }
    if(view && view.tab!==tab)invalidate();
    const saved=history.get(thread);
    if(started){
      // A start may precede the host's DOM commit. An exact next UUID can
      // retain the last readout. Never carry its TPS baseline into a new turn.
      if(saved && saved.tab===tab && taskUUID(key)){
        saved.nextTurn=key;
        return !view || view.key===key;
      }else if(sample?.thread===thread && !taskUUID(sample.turn) &&
          accepts(view||locate(),thread,key,host)){
        sample={...sample,turn:key,request:null,total:null,speed:null};
        return true;
      }
      return;
    }
    // A previously empty sidebar may have mounted its first selected row.
    // A cached keyed turn may also have moved to a hidden or Side Chat area.
    if(view && ((!sideRoot && !view.row && !view.uuid && (!view.key || sample?.thread!==thread) && selectedTaskRow(box)) ||
       (view.node && !validTurn(view.node))))invalidate();
    const v=view||locate();
    const visible=accepts(v,thread,key,host);
    // An early report for this turn can precede selection, including after
    // a host switch. Keep it under its own ID, never the active clock.
    if(!visible && !(v?.uuid && !v.side && v.key===key && v.thread!==thread &&
        !isChildThread(thread) && !inSideUsageTab(thread)))return;
    if(!v.uuid)context=null;
    const prev=visible && sample?.turn===key && sample.thread===thread && sample.tab===tab && sample.page===v.page &&
      sample.node===v.node && (v.uuid || sample.row===v.row) ? sample : null;
    let speed=null;
    if(config.outputTps && count(total) && count(prev?.total)){
      const elapsed=at-prev.at;
      // A cache-only update must not restart the output timer.
      if(total===prev.total){at=prev.at;speed=prev.speed;}
      // Bursts during reconnect are not meaningful timing samples.
      if(total>prev.total && elapsed>=250)speed=(total-prev.total)*1000/elapsed;
    }
    const prior=v.uuid?forTurn(saved,v):null;
    const data={thread,host,tab,turn:key,session:session??prior?.session??null,
      request:request??prior?.request??null,context:context??prior?.context??null,speed:speed??prior?.speed??null};
    if(saved?.turn===key && saved.tab===tab && saved.nextTurn && saved.nextTurn!==key)data.nextTurn=saved.nextTurn;
    if(saved?.turn===key && saved.early && saved.tab===tab)data.early=saved.early;
    if(!visible){
      data.awaitingRow=true;
      // A dropped turn/started can leave a different confirmed turn in the
      // cache. Retain only one additional numeric snapshot per thread.
      if(saved && prior!==saved)saved.early=data;
      else remember(data);
      return !v.thread;
    }
    if(v.uuid || (!taskUUID(saved?.turn) && v.thread && (session?.rate!=null || request?.rate!=null || speed!=null)))
      remember(data);
    sample={...data,page:v.page,node:v.node,row:v.row,total:config.outputTps?total:null,at};
    return true;
  }
  function unmount(){
    endRelay();
    closeDetails();
    size.disconnect();
    watched.clear();
    if(bar){
      mountedUsage.delete(bar);
      bar.remove();
      bar.replaceChildren();
      bar.style.removeProperty('--cp-pct');
    }
    bar=fields=renderMeter=null;
  }
  // Question mode lives on the host's composer anchor. Watch just this
  // attribute along its ancestor path. A question in another pane is local
  // to that pane. Keep consuming reports without measuring a hidden strip.
  const questions=new MutationObserver(checkQuestion);
  let answering=false, anchorParent;
  function checkQuestion(){
    const owner=box?.closest('[data-question-open]:not([data-question-open="false"])');
    const next=!!owner && (!sideRoot || sideRoot.contains(owner));
    if(next===answering)return;
    answering=next;
    if(answering)unmount();
    else schedule();
  }
  function watchQuestion(){
    questions.disconnect();
    anchorParent=box?.parentElement;
    if(!listener || !box){answering=false;return;}
    const scope=currentPage();
    for(let n=box;n;n=n.parentElement){
      questions.observe(n,{attributeFilter:['data-question-open']});
      if(n===scope)break;
    }
    checkQuestion();
  }
  function visibility(){
    if(doc.hidden)reset();
    else schedule();
  }
  function unlisten(){
    if(!listener)return;
    win.removeEventListener('message',onUsage);
    doc.removeEventListener('visibilitychange',visibility);
    listener=false;
  }
  function release(){
    unlisten();
    if(registeredTab){sideUsageTabs.delete(registeredTab);registeredTab=null;}
    answering=false;
    questions.disconnect();anchorParent=null;
    if(disposed || !config.enabled){
      history.clear();
      if(!sideRoot)sideUsageHistory=new WeakMap();
    }
    reset();unmount();box=null;flags='';
  }
  function apply(next){
    const options=[preferences.hideNativeRing,config.contextCapsule,config.cacheHitRate,config.cacheScope,config.outputTps,config.language,de.lang].join('/');
    if(box===next && flags===options && revisions===usageOff){
      if(listener && anchorParent!==box?.parentElement)watchQuestion();
      if(view && view.page!==currentPage())invalidate();
      else checkView();
      return;
    }
    if(box!==next)release();
    else unmount();
    deferred.length=0;
    box=next;flags=options;
    const needed=config.cacheHitRate || config.outputTps || config.contextCapsule;
    if(!needed || !config.enabled){
      history.clear();
      if(!sideRoot)sideUsageHistory=new WeakMap();
    }
    const forgetSpeed=!config.outputTps || revisions.speed!==usageOff.speed;
    const forgetCache=!config.cacheHitRate || revisions.cache!==usageOff.cache;
    const forgetContext=!config.contextCapsule || revisions.context!==usageOff.context;
    if(forgetSpeed || forgetCache || forgetContext){
      for(const row of [...history.values(),sample])for(const data of [row,row?.early]){
        if(!data)continue;
        if(forgetSpeed)data.total=data.speed=null;
        if(forgetCache)data.session=data.request=null;
        if(forgetContext)data.context=null;
      }
    }
    revisions=usageOff;
    if(!box)return;
    // The task clock also needs these exclusions with all counters off.
    if(sideRoot && !registeredTab){
      registeredTab=sideRoot.closest(tabPanel);
      if(registeredTab)sideUsageTabs.add(registeredTab);
    }
    if(sideRoot && needed)sideUsageHistory.set(sideRoot,{history,revisions});
    if(needed!==listener){
      if(needed){
        listener=true;
        win.addEventListener('message',onUsage);
        doc.addEventListener('visibilitychange',visibility);
      }else{
        unlisten();
        reset();
      }
    }
    watchQuestion();
    schedule();
  }
  // A hidden ring keeps its native geometry, but has no invisible hit target.
  // Relay hover only. Never synthesize activation, focus, keyboard or clicks.
  function relay(node,type){
    const r=node.getBoundingClientRect();
    node.dispatchEvent(new PointerEvent(type,{bubbles:type!=='pointerleave',cancelable:true,pointerType:'mouse',
      clientX:r.left+r.width/2,clientY:r.top+r.height/2}));
  }
  function endRelay(){
    if(!relayed)return;
    const node=relayed;
    relayed=null;
    relay(node,'pointerout');relay(node,'pointerleave');
  }
  function build(){
    // A cloned host shell can contain a detached copy of our old strip.
    // It carries neither listeners nor a fresh identity. Never adopt it.
    box.querySelectorAll(':scope > .cp-usage').forEach(clearUsageClones);
    fields={};
    bar=el('span','cp-usage');
    bar.dataset.cpStats='collapsed';
    if(sideRoot)bar.dataset.cpScope='side';
    bar.setAttribute('role','group');
    bar.setAttribute('aria-label',sideRoot?text('侧聊用量','Side Chat usage'):text('对话用量','Conversation usage'));
    const add=(name,label,hint,suffix=false)=>{
      const value=el('b','', '—');
      const caption=el('span','',label);
      const part=el('span','cp-usage-'+name,...(suffix?[value,caption]:[caption,value]));
      if(name==='cache')bindDetails(part);
      else part.title=hint;
      fields[name]=value;
      bar.append(part);
      return part;
    };
    if(config.cacheHitRate)add('cache',text('缓存','Cache'));
    if(config.outputTps)add('speed','TPS',text(
      '最近两次用量回报之间的平均输出速度，含等待时间','Output tokens per second between the latest two reports, including waits'),true);
    if(config.contextCapsule){
      const chip=add('context',text('上下文','Context'),'');
      chip.onpointerenter=()=>{
        if(!preferences.hideNativeRing || !renderMeter?.isConnected || chip.hasAttribute('data-cp-estimated'))return;
        relayed=renderMeter;
        relay(renderMeter,'pointerover');relay(renderMeter,'pointermove');
      };
      chip.onpointerleave=endRelay;
    }
    mountedUsage.add(bar);
    box.append(bar);
    size.observe(bar);
  }
  function render(meter,model,percent,band,estimated){
    if(!box || answering || !(config.contextCapsule || config.cacheHitRate || config.outputTps))return;
    if(!sideRoot && !meter && ((!model && !displayed) || !box.closest('[data-composer-placement="thread"],[data-thread-scroll-footer],[data-thread-find-composer]'))){
      unmount();return;
    }
    if(!bar?.isConnected){unmount();build();}
    if(renderMeter!==meter || estimated)endRelay();
    renderMeter=meter;
    usageText(fields.context,format(percent));
    usageText(fields.cache,format(displayed?.[config.cacheScope]?.rate));
    const rate=displayed?.speed;
    usageText(fields.speed,rate==null?'—':rate<0.1?'<0.1':rate.toFixed(rate<100?1:0));
    setAttr(bar,'data-cp-band',band);
    if(fields.context){
      const chip=fields.context.parentElement;
      const title=estimated?text('根据最近一次请求的 token 数和上下文窗口估算','Estimated from the last request and context window')
        : text('当前上下文用量','Current context usage');
      setAttr(chip,'data-cp-estimated',estimated?'':null);
      setAttr(chip,'title',meter && preferences.hideNativeRing && !estimated?null:title);
      setAttr(chip,'aria-label',estimated?text('上下文估计用量 ','Estimated context usage ')+format(percent):null);
      bar.style.setProperty('--cp-pct',(percent??0)+'%');
    }
    // Resizing a label can move a fixed-size ring sideways. Observe those
    // controls and the editor viewport, never the paragraphs being edited.
    const actions=box.querySelectorAll(usageActions);
    const inputs=[...box.querySelectorAll(usageInputs)].filter(n=>{
      const parent=n.parentElement.closest(usageInputs);
      return !parent || !parent.offsetWidth || !parent.offsetHeight;
    });
    watchControls([...(meter?[meter]:[]),...actions,...inputs,...box.querySelectorAll('[data-composer-body],[data-composer-trailing-controls]')]);
    const ring=meter?.getBoundingClientRect();
    const slot=ring?.width && ring.height?ring:model?.getBoundingClientRect();
    const rect=box.getBoundingClientRect();
    const zoom=box.currentCSSZoom || 1;
    const overlaps=(a,b,gap=0)=>a.width && a.height && a.right>b.left-gap && a.left<b.right+gap &&
      a.bottom>b.top && a.top<b.bottom;
    const hit=(items,area,gap)=>items.some(n=>overlaps(n.getBoundingClientRect(),area,gap));
    let inline=false, crowded=false;
    if(slot?.width && slot.height && (!sideRoot || box.clientWidth>=480) && getComputedStyle(box).position!=='static'){
      const y=slot.top+slot.height/2;
      // DOMRects include cumulative CSS zoom. Insets and scroll offsets are
      // local CSS px. Check the whole editing area, including ghost text.
      const right=slot.left-9*zoom, left=right-bar.offsetWidth*zoom;
      const area={left,right,top:y-12*zoom,bottom:y+12*zoom};
      crowded=hit(inputs,area,6*zoom);
      inline=!crowded && left>rect.left+9*zoom && right<rect.right &&
        area.top>=rect.top && area.bottom<=rect.bottom && !hit([...actions],area,6*zoom);
      if(inline){
        bar.style.left=(right-rect.left)/zoom-box.clientLeft+box.scrollLeft+'px';
        bar.style.top=(y-rect.top)/zoom-box.clientTop+box.scrollTop+'px';
      }
    }
    if(!inline){
      bar.style.removeProperty('left');bar.style.removeProperty('top');
      if(!crowded || sideRoot){
        // Most multi-line composers can grow in normal flow. A fixed-height
        // toolbar or a flex row might overlap even this fallback. Yield then.
        setAttr(bar,'data-cp-stats','row');
        const area=bar.getBoundingClientRect(), bounds=box.getBoundingClientRect();
        crowded=area.left<bounds.left-1 || area.right>bounds.right+1 ||
          area.top<bounds.top-1 || area.bottom>bounds.bottom+1 ||
          hit(inputs,area,0) || hit([...actions],area,0) || (meter && overlaps(meter.getBoundingClientRect(),area));
      }
    }
    if(crowded){closeDetails();endRelay();}
    setAttr(bar,'data-cp-stats',crowded?'collapsed':inline?'inline':'row');
    updateDetails();
  }
  return {apply,render,release,reading,invalidate,checkView,mainChanged};
}

function mountComposerControls(onPicker,sideRoot=null) {
  let expanded=false, held=false, pending=false;
  const usageBar=mountUsageCapsule(schedule,()=>held,sideRoot);
  let box, meter, tip, strip, frame=0, railDirty=false;
  const traySel='[data-composer-attachments]';
  const tileSel='[class~="group/composer-attachment"],[data-composer-attachment],.composer-attachment-surface';
  const controls='[data-composer-trailing-controls],[data-composer-body],'+usageGauge+','+usageActions;
  const otherGauge='button,[role="button"],[role="progressbar"],[data-dictation-button],[data-composer-voice-start],[data-stop-response],.ProseMirror,'+traySel+','+tileSel;
  const menuOpen=()=>!!box?.querySelector(':is('+menuTrigger+')[aria-expanded="true"]');
  const removeSel=':is(button,[role="button"]):is([aria-label*="移除"],[aria-label*="删除"],[aria-label*="刪除"],[aria-label*="Remove" i],[aria-label*="Delete" i],[title^="移除"],[title^="删除"],[title^="Remove" i],[data-attachment-remove],[data-testid*="remove-attachment"])';
  const marked=new Set();
  const resize=new ResizeObserver(()=>{railDirty=true;schedule();});
  const changes=new MutationObserver(events=>{
    // Layout stays coalesced when scrolling. Keyboard menu state must not
    // stay stale until the list settles, especially on trigger removal.
    if(held && preferences.continuousMotion && events.some(e=>
        e.attributeName==='aria-expanded' || (expanded && e.removedNodes.length))){
      const open=menuOpen();
      if(expanded!==open){expanded=open;onPicker(open);}
    }
    for(const ev of events) {
      if(ev.attributeName?.endsWith('-layout')){schedule();continue;}
      if (ev.target.closest?.('.ProseMirror,.cp-rig-mascot-actor,.cp-usage')) continue;
      const nodes=[...ev.addedNodes,...ev.removedNodes];
      const affects=selector=>ev.target.closest?.(selector) ||
        nodes.some(n=>n.nodeType===1 && (n.matches(selector)||n.querySelector(selector)));
      if (affects(traySel)) {railDirty=true;schedule();}
      else if(ev.target===box && [...ev.removedNodes].some(n=>n.nodeType===1 && n.matches('.cp-usage')))schedule();
      else if(ev.target===meter || affects(controls)) schedule();
    }
  });
  function schedule(){
    if(held){pending=true;return;}
    if(box && !frame && !disposed) frame=requestAnimationFrame(update);
  }
  function scrollHold(value){
    held=value;
    if(held && frame){
      cancelAnimationFrame(frame);frame=0;pending=true;
    }else if(!held && pending){
      pending=false;schedule();
    }
  }
  function unmarkTip(){
    if(tip)mountedUsage.delete(tip);
    tip?.removeAttribute('data-cp-context-panel');
    tip?.style.removeProperty('--cp-usage');
    tip=null;
  }
  function findGauge(selector){
    for(const node of box.querySelectorAll(selector)){
      if(!node.closest(otherGauge) && !inactiveSurface(node))return node;
    }
    return null;
  }
  function gauge() {
    const model=box.querySelector('[data-selected-reasoning-effort],[data-composer-navigation-target="reasoning"]');
    const trigger=findGauge(usageGauge) || findGauge(localizedGauge);
    if (meter!==trigger) {
      if(meter)mountedUsage.delete(meter);
      meter?.removeAttribute('data-cp-context');
      meter?.removeAttribute('data-cp-context-source');
      meter=trigger;
    }
    const label=meter?.getAttribute('aria-label') || '';
    const percentage=label.match(/(\d{1,3}(?:[.,]\d+)?)\s*[%％]/);
    const data=usageBar.reading();
    const estimated=!percentage && config.contextCapsule && data?.context!=null;
    const usage=percentage ? Math.min(100,Number(percentage[1].replace(',','.'))) : estimated?data.context:null;
    const band=usage>=92?'high':usage>=80?'near':'normal';
    if(meter){
      mountedUsage.add(meter);
      setAttr(meter,'data-cp-context',band);
      setAttr(meter,'data-cp-context-source',preferences.hideNativeRing?'prism':null);
    }
    usageBar.render(meter,model,usage,band,estimated);
    const current=!percentage ? null : (meter.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean)
      .map(id=>doc.getElementById(id)).find(n=>n?.matches('[role="tooltip"]:not([hidden])')) || null;
    // Read expansion from the current box so dismissed or replaced triggers
    // (including keyboard-opened permissions) cannot leave the optics on hold.
    // Descriptions may persist after hover. Only expanded menus warrant
    // a sustained hold. Tooltip changes get the short transition budget.
    const open=menuOpen();
    if (open!==expanded || tip!==current) {expanded=open;onPicker(open);}
    if (tip!==current) { unmarkTip(); tip=current; }
    if (!tip) return;
    mountedUsage.add(tip);
    setAttr(tip,'data-cp-context-panel',band);
    tip.style.setProperty('--cp-usage',usage+'%');
  }

  function mark(el,attr){
    marked.add(el);
    setAttr(el,'data-cp-'+attr,'');
  }
  function clearRail(){
    for(const el of marked) {
      for(const key of ['rail','tile','thumb','remove','remove-wrap']) el.removeAttribute('data-cp-'+key);
      el.style.removeProperty('--cp-thumb-size');
    }
    marked.clear();
  }
  function reveal(tile){
    if(!strip || !tile || strip.scrollWidth<=strip.clientWidth) return;
    const outer=strip.getBoundingClientRect(), inner=tile.getBoundingClientRect();
    const shift=inner.right>outer.right-9 ? inner.right-outer.right+10 :
      inner.left<outer.left+9 ? inner.left-outer.left-10 : 0;
    if (Math.abs(shift)>1) strip.scrollBy({left:shift,behavior:'instant'});
  }
  function rail() {
    const tray=box.querySelector(traySel);
    const nodes=tray?[...tray.querySelectorAll(tileSel)]:[];
    const markers=nodes.filter(n=>!n.parentElement?.closest(tileSel) && n.getClientRects().length);
    if (!markers.length && tray) {
      for(const img of tray.querySelectorAll('img,video')) {
        const card=img.parentElement;
        if(img.offsetWidth>=60 && card && card!==tray &&
          !card.hasAttribute('data-composer-attachments-scroll-container') &&
          card.querySelectorAll('img,video').length===1) markers.push(card);
      }
    }
    // A preview and its remove button can be siblings. Use a separate
    // containing block per card, never the row shared by multiple previews.
    const tiles=[...new Set(markers.map(n=>{
      for(let outer=n.parentElement;outer && outer!==tray && !outer.hasAttribute('data-composer-attachments-scroll-container');outer=outer.parentElement){
        if (n.querySelector(removeSel) || markers.some(m=>m!==n && outer.contains(m))) break;
        if (outer.querySelector(removeSel) && outer.offsetWidth<=n.offsetWidth+18) return outer;
      }
      return n;
    }))];
    const tail=tiles.at(-1);
    // A removal or a responsive resize can change the last visible card
    // without adding a new attachment. Preserve the user's scroll position.
    const added=tail && !marked.has(tail);
    // Width measurements must start from the host's own boxes after removal.
    clearRail();
    if(!tail) {
      if(strip) resize.unobserve(strip);
      strip=null;
      return;
    }
    let row=tail.parentElement;
    while (row!==tray && !tiles.every(el=>row.contains(el))) row=row.parentElement;
    let viewport=tray.querySelector('[data-composer-attachments-scroll-container]');
    for(let el=row;el && el!==tray;el=el.parentElement) {
      if (/^(auto|scroll)$/.test(getComputedStyle(el).overflowX)) {viewport=el;break;}
    }
    viewport ||= row;
    if(strip!==viewport) {
      if(strip) resize.unobserve(strip);
      strip=viewport;
      resize.observe(strip);
    }
    const rowStyle=getComputedStyle(row);
    const gap=parseFloat(rowStyle.columnGap)||8;
    const inset=Math.max(12,parseFloat(rowStyle.paddingInlineStart)||0,parseFloat(rowStyle.paddingInlineEnd)||0);
    const count=Math.min(6,tiles.length);
    const space=Math.min(strip.clientWidth||box.clientWidth,tray.clientWidth||box.clientWidth,box.clientWidth);
    const dim=Math.max(76,Math.floor((space-2*inset-gap*(count-1)-4)/count));
    const records=tiles.map(tile=>{
      const rect=tile.getBoundingClientRect();
      const square=rect.width>=60 && rect.width<190 && Math.abs(rect.width-rect.height)<16;
      const staticTile=getComputedStyle(tile).position==='static';
      const targets=[];
      // Only shrink square media, never a rectangular file name, chip or control.
      if (square && rect.width>dim) {
        for(let el=tile;el && el!==row;el=el.parentElement) {
          const r=el.getBoundingClientRect();
          if(Math.abs(r.width-rect.width)<6 && Math.abs(r.height-rect.height)<6) targets.push(el);
        }
      }
      const remove=tile.querySelector(removeSel) ||
        [...tile.querySelectorAll('button[aria-label],[role="button"][aria-label]')].find(n=>{
          const r=n.getBoundingClientRect();
          return r.width>0 && r.width<=32 && r.height<=32 && getComputedStyle(n).position==='absolute';
        });
      const wrapper=remove?.parentElement;
      const absolute=wrapper && wrapper!==tile && getComputedStyle(wrapper).position==='absolute' &&
        wrapper.offsetWidth<=40 && wrapper.offsetHeight<=40;
      return {tile,targets,remove,staticTile,cover:absolute?wrapper:null};
    });
    mark(strip,'rail');
    for(const {tile,targets,remove,cover,staticTile} of records) {
      mark(tile,'tile');
      if (staticTile) setAttr(tile,'data-cp-tile','relative');
      for(const node of targets) {
        mark(node,'thumb');
        node.style.setProperty('--cp-thumb-size',dim+'px');
      }
      if(remove) mark(remove,'remove');
      if(cover) mark(cover,'remove-wrap');
    }
    if (added) reveal(tail);
  }
  function update(){
    frame=0;
    if (!box?.isConnected || disposed) return;
    gauge();
    if (railDirty) {railDirty=false;rail();}
  }
  function focus(ev) {
    const tile=ev.target.closest?.('[data-cp-tile]');
    if(tile && strip?.contains(tile)) reveal(tile);
  }
  function release(){
    cancelAnimationFrame(frame);frame=0;
    changes.disconnect();resize.disconnect();
    usageBar.release();
    box?.removeEventListener('focusin',focus);
    win.removeEventListener('resize',schedule);
    if(meter)mountedUsage.delete(meter);
    meter?.removeAttribute('data-cp-context');
    meter?.removeAttribute('data-cp-context-source');
    clearRail();unmarkTip();
    box=meter=strip=null;expanded=false;
  }
  function apply(next) {
    if (box===next) {usageBar.apply(box);return;}
    release();
    if(!next) return;
    box=next;
    clearUsageClones(box);
    usageBar.apply(box);
    railDirty=true;
    changes.observe(box,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-describedby','aria-label','aria-expanded',
      'data-visible-attachments','data-composer-layout','data-composer-input-layout','data-rich-text-layout']});
    resize.observe(box);
    win.addEventListener('resize',schedule,{passive:true});
    box.addEventListener('focusin',focus);
    // The capsule can already have scheduled its first measurement. Coalesce
    // that work, but always mount an incoming composer during an active scroll.
    if(config.performanceMode && !held)schedule();
    else {if(frame)cancelAnimationFrame(frame);update();}
  }
  return {apply,scrollHold,destroy:release,turnChanged:usageBar.invalidate,checkView:usageBar.checkView,
    mainChanged:usageBar.mainChanged};
}
