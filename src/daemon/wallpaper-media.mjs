/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only · Files are selected by the normalized config, never by an arbitrary path. */
import fs from 'node:fs';
import { resolveWallpaperFilePath,localFile,openLocalFile } from '../config/store.mjs';
import { SPECTRUM, readSpectrumAsset, spectrumVideo, spectrumReading } from '../config/spectrum.mjs';
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from '../config/schema.mjs';

const CHUNK_BYTES = 150_000;
const usableImport = (st,wp) => localFile(st) && st.size > 0 &&
  st.size <= (wp.kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES);

// The dual-track player can switch back to full rate without another
// transfer. Keep the loaded key until a real media change or explicit sync.
export const mediaReady = (loaded,wanted) => loaded === wanted ||
  (loaded === SPECTRUM.file && wanted === SPECTRUM.file + ':single');

export function activeMediaKey(cfg, homeDir) {
  const wp = cfg.wallpaper;
  if (!cfg.enabled || !wp.enabled || wp.scene || !wp.file) return '';
  if (wp.file === SPECTRUM.file) return SPECTRUM.file + (cfg.smartVideo ? '' : ':single');
  try {
    const full = resolveWallpaperFilePath(wp.file, homeDir);
    const st = full && fs.lstatSync(full,{throwIfNoEntry:false});
    if (!usableImport(st,wp)) return '';
    fs.accessSync(full,fs.constants.R_OK);
    return wp.file + ':' + st.size + ':' + Math.trunc(st.mtimeMs);
  } catch {
    return '';
  }
}

export function selectWallpaperFile(wallpaper, patch) {
  const selected = patch.file === SPECTRUM.file ? SPECTRUM : wallpaper.library.find(x => x.file === patch.file);
  for (const field of ['library', 'file', 'mime', 'kind', 'name']) delete patch[field];
  if (selected) Object.assign(patch, selected);
}

// Only our two hash-checked files use this 12 x 1 s fragmented layout.
// Read top-level box lengths once instead of scanning large blobs in each renderer.
function boundaries(bytes) {
  const offsets=[];
  for(let at=0; at<bytes.length;) {
    const length=bytes.readUInt32BE(at);
    if (length<8 || at+length>bytes.length) throw new Error('Invalid Spectrum fragment');
    if (bytes.toString('ascii',at+4,at+8)==='moof') offsets.push(at);
    at+=length;
  }
  if (offsets.length!==12) throw new Error('Unexpected Spectrum duration');
  return [...offsets,bytes.length];
}

// Keep filesystem errors separate from a broken window connection. The
// former should clear this wallpaper, the latter must still reach recovery.
class ImportUnavailable extends Error {}
function* importChunks(wp,homeDir) {
  let fd;
  try {
    const path=resolveWallpaperFilePath(wp.file,homeDir);
    if (!path) throw Error();
    const opened=openLocalFile(path);
    fd=opened.fd;
    const st=opened.st;
    if (!usableImport(st,wp)) throw Error();
    const buffer=Buffer.allocUnsafe(Math.min(st.size,CHUNK_BYTES));
    for(let offset=0;offset<st.size;) {
      const length=Math.min(st.size-offset,buffer.length);
      let filled=0;
      while(filled<length) {
        const count=fs.readSync(fd,buffer,filled,length-filled,offset+filled);
        if (!count) throw Error();
        filled+=count;
      }
      yield buffer.subarray(0,length);
      offset+=length;
    }
  } catch {
    throw new ImportUnavailable('Wallpaper no longer readable');
  } finally {
    if(fd!==undefined)fs.closeSync(fd);
  }
}

// Deliver each slice separately so a full base64 string is never allocated by the daemon.
// The renderer consumes and deletes this per-window queue in __codexPrismApplyHostState.
export async function transferWallpaper(session, cfg, homeDir) {
  const file = cfg.wallpaper.file;
  await session.evaluate('window.__codexPrismIncomingMedia = []; true;');
  const queue='window.__codexPrismIncomingMedia';
  async function send(data, target) {
    for(let offset=0;offset<data.length;offset+=CHUNK_BYTES) {
      const chunk=data.toString('base64',offset,offset+CHUNK_BYTES);
      await session.evaluate(target+'.push('+JSON.stringify(chunk)+'); true;');
    }
  }
  // Imports need no fragment index. Reuse one buffer and wait for the
  // renderer to accept each chunk before reading the next one.
  if(file!==SPECTRUM.file) {
    try {
      for (const part of importChunks(cfg.wallpaper,homeDir)) await send(part,queue);
    } catch(err) {
      if (!(err instanceof ImportUnavailable)) throw err;
      await session.evaluate(queue+' = []; true;');
      return false;
    }
    return true;
  }
  const bytes=readSpectrumAsset(spectrumVideo);
  if (!bytes) return;
  await send(bytes,queue);
  const low=cfg.smartVideo ? readSpectrumAsset(spectrumReading) : null;
  const index=[boundaries(bytes),low && boundaries(low)];
  await session.evaluate(queue+'.index='+JSON.stringify(index)+'; '+queue+'.low=[]; true;');
  if(low) await send(low,queue+'.low');
}
