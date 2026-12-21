// Design Round 3 tokens (Role 11, CHECKS_V3.md: 34/34 WCAG AA pairs,
// min measured touch 52px). Trial until Fariss re-rates — design score
// stays 7 on record. v3 fix: play/science gradient top #059669 (3.77,
// large-text only) → #047857 (5.48, passes normal text everywhere).
export const colors = {
  sky: '#0369A1',
  violet: '#7C3AED',
  gold: '#FACC15',
  green: '#15803D',
  orange: '#C2410C',
  bg: '#FFF7E6',
  card: '#FFFFFF',
  text: '#13294B',
  muted: '#475569',
  success: '#15803D',
  gentleWrong: '#F59E0B',
  border: '#E2E8F0',
  surfaceAlt: '#FFF3D6',
  danger: '#DC2626',
  info: '#0369A1',
  correctBg: '#BBF7D0',
  wrongBg: '#FDE68A',
} as const;

/** Design v3 palette (CHECKS_V3 §5). Gradients are top→bottom stops. */
export const v3 = {
  sky1: '#1E9BF0',
  sky2: '#4FC3F7',
  sky3: '#A5E8FF',
  sand: '#FFF3C4',
  play1: '#047857',
  play2: '#064E3B',
  playShadow: '#064E3B',
  ar1: '#7C3AED',
  ar2: '#5B21B6',
  ma1: '#B45309',
  ma2: '#92400E',
  sc1: '#047857',
  sc2: '#065F46',
  is1: '#0369A1',
  is2: '#075985',
  en1: '#BE123C',
  en2: '#9F1239',
  ga1: '#DB2777',
  ga2: '#9D174D',
  lock1: '#94A3B8',
  lock2: '#64748B',
  gold: '#FFD93D',
  goldSoft: '#FFE082',
  goldDeep: '#F59E0B',
  ink: '#13294B',
  muted: '#475569',
  card: '#FFFFFF',
  say: '#DC2626',
  sayShadow: '#991B1B',
  heroCape: '#E53935',
  heroCapeD: '#B71C1C',
  heroSuit: '#12A5B4',
  heroSkin: '#8D5524',
  heroSkinL: '#A9713F',
  heroHair: '#16161D',
  parentBg: '#1E3A5F',
  parentSoft: '#BFDBFE',
  pieceGotBg: '#F5F3FF',
  pieceGotInk: '#5B21B6',
  pieceNextBg: '#FFFBEB',
  pieceNextInk: '#92400E',
  growthBg: '#ECFDF5',
  growthInk: '#065F46',
  starBadgeBg: '#FFFBEB',
  starBadgeInk: '#92400E',
} as const;

/** Design v3 typography (CHECKS_V3 §6), before useTextScale. */
export const typeV3 = {
  giant: 48,
  action: 32,
  bubble: 23,
  /** Diacritized reading text: 32px with line-height ratio 2.0. */
  diacritized: 32,
  diacritizedLine: 64,
  math: 36,
  nav: 16,
  navIcon: 30,
  minChild: 16,
} as const;

/** Design v3 touch targets (CHECKS_V3 §2, measured in Chromium). */
export const touchV3 = {
  min: 52,
  lock: 52,
  speaker: 68,
  speakerTablet: 80,
  navHeight: 68,
  navHeightTablet: 76,
  back: 56,
  backTablet: 64,
  pinKeyHeight: 62,
} as const;

/** Distinct vibrant identity per world so screens never feel identical. */
export interface WorldTheme { accent: string; soft: string; banner: string; art: string }
export const WORLD_THEMES: Record<string, WorldTheme> = {
  curriculum: { accent: '#0F766E', soft: '#CCFBF1', banner: '#99F6E4', art: '📚 🏫 ✏️ 🌟 📖' },
  arabic: { accent: '#7C3AED', soft: '#EDE9FE', banner: '#DDD6FE', art: '🔤 ✨ 📖 🌙 ⭐' },
  math: { accent: '#B45309', soft: '#FEF3C7', banner: '#FDE68A', art: '🔢 ➕ 🍎 🧮 ⭐' },
  quran: { accent: '#047857', soft: '#D1FAE5', banner: '#A7F3D0', art: '📖 🌙 ✨ 🕌 ⭐' },
  islamic: { accent: '#0369A1', soft: '#E0F2FE', banner: '#BAE6FD', art: '🌙 🕌 📿 ✨ ⭐' },
  english: { accent: '#BE123C', soft: '#FFE4E6', banner: '#FECDD3', art: '🌍 🔤 🎈 ✈️ ⭐' },
  games: { accent: '#DB2777', soft: '#FCE7F3', banner: '#FBCFE8', art: '🎮 🏆 🎯 🧩 ⭐' },
  stories: { accent: '#B45309', soft: '#FEF3C7', banner: '#FDE68A', art: '📖 🦉 🌳 🐰 ⭐' },
  home: { accent: '#7C3AED', soft: '#FFF3D6', banner: '#FDE68A', art: '🦸 🌈 ⭐ 🎈 ✨' },
};
export const GAME_THEMES: Record<string, WorldTheme & { decor: string }> = {
  'letter-hunter': { accent: '#7C3AED', soft: '#EDE9FE', banner: '#DDD6FE', art: '🎯 🔤', decor: '🎯' },
  'word-builder': { accent: '#047857', soft: '#D1FAE5', banner: '#A7F3D0', art: '🧩 🔤', decor: '🧩' },
  memory: { accent: '#DB2777', soft: '#FCE7F3', banner: '#FBCFE8', art: '🃏 ✨', decor: '🃏' },
  'number-train': { accent: '#0369A1', soft: '#E0F2FE', banner: '#BAE6FD', art: '🚆 🔢', decor: '🚆' },
  shop: { accent: '#B45309', soft: '#FEF3C7', banner: '#FDE68A', art: '🏪 🍎', decor: '🏪' },
  maze: { accent: '#15803D', soft: '#DCFCE7', banner: '#BBF7D0', art: '🌀 🦸', decor: '🌀' },
  daily: { accent: '#C2410C', soft: '#FFEDD5', banner: '#FED7AA', art: '📅 🌞', decor: '🌞' },
  'phonics-feed': { accent: '#0F766E', soft: '#CCFBF1', banner: '#99F6E4', art: '🦸 🍎', decor: '🦸' },
};

export const radii = { card: 24, button: 20, chip: 999 } as const;
export const spacing = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32 } as const;
/** Minimum touch target (dp) for every interactive element — v3: 52. */
export const MIN_TOUCH = 52;
