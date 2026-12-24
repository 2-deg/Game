/* Crownvale v4 — Living 2.5D Fantasy Archipelago Renderer
 * Painted diorama ocean & reefs, evolving Keep courtyard, connecting walls, villagers, seabirds,
 * day/dusk/night cycle, weather, boss ground telegraphs, chain lightning, and handcrafted Hero/Guardian sprites!
 */
(function (root) {
  "use strict";

  const M = root.CV_MAPS;
  const SP = root.CV_SPRITES;

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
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
      this.placingType = null; // build ghost preview!
      this.movingBuilding = null; // move ghost preview!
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
      const padX = portrait ? 8 : 36;
      const padTop = portrait ? 68 : 66;
      const padBot = portrait ? 78 : 82;
      const availW = Math.max(200, w - padX * 2);
      const availH = Math.max(200, h - padTop - padBot);

      const fitBoth = Math.min(availW / this.sim.cols, availH / this.sim.rows);
      const divW = this.sim.mode === "raid" ? 14.6 : 7.5;
      const fitHeightBoost = Math.min(availH / (this.sim.rows * 1.12), availW / divW);
      this.baseTileSize = portrait ? Math.max(fitBoth, fitHeightBoost) : Math.max(24, Math.min(84, fitBoth));
      if (resetCam) {
        this.zoom = 1.0;
        this.camX = this.sim.cols / 2;
        this.camY = this.sim.rows / 2;
      }
      this.updateProjection();
    }

    updateProjection() {
      this.tileSize = Math.max(20, Math.min(110, this.baseTileSize * this.zoom));
      const mapW = this.sim.cols * this.tileSize;
      const mapH = this.sim.rows * this.tileSize;
      const maxPanX = Math.max(0, (mapW - this.viewW) / (2 * this.tileSize) + 1.2);
      const maxPanY = Math.max(0, (mapH - this.viewH) / (2 * this.tileSize) + 1.0);
      const cx = this.sim.cols / 2, cy = this.sim.rows / 2;
      this.camX = Math.max(cx - maxPanX, Math.min(cx + maxPanX, this.camX));
      this.camY = Math.max(cy - maxPanY, Math.min(cy + maxPanY, this.camY));
      this.offsetX = Math.round(this.viewW / 2 - this.camX * this.tileSize);
      this.offsetY = Math.round(this.viewH / 2 - this.camY * this.tileSize);
    }

    panBy(dxPx, dyPx) {
      this.camX -= dxPx / this.tileSize;
      this.camY -= dyPx / this.tileSize;
      this.updateProjection();
    }

    zoomBy(mult) {
      this.zoom = Math.max(0.55, Math.min(2.2, this.zoom * mult));
      this.updateProjection();
    }

    recenter() {
      this.camX = this.sim.cols / 2;
      this.camY = this.sim.rows / 2;
      this.zoom = 1.0;
      this.updateProjection();
    }

    screenToGrid(sx, sy) {
      const gx = (sx - this.offsetX) / this.tileSize;
      const gy = (sy - this.offsetY) / this.tileSize;
      return { x: gx, y: gy, gx: Math.floor(gx), gy: Math.floor(gy) };
    }

    gridToScreen(gx, gy) {
      return { x: this.offsetX + gx * this.tileSize, y: this.offsetY + gy * this.tileSize };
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

      // Compute dusk/night factor (0 = bright day, 0.5 = warm sunset, 1 = cozy moonlit night)
      const dtPhase = s.dayTime || 0.14;
      const nightAmt = dtPhase < 0.42 ? 0 : (dtPhase < 0.62 ? (dtPhase - 0.42) / 0.2 : (dtPhase < 0.85 ? 1 : (1 - dtPhase) / 0.15));
      const duskAmt = dtPhase >= 0.36 && dtPhase <= 0.66 ? Math.sin(((dtPhase - 0.36) / 0.3) * Math.PI) : 0;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      if (s.shake > 0.01 && !reduced) {
        const mag = s.shake * s.shake * 9;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // 1. Rich Sunlit-to-Twilight Ocean Backdrop
      const seaGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
      seaGrad.addColorStop(0, nightAmt > 0.5 ? "#14486b" : "#22a2cc");
      seaGrad.addColorStop(0.55, nightAmt > 0.5 ? "#103554" : "#157fa8");
      seaGrad.addColorStop(1, nightAmt > 0.5 ? "#0b243b" : "#0e5878");
      ctx.fillStyle = seaGrad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // Rolling sunlit ocean glints & reefs
      ctx.strokeStyle = `rgba(255,255,255,${nightAmt > 0.5 ? 0.07 : 0.14})`;
      ctx.lineWidth = 2;
      const glintCount = balanced ? 14 : 26;
      for (let i = 0; i < glintCount; i++) {
        const wx = ((i * 173 + t * (14 + (i % 4) * 5)) % (this.viewW + 140)) - 70;
        const wy = (i * 97) % this.viewH;
        const wl = 24 + (i % 5) * 14;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + wl * 0.5, wy - 4, wx + wl, wy);
        ctx.stroke();
      }

      // Subtle sun/moon corner glow
      const sunG = ctx.createRadialGradient(this.viewW * 0.14, this.viewH * 0.08, 10, this.viewW * 0.14, this.viewH * 0.08, this.viewW * 0.55);
      sunG.addColorStop(0, duskAmt > 0.2 ? "rgba(255,180,95,0.28)" : (nightAmt > 0.5 ? "rgba(180,205,255,0.18)" : "rgba(255,244,195,0.3)"));
      sunG.addColorStop(1, "rgba(255,244,195,0)");
      ctx.fillStyle = sunG;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // Drifting cloud shadows over the sea
      if (!balanced) {
        ctx.fillStyle = "rgba(255,255,255,0.13)";
        for (let c = 0; c < 4; c++) {
          const cx = ((c * 340 + t * (11 + c * 3)) % (this.viewW + 260)) - 130;
          const cy = 90 + c * (this.viewH * 0.22);
          ctx.beginPath();
          ctx.arc(cx, cy, 34, 0, Math.PI * 2);
          ctx.arc(cx + 28, cy + 6, 26, 0, Math.PI * 2);
          ctx.arc(cx - 26, cy + 8, 22, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. Turquoise coral shallows + animated foam + stratified cliff skirt
      const foamPulse = Math.sin(t * 2.2) * 2.2;
      for (let gy = 0; gy < s.rows; gy++) {
        for (let gx = 0; gx < s.cols; gx++) {
          if (s.getTile(gx, gy) === "W") continue;
          const x = this.offsetX + gx * ts;
          const y = this.offsetY + gy * ts;
          ctx.fillStyle = "rgba(56,214,230,0.24)";
          roundRect(ctx, x - 10, y - 6, ts + 20, ts + 28, ts * 0.36); ctx.fill();
          ctx.fillStyle = "rgba(218,248,255,0.48)";
          roundRect(ctx, x - 5 - foamPulse * 0.4, y - 3 - foamPulse * 0.3, ts + 10 + foamPulse * 0.8, ts + 18 + foamPulse * 0.5, ts * 0.24);
          ctx.fill();
        }
      }
      // Stratified rocky cliffs on exposed southern edge
      for (let gy = 0; gy < s.rows; gy++) {
        for (let gx = 0; gx < s.cols; gx++) {
          if (s.getTile(gx, gy) === "W") continue;
          if (s.getTile(gx, gy + 1) === "W") {
            const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
            ctx.fillStyle = "#8a7054";
            ctx.fillRect(x, y + ts * 0.84, ts + 0.6, ts * 0.22);
            ctx.fillStyle = "#69523b";
            ctx.fillRect(x, y + ts * 1.03, ts + 0.6, ts * 0.16);
            ctx.fillStyle = "#4d3c2b";
            ctx.fillRect(x, y + ts * 1.16, ts + 0.6, ts * 0.11);
          }
        }
      }

      // 3. Detailed Terrain Tiles (Biome tints for Raid regions + Evolving Keep Courtyard!)
      const biome = s.mode === "raid" && s.raidBase
        ? (s.raidBase.id === "r4" ? "ash" : (s.raidBase.id === "r5" ? "storm" : (s.raidBase.id === "r3" ? "highland" : "meadow")))
        : "meadow";

      const grassA = biome === "ash" ? "#7d6852" : (biome === "storm" ? "#4b6b6e" : (biome === "highland" ? "#6ea657" : "#76c452"));
      const grassB = biome === "ash" ? "#6f5b47" : (biome === "storm" ? "#415e61" : (biome === "highland" ? "#62974d" : "#69b747"));

      for (let gy = 0; gy < s.rows; gy++) {
        for (let gx = 0; gx < s.cols; gx++) {
          const ch = s.getTile(gx, gy);
          if (ch === "W") continue;
          const x = this.offsetX + gx * ts;
          const y = this.offsetY + gy * ts;

          const inCourtyard = s.mode === "home" && keepLv >= 2 && Math.abs(gx - 7) <= 1 && Math.abs(gy - 4) <= 1;

          if (ch === "R" || inCourtyard) {
            ctx.fillStyle = (gx + gy) % 2 === 0 ? "#e6cc99" : "#dabf88";
            ctx.fillRect(x, y, ts + 0.5, ts + 0.5);
            ctx.fillStyle = "rgba(120,86,42,0.18)";
            roundRect(ctx, x + ts * 0.12, y + ts * 0.16, ts * 0.3, ts * 0.24, 4); ctx.fill();
            roundRect(ctx, x + ts * 0.54, y + ts * 0.54, ts * 0.32, ts * 0.22, 4); ctx.fill();
            if (inCourtyard && keepLv >= 3) {
              ctx.strokeStyle = "rgba(250,204,21,0.35)";
              ctx.lineWidth = 1.4;
              ctx.strokeRect(x + 2, y + 2, ts - 4, ts - 4);
            }
          } else if (ch === "S") {
            // Detailed wooden pier dock with posts & danger beacon
            ctx.fillStyle = "#7d4f2b";
            ctx.fillRect(x, y, ts + 0.5, ts + 0.5);
            ctx.fillStyle = "#b07b49";
            for (let p = 0; p < 4; p++) ctx.fillRect(x + 2, y + p * (ts / 4) + 2, ts - 4, ts / 4 - 4);
            ctx.fillStyle = "#5c381c";
            ctx.fillRect(x + 2, y + 2, 5, 5); ctx.fillRect(x + ts - 7, y + 2, 5, 5);
            ctx.fillStyle = "rgba(255,95,95,0.82)";
            ctx.beginPath(); ctx.arc(x + ts * 0.5, y + ts * 0.5, ts * 0.14 + Math.sin(t * 5) * 1.4, 0, Math.PI * 2); ctx.fill();
          } else {
            ctx.fillStyle = (gx + gy) % 2 === 0 ? grassA : grassB;
            ctx.fillRect(x, y, ts + 0.5, ts + 0.5);
            if (s.getTile(gx, gy - 1) === "W") {
              ctx.fillStyle = "rgba(218,255,165,0.34)";
              ctx.fillRect(x, y, ts + 0.5, 4);
            }
            const h = (gx * 37 + gy * 73) % 23;
            if (h === 0 || h === 7) {
              ctx.fillStyle = h === 0 ? "#fff5b5" : "#fde68a";
              ctx.beginPath(); ctx.arc(x + ts * 0.28, y + ts * 0.34, Math.max(2, ts * 0.05), 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = "#fff";
              ctx.beginPath(); ctx.arc(x + ts * 0.72, y + ts * 0.72, Math.max(1.5, ts * 0.045), 0, Math.PI * 2); ctx.fill();
            } else if (h === 5) {
              // Tiny mossy pebble cluster
              ctx.fillStyle = "rgba(90,104,112,0.48)";
              ctx.beginPath(); ctx.ellipse(x + ts * 0.3, y + ts * 0.74, ts * 0.1, ts * 0.06, 0, 0, Math.PI * 2); ctx.fill();
            } else if (h === 3 || h === 11) {
              ctx.fillStyle = "rgba(46,98,32,0.55)";
              ctx.fillRect(x + ts * 0.22, y + ts * 0.65, 2, 5);
              ctx.fillRect(x + ts * 0.27, y + ts * 0.61, 2, 8);
            }
          }

          // Raid outer deployment rim highlight
          if (s.mode === "raid" && (s.phase === "raid_prep" || s.phase === "raid_active") && s.canDeployAt(gx, gy)) {
            ctx.fillStyle = `rgba(70,220,255,${0.22 + Math.sin(t * 4.5) * 0.08})`;
            ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
            ctx.strokeStyle = "rgba(185,248,255,0.78)";
            ctx.lineWidth = 1.6;
            ctx.strokeRect(x + 2, y + 2, ts - 4, ts - 4);
          }
        }
      }

      // 4. Boss Ground Telegraph Warning Rings (fair anticipation before phase slams!)
      s.telegraphs.forEach((tg) => {
        const cx = this.offsetX + tg.x * ts, cy = this.offsetY + tg.y * ts;
        const p = Math.min(1, tg.t / tg.dur);
        ctx.save();
        ctx.fillStyle = `rgba(244,63,94,${0.14 + p * 0.22})`;
        ctx.beginPath(); ctx.arc(cx, cy, tg.r * ts, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = tg.color;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, tg.r * ts * p, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.arc(cx, cy, tg.r * ts, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      });

      // 5. Live A* Enemy Preview Paths (during Home Build Mode)
      if (s.mode === "home" && s.phase === "build" && s.previewPaths.length) {
        ctx.save();
        ctx.setLineDash([ts * 0.14, ts * 0.16]);
        ctx.lineDashOffset = -t * ts * 0.55;
        ctx.lineWidth = Math.max(2, ts * 0.055);
        ctx.strokeStyle = settings.colorblind ? "rgba(255,220,90,0.8)" : "rgba(255,78,78,0.62)";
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

      // 6. Placement Ghost & Range Preview (when placing OR moving buildings!)
      const ghostType = this.movingBuilding ? this.movingBuilding.type : this.placingType;
      if (this.hoverTile && s.mode === "home") {
        const { gx, gy } = this.hoverTile;
        const ok = s.canBuildAt(gx, gy);
        const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
        if (ghostType) {
          ctx.fillStyle = ok ? "rgba(74,222,128,0.34)" : "rgba(248,113,113,0.38)";
          roundRect(ctx, x + 2, y + 2, ts - 4, ts - 4, 8); ctx.fill();
          ctx.strokeStyle = ok ? "#4ade80" : "#ef4444";
          ctx.lineWidth = 2.4;
          ctx.strokeRect(x + 2, y + 2, ts - 4, ts - 4);
          const def = M.BUILDINGS[ghostType];
          if (def && def.range) {
            const rPx = (def.range[0] + s.academyBonusRange()) * ts;
            ctx.fillStyle = "rgba(255,240,145,0.1)";
            ctx.strokeStyle = "rgba(255,240,145,0.68)";
            ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.arc(x + ts * 0.5, y + ts * 0.5, rPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
        } else if (s.getTile(gx, gy) !== "W" && s.getTile(gx, gy) !== "T") {
          ctx.fillStyle = ok ? "rgba(255,255,255,0.2)" : "rgba(255,215,90,0.2)";
          roundRect(ctx, x + 2, y + 2, ts - 4, ts - 4, 8); ctx.fill();
        }
      }

      if (this.selectedTile) {
        const { gx, gy } = this.selectedTile;
        const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
        ctx.strokeStyle = "#ffe66b";
        ctx.lineWidth = 3;
        roundRect(ctx, x + 2, y + 2, ts - 4, ts - 4, 9); ctx.stroke();
        const b = s.getBuildingAt(gx, gy);
        if (b) {
          const def = M.BUILDINGS[b.type];
          if (def && def.range) {
            let rng = def.range[Math.min(b.lv - 1, def.range.length - 1)] + (b.team === "player" ? s.academyBonusRange() : 0);
            if (b.type === "archer" && b.branch === "sniper") rng *= 1.35;
            const cx = this.offsetX + b.x * ts, cy = this.offsetY + b.y * ts;
            ctx.fillStyle = "rgba(255,240,145,0.11)";
            ctx.strokeStyle = "rgba(255,240,145,0.72)";
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(cx, cy, rng * ts, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
        }
      }

      // Raid Rally Flare marker
      if (s.raidRally) {
        const rx = this.offsetX + s.raidRally.x * ts, ry = this.offsetY + s.raidRally.y * ts;
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(rx, ry, ts * (0.45 + Math.sin(t * 10) * 0.1), 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#fde047";
        ctx.fillRect(rx - 1.5, ry - ts * 0.55, 3, ts * 0.55);
        ctx.beginPath(); ctx.moveTo(rx + 1, ry - ts * 0.55); ctx.lineTo(rx + ts * 0.3, ry - ts * 0.42); ctx.lineTo(rx + 1, ry - ts * 0.28); ctx.closePath(); ctx.fill();
      }

      // 7. Depth-Sorted Living World Drawables
      const drawList = [];
      if (s.mode === "home" && M.PEDESTAL_SPOTS) {
        M.PEDESTAL_SPOTS.forEach((sp, i) => {
          const gid = s.save.pedestals && s.save.pedestals[i];
          const g = gid ? s.guardianDef(gid) : null;
          drawList.push({ y: sp.y + 0.35, fn: () => this.drawPedestal(sp.x + 0.5, sp.y + 0.5, g, t + i, gid ? s.guardianEvo(gid) : 1) });
        });
      } else if (s.mode === "raid" && s.raidBase && s.raidBase.stealGuardian) {
        const g = s.guardianDef(s.raidBase.stealGuardian);
        drawList.push({ y: 4.9, fn: () => this.drawPedestal(8.5, 4.5, g, t, 1) });
      }
      // Corner lanterns flanking the Keep courtyard (glow golden at dusk/night!)
      if (s.mode === "home") {
        [{ x: 6.1, y: 3.1 }, { x: 8.9, y: 3.1 }, { x: 6.1, y: 5.9 }, { x: 8.9, y: 5.9 }].forEach((ln) => {
          drawList.push({ y: ln.y, fn: () => this.drawLantern(ln.x, ln.y, t, Math.max(nightAmt, duskAmt)) });
        });
        // Ambient villagers performing kingdom activities!
        s.villagers.forEach((v) => {
          drawList.push({ y: v.y, fn: () => this.drawVillager(v, t, nightAmt) });
        });
      }
      for (let gy = 0; gy < s.rows; gy++) {
        for (let gx = 0; gx < s.cols; gx++) {
          if (s.getTile(gx, gy) === "T") {
            drawList.push({ y: gy + 0.85, fn: () => this.drawTree(gx + 0.5, gy + 0.5, t + gx * 0.7 + gy, biome) });
          }
        }
      }
      s.buildings.forEach((b) => {
        if (b.hp <= 0) return;
        drawList.push({ y: b.y, fn: () => this.drawBuilding(b, t, nightAmt) });
      });
      s.units.forEach((u) => {
        if (u.hp <= 0) return;
        drawList.push({ y: u.y, fn: () => this.drawUnit(u, t, settings.colorblind) });
      });
      s.coins.forEach((c) => {
        drawList.push({ y: c.y + 0.2, fn: () => this.drawCoin(c, t) });
      });
      drawList.sort((a, b) => a.y - b.y);
      drawList.forEach((d) => d.fn());

      // 8. Projectiles & Distinctive FX Arcs (Lightning Bolts, Shockwave Rings, Heal Pulses)
      s.projectiles.forEach((pr) => this.drawProjectile(pr));
      s.fxArcs.forEach((fx) => {
        const a = Math.max(0, fx.life / fx.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        if (fx.kind === "ring") {
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = 4 * a + 1.5;
          const r = fx.r * ts * (1.05 - a * 0.45);
          ctx.beginPath(); ctx.arc(this.offsetX + fx.x * ts, this.offsetY + fx.y * ts, r, 0, Math.PI * 2); ctx.stroke();
        } else if (fx.kind === "bolt") {
          const x1 = this.offsetX + fx.x1 * ts, y1 = this.offsetY + fx.y1 * ts;
          const x2 = this.offsetX + fx.x2 * ts, y2 = this.offsetY + fx.y2 * ts;
          const mx = (x1 + x2) / 2 + (Math.random() - 0.5) * 14;
          const my = (y1 + y2) / 2 + (Math.random() - 0.5) * 14;
          ctx.strokeStyle = "#e0f2fe"; ctx.lineWidth = 4.5 * a;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(mx, my); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.strokeStyle = fx.color; ctx.lineWidth = 2.2 * a;
          ctx.stroke();
        }
        ctx.restore();
      });

      // 9. Particles
      s.particles.forEach((pt) => {
        const px = this.offsetX + pt.x * ts, py = this.offsetY + pt.y * ts;
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(px, py, pt.size * ts * (0.5 + a * 0.6), 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;

      // 10. Soaring Seabirds Overhead
      ctx.strokeStyle = nightAmt > 0.5 ? "rgba(226,232,240,0.6)" : "rgba(255,255,255,0.88)";
      ctx.lineWidth = 1.8;
      s.birds.forEach((b) => {
        const bx = this.offsetX + b.x * ts, by = this.offsetY + b.y * ts;
        const flap = Math.sin(b.phase) * 4;
        ctx.beginPath();
        ctx.moveTo(bx - 7, by + flap);
        ctx.quadraticCurveTo(bx - 3, by - 4, bx, by);
        ctx.quadraticCurveTo(bx + 3, by - 4, bx + 7, by + flap);
        ctx.stroke();
      });

      // 11. Subtle Weather (Blossom Petals / Soft Rain)
      if (!balanced && s.weather !== "clear") {
        if (s.weather === "petals") {
          ctx.fillStyle = "rgba(255,228,230,0.72)";
          for (let i = 0; i < 18; i++) {
            const px = ((i * 97 + t * 28) % (this.viewW + 40)) - 20;
            const py = ((i * 63 + t * 22) % (this.viewH + 40)) - 20;
            ctx.beginPath(); ctx.ellipse(px, py, 3.5, 2, t + i, 0, Math.PI * 2); ctx.fill();
          }
        } else if (s.weather === "rain") {
          ctx.strokeStyle = "rgba(186,230,253,0.34)";
          ctx.lineWidth = 1.2;
          for (let i = 0; i < 32; i++) {
            const px = ((i * 71 - t * 90) % this.viewW + this.viewW) % this.viewW;
            const py = ((i * 53 + t * 280) % this.viewH);
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 6, py + 14); ctx.stroke();
          }
        }
      }

      // 12. Cozy Day/Dusk/Night Atmospheric Wash
      if (duskAmt > 0.05) {
        ctx.fillStyle = `rgba(255,140,60,${duskAmt * 0.14})`;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }
      if (nightAmt > 0.05) {
        ctx.fillStyle = `rgba(12,26,56,${nightAmt * 0.32})`;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }

      // 13. Floating Combat Numbers
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      s.floats.forEach((fl) => {
        const px = this.offsetX + fl.x * ts, py = this.offsetY + fl.y * ts;
        const a = Math.min(1, (fl.life / fl.maxLife) * 1.4);
        const fsize = Math.round(Math.max(11, ts * 0.25) * fl.scale);
        ctx.globalAlpha = a;
        ctx.font = `800 ${fsize}px "Space Grotesk", system-ui, sans-serif`;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(14,18,28,0.88)";
        ctx.strokeText(fl.text, px, py);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, px, py);
      });
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    drawLantern(gx, gy, t, glowAmt) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
      ctx.fillStyle = "#4b3826";
      ctx.fillRect(x - 2, y - ts * 0.24, 4, ts * 0.26);
      ctx.fillStyle = glowAmt > 0.2 ? "#fde047" : "#f59e0b";
      ctx.beginPath(); ctx.arc(x, y - ts * 0.26, Math.max(2.5, ts * 0.06), 0, Math.PI * 2); ctx.fill();
      if (glowAmt > 0.15) {
        const r = ts * (0.45 + Math.sin(t * 5 + gx) * 0.05);
        const g = ctx.createRadialGradient(x, y - ts * 0.26, 2, x, y - ts * 0.26, r);
        g.addColorStop(0, `rgba(255,220,100,${glowAmt * 0.45})`);
        g.addColorStop(1, "rgba(255,220,100,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y - ts * 0.26, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    drawVillager(v, t, nightAmt) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + v.x * ts;
      const y = this.offsetY + v.y * ts - Math.abs(Math.sin(v.phase)) * ts * 0.06;
      const r = Math.max(3, ts * 0.09);
      ctx.fillStyle = "rgba(15,28,12,0.28)";
      ctx.beginPath(); ctx.ellipse(x, this.offsetY + v.y * ts + 2, r * 0.9, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = v.color;
      ctx.beginPath(); ctx.ellipse(x, y, r * 0.72, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f7d4b2";
      ctx.beginPath(); ctx.arc(x, y - r * 1.15, r * 0.58, 0, Math.PI * 2); ctx.fill();
      if (v.role === "carrier") {
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(x + r * 0.3, y - r * 0.4, r * 0.65, r * 0.55);
      } else if (v.role === "lantern" && nightAmt > 0.25) {
        ctx.fillStyle = "#fde047";
        ctx.beginPath(); ctx.arc(x + r * 0.8, y - r * 0.2, r * 0.45, 0, Math.PI * 2); ctx.fill();
      }
    }

    drawTree(gx, gy, phase, biome) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
      const sway = Math.sin(phase * 1.5) * ts * 0.03;
      ctx.fillStyle = "rgba(18,42,16,0.28)";
      ctx.beginPath(); ctx.ellipse(x + ts * 0.08, y + ts * 0.22, ts * 0.36, ts * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#6e4727";
      ctx.fillRect(x - ts * 0.08, y - ts * 0.08, ts * 0.16, ts * 0.28);
      const cols = biome === "ash" ? ["#47362b", "#664935", "#945a28"] : (biome === "storm" ? ["#1e3a4c", "#265568", "#327385"] : ["#236535", "#2f8545", "#48ae56"]);
      for (let i = 0; i < 3; i++) {
        const w = ts * (0.44 - i * 0.09);
        const bot = y - ts * (0.04 + i * 0.22);
        const top = bot - ts * 0.4;
        ctx.fillStyle = cols[i];
        ctx.beginPath();
        ctx.moveTo(x + sway * (i + 1) * 0.5, top);
        ctx.lineTo(x + w, bot);
        ctx.lineTo(x - w, bot);
        ctx.closePath(); ctx.fill();
      }
    }

    drawBuilding(b, t, nightAmt) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + b.x * ts, y = this.offsetY + b.y * ts;
      const flash = b.hitFlash > 0;
      const enemy = b.team === "enemy";
      const roofCol = enemy ? "#c93b46" : "#2563eb";
      const roofHi = enemy ? "#eb5c66" : "#4a94f5";

      ctx.fillStyle = "rgba(16,32,14,0.32)";
      ctx.beginPath(); ctx.ellipse(x, y + ts * 0.3, ts * 0.48, ts * 0.22, 0, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.translate(x, y);
      if (b.recoil > 0) ctx.scale(1 + b.recoil * 0.08, 1 - b.recoil * 0.08);

      if (b.type === "keep") {
        ctx.fillStyle = flash ? "#fff" : "#ded7c6";
        roundRect(ctx, -ts * 0.48, -ts * 0.42, ts * 0.96, ts * 0.72, 6); ctx.fill();
        ctx.strokeStyle = "#524a3e"; ctx.lineWidth = 2; ctx.stroke();
        [-0.4, 0.4].forEach((ox) => {
          ctx.fillStyle = flash ? "#fff" : "#ede7da";
          ctx.fillRect(ox * ts - ts * 0.14, -ts * 0.64, ts * 0.28, ts * 0.87);
          ctx.fillStyle = roofCol;
          ctx.beginPath();
          ctx.moveTo(ox * ts, -ts * 0.95 - (b.lv - 1) * 3.2);
          ctx.lineTo(ox * ts + ts * 0.19, -ts * 0.62);
          ctx.lineTo(ox * ts - ts * 0.19, -ts * 0.62);
          ctx.closePath(); ctx.fill();
        });
        ctx.fillStyle = roofHi;
        ctx.beginPath();
        ctx.moveTo(0, -ts * 1.08 - (b.lv - 1) * 4);
        ctx.lineTo(ts * 0.34, -ts * 0.42);
        ctx.lineTo(-ts * 0.34, -ts * 0.42);
        ctx.closePath(); ctx.fill();
        // Warm glowing windows at dusk/night!
        ctx.fillStyle = nightAmt > 0.25 ? "#fde047" : "#4b3826";
        ctx.fillRect(-ts * 0.28, -ts * 0.22, ts * 0.11, ts * 0.14);
        ctx.fillRect(ts * 0.17, -ts * 0.22, ts * 0.11, ts * 0.14);
        // Fluttering royal banner
        ctx.fillStyle = "#fde047";
        const wave = Math.sin(t * 5 + b.bob) * 3;
        ctx.beginPath();
        ctx.moveTo(0, -ts * 1.1 - (b.lv - 1) * 4);
        ctx.lineTo(ts * 0.27, -ts * 1.0 - (b.lv - 1) * 4 + wave);
        ctx.lineTo(0, -ts * 0.91 - (b.lv - 1) * 4);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#4d3520";
        roundRect(ctx, -ts * 0.16, -ts * 0.04, ts * 0.32, ts * 0.34, [ts * 0.15, ts * 0.15, 0, 0]); ctx.fill();
      } else if (b.type === "mine") {
        ctx.fillStyle = flash ? "#fff" : "#8f6a3e";
        roundRect(ctx, -ts * 0.42, -ts * 0.3, ts * 0.84, ts * 0.56, 7); ctx.fill();
        ctx.strokeStyle = "#4d351c"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#2b211a";
        roundRect(ctx, -ts * 0.22, -ts * 0.12, ts * 0.44, ts * 0.38, [10, 10, 0, 0]); ctx.fill();
        ctx.fillStyle = "#ffd647";
        ctx.beginPath(); ctx.arc(-ts * 0.08, ts * 0.2, ts * 0.1, 0, Math.PI * 2);
        ctx.arc(ts * 0.08, ts * 0.22, ts * 0.08, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(0, -ts * 0.36); ctx.rotate(t * (1.8 + b.lv * 0.55));
        ctx.strokeStyle = "#ffe26a"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, ts * 0.2, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-ts * 0.2, 0); ctx.lineTo(ts * 0.2, 0); ctx.stroke(); ctx.rotate(Math.PI / 4); }
        ctx.restore();
      } else if (b.type === "archer") {
        const isStone = b.lv >= 2;
        ctx.fillStyle = flash ? "#fff" : (isStone ? "#c7beb0" : "#9c7044");
        ctx.beginPath();
        ctx.moveTo(-ts * 0.28, -ts * 0.52); ctx.lineTo(ts * 0.28, -ts * 0.52);
        ctx.lineTo(ts * 0.36, ts * 0.28); ctx.lineTo(-ts * 0.36, ts * 0.28); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#4d4338"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = b.branch === "sniper" ? "#1e3a8a" : (b.branch === "volley" ? "#15803d" : "#8a5a32");
        roundRect(ctx, -ts * 0.38, -ts * 0.62, ts * 0.76, ts * 0.2, 4); ctx.fill();
        ctx.fillStyle = b.branch === "sniper" ? "#38bdf8" : (b.branch === "volley" ? "#4ade80" : roofCol);
        ctx.beginPath(); ctx.arc(0, -ts * 0.7, ts * (b.branch ? 0.19 : 0.16), 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(0, -ts * 0.7); ctx.rotate(b.angle);
        ctx.strokeStyle = "#ffe27a"; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(ts * 0.08, 0, ts * 0.19, -1.1, 1.1); ctx.stroke();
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
        roundRect(ctx, -ts * 0.18 - b.recoil * 5, -ts * (b.branch === "mortar" ? 0.16 : 0.13), ts * bLen, ts * (b.branch === "mortar" ? 0.32 : 0.26), 6); ctx.fill();
        ctx.fillStyle = b.branch === "shrapnel" ? "#38bdf8" : "#f2c14e";
        ctx.fillRect(ts * (bLen - 0.3) - b.recoil * 5, -ts * 0.15, ts * 0.09, ts * 0.3);
        ctx.restore();
      } else if (b.type === "arcane") {
        const cryCol = b.branch === "frost" ? "#38bdf8" : (b.branch === "storm" ? "#facc15" : "#c084fc");
        ctx.fillStyle = flash ? "#fff" : "#3b2d5c";
        ctx.beginPath();
        ctx.moveTo(-ts * 0.24, -ts * 0.46); ctx.lineTo(ts * 0.24, -ts * 0.46);
        ctx.lineTo(ts * 0.36, ts * 0.28); ctx.lineTo(-ts * 0.36, ts * 0.28); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#1e1b4b"; ctx.lineWidth = 2; ctx.stroke();
        // Floating pulsing crystal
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
        ctx.fillStyle = "#fff";
        ctx.fillRect(-ts * 0.05, -ts * 0.14, ts * 0.1, ts * 0.28);
        ctx.fillRect(-ts * 0.14, -ts * 0.05, ts * 0.28, ts * 0.1);
      } else if (b.type === "academy") {
        ctx.fillStyle = flash ? "#fff" : "#e2e8f0";
        roundRect(ctx, -ts * 0.42, -ts * 0.18, ts * 0.84, ts * 0.48, 6); ctx.fill();
        ctx.strokeStyle = "#1e3a8a"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#2563eb";
        ctx.beginPath(); ctx.arc(0, -ts * 0.18, ts * 0.36, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#facc15"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, -ts * 0.38); ctx.lineTo(ts * 0.28, -ts * 0.62); ctx.stroke();
      } else if (b.type === "trap") {
        ctx.fillStyle = b.cd > 0 ? "rgba(100,116,139,0.55)" : "rgba(56,189,248,0.4)";
        roundRect(ctx, -ts * 0.38, -ts * 0.26, ts * 0.76, ts * 0.52, 8); ctx.fill();
        ctx.strokeStyle = b.cd > 0 ? "#94a3b8" : "#38bdf8"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = b.cd > 0 ? "#cbd5e1" : "#e0f2fe";
        ctx.beginPath(); ctx.moveTo(0, -ts * 0.18); ctx.lineTo(ts * 0.14, 0); ctx.lineTo(0, ts * 0.18); ctx.lineTo(-ts * 0.14, 0); ctx.closePath(); ctx.fill();
      } else if (b.type === "barracks") {
        ctx.fillStyle = flash ? "#fff" : "#e3dac8";
        roundRect(ctx, -ts * 0.42, -ts * 0.22, ts * 0.84, ts * 0.5, 5); ctx.fill();
        ctx.strokeStyle = "#5c5346"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = roofCol;
        ctx.beginPath(); ctx.moveTo(0, -ts * 0.64); ctx.lineTo(ts * 0.48, -ts * 0.18); ctx.lineTo(-ts * 0.48, -ts * 0.18); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#2b2a30"; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = "#ffd95c";
        ctx.beginPath(); ctx.arc(0, ts * 0.04, ts * 0.13, 0, Math.PI * 2); ctx.fill();
      } else if (b.type === "wall") {
        // Auto-connect to adjacent walls!
        const hasL = this.sim.getBuildingAt(b.gx - 1, b.gy)?.type === "wall";
        const hasR = this.sim.getBuildingAt(b.gx + 1, b.gy)?.type === "wall";
        ctx.fillStyle = flash ? "#fff" : (enemy ? "#6e5c63" : (b.lv >= 4 ? "#64748b" : "#bfb8aa"));
        const wl = hasL ? -ts * 0.52 : -ts * 0.44;
        const wr = hasR ? ts * 0.52 : ts * 0.44;
        roundRect(ctx, wl, -ts * 0.34, wr - wl, ts * 0.64, hasL || hasR ? 2 : 5); ctx.fill();
        ctx.strokeStyle = "#4d473d"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = enemy ? "#8a737c" : (b.lv >= 4 ? "#94a3b8" : "#dbd5c9");
        ctx.fillRect(-ts * 0.4, -ts * 0.44, ts * 0.2, ts * 0.14);
        ctx.fillRect(-ts * 0.1, -ts * 0.44, ts * 0.2, ts * 0.14);
        ctx.fillRect(ts * 0.2, -ts * 0.44, ts * 0.2, ts * 0.14);
      }

      // Level / Branch Badge
      if (b.lv >= 2 || b.branch) {
        ctx.fillStyle = b.branch ? "rgba(30,27,75,0.9)" : "rgba(18,22,32,0.82)";
        roundRect(ctx, -ts * 0.28, ts * 0.22, ts * 0.56, ts * 0.21, 6); ctx.fill();
        ctx.font = `800 ${Math.max(8, Math.round(ts * 0.13))}px "Space Grotesk", sans-serif`;
        ctx.fillStyle = b.branch ? "#7ef2ff" : "#ffe26a";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(b.branch ? `L${b.lv}★` : `L${b.lv}`, 0, ts * 0.325);
      }
      ctx.restore();

      if (b.hp < b.maxHp || b.type === "keep") {
        this.drawHpBar(x, y - ts * (b.type === "keep" ? 1.1 : 0.82), ts * 0.78, b.hp / b.maxHp, enemy ? "#ff5c6c" : "#4fe38c");
      }
    }

    drawUnit(u, t, colorblind = false) {
      const ctx = this.ctx, ts = this.tileSize;
      const bob = u.state === "MOVE" || u.state === "CHASE" ? Math.abs(Math.sin(t * 11 + u.phase)) * ts * 0.09 : Math.sin(t * 3.5 + u.phase) * ts * 0.03;
      const lungeX = (u.lunge || 0) * u.facing * ts * 0.18;
      const x = this.offsetX + u.x * ts + lungeX;
      const y = this.offsetY + u.y * ts;
      const r = u.radius * ts;

      ctx.fillStyle = "rgba(15,28,12,0.34)";
      ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 0.92, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();

      if (u.type === "hero") {
        ctx.strokeStyle = "#ffe266"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 1.2 + Math.sin(t * 4) * 2, r * 0.54, 0, 0, Math.PI * 2); ctx.stroke();
      }
      if (u.isElite) {
        ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.ellipse(x, y + r * 0.44, r * 1.24 + Math.sin(t * 7) * 2, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      }
      if ((u.slowTimer || 0) > 0) {
        ctx.strokeStyle = "#7dd3fc"; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 1.1, r * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
      }
      if ((u.stunTimer || 0) > 0) {
        ctx.strokeStyle = "#fde047"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y - r * 1.5, r * 0.35, 0, Math.PI * 2); ctx.stroke();
      }

      const hoverY = u.flying ? ts * 0.34 + Math.sin(t * 6 + u.phase) * ts * 0.08 : 0;

      // Use handcrafted Hero Art for all 6 Heroes!
      if (u.type === "hero" && SP && SP.drawHeroArt) {
        ctx.save();
        ctx.translate(x, y - bob - hoverY);
        ctx.scale(u.facing, 1);
        SP.drawHeroArt(ctx, u.heroId || "commander", 0, 0, r * 0.98, t, {
          cape: u.capeColor,
          body: this.sim.currentSkin().id !== "royal" ? u.color : null,
          weapon: u.accent,
          flash: u.hitFlash > 0,
          lunge: u.lunge || 0
        });
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(x, y - bob - hoverY);
        ctx.scale(u.facing, 1);

        if (u.flying) {
          const wf = Math.sin(t * 14 + u.phase) * r * 0.55;
          ctx.fillStyle = "#fb923c"; ctx.strokeStyle = "#18202c"; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.2); ctx.lineTo(-r * 1.35, -r * 0.95 + wf); ctx.lineTo(-r * 0.95, r * 0.15 + wf * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
        }

        ctx.fillStyle = u.hitFlash > 0 ? "#ffffff" : ((u.slowTimer || 0) > 0 ? "#7dd3fc" : u.color);
        ctx.beginPath(); ctx.ellipse(0, 0, r * 0.72, r * 0.68, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#18202c"; ctx.lineWidth = 2; ctx.stroke();

        ctx.fillStyle = u.hitFlash > 0 ? "#ffffff" : (u.type === "giant" || u.type === "juggernaut" ? "#64748b" : (u.type === "goblin" ? "#66bd4b" : (u.type === "elemental" ? "#fef08a" : (u.type === "titan_boss" ? "#3b0764" : "#f7d4b2"))));
        ctx.beginPath(); ctx.arc(0, -r * 0.62, r * 0.48, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#18202c"; ctx.lineWidth = 1.8; ctx.stroke();

        // Eyes
        ctx.fillStyle = u.team === "enemy" ? (u.isBoss ? "#ff4257" : "#ffe375") : "#1a2433";
        ctx.beginPath();
        ctx.arc(r * 0.14, -r * 0.63, Math.max(1.2, r * 0.09), 0, Math.PI * 2);
        ctx.arc(r * 0.32, -r * 0.63, Math.max(1.1, r * 0.08), 0, Math.PI * 2);
        ctx.fill();

        // Distinctive Enemy Silhouette Details!
        if (u.shield) {
          ctx.fillStyle = "#cbd5e1"; ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 1.8;
          roundRect(ctx, r * 0.28, -r * 0.3, r * 0.48, r * 0.85, 5); ctx.fill(); ctx.stroke();
        } else if (u.healer) {
          ctx.fillStyle = "#bbf7d0";
          ctx.beginPath(); ctx.arc(0, -r * 1.15, r * 0.25, 0, Math.PI * 2); ctx.fill();
        } else if (u.type === "boss" || u.type === "titan_boss") {
          ctx.fillStyle = u.type === "titan_boss" ? "#f43f5e" : "#ffd647";
          ctx.beginPath();
          ctx.moveTo(-r * 0.42, -r * 0.96); ctx.lineTo(-r * 0.22, -r * 1.52);
          ctx.lineTo(0, -r * 1.08); ctx.lineTo(r * 0.22, -r * 1.52); ctx.lineTo(r * 0.42, -r * 0.96);
          ctx.closePath(); ctx.fill();
        } else if (u.type === "mage" || u.type === "necromancer") {
          ctx.fillStyle = u.type === "necromancer" ? "#4c1d95" : "#5c2aa3";
          ctx.beginPath(); ctx.moveTo(0, -r * 1.55); ctx.lineTo(r * 0.56, -r * 0.9); ctx.lineTo(-r * 0.56, -r * 0.9); ctx.closePath(); ctx.fill();
        } else if (u.type === "knight" || u.type === "juggernaut") {
          ctx.fillStyle = u.type === "juggernaut" ? "#1e293b" : "#d9e3f0";
          ctx.beginPath(); ctx.arc(0, -r * 0.72, r * 0.52, Math.PI, 0); ctx.fill();
        }

        if (u.type === "archer") {
          ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(r * 0.48, -r * 0.05, r * 0.42, -1.2, 1.2); ctx.stroke();
        } else if (u.type === "mage" || u.type === "necromancer") {
          ctx.fillStyle = u.type === "necromancer" ? "#c084fc" : "#ff9f43";
          ctx.beginPath(); ctx.arc(r * 0.76, -r * 0.38, r * 0.26, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      if (colorblind && u.team === "enemy") {
        ctx.fillStyle = "#fde047";
        ctx.beginPath(); ctx.moveTo(x, y - r * 1.9 - bob); ctx.lineTo(x + 4, y - r * 1.75 - bob); ctx.lineTo(x - 4, y - r * 1.75 - bob); ctx.closePath(); ctx.fill();
      }

      if (u.hp < u.maxHp || u.type === "hero" || u.isBoss || u.isElite) {
        this.drawHpBar(x, y - r * 1.68 - bob - hoverY, Math.max(28, r * 2.2), u.hp / u.maxHp, u.team === "enemy" ? (u.isElite ? "#facc15" : "#ff5268") : (u.type === "hero" ? "#ffe05c" : "#4fe38c"));
      }
    }

    drawPedestal(gx, gy, guardian, t, evoStage = 1) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
      const rar = guardian ? (M.RARITIES[guardian.rar] || M.RARITIES.common) : null;

      ctx.fillStyle = "rgba(18,32,14,0.28)";
      ctx.beginPath(); ctx.ellipse(x, y + ts * 0.18, ts * 0.36, ts * 0.17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e6dfd1";
      ctx.strokeStyle = rar ? rar.color : "#8c8273";
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(x, y + ts * 0.1, ts * 0.32, ts * 0.15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      if (guardian && rar && SP && SP.drawGuardian) {
        ctx.fillStyle = rar.glow;
        ctx.beginPath(); ctx.arc(x, y - ts * 0.14, ts * 0.28 + Math.sin(t * 4) * 2, 0, Math.PI * 2); ctx.fill();
        SP.drawGuardian(ctx, guardian.id, x, y - ts * 0.14, ts * 0.64, t, evoStage);
      } else {
        ctx.font = `800 ${Math.max(11, Math.round(ts * 0.24))}px "Space Grotesk", sans-serif`;
        ctx.fillStyle = "rgba(89,75,58,0.65)";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("+", x, y + ts * 0.09);
      }
    }

    drawCoin(c, t) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + c.x * ts;
      const y = this.offsetY + c.y * ts - c.z * ts * 0.6;
      const r = Math.max(5.5, ts * 0.14);
      const wobble = Math.abs(Math.cos(t * 7 + c.age * 5));
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.beginPath(); ctx.ellipse(x, this.offsetY + c.y * ts + 2, r * 0.75, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffd647"; ctx.strokeStyle = "#a66500"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(x, y, r * Math.max(0.35, wobble), r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    drawProjectile(pr) {
      const ctx = this.ctx, ts = this.tileSize;
      const p = Math.min(1, pr.t / pr.dur);
      const arcY = Math.sin(p * Math.PI) * pr.arc * ts * 0.65;
      const x = this.offsetX + pr.x * ts;
      const y = this.offsetY + pr.y * ts - arcY;
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.beginPath(); ctx.ellipse(x, this.offsetY + pr.y * ts, pr.kind === "cannon" ? 7 : 4, 3, 0, 0, Math.PI * 2); ctx.fill();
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
        ctx.strokeStyle = "#5c3b18"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.stroke();
        ctx.fillStyle = "#f4f7ff";
        ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(4, -3.5); ctx.lineTo(4, 3.5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    drawHpBar(cx, cy, w, pct, color) {
      const ctx = this.ctx;
      const h = 5;
      ctx.fillStyle = "rgba(12,18,28,0.82)";
      roundRect(ctx, cx - w / 2, cy, w, h, 3); ctx.fill();
      ctx.fillStyle = color;
      roundRect(ctx, cx - w / 2 + 1, cy + 1, Math.max(0, (w - 2) * Math.max(0, Math.min(1, pct))), h - 2, 2); ctx.fill();
    }
  }

  root.CV_RENDER = Renderer;
})(window);
