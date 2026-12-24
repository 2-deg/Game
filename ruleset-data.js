/* Unciv-inspired data-driven Ruleset for MindIsles:
 * Separates Terrains, Tile Improvements, Tech Tree (Academia), Unit Promotions, and Eras cleanly from engine logic.
 */
(function () {
  "use strict";

  window.RULESET = {
    eras: [
      { id: "era1", name: "Era I • Foundations", reqTechs: 0, color: "#ffb52e" },
      { id: "era2", name: "Era II • Applied Eng", reqTechs: 3, color: "#38e1ff" },
      { id: "era3", name: "Era III • Frontier",   reqTechs: 6, color: "#b78cff" }
    ],

    // Equivalent to Unciv's Terrains.json — affects per-turn tile yields & battle modifiers
    terrains: {
      plateau: {
        id: "plateau",
        name: "Core Plateau",
        yields: { stars: 6, acad: 8 },
        npcAccBonus: 0,
        tag: "Balanced",
        color: "#ffb52e"
      },
      science_ridge: {
        id: "science_ridge",
        name: "Science Ridge",
        yields: { stars: 3, acad: 12 },
        npcAccBonus: 8,
        tag: "+8% NPC Acc",
        color: "#38e1ff"
      },
      forge_basin: {
        id: "forge_basin",
        name: "Forge Basin",
        yields: { stars: 10, acad: 5 },
        npcAccBonus: 0,
        tag: "+Stars Yield",
        color: "#ff9b4a"
      },
      conduit: {
        id: "conduit",
        name: "Conduit Crossing",
        yields: { stars: 5, acad: 9 },
        npcAccBonus: 4,
        tag: "+4% NPC • +Flow",
        color: "#7f9bff"
      },
      boss_spire: {
        id: "boss_spire",
        name: "Boss Fortress",
        yields: { stars: 18, acad: 24 },
        npcAccBonus: 5,
        tag: "Fortress Aura",
        color: "#ff5168"
      }
    },

    // Equivalent to Unciv's TileImprovements.json — buildable on owned Home/Boss hexes!
    improvements: [
      {
        id: "archive_spire",
        name: "Archive Spire",
        short: "ARCHIVE",
        costStars: 35,
        yields: { stars: 2, acad: 14 },
        reqTech: null,
        desc: "+14 ⚛ / turn"
      },
      {
        id: "star_foundry",
        name: "Star Foundry",
        short: "FOUNDRY",
        costStars: 40,
        yields: { stars: 14, acad: 2 },
        reqTech: null,
        desc: "+14 ★ / turn"
      },
      {
        id: "lab_relay",
        name: "Lab Relay",
        short: "RELAY",
        costStars: 55,
        yields: { stars: 6, acad: 16 },
        npcAccBonus: 6,
        reqTech: "systems_logic",
        desc: "+16 ⚛ • +6% NPC"
      },
      {
        id: "barrier_pylon",
        name: "Barrier Pylon",
        short: "PYLON",
        costStars: 70,
        yields: { stars: 8, acad: 10 },
        shieldSaveBonus: 0.12,
        reqTech: "applied_eng",
        desc: "+12% Shield Save"
      }
    ],

    // Equivalent to Unciv's Techs.json — connected 3-column Academia Tech Tree
    techs: [
      {
        id: "math_foundations",
        name: "Logic Proofs",
        era: 0, col: 0, row: 0,
        costAcad: 90,
        prereqs: [],
        bonus: { npcAcc: 5 },
        tag: "+5% NPC Acc"
      },
      {
        id: "yield_opt",
        name: "Hive Logistics",
        era: 0, col: 0, row: 1,
        costAcad: 100,
        prereqs: [],
        bonus: { starMult: 0.20 },
        tag: "+20% ★ Income"
      },
      {
        id: "systems_logic",
        name: "Systems Logic",
        era: 1, col: 1, row: 0,
        costAcad: 160,
        prereqs: ["math_foundations"],
        unlockRole: "Developer",
        bonus: { npcAcc: 5 },
        tag: "Unlock DEV & Relay"
      },
      {
        id: "applied_eng",
        name: "Applied Eng",
        era: 1, col: 1, row: 1,
        costAcad: 170,
        prereqs: ["yield_opt"],
        bonus: { shieldSave: 0.15, acadMult: 0.20 },
        tag: "+20% ⚛ & Pylon"
      },
      {
        id: "debug_craft",
        name: "Trace Mastery",
        era: 1, col: 1, row: 2,
        costAcad: 185,
        prereqs: ["math_foundations"],
        unlockRole: "Debugger",
        bonus: { npcAcc: 4 },
        tag: "Unlock DEBUG"
      },
      {
        id: "aerospace_core",
        name: "Flight Dynamics",
        era: 2, col: 2, row: 0,
        costAcad: 260,
        prereqs: ["systems_logic"],
        unlockRole: "AerospaceRobotics",
        bonus: { bossDmgBonus: 1 },
        tag: "Unlock AERO • +Boss"
      },
      {
        id: "low_level",
        name: "Memory Arch",
        era: 2, col: 2, row: 1,
        costAcad: 280,
        prereqs: ["applied_eng", "debug_craft"],
        unlockRole: "CExpert",
        bonus: { npcAcc: 7 },
        tag: "Unlock C • +7% NPC"
      },
      {
        id: "jvm_runtime",
        name: "Runtime Scale",
        era: 2, col: 2, row: 2,
        costAcad: 310,
        prereqs: ["systems_logic", "applied_eng"],
        unlockRole: "JavaExpert",
        bonus: { starMult: 0.25, acadMult: 0.25 },
        tag: "Unlock JAVA • +25%"
      }
    ],

    // Equivalent to Unciv's UnitPromotions.json — earned as units reach Lv. 2, 4, 6
    promotions: [
      { id: "precision",    name: "Precision I",   reqLv: 2, effect: "+8% NPC Acc",     npcAcc: 8 },
      { id: "shieldbearer", name: "Shieldbearer",  reqLv: 4, effect: "20% Shield Save", shieldSave: 0.20 },
      { id: "scholar",      name: "Scholar Aura",  reqLv: 6, effect: "+20% Win ★/⚛",    rewardBonus: 0.20 }
    ]
  };
})();
