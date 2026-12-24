/* MindIsles v6 — Three.js 3D Floating Beehive World, Animated 3D Characters,
 * Rising 3D Buildings, 3D Fog Clouds, Energy Bolts, Shield Domes, Particle Fountains & Camera Trauma.
 */
import * as THREE from "./vendor/three.module.min.js";

const SQRT3 = Math.sqrt(3);
const HEX_R = 1.18;

const BIOME_COLORS = {
  capital:       { top: 0xb67b1f, side: 0x5c3c0e, emissive: 0x452b04, h: 0.72 },
  plateau:       { top: 0x2f4d70, side: 0x1a2c44, emissive: 0x091322, h: 0.42 },
  science_ridge: { top: 0x1c6282, side: 0x0e3448, emissive: 0x092435, h: 0.88 },
  forge_basin:   { top: 0x7a4822, side: 0x3b2210, emissive: 0x2b1204, h: 0.28 },
  conduit:       { top: 0x3a4385, side: 0x1e224b, emissive: 0x151842, h: 0.50 },
  crystal_wild:  { top: 0x1f5f58, side: 0x103330, emissive: 0x072320, h: 0.56 },
  boss_spire:    { top: 0x802138, side: 0x3b0d19, emissive: 0x3a0714, h: 0.96 }
};

const ROLE_COLORS = {
  Mathematician:     { coat: 0x1e355c, trim: 0xffc042, orb: 0xffd152 },
  ChemicalEngineer:  { coat: 0xe6f6ff, trim: 0x38e1ff, orb: 0x38e1ff },
  AerospaceRobotics: { coat: 0xf0f8ff, trim: 0x5ecfff, orb: 0x76e4ff },
  Developer:         { coat: 0x262f59, trim: 0x7f9bff, orb: 0x7f9bff },
  Debugger:          { coat: 0x323b4d, trim: 0xffbd42, orb: 0xffc74d },
  Physicist:         { coat: 0x3a2a6b, trim: 0xc29eff, orb: 0xc29eff },
  CExpert:           { coat: 0x244966, trim: 0x5ec8ff, orb: 0x6cd3ff },
  JavaExpert:        { coat: 0x5b3722, trim: 0xff9b4a, orb: 0xffa657 }
};

const ENEMY_COLORS = {
  phys:          { coat: 0x4b1c2a, trim: 0xff5268, orb: 0xff5268 },
  coder:         { coat: 0x3a1d54, trim: 0xb96dff, orb: 0xb96dff },
  tech:          { coat: 0x5c222d, trim: 0xff6b7a, orb: 0xff6b7a },
  boss_crimson:  { coat: 0x2a141d, trim: 0xff3b58, orb: 0xff445d, boss: true },
  boss_obsidian: { coat: 0x1e1438, trim: 0xb16dff, orb: 0xc280ff, boss: true }
};

function axialToXZ(q, r) {
  return {
    x: HEX_R * SQRT3 * (q + r / 2),
    z: HEX_R * 1.5 * r
  };
}

function build3DCharacter(spec, scale = 1, isBoss = false) {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: spec.coat, roughness: 0.45, metalness: 0.25 });
  const trimMat = new THREE.MeshStandardMaterial({ color: spec.trim, emissive: spec.trim, emissiveIntensity: isBoss ? 0.85 : 0.45, roughness: 0.25, metalness: 0.6 });
  const skinMat = new THREE.MeshStandardMaterial({ color: isBoss ? 0x1b0f18 : 0xf2ccb0, roughness: 0.65, metalness: 0.05 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.6, metalness: 0.3 });

  // Pedestal base ring
  const ringGeo = new THREE.TorusGeometry(isBoss ? 0.66 : 0.40, 0.045, 10, 28);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: spec.trim, transparent: true, opacity: 0.88 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);

  const body = new THREE.Group();
  g.add(body);

  const s = isBoss ? 1.55 : 1.0;

  // Boots / Legs
  const legGeo = new THREE.CylinderGeometry(0.08 * s, 0.095 * s, 0.46 * s, 10);
  const lLeg = new THREE.Mesh(legGeo, darkMat); lLeg.position.set(-0.12 * s, 0.25 * s, 0);
  const rLeg = new THREE.Mesh(legGeo, darkMat); rLeg.position.set(0.12 * s, 0.25 * s, 0);
  body.add(lLeg, rLeg);

  // Tapered scholar coat / armor torso
  const torsoGeo = new THREE.CylinderGeometry(0.24 * s, 0.30 * s, 0.64 * s, isBoss ? 6 : 12);
  const torso = new THREE.Mesh(torsoGeo, coatMat);
  torso.position.y = 0.72 * s;
  torso.castShadow = true;
  body.add(torso);

  // Glowing chest emblem
  const coreGeo = isBoss ? new THREE.OctahedronGeometry(0.14 * s, 0) : new THREE.BoxGeometry(0.14 * s, 0.14 * s, 0.06 * s);
  const core = new THREE.Mesh(coreGeo, trimMat);
  core.position.set(0, 0.78 * s, 0.22 * s);
  body.add(core);

  // Shoulder pads / wing fins for Aero or Boss
  const padGeo = new THREE.BoxGeometry(0.22 * s, 0.14 * s, 0.22 * s);
  const lPad = new THREE.Mesh(padGeo, trimMat); lPad.position.set(-0.32 * s, 0.96 * s, 0); lPad.rotation.z = 0.28;
  const rPad = new THREE.Mesh(padGeo, trimMat); rPad.position.set(0.32 * s, 0.96 * s, 0);  rPad.rotation.z = -0.28;
  body.add(lPad, rPad);

  // Arms
  const armGeo = new THREE.CylinderGeometry(0.065 * s, 0.055 * s, 0.44 * s, 8);
  const lArm = new THREE.Mesh(armGeo, coatMat); lArm.position.set(-0.32 * s, 0.70 * s, 0.08 * s); lArm.rotation.x = -0.25;
  const rArm = new THREE.Mesh(armGeo, coatMat); rArm.position.set(0.32 * s, 0.70 * s, 0.18 * s); rArm.rotation.x = -0.65;
  body.add(lArm, rArm);

  // Head
  const headGeo = isBoss ? new THREE.OctahedronGeometry(0.24 * s, 1) : new THREE.SphereGeometry(0.21 * s, 16, 14);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 1.24 * s;
  body.add(head);

  // Visor / Glasses glow
  const visorGeo = new THREE.BoxGeometry(0.30 * s, 0.09 * s, 0.12 * s);
  const visor = new THREE.Mesh(visorGeo, trimMat);
  visor.position.set(0, 1.26 * s, 0.16 * s);
  body.add(visor);

  // Boss Crown Horns OR Hero Halo
  if (isBoss) {
    const hornGeo = new THREE.ConeGeometry(0.08 * s, 0.34 * s, 6);
    const lh = new THREE.Mesh(hornGeo, trimMat); lh.position.set(-0.18 * s, 1.52 * s, 0); lh.rotation.z = 0.32;
    const rh = new THREE.Mesh(hornGeo, trimMat); rh.position.set(0.18 * s, 1.52 * s, 0);  rh.rotation.z = -0.32;
    body.add(lh, rh);
    // Built-in pulsing Boss Shield Dome
    const domeGeo = new THREE.IcosahedronGeometry(1.18, 1);
    const dome = new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ color: spec.trim, wireframe: true, transparent: true, opacity: 0.24 }));
    dome.position.y = 0.95;
    dome.name = "shieldDome";
    g.add(dome);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.22 * s, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), darkMat);
    hair.position.set(0, 1.27 * s, -0.02 * s);
    body.add(hair);
  }

  // Orbiting Role Hologram Orb
  const orb = new THREE.Mesh(
    isBoss ? new THREE.IcosahedronGeometry(0.22, 0) : new THREE.OctahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({ color: spec.orb, wireframe: !isBoss })
  );
  orb.position.set(0.46 * s, 1.04 * s, 0.28 * s);
  body.add(orb);

  // Shield Bubble (activated via AEGIS Tactic Card!)
  const aegis = new THREE.Mesh(
    new THREE.IcosahedronGeometry(isBoss ? 1.35 : 0.78, 1),
    new THREE.MeshBasicMaterial({ color: 0x38e1ff, wireframe: true, transparent: true, opacity: 0.0 })
  );
  aegis.position.y = isBoss ? 1.0 : 0.78;
  aegis.name = "aegisDome";
  g.add(aegis);

  g.scale.setScalar(scale);
  g.userData = { body, orb, ring, aegis, core, phase: Math.random() * Math.PI * 2, isBoss, baseScale: scale };
  return g;
}

class MindIsles3D {
  constructor(canvas, onTileTap) {
    this.canvas = canvas;
    this.onTileTap = onTileTap;
    this.tileMeshes = {};    // key -> Mesh
    this.tileGroups = {};    // key -> Group
    this.unitMeshes = {};    // unitId -> Group
    this.unitAnim = {};      // unitId -> { from, to, t }
    this.bossMeshes = {};    // pathId -> Group
    this.fogGroups = {};     // key -> Group
    this.impMeshes = {};     // key -> Group
    this.ruinMeshes = {};    // key -> Group
    this.reachRings = [];
    this.projectiles = [];
    this.particles = [];
    this.rings = [];
    this.trauma = 0;
    this.hitstop = 0;
    this.battleMode = false;
    this.battleCamTarget = new THREE.Vector3(0, 0.8, 0);

    // Target camera (orbit-free damped pan + zoom, or zoomed duel angle)
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.camZoom = 12.2;
    this.desiredTarget = new THREE.Vector3(0, 0, 0);
    this.desiredZoom = 12.2;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06101e);
    this.scene.fog = new THREE.FogExp2(0x071324, 0.032);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 120);
    this.camera.position.set(0, 12.5, 11.5);

    // Rich 3-point warm/cool lighting
    const amb = new THREE.HemisphereLight(0x7fcfff, 0x162238, 1.05);
    this.scene.add(amb);
    const key = new THREE.DirectionalLight(0xffe6b0, 1.65);
    key.position.set(10, 18, 10);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x38d8ff, 0.95);
    rim.position.set(-12, 8, -10);
    this.scene.add(rim);

    // Floating background star spores
    const sporeGeo = new THREE.BufferGeometry();
    const sporePos = [];
    for (let i = 0; i < 240; i++) {
      sporePos.push((Math.random() - 0.5) * 32, Math.random() * 8 - 1, (Math.random() - 0.5) * 32);
    }
    sporeGeo.setAttribute("position", new THREE.Float32BufferAttribute(sporePos, 3));
    this.spores = new THREE.Points(sporeGeo, new THREE.PointsMaterial({ color: 0xffdc8a, size: 0.14, transparent: true, opacity: 0.72 }));
    this.scene.add(this.spores);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);
    this.duelGroup = new THREE.Group();
    this.duelGroup.visible = false;
    this.scene.add(this.duelGroup);

    // Duel platform
    const duelFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 6.2, 0.65, 6),
      new THREE.MeshStandardMaterial({ color: 0x1c314e, roughness: 0.35, metalness: 0.45, emissive: 0x0a172a })
    );
    duelFloor.position.y = -0.35;
    duelFloor.rotation.y = Math.PI / 6;
    this.duelGroup.add(duelFloor);
    const duelRingL = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 6), new THREE.MeshBasicMaterial({ color: 0xffb52e, side: THREE.DoubleSide }));
    duelRingL.rotation.x = -Math.PI / 2; duelRingL.position.set(-2.3, 0.01, 0);
    const duelRingR = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 6), new THREE.MeshBasicMaterial({ color: 0xff4f68, side: THREE.DoubleSide }));
    duelRingR.rotation.x = -Math.PI / 2; duelRingR.position.set(2.3, 0.01, 0);
    this.duelGroup.add(duelRingL, duelRingR);

    this.duelAllies = {};
    this.duelEnemies = {};

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.bindInput();
    this.resize();
    window.addEventListener("resize", () => this.resize());

    this.clock = new THREE.Clock();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  bindInput() {
    let down = false, moved = false, sx = 0, sy = 0;
    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.battleMode) return;
      down = true; moved = false; sx = e.clientX; sy = e.clientY;
    });
    window.addEventListener("pointermove", (e) => {
      if (!down || this.battleMode) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.hypot(dx, dy) > 6) moved = true;
      if (moved) {
        const panScale = 0.016 * (this.camZoom / 10);
        this.desiredTarget.x -= dx * panScale;
        this.desiredTarget.z -= dy * panScale;
        this.desiredTarget.x = Math.max(-10, Math.min(10, this.desiredTarget.x));
        this.desiredTarget.z = Math.max(-9, Math.min(9, this.desiredTarget.z));
        sx = e.clientX; sy = e.clientY;
      }
    });
    window.addEventListener("pointerup", (e) => {
      if (!down) return;
      down = false;
      if (moved || this.battleMode) return;
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(Object.values(this.tileMeshes), false);
      if (hits.length > 0 && this.onTileTap) {
        const ud = hits[0].object.userData;
        if (ud && typeof ud.q === "number") this.onTileTap(ud.q, ud.r);
      }
    });
    this.canvas.addEventListener("wheel", (e) => {
      if (this.battleMode) return;
      e.preventDefault();
      this.desiredZoom = Math.max(6.2, Math.min(20, this.desiredZoom + (e.deltaY > 0 ? 1.2 : -1.2)));
    }, { passive: false });
  }

  zoom(delta) {
    this.desiredZoom = Math.max(6.2, Math.min(20, this.desiredZoom + delta));
  }
  centerOn(q, r) {
    const p = axialToXZ(q, r);
    this.desiredTarget.set(p.x, 0, p.z);
  }

  syncWorld(state, vis, reachSet) {
    // Build/update extruded 3D hex columns
    Object.values(state.tiles).forEach((t) => {
      const b = BIOME_COLORS[t.terrain] || BIOME_COLORS.plateau;
      const p = axialToXZ(t.q, t.r);
      let g = this.tileGroups[t.key];
      if (!g) {
        g = new THREE.Group();
        g.position.set(p.x, 0, p.z);
        const geo = new THREE.CylinderGeometry(HEX_R * 0.94, HEX_R * 0.98, b.h, 6);
        const mat = new THREE.MeshStandardMaterial({ color: b.top, emissive: b.emissive, roughness: 0.55, metalness: 0.25 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = b.h / 2 - 0.35;
        mesh.userData = { q: t.q, r: t.r, key: t.key };
        g.add(mesh);

        // Glowing rim border
        const rimGeo = new THREE.RingGeometry(HEX_R * 0.86, HEX_R * 0.95, 6);
        const rimMat = new THREE.MeshBasicMaterial({ color: 0x4e6d92, side: THREE.DoubleSide, transparent: true, opacity: 0.8 });
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.rotation.x = -Math.PI / 2;
        rim.rotation.z = Math.PI / 6;
        rim.position.y = b.h - 0.34;
        rim.name = "rim";
        g.add(rim);

        // Capital spinning golden crystal spire!
        if (t.isCapital) {
          const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: 0xffdc75, emissive: 0xffa822, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.6 }));
          spire.scale.y = 1.65;
          spire.position.set(0, b.h + 0.55, 0);
          spire.name = "capitalSpire";
          g.add(spire);
        }

        // Boss citadel pillars
        if (t.isBoss) {
          const citadel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.52, 1.35, 6), new THREE.MeshStandardMaterial({ color: 0x2e0f1c, emissive: t.pathId === "path1" ? 0x6b1025 : 0x3a146b, roughness: 0.3, metalness: 0.65 }));
          citadel.position.set(0, b.h + 0.30, -0.35);
          g.add(citadel);
        }

        // Path level glowing stone marker
        if (t.pathId && t.pathLv && !t.isBoss) {
          const pDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 6), new THREE.MeshStandardMaterial({ color: 0x38e1ff, emissive: 0x168bb5, emissiveIntensity: 0.6 }));
          pDisk.position.set(0.42, b.h - 0.28, -0.36);
          pDisk.name = "pathMarker";
          g.add(pDisk);
        }

        // Fog cloud puff group
        const fg = new THREE.Group();
        for (let i = 0; i < 3; i++) {
          const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + i * 0.12, 1), new THREE.MeshStandardMaterial({ color: 0x102033, roughness: 0.95, transparent: true, opacity: 0.92 }));
          puff.position.set((i - 1) * 0.32, b.h + 0.22 + (i % 2) * 0.15, (i === 1 ? 0.25 : -0.15));
          fg.add(puff);
        }
        g.add(fg);
        this.fogGroups[t.key] = fg;

        this.tileMeshes[t.key] = mesh;
        this.tileGroups[t.key] = g;
        this.worldGroup.add(g);
      }

      const isVis = !!vis[t.key];
      const isExp = !!state.explored[t.key];
      const rim = g.getObjectByName("rim");
      const mesh = this.tileMeshes[t.key];
      const fg = this.fogGroups[t.key];

      if (!isVis && !isExp) {
        fg.visible = true;
        mesh.material.color.setHex(0x0b1626);
        rim.material.color.setHex(0x1e334f);
        rim.material.opacity = 0.25;
      } else {
        fg.visible = false;
        mesh.material.color.setHex(b.top);
        mesh.material.emissiveIntensity = isVis ? 1.0 : 0.35;
        let rc = 0x4a6d93;
        if (t.owner === "player") rc = 0xffb52e;
        else if (t.owner === "crimson") rc = 0xff4f68;
        else if (t.owner === "obsidian") rc = 0xb16dff;
        if (state.selectedKey === t.key) rc = 0xffffff;
        else if (reachSet.has(t.key)) rc = 0x38e1ff;
        rim.material.color.setHex(rc);
        rim.material.opacity = (state.selectedKey === t.key || reachSet.has(t.key)) ? 1.0 : (isVis ? 0.85 : 0.42);
      }

      const pm = g.getObjectByName("pathMarker");
      if (pm && t.pathId) {
        const done = (state.pathCleared[t.pathId] || 0) >= t.pathLv;
        pm.material.color.setHex(done ? 0xffcb45 : 0x38e1ff);
        pm.material.emissive.setHex(done ? 0xd98000 : 0x168bb5);
      }

      // Sync rising 3D Tile Improvements
      if (t.improvement && !this.impMeshes[t.key]) {
        const impG = new THREE.Group();
        const col = t.improvement === "star_foundry" ? 0xffb52e : (t.improvement === "barrier_pylon" ? 0x45e08b : 0x38e1ff);
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 0.95, 6), new THREE.MeshStandardMaterial({ color: 0x182b46, emissive: col, emissiveIntensity: 0.35 }));
        tower.position.set(-0.42, b.h + 0.12, -0.25);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), new THREE.MeshBasicMaterial({ color: col }));
        gem.position.set(-0.42, b.h + 0.82, -0.25);
        gem.name = "gem";
        impG.add(tower, gem);
        g.add(impG);
        this.impMeshes[t.key] = impG;
      }

      // Sync glowing 3D Ancient Knowledge Ruins
      if (t.ruin && (isVis || isExp)) {
        if (!this.ruinMeshes[t.key]) {
          const rg = new THREE.Group();
          const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
          oct.position.y = b.h + 0.42;
          const halo = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffb52e }));
          halo.rotation.x = Math.PI / 2; halo.position.y = b.h + 0.15;
          rg.add(oct, halo);
          g.add(rg);
          this.ruinMeshes[t.key] = rg;
        }
        this.ruinMeshes[t.key].visible = true;
      } else if (this.ruinMeshes[t.key]) {
        this.ruinMeshes[t.key].visible = false;
      }
    });

    // Sync Boss 3D Characters
    [window.WORLD_BLUEPRINT.boss1, window.WORLD_BLUEPRINT.boss2].forEach((bm) => {
      const k = `${bm.q},${bm.r}`;
      const t = state.tiles[k];
      let mesh = this.bossMeshes[bm.id];
      if (!mesh) {
        mesh = build3DCharacter(ENEMY_COLORS[bm.bossId] || ENEMY_COLORS.boss_crimson, 0.82, true);
        const p = axialToXZ(bm.q, bm.r);
        mesh.position.set(p.x, 0.62, p.z);
        mesh.rotation.y = -0.6;
        this.worldGroup.add(mesh);
        this.bossMeshes[bm.id] = mesh;
      }
      mesh.visible = !!t && t.owner !== "player" && (!!vis[k] || !!state.explored[k]);
    });

    // Sync Unit 3D Characters (with smooth parabolic hopping!)
    const aliveIds = new Set(state.units.map((u) => u.id));
    Object.keys(this.unitMeshes).forEach((id) => {
      if (!aliveIds.has(id)) {
        this.worldGroup.remove(this.unitMeshes[id]);
        delete this.unitMeshes[id];
      }
    });
    state.units.forEach((u) => {
      const t = state.tiles[`${u.q},${u.r}`];
      const topY = t ? (BIOME_COLORS[t.terrain] || BIOME_COLORS.plateau).h - 0.35 : 0.1;
      const p = axialToXZ(u.q, u.r);
      let m = this.unitMeshes[u.id];
      if (!m) {
        const spec = u.owner === "player" ? (ROLE_COLORS[u.role] || ROLE_COLORS.Mathematician) : (ENEMY_COLORS[u.enemyKey] || ENEMY_COLORS.tech);
        m = build3DCharacter(spec, u.owner === "player" && u.role === state.heroRole ? 0.72 : 0.60, false);
        m.position.set(p.x, topY, p.z);
        m.rotation.y = u.owner === "player" ? 0.75 : -0.75;
        this.worldGroup.add(m);
        this.unitMeshes[u.id] = m;
      } else {
        const dist = Math.hypot(m.position.x - p.x, m.position.z - p.z);
        if (dist > 0.15) {
          this.unitAnim[u.id] = { from: m.position.clone(), to: new THREE.Vector3(p.x, topY, p.z), t: 0 };
        }
      }
      m.visible = u.owner === "player" || !!vis[`${u.q},${u.r}`];
      const isSel = u.id === state.selectedUnitId;
      m.userData.ring.material.color.setHex(isSel ? 0xffffff : (u.owner === "player" ? (u.role === state.heroRole ? 0xffb52e : 0x38e1ff) : 0xff4f68));
    });
  }

  enterBattle(heroRole, allyRoles, enemyKeys, isBoss) {
    this.battleMode = true;
    this.worldGroup.visible = false;
    this.duelGroup.visible = true;
    this.duelGroup.children.filter((c) => c.userData && c.userData.isDuelChar).forEach((c) => this.duelGroup.remove(c));
    this.duelAllies = {};
    this.duelEnemies = {};

    const allies = [heroRole, ...allyRoles.filter((r) => r !== heroRole)].slice(0, 3);
    const lpos = [[-2.2, 0.2], [-3.2, -1.2], [-3.1, 1.3]];
    allies.forEach((roleId, i) => {
      const m = build3DCharacter(ROLE_COLORS[roleId] || ROLE_COLORS.Mathematician, i === 0 ? 1.05 : 0.85, false);
      m.position.set(lpos[i][0], 0, lpos[i][1]);
      m.rotation.y = Math.PI / 2 - 0.12;
      m.userData.isDuelChar = true;
      m.userData.homeX = lpos[i][0];
      this.duelGroup.add(m);
      this.duelAllies[roleId] = m;
    });

    if (isBoss) {
      const bm = build3DCharacter(ENEMY_COLORS[enemyKeys[0]] || ENEMY_COLORS.boss_crimson, 1.15, true);
      bm.position.set(2.35, 0, 0);
      bm.rotation.y = -Math.PI / 2 + 0.1;
      bm.userData.isDuelChar = true;
      bm.userData.homeX = 2.35;
      this.duelGroup.add(bm);
      this.duelEnemies[0] = bm;
    } else {
      const rpos = [[2.2, 0.2], [3.2, -1.2], [3.1, 1.3]];
      enemyKeys.slice(0, 3).forEach((ek, i) => {
        const em = build3DCharacter(ENEMY_COLORS[ek] || ENEMY_COLORS.tech, i === 0 ? 1.0 : 0.82, false);
        em.position.set(rpos[i][0], 0, rpos[i][1]);
        em.rotation.y = -Math.PI / 2 + 0.12;
        em.userData.isDuelChar = true;
        em.userData.homeX = rpos[i][0];
        this.duelGroup.add(em);
        this.duelEnemies[i] = em;
      });
    }
  }

  exitBattle() {
    this.battleMode = false;
    this.duelGroup.visible = false;
    this.worldGroup.visible = true;
  }

  setAegis(roleId, active) {
    const m = this.duelAllies[roleId] || Object.values(this.duelAllies)[0];
    if (m && m.userData.aegis) m.userData.aegis.material.opacity = active ? 0.52 : 0.0;
  }

  fireBolt(fromLeft, colorHex, crit = false) {
    const sx = fromLeft ? -1.8 : 1.9, ex = fromLeft ? 2.1 : -2.0;
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(crit ? 0.34 : 0.22, 1),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    mesh.position.set(sx, 1.05, 0.1);
    this.fxGroup.add(mesh);
    this.projectiles.push({ mesh, sx, ex, t: 0, color: colorHex, crit });
  }

  burst(x, y, z, colorHex, count = 24, power = 0.16) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xffffff : colorHex }));
      m.position.set(x, y, z);
      const v = new THREE.Vector3((Math.random() - 0.5) * power, Math.random() * power + 0.05, (Math.random() - 0.5) * power);
      this.fxGroup.add(m);
      this.particles.push({ mesh: m, v, life: 1.0 });
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.36, 6), new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 1 }));
    ring.position.set(x, y, z); ring.lookAt(this.camera.position);
    this.fxGroup.add(ring);
    this.rings.push({ mesh: ring, life: 1.0, spd: power * 0.65 });
    this.trauma = Math.min(1, this.trauma + (count > 26 ? 0.85 : 0.45));
    if (count > 26) this.hitstop = 0.065; // Crisp 65ms impact freeze-frame!
  }

  lunge(roleId, fromLeft) {
    const m = fromLeft ? this.duelAllies[roleId] : this.duelEnemies[0];
    if (!m) return;
    m.userData.lungeT = 1.0;
  }

  animate() {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.hitstop > 0) { this.hitstop -= dt; this.renderer.render(this.scene, this.camera); return; }
    const now = this.clock.elapsedTime;

    // Gentle floating spore drift
    this.spores.rotation.y += dt * 0.025;

    // Animate tile props
    Object.values(this.tileGroups).forEach((g) => {
      const sp = g.getObjectByName("capitalSpire");
      if (sp) { sp.rotation.y += dt * 1.1; sp.position.y = 1.25 + Math.sin(now * 2.1) * 0.1; }
    });
    Object.values(this.impMeshes).forEach((ig) => {
      const gem = ig.getObjectByName("gem");
      if (gem) { gem.rotation.y += dt * 1.8; }
    });
    Object.values(this.ruinMeshes).forEach((rg) => {
      if (rg.visible) rg.rotation.y += dt * 1.4;
    });

    // Parabolic hop movement animation for world units
    Object.keys(this.unitAnim).forEach((id) => {
      const a = this.unitAnim[id], m = this.unitMeshes[id];
      if (!m) { delete this.unitAnim[id]; return; }
      a.t += dt * 3.8;
      if (a.t >= 1) { m.position.copy(a.to); delete this.unitAnim[id]; }
      else {
        m.position.lerpVectors(a.from, a.to, a.t);
        m.position.y += Math.sin(a.t * Math.PI) * 0.72;
      }
    });

    // Character idle bobbing & orbiting holograms
    const tickChar = (m) => {
      const u = m.userData;
      if (!u || !u.body) return;
      u.body.position.y = Math.sin(now * 2.6 + u.phase) * 0.06;
      u.orb.rotation.y += dt * 2.2;
      u.orb.position.y = (u.isBoss ? 1.55 : 1.04) + Math.sin(now * 3.4 + u.phase) * 0.08;
      if (u.lungeT > 0) {
        u.lungeT = Math.max(0, u.lungeT - dt * 3.2);
        const dir = u.homeX < 0 ? 1 : -1;
        m.position.x = u.homeX + Math.sin(u.lungeT * Math.PI) * 1.15 * dir;
      }
      const dome = m.getObjectByName("shieldDome");
      if (dome) { dome.rotation.y += dt * 0.45; dome.rotation.x += dt * 0.2; }
    };
    Object.values(this.unitMeshes).forEach(tickChar);
    Object.values(this.bossMeshes).forEach(tickChar);
    Object.values(this.duelAllies).forEach(tickChar);
    Object.values(this.duelEnemies).forEach(tickChar);

    // 3D Energy Bolts
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += dt * 3.4;
      pr.mesh.position.x = pr.sx + (pr.ex - pr.sx) * Math.min(1, pr.t);
      pr.mesh.position.y = 1.05 + Math.sin(pr.t * Math.PI) * 0.35;
      pr.mesh.rotation.x += dt * 9; pr.mesh.rotation.y += dt * 9;
      if (pr.t >= 1) {
        this.burst(pr.ex, 1.05, 0.1, pr.color, pr.crit ? 38 : 22, pr.crit ? 0.24 : 0.16);
        this.fxGroup.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 3D Sparks
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt * 1.7;
      pt.mesh.position.add(pt.v);
      pt.v.y -= 0.008;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life));
      if (pt.life <= 0) { this.fxGroup.remove(pt.mesh); this.particles.splice(i, 1); }
    }

    // Shockwave Rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt * 2.1;
      r.mesh.scale.addScalar(r.spd);
      r.mesh.material.opacity = Math.max(0, r.life);
      if (r.life <= 0) { this.fxGroup.remove(r.mesh); this.rings.splice(i, 1); }
    }

    // Camera damping + impact trauma shake
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    const sh = this.trauma * this.trauma * 0.38;
    const sx = (Math.random() - 0.5) * sh, sy = (Math.random() - 0.5) * sh;

    if (this.battleMode) {
      const wanted = new THREE.Vector3(Math.sin(now * 0.4) * 0.45 + sx, 2.35 + sy, 7.6);
      this.camera.position.lerp(wanted, 0.09);
      this.camera.lookAt(0, 0.85, 0);
    } else {
      this.camTarget.lerp(this.desiredTarget, 0.12);
      this.camZoom += (this.desiredZoom - this.camZoom) * 0.12;
      this.camera.position.set(this.camTarget.x + sx, this.camZoom * 0.86 + sy, this.camTarget.z + this.camZoom * 0.78);
      this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z - 0.2);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.MindIsles3D = MindIsles3D;
