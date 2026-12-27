/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism — Static Image & Live Video Wallpaper Runtime Module
 * Licensed under GPL-3.0-only
 */
// Adapted for built-in scenes and a multi-image library, 2026-12-14.
  'use strict';

  const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);
  const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm']);
  const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

  function mountWallpaperEngine({ doc = document, win = window } = {}) {
    let layer = null;
    let mediaEl = null;
    let dimEl = null;
    let objectUrl = null;
    let spectrumTracks = null, reading = false;
    let stream = null, capped = null;
    let portrait = null, zeroBlur = false;
    let currentKind = 'none';
    let currentFile = '';
    let pauseOnBlur = true, scrolling = false, typing = false;
    let activeEnabled = false;
    let destroyed = false;

    const cleanup = [];
    const listen = (t, type, fn, opts) => {
      t.addEventListener(type, fn, opts);
      cleanup.push(() => t.removeEventListener(type, fn, opts));
    };

    // A paused video is still a live compositor surface. On a second animated
    // keystroke, reuse its filtered frame for the rest of the *existing* input
    // pause. Scope this to Prism's two decoration nodes, never the document,
    // the composer or a container with additional content. No pixel readback.
    let ownLayer = null, glides = 0, releaseFrame = null;
    function caretGlide() {
      if (!typing || glides >= 2 || mediaEl?.tagName !== 'VIDEO' || !config.wallpaper.blur) return;
      if (!glides) { glides = 1; return; }
      const target = layer, video = mediaEl;
      if (destroyed || !activeEnabled || !config.inputPriority || !config.smoothCaret ||
          scrolling || doc.hidden || !doc.hasFocus() || !target?.isConnected || target !== ownLayer ||
          target.parentNode !== doc.body || target.shadowRoot ||
          !video.paused || video.seeking || video.error || video.readyState < 2 ||
          target.childNodes.length !== 2 || target.firstChild !== video || target.lastChild !== dimEl ||
          video.firstChild || dimEl.firstChild || typeof target.startViewTransition !== 'function' ||
          typeof win.ViewTransition?.prototype?.waitUntil !== 'function' ||
          doc.activeViewTransition || doc.documentElement.activeViewTransition || doc.body?.activeViewTransition ||
          target.activeViewTransition) return;
      // A fractional physical edge can expose a one-pixel seam. Clear video
      // can also show different sampling on sharp details. Prefer the live
      // layer in both cases, and bound the temporary surface to about 4K.
      glides = 2;
      const width = win.innerWidth * win.devicePixelRatio, height = win.innerHeight * win.devicePixelRatio;
      if (!Number.isInteger(width) || !Number.isInteger(height) || width * height > 4096 * 2160) return;
      const events = new AbortController();
      let transition, finish;
      const release = (retry = true) => {
        if (releaseFrame !== release) return;
        releaseFrame = null;
        if (retry) glides = 0;
        events.abort();
        finish?.();
        try { transition?.skipTransition(); } catch {}
        target.removeAttribute('data-cp-caret-frame');
      };
      // Don't repeatedly retry a rejected capture in this typing burst.
      const skip = () => release(false);
      releaseFrame = release;
      try {
        target.setAttribute('data-cp-caret-frame', '');
        transition = target.startViewTransition();
        transition.ready.catch(skip);
        transition.finished.then(skip, skip);
        if (transition.transitionRoot !== target) return skip();
        transition.waitUntil(new Promise(resolve => { finish = resolve; }));
        const opts = {signal:events.signal};
        win.addEventListener('resize', release, opts);
        win.visualViewport?.addEventListener('resize', release, opts);
        for (const name of ['play','seeking','emptied','error']) video.addEventListener(name, release, opts);
      } catch { skip(); }
    }

    function syncReading() {
      const low = reading && config.smartVideo && !doc.hidden && !mediaEl?.paused;
      stream?.rate(low);
      if (!low || stream || mediaEl?.tagName !== 'VIDEO') {
        capped?.dispose(); capped=null;
      } else capped ||= capImportedVideo(mediaEl,portrait?.active);
    }

    function fitChanged() {
      releaseFrame?.();
      // Only the optional reading canvas needs a new sampling size.
      // Keep the same decoder, playhead, playback policy and idle deadline.
      if (capped && config.wallpaper.fit!=='contain') {
        capped.dispose(); capped=null;
        syncReading();
      }
    }

    function clearPortrait() {
      if (!portrait) return;
      const previous=portrait;
      portrait=null;
      previous.cancel?.();
      if (!previous.active) return;
      layer.removeAttribute('data-cp-portrait');
      for (const key of ['ratio','nw','ne','sw','se']) layer.style.removeProperty('--cp-wp-'+key);
      fitChanged();
    }

    // Limit detection to imports. CSS handles all window sizes without
    // resize listeners, layout reads, another image or another video player.
    function syncPortrait(wp=config.wallpaper) {
      if (destroyed || !activeEnabled || !mediaEl || !objectUrl || wp.scene ||
          currentFile===catalogs.spectrum.file || typeof preferences==='undefined' ||
          !preferences.portraitFit) return clearPortrait();
      const position=wp.position || 'center';
      if (portrait?.url===objectUrl) {
        if (portrait.position!==position) {
          portrait.position=position;
          if (portrait.active) layer.setAttribute('data-cp-portrait',position);
        }
        return;
      }
      clearPortrait();
      const node=mediaEl, video=node.tagName==='VIDEO', ready=video?'loadeddata':'load';
      const state=portrait={url:objectUrl,position,active:false};
      function classify() {
        // The previous source's dimensions can linger during a same-tag swap.
        if (portrait!==state || node.currentSrc!==state.url ||
            (video ? node.readyState<2 : !node.complete)) return;
        state.cancel?.();
        state.cancel=null;
        const width=video?node.videoWidth:node.naturalWidth;
        const height=video?node.videoHeight:node.naturalHeight;
        if (!(width>0 && height>width)) return true;
        const wash=portraitWash(node,state.url);
        layer.style.setProperty('--cp-wp-ratio',String(width/height));
        for (const [key,value] of Object.entries(wash)) layer.style.setProperty('--cp-wp-'+key,value);
        layer.setAttribute('data-cp-portrait',state.position);
        state.active=true;
        fitChanged();
        return true;
      }
      if (classify()) return;
      node.addEventListener(ready,classify);
      state.cancel=()=>node.removeEventListener(ready,classify);
    }

    function syncVideoPlayback() {
      if (!typing || !config.inputPriority || scrolling || doc.hidden || !doc.hasFocus()) releaseFrame?.();
      if (mediaEl?.tagName !== 'VIDEO') return;
      const busy = (typing && config.inputPriority) || (scrolling && config.freezeOnScroll);
      const away = (pauseOnBlur || config.blurSaver) && (doc.hidden || !doc.hasFocus());
      if (!activeEnabled || busy || away || (config.deepSleep && doc.hidden)) {
        if (!mediaEl.paused) try { mediaEl.pause(); } catch {}
      } else {
        if (!mediaEl.paused) return syncReading();
        try { Promise.resolve(mediaEl.play()).catch(() => {}); } catch {}
      }
      syncReading();
    }

    listen(doc, 'visibilitychange', syncVideoPlayback);
    listen(win, 'blur', syncVideoPlayback);
    listen(win, 'focus', syncVideoPlayback);

    function syncBlur() {
      if (zeroBlur) layer.setAttribute('data-cp-zero-blur','');
      else layer.removeAttribute('data-cp-zero-blur');
    }

    function ensureLayer() {
      if (destroyed) return null;
      if (layer && layer.isConnected) return layer;
      layer = doc.getElementById('codex-prism-wallpaper-layer');
      if (!layer) {
        layer = doc.createElement('div');
        ownLayer = layer;
        layer.id = 'codex-prism-wallpaper-layer';
        layer.setAttribute('aria-hidden', 'true');
        dimEl = doc.createElement('div');
        dimEl.className = 'cp-wp-dim';
        layer.appendChild(dimEl);
        (doc.body || doc.documentElement).prepend(layer);
      } else {
        dimEl = layer.querySelector('.cp-wp-dim');
      }
      syncBlur();
      return layer;
    }

    function stopStream() {
      capped?.dispose(); capped=null;
      stream?.dispose();
      stream = null;
    }

    function discardMedia() {
      releaseFrame?.();
      stopStream();
      clearPortrait();
      if (!mediaEl) return;
      const old=mediaEl;
      mediaEl=null;
      old.remove();
      // A detached, paused video can retain decoded frames until GC. Reset
      // only discarded players, never a paused frame needed on resume.
      if (old.tagName==='VIDEO') {
        try { old.pause(); } catch {}
        old.removeAttribute('poster');
        old.removeAttribute('src');
        try { old.load(); } catch {}
      }
    }

    function removeLayer() {
      discardMedia();
      if (layer) {
        layer.remove();
        layer = null;
      }
      ownLayer = null;
      dimEl = null;
    }

    function revokeUrl() {
      stopStream();
      spectrumTracks = null;
      if (objectUrl) {
        try { URL.revokeObjectURL(objectUrl); } catch {}
        objectUrl = null;
      }
    }

    function nativeSpectrumUrl() {
      // Only create a native URL when MediaSource fails. Release both
      // compressed tracks as soon as the native player owns the main one.
      objectUrl=URL.createObjectURL(new Blob([spectrumTracks[0].data],{type:'video/mp4'}));
      spectrumTracks=null;
      return objectUrl;
    }

    const optics = {
      dim:['dim',28], blur:['blur',3], panelAlpha:['panel-alpha',56],
      bubbleAlpha:['bubble-alpha',54], convOverlay:['conv-overlay',18]
    };
    const opticalKeys = Object.keys(optics);
    let painted=Object.create(null);
    function paintProperty(name,value) {
      if (painted[name]===value) return;
      doc.documentElement.style.setProperty('--codex-prism-'+name,value);
      painted[name]=value;
    }
    function paint(wp, keys) {
      for (const key of keys) {
        const [name, fallback] = optics[key];
        const n = Number(wp[key] ?? fallback);
        paintProperty(name,key==='blur' ? n+'px' : String(n/100));
        if (key==='blur' && zeroBlur!==(n===0)) {
          zeroBlur=n===0;
          if (layer) syncBlur();
        }
      }
    }
    function preview(changes) {
      const keys = Object.keys(changes);
      if (destroyed || !keys.length || !keys.every(k => Object.hasOwn(optics,k))) return false;
      releaseFrame?.();
      paint(changes, keys);
      return true;
    }

    function apply(cfg) {
      if (destroyed) return;
      releaseFrame?.();
      const wp = cfg?.wallpaper || {};
      pauseOnBlur = wp.pauseOnBlur !== false;
      const rootEl = doc.documentElement;

      // These seven properties are owned together. A full host style reset
      // drops fit too. Check one inline value, with no computed style read.
      if (painted.fit && rootEl.style.getPropertyValue?.('--codex-prism-fit')!==painted.fit) {
        painted=Object.create(null);
      }
      paint(wp, opticalKeys);
      paintProperty('fit',wp.fit==='contain'?'contain':'cover');
      paintProperty('pos',wp.position || 'center');

      const useScene = Boolean(wp.scene);
      const ready = currentFile === wp.file && (objectUrl || spectrumTracks) && currentKind !== 'none';
      const spectrum = !useScene && wp.file === catalogs.spectrum.file;
      const showPoster = spectrum && !ready && catalogs.videoPreview;
      activeEnabled = Boolean(cfg.enabled && wp.enabled && (useScene || ready || showPoster));
      const flag=activeEnabled?'1':'0';
      if (rootEl.getAttribute?.('data-codex-prism-wallpaper')!==flag) {
        rootEl.setAttribute('data-codex-prism-wallpaper',flag);
      }

      if (!activeEnabled) {
        removeLayer();
        return;
      }

      const hostLayer = ensureLayer();
      if (!hostLayer) return;
      const wantTag = !useScene && ready && currentKind === 'video' ? 'VIDEO' : 'IMG';
      if (!mediaEl || mediaEl.tagName !== wantTag) {
        discardMedia();
        mediaEl = doc.createElement(wantTag === 'VIDEO' ? 'video' : 'img');
        mediaEl.className = 'cp-wp-media';
        mediaEl.alt = '';
        if (wantTag === 'VIDEO') {
          mediaEl.muted = true;
          mediaEl.loop = true;
          // Playback is controlled by syncVideoPlayback, including while the window is hidden.
          mediaEl.preload = 'auto';
          mediaEl.playsInline = true;
        }
        hostLayer.insertBefore(mediaEl, dimEl || null);
      }
      const key = wp.scene || wp.file;
      const mediaSrc = showPoster || objectUrl;
      if (mediaEl.dataset.source !== key || (!useScene && mediaEl.src !== (stream?.url || mediaSrc))) {
        stopStream();
        mediaEl.dataset.source = key;
        if (wantTag === 'VIDEO') {
          if (spectrum && catalogs.videoPreview) mediaEl.poster = catalogs.videoPreview;
          else mediaEl.removeAttribute('poster');
        }
        if (wantTag === 'VIDEO' && spectrumTracks) {
          stream = spectrumStream(mediaEl, spectrumTracks, () => {
            stopStream();
            mediaEl.src = nativeSpectrumUrl();
            applyAll(false);
          });
        }
        mediaEl.src = useScene ? sceneImage(wp.scene, true) : stream?.url || mediaSrc || nativeSpectrumUrl();
      }
      syncPortrait(wp);
      syncVideoPlayback();
    }

    function setMedia(parts, cfg) {
      if (destroyed) return;
      releaseFrame?.();
      revokeUrl();
      currentFile = cfg.wallpaper.file;
      currentKind = 'none';
      if (!cfg.enabled || !cfg.wallpaper.enabled || cfg.wallpaper.scene || !currentFile || !parts?.length) return;
      const normMime = String(cfg.wallpaper.mime || '').toLowerCase();
      if (ALLOWED_VIDEO_TYPES.has(normMime)) currentKind = 'video';
      else if (ALLOWED_IMAGE_TYPES.has(normMime)) currentKind = 'image';
      else return;
      const decode=chunk=>Uint8Array.fromBase64 ? Uint8Array.fromBase64(chunk)
        : Uint8Array.from(atob(chunk),c=>c.charCodeAt(0));
      if (currentFile===catalogs.spectrum.file && parts.index?.[0]) {
        const main=decodeSpectrumTrack(parts,parts.index[0],decode);
        if (main) {
          // A missing or damaged optional reading track must not interrupt
          // the original movie on older hosts or during a media refresh.
          let low=null;
          try { low=decodeSpectrumTrack(parts.low,parts.index[1],decode); }
          catch (error) {
            if (!['InvalidCharacterError','SyntaxError','TypeError'].includes(error.name)) throw error;
          }
          spectrumTracks=[main,low];
          return;
        }
      }
      // Imports and legacy hosts still use their ordinary native Blob URLs.
      objectUrl = URL.createObjectURL(new Blob(parts.map(decode),{type:normMime}));
      // The host coordinator applies all modules once, after the swap.
    }

    function getPreviewUrl(file) {
      return file && file === currentFile ? objectUrl || stream?.url || (spectrumTracks && catalogs.videoPreview) : null;
    }

    function getKind() {
      return currentKind;
    }

    async function validateMediaFile(file) {
      if (!file) throw new Error('No file selected.');
      const mime = String(file.type || '').toLowerCase();
      const isVideo = ALLOWED_VIDEO_TYPES.has(mime);
      const isImage = ALLOWED_IMAGE_TYPES.has(mime);
      if (!isVideo && !isImage) {
        throw new Error('Supported formats: PNG, JPG, WebP, GIF, AVIF, MP4, WebM.');
      }
      const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (file.size <= 0 || file.size > maxBytes) {
        throw new Error(`File size must be under ${Math.round(maxBytes / (1024 * 1024))} MB.`);
      }
      const url = URL.createObjectURL(file);
      const source = doc.createElement(isImage ? 'img' : 'video');
      function waitForVideo(event, start) {
        let timer;
        return new Promise((resolve, reject) => {
          timer = setTimeout(() => reject(new Error('Video timed out')), 10000);
          source[event] = resolve;
          source.onerror = () => reject(new Error('Video decode failed.'));
          start();
        }).finally(() => {
          clearTimeout(timer);
          source[event] = source.onerror = null;
        });
      }
      try {
        if (isImage) {
          source.src = url;
          await source.decode();
          if (!source.naturalWidth || source.naturalWidth * source.naturalHeight > 60_000_000) {
            throw new Error('Image exceeds 60 MP.');
          }
        } else {
          source.muted = true;
          source.preload = 'auto';
          await waitForVideo('onloadeddata', () => { source.src = url; });
        }
        const cv = doc.createElement('canvas');
        cv.width = 192;
        cv.height = 108;
        const width = source.naturalWidth || source.videoWidth;
        const height = source.naturalHeight || source.videoHeight;
        const scale = Math.max(cv.width / width, cv.height / height);
        const ctx = cv.getContext('2d');
        const draw = () => ctx.drawImage(source, (192-width*scale)/2, (108-height*scale)/2, width*scale, height*scale);
        draw();
        // Chromium may report loadeddata before drawImage can see a decoded frame.
        // Retry a blank or black opening at the midpoint, without starting playback.
        if (isVideo && source.seekable.length && Number.isFinite(source.duration) && source.duration > 0 &&
            !ctx.getImageData(0, 0, cv.width, cv.height).data.some((v, i) => i % 4 !== 3 && v > 12)) {
          await waitForVideo('onseeked', () => { source.currentTime = source.duration / 2; });
          ctx.clearRect(0, 0, cv.width, cv.height);
          draw();
        }
        const thumb = cv.toDataURL('image/jpeg', .65).split(',')[1];
        return { mime, kind: isVideo ? 'video' : 'image', thumb };
      } finally {
        source.removeAttribute('src');
        URL.revokeObjectURL(url);
      }
    }

    function encodeBase64(bytes) {
      if (typeof bytes.toBase64 === 'function') return bytes.toBase64();
      const chunk = 0x8000;
      const parts = [];
      for (let i = 0; i < bytes.length; i += chunk) {
        parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)));
      }
      return btoa(parts.join(''));
    }

    async function uploadMediaFile(file, sendHost) {
      const { mime, kind, thumb } = await validateMediaFile(file);
      // 150,000 raw bytes become 200,000 Base64 chars without interior padding.
      const chunkSize = 150_000;
      const totalChunks = Math.ceil(file.size / chunkSize);
      const uploadId = `wp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      if (!sendHost({
        type: 'wallpaperStart',
        thumb,
        id: uploadId,
        name: String(file.name || `wallpaper.${kind === 'video' ? 'mp4' : 'png'}`).slice(0, 128),
        mime,
        totalChunks,
      })) throw new Error('offline');
      for (let i = 0; i < totalChunks; i++) {
        // Yield to the editor and avoid retaining the whole imported video.
        const bytes = new Uint8Array(await file.slice(i*chunkSize,(i+1)*chunkSize).arrayBuffer());
        if (!sendHost({
          type: 'wallpaperChunk',
          id: uploadId,
          index: i,
          data: encodeBase64(bytes),
        })) throw new Error('offline');
      }
      if (!sendHost({ type: 'wallpaperCommit', id: uploadId })) throw new Error('offline');
      return { mime, kind };
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const fn of cleanup.splice(0)) {
        try { fn(); } catch {}
      }
      removeLayer();
      sceneCache.clear();
      revokeUrl();
      const rootEl = doc.documentElement;
      rootEl.removeAttribute('data-codex-prism-wallpaper');
      for (const prop of Array.from(rootEl.style)) {
        if (prop.startsWith('--codex-prism-')) rootEl.style.removeProperty(prop);
      }
    }

    return {
      apply,
      preview,
      syncPortrait,
      setMedia,
      reading(value) { reading=value; syncReading(); },
      caretGlide,
      // Apply both reasons together. Overlapping typing and scrolling must
      // never briefly resume the decoder, nor restart a held caret frame.
      activity(nextTyping,nextScrolling) {
        if (typing===nextTyping && scrolling===nextScrolling) return;
        const update=(typing!==nextTyping && config.inputPriority) ||
          (scrolling!==nextScrolling && config.freezeOnScroll);
        if (typing!==nextTyping) glides=0;
        typing=nextTyping;
        scrolling=nextScrolling;
        if (scrolling) releaseFrame?.();
        if (update && !disposed) syncVideoPlayback();
      },
      get media(){return activeEnabled ? mediaEl : null;},
      get readingVideo() {
        // Only the bundled second track has a known, steady 30 Hz cadence.
        return reading && activeEnabled && config.smartVideo && stream && spectrumTracks?.[1] &&
          !mediaEl.paused && !mediaEl.seeking && mediaEl.readyState >= 2 ? mediaEl : null;
      },
      getPreviewUrl,
      getKind,
      uploadMediaFile,
      destroy,
    };
  }
