/* Crownvale v2 — UI Controller: Building, Wave Defense, Active Spells (Meteor/Rage/Spin),
 * Fortress Raids + Stealing Guardians, 3-Tap Starr-Drops, Guardian Vault + 3→1 Fuse,
 * Trophy Road, Weapon Evolutions, Hero Skins, Live Rotating Events & 2× Speed!
 */
(function () {
  "use strict";

  const M = window.CV_MAPS;
  const A = window.CV_AUDIO;
  const $ = (id) => document.getElementById(id);

  let selectedBuildType = null;
  let selectedBuildingId = null;
  let targetingMeteor = false;
  let gearTab = "squad"; // "squad" | "weapons" | "skins"
  let toastTimer = null;

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2500);
  }

  let sim = null;
  let ren = null;
  sim = new window.CV_SIM({
    onToast: showToast,
    onUI: () => { if (sim && ren) syncUI(); },
    onWaveClear: (waveNum, bonus) => openPerkDraft(waveNum, bonus),
    onRaidEnd: (res) => openRaidResult(res),
    onGameOver: () => openGameOver(),
    onHome: () => { selectedBuildType = null; selectedBuildingId = null; targetingMeteor = false; if (ren) { ren.selectedTile = null; ren.resize(); } syncUI(); }
  });

  const canvas = $("gameCanvas");
  ren = new window.CV_RENDER(canvas, sim);
  window.addEventListener("resize", () => ren.resize());

  // ====== KEYBOARD CONTROLS (WASD/Arrows Hero, Space = Spin, E = Rage) ======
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
    if (e.code === "KeyE") { sim.castRage(); return; }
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

    // Active Meteor targeting mode (works in BOTH Wave & Raid!)
    if (targetingMeteor) {
      if (sim.castMeteor(x, y)) {
        targetingMeteor = false;
        canvas.classList.remove("targeting");
        syncUI();
      }
      return;
    }

    if (sim.mode === "raid") {
      sim.deployRaidTroop(gx, gy);
      return;
    }

    // Clicking a Guardian Pedestal opens the Vault!
    if (M.PEDESTAL_SPOTS && M.PEDESTAL_SPOTS.some((sp) => sp.x === gx && sp.y === gy)) {
      openVaultModal();
      return;
    }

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

  function fmt(n) {
    n = Math.floor(Number(n) || 0);
    if (n < 1000) return String(n);
    if (n < 1e6) return (n / 1e3).toFixed(n < 1e4 ? 1 : 0).replace(/\.0$/, "") + "K";
    return (n / 1e6).toFixed(2).replace(/\.0+$/, "") + "M";
  }

  function syncUI() {
    $("hudGold").textContent = fmt(sim.save.gold);
    $("hudCps").textContent = `+${fmt(sim.totalCps())}/s`;
    $("hudGems").textContent = fmt(sim.save.gems);
    $("hudTrophies").textContent = fmt(sim.save.trophies || 0);
    $("hudWave").textContent = `W${sim.save.wave}`;
    $("vaultCps").textContent = `+${fmt(sim.pedestalCps() * sim.goldMult())}/s`;

    // Live Rotating Event Pill
    const ev = sim.currentEvent();
    $("eventPill").textContent = `${ev.ico} ${ev.name} • ${Math.ceil(sim.eventTimer)}s`;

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

    // Notification Badges (Drives immediate curiosity & retention!)
    const trReady = M.TROPHY_ROAD.some((tr) => !sim.save.claimedTR[tr.id] && (sim.save.trophies || 0) >= tr.trophies);
    $("trophyDot").classList.toggle("hidden", !trReady);

    const freeDropReady = Date.now() >= (sim.save.freeDropAt || 0);
    const totalDrops = (freeDropReady ? 1 : 0) + (sim.save.dropStock || 0);
    $("dropBadge").classList.toggle("hidden", totalDrops === 0);
    if (totalDrops > 0) $("dropBadge").textContent = String(totalDrops);

    const hCost = Math.round(70 * Math.pow(1.42, sim.save.heroLv - 1));
    const wpNext = M.WEAPONS[(sim.save.weaponTier || 0) + 1];
    const canGear = (sim.save.heroLv < 10 && sim.save.gold >= hCost) || (wpNext && sim.save.gold >= wpNext.cost);
    $("armyDot").classList.toggle("hidden", !canGear);

    // Speed toggle
    $("btnSpeed").textContent = `${sim.speedMult}×`;
    $("btnSpeed").classList.toggle("fast", sim.speedMult > 1);

    // Bottom Dock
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
      $("dashLabel").textContent = sim.dashCd > 0 ? `${sim.dashCd.toFixed(1)}s` : "SPIN";
      $("btnDash").disabled = sim.dashCd > 0;
      $("meteorLabel").textContent = sim.meteorCd > 0 ? `${sim.meteorCd.toFixed(1)}s` : (targetingMeteor ? "TAP MAP!" : "METEOR");
      $("btnMeteor").disabled = sim.meteorCd > 0;
      $("btnMeteor").classList.toggle("active", targetingMeteor);
      $("rageLabel").textContent = sim.rageCd > 0 ? `${sim.rageCd.toFixed(1)}s` : "RAGE";
      $("btnRage").disabled = sim.rageCd > 0;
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
        btn.onclick = () => { A.tap(); targetingMeteor = false; canvas.classList.remove("targeting"); sim.raidSelectedTroop = id; syncUI(); };
        rc.appendChild(btn);
      });
      $("raidMetLbl").textContent = sim.meteorCd > 0 ? `${sim.meteorCd.toFixed(0)}s` : (targetingMeteor ? "TAP!" : "RDY");
      $("btnRaidMeteor").classList.toggle("active", targetingMeteor);
      $("raidRagLbl").textContent = sim.rageCd > 0 ? `${sim.rageCd.toFixed(0)}s` : "RDY";
    }

    // Selected Building Action Bar
    const selB = selectedBuildingId && !isRaid ? sim.buildings.find((b) => b.id === selectedBuildingId && b.hp > 0) : null;
    if (selB) {
      const def = M.BUILDINGS[selB.type];
      $("selBar").classList.remove("hidden");
      $("selName").textContent = `${def.ico} ${def.name} Lv.${selB.lv}`;
      const statExtra = selB.type === "mine" ? ` • +${def.cps[selB.lv - 1]}/s` : (def.dmg ? ` • DMG ${def.dmg[selB.lv - 1]}` : "");
      $("selStats").textContent = `HP ${Math.ceil(selB.hp)}/${selB.maxHp}${statExtra}`;
      const canUp = selB.lv < def.maxLv;
      $("btnSelUp").textContent = canUp ? `UP 🪙${def.upCost[selB.lv]}` : "MAX";
      $("btnSelUp").disabled = !canUp || sim.save.gold < def.upCost[selB.lv];
      $("btnSelSell").classList.toggle("hidden", selB.type === "keep");
    } else {
      $("selBar").classList.add("hidden");
    }
  }

  // ====== MODALS ======
  function closeModals() {
    ["raidModal", "armyModal", "vaultModal", "dropModal", "dropOpenModal", "trophyModal", "perkModal", "resultModal"].forEach((id) => {
      const el = $(id); if (el) el.classList.remove("open");
    });
  }

  function openRaidModal() {
    A.tap();
    const list = $("raidList"); list.innerHTML = "";
    M.RAID_BASES.forEach((b) => {
      const st = sim.save.raidStars[b.id] || 0;
      const g = sim.guardianDef(b.stealGuardian);
      const rar = g ? M.RARITIES[g.rar] : M.RARITIES.common;
      const el = document.createElement("div");
      el.className = "item-card";
      el.innerHTML = `
        <span class="diff-tag ${b.diff.toLowerCase()}">${b.diff}</span>
        <h3>${b.name}</h3>
        <div class="stars-badge">${"★".repeat(st)}${"☆".repeat(3 - st)}</div>
        ${g ? `<div class="steal-chip" style="border-color:${rar.color};color:${rar.color};">Steal: ${g.ico} ${g.name}</div>` : ""}
        <p>🪙${b.rewardGold} • 💎${b.rewardGems} • 🏆+${3 * 18}</p>
        <button class="btn-red-sm" style="width:100%;padding:9px;" type="button">ATTACK</button>
      `;
      el.querySelector("button").onclick = () => {
        closeModals();
        selectedBuildType = null; selectedBuildingId = null; targetingMeteor = false; ren.selectedTile = null;
        sim.startRaid(b.id);
        ren.resize();
        showToast("Tap blue rim to deploy! Hit 2★ to STEAL the Guardian!");
      };
      list.appendChild(el);
    });
    $("raidModal").classList.add("open");
  }

  function openArmyModal() {
    A.tap();
    $("gearTabs").querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.gt === gearTab);
      b.onclick = () => { gearTab = b.dataset.gt; openArmyModal(); };
    });
    const list = $("armyList"); list.innerHTML = "";

    if (gearTab === "squad") {
      const hCost = Math.round(70 * Math.pow(1.42, sim.save.heroLv - 1));
      const hCard = document.createElement("div");
      hCard.className = "item-card"; hCard.style.borderColor = "#f7be38";
      hCard.innerHTML = `<div class="ic-ico">👑</div><h3>Commander Hero</h3><p>LV.${sim.save.heroLv}/10 • ${sim.currentWeapon().name}</p><button class="btn-green" style="width:100%" type="button" ${sim.save.heroLv >= 10 || sim.save.gold < hCost ? "disabled" : ""}>${sim.save.heroLv >= 10 ? "MAX LV" : `UP 🪙${fmt(hCost)}`}</button>`;
      hCard.querySelector("button").onclick = () => { if (sim.upgradeHero()) openArmyModal(); };
      list.appendChild(hCard);

      RAID_ORDER.forEach((id) => {
        const d = M.UNITS[id], lv = sim.save.unitLvs[id] || 1;
        const cost = Math.round(65 * Math.pow(1.48, lv - 1));
        const c = document.createElement("div"); c.className = "item-card";
        c.innerHTML = `<div class="ic-ico">${d.ico}</div><h3>${d.name}</h3><p>LV.${lv}/6 • HP ${Math.round(d.hp * (1 + (lv - 1) * 0.22))} • DMG ${Math.round(d.dmg * (1 + (lv - 1) * 0.22))}</p><button class="btn-green" style="width:100%" type="button" ${lv >= 6 || sim.save.gold < cost ? "disabled" : ""}>${lv >= 6 ? "MAX LV" : `UP 🪙${fmt(cost)}`}</button>`;
        c.querySelector("button").onclick = () => { if (sim.upgradeUnitType(id)) openArmyModal(); };
        list.appendChild(c);
      });
    } else if (gearTab === "weapons") {
      M.WEAPONS.forEach((w, i) => {
        const owned = i <= (sim.save.weaponTier || 0);
        const isNext = i === (sim.save.weaponTier || 0) + 1;
        const c = document.createElement("div"); c.className = "item-card";
        if (i === (sim.save.weaponTier || 0)) c.style.borderColor = w.color;
        c.innerHTML = `<div class="ic-ico">${w.ico}</div><h3>${w.name}</h3><p>${w.desc}</p><button class="${owned ? "btn-gold" : "btn-green"}" style="width:100%" type="button" ${!isNext || sim.save.gold < w.cost ? "disabled" : ""}>${owned ? (i === sim.save.weaponTier ? "EQUIPPED" : "UNLOCKED") : (isNext ? `EVOLVE 🪙${fmt(w.cost)}` : "LOCKED")}</button>`;
        if (isNext) c.querySelector("button").onclick = () => { if (sim.upgradeWeapon()) openArmyModal(); };
        list.appendChild(c);
      });
    } else {
      M.SKINS.forEach((sk) => {
        const owned = sim.save.ownedSkins.includes(sk.id);
        const eq = sim.save.skinId === sk.id;
        const c = document.createElement("div"); c.className = "item-card";
        if (eq) c.style.borderColor = "#2d7ff9";
        c.innerHTML = `<div style="width:42px;height:42px;border-radius:50%;background:${sk.body};border:4px solid ${sk.cape};"></div><h3>${sk.name}</h3><p>${sk.bonus}</p><button class="${eq ? "btn-gold" : (owned ? "btn-green" : "btn-purple-sm")}" style="width:100%" type="button" ${eq || (!owned && sim.save.gems < sk.costGems) ? "disabled" : ""}>${eq ? "EQUIPPED" : (owned ? "EQUIP" : `BUY 💎${sk.costGems}`)}</button>`;
        c.querySelector("button").onclick = () => { if (sim.buyOrEquipSkin(sk.id)) openArmyModal(); };
        list.appendChild(c);
      });
    }
    $("armyModal").classList.add("open");
  }

  // ====== GUARDIAN VAULT (PEDESTALS + SWAP + SELL + 3→1 FUSE!) ======
  function openVaultModal() {
    A.tap();
    const pg = $("pedestalGrid"); pg.innerHTML = "";
    sim.save.pedestals.forEach((gid, slotIdx) => {
      const g = gid ? sim.guardianDef(gid) : null;
      const rar = g ? M.RARITIES[g.rar] : null;
      const c = document.createElement("div"); c.className = "item-card";
      if (rar) c.style.borderColor = rar.color;
      c.innerHTML = g
        ? `<span class="rar-pill" style="background:${rar.color}">${rar.label}</span><div class="ic-ico">${g.ico}</div><h3>${g.name}</h3><p style="color:#1c9c4e;">🪙 +${g.cps}/s</p>`
        : `<div class="ic-ico">＋</div><h3>Slot ${slotIdx + 1}</h3><p>Open Drops or Raid to fill!</p>`;
      pg.appendChild(c);
    });

    const vl = $("vaultList"); vl.innerHTML = "";
    if (!sim.save.vault.length) {
      vl.innerHTML = `<div class="item-card" style="grid-column:1/-1;"><p>Extra Guardians you collect or steal appear here! Get 3 of the same rarity to <strong>FUSE → NEXT TIER!</strong></p></div>`;
    } else {
      sim.save.vault.forEach((gid, idx) => {
        const g = sim.guardianDef(gid); if (!g) return;
        const rar = M.RARITIES[g.rar];
        const c = document.createElement("div"); c.className = "item-card"; c.style.borderColor = rar.color;
        c.innerHTML = `<span class="rar-pill" style="background:${rar.color}">${rar.label}</span><div class="ic-ico">${g.ico}</div><h3>${g.name}</h3><p>🪙 +${g.cps}/s</p><div style="display:flex;gap:4px;width:100%;"><button class="btn-green" style="flex:1;padding:6px 4px;font-size:10px;" data-eq="${idx}">EQUIP</button><button class="btn-red-sm" style="padding:6px 7px;" data-sl="${idx}">+${rar.sell}g</button></div>`;
        c.querySelector("[data-eq]").onclick = () => {
          // Swap into lowest-income pedestal slot automatically!
          let worst = 0, wCps = Infinity;
          sim.save.pedestals.forEach((pid, si) => { const pgd = pid ? sim.guardianDef(pid) : null; const val = pgd ? pgd.cps : -1; if (val < wCps) { wCps = val; worst = si; } });
          sim.equipGuardianToSlot(idx, worst); openVaultModal();
        };
        c.querySelector("[data-sl]").onclick = () => { sim.sellVaultGuardian(idx); openVaultModal(); };
        vl.appendChild(c);
      });
    }
    $("vaultModal").classList.add("open");
  }

  // ====== MYSTERY STARR-DROP SHOP & 3-TAP UPGRADING OPENER ======
  let activeDrop = null;
  function openDropShop() {
    A.tap();
    const shop = $("dropShop"); shop.innerHTML = "";
    const left = Math.max(0, Math.ceil(((sim.save.freeDropAt || 0) - Date.now()) / 1000));
    const hasStock = (sim.save.dropStock || 0) > 0;
    const freeReady = left === 0;

    const freeCard = document.createElement("div"); freeCard.className = "item-card"; freeCard.style.borderColor = "#4ade80";
    freeCard.innerHTML = `<div class="ic-ico">🎁</div><h3>${hasStock ? `Saved Drop (×${sim.save.dropStock})` : "Free Drop"}</h3><p>Refreshes every 45s • Random Rarity Guardian!</p><button class="btn-green" style="width:100%" type="button" ${!hasStock && !freeReady ? "disabled" : ""}>${hasStock ? "OPEN FREE!" : (freeReady ? "CLAIM FREE!" : `${left}s`)}</button>`;
    freeCard.querySelector("button").onclick = () => {
      if (hasStock) sim.save.dropStock -= 1;
      else if (freeReady) sim.save.freeDropAt = Date.now() + 45000;
      else return;
      startDropOpen(null);
    };
    shop.appendChild(freeCard);

    const gCard = document.createElement("div"); gCard.className = "item-card"; gCard.style.borderColor = "#38bdf8";
    gCard.innerHTML = `<div class="ic-ico">📦</div><h3>Rare Drop</h3><p>Guaranteed Rare+ Guardian &amp; Gold!</p><button class="btn-gold" style="width:100%" type="button" ${sim.save.gold < 140 ? "disabled" : ""}>🪙 140</button>`;
    gCard.querySelector("button").onclick = () => { if (sim.save.gold < 140) return; sim.save.gold -= 140; startDropOpen("rare"); };
    shop.appendChild(gCard);

    const pCard = document.createElement("div"); pCard.className = "item-card"; pCard.style.borderColor = "#22d3ee";
    pCard.innerHTML = `<div class="ic-ico">💎</div><h3>Crystal Drop</h3><p>Guaranteed Crystal / Mythic / Prismatic!</p><button class="btn-purple-sm" style="width:100%;padding:9px;" type="button" ${sim.save.gems < 22 ? "disabled" : ""}>💎 22</button>`;
    pCard.querySelector("button").onclick = () => { if (sim.save.gems < 22) return; sim.save.gems -= 22; startDropOpen("crystal"); };
    shop.appendChild(pCard);

    $("dropModal").classList.add("open");
  }

  function startDropOpen(minRar) {
    closeModals();
    const res = sim.rollDrop(minRar);
    activeDrop = { res, taps: 3, opened: false };
    const rar = M.RARITIES[res.rar];
    $("dropRarTag").textContent = "MYSTERY DROP";
    $("dropRarTag").style.background = "#64748b";
    $("dropBigIcon").textContent = "🎁";
    $("dropHint").textContent = "TAP 3× TO CRACK!";
    $("dropStageBtn").style.background = `radial-gradient(circle, #fff3b0, ${rar.color})`;
    $("dropLoot").classList.add("hidden");
    $("btnClaimDrop").classList.add("hidden");
    $("dropOpenModal").classList.add("open");
  }

  function tapDropStage() {
    if (!activeDrop || activeDrop.opened) return;
    const btn = $("dropStageBtn");
    btn.classList.remove("shake"); void btn.offsetWidth; btn.classList.add("shake");
    activeDrop.taps -= 1;
    A.hit();
    if (activeDrop.taps > 0) {
      $("dropHint").textContent = `TAP ${activeDrop.taps}× MORE!`;
      return;
    }
    activeDrop.opened = true;
    const { res } = activeDrop;
    const rar = M.RARITIES[res.rar];
    sim.save.gold += res.gold;
    sim.save.gems += res.gems;
    sim.addGuardian(res.guardian.id);
    sim.persist();
    $("dropRarTag").textContent = rar.label;
    $("dropRarTag").style.background = rar.color;
    $("dropBigIcon").textContent = res.guardian.ico;
    $("dropHint").textContent = res.guardian.name;
    $("dropLoot").innerHTML = `<div class="rew-chip">${res.guardian.ico} +${res.guardian.cps}/s</div><div class="rew-chip">🪙 +${res.gold}</div>${res.gems ? `<div class="rew-chip">💎 +${res.gems}</div>` : ""}`;
    $("dropLoot").classList.remove("hidden");
    $("btnClaimDrop").classList.remove("hidden");
    A.win();
    syncUI();
  }

  // ====== TROPHY ROAD ======
  function openTrophyModal() {
    A.tap();
    $("trCount").textContent = fmt(sim.save.trophies || 0);
    const list = $("trophyList"); list.innerHTML = "";
    M.TROPHY_ROAD.forEach((tr) => {
      const done = !!sim.save.claimedTR[tr.id];
      const ok = !done && (sim.save.trophies || 0) >= tr.trophies;
      const c = document.createElement("div"); c.className = "item-card";
      if (ok) c.style.borderColor = "#22c55e";
      c.innerHTML = `<span class="diff-tag">🏆 ${tr.trophies}</span><div class="ic-ico">${tr.ico}</div><h3>${tr.label}</h3><button class="${done ? "btn-ghost-sm" : (ok ? "btn-green" : "btn-ghost-sm")}" style="width:100%" type="button" ${!ok ? "disabled" : ""}>${done ? "CLAIMED" : (ok ? "CLAIM!" : "LOCKED")}</button>`;
      c.querySelector("button").onclick = () => {
        const claimed = sim.claimTrophy(tr.id);
        if (claimed) { showToast(`Claimed ${claimed.label}!`); openTrophyModal(); }
      };
      list.appendChild(c);
    });
    $("trophyModal").classList.add("open");
  }

  function openPerkDraft(waveNum, bonusGold) {
    $("perkSub").textContent = `Wave ${waveNum} cleared! +${bonusGold}g + Free Drop!`;
    const box = $("perkList"); box.innerHTML = "";
    M.PERKS.slice().sort(() => Math.random() - 0.5).slice(0, 3).forEach((pk) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "perk-card";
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
    $("resRewards").innerHTML = `<div class="rew-chip">🪙 +${res.gold}</div><div class="rew-chip">💎 +${res.gems}</div><div class="rew-chip">🏆 +${res.trophies}</div>${res.stolen ? `<div class="rew-chip" style="border-color:#a855f7;">STOLE ${res.stolen.ico} ${res.stolen.name}!</div>` : ""}`;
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
    $("resSub").textContent = `Reached Wave ${sim.save.wave} • Progress saved!`;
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
    $("eventPill").classList.remove("hidden");
    syncUI();
    showToast("Claim your FREE 🎁 DROP, build Mines & DEFEND!");
  };
  $("btnStartWave").onclick = () => { selectedBuildType = null; selectedBuildingId = null; ren.selectedTile = null; sim.startWave(); };
  $("btnDash").onclick = () => sim.triggerHeroDash();
  $("btnMeteor").onclick = () => { if (sim.meteorCd > 0) return; targetingMeteor = !targetingMeteor; canvas.classList.toggle("targeting", targetingMeteor); if (targetingMeteor) showToast("Tap ANYWHERE on the island for METEOR!"); syncUI(); };
  $("btnRaidMeteor").onclick = () => { if (sim.meteorCd > 0) return; targetingMeteor = !targetingMeteor; canvas.classList.toggle("targeting", targetingMeteor); if (targetingMeteor) showToast("Tap the fortress to drop METEOR!"); syncUI(); };
  $("btnRage").onclick = () => sim.castRage();
  $("btnRaidRage").onclick = () => sim.castRage();
  $("btnSpeed").onclick = () => { A.tap(); sim.speedMult = sim.speedMult === 1 ? 2 : 1; showToast(`Combat Speed: ${sim.speedMult}×`); syncUI(); };
  $("btnOpenRaid").onclick = openRaidModal; $("btnCloseRaid").onclick = closeModals;
  $("btnOpenArmy").onclick = openArmyModal; $("btnCloseArmy").onclick = closeModals;
  $("btnOpenVault").onclick = openVaultModal; $("btnCloseVault").onclick = closeModals;
  $("btnFuse").onclick = () => {
    const r = sim.fuseGuardians();
    if (r) { showToast(`FUSED → ${r.ico} ${r.name} (${M.RARITIES[r.rar].label})!`); openVaultModal(); }
    else showToast("Need 3 extra Guardians of same rarity in Backpack!");
  };
  $("btnOpenDrop").onclick = openDropShop; $("btnCloseDrop").onclick = closeModals;
  $("dropStageBtn").onclick = tapDropStage; $("btnClaimDrop").onclick = () => { closeModals(); syncUI(); };
  $("btnTrophy").onclick = openTrophyModal; $("btnCloseTrophy").onclick = closeModals;
  $("btnExitRaid").onclick = () => sim.returnHome();
  $("btnSelUp").onclick = () => { if (selectedBuildingId) sim.upgradeBuilding(selectedBuildingId); };
  $("btnSelSell").onclick = () => { if (selectedBuildingId) { sim.sellBuilding(selectedBuildingId); selectedBuildingId = null; ren.selectedTile = null; syncUI(); } };
  $("btnSelClose").onclick = () => { selectedBuildingId = null; ren.selectedTile = null; syncUI(); };
  $("btnMute").onclick = () => { const m = !A.isMuted(); A.setMuted(m); $("btnMute").textContent = m ? "🔇" : "🔊"; };
  $("btnReset").onclick = () => { if (confirm("Restart Crownvale from scratch?")) { sim.resetAll(); selectedBuildType = null; selectedBuildingId = null; ren.selectedTile = null; syncUI(); } };

  // ====== MAIN 60FPS LOOP ======
  let last = performance.now(), uiTick = 0;
  function frame(now) {
    const dt = (now - last) / 1000; last = now;
    sim.tick(dt);
    ren.render();
    uiTick += dt;
    if (uiTick >= 0.14) { uiTick = 0; syncUI(); }
    requestAnimationFrame(frame);
  }
  syncUI();
  requestAnimationFrame(frame);
})();
