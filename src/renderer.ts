import { EMOJIS, type Mode } from './config';
import type { BreadItem } from './physics';

const FONT = 64;
const LBOX = 132;
const DEG = Math.PI / 180;
const TOAST_BODY = new Path2D(
  'M5 14 Q5 5 12 5 Q17 5 20 8 Q23 5 29 5 Q37 5 37 14 V26 Q37 31 31 31 H11 Q5 31 5 26 Z',
);
const TOAST_NOTCH = new Path2D('M15 12 v12 M21 11 v13 M27 12 v12');

/** 负责预烘焙精灵图与高帧率全屏 Canvas 批量绘制 */
export class SpriteRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private dpr = 0;
  private litSprites: HTMLCanvasElement[] = [];
  private dimSprites: HTMLCanvasElement[] = [];
  private toastSprite: HTMLCanvasElement | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('无法初始化 2D Canvas 上下文');
    }
    this.ctx = context;
  }

  private createSpriteCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(LBOX * this.dpr);
    const g = c.getContext('2d');
    if (!g) {
      throw new Error('无法创建精灵离屏画布');
    }
    g.scale(this.dpr, this.dpr);
    return [c, g];
  }

  private bakeEmoji(ch: string, lit: boolean): HTMLCanvasElement {
    const [c, g] = this.createSpriteCanvas();
    const mid = LBOX / 2;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `${FONT}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    if (lit) {
      g.shadowColor = 'rgba(255,215,0,.95)';
      g.shadowBlur = 9 * this.dpr;
      g.fillText(ch, mid, mid);
      g.shadowColor = 'rgba(160,32,240,.8)';
      g.shadowBlur = 20 * this.dpr;
      g.fillText(ch, mid, mid);
    } else {
      g.shadowColor = 'rgba(255,215,0,.5)';
      g.shadowBlur = 6 * this.dpr;
      g.fillText(ch, mid, mid);
    }
    g.shadowBlur = 0;
    g.fillText(ch, mid, mid);
    return c;
  }

  private bakeToast(): HTMLCanvasElement {
    const [c, g] = this.createSpriteCanvas();
    const scale = (FONT * 1.08) / 42;
    g.translate(LBOX / 2, LBOX / 2);
    g.scale(scale, scale);
    g.translate(-21, -18.5);
    g.fillStyle = '#F6DDB4';
    g.fill(TOAST_BODY);
    g.lineJoin = 'round';
    g.strokeStyle = '#E4BC85';
    g.lineWidth = 1.7;
    g.stroke(TOAST_BODY);
    g.globalAlpha = 0.72;
    g.lineCap = 'round';
    g.lineWidth = 1.4;
    g.stroke(TOAST_NOTCH);
    return c;
  }

  private bakeSprites(): void {
    this.litSprites = [];
    this.dimSprites = [];
    for (const emoji of EMOJIS) {
      this.litSprites.push(this.bakeEmoji(emoji, true));
      this.dimSprites.push(this.bakeEmoji(emoji, false));
    }
    this.toastSprite = this.bakeToast();
  }

  /** 同步画布像素尺寸与设备像素比 */
  resize(width: number, height: number): void {
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (nextDpr !== this.dpr) {
      this.dpr = nextDpr;
      this.bakeSprites();
    }
    const pixelW = Math.round(width * this.dpr);
    const pixelH = Math.round(height * this.dpr);
    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
    }
  }

  /** 绘制整帧面包粒子 */
  paint(items: readonly BreadItem[], mode: Mode): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    const clean = mode === 'clean';
    const d = this.dpr;
    const half = LBOX / 2;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || it.gone) continue;

      const sprite = clean
        ? this.toastSprite
        : it.dead
          ? this.dimSprites[it.kind]
          : this.litSprites[it.kind];
      if (!sprite) continue;

      const scale = (it.size / FONT) * d;
      const rad = it.rot * DEG;
      const cs = Math.cos(rad) * scale;
      const sn = Math.sin(rad) * scale;

      if (it.stuck) {
        ctx.globalAlpha = Math.max(0.08, it.stuckAlpha);
        // 贴屏面包略微压扁增加糊脸感
        ctx.setTransform(cs * 1.15, sn * 1.15, -sn * 0.88, cs * 0.88, it.x * d, it.y * d);
      } else {
        ctx.globalAlpha = 1;
        ctx.setTransform(cs, sn, -sn, cs, it.x * d, it.y * d);
      }
      ctx.drawImage(sprite, -half, -half, LBOX, LBOX);
    }

    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
