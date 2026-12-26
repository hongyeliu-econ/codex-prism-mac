/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only
 * A build copies only known inputs, never a directory full of local files. */
import {copyFileSync,chmodSync,constants,existsSync,lstatSync,mkdirSync,realpathSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {UI_PARTS,compileRuntimeBundle} from '../src/runtime/bundle-compiler.mjs';
import {readSpectrumAsset,spectrumPoster,spectrumReading,spectrumVideo} from '../src/config/spectrum.mjs';
import {PROJECT,ACTIVE_PROJECT} from '../src/updates/channel.mjs';

const root=realpathSync(fileURLToPath(new URL('..',import.meta.url)));
const media=[spectrumPoster,spectrumReading,spectrumVideo];
export const inputs=Object.freeze([
  'LICENSE','NOTICE','THIRD_PARTY_NOTICES.md','CHANGELOG.md','README.md','README.en.md',
  '使用说明.md','native-themes.html','config.example.json','launch.mjs','package.json','启动 Prism.command',
  'docs/images/r6-light.png','docs/images/r6-dark.png','docs/images/system.png',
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
  for(const file of inputs){
    const path=join(root,file);
    if(!path.startsWith(root+'/') || !lstatSync(path).isFile() || realpathSync(path)!==path)
      throw Error('Unexpected bundle input: '+file);
  }
  for (const asset of media) if (!readSpectrumAsset(asset,root)) throw Error('Invalid bundled asset: '+asset.file);
  compileRuntimeBundle();
  mkdirSync(destination);
  for(const file of inputs){
    const output=join(destination,file);
    mkdirSync(dirname(output),{recursive:true});
    copyFileSync(join(root,file),output,constants.COPYFILE_EXCL);
    chmodSync(output,file==='启动 Prism.command'||file==='mac/build.sh'?0o755:0o644);
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) stage(process.argv[2]);
