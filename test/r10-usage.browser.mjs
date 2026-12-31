/* Codex Prism R10 · Added 2026-12-31 · GPL-3.0-only · See NOTICE
 * Synthetic desktop events. Persistent and fork cases informed by
 * jjj-n #27 and XiGuaOhh/codex-prism v0.4.10. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,frames,hostPatch,html} from './r7-harness.mjs';

const config={language:'en',intensity:0,motionLevel:'off',mascot:{enabled:false},
  cacheHitRate:true,outputTps:true,contextCapsule:true,liquidGlass:false};
const ids=['11','22','33','44','55'].map(x=>x.repeat(4)+'-1111-4111-8111-000000000000');
const primary='#editor .cp-usage', empty=['—','—','—'];
const shell=html.replace('</aside>','<section data-app-action-sidebar-scroll><div id="row" '+
  'data-app-action-sidebar-thread-selected="true" data-app-action-sidebar-thread-id="local:'+ids[0]+'"></div></section></aside>')
  .replace('<div data-app-shell-fade','<article id="turn" data-content-search-turn-key="'+ids[3]+'"></article><div data-app-shell-fade')
  .replace('data-thread-composer-backdrop','id="editor" data-thread-composer-backdrop')
  .replace('<p><br></p></div></div>','<p><br></p></div></div><button data-selected-reasoning-effort>Model</button>');
const work='<section id="worker" role="tabpanel" data-app-shell-tab-panel-controller="right" data-tab-id="sidechat:work:local-chatgpt:client" '+
  'style="position:absolute;right:0;top:60px;width:300px"><div data-work-side-chat="true"><article data-content-search-turn-key="'+ids[3]+'"></article>'+
  '<div data-composer-surface-variant="default"><div class="ProseMirror" contenteditable="true"></div></div></div></section>';

async function setup(t,extra=''){
  const p=await fixture(t,config,shell.replace('</main>',extra+'</main>'));
  await p.waitForSelector(primary);
  await p.evaluate(ids=>{
    const row=document.querySelector('#row'),turn=document.querySelector('#turn');
    window.pick=(i,host='local',prefix=host,key=3)=>{
      if(i==null){row.remove();return;}
      if(!row.isConnected)document.querySelector('[data-app-action-sidebar-scroll]').append(row);
      row.dataset.appActionSidebarThreadHostId=host;
      row.dataset.appActionSidebarThreadId=(prefix?prefix+':':'')+(ids[i]||i);
      turn.dataset.contentSearchTurnKey=ids[key];
    };
    let tick=0;
    function tell(hostId,method,params){
      Object.defineProperty(performance,'now',{configurable:true,value:()=>tick});
      dispatchEvent(new MessageEvent('message',{origin:location.origin,source:window,
        data:{type:'mcp-notification',hostId,method,params}}));
      delete performance.now;
    }
    window.begin=(i,asFork=false)=>tell('local','thread/started',{thread:{id:ids[i],
      ...(asFork?{forkedFromId:ids[0]}:{parentThreadId:ids[0],source:{subAgent:{thread_spawn:{parent_thread_id:ids[0]}}}})}});
    window.emitUsage=(i,cached,output=100,hostId='local',key=3)=>{
      tick+=1000;
      tell(hostId,'thread/tokenUsage/updated',{threadId:ids[i],turnId:ids[key],tokenUsage:{
        modelContextWindow:1000,last:{totalTokens:output},total:{inputTokens:1000,cachedInputTokens:cached,outputTokens:output}}});
    };
  },ids);
  return p;
}
async function expect(p,readings,selector=primary){
  await frames(p,4);
  assert.deepEqual(await p.locator(selector+' b').allTextContents(),readings);
}

test('Persistent uses its durable readings across wake and never borrows the same local UUID',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{
    pick(0,'durable','local');
    emitUsage(0,720,100,'durable');emitUsage(0,720,150,'durable');
    emitUsage(0,810,400);
  });
  const live=['72%','50.0','15%'];
  await expect(p,live);
  for(const hidden of [true,false]){
    await p.evaluate(value=>{
      Object.defineProperty(document,'hidden',{value,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    },hidden);
    await frames(p,3);
  }
  await expect(p,live);
  await p.evaluate(()=>pick(0));await expect(p,['81%','—','40%']);
  await p.evaluate(()=>pick(0,'durable',''));await expect(p,live);
  await p.evaluate(()=>pick(0,'ssh:example','local'));await expect(p,empty);
});

test('two early reports without a start keep the old fork, and opt-outs forget both readings',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{pick(1,'local','local',4);emitUsage(1,610,200,'local',4);});
  await expect(p,['61%','—','20%']);
  await p.evaluate(()=>{pick(0);emitUsage(0,810);emitUsage(1,710);emitUsage(1,740);});
  await expect(p,['81%','—','10%']);
  await p.evaluate(()=>pick(1,'local','local',4));await expect(p,['61%','—','20%']);
  await p.evaluate(()=>pick(1));await expect(p,['74%','—','10%']);
  await hostPatch(p,{...config,cacheHitRate:false});await frames(p,2);
  await hostPatch(p,config);
  await expect(p,['—','—','10%']);
  await p.evaluate(()=>pick(1,'local','local',4));await expect(p,['—','—','20%']);
});

test('a hidden sidebar cannot assign a shared UUID to the last remote or local reporter',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{pick('pending','ssh:example');emitUsage(0,850);});
  await expect(p,empty);
  await p.evaluate(()=>{pick(1,'ssh:example');emitUsage(1,740,200,'ssh:example');});
  await expect(p,['74%','—','20%']);
  await p.evaluate(()=>{pick(null);emitUsage(0,810);emitUsage(1,770,220,'ssh:example');});
  await expect(p,empty);
  await p.evaluate(()=>pick(0));await expect(p,['81%','—','10%']);
  await p.evaluate(()=>pick(1,'ssh:example'));await expect(p,['77%','—','22%']);
});

test('known child reports need a matching owner, ordinary forks and Work stay independent',async t=>{
  const p=await setup(t,work);
  await p.evaluate(()=>{
    begin(1);begin(2,true);
    const embed=document.createElement('section');embed.dataset.contentSearchTurnKey='55555555-1111-4111-8111-000000000000';
    document.querySelector('#turn').append(embed);
    emitUsage(1,940);emitUsage(0,810);emitUsage(1,440,110,'local',4);
  });
  await expect(p,['81%','—','10%']);
  await expect(p,empty,'#worker .cp-usage');
  await p.evaluate(()=>{pick(null);emitUsage(1,930);emitUsage(0,760);});
  await expect(p,['76%','—','10%']);
  await p.evaluate(()=>{pick(1);emitUsage(1,660);});
  await expect(p,['66%','—','10%']);
  await p.evaluate(()=>{pick(null);emitUsage(2,440);});
  await expect(p,empty);
  await p.evaluate(()=>pick(2));await expect(p,['44%','—','10%']);
  assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
});

test('a Side Chat with the same visible turn cannot claim a rowless main composer',async t=>{
  const panel=work.replace('sidechat:work:local-chatgpt:client','sidechat:'+ids[1]).replace(' data-work-side-chat="true"','');
  const p=await setup(t,panel);
  await p.evaluate(()=>{pick(null);emitUsage(1,610);});
  await expect(p,empty);
  await expect(p,['61%','—','10%'],'#worker .cp-usage');
  await p.evaluate(()=>{emitUsage(0,720);emitUsage(1,840);});
  await expect(p,['72%','—','10%']);
  await expect(p,['84%','—','10%'],'#worker .cp-usage');
  await p.evaluate(()=>document.querySelector('#worker').remove());
  await frames(p,4);
  await p.evaluate(()=>{pick(1);emitUsage(1,560);});
  await expect(p,['56%','—','10%']);
});

test('a reused Work tab excludes the new main selection even when both keep the same turn',async t=>{
  const p=await setup(t,work);
  await p.evaluate(()=>emitUsage(0,620));
  await expect(p,empty,'#worker .cp-usage');
  await p.evaluate(()=>{pick(1);emitUsage(1,910);});
  await expect(p,['91%','—','10%']);
  await expect(p,empty,'#worker .cp-usage');
  await p.evaluate(()=>emitUsage(2,710));
  await expect(p,['71%','—','10%'],'#worker .cp-usage');
  await p.evaluate(()=>pick(2));
  await expect(p,empty,'#worker .cp-usage');
});
