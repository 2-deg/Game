/* Crownvale — Real-Time Three.js r170 3D Fantasy World Engine + 2D Crisp Overlay Projection
 * Renders real CC0-1.0 3D buildings (Lv.1->5 evolution), heroes, soldiers, villagers,
 * animated enemies, multi-phase bosses, animated Guardians, ships, windmill & nature props.
 * Falls back gracefully to CV_RENDER_2D if WebGL is unavailable.
 */
(function (root) {
  "use strict";

  const M = root.CV_MAPS;
  const L = root.CV_LORE;
  const M3 = root.CV_MODELS3D;

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  const BIOME_PAL = {
    meadow:   { sky: 0x0f5f82, fog: 0x2f8fb2, water: 0x0e7ca8, waterDeep: 0x094b6b, reef: 0x38dce8, sand: 0xe9d49d, grass: 0x62ab43, cliff: 0x765c42, road: 0xdcc18b },
    emerald:  { sky: 0x154d40, fog: 0x2a7a5c, water: 0x0e6e78, waterDeep: 0x08424a, reef: 0x34d399, sand: 0xd9c796, grass: 0x458f38, cliff: 0x5c4b37, road: 0xc9ae7a },
    forest:   { sky: 0x164a55, fog: 0x2d6e70, water: 0x0d6a7c, waterDeep: 0x083e4d, reef: 0x2dbec3, sand: 0xd9c796, grass: 0x4b853d, cliff: 0x5c5042, road: 0xc7b183 },
    frozen:   { sky: 0x1e3a5f, fog: 0x6fa8cc, water: 0x1e5c82, waterDeep: 0x123854, reef: 0xbae6fd, sand: 0xdbeafe, grass: 0xe2eef8, cliff: 0x52657a, road: 0x9fb3c8 },
    desert:   { sky: 0x7a4c28, fog: 0xd4a46a, water: 0x1d7888, waterDeep: 0x0f4d59, reef: 0x38bdf8, sand: 0xe8c488, grass: 0xd9a864, cliff: 0x8f5b34, road: 0xf2e1be },
    highland: { sky: 0x334e6b, fog: 0x5c7c96, water: 0x1c5978, waterDeep: 0x11384f, reef: 0x50afcd, sand: 0xcbbda3, grass: 0x5f8554, cliff: 0x59626e, road: 0xb8b2a6 },
    volcanic: { sky: 0x3b1512, fog: 0x7c2d12, water: 0xc2410c, waterDeep: 0x7c2d12, reef: 0xfb923c, sand: 0x573b32, grass: 0x47342e, cliff: 0x291c18, road: 0x73635b },
    ash:      { sky: 0x3d2420, fog: 0x6b3e30, water: 0x2e2a30, waterDeep: 0x18151c, reef: 0xf97316, sand: 0x9e7e5c, grass: 0x665040, cliff: 0x382b24, road: 0x8a7768 },
    haunted:  { sky: 0x1a162b, fog: 0x3b2f59, water: 0x1b263b, waterDeep: 0x0d1321, reef: 0x818cf8, sand: 0x6c757d, grass: 0x34473d, cliff: 0x262133, road: 0x6f687a },
    coastal:  { sky: 0x0f5f82, fog: 0x3a9ec2, water: 0x0b7fab, waterDeep: 0x064e6b, reef: 0x67e8f9, sand: 0xf0ddb0, grass: 0x65ab4c, cliff: 0x6d747d, road: 0xd9cbb0 },
    ruins:    { sky: 0x233842, fog: 0x4c6e78, water: 0x145e66, waterDeep: 0x0b3940, reef: 0x2dd4bf, sand: 0xbcb59d, grass: 0x4f785d, cliff: 0x4f5659, road: 0xbfb8a8 },
    capital:  { sky: 0x2b1d42, fog: 0x583c78, water: 0x1d2b4f, waterDeep: 0x0e172e, reef: 0xfacc15, sand: 0xd4be90, grass: 0x4d734b, cliff: 0x474152, road: 0xdcd2bd },
    storm:    { sky: 0x1d253d, fog: 0x354666, water: 0x14334d, waterDeep: 0x0c1f30, reef: 0x8b5cf6, sand: 0x8d9aa6, grass: 0x42666d, cliff: 0x2e394a, road: 0x7c8894 }
  };

  // Map every Crownvale Guardian ID to an animated CC0 3D model + tint + visual garnish
  const GUARDIAN_3D = {
    slime_gold:   { proc: "slime",  color: 0xfacc15, accent: 0xfef08a, size: 0.44 },
    owl_scout:    { glb: "creatures/bird.glb",        size: 0.56, tint: "#b45309", tintAmt: 0.55, fly: 0.42 },
    fox_spark:    { glb: "creatures/fox.glb",         size: 0.54, tint: "#f97316", tintAmt: 0.45, emissive: "#f59e0b" },
    turtle_iron:  { glb: "creatures/frog.glb",        size: 0.56, tint: "#475569", tintAmt: 0.65, shell: 0x38bdf8 },
    wolf_storm:   { glb: "creatures/wolf.glb",        size: 0.62, tint: "#334155", tintAmt: 0.50, emissive: "#38bdf8" },
    golem_amber:  { proc: "golem",  color: 0xd97706, accent: 0xfde047, size: 0.66 },
    stag_frost:   { glb: "creatures/stag.glb",        size: 0.72, tint: "#38bdf8", tintAmt: 0.50, emissive: "#22d3ee" },
    cobra_jade:   { glb: "creatures/cobra.glb",       size: 0.70, tint: "#10b981", tintAmt: 0.55, emissive: "#34d399" },
    phoenix_sun:  { glb: "creatures/bird.glb",        size: 0.76, tint: "#f43f5e", tintAmt: 0.65, emissive: "#f97316", fly: 0.55 },
    lion_crown:   { glb: "creatures/wolf.glb",        size: 0.74, tint: "#f59e0b", tintAmt: 0.65, emissive: "#fde047", crown: true },
    dragon_prism: { glb: "creatures/dragon.glb",      size: 1.05, tint: "#8b5cf6", tintAmt: 0.48, emissive: "#facc15", fly: 0.68 },
    uni_star:     { glb: "creatures/horse_white.glb", size: 0.78, tint: "#e0e7ff", tintAmt: 0.35, emissive: "#fde047", horn: true }
  };

  class Renderer3D {
    constructor(canvas, sim) {
      this.canvas = canvas;
      this.sim = sim;
      this.fallback = null;
      this.ok = false;
      this.glUnavailable = false;
      this.ready3d = false;
      this.hoverTile = null;
      this.selectedTile = null;
      this.placingType = null;
      this.movingBuilding = null;
      this.tileSize = 56;
      this.baseTileSize = 56;
      this.zoom = 1.0;
      this.camX = sim.cols / 2;
      this.camY = sim.rows / 2;
      this.viewW = canvas.clientWidth || window.innerWidth;
      this.viewH = canvas.clientHeight || window.innerHeight;
      this.clockT = 0;
      this.lastFrame = performance.now();
      this.fpsSamples = [];
      this.curFps = 60;
      this.renderMode = (sim.save.settings && sim.save.settings.renderMode) || "auto";

      // Entity pools & caches
      this.buildingNodes = new Map();
      this.unitNodes = new Map();
      this.villagerNodes = [];
      this.guardianNodes = new Map();
      this.projNodes = new Map();
      this.coinNodes = new Map();
      this.birdNodes = [];
      this.envGroup = null;
      this.terrainKey = "";
      this.shipNode = null;
      this.fishingNode = null;
      this.windmillSails = null;
      this.waterMesh = null;
      this.telegraphMeshes = [];
      this.particlePool = [];
      this.modelVersion = 0;

      this.overlay = this.canvas;
      this.octx = this.canvas.getContext("2d");

      // Sync fallback immediately so zero blank frame ever flashes!
      this.fallback = new root.CV_RENDER_2D(this.canvas, this.sim);
      this.applyRenderMode(this.renderMode, false);
    }

    activeMode() {
      if (this.renderMode === "2.5d" || this.renderMode === "perf") return this.renderMode;
      if (this.glUnavailable) return "2.5d";
      return this.ok ? "3d" : "2.5d";
    }

    setRenderMode(mode) {
      this.renderMode = mode || "auto";
      this.applyRenderMode(this.renderMode, true);
    }

    applyRenderMode(mode, notify = false) {
      const want2D = (mode === "2.5d" || mode === "perf" || this.glUnavailable);
      if (want2D) {
        if (this.glCanvas) this.glCanvas.style.display = "none";
        if (!this.fallback) this.fallback = new root.CV_RENDER_2D(this.canvas, this.sim);
        this.fallback.resize(true);
        if (notify && this.sim.cb && this.sim.cb.onToast) {
          this.sim.cb.onToast(mode === "perf" ? "Renderer: Performance Mode" : "Renderer: Painted 2.5D Mode");
        }
        return;
      }
      // Want 3D (auto or 3d)
      if (this.ok && this.glCanvas) {
        this.glCanvas.style.display = "block";
        this.fallback = null;
        this.resize(true);
        if (notify && this.sim.cb && this.sim.cb.onToast) this.sim.cb.onToast("Renderer: Real-Time 3D Mode");
        return;
      }
      const T = M3 && M3.getT();
      if (T) {
        this.mountSiblingGL(T);
      } else if (M3) {
        M3.waitThree().then((T2) => {
          if (!T2) return;
          if (this.renderMode === "2.5d" || this.renderMode === "perf") return;
          this.mountSiblingGL(T2);
        });
      }
    }

    mountSiblingGL(T) {
      if (this.glUnavailable || this.renderMode === "2.5d" || this.renderMode === "perf") return;
      try {
        let glCv = document.getElementById("glCanvas");
        if (!glCv) {
          glCv = document.createElement("canvas");
          glCv.id = "glCanvas";
          glCv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:0;";
          this.canvas.parentElement.insertBefore(glCv, this.canvas);
        }
        glCv.style.display = "block";
        this.canvas.style.position = "absolute";
        this.canvas.style.inset = "0";
        this.canvas.style.zIndex = "1";
        this.canvas.style.background = "transparent";
        this.glCanvas = glCv;
        this.octx = this.canvas.getContext("2d");
        this.overlay = this.canvas;
        this.setupWebGL(T, glCv);
      } catch (err) {
        console.warn("WebGL init skipped, using Painted 2.5D mode:", err);
        this.glUnavailable = true;
        this.ok = false;
        if (this.glCanvas) this.glCanvas.style.display = "none";
        if (!this.fallback) this.fallback = new root.CV_RENDER_2D(this.canvas, this.sim);
      }
    }

    setupWebGL(T, targetCanvas = null) {
      const { THREE } = T;
      const cv = targetCanvas || this.canvas;
      try {
        const qual = (this.sim.save.settings && this.sim.save.settings.quality) || "high";
        let r = null;
        const attempts = [
          { canvas: cv, antialias: qual !== "balanced", powerPreference: "high-performance", alpha: false, failIfMajorPerformanceCaveat: false },
          { canvas: cv, antialias: false, powerPreference: "default", alpha: false, failIfMajorPerformanceCaveat: false }
        ];
        let lastErr = null;
        for (const cfg of attempts) {
          try { r = new THREE.WebGLRenderer(cfg); break; } catch (err) { lastErr = err; }
        }
        if (!r) throw lastErr || new Error("Error creating WebGL context.");
        this.renderer = r;
        this.fallback = null;

        cv.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          console.warn("WebGL context lost — switching cleanly to Painted 2.5D mode.");
          this.glUnavailable = true;
          this.ok = false;
          if (this.glCanvas) this.glCanvas.style.display = "none";
          if (!this.fallback) this.fallback = new root.CV_RENDER_2D(this.canvas, this.sim);
          this.fallback.resize(true);
          if (this.sim.cb && this.sim.cb.onToast) this.sim.cb.onToast("Switched to 2.5D Mode (WebGL unavailable).");
        }, false);

        this.renderer.setPixelRatio(Math.min(qual === "balanced" ? 1.5 : 2, window.devicePixelRatio || 1));
        this.renderer.shadowMap.enabled = qual !== "balanced";
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.15;
        if (THREE.SRGBColorSpace) this.renderer.outputColorSpace = THREE.SRGBColorSpace;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(BIOME_PAL.meadow.sky);
        this.scene.fog = new THREE.FogExp2(BIOME_PAL.meadow.fog, 0.0045);

        this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 160);
        this.raycaster = new THREE.Raycaster();
        this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

        this.hemi = new THREE.HemisphereLight(0xd9f2ff, 0x4f6d34, 1.08);
        this.scene.add(this.hemi);

        this.sun = new THREE.DirectionalLight(0xfff1cc, 2.08);
        this.sun.position.set(14, 22, 16);
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.set(1024, 1024);
        this.sun.shadow.camera.near = 2;
        this.sun.shadow.camera.far = 60;
        const d = 14;
        this.sun.shadow.camera.left = -d;
        this.sun.shadow.camera.right = d;
        this.sun.shadow.camera.top = d;
        this.sun.shadow.camera.bottom = -d;
        this.sun.shadow.bias = -0.0005;
        this.scene.add(this.sun);

        this.rim = new THREE.DirectionalLight(0x88ccff, 0.58);
        this.rim.position.set(-14, 8, -12);
        this.scene.add(this.rim);

        this.worldRoot = new THREE.Group();
        this.scene.add(this.worldRoot);
        this.terrainGroup = new THREE.Group();
        this.envGroup = new THREE.Group();
        this.dynGroup = new THREE.Group();
        this.fxGroup = new THREE.Group();
        this.worldRoot.add(this.terrainGroup, this.envGroup, this.dynGroup, this.fxGroup);

        const pGeo = new THREE.SphereGeometry(0.11, 6, 6);
        for (let i = 0; i < 60; i++) {
          const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true }));
          m.visible = false;
          this.fxGroup.add(m);
          this.particlePool.push(m);
        }

        const wGeo = new THREE.PlaneGeometry(96, 72, 28, 22);
        wGeo.rotateX(-Math.PI / 2);
        this.waterMat = new THREE.MeshStandardMaterial({
          color: BIOME_PAL.meadow.water,
          roughness: 0.22,
          metalness: 0.28,
          transparent: true,
          opacity: 0.96
        });
        this.waterMesh = new THREE.Mesh(wGeo, this.waterMat);
        this.waterMesh.position.set(this.sim.cols / 2, -0.34, this.sim.rows / 2);
        this.waterMesh.receiveShadow = true;
        this.worldRoot.add(this.waterMesh);

        this.ok = true;
        this.ready3d = true;
        this.resize(true);
        this.rebuildTerrain(this.currentBiome());

        M3.preload(M3.CORE_MODELS, () => { this.modelVersion++; }).then(() => {
          M3.preload(M3.EXTRA_MODELS, () => { this.modelVersion++; });
        });
      } catch (e) {
        console.warn("WebGL unavailable — running Painted 2.5D mode:", e.message || e);
        this.glUnavailable = true;
        this.ok = false;
        if (this.glCanvas) this.glCanvas.style.display = "none";
        if (!this.fallback) this.fallback = new root.CV_RENDER_2D(this.canvas, this.sim);
        this.fallback.resize(true);
      }
    }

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

    resize(resetCam = false) {
      const rootEl = this.canvas.parentElement;
      const w = (rootEl && rootEl.clientWidth) || window.innerWidth;
      const h = (rootEl && rootEl.clientHeight) || window.innerHeight;
      this.viewW = Math.max(1, Math.round(w));
      this.viewH = Math.max(1, Math.round(h));

      if (this.fallback) { this.fallback.resize(resetCam); return; }
      if (!this.ok) return;

      const dpr = Math.min(((this.sim.save.settings && this.sim.save.settings.quality) === "balanced") ? 1.5 : 2, window.devicePixelRatio || 1);
      const cw = this.viewW, ch = this.viewH;
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(cw, ch, false);
      if (this.glCanvas) {
        this.glCanvas.style.width = "100%";
        this.glCanvas.style.height = "100%";
      }
      this.camera.aspect = cw / ch;
      this.camera.updateProjectionMatrix();

      if (this.overlay) {
        this.overlay.width = Math.round(cw * dpr);
        this.overlay.height = Math.round(ch * dpr);
        this.overlay.style.width = "100%";
        this.overlay.style.height = "100%";
        this.dpr = dpr;
      }

      if (resetCam) {
        this.zoom = 1.0;
        this.camX = this.sim.cols / 2;
        this.camY = this.sim.rows / 2 + 0.15;
      }
      this.updateProjection();
    }

    updateProjection() {
      if (this.fallback) { this.fallback.updateProjection(); return; }
      if (!this.ok) return;
      const portrait = this.viewW < this.viewH;
      const cx = this.sim.cols / 2, cy = this.sim.rows / 2;
      const maxPanX = this.sim.immersive ? Math.max(0, (this.sim.cols * 0.24) * (1 - 1 / Math.max(1, this.zoom))) + 1.2 : (portrait ? 5.6 : 4.8);
      const maxPanY = this.sim.immersive ? Math.max(0, (this.sim.rows * 0.22) * (1 - 1 / Math.max(1, this.zoom))) + 0.8 : (portrait ? 4.4 : 3.8);
      this.camX = Math.max(cx - maxPanX, Math.min(cx + maxPanX, this.camX));
      this.camY = Math.max(cy - maxPanY, Math.min(cy + maxPanY, this.camY));

      // Exact FOV framing: edge-to-edge battlefield in Immersive Mode vs full island view in Normal Mode!
      const halfTan = Math.tan((this.camera.fov * 0.5 * Math.PI) / 180);
      if (this.sim.immersive) {
        const pitch = 1.06; // crisp tactical TD aerial angle showing all 4 screen edges cleanly!
        const fitH = ((this.sim.rows * 0.49) / halfTan);
        const fitW = ((this.sim.cols * 0.49) / Math.max(0.18, halfTan * this.camera.aspect));
        const baseDist = Math.min(fitH, fitW) * 0.99;
        const dist = Math.max(7.2, Math.min(34, baseDist / this.zoom));
        this.camera.position.set(this.camX, Math.sin(pitch) * dist, this.camY + Math.cos(pitch) * dist);
        this.camera.lookAt(this.camX, 0, this.camY);
      } else {
        const fitW = 8.9 / Math.max(0.18, halfTan * this.camera.aspect);
        const fitH = 6.9 / halfTan;
        const baseDist = portrait ? Math.min(58, Math.max(fitW, fitH)) : Math.max(12.2, Math.min(15.2, fitH * 0.92));
        const dist = Math.max(8.0, Math.min(60, baseDist / this.zoom));
        const pitch = portrait ? 1.05 : 0.88;
        this.camera.position.set(
          this.camX,
          Math.sin(pitch) * dist,
          this.camY + Math.cos(pitch) * dist
        );
        this.camera.lookAt(this.camX, 0, this.camY);
      }
      this.camera.updateMatrixWorld(true);
      this.tileSize = Math.max(20, Math.min(96, (this.viewW / this.sim.cols) * this.zoom * (portrait ? 1.1 : 1.0)));
    }

    panBy(dxPx, dyPx) {
      if (this.fallback) { this.fallback.panBy(dxPx, dyPx); return; }
      const p0 = this.screenToGrid(this.viewW / 2, this.viewH / 2);
      const p1 = this.screenToGrid(this.viewW / 2 + dxPx, this.viewH / 2 + dyPx);
      this.camX -= (p1.x - p0.x);
      this.camY -= (p1.y - p0.y);
      this.updateProjection();
    }

    zoomBy(mult) {
      if (this.fallback) { this.fallback.zoomBy(mult); return; }
      this.zoom = Math.max(this.sim.immersive ? 1.0 : 0.62, Math.min(2.35, this.zoom * mult));
      this.updateProjection();
    }

    recenter() {
      if (this.fallback) { this.fallback.recenter(); return; }
      this.camX = this.sim.cols / 2;
      this.camY = this.sim.rows / 2 + (this.sim.immersive ? 0 : 0.15);
      this.zoom = 1.0;
      this.updateProjection();
    }

    screenToGrid(sx, sy) {
      if (this.fallback) return this.fallback.screenToGrid(sx, sy);
      if (!this.ok) return { x: 0, y: 0, gx: 0, gy: 0 };
      const T = M3.getT();
      const ndc = new T.THREE.Vector2((sx / this.viewW) * 2 - 1, -(sy / this.viewH) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.camera);
      const hit = new T.THREE.Vector3();
      this.raycaster.ray.intersectPlane(this.groundPlane, hit);
      return { x: hit.x, y: hit.z, gx: Math.floor(hit.x), gy: Math.floor(hit.z) };
    }

    gridToScreen(gx, gy, wy = 0) {
      if (this.fallback) return this.fallback.gridToScreen(gx, gy);
      if (!this.ok) return { x: 0, y: 0 };
      const T = M3.getT();
      const v = new T.THREE.Vector3(gx, wy, gy).project(this.camera);
      return { x: (v.x * 0.5 + 0.5) * this.viewW, y: (-v.y * 0.5 + 0.5) * this.viewH };
    }

    // Build organic sculpted 3D island shape (beach + cliff + grass + continuous cobblestone roads + harbor docks!)
    makeBlobShape(THREE, pad, seed) {
      const rx = (this.sim.cols - 1.9) * 0.5 + pad;
      const ry = (this.sim.rows - 1.6) * 0.5 + pad;
      const shape = new THREE.Shape();
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const wob = 1 + Math.sin(a * 4 + seed) * 0.032 + Math.cos(a * 7 - seed * 0.8) * 0.02 + Math.sin(a * 3) * 0.016;
        const sx = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.72);
        const sy = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.76);
        const px = sx * rx * wob;
        const py = sy * ry * wob;
        if (i === 0) shape.moveTo(px, py); else shape.lineTo(px, py);
      }
      shape.closePath();
      return shape;
    }

    clearGroup(g) {
      while (g.children.length > 0) g.remove(g.children[0]);
    }

    rebuildTerrain(biome) {
      const T = M3.getT();
      if (!T || !this.ok) return;
      const { THREE } = T;
      const pal = BIOME_PAL[biome] || BIOME_PAL.meadow;
      const seed = biome === "meadow" ? 1.2 : (biome === "ash" ? 4.4 : 2.8);

      this.clearGroup(this.terrainGroup);
      this.clearGroup(this.envGroup);
      this.shipNode = null;
      this.fishingNode = null;
      this.windmillSails = null;

      this.waterMat.color.setHex(pal.water);
      this.waterMesh.visible = !this.sim.immersive;
      this.scene.background.setHex(this.sim.immersive ? pal.grass : pal.sky);
      this.scene.fog.color.setHex(this.sim.immersive ? pal.grass : pal.fog);
      this.scene.fog.density = this.sim.immersive ? 0.002 : 0.0045;

      const cx = this.sim.cols / 2, cz = this.sim.rows / 2;

      if (this.sim.immersive) {
        // FULL-BLEED EDGE-TO-EDGE 3D BATTLEFIELD GROUND (no ocean, no beach, natural cliff/forest walls!)
        const ground = new THREE.Mesh(
          new THREE.PlaneGeometry(this.sim.cols + 26, this.sim.rows + 18),
          new THREE.MeshStandardMaterial({ color: pal.grass, roughness: 0.94, metalness: 0.0 })
        );
        ground.rotation.x = -Math.PI / 2;
        ground.position.set(cx, -0.02, cz);
        ground.receiveShadow = true;
        this.terrainGroup.add(ground);

        // Biome cliff/mountain ridge blocks around border tiles (leaving 'S' portals clear!)
        const cliffMat = new THREE.MeshStandardMaterial({ color: pal.cliff, roughness: 0.95, metalness: 0.0, flatShading: true });
        const ridgeGeo = new THREE.DodecahedronGeometry(0.68, 0);
        for (let gy = 0; gy < this.sim.rows; gy++) {
          for (let gx = 0; gx < this.sim.cols; gx++) {
            const isRim = (gx === 0 || gx === this.sim.cols - 1 || gy === 0 || gy === this.sim.rows - 1);
            if (isRim && this.sim.getTile(gx, gy) === "T") {
              const r = new THREE.Mesh(ridgeGeo, cliffMat);
              r.scale.set(1.15, 0.55 + hash(gx * 5 + gy * 11) * 0.65, 1.1);
              r.position.set(gx + 0.5, 0.14, gy + 0.5);
              r.rotation.y = hash(gx + gy) * Math.PI;
              r.receiveShadow = true; r.castShadow = true;
              this.terrainGroup.add(r);
            }
          }
        }
        // Subtle recessed stone build-pad discs at strategic chokepoint corners
        const padMat = new THREE.MeshStandardMaterial({ color: pal.road, roughness: 0.88, metalness: 0.0, transparent: true, opacity: 0.72 });
        const padGeo = new THREE.CylinderGeometry(0.42, 0.46, 0.04, 16);
        (this.sim.buildPads || []).forEach((bp) => {
          const pd = new THREE.Mesh(padGeo, padMat);
          pd.position.set(bp.x + 0.5, 0.015, bp.y + 0.5);
          pd.receiveShadow = true;
          this.terrainGroup.add(pd);
        });
      } else {
        // 1. Coral shallows glow halo sitting just above ocean
        const reefGeo = new THREE.ShapeGeometry(this.makeBlobShape(THREE, 0.72, seed));
        reefGeo.rotateX(Math.PI / 2);
        const reef = new THREE.Mesh(reefGeo, new THREE.MeshBasicMaterial({ color: pal.reef, transparent: true, opacity: 0.28, side: THREE.DoubleSide }));
        reef.position.set(cx, -0.26, cz);
        this.terrainGroup.add(reef);

        // 2. Stratified rocky cliff drop (strictly below sand & grass!)
        const cliffGeo = new THREE.ExtrudeGeometry(this.makeBlobShape(THREE, 0.16, seed), { depth: 0.72, bevelEnabled: false });
        cliffGeo.rotateX(Math.PI / 2);
        const cliff = new THREE.Mesh(cliffGeo, new THREE.MeshStandardMaterial({ color: pal.cliff, roughness: 0.92, flatShading: true }));
        cliff.position.set(cx, -0.11, cz);
        cliff.receiveShadow = true;
        this.terrainGroup.add(cliff);

        // 3. Golden sandy beach shelf (bevel top sits at -0.055, cleanly beneath grass top 0.00!)
        const sandGeo = new THREE.ExtrudeGeometry(this.makeBlobShape(THREE, 0.22, seed), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.05, bevelSegments: 2 });
        sandGeo.rotateX(Math.PI / 2);
        const sand = new THREE.Mesh(sandGeo, new THREE.MeshStandardMaterial({ color: pal.sand, roughness: 0.88 }));
        sand.position.set(cx, -0.095, cz);
        sand.receiveShadow = true;
        this.terrainGroup.add(sand);

        // 4. Main grass plateau (bevelThickness=0.04 so placing at -0.04 puts top face at EXACT y = 0!)
        const grassGeo = new THREE.ExtrudeGeometry(this.makeBlobShape(THREE, -0.04, seed), { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.06, bevelSegments: 2 });
        grassGeo.rotateX(Math.PI / 2);
        const grass = new THREE.Mesh(grassGeo, new THREE.MeshStandardMaterial({ color: pal.grass, roughness: 0.82 }));
        grass.position.set(cx, -0.04, cz);
        grass.receiveShadow = true;
        this.terrainGroup.add(grass);
      }

      // 5. Cobblestone raised road slabs where grid === 'R' or 'S' (clearly above y=0!)
      const roadMat = new THREE.MeshStandardMaterial({ color: pal.road, roughness: 0.86 });
      const roadGeo = new THREE.BoxGeometry(0.96, 0.04, 0.96);
      const curbMat = new THREE.MeshStandardMaterial({ color: pal.cliff, roughness: 0.9 });
      const curbGeo = new THREE.BoxGeometry(1.04, 0.025, 1.04);
      for (let gy = 0; gy < this.sim.rows; gy++) {
        for (let gx = 0; gx < this.sim.cols; gx++) {
          const ch = this.sim.getTile(gx, gy);
          if (ch === "R" || ch === "S") {
            const c = new THREE.Mesh(curbGeo, curbMat);
            c.position.set(gx + 0.5, 0.014, gy + 0.5);
            c.receiveShadow = true;
            this.terrainGroup.add(c);
            const r = new THREE.Mesh(roadGeo, roadMat);
            r.position.set(gx + 0.5, 0.024, gy + 0.5);
            r.receiveShadow = true;
            this.terrainGroup.add(r);
          }
        }
      }

      // 6. Soft elevated hill accents (Normal Mode island corners only)
      if (!this.sim.immersive) {
        const moundGeo = new THREE.CylinderGeometry(1.2, 1.75, 0.18, 12);
        const moundMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(pal.grass).offsetHSL(0.01, 0.03, 0.05), roughness: 0.9 });
        [[2.0, 2.0], [13.9, 2.2], [2.2, 7.6], [13.8, 7.8]].forEach(([mx, mz]) => {
          const m = new THREE.Mesh(moundGeo, moundMat);
          m.position.set(mx, 0.01, mz);
          m.receiveShadow = true;
          this.terrainGroup.add(m);
        });
      }

      this.terrainKey = `${this.sim.immersive ? `IMP_${this.sim.cols}x${this.sim.rows}` : "NORM"}_${this.sim.mode}_${this.sim.raidBase ? this.sim.raidBase.id : "home"}_${biome}`;
      this.envBuiltVersion = -1;
    }

    syncEnvProps(t) {
      if (this.envBuiltVersion === this.modelVersion) return;
      this.envBuiltVersion = this.modelVersion;
      const T = M3.getT();
      if (!T) return;
      const { THREE } = T;
      this.clearGroup(this.envGroup);
      const biome = this.currentBiome();
      const treeTint = biome === "frozen" ? "#b8d4e8"
        : (biome === "desert" ? "#b08946"
        : (biome === "ash" || biome === "volcanic" ? "#7c2d12"
        : (biome === "haunted" ? "#3b2f59"
        : (biome === "storm" ? "#334155"
        : (biome === "highland" ? "#3f6212" : "#2f7a3e")))));

      // Place real 3D trees / rocks / bushes along 'T' decor tiles & organic rim (clear of Windmill & Farm!)
      const imm = !!this.sim.immersive;
      for (let gy = 0; gy < this.sim.rows; gy++) {
        for (let gx = 0; gx < this.sim.cols; gx++) {
          const ch = this.sim.getTile(gx, gy);
          if (ch === "T") {
            if (!imm && this.sim.mode === "home" && ((gx === 11 && gy === 2) || (gx === 11 && gy === 6))) continue;
            const tree = M3.instantiate("env/tree_1.glb", {
              height: imm ? (1.15 + hash(gx * 3 + gy * 7) * 0.52) : (1.32 + hash(gx + gy) * 0.48),
              rotY: hash(gx * 19 + gy) * Math.PI * 2,
              tint: treeTint, tintAmt: biome === "frozen" ? 0.62 : 0.44,
              metalness: 0.0, roughness: 0.96
            });
            if (tree) { tree.group.position.set(gx + 0.5, imm && (gx === 0 || gx === this.sim.cols - 1 || gy === 0 || gy === this.sim.rows - 1) ? 0.06 : 0, gy + 0.5); this.envGroup.add(tree.group); }
          } else if (ch === "S" && this.sim.mode === "home") {
            if (imm) {
              // Stone enemy gate markers with crimson banners instead of harbor docks!
              const pillarMat = new THREE.MeshStandardMaterial({ color: palForPortal(biome), roughness: 0.85, metalness: 0.0 });
              const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.92, 0.18), pillarMat);
              const p2 = p1.clone();
              p1.position.set(gx + 0.5, 0.46, gy + 0.12);
              p2.position.set(gx + 0.5, 0.46, gy + 0.88);
              const flag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.44), new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0x881337, emissiveIntensity: 0.35 }));
              flag.position.set(gx + 0.5, 0.82, gy + 0.5);
              this.envGroup.add(p1, p2, flag);
            } else {
              const dk = M3.instantiate("buildings/dock.glb", { size: 1.45, fitAxis: "xz", rotY: gx === 0 ? Math.PI / 2 : (gx === this.sim.cols - 1 ? -Math.PI / 2 : 0) });
              if (dk) { dk.group.position.set(gx + 0.5, -0.06, gy + 0.5); this.envGroup.add(dk.group); }
            }
          }
        }
      }
      function palForPortal(b) { return b === "frozen" ? 0x64748b : (b === "volcanic" ? 0x3f2e28 : 0x78716c); }

      if (!imm) {
        // Scenic perimeter groves & boulders (Normal Mode island only!)
        const rimTrees = this.sim.mode === "home"
          ? [[2.1, 2.3], [3.0, 1.5], [14.1, 1.5], [1.9, 7.3], [2.9, 8.2], [14.1, 8.0], [12.7, 8.4]]
          : [[2.1, 2.0], [13.8, 2.1], [2.0, 7.6], [13.7, 7.7], [1.5, 4.6], [14.4, 4.8]];
        rimTrees.forEach(([tx, tz], i) => {
          const tree = M3.instantiate("env/tree_1.glb", {
            height: 1.2 + (i % 3) * 0.28,
            rotY: i * 1.3,
            tint: treeTint, tintAmt: biome === "frozen" ? 0.62 : 0.44,
            metalness: 0.0, roughness: 0.96
          });
          if (tree) { tree.group.position.set(tx, 0, tz); this.envGroup.add(tree.group); }
          const bush = M3.instantiate("env/bush_1.glb", { height: 0.36, rotY: i, tint: treeTint, tintAmt: 0.38, metalness: 0.0, roughness: 0.96 });
          if (bush) { bush.group.position.set(tx + (i % 2 === 0 ? 0.52 : -0.45), 0, tz + 0.38); this.envGroup.add(bush.group); }
        });

        [[1.5, 3.2], [14.5, 6.2], [3.8, 8.4], [11.4, 1.2]].forEach(([rx, rz], i) => {
          const rk = M3.instantiate(`env/rock_${1 + (i % 2)}.glb`, { height: 0.42 + (i % 2) * 0.16, rotY: i * 2 });
          if (rk) { rk.group.position.set(rx, 0, rz); this.envGroup.add(rk.group); }
        });
      }

      // Home Kingdom signature living landmarks
      if (this.sim.mode === "home" && !imm) {
        const wm = M3.instantiate("buildings/windmill.glb", { height: 2.15, rotY: 0.4, tint: "#e6c695", tintAmt: 0.36, emissive: "#3b2310", emissiveIntensity: 0.18 });
        if (wm) { wm.group.position.set(12.2, 0, 2.5); this.envGroup.add(wm.group); this.windmillSails = wm.group; }

        // Framed Golden Wheat Farm with raised opaque tilled soil bed & taller wheat blades
        const farmGrp = new THREE.Group();
        const soil = new THREE.Mesh(
          new THREE.BoxGeometry(1.76, 0.11, 1.76),
          new THREE.MeshStandardMaterial({ color: 0x5c3b1e, roughness: 0.96, metalness: 0.0 })
        );
        soil.position.y = 0.04;
        soil.receiveShadow = true;
        farmGrp.add(soil);
        // Subtle golden wheat furrow ridges so bed always reads richly from wide camera
        const furrowMat = new THREE.MeshStandardMaterial({ color: 0xd9a426, roughness: 0.88 });
        for (let r = -2; r <= 2; r++) {
          const fur = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.10, 0.14), furrowMat);
          fur.position.set(0, 0.115, r * 0.28);
          fur.castShadow = true; fur.receiveShadow = true;
          farmGrp.add(fur);
        }
        const fenceMat = new THREE.MeshStandardMaterial({ color: 0x9c6e40, roughness: 0.85 });
        [[-0.88, 0.12, 0, 0.07, 0.16, 1.80], [0.88, 0.12, 0, 0.07, 0.16, 1.80], [0, 0.12, -0.88, 1.80, 0.16, 0.07], [0, 0.12, 0.88, 1.80, 0.16, 0.07]].forEach(([fx, fy, fz, fw, fh, fd]) => {
          const r = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), fenceMat);
          r.position.set(fx, fy, fz); r.castShadow = true;
          farmGrp.add(r);
        });
        const fm = M3.instantiate("buildings/farm.glb", { size: 1.54, fitAxis: "xz", tint: "#facc15", tintAmt: 0.48 });
        if (fm) { fm.group.position.y = 0.095; farmGrp.add(fm.group); }
        farmGrp.position.set(12.6, 0, 6.4);
        this.envGroup.add(farmGrp);

        const bf = M3.instantiate("env/bonfire.glb", { height: 0.42 });
        if (bf) { bf.group.position.set(6.5, 0, 6.4); this.envGroup.add(bf.group); }
        [[6.2, 2.3], [8.8, 2.3], [2.2, 3.8], [13.2, 5.2]].forEach(([lx, lz]) => {
          const tc = M3.instantiate("env/torch.glb", { height: 0.56 });
          if (tc) { tc.group.position.set(lx, 0, lz); this.envGroup.add(tc.group); }
        });
        const sh = M3.instantiate("env/sail_ship.glb", { size: 2.35, fitAxis: "max" });
        if (sh) { this.shipNode = sh.group; this.envGroup.add(sh.group); }
        const fb = M3.instantiate("env/fishing_boat.glb", { size: 1.15, fitAxis: "max", rotY: 0.6 });
        if (fb) { fb.group.position.set(8.8, -0.24, 9.9); this.fishingNode = fb.group; this.envGroup.add(fb.group); }
      }
    }

    buildingGlbFor(b) {
      const lv = Math.min(5, Math.max(1, b.lv || 1));
      if (b.type === "keep") return lv >= 3 ? "buildings/keep_5.glb" : "buildings/keep_4.glb";
      if (b.type === "archer") return `buildings/archer_${lv >= 5 ? 5 : (lv >= 3 ? 4 : 3)}.glb`;
      if (b.type === "cannon") return "buildings/cannon_2.glb";
      if (b.type === "barracks") return `buildings/barracks_${lv >= 4 ? 3 : (lv >= 2 ? 2 : 1)}.glb`;
      if (b.type === "arcane") return `buildings/arcane_${Math.min(3, lv)}.glb`;
      if (b.type === "mine") return "buildings/mine.glb";
      if (b.type === "wall") return `buildings/wall_${lv >= 2 ? 2 : 1}.glb`;
      if (b.type === "academy") return "buildings/academy.glb";
      if (b.type === "shrine") return "buildings/shrine.glb";
      return null;
    }

    syncBuildings(t) {
      const T = M3.getT();
      if (!T) return;
      const { THREE } = T;
      const seen = new Set();

      this.sim.buildings.forEach((b) => {
        if (b.hp <= 0) return;
        seen.add(b.id);
        const lv = Math.min(5, Math.max(1, b.lv || 1));
        const glb = this.buildingGlbFor(b);
        const hasGlb = glb ? !!M3.getCached(glb) : true;
        const extraCached = b.type === "hero_tile" && b.heroId
          ? (M3.HERO_RECIPES[b.heroId] ? !!M3.getCached(M3.HERO_RECIPES[b.heroId].glb) : true)
          : (b.type === "arcane" ? !!M3.getCached("env/crystal.glb") : true);
        const key = `${b.type}_${lv}_${b.branch || ""}_${b.heroId || ""}_${b.team}_${hasGlb ? 1 : 0}_${extraCached ? 1 : 0}`;
        let node = this.buildingNodes.get(b.id);
        if (node && node.key !== key) {
          this.dynGroup.remove(node.group);
          this.buildingNodes.delete(b.id);
          node = null;
        }
        if (!node) {
          const grp = new THREE.Group();
          const meta = { group: grp, key, turret: null, barrel: null, flag: null, orb: null, ring: null };
          const enemyTint = b.team === "enemy" ? "#7f1d1d" : null;
          const tintAmt = b.team === "enemy" ? 0.34 : 0;

          if (b.type === "hero_tile") {
            const hDef = this.sim.heroDef(b.heroId || this.sim.save.activeHeroId);
            const hCol = new THREE.Color(hDef ? hDef.color : "#38bdf8");
            const base = new THREE.Mesh(
              new THREE.CylinderGeometry(0.56 + lv * 0.04, 0.66 + lv * 0.04, 0.16, 20),
              new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72, metalness: 0.25 })
            );
            base.position.y = 0.08;
            base.receiveShadow = true;
            base.castShadow = true;
            grp.add(base);

            const inner = new THREE.Mesh(
              new THREE.CylinderGeometry(0.46, 0.48, 0.19, 20),
              new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.45 })
            );
            inner.position.y = 0.095;
            grp.add(inner);

            const rune = new THREE.Mesh(
              new THREE.TorusGeometry(0.48, 0.035, 8, 28),
              new THREE.MeshBasicMaterial({ color: hCol })
            );
            rune.rotation.x = Math.PI / 2;
            rune.position.y = 0.18;
            grp.add(rune);
            meta.ring = rune;

            const pillars = lv === 1 ? 2 : (lv === 2 ? 3 : 4);
            for (let i = 0; i < pillars; i++) {
              const ang = (i / pillars) * Math.PI * 2 + Math.PI / 4;
              const pil = new THREE.Mesh(
                new THREE.BoxGeometry(0.11, 0.24 + lv * 0.06, 0.11),
                new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: hCol, emissiveIntensity: 0.35 })
              );
              pil.position.set(Math.cos(ang) * 0.49, 0.16 + lv * 0.03, Math.sin(ang) * 0.49);
              pil.castShadow = true;
              grp.add(pil);
            }
            if (this.sim.phase === "build" && b.heroId) {
              const hi = M3.buildHeroInstance(b.heroId, {
                height: 0.98,
                skinBody: b.heroId === this.sim.save.activeHeroId && this.sim.currentSkin().id !== "royal" ? this.sim.currentSkin().body : null,
                weaponColor: this.sim.currentWeapon().color,
                weaponTier: this.sim.save.weaponTier || 0,
                withBaseRing: false
              });
              if (hi) {
                hi.group.position.y = 0.19;
                hi.group.rotation.y = 0.15;
                grp.add(hi.group);
                meta.heroInst = hi;
              }
            }
          } else if (b.type === "trap") {
            const disc = new THREE.Mesh(
              new THREE.CylinderGeometry(0.42, 0.46, 0.07, 12),
              new THREE.MeshStandardMaterial({ color: 0x0c4a6e, emissive: 0x38bdf8, emissiveIntensity: 0.45, roughness: 0.3 })
            );
            disc.position.y = 0.035;
            grp.add(disc);
            const cry = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.22, 0),
              new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x38bdf8, emissiveIntensity: 1.0, roughness: 0.15 })
            );
            cry.position.y = 0.28;
            grp.add(cry);
            meta.orb = cry;
          } else {
            let height = 1.05;
            if (b.type === "keep") height = 1.56 + lv * 0.15;
            else if (b.type === "archer") height = 1.30 + lv * 0.11;
            else if (b.type === "cannon") height = 1.02 + lv * 0.07;
            else if (b.type === "barracks") height = 0.98 + lv * 0.08;
            else if (b.type === "arcane") height = 1.24 + lv * 0.12;
            else if (b.type === "mine") height = 0.88 + lv * 0.06;
            else if (b.type === "wall") height = 0.68 + lv * 0.06;
            else if (b.type === "academy") height = 1.56 + lv * 0.14;
            else if (b.type === "shrine") height = 1.08 + lv * 0.08;

            const wTint = b.type === "wall" && lv >= 4 ? "#334155" : enemyTint;
            const inst = glb ? M3.instantiate(glb, { height, tint: wTint, tintAmt: wTint ? 0.36 : 0, forceTint: b.team === "enemy" || (b.type === "wall" && lv >= 4) }) : null;
            if (inst) {
              if (b.type === "wall") {
                const wb = new THREE.Box3().setFromObject(inst.group);
                const wSize = wb.getSize(new THREE.Vector3());
                const maxHoriz = Math.max(wSize.x, wSize.z);
                if (maxHoriz > 1.04) {
                  const s = 1.04 / maxHoriz;
                  inst.group.scale.x *= s;
                  inst.group.scale.z *= s;
                }
              }
              grp.add(inst.group);
            } else {
              const box = new THREE.Mesh(
                new THREE.BoxGeometry(0.72, height * 0.55, 0.72),
                new THREE.MeshStandardMaterial({ color: b.team === "enemy" ? 0x991b1b : 0xb0bec5, roughness: 0.7 })
              );
              box.position.y = height * 0.275;
              box.castShadow = true;
              grp.add(box);
            }

            if (b.type === "keep") {
              // Royal citadel pennant fluttering above the Keep
              const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.82, 6), new THREE.MeshStandardMaterial({ color: 0xfde047, metalness: 0.65, roughness: 0.3 }));
              pole.position.set(0, height + 0.35, 0);
              const flagCol = b.team === "enemy" ? 0xe11d48 : 0x2563eb;
              const flag = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.03), new THREE.MeshStandardMaterial({ color: flagCol, emissive: flagCol, emissiveIntensity: 0.22, roughness: 0.5 }));
              flag.position.set(0.24, height + 0.62, 0);
              grp.add(pole, flag);
              meta.flag = flag;
            } else if (b.type === "cannon") {
              const turret = new THREE.Group();
              const carriage = new THREE.Mesh(
                new THREE.BoxGeometry(0.38, 0.14, 0.44),
                new THREE.MeshStandardMaterial({ color: 0x7c4a20, roughness: 0.82 })
              );
              carriage.position.y = 0.02;
              turret.add(carriage);
              const barrelCol = b.branch === "shrapnel" ? 0x38bdf8 : (b.branch === "mortar" ? 0xf59e0b : 0x64748b);
              const barrelGrp = new THREE.Group();
              const barrel = new THREE.Mesh(
                new THREE.CylinderGeometry(0.115, 0.165, 0.68, 12),
                new THREE.MeshStandardMaterial({ color: barrelCol, metalness: 0.58, roughness: 0.36 })
              );
              barrel.rotation.x = Math.PI / 2.18;
              barrel.position.set(0, 0.12, 0.24);
              barrel.castShadow = true;
              const muzzle = new THREE.Mesh(
                new THREE.TorusGeometry(0.118, 0.026, 8, 16),
                new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.72, roughness: 0.26 })
              );
              muzzle.position.set(0, 0.175, 0.57);
              barrelGrp.add(barrel, muzzle);
              turret.add(barrelGrp);
              turret.position.y = height * 0.90;
              grp.add(turret);
              meta.turret = turret;
              meta.barrel = barrelGrp;
            } else if (b.type === "arcane") {
              const orbCol = b.branch === "frost" ? 0x38bdf8 : (b.branch === "storm" ? 0xfacc15 : 0xc084fc);
              const orb = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.24, 0),
                new THREE.MeshStandardMaterial({ color: orbCol, emissive: orbCol, emissiveIntensity: 1.25, roughness: 0.12, metalness: 0.1 })
              );
              orb.position.y = height + 0.28;
              grp.add(orb);
              meta.orb = orb;
            } else if (b.type === "shrine") {
              const halo = new THREE.Mesh(
                new THREE.TorusGeometry(0.32, 0.045, 8, 24),
                new THREE.MeshBasicMaterial({ color: 0x4ade80 })
              );
              halo.rotation.x = Math.PI / 2;
              halo.position.y = height * 0.92;
              grp.add(halo);
              meta.orb = halo;
            } else if (b.type === "mine") {
              const ore = M3.instantiate("env/gold_ore.glb", { height: 0.48 });
              if (ore) { ore.group.position.set(0.36, 0, 0.36); grp.add(ore.group); }
            }
          }

          if (b.type === "wall") {
            const hasE = this.sim.buildings.some((o) => o.type === "wall" && o.hp > 0 && o.gx === b.gx + 1 && o.gy === b.gy);
            const hasW = this.sim.buildings.some((o) => o.type === "wall" && o.hp > 0 && o.gx === b.gx - 1 && o.gy === b.gy);
            const hasN = this.sim.buildings.some((o) => o.type === "wall" && o.hp > 0 && o.gx === b.gx && o.gy === b.gy - 1);
            const hasS = this.sim.buildings.some((o) => o.type === "wall" && o.hp > 0 && o.gx === b.gx && o.gy === b.gy + 1);
            if ((hasN || hasS) && !(hasE || hasW)) grp.rotation.y = Math.PI / 2;
          }

          this.dynGroup.add(grp);
          node = meta;
          this.buildingNodes.set(b.id, node);
        }

        node.group.position.set(b.x, 0, b.y);
        if (node.orb) {
          node.orb.rotation.y = t * 1.9;
          node.orb.position.y += Math.sin(t * 3 + b.gx) * 0.002;
        }
        if (node.flag) {
          node.flag.rotation.y = Math.sin(t * 4.2 + b.gx) * 0.16;
        }
        if (node.ring) node.ring.scale.setScalar(1 + Math.sin(t * 3.5) * 0.04);
        if (node.turret && b.angle !== undefined) {
          node.turret.rotation.y = -b.angle + Math.PI / 2;
        }
        if (node.barrel) {
          node.barrel.position.z = -(b.recoil || 0) * 0.18;
        }
        if (node.heroInst) {
          if (node.heroInst.mixer) {
            M3.playClip(node.heroInst, "idle", 0.9);
            node.heroInst.mixer.update(this.dt || 0.016);
          } else {
            M3.tickProceduralHumanoid(node.heroInst, "idle", this.dt || 0.016);
          }
          if (node.heroInst.wings) {
            const fl = Math.sin(t * 3.2) * 0.14;
            node.heroInst.wings.l.rotation.y = -0.25 + fl;
            node.heroInst.wings.r.rotation.y = 0.25 - fl;
          }
          if (M3.syncWeapons) M3.syncWeapons(node.heroInst);
        }
      });

      for (const [id, node] of this.buildingNodes.entries()) {
        if (!seen.has(id)) {
          this.dynGroup.remove(node.group);
          this.buildingNodes.delete(id);
        }
      }
    }

    buildUnitInst(u) {
      if (u.type === "hero") {
        return M3.buildHeroInstance(u.heroId || "commander", {
          skinBody: u.isPrimaryHero && this.sim.currentSkin().id !== "royal" ? u.color : null,
          cape: u.capeColor,
          weaponColor: u.accent,
          weaponTier: u.weaponTier || 0
        });
      }
      // Player soldiers
      if (u.team === "player") {
        if (u.type === "knight") {
          const i = M3.instantiate("chars/knight.glb", { height: 0.80, tint: "#2563eb", tintAmt: 0.28 });
          if (i) { M3.attachWeapon(i, "weapons/sword_gold.glb", "R", { size: 0.56 }); M3.attachWeapon(i, "weapons/shield.glb", "L", { size: 0.42, rx: 0, ry: Math.PI / 2 }); }
          return i;
        }
        if (u.type === "archer") {
          const i = M3.instantiate("chars/adventurer_f.glb", { height: 0.78, tint: "#16a34a", tintAmt: 0.40 });
          if (i) M3.attachWeapon(i, "weapons/bow.glb", "L", { size: 0.62 });
          return i;
        }
        if (u.type === "giant") {
          const i = M3.instantiate("chars/knight.glb", { height: 1.15, tint: "#475569", tintAmt: 0.60, forceTint: true });
          if (i) M3.attachWeapon(i, "weapons/hammer_double.glb", "R", { size: 0.88 });
          return i;
        }
        if (u.type === "mage") {
          const i = M3.instantiate("chars/witch.glb", { height: 0.82, tint: "#7e22ce", tintAmt: 0.48, emissive: "#f97316", emissiveIntensity: 0.25 });
          if (i) M3.attachWeapon(i, "weapons/spear.glb", "R", { size: 0.72 });
          return i;
        }
      }
      // Enemy units & Multi-phase Bosses (real animated 3D creatures & armored warriors!)
      const map = {
        scout:       { glb: "creatures/spider.glb",      h: 0.54, tint: "#0d9488", amt: 0.55 },
        goblin:      { glb: "chars/adventurer_m.glb",    h: 0.74, tint: "#dc2626", amt: 0.58, wep: "weapons/axe_double.glb" },
        shield:      { glb: "chars/knight.glb",          h: 0.86, tint: "#334155", amt: 0.55, wep: "weapons/shield.glb", off: true },
        brute:       { glb: "chars/knight.glb",          h: 1.02, tint: "#7f1d1d", amt: 0.56, wep: "weapons/axe_double.glb" },
        archer:      { glb: "chars/adventurer_f.glb",    h: 0.78, tint: "#9f1239", amt: 0.52, wep: "weapons/bow.glb", off: true },
        healer:      { glb: "chars/medieval_f.glb",      h: 0.80, tint: "#15803d", amt: 0.52, em: "#4ade80" },
        bomber:      { glb: "chars/worker.glb",          h: 0.78, tint: "#4a044e", amt: 0.55, em: "#f97316" },
        elemental:   { glb: "chars/witch.glb",           h: 0.88, tint: "#ea580c", amt: 0.65, em: "#fde047" },
        necromancer: { glb: "chars/witch.glb",           h: 0.90, tint: "#3b0764", amt: 0.60, em: "#c084fc", wep: "weapons/spear.glb" },
        juggernaut:  { glb: "chars/knight.glb",          h: 1.24, tint: "#18181b", amt: 0.72, em: "#f43f5e", wep: "weapons/hammer_double.glb" },
        wyrm:        { glb: "creatures/dragon.glb",      h: 1.05, tint: "#0f766e", amt: 0.50, em: "#fb923c" },
        boss:        { glb: "chars/king.glb",            h: 1.56, tint: "#4d1422", amt: 0.58, em: "#f59e0b", wep: "weapons/sword_big.glb" },
        titan_boss:  { glb: "creatures/titan_beast.glb", h: 1.98, tint: "#1e0b2e", amt: 0.58, em: "#f43f5e" }
      };
      const spec = map[u.type] || map.goblin;
      const inst = M3.instantiate(spec.glb, {
        height: spec.h,
        tint: spec.tint,
        tintAmt: spec.amt,
        forceTint: true,
        emissive: spec.em || null,
        emissiveIntensity: u.isBoss ? 0.42 : 0.25
      });
      if (inst && spec.wep) {
        M3.attachWeapon(inst, spec.wep, spec.off ? "L" : "R", { size: u.isBoss ? 1.15 : 0.62 });
      }
      return inst;
    }

    unitGlbFor(u) {
      if (u.type === "hero") return (M3.HERO_RECIPES[u.heroId || "commander"] || M3.HERO_RECIPES.commander).glb;
      if (u.team === "player") {
        if (u.type === "knight" || u.type === "giant") return "chars/knight.glb";
        if (u.type === "archer") return "chars/adventurer_f.glb";
        if (u.type === "mage") return "chars/witch.glb";
      }
      const m = {
        scout: "creatures/spider.glb", goblin: "chars/adventurer_m.glb", shield: "chars/knight.glb",
        brute: "chars/knight.glb", archer: "chars/adventurer_f.glb", healer: "chars/medieval_f.glb",
        bomber: "chars/worker.glb", elemental: "chars/witch.glb", necromancer: "chars/witch.glb",
        juggernaut: "chars/knight.glb", wyrm: "creatures/dragon.glb", boss: "chars/king.glb", titan_boss: "creatures/titan_beast.glb"
      };
      return m[u.type] || "chars/adventurer_m.glb";
    }

    syncUnits(t, dt) {
      const T = M3.getT();
      if (!T) return;
      const { THREE } = T;
      const seen = new Set();

      this.sim.units.forEach((u) => {
        if (u.hp <= 0) return;
        seen.add(u.id);
        const uGlb = this.unitGlbFor(u);
        const hasGlb = !!M3.getCached(uGlb);
        const hasWeps = !!M3.getCached("weapons/sword_gold.glb");
        const key = `${u.type}_${u.heroId || ""}_${u.team}_${u.weaponTier || 0}_${hasGlb ? 1 : 0}_${hasWeps ? 1 : 0}`;
        let node = this.unitNodes.get(u.id);
        if (node && node.key !== key) {
          this.dynGroup.remove(node.group);
          this.unitNodes.delete(u.id);
          node = null;
        }
        if (!node) {
          const inst = this.buildUnitInst(u);
          const grp = new THREE.Group();
          if (inst) {
            grp.add(inst.group);
          } else {
            const body = new THREE.Mesh(
              new THREE.CapsuleGeometry(u.radius * 0.72, u.radius * 0.9, 6, 10),
              new THREE.MeshStandardMaterial({ color: u.color || 0xffffff, roughness: 0.5 })
            );
            body.position.y = u.radius * 1.1;
            body.castShadow = true;
            grp.add(body);
          }
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(u.radius * 0.76, u.radius * 1.02, 20),
            new THREE.MeshBasicMaterial({ color: u.isBoss ? 0xf43f5e : (u.isElite ? 0xfacc15 : (u.team === "player" ? 0x38bdf8 : 0xef4444)), transparent: true, opacity: u.isBoss ? 0.85 : 0.55, side: THREE.DoubleSide })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.025;
          grp.add(ring);
          this.dynGroup.add(grp);
          node = { inst, group: grp, key, ring, lastX: u.x, lastY: u.y, yaw: u.facing >= 0 ? Math.PI / 2 : -Math.PI / 2, atkT: 0 };
          this.unitNodes.set(u.id, node);
        }

        const dx = u.x - node.lastX;
        const dy = u.y - node.lastY;
        const dist = Math.hypot(dx, dy);
        node.lastX = u.x;
        node.lastY = u.y;
        const moving = dist > 0.004;
        if (moving) {
          const targetYaw = Math.atan2(dx, dy);
          let diff = targetYaw - node.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          node.yaw += diff * Math.min(1, dt * 14);
        } else if (u.facing) {
          const faceYaw = u.facing >= 0 ? Math.PI / 2 : -Math.PI / 2;
          node.yaw += (faceYaw - node.yaw) * Math.min(1, dt * 6);
        }

        const hoverY = u.flying ? 0.65 + Math.sin(t * 5 + u.phase) * 0.14 : 0;
        node.group.position.set(u.x, hoverY, u.y);
        node.group.rotation.y = node.yaw;

        if ((u.lunge || 0) > 0.02) node.atkT = 0.42;
        if (node.atkT > 0) node.atkT = Math.max(0, node.atkT - dt);
        const state = u.flying ? "fly" : (node.atkT > 0 ? "attack" : (moving ? "run" : "idle"));

        if (node.inst) {
          if (node.inst.mixer) {
            M3.playClip(node.inst, state, (u.slowTimer || 0) > 0 ? 0.55 : (u.type === "scout" ? 1.35 : 1.0));
            node.inst.mixer.update(dt);
          } else {
            const pState = (state === "attack" && node.inst.recipe && node.inst.recipe.attackState === "cast") ? "cast" : state;
            M3.tickProceduralHumanoid(node.inst, pState, dt, (u.slowTimer || 0) > 0 ? 0.55 : 1.0);
          }
          if (node.inst.wings) {
            const fl = Math.sin(t * (u.flying ? 10 : 3.5) + u.phase) * (u.flying ? 0.42 : 0.16);
            node.inst.wings.l.rotation.y = -0.25 + fl;
            node.inst.wings.r.rotation.y = 0.25 - fl;
          }
          if (M3.syncWeapons) M3.syncWeapons(node.inst);
        }
        if (node.ring) {
          node.ring.material.color.setHex(
            (u.exposedTimer || 0) > 0 ? 0xfacc15 :
            ((u.slowTimer || 0) > 0 ? 0x7dd3fc : (u.isBoss ? 0xf43f5e : (u.team === "player" ? 0x38bdf8 : 0xef4444)))
          );
          if ((u.exposedTimer || 0) > 0) node.ring.scale.setScalar(1.22 + Math.sin(t * 14) * 0.1);
          else node.ring.scale.setScalar(1);
        }
      });

      for (const [id, node] of this.unitNodes.entries()) {
        if (!seen.has(id)) {
          this.dynGroup.remove(node.group);
          this.unitNodes.delete(id);
        }
      }
    }

    syncVillagers(dt) {
      if (this.sim.mode !== "home") {
        this.villagerNodes.forEach((vn) => { if (vn) vn.group.visible = false; });
        return;
      }
      this.sim.villagers.forEach((v, i) => {
        const glb = v.role === "farmer" ? "chars/farmer.glb" : (v.role === "merchant" || v.role === "lantern" ? "chars/medieval_f.glb" : (v.role === "guard" ? "chars/knight.glb" : "chars/worker.glb"));
        let vn = this.villagerNodes[i];
        const key = `${glb}_${M3.getCached(glb) ? 1 : 0}`;
        if (vn && vn.key !== key) { this.dynGroup.remove(vn.group); vn = null; }
        if (!vn) {
          const inst = M3.instantiate(glb, { height: 0.62, tint: v.color, tintAmt: 0.32 });
          if (!inst) return;
          if (inst.isProcedural) M3.tickProceduralHumanoid(inst, "idle", 0.016);
          this.dynGroup.add(inst.group);
          vn = { inst, group: inst.group, key, lastX: v.x, lastY: v.y, yaw: 0 };
          this.villagerNodes[i] = vn;
        }
        vn.group.visible = true;
        const dx = v.x - vn.lastX, dy = v.y - vn.lastY;
        const mv = Math.hypot(dx, dy) > 0.002;
        vn.lastX = v.x; vn.lastY = v.y;
        if (mv) vn.yaw = Math.atan2(dx, dy);
        vn.group.position.set(v.x, 0, v.y);
        vn.group.rotation.y = vn.yaw;
        if (vn.inst.mixer) { M3.playClip(vn.inst, mv ? "walk" : "idle", 0.9); vn.inst.mixer.update(dt); }
        else M3.tickProceduralHumanoid(vn.inst, mv ? "walk" : "idle", dt);
      });
    }

    syncGuardians(t, dt) {
      const T = M3.getT();
      if (!T) return;
      const { THREE } = T;
      const slots = this.sim.mode === "home"
        ? (this.sim.activePedestalSpots ? this.sim.activePedestalSpots() : (M.PEDESTAL_SPOTS || [])).map((sp, i) => ({ x: sp.x + 0.5, y: sp.y + 0.5, gid: (this.sim.save.pedestals || [])[i] || null, idx: i }))
        : (this.sim.raidBase && this.sim.raidBase.guardianId ? [{ x: 8.5, y: 4.5, gid: this.sim.raidBase.guardianId, idx: 99 }] : []);

      const seen = new Set();
      slots.forEach((s) => {
        seen.add(s.idx);
        const spec = s.gid ? GUARDIAN_3D[s.gid] : null;
        const hasG = spec && spec.glb ? !!M3.getCached(spec.glb) : true;
        const key = `${s.gid || "empty"}_${s.gid ? this.sim.guardianEvo(s.gid) : 1}_${hasG ? 1 : 0}`;
        let node = this.guardianNodes.get(s.idx);
        if (node && node.key !== key) { this.dynGroup.remove(node.group); this.guardianNodes.delete(s.idx); node = null; }
        if (!node) {
          const grp = new THREE.Group();
          const gDef = s.gid ? M.GUARDIANS.find((g) => g.id === s.gid) : null;
          const rar = gDef ? (M.RARITIES[gDef.rar] || M.RARITIES.common) : null;
          const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(0.46, 0.52, 0.1, 16),
            new THREE.MeshStandardMaterial({ color: rar ? new THREE.Color(rar.color).multiplyScalar(0.5) : 0x64748b, roughness: 0.7 })
          );
          pad.position.y = 0.05;
          pad.receiveShadow = true;
          grp.add(pad);

          let inst = null;
          let flyH = 0;
          if (spec) {
            const evo = this.sim.guardianEvo(s.gid);
            const scaleM = 1 + (evo - 1) * 0.14;
            if (spec.proc === "slime") {
              const sm = new THREE.Mesh(
                new THREE.SphereGeometry(0.28 * scaleM, 14, 12),
                new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.accent, emissiveIntensity: 0.35, roughness: 0.15, transparent: true, opacity: 0.9 })
              );
              sm.scale.y = 0.72;
              sm.position.y = 0.24;
              grp.add(sm);
              inst = { group: sm, procSlime: true };
            } else if (spec.proc === "golem") {
              const gm = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.32 * scaleM, 0),
                new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.accent, emissiveIntensity: 0.6, roughness: 0.2 })
              );
              gm.position.y = 0.44;
              grp.add(gm);
              inst = { group: gm };
            } else {
              inst = M3.instantiate(spec.glb, { height: spec.size * scaleM, tint: spec.tint, tintAmt: spec.tintAmt, emissive: spec.emissive || null, emissiveIntensity: 0.28 });
              if (inst) {
                flyH = spec.fly || 0;
                inst.group.position.y = 0.1 + flyH;
                if (spec.horn) {
                  const hn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.28, 6), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
                  hn.position.set(0, spec.size * 0.85, 0.26); hn.rotation.x = 0.55;
                  inst.group.add(hn);
                }
                if (spec.crown) {
                  const cr = M3.instantiate("env/crown.glb", { size: 0.22, fitAxis: "max" });
                  if (cr) { cr.group.position.set(0, spec.size * 0.88, 0.1); inst.group.add(cr.group); }
                }
                grp.add(inst.group);
              }
            }
          }
          this.dynGroup.add(grp);
          node = { grp, group: grp, inst, key, flyH, gid: s.gid };
          this.guardianNodes.set(s.idx, node);
        }
        node.group.position.set(s.x, 0, s.y);
        if (node.inst) {
          const cycle = (t + s.idx * 1.4) % 12;
          const resting = cycle > 9.4;
          if (node.inst.procSlime) {
            node.inst.group.position.y = 0.24 + (resting ? 0 : Math.abs(Math.sin(t * 4 + s.idx)) * 0.14);
          } else if (node.inst.mixer) {
            M3.playClip(node.inst, node.flyH > 0 ? "fly" : (resting ? "idle" : "walk"), resting ? 0.6 : 0.9);
            node.inst.mixer.update(dt);
            if (!resting) node.inst.group.rotation.y = Math.sin(t * 0.8 + s.idx) * 0.9;
          } else {
            node.inst.group.rotation.y = t * 1.1;
          }
        }
      });
      for (const [idx, node] of this.guardianNodes.entries()) {
        if (!seen.has(idx)) { this.dynGroup.remove(node.group); this.guardianNodes.delete(idx); }
      }
    }

    syncProjectilesCoinsFx(t) {
      const T = M3.getT();
      if (!T) return;
      const { THREE } = T;

      // Projectiles
      const seenP = new Set();
      this.sim.projectiles.forEach((pr) => {
        seenP.add(pr);
        let mesh = this.projNodes.get(pr);
        if (!mesh) {
          const col = pr.kind === "fire" ? 0xff7828 : (pr.kind === "arcane" ? 0x38bdf8 : (pr.kind === "cannon" ? 0x222938 : 0xfef3c7));
          mesh = new THREE.Mesh(
            pr.kind === "arrow" ? new THREE.BoxGeometry(0.06, 0.06, 0.34) : new THREE.SphereGeometry(pr.kind === "cannon" ? 0.14 : 0.16, 8, 8),
            new THREE.MeshBasicMaterial({ color: col })
          );
          this.fxGroup.add(mesh);
          this.projNodes.set(pr, mesh);
        }
        const p = Math.min(1, pr.t / pr.dur);
        const arcY = Math.sin(p * Math.PI) * pr.arc * 1.45;
        mesh.position.set(pr.x, 0.55 + arcY, pr.y);
        if (pr.kind === "arrow") mesh.rotation.y = Math.atan2(pr.tx - pr.sx, pr.ty - pr.sy);
      });
      for (const [pr, m] of this.projNodes.entries()) {
        if (!seenP.has(pr)) { this.fxGroup.remove(m); this.projNodes.delete(pr); }
      }

      // Coins
      const seenC = new Set();
      this.sim.coins.forEach((c) => {
        seenC.add(c);
        let mesh = this.coinNodes.get(c);
        if (!mesh) {
          const cm = M3.instantiate("env/coin.glb", { size: 0.32, fitAxis: "max" });
          mesh = cm ? cm.group : new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 }));
          this.fxGroup.add(mesh);
          this.coinNodes.set(c, mesh);
        }
        mesh.position.set(c.x, 0.28 + (c.z || 0) * 0.7 + Math.sin(t * 5 + c.age * 3) * 0.06, c.y);
        mesh.rotation.y = t * 4 + c.age * 3;
      });
      for (const [c, m] of this.coinNodes.entries()) {
        if (!seenC.has(c)) { this.fxGroup.remove(m); this.coinNodes.delete(c); }
      }

      // Particles (pooled!)
      for (let i = 0; i < this.particlePool.length; i++) {
        const pm = this.particlePool[i];
        const pt = this.sim.particles[i];
        if (!pt) { pm.visible = false; continue; }
        pm.visible = true;
        const maxL = Math.max(0.01, pt.maxLife || 0.6);
        const age = Math.max(0, maxL - (pt.life || 0));
        const lifePct = Math.max(0.05, 1 - age / maxL);
        pm.position.set(pt.x, 0.38 + (pt.z || 0) * 0.85 + age * 0.35, pt.y);
        pm.scale.setScalar(lifePct * (pt.size || 0.14) * 7.5);
        pm.material.color.set(pt.color || "#ffe066");
        pm.material.opacity = lifePct;
      }

      // Boss ground telegraph shockwave rings!
      const needT = this.sim.telegraphs.length;
      while (this.telegraphMeshes.length < needT) {
        const rm = new THREE.Mesh(
          new THREE.RingGeometry(0.84, 1.0, 32),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
        );
        rm.rotation.x = -Math.PI / 2;
        rm.position.y = 0.05;
        this.fxGroup.add(rm);
        this.telegraphMeshes.push(rm);
      }
      this.telegraphMeshes.forEach((rm, i) => {
        const tg = this.sim.telegraphs[i];
        if (!tg) { rm.visible = false; return; }
        rm.visible = true;
        const p = Math.min(1, tg.t / Math.max(0.01, tg.dur));
        rm.position.set(tg.x, 0.06, tg.y);
        rm.scale.setScalar(Math.max(0.2, tg.r * p));
        rm.material.color.set(tg.color || "#f43f5e");
        rm.material.opacity = 0.55 + Math.sin(t * 18) * 0.35;
      });
    }

    // Crisp 2D HUD projection overlay (HP bars, hero/boss badges, floating dmg/gold, build grid, organic raid deploy rim!)
    renderOverlay(t) {
      const ctx = this.octx;
      if (!ctx || !this.overlay) return;
      ctx.save();
      ctx.setTransform(this.dpr || 1, 0, 0, this.dpr || 1, 0, 0);
      ctx.clearRect(0, 0, this.viewW, this.viewH);

      const s = this.sim;

      // 1. Build/Move placement tile preview + attack radius circle
      if ((this.placingType || this.movingBuilding) && this.hoverTile) {
        const { gx, gy } = this.hoverTile;
        const moving = this.movingBuilding;
        const valid = moving ? (s.canBuildAt(gx, gy) || (gx === moving.gx && gy === moving.gy)) : s.canBuildAt(gx, gy);
        const type = moving ? moving.type : this.placingType;
        const d = M.BUILDINGS[type];
        const range = d && d.range ? d.range[0] : (d && d.guardRadius ? d.guardRadius[0] : 0);
        if (range > 0) {
          ctx.strokeStyle = valid ? "rgba(126,242,255,0.85)" : "rgba(244,63,94,0.85)";
          ctx.fillStyle = valid ? "rgba(56,189,248,0.14)" : "rgba(244,63,94,0.12)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i <= 36; i++) {
            const a = (i / 36) * Math.PI * 2;
            const pt = this.gridToScreen(gx + 0.5 + Math.cos(a) * range, gy + 0.5 + Math.sin(a) * range, 0.04);
            if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
          }
          ctx.fill(); ctx.stroke();
        }
        // Projected square placement footprint
        const c0 = this.gridToScreen(gx, gy, 0.05);
        const c1 = this.gridToScreen(gx + 1, gy, 0.05);
        const c2 = this.gridToScreen(gx + 1, gy + 1, 0.05);
        const c3 = this.gridToScreen(gx, gy + 1, 0.05);
        ctx.fillStyle = valid ? "rgba(74,222,128,0.34)" : "rgba(244,63,94,0.38)";
        ctx.strokeStyle = valid ? "#86efac" : "#fda4af";
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(c0.x, c0.y); ctx.lineTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }

      // 2. Selected building highlight ring + guard/attack range
      if (this.selectedTile) {
        const b = s.buildings.find((x) => x.hp > 0 && x.gx === this.selectedTile.gx && x.gy === this.selectedTile.gy);
        if (b) {
          const d = M.BUILDINGS[b.type];
          const r = d && d.range ? d.range[Math.min(b.lv - 1, d.range.length - 1)] : (d && d.guardRadius ? d.guardRadius[Math.min(b.lv - 1, d.guardRadius.length - 1)] : 0);
          if (r > 0) {
            ctx.strokeStyle = b.type === "hero_tile" ? "rgba(250,204,21,0.85)" : "rgba(126,242,255,0.75)";
            ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
            ctx.beginPath();
            for (let i = 0; i <= 36; i++) {
              const a = (i / 36) * Math.PI * 2;
              const pt = this.gridToScreen(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, 0.05);
              if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
            }
            ctx.stroke(); ctx.setLineDash([]);
          }
        }
      }

      // 3. Raid cyan deploy rim
      if (s.mode === "raid" && (s.phase === "raid_prep" || s.phase === "raid_active")) {
        ctx.strokeStyle = `rgba(56,225,255,${0.55 + Math.sin(t * 5) * 0.25})`;
        ctx.setLineDash([8, 6]); ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          const rx = (s.cols - 2.3) * 0.5, ry = (s.rows - 2.0) * 0.5;
          const pt = this.gridToScreen(s.cols / 2 + Math.cos(a) * rx, s.rows / 2 + Math.sin(a) * ry, 0.05);
          if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke(); ctx.setLineDash([]);
      }

      // 3b. Combat FX Arcs (Tempest lightning bolts, Glacier frost rings, Healing pulses, Meteor blast rings!)
      s.fxArcs.forEach((fx) => {
        const a = Math.max(0, fx.life / Math.max(0.01, fx.maxLife || 0.4));
        ctx.save();
        ctx.globalAlpha = a;
        if (fx.kind === "bolt") {
          const p1 = this.gridToScreen(fx.x1, fx.y1, 1.05);
          const p2 = this.gridToScreen(fx.x2, fx.y2, 0.72);
          ctx.strokeStyle = fx.color || "#7dd3fc";
          ctx.lineWidth = 4;
          ctx.shadowColor = fx.color || "#38bdf8";
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          const mx = (p1.x + p2.x) * 0.5 + (Math.sin(t * 90 + fx.x1) * 14);
          const my = (p1.y + p2.y) * 0.5 - 10;
          ctx.lineTo(mx, my);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else if (fx.kind === "ring") {
          const rad = (fx.r || 1.5) * (1.15 - a * 0.55);
          ctx.strokeStyle = fx.color || "#38bdf8";
          ctx.fillStyle = fx.color || "#38bdf8";
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          for (let i = 0; i <= 28; i++) {
            const ang = (i / 28) * Math.PI * 2;
            const pt = this.gridToScreen(fx.x + Math.cos(ang) * rad, fx.y + Math.sin(ang) * rad, 0.08);
            if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
          }
          ctx.closePath();
          ctx.globalAlpha = a * 0.16;
          ctx.fill();
          ctx.globalAlpha = a * 0.92;
          ctx.stroke();
        }
        ctx.restore();
      });

      // 4. Boss telegraph warnings ("⚠ DODGE!")
      s.telegraphs.forEach((tg) => {
        const pt = this.gridToScreen(tg.x, tg.y, 0.35);
        ctx.font = '800 11px "Space Grotesk", sans-serif';
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(15,23,42,0.82)";
        rr(ctx, pt.x - 36, pt.y - 12, 72, 18, 5); ctx.fill();
        ctx.fillStyle = "#fde047";
        ctx.fillText("⚠ DODGE!", pt.x, pt.y + 1);
      });

      // 5. Building HP bars (when damaged)
      s.buildings.forEach((b) => {
        if (b.hp <= 0 || b.type === "hero_tile" || b.hp >= b.maxHp) return;
        const pt = this.gridToScreen(b.x, b.y, b.type === "keep" ? 2.1 : 1.55);
        const w = b.type === "keep" ? 56 : 36;
        ctx.fillStyle = "rgba(12,18,28,0.8)"; rr(ctx, pt.x - w / 2, pt.y, w, 5, 3); ctx.fill();
        ctx.fillStyle = b.team === "enemy" ? "#fb7185" : "#4fe38c";
        rr(ctx, pt.x - w / 2 + 1, pt.y + 1, Math.max(0, (w - 2) * (b.hp / b.maxHp)), 3, 2); ctx.fill();
      });

      // 6. Unit HP bars + Hero tags + Boss EXPOSED label
      s.units.forEach((u) => {
        if (u.hp <= 0) return;
        if (u.hp >= u.maxHp && u.type !== "hero" && !u.isBoss && !u.isElite) return;
        const topH = u.isBoss ? 2.25 : (u.type === "hero" ? 1.48 : (u.flying ? 1.65 : 1.18));
        const pt = this.gridToScreen(u.x, u.y, topH);
        const w = u.isBoss ? 68 : (u.type === "hero" ? 44 : 30);
        ctx.fillStyle = "rgba(12,18,28,0.84)"; rr(ctx, pt.x - w / 2, pt.y, w, 5, 3); ctx.fill();
        ctx.fillStyle = u.team === "enemy" ? (u.isElite ? "#facc15" : "#ff5268") : (u.type === "hero" ? "#ffe05c" : "#4fe38c");
        rr(ctx, pt.x - w / 2 + 1, pt.y + 1, Math.max(0, (w - 2) * (u.hp / u.maxHp)), 3, 2); ctx.fill();
        if (u.isBoss && (u.exposedTimer || 0) > 0) {
          ctx.font = '800 10px "Space Grotesk", sans-serif';
          ctx.fillStyle = "#fde047"; ctx.textAlign = "center";
          ctx.fillText("EXPOSED! +45%", pt.x, pt.y - 5);
        }
      });

      // 7. Floating damage, gold & status popups
      s.floats.forEach((f) => {
        const maxL = Math.max(0.01, f.maxLife || 0.9);
        const age = Math.max(0, maxL - (f.life || 0));
        const pt = this.gridToScreen(f.x, f.y, 1.35 + age * 0.95);
        const alpha = Math.max(0, Math.min(1, (f.life / maxL) * 1.4));
        ctx.globalAlpha = alpha;
        ctx.font = `800 ${Math.round(13 * (f.scale || 1))}px "Space Grotesk", sans-serif`;
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(12,18,28,0.88)"; ctx.lineWidth = 3;
        ctx.strokeText(f.text, pt.x, pt.y);
        ctx.fillStyle = f.color || "#ffffff";
        ctx.fillText(f.text, pt.x, pt.y);
      });
      ctx.globalAlpha = 1;

      ctx.restore();
    }

    render() {
      if (this.fallback) { this.fallback.render(); return; }
      if (!this.ok) return;

      // Guarantee zero aspect-ratio distortion even if resize event fired early or was skipped!
      const rootEl = this.canvas.parentElement;
      const liveW = Math.max(1, Math.round((rootEl && rootEl.clientWidth) || window.innerWidth));
      const liveH = Math.max(1, Math.round((rootEl && rootEl.clientHeight) || window.innerHeight));
      if (liveW !== this.viewW || liveH !== this.viewH) {
        this.resize(false);
      }

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.dt = dt;
      this.clockT += dt;
      const t = this.clockT;

      // Biome switch / immersive toggle / terrain rebuild
      const biome = this.currentBiome();
      const tk = `${this.sim.immersive ? `IMP_${this.sim.cols}x${this.sim.rows}` : "NORM"}_${this.sim.mode}_${this.sim.raidBase ? this.sim.raidBase.id : "home"}_${biome}`;
      if (this.terrainKey !== tk) this.rebuildTerrain(biome);
      this.syncEnvProps(t);

      // Gentle sunlit ocean vertex shimmer (Normal Mode only)
      if (this.waterMesh.visible) {
        const wp = this.waterMesh.geometry.attributes.position;
        for (let i = 0; i < wp.count; i++) {
          const wx = wp.getX(i), wz = wp.getZ(i);
          wp.setY(i, Math.sin(wx * 0.35 + t * 1.6) * 0.06 + Math.cos(wz * 0.32 + t * 1.3) * 0.05);
        }
        wp.needsUpdate = true;
      }

      // Ambient sailing ship on safe open-water elliptical orbit outside island reef & trees!
      if (this.shipNode) {
        const cx = this.sim.cols / 2, cz = this.sim.rows / 2;
        const ang = t * 0.14 + 2.3;
        const rx = 9.4, rz = 6.2;
        const sx = cx + Math.cos(ang) * rx;
        const sz = cz + Math.sin(ang) * rz;
        const tx = -Math.sin(ang) * rx;
        const tz = Math.cos(ang) * rz;
        this.shipNode.position.set(sx, -0.22 + Math.sin(t * 2.1) * 0.06, sz);
        this.shipNode.rotation.y = Math.atan2(tx, tz);
        this.shipNode.rotation.z = Math.sin(t * 1.7) * 0.035;
      }
      if (this.fishingNode) {
        this.fishingNode.position.y = -0.24 + Math.sin(t * 2.4 + 1) * 0.04;
        this.fishingNode.rotation.z = Math.sin(t * 1.8) * 0.04;
      }
      if (this.windmillSails) {
        this.windmillSails.rotation.y = 0.4 + Math.sin(t * 0.25) * 0.02;
      }

      // Day/night subtle sunlight warmth modulation (always stays readable!)
      const dayPhase = this.sim.dayTime || 0.14;
      const sunElev = 0.55 + Math.sin(dayPhase * Math.PI * 2) * 0.35;
      this.sun.intensity = 1.65 + Math.max(0, sunElev) * 0.55;
      this.hemi.intensity = 0.85 + Math.max(0, sunElev) * 0.25;

      // Camera shake trauma from meteors / boss slams
      const shAmt = (this.sim.shake || 0) * 0.14;
      if (shAmt > 0.004) {
        this.camera.position.x += (Math.random() - 0.5) * shAmt;
        this.camera.position.y += (Math.random() - 0.5) * shAmt * 0.6;
      }

      this.syncBuildings(t);
      this.syncUnits(t, dt);
      this.syncVillagers(dt);
      this.syncGuardians(t, dt);
      this.syncProjectilesCoinsFx(t);

      this.renderer.render(this.scene, this.camera);
      this.renderOverlay(t);
    }
  }

  // Save 2D Renderer reference cleanly as fallback and expose Renderer3D as CV_RENDER!
  root.CV_RENDER_2D = root.CV_RENDER;
  root.CV_RENDER = Renderer3D;
})(window);
