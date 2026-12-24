/* Crownvale — Weighted A* (A-Star) Pathfinding on 2D Tile Grid
 * Used by both enemy wave AI (routing around player walls!) and raid troops (attacking enemy fortresses).
 */
(function (root) {
  "use strict";

  const DIRS = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1]
  ];

  function key(x, y) { return `${x},${y}`; }

  function heuristic(ax, ay, bx, by) {
    return Math.abs(ax - bx) + Math.abs(ay - by);
  }

  /**
   * Find shortest weighted path from (sx, sy) to (gx, gy).
   * costFn(x, y) returns traversal cost (> 0) or Infinity if impassable.
   * Returns array of {x, y} including goal (excluding start if start != goal).
   */
  function findPath(cols, rows, sx, sy, gx, gy, costFn, allowGoalBlocked = true) {
    sx = Math.max(0, Math.min(cols - 1, Math.floor(sx)));
    sy = Math.max(0, Math.min(rows - 1, Math.floor(sy)));
    gx = Math.max(0, Math.min(cols - 1, Math.floor(gx)));
    gy = Math.max(0, Math.min(rows - 1, Math.floor(gy)));
    if (sx === gx && sy === gy) return [{ x: gx, y: gy }];

    const startK = key(sx, sy);
    const goalK = key(gx, gy);
    const open = [{ x: sx, y: sy, k: startK, g: 0, f: heuristic(sx, sy, gx, gy) }];
    const gScore = new Map([[startK, 0]]);
    const cameFrom = new Map();
    const closed = new Set();

    let bestNode = open[0];
    let bestH = heuristic(sx, sy, gx, gy);

    while (open.length > 0) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bi].f) bi = i;
      }
      const cur = open.splice(bi, 1)[0];
      if (closed.has(cur.k)) continue;
      closed.add(cur.k);

      const hCur = heuristic(cur.x, cur.y, gx, gy);
      if (hCur < bestH) { bestH = hCur; bestNode = cur; }

      if (cur.k === goalK) {
        return reconstruct(cameFrom, cur, startK);
      }

      for (let d = 0; d < DIRS.length; d++) {
        const nx = cur.x + DIRS[d][0];
        const ny = cur.y + DIRS[d][1];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const nk = key(nx, ny);
        if (closed.has(nk)) continue;

        let stepCost = costFn(nx, ny);
        if (nk === goalK && allowGoalBlocked && !Number.isFinite(stepCost)) stepCost = 1;
        if (!Number.isFinite(stepCost)) continue;

        const tentativeG = cur.g + stepCost * DIRS[d][2];
        const prevG = gScore.get(nk);
        if (prevG === undefined || tentativeG < prevG) {
          cameFrom.set(nk, cur);
          gScore.set(nk, tentativeG);
          open.push({ x: nx, y: ny, k: nk, g: tentativeG, f: tentativeG + heuristic(nx, ny, gx, gy) });
        }
      }
    }
    return reconstruct(cameFrom, bestNode, startK);
  }

  function reconstruct(cameFrom, endNode, startK) {
    const out = [];
    let cur = endNode;
    while (cur && cur.k !== startK) {
      out.push({ x: cur.x, y: cur.y });
      cur = cameFrom.get(cur.k);
    }
    out.reverse();
    return out;
  }

  root.CV_PATH = { findPath, heuristic };
})(window);
