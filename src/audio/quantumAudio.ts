export class QuantumAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private fxGain: GainNode | null = null;
  private humOsc1: OscillatorNode | null = null;
  private humOsc2: OscillatorNode | null = null;
  private lfoOsc: OscillatorNode | null = null;

  private muted = true;
  private masterVolume = 0.65;
  private ambientVolume = 0.45;
  private fxVolume = 0.75;
  private started = false;

  public initIfNeeded(): void {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.ambientGain = this.ctx.createGain();
    this.fxGain = this.ctx.createGain();

    this.ambientGain.connect(this.masterGain);
    this.fxGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applyVolumes();
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.ambientGain || this.started) return;
    this.started = true;

    // Deep 55Hz nuclear reactor hum + 110Hz harmonic
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    filter.Q.value = 2.4;
    filter.connect(this.ambientGain);

    this.humOsc1 = this.ctx.createOscillator();
    this.humOsc1.type = 'sawtooth';
    this.humOsc1.frequency.value = 55;
    const g1 = this.ctx.createGain();
    g1.gain.value = 0.22;
    this.humOsc1.connect(g1);
    g1.connect(filter);

    this.humOsc2 = this.ctx.createOscillator();
    this.humOsc2.type = 'sine';
    this.humOsc2.frequency.value = 110.5;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.14;
    this.humOsc2.connect(g2);
    g2.connect(filter);

    // Subtle mechanical LFO modulation
    this.lfoOsc = this.ctx.createOscillator();
    this.lfoOsc.type = 'sine';
    this.lfoOsc.frequency.value = 0.35;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 35;
    this.lfoOsc.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    this.humOsc1.start();
    this.humOsc2.start();
    this.lfoOsc.start();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.ambientGain || !this.fxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(this.ambientVolume, now, 0.04);
    this.fxGain.gain.setTargetAtTime(this.fxVolume, now, 0.04);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted) {
      this.initIfNeeded();
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      this.startAmbientBed();
    }
    this.applyVolumes();
  }

  public setMasterVolume(v: number): void {
    this.masterVolume = Math.max(0, Math.min(1, v));
    this.applyVolumes();
  }

  public setAmbientVolume(v: number): void {
    this.ambientVolume = Math.max(0, Math.min(1, v));
    this.applyVolumes();
  }

  public setFxVolume(v: number): void {
    this.fxVolume = Math.max(0, Math.min(1, v));
    this.applyVolumes();
  }

  public playSpawnSequence(): void {
    if (this.muted) return;
    this.initIfNeeded();
    if (!this.ctx || !this.fxGain) return;
    const now = this.ctx.currentTime;

    // Energy charge sweep
    const sweep = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    sweep.type = 'triangle';
    sweep.frequency.setValueAtTime(110, now);
    sweep.frequency.exponentialRampToValueAtTime(520, now + 0.9);
    sweep.frequency.exponentialRampToValueAtTime(220, now + 1.5);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    sweep.connect(gain);
    gain.connect(this.fxGain);
    sweep.start(now);
    sweep.stop(now + 1.65);

    // Harmonic activation chord
    [220, 329.63, 440].forEach((freq, i) => {
      if (!this.ctx || !this.fxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.65 + i * 0.08);
      g.gain.setValueAtTime(0.001, now + 0.65 + i * 0.08);
      g.gain.linearRampToValueAtTime(0.11, now + 0.8 + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      osc.connect(g);
      g.connect(this.fxGain);
      osc.start(now + 0.65 + i * 0.08);
      osc.stop(now + 2.25);
    });
  }

  public playSyncPulse(): void {
    if (this.muted) return;
    this.initIfNeeded();
    if (!this.ctx || !this.fxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(330, now + 0.45);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.55);
  }

  public playQuantumCollapse(): void {
    if (this.muted) return;
    this.initIfNeeded();
    if (!this.ctx || !this.fxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.8);

    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.8);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.9);
  }

  public playContainmentAlert(): void {
    if (this.muted) return;
    this.initIfNeeded();
    if (!this.ctx || !this.fxGain) return;
    const now = this.ctx.currentTime;

    for (let i = 0; i < 2; i++) {
      const start = now + i * 0.28;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(240, start);
      osc.frequency.setValueAtTime(180, start + 0.12);
      g.gain.setValueAtTime(0.12, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(g);
      g.connect(this.fxGain);
      osc.start(start);
      osc.stop(start + 0.25);
    }
  }

  public dispose(): void {
    try {
      this.humOsc1?.stop();
      this.humOsc2?.stop();
      this.lfoOsc?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore already-closed audio context
    }
    this.ctx = null;
  }
}
