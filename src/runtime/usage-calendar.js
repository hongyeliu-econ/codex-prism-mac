/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE
 * Adapted from XiGuaOhh/codex-prism v0.4.7, composer-controls.js and dock-views.js.
 * Local calendar. Only preferences and daily numeric aggregates reach disk. */
function calendarSettings(ui) {
  const {enabled,show}=heat.prefs;
  const track=text('记录每日 Token 用量','Track daily token usage');
  const display=text('首页显示热力图','Show heatmap on home');
  const clear=text('清空记录','Clear history');
  const recording=toggle(track,enabled,on=>heat.change({enabled:on}),
    text('只统计开启后收到的用量回报。暂停会保留已有记录。','Count new usage reports only. Pausing keeps existing history.'));
  recording.disabled=!heat.available && !enabled;
  return card(heading(text('用量热力图','Usage heatmap')),
    line(track,recording),
    !heat.available && note(text('当前环境无法在多窗口间去重，已暂停统计。','Window synchronization is unavailable. Tracking is paused.')),
    line(display,toggle(display,show,on=>heat.change({show:on}),
      text('隐藏卡片不影响统计。','Hiding the card leaves tracking unchanged.'))),
    note(text('仅在本机汇总，不读取对话，不上传。使用时清理 365 天以前的记录。隐藏并暂停后，记录会保留到下次使用或手动清空。首笔可能漏计，重启或恢复统计后会话可能重复计次。',
      'Daily totals stay local. No chat history or uploads. Records outside the 365-day window are trimmed during use. When hidden and paused, they remain until you resume or clear them. The first request may be missed. Sessions may count again after a restart or pause.')),
    button('chip',clear,()=>ui.ask(text('清空本机所有热力图记录？此操作无法撤销。','Clear all local heatmap history? This cannot be undone.'),
      text('确认清空','Clear data'),()=>heat.change({},true))));
}

function mountTokenCalendar() {
  const key='codex-prism:heat-v2',history='codex-prism:heat-days-v2';
  const ranges=['7','30','365'];
  const valid=n=>Number.isSafeInteger(n) && n>=0;
  const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const offset=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n,12);
  function load(name,max) {
    const raw=win.localStorage.getItem(name);
    if(raw==null)return undefined;
    if(raw.length<=max)try {return JSON.parse(raw);} catch {}
    return null;
  }
  const defaults={enabled:false,show:false,range:'365',revision:0};
  function readPrefs() {
    const p=load(key,256);
    if(typeof p?.enabled!=='boolean' || typeof p.show!=='boolean' ||
       !ranges.includes(p.range) || !valid(p.revision))return defaults;
    return {enabled:p.enabled,show:p.show,range:p.range,revision:p.revision};
  }
  const validDate=day=>typeof day==='string' && /^\d{4}-\d\d-\d\d$/.test(day) &&
    dayKey(new Date(day+'T12:00:00'))===day;
  function validDaily(counts) {
    if(!Array.isArray(counts) || counts.length!==4 || !counts.every(valid))return false;
    // The gap between the sum and its two components is unclassified usage.
    const [sum,input,output,sessions]=counts;
    return sum>0 && sum<=Number.MAX_SAFE_INTEGER/365 && input+output<=sum && sessions>0 && sessions<=sum;
  }
  function readDays(now=new Date()) {
    const days={},data=load(history,32768);
    if(!data || typeof data!=='object' || Array.isArray(data))return {days,stale:data!==undefined};
    const first=dayKey(offset(now,-364)),today=dayKey(now);
    for(const [day,counts] of Object.entries(data)) {
      if(day>=first && day<=today && validDate(day) && validDaily(counts))days[day]=counts;
    }
    return {days,stale:Object.keys(days).length!==Object.keys(data).length};
  }
  let prefs=defaults,days={},box,pane,closed=false,appOn=config.enabled;
  const active=()=>!closed && !disposed && config.enabled && prefs.enabled;
  const needsDays=()=>config.enabled && (prefs.enabled || prefs.show);
  const warn=()=>dock?.toast(text('本机存储不可用，无法保存用量。','Local storage unavailable. Usage could not be saved.'));
  // A second, short lock serializes preferences, pruning and writes. A clear
  // or pause invalidates any pending reports from the previous generation.
  let session,clock=0,scheduledDay,pruning=false,unsupported=false;
  function capable() {
    try {return !unsupported && !!(win.navigator.locks?.request && win.BroadcastChannel && win.crypto?.subtle);}
    catch {return false;}
  }
  function transaction(fn) {
    const run=()=>{if(!closed && !disposed)fn();};
    try {
      if(win.navigator.locks?.request)win.navigator.locks.request(history,run).catch(warn);
      else run();
    } catch {warn();}
  }
  function sync(repaintDock=true,cleared=false) {
    if(closed || disposed)return;
    const before=prefs;
    try {
      prefs=readPrefs();
      const snapshot=needsDays()?readDays():{days:{}};
      days=snapshot.days;
      if(session)for(const [day,target] of session.pending){
        if(days[day]?.[0]>=target[0])session.pending.delete(day);
      }
      if(snapshot.stale && !pruning){
        pruning=true;
        transaction(()=>{
          pruning=false;
          if(!needsDays())return;
          const kept=readDays();
          if(kept.stale)storeDays(kept.days);
        });
      }
    } catch {prefs={...prefs,enabled:false,show:false};days={};if(repaintDock)warn();}
    if(cleared || before.revision!==prefs.revision || before.show!==prefs.show ||
       before.enabled!==prefs.enabled)remove(true);
    else if(before.range!==prefs.range)removeCopies();
    apply(true);
    if(repaintDock)dock?.apply();
  }
  function change(patch,erase=false) {
    transaction(()=>{
      const before=readPrefs(),next={...before,...patch};
      if(!before.revision && patch.enabled && patch.show==null)next.show=true;
      if(erase || !before.revision || before.enabled!==next.enabled)
        next.revision=before.revision===Number.MAX_SAFE_INTEGER?1:before.revision+1;
      win.localStorage.setItem(key,JSON.stringify(next));
      if(erase)win.localStorage.removeItem(history);
      sync(true,erase);
    });
  }
  function storeDays(data) {
    if(Object.keys(data).length)win.localStorage.setItem(history,JSON.stringify(data));
    else win.localStorage.removeItem(history);
  }
  listen(win,'storage',e=>{
    if(e.key!==key && e.key!==history && e.key!==null)return;
    if(e.key===history && !needsDays())return;
    try {if(e.storageArea && e.storageArea!==win.localStorage)return;} catch {return;}
    // Storage.clear() doesn't notify the window that called it. Ask that
    // window to reread its own settings too, without sending any history.
    if(session && (e.key===null || (e.key===key && e.newValue===null))){
      try {session.bus.postMessage({reset:true,revision:session.revision});} catch {}
      disconnect();
    }
    sync(e.key!==history,e.key===null || e.newValue===null);
  });
  // Advance at local midnight, including DST changes. No interval, render
  // loop or wake-up while there is neither a card nor history to expire.
  function midnight() {
    const now=new Date(),today=dayKey(now);
    const needed=needsDays() && (prefs.show || Object.keys(days).length>0);
    if(needed && scheduledDay===today)return;
    clearTimeout(clock);scheduledDay=null;
    if(!needed)return;
    scheduledDay=today;
    const tomorrow=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    clock=setTimeout(()=>{scheduledDay=null;if(needsDays())sync(false);},Math.max(100,tomorrow-now+100));
  }
  // Mirror an absolute daily total before attempting the write. A newly
  // elected writer can finish a crashed writer's commit, or recognize it
  // already succeeded. The same comparison makes retries idempotent.
  function commit(s) {
    if(!s.writer || s.writing || !s.pending.size)return;
    s.writing=true;
    transaction(()=>{
      s.writing=false;
      if(!active() || session!==s)return;
      const live=readPrefs();
      if(!live.enabled || live.revision!==s.revision)return sync();
      const now=new Date(),data=readDays(now).days,first=dayKey(offset(now,-364)),today=dayKey(now);
      let dirty=false;
      for(const [date,values] of s.pending) {
        if(date<first || date>today || data[date]?.[0]>=values[0])continue;
        data[date]=values;dirty=true;
      }
      if(dirty)storeDays(data);
      s.pending.clear();
      days=data;midnight();render();
    });
  }
  function add(s,day,delta) {
    const prior=s.pending.get(day)||days[day]||[0,0,0,0];
    const target=prior.map((n,i)=>n+delta[i]);
    target[3]=Math.max(1,target[3]);
    if(!validDaily(target))return;
    remember(s.pending,day,target);
    s.bus.postMessage({day,target,revision:s.revision});
    commit(s);
  }
  function mirror(s,day,target) {
    if(!validDate(day) || !validDaily(target) ||
       days[day]?.[0]>=target[0] || s.pending.get(day)?.[0]>=target[0])return;
    remember(s.pending,day,target);
    commit(s);
  }

  // Input includes cached tokens. Output includes reasoning tokens. If only
  // the inclusive total is known, leave the split unknown instead of guessing.
  function counts(sample) {
    const input=sample?.inputTokens,output=sample?.outputTokens;
    if(valid(input) && valid(output))return valid(input+output)?[input+output,input,output]:null;
    if((input!=null && !valid(input)) || (output!=null && !valid(output)))return null;
    return valid(sample?.totalTokens)?[sample.totalTokens,null,null]:null;
  }
  const token=id=>typeof id==='string' && /^[0-9a-f]{32}$/.test(id);
  const validCounts=a=>Array.isArray(a) && a.length===3 && valid(a[0]) &&
    ((a[1]===null && a[2]===null) || (valid(a[1]) && valid(a[2]) && a[1]+a[2]===a[0]));
  function remember(map,k,value) {
    map.delete(k);map.set(k,value);
    if(map.size>512)map.delete(map.keys().next().value);
  }
  function observe(s,event) {
    const {owner,turn,total,last,at}=event;
    if(!token(owner) || (!token(turn) && turn!==null) || !valid(at) || at>Date.now()+1000)return;
    if(event.start===true) {
      if(turn && at>=s.since)remember(s.starts,turn,at);
      return;
    }
    if(!validCounts(total) || !(last===null || validCounts(last)))return;
    const prev=s.cursors.get(owner),baseline=prev?.counts;
    // First snapshots can be replays on attach, restart or resume. Only a
    // matching live turn start qualifies its last request as new usage.
    const started=s.starts.get(turn);
    s.starts.delete(turn);
    const latest=last && last[0]<=total[0] && (last[1]===null || total[1]===null ||
      (last[1]<=total[1] && last[2]<=total[2]));
    let delta=0,input=0,output=0;
    if(baseline) {
      if(total[0]<=baseline[0])return;
      delta=total[0]-baseline[0];
      if(total[1]!==null && baseline[1]!==null) {
        if(total[1]<baseline[1] || total[2]<baseline[2])return;
        input=total[1]-baseline[1];output=total[2]-baseline[2];
      }
    } else if(started!=null && at>=started && latest)delta=last[0];
    if(delta && !input && !output && latest && last[0]===delta && last[1]!==null) {
      input=last[1];output=last[2];
    }
    const day=dayKey(new Date(at));
    remember(s.cursors,owner,{counts:total,day:delta?day:prev?.day});
    if(delta && s.writer)add(s,day,[delta,input,output,Number(day!==prev?.day)]);
  }

  // All open windows mirror the same transient high-water marks. Only the
  // Web Lock owner commits daily numbers. New windows ask for the current
  // marks once, so taking over a detached window doesn't recount its work.
  // The channel never carries a raw host, thread or turn identifier.
  function deliver(s,event,local) {
    if(s!==session || !active() || event?.revision!==s.revision)return;
    if(event.reset===true)return sync();
    if(!s.ready) {
      if(s.waiting.length<128)s.waiting.push([event,local]);
      return;
    }
    if(event.join===true) {
      if(s.writer) {
        s.bus.postMessage({revision:s.revision,cursors:[...s.cursors]});
        for(const [day,target] of s.pending)s.bus.postMessage({day,target,revision:s.revision});
      }
      return;
    }
    if(event.target)return mirror(s,event.day,event.target);
    if(Array.isArray(event.cursors)) {
      if(s.writer || event.cursors.length>512)return;
      for(const pair of event.cursors) {
        if(!Array.isArray(pair) || pair.length!==2)continue;
        const [id,item]=pair,prev=s.cursors.get(id);
        if(!token(id) || !validCounts(item?.counts) ||
           (item.day!=null && !validDate(item.day)))continue;
        if(!prev || item.counts[0]>=prev.counts[0])remember(s.cursors,id,{counts:item.counts,day:item.day});
      }
      return;
    }
    if(local)s.bus.postMessage(event);
    observe(s,event);
  }
  async function fingerprint(key) {
    const bytes=new TextEncoder().encode(instance+'\nheat\n'+key);
    const hash=await win.crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash,0,16),n=>n.toString(16).padStart(2,'0')).join('');
  }
  // Keep the first snapshot and highest compatible endpoint of each burst.
  // This preserves a fresh first request or baseline and all later deltas
  // with one pair of digests. Raw identities only live in this bounded queue.
  async function drain(s) {
    try {
      while(s===session && s.queue.length) {
        const {thread,id,start,first,latest}=s.queue.shift();
        const [owner,turn]=await Promise.all([fingerprint(thread),id?fingerprint(thread+'\n'+id):null]);
        if(s!==session)return;
        for(const event of [start,first,latest])if(event)
          deliver(s,{...event,owner,turn,revision:s.revision},true);
      }
    } catch {s.unavailable();}
    finally {s.busy=false;}
  }
  function enqueue(s,thread,id,event) {
    let entry=s.queue.at(-1);
    const day=dayKey(new Date(event.at));
    if(!entry || entry.thread!==thread || entry.id!==id || entry.day!==day || event.start){
      if(s.queue.length>=512)s.queue.shift();
      s.queue.push(entry={thread,id,day});
    }
    if(event.start)entry.start=event;
    else if(!entry.first)entry.first=event;
    else {
      const before=(entry.latest||entry.first).total,after=event.total;
      if(after[0]>before[0] && (after[1]===null || before[1]===null ||
          (after[1]>=before[1] && after[2]>=before[2])))entry.latest=event;
    }
    if(!s.busy){s.busy=true;queueMicrotask(()=>drain(s));}
  }
  function report(e) {
    const s=session,msg=e.data;
    if(!s || !active() || e.source!==win || e.origin!==win.location.origin ||
       msg?.type!=='mcp-notification')return;
    const start=msg.method==='turn/started';
    if(!start && msg.method!=='thread/tokenUsage/updated')return;
    const {threadId,turnId,turn,tokenUsage,startedAtMs,startedAt}=msg.params||{};
    const host=msg.hostId??'local',id=turnId??turn?.id;
    const validId=k=>typeof k==='string' && /^[\w.:-]{1,160}$/.test(k);
    if(!validId(host) || !validId(threadId) || ((start || id!=null) && !validId(id)))return;
    const at=Date.now();
    if(start) {
      const raw=turn?.startedAtMs??turn?.startedAt??startedAtMs??startedAt;
      // Reject replays of a turn already in progress at enable or restart.
      // A missing or ambiguous start time leaves the first report a baseline.
      if(!Number.isFinite(raw))return;
      const time=raw<1e11?raw*1000:raw;
      if(time>at+1000 || time<s.since)return;
    }
    const total=counts(tokenUsage?.total),last=counts(tokenUsage?.last);
    if(!start && !total)return;
    // Both host and thread may themselves contain colons.
    const thread=JSON.stringify([host,taskThread(host,threadId)]);
    enqueue(s,thread,id,{start,at,total,last});
  }
  function disconnect() {
    const s=session;
    if(!s)return;
    session=null;
    s.abort.abort();s.release?.();s.bus?.close();
    s.queue.length=s.waiting.length=0;s.starts.clear();s.cursors.clear();s.pending.clear();
  }
  function connect() {
    if(session && (!active() || session.revision!==prefs.revision))disconnect();
    if(session || !active() || !capable())return;
    const name='codex-prism:heat:'+instance;
    const s={since:Date.now(),revision:prefs.revision,abort:new AbortController(),
      cursors:new Map(),starts:new Map(),pending:new Map(),waiting:[],queue:[],unavailable};
    const {signal}=s.abort;
    function unavailable() {
      if(s!==session || closed || disposed)return;
      unsupported=true;
      disconnect();render();
      dock?.toast(text('无法在多窗口间同步用量，已暂停统计。','Tracking paused because window sync is unavailable.'));
    }
    function elect(lock) {
      if(session!==s)return;
      s.writer=!!lock;s.ready=true;
      if(!lock)s.bus.postMessage({join:true,revision:s.revision});
      for(const args of s.waiting.splice(0))deliver(s,...args);
      if(lock) {
        commit(s);
        return new Promise(resolve=>{s.release=resolve;});
      }
      return win.navigator.locks.request(name,{signal},elect);
    }
    try {
      session=s;
      s.bus=new win.BroadcastChannel(name);
      s.bus.onmessage=e=>deliver(s,e.data,false);
      win.addEventListener('message',report,{signal});
      win.navigator.locks.request(name,{ifAvailable:true},elect).catch(unavailable);
    } catch {unavailable();}
  }

  // A single normal-flow card on the active home page. Keep the native rail,
  // editor, attachments and pet stage together. No overlay over host controls.
  let root,view,paint=0,fitFrame=0,fitObserver,restore;
  function fit() {
    if(!root || fitFrame)return;
    fitFrame=requestAnimationFrame(()=>{
      fitFrame=0;
      const home=root?.nextElementSibling;
      if(!root?.isConnected || !box?.isConnected || !home)return;
      const editor=box.getBoundingClientRect(),group=home.getBoundingClientRect();
      const width=editor.width,space=innerHeight-Math.max(editor.height,group.height);
      if(!width)return;
      if(restore) {
        if(Math.abs(width-restore.width)<.5 && space<restore.space && prefs.range===restore.range)return;
        restore=null;root.hidden=false;fit();
        return;
      }
      // DOMRect uses viewport pixels. Only the card's own inherited zoom
      // applies to its CSS width, even if the editor has a zoomed wrapper.
      const cssWidth=Math.round(width/(root.currentCSSZoom||1)*100)/100+'px';
      if(root.style.getPropertyValue('--hm-width')!==cssWidth)root.style.setProperty('--hm-width',cssWidth);
      const card=root.getBoundingClientRect();
      const overflow=Math.max(Math.max(editor.bottom,group.bottom)-innerHeight+8,-card.top);
      if(overflow>0 && card.height) {
        // Hiding changes the layout. Remember the space required to avoid
        // oscillating as the observer sees that newly freed space.
        restore={width,space:space+overflow+2,range:prefs.range};
        root.hidden=true;
      }
    });
  }
  // Codex can cache complete home pages with cloneNode(true). The copies
  // contain usage labels but have no controller. Sweep only on transitions,
  // never on a steady layout scan, report or streaming update.
  const cardId='codex-prism-heatmap';
  function discard(card) {
    card.replaceChildren();
    card.remove();
  }
  function removeCopies() {
    if(!doc.getElementById(cardId))return;
    for(const copy of doc.querySelectorAll('#'+cardId))if(copy!==root)discard(copy);
  }
  function remove(copies=false) {
    if(root) {
      fitObserver.disconnect();
      win.removeEventListener('resize',fit);
      cancelAnimationFrame(fitFrame);cancelAnimationFrame(paint);fitFrame=paint=0;
      discard(root);root=view=restore=fitObserver=null;
    }
    if(copies)removeCopies();
  }
  function build(today,locale) {
    const range=prefs.range,span=Number(range),year=span===365,week=span===7;
    const fmt=new Intl.NumberFormat(locale),compact=new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:2});
    const dateFmt=new Intl.DateTimeFormat(locale,{month:'short',day:'numeric',year:'numeric'});
    const caption=new Intl.DateTimeFormat(locale,year?{month:'short'}:week?{weekday:'short'}:{month:'numeric',day:'numeric'});
    const amount=n=>n>=1000000?compact.format(n):fmt.format(n);
    const total=el('strong'),used=el('strong'),sessions=el('strong'),status=el('span','cp-heat-paused');
    used.dataset.active='';sessions.dataset.sessions='';
    const metric=(label,value,hint)=>{
      const node=el('div','cp-heat-metric',el('span','',label),value);
      node.title=hint;
      return node;
    };
    const tabs=el('div','cp-heat-ranges');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label',text('统计范围','Period'));
    for(const d of ranges) {
      const b=button('',text('近 '+d+' 天','Last '+d+' days'),()=>{if(prefs.range!==d)change({range:d});},
        text(d+' 天',d+'d'));
      b.dataset.range=d;
      tabs.append(pressed(b,d===range));
    }
    const head=el('div','cp-heat-head',
      metric(text('Token 用量','Tokens'),total,text('输入与输出合计，缓存输入仅计一次','Input plus output, cached input counted once')),
      metric(text('活跃天数','Active days'),used,text('收到新增用量的日期数','Days with new usage')),
      metric(text('估算会话','Est. sessions'),sessions,text('同一会话每天计一次，重启或恢复统计后可能重复计次',
        'A session counts once per day and can count again after a restart or pause')),tabs);
    const grid=el('div','cp-heat-grid'),months=el('div','cp-heat-months'),labels=el('div','cp-heat-labels');
    grid.setAttribute('role','group');
    grid.setAttribute('aria-label',text('每日用量，方向键选择日期','Daily usage. Use arrow keys to select a date.'));
    if(year)for(const label of locale==='zh-CN'?['一','','三','','五','','日']:['M','','W','','F','','S'])
      labels.append(el('span','',label));
    months.setAttribute('aria-hidden','true');labels.setAttribute('aria-hidden','true');
    const canvas=el('div','cp-heat-canvas',months,grid);
    const pan=el('div','cp-heat-scroll',canvas);
    const legend=el('div','cp-heat-key',text('少','Less'));
    legend.setAttribute('aria-hidden','true');
    for(let i=0;i<=4;i++){const chip=el('i');chip.dataset.level=i;legend.append(chip);}
    legend.append(text('多','More'));
    const tip=el('output','cp-heat-detail'),cells=[];
    tip.id='codex-prism-heat-tip';tip.setAttribute('aria-live','off');
    const now=new Date(),lead=year?(now.getDay()+6)%7:0;
    for(let index=0;index<span;index++) {
      const date=offset(now,index-span+1),day=dayKey(date);
      const column=year?Math.floor((lead+index)/7):index;
      if(year ? date.getDate()===1 && column<51 : week || (index<25 && index%7===0) || index===span-1) {
        const label=el('span','',caption.format(date));
        label.style.gridColumn=String(column+1);months.append(label);
      }
      const cell=el('span');
      cell.dataset.day=day;cell.dataset.index=index;
      cell.setAttribute('role','img');cell.tabIndex=day===today?0:-1;
      if(!index && lead)cell.style.gridRow=String(lead+1);
      if(day===today)cell.setAttribute('aria-current','date');
      grid.append(cell);cells.push({day,date,cell});
    }
    const put=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
    const split=([n,input,output])=>n && input+output===n?
      text('输入 ','In ')+fmt.format(input)+'  ·  '+text('输出 ','Out ')+fmt.format(output):'';
    let highlighted,summary;
    function show(cell) {
      if(highlighted && highlighted!==cell)highlighted.removeAttribute('aria-describedby');
      highlighted=cell;
      setAttr(tip,'role',cell?'tooltip':null);
      if(cell)cell.setAttribute('aria-describedby',tip.id);
      put(tip,cell?cell.getAttribute('aria-label'):summary);
    }
    const focusCell=()=>grid.contains(doc.activeElement)?doc.activeElement:null;
    grid.onpointerover=e=>{if(e.target.dataset.day)show(e.target);};
    grid.onpointerleave=()=>show(focusCell());
    grid.addEventListener('focusin',e=>{
      if(!e.target.dataset.day)return;
      const last=grid.querySelector('[tabindex="0"]');
      if(last!==e.target){if(last)last.tabIndex=-1;e.target.tabIndex=0;}
      show(e.target);
    });
    grid.addEventListener('focusout',()=>show(null));
    grid.onkeydown=e=>{
      const index=Number(e.target.dataset.index);
      if(!cells[index] || e.altKey || e.ctrlKey || e.metaKey || e.isComposing)return;
      if(e.key==='Escape') {show(null);e.stopPropagation();return;}
      const jump=year?7:1;
      const step=({ArrowUp:-1,ArrowDown:1,ArrowLeft:-jump,ArrowRight:jump,Home:-index,End:span-1-index})[e.key];
      if(!Number.isInteger(step))return;
      e.preventDefault();e.stopPropagation();
      cells[Math.max(0,Math.min(index+step,span-1))].cell.focus();
    };
    const focusedTab=root.contains(doc.activeElement) && doc.activeElement.dataset.range;
    const focusedDay=root.contains(doc.activeElement) && doc.activeElement.dataset.day;
    root.dataset.range=range;
    root.setAttribute('aria-label',text('每日 Token 用量热力图','Daily token heatmap'));
    root.replaceChildren(head,el('div','cp-heat-chart',year&&labels,pan),el('div','cp-heat-foot',status,tip,legend));
    if(focusedTab)tabs.querySelector('[data-range="'+focusedTab+'"]')?.focus({preventScroll:true});
    if(focusedDay)(cells.find(item=>item.day===focusedDay)||cells.at(-1)).cell.focus({preventScroll:true});
    return {today,locale,range,update(){
      let sum=0,input=0,output=0,visits=0,activeDays=0,peak=1;
      for(const {day} of cells) {
        const counts=days[day];
        if(!counts)continue;
        sum+=counts[0];input+=counts[1];output+=counts[2];visits+=counts[3];activeDays++;
        peak=Math.max(peak,counts[0]);
      }
      setAttr(total,'data-total',sum);
      total.title=fmt.format(sum)+' tokens';
      put(total,amount(sum));put(used,fmt.format(activeDays));put(sessions,amount(visits));
      status.hidden=!!session;
      put(status,prefs.enabled?text('暂不可用','Unavailable'):text('已暂停','Paused'));
      for(const item of cells) {
        const {day,date,cell}=item;
        const counts=days[day],n=counts?.[0]||0;
        const level=n?Math.ceil(4*Math.sqrt(n/peak)):0;
        if(level!==item.level){item.level=level;cell.dataset.level=level;}
        if(n===item.n && item.input===counts?.[1] && item.output===counts?.[2])continue;
        item.n=n;item.input=counts?.[1];item.output=counts?.[2];
        cell.dataset.count=n;
        cell.setAttribute('aria-label',[dateFmt.format(date),fmt.format(n)+' tokens',counts&&split(counts)].filter(Boolean).join('  ·  '));
      }
      summary=split([sum,input,output]) || (sum?text('输入和输出明细不完整','Input and output breakdown unavailable'):
        text('此时段暂无记录','No usage recorded in this period'));
      show(highlighted);
    }};
  }
  function render() {
    if(!root || doc.hidden || paint)return;
    paint=requestAnimationFrame(()=>{
      paint=0;
      if(!root || closed || disposed || doc.hidden)return;
      const today=dayKey(new Date()),locale=text('zh-CN','en-US');
      if(view?.today!==today || view.locale!==locale || view.range!==prefs.range) {
        view=build(today,locale);
        fit();
      }
      view.update();
    });
  }
  function refresh(force=false) {
    if(closed || disposed || !config.enabled || !prefs.show || !box?.isConnected || !pane || doc.hidden)return remove();
    const home=box.closest('[data-composer-placement="home"]');
    if(!home || inSideChat(home) || inactiveSurface(home) ||
       home.closest('[data-floating-chat-surface],[data-question-open],[role="dialog"]'))return remove();
    if(root?.isConnected && root.nextElementSibling===home) {
      if(force || view?.locale!==text('zh-CN','en-US'))render();
      return;
    }
    remove(true);
    root=el('section','cp-heat');
    root.id=cardId;
    home.before(root);
    fitObserver=new ResizeObserver(fit);
    fitObserver.observe(root);fitObserver.observe(home);fitObserver.observe(box);
    win.addEventListener('resize',fit);
    render();
  }
  function apply(force=false) {
    if(appOn!==config.enabled) {
      appOn=config.enabled;
      if(appOn)return sync(false);
      disconnect();remove(true);days={};midnight();
    }
    if(!appOn)return;
    connect();midnight();refresh(force);
  }
  listen(doc,'visibilitychange',()=>{
    if(doc.hidden){if(root)remove(true);}
    else if(needsDays())sync(false);
  });
  listen(win,'focus',()=>{if(session)commit(session);});
  listen(win,'pagehide',()=>{disconnect();remove(true);});
  listen(win,'pageshow',()=>{if(needsDays())sync();});
  removeCopies();
  sync(false);
  return {
    get prefs(){return prefs;},
    get available(){return capable();},
    change,apply,place(node,area){
      if(node!==box) {
        if(root && node){fitObserver.unobserve(box);fitObserver.observe(node);}
        if(!node || !prefs.show)removeCopies();
      }
      box=node;pane=area;refresh();
    },
    destroy(){closed=true;clearTimeout(clock);disconnect();remove(true);box=pane=null;days={};},
  };
}
