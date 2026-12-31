/* Codex Prism R10 · Added 2026-12-31 · GPL-3.0-only · See NOTICE
 * Inspired by Obsidian Prism #616. Use Codex sidebar DOM only. Never select
 * a thread, change the route, read message text or persist navigation state. */
function mountLocate() {
  const toggle='button[data-app-shell-sidebar-toggle][aria-controls="app-shell-sidebar"]';
  const rail='#app-shell-sidebar,[data-sidebar-navigation-root],[data-app-action-sidebar-scroll]';
  const row='[data-app-action-sidebar-thread-id]';
  const project='[data-app-action-sidebar-project-id]';
  const list='[data-app-action-sidebar-project-list-id]';
  const section='[data-app-action-sidebar-section-heading]';
  const heading='[data-app-action-sidebar-section-toggle]';
  const selected=row+'[data-app-action-sidebar-thread-selected="true"]';
  const current=project+':is([aria-current="page"],[aria-current="true"])';
  const marker='data-cp-locate-target';
  const blocked='[hidden],[inert],[aria-hidden="true"],[data-app-shell-active-page="false"],[role="menu"],[role="dialog"],[data-app-action-timeline-scroll],[data-markdown-text-style],.ProseMirror';
  const visible=n=>n?.isConnected && !n.closest(blocked) && n.getClientRects().length>0 &&
    n.checkVisibility?.({visibilityProperty:true})!==false;
  const allowed=n=>visible(n) && !n.matches(':disabled,[aria-disabled="true"],[aria-busy="true"],[href],[aria-haspopup]');
  const all=(scope,sel)=>Array.from(scope?.querySelectorAll(sel)||[]);
  const one=nodes=>nodes.length===1?nodes[0]:null;
  const shortcut=el('button','',icon('locate',17));
  shortcut.type='button';
  shortcut.id='codex-prism-locate';
  shortcut.onclick=e=>{if(e.isTrusted)locate();};
  const note=el('div');
  note.id='codex-prism-locate-status';
  note.setAttribute('role','status');
  let listening=false,anchor,activeBar,hint,job,lit,fade,frame=0,deadline=0;
  const headerChanges=new MutationObserver(records=>{
    if(anchor){
      if(!anchor.isConnected || !shortcut.isConnected)sync();
      return;
    }
    // The host may mount its toggle later. Ignore progress text, tab
    // labels, and every other unrelated change in an empty toolbar.
    for(const change of records)for(const n of change.addedNodes)
      if(n.nodeType===1 && (n.matches(toggle) || n.querySelector(toggle)))return sync();
  });
  const changes=new MutationObserver(queue);
  function currentToggle(root,bar){
    const usable=n=>{
      if(!visible(n) || n.checkVisibility?.({opacityProperty:true})===false)return false;
      const r=n.getBoundingClientRect();
      return r.width>0 && r.height>0 && r.bottom>0 && r.top<innerHeight && r.left<innerWidth && r.right>0;
    };
    // Cached titlebars can remain attached, with only their CSS changing.
    // The Dock already selects a visible titlebar on resize and remount.
    const local=bar && root.contains(bar) && all(bar,toggle).find(usable);
    return local || all(root,toggle).find(usable);
  }

  // The Dock already tracks titlebar replacement. Restrict the extra
  // observer to the small native toolbar, never the message tree.
  function sync(){
    const currentBar=dock?.activeTitlebar;
    if(!listening || disposed || (activeBar===currentBar && shortcut.isConnected && anchor?.isConnected &&
       !inactiveSurface(anchor) && shortcut.parentElement===anchor.parentElement))return;
    activeBar=currentBar;
    headerChanges.disconnect();
    shortcut.remove();
    const root=doc.getElementById('root');
    if(!root)return;
    const trigger=currentToggle(root,currentBar);
    const bar=trigger?.closest('[data-app-shell-titlebar]') || currentBar || all(root,titlebarSel).find(n=>!inactiveSurface(n));
    const history=trigger?.parentElement?.querySelector(':scope > [data-app-shell-sidebar-history]');
    anchor=history || trigger;
    if(anchor){
      for(const clone of all(anchor.parentElement,':scope > #codex-prism-locate'))clone.remove();
      anchor.after(shortcut);
    }
    const group=bar || trigger?.parentElement;
    if(group)headerChanges.observe(group,{childList:true,subtree:true});
  }
  function apply(){
    const label=text('定位当前对话或项目','Locate current chat or project');
    shortcut.title=label;
    setAttr(shortcut,'aria-label',label);
    setAttr(shortcut,'data-cp-motion',moving()?'':null);
    if(!config.enabled)return destroy();
    if(preferences.hideLocate)return detach();
    if(!listening){
      listening=true;
      doc.addEventListener('click',capture,true);
    }
    sync();
  }
  function stop(){
    job?.abort();
    job=null;
    changes.disconnect();
    clearTimeout(deadline);
    cancelAnimationFrame(frame);
    frame=deadline=0;
  }
  function clear(){
    clearTimeout(fade);
    if(lit){
      lit.removeAttribute(marker);
      // A recycled sidebar may have copied the temporary highlight.
      const side=lit.isConnected?lit.closest(rail):doc.getElementById('app-shell-sidebar');
      for(const clone of all(side,'['+marker+']'))clone.removeAttribute(marker);
    }
    lit=null;
    note.remove();
  }
  function detach(){
    if(!listening)return;
    listening=false;
    doc.removeEventListener('click',capture,true);
    headerChanges.disconnect();
    anchor=activeBar=hint=null;
    shortcut.remove();
  }
  function destroy(){
    detach();
    stop();clear();
  }
  function message(zh,en){
    stop();clear();
    note.textContent=text(zh,en);
    doc.body.append(note);
    fade=setTimeout(clear,2600);
  }
  function unavailable(){
    message('暂时找不到当前对话或项目，请检查侧栏分组和筛选。','Could not locate the current chat or project. Check sidebar groups and filters.');
  }
  function center(target){
    stop();clear();
    // Do not scroll a conversation, a containing page or a different pane.
    for(let n=target.parentElement;n && n.closest(rail);n=n.parentElement){
      if(n.scrollHeight<=n.clientHeight || !/^(auto|scroll|overlay)$/.test(getComputedStyle(n).overflowY))continue;
      const a=n.getBoundingClientRect(),b=target.getBoundingClientRect();
      n.scrollBy({top:(b.top+b.height/2-a.top-a.height/2)/(n.currentCSSZoom||1),
        behavior:moving()?'smooth':'instant'});
      break;
    }
    lit=target;
    setAttr(target,marker,'');
    fade=setTimeout(clear,1550);
  }
  function composer(shell){
    const candidates=all(shell,':is([data-app-shell-main-surface],main) [data-above-composer-conversation-id]')
      .filter(n=>!inSideChat(n) && !inactiveSurface(n) && !n.closest('[data-turn-transcript],[data-markdown-text-style]'));
    return candidates.every(n=>activeId(n)===activeId(candidates[0]))?candidates[0]:false;
  }
  const activeId=n=>n?.dataset.aboveComposerConversationId||'';
  function matches(n,id){
    const d=n.dataset;
    return id===d.appActionSidebarThreadId || id===n.getAttribute('data-sidebar-archive-thread-id') ||
      rowThread(n)===taskThread(d.appActionSidebarThreadHostId,id);
  }
  // Some native collapse controls unmount the selected row. Remember just
  // its parent IDs in memory, and reuse only for the same active composer.
  function capture(e){
    const control=e.target?.closest?.(toggle+','+heading+','+project+',button');
    if(!control || !e.isTrusted || (!control.matches(toggle) && !control.closest(rail)) ||
        control.closest(row) || control===shortcut)return;
    const shell=control.closest('[data-app-shell-frame]')||doc.getElementById('root');
    const item=one(all(shell,selected).filter(n=>n.closest(rail) && visible(n)));
    if(!item)return;
    const owner=composer(shell),id=activeId(owner);
    if(id && matches(item,id))hint={id,owner:new WeakRef(owner),thread:rowThread(item),
      group:item.closest(list)?.dataset.appActionSidebarProjectListId,
      section:item.closest(section)?.dataset.appActionSidebarSectionHeading};
  }
  function queue(){
    if(job && !frame)frame=requestAnimationFrame(advance);
  }
  function press(kind,node){
    if(job.used.has(kind))return;
    if(!allowed(node))return unavailable();
    job.used.add(kind);
    node.click();
    queue();
  }
  function advance(){
    frame=0;
    if(!job || disposed || doc.hidden)return stop();
    const {shell,id,prior}=job;
    const owner=composer(shell);
    if(!shell.isConnected || shell.closest(blocked) || owner===false || activeId(owner)!==id)return stop();
    const trigger=currentToggle(shell,dock?.activeTitlebar);
    if(trigger?.getAttribute('aria-expanded')==='false')return press('sidebar',trigger);
    const side=all(shell,rail).find(visible);
    if(!side)return;
    if(job.side!==side){
      job.side=side;
      changes.disconnect();
      changes.observe(side,{subtree:true,childList:true,attributes:true,attributeFilter:[
        'hidden','inert','aria-hidden','aria-expanded','data-app-action-sidebar-thread-selected',
        'data-app-action-sidebar-section-collapsed','data-app-action-sidebar-project-collapsed',
        'data-app-action-sidebar-project-show-all']});
    }
    // The sidebar can lag a navigation. A stale selection never overrides
    // the composer or licenses expanding its old project.
    const picked=all(side,selected);
    const matchesOwner=n=>matches(n,id) && (!prior || rowThread(n)===prior.thread);
    let rows=picked;
    if(id.startsWith('chatgpt:')){
      rows=all(side,'[data-sidebar-archive-chatgpt-id]').filter(n=>
        id!=='chatgpt:new' && n.dataset.sidebarArchiveChatgptId===id.slice(8));
    }else if(id){
      // A stale selection can even have the same bare ID on a different
      // host. Check all candidates once on explicit navigation only.
      rows=all(side,row).filter(matchesOwner);
    }
    if(!rows.length && picked.length)return unavailable();
    if(rows.length>1 && !rows.every(n=>rowThread(n)===rowThread(rows[0])))return unavailable();
    const item=one(rows) || one(rows.filter(n=>picked.includes(n) && visible(n))) || one(rows.filter(visible));
    if(rows.length && !item)return unavailable();
    if(item && visible(item))return center(item);
    const group=item?.closest(list)?.dataset.appActionSidebarProjectListId || prior?.group;
    const folder=group?one(all(side,project).filter(n=>n.dataset.appActionSidebarProjectId===group)):one(all(side,current));
    const scope=item?.closest(section) || folder?.closest(section) ||
      (prior?.section && one(all(side,section).filter(n=>n.dataset.appActionSidebarSectionHeading===prior.section)));
    if(scope?.dataset?.appActionSidebarSectionCollapsed==='true'){
      const disclosure=one(all(scope,heading).filter(n=>n.matches('summary,button') && n.closest(section)===scope));
      return press('section',disclosure);
    }
    if(folder && !id && !item && visible(folder))return center(folder);
    if(folder?.dataset.appActionSidebarProjectCollapsed==='true'){
      // A project link can navigate away. Only this native Codex disclosure
      // is a toggle. Never press its preview, menu or new-chat action.
      if(!folder.matches('[data-sidebar-project-mode="codex"][data-sidebar-project-expandable="true"][aria-expanded="false"]:is(button,[role="button"])'))return unavailable();
      return press('folder',folder);
    }
    const key=group||folder?.dataset.appActionSidebarProjectId;
    const container=key && one(all(side,list).filter(n=>n.dataset.appActionSidebarProjectListId===key));
    if(container?.dataset?.appActionSidebarProjectShowAll==='false'){
      const more=one(all(container,'button[type="button"]').filter(n=>!n.closest(row+','+project+',[data-sidebar-preview-action]') &&
        n.closest(list)===container && /^(Show more|Show all|显示更多|查看更多|显示全部|顯示更多|顯示全部)$/i.test(n.textContent.trim())));
      if(more)return press('more',more);
    }
    if(!job.used.size){
      if(id || item)return unavailable();
      message('当前没有可定位的对话或项目。','No active chat or project to locate.');
    }
  }
  function locate(){
    if(disposed || !config.enabled || doc.hidden)return;
    stop();clear();
    const root=doc.getElementById('root');
    const frames=all(root,'[data-app-shell-frame]').filter(visible);
    const shell=shortcut.closest('[data-app-shell-frame]') || (frames.length?one(frames):root);
    if(!shell || shell.closest(blocked))return unavailable();
    const owner=composer(shell),id=activeId(owner);
    if(owner===false)return unavailable();
    const prior=id && hint?.id===id && hint.owner.deref()===owner ? hint : null;
    job=Object.assign(new AbortController(),{shell,id,prior,used:new Set()});
    const opts={signal:job.signal,capture:true,passive:true};
    for(const type of ['pointerdown','wheel','keydown','visibilitychange'])doc.addEventListener(type,stop,opts);
    // Watch mounting only while opening a collapsed sidebar. Once mounted,
    // advance() narrows this to the sidebar and all paths have a deadline.
    changes.observe(shell,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-expanded','hidden','inert']});
    deadline=setTimeout(unavailable,2200);
    advance();
  }
  return {apply,sync,destroy,locate};
}
