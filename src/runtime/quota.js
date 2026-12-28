/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE
 * Passive Codex percentage windows. No polling, storage, account requests,
 * token-to-quota conversion or sharing with another window. */
function mountQuotaPace() {
  const minute=60000,hour=60*minute,stale=30*minute;
  let live,box,owner,refresh,windows=[];
  function read(raw,prior,at) {
    const {usedPercent:used,windowDurationMins:minutes,resetsAt:seconds}=raw||{};
    // These are Unix seconds and a duration in minutes. Never guess units.
    if(!Number.isFinite(used) || used<0 || used>100 || !Number.isSafeInteger(minutes) ||
       minutes<1 || minutes>525600 || !Number.isSafeInteger(seconds))return null;
    const reset=seconds*1000;
    if(reset<=at || reset>at+minutes*minute+1000)return null;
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
    windows=[];owner=undefined;
    clearTimeout(refresh);
    box?.replaceChildren();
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
    if(!Number.isSafeInteger(at) || at>now || at<live.since || now-at>minute)return;
    if(!report) {
      live.since=at;clear();paint();return;
    }
    if(msg.hostId!=='local')return;
    const mapped=params?.rateLimitsByLimitId,limit=mapped==null?params?.rateLimits:mapped.codex;
    // A new account can first report only other products. Retire the previous
    // balance and advance the replay cutoff even without a Codex bucket.
    const id=params?.accountId??limit?.accountId;
    if(id!=null && (typeof id!=='string' || !id.length || id.length>256 ||
       (limit?.accountId!=null && id!==limit.accountId)))return;
    const codex=limit && (limit.limitId==='codex' || (limit.limitId==null && (mapped!=null || limit.limitName==='codex')));
    if(!codex && id==null)return;
    live.since=at;
    if(id!==owner) {
      clear();
      if(!codex)return paint();
      owner=id;
    }
    if(!codex)return;
    const next=[read(limit.primary,windows[0],at),read(limit.secondary,windows[1],at)];
    if(next.every((row,i)=>row===windows[i]))return;
    windows=next;
    paint();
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
    if(!Number.isFinite(due))owner=undefined;
    // Wake once on expiry, never once per second. Reopening the Dock
    // rebuilds the panel from memory, so a hidden panel need not be drawn.
    const visible=box && (mounting || (box.isConnected && !doc.hidden && de.hasAttribute('data-codex-prism-open')));
    if(visible) {
      const title=el('div','cp-quota-line',el('strong','',text('Codex 额度','Codex limits')));
      const rows=windows.filter(Boolean);
      box.replaceChildren(title);
      if(!rows.length)box.append(note(text('等待本窗口收到客户端的额度更新。数据仅保留在内存中。',
        'Waiting for Codex to report limits in this window. Samples stay in memory.')));
      else {
        const locale=text('zh-CN','en-US');
        const date=new Intl.DateTimeFormat(locale,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
        const num=new Intl.NumberFormat(locale,{maximumFractionDigits:2});
        const latest=Math.max(...rows.map(row=>row.samples.at(-1).at));
        const stamp=new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(latest);
        title.append(el('span','cp-quota-asof',text(stamp+' 更新','Updated '+stamp)));
        for(const row of rows) {
          const {minutes,reset}=row,{used}=row.samples.at(-1);
          const period=minutes%1440===0?minutes/1440+text(' 天','d'):
            minutes%60===0?minutes/60+text(' 小时','h'):minutes+text(' 分钟','m');
          const balance=num.format(100-used)+'%';
          const label=el('div','cp-quota-line',el('span','',period),
            el('b','',text('剩余 '+balance,balance+' left')));
          const meter=el('div','cp-quota-meter',el('i'));
          meter.setAttribute('aria-hidden','true');
          meter.firstChild.style.width=(100-used)+'%';
          const periodEnd=el('span','',text('重置于 ','Resets ')+date.format(reset));
          const details=el('div','cp-quota-row',label,meter,periodEnd);
          const trend=pace(row);
          if(used<100 && trend && trend.eta>now) {
            const {rate,elapsed,eta}=trend;
            const span=Math.round(elapsed/minute);
            const speed=num.format(rate);
            const end=eta>=reset ? text('预计重置前仍有余量','Estimated to last until reset') :
              text('预计 '+date.format(eta)+' 达到上限','Estimated limit at '+date.format(eta));
            details.append(el('span','cp-quota-pace',text('近 '+span+' 分钟平均每小时消耗 '+speed+' 个百分点',
              speed+' pp/h over '+span+' min')+' · '+end));
            due=Math.min(due,eta);
          } else if(used<100) {
            const status=el('span','',text('等待更多样本再估算','Waiting for more samples to estimate pace'));
            status.title=text('至少 3 次读数跨越 5 分钟，期间需有两次增长，合计不低于 2 个百分点。',
              'Needs 3 readings over at least 5 minutes and 2 increases totaling at least 2 percentage points.');
            status.setAttribute('aria-description',status.title);
            details.append(status);
          }
          box.append(details);
        }
        box.append(note(text('仅按本窗口近期收到的额度比例估算，不含额外点数。暂停或清空即丢弃样本。',
          'Based on recent percentages in this window, excluding extra credits. Pause or clear to discard samples.')));
      }
    } else if(box)box.replaceChildren();
    if(Number.isFinite(due))refresh=setTimeout(paint,Math.max(1,due-now));
  }
  return {
    start(signal) {
      if(signal.aborted || disposed)return;
      live={since:Date.now(),signal};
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
