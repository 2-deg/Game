/* Crownvale — Hybrid Hero Hall Showcase (360° Rotatable 3D OR Animated Painted 2.5D Fallback!)
 * GUARANTEES Hero Hall preview is NEVER blank when WebGL fails, context is lost, or in 2.5D/Perf modes.
 * Reuses ONE WebGLRenderer across modal opens to avoid mobile WebGL context limits.
 */
(function (root) {
  "use strict";

  const M3 = root.CV_MODELS3D;
  const SP = root.CV_SPRITES;

  const HERO_FX = {
    commander:  { ring: "#facc15", p1: "#fef08a", p2: "#3b82f6", label: "ROYAL GUARD" },
    valkyrie:   { ring: "#f97316", p1: "#fde047", p2: "#dc2626", label: "FURNACE BLADE" },
    frostmage:  { ring: "#38bdf8", p1: "#e0f2fe", p2: "#0284c7", label: "WINTER FROST" },
    titan:      { ring: "#38bdf8", p1: "#bae6fd", p2: "#6366f1", label: "STORM HAMMER" },
    phoenix:    { ring: "#fb7185", p1: "#fde047", p2: "#f97316", label: "SOLAR WINGS" },
    dragonlord: { ring: "#c084fc", p1: "#facc15", p2: "#7c3aed", label: "STARFIRE" }
  };

  let renderer = null;
  let glDead = false;
  let scene = null;
  let camera = null;
  let controls = null;
  let holder = null;
  let curInst = null;
  let curHeroId = "commander";
  let curState = "idle";
  let curOpts = {};
  let rafId = null;
  let lastT = performance.now();
  let mountEl = null;
  let curOptsKey = "";
  let modeActive = "2d"; // "3d" | "2d"
  let cv2d = null;
  let particles = [];

  function initParticles(n = 18) {
    particles = [];
    for (let i = 0; i < n; i++) {
      particles.push({
        x: Math.random(),
        y: Math.random(),
        sp: 0.14 + Math.random() * 0.25,
        sz: 1.5 + Math.random() * 2.5,
        ph: Math.random() * Math.PI * 2
      });
    }
  }
  initParticles();

  function wants3D(renderMode) {
    if (glDead) return false;
    if (renderMode === "2.5d" || renderMode === "perf") return false;
    return true;
  }

  function tryCreateRenderer(THREE, canvas) {
    const tries = [
      { canvas, antialias: true, alpha: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false },
      { canvas, antialias: false, alpha: true, powerPreference: "default", failIfMajorPerformanceCaveat: false }
    ];
    for (const opts of tries) {
      try {
        return new THREE.WebGLRenderer(opts);
      } catch (_) {}
    }
    return null;
  }

  function ensure2DCanvas(containerEl) {
    if (!cv2d) {
      cv2d = document.createElement("canvas");
      cv2d.className = "preview3d-cv";
      cv2d.style.cssText = "width:100%;height:100%;display:block;";
    }
    if (cv2d.parentElement !== containerEl) {
      containerEl.innerHTML = "";
      containerEl.appendChild(cv2d);
    }
    const hint = containerEl.querySelector(".hero3d-hint");
    if (hint) hint.textContent = "ANIMATED 2.5D SHOWCASE";
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = containerEl.clientWidth || 176;
    const h = containerEl.clientHeight || 176;
    cv2d.width = Math.round(w * dpr);
    cv2d.height = Math.round(h * dpr);
  }

  function render2DFrame(now) {
    if (!cv2d || !mountEl) return;
    const ctx = cv2d.getContext("2d");
    if (!ctx) return;
    const w = cv2d.width, h = cv2d.height;
    const t = now * 0.001;
    const fx = HERO_FX[curHeroId] || HERO_FX.commander;

    ctx.clearRect(0, 0, w, h);

    // Rich radial arena backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.36, w * 0.05, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, fx.p2 + "55");
    bg.addColorStop(0.6, "#0f172a");
    bg.addColorStop(1, "#070b16");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Ambient elemental rising sparks
    particles.forEach((p, idx) => {
      const py = ((p.y - t * p.sp) % 1 + 1) % 1;
      const px = p.x + Math.sin(t * 2.2 + p.ph) * 0.04;
      ctx.globalAlpha = Math.sin(py * Math.PI) * 0.7;
      ctx.fillStyle = idx % 2 === 0 ? fx.p1 : fx.ring;
      ctx.beginPath();
      ctx.arc(px * w, py * h, p.sz * (w / 180), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Carved glowing stone pedestal
    const pedY = h * 0.84;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath(); ctx.ellipse(w * 0.5, pedY + h * 0.04, w * 0.34, h * 0.075, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = fx.ring;
    ctx.lineWidth = Math.max(2, w * 0.015);
    ctx.beginPath(); ctx.ellipse(w * 0.5, pedY, w * 0.32, h * 0.068, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Motion offsets for IDLE / RUN / ATTACK
    let ox = 0, oy = 0, lunge = 0;
    if (curState === "run") {
      oy = -Math.abs(Math.sin(t * 8.5)) * h * 0.065;
      ox = Math.sin(t * 4.25) * w * 0.025;
      // Ground speed streaks
      ctx.strokeStyle = fx.ring + "88";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const sy = pedY - i * 8;
        const sx = ((t * 140 + i * 55) % (w * 0.8)) + w * 0.1;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 18, sy); ctx.stroke();
      }
    } else if (curState === "attack") {
      const cyc = (t * 2.2) % 1;
      lunge = cyc < 0.35 ? cyc / 0.35 : (1 - (cyc - 0.35) / 0.65);
      ox = lunge * w * 0.06;
      oy = -Math.sin(cyc * Math.PI) * h * 0.04;
      // Sweeping elemental slash arc!
      if (cyc > 0.15 && cyc < 0.68) {
        ctx.save();
        ctx.strokeStyle = fx.p1;
        ctx.lineWidth = Math.max(4, w * 0.032);
        ctx.lineCap = "round";
        ctx.globalAlpha = Math.sin(((cyc - 0.15) / 0.53) * Math.PI);
        ctx.beginPath();
        ctx.arc(w * 0.52, h * 0.48, w * 0.36, -0.85, 0.95);
        ctx.stroke();
        ctx.strokeStyle = fx.ring;
        ctx.lineWidth = Math.max(2, w * 0.015);
        ctx.beginPath();
        ctx.arc(w * 0.52, h * 0.48, w * 0.41, -0.7, 0.8);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      oy = Math.sin(t * 2.6) * h * 0.016;
    }

    // Draw the real studio-grade painted cutout Hero sprite!
    if (SP && SP.drawHeroArt) {
      SP.drawHeroArt(ctx, curHeroId, w * 0.5 + ox, h * 0.72 + oy, h * 0.21, t, {
        cape: curOpts.cape,
        weapon: curOpts.weaponColor,
        weaponTier: curOpts.weaponTier || 0,
        auraColor: fx.ring,
        lunge
      });
    }

    // Subtle crisp corner badge safely clear of the border
    ctx.font = `800 ${Math.max(9, Math.round(w * 0.05))}px "Space Grotesk", sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.textAlign = "center";
    ctx.fillText(fx.label, w * 0.5, h * 0.90);
  }

  function ensureRenderer(T, canvas) {
    const { THREE, OrbitControls } = T;
    if (!renderer) {
      const r = tryCreateRenderer(THREE, canvas);
      if (!r) { glDead = true; return false; }
      renderer = r;
      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        glDead = true;
        if (mountEl) { modeActive = "2d"; ensure2DCanvas(mountEl); }
      }, false);

      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.shadowMap.enabled = true;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;
      if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
      camera.position.set(0, 1.65, 4.35);

      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.3);
      const key = new THREE.DirectionalLight(0xfff4d6, 2.2);
      key.position.set(3, 5, 4);
      key.castShadow = true;
      const rim = new THREE.DirectionalLight(0x60a5fa, 1.1);
      rim.position.set(-3, 2.5, -3);
      scene.add(hemi, key, rim);

      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 1.05, 0.22, 28),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.35 })
      );
      ped.position.y = -0.11;
      ped.receiveShadow = true;
      scene.add(ped);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.88, 0.032, 8, 36),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.01;
      ring.name = "pedRing";
      scene.add(ring);

      holder = new THREE.Group();
      scene.add(holder);

      controls = new OrbitControls(camera, canvas);
      controls.enablePan = false;
      controls.enableZoom = true;
      controls.minDistance = 2.0;
      controls.maxDistance = 6.0;
      controls.maxPolarAngle = Math.PI * 0.52;
      controls.target.set(0, 0.72, 0);
      controls.autoRotate = true;
      controls.autoRotateSpeed = 1.6;
      controls.update();
    } else if (renderer.domElement !== canvas) {
      canvas.replaceWith(renderer.domElement);
      const cv = renderer.domElement;
      cv.className = canvas.className;
      cv.style.cssText = canvas.style.cssText;
    }
    return true;
  }

  function startLoop() {
    if (rafId) return;
    lastT = performance.now();
    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      if (!mountEl || !mountEl.isConnected || !document.body.contains(mountEl)) return;
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      if (modeActive === "2d" || !renderer || glDead || !curInst) {
        render2DFrame(now);
        return;
      }
      if (controls) controls.update();
      if (curInst) {
        if (curInst.mixer) {
          const clipState = curState === "attack" && curInst.recipe && curInst.recipe.attackState === "cast" ? "cast" : curState;
          M3.playClip(curInst, clipState, 1.0);
          curInst.mixer.update(dt);
        } else {
          const ps = curState === "attack" && curInst.recipe && curInst.recipe.attackState === "cast" ? "cast" : curState;
          M3.tickProceduralHumanoid(curInst, ps, dt, 1.0);
        }
        if (curInst.wings) {
          const t = now * 0.001;
          const fl = Math.sin(t * 4.2) * 0.24;
          curInst.wings.l.rotation.y = -0.25 + fl;
          curInst.wings.r.rotation.y = 0.25 - fl;
        }
        if (M3.syncWeapons) M3.syncWeapons(curInst);
      }
      if (renderer && scene && camera) renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);
  }

  function showHero(containerEl, heroId, opts = {}) {
    if (!containerEl) return;
    mountEl = containerEl;
    curHeroId = heroId || "commander";
    curOpts = opts;
    curState = "idle";
    const key = `${heroId}_${opts.skinBody || ""}_${opts.weaponColor || ""}_${opts.weaponTier || 0}_${opts.renderMode || "auto"}`;
    curOptsKey = key;

    // Immediately show gorgeous studio-painted animated Hero Art (consistent with Hero cards!)
    modeActive = "2d";
    ensure2DCanvas(containerEl);
    startLoop();

    // Only auto-load the low-poly 3D model inside Hero Hall if the player explicitly chose 3D mode
    if (opts.renderMode !== "3d" && !opts.force3D) return;
    if (!wants3D(opts.renderMode) || !M3) return;
    M3.waitThree().then((T) => {
      if (!T || curOptsKey !== key || glDead) return;
      const rec = M3.HERO_RECIPES[heroId] || M3.HERO_RECIPES.commander;
      const needed = [rec.glb];
      if (rec.weapon) needed.push(rec.weapon);
      if (rec.offhand) needed.push(rec.offhand);
      Promise.all(needed.map((r) => M3.loadGLB(r))).then((entries) => {
        if (curOptsKey !== key || glDead || !mountEl || !entries[0]) return;
        let cv = renderer ? renderer.domElement : document.createElement("canvas");
        if (!cv.parentElement || cv.parentElement !== containerEl) {
          cv.className = "preview3d-cv";
          cv.style.cssText = "width:100%;height:100%;display:block;touch-action:none;cursor:grab;";
          containerEl.innerHTML = "";
          containerEl.appendChild(cv);
          const hint = document.createElement("span");
          hint.className = "hero3d-hint";
          hint.style.cssText = "bottom:2px;font-size:8px;opacity:0.8;";
          hint.textContent = "DRAG 360°";
          containerEl.appendChild(hint);
        }
        if (!ensureRenderer(T, cv)) {
          modeActive = "2d";
          ensure2DCanvas(containerEl);
          return;
        }
        const w = containerEl.clientWidth || 176;
        const h = containerEl.clientHeight || 176;
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();

        const ring = scene.getObjectByName("pedRing");
        if (ring) ring.material.color.set(rec.aura || "#facc15");

        while (holder.children.length > 0) holder.remove(holder.children[0]);
        const inst = M3.buildHeroInstance(heroId, {
          height: 1.52,
          skinBody: opts.skinBody || null,
          cape: opts.cape || null,
          weaponColor: opts.weaponColor || null,
          weaponTier: opts.weaponTier || 0,
          withBaseRing: false
        });
        if (!inst) {
          modeActive = "2d";
          ensure2DCanvas(containerEl);
          return;
        }
        holder.add(inst.group);
        curInst = inst;
        modeActive = "3d";
      });
    });
  }

  function setAnim(state) {
    curState = state || "idle";
    if (modeActive === "3d" && curInst && curInst.mixer) {
      const clipState = curState === "attack" && curInst.recipe && curInst.recipe.attackState === "cast" ? "cast" : curState;
      M3.playClip(curInst, clipState, 1.0);
    }
  }

  function stop() {
    mountEl = null;
  }

  root.CV_PREVIEW3D = { showHero, setAnim, stop, isWebGLDisabled: () => glDead };
})(window);
