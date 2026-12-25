/* Crownvale — CC0 3D Model Library, Auto-Normalization, Weapon Attachment & Animation Helpers
 * Uses Three.js r170 (window.CV_THREE) loaded via vendor/three-bridge.js.
 * Gracefully handles async streaming and WebGL fallback.
 */
(function (root) {
  "use strict";

  const BASE = "./assets/models/";
  const cache = new Map();     // url -> Promise<{ scene, animations }>
  const loaded = new Map();    // url -> { scene, animations, size, yMin }
  let gltfLoader = null;
  let readyPromise = null;
  let stats = { requested: 0, loaded: 0, failed: 0 };

  function getT() { return root.CV_THREE || null; }

  function waitThree() {
    if (getT()) return Promise.resolve(getT());
    if (!readyPromise) {
      readyPromise = new Promise((resolve) => {
        const done = () => resolve(getT());
        window.addEventListener("cv-three-ready", done, { once: true });
        setTimeout(() => resolve(getT()), 5000);
      });
    }
    return readyPromise;
  }

  function ensureLoader() {
    const T = getT();
    if (!T) return null;
    if (!gltfLoader) gltfLoader = new T.GLTFLoader();
    return gltfLoader;
  }

  // Load raw GLB once and cache its template scene + animations
  function loadGLB(relPath) {
    const T = getT();
    if (!T) return Promise.resolve(null);
    const url = BASE + relPath;
    if (loaded.has(url)) return Promise.resolve(loaded.get(url));
    if (cache.has(url)) return cache.get(url);

    const loader = ensureLoader();
    if (!loader) return Promise.resolve(null);
    stats.requested++;
    const p = new Promise((resolve) => {
      loader.load(
        url,
        (gltf) => {
          const scene = gltf.scene || (gltf.scenes && gltf.scenes[0]);
          if (!scene) { stats.failed++; resolve(null); return; }
          scene.traverse((obj) => {
            if (obj.isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              // Ensure double-sided low-poly materials render cleanly without backface holes
              if (obj.material) {
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                mats.forEach((m) => {
                  const nm = (m.name || "").toLowerCase();
                  if (/leave|tree|bark|wood|stone|wheat|grass|dirt|rock|bush|fabric|roof|beige/.test(nm)) {
                    m.metalness = 0.0;
                    m.roughness = 0.96;
                    m.needsUpdate = true;
                  } else {
                    if (m.metalness !== undefined && m.metalness > 0.85) m.metalness = 0.65;
                    if (m.roughness !== undefined && m.roughness < 0.2) m.roughness = 0.35;
                  }
                });
              }
            }
          });
          // Measure natural bounding box at identity transform
          scene.updateMatrixWorld(true);
          const box = new T.THREE.Box3().setFromObject(scene);
          const size = new T.THREE.Vector3();
          const center = new T.THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const entry = {
            url,
            scene,
            animations: gltf.animations || [],
            size,
            center,
            minY: box.min.y,
            maxDim: Math.max(size.x, size.y, size.z, 0.0001)
          };
          loaded.set(url, entry);
          stats.loaded++;
          resolve(entry);
        },
        undefined,
        () => { stats.failed++; resolve(null); }
      );
    });
    cache.set(url, p);
    return p;
  }

  function getCached(relPath) {
    return loaded.get(BASE + relPath) || null;
  }

  // Preload a batch of GLBs quietly without blocking initial frame
  function preload(list, onEach) {
    return Promise.all(list.map((rel) => loadGLB(rel).then((e) => { if (onEach) onEach(rel, e); return e; })));
  }

  // Deep clone a cached GLB template (uses SkeletonUtils for skinned rigs!) and auto-scale so height OR footprint fits targetSize
  function instantiate(relPath, opts = {}) {
    const T = getT();
    const entry = getCached(relPath);
    if (!T || !entry) return null;
    const { THREE, SkeletonUtils } = T;
    const hasSkin = entry.animations.length > 0 || hasSkinnedMesh(entry.scene);
    const cloned = hasSkin ? SkeletonUtils.clone(entry.scene) : entry.scene.clone(true);

    // Clone materials when tinting or emissive override is needed so cached templates stay pure
    const needsMatClone = !!(opts.tint || opts.emissive || opts.colorMap || opts.metalness !== undefined || opts.roughness !== undefined);
    if (needsMatClone) {
      cloned.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          const cloneOne = (m) => {
            const cm = m.clone();
            const nm = (m.name || "").toLowerCase();
            if (opts.colorMap) {
              for (const k in opts.colorMap) {
                if (nm.includes(k)) cm.color.set(opts.colorMap[k]);
              }
            }
            if (opts.tint) {
              const tc = new THREE.Color(opts.tint);
              const amt = opts.tintAmt !== undefined ? opts.tintAmt : 0.45;
              // Preserve skin tones lightly unless forceTint is set
              if (opts.forceTint || !nm.includes("skin")) cm.color.lerp(tc, amt);
            }
            if (opts.emissive) {
              cm.emissive = new THREE.Color(opts.emissive);
              cm.emissiveIntensity = opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0.35;
            }
            if (opts.metalness !== undefined) cm.metalness = opts.metalness;
            if (opts.roughness !== undefined) cm.roughness = opts.roughness;
            return cm;
          };
          obj.material = Array.isArray(obj.material) ? obj.material.map(cloneOne) : cloneOne(obj.material);
        }
      });
    }

    // Wrap in normalized root Group seated cleanly on y = 0 centered at x=0, z=0
    const wrap = new THREE.Group();
    const fitAxis = opts.fitAxis || "y"; // "y" | "max" | "xz"
    const target = opts.height || opts.size || 1.0;
    let cur = entry.size.y;
    if (fitAxis === "max") cur = entry.maxDim;
    else if (fitAxis === "xz") cur = Math.max(entry.size.x, entry.size.z);
    const sc = (target / Math.max(cur, 0.0001)) * (opts.scaleMult || 1.0);
    cloned.scale.multiplyScalar(sc);
    cloned.position.set(
      -entry.center.x * sc,
      -entry.minY * sc + (opts.yOffset || 0),
      -entry.center.z * sc
    );
    if (opts.rotY) cloned.rotation.y = opts.rotY;
    wrap.add(cloned);

    // Optional Skeletal AnimationMixer
    let mixer = null;
    const actions = {};
    if (entry.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      entry.animations.forEach((clip) => {
        const act = mixer.clipAction(clip);
        actions[clip.name.toLowerCase()] = act;
      });
    }

    // Index core humanoid bones (exact + dot-stripped because Three.js GLTFLoader sanitizes "Hand.R" -> "HandR"!)
    const bones = {};
    cloned.traverse((obj) => {
      if (obj.isBone || obj.type === "Bone") {
        bones[obj.name] = obj;
        bones[obj.name.replace(/\./g, "")] = obj;
      }
    });

    return {
      group: wrap,
      inner: cloned,
      mixer,
      actions,
      clips: entry.animations.map((a) => a.name),
      bones,
      hasSkin,
      isProcedural: entry.animations.length === 0 && !!(bones.Hips || bones.Spine),
      curAction: null,
      curClipKey: "",
      animTime: Math.random() * 10,
      baseRot: captureBaseBoneRot(bones)
    };
  }

  function getBone(bones, name) {
    return bones[name] || bones[name.replace(/\./g, "")] || null;
  }

  function hasSkinnedMesh(obj) {
    let found = false;
    obj.traverse((n) => { if (n.isSkinnedMesh) found = true; });
    return found;
  }

  function captureBaseBoneRot(bones) {
    const out = {};
    ["Hips", "Abdomen", "Torso", "Chest", "Neck", "Head", "UpperArm.L", "UpperArm.R", "LowerArm.L", "LowerArm.R", "UpperLeg.L", "UpperLeg.R", "LowerLeg.L", "LowerLeg.R"].forEach((k) => {
      const b = getBone(bones, k);
      if (b) out[k] = { x: b.rotation.x, y: b.rotation.y, z: b.rotation.z };
    });
    return out;
  }

  // Attach a CC0 weapon GLB onto a character hand bone using exact world-space syncing (immune to FBX scale=100 bones!)
  function attachWeapon(inst, relPath, side = "R", opts = {}) {
    const T = getT();
    if (!T || !inst || !inst.bones) return null;
    const bone = side === "L"
      ? (getBone(inst.bones, "Hand.L") || getBone(inst.bones, "MiddleHand.L") || getBone(inst.bones, "Palm.L") || getBone(inst.bones, "LowerArm.L"))
      : (getBone(inst.bones, "Hand.R") || getBone(inst.bones, "MiddleHand.R") || getBone(inst.bones, "Palm.R") || getBone(inst.bones, "LowerArm.R"));
    if (!bone) return null;
    const w = instantiate(relPath, {
      size: opts.size || 0.72,
      fitAxis: "max",
      tint: opts.tint || null,
      tintAmt: opts.tintAmt !== undefined ? opts.tintAmt : 0.42,
      emissive: opts.emissive || null,
      emissiveIntensity: opts.emissiveIntensity || 0.45
    });
    if (!w) return null;
    // Keep weapon as a direct child of inst.group and sync world position/orientation each frame
    const pivot = new T.THREE.Group();
    w.group.rotation.set(
      opts.rx !== undefined ? opts.rx : Math.PI * 0.45,
      opts.ry !== undefined ? opts.ry : 0,
      opts.rz !== undefined ? opts.rz : 0
    );
    w.group.position.set(opts.px || 0, opts.py !== undefined ? opts.py : -0.05, opts.pz !== undefined ? opts.pz : 0.08);
    pivot.add(w.group);
    inst.group.add(pivot);
    if (!inst.weapons) inst.weapons = [];
    inst.weapons.push({ bone, pivot, side });
    syncWeapons(inst);
    return pivot;
  }

  function syncWeapons(inst) {
    const T = getT();
    if (!T || !inst || !inst.weapons || inst.weapons.length === 0) return;
    const { THREE } = T;
    inst.group.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    const pq = new THREE.Quaternion();
    inst.group.getWorldQuaternion(pq);
    const invPq = pq.clone().invert();
    inst.weapons.forEach(({ bone, pivot }) => {
      bone.getWorldPosition(wp);
      bone.getWorldQuaternion(wq);
      inst.group.worldToLocal(wp);
      pivot.position.copy(wp);
      pivot.quaternion.copy(invPq).multiply(wq);
    });
  }

  // Play matching skeletal clip by semantic state ("idle" | "walk" | "run" | "attack" | "fly" | "death" | "jump")
  function playClip(inst, state, speed = 1.0) {
    if (!inst || !inst.mixer || inst.clips.length === 0) return;
    const matchMap = {
      idle: ["idle-loop", "idle", "eating", "idle_2", "standing"],
      walk: ["walking", "walk-loop", "walk", "slither-loop", "gallop", "flying"],
      run: ["run-loop", "run", "gallop", "walking", "walk-loop", "walk", "flying", "fly-loop"],
      attack: ["run_swordattack", "attack", "swipe", "strike", "roar", "jump", "peck", "attack_headbutt"],
      fly: ["fly-loop", "flap-loop", "flying", "glide-loop"],
      death: ["death"],
      jump: ["jump", "gallop_jump", "roll"]
    };
    const wants = matchMap[state] || matchMap.idle;
    let pickKey = null;
    const keys = Object.keys(inst.actions);
    for (const w of wants) {
      const exact = keys.find((k) => k === w || k.endsWith("|" + w) || k.endsWith("_" + w));
      if (exact) { pickKey = exact; break; }
      const sub = keys.find((k) => k.includes(w));
      if (sub) { pickKey = sub; break; }
    }
    if (!pickKey) pickKey = keys[0];
    if (!pickKey) return;
    const next = inst.actions[pickKey];
    if (inst.curClipKey === pickKey) {
      next.timeScale = speed;
      return;
    }
    const T = getT();
    next.reset();
    next.timeScale = speed;
    if (state === "death") {
      next.setLoop(T.THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(T.THREE.LoopRepeat, Infinity);
    }
    next.fadeIn(0.18).play();
    if (inst.curAction) inst.curAction.fadeOut(0.18);
    inst.curAction = next;
    inst.curClipKey = pickKey;
  }

  // Compute bone local delta quaternion to aim a limb from its rest vector toward targetDir (in inst.group local space)
  function aimBoneDir(inst, name, targetVec, blend = 1.0) {
    const T = getT();
    if (!T || !inst || !inst.bones || !inst.baseQuat) return;
    const bn = getBone(inst.bones, name);
    const bq = inst.baseQuat[name];
    const restDir = inst.restDirs && inst.restDirs[name];
    if (!bn || !bn.parent || !bq || !restDir) return;
    const { THREE } = T;
    // Start from captured rest pose on this bone
    const tmp = inst._qTmp || (inst._qTmp = {
      dir: new THREE.Vector3(),
      cur: new THREE.Vector3(),
      dq: new THREE.Quaternion(),
      pq: new THREE.Quaternion(),
      invPq: new THREE.Quaternion(),
      gq: new THREE.Quaternion(),
      target: new THREE.Quaternion(),
      rootQ: new THREE.Quaternion(),
      invRootQ: new THREE.Quaternion()
    });
    // Target direction in world space = inst.group world quaternion * normalized targetVec
    inst.group.getWorldQuaternion(tmp.rootQ);
    tmp.dir.set(targetVec[0], targetVec[1], targetVec[2]).normalize().applyQuaternion(tmp.rootQ);

    // Current rest direction in world space = (parent worldQ * bq) rotated around bone +Y
    bn.parent.getWorldQuaternion(tmp.pq);
    tmp.gq.copy(tmp.pq).multiply(bq);
    tmp.cur.copy(restDir).applyQuaternion(tmp.gq).normalize();

    // World delta quaternion rotating restDir -> desired dir, converted back to parent-local space
    tmp.dq.setFromUnitVectors(tmp.cur, tmp.dir);
    tmp.invPq.copy(tmp.pq).invert();
    tmp.target.copy(tmp.invPq).multiply(tmp.dq).multiply(tmp.gq);
    bn.quaternion.slerp(tmp.target, blend);
  }

  function ensureBoneRestData(inst) {
    if (inst.baseQuat && inst.restDirs) return;
    const T = getT();
    if (!T) return;
    const { THREE } = T;
    inst.baseQuat = {};
    inst.restDirs = {};
    inst.group.updateMatrixWorld(true);
    const names = ["Hips", "Torso", "Head", "UpperArm.L", "UpperArm.R", "LowerArm.L", "LowerArm.R", "UpperLeg.L", "UpperLeg.R", "LowerLeg.L", "LowerLeg.R"];
    names.forEach((n) => {
      const bn = getBone(inst.bones, n);
      if (bn) {
        inst.baseQuat[n] = bn.quaternion.clone();
        inst.restDirs[n] = new THREE.Vector3(0, 1, 0);
      }
    });
  }

  // Smooth quaternion-solved procedural animation for all 8 Quaternius rigs (NEVER T-poses!)
  function tickProceduralHumanoid(inst, state, dt, speedMul = 1.0) {
    if (!inst || !inst.isProcedural) return;
    ensureBoneRestData(inst);
    inst.animTime += dt * speedMul;
    const t = inst.animTime;
    const b = inst.bones, base = inst.baseRot;
    const lerpR = (name, rx, ry, rz, k) => {
      const bn = getBone(b, name), br = base[name];
      if (bn && br) {
        bn.rotation.x += ((br.x + rx) - bn.rotation.x) * k;
        bn.rotation.y += ((br.y + ry) - bn.rotation.y) * k;
        bn.rotation.z += ((br.z + rz) - bn.rotation.z) * k;
      }
    };
    const k = inst.posedOnce ? Math.min(1, dt * 13) : 1.0;
    inst.posedOnce = true;

    // Reset legs/torso smoothly around rest pose before aiming arms in character space
    if (state === "death") {
      lerpR("Hips", -1.4, 0, 0, k * 0.7);
      aimBoneDir(inst, "UpperArm.L", [0.45, -0.75, 0.3], k);
      aimBoneDir(inst, "UpperArm.R", [-0.45, -0.75, 0.3], k);
      return;
    }
    if (state === "attack") {
      const p = (Math.sin(t * 14) + 1) * 0.5;
      lerpR("Torso", 0.14 * p, -0.38 + 0.78 * p, 0, k);
      // Right weapon arm swings high overhead -> down forward slash!
      aimBoneDir(inst, "UpperArm.R", [-0.28, 0.65 - 1.35 * p, 0.55 + 0.45 * p], k);
      aimBoneDir(inst, "LowerArm.R", [-0.15, 0.3 - 0.9 * p, 0.85], k);
      // Left shield/balance arm held close & forward
      aimBoneDir(inst, "UpperArm.L", [0.36, -0.68, 0.56], k);
      aimBoneDir(inst, "LowerArm.L", [0.12, -0.25, 0.88], k);
      lerpR("UpperLeg.L", -0.22, 0, 0, k);
      lerpR("UpperLeg.R", 0.24, 0, 0, k);
      return;
    }
    if (state === "cast") {
      const p = Math.sin(t * 8);
      lerpR("Torso", -0.08, p * 0.08, 0, k);
      aimBoneDir(inst, "UpperArm.R", [-0.35, 0.32 + p * 0.15, 0.82], k);
      aimBoneDir(inst, "LowerArm.R", [-0.2, 0.4 + p * 0.15, 0.88], k);
      aimBoneDir(inst, "UpperArm.L", [0.35, 0.28 - p * 0.15, 0.82], k);
      aimBoneDir(inst, "LowerArm.L", [0.2, 0.35 - p * 0.15, 0.88], k);
      lerpR("Head", -0.1, 0, 0, k);
      return;
    }
    if (state === "run" || state === "walk") {
      const freq = state === "run" ? 11 : 7;
      const amp = state === "run" ? 0.58 : 0.38;
      const s = Math.sin(t * freq);
      lerpR("Torso", state === "run" ? 0.14 : 0.05, -s * 0.1, 0, k);
      lerpR("UpperLeg.L", s * amp, 0, 0, k);
      lerpR("UpperLeg.R", -s * amp, 0, 0, k);
      lerpR("LowerLeg.L", Math.max(0, -s) * amp * 0.78, 0, 0, k);
      lerpR("LowerLeg.R", Math.max(0, s) * amp * 0.78, 0, 0, k);
      // Arms clearly down beside hips, swinging naturally forward & back!
      const sw = s * (state === "run" ? 0.52 : 0.32);
      aimBoneDir(inst, "UpperArm.L", [0.22, -0.92, -sw + 0.08], k);
      aimBoneDir(inst, "LowerArm.L", [0.16, -0.78, -sw + 0.42], k);
      aimBoneDir(inst, "UpperArm.R", [-0.22, -0.92, sw + 0.08], k);
      aimBoneDir(inst, "LowerArm.R", [-0.16, -0.78, sw + 0.42], k);
      return;
    }
    if (state === "victory") {
      const p = Math.abs(Math.sin(t * 7));
      lerpR("Torso", -0.08, 0, 0, k);
      aimBoneDir(inst, "UpperArm.R", [-0.35, 0.88 + p * 0.08, 0.25], k);
      aimBoneDir(inst, "UpperArm.L", [0.35, 0.88 + p * 0.08, 0.25], k);
      lerpR("Head", -0.1, 0, 0, k);
      return;
    }
    // Natural relaxed Idle stance (arms strictly down close to torso — zero T-pose!)
    const br = Math.sin(t * 2.4);
    lerpR("Hips", 0, 0, 0, k);
    lerpR("Torso", br * 0.025, br * 0.02, 0, k);
    lerpR("Head", -br * 0.02, Math.sin(t * 0.9) * 0.08, 0, k);
    lerpR("UpperLeg.L", 0, 0, 0, k);
    lerpR("UpperLeg.R", 0, 0, 0, k);
    lerpR("LowerLeg.L", 0, 0, 0, k);
    lerpR("LowerLeg.R", 0, 0, 0, k);
    aimBoneDir(inst, "UpperArm.L", [0.22, -0.96, 0.1 + br * 0.03], k);
    aimBoneDir(inst, "LowerArm.L", [0.16, -0.92, 0.3], k);
    aimBoneDir(inst, "UpperArm.R", [-0.22, -0.96, 0.1 + br * 0.03], k);
    aimBoneDir(inst, "LowerArm.R", [-0.16, -0.92, 0.3], k);
  }

  // Stylized glowing wing pair attachment for Phoenix Queen & Dragonlord!
  function createWingPair(color, accent, span = 1.25) {
    const T = getT();
    if (!T) return null;
    const { THREE } = T;
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(span * 0.45, span * 0.58, span, span * 0.34);
    shape.quadraticCurveTo(span * 0.72, span * 0.08, span * 0.85, -span * 0.24);
    shape.quadraticCurveTo(span * 0.42, -span * 0.12, 0, -span * 0.36);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: accent,
      emissiveIntensity: 0.52,
      roughness: 0.28,
      metalness: 0.2,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9
    });
    const r = new THREE.Mesh(geo, mat);
    r.position.set(0.12, 0.08, -0.05);
    const l = new THREE.Mesh(geo, mat);
    l.scale.x = -1;
    l.position.set(-0.12, 0.08, -0.05);
    g.add(l, r);
    g.userData.wings = { l, r };
    return g;
  }

  // Hero visual recipe mapping all 6 Crownvale Heroes onto distinct CC0 rigs + weapons + crowns/wings!
  const HERO_RECIPES = {
    commander: {
      glb: "chars/knight.glb",
      height: 1.02,
      tint: "#2d7ff9",
      tintAmt: 0.26,
      weapon: "weapons/sword_gold.glb",
      offhand: "weapons/shield.glb",
      weaponSize: 0.78,
      offhandSize: 0.56,
      aura: "#ffd24a",
      attackState: "attack"
    },
    valkyrie: {
      glb: "chars/soldier_f.glb",
      height: 1.04,
      colorMap: { armor: "#ea580c", main: "#f97316", cloth: "#b91c1c", hair: "#fde047", metal: "#fbbf24" },
      tint: "#f97316",
      tintAmt: 0.30,
      emissive: "#9a3412",
      emissiveIntensity: 0.22,
      weapon: "weapons/axe_double.glb",
      weaponSize: 0.88,
      wings: { color: "#fb923c", accent: "#fde047", span: 0.72 },
      aura: "#fb923c",
      attackState: "attack"
    },
    frostmage: {
      glb: "chars/kaykit_mage.glb",
      height: 1.06,
      tint: "#0284c7",
      tintAmt: 0.42,
      emissive: "#0e7490",
      emissiveIntensity: 0.28,
      weapon: "weapons/spear.glb",
      weaponSize: 0.96,
      aura: "#67e8f9",
      attackState: "cast"
    },
    titan: {
      glb: "chars/kaykit_barbarian.glb",
      height: 1.42,
      tint: "#334155",
      tintAmt: 0.48,
      forceTint: false,
      emissive: "#0ea5e9",
      emissiveIntensity: 0.30,
      weapon: "weapons/hammer_double.glb",
      weaponSize: 1.12,
      aura: "#38bdf8",
      attackState: "attack"
    },
    phoenix: {
      glb: "chars/medieval_f.glb",
      height: 1.05,
      tint: "#e11d48",
      tintAmt: 0.42,
      emissive: "#f59e0b",
      emissiveIntensity: 0.38,
      weapon: "weapons/spear.glb",
      weaponSize: 0.86,
      wings: { color: "#f43f5e", accent: "#fde047", span: 0.95 },
      aura: "#fde047",
      attackState: "cast"
    },
    dragonlord: {
      glb: "chars/king.glb",
      height: 1.24,
      tint: "#4c1d95",
      tintAmt: 0.46,
      emissive: "#a855f7",
      emissiveIntensity: 0.35,
      weapon: "weapons/sword_big.glb",
      weaponSize: 1.06,
      wings: { color: "#581c87", accent: "#facc15", span: 1.12 },
      aura: "#facc15",
      attackState: "attack"
    }
  };

  // Core preload bundles (lean, fast mobile boot — Stage 1 first!)
  const CORE_MODELS = [
    "chars/knight.glb", "chars/king.glb", "chars/soldier_f.glb", "chars/witch.glb",
    "chars/medieval_f.glb", "chars/adventurer_f.glb", "chars/adventurer_m.glb",
    "chars/farmer.glb", "chars/worker.glb",
    "buildings/keep_4.glb", "buildings/keep_5.glb",
    "buildings/archer_3.glb", "buildings/archer_4.glb",
    "buildings/cannon_2.glb", "buildings/barracks_1.glb", "buildings/arcane_1.glb",
    "buildings/mine.glb", "buildings/wall_1.glb", "buildings/wall_2.glb", "buildings/windmill.glb",
    "buildings/farm.glb", "buildings/dock.glb", "buildings/academy.glb", "buildings/shrine.glb",
    "env/tree_1.glb", "env/tree_2.glb", "env/tree_3.glb", "env/bush_1.glb",
    "env/rock_1.glb", "env/gold_ore.glb", "env/sail_ship.glb", "env/fishing_boat.glb",
    "env/coin.glb", "env/crystal.glb", "env/bonfire.glb", "env/torch.glb",
    "weapons/sword_gold.glb", "weapons/sword_big.glb", "weapons/axe_double.glb",
    "weapons/hammer_double.glb", "weapons/bow.glb", "weapons/shield.glb", "weapons/spear.glb"
  ];

  const EXTRA_MODELS = [
    "chars/kaykit_mage.glb", "chars/kaykit_barbarian.glb",
    "buildings/keep_1.glb", "buildings/keep_2.glb", "buildings/keep_3.glb",
    "buildings/archer_1.glb", "buildings/archer_2.glb", "buildings/archer_5.glb",
    "buildings/cannon_1.glb", "buildings/barracks_2.glb", "buildings/barracks_3.glb",
    "buildings/arcane_2.glb", "buildings/arcane_3.glb",
    "creatures/dragon.glb", "creatures/bird.glb", "creatures/cobra.glb",
    "creatures/fox.glb", "creatures/wolf.glb", "creatures/stag.glb",
    "creatures/horse_white.glb", "creatures/spider.glb", "creatures/wasp.glb",
    "creatures/frog.glb", "creatures/titan_beast.glb",
    "env/tree_4.glb", "env/rock_2.glb", "env/well.glb",
    "env/chest_closed.glb", "env/chest_open.glb", "env/crown.glb"
  ];

  function buildHeroInstance(heroId, opts = {}) {
    const T = getT();
    const rec = HERO_RECIPES[heroId] || HERO_RECIPES.commander;
    const bodyTint = opts.skinBody || rec.tint;
    const inst = instantiate(rec.glb, {
      height: opts.height || rec.height,
      tint: bodyTint,
      tintAmt: opts.skinBody ? 0.45 : rec.tintAmt,
      forceTint: rec.forceTint || !!opts.skinBody,
      emissive: rec.emissive || null,
      emissiveIntensity: rec.emissiveIntensity || 0.25
    });
    if (!inst) return null;
    if (rec.weapon) {
      const wepTint = opts.weaponColor || null;
      attachWeapon(inst, rec.weapon, "R", {
        size: rec.weaponSize,
        tint: wepTint,
        emissive: (opts.weaponTier || 0) >= 2 ? wepTint : null,
        emissiveIntensity: 0.4 + (opts.weaponTier || 0) * 0.1
      });
    }
    if (rec.offhand) {
      attachWeapon(inst, rec.offhand, "L", {
        size: rec.offhandSize,
        tint: opts.cape || null,
        rx: 0, ry: Math.PI * 0.5, rz: 0
      });
    }
    if (rec.wings) {
      const wPair = createWingPair(rec.wings.color, rec.wings.accent, rec.wings.span);
      if (wPair) {
        wPair.position.set(0, (opts.height || rec.height) * 0.62, -0.14);
        inst.group.add(wPair);
        inst.wings = wPair.userData.wings;
      }
    }
    // Optional hero aura ring underfoot
    if (opts.withBaseRing !== false && T) {
      const ring = new T.THREE.Mesh(
        new T.THREE.RingGeometry(0.32, 0.44, 28),
        new T.THREE.MeshBasicMaterial({ color: rec.aura, transparent: true, opacity: 0.72, side: T.THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.025;
      inst.group.add(ring);
      inst.auraRing = ring;
    }
    inst.recipe = rec;
    return inst;
  }

  root.CV_MODELS3D = {
    BASE, HERO_RECIPES, CORE_MODELS, EXTRA_MODELS,
    getT, waitThree, loadGLB, getCached, preload,
    instantiate, attachWeapon, syncWeapons, playClip, tickProceduralHumanoid,
    createWingPair, buildHeroInstance,
    getStats: () => ({ ...stats, cached: loaded.size })
  };
})(window);
