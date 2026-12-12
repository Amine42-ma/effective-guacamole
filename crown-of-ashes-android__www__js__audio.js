'use strict';
/* Tiny WebAudio synth: no audio files needed. */
const Sfx = (() => {
  let ac = null, master = null, on = true, drone = null;
  const init = () => {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
      const g = ac.createGain(); g.gain.value = .035; g.connect(master);
      drone = [55, 82.4, 110.3].map((f, i) => { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = i * 7; o.connect(g); o.start(); return o; });
      drone.gain = g;
    } catch (e) { ac = null; }
  };
  const tone = (f, d, type = 'square', v = .15, slide = 0, delay = 0) => {
    if (!ac || !on) return; const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g); g.connect(master); o.start(t); o.stop(t + d + .02);
  };
  const noise = (d, v = .2, f = 1800, type = 'lowpass') => {
    if (!ac || !on) return; const t = ac.currentTime, n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), c = b.getChannelData(0);
    for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; fl.type = type; fl.frequency.value = f; g.gain.value = v;
    s.connect(fl); fl.connect(g); g.connect(master); s.start(t);
  };
  const S = {
    swing: () => noise(.14, .12, 2500, 'highpass'),
    hit: () => { noise(.12, .25, 900); tone(140, .12, 'square', .12, -60); },
    hurt: () => { tone(300, .25, 'sawtooth', .16, -200); noise(.1, .15, 600); },
    pick: () => { tone(660, .09, 'square', .1); tone(990, .12, 'square', .1, 0, .08); },
    shard: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .35, 'triangle', .14, 0, i * .09)),
    lvl: () => [392, 494, 587, 784].forEach((f, i) => tone(f, .25, 'square', .1, 0, i * .08)),
    roll: () => noise(.2, .1, 700),
    boom: () => { noise(.5, .35, 300); tone(70, .4, 'sine', .3, -40); },
    shoot: () => tone(520, .12, 'triangle', .12, -300),
    fire: () => noise(.3, .18, 1200),
    heal: () => [523, 659, 784].forEach((f, i) => tone(f, .3, 'sine', .12, 0, i * .07)),
    die: () => { noise(.35, .25, 500); tone(180, .35, 'sawtooth', .12, -120); },
    ui: () => tone(480, .05, 'square', .06)
  };
  return { init, play: n => { try { S[n] && S[n](); } catch (e) { } }, set: v => { on = v; if (drone) drone.gain.gain.value = v ? .035 : 0; }, get on() { return on; } };
})();
