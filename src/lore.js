/* Crownvale v4 — Original Fantasy Universe: The Sunward Isles
 * World Regions, Factions, Hero Lore, Guardian Habitats & Synergies,
 * Branching Tower Specializations, Research Academy Tree & Game Modes.
 */
(function (root) {
  "use strict";

  const REGIONS = [
    {
      id: "sunmeadow", name: "Sunmeadow Bay", mapX: 20, mapY: 66,
      faction: "Oakwatch Wardens", color: "#5cb85c", badge: "TIMBER MARCH",
      biome: "meadow", terrainNote: "Open river flats; archers have wide sightlines.",
      lore: "The fertile southern shoals where wooden watchtowers guard the spice docks.",
      raidId: "r1", recommendedPower: 220, weakness: "Siege & Flame",
      threat: "Wooden walls, fast Raiders, exposed eastern flank."
    },
    {
      id: "briarwood", name: "Briarwood Reach", mapX: 38, mapY: 42,
      faction: "Thornbark Pact", color: "#2e8b57", badge: "FOREST BASTION",
      biome: "forest", terrainNote: "Corner walls funnel ground troops into cannon fire.",
      lore: "Ancient pines shelter Ironfang supply caches behind moss-covered stone.",
      raidId: "r2", recommendedPower: 410, weakness: "Pyromage & Golem",
      threat: "Central Cannon crossfire, corner walls, Bruiser guards."
    },
    {
      id: "ironfang", name: "Ironfang Ridge", mapX: 57, mapY: 60,
      faction: "Ironfang Company", color: "#64748b", badge: "ARMORED CITADEL",
      biome: "highland", terrainNote: "Shielded infantry resist arrows; magic pierces cleanly.",
      lore: "Quarried basalt battlements forged by mercenary smiths and necromancers.",
      raidId: "r3", recommendedPower: 680, weakness: "Arcane & Storm",
      threat: "Shieldbearers, Necromancer summons, layered northern walls."
    },
    {
      id: "ashveil", name: "Ashveil Caldera", mapX: 74, mapY: 36,
      faction: "Ashveil Legion", color: "#ea580c", badge: "VOLCANIC KEEP",
      biome: "ash", terrainNote: "Ember foes resist fire; frost shards deal bonus damage.",
      lore: "Black glass spires over warm tidal vents where Sky Wyrms roost.",
      raidId: "r4", recommendedPower: 1020, weakness: "Frost & Pierce",
      threat: "Twin Cannons, Sky Wyrms, Juggernauts & Ember Elementals."
    },
    {
      id: "stormcrown", name: "Crown of Storms", mapX: 84, mapY: 72,
      faction: "Sovereign Remnant", color: "#7c3aed", badge: "IMPERIAL BOSS",
      biome: "storm", terrainNote: "Tempest citadel guarded by the 3-phase Emperor Titan.",
      lore: "The sunken seat of the old Archipelago Empire, crackling with prisms.",
      raidId: "r5", recommendedPower: 1550, weakness: "Combined Arms & Spells",
      threat: "Emperor Titan boss, Healers, Necromancer, Wyrms & triple Cannons."
    }
  ];

  const HERO_LORE = {
    commander: {
      title: "Warden of Crownvale",
      origin: "Sunmeadow Bay",
      style: "Frontline Tactician • Rally Aura",
      passive: "Nearby allied soldiers gain +20% attack speed.",
      story: "Raised beneath the old beacon stone, Aldric unified the harbour villages under one golden pennant."
    },
    valkyrie: {
      title: "Cinder-Sworn Vanguard",
      origin: "Ashveil Caldera",
      style: "AoE Brawler • Burning Cleave",
      passive: "Spin strikes ignite ground embers that scorch foes over time.",
      story: "She broke her legion oath to save a coastal sanctuary and now carries its furnace blade."
    },
    frostmage: {
      title: "Keeper of the Glass Tide",
      origin: "Highspire Atoll",
      style: "Crowd Control • Armor Shatter",
      passive: "Frost shards slow enemies by 40% and weaken armor.",
      story: "An archivist who bottled the winter squalls to freeze raiding galleys at the reef."
    },
    titan: {
      title: "Breaker of Bastions",
      origin: "Ironfang Ridge",
      style: "Siege Juggernaut • Stun Slam",
      passive: "Deals bonus siege damage to walls, shields & heavy armor.",
      story: "Forged from quarry stone and storm brass when the ridge dwarves lost their last gate."
    },
    phoenix: {
      title: "Dawnwing Sovereign",
      origin: "Solar Reefs",
      style: "Aerial Support • Heal & Burn",
      passive: "Flies over walls; Solar Nova restores Keep & ally health.",
      story: "Once guardian of the lighthouse flame, she descends when kingdoms stand on the brink."
    },
    dragonlord: {
      title: "Heir of the Prismatic Crown",
      origin: "Crown of Storms",
      style: "Mythic Aerial • Celestial Barrage",
      passive: "Flies over obstacles; Dragon Rain drops 5 meteors across the map.",
      story: "Bound to the last prism wyrm, commanding fire, storm and starlight together."
    }
  };

  const HABITATS = {
    meadow:  { name: "Sunlit Meadow",   bg: "#2b6b3a", accent: "#a3e635" },
    reef:    { name: "Tidal Shoals",    bg: "#175e75", accent: "#38bdf8" },
    storm:   { name: "Storm Crags",     bg: "#312e6e", accent: "#818cf8" },
    crystal: { name: "Crystal Grotto",  bg: "#155e75", accent: "#22d3ee" },
    ember:   { name: "Ember Caldera",   bg: "#6b2116", accent: "#fb923c" },
    prism:   { name: "Starlit Spire",   bg: "#3b1566", accent: "#facc15" }
  };

  const GUARDIAN_META = {
    slime_gold:   { habitat: "meadow",  role: "Economy",  synergyText: "+6% Mine coin drop value",  bonus: { mineDrop: 0.06 }, lore: "Collects morning dew and dropped merchant coppers." },
    owl_scout:    { habitat: "meadow",  role: "Sight",    synergyText: "+5% Archer range",           bonus: { archerRange: 0.05 }, lore: "Perches atop timber towers to spot raiders early." },
    fox_spark:    { habitat: "reef",    role: "Swift",    synergyText: "+8% Troop move speed",       bonus: { unitSpeed: 0.08 }, lore: "Darting reef fox that leaves static pawprints in wet sand." },
    turtle_iron:  { habitat: "reef",    role: "Bulwark",  synergyText: "+10% Wall & Keep HP",        bonus: { wallHp: 0.10 }, lore: "Barnacled tide-shell used as a lucky shield emblem." },
    wolf_storm:   { habitat: "storm",   role: "Striker",  synergyText: "+8% Hero damage",            bonus: { heroDmg: 0.08 }, lore: "Howls before squalls, rallying knights along the pier." },
    golem_amber:  { habitat: "meadow",  role: "Masonry",  synergyText: "+10% Building armor",        bonus: { buildHp: 0.10 }, lore: "Hardened sap guardian that mends stone cracks." },
    stag_frost:   { habitat: "crystal", role: "Arcana",   synergyText: "+12% Arcane Spire slow",     bonus: { arcanePower: 0.12 }, lore: "Antlers chime whenever frost energy pools nearby." },
    cobra_jade:   { habitat: "crystal", role: "Pierce",   synergyText: "+10% Crit chance",           bonus: { critChance: 0.10 }, lore: "Strikes between iron plate seams with luminous fangs." },
    phoenix_sun:  { habitat: "ember",   role: "Radiance", synergyText: "+15% Fire & Meteor DMG",     bonus: { fireDmg: 0.15 }, lore: "Reborn embers warm the winter docks and fuel beacons." },
    lion_crown:   { habitat: "ember",   role: "Valor",    synergyText: "+12% All ally damage",       bonus: { allyDmg: 0.12 }, lore: "Symbol of the old harbor kings before the fracture." },
    dragon_prism: { habitat: "prism",   role: "Mythic",   synergyText: "+18% Gold & +10% DMG",       bonus: { goldMult: 0.18, allyDmg: 0.10 }, lore: "Refracts sunlight into twin rainbows over Crownvale." },
    uni_star:     { habitat: "prism",   role: "Celestial",synergyText: "+22% Gold & +12% Spell CD",  bonus: { goldMult: 0.22, spellCd: 0.12 }, lore: "Walks the ocean crest when the tide matches the stars." }
  };

  // Branching Tower Specializations (unlocked at Lv.3 — BTD6 / Kingdom Rush style!)
  const TOWER_BRANCHES = {
    archer: [
      { id: "sniper", name: "Longbow Marksman", tag: "PIERCE", cost: 160, desc: "+35% range, ignores armor & shields, crits!", statHint: "Counters: Armored & Flyers" },
      { id: "volley", name: "Gale Volley",      tag: "BURST",  cost: 160, desc: "Fires 3 rapid arrows per salvo vs swarms!",   statHint: "Counters: Scouts & Raiders" }
    ],
    cannon: [
      { id: "mortar",   name: "Siege Mortar",     tag: "STUN",   cost: 190, desc: "Huge crater blast, heavy dmg & brief stun!", statHint: "Counters: Brutes & Siege" },
      { id: "shrapnel", name: "Sky Shrapnel",     tag: "AA/AOE", cost: 190, desc: "Faster fire, hits flying Wyrms cleanly!",    statHint: "Counters: Wyrms & Swarms" }
    ],
    arcane: [
      { id: "frost", name: "Glacier Spire", tag: "CONTROL", cost: 210, desc: "Wide frost pulse slows foes 50% & chills!", statHint: "Counters: Ember & Scouts" },
      { id: "storm", name: "Tempest Coil",  tag: "CHAIN",   cost: 210, desc: "Chain lightning arcs to 3 foes; melts shields!", statHint: "Counters: Shieldbearers" }
    ]
  };

  // Research Academy Branching Tech Tree (3 meaningful paths!)
  const RESEARCH = [
    // Kingdom Economy
    { id: "eco_carts",   branch: "kingdom", name: "Ore Carts",      cost: 180, desc: "+18% Gold Mine coin & passive output.",     req: null },
    { id: "eco_masonry", branch: "kingdom", name: "Deep Masonry",   cost: 340, desc: "+22% HP for Keep, Walls & Towers.",        req: "eco_carts" },
    { id: "eco_tithe",   branch: "kingdom", name: "Harbor Charters",cost: 620, desc: "+25% Raid gold loot & offline yield.",     req: "eco_masonry" },
    // Warfare Tactics
    { id: "war_drills",  branch: "warfare", name: "Banner Drills",  cost: 200, desc: "+15% Attack speed for Knights & Barracks.",req: null },
    { id: "war_siege",   branch: "warfare", name: "Sapper Powder",  cost: 380, desc: "+22% Cannon, Golem & Siege damage.",       req: "war_drills" },
    { id: "war_cap",     branch: "warfare", name: "Grand Fleet",    cost: 680, desc: "+4 Raid Army Capacity for custom loadouts!",req: "war_siege" },
    // Arcana & Guardians
    { id: "arc_focus",   branch: "arcana",  name: "Tide Runes",     cost: 220, desc: "-18% cooldown on Meteor, Rage & Hero skills.", req: null },
    { id: "arc_bond",    branch: "arcana",  name: "Sanctuary Bond", cost: 420, desc: "+25% bonus from Guardian pedestal synergies.", req: "arc_focus" },
    { id: "arc_prism",   branch: "arcana",  name: "Prism Surge",    cost: 760, desc: "+28% Magic, Frost & Fire damage.",         req: "arc_bond" }
  ];

  // Damage type counter matrix (displayed in tooltips & scout screen)
  const DAMAGE_TYPES = {
    physical: { name: "Physical", color: "#e2e8f0", note: "Balanced melee strikes." },
    pierce:   { name: "Pierce",   color: "#facc15", note: "Bypasses iron shields & armor." },
    magic:    { name: "Arcane",   color: "#c084fc", note: "Shreds Shieldbearers & Juggernauts." },
    siege:    { name: "Siege",    color: "#fb923c", note: "Crushes walls, armor & grouped packs." },
    fire:     { name: "Fire",     color: "#f97316", note: "High burst; weak vs Ember foes." },
    frost:    { name: "Frost",    color: "#38bdf8", note: "Slows foes; bonus vs Ember Elementals." }
  };

  // Playable Game Modes (beyond single-lane waves!)
  const GAME_MODES = [
    { id: "campaign",  name: "Kingdom Defense", desc: "Escalating waves with perks, bosses & Keep growth." },
    { id: "endless",   name: "Endless Tide",    desc: "Nonstop escalating onslaught for high-wave records." },
    { id: "boss_rush", name: "Titan Trials",    desc: "Face back-to-back multi-phase bosses for big Gems!" },
    { id: "challenge", name: "Iron Challenge",  desc: "Enemies gain +35% armor; 2× Trophy & Drop payout!" }
  ];

  // Drop odds sheet (transparent & fair!)
  const DROP_ODDS_NOTE = "Duplicate Guardians grant bonus Gold & Evolution progress. Higher events boost Crystal/Mythic/Prismatic odds.";

  const TUTORIAL_STEPS = [
    { id: "build",  title: "Fortify the Shore",   text: "Select Archer Tower or Hero Platform below and place it on any green grass tile." },
    { id: "wave",   title: "Hold the Line",       text: "Tap DEFEND to face your first raiding party. Stationed Heroes guard their zones!" },
    { id: "drop",   title: "Claim Your Relic",    text: "Open RELICS to crack your free Mystery Chest and awaken a Guardian habitat." },
    { id: "scout",  title: "Explore the Isles",   text: "Open the WORLD MAP, uncover ruins, scout a rival fortress & launch a raid." },
    { id: "done",   title: "The Realm Is Yours",  text: "Unlock a 2nd Hero Platform, specialize hero skills, and evolve your Guardians!" }
  ];

  // Branching Hero Skill Trees (tied directly to Hero Platform & battlefield roles!)
  const HERO_SKILLS = {
    commander: [
      { id: "bulwark", name: "Bulwark Captain", tag: "GUARD",   color: "#38bdf8", cost: 180, desc: "+28% HP & wider guard radius on Hero Platform.", hpMult: 1.28, rangeAdd: 0.7 },
      { id: "vanguard", name: "Vanguard Blade", tag: "STRIKE",  color: "#facc15", cost: 180, desc: "+26% DMG & shorter Whirlwind cooldown.",          dmgMult: 1.26, cdMult: 0.82 }
    ],
    valkyrie: [
      { id: "reaver",  name: "Pyre Reaver",     tag: "AOE",     color: "#f97316", cost: 240, desc: "+30% cleave DMG & stronger burn embers.",        dmgMult: 1.30, burnBonus: 1 },
      { id: "bastion", name: "Ash Bastion",     tag: "TANK",    color: "#fb7185", cost: 240, desc: "+35% HP & heals self on Inferno Spin.",          hpMult: 1.35, selfHeal: 0.25 }
    ],
    frostmage: [
      { id: "warden",  name: "Glacier Warden",  tag: "CONTROL", color: "#38bdf8", cost: 280, desc: "+1.1 range & Blizzard slows foes 60% longer.",   rangeAdd: 1.1, slowBonus: 1 },
      { id: "tempest", name: "Shard Tempest",   tag: "BURST",   color: "#818cf8", cost: 280, desc: "+32% frost DMG vs bosses & Ember foes.",         dmgMult: 1.32 }
    ],
    titan: [
      { id: "breaker", name: "Bastion Breaker", tag: "SIEGE",   color: "#f59e0b", cost: 340, desc: "+40% DMG vs walls, shields & heavy armor.",      dmgMult: 1.35, siegeAdd: 0.5 },
      { id: "conduit", name: "Storm Conduit",   tag: "STUN",    color: "#22d3ee", cost: 340, desc: "Quake Slam stuns longer & +25% HP.",             hpMult: 1.25, stunAdd: 0.8 }
    ],
    phoenix: [
      { id: "sovereign", name: "Solar Healer",  tag: "SUPPORT", color: "#4ade80", cost: 400, desc: "Solar Nova heals Keep & allies +45% more.",      healMult: 1.45, rangeAdd: 0.6 },
      { id: "scorcher",  name: "Dawn Scorcher", tag: "FIRE",    color: "#fb7185", cost: 400, desc: "+34% solar fire burst & faster cast.",           dmgMult: 1.34, cdMult: 0.84 }
    ],
    dragonlord: [
      { id: "skyking",   name: "Sky Sovereign", tag: "RANGE",   color: "#facc15", cost: 480, desc: "+1.0 range & +25% HP on aerial platform.",       hpMult: 1.25, rangeAdd: 1.0 },
      { id: "cataclysm", name: "Prism Cataclysm", tag: "MYTHIC", color: "#c084fc", cost: 480, desc: "Dragon Rain drops +2 extra celestial meteors!", dmgMult: 1.25, extraMeteors: 2 }
    ]
  };

  // Hero-specific personal quests to deepen attachment
  const HERO_QUESTS = {
    commander:  { id: "hq_commander",  title: "Rally the Gate",   desc: "Win 2 defense waves with Commander.",  target: 2, gold: 180, gems: 12 },
    valkyrie:   { id: "hq_valkyrie",   title: "Ember Oath",       desc: "Defeat 12 enemies with Flame Valkyrie.", target: 12, gold: 240, gems: 15 },
    frostmage:  { id: "hq_frostmage",  title: "Tide Archive",     desc: "Defeat 12 enemies with Frost Archmage.", target: 12, gold: 280, gems: 18 },
    titan:      { id: "hq_titan",      title: "Stonebreaker",     desc: "Win 1 raid with Storm Titan.",          target: 1, gold: 340, gems: 22 },
    phoenix:    { id: "hq_phoenix",    title: "Lighthouse Flame", desc: "Win 2 waves with Phoenix Queen.",       target: 2, gold: 400, gems: 26 },
    dragonlord: { id: "hq_dragonlord", title: "Crown Reclaimed",  desc: "Slay a Boss with Dragonlord.",          target: 1, gold: 650, gems: 40 }
  };

  // Discoverable sea ruins & treasures on the illustrated Archipelago World Map!
  const WORLD_TREASURES = [
    { id: "tr_buoy",  name: "Sunken Sun Chest", mapX: 28, mapY: 27, gold: 160, gems: 10, lore: "Salvaged beneath a mossy bell buoy north of Sunmeadow Bay." },
    { id: "tr_atoll", name: "Glassblower Wreck", mapX: 46, mapY: 84, gold: 240, gems: 16, lore: "Prismatic lenses drifted south from Highspire Atoll." }
  ];

  root.CV_LORE = {
    REGIONS, HERO_LORE, HERO_SKILLS, HERO_QUESTS, WORLD_TREASURES, HABITATS, GUARDIAN_META,
    TOWER_BRANCHES, RESEARCH, DAMAGE_TYPES, GAME_MODES,
    DROP_ODDS_NOTE, TUTORIAL_STEPS
  };
})(window);
