/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE
 * Preview the bundled pixel art in the Dock, never a second live stage.
 * The drawing functions are shared with the existing Obsidian Prism rig. */
let retireGallery;
function stopPetGallery(){
  retireGallery?.();
  retireGallery=null;
}
function petGallery(ui){
  const pet=config.mascot, team=petLineup(pet);
  const species={
    cat:[text('紫猫','Cat'),text('追光点','Chase'),'chaseDot'],
    clawd:['Clawd',text('应援','Cheer'),'cheerSticks'],
    dragon:[text('小龙','Dragon'),text('喷火','Flame'),'dragonFlame'],
    whale:[text('蓝鲸','Whale'),text('喷水','Spout'),'whaleSpout'],
  };
  // Keep browsing state in the open window only. Picking a new team leader
  // in the roster takes precedence over a previous visit to the gallery.
  let kind=ui.petGuideLeader===team[0] ? ui.petGuideKind : team[0];
  ui.petGuideLeader=team[0];
  const caption=text('桌宠图鉴','Pet gallery');
  const count=el('span','folio-number');
  const previous=focusKey(action('arrow',text('上一只伙伴','Previous pet'),()=>step(-1)),'folio/previous');
  const next=focusKey(action('arrow',text('下一只伙伴','Next pet'),()=>step(1)),'folio/next');
  const nav=el('div','folio-pager',previous,count,next);
  nav.onkeydown=e=>{
    if(e.altKey || e.ctrlKey || e.metaKey || e.isComposing)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();e.stopPropagation();
      step(e.key==='ArrowLeft' ? -1 : 1);
    }
  };
  const canvas=el('canvas','folio-sprite');
  // One backing pixel per sprite cell. The largest clip (including the
  // costume, terminal and sparks) fits inside this 3 KiB bitmap.
  canvas.width=32;canvas.height=24;
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  const name=el('strong'),role=el('span','folio-role'),level=el('span'),xp=el('span');
  const progress=el('i');
  const details=el('div','folio-info',name,role,el('div','folio-bond',level,xp),el('div','folio-progress',progress));
  details.setAttribute('aria-live','polite');
  details.setAttribute('aria-atomic','true');
  const picture=el('div','folio-art',canvas);
  const clips=el('div','folio-clips');
  clips.setAttribute('role','group');
  clips.setAttribute('aria-label',text('动作预览','Preview actions'));
  const motionOn=moving();
  const tip=note(motionOn ? text('点击动作预览，不改变队伍或经验。','Preview moves without changing the team or XP.') :
    text('静态预览，不改变队伍或经验。','Still previews leave the team and XP unchanged.'));
  const page=card(heading(caption,nav),el('div','folio-profile',picture,details),clips,tip);
  page.classList.add('pet-folio');
  page.setAttribute('aria-label',caption);
  let pose,playing,retired=false;
  function draw(frame){
    if(!ctx)return;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const winter=pet.winter && pet.winterPets.includes(kind);
    mascotRig.mascotArt.drawMainActor(ctx,kind,pose,frame,pose==='taskDesk'?11:8,11,1,
      {winter,reduced:!motionOn});
  }
  function stop(){
    if(!playing)return;
    clearTimeout(playing.timer);
    playing.watch.disconnect();
    playing.events.abort();
    playing=null;
    page.removeAttribute('data-playing');
  }
  retireGallery=()=>{retired=true;stop();};
  function preview(which,animate){
    if(retired)return;
    stop();
    // An action can still be visible when its sprite is above the clipped
    // part of the panel. Reveal that same card, never the chat scroller.
    if(animate && page.isConnected && !doc.hidden)
      page.scrollIntoView({block:'nearest',inline:'nearest',container:'nearest'});
    pose=which;
    for(const c of clips.children)pressed(c,c.dataset.pose===which);
    if(!animate || !motionOn || !ctx || doc.hidden || !page.isConnected){
      draw(4);return;
    }
    // One short performance at the rig's own cadence. No idle heartbeat,
    // background loop, stage observers, sound or bond notifications.
    const events=new AbortController();
    const watch=new IntersectionObserver(entries=>{
      if(playing===run && !entries.at(-1)?.isIntersecting)stop();
    });
    const run=playing={timer:0,watch,events};
    doc.addEventListener('visibilitychange',stop,{signal:events.signal});
    win.addEventListener('blur',stop,{signal:events.signal});
    watch.observe(canvas);
    page.dataset.playing=which;
    const started=performance.now(),tick=mascotRig.TICK;
    function paint(){
      if(playing!==run)return;
      if(!page.isConnected || doc.hidden || !moving())return stop();
      const elapsed=performance.now()-started,frame=Math.floor(elapsed/tick);
      if(frame>=26){draw(4);stop();return;}
      draw(frame);
      run.timer=setTimeout(paint,Math.ceil((frame+1)*tick-elapsed));
    }
    paint();
  }
  function step(delta){
    if(retired)return;
    const index=(petKinds.indexOf(kind)+petKinds.length+delta)%petKinds.length;
    ui.petGuideKind=kind=petKinds[index];
    const [label,trick,signature]=species[kind];
    const order=team.indexOf(kind);
    const status=order<0 ? text('未入队','Off team') : order===0 ? text('领队','Leader') :
      text('队员 ','Slot ')+(order+1);
    page.dataset.pet=kind;
    count.textContent=String(index+1).padStart(2,'0')+' / '+String(petKinds.length).padStart(2,'0');
    name.textContent=label;
    role.textContent=status+(pet.winter && pet.winterPets.includes(kind) ? text(' · 冬装',' · Winter') : '');
    const stats=bondCore.resolveBondLevel(mascot.bond().pets[kind].xp);
    level.textContent='Lv. '+stats.lv;
    xp.textContent=stats.xp+(stats.nextMinXp ? ' / '+stats.nextMinXp : '')+' XP';
    progress.style.width=stats.progress*100+'%';
    const moves=[[signature,trick],['slashPlan',text('做计划','Plan')],['taskDesk',text('敲键盘','Type')]];
    clips.replaceChildren(...moves.map(([key,title],i)=>{
      const label=text('预览','Preview ')+title;
      const b=button('chip',label,()=>preview(key,true),motionOn && icon('play',11),title);
      b.dataset.pose=key;
      return focusKey(b,'folio/move/'+i);
    }));
    preview(signature,delta!==0);
  }
  step(0);
  return page;
}
