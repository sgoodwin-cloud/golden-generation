// The saved game: last setup and the run in progress. No screen code; the
// browser's storage is passed in. Saves are upgraded in migrate(), never wiped.

export const SAVE_KEY = 'golden-generation';
export const SAVE_VERSION = 1;

export const emptySave = () => ({
  v: SAVE_VERSION,
  setup: { formation: '4-3-3', style: 'balanced', mode: 'classic' },
  run: null,
});

/** Bring an older save up to date. A newer or unreadable one gives null. */
export function migrate(data) {
  if (!data || typeof data !== 'object' || data.v > SAVE_VERSION || !data.setup) return null;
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

export function writeSave(storage, save) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* play on without saving */ }
}
