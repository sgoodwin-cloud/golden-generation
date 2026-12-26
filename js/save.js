// The saved game: last setup, the run in progress and past runs. No screen code; the
// browser's storage is passed in. Saves are upgraded in migrate(), never wiped.

import { finishRun } from './history.js';

export const SAVE_KEY = 'golden-generation';
export const SAVE_VERSION = 2;

export const emptySave = () => ({
  v: SAVE_VERSION,
  setup: { formation: '4-3-3', style: 'balanced', mode: 'classic' },
  run: null,
  history: [],
});

/** Bring an older save up to date. A newer or unreadable one gives null. */
export function migrate(data) {
  if (!data || typeof data !== 'object' || data.v > SAVE_VERSION || !data.setup) return null;
  if (data.v === 1) {
    // Version 1 (the prototype) had no history. A finished run starts it.
    data = { ...data, v: 2, history: [] };
    if (data.run?.done) {
      data.run = { ...data.run, done: false };
      finishRun(data);
    }
  }
  return data;
}

export function loadSave(storage) {
  try {
    const text = storage.getItem(SAVE_KEY);
    if (!text) return emptySave();
    const save = migrate(JSON.parse(text));
    if (save) return save;
    // Keep what we can't read, rather than writing over it.
    storage.setItem(`${SAVE_KEY}-unread`, text);
  } catch { /* no storage, or a damaged save */ }
  return emptySave();
}

/** False if the phone wouldn't take it; the game plays on. */
export function writeSave(storage, save) {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch { return false; }
}
