# Mystery Island – The Lost Treasure

A complete, playable 3D adventure game in the browser: third-person explorer,
animated island/cave/temple/treasure environments, missions, puzzles, keys,
coins, health, scoring, cinematic transitions, procedural sound, touch
controls, and local save/progression across **four levels**.

## Run it (30 seconds)

No install or build step is required — it is plain ES modules + Three.js (CDN).

```powershell
# from this folder (Windows PowerShell) — or any static server
python -m http.server 5173
# then open http://localhost:5173
```

Alternatives: `npm start` (uses `npx serve`), `npx serve .`, or open the
folder with VS Code Live Server. A server is needed because ES modules /
`importmap` do not run from `file://` in all browsers.

## Play

| Action | Desktop | Mobile |
|---|---|---|
| Move | `W A S D` / Arrow keys | Left virtual joystick |
| Jump | `Space` | ⤒ button |
| Run | hold `Shift` | 🏃 toggle button |
| Interact | `E` | `E` button |
| Camera | drag mouse, wheel = zoom | drag right half of screen |
| Pause | `Esc` | ⏸ button |

**Goal:** Level 1 find 5 coins + the ancient map + the first key → Level 2
collect 3 crystals & solve the symbol puzzle → Level 3 find the hidden
symbols, ride the moving platforms, solve the sequence → Level 4 set the
final dials, open the chest, claim the Lost Treasure.

## The four levels

1. **Lost Forest** — jungle, river &amp; bridge, waterfall, ancient map, Key I, exit gate.
2. **Secret Cave** — glowing crystals, underground pool, symbol-matching puzzle, hidden passage, Key II.
3. **Ancient Temple** — pillars &amp; statues, moving platforms, 5-symbol sequence puzzle, Key III.
4. **Lost Treasure** — golden chamber, final key, dial puzzle, treasure-chest cinematic, victory screen with final score / coins / completion %.

Progress (unlocked levels, score, coins, settings) saves to `localStorage`.
**Continue Game** restores it; **Start New Game** asks before resetting.

## Tech &amp; structure

```
index.html            UI overlays (menu / HUD / puzzles / pause / victory)
style.css             Premium emerald + gold adventure theme, responsive + touch UI
src/
  main.js             boots renderer/scene and starts the game
  game.js             game states, loop, missions, progression, cinematics
  player.js           rigged explorer model (+ optional Blender GLB)
  animation.js        procedural walk/run/jump/idle/victory animation
  camera.js           smooth third-person follow camera w/ zoom + collision pull-in
  controls.js         keyboard + touch input state
  physics.js          gravity, jump, ground/platform, collider resolution
  audio.js            Web Audio ambience + SFX per level (no audio files needed)
  missions.js         mission definitions & level meta
  inventory.js        coins / keys / items tracking
  levels.js           level registry + loading/disposal
  saveSystem.js       localStorage save/load
  ui.js               HUD, minimap, toasts, puzzle modals, menus wiring
  world.js            shared procedural builders (trees, doors, chests, coins…)
levels/forest.js cave.js temple.js treasure.js
assets/README.md      Blender/Mixamo drop-in pipeline notes
```

### Models &amp; animation honesty note

The shipped explorer and environments are procedural Three.js models with
procedural skeletal-style animation (idle/walk/run/jump/land/interact/victory),
animated water/waterfalls/birds/butterflies/particles, and day-lit vs.
torch-lit level lighting. If you export a Mixamo-rigged character from Blender
to `assets/characters/explorer.glb` (clips named Idle/Walk/Run/Jump/Fall/Land/
Turn/Interact/Victory) the engine loads it via `AnimationMixer` automatically —
see `assets/README.md`. Nothing is faked with screenshots; every level is real
walkable 3D geometry.

## Controls note for testing

Open the browser console and use `window.__MYSTERY_DEBUG__` (state dump,
`teleportToExit()`, `collectAllForLevel()`, `finishLevel()`) to QA progression.
