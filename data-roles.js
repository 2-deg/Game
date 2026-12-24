/* MindIsles plug-in data: roles. Add a role here + a QB entry in a questions file. */
window.QB = window.QB || {};
window.ROLES = [
 {id:"Student",name:"Student Explorer",icon:"🎒",sector:"Foundation",spec:"General logic, patterns, evidence and reasoning for every new explorer.",powerName:"Explorer Insight",powerKind:"steps",powerText:"Reveal a guiding step-by-step breakdown for the current question."},
 {id:"Mathematician",name:"Mathematician",icon:"🧮",sector:"Pure Science",spec:"Numbers, algebra, geometry, probability, functions and proof.",powerName:"Step Breaker",powerKind:"steps",powerText:"Breaks the problem into smaller steps and reveals the key principle."},
 {id:"Physicist",name:"Physicist",icon:"⚛️",sector:"Pure Science",spec:"Motion, forces, energy, waves, electricity and physical models.",powerName:"Slow-Time Shield",powerKind:"shield",powerText:"Creates a calm time-field: the next miss does not consume a try."},
 {id:"Chemist",name:"Chemist",icon:"🧪",sector:"Pure Science",spec:"Matter, mixtures, reactions, acids, bases and the periodic table.",powerName:"Careful Test",powerKind:"eliminate",powerText:"Tests one option and eliminates a wrong choice."},
 {id:"Biologist",name:"Biologist",icon:"🌿",sector:"Pure Science",spec:"Cells, ecosystems, plants, animals, genetics and evolution.",powerName:"Living Support",powerKind:"restore",powerText:"Restores one try, or creates a protective shield if tries are full."},
 {id:"ChemicalEngineer",name:"Chemical Engineer",icon:"⚗️",sector:"Core Engineering",spec:"Reactions, separation, fluid flow, heat transfer and safe process design.",powerName:"Reaction Test",powerKind:"eliminate",powerText:"Runs a small test and eliminates a wrong option."},
 {id:"MechanicalEngineer",name:"Mechanical Engineer",icon:"⚙️",sector:"Core Engineering",spec:"Forces, machines, materials, mechanisms, fluids and control.",powerName:"Stabilizer",powerKind:"restore",powerText:"Stabilizes the system: restores one try, or shields the next miss."},
 {id:"ElectricalEngineer",name:"Electrical Engineer",icon:"🔌",sector:"Core Engineering",spec:"Circuits, current, voltage, signals, motors and power systems.",powerName:"Grounding Shield",powerKind:"shield",powerText:"Grounds the surge: the next miss does not consume a try."},
 {id:"CivilEngineer",name:"Civil Engineer",icon:"🏗️",sector:"Core Engineering",spec:"Structures, loads, foundations, water, transport and safe infrastructure.",powerName:"Foundation Shield",powerKind:"shield",powerText:"Builds a foundation that absorbs the next miss."},
 {id:"AerospaceRobotics",name:"Aerospace / Robotics Engineer",icon:"🚀",sector:"Core Engineering",spec:"Flight, orbits, sensors, guidance, robots and reliable space systems.",powerName:"Trajectory Check",powerKind:"eliminate",powerText:"Simulates the path and eliminates a wrong option."},
 {id:"Developer",name:"Developer",icon:"💻",sector:"Software, Coding & Tech",spec:"General software construction: logic, functions, APIs, testing and design.",powerName:"Scaffold Hint",powerKind:"steps",powerText:"Builds a scaffold: reveals the guiding principle and first step."},
 {id:"Debugger",name:"Debugger",icon:"🐞",sector:"Software, Coding & Tech",spec:"Reproduce, isolate, trace and prove bugs with evidence.",powerName:"Contradiction Isolator",powerKind:"eliminate",powerText:"Isolates the contradiction and eliminates wrong traps."},
 {id:"DSA",name:"DSA / Algorithms Expert",icon:"🧭",sector:"Software, Coding & Tech",spec:"Complexity, recursion, sorting, hash maps, trees, graphs and DP.",powerName:"Pattern Decomposer",powerKind:"steps",powerText:"Decomposes the pattern into subproblems and reveals the strategy."},
 {id:"Architect",name:"System Architect",icon:"🏛️",sector:"Software, Coding & Tech",spec:"Scalable, reliable, secure systems and long-term trade-offs.",powerName:"Systems View",powerKind:"eliminate",powerText:"Views the whole system and eliminates a wrong option."},
 {id:"CExpert",name:"C Expert",icon:"🔤",sector:"Software, Coding & Tech",spec:"Pointers, memory, structs, undefined behavior and low-level C.",powerName:"Memory Trace",powerKind:"eliminate",powerText:"Traces memory/syntax behavior and eliminates a wrong option."},
 {id:"JavaExpert",name:"Java Expert",icon:"☕",sector:"Software, Coding & Tech",spec:"JVM, OOP, collections, exceptions, concurrency and modern Java.",powerName:"Behaviour Trace",powerKind:"steps",powerText:"Traces Java behaviour step by step and reveals the governing rule."},
 {id:"PythonExpert",name:"Python Expert",icon:"🐍",sector:"Software, Coding & Tech",spec:"Idiomatic Python, data structures, generators, typing and testing.",powerName:"Idiomatic Lens",powerKind:"steps",powerText:"Applies the Pythonic mental model and reveals the first step."},
 {id:"CppExpert",name:"C++ Expert",icon:"➕",sector:"Software, Coding & Tech",spec:"RAII, STL, templates, object lifetimes, move semantics and performance.",powerName:"Lifetime Trace",powerKind:"eliminate",powerText:"Traces lifetime/ownership and eliminates a wrong option."},
 {id:"JSExpert",name:"JavaScript / Web Expert",icon:"⚡",sector:"Software, Coding & Tech",spec:"DOM, events, async JavaScript, APIs, accessibility and web performance.",powerName:"Event Trace",powerKind:"steps",powerText:"Traces the event/async flow and reveals the governing rule."},
 {id:"SQLExpert",name:"SQL / Database Expert",icon:"🗄️",sector:"Software, Coding & Tech",spec:"Queries, joins, indexes, normalization, transactions and data integrity.",powerName:"Query Lens",powerKind:"steps",powerText:"Reframes the data question and reveals the relational principle."},
 {id:"OSNetworkExpert",name:"OS & Networking Expert",icon:"🖧",sector:"Software, Coding & Tech",spec:"Processes, memory, filesystems, TCP/IP, DNS, routing and troubleshooting.",powerName:"Route Trace",powerKind:"eliminate",powerText:"Traces the route through layers and eliminates a wrong option."},
 {id:"CybersecurityExpert",name:"Cybersecurity Expert",icon:"🛡️",sector:"Software, Coding & Tech",spec:"Authentication, encryption, least privilege, vulnerabilities and incident response.",powerName:"Trap Detector",powerKind:"eliminate",powerText:"Detects the trap option and eliminates a wrong choice."},
 {id:"CloudDevOps",name:"Cloud / DevOps Engineer",icon:"☁️",sector:"Software, Coding & Tech",spec:"Cloud, containers, CI/CD, IaC, observability, reliability and cost control.",powerName:"Rollback Shield",powerKind:"shield",powerText:"Rolls back the surge: the next miss does not consume a try."},
 {id:"AIMLExpert",name:"AI / ML Engineer",icon:"🤖",sector:"Software, Coding & Tech",spec:"Data, supervised learning, evaluation, leakage, fairness and production ML.",powerName:"Pattern Predictor",powerKind:"eliminate",powerText:"Uses pattern evidence to eliminate a wrong option."}
];
window.ROLE_BY_ID = {};
window.ROLES.forEach(function(r){ window.ROLE_BY_ID[r.id]=r; });
window.SECTOR_COLORS = {
 "Foundation":"#ffb52e",
 "Pure Science":"#38e1ff",
 "Core Engineering":"#b78cff",
 "Software, Coding & Tech":"#45e08b"
};
