/* Codex Prism R8 · Modified 2026-12-28 · GPL-3.0-only · See NOTICE
 * Stage reuse inspired by Codex Prism #24, stone1524 and XiGuaOhh. */
/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-24 by jjj-n. */
/* Codex Prism · GPL-3.0-only · Modified 2026-12-23 by XiGuaOhh. */
/* Codex Prism · GPL-3.0-only · 2026-12-14
 * The stage is a sibling of the clipped editor, never part of its editable DOM. */
const petKinds = Object.freeze(['cat','clawd','dragon','whale']);
function petLineup(pet) {
  if (pet.customTeam && pet.lineup.length) return pet.lineup;
  if (pet.group==='solo') return [pet.species];
  if (pet.group==='pair') return [pet.species,pet.species==='clawd'?'cat':'clawd'];
  return [pet.species,...petKinds.filter(k=>k!==pet.species)];
}
function mountMascotCompanion() {
  let stage, anchor, rig, sleepOnIdle, habitat, lastType = 0;
  let placementFrame;
  let previewTimer, preview, live='idle', station='';
  const species = { cat: 'k', clawd: 'c', whale: 'w', dragon: 'd' };
  const camps = { cat: 'gemini', clawd: 'claude', whale: 'deepseek', dragon: 'gpt' };
  // Only the current composer and live main turn can obstruct the stage.
  // Keep their element handles between task updates, never their text.
  const railSelector='[data-composer-rail],[data-composer-rail] [data-composer-rail-item]';
  const markers='[data-composer-rail],[data-composer-rail-item],[data-composer-utility-rail],[data-user-message-bubble]';
  let scope, turn, timeline, positionFrame=0, dirty=false, rails=[], prompts=[];
  const watched=new Set(), transitions=new Set();
  const size=new ResizeObserver(schedulePlacement);
  const movement=new MutationObserver(schedulePlacement);
  function containsMarker(nodes){
    for(const node of nodes)if(node.nodeType===1 && !node.matches(sideChatSurface) &&
      (node.matches(markers) || (node.firstElementChild && node.querySelector(markers))))return true;
    return false;
  }
  const tree=new MutationObserver(changes=>{
    for(const change of changes){
      if(change.target===stage)continue;
      if(change.type!=='attributes' && !containsMarker(change.addedNodes) && !containsMarker(change.removedNodes))continue;
      if(inSideChat(change.target))continue;
      dirty=true;
      schedulePlacement();
      break;
    }
  });
  function schedulePlacement(){
    if(!positionFrame && (dirty || watched.size))positionFrame=requestAnimationFrame(place);
  }
  // The floating footer already reserves the composer height. Add the pet row
  // at the end of a split transcript only if the reader is following the tail.
  function clearance(){
    if(!timeline?.clientHeight)return;
    const gap=timeline.scrollHeight-timeline.clientHeight-timeline.scrollTop;
    if(timeline.hasAttribute('data-cp-pet-clearance')){
      // Removing the 38px reserve too early clamps a small upward scroll.
      if(gap>40)timeline.removeAttribute('data-cp-pet-clearance');
    }else if(gap<=1 && Array.from(timeline.firstElementChild?.children || []).some(node=>
        node.hasAttribute('data-thread-user-message-navigation-content') && !inSideChat(node))){
      timeline.setAttribute('data-cp-pet-clearance','');
      if(timeline.scrollHeight-timeline.clientHeight-timeline.scrollTop>1)timeline.scrollTop=timeline.scrollHeight;
    }
  }
  function scrolled(){
    if(prompts.length && timeline.contains(turn))schedulePlacement();
  }
  function bindTimeline(next){
    if(next===timeline)return;
    timeline?.removeEventListener('scroll',scrolled);
    timeline?.removeEventListener('scrollend',clearance);
    timeline?.removeAttribute('data-cp-pet-clearance');
    timeline=next;
    if(!timeline)return;
    timeline.addEventListener('scroll',scrolled,{passive:true});
    timeline.addEventListener('scrollend',clearance,{passive:true});
    clearance();
  }
  function clearPlacement(){
    cancelAnimationFrame(positionFrame);
    positionFrame=0;dirty=false;
    tree.disconnect();movement.disconnect();size.disconnect();
    watched.clear();transitions.clear();
    bindTimeline(null);
    scope=turn=null;
    rails=[];prompts=[];
    stage?.style.removeProperty('top');
    stage?.style.removeProperty('visibility');
  }
  function refreshMessages(){
    dirty=false;
    // Home places a project picker at the top of the stage parent. Even a
    // transparent part of an actor's hit target can block its first row.
    const home=anchor.closest('[data-composer-placement="home"]');
    rails=Array.from(scope.querySelectorAll(home ? railSelector+',[data-composer-utility-rail]' : railSelector))
      .filter(node=>!inSideChat(node) && !node.closest('[data-composer-rail-placement="below"]'));
    prompts=Array.from(turn?.querySelectorAll('[data-user-message-bubble]') || []).filter(node=>!inSideChat(node));
    const next=new Set();
    // Observe ancestors inside the two small regions too. A wrapper can move
    // a bubble or rail by transform without resizing the element itself.
    function track(node,root){
      for(;node && !next.has(node);node=node.parentElement){
        next.add(node);
        if(node===root)break;
      }
    }
    for(const rail of rails)track(rail,scope);
    for(const prompt of prompts)track(prompt,turn);
    if(next.size)track(anchor,scope);
    movement.disconnect();
    for(const node of watched)if(!next.has(node)){size.unobserve(node);watched.delete(node);}
    for(const node of next){
      if(!watched.has(node)){size.observe(node);watched.add(node);}
      movement.observe(node,{attributeFilter:['style','class','hidden','inert','aria-hidden']});
    }
  }
  function place(){
    positionFrame=0;
    if(!stage?.isConnected || !anchor?.isConnected)return;
    if(dirty)refreshMessages();
    let top='', hidden=false;
    if(rails.length || prompts.length){
      const base=anchor.getBoundingClientRect(), zoom=anchor.currentCSSZoom || 1;
      const origin=base.top+anchor.clientTop*zoom;
      // The 84px stage starts at -75px. The bottom 60px hold pets and props.
      const home=origin+9*zoom, obstacles=[];
      let bottom=home;
      function measure(node){
        if(!node.isConnected || inactiveSurface(node) || node.closest('[inert]') ||
          getComputedStyle(node).visibility!=='visible')return false;
        const rect=node.getBoundingClientRect();
        if(!rect.width || !rect.height)return false;
        if(rect.right>base.left && rect.left<base.right)obstacles.push(rect);
        return true;
      }
      for(const rail of rails)measure(rail);
      for(let i=prompts.length-1;i>=0;i--)if(measure(prompts[i]))break;
      // DOM order may differ from visual order for queued instructions.
      for(const rect of obstacles.sort((a,b)=>b.top-a.top)){
        if(rect.top<bottom && rect.bottom>bottom-60*zoom)bottom=rect.top-4*zoom;
      }
      if(bottom<home){
        const height=stage.offsetHeight;
        hidden=bottom<height*zoom;
        if(!hidden)top=Math.floor((bottom-origin)/zoom-height)+'px';
      }
    }
    if(stage.style.top!==top)stage.style.top=top;
    if(hidden!==(stage.style.visibility==='hidden')){
      stage.style.visibility=hidden?'hidden':'';
      rig?.park(hidden);
    }
    for(const motion of transitions)if(!watched.has(motion.effect?.target) ||
        motion.playState!=='running')transitions.delete(motion);
    if(transitions.size)schedulePlacement();
  }
  function followMessages(liveTurn){
    const root=anchor.closest('[data-codex-composer-root],[data-thread-composer-backdrop],[data-thread-find-composer],[data-thread-scroll-footer]') ||
      anchor.closest('[data-composer-placement="home"]') || anchor;
    // A page switch can reparent a still-connected editor and its stage.
    const owner=anchor.closest('[data-thread-scroll-footer]')?.closest('[data-app-action-timeline-scroll]');
    if(root===scope && liveTurn===turn && timeline===owner)return;
    bindTimeline(owner);
    scope=root;turn=liveTurn;
    tree.disconnect();
    const options={childList:true,subtree:true,attributeFilter:['data-composer-rail','data-composer-rail-item','data-composer-utility-rail','data-composer-rail-placement','data-composer-placement','data-user-message-bubble']};
    tree.observe(scope,options);
    if(turn)tree.observe(turn,options);
    dirty=true;
    schedulePlacement();
  }
  listen(win,'resize',schedulePlacement);
  for(const event of ['transitionstart','animationstart','transitionend','animationend','transitioncancel','animationcancel']){
    listen(doc,event,ev=>{
      if(!watched.has(ev.target))return;
      if(event.endsWith('start')){
        // Follow finite geometry animations only. Idle glow and task spinners
        // must never start a perpetual requestAnimationFrame loop.
        for(const motion of ev.target.getAnimations()){
          if(Number.isFinite(motion.effect?.getComputedTiming().endTime) &&
            motion.effect.getKeyframes().some(k=>'transform' in k || 'translate' in k || 'top' in k || 'bottom' in k))
            transitions.add(motion);
        }
      }
      schedulePlacement();
    },{capture:true});
  }
  function suspend(){
    if(!stage)return;
    clearPlacement();
    cancelAnimationFrame(placementFrame);
    clearTimeout(previewTimer);preview=null;
    // Retain the team and habitat off-document while releasing pixel buffers.
    rig?.park(true);
    stage.remove();
    anchor.removeAttribute('data-cp-stage-parent');
  }
  function release() {
    if(!stage)return;
    clearPlacement();
    cancelAnimationFrame(placementFrame);
    clearTimeout(previewTimer);
    preview=null; live='idle';station='';
    rig?.dispose();
    stage?.remove();
    anchor?.removeAttribute('data-cp-stage-parent');
    stage = anchor = rig = habitat = null;
  }
  function avoidDock() {
    if (!stage?.isConnected) return 0;
    let offset=0;
    if(de.dataset.codexPrismOpen && !de.dataset.codexPrismDocked){
      const rect=stage.getBoundingClientRect();
      offset=Math.max(0,Math.ceil(Math.min(rect.width-185,rect.right-(win.innerWidth-config.dockWidth))));
    }
    if(stage.dataset.obstacle!==String(offset))stage.style.setProperty('--cp-prop-inset', (offset + 18) + 'px');
    if (rig && stage.dataset.obstacle !== String(offset)) {
      stage.dataset.obstacle = String(offset);
      rig.setState({ popoverRightWidth:offset ? offset + 36 : 0 });
    }
    return offset ? offset + 36 : 0;
  }
  function react(phase, demo=false) {
    const before=stage.dataset.task;
    stage.dataset.task=phase;
    if (phase==='working' && !demo && before==='idle') notify('send');
    if (phase==='done') notify('task-finish',{preview:demo});
    if (phase==='error') notify('task-error');
    if (phase==='stopped') notify('task-stop');
  }
  function previewTask(phase) {
    if (!rig || !moving() || !config.mascot.taskReactions) return false;
    clearTimeout(previewTimer);
    preview=phase;
    rest(idle);
    rig.setState({streaming:phase==='working',streamTier:3,workbench:''});
    notify('activity');
    react(phase,true);
    previewTimer=setTimeout(()=>{
      preview=null;
      if(!rig) return;
      rig.setState({streaming:!!station || live==='working',workbench:station});
      stage.dataset.task=live;
      rest(idle);
    },2600);
    return true;
  }
  let idle=false, scrolling=false;
  function scrollHold(value){
    scrolling=value;
    if(!rig || stage.hasAttribute('data-cp-scroll-hold')===value)return;
    setAttr(stage,'data-cp-scroll-hold',value?'':null);
    rig.scrollHold(value);
  }
  function rest(value) {
    idle=value;
    if (!stage || !rig) return;
    const hold=idle && !preview && live==='idle' && !station;
    if (stage.hasAttribute('data-cp-resting')===hold) return;
    setAttr(stage,'data-cp-resting',hold?'':null);
    rig.rest(hold);
  }
  // A cached or freshly cloned page may already hold a non-live canvas.
  function clearClones(target) {
    for(const copy of target.querySelectorAll(':scope > #codex-prism-mascot-host'))
      if(copy!==stage)copy.remove();
  }
  // Move one live team across cached main editors. The rig owns its canvases,
  // habitat and animation clock, while queues and scroll listeners belong to
  // the old conversation. An active drag must release its pointer capture.
  function transfer(target) {
    const reposition=getComputedStyle(target).position==='static';
    const parked=stage.style.visibility==='hidden';
    clearPlacement();
    cancelAnimationFrame(placementFrame);
    clearTimeout(previewTimer);
    preview=null;
    anchor.removeAttribute('data-cp-stage-parent');
    stage.removeAttribute('data-cp-placing');
    // Entering another busy tab is not a new Send event or a bond reward.
    stage.removeAttribute('data-task');
    if(stage.hasAttribute('data-snow'))stage.querySelectorAll('.cp-flake').forEach(dot=>dot.remove());
    anchor=target;
    if(reposition)anchor.setAttribute('data-cp-stage-parent','');
    clearClones(anchor);
    if(anchor.moveBefore)anchor.moveBefore(stage,null);
    else anchor.append(stage);
    if(parked)rig.park(false);
  }
  function apply(composer, task, activity, demo=false, liveTurn=null) {
    const pet = config.mascot;
    const target = composer?.parentElement;
    if (!config.enabled || !pet.enabled || !target || inSideChat(target)) return release();
    if(anchor!==target && rig && sleepOnIdle===pet.sleepOnIdle && stage?.isConnected &&
       target.isConnected && !stage.contains(target) && !de.hasAttribute('data-codex-prism-mascot-drag'))
      transfer(target);
    if (anchor !== target || sleepOnIdle !== pet.sleepOnIdle || !stage) {
      release();
      anchor = target;
      sleepOnIdle = pet.sleepOnIdle;
      stage = doc.createElement('div');
      stage.id = 'codex-prism-mascot-host';
      stage.className = 'cp-dual-stage';
    }
    if(!stage.isConnected){
      if(scope)clearPlacement();
      clearClones(anchor);
      // Layout reads can commit the left origin before the rig assigns its
      // home transforms. Give the positions one paint before enabling walks.
      stage.setAttribute('data-cp-placing','');
      placementFrame=requestAnimationFrame(()=>{
        placementFrame=requestAnimationFrame(()=>stage.removeAttribute('data-cp-placing'));
      });
      if (getComputedStyle(anchor).position === 'static') anchor.setAttribute('data-cp-stage-parent', '');
      anchor.append(stage);
      rig?.park(false);
    }
    followMessages(inSideChat(liveTurn)?null:liveTurn);
    const nextTask=moving() && pet.taskReactions ? task : 'idle';
    if (live!==nextTask || !moving() || !pet.taskReactions) {
      clearTimeout(previewTimer); preview=null;
    }
    live=nextTask;
    station=config.petWorkbench && moving() && task==='working' ? (activity||'working') : '';
    setAttr(stage,'data-workbench',station||null);
    setAttr(stage,'data-size',pet.size);
    const lineup=petLineup(pet);
    const roster = { minis:pet.minis };
    for(const kind of lineup)roster[species[kind]]=1;
    const snow=pet.snow && moving();
    if(!snow && stage.hasAttribute('data-snow'))stage.querySelectorAll('.cp-flake').forEach(dot=>dot.remove());
    setAttr(stage,'data-snow',snow?'1':null);
    const state = {
      mascot: mascotRig.encodeMascotSpec(roster), camp: camps[lineup[0]],
      lineup:pet.customTeam ? lineup : [],
      winterPets:pet.winterPets,
      reducedMotion: !moving(), winter: pet.winter, rightReserveWidth: 55, popoverRightWidth:avoidDock(),
      leftReserveWidth: 8, sleepOnIdle, streaming: preview ? preview==='working' : !!station || live==='working', streamTier:3, workbench:preview?'':station,
    };
    if (!rig) {
      rig = mascotRig.mountDualMascotStage(stage, state);
      scrollHold(scrolling);
    }
    else rig.setState(state);
    rest(idle);
    if (!preview && stage.dataset.task!==live) react(live,demo);
    const next = [pet.habitat, mode(), spectrum()].join(',');
    if (habitat !== next) {
      rig.setHabitatPreview(pet.habitat);
      habitat = next;
    }
  }
  function notify(event, data) {
    if (moving()) rig?.notify(event, data);
  }
  function type(ev) {
    if (!rig || !moving() || ev.isComposing || !ev.target.matches?.(editorSel) || ev.target.parentElement?.closest(composerSel)?.parentElement !== anchor) return;
    const now = performance.now();
    const mark = ev.data?.slice(-1);
    const punctuation = /^[?？!！]$/.test(mark || '');
    const interval=preferences.continuousMotion || config.inputPriority ? 108 : 54;
    if (now - lastType < interval && !punctuation) return;
    lastType = now;
    rig.onUserType(punctuation ? mark : '');
    if (stage.hasAttribute('data-snow') && stage.childElementCount < 26) {
      const rect = doc.getSelection()?.rangeCount && doc.getSelection().getRangeAt(0).getBoundingClientRect();
      const x = rect?.left ? rect.left - anchor.getBoundingClientRect().left : 30;
      const right=stage.clientWidth-10;
      for (let i = 0; i < 3; i++) {
        const dot = doc.createElement('i');
        dot.className = 'cp-flake';
        dot.style.left = Math.max(10, Math.min(right, x + Math.random()*34-17)) + 'px';
        const drift=Math.round(Math.random()*32-16)+'px';
        dot.setAttribute('aria-hidden','true');
        stage.append(dot);
        const anim = dot.animate([
          { translate: '0 -42px', opacity: 0 }, { opacity: 1, offset: .3 },
          { translate: drift + ' 2px', opacity: 0 }
        ], { duration: 460 + Math.random()*450, easing: 'ease-in' });
        anim.oncancel = anim.onfinish = () => dot.remove();
      }
    }
  }
  listen(doc, 'input', type, { capture:true });
  listen(doc, 'compositionend', type, { capture:true });
  listen(doc, 'click', ev => {
    if(inSideChat(ev.target))return;
    if (ev.target.closest?.('[data-markdown-copy]')) notify('code-copied');
    if (ev.target.closest?.('[data-model-picker-list] [role="menuitemradio"]:not([aria-checked="true"])')) notify('model-shift');
  }, { capture:true });
  return {
    apply, rest, scrollHold, notify, avoidDock, previewTask, suspend, destroy: release,
    light: rim => rig?.setRimLight(rim),
    play(kind) {
      if (!rig) return false;
      rig.triggerDemo('wake');
      if (kind === 'switch') rig.triggerDemo('campSwitch');
      else if (kind === 'slash') rig.triggerDemo('slash:plan');
      else rig.triggerDemo(kind);
      return true;
    },
    bond: () => rig?.getBondState() || bondCore.readSnapshot(win),
  };
}
