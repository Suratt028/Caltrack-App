// Design tokens for CalTrack — the one source for colour, spacing, radius, type,
// control size and shadow. Files in src/style/ take every such value from here.
// Deep-green + soft-mint palette (CalTrack "leaf" design).
//
// Contrast notes (WCAG AA, checked by tests/themeTokens.test.js):
// - ink / inkMuted / inkFaint are all >= 4.5:1 on bg, surface and surfaceMuted.
// - primary is >= 4.5:1 on bg and with white text (buttons, tabs).
// - `turmericDark`, `skyDark` and `chiliDark` are the text-safe accents; the
//   lighter `carbs` / `protein` / `fat` are for bars, dots and icons, where the
//   3:1 non-text contrast applies.
// - `danger` is the only red and is used for real errors — never for
//   over-goal or AI feedback (that stays supportive, in gold/green).
// - src/global.css holds the dark mode value of every colour; the test checks that
//   none is missing and that dark text is readable too.

import { Platform } from 'react-native';

// Raw values that more than one name below points at.
const palette = {
  white: '#FFFFFF',
  green: '#21634C',
  mint: '#E6F0E7',
  gold: '#B5832E',
  goldDark: '#8A611F',
  goldSoft: '#F6EEDB',
  blue: '#4A7BA7',
  terracotta: '#B26B5A',
};

const lightColors = {
  // Base
  bg: '#F7F5F0',
  surface: palette.white,
  surfaceMuted: '#F1EFE9',
  card: palette.white,
  border: '#E4E8E2',

  // Ink
  ink: '#1F3A2F',
  inkMuted: '#52635A',
  inkFaint: '#5F6F67',

  // Brand
  primary: palette.green,
  primaryDark: '#1B3D2F',
  primarySoft: palette.mint,
  mint: palette.mint,

  // Accents
  turmeric: palette.gold,
  turmericDark: palette.goldDark,
  turmericSoft: palette.goldSoft,
  carbStrong: palette.goldDark,
  barPast: '#9BBBA9',
  warnBg: palette.goldSoft,
  chili: palette.terracotta,
  chiliDark: '#8E4A3B',
  chiliSoft: '#F3E4DE',
  sky: palette.blue,
  skyDark: '#3A6288',
  skySoft: '#E4EDF5',
  peach: '#DCE8DF',
  peachSoft: '#EDF3EE',

  // Semantic
  danger: '#B23E28',
  dangerSoft: '#F7E3DC',
  success: palette.green,
  successSoft: palette.mint,
  overlay: 'rgba(27, 61, 47, 0.45)',

  // Macro colors — protein (blue) · carbs (gold) · fat (terracotta)
  protein: palette.blue,
  carbs: palette.gold,
  fat: palette.terracotta,

  // iOS-style parts
  barTint: 'rgba(247, 245, 240, 0.8)', // title bar, over blurred content
  tabTint: 'rgba(255, 255, 255, 0.82)', // tab bar, over blurred content
  thumb: palette.white, // sliding part of a segmented control
  handle: '#C9CFC8', // bar at the top of a sheet
  chiliSoftStrong: '#EDD6CE',

  // Admin sidebar: dark in both themes
  sidebar: '#1B3D2F',
  onDark: '#FFFFFF',
  onDarkMuted: 'rgba(230, 240, 231, 0.72)',
  onDarkActive: 'rgba(230, 240, 231, 0.16)',
  onDarkBorder: 'rgba(255, 255, 255, 0.12)',
  onTintTrack: 'rgba(255, 255, 255, 0.8)',

  // Text and icons on primary, primaryDark or ink fills (turns dark in dark mode)
  white: palette.white,
};

// On web every colour is a CSS variable, so `<html data-theme="dark">` can swap
// them (dark values: src/global.css). Native apps get the plain light value.
const themed = (name, light) => (Platform.OS === 'web' ? `var(--ct-${name}, ${light})` : light);

export const colors = Object.fromEntries(
  Object.entries(lightColors).map(([name, light]) => [name, themed(name, light)])
);

// BMI zones, blue to red like the classic chart. `ink` is text on `soft` or on a
// card; `bandText` is text on `fill`, which stays the same in both themes.
const bmiZone = (name, fill, soft, ink, bandText) => ({
  fill,
  soft: themed(`bmi-${name}-soft`, soft),
  ink: themed(`bmi-${name}-ink`, ink),
  bandText,
});
export const bmiZones = {
  low: bmiZone('low', '#8FB3DE', '#E3EDF8', '#2F5D8C', '#1F3F66'),
  normal: bmiZone('normal', '#79C99E', '#E1F3E9', '#2A7350', '#174D33'),
  at_risk: bmiZone('at_risk', '#F2C94C', '#FBF1D2', '#7A5B00', '#5B4300'),
  obesity_1: bmiZone('obesity_1', '#F0A04B', '#FCE9D6', '#8A4B12', '#4A2604'),
  obesity_2: bmiZone('obesity_2', '#E05A4F', '#F9DEDB', '#9B2C23', '#FFFFFF'),
};

export const radius = {
  bar: 4, // progress bars, chart swatches
  xs: 8,
  inner: 12, // control nested 4px inside a `button` radius
  sm: 14,
  input: 14,
  icon: 14,
  md: 16,
  button: 16,
  lg: 22, // cards
  sheet: 28,
  pill: 999, // pills and circles
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  ms: 12,
  md: 16,
  ml: 20, // page gutter on phones
  lg: 24,
  xl: 32, // page gutter on desktop
  xxl: 48,
};

// Heights of things people tap. Nothing tappable goes below `touch`.
export const size = {
  touch: 44,
  control: 48,
  controlLg: 52,
};

// Widest a column may grow on desktop.
export const contentWidth = {
  form: 640,
  page: 1240,
};

export const fontSize = {
  micro: 11, // smallest allowed
  xs: 12,
  sm: 13,
  md: 14,
  base: 15,
  lg: 16,
  h3: 17,
  h2: 20,
  value: 22,
  h1: 26,
  figure: 28,
  display: 32,
  stat: 42,
  hero: 48,
};

// Pairs with fontSize by name. Thai stacks vowels and tone marks above and below
// the line, so every step is about 1.4–1.55x the font size; tighter clips them.
export const lineHeight = {
  micro: 16,
  xs: 18,
  sm: 20,
  md: 21,
  base: 23,
  lg: 24,
  h3: 26,
  h2: 30,
  value: 32,
  h1: 38,
  figure: 40,
  display: 46,
  stat: 58,
  hero: 66,
};

export const typography = {
  display: { fontSize: fontSize.display, fontWeight: '700', letterSpacing: -0.4 },
  h1: { fontSize: fontSize.h1, fontWeight: '700', letterSpacing: -0.2 },
  h2: { fontSize: fontSize.h2, fontWeight: '700', letterSpacing: -0.1 },
  h3: { fontSize: fontSize.h3, fontWeight: '700', letterSpacing: -0.1 },
  body: { fontSize: fontSize.base, fontWeight: '400' },
  bodyBold: { fontSize: fontSize.base, fontWeight: '600' },
  label: { fontSize: fontSize.sm, fontWeight: '600' },
  caption: { fontSize: fontSize.xs, fontWeight: '600', letterSpacing: 0.6 },
  stat: { fontSize: fontSize.stat, fontWeight: '800', letterSpacing: -0.8 },
};

// Shared elevation/shadow presets so cards feel like one family.
export const shadows = {
  soft: { boxShadow: '0px 1px 3px rgba(31, 58, 47, 0.05)', elevation: 1 },
  card: { boxShadow: '0px 1px 3px rgba(31, 58, 47, 0.05)', elevation: 2 },
  thumb: { boxShadow: '0px 2px 6px rgba(31, 58, 47, 0.12)', elevation: 2 },
  button: { boxShadow: '0px 6px 12px rgba(27, 61, 47, 0.18)', elevation: 3 },
  popover: { boxShadow: '0px 10px 24px rgba(27, 61, 47, 0.14)', elevation: 8 },
  raised: { boxShadow: '0px 10px 22px rgba(27, 61, 47, 0.22)', elevation: 6 },
};

export default { colors, radius, spacing, size, contentWidth, fontSize, lineHeight, typography, shadows };
