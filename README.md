# CROWNVALE — The Sunward Isles

An original living 2.5D fantasy kingdom-building, hero-defense, exploration, and raid strategy game built with vanilla HTML5 Canvas, modular JavaScript, and Web Audio — zero external frameworks or backend dependencies required.

## Highlights

- **Living Organic Kingdom (`src/renderer.js`):** Offscreen-cached curved archipelago island with coral reefs, golden sandy beach rim, stratified cliffs, animated southern waterfall, meadow stream with arched timber footbridge, golden wheat farm with spinning windmill, Sunstone Ruin, sailing merchant caravel, moored fishing boat, varied trees, chimney smoke, drifting clouds, butterflies, birds, dynamic day/night & weather cycles.
- **Hero Deployment Tiles (`src/simulation.js`, `src/main.js`):** Construct and upgrade circular carved stone bastion platforms (`Lv.1 → Lv.3`, `+8% / +20% / +36% HP` and `+5% / +14% / +26% DMG` auras). Drag-and-drop on desktop or tap-to-move on mobile; station any unlocked Hero from your roster; field multiple Heroes simultaneously with independent skill cooldowns and guard-perimeter return AI.
- **Hero Progression & Skill Trees (`src/lore.js`, `src/sprites.js`):** 6 unique Heroes (`Commander`, `Flame Valkyrie`, `Frost Archmage`, `Storm Titan`, `Phoenix Queen`, `Dragonlord`), each with 2 branching skill specializations, personal quests, weapon-tier visual aura rings, and skins.
- **Branching Tower Defense & Economy Balance (`src/maps.js`, `src/simulation.js`):** 11 constructible structures (`Keep`, `Hero Platform`, `Archer Tower`, `Cannon`, `Arcane Spire`, `Healing Shrine`, `Barracks`, `Academy`, `Frost Trap`, `Gold Mine`, `Stone Wall`) with Lv.3 specializations, Research Academy tech tree, smoothed Wave 1 → Wave 2 ramp, capped offline earnings (2h max, unboosted base income), and balanced Relic payouts.
- **Illustrated World Map & Distinct Fortresses (`src/main.js`, `src/maps.js`):** Canvas-rendered Sunward Isles archipelago with compass rose, dashed sea routes, foggy islets, clickable Sea Treasure chests, organic Scout minimaps with red tower coverage rings and legend, and 5 distinct raidable fortresses (`Oakwatch Camp`, `Timber Fort`, basalt `Iron Bastion`, volcanic `Sunfire Citadel`, and the 3-phase `Emperor Titan` boss with `⚠ DODGE!` telegraphs, Frost/Stun interrupts, and `EXPOSED! (+45% DMG)` vulnerability windows).
- **Guardian Sanctuary & Illustrated Mystery Relics (`src/sprites.js`, `src/main.js`):** 12 procedural Guardians across 6 rarity tiers (`common` → `prismatic`) living in biome habitats where they roam, hop, and rest (`zZ`). Cracking Mystery Relics displays a progressive animated chest opening with exact-once reward persistence and safe dismissal.
- **Mobile-First Controls & Audio (`src/ui.css`, `src/audio.js`):** Full-island portrait framing (`390×844` shows both East and West piers cleanly), pinch-to-zoom, pan, landscape support, accessibility settings (UI scale, large text, reduced motion, color-independent markers), JSON backup/restore, and synthesized Web Audio with independent SFX, Dorian harp music, and ocean surf ambience sliders.

## Architecture & Build

All runtime modules live under `src/` and bundle cleanly into the committed static `index.html` deployed by Render (`render.yaml`):

```bash
for f in src/*.js; do node --check "$f" || exit 1; done
python3 build.py
```

### Key Modules

- `src/maps.js` — Grid layouts, buildings, Heroes, enemies, 5 raid fortresses, Guardians, waves, and Trophy Road.
- `src/lore.js` — Regions, Hero lore, branching skill trees, personal quests, habitats, tower branches, Research tree, and sea treasures.
- `src/sprites.js` — Procedural Canvas silhouettes for Heroes, Guardians, Mystery Relic chest animation, and color safety guards.
- `src/audio.js` — Synthesized Web Audio SFX, Dorian harp loop, and ocean ambience.
- `src/simulation.js` — Decoupled authoritative-style simulation, `v3` save migration, multi-hero platform AI, economy caps, boss telegraphs, and Defeat Coach.
- `src/renderer.js` — Offscreen-cached organic 2.5D terrain renderer, windmill, waterfall, boats, habitats, active citizens, and particles.
- `src/main.js`, `src/template.html`, `src/ui.css` — DOM controller, modals, illustrated World Map, Scout preview, touch/drag handlers, and responsive HUD.

## Current Limitations

- Visuals and audio are procedural Canvas 2D / Web Audio (no external raster sprite sheets or recorded music stems).
- Local-first persistence via `localStorage` with JSON backup/restore; no online multiplayer backend.
