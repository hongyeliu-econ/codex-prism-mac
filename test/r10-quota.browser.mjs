/* Codex Prism R10 · Added 2026-12-31 · GPL-3.0-only · See NOTICE
 * Synthetic local notifications only. No account, network or host inspection. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,html} from './r7-harness.mjs';

const prefs='codex-prism:heat-v2',panel='.cp-quota';
async function setup(t,{language='en',home=false}={}){
  const markup=home?html.replace('class="host-footer"','style="margin:48px auto"')
    .replace('<div data-thread-scroll-footer>','<div data-home-footer>')
    .replace('data-composer-placement="thread"','data-composer-placement="home"'):html;
  const p=await fixture(t,{language,dockWidth:350,motionLevel:'off',mascot:{enabled:false}},markup,{
    storage:{[prefs]:JSON.stringify({enabled:true,show:home,range:'7',revision:1})},
    prepare:page=>page.evaluate(()=>{
      window.epoch=Date.now();window.minutes=0;
      Date.now=()=>epoch+minutes*60000;
      window.emit=(data,origin=location.origin)=>dispatchEvent(new MessageEvent('message',{
        source:window,origin,data:{hostId:'local',...data}}));
      window.send=(method,params,options)=>emit({type:'mcp-notification',method,params,...options});
      window.connect=(state,options)=>emit({type:'codex-app-server-connection-changed',state,...options});
      window.limit=(extra={})=>send('account/rateLimits/updated',{rateLimits:{
        limitId:'codex',planType:'plus',primary:{windowDurationMins:300,usedPercent:21,
          resetsAt:Math.floor(epoch/1000)+14400},secondary:null,...extra}});
    })});
  if(home){
    await p.locator('#codex-prism-heatmap button[data-chart=models]').click();
  }else{
    await p.keyboard.press('Alt+Shift+p');
    await p.locator('[data-tab=appearance]').click();
    await p.locator(panel).waitFor();
  }
  return p;
}

test('limit diagnostics distinguish local events and never display raw errors or account details',async t=>{
  const p=await setup(t),box=p.locator(panel);
  const states=await box.evaluate(card=>{
    const result=[];
    const step=fn=>{fn();result.push(card.dataset.quotaState);};
    step(()=>connect('disconnected',{hostId:'remote'}));
    step(()=>connect('connecting'));
    step(()=>connect('connected'));
    step(()=>emit({type:'codex-app-server-initialized'}));
    step(()=>send('account/rateLimits/updated',{rateLimits:null}));
    step(()=>limit({primary:null}));
    step(()=>limit({primary:null,spendControlReached:true}));
    step(()=>limit({primary:{usedPercent:121}}));
    step(()=>limit({enabled:false}));
    step(()=>limit({expired:true}));
    step(()=>limit());
    step(()=>connect('disconnected'));
    step(()=>connect('error',{error:'private-account'}));
    step(()=>emit({type:'chatgpt-auth-token-unavailable'}));
    step(()=>send('account/updated',{authMode:'apikey'}));
    step(()=>emit({type:'codex-app-server-fatal-error',errorMessage:'private-reason'}));
    return result;
  });
  assert.deepEqual(states,['waiting','connecting','connected','initialized','empty','empty','restricted','invalid',
    'disabled','expired','current','offline','error','auth','key','error']);
  assert.match(await box.textContent(),/connection error/);
  assert.equal(await box.locator('.cp-quota-row').count(),0);
  assert.doesNotMatch(await box.evaluate(n=>n.outerHTML),/private-|errorMessage/);
  await p.evaluate(()=>{connect('connected');limit();connect('connected',{isSnapshot:true});});
  assert.match(await box.textContent(),/79% left/);
  await p.evaluate(()=>{connect('connected');});
  assert.equal(await box.locator('.cp-quota-row').count(),0);
});

test('manual recheck keeps the original timestamp and expiry without any account or storage access',async t=>{
  const p=await setup(t,{language:'zh-CN'}),box=p.locator(panel);
  const review=box.getByRole('button',{name:'本地复查'});
  const before=await p.evaluate(()=>{
    window.calls=0;
    window.__codexPrismHostCall=()=>{calls++};
    window.fetch=()=>{calls++;throw Error('Unexpected request')};
    limit();return JSON.stringify(localStorage);
  });
  const stamp=await box.locator('.cp-quota-asof').textContent();
  await p.evaluate(()=>{minutes=29;});
  await review.focus();await p.keyboard.press('Enter');
  assert.equal(await box.locator('.cp-quota-asof').textContent(),stamp);
  assert.match(await box.locator('.cp-quota-checked').textContent(),/已于.*本地复查/);
  assert.ok(await review.evaluate(n=>n===n.getRootNode().activeElement));
  await p.evaluate(()=>{minutes=30;});
  await review.click();
  assert.equal(await box.getAttribute('data-quota-state'),'expired');
  assert.match(await box.textContent(),/上次读数已过期/);
  assert.equal(await box.locator('.cp-quota-row').count(),0);
  assert.ok(await box.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  assert.equal(await p.evaluate(()=>calls),0);
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage)),before);
});

test('subagents, side threads and Persistent can share turns without cross-routing model usage',async t=>{
  const p=await setup(t,{home:true});
  await p.evaluate(()=>{
    const parent='11111111-1111-4111-8111-111111111111',turnId='turn-shared';
    const report=(threadId,totalTokens,hostId='local',extra={})=>{
      send('thread/tokenUsage/updated',{threadId,turnId,
        tokenUsage:{total:{totalTokens},last:{totalTokens},...extra}},{hostId});
    };
    for(const [id,model,n,hostId] of [[parent,'gpt-5.4',120,'local'],['child-thread','gpt-5.5',80,'local'],
      ['other-side','gpt-5.6',50,'local'],[parent,'gpt-6',20,'durable']]){
      const threadId=hostId==='durable'?'local:'+id:id;
      send('thread/started',{thread:{id:threadId,sessionId:'same-tree',model,
        parentThreadId:id==='child-thread'?parent:null}},{hostId});
      send('turn/started',{threadId,turn:{id:turnId,startedAtMs:Date.now()}},{hostId});
      report(id,n,hostId);
    }
    minutes=1;
    send('model/safetyBuffering/updated',{threadId:'child-thread',turnId,model:'gpt-5.5'});
    send('model/rerouted',{threadId:'child-thread',turnId,toModel:'gpt-5.4'},{receivedAtMs:epoch+1});
    report('child-thread',90);
    report(parent,500,'local',{threadId:'child-thread'});
    report(parent,600,'local',{turnId:'wrong'});
    report(parent,700,'local',{hostId:'durable'});
    report('other-side',60);
  });
  await p.waitForFunction(()=>document.querySelector('[data-total]')?.dataset.total==='290',null,{timeout:3300});
  const rows=await p.locator('.cp-model-group > .cp-model-line').evaluateAll(
    nodes=>nodes.map(n=>[n.firstChild.textContent,Number(n.dataset.tokens)]));
  assert.deepEqual(rows,[['GPT-5.4',120],['GPT-5.5',90],['GPT-5.6',60],['GPT-6',20]]);
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/turn-shared|same-tree|other-side|durable|child-thread/);
});
