/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Keep the bundled fragmented MP4 on one decode timeline. */
// Only the two trusted, indexed, bundled tracks use this path. Keep their
// original compressed bytes instead of a Blob plus fresh per-second copies.
function decodeSpectrumTrack(chunks,cuts,decode) {
  if (!Array.isArray(chunks) || !chunks.length || !Array.isArray(cuts) || cuts.length!==13) return null;
  let previous=0;
  for(const n of cuts){
    if(!Number.isSafeInteger(n) || n<=previous || n>MAX_VIDEO_BYTES) return null;
    previous=n;
  }
  const data=new Uint8Array(cuts[12]);
  let offset=0;
  for (const chunk of chunks) {
    if (data.setFromBase64) {
      const {read,written}=data.subarray(offset).setFromBase64(chunk);
      if (read!==chunk.length) return null;
      offset+=written;
    } else {
      const bytes=decode(chunk);
      if (bytes.length>data.length-offset) return null;
      data.set(bytes,offset);
      offset+=bytes.length;
    }
  }
  return offset===data.length ? {data,cuts} : null;
}

function spectrumStream(video, tracks, fallback) {
  const cycleSeconds = 12;
  const type = 'video/mp4; codecs="avc1.64002a"';
  let source, url;
  try {
    if (!win.MediaSource?.isTypeSupported(type)) return null;
    source = new win.MediaSource();
    url = URL.createObjectURL(source);
  } catch {
    return null;
  }
  const events = new AbortController();
  const { signal } = events;
  let buffer, next = 0, slow = false, previous;

  function dispose() {
    events.abort();
    URL.revokeObjectURL(url);
  }
  function fail() {
    if (!signal.aborted) fallback();
  }

  // Keep a few seconds on either side of playback. Browser media events drive the
  // queue, so neither a frame timer nor a second decoder runs while paused.
  function pump() {
    if (!buffer || signal.aborted || buffer.updating || source.readyState !== 'open') return;
    try {
      const ranges = buffer.buffered;
      const now = video.currentTime;
      const end = ranges.length ? ranges.end(ranges.length - 1) : 0;
      if (ranges.length && now - ranges.start(0) > 5) {
        buffer.remove(0, now - 3);
        return;
      }
      // Both encodings have matching IDR boundaries and the same track timescale.
      // Pick the next second without replacing the player, seeking or stretching time.
      if (end - now >= Math.max(.58,.65 * video.playbackRate)) return;
      const track = (slow && tracks[1]) || tracks[0];
      const second = next % cycleSeconds;
      if (next && !second) buffer.timestampOffset = next;
      const {data,cuts} = track;
      // The first fragment and its header are contiguous. Only a mid-loop
      // switch needs a temporary copy to prepend a different track's header.
      const init=previous!==track;
      const fragment=data.subarray(init && !second ? 0 : cuts[second],cuts[second+1]);
      let part=fragment;
      if (init && second) {
        part=new Uint8Array(cuts[0]+fragment.length);
        part.set(data.subarray(0,cuts[0]));
        part.set(fragment,cuts[0]);
      }
      buffer.appendBuffer(part);
      previous = track;
      next++;
    } catch {
      fail();
    }
  }

  source.addEventListener('sourceopen', () => {
    try {
      buffer = source.addSourceBuffer(type);
      source.duration = cycleSeconds;
      buffer.addEventListener('error', fail, { signal });
      buffer.addEventListener('updateend', pump, { signal });
      pump();
    } catch {
      fail();
    }
  }, { signal, once: true });
  video.addEventListener('timeupdate', pump, { signal });
  video.addEventListener('error', fail, { signal });
  return { url, dispose, rate(value) { slow=!!value; } };
}
