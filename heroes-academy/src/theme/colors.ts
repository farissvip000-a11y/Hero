// Round 4 (prompt 8): button/accent colors darkened so every text pair
// passes WCAG 4.5:1 — verified by scripts/a11y-audit.py.
export const colors = {
  sky: '#0369A1',
  violet: '#7C3AED',
  gold: '#FACC15',
  green: '#15803D',
  orange: '#C2410C',
  bg: '#FFF7E6',
  card: '#FFFFFF',
  text: '#1E293B',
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

/** Distinct vibrant identity per world so screens never feel identical. */
export interface WorldTheme { accent: string; soft: string; banner: string; art: string }
export const WORLD_THEMES: Record<string, WorldTheme> = {
  curriculum: { accent: '#0F766E', soft: '#CCFBF1', banner: '#99F6E4', art: '📚 🏫 ✏️ 🌟 📖' },
  arabic: { accent: '#7C3AED', soft: '#EDE9FE', banner: '#DDD6FE', art: '🔤 ✨ 📖 🌙 ⭐' },
  math: { accent: '#0369A1', soft: '#E0F2FE', banner: '#BAE6FD', art: '🔢 ➕ 🍎 🧮 ⭐' },
  quran: { accent: '#0F766E', soft: '#CCFBF1', banner: '#99F6E4', art: '📖 🌙 ✨ 🕌 ⭐' },
  islamic: { accent: '#15803D', soft: '#DCFCE7', banner: '#BBF7D0', art: '🌙 🕌 📿 ✨ ⭐' },
  english: { accent: '#047857', soft: '#D1FAE5', banner: '#A7F3D0', art: '🌍 🔤 🎈 ✈️ ⭐' },
  science: { accent: '#0E7490', soft: '#CFFAFE', banner: '#A5F3FC', art: '🔬 🌱 💧 🔭 ⭐' },
  ict: { accent: '#4338CA', soft: '#E0E7FF', banner: '#C7D2FE', art: '💻 🖱️ ⌨️ 🤖 ⭐' },
  games: { accent: '#BE185D', soft: '#FCE7F3', banner: '#FBCFE8', art: '🎮 🏆 🎯 🧩 ⭐' },
  stories: { accent: '#B45309', soft: '#FEF3C7', banner: '#FDE68A', art: '📖 🦉 🌳 🐰 ⭐' },
  home: { accent: '#7C3AED', soft: '#FFF3D6', banner: '#FDE68A', art: '🦸 🌈 ⭐ 🎈 ✨' },
};
export const GAME_THEMES: Record<string, WorldTheme & { decor: string }> = {
  'letter-hunter': { accent: '#7C3AED', soft: '#EDE9FE', banner: '#DDD6FE', art: '🎯 🔤', decor: '🎯' },
  'word-builder': { accent: '#047857', soft: '#D1FAE5', banner: '#A7F3D0', art: '🧩 🔤', decor: '🧩' },
  memory: { accent: '#BE185D', soft: '#FCE7F3', banner: '#FBCFE8', art: '🃏 ✨', decor: '🃏' },
  'number-train': { accent: '#0369A1', soft: '#E0F2FE', banner: '#BAE6FD', art: '🚆 🔢', decor: '🚆' },
  shop: { accent: '#B45309', soft: '#FEF3C7', banner: '#FDE68A', art: '🏪 🍎', decor: '🏪' },
  maze: { accent: '#15803D', soft: '#DCFCE7', banner: '#BBF7D0', art: '🌀 🦸', decor: '🌀' },
  daily: { accent: '#C2410C', soft: '#FFEDD5', banner: '#FED7AA', art: '📅 🌞', decor: '🌞' },
};

export const radii = { card: 24, button: 20, chip: 999 } as const;
export const spacing = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32 } as const;
/** Minimum touch target (dp) for every interactive element. */
export const MIN_TOUCH = 48;
