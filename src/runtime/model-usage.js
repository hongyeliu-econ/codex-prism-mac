/* Codex Prism R9 · Added 2026-12-30 · GPL-3.0-only · See NOTICE */
/* The grouped view was inspired by RMvdesi/obsidian-prism #574.
 * Use only numeric catalog indexes and daily aggregates. No label extracted
 * from user content, private model alias or raw identity enters the ledger. */
function createModelUsage(load) {
  const key='codex-prism:usage-models-v1';
  // Append-only IDs. The low four bits specify effort. A zero model means
  // unclassified, including older totals and deployments with custom names.
  const names=['','GPT-4o','GPT-4o mini','GPT-4.1','GPT-4.1 mini','o3','o4 mini',
    'GPT-5','GPT-5 mini','GPT-5 Codex','GPT-5.1','GPT-5.1 Codex','GPT-5.1 Codex Mini',
    'GPT-5.1 Codex Max','GPT-5.2','GPT-5.2 Codex','GPT-5.3 Codex','GPT-5.3 Codex Spark',
    'GPT-5.4','GPT-5.4 mini','GPT-5.4 nano','GPT-5.5','GPT-5.6',
    'GPT-6','GPT-6.1','GPT-6.2','GPT-6.3',
    'GPT-5.6 Luna','GPT-5.6 Luna WM','GPT-5.6 Sol','GPT-5.6 Terra',
    'GPT-6.1 Sol','GPT-6.1 Terra','GPT-6.2 Sol'];
  const efforts=['','none','minimal','low','medium','high','xhigh','max','ultra','persistent'];
  const catalog=new Map(names.map((n,i)=>[n.replaceAll(' ','-').toLowerCase(),i]));
  function identify(source) {
    if(!source || typeof source!=='object')return null;
    const mode=source.collaborationMode?.settings;
    const model=mode?.model??source.model;
    const raw=mode?.model!=null?mode.reasoning_effort:source.effort??source.reasoningEffort;
    if(model==null && raw==null)return null;
    const id=typeof model==='string' && model.length<=40 ? catalog.get(model.toLowerCase()) : 0;
    if(!id)return 0;
    return id*16+Math.max(0,efforts.indexOf(raw));
  }
  const validCode=code=>Number.isInteger(code) && code>=16 && code<names.length*16 && code%16<efforts.length;
  // Settings may change while the previous turn is running. Use them only
  // at a fresh start on the same host/thread, never at report / paint time.
  function attribute(s,event,remember) {
    const {turn,owner,at,kind}=event;
    let code=validCode(event.code)?event.code:0;
    if(kind==='settings') {
      const prior=s.settings.get(owner);
      if(!prior || prior.at<=at)remember(s.settings,owner,{code,at});
      return 0;
    }
    if(!turn)return 0;
    const prior=s.models.get(turn);
    if(kind==='reroute') {
      if(!prior || at>=prior.at)remember(s.models,turn,{code,at});
      return 0;
    }
    if(event.start){
      if(prior)return 0;
      const settings=s.settings.get(owner);
      // Delayed start notifications can arrive after a new selection.
      // A setting must predate the actual turn, not just its notification.
      const opened=event.opened;
      const recent=settings && Number.isFinite(opened) && opened<=at &&
        settings.at<=opened && opened-settings.at<=30*60000;
      const value=event.code==null && recent?settings.code:code;
      remember(s.models,turn,{code:value,at});
      return 0;
    }
    if(prior && prior.at>at)return 0;
    if(event.code!=null){
      // A model confirmation reports the model but no effort. Keep the
      // frozen setting only if both signals describe the same model.
      if(code && code%16===0 && (code>>4)===(prior?.code>>4))code=prior.code;
      if(!prior || prior.code!==code)remember(s.models,turn,{code,at});
      else prior.at=at; // Reject a delayed reroute older than this confirmation.
      return code;
    }
    return prior?.code||0;
  }
  // A row stores [code, tokens, known input, hits, timed output, duration].
  // Unclassified usage is always computed as the balance of the R7/R8 total.
  const maxRows=32;
  const counters=row=>[row[0],row[4]||0,row[5]||0,row[6]||0,row[7]||0];
  function validRows(rows,day){
    if(!Array.isArray(rows) || !rows.length || rows.length>maxRows)return false;
    const ids=new Set(),left=counters(day);
    for(const row of rows){
      if(!Array.isArray(row) || row.length!==6 || !row.every(v=>Number.isSafeInteger(v) && v>=0))return false;
      const [code,sum,input,hits,output,ms]=row;
      if(!validCode(code) || ids.has(code) || !sum || input+output>sum || hits>input ||
          (output?ms<250:ms!==0))return false;
      ids.add(code);
      for(let i=0;i<5;i++)if((left[i]-=row[i+1])<0)return false;
    }
    const [sum,input,hits,output,ms]=left;
    return input+output<=sum && hits<=input && (output?ms>=250:ms===0);
  }
  function add(row,prior,delta,code) {
    const previous=prior?.models;
    if(!validCode(code)){
      if(previous)row.models=previous;
      return;
    }
    const rows=previous?.slice()||[];
    const index=rows.findIndex(item=>item[0]===code);
    const values=counters(delta);
    if(index>=0){
      const prev=rows[index];
      rows[index]=[code,...values.map((n,i)=>n+prev[i+1])];
    }else if(rows.length<maxRows)rows.push([code,...values]);
    row.models=rows;
  }
  let stored=false;
  function read(days,revision) {
    const snapshot=load(key,1500000);
    stored=snapshot!==undefined;
    if(!stored)return false;
    const data=snapshot?.days;
    if(snapshot?.revision!==revision || !data || typeof data!=='object' || Array.isArray(data))return true;
    let stale=false;
    for(const [date,entry] of Object.entries(data)){
      const day=days[date];
      if(!Array.isArray(day) || !Array.isArray(entry) || entry.length!==2 ||
         day[0]!==entry[0] || !validRows(entry[1],day)){stale=true;continue;}
      day.models=entry[1];
    }
    return stale;
  }
  function clear(){win.localStorage.removeItem(key);stored=false;}
  function save(data,revision) {
    const days={};
    for(const [date,day] of Object.entries(data))if(day.models?.length)days[date]=[day[0],day.models];
    if(Object.keys(days).length){
      win.localStorage.setItem(key,JSON.stringify({revision,days}));stored=true;
    }else if(stored)clear();
  }
  return {identify,attribute,add,validRows,validCode,read,save,clear,view};
  function view({amount:compact,fmt,rate,ratio}) {
    const list=el('div','cp-model-list');
    list.setAttribute('role','group');
    list.setAttribute('aria-label',text('各模型用量，展开查看推理档位','Usage by model. Expand for reasoning effort.'));
    const empty=el('span','cp-model-empty',text('此时段暂无记录','No usage recorded in this period'));
    const title=text('模型','Model'),share=text('占比','Share'),hit=text('命中','Hit');
    const headings=el('div','cp-model-line cp-model-labels',
      ...[title,'Tokens',share,'TPS',hit].map(label=>el('span','',label)));
    headings.setAttribute('aria-hidden','true');
    const entries=new Map();
    const levels=[text('档位未知','Unknown effort'),text('无','None'),text('极低','Minimal'),
      text('低','Low'),text('中','Medium'),text('高','High'),text('极高','XHigh'),
      text('最高','Max'),text('超高','Ultra'),text('持续','Persistent')];
    let expanded;
    function row(label,click) {
      const fill=el('i'),name=el('span','cp-model-name',label);
      const amount=el('span'),percent=el('span'),speed=el('span','cp-model-speed'),cache=el('span','cp-model-cache');
      const content=[name,amount,percent,speed,cache,fill];
      const node=click?button('cp-model-line',label,click,...content):el('div','cp-model-line',...content);
      if(!click)node.setAttribute('role','group');
      fill.setAttribute('aria-hidden','true');
      function update(counts,total) {
        const n=counts[0],part=n/total*100;
        const [tps,match]=rate(counts);
        const pct=ratio(part)+'%';
        usageText(amount,compact(n));usageText(percent,pct);
        usageText(speed,tps.replace(' TPS',''));usageText(cache,match);
        setAttr(node,'data-tokens',n);
        const width=Math.round(part*100)/100+'%';
        if(fill.style.width!==width)fill.style.width=width;
        const description=[label,fmt.format(n)+' tokens',share+' '+pct,'TPS '+speed.textContent,
          text('缓存命中 ','Cache hit ')+match].join(' · ');
        setAttr(node,'aria-label',description);setAttr(node,'title',description);
      }
      return {node,update};
    }
    function toggle(id) {
      if(expanded!=null)display(entries.get(expanded),false);
      expanded=expanded===id?null:id;
      if(expanded!=null) {
        const entry=entries.get(id);
        display(entry,true);
        entry.section.scrollIntoView({block:'nearest',container:'nearest'});
      }
    }
    function display(entry,open) {
      entry.details.hidden=!open;
      setAttr(entry.head.node,'aria-expanded',open);
    }
    function make(id) {
      const label=names[id]||text('未归类','Unclassified');
      const head=row(label,id?()=>toggle(id):null);
      const details=el('div','cp-model-levels');
      const section=el('div','cp-model-group',head.node,details);
      section.dataset.model=String(id);
      details.id='codex-prism-model-effort-'+id;
      if(id)head.node.setAttribute('aria-controls',details.id);
      return {head,section,details,items:new Map()};
    }
    list.onkeydown=e=>{
      if(e.altKey || e.ctrlKey || e.metaKey || e.isComposing)return;
      if(e.key==='Escape' && expanded!=null){
        e.preventDefault();e.stopPropagation();toggle(expanded);return;
      }
      if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
      const buttons=Array.from(list.querySelectorAll('button'));
      const i=buttons.indexOf(e.target);
      if(i<0)return;
      e.preventDefault();e.stopPropagation();
      const j=({ArrowUp:i-1,ArrowDown:i+1,Home:0,End:buttons.length-1})[e.key];
      buttons[Math.max(0,Math.min(j,buttons.length-1))].focus();
    };
    const add=(a,b)=>{for(let i=0;i<b.length;i++)a[i]+=b[i];};
    function update(days,first,today,totals) {
      const groups=new Map(),other=Array(8).fill(0);
      let active=0;
      for(const [date,day] of Object.entries(days)){
        if(date<first || date>today)continue;
        active++;add(totals,day);add(other,day);
        for(const [code,n,input,hits,tokens,ms] of day.models||[]){
          const id=code>>4,index=code%16,counts=[n,0,0,0,input,hits,tokens,ms];
          let group=groups.get(id);
          if(!group)groups.set(id,group={total:Array(8).fill(0),levels:[]});
          add(group.total,counts);
          add(group.levels[index]??=Array(8).fill(0),counts);
          for(let j=0;j<8;j++)other[j]-=counts[j];
        }
      }
      if(other[0])groups.set(0,{total:other,levels:[]});
      for(const [id,item] of entries)if(!groups.has(id)){
        item.section.remove();entries.delete(id);
        if(expanded===id)expanded=null;
      }
      if(!groups.size){
        if(list.firstChild!==empty)list.replaceChildren(empty);
        return active;
      }
      if(list.firstChild!==headings)list.replaceChildren(headings);
      let position=1;
      const order=[...groups].sort(([a,x],[b,y])=>!a?1:!b?-1:y.total[0]-x.total[0] || a-b);
      for(const [id,group] of order){
        let item=entries.get(id);
        if(!item)entries.set(id,item=make(id));
        item.head.update(group.total,totals[0]);
        const before=list.children[position++]||null;
        if(item.section!==before){
          if(list.moveBefore && item.section.parentElement===list)list.moveBefore(item.section,before);
          else list.insertBefore(item.section,before);
        }
        if(!id)continue;
        for(const [index,detail] of item.items)if(!group.levels[index]){
          detail.node.remove();item.items.delete(index);
        }
        let n=0;
        group.levels.forEach((counts,index)=>{
          let detail=item.items.get(index);
          if(!detail){
            detail=row(levels[index]);item.items.set(index,detail);
            detail.node.dataset.effort=efforts[index]||'unknown';
            item.details.insertBefore(detail.node,item.details.children[n]||null);
          }
          n++;detail.update(counts,totals[0]);
        });
        display(item,expanded===id);
      }
      return active;
    }
    return {list,update};
  }
}
