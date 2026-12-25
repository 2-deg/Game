# CROWNVALE — The Sunward Isles

An original living **hybrid 3D & painted 2.5D fantasy tower defense, kingdom-building, hero-defense, and raid strategy game** built on **Three.js r170**, **73 curated CC0-1.0 `.glb` assets**, and **7 studio-grade painted WebP hero/boss cutouts & portraits** (`~420 KB` total) — zero backend dependencies required.

## Highlights (v11 — Adaptive Edge-to-Edge Immersive Fullscreen Landscape Battlefield)

- **True Separate Adaptive Battlefield (`src/adaptiveField.js`):** Pressing `⛶` enters a dedicated edge-to-edge landscape tower-defense battlefield (never stretching, cropping, or zooming the Normal Mode island) across `4:3`, `16:9`, `16:10`, `18:9`, `19.5:9`, `20:9`, and `21:9`:
  - Recalculates grid dimensions (`16×12`, `18×10`, `19×12`, `20×10`, `22×10`, `23×10`), zero ocean tiles, biome-matched cliff/forest borders, multi-bend switchback roads, crimson entrance portals, right-center Keep citadel, Guardian pedestals, Keep-clear chokepoint Hero Platforms, and curated corner build pads.
  - Both **3D (`src/renderer3d.js`)** and **2.5D (`src/renderer.js`)** renderers support full edge-to-edge terrain with zero ocean or blank margins.
- **Redesigned Thumb-Friendly Landscape HUD (`src/template.html`, `src/ui.css`, `src/main.js`):**
  - Safe-area inset support (`env(safe-area-inset-*)`), top-left compact resources, top-center live wave/enemy/dimension pill (`#immTopCenter`), top-right pause/speed/settings/exit (`⤢`).
  - Bottom-left collapsible tower drawer (`#btnImmBuildToggle`, auto-collapses when a wave starts or a tower is selected on narrow phones), bottom-right launch/ability pod (`#immActionPod`: `DEFEND ▸` / `SKILL` / `METEOR` / `RAGE`), unobstructed center battlefield, and floating contextual `#selBar`.
- **Shared State & Bugfixes (`src/simulation.js`, `src/renderer3d.js`, `src/main.js`):**
  - Seamless Normal ↔ Immersive round-trip preserving gold, wave, new/upgraded towers, hero assignments, and tower `targetMode` (also fixed pre-existing `targetMode` drop in `makeBuildingEntity` and `sanitizeHomeBuildings`).
  - Guarded `fullscreenchange` against webview/OS bounce so Immersive Mode stays active until explicitly exited via `⤢`.
  - Clamped 3D `wall` mesh horizontal extent to `~1.04` tiles so walls never spill over adjacent roads, cleared Keep courtyard footprint for `buildPads`/`heroAnchors`, and nudged villagers onto an outer courtyard patrol ring.

## Highlights (v10 Polish & Bugfix Pass)

- **Bulletproof 4-Mode Hybrid Rendering (`src/renderer3d.js`, `src/renderer.js`):** Selectable live in Settings with zero lost progress and an **honest `Active Renderer` status badge** (`Real-Time 3D` / `Painted 2.5D` / `Painted 2.5D (WebGL Unavailable)` / `Performance 2.5D`):
  - **Automatic:** Uses Real-Time 3D on WebGL-capable devices and falls back seamlessly to Painted 2.5D if WebGL fails or loses context.
  - **3D:** Real-time Three.js r170 world with SecondAge stone castle `Keep` (`keep_4.glb` / `keep_5.glb` with fluttering royal banner), `Cannon` (`b.angle` tracking turret, bright gunmetal + brass muzzle ring & recoil), `Archer` towers, stone `Walls`, raised tilled-earth golden `Farm`, **matte unified biome-tinted foliage (`env/tree_1.glb`)**, **quaternion-solved humanoid arm poses (eliminating villager/hero T-poses)**, **working 3D floating damage/gold/crit popups, pooled 3D particles, Tempest lightning bolts, and spell shockwave rings**, reliable stationary 3D click/tap handling (no `420ms` frame cutoff), and visible cyan Raid deployment rim (`raid_prep`/`raid_active`).
  - **2.5D:** Offscreen-cached biome terrain + **painted semi-realistic WebP Hero & Emperor Titan sprites** + softened A* path guides.
  - **Performance:** Lightweight mode for low-end/battery-saving Android devices.
- **Cohesive Hero Hall (`src/preview3d.js`):** Defaults to the studio-painted animated Hero cutout showcase (matching the Hero cards with zero mannequin whiplash) with `IDLE` / `RUN` / `ATTACK` elemental arcs; players who choose `3D` mode can spin the 360° `OrbitControls` rig.
- **Real Tactical Systems (`src/simulation.js`, `src/main.js`):**
  - **Real 4-Mode Tower Targeting:** `FIRST` (closest to objective Keep), `STRONG` (highest HP), `CLOSE` (nearest to tower), and `AIR` (prioritizes flying units).
  - **Pre-Wave Enemy Preview Strip (`#wavePreview`):** Cached `peekNextWave()` shows exact upcoming wave theme, enemy counts, and `BOSS`/`FLY`/`HEAL`/`SHIELD` chips before pressing `DEFEND ▸`.
  - **Real Battlefield Realm Bonuses:** All 8 realms now apply real gameplay bonuses (`Frozen Pass` −15% enemy speed, `Desert` +20% gold bounty, `Volcanic` +20% siege/cannon dmg, `Haunted` +25% magic dmg, `Coastal` +20% archer range, `Ancient Ruins` −18% skill cooldown, `Imperial Capital` +35% rewards & +15% dmg).
  - **Keyed DOM Stability:** `#buildCards`, `#raidCards`, `#heroSkillStrip`, and `#wavePreview` update classes/text in place instead of rebuilding DOM every 140ms — eliminating dropped clicks in both 3D and 2.5D.
  - **Pause, Boss Phases, Stuck-Enemy Failsafe & Coaching:** `tick()` now genuinely pauses; Emperor Titan transitions cleanly through Phases 1→2→3; stalled enemies nudge forward after 2.2s; Raid defeats and 1-star raids show tactical `coachTips`; Raid 1 (`Sunmeadow Bay — Oakwatch Camp`) properly uses lush `meadow` terrain instead of inheriting Home Realm snow.
- **6 Distinct Heroes & 8 Strategic Battlefields:** Every Hero uses a unique 3D base `.glb` + cohesive painted WebP sprite & portrait (`assets/heroes/*.webp`); `v4` save migration preserves unique Hero platform assignments (`North`/`South`/`West`/`East`/`Central Bastion`).

## Architecture & Build

All runtime modules live under `src/` and bundle into the committed static `index.html` deployed by Render (`render.yaml`):

```bash
for f in src/*.js; do node --check "$f" || exit 1; done
python3 build.py
```

## Current Honest Limitations & Notes

- **Economy Split:** Passive CPS (`2.0×` mult cap) and offline earnings caps are tightened for `v4`, and existing saves preserve earned progression safely; separating per-wave Battle Gold UI from meta Kingdom Gold remains a future design pass.
- **Guardian Art Cohesion:** Heroes & Emperor Titan use studio-painted WebP cutouts (`420 KB`); Guardian Sanctuary icons remain procedural canvas/SVG illustrations.
- **Asset payload:** `28.21 MB` of CC0 `.glb` models (`assets/models/`, including `KayKit` Mage & Barbarian) + `0.42 MB` painted WebP hero/boss sprites (`assets/heroes/`). All 73 static asset references verified (0 missing).
- **Audio & Multiplayer:** Synthesized Web Audio (no recorded music stems) and local-first `localStorage` persistence with JSON backup/restore.
