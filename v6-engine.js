/* MindIsles 3D v6 — Addictive 3D Hex 4X + Reflex Combos + NPC Assist Boost Ring + Tactic Deck + Rival Ruin Race */
(function () {
  "use strict";

  const SAVE_KEY = "mindisles_3d_v6";
  const RULESET = window.RULESET;
  const HEX = window.HEX_MATH;
  const BP = window.WORLD_BLUEPRINT;
  const CHAR_META = window.CHAR_META || {};
  const ENEMY_META = window.ENEMY_META || {};
  const ROLE_BY_ID = window.ROLE_BY_ID || {};
  const CORE_ROSTER = window.CORE_ROSTER || ["Mathematician", "ChemicalEngineer", "Developer", "Debugger", "AerospaceRobotics", "Physicist", "CExpert", "JavaExpert"];

  const $ = (id) => document.getElementById(id);
  const metaOf = (r) => CHAR_META[r] || CHAR_META.Mathematician;
  const fullName = (r) => (ROLE_BY_ID[r] && ROLE_BY_ID[r].name) || metaOf(r).short || r;
  const shortName = (r) => fullName(r).replace(" / Robotics Engineer", "").replace(" Engineer", "");

  // Rising pentatonic combo audio synth
  const COMBO_NOTES = [392, 440, 523, 587, 659, 784, 880, 1046];
  let audioCtx = null;
  function tone(f, d, type, vol, endF) {
    if (state && state.muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || "triangle"; o.frequency.setValueAtTime(f, t);
      if (endF) o.frequency.exponentialRampToValueAtTime(endF, t + d);
      g.gain.setValueAtTime(vol || 0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + d);
    } catch (_) {}
  }
  const sfx = {
    tap: () => tone(520, 0.07, "sine", 0.05, 680),
    move: () => tone(300, 0.11, "triangle", 0.06, 420),
    turn: () => { tone(392, 0.09, "triangle", 0.06); setTimeout(() => tone(523, 0.13, "triangle", 0.06), 75); },
    ruin: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, "sine", 0.08), i * 70)),
    combo: (st) => tone(COMBO_NOTES[Math.min(COMBO_NOTES.length - 1, st)], 0.22, "triangle", 0.09, COMBO_NOTES[Math.min(COMBO_NOTES.length - 1, st)] * 1.15),
    crit: () => { tone(587, 0.12, "sawtooth", 0.06, 1175); setTimeout(() => tone(880, 0.22, "triangle", 0.09), 65); },
    boost: () => { tone(660, 0.12, "sine", 0.08, 1046); },
    crack: () => tone(155, 0.28, "square", 0.06, 52),
    save: () => tone(740, 0.18, "sine", 0.08, 988),
    win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.2, "triangle", 0.09), i * 85)),
    lose: () => { tone(240, 0.2, "sawtooth", 0.06, 160); setTimeout(() => tone(150, 0.32, "sawtooth", 0.06, 85), 170); }
  };

  function defaultState() {
    const tiles = BP.createWorldTiles();
    const explored = {};
    Object.values(tiles).forEach((t) => { if (HEX.hexDist(0, 0, t.q, t.r) <= 2) explored[t.key] = true; });
    return {
      turn: 1, stars: 60, acad: 120, streak: 0, muted: false,
      heroRole: "Mathematician",
      currentTech: null, techProgress: 0, techs: {},
      unlocked: { Mathematician: true, ChemicalEngineer: true },
      levels: { Mathematician: 2, ChemicalEngineer: 1, Developer: 1, Debugger: 1, AerospaceRobotics: 1, Physicist: 1, CExpert: 1, JavaExpert: 1 },
      pathCleared: { path1: 0, path2: 0 },
      bossDefeated: { path1: false, path2: false },
      tiles, explored,
      units: [
        { id: "u_math", owner: "player", role: "Mathematician", q: 0, r: 0, mov: 2, maxMov: 2 },
        { id: "u_chem", owner: "player", role: "ChemicalEngineer", q: 0, r: 1, mov: 2, maxMov: 2 },
        { id: "e_c1", owner: "crimson", enemyKey: "phys", q: 2, r: 0, mov: 1, maxMov: 1 },
        { id: "e_c2", owner: "crimson", enemyKey: "coder", q: 3, r: -1, mov: 1, maxMov: 1 },
        { id: "e_c3", owner: "crimson", enemyKey: "tech", q: 2, r: -1, mov: 1, maxMov: 1 },
        { id: "e_o1", owner: "obsidian", enemyKey: "phys", q: -2, r: 0, mov: 1, maxMov: 1 },
        { id: "e_o2", owner: "obsidian", enemyKey: "coder", q: -3, r: 1, mov: 1, maxMov: 1 }
      ],
      selectedKey: "0,0", selectedUnitId: "u_math", seenQ: {}
    };
  }
  let state = (() => {
    try {
      const r = localStorage.getItem(SAVE_KEY);
      if (!r) return defaultState();
      const p = JSON.parse(r), b = defaultState();
      return { ...b, ...p, tiles: p.tiles || b.tiles, units: p.units || b.units, explored: p.explored || b.explored, techs: p.techs || {}, unlocked: { ...b.unlocked, ...(p.unlocked || {}) }, levels: { ...b.levels, ...(p.levels || {}) } };
    } catch (_) { return defaultState(); }
  })();
  function saveState() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {} }

  // ====== RULESET MATH ======
  function currentEra() {
    const c = Object.keys(state.techs).filter((k) => state.techs[k]).length;
    let e = RULESET.eras[0];
    RULESET.eras.forEach((x) => { if (c >= x.reqTechs) e = x; });
    return e;
  }
  function techBonuses() {
    const b = { npcAcc: 0, starMult: 0, acadMult: 0, shieldSave: 0, bossDmgBonus: 0 };
    RULESET.techs.forEach((t) => { if (state.techs[t.id] && t.bonus) Object.keys(t.bonus).forEach((k) => { b[k] = (b[k] || 0) + t.bonus[k]; }); });
    return b;
  }
  function impBonuses() {
    const b = { npcAcc: 0, shieldSave: 0 };
    Object.values(state.tiles).forEach((t) => {
      if (t.owner === "player" && t.improvement) {
        const i = RULESET.improvements.find((x) => x.id === t.improvement);
        if (i) { b.npcAcc += i.npcAccBonus || 0; b.shieldSave += i.shieldSaveBonus || 0; }
      }
    });
    return b;
  }
  function unitPromos(r) { const lv = state.levels[r] || 1; return RULESET.promotions.filter((p) => lv >= p.reqLv); }
  function unitMaxMov(r) { return 2 + unitPromos(r).reduce((a, p) => a + (p.moveBonus || 0), 0); }
  function tileYields(t) {
    const tr = RULESET.terrains[t.terrain] || RULESET.terrains.plateau;
    let s = tr.yields.stars, a = tr.yields.acad;
    if (t.improvement) { const i = RULESET.improvements.find((x) => x.id === t.improvement); if (i) { s += i.yields.stars; a += i.yields.acad; } }
    return { stars: s, acad: a };
  }
  function empireYields() {
    let s = 0, a = 0;
    Object.values(state.tiles).forEach((t) => { if (t.owner === "player") { const y = tileYields(t); s += y.stars; a += y.acad; } });
    const tb = techBonuses();
    return { stars: Math.round(s * (1 + tb.starMult)), acad: Math.round(a * (1 + tb.acadMult)) };
  }
  function npcAcc(r, terrId) {
    const base = !state.unlocked[r] ? 46 : Math.min(92, 60 + ((state.levels[r] || 1) - 1) * 4);
    const tb = techBonuses(), ib = impBonuses();
    const pr = unitPromos(r).reduce((a, p) => a + (p.npcAcc || 0), 0);
    const te = terrId && RULESET.terrains[terrId] ? RULESET.terrains[terrId].npcAccBonus : 0;
    return Math.min(0.98, (base + tb.npcAcc + ib.npcAcc + pr + te) / 100);
  }
  function shieldSave(r) {
    const tb = techBonuses(), ib = impBonuses();
    const pr = unitPromos(r).reduce((a, p) => a + (p.shieldSave || 0), 0);
    return Math.min(0.55, tb.shieldSave + ib.shieldSave + pr);
  }
  function upCost(lv) { return { stars: 15 + lv * 14, acad: 30 + lv * 28 }; }
  function computeVis() {
    const vis = {};
    Object.values(state.tiles).forEach((t) => {
      if (t.owner === "player") HEX.neighbors(t.q, t.r).concat([{ q: t.q, r: t.r }]).forEach((c) => {
        const k = HEX.key(c.q, c.r); if (state.tiles[k]) { vis[k] = true; state.explored[k] = true; }
      });
    });
    state.units.filter((u) => u.owner === "player").forEach((u) => {
      Object.values(state.tiles).forEach((t) => { if (HEX.hexDist(u.q, u.r, t.q, t.r) <= 2) { vis[t.key] = true; state.explored[t.key] = true; } });
    });
    return vis;
  }
  function reachSet(u) {
    const out = new Set();
    if (!u || u.owner !== "player" || u.mov <= 0) return out;
    HEX.neighbors(u.q, u.r).forEach((n) => {
      const k = HEX.key(n.q, n.r);
      if (state.tiles[k] && !state.units.find((x) => x.owner === "player" && x.q === n.q && x.r === n.r)) out.add(k);
    });
    return out;
  }

  // Juice Banner & Toast
  let jT = null, tT = null;
  function juice(text, colorCls = "") {
    const el = $("juiceBanner"); el.textContent = text;
    el.className = `juice-banner show ${colorCls}`;
    if (jT) clearTimeout(jT);
    jT = setTimeout(() => el.classList.remove("show"), 950);
  }
  function toast(msg) {
    const el = $("worldToast"); el.textContent = msg; el.classList.add("show");
    if (tT) clearTimeout(tT);
    tT = setTimeout(() => el.classList.remove("show"), 2600);
  }

  // ====== THREE.JS 3D WORLD LINK ======
  let gl = null;
  function sync3D() {
    if (!gl) return;
    const vis = computeVis();
    const selU = state.units.find((u) => u.id === state.selectedUnitId && u.owner === "player");
    gl.syncWorld(state, vis, reachSet(selU));
  }

  function refreshTop() {
    const y = empireYields(), era = currentEra();
    $("tbStars").textContent = state.stars;
    $("tbAcad").textContent = state.acad;
    $("tbStarY").textContent = `+${y.stars}`;
    $("tbAcadY").textContent = `+${y.acad}`;
    $("tbEra").textContent = era.name.split("•")[0].trim().toUpperCase();
    $("tbEra").style.color = era.color;
    $("tbTurn").textContent = `T${state.turn}`;
    const sb = $("tbStreak");
    if (state.streak >= 2) { sb.classList.remove("hidden"); $("tbStreakNum").textContent = state.streak; }
    else sb.classList.add("hidden");

    const ct = state.currentTech ? RULESET.techs.find((t) => t.id === state.currentTech) : null;
    if (ct) {
      const left = Math.max(1, Math.ceil((ct.costAcad - state.techProgress) / Math.max(1, y.acad)));
      $("tbTechName").textContent = `${ct.name} (${left}T)`;
      $("tbTechFill").style.width = `${Math.min(100, Math.round((state.techProgress / ct.costAcad) * 100))}%`;
    } else { $("tbTechName").textContent = "Choose Tech"; $("tbTechFill").style.width = "0%"; }

    const btn = $("btnNextAction"), sub = $("nextActionSub"), title = $("nextActionTitle");
    btn.classList.remove("tech", "battle");
    if (!state.currentTech && RULESET.techs.some((t) => !state.techs[t.id] && t.prereqs.every((p) => state.techs[p]))) {
      btn.classList.add("tech"); sub.textContent = "RESEARCH"; title.textContent = "TECH TREE"; btn.onclick = openTech;
    } else if (state.turn === 1 && state.pathCleared.path1 === 0) {
      btn.classList.add("battle"); sub.textContent = "PATH 1"; title.textContent = "PLAY LV 1"; btn.onclick = () => startBattle("path1", 1, false);
    } else {
      sub.textContent = `TURN ${state.turn}`; title.textContent = "NEXT TURN"; btn.onclick = endTurn;
    }
  }

  function renderPanel() {
    const t = state.tiles[state.selectedKey] || state.tiles["0,0"];
    const u = state.units.find((x) => x.q === t.q && x.r === t.r);
    const terr = RULESET.terrains[t.terrain] || RULESET.terrains.plateau;
    const y = tileYields(t), fac = RULESET.factions[t.owner] || RULESET.factions.neutral;
    let av = `<span>⬡</span>`, nm = t.cityName || terr.name, sb = `${fac.name} • ${terr.tag}`;
    const chips = [`<span class="up-chip gold">★+${y.stars}</span>`, `<span class="up-chip cyan">⚛+${y.acad}</span>`];
    const btns = [];
    if (u && u.owner === "player") {
      const m = metaOf(u.role), lv = state.levels[u.role] || 1;
      av = `<img src="${m.portrait}" alt="${m.short}" />`;
      nm = `${shortName(u.role)}${u.role === state.heroRole ? " ★" : ""}`;
      sb = `LV.${lv} • MOV ${u.mov}/${u.maxMov} • ${terr.name}`;
      chips.push(`<span class="up-chip cyan">NPC ${Math.round(npcAcc(u.role, t.terrain) * 100)}%</span>`);
      btns.push(`<button class="act-btn" id="pArmy">ARMY</button>`);
    } else if (t.isBoss && t.owner !== "player") {
      av = `<img src="${ENEMY_META[t.bossId].portrait}" alt="" />`;
      nm = `${t.cityName} • LV 11`; sb = `${fac.name} • Boss Citadel`;
      chips.push(`<span class="up-chip red">BOSS</span>`);
    }
    if (t.owner === "player") btns.push(`<button class="act-btn primary" id="pCity">${t.isCapital || t.isBoss ? "CITY" : "BUILD"}</button>`);
    if (t.pathId && t.pathLv) {
      const cl = state.pathCleared[t.pathId] || 0;
      const ok = t.isBoss ? cl >= 10 : t.pathLv <= cl + 1;
      const isReplay = !t.isBoss && t.pathLv <= cl;
      btns.push(`<button class="act-btn ${t.isBoss ? "danger" : (isReplay ? "" : "primary")}" id="pPlay" ${!ok ? "disabled" : ""}>${t.isBoss ? (t.owner === "player" ? "REPLAY BOSS" : "BOSS LV 11") : `${isReplay ? "REPLAY" : "PLAY"} LV ${t.pathLv}`}</button>`);
    }
    $("unitTilePanel").innerHTML = `<div class="up-head"><div class="up-avatar">${av}</div><div class="up-info"><div class="up-name">${nm}</div><div class="up-sub">${sb}</div></div></div><div class="up-stats">${chips.join("")}</div><div class="up-actions">${btns.join("")}</div>`;
    const ba = $("pArmy"); if (ba) ba.onclick = openArmy;
    const bc = $("pCity"); if (bc) bc.onclick = () => openCity(t);
    const bp = $("pPlay"); if (bp) bp.onclick = () => startBattle(t.pathId, t.pathLv, !!t.isBoss);
  }

  function onTileTap(q, r) {
    const k = HEX.key(q, r), t = state.tiles[k]; if (!t) return;
    const su = state.units.find((u) => u.id === state.selectedUnitId && u.owner === "player");
    const reach = reachSet(su);
    if (su && reach.has(k) && k !== HEX.key(su.q, su.r)) {
      const rv = state.units.find((u) => u.owner !== "player" && u.q === q && u.r === r);
      if (rv || (t.isBoss && t.owner !== "player")) {
        if (t.pathId && t.pathLv) {
          const cl = state.pathCleared[t.pathId] || 0;
          if ((t.isBoss && cl >= 10) || (!t.isBoss && t.pathLv <= cl + 1)) { startBattle(t.pathId, t.pathLv, !!t.isBoss); return; }
          toast(`Clear Path ${t.pathId === "path1" ? "1" : "2"} LV ${cl + 1} first!`); return;
        }
      }
      sfx.move();
      su.q = q; su.r = r; su.mov = Math.max(0, su.mov - 1);
      if (t.ruin) {
        sfx.ruin();
        state.stars += t.ruin.reward.stars; state.acad += t.ruin.reward.acad;
        juice(`RUIN! ★+${t.ruin.reward.stars} ⚛+${t.ruin.reward.acad}`);
        if (gl) { const pos = gl.unitMeshes[su.id]?.position; if (pos) gl.burst(pos.x, 1.2, pos.z, 0xffd452, 34, 0.2); }
        t.ruin = null;
      }
      state.selectedKey = k;
      saveState(); refreshTop(); renderPanel(); sync3D(); return;
    }
    sfx.tap();
    state.selectedKey = k;
    const pu = state.units.find((u) => u.owner === "player" && u.q === q && u.r === r);
    state.selectedUnitId = pu ? pu.id : null;
    renderPanel(); sync3D();
  }

  // ====== END TURN: RIVAL AI ACTIVELY RACES FOR ANCIENT RUINS! ======
  function endTurn() {
    sfx.turn();
    const y = empireYields();
    state.turn += 1; state.stars += y.stars; state.acad += y.acad;
    toast(`Turn ${state.turn}: ★+${y.stars}  ⚛+${y.acad}`);
    if (state.currentTech) {
      const ct = RULESET.techs.find((t) => t.id === state.currentTech);
      if (ct) {
        state.techProgress += y.acad;
        if (state.techProgress >= ct.costAcad) {
          state.techs[ct.id] = true; state.currentTech = null; state.techProgress = 0;
          if (ct.unlockRole) { state.unlocked[ct.unlockRole] = true; spawnUnit(ct.unlockRole); }
          sfx.win(); juice(`TECH: ${ct.name.toUpperCase()}!`, "cyan");
        }
      }
    }
    state.units.filter((u) => u.owner === "player").forEach((u) => { u.maxMov = unitMaxMov(u.role); u.mov = u.maxMov; });

    // Rival AI actively marches toward nearest unclaimed Ancient Knowledge Ruin!
    const ruinTiles = Object.values(state.tiles).filter((t) => !!t.ruin);
    state.units.filter((u) => u.owner !== "player").forEach((eu) => {
      const adj = HEX.neighbors(eu.q, eu.r).filter((c) => {
        const tt = state.tiles[HEX.key(c.q, c.r)];
        return tt && !tt.isCapital && !tt.isBoss && !state.units.some((x) => x.q === c.q && x.r === c.r);
      });
      if (!adj.length) return;
      let target = ruinTiles.length ? ruinTiles.reduce((best, rt) => (HEX.hexDist(eu.q, eu.r, rt.q, rt.r) < HEX.hexDist(eu.q, eu.r, best.q, best.r) ? rt : best)) : null;
      let pick = target ? adj.reduce((b, c) => (HEX.hexDist(c.q, c.r, target.q, target.r) < HEX.hexDist(b.q, b.r, target.q, target.r) ? c : b)) : adj[Math.floor(Math.random() * adj.length)];
      if (pick) {
        eu.q = pick.q; eu.r = pick.r;
        const landed = state.tiles[HEX.key(eu.q, eu.r)];
        if (landed && landed.ruin) {
          landed.ruin = null;
          juice("RIVAL STOLE A RUIN!", "red");
        }
      }
    });
    saveState(); refreshTop(); renderPanel(); sync3D();
  }

  function spawnUnit(roleId) {
    if (state.units.some((u) => u.owner === "player" && u.role === roleId)) return;
    const spot = HEX.neighbors(0, 0).concat([{ q: 0, r: 0 }]).find((c) => !state.units.some((u) => u.q === c.q && u.r === c.r)) || { q: 0, r: 0 };
    state.units.push({ id: `u_${roleId}`, owner: "player", role: roleId, q: spot.q, r: spot.r, mov: 2, maxMov: 2 });
  }

  // ====== 3D BATTLE ARENA: REFLEX CRIT TIMER + BOOST RING + 3-SLOT TACTIC DECK ======
  let battle = null, qTimerRaf = null, boostRaf = null;
  function pickQ(roleId, lv, isBoss) {
    const m = metaOf(roleId), sp = (window.SHORT_Q && window.SHORT_Q[roleId]) || [];
    const ti = isBoss ? Math.min(sp.length - 1, 4) : Math.min(sp.length - 1, Math.floor((Math.max(1, lv) - 1) / 2));
    const cands = [];
    [ti, ti + 1, ti - 1].forEach((i) => {
      if (i >= 0 && i < sp.length) {
        const it = sp[i];
        cands.push({ key: `S_${roleId}_${i}`, prompt: it.q, correct: it.a, w: it.w.slice(0, 3), npcCallout: it.npc || m.callout, missCallout: it.miss || m.missCallout || "Missed!", tip: it.tip || "" });
      }
    });
    const qb = (window.QB && window.QB[roleId]) || [];
    const qi = isBoss ? qb.length - 1 : Math.max(0, Math.min(qb.length - 1, lv - 1));
    if (qb[qi]) {
      const t = Array.isArray(qb[qi][0]) ? qb[qi][0] : qb[qi];
      if (t && typeof t[0] === "string" && t[0].length <= 92 && String(t[1]).length <= 34) {
        cands.push({ key: `Q_${roleId}_${qi}`, prompt: t[0], correct: String(t[1]), w: [String(t[2]), String(t[3]), String(t[4])], npcCallout: m.callout, missCallout: m.missCallout || "Missed!", tip: String(t[5] || "") });
      }
    }
    const seen = state.seenQ[roleId] || [];
    const fresh = cands.filter((c) => !seen.includes(c.key));
    const chosen = (fresh.length ? fresh : cands)[0] || { key: "FB", prompt: "2 + 3 × 4 = ?", correct: "14", w: ["20", "24", "9"], npcCallout: "14!", missCallout: "Order Slip…", tip: "Multiply before add." };
    state.seenQ[roleId] = [...seen.slice(-4), chosen.key];
    const opts = [chosen.correct, ...chosen.w].sort(() => Math.random() - 0.5);
    return { prompt: chosen.prompt, correct: chosen.correct, opts, npcCallout: chosen.npcCallout, missCallout: chosen.missCallout, explain: `${chosen.prompt} → ${chosen.correct}. ${chosen.tip || ""}` };
  }

  function updateTacticsUI() {
    if (!battle) return;
    $("energyVal").textContent = battle.energy;
    const isPlayer = battle.currentRole === state.heroRole && !battle.busy;
    $("tacOverclock").disabled = battle.energy < 2 || battle.overclock;
    $("tacOverclock").classList.toggle("active", battle.overclock);
    $("tacAegis").disabled = battle.energy < 2 || battle.aegis;
    $("tacAegis").classList.toggle("active", battle.aegis);
    $("tacScan").disabled = !isPlayer || battle.energy < 1 || battle.scanned;
  }

  function startBattle(pathId, lv, isBoss) {
    const pathObj = window.CAMPAIGN.find((p) => p.id === pathId) || window.CAMPAIGN[0];
    const node = !isBoss ? pathObj.nodes[lv - 1] : null;
    const terrainId = isBoss ? "boss_spire" : (node.terrain || "plateau");
    const rolesPool = isBoss ? pathObj.bossRoles.slice() : node.roles.slice();
    if (!rolesPool.includes(state.heroRole)) rolesPool.unshift(state.heroRole);
    const enemyKeys = isBoss ? [pathObj.bossId] : node.enemies.slice();
    const hitsNeeded = isBoss ? Math.max(4, pathObj.bossRounds - techBonuses().bossDmgBonus) : Math.min(4, Math.max(2, 1 + Math.ceil(lv / 4)));

    battle = {
      pathObj, lv, isBoss, terrainId, rolesPool, enemyKeys,
      playerShields: 3, enemyShields: 3, hitsNeeded, hitsDone: 0,
      turnIndex: 0, enemyStarts: false, busy: false,
      energy: 2, overclock: false, aegis: false, scanned: false,
      currentQ: null, currentRole: null, boostBonus: 0, boostLocked: false, qStart: 0
    };

    $("worldHud").classList.add("hidden");
    $("worldTopbar").classList.add("hidden");
    $("battleHud").classList.remove("hidden");
    $("qPopup").classList.add("hidden");
    $("boostRingBtn").classList.add("hidden");
    $("stagePill").textContent = isBoss ? `${pathObj.cellName} • LV 11 BOSS` : `${pathObj.title} • LV ${lv}`;
    $("stagePill").classList.toggle("boss", isBoss);
    $("bossHpWrap").classList.toggle("show", isBoss);
    const npcR = rolesPool.find((r) => r !== state.heroRole) || rolesPool[0];
    $("combatPreview").innerHTML = `
      <span class="up-chip cyan">${(RULESET.terrains[terrainId] || {}).name || "Arena"}</span>
      <span class="up-chip gold">${metaOf(npcR).short} NPC ${Math.round(npcAcc(npcR, terrainId) * 100)}%</span>
      <span class="up-chip gold">Win ★+${isBoss ? pathObj.bossReward.stars : node.reward.stars}</span>
    `;
    $("turnChoiceTitle").textContent = isBoss ? "LV 11 BOSS WAR • WHO STARTS?" : "WHO STARTS FIRST?";
    $("turnChoiceBox").classList.remove("hidden");

    renderShields(); updateTacticsUI();
    if (gl) { gl.enterBattle(state.heroRole, rolesPool, enemyKeys, isBoss); gl.setAegis(state.heroRole, false); }
  }

  function renderShields() {
    if (!battle) return;
    $("playerShields").innerHTML = [0, 1, 2].map((i) => `<div class="shield-orb player ${i >= battle.playerShields ? "cracked" : ""}"></div>`).join("");
    $("enemyShields").innerHTML = [0, 1, 2].map((i) => `<div class="shield-orb enemy ${i >= battle.enemyShields ? "cracked" : ""}"></div>`).join("");
    if (battle.isBoss) $("bossHpFill").style.width = `${Math.max(0, Math.round(((battle.hitsNeeded - battle.hitsDone) / battle.hitsNeeded) * 100))}%`;
  }

  function stopLoops() { if (qTimerRaf) { cancelAnimationFrame(qTimerRaf); qTimerRaf = null; } if (boostRaf) { cancelAnimationFrame(boostRaf); boostRaf = null; } }

  function nextTurn() {
    stopLoops();
    if (!battle) return;
    if (battle.hitsDone >= battle.hitsNeeded || battle.enemyShields <= 0) return endBattle(true);
    if (battle.playerShields <= 0) return endBattle(false);

    battle.energy = Math.min(5, battle.energy + 1);
    battle.scanned = false; battle.boostBonus = 0; battle.boostLocked = false;
    let r = state.heroRole;
    if (battle.turnIndex === 0) r = battle.enemyStarts ? (battle.rolesPool.find((x) => x !== state.heroRole) || "ChemicalEngineer") : state.heroRole;
    else if (battle.turnIndex % 2 !== (battle.enemyStarts ? 1 : 0)) {
      const others = battle.rolesPool.filter((x) => x !== state.heroRole);
      r = others.length ? others[Math.floor(Math.random() * others.length)] : state.heroRole;
    }
    const isPlayer = r === state.heroRole, q = pickQ(r, battle.lv, battle.isBoss), m = metaOf(r);
    battle.currentRole = r; battle.currentQ = q; battle.busy = false;
    $("qText").textContent = q.prompt;
    $("qPopup").classList.remove("hidden");
    $("qPopup").classList.toggle("npc-mode", !isPlayer);
    $("qStreakTag").textContent = state.streak >= 2 ? `🔥 ${state.streak}x` : "";
    updateTacticsUI();

    if (isPlayer) {
      $("boostRingBtn").classList.add("hidden");
      $("qBadge").textContent = `${m.short} • YOUR TURN`;
      $("qOpts").style.display = "grid"; $("qReadonlyNote").style.display = "none"; $("qOpts").innerHTML = "";
      q.opts.forEach((opt) => {
        const b = document.createElement("button"); b.type = "button"; b.className = "q-opt"; b.textContent = opt;
        b.onclick = () => {
          if (battle.busy) return;
          stopLoops();
          const elapsed = (performance.now() - battle.qStart) / 1000;
          const isCrit = opt === q.correct && elapsed <= 5.5;
          battle.busy = true;
          document.querySelectorAll(".q-opt").forEach((x) => { x.disabled = true; if (x.textContent === q.correct) x.classList.add("correct"); });
          if (opt !== q.correct) b.classList.add("wrong");
          resolveStrike(opt === q.correct, r, isCrit, opt === q.correct ? q.npcCallout : "Blocked!");
        };
        $("qOpts").appendChild(b);
      });
      // Shrinking 12s Reflex Timer (fast answer <= 5.5s = CRIT ×2!)
      battle.qStart = performance.now();
      const tickT = () => {
        if (!battle || battle.busy) return;
        const pct = Math.max(0, 1 - (performance.now() - battle.qStart) / 12000);
        $("qTimerFill").style.width = `${pct * 100}%`;
        if (pct > 0) qTimerRaf = requestAnimationFrame(tickT);
      };
      qTimerRaf = requestAnimationFrame(tickT);
    } else {
      // NPC TURN: Read-only question + LIVE HANDS-ON TIMING BOOST RING!
      $("qBadge").textContent = `🔒 LOCKED • NPC • ${m.short}`;
      $("qOpts").style.display = "none"; $("qOpts").innerHTML = "";
      $("qReadonlyNote").style.display = "block";
      $("qReadonlyNote").textContent = `TAP BOOST RING WHEN IT HITS GOLD!`;
      $("qTimerFill").style.width = "100%";

      const br = $("boostRingBtn"), sh = $("brShrink");
      br.classList.remove("hidden");
      const startB = performance.now(), durB = 1800;
      const tickB = () => {
        if (!battle) return;
        const p = Math.min(1, (performance.now() - startB) / durB);
        const sz = 112 - p * 84;
        sh.style.width = `${sz}px`; sh.style.height = `${sz}px`;
        $("qTimerFill").style.width = `${(1 - p) * 100}%`;
        if (p < 1 && !battle.boostLocked) boostRaf = requestAnimationFrame(tickB);
        else if (!battle.boostLocked) finishNpcTurn(r, q, m);
      };
      boostRaf = requestAnimationFrame(tickB);

      br.onclick = () => {
        if (!battle || battle.boostLocked) return;
        battle.boostLocked = true; stopLoops();
        const p = Math.min(1, (performance.now() - startB) / durB);
        const sz = 112 - p * 84;
        if (sz >= 44 && sz <= 74) {
          battle.boostBonus = 0.35; sfx.boost(); juice("PERFECT BOOST +35%!", "cyan");
        } else {
          battle.boostBonus = 0.12; sfx.tap(); juice("BOOST +12%", "cyan");
        }
        finishNpcTurn(r, q, m);
      };
    }
  }

  function finishNpcTurn(r, q, m) {
    $("boostRingBtn").classList.add("hidden");
    const acc = Math.min(0.99, npcAcc(r, battle.terrainId) + battle.boostBonus);
    const ok = Math.random() < acc;
    $("qReadonlyNote").textContent = ok ? `${m.short} NPC: ${q.correct}` : `${m.short} NPC MISSED • COUNTER!`;
    resolveStrike(ok, r, battle.boostBonus >= 0.35 && ok, ok ? `NPC: ${q.npcCallout}` : `NPC: ${q.missCallout}`);
  }

  function resolveStrike(ok, r, isCrit, label) {
    if (!battle) return;
    const m = metaOf(r), colHex = parseInt((m.color || "#ffb52e").replace("#", ""), 16);
    const dmg = ok ? ((isCrit || battle.overclock) ? 2 : 1) : 0;
    if (ok) {
      state.streak += 1;
      if (isCrit || battle.overclock) {
        sfx.crit();
        battle.energy = Math.min(5, battle.energy + (isCrit ? 1 : 0));
        juice(battle.overclock ? "OVERCLOCK 2×!" : `CRIT ×2! 🔥${state.streak}`);
      } else {
        sfx.combo(state.streak);
        if (state.streak >= 2) juice(`${state.streak}× STREAK!`);
      }
      battle.overclock = false;
      if (gl) { gl.lunge(r, true); gl.fireBolt(true, colHex, dmg >= 2); }
      setTimeout(() => {
        if (!battle) return;
        battle.hitsDone += dmg;
        battle.enemyShields = Math.max(0, battle.enemyShields - dmg);
        renderShields();
      }, 280);
    } else {
      state.streak = 0;
      if (battle.aegis || Math.random() < shieldSave(r)) {
        battle.aegis = false; sfx.save();
        if (gl) { gl.setAegis(state.heroRole, false); gl.fireBolt(false, 0x38e1ff, false); }
        juice("SHIELD SAVED!", "cyan");
      } else {
        sfx.crack();
        if (gl) { gl.lunge(r, false); gl.fireBolt(false, 0xff445d, false); }
        setTimeout(() => {
          if (!battle) return;
          battle.playerShields = Math.max(0, battle.playerShields - 1);
          renderShields();
        }, 280);
      }
    }
    battle.turnIndex += 1; updateTacticsUI();
    setTimeout(() => { if (battle) nextTurn(); }, 1180);
  }

  function endBattle(won) {
    stopLoops();
    if (!battle) return;
    $("qPopup").classList.add("hidden"); $("boostRingBtn").classList.add("hidden");
    const { pathObj, lv, isBoss } = battle, btns = $("resultBtns"); btns.innerHTML = "";
    if (won) {
      sfx.win();
      if (gl) gl.burst(0, 1.3, 0, 0xffd452, 46, 0.25);
      let stars = 0, acad = 0, msg = "";
      const sMult = state.streak >= 3 ? 1.35 : (state.streak >= 2 ? 1.15 : 1);
      if (isBoss) {
        const first = !state.bossDefeated[pathObj.id];
        state.bossDefeated[pathObj.id] = true;
        Object.values(state.tiles).forEach((t) => { if (t.pathId === pathObj.id) t.owner = "player"; });
        state.units = state.units.filter((u) => u.owner !== (pathObj.id === "path1" ? "crimson" : "obsidian"));
        stars = Math.round((first ? pathObj.bossReward.stars : 55) * sMult);
        acad = Math.round((first ? pathObj.bossReward.acad : 80) * sMult);
        $("resultTitle").textContent = "CITADEL CONQUERED!"; $("resultTitle").className = "result-title";
        msg = `${pathObj.cellName} IS YOURS!`;
      } else {
        const node = pathObj.nodes[lv - 1], first = lv > (state.pathCleared[pathObj.id] || 0);
        if (first) {
          state.pathCleared[pathObj.id] = lv;
          const co = (pathObj.id === "path1" ? BP.path1 : BP.path2)[lv - 1];
          if (co && state.tiles[HEX.key(co.q, co.r)]) state.tiles[HEX.key(co.q, co.r)].owner = "player";
        }
        stars = Math.round((first ? node.reward.stars : 12) * sMult);
        acad = Math.round((first ? node.reward.acad + (node.acadBonus || 0) : 16) * sMult);
        if (node.unlock && !state.unlocked[node.unlock]) { state.unlocked[node.unlock] = true; spawnUnit(node.unlock); msg = `+${fullName(node.unlock).toUpperCase()} JOINED!`; }
        $("resultTitle").textContent = `LV ${lv} CLEARED!`; $("resultTitle").className = "result-title";
        if (!msg) msg = lv === 10 ? "LV 11 BOSS UNLOCKED!" : `STREAK 🔥 ${state.streak}x`;
      }
      state.stars += stars; state.acad += acad; state.turn += 1; saveState();
      $("resultSub").textContent = msg;
      $("resultRewards").innerHTML = `<div class="reward-chip">★ +${stars}</div><div class="reward-chip">⚛ +${acad}</div>`;
      const wm = document.createElement("button"); wm.className = "act-btn"; wm.textContent = "3D MAP"; wm.onclick = exitBattle;
      const nx = document.createElement("button"); nx.className = "act-btn primary";
      if (!isBoss && lv < 10) { nx.textContent = `PLAY LV ${lv + 1}`; nx.onclick = () => { closeModals(); startBattle(pathObj.id, lv + 1, false); }; }
      else if (!isBoss && lv === 10) { nx.textContent = "BOSS LV 11"; nx.className = "act-btn danger"; nx.onclick = () => { closeModals(); startBattle(pathObj.id, 11, true); }; }
      else { nx.textContent = "WORLD MAP"; nx.onclick = exitBattle; }
      btns.append(wm, nx);
    } else {
      sfx.lose(); state.streak = 0; saveState();
      $("resultTitle").textContent = isBoss ? "BOSS REPELLED" : "SHIELDS BROKEN"; $("resultTitle").className = "result-title lose";
      $("resultSub").textContent = isBoss ? "RETRY FROM LV 11 BOSS" : `UPGRADE NPCs OR TECH`;
      $("resultRewards").innerHTML = `<div class="reward-chip">0 / 3 SHIELDS</div>`;
      const wm = document.createElement("button"); wm.className = "act-btn"; wm.textContent = "3D MAP"; wm.onclick = exitBattle;
      const rt = document.createElement("button"); rt.className = `act-btn ${isBoss ? "danger" : "primary"}`; rt.textContent = isBoss ? "RETRY LV 11" : `RETRY LV ${lv}`;
      rt.onclick = () => { closeModals(); startBattle(pathObj.id, lv, isBoss); };
      btns.append(wm, rt);
    }
    $("resultModal").classList.add("open");
  }

  function exitBattle() {
    stopLoops(); battle = null; closeModals();
    $("battleHud").classList.add("hidden");
    $("worldHud").classList.remove("hidden");
    $("worldTopbar").classList.remove("hidden");
    if (gl) gl.exitBattle();
    refreshTop(); renderPanel(); sync3D();
  }

  // ====== MODALS (TECH / ARMY / CITY / OVERVIEW / HIVE-PEDIA) ======
  function openTech() {
    sfx.tap();
    const board = $("techBoard"), svg = $("techLinesSvg");
    board.querySelectorAll(".tech-node").forEach((e) => e.remove()); svg.innerHTML = "";
    const co = (t) => ({ x: 17 + t.col * 33, y: 20 + t.row * 30 }), byId = {};
    RULESET.techs.forEach((t) => { byId[t.id] = t; });
    const ns = "http://www.w3.org/2000/svg";
    RULESET.techs.forEach((t) => {
      const to = co(t);
      t.prereqs.forEach((pid) => {
        if (!byId[pid]) return;
        const fr = co(byId[pid]), l = document.createElementNS(ns, "line");
        l.setAttribute("x1", fr.x); l.setAttribute("y1", fr.y); l.setAttribute("x2", to.x); l.setAttribute("y2", to.y);
        l.setAttribute("stroke", state.techs[pid] && state.techs[t.id] ? "#ffb52e" : (state.techs[pid] ? "#38e1ff" : "rgba(120,165,215,0.28)"));
        l.setAttribute("stroke-width", "0.8"); svg.appendChild(l);
      });
    });
    const y = empireYields();
    RULESET.techs.forEach((t) => {
      const p = co(t), done = !!state.techs[t.id], act = state.currentTech === t.id, ok = t.prereqs.every((pid) => !!state.techs[pid]);
      const turns = Math.max(1, Math.ceil((t.costAcad - (act ? state.techProgress : 0)) / Math.max(1, y.acad)));
      const b = document.createElement("button"); b.type = "button";
      b.className = `tech-node ${done ? "done" : (act ? "researching" : (ok ? "avail" : ""))}`;
      b.style.left = p.x + "%"; b.style.top = p.y + "%"; b.disabled = done || !ok;
      b.innerHTML = `<strong>${t.name}</strong><small>${t.tag}</small><span class="tech-cost">${done ? "DONE" : (act ? `ACTIVE • ${turns}T (TAP RUSH)` : `⚛ ${t.costAcad} • ${turns}T`)}</span>${act ? `<div class="tech-prog"><div style="width:${Math.min(100, Math.round((state.techProgress / t.costAcad) * 100))}%"></div></div>` : ""}`;
      if (!done && ok) b.onclick = () => {
        if (act && state.acad >= t.costAcad) {
          state.acad -= t.costAcad; state.techs[t.id] = true; state.currentTech = null; state.techProgress = 0;
          if (t.unlockRole) { state.unlocked[t.unlockRole] = true; spawnUnit(t.unlockRole); }
          sfx.win(); juice(`TECH: ${t.name.toUpperCase()}!`, "cyan");
        } else { state.currentTech = t.id; state.techProgress = 0; sfx.tap(); }
        saveState(); refreshTop(); openTech(); sync3D();
      };
      board.appendChild(b);
    });
    $("techModal").classList.add("open");
  }

  function openArmy() {
    sfx.tap(); const grid = $("armyGrid"); grid.innerHTML = "";
    CORE_ROSTER.forEach((r) => {
      const m = metaOf(r), un = !!state.unlocked[r], ih = r === state.heroRole, lv = state.levels[r] || 1, acc = Math.round(npcAcc(r) * 100), co = upCost(lv);
      const can = un && lv < 10 && state.stars >= co.stars && state.acad >= co.acad;
      const c = document.createElement("div"); c.className = `squad-card ${ih ? "is-hero" : ""} ${un ? "" : "locked"}`;
      c.innerHTML = `<div class="squad-card-img"><img src="${m.portrait}" alt="" /></div><h3>${shortName(r)}</h3><div class="squad-lv">${un ? `LV.${lv} • ${acc}% NPC • MOV ${unitMaxMov(r)}` : "TECH / PATH"}</div><div class="squad-acc"><div style="width:${acc}%"></div></div><div class="promo-chips">${RULESET.promotions.map((p) => `<span class="promo-chip ${lv >= p.reqLv ? "" : "off"}">${p.name}</span>`).join("")}</div><button class="act-btn ${ih ? "primary" : ""}" style="width:100%" data-h="${r}" ${!un ? "disabled" : ""}>${ih ? "ACTIVE HERO" : (un ? "SET HERO" : "LOCKED")}</button>${un && lv < 10 ? `<button class="act-btn" style="width:100%" data-u="${r}" ${!can ? "disabled" : ""}>UP ★${co.stars} ⚛${co.acad}</button>` : ""}`;
      const bh = c.querySelector("[data-h]"); if (bh && un && !ih) bh.onclick = () => { state.heroRole = r; saveState(); openArmy(); renderPanel(); sync3D(); };
      const bu = c.querySelector("[data-u]"); if (bu) bu.onclick = () => { if (state.stars < co.stars || state.acad < co.acad) return; state.stars -= co.stars; state.acad -= co.acad; state.levels[r] = lv + 1; sfx.win(); saveState(); refreshTop(); openArmy(); renderPanel(); sync3D(); };
      grid.appendChild(c);
    });
    $("armyModal").classList.add("open");
  }

  function openCity(tile) {
    sfx.tap(); $("cityTitle").textContent = (tile.cityName || RULESET.terrains[tile.terrain].name).toUpperCase();
    const y = tileYields(tile);
    let h = `<div class="info-box" style="margin-bottom:12px;"><h3>3D Hex Yields</h3><p>★ +${y.stars}/t • ⚛ +${y.acad}/t • ${RULESET.terrains[tile.terrain].tag}</p></div><div class="two-col">`;
    RULESET.improvements.forEach((imp) => {
      const built = tile.improvement === imp.id, tok = !imp.reqTech || !!state.techs[imp.reqTech], can = !built && tok && state.stars >= imp.costStars;
      h += `<div class="info-box"><h3>${imp.name}</h3><p>${imp.desc}</p><button class="act-btn ${built ? "primary" : ""}" data-imp="${imp.id}" ${!can ? "disabled" : ""}>${built ? "BUILT" : (!tok ? "TECH NEEDED" : `BUILD ★${imp.costStars}`)}</button></div>`;
    });
    $("cityBody").innerHTML = h + "</div>";
    $("cityBody").querySelectorAll("[data-imp]").forEach((btn) => {
      btn.onclick = () => {
        const imp = RULESET.improvements.find((i) => i.id === btn.dataset.imp);
        if (!imp || state.stars < imp.costStars) return;
        state.stars -= imp.costStars; tile.improvement = imp.id; sfx.win();
        juice(`${imp.short} BUILT!`); saveState(); refreshTop(); renderPanel(); openCity(tile); sync3D();
      };
    });
    $("cityModal").classList.add("open");
  }

  function openOverview() {
    sfx.tap(); const y = empireYields();
    $("overviewBody").innerHTML = `
      <div class="info-box"><h3>Empire</h3><p>${currentEra().name}<br/>Turn ${state.turn} • Streak 🔥 ${state.streak}x</p></div>
      <div class="info-box"><h3>Yields / Turn</h3><p>★ +${y.stars}/t • ⚛ +${y.acad}/t</p></div>
      <div class="info-box"><h3>Path 1 • Crimson Spire</h3><p>${state.bossDefeated.path1 ? "CONQUERED" : `${state.pathCleared.path1}/10 → LV 11 Boss`}</p></div>
      <div class="info-box"><h3>Path 2 • Obsidian Arc</h3><p>${state.bossDefeated.path2 ? "CONQUERED" : `${state.pathCleared.path2}/10 → LV 11 Boss`}</p></div>
    `;
    $("overviewModal").classList.add("open");
  }

  let pTab = "terrains";
  function openPedia() {
    sfx.tap(); const tabs = ["terrains", "improvements", "techs", "promotions"];
    $("pediaTabs").innerHTML = tabs.map((t) => `<button class="tab-btn ${pTab === t ? "active" : ""}" data-pt="${t}">${t.toUpperCase()}</button>`).join("");
    $("pediaTabs").querySelectorAll("[data-pt]").forEach((b) => { b.onclick = () => { pTab = b.dataset.pt; openPedia(); }; });
    let items = [];
    if (pTab === "terrains") items = Object.values(RULESET.terrains).map((x) => `<h3>${x.name}</h3><p>MOV ${x.moveCost} • ★+${x.yields.stars} ⚛+${x.yields.acad}<br/>${x.tag}</p>`);
    if (pTab === "improvements") items = RULESET.improvements.map((x) => `<h3>${x.name}</h3><p>${x.desc} • ★${x.costStars}</p>`);
    if (pTab === "techs") items = RULESET.techs.map((x) => `<h3>${x.name}</h3><p>${x.tag} • ⚛${x.costAcad}</p>`);
    if (pTab === "promotions") items = RULESET.promotions.map((x) => `<h3>${x.name}</h3><p>LV.${x.reqLv} • ${x.effect}</p>`);
    $("pediaBody").innerHTML = items.map((h) => `<div class="info-box">${h}</div>`).join("");
    $("pediaModal").classList.add("open");
  }

  function closeModals() { ["techModal", "armyModal", "cityModal", "overviewModal", "pediaModal", "menuModal", "resultModal", "explainModal"].forEach((id) => $(id).classList.remove("open")); }

  // ====== WIRE EVENTS & BOOT 3D ENGINE ======
  function initUI() {
    $("btnTech").onclick = openTech; $("tbTechPill").onclick = openTech;
    $("btnArmy").onclick = openArmy; $("btnOverview").onclick = openOverview;
    $("btnMenu").onclick = () => { sfx.tap(); $("btnToggleMute").textContent = `🔊 SOUND: ${state.muted ? "OFF" : "ON"}`; $("menuModal").classList.add("open"); };
    $("btnOpenPedia").onclick = () => { closeModals(); openPedia(); };
    $("btnToggleMute").onclick = () => { state.muted = !state.muted; saveState(); $("btnToggleMute").textContent = `🔊 SOUND: ${state.muted ? "OFF" : "ON"}`; };
    $("btnResetGame").onclick = () => { if (confirm("Start new MindIsles 3D game?")) { localStorage.removeItem(SAVE_KEY); location.reload(); } };
    ["CloseTech", "CloseArmy", "CloseCity", "CloseOverview", "ClosePedia", "CloseMenu", "CloseExplain"].forEach((s) => { $("btn" + s).onclick = closeModals; });
    $("btnZoomIn").onclick = () => gl && gl.zoom(-2.0);
    $("btnZoomOut").onclick = () => gl && gl.zoom(2.0);
    $("btnRecenter").onclick = () => { const h = state.units.find((u) => u.owner === "player" && u.role === state.heroRole); if (gl) gl.centerOn(h ? h.q : 0, h ? h.r : 0); };
    $("btnYouFirst").onclick = () => { $("turnChoiceBox").classList.add("hidden"); battle.enemyStarts = false; nextTurn(); };
    $("btnEnemyFirst").onclick = () => { $("turnChoiceBox").classList.add("hidden"); battle.enemyStarts = true; nextTurn(); };
    $("btnLeaveBattle").onclick = exitBattle;
    $("btnExplain").onclick = () => {
      if (battle && battle.currentQ) { $("explainTitle").textContent = `${metaOf(battle.currentRole).short} INSIGHT`; $("explainBody").textContent = battle.currentQ.explain; }
      else { $("explainTitle").textContent = "MINDISLES 3D"; $("explainBody").textContent = "Answer fast for CRIT ×2! Tap the golden Boost Ring on NPC turns! Spend ⚡ Energy on 2× HIT, AEGIS, or SCAN! Race rivals to grab Ancient Ruins!"; }
      $("explainModal").classList.add("open");
    };

    // Live 3-Slot Tactic Cards
    $("tacOverclock").onclick = () => {
      if (!battle || battle.energy < 2 || battle.overclock) return;
      battle.energy -= 2; battle.overclock = true; sfx.crit(); juice("2× OVERCLOCK ARMED!"); updateTacticsUI();
    };
    $("tacAegis").onclick = () => {
      if (!battle || battle.energy < 2 || battle.aegis) return;
      battle.energy -= 2; battle.aegis = true; sfx.save(); if (gl) gl.setAegis(state.heroRole, true); juice("AEGIS DOME UP!", "cyan"); updateTacticsUI();
    };
    $("tacScan").onclick = () => {
      if (!battle || battle.energy < 1 || battle.scanned || battle.currentRole !== state.heroRole) return;
      battle.energy -= 1; battle.scanned = true; sfx.boost();
      const wrongs = Array.from(document.querySelectorAll(".q-opt")).filter((b) => b.textContent !== battle.currentQ.correct && !b.classList.contains("eliminated"));
      wrongs.sort(() => Math.random() - 0.5).slice(0, 2).forEach((b) => { b.classList.add("eliminated"); b.disabled = true; });
      juice("2 TRAPS ZAPPED!", "cyan"); updateTacticsUI();
    };

    refreshTop(); renderPanel();
  }

  function boot3D() {
    if (!window.MindIsles3D) { setTimeout(boot3D, 60); return; }
    try {
      gl = new window.MindIsles3D($("glCanvas"), onTileTap);
      sync3D();
    } catch (e) {
      toast("WebGL unavailable — try Chrome/Safari.");
    }
  }

  initUI();
  boot3D();
})();
