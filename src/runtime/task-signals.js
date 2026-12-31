/* Codex Prism R10 · Modified 2026-12-31 · GPL-3.0-only · See NOTICE
 * Composer requests and explicit summary controls adapted from XiGuaOhh v0.4.9. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-30 by XiGuaOhh. */
/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
/* Codex Prism R8 · Modified 2026-12-28 · GPL-3.0-only · See NOTICE */
/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-20. Rendering optimizations by wmy5555 (#13). */
/* Codex Prism · GPL-3.0-only · 2026-12-14 · Modified 2026-12-18 */
/* Codex Prism · GPL-3.0-only · modified for macOS 2026-12-17
 * Observe controls and state attributes in the active conversation only.
 * A disappearing Stop button alone is not evidence of a successful reply. */
const stopControl = '[data-stop-response],button:is([aria-label="停止"],[aria-label^="停止生成"],[aria-label^="停止响应"],[aria-label^="停止任务"],[aria-label^="中断"],[aria-label="Stop" i],[aria-label^="Stop generating" i],[aria-label^="Stop response" i],[aria-label^="Interrupt" i])';
const taskFailure='[data-turn-error]:not([data-turn-error="false"]),[data-response-error]:not([data-response-error="false"]),[data-turn-status="error"],[data-turn-status="failed"]';
const taskError=taskFailure+',[role="alert"]:is([data-variant="error"],[data-type="error"])';
const taskStop = '[data-turn-status="cancelled"],[data-turn-status="canceled"],[data-turn-status="interrupted"],[data-turn-status="stopped"]';
const taskDone = '[data-final-response="true"],[data-turn-status="completed"]';
const taskTerminal=[taskDone,taskStop,taskError].join(',');
// Explicit turn flags can arrive before the host removes Stop. A nested
// generic alert may describe a recoverable tool error, so wait in that case.
const explicitEnd=[taskStop,taskFailure,'[data-turn-status="completed"]'].join(',');
// macOS exposes state on the transcript, its parent, or an inner surface.
const nativeTurn='[data-talvt-turn-state]';
const nativeActive='[data-talvt-turn-state="in_progress"],[data-talvt-turn-state="waiting_for_approval"]';
const taskApprovalNode='[data-codex-approval-surface],[data-approval-pending],[data-approval-request],[data-approval-prompt],[data-turn-status="waiting_for_approval"]';
const taskApproval=':is([data-codex-approval-surface="true"],[data-approval-pending="true"],[data-approval-request],[data-approval-prompt],[data-turn-status="waiting_for_approval"]):not([hidden],[inert])';
const taskLiveMarker=nativeActive+','+taskApproval;
const taskRequestCard='[data-composer-request-card]';
const taskRequestScope='[data-codex-composer-root],[data-composer-placement],[data-thread-composer-backdrop]';
const taskRequestMarkers=taskRequestCard+',[data-request-input-submit]';
const taskRequestAction='[data-request-input-submit]:not([data-request-input-submit="false"]),[data-codex-approval-surface]:not([data-codex-approval-surface="false"])';
const taskDiffLabel='button.text-size-chat > span.truncate-text:first-child';
const taskContent='[data-markdown-text-style],[data-user-message-bubble],[data-conversation-role="user"],[data-code-block],[data-tool-output],pre,.ProseMirror';
const taskDetails=[taskDiffLabel,'[data-turn-summary-slot]','[data-turn-disclosure-button]','[data-tool-kind]','[data-activity-text-slot]','[data-test-status]','[data-changed-file-count]','[data-changed-file]'].join(',');
const needsTaskDetails=()=>!doc.hidden && (config.taskIsland || (config.petWorkbench && config.mascot.enabled && moving()));
// Draft actions may keep an observed task alive, but can't start one.
const draftControl='button:is([aria-label="引导"],[aria-label="引導"],[aria-label="Steer" i],[aria-label="排队"],[aria-label="排隊"],[aria-label="Queue" i])';
const taskControls=stopControl+','+draftControl;
const taskMarkers=[nativeTurn,taskControls,taskTerminal,taskApproval,taskRequestMarkers,'[data-turn-transcript]','[data-turn-status]'].join(',');

function taskPage(box,pane){
  return box?.closest('[data-app-shell-active-page="true"]') || pane;
}
const taskRow='[data-app-action-sidebar-thread-selected="true"][data-app-action-sidebar-thread-id]';
const taskKeyNode='[data-content-search-turn-key],[data-turn-transcript][data-turn-id]';
const taskKey=node=>node?.dataset.contentSearchTurnKey || node?.dataset.turnId;
const taskTurnKey=turn=>taskKey(turn?.closest('[data-content-search-turn-key]')) || taskKey(turn);
const taskUUID=id=>typeof id==='string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id);
function taskThread(host,id){
  if(typeof id!=='string' || !id || (host!=null && typeof host!=='string'))return '';
  // jjj-n, Codex Prism #27. Persistent can put local:<uuid> on the
  // durable sidebar while reporting just the UUID. Preserve host identity.
  if(host==='durable' && id.startsWith('local:') && taskUUID(id.slice(6)))id=id.slice(6);
  const prefix=(host||'local')+':';
  return id.startsWith(prefix) || (!host && id.includes(':')) ? id : prefix+id;
}
const rowThread=row=>taskThread(row?.dataset.appActionSidebarThreadHostId,row?.dataset.appActionSidebarThreadId);
// Only explicit desktop thread metadata can establish a subagent identity.
// Do not infer one from a shared turn, session tree, model name or fork.
const childThreads=new Set();
const isChildThread=scope=>childThreads.has(scope);
const trackChildren=()=>config.enabled && (config.taskIsland || config.cacheHitRate || config.outputTps || config.contextCapsule);
function mountChildThreads(onChild){
  listen(win,'message',event=>{
    const msg=event.data;
    if(msg?.type!=='mcp-notification' || msg.method!=='thread/started' || !trackChildren() ||
        event.source!==win || event.origin!==win.location.origin)return;
    const host=msg.hostId??'local',thread=msg.params?.thread;
    if(typeof host!=='string' || !/^[\w.:-]{1,160}$/.test(host) ||
        typeof thread?.id!=='string' || !/^[\w.:-]{1,256}$/.test(thread.id))return;
    if(thread.source?.subAgent==null && !(taskUUID(thread.parentThreadId) && !thread.forkedFromId))return;
    const scope=taskThread(host,thread.id);
    const known=childThreads.delete(scope);
    childThreads.add(scope);
    if(childThreads.size>256)childThreads.delete(childThreads.values().next().value);
    if(!known)onChild(scope);
  });
  lifetime.signal.addEventListener('abort',()=>childThreads.clear(),{once:true});
}
// A nested worker, diff or preview in a right-hand tab can expose the same
// task markers as the main transcript. It never owns the main task clock.
const taskVisible=node=>!!node && !inactiveSurface(node) &&
  !node.closest('[data-work-side-chat="true"],[role="tabpanel"][data-app-shell-tab-panel-controller="right"]');
function selectedTaskRow(box){
  const frame=box?.closest('[data-app-shell-frame]')||doc;
  const row=frame.querySelector(taskRow);
  if(!row || taskVisible(row))return row;
  return Array.from(frame.querySelectorAll(taskRow)).find(taskVisible);
}
function latestTranscript(page,cached){
  if(cached && page.contains(cached) && taskVisible(cached))return cached;
  const turns=page.querySelectorAll('[data-turn-transcript]');
  for(let i=turns.length-1;i>=0;i--)if(taskVisible(turns[i]))return turns[i];
}
function taskEvidence(root,selector){
  if(!root)return;
  if(root.matches(selector))return root;
  const usable=n=>{
    if(!taskVisible(n) || n.closest(taskContent))return false;
    if(selector!==taskApproval)return true;
    if(n.closest('[inert],[data-question-open="false"]'))return false;
    // Composer cards are checked by awaitingInput. Older clients can
    // instead mount a visible approval inside the current transcript.
    return !n.closest(taskRequestCard) ||
      (root.hasAttribute('data-turn-transcript') && n.checkVisibility({visibilityProperty:true}));
  };
  const first=root.querySelector(selector);
  if(!first || usable(first))return first;
  return Array.from(root.querySelectorAll(selector)).find(usable);
}
const hasApproval=root=>!!taskEvidence(root,taskApproval);

function taskActivity(slot,waiting,test,kind) {
  const caption=slot?.textContent?.trim().slice(0,60)||'';
  if(waiting || /^(?:等待(?:批准|授权|确认)|Waiting for (?:approval|permission))/i.test(caption))return 'approval';
  if(test==='running' || kind==='test' || /^(?:正在(?:运行)?测试|Running tests|Testing\b)/i.test(caption))return 'testing';
  if(['edit','write','apply_patch'].includes(kind) || /^(?:正在(?:编辑|修改|写入)|Editing\b|Writing\b)/i.test(caption))return 'editing';
  if(['shell','command','exec_command'].includes(kind) || /^(?:正在运行|Running\b)/i.test(caption))return 'running';
  return 'working';
}
// Collect explicit turn metrics in one traversal. Read only the dedicated
// status caption and summary labels. Message text and tool output stay private.
function readTaskDetails(turn,busy,waiting,watchActivity) {
  let slot,kind,summary,disclosure,diff,status,raw,changed;
  function collect(node){
    if(node!==turn && (!taskVisible(node) || node.closest(taskContent)))return;
    const data=node.dataset;
    if(data.turnSummarySlot!=null || data.turnDisclosureButton!=null){
      if(node.matches('button[data-turn-disclosure-button]'))disclosure=node;
      const button=data.turnSummarySlot!=null && node.querySelector('button[aria-label]');
      const label=node.getAttribute('aria-label') || (button && taskVisible(button) &&
        !button.closest(taskContent) && button.getAttribute('aria-label'));
      if(label)summary=label;
    }
    if(node.matches(taskDiffLabel))diff=node;
    if(data.testStatus!=null)status=data.testStatus;
    if(data.changedFileCount!=null)raw=data.changedFileCount;
    if(data.changedFile)(changed??=new Set()).add(data.changedFile);
    if(data.activityTextSlot!=null)slot=node;
    if(data.toolKind!=null)kind=data.toolKind;
  }
  if(turn){
    for(const node of turn.querySelectorAll(taskDetails))collect(node);
    collect(turn);
  }
  // A diff's explicit total wins over the last tool's count. Never infer
  // edits from a generic number (e.g. “Read 3 files”) or arbitrary prose.
  const total=diff?.textContent?.trim().match(/^(?:此智能体修改了\s*(\d{1,5}|一)\s*个文件|This agent changed (\d{1,5}|a) files?)$/i);
  const caption=(summary || disclosure?.textContent || '').trim().slice(0,160);
  const count=caption.match(/(?:已(?:更改|编辑|修改)了?\s*|编辑了\s*|\b(?:changed|edited|modified)\s+)(\d{1,5}|一|a)\s*(?:个文件|files?\b)/i) ||
    caption.match(/(\d{1,5})\s*(?:个文件已(?:更改|修改)|files? (?:changed|modified)\b)/i);
  const test=['failed','passed','running'].includes(status)?status:'';
  const value=total?.[1] ?? total?.[2] ?? count?.[1];
  raw??=/^(一|a)$/i.test(value)?'1':value;
  const files=/^\d{1,5}$/.test(raw) ? Number(raw) : changed?.size||0;
  let activity='working';
  if(busy) {
    watchActivity(slot,waiting,test,kind,disclosure,diff);
    activity=taskActivity(slot,waiting,test,kind);
  }
  return {activity,files,test};
}
function mountTaskSignals(rescan) {
  let owner,page,tracking,initialFinal,ended,pending,cancelled,wasBusy,settle,expiry;
  let phase='idle',details={},slot,disclosure,diff,tailDirty=false,trackingKey;
  // Only a previously observed draft on this exact turn may resume after
  // returning to a cached page. A fresh Steer/Queue control proves nothing.
  let drafts=new WeakMap();
  // Changing a progress counter in the native activity caption often leaves
  // its displayed category unchanged. Compare only that slot. Structural and
  // terminal state changes still go through the main conversation observer.
  let captionWaiting,captionTest,captionKind;
  const activityObserver=new MutationObserver(changes=>{
    if(wasBusy && slot?.isConnected && tracking?.contains(slot) && taskVisible(slot) &&
       !slot.closest(taskContent) &&
       changes.every(c=>slot.contains(c.target) && (c.type==='characterData' || (c.addedNodes.length<=1 && c.removedNodes.length<=1 &&
         c.addedNodes[0]?.nodeType!==1 && c.removedNodes[0]?.nodeType!==1))) &&
       taskActivity(slot,captionWaiting,captionTest,captionKind)===details.activity)return;
    rescan();
  });
  function watchActivity(next,waiting,test,kind,button,total) {
    captionWaiting=waiting;captionTest=test;captionKind=kind;
    if(slot===next && disclosure===button && diff===total)return;
    activityObserver.disconnect();slot=next;disclosure=button;diff=total;
    for(const n of [slot,disclosure,diff])if(n)
      activityObserver.observe(n,{subtree:true,characterData:true,childList:true});
  }
  // Requests can replace the toolbar or sit alongside the editable surface.
  // Observe visibility only on the request's own short chain of ancestors.
  const cardObserver=new MutationObserver(rescan);
  let watched=[];
  function clearCards(){
    if(watched.length){cardObserver.disconnect();watched=[];}
  }
  function awaitingInput(){
    const root=owner.closest(taskRequestScope) || owner;
    if(!root.querySelector(taskRequestCard)){clearCards();return false;}
    const chain=new Set();
    let pendingInput=false;
    for(const action of root.querySelectorAll(taskRequestAction)){
      const card=action.closest(taskRequestCard);
      if(!card || (card.closest(taskRequestScope)||owner)!==root || card.closest(taskContent))continue;
      for(let n=action;n && !chain.has(n);n=n.parentElement){
        chain.add(n);
        if(n===root)break;
      }
      if(!pendingInput && taskVisible(action) && !action.closest('[inert],[data-question-open="false"]') &&
        action.checkVisibility({visibilityProperty:true}))pendingInput=true;
    }
    if(chain.size!==watched.length || watched.some(n=>!chain.has(n))){
      clearCards();
      watched=[...chain];
      for(const n of watched)cardObserver.observe(n,{attributeFilter:['hidden','inert','aria-hidden','class','style','data-question-open']});
    }
    return pendingInput;
  }
  function reset() {
    clearTimeout(settle); clearTimeout(expiry);
    tracking=initialFinal=ended=trackingKey=null;watchActivity(null);
    pending=cancelled=wasBusy=tailDirty=false;
    phase='idle';details={};
  }
  function finish(result) {
    const final=details;
    reset();
    phase=result;details=final;
    expiry=setTimeout(()=>{phase='idle';details={};rescan();},result==='stopped'?1050:2450);
  }
  listen(doc,'click',ev=>{
    if (wasBusy && owner?.contains(ev.target) && ev.target.closest?.(stopControl)) cancelled=true;
  },{capture:true});
  function read(composer,pane,cachedLast,refreshOnly=false) {
    const scope=taskPage(composer,pane);
    // The host can reuse the same editor while swapping cached pages.
    if(owner!==composer || page!==scope || (tracking?.isConnected &&
        (!scope?.contains(tracking) || !taskVisible(tracking)))){
      reset();clearCards();owner=composer;page=scope;
    }
    if(!config.enabled)drafts=new WeakMap();
    if(!owner || !pane || !config.enabled){clearCards();return {busy:false,phase:'idle'};}
    // The host can recycle the transcript while Stop stays visible. Retain
    // its key for a later remount, but release old progress text immediately.
    if(tracking && !tracking.isConnected){
      tracking=null;
      watchActivity(null);
      details={};
    }
    const visibleControl=selector=>Array.from(owner.querySelectorAll(selector)).some(b=>b.offsetWidth && taskVisible(b));
    const approval=awaitingInput() || hasApproval(owner);
    const control=approval || visibleControl(stopControl);
    const saved=drafts.get(scope);
    if(!control)ended=null;
    if(!control && !wasBusy && !pending && !saved){
      // Only the active tail can start a task. The history observer already
      // identified it in long chats. Native status can also wrap that node.
      const tail=typeof cachedLast!=='function' && cachedLast;
      const marker=tail && scope.contains(tail) && taskVisible(tail) ?
        tail.closest(nativeActive) || tail.matches(taskApproval) || tail.querySelector(taskLiveMarker) :
        scope.querySelector(taskLiveMarker);
      if(!marker)return {busy:false,phase,...details};
    }
    const last=refreshOnly && !tailDirty && tracking?.isConnected ? tracking :
      latestTranscript(scope,typeof cachedLast==='function'?cachedLast():cachedLast);
    tailDirty=!!tracking && last!==tracking;
    const id=taskTurnKey(last);
    if(last && last===tracking && trackingKey && id && id!==trackingKey)reset();
    const status=(last?.closest(nativeTurn) || taskEvidence(last,nativeTurn))?.dataset.talvtTurnState;
    const failed=status==='failed' || status==='error';
    const stopped=['cancelled','canceled','interrupted','stopped'].includes(status);
    // A native 'complete' alone doesn't confirm a successful answer.
    const terminal=stopped || failed || last?.matches(taskTerminal) || !!taskEvidence(last,explicitEnd);
    const running=status==='in_progress' && !terminal;
    if(ended && last===ended && terminal)return {busy:false,phase,...details};
    ended=null;
    const waiting=!cancelled && !terminal && (status==='waiting_for_approval' || hasApproval(last)) &&
      !taskEvidence(last,taskTerminal);
    // Virtualization may reveal an older, already completed turn. Only
    // accept a replacement's result if its known key agrees with ours.
    const other=trackingKey && id && trackingKey!==id;
    const turn=tracking?.isConnected ? tracking : last!==initialFinal && !other ? last : null;
    const resume=saved && saved.turn.deref()===turn && saved.id===id;
    const drafting=!control && !waiting && !running && !cancelled && (wasBusy || pending || resume) &&
      !!turn && turn===last && !terminal && visibleControl(draftControl) && !taskEvidence(turn,taskTerminal);
    if(drafting && !resume)drafts.set(scope,{turn:new WeakRef(turn),id});
    else if(!drafting && saved)drafts.delete(scope);
    const busy=(control || running || waiting || drafting) && !(terminal && last===turn && (wasBusy || pending));
    if (!busy && !wasBusy && !pending) return {busy,phase,...details};
    if (busy) {
      if (!wasBusy && !pending) {
        reset();
        if(last && !running && (terminal || taskEvidence(last,taskTerminal)))initialFinal=last;
      }
      clearTimeout(settle);
      pending=false;
      if(last && (!other || running || waiting) && (last!==initialFinal || running) && (running || waiting || !tracking ||
          taskEvidence(last,'[data-live-response-surface],[data-turn-status="running"]'))){
        tracking=last;trackingKey=id;tailDirty=false;
      }
      wasBusy=true;
      phase='working';
      if(needsTaskDetails())details=readTaskDetails(tracking,true,approval || waiting,watchActivity);
      else {details={};watchActivity(null);}
    } else {
      wasBusy=false;
      let result;
      if(cancelled || (turn===last && stopped) || taskEvidence(turn,taskStop))result='stopped';
      else if((turn===last && failed) || taskEvidence(turn,taskError))result='error';
      else if(taskEvidence(turn,taskDone))result='done';
      if(result){
        if(turn && config.taskIsland && !doc.hidden)details=readTaskDetails(turn,false);
        finish(result);
      }else if(!pending) {
        // The answer and Stop control may commit in separate frames.
        pending=true;
        settle=setTimeout(()=>{reset();rescan();},1100);
      }
      if(terminal && control)ended=last;
    }
    return {busy,phase,...details,turn:tracking};
  }
  function liveTranscript(node){
    if(node.matches(taskLiveMarker))return true;
    if(!node.hasAttribute('data-turn-transcript'))return false;
    for(const child of node.children)if(child.matches(taskLiveMarker))return true;
    return false;
  }
  function affectsTask(change){
    if(tracking && !tracking.isConnected)return true;
    if(tracking?.contains(change.target))return true;
    if(!tracking && (wasBusy || pending))return true;
    // Timeline recycling can involve hundreds of large subtrees. Only
    // inspect direct markers and first-level native wrappers on transcripts.
    for(const node of change.addedNodes){
      if(node.nodeType!==1)continue;
      // A placeholder may mount first and receive its native state on a
      // later frame. Invalidate the cached turn without reading any subtree.
      if(tracking){
        if(!(tracking.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING))continue;
        tailDirty=true;
      }
      if(liveTranscript(node))return true;
      if(node.hasAttribute('data-content-search-turn-key'))
        for(const child of node.children)if(liveTranscript(child))return true;
    }
    return false;
  }
  return {
    read,affectsTask,
    get lostControl(){return disclosure?.isConnected===false || diff?.isConnected===false ||
      watched.some(n=>!n.isConnected);},
    get turn(){return tracking;},
    get active(){return wasBusy || pending;},
    refresh:(composer,pane,cachedLast)=>read(composer,pane,cachedLast,true),
    destroy(){reset();clearCards();owner=page=null;if(disposed || !config.enabled)drafts=new WeakMap();}
  };
}
