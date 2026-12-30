/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE
 * Partial-window continuity inspired by RMvdesi/Obsidian Prism #580.
 * Only consume the host's local, opt-in quota notifications. */
/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE
 * Passive Codex percentage windows. No polling, storage, account requests,
 * token-to-quota conversion or sharing with another window. */
function mountQuotaPace() {
  const minute=60000,hour=60*minute,stale=30*minute;
  let live,box,owner,plan,refresh,windows=[],carried=-1,status='';
  const invalidated=v=>v?.disabled===true || v?.enabled===false || v?.expired===true ||
    v?.status==='disabled' || v?.status==='expired';
  function read(raw,prior,at) {
    if(!raw || invalidated(raw))return null;
    const {usedPercent:used,windowDurationMins:minutes,resetsAt:seconds}=raw;
    // These are Unix seconds and a duration in minutes. Never guess units.
    if(!Number.isFinite(used) || used<0 || used>100 || !Number.isSafeInteger(minutes) ||
       minutes<1 || minutes>525600 || !Number.isSafeInteger(seconds))return null;
    const reset=seconds*1000;
    if(!Number.isSafeInteger(reset) || reset<=at || reset>at+minutes*minute+1000)return null;
    const span=minutes>=1440 ? 12*hour : hour;
    const step=minutes>=1440 ? 5*minute : minute;
    const last=prior?.samples.at(-1);
    let samples=[];
    if(prior?.reset===reset && prior.minutes===minutes && at>=last.at &&
       at-last.at<stale && used>=last.used) {
      if(used===last.used && at-last.at<minute)return prior;
      samples=prior.samples.filter(p=>at-p.at<=span);
      // Keep only the latest snapshot in each bin, including bursty replays.
      if(Math.floor(last.at/step)===Math.floor(at/step))samples.pop();
    }
    samples.push({at,used});
    return {minutes,reset,samples,expires:Math.min(reset,at+stale)};
  }
  function pace(row) {
    const points=row.samples,first=points[0],last=points.at(-1);
    const elapsed=last.at-first.at,delta=last.used-first.used;
    // Reject a single jump, including a replay repeated over several minutes.
    if(points.length<3 || elapsed<5*minute || delta<2 ||
       !points.some(p=>p.used>first.used && p.used<last.used))return null;
    return {rate:delta*hour/elapsed,elapsed,eta:last.at+(100-last.used)*elapsed/delta};
  }
  function clear() {
    windows=[];owner=plan=undefined;carried=-1;status='';
    clearTimeout(refresh);
    box?.replaceChildren();
  }
  function retire(at,disabled=false) {
    live.cutoff=live.since=at;
    clear();
    if(disabled)status='disabled';
    paint();
  }
  // Rolling snapshots can omit either period or explicitly send null. A
  // missing period is never a new observation. Reuse the exact old sample,
  // including its timer, only when the other period supplies fresh evidence.
  function merge(limit,id,at,now,native,restricted) {
    const tier=limit.planType;
    const known=typeof tier==='string' && tier!=='unknown' && /^[a-z][a-z0-9_]{0,63}$/.test(tier);
    const samePlan=known && tier===plan;
    const sameAccount=id!=null && id===owner && !(known && plan && !samePlan);
    // Native AccountRateLimitsUpdatedNotification has no accountId. In
    // that format, require a stable plan and an unbroken, non-decreasing
    // reading of the sibling period in this connection's Codex bucket.
    const rolling=native && owner==null && samePlan;
    // Direct percentages cannot assert that a spend restriction has lifted.
    // Do not carry old readings or fit a forecast across such an event.
    const state=restricted?'restricted':id==null && !(native && known)?'unbound':'';
    const prior=!state && !status && (sameAccount || rolling) ? windows : [];
    const next=[read(limit.primary,prior[0],at),read(limit.secondary,prior[1],at)];
    let keep=-1;
    if(prior.length && !!next[0]!==!!next[1]) {
      const i=next[0]?0:1,other=1-i,previous=prior[other],fresh=next[i],base=prior[i];
      const omitted=other===1?limit.secondary==null:limit.primary==null;
      if(omitted && previous?.expires>now && fresh.expires>now && previous.minutes!==fresh.minutes &&
         (sameAccount || (base?.expires>now && base.reset===fresh.reset && base.minutes===fresh.minutes &&
           fresh.samples.at(-1).used>=base.samples.at(-1).used))) {
        next[other]=previous;
        keep=other;
      }
    }
    if(id!==owner && windows.some(Boolean))live.cutoff=at;
    owner=id;
    plan=known && (id!=null || native)?tier:sameAccount?plan:undefined;
    if(state===status && keep===carried && next.every((row,i)=>row===windows[i]))return;
    carried=keep;windows=next;status=state;
    paint();
  }
  function receive(e) {
    const msg=e.data;
    if(!msg || !live || !config.enabled || disposed)return;
    // The same channel also carries every streaming delta. Reject those
    // before touching the window or allocating any per-report state.
    const notification=msg.type==='mcp-notification';
    const report=notification && msg.method==='account/rateLimits/updated';
    if(!report) {
      const changed=notification
        ? msg.method==='account/updated' || msg.method==='account/login/completed' || msg.method==='account/gatewayOAuth/changed'
        : msg.type==='codex-app-server-connection-changed' || msg.type==='codex-app-server-initialized' ||
          msg.type==='codex-app-server-fatal-error' || msg.type==='chatgpt-auth-token-unavailable';
      if(!changed)return;
    }
    if(e.source!==win || e.origin!==win.location.origin || (msg.hostId!=null && msg.hostId!=='local'))return;
    const now=Date.now(),at=msg.receivedAtMs??now,params=msg.params;
    if(!Number.isSafeInteger(at) || at>now || at<live.since || (report && now-at>minute))return;
    if(!report)return retire(at);
    if(msg.hostId!=='local' || (msg.receivedAtMs!=null && at<=live.cutoff))return;
    const mapped=params?.rateLimitsByLimitId,limit=mapped==null?params?.rateLimits:mapped.codex;
    // A new account can first report only other products. Retire the previous
    // balance and advance the replay cutoff even without a Codex bucket.
    const id=params?.accountId??limit?.accountId??undefined;
    if(id!=null && (typeof id!=='string' || !id.length || id.length>256 || id.trim()!==id ||
       (limit?.accountId!=null && id!==limit.accountId)))return retire(at);
    const codex=limit && (limit.limitId==='codex' || (limit.limitId==null && (mapped!=null || limit.limitName==='codex')));
    // The legacy single-bucket view may have two null names. Accept only
    // a complete, unaliased native shape here, and never join its samples.
    const single=limit && mapped==null && !Object.hasOwn(params,'accountId') && !Object.hasOwn(limit,'accountId');
    const unnamed=single && limit.limitId===null && limit.limitName===null && limit.normalModelSlug===null &&
      Object.hasOwn(limit,'planType') && Object.hasOwn(limit,'primary') && Object.hasOwn(limit,'secondary');
    if(mapped && Object.hasOwn(mapped,'codex') && !codex)return retire(at);
    if(!codex && !unnamed && id==null)return;
    live.since=at;
    if(!codex && !unnamed) {
      if(id!==owner)return retire(at);
      return;
    }
    if(invalidated(limit))return retire(at,true);
    const restricted=params.ordinaryUsageAllowed===false || limit.spendControlReached===true ||
      (typeof limit.rateLimitReachedType==='string' && !!limit.rateLimitReachedType);
    merge(limit,id,at,now,single && codex && limit.normalModelSlug==null,restricted);
  }
  function paint(mounting=false) {
    clearTimeout(refresh);
    const now=Date.now();
    let due=Infinity;
    for(let i=0;i<windows.length;i++) {
      const row=windows[i];
      if(row && row.expires>now && row.samples.at(-1).at<=now)due=Math.min(due,row.expires);
      else windows[i]=null;
    }
    if(!Number.isFinite(due)){
      owner=plan=undefined;
      if(status!=='disabled')status='';
    }
    // Wake once on expiry, never once per second. Reopening the Dock
    // rebuilds the panel from memory, so a hidden panel need not be drawn.
    const visible=box && (mounting || (box.isConnected && !doc.hidden && de.hasAttribute('data-codex-prism-open')));
    if(visible) {
      const title=el('div','cp-quota-line',el('strong','',text('Codex 额度','Codex limits')));
      const rows=windows.filter(Boolean);
      box.replaceChildren(title);
      if(!rows.length)box.append(note(status==='disabled'?text('客户端已停用这组额度，或额度已过期。','These limits have been disabled or expired.'):
        text('等待本窗口收到客户端的额度更新。数据仅保留在内存中。',
          'Waiting for Codex to report limits in this window. Samples stay in memory.')));
      else {
        const locale=text('zh-CN','en-US');
        const date=new Intl.DateTimeFormat(locale,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
        const num=new Intl.NumberFormat(locale,{maximumFractionDigits:2});
        const latest=Math.max(...rows.map(row=>row.samples.at(-1).at));
        const clock=new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
        const stamp=clock.format(latest);
        title.append(el('span','cp-quota-asof',text(stamp+' 更新','Updated '+stamp)));
        for(const row of rows) {
          const {minutes,reset}=row,{used,at}=row.samples.at(-1);
          const period=minutes%1440===0?minutes/1440+text(' 天','d'):
            minutes%60===0?minutes/60+text(' 小时','h'):minutes+text(' 分钟','m');
          const balance=num.format(100-used)+'%';
          const label=el('div','cp-quota-line',el('span','',period),
            el('b','',text('剩余 '+balance,balance+' left')));
          const meter=el('div','cp-quota-meter',el('i'));
          meter.setAttribute('aria-hidden','true');
          meter.firstChild.style.width=(100-used)+'%';
          const periodEnd=el('div','cp-quota-times',el('span','',text('重置于 ','Resets ')+date.format(reset)));
          if(row===windows[carried] || at!==latest){
            const previous=el('span','cp-quota-last',text('上次读数 ','Last read ')+clock.format(at));
            previous.title=text('仅显示到 ','Shown until ')+date.format(row.expires);
            periodEnd.append(previous);
          }
          const details=el('div','cp-quota-row',label,meter,periodEnd);
          const trend=pace(row);
          if(status || used>=100){box.append(details);continue;}
          if(trend && trend.eta>now) {
            const {rate,elapsed,eta}=trend;
            const span=Math.round(elapsed/minute);
            const speed=num.format(rate);
            const end=eta>=reset ? text('预计重置前仍有余量','Estimated to last until reset') :
              text('预计 '+date.format(eta)+' 达到上限','Estimated limit at '+date.format(eta));
            details.append(el('span','cp-quota-pace',text('近 '+span+' 分钟平均每小时消耗 '+speed+' 个百分点',
              speed+' pp/h over '+span+' min')+' · '+end));
            due=Math.min(due,eta);
          } else if(trend) {
            details.append(el('span','',text('预计耗尽时间已过，等待最新读数。','Estimate elapsed. Waiting for a new reading.')));
          } else {
            const pending=el('span','',text('等待更多样本再估算','Waiting for more samples to estimate pace'));
            pending.title=text('至少 3 次读数跨越 5 分钟，期间需有两次增长，合计不低于 2 个百分点。',
              'Needs 3 readings over at least 5 minutes and 2 increases totaling at least 2 percentage points.');
            pending.setAttribute('aria-description',pending.title);
            details.append(pending);
          }
          box.append(details);
        }
        const info=status==='restricted'?text('客户端报告当前使用受限，仅显示本次读数。','The client reports usage limits. Showing current readings only.'):
          status==='unbound'?text('无法确认连续读数的归属，仅显示本次数据。','Unable to match reports. Showing current readings only.'):
          text('按近期消耗速度估算，不含额外点数。','Estimates use recent rates and exclude extra credits.');
        box.append(note(info+text('各档读数保留至重置，最长 30 分钟。暂停或清空即丢弃。',
          ' Each reading expires at reset or after 30 minutes. Pause or clear to discard.')));
      }
    } else if(box)box.replaceChildren();
    if(Number.isFinite(due))refresh=setTimeout(paint,Math.max(1,due-now));
  }
  return {
    start(signal) {
      if(signal.aborted || disposed)return;
      live={since:Date.now(),cutoff:0,signal};
      const stop=()=>{
        if(live?.signal!==signal)return;
        live=null;clear();box?.remove();box=null;
      };
      signal.addEventListener('abort',stop,{once:true});
      win.addEventListener('message',receive,{signal});
      doc.addEventListener('visibilitychange',()=>paint(),{signal});
    },
    panel() {
      if(!live || !config.enabled)return null;
      box=el('div','cp-quota');
      paint(true);
      return box;
    },
  };
}
