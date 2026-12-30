/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
// macOS launcher · GPL-3.0-only · 2026-12-17
import {fork,spawn,execFileSync} from 'node:child_process';
import {existsSync,readlinkSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {connect} from './src/cdp/pipe.mjs';
import {watch} from './src/daemon/daemon.mjs';
import {compileRuntimeBundle} from './src/runtime/bundle-compiler.mjs';
import {readConfig,reserveLaunch} from './src/config/store.mjs';

const home = homedir();
function locate() {
  for (const folder of ['/Applications',join(home,'Applications')]) {
    for (const name of ['ChatGPT','Codex']) {
      const bundle = join(folder,name+'.app');
      if (!existsSync(bundle)) continue;
      try {
        execFileSync('/usr/bin/codesign',['--verify','-R=identifier "com.openai.codex" and anchor apple generic and certificate leaf[subject.OU] = "2DC432GLL2"',bundle],{stdio:'ignore',timeout:10000});
        const exe = execFileSync('/usr/bin/plutil',['-extract','CFBundleExecutable','raw',bundle+'/Contents/Info.plist'],{encoding:'utf8',timeout:3000}).trim();
        return join(bundle,'Contents/MacOS',exe);
      } catch { /* Another installed app may have the same display name. */ }
    }
  }
  throw Error('未找到通过签名验证的客户端。请将官方 ChatGPT.app 或 Codex.app 安装在系统或个人应用程序目录。');
}
function running() {
  try {
    const lock = readlinkSync(join(home,'Library/Application Support/Codex/SingletonLock'));
    const pid = Number(lock.match(/-(\d+)$/)?.[1]);
    if (pid > 0) { process.kill(pid,0); return true; }
  } catch (err) {
    if (!['ENOENT','ESRCH'].includes(err.code)) throw err;
  }
  return false;
}
function requireStopped() {
  if (running()) throw Error('ChatGPT / Codex 正在运行。请等任务结束，用 ⌘Q 完全退出后再双击启动器。');
}
async function run() {
  // The client's own singleton file may not exist yet on a second click.
  // Serialize only startup. Never remove a client lock or stop a user app.
  requireStopped();
  const release=reserveLaunch(home);
  try { await start(release); }
  finally { release(); }
}
async function start(release) {
  const exe = locate();
  compileRuntimeBundle(readConfig(home));
  requireStopped();
  const app = spawn(exe,['--remote-debugging-pipe'],{stdio:['ignore','ignore','ignore','pipe','pipe'],cwd:home});
  const stop = new AbortController();
  let pipe,timeout;
  const fail = message => {
    if (stop.signal.aborted) return;
    stop.abort(message);
    pipe?.close();
  };
  const failed='系统无法启动客户端。请检查官方应用是否完整。';
  // A failed spawn can leave missing pipes before the async error event.
  app.once('error',()=>fail(failed));
  app.once('exit',()=>fail('客户端已退出。'));
  try {
    if(!app.stdio?.[3] || !app.stdio[4])throw Error(failed);
    pipe=connect(app);
    timeout=setTimeout(()=>fail('面板启动超时。请等任务结束后退出客户端并重试。'),45000);
    await watch(pipe,home,()=>{ clearTimeout(timeout); release(); notify('ready'); },stop.signal);
    notify(stop.signal.reason || '客户端连接已中断。');
  } finally {
    clearTimeout(timeout);
    app.unref();
    pipe?.close();
  }
}
let notified=false;
function notify(message) {
  if (notified || !process.connected)return;
  notified=true;
  process.send(message,()=>{if(process.connected) process.disconnect();});
}
if (process.send) {
  run().catch(err=>notify(err.message));
} else {
  console.log('正在检查客户端并启动 Prism…');
  const worker = fork(new URL(import.meta.url),[],{detached:true,stdio:'ignore'});
  let finished=false;
  const timer = setTimeout(()=>{
    worker.kill('SIGTERM');
    finish('Prism 启动器没有响应，已停止本次辅助进程。');
  },65000);
  function finish(message) {
    if(finished)return;
    finished=true;
    clearTimeout(timer);
    worker.removeAllListeners('exit');
    worker.removeAllListeners('message');
    if (worker.connected) worker.disconnect();
    worker.unref();
    if (message === 'ready') console.log('Prism 已连接。按 ⌥⇧P 打开面板。可以关闭此终端窗口。');
    else { console.error(message); process.exitCode=1; }
  }
  worker.once('message',finish);
  worker.once('error',()=>finish('无法启动 Prism 辅助进程。'));
  worker.once('exit',()=>finish('Prism 未能启动。'));
}
