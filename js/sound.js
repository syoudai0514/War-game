// ============================================================
//  sound.js — WebAudio だけで鳴らす効果音とBGM(音声ファイルなし)
//  最初のユーザー操作で unlock() を呼ぶこと。
// ============================================================
let ctx = null, master = null, muted = false, noiseBuf = null;
let mode = null, step = 0, nextT = 0, timer = 0;

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    timer = setInterval(schedule, 60);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
export function setMuted(v) { muted = v; if (master) master.gain.value = v ? 0 : 0.9; }
export function suspend() { ctx?.suspend().catch(() => {}); }

function tone(f, dur, type = 'square', g = .08, to = 0, at = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), a = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(a).connect(master); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, g = .1, cut = 1200, at = 0, type = 'lowpass') {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), a = ctx.createGain(), f = ctx.createBiquadFilter();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = cut;
  a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f).connect(a).connect(master); s.start(t, Math.random() * .5, dur + .02);
}
const last = {};
const every = (k, s) => { const t = ctx ? ctx.currentTime : 0; if (t - (last[k] ?? -9) < s) return false; last[k] = t; return true; };

export const sfx = {
  shot(w) {
    if (!every('shot', .07)) return;
    if (w === 'laser') tone(1500, .07, 'sawtooth', .014, 500);
    else if (w === 'rocket') noise(.14, .05, 700);
    else if (w === 'shotgun') noise(.1, .06, 1600);
    else noise(.045, .035, 2600, 0, 'bandpass');
  },
  kill() { if (every('kill', .05)) tone(300 + Math.random() * 160, .06, 'triangle', .05, 120); },
  tick(good) { if (every('tick', .04)) tone(good ? 900 + Math.random() * 80 : 420, .03, 'square', .02); },
  gate(good) { if (good) [523, 659, 880].forEach((f, i) => tone(f, .12, 'triangle', .1, 0, i * .05)); else tone(220, .25, 'sawtooth', .09, 90); },
  crate() { noise(.18, .14, 1500); [660, 990, 1320].forEach((f, i) => tone(f, .1, 'square', .05, 0, .05 + i * .06)); },
  boom(big) { if (every('boom', .07)) { noise(big ? .4 : .2, big ? .22 : .08, big ? 700 : 900); tone(big ? 110 : 140, big ? .35 : .16, 'sine', big ? .22 : .08, 38); } },
  hurt() { if (every('hurt', .09)) { noise(.1, .09, 800); tone(180, .1, 'square', .045, 90); } },
  bolt() { if (every('bolt', .2)) { noise(.22, .13, 5200, 0, 'highpass'); tone(1800, .16, 'sawtooth', .035, 90); } },
  warn() { [0, .16, .32].forEach((t) => tone(760, .09, 'square', .055, 0, t)); },
  boss() { [0, .35, .7].forEach((t) => { tone(98, .3, 'sawtooth', .13, 80, t); tone(147, .3, 'sawtooth', .07, 130, t); }); },
  jet() { noise(1.3, .16, 1800); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, .2, 'square', .06, 0, i * .11)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, .28, 'triangle', .11, 0, i * .17)); },
  merge(lv) { const f = 440 * Math.pow(1.06, Math.min(lv, 16)); [1, 1.25, 1.5, 2].forEach((k, i) => tone(f * k, .13, 'triangle', .11, 0, i * .045)); },
  buy() { tone(620, .06, 'square', .05); tone(930, .08, 'square', .05, 0, .05); },
  tap() { tone(700, .035, 'triangle', .06); },
  no() { tone(170, .13, 'square', .05); },
  pickup() { if (every('pickup', .045)) tone(1250 + Math.random() * 260, .05, 'triangle', .035); },
  coin() { tone(1050, .05, 'triangle', .06); tone(1580, .08, 'triangle', .06, 0, .045); },
};

// ── BGM: 16分音符のシーケンサ ──
const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
const SONGS = {
  home:   { bpm: 96,  bass: [45, 0, 0, 45, 0, 0, 52, 0, 41, 0, 0, 41, 0, 0, 48, 0], lead: [69, 0, 72, 0, 76, 0, 0, 74, 72, 0, 69, 0, 65, 0, 67, 0], kick: 0x1111, hat: 0x4444 },
  battle: { bpm: 138, bass: [40, 40, 0, 40, 0, 40, 43, 0, 45, 45, 0, 45, 0, 47, 43, 0], lead: [64, 0, 0, 67, 0, 0, 71, 0, 69, 0, 67, 0, 64, 0, 62, 0], kick: 0x1111, hat: 0x5555 },
  boss:   { bpm: 156, bass: [38, 38, 38, 0, 38, 38, 41, 0, 38, 38, 38, 0, 44, 0, 43, 0], lead: [62, 0, 65, 0, 68, 0, 65, 0, 62, 0, 69, 0, 68, 0, 65, 0], kick: 0x5511, hat: 0xffff },
};
export function music(m) { if (m === mode) return; mode = m; step = 0; if (ctx) nextT = ctx.currentTime + .08; }
function schedule() {
  if (!ctx || muted || !mode || ctx.state !== 'running') return;
  const s = SONGS[mode], d = 60 / s.bpm / 4;
  if (nextT < ctx.currentTime) nextT = ctx.currentTime + .02;
  while (nextT < ctx.currentTime + .15) {
    const i = step % 16, at = nextT - ctx.currentTime, bar = Math.floor(step / 16) % 4;
    if (s.bass[i]) tone(N(s.bass[i] + (bar === 3 ? -2 : 0)), d * 1.5, 'triangle', .1, 0, at);
    if (s.lead[i] && bar % 2) tone(N(s.lead[i] + (bar === 3 ? -2 : 0)), d * 1.7, 'square', .016, 0, at);
    if (s.kick >> i & 1) tone(130, .12, 'sine', .15, 42, at);
    if (s.hat >> i & 1) noise(.03, .02, 7000, at, 'highpass');
    if (i % 8 === 4) noise(.09, .045, 2200, at, 'bandpass');
    nextT += d; step++;
  }
}
