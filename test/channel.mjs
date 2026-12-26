/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only
 * Build a private test tree with a synthetic feed. Never use a maintainer's
 * keychain or actual publisher. Callers supply a mock transport. */
import {after} from 'node:test';
import {generateKeyPairSync} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

export async function testChannel({project='example/prism-test',withKey=true}={}) {
  const dir=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'prism-channel-'));
  after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.cpSync(new URL('../src',import.meta.url),path.join(dir,'src'),{recursive:true,
    filter:file=>path.basename(file)!=='publisher.pub'});
  fs.copyFileSync(new URL('../package.json',import.meta.url),path.join(dir,'package.json'));
  const file=path.join(dir,'src/updates/channel.mjs');
  const source=fs.readFileSync(file,'utf8');
  fs.writeFileSync(file,source.replace(/^export const PROJECT = .*;$/m,'export const PROJECT = '+JSON.stringify(project)+';'));
  if (withKey) {
    const {publicKey}=generateKeyPairSync('ec',{namedCurve:'P-256'});
    fs.writeFileSync(path.join(dir,'src/updates/publisher.pub'),publicKey.export({format:'pem',type:'spki'}),{flag:'wx'});
  }
  const load=name=>import(pathToFileURL(path.join(dir,'src',name+'.mjs')).href);
  return {project,load,compiler:await load('runtime/bundle-compiler')};
}
