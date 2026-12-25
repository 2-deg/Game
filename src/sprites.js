/* Crownvale v4 — Handcrafted Procedural Fantasy Sprites
 * Draws distinctive Guardians (NO emojis!), Heroes, Enemies, Bosses, and Evolved Buildings
 * both on the live island canvas AND inside UI showcase portraits (Hero Hall, Sanctuary, Drop Reveal).
 */
(function (root) {
  "use strict";

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function safeColor(c, fallback = "#a855f7") {
    if (typeof c !== "string") return fallback;
    const s = c.trim();
    if (!s || s.includes("undefined") || s.includes("null") || s.includes("NaN")) return fallback;
    return s;
  }

  function hexAlpha(color, alphaHex = "66", fallback = "#a855f7") {
    const c = safeColor(color, fallback);
    if (/^#[0-9a-fA-F]{6}$/.test(c)) return c + alphaHex;
    if (/^#[0-9a-fA-F]{3}$/.test(c)) {
      return "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] + alphaHex;
    }
    return c;
  }

  // ====== ILLUSTRATED GUARDIAN CREATURES (12 unique silhouettes + Stage I/II/III evolutions!) ======
  function drawGuardian(ctx, id, x, y, sz, t = 0, evoStage = 1) {
    const hover = Math.sin(t * 3.1) * sz * 0.08;
    const cy = y + hover;
    ctx.save();
    ctx.translate(x, cy);

    // Evolution crown aura for Stage II / III
    if (evoStage >= 2) {
      ctx.strokeStyle = evoStage >= 3 ? "rgba(250,204,21,0.9)" : "rgba(125,211,252,0.8)";
      ctx.lineWidth = Math.max(1.5, sz * 0.06);
      ctx.beginPath();
      ctx.arc(0, 0, sz * (0.62 + (evoStage - 1) * 0.07) + Math.sin(t * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    const stroke = "#17202b";
    ctx.lineWidth = Math.max(1.2, sz * 0.055);
    ctx.strokeStyle = stroke;
    ctx.lineJoin = "round";

    switch (id) {
      case "slime_gold": {
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.moveTo(-sz * 0.42, sz * 0.24);
        ctx.quadraticCurveTo(-sz * 0.46, -sz * 0.36, 0, -sz * 0.36);
        ctx.quadraticCurveTo(sz * 0.46, -sz * 0.36, sz * 0.42, sz * 0.24);
        ctx.quadraticCurveTo(0, sz * 0.36, -sz * 0.42, sz * 0.24);
        ctx.fill(); ctx.stroke();
        // Gloss + inner coin glint
        ctx.fillStyle = "#fde047";
        ctx.beginPath(); ctx.arc(0, sz * 0.08, sz * 0.14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.beginPath(); ctx.ellipse(-sz * 0.16, -sz * 0.14, sz * 0.12, sz * 0.06, -0.5, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case "owl_scout": {
        const fl = Math.sin(t * 7) * sz * 0.08;
        ctx.fillStyle = "#8d6e63";
        ctx.beginPath(); ctx.ellipse(-sz * 0.36, -sz * 0.02 + fl, sz * 0.16, sz * 0.26, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(sz * 0.36, -sz * 0.02 + fl, sz * 0.16, sz * 0.26, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#a1887f";
        ctx.beginPath(); ctx.ellipse(0, 0, sz * 0.34, sz * 0.38, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#fef3c7";
        ctx.beginPath(); ctx.ellipse(0, sz * 0.12, sz * 0.2, sz * 0.22, 0, 0, Math.PI * 2); ctx.fill();
        // Ear tufts & golden beak
        ctx.fillStyle = "#6d4c41";
        ctx.beginPath(); ctx.moveTo(-sz * 0.25, -sz * 0.28); ctx.lineTo(-sz * 0.34, -sz * 0.48); ctx.lineTo(-sz * 0.08, -sz * 0.34); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sz * 0.25, -sz * 0.28); ctx.lineTo(sz * 0.34, -sz * 0.48); ctx.lineTo(sz * 0.08, -sz * 0.34); ctx.fill();
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath(); ctx.moveTo(-sz * 0.08, -sz * 0.05); ctx.lineTo(sz * 0.08, -sz * 0.05); ctx.lineTo(0, sz * 0.08); ctx.closePath(); ctx.fill();
        break;
      }
      case "fox_spark": {
        // Twin glowing spark tails
        ctx.fillStyle = "#fb923c";
        ctx.beginPath(); ctx.ellipse(-sz * 0.34, sz * 0.1, sz * 0.26, sz * 0.13, -0.6 + Math.sin(t * 6) * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#fef08a";
        ctx.beginPath(); ctx.arc(-sz * 0.5, -sz * 0.02, sz * 0.08, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f97316";
        ctx.beginPath(); ctx.ellipse(0, sz * 0.08, sz * 0.28, sz * 0.25, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(sz * 0.04, -sz * 0.18, sz * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Ears
        ctx.fillStyle = "#ea580c";
        ctx.beginPath(); ctx.moveTo(-sz * 0.16, -sz * 0.3); ctx.lineTo(-sz * 0.24, -sz * 0.54); ctx.lineTo(-sz * 0.02, -sz * 0.38); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sz * 0.16, -sz * 0.3); ctx.lineTo(sz * 0.26, -sz * 0.54); ctx.lineTo(sz * 0.04, -sz * 0.38); ctx.fill(); ctx.stroke();
        break;
      }
      case "turtle_iron": {
        ctx.fillStyle = "#4d7c0f";
        ctx.beginPath(); ctx.arc(-sz * 0.32, sz * 0.18, sz * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(sz * 0.36, sz * 0.06, sz * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Armored domed shell
        ctx.fillStyle = "#475569";
        ctx.beginPath(); ctx.arc(0, sz * 0.12, sz * 0.38, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = Math.max(1.2, sz * 0.05);
        ctx.beginPath(); ctx.moveTo(-sz * 0.24, sz * 0.04); ctx.lineTo(0, -sz * 0.16); ctx.lineTo(sz * 0.24, sz * 0.04); ctx.stroke();
        break;
      }
      case "wolf_storm": {
        // Electric mane
        ctx.fillStyle = "#6366f1";
        ctx.beginPath(); ctx.arc(0, -sz * 0.08, sz * 0.38, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#312e81";
        ctx.beginPath(); ctx.ellipse(0, sz * 0.12, sz * 0.26, sz * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#a5b4fc";
        ctx.beginPath(); ctx.moveTo(-sz * 0.2, -sz * 0.32); ctx.lineTo(-sz * 0.3, -sz * 0.56); ctx.lineTo(-sz * 0.04, -sz * 0.4); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sz * 0.2, -sz * 0.32); ctx.lineTo(sz * 0.3, -sz * 0.56); ctx.lineTo(sz * 0.04, -sz * 0.4); ctx.fill();
        // Bolt crest
        ctx.fillStyle = "#fde047";
        ctx.beginPath(); ctx.moveTo(sz * 0.04, -sz * 0.42); ctx.lineTo(-sz * 0.08, -sz * 0.2); ctx.lineTo(sz * 0.06, -sz * 0.2); ctx.lineTo(-sz * 0.02, -sz * 0.02); ctx.fill();
        break;
      }
      case "golem_amber": {
        ctx.fillStyle = "#b45309";
        rr(ctx, -sz * 0.34, -sz * 0.26, sz * 0.68, sz * 0.58, sz * 0.14); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath(); ctx.arc(0, -sz * 0.02, sz * 0.16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fef08a";
        ctx.beginPath(); ctx.arc(-sz * 0.04, -sz * 0.05, sz * 0.06, 0, Math.PI * 2); ctx.fill();
        // Shoulder boulders
        ctx.fillStyle = "#92400e";
        ctx.beginPath(); ctx.arc(-sz * 0.34, -sz * 0.1, sz * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(sz * 0.34, -sz * 0.1, sz * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      }
      case "stag_frost": {
        // Glowing crystal antlers
        ctx.strokeStyle = "#67e8f9"; ctx.lineWidth = Math.max(1.8, sz * 0.07);
        ctx.beginPath();
        ctx.moveTo(-sz * 0.12, -sz * 0.28); ctx.lineTo(-sz * 0.34, -sz * 0.56);
        ctx.moveTo(-sz * 0.23, -sz * 0.42); ctx.lineTo(-sz * 0.1, -sz * 0.54);
        ctx.moveTo(sz * 0.12, -sz * 0.28); ctx.lineTo(sz * 0.34, -sz * 0.56);
        ctx.moveTo(sz * 0.23, -sz * 0.42); ctx.lineTo(sz * 0.1, -sz * 0.54);
        ctx.stroke();
        ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1.2, sz * 0.055);
        ctx.fillStyle = "#06b6d4";
        ctx.beginPath(); ctx.ellipse(0, sz * 0.06, sz * 0.25, sz * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#cffafe";
        ctx.beginPath(); ctx.arc(0, -sz * 0.18, sz * 0.22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      }
      case "cobra_jade": {
        ctx.fillStyle = "#059669";
        ctx.beginPath(); ctx.ellipse(0, sz * 0.18, sz * 0.34, sz * 0.16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Hood
        ctx.fillStyle = "#10b981";
        ctx.beginPath(); ctx.ellipse(0, -sz * 0.1, sz * 0.32, sz * 0.28, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#a7f3d0";
        ctx.beginPath(); ctx.ellipse(0, -sz * 0.06, sz * 0.14, sz * 0.22, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#facc15";
        ctx.beginPath(); ctx.arc(0, -sz * 0.24, sz * 0.07, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case "phoenix_sun": {
        const wf = Math.sin(t * 10) * sz * 0.14;
        ctx.fillStyle = "#f97316";
        ctx.beginPath(); ctx.moveTo(-sz * 0.1, 0); ctx.lineTo(-sz * 0.56, -sz * 0.3 + wf); ctx.lineTo(-sz * 0.36, sz * 0.16); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sz * 0.1, 0); ctx.lineTo(sz * 0.56, -sz * 0.3 + wf); ctx.lineTo(sz * 0.36, sz * 0.16); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#e11d48";
        ctx.beginPath(); ctx.ellipse(0, 0, sz * 0.24, sz * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#fde047";
        ctx.beginPath(); ctx.moveTo(0, -sz * 0.56); ctx.lineTo(-sz * 0.12, -sz * 0.22); ctx.lineTo(sz * 0.12, -sz * 0.22); ctx.closePath(); ctx.fill();
        break;
      }
      case "lion_crown": {
        ctx.fillStyle = "#b45309";
        ctx.beginPath(); ctx.arc(0, -sz * 0.04, sz * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath(); ctx.arc(0, -sz * 0.02, sz * 0.26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Golden crown
        ctx.fillStyle = "#fde047";
        ctx.beginPath();
        ctx.moveTo(-sz * 0.2, -sz * 0.26); ctx.lineTo(-sz * 0.16, -sz * 0.5); ctx.lineTo(0, -sz * 0.36);
        ctx.lineTo(sz * 0.16, -sz * 0.5); ctx.lineTo(sz * 0.2, -sz * 0.26); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      }
      case "dragon_prism": {
        const wf = Math.sin(t * 9) * sz * 0.15;
        // Prismatic wings
        ctx.fillStyle = "#facc15";
        ctx.beginPath(); ctx.moveTo(-sz * 0.08, -sz * 0.05); ctx.lineTo(-sz * 0.62, -sz * 0.42 + wf); ctx.lineTo(-sz * 0.42, sz * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sz * 0.08, -sz * 0.05); ctx.lineTo(sz * 0.62, -sz * 0.42 + wf); ctx.lineTo(sz * 0.42, sz * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#6d28d9";
        ctx.beginPath(); ctx.ellipse(0, sz * 0.04, sz * 0.28, sz * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#22d3ee";
        ctx.beginPath(); ctx.arc(0, -sz * 0.2, sz * 0.16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fde047";
        ctx.beginPath(); ctx.moveTo(-sz * 0.16, -sz * 0.28); ctx.lineTo(-sz * 0.26, -sz * 0.56); ctx.lineTo(-sz * 0.04, -sz * 0.34); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sz * 0.16, -sz * 0.28); ctx.lineTo(sz * 0.26, -sz * 0.56); ctx.lineTo(sz * 0.04, -sz * 0.34); ctx.fill();
        break;
      }
      default: { // uni_star
        ctx.fillStyle = "#e0e7ff";
        ctx.beginPath(); ctx.ellipse(0, sz * 0.08, sz * 0.28, sz * 0.26, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#a855f7";
        ctx.beginPath(); ctx.arc(-sz * 0.2, -sz * 0.1, sz * 0.18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fef08a";
        ctx.beginPath(); ctx.moveTo(0, -sz * 0.16); ctx.lineTo(sz * 0.09, -sz * 0.62); ctx.lineTo(sz * 0.18, -sz * 0.14); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      }
    }

    // Crisp expressive eyes shared cleanly
    ctx.fillStyle = id === "wolf_storm" || id === "dragon_prism" ? "#fef08a" : "#0f172a";
    const ey = id === "turtle_iron" ? -sz * 0.02 : (id === "fox_spark" || id === "stag_frost" ? -sz * 0.2 : -sz * 0.08);
    ctx.beginPath();
    ctx.arc(-sz * 0.09, ey, Math.max(1.2, sz * 0.055), 0, Math.PI * 2);
    ctx.arc(sz * 0.11, ey, Math.max(1.2, sz * 0.055), 0, Math.PI * 2);
    ctx.fill();

    // Evolution stars & Stage III floating crown crest
    if (evoStage > 1) {
      ctx.fillStyle = "#fde047";
      for (let i = 0; i < evoStage; i++) {
        ctx.beginPath();
        ctx.arc((i - (evoStage - 1) / 2) * sz * 0.22, sz * 0.44, sz * 0.075, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      if (evoStage >= 3) {
        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.moveTo(-sz * 0.16, -sz * 0.56); ctx.lineTo(-sz * 0.08, -sz * 0.72); ctx.lineTo(0, -sz * 0.6);
        ctx.lineTo(sz * 0.08, -sz * 0.72); ctx.lineTo(sz * 0.16, -sz * 0.56); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ====== STUDIO-GRADE PAINTED 2.5D HERO & BOSS SPRITES / PORTRAITS (assets/heroes/*.webp) ======
  const HERO_IDS = ["commander", "valkyrie", "frostmage", "titan", "phoenix", "dragonlord", "titan_boss"];
  const spriteImgs = {};
  const portImgs = {};
  HERO_IDS.forEach((id) => {
    const si = new Image();
    si.decoding = "async";
    si.src = `./assets/heroes/${id}.webp`;
    spriteImgs[id] = si;
    const pi = new Image();
    pi.decoding = "async";
    pi.src = `./assets/heroes/${id}_port.webp`;
    portImgs[id] = pi;
  });

  function getHeroSprite(id) {
    const im = spriteImgs[id];
    return (im && im.complete && im.naturalWidth > 0) ? im : null;
  }

  function getHeroPortrait(id) {
    const im = portImgs[id];
    return (im && im.complete && im.naturalWidth > 0) ? im : null;
  }

  function drawHeroArt(ctx, heroId, x, y, r, t = 0, opts = {}) {
    const capeCol = safeColor(opts.cape, "#dc2626");
    const bodyCol = opts.body ? safeColor(opts.body, "#2563eb") : null;
    const weaponCol = opts.weapon ? safeColor(opts.weapon, "#fde047") : null;
    const weaponTier = opts.weaponTier || 0;
    const flash = !!opts.flash;
    const lunge = opts.lunge || 0;
    const wf = Math.sin(t * 10) * r * 0.32;
    const img = getHeroSprite(heroId);

    if (img) {
      ctx.save();
      ctx.translate(x, y);
      // Aura glow ring for upgraded weapons / skill specialization
      if (weaponTier >= 2 || opts.skillId || opts.auraColor) {
        const auraCol = opts.auraColor || (weaponTier >= 5 ? "#facc15" : (weaponTier >= 4 ? "#fb7185" : (weaponTier >= 3 ? "#22d3ee" : "#fde047")));
        const rg = ctx.createRadialGradient(0, -r * 0.3, r * 0.2, 0, -r * 0.3, r * 1.9);
        rg.addColorStop(0, hexAlpha(auraCol, "44", "#facc15"));
        rg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 1.9, 0, Math.PI * 2); ctx.fill();
      }
      // Subtle breathing squash/stretch + attack lunge tilt
      const breathe = 1 + Math.sin(t * 3.1) * 0.025;
      const drawH = r * (heroId === "titan_boss" ? 3.85 : (heroId === "titan" || heroId === "dragonlord" ? 3.45 : 3.05));
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const drawW = drawH * aspect;
      ctx.translate(lunge * r * 0.55, 0);
      ctx.rotate(lunge * 0.14);
      ctx.scale(1 / Math.sqrt(breathe), breathe);
      if (flash) ctx.filter = "brightness(2.2)";
      ctx.drawImage(img, -drawW * 0.5, -drawH * 0.78, drawW, drawH);
      if (flash) ctx.filter = "none";
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(x, y);

    // Subtle heroic aura ring for upgraded weapons / skill specialization
    if (weaponTier >= 2 || opts.skillId) {
      const auraCol = opts.auraColor || (weaponTier >= 5 ? "#facc15" : (weaponTier >= 4 ? "#fb7185" : (weaponTier >= 3 ? "#22d3ee" : "#fde047")));
      ctx.save();
      ctx.strokeStyle = hexAlpha(auraCol, "66", "#facc15");
      ctx.lineWidth = Math.max(1.5, r * 0.11);
      ctx.beginPath(); ctx.arc(0, -r * 0.25, r * (1.28 + Math.sin(t * 4) * 0.07), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = "#17202b";
    ctx.lineWidth = Math.max(1.5, r * 0.1);
    ctx.lineJoin = "round";

    // Aerial hero wings (Phoenix Queen & Dragonlord)
    if (heroId === "phoenix" || heroId === "dragonlord") {
      const wc = heroId === "dragonlord" ? "#facc15" : "#fb7185";
      const wi = heroId === "dragonlord" ? "#6d28d9" : "#fde047";
      ctx.fillStyle = wc;
      ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.1); ctx.lineTo(-r * 1.5, -r * 0.9 + wf); ctx.lineTo(-r * 1.1, r * 0.28 + wf * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.1, -r * 0.1); ctx.lineTo(r * 1.5, -r * 0.9 + wf); ctx.lineTo(r * 1.1, r * 0.28 + wf * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = wi;
      ctx.beginPath(); ctx.arc(-r * 0.72, -r * 0.28 + wf * 0.5, r * 0.22, 0, Math.PI * 2); ctx.fill();
    }

    // Flowing Hero Cloak
    ctx.fillStyle = flash ? "#fff" : capeCol;
    ctx.beginPath();
    ctx.moveTo(-r * 0.35, -r * 0.3);
    ctx.lineTo(-r * 1.05, r * 0.45 + Math.sin(t * 7) * 2.5);
    ctx.lineTo(-r * 0.15, r * 0.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // Base palette per Hero
    const palettes = {
      commander:  { b: bodyCol || "#2563eb", p: "#facc15", h: "#f7d4b2", w: weaponCol || "#fde047" },
      valkyrie:   { b: bodyCol || "#ea580c", p: "#fde047", h: "#f6d0b1", w: weaponCol || "#fb923c" },
      frostmage:  { b: bodyCol || "#0284c7", p: "#cffafe", h: "#e0f2fe", w: weaponCol || "#38bdf8" },
      titan:      { b: bodyCol || "#334155", p: "#38bdf8", h: "#94a3b8", w: weaponCol || "#7dd3fc" },
      phoenix:    { b: bodyCol || "#be123c", p: "#fde047", h: "#fde68a", w: weaponCol || "#fb923c" },
      dragonlord: { b: bodyCol || "#4c1d95", p: "#facc15", h: "#cbd5e1", w: weaponCol || "#facc15" }
    };
    const pal = palettes[heroId] || palettes.commander;

    // Armored torso + pauldrons
    ctx.fillStyle = flash ? "#fff" : pal.b;
    rr(ctx, -r * 0.58, -r * 0.32, r * 1.16, r * 0.92, r * 0.32); ctx.fill(); ctx.stroke();
    // Pauldron crests
    ctx.fillStyle = flash ? "#fff" : pal.p;
    ctx.beginPath(); ctx.arc(-r * 0.54, -r * 0.16, r * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(r * 0.54, -r * 0.16, r * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Belt emblem
    ctx.fillStyle = pal.p;
    ctx.fillRect(-r * 0.54, r * 0.18, r * 1.08, r * 0.16);

    // Head
    ctx.fillStyle = flash ? "#fff" : pal.h;
    ctx.beginPath(); ctx.arc(0, -r * 0.66, r * 0.44, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Eyes
    ctx.fillStyle = heroId === "frostmage" || heroId === "titan" ? "#38bdf8" : (heroId === "dragonlord" ? "#facc15" : "#0f172a");
    ctx.beginPath();
    ctx.arc(r * 0.1, -r * 0.66, Math.max(1.2, r * 0.085), 0, Math.PI * 2);
    ctx.arc(r * 0.28, -r * 0.66, Math.max(1.1, r * 0.08), 0, Math.PI * 2);
    ctx.fill();

    // Unique Headgear per Hero!
    if (heroId === "commander") {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.moveTo(-r * 0.38, -r * 0.94); ctx.lineTo(-r * 0.24, -r * 1.38); ctx.lineTo(0, -r * 1.08);
      ctx.lineTo(r * 0.24, -r * 1.38); ctx.lineTo(r * 0.38, -r * 0.94); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (heroId === "valkyrie") {
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.moveTo(-r * 0.38, -r * 0.85); ctx.lineTo(-r * 0.72, -r * 1.38); ctx.lineTo(-r * 0.12, -r * 1.04); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.38, -r * 0.85); ctx.lineTo(r * 0.72, -r * 1.38); ctx.lineTo(r * 0.12, -r * 1.04); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (heroId === "frostmage") {
      ctx.fillStyle = "#0369a1";
      ctx.beginPath(); ctx.moveTo(0, -r * 1.66); ctx.lineTo(r * 0.56, -r * 0.88); ctx.lineTo(-r * 0.56, -r * 0.88); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#cffafe";
      ctx.beginPath(); ctx.arc(0, -r * 1.12, r * 0.12, 0, Math.PI * 2); ctx.fill();
    } else if (heroId === "titan") {
      ctx.fillStyle = "#1e293b";
      rr(ctx, -r * 0.46, -r * 1.08, r * 0.92, r * 0.34, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(-r * 0.08, -r * 1.38, r * 0.16, r * 0.36);
    } else if (heroId === "phoenix") {
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.moveTo(0, -r * 1.56); ctx.lineTo(r * 0.34, -r * 0.95); ctx.lineTo(-r * 0.34, -r * 0.95); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else { // dragonlord
      ctx.fillStyle = "#facc15";
      ctx.beginPath(); ctx.moveTo(-r * 0.25, -r * 0.98); ctx.lineTo(-r * 0.52, -r * 1.56); ctx.lineTo(-r * 0.04, -r * 1.06); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.25, -r * 0.98); ctx.lineTo(r * 0.52, -r * 1.56); ctx.lineTo(r * 0.04, -r * 1.06); ctx.fill(); ctx.stroke();
    }

    // Signature Weapon (swings forward on lunge!)
    ctx.save();
    ctx.translate(r * 0.54, r * 0.02);
    ctx.rotate(-0.4 + lunge * 1.1);
    if (heroId === "frostmage") {
      ctx.strokeStyle = "#bae6fd"; ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.beginPath(); ctx.moveTo(0, r * 0.45); ctx.lineTo(0, -r * 1.08); ctx.stroke();
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.moveTo(0, -r * 1.35); ctx.lineTo(r * 0.22, -r * 1.0); ctx.lineTo(0, -r * 0.72); ctx.lineTo(-r * 0.22, -r * 1.0); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (heroId === "titan") {
      ctx.strokeStyle = "#64748b"; ctx.lineWidth = Math.max(2.5, r * 0.18);
      ctx.beginPath(); ctx.moveTo(0, r * 0.4); ctx.lineTo(0, -r * 1.0); ctx.stroke();
      ctx.fillStyle = "#38bdf8";
      rr(ctx, -r * 0.36, -r * 1.28, r * 0.72, r * 0.4, 4); ctx.fill(); ctx.stroke();
    } else if (heroId === "valkyrie") {
      ctx.strokeStyle = pal.w; ctx.lineWidth = Math.max(2.5, r * 0.2);
      ctx.beginPath(); ctx.moveTo(0, r * 0.25); ctx.lineTo(r * 0.15, -r * 1.15); ctx.stroke();
      ctx.fillStyle = "#fde047";
      ctx.beginPath(); ctx.arc(r * 0.15, -r * 1.05, r * 0.22, -0.8, 2.2); ctx.fill();
    } else {
      ctx.strokeStyle = pal.w; ctx.lineWidth = Math.max(2.4, r * 0.2);
      ctx.beginPath(); ctx.moveTo(0, r * 0.25); ctx.lineTo(r * 0.1, -r * 1.15); ctx.stroke();
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(-r * 0.18, r * 0.02, r * 0.42, r * 0.13);
    }
    ctx.restore();
    ctx.restore();
  }

  // Render live portrait onto any small <canvas> in modals
  function paintPortraitCanvas(canvas, kind, id, opts = {}) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (kind === "hero" || kind === "boss") {
      const pImg = getHeroPortrait(id);
      if (pImg) {
        const sc = Math.max(w / pImg.naturalWidth, h / pImg.naturalHeight);
        const dw = pImg.naturalWidth * sc, dh = pImg.naturalHeight * sc;
        ctx.drawImage(pImg, (w - dw) * 0.5, (h - dh) * 0.25, dw, dh);
        return;
      }
      const raw = portImgs[id];
      if (raw && !raw.complete) {
        raw.addEventListener("load", () => paintPortraitCanvas(canvas, kind, id, opts), { once: true });
      }
    }
    if (opts.bg) {
      const bg = safeColor(opts.bg, "#1e0b36");
      const bgHi = safeColor(opts.bgHi, bg);
      const g = ctx.createRadialGradient(w * 0.5, h * 0.4, 4, w * 0.5, h * 0.5, w * 0.65);
      try { g.addColorStop(0, bgHi); } catch (_) { g.addColorStop(0, "#7c3aed"); }
      try { g.addColorStop(1, bg); } catch (_) { g.addColorStop(1, "#1e0b36"); }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    const t = opts.t || 0;
    if (kind === "hero") drawHeroArt(ctx, id, w * 0.5, h * 0.64, Math.min(w, h) * 0.28, t, opts);
    else if (kind === "guardian") drawGuardian(ctx, id, w * 0.5, h * 0.54, Math.min(w, h) * 0.58, t, opts.evo || 1);
  }

  // Handcrafted illustrated Mystery Relic Chest (cracks & radiates light across taps 0 -> 1 -> 2!)
  function drawChestArt(ctx, w, h, taps = 0, t = 0) {
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5, cy = h * 0.58;
    const glow = taps === 0 ? 0.25 : (taps === 1 ? 0.52 : 0.85);
    const rg = ctx.createRadialGradient(cx, cy - 8, 6, cx, cy - 6, w * 0.48);
    rg.addColorStop(0, `rgba(253,224,71,${glow})`);
    rg.addColorStop(0.55, `rgba(168,85,247,${glow * 0.65})`);
    rg.addColorStop(1, "rgba(30,11,54,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    // Rising crack rays on tap 1 & 2
    if (taps >= 1) {
      ctx.save();
      ctx.translate(cx, cy - 10);
      ctx.fillStyle = `rgba(254,240,138,${0.25 + taps * 0.2})`;
      const rays = taps === 1 ? 3 : 6;
      for (let i = 0; i < rays; i++) {
        ctx.save();
        ctx.rotate(-0.9 + (i / Math.max(1, rays - 1)) * 1.8 + Math.sin(t * 4 + i) * 0.05);
        ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-10, -48); ctx.lineTo(10, -48); ctx.lineTo(4, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, 38, 10, 0, 0, Math.PI * 2); ctx.fill();

    // Base oak chest body
    ctx.fillStyle = "#5b3216";
    ctx.strokeStyle = "#231208";
    ctx.lineWidth = 2.6;
    rr(ctx, cx - 34, cy - 6, 68, 30, 6); ctx.fill(); ctx.stroke();

    // Golden iron reinforcing straps
    ctx.fillStyle = "#d97706";
    ctx.fillRect(cx - 24, cy - 6, 8, 30);
    ctx.fillRect(cx + 16, cy - 6, 8, 30);

    // Arched lid lifting slightly with each tap!
    ctx.save();
    ctx.translate(cx, cy - 6 - taps * 4.5);
    ctx.rotate(taps >= 2 ? -0.14 : (taps === 1 ? -0.05 : 0));
    ctx.fillStyle = "#7c451f";
    ctx.beginPath();
    ctx.moveTo(-36, 0);
    ctx.quadraticCurveTo(-36, -28, 0, -28);
    ctx.quadraticCurveTo(36, -28, 36, 0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(-25, -24, 8, 24);
    ctx.fillRect(17, -24, 8, 24);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-36, -3, 72, 6);
    // Glowing rune gem clasp
    ctx.fillStyle = taps >= 2 ? "#fef08a" : "#c084fc";
    ctx.beginPath(); ctx.arc(0, -1, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();

    // Seam glow beneath lifted lid
    if (taps >= 1) {
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(cx - 28, cy - 7 - taps * 1.5, 56, 3 + taps * 2);
    }
  }

  root.CV_SPRITES = { drawGuardian, drawHeroArt, drawChestArt, paintPortraitCanvas, getHeroSprite, getHeroPortrait, safeColor, hexAlpha };
})(window);
