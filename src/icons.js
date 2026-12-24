/* Crownvale v4 — Crisp Original Inline SVG Icon Library (replaces generic UI emojis) */
(function (root) {
  "use strict";

  const PATHS = {
    coin: `<circle cx="12" cy="12" r="9.5" fill="#f5b800" stroke="#7a4c00" stroke-width="1.8"/><circle cx="12" cy="12" r="6.2" fill="#ffe164" stroke="#b37700" stroke-width="1.2"/><path d="M12 8v8M9.5 10.2h5M9.5 13.8h5" stroke="#8a5600" stroke-width="1.5" stroke-linecap="round"/>`,
    gem: `<polygon points="12,2.2 20,8.2 16.5,21 7.5,21 4,8.2" fill="#7c3aed" stroke="#3b0764" stroke-width="1.6" stroke-linejoin="round"/><polygon points="12,2.2 16.2,8.5 12,19.8 7.8,8.5" fill="#a855f7"/><polygon points="12,2.2 15.2,8.2 8.8,8.2" fill="#e9d5ff"/>`,
    trophy: `<path d="M7 4h10v6a5 5 0 0 1-10 0V4z" fill="#f5b800" stroke="#7a4c00" stroke-width="1.7"/><path d="M7 6H4.2c0 3 1.2 4.6 3.2 5M17 6h2.8c0 3-1.2 4.6-3.2 5" fill="none" stroke="#b37700" stroke-width="1.8" stroke-linecap="round"/><path d="M12 15v3.5M8.5 20.5h7" stroke="#7a4c00" stroke-width="2" stroke-linecap="round"/>`,
    wave: `<path d="M3 14.5c2.2-2.6 4.4-2.6 6.5 0s4.3 2.6 6.5 0 3.5-2.6 5 0" fill="none" stroke="#0284c7" stroke-width="2.4" stroke-linecap="round"/><path d="M3 9.5c2.2-2.6 4.4-2.6 6.5 0s4.3 2.6 6.5 0 3.5-2.6 5 0" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/>`,
    sword: `<path d="M19.5 4.5l-9.2 9.2M14 4.5h5.5V10M8.8 11.8l3.4 3.4M6 18l3-3M4.5 19.5l2-2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    shield: `<path d="M12 3l7.5 3v5.4c0 4.8-3.1 8.2-7.5 9.8-4.4-1.6-7.5-5-7.5-9.8V6L12 3z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 6.5v11" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`,
    map: `<path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2v-13z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 4.5v13M15 6.5v13" stroke="currentColor" stroke-width="1.8"/>`,
    chest: `<rect x="3.5" y="9" width="17" height="10.5" rx="2.5" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="2"/><path d="M3.5 10.5V8a3.5 3.5 0 0 1 3.5-3.5h10A3.5 3.5 0 0 1 20.5 8v2.5M3.5 13h17" stroke="currentColor" stroke-width="2"/><rect x="10.4" y="11.2" width="3.2" height="4.2" rx="1" fill="#ffe066" stroke="#7a4c00" stroke-width="1.2"/>`,
    crown: `<path d="M3.5 17.5L5.2 7.5l4.6 4.2L12 5.5l2.2 6.2 4.6-4.2 1.7 10H3.5z" fill="#facc15" stroke="#7a4c00" stroke-width="1.8" stroke-linejoin="round"/>`,
    target: `<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>`,
    book: `<path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v16H7a2.5 2.5 0 0 0-2.5 2.5v-16z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M4.5 19A2.5 2.5 0 0 1 7 16.5h12.5" fill="none" stroke="currentColor" stroke-width="2"/>`,
    forge: `<path d="M4 13h11l4.5-3v2.8c0 2-1.8 3.2-4 3.2H12v3.5h3v1.5H7v-1.5h3V16H6a2 2 0 0 1-2-2v-1z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M8.5 8.5l4-4 2 2-4 4z" fill="#fb923c"/>`,
    gear: `<circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.2v2.4M12 18.4v2.4M3.2 12h2.4M18.4 12h2.4M5.8 5.8l1.7 1.7M16.5 16.5l1.7 1.7M18.2 5.8l-1.7 1.7M7.5 16.5l-1.7 1.7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>`,
    sound: `<path d="M4.5 9.5h4l4.5-4v13l-4.5-4h-4z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16.2 8.8a4.6 4.6 0 0 1 0 6.4M19 6a8.2 8.2 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
    mute: `<path d="M4.5 9.5h4l4.5-4v13l-4.5-4h-4z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16 9l5 6M21 9l-5 6" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round"/>`,
    flame: `<path d="M12 2.8c1.2 3.5 5.6 5.2 5.6 10.2A5.6 5.6 0 0 1 12 18.6 5.6 5.6 0 0 1 6.4 13c0-2.6 1.5-4.3 2.5-5.6.3 1.8 1.5 2.6 1.5 2.6s.3-3.5 1.6-7.2z" fill="#f97316" stroke="#7c2d12" stroke-width="1.5"/>`,
    frost: `<path d="M12 3v18M3 12h18M5.8 5.8l12.4 12.4M18.2 5.8L5.8 18.2" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/>`,
    bolt: `<polygon points="13.5,2.5 5.5,13 11.2,13 10.2,21.5 18.5,10.5 12.8,10.5" fill="#facc15" stroke="#854d0e" stroke-width="1.4" stroke-linejoin="round"/>`,
    heal: `<path d="M12 20.2C7 16.4 4 13.3 4 9.2A4.4 4.4 0 0 1 12 6.8a4.4 4.4 0 0 1 8 2.4c0 4.1-3 7.2-8 11z" fill="#22c55e" stroke="#14532d" stroke-width="1.6"/>`,
    flag: `<path d="M6 21V4M6 4.5h11l-2.5 4L17 12.5H6" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
    move: `<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
    wing: `<path d="M4 17c2-7 8-12 16-11-2 4-5 6-8 7 3 0 5 1 6 3-4 1-9 2-14 1z" fill="#38bdf8" stroke="#0c4a6e" stroke-width="1.6" stroke-linejoin="round"/>`,
    sun: `<circle cx="12" cy="12" r="4.5" fill="#fde047" stroke="#b45309" stroke-width="1.6"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.2 5.2l1.8 1.8M17 17l1.8 1.8M18.8 5.2L17 7M7 17l-1.8 1.8" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/>`,
    moon: `<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z" fill="#c7d2fe" stroke="#312e81" stroke-width="1.7" stroke-linejoin="round"/>`,
    compass: `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="15.5,8.5 13,13 8.5,15.5 11,11" fill="#ef4444" stroke="currentColor" stroke-width="1.2"/>`,
    lock: `<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="2"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" fill="none" stroke="currentColor" stroke-width="2"/>`,
    spark: `<path d="M12 2.5l2.2 6.8L21 11.5l-6.8 2.2L12 20.5l-2.2-6.8L3 11.5l6.8-2.2z" fill="#fde047" stroke="#a16207" stroke-width="1.3" stroke-linejoin="round"/>`
  };

  function icon(name, size = 18, cls = "") {
    const p = PATHS[name] || PATHS.spark;
    return `<svg class="cv-svg ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  }

  root.CV_ICONS = { icon, PATHS };
})(window);
