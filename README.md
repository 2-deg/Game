# CROWNVALE — The Sunward Isles

An original living **real-time 3D fantasy kingdom-building, hero-defense, exploration, and raid strategy game** powered by **Three.js r170** and **71 curated CC0-1.0 `.glb` assets** (with automatic Canvas 2D fallback when WebGL is unavailable) — zero backend dependencies required.

## Highlights

- **Real-Time 3D World Engine (`src/renderer3d.js`, `src/models3d.js`):** Sculpted organic 3D island with coral shallows, sandy beaches, stratified rocky cliffs, raised cobblestone roads, animated sunlit ocean, soft PCF shadows, evolving `Lv.1 → Lv.5` medieval buildings (`Keep`, `Archer Tower`, `Cannon`, `Barracks`, `Arcane Spire`, `Academy`, `Shrine`, `Gold Mine`, `Stone Wall`), Hero Bastion Platforms, Windmill, framed golden Wheat Farm, Docks, open-water sailing Merchant Ship, moored Fishing Boat, trees, rocks, torches, and a crisp 2D projection overlay for sharp HP bars, range rings, build footprints, raid rims, and floating combat numbers.
- **CC0-1.0 Rigged & Animated Characters (`assets/models/`, [ASSET_MANIFEST.md](ASSET_MANIFEST.md)):** Real 3D models for all **6 Heroes** (`Commander`, `Flame Valkyrie`, `Frost Archmage`, `Storm Titan`, `Phoenix Queen`, `Dragonlord`), soldiers (`Knight`, `Archer`, `Golem`, `Pyromage`), active citizens, animated enemies/bosses (`Spider`, `Dragon`, `Warlord`, `Emperor Titan` beast), and animated Guardians (`Fox`, `Wolf`, `Stag`, `Cobra`, `Bird`, `Dragon`, `Horse/Unicorn`), plus attached CC0 weapons (`Sword_Golden`, `Sword_Big`, `Axe_Double`, `Hammer_Double`, `Bow_Wooden`, `Shield_Heater`, `Spear`).
- **360° Rotatable 3D Hero Hall (`src/preview3d.js`):** Shared single-context Three.js `OrbitControls` showcase inside Royal Hero Hall — drag/touch to rotate any Hero 360°, preview `IDLE`, `RUN`, and `ATTACK` animations, and inspect live weapons, wings, armor skins, skill trees, and Hero Quests.
- **Hero Deployment Tiles (`src/simulation.js`, `src/main.js`):** Construct and upgrade circular carved stone bastion platforms (`Lv.1 → Lv.3`, `+8% / +20% / +36% HP` and `+5% / +14% / +26% DMG` auras). Drag-and-drop on desktop or tap-to-move on mobile; field multiple Heroes simultaneously with independent skill cooldowns and guard-perimeter return AI.
- **Branching Tower Defense & Economy Balance (`src/maps.js`, `src/simulation.js`):** 11 constructible structures with Lv.3 specializations, Research Academy tech tree, smoothed Wave 1 → Wave 2 ramp, capped offline earnings (2h max, unboosted base income), and balanced Relic payouts.
- **Illustrated World Map & Distinct Fortresses (`src/main.js`, `src/maps.js`):** Canvas-rendered Sunward Isles archipelago with compass rose, dashed sea routes, clickable Sea Treasure chests, organic Scout minimaps with red tower coverage rings and legend, and 5 distinct raidable fortresses including the 3-phase `Emperor Titan` boss (`⚠ DODGE!` telegraphs, Frost/Stun interrupts, `EXPOSED! (+45% DMG)`).
- **Guardian Sanctuary & Mystery Relics (`src/sprites.js`, `src/main.js`):** 12 Guardians across 6 rarity tiers (`common` → `prismatic`) living in biome habitats where they roam and rest (`zZ`). Cracking Mystery Relics displays a progressive animated chest opening with exact-once reward persistence and safe dismissal.
- **Mobile-First Controls & Audio (`src/ui.css`, `src/audio.js`):** Responsive full-island framing across desktop (`1280×720`) and mobile portrait (`390×844` with exact FOV distance calculation and live aspect sync), pinch-to-zoom, pan, accessibility settings, JSON backup/restore, and synthesized Web Audio with independent SFX, music, and ocean ambience sliders.

## Architecture & Build

All runtime modules live under `src/` and bundle cleanly into the committed static `index.html` deployed by Render (`render.yaml`). Three.js r170 and its addons (`GLTFLoader`, `OrbitControls`, `SkeletonUtils`, `BufferGeometryUtils`) are vendored locally under `vendor/`.

```bash
for f in src/*.js; do node --check "$f" || exit 1; done
python3 build.py
```

### Key Modules

- `src/models3d.js` — CC0 `.glb` loader/cache, `Box3` auto-normalization, dot-sanitized bone lookup, world-synced weapon attachment, `AnimationMixer` clip playback, procedural humanoid bone animation, and hero recipes.
- `src/renderer3d.js` — Real-time Three.js r170 world engine + transparent 2D HUD projection overlay (falls back gracefully to `src/renderer.js` Canvas 2D if WebGL is unavailable).
- `src/preview3d.js` — Shared `OrbitControls` 360° rotatable 3D Hero Hall preview stage.
- `src/maps.js`, `src/lore.js`, `src/simulation.js`, `src/renderer.js`, `src/sprites.js`, `src/audio.js`, `src/main.js` — Decoupled simulation (`v3` save compatibility), 2D fallback renderer, portraits, synthesized audio, and responsive UI.
- `ASSET_MANIFEST.md` — Complete license manifest for all 71 CC0-1.0 `.glb` models and vendored libraries.

## Current Limitations & Honest Notes

- **Hero & Guardian rig reuse:** All 6 Heroes use distinct combinations of Quaternius rigged bases (`KnightCharacter`, `Soldier_F`, `Witch`, `Medieval_F`, `King`), attached CC0 weapons, custom wings, armor tints, and emissive auras rather than 6 separate bespoke sculpts. Several Guardians share animated animal/creature bases (`bird.glb` for Scout Owl & Sun Phoenix, `wolf.glb` for Storm Wolf & Crown Lion) alongside procedural Coin Slime & Amber Golem crystal meshes.
- **Asset payload:** ~22 MB of binary `.glb` files served statically alongside `index.html` (loaded in staged non-blocking batches so gameplay starts immediately).
- **Audio & Multiplayer:** Synthesized Web Audio (no recorded orchestral stems) and local-first persistence via `localStorage` with JSON backup/restore (no online multiplayer backend).
