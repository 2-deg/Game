# CROWNVALE — The Sunward Isles

A sunlit 2.5D fantasy archipelago strategy game combining base building, branching tower defense, active heroes, fortress scouting & raids, collectible Guardians, and kingdom research.

**Live site:** https://mindisles.onrender.com (auto-deploys from `main` via `render.yaml`)

## Design Pillars (Original Implementation)
Inspired by the design *principles* (not assets or clones) of:
- **Clash of Clans:** Persistent evolving kingdom, base layout repositioning (`MOVE`), Keep courtyard evolution, Academy research, meaningful upgrade paths.
- **Boom Beach:** World map territories, pre-battle scouting & fortress previews, troop-capacity loadout customization, tactical Rally Flare.
- **Kingdom Rush:** Distinct enemy roles, damage categories/resistances, multi-phase bosses with ground telegraph rings, handcrafted hero silhouettes & skills.
- **Bloons TD 6:** Branching Lv.3 tower specializations (e.g., *Longbow Marksman* vs *Gale Volley*, *Siege Mortar* vs *Sky Shrapnel*, *Glacier Spire* vs *Tempest Coil*), multiple defense modes (*Endless Tide*, *Titan Trials*, *Iron Challenge*).

## Implemented in v4 (Verified)
- **Living 2.5D Archipelago (`src/renderer.js`, `src/sprites.js`):** Animated ocean, coral shallows, cliffs, evolving Keep courtyard, glowing lanterns at dusk/night, auto-connecting stone walls, walking villagers, soaring seabirds, day/dusk/night cycle, blossom petal/rain weather, placement ghost & range rings.
- **Procedural Character & Creature Art (`src/sprites.js`):** Handcrafted vector/canvas silhouettes for all 6 Heroes (*Commander, Flame Valkyrie, Frost Archmage, Storm Titan, Phoenix Queen, Dragonlord*), all 12 Guardians (Stages I–III), and specialized enemies/bosses — plus live portrait canvases in UI halls.
- **10 Buildings & Branching Specializations (`src/maps.js`, `src/simulation.js`):** Keep, Gold Mine, Archer Tower (*Marksman / Volley*), Cannon (*Mortar / Shrapnel*), Arcane Spire (*Glacier / Tempest chain lightning*), Healing Shrine, Barracks, Academy, Frost Trap, Stone Wall.
- **Combat Depth:** Damage categories (`physical`, `pierce`, `magic`, `siege`, `fire`, `frost`), armor/shield shredding, elemental weaknesses/resistances, stun/slow/burn statuses, enemy Tide Priest healers, Necromancer summoners, flying Sky Wyrms, and multi-phase bosses (*Warlord Ironfang*, *Emperor Titan*) with crimson ground telegraph rings.
- **World Map, Scout & Raids (`src/lore.js`, `src/main.js`):** Interactive nautical archipelago map of 5 rival kingdoms, miniature fortress layout scout canvas, enemy intel & weaknesses, custom army loadout builder, Rally Flare, Hero active skills during raids, and post-battle timeline report.
- **Guardian Sanctuary:** Habitats with active battlefield synergies, 12-entry Codex, Stage I→III duplicate Evolution, 3→1 rarity Fusion, and timed Expeditions.
- **Bespoke Fantasy UI (`src/template.html`, `src/ui.css`, `src/icons.js`):** Distinct themed halls (*Hero Hall*, *Blacksmith Forge*, *Training Ground*, *Academy Research*, *Guardian Sanctuary*, *Mission Board*, *World Map*, *Mystery Relics* with transparent rarity odds table, *Kingdom Journey*, and *Settings*).
- **Audio & Accessibility (`src/audio.js`):** Procedural Dorian harp music, filtered ocean surf ambience, and SFX with independent volume controls; larger text, reduced motion, color-independent markers, UI scaling, graphics quality toggle, skip-able tutorial, and guarded Reset inside Settings.
- **Persistence v2:** Automatic integer-grid save sanitization (auto-heals legacy drifted saves without losing progress), v1→v2 save migration, and JSON Export/Import backup.

## Lightweight / Procedural Elements
- Artwork and audio are synthesized procedurally via HTML5 Canvas and Web Audio so the entire game bundles cleanly into one fast, offline-friendly `index.html` (~300 KB) with zero external downloads.
- Enemy fortresses and scouting are deterministic handcrafted AI territories (not live player bases).
- Battle reports show a compact key-event timeline rather than frame-by-frame video replays.

## Future Proposals (Not Yet Implemented)
- Authoritative online multiplayer backend (e.g., Colyseus/Socket.io server) for live PvP raiding, leaderboards, and alliances.
- Hand-painted raster sprite sheets and recorded orchestral stems if expanding to native Android APK packaging.
- Frame-by-frame scrubbable battle replay viewer.

## Local Build & Structure
- Run `python3 build.py` to bundle `src/` into `index.html` (required before pushing to `main`).
- Core source modules: `src/icons.js`, `src/lore.js`, `src/pathfinding.js`, `src/fsm.js`, `src/audio.js`, `src/maps.js`, `src/sprites.js`, `src/simulation.js`, `src/renderer.js`, `src/main.js`, `src/template.html`, `src/ui.css`.
