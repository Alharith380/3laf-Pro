/**
 * 3LAF PRO design tokens (visual only).
 * Palette is fixed by the approved brand brief — never add or replace brand colours.
 */
export const colors = {
  /* Brand palette */
  cream: '#FCFBF1',
  sandBrand: '#CCBF9D',
  sage: '#AAB883',
  golden: '#DEAE48',
  forestBrand: '#467048',
  deep: '#335441',
  primary: '#467048',
  primaryHover: '#3E6341',

  /* Semantic aliases kept from the previous token names so screens stay untouched. */
  forest: '#335441',
  forestDeep: '#335441',
  green: '#467048',
  greenSoft: '#E6EADD',
  gold: '#DEAE48',
  goldDark: '#DEAE48',
  ivory: '#FCFBF1',
  paper: '#FFFFFF',
  sand: '#F6F3E4',
  line: '#E6E2D4',
  text: '#26352B',
  muted: '#68736A',
  white: '#FFFFFF',

  /* Functional */
  surface: '#FFFFFF',
  subtle: '#F6F3E4',
  border: '#E6E2D4',
  inputBorder: '#8C8566',

  /* Status (always paired with text, never colour alone) */
  teal: '#3A5670',
  tealSoft: '#E8EEF3',
  red: '#9B2F25',
  redSoft: '#FBEAE6',
  amber: '#6B4A0E',
  amberSoft: '#FBF1D9',
  success: '#2F5A33',
  successSoft: '#E6EADD',
  neutral: '#4F5A52',
  neutralSoft: '#F1EEE0',
} as const;

/** IBM Plex Sans Arabic (fallback Tajawal is still loaded for existing screens). */
export const fontFamily = 'IBMPlexSansArabic';

export const radius = { sm: 8, md: 14, lg: 16, pill: 999 } as const;
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const shadow = {
  shadowColor: '#26352B', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 1,
} as const;
/** Floating pill bottom navigation. */
export const navShadow = {
  shadowColor: '#26352B', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.16, shadowRadius: 28, elevation: 8,
} as const;
