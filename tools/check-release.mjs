/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only · See NOTICE */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BASE_VERSION,compileRuntimeBundle,readUpdateFiles} from '../src/runtime/bundle-compiler.mjs';
import {ASSET,PROJECT,digest,verifyPackage} from '../src/updates/release.mjs';
const file=process.argv[2] || new URL('../outputs/v'+BASE_VERSION+'/'+ASSET,import.meta.url);
const raw=readFileSync(file,'utf8');
const ui=verifyPackage(raw,BASE_VERSION);
assert.deepEqual(ui.files,readUpdateFiles(),'Signed UI does not match this checkout');
const built=compileRuntimeBundle(undefined,ui);
assert.equal(built.version,compileRuntimeBundle().version,'Bundled and signed renderers differ');
console.log(PROJECT,'v'+ui.version,Object.keys(ui.files).length+' UI files',built.version,digest(raw));
