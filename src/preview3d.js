/* Crownvale — Shared Interactive 360° Rotatable 3D Showcase Viewer (Hero Hall & Guardian Sanctuary)
 * Reuses ONE WebGLRenderer across modals to prevent mobile WebGL context limits.
 */
(function (root) {
  "use strict";

  const M3 = root.CV_MODELS3D;
  let renderer = null;
  let scene = null;
  let camera = null;
  let controls = null;
  let holder = null;
  let curInst = null;
  let curState = "idle";
  let rafId = null;
  let lastT = performance.now();
  let mountEl = null;
  let curOptsKey = "";

  function ensureRenderer(T, canvas) {
    const { THREE, OrbitControls } = T;
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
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

      // Ornate floating stone pedestal stage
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
      // Move active canvas into new mount seamlessly without creating extra WebGL contexts
      canvas.replaceWith(renderer.domElement);
      const cv = renderer.domElement;
      cv.className = canvas.className;
      cv.style.cssText = canvas.style.cssText;
    }
  }

  function startLoop() {
    if (rafId) return;
    lastT = performance.now();
    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      if (!mountEl || !mountEl.isConnected || !document.body.contains(mountEl)) return;
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      if (controls) controls.update();
      if (curInst) {
        if (curInst.mixer) {
          M3.playClip(curInst, curState, 1.0);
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
    if (!containerEl || !M3) return;
    M3.waitThree().then((T) => {
      if (!T) return;
      mountEl = containerEl;
      let cv = renderer ? renderer.domElement : document.createElement("canvas");
      if (!cv.parentElement || cv.parentElement !== containerEl) {
        containerEl.innerHTML = "";
        cv.className = "preview3d-cv";
        cv.style.cssText = "width:100%;height:100%;display:block;touch-action:none;cursor:grab;";
        containerEl.appendChild(cv);
      }
      ensureRenderer(T, cv);
      const w = containerEl.clientWidth || 168;
      const h = containerEl.clientHeight || 168;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();

      const rec = M3.HERO_RECIPES[heroId] || M3.HERO_RECIPES.commander;
      const ring = scene.getObjectByName("pedRing");
      if (ring) ring.material.color.set(rec.aura || "#facc15");

      const key = `${heroId}_${opts.skinBody || ""}_${opts.weaponColor || ""}_${opts.weaponTier || 0}`;
      curOptsKey = key;
      curState = "idle";

      const mount = () => {
        if (curOptsKey !== key) return;
        while (holder.children.length > 0) holder.remove(holder.children[0]);
        const inst = M3.buildHeroInstance(heroId, {
          height: 1.52,
          skinBody: opts.skinBody || null,
          cape: opts.cape || null,
          weaponColor: opts.weaponColor || null,
          weaponTier: opts.weaponTier || 0,
          withBaseRing: false
        });
        if (!inst) return;
        holder.add(inst.group);
        curInst = inst;
        startLoop();
      };

      const needed = [rec.glb];
      if (rec.weapon) needed.push(rec.weapon);
      if (rec.offhand) needed.push(rec.offhand);
      Promise.all(needed.map((r) => M3.loadGLB(r))).then(mount);
    });
  }

  function setAnim(state) {
    curState = state || "idle";
    if (curInst && curInst.mixer) M3.playClip(curInst, curState, 1.0);
  }

  function stop() {
    mountEl = null;
  }

  root.CV_PREVIEW3D = { showHero, setAnim, stop };
})(window);
