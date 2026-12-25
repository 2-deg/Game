/* Crownvale — Decoupled Authoritative-Style Game Simulation
 * Zero DOM dependencies inside simulation rules so it can later move directly to a Colyseus / Socket.io server!
 */
(function (root) {
  "use strict";

  const M = root.CV_MAPS;
  const P = root.CV_PATH;
  const F = root.CV_FSM;
  const A = root.CV_AUDIO;
  const L = root.CV_LORE;
  const SAVE_KEY = "crownvale_rts_v1";

  let nextId = 1;
  const uid = (p) => `${p}_${nextId++}`;

  function defaultSettings() {
    return {
      sfx: 0.8,
      music: 0.35,
      ambience: 0.28,
      muted: false,
      dayCycle: "auto",   // auto | day | dusk | night
      quality: "high",    // high | balanced
      renderMode: "auto", // auto | 3d | 2.5d | perf
      reducedMotion: false,
      largeText: false,
      uiScale: 1,
      colorblind: false
    };
  }

  function defaultSave() {
    return {
      saveVersion: 4,
      gold: 180,
      gems: 35,
      trophies: 0,
      claimedTR: {},
      wave: 1,
      bestWave: 1,
      gameMode: "campaign",
      battlefieldId: "emerald",
      heroLv: 1,
      activeHeroId: "commander",
      unlockedHeroes: ["commander"],
      heroLvs: { commander: 1 },
      heroSkills: {},
      heroStats: {},
      heroQuestsClaimed: {},
      worldTreasures: {},
      weaponTier: 0,
      skinId: "royal",
      ownedSkins: ["royal"],
      pedestals: ["slime_gold", null, null, null],
      vault: [], // extra collected guardian IDs
      guardianEvos: {}, // guardianId -> stage 1..3
      expeditions: [],  // active timed guardian expeditions
      research: {},     // researchId -> true
      tutorialStep: 0,  // 0..4 (4 = done)
      freeDropAt: Date.now() - 1000,
      dropStock: 0,
      stats: { wavesCleared: 0, raidsWon: 0, kills: 0, dropsOpened: 0, bossKills: 0, heroesUnlocked: 0, evolutions: 0 },
      claimedQuests: {},
      unitLvs: { knight: 1, archer: 1, giant: 1, mage: 1 },
      perks: [],
      raidStars: {}, // baseId -> 1..3
      lastBattleReport: null,
      settings: defaultSettings(),
      buildings: [
        { id: "keep_0", type: "keep",      x: 7, y: 4, lv: 1, branch: null },
        { id: "hero_tile_0", type: "hero_tile", x: 6, y: 3, lv: 1, branch: null, heroId: "commander" },
        { id: "mine_1", type: "mine",      x: 5, y: 3, lv: 1, branch: null },
        { id: "arch_1", type: "archer",    x: 9, y: 3, lv: 1, branch: null },
        { id: "wall_1", type: "wall",      x: 6, y: 5, lv: 1, branch: null }
      ],
      lastTs: Date.now()
    };
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      const s = JSON.parse(raw);
      const b = defaultSave();
      const merged = {
        ...b, ...s,
        saveVersion: 4,
        battlefieldId: s.battlefieldId || "emerald",
        unitLvs: { ...b.unitLvs, ...(s.unitLvs || {}) },
        heroLvs: { ...b.heroLvs, ...(s.heroLvs || {}), commander: (s.heroLvs && s.heroLvs.commander) || s.heroLv || 1 },
        heroSkills: s.heroSkills || {},
        heroStats: s.heroStats || {},
        heroQuestsClaimed: s.heroQuestsClaimed || {},
        worldTreasures: s.worldTreasures || {},
        unlockedHeroes: Array.isArray(s.unlockedHeroes) && s.unlockedHeroes.length ? s.unlockedHeroes : ["commander"],
        stats: { ...b.stats, ...(s.stats || {}) },
        claimedQuests: s.claimedQuests || {},
        perks: Array.isArray(s.perks) ? s.perks : [],
        claimedTR: s.claimedTR || {},
        ownedSkins: Array.isArray(s.ownedSkins) ? s.ownedSkins : ["royal"],
        pedestals: Array.isArray(s.pedestals) && s.pedestals.length === 4 ? s.pedestals : b.pedestals,
        vault: Array.isArray(s.vault) ? s.vault : [],
        guardianEvos: s.guardianEvos || {},
        expeditions: Array.isArray(s.expeditions) ? s.expeditions : [],
        research: s.research || {},
        raidStars: s.raidStars || {},
        settings: { ...defaultSettings(), ...(s.settings || {}) },
        buildings: Array.isArray(s.buildings) && s.buildings.length ? s.buildings : b.buildings
      };
      // Returning v1/v2 players automatically get 1 free Hero Platform if none exists yet!
      if (!merged.buildings.some((x) => x && x.type === "hero_tile")) {
        merged.buildings.push({ id: "hero_tile_0", type: "hero_tile", x: 6, y: 3, lv: 1, branch: null, heroId: merged.activeHeroId || "commander" });
      }
      // Enforce strict Hero Platform ID & heroId uniqueness on load!
      const seenIds = new Set();
      const seenHeroes = new Set();
      merged.buildings.forEach((x, idx) => {
        if (!x) return;
        if (!x.id || seenIds.has(x.id)) x.id = `${x.type}_${idx}_${Date.now() % 10000}`;
        seenIds.add(x.id);
        if (x.type === "hero_tile") {
          if (x.heroId && (!merged.unlockedHeroes.includes(x.heroId) || seenHeroes.has(x.heroId))) {
            x.heroId = null;
          } else if (x.heroId) {
            seenHeroes.add(x.heroId);
          }
        }
      });
      if (!s.saveVersion && (merged.wave > 1 || Object.keys(merged.raidStars).length > 0)) {
        merged.tutorialStep = 4;
      }
      return merged;
    } catch (_) { return defaultSave(); }
  }

  class Simulation {
    constructor(callbacks = {}) {
      this.cb = callbacks;
      this.save = loadSave();
      this.mode = "home"; // "home" | "raid"
      this.phase = "build"; // "build" | "wave" | "raid_prep" | "raid_active" | "raid_end" | "gameover"
      this.immersive = false;
      this.adaptiveField = null;
      this.normalSnapshot = null;
      this.pedestalSpots = M.PEDESTAL_SPOTS;
      this.spawnLanes = null;
      this.buildPads = [];
      this.grid = M.HOME_GRID;
      this.cols = M.COLS;
      this.rows = M.ROWS;

      this.buildings = [];
      this.units = [];
      this.projectiles = [];
      this.coins = [];
      this.particles = [];
      this.floats = [];
      this.telegraphs = [];   // Boss ground warning rings!
      this.fxArcs = [];       // Chain lightning / arcane beams / heal pulses!
      this.previewPaths = [];
      this.spawnQueue = [];
      this.waveTimer = 0;
      this.waveTheme = "";
      this.passiveAcc = 0;
      this.shake = 0;
      this.hitstop = 0;
      this.time = 0;
      this.dayTime = 0.14;    // 0..1 sunlit cycle (starts warm morning!)
      this.weather = "clear"; // clear | petals | rain
      this.weatherTimer = 110;
      this.villagers = [];
      this.birds = [];
      this.weatherParts = [];

      // Raid state
      this.raidBase = null;
      this.raidTroopBudget = {};
      this.raidSelectedTroop = "knight";
      this.raidTotalBuildings = 0;
      this.raidDestroyed = 0;
      this.raidKeepDead = false;
      this.raidTimer = 0;
      this.raidStarsEarned = 0;
      this.raidGoldLooted = 0;
      this.raidRally = null;
      this.battleEvents = [];
      this.raidInitialTroops = 0;
      this.raidTroopsLost = 0;

      // Input state for Hero movement + Spells + Live Event + 2x Speed
      this.heroInput = { dx: 0, dy: 0, moveTo: null };
      this.dashCd = 0;
      this.meteorCd = 0;
      this.rageCd = 0;
      this.rageTimer = 0;
      this.speedMult = 1;
      this.eventIdx = 1; // start on luck_surge instead of instant free Gold Rush on reload!
      this.eventTimer = 90;

      // Sync audio settings from save
      A.setVolumes(this.save.settings);
      A.setMuted(!!this.save.settings.muted);

      this.initLivingWorld();
      this.initHome();
      this.checkOffline();
    }

    initLivingWorld() {
      this.battleStats = { shieldsBlocked: 0, fireResisted: 0, armorResisted: 0, bossSlams: 0, bossExposedHits: 0, keepDir: { West: 0, East: 0, North: 0, South: 0 } };
      this.villagers = [
        { x: 5.5, y: 3.6, tx: 7.4, ty: 4.5, role: "miner",    color: "#b45309", phase: 0.4, wait: 0.2 },
        { x: 6.4, y: 4.4, tx: 8.6, ty: 4.5, role: "carrier",  color: "#d97706", phase: 1.2, wait: 0.6 },
        { x: 8.8, y: 3.8, tx: 7.5, ty: 5.2, role: "builder",  color: "#0284c7", phase: 2.0, wait: 0.8 },
        { x: 7.5, y: 5.6, tx: 7.5, ty: 3.2, role: "guard",    color: "#1d4ed8", phase: 2.9, wait: 0.4 },
        { x: 6.8, y: 6.2, tx: 9.2, ty: 5.8, role: "merchant", color: "#9333ea", phase: 3.7, wait: 1.1 },
        { x: 7.4, y: 8.9, tx: 7.4, ty: 8.9, role: "fisher",   color: "#0f766e", phase: 4.4, wait: 99 },
        { x: 9.6, y: 4.8, tx: 7.8, ty: 4.8, role: "lantern",  color: "#be123c", phase: 5.1, wait: 0.7 },
        { x: 11.2, y: 6.6, tx: 10.6, ty: 6.2, role: "farmer", color: "#65a30d", phase: 1.8, wait: 0.5 }
      ];
      this.birds = [];
      for (let b = 0; b < 5; b++) {
        this.birds.push({
          x: Math.random() * this.cols,
          y: 0.8 + Math.random() * (this.rows - 1.6),
          vx: 0.62 + Math.random() * 0.42,
          vy: (Math.random() - 0.5) * 0.14,
          phase: Math.random() * Math.PI * 2
        });
      }
      this.butterflies = [];
      for (let i = 0; i < 6; i++) {
        this.butterflies.push({
          x: 3 + Math.random() * 10, y: 2 + Math.random() * 6,
          color: i % 2 === 0 ? "#fef08a" : "#bae6fd",
          phase: Math.random() * Math.PI * 2
        });
      }
      this.ship = { x: -2.0, y: 1.1, speed: 0.36, bob: 0 };
      this.smoke = [];
    }

    currentEvent() { return M.EVENTS[this.eventIdx % M.EVENTS.length]; }
    currentWeapon() { return M.WEAPONS[Math.min(this.save.weaponTier || 0, M.WEAPONS.length - 1)]; }
    currentSkin() { return M.SKINS.find((s) => s.id === this.save.skinId) || M.SKINS[0]; }
    currentHeroDef() { return M.HEROES.find((h) => h.id === this.save.activeHeroId) || M.HEROES[0]; }
    heroDef(id) { return M.HEROES.find((h) => h.id === id) || M.HEROES[0]; }
    heroLevel(id = this.save.activeHeroId) { return (this.save.heroLvs && this.save.heroLvs[id]) || 1; }
    heroSkillDef(heroId) {
      const skId = this.save.heroSkills && this.save.heroSkills[heroId];
      const list = L && L.HERO_SKILLS && L.HERO_SKILLS[heroId];
      return (skId && list && list.find((s) => s.id === skId)) || null;
    }
    maxHeroPlatforms() {
      const k = this.getKeep("player");
      const lv = k ? k.lv : 1;
      return lv <= 1 ? 2 : (lv === 2 ? 3 : 4);
    }
    recordHeroStat(heroId, key, delta = 1) {
      if (!heroId) return;
      if (!this.save.heroStats) this.save.heroStats = {};
      if (!this.save.heroStats[heroId]) this.save.heroStats[heroId] = { kills: 0, waves: 0, raids: 0, bosses: 0 };
      this.save.heroStats[heroId][key] = (this.save.heroStats[heroId][key] || 0) + delta;
    }
    guardianDef(id) { return M.GUARDIANS.find((g) => g.id === id) || null; }
    guardianEvo(id) { return Math.max(1, Math.min(3, (this.save.guardianEvos && this.save.guardianEvos[id]) || 1)); }
    hasResearch(id) { return !!(this.save.research && this.save.research[id]); }
    hasPerk(id) { return this.save.perks.includes(id); }

    guardianBonus(key) {
      let sum = 0;
      const mult = this.hasResearch("arc_bond") ? 1.25 : 1.0;
      (this.save.pedestals || []).forEach((gid) => {
        if (!gid) return;
        const meta = L && L.GUARDIAN_META && L.GUARDIAN_META[gid];
        if (meta && meta.bonus && meta.bonus[key]) {
          const evoMult = 1 + (this.guardianEvo(gid) - 1) * 0.35;
          sum += meta.bonus[key] * evoMult * mult;
        }
      });
      return sum;
    }

    goldMult() {
      let m = this.hasPerk("mine_boost") ? 1.4 : 1.0;
      if (this.hasResearch("eco_carts")) m *= 1.18;
      m += this.guardianBonus("goldMult");
      const sk = this.currentSkin();
      if (sk.goldMult) m += sk.goldMult;
      if (this.currentEvent().id === "gold_rush") m *= 1.5;
      if (this.mode === "home" && this.battlefield) {
        if (this.battlefield.id === "desert") m *= 1.2;
        else if (this.battlefield.id === "capital") m *= 1.35;
      }
      return m;
    }
    dmgMult() {
      let m = this.hasPerk("crit_blade") ? 1.3 : 1.0;
      m += this.guardianBonus("allyDmg");
      const sk = this.currentSkin();
      if (sk.dmgMult) m += sk.dmgMult;
      if (this.rageTimer > 0) m *= 1.5;
      if (this.mode === "home" && this.battlefield && this.battlefield.id === "capital") m *= 1.15;
      return m;
    }
    spdMult() {
      let m = this.hasPerk("swift_army") ? 1.25 : 1.0;
      if (this.hasResearch("war_drills")) m *= 1.15;
      if (this.currentEvent().id === "battle_fury") m *= 1.28;
      if (this.rageTimer > 0) m *= 1.4;
      return m;
    }
    spellCdMult() {
      let m = this.hasResearch("arc_focus") ? 0.82 : 1.0;
      if (this.mode === "home" && this.battlefield && this.battlefield.id === "ruins") m *= 0.82;
      m = Math.max(0.55, m - this.guardianBonus("spellCd"));
      return m;
    }
    keepBonusHp() {
      return this.save.perks.filter((p) => p === "iron_keep").length * 120;
    }
    academyBonusRange() {
      let r = 0;
      this.buildings.forEach((b) => { if (b.type === "academy" && b.hp > 0) r += 0.25 + b.lv * 0.1; });
      if (this.mode === "home" && this.battlefield && this.battlefield.id === "coastal") r += 0.75;
      return Math.min(1.6, r);
    }
    armyCapacity() {
      return 14 + Math.floor(this.heroLevel() / 2) + (this.hasResearch("war_cap") ? 4 : 0);
    }
    pedestalCps() {
      let p = 0;
      (this.save.pedestals || []).forEach((gid) => {
        const g = gid ? this.guardianDef(gid) : null;
        if (g) p += g.cps * (1 + (this.guardianEvo(gid) - 1) * 0.30);
      });
      return Math.round(p * 10) / 10;
    }
    baseCps() {
      let c = this.pedestalCps();
      this.buildings.forEach((b) => {
        if (b.hp <= 0) return;
        const d = M.BUILDINGS[b.type];
        if (d && d.cps) c += d.cps[Math.min(b.lv - 1, d.cps.length - 1)] || 0;
      });
      return c;
    }
    totalCps() {
      // Never stack temporary Gold Rush wildly on top of Guardians — cap total passive mult fairly
      const mult = Math.min(2.0, this.goldMult());
      return Math.round(this.baseCps() * mult);
    }

    platformLabel(pl) {
      if (!pl) return "Bastion";
      const dx = pl.x - this.cols / 2;
      const dy = pl.y - this.rows / 2;
      if (Math.hypot(dx, dy) < 1.35) return "Central Bastion";
      if (Math.abs(dy) >= Math.abs(dx)) return dy < 0 ? "North Bastion" : "South Bastion";
      return dx < 0 ? "West Bastion" : "East Bastion";
    }

    cycleTowerTarget(id) {
      const b = this.buildings.find((x) => x.id === id && x.hp > 0);
      if (!b) return null;
      const modes = ["first", "strong", "close", "air"];
      const idx = modes.indexOf(b.targetMode || "first");
      b.targetMode = modes[(idx + 1) % modes.length];
      this.persist();
      this.notifyUI();
      return b.targetMode;
    }

    setBattlefield(bfId) {
      const bf = M.BATTLEFIELDS && M.BATTLEFIELDS.find((x) => x.id === bfId);
      if (!bf || this.phase === "wave") return false;
      this.save.battlefieldId = bf.id;
      this.battlefield = bf;
      if (this.mode === "home") {
        if (this.immersive && root.CV_ADAPTIVE) {
          this.enterImmersive(this._lastViewW || window.innerWidth, this._lastViewH || window.innerHeight);
        } else {
          this.grid = bf.grid;
          this.repairBuildingsOntoGrass();
          this.spawnHeroAndGuards();
          this.recomputePreviewPaths();
        }
      }
      this.persist();
      this.notifyUI();
      if (this.cb.onToast) this.cb.onToast(`Battlefield: ${bf.name} (${bf.bonus})`);
      return true;
    }

    repairBuildingsOntoGrass() {
      if (!this.buildings) return;
      this.buildings.forEach((b) => {
        if (this.getTile(b.gx, b.gy) === "G") return;
        // Snap onto nearest empty grass tile so changing battlefields never strands a tower on a road or cliff!
        let best = null, bestD = 999;
        for (let gy = 1; gy < this.rows - 1; gy++) {
          for (let gx = 1; gx < this.cols - 1; gx++) {
            if (this.getTile(gx, gy) !== "G") continue;
            if (this.buildings.some((o) => o !== b && o.gx === gx && o.gy === gy)) continue;
            const d = Math.hypot(gx - b.gx, gy - b.gy);
            if (d < bestD) { bestD = d; best = { gx, gy }; }
          }
        }
        if (best) { b.gx = best.gx; b.gy = best.gy; b.x = best.gx + 0.5; b.y = best.gy + 0.5; }
      });
    }

    activePedestalSpots() {
      return (this.immersive && Array.isArray(this.pedestalSpots) && this.pedestalSpots.length)
        ? this.pedestalSpots
        : (M.PEDESTAL_SPOTS || []);
    }

    syncNormalSnapshotFromLive() {
      if (!this.normalSnapshot) return;
      const baseMap = new Map(this.normalSnapshot.map((s) => [s.id, { ...s }]));
      const next = [];
      const liveIds = new Set();
      this.buildings.forEach((b) => {
        liveIds.add(b.id);
        const orig = baseMap.get(b.id);
        if (orig) {
          next.push({
            ...orig,
            lv: b.lv,
            branch: b.branch || null,
            targetMode: b.targetMode || "first",
            heroId: b.type === "hero_tile" ? (b.heroId || null) : undefined
          });
        } else {
          // Newly built during Immersive Mode: find a clean normalized tile inside Normal Mode home grid
          const bfGrid = (this.battlefield && this.battlefield.grid) || M.HOME_GRID;
          const used = new Set(next.map((o) => `${Math.floor(o.x)},${Math.floor(o.y)}`));
          const peds = new Set((M.PEDESTAL_SPOTS || []).map((p) => `${p.x},${p.y}`));
          let gx = Math.max(1, Math.min(M.COLS - 2, Math.round((b.gx / Math.max(1, this.cols - 1)) * (M.COLS - 2))));
          let gy = Math.max(1, Math.min(M.ROWS - 2, Math.round((b.gy / Math.max(1, this.rows - 1)) * (M.ROWS - 2))));
          if (bfGrid[gy][gx] !== "G" || used.has(`${gx},${gy}`) || peds.has(`${gx},${gy}`)) {
            let best = null, bd = 999;
            for (let y = 1; y < M.ROWS - 1; y++) {
              for (let x = 1; x < M.COLS - 1; x++) {
                if (bfGrid[y][x] !== "G" || used.has(`${x},${y}`) || peds.has(`${x},${y}`)) continue;
                const d = (x - gx) * (x - gx) + (y - gy) * (y - gy);
                if (d < bd) { bd = d; best = { x, y }; }
              }
            }
            if (best) { gx = best.x; gy = best.y; }
          }
          next.push({
            id: b.id, type: b.type, x: gx, y: gy, lv: b.lv,
            branch: b.branch || null,
            targetMode: b.targetMode || "first",
            heroId: b.type === "hero_tile" ? (b.heroId || null) : undefined
          });
        }
      });
      this.normalSnapshot = next.filter((s) => liveIds.has(s.id));
    }

    remapVillagersToField(field) {
      const k = field.keep;
      this.villagers.forEach((v, i) => {
        if (v.role === "fisher") {
          v.x = k.x + 1.5; v.y = Math.min(field.rows - 2.2, k.y + 2.2);
          v.tx = v.x; v.ty = v.y;
          return;
        }
        const ang = (i / Math.max(1, this.villagers.length)) * Math.PI * 2 + 0.4;
        const rad = 2.0 + (i % 2) * 0.45;
        v.x = Math.max(1.5, Math.min(field.cols - 1.5, k.x + 0.5 + Math.cos(ang) * rad));
        v.y = Math.max(1.5, Math.min(field.rows - 1.5, k.y + 0.5 + Math.sin(ang) * rad));
        v.tx = Math.max(1.5, Math.min(field.cols - 1.5, k.x + 0.5 + Math.cos(ang + 0.8) * rad));
        v.ty = Math.max(1.5, Math.min(field.rows - 1.5, k.y + 0.5 + Math.sin(ang + 0.8) * rad));
      });
      this.birds.forEach((b) => {
        b.x = Math.random() * field.cols;
        b.y = 0.8 + Math.random() * (field.rows - 1.6);
      });
    }

    enterImmersive(viewW, viewH) {
      const A2 = root.CV_ADAPTIVE;
      if (!A2 || this.mode !== "home") return false;
      if (!this.immersive) {
        this.normalSnapshot = this.buildings.map((b) => ({
          id: b.id, type: b.type, x: Math.floor(b.gx), y: Math.floor(b.gy),
          lv: b.lv, branch: b.branch || null, targetMode: b.targetMode || "first",
          heroId: b.type === "hero_tile" ? (b.heroId || null) : undefined
        }));
      }
      const biome = (this.battlefield && this.battlefield.biome) || "emerald";
      const field = A2.buildBattlefield(viewW, viewH, biome);
      const oldCols = this.cols, oldRows = this.rows;
      this.immersive = true;
      this.adaptiveField = field;
      this.cols = field.cols;
      this.rows = field.rows;
      this.grid = field.grid;
      this.pedestalSpots = field.pedestalSpots;
      this.spawnLanes = field.lanes;
      this.buildPads = field.buildPads;
      this.buildings = A2.mapBuildingsToAdaptive(this.buildings, field);
      this.remapVillagersToField(field);
      // Preserve live combat wave units smoothly inside the new adaptive arena!
      if (this.phase === "wave") {
        this.units.forEach((u) => {
          if (u.type === "hero") {
            const plat = u.platformId && this.buildings.find((b) => b.id === u.platformId);
            if (plat) { u.x = plat.x; u.y = plat.y; u.homeX = plat.x; u.homeY = plat.y; }
            else { u.x = field.keep.x - 0.5; u.y = field.keep.y + 0.5; u.homeX = u.x; u.homeY = u.y; }
          } else {
            u.x = Math.max(0.6, Math.min(this.cols - 0.6, (u.x / Math.max(1, oldCols)) * this.cols));
            u.y = Math.max(0.6, Math.min(this.rows - 0.6, (u.y / Math.max(1, oldRows)) * this.rows));
            u.path = [];
          }
        });
        this.spawnQueue.forEach((sp, i) => {
          const l = field.lanes[i % field.lanes.length];
          sp.x = l.x; sp.y = l.y;
        });
      } else {
        this.spawnHeroAndGuards();
      }
      this._nextWavePlan = null;
      this._nextWaveKey = "";
      this.recomputePreviewPaths();
      this.notifyUI();
      return true;
    }

    resizeImmersive(viewW, viewH) {
      if (!this.immersive || !root.CV_ADAPTIVE || this.mode !== "home") return false;
      const dims = root.CV_ADAPTIVE.computeGridDims(viewW, viewH);
      if (dims.cols === this.cols && dims.rows === this.rows) return false;
      return this.enterImmersive(viewW, viewH);
    }

    exitImmersive() {
      if (!this.immersive) return false;
      this.syncNormalSnapshotFromLive();
      const restored = this.normalSnapshot ? this.normalSnapshot.map((s) => ({ ...s })) : this.save.buildings;
      this.immersive = false;
      this.adaptiveField = null;
      this.pedestalSpots = M.PEDESTAL_SPOTS;
      this.spawnLanes = null;
      this.buildPads = [];
      this.cols = M.COLS;
      this.rows = M.ROWS;
      this.grid = (this.battlefield && this.battlefield.grid) || M.HOME_GRID;
      this.save.buildings = restored;
      this.normalSnapshot = null;
      if (this.mode === "home") {
        const healed = this.sanitizeHomeBuildings(this.save.buildings);
        this.save.buildings = healed.buildings;
        this.buildings = healed.buildings.map((s) => this.makeBuildingEntity(s, "player"));
        this.initLivingWorld();
        if (this.phase === "wave") {
          this.units.forEach((u) => {
            u.x = Math.max(0.6, Math.min(this.cols - 0.6, u.x));
            u.y = Math.max(0.6, Math.min(this.rows - 0.6, u.y));
            u.path = [];
          });
        } else {
          this.spawnHeroAndGuards();
        }
        this._nextWavePlan = null;
        this._nextWaveKey = "";
        this.recomputePreviewPaths();
      }
      this.persist();
      this.notifyUI();
      return true;
    }

    persist() {
      if (this.mode === "home") {
        if (this.immersive && this.normalSnapshot) {
          this.syncNormalSnapshotFromLive();
          this.save.buildings = this.normalSnapshot.map((s) => ({ ...s }));
        } else {
          this.save.buildings = this.buildings.map((b) => ({
            id: b.id,
            type: b.type,
            x: Math.floor(b.gx),
            y: Math.floor(b.gy),
            lv: b.lv,
            branch: b.branch || null,
            targetMode: b.targetMode || "first",
            heroId: b.type === "hero_tile" ? (b.heroId || null) : undefined
          }));
        }
      }
      this.save.lastTs = Date.now();
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (_) {}
    }

    checkOffline() {
      const away = Math.floor((Date.now() - (this.save.lastTs || Date.now())) / 1000);
      const cps = this.baseCps(); // strictly unboosted base income (never multiplied by live events!)
      if (away >= 60 && cps > 0) {
        const resBoost = this.hasResearch("eco_tithe") ? 1.2 : 1.0;
        const keep = this.getKeep("player");
        const keepLv = keep ? keep.lv : 1;
        const mines = this.buildings.filter((b) => b.type === "mine").length;
        const cap = Math.max(180, keepLv * 260 + mines * 90);
        const raw = Math.floor(Math.min(away, 2 * 3600) * cps * 0.28 * resBoost);
        const gain = Math.min(cap, raw);
        if (gain >= 15) {
          this.save.gold += gain;
          this.addFloat(7.5, 3.6, `Welcome back! +${gain}g`, "#ffd84d", 1.35);
          if (this.cb.onToast) this.cb.onToast(`Welcome back! Mines earned +${gain} Gold!`);
        }
      }
    }

    makeBuildingEntity(spec, team) {
      const def = M.BUILDINGS[spec.type] || M.BUILDINGS.wall;
      const idx = Math.min(Math.max(0, (spec.lv || 1) - 1), def.hp.length - 1);
      const hpMult = (team === "enemy" && this.mode === "raid" && this.raidBase)
        ? (this.raidBase.hpMult || 1)
        : (team === "player" ? (1 + (this.hasResearch("eco_masonry") ? 0.22 : 0) + this.guardianBonus("buildHp") + (spec.type === "wall" || spec.type === "keep" ? this.guardianBonus("wallHp") : 0)) : 1);
      const maxHp = Math.round((def.hp[idx] + (spec.type === "keep" && team === "player" ? this.keepBonusHp() : 0)) * hpMult);
      const gx = Math.floor(Number.isFinite(spec.x) ? spec.x : 7);
      const gy = Math.floor(Number.isFinite(spec.y) ? spec.y : 4);
      return {
        id: spec.id || uid(spec.type),
        type: spec.type,
        team,
        x: gx + 0.5,
        y: gy + 0.5,
        gx,
        gy,
        lv: spec.lv || 1,
        branch: spec.branch || null,
        targetMode: spec.targetMode || "first",
        heroId: spec.type === "hero_tile" ? (spec.heroId || null) : null,
        hp: maxHp,
        maxHp,
        radius: spec.type === "keep" ? 0.58 : (spec.type === "wall" ? 0.48 : (spec.type === "hero_tile" ? 0.01 : 0.46)),
        cd: 0.4 + Math.random() * 0.4,
        mineCd: 3.2 + Math.random() * 1.4,
        spawnCd: 2.5,
        recoil: 0,
        hitFlash: 0,
        angle: 0,
        bob: Math.random() * Math.PI * 2
      };
    }

    makeUnit(type, team, x, y, extra = {}) {
      const isHero = type === "hero" && team === "player";
      const hDef = isHero ? this.heroDef(extra.heroId || this.save.activeHeroId) : null;
      const hSkill = isHero ? this.heroSkillDef(hDef.id) : null;
      const isEnemyDef = !!M.ENEMIES[type];
      const def = isHero ? hDef : (isEnemyDef && team === "enemy" ? M.ENEMIES[type] : (M.UNITS[type] || M.ENEMIES[type]));
      const lv = isHero ? this.heroLevel(hDef.id) : (team === "player" ? (this.save.unitLvs[type] || 1) : 1);
      const lvScale = 1 + (lv - 1) * 0.24;
      const chalHp = (team === "enemy" && this.mode === "home" && this.save.gameMode === "challenge") ? 1.35 : 1;
      const waveScale = team === "enemy" && this.mode === "home" ? (1 + (this.save.wave - 1) * 0.16) * chalHp : 1;
      const isElite = !!extra.elite && team === "enemy";
      const wp = isHero ? this.currentWeapon() : null;
      const sk = isHero ? this.currentSkin() : null;
      const platLv = extra.platformLv || 1;
      const platDef = M.BUILDINGS.hero_tile;
      const platHpBonus = isHero && extra.platformId ? (platDef.heroHpBonus[Math.min(platLv - 1, 2)] || 0) : 0;
      const platDmgBonus = isHero && extra.platformId ? (platDef.heroDmgBonus[Math.min(platLv - 1, 2)] || 0) : 0;
      const skHp = (hSkill && hSkill.hpMult) || 1;
      const skDmg = (hSkill && hSkill.dmgMult) || 1;
      const skRange = (hSkill && hSkill.rangeAdd) || 0;
      const maxHp = Math.round(def.hp * lvScale * waveScale * (isElite ? 1.9 : 1) * (1 + platHpBonus) * skHp);
      const heroBonus = isHero ? (1 + this.guardianBonus("heroDmg") + platDmgBonus) * skDmg : 1;
      const dmg = Math.round((def.dmg * lvScale + (wp ? wp.dmg : 0)) * waveScale * (isElite ? 1.42 : 1) * (team === "player" ? this.dmgMult() * heroBonus : 1));
      const rate = (def.rate || 0.9) / (team === "player" ? this.spdMult() : 1);
      const spdBonus = team === "player" ? (1 + this.guardianBonus("unitSpeed")) : 1;
      const bfSlow = (team === "enemy" && this.mode === "home" && this.battlefield && this.battlefield.id === "frozen") ? 0.85 : 1.0;
      return {
        id: uid(type),
        type,
        heroId: isHero ? hDef.id : null,
        skillId: hSkill ? hSkill.id : null,
        auraColor: hSkill ? hSkill.color : null,
        weaponTier: isHero ? (this.save.weaponTier || 0) : 0,
        attackKind: isHero ? hDef.attackKind : null,
        team,
        x, y,
        vx: 0, vy: 0,
        hp: maxHp,
        maxHp,
        dmg,
        range: def.range + (wp ? wp.range : 0) + skRange + (team === "player" && type === "archer" ? this.guardianBonus("archerRange") : 0),
        rate,
        atkRate: rate,
        atkCd: 0.2,
        speed: def.speed * spdBonus * bfSlow,
        gold: Math.round((def.gold || 0) * (isElite ? 2.2 : 1)),
        color: isHero && sk && sk.id !== "royal" ? sk.body : def.color,
        accent: wp ? wp.color : def.accent,
        capeColor: sk ? sk.cape : "#e63946",
        radius: (def.radius || 0.3) * (isElite ? 1.15 : 1),
        siege: (def.siege || 1) + ((hSkill && hSkill.siegeAdd) || 0),
        splash: def.splash || 0,
        flying: !!def.flying,
        summoner: !!def.summoner,
        healer: !!def.healer,
        shield: !!def.shield,
        armor: def.armor || 0,
        resist: def.resist || null,
        summonCd: 4.5,
        healCd: 2.2,
        bossSlamCd: 5.5,
        exposedTimer: 0,
        isBoss: !!def.isBoss,
        bossKind: def.bossKind || null,
        bossPhase: 1,
        isElite,
        slowTimer: 0,
        stunTimer: 0,
        burnTimer: 0,
        state: F.STATES.IDLE,
        stateTime: 0,
        facing: team === "player" ? 1 : -1,
        lunge: 0,
        hitFlash: 0,
        path: [],
        pathCd: 0,
        patrolX: extra.patrolX,
        patrolY: extra.patrolY,
        homeX: extra.homeX,
        homeY: extra.homeY,
        guardRadius: extra.guardRadius || 0,
        platformId: extra.platformId || null,
        isPrimaryHero: !!extra.isPrimaryHero,
        skillCd: 0,
        sourceId: extra.sourceId || null,
        phase: Math.random() * Math.PI * 2
      };
    }

    sanitizeHomeBuildings(rawList) {
      const list = Array.isArray(rawList) ? rawList : [];
      const occupied = new Set();
      const isPedestal = (x, y) => !!(M.PEDESTAL_SPOTS && M.PEDESTAL_SPOTS.some((sp) => sp.x === x && sp.y === y));
      const validGrass = (x, y) => (
        x >= 0 && y >= 0 && x < this.cols && y < this.rows &&
        this.getTile(x, y) === "G" &&
        !isPedestal(x, y) &&
        !occupied.has(`${x},${y}`)
      );
      const nearestFree = (fx, fy, allowRoad = false) => {
        let best = null;
        let bestD = Infinity;
        for (let y = 0; y < this.rows; y++) {
          for (let x = 0; x < this.cols; x++) {
            const ch = this.getTile(x, y);
            const okTile = allowRoad ? (ch === "G" || ch === "R") : (ch === "G");
            if (!okTile || isPedestal(x, y) || occupied.has(`${x},${y}`)) continue;
            const d = (x - fx) * (x - fx) + (y - fy) * (y - fy) + (Math.abs(x - 7) + Math.abs(y - 4)) * 0.001;
            if (d < bestD) { bestD = d; best = { x, y }; }
          }
        }
        return best;
      };

      let repaired = false;
      const result = [];

      // 1. Anchor the Keep cleanly at home center (7, 4)
      const keepSpec = list.find((s) => s && s.type === "keep");
      if (!keepSpec || keepSpec.x !== 7 || keepSpec.y !== 4) repaired = true;
      result.push({
        id: (keepSpec && keepSpec.id) || "keep_0",
        type: "keep",
        x: 7,
        y: 4,
        lv: (keepSpec && keepSpec.lv) || 1
      });
      occupied.add("7,4");

      // 2. Restore every other building (highest level first gets priority near its spot)
      const usedHeroes = new Set();
      const others = list
        .filter((s) => s && s.type !== "keep" && M.BUILDINGS[s.type])
        .slice()
        .sort((a, b) => (b.lv || 1) - (a.lv || 1));

      for (const s of others) {
        const rawX = Number.isFinite(s.x) ? s.x : 7;
        const rawY = Number.isFinite(s.y) ? s.y : 4;
        if (!Number.isInteger(rawX) || !Number.isInteger(rawY)) repaired = true;
        let gx = Math.floor(rawX);
        let gy = Math.floor(rawY);
        if (!validGrass(gx, gy)) {
          const spot = nearestFree(gx, gy, false) || nearestFree(gx, gy, true);
          if (!spot) { repaired = true; continue; }
          gx = spot.x;
          gy = spot.y;
          repaired = true;
        }
        occupied.add(`${gx},${gy}`);
        let heroId = null;
        if (s.type === "hero_tile" && s.heroId && this.save.unlockedHeroes.includes(s.heroId) && !usedHeroes.has(s.heroId)) {
          heroId = s.heroId;
          usedHeroes.add(heroId);
        }
        result.push({
          id: s.id || uid(s.type),
          type: s.type,
          x: gx,
          y: gy,
          lv: Math.max(1, Math.min(M.BUILDINGS[s.type].maxLv, Math.floor(s.lv || 1))),
          branch: s.branch || null,
          targetMode: s.targetMode || "first",
          heroId
        });
      }

      return { buildings: result, repaired };
    }

    initHome() {
      this.mode = "home";
      this.phase = "build";
      this.battlefield = (M.BATTLEFIELDS && M.BATTLEFIELDS.find((bf) => bf.id === this.save.battlefieldId)) || (M.BATTLEFIELDS && M.BATTLEFIELDS[0]) || { id: "emerald", name: "Emerald Forest", biome: "emerald", grid: M.HOME_GRID };
      this.grid = this.battlefield.grid || M.HOME_GRID;
      const healed = this.sanitizeHomeBuildings(this.save.buildings);
      this.save.buildings = healed.buildings;
      this.buildings = healed.buildings.map((s) => this.makeBuildingEntity(s, "player"));
      if (healed.repaired) {
        this.persist();
        this.repairedOnLoad = true;
      }
      this.units = [];
      this.projectiles = [];
      this.coins = [];
      this.particles = [];
      this.floats = [];
      this.spawnQueue = [];
      this.heroInput.moveTo = null;
      this.spawnHeroAndGuards();
      this.recomputePreviewPaths();
      this.notifyUI();
    }

    spawnHeroAndGuards() {
      this.units = this.units.filter((u) => u.team === "enemy");
      const plats = this.buildings.filter((b) => b.type === "hero_tile" && b.hp > 0);
      let spawnedPrimary = false;
      const platDef = M.BUILDINGS.hero_tile;
      // Spawn every stationed Hero directly on their circular stone platform!
      plats.forEach((pl) => {
        if (!pl.heroId || !this.save.unlockedHeroes.includes(pl.heroId)) return;
        const hSkill = this.heroSkillDef(pl.heroId);
        const gr = (platDef.guardRadius[Math.min(pl.lv - 1, 2)] || 3.2) + ((hSkill && hSkill.rangeAdd) || 0);
        const isPrimary = !spawnedPrimary && (pl.heroId === this.save.activeHeroId || plats.length === 1);
        if (isPrimary) spawnedPrimary = true;
        this.units.push(this.makeUnit("hero", "player", pl.x, pl.y, {
          heroId: pl.heroId,
          homeX: pl.x,
          homeY: pl.y,
          guardRadius: gr,
          platformId: pl.id,
          platformLv: pl.lv,
          isPrimaryHero: isPrimary
        }));
      });
      // If active hero wasn't stationed on a platform yet, spawn at Keep gate as fallback so player is never hero-less
      if (!spawnedPrimary) {
        const keep = this.getKeep("player");
        const hx = keep ? keep.x : 7.5;
        const hy = keep ? keep.y + 1.0 : 5.5;
        this.units.push(this.makeUnit("hero", "player", hx, hy, { heroId: this.save.activeHeroId, homeX: hx, homeY: hy, guardRadius: 3.8, isPrimaryHero: true }));
      }
      this.buildings.filter((b) => b.type === "barracks" && b.hp > 0).forEach((b) => {
        const def = M.BUILDINGS.barracks;
        const n = def.squadSize[Math.min(b.lv - 1, dLenSafe(def.squadSize) - 1)];
        for (let i = 0; i < n; i++) {
          const ang = (i / Math.max(1, n)) * Math.PI * 2;
          const px = b.x + Math.cos(ang) * 0.72;
          const py = b.y + Math.sin(ang) * 0.72;
          this.units.push(this.makeUnit("knight", "player", px, py, { patrolX: px, patrolY: py, sourceId: b.id }));
        }
      });
      function dLenSafe(arr) { return arr.length; }
    }

    getKeep(team) {
      return this.buildings.find((b) => b.team === team && b.type === "keep" && b.hp > 0) || null;
    }

    getTile(gx, gy) {
      if (gx < 0 || gy < 0 || gx >= this.cols || gy >= this.rows) return this.immersive ? "T" : "W";
      return this.grid[gy][gx];
    }

    getBuildingAt(gx, gy) {
      return this.buildings.find((b) => b.hp > 0 && b.gx === gx && b.gy === gy) || null;
    }

    isInsideOrganicIsland(gx, gy) {
      if (this.immersive) return gx >= 0 && gy >= 0 && gx < this.cols && gy < this.rows;
      const nx = ((gx + 0.5) - this.cols / 2) / ((this.cols - 1.9) * 0.5);
      const ny = ((gy + 0.5) - this.rows / 2) / ((this.rows - 1.65) * 0.5);
      return Math.pow(Math.abs(nx), 2.5) + Math.pow(Math.abs(ny), 2.4) <= 1.03;
    }

    canBuildAt(gx, gy) {
      const ch = this.getTile(gx, gy);
      if (ch !== "G") return false;
      const peds = this.activePedestalSpots();
      if (this.mode === "home" && peds.some((sp) => sp.x === gx && sp.y === gy)) return false;
      return !this.getBuildingAt(gx, gy);
    }

    costFnFor(team) {
      return (x, y) => {
        const ch = this.getTile(x, y);
        if (ch === "W" || ch === "T") return Infinity;
        const b = this.getBuildingAt(x, y);
        if (b && b.team !== team && b.type !== "hero_tile") {
          if (b.type === "wall") return 9.5; // enemies prefer routing around walls!
          return 2.6;
        }
        return ch === "R" ? 0.7 : 1.0;
      };
    }

    recomputePreviewPaths() {
      this.previewPaths = [];
      if (this.mode !== "home") return;
      const keep = this.getKeep("player");
      if (!keep) return;
      const wave = M.makeWave(this.save.wave, this.save.gameMode || "campaign", this.spawnLanes);
      const cf = this.costFnFor("enemy");
      wave.activeLanes.forEach((l) => {
        const path = P.findPath(this.cols, this.rows, l.x, l.y, keep.gx, keep.gy, cf, true);
        this.previewPaths.push([{ x: l.x, y: l.y }, ...path.map((pt) => ({ x: pt.x + 0.5, y: pt.y + 0.5 }))]);
      });
    }

    // ====== PLAYER ACTIONS ======
    buildOnTile(gx, gy, type) {
      if (this.mode !== "home" || !this.canBuildAt(gx, gy)) return false;
      const def = M.BUILDINGS[type];
      if (!def || this.save.gold < def.cost) return false;
      if (type === "hero_tile") {
        const curPlats = this.buildings.filter((b) => b.type === "hero_tile").length;
        if (curPlats >= this.maxHeroPlatforms()) {
          if (this.cb.onToast) this.cb.onToast(`Upgrade Keep to unlock more Hero Platforms (${curPlats}/${this.maxHeroPlatforms()})!`);
          return false;
        }
      }
      this.save.gold -= def.cost;
      const b = this.makeBuildingEntity({ type, x: gx, y: gy, lv: 1, heroId: null }, "player");
      if (type === "hero_tile") {
        // Auto-assign an unlocked unassigned hero if one is free
        const assigned = new Set(this.buildings.filter((x) => x.type === "hero_tile" && x.heroId).map((x) => x.heroId));
        const freeHero = this.save.unlockedHeroes.find((hid) => !assigned.has(hid));
        if (freeHero) b.heroId = freeHero;
      }
      this.buildings.push(b);
      if (type === "barracks") {
        const px = b.x, py = Math.min(8.5, b.y + 0.85);
        this.units.push(this.makeUnit("knight", "player", px, py, { patrolX: px, patrolY: py, sourceId: b.id }));
      }
      if (type === "hero_tile") {
        this.spawnHeroAndGuards();
        A.platformPlace();
        this.addFloat(b.x, b.y - 0.55, b.heroId ? `${this.heroDef(b.heroId).name.split(" ")[0]} Ready!` : "Platform Built!", "#7ef2ff", 1.05);
      } else {
        A.build();
        this.addFloat(b.x, b.y - 0.5, `${def.ico} Built!`, "#ffffff", 1.0);
      }
      this.spawnDust(b.x, b.y, 14, type === "hero_tile" ? "#7dd3fc" : "#f2e2b6");
      this.shake = Math.max(this.shake, 0.25);
      this.recomputePreviewPaths();
      this.persist();
      this.notifyUI();
      return true;
    }

    upgradeBuilding(id) {
      if (this.mode !== "home") return false;
      const b = this.buildings.find((x) => x.id === id && x.hp > 0);
      if (!b) return false;
      const def = M.BUILDINGS[b.type];
      if (b.lv >= def.maxLv) return false;
      const cost = def.upCost[b.lv];
      if (this.save.gold < cost) return false;
      this.save.gold -= cost;
      b.lv += 1;
      const idx = Math.min(b.lv - 1, def.hp.length - 1);
      b.maxHp = def.hp[idx] + (b.type === "keep" ? this.keepBonusHp() : 0);
      b.hp = b.maxHp;
      if (b.type === "hero_tile") this.spawnHeroAndGuards();
      this.spawnDust(b.x, b.y, 18, "#ffd84d");
      this.addFloat(b.x, b.y - 0.65, `LV.${b.lv}!`, "#ffe678", 1.25);
      A.upgrade();
      this.shake = Math.max(this.shake, 0.35);
      this.persist();
      this.notifyUI();
      return true;
    }

    sellBuilding(id) {
      if (this.mode !== "home") return false;
      const idx = this.buildings.findIndex((x) => x.id === id && x.type !== "keep");
      if (idx < 0) return false;
      const b = this.buildings[idx];
      const refund = Math.round(M.BUILDINGS[b.type].cost * 0.6 * b.lv);
      this.save.gold += refund;
      this.buildings.splice(idx, 1);
      if (b.type === "hero_tile") this.spawnHeroAndGuards();
      else this.units = this.units.filter((u) => u.sourceId !== b.id);
      this.spawnDust(b.x, b.y, 12, "#ffe08a");
      this.addFloat(b.x, b.y - 0.4, `+${refund}g`, "#ffd84d", 1.1);
      A.sell();
      this.recomputePreviewPaths();
      this.persist();
      this.notifyUI();
      return true;
    }

    moveBuilding(id, gx, gy) {
      if (this.mode !== "home" || this.phase !== "build") return false;
      const b = this.buildings.find((x) => x.id === id && x.type !== "keep" && x.hp > 0);
      if (!b || !this.canBuildAt(gx, gy)) return false;
      b.gx = Math.floor(gx);
      b.gy = Math.floor(gy);
      b.x = b.gx + 0.5;
      b.y = b.gy + 0.5;
      if (b.type === "hero_tile") {
        this.spawnHeroAndGuards();
        A.platformPlace();
        this.addFloat(b.x, b.y - 0.55, "Repositioned!", "#7ef2ff", 1.0);
      } else {
        A.build();
        this.addFloat(b.x, b.y - 0.5, "Moved!", "#ffffff", 0.95);
      }
      this.spawnDust(b.x, b.y, 12, b.type === "hero_tile" ? "#7dd3fc" : "#fff1c2");
      this.recomputePreviewPaths();
      this.persist();
      this.notifyUI();
      return true;
    }

    assignHeroToPlatform(platId, heroId) {
      if (this.mode !== "home") return false;
      const pl = this.buildings.find((b) => b.id === platId && b.type === "hero_tile" && b.hp > 0);
      if (!pl || (heroId && !this.save.unlockedHeroes.includes(heroId))) return false;
      // If hero was stationed on another platform, cleanly swap them!
      if (heroId) {
        const other = this.buildings.find((b) => b.type === "hero_tile" && b.id !== platId && b.heroId === heroId);
        if (other) other.heroId = pl.heroId || null;
      }
      pl.heroId = heroId || null;
      this.spawnHeroAndGuards();
      const bLabel = this.platformLabel(pl);
      this.spawnDust(pl.x, pl.y, 16, "#fde047");
      this.addFloat(pl.x, pl.y - 0.6, heroId ? `${this.heroDef(heroId).name.split(" ")[0]} → ${bLabel}!` : "Cleared", "#fef08a", 1.05);
      if (this.cb.onToast) this.cb.onToast(heroId ? `${this.heroDef(heroId).name} stationed on ${bLabel}` : `${bLabel} cleared`);
      A.heroAssign();
      this.persist();
      this.notifyUI();
      return true;
    }

    buyHeroSkill(heroId, skillId) {
      const list = L && L.HERO_SKILLS && L.HERO_SKILLS[heroId];
      const sk = list && list.find((s) => s.id === skillId);
      if (!sk || !this.save.unlockedHeroes.includes(heroId)) return false;
      if (this.save.heroSkills[heroId] === skillId || this.save.gold < sk.cost) return false;
      this.save.gold -= sk.cost;
      this.save.heroSkills[heroId] = skillId;
      if (this.mode === "home") this.spawnHeroAndGuards();
      A.evolve();
      this.persist();
      this.notifyUI();
      return sk;
    }

    claimHeroQuest(heroId) {
      const q = L && L.HERO_QUESTS && L.HERO_QUESTS[heroId];
      if (!q || this.save.heroQuestsClaimed[q.id]) return false;
      const st = (this.save.heroStats && this.save.heroStats[heroId]) || {};
      const prog = heroId === "commander" || heroId === "phoenix" ? (st.waves || 0) : (heroId === "titan" ? (st.raids || 0) : (heroId === "dragonlord" ? (st.bosses || 0) : (st.kills || 0)));
      if (prog < q.target) return false;
      this.save.heroQuestsClaimed[q.id] = true;
      this.save.gold += q.gold;
      this.save.gems += q.gems;
      A.win();
      this.persist();
      this.notifyUI();
      return q;
    }

    claimWorldTreasure(trId) {
      const tr = L && L.WORLD_TREASURES && L.WORLD_TREASURES.find((t) => t.id === trId);
      if (!tr || (this.save.worldTreasures && this.save.worldTreasures[trId])) return null;
      if (!this.save.worldTreasures) this.save.worldTreasures = {};
      this.save.worldTreasures[trId] = true;
      this.save.gold += tr.gold;
      this.save.gems += tr.gems;
      A.treasure();
      this.persist();
      this.notifyUI();
      return tr;
    }

    chooseBranch(id, branchId) {
      if (this.mode !== "home") return false;
      const b = this.buildings.find((x) => x.id === id && x.hp > 0);
      if (!b || b.lv < 3 || b.branch) return false;
      const list = L && L.TOWER_BRANCHES && L.TOWER_BRANCHES[b.type];
      const spec = list && list.find((br) => br.id === branchId);
      if (!spec || this.save.gold < spec.cost) return false;
      this.save.gold -= spec.cost;
      b.branch = spec.id;
      this.spawnDust(b.x, b.y, 20, "#fde047");
      this.addFloat(b.x, b.y - 0.7, spec.name.split(" ")[0].toUpperCase() + "!", "#ffe678", 1.2);
      A.upgrade();
      this.shake = Math.max(this.shake, 0.35);
      this.persist();
      this.notifyUI();
      return true;
    }

    buyResearch(resId) {
      const def = L && L.RESEARCH && L.RESEARCH.find((r) => r.id === resId);
      if (!def || this.hasResearch(resId)) return false;
      if (def.req && !this.hasResearch(def.req)) return false;
      if (this.save.gold < def.cost) return false;
      this.save.gold -= def.cost;
      this.save.research[resId] = true;
      A.win();
      // Refresh player building HP immediately if masonry unlocked
      if (resId === "eco_masonry") {
        this.buildings.forEach((b) => {
          if (b.team === "player") {
            const gain = Math.round(b.maxHp * 0.22);
            b.maxHp += gain; b.hp += gain;
          }
        });
      }
      this.persist();
      this.notifyUI();
      return true;
    }

    evolveGuardian(gid) {
      const cur = this.guardianEvo(gid);
      if (cur >= 3) return false;
      const needVault = cur === 1 ? 2 : 3;
      const matches = [];
      this.save.vault.forEach((id, i) => { if (id === gid) matches.push(i); });
      if (matches.length < needVault) return false;
      matches.slice(0, needVault).sort((a, b) => b - a).forEach((idx) => this.save.vault.splice(idx, 1));
      this.save.guardianEvos[gid] = cur + 1;
      this.save.stats.evolutions = (this.save.stats.evolutions || 0) + 1;
      A.win();
      this.persist();
      this.notifyUI();
      return cur + 1;
    }

    startExpedition(vaultIdx) {
      if (vaultIdx < 0 || vaultIdx >= this.save.vault.length) return false;
      if (this.save.expeditions.length >= 2) return false;
      const gid = this.save.vault.splice(vaultIdx, 1)[0];
      const g = this.guardianDef(gid);
      const rarIdx = ["common", "rare", "epic", "crystal", "mythic", "prismatic"].indexOf(g ? g.rar : "common");
      const durMs = 45000 + rarIdx * 15000;
      const exp = {
        id: uid("exp"),
        gid,
        endAt: Date.now() + durMs,
        rewardGold: 120 + rarIdx * 140,
        rewardGems: 8 + rarIdx * 6
      };
      this.save.expeditions.push(exp);
      A.tap();
      this.persist();
      this.notifyUI();
      return exp;
    }

    claimExpedition(expId) {
      const idx = this.save.expeditions.findIndex((e) => e.id === expId);
      if (idx < 0) return null;
      const exp = this.save.expeditions[idx];
      if (Date.now() < exp.endAt) return null;
      this.save.expeditions.splice(idx, 1);
      this.save.vault.push(exp.gid);
      this.save.gold += exp.rewardGold;
      this.save.gems += exp.rewardGems;
      this.save.dropStock = (this.save.dropStock || 0) + 1;
      A.win();
      this.persist();
      this.notifyUI();
      return exp;
    }

    setGameMode(modeId) {
      if (!L || !L.GAME_MODES.some((m) => m.id === modeId)) return false;
      this.save.gameMode = modeId;
      this.recomputePreviewPaths();
      this.persist();
      this.notifyUI();
      return true;
    }

    applySettings(partial) {
      this.save.settings = { ...defaultSettings(), ...this.save.settings, ...(partial || {}) };
      A.setVolumes(this.save.settings);
      A.setMuted(!!this.save.settings.muted);
      this.persist();
      this.notifyUI();
    }

    advanceTutorial(nextStep) {
      if ((this.save.tutorialStep || 0) < nextStep) {
        this.save.tutorialStep = Math.min(4, nextStep);
        this.persist();
        this.notifyUI();
      }
    }

    exportSaveJSON() {
      this.persist();
      return JSON.stringify(this.save, null, 2);
    }

    importSaveJSON(text) {
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.buildings)) return false;
        localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
        this.save = loadSave();
        this.initHome();
        return true;
      } catch (_) { return false; }
    }

    unlockHero(heroId, useGems = false) {
      const def = M.HEROES.find((h) => h.id === heroId);
      if (!def || this.save.unlockedHeroes.includes(heroId)) return false;
      if (useGems) {
        if (!def.costGems || this.save.gems < def.costGems) return false;
        this.save.gems -= def.costGems;
      } else if (def.unlockType === "trophy") {
        if ((this.save.trophies || 0) < def.cost) return false;
      } else {
        if (this.save.gold < def.cost) return false;
        this.save.gold -= def.cost;
      }
      this.save.unlockedHeroes.push(heroId);
      this.save.heroLvs[heroId] = 1;
      this.save.stats.heroesUnlocked = (this.save.stats.heroesUnlocked || 0) + 1;
      this.selectHero(heroId);
      A.win();
      return true;
    }

    selectHero(heroId) {
      if (!this.save.unlockedHeroes.includes(heroId)) return false;
      this.save.activeHeroId = heroId;
      this.save.heroLv = this.heroLevel(heroId);
      if (this.mode === "home") this.spawnHeroAndGuards();
      A.upgrade();
      this.persist();
      this.notifyUI();
      return true;
    }

    getActiveBoss() {
      return this.units.find((u) => u.team === "enemy" && u.isBoss && u.hp > 0) || null;
    }

    claimQuest(qid) {
      const q = M.QUESTS.find((x) => x.id === qid);
      if (!q || this.save.claimedQuests[qid]) return null;
      if ((this.save.stats[q.stat] || 0) < q.target) return null;
      this.save.claimedQuests[qid] = true;
      this.save.gold += q.gold;
      this.save.gems += q.gems;
      this.save.dropStock = (this.save.dropStock || 0) + 1;
      A.win();
      this.persist();
      this.notifyUI();
      return q;
    }

    upgradeHero() {
      const id = this.save.activeHeroId || "commander";
      const curLv = this.heroLevel(id);
      const cost = Math.round(70 * Math.pow(1.42, curLv - 1));
      if (curLv >= 15 || this.save.gold < cost) return false;
      this.save.gold -= cost;
      this.save.heroLvs[id] = curLv + 1;
      this.save.heroLv = curLv + 1;
      const h = this.units.find((u) => u.type === "hero" && u.team === "player");
      if (h) {
        const def = this.currentHeroDef();
        const wp = this.currentWeapon();
        const sc = 1 + (curLv) * 0.24;
        h.maxHp = Math.round(def.hp * sc); h.hp = h.maxHp;
        h.dmg = Math.round((def.dmg * sc + wp.dmg) * this.dmgMult());
        h.range = def.range + wp.range;
        this.spawnDust(h.x, h.y, 20, "#ffd84d");
        this.addFloat(h.x, h.y - 0.6, `${def.name} LV.${curLv + 1}!`, "#ffe678", 1.3);
      }
      A.upgrade();
      this.persist();
      this.notifyUI();
      return true;
    }

    upgradeUnitType(type) {
      const cur = this.save.unitLvs[type] || 1;
      const cost = Math.round(65 * Math.pow(1.48, cur - 1));
      if (cur >= 6 || this.save.gold < cost) return false;
      this.save.gold -= cost;
      this.save.unitLvs[type] = cur + 1;
      A.upgrade();
      this.persist();
      this.notifyUI();
      return true;
    }

    upgradeWeapon() {
      const cur = this.save.weaponTier || 0;
      const next = M.WEAPONS[cur + 1];
      if (!next || this.save.gold < next.cost) return false;
      this.save.gold -= next.cost;
      this.save.weaponTier = cur + 1;
      const h = this.units.find((u) => u.type === "hero" && u.team === "player");
      if (h) {
        const def = this.currentHeroDef();
        const sc = 1 + (this.heroLevel() - 1) * 0.24;
        h.dmg = Math.round((def.dmg * sc + next.dmg) * this.dmgMult());
        h.range = def.range + next.range;
        h.accent = next.color;
        this.spawnDust(h.x, h.y, 22, next.color);
        this.addFloat(h.x, h.y - 0.7, `${next.ico} ${next.name}!`, next.color, 1.25);
      }
      A.upgrade();
      this.persist();
      this.notifyUI();
      return true;
    }

    buyOrEquipSkin(skinId) {
      const sk = M.SKINS.find((x) => x.id === skinId);
      if (!sk) return false;
      if (!this.save.ownedSkins.includes(skinId)) {
        if (this.save.gems < sk.costGems) return false;
        this.save.gems -= sk.costGems;
        this.save.ownedSkins.push(skinId);
      }
      this.save.skinId = skinId;
      const h = this.units.find((u) => u.type === "hero" && u.team === "player");
      if (h) { h.color = sk.body; h.capeColor = sk.cape; this.spawnDust(h.x, h.y, 18, sk.cape); }
      A.upgrade();
      this.persist();
      this.notifyUI();
      return true;
    }

    // ====== GUARDIAN PEDESTAL VAULT (BRAINROT ROYALE COLLECT & STEAL!) ======
    addGuardian(gid) {
      if (!this.guardianDef(gid)) return false;
      const empty = this.save.pedestals.findIndex((x) => !x);
      if (empty >= 0) this.save.pedestals[empty] = gid;
      else this.save.vault.push(gid);
      this.persist();
      this.notifyUI();
      return true;
    }

    equipGuardianToSlot(vaultIdx, slotIdx) {
      if (vaultIdx < 0 || vaultIdx >= this.save.vault.length) return false;
      if (slotIdx < 0 || slotIdx >= this.save.pedestals.length) return false;
      const incoming = this.save.vault[vaultIdx];
      const existing = this.save.pedestals[slotIdx];
      this.save.pedestals[slotIdx] = incoming;
      if (existing) this.save.vault[vaultIdx] = existing;
      else this.save.vault.splice(vaultIdx, 1);
      A.upgrade();
      this.persist();
      this.notifyUI();
      return true;
    }

    sellVaultGuardian(vaultIdx) {
      if (vaultIdx < 0 || vaultIdx >= this.save.vault.length) return false;
      const gid = this.save.vault.splice(vaultIdx, 1)[0];
      const g = this.guardianDef(gid);
      const val = g ? (M.RARITIES[g.rar]?.sell || 35) : 35;
      this.save.gold += val;
      A.sell();
      this.persist();
      this.notifyUI();
      return val;
    }

    // 3-of-a-kind Merge into next Rarity Tier!
    fuseGuardians() {
      const order = ["common", "rare", "epic", "crystal", "mythic", "prismatic"];
      for (let i = 0; i < order.length - 1; i++) {
        const rar = order[i];
        const indices = [];
        this.save.vault.forEach((gid, idx) => { const g = this.guardianDef(gid); if (g && g.rar === rar) indices.push(idx); });
        if (indices.length >= 3) {
          // Remove highest indices first so indexes stay valid
          indices.slice(0, 3).sort((a, b) => b - a).forEach((idx) => this.save.vault.splice(idx, 1));
          const nextRar = order[i + 1];
          const pool = M.GUARDIANS.filter((g) => g.rar === nextRar);
          const reward = pool[Math.floor(Math.random() * pool.length)];
          this.addGuardian(reward.id);
          A.win();
          return reward;
        }
      }
      return null;
    }

    rollDrop(minRar = null) {
      const order = ["common", "rare", "epic", "crystal", "mythic", "prismatic"];
      const minIdx = minRar ? Math.max(0, order.indexOf(minRar)) : 0;
      const lucky = this.currentEvent().id === "luck_surge";
      const pool = order.slice(minIdx).map((r) => {
        const baseW = M.RARITIES[r].weight;
        const boost = lucky && order.indexOf(r) >= 3 ? 2.6 : 1;
        return { r, w: baseW * boost };
      });
      const total = pool.reduce((a, b) => a + b.w, 0);
      let roll = Math.random() * total;
      let pickedRar = pool[0].r;
      for (const p of pool) { roll -= p.w; if (roll <= 0) { pickedRar = p.r; break; } }
      const gPool = M.GUARDIANS.filter((g) => g.rar === pickedRar);
      const guardian = gPool[Math.floor(Math.random() * gPool.length)];
      const goldTable = [45, 85, 150, 240, 380, 600];
      const gold = goldTable[Math.max(0, order.indexOf(pickedRar))] || 45;
      const gems = order.indexOf(pickedRar) >= 3 ? 10 : (Math.random() < 0.4 ? 4 : 0);
      return { rar: M.RARITIES[pickedRar] || M.RARITIES.common, rarId: pickedRar, guardian, gold, gems };
    }

    claimTrophy(trId) {
      const tr = M.TROPHY_ROAD.find((x) => x.id === trId);
      if (!tr || this.save.claimedTR[trId] || (this.save.trophies || 0) < tr.trophies) return null;
      this.save.claimedTR[trId] = true;
      if (tr.gold) this.save.gold += tr.gold;
      if (tr.gems) this.save.gems += tr.gems;
      if (tr.guardian) this.addGuardian(tr.guardian);
      if (tr.drop) this.save.dropStock += 1;
      A.win();
      this.persist();
      this.notifyUI();
      return tr;
    }

    peekNextWave() {
      const mode = this.save.gameMode || "campaign";
      const key = `${this.save.wave}_${mode}_${this.battlefield ? this.battlefield.id : "emerald"}_${this.immersive ? `${this.cols}x${this.rows}` : "norm"}`;
      if (!this._nextWavePlan || this._nextWaveKey !== key) {
        this._nextWavePlan = M.makeWave(this.save.wave, mode, this.spawnLanes);
        this._nextWaveKey = key;
      }
      return this._nextWavePlan;
    }

    startWave() {
      if (this.mode !== "home" || this.phase === "wave") return;
      this.paused = false;
      this.phase = "wave";
      this.waveTimer = 0;
      const w = this.peekNextWave();
      this._nextWavePlan = null;
      this._nextWaveKey = "";
      this.waveTheme = w.theme || "Skirmishers";
      this.spawnQueue = w.spawns.map((s) => ({ ...s }));
      this.telegraphs = [];
      this.fxArcs = [];
      A.horn();
      this.shake = 0.4;
      this.advanceTutorial(2);
      if (this.cb.onToast) this.cb.onToast(`WAVE ${this.save.wave} — ${this.waveTheme.toUpperCase()}!`);
      this.notifyUI();
    }

    logBattleEvent(txt) {
      if (this.mode !== "raid") return;
      this.battleEvents.push({ t: Math.round(90 - this.raidTimer), txt });
      if (this.battleEvents.length > 24) this.battleEvents.shift();
    }

    setRallyPoint(x, y) {
      if (this.mode !== "raid" || this.phase !== "raid_active") return false;
      this.raidRally = { x, y, life: 8.5 };
      this.spawnDust(x, y, 10, "#fde047");
      this.addFloat(x, y - 0.4, "RALLY!", "#fde047", 1.05);
      A.tap();
      this.logBattleEvent("Rally Flare launched");
      return true;
    }

    triggerHeroDash(heroUnitId = null) {
      const h = heroUnitId
        ? this.units.find((u) => u.id === heroUnitId && u.team === "player" && u.type === "hero" && u.hp > 0)
        : (this.units.find((u) => u.team === "player" && u.type === "hero" && u.hp > 0 && u.isPrimaryHero) || this.units.find((u) => u.team === "player" && u.type === "hero" && u.hp > 0));
      if (!h) return false;
      const useGlobal = !heroUnitId || h.isPrimaryHero;
      if (useGlobal ? this.dashCd > 0 : (h.skillCd || 0) > 0) return false;
      const hd = this.heroDef(h.heroId || this.save.activeHeroId);
      const sk = this.heroSkillDef(hd.id);
      const baseCd = hd.id === "dragonlord" ? 7.0 : (hd.id === "phoenix" ? 6.0 : 4.2);
      const cdVal = baseCd * this.spellCdMult() * ((sk && sk.cdMult) || 1);
      if (useGlobal) this.dashCd = cdVal;
      h.skillCd = cdVal;
      this.shake = Math.max(this.shake, 0.65);
      this.hitstop = 0.045;
      const arcMult = this.hasResearch("arc_prism") ? 1.28 : 1.0;

      // Interrupt any boss currently charging a telegraph within range!
      const tryInterrupt = (rng) => {
        for (let i = this.telegraphs.length - 1; i >= 0; i--) {
          const tg = this.telegraphs[i];
          if (tg.ownerId && Math.hypot(tg.x - h.x, tg.y - h.y) <= rng + 1.0) {
            const owner = this.units.find((u) => u.id === tg.ownerId && u.hp > 0);
            if (owner && owner.isBoss) {
              owner.exposedTimer = 3.2;
              this.addFloat(owner.x, owner.y - 1.2, "INTERRUPTED! EXPOSED!", "#facc15", 1.35);
              A.exposed();
            }
            this.telegraphs.splice(i, 1);
          }
        }
      };

      if (hd.id === "frostmage") {
        A.frost();
        this.spawnDust(h.x, h.y, 32, "#7dd3fc");
        this.fxArcs.push({ kind: "ring", x: h.x, y: h.y, r: 4.8, color: "#38bdf8", life: 0.65, maxLife: 0.65 });
        this.addFloat(h.x, h.y - 0.75, "BLIZZARD!", "#7ef2ff", 1.4);
        this.logBattleEvent("Blizzard cast");
        tryInterrupt(4.8);
        const slowDur = sk && sk.slowBonus ? 7.0 : 4.5;
        this.units.forEach((u) => {
          if (u.team !== "enemy" || u.hp <= 0) return;
          if (Math.hypot(u.x - h.x, u.y - h.y) <= 4.8) {
            u.slowTimer = slowDur;
            this.damageUnit(u, Math.round(h.dmg * 1.9 * arcMult), true, "frost");
          }
        });
      } else if (hd.id === "titan") {
        A.storm();
        this.spawnDust(h.x, h.y, 36, "#38bdf8");
        this.fxArcs.push({ kind: "ring", x: h.x, y: h.y, r: 3.9, color: "#facc15", life: 0.55, maxLife: 0.55 });
        this.addFloat(h.x, h.y - 0.8, "QUAKE SLAM!", "#93c5fd", 1.45);
        this.logBattleEvent("Quake Slam stunned foes");
        tryInterrupt(4.2);
        const stDur = 1.4 + ((sk && sk.stunAdd) || 0);
        this.units.forEach((u) => {
          if (u.team !== "enemy" || u.hp <= 0) return;
          if (Math.hypot(u.x - h.x, u.y - h.y) <= 3.9) {
            u.stunTimer = stDur;
            u.slowTimer = 2.6;
            this.damageUnit(u, Math.round(h.dmg * 2.9 * arcMult), true, "siege");
          }
        });
      } else if (hd.id === "phoenix") {
        A.heal();
        const healMult = (sk && sk.healMult) || 1;
        const keep = this.getKeep("player");
        if (keep) keep.hp = Math.min(keep.maxHp, keep.hp + Math.round(95 * healMult));
        this.units.forEach((u) => { if (u.team === "player" && u.hp > 0) u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.28 * healMult)); });
        this.spawnDust(h.x, h.y, 34, "#fde047");
        this.fxArcs.push({ kind: "ring", x: h.x, y: h.y, r: 5.5, color: "#fde047", life: 0.65, maxLife: 0.65 });
        this.addFloat(h.x, h.y - 0.8, "SOLAR NOVA!", "#fde047", 1.4);
        this.logBattleEvent("Solar Nova healed allies");
        const fMult = 1 + this.guardianBonus("fireDmg");
        this.units.forEach((u) => {
          if (u.team !== "enemy" || u.hp <= 0) return;
          if (Math.hypot(u.x - h.x, u.y - h.y) <= 5.5) this.damageUnit(u, Math.round(h.dmg * 2.4 * fMult * arcMult), true, "fire");
        });
      } else if (hd.id === "dragonlord") {
        A.cannon();
        this.addFloat(h.x, h.y - 0.85, "DRAGON RAIN!", "#facc15", 1.5);
        this.logBattleEvent("Dragon Rain bombardment");
        const foes = this.units.filter((u) => u.team === "enemy" && u.hp > 0);
        const fMult = 1 + this.guardianBonus("fireDmg");
        const count = 5 + ((sk && sk.extraMeteors) || 0);
        for (let i = 0; i < count; i++) {
          const tgt = foes[i % Math.max(1, foes.length)];
          const tx = tgt ? tgt.x : (4 + Math.random() * 8);
          const ty = tgt ? tgt.y : (2.5 + Math.random() * 5);
          this.fireProjectile("fire", "player", tx - 0.9, Math.max(0.2, ty - 3.2), tx, ty, Math.round(h.dmg * 2.6 * fMult * arcMult), 1.9, null, "fire");
        }
      } else {
        A.dash();
        const isFire = hd.id === "valkyrie";
        if (sk && sk.selfHeal) h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * sk.selfHeal));
        this.spawnDust(h.x, h.y, 28, isFire ? "#fb923c" : "#5be8ff");
        this.fxArcs.push({ kind: "ring", x: h.x, y: h.y, r: isFire ? 3.2 : 2.7, color: isFire ? "#f97316" : "#38bdf8", life: 0.45, maxLife: 0.45 });
        this.addFloat(h.x, h.y - 0.7, hd.skillName + "!", isFire ? "#fde047" : "#7cf2ff", 1.35);
        const r = (isFire ? 3.2 : 2.7) + (this.currentWeapon().range || 0);
        this.units.forEach((u) => {
          if (u.team !== "enemy" || u.hp <= 0) return;
          if (Math.hypot(u.x - h.x, u.y - h.y) <= r) {
            if (isFire) u.burnTimer = sk && sk.burnBonus ? 5.0 : 3.0;
            this.damageUnit(u, Math.round(h.dmg * (isFire ? 3.1 : 2.6)), true, isFire ? "fire" : "physical");
          }
        });
      }
      return true;
    }

    castMeteor(tx, ty) {
      if (this.meteorCd > 0) return false;
      this.meteorCd = 11.0 * this.spellCdMult();
      A.cannon();
      const fMult = 1 + this.guardianBonus("fireDmg") + (this.hasResearch("arc_prism") ? 0.28 : 0);
      this.fireProjectile("fire", "player", tx - 1.4, Math.max(0.2, ty - 4.0), tx, ty, Math.round((110 + this.heroLevel() * 28) * fMult), 2.35, null, "fire");
      this.fxArcs.push({ kind: "ring", x: tx, y: ty, r: 2.35, color: "#fb923c", life: 0.65, maxLife: 0.65 });
      this.addFloat(tx, ty - 0.9, "METEOR!", "#ff9b42", 1.35);
      this.shake = Math.max(this.shake, 0.75);
      this.hitstop = 0.05;
      this.logBattleEvent("Celestial Meteor struck");
      return true;
    }

    castRage() {
      if (this.rageCd > 0) return false;
      this.rageCd = 14.0 * this.spellCdMult();
      this.rageTimer = 7.0;
      A.heal();
      this.units.forEach((u) => {
        if (u.team === "player" && u.hp > 0) {
          u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.45));
          this.spawnDust(u.x, u.y, 12, "#4fe38c");
        }
      });
      this.addFloat(7.5, 4.0, "RAGE + HEAL!", "#62ff9e", 1.4);
      this.logBattleEvent("Rage & Heal aura cast");
      if (this.cb.onToast) this.cb.onToast("RAGE AURA: +50% DMG & HEAL!");
      return true;
    }

    // ====== RAID MODE (WORLD MAP -> SCOUT -> LOADOUT -> DROP & DESTROY!) ======
    startRaid(baseId, customLoadout = null) {
      if (this.immersive) {
        this._resumeImmersiveAfterRaid = true;
        this.exitImmersive();
      }
      const base = M.RAID_BASES.find((b) => b.id === baseId) || M.RAID_BASES[0];
      this.mode = "raid";
      this.phase = "raid_prep";
      this.raidBase = base;
      this.cols = M.COLS;
      this.rows = M.ROWS;
      this.grid = base.grid;
      this.buildings = base.buildings.map((s) => this.makeBuildingEntity(s, "enemy"));
      this.raidTotalBuildings = this.buildings.length;
      this.raidDestroyed = 0;
      this.raidKeepDead = false;
      this.raidTimer = 90;
      this.raidStarsEarned = 0;
      this.raidGoldLooted = 0;
      this.raidRally = null;
      this.battleEvents = [];
      this.battleStats = { shieldsBlocked: 0, fireResisted: 0, armorResisted: 0, keepDir: { West: 0, East: 0, North: 0, South: 0 } };
      this.telegraphs = [];
      this.fxArcs = [];
      this.dashCd = 0;
      if (customLoadout) {
        this.raidTroopBudget = {
          hero: 1,
          knight: Math.max(0, customLoadout.knight || 0),
          archer: Math.max(0, customLoadout.archer || 0),
          giant: Math.max(0, customLoadout.giant || 0),
          mage: Math.max(0, customLoadout.mage || 0)
        };
      } else {
        const cap = base.defaultCap || this.armyCapacity();
        if (base.id === "r1") {
          this.raidTroopBudget = { hero: 1, knight: 3, archer: 3, giant: 1, mage: 1 };
        } else {
          this.raidTroopBudget = {
            hero: 1,
            knight: Math.max(2, Math.floor(cap * 0.3)),
            archer: Math.max(2, Math.floor(cap * 0.25)),
            giant: Math.min(2, Math.max(1, Math.floor(cap / 7))),
            mage: Math.min(2, Math.max(1, Math.floor(cap / 8)))
          };
        }
      }
      this.raidInitialTroops = Object.values(this.raidTroopBudget).reduce((a, b) => a + b, 0);
      this.raidTroopsLost = 0;
      this.raidSelectedTroop = "hero";
      this.units = base.guards.map((g) => this.makeUnit(g.type, "enemy", g.x + 0.5, g.y + 0.5));
      this.projectiles = [];
      this.coins = [];
      this.particles = [];
      this.floats = [];
      this.previewPaths = [];
      this.advanceTutorial(4);
      A.horn();
      this.logBattleEvent(`Assault begun on ${base.name}`);
      this.notifyUI();
    }

    canDeployAt(gx, gy) {
      if (this.mode !== "raid") return false;
      const ch = this.getTile(gx, gy);
      if (ch !== "G") return false;
      if (!this.isInsideOrganicIsland(gx, gy)) return false;
      return gx <= 3 || gx >= 12 || gy <= 1 || gy >= 8;
    }

    deployRaidTroop(gx, gy) {
      if (this.mode !== "raid" || (this.phase !== "raid_prep" && this.phase !== "raid_active")) return false;
      const type = this.raidSelectedTroop;
      if ((this.raidTroopBudget[type] || 0) <= 0) return false;
      if (!this.canDeployAt(gx, gy)) {
        if (this.cb.onToast) this.cb.onToast("Tap outer cyan rim to deploy troops!");
        return false;
      }
      this.phase = "raid_active";
      this.raidTroopBudget[type] -= 1;
      const u = this.makeUnit(type, "player", gx + 0.5, gy + 0.5);
      this.units.push(u);
      this.spawnDust(u.x, u.y, 10, "#9be7ff");
      if (type === "hero") this.logBattleEvent(`Deployed ${this.currentHeroDef().name}`);
      A.tap();
      this.notifyUI();
      return true;
    }

    returnHome() {
      this.initHome();
      if (this._resumeImmersiveAfterRaid) {
        this._resumeImmersiveAfterRaid = false;
        this.enterImmersive(this._lastViewW || window.innerWidth, this._lastViewH || window.innerHeight);
      }
      if (this.cb.onHome) this.cb.onHome();
    }

    applyPerk(perkId) {
      this.save.perks.push(perkId);
      if (perkId === "war_chest") {
        this.save.gold += 160;
        this.save.gems += 8;
      }
      if (perkId === "iron_keep") {
        const keep = this.getKeep("player");
        if (keep) { keep.maxHp += 120; keep.hp = keep.maxHp; }
      }
      A.upgrade();
      this.persist();
      this.notifyUI();
    }

    // ====== COMBAT & PROJECTILE HELPERS ======
    spawnDust(x, y, count = 8, color = "#fff") {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 0.8 + Math.random() * 2.2;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 0.6,
          size: 0.08 + Math.random() * 0.14,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          color
        });
      }
    }

    addFloat(x, y, text, color = "#fff", scale = 1.0) {
      const jx = (Math.random() - 0.5) * 0.55;
      const jy = (Math.random() - 0.5) * 0.28;
      this.floats.push({ x: x + jx, y: y + jy, text, color, scale, life: 0.9, maxLife: 0.9 });
    }

    dropCoin(x, y, value) {
      const ang = Math.random() * Math.PI * 2;
      this.coins.push({
        x, y, z: 0.25,
        vx: Math.cos(ang) * (1.2 + Math.random() * 1.1),
        vy: Math.sin(ang) * (0.9 + Math.random() * 0.8),
        vz: 3.4 + Math.random() * 1.4,
        value: Math.round(value * this.goldMult()),
        age: 0,
        magnet: false
      });
    }

    damageUnit(u, rawDmg, isCrit = false, dmgType = "physical") {
      if (u.hp <= 0) return;
      let dmg = rawDmg;
      let tag = "";
      // Apply elemental/physical resistances & weaknesses!
      if (u.resist && typeof u.resist[dmgType] === "number") {
        const res = u.resist[dmgType];
        dmg = Math.round(dmg * (1 - res));
        if (res >= 0.3) {
          tag = "RES";
          if (this.battleStats) {
            if (u.shield) this.battleStats.shieldsBlocked += 1;
            if (dmgType === "fire") this.battleStats.fireResisted += 1;
          }
        } else if (res <= -0.25) tag = "WEAK!";
      } else if (u.armor && dmgType !== "magic" && dmgType !== "frost") {
        dmg = Math.round(dmg * (1 - u.armor));
        if (this.battleStats) this.battleStats.armorResisted += 1;
      }
      if (dmgType === "magic" && u.shield) { dmg = Math.round(dmg * 1.35); tag = "SHRED!"; }
      if (dmgType === "pierce" && u.flying) { dmg = Math.round(dmg * 1.25); }
      if (u.isBoss && (u.exposedTimer || 0) > 0) {
        dmg = Math.round(dmg * 1.45);
        tag = "EXPOSED!";
        if (this.battleStats) this.battleStats.bossExposedHits = (this.battleStats.bossExposedHits || 0) + 1;
      }
      dmg = Math.max(1, dmg);

      u.hp -= dmg;
      u.hitFlash = 0.12;
      const lbl = isCrit ? `${dmg}!` : (tag === "WEAK!" || tag === "SHRED!" || tag === "EXPOSED!" ? `${dmg} ${tag}` : (tag === "RES" ? `-${dmg}▪` : `-${dmg}`));
      const col = tag === "EXPOSED!" ? "#facc15" : (tag === "WEAK!" || tag === "SHRED!" ? "#7ef2ff" : (isCrit ? "#ffe64d" : (tag === "RES" ? "#94a3b8" : "#ffffff")));
      this.addFloat(u.x, u.y - 0.45, lbl, col, isCrit || tag === "WEAK!" || tag === "EXPOSED!" ? 1.2 : 0.9);
      this.spawnDust(u.x, u.y, isCrit ? 8 : 4, u.team === "enemy" ? "#ff8a8a" : "#8ad4ff");

      // Multi-phase Boss Telegraph triggers (readable warnings + interruptible!)
      if (u.isBoss && u.hp > 0) {
        const hpPct = u.hp / u.maxHp;
        if (u.bossKind === "warlord" && u.bossPhase === 1 && hpPct <= 0.58) {
          u.bossPhase = 2;
          u.stunTimer = 1.2;
          this.telegraphs.push({ x: u.x, y: u.y, r: 2.6, team: "enemy", dmg: Math.round(u.dmg * 1.45), t: 0, dur: 1.75, kind: "slam", color: "#f43f5e", ownerId: u.id });
          this.addFloat(u.x, u.y - 1.1, "PHASE 2: IRON SLAM!", "#ff6b76", 1.35);
          A.bossWarn();
        } else if (u.bossKind === "titan") {
          if (u.bossPhase === 1 && hpPct <= 0.68) {
            u.bossPhase = 2;
            u.stunTimer = 1.0;
            this.telegraphs.push({ x: u.x, y: u.y, r: 3.1, team: "enemy", dmg: Math.round(u.dmg * 1.35), t: 0, dur: 1.85, kind: "shock", color: "#f97316", ownerId: u.id });
            this.addFloat(u.x, u.y - 1.2, "P2: QUAKE! (STUN/FROST)", "#fb923c", 1.35);
            if (this.battleStats) this.battleStats.bossSlams = (this.battleStats.bossSlams || 0) + 1;
            A.bossWarn();
          } else if (u.bossPhase === 2 && hpPct <= 0.34) {
            u.bossPhase = 3;
            u.stunTimer = 1.0;
            this.telegraphs.push({ x: u.x, y: u.y, r: 3.5, team: "enemy", dmg: Math.round(u.dmg * 1.55), t: 0, dur: 1.95, kind: "storm", color: "#c084fc", ownerId: u.id });
            this.addFloat(u.x, u.y - 1.2, "P3: TEMPEST!", "#d8b4fe", 1.4);
            if (this.battleStats) this.battleStats.bossSlams = (this.battleStats.bossSlams || 0) + 1;
            A.bossWarn();
          }
        }
      }

      if (u.hp <= 0) {
        F.setState(u, F.STATES.DEAD);
        this.spawnDust(u.x, u.y, u.isBoss ? 34 : 12, u.color);
        if (u.team === "player" && this.mode === "raid") {
          this.raidTroopsLost += 1;
        }
        if (u.team === "enemy") {
          this.save.stats.kills = (this.save.stats.kills || 0) + 1;
          this.recordHeroStat(this.save.activeHeroId, "kills", 1);
          if (u.isBoss) {
            this.save.stats.bossKills = (this.save.stats.bossKills || 0) + 1;
            this.recordHeroStat(this.save.activeHeroId, "bosses", 1);
            this.logBattleEvent(`Defeated ${u.type === "titan_boss" ? "Emperor Titan" : "Warlord Ironfang"}!`);
          }
          const drops = u.isBoss ? 8 : (u.type === "juggernaut" || u.type === "brute" ? 2 : 1);
          for (let i = 0; i < drops; i++) this.dropCoin(u.x, u.y, Math.ceil((u.gold || 10) / drops));
          this.shake = Math.max(this.shake, u.isBoss ? 0.9 : 0.18);
          if (u.isBoss) this.hitstop = 0.07;
        }
      }
    }

    damageBuilding(b, dmg) {
      if (b.hp <= 0) return;
      b.hp -= dmg;
      b.hitFlash = 0.1;
      this.addFloat(b.x, b.y - 0.55, `-${dmg}`, "#ffb370", 0.9);
      if (b.hp <= 0) {
        this.spawnDust(b.x, b.y, 24, "#d4c3a3");
        this.shake = Math.max(this.shake, 0.55);
        A.cannon();
        if (this.mode === "raid" && b.team === "enemy") {
          this.raidDestroyed += 1;
          const loot = b.type === "keep" ? Math.round(this.raidBase.rewardGold * 0.45) : Math.round(this.raidBase.rewardGold * 0.12);
          this.raidGoldLooted += loot;
          this.dropCoin(b.x, b.y, loot);
          this.logBattleEvent(`Destroyed ${M.BUILDINGS[b.type].name}`);
          if (b.type === "keep") this.raidKeepDead = true;
        }
        if (this.mode === "home" && b.type === "mine" && b.team === "player") {
          if (this.cb.onToast) this.cb.onToast("Gold Mine destroyed! Income lowered until wave ends.");
        }
        if (this.mode === "home" && b.type === "keep") {
          this.phase = "gameover";
          A.lose();
          if (this.cb.onGameOver) this.cb.onGameOver();
        }
        this.recomputePreviewPaths();
      }
    }

    fireProjectile(kind, team, sx, sy, tx, ty, dmg, splash = 0, targetRef = null, dmgType = null, extra = {}) {
      const dist = Math.hypot(tx - sx, ty - sy);
      const speed = kind === "cannon" ? 5.6 : (kind === "fire" ? 6.4 : (kind === "arcane" ? 8.2 : 9.5));
      const dtName = dmgType || (kind === "cannon" ? "siege" : (kind === "fire" ? "fire" : (kind === "arcane" ? "magic" : "pierce")));
      this.projectiles.push({
        kind, team, dmgType: dtName,
        sx, sy, x: sx, y: sy, tx, ty,
        t: 0, dur: Math.max(0.14, dist / speed),
        dmg, splash, targetRef,
        stun: extra.stun || 0,
        slow: extra.slow || 0,
        arc: kind === "cannon" ? 1.55 : (kind === "arrow" ? 0.55 : 0.3)
      });
    }

    updateAmbience(dt) {
      const cycle = (this.save.settings && this.save.settings.dayCycle) || "auto";
      if (cycle === "day") this.dayTime = 0.15;
      else if (cycle === "dusk") this.dayTime = 0.52;
      else if (cycle === "night") this.dayTime = 0.78;
      else this.dayTime = (this.dayTime + dt * 0.008) % 1;

      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        const opts = ["clear", "petals", "clear", "rain"];
        this.weather = opts[(opts.indexOf(this.weather) + 1) % opts.length];
        this.weatherTimer = 95;
      }

      // Merchant caravel gliding slowly around the northern sea horizon!
      if (this.ship) {
        this.ship.x += this.ship.speed * dt;
        this.ship.bob += dt * 2.2;
        if (this.ship.x > this.cols + 3) {
          this.ship.x = -3;
          this.ship.y = Math.random() < 0.5 ? 0.45 : 9.6;
        }
      }

      // Chimney smoke wisps drifting lazily from active Mines, Keep & Academy
      if (this.mode === "home" && this.smoke && this.smoke.length < 28 && Math.random() < dt * 4.5) {
        const srcs = this.buildings.filter((b) => b.hp > 0 && (b.type === "mine" || b.type === "keep" || b.type === "academy"));
        if (srcs.length) {
          const b = srcs[Math.floor(Math.random() * srcs.length)];
          this.smoke.push({ x: b.x + (b.type === "keep" ? 0.22 : -0.15), y: b.y - (b.type === "keep" ? 0.9 : 0.42), vx: 0.2 + Math.random() * 0.14, vy: -0.45 - Math.random() * 0.2, life: 2.2, maxLife: 2.2, r: 0.09 + Math.random() * 0.08 });
        }
      }
      if (this.smoke) {
        for (let i = this.smoke.length - 1; i >= 0; i--) {
          const sm = this.smoke[i];
          sm.x += sm.vx * dt; sm.y += sm.vy * dt; sm.r += dt * 0.06; sm.life -= dt;
          if (sm.life <= 0) this.smoke.splice(i, 1);
        }
      }

      // Butterflies fluttering gently across flower meadows
      if (this.butterflies) {
        this.butterflies.forEach((bf) => {
          bf.phase += dt * 6;
          bf.x += Math.cos(bf.phase * 0.4) * dt * 0.42;
          bf.y += Math.sin(bf.phase * 0.55) * dt * 0.35;
          if (bf.x < 2 || bf.x > this.cols - 2) bf.x = 7.5;
          if (bf.y < 1.5 || bf.y > this.rows - 1.5) bf.y = 4.5;
        });
      }

      // Role-specific citizens performing real daily kingdom work reflecting kingdom state!
      if (this.mode === "home") {
        const mines = this.buildings.filter((b) => b.hp > 0 && b.type === "mine");
        const damaged = this.buildings.filter((b) => b.hp > 0 && b.hp < b.maxHp * 0.96);
        const heroPlats = this.buildings.filter((b) => b.hp > 0 && b.type === "hero_tile");
        const keep = this.getKeep("player");
        this.villagers.forEach((v) => {
          v.phase += dt * 7;
          if (v.role === "fisher") return; // sits calmly casting at the southern pier!
          if (v.wait > 0) {
            v.wait -= dt;
            // Builders visibly repair damaged structures while standing beside them!
            if (v.role === "builder" && this.phase === "build" && damaged.length) {
              const target = damaged[0];
              if (Math.hypot(v.x - target.x, v.y - target.y) < 1.1) {
                target.hp = Math.min(target.maxHp, target.hp + Math.max(4, target.maxHp * 0.08 * dt));
              }
            }
            return;
          }
          const dx = v.tx - v.x, dy = v.ty - v.y;
          const d = Math.hypot(dx, dy);
          if (d < 0.18) {
            v.wait = v.role === "miner" ? 2.0 : (v.role === "farmer" ? 2.6 : (1.1 + Math.random() * 1.6));
            if (v.role === "builder" && damaged.length) {
              const dm = damaged[0];
              v.tx = dm.x; v.ty = Math.min(8.4, dm.y + 0.55);
            } else if (v.role === "miner" && mines.length && keep) {
              const m = mines[Math.floor(Math.random() * mines.length)];
              const toMine = Math.hypot(v.x - keep.x, v.y - keep.y) < 1.25;
              v.tx = toMine ? m.x : keep.x;
              v.ty = (toMine ? m.y : keep.y) + 0.5;
            } else if (v.role === "farmer" && keep) {
              const atFarm = v.x > 11.4;
              v.tx = atFarm ? keep.x + 0.4 : (12.25 + Math.random() * 1.15);
              v.ty = atFarm ? keep.y + 0.6 : (6.15 + Math.random() * 0.75);
            } else if (v.role === "guard" && (heroPlats.length || keep)) {
              const p = heroPlats.length ? heroPlats[Math.floor(Math.random() * heroPlats.length)] : keep;
              v.tx = p.x + (Math.random() < 0.5 ? -0.9 : 0.9);
              v.ty = p.y + (Math.random() < 0.5 ? -0.6 : 0.6);
            } else {
              const targets = this.buildings.filter((b) => b.hp > 0 && b.type !== "wall" && b.type !== "trap");
              if (targets.length) {
                const pick = targets[Math.floor(Math.random() * targets.length)];
                v.tx = pick.x + (Math.random() - 0.5) * 0.6;
                v.ty = Math.min(8.4, pick.y + 0.55);
              }
            }
          } else {
            const spd = v.role === "guard" ? 1.25 : (v.role === "builder" && damaged.length ? 1.45 : 1.0);
            v.x += (dx / d) * dt * spd;
            v.y += (dy / d) * dt * spd;
          }
        });
      }

      // Soaring seabirds across the archipelago sky
      this.birds.forEach((b) => {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.phase += dt * 6;
        if (b.x > this.cols + 2) {
          b.x = -2;
          b.y = 0.8 + Math.random() * (this.rows - 1.6);
        }
      });
    }

    // ====== MAIN FIXED-STEP UPDATE LOOP ======
    tick(rawDt) {
      if (this.paused) return;
      const dtBase = Math.min(0.05, Math.max(0, rawDt));
      this.updateAmbience(dtBase);
      // Live rotating event timer (always ticks in real time!)
      this.eventTimer -= dtBase;
      if (this.eventTimer <= 0) {
        this.eventIdx = (this.eventIdx + 1) % M.EVENTS.length;
        this.eventTimer = 90;
        const ev = this.currentEvent();
        if (this.cb.onToast) this.cb.onToast(`EVENT: ${ev.name} — ${ev.desc}`);
      }
      const dt = dtBase * (this.phase === "wave" || this.phase === "raid_active" ? this.speedMult : 1);
      this.shake = Math.max(0, this.shake - dtBase * 2.8);
      if (this.phase === "raid_end" || this.phase === "gameover") return;
      this.time += dt;
      if (this.hitstop > 0) { this.hitstop -= dtBase; return; }
      this.dashCd = Math.max(0, this.dashCd - dt);
      this.meteorCd = Math.max(0, this.meteorCd - dt);
      this.rageCd = Math.max(0, this.rageCd - dt);
      this.rageTimer = Math.max(0, this.rageTimer - dt);
      if (this.raidRally) { this.raidRally.life -= dt; if (this.raidRally.life <= 0) this.raidRally = null; }

      // Update FX Arcs (chain lightning, healing pulses, skill rings)
      for (let i = this.fxArcs.length - 1; i >= 0; i--) {
        this.fxArcs[i].life -= dt;
        if (this.fxArcs[i].life <= 0) this.fxArcs.splice(i, 1);
      }

      // Resolve Boss Ground Telegraphs when timer finishes -> Boss enters EXPOSED vulnerability window!
      for (let i = this.telegraphs.length - 1; i >= 0; i--) {
        const tg = this.telegraphs[i];
        tg.t += dt;
        if (tg.t >= tg.dur) {
          this.shake = Math.max(this.shake, 0.85);
          A.cannon();
          this.spawnDust(tg.x, tg.y, 28, tg.color);
          this.fxArcs.push({ kind: "ring", x: tg.x, y: tg.y, r: tg.r, color: tg.color, life: 0.45, maxLife: 0.45 });
          this.units.forEach((u) => {
            if (u.team === tg.team || u.hp <= 0) return;
            if (Math.hypot(u.x - tg.x, u.y - tg.y) <= tg.r) this.damageUnit(u, tg.dmg, true, "siege");
          });
          if (tg.ownerId) {
            const owner = this.units.find((u) => u.id === tg.ownerId && u.hp > 0);
            if (owner && owner.isBoss) {
              owner.exposedTimer = 2.8;
              this.addFloat(owner.x, owner.y - 1.15, "EXPOSED! +45% DMG", "#facc15", 1.25);
              A.exposed();
            }
          }
          this.telegraphs.splice(i, 1);
        }
      }

      // 1. Passive Home Gold Mine generation
      if (this.mode === "home" && this.phase !== "gameover") {
        this.passiveAcc += this.totalCps() * dt;
        if (this.passiveAcc >= 1) {
          const g = Math.floor(this.passiveAcc);
          this.save.gold += g;
          this.passiveAcc -= g;
        }
      }

      // 2. Spawning Wave Enemies
      if (this.mode === "home" && this.phase === "wave") {
        this.waveTimer += dt;
        while (this.spawnQueue.length > 0 && this.spawnQueue[0].delay <= this.waveTimer) {
          const sp = this.spawnQueue.shift();
          this.units.push(this.makeUnit(sp.type, "enemy", sp.x, sp.y, { elite: !!sp.elite }));
        }
      }

      // 3. Buildings update (Mines, Barracks, Archer/Cannon branches, Arcane Spire, Healing Shrine, Frost Trap!)
      const acadRange = this.mode === "home" ? this.academyBonusRange() : 0;
      const siegeMult = this.hasResearch("war_siege") ? 1.22 : 1.0;
      const arcMult = this.hasResearch("arc_prism") ? 1.28 : 1.0;
      this.buildings.forEach((b) => {
        if (b.hp <= 0) return;
        b.hitFlash = Math.max(0, b.hitFlash - dt);
        b.recoil = Math.max(0, b.recoil - dt * 5);
        b.cd = Math.max(0, b.cd - dt);

        if (b.type === "mine" && b.team === "player" && this.mode === "home") {
          b.mineCd -= dt;
          if (b.mineCd <= 0) {
            b.mineCd = 5.0;
            const d = M.BUILDINGS.mine;
            const baseV = d.dropVal[Math.min(b.lv - 1, d.dropVal.length - 1)];
            this.dropCoin(b.x, b.y, Math.round(baseV * (1 + this.guardianBonus("mineDrop"))));
          }
        } else if (b.type === "barracks" && b.team === "player" && this.mode === "home") {
          const d = M.BUILDINGS.barracks;
          const cap = d.squadSize[Math.min(b.lv - 1, d.squadSize.length - 1)];
          const alive = this.units.filter((u) => u.sourceId === b.id && u.hp > 0).length;
          if (alive < cap) {
            b.spawnCd -= dt;
            if (b.spawnCd <= 0) {
              b.spawnCd = d.spawnRate[Math.min(b.lv - 1, d.spawnRate.length - 1)];
              const px = b.x + (Math.random() - 0.5) * 0.7;
              const py = Math.min(8.6, b.y + 0.7);
              this.units.push(this.makeUnit("knight", "player", px, py, { patrolX: px, patrolY: py, sourceId: b.id }));
              this.spawnDust(px, py, 7, "#9cd7ff");
            }
          }
        } else if (b.type === "shrine" && b.cd <= 0) {
          const def = M.BUILDINGS.shrine;
          const idx = Math.min(b.lv - 1, def.heal.length - 1);
          const rng = def.range[idx] + acadRange;
          const wounded = this.units.filter((u) => u.team === b.team && u.hp > 0 && u.hp < u.maxHp && Math.hypot(u.x - b.x, u.y - b.y) <= rng);
          const keep = this.getKeep(b.team);
          const healKeep = keep && keep.hp < keep.maxHp && Math.hypot(keep.x - b.x, keep.y - b.y) <= rng;
          if (wounded.length || healKeep) {
            b.cd = def.rate[idx];
            b.recoil = 0.8;
            A.heal();
            this.fxArcs.push({ kind: "ring", x: b.x, y: b.y, r: rng * 0.75, color: "#4ade80", life: 0.45, maxLife: 0.45 });
            const hAmt = def.heal[idx];
            wounded.forEach((u) => {
              u.hp = Math.min(u.maxHp, u.hp + hAmt);
              this.addFloat(u.x, u.y - 0.4, `+${hAmt}`, "#4ade80", 0.85);
            });
            if (healKeep) keep.hp = Math.min(keep.maxHp, keep.hp + hAmt);
          }
        } else if (b.type === "trap" && b.cd <= 0) {
          const def = M.BUILDINGS.trap;
          const idx = Math.min(b.lv - 1, def.dmg.length - 1);
          const near = this.units.find((u) => u.team !== b.team && u.hp > 0 && !u.flying && Math.hypot(u.x - b.x, u.y - b.y) <= 1.25);
          if (near) {
            b.cd = def.rate[idx];
            b.recoil = 1;
            A.frost();
            this.fxArcs.push({ kind: "ring", x: b.x, y: b.y, r: def.splash[idx], color: "#38bdf8", life: 0.5, maxLife: 0.5 });
            this.units.forEach((u) => {
              if (u.team === b.team || u.hp <= 0 || u.flying) return;
              if (Math.hypot(u.x - b.x, u.y - b.y) <= def.splash[idx]) {
                u.slowTimer = Math.max(u.slowTimer || 0, 3.6);
                this.damageUnit(u, def.dmg[idx], false, "frost");
              }
            });
          }
        } else if ((b.type === "archer" || b.type === "cannon" || b.type === "arcane") && b.cd <= 0) {
          const def = M.BUILDINGS[b.type];
          const idx = Math.min(b.lv - 1, def.dmg.length - 1);
          const rngBonus = (b.team === "player" ? acadRange + (b.type === "archer" ? this.guardianBonus("archerRange") : 0) : 0);
          let rng = def.range[idx] + rngBonus;
          if (b.type === "archer" && b.branch === "sniper") rng *= 1.35;
          const keepObj = this.getKeep(b.team);
          const tMode = b.targetMode || "first";
          const inRange = [];
          this.units.forEach((u) => {
            if (u.team === b.team || u.hp <= 0) return;
            // Cannons only hit flyers if branched into Sky Shrapnel!
            if (b.type === "cannon" && u.flying && b.branch !== "shrapnel") return;
            const d = Math.hypot(u.x - b.x, u.y - b.y);
            if (d <= rng) inRange.push({ u, d });
          });
          let target = null;
          if (inRange.length > 0) {
            if (tMode === "strong") {
              inRange.sort((a, c) => (c.u.hp - a.u.hp) || (a.d - c.d));
            } else if (tMode === "close") {
              inRange.sort((a, c) => a.d - c.d);
            } else if (tMode === "air") {
              inRange.sort((a, c) => ((c.u.flying ? 1 : 0) - (a.u.flying ? 1 : 0)) || (a.d - c.d));
            } else {
              // "first": enemy closest to its objective Keep (furthest progressed down lane!)
              inRange.sort((a, c) => {
                const da = keepObj ? Math.hypot(keepObj.x - a.u.x, keepObj.y - a.u.y) : a.d;
                const dc = keepObj ? Math.hypot(keepObj.x - c.u.x, keepObj.y - c.u.y) : c.d;
                return da - dc;
              });
            }
            target = inRange[0].u;
          }
          if (target) {
            b.angle = Math.atan2(target.y - b.y, target.x - b.x);
            b.recoil = 1;
            const rateMult = (b.team === "player" ? this.spdMult() : 1);
            const bfVolcanic = (b.team === "player" && this.mode === "home" && this.battlefield && this.battlefield.id === "volcanic") ? 1.2 : 1.0;
            const bfHaunted = (b.team === "player" && this.mode === "home" && this.battlefield && this.battlefield.id === "haunted") ? 1.25 : 1.0;
            if (b.type === "archer") {
              A.bow();
              if (b.branch === "sniper") {
                b.cd = (def.rate[idx] * 1.15) / rateMult;
                this.fireProjectile("arrow", b.team, b.x, b.y - 0.3, target.x, target.y, Math.round(def.dmg[idx] * 1.85), 0, target, "magic");
              } else if (b.branch === "volley") {
                b.cd = (def.rate[idx] * 0.92) / rateMult;
                for (let k = -1; k <= 1; k++) {
                  this.fireProjectile("arrow", b.team, b.x + k * 0.14, b.y - 0.3, target.x + k * 0.16, target.y, Math.round(def.dmg[idx] * 0.7), 0, k === 0 ? target : null, "pierce");
                }
              } else {
                b.cd = def.rate[idx] / rateMult;
                this.fireProjectile("arrow", b.team, b.x, b.y - 0.3, target.x, target.y, def.dmg[idx], 0, target, "pierce");
                if (b.team === "player" && this.hasPerk("twin_arrow")) {
                  this.fireProjectile("arrow", b.team, b.x + 0.12, b.y - 0.3, target.x + 0.12, target.y, Math.round(def.dmg[idx] * 0.8), 0, target, "pierce");
                }
              }
            } else if (b.type === "cannon") {
              A.cannon();
              const boom = def.dmg[idx] * (b.team === "player" ? siegeMult * bfVolcanic * (this.hasPerk("big_boom") ? 1.45 : 1) : 1);
              if (b.branch === "mortar") {
                b.cd = (def.rate[idx] * 1.2) / rateMult;
                this.fireProjectile("cannon", b.team, b.x, b.y - 0.25, target.x, target.y, Math.round(boom * 1.45), def.splash[idx] * 1.35, null, "siege", { stun: 0.75 });
              } else if (b.branch === "shrapnel") {
                b.cd = (def.rate[idx] * 0.72) / rateMult;
                this.fireProjectile("cannon", b.team, b.x, b.y - 0.25, target.x, target.y, Math.round(boom * 0.85), def.splash[idx] * 1.1, null, "pierce");
              } else {
                b.cd = def.rate[idx] / rateMult;
                this.fireProjectile("cannon", b.team, b.x, b.y - 0.25, target.x, target.y, Math.round(boom), def.splash[idx], null, "siege");
              }
              this.shake = Math.max(this.shake, 0.12);
            } else {
              // Arcane Spire (Glacier Frost pulse OR Tempest Chain Lightning!)
              const mDmg = Math.round(def.dmg[idx] * (b.team === "player" ? arcMult * bfHaunted * (1 + this.guardianBonus("arcanePower")) : 1));
              if (b.branch === "storm") {
                b.cd = (def.rate[idx] * 0.92) / rateMult;
                A.storm();
                const chain = [target];
                const others = this.units.filter((u) => u !== target && u.team !== b.team && u.hp > 0 && Math.hypot(u.x - target.x, u.y - target.y) <= 2.9);
                others.slice(0, 2).forEach((o) => chain.push(o));
                let px = b.x, py = b.y - 0.45;
                chain.forEach((foe, ci) => {
                  this.fxArcs.push({ kind: "bolt", x1: px, y1: py, x2: foe.x, y2: foe.y - 0.1, color: "#7dd3fc", life: 0.26, maxLife: 0.26 });
                  this.damageUnit(foe, Math.round(mDmg * (ci === 0 ? 1.15 : 0.75)), false, "magic");
                  px = foe.x; py = foe.y - 0.1;
                });
              } else if (b.branch === "frost") {
                b.cd = (def.rate[idx] * 1.05) / rateMult;
                A.frost();
                this.fxArcs.push({ kind: "ring", x: target.x, y: target.y, r: 1.85, color: "#38bdf8", life: 0.35, maxLife: 0.35 });
                this.units.forEach((u) => {
                  if (u.team === b.team || u.hp <= 0) return;
                  if (Math.hypot(u.x - target.x, u.y - target.y) <= 1.85) {
                    u.slowTimer = Math.max(u.slowTimer || 0, 3.2);
                    this.damageUnit(u, Math.round(mDmg * 0.95), false, "frost");
                  }
                });
              } else {
                b.cd = def.rate[idx] / rateMult;
                A.magic();
                this.fireProjectile("arcane", b.team, b.x, b.y - 0.4, target.x, target.y, mDmg, 0, target, "magic");
              }
            }
          }
        }
      });

      // 4. Units update (Hero direct control + Rally Aura + Healer + Summoner + Stun/Burn + FSM AI!)
      const heroRef = this.units.find((u) => u.type === "hero" && u.team === "player" && u.hp > 0);
      const unitCtx = {
        findTarget: (u) => {
          if (this.mode === "raid" && this.raidRally && u.team === "player" && u.type !== "hero") {
            const nearR = this.buildings.find((b) => b.team === "enemy" && b.hp > 0 && Math.hypot(b.x - this.raidRally.x, b.y - this.raidRally.y) <= 1.6);
            if (nearR) return nearR;
          }
          return this.findBestTarget(u);
        },
        moveToward: (u, tx, ty, d) => this.moveDirect(u, tx, ty, d),
        chaseTarget: (u, tgt, d) => this.chaseWithAStar(u, tgt, d),
        performAttack: (u, tgt) => this.performUnitAttack(u, tgt)
      };
      this.units.forEach((u) => {
        if (u.hp <= 0) return;
        u.lunge = Math.max(0, (u.lunge || 0) - dt * 4.5);
        u.slowTimer = Math.max(0, (u.slowTimer || 0) - dt);
        u.stunTimer = Math.max(0, (u.stunTimer || 0) - dt);
        u.exposedTimer = Math.max(0, (u.exposedTimer || 0) - dt);
        u.skillCd = Math.max(0, (u.skillCd || 0) - dt);
        if ((u.burnTimer || 0) > 0) {
          u.burnTimer -= dt;
          if (Math.random() < dt * 2.5) this.damageUnit(u, Math.max(3, Math.round(u.maxHp * 0.03)), false, "fire");
        }
        if (u.stunTimer > 0) return;

        // Commander Passive Rally Aura (+20% atk speed to nearby soldiers!)
        if (heroRef && heroRef.heroId === "commander" && u.team === "player" && u !== heroRef && Math.hypot(u.x - heroRef.x, u.y - heroRef.y) <= 2.8) {
          u.atkRate = u.rate * 0.82;
        } else {
          u.atkRate = u.rate;
        }

        if (u.healer && u.team === "enemy") {
          u.healCd -= dt;
          if (u.healCd <= 0) {
            const ally = this.units.find((a) => a !== u && a.team === "enemy" && a.hp > 0 && a.hp < a.maxHp && Math.hypot(a.x - u.x, a.y - u.y) <= 2.8);
            if (ally) {
              u.healCd = 2.6;
              const amt = Math.round(ally.maxHp * 0.16);
              ally.hp = Math.min(ally.maxHp, ally.hp + amt);
              this.fxArcs.push({ kind: "ring", x: ally.x, y: ally.y, r: 0.7, color: "#4ade80", life: 0.35, maxLife: 0.35 });
              this.addFloat(ally.x, ally.y - 0.5, `+${amt}`, "#86efac", 0.8);
            }
          }
        }
        if (u.summoner && u.team === "enemy" && this.units.length < 48 && (u.summonsMade || 0) < (u.isBoss ? 8 : 3)) {
          u.summonCd -= dt;
          if (u.summonCd <= 0) {
            u.summonCd = u.isBoss ? 6.5 : 8.0;
            const n = u.isBoss ? 2 : 1;
            for (let k = 0; k < n; k++) {
              this.units.push(this.makeUnit("goblin", "enemy", u.x + (Math.random() - 0.5) * 0.8, u.y + (Math.random() - 0.5) * 0.8));
            }
            u.summonsMade = (u.summonsMade || 0) + n;
            this.spawnDust(u.x, u.y, 12, "#c084fc");
            this.addFloat(u.x, u.y - 0.65, "SUMMON!", "#d8b4fe", 1.0);
          }
        }
        if (u.type === "hero" && u.team === "player" && this.mode === "home") {
          if (u.isPrimaryHero) this.updateHero(u, dt);
          else this.updateStationedHero(u, dt);
        } else {
          F.stepUnitState(u, dt, unitCtx);
        }
      });

      // Soft separation so units don't stack identically
      for (let i = 0; i < this.units.length; i++) {
        const a = this.units[i];
        if (a.hp <= 0) continue;
        for (let j = i + 1; j < this.units.length; j++) {
          const b = this.units[j];
          if (b.hp <= 0) continue;
          const dx = b.x - a.x, dy = b.y - a.y;
          const d = Math.hypot(dx, dy);
          const minD = (a.radius + b.radius) * 0.85;
          if (d > 0.001 && d < minD) {
            const push = (minD - d) * 0.5 * dt * 6;
            const nx = dx / d, ny = dy / d;
            a.x -= nx * push; a.y -= ny * push;
            b.x += nx * push; b.y += ny * push;
          }
        }
      }
      this.units.forEach((u) => {
        if (u.hp <= 0) return;
        u.x = Math.max(0.45, Math.min(this.cols - 0.45, u.x));
        u.y = Math.max(0.45, Math.min(this.rows - 0.45, u.y));
      });
      this.units = this.units.filter((u) => u.hp > 0);

      // 5. Projectiles
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.t += dt;
        const p = Math.min(1, pr.t / pr.dur);
        if (pr.targetRef && pr.targetRef.hp > 0 && pr.kind === "arrow") {
          pr.tx = pr.targetRef.x;
          pr.ty = pr.targetRef.y;
        }
        pr.x = pr.sx + (pr.tx - pr.sx) * p;
        pr.y = pr.sy + (pr.ty - pr.sy) * p;
        if (p >= 1) {
          this.resolveProjectile(pr);
          this.projectiles.splice(i, 1);
        }
      }

      // 6. Bouncing & Magnetic Collectible Gold Coins
      const hero = this.units.find((u) => u.team === "player" && u.type === "hero");
      const magDist = this.hasPerk("coin_magnet") ? 18 : 3.2;
      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        c.age += dt;
        if (c.z > 0 || c.vz > 0) {
          c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
          c.vz -= 12 * dt;
          if (c.z < 0) { c.z = 0; c.vz = -c.vz * 0.38; c.vx *= 0.6; c.vy *= 0.6; if (Math.abs(c.vz) < 0.7) c.vz = 0; }
        }
        const autoAge = this.hasPerk("coin_magnet") ? 0.5 : 1.15;
        if (c.age >= autoAge || (hero && Math.hypot(hero.x - c.x, hero.y - c.y) < magDist)) {
          c.magnet = true;
        }
        if (c.magnet) {
          const tx = hero ? hero.x : 1.6;
          const ty = hero ? hero.y : 0.7;
          const dx = tx - c.x, dy = ty - c.y;
          const d = Math.hypot(dx, dy);
          if (d < 0.45 || c.age > 2.6) {
            this.save.gold += c.value;
            this.addFloat(c.x, c.y - 0.3, `+${c.value}g`, "#ffe35e", 0.95);
            A.coin();
            this.coins.splice(i, 1);
            continue;
          }
          const pull = 12 * dt;
          c.x += (dx / d) * pull; c.y += (dy / d) * pull;
        }
      }

      // 7. Particles & Floating Numbers
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floats.length - 1; i >= 0; i--) {
        const fl = this.floats[i];
        fl.life -= dt;
        fl.y -= dt * 0.95;
        if (fl.life <= 0) this.floats.splice(i, 1);
      }

      // 8. Check Wave Clear / Raid End!
      if (this.mode === "home" && this.phase === "wave") {
        const enemiesAlive = this.units.some((u) => u.team === "enemy");
        if (this.spawnQueue.length === 0 && !enemiesAlive) {
          this.phase = "build";
          const modeMult = this.save.gameMode === "challenge" ? 2 : (this.save.gameMode === "boss_rush" ? 1.6 : 1);
          const bonus = Math.round((70 + this.save.wave * 32) * this.goldMult() * modeMult);
          this.save.gold += bonus;
          this.save.gems += Math.round((5 + (this.save.wave % 3 === 0 ? 10 : 0)) * (this.save.gameMode === "boss_rush" ? 2 : 1));
          this.save.trophies = (this.save.trophies || 0) + Math.round((15 + this.save.wave * 2) * modeMult);
          this.save.dropStock = (this.save.dropStock || 0) + (this.save.gameMode === "challenge" ? 2 : 1);
          this.save.stats.wavesCleared = (this.save.stats.wavesCleared || 0) + 1;
          this.units.filter((u) => u.type === "hero" && u.team === "player").forEach((h) => this.recordHeroStat(h.heroId, "waves", 1));
          this.save.wave += 1;
          this.save.bestWave = Math.max(this.save.bestWave, this.save.wave);
          const keep = this.getKeep("player");
          if (keep) keep.hp = Math.min(keep.maxHp, keep.hp + 45);
          this.advanceTutorial(3);
          this.recomputePreviewPaths();
          A.win();
          this.addFloat(7.5, 3.6, `WAVE CLEAR! +${bonus}g`, "#ffe66b", 1.45);
          this.persist();
          if (this.cb.onWaveClear) this.cb.onWaveClear(this.save.wave - 1, bonus);
          this.notifyUI();
        }
      }

      if (this.mode === "raid" && this.phase === "raid_active") {
        this.raidTimer = Math.max(0, this.raidTimer - dt);
        const pct = this.getRaidPct();
        this.raidStarsEarned = (pct >= 0.5 ? 1 : 0) + (this.raidKeepDead ? 1 : 0) + (pct >= 1 ? 1 : 0);
        const remTroops = Object.values(this.raidTroopBudget).reduce((a, b) => a + b, 0);
        const playerAlive = this.units.some((u) => u.team === "player");
        if (pct >= 1 || this.raidTimer <= 0 || (!playerAlive && remTroops === 0)) {
          this.finishRaid();
        }
      }
    }

    getRaidPct() {
      if (this.mode !== "raid") return 0;
      const total = Math.max(1, this.raidTotalBuildings);
      const dead = this.buildings.filter((b) => b.team === "enemy" && b.hp <= 0).length;
      this.raidDestroyed = Math.min(total, dead);
      return Math.min(1, this.raidDestroyed / total);
    }

    finishRaid() {
      this.phase = "raid_end";
      const pct = this.getRaidPct();
      const stars = (pct >= 0.5 ? 1 : 0) + (this.raidKeepDead ? 1 : 0) + (pct >= 1 ? 1 : 0);
      this.raidStarsEarned = stars;
      const lootBoost = this.hasResearch("eco_tithe") ? 1.25 : 1.0;
      const bonusG = Math.round(this.raidBase.rewardGold * (stars / 3) * lootBoost);
      const bonusGem = stars >= 3 ? this.raidBase.rewardGems : Math.round(this.raidBase.rewardGems * (stars / 3));
      const maxT = this.raidBase.rewardTrophies || 54;
      const trophyGain = Math.round(maxT * (stars / 3));
      this.save.gold += bonusG;
      this.save.gems += bonusGem;
      this.save.trophies = (this.save.trophies || 0) + trophyGain;
      if (stars >= 1) {
        this.save.stats.raidsWon = (this.save.stats.raidsWon || 0) + 1;
        this.recordHeroStat(this.save.activeHeroId, "raids", 1);
      }
      let stolen = null;
      if (stars >= 2 || this.raidKeepDead) {
        const sg = this.raidBase.stealGuardian;
        if (sg) { this.addGuardian(sg); stolen = this.guardianDef(sg); }
        this.save.dropStock = (this.save.dropStock || 0) + 1;
      }
      const prev = this.save.raidStars[this.raidBase.id] || 0;
      if (stars > prev) this.save.raidStars[this.raidBase.id] = stars;
      const remTroops = Object.values(this.raidTroopBudget).reduce((a, b) => a + b, 0);
      const troopsDeployed = Math.max(0, this.raidInitialTroops - remTroops);
      const report = {
        stars,
        pct: Math.min(100, Math.round(pct * 100)),
        gold: bonusG + this.raidGoldLooted,
        gems: bonusGem,
        trophies: trophyGain,
        stolen,
        base: this.raidBase,
        duration: Math.max(1, Math.round(90 - this.raidTimer)),
        destroyed: this.raidDestroyed,
        totalBuildings: this.raidTotalBuildings,
        troopsLost: this.raidTroopsLost,
        troopsDeployed,
        troopsUndeployed: remTroops,
        troopsTotal: this.raidInitialTroops,
        events: this.battleEvents.slice(),
        coachTips: stars < 2 ? this.getDefeatCoachTips(true) : []
      };
      this.save.lastBattleReport = {
        baseName: this.raidBase.name,
        stars: report.stars,
        pct: report.pct,
        gold: report.gold,
        duration: report.duration,
        troopsLost: report.troopsLost,
        events: report.events
      };
      if (stars >= 1) A.win(); else A.lose();
      this.persist();
      if (this.cb.onRaidEnd) this.cb.onRaidEnd(report);
      this.notifyUI();
    }

    updateHero(h, dt) {
      h.atkCd = Math.max(0, (h.atkCd || 0) - dt);
      h.hitFlash = Math.max(0, (h.hitFlash || 0) - dt);
      let mx = this.heroInput.dx, my = this.heroInput.dy;
      if (Math.hypot(mx, my) > 0.05) {
        this.heroInput.moveTo = null;
      } else if (this.heroInput.moveTo) {
        const dx = this.heroInput.moveTo.x - h.x;
        const dy = this.heroInput.moveTo.y - h.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.2) { mx = dx / d; my = dy / d; }
        else this.heroInput.moveTo = null;
      }
      if (Math.hypot(mx, my) > 0.05) {
        const nx = h.x + mx * h.speed * dt;
        const ny = h.y + my * h.speed * dt;
        const ch = this.getTile(Math.floor(nx), Math.floor(ny));
        if (ch !== "W" && ch !== "T") { h.x = nx; h.y = ny; }
        h.facing = mx >= 0 ? 1 : -1;
        F.setState(h, F.STATES.MOVE);
      } else {
        F.setState(h, F.STATES.IDLE);
      }
      // Auto-slash closest enemy in range!
      const tgt = this.findBestTarget(h, h.range + 0.35);
      if (tgt && h.atkCd <= 0) {
        this.performUnitAttack(h, tgt);
        h.atkCd = h.atkRate;
        h.lunge = 1;
        h.facing = tgt.x >= h.x ? 1 : -1;
        F.setState(h, F.STATES.ATTACK);
      } else if (this.phase === "build" && !this.heroInput.moveTo && typeof h.homeX === "number" && Math.hypot(h.x - h.homeX, h.y - h.homeY) > 0.28) {
        // Calmly return to Hero Platform between waves
        this.moveDirect(h, h.homeX, h.homeY, dt * 0.85);
        F.setState(h, F.STATES.MOVE);
      }
    }

    // Secondary stationed heroes leave their platform to defend their assigned zone, then return!
    updateStationedHero(h, dt) {
      h.atkCd = Math.max(0, (h.atkCd || 0) - dt);
      h.hitFlash = Math.max(0, (h.hitFlash || 0) - dt);
      const hx = typeof h.homeX === "number" ? h.homeX : h.x;
      const hy = typeof h.homeY === "number" ? h.homeY : h.y;
      const gr = h.guardRadius || 3.4;

      let best = null, bd = gr;
      this.units.forEach((u) => {
        if (u.team !== "enemy" || u.hp <= 0) return;
        const dHome = Math.hypot(u.x - hx, u.y - hy);
        if (dHome <= gr && dHome < bd) { bd = dHome; best = u; }
      });

      if (best) {
        const d = Math.hypot(best.x - h.x, best.y - h.y);
        if (d <= h.range + (best.radius || 0.3)) {
          h.facing = best.x >= h.x ? 1 : -1;
          if (h.atkCd <= 0) {
            this.performUnitAttack(h, best);
            h.atkCd = h.atkRate;
            h.lunge = 1;
            F.setState(h, F.STATES.ATTACK);
          }
        } else {
          this.moveDirect(h, best.x, best.y, dt);
          F.setState(h, F.STATES.CHASE);
        }
      } else if (Math.hypot(h.x - hx, h.y - hy) > 0.2) {
        this.moveDirect(h, hx, hy, dt * 0.9);
        F.setState(h, F.STATES.MOVE);
      } else {
        F.setState(h, F.STATES.IDLE);
      }
    }

    getDefeatCoachTips(isRaid = false) {
      const tips = [];
      const bs = this.battleStats || {};
      if (isRaid) {
        if ((bs.bossSlams || 0) > 0) tips.push("Boss telegraphed slams hurt stacked units — split flanks & strike during EXPOSED (+45% DMG)!");
        if ((bs.shieldsBlocked || 0) >= 2) tips.push("Enemy shields absorbed heavy hits — bring Pyromages or Frost Archmage to shred armor.");
        if ((bs.fireResisted || 0) >= 2) tips.push("Ember foes resisted fire damage — rely on Archers, Golems, or Frost Archmage.");
        if (this.raidBase && this.raidBase.id === "r5") tips.push("Emperor Titan is weak to Frost & Arcane — kill the Tide Priest healer early!");
        if (!this.raidRally) tips.push("Try tapping the Rally Flare to focus your whole squad on the Cannon, Healer or Keep.");
        tips.push("Drop Golems on one side to soak Cannon fire, then flank Archers from the opposite rim.");
      } else {
        const archerCount = this.buildings.filter((b) => b.type === "archer" || b.type === "cannon" || b.type === "arcane").length;
        const platCount = this.buildings.filter((b) => b.type === "hero_tile").length;
        if (archerCount < 2) tips.push("Build a second tower on the opposite flank so raiders can't overwhelm an open road.");
        if (platCount < 2 && this.save.unlockedHeroes.length >= 2) tips.push("Build a 2nd Hero Platform to station multiple Heroes defending different lanes!");
        if ((bs.shieldsBlocked || 0) >= 2) tips.push("Shieldbearers blocked physical hits — add an Arcane Spire to shred their shields.");
        tips.push("Reposition your Hero Platform closer to the active road, and use your Hero skill on clusters.");
      }
      return tips.slice(0, 3);
    }

    findBestTarget(u, maxRange = Infinity) {
      let best = null, bestScore = Infinity;
      const isSiege = u.type === "giant" || u.type === "bomber" || u.type === "juggernaut";
      const isRaiderScout = u.type === "scout" && u.team === "enemy";

      // Scouts sprint past frontline soldiers to raid exposed economy buildings!
      if (isRaiderScout) {
        this.buildings.forEach((b) => {
          if (b.team === u.team || b.hp <= 0) return;
          if (b.type === "mine" || b.type === "academy" || b.type === "shrine") {
            const d = Math.hypot(b.x - u.x, b.y - u.y);
            if (d <= maxRange && d < bestScore) { bestScore = d; best = b; }
          }
        });
        if (best) return best;
      }

      // Standard units prioritize nearby opposing soldiers unless siege unit
      if (!isSiege) {
        this.units.forEach((other) => {
          if (other.team === u.team || other.hp <= 0) return;
          const d = Math.hypot(other.x - u.x, other.y - u.y);
          // Shieldbearers pull aggro slightly more than ranged backliners
          const aggro = other.shield ? d * 0.85 : (other.healer ? d * 0.78 : d);
          if (d <= maxRange && aggro < bestScore) { bestScore = aggro; best = other; }
        });
      }
      if (best && bestScore <= (u.team === "player" && this.mode === "home" ? 4.4 : 2.8)) return best;

      // Buildings with role-aware weighting
      this.buildings.forEach((b) => {
        if (b.team === u.team || b.hp <= 0) return;
        const d = Math.hypot(b.x - u.x, b.y - u.y);
        let weight = 1.0;
        if (isSiege && (b.type === "cannon" || b.type === "archer" || b.type === "arcane")) weight = 0.68;
        else if (isSiege && b.type === "wall") weight = 0.92;
        else if (b.type === "keep") weight = 0.90;
        else if (b.type === "wall") weight = 1.48;
        const score = d * weight;
        if (d <= maxRange && score < bestScore) { bestScore = score; best = b; }
      });

      if (!best && isSiege) {
        this.units.forEach((other) => {
          if (other.team === u.team || other.hp <= 0) return;
          const d = Math.hypot(other.x - u.x, other.y - u.y);
          if (d <= maxRange && d < bestScore) { bestScore = d; best = other; }
        });
      }
      return best;
    }

    moveDirect(u, tx, ty, dt) {
      const dx = tx - u.x, dy = ty - u.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.05) return;
      const slow = (u.slowTimer || 0) > 0 ? 0.5 : 1.0;
      u.facing = dx >= 0 ? 1 : -1;
      u.x += (dx / d) * u.speed * slow * dt;
      u.y += (dy / d) * u.speed * slow * dt;
    }

    chaseWithAStar(u, tgt, dt) {
      if (u.flying) { this.moveDirect(u, tgt.x, tgt.y, dt); return; }
      const moved = Math.hypot(u.x - (u._lastPX ?? u.x), u.y - (u._lastPY ?? u.y));
      u._lastPX = u.x; u._lastPY = u.y;
      if (moved < 0.015 * Math.max(0.2, dt * 60)) {
        u._stallT = (u._stallT || 0) + dt;
        if (u._stallT > 2.2) {
          u.path = [];
          u._stallT = 0;
          this.moveDirect(u, tgt.x, tgt.y, dt * 1.4);
          return;
        }
      } else {
        u._stallT = 0;
      }
      u.pathCd = (u.pathCd || 0) - dt;
      if (u.pathCd <= 0 || !u.path.length) {
        u.pathCd = 0.65;
        const gx = Math.floor(tgt.x), gy = Math.floor(tgt.y);
        u.path = P.findPath(this.cols, this.rows, Math.floor(u.x), Math.floor(u.y), gx, gy, this.costFnFor(u.team), true);
      }
      if (u.path.length > 0) {
        const wp = u.path[0];
        const wx = wp.x + 0.5, wy = wp.y + 0.5;
        const wb = this.getBuildingAt(wp.x, wp.y);
        if (wb && wb.team !== u.team && wb.hp > 0 && Math.hypot(wb.x - u.x, wb.y - u.y) <= (u.range + wb.radius + 0.15)) {
          if (u.atkCd <= 0) { this.performUnitAttack(u, wb); u.atkCd = u.atkRate; u.lunge = 1; }
          return;
        }
        this.moveDirect(u, wx, wy, dt);
        if (Math.hypot(wx - u.x, wy - u.y) < 0.25) u.path.shift();
      } else {
        this.moveDirect(u, tgt.x, tgt.y, dt);
      }
    }

    performUnitAttack(u, tgt) {
      const critBonus = this.guardianBonus("critChance");
      const isCrit = u.team === "player" && Math.random() < ((this.hasPerk("crit_blade") ? 0.28 : 0.05) + critBonus);
      let dmg = Math.round(u.dmg * (isCrit ? 1.85 : 1));
      const isBuilding = typeof tgt.gx === "number" || !!M.BUILDINGS[tgt.type];
      if (isBuilding && u.siege > 1) dmg = Math.round(dmg * u.siege);

      if (u.type === "archer") {
        A.bow();
        this.fireProjectile("arrow", u.team, u.x, u.y - 0.2, tgt.x, tgt.y, dmg, 0, isBuilding ? null : tgt, "pierce");
      } else if (u.type === "mage" || u.type === "necromancer" || u.type === "wyrm" || u.type === "elemental" || u.attackKind === "fire") {
        A.magic();
        const boom = dmg * (u.team === "player" && this.hasPerk("big_boom") ? 1.45 : 1);
        this.fireProjectile("fire", u.team, u.x, u.y - 0.25, tgt.x, tgt.y, Math.round(boom), u.splash || 1.0, null, "fire");
      } else if (u.attackKind === "frost") {
        A.frost();
        if (!isBuilding) tgt.slowTimer = 3.2;
        this.fireProjectile("arcane", u.team, u.x, u.y - 0.25, tgt.x, tgt.y, dmg, u.splash || 1.1, isBuilding ? null : tgt, "frost");
      } else {
        A.sword();
        const dtName = u.siege > 1.3 ? "siege" : (u.attackKind === "melee_fire" ? "fire" : "physical");
        if (isBuilding) this.damageBuilding(tgt, dmg);
        else {
          this.damageUnit(tgt, dmg, isCrit, dtName);
          if (u.attackKind === "melee_fire") tgt.burnTimer = 2.5;
          if (u.splash > 0) {
            this.units.forEach((o) => {
              if (o !== tgt && o.team !== u.team && o.hp > 0 && Math.hypot(o.x - tgt.x, o.y - tgt.y) <= u.splash) {
                this.damageUnit(o, Math.round(dmg * 0.5), false, dtName);
              }
            });
          }
        }
      }
    }

    resolveProjectile(pr) {
      if (pr.splash > 0) {
        this.spawnDust(pr.tx, pr.ty, pr.kind === "cannon" ? 18 : 14, pr.kind === "fire" ? "#ff9b42" : (pr.kind === "arcane" ? "#c084fc" : "#ffcf6e"));
        this.shake = Math.max(this.shake, pr.kind === "cannon" ? 0.26 : 0.14);
        this.units.forEach((u) => {
          if (u.team === pr.team || u.hp <= 0) return;
          if (Math.hypot(u.x - pr.tx, u.y - pr.ty) <= pr.splash) {
            if (pr.stun > 0) u.stunTimer = Math.max(u.stunTimer || 0, pr.stun);
            if (pr.slow > 0) u.slowTimer = Math.max(u.slowTimer || 0, pr.slow);
            this.damageUnit(u, pr.dmg, false, pr.dmgType || "physical");
          }
        });
        this.buildings.forEach((b) => {
          if (b.team === pr.team || b.hp <= 0) return;
          if (Math.hypot(b.x - pr.tx, b.y - pr.ty) <= pr.splash + 0.25) this.damageBuilding(b, Math.round(pr.dmg * 0.85));
        });
      } else if (pr.targetRef && pr.targetRef.hp > 0) {
        this.damageUnit(pr.targetRef, pr.dmg, false, pr.dmgType || "pierce");
      } else {
        let hit = null, bd = 0.85;
        this.units.forEach((u) => {
          if (u.team === pr.team || u.hp <= 0) return;
          const d = Math.hypot(u.x - pr.tx, u.y - pr.ty);
          if (d < bd) { bd = d; hit = u; }
        });
        if (hit) this.damageUnit(hit, pr.dmg, false, pr.dmgType || "pierce");
        else {
          this.buildings.forEach((b) => {
            if (b.team === pr.team || b.hp <= 0) return;
            if (Math.hypot(b.x - pr.tx, b.y - pr.ty) < 0.75) this.damageBuilding(b, pr.dmg);
          });
        }
      }
    }

    resetAll() {
      localStorage.removeItem(SAVE_KEY);
      this.save = defaultSave();
      this.initHome();
    }

    notifyUI() { if (this.cb.onUI) this.cb.onUI(); }
  }

  root.CV_SIM = Simulation;
})(window);
