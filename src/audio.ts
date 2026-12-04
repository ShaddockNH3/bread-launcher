import type { Mode } from './config';

type AudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

/** 双模式 Web Audio 合成器：丑版刺耳方波升调 vs 正常版柔和正弦气泡 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private lastBlipAt = -1e9;
  private lastSweepAt = -1e9;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** 播放主音效，40ms 内节流防炸音 */
  blip(freq: number, enabled: boolean, mode: Mode = 'ugly', combo = 0): void {
    if (!enabled) return;
    const now = performance.now();
    if (now - this.lastBlipAt < 40) return;
    this.lastBlipAt = now;

    const ac = this.getContext();
    if (!ac) return;

    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const t = ac.currentTime;

      if (mode === 'clean') {
        const cleanFreq = freq * (1 + Math.min(combo, 10) * 0.025);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(cleanFreq, t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(120, cleanFreq * 0.62), t + 0.11);
        gain.gain.setValueAtTime(0.055, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.14);
      } else {
        const uglyFreq = freq * (1 + Math.min(combo, 18) * 0.045);
        osc.type = 'square';
        osc.frequency.setValueAtTime(uglyFreq, t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(60, uglyFreq / 3), t + 0.16);
        gain.gain.setValueAtTime(0.07, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      }
    } catch {
      // 浏览器未解锁音频上下文时静默忽略
    }
  }

  /** 长按蓄力时的提示音 */
  chargeTick(progress: number, enabled: boolean, mode: Mode): void {
    const base = mode === 'clean' ? 320 + progress * 260 : 180 + progress * 480;
    this.blip(base, enabled, mode, 0);
  }

  /** 鼠标拨飞面包堆时的轻响 */
  sweepSound(enabled: boolean, mode: Mode): void {
    if (!enabled) return;
    const now = performance.now();
    if (now - this.lastSweepAt < 110) return;
    this.lastSweepAt = now;
    this.blip(mode === 'clean' ? 520 : 240, enabled, mode, 0);
  }
}
