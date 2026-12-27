// The three career slots, saved apart from quick play so neither can disturb the
// other. No screen code; the browser's storage is passed in.

export const CAREER_KEY = 'golden-generation-career';
export const CAREER_VERSION = 1;
export const SLOTS = 3;

export const emptyCareers = () => ({ v: CAREER_VERSION, slots: Array(SLOTS).fill(null) });

/** Bring an older save up to date. A newer or unreadable one gives null. */
export function migrateCareers(data) {
  if (!data || data.v !== CAREER_VERSION || !Array.isArray(data.slots)) return null;
  return data;
}

export function loadCareers(storage) {
  try {
    const text = storage.getItem(CAREER_KEY);
    if (!text) return emptyCareers();
    const save = migrateCareers(JSON.parse(text));
    if (save) return save;
    // Keep what we can't read, rather than writing over it.
    storage.setItem(`${CAREER_KEY}-unread`, text);
  } catch { /* no storage, or a damaged save */ }
  return emptyCareers();
}

/** False if the phone wouldn't take it; the game plays on. */
export function writeCareers(storage, save) {
  try {
    storage.setItem(CAREER_KEY, JSON.stringify(save));
    return true;
  } catch { return false; }
}
