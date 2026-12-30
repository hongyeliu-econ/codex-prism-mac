/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/**
 * Codex Prism — Unit Test Suite (node:test)
 * Licensed under GPL-3.0-only
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { isEligibleCodexTarget } from '../src/cdp/target-filter.mjs';
import { createDefaultConfig, normalizeConfig } from '../src/config/schema.mjs';
import { appendLog, assertNoSymlink, getPaths, clearWallpaper, readConfig, saveWallpaperBuffer, updateConfigPatch } from '../src/config/store.mjs';
import { compileRuntimeBundle, readUpdateFiles, UI_INSTANCE, UPDATE_ACCESS } from '../src/runtime/bundle-compiler.mjs';

test('schema normalization clamps ranges and rejects unsafe filenames', () => {
  const norm = normalizeConfig({
    darkPalette: 'invalid',
    wallpaper: {
      enabled: true,
      file: '../../secret.png',
      mime: 'image/png',
      dim: 999,
      blur: -5,
      convOverlay: 120,
    },
    mascot: {
      species: 'dragon_unknown',
      size: 'sm',
    },
  });
  assert.equal(norm.darkPalette, 'obsidian');
  assert.equal(norm.wallpaper.file, '');
  assert.equal(norm.wallpaper.enabled, false);
  assert.equal(norm.wallpaper.kind, 'none');
  assert.equal(norm.wallpaper.dim, 90);
  assert.equal(norm.wallpaper.blur, 0);
  assert.equal(norm.wallpaper.convOverlay, 85);
  assert.equal(norm.mascot.species, 'cat');
  assert.equal(norm.mascot.size, 'sm');
});

test('target filter accepts main & detached windows while rejecting avatar-overlay and devtools', () => {
  assert.equal(
    isEligibleCodexTarget({
      type: 'page',
      url: 'app://-/index.html',
      targetId: 'ws://127.0.0.1:53749/devtools/page/1',
    }),
    true
  );
  assert.equal(
    isEligibleCodexTarget({
      type: 'page',
      url: 'app://-/detached-window.html?threadId=123',
      targetId: 'ws://127.0.0.1:53749/devtools/page/2',
    }),
    true
  );
  assert.equal(
    isEligibleCodexTarget({
      type: 'page',
      url: 'app://-/index.html?initialRoute=/avatar-overlay',
      targetId: 'ws://127.0.0.1:53749/devtools/page/3',
    }),
    false
  );
  assert.equal(
    isEligibleCodexTarget({
      type: 'page',
      url: 'devtools://devtools/bundled/inspector.html',
      targetId: 'ws://127.0.0.1:53749/devtools/page/4',
    }),
    false
  );
});

test('runtime bundle compiles with valid JavaScript syntax and no unresolved placeholders', () => {
  const cfg = createDefaultConfig();
  const { version, script } = compileRuntimeBundle(cfg);
  assert.match(version, /^[0-9a-f]{12}$/);
  assert.ok(script.includes(`const VERSION = '${version}';`));
  assert.ok(script.includes(`const updateAccess = '${UPDATE_ACCESS}';`));
  assert.ok(script.includes(`const instance = '${UI_INSTANCE}';`));
  assert.ok(script.includes(`const initial = ${JSON.stringify(normalizeConfig(cfg))};`));
  assert.doesNotThrow(() => new Function(script));
});

test('literal placeholders in CSS and settings survive bundle compilation and reuse', () => {
  const files = readUpdateFiles();
  const comment = '/* __CONFIG__ __VERSION__ __UPDATE_ACCESS__ __UPDATE_INSTANCE__ */';
  files['theme-styles.css'] += '\n' + comment;
  const update = { version:'1.2.3', files };
  for (const uiFont of ['Prism __CONFIG__ $& $$', 'Second font']) {
    const cfg = normalizeConfig({ uiFont });
    const { script } = compileRuntimeBundle(cfg, update);
    assert.ok(script.includes(comment));
    assert.ok(script.includes(`const initial = ${JSON.stringify(cfg)};`));
    assert.doesNotThrow(() => new Function(script));
  }
});

test('store persists config and wallpaper atomically in isolated temp dir', () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-prism-test-'));
  try {
    const def = readConfig(tmpHome);
    assert.equal(def.darkPalette, 'warm');

    const patched = updateConfigPatch({ darkPalette: 'obsidian', mascot: { species: 'whale' } }, tmpHome);
    assert.equal(patched.darkPalette, 'obsidian');
    assert.equal(patched.mascot.species, 'whale');

    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const saved = saveWallpaperBuffer({ buffer: fakePng, name: 'test.png', mime: 'image/png' }, tmpHome);
    assert.equal(saved.config.wallpaper.enabled, true);
    assert.equal(saved.config.wallpaper.kind, 'image');
    assert.equal(fs.existsSync(saved.target), true);

    const cleared = clearWallpaper(tmpHome);
    assert.equal(cleared.wallpaper.enabled, false);
    assert.equal(cleared.wallpaper.file, '');
    assert.equal(fs.existsSync(saved.target), false);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});
test('diagnostics are private on creation, bounded on rotation and optional on storage failure',t=>{
  const home=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'prism-log-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const {logFile}=getPaths(home);
  appendLog('Mount: '+home,home);
  assert.equal(fs.statSync(logFile).mode&0o077,0);
  assert(!fs.readFileSync(logFile,'utf8').includes(home));
  fs.appendFileSync(logFile,'earlier line\n'.repeat(50000)+'recent\n');
  appendLog('newest',home);
  assert(fs.statSync(logFile).size<129*1024);
  assert.match(fs.readFileSync(logFile,'utf8'),/recent\n.*newest/);
  const fault=new Error('Storage unavailable');
  t.mock.method(fs,'lstatSync',()=>{throw fault;});
  assert.throws(()=>assertNoSymlink(logFile),fault);
  assert.doesNotThrow(()=>appendLog('test',home));
});


test('idle reads preserve damaged settings and later edits make a private byte-for-byte backup',t=>{
  const home=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'prism-config-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const {root,configFile}=getPaths(home);
  readConfig(home);
  const raw=Buffer.from([123,34,107,34,58,255]);
  fs.writeFileSync(configFile,raw);
  const backups=()=>fs.readdirSync(root).filter(n=>n.startsWith('config.json.invalid-')&&n.endsWith('.bak'));
  assert.deepEqual(readConfig(home),createDefaultConfig());
  assert.deepEqual(readConfig(home),createDefaultConfig());
  assert.deepEqual(backups(),[]);assert.deepEqual(fs.readFileSync(configFile),raw);
  updateConfigPatch({intensity:42},home);
  assert.equal(readConfig(home).intensity,42);
  assert.equal(backups().length,1);
  const copy=path.join(root,backups()[0]);
  assert.equal(fs.statSync(copy).mode&0o077,0);
  assert.deepEqual(fs.readFileSync(copy),raw);
  const {openSync}=fs,before=fs.readFileSync(configFile);
  t.mock.method(fs,'openSync',function(p,...rest){
    if(p===configFile)throw Error('unreadable');
    return openSync(p,...rest);
  });
  assert.throws(()=>updateConfigPatch({intensity:9},home),/unreadable/);
  fs.openSync.mock.restore();
  assert.deepEqual(fs.readFileSync(configFile),before);
});
