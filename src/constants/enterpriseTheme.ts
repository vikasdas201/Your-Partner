import { Platform, type ViewStyle } from 'react-native';

export const LightPalette = {
    bg: '#f8fafc',
    surface: '#ffffff',
    surfaceMuted: '#f1f5f9',
    border: '#e2e8f0',
    borderStrong: '#cbd5e1',
    text: '#0f172a',
    textSecondary: '#475569',
    textMuted: '#64748b',
    textFaint: '#94a3b8',
    primary: '#059669',
    primarySoft: '#ecfdf5',
    primaryBorder: '#a7f3d0',
    primaryText: '#047857',
    ink: '#0f172a',
    inkText: '#ffffff',
    warning: '#d97706',
    warningSoft: '#fffbeb',
    warningBorder: '#fde68a',
    warningText: '#b45309',
    info: '#0284c7',
    infoSoft: '#f0f9ff',
    infoBorder: '#bae6fd',
    infoText: '#0369a1',
    danger: '#dc2626',
    dangerSoft: '#fef2f2',
    dangerBorder: '#fecaca',
    dangerText: '#b91c1c',
} as const;

export const DarkPalette = {
    bg: '#090d16',
    surface: '#111827',
    surfaceMuted: '#1f2937',
    border: 'rgba(148, 163, 184, 0.18)',
    borderStrong: 'rgba(148, 163, 184, 0.3)',
    text: '#f8fafc',
    textSecondary: '#cbd5e1',
    textMuted: '#94a3b8',
    textFaint: '#64748b',
    primary: '#10b981',
    primarySoft: 'rgba(16, 185, 129, 0.14)',
    primaryBorder: 'rgba(16, 185, 129, 0.35)',
    primaryText: '#34d399',
    warning: '#f59e0b',
    warningSoft: 'rgba(245, 158, 11, 0.14)',
    warningBorder: 'rgba(245, 158, 11, 0.35)',
    warningText: '#fbbf24',
    danger: '#ef4444',
    dangerSoft: 'rgba(239, 68, 68, 0.14)',
    dangerBorder: 'rgba(239, 68, 68, 0.35)',
    dangerText: '#f87171',
} as const;

export const cardElevation: ViewStyle = Platform.select({
    ios: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
    },
    android: {
        elevation: 1,
    },
    default: {},
}) as ViewStyle;

export const sheetElevation: ViewStyle = Platform.select({
    ios: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: -6 },
        shadowOpacity: 0.07,
        shadowRadius: 16,
    },
    android: {
        elevation: 8,
    },
    default: {},
}) as ViewStyle;
