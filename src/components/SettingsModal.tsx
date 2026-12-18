import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Fan,
  LayoutGrid,
  Layers,
  Moon,
  Sun,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { THEME_PALETTES, ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import {
  AppLanguage,
  AppSettings,
  ShelfDisplayMode,
  SpeechAccent,
  ThemePresetId,
  VoiceGender,
} from '../types/vocab';
import { getEnglishVoices, speakText, subscribeVoicesChanged } from '../utils/speech';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  palette: ThemePalette;
}

const DAILY_GOALS = [3, 5, 8, 10];
const PRACTICE_GOALS = [5, 10, 15, 20];

const DEFAULT_MAX_FOR_MODE: Record<ShelfDisplayMode, number> = {
  spines: 8,
  grid: 6,
  bricks: 6,
  fan: 7,
};

function compressImageToDataUrl(
  file: File,
  maxDim: number,
  callback: (dataUrl: string) => void
) {
  const reader = new FileReader();
  reader.onload = () => {
    const raw = reader.result;
    if (typeof raw !== 'string') return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        callback(raw);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      callback(
        maxDim <= 160 ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.78)
      );
    };
    img.src = raw;
  };
  reader.readAsDataURL(file);
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  palette,
}) => {
  const [mobileSection, setMobileSection] = useState<'look' | 'display'>('look');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => getEnglishVoices());

  useEffect(() => {
    if (!isOpen) return;
    setVoices(getEnglishVoices());
    return subscribeVoicesChanged(() => {
      setVoices(getEnglishVoices());
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const t = TRANSLATIONS[settings.language];
  const lang = settings.language;

  const displayModes: {
    id: ShelfDisplayMode;
    label: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'spines', label: t.settings.shelfModes.spines, icon: BookOpen },
    { id: 'grid', label: t.settings.shelfModes.grid, icon: LayoutGrid },
    { id: 'bricks', label: t.settings.shelfModes.bricks, icon: Layers },
    { id: 'fan', label: t.settings.shelfModes.fan, icon: Fan },
  ];

  const handleSelectShelfMode = (mode: ShelfDisplayMode) => {
    onUpdateSettings({
      ...settings,
      shelfDisplayMode: mode,
      shelfMaxItems: DEFAULT_MAX_FOR_MODE[mode],
    });
  };

  const handleUploadBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    compressImageToDataUrl(file, 1440, (dataUrl) => {
      onUpdateSettings({ ...settings, customBgUrl: dataUrl });
    });
  };

  const handleUploadBrandIcon = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    compressImageToDataUrl(file, 128, (dataUrl) => {
      onUpdateSettings({ ...settings, customBrandIcon: dataUrl });
    });
  };

  const lookSection = (
    <div className="space-y-4">
      {/* Compact 2x2 Appearance Palette */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold" style={{ color: palette.inkMuted }}>
          {t.settings.themeLabel}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(THEME_PALETTES) as ThemePresetId[]).map((presetId) => {
            const p = THEME_PALETTES[presetId];
            const active = settings.theme === presetId;
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: presetId })}
                style={{
                  backgroundColor: settings.colorMode === 'dark' ? palette.bgCanvas : p.bgCanvas,
                  borderColor: active ? palette.accent : palette.border,
                  color: settings.colorMode === 'dark' ? palette.inkPrimary : p.inkPrimary,
                }}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                  active ? 'ring-2 ring-offset-1' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {lang === 'vi' ? p.nameVi : p.nameEn}
                  </div>
                  <div className="mt-1 flex items-center gap-1">
                    {p.swatches.map((hex, i) => (
                      <span
                        key={i}
                        style={{ backgroundColor: hex, borderColor: 'rgba(0,0,0,0.15)' }}
                        className="h-2.5 w-2.5 rounded-full border"
                      />
                    ))}
                  </div>
                </div>
                {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: palette.accent }} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Background Image (Upload or URL) + Original vs Frosted Mode */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold" style={{ color: palette.inkMuted }}>
            {t.settings.customBgLabel}
          </span>
          <div className="flex items-center gap-2">
            {settings.customBgUrl && (
              <>
                <div
                  style={{ backgroundColor: palette.bgInput, borderColor: palette.borderInput }}
                  className="inline-flex rounded-lg border p-0.5"
                >
                  {(['original', 'frosted'] as const).map((m) => {
                    const active = settings.customBgMode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, customBgMode: m })}
                        style={{
                          backgroundColor: active ? palette.accent : 'transparent',
                          color: active ? palette.accentText : palette.inkMuted,
                        }}
                        className="rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                      >
                        {m === 'original' ? t.settings.bgModeOriginal : t.settings.bgModeFrosted}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, customBgUrl: '' })}
                  className="text-[11px] font-medium underline cursor-pointer"
                  style={{ color: palette.accent }}
                >
                  {t.settings.clearBg}
                </button>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label
            style={{
              backgroundColor: palette.bgInput,
              borderColor: palette.borderInput,
              color: palette.inkPrimary,
            }}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium cursor-pointer shrink-0 hover:opacity-85"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{t.settings.uploadBg}</span>
            <input type="file" accept="image/*" onChange={handleUploadBg} className="hidden" />
          </label>
          <input
            type="url"
            value={settings.customBgUrl?.startsWith('data:') ? '' : settings.customBgUrl ?? ''}
            onChange={(e) => onUpdateSettings({ ...settings, customBgUrl: e.target.value })}
            placeholder={t.settings.bgUrlPlaceholder}
            style={{
              backgroundColor: palette.bgInput,
              borderColor: palette.borderInput,
              color: palette.inkPrimary,
            }}
            className="w-full min-h-[38px] rounded-xl border px-3 text-xs focus:outline-none"
          />
        </div>
        {settings.customBgUrl && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] font-medium" style={{ color: palette.inkMuted }}>
              {t.settings.bgTextLabel}
            </span>
            <div
              style={{ backgroundColor: palette.bgInput, borderColor: palette.borderInput }}
              className="inline-flex rounded-lg border p-0.5"
            >
              {(
                [
                  { id: 'auto', label: t.settings.bgTextAuto },
                  { id: 'white', label: t.settings.bgTextWhite },
                  { id: 'dark', label: t.settings.bgTextDark },
                ] as const
              ).map((opt) => {
                const active = (settings.customBgTextTone ?? 'auto') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, customBgTextTone: opt.id })}
                    style={{
                      backgroundColor: active ? palette.accent : 'transparent',
                      color: active ? palette.accentText : palette.inkMuted,
                    }}
                    className="rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Brand & Tab Icon (maro.pech header + browser favicon) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold" style={{ color: palette.inkMuted }}>
            {t.settings.brandIconLabel}
          </span>
          {settings.customBrandIcon && (
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, customBrandIcon: '' })}
              className="text-[11px] font-medium underline cursor-pointer"
              style={{ color: palette.accent }}
            >
              {t.settings.clearIcon}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <img
            src={settings.customBrandIcon || '/icon.svg'}
            alt="maro.pech"
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-lg border object-cover shrink-0"
            style={{ borderColor: palette.borderInput }}
          />
          <label
            style={{
              backgroundColor: palette.bgInput,
              borderColor: palette.borderInput,
              color: palette.inkPrimary,
            }}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium cursor-pointer shrink-0 hover:opacity-85"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{t.settings.uploadIcon}</span>
            <input type="file" accept="image/*" onChange={handleUploadBrandIcon} className="hidden" />
          </label>
          <input
            type="url"
            value={
              settings.customBrandIcon?.startsWith('data:') ? '' : settings.customBrandIcon ?? ''
            }
            onChange={(e) => onUpdateSettings({ ...settings, customBrandIcon: e.target.value })}
            placeholder={t.settings.iconUrlPlaceholder}
            style={{
              backgroundColor: palette.bgInput,
              borderColor: palette.borderInput,
              color: palette.inkPrimary,
            }}
            className="w-full min-h-[36px] rounded-xl border px-3 text-xs focus:outline-none"
          />
        </div>
      </div>
    </div>
  );

  const displaySection = (
    <div className="space-y-4">
      {/* By The Chunks Display Mode (2x2) */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold" style={{ color: palette.inkMuted }}>
          {t.settings.shelfDisplayLabel}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {displayModes.map((m) => {
            const Icon = m.icon;
            const active = settings.shelfDisplayMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectShelfMode(m.id)}
                style={{
                  backgroundColor: active ? palette.accent : palette.bgInput,
                  color: active ? palette.accentText : palette.inkPrimary,
                  borderColor: active ? palette.accent : palette.borderInput,
                }}
                className="min-h-[38px] inline-flex items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Number Input for Max Visible + Daily Load & Practice Goals */}
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold" style={{ color: palette.inkMuted }}>
            {t.settings.shelfMaxLabel}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={50}
              value={settings.shelfMaxItems > 0 ? settings.shelfMaxItems : ''}
              placeholder="∞"
              onChange={(e) => {
                const val = Number(e.target.value);
                onUpdateSettings({
                  ...settings,
                  shelfMaxItems: Number.isFinite(val) && val > 0 ? Math.min(50, val) : 0,
                });
              }}
              style={{
                backgroundColor: palette.bgInput,
                borderColor: palette.borderInput,
                color: palette.inkPrimary,
              }}
              className="w-16 min-h-[34px] rounded-lg border px-2 text-center text-xs font-semibold tabular-nums focus:outline-none"
            />
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  shelfMaxItems:
                    settings.shelfMaxItems === 0
                      ? DEFAULT_MAX_FOR_MODE[settings.shelfDisplayMode]
                      : 0,
                })
              }
              style={{
                backgroundColor:
                  settings.shelfMaxItems === 0 ? palette.accent : palette.bgInput,
                color:
                  settings.shelfMaxItems === 0 ? palette.accentText : palette.inkPrimary,
                borderColor:
                  settings.shelfMaxItems === 0 ? palette.accent : palette.borderInput,
              }}
              className="flex-1 min-h-[34px] rounded-lg border px-2 text-[11px] font-semibold cursor-pointer"
            >
              {t.settings.allItems}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold" style={{ color: palette.inkMuted }}>
              {t.settings.dailyGoalLabel}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {DAILY_GOALS.map((goal) => {
                const active = settings.dailyGoal === goal;
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, dailyGoal: goal })}
                    style={{
                      backgroundColor: active ? palette.accent : palette.bgInput,
                      color: active ? palette.accentText : palette.inkPrimary,
                      borderColor: active ? palette.accent : palette.borderInput,
                    }}
                    className="min-h-[32px] rounded-lg border text-[11px] font-semibold tabular-nums cursor-pointer"
                  >
                    {goal}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold" style={{ color: palette.inkMuted }}>
              {t.settings.dailyPracticeGoalLabel}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {PRACTICE_GOALS.map((goal) => {
                const active = (settings.dailyPracticeGoal ?? 10) === goal;
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, dailyPracticeGoal: goal })}
                    style={{
                      backgroundColor: active ? palette.accent : palette.bgInput,
                      color: active ? palette.accentText : palette.inkPrimary,
                      borderColor: active ? palette.accent : palette.borderInput,
                    }}
                    className="min-h-[32px] rounded-lg border text-[11px] font-semibold tabular-nums cursor-pointer"
                  >
                    {goal}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Multi-device PWA Install */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold" style={{ color: palette.inkMuted }}>
          {t.settings.pwaLabel}
        </div>
        <PWAInstallButton compact language={settings.language} />
      </div>
    </div>
  );

  const voiceSection = (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold" style={{ color: palette.inkMuted }}>
          {t.settings.voiceSectionLabel}
        </span>
        <button
          type="button"
          onClick={() => speakText(t.settings.voiceTestPhrase, settings)}
          style={{
            backgroundColor: palette.bgInput,
            borderColor: palette.borderInput,
            color: palette.inkPrimary,
          }}
          className="min-h-[30px] inline-flex items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold hover:opacity-85 whitespace-nowrap cursor-pointer"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>{t.settings.voiceTestBtn}</span>
        </button>
      </div>

      {/* Evenly distributed across full width on tablet/desktop */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-3 space-y-1">
          <div className="text-[10px] font-medium" style={{ color: palette.inkMuted }}>
            {t.settings.voiceAccentLabel}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'auto', label: t.settings.voiceAccentAuto },
                { id: 'en-US', label: 'US' },
                { id: 'en-GB', label: 'UK' },
                { id: 'en-AU', label: 'AU' },
              ] as { id: SpeechAccent; label: string }[]
            ).map((opt) => {
              const active = (settings.speechAccent ?? 'auto') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      speechAccent: opt.id,
                      speechVoiceUri: '',
                    })
                  }
                  style={{
                    backgroundColor: active ? palette.accent : palette.bgInput,
                    color: active ? palette.accentText : palette.inkPrimary,
                    borderColor: active ? palette.accent : palette.borderInput,
                  }}
                  className="min-h-[34px] rounded-lg border px-1 text-[10px] font-semibold whitespace-nowrap cursor-pointer"
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="sm:col-span-3 space-y-1">
          <div className="text-[10px] font-medium" style={{ color: palette.inkMuted }}>
            {t.settings.voiceGenderLabel}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'auto', label: t.settings.voiceGenderAuto },
                { id: 'female', label: t.settings.voiceGenderFemale },
                { id: 'male', label: t.settings.voiceGenderMale },
              ] as { id: VoiceGender; label: string }[]
            ).map((opt) => {
              const active = (settings.speechGender ?? 'auto') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      speechGender: opt.id,
                      speechVoiceUri: '',
                    })
                  }
                  style={{
                    backgroundColor: active ? palette.accent : palette.bgInput,
                    color: active ? palette.accentText : palette.inkPrimary,
                    borderColor: active ? palette.accent : palette.borderInput,
                  }}
                  className="min-h-[34px] rounded-lg border px-1.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer"
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="sm:col-span-2 space-y-1">
          <div className="text-[10px] font-medium" style={{ color: palette.inkMuted }}>
            {t.settings.voiceSpeedLabel}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {[0.75, 0.9, 1.0].map((rate) => {
              const currentRate = settings.speechRate ?? 0.95;
              const active =
                Math.abs(currentRate - rate) < 0.06 ||
                (rate === 0.9 && currentRate === 0.95);
              return (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, speechRate: rate })}
                  style={{
                    backgroundColor: active ? palette.accent : palette.bgInput,
                    color: active ? palette.accentText : palette.inkPrimary,
                    borderColor: active ? palette.accent : palette.borderInput,
                  }}
                  className="min-h-[34px] rounded-lg border text-[10px] font-semibold tabular-nums cursor-pointer"
                >
                  {rate}x
                </button>
              );
            })}
          </div>
        </div>

        <div className="sm:col-span-4 space-y-1">
          <div className="text-[10px] font-medium" style={{ color: palette.inkMuted }}>
            {t.settings.voiceSystemLabel}
          </div>
          <select
            value={settings.speechVoiceUri ?? ''}
            onChange={(e) => onUpdateSettings({ ...settings, speechVoiceUri: e.target.value })}
            style={{
              backgroundColor: palette.bgInput,
              borderColor: palette.borderInput,
              color: palette.inkPrimary,
            }}
            className="w-full min-h-[34px] rounded-lg border px-2.5 text-[11px] focus:outline-none"
          >
            <option value="">{t.settings.voiceSystemAuto}</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4">
      <div
        style={{
          backgroundColor: palette.bgSurface,
          borderColor: palette.border,
          color: palette.inkPrimary,
        }}
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl border p-4 sm:p-6 shadow-2xl space-y-4 backdrop-blur-xl"
      >
        {/* Compact Top Header: Title + Quick Language + Quick Light/Dark + Close */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
          style={{ borderColor: palette.border }}
        >
          <h2 className="font-editorial text-lg sm:text-xl font-semibold">
            {t.settings.title}
          </h2>

          <div className="flex items-center gap-2">
            {/* Compact Language Pill */}
            <div
              style={{ backgroundColor: palette.bgCanvas, borderColor: palette.border }}
              className="inline-flex rounded-xl border p-0.5"
            >
              {(['vi', 'en'] as AppLanguage[]).map((code) => {
                const active = settings.language === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, language: code })}
                    style={{
                      backgroundColor: active ? palette.accent : 'transparent',
                      color: active ? palette.accentText : palette.inkMuted,
                    }}
                    className="min-h-[32px] rounded-lg px-2.5 text-[11px] font-semibold uppercase cursor-pointer"
                  >
                    {code}
                  </button>
                );
              })}
            </div>

            {/* Compact Light / Dark Toggle */}
            <div
              style={{ backgroundColor: palette.bgCanvas, borderColor: palette.border }}
              className="inline-flex rounded-xl border p-0.5"
            >
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, colorMode: 'light' })}
                style={{
                  backgroundColor: settings.colorMode === 'light' ? palette.accent : 'transparent',
                  color: settings.colorMode === 'light' ? palette.accentText : palette.inkMuted,
                }}
                aria-label={t.settings.modeLight}
                className="min-h-[32px] inline-flex items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold cursor-pointer"
              >
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.settings.modeLight}</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, colorMode: 'dark' })}
                style={{
                  backgroundColor: settings.colorMode === 'dark' ? palette.accent : 'transparent',
                  color: settings.colorMode === 'dark' ? palette.accentText : palette.inkMuted,
                }}
                aria-label={t.settings.modeDark}
                className="min-h-[32px] inline-flex items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold cursor-pointer"
              >
                <Moon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.settings.modeDark}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.settings.close}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl hover:opacity-75 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mobile 1-Screen Sub-Tabs (Zero scroll on phone) */}
        <div
          style={{ backgroundColor: palette.bgCanvas, borderColor: palette.border }}
          className="grid grid-cols-2 rounded-xl border p-1 sm:hidden"
        >
          <button
            type="button"
            onClick={() => setMobileSection('look')}
            style={{
              backgroundColor: mobileSection === 'look' ? palette.accent : 'transparent',
              color: mobileSection === 'look' ? palette.accentText : palette.inkMuted,
            }}
            className="min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer"
          >
            {t.settings.tabLook}
          </button>
          <button
            type="button"
            onClick={() => setMobileSection('display')}
            style={{
              backgroundColor: mobileSection === 'display' ? palette.accent : 'transparent',
              color: mobileSection === 'display' ? palette.accentText : palette.inkMuted,
            }}
            className="min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer"
          >
            {t.settings.tabDisplay}
          </button>
        </div>

        {/* Mobile Content (1 section at a time) */}
        <div className="sm:hidden space-y-4">
          {mobileSection === 'look' ? (
            lookSection
          ) : (
            <>
              {displaySection}
              <div className="border-t pt-3" style={{ borderColor: palette.border }}>
                {voiceSection}
              </div>
            </>
          )}
        </div>

        {/* Tablet & Laptop Content (balanced 2-column top + full-width Voice band) */}
        <div className="hidden sm:block space-y-4">
          <div className="grid grid-cols-2 gap-6 items-start">
            <div>{lookSection}</div>
            <div className="border-l pl-6" style={{ borderColor: palette.border }}>
              {displaySection}
            </div>
          </div>
          <div className="border-t pt-3.5" style={{ borderColor: palette.border }}>
            {voiceSection}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          style={{ backgroundColor: palette.accent, color: palette.accentText }}
          className="w-full min-h-[42px] rounded-xl text-xs font-semibold hover:opacity-90 cursor-pointer"
        >
          {t.settings.close}
        </button>
      </div>
    </div>
  );
};
