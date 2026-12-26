/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · 2026-12-14
 * The overlay only reads ranges and is a sibling of the editable. Chromium
 * retains the real selection, composition text and IME candidate anchor. */
function mountSmoothCaret() {
  let controller, stopReading;
  const enabled = () => config.smoothCaret && !(config.deepSleep && doc.hidden) && moving() && doc.hasFocus()
    && doc.activeElement?.matches(editorSel) && doc.activeElement.isContentEditable;

  // A second, independent opacity clock would make the compositor draw
  // between frames of the 30 fps reading track. Advance just the caret's
  // blink on existing video frames, never its movement or the media clock.
  function reading(value) {
    stopReading?.();
    if (!value || !controller) return;
    // Optional host animation APIs must not interrupt the reading clock.
    try { followVideo(paper.readingVideo); } catch { stopReading?.(); }
  }
  function followVideo(video) {
    if (!video?.requestVideoFrameCallback || !video.cancelVideoFrameCallback || !enabled() || doc.hidden) return;
    const stem = doc.activeElement.parentElement?.querySelector(':scope > .cp-smooth-caret[data-codex-prism-caret-visible]');
    const blink = stem?.getAnimations?.().find(a => a.animationName === 'cp-blink' && a.playState === 'running');
    if (!blink || blink.currentTime == null || !blink.effect?.setKeyframes) return;
    const effect = blink.effect, original = effect.getKeyframes(), duration = effect.getTiming().duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const origin = performance.now() - blink.currentTime;
    const events = new AbortController();
    let frame, timer, watchdog, deadline = performance.now() + 250, previous;
    function resume() {
      if (stopReading !== resume) return;
      stopReading = null;
      clearTimeout(timer);
      clearTimeout(watchdog);
      events.abort();
      if (frame != null) {
        try { video.cancelVideoFrameCallback(frame); } catch {}
      }
      if (!stem.isConnected || blink.playState === 'idle') return;
      try {
        effect.setKeyframes(original);
        blink.currentTime = performance.now() - origin;
      } catch {}
      try { blink.play(); } catch { blink.cancel(); }
    }
    function schedule() {
      if (stopReading !== resume) return;
      try { frame = video.requestVideoFrameCallback(present); }
      catch { resume(); }
    }
    function present(now, info) {
      if (stopReading !== resume) return;
      frame = null;
      if (!stem.isConnected || blink.playState === 'idle' || video !== paper.readingVideo || doc.hidden) return resume();
      const t = ((info.expectedDisplayTime || now) - origin) % duration / duration;
      // Skip both constant-brightness holds; request the first frame of the
      // next continuous fade slightly early to avoid missing its onset.
      const bright = t < .32, dim = t >= .58 && t < .74;
      const position = bright ? 0 : dim ? .58 : t;
      if (position !== previous) {
        try { blink.currentTime = position * duration; } catch { return resume(); }
      }
      previous = position;
      const gap = ((bright ? .32 : dim ? .74 : 0) - t) * duration;
      deadline = performance.now() + 250 + Math.max(0, gap);
      if (gap > 54) timer = setTimeout(schedule, gap - 28);
      else schedule();
    }
    function check() {
      if (stopReading !== resume) return;
      const remaining = deadline - performance.now();
      if (remaining <= 0) return resume();
      watchdog = setTimeout(check, remaining);
    }
    stopReading = resume;
    for (const name of ['pause','waiting','seeking','emptied','error','ended'])
      video.addEventListener(name, resume, {signal:events.signal});
    blink.pause();
    // Restore the longer original fades for roughly nine samples per fade
    // at 30 fps. No new animation, canvas or requestAnimationFrame loop.
    effect.setKeyframes([
      {offset:0,opacity:1}, {offset:.32,opacity:1,easing:'ease-in-out'},
      {offset:.58,opacity:.12}, {offset:.74,opacity:.12,easing:'ease-in-out'}, {offset:1,opacity:1}
    ]);
    check();
    schedule();
  }

  function stop() {
    stopReading?.();
    controller?.teardown();
    controller = null;
  }
  function queue(typing = false, refresh = false) {
    if (stopReading && (typing || !refresh || !paper.readingVideo)) stopReading();
    if (!enabled()) return stop();
    if (!controller) controller = caretCore.createSmoothCaretController({
      isDestroyed: () => disposed, isEnabled: enabled, setAttrIfChanged: setAttr, runGuardedMut: fn => fn(),
      onTypingGlide: paper.caretGlide,
    });
    // IMEs can replace a syllable with another of the same length and offset.
    // Re-read its geometry on the next frame, once the browser updates the range.
    if (typing) controller.invalidateSelection();
    if (refresh) controller.bumpMetricsEpoch();
    controller.queue(typing, false, refresh, typing);
  }
  listen(doc, 'selectionchange', () => { if (controller || enabled()) queue(); });
  // Wheel scrolling can temporarily pause the wallpaper without ending
  // reading mode. Rejoin the same source when playback actually resumes.
  for (const name of ['playing','seeked']) listen(doc, name, ev => {
    if (controller && !stopReading && ev.target === paper.readingVideo) reading(true);
  }, {capture:true});
  listen(doc, 'focusin', () => queue(false, true));
  listen(doc, 'focusout', stop);
  listen(win, 'blur', stop);
  listen(win, 'focus', () => queue(false, true));
  for (const event of ['input', 'compositionstart', 'compositionupdate', 'compositionend']) {
    listen(doc, event, ev => {
      if (ev.target.closest?.(editorSel)) queue(true, event === 'compositionend');
    }, { capture: true });
  }
  return { apply: () => queue(false, true), reading, destroy: stop };
}
