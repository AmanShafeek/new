/**
 * PantherPOS Design System – Premium "Panther" Theme
 * Focuses on high-contrast, deep slates, and vibrant emerald accents.
 */

export const darkColors = {
  // Core backgrounds - deeper, more sophisticated navy/slate
  bg: '#0f172a',             // Slate 900
  surface: '#1e293b',        // Slate 800
  surfaceHover: '#334155',   // Slate 700
  surfaceHighlight: '#334155', // Slate 700
  muted: '#1e293b',
  card: '#1e293b',

  // Glass / overlay
  glass: 'rgba(30, 41, 59, 0.7)',
  glassBorder: 'rgba(255, 255, 255, 0.1)',
  overlay: 'rgba(15, 23, 42, 0.85)',

  // Text
  text: '#f8fafc',           // slate-50
  textSecondary: '#cbd5e1',  // slate-300
  textMuted: '#94a3b8',      // slate-400
  textBody: '#e2e8f0',       // slate-200
  textInverted: '#0f172a',

  // Primary – "Panther Green" (Vibrant Emerald)
  primary: '#10b981',
  primaryHover: '#34d399',
  primaryActive: '#059669',
  primaryMuted: 'rgba(16, 185, 129, 0.15)',
  primaryGlow: 'rgba(16, 185, 129, 0.3)',

  // Accents
  accent: '#8b5cf6',         // Violet 500
  accentHover: '#a78bfa',
  accentGlow: 'rgba(139, 92, 246, 0.3)',

  // Semantic
  danger: '#ef4444',         // Red 500
  dangerMuted: 'rgba(239, 68, 68, 0.15)',
  warning: '#f59e0b',        // Amber 500
  warningMuted: 'rgba(245, 158, 11, 0.15)',
  info: '#3b82f6',           // Blue 500
  infoMuted: 'rgba(59, 130, 246, 0.15)',

  // Borders
  border: '#334155',         // Slate 700
  borderLight: 'rgba(255, 255, 255, 0.08)',
  ring: '#10b981',

  // Input
  input: '#1e293b',
  inputFocus: '#10b981',

  // Misc
  white: '#ffffff',
  black: '#000000',
  transparent: 'transparent',
} as const;

export const lightColors = {
  // Core backgrounds - Pure white & clean slate for premium feel
  bg: '#f8fafc',        // Slate 50
  surface: '#ffffff',    // Pure White
  surfaceHover: '#f1f5f9', // Slate 100
  surfaceHighlight: '#f1f5f9', // Slate 100
  muted: '#f1f5f9',
  card: '#ffffff',

  // Glass / overlay
  glass: 'rgba(255, 255, 255, 0.7)',
  glassBorder: 'rgba(255, 255, 255, 0.5)',
  overlay: 'rgba(15, 23, 42, 0.45)',

  // Text
  text: '#0f172a',           // slate-900
  textSecondary: '#334155',  // slate-700
  textMuted: '#64748b',      // slate-500
  textBody: '#1e293b',       // slate-800
  textInverted: '#ffffff',

  // Primary – Vibrant Emerald Green
  primary: '#10b981',
  primaryHover: '#059669',
  primaryActive: '#047857',
  primaryMuted: 'rgba(16, 185, 129, 0.1)',
  primaryGlow: 'rgba(16, 185, 129, 0.25)',

  // Accents
  accent: '#8b5cf6',         // Violet 500
  accentHover: '#7c3aed',
  accentGlow: 'rgba(139, 92, 246, 0.25)',

  // Semantic
  danger: '#ef4444',         // Red 500
  dangerMuted: 'rgba(239, 68, 68, 0.1)',
  warning: '#f59e0b',        // Amber 500
  warningMuted: 'rgba(245, 158, 11, 0.1)',
  info: '#3b82f6',           // Blue 500
  infoMuted: 'rgba(59, 130, 246, 0.1)',

  // Borders
  border: '#e2e8f0',         // Slate 200
  borderLight: 'rgba(15, 23, 42, 0.06)',
  ring: '#10b981',

  // Input
  input: '#ffffff',
  inputFocus: '#10b981',

  // Misc
  white: '#ffffff',
  black: '#000000',
  transparent: 'transparent',
} as const;

// export const shadows = {
//   sm: {
//     shadowColor: '#000',
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.04,
//     shadowRadius: 4,
//     elevation: 2,
//   },
//   md: {
//     shadowColor: '#000',
//     shadowOffset: { width: 0, height: 6 },
//     shadowOpacity: 0.08,
//     shadowRadius: 12,
//     elevation: 4,
//   },
//   lg: {
//     shadowColor: '#000',
//     shadowOffset: { width: 0, height: 12 },
//     shadowOpacity: 0.12,
//     shadowRadius: 24,
//     elevation: 8,
//   },
//   // Added "glow" shadow for primary actions
//   primary: {
//     shadowColor: '#10b981',
//     shadowOffset: { width: 0, height: 8 },
//     shadowOpacity: 0.25,
//     shadowRadius: 16,
//     elevation: 10,
//   }
// };

/** Spacing tokens */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
} as const;

/** Border radius tokens */
export const radii = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
} as const;
