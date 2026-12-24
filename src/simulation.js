/* Crownvale — Decoupled Authoritative-Style Game Simulation
 * Zero DOM dependencies inside simulation rules so it can later move directly to a Colyseus / Socket.io server!
 */
(function (root) {
  "use strict";

  const M = root.CV_MAPS;
  const P = root.CV_PATH;
  const F = root.CV_FSM;
  const A = root.CV_AUDIO;
  const SAVE_KEY = "crownvale_rts_v1";

  let nextId = 1;
  const uid = (p) => `${p}_${nextId++}`;

  function defaultSave() {
    return {
      gold: 160,
      gems: 25,
      wave: 1,
      bestWave: 1,
      heroLv: 1,
      unitLvs: { knight: 1, archer: 1, giant: 1, mage: 1 },
      perks: [],
      raidStars: {}, // baseId -> 1..3
      buildings: [
        { id: "keep_0", type: "keep",   x: 7, y: 4, lv: 1 },
        { id: "mine_1", type: "mine",   x: 5, y: 3, lv: 1 },
        { id: "arch_1", type: "archer", x: 9, y: 3, lv: 1 },
        { id: "wall_1", type: "wall",   x: 6, y: 5, lv: 1 }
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
      return {
        ...b, ...s,
        unitLvs: { ...b.unitLvs, ...(s.unitLvs || {}) },
        perks: Array.isArray(s.perks) ? s.perks : [],
        raidStars: s.raidStars || {},
        buildings: Array.isArray(s.buildings) && s.buildings.length ? s.buildings : b.buildings
      };
    } catch (_) { return defaultSave(); }
  }

  class Simulation {
    constructor(callbacks = {}) {
      this.cb = callbacks;
      this.save = loadSave();
      this.mode = "home"; // "home" | "raid"
      this.phase = "build"; // "build" | "wave" | "raid_prep" | "raid_active" | "raid_end" | "gameover"
      this.grid = M.HOME_GRID;
      this.cols = M.COLS;
      this.rows = M.ROWS;

      this.buildings = [];
      this.units = [];
      this.projectiles = [];
      this.coins = [];
      this.particles = [];
      this.floats = [];
      this.previewPaths = [];
      this.spawnQueue = [];
      this.waveTimer = 0;
      this.passiveAcc = 0;
      this.shake = 0;
      this.hitstop = 0;
      this.time = 0;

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

      // Input state for Hero movement
      this.heroInput = { dx: 0, dy: 0, moveTo: null };
      this.dashCd = 0;

      this.initHome();
      this.checkOffline();
    }

    hasPerk(id) { return this.save.perks.includes(id); }

    goldMult() { return this.hasPerk("mine_boost") ? 1.4 : 1.0; }
    dmgMult() { return this.hasPerk("crit_blade") ? 1.3 : 1.0; }
    spdMult() { return this.hasPerk("swift_army") ? 1.25 : 1.0; }
    keepBonusHp() { return this.save.perks.filter((p) => p === "iron_keep").length * 120; }

    totalCps() {
      let c = 0;
      this.buildings.forEach((b) => {
        if (b.hp <= 0) return;
        const d = M.BUILDINGS[b.type];
        if (d && d.cps) c += d.cps[Math.min(b.lv - 1, d.cps.length - 1)] || 0;
      });
      return c * this.goldMult();
    }

    persist() {
      if (this.mode === "home") {
        this.save.buildings = this.buildings.map((b) => ({ id: b.id, type: b.type, x: b.x, y: b.y, lv: b.lv }));
      }
      this.save.lastTs = Date.now();
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (_) {}
    }

    checkOffline() {
      const away = Math.floor((Date.now() - (this.save.lastTs || Date.now())) / 1000);
      const cps = this.totalCps();
      if (away >= 30 && cps > 0) {
        const gain = Math.floor(Math.min(away, 6 * 3600) * cps * 0.65);
        if (gain >= 15) {
          this.save.gold += gain;
          this.addFloat(7.5, 3.6, `Welcome back! +${gain}g`, "#ffd84d", 1.35);
          if (this.cb.onToast) this.cb.onToast(`Welcome back! Mines earned +${gain} Gold!`);
        }
      }
    }

    makeBuildingEntity(spec, team) {
      const def = M.BUILDINGS[spec.type];
      const idx = Math.min(spec.lv - 1, def.hp.length - 1);
      const maxHp = def.hp[idx] + (spec.type === "keep" && team === "player" ? this.keepBonusHp() : 0);
      return {
        id: spec.id || uid(spec.type),
        type: spec.type,
        team,
        x: spec.x + 0.5,
        y: spec.y + 0.5,
        gx: spec.x,
        gy: spec.y,
        lv: spec.lv,
        hp: maxHp,
        maxHp,
        radius: spec.type === "keep" ? 0.58 : (spec.type === "wall" ? 0.48 : 0.46),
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
      const isEnemyDef = !!M.ENEMIES[type];
      const def = isEnemyDef && team === "enemy" ? M.ENEMIES[type] : (M.UNITS[type] || M.ENEMIES[type]);
      const lv = team === "player" ? (type === "hero" ? this.save.heroLv : (this.save.unitLvs[type] || 1)) : 1;
      const lvScale = 1 + (lv - 1) * 0.22;
      const waveScale = team === "enemy" && this.mode === "home" ? (1 + (this.save.wave - 1) * 0.14) : 1;
      const maxHp = Math.round(def.hp * lvScale * waveScale);
      const dmg = Math.round(def.dmg * lvScale * waveScale * (team === "player" ? this.dmgMult() : 1));
      const rate = (def.rate || 0.9) / (team === "player" ? this.spdMult() : 1);
      return {
        id: uid(type),
        type,
        team,
        x, y,
        vx: 0, vy: 0,
        hp: maxHp,
        maxHp,
        dmg,
        range: def.range,
        rate,
        atkRate: rate,
        atkCd: 0.2,
        speed: def.speed,
        gold: def.gold || 0,
        color: def.color,
        accent: def.accent,
        radius: def.radius || 0.3,
        siege: def.siege || 1,
        splash: def.splash || 0,
        state: F.STATES.IDLE,
        stateTime: 0,
        facing: team === "player" ? 1 : -1,
        lunge: 0,
        hitFlash: 0,
        path: [],
        pathCd: 0,
        patrolX: extra.patrolX,
        patrolY: extra.patrolY,
        sourceId: extra.sourceId || null,
        phase: Math.random() * Math.PI * 2
      };
    }

    initHome() {
      this.mode = "home";
      this.phase = "build";
      this.grid = M.HOME_GRID;
      this.buildings = this.save.buildings.map((s) => this.makeBuildingEntity(s, "player"));
      if (!this.buildings.find((b) => b.type === "keep")) {
        this.buildings.unshift(this.makeBuildingEntity({ id: "keep_0", type: "keep", x: 7, y: 4, lv: 1 }, "player"));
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
      const keep = this.getKeep("player");
      const hx = keep ? keep.x : 7.5;
      const hy = keep ? keep.y + 1.0 : 5.5;
      this.units.push(this.makeUnit("hero", "player", hx, hy));
      this.buildings.filter((b) => b.type === "barracks" && b.hp > 0).forEach((b) => {
        const def = M.BUILDINGS.barracks;
        const n = def.squadSize[Math.min(b.lv - 1, def.squadSize.length - 1)];
        for (let i = 0; i < n; i++) {
          const ang = (i / Math.max(1, n)) * Math.PI * 2;
          const px = b.x + Math.cos(ang) * 0.72;
          const py = b.y + Math.sin(ang) * 0.72;
          this.units.push(this.makeUnit("knight", "player", px, py, { patrolX: px, patrolY: py, sourceId: b.id }));
        }
      });
    }

    getKeep(team) {
      return this.buildings.find((b) => b.team === team && b.type === "keep" && b.hp > 0) || null;
    }

    getTile(gx, gy) {
      if (gx < 0 || gy < 0 || gx >= this.cols || gy >= this.rows) return "W";
      return this.grid[gy][gx];
    }

    getBuildingAt(gx, gy) {
      return this.buildings.find((b) => b.hp > 0 && b.gx === gx && b.gy === gy) || null;
    }

    canBuildAt(gx, gy) {
      const ch = this.getTile(gx, gy);
      if (ch !== "G") return false;
      return !this.getBuildingAt(gx, gy);
    }

    costFnFor(team) {
      return (x, y) => {
        const ch = this.getTile(x, y);
        if (ch === "W" || ch === "T") return Infinity;
        const b = this.getBuildingAt(x, y);
        if (b && b.team !== team) {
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
      const wave = M.makeWave(this.save.wave);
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
      this.save.gold -= def.cost;
      const b = this.makeBuildingEntity({ type, x: gx, y: gy, lv: 1 }, "player");
      this.buildings.push(b);
      if (type === "barracks") {
        const px = b.x, py = Math.min(8.5, b.y + 0.85);
        this.units.push(this.makeUnit("knight", "player", px, py, { patrolX: px, patrolY: py, sourceId: b.id }));
      }
      this.spawnDust(b.x, b.y, 12, "#f2e2b6");
      this.addFloat(b.x, b.y - 0.5, `${def.ico} Built!`, "#ffffff", 1.0);
      A.build();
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
      this.units = this.units.filter((u) => u.sourceId !== b.id);
      this.spawnDust(b.x, b.y, 12, "#ffe08a");
      this.addFloat(b.x, b.y - 0.4, `+${refund}g`, "#ffd84d", 1.1);
      A.sell();
      this.recomputePreviewPaths();
      this.persist();
      this.notifyUI();
      return true;
    }

    upgradeHero() {
      const cost = Math.round(70 * Math.pow(1.42, this.save.heroLv - 1));
      if (this.save.heroLv >= 10 || this.save.gold < cost) return false;
      this.save.gold -= cost;
      this.save.heroLv += 1;
      const h = this.units.find((u) => u.type === "hero" && u.team === "player");
      if (h) {
        const def = M.UNITS.hero;
        const sc = 1 + (this.save.heroLv - 1) * 0.22;
        h.maxHp = Math.round(def.hp * sc); h.hp = h.maxHp; h.dmg = Math.round(def.dmg * sc * this.dmgMult());
        this.spawnDust(h.x, h.y, 20, "#ffd84d");
        this.addFloat(h.x, h.y - 0.6, `HERO LV.${this.save.heroLv}!`, "#ffe678", 1.3);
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

    startWave() {
      if (this.mode !== "home" || this.phase === "wave") return;
      this.phase = "wave";
      this.waveTimer = 0;
      const w = M.makeWave(this.save.wave);
      this.spawnQueue = w.spawns;
      A.horn();
      this.shake = 0.4;
      if (this.cb.onToast) this.cb.onToast(`WAVE ${this.save.wave} INCOMING!`);
      this.notifyUI();
    }

    triggerHeroDash() {
      const h = this.units.find((u) => u.team === "player" && u.type === "hero" && u.hp > 0);
      if (!h || this.dashCd > 0) return false;
      this.dashCd = 4.2;
      A.dash();
      this.shake = Math.max(this.shake, 0.5);
      this.hitstop = 0.045;
      this.spawnDust(h.x, h.y, 24, "#5be8ff");
      this.addFloat(h.x, h.y - 0.7, "WHIRLWIND!", "#7cf2ff", 1.3);
      const r = 2.4;
      this.units.forEach((u) => {
        if (u.team !== "enemy" || u.hp <= 0) return;
        const d = Math.hypot(u.x - h.x, u.y - h.y);
        if (d <= r) {
          const dmg = Math.round(h.dmg * 2.4);
          this.damageUnit(u, dmg, true);
        }
      });
      return true;
    }

    // ====== RAID MODE (TRUE CLASH-OF-CLANS DROP & DESTROY!) ======
    startRaid(baseId) {
      const base = M.RAID_BASES.find((b) => b.id === baseId) || M.RAID_BASES[0];
      this.mode = "raid";
      this.phase = "raid_prep";
      this.raidBase = base;
      this.grid = base.grid;
      this.buildings = base.buildings.map((s) => this.makeBuildingEntity(s, "enemy"));
      this.raidTotalBuildings = this.buildings.length;
      this.raidDestroyed = 0;
      this.raidKeepDead = false;
      this.raidTimer = 90;
      this.raidStarsEarned = 0;
      this.raidGoldLooted = 0;
      this.raidTroopBudget = {
        knight: 5 + Math.floor(this.save.heroLv / 2),
        archer: 4 + Math.floor(this.save.heroLv / 3),
        giant: 2,
        mage: 2
      };
      this.raidSelectedTroop = "knight";
      this.units = base.guards.map((g) => this.makeUnit(g.type, "enemy", g.x + 0.5, g.y + 0.5));
      this.projectiles = [];
      this.coins = [];
      this.particles = [];
      this.floats = [];
      this.previewPaths = [];
      A.horn();
      this.notifyUI();
    }

    canDeployAt(gx, gy) {
      if (this.mode !== "raid") return false;
      const ch = this.getTile(gx, gy);
      if (ch !== "G") return false;
      // Allow deployment on outer grass ring around fortress walls
      return gx <= 3 || gx >= 12 || gy <= 1 || gy >= 8;
    }

    deployRaidTroop(gx, gy) {
      if (this.mode !== "raid" || (this.phase !== "raid_prep" && this.phase !== "raid_active")) return false;
      const type = this.raidSelectedTroop;
      if ((this.raidTroopBudget[type] || 0) <= 0) return false;
      if (!this.canDeployAt(gx, gy)) {
        if (this.cb.onToast) this.cb.onToast("Tap outer grass rim to drop troops!");
        return false;
      }
      this.phase = "raid_active";
      this.raidTroopBudget[type] -= 1;
      const u = this.makeUnit(type, "player", gx + 0.5, gy + 0.5);
      this.units.push(u);
      this.spawnDust(u.x, u.y, 10, "#9be7ff");
      A.tap();
      this.notifyUI();
      return true;
    }

    returnHome() {
      this.initHome();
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

    damageUnit(u, dmg, isCrit = false) {
      if (u.hp <= 0) return;
      u.hp -= dmg;
      u.hitFlash = 0.12;
      this.addFloat(u.x, u.y - 0.45, isCrit ? `${dmg}!` : `-${dmg}`, isCrit ? "#ffe64d" : "#ffffff", isCrit ? 1.25 : 0.9);
      this.spawnDust(u.x, u.y, isCrit ? 8 : 4, u.team === "enemy" ? "#ff8a8a" : "#8ad4ff");
      if (u.hp <= 0) {
        F.setState(u, F.STATES.DEAD);
        this.spawnDust(u.x, u.y, u.type === "boss" ? 30 : 12, u.color);
        if (u.team === "enemy") {
          const drops = u.type === "boss" ? 7 : (u.type === "brute" ? 2 : 1);
          for (let i = 0; i < drops; i++) this.dropCoin(u.x, u.y, Math.ceil((u.gold || 10) / drops));
          this.shake = Math.max(this.shake, u.type === "boss" ? 0.85 : 0.18);
          if (u.type === "boss") this.hitstop = 0.07;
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
          if (b.type === "keep") this.raidKeepDead = true;
        }
        if (this.mode === "home" && b.type === "keep") {
          this.phase = "gameover";
          A.lose();
          if (this.cb.onGameOver) this.cb.onGameOver();
        }
        this.recomputePreviewPaths();
      }
    }

    fireProjectile(kind, team, sx, sy, tx, ty, dmg, splash = 0, targetRef = null) {
      const dist = Math.hypot(tx - sx, ty - sy);
      const speed = kind === "cannon" ? 5.6 : (kind === "fire" ? 6.4 : 9.5);
      this.projectiles.push({
        kind, team,
        sx, sy, x: sx, y: sy, tx, ty,
        t: 0, dur: Math.max(0.14, dist / speed),
        dmg, splash, targetRef,
        arc: kind === "cannon" ? 1.55 : (kind === "arrow" ? 0.55 : 0.3)
      });
    }

    // ====== MAIN FIXED-STEP UPDATE LOOP ======
    tick(rawDt) {
      const dt = Math.min(0.05, Math.max(0, rawDt));
      this.time += dt;
      this.shake = Math.max(0, this.shake - dt * 2.8);
      if (this.hitstop > 0) { this.hitstop -= dt; return; }
      this.dashCd = Math.max(0, this.dashCd - dt);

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
          this.units.push(this.makeUnit(sp.type, "enemy", sp.x, sp.y));
        }
      }

      // 3. Buildings update (Mines drop bouncing coins, Towers fire, Barracks reinforce!)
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
            this.dropCoin(b.x, b.y, d.dropVal[Math.min(b.lv - 1, d.dropVal.length - 1)]);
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
        } else if ((b.type === "archer" || b.type === "cannon") && b.cd <= 0) {
          const def = M.BUILDINGS[b.type];
          const idx = Math.min(b.lv - 1, def.dmg.length - 1);
          const rng = def.range[idx];
          let target = null, bestD = rng;
          this.units.forEach((u) => {
            if (u.team === b.team || u.hp <= 0) return;
            const d = Math.hypot(u.x - b.x, u.y - b.y);
            if (d <= bestD) { bestD = d; target = u; }
          });
          if (target) {
            b.angle = Math.atan2(target.y - b.y, target.x - b.x);
            b.recoil = 1;
            b.cd = def.rate[idx];
            if (b.type === "archer") {
              A.bow();
              this.fireProjectile("arrow", b.team, b.x, b.y - 0.3, target.x, target.y, def.dmg[idx], 0, target);
              if (b.team === "player" && this.hasPerk("twin_arrow")) {
                this.fireProjectile("arrow", b.team, b.x + 0.12, b.y - 0.3, target.x + 0.12, target.y, Math.round(def.dmg[idx] * 0.8), 0, target);
              }
            } else {
              A.cannon();
              const boom = def.dmg[idx] * (b.team === "player" && this.hasPerk("big_boom") ? 1.45 : 1);
              this.fireProjectile("cannon", b.team, b.x, b.y - 0.25, target.x, target.y, Math.round(boom), def.splash[idx], null);
              this.shake = Math.max(this.shake, 0.12);
            }
          }
        }
      });

      // 4. Units update (Player Hero direct control + FSM AI for all other units!)
      const unitCtx = {
        findTarget: (u) => this.findBestTarget(u),
        moveToward: (u, tx, ty, d) => this.moveDirect(u, tx, ty, d),
        chaseTarget: (u, tgt, d) => this.chaseWithAStar(u, tgt, d),
        performAttack: (u, tgt) => this.performUnitAttack(u, tgt)
      };
      this.units.forEach((u) => {
        if (u.hp <= 0) return;
        u.lunge = Math.max(0, (u.lunge || 0) - dt * 4.5);
        if (u.type === "hero" && u.team === "player" && this.mode === "home") {
          this.updateHero(u, dt);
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
          const bonus = Math.round((70 + this.save.wave * 32) * this.goldMult());
          this.save.gold += bonus;
          this.save.gems += 5 + (this.save.wave % 3 === 0 ? 10 : 0);
          this.save.wave += 1;
          this.save.bestWave = Math.max(this.save.bestWave, this.save.wave);
          // Heal keep slightly between waves
          const keep = this.getKeep("player");
          if (keep) keep.hp = Math.min(keep.maxHp, keep.hp + 40);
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
        const pct = this.raidDestroyed / Math.max(1, this.raidTotalBuildings);
        this.raidStarsEarned = (pct >= 0.5 ? 1 : 0) + (this.raidKeepDead ? 1 : 0) + (pct >= 1 ? 1 : 0);
        const remTroops = Object.values(this.raidTroopBudget).reduce((a, b) => a + b, 0);
        const playerAlive = this.units.some((u) => u.team === "player");
        if (pct >= 1 || this.raidTimer <= 0 || (!playerAlive && remTroops === 0)) {
          this.finishRaid();
        }
      }
    }

    finishRaid() {
      this.phase = "raid_end";
      const pct = this.raidDestroyed / Math.max(1, this.raidTotalBuildings);
      const stars = (pct >= 0.5 ? 1 : 0) + (this.raidKeepDead ? 1 : 0) + (pct >= 1 ? 1 : 0);
      this.raidStarsEarned = stars;
      const bonusG = Math.round(this.raidBase.rewardGold * (stars / 3));
      const bonusGem = stars >= 3 ? this.raidBase.rewardGems : Math.round(this.raidBase.rewardGems * (stars / 3));
      this.save.gold += bonusG;
      this.save.gems += bonusGem;
      const prev = this.save.raidStars[this.raidBase.id] || 0;
      if (stars > prev) this.save.raidStars[this.raidBase.id] = stars;
      if (stars >= 1) A.win(); else A.lose();
      this.persist();
      if (this.cb.onRaidEnd) this.cb.onRaidEnd({ stars, pct: Math.round(pct * 100), gold: bonusG + this.raidGoldLooted, gems: bonusGem, base: this.raidBase });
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
      }
    }

    findBestTarget(u, maxRange = Infinity) {
      let best = null, bestScore = Infinity;
      // Units first (unless giant/bomber prefers buildings!)
      const preferBuildings = u.type === "giant" || u.type === "bomber";
      if (!preferBuildings) {
        this.units.forEach((other) => {
          if (other.team === u.team || other.hp <= 0) return;
          const d = Math.hypot(other.x - u.x, other.y - u.y);
          if (d <= maxRange && d < bestScore) { bestScore = d; best = other; }
        });
      }
      if (best && bestScore <= (u.team === "player" && this.mode === "home" ? 4.2 : 2.6)) return best;

      // Buildings
      this.buildings.forEach((b) => {
        if (b.team === u.team || b.hp <= 0) return;
        const d = Math.hypot(b.x - u.x, b.y - u.y);
        const priority = b.type === "keep" ? d * 0.92 : (b.type === "wall" ? d * 1.45 : d);
        if (d <= maxRange && priority < bestScore) { bestScore = priority; best = b; }
      });

      if (!best && preferBuildings) {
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
      u.facing = dx >= 0 ? 1 : -1;
      u.x += (dx / d) * u.speed * dt;
      u.y += (dy / d) * u.speed * dt;
    }

    chaseWithAStar(u, tgt, dt) {
      u.pathCd = (u.pathCd || 0) - dt;
      if (u.pathCd <= 0 || !u.path.length) {
        u.pathCd = 0.65;
        const gx = Math.floor(tgt.x), gy = Math.floor(tgt.y);
        u.path = P.findPath(this.cols, this.rows, Math.floor(u.x), Math.floor(u.y), gx, gy, this.costFnFor(u.team), true);
      }
      if (u.path.length > 0) {
        const wp = u.path[0];
        const wx = wp.x + 0.5, wy = wp.y + 0.5;
        // If blocked by an enemy wall right ahead, attack it immediately!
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
      const isCrit = u.team === "player" && this.hasPerk("crit_blade") && Math.random() < 0.28;
      let dmg = Math.round(u.dmg * (isCrit ? 1.85 : 1));
      const isBuilding = !!tgt.gx || tgt.type === "keep" || tgt.type === "wall" || tgt.type === "mine" || tgt.type === "archer" || tgt.type === "cannon" || tgt.type === "barracks";
      if (isBuilding && u.siege > 1) dmg = Math.round(dmg * u.siege);

      if (u.type === "archer") {
        A.bow();
        this.fireProjectile("arrow", u.team, u.x, u.y - 0.2, tgt.x, tgt.y, dmg, 0, isBuilding ? null : tgt);
      } else if (u.type === "mage") {
        A.magic();
        const boom = dmg * (u.team === "player" && this.hasPerk("big_boom") ? 1.45 : 1);
        this.fireProjectile("fire", u.team, u.x, u.y - 0.25, tgt.x, tgt.y, Math.round(boom), u.splash || 1.0, null);
      } else {
        A.sword();
        if (isBuilding) this.damageBuilding(tgt, dmg);
        else this.damageUnit(tgt, dmg, isCrit);
      }
    }

    resolveProjectile(pr) {
      if (pr.splash > 0) {
        this.spawnDust(pr.tx, pr.ty, pr.kind === "cannon" ? 18 : 14, pr.kind === "fire" ? "#ff9b42" : "#ffcf6e");
        this.shake = Math.max(this.shake, pr.kind === "cannon" ? 0.26 : 0.14);
        this.units.forEach((u) => {
          if (u.team === pr.team || u.hp <= 0) return;
          if (Math.hypot(u.x - pr.tx, u.y - pr.ty) <= pr.splash) this.damageUnit(u, pr.dmg, false);
        });
        this.buildings.forEach((b) => {
          if (b.team === pr.team || b.hp <= 0) return;
          if (Math.hypot(b.x - pr.tx, b.y - pr.ty) <= pr.splash + 0.25) this.damageBuilding(b, Math.round(pr.dmg * 0.85));
        });
      } else if (pr.targetRef && pr.targetRef.hp > 0) {
        this.damageUnit(pr.targetRef, pr.dmg, false);
      } else {
        // Fallback nearest enemy at impact point
        let hit = null, bd = 0.85;
        this.units.forEach((u) => {
          if (u.team === pr.team || u.hp <= 0) return;
          const d = Math.hypot(u.x - pr.tx, u.y - pr.ty);
          if (d < bd) { bd = d; hit = u; }
        });
        if (hit) this.damageUnit(hit, pr.dmg, false);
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
