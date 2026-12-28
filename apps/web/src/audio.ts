// Zero-dependency Web Audio synthesizer for Spacetown ambient sound & chimes

class CosmicAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padOsc1: OscillatorNode | null = null;
  private padOsc2: OscillatorNode | null = null;
  private muted = true;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private ensureAmbientPad(ctx: AudioContext): void {
    if (this.padOsc1 || !this.masterGain) return;
    try {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 240;
      filter.Q.value = 0.7;

      const padGain = ctx.createGain();
      padGain.gain.value = 0.032;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 55; // A1

      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = 82.41; // E2 (warm fifth)

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(padGain);
      padGain.connect(this.masterGain);

      osc1.start();
      osc2.start();

      this.padOsc1 = osc1;
      this.padOsc2 = osc2;
    } catch {
      // Audio unavailable
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggle(): boolean {
    this.muted = !this.muted;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return !this.muted;

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);

    if (!this.muted) {
      this.ensureAmbientPad(ctx);
      this.masterGain.gain.linearRampToValueAtTime(1.0, now + 0.85);
      this.playSpark();
    } else {
      this.masterGain.gain.linearRampToValueAtTime(0.0, now + 0.35);
    }
    return !this.muted;
  }

  public playWarp(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(92, now);
      osc.frequency.exponentialRampToValueAtTime(164, now + 0.25);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.62);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(220, now);
      filter.frequency.exponentialRampToValueAtTime(640, now + 0.22);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.62);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.68);
    } catch {
      // ignore
    }
  }

  public playUnwrapChime(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      // Interstellar-inspired D major 5-note harmonic swell
      const notes = [146.83, 220.0, 293.66, 369.99, 440.0];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;

        const start = now + idx * 0.16;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.036 / (1 + idx * 0.14), start + 0.55);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 3.2);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 3.3);
      });
    } catch {
      // ignore
    }
  }

  public playSpark(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      const notes = [880, 1318.51]; // A5 -> E6 crystalline bell
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;

        const start = now + idx * 0.085;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.042, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.72);

        osc.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 0.76);
      });
    } catch {
      // ignore
    }
  }

  public dispose(): void {
    try {
      this.padOsc1?.stop();
      this.padOsc2?.stop();
      this.padOsc1 = null;
      this.padOsc2 = null;
      void this.ctx?.close();
      this.ctx = null;
      this.masterGain = null;
    } catch {
      // ignore
    }
  }
}

export const cosmicAudio = new CosmicAudio();
