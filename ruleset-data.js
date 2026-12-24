/* MindIsles v5 — Unciv-Style Data-Driven Ruleset
 * Everything (Terrains, Improvements, Techs, Promotions, Eras, Factions) is data-driven
 * just like Unciv's android/assets/jsons/ ruleset architecture.
 * Core philosophy preserved: ZERO weapons, pure battles of knowledge between characters.
 */
(function () {
  "use strict";

  window.RULESET = {
    eras: [
      { id: "era1", name: "Era I • Foundations",  reqTechs: 0, color: "#ffb52e" },
      { id: "era2", name: "Era II • Engineering", reqTechs: 3, color: "#38e1ff" },
      { id: "era3", name: "Era III • Frontier",   reqTechs: 6, color: "#b78cff" }
    ],

    factions: {
      player:   { id: "player",   name: "Solar Hive",    border: "#ffb52e", fill: "rgba(255,181,46,0.18)", text: "#ffe28c" },
      crimson:  { id: "crimson",  name: "Crimson Court", border: "#ff4f68", fill: "rgba(255,79,104,0.20)", text: "#ffc2cb" },
      obsidian: { id: "obsidian", name: "Obsidian Arc",  border: "#b16dff", fill: "rgba(177,109,255,0.20)", text: "#e0c8ff" },
      neutral:  { id: "neutral",  name: "Unclaimed",     border: "#4e6d92", fill: "rgba(24,42,66,0.10)", text: "#9ab4d2" }
    },

    // Inspired by Unciv's Terrains.json
    terrains: {
      plateau: {
        id: "plateau", name: "Core Plateau",
        moveCost: 1, npcAccBonus: 0, yields: { stars: 2, acad: 2 },
        top: "#2e4663", bot: "#18283c", edge: "#4a6d93", tag: "Balanced"
      },
      science_ridge: {
        id: "science_ridge", name: "Science Ridge",
        moveCost: 2, npcAccBonus: 8, yields: { stars: 1, acad: 4 },
        top: "#1c4a66", bot: "#0f293c", edge: "#38c5ea", tag: "+8% NPC Acc"
      },
      forge_basin: {
        id: "forge_basin", name: "Forge Basin",
        moveCost: 1, npcAccBonus: 2, yields: { stars: 4, acad: 1 },
        top: "#4e3927", bot: "#2a1d13", edge: "#e09142", tag: "+Stars Yield"
      },
      conduit: {
        id: "conduit", name: "Conduit Field",
        moveCost: 1, npcAccBonus: 4, yields: { stars: 2, acad: 3 },
        top: "#2d3560", bot: "#181d39", edge: "#7b8cff", tag: "+4% NPC • Flow"
      },
      crystal_wild: {
        id: "crystal_wild", name: "Crystal Wilds",
        moveCost: 2, npcAccBonus: 5, yields: { stars: 2, acad: 3 },
        top: "#1d3d4a", bot: "#0f222c", edge: "#45d0a8", tag: "Dense Terrain"
      },
      boss_spire: {
        id: "boss_spire", name: "Boss Fortress",
        moveCost: 1, npcAccBonus: 5, yields: { stars: 6, acad: 8 },
        top: "#592232", bot: "#2b0f19", edge: "#ff5268", tag: "LV 11 Citadel"
      },
      capital: {
        id: "capital", name: "Hive Capital",
        moveCost: 1, npcAccBonus: 4, yields: { stars: 5, acad: 6 },
        top: "#5c4218", bot: "#2f200a", edge: "#ffc74a", tag: "Core Capital"
      }
    },

    // Inspired by Unciv's TileImprovements.json — constructible on owned hexes
    improvements: [
      { id: "archive_spire", name: "Archive Spire", short: "ARC", costStars: 30, yields: { stars: 1, acad: 6 }, reqTech: null, desc: "+6 ⚛ / turn" },
      { id: "star_foundry",  name: "Star Foundry",  short: "FND", costStars: 32, yields: { stars: 6, acad: 1 }, reqTech: null, desc: "+6 ★ / turn" },
      { id: "lab_relay",     name: "Lab Relay",     short: "RLY", costStars: 48, yields: { stars: 2, acad: 7 }, npcAccBonus: 6, reqTech: "systems_logic", desc: "+7 ⚛ • +6% NPC" },
      { id: "barrier_pylon", name: "Barrier Pylon", short: "PYL", costStars: 60, yields: { stars: 3, acad: 4 }, shieldSaveBonus: 0.12, reqTech: "applied_eng", desc: "+12% Shield Save" }
    ],

    // Inspired by Unciv's Techs.json — turn-based Academia research with prereqs!
    techs: [
      { id: "math_foundations", name: "Logic Proofs",   era: 0, col: 0, row: 0, costAcad: 45,  prereqs: [], bonus: { npcAcc: 5 },                          tag: "+5% NPC Acc" },
      { id: "yield_opt",        name: "Hive Logistics", era: 0, col: 0, row: 1, costAcad: 55,  prereqs: [], bonus: { starMult: 0.20 },                     tag: "+20% ★ Income" },
      { id: "systems_logic",    name: "Systems Logic",  era: 1, col: 1, row: 0, costAcad: 95,  prereqs: ["math_foundations"], unlockRole: "Developer",       bonus: { npcAcc: 5 },                 tag: "Unlock DEV & Relay" },
      { id: "applied_eng",      name: "Applied Eng",    era: 1, col: 1, row: 1, costAcad: 105, prereqs: ["yield_opt"],                                       bonus: { shieldSave: 0.12, acadMult: 0.20 }, tag: "+20% ⚛ & Pylon" },
      { id: "debug_craft",      name: "Trace Mastery",  era: 1, col: 1, row: 2, costAcad: 115, prereqs: ["math_foundations"], unlockRole: "Debugger",        bonus: { npcAcc: 4 },                 tag: "Unlock DEBUG" },
      { id: "aerospace_core",   name: "Flight Dynamics",era: 2, col: 2, row: 0, costAcad: 160, prereqs: ["systems_logic"],    unlockRole: "AerospaceRobotics", bonus: { bossDmgBonus: 1 },         tag: "Unlock AERO • +Boss" },
      { id: "low_level",        name: "Memory Arch",    era: 2, col: 2, row: 1, costAcad: 175, prereqs: ["applied_eng", "debug_craft"], unlockRole: "CExpert",  bonus: { npcAcc: 7 },                 tag: "Unlock C • +7% NPC" },
      { id: "jvm_runtime",      name: "Runtime Scale",  era: 2, col: 2, row: 2, costAcad: 190, prereqs: ["systems_logic", "applied_eng"], unlockRole: "JavaExpert", bonus: { starMult: 0.25, acadMult: 0.25 }, tag: "Unlock JAVA • +25%" }
    ],

    // Inspired by Unciv's UnitPromotions.json — earned via XP / leveling up!
    promotions: [
      { id: "precision",    name: "Precision I",   reqLv: 2, effect: "+8% NPC Acc",     npcAcc: 8 },
      { id: "pathfinder",   name: "Pathfinder",    reqLv: 3, effect: "+1 MOV / turn",   moveBonus: 1 },
      { id: "shieldbearer", name: "Shieldbearer",  reqLv: 4, effect: "20% Shield Save", shieldSave: 0.20 },
      { id: "scholar",      name: "Scholar Aura",  reqLv: 6, effect: "+20% Win ★/⚛",    rewardBonus: 0.20 }
    ]
  };
})();
