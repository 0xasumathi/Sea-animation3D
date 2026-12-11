/* Inventory: coins, keys, special items (map, crystals, gems). */
export class Inventory {
  constructor(levelCoinsTotal = 5) {
    this.levelCoins = 0;
    this.levelCoinsTotal = levelCoinsTotal;
    this.keys = new Set();       // 'key1' | 'key2' | 'key3' | 'finalKey'
    this.items = new Set();      // 'ancientMap', 'crystal1'... 'gemPink', 'healingFruit' (counted separately)
    this.crystals = 0;
    this.fruits = 0;
  }
  reset(levelCoinsTotal) {
    this.levelCoins = 0;
    this.levelCoinsTotal = levelCoinsTotal;
    this.keys.clear();
    this.items.clear();
    this.crystals = 0;
    this.fruits = 0;
  }
  addCoin() { this.levelCoins++; }
  addKey(id) { this.keys.add(id); }
  hasKey(id) { return this.keys.has(id); }
  addItem(id) { this.items.add(id); }
  hasItem(id) { return this.items.has(id); }
  addCrystal() { this.crystals++; }
  addFruit() { this.fruits++; }
  useFruit() { if (this.fruits > 0) { this.fruits--; return true; } return false; }

  /** HUD chips */
  chips() {
    const out = [];
    out.push({ icon: '🪙', label: `${this.levelCoins}/${this.levelCoinsTotal}` });
    for (const k of this.keys) out.push({ icon: '🔑', label: keyLabel(k) });
    if (this.items.has('ancientMap')) out.push({ icon: '🗺️', label: 'Ancient Map' });
    if (this.crystals > 0) out.push({ icon: '💎', label: `Crystals ${this.crystals}/3` });
    for (const g of ['gemPink', 'gemBlue', 'gemGreen']) if (this.items.has(g)) out.push({ icon: '💠', label: g.replace('gem', '') + ' Gem' });
    if (this.fruits > 0) out.push({ icon: '🍎', label: `×${this.fruits} (Q)` });
    return out;
  }
}

export function keyLabel(id) {
  return { key1: 'Forest Key', key2: 'Cave Key', key3: 'Temple Key', finalKey: 'Final Key' }[id] || id;
}
