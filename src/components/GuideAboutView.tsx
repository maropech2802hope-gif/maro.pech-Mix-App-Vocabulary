import React from 'react';
import { ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import { AppLanguage } from '../types/vocab';

interface GuideAboutViewProps {
  language: AppLanguage;
  palette: ThemePalette;
}

export const GuideAboutView: React.FC<GuideAboutViewProps> = ({ language, palette }) => {
  const t = TRANSLATIONS[language];

  return (
    <div className="space-y-6">
      <div
        style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
        className="rounded-2xl border p-6 space-y-2 backdrop-blur-md"
      >
        <h1 className="font-editorial text-2xl font-semibold" style={{ color: palette.inkPrimary }}>
          {t.guide.heading}
        </h1>
        <p className="text-sm leading-relaxed max-w-3xl" style={{ color: palette.inkMuted }}>
          {t.guide.intro}
        </p>
      </div>

      {/* Stage 1 vs Stage 2 Comparison */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div
          style={{ backgroundColor: palette.bgTintA, borderColor: palette.border }}
          className="rounded-2xl border p-6 space-y-3"
        >
          <div className="text-xs" style={{ color: palette.inkMuted }}>
            {t.guide.stage1Badge}
          </div>
          <h2 className="font-editorial text-xl font-semibold" style={{ color: palette.inkPrimary }}>
            {t.guide.stage1Title}
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: palette.inkPrimary }}>
            {t.guide.stage1Body}
          </p>
          <div
            style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
            className="rounded-xl border px-3.5 py-2.5 text-xs font-medium"
          >
            {t.guide.stage1Example}
          </div>
        </div>

        <div
          style={{ backgroundColor: palette.bgTintB, borderColor: palette.border }}
          className="rounded-2xl border p-6 space-y-3"
        >
          <div className="text-xs" style={{ color: palette.inkMuted }}>
            {t.guide.stage2Badge}
          </div>
          <h2 className="font-editorial text-xl font-semibold" style={{ color: palette.inkPrimary }}>
            {t.guide.stage2Title}
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: palette.inkPrimary }}>
            {t.guide.stage2Body}
          </p>
          <div
            style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
            className="rounded-xl border px-3.5 py-2.5 text-xs font-medium"
          >
            {t.guide.stage2Example}
          </div>
        </div>
      </div>

      {/* Kindle Weekly Sync Guide */}
      <div
        style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
        className="rounded-2xl border p-6 space-y-3 backdrop-blur-md"
      >
        <div className="text-xs" style={{ color: palette.inkMuted }}>
          {t.guide.kindleBadge}
        </div>
        <h2 className="font-editorial text-xl font-semibold" style={{ color: palette.inkPrimary }}>
          {t.guide.kindleTitle}
        </h2>
        <p className="text-sm leading-relaxed" style={{ color: palette.inkPrimary }}>
          {t.guide.kindleBody}
        </p>
        <ul className="space-y-1.5 text-sm" style={{ color: palette.inkMuted }}>
          {t.guide.kindleBullets.map((b, idx) => (
            <li key={idx} className="leading-relaxed">
              {b}
            </li>
          ))}
        </ul>
      </div>

      {/* 4-Step Workflow + About maro.pech */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div
          style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
          className="lg:col-span-7 rounded-2xl border p-6 space-y-3 backdrop-blur-md"
        >
          <h3 className="font-editorial text-lg font-semibold" style={{ color: palette.inkPrimary }}>
            {t.guide.workflowTitle}
          </h3>
          <ol className="space-y-2.5 text-sm" style={{ color: palette.inkMuted }}>
            {t.guide.steps.map((step, i) => (
              <li key={i} className="leading-relaxed">
                {step}
              </li>
            ))}
          </ol>
        </div>

        <div
          style={{ backgroundColor: palette.bgTintC, borderColor: palette.border }}
          className="lg:col-span-5 rounded-2xl border p-6 space-y-3"
        >
          <div className="text-xs font-mono" style={{ color: palette.inkMuted }}>
            @maro.pech · {palette.bioTag}
          </div>
          <h3 className="font-editorial text-lg font-semibold" style={{ color: palette.inkPrimary }}>
            {t.guide.aboutTitle}
          </h3>
          <p className="text-sm leading-relaxed" style={{ color: palette.inkPrimary }}>
            {t.guide.aboutBody}
          </p>
        </div>
      </div>
    </div>
  );
};
