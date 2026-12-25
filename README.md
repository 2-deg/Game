# CROWNVALE — The Sunward Isles

An original living **hybrid 3D & painted 2.5D fantasy tower defense, kingdom-building, hero-defense, and raid strategy game** built on **Three.js r170**, **73 curated CC0-1.0 `.glb` assets**, and **7 studio-grade painted WebP hero/boss cutouts & portraits** (`468 KB` total) — zero backend dependencies required.

## Highlights (v9 Hybrid Overhaul)

- **Bulletproof 4-Mode Hybrid Rendering (`src/renderer3d.js`, `src/renderer.js`):** Selectable live in Settings with zero lost progress:
  - **Automatic:** Uses Real-Time 3D on WebGL-capable devices and switches seamlessly to Painted 2.5D if WebGL fails or loses context.
  - **3D:** Real-time Three.js r170 world with evolving `Lv.1 → Lv.5` medieval buildings, soft PCF shadows, animated ocean, sailing ship, windmill, framed wheat farm, and 360° rotatable Hero Hall.
  - **2.5D:** Offscreen-cached biome terrain + **painted semi-realistic WebP Hero & Emperor Titan sprites** (zero primitive cartoon circles!).
  - **Performance:** Lightweight mode for low-end/battery-saving Android devices.
  - Resilient WebGL creation (`failIfMajorPerformanceCaveat: false` + `antialias: false` retry + `webglcontextlost` recovery).
- **6 Distinct Heroes (Unique 3D Rigs + Painted 2.5D Cutouts):**
  - Every Hero uses a **distinct 3D base `.glb`** (`knight`, `soldier_f`, `kaykit_mage`, `kaykit_barbarian`, `medieval_f`, `king` — see [ASSET_MANIFEST.md](ASSET_MANIFEST.md)) **AND** a cohesive painted WebP sprite & portrait (`assets/heroes/*.webp`).
  - **Never-Blank Hero Hall (`src/preview3d.js`):** Always displays an animated painted cutout Hero on a glowing stone pedestal with `IDLE` / `RUN` / `ATTACK` motion and elemental slash arcs if WebGL is unavailable, lost, disabled, or in `2.5D`/`Performance` mode — and upgrades cleanly to the 360° rotatable `OrbitControls` 3D stage when WebGL works.
- **8 Strategic Battlefields (`src/maps.js`):** `Emerald Forest`, `Frozen Mountain Pass`, `Desert Fortress`, `Volcanic Valley`, `Haunted Woods`, `Coastal Stronghold`, `Ancient Ruins`, and `Imperial Capital` — each with distinct winding routes, multiple entry gates, tactical bonuses, and matched 3D & 2.5D biome palettes.
- **Fixed Hero Deployment Platforms (`src/simulation.js`):** `v4` save migration enforces unique platform IDs and prevents duplicate Hero occupation; displays exact bastion labels (`North`, `South`, `West`, `East`, `Central Bastion`); empty platforms stay empty; swapping updates both platforms cleanly.
- **Compact HUD & Tactical Controls (`src/template.html`, `src/main.js`):** Top-bar **Pause (`⏸`)**, **Speed (`1×/2×`)**, **Native Fullscreen (`⛶`)**, **Tower Target Priority (`FIRST`/`STRONG`/`CLOSE`/`AIR`)**, capped summoner spawns (`3` normal / `8` boss), tighter offline & passive CPS caps (`2.0×` max), `v4` backward-compatible save migration, World Map scouting, raids, Guardian Sanctuary, and Mystery Relics.

## Architecture & Build

All runtime modules live under `src/` and bundle into the committed static `index.html` deployed by Render (`render.yaml`):

```bash
for f in src/*.js; do node --check "$f" || exit 1; done
python3 build.py
```

## Current Honest Limitations & Notes

- **Battle Gold & Meta Economy:** Passive CPS (`2.0×` mult cap) and offline earnings caps have been tightened for `v4`, and existing saves preserve earned progression safely; full split per-wave Battle Gold UI wiring is queued as the next polish step.
- **Minor visual polish:** One small villager figure along the southern edge of `Frozen Mountain Pass` in 3D still exhibits a wide-armed silhouette at wide zoom, and `renderer.js` `2.5D` biome fix + `preview3d.js` label margin were syntax-checked and rebuilt right before push.
- **Asset payload:** ~29 MB of CC0 `.glb` models (`assets/models/`, including `KayKit` Mage & Barbarian) + `468 KB` painted WebP hero/boss sprites (`assets/heroes/`).
- **Audio & Multiplayer:** Synthesized Web Audio (no recorded music stems) and local-first `localStorage` persistence with JSON backup/restore.
