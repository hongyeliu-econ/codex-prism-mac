/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only
 * A build copies only known inputs, never a directory full of local files. */
import {copyFileSync,chmodSync,constants,existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {UI_PARTS,UI_SOURCE_FILES,compileRuntimeBundle,readUpdateFiles} from '../src/runtime/bundle-compiler.mjs';
import {readSpectrumAsset,spectrumPoster,spectrumReading,spectrumVideo} from '../src/config/spectrum.mjs';
import {PROJECT,ACTIVE_PROJECT,PUBLISHER} from '../src/updates/channel.mjs';

const root=realpathSync(fileURLToPath(new URL('..',import.meta.url)));
const media=[spectrumPoster,spectrumReading,spectrumVideo];
export const inputs=Object.freeze([
  'LICENSE','NOTICE','THIRD_PARTY_NOTICES.md','CHANGELOG.md','README.md','README.en.md',
  '使用说明.md','native-themes.html','config.example.json','launch.mjs','package.json','启动 Prism.command',
  'docs/images/r7-light.png','docs/images/r7-dark.png','docs/images/r7-system.png',
  'docs/images/r7-side-dark.png','docs/images/r7-home-light.png','docs/images/r7-settings-dark.png',
  'mac/Launcher.swift','mac/Icon.swift','mac/Info.plist','mac/build.sh','mac/stage.mjs',
  'tools/README.md',
  'src/cdp/pipe.mjs','src/cdp/target-filter.mjs',
  'src/config/schema.mjs','src/config/spectrum.mjs','src/config/store.mjs',
  'src/daemon/daemon.mjs','src/daemon/wallpaper-media.mjs',
  'src/updates/channel.mjs','src/updates/github.mjs','src/updates/release.mjs','src/updates/service.mjs',
  ...(ACTIVE_PROJECT?['src/updates/publisher.pub']:[]),
  'src/runtime/bundle-compiler.mjs',...UI_PARTS.map(x=>'src/runtime/'+x),
  ...media.map(x=>x.file),
]);

export function stage(destination){
  if (!destination || existsSync(destination)) throw Error('Expected a new staging directory');
  if (PROJECT && !ACTIVE_PROJECT) throw Error('The configured channel needs a valid publisher pin');
  if (new Set(inputs).size!==inputs.length) throw Error('Duplicate bundle path');
  const sources=new Set([...inputs,...UI_SOURCE_FILES.map(x=>'src/runtime/'+x)]);
  for(const file of sources){
    const path=join(root,file);
    if(!path.startsWith(root+'/') || !lstatSync(path).isFile() || realpathSync(path)!==path)
      throw Error('Unexpected bundle input: '+file);
  }
  for (const asset of media) if (!readSpectrumAsset(asset,root)) throw Error('Invalid bundled asset: '+asset.file);
  compileRuntimeBundle();
  const parts=readUpdateFiles();
  const publicKey=PUBLISHER?.export({format:'pem',type:'spki'});
  if(publicKey && readFileSync(join(root,'src/updates/publisher.pub'),'utf8')!==publicKey)
    throw Error('The publisher file must contain exactly one canonical public key');
  mkdirSync(destination);
  for(const file of inputs){
    const output=join(destination,file);
    mkdirSync(dirname(output),{recursive:true});
    const part=file.startsWith('src/runtime/') && file.slice('src/runtime/'.length);
    if(file==='src/updates/publisher.pub')writeFileSync(output,publicKey,{flag:'wx'});
    else if(part && Object.hasOwn(parts,part))writeFileSync(output,parts[part],{flag:'wx'});
    else copyFileSync(join(root,file),output,constants.COPYFILE_EXCL);
    chmodSync(output,file==='启动 Prism.command'||file==='mac/build.sh'?0o755:0o644);
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) stage(process.argv[2]);
