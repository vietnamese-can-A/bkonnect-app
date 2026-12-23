export const colors = {
  background: '#FFFFFF',
  backgroundCool: '#F8FAFC',
  border: '#D7E4EF',
  borderStrong: '#B8CCDD',
  card: '#FFFFFF',
  indigo: '#0066A6',
  indigoDark: '#004B7C',
  indigoSoft: '#E9F4FB',
  indigoTint: '#F4F9FD',
  blue: '#0079C4',
  blueDark: '#0066A6',
  blueSoft: '#E9F4FB',
  text: '#103551',
  textMuted: '#526B7C',
  textSubtle: '#94A3B8',
  white: '#FFFFFF',
  success: '#059669',
  successSoft: '#ECFDF5',
  warning: '#B45309',
  warningSoft: '#FFFBEB',
  danger: '#BA1A1A',
  dangerSoft: '#FFF1F2',
} as const;

export const radii = {
  small: 6,
  medium: 10,
  large: 16,
  pill: 999,
} as const;

export const shadows = {
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  floating: {
    shadowColor: '#0066A6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
} as const;
