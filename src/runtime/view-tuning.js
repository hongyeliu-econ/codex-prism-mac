/* Codex Prism R8 · Added 2026-12-28 · GPL-3.0-only · See NOTICE */
// Appearance choices are local to the renderer, including after a live upgrade.
// Keys are independent so editing two controls in separate windows cannot
// overwrite an unrelated preference. No host messages or writes on startup.
const tuningLimits={
  rimStrength:[0,150,100], rimRange:[50,180,100], rimLight:[50,150,100],
  bodySize:[12,24,0], bodyWeight:[300,700,0], bodyLeading:[125,220,0],
  blockSize:[10,22,0], blockLeading:[120,210,0],
};
const typographyKeys=['bodySize','bodyWeight','bodyLeading','blockFont','blockSize','blockLeading'];
const rimKeys=['rimStrength','rimRange','rimLight'];
const tuningKeys=[...typographyKeys,...rimKeys];
function createViewTuning(){
  const prefix='codex-prism:tuning-v1:';
  const fallback=k=>k==='blockFont'?'':tuningLimits[k][2];
  function normalize(k,v){
    if(k==='blockFont'){
      if(typeof v!=='string' || v.length>80 || !/^[\p{L}\p{N}\p{M} ._+-]+$/u.test(v))return '';
      return v.trim();
    }
    const [min,max,base]=tuningLimits[k];
    if(typeof v!=='number' && !(typeof v==='string' && /^(?:0|[1-9]\d{0,2})$/.test(v)))return base;
    return Number.isInteger(+v) && +v>=min && +v<=max ? +v : base;
  }
  function read(key){
    try{return normalize(key,win.localStorage.getItem(prefix+key));}
    catch{return fallback(key);}
  }
  const values=Object.fromEntries(tuningKeys.map(k=>[k,read(k)]));
  let active;
  function apply(){
    if(active===config.enabled)return;
    active=config.enabled;
    paint();
  }
  function paint(){
    for(const key of typographyKeys){
      const name='--codex-prism-'+key;
      const v=values[key];
      if(!config.enabled || !v){
        if(de.style.getPropertyValue(name))de.style.removeProperty(name);
        continue;
      }
      const body=key==='blockFont'?'"'+v+'"':key.endsWith('Leading')?v/100:key.endsWith('Size')?v+'px':v;
      styleVar(key,body);
    }
    const enabled=group=>config.enabled && typographyKeys.filter(k=>k.startsWith(group) && values[k]).join(' ') || null;
    setAttr(de,'data-codex-prism-typeset',enabled('body'));
    setAttr(de,'data-codex-prism-block-type',enabled('block'));
  }
  function change(patch,commit=true,remote=false){
    if(disposed)return;
    let typography=false,rim=false,failed=false;
    for(const k of tuningKeys){
      if(!Object.hasOwn(patch,k))continue;
      const next=normalize(k,patch[k]);
      if(commit && !remote)try{
        if(next===fallback(k))win.localStorage.removeItem(prefix+k);
        else win.localStorage.setItem(prefix+k,String(next));
      } catch{failed=true;}
      if(values[k]===next)continue;
      values[k]=next;
      if(rimKeys.includes(k))rim=true;
      else typography=true;
    }
    if(failed)dock?.toast(text('仅在当前窗口生效','Changes apply to this window only.'));
    if(typography)paint();
    if(rim && config.enabled)win.dispatchEvent(new Event('codex-prism-rim-tuning'));
    if(commit)dock?.apply();
  }
  function reset(keys=tuningKeys){
    change(Object.fromEntries(keys.map(k=>[k,fallback(k)])));
  }
  listen(win,'storage',e=>{
    if(disposed || (e.key!==null && !e.key.startsWith(prefix)))return;
    if(e.storageArea)try{if(e.storageArea!==win.localStorage)return;}catch{return;}
    const keys=e.key===null?tuningKeys:tuningKeys.filter(k=>prefix+k===e.key);
    if(keys.length)change(Object.fromEntries(keys.map(k=>[k,read(k)])),true,true);
  });
  return {values,change,apply,reset,normalize};
}
// Expose the actual numeric value when set and retain a true inherited state.
// During a drag only the local sample updates. Commit the layout once on
// change, so a long transcript never reflows once for every pointer event.
function tuningSlider(key,label,position,preview){
  const [min,max]=tuningLimits[key];
  const format=v=>key.endsWith('Leading')?(v/100).toFixed(2)+'×':key.endsWith('Size')?v+' px':
    key==='bodyWeight'?String(v):v+'%';
  const input=focusKey(el('input','slider'),key), output=el('output','metric');
  input.type='range';
  input.min=String(min);input.max=String(max);
  input.step=key==='bodyWeight'?'50':key.endsWith('Leading')?'5':'1';
  input.setAttribute('aria-label',label);
  const paint=auto=>{
    const value=auto?text('跟随','Auto'):format(+input.value);
    input.style.setProperty('--amount',((+input.value-min)/(max-min)*100)+'%');
    output.textContent=value;
    input.setAttribute('aria-valuetext',value);
  };
  const reset=value=>{
    input.value=String(min===0 ? value : value||position);
    paint(!value && key!=='rimStrength');
  };
  reset(tuning[key]);
  input.oninput=()=>{paint(false);preview(key,+input.value);};
  input.onchange=()=>viewTuning.change({[key]:+input.value});
  return {row:el('label','range-row tune-range',el('span','',label),input,output),reset};
}

let readingPanel='body';
function readingTypeCard(){
  const code=readingPanel==='block';
  const group=text('对话排版','Chat typography');
  const keys=typographyKeys.filter(k=>k.startsWith(readingPanel));
  const reset=focusKey(button('chip tune-reset',code?text('还原代码块排版','Reset code block style'):text('还原正文排版','Reset message style'),
    ()=>viewTuning.reset(keys),icon('undo',13),text('还原','Reset')),'type-reset');
  const tabs=segments(group,[['body',text('正文','Messages')],['block',text('代码块','Code blocks')]],readingPanel,next=>{
    if(next===readingPanel)return;
    readingPanel=next;
    const nextCard=readingTypeCard();
    root.replaceWith(nextCard);
    nextCard.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  },'wide','reading');
  const preview=code
    ? el('pre','tune-type-sample code',el('b','','const '),'sum = (a, b) =>\n  a + b')
    : el('p','tune-type-sample',text('微光穿过窗沿，落在纸上。','Daylight settles on the page.'),el('br'),text('新的想法从这里开始。','A new idea starts here.'));
  preview.setAttribute('aria-hidden','true');
  const sample={...tuning};
  const update=(k,v)=>{
    if(k)sample[k]=v;
    const face=(code?sample.blockFont:'') || config[code?'codeFont':'uiFont'];
    preview.style.fontFamily=code && sample.blockFont?'"'+sample.blockFont+'", monospace':
      face && face!=='default'?face:code?'var(--font-mono)':'var(--font-sans)';
    preview.style.fontSize=(sample[readingPanel+'Size'] || (code?13:15))+'px';
    preview.style.lineHeight=String((sample[readingPanel+'Leading'] || (code?150:165))/100);
    if(!code)preview.style.fontWeight=String(sample.bodyWeight||400);
  };
  update();
  const fields=[
    tuningSlider(readingPanel+'Size',text('字号','Size'),code?13:15,update).row,
    !code && tuningSlider('bodyWeight',text('字重','Weight'),400,update).row,
    tuningSlider(readingPanel+'Leading',text('行距','Line height'),code?150:165,update).row,
  ];
  if(code){
    const input=focusKey(el('input','font-input tune-font'),'blockFont');
    input.type='text';input.maxLength=80;input.value=tuning.blockFont;
    input.placeholder=text('跟随代码字体或输入本机字体名','Use code font or enter a local font');
    input.setAttribute('aria-label',text('代码块字体','Code block font'));
    input.oninput=()=>update('blockFont',viewTuning.normalize('blockFont',input.value));
    input.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Enter')input.blur();
      if(e.key==='Escape'){input.value=tuning.blockFont;update('blockFont',input.value);e.stopPropagation();}
    };
    input.onchange=()=>{
      const face=viewTuning.normalize('blockFont',input.value);
      if(!face && input.value.trim()){
        input.value=tuning.blockFont;update('blockFont',tuning.blockFont);
        dock?.toast(text('请输入一个本机字体名称','Enter one local font name.'));
        return;
      }
      input.value=face;
      viewTuning.change({blockFont:face});
    };
    const faces=['','Menlo','SF Mono','Monaco'].map(face=>
      pressed(focusKey(button('chip',face||text('跟随','Auto'),()=>viewTuning.change({blockFont:face})),
        'blockFont/'+face),tuning.blockFont===face));
    fields.push(input,el('div','wrap tune-fonts',...faces));
  }
  const root=card(heading(group,reset),tabs,preview,...fields,note(code
    ? text('只调整消息中的代码块。行内代码和文件编辑器保留原样。','Only code blocks in messages change. Inline code and file editors keep their own styles.')
    : text('主聊天和侧聊共用。还原后跟随客户端。','Applies to chats and Side Chat. Reset to follow the app.')));
  root.classList.add('tune-card');
  return root;
}

function rimTuningCard(){
  const label=text('输入框流光','Composer lighting');
  const reset=focusKey(button('chip tune-reset',text('还原输入框流光','Reset composer lighting'),
    ()=>viewTuning.reset(rimKeys),icon('undo',13),text('还原','Reset')),'rim-reset');
  const inactive=config.performanceMode || !moving() || !config.intensity;
  const example=el('div','tune-rim',el('span','',text('在这里移动鼠标预览','Move the pointer here')),icon('arrow',14));
  example.setAttribute('aria-hidden','true');
  const current={...tuning};
  const choices=[
    ['soft',text('柔和','Soft'),[55,80,90]],['standard',text('标准','Standard'),[100,100,100]],
    ['vivid',text('明亮','Vivid'),[125,130,125]]];
  const settings=row=>Object.fromEntries(rimKeys.map((key,i)=>[key,row[i]]));
  const buttons=el('div','segments wide');
  buttons.setAttribute('role','group'); buttons.setAttribute('aria-label',label);
  function update(key,value){
    if(key)current[key]=value;
    example.style.setProperty('--tune-power',current.rimStrength/100);
    example.style.setProperty('--tune-range',current.rimRange/100);
    example.style.setProperty('--tune-light',current.rimLight/100);
    choices.forEach(([, ,values],i)=>pressed(buttons.children[i],rimKeys.every((k,j)=>values[j]===current[k])));
  }
  for(const [name,title,values] of choices){
    const b=focusKey(button('segment',title,()=>viewTuning.change(settings(values))),'rim-preset/'+name);
    buttons.append(b);
  }
  update();
  if(moving()){
    example.onpointermove=e=>example.style.setProperty('--tune-x',e.offsetX+'px');
    example.onpointerleave=()=>example.style.removeProperty('--tune-x');
  }else example.firstChild.textContent=text('流光预览','Lighting preview');
  const captions=[text('强度','Strength'),text('范围','Range'),text('亮度','Brightness')];
  const rows=rimKeys.map((key,i)=>tuningSlider(key,captions[i],100,update).row);
  return card(heading(label,reset),example,buttons,...rows,
    note(inactive?text('实际流光需要顺滑或灵动、光效强度大于零，并关闭轻量模式。','Choose Smooth or Ultra, raise Intensity above zero and turn off Lightweight Prism to see live lighting.'):
      text('主聊天和侧聊共用此设置，各自跟随鼠标。','Main and Side Chat share these controls and follow the pointer independently.')));
}
