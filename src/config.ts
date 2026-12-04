export type Mode = 'ugly' | 'clean';
export type BreadKind = 0 | 1 | 2;

export const REPO_NAME = 'bread-launcher';
export const REPO_URL = 'https://github.com/ShaddockNH3/bread-launcher';
export const SITE_URL = 'https://bread-launcher.attilio.cc/';

export const EMOJIS: readonly string[] = ['🍞', '🥐', '🥖'];
export const WHACK_WORDS: readonly string[] = [
  '咚',
  '啪',
  '噗',
  '哐',
  '咻',
  '吧唧',
  '咚!',
  '啪!',
  '噗嗤',
  '轰',
];

export const MAX_BREADS = 320;
export const CONFUSION_PER_BREAD = 0.5;
export const MODAL_THRESHOLD = 60;
export const CRASH_THRESHOLD = 100;

export const CHARGE_MAX_MS = 1100;
export const CHARGE_TRIGGER_MS = 180;
export const CHARGE_BURST_MIN = 12;
export const CHARGE_BURST_MAX = 24;
export const NORMAL_BURST_MIN = 4;
export const NORMAL_BURST_MAX = 7;

export const PHYSICS_CONSTANTS = {
  gravity: 0.62,
  airDrag: 0.9985,
  wallBounce: 0.62,
  floorBounce: 0.42,
  stuckChanceUgly: 0.1,
  stuckSlideSpeed: 0.55,
  stuckFadeSpeed: 0.0045,
  stackBucketWidth: 56,
  stackStepHeight: 4.2,
  maxStackHeight: 42,
} as const;

export interface TickerStage {
  minConfusion: number;
  text: string;
  durationSec: number;
}

export const TICKER_STAGES: readonly TickerStage[] = [
  {
    minConfusion: 0,
    text: '滴 滴 滴 ・ 面 包 已 上 膛 ・ 点 击 或 长 按 橙 子 发 射 ・ 后 果 自 负 ・ 本 产 品 不 提 供 任 何 保 险 ・ 请 勿 对 准 邻 居 ・ 已 经 报 警 了 也 没 用 ・',
    durationSec: 18,
  },
  {
    minConfusion: 30,
    text: '警 告 ！ 面 包 密 度 超 标 ・ 再 点 就 要 糊 在 屏 幕 上 了 ・ 邻 居 已 报 警 第 二 次 ・ 现 场 碳 水 浓 度 急 剧 飙 升 中 ・ 谁 来 管 管 这 个 橘 子 啊 ・',
    durationSec: 13,
  },
  {
    minConfusion: 80,
    text: '！！！ 紧 急 事 态 ！！！ 橘 子 已 完 全 失 控 ・ 面 包 溢 出 警 报 ・ 请 勿 试 图 关 闭 广 告 ・ 关 不 掉 的 放 弃 吧 ・ 哈哈哈 🍞🥐🥖 满 天 飞 ・',
    durationSec: 9,
  },
];

export interface AdStickerConfig {
  id: string;
  minConfusion: number;
  title: string;
  body: string;
  cta: string;
  position: 'top-left' | 'top-right' | 'mid-right';
}

export const AD_STICKERS: readonly AdStickerConfig[] = [
  {
    id: 'ad-winner',
    minConfusion: 25,
    title: '★ 恭 喜 中 奖 ★',
    body: '您是第 99999 位面包发射员！',
    cta: '点击领取 0 元面粉 (必点)',
    position: 'top-left',
  },
  {
    id: 'ad-overload',
    minConfusion: 55,
    title: '⚠️ 严 重 超 载',
    body: '碳水含量已超过安全线 300%！',
    cta: '点此强行灭火',
    position: 'top-right',
  },
  {
    id: 'ad-police',
    minConfusion: 85,
    title: '🚨 烘 焙 局 通 缉',
    body: '别点了，标题都要被撞歪了！',
    cta: '偏要再点一下',
    position: 'mid-right',
  },
];
