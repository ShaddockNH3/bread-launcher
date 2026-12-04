import { describe, expect, it } from 'vitest';
import {
  applyModeSwitch,
  clearSceneState,
  createInitialState,
  declineCleanModal,
  getConfusion,
  getUiVisibility,
  recordLanding,
  recordLaunch,
  resetAllState,
} from '../src/state';

describe('state machine', () => {
  it('按 0.5 点折算混乱度并封顶 100%', () => {
    expect(getConfusion(0)).toBe(0);
    expect(getConfusion(120)).toBe(60);
    expect(getConfusion(200)).toBe(100);
    expect(getConfusion(350)).toBe(100);
  });

  it('在 900ms 内连续发射会累加连击并封顶 30', () => {
    const state = createInitialState();
    expect(recordLaunch(state, 4, 1000)).toBe(1);
    expect(recordLaunch(state, 5, 1300)).toBe(2);
    expect(state.launched).toBe(9);
    expect(recordLaunch(state, 1, 2500)).toBe(1);
  });

  it('遵循双面初次解锁与崩回流程', () => {
    const state = createInitialState();
    expect(getUiVisibility(state)).toEqual({
      showUglySwitch: false,
      showCleanSwitch: false,
    });

    // 丑版到第 120 个（60%）首次触发询问弹窗，且只触发一次
    for (let i = 0; i < 119; i++) {
      expect(recordLanding(state)).toEqual({ showModal: false, triggerCrash: false });
    }
    expect(recordLanding(state)).toEqual({ showModal: true, triggerCrash: false });
    expect(recordLanding(state)).toEqual({ showModal: false, triggerCrash: false });

    // 接受后第一次进入正常模式：此时双侧都尚未解锁自由回程
    expect(applyModeSwitch(state, 'clean')).toBe(true);
    expect(state.switchCount).toBe(1);
    expect(state.cleanVisits).toBe(1);
    expect(getUiVisibility(state)).toEqual({
      showUglySwitch: true,
      showCleanSwitch: false,
    });

    // 正常模式到第 200 个（100%）触发崩回
    for (let i = 0; i < 199; i++) {
      expect(recordLanding(state)).toEqual({ showModal: false, triggerCrash: false });
    }
    expect(recordLanding(state)).toEqual({ showModal: false, triggerCrash: true });

    // 崩回丑版后再进第二次正常模式，双向开关全部解锁
    applyModeSwitch(state, 'ugly');
    applyModeSwitch(state, 'clean');
    expect(getUiVisibility(state)).toEqual({
      showUglySwitch: true,
      showCleanSwitch: true,
    });
  });

  it('拒绝弹窗同样解锁丑版切换按钮，清理现场保留历史而重置全部清零', () => {
    const state = createInitialState();
    declineCleanModal(state);
    expect(getUiVisibility(state).showUglySwitch).toBe(true);

    applyModeSwitch(state, 'clean');
    recordLaunch(state, 10, 100);
    clearSceneState(state);
    expect(state.launched).toBe(0);
    expect(state.switchCount).toBe(1);

    state.soundOn = false;
    resetAllState(state);
    expect(state.mode).toBe('ugly');
    expect(state.switchCount).toBe(0);
    expect(state.declined).toBe(false);
    expect(state.soundOn).toBe(false);
  });
});
