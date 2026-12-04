import { describe, expect, it, vi } from 'vitest';
import { MAX_BREADS } from '../src/config';
import {
  type BreadItem,
  type ViewportMetrics,
  realignDeadBreads,
  spawnBread,
  stepPhysics,
  sweepBreads,
} from '../src/physics';

const METRICS: ViewportMetrics = {
  width: 800,
  height: 600,
  groundY: 540,
  titleBottom: 70,
  titleLeft: 120,
  titleRight: 680,
};

describe('physics engine', () => {
  it('超过 MAX_BREADS 时优先回收已落地旧面包', () => {
    const items: BreadItem[] = [];
    for (let i = 0; i < MAX_BREADS; i++) {
      const b = spawnBread(items, 400, 300, 'ugly', { allowStuck: false, rng: () => 0.5 });
      if (i === 5) b.dead = true;
    }
    expect(items).toHaveLength(MAX_BREADS);
    const tagged = items[5];
    spawnBread(items, 400, 300, 'ugly', { allowStuck: false, rng: () => 0.5 });
    expect(items).toHaveLength(MAX_BREADS);
    expect(items.includes(tagged as BreadItem)).toBe(false);
  });

  it('普通面包最终落地并仅触发一次 onLand', () => {
    const items: BreadItem[] = [];
    const onLand = vi.fn();
    spawnBread(items, 400, 280, 'clean', {
      power: 8,
      angleRad: -Math.PI / 2,
      allowStuck: false,
      rng: () => 0.5,
    });

    for (let i = 0; i < 400; i++) {
      stepPhysics(items, METRICS, 'clean', { onLand }, false);
    }

    expect(items[0]?.dead).toBe(true);
    expect(onLand).toHaveBeenCalledTimes(1);
  });

  it('丑版贴屏面包会粘住并缓慢下滑消失，且不重复计入落地', () => {
    const items: BreadItem[] = [];
    const onLand = vi.fn();
    const onSplat = vi.fn();
    // rng 0.05 < 0.1 会触发贴屏
    const it = spawnBread(items, 400, 300, 'ugly', {
      allowStuck: true,
      rng: () => 0.05,
    });

    for (let i = 0; i < 60; i++) {
      stepPhysics(items, METRICS, 'ugly', { onLand, onSplat }, false);
    }

    expect(it.stuck).toBe(true);
    expect(onSplat).toHaveBeenCalledTimes(1);
    expect(onLand).toHaveBeenCalledTimes(1);
  });

  it('丑版向上飞行的面包撞到标题会触发 onHitTitle 并反弹', () => {
    const items: BreadItem[] = [];
    const onHitTitle = vi.fn();
    const it = spawnBread(items, 400, 95, 'ugly', {
      power: 18,
      angleRad: -Math.PI / 2 + 0.1,
      allowStuck: false,
      rng: () => 0.5,
    });

    for (let i = 0; i < 15; i++) {
      stepPhysics(items, METRICS, 'ugly', { onHitTitle }, false);
    }

    expect(it.hitTitle).toBe(true);
    expect(onHitTitle).toHaveBeenCalledTimes(1);
  });

  it('鼠标快速扫过落地面包可拨飞且窗口 resize 能重新对齐地面', () => {
    const items: BreadItem[] = [];
    const it = spawnBread(items, 300, 520, 'ugly', { allowStuck: false, rng: () => 0.5 });
    it.dead = true;
    it.x = 300;
    it.y = 520;

    realignDeadBreads(items, 600);
    expect(it.y).toBeGreaterThan(560);

    const tossed = sweepBreads(items, 310, it.y, 24, -4);
    expect(tossed).toBe(1);
    expect(it.dead).toBe(false);
    expect(it.vy).toBeLessThan(0);
  });
});
