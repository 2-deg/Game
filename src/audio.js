/* Crownvale v4 — Web Audio Foley, Gentle Dorian Harp Music & Ocean Ambience
 * Separate SFX, Music, and Ambience volume controls (zero external MP3 downloads!).
 */
(function (root) {
  "use strict";

  let ctx = null;
  let muted = false;
  let sfxVol = 0.8;
  let musicVol = 0.35;
  let ambVol = 0.28;
  let coinPitch = 0;
  let coinTimer = null;
  let musicTimer = null;
  let ambGain = null;
  let ambStarted = false;

  const SCALE = [293.66, 329.63, 349.23, 440.00, 493.88, 523.25, 587.33]; // D Dorian sunlit harbor mood
  let stepIdx = 0;

  function ensure() {
    if (muted) return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") ctx.resume();
      if (!ambStarted) startAmbience();
      return ctx;
    } catch (_) { return null; }
  }

  function startAmbience() {
    if (!ctx || ambStarted) return;
    ambStarted = true;
    try {
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const filt = ctx.createBiquadFilter();
      filt.type = "lowpass"; filt.frequency.value = 340;
      ambGain = ctx.createGain();
      ambGain.gain.value = muted ? 0 : ambVol * 0.08;
      src.connect(filt); filt.connect(ambGain); ambGain.connect(ctx.destination);
      src.start();
    } catch (_) {}
    if (!musicTimer) {
      musicTimer = setInterval(() => {
        if (muted || musicVol <= 0.01 || !ctx || ctx.state !== "running") return;
        const n = SCALE[[0, 2, 4, 3, 1, 5, 4, 6][stepIdx % 8]];
        stepIdx += 1;
        rawTone(n, 1.35, "sine", 0.032 * musicVol, n * 0.998, 0);
        if (stepIdx % 4 === 1) rawTone(n * 0.5, 2.0, "triangle", 0.024 * musicVol, n * 0.5, 0);
      }, 950);
    }
  }

  function rawTone(freq, dur, type, vol, endFreq, delay = 0) {
    if (!ctx || vol <= 0.0005) return;
    try {
      const t = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type || "triangle";
      o.frequency.setValueAtTime(freq, t);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (_) {}
  }

  function tone(freq, dur, type, vol, endFreq, delay = 0) {
    const c = ensure();
    if (!c || sfxVol <= 0.01) return;
    rawTone(freq, dur, type, (vol || 0.08) * sfxVol, endFreq, delay);
  }

  const audio = {
    unlock: () => ensure(),
    isMuted: () => muted,
    setMuted: (m) => {
      muted = !!m;
      if (ambGain) ambGain.gain.value = muted ? 0 : ambVol * 0.08;
    },
    setVolumes: ({ sfx, music, ambience } = {}) => {
      if (typeof sfx === "number") sfxVol = Math.max(0, Math.min(1, sfx));
      if (typeof music === "number") musicVol = Math.max(0, Math.min(1, music));
      if (typeof ambience === "number") {
        ambVol = Math.max(0, Math.min(1, ambience));
        if (ambGain) ambGain.gain.value = muted ? 0 : ambVol * 0.08;
      }
    },
    getVolumes: () => ({ sfx: sfxVol, music: musicVol, ambience: ambVol, muted }),
    tap: () => tone(520, 0.055, "sine", 0.045, 700),
    build: () => {
      tone(160, 0.11, "triangle", 0.12, 85);
      tone(340, 0.08, "square", 0.035, 190, 0.03);
      tone(660, 0.09, "sine", 0.05, 880, 0.07);
    },
    upgrade: () => {
      tone(440, 0.09, "triangle", 0.08, 554);
      tone(554, 0.1, "triangle", 0.08, 659, 0.07);
      tone(880, 0.2, "sine", 0.09, 1175, 0.14);
    },
    sell: () => {
      tone(680, 0.08, "sine", 0.06, 980);
      tone(980, 0.12, "sine", 0.06, 1320, 0.05);
    },
    coin: () => {
      const f = 820 + Math.min(10, coinPitch) * 65;
      coinPitch += 1;
      if (coinTimer) clearTimeout(coinTimer);
      coinTimer = setTimeout(() => { coinPitch = 0; }, 500);
      tone(f, 0.09, "sine", 0.055, f * 1.48);
    },
    bow: () => tone(420, 0.07, "triangle", 0.05, 190),
    sword: () => tone(280, 0.065, "sawtooth", 0.045, 120),
    cannon: () => {
      tone(115, 0.24, "sawtooth", 0.11, 36);
      tone(70, 0.2, "triangle", 0.12, 28);
    },
    magic: () => tone(520, 0.14, "sine", 0.06, 1080),
    frost: () => { tone(880, 0.12, "sine", 0.055, 1320); tone(1240, 0.14, "triangle", 0.04, 680, 0.04); },
    storm: () => { tone(190, 0.16, "sawtooth", 0.07, 65); tone(920, 0.08, "square", 0.03, 240, 0.02); },
    heal: () => { tone(523, 0.16, "sine", 0.055, 659); tone(659, 0.2, "sine", 0.05, 784, 0.08); },
    dash: () => tone(220, 0.16, "sawtooth", 0.065, 620),
    hit: () => tone(190, 0.06, "square", 0.035, 90),
    reveal: (tier) => {
      const base = 360 + tier * 70;
      tone(base, 0.15, "triangle", 0.07, base * 1.25);
      tone(base * 1.25, 0.18, "sine", 0.08, base * 1.5, 0.08);
      if (tier >= 3) tone(base * 2, 0.32, "triangle", 0.09, base * 2.5, 0.16);
    },
    horn: () => {
      tone(220, 0.28, "sawtooth", 0.07, 235);
      tone(294, 0.34, "sawtooth", 0.065, 310, 0.16);
      tone(440, 0.45, "triangle", 0.075, 440, 0.3);
    },
    win: () => {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, "triangle", 0.09, f * 1.02, i * 0.09));
    },
    lose: () => {
      tone(260, 0.24, "sawtooth", 0.07, 175);
      tone(175, 0.38, "sawtooth", 0.07, 92, 0.22);
    },
    platformPlace: () => {
      tone(180, 0.14, "triangle", 0.12, 95);
      tone(392, 0.16, "sine", 0.06, 523, 0.04);
      tone(587, 0.22, "triangle", 0.05, 784, 0.09);
    },
    heroAssign: () => {
      tone(440, 0.1, "triangle", 0.07, 587);
      tone(587, 0.18, "sine", 0.08, 880, 0.06);
    },
    bossWarn: () => {
      tone(146, 0.28, "sawtooth", 0.08, 110);
      tone(185, 0.28, "sawtooth", 0.06, 130, 0.18);
    },
    exposed: () => {
      tone(660, 0.12, "triangle", 0.08, 990);
      tone(990, 0.18, "sine", 0.07, 1320, 0.06);
    },
    treasure: () => {
      [587, 740, 880, 1175].forEach((f, i) => tone(f, 0.18, "sine", 0.07, f * 1.03, i * 0.06));
    },
    evolve: () => {
      [392, 494, 587, 784, 1175].forEach((f, i) => tone(f, 0.22, "triangle", 0.08, f * 1.02, i * 0.07));
    }
  };

  root.CV_AUDIO = audio;
})(window);
