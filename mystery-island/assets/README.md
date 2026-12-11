# Assets

This game ships with **procedurally generated** 3D models, materials, character
animation, and Web-Audio sound, so it runs anywhere with no binary downloads.

## Optional Blender / Mixamo pipeline (drop-in)

The engine attempts to load, and falls back gracefully when absent:

- `assets/characters/explorer.glb` — a rigged explorer exported from Blender
  (GLB, Y-up, ~1.8 m tall) with Mixamo clips named `Idle, Walk, Run, Jump,
  Fall, Land, Turn, Interact, Victory`. To enable it, drop the file in that
  folder and set `"glb": "explorer.glb"` in `assets/characters/manifest.json`;
  it is then played through a Three.js `AnimationMixer`. While the manifest
  value is `null` the built-in procedural explorer + procedural animation
  (`src/player.js`, `src/animation.js`) is used instead, and no request is
  made for the optional file.
- `assets/models/*.glb` — optional Blender props (trees, statues, chests).
  The procedural builders in `src/world.js` are the default.

No feature depends on these files existing; broken/missing paths never block
gameplay. To use them: export from Blender as glTF Binary (.glb) with
embedded textures, keep scale in metres, and reload the page.
