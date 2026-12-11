/* Level registry: builds a level group on demand, disposes the previous. */
import { buildForest } from '../levels/forest.js';
import { buildCave } from '../levels/cave.js';
import { buildTemple } from '../levels/temple.js';
import { buildTreasure } from '../levels/treasure.js';
import { disposeGroup } from './world.js';

const BUILDERS = { 1: buildForest, 2: buildCave, 3: buildTemple, 4: buildTreasure };

export function buildLevel(id, api) {
  const builder = BUILDERS[id];
  if (!builder) throw new Error(`Unknown level ${id}`);
  return builder(api);
}

export function disposeLevel(level) {
  if (level?.group) disposeGroup(level.group);
}
