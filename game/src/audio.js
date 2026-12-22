// All sound is synthesised with WebAudio: engine hum that follows speed,
// countdown beeps, pickup chimes, boost whoosh, one solid thud per hit and a
// short fanfare. No audio files, so the game loads nothing at all.

export class KartAudio {
  constructor() {
    this.context = null;
    this.muted = false;
    this.engineOscillator = null;
    this.engineGain = null;
  }

  ensureStarted() {
    if (this.context || typeof window === 'undefined' || !window.AudioContext) return;
    try {
      this.context = new window.AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.context.destination);
      this.engineOscillator = this.context.createOscillator();
      this.engineOscillator.type = 'sawtooth';
      this.engineGain = this.context.createGain();
      this.engineGain.gain.value = 0;
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      this.engineOscillator.connect(filter).connect(this.engineGain).connect(this.master);
      this.engineOscillator.start();
    } catch {
      this.context = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  engine(speedRatio, boosting) {
    if (!this.context || !this.engineOscillator) return;
    const now = this.context.currentTime;
    const pitch = 70 + speedRatio * 190 + (boosting ? 55 : 0);
    this.engineOscillator.frequency.setTargetAtTime(pitch, now, 0.06);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.028 + speedRatio * 0.05, now, 0.09);
  }

  tone(frequency, seconds, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  countdownBeep(final) {
    this.tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.14);
  }

  pickup() {
    this.tone(660, 0.12, 'triangle', 0.16);
    this.tone(990, 0.16, 'triangle', 0.16, null, 0.09);
  }

  itemReady() {
    this.tone(1175, 0.14, 'triangle', 0.15);
    this.tone(1568, 0.2, 'triangle', 0.15, null, 0.1);
  }

  boost() {
    this.tone(320, 0.45, 'sawtooth', 0.1, 980);
  }

  driftCharged() {
    this.tone(1319, 0.18, 'triangle', 0.14, 1760);
  }

  hit() {
    this.tone(150, 0.3, 'square', 0.2, 55);
    this.tone(90, 0.4, 'sine', 0.24, 40, 0.02);
  }

  shieldPop() {
    this.tone(520, 0.25, 'sine', 0.18, 1180);
  }

  lapBell(finalLap) {
    this.tone(finalLap ? 1047 : 784, 0.3, 'triangle', 0.17);
    if (finalLap) this.tone(1319, 0.4, 'triangle', 0.17, null, 0.16);
  }

  fanfare(won) {
    const notes = won ? [523, 659, 784, 1047, 784, 1047] : [392, 440, 523, 440];
    notes.forEach((note, i) => this.tone(note, 0.34, 'triangle', 0.17, null, i * 0.17));
  }

  click() {
    this.tone(740, 0.07, 'triangle', 0.1);
  }
}
