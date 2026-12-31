/* Codex Prism R10 · Modified 2026-12-31 · GPL-3.0-only · See NOTICE */
/* Codex Prism R9 · Modified 2026-12-30 · GPL-3.0-only · See NOTICE */
/* Codex Prism R8 · Modified 2026-12-28 · GPL-3.0-only · See NOTICE */
/* Codex Prism R7 · Modified 2026-12-27 · GPL-3.0-only · See NOTICE */
/* Codex Prism R6 · Modified 2026-12-26 · GPL-3.0-only · See NOTICE */
/* Codex Prism · GPL-3.0-only
 * Keep the port scoped to one closure. The previous build must dispose before
 * any replacement factories or listeners are created. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { ACTIVE_PROJECT } from '../updates/channel.mjs';
import { Script } from 'node:vm';
import { SPECTRUM, readSpectrumAsset, spectrumPoster } from '../config/spectrum.mjs';
import { createDefaultConfig, normalizeConfig, SCENES, HABITATS, MAX_LIBRARY } from '../config/schema.mjs';

const scripts = [
  'optics/spring.js', 'optics/ripple-core.js', 'optics/rim.js', 'optics/caret.js',
  'optics/bond.js', 'optics/winter.js', 'optics/rig.js',
  'optics/color.js', 'optics/glass.js', 'scenes.js', 'spectrum-loop.js', 'reading-frame.js', 'wallpaper-engine.js', 'smooth-caret.js', 'mascot-companion.js',
  'scheduling.js', 'task-signals.js', 'task-feedback.js', 'composer-controls.js', 'conversation.js', 'native-theme.js', 'dock-views.js', 'prism-dock.js', 'runtime-entry.js',
];
const styles = ['theme-styles.css','composer-controls.css','task-feedback.css'];
const dock = ['optics/dock-tokens.css', 'optics/dock-layout.css', 'dock.css'];
export const UI_PARTS = Object.freeze([...scripts,...styles,...dock]);
// R6 receivers check every signed entry name. An already-running R6 also
// rereads the same files from disk. Pack both forms with identical contents.
// The checkout stores feature modules separately. An installed app has
// exactly the 30 combined files expected by an R6–R10 receiver.
const modules = {
  'composer-controls.js': ['usage-calendar.js','quota.js','model-usage.js','locate.js'],
  'composer-controls.css': ['usage-calendar.css','model-usage.css','locate.css'],
  'dock-views.js': ['view-tuning.js','pet-gallery.js'],
  'dock.css': ['dock-tuning.css','pet-gallery.css','quota.css'],
  'theme-styles.css': ['typography.css','surface-polish.css'],
};
const extra = Object.values(modules).flat();
const present = extra.filter(name=>fs.existsSync(new URL(name,import.meta.url)));
if (present.length && present.length!==extra.length)
  throw Error('Missing renderer module: '+extra.filter(name=>!present.includes(name)).join(', '));
const separate = present.length>0;
export const UI_SOURCE_FILES = Object.freeze([...UI_PARTS,...present]);
export const BASE_VERSION = JSON.parse(fs.readFileSync(new URL('../../package.json',import.meta.url),'utf8')).version;
export const UPDATE_ACCESS = crypto.randomBytes(24).toString('hex');
export const UI_INSTANCE=crypto.createHash('sha256').update(UPDATE_ACCESS).digest('hex').slice(0,16);
const cache = new Map();
let lastTemplate;

function readPart(name) {
  const url = new URL(name, import.meta.url);
  const stat = fs.statSync(url);
  const stamp = stat.mtimeMs + '/' + stat.size;
  if (cache.get(name)?.stamp !== stamp) {
    cache.set(name, { stamp, source: fs.readFileSync(url, 'utf8') });
    lastTemplate = null;
  }
  return cache.get(name).source;
}

function bundledPart(name) {
  const files = separate && modules[name];
  const source=files ? [name,...files].map(readPart).join(name.endsWith('.js')?'\n;\n':'\n') : readPart(name);
  // The publisher and the launcher must both reject truncated checkouts.
  // A real R6 rollback has no reference to the calendar in runtime-entry.
  if((name==='composer-controls.js' && (!source.includes('function mountTokenCalendar(') || !source.includes('function calendarSettings(')) ||
      name==='composer-controls.css' && !source.includes('#codex-prism-heatmap')) &&
      readPart('runtime-entry.js').includes('mountTokenCalendar'))throw Error('Incomplete calendar sources');
  if (name==='dock-views.js' && readPart('runtime-entry.js').includes('createViewTuning(') &&
      (!source.includes('function createViewTuning(') || !source.includes('function petGallery(')))
    throw Error('Incomplete Dock sources');
  if (name==='composer-controls.js' && readPart('runtime-entry.js').includes('createViewTuning(') &&
      !source.includes('function mountQuotaPace('))throw Error('Incomplete quota sources');
  if (name==='composer-controls.js' && source.includes('typeof createModelUsage') &&
      (!source.includes('function createModelUsage(') || (separate && !readPart('model-usage.css').includes('.cp-model-line'))))
    throw Error('Incomplete model usage sources');
  if ((name==='composer-controls.js' && !source.includes('function mountLocate(') ||
       name==='composer-controls.css' && !source.includes('#codex-prism-locate')) &&
      readPart('runtime-entry.js').includes('typeof mountLocate'))throw Error('Incomplete locator sources');
  return source;
}

// Package only the listed UI sources. Binary assets stay outside the script.
export function readUpdateFiles() {
  return Object.fromEntries(UI_PARTS.map(name => [name,bundledPart(name)]));
}

// The wrapper, target checks and host protocol always come from the installation.
export function compileRuntimeBundle(initialConfig = createDefaultConfig(), update = null) {
  if (!update) UI_SOURCE_FILES.forEach(readPart);
  if (!lastTemplate || lastTemplate.update !== update) {
    const part = update ? name => update.files[name] : bundledPart;
    // Ship only the poster to idle windows. The daemon sends the MP4 on selection.
    const jpeg = readSpectrumAsset(spectrumPoster);
    const videoPreview = jpeg ? 'data:image/jpeg;base64,' + jpeg.toString('base64') : '';
    const data = JSON.stringify({ scenes: SCENES, habitats: HABITATS, maxLibrary: MAX_LIBRARY,
      releaseProject: ACTIVE_PROJECT, spectrum: SPECTRUM, videoPreview });
    // Keep every replacement target before any UI text. CSS and script
    // comments can contain literal placeholder names.
    const body = `(() => {
      'use strict';
      const win = window, doc = document;
      let de = doc.documentElement;
      if (win.top !== win || location.protocol !== 'app:' || location.host !== '-') return;
      if (!['/index.html', '/detached-window.html'].includes(location.pathname)) return;
      if (new URLSearchParams(location.search).get('initialRoute')?.startsWith('/avatar-overlay')) return;
      const excluded = () => ['extension', 'avatar', 'pet'].includes(de?.dataset.codexWindowType);
      if (excluded()) return;
      const VERSION = '__VERSION__';
      const updateAccess = '__UPDATE_ACCESS__';
      const instance = '__UPDATE_INSTANCE__';
      if (win.__codexPrismVersion === VERSION && win.__codexPrismInstance === instance &&
          doc.getElementById('codex-prism-dock-host')) return;
      win.__codexPrismDispose?.();
      const initial = __CONFIG__;
      const UI_VERSION = ${JSON.stringify(update?.version || BASE_VERSION)};
      const STYLE_CSS = ${JSON.stringify(styles.map(part).join('\n'))};
      const DOCK_CSS = ${JSON.stringify(dock.map(part).join('\n'))};
      const catalogs = ${data};
      ${scripts.map(part).join('\n;\n')}
    })()`;
    const version = crypto.createHash('sha256').update(body).digest('hex').slice(0, 12);
    // Parse before disposing any live renderer. Never run UI code in Node.
    new Script(body);
    lastTemplate = {update,version,body:body.replace('__VERSION__',version)
      .replace('__UPDATE_ACCESS__',UPDATE_ACCESS).replace('__UPDATE_INSTANCE__',UI_INSTANCE)};
  }
  const cfg = JSON.stringify(normalizeConfig(initialConfig));
  // Polls normally see the same settings and version. Keep a single compiled
  // string until either changes, instead of copying the whole UI every tick.
  if (lastTemplate.config !== cfg) {
    lastTemplate.config = cfg;
    lastTemplate.script = lastTemplate.body.replace('__CONFIG__', () => cfg);
  }
  return { version: lastTemplate.version, script: lastTemplate.script };
}
