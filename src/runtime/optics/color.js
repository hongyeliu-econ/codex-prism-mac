/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · 2026-12-14
 * Extract a small, stable palette locally. No filenames or pixel data leave
 * the renderer. Motion wallpapers use one decoded frame to avoid flicker. */
function deriveWallpaperPalette(pixels, light) {
  // A circular histogram keeps deep shadows from winning by surface area.
  const bins = new Float64Array(36);
  let total = 0, samples = 0;
  for (let i=0; i<pixels.length; i+=4) {
    if (pixels[i+3]<128) continue;
    const r=pixels[i]/255, g=pixels[i+1]/255, b=pixels[i+2]/255;
    const hi=Math.max(r,g,b), lo=Math.min(r,g,b), c=hi-lo;
    if (hi<.055 || lo>.96) continue;
    samples++;
    if (c<.043) continue;
    const hue=hi===r ? (g-b)/c : hi===g ? 2+(b-r)/c : 4+(r-g)/c;
    const index=Math.round(hue*6+36)%36;
    const weight=c*(.35+.65*hi);
    for (let d=-2;d<=2;d++) bins[(index+d+36)%36]+=weight*(3-Math.abs(d));
    total+=weight;
  }
  const peak = bins.indexOf(Math.max(...bins));
  let other=-1;
  for(let i=0;i<36;i++) {
    const d=Math.abs(i-peak);
    if (Math.min(d,36-d)<5 || bins[i]<bins[peak]*.16) continue;
    if (other<0 || bins[i]>bins[other]) other=i;
  }
  const neutral = !samples || total/samples<.021;
  const h=neutral ? 218 : peak*10;
  const second=other<0 ? h+(h<70?-32:38) : other*10;
  const saturation=neutral ? .09 : Math.min(.79,.57+total/samples*.64);
  const rgb=(angle,s,l)=>{
    const a=s*Math.min(l,1-l);
    return [0,8,4].map(n=>{
      const k=(n+(angle+360)/30)%12;
      return Math.round(255*(l-a*Math.max(-1,Math.min(1,k-3,9-k))));
    });
  };
  const luminance=values=>values.reduce((y,v,i)=>{
    const a=v/255;
    return y+[.2126,.7152,.0722][i]*(a<=.04045?a/12.92:((a+.055)/1.055)**2.4);
  },0);
  const hex=channels=>'#'+channels.map(v=>v.toString(16).padStart(2,'0')).join('');
  function readable(angle) {
    let l=light ? .42:.69;
    for(let step=0;step<18;step++) {
      const color=rgb(angle,saturation,l), y=luminance(color);
      if (light ? y<=.139 : y>=.405) return hex(color);
      l+=light?-.018:.017;
    }
    return light?'#31506c':'#b6d5ed';
  }
  return [hex(rgb(h-9,saturation*.69,light ? .63:.86)),readable(h),
    readable(second),hex(rgb(second+16,saturation*.86,light ? .42:.65))];
}

// Tint and portrait margins share one tiny readback, even if the user
// enables either one later. The element may be reused with a new Blob URL.
const wallpaperSamples = new WeakMap();
const sampleWidth=40, sampleHeight=28;
function wallpaperSample(node,url) {
  let sample=wallpaperSamples.get(node);
  if (sample?.url===url) return sample;
  sample={url,pixels:null};
  const cv=doc.createElement('canvas');
  cv.width=sampleWidth; cv.height=sampleHeight;
  try {
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    if (ctx) {
      ctx.drawImage(node,0,0,cv.width,cv.height);
      sample.pixels=ctx.getImageData(0,0,cv.width,cv.height).data;
    }
  } catch { /* A protected or unavailable frame keeps the theme background. */ }
  finally {cv.width=cv.height=0;}
  wallpaperSamples.set(node,sample);
  return sample;
}

function portraitWash(node,url) {
  const sample=wallpaperSample(node,url);
  if (sample.wash) return sample.wash;
  // Weight by alpha so transparent margins do not become black bands.
  // Mix against the live theme in CSS without resampling on a theme switch.
  const edge=(x,y,strength)=>{
    const rgb=[0,0,0];
    let weight=0;
    if (sample.pixels) {
      const pixels=sample.pixels;
      for (let row=y;row<y+sampleHeight/2;row++) {
        for (let col=x;col<x+sampleWidth/4;col++) {
          const i=(row*sampleWidth+col)*4, a=pixels[i+3];
          weight+=a;
          for (let k=0;k<3;k++) rgb[k]+=pixels[i+k]*a;
        }
      }
    }
    if (!weight) return 'var(--cp-bg)';
    const color=rgb.map(v=>Math.round(v/weight)).join(' ');
    return 'color-mix(in srgb,rgb('+color+') '+strength+'%,var(--cp-bg))';
  };
  const right=sampleWidth*3/4, bottom=sampleHeight/2;
  // Leave at least 69% of the theme background even when the wallpaper
  // is white on a dark surface, black on a light one or the tint is zero.
  return sample.wash={nw:edge(0,0,31),ne:edge(right,0,31),
    sw:edge(0,bottom,23),se:edge(right,bottom,23)};
}

function mountWallpaperColors() {
  let source, url='', pixels, cleanup, colors=null, shade;
  function commit(next) {
    if (String(next)===String(colors)) return;
    colors=next;
    for(let i=0;i<4;i++){
      if (next) styleVar('tone-'+i,next[i]);
      else de.style.removeProperty('--codex-prism-tone-'+i);
    }
    setAttr(de,'data-codex-prism-tint',next ? '1':null);
    const host=doc.getElementById('codex-prism-dock-host');
    if (host) setAttr(host,'data-tinted',next ? '1':null);
    effects?.tintChanged();
  }
  function sample() {
    const video=source?.tagName==='VIDEO';
    if (!source || source.currentSrc!==url || (video ? source.readyState<2 : !source.complete || !source.naturalWidth)) return false;
    pixels=wallpaperSample(source,url).pixels;
    if (pixels) {
      shade=mode();
      commit(deriveWallpaperPalette(pixels,shade==='light'));
    }
    return true;
  }
  function apply(node) {
    const next=config.enabled && config.autoTint && config.accent==='follow' ? node : null;
    if (next && source===next && url===next.src) {
      if (pixels && shade!==mode()) {
        shade=mode();
        commit(deriveWallpaperPalette(pixels,shade==='light'));
      }
      return;
    }
    cleanup?.();
    cleanup=source=pixels=null;
    url='';
    commit(null);
    if (!next) return;
    source=next; url=next.src;
    if (sample()) return;
    const ready=next.tagName==='VIDEO'?'loadeddata':'load';
    next.addEventListener(ready,sample,{once:true});
    cleanup=()=>next.removeEventListener(ready,sample);
  }
  return { apply, get colors(){return colors;}, destroy(){cleanup?.();source=pixels=colors=null;} };
}
