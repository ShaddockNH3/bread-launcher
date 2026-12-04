import { AudioEngine } from './audio';
import {
  AD_STICKERS,
  CHARGE_BURST_MAX,
  CHARGE_BURST_MIN,
  CHARGE_MAX_MS,
  CHARGE_TRIGGER_MS,
  type Mode,
  NORMAL_BURST_MAX,
  NORMAL_BURST_MIN,
  TICKER_STAGES,
  WHACK_WORDS,
} from './config';
import {
  type BreadItem,
  type ViewportMetrics,
  dumpAllBreads,
  realignDeadBreads,
  spawnBread,
  stepPhysics,
  sweepBreads,
} from './physics';
import { SpriteRenderer } from './renderer';
import {
  type GameState,
  applyModeSwitch,
  clearSceneState,
  createInitialState,
  declineCleanModal,
  getConfusion,
  getUiVisibility,
  recordLanding,
  recordLaunch,
  resetAllState,
} from './state';

function mustEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`缺少必需的 DOM 节点: #${id}`);
  return el as T;
}

/** 挂载并运行 bread-launcher 主应用 */
export function mountBreadCannon(): void {
  const sky = mustEl<HTMLDivElement>('sky');
  const canvas = mustEl<HTMLCanvasElement>('cv');
  const uiClean = mustEl<HTMLDivElement>('ui-clean');
  const titleEl = mustEl<HTMLHeadingElement>('title');
  const tickerEl = mustEl<HTMLDivElement>('ticker');
  const tickerTextEl = mustEl<HTMLSpanElement>('ticker-text');
  const adLayer = mustEl<HTMLDivElement>('ad-layer');

  const orangeBtn = mustEl<HTMLButtonElement>('orange');
  const cleanOrangeBtn = mustEl<HTMLButtonElement>('c-orange');
  const chargeWrap = mustEl<HTMLDivElement>('charge-bar-wrap');
  const chargeFill = mustEl<HTMLDivElement>('charge-bar-fill');

  const n1 = mustEl<HTMLElement>('n1');
  const n2 = mustEl<HTMLElement>('n2');
  const n3 = mustEl<HTMLElement>('n3');
  const n4 = mustEl<HTMLElement>('n4');
  const nCombo = mustEl<HTMLElement>('n-combo');

  const cPct = mustEl<HTMLElement>('c-pct');
  const cFill = mustEl<HTMLDivElement>('c-fill');
  const cCount = mustEl<HTMLElement>('c-count');
  const cSwitchCount = mustEl<HTMLElement>('c-switch-count');

  const modal = mustEl<HTMLDivElement>('modal');
  const veil = mustEl<HTMLDivElement>('veil');
  const btnSwitch = mustEl<HTMLButtonElement>('btn-switch');
  const btnResetAll = mustEl<HTMLButtonElement>('btn-reset-all');
  const btnUglySound = mustEl<HTMLButtonElement>('btn-ugly-sound');
  const btnCleanSwitch = mustEl<HTMLButtonElement>('c-switch');
  const btnCleanSound = mustEl<HTMLButtonElement>('c-sound');

  const audio = new AudioEngine();
  const renderer = new SpriteRenderer(canvas);
  const state: GameState = createInitialState('ugly');

  let items: BreadItem[] = [];
  let switching = false;
  let snapMode = false;
  let popCount = 0;
  let generation = 0;
  let titleTiltDeg = -2;
  let lastTickerStage = -1;
  const shownStickers = new Set<string>();

  let metrics: ViewportMetrics = {
    width: window.innerWidth,
    height: window.innerHeight,
    groundY: window.innerHeight - 64,
    titleBottom: 70,
    titleLeft: 0,
    titleRight: window.innerWidth,
  };

  function measure(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const barEl = document.getElementById('bar');
    const footEl = document.querySelector('.c-foot') as HTMLElement | null;
    const barH = barEl?.offsetHeight || 56;
    const footRect = footEl?.getBoundingClientRect();
    const footBottomOffset = footRect && footRect.height > 0 ? height - footRect.top : 118;
    const groundY = height - (state.mode === 'clean' ? footBottomOffset + 6 : barH + 8);

    // 同步正常模式的地面分割线位置
    uiClean.style.setProperty('--clean-ground-bottom', `${footBottomOffset}px`);

    const titleRect = titleEl.getBoundingClientRect();
    metrics = {
      width,
      height,
      groundY,
      titleBottom: titleRect.height > 0 ? titleRect.bottom : 70,
      titleLeft: titleRect.width > 0 ? titleRect.left : 0,
      titleRight: titleRect.width > 0 ? titleRect.right : width,
    };
    renderer.resize(width, height);
  }

  function applyTitleTilt(deg: number): void {
    titleTiltDeg = Math.max(-5, Math.min(3, deg));
    const uglyRoot = document.getElementById('ui-ugly');
    uglyRoot?.style.setProperty('--title-tilt', `${titleTiltDeg.toFixed(1)}deg`);
  }

  function popText(x: number, y: number, txt: string, size?: number): void {
    const d = document.createElement('div');
    d.className = 'pop';
    d.textContent = txt;
    d.style.left = `${Math.min(Math.max(x, 44), metrics.width - 44)}px`;
    d.style.top = `${y}px`;
    if (size) d.style.fontSize = `${size}px`;
    sky.appendChild(d);
    popCount += 1;
    if (!snapMode) {
      window.setTimeout(() => {
        d.remove();
        popCount = Math.max(0, popCount - 1);
      }, 1000);
    }
  }

  function flashMessage(txt: string): void {
    const d = document.createElement('div');
    d.className = 'flash';
    d.textContent = txt;
    document.body.appendChild(d);
    window.setTimeout(() => d.remove(), 1900);
  }

  function renderStickers(pct: number): void {
    if (state.mode !== 'ugly') return;
    for (const cfg of AD_STICKERS) {
      if (pct < cfg.minConfusion || shownStickers.has(cfg.id)) continue;
      shownStickers.add(cfg.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `ad-sticker pos-${cfg.position}`;
      card.dataset.adId = cfg.id;

      const t = document.createElement('div');
      t.className = 'ad-sticker-title';
      t.textContent = cfg.title;

      const b = document.createElement('div');
      b.className = 'ad-sticker-body';
      b.textContent = cfg.body;

      const c = document.createElement('span');
      c.className = 'ad-sticker-cta';
      c.textContent = cfg.cta;

      card.append(t, b, c);
      card.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const rect = card.getBoundingClientRect();
        fireFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2, 6);
        flashMessage('想关广告？门都没有！再喷 6 个！');
      });
      adLayer.appendChild(card);
    }
  }

  function syncTicker(pct: number): void {
    let chosenIdx = 0;
    for (let i = 0; i < TICKER_STAGES.length; i++) {
      const stage = TICKER_STAGES[i];
      if (stage && pct >= stage.minConfusion) chosenIdx = i;
    }
    if (chosenIdx !== lastTickerStage) {
      lastTickerStage = chosenIdx;
      const stage = TICKER_STAGES[chosenIdx];
      if (stage) {
        tickerTextEl.textContent = stage.text;
        tickerEl.style.setProperty('--ticker-dur', `${stage.durationSec}s`);
      }
    }
  }

  const lastPainted = { a: -1, b: -1, c: -1, d: -1, e: -1 };
  let statsDirty = true;

  function syncStats(): void {
    const pct = getConfusion(state.landed);
    if (lastPainted.a !== state.launched) {
      lastPainted.a = state.launched;
      n1.textContent = String(state.launched);
      cCount.textContent = `已发射 ${state.launched} 个`;
    }
    if (lastPainted.b !== state.landed) {
      lastPainted.b = state.landed;
      n2.textContent = String(state.landed);
    }
    if (lastPainted.c !== pct) {
      lastPainted.c = pct;
      n3.textContent = String(pct);
      cPct.textContent = `${pct}%`;
      cFill.style.width = `${pct}%`;
      syncTicker(pct);
      renderStickers(pct);
    }
    if (lastPainted.d !== state.switchCount) {
      lastPainted.d = state.switchCount;
      n4.textContent = String(state.switchCount);
      cSwitchCount.textContent = `切换 ${state.switchCount} 次`;
    }
    if (lastPainted.e !== state.combo) {
      lastPainted.e = state.combo;
      nCombo.textContent = String(state.combo);
    }
  }

  function syncSoundLabels(): void {
    btnUglySound.textContent = state.soundOn ? '音 效 开' : '音 效 关';
    btnCleanSound.textContent = state.soundOn ? '音效 开' : '音效 关';
  }

  function syncUI(): void {
    syncStats();
    syncSoundLabels();
    const { showUglySwitch, showCleanSwitch } = getUiVisibility(state);
    btnSwitch.style.display = showUglySwitch ? 'inline-block' : 'none';
    btnCleanSwitch.style.display = showCleanSwitch ? 'inline-block' : 'none';
  }

  function shootOne(ox: number, oy: number, power?: number): void {
    spawnBread(items, ox, oy, state.mode, { power });
    const combo = recordLaunch(state, 1, performance.now());
    statsDirty = true;
    audio.blip(280 + Math.random() * 380, state.soundOn, state.mode, combo);
  }

  function fireFromPoint(ox: number, oy: number, count: number, powerBoost = 0): void {
    const g = generation;
    for (let i = 0; i < count; i++) {
      window.setTimeout(() => {
        if (g === generation) {
          shootOne(ox, oy, powerBoost > 0 ? 17 + Math.random() * powerBoost : undefined);
        }
      }, i * 38);
    }
  }

  function fireFromLauncher(count: number, powerBoost = 0): void {
    const el = state.mode === 'clean' ? cleanOrangeBtn : orangeBtn;
    const rect = el.getBoundingClientRect();
    fireFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2, count, powerBoost);
  }

  function wipeTransient(): void {
    generation += 1;
    items = [];
    for (const node of sky.querySelectorAll('.pop')) {
      node.remove();
    }
    adLayer.replaceChildren();
    shownStickers.clear();
    lastTickerStage = -1;
    popCount = 0;
    applyTitleTilt(-2);
    statsDirty = true;
  }

  function switchMode(to: Mode, cb?: () => void, silent = false): void {
    if (switching || to === state.mode) return;
    switching = true;
    veil.className = `on ${to === 'clean' ? 'veil-light' : 'veil-dark'}`;
    window.setTimeout(() => {
      applyModeSwitch(state, to, silent);
      document.body.classList.remove('mode-ugly', 'mode-clean');
      document.body.classList.add(`mode-${to}`);
      wipeTransient();
      measure();
      syncUI();
      veil.className = '';
      switching = false;
      if (cb) window.setTimeout(cb, 140);
    }, 190);
  }

  function crashBack(): void {
    document.body.classList.add('crash');
    audio.blip(90, state.soundOn, 'ugly', 0);
    window.setTimeout(() => {
      document.body.classList.remove('crash');
      dumpAllBreads(items);
      switchMode('ugly', () => flashMessage('（装不下去了）'));
    }, 320);
  }

  function clearScene(): void {
    clearSceneState(state);
    wipeTransient();
    syncUI();
  }

  const physicsCallbacks = {
    onWhack(x: number, y: number) {
      if (Math.random() < 0.42 && popCount < 14) {
        const word = WHACK_WORDS[Math.floor(Math.random() * WHACK_WORDS.length)] ?? '咚';
        popText(x, y, word, 18 + Math.random() * 14);
      }
    },
    onSplat(x: number, y: number) {
      if (popCount < 14) {
        popText(x, y, '啪叽!糊脸', 20);
      }
      audio.blip(115, state.soundOn, state.mode, 0);
    },
    onBounceAudio() {
      audio.blip(140, state.soundOn, state.mode, 0);
    },
    onHitTitle(impactVx: number) {
      const delta = impactVx >= 0 ? 1.8 : -1.8;
      applyTitleTilt(titleTiltDeg + delta);
      audio.blip(210, state.soundOn, state.mode, 0);
    },
    onLand() {
      const { showModal, triggerCrash } = recordLanding(state);
      statsDirty = true;
      if (snapMode) return;
      if (showModal) {
        modal.classList.add('show');
        audio.blip(880, state.soundOn, state.mode, 0);
      } else if (triggerCrash) {
        crashBack();
      }
    },
  };

  function loop(): void {
    stepPhysics(items, metrics, state.mode, physicsCallbacks, snapMode);
    renderer.paint(items, state.mode);
    if (statsDirty) {
      statsDirty = false;
      syncStats();
    }
    if (items.some((it) => it.gone)) {
      items = items.filter((it) => !it.gone);
    }
    window.requestAnimationFrame(loop);
  }

  function randomNormalBurstCount(): number {
    return NORMAL_BURST_MIN + Math.floor(Math.random() * (NORMAL_BURST_MAX - NORMAL_BURST_MIN + 1));
  }

  /* ---------- 长按蓄力与单击发射 ---------- */
  function bindLauncher(btn: HTMLButtonElement): void {
    let pressing = false;
    let pressStart = 0;
    let lastReleaseAt = -1e9;
    let tickTimer = 0;
    let rafCharge = 0;

    const resetChargeVisual = (): void => {
      btn.classList.remove('charging');
      chargeWrap.classList.remove('show');
      chargeFill.style.width = '0%';
      const uglyRoot = document.getElementById('ui-ugly');
      uglyRoot?.style.setProperty('--charge-scale', '1');
    };

    const updateChargeVisual = (): void => {
      if (!pressing) return;
      const elapsed = performance.now() - pressStart;
      if (elapsed >= CHARGE_TRIGGER_MS) {
        const progress = Math.min(1, (elapsed - CHARGE_TRIGGER_MS) / CHARGE_MAX_MS);
        btn.classList.add('charging');
        if (state.mode === 'ugly') {
          chargeWrap.classList.add('show');
          chargeFill.style.width = `${Math.round(progress * 100)}%`;
          const uglyRoot = document.getElementById('ui-ugly');
          uglyRoot?.style.setProperty('--charge-scale', (1 + progress * 0.28).toFixed(3));
        }
      }
      rafCharge = window.requestAnimationFrame(updateChargeVisual);
    };

    const startPress = (): void => {
      if (pressing) return;
      pressing = true;
      pressStart = performance.now();
      window.clearInterval(tickTimer);
      tickTimer = window.setInterval(() => {
        if (!pressing) return;
        const elapsed = performance.now() - pressStart;
        if (elapsed >= CHARGE_TRIGGER_MS) {
          const progress = Math.min(1, (elapsed - CHARGE_TRIGGER_MS) / CHARGE_MAX_MS);
          audio.chargeTick(progress, state.soundOn, state.mode);
        }
      }, 110);
      rafCharge = window.requestAnimationFrame(updateChargeVisual);
    };

    const releasePress = (): void => {
      if (!pressing) return;
      pressing = false;
      lastReleaseAt = performance.now();
      window.clearInterval(tickTimer);
      window.cancelAnimationFrame(rafCharge);
      const elapsed = lastReleaseAt - pressStart;
      resetChargeVisual();

      if (elapsed >= CHARGE_TRIGGER_MS + 80) {
        const progress = Math.min(1, (elapsed - CHARGE_TRIGGER_MS) / CHARGE_MAX_MS);
        const burst = Math.round(
          CHARGE_BURST_MIN + progress * (CHARGE_BURST_MAX - CHARGE_BURST_MIN),
        );
        fireFromLauncher(burst, 10 + progress * 10);
        if (state.mode === 'ugly') {
          flashMessage(progress > 0.7 ? '超级加倍！！大吐司雨来啦！！' : '蓄力喷射！');
        }
      } else {
        fireFromLauncher(randomNormalBurstCount());
      }
    };

    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      startPress();
    });
    window.addEventListener('pointerup', releasePress);
    window.addEventListener('pointercancel', releasePress);

    btn.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) startPress();
      }
    });
    btn.addEventListener('keyup', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        releasePress();
      }
    });
    btn.addEventListener('click', (e) => {
      if (performance.now() - lastReleaseAt < 120) return;
      e.preventDefault();
      fireFromLauncher(randomNormalBurstCount());
    });
    btn.addEventListener('mouseenter', () => {
      audio.blip(state.mode === 'clean' ? 760 : 660, state.soundOn, state.mode, 0);
    });
  }

  bindLauncher(orangeBtn);
  bindLauncher(cleanOrangeBtn);

  /* ---------- 鼠标扫飞地面面包 ---------- */
  let lastCursorX = -1;
  let lastCursorY = -1;
  window.addEventListener('pointermove', (e) => {
    if (lastCursorX >= 0) {
      const tossed = sweepBreads(
        items,
        e.clientX,
        e.clientY,
        e.clientX - lastCursorX,
        e.clientY - lastCursorY,
      );
      if (tossed > 0) {
        audio.sweepSound(state.soundOn, state.mode);
      }
    }
    lastCursorX = e.clientX;
    lastCursorY = e.clientY;
  });

  window.addEventListener('resize', () => {
    measure();
    realignDeadBreads(items, metrics.groundY);
  });

  document.getElementById('reset')?.addEventListener('click', () => {
    clearScene();
    audio.blip(180, state.soundOn, state.mode, 0);
  });
  document.getElementById('c-clear')?.addEventListener('click', () => {
    clearScene();
    audio.blip(180, state.soundOn, state.mode, 0);
  });

  document.getElementById('m-yes')?.addEventListener('click', () => {
    modal.classList.remove('show');
    switchMode('clean');
  });
  document.getElementById('m-no')?.addEventListener('click', () => {
    modal.classList.remove('show');
    declineCleanModal(state);
    syncUI();
    flashMessage('那 就 继 续 乱 下 去');
  });

  btnSwitch.addEventListener('click', () => switchMode('clean'));
  btnCleanSwitch.addEventListener('click', () => switchMode('ugly'));

  btnResetAll.addEventListener('click', () => {
    modal.classList.remove('show');
    resetAllState(state);
    wipeTransient();
    if (document.body.classList.contains('mode-clean')) {
      document.body.classList.remove('mode-clean');
      document.body.classList.add('mode-ugly');
      measure();
    }
    syncUI();
    audio.blip(200, state.soundOn, state.mode, 0);
  });

  const toggleSound = (): void => {
    state.soundOn = !state.soundOn;
    syncSoundLabels();
    if (state.soundOn) audio.blip(720, true, state.mode, 0);
  };
  btnUglySound.addEventListener('click', toggleSound);
  btnCleanSound.addEventListener('click', toggleSound);

  /* ---------- 初始化与快照模式 ---------- */
  measure();
  const qs = new URLSearchParams(window.location.search);

  if (qs.get('shot')) {
    snapMode = true;
    document.body.classList.add('snap');
    if (qs.get('mode') === 'clean') {
      state.mode = 'clean';
      document.body.classList.remove('mode-ugly');
      document.body.classList.add('mode-clean');
      measure();
    }
    const targetBreads = Math.max(20, Math.min(240, Number(qs.get('count')) || 120));
    const ox = metrics.width * 0.5;
    const oy = state.mode === 'clean' ? metrics.height * 0.44 : metrics.height * 0.47;

    for (let i = 0; i < targetBreads; i++) {
      const power = 16 + Math.random() * 16;
      spawnBread(items, ox + (Math.random() - 0.5) * metrics.width * 0.24, oy, state.mode, {
        power,
        allowStuck: state.mode === 'ugly' && i % 16 === 0,
      });
      recordLaunch(state, 1, i * 10);
    }
    for (let stepIdx = 0; stepIdx < 900; stepIdx++) {
      stepPhysics(items, metrics, state.mode, physicsCallbacks, true);
    }
    renderer.paint(items, state.mode);
    if (qs.get('ui') === 'full') {
      state.switchCount = 3;
      state.everSwitched = true;
      state.declined = true;
      state.cleanVisits = 2;
    }
    syncUI();
    if (qs.get('modal')) modal.classList.add('show');
  } else {
    syncUI();
    window.requestAnimationFrame(loop);
    window.setTimeout(() => fireFromLauncher(4), 420);
    window.setTimeout(() => fireFromLauncher(5), 760);
  }
}
