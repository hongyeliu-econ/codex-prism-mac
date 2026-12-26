/* Codex Prism R6 · Added 2026-12-26 · GPL-3.0-only
 * The project and publisher pin belong to this build. A missing pin keeps
 * the bundled interface active. See tools/README.md before making a fork. */
import {createPublicKey} from 'node:crypto';
import {readFileSync} from 'node:fs';

export const PROJECT = 'hongyeliu-econ/codex-prism-mac';
if (PROJECT !== '' && !/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9][a-z0-9_.-]{0,99}$/i.test(PROJECT)) {
  throw Error('Expected a fixed GitHub owner/repository');
}

function loadPin() {
  if (!PROJECT) return null;
  try {
    const key=createPublicKey(readFileSync(new URL('publisher.pub',import.meta.url)));
    return key.asymmetricKeyType==='ec' && key.asymmetricKeyDetails?.namedCurve==='prime256v1' ? key : null;
  } catch {
    // A missing or unreadable pin must never fall back to another publisher.
    return null;
  }
}
export const PUBLISHER = loadPin();
export const ACTIVE_PROJECT = PUBLISHER ? PROJECT : '';
