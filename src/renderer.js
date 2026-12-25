/* Crownvale v5 — Handcrafted Organic 2.5D Fantasy Archipelago Renderer
 * Offscreen-cached organic island terrain (ZERO checkerboard!), golden beaches, coral reefs,
 * stratified cliffs with animated waterfall, fishing boat & sailing caravel, Ancient Sunstone Ruin,
 * 4 tree species, true Lv.1->5 building evolution, chimney smoke, butterflies, roaming Guardians,
 * and hidden-until-build construction grid!
 */
(function (root) {
  "use strict";

  const M = root.CV_MAPS;
  const SP = root.CV_SPRITES;

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  // Deterministic pseudo-random helper for painterly organic placement
  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  class Renderer {
    constructor(canvas, sim) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.sim = sim;
      this.baseTileSize = 60;
      this.tileSize = 60;
      this.zoom = 1.0;
      this.camX = sim.cols / 2;
      this.camY = sim.rows / 2;
      this.offsetX = 0;
      this.offsetY = 0;
      this.dpr = 1;
      this.hoverTile = null;
      this.selectedTile = null;
      this.placingType = null;
      this.movingBuilding = null;

      // Offscreen terrain cache for buttery-smooth mobile 60fps!
      this.terrainCache = document.createElement("canvas");
      this.cacheKey = "";
      this.resize(true);
    }

    resize(resetCam = false) {
      const qual = (this.sim.save.settings && this.sim.save.settings.quality) || "high";
      this.dpr = Math.min(qual === "balanced" ? 1.5 : 2, window.devicePixelRatio || 1);
      const w = this.canvas.clientWidth || window.innerWidth;
      const h = this.canvas.clientHeight || window.innerHeight;
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.viewW = w;
      this.viewH = h;

      const portrait = w < h;
      if (this.sim.immersive) {
        // Fill 100.0% of all four screen edges (zero ocean, zero empty margins!)
        const cover = Math.max(w / this.sim.cols, h / this.sim.rows);
        this.baseTileSize = Math.max(24, Math.min(120, cover));
      } else {
        const padX = portrait ? 8 : 36;
        const padTop = portrait ? 68 : 66;
        const padBot = portrait ? 78 : 82;
        const availW = Math.max(200, w - padX * 2);
        const availH = Math.max(200, h - padTop - padBot);
        const fitBoth = Math.min(availW / this.sim.cols, availH / this.sim.rows);
        this.baseTileSize = portrait ? Math.max(20, fitBoth * 0.96) : Math.max(26, Math.min(84, fitBoth));
      }
      if (resetCam) {
        this.zoom = 1.0;
        this.camX = this.sim.cols / 2;
        this.camY = this.sim.rows / 2;
      }
      this.updateProjection();
    }

    updateProjection() {
      const minZoom = this.sim.immersive ? this.baseTileSize : 20;
      this.tileSize = Math.max(minZoom, Math.min(140, this.baseTileSize * this.zoom));
      const mapW = this.sim.cols * this.tileSize;
      const mapH = this.sim.rows * this.tileSize;
      if (this.sim.immersive) {
        // Never allow panning past terrain edges into empty void!
        const halfW = this.viewW / (2 * this.tileSize);
        const halfH = this.viewH / (2 * this.tileSize);
        const cx = this.sim.cols / 2, cy = this.sim.rows / 2;
        const maxPanX = Math.max(0, mapW / (2 * this.tileSize) - halfW);
        const maxPanY = Math.max(0, mapH / (2 * this.tileSize) - halfH);
        this.camX = Math.max(cx - maxPanX, Math.min(cx + maxPanX, this.camX));
        this.camY = Math.max(cy - maxPanY, Math.min(cy + maxPanY, this.camY));
      } else {
        const maxPanX = Math.max(0, (mapW - this.viewW) / (2 * this.tileSize) + 1.4);
        const maxPanY = Math.max(0, (mapH - this.viewH) / (2 * this.tileSize) + 1.2);
        const cx = this.sim.cols / 2, cy = this.sim.rows / 2;
        this.camX = Math.max(cx - maxPanX, Math.min(cx + maxPanX, this.camX));
        this.camY = Math.max(cy - maxPanY, Math.min(cy + maxPanY, this.camY));
      }
      this.offsetX = Math.round(this.viewW / 2 - this.camX * this.tileSize);
      this.offsetY = Math.round(this.viewH / 2 - this.camY * this.tileSize);
    }

    panBy(dxPx, dyPx) { this.camX -= dxPx / this.tileSize; this.camY -= dyPx / this.tileSize; this.updateProjection(); }
    zoomBy(mult) { this.zoom = Math.max(this.sim.immersive ? 1.0 : 0.55, Math.min(2.2, this.zoom * mult)); this.updateProjection(); }
    recenter() { this.camX = this.sim.cols / 2; this.camY = this.sim.rows / 2; this.zoom = 1.0; this.updateProjection(); }
    screenToGrid(sx, sy) {
      const gx = (sx - this.offsetX) / this.tileSize, gy = (sy - this.offsetY) / this.tileSize;
      return { x: gx, y: gy, gx: Math.floor(gx), gy: Math.floor(gy) };
    }
    gridToScreen(gx, gy) { return { x: this.offsetX + gx * this.tileSize, y: this.offsetY + gy * this.tileSize }; }

    currentBiome() {
      const s = this.sim;
      if (s.mode === "raid" && s.raidBase) {
        if (s.raidBase.id === "r4") return "volcanic";
        if (s.raidBase.id === "r5") return "capital";
        if (s.raidBase.id === "r3") return "highland";
        if (s.raidBase.id === "r2") return "forest";
        if (s.raidBase.id === "r1") return "meadow";
      }
      if (s.battlefield && s.battlefield.biome) return s.battlefield.biome;
      return "meadow";
    }

    // Trace organic rounded island outline so there are NO square checkerboard edges!
    traceIslandBlob(ctx, ts, pad, seed = 1) {
      const cx = (this.sim.cols * ts) / 2;
      const cy = (this.sim.rows * ts) / 2;
      const rx = (this.sim.cols - 1.9) * ts * 0.5 + pad;
      const ry = (this.sim.rows - 1.65) * ts * 0.5 + pad;
      const steps = 48;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wob = 1 + Math.sin(a * 4 + seed) * 0.032 + Math.cos(a * 7 - seed * 0.8) * 0.022 + Math.sin(a * 3) * 0.018;
        // Gently flatter top/bottom for readable harbors & roads
        const squircleX = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.72);
        const squircleY = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.76);
        const px = cx + squircleX * rx * wob;
        const py = cy + squircleY * ry * wob;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    ensureTerrainCache(biome, keepLv) {
      const ts = 64; // crisp fixed logical unit scaled smoothly at draw time
      const bfId = this.sim.battlefield ? this.sim.battlefield.id : "emerald";
      const imm = !!this.sim.immersive;
      const key = `${imm ? `IMP_${this.sim.cols}x${this.sim.rows}` : "NORM"}_${this.sim.mode}_${this.sim.raidBase ? this.sim.raidBase.id : bfId}_${biome}_${keepLv >= 3 ? 3 : keepLv}`;
      if (this.cacheKey === key) return;
      this.cacheKey = key;

      const pad = imm ? 0 : 42;
      const w = this.sim.cols * ts + pad * 2;
      const h = this.sim.rows * ts + pad * 2;
      this.terrainCache.width = w;
      this.terrainCache.height = h;
      const ctx = this.terrainCache.getContext("2d");
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(pad, pad);

      const palettes = {
        meadow:   { reef: "rgba(56,220,232,0.28)", sand: "#e9d49d", base: "#5da642", hi: "#82c952", mid: "#6fb748", deep: "#437d32", cliff1: "#8f7556", cliff2: "#6b543c", cliff3: "#483728", road: "#dcc18b", roadEdge: "#a68552" },
        emerald:  { reef: "rgba(52,211,153,0.26)", sand: "#dfd0a0", base: "#4d913c", hi: "#74b84f", mid: "#5c9e44", deep: "#34692b", cliff1: "#7d694f", cliff2: "#5c4b37", cliff3: "#3d3123", road: "#d4b883", roadEdge: "#967948" },
        forest:   { reef: "rgba(45,190,195,0.25)", sand: "#d9c796", base: "#46823a", hi: "#6ca64f", mid: "#569343", deep: "#315e2a", cliff1: "#706250", cliff2: "#54483a", cliff3: "#383026", road: "#c7b183", roadEdge: "#8a754b" },
        frozen:   { reef: "rgba(186,230,253,0.42)", sand: "#cbd5e1", base: "#dbeafe", hi: "#f8fafc", mid: "#e2eef8", deep: "#b9d4ec", cliff1: "#64748b", cliff2: "#475569", cliff3: "#2e3d4f", road: "#93c5fd", roadEdge: "#476a8c" },
        desert:   { reef: "rgba(56,189,248,0.26)", sand: "#f3d59c", base: "#dfb16b", hi: "#f0cc8b", mid: "#d9a864", deep: "#b58240", cliff1: "#a66d3f", cliff2: "#82512c", cliff3: "#59351a", road: "#f5e6c8", roadEdge: "#b08954" },
        highland: { reef: "rgba(80,175,205,0.24)", sand: "#cbbda3", base: "#5b8550", hi: "#7ba668", mid: "#6b955a", deep: "#3d5e35", cliff1: "#747c87", cliff2: "#565d66", cliff3: "#383d45", road: "#b8b2a6", roadEdge: "#6e6960" },
        volcanic: { reef: "rgba(249,115,22,0.28)", sand: "#69463b", base: "#4a3630", hi: "#63463d", mid: "#4d3832", deep: "#2e201c", cliff1: "#3d2c27", cliff2: "#291c18", cliff3: "#170f0d", road: "#807067", roadEdge: "#c2410c" },
        ash:      { reef: "rgba(249,115,22,0.16)", sand: "#9e7e5c", base: "#665242", hi: "#856a52", mid: "#735c49", deep: "#47372b", cliff1: "#4d3c34", cliff2: "#362923", cliff3: "#211915", road: "#8a7768", roadEdge: "#4f4137" },
        haunted:  { reef: "rgba(129,140,248,0.24)", sand: "#5b6472", base: "#32473e", hi: "#476156", mid: "#364c42", deep: "#1e2e28", cliff1: "#38324a", cliff2: "#262133", cliff3: "#161221", road: "#7c748a", roadEdge: "#433d52" },
        coastal:  { reef: "rgba(103,232,249,0.34)", sand: "#f2dfB3", base: "#61a84a", hi: "#86cc5e", mid: "#6db352", deep: "#437d35", cliff1: "#7f8691", cliff2: "#5e6570", cliff3: "#3d434d", road: "#e3d6bc", roadEdge: "#9c8f76" },
        ruins:    { reef: "rgba(45,212,191,0.24)", sand: "#bfb8a0", base: "#4f785d", hi: "#6a9677", mid: "#568063", deep: "#34523f", cliff1: "#5d6669", cliff2: "#444c4f", cliff3: "#292f30", road: "#cfc7b4", roadEdge: "#7a7465" },
        capital:  { reef: "rgba(250,204,21,0.22)", sand: "#d9c394", base: "#4d734b", hi: "#6d9666", mid: "#547d50", deep: "#324f31", cliff1: "#595266", cliff2: "#403b4d", cliff3: "#262230", road: "#e5dcc6", roadEdge: "#a3915d" },
        storm:    { reef: "rgba(139,92,246,0.2)",  sand: "#8d9aa6", base: "#3e5f66", hi: "#558087", mid: "#476e75", deep: "#284045", cliff1: "#465161", cliff2: "#313a47", cliff3: "#1e242e", road: "#7c8894", roadEdge: "#414a54" }
      };
      const pal = palettes[biome] || palettes.meadow;
      const seed = biome === "meadow" ? 1.2 : (biome === "ash" ? 4.4 : 2.8);

      if (imm) {
        // FULL EDGE-TO-EDGE LANDSCAPE BATTLEFIELD (no ocean, no beach, natural cliff/forest/mountain perimeter!)
        ctx.save();
        const bgGrad = ctx.createRadialGradient(this.sim.cols * ts * 0.42, this.sim.rows * ts * 0.42, ts * 1.5, this.sim.cols * ts * 0.5, this.sim.rows * ts * 0.5, Math.max(w, h) * 0.65);
        bgGrad.addColorStop(0, pal.hi);
        bgGrad.addColorStop(0.6, pal.mid);
        bgGrad.addColorStop(1, pal.deep);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Biome terrain elevation bands & ridges around perimeter edges
        for (let gy = 0; gy < this.sim.rows; gy++) {
          for (let gx = 0; gx < this.sim.cols; gx++) {
            const isRim = (gx === 0 || gx === this.sim.cols - 1 || gy === 0 || gy === this.sim.rows - 1);
            if (isRim && this.sim.getTile(gx, gy) !== "S" && this.sim.getTile(gx, gy) !== "R") {
              ctx.fillStyle = pal.cliff2;
              ctx.fillRect(gx * ts, gy * ts, ts + 1, ts + 1);
              ctx.fillStyle = pal.cliff1;
              rr(ctx, gx * ts + 4, gy * ts + 4, ts - 8, ts - 10, 10);
              ctx.fill();
              ctx.fillStyle = pal.deep;
              ctx.beginPath();
              ctx.arc(gx * ts + ts * 0.5, gy * ts + ts * 0.48, ts * 0.34, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      } else {
        // 1. Submerged coral shallows shelf
        ctx.fillStyle = pal.reef;
        this.traceIslandBlob(ctx, ts, ts * 0.65, seed);
        ctx.fill();

        // 2. Stratified rocky cliff drop underneath island
        ctx.save();
        ctx.translate(0, ts * 0.34);
        ctx.fillStyle = pal.cliff3;
        this.traceIslandBlob(ctx, ts, ts * 0.14, seed);
        ctx.fill();
        ctx.translate(0, -ts * 0.1);
        ctx.fillStyle = pal.cliff2;
        this.traceIslandBlob(ctx, ts, ts * 0.14, seed);
        ctx.fill();
        ctx.translate(0, -ts * 0.11);
        ctx.fillStyle = pal.cliff1;
        this.traceIslandBlob(ctx, ts, ts * 0.14, seed);
        ctx.fill();
        ctx.restore();

        // 3. Golden sandy beach rim
        ctx.fillStyle = pal.sand;
        this.traceIslandBlob(ctx, ts, ts * 0.13, seed);
        ctx.fill();

        // 4. Main organic painted meadow plateau (clipped for soft washes & textures!)
        ctx.save();
        this.traceIslandBlob(ctx, ts, -ts * 0.04, seed);
        ctx.clip();

        const bgGrad = ctx.createRadialGradient(this.sim.cols * ts * 0.35, this.sim.rows * ts * 0.25, ts, this.sim.cols * ts * 0.5, this.sim.rows * ts * 0.5, this.sim.cols * ts * 0.58);
        bgGrad.addColorStop(0, pal.hi);
        bgGrad.addColorStop(0.55, pal.mid);
        bgGrad.addColorStop(1, pal.deep);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(-pad, -pad, w, h);
      }

      // Soft painterly meadow patches (NO sharp square edges!)
      for (let i = 0; i < 48; i++) {
        const px = hash(i * 3.1) * this.sim.cols * ts;
        const py = hash(i * 5.7 + 9) * this.sim.rows * ts;
        const rx = ts * (0.6 + hash(i * 7.3) * 1.15);
        const ry = rx * (0.55 + hash(i * 2.1) * 0.25);
        ctx.fillStyle = i % 3 === 0 ? "rgba(218,255,145,0.14)" : (i % 3 === 1 ? "rgba(26,64,22,0.11)" : "rgba(255,236,170,0.08)");
        ctx.beginPath(); ctx.ellipse(px, py, rx, ry, hash(i) * Math.PI, 0, Math.PI * 2); ctx.fill();
      }

      // Soft grassy wildflower clusters & mossy coastal boulders
      for (let i = 0; i < 65; i++) {
        const gx = 1.4 + hash(i * 11.3) * (this.sim.cols - 2.8);
        const gy = 1.2 + hash(i * 13.7) * (this.sim.rows - 2.4);
        if (this.sim.getTile(Math.floor(gx), Math.floor(gy)) === "R") continue;
        const px = gx * ts, py = gy * ts;
        if (i % 5 === 0) {
          ctx.fillStyle = "rgba(88,100,108,0.52)";
          ctx.beginPath(); ctx.ellipse(px, py, ts * 0.16, ts * 0.1, 0.2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "rgba(218,230,220,0.28)";
          ctx.beginPath(); ctx.ellipse(px - 3, py - 2, ts * 0.08, ts * 0.04, 0.2, 0, Math.PI * 2); ctx.fill();
        } else if (i % 2 === 0) {
          ctx.fillStyle = i % 4 === 0 ? "#fef3c7" : "#fff";
          ctx.beginPath(); ctx.arc(px, py, 2.8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#facc15";
          ctx.beginPath(); ctx.arc(px + 6, py + 4, 2.1, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = "rgba(32,72,24,0.4)";
          ctx.fillRect(px, py, 2, 7); ctx.fillRect(px + 4, py - 2, 2, 9);
        }
      }

      // Organic continuous worn-dirt & cobblestone pathways (connected across adjacent 'R' tiles!)
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const drawRoadLayer = (color, width) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let gy = 0; gy < this.sim.rows; gy++) {
          for (let gx = 0; gx < this.sim.cols; gx++) {
            if (this.sim.getTile(gx, gy) !== "R") continue;
            const cx = (gx + 0.5) * ts, cy = (gy + 0.5) * ts;
            if (this.sim.getTile(gx + 1, gy) === "R" || this.sim.getTile(gx + 1, gy) === "S") {
              ctx.moveTo(cx, cy); ctx.lineTo(cx + ts, cy);
            }
            if (this.sim.getTile(gx, gy + 1) === "R" || this.sim.getTile(gx, gy + 1) === "S") {
              ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + ts);
            }
            if (this.sim.getTile(gx - 1, gy) === "S") {
              ctx.moveTo(cx, cy); ctx.lineTo(cx - ts, cy);
            }
            if (this.sim.getTile(gx, gy - 1) === "S") {
              ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - ts);
            }
          }
        }
        ctx.stroke();
      };
      drawRoadLayer(pal.roadEdge, ts * 0.88);
      drawRoadLayer(pal.road, ts * 0.72);
      // Soft speckled flagstone highlights along the continuous road
      for (let gy = 0; gy < this.sim.rows; gy++) {
        for (let gx = 0; gx < this.sim.cols; gx++) {
          if (this.sim.getTile(gx, gy) !== "R") continue;
          const cx = (gx + 0.5) * ts, cy = (gy + 0.5) * ts;
          ctx.fillStyle = "rgba(255,248,225,0.28)";
          rr(ctx, cx - ts * 0.24, cy - ts * 0.16, ts * 0.2, ts * 0.14, 5); ctx.fill();
          rr(ctx, cx + ts * 0.06, cy + ts * 0.08, ts * 0.22, ts * 0.13, 5); ctx.fill();
          ctx.fillStyle = "rgba(110,82,42,0.12)";
          rr(ctx, cx + ts * 0.05, cy - ts * 0.22, ts * 0.16, ts * 0.11, 4); ctx.fill();
        }
      }

      // Evolving Royal Courtyard Plaza around dynamic Keep position!
      const keepEnt = this.sim.getKeep ? this.sim.getKeep("player") : null;
      if (this.sim.mode === "home" && keepEnt && (keepLv >= 2 || imm)) {
        const kx = keepEnt.x * ts, ky = keepEnt.y * ts;
        ctx.fillStyle = "rgba(235,222,190,0.88)";
        ctx.strokeStyle = keepLv >= 3 ? "rgba(217,119,6,0.65)" : "rgba(120,104,80,0.5)";
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(kx, ky, ts * 1.55, ts * 1.32, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (keepLv >= 3) {
          ctx.strokeStyle = "rgba(250,204,21,0.55)";
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.ellipse(kx, ky, ts * 1.24, ts * 1.04, 0, 0, Math.PI * 2); ctx.stroke();
        }
      }

      if (imm) {
        // Subtle recessed stone tower build-pads right beside chokepoint bends!
        (this.sim.buildPads || []).forEach((bp) => {
          const px = (bp.x + 0.5) * ts, py = (bp.y + 0.5) * ts;
          ctx.fillStyle = "rgba(241,245,249,0.22)";
          ctx.strokeStyle = "rgba(250,204,21,0.45)";
          ctx.lineWidth = 2;
          rr(ctx, px - ts * 0.4, py - ts * 0.4, ts * 0.8, ts * 0.8, 9);
          ctx.fill(); ctx.stroke();
          ctx.strokeStyle = "rgba(255,255,255,0.28)";
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(px, py, ts * 0.22, 0, Math.PI * 2); ctx.stroke();
        });
        // Stone Enemy Portal Gateways along 'S' spawn points (NO ocean docks!)
        for (let gy = 0; gy < this.sim.rows; gy++) {
          for (let gx = 0; gx < this.sim.cols; gx++) {
            if (this.sim.getTile(gx, gy) !== "S") continue;
            const x = gx * ts, y = gy * ts;
            ctx.fillStyle = "rgba(225,29,72,0.26)";
            rr(ctx, x + 3, y + 3, ts - 6, ts - 6, 8); ctx.fill();
            ctx.fillStyle = pal.cliff2;
            ctx.fillRect(x + 4, y + 2, 10, ts - 4);
            ctx.fillStyle = "#e11d48";
            ctx.beginPath(); ctx.moveTo(x + 14, y + 10); ctx.lineTo(x + 36, y + 18); ctx.lineTo(x + 14, y + 26); ctx.closePath(); ctx.fill();
          }
        }
        ctx.restore();
      } else {
        // Ancient Sunstone Ruin landmark in the northwest grove + Golden Wheat Farm + Stream feeding southern waterfall!
        if (this.sim.mode === "home") {
          ctx.fillStyle = "rgba(42,88,36,0.22)";
          ctx.beginPath(); ctx.ellipse(2.6 * ts, 2.55 * ts, ts * 1.35, ts * 0.78, -0.1, 0, Math.PI * 2); ctx.fill();
          const rx = 2.6 * ts, ry = 2.5 * ts;
          ctx.fillStyle = "rgba(20,38,24,0.28)";
          ctx.beginPath(); ctx.ellipse(rx, ry + ts * 0.18, ts * 0.72, ts * 0.34, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#9ca3af";
          rr(ctx, rx - ts * 0.45, ry - ts * 0.48, ts * 0.18, ts * 0.56, 3); ctx.fill();
          rr(ctx, rx + ts * 0.27, ry - ts * 0.42, ts * 0.18, ts * 0.5, 3); ctx.fill();
          ctx.fillStyle = "#cbd5e1";
          rr(ctx, rx - ts * 0.52, ry - ts * 0.62, ts * 1.04, ts * 0.16, 4); ctx.fill();
          ctx.fillStyle = "rgba(56,189,248,0.65)";
          ctx.beginPath(); ctx.arc(rx, ry - ts * 0.54, 4, 0, Math.PI * 2); ctx.fill();

          ctx.save();
          ctx.strokeStyle = "#38bdf8";
          ctx.lineCap = "round";
          ctx.lineWidth = ts * 0.42;
          ctx.beginPath();
          ctx.moveTo(3.4 * ts, 5.2 * ts);
          ctx.quadraticCurveTo(3.8 * ts, 7.1 * ts, 4.2 * ts, 9.1 * ts);
          ctx.stroke();
          ctx.strokeStyle = "rgba(224,242,254,0.45)";
          ctx.lineWidth = ts * 0.14;
          ctx.beginPath();
          ctx.moveTo(3.4 * ts, 5.2 * ts);
          ctx.quadraticCurveTo(3.8 * ts, 7.1 * ts, 4.2 * ts, 9.1 * ts);
          ctx.stroke();
          ctx.fillStyle = "#7c4a26";
          ctx.strokeStyle = "#3b2312";
          ctx.lineWidth = 2;
          rr(ctx, 3.4 * ts, 6.72 * ts, ts * 0.85, ts * 0.42, 6); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#a66f3e";
          for (let i = 0; i < 4; i++) ctx.fillRect(3.48 * ts + i * ts * 0.18, 6.76 * ts, ts * 0.12, ts * 0.34);
          ctx.restore();

          const fx = 12.12 * ts, fy = 6.02 * ts, fw = ts * 1.65, fh = ts * 1.12;
          ctx.fillStyle = "#6e4e2d";
          ctx.strokeStyle = "#4d351c";
          ctx.lineWidth = 3;
          rr(ctx, fx, fy, fw, fh, 10); ctx.fill(); ctx.stroke();
          for (let row = 0; row < 4; row++) {
            ctx.fillStyle = row % 2 === 0 ? "#facc15" : "#eab308";
            for (let col = 0; col < 7; col++) {
              const wx = fx + 14 + col * (fw - 28) / 6;
              const wy = fy + 12 + row * (fh - 24) / 3;
              ctx.beginPath(); ctx.ellipse(wx, wy, 6, 4, 0.25, 0, Math.PI * 2); ctx.fill();
            }
          }
          ctx.fillStyle = "#5c3a1e";
          for (let i = 0; i <= 4; i++) {
            ctx.fillRect(fx + i * (fw / 4) - 3, fy - 5, 6, 10);
            ctx.fillRect(fx + i * (fw / 4) - 3, fy + fh - 5, 6, 10);
          }
        }

        ctx.fillStyle = pal.deep;
        for (let i = 0; i < 14; i++) {
          const vx = (2.2 + i * 0.9) * ts;
          const vy = (this.sim.rows - 1.05) * ts;
          ctx.beginPath(); ctx.arc(vx, vy, ts * 0.16, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();

        for (let gy = 0; gy < this.sim.rows; gy++) {
          for (let gx = 0; gx < this.sim.cols; gx++) {
            if (this.sim.getTile(gx, gy) !== "S") continue;
            const x = gx * ts, y = gy * ts;
            ctx.fillStyle = "rgba(8,36,52,0.4)";
            rr(ctx, x + 2, y + 6, ts - 4, ts - 2, 6); ctx.fill();
            ctx.fillStyle = "#6e4323";
            rr(ctx, x + 4, y + 2, ts - 8, ts - 4, 5); ctx.fill();
            ctx.fillStyle = "#a66f3e";
            for (let p = 0; p < 5; p++) ctx.fillRect(x + 7, y + 5 + p * (ts / 5.2), ts - 14, ts / 7.5);
            ctx.fillStyle = "#4d2f18";
            ctx.beginPath(); ctx.arc(x + 9, y + 9, 4, 0, Math.PI * 2); ctx.arc(x + ts - 9, y + 9, 4, 0, Math.PI * 2);
            ctx.arc(x + 9, y + ts - 9, 4, 0, Math.PI * 2); ctx.arc(x + ts - 9, y + ts - 9, 4, 0, Math.PI * 2); ctx.fill();
          }
        }

        ctx.strokeStyle = "rgba(255,255,240,0.22)";
        ctx.lineWidth = 3;
        this.traceIslandBlob(ctx, ts, -ts * 0.04, seed);
        ctx.stroke();
      }

      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      const s = this.sim;
      const ts = this.tileSize;
      const settings = s.save.settings || {};
      const reduced = !!settings.reducedMotion;
      const balanced = settings.quality === "balanced";
      const t = reduced ? Math.floor(s.time * 4) / 4 : s.time;
      const keep = s.getKeep("player");
      const keepLv = keep ? keep.lv : 1;
      const biome = this.currentBiome();

      const dtPhase = s.dayTime || 0.14;
      const nightAmt = dtPhase < 0.42 ? 0 : (dtPhase < 0.62 ? (dtPhase - 0.42) / 0.2 : (dtPhase < 0.85 ? 1 : (1 - dtPhase) / 0.15));
      const duskAmt = dtPhase >= 0.36 && dtPhase <= 0.66 ? Math.sin(((dtPhase - 0.36) / 0.3) * Math.PI) : 0;

      this.ensureTerrainCache(biome, keepLv);

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      if (s.shake > 0.01 && !reduced) {
        const mag = s.shake * s.shake * 9;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      const imm = !!s.immersive;
      if (imm) {
        // Fill background strictly with matching biome earth color (zero blue ocean flash!)
        const edgeBg = { meadow: "#437d32", emerald: "#34692b", forest: "#315e2a", frozen: "#b9d4ec", desert: "#b58240", highland: "#3d5e35", volcanic: "#2e201c", ash: "#47372b", haunted: "#1e2e28", coastal: "#437d35", ruins: "#34523f", capital: "#324f31", storm: "#284045" };
        ctx.fillStyle = edgeBg[biome] || "#34692b";
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      } else {
        // 1. Rich Sunlit-to-Twilight Ocean Backdrop
        const seaGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
        seaGrad.addColorStop(0, nightAmt > 0.5 ? "#123f60" : "#1ca0cc");
        seaGrad.addColorStop(0.55, nightAmt > 0.5 ? "#0d2d47" : "#12759e");
        seaGrad.addColorStop(1, nightAmt > 0.5 ? "#091e30" : "#0b4e6e");
        ctx.fillStyle = seaGrad;
        ctx.fillRect(0, 0, this.viewW, this.viewH);

        // Gentle ocean wave glints
        ctx.strokeStyle = `rgba(255,255,255,${nightAmt > 0.5 ? 0.08 : 0.16})`;
        ctx.lineWidth = 2;
        const glintCount = balanced ? 14 : 28;
        for (let i = 0; i < glintCount; i++) {
          const wx = ((i * 173 + t * (14 + (i % 4) * 5)) % (this.viewW + 140)) - 70;
          const wy = (i * 97) % this.viewH;
          const wl = 24 + (i % 5) * 16;
          ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + wl * 0.5, wy - 4, wx + wl, wy); ctx.stroke();
        }

        // Merchant caravel ship cruising across the sea horizon!
        if (s.ship) this.drawShip(s.ship, t);
      }

      // Soft drifting cloud shadows
      if (!balanced) {
        ctx.fillStyle = imm ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.12)";
        for (let c = 0; c < 4; c++) {
          const cx = ((c * 340 + t * (11 + c * 3)) % (this.viewW + 260)) - 130;
          const cy = 90 + c * (this.viewH * 0.22);
          ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.arc(cx + 28, cy + 6, 26, 0, Math.PI * 2); ctx.arc(cx - 26, cy + 8, 22, 0, Math.PI * 2); ctx.fill();
        }
      }

      const scale = ts / 64;
      if (!imm) {
        ctx.save();
        ctx.translate(this.offsetX, this.offsetY);
        ctx.scale(scale, scale);
        ctx.fillStyle = `rgba(220,250,255,${0.26 + Math.sin(t * 2.1) * 0.08})`;
        this.traceIslandBlob(ctx, 64, 15 + Math.sin(t * 2.1) * 4, biome === "meadow" ? 1.2 : (biome === "ash" ? 4.4 : 2.8));
        ctx.fill();
        ctx.restore();
      }

      // 2. Blit Offscreen Painted Terrain Cache!
      const padPx = (imm ? 0 : 42) * scale;
      ctx.drawImage(this.terrainCache, this.offsetX - padPx, this.offsetY - padPx, this.terrainCache.width * scale, this.terrainCache.height * scale);

      if (!imm) {
        this.drawWaterfall(4.2, 8.95, t);
        this.drawFishingBoat(8.75, 9.25, t, nightAmt);
        if (s.mode === "home") this.drawWindmill(12.95, 5.75, t);
      }
      // Scorched rubble scars under destroyed buildings
      s.buildings.forEach((b) => {
        if (b.hp > 0) return;
        const rx = this.offsetX + b.x * ts, ry = this.offsetY + b.y * ts;
        ctx.fillStyle = "rgba(30,24,20,0.48)";
        ctx.beginPath(); ctx.ellipse(rx, ry + ts * 0.08, ts * 0.42, ts * 0.22, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(120,113,108,0.68)";
        ctx.fillRect(rx - ts * 0.2, ry - ts * 0.05, ts * 0.16, ts * 0.12);
        ctx.fillRect(rx + ts * 0.06, ry + ts * 0.02, ts * 0.14, ts * 0.1);
      });

      // 5. Raid Outer Deployment Cyan Rim (ONLY in Raid Mode!)
      if (s.mode === "raid" && (s.phase === "raid_prep" || s.phase === "raid_active")) {
        for (let gy = 0; gy < s.rows; gy++) {
          for (let gx = 0; gx < s.cols; gx++) {
            if (!s.canDeployAt(gx, gy)) continue;
            const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
            ctx.fillStyle = `rgba(70,220,255,${0.22 + Math.sin(t * 4.5) * 0.08})`;
            rr(ctx, x + 3, y + 3, ts - 6, ts - 6, 7); ctx.fill();
            ctx.strokeStyle = "rgba(185,248,255,0.75)";
            ctx.lineWidth = 1.5; ctx.stroke();
          }
        }
      }

      // 6. Construction Grid — HIDDEN during normal play, revealed ONLY when placing or moving!
      const ghostType = this.movingBuilding ? this.movingBuilding.type : this.placingType;
      if (s.mode === "home" && ghostType) {
        ctx.save();
        for (let gy = 0; gy < s.rows; gy++) {
          for (let gx = 0; gx < s.cols; gx++) {
            if (s.getTile(gx, gy) !== "G") continue;
            const ok = s.canBuildAt(gx, gy);
            const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
            ctx.strokeStyle = ok ? "rgba(255,255,255,0.22)" : "rgba(248,113,113,0.18)";
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 2, y + 2, ts - 4, ts - 4);
          }
        }
        ctx.restore();
      }

      // 7. Boss Ground Telegraph Warning Rings (clear DODGE / INTERRUPT warning!)
      s.telegraphs.forEach((tg) => {
        const cx = this.offsetX + tg.x * ts, cy = this.offsetY + tg.y * ts;
        const p = Math.min(1, tg.t / tg.dur);
        ctx.save();
        ctx.fillStyle = `rgba(244,63,94,${0.14 + p * 0.24})`;
        ctx.beginPath(); ctx.arc(cx, cy, tg.r * ts, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = tg.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, tg.r * ts * p, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.arc(cx, cy, tg.r * ts, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = `800 ${Math.max(10, Math.round(ts * 0.22))}px "Space Grotesk", sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#fef08a";
        ctx.fillText(tg.ownerId ? "⚠ DODGE!" : "⚠", cx, cy - tg.r * ts * 0.35);
        ctx.restore();
      });

      // 8. Live A* Preview Paths during Home Build Mode
      if (s.mode === "home" && s.phase === "build" && s.previewPaths.length) {
        ctx.save();
        ctx.setLineDash([ts * 0.14, ts * 0.16]);
        ctx.lineDashOffset = -t * ts * 0.52;
        ctx.lineWidth = Math.max(1.5, ts * 0.036);
        ctx.strokeStyle = settings.colorblind ? "rgba(255,220,90,0.68)" : "rgba(255,105,95,0.40)";
        s.previewPaths.forEach((path) => {
          if (path.length < 2) return;
          ctx.beginPath();
          path.forEach((pt, idx) => {
            const px = this.offsetX + pt.x * ts, py = this.offsetY + pt.y * ts;
            if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          });
          ctx.stroke();
        });
        ctx.restore();
      }

      // 9. Placement Ghost (SQUARE tactical tile for buildings & Hero Platforms!) + Range Preview
      if (this.hoverTile && s.mode === "home" && ghostType) {
        const { gx, gy } = this.hoverTile;
        const ok = s.canBuildAt(gx, gy);
        const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
        const isHeroTile = ghostType === "hero_tile";
        ctx.fillStyle = ok ? (isHeroTile ? "rgba(56,189,248,0.34)" : "rgba(74,222,128,0.34)") : "rgba(248,113,113,0.38)";
        rr(ctx, x + 2, y + 2, ts - 4, ts - 4, isHeroTile ? 6 : 8); ctx.fill();
        ctx.strokeStyle = ok ? (isHeroTile ? "#38bdf8" : "#4ade80") : "#ef4444"; ctx.lineWidth = 2.8; ctx.stroke();
        if (isHeroTile) {
          // Corner bracket markers emphasizing square placement tile!
          ctx.strokeStyle = ok ? "#fef08a" : "#fca5a5"; ctx.lineWidth = 2.2;
          const cl = ts * 0.22;
          ctx.beginPath();
          ctx.moveTo(x + 2, y + 2 + cl); ctx.lineTo(x + 2, y + 2); ctx.lineTo(x + 2 + cl, y + 2);
          ctx.moveTo(x + ts - 2 - cl, y + 2); ctx.lineTo(x + ts - 2, y + 2); ctx.lineTo(x + ts - 2, y + 2 + cl);
          ctx.moveTo(x + 2, y + ts - 2 - cl); ctx.lineTo(x + 2, y + ts - 2); ctx.lineTo(x + 2 + cl, y + ts - 2);
          ctx.moveTo(x + ts - 2 - cl, y + ts - 2); ctx.lineTo(x + ts - 2, y + ts - 2); ctx.lineTo(x + ts - 2, y + ts - 2 - cl);
          ctx.stroke();
          const lv = this.movingBuilding ? (this.movingBuilding.lv || 1) : 1;
          const gRad = (M.BUILDINGS.hero_tile.guardRadius[Math.min(lv - 1, 2)] || 3.2) * ts;
          ctx.fillStyle = "rgba(56,189,248,0.12)"; ctx.strokeStyle = "rgba(125,211,252,0.82)"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x + ts * 0.5, y + ts * 0.5, gRad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else {
          const def = M.BUILDINGS[ghostType];
          if (def && def.range) {
            const rPx = (def.range[0] + s.academyBonusRange()) * ts;
            ctx.fillStyle = "rgba(255,240,145,0.1)"; ctx.strokeStyle = "rgba(255,240,145,0.7)"; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.arc(x + ts * 0.5, y + ts * 0.5, rPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
        }
      }
      if (this.selectedTile) {
        const { gx, gy } = this.selectedTile;
        const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
        const b = s.getBuildingAt(gx, gy);
        if (b && b.type === "hero_tile") {
          const sk = b.heroId ? s.heroSkillDef(b.heroId) : null;
          const gRad = ((M.BUILDINGS.hero_tile.guardRadius[Math.min(b.lv - 1, 2)] || 3.2) + ((sk && sk.rangeAdd) || 0)) * ts;
          ctx.fillStyle = "rgba(56,189,248,0.11)"; ctx.strokeStyle = "rgba(250,204,21,0.88)"; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(this.offsetX + b.x * ts, this.offsetY + b.y * ts, gRad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = "#fde047"; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(this.offsetX + b.x * ts, this.offsetY + b.y * ts, ts * 0.54, 0, Math.PI * 2); ctx.stroke();
        } else {
          ctx.strokeStyle = "#fde047"; ctx.lineWidth = 2.8;
          rr(ctx, x + 2, y + 2, ts - 4, ts - 4, 9); ctx.stroke();
          if (b) {
            const def = M.BUILDINGS[b.type];
            if (def && def.range) {
              let rng = def.range[Math.min(b.lv - 1, def.range.length - 1)] + (b.team === "player" ? s.academyBonusRange() : 0);
              if (b.type === "archer" && b.branch === "sniper") rng *= 1.35;
              ctx.fillStyle = "rgba(255,240,145,0.12)"; ctx.strokeStyle = "rgba(255,240,145,0.76)"; ctx.lineWidth = 2;
              ctx.beginPath(); ctx.arc(this.offsetX + b.x * ts, this.offsetY + b.y * ts, rng * ts, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
          }
        }
      }

      // 9b. Draw Circular Carved Stone Hero Platforms squarely underneath Heroes!
      if (s.mode === "home") {
        s.buildings.forEach((b) => {
          if (b.hp > 0 && b.type === "hero_tile") this.drawHeroPlatform(b, t, nightAmt);
        });
      }

      // Rally Flare flag
      if (s.raidRally) {
        const rx = this.offsetX + s.raidRally.x * ts, ry = this.offsetY + s.raidRally.y * ts;
        ctx.strokeStyle = "#fde047"; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(rx, ry, ts * (0.45 + Math.sin(t * 10) * 0.1), 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#fde047"; ctx.fillRect(rx - 1.5, ry - ts * 0.55, 3, ts * 0.55);
        ctx.beginPath(); ctx.moveTo(rx + 1, ry - ts * 0.55); ctx.lineTo(rx + ts * 0.3, ry - ts * 0.42); ctx.lineTo(rx + 1, ry - ts * 0.28); ctx.closePath(); ctx.fill();
      }

      // 10. Depth-Sorted Drawables (Guardians roam inside physical biome habitats!)
      const drawList = [];
      if (s.mode === "home") {
        const peds = s.activePedestalSpots ? s.activePedestalSpots() : (M.PEDESTAL_SPOTS || []);
        peds.forEach((sp, i) => {
          const gid = s.save.pedestals && s.save.pedestals[i];
          const g = gid ? s.guardianDef(gid) : null;
          drawList.push({ y: sp.y + 0.35, fn: () => this.drawPedestal(sp.x + 0.5, sp.y + 0.5, g, t + i * 1.4, gid ? s.guardianEvo(gid) : 1) });
        });
      } else if (s.mode === "raid" && s.raidBase && s.raidBase.stealGuardian) {
        const g = s.guardianDef(s.raidBase.stealGuardian);
        drawList.push({ y: 4.9, fn: () => this.drawPedestal(8.5, 4.5, g, t, 1) });
      }
      if (s.mode === "home") {
        const kp = s.getKeep ? s.getKeep("player") : null;
        const lx = kp ? kp.x : 7.5, ly = kp ? kp.y : 4.5;
        [{ x: lx - 1.4, y: ly - 1.4 }, { x: lx + 1.4, y: ly - 1.4 }, { x: lx - 1.4, y: ly + 1.4 }, { x: lx + 1.4, y: ly + 1.4 }].forEach((ln) => {
          drawList.push({ y: ln.y, fn: () => this.drawLantern(ln.x, ln.y, t, Math.max(nightAmt, duskAmt)) });
        });
        s.villagers.forEach((v) => drawList.push({ y: v.y, fn: () => this.drawVillager(v, t, nightAmt) }));
      }
      for (let gy = 0; gy < s.rows; gy++) {
        for (let gx = 0; gx < s.cols; gx++) {
          if (s.getTile(gx, gy) === "T") {
            const kind = (gx + gy) % 4; // 0: pine, 1: oak, 2: cypress, 3: blossom!
            drawList.push({ y: gy + 0.85, fn: () => this.drawTreeVariety(gx + 0.5, gy + 0.5, t + gx * 0.7 + gy, biome, kind) });
          }
        }
      }
      s.buildings.forEach((b) => { if (b.hp > 0 && b.type !== "hero_tile") drawList.push({ y: b.y, fn: () => this.drawBuilding(b, t, nightAmt) }); });
      s.units.forEach((u) => { if (u.hp > 0) drawList.push({ y: u.y, fn: () => this.drawUnit(u, t, settings.colorblind) }); });
      s.coins.forEach((c) => drawList.push({ y: c.y + 0.2, fn: () => this.drawCoin(c, t) }));
      drawList.sort((a, b) => a.y - b.y);
      drawList.forEach((d) => d.fn());

      // 11. Chimney Smoke Wisps
      if (s.smoke && !balanced) {
        s.smoke.forEach((sm) => {
          const a = (sm.life / sm.maxLife) * 0.42;
          ctx.fillStyle = `rgba(241,245,249,${a})`;
          ctx.beginPath(); ctx.arc(this.offsetX + sm.x * ts, this.offsetY + sm.y * ts, sm.r * ts, 0, Math.PI * 2); ctx.fill();
        });
      }

      // 12. Projectiles & Distinctive FX Arcs
      s.projectiles.forEach((pr) => this.drawProjectile(pr));
      s.fxArcs.forEach((fx) => {
        const a = Math.max(0, fx.life / fx.maxLife);
        ctx.save(); ctx.globalAlpha = a;
        if (fx.kind === "ring") {
          ctx.strokeStyle = fx.color; ctx.lineWidth = 4 * a + 1.5;
          ctx.beginPath(); ctx.arc(this.offsetX + fx.x * ts, this.offsetY + fx.y * ts, fx.r * ts * (1.05 - a * 0.45), 0, Math.PI * 2); ctx.stroke();
        } else if (fx.kind === "bolt") {
          const x1 = this.offsetX + fx.x1 * ts, y1 = this.offsetY + fx.y1 * ts;
          const x2 = this.offsetX + fx.x2 * ts, y2 = this.offsetY + fx.y2 * ts;
          const mx = (x1 + x2) / 2 + (Math.random() - 0.5) * 14, my = (y1 + y2) / 2 + (Math.random() - 0.5) * 14;
          ctx.strokeStyle = "#e0f2fe"; ctx.lineWidth = 4.5 * a;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(mx, my); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.strokeStyle = fx.color; ctx.lineWidth = 2.2 * a; ctx.stroke();
        }
        ctx.restore();
      });

      // 13. Particles & Butterflies & Birds
      s.particles.forEach((pt) => {
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = a; ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(this.offsetX + pt.x * ts, this.offsetY + pt.y * ts, pt.size * ts * (0.5 + a * 0.6), 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;

      if (s.butterflies && !balanced) {
        s.butterflies.forEach((bf) => {
          const bx = this.offsetX + bf.x * ts, by = this.offsetY + bf.y * ts;
          const wf = Math.abs(Math.sin(bf.phase * 2.4)) * 3.8 + 1;
          ctx.fillStyle = bf.color;
          ctx.beginPath(); ctx.ellipse(bx - 2, by, wf, 2.2, 0.3, 0, Math.PI * 2); ctx.ellipse(bx + 2, by, wf, 2.2, -0.3, 0, Math.PI * 2); ctx.fill();
        });
      }

      ctx.strokeStyle = nightAmt > 0.5 ? "rgba(226,232,240,0.62)" : "rgba(255,255,255,0.9)";
      ctx.lineWidth = 1.8;
      s.birds.forEach((b) => {
        const bx = this.offsetX + b.x * ts, by = this.offsetY + b.y * ts;
        const flap = Math.sin(b.phase) * 4;
        ctx.beginPath(); ctx.moveTo(bx - 7, by + flap); ctx.quadraticCurveTo(bx - 3, by - 4, bx, by); ctx.quadraticCurveTo(bx + 3, by - 4, bx + 7, by + flap); ctx.stroke();
      });

      // 14. Weather & Atmospheric Lighting
      if (!balanced && s.weather !== "clear") {
        if (s.weather === "petals") {
          ctx.fillStyle = "rgba(255,228,230,0.74)";
          for (let i = 0; i < 18; i++) {
            const px = ((i * 97 + t * 28) % (this.viewW + 40)) - 20;
            const py = ((i * 63 + t * 22) % (this.viewH + 40)) - 20;
            ctx.beginPath(); ctx.ellipse(px, py, 3.5, 2, t + i, 0, Math.PI * 2); ctx.fill();
          }
        } else if (s.weather === "rain") {
          ctx.strokeStyle = "rgba(186,230,253,0.34)"; ctx.lineWidth = 1.2;
          for (let i = 0; i < 30; i++) {
            const px = ((i * 71 - t * 90) % this.viewW + this.viewW) % this.viewW;
            const py = ((i * 53 + t * 280) % this.viewH);
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 6, py + 14); ctx.stroke();
          }
        }
      }
      if (duskAmt > 0.05) { ctx.fillStyle = `rgba(255,136,56,${duskAmt * 0.13})`; ctx.fillRect(0, 0, this.viewW, this.viewH); }
      if (nightAmt > 0.05) { ctx.fillStyle = `rgba(10,24,52,${nightAmt * 0.3})`; ctx.fillRect(0, 0, this.viewW, this.viewH); }

      // 15. Crisp Floating Numbers
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      s.floats.forEach((fl) => {
        const px = this.offsetX + fl.x * ts, py = this.offsetY + fl.y * ts;
        const a = Math.min(1, (fl.life / fl.maxLife) * 1.4);
        ctx.globalAlpha = a;
        ctx.font = `800 ${Math.round(Math.max(11, ts * 0.24) * fl.scale)}px "Space Grotesk", system-ui, sans-serif`;
        ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(14,18,28,0.88)";
        ctx.strokeText(fl.text, px, py);
        ctx.fillStyle = fl.color; ctx.fillText(fl.text, px, py);
      });
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    drawWaterfall(gx, gy, t) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
      const w = ts * 0.56, h = ts * 0.55;
      ctx.fillStyle = "#38bdf8";
      rr(ctx, x - w / 2, y - 4, w, h, 6); ctx.fill();
      // Animated white foam streaks plunging down
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) {
        const sx = x - w * 0.28 + i * w * 0.28;
        const off = ((t * 48 + i * 11) % h);
        ctx.beginPath(); ctx.moveTo(sx, y + off * 0.4); ctx.lineTo(sx, Math.min(y + h, y + off * 0.4 + 10)); ctx.stroke();
      }
      // Rising splash mist clouds
      ctx.fillStyle = "rgba(240,249,255,0.68)";
      ctx.beginPath();
      ctx.arc(x - w * 0.2, y + h, ts * (0.14 + Math.sin(t * 6) * 0.03), 0, Math.PI * 2);
      ctx.arc(x + w * 0.15, y + h + 2, ts * (0.16 + Math.cos(t * 5) * 0.03), 0, Math.PI * 2);
      ctx.fill();
    }

    drawWindmill(gx, gy, t) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
      ctx.save();
      ctx.translate(x, y);
      // Soft directional shadow
      ctx.fillStyle = "rgba(18,34,14,0.32)";
      ctx.beginPath(); ctx.ellipse(ts * 0.1, ts * 0.16, ts * 0.34, ts * 0.15, 0, 0, Math.PI * 2); ctx.fill();
      // Tapered stone-and-timber tower
      ctx.fillStyle = "#d6cec0"; ctx.strokeStyle = "#44403c"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-ts * 0.16, -ts * 0.56); ctx.lineTo(ts * 0.16, -ts * 0.56); ctx.lineTo(ts * 0.26, ts * 0.14); ctx.lineTo(-ts * 0.26, ts * 0.14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#b45309";
      ctx.beginPath(); ctx.arc(0, -ts * 0.56, ts * 0.19, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      // Door
      ctx.fillStyle = "#452d19";
      ctx.fillRect(-ts * 0.08, -ts * 0.06, ts * 0.16, ts * 0.2);
      // Animated spinning 4-blade canvas sails!
      ctx.save();
      ctx.translate(0, -ts * 0.5);
      ctx.rotate(t * 0.9);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.strokeStyle = "#5c3a1e"; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -ts * 0.44); ctx.stroke();
        ctx.fillStyle = "rgba(254,243,199,0.92)";
        ctx.fillRect(2, -ts * 0.42, ts * 0.11, ts * 0.3);
        ctx.strokeStyle = "#92400e"; ctx.lineWidth = 0.8;
        ctx.strokeRect(2, -ts * 0.42, ts * 0.11, ts * 0.3);
      }
      ctx.fillStyle = "#78350f";
      ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.restore();
    }

    drawFishingBoat(gx, gy, t, nightAmt) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts;
      const y = this.offsetY + gy * ts + Math.sin(t * 2.4) * 3;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 2.1) * 0.05);
      ctx.fillStyle = "rgba(8,36,52,0.34)";
      ctx.beginPath(); ctx.ellipse(0, 6, ts * 0.42, ts * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#7c4a26"; ctx.strokeStyle = "#3b2312"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-ts * 0.36, 0); ctx.lineTo(ts * 0.36, 0); ctx.lineTo(ts * 0.22, ts * 0.18); ctx.lineTo(-ts * 0.22, ts * 0.18); ctx.closePath(); ctx.fill(); ctx.stroke();
      // Mast & folded sail
      ctx.strokeStyle = "#5c381c"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -ts * 0.36); ctx.stroke();
      if (nightAmt > 0.2) {
        ctx.fillStyle = "#fde047";
        ctx.beginPath(); ctx.arc(ts * 0.22, -4, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    drawShip(ship, t) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + ship.x * ts;
      const y = this.offsetY + ship.y * ts + Math.sin(ship.bob) * 3;
      ctx.save(); ctx.translate(x, y);
      // Wake trail
      ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-ts * 0.9, 6); ctx.lineTo(-ts * 0.35, 6); ctx.stroke();
      // Hull
      ctx.fillStyle = "#6e3e1e"; ctx.strokeStyle = "#2b1608"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-ts * 0.42, -2); ctx.lineTo(ts * 0.44, -2); ctx.lineTo(ts * 0.26, ts * 0.22); ctx.lineTo(-ts * 0.3, ts * 0.22); ctx.closePath(); ctx.fill(); ctx.stroke();
      // Billowing white sail
      ctx.fillStyle = "#fef9c3";
      ctx.beginPath(); ctx.moveTo(-ts * 0.08, -ts * 0.62); ctx.quadraticCurveTo(ts * 0.32, -ts * 0.34, -ts * 0.08, -ts * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#dc2626";
      ctx.beginPath(); ctx.moveTo(-ts * 0.08, -ts * 0.64); ctx.lineTo(ts * 0.14, -ts * 0.58 + Math.sin(t * 5) * 2); ctx.lineTo(-ts * 0.08, -ts * 0.52); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    drawLantern(gx, gy, t, glowAmt) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
      ctx.fillStyle = "#4b3826"; ctx.fillRect(x - 2, y - ts * 0.24, 4, ts * 0.26);
      ctx.fillStyle = glowAmt > 0.2 ? "#fde047" : "#f59e0b";
      ctx.beginPath(); ctx.arc(x, y - ts * 0.26, Math.max(2.5, ts * 0.06), 0, Math.PI * 2); ctx.fill();
      if (glowAmt > 0.15) {
        const r = ts * (0.48 + Math.sin(t * 5 + gx) * 0.05);
        const g = ctx.createRadialGradient(x, y - ts * 0.26, 2, x, y - ts * 0.26, r);
        g.addColorStop(0, `rgba(255,220,100,${glowAmt * 0.45})`); g.addColorStop(1, "rgba(255,220,100,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - ts * 0.26, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    drawHeroPlatform(b, t, nightAmt) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + b.x * ts, y = this.offsetY + b.y * ts;
      const heroCols = {
        commander: "#38bdf8", valkyrie: "#f97316", frostmage: "#22d3ee",
        titan: "#818cf8", phoenix: "#fb7185", dragonlord: "#facc15"
      };
      const accent = b.heroId ? (heroCols[b.heroId] || "#facc15") : "#94a3b8";
      ctx.save();
      ctx.translate(x, y);

      // Soft cast shadow
      ctx.fillStyle = "rgba(12,24,14,0.34)";
      ctx.beginPath(); ctx.ellipse(0, ts * 0.14, ts * 0.52, ts * 0.26, 0, 0, Math.PI * 2); ctx.fill();

      // Circular Carved Stone Bastion base (beveled 2.5D lip!)
      ctx.fillStyle = b.lv >= 3 ? "#64748b" : "#57534e";
      ctx.strokeStyle = "#1f2937"; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(0, ts * 0.08, ts * 0.48, ts * 0.24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = b.lv >= 3 ? "#e2e8f0" : (b.lv === 2 ? "#d6d3d1" : "#b8b2a6");
      ctx.beginPath(); ctx.ellipse(0, 0, ts * 0.47, ts * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Glowing Hero-Specific Magic Rune Ring!
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = 0.65 + Math.sin(t * 3.8) * 0.25;
      ctx.beginPath(); ctx.ellipse(0, 0, ts * 0.35, ts * 0.16, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;

      // Carved stone cardinal notches & rotating rune ticks
      ctx.fillStyle = b.lv >= 2 ? "#facc15" : "#78716c";
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + (b.lv >= 3 ? t * 0.4 : 0);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * ts * 0.41, Math.sin(a) * ts * 0.19, b.lv >= 2 ? 3.2 : 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Lv.2+ corner braziers / Lv.3 gilded spire crystal glow
      if (b.lv >= 2) {
        [-0.38, 0.38].forEach((ox) => {
          ctx.fillStyle = "#44403c";
          ctx.fillRect(ox * ts - 3, -ts * 0.18, 6, ts * 0.18);
          ctx.fillStyle = nightAmt > 0.2 ? "#fef08a" : accent;
          ctx.beginPath(); ctx.arc(ox * ts, -ts * 0.2, 4 + Math.sin(t * 7 + ox) * 0.8, 0, Math.PI * 2); ctx.fill();
        });
      }
      if (b.lv >= 3) {
        ctx.strokeStyle = "rgba(250,204,21,0.55)";
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(0, -ts * 0.04, ts * 0.52, ts * 0.25, 0, 0, Math.PI * 2); ctx.stroke();
      }

      if (!b.heroId) {
        ctx.font = `800 ${Math.max(9, Math.round(ts * 0.16))}px "Space Grotesk", sans-serif`;
        ctx.fillStyle = "#334155"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("HERO", 0, 0);
      }
      ctx.restore();
    }

    drawVillager(v, t, nightAmt) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + v.x * ts;
      const y = this.offsetY + v.y * ts - (v.role === "fisher" ? 0 : Math.abs(Math.sin(v.phase)) * ts * 0.06);
      const r = Math.max(3, ts * 0.09);
      ctx.fillStyle = "rgba(15,28,12,0.28)";
      ctx.beginPath(); ctx.ellipse(x, this.offsetY + v.y * ts + 2, r * 0.9, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = v.color;
      ctx.beginPath(); ctx.ellipse(x, y, r * 0.72, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f7d4b2";
      ctx.beginPath(); ctx.arc(x, y - r * 1.15, r * 0.58, 0, Math.PI * 2); ctx.fill();
      if (v.role === "carrier" || v.role === "miner") {
        ctx.fillStyle = v.role === "miner" ? "#fde047" : "#d97706";
        ctx.fillRect(x + r * 0.3, y - r * 0.4, r * 0.65, r * 0.55);
      } else if (v.role === "farmer") {
        ctx.fillStyle = "#eab308"; // straw hat + wheat bundle!
        ctx.beginPath(); ctx.ellipse(x, y - r * 1.55, r * 0.9, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#facc15";
        ctx.fillRect(x + r * 0.35, y - r * 0.2, r * 0.7, r * 0.5);
      } else if (v.role === "builder") {
        const sw = Math.sin(t * 14) * 0.45;
        ctx.save(); ctx.translate(x + r * 0.45, y - r * 0.3); ctx.rotate(sw);
        ctx.strokeStyle = "#78350f"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 1.3); ctx.stroke();
        ctx.fillStyle = "#94a3b8"; ctx.fillRect(-r * 0.35, -r * 1.5, r * 0.7, r * 0.35);
        ctx.restore();
      } else if (v.role === "fisher") {
        ctx.strokeStyle = "#5c381c"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x + r * 0.4, y - r * 0.5); ctx.lineTo(x + ts * 0.45, y + ts * 0.25); ctx.stroke();
      } else if (v.role === "guard") {
        ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(x + r * 0.5, y + r * 0.4); ctx.lineTo(x + r * 0.7, y - r * 1.8); ctx.stroke();
      } else if (v.role === "lantern" && nightAmt > 0.25) {
        ctx.fillStyle = "#fde047";
        ctx.beginPath(); ctx.arc(x + r * 0.8, y - r * 0.2, r * 0.45, 0, Math.PI * 2); ctx.fill();
      }
    }

    drawTreeVariety(gx, gy, phase, biome, kind) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
      const sway = Math.sin(phase * 1.5) * ts * 0.03;
      ctx.fillStyle = "rgba(18,42,16,0.28)";
      ctx.beginPath(); ctx.ellipse(x + ts * 0.09, y + ts * 0.22, ts * 0.38, ts * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#6e4727";
      ctx.fillRect(x - ts * 0.07, y - ts * 0.1, ts * 0.14, ts * 0.3);

      if (kind === 1 || kind === 3) {
        // Lush rounded Oak (kind 1) or Blossom (kind 3) canopy!
        const c1 = kind === 3 ? "#f472b6" : (biome === "ash" ? "#7c4a2d" : "#2f8545");
        const c2 = kind === 3 ? "#fbcfe8" : (biome === "ash" ? "#b45309" : "#4ade80");
        ctx.fillStyle = c1;
        ctx.beginPath(); ctx.arc(x + sway * 0.6, y - ts * 0.26, ts * 0.33, 0, Math.PI * 2);
        ctx.arc(x - ts * 0.2 + sway * 0.5, y - ts * 0.14, ts * 0.22, 0, Math.PI * 2);
        ctx.arc(x + ts * 0.22 + sway * 0.5, y - ts * 0.14, ts * 0.22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c2;
        ctx.beginPath(); ctx.arc(x - ts * 0.08 + sway * 0.8, y - ts * 0.36, ts * 0.19, 0, Math.PI * 2); ctx.fill();
      } else if (kind === 2) {
        // Slender golden/emerald coastal Cypress!
        ctx.fillStyle = biome === "ash" ? "#5c4033" : "#1f6b48";
        ctx.beginPath(); ctx.ellipse(x + sway * 0.7, y - ts * 0.34, ts * 0.19, ts * 0.44, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = biome === "ash" ? "#92400e" : "#48a868";
        ctx.beginPath(); ctx.ellipse(x - ts * 0.04 + sway * 0.8, y - ts * 0.4, ts * 0.11, ts * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        // Stacked coastal Pine
        const cols = biome === "ash" ? ["#47362b", "#664935", "#945a28"] : ["#236535", "#2f8545", "#48ae56"];
        for (let i = 0; i < 3; i++) {
          const w = ts * (0.42 - i * 0.09), bot = y - ts * (0.04 + i * 0.22), top = bot - ts * 0.39;
          ctx.fillStyle = cols[i];
          ctx.beginPath(); ctx.moveTo(x + sway * (i + 1) * 0.4, top); ctx.lineTo(x + w, bot); ctx.lineTo(x - w, bot); ctx.closePath(); ctx.fill();
        }
      }
    }

    drawBuilding(b, t, nightAmt) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + b.x * ts, y = this.offsetY + b.y * ts;
      const flash = b.hitFlash > 0, enemy = b.team === "enemy";
      const roofCol = enemy ? "#c93b46" : "#2563eb", roofHi = enemy ? "#ef5350" : "#4f9cff";

      ctx.fillStyle = "rgba(16,32,14,0.34)";
      ctx.beginPath(); ctx.ellipse(x, y + ts * 0.3, ts * 0.5, ts * 0.22, 0, 0, Math.PI * 2); ctx.fill();

      ctx.save(); ctx.translate(x, y);
      if (b.recoil > 0) ctx.scale(1 + b.recoil * 0.08, 1 - b.recoil * 0.08);

      if (b.type === "keep") {
        // True Lv.1 -> Lv.5 architectural evolution!
        if (b.lv === 1) {
          // Lv.1 Timber Longhouse + Thatch Roof
          ctx.fillStyle = flash ? "#fff" : "#9c7044";
          rr(ctx, -ts * 0.46, -ts * 0.28, ts * 0.92, ts * 0.56, 5); ctx.fill();
          ctx.strokeStyle = "#4d351c"; ctx.lineWidth = 2; ctx.stroke();
          ctx.fillStyle = enemy ? "#a63a3a" : "#d97706";
          ctx.beginPath(); ctx.moveTo(0, -ts * 0.72); ctx.lineTo(ts * 0.54, -ts * 0.22); ctx.lineTo(-ts * 0.54, -ts * 0.22); ctx.closePath(); ctx.fill(); ctx.stroke();
        } else {
          ctx.fillStyle = flash ? "#fff" : (b.lv >= 4 ? "#e7e5e4" : "#d6cfc0");
          rr(ctx, -ts * 0.5, -ts * 0.44, ts, ts * 0.74, 6); ctx.fill();
          ctx.strokeStyle = "#44403c"; ctx.lineWidth = 2; ctx.stroke();
          if (b.lv >= 3) {
            [-0.44, 0.44].forEach((ox) => {
              ctx.fillStyle = flash ? "#fff" : "#f0ece1";
              ctx.fillRect(ox * ts - ts * 0.14, -ts * 0.68, ts * 0.28, ts * 0.9);
              ctx.fillStyle = roofCol;
              ctx.beginPath(); ctx.moveTo(ox * ts, -ts * (b.lv >= 5 ? 1.08 : 0.95)); ctx.lineTo(ox * ts + ts * 0.2, -ts * 0.66); ctx.lineTo(ox * ts - ts * 0.2, -ts * 0.66); ctx.closePath(); ctx.fill();
            });
          }
          // Central Spire
          ctx.fillStyle = b.lv >= 5 ? "#eab308" : roofHi;
          ctx.beginPath(); ctx.moveTo(0, -ts * (0.95 + b.lv * 0.08)); ctx.lineTo(ts * 0.34, -ts * 0.42); ctx.lineTo(-ts * 0.34, -ts * 0.42); ctx.closePath(); ctx.fill();
          // Glowing Sunward Crown Beacon at Lv.5!
          if (b.lv >= 5) {
            ctx.fillStyle = "#fef08a";
            ctx.beginPath(); ctx.arc(0, -ts * 1.42, ts * (0.14 + Math.sin(t * 6) * 0.03), 0, Math.PI * 2); ctx.fill();
          }
          // Warm windows at dusk/night
          ctx.fillStyle = nightAmt > 0.25 ? "#fde047" : "#4b3826";
          ctx.fillRect(-ts * 0.28, -ts * 0.22, ts * 0.12, ts * 0.15);
          ctx.fillRect(ts * 0.16, -ts * 0.22, ts * 0.12, ts * 0.15);
          // Royal fluttering pennant
          ctx.fillStyle = "#fde047";
          const topY = -ts * (0.98 + b.lv * 0.08);
          ctx.beginPath(); ctx.moveTo(0, topY); ctx.lineTo(ts * 0.28, topY + 5 + Math.sin(t * 5) * 3); ctx.lineTo(0, topY + 11); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = "#452d19";
        rr(ctx, -ts * 0.16, -ts * 0.04, ts * 0.32, ts * 0.34, [ts * 0.15, ts * 0.15, 0, 0]); ctx.fill();
      } else if (b.type === "mine") {
        ctx.fillStyle = flash ? "#fff" : (b.lv >= 3 ? "#78716c" : "#8f6a3e");
        rr(ctx, -ts * 0.44, -ts * 0.3, ts * 0.88, ts * 0.56, 7); ctx.fill();
        ctx.strokeStyle = "#44301a"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = b.lv >= 4 ? "#f97316" : "#241b15";
        rr(ctx, -ts * 0.22, -ts * 0.12, ts * 0.44, ts * 0.38, [10, 10, 0, 0]); ctx.fill();
        ctx.fillStyle = "#ffd647";
        ctx.beginPath(); ctx.arc(-ts * 0.08, ts * 0.2, ts * 0.1, 0, Math.PI * 2); ctx.arc(ts * 0.08, ts * 0.22, ts * 0.08, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(0, -ts * 0.36); ctx.rotate(t * (1.8 + b.lv * 0.55));
        ctx.strokeStyle = "#ffe26a"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, ts * 0.2, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-ts * 0.2, 0); ctx.lineTo(ts * 0.2, 0); ctx.stroke(); ctx.rotate(Math.PI / 4); }
        ctx.restore();
      } else if (b.type === "archer") {
        const stone = b.lv >= 2;
        ctx.fillStyle = flash ? "#fff" : (stone ? "#c7beb0" : "#9c7044");
        ctx.beginPath(); ctx.moveTo(-ts * 0.28, -ts * 0.52); ctx.lineTo(ts * 0.28, -ts * 0.52); ctx.lineTo(ts * 0.38, ts * 0.28); ctx.lineTo(-ts * 0.38, ts * 0.28); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#4d4338"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = b.branch === "sniper" ? "#1e3a8a" : (b.branch === "volley" ? "#15803d" : "#8a5a32");
        rr(ctx, -ts * 0.39, -ts * 0.62, ts * 0.78, ts * 0.2, 4); ctx.fill();
        ctx.fillStyle = b.branch === "sniper" ? "#38bdf8" : (b.branch === "volley" ? "#4ade80" : roofCol);
        ctx.beginPath(); ctx.arc(0, -ts * 0.7, ts * (b.branch ? 0.2 : 0.16), 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(0, -ts * 0.7); ctx.rotate(b.angle);
        ctx.strokeStyle = "#ffe27a"; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(ts * 0.08, 0, ts * 0.19, -1.1, 1.1); ctx.stroke();
        if (b.branch === "volley") { ctx.beginPath(); ctx.arc(ts * 0.14, 0, ts * 0.22, -1.0, 1.0); ctx.stroke(); }
        ctx.restore();
      } else if (b.type === "cannon") {
        ctx.fillStyle = flash ? "#fff" : "#9c968b";
        ctx.beginPath(); ctx.arc(0, ts * 0.04, ts * 0.42, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#4d473d"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = b.branch === "mortar" ? "#7c2d12" : (b.branch === "shrapnel" ? "#334155" : "#6e4e2d");
        ctx.beginPath(); ctx.arc(0, -ts * 0.05, ts * 0.27, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(0, -ts * 0.08); ctx.rotate(b.angle);
        ctx.fillStyle = enemy ? "#3a252a" : "#26303d";
        const bLen = b.branch === "mortar" ? 0.46 : 0.58;
        rr(ctx, -ts * 0.18 - b.recoil * 5, -ts * (b.branch === "mortar" ? 0.16 : 0.13), ts * bLen, ts * (b.branch === "mortar" ? 0.32 : 0.26), 6); ctx.fill();
        ctx.fillStyle = b.branch === "shrapnel" ? "#38bdf8" : "#f2c14e";
        ctx.fillRect(ts * (bLen - 0.3) - b.recoil * 5, -ts * 0.15, ts * 0.09, ts * 0.3);
        ctx.restore();
      } else if (b.type === "arcane") {
        const cryCol = b.branch === "frost" ? "#38bdf8" : (b.branch === "storm" ? "#facc15" : "#c084fc");
        ctx.fillStyle = flash ? "#fff" : "#3b2d5c";
        ctx.beginPath(); ctx.moveTo(-ts * 0.24, -ts * 0.46); ctx.lineTo(ts * 0.24, -ts * 0.46); ctx.lineTo(ts * 0.36, ts * 0.28); ctx.lineTo(-ts * 0.36, ts * 0.28); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#1e1b4b"; ctx.lineWidth = 2; ctx.stroke();
        const cy = -ts * 0.72 + Math.sin(t * 4.5 + b.bob) * ts * 0.06;
        ctx.fillStyle = cryCol;
        ctx.beginPath(); ctx.moveTo(0, cy - ts * 0.22); ctx.lineTo(ts * 0.16, cy); ctx.lineTo(0, cy + ts * 0.22); ctx.lineTo(-ts * 0.16, cy); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.4; ctx.stroke();
      } else if (b.type === "shrine") {
        ctx.fillStyle = flash ? "#fff" : "#e2f5e9";
        ctx.beginPath(); ctx.arc(0, ts * 0.04, ts * 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#15803d"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#22c55e";
        ctx.beginPath(); ctx.arc(0, 0, ts * (0.2 + Math.sin(t * 3) * 0.03), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.fillRect(-ts * 0.05, -ts * 0.14, ts * 0.1, ts * 0.28); ctx.fillRect(-ts * 0.14, -ts * 0.05, ts * 0.28, ts * 0.1);
      } else if (b.type === "academy") {
        ctx.fillStyle = flash ? "#fff" : "#e2e8f0";
        rr(ctx, -ts * 0.42, -ts * 0.18, ts * 0.84, ts * 0.48, 6); ctx.fill();
        ctx.strokeStyle = "#1e3a8a"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#2563eb";
        ctx.beginPath(); ctx.arc(0, -ts * 0.18, ts * 0.36, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#facc15"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, -ts * 0.38); ctx.lineTo(ts * 0.28, -ts * 0.62); ctx.stroke();
      } else if (b.type === "trap") {
        ctx.fillStyle = b.cd > 0 ? "rgba(100,116,139,0.55)" : "rgba(56,189,248,0.4)";
        rr(ctx, -ts * 0.38, -ts * 0.26, ts * 0.76, ts * 0.52, 8); ctx.fill();
        ctx.strokeStyle = b.cd > 0 ? "#94a3b8" : "#38bdf8"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = b.cd > 0 ? "#cbd5e1" : "#e0f2fe";
        ctx.beginPath(); ctx.moveTo(0, -ts * 0.18); ctx.lineTo(ts * 0.14, 0); ctx.lineTo(0, ts * 0.18); ctx.lineTo(-ts * 0.14, 0); ctx.closePath(); ctx.fill();
      } else if (b.type === "barracks") {
        ctx.fillStyle = flash ? "#fff" : "#e3dac8";
        rr(ctx, -ts * 0.42, -ts * 0.22, ts * 0.84, ts * 0.5, 5); ctx.fill();
        ctx.strokeStyle = "#5c5346"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = roofCol;
        ctx.beginPath(); ctx.moveTo(0, -ts * 0.64); ctx.lineTo(ts * 0.48, -ts * 0.18); ctx.lineTo(-ts * 0.48, -ts * 0.18); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#2b2a30"; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = "#ffd95c"; ctx.beginPath(); ctx.arc(0, ts * 0.04, ts * 0.13, 0, Math.PI * 2); ctx.fill();
      } else if (b.type === "wall") {
        const hasL = this.sim.getBuildingAt(b.gx - 1, b.gy)?.type === "wall";
        const hasR = this.sim.getBuildingAt(b.gx + 1, b.gy)?.type === "wall";
        ctx.fillStyle = flash ? "#fff" : (enemy ? "#6e5c63" : (b.lv >= 4 ? "#64748b" : "#bfb8aa"));
        const wl = hasL ? -ts * 0.52 : -ts * 0.44, wr = hasR ? ts * 0.52 : ts * 0.44;
        rr(ctx, wl, -ts * 0.34, wr - wl, ts * 0.64, hasL || hasR ? 2 : 5); ctx.fill();
        ctx.strokeStyle = "#4d473d"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = enemy ? "#8a737c" : (b.lv >= 4 ? "#94a3b8" : "#dbd5c9");
        ctx.fillRect(-ts * 0.4, -ts * 0.44, ts * 0.2, ts * 0.14);
        ctx.fillRect(-ts * 0.1, -ts * 0.44, ts * 0.2, ts * 0.14);
        ctx.fillRect(ts * 0.2, -ts * 0.44, ts * 0.2, ts * 0.14);
      }

      // Damaged smoke crack hint when under 50% HP
      if (b.hp < b.maxHp * 0.5) {
        ctx.fillStyle = "rgba(30,41,59,0.52)";
        ctx.beginPath(); ctx.arc(-ts * 0.12, -ts * 0.35 - Math.sin(t * 6) * 6, ts * 0.12, 0, Math.PI * 2); ctx.fill();
      }

      if (b.lv >= 2 || b.branch) {
        ctx.fillStyle = b.branch ? "rgba(30,27,75,0.9)" : "rgba(18,22,32,0.82)";
        rr(ctx, -ts * 0.28, ts * 0.22, ts * 0.56, ts * 0.21, 6); ctx.fill();
        ctx.font = `800 ${Math.max(8, Math.round(ts * 0.13))}px "Space Grotesk", sans-serif`;
        ctx.fillStyle = b.branch ? "#7ef2ff" : "#ffe26a";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(b.branch ? `L${b.lv}★` : `L${b.lv}`, 0, ts * 0.325);
      }
      ctx.restore();

      if (b.hp < b.maxHp || b.type === "keep") {
        const hpOff = b.type === "keep" ? (b.lv === 1 ? 0.86 : 1.16) : 0.84;
        this.drawHpBar(x, y - ts * hpOff, ts * 0.78, b.hp / b.maxHp, enemy ? "#ff5c6c" : "#4fe38c");
      }
    }

    drawUnit(u, t, colorblind = false) {
      const ctx = this.ctx, ts = this.tileSize;
      const bob = u.state === "MOVE" || u.state === "CHASE" ? Math.abs(Math.sin(t * 11 + u.phase)) * ts * 0.09 : Math.sin(t * 3.5 + u.phase) * ts * 0.03;
      const lungeX = (u.lunge || 0) * u.facing * ts * 0.18;
      const x = this.offsetX + u.x * ts + lungeX, y = this.offsetY + u.y * ts;
      const r = u.radius * ts;

      ctx.fillStyle = "rgba(15,28,12,0.34)";
      ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 0.92, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      if (u.type === "hero") { ctx.strokeStyle = "#ffe266"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 1.2 + Math.sin(t * 4) * 2, r * 0.54, 0, 0, Math.PI * 2); ctx.stroke(); }
      if (u.isElite) { ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.ellipse(x, y + r * 0.44, r * 1.24 + Math.sin(t * 7) * 2, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke(); }
      if ((u.slowTimer || 0) > 0) { ctx.strokeStyle = "#7dd3fc"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 1.1, r * 0.48, 0, 0, Math.PI * 2); ctx.stroke(); }
      if ((u.stunTimer || 0) > 0) { ctx.strokeStyle = "#fde047"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y - r * 1.5, r * 0.35, 0, Math.PI * 2); ctx.stroke(); }

      if (u.isBoss && (u.exposedTimer || 0) > 0) {
        ctx.strokeStyle = "#facc15"; ctx.lineWidth = 3.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 1.42 + Math.sin(t * 14) * 3, r * 0.65, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      const hoverY = u.flying ? ts * 0.34 + Math.sin(t * 6 + u.phase) * ts * 0.08 : 0;
      if ((u.type === "hero" || u.type === "titan_boss") && SP && SP.drawHeroArt) {
        ctx.save(); ctx.translate(x, y - bob - hoverY); ctx.scale(u.facing, 1);
        SP.drawHeroArt(ctx, u.type === "titan_boss" ? "titan_boss" : (u.heroId || "commander"), 0, 0, r * 0.98, t, {
          cape: u.capeColor,
          body: this.sim.currentSkin().id !== "royal" ? u.color : null,
          weapon: u.accent,
          weaponTier: u.weaponTier || 0,
          skillId: u.skillId || null,
          auraColor: u.type === "titan_boss" ? "#f43f5e" : (u.auraColor || null),
          flash: u.hitFlash > 0,
          lunge: u.lunge || 0
        });
        ctx.restore();
      } else {
        ctx.save(); ctx.translate(x, y - bob - hoverY); ctx.scale(u.facing, 1);
        if (u.flying) {
          const wf = Math.sin(t * 14 + u.phase) * r * 0.55;
          ctx.fillStyle = "#fb923c"; ctx.strokeStyle = "#18202c"; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.2); ctx.lineTo(-r * 1.35, -r * 0.95 + wf); ctx.lineTo(-r * 0.95, r * 0.15 + wf * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        ctx.fillStyle = u.hitFlash > 0 ? "#ffffff" : ((u.slowTimer || 0) > 0 ? "#7dd3fc" : u.color);
        ctx.beginPath(); ctx.ellipse(0, 0, r * 0.72, r * 0.68, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#18202c"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = u.hitFlash > 0 ? "#ffffff" : (u.type === "giant" || u.type === "juggernaut" ? "#64748b" : (u.type === "goblin" ? "#66bd4b" : (u.type === "elemental" ? "#fef08a" : (u.type === "titan_boss" ? "#3b0764" : "#f7d4b2"))));
        ctx.beginPath(); ctx.arc(0, -r * 0.62, r * 0.48, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = u.team === "enemy" ? (u.isBoss ? "#ff4257" : "#ffe375") : "#1a2433";
        ctx.beginPath(); ctx.arc(r * 0.14, -r * 0.63, Math.max(1.2, r * 0.09), 0, Math.PI * 2); ctx.arc(r * 0.32, -r * 0.63, Math.max(1.1, r * 0.08), 0, Math.PI * 2); ctx.fill();
        if (u.shield) { ctx.fillStyle = "#cbd5e1"; ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 1.8; rr(ctx, r * 0.28, -r * 0.3, r * 0.48, r * 0.85, 5); ctx.fill(); ctx.stroke(); }
        else if (u.healer) { ctx.fillStyle = "#bbf7d0"; ctx.beginPath(); ctx.arc(0, -r * 1.15, r * 0.25, 0, Math.PI * 2); ctx.fill(); }
        else if (u.type === "boss" || u.type === "titan_boss") {
          ctx.fillStyle = u.type === "titan_boss" ? "#f43f5e" : "#ffd647";
          ctx.beginPath(); ctx.moveTo(-r * 0.42, -r * 0.96); ctx.lineTo(-r * 0.22, -r * 1.52); ctx.lineTo(0, -r * 1.08); ctx.lineTo(r * 0.22, -r * 1.52); ctx.lineTo(r * 0.42, -r * 0.96); ctx.closePath(); ctx.fill();
        } else if (u.type === "mage" || u.type === "necromancer") {
          ctx.fillStyle = u.type === "necromancer" ? "#4c1d95" : "#5c2aa3";
          ctx.beginPath(); ctx.moveTo(0, -r * 1.55); ctx.lineTo(r * 0.56, -r * 0.9); ctx.lineTo(-r * 0.56, -r * 0.9); ctx.closePath(); ctx.fill();
        } else if (u.type === "knight" || u.type === "juggernaut") {
          ctx.fillStyle = u.type === "juggernaut" ? "#1e293b" : "#d9e3f0";
          ctx.beginPath(); ctx.arc(0, -r * 0.72, r * 0.52, Math.PI, 0); ctx.fill();
        }
        if (u.type === "archer") { ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(r * 0.48, -r * 0.05, r * 0.42, -1.2, 1.2); ctx.stroke(); }
        else if (u.type === "mage" || u.type === "necromancer") { ctx.fillStyle = u.type === "necromancer" ? "#c084fc" : "#ff9f43"; ctx.beginPath(); ctx.arc(r * 0.76, -r * 0.38, r * 0.26, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
      if (colorblind && u.team === "enemy") { ctx.fillStyle = "#fde047"; ctx.beginPath(); ctx.moveTo(x, y - r * 1.9 - bob); ctx.lineTo(x + 4, y - r * 1.75 - bob); ctx.lineTo(x - 4, y - r * 1.75 - bob); ctx.closePath(); ctx.fill(); }
      if (u.hp < u.maxHp || u.type === "hero" || u.isBoss || u.isElite) {
        this.drawHpBar(x, y - r * 1.68 - bob - hoverY, Math.max(28, r * 2.2), u.hp / u.maxHp, u.team === "enemy" ? (u.isElite ? "#facc15" : "#ff5268") : (u.type === "hero" ? "#ffe05c" : "#4fe38c"));
      }
    }

    drawPedestal(gx, gy, guardian, t, evoStage = 1) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
      const L = root.CV_LORE;
      const rar = guardian ? (M.RARITIES[guardian.rar] || M.RARITIES.common) : null;
      const meta = guardian && L && L.GUARDIAN_META ? L.GUARDIAN_META[guardian.id] : null;
      const habId = meta ? meta.habitat : "meadow";
      const hab = (L && L.HABITATS && L.HABITATS[habId]) || { bg: "#3b6b3a", accent: "#a3e635" };

      ctx.save();
      ctx.fillStyle = "rgba(18,32,14,0.28)";
      ctx.beginPath(); ctx.ellipse(x, y + ts * 0.2, ts * 0.44, ts * 0.2, 0, 0, Math.PI * 2); ctx.fill();

      // Physical biome habitat patch (meadow moss, reef tidepool, storm slate, crystal shards, ember caldera, prism mosaic!)
      ctx.fillStyle = guardian ? hab.bg : "#d6d3d1";
      ctx.strokeStyle = rar ? rar.color : "#8c8273";
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(x, y + ts * 0.1, ts * 0.42, ts * 0.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      if (guardian) {
        if (habId === "reef") {
          ctx.fillStyle = "rgba(56,189,248,0.52)";
          ctx.beginPath(); ctx.ellipse(x, y + ts * 0.1, ts * 0.3, ts * 0.13, 0, 0, Math.PI * 2); ctx.fill();
        } else if (habId === "crystal") {
          ctx.fillStyle = "#67e8f9";
          ctx.beginPath(); ctx.moveTo(x - ts * 0.28, y + ts * 0.08); ctx.lineTo(x - ts * 0.22, y - ts * 0.14); ctx.lineTo(x - ts * 0.14, y + ts * 0.08); ctx.fill();
        } else if (habId === "ember") {
          ctx.strokeStyle = "rgba(251,146,60,0.75)"; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(x - ts * 0.22, y + ts * 0.1); ctx.lineTo(x + ts * 0.12, y + ts * 0.16); ctx.stroke();
        } else if (habId === "meadow") {
          ctx.fillStyle = "#ef4444"; // tiny meadow toadstool
          ctx.beginPath(); ctx.arc(x + ts * 0.28, y + ts * 0.05, 4, Math.PI, 0); ctx.fill();
        } else if (habId === "prism") {
          ctx.strokeStyle = "rgba(250,204,21,0.7)"; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.ellipse(x, y + ts * 0.1, ts * 0.28, ts * 0.12, 0, 0, Math.PI * 2); ctx.stroke();
        }
      }

      if (guardian && rar && SP && SP.drawGuardian) {
        // Gentle roam/play cycle with periodic cozy rest nap!
        const cycle = t % 12;
        const resting = cycle > 9.4;
        const rx = resting ? 0 : Math.sin(t * 1.1) * ts * 0.16;
        const ry = resting ? 0 : -Math.abs(Math.sin(t * 3.0)) * ts * 0.06;
        ctx.fillStyle = rar.glow || "rgba(250,204,21,0.45)";
        ctx.beginPath(); ctx.arc(x + rx, y - ts * 0.12 + ry, ts * 0.25 + Math.sin(t * 4) * 2, 0, Math.PI * 2); ctx.fill();
        SP.drawGuardian(ctx, guardian.id, x + rx, y - ts * 0.12 + ry, ts * (0.62 + (evoStage - 1) * 0.05), resting ? 0 : t, evoStage);
        if (resting) {
          ctx.font = `800 ${Math.max(8, Math.round(ts * 0.15))}px "Space Grotesk", sans-serif`;
          ctx.fillStyle = "#fef08a"; ctx.textAlign = "center";
          ctx.fillText("zZ", x + ts * 0.22, y - ts * 0.36 - (cycle - 9.4) * 5);
        }
      } else {
        ctx.font = `800 ${Math.max(11, Math.round(ts * 0.24))}px "Space Grotesk", sans-serif`;
        ctx.fillStyle = "rgba(89,75,58,0.65)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("+", x, y + ts * 0.09);
      }
      ctx.restore();
    }

    drawCoin(c, t) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + c.x * ts, y = this.offsetY + c.y * ts - c.z * ts * 0.6;
      const r = Math.max(5.5, ts * 0.14), wobble = Math.abs(Math.cos(t * 7 + c.age * 5));
      ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.beginPath(); ctx.ellipse(x, this.offsetY + c.y * ts + 2, r * 0.75, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffd647"; ctx.strokeStyle = "#a66500"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(x, y, r * Math.max(0.35, wobble), r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    drawProjectile(pr) {
      const ctx = this.ctx, ts = this.tileSize;
      const p = Math.min(1, pr.t / pr.dur), arcY = Math.sin(p * Math.PI) * pr.arc * ts * 0.65;
      const x = this.offsetX + pr.x * ts, y = this.offsetY + pr.y * ts - arcY;
      ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.beginPath(); ctx.ellipse(x, this.offsetY + pr.y * ts, pr.kind === "cannon" ? 7 : 4, 3, 0, 0, Math.PI * 2); ctx.fill();
      if (pr.kind === "cannon") {
        ctx.fillStyle = "#2b303a"; ctx.beginPath(); ctx.arc(x, y, Math.max(5.5, ts * 0.13), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffae42"; ctx.beginPath(); ctx.arc(x - 2, y - 2, Math.max(2, ts * 0.05), 0, Math.PI * 2); ctx.fill();
      } else if (pr.kind === "fire") {
        ctx.fillStyle = "#ff7828"; ctx.beginPath(); ctx.arc(x, y, Math.max(6.5, ts * 0.15), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff2a8"; ctx.beginPath(); ctx.arc(x, y, Math.max(3, ts * 0.075), 0, Math.PI * 2); ctx.fill();
      } else if (pr.kind === "arcane") {
        ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(x, y, Math.max(5.5, ts * 0.13), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#e0f2fe"; ctx.beginPath(); ctx.arc(x, y, Math.max(2.6, ts * 0.06), 0, Math.PI * 2); ctx.fill();
      } else {
        const ang = Math.atan2(pr.ty - pr.sy, pr.tx - pr.sx);
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.strokeStyle = "#5c3b18"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.stroke();
        ctx.fillStyle = "#f4f7ff"; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(4, -3.5); ctx.lineTo(4, 3.5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    drawHpBar(cx, cy, w, pct, color) {
      const ctx = this.ctx, h = 5;
      ctx.fillStyle = "rgba(12,18,28,0.82)"; rr(ctx, cx - w / 2, cy, w, h, 3); ctx.fill();
      ctx.fillStyle = color; rr(ctx, cx - w / 2 + 1, cy + 1, Math.max(0, (w - 2) * Math.max(0, Math.min(1, pct))), h - 2, 2); ctx.fill();
    }
  }

  root.CV_RENDER = Renderer;
})(window);
