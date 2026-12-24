/* MindIsles Visual Campaign v3: Fog of War, 10-Level Paths, LV 11 Cell Boss Wars, Character Roster */
(function () {
  "use strict";

  // Map every role ID in data-roles.js to real transparent PNG sprite + portrait + VFX signature
  window.CHAR_META = {
    Mathematician: {
      short: "MATH",
      color: "#ffb52e",
      glow: "rgba(255,181,46,0.55)",
      beam: "poly",
      sprite: "assets/sprites/math.png",
      portrait: "assets/portraits/math.png",
      callout: "Vector Solved!",
      missCallout: "Recalculating…",
      accent: "amber"
    },
    ChemicalEngineer: {
      short: "CHEM",
      color: "#38e1ff",
      glow: "rgba(56,225,255,0.55)",
      beam: "molecule",
      sprite: "assets/sprites/chem.png",
      portrait: "assets/portraits/chem.png",
      callout: "Balance Locked!",
      missCallout: "Yield Dropped…",
      accent: "cyan"
    },
    AerospaceRobotics: {
      short: "AERO",
      color: "#69d6ff",
      glow: "rgba(105,214,255,0.58)",
      beam: "wing",
      sprite: "assets/sprites/aero.png",
      portrait: "assets/portraits/aero.png",
      callout: "Wing Angle ↑",
      missCallout: "Drag Spike…",
      accent: "sky"
    },
    Developer: {
      short: "DEV",
      color: "#7f9bff",
      glow: "rgba(127,155,255,0.55)",
      beam: "code",
      sprite: "assets/sprites/dev.png",
      portrait: "assets/portraits/dev.png",
      callout: "Logic Compiled!",
      missCallout: "Edge Case…",
      accent: "indigo"
    },
    Debugger: {
      short: "DEBUG",
      color: "#ffc04d",
      glow: "rgba(255,192,77,0.55)",
      beam: "scan",
      sprite: "assets/sprites/debug.png",
      portrait: "assets/portraits/debug.png",
      callout: "Bug Isolated!",
      missCallout: "Trace Missed…",
      accent: "amber"
    },
    Student: {
      short: "STU",
      color: "#f5c451",
      glow: "rgba(245,196,81,0.52)",
      beam: "poly",
      sprite: "assets/sprites/student.png",
      portrait: "assets/portraits/student.png",
      callout: "Pattern Found!",
      missCallout: "Next Clue…",
      accent: "amber"
    },
    Physicist: {
      short: "PHYS",
      color: "#b78cff",
      glow: "rgba(183,140,255,0.55)",
      beam: "atom",
      sprite: "assets/sprites/phys.png",
      portrait: "assets/portraits/phys.png",
      callout: "Force Balanced!",
      missCallout: "Drift Error…",
      accent: "violet"
    },
    CExpert: {
      short: "C",
      color: "#5ec8ff",
      glow: "rgba(94,200,255,0.55)",
      beam: "memory",
      sprite: "assets/sprites/c_expert.png",
      portrait: "assets/portraits/c_expert.png",
      callout: "Ptr Verified!",
      missCallout: "Segfault Risk…",
      accent: "sky"
    },
    JavaExpert: {
      short: "JAVA",
      color: "#ff9b4a",
      glow: "rgba(255,155,74,0.55)",
      beam: "code",
      sprite: "assets/sprites/java_expert.png",
      portrait: "assets/portraits/java_expert.png",
      callout: "JVM Clean!",
      missCallout: "Null Trap…",
      accent: "orange"
    },
    Chemist: { short: "CHM", color: "#38e1ff", glow: "rgba(56,225,255,0.5)", beam: "molecule", sprite: "assets/sprites/chem.png", portrait: "assets/portraits/chem.png", callout: "Bond Stable!", missCallout: "Unbalanced…", accent: "cyan" },
    Biologist: { short: "BIO", color: "#45e08b", glow: "rgba(69,224,139,0.5)", beam: "molecule", sprite: "assets/sprites/chem.png", portrait: "assets/portraits/chem.png", callout: "System Sync!", missCallout: "Imbalance…", accent: "emerald" },
    MechanicalEngineer: { short: "MECH", color: "#b78cff", glow: "rgba(183,140,255,0.5)", beam: "atom", sprite: "assets/sprites/phys.png", portrait: "assets/portraits/phys.png", callout: "Torque Set!", missCallout: "Stress Load…", accent: "violet" },
    ElectricalEngineer: { short: "ELEC", color: "#69d6ff", glow: "rgba(105,214,255,0.5)", beam: "scan", sprite: "assets/sprites/c_expert.png", portrait: "assets/portraits/c_expert.png", callout: "Circuit True!", missCallout: "Short Risk…", accent: "sky" },
    CivilEngineer: { short: "CIVIL", color: "#f5c451", glow: "rgba(245,196,81,0.5)", beam: "poly", sprite: "assets/sprites/math.png", portrait: "assets/portraits/math.png", callout: "Load Stable!", missCallout: "Shear Alert…", accent: "amber" },
    DSA: { short: "DSA", color: "#7f9bff", glow: "rgba(127,155,255,0.5)", beam: "poly", sprite: "assets/sprites/dev.png", portrait: "assets/portraits/dev.png", callout: "O(log n)!", missCallout: "Timeout…", accent: "indigo" },
    Architect: { short: "ARCH", color: "#ff9b4a", glow: "rgba(255,155,74,0.5)", beam: "code", sprite: "assets/sprites/java_expert.png", portrait: "assets/portraits/java_expert.png", callout: "Scale Ready!", missCallout: "Bottleneck…", accent: "orange" },
    PythonExpert: { short: "PY", color: "#5ec8ff", glow: "rgba(94,200,255,0.5)", beam: "code", sprite: "assets/sprites/c_expert.png", portrait: "assets/portraits/c_expert.png", callout: "Clean Slice!", missCallout: "Type Drift…", accent: "sky" },
    CppExpert: { short: "C++", color: "#7f9bff", glow: "rgba(127,155,255,0.5)", beam: "memory", sprite: "assets/sprites/dev.png", portrait: "assets/portraits/dev.png", callout: "RAII Safe!", missCallout: "Leak Risk…", accent: "indigo" },
    JSExpert: { short: "JS", color: "#ffb52e", glow: "rgba(255,181,46,0.5)", beam: "scan", sprite: "assets/sprites/student.png", portrait: "assets/portraits/student.png", callout: "Async Clear!", missCallout: "Loop Block…", accent: "amber" },
    SQLExpert: { short: "SQL", color: "#5ec8ff", glow: "rgba(94,200,255,0.5)", beam: "memory", sprite: "assets/sprites/c_expert.png", portrait: "assets/portraits/c_expert.png", callout: "Index Hit!", missCallout: "Full Scan…", accent: "sky" },
    OSNetworkExpert: { short: "OS/NET", color: "#ffc04d", glow: "rgba(255,192,77,0.5)", beam: "scan", sprite: "assets/sprites/debug.png", portrait: "assets/portraits/debug.png", callout: "Route Clear!", missCallout: "Packet Drop…", accent: "amber" },
    CybersecurityExpert: { short: "CYBER", color: "#ff9b4a", glow: "rgba(255,155,74,0.5)", beam: "scan", sprite: "assets/sprites/debug.png", portrait: "assets/portraits/debug.png", callout: "Trap Blocked!", missCallout: "Breach Risk…", accent: "orange" },
    CloudDevOps: { short: "CLOUD", color: "#69d6ff", glow: "rgba(105,214,255,0.5)", beam: "wing", sprite: "assets/sprites/aero.png", portrait: "assets/portraits/aero.png", callout: "Rollback OK!", missCallout: "Pod Crash…", accent: "sky" },
    AIMLExpert: { short: "AI/ML", color: "#b78cff", glow: "rgba(183,140,255,0.5)", beam: "atom", sprite: "assets/sprites/phys.png", portrait: "assets/portraits/phys.png", callout: "Loss Down!", missCallout: "Data Drift…", accent: "violet" }
  };

  window.ENEMY_META = {
    tech:  { name: "Rival Aero",  sprite: "assets/sprites/enemy_tech.png",  portrait: "assets/portraits/enemy_tech.png",  color: "#ff5c72" },
    coder: { name: "Rival Dev",   sprite: "assets/sprites/enemy_coder.png", portrait: "assets/portraits/enemy_coder.png", color: "#b96dff" },
    phys:  { name: "Rival Phys",  sprite: "assets/sprites/enemy_phys.png",  portrait: "assets/portraits/enemy_phys.png",  color: "#ff5269" },
    boss_crimson:  { name: "Hex Sovereign", sprite: "assets/sprites/boss_crimson.png",  portrait: "assets/portraits/boss_crimson.png",  color: "#ff445d" },
    boss_obsidian: { name: "Arc Warden",    sprite: "assets/sprites/boss_obsidian.png", portrait: "assets/portraits/boss_obsidian.png", color: "#b16dff" }
  };

  // Core playable squad featured prominently in Army/Squad drawer & Path unlocks
  window.CORE_ROSTER = [
    "Mathematician",
    "ChemicalEngineer",
    "Developer",
    "Debugger",
    "AerospaceRobotics",
    "Physicist",
    "CExpert",
    "JavaExpert"
  ];

  // Fog-covered Beehive Campaign: Each Path has 10 Levels (1..10) leading to its Cell Boss War (LV 11)
  window.CAMPAIGN = [
    {
      id: "path1",
      title: "PATH 1",
      cellName: "CRIMSON SPIRE",
      bossId: "boss_crimson",
      bossLevel: 11,
      bossRounds: 5,
      homePos: { x: 24, y: 57 },
      bossPos: { x: 82, y: 44 },
      // Percentage coordinates (x, y) over the 16:9 fog map canvas
      nodes: [
        { lv: 1,  x: 31, y: 66, roles: ["Mathematician", "ChemicalEngineer"], enemies: ["phys"], reward: { stars: 20, acad: 25 } },
        { lv: 2,  x: 36, y: 71, roles: ["Mathematician", "ChemicalEngineer"], enemies: ["tech"], reward: { stars: 22, acad: 30 } },
        { lv: 3,  x: 41, y: 64, roles: ["Mathematician", "Developer"],        enemies: ["coder"], unlock: "Developer", badge: "+DEV", reward: { stars: 26, acad: 35 } },
        { lv: 4,  x: 46, y: 69, roles: ["ChemicalEngineer", "Developer"],     enemies: ["tech", "coder"], reward: { stars: 28, acad: 40 } },
        { lv: 5,  x: 51, y: 61, roles: ["Mathematician", "ChemicalEngineer", "Developer"], enemies: ["phys", "coder"], badge: "+ACAD", acadBonus: 80, reward: { stars: 35, acad: 50 } },
        { lv: 6,  x: 55, y: 54, roles: ["Developer", "Debugger"],             enemies: ["coder", "tech"], reward: { stars: 38, acad: 55 } },
        { lv: 7,  x: 59, y: 48, roles: ["Mathematician", "Debugger", "AerospaceRobotics"], enemies: ["tech", "coder", "phys"], unlock: "Debugger", badge: "+DBG", reward: { stars: 42, acad: 60 } },
        { lv: 8,  x: 63, y: 54, roles: ["AerospaceRobotics", "ChemicalEngineer", "Developer"], enemies: ["tech", "coder", "phys"], unlock: "AerospaceRobotics", badge: "+AERO", reward: { stars: 46, acad: 70 } },
        { lv: 9,  x: 67, y: 46, roles: ["Mathematician", "AerospaceRobotics", "Debugger"], enemies: ["phys", "tech", "coder"], reward: { stars: 52, acad: 80 } },
        { lv: 10, x: 71, y: 52, roles: ["Mathematician", "ChemicalEngineer", "AerospaceRobotics", "Developer"], enemies: ["tech", "coder", "phys"], badge: "UNLOCK", reward: { stars: 65, acad: 100 } }
      ],
      bossRoles: ["Mathematician", "ChemicalEngineer", "AerospaceRobotics", "Developer", "Debugger"],
      bossReward: { stars: 140, acad: 220 }
    },
    {
      id: "path2",
      title: "PATH 2",
      cellName: "OBSIDIAN ARC",
      bossId: "boss_obsidian",
      bossLevel: 11,
      bossRounds: 5,
      homePos: { x: 79, y: 45 },
      bossPos: { x: 64, y: 20 },
      nodes: [
        { lv: 1,  x: 78, y: 37, roles: ["Physicist", "Developer"],       enemies: ["phys"], reward: { stars: 45, acad: 70 } },
        { lv: 2,  x: 73, y: 33, roles: ["Physicist", "Debugger"],        enemies: ["phys", "coder"], unlock: "Physicist", badge: "+PHYS", reward: { stars: 50, acad: 80 } },
        { lv: 3,  x: 67, y: 34, roles: ["CExpert", "Developer"],         enemies: ["coder", "tech"], reward: { stars: 54, acad: 85 } },
        { lv: 4,  x: 61, y: 32, roles: ["CExpert", "Debugger"],          enemies: ["coder", "phys"], unlock: "CExpert", badge: "+C", reward: { stars: 60, acad: 95 } },
        { lv: 5,  x: 55, y: 29, roles: ["Mathematician", "Physicist", "CExpert"], enemies: ["phys", "coder", "tech"], badge: "+ACAD", acadBonus: 140, reward: { stars: 68, acad: 110 } },
        { lv: 6,  x: 49, y: 25, roles: ["JavaExpert", "Developer"],      enemies: ["coder", "tech"], reward: { stars: 72, acad: 120 } },
        { lv: 7,  x: 53, y: 19, roles: ["JavaExpert", "CExpert", "Debugger"], enemies: ["coder", "phys", "tech"], reward: { stars: 76, acad: 125 } },
        { lv: 8,  x: 58, y: 17, roles: ["JavaExpert", "AerospaceRobotics"], enemies: ["tech", "coder", "phys"], unlock: "JavaExpert", badge: "+JAVA", reward: { stars: 82, acad: 140 } },
        { lv: 9,  x: 61, y: 23, roles: ["CExpert", "JavaExpert", "Physicist"], enemies: ["phys", "coder", "tech"], reward: { stars: 90, acad: 160 } },
        { lv: 10, x: 64, y: 27, roles: ["CExpert", "JavaExpert", "Physicist", "ChemicalEngineer"], enemies: ["tech", "coder", "phys"], badge: "UNLOCK", reward: { stars: 110, acad: 190 } }
      ],
      bossRoles: ["CExpert", "JavaExpert", "Physicist", "AerospaceRobotics", "Mathematician"],
      bossReward: { stars: 260, acad: 420 }
    }
  ];

  // Crisp short question bank overrides specifically crafted for ultra-clean battle pop-ups
  // (No essays! Every item <= 1 short readable line, 4 crisp short options; plus we pull deeper levels from window.QB!)
  window.SHORT_Q = {
    AerospaceRobotics: [
      { q: "To lift heavier weight, wing needs?", a: "Higher lift", w: ["Higher drag", "Lower speed", "Zero angle"], npc: "Wing Angle ↑", tip: "Lift opposes weight." },
      { q: "Thin air at high altitude lowers?", a: "Lift & thrust", w: ["Gravity to zero", "Wing span", "Fuel mass"], npc: "Air Density ↓", tip: "Less density = less aerodynamic force." },
      { q: "Spacecraft orbit stays up due to?", a: "Sideways speed", w: ["No gravity", "Air push", "Wing lift"], npc: "Orbital Vel →", tip: "Free-fall around curvature." },
      { q: "Best fix for pitch wobble in flight?", a: "Damping control", w: ["Bigger fuel tank", "Lock rudder", "Remove tail"], npc: "PID Damping!", tip: "Counter-phase stabilization." },
      { q: "Delta-V budget mainly depends on?", a: "Exhaust speed & mass ratio", w: ["Hull color", "Cabin pressure", "Wing span"], npc: "Rocket Eq!", tip: "Tsiolkovsky relation." }
    ],
    ChemicalEngineer: [
      { q: "Doubling pressure shifts gas reaction to?", a: "Fewer gas moles", w: ["More gas moles", "Stops reaction", "Zero heat"], npc: "Le Chatelier!", tip: "System opposes pressure rise." },
      { q: "Fastest way to cool an exothermic reactor?", a: "Cut feed / cool jacket", w: ["Seal vents", "Add catalyst", "Raise temp"], npc: "Cool Jacket!", tip: "Remove heat faster than generated." },
      { q: "Miscible liquids are separated best by?", a: "Distillation", w: ["Filtration", "Magnet", "Sieving"], npc: "Boil Point Δ", tip: "Different boiling points." },
      { q: "If reactant A runs out first, A is?", a: "Limiting reagent", w: ["Catalyst", "Solvent", "Inert gas"], npc: "A Limits Yield", tip: "Caps maximum product." },
      { q: "Larger pipe diameter reduces?", a: "Pressure drop", w: ["Fluid mass", "Viscosity", "Boiling point"], npc: "Drop ↓ Flow ↑", tip: "Lower velocity = less friction loss." }
    ],
    Mathematician: [
      { q: "3x + 4 = 19  →  x = ?", a: "5", w: ["3", "7", "9"], npc: "x = 5!", tip: "Subtract 4, divide by 3." },
      { q: "2 + 3 × 4 = ?", a: "14", w: ["20", "24", "9"], npc: "PEMDAS → 14", tip: "Multiply before add." },
      { q: "Fixed perimeter 40 m — max area shape?", a: "10 × 10 square", w: ["15 × 5 rect", "12 × 8 rect", "18 × 2 rect"], npc: "Square = Max", tip: "Equal sides maximize area." },
      { q: "Draw 2nd blue (started 3R, 5B, no replace)?", a: "4 / 7", w: ["5 / 8", "3 / 7", "1 / 2"], npc: "4 / 7 Left", tip: "Update both counts." },
      { q: "Sum 10 + 15 + 20 + … (12 terms)?", a: "450", w: ["390", "420", "510"], npc: "Avg × 12 = 450", tip: "Last term is 65." }
    ],
    Developer: [
      { q: "Same payment sent twice — prevent double charge?", a: "Idempotency key", w: ["Longer timeout", "Retry loop", "New port"], npc: "Key Locked!", tip: "Deduplicate retries by key." },
      { q: "100 users OK, 10k crashes — first check?", a: "Bottleneck metric", w: ["Rewrite UI", "Add colors", "Skip logs"], npc: "Trace p99!", tip: "Measure before guessing." },
      { q: "Clean way to split big fragile function?", a: "Small pure helpers", w: ["More globals", "Deep nesting", "Copy-paste"], npc: "Pure Split!", tip: "Single responsibility." },
      { q: "Traffic spikes briefly — protect DB with?", a: "Cache + backoff", w: ["Drop indexes", "No retries", "Loop queries"], npc: "Cache Shield!", tip: "Smooth sudden load." },
      { q: "Safe rollback strategy after bad deploy?", a: "Feature flag / revert", w: ["Delete backups", "Edit prod live", "Wait 1 day"], npc: "Flag Revert!", tip: "Fast reversible action." }
    ],
    Debugger: [
      { q: "Bug hits 1 of 1024 records — fastest find?", a: "Binary search", w: ["Random checks", "Guess author", "Skip record"], npc: "Halve Scope!", tip: "O(log n) isolation." },
      { q: "Works locally, fails in prod — check first?", a: "Config / env diff", w: ["Monitor size", "Font choice", "Git colors"], npc: "Env Diff!", tip: "Compare runtime states." },
      { q: "Intermittent race bug — strongest proof?", a: "Timestamped trace", w: ["One lucky run", "Silence logs", "Rename file"], npc: "Trace Proof!", tip: "Observe ordering directly." },
      { q: "Off-by-one loop crashes on last item — fix?", a: "i < len (not <=)", w: ["i = 1 always", "Try/catch mute", "Double len"], npc: "Bound i < len", tip: "0-indexed last = len - 1." },
      { q: "Memory grows steadily over hours — likely?", a: "Unfreed leak", w: ["Fast CPU", "Short names", "Low color"], npc: "Heap Leak!", tip: "Retained references grow." }
    ],
    Physicist: [
      { q: "5 kg mass at 3 m/s² — net force?", a: "15 N", w: ["8 N", "2 N", "25 N"], npc: "F = m·a = 15N", tip: "Multiply mass × accel." },
      { q: "Same force, double mass — accel becomes?", a: "Half", w: ["Double", "Same", "Zero"], npc: "a = F / 2m", tip: "Inverse relation." },
      { q: "2 kg at 3 m/s hits still 1 kg & sticks — v?", a: "2 m/s", w: ["3 m/s", "1 m/s", "6 m/s"], npc: "p Saved → 2", tip: "Total momentum conserved." },
      { q: "45 m drop (g=10, no friction) — bottom v?", a: "30 m/s", w: ["20 m/s", "45 m/s", "15 m/s"], npc: "√(2gh) = 30", tip: "PE converts to KE." },
      { q: "Double resistance, same voltage — current?", a: "Half", w: ["Double", "Same", "Four×"], npc: "I = V / R", tip: "Ohm's law." }
    ],
    CExpert: [
      { q: "int x=42; int *p=&x;  *p = ?", a: "42", w: ["Address of x", "Address of p", "0"], npc: "*p → 42", tip: "* dereferences pointer." },
      { q: "Reading freed pointer memory causes?", a: "Undefined behavior", w: ["Always 0", "Old value safe", "Compile fix"], npc: "Dangling Ptr!", tip: "Never dereference freed heap." },
      { q: "malloc(n) with no free() causes?", a: "Memory leak", w: ["Faster stack", "Auto GC", "Null error"], npc: "Heap Leak!", tip: "Pair alloc with free." },
      { q: "arr[5] in int arr[5] is?", a: "Out of bounds", w: ["Last item", "First item", "Zero pad"], npc: "Bounds 0..4!", tip: "0-indexed arrays." },
      { q: "Safest copy into fixed char buf[16]?", a: "snprintf / bounds", w: ["strcpy", "gets", "strcat raw"], npc: "Bounds Safe!", tip: "Always limit written bytes." }
    ],
    JavaExpert: [
      { q: "Java source (.java) compiles into?", a: "JVM bytecode", w: ["Raw x86 exe", "HTML page", "JSON map"], npc: "Bytecode!", tip: "Portable VM format." },
      { q: "Compare two String contents in Java?", a: ".equals()", w: ["==", "hash()", "clone()"], npc: ".equals()!", tip: "== compares references." },
      { q: "volatile guarantees across threads?", a: "Visibility", w: ["Atomic ++", "Deadlock fix", "GC pause 0"], npc: "Fresh Read!", tip: "Reads main memory, not atomic." },
      { q: "Fastest key-value lookup average?", a: "HashMap", w: ["ArrayList scan", "LinkedList", "Stack"], npc: "O(1) Hash!", tip: "Hashed bucket lookup." },
      { q: "Prevent two-thread deadlock order?", a: "Global lock order", w: ["More threads", "Sleep(1)", "Catch Error"], npc: "Order Locks!", tip: "Break circular wait." }
    ]
  };
})();
