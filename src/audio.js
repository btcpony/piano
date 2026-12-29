function init() {
  if (!ctx) {
    ctx = new AudioContext();
    bus = ctx.createDynamicsCompressor();
    bus.connect(ctx.destination);
    leadGain = ctx.createGain();
    leadGain.connect(bus);
    mix();
    bus.threshold.value = -16;
    bus.knee.value = 17;
    bus.ratio.value = 5;
    bus.attack.value = 0.003;
    bus.release.value = 0.23;
    const shape = (partials) =>
      ctx.createPeriodicWave(new Float32Array(partials.length), Float32Array.from(partials));
    wave = {
      low: shape([0, 1, 0.68, 0.32, 0.16, 0.085, 0.043, 0.023, 0.013]),
      mid: shape([0, 1, 0.38, 0.15, 0.065, 0.026, 0.012, 0.004]),
      high: shape([0, 1, 0.21, 0.055, 0.016, 0.004]),
      attack: shape([0, 0, 0.45, 0.68, 0.54, 0.32, 0.25, 0.18, 0.12, 0.08, 0.04]),
    };
  }
  ctx.resume();
}
function stop() {
  cancelBackground();
  for (let o of voices) o.stop();
  voices = [];
  buttons.forEach((b) => b.classList.remove("active"));
}
function ring(n) {
  let b = buttons.get(n.p);
  if (b) {
    b.classList.add("active");
    clearTimeout(b.off);
    b.off = setTimeout(
      () => {
        if (freestyle || mode || !remaining(i).some((a) => a.p === n.p))
          b.classList.remove("active");
      },
      Math.min(1100, n.d / rate),
    );
  }
  if (mute) return;
  init();
  playTone(n, ctx.currentTime);
}
function playTone(n, t) {
  const hz = 440 * 2 ** ((n.p - 69) / 12);
  const held = Math.max(0.045, Math.min(15, n.d / 1000 / rate));
  const bass = Math.min(1, Math.max(0, (70 - n.p) / 26));
  const high = Math.min(1, Math.max(0, (n.p - 65) / 22));
  const level = 0.122 * Math.max(0.01, n.v) * (1 + 0.78 * bass - 0.38 * high);
  function string(shape, cents, amount, attack, loss, tail) {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.setPeriodicWave(shape);
    o.frequency.value = hz;
    o.detune.value = cents;
    const peak = amount * level,
      sustain = Math.min(0.15, held * 0.6);
    const end = Math.max(0.00001, peak * 0.65 * Math.exp(-loss * (held - sustain)));
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(peak * 0.65, t + sustain);
    g.gain.exponentialRampToValueAtTime(end, t + held);
    g.gain.exponentialRampToValueAtTime(end * 0.12, t + held + tail * 0.38);
    g.gain.exponentialRampToValueAtTime(0.000001, t + held + tail);
    o.connect(g).connect(leadGain);
    o.startTime = t;
    o.start(t);
    o.stop(t + held + tail + 0.01);
    voices.push(o);
    o.onended = () => {
      let k = voices.indexOf(o);
      if (k >= 0) voices.splice(k, 1);
      o.disconnect();
      g.disconnect();
    };
  }
  const body = n.p < 56 ? wave.low : n.p < 74 ? wave.mid : wave.high;
  const release = 0.53 + 0.32 * bass - 0.12 * high;
  string(body, 0, 1, 0.006, 0.91 + 0.85 * high, release);
  string(body, 1.45 - 0.9 * high, 0.49, 0.009, 1.18 + high, release * 0.9);
  string(wave.attack, 2.8, 0.32 - 0.19 * high, 0.003, 13, 0.12);
}
