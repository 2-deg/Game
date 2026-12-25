/* Crownvale — Adaptive Edge-to-Edge Landscape Battlefield Generator
 * Generates a REAL responsive grid (no crop, no stretch, no ocean border!) tuned to
 * phone & tablet landscape aspect ratios: 4:3, 16:9, 16:10, 18:9, 19.5:9, 20:9, 21:9.
 * Computes winding multi-lane enemy roads, strategic chokepoint build pads, Keep citadel,
 * Hero Deployment Platforms, Guardian Sanctuary pedestals, and biome boundary cliffs/forests.
 */
(function (root) {
  "use strict";

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Choose true square-tile grid dimensions matching the exact viewport aspect ratio!
  function computeGridDims(viewW, viewH) {
    const w = Math.max(320, viewW || window.innerWidth || 915);
    const h = Math.max(240, viewH || window.innerHeight || 412);
    const aspect = w / h;
    const isTablet = h >= 620 && w >= 900;
    const rows = isTablet ? 12 : 10;
    const cols = clamp(Math.round(rows * aspect), 14, 24);
    let tier = "phone";
    if (isTablet && aspect <= 1.48) tier = "tablet4x3";
    else if (isTablet) tier = "tabletWide";
    else if (aspect >= 2.18) tier = "ultrawide";
    else if (aspect >= 1.95) tier = "phone20x9";
    return { cols, rows, aspect, isTablet, tier };
  }

  function carveLine(grid, cols, rows, x0, y0, x1, y1, ch = "R") {
    let x = clamp(Math.round(x0), 0, cols - 1);
    let y = clamp(Math.round(y0), 0, rows - 1);
    const tx = clamp(Math.round(x1), 0, cols - 1);
    const ty = clamp(Math.round(y1), 0, rows - 1);
    grid[y][x] = ch;
    while (x !== tx || y !== ty) {
      if (x !== tx) x += x < tx ? 1 : -1;
      else if (y !== ty) y += y < ty ? 1 : -1;
      grid[y][x] = ch;
    }
  }

  function carveRect(grid, cols, rows, cx, cy, rx, ry, ch = "G") {
    for (let y = clamp(cy - ry, 1, rows - 2); y <= clamp(cy + ry, 1, rows - 2); y++) {
      for (let x = clamp(cx - rx, 1, cols - 2); x <= clamp(cx + rx, 1, cols - 2); x++) {
        if (grid[y][x] === "T") grid[y][x] = ch;
      }
    }
  }

  // Generate an edge-to-edge, aspect-aware tactical TD battlefield for ANY biome & viewport!
  function buildBattlefield(viewW, viewH, biome = "emerald") {
    const dims = computeGridDims(viewW, viewH);
    const { cols, rows, tier, isTablet } = dims;

    // 1. Fill interior with buildable terrain 'G' and outer rim with natural biome wall 'T' (zero 'W' ocean!)
    const grid = [];
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) {
        const isBorder = (x === 0 || x === cols - 1 || y === 0 || y === rows - 1);
        row.push(isBorder ? "T" : "G");
      }
      grid.push(row);
    }

    // 2. Strategic organic corner rock/forest clusters framing the battlefield naturally
    const cornerPairs = [
      [1, 1], [cols - 2, 1], [1, rows - 2], [cols - 2, rows - 2]
    ];
    cornerPairs.forEach(([cx, cy]) => { grid[cy][cx] = "T"; });
    if (cols >= 18) {
      grid[1][2] = "T";
      grid[rows - 2][2] = "T";
      grid[1][cols - 3] = "T";
      grid[rows - 2][cols - 3] = "T";
    }

    // 3. Anchor Royal Keep Citadel on the right-center highland plaza (gives sweeping left->right TD sightlines!)
    const keepX = cols - (isTablet ? 4 : 3) - (cols >= 22 ? 1 : 0);
    const keepY = Math.floor(rows / 2);
    const midY = keepY;

    // Carve clear Keep courtyard around citadel
    carveRect(grid, cols, rows, keepX, keepY, 2, 2, "G");

    // 4. Carve distinct winding multi-lane switchbacks utilizing the FULL horizontal & vertical space!
    const topY = isTablet ? 2 : 2;
    const botY = rows - 3;
    const bend1 = clamp(Math.round(cols * 0.24), 3, cols - 9);
    const bend2 = clamp(Math.round(cols * 0.46), bend1 + 2, cols - 7);
    const bend3 = clamp(Math.round(cols * 0.66), bend2 + 2, keepX - 1);

    // Primary West Gate -> upper/lower switchback -> Keep!
    const lanes = [];
    const mainStartY = clamp(midY - 1, 2, rows - 3);
    carveLine(grid, cols, rows, 0, mainStartY, bend1, mainStartY, "R");
    carveLine(grid, cols, rows, bend1, mainStartY, bend1, topY, "R");
    carveLine(grid, cols, rows, bend1, topY, bend2, topY, "R");
    carveLine(grid, cols, rows, bend2, topY, bend2, botY, "R");
    carveLine(grid, cols, rows, bend2, botY, bend3, botY, "R");
    carveLine(grid, cols, rows, bend3, botY, bend3, midY, "R");
    carveLine(grid, cols, rows, bend3, midY, keepX, midY, "R");
    grid[mainStartY][0] = "S";
    lanes.push({ x: 0.45, y: mainStartY + 0.5, dir: "east", label: "West Gate" });

    // Secondary Flanking Lane (South-West OR Top-Center depending on aspect ratio!)
    if (cols >= 18) {
      // Wide phone / tablet: rich lower flanking entrance merging into bend3 kill-zone!
      const swY = botY;
      carveLine(grid, cols, rows, 0, swY, bend2, swY, "R");
      grid[swY][0] = "S";
      lanes.push({ x: 0.45, y: swY + 0.5, dir: "east", label: "South Pass" });
    } else {
      // 4:3 tablet: northern canyon flank merging straight down into bend2!
      carveLine(grid, cols, rows, bend2, 0, bend2, topY, "R");
      grid[0][bend2] = "S";
      lanes.push({ x: bend2 + 0.5, y: 0.45, dir: "south", label: "North Pass" });
    }

    // 3rd Elite Lane for large tablets (rows >= 12) or ultrawide 21:9 phones (cols >= 22)
    if (isTablet || cols >= 22) {
      const nGateX = clamp(Math.round(cols * 0.62), bend2 + 2, keepX);
      carveLine(grid, cols, rows, nGateX, 0, nGateX, topY + 1, "R");
      carveLine(grid, cols, rows, nGateX, topY + 1, keepX, topY + 1, "R");
      carveLine(grid, cols, rows, keepX, topY + 1, keepX, midY, "R");
      grid[0][nGateX] = "S";
      lanes.push({ x: nGateX + 0.5, y: 0.45, dir: "south", label: "High Ridge" });
    }

    // Clear subtle tactical build lanes next to bends so players always have juicy corners for towers
    const ensureOpen = (x, y) => {
      if (x >= 1 && y >= 1 && x <= cols - 2 && y <= rows - 2 && grid[y][x] === "T") {
        grid[y][x] = "G";
      }
    };
    [[bend1 + 1, topY + 1], [bend2 - 1, midY], [bend2 + 1, midY], [bend3 - 1, botY - 1], [bend3 + 1, midY - 1], [keepX - 1, midY + 1]].forEach(([x, y]) => ensureOpen(x, y));

    // Ensure every road cell in border except 'S' is safe
    grid[keepY][keepX] = "G";

    // 5. Compute curated strategic Tower Build Pads (adjacent to path bends — high value chokepoints!)
    const padCandidates = [];
    const seen = new Set();
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (grid[y][x] !== "G") continue;
        if (x === keepX && y === keepY) continue;
        if (Math.hypot(x - keepX, y - keepY) < 1.85) continue;
        let adjR = 0;
        if (grid[y - 1][x] === "R") adjR++;
        if (grid[y + 1][x] === "R") adjR++;
        if (grid[y][x - 1] === "R") adjR++;
        if (grid[y][x + 1] === "R") adjR++;
        if (adjR >= 2) {
          const k = `${x},${y}`;
          if (!seen.has(k)) { seen.add(k); padCandidates.push({ x, y, score: adjR }); }
        }
      }
    }
    padCandidates.sort((a, b) => b.score - a.score);
    const buildPads = padCandidates.slice(0, 10).map((p) => ({ x: p.x, y: p.y }));

    // 6. Compute 4 Guardian Sanctuary Pedestal spots tucked cleanly around the Keep rear/flanks
    const pedSpots = [];
    const pedOffsets = [
      [1, -2], [2, -1], [1, 2], [2, 1], [0, -2], [0, 2], [2, -2], [2, 2], [-1, -2], [-1, 2], [1, -1], [1, 1]
    ];
    for (const [ox, oy] of pedOffsets) {
      if (pedSpots.length >= 4) break;
      const px = keepX + ox, py = keepY + oy;
      if (px < 1 || py < 1 || px >= cols - 1 || py >= rows - 1) continue;
      if (grid[py][px] !== "G") continue;
      if (pedSpots.some((p) => p.x === px && p.y === py)) continue;
      pedSpots.push({ x: px, y: py });
    }
    // Guarantee always 4 valid spots even on cramped corners
    for (let y = 1; y < rows - 1 && pedSpots.length < 4; y++) {
      for (let x = cols - 2; x >= 1 && pedSpots.length < 4; x--) {
        if (grid[y][x] === "G" && !(x === keepX && y === keepY) && !pedSpots.some((p) => p.x === x && p.y === y)) {
          pedSpots.push({ x, y });
        }
      }
    }

    // 7. Compute recommended Hero Platform anchors guarding chokepoints (kept clear of Keep courtyard wall)
    const keepGuardBlock = new Set([`${keepX},${keepY}`, `${keepX - 1},${keepY}`, `${keepX - 1},${keepY - 1}`, `${keepX - 1},${keepY + 1}`, `${keepX},${keepY - 1}`, `${keepX},${keepY + 1}`, ...pedSpots.map((p) => `${p.x},${p.y}`)]);
    const heroAnchors = [
      { x: bend3 - 1, y: midY - 1 },
      { x: bend2, y: midY },
      { x: bend1 + 1, y: mainStartY + 1 },
      { x: keepX - 2, y: midY + 1 }
    ].map((pt) => findNearestFree(grid, cols, rows, pt.x, pt.y, keepGuardBlock))
     .filter(Boolean);

    // 8. Decorative living landmarks tucked into open scenic quadrants away from Keep/lanes
    const landmarkSpots = {
      farm: findNearestFree(grid, cols, rows, clamp(keepX + 1, 2, cols - 3), clamp(rows - 3, 2, rows - 3), new Set([`${keepX},${keepY}`])),
      windmill: findNearestFree(grid, cols, rows, clamp(keepX + 1, 2, cols - 3), 2, new Set([`${keepX},${keepY}`])),
      ruin: findNearestFree(grid, cols, rows, 2, clamp(rows - 3, 2, rows - 3), new Set([`${keepX},${keepY}`]))
    };

    return {
      cols,
      rows,
      tier,
      isTablet,
      biome,
      grid: grid.map((r) => r.join("")),
      keep: { x: keepX, y: keepY },
      lanes,
      buildPads,
      pedestalSpots: pedSpots,
      heroAnchors,
      landmarkSpots,
      // Convert any normalized (0..1, 0..1) home position cleanly into this adaptive grid!
      key: `imp_${cols}x${rows}_${biome}`
    };
  }

  function findNearestFree(grid, cols, rows, fx, fy, blocked) {
    let best = null, bestD = Infinity;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (grid[y][x] !== "G") continue;
        if (blocked && blocked.has(`${x},${y}`)) continue;
        const d = (x - fx) * (x - fx) + (y - fy) * (y - fy);
        if (d < bestD) { bestD = d; best = { x, y }; }
      }
    }
    return best;
  }

  // Safely remap existing player buildings onto the adaptive landscape grid (zero overlap, zero road blocks!)
  function mapBuildingsToAdaptive(buildings, field) {
    const { cols, rows, keep, pedestalSpots, heroAnchors, buildPads } = field;
    const rawGrid = field.grid.map((r) => r.split(""));
    const blocked = new Set([`${keep.x},${keep.y}`, ...pedestalSpots.map((p) => `${p.x},${p.y}`)]);
    const out = [];
    let heroIdx = 0;
    let padIdx = 0;

    // 1. Place Keep cleanly at citadel anchor
    const keepB = buildings.find((b) => b.type === "keep");
    if (keepB) {
      out.push({ ...keepB, gx: keep.x, gy: keep.y, x: keep.x + 0.5, y: keep.y + 0.5 });
    }

    // 2. Place Hero Platforms at curated chokepoint heroAnchors!
    buildings.filter((b) => b.type === "hero_tile").forEach((b) => {
      let spot = heroAnchors[heroIdx++];
      if (!spot || blocked.has(`${spot.x},${spot.y}`)) {
        spot = findNearestFree(rawGrid, cols, rows, keep.x - 2, keep.y, blocked);
      }
      if (spot) {
        blocked.add(`${spot.x},${spot.y}`);
        out.push({ ...b, gx: spot.x, gy: spot.y, x: spot.x + 0.5, y: spot.y + 0.5 });
      }
    });

    // 3. Place Defensive Towers right along high-value path-bend build pads!
    buildings.filter((b) => b.type === "archer" || b.type === "cannon" || b.type === "arcane" || b.type === "shrine").forEach((b) => {
      let spot = null;
      while (padIdx < buildPads.length) {
        const cand = buildPads[padIdx++];
        if (!blocked.has(`${cand.x},${cand.y}`) && rawGrid[cand.y][cand.x] === "G") {
          spot = cand;
          break;
        }
      }
      if (!spot) {
        spot = findNearestFree(rawGrid, cols, rows, Math.round(cols * 0.5), Math.round(rows * 0.5), blocked);
      }
      if (spot) {
        blocked.add(`${spot.x},${spot.y}`);
        out.push({ ...b, gx: spot.x, gy: spot.y, x: spot.x + 0.5, y: spot.y + 0.5 });
      }
    });

    // 4. Place Barracks, Mines, Academy, Traps & Walls on safe nearby open grass around the Keep / bends
    buildings.filter((b) => !["keep", "hero_tile", "archer", "cannon", "arcane", "shrine"].includes(b.type)).forEach((b) => {
      const fx = b.type === "mine" || b.type === "academy"
        ? keep.x + 1
        : (b.type === "barracks" ? Math.max(2, keep.x - 3) : Math.round((b.gx / 16) * (cols - 2)));
      const fy = b.type === "mine"
        ? Math.max(2, keep.y - 2)
        : (b.type === "academy" ? Math.min(rows - 3, keep.y + 2) : Math.round((b.gy / 10) * (rows - 2)));
      const spot = findNearestFree(rawGrid, cols, rows, fx, fy, blocked);
      if (spot) {
        blocked.add(`${spot.x},${spot.y}`);
        out.push({ ...b, gx: spot.x, gy: spot.y, x: spot.x + 0.5, y: spot.y + 0.5 });
      }
    });

    return out;
  }

  root.CV_ADAPTIVE = { computeGridDims, buildBattlefield, mapBuildingsToAdaptive };
})(window);
