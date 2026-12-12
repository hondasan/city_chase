const MUTE_STORAGE_KEY = 'citychase_sound_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(this.muted));
    } catch {
      // ignore
    }
    return this.muted;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delay = 0,
    endFreq?: number,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTap(): void {
    this.tone(540, 0.06, 'triangle', 0.05, 0, 420);
  }

  playHeliMove(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    // 軽い風切りノイズ + 低音ローターパルス
    const bufferSize = Math.floor(ctx.sampleRate * 0.16);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(280, ctx.currentTime + 0.16);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    this.tone(110, 0.14, 'sawtooth', 0.03, 0, 82);
  }

  playScan(): void {
    this.tone(680, 0.12, 'sine', 0.05, 0, 1240);
    this.tone(920, 0.14, 'sine', 0.04, 0.09, 1480);
  }

  playEmpty(): void {
    this.tone(240, 0.12, 'sine', 0.05, 0, 170);
  }

  playClueFound(): void {
    this.tone(587.33, 0.14, 'triangle', 0.07, 0);
    this.tone(880, 0.2, 'triangle', 0.07, 0.09);
    this.tone(1174.66, 0.28, 'sine', 0.06, 0.18);
  }

  playCulpritHide(): void {
    this.tone(190, 0.18, 'triangle', 0.06, 0, 130);
    this.tone(290, 0.16, 'sine', 0.04, 0.06, 220);
  }

  playArrest(): void {
    // パトカーサイレン風の2音×2セット + フィニッシュ和音
    for (let i = 0; i < 2; i++) {
      const offset = i * 0.36;
      this.tone(660, 0.18, 'sawtooth', 0.06, offset, 880);
      this.tone(880, 0.18, 'sawtooth', 0.06, offset + 0.18, 660);
    }
    this.tone(523.25, 0.4, 'triangle', 0.08, 0.72);
    this.tone(659.25, 0.4, 'triangle', 0.07, 0.74);
  }

  playEscape(): void {
    this.tone(330, 0.22, 'sawtooth', 0.05, 0);
    this.tone(392, 0.22, 'sawtooth', 0.05, 0.16);
    this.tone(493.88, 0.45, 'triangle', 0.07, 0.32);
  }

  playLateRoundAlert(): void {
    this.tone(440, 0.1, 'square', 0.035, 0);
    this.tone(440, 0.12, 'square', 0.035, 0.15);
  }

  playPing(): void {
    this.tone(980, 0.18, 'sine', 0.055, 0, 620);
  }

  playStamp(): void {
    this.tone(720, 0.08, 'triangle', 0.05, 0, 960);
  }
}

export const sound = new SoundEngine();
