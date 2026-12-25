/**
 * Procedural Web Audio synthesizer for Verdant Echoes.
 * Zero external audio files required; unlocks on first user gesture.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private droneGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.ensureAmbientDrone();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(mute ? 0 : 0.028, this.ctx.currentTime, 0.12);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureAmbientDrone(): void {
    if (!this.ctx || this.droneOsc) return;
    try {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 55;
      filter.type = 'lowpass';
      filter.frequency.value = 140;
      gain.gain.value = this.muted ? 0 : 0.028;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      this.droneOsc = osc;
      this.droneGain = gain;
    } catch {
      // Ignore audio init errors in restricted environments
    }
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, volume: number, cutoff: number): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const sampleCount = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 0.85;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  public playFootstep(): void {
    const jitter = 0.92 + Math.random() * 0.16;
    this.noise(0.055, 0.045, 340 * jitter);
  }

  public playSlash(): void {
    const jitter = 0.93 + Math.random() * 0.14;
    this.noise(0.11, 0.11, 1650 * jitter);
    this.tone(420 * jitter, 140, 0.09, 'triangle', 0.06);
  }

  public playDash(): void {
    this.noise(0.14, 0.09, 760);
    this.tone(240, 110, 0.13, 'sine', 0.07);
  }

  public playHitEnemy(heavy = false): void {
    const jitter = 0.92 + Math.random() * 0.16;
    this.tone((heavy ? 180 : 240) * jitter, 75, heavy ? 0.14 : 0.09, 'square', heavy ? 0.11 : 0.075);
    this.noise(heavy ? 0.12 : 0.07, 0.08, 920);
  }

  public playEnemyKo(): void {
    this.tone(280, 95, 0.18, 'sawtooth', 0.07);
    this.tone(180, 62, 0.25, 'triangle', 0.08, 0.05);
  }

  public playEnemyTelegraph(): void {
    this.tone(220, 490, 0.22, 'sine', 0.048);
  }

  public playPlayerHurt(): void {
    this.tone(160, 58, 0.2, 'sawtooth', 0.11);
    this.noise(0.12, 0.11, 420);
  }

  public playShield(): void {
    this.tone(420, 660, 0.16, 'triangle', 0.08);
    this.tone(630, 880, 0.22, 'sine', 0.06, 0.05);
  }

  public playPickup(kind: 'gold' | 'key' | 'potion' | 'mana' | 'relic'): void {
    if (kind === 'gold') {
      const jitter = 0.94 + Math.random() * 0.12;
      this.tone(880 * jitter, 1175 * jitter, 0.09, 'square', 0.045);
      this.tone(1320 * jitter, 1320 * jitter, 0.11, 'triangle', 0.045, 0.05);
    } else if (kind === 'key') {
      this.tone(660, 880, 0.1, 'triangle', 0.08);
      this.tone(990, 1320, 0.18, 'triangle', 0.08, 0.08);
    } else if (kind === 'relic') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        this.tone(f, f * 1.02, 0.26, 'triangle', 0.085, i * 0.09)
      );
    } else {
      this.tone(520, 780, 0.16, 'sine', 0.07);
      this.tone(780, 1040, 0.2, 'sine', 0.055, 0.07);
    }
  }

  public playLever(): void {
    this.tone(150, 110, 0.11, 'square', 0.08);
    this.tone(110, 210, 0.15, 'triangle', 0.08, 0.12);
    this.noise(0.18, 0.07, 320);
  }

  public playChestOpen(): void {
    this.tone(240, 320, 0.12, 'triangle', 0.07);
    [523.25, 659.25, 783.99].forEach((f, i) =>
      this.tone(f, f, 0.14, 'square', 0.04, 0.1 + i * 0.065)
    );
  }

  public playCrateBreak(): void {
    this.noise(0.11, 0.1, 680);
    this.tone(190, 75, 0.1, 'square', 0.06);
  }

  public playVictory(): void {
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, f, 0.34, 'triangle', 0.085, i * 0.11)
    );
  }

  public playDefeat(): void {
    [293.66, 261.63, 220, 164.81].forEach((f, i) =>
      this.tone(f, f * 0.96, 0.32, 'sawtooth', 0.055, i * 0.14)
    );
  }
}
