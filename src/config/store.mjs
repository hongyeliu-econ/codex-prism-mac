/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* macOS port · modified 2026-12-16 · GPL-3.0-only */
/**
 * Codex Prism — Atomic Local Config & Wallpaper Storage (%USERPROFILE%\.codex-prism)
 * Licensed under GPL-3.0-only
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VIDEO_MIMES,
  MAX_IMAGE_BYTES,
  MAX_LIBRARY,
  MAX_VIDEO_BYTES,
  createDefaultConfig,
  normalizeConfig,
} from './schema.mjs';

export function getDataRoot(homeDir = os.homedir()) {
  return path.join(path.resolve(homeDir), '.codex-prism');
}

export function getPaths(homeDir = os.homedir()) {
  const root = getDataRoot(homeDir);
  return {
    root,
    configFile: path.join(root, 'config.json'),
    wallpapersDir: path.join(root, 'wallpapers'),
    stateFile: path.join(root, 'state.json'),
    pidFile: path.join(root, 'daemon.pid'),
    stopFlagFile: path.join(root, 'stop.flag'),
    logFile: path.join(root, 'daemon.log'),
  };
}

export function assertNoSymlink(targetPath) {
  const resolved = path.resolve(targetPath);
  const parts = [];
  let cur = resolved;
  while (true) {
    parts.unshift(cur);
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  for (const p of parts) {
    try {
      const st = fs.lstatSync(p);
      if (st.isSymbolicLink()) {
        throw new Error(`Refusing symbolic link path: ${p}`);
      }
    } catch (err) {
      if (err && err.code === 'ENOENT') continue;
      throw err;
    }
  }
  return resolved;
}

// Darwin's <sys/fcntl.h> flags are not exposed by Node. O_NOFOLLOW_ANY
// checks the whole path during open(2) and cannot combine with O_NOFOLLOW.
const macOS=process.platform==='darwin';
const noFollow=macOS ? 0x20000000 : fs.constants.O_NOFOLLOW;
const openFlags=noFollow | fs.constants.O_NONBLOCK;
const settingsLimit=1024*1024;
export function localFile(st) {
  return st?.isFile() && st.nlink===1 && (!process.getuid || st.uid===process.getuid());
}
// Never use a path a second time to read or append after checking metadata.
// Nonblocking open also lets an unexpected pipe fail the file check promptly.
export function openLocalFile(file,flags=fs.constants.O_RDONLY) {
  if(!macOS)assertNoSymlink(file);
  const fd=fs.openSync(file,flags|openFlags,0o600);
  try {
    const st=fs.fstatSync(fd);
    if(!localFile(st))throw Error('Expected a private regular file');
    return {fd,st};
  } catch(err) {
    fs.closeSync(fd);
    throw err;
  }
}
function readSlice(fd,start,length) {
  const bytes=Buffer.allocUnsafe(length);
  for(let filled=0;filled<length;){
    const n=fs.readSync(fd,bytes,filled,length-filled,start+filled);
    if(!n)throw Error('Incomplete local file');
    filled+=n;
  }
  return bytes;
}
export function readLocalFile(file,limit) {
  if(!Number.isSafeInteger(limit) || limit<0)throw Error('Invalid local file limit');
  const {fd,st}=openLocalFile(file);
  try {
    if(st.size>limit)throw Error('Local file exceeds size limit');
    const bytes=readSlice(fd,0,st.size);
    const end=fs.fstatSync(fd);
    if(end.size!==st.size || end.mtimeMs!==st.mtimeMs)throw Error('Local file changed during read');
    return bytes;
  } finally {fs.closeSync(fd);}
}

// The kernel drops O_EXLOCK on exit, including a crash or startup timeout.
// Keep the empty file: unlinking an active lock could let a second launch in.
export function reserveLaunch(homeDir=os.homedir()) {
  if(!macOS)return ()=>{};
  const lock=path.join(ensureDataDirs(homeDir).root,'launch.lock');
  const exclusive=0x00000020; // Darwin O_EXLOCK
  let active=true,fd;
  try {
    ({fd}=openLocalFile(lock,fs.constants.O_CREAT|fs.constants.O_RDWR|exclusive));
  } catch(err) {
    if(err.code==='EAGAIN' || err.code==='EWOULDBLOCK')
      throw Error('Codex Prism 正在启动，请稍候。');
    throw err;
  }
  return ()=>{
    if(!active)return;
    active=false;
    fs.closeSync(fd);
  };
}

export function atomicWriteFileSync(filePath, content, encoding = 'utf8') {
  const resolved = assertNoSymlink(filePath);
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  assertNoSymlink(dir);
  const tmp = path.join(
    dir,
    `.${path.basename(resolved)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  // Clean up only a temporary file this call actually created.
  const fd=fs.openSync(tmp,fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_WRONLY|openFlags,0o600);
  try {
    try { fs.writeFileSync(fd,Buffer.isBuffer(content)?content:String(content),{encoding}); }
    finally {fs.closeSync(fd);}
    fs.renameSync(tmp, resolved);
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {}
    throw err;
  }
}

export function ensureDataDirs(homeDir = os.homedir()) {
  const p = getPaths(homeDir);
  assertNoSymlink(p.root);
  fs.mkdirSync(p.root, { recursive: true, mode: 0o700 });
  assertNoSymlink(p.wallpapersDir);
  fs.mkdirSync(p.wallpapersDir, { recursive: true, mode: 0o700 });
  return p;
}

export function readConfig(homeDir = os.homedir(), {forEdit=false} = {}) {
  // The idle poll is read-only when a config exists. The open already
  // checks its entire path. Create directories only when a write is needed.
  const p = getPaths(homeDir);
  let bytes;
  try {
    bytes = readLocalFile(p.configFile,settingsLimit);
    const parsed = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('Invalid Prism settings');
    return normalizeConfig(parsed);
  } catch (err) {
    // Only a genuinely missing file is a first launch. In particular,
    // permission errors and failed reads must not replace existing settings.
    if(err.code==='ENOENT' && !fs.lstatSync(p.configFile,{throwIfNoEntry:false})){
      return writeConfig({language:'zh-CN',themeMode:'dark',darkPalette:'warm',accent:'amber',intensity:81,glassStrength:58,ripple:'home'},homeDir);
    }
    // Polls leave damaged files alone. Preserve the original bytes before
    // an explicit edit, and refuse to overwrite an unreadable file.
    if (forEdit) {
      if (!bytes) throw err;
      const suffix=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16);
      atomicWriteFileSync(p.configFile+'.invalid-'+suffix+'.bak',bytes);
    }
    return createDefaultConfig();
  }
}

export function writeConfig(nextConfig, homeDir = os.homedir()) {
  const p = ensureDataDirs(homeDir);
  const normalized = normalizeConfig(nextConfig);
  atomicWriteFileSync(p.configFile, `${JSON.stringify(normalized, null, 2)}\n`);
  return normalized;
}

export function updateConfigPatch(patch, homeDir = os.homedir(), cur = readConfig(homeDir,{forEdit:true})) {
  const src = patch && typeof patch === 'object' && !Array.isArray(patch) ? patch : {};
  const merged = {
    ...cur,
    ...src,
    wallpaper: {
      ...cur.wallpaper,
      ...(src.wallpaper && typeof src.wallpaper === 'object' && !Array.isArray(src.wallpaper) ? src.wallpaper : {}),
    },
    mascot: {
      ...cur.mascot,
      ...(src.mascot && typeof src.mascot === 'object' && !Array.isArray(src.mascot) ? src.mascot : {}),
    },
  };
  return writeConfig(merged, homeDir);
}

const MIME_TO_EXT = Object.freeze({
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
});

export function resolveWallpaperFilePath(fileName, homeDir = os.homedir()) {
  if (typeof fileName !== 'string' || !/^[A-Za-z0-9._-]{1,128}$/.test(fileName)) return null;
  const { wallpapersDir } = getPaths(homeDir);
  const candidate = path.resolve(wallpapersDir, fileName);
  const rel = path.relative(path.resolve(wallpapersDir), candidate);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  assertNoSymlink(candidate);
  return candidate;
}

export function saveWallpaperBuffer({ buffer, name, mime, thumb = ''}, homeDir = os.homedir()) {
  const normMime = String(mime || '').trim().toLowerCase();
  const isVideo = ALLOWED_VIDEO_MIMES.includes(normMime);
  const isImage = ALLOWED_IMAGE_MIMES.includes(normMime);
  if (!isVideo && !isImage) {
    throw new Error(`Unsupported media type: ${normMime || 'unknown'}`);
  }
  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (!Buffer.isBuffer(buffer) || buffer.byteLength === 0 || buffer.byteLength > maxBytes) {
    throw new Error(`Media size must be between 1 B and ${Math.round(maxBytes / (1024 * 1024))} MB`);
  }

  const config = readConfig(homeDir,{forEdit:true});
  const { wallpaper } = config;
  const ext = MIME_TO_EXT[normMime];
  const digest = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 24);
  const fileName = `active-wallpaper-${digest}${ext}`;
  if (wallpaper.library.length >= MAX_LIBRARY && !wallpaper.library.some(x => x.file === fileName)) {
    throw new Error('library-full');
  }
  const target = resolveWallpaperFilePath(fileName, homeDir);
  if (!target) throw new Error('Invalid wallpaper target path');
  atomicWriteFileSync(target, buffer);
  if (typeof thumb === 'string' && thumb.length <= 24000 && /^\/9j\/[A-Za-z0-9+/]+=*$/.test(thumb)) {
    atomicWriteFileSync(target + '.preview', Buffer.from(thumb, 'base64'));
  }
  const updated = updateConfigPatch(
    {
      wallpaper: {
        enabled: true,
        scene: '',
        recent: [fileName, ...wallpaper.recent],
        kind: isVideo ? 'video' : 'image',
        file: fileName,
        name: String(name || fileName).slice(0, 128),
        mime: normMime,
      },
    },
    homeDir, config
  );
  return { fileName, target, config: updated };
}

// Only thumbnails for registered wallpapers are transported. Originals stay on disk
// until selected. Older installations may have a reference without a thumbnail.
export function readPreviews(wallpaper, homeDir = os.homedir()) {
  const result = Object.create(null);
  for (const { file } of wallpaper.library) {
    if (!/^active-wallpaper-[a-f0-9]+\.[a-z0-9]+$/.test(file)) continue;
    try {
      const full = resolveWallpaperFilePath(file + '.preview', homeDir);
      const preview=full && readLocalFile(full,18000);
      if (preview?.length) {
        result[file] = 'data:image/jpeg;base64,' + preview.toString('base64');
      }
    } catch { /* Optional thumbnails must not block the entire dock. */ }
  }
  return result;
}

export function clearWallpaper(homeDir = os.homedir(), file) {
  const config = readConfig(homeDir,{forEdit:true});
  const { wallpaper } = config;
  const target = file ?? wallpaper.file;
  if (!wallpaper.library.some(item => item.file === target)) return config;
  const current = target === wallpaper.file;
  const next = updateConfigPatch({
    wallpaper: {
      ...(current && { enabled: Boolean(wallpaper.scene && wallpaper.enabled), file: '', name: '', mime: '' }),
      library: wallpaper.library.filter(item => item.file !== target),
    },
  }, homeDir, config);
  // A migrated backup or a user-managed file is never removed from disk.
  if (/^active-wallpaper-[0-9a-f]+\.(png|jpg|webp|gif|avif|mp4|webm)$/.test(target)) {
    for (const name of [target, target + '.preview']) {
      try {
        const full = resolveWallpaperFilePath(name, homeDir);
        if (full && localFile(fs.lstatSync(full,{throwIfNoEntry:false}))) fs.unlinkSync(full);
      } catch { appendLog('Skipped cleanup of unavailable wallpaper',homeDir); }
    }
  }
  return next;
}

export function writeRuntimeState(state, homeDir = os.homedir()) {
  const p = ensureDataDirs(homeDir);
  const payload = {
    ...(state && typeof state === 'object' ? state : {}),
    updatedAt: new Date().toISOString(),
  };
  try {
    atomicWriteFileSync(p.stateFile, `${JSON.stringify(payload, null, 2)}\n`);
  } catch {}
  return payload;
}

export function readRuntimeState(homeDir = os.homedir()) {
  const p = getPaths(homeDir);
  try {
    return JSON.parse(readLocalFile(p.stateFile,settingsLimit).toString('utf8'));
  } catch {
    return null;
  }
}

export function appendLog(line, homeDir = os.homedir()) {
  try {
    const p = ensureDataDirs(homeDir);
    const sanitized = String(line || '').replaceAll(path.resolve(homeDir), '<USER_HOME>').replaceAll(os.homedir(), '<USER_HOME>');
    const entry=Buffer.from('['+new Date().toISOString()+'] '+sanitized.slice(0,4096)+'\n');
    const {fd,st}=openLocalFile(p.logFile,fs.constants.O_CREAT|fs.constants.O_APPEND|fs.constants.O_RDWR);
    try {
      if (st.size > 512 * 1024) {
        const n=128*1024;
        const tail=readSlice(fd,st.size-n,n);
        atomicWriteFileSync(p.logFile,Buffer.concat([tail.subarray(tail.indexOf(10)+1),entry]));
      } else fs.writeFileSync(fd,entry);
    } finally {fs.closeSync(fd);}
  } catch {}
}
