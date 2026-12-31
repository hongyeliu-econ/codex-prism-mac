/* Codex Prism R10 · Modified 2026-12-31 · GPL-3.0-only · See NOTICE
 * Safe titlebar gaps adapted from XiGuaOhh v0.4.9 for the draggable Mac trigger. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-30 by XiGuaOhh. */
/* Codex Prism R8 · Modified 2026-12-28 · GPL-3.0-only · See NOTICE
 * Clock and layout work inspired by Codex Prism #24, stone1524 and XiGuaOhh. */
/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-24 by jjj-n. */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only
 * One passive view of the current turn. No click handlers on the app's
 * controls, no reading messages, no simulated sends or approvals. */
// A monotonic clock with a common epoch for the main and detached windows.
const taskNow=()=>performance.timeOrigin+performance.now();
function mountTaskClocks(isActive,onChange){
  const records=new Map();
  let nodes,channel,provisional,lastScope;
  // Reuse the mounted tab registry. Both Side Chat and worker timestamps
  // need an exact thread selection, even with a shared turn UUID.
  const isolated=scope=>scope && (isChildThread(scope) || inSideUsageTab(scope));
  const valid=id=>typeof id==='string' && /^[\w-]{1,100}$/.test(id);
  const validScope=id=>typeof id==='string' && /^[\w.:-]{1,256}$/.test(id);
  const fingerprint=id=>typeof id==='string' && /^[a-f0-9]{32}$/.test(id);
  const enabled=()=>config.enabled && config.taskIsland && !disposed;
  const plausible=at=>Number.isFinite(at) && at<=taskNow()+1000 && taskNow()-at<7*86400000;
  // Same-origin windows from this daemon only. Exchange fingerprints,
  // time and its source on discovery or correction, never a stream of ticks.
  async function token(id){
    const bytes=new TextEncoder().encode(instance+'\n'+id);
    const hash=await win.crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash,0,16),n=>n.toString(16).padStart(2,'0')).join('');
  }
  function send(record,ask){
    if(!channel || !record.token || isolated(record.scope) ||
       (!record.group && uniqueTurn(record.id)!==record))return;
    try{channel.postMessage({turn:record.token,group:record.group,at:record.at,reported:record.reported,ask});}
    catch{ /* An unavailable channel only disables synchronization. */ }
  }
  // A host timestamp beats either window's first observation, even if later.
  // Only compare time order among equally reliable sources.
  function correct(record,at,reported){
    if(record.reported!==reported ? !reported : at>=record.at)return false;
    record.at=at;record.reported=reported;
    onChange(record);
    return true;
  }
  function receive({data}){
    if(!enabled() || !fingerprint(data?.turn) || !plausible(data.at) || typeof data.ask!=='boolean' ||
        typeof data.reported!=='boolean' || (data.group!=='' && !fingerprint(data.group)))return;
    let match;
    for(const item of records.values()){
      if(item.token!==data.turn || isolated(item.scope))continue;
      if(!item.group && uniqueTurn(item.id)!==item)continue;
      // A detached conversation can lack a sidebar. Only a unique UUID
      // can bridge that gap. Never merge two known, different threads.
      if(item.group && data.group ? item.group!==data.group : !taskUUID(item.id))continue;
      if(match)return;
      match=item;
    }
    if(!match)return;
    // A sidebar-free window must retain the owner of an inherited start
    // before it can answer a third window.
    if(!match.group && data.group)match.group=data.group;
    const reported=data.reported===true;
    if(!correct(match,data.at,reported) && data.ask &&
        (match.reported!==reported || match.at<data.at))send(match,false);
  }
  async function connect(record){
    try{
      if(!win.BroadcastChannel || !win.crypto?.subtle || isolated(record.scope))return;
      if(!channel){
        channel=new win.BroadcastChannel('codex-prism:task-clock-v1:'+instance);
        channel.onmessage=receive;
      }
      const key=record.key;
      const [turn,group]=await Promise.all([token('turn:'+record.id),record.scope?token('thread:'+record.scope):'']);
      if(!enabled() || records.get(key)!==record || isolated(record.scope))return;
      // A detached view may already have inherited a peer clock when its
      // own host reports the start. Join those records only after verifying
      // that both windows identified the same owner.
      const detached=group && records.get('/'+record.id);
      if(detached && detached.group===group){
        records.delete(detached.key);
        if(isActive(detached)){
          Object.assign(detached,{key,scope:record.scope,confirmed:record.confirmed});
          records.set(key,detached);
          correct(detached,record.at,record.reported);
          record=detached;
        }else correct(record,detached.at,detached.reported);
      }
      record.token=turn;record.group=group;
      send(record,true);
    }catch{ /* Local clocks still work when window messaging is unavailable. */ }
  }
  // A UUID can arrive through the page or the start event first. A sidebar
  // row may still be showing the previous thread. Only bind an unambiguous
  // match, and never collapse two distinct owners reported by the host.
  function uniqueTurn(id){
    if(!taskUUID(id))return;
    let match;
    for(const item of records.values())if(item.id===id && !isolated(item.scope)){
      if(match)return;
      match=item;
    }
    return match;
  }
  function makeRoom(){
    if(records.size<64)return;
    // Closed background views can miss terminal events. Evict a notification
    // with no visible turn first, never the currently displayed task.
    let oldest;
    for(const item of records.values()){
      if(isActive(item))continue;
      if(!item.seen){records.delete(item.key);return;}
      oldest??=item;
    }
    if(oldest)records.delete(oldest.key);
  }
  function remember(scope,id,at,{fromHost=false,reported=false,rowLag=false}={}){
    const key=scope+'/'+id;
    let record=records.get(key);
    if(!record){
      const match=!isolated(scope) && uniqueTurn(id);
      // Never relabel an unowned clock that already learned a peer's owner.
      // Reconnect with the new scope and let the peer verify the fingerprint.
      if(match && (!scope || (!match.scope && !match.group) ||
          (fromHost && !match.confirmed && match.rowLag) ||
          (!fromHost && rowLag && match.confirmed && !match.seen))){
        record=match;
        if(record.scope && scope)record.laggingRow=fromHost?record.scope:scope;
        if(scope && (fromHost || !record.scope)){
          records.delete(record.key);
          record.key=key;record.scope=scope;
          record.token=record.group=null;
          records.set(key,record);
          connect(record);
        }
      }
    }
    if(!record){
      record={key,scope,id,at,reported,rowLag};
      makeRoom();
      records.set(key,record);
      connect(record);
    }else if(correct(record,at,reported))send(record,false);
    if(fromHost)record.confirmed=true;
    return record;
  }
  listen(win,'message',event=>{
    const msg=event.data;
    if(msg?.type!=='mcp-notification' || (msg.method!=='turn/started' && msg.method!=='turn/completed') || !enabled() ||
       event.source!==win || event.origin!==win.location.origin)return;
    const {threadId,turnId,turn,startedAtMs,startedAt}=msg.params||{};
    const id=turnId || turn?.id;
    if(!valid(id) || !validScope(threadId) || (msg.hostId!=null && !validScope(msg.hostId)))return;
    const scope=taskThread(msg.hostId,threadId);
    if(!validScope(scope))return;
    if(msg.method==='turn/completed'){
      const record=records.get(scope+'/'+id);
      // Keep the visible clock until the host renders its final state.
      if(record && !isActive(record))records.delete(record.key);
      return;
    }
    const raw=turn?.startedAtMs ?? turn?.startedAt ?? startedAtMs ?? startedAt;
    const at=Number.isFinite(raw) && raw<1e11?raw*1000:raw;
    const reported=plausible(at);
    const record=remember(scope,id,reported?Math.min(at,taskNow()):taskNow(),{fromHost:true,reported});
    if(provisional && isActive(provisional) && provisional.scope===scope && (!provisional.id || provisional.id===id)){
      provisional.id=id;
      correct(provisional,record.at,reported);
    }
  });
  function resolve(box,turn,previous){
    if(!enabled())return previous || {at:taskNow()};
    const id=taskTurnKey(turn);
    nodes??=new WeakMap();
    const saved=nodes.get(turn);
    const row=selectedTaskRow(box),thread=rowThread(row);
    const scope=validScope(thread)?thread:'';
    const rowLag=!!scope && scope===lastScope && (!previous || previous.id!==id) && saved?.id!==id;
    lastScope=scope;
    if(saved && saved.id===id && records.get(saved.key)===saved && (saved.scope===scope ||
        (!scope && saved===previous && !isolated(saved.scope)) ||
        (taskUUID(id) && (!scope || scope===saved.laggingRow) && uniqueTurn(id)===saved)))return saved;
    // The Stop button can appear before its transcript. Carry that provisional
    // start into the first identifiable turn, never into a different one.
    const detached=saved?.id===id && saved?.observedAt && (!scope || scope===saved.laggingRow) && isolated(saved.scope);
    const at=detached?saved.observedAt:previous && !previous.id && previous.scope===scope?previous.at:taskNow();
    if(!valid(id)){
      const view=taskPage(box,box.closest('main')||box);
      if(!turn && previous?.scope===scope)return previous;
      if(saved && !saved.id && saved.view===view && saved.scope===scope)return saved;
      if(!turn && scope){
        // A switch may mount the editor first. Only borrow a start when the
        // selected thread has exactly one unseen host event. Never use that
        // estimate to re-key another turn when the transcript arrives.
        const starts=[...records.values()].filter(item=>item.scope===scope && item.confirmed && !item.seen);
        if(starts.length===1)return starts[0];
      }
      if(!turn)return provisional={scope,at};
      const fallback={scope,view,at};
      nodes.set(turn,fallback);
      return fallback;
    }
    let shortView;
    if(!taskUUID(id)){
      // Short IDs can repeat. A still-mounted cached page and the same
      // old sidebar row are evidence that the selection hasn't caught up.
      // Keep this view local until the host identifies its owner.
      const view=taskPage(box,box.closest('main')||box);
      const prior=scope && records.get(scope+'/'+id);
      const mounted=prior?.pageRef?.deref();
      if(!scope || (mounted?.isConnected && mounted!==view && prior.rowRef?.deref()===row)){
        if(saved?.id===id && saved.view===view)return saved;
        const local={id,view,at};
        nodes.set(turn,local);
        return local;
      }
      shortView=view;
    }
    const record=remember(scope,id,at,{rowLag});
    if(shortView){
      record.pageRef=new WeakRef(shortView);
      record.rowRef=new WeakRef(row);
    }
    record.seen=true;
    record.observedAt??=at;
    nodes.set(turn,record);
    return record;
  }
  function finish(record,turn){
    if(record?.key && records.get(record.key)===record)records.delete(record.key);
    if(turn)nodes?.delete(turn);
  }
  function clear(){
    channel?.close();channel=null;
    records.clear();nodes=provisional=lastScope=null;
  }
  return {resolve,finish,clear};
}
function mountTaskFeedback(away=()=>false) {
  let box,pane,bar,chip,label,clock,meta,glyph,beam,flowAnim,enter,expiry,clockTimer;
  let live={phase:'idle'}, demo, started=0, stamp='', lastPhase='idle', placed=false;
  const size=new ResizeObserver(entries=>{
    if(!bar && entries.some(e=>e.target.matches(header) && e.contentRect.width && taskVisible(e.target)))watchHeader();
    position();
  });
  const headControls='button,a,input,h1,[role="button"],[role="tab"],[role="menubar"],[data-tab-id]';
  const header='[data-app-shell-titlebar]';
  const menu=':is([data-app-shell-application-menu-bar],.h-toolbar-sm,[class~="h-(--app-shell-application-menu-height)"]):has(> [role="menubar"])';
  let menuRow,trigger,placeFrame=0;
  const controls=new Map();
  function reposition(){
    if(chip && !placeFrame)placeFrame=requestAnimationFrame(position);
  }
  // Bind to the two chrome rows and the floating trigger only while the
  // island exists. Never watch text replacements in the transcript.
  const chromeChanges=new MutationObserver(changes=>{
    if(!chip)return;
    for(const change of changes){
      if(change.type==='attributes'){
        if(change.attributeName==='role' || change.attributeName==='data-tab-id' ||
           (change.target===bar && !taskVisible(bar)) ||
           (change.target!==bar && change.target.matches(header)))return watchHeader();
        reposition();
        continue;
      }
      for(const n of [...change.addedNodes,...change.removedNodes]){
        if(n.nodeType!==1)continue;
        if(n===bar || n===menuRow || n.matches(header+','+menu) ||
          ((bar?.contains(change.target) || menuRow?.contains(change.target)) &&
            (n.matches(headControls) || n.querySelector(headControls))))return watchHeader();
      }
    }
  });
  // A first send can replace the home composer with a new thread composer.
  // Remember only its timing. A confirmed running state still gates the effect.
  let intent=-Infinity,timing,view,finishedAt=0;
  function setStart(at){
    if(started===at && !finishedAt)return;
    started=at;finishedAt=0;
    if(clock)tick();
  }
  const isActive=record=>record===timing && live.phase==='working';
  const clocks=mountTaskClocks(isActive,record=>{
    if(!demo && isActive(record))setStart(record.at);
  });
  // A thread/started notification can follow its turn/started. Revoke a
  // provisional match immediately, preserving the original visual start.
  mountChildThreads(scope=>{
    if(timing?.scope!==scope || !isActive(timing) || !live.turn)return;
    timing=clocks.resolve(box,live.turn,timing);
    if(!demo)setStart(timing.at);
  });
  listen(doc,'keydown',e=>{
    if(e.key==='Enter' && !e.shiftKey && !e.isComposing && box?.contains(e.target))intent=performance.now();
  },{capture:true});
  listen(doc,'click',e=>{
    if(box?.contains(e.target) && e.target.closest?.('button:is([type=submit],[aria-label^="发送"],[aria-label^="Send" i])'))intent=performance.now();
  },{capture:true});
  function stopFlow(){
    flowAnim?.cancel();flowAnim=null;
    beam?.remove();beam=null;
  }
  function sweep(end=false){
    stopFlow();
    if(!config.taskFlow || !moving() || !box?.isConnected || doc.hidden || away())return;
    const w=box.offsetWidth,h=box.offsetHeight;
    if(w<40 || h<16)return;
    const ns='http://www.w3.org/2000/svg';
    beam=doc.createElementNS(ns,'svg');
    beam.classList.add('cp-task-flow');
    beam.setAttribute('aria-hidden','true');
    const radius=parseFloat(getComputedStyle(box).borderTopLeftRadius)||18;
    const path=doc.createElementNS(ns,'rect');
    for(const [k,v] of Object.entries({x:1,y:1,width:w-2,height:h-2,rx:radius-1,pathLength:1000})) path.setAttribute(k,v);
    beam.setAttribute('viewBox','0 0 '+w+' '+h);
    beam.setAttribute('preserveAspectRatio','none');
    beam.dataset.finish=String(end);
    beam.append(path.cloneNode(),path.cloneNode(),path.cloneNode(),path);
    box.append(beam);
    // Follow the perimeter from the send corner back toward the stage.
    const from=end?-965:-472,to=end?-1400:-1380;
    flowAnim=beam.animate([
      {strokeDashoffset:String(from),opacity:0},
      {opacity:1,offset:.12},{opacity:1,offset:.8},
      {strokeDashoffset:String(to),opacity:0}
    ],{duration:end?690:1020,easing:'cubic-bezier(.3,.12,.2,1)'});
    const animation=flowAnim;
    animation.onfinish=()=>{if(animation===flowAnim)stopFlow();};
  }
  function releaseHeader(){
    size.disconnect();chromeChanges.disconnect();controls.clear();
    cancelAnimationFrame(placeFrame);placeFrame=0;
    menuRow=bar=trigger=null;
  }
  function watchHeader(){
    releaseHeader();
    if(!chip || !pane?.isConnected)return;
    const frame=pane.closest('[data-app-shell-frame]') || doc;
    const candidates=Array.from(frame.querySelectorAll(header));
    const bars=candidates.filter(taskVisible);
    bar=bars.length===1 ? bars[0] : bars.find(n=>n.offsetWidth);
    // A cached titlebar can return by toggling hidden with no insertion.
    for(const n of candidates)if(n!==bar){
      size.observe(n);
      chromeChanges.observe(n,{attributeFilter:['hidden','aria-hidden']});
    }
    menuRow=frame.querySelector(':scope > '+menu);
    trigger=doc.getElementById('codex-prism-dock-host');
    if(trigger)chromeChanges.observe(trigger,{attributeFilter:['style','data-trigger-moving']});
    if(frame!==doc)chromeChanges.observe(frame,{childList:true});
    if(bar?.parentElement && bar.parentElement!==frame)chromeChanges.observe(bar.parentElement,{childList:true});
    size.observe(pane);
    for(const row of [bar,menuRow])if(row && !controls.has(row)){
      const list=Array.from(row.querySelectorAll(headControls));
      controls.set(row,list);
      size.observe(row);
      for(const n of list)size.observe(n);
      chromeChanges.observe(row,{subtree:true,childList:true,
        attributeFilter:['role','data-tab-id','hidden','aria-hidden','style','class']});
    }
  }
  function position(){
    cancelAnimationFrame(placeFrame);placeFrame=0;
    if(!chip || !pane?.isConnected)return;
    if((bar && (!bar.isConnected || !taskVisible(bar))) || menuRow?.isConnected===false)watchHeader();
    const r=pane.getBoundingClientRect(),center=(r.left+r.right)/2;
    const zoom=chip.currentCSSZoom || 1;
    const dockRect=trigger?.getBoundingClientRect();
    function gap(row){
      const b=row?.getBoundingClientRect();
      if(!b?.width || b.height<31*zoom || b.top<0 || !taskVisible(row))return;
      const app=row===menuRow;
      // Reserve macOS traffic lights independently from the movable trigger.
      let left=Math.max(b.left,app?0:r.left,b.top<30?84:0)+10*zoom;
      const right=Math.min(b.right,app?innerWidth:r.right,innerWidth)-10*zoom;
      const occupied=[];
      function block(rect){
        if(rect?.width && rect.height && rect.bottom>b.top && rect.top<b.bottom)occupied.push(rect);
      }
      block(dockRect);
      for(const n of controls.get(row))block(n.getBoundingClientRect());
      let best;
      function consider(end){
        const width=end-left;
        if(width<154*zoom || (best && width<=best.width))return;
        const margin=Math.min(186*zoom,width/2);
        best={width,x:Math.max(left+margin,Math.min(end-margin,center)),y:b.top+b.height/2};
      }
      for(const rect of occupied.sort((a,b)=>a.left-b.left)){
        consider(Math.min(right,rect.left-8*zoom));
        left=Math.max(left,rect.right+8*zoom);
      }
      consider(right);
      return best;
    }
    const fit=gap(bar) || gap(menuRow);
    // Never cover the transcript just to keep a clock visible. Keep its
    // original start and skip per-second text changes until space returns.
    setAttr(chip,'data-no-room',fit?null:'');
    if(!fit){clearTimeout(clockTimer);clockTimer=0;return;}
    if(!clockTimer && !finishedAt)tick();
    chip.style.left=Math.round(fit.x/zoom)+'px';
    chip.style.top=Math.round(fit.y/zoom)+'px';
    chip.style.maxWidth=Math.floor(Math.min(372,fit.width/zoom))+'px';
    setAttr(chip,'data-compact',fit.width<288*zoom?'':null);
  }
  function dropIsland(){
    clearTimeout(clockTimer);clockTimer=0;
    clearTimeout(expiry);expiry=0;
    enter?.cancel();enter=null;releaseHeader();
    chip?.remove();chip=bar=meta=glyph=label=clock=null;
    stamp='';placed=false;
  }
  function tick(){
    clearTimeout(clockTimer);clockTimer=0;
    if(!clock || doc.hidden || (chip.hasAttribute('data-no-room') && !finishedAt))return;
    const elapsed=Math.max(0,(finishedAt||taskNow())-started),secs=Math.floor(elapsed/1000);
    const display=Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0');
    if(clock.data!==display)clock.data=display;
    if(!finishedAt)clockTimer=setTimeout(tick,Math.ceil(1000-elapsed%1000));
  }
  function updateIsland(state) {
    if(!config.taskIsland || !pane || doc.hidden || state.phase==='idle'){
      if(chip)dropIsland();
      return;
    }
    const {phase,activity='working',files,test}=state;
    const running=phase==='working', kind=running?activity:phase;
    if(!chip){
      label=el('span','cp-status-title');
      meta=el('span','cp-status-meta');
      glyph=el('span','cp-status-glyph');
      clock=doc.createTextNode('');
      const face=el('span','cp-status-clock',clock);
      face.setAttribute('aria-hidden','true');
      glyph.setAttribute('aria-hidden','true');
      chip=el('div','cp-task-island',glyph,label,meta,face);
      chip.setAttribute('role','status');
      chip.id='codex-prism-task-island';
      // Initial ResizeObserver delivery sees the final host layout before
      // paint. Avoid synchronously flushing layout around a newly added chip.
      watchHeader();
      doc.body.append(chip);
    }else if(bar?.isConnected===false || menuRow?.isConnected===false)watchHeader();
    if(!running && !finishedAt){
      finishedAt=taskNow();
      if(!started)started=finishedAt;
    }
    if(!clockTimer || !running)tick();
    const key=[kind,files,test,!!demo,config.language,de.lang,moving()].join(':');
    if(key===stamp)return;
    const names={
      working:text('处理中','Working'),editing:text('正在编辑','Editing'),running:text('运行命令','Running'),
      testing:text('正在测试','Testing'),approval:text('等待确认','Needs input'),
      done:text('回复完成','Reply ready'),error:text('任务出错','Task error'),stopped:text('已停止','Stopped'),
    };
    const prior=chip.dataset.phase;
    stamp=key;setAttr(chip,'data-phase',kind);
    setAttr(chip,'data-still',moving()?null:'');
    const title=(demo?text('预览 · ','Preview · '):'')+names[kind];
    if(label.textContent!==title)label.textContent=title;
    // Preserve the five running animations across file-count and test updates.
    if(prior!==kind) {
      glyph.replaceChildren();
      if(running && kind!=='approval') {
        for(let i=0;i<5;i++)glyph.append(el('i'));
      }else glyph.append(kind==='done'?icon('check',15):kind==='stopped'?'■':'!');
    }
    meta.replaceChildren();
    if(files>0)meta.append(el('span','',files+text(' 个文件',files===1?' file':' files')));
    if(test==='passed'||test==='failed'){
      const ok=test==='passed';
      meta.append(el('span',ok?'cp-pass':'cp-fail',ok?text('测试通过','Tests passed'):text('测试失败','Tests failed')));
    }
    // A completed fill-forwards fade must not leave the next task invisible
    // if motion is switched off midway through that fade.
    if(!moving() || prior!==kind){enter?.cancel();enter=null;}
    if(moving() && prior!==kind) {
      enter=chip.animate(placed?[{transform:'scale(.975)'},{transform:'scale(1)'}]:
        [{transform:'translateY(-6px) scale(.86)',opacity:0},{transform:'scale(1)',opacity:1}],
        {duration:placed?180:330,easing:'cubic-bezier(.2,.85,.23,1.1)'});
    }
    placed=true;
    clearTimeout(expiry);
    if(!running && moving())expiry=setTimeout(()=>{
      if(chip)enter=chip.animate([{opacity:1},{opacity:0,transform:'translateY(-3px) scale(.96)'}],{duration:180,fill:'forwards'});
    },phase==='stopped'?810:2200);
  }
  function paint(state,trigger=false,refreshPet=true) {
    if(!box||!pane)return;
    const phase=state.phase;
    if(phase!==lastPhase || trigger){
      if(phase==='working'){
        if(demo)setStart(taskNow());
        if(trigger)sweep();
      } else if(phase==='done' && lastPhase==='working')sweep(true);
      else stopFlow();
      lastPhase=phase;
    }
    if(!config.taskFlow||!moving()||away())stopFlow();
    if(refreshPet)mascot.apply(box,phase,state.activity,!!demo,live.busy?live.turn:null);
    updateIsland(state);
  }
  let demoTimer;
  function endDemo(){
    if(demo){lastPhase=live.phase;started=timing?.at||0;finishedAt=0;dropIsland();stopFlow();}
    clearTimeout(demoTimer);demo=null;
  }
  function clear(keepIsland=false){
    endDemo();stopFlow();
    if(keepIsland){
      clearTimeout(clockTimer);clockTimer=0;
      releaseHeader();
    }else dropIsland();
    live={phase:'idle'};lastPhase='idle';pane=box=view=timing=null;started=finishedAt=0;
    if(disposed || !config.enabled || !config.taskIsland)clocks.clear();
  }
  function apply(target,main,state,layout=true) {
    const page=taskPage(target,main);
    const same=box===target && pane===main && view===page;
    if(!same){
      // Keep the running indicator between two active views, never its
      // clock owner, old measurements, demo, completion fade or timer.
      const carry=!!(chip?.isConnected && config.enabled && config.taskIsland && !doc.hidden &&
        !demo && live.busy && state.busy && target && main);
      clear(carry);
      box=target;pane=main;view=page;
      if(carry)watchHeader();
    }
    if(!config.enabled || !config.taskIsland){clocks.clear();timing=null;}
    if(!box||!main){mascot.apply(null,'idle');return;}
    if(state.phase!==live.phase || !config.enabled)endDemo();
    const began=live.phase!=='working' && state.phase==='working';
    const start=began && (same || performance.now()-intent<2800);
    if(began)intent=-Infinity;
    if(state.phase==='working'){
      if(config.taskIsland){
        timing=clocks.resolve(box,state.turn,began?null:timing);
        if(!demo)setStart(timing.at);
      }
    }else if(live.phase==='working' && (state.phase!=='idle' || (live.turn?.isConnected && taskVisible(live.turn)))){
      clocks.finish(timing,live.turn);
    }
    // Counter-only updates cannot move the editor, team or workbench.
    const refreshPet=layout || !same || demo || live.turn!==state.turn ||
      live.phase!==state.phase || live.busy!==state.busy || live.activity!==state.activity;
    live=state;
    paint(demo||live,start,refreshPet);
  }
  function preview(activity) {
    if(!box || !config.enabled || doc.hidden)return false;
    endDemo();stopFlow();
    demo={phase:'working',activity};
    paint(demo,true);
    demoTimer=setTimeout(()=>{
      demo={phase:'done'};
      paint(demo);
      demoTimer=setTimeout(()=>{
        endDemo();paint(live);
      },1400);
    },2900);
    return true;
  }
  listen(win,'resize',reposition);
  return {apply,preview,clear,stopFlow,suspend:clear};
}
