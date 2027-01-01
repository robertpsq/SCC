// SCC — synthesized dispatch sounds (WebAudio, no asset files)
(function () {
  const A = (SCC.audio = { enabled: true, vol: 0.5 });
  let ctx = null, master = null, noiseBuf = null;

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = A.vol;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  A.unlock = function () { init(); if (ctx.state === 'suspended') ctx.resume(); };
  A.setVol = function (v) { A.vol = v; if (master) master.gain.value = v; };

  function tone(freq, start, dur, type, gain, slideTo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, ctx.currentTime + start);
    if (slideTo) o.frequency.linearRampToValueAtTime(slideTo, ctx.currentTime + start + dur);
    const t0 = ctx.currentTime + start;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain || 0.2, t0 + 0.01);
    g.gain.setValueAtTime(gain || 0.2, t0 + dur - 0.03);
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(start, dur, gain, freq) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = 'bandpass'; f.frequency.value = freq || 1800; f.Q.value = 0.8;
    const t0 = ctx.currentTime + start;
    g.gain.setValueAtTime(gain || 0.08, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t0); s.stop(t0 + dur);
  }

  const SOUNDS = {
    p3: () => { tone(880, 0, 0.09, 'sine', 0.12); },
    p2: () => { tone(988, 0, 0.1, 'square', 0.06); tone(740, 0.13, 0.12, 'square', 0.06); },
    p1: () => { for (let i = 0; i < 3; i++) { tone(1046, i * 0.16, 0.1, 'square', 0.07); } },
    alert: () => { // 11-99 / major — warble tone like a priority radio alert
      for (let i = 0; i < 8; i++) tone(i % 2 ? 700 : 1050, i * 0.11, 0.11, 'sawtooth', 0.06);
    },
    radio: () => { noise(0, 0.07, 0.07, 2200); tone(1200, 0.06, 0.05, 'sine', 0.06); noise(0.12, 0.18, 0.03, 1500); },
    auto: () => { tone(660, 0, 0.05, 'sine', 0.05); tone(990, 0.06, 0.05, 'sine', 0.05); },
    good: () => { tone(660, 0, 0.08, 'triangle', 0.1); tone(990, 0.08, 0.14, 'triangle', 0.1); },
    bad: () => { tone(300, 0, 0.18, 'sawtooth', 0.07, 200); },
    click: () => { tone(1400, 0, 0.025, 'sine', 0.06); },
    buy: () => { tone(523, 0, 0.07, 'triangle', 0.1); tone(659, 0.07, 0.07, 'triangle', 0.1); tone(784, 0.14, 0.14, 'triangle', 0.1); },
    siren: () => { // short wail as units go Code 3
      const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + 0.15;
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(650, t0);
      for (let i = 0; i < 3; i++) { o.frequency.linearRampToValueAtTime(1350, t0 + i * 0.5 + 0.25); o.frequency.linearRampToValueAtTime(650, t0 + i * 0.5 + 0.5); }
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.035, t0 + 0.1); g.gain.setValueAtTime(0.035, t0 + 1.2); g.gain.linearRampToValueAtTime(0, t0 + 1.5);
      o.connect(f); f.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 1.55);
    },
    rank: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 0.2, 'triangle', 0.12)); },
  };
  A.play = function (name) {
    if (!A.enabled || !ctx) return;
    try { SOUNDS[name] && SOUNDS[name](); } catch (e) {}
  };
})();
