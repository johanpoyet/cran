// Design tokens, direction "B — Clair & doux" (docs/SPEC.md section 7, docs/design/).
// Screens and components never hard-code colours, sizes or fonts: they read them from here.

export const colors = {
  bg: '#F3F4F8',
  surface: '#FFFFFF',
  text: '#14161F',
  textMuted: '#5E6475',
  border: '#E3E5EC',
  accent: '#3554F5',
  accentSoft: '#EEF1FF',
  /** Bars of the days out of the target. */
  accentMuted: '#C9D1FF',
  onAccent: '#FFFFFF',
  protein: '#E8701A',
  proteinSoft: '#FFF1E6',
  carbs: '#1F9E86',
  carbsSoft: '#E6F6F2',
  fat: '#9B6BE0',
  fatSoft: '#F2ECFC',
  /** Text on fatSoft ("Au-dessus"): 4.5:1. */
  fatText: '#6B3FB5',
  water: '#3FA9F5',
  /** Background of the + of the "Eau" card. */
  waterSoft: '#E8F5FE',
  success: '#0E6B58',
  /** Background of the "Cohérent" banner. */
  successSoft: '#E6F6F2',
  /** Non-blocking warning ("À vérifier"), on warningSoft. */
  warning: '#9A4A00',
  warningSoft: '#FFF1E6',
  danger: '#C0362C',
  /** Heart of Apple Health (icon only). */
  health: '#E0457B',
  healthSoft: '#FDECF2',
  track: '#E9EBF1',
  /** Separator on the accent hero card. */
  onAccentDivider: 'rgba(255, 255, 255, 0.3)',
  /** Badge on the accent hero card ("Surplus +250"): white text keeps 4.5:1. */
  onAccentSoft: '#4965F6',
  /** Unfilled part of the progress bar on the accent hero card. */
  onAccentTrack: '#6E86F8',
  /** Thin curve of the raw weigh-ins on the accent hero card. */
  onAccentLine: '#9AAAFA',
  /** Behind the camera of the scan screen, and while it starts. */
  scanBackdrop: '#1C1F29',
  /** Text, frame and icons over the camera. */
  onScan: '#FFFFFF',
  /** Hint over the camera ("Vise le code-barres du produit"). */
  onScanMuted: '#D5D8E0',
  /** Round buttons over the camera (close, torch). */
  scanControl: 'rgba(255, 255, 255, 0.16)',
  /** Place of a photo not taken yet. */
  photoEmpty: '#E1E4EC',
} as const;

export type ColorToken = keyof typeof colors;

export const radius = {
  hero: 28,
  card: 22,
  tile: 16,
  icon: 12,
  pill: 999,
} as const;

export const space = {
  4: 4,
  8: 8,
  10: 10,
  12: 12,
  14: 14,
  16: 16,
  20: 20,
  24: 24,
  /** Horizontal screen margin. */
  screen: 20,
} as const;

// Custom fonts need one family per weight: fontWeight alone does not pick the file.
export const fontFamily = {
  400: 'PlusJakartaSans_400Regular',
  500: 'PlusJakartaSans_500Medium',
  600: 'PlusJakartaSans_600SemiBold',
  700: 'PlusJakartaSans_700Bold',
  800: 'PlusJakartaSans_800ExtraBold',
} as const;

export type FontWeight = keyof typeof fontFamily;

// Measured on the @2x mockups (390 × 844 pt).
export const typography = {
  /** Countdown of the self-timer, read from across the room. */
  countdown: { fontSize: 160, lineHeight: 180, weight: 800 },
  display: { fontSize: 44, lineHeight: 50, weight: 800 },
  title: { fontSize: 28, lineHeight: 34, weight: 800 },
  heading: { fontSize: 20, lineHeight: 26, weight: 700 },
  lead: { fontSize: 18, lineHeight: 24, weight: 500 },
  body: { fontSize: 16, lineHeight: 22, weight: 500 },
  label: { fontSize: 15, lineHeight: 20, weight: 600 },
  caption: { fontSize: 13, lineHeight: 18, weight: 500 },
} as const satisfies Record<string, { fontSize: number; lineHeight: number; weight: FontWeight }>;

export type TypographyVariant = keyof typeof typography;

export const shadow = {
  floating: '0px 8px 24px rgba(20, 22, 31, 0.10)',
  card: '0px 1px 2px rgba(20, 22, 31, 0.04)',
  /** Blue glow under the logo on the sign-in screen. */
  logo: '0px 12px 32px rgba(53, 84, 245, 0.25)',
} as const;

export const touch = {
  /** Minimum touch target (Apple HIG). */
  minSize: 44,
} as const;

export const control = {
  /** Height of buttons and text fields. */
  height: 52,
  iconTile: 36,
  iconSize: 20,
  /** Round buttons: back arrow, stepper − and +. */
  round: 52,
  radio: 24,
  checkbox: 26,
  dayHeight: 48,
  /** Letter tile of a meal row ("P" for petit-déjeuner). */
  mealTile: 44,
  /** Glass segments of the "Eau" card. */
  waterSegment: { width: 14, height: 28 },
  macroRing: 64,
  /** Letter tile of a recipe card ("Mes recettes"). */
  recipeTile: 64,
  /** Narrowest meal template card of the add sheet. */
  templateCard: 160,
  /** Shutter of the progress photo camera. */
  shutter: { size: 76, ring: 5 },
  /** Aiming frame of the scan screen, with its corners. */
  scanFrame: { width: 280, height: 170, corner: 40, stroke: 4 },
} as const;

export const ruler = {
  /** Distance between two ticks. */
  tickSpacing: 11,
  tickWidth: 2,
  minorHeight: 28,
  majorHeight: 40,
  cursorHeight: 56,
} as const;

export const chart = {
  height: 120,
  rawStroke: 1.5,
  dotRadius: 2.5,
  trendStroke: 3.5,
} as const;

export const dayBars = {
  height: 124,
} as const;

export const photo = {
  /** Width over height of the photos, as taken. */
  ratio: 3 / 4,
  /** Narrower in the comparison: the body, in the middle, is shown larger. */
  compareRatio: 1 / 2,
} as const;

export const tabBar = {
  height: 68,
  actionSize: 52,
  iconSize: 24,
} as const;
