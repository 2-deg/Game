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

  // Building definitions (real costs, visible Lv.1 -> 5 architectural evolution, damage types & synergies!)
  const BUILDINGS = {
    keep: {
      id: "keep", name: "Keep", ico: "🏰", cost: 0, maxLv: 5,
      hp: [360, 520, 740, 1020, 1420],
      cps: [3, 6, 11, 18, 28],
      upCost: [0, 150, 360, 720, 1350],
      desc: "Heart of your realm. Evolves your courtyard, HP & kingdom era."
    },
    mine: {
      id: "mine", name: "Gold Mine", ico: "⛏", cost: 50, maxLv: 5,
      hp: [95, 145, 220, 320, 450],
      cps: [3, 7, 14, 24, 38],
      dropVal: [7, 14, 24, 38, 56],
      upCost: [0, 85, 195, 390, 760],
      desc: "Spawns gleaming ore coins + steady treasury income."
    },
    archer: {
      id: "archer", name: "Archer Tower", ico: "🏹", cost: 60, maxLv: 5, dmgType: "pierce",
      hp: [115, 175, 260, 360, 500],
      dmg: [15, 24, 38, 56, 80],
      range: [3.8, 4.2, 4.6, 5.0, 5.4],
      rate: [0.84, 0.72, 0.60, 0.50, 0.44],
      upCost: [0, 95, 220, 420, 820],
      desc: "Anti-air & piercing arrows. Branches at Lv.3 into Marksman or Volley!"
    },
    cannon: {
      id: "cannon", name: "Cannon", ico: "💣", cost: 90, maxLv: 5, dmgType: "siege",
      hp: [140, 210, 300, 420, 580],
      dmg: [30, 48, 74, 108, 152],
      splash: [1.18, 1.38, 1.58, 1.82, 2.05],
      range: [3.4, 3.7, 4.0, 4.3, 4.6],
      rate: [1.55, 1.35, 1.18, 1.0, 0.88],
      upCost: [0, 125, 280, 520, 960],
      desc: "Ground splash artillery. Branches at Lv.3 into Mortar or Sky Shrapnel!"
    },
    arcane: {
      id: "arcane", name: "Arcane Spire", ico: "✦", cost: 115, maxLv: 5, dmgType: "magic",
      hp: [110, 165, 240, 340, 480],
      dmg: [22, 34, 52, 78, 112],
      range: [3.5, 3.8, 4.2, 4.5, 4.8],
      rate: [1.15, 1.0, 0.88, 0.76, 0.68],
      upCost: [0, 150, 320, 580, 1080],
      desc: "Melts iron shields & armor. Branches at Lv.3 into Glacier or Tempest!"
    },
    shrine: {
      id: "shrine", name: "Healing Shrine", ico: "✚", cost: 100, maxLv: 4,
      hp: [120, 180, 260, 360],
      heal: [16, 28, 44, 66],
      range: [3.4, 3.8, 4.2, 4.6],
      rate: [2.2, 1.9, 1.65, 1.4],
      upCost: [0, 130, 280, 520],
      desc: "Pulses restorative light onto nearby Hero, Knights & Keep."
    },
    barracks: {
      id: "barracks", name: "Barracks", ico: "🛡", cost: 80, maxLv: 5,
      hp: [145, 220, 315, 440, 610],
      squadSize: [2, 3, 3, 4, 5],
      spawnRate: [11, 9.2, 7.8, 6.4, 5.2],
      upCost: [0, 115, 250, 480, 900],
      desc: "Trains Knight defenders who hold formation along roads!"
    },
    academy: {
      id: "academy", name: "Academy", ico: "📖", cost: 130, maxLv: 3,
      hp: [125, 190, 280],
      cps: [2, 5, 10],
      upCost: [0, 220, 480],
      desc: "Unlocks kingdom Research tech & boosts tower range aura."
    },
    trap: {
      id: "trap", name: "Frost Trap", ico: "❄", cost: 40, maxLv: 3, dmgType: "frost",
      hp: [80, 120, 175],
      dmg: [24, 42, 68],
      splash: [1.35, 1.55, 1.75],
      rate: [6.0, 5.0, 4.2],
      upCost: [0, 75, 155],
      desc: "Triggerable rune snare on grass/road edges that slows raiders!"
    },
    wall: {
      id: "wall", name: "Stone Wall", ico: "🧱", cost: 22, maxLv: 5,
      hp: [170, 280, 430, 650, 960],
      upCost: [0, 45, 95, 190, 380],
      desc: "Auto-connects to neighbors & reroutes enemy A* paths into kill zones."
    },
    hero_tile: {
      id: "hero_tile", name: "Hero Platform", ico: "⚔", cost: 110, maxLv: 3,
      hp: [9999, 9999, 9999],
      guardRadius: [3.2, 3.8, 4.4],
      heroHpBonus: [0.08, 0.20, 0.36],
      heroDmgBonus: [0.05, 0.14, 0.26],
      upCost: [0, 140, 320],
      desc: "Stone bastion tile! Assign a Hero to guard this perimeter & return after combat."
    }
  };

  // 6 Unlockable Playable Super-Heroes (each with unique attack, active skill, & unlock requirement!)
  const HEROES = [
    {
      id: "commander", name: "Commander", ico: "👑", unlockType: "free", cost: 0,
      hp: 240, dmg: 28, range: 1.1, rate: 0.60, speed: 3.15,
      color: "#2d7ff9", accent: "#ffd24a", radius: 0.39,
      skillName: "WHIRLWIND", skillIco: "⚡", skillDesc: "Spin slash AoE around hero.",
      attackKind: "melee", tag: "STARTER"
    },
    {
      id: "valkyrie", name: "Flame Valkyrie", ico: "🔥", unlockType: "gold", cost: 650,
      hp: 320, dmg: 44, range: 1.25, rate: 0.48, speed: 3.65,
      color: "#f97316", accent: "#fde047", radius: 0.39,
      skillName: "INFERNO SPIN", skillIco: "💥", skillDesc: "Massive blazing cleave + burn!",
      attackKind: "melee_fire", tag: "RARE HERO"
    },
    {
      id: "frostmage", name: "Frost Archmage", ico: "❄️", unlockType: "gold", cost: 1400, costGems: 45,
      hp: 230, dmg: 48, range: 3.9, rate: 0.68, speed: 3.0,
      color: "#06b6d4", accent: "#cffafe", radius: 0.38,
      skillName: "BLIZZARD", skillIco: "❄️", skillDesc: "Freezes & slows ALL nearby foes!",
      attackKind: "frost", splash: 1.25, tag: "EPIC HERO"
    },
    {
      id: "titan", name: "Storm Titan", ico: "⚡", unlockType: "gold", cost: 2800, costGems: 80,
      hp: 680, dmg: 64, range: 1.35, rate: 0.85, speed: 2.55,
      color: "#475569", accent: "#38bdf8", radius: 0.50, siege: 1.8,
      skillName: "QUAKE SLAM", skillIco: "🌩", skillDesc: "Giant shockwave stuns & crushes!",
      attackKind: "melee", splash: 1.1, tag: "CRYSTAL HERO"
    },
    {
      id: "phoenix", name: "Phoenix Queen", ico: "☀️", unlockType: "trophy", cost: 160, costGems: 110,
      hp: 390, dmg: 76, range: 4.3, rate: 0.58, speed: 3.55, flying: true,
      color: "#e11d48", accent: "#fde047", radius: 0.41,
      skillName: "SOLAR NOVA", skillIco: "☀️", skillDesc: "Burns enemies & heals Keep +80!",
      attackKind: "fire", splash: 1.4, tag: "MYTHIC HERO"
    },
    {
      id: "dragonlord", name: "Dragonlord", ico: "🐉", unlockType: "gold", cost: 5500, costGems: 170,
      hp: 860, dmg: 115, range: 4.5, rate: 0.52, speed: 3.7, flying: true,
      color: "#4c1d95", accent: "#facc15", radius: 0.49, siege: 2.0,
      skillName: "DRAGON RAIN", skillIco: "☄️", skillDesc: "Drops 5 meteors across the map!",
      attackKind: "fire", splash: 1.8, tag: "PRISMATIC"
    }
  ];

  // Player trainable / raidable unit stats
  const UNITS = {
    hero:   { id: "hero",   name: "Commander", ico: "👑", cost: 0,  hp: 240, dmg: 28, range: 1.1, rate: 0.60, speed: 3.15, color: "#2d7ff9", accent: "#ffd24a", radius: 0.39 },
    knight: { id: "knight", name: "Knight",    ico: "⚔", cost: 35, hp: 110, dmg: 17, range: 0.85, rate: 0.85, speed: 2.1, color: "#2f6fd6", accent: "#e8eef7", radius: 0.30 },
    archer: { id: "archer", name: "Archer",    ico: "🏹", cost: 40, hp: 62,  dmg: 20, range: 2.95, rate: 0.90, speed: 2.2, color: "#2e9c63", accent: "#f2c14e", radius: 0.27 },
    giant:  { id: "giant",  name: "Golem",     ico: "🛡", cost: 75, hp: 310, dmg: 29, range: 0.95, rate: 1.22, speed: 1.5, color: "#69778f", accent: "#ffd166", radius: 0.44, siege: 1.8 },
    mage:   { id: "mage",   name: "Pyromage",  ico: "🔥", cost: 65, hp: 70,  dmg: 35, range: 2.65, rate: 1.28, speed: 1.9, color: "#7b43c9", accent: "#ff9b42", radius: 0.29, splash: 1.1 }
  };

  // Diverse enemy wave archetypes with armor, shields, healing, flying, summoning, elemental resistances & multi-phase bosses!
  const ENEMIES = {
    scout:       { id: "scout",       name: "Reef Scout",    hp: 40,   dmg: 9,  range: 0.70, rate: 0.62, speed: 3.05, gold: 10,  color: "#0d9488", accent: "#fde047", radius: 0.22 },
    goblin:      { id: "goblin",      name: "Raider",        hp: 58,   dmg: 11, range: 0.72, rate: 0.70, speed: 2.35, gold: 12,  color: "#d64545", accent: "#ffd166", radius: 0.25 },
    shield:      { id: "shield",      name: "Shieldbearer",  hp: 155,  dmg: 14, range: 0.80, rate: 1.05, speed: 1.55, gold: 24,  color: "#475569", accent: "#cbd5e1", radius: 0.34, shield: true, resist: { physical: 0.48, pierce: 0.35 } },
    brute:       { id: "brute",       name: "Bruiser",       hp: 180,  dmg: 23, range: 0.85, rate: 1.12, speed: 1.48, gold: 28,  color: "#8f2d3b", accent: "#d9822b", radius: 0.37, armor: 0.18 },
    archer:      { id: "archer",      name: "Crossbow",      hp: 72,   dmg: 17, range: 3.05, rate: 1.02, speed: 1.88, gold: 20,  color: "#b33a5c", accent: "#ffe08a", radius: 0.27 },
    healer:      { id: "healer",      name: "Tide Priest",   hp: 125,  dmg: 12, range: 2.90, rate: 1.45, speed: 1.65, gold: 34,  color: "#15803d", accent: "#bbf7d0", radius: 0.30, healer: true },
    bomber:      { id: "bomber",      name: "Sapper",        hp: 90,   dmg: 44, range: 0.85, rate: 1.38, speed: 2.08, gold: 26,  color: "#4d3448", accent: "#ff7847", radius: 0.29, siege: 2.4 },
    elemental:   { id: "elemental",   name: "Ember Spirit",  hp: 190,  dmg: 28, range: 2.40, rate: 1.12, speed: 1.82, gold: 44,  color: "#ea580c", accent: "#fef08a", radius: 0.33, resist: { fire: 0.65, frost: -0.45 } },
    necromancer: { id: "necromancer", name: "Necromancer",   hp: 215,  dmg: 26, range: 3.15, rate: 1.35, speed: 1.5,  gold: 54,  color: "#3b175c", accent: "#c084fc", radius: 0.34, summoner: true },
    juggernaut:  { id: "juggernaut",  name: "Juggernaut",    hp: 490,  dmg: 44, range: 0.98, rate: 1.25, speed: 1.22, gold: 82,  color: "#27272a", accent: "#f43f5e", radius: 0.45, siege: 1.9, splash: 1.0, armor: 0.35, resist: { pierce: 0.3, magic: -0.25 } },
    wyrm:        { id: "wyrm",        name: "Sky Wyrm",      hp: 225,  dmg: 32, range: 2.75, rate: 1.05, speed: 2.15, gold: 66,  color: "#0f766e", accent: "#fb923c", radius: 0.36, flying: true },
    boss:        { id: "boss",        name: "Warlord Ironfang", hp: 920,  dmg: 44, range: 1.10, rate: 1.12, speed: 1.30, gold: 240, color: "#4d1422", accent: "#ffca3a", radius: 0.54, siege: 1.8, armor: 0.18, isBoss: true, bossKind: "warlord" },
    titan_boss:  { id: "titan_boss",  name: "Emperor Titan",    hp: 3600, dmg: 40, range: 1.32, rate: 1.44, speed: 1.05, gold: 560, color: "#1e0b2e", accent: "#f43f5e", radius: 0.64, siege: 1.6, summoner: true, splash: 1.18, armor: 0.16, resist: { frost: -0.35, magic: -0.22 }, isBoss: true, bossKind: "titan" }
  };

  const QUESTS = [
    { id: "q_wave",   title: "Clear 2 Waves",      stat: "wavesCleared", target: 2, gold: 280, gems: 15 },
    { id: "q_raid",   title: "Win 1 Fortress Raid", stat: "raidsWon",    target: 1, gold: 320, gems: 18 },
    { id: "q_kill",   title: "Defeat 25 Enemies",   stat: "kills",       target: 25, gold: 250, gems: 12 },
    { id: "q_drop",   title: "Open 2 Drops",        stat: "dropsOpened", target: 2, gold: 300, gems: 15 },
    { id: "q_boss",   title: "Slay 1 Boss",         stat: "bossKills",   target: 1, gold: 500, gems: 25 },
    { id: "q_hero",   title: "Unlock a New Hero",   stat: "heroesUnlocked", target: 1, gold: 600, gems: 30 }
  ];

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
      id: "r1", name: "Oakwatch Camp", diff: "EASY", rewardGold: 240, rewardGems: 10, rewardTrophies: 21, hpMult: 1.75,
      defaultCap: 9,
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
        { type: "keep",   x: 7, y: 4, lv: 2 },
        { type: "mine",   x: 6, y: 5, lv: 1 },
        { type: "mine",   x: 9, y: 5, lv: 1 },
        { type: "archer", x: 9, y: 4, lv: 1 },
        { type: "archer", x: 6, y: 3, lv: 1 },
        { type: "cannon", x: 8, y: 3, lv: 1 },
        { type: "wall",   x: 5, y: 3, lv: 1 },
        { type: "wall",   x: 5, y: 4, lv: 1 },
        { type: "wall",   x: 5, y: 5, lv: 1 },
        { type: "wall",   x: 7, y: 2, lv: 1 },
        { type: "wall",   x: 8, y: 2, lv: 1 }
      ],
      guards: [{ type: "shield", x: 6, y: 4 }, { type: "archer", x: 8, y: 4 }, { type: "goblin", x: 7, y: 5 }]
    },
    {
      id: "r2", name: "Timber Fort", diff: "MEDIUM", rewardGold: 420, rewardGems: 16, rewardTrophies: 36, hpMult: 2.05,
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
        { type: "cannon", x: 8, y: 4, lv: 2 },
        { type: "archer", x: 6, y: 3, lv: 2 },
        { type: "archer", x: 9, y: 5, lv: 2 },
        { type: "arcane", x: 7, y: 3, lv: 1 },
        { type: "shrine", x: 8, y: 5, lv: 1 },
        { type: "mine",   x: 9, y: 3, lv: 2 },
        { type: "mine",   x: 6, y: 5, lv: 2 },
        { type: "wall",   x: 5, y: 3, lv: 2 }, { type: "wall", x: 5, y: 4, lv: 2 }, { type: "wall", x: 5, y: 5, lv: 2 },
        { type: "wall",   x: 10, y: 3, lv: 2 }, { type: "wall", x: 10, y: 4, lv: 2 }, { type: "wall", x: 10, y: 5, lv: 2 },
        { type: "wall",   x: 6, y: 2, lv: 2 }, { type: "wall", x: 7, y: 2, lv: 2 },
        { type: "wall",   x: 8, y: 6, lv: 2 }, { type: "wall", x: 9, y: 6, lv: 2 }
      ],
      guards: [{ type: "shield", x: 6, y: 4 }, { type: "brute", x: 7, y: 5 }, { type: "archer", x: 8, y: 3 }, { type: "healer", x: 9, y: 4 }]
    },
    {
      id: "r3", name: "Iron Bastion", diff: "HARD", rewardGold: 680, rewardGems: 24, rewardTrophies: 54, hpMult: 2.20,
      grid: [
        "WWWWWWWWWWWWWWWW",
        "WWGGGGGGGGGGGGWW",
        "WGGGGGGGGGGGGGGW",
        "WGGGGGGGRGGGGGGW",
        "WGGGRRRRRRRRRGGW",
        "WGGGGGGGRGGGGGGW",
        "WGGGGGGGRGGGGGGW",
        "WGGGGGGGGGGGGGGW",
        "WWGGGGGGGGGGGGWW",
        "WWWWWWWWWWWWWWWW"
      ],
      buildings: [
        { type: "keep",   x: 7, y: 4, lv: 3 },
        { type: "cannon", x: 6, y: 4, lv: 2 },
        { type: "arcane", x: 8, y: 4, lv: 2 },
        { type: "archer", x: 9, y: 3, lv: 2 },
        { type: "archer", x: 9, y: 5, lv: 2 },
        { type: "trap",   x: 5, y: 4, lv: 2 },
        { type: "mine",   x: 8, y: 3, lv: 2 },
        { type: "mine",   x: 7, y: 5, lv: 2 },
        { type: "wall",   x: 5, y: 2, lv: 2 }, { type: "wall", x: 5, y: 3, lv: 2 }, { type: "wall", x: 5, y: 5, lv: 2 }, { type: "wall", x: 5, y: 6, lv: 2 },
        { type: "wall",   x: 6, y: 2, lv: 2 }, { type: "wall", x: 7, y: 2, lv: 2 }, { type: "wall", x: 8, y: 2, lv: 2 },
        { type: "wall",   x: 6, y: 6, lv: 2 }, { type: "wall", x: 8, y: 6, lv: 2 }
      ],
      guards: [{ type: "brute", x: 6, y: 5 }, { type: "shield", x: 6, y: 3 }, { type: "necromancer", x: 7, y: 3 }, { type: "archer", x: 9, y: 4 }]
    },
    {
      id: "r4", name: "Sunfire Citadel", diff: "EXPERT", rewardGold: 1050, rewardGems: 35, rewardTrophies: 81, hpMult: 2.38,
      grid: [
        "WWWWWWWWWWWWWWWW",
        "WWGGGGGGGGGGGGWW",
        "WGGGGGGGGGGGGGGW",
        "WGGGRRRGRRRGGGGW",
        "WGGGRGGGGGGRGGGW",
        "WGGGRGGGGGGRGGGW",
        "WGGGRRRGRRRGGGGW",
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
        { type: "arcane", x: 8, y: 4, lv: 2 },
        { type: "shrine", x: 7, y: 4 + 1, lv: 2 },
        { type: "trap",   x: 4, y: 4, lv: 2 },
        { type: "mine",   x: 7, y: 3, lv: 3 },
        { type: "wall",   x: 5, y: 2, lv: 2 }, { type: "wall", x: 5, y: 3, lv: 2 }, { type: "wall", x: 5, y: 4, lv: 2 }, { type: "wall", x: 5, y: 5, lv: 2 },
        { type: "wall",   x: 10, y: 2, lv: 2 }, { type: "wall", x: 10, y: 3, lv: 2 }, { type: "wall", x: 10, y: 4, lv: 2 }, { type: "wall", x: 10, y: 5, lv: 2 }
      ],
      guards: [{ type: "brute", x: 7, y: 5 }, { type: "brute", x: 8, y: 3 }, { type: "wyrm", x: 6, y: 3 }, { type: "elemental", x: 8, y: 5 }]
    },
    {
      id: "r5", name: "Emperor's Crown", diff: "BOSS", rewardGold: 1850, rewardGems: 60, rewardTrophies: 120, hpMult: 2.05,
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
        { type: "cannon", x: 9, y: 3, lv: 2 },
        { type: "cannon", x: 6, y: 5, lv: 2 },
        { type: "arcane", x: 6, y: 3, lv: 2 },
        { type: "archer", x: 9, y: 5, lv: 3 },
        { type: "archer", x: 8, y: 2, lv: 2 },
        { type: "shrine", x: 8, y: 5, lv: 1 },
        { type: "mine",   x: 7, y: 3, lv: 3 },
        { type: "mine",   x: 7, y: 5, lv: 3 },
        { type: "wall",   x: 5, y: 3, lv: 2 }, { type: "wall", x: 5, y: 4, lv: 2 }, { type: "wall", x: 5, y: 5, lv: 2 },
        { type: "wall",   x: 10, y: 3, lv: 2 }, { type: "wall", x: 10, y: 4, lv: 2 }, { type: "wall", x: 10, y: 5, lv: 2 }
      ],
      guards: [{ type: "titan_boss", x: 8, y: 4 }, { type: "healer", x: 7, y: 5 }, { type: "shield", x: 7, y: 2 }]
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

  // Collectible Relic Guardians placed on live island habitats (balanced economy + meaningful Sanctuary synergies!)
  const GUARDIANS = [
    { id: "slime_gold",   name: "Coin Slime",      ico: "🫧", rar: "common",    cps: 1  },
    { id: "owl_scout",    name: "Scout Owl",       ico: "🦉", rar: "common",    cps: 1.5},
    { id: "fox_spark",    name: "Spark Fox",       ico: "🦊", rar: "rare",      cps: 2.5},
    { id: "turtle_iron",  name: "Shell Titan",     ico: "🐢", rar: "rare",      cps: 3  },
    { id: "wolf_storm",   name: "Storm Wolf",      ico: "🐺", rar: "epic",      cps: 4.5},
    { id: "golem_amber",  name: "Amber Golem",     ico: "🗿", rar: "epic",      cps: 5.5},
    { id: "stag_frost",   name: "Crystal Stag",    ico: "🦌", rar: "crystal",   cps: 8  },
    { id: "cobra_jade",   name: "Prism Cobra",     ico: "🐍", rar: "crystal",   cps: 9.5},
    { id: "phoenix_sun",  name: "Sun Phoenix",     ico: "🔥", rar: "mythic",    cps: 13 },
    { id: "lion_crown",   name: "Crown Lion",      ico: "🦁", rar: "mythic",    cps: 15 },
    { id: "dragon_prism", name: "Prismatic Drake", ico: "🐉", rar: "prismatic", cps: 20 },
    { id: "uni_star",     name: "Star Sovereign",  ico: "🦄", rar: "prismatic", cps: 24 }
  ];

  // Weapon Evolutions (Smithy Forge progression!)
  const WEAPONS = [
    { id: "iron",      name: "Iron Blade",       ico: "🗡",  cost: 0,    dmg: 0,   range: 0,    color: "#e2e8f0", desc: "Starter steel sword." },
    { id: "sunforge",  name: "Sunforged Sword",  ico: "⚔",  cost: 160,  dmg: 14,  range: 0.15, color: "#ffd24a", desc: "+14 DMG • Golden glow." },
    { id: "thunder",   name: "Thunder Halberd",  ico: "🔱", cost: 420,  dmg: 30,  range: 0.30, color: "#38e1ff", desc: "+30 DMG • Piercing reach." },
    { id: "crystal",   name: "Crystal Katana",   ico: "💠", cost: 920,  dmg: 54,  range: 0.42, color: "#22d3ee", desc: "+54 DMG • Armor shred." },
    { id: "dragon",    name: "Dragon Blade",     ico: "🔥", cost: 1850, dmg: 90,  range: 0.55, color: "#ff5c6c", desc: "+90 DMG • Fiery cleave." },
    { id: "prismatic", name: "Prismatic Edge",   ico: "🌈", cost: 3400, dmg: 150, range: 0.72, color: "#fde047", desc: "+150 DMG • Mythic aura!" }
  ];

  // Unlockable Commander Hero Skins
  const SKINS = [
    { id: "royal",    name: "Royal Guard",     body: "#2d7ff9", cape: "#e63946", costGems: 0,  bonus: "+0% Gold" },
    { id: "gold",     name: "Gold Champion",   body: "#f59e0b", cape: "#fff3b0", costGems: 35, bonus: "+12% Gold", goldMult: 0.12 },
    { id: "frost",    name: "Crystal Frost",   body: "#06b6d4", cape: "#cffafe", costGems: 60, bonus: "+20% Gold", goldMult: 0.20 },
    { id: "warlord",  name: "Crimson Warlord", body: "#be123c", cape: "#1e1b4b", costGems: 95, bonus: "+20% DMG",  dmgMult: 0.20 },
    { id: "prism",    name: "Prismatic King",  body: "#8b5cf6", cape: "#fde047", costGems: 150, bonus: "+35% Gold & DMG", goldMult: 0.35, dmgMult: 0.35 }
  ];

  // Trophy Road (Kingdom Journey!)
  const TROPHY_ROAD = [
    { id: "tr1", trophies: 20,   ico: "🪙", label: "+150 Gold",       gold: 150, gems: 0,  drop: false },
    { id: "tr2", trophies: 55,   ico: "🎁", label: "Free Relic!",     gold: 0,   gems: 5,  drop: true  },
    { id: "tr3", trophies: 100,  ico: "💎", label: "+25 Gems",        gold: 100, gems: 25, drop: false },
    { id: "tr4", trophies: 165,  ico: "🦌", label: "Crystal Stag!",   gold: 0,   gems: 0,  guardian: "stag_frost" },
    { id: "tr5", trophies: 250,  ico: "🎁", label: "Epic Relic!",     gold: 250, gems: 15, drop: true, minRar: "epic" },
    { id: "tr6", trophies: 360,  ico: "🔥", label: "Sun Phoenix!",    gold: 0,   gems: 20, guardian: "phoenix_sun" },
    { id: "tr7", trophies: 500,  ico: "💎", label: "+60 Gems",        gold: 500, gems: 60, drop: false },
    { id: "tr8", trophies: 700,  ico: "🐉", label: "Prismatic Drake!",gold: 0,   gems: 30, guardian: "dragon_prism" }
  ];

  // Rotating 90-second Live Events
  const EVENTS = [
    { id: "gold_rush",   ico: "💰", name: "1.5× GOLD RUSH",   desc: "+50% Gold from mines & kills!" },
    { id: "luck_surge",  ico: "✨", name: "CRYSTAL LUCK!",    desc: "Higher Crystal/Mythic drop odds!" },
    { id: "battle_fury", ico: "⚡", name: "RAPID FIRE!",      desc: "Towers & units attack 28% faster!" }
  ];

  // 4 Collector Pedestal coordinates right on open grass flanking the Keep
  const PEDESTAL_SPOTS = [
    { x: 6, y: 2 }, { x: 8, y: 2 }, { x: 6, y: 6 }, { x: 8, y: 6 }
  ];

  // Escalating wave generator with smooth Wave 1 -> Wave 2 ramp!
  function makeWave(waveNum, gameMode = "campaign", customLanes = null) {
    const spawns = [];
    const lanes = (Array.isArray(customLanes) && customLanes.length)
      ? customLanes
      : [{ x: 0.4, y: 4.5 }, { x: 15.6, y: 4.5 }, { x: 7.5, y: 0.4 }, { x: 7.5, y: 9.6 }];
    const l1 = lanes[1 % lanes.length];

    // Handcrafted Wave 1 intro: engaging 8-raider West/East test (~12-16s!)
    if (waveNum === 1 && gameMode === "campaign") {
      return {
        theme: "Harbor Raiders",
        activeLanes: lanes.length > 1 ? [lanes[0], l1] : [lanes[0]],
        spawns: [
          { type: "goblin", elite: false, x: lanes[0].x, y: lanes[0].y, delay: 0.3 },
          { type: "goblin", elite: false, x: lanes[0].x, y: lanes[0].y, delay: 1.8 },
          { type: "scout",  elite: false, x: l1.x, y: l1.y, delay: 3.1 },
          { type: "goblin", elite: false, x: lanes[0].x, y: lanes[0].y, delay: 4.5 },
          { type: "goblin", elite: false, x: l1.x, y: l1.y, delay: 5.8 },
          { type: "scout",  elite: false, x: lanes[0].x, y: lanes[0].y, delay: 7.0 },
          { type: "goblin", elite: false, x: lanes[0].x, y: lanes[0].y, delay: 8.2 },
          { type: "archer", elite: false, x: l1.x, y: l1.y, delay: 9.4 }
        ]
      };
    }

    // Handcrafted Wave 2: teaches Shieldbearer counterplay gently (no brutal brick wall!)
    if (waveNum === 2 && gameMode === "campaign") {
      return {
        theme: "Shieldwall March — Magic Counters Shields!",
        activeLanes: lanes.length > 1 ? [lanes[0], l1] : [lanes[0]],
        spawns: [
          { type: "goblin", elite: false, x: lanes[0].x, y: lanes[0].y, delay: 0.4 },
          { type: "shield", elite: false, x: lanes[0].x, y: lanes[0].y, delay: 2.0 },
          { type: "goblin", elite: false, x: l1.x, y: l1.y, delay: 3.4 },
          { type: "archer", elite: false, x: lanes[0].x, y: lanes[0].y, delay: 5.0 },
          { type: "scout",  elite: false, x: l1.x, y: l1.y, delay: 6.6 },
          { type: "goblin", elite: false, x: l1.x, y: l1.y, delay: 8.2 },
          { type: "goblin", elite: false, x: lanes[0].x, y: lanes[0].y, delay: 9.8 },
          { type: "archer", elite: false, x: l1.x, y: l1.y, delay: 11.4 }
        ]
      };
    }

    const activeLanes = waveNum === 1 ? [lanes[0]] : (waveNum === 2 ? (lanes.length > 1 ? [lanes[0], l1] : [lanes[0]]) : lanes);

    if (gameMode === "boss_rush") {
      const bossCount = 1 + Math.floor(waveNum / 2);
      for (let b = 0; b < bossCount; b++) {
        const l = activeLanes[b % activeLanes.length];
        spawns.push({ type: b % 2 === 0 ? "titan_boss" : "boss", elite: waveNum >= 3, x: l.x, y: l.y, delay: b * 2.4 });
      }
      for (let e = 0; e < 4 + waveNum; e++) {
        const l = activeLanes[e % activeLanes.length];
        spawns.push({ type: e % 3 === 0 ? "healer" : "shield", elite: false, x: l.x, y: l.y, delay: 1.0 + e * 0.9 });
      }
      return { spawns, activeLanes, theme: "Titan Trials" };
    }

    const totalCount = (gameMode === "endless" ? 8 : 6) + waveNum * 4;
    let theme = "Skirmishers";
    if (waveNum === 3) theme = "Warlord Vanguard";
    else if (waveNum === 4) theme = "Ember & Sky";
    else if (waveNum % 5 === 0) theme = "Emperor's Siege";
    else if (waveNum % 3 === 0) theme = "Warlord Raid";
    else if (waveNum >= 6) theme = "Combined Arms";

    for (let i = 0; i < totalCount; i++) {
      let type = "goblin";
      const r = Math.random();
      if (waveNum >= 1 && r < 0.24) type = "scout";
      if (waveNum >= 2 && r >= 0.24 && r < 0.42) type = "shield";
      if (waveNum >= 2 && r >= 0.42 && r < 0.54) type = "brute";
      if (waveNum >= 2 && r >= 0.54 && r < 0.64) type = "archer";
      if (waveNum >= 3 && r >= 0.64 && r < 0.72) type = "healer";
      if (waveNum >= 3 && r >= 0.72 && r < 0.80) type = "necromancer";
      if (waveNum >= 3 && r >= 0.80 && r < 0.87) type = "wyrm";
      if (waveNum >= 4 && r >= 0.87 && r < 0.94) type = "elemental";
      if (waveNum >= 4 && r >= 0.94) type = "juggernaut";
      const lane = activeLanes[i % activeLanes.length];
      const elite = (waveNum >= 5 || gameMode === "challenge") && Math.random() < Math.min(0.42, (gameMode === "challenge" ? 0.16 : 0) + Math.max(0, waveNum - 4) * 0.07);
      spawns.push({ type, elite, x: lane.x, y: lane.y, delay: i * Math.max(0.24, 0.76 - waveNum * 0.042) });
    }
    if (waveNum % 5 === 0) {
      spawns.push({ type: "titan_boss", elite: waveNum >= 10, x: activeLanes[0].x, y: activeLanes[0].y, delay: 1.8 });
    } else if (waveNum % 3 === 0) {
      spawns.push({ type: "boss", elite: waveNum >= 6, x: activeLanes[0].x, y: activeLanes[0].y, delay: 1.6 });
    }
    return { spawns, activeLanes, theme };
  }

  // Upgrade high-tier Raid fortress guards with new tactical threats!
  const r3 = RAID_BASES.find((b) => b.id === "r3");
  if (r3) r3.guards.push({ type: "shield", x: 6, y: 3 }, { type: "necromancer", x: 7, y: 3 });
  const r4 = RAID_BASES.find((b) => b.id === "r4");
  if (r4) r4.guards.push({ type: "wyrm", x: 6, y: 3 }, { type: "elemental", x: 7, y: 5 }, { type: "juggernaut", x: 8, y: 5 });
  const r5 = RAID_BASES.find((b) => b.id === "r5");
  if (r5) r5.guards = [{ type: "titan_boss", x: 8, y: 4 }, { type: "healer", x: 7, y: 5 }, { type: "shield", x: 7, y: 2 }];

  // Assign a stealable Guardian relic to each Raid Fortress!
  const RAID_LOOT_GUARDIANS = { r1: "fox_spark", r2: "wolf_storm", r3: "stag_frost", r4: "phoenix_sun", r5: "dragon_prism" };
  RAID_BASES.forEach((b) => { b.stealGuardian = RAID_LOOT_GUARDIANS[b.id] || "fox_spark"; });

  // 8 Distinct Strategic Battlefields (winding routes, bridges, multiple entry gates, chokepoints & unique biomes!)
  const BATTLEFIELDS = [
    {
      id: "emerald", name: "Emerald Forest", biome: "emerald", tag: "HOME REALM",
      desc: "Twin woodland trails converge across the Sunward Courtyard.", bonus: "Balanced Economy & Defense",
      unlockWave: 1, rewardMult: 1.0, startBattleGold: 160,
      grid: HOME_GRID
    },
    {
      id: "frozen", name: "Frozen Mountain Pass", biome: "frozen", tag: "SLOW AURA",
      desc: "Switchback alpine pass forcing raiders through narrow frost chokepoints.", bonus: "Enemies -15% Move Speed",
      unlockWave: 1, rewardMult: 1.12, startBattleGold: 175,
      grid: [
        "WWWTTTTTTTTTTWWW",
        "WWGGGRRRRGGGGGGW",
        "SGRRRRGGGRRRRGGW",
        "WGGGGTGGGGGGRGGW",
        "WGGGRRRRRRRGRGGW",
        "WGGGRGGGGGGGRGGW",
        "WGGGRGGGGGGRRGGW",
        "WGGGGRRRRRRGGGGS",
        "WWGGGGGGGTGGGGGw".toUpperCase(),
        "WWWWWWWWWWWWWWWW"
      ]
    },
    {
      id: "desert", name: "Desert Fortress", biome: "desert", tag: "SPLIT FLANKS",
      desc: "Sun-baked oasis citadel hit from North & West dune corridors.", bonus: "+20% Gold Bounty",
      unlockWave: 2, rewardMult: 1.2, startBattleGold: 190,
      grid: [
        "WWWWWWWSWWWWWWWW",
        "WWGGGGGRGGGGGGWW",
        "WGGGRRRRRRGGGTGW",
        "SGRRRGGGGGRGGGGW",
        "WGGGGGGGTGRRGGGW",
        "WGGTGGGGGGGRRGGW",
        "WGGGRRRRRRRRRGGW",
        "WGGGRGGGGGGGTGGW",
        "WWGGGRGGGGGGGGWW",
        "WWWWWWWSWWWWWWWW"
      ]
    },
    {
      id: "volcanic", name: "Volcanic Valley", biome: "volcanic", tag: "BOSS RAMP",
      desc: "Obsidian ridges overlooking twin magma crossings into the Keep.", bonus: "+20% Fire & Siege DMG",
      unlockWave: 3, rewardMult: 1.32, startBattleGold: 210,
      grid: [
        "WWWWWWWSWWWWWWWW",
        "WWGGGTGRGGGTGGWW",
        "WGGGGGGRRGGGGGGW",
        "SGRRRRRGRRRRRRGS",
        "WGGGGGGGRGGGGGGW",
        "WGGGRRRRRRRRGGGW",
        "WGGGRTGGGGTGRGGW",
        "WGGGRRRRRRRRGGGW",
        "WWGGGGGRGGGGGGWW",
        "WWWWWWWSWWWWWWWW"
      ]
    },
    {
      id: "haunted", name: "Haunted Woods", biome: "haunted", tag: "3-GATE SIEGE",
      desc: "Foggy crossroads where undead converge from three cursed roads.", bonus: "+25% Magic & Arcane DMG",
      unlockWave: 4, rewardMult: 1.4, startBattleGold: 220,
      grid: [
        "WWWTTWWSWWTTWWWW",
        "WGGTGGGRGGGTGGGW",
        "WGGGRRRRRRRGGGGW",
        "SGRRRGGGGGGRRRGS",
        "WGGGGTGGGGTGGGGW",
        "WGGGRRRRRRRGGGGW",
        "WGGTGRGGGRGTGRGW",
        "WGGGGRRRRRGGGGGW",
        "WWGGGGGRGGGGGGWW",
        "WWWWWWWSWWWWWWWW"
      ]
    },
    {
      id: "coastal", name: "Coastal Stronghold", biome: "coastal", tag: "AMPHIBIOUS",
      desc: "Fortified harbor piers funneling amphibious raiders toward the cliffs.", bonus: "+20% Archer Range",
      unlockWave: 5, rewardMult: 1.48, startBattleGold: 230,
      grid: [
        "WWWWWWWWWWWWWWWW",
        "WWGGGTGGGGGTGGWW",
        "SGRRRRRRRRRRRRGS",
        "WGGGGGRGGRGGGGGW",
        "WGGGGGRGGRGGGGGW",
        "WGGGRRRRRRRRGGGW",
        "WGGGRTGGGGTGRGGW",
        "WGGGGGRGGRGGGGGW",
        "WWGGGGRGGRGGGGWW",
        "WWWWWWSSSWWWWWWW"
      ]
    },
    {
      id: "ruins", name: "Ancient Ruins", biome: "ruins", tag: "LEY LINES",
      desc: "Sunken temple maze centered on an arcane obelisk chokepoint.", bonus: "-18% Hero Skill Cooldown",
      unlockWave: 6, rewardMult: 1.56, startBattleGold: 240,
      grid: [
        "WWWWWWWSWWWWWWWW",
        "WWGRRRRRRRRRGGWW",
        "WGGGRTGGGGTGRGGW",
        "SGRRRGGRRRGGRGGW",
        "WGGGGGRGGGRRRRGS",
        "WGGGRRRGGGRGGGGW",
        "WGGGRTGGGGGRGGGW",
        "WGGGRRRRRRRRGGGW",
        "WWGGGGGRGGGGGGWW",
        "WWWWWWWSWWWWWWWW"
      ]
    },
    {
      id: "capital", name: "Imperial Capital", biome: "capital", tag: "ENDGAME",
      desc: "Grand four-gate royal boulevard leading straight to the Titan Throne.", bonus: "+35% All Rewards",
      unlockWave: 7, rewardMult: 1.75, startBattleGold: 260,
      grid: [
        "WWWWWWWSWWWWWWWW",
        "WWGRRRRGRRRRGGWW",
        "WGGGRGGGRGGRGGGW",
        "SGRRRGGGRGGRRRGS",
        "WGGGGGGGRGGGGGGW",
        "SGRRRRRRRRRRRRGS",
        "WGGGRTGGGGTGRGGW",
        "WGGGRRRRRRRRGGGW",
        "WWGGGGGRGGGGGGWW",
        "WWWWWWWSWWWWWWWW"
      ]
    }
  ];

  root.CV_MAPS = { COLS, ROWS, HOME_GRID, BATTLEFIELDS, BUILDINGS, HEROES, UNITS, ENEMIES, QUESTS, PERKS, RAID_BASES, RARITIES, GUARDIANS, WEAPONS, SKINS, TROPHY_ROAD, EVENTS, PEDESTAL_SPOTS, makeWave };
})(window);
