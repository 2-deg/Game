/* MindIsles v5 — Axial Hex World Map Generator (Unciv HexMath style)
 * Pointy-top axial coordinates (q, r) with 6 exact neighbors.
 * Contains Home Capital, Path 1 (LV 1..10) -> LV 11 Crimson Spire Boss,
 * Path 2 (LV 1..10) -> LV 11 Obsidian Arc Boss, Ancient Knowledge Ruins,
 * and patrolling Rival AI units.
 */
(function () {
  "use strict";

  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  function key(q, r) { return `${q},${r}`; }
  function hexDist(q1, r1, q2, r2) {
    return (Math.abs(q1 - q2) + Math.abs(q1 + r1 - q2 - r2) + Math.abs(r1 - r2)) / 2;
  }
  function neighbors(q, r) { return DIRS.map(([dq, dr]) => ({ q: q + dq, r: r + dr })); }

  // Deterministic pseudo-random for consistent handcrafted-feeling world
  function hash(q, r) {
    let n = Math.sin(q * 127.1 + r * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  // Exact Path 1 (LV 1..10) winding East to Crimson Spire (LV 11)
  const PATH1_COORDS = [
    { q: 1, r: 0, lv: 1 },
    { q: 2, r: 0, lv: 2 },
    { q: 2, r: -1, lv: 3, unlock: "Developer", badge: "+DEV" },
    { q: 3, r: -1, lv: 4 },
    { q: 3, r: 0, lv: 5, badge: "+ACAD", acadBonus: 60 },
    { q: 4, r: 0, lv: 6 },
    { q: 4, r: -1, lv: 7, unlock: "Debugger", badge: "+DBG" },
    { q: 4, r: -2, lv: 8, unlock: "AerospaceRobotics", badge: "+AERO" },
    { q: 3, r: -2, lv: 9 },
    { q: 2, r: -2, lv: 10, badge: "KEY" }
  ];
  const BOSS1_COORD = { q: 2, r: -3, id: "path1", bossId: "boss_crimson", name: "Crimson Spire", faction: "crimson" };

  // Exact Path 2 (LV 1..10) winding West to Obsidian Arc (LV 11)
  const PATH2_COORDS = [
    { q: -1, r: 0, lv: 1 },
    { q: -2, r: 0, lv: 2, unlock: "Physicist", badge: "+PHYS" },
    { q: -2, r: 1, lv: 3 },
    { q: -3, r: 1, lv: 4, unlock: "CExpert", badge: "+C" },
    { q: -3, r: 0, lv: 5, badge: "+ACAD", acadBonus: 100 },
    { q: -4, r: 0, lv: 6 },
    { q: -4, r: 1, lv: 7 },
    { q: -4, r: 2, lv: 8, unlock: "JavaExpert", badge: "+JAVA" },
    { q: -3, r: 2, lv: 9 },
    { q: -2, r: 2, lv: 10, badge: "KEY" }
  ];
  const BOSS2_COORD = { q: -2, r: 3, id: "path2", bossId: "boss_obsidian", name: "Obsidian Arc", faction: "obsidian" };

  // Ancient Knowledge Ruins (Unciv-style discoverable bonuses!)
  const RUINS = [
    { q: 0, r: -2, reward: { stars: 45, acad: 55 }, label: "Archive Ruin" },
    { q: 1, r: 2,  reward: { stars: 35, acad: 65 }, label: "Logic Relic" },
    { q: -1, r: -2, reward: { stars: 50, acad: 60 }, label: "Core Vault" },
    { q: 0, r: 3,  reward: { stars: 65, acad: 85 }, label: "Signal Monolith" }
  ];

  function createWorldTiles() {
    const tiles = {};
    const radius = 4;
    for (let q = -radius; q <= radius; q++) {
      for (let r = -radius; r <= radius; r++) {
        if (hexDist(0, 0, q, r) > radius) continue;
        const h = hash(q, r);
        let terrain = "plateau";
        if (q === 0 && r === 0) terrain = "capital";
        else if (h > 0.78) terrain = "science_ridge";
        else if (h > 0.56) terrain = "forge_basin";
        else if (h > 0.34) terrain = "conduit";
        else if (h > 0.16) terrain = "crystal_wild";

        const owner = hexDist(0, 0, q, r) <= 1 ? "player" : "neutral";
        tiles[key(q, r)] = {
          q, r, key: key(q, r), terrain, owner,
          improvement: null,
          isCapital: (q === 0 && r === 0),
          pathId: null, pathLv: null, badge: null, unlock: null, acadBonus: 0,
          isBoss: false, bossId: null, cityName: (q === 0 && r === 0) ? "Solar Hive" : null,
          ruin: null
        };
      }
    }

    // Stamp Path 1 & Boss 1
    PATH1_COORDS.forEach((p) => {
      const t = tiles[key(p.q, p.r)];
      if (!t) return;
      t.pathId = "path1";
      t.pathLv = p.lv;
      t.badge = p.badge || null;
      t.unlock = p.unlock || null;
      t.acadBonus = p.acadBonus || 0;
      t.owner = t.owner === "player" ? "player" : "crimson";
      if (p.lv >= 4 && t.terrain === "crystal_wild") t.terrain = "science_ridge";
    });
    const b1 = tiles[key(BOSS1_COORD.q, BOSS1_COORD.r)];
    if (b1) {
      b1.terrain = "boss_spire"; b1.owner = "crimson"; b1.isBoss = true;
      b1.pathId = "path1"; b1.pathLv = 11; b1.bossId = BOSS1_COORD.bossId; b1.cityName = BOSS1_COORD.name;
    }

    // Stamp Path 2 & Boss 2
    PATH2_COORDS.forEach((p) => {
      const t = tiles[key(p.q, p.r)];
      if (!t) return;
      t.pathId = "path2";
      t.pathLv = p.lv;
      t.badge = p.badge || null;
      t.unlock = p.unlock || null;
      t.acadBonus = p.acadBonus || 0;
      t.owner = t.owner === "player" ? "player" : "obsidian";
    });
    const b2 = tiles[key(BOSS2_COORD.q, BOSS2_COORD.r)];
    if (b2) {
      b2.terrain = "boss_spire"; b2.owner = "obsidian"; b2.isBoss = true;
      b2.pathId = "path2"; b2.pathLv = 11; b2.bossId = BOSS2_COORD.bossId; b2.cityName = BOSS2_COORD.name;
    }

    // Stamp Ruins
    RUINS.forEach((rn) => {
      const t = tiles[key(rn.q, rn.r)];
      if (t && !t.isBoss && !t.pathId && !t.isCapital) t.ruin = { ...rn };
    });

    return tiles;
  }

  window.HEX_MATH = { DIRS, key, hexDist, neighbors };
  window.WORLD_BLUEPRINT = {
    radius: 4,
    path1: PATH1_COORDS,
    path2: PATH2_COORDS,
    boss1: BOSS1_COORD,
    boss2: BOSS2_COORD,
    ruins: RUINS,
    createWorldTiles
  };
})();
