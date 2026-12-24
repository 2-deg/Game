/* MindIsles v4 — Unciv-Inspired Hex Strategy + Visual Campaign Engine
 * Data-driven Rulesets (Terrains, Improvements, Tech Tree, Promotions, Eras),
 * 3-State Fog of War, Turn Loop, Pre-Battle Combat Preview, 10-Level Paths,
 * LV 11 Boss Wars, and Hero + NPC Turn-Based Role-Lock Clashes.
 */
(function () {
  "use strict";

  const SAVE_KEY = "mindisles_v3_save";
  const CAMPAIGN = window.CAMPAIGN || [];
  const CHAR_META = window.CHAR_META || {};
  const ENEMY_META = window.ENEMY_META || {};
  const RULESET = window.RULESET || { eras: [], terrains: {}, improvements: [], techs: [], promotions: [] };
  const CORE_ROSTER = window.CORE_ROSTER || ["Mathematician", "ChemicalEngineer", "Developer", "Debugger", "AerospaceRobotics", "Physicist", "CExpert", "JavaExpert"];
  const ROLE_BY_ID = window.ROLE_BY_ID || {};

  function defaultState() {
    return {
      turn: 1,
      stars: 60,
      acad: 120,
      muted: false,
      heroRole: "Mathematician",
      unlocked: { Mathematician: true, ChemicalEngineer: true },
      levels: { Mathematician: 2, ChemicalEngineer: 1, Developer: 1, Debugger: 1, AerospaceRobotics: 1, Physicist: 1, CExpert: 1, JavaExpert: 1 },
      pathCleared: { path1: 0, path2: 0 },
      bossDefeated: { path1: false, path2: false },
      activePathId: "path1",
      techs: {},        // { techId: true }
      improvements: {}, // { impId: true }
      seenQ: {}
    };
  }

  let state = loadState();
  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        ...base,
        ...parsed,
        unlocked: { ...base.unlocked, ...(parsed.unlocked || {}) },
        levels: { ...base.levels, ...(parsed.levels || {}) },
        pathCleared: { ...base.pathCleared, ...(parsed.pathCleared || {}) },
        bossDefeated: { ...base.bossDefeated, ...(parsed.bossDefeated || {}) },
        techs: parsed.techs || {},
        improvements: parsed.improvements || {},
        seenQ: parsed.seenQ || {}
      };
    } catch (_) {
      return defaultState();
    }
  }
  function saveState() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  // ====== AUDIO SYNTH ======
  let audioCtx = null;
  function tone(freq, dur, type, vol, endFreq) {
    if (state.muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const t = audioCtx.currentTime;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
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
    tap: () => tone(520, 0.08, "sine", 0.06, 680),
    turn: () => { tone(392, 0.1, "triangle", 0.06); setTimeout(() => tone(523, 0.14, "triangle", 0.06), 75); },
    beam: () => tone(320, 0.24, "sawtooth", 0.055, 780),
    hit: () => tone(190, 0.22, "triangle", 0.09, 70),
    save: () => { tone(660, 0.12, "sine", 0.07, 880); },
    crack: () => tone(160, 0.3, "square", 0.055, 55),
    win: () => { tone(523, 0.14, "triangle", 0.08); setTimeout(() => tone(659, 0.14, "triangle", 0.08), 110); setTimeout(() => tone(784, 0.28, "triangle", 0.09), 220); },
    bossWin: () => { [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.26, "triangle", 0.09), i * 100)); },
    lose: () => { tone(260, 0.2, "sawtooth", 0.06, 180); setTimeout(() => tone(170, 0.35, "sawtooth", 0.06, 95), 180); }
  };

  // ====== UNCIV RULESET CALCULATORS ======
  const $ = (id) => document.getElementById(id);
  function metaOf(roleId) { return CHAR_META[roleId] || CHAR_META.Mathematician; }
  function roleFullName(roleId) {
    return (ROLE_BY_ID[roleId] && ROLE_BY_ID[roleId].name) || metaOf(roleId).short || roleId;
  }
  function shortLabel(roleId) {
    return roleFullName(roleId).replace(" / Robotics Engineer", "").replace(" Engineer", "");
  }
  function currentEra() {
    const count = Object.keys(state.techs).filter((k) => state.techs[k]).length;
    let era = RULESET.eras[0];
    RULESET.eras.forEach((e) => { if (count >= e.reqTechs) era = e; });
    return era || { name: "Era I", color: "#ffb52e" };
  }
  function techBonuses() {
    const b = { npcAcc: 0, starMult: 0, acadMult: 0, shieldSave: 0, bossDmgBonus: 0 };
    RULESET.techs.forEach((t) => {
      if (state.techs[t.id] && t.bonus) {
        Object.keys(t.bonus).forEach((k) => { b[k] = (b[k] || 0) + t.bonus[k]; });
      }
    });
    return b;
  }
  function improvementBonuses() {
    const b = { stars: 0, acad: 0, npcAcc: 0, shieldSave: 0 };
    RULESET.improvements.forEach((imp) => {
      if (state.improvements[imp.id]) {
        b.stars += imp.yields.stars || 0;
        b.acad += imp.yields.acad || 0;
        b.npcAcc += imp.npcAccBonus || 0;
        b.shieldSave += imp.shieldSaveBonus || 0;
      }
    });
    return b;
  }
  function unitPromotions(roleId) {
    const lv = state.levels[roleId] || 1;
    return RULESET.promotions.filter((p) => lv >= p.reqLv);
  }
  function computeYields() {
    const tb = techBonuses();
    const ib = improvementBonuses();
    let stars = (RULESET.terrains.plateau ? RULESET.terrains.plateau.yields.stars : 6) + ib.stars;
    let acad = (RULESET.terrains.plateau ? RULESET.terrains.plateau.yields.acad : 8) + ib.acad;
    CAMPAIGN.forEach((p) => {
      if (state.bossDefeated[p.id] && RULESET.terrains.boss_spire) {
        stars += RULESET.terrains.boss_spire.yields.stars;
        acad += RULESET.terrains.boss_spire.yields.acad;
      }
    });
    stars = Math.round(stars * (1 + tb.starMult));
    acad = Math.round(acad * (1 + tb.acadMult));
    return { stars, acad };
  }
  function npcAccuracy(roleId, terrainId) {
    const base = !state.unlocked[roleId] ? 44 : Math.min(92, 60 + ((state.levels[roleId] || 1) - 1) * 4);
    const tb = techBonuses();
    const ib = improvementBonuses();
    const promo = unitPromotions(roleId).reduce((acc, p) => acc + (p.npcAcc || 0), 0);
    const terr = (terrainId && RULESET.terrains[terrainId] ? RULESET.terrains[terrainId].npcAccBonus : 0);
    return Math.min(0.98, (base + tb.npcAcc + ib.npcAcc + promo + terr) / 100);
  }
  function totalShieldSave(roleId) {
    const tb = techBonuses();
    const ib = improvementBonuses();
    const promo = unitPromotions(roleId).reduce((acc, p) => acc + (p.shieldSave || 0), 0);
    return Math.min(0.55, tb.shieldSave + ib.shieldSave + promo);
  }
  function rewardMultiplier(roleId) {
    const promo = unitPromotions(roleId).reduce((acc, p) => acc + (p.rewardBonus || 0), 0);
    return 1 + promo;
  }
  function upgradeCost(lv) { return { stars: 15 + lv * 14, acad: 30 + lv * 28 }; }
  function activePathObj() { return CAMPAIGN.find((p) => p.id === state.activePathId) || CAMPAIGN[0]; }
  function currentPlayTarget(pathObj) {
    const c = state.pathCleared[pathObj.id] || 0;
    return c < 10 ? { isBoss: false, lv: c + 1 } : { isBoss: true, lv: 11 };
  }
  function isPathVisible(pathIdx) {
    if (pathIdx === 0) return true;
    const prev = CAMPAIGN[pathIdx - 1];
    return !!(prev && state.bossDefeated[prev.id]);
  }
  function showScreen(id) {
    ["mapScreen", "pathScreen", "battleScreen"].forEach((s) => $(s).classList.toggle("active", s === id));
    if (id === "mapScreen") { renderMap(); startFogLoop(); }
    if (id === "pathScreen") renderPathBar(activePathObj());
  }

  // Strictly escalating question selector (EASY on LV 1 -> HARD on LV 10 & LV 11 Boss!)
  function pickQuestion(roleId, levelNum, isBoss) {
    const m = metaOf(roleId);
    const shortPool = (window.SHORT_Q && window.SHORT_Q[roleId]) || [];
    const tierIdx = isBoss ? Math.min(shortPool.length - 1, 4) : Math.min(shortPool.length - 1, Math.floor((Math.max(1, levelNum) - 1) / 2));
    const candidates = [];

    if (shortPool.length) {
      // Pick strictly from matching difficulty tier (or adjacent tier for freshness)
      const idxs = isBoss ? [tierIdx, Math.max(0, tierIdx - 1)] : [tierIdx];
      if (!isBoss && levelNum >= 5 && tierIdx + 1 < shortPool.length) idxs.push(tierIdx + 1);
      idxs.forEach((idx) => {
        const item = shortPool[idx];
        if (!item) return;
        candidates.push({
          key: `S_${roleId}_${idx}`,
          prompt: item.q,
          correct: item.a,
          wrongs: item.w.slice(0, 3),
          npcCallout: item.npc || m.callout,
          missCallout: item.miss || m.missCallout || "Missed!",
          tip: item.tip || "",
          explain: `${item.q} → ${item.a}. ${item.tip || ""}`
        });
      });
    }

    // Add concise matching-level repo QB question for variety & deep mastery
    const qbPool = (window.QB && window.QB[roleId]) || [];
    const qIdx = isBoss ? qbPool.length - 1 : Math.max(0, Math.min(qbPool.length - 1, levelNum - 1));
    const raw = qbPool[qIdx];
    if (raw) {
      const t = Array.isArray(raw[0]) ? raw[0] : raw;
      if (t && typeof t[0] === "string" && t[0].length <= 98 && String(t[1]).length <= 36) {
        candidates.push({
          key: `Q_${roleId}_${qIdx}`,
          prompt: t[0],
          correct: String(t[1]),
          wrongs: [String(t[2]), String(t[3]), String(t[4])],
          npcCallout: m.callout,
          missCallout: m.missCallout || "Missed!",
          tip: String(t[5] || ""),
          explain: String(t[8] || t[5] || t[1])
        });
      }
    }

    if (!candidates.length) {
      return {
        key: "FB",
        prompt: "2 + 3 × 4 = ?",
        correct: "14",
        wrongs: ["20", "24", "9"],
        opts: ["14", "20", "24", "9"],
        npcCallout: "14!",
        missCallout: "Order Slip…",
        tip: "Multiply before add.",
        explain: "3 × 4 = 12, then 2 + 12 = 14."
      };
    }

    const seen = state.seenQ[roleId] || [];
    let fresh = candidates.filter((c) => !seen.includes(c.key));
    if (!fresh.length) {
      state.seenQ[roleId] = [];
      fresh = candidates;
    }
    const chosen = fresh[Math.floor(Math.random() * fresh.length)];
    state.seenQ[roleId] = [...(state.seenQ[roleId] || []).slice(-4), chosen.key];
    saveState();

    const opts = [chosen.correct, ...chosen.wrongs];
    for (let i = opts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [opts[i], opts[j]] = [opts[j], opts[i]];
    }
    return { ...chosen, opts };
  }

  // ====== HUD REFRESH ======
  function refreshHud() {
    const hm = metaOf(state.heroRole);
    const y = computeYields();
    const era = currentEra();
    $("hudHeroImg").src = hm.portrait;
    $("hudHeroLv").textContent = `HERO LV.${state.levels[state.heroRole] || 1}`;
    $("hudHeroName").textContent = shortLabel(state.heroRole);
    $("hudStars").textContent = String(state.stars);
    $("hudAcad").textContent = String(state.acad);
    $("hudStarYield").textContent = `+${y.stars}`;
    $("hudAcadYield").textContent = `+${y.acad}`;
    $("hudEra").textContent = era.name.split("•")[0].trim().toUpperCase();
    $("hudEra").style.color = era.color;
    $("hudTurn").textContent = `TURN ${state.turn}`;
    $("btnMute").textContent = state.muted ? "🔇" : "🔊";
  }

  function spawnFloatYield(xPct, yPct, text) {
    const layer = $("mapFloatYields");
    if (!layer) return;
    const el = document.createElement("div");
    el.className = "float-yield";
    el.style.left = xPct + "%";
    el.style.top = yPct + "%";
    el.textContent = text;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1400);
  }

  function advanceTurn() {
    sfx.turn();
    const y = computeYields();
    state.turn += 1;
    state.stars += y.stars;
    state.acad += y.acad;
    saveState();
    refreshHud();
    spawnFloatYield(CAMPAIGN[0].homePos.x, CAMPAIGN[0].homePos.y - 8, `+${y.stars} ★  +${y.acad} ⚛`);
    CAMPAIGN.forEach((p) => {
      if (state.bossDefeated[p.id]) {
        spawnFloatYield(p.bossPos.x, p.bossPos.y - 8, `+${RULESET.terrains.boss_spire.yields.stars} ★  +${RULESET.terrains.boss_spire.yields.acad} ⚛`);
      }
    });
  }

  // ====== SCREEN 1: 3-STATE FOG OF WAR BEEHIVE MAP ======
  function renderMap() {
    refreshHud();
    const nodesEl = $("mapNodes");
    const svgEl = $("mapPathsSvg");
    const homeEl = $("mapHomeSquad");
    nodesEl.innerHTML = "";
    svgEl.innerHTML = "";

    if (state.bossDefeated.path1 && !state.bossDefeated.path2) state.activePathId = "path2";
    const ap = activePathObj();
    const cleared = state.pathCleared[ap.id] || 0;
    const bossDone = !!state.bossDefeated[ap.id];
    $("hudPathStatus").textContent = bossDone ? `${ap.cellName} WON` : (cleared >= 10 ? `${ap.title} • BOSS READY` : `${ap.title} • ${cleared} / 10`);

    const btnPlay = $("btnMapPlay");
    if (cleared >= 10 && !bossDone) {
      btnPlay.textContent = "BOSS WAR • LV 11";
      btnPlay.classList.add("boss");
    } else if (bossDone) {
      btnPlay.textContent = "PLAY PATH";
      btnPlay.classList.remove("boss");
    } else {
      btnPlay.textContent = `PLAY LV ${cleared + 1}`;
      btnPlay.classList.remove("boss");
    }

    const homeBase = CAMPAIGN[0].homePos;
    const hm = metaOf(state.heroRole);
    const unlockedOthers = CORE_ROSTER.filter((r) => r !== state.heroRole && state.unlocked[r]);
    const builtCount = Object.keys(state.improvements).filter((k) => state.improvements[k]).length;
    homeEl.style.left = homeBase.x + "%";
    homeEl.style.top = homeBase.y + "%";
    homeEl.innerHTML = `
      <img src="${hm.sprite}" alt="${hm.short}" />
      ${unlockedOthers[0] ? `<img class="mini" src="${metaOf(unlockedOthers[0]).sprite}" alt="" />` : ""}
      ${unlockedOthers[1] ? `<img class="mini2" src="${metaOf(unlockedOthers[1]).sprite}" alt="" />` : ""}
      ${builtCount > 0 ? `<span class="imp-tag">${builtCount} BUILT</span>` : ""}
    `;

    // Render ONLY visible paths (Unciv 3-state fog: unexplored paths are completely hidden!)
    const svgNS = "http://www.w3.org/2000/svg";
    CAMPAIGN.forEach((p, pIdx) => {
      const visible = isPathVisible(pIdx);
      if (!visible) return; // Zero ghost duplicate labels peeking through fog!

      const pClear = state.pathCleared[p.id] || 0;
      const pBossWon = !!state.bossDefeated[p.id];
      const pts = [p.homePos, ...p.nodes.map((n) => ({ x: n.x, y: n.y })), p.bossPos];

      for (let i = 0; i < pts.length - 1; i++) {
        if (i > pClear + 2) continue;
        const line = document.createElementNS(svgNS, "line");
        line.setAttribute("x1", pts[i].x); line.setAttribute("y1", pts[i].y);
        line.setAttribute("x2", pts[i + 1].x); line.setAttribute("y2", pts[i + 1].y);
        const lit = i < pClear;
        const nextSeg = i === pClear;
        line.setAttribute("stroke", lit ? "#ffc649" : (nextSeg ? "#38e1ff" : "rgba(130,175,220,0.38)"));
        line.setAttribute("stroke-width", lit ? "0.72" : (nextSeg ? "0.52" : "0.34"));
        if (!lit) line.setAttribute("stroke-dasharray", nextSeg ? "1.2 0.8" : "0.9 1.1");
        line.setAttribute("stroke-linecap", "round");
        svgEl.appendChild(line);
      }

      p.nodes.forEach((n) => {
        const isDone = n.lv <= pClear;
        const isActive = n.lv === pClear + 1;
        const isExplored = n.lv === pClear + 2 || n.lv === pClear + 3;
        const isUnexplored = n.lv > pClear + 3;
        const terr = RULESET.terrains[n.terrain];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `map-node ${isDone ? "done" : (isActive ? "active" : "locked")} ${isUnexplored ? "unexplored" : (isExplored ? "explored" : "")}`;
        btn.style.left = n.x + "%";
        btn.style.top = n.y + "%";
        btn.innerHTML = `<div class="hex">${n.lv}</div>${terr ? `<span class="terrain-dot" style="background:${terr.color}" title="${terr.name}"></span>` : ""}${n.badge && !isUnexplored ? `<span class="node-badge">${n.badge}</span>` : ""}`;
        if (isDone || isActive) {
          btn.addEventListener("click", () => {
            sfx.tap();
            state.activePathId = p.id;
            saveState();
            startBattle(p.id, n.lv, false);
          });
        }
        nodesEl.appendChild(btn);
      });

      const bMeta = ENEMY_META[p.bossId];
      const bBtn = document.createElement("button");
      bBtn.type = "button";
      const bossReady = pClear >= 10 && !pBossWon;
      bBtn.className = `map-node boss-node ${pBossWon ? "owned" : (bossReady ? "ready" : "locked")}`;
      bBtn.style.left = p.bossPos.x + "%";
      bBtn.style.top = p.bossPos.y + "%";
      bBtn.innerHTML = `
        <div class="hex"></div>
        ${!pBossWon ? `<img class="boss-sprite" src="${bMeta.sprite}" alt="${bMeta.name}" />` : ""}
        <span class="boss-tag">${pBossWon ? "OWNED" : "LV 11"}</span>
      `;
      if (bossReady || pBossWon) {
        bBtn.addEventListener("click", () => {
          sfx.tap();
          state.activePathId = p.id;
          saveState();
          startBattle(p.id, 11, true);
        });
      }
      nodesEl.appendChild(bBtn);
    });
  }

  let fogRaf = null;
  let fogClouds = [];
  function startFogLoop() {
    const canvas = $("fogCanvas");
    if (!canvas) return;
    if (!fogClouds.length) {
      for (let i = 0; i < 26; i++) {
        fogClouds.push({ x: Math.random(), y: Math.random(), r: 0.11 + Math.random() * 0.12, vx: (Math.random() - 0.5) * 0.008, vy: (Math.random() - 0.5) * 0.004, a: 0.25 + Math.random() * 0.22 });
      }
    }
    if (fogRaf) return;
    const ctx = canvas.getContext("2d");
    function tick() {
      if (!$("mapScreen").classList.contains("active")) { fogRaf = null; return; }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = "rgba(6, 15, 29, 0.72)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "destination-out";
      const punch = (px, py, rad) => {
        const g = ctx.createRadialGradient(px * w, py * h, rad * 0.24, px * w, py * h, rad);
        g.addColorStop(0, "rgba(0,0,0,1)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(px * w, py * h, rad, 0, Math.PI * 2); ctx.fill();
      };
      const baseR = Math.min(w, h) * 0.28;
      punch(0.24, 0.57, baseR * 1.15);
      CAMPAIGN.forEach((p, idx) => {
        if (!isPathVisible(idx)) return;
        const c = state.pathCleared[p.id] || 0;
        p.nodes.slice(0, Math.min(10, c + 3)).forEach((n) => punch(n.x / 100, n.y / 100, baseR * 0.6));
        if (c >= 7 || state.bossDefeated[p.id]) punch(p.bossPos.x / 100, p.bossPos.y / 100, baseR * 0.9);
      });
      ctx.globalCompositeOperation = "source-over";
      fogClouds.forEach((cl) => {
        cl.x = (cl.x + cl.vx + 1) % 1;
        cl.y = (cl.y + cl.vy + 1) % 1;
        const dx = cl.x - 0.24, dy = cl.y - 0.57;
        if (dx * dx + dy * dy < 0.035) return;
        const rad = cl.r * Math.max(w, h);
        const g = ctx.createRadialGradient(cl.x * w, cl.y * h, 0, cl.x * w, cl.y * h, rad);
        g.addColorStop(0, `rgba(20, 44, 68, ${cl.a * 0.42})`);
        g.addColorStop(1, "rgba(10, 24, 42, 0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cl.x * w, cl.y * h, rad, 0, Math.PI * 2); ctx.fill();
      });
      fogRaf = requestAnimationFrame(tick);
    }
    fogRaf = requestAnimationFrame(tick);
  }

  // ====== SCREEN 2: PATH LEVEL BAR ======
  function renderPathBar(pathObj) {
    const cleared = state.pathCleared[pathObj.id] || 0;
    const bossWon = !!state.bossDefeated[pathObj.id];
    const target = currentPlayTarget(pathObj);

    $("pbTitle").textContent = pathObj.title;
    $("pbProg").textContent = bossWon ? "CONQUERED" : `${cleared} / 10`;
    $("pbSub").textContent = `${pathObj.cellName} • LV 11 BOSS`;
    $("pathTrackFill").style.width = `${Math.min(100, (cleared / 10) * 100)}%`;

    const playBtn = $("btnPathPlay");
    if (target.isBoss && !bossWon) { playBtn.textContent = "BOSS WAR • LV 11"; playBtn.classList.add("boss"); }
    else if (bossWon) { playBtn.textContent = "REPLAY BOSS"; playBtn.classList.add("boss"); }
    else { playBtn.textContent = `PLAY LV ${target.lv}`; playBtn.classList.remove("boss"); }

    const track = $("pathTrack");
    track.querySelectorAll(".pnode").forEach((el) => el.remove());

    const home = document.createElement("button");
    home.type = "button"; home.className = "pnode home";
    home.innerHTML = `<div class="pnode-hex">HOME</div><span class="pnode-lbl">BASE</span>`;
    home.addEventListener("click", () => { sfx.tap(); showScreen("mapScreen"); });
    track.appendChild(home);

    pathObj.nodes.forEach((n) => {
      const done = n.lv <= cleared;
      const active = n.lv === cleared + 1 && !bossWon;
      const b = document.createElement("button");
      b.type = "button";
      b.className = `pnode ${done ? "done" : (active ? "active" : "locked")}`;
      let topHtml = "";
      if (active) topHtml = `<div class="pnode-hero-pin"><img src="${metaOf(state.heroRole).portrait}" alt="Hero" /></div>`;
      else if (n.badge) {
        const isGold = n.badge === "UNLOCK" || n.badge === "+ACAD";
        const iconHtml = n.unlock ? `<img src="${metaOf(n.unlock).portrait}" alt="" />` : (n.badge === "+ACAD" ? "⚛" : "🔑");
        topHtml = `<div class="pnode-milestone ${isGold ? "gold" : ""}"><div class="m-icon">${iconHtml}</div><span>${n.badge}</span></div>`;
      }
      b.innerHTML = `${topHtml}<div class="pnode-hex">${n.lv}</div>${active ? `<span class="pnode-lbl">ACTIVE</span>` : ""}`;
      if (done || active) b.addEventListener("click", () => { sfx.tap(); startBattle(pathObj.id, n.lv, false); });
      track.appendChild(b);
    });

    const bMeta = ENEMY_META[pathObj.bossId];
    const boss = document.createElement("button");
    boss.type = "button";
    const bossReady = cleared >= 10 && !bossWon;
    boss.className = `pnode boss ${bossWon ? "owned" : (bossReady ? "active" : "")}`;
    boss.innerHTML = `<div class="pnode-hex"><img src="${bMeta.portrait}" alt="${bMeta.name}" /></div><span class="pnode-lbl">${bossWon ? "OWNED" : "LV 11"}</span>`;
    if (bossReady || bossWon) boss.addEventListener("click", () => { sfx.tap(); startBattle(pathObj.id, 11, true); });
    track.appendChild(boss);
  }

  // ====== ACADEMIA TECH TREE MODAL (Unciv-inspired!) ======
  function openTechModal() {
    sfx.tap();
    const board = $("techBoard");
    const svg = $("techLinesSvg");
    board.querySelectorAll(".tech-node").forEach((el) => el.remove());
    svg.innerHTML = "";

    const coords = (t) => ({ x: 17 + t.col * 33, y: 20 + t.row * 30 });
    const byId = {};
    RULESET.techs.forEach((t) => { byId[t.id] = t; });

    const svgNS = "http://www.w3.org/2000/svg";
    RULESET.techs.forEach((t) => {
      const to = coords(t);
      t.prereqs.forEach((pid) => {
        const pt = byId[pid];
        if (!pt) return;
        const from = coords(pt);
        const line = document.createElementNS(svgNS, "line");
        line.setAttribute("x1", from.x); line.setAttribute("y1", from.y);
        line.setAttribute("x2", to.x); line.setAttribute("y2", to.y);
        const done = state.techs[pid] && state.techs[t.id];
        const avail = state.techs[pid];
        line.setAttribute("stroke", done ? "#ffb52e" : (avail ? "#38e1ff" : "rgba(120,165,215,0.28)"));
        line.setAttribute("stroke-width", done ? "0.9" : "0.6");
        svg.appendChild(line);
      });
    });

    RULESET.techs.forEach((t) => {
      const p = coords(t);
      const done = !!state.techs[t.id];
      const prereqsOk = t.prereqs.every((pid) => !!state.techs[pid]);
      const canBuy = !done && prereqsOk && state.acad >= t.costAcad;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tech-node ${done ? "done" : (canBuy ? "avail" : "")}`;
      btn.style.left = p.x + "%";
      btn.style.top = p.y + "%";
      btn.disabled = done || !canBuy;
      btn.innerHTML = `<strong>${t.name}</strong><small>${t.tag}</small><span class="tech-cost">${done ? "RESEARCHED" : `⚛ ${t.costAcad}`}</span>`;
      if (canBuy) {
        btn.onclick = () => {
          state.acad -= t.costAcad;
          state.techs[t.id] = true;
          if (t.unlockRole) state.unlocked[t.unlockRole] = true;
          sfx.bossWin();
          saveState();
          refreshHud();
          openTechModal();
          if ($("mapScreen").classList.contains("active")) renderMap();
        };
      }
      board.appendChild(btn);
    });
    $("techModal").classList.add("open");
  }

  // ====== HIVE IMPROVEMENTS MODAL (Unciv TileImprovements) ======
  function openBuildModal() {
    sfx.tap();
    const grid = $("buildGrid");
    grid.innerHTML = "";
    RULESET.improvements.forEach((imp) => {
      const built = !!state.improvements[imp.id];
      const techOk = !imp.reqTech || !!state.techs[imp.reqTech];
      const canBuy = !built && techOk && state.stars >= imp.costStars;
      const card = document.createElement("div");
      card.className = `build-card ${built ? "built" : ""}`;
      const reqName = imp.reqTech ? (RULESET.techs.find((t) => t.id === imp.reqTech) || {}).name : "";
      card.innerHTML = `
        <h3>${imp.name}</h3>
        <p>${imp.desc}</p>
        <button type="button" class="sq-btn ${built ? "gold" : ""}" ${!canBuy ? "disabled" : ""}>
          ${built ? "BUILT" : (!techOk ? `NEED ${reqName.toUpperCase()}` : `BUILD ★ ${imp.costStars}`)}
        </button>
      `;
      const btn = card.querySelector("button");
      if (canBuy) {
        btn.onclick = () => {
          state.stars -= imp.costStars;
          state.improvements[imp.id] = true;
          sfx.win();
          saveState();
          refreshHud();
          openBuildModal();
          if ($("mapScreen").classList.contains("active")) renderMap();
        };
      }
      grid.appendChild(card);
    });
    $("buildModal").classList.add("open");
  }

  // ====== SCREEN 3: BATTLE ARENA + VFX ======
  let battle = null, vfxParticles = [], vfxBeams = [], vfxRings = [], vfxRaf = null;
  function startVfxLoop() {
    if (vfxRaf) return;
    const canvas = $("vfxCanvas");
    const ctx = canvas.getContext("2d");
    function tick() {
      if (!$("battleScreen").classList.contains("active")) { vfxRaf = null; return; }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      vfxBeams = vfxBeams.filter((b) => b.life > 0);
      vfxBeams.forEach((b) => {
        b.life -= 0.04;
        const a = Math.max(0, b.life);
        const grad = ctx.createLinearGradient(b.x1 * w, b.y1 * h, b.x2 * w, b.y2 * h);
        grad.addColorStop(0, b.color); grad.addColorStop(0.5, "#fff"); grad.addColorStop(1, b.color);
        ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = b.color; ctx.lineWidth = 22 * a + 6; ctx.lineCap = "round"; ctx.shadowColor = b.color; ctx.shadowBlur = 26;
        ctx.beginPath(); ctx.moveTo(b.x1 * w, b.y1 * h); ctx.lineTo(b.x2 * w, b.y2 * h); ctx.stroke();
        ctx.strokeStyle = grad; ctx.lineWidth = 7 * a + 2;
        ctx.beginPath(); ctx.moveTo(b.x1 * w, b.y1 * h); ctx.lineTo(b.x2 * w, b.y2 * h); ctx.stroke();
        ctx.restore();
      });

      vfxRings = vfxRings.filter((r) => r.life > 0);
      vfxRings.forEach((r) => {
        r.life -= 0.035; r.radius += r.speed;
        ctx.save(); ctx.globalAlpha = Math.max(0, r.life); ctx.strokeStyle = r.color; ctx.lineWidth = 4 * r.life + 1; ctx.shadowColor = r.color; ctx.shadowBlur = 16;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 3) * i - Math.PI / 6;
          const px = r.x * w + Math.cos(ang) * r.radius, py = r.y * h + Math.sin(ang) * r.radius;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.stroke(); ctx.restore();
      });

      vfxParticles = vfxParticles.filter((p) => p.life > 0);
      vfxParticles.forEach((p) => {
        p.life -= 0.028; p.x += p.vx; p.y += p.vy; p.vy += 0.00025;
        ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.size * p.life + 1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      });
      vfxRaf = requestAnimationFrame(tick);
    }
    vfxRaf = requestAnimationFrame(tick);
  }
  function fireVfx(fromLeft, color, bigBurst) {
    const x1 = fromLeft ? 0.34 : 0.68, x2 = fromLeft ? 0.67 : 0.33, y = 0.62;
    vfxBeams.push({ x1, y1: y, x2, y2: y, color, life: 1 });
    vfxRings.push({ x: x2, y, radius: 14, speed: bigBurst ? 9 : 5.5, color, life: 1 });
    const count = bigBurst ? 36 : 18;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2, spd = (bigBurst ? 0.008 : 0.005) + Math.random() * 0.008;
      vfxParticles.push({ x: x2, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 0.002, size: bigBurst ? 7 : 5, color: i % 3 === 0 ? "#fff" : color, life: 0.9 + Math.random() * 0.3 });
    }
  }
  function triggerShake() {
    const scr = $("battleScreen");
    scr.classList.remove("arena-shake"); void scr.offsetWidth; scr.classList.add("arena-shake");
  }

  function startBattle(pathId, lv, isBoss) {
    const pathObj = CAMPAIGN.find((p) => p.id === pathId) || CAMPAIGN[0];
    const nodeData = !isBoss ? pathObj.nodes[lv - 1] : null;
    const terrainId = isBoss ? (pathObj.bossTerrain || "boss_spire") : (nodeData.terrain || "plateau");
    const rolesPool = isBoss ? pathObj.bossRoles.slice() : nodeData.roles.slice();
    if (!rolesPool.includes(state.heroRole)) rolesPool.unshift(state.heroRole);

    const enemyIds = isBoss ? [pathObj.bossId] : nodeData.enemies.slice();
    const totalEnemyHits = isBoss ? Math.max(3, pathObj.bossRounds - techBonuses().bossDmgBonus) : Math.min(4, Math.max(2, 1 + Math.ceil(lv / 4)));

    battle = {
      pathObj, lv, isBoss, terrainId, rolesPool, enemyIds,
      playerShields: 3, enemyShields: 3, hitsNeeded: totalEnemyHits, hitsDone: 0,
      turnIndex: 0, enemyStarts: false, busy: false, currentQ: null, currentRole: null, timerId: null
    };

    $("arenaBg").src = isBoss ? "assets/bg-boss-arena.jpg" : "assets/bg-path-arena.jpg";
    const pill = $("stagePill");
    pill.textContent = isBoss ? `${pathObj.cellName} • LV 11 BOSS` : `${pathObj.title} • LV ${lv}`;
    pill.classList.toggle("boss", isBoss);
    $("bossHpWrap").classList.toggle("show", isBoss);
    $("bossHpFill").style.width = "100%";

    // Populate Unciv-style Pre-Battle Combat Preview!
    const terr = RULESET.terrains[terrainId] || RULESET.terrains.plateau;
    const otherRole = rolesPool.find((r) => r !== state.heroRole) || rolesPool[0];
    const npcAccPct = Math.round(npcAccuracy(otherRole, terrainId) * 100);
    const savePct = Math.round(totalShieldSave(state.heroRole) * 100);
    const rewMult = rewardMultiplier(state.heroRole);
    const estStars = Math.round((isBoss ? pathObj.bossReward.stars : nodeData.reward.stars) * rewMult);
    const estAcad = Math.round((isBoss ? pathObj.bossReward.acad : nodeData.reward.acad) * rewMult);
    $("combatPreview").innerHTML = `
      <span class="cp-chip info">${terr.name} • ${terr.tag}</span>
      <span class="cp-chip good">${metaOf(otherRole).short} NPC ${npcAccPct}%</span>
      ${savePct > 0 ? `<span class="cp-chip info">Save ${savePct}%</span>` : ""}
      <span class="cp-chip gold">Win ★+${estStars} ⚛+${estAcad}</span>
    `;

    $("qPopup").classList.add("hidden");
    $("turnChoiceTitle").textContent = isBoss ? "LV 11 BOSS WAR • WHO STARTS?" : "WHO STARTS FIRST?";
    $("turnChoiceBox").classList.remove("hidden");

    renderShields();
    renderArenaCharacters();
    renderArenaSquadBar();
    showScreen("battleScreen");
    startVfxLoop();
  }

  function renderShields() {
    if (!battle) return;
    $("playerShields").innerHTML = [0, 1, 2].map((i) => `<div class="shield-orb player ${i >= battle.playerShields ? "cracked" : ""}"></div>`).join("");
    $("enemyShields").innerHTML = [0, 1, 2].map((i) => `<div class="shield-orb enemy ${i >= battle.enemyShields ? "cracked" : ""}"></div>`).join("");
    if (battle.isBoss) $("bossHpFill").style.width = `${Math.max(0, Math.round(((battle.hitsNeeded - battle.hitsDone) / battle.hitsNeeded) * 100))}%`;
  }

  function renderArenaCharacters() {
    const floor = $("arenaFloor");
    floor.innerHTML = "";
    if (!battle) return;

    const allies = [state.heroRole];
    battle.rolesPool.forEach((r) => { if (!allies.includes(r) && allies.length < 3) allies.push(r); });
    const leftPositions = [
      { left: "11%", bottom: "14.5%", cls: "is-hero" },
      { left: "21%", bottom: "22.5%", cls: "back" },
      { left: "3%",  bottom: "21.5%", cls: "back" }
    ];
    allies.forEach((roleId, i) => {
      const m = metaOf(roleId);
      const pos = leftPositions[i] || leftPositions[0];
      const slot = document.createElement("div");
      slot.className = `char-slot ${pos.cls}`;
      slot.id = `ally-${roleId}`;
      slot.style.left = pos.left;
      slot.style.bottom = pos.bottom;
      slot.innerHTML = `
        <div class="char-bubble" id="bubble-${roleId}"></div>
        <img src="${m.sprite}" alt="${m.short}" style="animation-delay:${-i * 0.8}s;" />
        <span class="char-plate">${roleId === state.heroRole ? "HERO • " : ""}${m.short} LV.${state.levels[roleId] || 1}</span>
      `;
      floor.appendChild(slot);
    });

    if (battle.isBoss) {
      const bm = ENEMY_META[battle.enemyIds[0]];
      const slot = document.createElement("div");
      slot.className = "char-slot boss-slot";
      slot.id = "enemy-0";
      slot.style.right = "8%";
      slot.style.bottom = "12.5%";
      slot.innerHTML = `<div class="char-bubble enemy" id="bubble-enemy-0"></div><img src="${bm.sprite}" alt="${bm.name}" /><span class="char-plate" style="border-color:#ff5268;color:#ffb8c2;">LV 11 BOSS</span>`;
      floor.appendChild(slot);
    } else {
      const rightPositions = [
        { right: "14%", bottom: "14.5%", cls: "" },
        { right: "23%", bottom: "22.5%", cls: "back" },
        { right: "4%",  bottom: "21.5%", cls: "back" }
      ];
      battle.enemyIds.slice(0, 3).forEach((eid, i) => {
        const em = ENEMY_META[eid] || ENEMY_META.tech;
        const pos = rightPositions[i] || rightPositions[0];
        const slot = document.createElement("div");
        slot.className = `char-slot ${pos.cls}`;
        slot.id = `enemy-${i}`;
        slot.style.right = pos.right;
        slot.style.bottom = pos.bottom;
        slot.innerHTML = `<div class="char-bubble enemy" id="bubble-enemy-${i}"></div><img src="${em.sprite}" alt="${em.name}" style="animation-delay:${-i * 0.9}s;" /><span class="char-plate" style="border-color:${em.color};color:#ffd9de;">${em.name}</span>`;
        floor.appendChild(slot);
      });
    }
  }

  function renderArenaSquadBar() {
    const bar = $("arenaSquadBar");
    bar.innerHTML = "";
    const show = [state.heroRole, "ChemicalEngineer", "AerospaceRobotics", "Developer", "Debugger"].filter((v, i, a) => a.indexOf(v) === i).slice(0, 4);
    show.forEach((roleId) => {
      const m = metaOf(roleId);
      const div = document.createElement("div");
      div.className = `mini-chip ${roleId === state.heroRole ? "hero" : ""} ${state.unlocked[roleId] ? "" : "locked"}`;
      div.innerHTML = `<div class="mini-chip-img"><img src="${m.portrait}" alt="${m.short}" /></div><span>${m.short} LV.${state.levels[roleId] || 1}</span>`;
      bar.appendChild(div);
    });
  }

  function ensureAllyOnStage(roleId) {
    let slot = $(`ally-${roleId}`);
    if (slot) return slot;
    const m = metaOf(roleId);
    slot = document.createElement("div");
    slot.className = "char-slot";
    slot.id = `ally-${roleId}`;
    slot.style.left = "20%";
    slot.style.bottom = "17%";
    slot.innerHTML = `<div class="char-bubble" id="bubble-${roleId}"></div><img src="${m.sprite}" alt="${m.short}" /><span class="char-plate">${state.unlocked[roleId] ? "" : "ROOKIE • "}${m.short} LV.${state.levels[roleId] || 1}</span>`;
    $("arenaFloor").appendChild(slot);
    return slot;
  }

  function beginTurns(enemyStarts) {
    if (!battle) return;
    sfx.tap();
    battle.enemyStarts = enemyStarts;
    $("turnChoiceBox").classList.add("hidden");
    nextTurn();
  }

  function pickTurnRole() {
    if (battle.turnIndex === 0) {
      if (!battle.enemyStarts) return state.heroRole;
      const others = battle.rolesPool.filter((r) => r !== state.heroRole);
      return others[0] || "ChemicalEngineer";
    }
    if (battle.turnIndex % 2 === (battle.enemyStarts ? 1 : 0)) return state.heroRole;
    const others = battle.rolesPool.filter((r) => r !== state.heroRole);
    return others.length ? others[Math.floor(Math.random() * others.length)] : state.heroRole;
  }

  function clearBubbles() {
    document.querySelectorAll(".char-bubble").forEach((b) => b.classList.remove("show"));
  }

  function nextTurn() {
    if (!battle) return;
    if (battle.hitsDone >= battle.hitsNeeded || battle.enemyShields <= 0) return endBattle(true);
    if (battle.playerShields <= 0) return endBattle(false);

    const roleId = pickTurnRole();
    const isPlayerTurn = roleId === state.heroRole;
    const q = pickQuestion(roleId, battle.lv, battle.isBoss);
    battle.currentRole = roleId;
    battle.currentQ = q;
    battle.busy = false;

    const m = metaOf(roleId);
    const pop = $("qPopup"), badge = $("qBadge"), optsEl = $("qOpts"), roNote = $("qReadonlyNote");
    $("qText").textContent = q.prompt;
    pop.classList.remove("hidden");
    pop.classList.toggle("npc-mode", !isPlayerTurn);
    clearBubbles();
    document.querySelectorAll(".char-slot").forEach((el) => el.classList.remove("active-glow", "lunge-right", "lunge-left", "hit"));

    if (isPlayerTurn) {
      badge.textContent = `${m.short} • YOUR TURN`;
      optsEl.style.display = "grid";
      roNote.style.display = "none";
      optsEl.innerHTML = "";
      q.opts.forEach((optText, idx) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "q-opt"; b.textContent = optText; b.dataset.idx = String(idx);
        b.addEventListener("click", () => handlePlayerAnswer(optText, b));
        optsEl.appendChild(b);
      });
      const heroSlot = $(`ally-${roleId}`);
      if (heroSlot) heroSlot.classList.add("active-glow");
    } else {
      badge.textContent = `🔒 LOCKED • NPC TURN • ${m.short}`;
      optsEl.style.display = "none";
      optsEl.innerHTML = "";
      roNote.style.display = "block";
      const recruited = !!state.unlocked[roleId];
      roNote.textContent = recruited ? `${roleFullName(roleId).toUpperCase()} NPC ANSWERING…` : `ROOKIE ${m.short} NPC ATTEMPTING…`;

      const npcSlot = ensureAllyOnStage(roleId);
      npcSlot.classList.add("active-glow", "lunge-right");
      const bubble = $(`bubble-${roleId}`);
      if (bubble) { bubble.className = "char-bubble show"; bubble.textContent = "Analyzing…"; }

      battle.busy = true;
      battle.timerId = setTimeout(() => {
        if (!battle) return;
        const acc = npcAccuracy(roleId, battle.terrainId);
        const success = Math.random() < acc;
        roNote.textContent = success ? `${m.short} NPC ANSWERED: ${q.correct}` : `${m.short} NPC MISSED • ENEMY COUNTERS`;
        resolveClash(success, roleId, success ? `NPC: ${q.npcCallout}` : `NPC: ${q.missCallout}`);
      }, 1100);
    }
  }

  function handlePlayerAnswer(chosenText, btnEl) {
    if (!battle || battle.busy || !battle.currentQ) return;
    battle.busy = true;
    const isCorrect = chosenText === battle.currentQ.correct;
    document.querySelectorAll(".q-opt").forEach((b) => {
      b.disabled = true;
      if (b.textContent === battle.currentQ.correct) b.classList.add("correct");
    });
    if (!isCorrect && btnEl) btnEl.classList.add("wrong");
    resolveClash(isCorrect, battle.currentRole, isCorrect ? battle.currentQ.npcCallout : "Blocked!");
  }

  function resolveClash(success, actorRole, bubbleText) {
    if (!battle) return;
    const actorSlot = ensureAllyOnStage(actorRole);
    const enemySlot = $("enemy-0");
    const bubble = $(`bubble-${actorRole}`);
    const eBubble = $("bubble-enemy-0");
    const m = metaOf(actorRole);

    if (success) {
      sfx.beam();
      clearBubbles();
      actorSlot.classList.add("lunge-right");
      if (bubble) { bubble.className = "char-bubble show"; bubble.textContent = bubbleText || m.callout; }
      fireVfx(true, m.color, battle.isBoss && battle.hitsDone + 1 >= battle.hitsNeeded);
      setTimeout(() => {
        if (!battle) return;
        sfx.hit(); triggerShake();
        if (enemySlot) enemySlot.classList.add("hit");
        battle.hitsDone += 1;
        if (!battle.isBoss || battle.hitsDone >= Math.ceil(battle.hitsNeeded * (3 - battle.enemyShields + 1) / 3)) {
          battle.enemyShields = Math.max(0, battle.enemyShields - 1);
        }
        renderShields();
      }, 180);
    } else {
      // Check Unciv-inspired Shieldbearer / Barrier Pylon save chance!
      const saveChance = totalShieldSave(actorRole);
      const saved = Math.random() < saveChance;
      clearBubbles();
      if (bubble) { bubble.className = "char-bubble miss show"; bubble.textContent = bubbleText || m.missCallout || "Missed!"; }
      if (enemySlot) enemySlot.classList.add("lunge-left");
      fireVfx(false, saved ? "#38e1ff" : "#ff445d", false);
      setTimeout(() => {
        if (!battle) return;
        clearBubbles();
        if (saved) {
          sfx.save();
          if (bubble) { bubble.className = "char-bubble show"; bubble.textContent = "Shield Saved!"; }
        } else {
          sfx.crack(); triggerShake();
          actorSlot.classList.add("hit");
          if (eBubble) { eBubble.className = "char-bubble enemy show"; eBubble.textContent = "Counter!"; }
          battle.playerShields = Math.max(0, battle.playerShields - 1);
        }
        renderShields();
      }, 420);
    }

    battle.turnIndex += 1;
    battle.timerId = setTimeout(() => {
      if (!battle) return;
      clearBubbles();
      nextTurn();
    }, 1450);
  }

  function endBattle(won) {
    if (!battle) return;
    if (battle.timerId) clearTimeout(battle.timerId);
    $("qPopup").classList.add("hidden");

    const { pathObj, lv, isBoss } = battle;
    const titleEl = $("resultTitle"), subEl = $("resultSub"), rewEl = $("resultRewards"), btnsEl = $("resultBtns");
    btnsEl.innerHTML = ""; rewEl.innerHTML = "";

    if (won) {
      const mult = rewardMultiplier(state.heroRole);
      let stars = 0, acad = 0, unlockText = "";
      if (isBoss) {
        sfx.bossWin(); fireVfx(true, "#ffd452", true);
        const firstClear = !state.bossDefeated[pathObj.id];
        state.bossDefeated[pathObj.id] = true;
        stars = Math.round((firstClear ? pathObj.bossReward.stars : 50) * mult);
        acad = Math.round((firstClear ? pathObj.bossReward.acad : 75) * mult);
        titleEl.textContent = "CELL CONQUERED!";
        titleEl.className = "result-title";
        subEl.textContent = firstClear ? `${pathObj.cellName} IS YOURS • FOG CLEARED` : `${pathObj.cellName} BOSS CLEARED`;
      } else {
        sfx.win();
        const node = pathObj.nodes[lv - 1];
        const firstClear = lv > (state.pathCleared[pathObj.id] || 0);
        if (firstClear) state.pathCleared[pathObj.id] = lv;
        stars = Math.round((firstClear ? node.reward.stars : 10) * mult);
        acad = Math.round((firstClear ? node.reward.acad + (node.acadBonus || 0) : 15) * mult);
        if (node.unlock && !state.unlocked[node.unlock]) {
          state.unlocked[node.unlock] = true;
          unlockText = `+${roleFullName(node.unlock).toUpperCase()} UNLOCKED`;
        }
        titleEl.textContent = `LV ${lv} CLEARED`;
        titleEl.className = "result-title";
        subEl.textContent = unlockText || (lv === 10 ? "LV 11 BOSS UNLOCKED!" : `${pathObj.title} • ${state.pathCleared[pathObj.id]} / 10`);
      }
      state.stars += stars;
      state.acad += acad;
      state.turn += 1;
      saveState();
      refreshHud();
      rewEl.innerHTML = `<div class="reward-chip">★ +${stars}</div><div class="reward-chip">⚛ +${acad}</div>`;

      const nextBtn = document.createElement("button");
      nextBtn.type = "button"; nextBtn.className = "btn-play";
      if (!isBoss && lv < 10) {
        nextBtn.textContent = `PLAY LV ${lv + 1}`;
        nextBtn.onclick = () => { closeModals(); startBattle(pathObj.id, lv + 1, false); };
      } else if (!isBoss && lv === 10) {
        nextBtn.textContent = "BOSS WAR • LV 11"; nextBtn.classList.add("boss");
        nextBtn.onclick = () => { closeModals(); startBattle(pathObj.id, 11, true); };
      } else {
        nextBtn.textContent = "WORLD MAP";
        nextBtn.onclick = () => { closeModals(); showScreen("mapScreen"); };
      }
      const mapBtn = document.createElement("button");
      mapBtn.type = "button"; mapBtn.className = "btn-ghost"; mapBtn.textContent = "PATH BAR";
      mapBtn.onclick = () => { closeModals(); showScreen("pathScreen"); };
      btnsEl.append(mapBtn, nextBtn);
    } else {
      sfx.lose();
      titleEl.textContent = isBoss ? "BOSS REPELLED" : "SHIELDS BROKEN";
      titleEl.className = "result-title lose";
      subEl.textContent = isBoss ? "RESTART FROM LV 11 BOSS WAR — PATH 1–10 SAFE" : `RESTART LV ${lv} • UPGRADE NPCs OR RESEARCH TECH`;
      rewEl.innerHTML = `<div class="reward-chip">0 / 3 SHIELDS</div>`;

      const retryBtn = document.createElement("button");
      retryBtn.type = "button"; retryBtn.className = `btn-play ${isBoss ? "boss" : ""}`;
      retryBtn.textContent = isBoss ? "RETRY LV 11" : `RETRY LV ${lv}`;
      retryBtn.onclick = () => { closeModals(); startBattle(pathObj.id, lv, isBoss); };
      const sqBtn = document.createElement("button");
      sqBtn.type = "button"; sqBtn.className = "btn-ghost"; sqBtn.textContent = "SQUAD";
      sqBtn.onclick = () => { closeModals(); openSquadModal(); };
      btnsEl.append(sqBtn, retryBtn);
    }
    $("resultModal").classList.add("open");
  }

  // ====== SQUAD & PROMOTIONS MODAL ======
  function openSquadModal() {
    sfx.tap();
    const grid = $("squadGrid");
    grid.innerHTML = "";
    CORE_ROSTER.forEach((roleId) => {
      const m = metaOf(roleId);
      const unlocked = !!state.unlocked[roleId];
      const isHero = roleId === state.heroRole;
      const lv = state.levels[roleId] || 1;
      const accPct = Math.round(npcAccuracy(roleId) * 100);
      const cost = upgradeCost(lv);
      const canAfford = unlocked && lv < 10 && state.stars >= cost.stars && state.acad >= cost.acad;

      const promosHtml = RULESET.promotions.map((p) =>
        `<span class="promo-chip ${lv >= p.reqLv ? "" : "off"}" title="${p.effect}">${p.name}</span>`
      ).join("");

      const card = document.createElement("div");
      card.className = `squad-card ${isHero ? "is-hero" : ""} ${unlocked ? "" : "locked"}`;
      card.innerHTML = `
        <div class="squad-card-img"><img src="${m.portrait}" alt="${roleFullName(roleId)}" /></div>
        <h3>${shortLabel(roleId)}</h3>
        <div class="squad-lv">${unlocked ? `LV.${lv} • ${accPct}% NPC` : "PATH / TECH"}</div>
        <div class="squad-acc"><div style="width:${accPct}%"></div></div>
        <div class="promo-chips">${promosHtml}</div>
        <div class="squad-card-btns">
          <button type="button" class="sq-btn ${isHero ? "gold" : ""}" data-hero="${roleId}" ${!unlocked ? "disabled" : ""}>${isHero ? "ACTIVE HERO" : (unlocked ? "SET HERO" : "LOCKED")}</button>
          ${unlocked && lv < 10 ? `<button type="button" class="sq-btn" data-up="${roleId}" ${!canAfford ? "disabled" : ""}>UP ★${cost.stars} ⚛${cost.acad}</button>` : ""}
        </div>
      `;
      const heroBtn = card.querySelector("[data-hero]");
      if (heroBtn && unlocked && !isHero) {
        heroBtn.onclick = () => {
          sfx.tap(); state.heroRole = roleId; saveState(); refreshHud(); openSquadModal();
          if ($("mapScreen").classList.contains("active")) renderMap();
          if ($("pathScreen").classList.contains("active")) renderPathBar(activePathObj());
          if (battle && $("battleScreen").classList.contains("active")) { renderArenaCharacters(); renderArenaSquadBar(); }
        };
      }
      const upBtn = card.querySelector("[data-up]");
      if (upBtn) {
        upBtn.onclick = () => {
          if (state.stars < cost.stars || state.acad < cost.acad) return;
          sfx.win(); state.stars -= cost.stars; state.acad -= cost.acad; state.levels[roleId] = lv + 1;
          saveState(); refreshHud(); openSquadModal();
          if (battle && $("battleScreen").classList.contains("active")) { renderArenaCharacters(); renderArenaSquadBar(); }
        };
      }
      grid.appendChild(card);
    });
    $("squadModal").classList.add("open");
  }

  function closeModals() {
    ["squadModal", "techModal", "buildModal", "resultModal", "explainModal"].forEach((id) => $(id).classList.remove("open"));
  }

  function init() {
    $("btnSquad").onclick = openSquadModal;
    $("btnTech").onclick = openTechModal;
    $("btnBuild").onclick = openBuildModal;
    $("btnNextTurn").onclick = advanceTurn;
    $("btnCloseSquad").onclick = closeModals;
    $("btnCloseTech").onclick = closeModals;
    $("btnCloseBuild").onclick = closeModals;
    $("btnCloseExplain").onclick = closeModals;
    $("btnPathBar").onclick = () => { sfx.tap(); showScreen("pathScreen"); };
    $("btnPathBack").onclick = () => { sfx.tap(); showScreen("mapScreen"); };
    $("btnMapPlay").onclick = () => {
      sfx.tap();
      const ap = activePathObj();
      const t = currentPlayTarget(ap);
      startBattle(ap.id, t.lv, t.isBoss && !state.bossDefeated[ap.id]);
    };
    $("btnPathPlay").onclick = () => {
      sfx.tap();
      const ap = activePathObj();
      const t = currentPlayTarget(ap);
      startBattle(ap.id, t.lv, t.isBoss);
    };
    $("btnYouFirst").onclick = () => beginTurns(false);
    $("btnEnemyFirst").onclick = () => beginTurns(true);
    $("btnLeaveBattle").onclick = () => {
      if (battle && battle.timerId) clearTimeout(battle.timerId);
      battle = null; sfx.tap(); showScreen("pathScreen");
    };
    $("btnExplain").onclick = () => {
      sfx.tap();
      if (battle && battle.currentQ) {
        $("explainTitle").textContent = `${metaOf(battle.currentRole).short} INSIGHT`;
        $("explainBody").textContent = battle.currentQ.explain;
      } else {
        $("explainTitle").textContent = "HOW TO PLAY";
        $("explainBody").textContent = "Build Improvements & press NEXT TURN to earn Stars and Academia. Research the Tech Tree to unlock stronger NPCs & Promotions. Clear Path 1–10 to challenge the LV 11 Boss War!";
      }
      $("explainModal").classList.add("open");
    };
    $("btnMute").onclick = () => { state.muted = !state.muted; saveState(); refreshHud(); };
    $("btnReset").onclick = () => {
      if (!confirm("Reset MindIsles campaign progress?")) return;
      localStorage.removeItem(SAVE_KEY); state = defaultState(); closeModals(); showScreen("mapScreen");
    };
    window.addEventListener("keydown", (e) => {
      if (!$("battleScreen").classList.contains("active") || !battle || battle.busy) return;
      if (["1", "2", "3", "4"].includes(e.key) && battle.currentRole === state.heroRole) {
        const btn = document.querySelector(`.q-opt[data-idx="${Number(e.key) - 1}"]`);
        if (btn && !btn.disabled) btn.click();
      }
    });
    showScreen("mapScreen");
  }

  init();
})();
