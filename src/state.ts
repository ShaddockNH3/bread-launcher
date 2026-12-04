import { CONFUSION_PER_BREAD, CRASH_THRESHOLD, MODAL_THRESHOLD, type Mode } from './config';

/** 全局游戏与双面切换状态 */
export interface GameState {
  mode: Mode;
  soundOn: boolean;
  asked: boolean;
  crashed: boolean;
  switchCount: number;
  everSwitched: boolean;
  declined: boolean;
  cleanVisits: number;
  launched: number;
  landed: number;
  combo: number;
  lastShotAt: number;
}

export function createInitialState(initialMode: Mode = 'ugly'): GameState {
  return {
    mode: initialMode,
    soundOn: true,
    asked: false,
    crashed: false,
    switchCount: 0,
    everSwitched: false,
    declined: false,
    cleanVisits: initialMode === 'clean' ? 1 : 0,
    launched: 0,
    landed: 0,
    combo: 0,
    lastShotAt: -1e9,
  };
}

/** 按落地面包数折算现场混乱度（0~100） */
export function getConfusion(landed: number): number {
  return Math.min(100, Math.floor(landed * CONFUSION_PER_BREAD));
}

/** 记录一次发射，900ms 内连续发射会累加连击数 */
export function recordLaunch(state: GameState, count = 1, now = 0): number {
  state.launched += count;
  if (now - state.lastShotAt <= 900) {
    state.combo = Math.min(state.combo + 1, 30);
  } else {
    state.combo = 1;
  }
  state.lastShotAt = now;
  return state.combo;
}

/** 记录一个面包落地并判断是否触发 60% 弹窗或 100% 崩回 */
export function recordLanding(state: GameState): {
  showModal: boolean;
  triggerCrash: boolean;
} {
  state.landed += 1;
  const pct = getConfusion(state.landed);
  const showModal =
    state.mode === 'ugly' &&
    !state.asked &&
    !state.everSwitched &&
    !state.declined &&
    pct >= MODAL_THRESHOLD;
  if (showModal) {
    state.asked = true;
  }

  const triggerCrash = state.mode === 'clean' && !state.crashed && pct >= CRASH_THRESHOLD;
  if (triggerCrash) {
    state.crashed = true;
  }

  return { showModal, triggerCrash };
}

export function declineCleanModal(state: GameState): void {
  state.declined = true;
}

/** 执行模式切换并重置当前场上面包计数 */
export function applyModeSwitch(state: GameState, to: Mode, silent = false): boolean {
  if (to === state.mode) return false;
  if (!silent) {
    state.switchCount += 1;
    state.everSwitched = true;
    if (to === 'clean') {
      state.cleanVisits += 1;
    }
  }
  state.mode = to;
  state.launched = 0;
  state.landed = 0;
  state.combo = 0;
  if (to === 'clean') {
    state.crashed = false;
    state.asked = true;
  }
  return true;
}

/** 清空当前场上面包与计数，保留切换历史 */
export function clearSceneState(state: GameState): void {
  state.launched = 0;
  state.landed = 0;
  state.combo = 0;
  state.asked = false;
  state.crashed = false;
}

/** 彻底重置回首次打开页面的初始状态 */
export function resetAllState(state: GameState): void {
  Object.assign(state, createInitialState('ugly'), { soundOn: state.soundOn });
}

/** 计算两侧底栏切换按钮的显隐状态 */
export function getUiVisibility(state: GameState): {
  showUglySwitch: boolean;
  showCleanSwitch: boolean;
} {
  return {
    showUglySwitch: state.everSwitched || state.declined,
    showCleanSwitch: state.cleanVisits >= 2,
  };
}
