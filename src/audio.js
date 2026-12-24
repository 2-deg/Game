/* Crownvale — Crisp Tactile Web Audio Foley Synthesizer (Zero external audio files needed) */
(function (root) {
  "use strict";

  let ctx = null;
  let muted = false;
  let coinPitch = 0;
  let coinTimer = null;

  function ensure() {
    if (muted) return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    } catch (_) { return null; }
  }

  function tone(freq, dur, type, vol, endFreq, delay = 0) {
    const c = ensure();
    if (!c) return;
    try {
      const t = c.currentTime + delay;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || "triangle";
      o.frequency.setValueAtTime(freq, t);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
      g.gain.setValueAtTime(vol || 0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(c.destination);
      o.start(t);
      o.stop(t + dur + 0.01);
    } catch (_) {}
  }

  const audio = {
    isMuted: () => muted,
    setMuted: (m) => { muted = !!m; },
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
    dash: () => tone(220, 0.16, "sawtooth", 0.065, 620),
    hit: () => tone(190, 0.06, "square", 0.035, 90),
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
    }
  };

  root.CV_AUDIO = audio;
})(window);
