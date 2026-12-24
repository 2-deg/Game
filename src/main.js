/* Crownvale — UI Controller, Input Handler & Animation Loop */
(function () {
  "use strict";

  const M = window.CV_MAPS;
  const A = window.CV_AUDIO;
  const $ = (id) => document.getElementById(id);

  let selectedBuildType = null; // "mine" | "archer" | "cannon" | "barracks" | "wall"
  let selectedBuildingId = null;
  let toastTimer = null;

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  let sim = null;
  let ren = null;
  sim = new window.CV_SIM({
    onToast: showToast,
    onUI: () => { if (sim && ren) syncUI(); },
    onWaveClear: (waveNum, bonus) => openPerkDraft(waveNum, bonus),
    onRaidEnd: (res) => openRaidResult(res),
    onGameOver: () => openGameOver(),
    onHome: () => { selectedBuildType = null; selectedBuildingId = null; if (ren) { ren.selectedTile = null; ren.resize(); } syncUI(); }
  });

  const canvas = $("gameCanvas");
  ren = new window.CV_RENDER(canvas, sim);
  window.addEventListener("resize", () => ren.resize());

  // ====== KEYBOARD CONTROLS (WASD / Arrows move Hero, Space = Whirlwind) ======
  const keys = new Set();
  function updateHeroKeys() {
    let dx = 0, dy = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
    const len = Math.hypot(dx, dy);
    sim.heroInput.dx = len > 0 ? dx / len : 0;
    sim.heroInput.dy = len > 0 ? dy / len : 0;
  }
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") { e.preventDefault(); sim.triggerHeroDash(); return; }
    keys.add(e.code); updateHeroKeys();
  });
  window.addEventListener("keyup", (e) => { keys.delete(e.code); updateHeroKeys(); });

  // ====== CANVAS TAP / POINTER INPUT ======
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    ren.hoverTile = ren.screenToGrid(e.clientX - r.left, e.clientY - r.top);
  });
  canvas.addEventListener("pointerleave", () => { ren.hoverTile = null; });
  canvas.addEventListener("pointerdown", (e) => {
    const r = canvas.getBoundingClientRect();
    const pt = ren.screenToGrid(e.clientX - r.left, e.clientY - r.top);
    const { gx, gy, x, y } = pt;

    if (sim.mode === "raid") {
      sim.deployRaidTroop(gx, gy);
      return;
    }

    // Home Mode: build, select building, or move Hero!
    const existing = sim.getBuildingAt(gx, gy);
    if (existing) {
      A.tap();
      selectedBuildType = null;
      selectedBuildingId = existing.id;
      ren.selectedTile = { gx, gy };
      syncUI();
      return;
    }
    if (selectedBuildType && sim.canBuildAt(gx, gy)) {
      const built = sim.buildOnTile(gx, gy, selectedBuildType);
      if (built) {
        const b = sim.getBuildingAt(gx, gy);
        selectedBuildingId = b ? b.id : null;
        ren.selectedTile = { gx, gy };
      } else {
        showToast("Not enough Gold!");
      }
      syncUI();
      return;
    }
    // Tap empty grass/road to move Hero smoothly!
    const ch = sim.getTile(gx, gy);
    if (ch !== "W" && ch !== "T") {
      selectedBuildingId = null;
      ren.selectedTile = null;
      sim.heroInput.moveTo = { x, y };
      syncUI();
    }
  });

  // ====== HUD & DOCK RENDERING ======
  const BUILD_ORDER = ["mine", "archer", "cannon", "barracks", "wall"];
  const RAID_ORDER = ["knight", "archer", "giant", "mage"];

  function syncUI() {
    $("hudGold").textContent = Math.floor(sim.save.gold);
    $("hudCps").textContent = `+${sim.totalCps().toFixed(0)}/s`;
    $("hudGems").textContent = Math.floor(sim.save.gems);
    $("hudWave").textContent = `W${sim.save.wave}`;

    const isRaid = sim.mode === "raid";
    $("hudCps").classList.toggle("hidden", isRaid);
    $("hudWavePill").classList.toggle("hidden", isRaid);
    $("hudRaidPill").classList.toggle("hidden", !isRaid);
    $("btnOpenRaid").classList.toggle("hidden", isRaid);
    if (isRaid) {
      const pct = Math.round((sim.raidDestroyed / Math.max(1, sim.raidTotalBuildings)) * 100);
      $("hudRaidStars").textContent = "★".repeat(sim.raidStarsEarned) + "☆".repeat(3 - sim.raidStarsEarned);
      $("hudRaidPct").textContent = `${pct}%`;
      $("hudRaidTime").textContent = `${Math.ceil(sim.raidTimer)}s`;
    }

    // Affordability dot on ARMY
    const hCost = Math.round(70 * Math.pow(1.42, sim.save.heroLv - 1));
    const canAny = (sim.save.heroLv < 10 && sim.save.gold >= hCost) || RAID_ORDER.some((id) => (sim.save.unitLvs[id] || 1) < 6 && sim.save.gold >= Math.round(65 * Math.pow(1.48, (sim.save.unitLvs[id] || 1) - 1)));
    $("armyDot").classList.toggle("hidden", !canAny);

    // Bottom Dock state
    $("buildDock").classList.toggle("hidden", isRaid || sim.phase === "wave");
    $("waveDock").classList.toggle("hidden", isRaid || sim.phase !== "wave");
    $("raidDock").classList.toggle("hidden", !isRaid);

    if (!isRaid && sim.phase === "build") {
      $("waveBtnSub").textContent = `WAVE ${sim.save.wave}`;
      const bc = $("buildCards");
      bc.innerHTML = "";
      BUILD_ORDER.forEach((id) => {
        const d = M.BUILDINGS[id];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `b-card ${selectedBuildType === id ? "active" : ""} ${sim.save.gold < d.cost ? "poor" : ""}`;
        btn.innerHTML = `<span class="b-ico">${d.ico}</span><strong>${d.name.split(" ")[0]}</strong><small>🪙${d.cost}</small>`;
        btn.onclick = () => {
          A.tap();
          selectedBuildType = selectedBuildType === id ? null : id;
          selectedBuildingId = null;
          ren.selectedTile = null;
          if (selectedBuildType) showToast(`Tap grass to build ${d.name}!`);
          syncUI();
        };
        bc.appendChild(btn);
      });
    } else if (!isRaid && sim.phase === "wave") {
      const left = sim.units.filter((u) => u.team === "enemy").length + sim.spawnQueue.length;
      $("enemiesLeft").textContent = String(left);
      $("dashLabel").textContent = sim.dashCd > 0 ? `${sim.dashCd.toFixed(1)}s` : "WHIRLWIND";
      $("btnDash").disabled = sim.dashCd > 0;
    } else if (isRaid) {
      const rc = $("raidCards");
      rc.innerHTML = "";
      RAID_ORDER.forEach((id) => {
        const d = M.UNITS[id];
        const cnt = sim.raidTroopBudget[id] || 0;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `b-card ${sim.raidSelectedTroop === id ? "active" : ""} ${cnt <= 0 ? "poor" : ""}`;
        btn.innerHTML = `<span class="b-ico">${d.ico}</span><strong>${d.name}</strong><small>×${cnt}</small>`;
        btn.onclick = () => { A.tap(); sim.raidSelectedTroop = id; syncUI(); };
        rc.appendChild(btn);
      });
    }

    // Selected Building Bar
    const selB = selectedBuildingId && !isRaid ? sim.buildings.find((b) => b.id === selectedBuildingId && b.hp > 0) : null;
    if (selB) {
      const def = M.BUILDINGS[selB.type];
      $("selBar").classList.remove("hidden");
      $("selName").textContent = `${def.ico} ${def.name} Lv.${selB.lv}`;
      const statExtra = selB.type === "mine" ? ` • +${def.cps[selB.lv - 1]}/s` : (def.dmg ? ` • DMG ${def.dmg[selB.lv - 1]}` : "");
      $("selStats").textContent = `HP ${Math.ceil(selB.hp)}/${selB.maxHp}${statExtra}`;
      const canUp = selB.lv < def.maxLv;
      if (canUp) {
        const cost = def.upCost[selB.lv];
        $("btnSelUp").classList.remove("hidden");
        $("btnSelUp").textContent = `UP 🪙${cost}`;
        $("btnSelUp").disabled = sim.save.gold < cost;
      } else {
        $("btnSelUp").classList.remove("hidden");
        $("btnSelUp").textContent = "MAX";
        $("btnSelUp").disabled = true;
      }
      $("btnSelSell").classList.toggle("hidden", selB.type === "keep");
    } else {
      $("selBar").classList.add("hidden");
    }
  }

  // ====== MODALS ======
  function closeModals() {
    ["raidModal", "armyModal", "perkModal", "resultModal"].forEach((id) => $(id).classList.remove("open"));
  }

  function openRaidModal() {
    A.tap();
    const list = $("raidList"); list.innerHTML = "";
    M.RAID_BASES.forEach((b) => {
      const st = sim.save.raidStars[b.id] || 0;
      const el = document.createElement("div");
      el.className = "item-card";
      el.innerHTML = `
        <span class="diff-tag ${b.diff.toLowerCase()}">${b.diff}</span>
        <h3>${b.name}</h3>
        <div class="stars-badge">${"★".repeat(st)}${"☆".repeat(3 - st)}</div>
        <p>Loot: 🪙${b.rewardGold} • 💎${b.rewardGems}</p>
        <button class="btn-red-sm" style="width:100%;padding:9px;" type="button">ATTACK</button>
      `;
      el.querySelector("button").onclick = () => {
        closeModals();
        selectedBuildType = null; selectedBuildingId = null; ren.selectedTile = null;
        sim.startRaid(b.id);
        ren.resize();
        showToast("Tap the blue outer rim to drop your army!");
      };
      list.appendChild(el);
    });
    $("raidModal").classList.add("open");
  }

  function openArmyModal() {
    A.tap();
    const list = $("armyList"); list.innerHTML = "";
    // Hero Card
    const hCost = Math.round(70 * Math.pow(1.42, sim.save.heroLv - 1));
    const hCard = document.createElement("div");
    hCard.className = "item-card";
    hCard.style.borderColor = "#f7be38";
    hCard.innerHTML = `
      <div class="ic-ico">👑</div>
      <h3>Commander Hero</h3>
      <p>LV.${sim.save.heroLv}/10 • Strong AoE Whirlwind &amp; Aura</p>
      <button class="btn-green" style="width:100%" type="button" ${sim.save.heroLv >= 10 || sim.save.gold < hCost ? "disabled" : ""}>${sim.save.heroLv >= 10 ? "MAX LV" : `UP 🪙${hCost}`}</button>
    `;
    hCard.querySelector("button").onclick = () => { if (sim.upgradeHero()) openArmyModal(); };
    list.appendChild(hCard);

    RAID_ORDER.forEach((id) => {
      const d = M.UNITS[id];
      const lv = sim.save.unitLvs[id] || 1;
      const cost = Math.round(65 * Math.pow(1.48, lv - 1));
      const c = document.createElement("div");
      c.className = "item-card";
      c.innerHTML = `
        <div class="ic-ico">${d.ico}</div>
        <h3>${d.name}</h3>
        <p>LV.${lv}/6 • HP ${Math.round(d.hp * (1 + (lv - 1) * 0.22))} • DMG ${Math.round(d.dmg * (1 + (lv - 1) * 0.22))}</p>
        <button class="btn-green" style="width:100%" type="button" ${lv >= 6 || sim.save.gold < cost ? "disabled" : ""}>${lv >= 6 ? "MAX LV" : `UP 🪙${cost}`}</button>
      `;
      c.querySelector("button").onclick = () => { if (sim.upgradeUnitType(id)) openArmyModal(); };
      list.appendChild(c);
    });
    $("armyModal").classList.add("open");
  }

  function openPerkDraft(waveNum, bonusGold) {
    $("perkSub").textContent = `Wave ${waveNum} defeated! Bonus +${bonusGold} Gold earned.`;
    const box = $("perkList"); box.innerHTML = "";
    const picks = M.PERKS.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    picks.forEach((pk) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "perk-card";
      b.innerHTML = `<span class="p-ico">${pk.ico}</span><strong>${pk.name}</strong><small>${pk.desc}</small>`;
      b.onclick = () => { sim.applyPerk(pk.id); closeModals(); showToast(`${pk.ico} ${pk.name} active!`); };
      box.appendChild(b);
    });
    $("perkModal").classList.add("open");
  }

  function openRaidResult(res) {
    $("resStars").textContent = "★".repeat(res.stars) + "☆".repeat(3 - res.stars);
    $("resTitle").textContent = res.stars >= 1 ? "VICTORY!" : "DEFEAT";
    $("resSub").textContent = `${res.base.name} — ${res.pct}% destroyed`;
    $("resRewards").innerHTML = `<div class="rew-chip">🪙 +${res.gold}</div><div class="rew-chip">💎 +${res.gems}</div>`;
    $("btnResHome").onclick = () => { closeModals(); sim.returnHome(); };
    const idx = M.RAID_BASES.findIndex((x) => x.id === res.base.id);
    const next = M.RAID_BASES[idx + 1] || M.RAID_BASES[0];
    $("btnResAction").textContent = res.stars >= 1 ? (idx < M.RAID_BASES.length - 1 ? "NEXT RAID" : "PLAY AGAIN") : "RETRY";
    $("btnResAction").onclick = () => { closeModals(); sim.startRaid(res.stars >= 1 ? next.id : res.base.id); ren.resize(); };
    $("resultModal").classList.add("open");
  }

  function openGameOver() {
    $("resStars").textContent = "💀";
    $("resTitle").textContent = "KEEP FALLEN";
    $("resSub").textContent = `Reached Wave ${sim.save.wave} • Your gold & upgrades are saved!`;
    $("resRewards").innerHTML = `<div class="rew-chip">Best: Wave ${sim.save.bestWave}</div>`;
    $("btnResHome").onclick = () => { closeModals(); sim.initHome(); };
    $("btnResAction").textContent = "RETRY WAVE";
    $("btnResAction").onclick = () => { closeModals(); sim.initHome(); };
    $("resultModal").classList.add("open");
  }

  // ====== WIRE BUTTONS ======
  $("btnPlayGame").onclick = () => {
    A.horn();
    $("titleOverlay").classList.add("hidden");
    $("hudTop").classList.remove("hidden");
    $("hudBottom").classList.remove("hidden");
    syncUI();
    showToast("Tap grass to build or tap DEFEND to start Wave 1!");
  };
  $("btnStartWave").onclick = () => { selectedBuildType = null; selectedBuildingId = null; ren.selectedTile = null; sim.startWave(); };
  $("btnDash").onclick = () => sim.triggerHeroDash();
  $("btnOpenRaid").onclick = openRaidModal;
  $("btnCloseRaid").onclick = closeModals;
  $("btnOpenArmy").onclick = openArmyModal;
  $("btnCloseArmy").onclick = closeModals;
  $("btnExitRaid").onclick = () => sim.returnHome();
  $("btnSelUp").onclick = () => { if (selectedBuildingId) sim.upgradeBuilding(selectedBuildingId); };
  $("btnSelSell").onclick = () => { if (selectedBuildingId) { sim.sellBuilding(selectedBuildingId); selectedBuildingId = null; ren.selectedTile = null; syncUI(); } };
  $("btnSelClose").onclick = () => { selectedBuildingId = null; ren.selectedTile = null; syncUI(); };
  $("btnMute").onclick = () => { const m = !A.isMuted(); A.setMuted(m); $("btnMute").textContent = m ? "🔇" : "🔊"; };
  $("btnReset").onclick = () => { if (confirm("Restart Crownvale from scratch?")) { sim.resetAll(); selectedBuildType = null; selectedBuildingId = null; ren.selectedTile = null; syncUI(); } };

  // ====== MAIN 60FPS LOOP ======
  let last = performance.now();
  let uiTick = 0;
  function frame(now) {
    const dt = (now - last) / 1000;
    last = now;
    sim.tick(dt);
    ren.render();
    uiTick += dt;
    if (uiTick >= 0.14) { uiTick = 0; syncUI(); }
    requestAnimationFrame(frame);
  }
  syncUI();
  requestAnimationFrame(frame);
})();
