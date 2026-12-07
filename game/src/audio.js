// All sound is synthesized with WebAudio: kicks, whistles, post pings and a
// crowd that swells when the ball crosses the line. No audio files, no network.
export class CrowdAudio {
  constructor() { this.ctx = null; this.muted = false; this.crowdGain = null; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startCrowd();
  }
  startCrowd() {
    const ctx = this.ctx, len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.02 * white) / 1.02; data[i] = last * 3.2; }
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 520; filter.Q.value = 0.45;
    this.crowdGain = ctx.createGain(); this.crowdGain.gain.value = 0.055;
    src.connect(filter).connect(this.crowdGain).connect(this.master);
    src.start();
  }
  swell(amount = 0.32, seconds = 2.4) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, g = this.crowdGain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.05), t);
    g.linearRampToValueAtTime(amount, t + 0.18);
    g.exponentialRampToValueAtTime(0.055, t + seconds);
  }
  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  noiseBurst(dur, freq, vol) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = freq;
    const gain = ctx.createGain(); gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }
  kick(power = 0.5) { this.noiseBurst(0.09, 420 + power * 500, 0.16 + power * 0.22); this.tone(96, 0.1, 'sine', 0.2, 52); }
  pass() { this.kick(0.28); }
  tackle() { this.noiseBurst(0.14, 700, 0.2); }
  post() { this.tone(1180, 0.5, 'triangle', 0.16, 940); this.swell(0.16, 1.2); }
  save() { this.noiseBurst(0.12, 900, 0.22); this.swell(0.2, 1.5); }
  whistle(times = 1) { for (let i = 0; i < times; i++) this.tone(2350, times > 1 ? 0.34 : 0.22, 'square', 0.045, 2250, i * 0.42); }
  goal() {
    this.swell(0.42, 3.4);
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.13, null, i * 0.11));
    this.noiseBurst(0.5, 2600, 0.1);
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
