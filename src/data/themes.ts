import { ColorMode, ThemePresetId } from '../types/vocab';

export interface ThemePalette {
  id: ThemePresetId;
  isDark: boolean;
  nameVi: string;
  nameEn: string;
  bioTag: string;
  bgCanvas: string;
  bgSurface: string;
  bgInput: string;
  bgSoft: string;
  bgTintA: string;
  bgTintB: string;
  bgTintC: string;
  border: string;
  borderInput: string;
  inkPrimary: string;
  inkMuted: string;
  canvasInkPrimary: string;
  canvasInkMuted: string;
  canvasTextShadow?: string;
  accent: string;
  accentText: string;
  swatches: [string, string, string, string];
  spineColors: [string, string, string, string, string];
}

export const THEME_PALETTES: Record<ThemePresetId, ThemePalette> = {
  sage: {
    id: 'sage',
    isDark: false,
    nameVi: 'Sage & Giấy ấm',
    nameEn: 'Sage & Parchment',
    bioTag: 'March · Hope · Heart',
    bgCanvas: '#FAF7F0',
    bgSurface: '#FFFFFF',
    bgInput: '#F7F4EC',
    bgSoft: '#F3EFE4',
    bgTintA: '#E5EAD4',
    bgTintB: '#F9E6A2',
    bgTintC: '#E3E0F3',
    border: '#E5E0D5',
    borderInput: '#CEC7B8',
    inkPrimary: '#1C1917',
    inkMuted: '#57534E',
    canvasInkPrimary: '#1C1917',
    canvasInkMuted: '#57534E',
    accent: '#3F4F3C',
    accentText: '#FAF7F0',
    swatches: ['#FAF7F0', '#3F4F3C', '#E5EAD4', '#C86D51'],
    spineColors: ['#3F4F3C', '#5C7457', '#C86D51', '#B69553', '#6B7280'],
  },
  espresso: {
    id: 'espresso',
    isDark: false,
    nameVi: 'Espresso & Kem',
    nameEn: 'Espresso & Cream',
    bioTag: 'Reading & Reflections',
    bgCanvas: '#FAF6F1',
    bgSurface: '#FFFFFF',
    bgInput: '#F7F1EA',
    bgSoft: '#F2EAE0',
    bgTintA: '#EDE0D4',
    bgTintB: '#F5E6C8',
    bgTintC: '#E6DCD3',
    border: '#E6DDD2',
    borderInput: '#CFC2B4',
    inkPrimary: '#291D16',
    inkMuted: '#6B584C',
    canvasInkPrimary: '#291D16',
    canvasInkMuted: '#6B584C',
    accent: '#3A2618',
    accentText: '#FAF6F1',
    swatches: ['#FAF6F1', '#3A2618', '#B45309', '#7C5A46'],
    spineColors: ['#3A2618', '#7C5A46', '#B45309', '#8C6D46', '#5C4033'],
  },
  plum: {
    id: 'plum',
    isDark: false,
    nameVi: 'Plum & Ngà',
    nameEn: 'Plum & Ivory',
    bioTag: 'Story & Research',
    bgCanvas: '#FBF8F9',
    bgSurface: '#FFFFFF',
    bgInput: '#F8F2F4',
    bgSoft: '#F4EDF0',
    bgTintA: '#F3E2E7',
    bgTintB: '#F9EBDD',
    bgTintC: '#E8E3F2',
    border: '#EADEE3',
    borderInput: '#D5C2CA',
    inkPrimary: '#231419',
    inkMuted: '#6E565E',
    canvasInkPrimary: '#231419',
    canvasInkMuted: '#6E565E',
    accent: '#4A1C2C',
    accentText: '#FBF8F9',
    swatches: ['#FBF8F9', '#4A1C2C', '#9D174D', '#7E5A9B'],
    spineColors: ['#4A1C2C', '#8B3A57', '#7E5A9B', '#B86B52', '#5E4B56'],
  },
  slate: {
    id: 'slate',
    isDark: false,
    nameVi: 'Slate Tối giản',
    nameEn: 'Minimal Slate',
    bioTag: 'Clean Focus',
    bgCanvas: '#F8FAFC',
    bgSurface: '#FFFFFF',
    bgInput: '#F3F6FA',
    bgSoft: '#F1F5F9',
    bgTintA: '#E2E8F0',
    bgTintB: '#DBEAFE',
    bgTintC: '#E0E7FF',
    border: '#E2E8F0',
    borderInput: '#CBD5E1',
    inkPrimary: '#0F172A',
    inkMuted: '#475569',
    canvasInkPrimary: '#0F172A',
    canvasInkMuted: '#475569',
    accent: '#1E293B',
    accentText: '#F8FAFC',
    swatches: ['#F8FAFC', '#1E293B', '#2563EB', '#475569'],
    spineColors: ['#1E293B', '#2563EB', '#475569', '#0F766E', '#4F46E5'],
  },
};

const DARK_OVERRIDES: Record<
  ThemePresetId,
  Pick<
    ThemePalette,
    | 'bgCanvas'
    | 'bgSurface'
    | 'bgInput'
    | 'bgSoft'
    | 'bgTintA'
    | 'bgTintB'
    | 'bgTintC'
    | 'border'
    | 'borderInput'
    | 'inkPrimary'
    | 'inkMuted'
    | 'accent'
    | 'accentText'
  >
> = {
  sage: {
    bgCanvas: '#141713',
    bgSurface: '#1E231C',
    bgInput: '#2B3228',
    bgSoft: '#272D24',
    bgTintA: '#243122',
    bgTintB: '#332C1B',
    bgTintC: '#252433',
    border: '#3A4235',
    borderInput: '#596652',
    inkPrimary: '#F5F3EC',
    inkMuted: '#BEB9AD',
    accent: '#8AB082',
    accentText: '#10150F',
  },
  espresso: {
    bgCanvas: '#161210',
    bgSurface: '#221C18',
    bgInput: '#302722',
    bgSoft: '#2B231E',
    bgTintA: '#332720',
    bgTintB: '#362B1D',
    bgTintC: '#2D2523',
    border: '#443830',
    borderInput: '#69564A',
    inkPrimary: '#F8F2EB',
    inkMuted: '#C5B5A8',
    accent: '#D69565',
    accentText: '#18110D',
  },
  plum: {
    bgCanvas: '#171115',
    bgSurface: '#231A20',
    bgInput: '#33262E',
    bgSoft: '#2D2129',
    bgTintA: '#38212C',
    bgTintB: '#352825',
    bgTintC: '#2B2438',
    border: '#483540',
    borderInput: '#725365',
    inkPrimary: '#FAF4F7',
    inkMuted: '#C9B8C0',
    accent: '#D47695',
    accentText: '#190E13',
  },
  slate: {
    bgCanvas: '#0B111E',
    bgSurface: '#152033',
    bgInput: '#1F2E48',
    bgSoft: '#1B273E',
    bgTintA: '#1E2C42',
    bgTintB: '#1A2D4F',
    bgTintC: '#21274B',
    border: '#2E3D59',
    borderInput: '#4C628A',
    inkPrimary: '#F1F5F9',
    inkMuted: '#A5B4C8',
    accent: '#60A5FA',
    accentText: '#09111E',
  },
};

export function getResolvedPalette(
  themeId: ThemePresetId,
  colorMode: ColorMode,
  hasCustomBg = false,
  useWhiteCanvasInk = colorMode === 'dark'
): ThemePalette {
  const base = THEME_PALETTES[themeId] ?? THEME_PALETTES.sage;
  const resolvedCanvasInkPrimary = useWhiteCanvasInk ? '#FFFFFF' : base.inkPrimary;
  const resolvedCanvasInkMuted = useWhiteCanvasInk
    ? 'rgba(255, 255, 255, 0.84)'
    : base.inkMuted;
  const canvasTextShadow = hasCustomBg
    ? useWhiteCanvasInk
      ? '0 1px 10px rgba(0, 0, 0, 0.5)'
      : '0 1px 8px rgba(255, 255, 255, 0.7)'
    : undefined;

  if (colorMode === 'dark') {
    const dark = DARK_OVERRIDES[themeId] ?? DARK_OVERRIDES.sage;
    return {
      ...base,
      ...dark,
      bgSurface: hasCustomBg ? `${dark.bgSurface}EA` : dark.bgSurface,
      canvasInkPrimary: resolvedCanvasInkPrimary,
      canvasInkMuted: resolvedCanvasInkMuted,
      canvasTextShadow,
      isDark: true,
    };
  }
  return {
    ...base,
    bgSurface: hasCustomBg ? 'rgba(255, 255, 255, 0.90)' : base.bgSurface,
    canvasInkPrimary: resolvedCanvasInkPrimary,
    canvasInkMuted: resolvedCanvasInkMuted,
    canvasTextShadow,
    isDark: false,
  };
}
