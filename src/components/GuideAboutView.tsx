import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Smartphone } from 'lucide-react';
import { ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import { AppLanguage } from '../types/vocab';

interface GuideAboutViewProps {
  language: AppLanguage;
  palette: ThemePalette;
  webhookUrl?: string;
}

function buildScriptableWidgetCode(webhookUrl: string): string {
  const safeUrl = (webhookUrl || 'PASTE_YOUR_APPS_SCRIPT_EXEC_URL_HERE').trim();
  return `// maro.pech — iOS / iPadOS Live Daily Chunk Widget (Scriptable)
const WEBHOOK_URL = "${safeUrl}";

async function loadChunk() {
  if (!WEBHOOK_URL.startsWith("http")) {
    return { chunk: "maro.pech", meaning: "Dán link /exec của Google Sheet", sentence: "Mở app → Cầu nối → copy link Apps Script." };
  }
  const req = new Request(WEBHOOK_URL);
  const rows = await req.loadJSON();
  const list = Array.isArray(rows) ? rows.filter(r => r && r[2]) : [];
  if (!list.length) return { chunk: "Empty", meaning: "Chưa có từ trên Sheet", sentence: "" };
  const daySeed = Math.floor(Date.now() / 86400000);
  const pick = list[daySeed % list.length];
  return {
    chunk: String(pick[2] || ""),
    sentence: String(pick[3] || ""),
    meaning: String(pick[4] || ""),
    ipa: String(pick[13] || "")
  };
}

const data = await loadChunk();
const w = new ListWidget();
w.backgroundColor = new Color("#FAF7F0");
w.setPadding(14, 16, 14, 16);

const brand = w.addText("maro.pech · DAILY CHUNK");
brand.font = Font.semiboldSystemFont(9);
brand.textColor = new Color("#3F4F3C");
w.addSpacer(6);

const word = w.addText(data.chunk);
word.font = Font.boldSystemFont(20);
word.textColor = new Color("#1C1917");
word.minimumScaleFactor = 0.7;

if (data.ipa) {
  const ipa = w.addText(data.ipa);
  ipa.font = Font.systemFont(10);
  ipa.textColor = new Color("#78716C");
}

w.addSpacer(4);
const mean = w.addText(data.meaning);
mean.font = Font.mediumSystemFont(13);
mean.textColor = new Color("#C86D51");
mean.lineLimit = 2;

if (data.sentence && config.widgetFamily !== "small") {
  w.addSpacer(6);
  const sent = w.addText(data.sentence);
  sent.font = Font.italicSystemFont(11);
  sent.textColor = new Color("#57534E");
  sent.lineLimit = 2;
}

if (config.runsInWidget) {
  Script.setWidget(w);
} else {
  w.presentMedium();
}
Script.complete();`;
}

export const GuideAboutView: React.FC<GuideAboutViewProps> = ({
  language,
  palette,
  webhookUrl = '',
}) => {
  const t = TRANSLATIONS[language];
  const isVi = language === 'vi';
  const [copiedWidget, setCopiedWidget] = useState(false);

  const handleCopyScriptable = async () => {
    try {
      await navigator.clipboard.writeText(buildScriptableWidgetCode(webhookUrl));
      setCopiedWidget(true);
      window.setTimeout(() => setCopiedWidget(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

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

      {/* Home Screen Widget Card (Honest PWA + Real iOS/iPadOS Scriptable Support) */}
      <div
        style={{ backgroundColor: palette.bgTintA, borderColor: palette.border }}
        className="rounded-2xl border p-5 sm:p-6 space-y-3"
      >
        <div className="flex items-center gap-2 text-xs font-medium" style={{ color: palette.accent }}>
          <Smartphone className="h-4 w-4" />
          <span>{isVi ? 'Widget màn hình chính (iPhone · iPad · Android)' : 'Home Screen Widget (iPhone · iPad · Android)'}</span>
        </div>
        <h2 className="font-editorial text-xl font-semibold" style={{ color: palette.inkPrimary }}>
          {isVi ? 'Đưa Daily Chunk ra màn hình chính' : 'Put Daily Chunk on your Home Screen'}
        </h2>
        <p className="text-xs sm:text-sm leading-relaxed" style={{ color: palette.inkPrimary }}>
          {isVi
            ? 'Web app (PWA) cài từ trình duyệt chưa thể tự xuất hiện trong kho Widget mặc định của iOS/Android. Bạn có 3 cách dùng nhanh thực tế ngay bây giờ:'
            : 'Browser-installed PWAs cannot register native iOS/Android home-screen widgets directly. Here are 3 practical ways that work today:'}
        </p>
        <ul className="space-y-1.5 text-xs sm:text-sm leading-relaxed" style={{ color: palette.inkMuted }}>
          <li>
            {isVi
              ? '• Android / Chrome: Nhấn giữ icon maro.pech ngoài màn hình để mở nhanh Daily Chunk, Practice, VSTEP Speaking hoặc Tiến độ.'
              : '• Android / Chrome: Long-press the maro.pech icon to jump straight to Daily Chunk, Practice, VSTEP, or Progress.'}
          </li>
          <li>
            {isVi
              ? '• Mọi máy (iPhone/iPad/Android): Mở chế độ thẻ gọn Daily Chunk bên dưới rồi ghim / chia màn hình để liếc từ cả ngày.'
              : '• Any device: Open the compact Daily Chunk Widget view below to pin or keep in Split View.'}
          </li>
          <li>
            {isVi
              ? '• Widget thật ngoài màn hình iPhone / iPad: Cài app Scriptable (miễn phí trên App Store) → tạo script mới → bấm nút Copy mã widget bên dưới dán vào → thêm Widget Scriptable ra màn hình chính (tự lấy từ mới mỗi ngày từ Google Sheet của bạn).'
              : '• Real iPhone/iPad home-screen widget: Install free Scriptable from the App Store, paste the code below, and add a Scriptable widget pulling live from your Google Sheet.'}
          </li>
        </ul>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <a
            href="/?view=widget"
            style={{ backgroundColor: palette.accent, color: palette.accentText }}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium hover:opacity-90"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{isVi ? 'Mở thẻ Daily Chunk Widget' : 'Open Daily Chunk Widget'}</span>
          </a>
          <button
            type="button"
            onClick={() => void handleCopyScriptable()}
            style={{
              backgroundColor: palette.bgSurface,
              borderColor: palette.borderInput,
              color: palette.inkPrimary,
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-medium hover:opacity-85 cursor-pointer"
          >
            {copiedWidget ? (
              <>
                <Check className="h-3.5 w-3.5" style={{ color: palette.accent }} />
                <span>{isVi ? 'Đã copy mã Scriptable!' : 'Copied Scriptable code!'}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{isVi ? 'Copy mã Widget iOS / iPad (Scriptable)' : 'Copy iOS/iPad Widget Code'}</span>
              </>
            )}
          </button>
        </div>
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
