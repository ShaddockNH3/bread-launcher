import { type BreadKind, MAX_BREADS, type Mode, PHYSICS_CONSTANTS } from './config';

/** 单个面包粒子的物理状态 */
export interface BreadItem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  jit: number;
  size: number;
  kind: BreadKind;
  bounces: number;
  dead: boolean;
  gone: boolean;
  countedLanded: boolean;
  /** 丑版专属：10% 变异贴屏面包，糊在屏幕上慢慢下滑 */
  stuck: boolean;
  stuckAlpha: number;
  stuckSlideVy: number;
  stuckDelayFrames: number;
  stackOffset: number;
  hitTitle: boolean;
}

export interface ViewportMetrics {
  width: number;
  height: number;
  groundY: number;
  titleBottom: number;
  titleLeft: number;
  titleRight: number;
}

export interface SpawnOptions {
  power?: number;
  angleRad?: number;
  allowStuck?: boolean;
  rng?: () => number;
}

export interface PhysicsCallbacks {
  onWhack?: (x: number, y: number) => void;
  onBounceAudio?: () => void;
  onLand?: () => void;
  onHitTitle?: (impactVx: number) => void;
  onSplat?: (x: number, y: number) => void;
}

/** 计算某位置底部已有堆积高度，让面包轻微叠出小山丘 */
function computeStackOffset(items: readonly BreadItem[], x: number): number {
  const bucket = Math.floor(x / PHYSICS_CONSTANTS.stackBucketWidth);
  let count = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it?.dead && !it.gone && Math.floor(it.x / PHYSICS_CONSTANTS.stackBucketWidth) === bucket) {
      count += 1;
    }
  }
  return Math.min(PHYSICS_CONSTANTS.maxStackHeight, count * PHYSICS_CONSTANTS.stackStepHeight);
}

/** 在指定位置生成一个面包粒子；超上限时优先回收已落地的旧面包 */
export function spawnBread(
  items: BreadItem[],
  ox: number,
  oy: number,
  mode: Mode,
  options: SpawnOptions = {},
): BreadItem {
  const rng = options.rng ?? Math.random;
  if (items.length >= MAX_BREADS) {
    let idx = items.findIndex((item) => item.dead);
    if (idx < 0) idx = 0;
    items.splice(idx, 1);
  }

  const size = 28 + rng() * 44;
  const angle = options.angleRad ?? ((-155 + rng() * 130) * Math.PI) / 180;
  const speed = options.power ?? 13 + rng() * 15;
  const r0 = rng();
  const kind: BreadKind = r0 < 0.15 ? 1 : r0 < 0.25 ? 2 : 0;
  const willStuck =
    mode === 'ugly' && options.allowStuck !== false && rng() < PHYSICS_CONSTANTS.stuckChanceUgly;

  const item: BreadItem = {
    x: ox,
    y: oy,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    rot: 0,
    vr: (rng() - 0.5) * 22,
    jit: mode === 'clean' ? (rng() < 0.3 ? rng() * 14 : 0) : rng() < 0.6 ? rng() * 40 : 0,
    size,
    kind,
    bounces: 0,
    dead: false,
    gone: false,
    countedLanded: false,
    stuck: false,
    stuckAlpha: 1,
    stuckSlideVy: PHYSICS_CONSTANTS.stuckSlideSpeed + rng() * 0.45,
    stuckDelayFrames: willStuck ? Math.floor(8 + rng() * 18) : -1,
    stackOffset: 0,
    hitTitle: false,
  };

  items.push(item);
  return item;
}

/** 推进一帧物理模拟 */
export function stepPhysics(
  items: BreadItem[],
  metrics: ViewportMetrics,
  mode: Mode,
  callbacks: PhysicsCallbacks = {},
  snapMode = false,
): void {
  const { width, height, groundY, titleBottom, titleLeft, titleRight } = metrics;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it || it.dead || it.gone) continue;

    // 贴在屏幕玻璃上的变异面包：缓慢下滑并逐渐淡出（快照模式下停在屏幕上方便展示）
    if (it.stuck) {
      if (!snapMode) {
        it.y += it.stuckSlideVy;
        it.rot += it.vr * 0.04;
        it.stuckAlpha -= PHYSICS_CONSTANTS.stuckFadeSpeed;
        if (it.stuckAlpha <= 0 || it.y > height + 80) {
          it.gone = true;
        }
      }
      continue;
    }

    if (it.stuckDelayFrames > 0) {
      it.stuckDelayFrames -= 1;
    } else if (it.stuckDelayFrames === 0 && mode === 'ugly') {
      it.stuck = true;
      it.stuckDelayFrames = -1;
      it.vx = 0;
      it.vy = 0;
      it.vr = (it.vr >= 0 ? 1 : -1) * 1.2;
      if (!it.countedLanded) {
        it.countedLanded = true;
        callbacks.onLand?.();
      }
      callbacks.onSplat?.(it.x, it.y);
      continue;
    }

    it.vy += PHYSICS_CONSTANTS.gravity;
    it.vx *= PHYSICS_CONSTANTS.airDrag;
    it.x += it.vx;
    it.y += it.vy;
    it.rot += it.vr;

    if (it.x < 14) {
      it.x = 14;
      it.vx = Math.abs(it.vx) * PHYSICS_CONSTANTS.wallBounce;
      it.vr *= -0.8;
    }
    if (it.x > width - 14) {
      it.x = width - 14;
      it.vx = -Math.abs(it.vx) * PHYSICS_CONSTANTS.wallBounce;
      it.vr *= -0.8;
    }

    // 丑版：往上飞的面包有机会把顶部标题撞歪几度
    if (
      mode === 'ugly' &&
      !it.hitTitle &&
      it.vy < -1.5 &&
      titleBottom > 0 &&
      it.y - it.size * 0.35 <= titleBottom &&
      it.x >= titleLeft &&
      it.x <= titleRight
    ) {
      it.hitTitle = true;
      it.vy = Math.abs(it.vy) * 0.45;
      it.vr = -it.vr * 0.7;
      callbacks.onHitTitle?.(it.vx);
    }

    if (it.y > height + 260) {
      it.gone = true;
      continue;
    }

    if (it.stackOffset === 0 && it.vy > 0 && it.y > groundY - 90) {
      it.stackOffset = mode === 'ugly' ? computeStackOffset(items, it.x) : 0;
    }

    const floor = groundY - it.size * 0.34 - it.jit - it.stackOffset;
    if (it.y > floor && it.y < height + 200) {
      it.y = floor;
      if (Math.abs(it.vy) > 3.2) {
        it.vy = -it.vy * PHYSICS_CONSTANTS.floorBounce;
        it.vx *= 0.78;
        it.vr *= 0.55;
        it.bounces += 1;
        if (it.bounces === 1) {
          if (mode === 'ugly') {
            callbacks.onWhack?.(it.x, floor);
          }
          callbacks.onBounceAudio?.();
        }
      } else {
        it.vy = 0;
        it.vx *= 0.72;
        it.vr *= 0.6;
        if (Math.abs(it.vx) < 0.35 && Math.abs(it.vr) < 0.6) {
          it.dead = true;
          it.vx = 0;
          it.vr = 0;
          if (!it.countedLanded) {
            it.countedLanded = true;
            callbacks.onLand?.();
          }
        }
      }
    }
  }
}

/** 窗口大小变化后把已落地面包重新对齐到新地面 */
export function realignDeadBreads(items: BreadItem[], groundY: number): void {
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it?.dead) {
      it.y = groundY - it.size * 0.34 - it.jit - it.stackOffset;
    }
  }
}

/** 鼠标快速划过地板面包堆时把附近的面包轻轻拨飞 */
export function sweepBreads(
  items: BreadItem[],
  cursorX: number,
  cursorY: number,
  deltaX: number,
  deltaY: number,
): number {
  const speed = Math.hypot(deltaX, deltaY);
  if (speed < 8) return 0;

  let tossed = 0;
  const radius = 78;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it || !it.dead || it.gone) continue;
    const dx = it.x - cursorX;
    const dy = it.y - cursorY;
    const dist = Math.hypot(dx, dy);
    if (dist < radius) {
      const factor = (1 - dist / radius) * Math.min(1.4, speed / 26);
      it.dead = false;
      it.bounces = 1;
      it.stackOffset = 0;
      it.vx = deltaX * 0.32 * factor + (dx >= 0 ? 2 : -2);
      it.vy = -6 - factor * 7;
      it.vr = (deltaX >= 0 ? 1 : -1) * (4 + factor * 10);
      tossed += 1;
    }
  }
  return tossed;
}

/** 崩回丑版时把当前所有面包猛力往下倾倒 */
export function dumpAllBreads(items: BreadItem[], rng: () => number = Math.random): void {
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it) continue;
    it.dead = false;
    it.stuck = false;
    it.vy = 9 + rng() * 9;
    it.vx = it.vx * 1.6 + (rng() - 0.5) * 8;
    it.vr = (rng() - 0.5) * 30;
  }
}
