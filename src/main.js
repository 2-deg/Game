/* Crownvale v4 — Main Entry Controller
 * Connects Canvas Engine, SVG Icons, World Map & Scout, Army Loadout, Branching Towers,
 * Royal Hero Hall, Forge, Research Academy, Guardian Sanctuary, Mystery Relics,
 * Battle Reports, Game Modes, Interactive Tutorial & Accessibility Settings.
 */
(function () {
  "use strict";

  const M = window.CV_MAPS;
  const L = window.CV_LORE;
  const A = window.CV_AUDIO;
  const I = window.CV_ICONS;
  const SP = window.CV_SPRITES;
  const canvas = document.getElementById("gameCanvas");
  const $ = (id) => document.getElementById(id);

  const BUILD_CATS = {
    def: ["hero_tile", "archer", "cannon", "barracks", "wall"],
    eco: ["mine", "academy"],
    magic: ["arcane", "shrine", "trap"]
  };
  const RAID_ORDER = ["hero", "knight", "archer", "giant", "mage"];

  let buildCat = "def";
  let selectedBuildType = null;
  let selectedBuildingId = null;
  let movingBuildingId = null;
  let dragHeroPlat = null;
  let targetingMeteor = false;
  let targetingRally = false;
  let gearTab = "heroes";
  let sancTab = "pedestals";
  let questTab = "missions";
  let scoutRegion = null;
  let customLoadout = { knight: 5, archer: 4, giant: 2, mage: 2 };
  let dropSession = null;
  let toastTimer = null;
  let immBuildOpen = true;
  let lastSimPhase = "build";
  let sim = null;
  let ren = null;

  const fmt = (n) => n >= 1000000 ? `${(n / 1e6).toFixed(1)}M` : (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(Math.floor(n)));

  function showToast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function closeModals() {
    document.querySelectorAll(".modal-bg").forEach((m) => m.classList.remove("open"));
    if (window.CV_PREVIEW3D) window.CV_PREVIEW3D.stop();
  }

  // Hydrate crisp SVG icons throughout HUD & Title
  function injectIcons() {
    $("titleCrest").innerHTML = I.icon("crown", 54);
    $("icoGold").innerHTML = I.icon("coin", 16);
    $("icoGem").innerHTML = I.icon("gem", 15);
    $("icoTrophy").innerHTML = I.icon("trophy", 15);
    $("icoWave").innerHTML = I.icon("wave", 15);
    $("icoMap").innerHTML = I.icon("map", 14);
    $("icoDrop").innerHTML = I.icon("chest", 14);
    $("icoHero").innerHTML = I.icon("shield", 14);
    $("btnOpenResearch").innerHTML = I.icon("book", 15);
    $("icoQuest").innerHTML = I.icon("target", 15);
    $("btnSettings").innerHTML = I.icon("gear", 15);
    $("icoSanctuary").innerHTML = I.icon("crown", 16);
    $("icoWaveSword").innerHTML = I.icon("sword", 16);
    $("icoRally").innerHTML = I.icon("flag", 15);
    $("icoRMeteor").innerHTML = I.icon("flame", 15);
    $("icoRRage").innerHTML = I.icon("heal", 15);
  }

  // Apply Accessibility Settings immediately to DOM
  function applyDOMAccessibility() {
    if (!sim) return;
    const st = sim.save.settings || {};
    document.body.classList.toggle("large-text", !!st.largeText);
    const root = $("gameRoot");
    if (root) {
      const sc = Number(st.uiScale) || 1;
      $("hudTop").style.fontSize = `${Math.round(sc * 100)}%`;
      if (sim.immersive) {
        $("hudBottom").style.transform = sc === 1 ? "" : `scale(${sc})`;
        $("hudBottom").style.transformOrigin = "bottom left";
      } else {
        $("hudBottom").style.transform = `translateX(-50%) scale(${sc})`;
        $("hudBottom").style.transformOrigin = "bottom center";
      }
    }
  }

  sim = new window.CV_SIM({
    onUI: () => { if (sim && ren) syncUI(); },
    onToast: (msg) => showToast(msg),
    onWaveClear: (waveNum, bonus) => openPerkDraft(waveNum, bonus),
    onRaidEnd: (res) => openRaidResult(res),
    onGameOver: () => openGameOver(),
    onHome: () => { selectedBuildType = null; selectedBuildingId = null; movingBuildingId = null; dragHeroPlat = null; targetingMeteor = false; targetingRally = false; if (ren) { ren.placingType = null; ren.movingBuilding = null; ren.selectedTile = null; } }
  });
  ren = new window.CV_RENDER(canvas, sim);
  injectIcons();
  applyDOMAccessibility();

  // ====== MULTI-TOUCH PINCH ZOOM, DRAG PAN, HERO PLATFORM DRAG & TAP HANDLER ======
  const activePtrs = new Map();
  let dragStart = null;
  let dragged = false;
  let lastPinchDist = null;
  let downAt = 0;

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener("pointerdown", (e) => {
    A.unlock();
    const p = canvasPos(e);
    activePtrs.set(e.pointerId, p);
    if (activePtrs.size === 1) {
      dragStart = { x: p.x, y: p.y, lx: p.x, ly: p.y };
      dragged = false;
      dragHeroPlat = null;
      downAt = performance.now();
      // Enable direct drag-and-drop repositioning on Hero Platforms in build mode!
      if (sim.mode === "home" && sim.phase === "build" && !selectedBuildType && !movingBuildingId && !targetingMeteor) {
        const hit = ren.screenToGrid(p.x, p.y);
        const b = sim.getBuildingAt(hit.gx, hit.gy);
        if (b && b.type === "hero_tile") {
          dragHeroPlat = { b, active: false };
        }
      }
    } else if (activePtrs.size === 2) {
      const pts = [...activePtrs.values()];
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      dragged = true;
      dragHeroPlat = null;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const p = canvasPos(e);
    ren.hoverTile = ren.screenToGrid(p.x, p.y);
    if (!activePtrs.has(e.pointerId)) return;
    activePtrs.set(e.pointerId, p);

    if (activePtrs.size === 2) {
      const pts = [...activePtrs.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (lastPinchDist && dist > 10) ren.zoomBy(dist / lastPinchDist);
      lastPinchDist = dist;
      dragged = true;
      return;
    }
    if (activePtrs.size === 1 && dragStart) {
      const moved = Math.hypot(p.x - dragStart.x, p.y - dragStart.y);
      if (dragHeroPlat && moved > 14) {
        dragHeroPlat.active = true;
        dragged = true;
        ren.movingBuilding = dragHeroPlat.b;
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }
      if (moved > 10) {
        dragged = true;
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
        ren.panBy(p.x - dragStart.lx, p.y - dragStart.ly);
        dragStart.lx = p.x;
        dragStart.ly = p.y;
      }
    }
  });

  function endPtr(e) {
    const p = canvasPos(e);
    try { canvas.releasePointerCapture && canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    if (dragHeroPlat && dragHeroPlat.active) {
      const hit = ren.screenToGrid(p.x, p.y);
      const ok = sim.moveBuilding(dragHeroPlat.b.id, hit.gx, hit.gy);
      ren.movingBuilding = null;
      if (ok) {
        selectedBuildingId = dragHeroPlat.b.id;
        ren.selectedTile = { gx: dragHeroPlat.b.gx, gy: dragHeroPlat.b.gy };
        showToast("Hero Platform repositioned!");
      } else {
        showToast("Drop onto an open buildable tile!");
      }
      dragHeroPlat = null;
      activePtrs.delete(e.pointerId);
      if (activePtrs.size === 0) dragStart = null;
      syncUI();
      return;
    }
    dragHeroPlat = null;
    // Do NOT reject valid taps just because a 3D software-WebGL frame exceeded 420ms!
    const wasTap = activePtrs.size === 1 && !dragged;
    activePtrs.delete(e.pointerId);
    if (activePtrs.size < 2) lastPinchDist = null;
    if (activePtrs.size === 0) dragStart = null;
    if (wasTap) handleWorldTap(p);
  }
  canvas.addEventListener("pointerup", endPtr);
  canvas.addEventListener("pointercancel", endPtr);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); ren.zoomBy(e.deltaY < 0 ? 1.12 : 0.89); }, { passive: false });

  function handleWorldTap(p) {
    if (!$("titleOverlay").classList.contains("hidden")) return;
    const hit = ren.screenToGrid(p.x, p.y);

    if (targetingMeteor) {
      if (sim.castMeteor(hit.x, hit.y)) {
        targetingMeteor = false;
        canvas.classList.remove("targeting");
        syncUI();
      }
      return;
    }
    if (targetingRally && sim.mode === "raid") {
      if (sim.setRallyPoint(hit.x, hit.y)) {
        targetingRally = false;
        canvas.classList.remove("targeting");
        syncUI();
      }
      return;
    }

    if (sim.mode === "raid") {
      sim.deployRaidTroop(hit.gx, hit.gy);
      return;
    }

    if (movingBuildingId) {
      const movedId = movingBuildingId;
      if (sim.moveBuilding(movedId, hit.gx, hit.gy)) {
        const mb = sim.buildings.find((x) => x.id === movedId);
        movingBuildingId = null;
        ren.movingBuilding = null;
        if (mb && mb.type === "hero_tile") {
          selectedBuildingId = mb.id;
          ren.selectedTile = { gx: mb.gx, gy: mb.gy };
          showToast("Hero Platform repositioned!");
        } else {
          selectedBuildingId = null;
          ren.selectedTile = null;
        }
        syncUI();
      } else {
        showToast("Tap an open buildable tile!");
      }
      return;
    }

    if (selectedBuildType) {
      const placing = selectedBuildType;
      if (sim.buildOnTile(hit.gx, hit.gy, placing)) {
        sim.advanceTutorial(1);
        const def = M.BUILDINGS[placing];
        // Auto-exit sticky build mode for non-Wall buildings so players can immediately tap/inspect them!
        if (placing !== "wall" || sim.save.gold < def.cost) {
          selectedBuildType = null;
          ren.placingType = null;
        }
        syncUI();
      } else {
        showToast("Tap an open buildable tile!");
      }
      return;
    }

    const b = sim.getBuildingAt(hit.gx, hit.gy);
    if (b) {
      A.tap();
      selectedBuildingId = b.id;
      ren.selectedTile = { gx: b.gx, gy: b.gy };
      if (sim.immersive && window.innerWidth <= 960) immBuildOpen = false;
      syncUI();
      return;
    }

    if (sim.phase === "wave") {
      sim.heroInput.moveTo = { x: hit.x, y: hit.y };
      sim.spawnDust(hit.x, hit.y, 4, "#ffe680");
      A.tap();
    }
    selectedBuildingId = null;
    ren.selectedTile = null;
    syncUI();
  }

  // Keyboard shortcuts
  const keys = {};
  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "Space" && sim.phase === "wave") { e.preventDefault(); sim.triggerHeroDash(); }
    if (e.code === "Escape") {
      closeModals();
      selectedBuildType = null; movingBuildingId = null; targetingMeteor = false; targetingRally = false;
      ren.placingType = null; ren.movingBuilding = null;
      canvas.classList.remove("targeting"); syncUI();
    }
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });

  function updateKeys() {
    let dx = 0, dy = 0;
    if (keys["KeyA"] || keys["ArrowLeft"]) dx -= 1;
    if (keys["KeyD"] || keys["ArrowRight"]) dx += 1;
    if (keys["KeyW"] || keys["ArrowUp"]) dy -= 1;
    if (keys["KeyS"] || keys["ArrowDown"]) dy += 1;
    sim.heroInput.dx = dx; sim.heroInput.dy = dy;
  }

  // ====== SYNC HUD ======
  function syncUI() {
    if (!sim || !ren) return;
    document.body.classList.toggle("modal-open", !!document.querySelector(".modal-bg.open"));
    $("hudGold").textContent = fmt(sim.save.gold);
    $("hudCps").textContent = `+${fmt(sim.totalCps())}/s`;
    $("vaultCps").textContent = `+${fmt(Math.round(sim.pedestalCps()))}/s`;
    $("hudGems").textContent = fmt(sim.save.gems);
    $("hudTrophies").textContent = fmt(sim.save.trophies || 0);
    const modeTag = sim.save.gameMode === "endless" ? "∞" : (sim.save.gameMode === "boss_rush" ? "B" : (sim.save.gameMode === "challenge" ? "!" : "W"));
    $("hudWave").textContent = `${modeTag}${sim.save.wave}`;

    const ev = sim.currentEvent();
    $("eventPill").textContent = `${ev.name} • ${Math.ceil(sim.eventTimer)}s`;

    // Interactive Tutorial Ribbon (home build only, skip-able!)
    const tutStep = sim.save.tutorialStep || 0;
    const showTut = sim.mode === "home" && tutStep < 4 && $("titleOverlay").classList.contains("hidden");
    $("tutBanner").classList.toggle("hidden", !showTut);
    document.body.classList.toggle("tut-open", showTut);
    if (showTut && L.TUTORIAL_STEPS[tutStep]) {
      $("tutTitle").textContent = `STEP ${tutStep + 1}/4 — ${L.TUTORIAL_STEPS[tutStep].title}`;
      $("tutText").textContent = L.TUTORIAL_STEPS[tutStep].text;
    }

    const boss = sim.getActiveBoss();
    $("bossBar").classList.toggle("hidden", !boss);
    if (boss) {
      $("bossName").textContent = `${boss.type === "titan_boss" ? "EMPEROR TITAN" : "WARLORD IRONFANG"} • P${boss.bossPhase || 1}`;
      $("bossHpTxt").textContent = `${Math.max(0, Math.ceil(boss.hp))}/${boss.maxHp}`;
      $("bossHpFill").style.width = `${Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100))}%`;
    }

    const isRaid = sim.mode === "raid";
    $("hudCps").classList.toggle("hidden", isRaid);
    $("hudWavePill").classList.toggle("hidden", isRaid);
    $("hudRaidPill").classList.toggle("hidden", !isRaid);
    $("btnOpenRaid").classList.toggle("hidden", isRaid);
    if (isRaid) {
      const pct = Math.min(100, Math.round(sim.getRaidPct() * 100));
      $("hudRaidStars").textContent = "★".repeat(sim.raidStarsEarned) + "☆".repeat(3 - sim.raidStarsEarned);
      $("hudRaidPct").textContent = `${sim.raidBase ? sim.raidBase.name.split(" ")[0] + " • " : ""}${pct}%`;
      $("hudRaidTime").textContent = `${Math.ceil(sim.raidTimer)}s`;
    }

    // Notification dots
    const trReady = M.TROPHY_ROAD.some((tr) => !sim.save.claimedTR[tr.id] && (sim.save.trophies || 0) >= tr.trophies);
    $("trophyDot").classList.toggle("hidden", !trReady);
    const qReady = M.QUESTS.some((q) => !sim.save.claimedQuests[q.id] && (sim.save.stats[q.stat] || 0) >= q.target);
    $("questDot").classList.toggle("hidden", !qReady);
    const freeDropReady = Date.now() >= (sim.save.freeDropAt || 0);
    const totalDrops = (freeDropReady ? 1 : 0) + (sim.save.dropStock || 0);
    $("dropBadge").classList.toggle("hidden", totalDrops === 0);
    if (totalDrops > 0) $("dropBadge").textContent = String(totalDrops);

    const canUnlockHero = M.HEROES.some((h) => !sim.save.unlockedHeroes.includes(h.id) && ((h.unlockType === "trophy" ? (sim.save.trophies || 0) >= h.cost : sim.save.gold >= h.cost) || (h.costGems && sim.save.gems >= h.costGems)));
    const hCost = Math.round(70 * Math.pow(1.42, sim.heroLevel() - 1));
    $("armyDot").classList.toggle("hidden", !(canUnlockHero || sim.save.gold >= hCost));

    $("btnSpeed").textContent = `${sim.speedMult}×`;
    $("btnSpeed").classList.toggle("fast", sim.speedMult > 1);

    // Bottom Docks & Immersive Fullscreen Landscape HUD
    const inGame = $("titleOverlay").classList.contains("hidden");
    const isImm = !!sim.immersive && inGame && !isRaid;
    if (sim.phase !== lastSimPhase) {
      if (sim.phase === "wave") immBuildOpen = false;
      else if (sim.phase === "build") immBuildOpen = true;
      lastSimPhase = sim.phase;
    }
    document.body.classList.toggle("immersive-mode", isImm);
    document.body.classList.toggle("imm-build-open", isImm && immBuildOpen);

    const fsBtn = $("btnFullscreen");
    if (fsBtn) {
      fsBtn.classList.toggle("active", !!sim.immersive);
      fsBtn.textContent = sim.immersive ? "⤢" : "⛶";
      fsBtn.title = sim.immersive ? "Exit Immersive Fullscreen" : "Immersive Fullscreen Battlefield";
    }

    const immTop = $("immTopCenter");
    if (immTop) {
      immTop.classList.toggle("hidden", !isImm);
      if (isImm) {
        $("immWaveLbl").textContent = `WAVE ${sim.save.wave}`;
        const liveLeft = sim.units.filter((u) => u.team === "enemy").length + sim.spawnQueue.length;
        const upcoming = sim.peekNextWave ? ((sim.peekNextWave().spawns || []).length) : 0;
        $("immEnemyLbl").textContent = sim.phase === "wave" ? `${liveLeft} FOES` : `${upcoming} INCOMING`;
        $("immFieldTag").textContent = `${sim.cols}×${sim.rows}`;
      }
    }
    const immToggle = $("btnImmBuildToggle");
    if (immToggle) immToggle.classList.toggle("hidden", !isImm);
    const immPod = $("immActionPod");
    if (immPod) {
      immPod.classList.toggle("hidden", !isImm);
      if (isImm) {
        $("btnImmStartWave").classList.toggle("hidden", sim.phase === "wave");
        $("immSkillPod").classList.toggle("hidden", sim.phase !== "wave");
        $("immWaveBtnSub").textContent = `WAVE ${sim.save.wave}`;
      }
    }

    const showBuildDock = !isRaid && (sim.phase === "build" || (isImm && immBuildOpen));
    $("buildDock").classList.toggle("hidden", !showBuildDock);
    $("waveDock").classList.toggle("hidden", isRaid || isImm || sim.phase !== "wave");
    $("raidDock").classList.toggle("hidden", !isRaid);

    const selActive = !!(selectedBuildingId && !isRaid && sim.buildings.some((b) => b.id === selectedBuildingId && b.hp > 0));
    const wpEl = $("wavePreview");
    if (wpEl) {
      const showWp = !isRaid && sim.phase === "build" && !selActive && inGame && (!isImm || immBuildOpen);
      wpEl.classList.toggle("hidden", !showWp);
      if (showWp && sim.peekNextWave) {
        const w = sim.peekNextWave();
        const wpKey = `${sim.save.wave}_${sim.save.gameMode}_${sim.battlefield ? sim.battlefield.id : "e"}_${w.theme}`;
        if (wpEl.dataset.key !== wpKey) {
          wpEl.dataset.key = wpKey;
          const counts = {};
          (w.spawns || []).forEach((sp) => { counts[sp.type] = (counts[sp.type] || 0) + 1; });
          const order = ["titan_boss", "boss", "wyrm", "juggernaut", "necromancer", "healer", "elemental", "shield", "brute", "archer", "bomber", "goblin", "scout"];
          const chips = [];
          order.forEach((t) => {
            const n = counts[t];
            if (!n) return;
            const def = M.ENEMIES[t] || { name: t };
            const cls = def.isBoss ? "boss" : (def.flying ? "fly" : (def.healer ? "heal" : (def.shield ? "shield" : "")));
            const short = def.isBoss ? def.name.split(" ").pop() : def.name.split(" ")[0];
            const tag = def.isBoss ? "☠ " : (def.flying ? "✈ " : (def.healer ? "✚ " : (def.shield ? "🛡 " : "")));
            chips.push(`<span class="wp-chip ${cls}">${tag}${short} ×${n}</span>`);
          });
          const bfBonus = sim.battlefield && sim.battlefield.bonus ? ` <span class="wp-chip">${sim.battlefield.name.split(" ")[0]}</span>` : "";
          wpEl.innerHTML = `<span class="wp-theme">W${sim.save.wave}: ${w.theme || "Skirmish"}</span>${chips.slice(0, 5).join("")}${bfBonus}`;
        }
      }
    }

    if (showBuildDock) {
      $("waveBtnSub").textContent = `WAVE ${sim.save.wave}`;
      $("buildCatTabs").querySelectorAll(".cat-tab").forEach((tb) => {
        tb.classList.toggle("active", tb.dataset.cat === buildCat);
        if (!tb.dataset.bound) {
          tb.dataset.bound = "1";
          tb.onclick = () => { A.tap(); buildCat = tb.dataset.cat; syncUI(); };
        }
      });
      const bc = $("buildCards");
      const list = BUILD_CATS[buildCat] || BUILD_CATS.def;
      if (bc.dataset.cat !== buildCat) {
        bc.dataset.cat = buildCat;
        bc.innerHTML = "";
        list.forEach((id) => {
          const d = M.BUILDINGS[id];
          const btn = document.createElement("button"); btn.type = "button";
          btn.dataset.bid = id;
          btn.className = "b-card";
          btn.innerHTML = `<span class="b-ico">${d.ico}</span><strong>${d.name.split(" ")[0]}</strong><small>${d.cost}g</small>`;
          btn.onclick = () => {
            A.tap();
            selectedBuildType = selectedBuildType === id ? null : id;
            movingBuildingId = null; ren.movingBuilding = null;
            ren.placingType = selectedBuildType;
            selectedBuildingId = null; ren.selectedTile = null;
            if (selectedBuildType) showToast(`Tap an open tile to place ${d.name}`);
            syncUI();
          };
          bc.appendChild(btn);
        });
      }
      // Update active / poor classes in-place so DOM nodes are NEVER destroyed mid-click!
      bc.querySelectorAll("button[data-bid]").forEach((btn) => {
        const id = btn.dataset.bid;
        const d = M.BUILDINGS[id];
        btn.classList.toggle("active", selectedBuildType === id);
        btn.classList.toggle("poor", sim.save.gold < d.cost);
      });
    }
    if (!isRaid && sim.phase === "wave") {
      const left = sim.units.filter((u) => u.team === "enemy").length + sim.spawnQueue.length;
      const hd = sim.currentHeroDef();
      const dashTxt = sim.dashCd > 0 ? `${sim.dashCd.toFixed(1)}s` : hd.skillName.split(" ")[0];
      const metTxt = sim.meteorCd > 0 ? `${sim.meteorCd.toFixed(1)}s` : (targetingMeteor ? "TAP MAP!" : "METEOR");
      const rageTxt = sim.rageCd > 0 ? `${sim.rageCd.toFixed(1)}s` : "RAGE";
      $("enemiesLeft").textContent = String(left);
      $("dashLabel").textContent = dashTxt;
      $("btnDash").disabled = sim.dashCd > 0;
      if ($("immDashLbl")) { $("immDashLbl").textContent = dashTxt; $("btnImmDash").disabled = sim.dashCd > 0; }
      // Individual controls & cooldowns for EVERY additional deployed Hero (in-place keyed update!)
      const strip = $("heroSkillStrip");
      if (strip) {
        const secHeroes = sim.units.filter((u) => u.team === "player" && u.type === "hero" && u.hp > 0 && !u.isPrimaryHero);
        const sKey = secHeroes.map((h) => h.id).join(",");
        if (strip.dataset.key !== sKey) {
          strip.dataset.key = sKey;
          strip.innerHTML = "";
          secHeroes.forEach((sh) => {
            const sDef = sim.heroDef(sh.heroId);
            const b = document.createElement("button");
            b.type = "button"; b.className = "sec-hero-btn"; b.dataset.hid = sh.id;
            b.innerHTML = `${sDef.name.split(" ")[0]}<small class="sh-cd"></small><span class="sec-hero-hp"><i class="sh-hp"></i></span>`;
            b.onclick = () => { sim.triggerHeroDash(sh.id); syncUI(); };
            strip.appendChild(b);
          });
        }
        secHeroes.forEach((sh) => {
          const b = strip.querySelector(`button[data-hid="${sh.id}"]`);
          if (!b) return;
          const sDef = sim.heroDef(sh.heroId);
          const cd = sh.skillCd || 0;
          b.disabled = cd > 0;
          b.querySelector(".sh-cd").textContent = cd > 0 ? `${cd.toFixed(1)}s` : sDef.skillName.split(" ")[0];
          b.querySelector(".sh-hp").style.width = `${Math.max(0, Math.round((sh.hp / sh.maxHp) * 100))}%`;
        });
      }
      $("meteorLabel").textContent = metTxt;
      $("btnMeteor").disabled = sim.meteorCd > 0;
      $("btnMeteor").classList.toggle("active", targetingMeteor);
      if ($("immMetLbl")) { $("immMetLbl").textContent = metTxt; $("btnImmMeteor").disabled = sim.meteorCd > 0; $("btnImmMeteor").classList.toggle("active", targetingMeteor); }
      $("rageLabel").textContent = rageTxt;
      $("btnRage").disabled = sim.rageCd > 0;
      if ($("immRagLbl")) { $("immRagLbl").textContent = rageTxt; $("btnImmRage").disabled = sim.rageCd > 0; }
    } else if (isRaid) {
      const rc = $("raidCards");
      const hd = sim.currentHeroDef();
      const heroAlive = sim.units.some((u) => u.team === "player" && u.type === "hero" && u.hp > 0);
      const rKey = `${sim.raidBase ? sim.raidBase.id : "r"}_${hd.id}`;
      if (rc.dataset.rkey !== rKey) {
        rc.dataset.rkey = rKey;
        rc.innerHTML = "";
        RAID_ORDER.forEach((id) => {
          const d = id === "hero" ? { ico: hd.ico, name: hd.name.split(" ")[0] } : M.UNITS[id];
          const btn = document.createElement("button"); btn.type = "button";
          btn.dataset.rid = id;
          btn.className = "b-card";
          btn.innerHTML = `<span class="b-ico">${d.ico}</span><strong>${d.name}</strong><small class="rc-sub"></small>`;
          btn.onclick = () => {
            A.tap(); targetingMeteor = false; targetingRally = false; canvas.classList.remove("targeting");
            const cntNow = sim.raidTroopBudget[id] || 0;
            const aliveNow = sim.units.some((u) => u.team === "player" && u.type === "hero" && u.hp > 0);
            if (id === "hero" && cntNow <= 0 && aliveNow) sim.triggerHeroDash();
            else sim.raidSelectedTroop = id;
            syncUI();
          };
          rc.appendChild(btn);
        });
      }
      rc.querySelectorAll("button[data-rid]").forEach((btn) => {
        const id = btn.dataset.rid;
        const cnt = sim.raidTroopBudget[id] || 0;
        const heroSkillMode = id === "hero" && cnt <= 0 && heroAlive;
        btn.classList.toggle("active", !heroSkillMode && sim.raidSelectedTroop === id);
        btn.classList.toggle("poor", !heroSkillMode && cnt <= 0);
        if (id === "hero") btn.style.borderColor = heroSkillMode && sim.dashCd <= 0 ? "#22d3ee" : "#f59e0b";
        btn.querySelector(".rc-sub").textContent = heroSkillMode ? (sim.dashCd > 0 ? `${sim.dashCd.toFixed(0)}s` : "SKILL") : `×${cnt}`;
      });
      $("raidRallyLbl").textContent = targetingRally ? "TAP!" : (sim.raidRally ? `${Math.ceil(sim.raidRally.life)}s` : "TAP");
      $("btnRaidRally").classList.toggle("active", targetingRally);
      $("raidMetLbl").textContent = sim.meteorCd > 0 ? `${sim.meteorCd.toFixed(0)}s` : (targetingMeteor ? "TAP!" : "RDY");
      $("btnRaidMeteor").classList.toggle("active", targetingMeteor);
      $("raidRagLbl").textContent = sim.rageCd > 0 ? `${sim.rageCd.toFixed(0)}s` : "RDY";
    }

    // Selected Building Bar (Upgrade + Hero Assign + Branch Specialize + Move + Sell)
    const selB = selectedBuildingId && !isRaid ? sim.buildings.find((b) => b.id === selectedBuildingId && b.hp > 0) : null;
    if (selB) {
      const def = M.BUILDINGS[selB.type];
      const isHeroTile = selB.type === "hero_tile";
      $("selBar").classList.remove("hidden");
      if (isHeroTile) {
        const hd = selB.heroId ? sim.heroDef(selB.heroId) : null;
        const gRad = (def.guardRadius[Math.min(selB.lv - 1, 2)] || 3.2).toFixed(1);
        const hpb = Math.round((def.heroHpBonus[Math.min(selB.lv - 1, 2)] || 0) * 100);
        $("selName").textContent = `${sim.platformLabel(selB)} Lv.${selB.lv}${hd ? ` • ${hd.name.split(" ")[0]}` : " • EMPTY"}`;
        $("selStats").textContent = `Guard ${gRad} tiles • +${hpb}% HP Aura • Drag or tap MOVE`;
      } else {
        $("selName").textContent = `${def.name} Lv.${selB.lv}${selB.branch ? ` • ${selB.branch.toUpperCase()}` : ""}`;
        const statExtra = selB.type === "mine" ? ` • +${def.cps[selB.lv - 1]}/s` : (def.dmg ? ` • ${def.dmg[selB.lv - 1]} ${def.dmgType || ""}` : "");
        $("selStats").textContent = `HP ${Math.ceil(selB.hp)}/${selB.maxHp}${statExtra}`;
      }
      const canUp = selB.lv < def.maxLv;
      const isTower = selB.type === "archer" || selB.type === "cannon" || selB.type === "arcane";
      $("btnSelAssign").classList.toggle("hidden", !isHeroTile);
      $("btnSelTarget").classList.toggle("hidden", !isTower);
      if (isTower) $("btnSelTarget").textContent = (selB.targetMode || "first").toUpperCase();
      $("btnSelUp").textContent = canUp ? `UP ${def.upCost[selB.lv]}g` : "MAX";
      $("btnSelUp").disabled = !canUp || sim.save.gold < def.upCost[selB.lv];
      const hasBranchOpts = !!(L.TOWER_BRANCHES[selB.type] && selB.lv >= 3 && !selB.branch);
      $("btnSelBranch").classList.toggle("hidden", !hasBranchOpts);
      $("btnSelMove").classList.toggle("hidden", selB.type === "keep" || sim.phase !== "build");
      $("btnSelSell").classList.toggle("hidden", selB.type === "keep");
    } else {
      $("selBar").classList.add("hidden");
    }
  }

  // ====== 1. ILLUSTRATED FANTASY ARCHIPELAGO WORLD MAP + PRE-BATTLE SCOUT ======
  function paintWorldMap() {
    const cv = $("worldMapCanvas");
    if (!cv) return;
    const ctx = cv.getContext("2d");
    const w = cv.width, h = cv.height;
    // Deep sunlit ocean bathymetry
    const og = ctx.createRadialGradient(w * 0.28, h * 0.35, 30, w * 0.5, h * 0.5, w * 0.65);
    og.addColorStop(0, "#1ea3c4");
    og.addColorStop(0.55, "#115c78");
    og.addColorStop(1, "#092b3d");
    ctx.fillStyle = og;
    ctx.fillRect(0, 0, w, h);

    // Subtle nautical lat/long grid & wave ripples
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    for (let x = 80; x < w; x += 110) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 60; y < h; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = "rgba(224,242,254,0.16)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 20; i++) {
      const wx = ((i * 137) % (w - 40)) + 20;
      const wy = ((i * 73) % (h - 24)) + 12;
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 12, wy - 4, wx + 24, wy); ctx.stroke();
    }

    // Ornate compass rose bottom-left
    ctx.save();
    ctx.translate(64, h - 56);
    ctx.strokeStyle = "rgba(253,224,71,0.52)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(253,224,71,0.68)";
    for (let i = 0; i < 4; i++) {
      ctx.save(); ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(5, 0); ctx.lineTo(0, -4); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.font = "800 9px 'Cinzel', serif"; ctx.textAlign = "center"; ctx.fillText("N", 0, -30);
    ctx.restore();

    // Unexplored foggy silhouette islets in the distant corners
    [[11, 22, 34], [52, 16, 26], [92, 26, 30]].forEach(([px, py, rx]) => {
      const ix = (px / 100) * w, iy = (py / 100) * h;
      ctx.fillStyle = "rgba(15,44,58,0.58)";
      ctx.beginPath(); ctx.ellipse(ix, iy, rx, rx * 0.56, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(203,213,225,0.22)";
      ctx.beginPath(); ctx.ellipse(ix - 8, iy - 6, rx * 0.85, rx * 0.42, -0.1, 0, Math.PI * 2); ctx.fill();
    });

    // Dashed curved nautical sea routes linking regions
    ctx.save();
    ctx.strokeStyle = "rgba(253,224,71,0.72)";
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    L.REGIONS.forEach((reg, idx) => {
      const rx = (reg.mapX / 100) * w, ry = (reg.mapY / 100) * h;
      if (idx === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    });
    ctx.stroke();
    ctx.restore();

    // Paint 5 distinct illustrated biome islands!
    L.REGIONS.forEach((reg) => {
      const cx = (reg.mapX / 100) * w, cy = (reg.mapY / 100) * h;
      const rw = reg.biome === "storm" ? 64 : 56;
      const rh = reg.biome === "storm" ? 39 : 34;
      // Coral shallows halo
      ctx.fillStyle = reg.biome === "ash" ? "rgba(249,115,22,0.25)" : (reg.biome === "storm" ? "rgba(167,139,250,0.26)" : "rgba(56,220,232,0.26)");
      ctx.beginPath(); ctx.ellipse(cx, cy + 4, rw + 14, rh + 10, 0, 0, Math.PI * 2); ctx.fill();
      // Cliff lip
      ctx.fillStyle = reg.biome === "ash" ? "#3b231c" : (reg.biome === "storm" ? "#1e1b4b" : "#6b543c");
      ctx.beginPath(); ctx.ellipse(cx, cy + 9, rw, rh, 0, 0, Math.PI * 2); ctx.fill();
      // Sandy beach rim
      ctx.fillStyle = reg.biome === "ash" ? "#9e7e5c" : (reg.biome === "storm" ? "#94a3b8" : "#ebd59d");
      ctx.beginPath(); ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2); ctx.fill();
      // Island land biome
      ctx.fillStyle = reg.color;
      ctx.beginPath(); ctx.ellipse(cx, cy - 2, rw - 7, rh - 6, 0, 0, Math.PI * 2); ctx.fill();

      // Landmark silhouettes per biome!
      if (reg.biome === "meadow") {
        ctx.fillStyle = "#2f8545"; ctx.beginPath(); ctx.arc(cx - 22, cy - 8, 9, 0, Math.PI * 2); ctx.arc(cx + 20, cy - 5, 8, 0, Math.PI * 2); ctx.fill();
      } else if (reg.biome === "forest") {
        [-22, -10, 12, 24].forEach((ox) => {
          ctx.fillStyle = "#166534";
          ctx.beginPath(); ctx.moveTo(cx + ox, cy - 22); ctx.lineTo(cx + ox + 8, cy - 6); ctx.lineTo(cx + ox - 8, cy - 6); ctx.closePath(); ctx.fill();
        });
      } else if (reg.biome === "highland") {
        ctx.fillStyle = "#475569"; ctx.beginPath(); ctx.moveTo(cx - 24, cy - 4); ctx.lineTo(cx - 8, cy - 28); ctx.lineTo(cx + 8, cy - 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#e2e8f0"; ctx.beginPath(); ctx.moveTo(cx - 12, cy - 22); ctx.lineTo(cx - 8, cy - 28); ctx.lineTo(cx - 4, cy - 22); ctx.closePath(); ctx.fill();
      } else if (reg.biome === "ash") {
        ctx.fillStyle = "#3f2e28"; ctx.beginPath(); ctx.moveTo(cx - 22, cy - 2); ctx.lineTo(cx, cy - 30); ctx.lineTo(cx + 22, cy - 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#fb923c"; ctx.beginPath(); ctx.ellipse(cx, cy - 29, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
      } else if (reg.biome === "storm") {
        ctx.fillStyle = "#1e1b4b"; ctx.fillRect(cx - 7, cy - 34, 14, 28);
        ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx - 18, cy - 28); ctx.lineTo(cx - 10, cy - 18); ctx.lineTo(cx - 15, cy - 14); ctx.lineTo(cx - 8, cy - 4); ctx.stroke();
      }
    });
  }

  function openWorldMap() {
    A.tap();
    $("mapView").classList.remove("hidden");
    $("scoutView").classList.add("hidden");
    paintWorldMap();
    const nodes = $("mapNodes"); nodes.innerHTML = "";
    L.REGIONS.forEach((reg) => {
      const st = sim.save.raidStars[reg.raidId] || 0;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `map-node ${st >= 1 ? "cleared" : ""}`;
      btn.style.left = `${reg.mapX}%`;
      btn.style.top = `${Math.min(82, reg.mapY + 13)}%`;
      btn.innerHTML = `<small>${reg.badge}</small><strong>${reg.name}</strong><div class="stars-badge" style="font-size:11px;">${"★".repeat(st)}${"☆".repeat(3 - st)}</div>`;
      btn.onclick = () => openScoutScreen(reg);
      nodes.appendChild(btn);
    });
    // Discoverable Treasure Ruins!
    (L.WORLD_TREASURES || []).forEach((tr) => {
      const done = !!(sim.save.worldTreasures && sim.save.worldTreasures[tr.id]);
      const tb = document.createElement("button");
      tb.type = "button";
      tb.className = `treasure-node ${done ? "claimed" : ""}`;
      tb.style.left = `${tr.mapX}%`;
      tb.style.top = `${tr.mapY}%`;
      tb.title = done ? `${tr.name} (Claimed)` : `${tr.name} (+${tr.gold}g, +${tr.gems} Gems)`;
      tb.innerHTML = done ? "✓" : I.icon("chest", 16);
      tb.disabled = done;
      tb.onclick = () => {
        const res = sim.claimWorldTreasure(tr.id);
        if (res) { showToast(`Found ${res.name}: +${res.gold}g & +${res.gems} Gems!`); openWorldMap(); }
      };
      nodes.appendChild(tb);
    });
    const bfGrid = $("battlefieldGrid");
    if (bfGrid && M.BATTLEFIELDS) {
      bfGrid.innerHTML = "";
      M.BATTLEFIELDS.forEach((bf) => {
        const unlocked = (sim.save.bestWave || 1) >= (bf.unlockWave || 1);
        const active = sim.battlefield && sim.battlefield.id === bf.id;
        const c = document.createElement("button");
        c.type = "button";
        c.className = `bf-card ${active ? "active" : ""}`;
        c.disabled = !unlocked || sim.phase === "wave";
        c.innerHTML = `<span class="diff-tag" style="font-size:8px;padding:1px 5px;">${unlocked ? bf.tag : `WAVE ${bf.unlockWave}`}</span><strong>${bf.name}</strong><small>${unlocked ? bf.bonus : `Clear W${bf.unlockWave - 1} to unlock`}</small>`;
        c.onclick = () => {
          if (sim.setBattlefield(bf.id)) {
            closeModals();
            ren.resize(true);
            syncUI();
          }
        };
        bfGrid.appendChild(c);
      });
    }
    $("raidModal").classList.add("open");
  }

  function paintScoutPreview(base) {
    const cv = $("scoutCanvas");
    const ctx = cv.getContext("2d");
    const w = cv.width, h = cv.height;
    const og = ctx.createLinearGradient(0, 0, 0, h);
    og.addColorStop(0, "#198bb0"); og.addColorStop(1, "#0b4663");
    ctx.fillStyle = og; ctx.fillRect(0, 0, w, h);
    const tw = w / M.COLS, th = h / M.ROWS;

    // Draw organic curved island silhouette matching the real battlefield!
    const traceBlob = (pad) => {
      const cx = w / 2, cy = h / 2;
      const rx = (M.COLS - 1.9) * tw * 0.5 + pad;
      const ry = (M.ROWS - 1.65) * th * 0.5 + pad;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const wob = 1 + Math.sin(a * 4 + 1.2) * 0.026;
        const px = cx + Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.72) * rx * wob;
        const py = cy + Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.76) * ry * wob;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    ctx.fillStyle = "rgba(56,220,232,0.28)"; traceBlob(11); ctx.fill();
    ctx.fillStyle = "#e9d49d"; traceBlob(4); ctx.fill();
    ctx.save();
    traceBlob(-1); ctx.clip();
    ctx.fillStyle = base.id === "r5" ? "#3e5f66" : (base.id === "r4" ? "#665242" : (base.id === "r3" ? "#5b6470" : (base.id === "r2" ? "#46823a" : "#69b747")));
    ctx.fillRect(0, 0, w, h);
    for (let gy = 0; gy < M.ROWS; gy++) {
      for (let gx = 0; gx < M.COLS; gx++) {
        const ch = base.grid[gy][gx];
        if (ch === "R") { ctx.fillStyle = "#d9bc82"; ctx.fillRect(gx * tw, gy * th, tw + 0.5, th + 0.5); }
        else if (ch === "G" && sim.isInsideOrganicIsland(gx, gy) && (gx <= 3 || gx >= 12 || gy <= 1 || gy >= 8)) {
          ctx.fillStyle = "rgba(56,189,248,0.38)";
          ctx.fillRect(gx * tw + 1, gy * th + 1, tw - 2, th - 2);
        }
      }
    }
    ctx.restore();
    // Red translucent enemy defensive coverage rings clipped cleanly within ocean frame!
    ctx.save();
    traceBlob(8); ctx.clip();
    base.buildings.forEach((b) => {
      const def = M.BUILDINGS[b.type];
      if (!def || !def.range) return;
      const r = def.range[Math.min((b.lv || 1) - 1, def.range.length - 1)] * tw;
      ctx.fillStyle = "rgba(244,63,94,0.16)";
      ctx.strokeStyle = "rgba(244,63,94,0.68)";
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc((b.x + 0.5) * tw, (b.y + 0.5) * th, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
    ctx.restore();
    base.buildings.forEach((b) => {
      ctx.fillStyle = b.type === "keep" ? "#f43f5e" : (b.type === "cannon" ? "#1e293b" : (b.type === "archer" ? "#facc15" : (b.type === "arcane" ? "#a855f7" : (b.type === "shrine" ? "#22c55e" : (b.type === "trap" ? "#38bdf8" : (b.type === "wall" ? "#94a3b8" : "#d97706"))))));
      ctx.fillRect(b.x * tw + 2, b.y * th + 2, tw - 4, th - 4);
    });
    base.guards.forEach((g) => {
      ctx.fillStyle = g.type === "titan_boss" || g.type === "boss" ? "#f43f5e" : (g.type === "shield" ? "#cbd5e1" : (g.type === "healer" ? "#4ade80" : "#9333ea"));
      ctx.beginPath(); ctx.arc((g.x + 0.5) * tw, (g.y + 0.5) * th, g.type === "titan_boss" ? 6 : 4.2, 0, Math.PI * 2); ctx.fill();
    });
  }

  function renderLoadoutUI() {
    const cap = sim.armyCapacity();
    const used = customLoadout.knight + customLoadout.archer + customLoadout.giant * 2 + customLoadout.mage * 2;
    $("loadoutCap").textContent = `Capacity ${used} / ${cap}`;
    const row = $("loadoutControls"); row.innerHTML = "";
    const specs = [
      { id: "knight", name: "Knight", wt: 1 },
      { id: "archer", name: "Archer", wt: 1 },
      { id: "giant",  name: "Golem",  wt: 2 },
      { id: "mage",   name: "Pyromage", wt: 2 }
    ];
    specs.forEach((sp) => {
      const card = document.createElement("div"); card.className = "lo-card";
      card.innerHTML = `<strong>${sp.name}</strong><div style="font-size:9px;color:#94a3b8;">Cost ${sp.wt}</div><div class="lo-btns"><button data-d="-1" type="button">−</button><span>${customLoadout[sp.id]}</span><button data-d="1" type="button">+</button></div>`;
      card.querySelector('[data-d="-1"]').onclick = () => { if (customLoadout[sp.id] > 0) { customLoadout[sp.id] -= 1; renderLoadoutUI(); } };
      card.querySelector('[data-d="1"]').onclick = () => { if (used + sp.wt <= cap) { customLoadout[sp.id] += 1; renderLoadoutUI(); } };
      row.appendChild(card);
    });
  }

  function openScoutScreen(reg) {
    A.tap();
    scoutRegion = reg;
    const base = M.RAID_BASES.find((b) => b.id === reg.raidId) || M.RAID_BASES[0];
    $("mapView").classList.add("hidden");
    $("scoutView").classList.remove("hidden");
    $("scoutDiff").className = `diff-tag ${base.diff.toLowerCase()}`;
    $("scoutDiff").textContent = base.diff;
    $("scoutName").textContent = `${reg.name} — ${base.name}`;
    $("scoutLore").textContent = reg.lore;
    const g = sim.guardianDef(base.stealGuardian);
    const rar = g ? M.RARITIES[g.rar] : M.RARITIES.common;
    $("scoutGuardianChip").textContent = g ? `PRIZE: ${g.name} (${rar.label})` : "";
    $("scoutGuardianChip").style.borderColor = rar.color;
    $("scoutStats").innerHTML = `
      <div class="intel-item"><strong>Terrain:</strong> ${reg.terrainNote}</div>
      <div class="intel-item"><strong>Threats:</strong> ${reg.threat}</div>
      <div class="intel-item"><strong>Weakness:</strong> ${reg.weakness}</div>
      <div class="intel-item"><strong>Reward:</strong> ${base.rewardGold}+ Gold • ${base.rewardGems} Gems • +${base.rewardTrophies} Trophies</div>
      <div class="intel-item"><strong>Recommended Power:</strong> ${reg.recommendedPower} (Defenses: ${base.buildings.length})</div>
    `;
    paintScoutPreview(base);
    // Keep default loadout within capacity
    const cap = base.defaultCap || sim.armyCapacity();
    customLoadout = base.id === "r1"
      ? { knight: 3, archer: 3, giant: 1, mage: 1 }
      : { knight: Math.min(5, Math.floor(cap * 0.35)), archer: Math.min(4, Math.floor(cap * 0.28)), giant: 1, mage: 1 };
    renderLoadoutUI();
  }

  // ====== 2. TOWER BRANCH SPECIALIZATION ======
  function openBranchModal() {
    const b = sim.buildings.find((x) => x.id === selectedBuildingId && x.hp > 0);
    if (!b || !L.TOWER_BRANCHES[b.type]) return;
    const grid = $("branchGrid"); grid.innerHTML = "";
    L.TOWER_BRANCHES[b.type].forEach((br) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "perk-card";
      card.innerHTML = `<span class="diff-tag">${br.tag}</span><strong>${br.name}</strong><small>${br.desc}</small><small style="color:#7dd3fc;">${br.statHint}</small><span class="rew-chip">${br.cost}g</span>`;
      card.disabled = sim.save.gold < br.cost;
      card.onclick = () => {
        if (sim.chooseBranch(b.id, br.id)) {
          closeModals();
          showToast(`Specialized into ${br.name}!`);
        }
      };
      grid.appendChild(card);
    });
    $("branchModal").classList.add("open");
  }

  // ====== 3. ROYAL HERO HALL, TRAINING GROUND, FORGE & ARMORY ======
  function openArmyModal() {
    A.tap();
    const box = $("armyModalBox");
    box.className = `modal-box ${gearTab === "weapons" ? "theme-forge" : "theme-royal"}`;
    $("armyModalTitle").textContent = gearTab === "heroes" ? "ROYAL HERO HALL" : (gearTab === "weapons" ? "BLACKSMITH FORGE" : (gearTab === "squad" ? "TRAINING GROUND" : "ROYAL ARMORY"));
    $("gearTabs").querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.gt === gearTab);
      b.onclick = () => { gearTab = b.dataset.gt; openArmyModal(); };
    });
    const list = $("armyList"); list.innerHTML = "";
    const sc = $("heroShowcase");

    if (gearTab === "heroes") {
      const hd = sim.currentHeroDef();
      const lore = L.HERO_LORE[hd.id] || {};
      const skList = (L.HERO_SKILLS && L.HERO_SKILLS[hd.id]) || [];
      const curSkill = sim.save.heroSkills && sim.save.heroSkills[hd.id];
      const hq = L.HERO_QUESTS && L.HERO_QUESTS[hd.id];
      const hst = (sim.save.heroStats && sim.save.heroStats[hd.id]) || {};
      const hqProg = hq ? (hd.id === "commander" || hd.id === "phoenix" ? (hst.waves || 0) : (hd.id === "titan" ? (hst.raids || 0) : (hd.id === "dragonlord" ? (hst.bosses || 0) : (hst.kills || 0)))) : 0;
      const hqDone = hq && !!sim.save.heroQuestsClaimed[hq.id];
      const hqReady = hq && !hqDone && hqProg >= hq.target;

      sc.classList.remove("hidden");
      sc.innerHTML = `<div class="hero3d-wrap">
          <div class="hero3d-stage" id="hero3dStage"><span class="hero3d-hint">DRAG TO ROTATE 360°</span></div>
          <div class="anim-btn-row" id="heroAnimBtns">
            <button type="button" class="anim-pill active" data-anim="idle">IDLE</button>
            <button type="button" class="anim-pill" data-anim="run">RUN</button>
            <button type="button" class="anim-pill" data-anim="attack">ATTACK</button>
          </div>
        </div>
        <div style="flex:1;text-align:left;">
          <div class="diff-tag">${hd.tag} • LV.${sim.heroLevel(hd.id)} • Platforms: ${sim.buildings.filter((b) => b.type === "hero_tile").length}/${sim.maxHeroPlatforms()}</div>
          <h3 style="font-family:var(--font-display);font-size:19px;margin:2px 0;color:#fef3c7;">${hd.name}</h3>
          <div style="font-size:11px;color:#7dd3fc;margin-bottom:4px;">${lore.title || ""} — ${lore.style || ""}</div>
          <p class="muted-lore">${lore.story || ""}</p>
          <p style="font-size:10.5px;color:#fde047;margin-top:4px;"><strong>Passive:</strong> ${lore.passive || ""}</p>
          <p style="font-size:10.5px;color:#6ee7b7;"><strong>Skill:</strong> ${hd.skillName} — ${hd.skillDesc}</p>
          <div class="hero-skill-row" id="heroSkillRow"></div>
          ${hq ? `<div class="hero-quest-bar"><span><strong>${hq.title}:</strong> ${hq.desc} (${Math.min(hq.target, hqProg)}/${hq.target})</span><button id="btnClaimHeroQ" class="${hqDone ? "btn-ghost-sm" : (hqReady ? "btn-green" : "btn-ghost-sm")}" type="button" ${!hqReady ? "disabled" : ""} style="padding:4px 8px;font-size:10px;white-space:nowrap;">${hqDone ? "CLAIMED" : (hqReady ? `CLAIM ${hq.gold}g` : `${hq.gold}g • ${hq.gems}💎`)}</button></div>` : ""}
        </div>`;
      if (window.CV_PREVIEW3D) {
        window.CV_PREVIEW3D.showHero($("hero3dStage"), hd.id, {
          skinBody: sim.currentSkin().id !== "royal" ? sim.currentSkin().body : null,
          cape: sim.currentSkin().cape,
          weaponColor: sim.currentWeapon().color,
          weaponTier: sim.save.weaponTier || 0,
          renderMode: (sim.save.settings && sim.save.settings.renderMode) || "auto"
        });
        const ab = $("heroAnimBtns");
        if (ab) {
          ab.querySelectorAll(".anim-pill").forEach((btn) => {
            btn.onclick = () => {
              ab.querySelectorAll(".anim-pill").forEach((x) => x.classList.remove("active"));
              btn.classList.add("active");
              window.CV_PREVIEW3D.setAnim(btn.dataset.anim);
            };
          });
        }
      }
      const skRow = $("heroSkillRow");
      if (skRow) {
        skList.forEach((sk) => {
          const picked = curSkill === sk.id;
          const b = document.createElement("button");
          b.type = "button";
          b.className = `skill-chip ${picked ? "active" : ""}`;
          b.innerHTML = `<strong>${sk.name} <span style="color:${sk.color};">[${sk.tag}]</span></strong>${sk.desc}<div style="margin-top:3px;color:${picked ? "#86efac" : "#fde047"};font-weight:800;">${picked ? "ACTIVE SPEC" : `${sk.cost}g`}</div>`;
          b.disabled = picked || sim.save.gold < sk.cost;
          b.onclick = () => { if (sim.buyHeroSkill(hd.id, sk.id)) { showToast(`${hd.name} mastered ${sk.name}!`); openArmyModal(); } };
          skRow.appendChild(b);
        });
      }
      const cqBtn = $("btnClaimHeroQ");
      if (cqBtn && hqReady) cqBtn.onclick = () => { if (sim.claimHeroQuest(hd.id)) { showToast(`Hero Quest Complete: ${hq.title}!`); openArmyModal(); } };

      M.HEROES.forEach((h) => {
        const owned = sim.save.unlockedHeroes.includes(h.id);
        const active = sim.save.activeHeroId === h.id;
        const lv = sim.heroLevel(h.id);
        const upCost = Math.round(70 * Math.pow(1.42, lv - 1));
        const el = document.createElement("div"); el.className = "item-card";
        if (active) el.style.borderColor = "#facc15";
        const cv = document.createElement("canvas"); cv.width = 90; cv.height = 84; cv.className = "portrait-cv";
        SP.paintPortraitCanvas(cv, "hero", h.id, { bg: "#0f172a", bgHi: "#1e3a8a" });
        const meta = document.createElement("div");
        meta.style.width = "100%";
        meta.innerHTML = `<span class="diff-tag">${h.tag}</span><h3>${h.name}</h3><p>HP ${Math.round(h.hp * (1 + (lv - 1) * 0.24))} • DMG ${Math.round(h.dmg * (1 + (lv - 1) * 0.24))}${h.flying ? " • AIR" : ""}</p>`;
        const btns = document.createElement("div");
        btns.style.cssText = "display:flex;gap:4px;width:100%;margin-top:5px;";
        if (owned) {
          btns.innerHTML = active
            ? `<button class="btn-green" style="width:100%;" data-up="1" ${lv >= 15 || sim.save.gold < upCost ? "disabled" : ""}>${lv >= 15 ? "MAX" : `UP ${upCost}g`}</button>`
            : `<button class="btn-gold" style="width:100%;font-size:11px;" data-eq="1">SELECT</button>`;
        } else {
          btns.innerHTML = h.unlockType === "trophy"
            ? `<button class="btn-gold" style="width:100%;font-size:11px;" data-ut="1" ${(sim.save.trophies || 0) < h.cost ? "disabled" : ""}>${h.cost} Trophies</button>`
            : `<button class="btn-gold" style="flex:1;font-size:10.5px;" data-ug="1" ${sim.save.gold < h.cost ? "disabled" : ""}>${fmt(h.cost)}g</button>${h.costGems ? `<button class="btn-purple-sm" style="flex:1;" data-um="1" ${sim.save.gems < h.costGems ? "disabled" : ""}>${h.costGems} Gem</button>` : ""}`;
        }
        el.appendChild(cv); el.appendChild(meta); el.appendChild(btns);
        const eq = btns.querySelector("[data-eq]"), up = btns.querySelector("[data-up]"), ug = btns.querySelector("[data-ug]"), ut = btns.querySelector("[data-ut]"), um = btns.querySelector("[data-um]");
        if (eq) eq.onclick = () => { sim.selectHero(h.id); openArmyModal(); };
        if (up) up.onclick = () => { sim.upgradeHero(); openArmyModal(); };
        if (ug) ug.onclick = () => { if (sim.unlockHero(h.id, false)) openArmyModal(); };
        if (ut) ut.onclick = () => { if (sim.unlockHero(h.id, false)) openArmyModal(); };
        if (um) um.onclick = () => { if (sim.unlockHero(h.id, true)) openArmyModal(); };
        list.appendChild(el);
      });
    } else {
      sc.classList.add("hidden");
      if (gearTab === "squad") {
        const counters = { knight: "Frontline blocker vs Raiders", archer: "Anti-air & long range", giant: "Siege tank vs Walls & Cannons", mage: "Splash burst vs Shieldwalls" };
        ["knight", "archer", "giant", "mage"].forEach((t) => {
          const u = M.UNITS[t], lv = sim.save.unitLvs[t] || 1, cost = Math.round(65 * Math.pow(1.48, lv - 1));
          const el = document.createElement("div"); el.className = "item-card";
          el.innerHTML = `<span class="diff-tag">LV.${lv}</span><h3>${u.name}</h3><p>${counters[t]}</p><p>HP ${Math.round(u.hp * (1 + (lv - 1) * 0.24))} • DMG ${Math.round(u.dmg * (1 + (lv - 1) * 0.24))}</p><button class="btn-green" style="width:100%;" ${lv >= 6 || sim.save.gold < cost ? "disabled" : ""}>${lv >= 6 ? "MAX" : `TRAIN ${cost}g`}</button>`;
          el.querySelector("button").onclick = () => { sim.upgradeUnitType(t); openArmyModal(); };
          list.appendChild(el);
        });
      } else if (gearTab === "weapons") {
        const cur = sim.save.weaponTier || 0;
        M.WEAPONS.forEach((w, idx) => {
          const el = document.createElement("div"); el.className = "item-card";
          el.style.borderColor = idx === cur ? "#f97316" : "rgba(255,255,255,0.16)";
          const act = idx <= cur ? (idx === cur ? "EQUIPPED" : "FORGED") : (idx === cur + 1 ? `FORGE ${w.cost}g` : "LOCKED");
          el.innerHTML = `<span class="diff-tag">TIER ${idx + 1}</span><h3>${w.name}</h3><p>${w.desc}</p><button class="${idx === cur + 1 ? "btn-gold" : "btn-ghost-sm"}" style="width:100%;" ${idx !== cur + 1 || sim.save.gold < w.cost ? "disabled" : ""}>${act}</button>`;
          if (idx === cur + 1) el.querySelector("button").onclick = () => { sim.upgradeWeapon(); openArmyModal(); };
          list.appendChild(el);
        });
      } else {
        M.SKINS.forEach((sk) => {
          const owned = sim.save.ownedSkins.includes(sk.id), eq = sim.save.skinId === sk.id;
          const el = document.createElement("div"); el.className = "item-card";
          const cv = document.createElement("canvas"); cv.width = 88; cv.height = 80; cv.className = "portrait-cv";
          SP.paintPortraitCanvas(cv, "hero", sim.save.activeHeroId, { bg: "#111827", body: sk.body, cape: sk.cape });
          const info = document.createElement("div"); info.style.width = "100%";
          info.innerHTML = `<h3>${sk.name}</h3><p>${sk.bonus}</p><button class="${eq ? "btn-ghost-sm" : (owned ? "btn-green" : "btn-purple-sm")}" style="width:100%;margin-top:6px;" ${eq || (!owned && sim.save.gems < sk.costGems) ? "disabled" : ""}>${eq ? "EQUIPPED" : (owned ? "EQUIP" : `${sk.costGems} Gems`)}</button>`;
          info.querySelector("button").onclick = () => { sim.buyOrEquipSkin(sk.id); openArmyModal(); };
          el.appendChild(cv); el.appendChild(info); list.appendChild(el);
        });
      }
    }
    $("armyModal").classList.add("open");
  }

  // ====== 4. ROYAL ACADEMY RESEARCH TREE ======
  function openResearchModal() {
    A.tap();
    const grid = $("researchGrid"); grid.innerHTML = "";
    const branches = [
      { id: "kingdom", name: "KINGDOM" },
      { id: "warfare", name: "WARFARE" },
      { id: "arcana",  name: "ARCANA" }
    ];
    branches.forEach((br) => {
      const col = document.createElement("div"); col.className = "res-col";
      col.innerHTML = `<h3>${br.name}</h3>`;
      L.RESEARCH.filter((r) => r.branch === br.id).forEach((tech) => {
        const done = sim.hasResearch(tech.id);
        const locked = tech.req && !sim.hasResearch(tech.req);
        const node = document.createElement("div");
        node.className = `tech-node ${done ? "done" : ""}`;
        node.innerHTML = `<strong style="font-size:12.5px;color:#fef3c7;">${tech.name}</strong><p style="font-size:10px;color:#cbd5e1;">${tech.desc}</p><button class="${done ? "btn-ghost-sm" : "btn-green"}" style="width:100%;margin-top:3px;" ${done || locked || sim.save.gold < tech.cost ? "disabled" : ""}>${done ? "RESEARCHED" : (locked ? "REQUIRES PRIOR" : `${tech.cost}g`)}</button>`;
        if (!done && !locked) node.querySelector("button").onclick = () => { if (sim.buyResearch(tech.id)) { showToast(`Researched ${tech.name}!`); openResearchModal(); } };
        col.appendChild(node);
      });
      grid.appendChild(col);
    });
    $("researchModal").classList.add("open");
  }

  // ====== 5. GUARDIAN SANCTUARY (LIVE PORTRAITS, HABITATS, EVOLUTION & EXPEDITIONS) ======
  function openVaultModal() {
    A.tap();
    const ownedSet = new Set([...(sim.save.pedestals || []).filter(Boolean), ...(sim.save.vault || [])]);
    $("codexCount").textContent = `${ownedSet.size}/${M.GUARDIANS.length}`;
    $("sancTabs").querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.st === sancTab);
      b.onclick = () => { sancTab = b.dataset.st; openVaultModal(); };
    });
    $("sancPedView").classList.toggle("hidden", sancTab !== "pedestals");
    $("sancExpView").classList.toggle("hidden", sancTab !== "expeditions");
    $("sancCodexView").classList.toggle("hidden", sancTab !== "codex");

    if (sancTab === "pedestals") {
      const pg = $("pedestalGrid"); pg.innerHTML = "";
      sim.save.pedestals.forEach((gid, slotIdx) => {
        const g = gid ? sim.guardianDef(gid) : null;
        const rar = g ? M.RARITIES[g.rar] : null;
        const meta = g ? L.GUARDIAN_META[g.id] : null;
        const hab = meta ? L.HABITATS[meta.habitat] : null;
        const evo = gid ? sim.guardianEvo(gid) : 1;
        const el = document.createElement("div"); el.className = "item-card";
        if (g) {
          el.style.borderColor = rar.color;
          const cv = document.createElement("canvas"); cv.width = 96; cv.height = 84; cv.className = "portrait-cv";
          SP.paintPortraitCanvas(cv, "guardian", g.id, { bg: hab.bg, bgHi: hab.accent + "55", evo });
          const txt = document.createElement("div");
          txt.innerHTML = `<span class="rar-pill" style="background:${rar.color};">${rar.label} • S${evo}</span><h3>${g.name}</h3><p>+${Math.round(g.cps * (1 + (evo - 1) * 0.45))}/s • ${meta ? meta.synergyText : ""}</p>`;
          el.appendChild(cv); el.appendChild(txt);
        } else {
          el.innerHTML = `<div style="height:84px;display:flex;align-items:center;font-size:28px;color:#475569;">+</div><h3>Pedestal ${slotIdx + 1}</h3><p>Equip from reserve below</p>`;
        }
        pg.appendChild(el);
      });

      const vl = $("vaultList"); vl.innerHTML = "";
      if (!sim.save.vault.length) vl.innerHTML = `<p class="muted-lore" style="grid-column:1/-1;">No reserve Guardians yet — open Mystery Relics or raid rival fortresses!</p>`;
      sim.save.vault.forEach((gid, idx) => {
        const g = sim.guardianDef(gid); if (!g) return;
        const rar = M.RARITIES[g.rar];
        const evo = sim.guardianEvo(gid);
        const dupes = sim.save.vault.filter((x) => x === gid).length;
        const need = evo === 1 ? 2 : 3;
        const el = document.createElement("div"); el.className = "item-card";
        el.style.borderColor = rar.color;
        const cv = document.createElement("canvas"); cv.width = 76; cv.height = 68; cv.className = "portrait-cv";
        SP.paintPortraitCanvas(cv, "guardian", g.id, { bg: "#062520", evo });
        const box = document.createElement("div"); box.style.width = "100%";
        box.innerHTML = `<span class="rar-pill" style="background:${rar.color};">${rar.label}</span><h3>${g.name}</h3><p>+${g.cps}/s • Dupes ${dupes}</p><div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;margin-top:4px;"><button class="btn-green" style="padding:5px 7px;font-size:10px;" data-eq="1">EQUIP</button>${evo < 3 ? `<button class="btn-arcane" style="padding:5px 7px;font-size:10px;" data-ev="1" ${dupes < need ? "disabled" : ""}>EVO</button>` : ""}<button class="btn-gold" style="padding:5px 7px;font-size:10px;" data-ex="1">SCOUT</button><button class="btn-red-sm" style="padding:5px 7px;font-size:10px;" data-sl="1">${rar.sell}g</button></div>`;
        box.querySelector("[data-eq]").onclick = () => {
          const empty = sim.save.pedestals.findIndex((x) => !x);
          sim.equipGuardianToSlot(idx, empty >= 0 ? empty : 0); openVaultModal();
        };
        const evBtn = box.querySelector("[data-ev]");
        if (evBtn) evBtn.onclick = () => { const st = sim.evolveGuardian(gid); if (st) { showToast(`${g.name} evolved to Stage ${st}!`); openVaultModal(); } };
        box.querySelector("[data-ex]").onclick = () => { if (sim.startExpedition(idx)) { showToast(`${g.name} departed on expedition!`); sancTab = "expeditions"; openVaultModal(); } else showToast("Max 2 active expeditions!"); };
        box.querySelector("[data-sl]").onclick = () => { sim.sellVaultGuardian(idx); openVaultModal(); };
        el.appendChild(cv); el.appendChild(box); vl.appendChild(el);
      });
    } else if (sancTab === "expeditions") {
      const ev = $("sancExpView"); ev.innerHTML = "";
      if (!sim.save.expeditions.length) ev.innerHTML = `<p class="muted-lore">Send reserve Guardians from the Habitats tab to scout reefs for extra Gems, Gold &amp; Mystery Relics!</p>`;
      const grid = document.createElement("div"); grid.className = "card-grid";
      sim.save.expeditions.forEach((exp) => {
        const g = sim.guardianDef(exp.gid);
        const rem = Math.max(0, Math.ceil((exp.endAt - Date.now()) / 1000));
        const el = document.createElement("div"); el.className = "item-card";
        const cv = document.createElement("canvas"); cv.width = 80; cv.height = 70; cv.className = "portrait-cv";
        if (g) SP.paintPortraitCanvas(cv, "guardian", g.id, { bg: "#062520" });
        const body = document.createElement("div"); body.style.width = "100%";
        body.innerHTML = `<h3>${g ? g.name : "Guardian"}</h3><p>Reward: ${exp.rewardGold}g • ${exp.rewardGems} Gems • 1 Relic</p><button class="${rem === 0 ? "btn-green" : "btn-ghost-sm"}" style="width:100%;margin-top:6px;" ${rem > 0 ? "disabled" : ""}>${rem === 0 ? "CLAIM LOOT" : `${rem}s left`}</button>`;
        if (rem === 0) body.querySelector("button").onclick = () => { sim.claimExpedition(exp.id); showToast("Expedition returned with treasure!"); openVaultModal(); };
        el.appendChild(cv); el.appendChild(body); grid.appendChild(el);
      });
      ev.appendChild(grid);
    } else {
      const cd = $("sancCodexView"); cd.innerHTML = "";
      const grid = document.createElement("div"); grid.className = "card-grid";
      M.GUARDIANS.forEach((g) => {
        const found = ownedSet.has(g.id);
        const rar = M.RARITIES[g.rar];
        const meta = L.GUARDIAN_META[g.id];
        const el = document.createElement("div"); el.className = "item-card";
        const cv = document.createElement("canvas"); cv.width = 78; cv.height = 68; cv.className = "portrait-cv";
        if (found) SP.paintPortraitCanvas(cv, "guardian", g.id, { bg: "#062520", evo: sim.guardianEvo(g.id) });
        const info = document.createElement("div");
        info.innerHTML = `<span class="rar-pill" style="background:${found ? rar.color : "#475569"};">${rar.label}</span><h3>${found ? g.name : "Undiscovered"}</h3><p>${found ? meta.lore : "Raid fortresses or awaken Relics to discover."}</p>`;
        el.appendChild(cv); el.appendChild(info); grid.appendChild(el);
      });
      cd.appendChild(grid);
    }
    $("vaultModal").classList.add("open");
  }

  // ====== 6. MISSIONS & GAME MODES ======
  function openQuestsModal() {
    A.tap();
    $("questTabs").querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.qt === questTab);
      b.onclick = () => { questTab = b.dataset.qt; openQuestsModal(); };
    });
    $("questList").classList.toggle("hidden", questTab !== "missions");
    $("modeList").classList.toggle("hidden", questTab !== "modes");
    if (questTab === "missions") {
      const ql = $("questList"); ql.innerHTML = "";
      M.QUESTS.forEach((q) => {
        const prog = Math.min(q.target, sim.save.stats[q.stat] || 0);
        const done = !!sim.save.claimedQuests[q.id];
        const ready = !done && prog >= q.target;
        const el = document.createElement("div"); el.className = "item-card";
        el.innerHTML = `<span class="diff-tag">${prog}/${q.target}</span><h3>${q.title}</h3><p>${q.gold}g • ${q.gems} Gems • 1 Relic</p><button class="${ready ? "btn-green" : "btn-ghost-sm"}" style="width:100%;" ${!ready ? "disabled" : ""}>${done ? "CLAIMED" : (ready ? "CLAIM" : "IN PROGRESS")}</button>`;
        el.querySelector("button").onclick = () => { if (sim.claimQuest(q.id)) { showToast("Mission Reward Claimed!"); openQuestsModal(); } };
        ql.appendChild(el);
      });
    } else {
      const ml = $("modeList"); ml.innerHTML = "";
      L.GAME_MODES.forEach((gm) => {
        const active = sim.save.gameMode === gm.id;
        const el = document.createElement("div"); el.className = "item-card";
        el.style.borderColor = active ? "#facc15" : "rgba(255,255,255,0.16)";
        el.innerHTML = `<span class="diff-tag">${active ? "ACTIVE" : "MODE"}</span><h3>${gm.name}</h3><p>${gm.desc}</p><button class="${active ? "btn-ghost-sm" : "btn-gold"}" style="width:100%;" ${active ? "disabled" : ""}>${active ? "SELECTED" : "SELECT MODE"}</button>`;
        el.querySelector("button").onclick = () => { sim.setGameMode(gm.id); showToast(`Mode: ${gm.name}`); openQuestsModal(); };
        ml.appendChild(el);
      });
    }
    $("questModal").classList.add("open");
  }

  // ====== 7. MYSTERY RELIC CHESTS & TRANSPARENT ODDS ======
  function openDropShop() {
    A.tap();
    const s = $("dropShop"); s.innerHTML = "";
    const freeReady = Date.now() >= (sim.save.freeDropAt || 0);
    const remS = Math.max(0, Math.ceil(((sim.save.freeDropAt || 0) - Date.now()) / 1000));
    const stock = sim.save.dropStock || 0;
    const opts = [
      { title: "Free Relic", desc: freeReady ? "Timer ready!" : `Next in ${remS}s`, lbl: freeReady ? "OPEN FREE" : `${remS}s`, ok: freeReady, fn: () => { sim.save.freeDropAt = Date.now() + 60000; launchDrop(null); } },
      { title: `Earned Relics (${stock})`, desc: "From waves, raids & missions.", lbl: stock > 0 ? "OPEN" : "EMPTY", ok: stock > 0, fn: () => { sim.save.dropStock -= 1; launchDrop(null); } },
      { title: "Rare Relic", desc: "Guaranteed Rare+ Guardian", lbl: "22 Gems", ok: sim.save.gems >= 22, fn: () => { sim.save.gems -= 22; launchDrop("rare"); } },
      { title: "Crystal Relic", desc: "Guaranteed Crystal+ Guardian", lbl: "55 Gems", ok: sim.save.gems >= 55, fn: () => { sim.save.gems -= 55; launchDrop("crystal"); } }
    ];
    opts.forEach((o) => {
      const c = document.createElement("div"); c.className = "item-card";
      c.innerHTML = `<h3>${o.title}</h3><p>${o.desc}</p><button class="${o.ok ? "btn-gold" : "btn-ghost-sm"}" style="width:100%;" ${!o.ok ? "disabled" : ""}>${o.lbl}</button>`;
      c.querySelector("button").onclick = () => { o.fn(); sim.persist(); syncUI(); };
      s.appendChild(c);
    });
    const totW = Object.values(M.RARITIES).reduce((a, r) => a + r.weight, 0);
    $("dropOdds").innerHTML = `<strong>Transparent Odds:</strong> ${Object.values(M.RARITIES).map((r) => `${r.label} ${((r.weight / totW) * 100).toFixed(1)}%`).join(" • ")}<br/>${L.DROP_ODDS_NOTE}`;
    $("dropModal").classList.add("open");
  }

  function openHeroAssignModal() {
    const pl = sim.buildings.find((b) => b.id === selectedBuildingId && b.type === "hero_tile" && b.hp > 0);
    if (!pl) return;
    const grid = $("heroAssignGrid"); grid.innerHTML = "";
    M.HEROES.forEach((h) => {
      const owned = sim.save.unlockedHeroes.includes(h.id);
      const here = pl.heroId === h.id;
      const otherPlat = sim.buildings.find((b) => b.type === "hero_tile" && b.id !== pl.id && b.heroId === h.id);
      const lore = L.HERO_LORE[h.id] || {};
      const el = document.createElement("div"); el.className = "item-card";
      if (here) el.style.borderColor = "#facc15";
      const cv = document.createElement("canvas"); cv.width = 84; cv.height = 76; cv.className = "portrait-cv";
      try { SP.paintPortraitCanvas(cv, "hero", h.id, { bg: "#0f172a", bgHi: "#1e3a8a", weaponTier: owned ? (sim.save.weaponTier || 0) : 0 }); } catch (_) {}
      const info = document.createElement("div"); info.style.width = "100%";
      info.innerHTML = `<span class="diff-tag">${here ? "STATIONED HERE" : (otherPlat ? "ON OTHER TILE" : (owned ? "READY" : "LOCKED"))}</span><h3>${h.name}</h3><p>${lore.style || h.skillName}</p><button class="${here ? "btn-ghost-sm" : (owned ? "btn-gold" : "btn-purple-sm")}" style="width:100%;margin-top:5px;" ${here ? "disabled" : ""}>${here ? "ACTIVE" : (otherPlat ? "SWAP HERE" : (owned ? "STATION" : "UNLOCK IN HALL →"))}</button>`;
      if (owned && !here) {
        info.querySelector("button").onclick = () => {
          if (sim.assignHeroToPlatform(pl.id, h.id)) {
            closeModals();
            showToast(`${h.name} stationed on bastion!`);
          }
        };
      } else if (!owned) {
        info.querySelector("button").onclick = () => {
          closeModals();
          gearTab = "heroes";
          openArmyModal();
        };
      }
      el.appendChild(cv); el.appendChild(info); grid.appendChild(el);
    });
    $("heroAssignModal").classList.add("open");
  }

  function launchDrop(minRar) {
    closeModals();
    const reward = sim.rollDrop(minRar);
    dropSession = { reward, taps: 0, claimed: false };
    $("dropRarTag").textContent = "MYSTERY RELIC";
    $("dropRarTag").style.background = "#64748b";
    $("dropHint").textContent = "TAP 3× TO AWAKEN";
    $("dropLoot").classList.add("hidden");
    $("btnClaimDrop").classList.add("hidden");
    const stBtn = $("dropStageBtn");
    stBtn.style.borderColor = "#e9d5ff";
    stBtn.style.boxShadow = "0 12px 30px rgba(0,0,0,0.42)";
    stBtn.style.background = "radial-gradient(circle, #581c87, #1e0b36)";
    const cv = $("dropRevealCanvas"), ctx = cv.getContext("2d");
    if (ctx && SP && SP.drawChestArt) SP.drawChestArt(ctx, cv.width, cv.height, 0, 0);
    $("dropOpenModal").classList.add("open");
  }

  function tapDropStage() {
    if (!dropSession || dropSession.taps >= 3) return;
    dropSession.taps += 1;
    const btn = $("dropStageBtn");
    btn.classList.remove("shake"); void btn.offsetWidth; btn.classList.add("shake");
    if (dropSession.taps < 3) {
      A.tap();
      const cv = $("dropRevealCanvas"), ctx = cv.getContext("2d");
      if (ctx && SP && SP.drawChestArt) SP.drawChestArt(ctx, cv.width, cv.height, dropSession.taps, performance.now() / 1000);
      $("dropHint").textContent = `TAP ${3 - dropSession.taps}× MORE`;
      return;
    }

    const { guardian, rar, gold, gems } = dropSession.reward || {};
    const gObj = guardian || M.GUARDIANS[0];
    // Defensively resolve rarity whether object OR string id so undefined66 can NEVER happen!
    const rarObj = (rar && typeof rar === "object" && rar.color)
      ? rar
      : (M.RARITIES[typeof rar === "string" ? rar : gObj.rar] || M.RARITIES.common);
    const rarColor = (SP && SP.safeColor) ? SP.safeColor(rarObj.color, "#a855f7") : (rarObj.color || "#a855f7");
    const rarHi = (SP && SP.hexAlpha) ? SP.hexAlpha(rarColor, "66", "#a855f7") : "#a855f766";
    const tierIdx = Math.max(0, ["common", "rare", "epic", "crystal", "mythic", "prismatic"].indexOf(rarObj.id));

    // Grant rewards EXACTLY ONCE and persist immediately before any animation rendering
    if (!dropSession.claimed) {
      dropSession.claimed = true;
      sim.addGuardian(gObj.id);
      sim.save.gold += (gold || 0);
      sim.save.gems += (gems || 0);
      sim.save.stats.dropsOpened = (sim.save.stats.dropsOpened || 0) + 1;
      sim.advanceTutorial(3);
      sim.persist();
      syncUI();
    }

    A.reveal(tierIdx);
    $("dropRarTag").textContent = rarObj.label || "COMMON";
    $("dropRarTag").style.background = rarColor;
    btn.style.borderColor = rarColor;
    btn.style.boxShadow = `0 0 ${18 + tierIdx * 9}px ${rarHi}, 0 12px 30px rgba(0,0,0,0.48)`;
    btn.style.background = `radial-gradient(circle, ${rarHi}, #160a28)`;
    try {
      SP.paintPortraitCanvas($("dropRevealCanvas"), "guardian", gObj.id, { bg: "#1e0b36", bgHi: rarHi, evo: sim.guardianEvo(gObj.id) });
    } catch (_) {
      const cv = $("dropRevealCanvas"), ctx = cv && cv.getContext("2d");
      if (ctx) { ctx.fillStyle = rarColor; ctx.beginPath(); ctx.arc(cv.width / 2, cv.height / 2, 30, 0, Math.PI * 2); ctx.fill(); }
    }
    const meta = (L.GUARDIAN_META && L.GUARDIAN_META[gObj.id]) || {};
    $("dropHint").textContent = gObj.name;
    $("dropLoot").innerHTML = `<div class="rew-chip">+${gold || 0}g</div><div class="rew-chip">+${gems || 0} Gems</div><div class="rew-chip" style="border-color:${rarColor};">+${gObj.cps}/s</div>${meta.synergyText ? `<div class="rew-chip" style="border-color:#34d399;font-size:10px;">${meta.synergyText}</div>` : ""}`;
    $("dropLoot").classList.remove("hidden");
    $("btnClaimDrop").classList.remove("hidden");
  }

  // ====== 8. KINGDOM JOURNEY (TROPHY ROAD) ======
  function openTrophyModal() {
    A.tap();
    $("trCount").textContent = fmt(sim.save.trophies || 0);
    const l = $("trophyList"); l.innerHTML = "";
    M.TROPHY_ROAD.forEach((tr) => {
      const done = !!sim.save.claimedTR[tr.id], ok = !done && (sim.save.trophies || 0) >= tr.trophies;
      const c = document.createElement("div"); c.className = "item-card";
      if (done) c.style.opacity = "0.62";
      c.innerHTML = `<span class="diff-tag">${tr.trophies} Trophies</span><h3>${tr.label}</h3><button class="${done ? "btn-ghost-sm" : (ok ? "btn-green" : "btn-ghost-sm")}" style="width:100%;" ${!ok ? "disabled" : ""}>${done ? "CLAIMED" : (ok ? "CLAIM" : "LOCKED")}</button>`;
      c.querySelector("button").onclick = () => {
        const res = sim.claimTrophyReward(tr.id);
        if (res) { showToast(`Claimed ${res.label}!`); if (res.drop) launchDrop(res.minRar || null); else openTrophyModal(); }
      };
      l.appendChild(c);
    });
    $("trophyModal").classList.add("open");
  }

  // ====== 9. PERKS, BATTLE REPORT & GAME OVER ======
  function openPerkDraft(waveNum, bonus) {
    $("perkSub").textContent = `Wave ${waveNum} cleared! Earned +${bonus}g & 1 Mystery Relic!`;
    const pool = [...M.PERKS].sort(() => Math.random() - 0.5).slice(0, 3);
    const grid = $("perkList"); grid.innerHTML = "";
    pool.forEach((p) => {
      const el = document.createElement("button"); el.type = "button"; el.className = "perk-card";
      el.innerHTML = `<strong>${p.name}</strong><small>${p.desc}</small>`;
      el.onclick = () => { sim.applyPerk(p.id); closeModals(); showToast(`Blessing: ${p.name}!`); };
      grid.appendChild(el);
    });
    $("perkModal").classList.add("open");
  }

  function openRaidResult(res) {
    $("resStars").textContent = "★".repeat(res.stars) + "☆".repeat(3 - res.stars);
    $("resTitle").textContent = res.stars >= 1 ? "VICTORY!" : "DEFEAT";
    const dep = typeof res.troopsDeployed === "number" ? res.troopsDeployed : res.troopsTotal;
    const unused = res.troopsUndeployed > 0 ? ` • ${res.troopsUndeployed} unused` : "";
    $("resSub").textContent = `${res.base.name} — ${res.pct}% • ${res.duration}s • Lost ${res.troopsLost}/${dep} deployed${unused}`;
    $("resRewards").innerHTML = `<div class="rew-chip">+${res.gold}g</div><div class="rew-chip">+${res.gems} Gems</div><div class="rew-chip">+${res.trophies} Trophies</div>${res.stolen ? `<div class="rew-chip" style="border-color:#c084fc;">STOLE ${res.stolen.name}!</div>` : ""}`;
    const rep = $("resReport");
    const tips = res.coachTips && res.coachTips.length ? res.coachTips : [];
    const lines = [];
    if (tips.length) lines.push(`<strong style="color:#fde047;">Tactical Advice:</strong><br/>` + tips.map((t) => `• ${t}`).join("<br/>"));
    if (res.events && res.events.length) lines.push(`<strong>Battle Log:</strong><br/>` + res.events.map((e) => `[${e.t}s] ${e.txt}`).join("<br/>"));
    if (lines.length) { rep.classList.remove("hidden"); rep.innerHTML = lines.join("<hr style='border:0;border-top:1px solid rgba(255,255,255,0.12);margin:6px 0;'/>"); }
    else rep.classList.add("hidden");
    $("btnResHome").onclick = () => { closeModals(); sim.returnHome(); ren.resize(true); };
    const idx = M.RAID_BASES.findIndex((x) => x.id === res.base.id);
    const next = M.RAID_BASES[idx + 1] || M.RAID_BASES[0];
    $("btnResAction").textContent = res.stars >= 1 ? (idx < M.RAID_BASES.length - 1 ? "NEXT RAID" : "RAID AGAIN") : "RETRY";
    $("btnResAction").onclick = () => { closeModals(); sim.startRaid(res.stars >= 1 ? next.id : res.base.id); ren.resize(true); };
    $("resultModal").classList.add("open");
  }

  function openGameOver() {
    $("resStars").textContent = "DEFEAT";
    $("resTitle").textContent = "KEEP FALLEN";
    $("resSub").textContent = `Reached Wave ${sim.save.wave} • Your kingdom & Guardians are safe.`;
    $("resRewards").innerHTML = `<div class="rew-chip">Best Wave: ${sim.save.bestWave}</div>`;
    const tips = sim.getDefeatCoachTips(false);
    const rep = $("resReport");
    if (tips.length) {
      rep.classList.remove("hidden");
      rep.innerHTML = `<strong style="color:#fde047;">Tactical Advice:</strong><br/>` + tips.map((t) => `• ${t}`).join("<br/>");
    } else rep.classList.add("hidden");
    $("btnResHome").onclick = () => { closeModals(); sim.initHome(); };
    $("btnResAction").textContent = "REBUILD & RETRY";
    $("btnResAction").onclick = () => { closeModals(); sim.initHome(); };
    $("resultModal").classList.add("open");
  }

  // ====== 10. SETTINGS & ACCESSIBILITY ======
  function updateRenderBadge() {
    const el = $("renderStatusBadge");
    if (!el || !ren) return;
    const act = ren.activeMode ? ren.activeMode() : "2.5d";
    el.className = "render-status-badge";
    if (act === "3d") {
      el.textContent = "Real-Time 3D (Three.js WebGL)";
    } else if (act === "perf") {
      el.textContent = "Performance 2.5D (Low-Power)";
      el.classList.add("perf");
    } else if (ren.glUnavailable) {
      el.textContent = "Painted 2.5D (WebGL Unavailable)";
      el.classList.add("fallback");
    } else {
      el.textContent = "Painted 2.5D (High-Detail)";
    }
  }

  function openSettingsModal() {
    const st = sim.save.settings || {};
    $("setSfx").value = st.sfx ?? 0.8;
    $("setMusic").value = st.music ?? 0.35;
    $("setAmb").value = st.ambience ?? 0.28;
    $("setDay").value = st.dayCycle || "auto";
    if ($("setRenderMode")) $("setRenderMode").value = st.renderMode || "auto";
    updateRenderBadge();
    $("setQual").value = st.quality || "high";
    $("setScale").value = st.uiScale || 1;
    $("setLarge").checked = !!st.largeText;
    $("setReduced").checked = !!st.reducedMotion;
    $("setCB").checked = !!st.colorblind;
    $("resetConfirmBox").classList.add("hidden");
    $("settingsModal").classList.add("open");
  }

  function wireSettings() {
    const upd = () => {
      const nextMode = $("setRenderMode") ? $("setRenderMode").value : "auto";
      sim.applySettings({
        sfx: Number($("setSfx").value),
        music: Number($("setMusic").value),
        ambience: Number($("setAmb").value),
        dayCycle: $("setDay").value,
        renderMode: nextMode,
        quality: $("setQual").value,
        uiScale: Number($("setScale").value),
        largeText: $("setLarge").checked,
        reducedMotion: $("setReduced").checked,
        colorblind: $("setCB").checked
      });
      if (ren && ren.setRenderMode) ren.setRenderMode(nextMode);
      updateRenderBadge();
      applyDOMAccessibility();
      ren.resize(false);
    };
    ["setSfx", "setMusic", "setAmb", "setDay", "setRenderMode", "setQual", "setScale", "setLarge", "setReduced", "setCB"].forEach((id) => {
      if (!$(id)) return;
      $(id).addEventListener("input", upd);
      $(id).addEventListener("change", upd);
    });
    $("btnReplayTut").onclick = () => { sim.save.tutorialStep = 0; sim.persist(); closeModals(); syncUI(); showToast("Tutorial restarted!"); };
    $("btnExportSave").onclick = () => {
      const json = sim.exportSaveJSON();
      try { navigator.clipboard.writeText(json); showToast("Backup copied to clipboard!"); }
      catch (_) { prompt("Copy your Crownvale save JSON:", json); }
    };
    $("btnImportSave").onclick = () => {
      const txt = prompt("Paste Crownvale backup JSON:");
      if (txt && sim.importSaveJSON(txt)) { closeModals(); ren.resize(true); showToast("Backup restored!"); }
      else if (txt) showToast("Invalid backup JSON.");
    };
    $("btnDangerReset").onclick = () => $("resetConfirmBox").classList.remove("hidden");
    $("btnCancelReset").onclick = () => $("resetConfirmBox").classList.add("hidden");
    $("btnConfirmReset").onclick = () => { sim.resetAll(); closeModals(); ren.resize(true); showToast("Kingdom reset cleanly."); };
  }

  // ====== WIRE ALL BUTTONS ======
  $("btnPlayGame").onclick = () => {
    A.unlock(); A.horn();
    $("titleOverlay").classList.add("hidden");
    $("hudTop").classList.remove("hidden");
    $("hudBottom").classList.remove("hidden");
    $("eventPill").classList.remove("hidden");
    $("camControls").classList.remove("hidden");
    ren.resize(true);
    syncUI();
    if (sim.repairedOnLoad) { sim.repairedOnLoad = false; showToast("Realm repaired! Buildings snapped to grass."); }
    else showToast("Welcome back to Crownvale!");
  };
  $("btnSkipTut").onclick = () => sim.advanceTutorial(4);
  $("btnZoomIn").onclick = () => ren.zoomBy(1.22);
  $("btnZoomOut").onclick = () => ren.zoomBy(0.82);
  $("btnRecenter").onclick = () => ren.recenter();
  $("btnStartWave").onclick = () => { selectedBuildType = null; movingBuildingId = null; ren.placingType = null; ren.movingBuilding = null; selectedBuildingId = null; ren.selectedTile = null; sim.startWave(); };
  $("btnDash").onclick = () => sim.triggerHeroDash();
  $("btnMeteor").onclick = () => { if (sim.meteorCd > 0) return; targetingMeteor = !targetingMeteor; canvas.classList.toggle("targeting", targetingMeteor); if (targetingMeteor) showToast("Tap map for METEOR!"); syncUI(); };
  $("btnRaidMeteor").onclick = () => { if (sim.meteorCd > 0) return; targetingMeteor = !targetingMeteor; targetingRally = false; canvas.classList.toggle("targeting", targetingMeteor); if (targetingMeteor) showToast("Tap fortress for METEOR!"); syncUI(); };
  $("btnRaidRally").onclick = () => { targetingRally = !targetingRally; targetingMeteor = false; canvas.classList.toggle("targeting", targetingRally); if (targetingRally) showToast("Tap fortress to Rally troops!"); syncUI(); };
  $("btnRage").onclick = () => sim.castRage();
  $("btnRaidRage").onclick = () => sim.castRage();
  $("btnSpeed").onclick = () => { A.tap(); sim.speedMult = sim.speedMult === 1 ? 2 : 1; showToast(`Speed: ${sim.speedMult}×`); syncUI(); };
  $("btnOpenRaid").onclick = openWorldMap; $("btnCloseRaid").onclick = closeModals;
  $("btnBackToMap").onclick = () => { $("scoutView").classList.add("hidden"); $("mapView").classList.remove("hidden"); };
  $("btnLaunchRaid").onclick = () => {
    if (!scoutRegion) return;
    closeModals(); selectedBuildType = null; selectedBuildingId = null; targetingMeteor = false; targetingRally = false; ren.selectedTile = null;
    sim.startRaid(scoutRegion.raidId, customLoadout);
    ren.resize(true);
    showToast("Deploy Hero & army along the cyan rim!");
  };
  $("btnOpenArmy").onclick = openArmyModal; $("btnCloseArmy").onclick = closeModals;
  $("btnOpenResearch").onclick = openResearchModal; $("btnCloseResearch").onclick = closeModals;
  $("btnQuests").onclick = openQuestsModal; $("hudWavePill").onclick = () => { questTab = "modes"; openQuestsModal(); }; $("btnCloseQuests").onclick = closeModals;
  $("btnOpenVault").onclick = openVaultModal; $("btnCloseVault").onclick = closeModals;
  $("btnFuse").onclick = () => {
    const r = sim.fuseGuardians();
    if (r) { A.evolve(); showToast(`FUSED → ${r.name}!`); openVaultModal(); }
    else showToast("Need 3 reserve Guardians of same rarity!");
  };
  $("btnOpenDrop").onclick = openDropShop; $("btnCloseDrop").onclick = closeModals;
  $("dropStageBtn").onclick = tapDropStage; $("btnClaimDrop").onclick = () => { closeModals(); syncUI(); };
  $("btnCloseDropOpen").onclick = () => {
    // Safety net: if player closes mid-animation before claim, never lose a rolled reward!
    if (dropSession && !dropSession.claimed && dropSession.taps >= 3) tapDropStage();
    closeModals(); syncUI();
  };
  $("btnCloseHeroAssign").onclick = closeModals;
  $("btnTrophy").onclick = openTrophyModal; $("btnCloseTrophy").onclick = closeModals;
  $("btnCloseBranch").onclick = closeModals;
  $("btnSettings").onclick = openSettingsModal; $("btnCloseSettings").onclick = closeModals;
  $("btnExitRaid").onclick = () => { sim.returnHome(); ren.resize(true); };
  $("btnPause").onclick = () => {
    A.tap();
    sim.paused = !sim.paused;
    $("btnPause").textContent = sim.paused ? "▶" : "⏸";
    showToast(sim.paused ? "Paused" : "Resumed");
  };
  function clearSelectionState() {
    selectedBuildType = null; selectedBuildingId = null; movingBuildingId = null;
    dragHeroPlat = null; targetingMeteor = false; targetingRally = false;
    ren.placingType = null; ren.movingBuilding = null; ren.selectedTile = null;
    canvas.classList.remove("targeting");
  }

  function enterImmersiveMode() {
    const w = window.innerWidth, h = window.innerHeight;
    sim._lastViewW = w; sim._lastViewH = h;
    if (sim.mode === "raid") {
      showToast("Return to Kingdom to enter Immersive Battlefield!");
      return;
    }
    const ok = sim.enterImmersive(w, h);
    if (!ok) return;
    clearSelectionState();
    immBuildOpen = sim.phase === "build";
    lastSimPhase = sim.phase;
    applyDOMAccessibility();
    ren.resize(true);
    syncUI();
    const req = document.documentElement.requestFullscreen;
    if (!document.fullscreenElement && req) {
      req.call(document.documentElement).then(() => {
        try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(() => {}); } catch (_) {}
      }).catch(() => {
        showToast(`Immersive Battlefield (${sim.cols}×${sim.rows})`);
      });
    } else {
      showToast(`Immersive Battlefield (${sim.cols}×${sim.rows})`);
    }
  }

  function exitImmersiveMode(fromFsEvent) {
    if (!sim.immersive) return;
    clearSelectionState();
    sim.exitImmersive();
    applyDOMAccessibility();
    ren.resize(true);
    syncUI();
    if (!fromFsEvent && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (_) {}
    showToast("Kingdom Island restored");
  }

  let lastFsToggleAt = 0;
  function toggleImmersiveMode() {
    const now = performance.now();
    if (now - lastFsToggleAt < 300) return;
    lastFsToggleAt = now;
    A.tap();
    if (sim.immersive) exitImmersiveMode(false);
    else enterImmersiveMode();
  }

  $("btnFullscreen").onclick = toggleImmersiveMode;
  if ($("btnImmBuildToggle")) {
    $("btnImmBuildToggle").onclick = () => {
      A.tap();
      immBuildOpen = !immBuildOpen;
      if (immBuildOpen && window.innerWidth <= 960) {
        selectedBuildingId = null; ren.selectedTile = null;
      }
      syncUI();
    };
  }
  if ($("btnImmStartWave")) {
    $("btnImmStartWave").onclick = () => {
      clearSelectionState();
      immBuildOpen = false;
      sim.startWave();
      syncUI();
    };
  }
  if ($("btnImmDash")) $("btnImmDash").onclick = () => { sim.triggerHeroDash(); syncUI(); };
  if ($("btnImmMeteor")) $("btnImmMeteor").onclick = () => { if (sim.meteorCd > 0) return; targetingMeteor = !targetingMeteor; canvas.classList.toggle("targeting", targetingMeteor); if (targetingMeteor) showToast("Tap map for METEOR!"); syncUI(); };
  if ($("btnImmRage")) $("btnImmRage").onclick = () => { sim.castRage(); syncUI(); };

  document.addEventListener("fullscreenchange", () => {
    // Keep Immersive Battlefield stable even if OS/webview exits native fullscreen; user exits explicitly via ⤢
    document.body.dataset.hadNativeFs = document.fullscreenElement ? "1" : "0";
    if (sim.immersive) {
      const w = window.innerWidth, h = window.innerHeight;
      sim._lastViewW = w; sim._lastViewH = h;
      ren.resize(false);
      syncUI();
    }
  });

  $("btnSelTarget").onclick = () => {
    if (!selectedBuildingId) return;
    const mode = sim.cycleTowerTarget(selectedBuildingId);
    if (mode) { showToast(`Target priority: ${mode.toUpperCase()}`); syncUI(); }
  };
  $("btnSelAssign").onclick = openHeroAssignModal;
  $("btnSelUp").onclick = () => { if (selectedBuildingId) sim.upgradeBuilding(selectedBuildingId); };
  $("btnSelBranch").onclick = openBranchModal;
  $("btnSelMove").onclick = () => {
    const b = sim.buildings.find((x) => x.id === selectedBuildingId);
    if (!b) return;
    movingBuildingId = b.id; ren.movingBuilding = b;
    selectedBuildType = null; ren.placingType = null;
    showToast(`Tap an empty grass tile to move ${M.BUILDINGS[b.type].name}!`);
    syncUI();
  };
  $("btnSelSell").onclick = () => { if (selectedBuildingId) { sim.sellBuilding(selectedBuildingId); selectedBuildingId = null; ren.selectedTile = null; syncUI(); } };
  $("btnSelClose").onclick = () => { selectedBuildingId = null; movingBuildingId = null; ren.movingBuilding = null; ren.selectedTile = null; syncUI(); };
  wireSettings();

  function handleViewportResize() {
    const w = window.innerWidth, h = window.innerHeight;
    sim._lastViewW = w; sim._lastViewH = h;
    let dimsChanged = false;
    if (sim.immersive && sim.mode === "home") {
      dimsChanged = sim.resizeImmersive(w, h);
    }
    ren.resize(dimsChanged);
    if (dimsChanged) {
      selectedBuildType = null; ren.placingType = null;
      syncUI();
    }
  }
  window.addEventListener("resize", handleViewportResize);
  window.addEventListener("orientationchange", () => setTimeout(handleViewportResize, 120));

  // ====== MAIN LOOP ======
  let lastT = performance.now(), uiAcc = 0;
  function frame(now) {
    const dt = (now - lastT) / 1000;
    lastT = now;
    updateKeys();
    sim.tick(dt);
    ren.render();
    uiAcc += dt;
    if (uiAcc >= 0.14) { uiAcc = 0; syncUI(); }
    requestAnimationFrame(frame);
  }
  syncUI();
  requestAnimationFrame(frame);
})();
