/* MindIsles v5 — Unciv-Style 4X Hex Engine + Preserved Knowledge Clash Philosophy
 * Features: Axial Hex Canvas Map, 3-State Fog of War, Unit Movement (MOV), Ancient Ruins,
 * Autonomous Rival AI Patrols, Turn-Based Tech Research, City/Improvement Screen,
 * Unit Promotions, Empire Overview, Auto-Generated Hive-pedia, Smart Next-Action Button,
 * AND MindIsles' exact face-to-face PNG Hero + NPC Role-Lock Clash Arena.
 */
(function () {
  "use strict";

  const SAVE_KEY = "mindisles_unciv_v5";
  const RULESET = window.RULESET;
  const HEX = window.HEX_MATH;
  const BP = window.WORLD_BLUEPRINT;
  const CHAR_META = window.CHAR_META || {};
  const ENEMY_META = window.ENEMY_META || {};
  const ROLE_BY_ID = window.ROLE_BY_ID || {};
  const CORE_ROSTER = window.CORE_ROSTER || ["Mathematician", "ChemicalEngineer", "Developer", "Debugger", "AerospaceRobotics", "Physicist", "CExpert", "JavaExpert"];

  const SQRT3 = Math.sqrt(3);
  const BASE_HEX = 54;

  // ====== AUDIO SYNTH ======
  let audioCtx = null;
  function tone(freq, dur, type, vol, endFreq) {
    if (state && state.muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const t = audioCtx.currentTime;
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || "triangle";
      o.frequency.setValueAtTime(freq, t);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
      g.gain.setValueAtTime(vol || 0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + dur);
    } catch (_) {}
  }
  const sfx = {
    tap: () => tone(520, 0.07, "sine", 0.05, 660),
    move: () => tone(290, 0.12, "triangle", 0.06, 390),
    turn: () => { tone(392, 0.09, "triangle", 0.06); setTimeout(() => tone(523, 0.13, "triangle", 0.06), 80); },
    ruin: () => { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.16, "sine", 0.07), i * 80)); },
    beam: () => tone(320, 0.24, "sawtooth", 0.055, 780),
    hit: () => tone(190, 0.2, "triangle", 0.085, 70),
    save: () => tone(660, 0.12, "sine", 0.07, 880),
    crack: () => tone(160, 0.28, "square", 0.055, 55),
    win: () => { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.18, "triangle", 0.08), i * 100)); },
    bossWin: () => { [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, "triangle", 0.09), i * 100)); },
    lose: () => { tone(260, 0.2, "sawtooth", 0.06, 175); setTimeout(() => tone(170, 0.32, "sawtooth", 0.06, 95), 180); }
  };

  // ====== STATE ======
  function defaultState() {
    const tiles = BP.createWorldTiles();
    const explored = {};
    // Reveal initial 2-ring radius around Capital (0,0)
    Object.values(tiles).forEach((t) => {
      if (HEX.hexDist(0, 0, t.q, t.r) <= 2) explored[t.key] = true;
    });
    return {
      turn: 1,
      stars: 60,
      acad: 120,
      muted: false,
      heroRole: "Mathematician",
      currentTech: null,
      techProgress: 0,
      techs: {},
      unlocked: { Mathematician: true, ChemicalEngineer: true },
      levels: { Mathematician: 2, ChemicalEngineer: 1, Developer: 1, Debugger: 1, AerospaceRobotics: 1, Physicist: 1, CExpert: 1, JavaExpert: 1 },
      pathCleared: { path1: 0, path2: 0 },
      bossDefeated: { path1: false, path2: false },
      tiles,
      explored,
      units: [
        { id: "u_math", owner: "player", role: "Mathematician", q: 0, r: 0, mov: 2, maxMov: 2 },
        { id: "u_chem", owner: "player", role: "ChemicalEngineer", q: 0, r: 1, mov: 2, maxMov: 2 },
        { id: "e_c1",   owner: "crimson", enemyKey: "phys",  q: 2, r: 0, mov: 1, maxMov: 1 },
        { id: "e_c2",   owner: "crimson", enemyKey: "coder", q: 3, r: -1, mov: 1, maxMov: 1 },
        { id: "e_c3",   owner: "crimson", enemyKey: "tech",  q: 4, r: -1, mov: 1, maxMov: 1 },
        { id: "e_o1",   owner: "obsidian", enemyKey: "phys", q: -2, r: 0, mov: 1, maxMov: 1 },
        { id: "e_o2",   owner: "obsidian", enemyKey: "coder", q: -3, r: 1, mov: 1, maxMov: 1 }
      ],
      selectedKey: "0,0",
      selectedUnitId: "u_math",
      seenQ: {}
    };
  }

  let state = loadState();
  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultState();
      const p = JSON.parse(raw);
      const base = defaultState();
      return { ...base, ...p, tiles: p.tiles || base.tiles, units: p.units || base.units, explored: p.explored || base.explored, techs: p.techs || {}, unlocked: { ...base.unlocked, ...(p.unlocked || {}) }, levels: { ...base.levels, ...(p.levels || {}) } };
    } catch (_) {
      return defaultState();
    }
  }
  function saveState() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {} }

  // ====== HELPERS & RULESET CALCS ======
  const $ = (id) => document.getElementById(id);
  const metaOf = (roleId) => CHAR_META[roleId] || CHAR_META.Mathematician;
  const fullName = (roleId) => (ROLE_BY_ID[roleId] && ROLE_BY_ID[roleId].name) || metaOf(roleId).short || roleId;
  const shortName = (roleId) => fullName(roleId).replace(" / Robotics Engineer", "").replace(" Engineer", "");

  function currentEra() {
    const done = Object.keys(state.techs).filter((k) => state.techs[k]).length;
    let era = RULESET.eras[0];
    RULESET.eras.forEach((e) => { if (done >= e.reqTechs) era = e; });
    return era;
  }
  function techBonuses() {
    const b = { npcAcc: 0, starMult: 0, acadMult: 0, shieldSave: 0, bossDmgBonus: 0 };
    RULESET.techs.forEach((t) => {
      if (state.techs[t.id] && t.bonus) Object.keys(t.bonus).forEach((k) => { b[k] = (b[k] || 0) + t.bonus[k]; });
    });
    return b;
  }
  function impBonuses() {
    const b = { npcAcc: 0, shieldSave: 0 };
    Object.values(state.tiles).forEach((t) => {
      if (t.owner === "player" && t.improvement) {
        const imp = RULESET.improvements.find((i) => i.id === t.improvement);
        if (imp) { b.npcAcc += imp.npcAccBonus || 0; b.shieldSave += imp.shieldSaveBonus || 0; }
      }
    });
    return b;
  }
  function unitPromotions(roleId) {
    const lv = state.levels[roleId] || 1;
    return RULESET.promotions.filter((p) => lv >= p.reqLv);
  }
  function unitMaxMov(roleId) {
    return 2 + unitPromotions(roleId).reduce((a, p) => a + (p.moveBonus || 0), 0);
  }
  function tileYields(tile) {
    const terr = RULESET.terrains[tile.terrain] || RULESET.terrains.plateau;
    let stars = terr.yields.stars, acad = terr.yields.acad;
    if (tile.improvement) {
      const imp = RULESET.improvements.find((i) => i.id === tile.improvement);
      if (imp) { stars += imp.yields.stars; acad += imp.yields.acad; }
    }
    return { stars, acad };
  }
  function empireYields() {
    let stars = 0, acad = 0;
    Object.values(state.tiles).forEach((t) => {
      if (t.owner === "player") {
        const y = tileYields(t);
        stars += y.stars; acad += y.acad;
      }
    });
    const tb = techBonuses();
    return { stars: Math.round(stars * (1 + tb.starMult)), acad: Math.round(acad * (1 + tb.acadMult)) };
  }
  function npcAccuracy(roleId, terrainId) {
    const base = !state.unlocked[roleId] ? 44 : Math.min(92, 60 + ((state.levels[roleId] || 1) - 1) * 4);
    const tb = techBonuses(), ib = impBonuses();
    const promo = unitPromotions(roleId).reduce((a, p) => a + (p.npcAcc || 0), 0);
    const terr = terrainId && RULESET.terrains[terrainId] ? RULESET.terrains[terrainId].npcAccBonus : 0;
    return Math.min(0.98, (base + tb.npcAcc + ib.npcAcc + promo + terr) / 100);
  }
  function shieldSaveChance(roleId) {
    const tb = techBonuses(), ib = impBonuses();
    const promo = unitPromotions(roleId).reduce((a, p) => a + (p.shieldSave || 0), 0);
    return Math.min(0.55, tb.shieldSave + ib.shieldSave + promo);
  }
  function rewardMult(roleId) {
    return 1 + unitPromotions(roleId).reduce((a, p) => a + (p.rewardBonus || 0), 0);
  }
  function upgradeCost(lv) { return { stars: 15 + lv * 14, acad: 30 + lv * 28 }; }

  // 3-State Unciv Fog Visibility: "visible" | "explored" | "unexplored"
  function computeVisibility() {
    const vis = {};
    Object.values(state.tiles).forEach((t) => {
      if (t.owner === "player") {
        HEX.neighbors(t.q, t.r).concat([{ q: t.q, r: t.r }]).forEach((c) => {
          const k = HEX.key(c.q, c.r);
          if (state.tiles[k]) { vis[k] = true; state.explored[k] = true; }
        });
      }
    });
    state.units.filter((u) => u.owner === "player").forEach((u) => {
      Object.values(state.tiles).forEach((t) => {
        if (HEX.hexDist(u.q, u.r, t.q, t.r) <= 2) { vis[t.key] = true; state.explored[t.key] = true; }
      });
    });
    return vis;
  }
  function tileFogState(tileKey, vis) {
    if (vis[tileKey]) return "visible";
    if (state.explored[tileKey]) return "explored";
    return "unexplored";
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $("worldToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function showScreen(id) {
    ["worldScreen", "battleScreen"].forEach((s) => $(s).classList.toggle("active", s === id));
    if (id === "worldScreen") { refreshTopBar(); renderUnitTilePanel(); drawWorld(); }
  }

  // ====== PRELOAD PORTRAIT IMAGES FOR CANVAS UNIT TOKENS ======
  const imgCache = {};
  function getImg(src) {
    if (!imgCache[src]) {
      const im = new Image();
      im.src = src;
      im.onload = () => drawWorld();
      imgCache[src] = im;
    }
    return imgCache[src];
  }

  // ====== CAMERA & HEX PROJECTION (POINTY-TOP AXIAL) ======
  let cam = { x: 0, y: 0, zoom: 1.05 };
  let dragging = false, dragMoved = false, dragStart = { x: 0, y: 0 }, camStart = { x: 0, y: 0 };
  let floatTexts = []; // { q, r, text, color, life }

  function axialToWorld(q, r) {
    return {
      x: BASE_HEX * SQRT3 * (q + r / 2),
      y: BASE_HEX * 1.5 * r
    };
  }
  function worldToScreen(wx, wy, cw, ch) {
    return { x: cw / 2 + (wx + cam.x) * cam.zoom, y: ch / 2 + (wy + cam.y) * cam.zoom };
  }
  function screenToWorld(sx, sy, cw, ch) {
    return { x: (sx - cw / 2) / cam.zoom - cam.x, y: (sy - ch / 2) / cam.zoom - cam.y };
  }
  function worldToAxial(wx, wy) {
    const q = (SQRT3 / 3 * wx - 1 / 3 * wy) / BASE_HEX;
    const r = (2 / 3 * wy) / BASE_HEX;
    let rq = Math.round(q), rr = Math.round(r), rs = Math.round(-q - r);
    const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - (-q - r));
    if (dq > dr && dq > ds) rq = -rr - rs;
    else if (dr > ds) rr = -rq - rs;
    return { q: rq, r: rr };
  }
  function centerOnHex(q, r) {
    const p = axialToWorld(q, r);
    cam.x = -p.x; cam.y = -p.y;
    drawWorld();
  }

  // Reachable movement hexes for currently selected player unit
  function reachableSet(unit) {
    const out = new Set();
    if (!unit || unit.owner !== "player" || unit.mov <= 0) return out;
    HEX.neighbors(unit.q, unit.r).forEach((n) => {
      const k = HEX.key(n.q, n.r);
      const t = state.tiles[k];
      if (!t) return;
      // Can step onto empty/friendly hex (if no other player unit blocking)
      const occPlayer = state.units.find((u) => u.owner === "player" && u.q === n.q && u.r === n.r);
      if (!occPlayer) out.add(k);
    });
    return out;
  }

  function hexPath(ctx, cx, cy, size) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 180) * (60 * i - 30);
      const px = cx + size * Math.cos(ang);
      const py = cy + size * Math.sin(ang);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawWorld() {
    const canvas = $("worldCanvas");
    if (!canvas || !$("worldScreen").classList.contains("active")) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) { canvas.width = cw * dpr; canvas.height = ch * dpr; }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Abyssal starlit sea backdrop
    const bg = ctx.createRadialGradient(cw / 2, ch / 2, 40, cw / 2, ch / 2, Math.max(cw, ch) * 0.72);
    bg.addColorStop(0, "#10253f");
    bg.addColorStop(1, "#050b15");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    const vis = computeVisibility();
    const selUnit = state.units.find((u) => u.id === state.selectedUnitId && u.owner === "player");
    const reach = reachableSet(selUnit);
    const hexR = BASE_HEX * cam.zoom * 0.96;

    // 1. Draw Hex Tiles
    Object.values(state.tiles).forEach((t) => {
      const p = axialToWorld(t.q, t.r);
      const sc = worldToScreen(p.x, p.y, cw, ch);
      const fog = tileFogState(t.key, vis);

      hexPath(ctx, sc.x, sc.y, hexR);
      if (fog === "unexplored") {
        ctx.fillStyle = "#0a1524";
        ctx.fill();
        ctx.strokeStyle = "rgba(42, 70, 102, 0.28)";
        ctx.lineWidth = 1;
        ctx.stroke();
        // Subtle cloud swirl dot
        ctx.fillStyle = "rgba(80, 120, 165, 0.12)";
        ctx.beginPath(); ctx.arc(sc.x, sc.y, hexR * 0.36, 0, Math.PI * 2); ctx.fill();
        return;
      }

      const terr = RULESET.terrains[t.terrain] || RULESET.terrains.plateau;
      const g = ctx.createLinearGradient(sc.x, sc.y - hexR, sc.x, sc.y + hexR);
      g.addColorStop(0, terr.top);
      g.addColorStop(1, terr.bot);
      ctx.fillStyle = g;
      ctx.fill();

      // Faction territory tint
      const fac = RULESET.factions[t.owner];
      if (fac && t.owner !== "neutral") {
        ctx.fillStyle = fac.fill;
        ctx.fill();
      }

      // Base stroke
      ctx.strokeStyle = (t.owner !== "neutral" && fac) ? fac.border : terr.edge;
      ctx.lineWidth = (t.isCapital || t.isBoss) ? 3 : (t.owner === "player" ? 2 : 1.1);
      ctx.stroke();

      // Dimming shroud for Explored-but-not-Visible tiles (true Unciv 3-state fog!)
      if (fog === "explored") {
        ctx.fillStyle = "rgba(5, 13, 24, 0.56)";
        ctx.fill();
      }

      // Selected tile highlight
      if (state.selectedKey === t.key) {
        hexPath(ctx, sc.x, sc.y, hexR * 0.90);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }

      // Reachable movement ring
      if (reach.has(t.key) && fog !== "unexplored") {
        hexPath(ctx, sc.x, sc.y, hexR * 0.84);
        ctx.strokeStyle = "rgba(56, 225, 255, 0.88)";
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Tile Yields pips (only visible tiles, crisp & minimal!)
      if (fog === "visible" && cam.zoom >= 0.72) {
        const y = tileYields(t);
        ctx.font = `800 ${Math.round(9.5 * cam.zoom)}px 'Space Grotesk', sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffe08a";
        ctx.fillText(`★${y.stars}`, sc.x - 11 * cam.zoom, sc.y + hexR * 0.56);
        ctx.fillStyle = "#7cf0ff";
        ctx.fillText(`⚛${y.acad}`, sc.x + 12 * cam.zoom, sc.y + hexR * 0.56);
      }

      // Capital / Boss City labels (clean dark pill positioned high above token!)
      if (t.isCapital || t.isBoss) {
        const tag = t.isCapital ? "SOLAR HIVE" : `${t.cityName.toUpperCase()} • 11`;
        ctx.font = `800 ${Math.round(8.8 * cam.zoom)}px 'Space Grotesk', sans-serif`;
        const tw = ctx.measureText(tag).width + 10 * cam.zoom;
        const ly = sc.y - hexR * 0.80;
        ctx.fillStyle = "rgba(6, 15, 28, 0.92)";
        ctx.fillRect(sc.x - tw / 2, ly - 9 * cam.zoom, tw, 13 * cam.zoom);
        ctx.strokeStyle = t.isCapital ? "#ffb52e" : (t.owner === "player" ? "#45e08b" : "#ff4f68");
        ctx.lineWidth = 1;
        ctx.strokeRect(sc.x - tw / 2, ly - 9 * cam.zoom, tw, 13 * cam.zoom);
        ctx.fillStyle = t.isCapital ? "#ffe08a" : (t.owner === "player" ? "#a6ffcb" : "#ffb8c2");
        ctx.textAlign = "center";
        ctx.fillText(tag, sc.x, ly + 0.5 * cam.zoom);
      }

      // Path Level Badge (1..10)
      if (t.pathId && t.pathLv && !t.isBoss) {
        const cleared = state.pathCleared[t.pathId] || 0;
        const done = t.pathLv <= cleared;
        ctx.beginPath();
        ctx.arc(sc.x + hexR * 0.44, sc.y - hexR * 0.36, 11 * cam.zoom, 0, Math.PI * 2);
        ctx.fillStyle = done ? "#ffb52e" : "#10233d";
        ctx.fill();
        ctx.strokeStyle = done ? "#fff2bf" : "#38e1ff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = done ? "#241300" : "#e5f8ff";
        ctx.font = `800 ${Math.round(9.5 * cam.zoom)}px 'Space Grotesk', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(t.pathLv), sc.x + hexR * 0.44, sc.y - hexR * 0.35);
        ctx.textBaseline = "alphabetic";
      }

      // Improvement badge (top-left corner — zero overlap with bottom yield pips!)
      if (t.improvement) {
        const imp = RULESET.improvements.find((i) => i.id === t.improvement);
        if (imp) {
          const ix = sc.x - hexR * 0.42, iy = sc.y - hexR * 0.36;
          ctx.fillStyle = "rgba(8, 22, 38, 0.94)";
          ctx.fillRect(ix - 14 * cam.zoom, iy - 6.5 * cam.zoom, 28 * cam.zoom, 13 * cam.zoom);
          ctx.strokeStyle = "#ffb52e"; ctx.lineWidth = 1;
          ctx.strokeRect(ix - 14 * cam.zoom, iy - 6.5 * cam.zoom, 28 * cam.zoom, 13 * cam.zoom);
          ctx.fillStyle = "#ffe08a";
          ctx.font = `800 ${Math.round(7.6 * cam.zoom)}px 'Space Grotesk', sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(imp.short, ix, iy + 0.5 * cam.zoom);
          ctx.textBaseline = "alphabetic";
        }
      }

      // Ancient Knowledge Ruin pulsing diamond
      if (t.ruin && fog !== "unexplored") {
        ctx.save();
        ctx.translate(sc.x, sc.y - 4 * cam.zoom);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = "#ffe08a";
        ctx.shadowColor = "#ffb52e"; ctx.shadowBlur = 12;
        ctx.fillRect(-8 * cam.zoom, -8 * cam.zoom, 16 * cam.zoom, 16 * cam.zoom);
        ctx.restore();
      }
    });

    // 2. Draw Connected Path 1 & Path 2 Golden Lines
    [BP.path1.concat([{ q: BP.boss1.q, r: BP.boss1.r, lv: 11 }]), BP.path2.concat([{ q: BP.boss2.q, r: BP.boss2.r, lv: 11 }])].forEach((arr, idx) => {
      const pid = idx === 0 ? "path1" : "path2";
      const pts = [{ q: 0, r: 0 }, ...arr];
      for (let i = 0; i < pts.length - 1; i++) {
        const k2 = HEX.key(pts[i + 1].q, pts[i + 1].r);
        if (tileFogState(k2, vis) === "unexplored") continue;
        const p1 = axialToWorld(pts[i].q, pts[i].r), p2 = axialToWorld(pts[i + 1].q, pts[i + 1].r);
        const s1 = worldToScreen(p1.x, p1.y, cw, ch), s2 = worldToScreen(p2.x, p2.y, cw, ch);
        ctx.save();
        ctx.beginPath(); ctx.moveTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y);
        const done = (state.pathCleared[pid] || 0) >= (i + 1);
        ctx.strokeStyle = done ? "rgba(255, 196, 65, 0.85)" : "rgba(56, 225, 255, 0.45)";
        ctx.lineWidth = (done ? 3.5 : 2.2) * cam.zoom;
        if (!done) ctx.setLineDash([6 * cam.zoom, 5 * cam.zoom]);
        ctx.stroke();
        ctx.restore();
      }
    });

    // 3. Draw Boss Fortress PNG Token on Visible Boss Tiles
    [BP.boss1, BP.boss2].forEach((b) => {
      const k = HEX.key(b.q, b.r);
      const t = state.tiles[k];
      if (!t || t.owner === "player" || tileFogState(k, vis) === "unexplored") return;
      const p = axialToWorld(b.q, b.r), sc = worldToScreen(p.x, p.y, cw, ch);
      drawToken(ctx, sc.x, sc.y - 4 * cam.zoom, 24 * cam.zoom, ENEMY_META[b.bossId].portrait, "#ff4f68", "11");
    });

    // 4. Draw Units (Real Circular PNG Character Tokens!)
    state.units.forEach((u) => {
      const k = HEX.key(u.q, u.r);
      if (u.owner !== "player" && tileFogState(k, vis) !== "visible") return;
      const p = axialToWorld(u.q, u.r), sc = worldToScreen(p.x, p.y, cw, ch);
      const isPlayer = u.owner === "player";
      const portrait = isPlayer ? metaOf(u.role).portrait : (ENEMY_META[u.enemyKey] || ENEMY_META.tech).portrait;
      const ringColor = isPlayer ? (u.id === state.selectedUnitId ? "#ffffff" : (u.role === state.heroRole ? "#ffb52e" : "#38e1ff")) : "#ff5268";
      const badge = isPlayer ? `${state.levels[u.role] || 1}` : "AI";
      drawToken(ctx, sc.x, sc.y - 3 * cam.zoom, (u.role === state.heroRole ? 21 : 18) * cam.zoom, portrait, ringColor, badge);
    });

    // 5. Draw Floating Yield Popups
    floatTexts = floatTexts.filter((f) => f.life > 0);
    floatTexts.forEach((f) => {
      f.life -= 0.02;
      const p = axialToWorld(f.q, f.r), sc = worldToScreen(p.x, p.y, cw, ch);
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.font = `800 ${Math.round(13 * cam.zoom)}px 'Space Grotesk', sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = f.color || "#ffe08a";
      ctx.fillText(f.text, sc.x, sc.y - (26 + (1 - f.life) * 34) * cam.zoom);
      ctx.restore();
    });
    if (floatTexts.length) requestAnimationFrame(drawWorld);
  }

  function drawToken(ctx, cx, cy, rad, src, ringColor, badge) {
    const im = getImg(src);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.65)"; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = "#0e1d33"; ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, rad - 1.5, 0, Math.PI * 2); ctx.clip();
    if (im.complete && im.naturalWidth > 0) ctx.drawImage(im, cx - rad, cy - rad, rad * 2, rad * 2);
    ctx.restore();

    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.strokeStyle = ringColor; ctx.lineWidth = Math.max(2, rad * 0.14); ctx.stroke();

    // Small level badge
    ctx.beginPath(); ctx.arc(cx + rad * 0.72, cy + rad * 0.65, rad * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = "#07101c"; ctx.fill();
    ctx.strokeStyle = ringColor; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `800 ${Math.max(8, Math.round(rad * 0.48))}px 'Space Grotesk', sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(badge, cx + rad * 0.72, cy + rad * 0.67);
    ctx.textBaseline = "alphabetic";
  }

  // ====== TOP BAR & SMART NEXT-ACTION BUTTON ======
  function refreshTopBar() {
    const y = empireYields();
    const era = currentEra();
    $("tbStars").textContent = String(state.stars);
    $("tbAcad").textContent = String(state.acad);
    $("tbStarY").textContent = `+${y.stars}`;
    $("tbAcadY").textContent = `+${y.acad}`;
    $("tbEra").textContent = era.name.split("•")[0].trim().toUpperCase();
    $("tbEra").style.color = era.color;
    $("tbTurn").textContent = `T${state.turn}`;

    const curT = state.currentTech ? RULESET.techs.find((t) => t.id === state.currentTech) : null;
    if (curT) {
      const pct = Math.min(100, Math.round((state.techProgress / curT.costAcad) * 100));
      const left = Math.max(1, Math.ceil((curT.costAcad - state.techProgress) / Math.max(1, y.acad)));
      $("tbTechName").textContent = `${curT.name} (${left}T)`;
      $("tbTechFill").style.width = `${pct}%`;
    } else {
      $("tbTechName").textContent = "Choose Tech";
      $("tbTechFill").style.width = "0%";
    }

    // Classic Unciv Smart Next-Action Button!
    const btn = $("btnNextAction");
    const sub = $("nextActionSub"), title = $("nextActionTitle");
    btn.classList.remove("tech", "battle");
    const hasAvailTech = RULESET.techs.some((t) => !state.techs[t.id] && t.prereqs.every((p) => state.techs[p]));
    const readyUnit = state.units.find((u) => u.owner === "player" && u.mov > 0);
    if (!state.currentTech && hasAvailTech) {
      btn.classList.add("tech"); sub.textContent = "RESEARCH"; title.textContent = "TECH TREE";
      btn.onclick = openTechModal;
    } else if (readyUnit && state.turn === 1 && state.pathCleared.path1 === 0) {
      btn.classList.add("battle"); sub.textContent = "PATH 1"; title.textContent = "PLAY LV 1";
      btn.onclick = () => startBattle("path1", 1, false);
    } else {
      sub.textContent = `TURN ${state.turn}`; title.textContent = "NEXT TURN";
      btn.onclick = endTurn;
    }
  }

  // ====== BOTTOM-LEFT UNIT / TILE INFO PANEL ======
  function renderUnitTilePanel() {
    const panel = $("unitTilePanel");
    const t = state.tiles[state.selectedKey] || state.tiles["0,0"];
    const unit = state.units.find((u) => u.q === t.q && u.r === t.r);
    const terr = RULESET.terrains[t.terrain] || RULESET.terrains.plateau;
    const y = tileYields(t);
    const fac = RULESET.factions[t.owner] || RULESET.factions.neutral;

    let avatarHtml = `<span>⬡</span>`, title = t.cityName || terr.name, sub = `${fac.name} • ${terr.tag}`;
    const chips = [`<span class="up-chip gold">★+${y.stars}</span>`, `<span class="up-chip cyan">⚛+${y.acad}</span>`];
    const btns = [];

    if (unit && unit.owner === "player") {
      const m = metaOf(unit.role);
      const lv = state.levels[unit.role] || 1;
      avatarHtml = `<img src="${m.portrait}" alt="${m.short}" />`;
      title = `${shortName(unit.role)} ${unit.role === state.heroRole ? "★" : ""}`;
      sub = `LV.${lv} • MOV ${unit.mov}/${unit.maxMov} • ${terr.name}`;
      chips.push(`<span class="up-chip cyan">NPC ${Math.round(npcAccuracy(unit.role, t.terrain) * 100)}%</span>`);
      btns.push(`<button class="act-btn" id="actArmy">ARMY</button>`);
    } else if (t.isBoss && t.owner !== "player") {
      const bm = ENEMY_META[t.bossId];
      avatarHtml = `<img src="${bm.portrait}" alt="${bm.name}" />`;
      title = `${t.cityName} • LV 11`;
      sub = `${fac.name} • Boss Citadel`;
      chips.push(`<span class="up-chip red">BOSS WAR</span>`);
    }

    if (t.owner === "player") {
      btns.push(`<button class="act-btn primary" id="actCity">${t.isCapital || t.isBoss ? "CITY" : "BUILD"}</button>`);
    }
    if (t.pathId && t.pathLv) {
      const cleared = state.pathCleared[t.pathId] || 0;
      const canPlay = t.isBoss ? (cleared >= 10) : (t.pathLv <= cleared + 1);
      btns.push(`<button class="act-btn ${t.isBoss ? "danger" : "primary"}" id="actClash" ${!canPlay ? "disabled" : ""}>${t.isBoss ? "BOSS LV 11" : `PLAY LV ${t.pathLv}`}</button>`);
    }

    panel.innerHTML = `
      <div class="up-head">
        <div class="up-avatar">${avatarHtml}</div>
        <div class="up-info">
          <div class="up-name">${title}</div>
          <div class="up-sub">${sub}</div>
        </div>
      </div>
      <div class="up-stats">${chips.join("")}</div>
      <div class="up-actions">${btns.join("")}</div>
    `;

    const bArmy = $("actArmy"); if (bArmy) bArmy.onclick = openArmyModal;
    const bCity = $("actCity"); if (bCity) bCity.onclick = () => openCityModal(t);
    const bClash = $("actClash"); if (bClash) bClash.onclick = () => startBattle(t.pathId, t.pathLv, !!t.isBoss);
  }

  // ====== HEX CLICK / PAN / ZOOM ======
  function bindWorldInput() {
    const canvas = $("worldCanvas");
    canvas.addEventListener("pointerdown", (e) => {
      dragging = true; dragMoved = false;
      dragStart = { x: e.clientX, y: e.clientY };
      camStart = { x: cam.x, y: cam.y };
    });
    window.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
      if (Math.hypot(dx, dy) > 6) dragMoved = true;
      if (dragMoved) { cam.x = camStart.x + dx / cam.zoom; cam.y = camStart.y + dy / cam.zoom; drawWorld(); }
    });
    window.addEventListener("pointerup", (e) => {
      if (!dragging) return;
      dragging = false;
      if (dragMoved) return;
      const rect = canvas.getBoundingClientRect();
      if (e.clientY < rect.top) return;
      const wpos = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
      const ax = worldToAxial(wpos.x, wpos.y);
      handleTileTap(ax.q, ax.r);
    });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      cam.zoom = Math.max(0.55, Math.min(1.65, cam.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
      drawWorld();
    }, { passive: false });
  }

  function handleTileTap(q, r) {
    const k = HEX.key(q, r);
    const t = state.tiles[k];
    if (!t) return;
    const selUnit = state.units.find((u) => u.id === state.selectedUnitId && u.owner === "player");
    const reach = reachableSet(selUnit);

    // Move selected unit if tapping a reachable hex!
    if (selUnit && reach.has(k) && k !== HEX.key(selUnit.q, selUnit.r)) {
      const rivalHere = state.units.find((u) => u.owner !== "player" && u.q === q && u.r === r);
      if (rivalHere || (t.isBoss && t.owner !== "player")) {
        if (t.pathId && t.pathLv) {
          const cleared = state.pathCleared[t.pathId] || 0;
          if ((t.isBoss && cleared >= 10) || (!t.isBoss && t.pathLv <= cleared + 1)) {
            startBattle(t.pathId, t.pathLv, !!t.isBoss);
            return;
          }
          toast(`Clear Path ${t.pathId === "path1" ? "1" : "2"} LV ${cleared + 1} first!`);
          return;
        }
      }
      sfx.move();
      selUnit.q = q; selUnit.r = r; selUnit.mov = Math.max(0, selUnit.mov - 1);
      // Claim Ancient Knowledge Ruin!
      if (t.ruin) {
        sfx.ruin();
        state.stars += t.ruin.reward.stars; state.acad += t.ruin.reward.acad;
        floatTexts.push({ q, r, text: `RUIN ★+${t.ruin.reward.stars} ⚛+${t.ruin.reward.acad}`, color: "#ffe08a", life: 1.4 });
        toast(`${t.ruin.label}! ★+${t.ruin.reward.stars} ⚛+${t.ruin.reward.acad}`);
        t.ruin = null;
      }
      state.selectedKey = k;
      saveState();
      refreshTopBar(); renderUnitTilePanel(); drawWorld();
      return;
    }

    // Select unit or tile
    sfx.tap();
    state.selectedKey = k;
    const pUnit = state.units.find((u) => u.owner === "player" && u.q === q && u.r === r);
    state.selectedUnitId = pUnit ? pUnit.id : null;
    renderUnitTilePanel();
    drawWorld();
  }

  // ====== END TURN + TURN-BASED RESEARCH + RIVAL AI PATROL ======
  function endTurn() {
    sfx.turn();
    const y = empireYields();
    state.turn += 1;
    state.stars += y.stars;
    state.acad += y.acad;
    floatTexts.push({ q: 0, r: 0, text: `★+${y.stars} ⚛+${y.acad}`, color: "#ffe08a", life: 1.3 });

    // Advance active Tech Tree research turn by turn (Unciv style!)
    if (state.currentTech) {
      const ct = RULESET.techs.find((t) => t.id === state.currentTech);
      if (ct) {
        state.techProgress += y.acad;
        if (state.techProgress >= ct.costAcad) {
          state.techs[ct.id] = true;
          state.currentTech = null;
          state.techProgress = 0;
          if (ct.unlockRole) {
            state.unlocked[ct.unlockRole] = true;
            spawnPlayerUnit(ct.unlockRole);
          }
          sfx.bossWin();
          toast(`Researched ${ct.name}! ${ct.tag}`);
        }
      }
    }

    // Refresh all player units' Movement Points
    state.units.filter((u) => u.owner === "player").forEach((u) => {
      u.maxMov = unitMaxMov(u.role);
      u.mov = u.maxMov;
    });

    // Brief Rival AI patrol step
    const banner = $("rivalBanner");
    banner.classList.add("show");
    setTimeout(() => {
      state.units.filter((u) => u.owner !== "player").forEach((eu) => {
        const opts = HEX.neighbors(eu.q, eu.r).filter((c) => {
          const tt = state.tiles[HEX.key(c.q, c.r)];
          return tt && tt.owner === eu.owner && !tt.isBoss && !state.units.some((x) => x.q === c.q && x.r === c.r);
        });
        if (opts.length && Math.random() < 0.45) {
          const pick = opts[Math.floor(Math.random() * opts.length)];
          eu.q = pick.q; eu.r = pick.r;
        }
      });
      banner.classList.remove("show");
      saveState();
      refreshTopBar(); renderUnitTilePanel(); drawWorld();
    }, 380);
  }

  function spawnPlayerUnit(roleId) {
    if (state.units.some((u) => u.owner === "player" && u.role === roleId)) return;
    const spot = HEX.neighbors(0, 0).concat([{ q: 0, r: 0 }]).find((c) => !state.units.some((u) => u.q === c.q && u.r === c.r)) || { q: 0, r: 0 };
    state.units.push({ id: `u_${roleId}`, owner: "player", role: roleId, q: spot.q, r: spot.r, mov: 2, maxMov: 2 });
  }

  // ====== MODALS: TECH TREE / ARMY / CITY / OVERVIEW / HIVE-PEDIA ======
  function openTechModal() {
    sfx.tap();
    const board = $("techBoard"), svg = $("techLinesSvg");
    board.querySelectorAll(".tech-node").forEach((e) => e.remove());
    svg.innerHTML = "";
    const coords = (t) => ({ x: 17 + t.col * 33, y: 20 + t.row * 30 });
    const byId = {}; RULESET.techs.forEach((t) => { byId[t.id] = t; });
    const ns = "http://www.w3.org/2000/svg";
    RULESET.techs.forEach((t) => {
      const to = coords(t);
      t.prereqs.forEach((pid) => {
        if (!byId[pid]) return;
        const fr = coords(byId[pid]), l = document.createElementNS(ns, "line");
        l.setAttribute("x1", fr.x); l.setAttribute("y1", fr.y); l.setAttribute("x2", to.x); l.setAttribute("y2", to.y);
        l.setAttribute("stroke", state.techs[pid] && state.techs[t.id] ? "#ffb52e" : (state.techs[pid] ? "#38e1ff" : "rgba(120,165,215,0.28)"));
        l.setAttribute("stroke-width", "0.8");
        svg.appendChild(l);
      });
    });

    const y = empireYields();
    RULESET.techs.forEach((t) => {
      const p = coords(t), done = !!state.techs[t.id], active = state.currentTech === t.id;
      const prereqOk = t.prereqs.every((pid) => !!state.techs[pid]);
      const turns = Math.max(1, Math.ceil((t.costAcad - (active ? state.techProgress : 0)) / Math.max(1, y.acad)));
      const pct = active ? Math.min(100, Math.round((state.techProgress / t.costAcad) * 100)) : 0;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tech-node ${done ? "done" : (active ? "researching" : (prereqOk ? "avail" : ""))}`;
      btn.style.left = p.x + "%"; btn.style.top = p.y + "%";
      btn.disabled = done || !prereqOk;
      btn.innerHTML = `<strong>${t.name}</strong><small>${t.tag}</small><span class="tech-cost">${done ? "DONE" : (active ? `ACTIVE • ${turns}T (TAP RUSH)` : `⚛ ${t.costAcad} • ${turns}T`)}</span>${active ? `<div class="tech-prog"><div style="width:${pct}%"></div></div>` : ""}`;
      if (!done && prereqOk) {
        btn.onclick = () => {
          if (active && state.acad >= t.costAcad) {
            state.acad -= t.costAcad; state.techs[t.id] = true; state.currentTech = null; state.techProgress = 0;
            if (t.unlockRole) { state.unlocked[t.unlockRole] = true; spawnPlayerUnit(t.unlockRole); }
            sfx.bossWin(); toast(`Rushed ${t.name}!`);
          } else {
            state.currentTech = t.id; state.techProgress = 0; sfx.tap();
            toast(`Researching ${t.name} (${turns}T)`);
          }
          saveState(); refreshTopBar(); openTechModal(); drawWorld();
        };
      }
      board.appendChild(btn);
    });
    $("techModal").classList.add("open");
  }

  function openArmyModal() {
    sfx.tap();
    const grid = $("armyGrid"); grid.innerHTML = "";
    CORE_ROSTER.forEach((roleId) => {
      const m = metaOf(roleId), unlocked = !!state.unlocked[roleId], isHero = roleId === state.heroRole;
      const lv = state.levels[roleId] || 1, acc = Math.round(npcAccuracy(roleId) * 100), cost = upgradeCost(lv);
      const canUp = unlocked && lv < 10 && state.stars >= cost.stars && state.acad >= cost.acad;
      const promos = RULESET.promotions.map((p) => `<span class="promo-chip ${lv >= p.reqLv ? "" : "off"}" title="${p.effect}">${p.name}</span>`).join("");
      const card = document.createElement("div");
      card.className = `squad-card ${isHero ? "is-hero" : ""} ${unlocked ? "" : "locked"}`;
      card.innerHTML = `
        <div class="squad-card-img"><img src="${m.portrait}" alt="${fullName(roleId)}" /></div>
        <h3>${shortName(roleId)}</h3>
        <div class="squad-lv">${unlocked ? `LV.${lv} • ${acc}% NPC • MOV ${unitMaxMov(roleId)}` : "TECH / PATH"}</div>
        <div class="squad-acc"><div style="width:${acc}%"></div></div>
        <div class="promo-chips">${promos}</div>
        <button class="act-btn ${isHero ? "primary" : ""}" style="width:100%;" data-h="${roleId}" ${!unlocked ? "disabled" : ""}>${isHero ? "ACTIVE HERO" : (unlocked ? "SET HERO" : "LOCKED")}</button>
        ${unlocked && lv < 10 ? `<button class="act-btn" style="width:100%;" data-u="${roleId}" ${!canUp ? "disabled" : ""}>UP ★${cost.stars} ⚛${cost.acad}</button>` : ""}
      `;
      const bh = card.querySelector("[data-h]");
      if (bh && unlocked && !isHero) bh.onclick = () => { state.heroRole = roleId; saveState(); openArmyModal(); renderUnitTilePanel(); drawWorld(); };
      const bu = card.querySelector("[data-u]");
      if (bu) bu.onclick = () => {
        if (state.stars < cost.stars || state.acad < cost.acad) return;
        state.stars -= cost.stars; state.acad -= cost.acad; state.levels[roleId] = lv + 1;
        sfx.win(); saveState(); refreshTopBar(); openArmyModal(); renderUnitTilePanel(); drawWorld();
      };
      grid.appendChild(card);
    });
    $("armyModal").classList.add("open");
  }

  function openCityModal(tile) {
    sfx.tap();
    $("cityTitle").textContent = (tile.cityName || RULESET.terrains[tile.terrain].name).toUpperCase();
    const y = tileYields(tile);
    let html = `<div class="info-box" style="margin-bottom:12px;"><h3>Tile Yields</h3><p>★ +${y.stars} / turn • ⚛ +${y.acad} / turn • ${RULESET.terrains[tile.terrain].tag}</p></div><div class="two-col">`;
    RULESET.improvements.forEach((imp) => {
      const built = tile.improvement === imp.id;
      const techOk = !imp.reqTech || !!state.techs[imp.reqTech];
      const can = !built && techOk && state.stars >= imp.costStars;
      html += `<div class="info-box"><h3>${imp.name}</h3><p>${imp.desc}</p><button class="act-btn ${built ? "primary" : ""}" data-imp="${imp.id}" ${!can ? "disabled" : ""}>${built ? "BUILT HERE" : (!techOk ? "TECH REQUIRED" : `BUILD ★${imp.costStars}`)}</button></div>`;
    });
    html += `</div>`;
    $("cityBody").innerHTML = html;
    $("cityBody").querySelectorAll("[data-imp]").forEach((btn) => {
      btn.onclick = () => {
        const imp = RULESET.improvements.find((i) => i.id === btn.dataset.imp);
        if (!imp || state.stars < imp.costStars) return;
        state.stars -= imp.costStars; tile.improvement = imp.id;
        sfx.win(); saveState(); refreshTopBar(); renderUnitTilePanel(); openCityModal(tile); drawWorld();
      };
    });
    $("cityModal").classList.add("open");
  }

  function openOverviewModal() {
    sfx.tap();
    const y = empireYields();
    const owned = Object.values(state.tiles).filter((t) => t.owner === "player").length;
    const built = Object.values(state.tiles).filter((t) => t.improvement).length;
    const techs = Object.keys(state.techs).filter((k) => state.techs[k]).length;
    $("overviewBody").innerHTML = `
      <div class="info-box"><h3>Empire</h3><p>${currentEra().name}<br/>Turn ${state.turn} • ${owned} Owned Hexes<br/>${built} Improvements Built</p></div>
      <div class="info-box"><h3>Economy / Turn</h3><p>★ +${y.stars} Stars / turn<br/>⚛ +${y.acad} Academia / turn<br/>${techs} / ${RULESET.techs.length} Techs</p></div>
      <div class="info-box"><h3>Path 1 • Crimson Spire</h3><p>${state.bossDefeated.path1 ? "CONQUERED" : `${state.pathCleared.path1}/10 → LV 11 Boss`}</p></div>
      <div class="info-box"><h3>Path 2 • Obsidian Arc</h3><p>${state.bossDefeated.path2 ? "CONQUERED" : `${state.pathCleared.path2}/10 → LV 11 Boss`}</p></div>
    `;
    $("overviewModal").classList.add("open");
  }

  let pediaTab = "terrains";
  function openPediaModal() {
    sfx.tap();
    const tabs = ["terrains", "improvements", "techs", "promotions"];
    $("pediaTabs").innerHTML = tabs.map((t) => `<button class="tab-btn ${pediaTab === t ? "active" : ""}" data-pt="${t}">${t.toUpperCase()}</button>`).join("");
    $("pediaTabs").querySelectorAll("[data-pt]").forEach((b) => { b.onclick = () => { pediaTab = b.dataset.pt; openPediaModal(); }; });
    let items = [];
    if (pediaTab === "terrains") items = Object.values(RULESET.terrains).map((x) => `<h3>${x.name}</h3><p>MOV ${x.moveCost} • ★+${x.yields.stars} ⚛+${x.yields.acad}<br/>${x.tag}</p>`);
    if (pediaTab === "improvements") items = RULESET.improvements.map((x) => `<h3>${x.name}</h3><p>${x.desc}<br/>Cost: ★${x.costStars}</p>`);
    if (pediaTab === "techs") items = RULESET.techs.map((x) => `<h3>${x.name}</h3><p>${x.tag}<br/>Cost: ⚛${x.costAcad}</p>`);
    if (pediaTab === "promotions") items = RULESET.promotions.map((x) => `<h3>${x.name}</h3><p>Unlock at LV.${x.reqLv}<br/>${x.effect}</p>`);
    $("pediaBody").innerHTML = items.map((h) => `<div class="info-box">${h}</div>`).join("");
    $("pediaModal").classList.add("open");
  }

  // ====== MINDISLES KNOWLEDGE CLASH ARENA (PRESERVED CORE PHILOSOPHY!) ======
  let battle = null, vfxParticles = [], vfxBeams = [], vfxRings = [], vfxRaf = null;
  function pickQuestion(roleId, levelNum, isBoss) {
    const m = metaOf(roleId);
    const shortPool = (window.SHORT_Q && window.SHORT_Q[roleId]) || [];
    const tierIdx = isBoss ? Math.min(shortPool.length - 1, 4) : Math.min(shortPool.length - 1, Math.floor((Math.max(1, levelNum) - 1) / 2));
    const cands = [];
    if (shortPool[tierIdx]) {
      const it = shortPool[tierIdx];
      cands.push({ key: `S_${roleId}_${tierIdx}`, prompt: it.q, correct: it.a, wrongs: it.w.slice(0, 3), npcCallout: it.npc || m.callout, missCallout: it.miss || m.missCallout || "Missed!", tip: it.tip || "", explain: `${it.q} → ${it.a}. ${it.tip || ""}` });
    }
    const qbPool = (window.QB && window.QB[roleId]) || [];
    const qIdx = isBoss ? qbPool.length - 1 : Math.max(0, Math.min(qbPool.length - 1, levelNum - 1));
    const raw = qbPool[qIdx];
    if (raw) {
      const t = Array.isArray(raw[0]) ? raw[0] : raw;
      if (t && typeof t[0] === "string" && t[0].length <= 98 && String(t[1]).length <= 36) {
        cands.push({ key: `Q_${roleId}_${qIdx}`, prompt: t[0], correct: String(t[1]), wrongs: [String(t[2]), String(t[3]), String(t[4])], npcCallout: m.callout, missCallout: m.missCallout || "Missed!", tip: String(t[5] || ""), explain: String(t[8] || t[5] || t[1]) });
      }
    }
    if (!cands.length) return { key: "FB", prompt: "2 + 3 × 4 = ?", correct: "14", opts: ["14", "20", "24", "9"], npcCallout: "14!", missCallout: "Order Slip…", explain: "3×4=12, +2=14." };
    const seen = state.seenQ[roleId] || [];
    const fresh = cands.filter((c) => !seen.includes(c.key));
    const chosen = (fresh.length ? fresh : cands)[Math.floor(Math.random() * (fresh.length ? fresh : cands).length)];
    state.seenQ[roleId] = [...seen.slice(-4), chosen.key];
    const opts = [chosen.correct, ...chosen.wrongs].sort(() => Math.random() - 0.5);
    return { ...chosen, opts };
  }

  function startVfxLoop() {
    if (vfxRaf) return;
    const canvas = $("vfxCanvas"), ctx = canvas.getContext("2d");
    function tick() {
      if (!$("battleScreen").classList.contains("active")) { vfxRaf = null; return; }
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      vfxBeams = vfxBeams.filter((b) => b.life > 0);
      vfxBeams.forEach((b) => {
        b.life -= 0.04; const a = Math.max(0, b.life);
        ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = b.color; ctx.lineWidth = 20 * a + 4; ctx.lineCap = "round"; ctx.shadowColor = b.color; ctx.shadowBlur = 24;
        ctx.beginPath(); ctx.moveTo(b.x1 * w, b.y * h); ctx.lineTo(b.x2 * w, b.y * h); ctx.stroke();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 5 * a + 1; ctx.stroke(); ctx.restore();
      });
      vfxRings = vfxRings.filter((r) => r.life > 0);
      vfxRings.forEach((r) => {
        r.life -= 0.035; r.rad += r.spd;
        ctx.save(); ctx.globalAlpha = Math.max(0, r.life); ctx.strokeStyle = r.color; ctx.lineWidth = 4 * r.life + 1;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) { const ag = (Math.PI / 3) * i - Math.PI / 6; const px = r.x * w + Math.cos(ag) * r.rad, py = r.y * h + Math.sin(ag) * r.rad; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
        ctx.closePath(); ctx.stroke(); ctx.restore();
      });
      vfxParticles = vfxParticles.filter((p) => p.life > 0);
      vfxParticles.forEach((p) => {
        p.life -= 0.03; p.x += p.vx; p.y += p.vy;
        ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.sz * p.life + 1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      });
      vfxRaf = requestAnimationFrame(tick);
    }
    vfxRaf = requestAnimationFrame(tick);
  }
  function fireVfx(fromLeft, color, big) {
    const x1 = fromLeft ? 0.34 : 0.68, x2 = fromLeft ? 0.67 : 0.33, y = 0.62;
    vfxBeams.push({ x1, x2, y, color, life: 1 });
    vfxRings.push({ x: x2, y, rad: 14, spd: big ? 9 : 5, color, life: 1 });
    for (let i = 0; i < (big ? 30 : 16); i++) {
      const a = Math.random() * Math.PI * 2, s = 0.005 + Math.random() * 0.008;
      vfxParticles.push({ x: x2, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, sz: big ? 6 : 4, color: i % 3 === 0 ? "#fff" : color, life: 1 });
    }
  }

  function startBattle(pathId, lv, isBoss) {
    const pathObj = window.CAMPAIGN.find((p) => p.id === pathId) || window.CAMPAIGN[0];
    const node = !isBoss ? pathObj.nodes[lv - 1] : null;
    const terrainId = isBoss ? "boss_spire" : (node.terrain || "plateau");
    const rolesPool = isBoss ? pathObj.bossRoles.slice() : node.roles.slice();
    if (!rolesPool.includes(state.heroRole)) rolesPool.unshift(state.heroRole);
    const enemyIds = isBoss ? [pathObj.bossId] : node.enemies.slice();
    const hitsNeeded = isBoss ? Math.max(3, pathObj.bossRounds - techBonuses().bossDmgBonus) : Math.min(4, Math.max(2, 1 + Math.ceil(lv / 4)));

    battle = { pathObj, lv, isBoss, terrainId, rolesPool, enemyIds, playerShields: 3, enemyShields: 3, hitsNeeded, hitsDone: 0, turnIndex: 0, enemyStarts: false, busy: false, currentQ: null, currentRole: null, timerId: null };
    $("arenaBg").src = isBoss ? "assets/bg-boss-arena.jpg" : "assets/bg-path-arena.jpg";
    $("stagePill").textContent = isBoss ? `${pathObj.cellName} • LV 11 BOSS` : `${pathObj.title} • LV ${lv}`;
    $("stagePill").classList.toggle("boss", isBoss);
    $("bossHpWrap").classList.toggle("show", isBoss);
    $("bossHpFill").style.width = "100%";

    const terr = RULESET.terrains[terrainId] || RULESET.terrains.plateau;
    const npcRole = rolesPool.find((r) => r !== state.heroRole) || rolesPool[0];
    const mult = rewardMult(state.heroRole);
    $("combatPreview").innerHTML = `
      <span class="up-chip cyan">${terr.name}</span>
      <span class="up-chip gold">${metaOf(npcRole).short} NPC ${Math.round(npcAccuracy(npcRole, terrainId) * 100)}%</span>
      <span class="up-chip gold">Win ★+${Math.round((isBoss ? pathObj.bossReward.stars : node.reward.stars) * mult)}</span>
    `;
    $("qPopup").classList.add("hidden");
    $("turnChoiceTitle").textContent = isBoss ? "LV 11 BOSS WAR • WHO STARTS?" : "WHO STARTS FIRST?";
    $("turnChoiceBox").classList.remove("hidden");

    renderShields(); renderArenaChars(); renderArenaSquad();
    showScreen("battleScreen"); startVfxLoop();
  }

  function renderShields() {
    if (!battle) return;
    $("playerShields").innerHTML = [0, 1, 2].map((i) => `<div class="shield-orb player ${i >= battle.playerShields ? "cracked" : ""}"></div>`).join("");
    $("enemyShields").innerHTML = [0, 1, 2].map((i) => `<div class="shield-orb enemy ${i >= battle.enemyShields ? "cracked" : ""}"></div>`).join("");
    if (battle.isBoss) $("bossHpFill").style.width = `${Math.max(0, Math.round(((battle.hitsNeeded - battle.hitsDone) / battle.hitsNeeded) * 100))}%`;
  }
  function renderArenaChars() {
    const floor = $("arenaFloor"); floor.innerHTML = "";
    const allies = [state.heroRole]; battle.rolesPool.forEach((r) => { if (!allies.includes(r) && allies.length < 3) allies.push(r); });
    const lp = [{ left: "11%", bottom: "14.5%", cls: "is-hero" }, { left: "21%", bottom: "22.5%", cls: "back" }, { left: "3%", bottom: "21.5%", cls: "back" }];
    allies.forEach((r, i) => {
      const m = metaOf(r), pos = lp[i], d = document.createElement("div");
      d.className = `char-slot ${pos.cls}`; d.id = `ally-${r}`; d.style.left = pos.left; d.style.bottom = pos.bottom;
      d.innerHTML = `<div class="char-bubble" id="bubble-${r}"></div><img src="${m.sprite}" alt="${m.short}" /><span class="char-plate">${r === state.heroRole ? "HERO • " : ""}${m.short} LV.${state.levels[r] || 1}</span>`;
      floor.appendChild(d);
    });
    if (battle.isBoss) {
      const bm = ENEMY_META[battle.enemyIds[0]], d = document.createElement("div");
      d.className = "char-slot boss-slot"; d.id = "enemy-0"; d.style.right = "8%"; d.style.bottom = "12.5%";
      d.innerHTML = `<div class="char-bubble enemy" id="bubble-enemy-0"></div><img src="${bm.sprite}" alt="${bm.name}" /><span class="char-plate" style="border-color:#ff5268;color:#ffb8c2;">LV 11 BOSS</span>`;
      floor.appendChild(d);
    } else {
      const rp = [{ right: "14%", bottom: "14.5%", cls: "" }, { right: "23%", bottom: "22.5%", cls: "back" }, { right: "4%", bottom: "21.5%", cls: "back" }];
      battle.enemyIds.slice(0, 3).forEach((eid, i) => {
        const em = ENEMY_META[eid] || ENEMY_META.tech, pos = rp[i], d = document.createElement("div");
        d.className = `char-slot ${pos.cls}`; d.id = `enemy-${i}`; d.style.right = pos.right; d.style.bottom = pos.bottom;
        d.innerHTML = `<div class="char-bubble enemy" id="bubble-enemy-${i}"></div><img src="${em.sprite}" alt="${em.name}" /><span class="char-plate" style="border-color:${em.color};">${em.name}</span>`;
        floor.appendChild(d);
      });
    }
  }
  function renderArenaSquad() {
    const bar = $("arenaSquadBar"); bar.innerHTML = "";
    [state.heroRole, "ChemicalEngineer", "AerospaceRobotics", "Developer"].filter((v, i, a) => a.indexOf(v) === i).slice(0, 4).forEach((r) => {
      const m = metaOf(r), d = document.createElement("div");
      d.className = `mini-chip ${r === state.heroRole ? "hero" : ""} ${state.unlocked[r] ? "" : "locked"}`;
      d.innerHTML = `<div class="mini-chip-img"><img src="${m.portrait}" alt="${m.short}" /></div><span>${m.short} LV.${state.levels[r] || 1}</span>`;
      bar.appendChild(d);
    });
  }
  function clearBubbles() { document.querySelectorAll(".char-bubble").forEach((b) => b.classList.remove("show")); }
  function ensureAlly(r) {
    let s = $(`ally-${r}`); if (s) return s;
    const m = metaOf(r); s = document.createElement("div"); s.className = "char-slot"; s.id = `ally-${r}`; s.style.left = "20%"; s.style.bottom = "17%";
    s.innerHTML = `<div class="char-bubble" id="bubble-${r}"></div><img src="${m.sprite}" alt="${m.short}" /><span class="char-plate">${m.short} LV.${state.levels[r] || 1}</span>`;
    $("arenaFloor").appendChild(s); return s;
  }

  function nextTurn() {
    if (!battle) return;
    if (battle.hitsDone >= battle.hitsNeeded || battle.enemyShields <= 0) return endBattle(true);
    if (battle.playerShields <= 0) return endBattle(false);
    let r = state.heroRole;
    if (battle.turnIndex === 0) r = battle.enemyStarts ? (battle.rolesPool.find((x) => x !== state.heroRole) || "ChemicalEngineer") : state.heroRole;
    else if (battle.turnIndex % 2 !== (battle.enemyStarts ? 1 : 0)) {
      const others = battle.rolesPool.filter((x) => x !== state.heroRole);
      r = others.length ? others[Math.floor(Math.random() * others.length)] : state.heroRole;
    }
    const isPlayer = r === state.heroRole, q = pickQuestion(r, battle.lv, battle.isBoss), m = metaOf(r);
    battle.currentRole = r; battle.currentQ = q; battle.busy = false;
    clearBubbles();
    document.querySelectorAll(".char-slot").forEach((e) => e.classList.remove("active-glow", "lunge-right", "lunge-left", "hit"));
    $("qText").textContent = q.prompt;
    $("qPopup").classList.remove("hidden");
    $("qPopup").classList.toggle("npc-mode", !isPlayer);

    if (isPlayer) {
      $("qBadge").textContent = `${m.short} • YOUR TURN`;
      $("qOpts").style.display = "grid"; $("qReadonlyNote").style.display = "none"; $("qOpts").innerHTML = "";
      q.opts.forEach((opt) => {
        const b = document.createElement("button"); b.type = "button"; b.className = "q-opt"; b.textContent = opt;
        b.onclick = () => {
          if (battle.busy) return; battle.busy = true;
          const ok = opt === q.correct;
          document.querySelectorAll(".q-opt").forEach((x) => { x.disabled = true; if (x.textContent === q.correct) x.classList.add("correct"); });
          if (!ok) b.classList.add("wrong");
          resolveClash(ok, r, ok ? q.npcCallout : "Blocked!");
        };
        $("qOpts").appendChild(b);
      });
      const hs = $(`ally-${r}`); if (hs) hs.classList.add("active-glow");
    } else {
      $("qBadge").textContent = `🔒 LOCKED • NPC TURN • ${m.short}`;
      $("qOpts").style.display = "none"; $("qOpts").innerHTML = "";
      $("qReadonlyNote").style.display = "block";
      $("qReadonlyNote").textContent = `${fullName(r).toUpperCase()} NPC ANSWERING…`;
      const ns = ensureAlly(r); ns.classList.add("active-glow", "lunge-right");
      const bb = $(`bubble-${r}`); if (bb) { bb.className = "char-bubble show"; bb.textContent = "Analyzing…"; }
      battle.busy = true;
      battle.timerId = setTimeout(() => {
        if (!battle) return;
        const ok = Math.random() < npcAccuracy(r, battle.terrainId);
        $("qReadonlyNote").textContent = ok ? `${m.short} NPC ANSWERED: ${q.correct}` : `${m.short} NPC MISSED • ENEMY COUNTERS`;
        resolveClash(ok, r, ok ? `NPC: ${q.npcCallout}` : `NPC: ${q.missCallout || "Missed!"}`);
      }, 1050);
    }
  }

  function resolveClash(ok, r, text) {
    if (!battle) return;
    const as = ensureAlly(r), es = $("enemy-0"), bb = $(`bubble-${r}`), eb = $("bubble-enemy-0"), m = metaOf(r);
    clearBubbles();
    if (ok) {
      sfx.beam(); as.classList.add("lunge-right");
      if (bb) { bb.className = "char-bubble show"; bb.textContent = text; }
      fireVfx(true, m.color, battle.isBoss && battle.hitsDone + 1 >= battle.hitsNeeded);
      setTimeout(() => {
        if (!battle) return; sfx.hit(); $("battleScreen").classList.add("arena-shake"); setTimeout(() => $("battleScreen").classList.remove("arena-shake"), 340);
        if (es) es.classList.add("hit");
        battle.hitsDone += 1;
        if (!battle.isBoss || battle.hitsDone >= Math.ceil(battle.hitsNeeded * (3 - battle.enemyShields + 1) / 3)) battle.enemyShields = Math.max(0, battle.enemyShields - 1);
        renderShields();
      }, 180);
    } else {
      const saved = Math.random() < shieldSaveChance(r);
      if (bb) { bb.className = "char-bubble miss show"; bb.textContent = text; }
      if (es) es.classList.add("lunge-left");
      fireVfx(false, saved ? "#38e1ff" : "#ff445d", false);
      setTimeout(() => {
        if (!battle) return; clearBubbles();
        if (saved) { sfx.save(); if (bb) { bb.className = "char-bubble show"; bb.textContent = "Shield Saved!"; } }
        else { sfx.crack(); as.classList.add("hit"); if (eb) { eb.className = "char-bubble enemy show"; eb.textContent = "Counter!"; } battle.playerShields = Math.max(0, battle.playerShields - 1); }
        renderShields();
      }, 420);
    }
    battle.turnIndex += 1;
    battle.timerId = setTimeout(() => { if (!battle) return; clearBubbles(); nextTurn(); }, 1400);
  }

  function endBattle(won) {
    if (!battle) return; if (battle.timerId) clearTimeout(battle.timerId);
    $("qPopup").classList.add("hidden");
    const { pathObj, lv, isBoss } = battle;
    const btns = $("resultBtns"); btns.innerHTML = "";
    if (won) {
      const mult = rewardMult(state.heroRole); let stars = 0, acad = 0, msg = "";
      if (isBoss) {
        sfx.bossWin(); fireVfx(true, "#ffd452", true);
        const first = !state.bossDefeated[pathObj.id];
        state.bossDefeated[pathObj.id] = true;
        // Convert Boss Citadel & its path tiles to Player territory!
        Object.values(state.tiles).forEach((t) => { if (t.pathId === pathObj.id) t.owner = "player"; });
        state.units = state.units.filter((u) => !(u.owner === (pathObj.id === "path1" ? "crimson" : "obsidian")));
        stars = Math.round((first ? pathObj.bossReward.stars : 50) * mult);
        acad = Math.round((first ? pathObj.bossReward.acad : 75) * mult);
        $("resultTitle").textContent = "CITADEL CONQUERED!"; $("resultTitle").className = "result-title";
        msg = `${pathObj.cellName} JOINED SOLAR HIVE`;
      } else {
        sfx.win();
        const node = pathObj.nodes[lv - 1], first = lv > (state.pathCleared[pathObj.id] || 0);
        if (first) {
          state.pathCleared[pathObj.id] = lv;
          const coord = (pathObj.id === "path1" ? BP.path1 : BP.path2)[lv - 1];
          if (coord && state.tiles[HEX.key(coord.q, coord.r)]) state.tiles[HEX.key(coord.q, coord.r)].owner = "player";
        }
        stars = Math.round((first ? node.reward.stars : 10) * mult);
        acad = Math.round((first ? node.reward.acad + (node.acadBonus || 0) : 15) * mult);
        if (node.unlock && !state.unlocked[node.unlock]) { state.unlocked[node.unlock] = true; spawnPlayerUnit(node.unlock); msg = `+${fullName(node.unlock).toUpperCase()} JOINED!`; }
        $("resultTitle").textContent = `LV ${lv} CLEARED`; $("resultTitle").className = "result-title";
        if (!msg) msg = lv === 10 ? "LV 11 BOSS CITADEL UNLOCKED!" : `${pathObj.title} • ${state.pathCleared[pathObj.id]}/10`;
      }
      state.stars += stars; state.acad += acad; state.turn += 1; saveState();
      $("resultSub").textContent = msg;
      $("resultRewards").innerHTML = `<div class="reward-chip">★ +${stars}</div><div class="reward-chip">⚛ +${acad}</div>`;
      const wm = document.createElement("button"); wm.className = "act-btn"; wm.textContent = "WORLD MAP"; wm.onclick = () => { closeModals(); showScreen("worldScreen"); };
      const nx = document.createElement("button"); nx.className = "act-btn primary";
      if (!isBoss && lv < 10) { nx.textContent = `PLAY LV ${lv + 1}`; nx.onclick = () => { closeModals(); startBattle(pathObj.id, lv + 1, false); }; }
      else if (!isBoss && lv === 10) { nx.textContent = "BOSS LV 11"; nx.className = "act-btn danger"; nx.onclick = () => { closeModals(); startBattle(pathObj.id, 11, true); }; }
      else { nx.textContent = "CONTINUE"; nx.onclick = () => { closeModals(); showScreen("worldScreen"); }; }
      btns.append(wm, nx);
    } else {
      sfx.lose();
      $("resultTitle").textContent = isBoss ? "BOSS REPELLED" : "SHIELDS BROKEN"; $("resultTitle").className = "result-title lose";
      $("resultSub").textContent = isBoss ? "RETRY FROM LV 11 BOSS WAR" : `RETRY LV ${lv} • UPGRADE NPCs OR TECH`;
      $("resultRewards").innerHTML = `<div class="reward-chip">0 / 3 SHIELDS</div>`;
      const wm = document.createElement("button"); wm.className = "act-btn"; wm.textContent = "WORLD MAP"; wm.onclick = () => { closeModals(); showScreen("worldScreen"); };
      const rt = document.createElement("button"); rt.className = `act-btn ${isBoss ? "danger" : "primary"}`; rt.textContent = isBoss ? "RETRY LV 11" : `RETRY LV ${lv}`;
      rt.onclick = () => { closeModals(); startBattle(pathObj.id, lv, isBoss); };
      btns.append(wm, rt);
    }
    $("resultModal").classList.add("open");
  }

  function closeModals() {
    ["techModal", "armyModal", "cityModal", "overviewModal", "pediaModal", "menuModal", "resultModal", "explainModal"].forEach((id) => $(id).classList.remove("open"));
  }

  function init() {
    $("btnTech").onclick = openTechModal;
    $("tbTechPill").onclick = openTechModal;
    $("btnArmy").onclick = openArmyModal;
    $("btnOverview").onclick = openOverviewModal;
    $("btnMenu").onclick = () => { sfx.tap(); $("btnToggleMute").textContent = `🔊 SOUND: ${state.muted ? "OFF" : "ON"}`; $("menuModal").classList.add("open"); };
    $("btnOpenPedia").onclick = () => { closeModals(); openPediaModal(); };
    $("btnToggleMute").onclick = () => { state.muted = !state.muted; saveState(); $("btnToggleMute").textContent = `🔊 SOUND: ${state.muted ? "OFF" : "ON"}`; };
    $("btnResetGame").onclick = () => { if (confirm("Start a new MindIsles game?")) { localStorage.removeItem(SAVE_KEY); state = defaultState(); closeModals(); centerOnHex(0, 0); refreshTopBar(); renderUnitTilePanel(); drawWorld(); } };
    ["CloseTech", "CloseArmy", "CloseCity", "CloseOverview", "ClosePedia", "CloseMenu", "CloseExplain"].forEach((s) => { $("btn" + s).onclick = closeModals; });
    $("btnZoomIn").onclick = () => { cam.zoom = Math.min(1.65, cam.zoom * 1.18); drawWorld(); };
    $("btnZoomOut").onclick = () => { cam.zoom = Math.max(0.55, cam.zoom / 1.18); drawWorld(); };
    $("btnRecenter").onclick = () => { const h = state.units.find((u) => u.owner === "player" && u.role === state.heroRole); centerOnHex(h ? h.q : 0, h ? h.r : 0); };
    $("btnYouFirst").onclick = () => { $("turnChoiceBox").classList.add("hidden"); battle.enemyStarts = false; nextTurn(); };
    $("btnEnemyFirst").onclick = () => { $("turnChoiceBox").classList.add("hidden"); battle.enemyStarts = true; nextTurn(); };
    $("btnLeaveBattle").onclick = () => { if (battle && battle.timerId) clearTimeout(battle.timerId); battle = null; showScreen("worldScreen"); };
    $("btnExplain").onclick = () => {
      if (battle && battle.currentQ) { $("explainTitle").textContent = `${metaOf(battle.currentRole).short} INSIGHT`; $("explainBody").textContent = battle.currentQ.explain; }
      else { $("explainTitle").textContent = "MINDISLES 4X"; $("explainBody").textContent = "Move your Hero & NPC units across the hex world to push back Fog of War, claim Ancient Ruins, build Improvements, research Techs, and clear Path 1–10 to conquer LV 11 Boss Citadels!"; }
      $("explainModal").classList.add("open");
    };

    bindWorldInput();
    window.addEventListener("resize", drawWorld);
    centerOnHex(0, 0);
    refreshTopBar();
    renderUnitTilePanel();
    drawWorld();
  }

  init();
})();
