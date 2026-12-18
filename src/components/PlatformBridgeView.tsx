import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Send,
  Upload,
} from 'lucide-react';
import { ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import {
  AppLanguage,
  BridgeConfig,
  ChunkItem,
  KindleParsedCandidate,
  SrsRating,
  VocabFolder,
} from '../types/vocab';
import {
  buildSampleKindleWeeklyBatch,
  parseKindleClippings,
  parseKindleCsvOrLines,
  parseKindleVocabDb,
} from '../utils/kindleParser';
import { GuideAboutView } from './GuideAboutView';
import { PWAInstallButton } from './PWAInstallButton';

interface PlatformBridgeViewProps {
  chunks: ChunkItem[];
  folders: VocabFolder[];
  config: BridgeConfig;
  language: AppLanguage;
  palette: ThemePalette;
  initialSubTab?: 'sync' | 'guide';
  onUpdateConfig: (next: BridgeConfig) => void;
  onMarkAllSyncedSheet: () => void;
  onMarkAllExportedAnki: () => void;
  onMarkFlaggedExportedNotion: () => void;
  onImportFromSheet: (rows: Array<ChunkItem & { folderTag?: string }>) => void;
  onImportKindleBatch: (items: KindleParsedCandidate[]) => void;
}

const APPS_SCRIPT_SNIPPET = `var HEADERS = [
  "ID", "Date", "Chunk", "Context Sentence", "Meaning",
  "Usage & Notes", "Folder", "Folder Tag", "Stage",
  "Practiced", "Last Rating", "Notion Flag", "Source"
];

function setupSheet() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  ensureHeaders(sheet);
}

function ensureHeaders(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
}

function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  ensureHeaders(sheet);
  if (!e || !e.postData || !e.postData.contents) {
    return ContentService.createTextOutput(JSON.stringify({ status: "ready" }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var items = JSON.parse(e.postData.contents);
  var values = sheet.getDataRange().getValues();
  var indexByKey = {};
  for (var r = 1; r < values.length; r++) {
    var rowId = String(values[r][0] || "").trim();
    var rowChunk = String(values[r][2] || "").trim().toLowerCase();
    var rowFolder = String(values[r][6] || "").trim().toLowerCase();
    if (rowId) indexByKey["id:" + rowId] = r + 1;
    if (rowChunk) indexByKey["cf:" + rowChunk + "::" + rowFolder] = r + 1;
  }
  items.forEach(function(it) {
    var row = [
      it.id || "",
      it.dateKey || "",
      it.chunk || "",
      it.sentence || "",
      it.meaning || "",
      it.usage || "",
      it.topic || "General",
      it.folderTag || "General",
      it.pass || "pass1",
      Number(it.practicedCount || 0),
      it.lastRating || "",
      it.notionStatus || "",
      it.sourceLabel || ""
    ];
    var matchRow = indexByKey["id:" + (it.id || "")] ||
      indexByKey["cf:" + String(it.chunk || "").trim().toLowerCase() + "::" + String(it.topic || "").trim().toLowerCase()];
    if (matchRow) {
      sheet.getRange(matchRow, 1, 1, HEADERS.length).setValues([row]);
    } else {
      sheet.appendRow(row);
    }
  });
  return ContentService.createTextOutput(JSON.stringify({ status: "ok", count: items.length }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  ensureHeaders(sheet);
  var rows = sheet.getDataRange().getValues();
  return ContentService.createTextOutput(JSON.stringify(rows.slice(1)))
    .setMimeType(ContentService.MimeType.JSON);
}`;

const VALID_RATINGS: SrsRating[] = ['again', 'hard', 'good', 'easy'];

export const PlatformBridgeView: React.FC<PlatformBridgeViewProps> = ({
  chunks,
  folders,
  config,
  language,
  palette,
  initialSubTab = 'sync',
  onUpdateConfig,
  onMarkAllSyncedSheet,
  onMarkAllExportedAnki,
  onMarkFlaggedExportedNotion,
  onImportFromSheet,
  onImportKindleBatch,
}) => {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<'sync' | 'guide'>(initialSubTab);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAppsScript, setShowAppsScript] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<string | null>(null);

  // Kindle Weekly Sync state
  const [kindleCandidates, setKindleCandidates] = useState<KindleParsedCandidate[]>([]);
  const [kindlePasteText, setKindlePasteText] = useState('');
  const [kindleRange, setKindleRange] = useState<'week' | 'month' | 'all'>('all');
  const [skipDupes, setSkipDupes] = useState(true);
  const [kindleError, setKindleError] = useState<string | null>(null);
  const [kindleSuccess, setKindleSuccess] = useState<string | null>(null);
  const [storageNote, setStorageNote] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          if (est.quota) {
            const usedMb = ((est.usage ?? 0) / (1024 * 1024)).toFixed(2);
            const quotaGb = (est.quota / (1024 * 1024 * 1024)).toFixed(1);
            setStorageNote(`${usedMb} MB / ${quotaGb} GB`);
          }
        })
        .catch(() => {});
    }
  }, [chunks.length]);

  const pendingSheet = chunks.filter((c) => !c.syncedToSheet);
  const pendingAnki = chunks.filter((c) => !c.exportedToAnki);
  const flaggedNotion = useMemo(
    () => chunks.filter((c) => c.needsNotion && !c.exportedToNotion),
    [chunks]
  );

  const visibleKindleCandidates = useMemo(() => {
    const now = Date.now();
    return kindleCandidates.filter((c) => {
      if (skipDupes && c.isDuplicate) return false;
      if (kindleRange === 'all') return true;
      const ts = Date.parse(c.dateKey);
      if (Number.isNaN(ts)) return true;
      const diffDays = (now - ts) / (1000 * 60 * 60 * 24);
      if (kindleRange === 'week') return diffDays <= 7;
      if (kindleRange === 'month') return diffDays <= 30;
      return true;
    });
  }, [kindleCandidates, kindleRange, skipDupes]);

  const selectedKindleCount = visibleKindleCandidates.filter((c) => c.selected).length;

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const buildSheetTsv = () => {
    const header = [
      'ID',
      'Date',
      'Chunk',
      'Context Sentence',
      'Meaning',
      'Usage & Notes',
      'Folder',
      'Folder Tag',
      'Stage',
      'Practiced',
      'Last Rating',
      'Notion Flag',
      'Source',
    ].join('\t');
    const folderTagMap = new Map(folders.map((f) => [f.id, f.tag]));
    const rows = chunks.map((c) =>
      [
        c.id,
        c.dateKey,
        c.chunk,
        `${c.contextBefore}${c.chunk}${c.contextAfter}`,
        c.meaning,
        c.usageNote,
        c.topic,
        folderTagMap.get(c.folderId) ?? 'General',
        c.pass,
        String(c.practicedCount),
        c.lastRating ?? '',
        c.exportedToNotion ? 'DONE' : c.needsNotion ? 'YES' : '',
        c.sourceLabel,
      ]
        .map((s) => String(s).replace(/\t|\n/g, ' '))
        .join('\t')
    );
    return [header, ...rows].join('\n');
  };

  const buildNotionMarkdown = (onlyFlagged = false) => {
    const list = onlyFlagged
      ? flaggedNotion.length > 0
        ? flaggedNotion
        : chunks.filter((c) => c.needsNotion)
      : chunks;
    return list
      .map((c) => {
        const flagTag = c.needsNotion ? ` · [${c.notionReason || t.foldersPage.notionFlagLabel}]` : '';
        return `- **${c.chunk}** (${c.topic} · ${c.pass === 'pass1' ? 'Stage 1' : 'Stage 2'}${flagTag})\n  - Context: "${c.contextBefore}**${c.chunk}**${c.contextAfter}"\n  - Usage: ${c.usageNote}`;
      })
      .join('\n');
  };

  const handleKindleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setKindleError(null);
    setKindleSuccess(null);
    try {
      const lower = file.name.toLowerCase();
      let parsed: KindleParsedCandidate[] = [];
      if (lower.endsWith('.db') || lower.endsWith('.sqlite')) {
        const buf = await file.arrayBuffer();
        parsed = await parseKindleVocabDb(buf, chunks, language);
      } else {
        const text = await file.text();
        if (text.includes('==========')) {
          parsed = parseKindleClippings(text, chunks, language);
        } else {
          parsed = parseKindleCsvOrLines(text, chunks, language);
        }
      }
      if (parsed.length === 0) {
        setKindleError(t.bridge.kindle.parseError);
      } else {
        setKindleCandidates(parsed);
      }
    } catch {
      setKindleError(t.bridge.kindle.parseError);
    } finally {
      e.target.value = '';
    }
  };

  const handleParsePastedKindle = () => {
    const raw = kindlePasteText.trim();
    if (!raw) return;
    setKindleError(null);
    setKindleSuccess(null);
    const parsed = raw.includes('==========')
      ? parseKindleClippings(raw, chunks, language)
      : parseKindleCsvOrLines(raw, chunks, language);
    if (parsed.length === 0) {
      setKindleError(t.bridge.kindle.parseError);
      return;
    }
    setKindleCandidates(parsed);
  };

  const handleLoadSampleKindle = () => {
    setKindleError(null);
    setKindleSuccess(null);
    setKindleRange('all');
    setKindleCandidates(buildSampleKindleWeeklyBatch(chunks, language));
  };

  const handleCommitKindleImport = () => {
    const toImport = visibleKindleCandidates.filter((c) => c.selected);
    if (toImport.length === 0) return;
    onImportKindleBatch(toImport);
    setKindleCandidates([]);
    setKindlePasteText('');
    setKindleSuccess(`${toImport.length} · ${t.bridge.kindle.importedMsg}`);
    setTimeout(() => setKindleSuccess(null), 4000);
  };

  const buildAnkiTypingTxt = (passFilter?: 'pass1' | 'pass2') => {
    const list = passFilter ? chunks.filter((c) => c.pass === passFilter) : chunks;
    return list
      .map((c) => {
        const front = `${c.contextBefore}[____]${c.contextAfter}<br><small>${c.meaning}</small>`;
        const choices = [c.chunk, ...c.distractors].join(' | ');
        const tags = `chunking ${c.pass} ${c.topic.toLowerCase().replace(/\s+/g, '-')}`;
        return [front, c.chunk, c.usageNote, choices, tags]
          .map((f) => f.replace(/\t|\n/g, ' '))
          .join('\t');
      })
      .join('\n');
  };

  const buildAnkiMobileUrl = (item: ChunkItem) => {
    const deck = item.pass === 'pass1' ? config.ankiDeckPass1 : config.ankiDeckPass2;
    const front = `${item.contextBefore}[____]${item.contextAfter}\n\n(${item.meaning})`;
    const back = `${item.chunk}\n\nUsage: ${item.usageNote}`;
    const params = new URLSearchParams({
      type: config.ankiNoteType || 'Basic (type in the answer)',
      deck,
      fldFront: front,
      fldBack: back,
      tags: `chunking ${item.pass}`,
    });
    return `anki://x-callback-url/addnote?${params.toString()}`;
  };

  const handlePushToGoogleSheet = async (pushAll = false) => {
    if (!config.sheetWebhookUrl.trim()) return;
    setSheetStatus(language === 'vi' ? 'Đang gửi lên Google Sheet...' : 'Sending to Google Sheet...');
    const folderTagMap = new Map(folders.map((f) => [f.id, f.tag]));
    const targetList = pushAll ? chunks : pendingSheet.length > 0 ? pendingSheet : chunks;
    const payload = targetList.map((c) => ({
      id: c.id,
      dateKey: c.dateKey,
      chunk: c.chunk,
      sentence: `${c.contextBefore}${c.chunk}${c.contextAfter}`,
      meaning: c.meaning,
      usage: c.usageNote,
      topic: c.topic,
      folderTag: folderTagMap.get(c.folderId) ?? 'General',
      pass: c.pass,
      practicedCount: c.practicedCount,
      lastRating: c.lastRating ?? '',
      notionStatus: c.exportedToNotion ? 'DONE' : c.needsNotion ? 'YES' : '',
      sourceLabel: c.sourceLabel,
    }));
    try {
      await fetch(config.sheetWebhookUrl.trim(), {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      onMarkAllSyncedSheet();
      setSheetStatus(
        language === 'vi'
          ? `Đã đồng bộ ${payload.length} dòng chuẩn lên Sheet!`
          : `Synced ${payload.length} rows to Sheet!`
      );
      setTimeout(() => setSheetStatus(null), 3500);
    } catch {
      setSheetStatus(language === 'vi' ? 'Lỗi kết nối Apps Script.' : 'Apps Script request failed.');
    }
  };

  const handlePullFromGoogleSheet = async () => {
    if (!config.sheetWebhookUrl.trim()) return;
    setSheetStatus(language === 'vi' ? 'Đang tải từ Sheet...' : 'Pulling from Sheet...');
    try {
      const res = await fetch(config.sheetWebhookUrl.trim());
      if (!res.ok) throw new Error('Fetch failed');
      const rows = (await res.json()) as string[][];
      const imported: Array<ChunkItem & { folderTag?: string }> = rows
        .filter((r) => r && (r.length >= 10 ? r[2] : r[1]))
        .map((r, i) => {
          const isV2 = r.length >= 10;
          const rowId = isV2 ? String(r[0] || '').trim() : '';
          const rawDate = isV2 ? String(r[1] || '') : String(r[0] || '');
          const chunk = String(isV2 ? r[2] : r[1]).trim();
          const sentence = String((isV2 ? r[3] : r[2]) || chunk);
          const meaning = String((isV2 ? r[4] : r[3]) || 'From Google Sheet');
          const usageNote = String((isV2 ? r[5] : r[4]) || 'Synced from Google Sheet');
          const topic = String((isV2 ? r[6] : r[5]) || 'General');
          const folderTag = isV2 ? String(r[7] || 'General').trim() : 'General';
          const passVal = (isV2 ? r[8] : r[6]) === 'pass2' ? 'pass2' : 'pass1';
          const practiced = Number(isV2 ? r[9] : r[7]) || 0;
          const rawRating = String((isV2 ? r[10] : r[8]) || '').toLowerCase() as SrsRating;
          const validRating = VALID_RATINGS.includes(rawRating) ? rawRating : undefined;
          const notionRaw = isV2 ? String(r[11] || '').trim().toUpperCase() : '';
          const sourceLabel = isV2 && r[12] ? String(r[12]).trim() : 'Google Sheet';

          const idx = sentence.toLowerCase().indexOf(chunk.toLowerCase());
          const cleanDate = /^\d{4}-\d{2}-\d{2}/.test(rawDate)
            ? rawDate.slice(0, 10)
            : '2026-12-17';

          return {
            id: rowId || `sheet-pull-${Date.now()}-${i}`,
            folderId: '',
            folderTag,
            dateKey: cleanDate,
            chunk,
            contextBefore: idx >= 0 ? sentence.slice(0, idx) : `${sentence} (`,
            contextAfter: idx >= 0 ? sentence.slice(idx + chunk.length) : ')',
            meaning,
            usageNote,
            topic,
            sourceLabel,
            pass: passVal,
            distractors: ['routine task', 'standard shift', 'general notice'],
            colorHex: palette.accent,
            syncedToSheet: true,
            exportedToAnki: false,
            needsNotion: notionRaw === 'YES' || notionRaw === 'DONE',
            exportedToNotion: notionRaw === 'DONE',
            practicedCount: practiced,
            lastRating: validRating,
            ratingHistory: {
              again: validRating === 'again' ? 1 : 0,
              hard: validRating === 'hard' ? 1 : 0,
              good: validRating === 'good' ? Math.max(practiced, 1) : 0,
              easy: validRating === 'easy' ? 1 : 0,
            },
          };
        });
      if (imported.length > 0) {
        onImportFromSheet(imported);
        setSheetStatus(
          language === 'vi'
            ? `Đã nạp & ghép thư mục ${imported.length} cụm từ Sheet!`
            : `Loaded ${imported.length} chunks & folders from Sheet!`
        );
      } else {
        setSheetStatus(language === 'vi' ? 'Sheet chưa có dữ liệu.' : 'No rows found in Sheet.');
      }
    } catch {
      setSheetStatus(
        language === 'vi'
          ? 'Không đọc được (hãy bật quyền Anyone trên Apps Script).'
          : 'Could not read (set Apps Script access to Anyone).'
      );
    }
  };

  const latestChunk = chunks[0];

  return (
    <div className="space-y-6">
      {/* Sub-tab Switcher (3-App Sync vs Stage 1 & 2 Guide) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
          className="inline-flex rounded-xl border p-1 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setSubTab('sync')}
            style={{
              backgroundColor: subTab === 'sync' ? palette.accent : 'transparent',
              color: subTab === 'sync' ? palette.accentText : palette.inkMuted,
            }}
            className="min-h-[40px] rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.bridge.subTabSync}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('guide')}
            style={{
              backgroundColor: subTab === 'guide' ? palette.accent : 'transparent',
              color: subTab === 'guide' ? palette.accentText : palette.inkMuted,
            }}
            className="min-h-[40px] rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.bridge.subTabGuide}
          </button>
        </div>

        <PWAInstallButton language={language} />
      </div>

      {subTab === 'guide' ? (
        <GuideAboutView language={language} palette={palette} />
      ) : (
        <>
          <div
            style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
            className="rounded-2xl border p-5 backdrop-blur-md"
          >
            <h2 className="font-editorial text-xl font-semibold" style={{ color: palette.inkPrimary }}>
              {t.bridge.heading}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: palette.inkMuted }}>
              {t.bridge.subheading}
            </p>
          </div>

          {/* 00 · Kindle Vocabulary Builder & Highlights Weekly Sync */}
          <div
            style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
            className="rounded-2xl border p-5 sm:p-6 space-y-4 backdrop-blur-md"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-1 max-w-3xl">
                <div className="font-mono text-xs" style={{ color: palette.inkMuted }}>
                  {t.bridge.kindle.role}
                  {storageNote && (
                    <span> · IndexedDB ({storageNote})</span>
                  )}
                </div>
                <h3 className="font-editorial text-lg sm:text-xl font-semibold flex items-center gap-2">
                  <BookOpen className="h-4 w-4 shrink-0" style={{ color: palette.accent }} />
                  <span>{t.bridge.kindle.title}</span>
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: palette.inkMuted }}>
                  {t.bridge.kindle.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{t.bridge.kindle.uploadBtn}</span>
                  <input
                    type="file"
                    accept=".db,.sqlite,.txt,.csv,.tsv"
                    onChange={handleKindleFileUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleLoadSampleKindle}
                  style={{
                    backgroundColor: palette.bgInput,
                    borderColor: palette.borderInput,
                    color: palette.inkPrimary,
                  }}
                  className="min-h-[40px] rounded-xl border px-3.5 text-xs font-medium hover:opacity-85 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {t.bridge.kindle.sampleBtn}
                </button>
              </div>
            </div>

            {/* Optional quick paste area for My Clippings.txt / lines */}
            <div className="flex flex-col gap-2 sm:flex-row">
              <textarea
                rows={2}
                value={kindlePasteText}
                onChange={(e) => setKindlePasteText(e.target.value)}
                placeholder={t.bridge.kindle.pastePlaceholder}
                style={{
                  backgroundColor: palette.bgInput,
                  borderColor: palette.borderInput,
                  color: palette.inkPrimary,
                }}
                className="flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none"
              />
              <button
                type="button"
                disabled={!kindlePasteText.trim()}
                onClick={handleParsePastedKindle}
                style={{
                  backgroundColor: palette.bgInput,
                  borderColor: palette.borderInput,
                  color: palette.inkPrimary,
                }}
                className="min-h-[40px] sm:self-end rounded-xl border px-4 text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
              >
                {t.bridge.kindle.parsePasteBtn}
              </button>
            </div>

            <div className="text-[11px]" style={{ color: palette.inkMuted }}>
              {t.bridge.kindle.storageNote}
            </div>

            {kindleError && (
              <div className="rounded-xl bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                {kindleError}
              </div>
            )}
            {kindleSuccess && (
              <div className="rounded-xl bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {kindleSuccess}
              </div>
            )}

            {/* Preview & Auto-Classification Table */}
            {kindleCandidates.length > 0 && (
              <div
                style={{ borderColor: palette.border, backgroundColor: palette.bgCanvas }}
                className="rounded-xl border p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      style={{ backgroundColor: palette.bgInput, borderColor: palette.borderInput }}
                      className="inline-flex rounded-lg border p-0.5"
                    >
                      {(
                        [
                          { id: 'week', label: t.bridge.kindle.rangeWeek },
                          { id: 'month', label: t.bridge.kindle.rangeMonth },
                          { id: 'all', label: t.bridge.kindle.rangeAll },
                        ] as const
                      ).map((r) => {
                        const active = kindleRange === r.id;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setKindleRange(r.id)}
                            style={{
                              backgroundColor: active ? palette.accent : 'transparent',
                              color: active ? palette.accentText : palette.inkMuted,
                            }}
                            className="rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                          >
                            {r.label}
                          </button>
                        );
                      })}
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={skipDupes}
                        onChange={(e) => setSkipDupes(e.target.checked)}
                      />
                      <span style={{ color: palette.inkMuted }}>{t.bridge.kindle.skipDupes}</span>
                    </label>
                  </div>

                  <span className="text-[11px]" style={{ color: palette.inkMuted }}>
                    {t.bridge.kindle.autoFoldersNote}
                  </span>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y" style={{ borderColor: palette.border }}>
                  {visibleKindleCandidates.map((item) => {
                    const folderExists = folders.some(
                      (f) => f.name.toLowerCase() === item.bookTitle.toLowerCase()
                    );
                    return (
                      <div
                        key={item.id}
                        className="py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={() =>
                              setKindleCandidates((prev) =>
                                prev.map((c) =>
                                  c.id === item.id ? { ...c, selected: !c.selected } : c
                                )
                              )
                            }
                            className="mt-1"
                          />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-2 text-xs">
                              <span className="font-editorial text-sm font-semibold">
                                {item.chunk}
                              </span>
                              <span style={{ color: palette.inkMuted }}>
                                · {item.bookTitle} {folderExists ? '' : '(+ Folder)'} · {item.dateKey}
                              </span>
                            </div>
                            <div className="text-xs line-clamp-2" style={{ color: palette.inkMuted }}>
                              {item.fullUsage}
                            </div>
                          </div>
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            setKindleCandidates((prev) =>
                              prev.map((c) =>
                                c.id === item.id ? { ...c, needsNotion: !c.needsNotion } : c
                              )
                            )
                          }
                          style={{
                            backgroundColor: item.needsNotion ? palette.bgTintB : palette.bgTintA,
                            borderColor: palette.border,
                            color: palette.inkPrimary,
                          }}
                          className="min-h-[32px] rounded-lg border px-2.5 text-[11px] font-medium shrink-0 self-start sm:self-center cursor-pointer whitespace-nowrap"
                        >
                          {item.needsNotion
                            ? t.bridge.kindle.badgeNotion
                            : t.bridge.kindle.badgeChunk}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: palette.border }}>
                  <button
                    type="button"
                    onClick={() => setKindleCandidates([])}
                    style={{ color: palette.inkMuted }}
                    className="text-xs underline cursor-pointer"
                  >
                    {t.bridge.kindle.clearPreview}
                  </button>
                  <button
                    type="button"
                    disabled={selectedKindleCount === 0}
                    onClick={handleCommitKindleImport}
                    style={{ backgroundColor: palette.accent, color: palette.accentText }}
                    className="min-h-[40px] rounded-xl px-4 text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    {t.bridge.kindle.importBtn} ({selectedKindleCount})
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* 1. Google Sheet */}
        <div
          style={{ backgroundColor: palette.bgTintA, borderColor: palette.border }}
          className="rounded-2xl border p-5 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono" style={{ color: palette.inkMuted }}>{t.bridge.sheetRole}</span>
              <span className="font-medium tabular-nums" style={{ color: palette.inkPrimary }}>
                {pendingSheet.length} {t.bridge.waiting}
              </span>
            </div>
            <h3 className="font-editorial text-lg font-semibold">{t.bridge.sheetTitle}</h3>
            <input
              type="url"
              value={config.sheetWebhookUrl}
              onChange={(e) => onUpdateConfig({ ...config, sheetWebhookUrl: e.target.value })}
              placeholder={t.bridge.webhookPlaceholder}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
              className="w-full min-h-[42px] rounded-xl border px-3 text-xs focus:outline-none"
            />
            {sheetStatus && (
              <div
                style={{ backgroundColor: palette.bgSurface, color: palette.inkPrimary }}
                className="rounded-xl px-3 py-2 text-[11px] font-medium"
              >
                {sheetStatus}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowAppsScript((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer"
              style={{ color: palette.inkMuted }}
            >
              <Code2 className="h-3.5 w-3.5" />
              {showAppsScript ? t.bridge.hideScript : t.bridge.showScript}
            </button>
            {showAppsScript && (
              <div className="space-y-2.5">
                <ol
                  style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkMuted }}
                  className="rounded-xl border p-3 text-[11px] space-y-1 leading-relaxed"
                >
                  {t.bridge.sheetSetupSteps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
                <pre
                  style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                  className="max-h-44 overflow-auto rounded-xl border p-2.5 text-[10px]"
                >
                  {APPS_SCRIPT_SNIPPET}
                </pre>
                <button
                  type="button"
                  onClick={() => copyText('script', APPS_SCRIPT_SNIPPET)}
                  className="text-[11px] font-semibold underline cursor-pointer"
                  style={{ color: palette.accent }}
                >
                  {copiedKey === 'script' ? t.bridge.copied : t.bridge.copyScript}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t" style={{ borderColor: palette.border }}>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!config.sheetWebhookUrl.trim()}
                onClick={() => handlePushToGoogleSheet(false)}
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {t.bridge.pushSheet}
              </button>
              <button
                type="button"
                disabled={!config.sheetWebhookUrl.trim()}
                onClick={handlePullFromGoogleSheet}
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t.bridge.pullSheet}
              </button>
            </div>
            <button
              type="button"
              disabled={!config.sheetWebhookUrl.trim()}
              onClick={() => handlePushToGoogleSheet(true)}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {t.bridge.pushAllSheet} ({chunks.length})
            </button>
            <button
              type="button"
              onClick={() => copyText('tsv', buildSheetTsv())}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkMuted }}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium cursor-pointer"
            >
              {copiedKey === 'tsv' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'tsv' ? t.bridge.copied : t.bridge.copyTsv}
            </button>
          </div>
        </div>

        {/* 2. AnkiMobile iPad */}
        <div
          style={{ backgroundColor: palette.bgTintB, borderColor: palette.border }}
          className="rounded-2xl border p-5 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono" style={{ color: palette.inkMuted }}>{t.bridge.ankiRole}</span>
              <span className="font-medium tabular-nums" style={{ color: palette.inkPrimary }}>
                {pendingAnki.length} {t.bridge.unexported}
              </span>
            </div>
            <h3 className="font-editorial text-lg font-semibold">{t.bridge.ankiTitle}</h3>
            <div className="space-y-2">
              <input
                type="text"
                value={config.ankiNoteType}
                onChange={(e) => onUpdateConfig({ ...config, ankiNoteType: e.target.value })}
                placeholder={t.bridge.noteTypePlaceholder}
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                className="w-full min-h-[40px] rounded-xl border px-3 text-xs focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={config.ankiDeckPass1}
                  onChange={(e) => onUpdateConfig({ ...config, ankiDeckPass1: e.target.value })}
                  placeholder={t.bridge.deck1Placeholder}
                  style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                  className="w-full min-h-[38px] rounded-xl border px-2.5 text-[11px] focus:outline-none"
                />
                <input
                  type="text"
                  value={config.ankiDeckPass2}
                  onChange={(e) => onUpdateConfig({ ...config, ankiDeckPass2: e.target.value })}
                  placeholder={t.bridge.deck2Placeholder}
                  style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                  className="w-full min-h-[38px] rounded-xl border px-2.5 text-[11px] focus:outline-none"
                />
              </div>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: palette.inkMuted }}>
              {t.bridge.ankiHint}
            </p>
          </div>

          <div className="space-y-2 pt-2 border-t" style={{ borderColor: palette.border }}>
            {latestChunk && (
              <a
                href={buildAnkiMobileUrl(latestChunk)}
                onClick={onMarkAllExportedAnki}
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium"
              >
                {t.bridge.openAnkiIpad}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadFile('anki_stage1_typing.txt', buildAnkiTypingTxt('pass1'));
                  onMarkAllExportedAnki();
                }}
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {t.bridge.fileStage1}
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadFile('anki_stage2_typing.txt', buildAnkiTypingTxt('pass2'));
                  onMarkAllExportedAnki();
                }}
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {t.bridge.fileStage2}
              </button>
            </div>
          </div>
        </div>

        {/* 3. Notion */}
        <div
          style={{ backgroundColor: palette.bgTintC, borderColor: palette.border }}
          className="rounded-2xl border p-5 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: palette.inkMuted }}>{t.bridge.notionRole}</span>
              <span className="font-medium tabular-nums" style={{ color: palette.inkPrimary }}>
                {flaggedNotion.length} {t.bridge.notionFlaggedCount}
              </span>
            </div>
            <h3 className="font-editorial text-lg font-semibold">{t.bridge.notionTitle}</h3>
            <input
              type="url"
              value={config.notionPageUrl}
              onChange={(e) => onUpdateConfig({ ...config, notionPageUrl: e.target.value })}
              placeholder={t.bridge.notionPlaceholder}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
              className="w-full min-h-[42px] rounded-xl border px-3 text-xs focus:outline-none"
            />
            <p className="text-[11px] leading-relaxed" style={{ color: palette.inkMuted }}>
              {t.bridge.notionDesc}
            </p>
          </div>

          <div className="space-y-2 pt-2 border-t" style={{ borderColor: palette.border }}>
            <a
              href={config.notionPageUrl || 'https://www.notion.so'}
              target="_blank"
              rel="noopener noreferrer"
              style={{ backgroundColor: palette.accent, color: palette.accentText }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium"
            >
              {t.bridge.openNotion}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => {
                copyText('notion-flagged', buildNotionMarkdown(true));
                onMarkFlaggedExportedNotion();
              }}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium cursor-pointer"
            >
              {copiedKey === 'notion-flagged' ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === 'notion-flagged'
                ? t.bridge.copied
                : `${t.bridge.copyNotionFlagged} (${flaggedNotion.length})`}
            </button>
            <button
              type="button"
              onClick={() => copyText('notion-md', buildNotionMarkdown(false))}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkMuted }}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium cursor-pointer"
            >
              {copiedKey === 'notion-md' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'notion-md' ? t.bridge.copied : t.bridge.copyNotionMd}
            </button>
          </div>
        </div>
          </div>
        </>
      )}
    </div>
  );
};
