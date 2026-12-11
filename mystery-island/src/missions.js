/* Level metadata + mission scripts (text + progress). */
export const LEVELS = [
  {
    id: 1, name: 'Lost Forest', short: 'Level 1 · Lost Forest',
    ambience: 'forest',
    missions: [
      '🌴 Explore the Lost Forest — follow the path north!',
      '🪙 Collect the 5 hidden coins',
      '🗺️ Find the Ancient Map (interact at the stone table)',
      '🔑 Discover the First Mysterious Key',
      '🚪 Unlock the forest exit gate with your key',
    ],
  },
  {
    id: 2, name: 'Secret Cave', short: 'Level 2 · Secret Cave',
    ambience: 'cave',
    missions: [
      '🕳️ Enter the Secret Cave',
      '💎 Find the 3 crystal pieces',
      '🔮 Solve the symbol-matching puzzle',
      '🔑 Discover the Second Key',
      '🚪 Open the cave exit door',
    ],
  },
  {
    id: 3, name: 'Ancient Temple', short: 'Level 3 · Ancient Temple',
    ambience: 'temple',
    missions: [
      '🏛️ Explore the Ancient Temple',
      '👁️ Find the hidden symbols & solve the sequence puzzle',
      '🛗 Ride the moving platforms to the upper sanctum',
      '🔑 Claim the Third Key',
      '🚪 Unlock the ancient door to the final chamber',
    ],
  },
  {
    id: 4, name: 'Lost Treasure', short: 'Level 4 · Lost Treasure',
    ambience: 'treasure',
    missions: [
      '👑 Enter the final treasure chamber',
      '🔑 Find the Final Key',
      '🌞☾⭐ Set the three sacred dials (solve the final puzzle)',
      '🧰 Unlock the treasure chest',
      '🏆 Discover the Lost Treasure!',
    ],
  },
];

export const PUZZLE_SYMBOLS = {
  sun: { id: 'sun', icon: '☀️', label: 'SUN' },
  moon: { id: 'moon', icon: '🌙', label: 'MOON' },
  star: { id: 'star', icon: '⭐', label: 'STAR' },
  wave: { id: 'wave', icon: '🌊', label: 'WAVE' },
  eye: { id: 'eye', icon: '👁️', label: 'EYE' },
  snake: { id: 'snake', icon: '🐍', label: 'SNAKE' },
  bird: { id: 'bird', icon: '🦅', label: 'BIRD' },
  key: { id: 'key', icon: '🗝️', label: 'KEY' },
  lotus: { id: 'lotus', icon: '🪷', label: 'LOTUS' },
};

export const CAVE_PUZZLE = {
  title: '🔮 Symbol-Matching Puzzle',
  clue: 'The cave carving reads:\n“First the SUN rises 🌅, then the MOON rests 🌙,\nthen the STAR ⭐ guides, and at last the WAVE 🌊 flows.”\nTouch the rune stones in that order.',
  symbols: ['sun', 'moon', 'star', 'wave'],
  solution: ['sun', 'moon', 'star', 'wave'],
};

export const TEMPLE_PUZZLE = {
  title: '🏛️ Sequence Puzzle',
  clue: 'The temple inscription reads:\n“First the EYE 👁️ sees, the SUN ☀️ warms,\nthe SNAKE 🐍 guards, the BIRD 🦅 flies,\nand the MOON 🌙 watches over all.”',
  symbols: ['eye', 'sun', 'snake', 'bird', 'moon'],
  solution: ['eye', 'sun', 'snake', 'bird', 'moon'],
};

export const TREASURE_PUZZLE = {
  title: '🌞🌙⭐ The Three Sacred Dials',
  clue: 'The chest lock rumbles…\n“Seven suns ☀️, three moons 🌙, five stars ⭐\nshall turn the key.”\nSet the dials to 7 – 3 – 5, then press Check.',
  solution: [7, 3, 5],
  dialLabels: ['☀️ SUNS', '🌙 MOONS', '⭐ STARS'],
};
