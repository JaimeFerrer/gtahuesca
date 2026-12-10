// Sonido sintetizado con WebAudio (sin archivos externos)
const Sfx = {
  ctx: null, master: null, muted: false, noiseBuf: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      this.ctx = new C();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.56 * SETTINGS.vol; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // Motor
      this.eng = this.ctx.createOscillator(); this.eng.type = 'sawtooth';
      this.engF = this.ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 400;
      this.engG = this.ctx.createGain(); this.engG.gain.value = 0;
      this.eng.connect(this.engF); this.engF.connect(this.engG); this.engG.connect(this.master); this.eng.start();
      // Sirena
      this.sir = this.ctx.createOscillator(); this.sir.type = 'square';
      this.sirG = this.ctx.createGain(); this.sirG.gain.value = 0;
      this.sir.connect(this.sirG); this.sirG.connect(this.master); this.sir.start();
    } catch (e) { this.ctx = null; }
  },
  toggle() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.56 * SETTINGS.vol; },
  noise(dur, freq, type, vol) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur);
  },
  tone(freq, dur, type, vol, slide) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur);
  },
  shot() { this.noise(0.14, 1800, 'highpass', 0.5); this.tone(180, 0.08, 'square', 0.12, 60); },
  crash(v) { this.noise(0.25, 500, 'lowpass', clamp(v, 0.1, 0.9)); },
  thump() { this.noise(0.12, 300, 'lowpass', 0.4); },
  boom() { this.noise(1.2, 220, 'lowpass', 1); this.tone(90, 0.8, 'sine', 0.4, 30); },
  pickup() { this.tone(880, 0.1, 'triangle', 0.2); setTimeout(() => this.tone(1320, 0.15, 'triangle', 0.2), 90); },
  horn() { this.tone(420, 0.35, 'square', 0.08); this.tone(530, 0.35, 'square', 0.06); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.25, 'triangle', 0.2), i * 130)); },
  fail() { [392, 330, 262].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'sawtooth', 0.1), i * 180)); },
  update(engineOn, speed, siren, time) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.eng.frequency.setTargetAtTime(38 + Math.abs(speed) * 0.22, t, 0.05);
    this.engF.frequency.setTargetAtTime(300 + Math.abs(speed) * 1.5, t, 0.05);
    this.engG.gain.setTargetAtTime(engineOn ? 0.05 : 0, t, 0.1);
    this.sir.frequency.setTargetAtTime(Math.floor(time * 2) % 2 ? 660 : 880, t, 0.01);
    this.sirG.gain.setTargetAtTime(siren * 0.035, t, 0.1);
  },
};
