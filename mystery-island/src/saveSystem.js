/* Save / load via localStorage. */
const KEY = 'mystery-island-save-v1';

export function defaultSave() {
  return {
    hasSave: false,
    unlocked: [true, false, false, false], // index 0..3
    completed: [false, false, false, false],
    currentLevel: 1,
    score: 0,
    totalCoins: 0,
    settings: { volume: 0.7, muted: false, sensitivity: 1.0, quality: 'auto', reduceMotion: false },
    stats: { playSeconds: 0 },
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    const base = defaultSave();
    return {
      ...base, ...parsed,
      unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked : base.unlocked,
      completed: Array.isArray(parsed.completed) ? parsed.completed : base.completed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      stats: { ...base.stats, ...(parsed.stats || {}) },
    };
  } catch { return defaultSave(); }
}

export function writeSave(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode */ }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
