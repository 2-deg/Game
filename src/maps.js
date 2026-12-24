/* Crownvale — Sunlit Island Map, Building/Unit Catalog, Perks & 5 Raidable Enemy Fortresses */
(function (root) {
  "use strict";

  const COLS = 16;
  const ROWS = 10;

  // Terrain codes: 'W' = water, 'G' = grass, 'R' = stone road, 'T' = pine tree decor, 'S' = enemy spawn dock
  const HOME_GRID = [
    "WWWWWWWSWWWWWWWW",
    "WWGGGGGRGGGGGGWW",
    "WGGGGTGRGGGTGGGW",
    "WGGGGGGRGGGGGGGW",
    "SGRRRRRRRRRRRRGS",
    "WGGGGGGRGGGGGGGW",
    "WGGGGTGRGGGTGGGW",
    "WGGGGGGRGGGGGGGW",
    "WWGGGGGRGGGGGGWW",
    "WWWWWWWSWWWWWWWW"
  ];

  // Building definitions (real costs, real stats, Lv 1 -> 4 progression!)
  const BUILDINGS = {
    keep: {
      id: "keep", name: "Keep", ico: "🏰", cost: 0, maxLv: 5,
      hp: [260, 380, 540, 740, 1000],
      cps: [3, 6, 11, 18, 28],
      upCost: [0, 120, 260, 480, 820],
      desc: "Heart of your realm. Upgrades boost HP, gold/s & unlock power."
    },
    mine: {
      id: "mine", name: "Gold Mine", ico: "⛏", cost: 45, maxLv: 4,
      hp: [95, 145, 210, 300],
      cps: [4, 9, 17, 29],
      dropVal: [8, 16, 28, 46],
      upCost: [0, 65, 145, 270],
      desc: "Spawns sparkling gold coins + passive gold/s."
    },
    archer: {
      id: "archer", name: "Archer Tower", ico: "🏹", cost: 55, maxLv: 4,
      hp: [110, 165, 235, 320],
      dmg: [14, 23, 35, 50],
      range: [3.9, 4.3, 4.7, 5.2],
      rate: [0.85, 0.72, 0.62, 0.52],
      upCost: [0, 75, 165, 300],
      desc: "Fast long-range arrows. Shreds raiders & archers."
    },
    cannon: {
      id: "cannon", name: "Cannon", ico: "💣", cost: 85, maxLv: 4,
      hp: [130, 195, 275, 380],
      dmg: [28, 44, 66, 95],
      splash: [1.15, 1.35, 1.55, 1.8],
      range: [3.4, 3.7, 4.0, 4.4],
      rate: [1.55, 1.35, 1.18, 1.0],
      upCost: [0, 105, 225, 390],
      desc: "Heavy splash cannonballs. Crushes grouped armies."
    },
    barracks: {
      id: "barracks", name: "Barracks", ico: "🛡", cost: 75, maxLv: 4,
      hp: [135, 200, 285, 390],
      squadSize: [2, 3, 3, 4],
      spawnRate: [11, 9.5, 8, 6.5],
      upCost: [0, 95, 200, 350],
      desc: "Deploys Knight defenders to hold the lane!"
    },
    wall: {
      id: "wall", name: "Stone Wall", ico: "🧱", cost: 20, maxLv: 4,
      hp: [160, 260, 400, 600],
      upCost: [0, 35, 75, 145],
      desc: "Blocks & reroutes enemy A* paths into kill zones."
    }
  };

  // Player trainable / raidable unit stats
  const UNITS = {
    hero:   { id: "hero",   name: "Commander", ico: "👑", cost: 0,  hp: 210, dmg: 26, range: 1.05, rate: 0.62, speed: 3.1, color: "#2d7ff9", accent: "#ffd24a", radius: 0.38 },
    knight: { id: "knight", name: "Knight",    ico: "⚔", cost: 35, hp: 105, dmg: 16, range: 0.85, rate: 0.85, speed: 2.05, color: "#2f6fd6", accent: "#e8eef7", radius: 0.30 },
    archer: { id: "archer", name: "Archer",    ico: "🏹", cost: 40, hp: 58,  dmg: 18, range: 3.35, rate: 0.92, speed: 2.15, color: "#2e9c63", accent: "#f2c14e", radius: 0.27 },
    giant:  { id: "giant",  name: "Golem",     ico: "🛡", cost: 75, hp: 280, dmg: 26, range: 0.95, rate: 1.25, speed: 1.45, color: "#69778f", accent: "#ffd166", radius: 0.44, siege: 1.8 },
    mage:   { id: "mage",   name: "Pyromage",  ico: "🔥", cost: 65, hp: 64,  dmg: 32, range: 3.05, rate: 1.32, speed: 1.85, color: "#7b43c9", accent: "#ff9b42", radius: 0.29, splash: 1.0 }
  };

  // Enemy wave archetypes
  const ENEMIES = {
    goblin: { id: "goblin", name: "Raider",   hp: 46,  dmg: 9,  range: 0.72, rate: 0.72, speed: 2.25, gold: 10, color: "#d64545", accent: "#ffd166", radius: 0.25 },
    brute:  { id: "brute",  name: "Bruiser",  hp: 135, dmg: 19, range: 0.85, rate: 1.15, speed: 1.42, gold: 22, color: "#8f2d3b", accent: "#d9822b", radius: 0.37 },
    archer: { id: "archer", name: "Crossbow", hp: 55,  dmg: 14, range: 3.0,  rate: 1.08, speed: 1.82, gold: 16, color: "#b33a5c", accent: "#ffe08a", radius: 0.27 },
    bomber: { id: "bomber", name: "Sapper",   hp: 68,  dmg: 36, range: 0.85, rate: 1.5,  speed: 1.9,  gold: 20, color: "#4d3448", accent: "#ff7847", radius: 0.29, siege: 2.2 },
    boss:   { id: "boss",   name: "Warlord",  hp: 580, dmg: 38, range: 1.05, rate: 1.1,  speed: 1.25, gold: 160, color: "#4d1422", accent: "#ffca3a", radius: 0.50, siege: 1.6 }
  };

  // Between-wave Roguelike Perks
  const PERKS = [
    { id: "mine_boost",  ico: "💰", name: "Golden Veins",   desc: "+40% Gold from all Mines & kills." },
    { id: "twin_arrow",  ico: "🏹", name: "Twin Volleys",   desc: "Archer Towers fire an extra arrow." },
    { id: "big_boom",    ico: "💥", name: "Mega Shells",    desc: "+45% Cannon & Mage splash damage." },
    { id: "swift_army",  ico: "⚡", name: "Battle Drums",   desc: "+25% Hero & Knight attack speed." },
    { id: "iron_keep",   ico: "🏰", name: "Fortify Keep",   desc: "Full heal Keep & +120 Max HP." },
    { id: "coin_magnet", ico: "🧲", name: "Royal Magnet",   desc: "Auto-collect all dropped gold faster." },
    { id: "crit_blade",  ico: "⚔", name: "Royal Edge",     desc: "+30% Hero & Squad damage + Crits." },
    { id: "war_chest",   ico: "🎁", name: "Tax Tribute",    desc: "Instant +160 Gold & +8 Gems!" }
  ];

  // 5 Raidable Enemy Fortresses (True Clash-of-Clans-style drop-and-raid!)
  const RAID_BASES = [
    {
      id: "r1", name: "Oakwatch Camp", diff: "EASY", rewardGold: 180, rewardGems: 10,
      grid: [
        "WWWWWWWWWWWWWWWW",
        "WWGGGGGGGGGGGGWW",
        "WGGGGGGGGGGGGGGW",
        "WGGGGRRRRRRGGGGW",
        "WGGGGRGGGGRGGGGW",
        "WGGGGRGGGGRGGGGW",
        "WGGGGRRRRRRGGGGW",
        "WGGGGGGGGGGGGGGW",
        "WWGGGGGGGGGGGGWW",
        "WWWWWWWWWWWWWWWW"
      ],
      buildings: [
        { type: "keep",   x: 7, y: 4, lv: 1 },
        { type: "mine",   x: 6, y: 5, lv: 1 },
        { type: "mine",   x: 9, y: 5, lv: 1 },
        { type: "archer", x: 9, y: 4, lv: 1 },
        { type: "wall",   x: 5, y: 4, lv: 1 },
        { type: "wall",   x: 5, y: 5, lv: 1 }
      ],
      guards: [{ type: "goblin", x: 8, y: 4 }, { type: "goblin", x: 6, y: 4 }]
    },
    {
      id: "r2", name: "Timber Fort", diff: "MEDIUM", rewardGold: 340, rewardGems: 16,
      grid: [
        "WWWWWWWWWWWWWWWW",
        "WWGGGGGGGGGGGGWW",
        "WGGGGGRRRRGGGGGW",
        "WGGGGGRGGRGGGGGW",
        "WGGGGRRRRRRGGGGW",
        "WGGGGGRGGRGGGGGW",
        "WGGGGGRRRRGGGGGW",
        "WGGGGGGGGGGGGGGW",
        "WWGGGGGGGGGGGGWW",
        "WWWWWWWWWWWWWWWW"
      ],
      buildings: [
        { type: "keep",   x: 7, y: 4, lv: 2 },
        { type: "archer", x: 6, y: 3, lv: 1 },
        { type: "archer", x: 9, y: 5, lv: 1 },
        { type: "mine",   x: 9, y: 3, lv: 2 },
        { type: "mine",   x: 6, y: 5, lv: 2 },
        { type: "wall",   x: 5, y: 3, lv: 1 }, { type: "wall", x: 5, y: 4, lv: 1 }, { type: "wall", x: 5, y: 5, lv: 1 },
        { type: "wall",   x: 10, y: 3, lv: 1 }, { type: "wall", x: 10, y: 4, lv: 1 }, { type: "wall", x: 10, y: 5, lv: 1 }
      ],
      guards: [{ type: "goblin", x: 7, y: 3 }, { type: "archer", x: 8, y: 5 }, { type: "brute", x: 8, y: 4 }]
    },
    {
      id: "r3", name: "Iron Bastion", diff: "HARD", rewardGold: 560, rewardGems: 24,
      grid: [
        "WWWWWWWWWWWWWWWW",
        "WWGGGGGGGGGGGGWW",
        "WGGGGGGGGGGGGGGW",
        "WGGGGRRRRRRGGGGW",
        "WGGGGRGGGGRGGGGW",
        "WGGGGRGGGGRGGGGW",
        "WGGGGRRRRRRGGGGW",
        "WGGGGGGGGGGGGGGW",
        "WWGGGGGGGGGGGGWW",
        "WWWWWWWWWWWWWWWW"
      ],
      buildings: [
        { type: "keep",   x: 7, y: 4, lv: 3 },
        { type: "cannon", x: 6, y: 4, lv: 2 },
        { type: "archer", x: 9, y: 3, lv: 2 },
        { type: "archer", x: 9, y: 5, lv: 2 },
        { type: "mine",   x: 8, y: 3, lv: 2 },
        { type: "mine",   x: 7, y: 5, lv: 2 },
        { type: "wall",   x: 5, y: 3, lv: 2 }, { type: "wall", x: 5, y: 4, lv: 2 }, { type: "wall", x: 5, y: 5, lv: 2 },
        { type: "wall",   x: 6, y: 2, lv: 2 }, { type: "wall", x: 7, y: 2, lv: 2 }, { type: "wall", x: 8, y: 2, lv: 2 }
      ],
      guards: [{ type: "brute", x: 6, y: 5 }, { type: "brute", x: 8, y: 4 }, { type: "archer", x: 9, y: 4 }, { type: "goblin", x: 7, y: 3 }]
    },
    {
      id: "r4", name: "Sunfire Citadel", diff: "EXPERT", rewardGold: 880, rewardGems: 35,
      grid: [
        "WWWWWWWWWWWWWWWW",
        "WWGGGGGGGGGGGGWW",
        "WGGGGRRRRRRGGGGW",
        "WGGGGRGGGGRGGGGW",
        "WGGGGRGGGGRGGGGW",
        "WGGGGRGGGGRGGGGW",
        "WGGGGRRRRRRGGGGW",
        "WGGGGGGGGGGGGGGW",
        "WWGGGGGGGGGGGGWW",
        "WWWWWWWWWWWWWWWW"
      ],
      buildings: [
        { type: "keep",   x: 7, y: 4, lv: 4 },
        { type: "cannon", x: 6, y: 3, lv: 2 },
        { type: "cannon", x: 9, y: 5, lv: 2 },
        { type: "archer", x: 9, y: 3, lv: 3 },
        { type: "archer", x: 6, y: 5, lv: 3 },
        { type: "mine",   x: 7, y: 3, lv: 3 },
        { type: "mine",   x: 8, y: 5, lv: 3 },
        { type: "wall",   x: 5, y: 2, lv: 2 }, { type: "wall", x: 5, y: 3, lv: 2 }, { type: "wall", x: 5, y: 4, lv: 2 }, { type: "wall", x: 5, y: 5, lv: 2 },
        { type: "wall",   x: 10, y: 2, lv: 2 }, { type: "wall", x: 10, y: 3, lv: 2 }, { type: "wall", x: 10, y: 4, lv: 2 }, { type: "wall", x: 10, y: 5, lv: 2 }
      ],
      guards: [{ type: "brute", x: 7, y: 5 }, { type: "brute", x: 8, y: 3 }, { type: "archer", x: 8, y: 4 }, { type: "bomber", x: 6, y: 4 }]
    },
    {
      id: "r5", name: "Emperor's Crown", diff: "BOSS", rewardGold: 1600, rewardGems: 60,
      grid: [
        "WWWWWWWWWWWWWWWW",
        "WWGGGGGGGGGGGGWW",
        "WGGGGRRRRRRGGGGW",
        "WGGGGRGGGGRGGGGW",
        "WGGGGRGGGGRGGGGW",
        "WGGGGRGGGGRGGGGW",
        "WGGGGRRRRRRGGGGW",
        "WGGGGGGGGGGGGGGW",
        "WWGGGGGGGGGGGGWW",
        "WWWWWWWWWWWWWWWW"
      ],
      buildings: [
        { type: "keep",   x: 7, y: 4, lv: 5 },
        { type: "cannon", x: 6, y: 3, lv: 3 },
        { type: "cannon", x: 9, y: 3, lv: 3 },
        { type: "cannon", x: 6, y: 5, lv: 3 },
        { type: "archer", x: 9, y: 5, lv: 4 },
        { type: "archer", x: 8, y: 2, lv: 3 },
        { type: "mine",   x: 7, y: 3, lv: 4 },
        { type: "mine",   x: 7, y: 5, lv: 4 },
        { type: "wall",   x: 5, y: 3, lv: 3 }, { type: "wall", x: 5, y: 4, lv: 3 }, { type: "wall", x: 5, y: 5, lv: 3 },
        { type: "wall",   x: 10, y: 3, lv: 3 }, { type: "wall", x: 10, y: 4, lv: 3 }, { type: "wall", x: 10, y: 5, lv: 3 }
      ],
      guards: [{ type: "boss", x: 8, y: 4 }, { type: "brute", x: 6, y: 4 }, { type: "archer", x: 9, y: 4 }, { type: "archer", x: 7, y: 2 }]
    }
  ];

  // Rarity tiers inspired by Brainrot Royale / Brawl Stars Starr Drops
  const RARITIES = {
    common:    { id: "common",    label: "COMMON",    color: "#94a3b8", glow: "rgba(148,163,184,0.45)", sell: 35,  weight: 42 },
    rare:      { id: "rare",      label: "RARE",      color: "#38bdf8", glow: "rgba(56,189,248,0.55)",  sell: 90,  weight: 28 },
    epic:      { id: "epic",      label: "EPIC",      color: "#a855f7", glow: "rgba(168,85,247,0.62)",  sell: 210, weight: 16 },
    crystal:   { id: "crystal",   label: "CRYSTAL",   color: "#22d3ee", glow: "rgba(34,211,238,0.75)",  sell: 420, weight: 8  },
    mythic:    { id: "mythic",    label: "MYTHIC",    color: "#f43f5e", glow: "rgba(244,63,94,0.82)",   sell: 850, weight: 4.5 },
    prismatic: { id: "prismatic", label: "PRISMATIC", color: "#facc15", glow: "rgba(250,204,21,0.95)",  sell: 1800, weight: 1.5 }
  };

  // Collectible Relic Guardians placed on live island pedestals (earn real Gold/s + stealable in Raids!)
  const GUARDIANS = [
    { id: "slime_gold",   name: "Coin Slime",      ico: "🫧", rar: "common",    cps: 4  },
    { id: "owl_scout",    name: "Scout Owl",       ico: "🦉", rar: "common",    cps: 6  },
    { id: "fox_spark",    name: "Spark Fox",       ico: "🦊", rar: "rare",      cps: 12 },
    { id: "turtle_iron",  name: "Shell Titan",     ico: "🐢", rar: "rare",      cps: 15 },
    { id: "wolf_storm",   name: "Storm Wolf",      ico: "🐺", rar: "epic",      cps: 28 },
    { id: "golem_amber",  name: "Amber Golem",     ico: "🗿", rar: "epic",      cps: 34 },
    { id: "stag_frost",   name: "Crystal Stag",    ico: "🦌", rar: "crystal",   cps: 62 },
    { id: "cobra_jade",   name: "Prism Cobra",     ico: "🐍", rar: "crystal",   cps: 74 },
    { id: "phoenix_sun",  name: "Sun Phoenix",     ico: "🔥", rar: "mythic",    cps: 140 },
    { id: "lion_crown",   name: "Crown Lion",      ico: "🦁", rar: "mythic",    cps: 165 },
    { id: "dragon_prism", name: "Prismatic Drake", ico: "🐉", rar: "prismatic", cps: 320 },
    { id: "uni_star",     name: "Star Sovereign",  ico: "🦄", rar: "prismatic", cps: 410 }
  ];

  // Weapon Evolutions (inspired by Stick War: Legacy & BGMI Brainrot Lv.1->25 weapons!)
  const WEAPONS = [
    { id: "iron",      name: "Iron Blade",       ico: "🗡",  cost: 0,    dmg: 0,   range: 0,    color: "#e2e8f0", desc: "Starter steel sword." },
    { id: "sunforge",  name: "Sunforged Sword",  ico: "⚔",  cost: 120,  dmg: 14,  range: 0.15, color: "#ffd24a", desc: "+14 DMG • Golden glow." },
    { id: "thunder",   name: "Thunder Halberd",  ico: "🔱", cost: 310,  dmg: 30,  range: 0.30, color: "#38e1ff", desc: "+30 DMG • Longer reach." },
    { id: "crystal",   name: "Crystal Katana",   ico: "💠", cost: 680,  dmg: 54,  range: 0.42, color: "#22d3ee", desc: "+54 DMG • Fast slashes." },
    { id: "dragon",    name: "Dragon Blade",     ico: "🔥", cost: 1400, dmg: 90,  range: 0.55, color: "#ff5c6c", desc: "+90 DMG • Fiery cleave." },
    { id: "prismatic", name: "Prismatic Edge",   ico: "🌈", cost: 2800, dmg: 150, range: 0.72, color: "#fde047", desc: "+150 DMG • Mythic aura!" }
  ];

  // Unlockable Commander Hero Skins
  const SKINS = [
    { id: "royal",    name: "Royal Guard",     body: "#2d7ff9", cape: "#e63946", costGems: 0,  bonus: "+0% Gold" },
    { id: "gold",     name: "Gold Champion",   body: "#f59e0b", cape: "#fff3b0", costGems: 35, bonus: "+15% Gold", goldMult: 0.15 },
    { id: "frost",    name: "Crystal Frost",   body: "#06b6d4", cape: "#cffafe", costGems: 60, bonus: "+25% Gold", goldMult: 0.25 },
    { id: "warlord",  name: "Crimson Warlord", body: "#be123c", cape: "#1e1b4b", costGems: 95, bonus: "+20% DMG",  dmgMult: 0.20 },
    { id: "prism",    name: "Prismatic King",  body: "#8b5cf6", cape: "#fde047", costGems: 150, bonus: "+50% Gold & DMG", goldMult: 0.50, dmgMult: 0.50 }
  ];

  // Trophy Road (Clash Royale / Brawl Stars viral progression bar!)
  const TROPHY_ROAD = [
    { id: "tr1", trophies: 20,   ico: "🪙", label: "+150 Gold",      gold: 150, gems: 0,  drop: false },
    { id: "tr2", trophies: 55,   ico: "🎁", label: "Free Drop!",     gold: 0,   gems: 5,  drop: true  },
    { id: "tr3", trophies: 100,  ico: "💎", label: "+25 Gems",       gold: 100, gems: 25, drop: false },
    { id: "tr4", trophies: 165,  ico: "🦌", label: "Crystal Stag!",  gold: 0,   gems: 0,  guardian: "stag_frost" },
    { id: "tr5", trophies: 250,  ico: "🎁", label: "Epic Drop!",     gold: 250, gems: 15, drop: true, minRar: "epic" },
    { id: "tr6", trophies: 360,  ico: "🔥", label: "Sun Phoenix!",   gold: 0,   gems: 20, guardian: "phoenix_sun" },
    { id: "tr7", trophies: 500,  ico: "💎", label: "+60 Gems",       gold: 500, gems: 60, drop: false },
    { id: "tr8", trophies: 700,  ico: "🐉", label: "Prismatic Drake!", gold: 0, gems: 30, guardian: "dragon_prism" }
  ];

  // Rotating 90-second Live Events (Steal a Brainrot / Brawl Stars event hype!)
  const EVENTS = [
    { id: "gold_rush",   ico: "💰", name: "2× GOLD RUSH",     desc: "Double Gold from mines & kills!" },
    { id: "luck_surge",  ico: "✨", name: "CRYSTAL LUCK!",    desc: "Higher Crystal/Mythic drop odds!" },
    { id: "battle_fury", ico: "⚡", name: "RAPID FIRE!",      desc: "Towers & units attack 35% faster!" }
  ];

  // 4 Collector Pedestal coordinates right on open grass flanking the Keep
  const PEDESTAL_SPOTS = [
    { x: 6, y: 2 }, { x: 8, y: 2 }, { x: 6, y: 6 }, { x: 8, y: 6 }
  ];

  // Dynamic enemy wave generator
  function makeWave(waveNum) {
    const spawns = [];
    const totalCount = 5 + waveNum * 3;
    const lanes = [
      { x: 0.4, y: 4.5 }, { x: 15.6, y: 4.5 }, { x: 7.5, y: 0.4 }, { x: 7.5, y: 9.6 }
    ];
    const activeLanes = waveNum === 1 ? [lanes[0], lanes[1]] : (waveNum === 2 ? [lanes[0], lanes[1], lanes[2]] : lanes);
    for (let i = 0; i < totalCount; i++) {
      let type = "goblin";
      const r = Math.random();
      if (waveNum >= 3 && r < 0.24) type = "archer";
      if (waveNum >= 2 && r >= 0.24 && r < 0.42) type = "brute";
      if (waveNum >= 4 && r >= 0.42 && r < 0.56) type = "bomber";
      const lane = activeLanes[i % activeLanes.length];
      spawns.push({ type, x: lane.x, y: lane.y, delay: i * Math.max(0.32, 0.85 - waveNum * 0.05) });
    }
    if (waveNum % 3 === 0) {
      spawns.push({ type: "boss", x: activeLanes[0].x, y: activeLanes[0].y, delay: 1.8 });
    }
    return { spawns, activeLanes };
  }

  // Assign a stealable Guardian relic to each Raid Fortress!
  const RAID_LOOT_GUARDIANS = { r1: "fox_spark", r2: "wolf_storm", r3: "stag_frost", r4: "phoenix_sun", r5: "dragon_prism" };
  RAID_BASES.forEach((b) => { b.stealGuardian = RAID_LOOT_GUARDIANS[b.id] || "fox_spark"; });

  root.CV_MAPS = { COLS, ROWS, HOME_GRID, BUILDINGS, UNITS, ENEMIES, PERKS, RAID_BASES, RARITIES, GUARDIANS, WEAPONS, SKINS, TROPHY_ROAD, EVENTS, PEDESTAL_SPOTS, makeWave };
})(window);
