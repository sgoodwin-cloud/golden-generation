// The three career slots, saved apart from quick play so neither can disturb the
// other. No screen code; the browser's storage is passed in.

import { recordFromOld, unlock } from './career-record.js';
import { CONTEXT } from './career.js';

export const CAREER_KEY = 'golden-generation-career';
export const CAREER_VERSION = 4;
export const SLOTS = 3;

export const emptyCareers = () => ({ v: CAREER_VERSION, slots: Array(SLOTS).fill(null) });

/** Bring an older save up to date. A newer or unreadable one gives null. */
export function migrateCareers(data) {
  if (!data || data.v > CAREER_VERSION || !Array.isArray(data.slots)) return null;
  if (data.v === 1) {
    // Version 1 (app version 7) had no training or upgrades. Everyone was on the
    // wage for his rating, and this season's games are counted from the fixtures played.
    for (const c of data.slots) {
      if (!c) continue;
      const played = c.phase === 'season' ? c.league.round : 0;
      for (const p of c.squad) Object.assign(p, { signedAt: p.rating, seasonApps: Math.min(p.apps, played) });
      Object.assign(c, { upgrades: { ground: 0, scouting: 0, stadium: 0 }, focus: [], trained: [] });
    }
    data = { ...data, v: 2 };
  }
  if (data.v === 2) {
    // Version 2 (app version 8) had no perks.
    for (const c of data.slots) if (c) Object.assign(c, { perks: [], perkOffer: null, perkSeason: 0, loan: null });
    data = { ...data, v: 3 };
  }
  if (data.v === 3) {
    // Version 3 (app version 9) kept no figures. Start from what it still knows.
    for (const c of data.slots) {
      if (!c) continue;
      Object.assign(c, { record: recordFromOld(c), awards: {}, news: [] });
      unlock(c, CONTEXT);
      c.news = [];
    }
    data = { ...data, v: 4 };
  }
  return data.v === CAREER_VERSION ? data : null;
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
