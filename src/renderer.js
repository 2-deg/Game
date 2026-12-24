/* Crownvale — Sunlit Miniature Diorama HTML5 Canvas Renderer
 * Inspired by Thronefall, Kingdom Rush, and Clash of Clans: bright ocean, cliff skirts,
 * swaying pines, illustrated multi-part buildings, expressive animated units, arcing projectiles & gold coins.
 */
(function (root) {
  "use strict";

  const M = root.CV_MAPS;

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
      this.resize(true);
    }

    resize(resetCam = false) {
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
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
      // On portrait phones, zoom IN by default on Home (Clash of Clans feel), and frame all 4 drop rims in Raid!
      const divW = this.sim.mode === "raid" ? 12.2 : 7.5;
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
      // Keep camera cleanly inside island bounds so players never get lost in blank water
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
      this.zoom = this.viewW < this.viewH ? 1.0 : 1.0;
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
      const t = s.time;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Screen shake on explosions / boss deaths
      if (s.shake > 0.01) {
        const mag = s.shake * s.shake * 10;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // 1. Animated sunlit turquoise ocean backdrop
      const seaGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
      seaGrad.addColorStop(0, "#2499c4");
      seaGrad.addColorStop(0.55, "#1980a8");
      seaGrad.addColorStop(1, "#125c7d");
      ctx.fillStyle = seaGrad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // Subtle rolling ocean glints
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 24; i++) {
        const wx = ((i * 173 + t * (14 + (i % 4) * 5)) % (this.viewW + 120)) - 60;
        const wy = (i * 97) % this.viewH;
        const wl = 24 + (i % 5) * 14;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + wl * 0.5, wy - 4, wx + wl, wy);
        ctx.stroke();
      }

      // Soft warm sun glow corner
      const sunG = ctx.createRadialGradient(this.viewW * 0.14, this.viewH * 0.08, 10, this.viewW * 0.14, this.viewH * 0.08, this.viewW * 0.55);
      sunG.addColorStop(0, "rgba(255,244,195,0.28)");
      sunG.addColorStop(1, "rgba(255,244,195,0)");
      ctx.fillStyle = sunG;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // Gentle drifting cloud puffs over the sea
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      for (let c = 0; c < 4; c++) {
        const cx = ((c * 340 + t * (12 + c * 3)) % (this.viewW + 260)) - 130;
        const cy = 90 + c * (this.viewH * 0.22);
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.arc(cx + 28, cy + 6, 26, 0, Math.PI * 2);
        ctx.arc(cx - 26, cy + 8, 22, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Shoreline animated foam + cliff skirt underneath island tiles
      const foamPulse = Math.sin(t * 2.2) * 2.2;
      for (let gy = 0; gy < s.rows; gy++) {
        for (let gx = 0; gx < s.cols; gx++) {
          if (s.getTile(gx, gy) === "W") continue;
          const x = this.offsetX + gx * ts;
          const y = this.offsetY + gy * ts;
          ctx.fillStyle = "rgba(218,248,255,0.42)";
          roundRect(ctx, x - 5 - foamPulse * 0.4, y - 3 - foamPulse * 0.3, ts + 10 + foamPulse * 0.8, ts + 18 + foamPulse * 0.5, ts * 0.24);
          ctx.fill();
        }
      }

      // Cliff skirt on exposed southern edges
      for (let gy = 0; gy < s.rows; gy++) {
        for (let gx = 0; gx < s.cols; gx++) {
          if (s.getTile(gx, gy) === "W") continue;
          const x = this.offsetX + gx * ts;
          const y = this.offsetY + gy * ts;
          if (s.getTile(gx, gy + 1) === "W") {
            ctx.fillStyle = "#6e5c47";
            ctx.fillRect(x, y + ts * 0.85, ts + 0.6, ts * 0.34);
            ctx.fillStyle = "#524333";
            ctx.fillRect(x, y + ts * 1.07, ts + 0.6, ts * 0.14);
          }
        }
      }

      // 3. Terrain Tiles (sunlit meadow checkerboard, stone roads, wooden spawn docks)
      for (let gy = 0; gy < s.rows; gy++) {
        for (let gx = 0; gx < s.cols; gx++) {
          const ch = s.getTile(gx, gy);
          if (ch === "W") continue;
          const x = this.offsetX + gx * ts;
          const y = this.offsetY + gy * ts;

          if (ch === "R") {
            // Cobblestone road
            ctx.fillStyle = (gx + gy) % 2 === 0 ? "#e2c792" : "#d8bb84";
            ctx.fillRect(x, y, ts + 0.5, ts + 0.5);
            ctx.fillStyle = "rgba(120,86,42,0.16)";
            roundRect(ctx, x + ts * 0.14, y + ts * 0.18, ts * 0.3, ts * 0.24, 4); ctx.fill();
            roundRect(ctx, x + ts * 0.54, y + ts * 0.56, ts * 0.32, ts * 0.22, 4); ctx.fill();
          } else if (ch === "S") {
            // Wooden Raider Dock / Bridge
            ctx.fillStyle = "#8c5c34";
            ctx.fillRect(x, y, ts + 0.5, ts + 0.5);
            ctx.fillStyle = "#b07b49";
            for (let p = 0; p < 4; p++) {
              ctx.fillRect(x + 2, y + p * (ts / 4) + 2, ts - 4, ts / 4 - 4);
            }
            // Subtle danger arrow indicator
            ctx.fillStyle = "rgba(255,95,95,0.75)";
            ctx.beginPath();
            ctx.arc(x + ts * 0.5, y + ts * 0.5, ts * 0.16 + Math.sin(t * 5) * 1.6, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Lush sunlit grass tile
            const alt = (gx + gy) % 2 === 0;
            ctx.fillStyle = alt ? "#74c250" : "#69b647";
            ctx.fillRect(x, y, ts + 0.5, ts + 0.5);
            // Delicate top highlight rim on exposed north edge
            if (s.getTile(gx, gy - 1) === "W") {
              ctx.fillStyle = "rgba(210,255,155,0.35)";
              ctx.fillRect(x, y, ts + 0.5, 4);
            }
            // Tiny decorative flowers / grass tufts (deterministic hash)
            const h = (gx * 37 + gy * 73) % 19;
            if (h === 0 || h === 7) {
              ctx.fillStyle = h === 0 ? "#fff5b5" : "#ffffff";
              ctx.beginPath(); ctx.arc(x + ts * 0.28, y + ts * 0.34, Math.max(2, ts * 0.055), 0, Math.PI * 2); ctx.fill();
              ctx.beginPath(); ctx.arc(x + ts * 0.72, y + ts * 0.72, Math.max(1.5, ts * 0.045), 0, Math.PI * 2); ctx.fill();
            } else if (h === 3 || h === 11) {
              ctx.fillStyle = "#529b35";
              ctx.fillRect(x + ts * 0.22, y + ts * 0.65, 2, 5);
              ctx.fillRect(x + ts * 0.26, y + ts * 0.62, 2, 7);
            }
          }

          // Raid Mode outer deploy rim highlight!
          if (s.mode === "raid" && (s.phase === "raid_prep" || s.phase === "raid_active") && s.canDeployAt(gx, gy)) {
            ctx.fillStyle = `rgba(70,220,255,${0.22 + Math.sin(t * 4.5) * 0.09})`;
            ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
            ctx.strokeStyle = "rgba(180,245,255,0.75)";
            ctx.lineWidth = 1.6;
            ctx.strokeRect(x + 2, y + 2, ts - 4, ts - 4);
          }
        }
      }

      // 4. Live A* Enemy Preview Paths (during Home Build Mode)
      if (s.mode === "home" && s.phase === "build" && s.previewPaths.length) {
        ctx.save();
        ctx.setLineDash([ts * 0.14, ts * 0.16]);
        ctx.lineDashOffset = -t * ts * 0.55;
        ctx.lineWidth = Math.max(2, ts * 0.055);
        ctx.strokeStyle = "rgba(255,78,78,0.58)";
        s.previewPaths.forEach((path) => {
          if (path.length < 2) return;
          ctx.beginPath();
          path.forEach((pt, idx) => {
            const px = this.offsetX + pt.x * ts;
            const py = this.offsetY + pt.y * ts;
            if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          });
          ctx.stroke();
        });
        ctx.restore();
      }

      // 5. Hover / Selected Tile Highlight + Tower Range Ring
      if (this.hoverTile && s.mode === "home") {
        const { gx, gy } = this.hoverTile;
        if (s.getTile(gx, gy) !== "W" && s.getTile(gx, gy) !== "T") {
          const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
          ctx.fillStyle = s.canBuildAt(gx, gy) ? "rgba(255,255,255,0.22)" : "rgba(255,215,90,0.20)";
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
        if (b && (b.type === "archer" || b.type === "cannon")) {
          const def = M.BUILDINGS[b.type];
          const rng = def.range[Math.min(b.lv - 1, def.range.length - 1)] * ts;
          const cx = this.offsetX + b.x * ts, cy = this.offsetY + b.y * ts;
          ctx.fillStyle = "rgba(255,240,145,0.12)";
          ctx.strokeStyle = "rgba(255,240,145,0.68)";
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy, rng, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }

      // 6. Depth-sorted Drawables: Pedestals, Pine Trees, Buildings, Units, Coins
      const drawList = [];
      if (s.mode === "home" && M.PEDESTAL_SPOTS) {
        M.PEDESTAL_SPOTS.forEach((sp, i) => {
          const gid = s.save.pedestals && s.save.pedestals[i];
          const g = gid ? s.guardianDef(gid) : null;
          drawList.push({ y: sp.y + 0.35, fn: () => this.drawPedestal(sp.x + 0.5, sp.y + 0.5, g, t + i) });
        });
      } else if (s.mode === "raid" && s.raidBase && s.raidBase.stealGuardian) {
        const g = s.guardianDef(s.raidBase.stealGuardian);
        drawList.push({ y: 4.9, fn: () => this.drawPedestal(8.5, 4.5, g, t) });
      }
      for (let gy = 0; gy < s.rows; gy++) {
        for (let gx = 0; gx < s.cols; gx++) {
          if (s.getTile(gx, gy) === "T") {
            drawList.push({ y: gy + 0.85, fn: () => this.drawTree(gx + 0.5, gy + 0.5, t + gx * 0.7 + gy) });
          }
        }
      }
      s.buildings.forEach((b) => {
        if (b.hp <= 0) return;
        drawList.push({ y: b.y, fn: () => this.drawBuilding(b, t) });
      });
      s.units.forEach((u) => {
        if (u.hp <= 0) return;
        drawList.push({ y: u.y, fn: () => this.drawUnit(u, t) });
      });
      s.coins.forEach((c) => {
        drawList.push({ y: c.y + 0.2, fn: () => this.drawCoin(c, t) });
      });
      drawList.sort((a, b) => a.y - b.y);
      drawList.forEach((d) => d.fn());

      // 7. Projectiles & Ground Shadows
      s.projectiles.forEach((pr) => this.drawProjectile(pr));

      // 8. Dust & Explosion Particles
      s.particles.forEach((pt) => {
        const px = this.offsetX + pt.x * ts;
        const py = this.offsetY + pt.y * ts;
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(px, py, pt.size * ts * (0.5 + a * 0.6), 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;

      // 9. Crisp Floating Numbers (+Gold, -Dmg, CRIT!)
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      s.floats.forEach((fl) => {
        const px = this.offsetX + fl.x * ts;
        const py = this.offsetY + fl.y * ts;
        const a = Math.min(1, (fl.life / fl.maxLife) * 1.4);
        const fsize = Math.round(Math.max(12, ts * 0.27) * fl.scale);
        ctx.globalAlpha = a;
        ctx.font = `800 ${fsize}px "Space Grotesk", system-ui, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(18,22,30,0.85)";
        ctx.strokeText(fl.text, px, py);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, px, py);
      });
      ctx.globalAlpha = 1;

      ctx.restore();
    }

    drawTree(gx, gy, phase) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts, y = this.offsetY + gy * ts;
      const sway = Math.sin(phase * 1.6) * ts * 0.03;

      ctx.fillStyle = "rgba(18,42,16,0.28)";
      ctx.beginPath(); ctx.ellipse(x + ts * 0.08, y + ts * 0.2, ts * 0.34, ts * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      // Trunk
      ctx.fillStyle = "#6e4727";
      ctx.fillRect(x - ts * 0.08, y - ts * 0.08, ts * 0.16, ts * 0.28);
      // 3 stacked lush pine tiers
      const cols = ["#266b38", "#318544", "#44a852"];
      for (let i = 0; i < 3; i++) {
        const w = ts * (0.42 - i * 0.09);
        const bot = y - ts * (0.04 + i * 0.22);
        const top = bot - ts * 0.38;
        ctx.fillStyle = cols[i];
        ctx.beginPath();
        ctx.moveTo(x + sway * (i + 1) * 0.5, top);
        ctx.lineTo(x + w, bot);
        ctx.lineTo(x - w, bot);
        ctx.closePath();
        ctx.fill();
      }
    }

    drawBuilding(b, t) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + b.x * ts, y = this.offsetY + b.y * ts;
      const flash = b.hitFlash > 0;
      const enemy = b.team === "enemy";
      const roofCol = enemy ? "#c93b46" : "#2872d8";
      const roofHi = enemy ? "#eb5c66" : "#4a94f5";

      // Soft contact shadow
      ctx.fillStyle = "rgba(16,32,14,0.32)";
      ctx.beginPath(); ctx.ellipse(x, y + ts * 0.3, ts * 0.48, ts * 0.22, 0, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.translate(x, y);
      if (b.recoil > 0) ctx.scale(1 + b.recoil * 0.08, 1 - b.recoil * 0.08);

      if (b.type === "keep") {
        // Grand stone citadel keep!
        ctx.fillStyle = flash ? "#fff" : "#dcd4c3";
        roundRect(ctx, -ts * 0.48, -ts * 0.42, ts * 0.96, ts * 0.72, 6); ctx.fill();
        ctx.strokeStyle = "#5c5346"; ctx.lineWidth = 2; ctx.stroke();
        // Side turrets
        [-0.4, 0.4].forEach((ox) => {
          ctx.fillStyle = flash ? "#fff" : "#ebe5d8";
          ctx.fillRect(ox * ts - ts * 0.14, -ts * 0.62, ts * 0.28, ts * 0.85);
          ctx.fillStyle = roofCol;
          ctx.beginPath();
          ctx.moveTo(ox * ts, -ts * 0.92 - (b.lv - 1) * 3);
          ctx.lineTo(ox * ts + ts * 0.18, -ts * 0.6);
          ctx.lineTo(ox * ts - ts * 0.18, -ts * 0.6);
          ctx.closePath(); ctx.fill();
        });
        // Central tower + fluttering banner
        ctx.fillStyle = roofHi;
        ctx.beginPath();
        ctx.moveTo(0, -ts * 1.02 - (b.lv - 1) * 4);
        ctx.lineTo(ts * 0.32, -ts * 0.42);
        ctx.lineTo(-ts * 0.32, -ts * 0.42);
        ctx.closePath(); ctx.fill();
        // Flag
        ctx.fillStyle = "#ffe05c";
        const wave = Math.sin(t * 5 + b.bob) * 3;
        ctx.beginPath();
        ctx.moveTo(0, -ts * 1.05 - (b.lv - 1) * 4);
        ctx.lineTo(ts * 0.26, -ts * 0.96 - (b.lv - 1) * 4 + wave);
        ctx.lineTo(0, -ts * 0.88 - (b.lv - 1) * 4);
        ctx.closePath(); ctx.fill();
        // Gate arch
        ctx.fillStyle = "#4d3520";
        roundRect(ctx, -ts * 0.16, -ts * 0.04, ts * 0.32, ts * 0.34, [ts * 0.15, ts * 0.15, 0, 0]); ctx.fill();
      } else if (b.type === "mine") {
        // Gold Mine shaft + spinning golden gear wheel!
        ctx.fillStyle = flash ? "#fff" : "#8f6a3e";
        roundRect(ctx, -ts * 0.42, -ts * 0.3, ts * 0.84, ts * 0.56, 7); ctx.fill();
        ctx.strokeStyle = "#4d351c"; ctx.lineWidth = 2; ctx.stroke();
        // Dark cave mouth
        ctx.fillStyle = "#2b211a";
        roundRect(ctx, -ts * 0.22, -ts * 0.12, ts * 0.44, ts * 0.38, [10, 10, 0, 0]); ctx.fill();
        // Sparkling gold pile
        ctx.fillStyle = "#ffd647";
        ctx.beginPath(); ctx.arc(-ts * 0.08, ts * 0.2, ts * 0.1, 0, Math.PI * 2);
        ctx.arc(ts * 0.08, ts * 0.22, ts * 0.08, 0, Math.PI * 2); ctx.fill();
        // Spinning wheel on roof
        ctx.save();
        ctx.translate(0, -ts * 0.36);
        ctx.rotate(t * (1.8 + b.lv * 0.6));
        ctx.strokeStyle = "#ffe26a"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, ts * 0.2, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          ctx.beginPath(); ctx.moveTo(-ts * 0.2, 0); ctx.lineTo(ts * 0.2, 0); ctx.stroke();
          ctx.rotate(Math.PI / 4);
        }
        ctx.restore();
      } else if (b.type === "archer") {
        // Stone Archer Tower with wooden platform & battlements
        ctx.fillStyle = flash ? "#fff" : "#c7beb0";
        ctx.beginPath();
        ctx.moveTo(-ts * 0.28, -ts * 0.52);
        ctx.lineTo(ts * 0.28, -ts * 0.52);
        ctx.lineTo(ts * 0.36, ts * 0.28);
        ctx.lineTo(-ts * 0.36, ts * 0.28);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#5c5346"; ctx.lineWidth = 2; ctx.stroke();
        // Battlement crown
        ctx.fillStyle = "#8a5a32";
        roundRect(ctx, -ts * 0.36, -ts * 0.62, ts * 0.72, ts * 0.2, 4); ctx.fill();
        // Pointed banner cap
        ctx.fillStyle = roofCol;
        ctx.beginPath(); ctx.arc(0, -ts * 0.68, ts * 0.16, 0, Math.PI * 2); ctx.fill();
        // Rotating bow turret
        ctx.save();
        ctx.translate(0, -ts * 0.68);
        ctx.rotate(b.angle);
        ctx.strokeStyle = "#ffe27a"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(ts * 0.08, 0, ts * 0.18, -1.1, 1.1); ctx.stroke();
        ctx.restore();
      } else if (b.type === "cannon") {
        // Heavy circular stone base + rotating bronze barrel
        ctx.fillStyle = flash ? "#fff" : "#9c968b";
        ctx.beginPath(); ctx.arc(0, ts * 0.04, ts * 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#4d473d"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#6e4e2d";
        ctx.beginPath(); ctx.arc(0, -ts * 0.05, ts * 0.26, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.translate(0, -ts * 0.08);
        ctx.rotate(b.angle);
        ctx.fillStyle = enemy ? "#3a252a" : "#2f3847";
        roundRect(ctx, -ts * 0.18 - b.recoil * 5, -ts * 0.13, ts * 0.56, ts * 0.26, 6); ctx.fill();
        ctx.fillStyle = "#f2c14e";
        ctx.fillRect(ts * 0.26 - b.recoil * 5, -ts * 0.14, ts * 0.08, ts * 0.28);
        ctx.restore();
      } else if (b.type === "barracks") {
        // Cozy blue/red pitched-roof training hall
        ctx.fillStyle = flash ? "#fff" : "#e3dac8";
        roundRect(ctx, -ts * 0.42, -ts * 0.22, ts * 0.84, ts * 0.5, 5); ctx.fill();
        ctx.strokeStyle = "#5c5346"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = roofCol;
        ctx.beginPath();
        ctx.moveTo(0, -ts * 0.64);
        ctx.lineTo(ts * 0.48, -ts * 0.18);
        ctx.lineTo(-ts * 0.48, -ts * 0.18);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#2b2a30"; ctx.lineWidth = 1.6; ctx.stroke();
        // Shield emblem
        ctx.fillStyle = "#ffd95c";
        ctx.beginPath(); ctx.arc(0, ts * 0.04, ts * 0.13, 0, Math.PI * 2); ctx.fill();
      } else if (b.type === "wall") {
        // Crenellated stone wall block
        ctx.fillStyle = flash ? "#fff" : (enemy ? "#6e5c63" : "#bfb8aa");
        roundRect(ctx, -ts * 0.48, -ts * 0.34, ts * 0.96, ts * 0.64, 5); ctx.fill();
        ctx.strokeStyle = "#4d473d"; ctx.lineWidth = 2; ctx.stroke();
        // Top merlons
        ctx.fillStyle = enemy ? "#8a737c" : "#dbd5c9";
        ctx.fillRect(-ts * 0.42, -ts * 0.44, ts * 0.22, ts * 0.14);
        ctx.fillRect(-ts * 0.11, -ts * 0.44, ts * 0.22, ts * 0.14);
        ctx.fillRect(ts * 0.2, -ts * 0.44, ts * 0.22, ts * 0.14);
      }

      // Level stars badge for Lv 2+
      if (b.lv >= 2) {
        ctx.fillStyle = "rgba(18,22,32,0.82)";
        roundRect(ctx, -ts * 0.24, ts * 0.22, ts * 0.48, ts * 0.2, 6); ctx.fill();
        ctx.font = `800 ${Math.max(8, Math.round(ts * 0.14))}px "Space Grotesk", sans-serif`;
        ctx.fillStyle = "#ffe26a";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(`L${b.lv}`, 0, ts * 0.32);
      }
      ctx.restore();

      // HP Bar (only when damaged or Keep!)
      if (b.hp < b.maxHp || b.type === "keep") {
        this.drawHpBar(x, y - ts * (b.type === "keep" ? 1.05 : 0.78), ts * 0.78, b.hp / b.maxHp, enemy ? "#ff5c6c" : "#4fe38c");
      }
    }

    drawUnit(u, t) {
      const ctx = this.ctx, ts = this.tileSize;
      const bob = u.state === "MOVE" || u.state === "CHASE" ? Math.abs(Math.sin(t * 11 + u.phase)) * ts * 0.1 : Math.sin(t * 3.5 + u.phase) * ts * 0.03;
      const lungeX = (u.lunge || 0) * u.facing * ts * 0.18;
      const x = this.offsetX + u.x * ts + lungeX;
      const y = this.offsetY + u.y * ts;
      const r = u.radius * ts;

      // Ground shadow
      ctx.fillStyle = "rgba(15,28,12,0.34)";
      ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 0.92, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();

      // Hero Golden Ring Aura
      if (u.type === "hero") {
        ctx.strokeStyle = "#ffe266";
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 1.18 + Math.sin(t * 4) * 2, r * 0.54, 0, 0, Math.PI * 2); ctx.stroke();
      }

      // Rage Aura ring on boosted friendly units!
      if (u.team === "player" && this.sim.rageTimer > 0) {
        ctx.strokeStyle = "#4fe38c";
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 1.15 + Math.sin(t * 9) * 2, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      }
      // ELITE Crimson-Gold Danger Ring!
      if (u.isElite) {
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.ellipse(x, y + r * 0.44, r * 1.24 + Math.sin(t * 7) * 2.5, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      }
      // Frost Slow Ring!
      if ((u.slowTimer || 0) > 0) {
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(x, y + r * 0.42, r * 1.1, r * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
      }

      const hoverY = u.flying ? ts * 0.34 + Math.sin(t * 6 + u.phase) * ts * 0.08 : 0;

      ctx.save();
      ctx.translate(x, y - bob - hoverY);
      ctx.scale(u.facing, 1);

      // Flapping Wings for Flying Wyrm / Phoenix Queen / Dragonlord!
      if (u.flying) {
        const wingFlap = Math.sin(t * 14 + u.phase) * r * 0.55;
        ctx.fillStyle = u.team === "enemy" ? "#fb923c" : (u.heroId === "dragonlord" ? "#facc15" : "#fb7185");
        ctx.strokeStyle = "#18202c"; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, -r * 0.2);
        ctx.lineTo(-r * 1.35, -r * 0.95 + wingFlap);
        ctx.lineTo(-r * 0.95, r * 0.15 + wingFlap * 0.5);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }

      // Fluttering Hero Cape (reflects equipped Skin!)
      if (u.type === "hero") {
        ctx.fillStyle = u.capeColor || "#e63946";
        ctx.beginPath();
        ctx.moveTo(-r * 0.25, -r * 0.25);
        ctx.lineTo(-r * 1.05, r * 0.28 + Math.sin(t * 8) * 3);
        ctx.lineTo(-r * 0.35, r * 0.35);
        ctx.closePath(); ctx.fill();
      }

      // Body Torso
      ctx.fillStyle = u.hitFlash > 0 ? "#ffffff" : ((u.slowTimer || 0) > 0 ? "#7dd3fc" : u.color);
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.72, r * 0.68, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#18202c"; ctx.lineWidth = 2; ctx.stroke();

      // Head / Helmet
      ctx.fillStyle = u.hitFlash > 0 ? "#ffffff" : (u.type === "giant" || u.type === "juggernaut" ? "#64748b" : (u.type === "goblin" ? "#66bd4b" : (u.type === "titan_boss" ? "#3b0764" : "#f7d4b2")));
      ctx.beginPath(); ctx.arc(0, -r * 0.62, r * 0.48, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#18202c"; ctx.lineWidth = 1.8; ctx.stroke();

      // Expressive eyes
      ctx.fillStyle = u.team === "enemy" ? (u.isBoss ? "#ff4257" : "#ffe375") : "#1a2433";
      ctx.beginPath();
      ctx.arc(r * 0.14, -r * 0.63, Math.max(1.2, r * 0.09), 0, Math.PI * 2);
      ctx.arc(r * 0.32, -r * 0.63, Math.max(1.1, r * 0.08), 0, Math.PI * 2);
      ctx.fill();

      // Role Silhouette Detail (Crown / Horns / Wizard Hood / Helmet!)
      if (u.type === "hero" || u.type === "boss" || u.type === "titan_boss") {
        ctx.fillStyle = u.type === "titan_boss" ? "#f43f5e" : "#ffd647";
        ctx.beginPath();
        ctx.moveTo(-r * 0.4, -r * 0.96);
        ctx.lineTo(-r * 0.22, -r * (u.type === "titan_boss" ? 1.52 : 1.32));
        ctx.lineTo(0, -r * 1.08);
        ctx.lineTo(r * 0.22, -r * (u.type === "titan_boss" ? 1.52 : 1.32));
        ctx.lineTo(r * 0.4, -r * 0.96);
        ctx.closePath(); ctx.fill();
      } else if (u.type === "mage" || u.type === "necromancer") {
        ctx.fillStyle = u.type === "necromancer" ? "#4c1d95" : "#5c2aa3";
        ctx.beginPath(); ctx.moveTo(0, -r * 1.55); ctx.lineTo(r * 0.56, -r * 0.9); ctx.lineTo(-r * 0.56, -r * 0.9); ctx.closePath(); ctx.fill();
      } else if (u.type === "knight" || u.type === "juggernaut") {
        ctx.fillStyle = u.type === "juggernaut" ? "#1e293b" : "#d9e3f0";
        ctx.beginPath(); ctx.arc(0, -r * 0.72, r * 0.52, Math.PI, 0); ctx.fill();
        ctx.fillStyle = u.type === "juggernaut" ? "#f43f5e" : "#3b82f6";
        ctx.strokeStyle = "#e8f1ff"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(-r * 0.42, r * 0.06, r * 0.34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }

      // Weapon / Prop
      if (u.type === "hero" || u.type === "knight" || u.type === "boss" || u.type === "titan_boss" || u.type === "juggernaut") {
        const wLen = u.type === "hero" ? (1.05 + (this.sim.save.weaponTier || 0) * 0.14) : 1.1;
        ctx.strokeStyle = u.type === "hero" ? (u.accent || "#ffe675") : (u.isBoss ? "#ff6b76" : "#eef4ff");
        ctx.lineWidth = Math.max(2.5, r * (u.type === "hero" || u.isBoss ? 0.28 : 0.22));
        ctx.beginPath(); ctx.moveTo(r * 0.4, r * 0.1); ctx.lineTo(r * wLen, -r * (0.65 + (wLen - 1.05))); ctx.stroke();
      } else if (u.type === "archer") {
        ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(r * 0.48, -r * 0.05, r * 0.45, -1.2, 1.2); ctx.stroke();
      } else if (u.type === "mage" || u.type === "necromancer") {
        ctx.fillStyle = u.type === "necromancer" ? "#c084fc" : "#ff9f43";
        ctx.beginPath(); ctx.arc(r * 0.78, -r * 0.38, r * 0.28, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      if (u.hp < u.maxHp || u.type === "hero" || u.isBoss || u.isElite) {
        this.drawHpBar(x, y - r * 1.68 - bob - hoverY, Math.max(28, r * 2.2), u.hp / u.maxHp, u.team === "enemy" ? (u.isElite ? "#facc15" : "#ff5268") : (u.type === "hero" ? "#ffe05c" : "#4fe38c"));
      }
    }

    drawPedestal(gx, gy, guardian, t) {
      const ctx = this.ctx, ts = this.tileSize;
      const x = this.offsetX + gx * ts;
      const y = this.offsetY + gy * ts;
      const rar = guardian ? (M.RARITIES[guardian.rar] || M.RARITIES.common) : null;

      // Stone pedestal pad
      ctx.fillStyle = "rgba(18,32,14,0.28)";
      ctx.beginPath(); ctx.ellipse(x, y + ts * 0.18, ts * 0.34, ts * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#dfd6c5";
      ctx.strokeStyle = rar ? rar.color : "#8c8273";
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(x, y + ts * 0.1, ts * 0.3, ts * 0.14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      if (guardian && rar) {
        const hover = Math.sin(t * 3.4) * ts * 0.08;
        ctx.fillStyle = rar.glow;
        ctx.beginPath(); ctx.arc(x, y - ts * 0.16 + hover, ts * 0.26 + Math.sin(t * 4) * 2, 0, Math.PI * 2); ctx.fill();
        ctx.font = `${Math.max(14, Math.round(ts * 0.44))}px sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(guardian.ico, x, y - ts * 0.16 + hover);
      } else {
        ctx.font = `800 ${Math.max(10, Math.round(ts * 0.2))}px "Space Grotesk", sans-serif`;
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

      ctx.fillStyle = "#ffd647";
      ctx.strokeStyle = "#a66500";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(x, y, r * Math.max(0.35, wobble), r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff8c4";
      ctx.beginPath(); ctx.arc(x - r * 0.2 * wobble, y - r * 0.22, r * 0.22, 0, Math.PI * 2); ctx.fill();
    }

    drawProjectile(pr) {
      const ctx = this.ctx, ts = this.tileSize;
      const p = Math.min(1, pr.t / pr.dur);
      const arcY = Math.sin(p * Math.PI) * pr.arc * ts * 0.65;
      const x = this.offsetX + pr.x * ts;
      const y = this.offsetY + pr.y * ts - arcY;

      // Ground shadow
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.beginPath(); ctx.ellipse(x, this.offsetY + pr.y * ts, pr.kind === "cannon" ? 7 : 4, 3, 0, 0, Math.PI * 2); ctx.fill();

      if (pr.kind === "cannon") {
        ctx.fillStyle = "#2b303a";
        ctx.beginPath(); ctx.arc(x, y, Math.max(5.5, ts * 0.13), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffae42";
        ctx.beginPath(); ctx.arc(x - 2, y - 2, Math.max(2, ts * 0.05), 0, Math.PI * 2); ctx.fill();
      } else if (pr.kind === "fire") {
        ctx.fillStyle = "#ff8533";
        ctx.beginPath(); ctx.arc(x, y, Math.max(6, ts * 0.14), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff2a8";
        ctx.beginPath(); ctx.arc(x, y, Math.max(3, ts * 0.07), 0, Math.PI * 2); ctx.fill();
      } else {
        const ang = Math.atan2(pr.ty - pr.sy, pr.tx - pr.sx);
        ctx.save();
        ctx.translate(x, y); ctx.rotate(ang);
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
