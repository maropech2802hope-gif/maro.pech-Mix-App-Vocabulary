import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, ExternalLink, Plus, RefreshCw, Trash2, Volume2 } from 'lucide-react';
import { ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import {
  AppLanguage,
  AppSettings,
  BridgeConfig,
  ChunkItem,
  ChunkSortBy,
  ShelfDisplayMode,
  StudyPass,
  VocabFolder,
} from '../types/vocab';
import { getFullSentence, hasDistinctSentence, speakText } from '../utils/speech';

interface WordShelfViewProps {
  chunks: ChunkItem[];
  folders: VocabFolder[];
  config: BridgeConfig;
  language: AppLanguage;
  palette: ThemePalette;
  dailyGoal: number;
  displayMode: ShelfDisplayMode;
  maxItems: number;
  speechSettings: AppSettings;
  onAddChunk: (
    item: Omit<ChunkItem, 'id' | 'dateKey' | 'syncedToSheet' | 'exportedToAnki' | 'practicedCount'>,
    newFolderName?: string
  ) => void;
  onDeleteChunk: (id: string) => void;
  onPracticeChunk: (id: string) => void;
  onMarkExportedAnki: (id: string) => void;
  onOpenFoldersPage: () => void;
}

const SPINE_TILTS = ['-rotate-1', 'rotate-1', 'rotate-0', '-rotate-1', 'rotate-1'];

export const WordShelfView: React.FC<WordShelfViewProps> = ({
  chunks,
  folders,
  config,
  language,
  palette,
  dailyGoal,
  displayMode,
  maxItems,
  speechSettings,
  onAddChunk,
  onDeleteChunk,
  onPracticeChunk,
  onMarkExportedAnki,
  onOpenFoldersPage,
}) => {
  const t = TRANSLATIONS[language];

  const [selectedId, setSelectedId] = useState<string>(chunks[0]?.id ?? '');
  const [dailyIndex, setDailyIndex] = useState(0);
  const [shelfStageFilter, setShelfStageFilter] = useState<'all' | StudyPass>('all');
  const [shelfSortBy, setShelfSortBy] = useState<ChunkSortBy>('newest');

  const [chunkInput, setChunkInput] = useState('');
  const [sentenceInput, setSentenceInput] = useState('');
  const [meaningInput, setMeaningInput] = useState('');
  const [passInput, setPassInput] = useState<StudyPass>('pass1');
  const [selectedFolderValue, setSelectedFolderValue] = useState<string>(
    folders[0]?.id ?? 'folder-gig'
  );
  const [inlineFolderName, setInlineFolderName] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  const filteredAndSortedChunks = useMemo(() => {
    const filtered =
      shelfStageFilter === 'all'
        ? chunks
        : chunks.filter((c) => c.pass === shelfStageFilter);

    const list = [...filtered];
    if (shelfSortBy === 'az') {
      list.sort((a, b) => a.chunk.localeCompare(b.chunk));
    } else if (shelfSortBy === 'practiced') {
      list.sort((a, b) => b.practicedCount - a.practicedCount);
    } else if (shelfSortBy === 'needsReview') {
      const priority = (c: ChunkItem) =>
        c.lastRating === 'again' ? 0 : c.lastRating === 'hard' ? 1 : c.practicedCount === 0 ? 2 : 3;
      list.sort((a, b) => priority(a) - priority(b) || a.practicedCount - b.practicedCount);
    }
    return list;
  }, [chunks, shelfStageFilter, shelfSortBy]);

  const visibleChunks = useMemo(() => {
    if (maxItems <= 0) return filteredAndSortedChunks;
    return filteredAndSortedChunks.slice(0, maxItems);
  }, [filteredAndSortedChunks, maxItems]);

  const activeChunk = useMemo(
    () => chunks.find((c) => c.id === selectedId) ?? visibleChunks[0] ?? chunks[0],
    [chunks, visibleChunks, selectedId]
  );

  const activeChunkIndex = useMemo(
    () => Math.max(0, chunks.findIndex((c) => c.id === activeChunk?.id)),
    [chunks, activeChunk]
  );

  const activeChunkColor =
    palette.spineColors[activeChunkIndex % palette.spineColors.length];

  const todayKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  }, []);

  const dailyFocusChunk = chunks.length > 0 ? chunks[dailyIndex % chunks.length] : null;
  const todayCount = useMemo(
    () => chunks.filter((c) => c.dateKey === todayKey).length,
    [chunks, todayKey]
  );

  const speakPhrase = (text: string) => {
    speakText(text, speechSettings);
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

  const handleQuickSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanChunk = chunkInput.trim();
    if (!cleanChunk) return;

    const creatingInline = selectedFolderValue === '__new__';
    const customFolder = creatingInline ? inlineFolderName.trim() : '';
    const targetFolder = folders.find((f) => f.id === selectedFolderValue);
    const topicLabel = customFolder || targetFolder?.name || 'General';

    const rawSentence = sentenceInput.trim();
    let contextBefore = 'We often use ';
    let contextAfter = ' in real context.';

    if (rawSentence) {
      const escaped = cleanChunk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const idx = rawSentence.search(new RegExp(escaped, 'i'));
      if (idx !== -1) {
        contextBefore = rawSentence.slice(0, idx);
        contextAfter = rawSentence.slice(idx + cleanChunk.length);
      } else {
        contextBefore = `${rawSentence} (`;
        contextAfter = ')';
      }
    }

    onAddChunk(
      {
        folderId: creatingInline ? '__new__' : selectedFolderValue,
        chunk: cleanChunk,
        contextBefore,
        contextAfter,
        meaning:
          meaningInput.trim() ||
          (language === 'vi' ? 'Cụm từ theo ngữ cảnh' : 'Contextual chunk'),
        usageNote: `${topicLabel} · ${
          passInput === 'pass1' ? t.capture.stage1 : t.capture.stage2
        }`,
        topic: topicLabel,
        sourceLabel: passInput === 'pass1' ? 'Stage 1' : 'Stage 2',
        pass: passInput,
        distractors: ['routine task', 'standard shift', 'general notice'],
        colorHex: palette.accent,
      },
      customFolder || undefined
    );

    setChunkInput('');
    setSentenceInput('');
    setMeaningInput('');
    if (creatingInline) {
      setInlineFolderName('');
      setSelectedFolderValue(folders[0]?.id ?? 'folder-gig');
    }
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  // Compact rows of 8 for book spines
  const spineRows = useMemo(() => {
    const rows: ChunkItem[][] = [];
    for (let i = 0; i < visibleChunks.length; i += 8) {
      rows.push(visibleChunks.slice(i, i + 8));
    }
    return rows;
  }, [visibleChunks]);

  const inputStyle: React.CSSProperties = {
    backgroundColor: palette.bgInput,
    borderColor: palette.borderInput,
    color: palette.inkPrimary,
  };

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: palette.bgSurface,
    borderColor: palette.border,
    color: palette.inkPrimary,
  };

  return (
    <div className="space-y-6">
      {/* Compact Home Hero + Daily Rhythm */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight"
            style={{ color: palette.canvasInkPrimary, textShadow: palette.canvasTextShadow }}
          >
            {t.hero.titlePre}
            <em className="font-normal italic">{t.hero.titleEm1}</em>
            {t.hero.titleMid}
            <em className="font-normal italic">{t.hero.titleEm2}</em>
          </h1>
          <p
            className="mt-1 text-xs"
            style={{ color: palette.canvasInkMuted, textShadow: palette.canvasTextShadow }}
          >
            {t.hero.subtitle}
          </p>
        </div>

        <div
          style={{
            backgroundColor: palette.bgTintA,
            borderColor: palette.border,
            color: palette.inkPrimary,
          }}
          className="rounded-xl border px-4 py-2.5 text-xs shrink-0 self-start sm:self-auto"
        >
          <span style={{ color: palette.inkMuted }}>{t.hero.dailyRhythm} </span>
          <span className="font-semibold tabular-nums">
            {todayCount}/{dailyGoal} {t.hero.chunksUnit}
          </span>
          <span className="mx-1.5 opacity-40" aria-hidden="true">
            ·
          </span>
          <span>{t.hero.enoughNote}</span>
        </div>
      </div>

      {/* Quick Capture Bar — Clear Mobile Labels + High-Contrast Dark Mode Inputs */}
      <form
        onSubmit={handleQuickSave}
        style={surfaceStyle}
        className="rounded-2xl border p-4 sm:p-5 space-y-3 backdrop-blur-md"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-3 space-y-1">
            <label
              className="block text-[11px] font-semibold sm:hidden"
              style={{ color: palette.inkMuted }}
            >
              {t.capture.chunkLabel}
            </label>
            <input
              type="text"
              value={chunkInput}
              onChange={(e) => setChunkInput(e.target.value)}
              placeholder={t.capture.chunkPlaceholder}
              style={inputStyle}
              className="w-full min-h-[44px] rounded-xl border px-3.5 text-sm font-medium placeholder:opacity-60 focus:ring-2 focus:outline-none"
              required
            />
          </div>
          <div className="md:col-span-6 space-y-1">
            <label
              className="block text-[11px] font-semibold sm:hidden"
              style={{ color: palette.inkMuted }}
            >
              {t.capture.sentenceLabel}
            </label>
            <input
              type="text"
              value={sentenceInput}
              onChange={(e) => setSentenceInput(e.target.value)}
              placeholder={t.capture.sentencePlaceholder}
              style={inputStyle}
              className="w-full min-h-[44px] rounded-xl border px-3.5 text-sm placeholder:opacity-60 focus:ring-2 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3 space-y-1">
            <label
              className="block text-[11px] font-semibold sm:hidden"
              style={{ color: palette.inkMuted }}
            >
              {t.capture.meaningLabel}
            </label>
            <input
              type="text"
              value={meaningInput}
              onChange={(e) => setMeaningInput(e.target.value)}
              placeholder={t.capture.meaningPlaceholder}
              style={inputStyle}
              className="w-full min-h-[44px] rounded-xl border px-3.5 text-sm placeholder:opacity-60 focus:ring-2 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2.5 pt-0.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-1 sm:min-w-0 sm:items-center">
            <select
              value={passInput}
              onChange={(e) => setPassInput(e.target.value as StudyPass)}
              aria-label="Stage"
              style={inputStyle}
              className="w-full sm:w-auto sm:shrink-0 min-h-[40px] rounded-xl border px-3 text-xs font-medium focus:outline-none"
            >
              <option value="pass1">{t.capture.stage1}</option>
              <option value="pass2">{t.capture.stage2}</option>
            </select>

            <select
              value={selectedFolderValue}
              onChange={(e) => setSelectedFolderValue(e.target.value)}
              aria-label="Folder"
              style={inputStyle}
              className="w-full max-w-full min-w-0 sm:max-w-[280px] sm:flex-1 min-h-[40px] rounded-xl border px-3 text-xs font-medium truncate focus:outline-none"
            >
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
              <option value="__new__">{t.capture.newFolderOption}</option>
            </select>

            {selectedFolderValue === '__new__' && (
              <input
                type="text"
                value={inlineFolderName}
                onChange={(e) => setInlineFolderName(e.target.value)}
                placeholder={t.capture.newFolderPlaceholder}
                required
                autoFocus
                style={inputStyle}
                className="w-full min-w-0 sm:w-auto min-h-[40px] rounded-xl border px-3 text-xs focus:outline-none"
              />
            )}
          </div>

          <button
            type="submit"
            style={{ backgroundColor: palette.accent, color: palette.accentText }}
            className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl px-5 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            {justSaved ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {justSaved ? t.capture.saved : t.capture.save}
          </button>
        </div>
      </form>

      {/* Condensed Dashboard Grid: Flexible "By The Chunks" (7 cols) + Context & Clean Daily Card (5 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left: By The Chunks */}
        <div
          style={surfaceStyle}
          className="lg:col-span-7 rounded-2xl border p-5 sm:p-6 flex flex-col justify-between backdrop-blur-md"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h2 className="font-editorial text-xl sm:text-2xl font-semibold whitespace-nowrap">
                  {t.shelf.title}
                </h2>
                <span
                  className="text-xs tabular-nums whitespace-nowrap"
                  style={{ color: palette.inkMuted }}
                >
                  {visibleChunks.length}/{filteredAndSortedChunks.length} {t.shelf.countSuffix}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenFoldersPage}
                className="text-xs font-medium underline underline-offset-4 hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
                style={{ color: palette.accent }}
              >
                {t.shelf.openFolders}
              </button>
            </div>

            {/* Compact Filter & Sort Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                style={{ backgroundColor: palette.bgInput, borderColor: palette.borderInput }}
                className="inline-flex rounded-xl border p-0.5"
              >
                {(['all', 'pass1', 'pass2'] as const).map((st) => {
                  const active = shelfStageFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setShelfStageFilter(st)}
                      style={{
                        backgroundColor: active ? palette.accent : 'transparent',
                        color: active ? palette.accentText : palette.inkMuted,
                      }}
                      className="rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                    >
                      {st === 'all'
                        ? t.shelf.filterAll
                        : st === 'pass1'
                        ? 'Stage 1'
                        : 'Stage 2'}
                    </button>
                  );
                })}
              </div>

              <select
                value={shelfSortBy}
                onChange={(e) => setShelfSortBy(e.target.value as ChunkSortBy)}
                aria-label={t.shelf.sortLabel}
                style={inputStyle}
                className="min-h-[32px] rounded-xl border px-2.5 text-[11px] font-medium focus:outline-none"
              >
                <option value="newest">
                  {t.shelf.sortLabel}: {t.shelf.sorts.newest}
                </option>
                <option value="az">
                  {t.shelf.sortLabel}: {t.shelf.sorts.az}
                </option>
                <option value="needsReview">
                  {t.shelf.sortLabel}: {t.shelf.sorts.needsReview}
                </option>
                <option value="practiced">
                  {t.shelf.sortLabel}: {t.shelf.sorts.practiced}
                </option>
              </select>
            </div>

            {/* Mode 1: Book Spines (8 per row) */}
            {displayMode === 'spines' && (
              <div className="space-y-4">
                {spineRows.map((rowItems, rowIdx) => (
                  <div
                    key={rowIdx}
                    style={{ borderColor: palette.inkPrimary }}
                    className="grid grid-cols-8 items-end gap-1.5 sm:gap-2.5 border-b pb-2 pt-2"
                  >
                    {rowItems.map((item, colIdx) => {
                      const globalIdx = rowIdx * 8 + colIdx;
                      const isSelected = activeChunk?.id === item.id;
                      const spineColor =
                        palette.spineColors[globalIdx % palette.spineColors.length];
                      const tilt = SPINE_TILTS[globalIdx % SPINE_TILTS.length];
                      const heightClass =
                        globalIdx % 3 === 0
                          ? 'h-24 sm:h-32'
                          : globalIdx % 2 === 0
                          ? 'h-22 sm:h-28'
                          : 'h-23 sm:h-30';

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          style={{
                            backgroundColor: spineColor,
                            outlineColor: isSelected ? palette.inkPrimary : undefined,
                          }}
                          className={`relative mx-auto flex w-full max-w-[48px] ${heightClass} flex-col items-center justify-between rounded-t-sm px-1 py-2 text-white transition-transform cursor-pointer ${tilt} ${
                            isSelected
                              ? '-translate-y-1.5 ring-2 ring-offset-2'
                              : 'opacity-90 hover:opacity-100 hover:-translate-y-0.5'
                          }`}
                        >
                          <span className="text-[9px] font-semibold text-white/85">
                            {item.pass === 'pass1' ? 'S1' : 'S2'}
                          </span>
                          <span
                            className="my-auto text-[10px] sm:text-[11px] font-semibold tracking-tight text-white [writing-mode:vertical-rl] rotate-180 truncate max-h-[62px] sm:max-h-[86px]"
                            title={item.chunk}
                          >
                            {item.chunk}
                          </span>
                          <span className="h-0.5 w-3 rounded-full bg-white/40" />
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            {/* Mode 2: Instagram Square Grid */}
            {displayMode === 'grid' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                {visibleChunks.map((item, idx) => {
                  const isSelected = activeChunk?.id === item.id;
                  const tileColor = palette.spineColors[idx % palette.spineColors.length];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      style={{
                        backgroundColor: tileColor,
                        outlineColor: isSelected ? palette.inkPrimary : undefined,
                      }}
                      className={`aspect-square rounded-2xl p-3 sm:p-3.5 text-left text-white flex flex-col justify-between transition-all cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-offset-2 scale-[0.98]'
                          : 'opacity-95 hover:opacity-100 hover:-translate-y-0.5'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] text-white/85 font-semibold">
                        <span>{item.pass === 'pass1' ? 'Stage 1' : 'Stage 2'}</span>
                        <span className="truncate max-w-[70px]">{item.topic}</span>
                      </div>
                      <div className="space-y-1">
                        <div className="font-editorial text-sm sm:text-base font-semibold leading-snug line-clamp-2">
                          {item.chunk}
                        </div>
                        <div className="text-[11px] text-white/85 line-clamp-2 leading-tight">
                          {item.meaning}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Mode 3: Stacked Color Bricks */}
            {displayMode === 'bricks' && (
              <div className="space-y-2 py-1">
                {visibleChunks.map((item, idx) => {
                  const isSelected = activeChunk?.id === item.id;
                  const brickColor = palette.spineColors[idx % palette.spineColors.length];
                  const staggerClass =
                    idx % 3 === 0
                      ? 'mr-3 sm:mr-6'
                      : idx % 3 === 1
                      ? 'ml-3 sm:ml-6'
                      : 'mx-1 sm:mx-3';

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      style={{
                        backgroundColor: brickColor,
                        outlineColor: isSelected ? palette.inkPrimary : undefined,
                      }}
                      className={`w-[calc(100%-0.75rem)] sm:w-[calc(100%-1.5rem)] ${staggerClass} rounded-xl px-4 py-2.5 text-left text-white flex items-center justify-between gap-3 transition-transform cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-offset-2 translate-x-1'
                          : 'opacity-92 hover:opacity-100 hover:translate-x-0.5'
                      }`}
                    >
                      <div className="min-w-0 flex items-baseline gap-2.5">
                        <span className="text-[10px] font-semibold text-white/80 shrink-0">
                          {item.pass === 'pass1' ? 'S1' : 'S2'}
                        </span>
                        <span className="font-editorial text-sm sm:text-base font-semibold truncate">
                          {item.chunk}
                        </span>
                      </div>
                      <span className="text-[11px] text-white/85 truncate max-w-[45%] text-right">
                        {item.meaning}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Mode 4: Fan Deck — Crisp Centered Sizing with Zero Left/Right Clipping */}
            {displayMode === 'fan' && (
              <div className="py-4 sm:py-6 px-3 flex items-center justify-center overflow-x-auto">
                <div className="flex items-end justify-center min-h-[145px] sm:min-h-[175px]">
                  {visibleChunks.map((item, idx) => {
                    const n = visibleChunks.length;
                    const mid = (n - 1) / 2;
                    const offset = idx - mid;
                    const angle = offset * (n <= 5 ? 5 : 3.5);
                    const yShift = Math.abs(offset) * Math.abs(offset) * 1.4;
                    const isSelected = activeChunk?.id === item.id;
                    const cardColor = palette.spineColors[idx % palette.spineColors.length];

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        style={{
                          backgroundColor: cardColor,
                          transform: `rotate(${angle}deg) translateY(${
                            isSelected ? yShift - 12 : yShift
                          }px)`,
                          transformOrigin: 'bottom center',
                          zIndex: isSelected ? 30 : idx + 1,
                          outlineColor: isSelected ? palette.inkPrimary : undefined,
                        }}
                        className={`-ml-5 first:ml-0 sm:-ml-4 sm:first:ml-0 relative h-28 w-16 sm:h-36 sm:w-22 rounded-xl border border-white/25 p-2 sm:p-2.5 text-left text-white shadow-md flex flex-col justify-between transition-all shrink-0 cursor-pointer ${
                          isSelected ? 'ring-2 ring-offset-2 scale-105' : 'hover:-translate-y-1.5'
                        }`}
                      >
                        <span className="text-[9px] font-semibold text-white/85">
                          {item.pass === 'pass1' ? 'S1' : 'S2'}
                        </span>
                        <div className="space-y-0.5">
                          <div className="font-editorial text-[11px] sm:text-xs font-semibold leading-tight line-clamp-3">
                            {item.chunk}
                          </div>
                          <div className="hidden sm:block text-[9px] text-white/80 line-clamp-2 leading-tight">
                            {item.meaning}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div
            className="mt-5 flex items-center justify-between gap-2 text-xs"
            style={{ color: palette.inkMuted }}
          >
            <span>{t.shelf.tapHint}</span>
            <span className="tabular-nums shrink-0">
              {t.shelf.practicedLabel} {chunks.filter((c) => c.practicedCount > 0).length}/
              {chunks.length}
            </span>
          </div>
        </div>

        {/* Right Stack: Active Context + Clean Single Daily Chunk Card */}
        <div className="lg:col-span-5 flex flex-col gap-5 justify-between">
          <div
            style={surfaceStyle}
            className="flex-1 rounded-2xl border p-5 sm:p-6 flex flex-col justify-between backdrop-blur-md"
          >
            {activeChunk && (
              <>
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 text-xs leading-snug" style={{ color: palette.inkMuted }}>
                        <span>{activeChunk.topic}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span className="whitespace-nowrap">
                          {activeChunk.pass === 'pass1' ? 'Stage 1' : 'Stage 2'}
                        </span>
                        {activeChunk.needsNotion && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span style={{ color: palette.accent }} className="font-semibold whitespace-nowrap">
                              {activeChunk.exportedToNotion
                                ? t.foldersPage.notionDoneLabel
                                : t.foldersPage.notionFlagLabel}
                            </span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteChunk(activeChunk.id)}
                        aria-label={activeChunk.chunk}
                        style={{ color: palette.inkMuted }}
                        className="h-8 w-8 shrink-0 flex items-center justify-center rounded-xl hover:opacity-80 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-editorial text-3xl sm:text-4xl font-semibold leading-tight break-words">
                        “{activeChunk.chunk}”
                      </h3>
                      {(activeChunk.ipa || activeChunk.posCefr) && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs sm:text-sm" style={{ color: palette.inkMuted }}>
                          {activeChunk.ipa && <span className="font-mono">{activeChunk.ipa}</span>}
                          {activeChunk.ipa && activeChunk.posCefr && <span aria-hidden="true">·</span>}
                          {activeChunk.posCefr && <span className="font-medium">{activeChunk.posCefr}</span>}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => speakPhrase(activeChunk.chunk)}
                        style={{
                          backgroundColor: palette.bgInput,
                          borderColor: palette.borderInput,
                          color: palette.inkPrimary,
                        }}
                        className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium hover:opacity-80 whitespace-nowrap cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{t.widget.listenWord}</span>
                      </button>
                      {hasDistinctSentence(activeChunk) && (
                        <button
                          type="button"
                          onClick={() => speakPhrase(getFullSentence(activeChunk))}
                          style={{
                            backgroundColor: palette.bgInput,
                            borderColor: palette.borderInput,
                            color: palette.inkPrimary,
                          }}
                          className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium hover:opacity-80 whitespace-nowrap cursor-pointer"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>{t.widget.listenSentence}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    style={{ backgroundColor: palette.bgCanvas, borderColor: palette.border }}
                    className="rounded-xl border p-4 sm:p-5 text-sm sm:text-base leading-relaxed"
                  >
                    <span>{activeChunk.contextBefore}</span>
                    <span
                      className="px-0.5 font-semibold underline decoration-2 underline-offset-4"
                      style={{ textDecorationColor: activeChunkColor }}
                    >
                      {activeChunk.chunk}
                    </span>
                    <span>{activeChunk.contextAfter}</span>
                  </div>

                  <div
                    style={{ backgroundColor: palette.bgTintA }}
                    className="rounded-xl p-4 sm:p-5 space-y-1.5"
                  >
                    <span style={{ color: palette.inkMuted }} className="block text-xs">
                      {t.shelf.meaningLabel}
                    </span>
                    <span className="block text-base sm:text-lg font-semibold leading-snug">
                      {activeChunk.meaning}
                    </span>
                    {activeChunk.shortMeaningEn && (
                      <span className="block text-xs sm:text-sm leading-relaxed" style={{ color: palette.inkMuted }}>
                        EN: {activeChunk.shortMeaningEn}
                      </span>
                    )}
                    {activeChunk.fullDefEn && activeChunk.fullDefEn !== activeChunk.shortMeaningEn && (
                      <span className="block text-xs leading-relaxed opacity-85" style={{ color: palette.inkMuted }}>
                        {activeChunk.fullDefEn}
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-4"
                  style={{ borderColor: palette.border }}
                >
                  <a
                    href={buildAnkiMobileUrl(activeChunk)}
                    onClick={() => onMarkExportedAnki(activeChunk.id)}
                    style={{
                      backgroundColor: palette.bgInput,
                      borderColor: palette.borderInput,
                      color: palette.inkPrimary,
                    }}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold hover:opacity-80 whitespace-nowrap shrink-0"
                  >
                    {t.shelf.pushAnkiIpad}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onPracticeChunk(activeChunk.id)}
                    style={{ backgroundColor: palette.accent, color: palette.accentText }}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.shelf.testChunk}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Clean Single Daily Chunk Card — 3 Focused Rows */}
          {dailyFocusChunk && (
            <div
              style={{
                backgroundColor: palette.bgTintC,
                borderColor: palette.border,
                color: palette.inkPrimary,
              }}
              className="rounded-2xl border p-4 sm:p-5 flex flex-col gap-3 backdrop-blur-md"
            >
              {/* Row 1: 1-line Novel / Topic label */}
              <div
                className="text-[11px] truncate"
                style={{ color: palette.inkMuted }}
                title={`${t.widget.dailyFocusLabel} · ${dailyFocusChunk.topic}`}
              >
                {t.widget.dailyFocusLabel} · {dailyFocusChunk.topic}
              </div>

              {/* Row 2: Focused Chunk & Meaning */}
              <div className="min-w-0 space-y-0.5">
                <div className="font-editorial text-2xl font-semibold leading-tight break-words">
                  {dailyFocusChunk.chunk}
                </div>
                <div className="text-sm leading-snug" style={{ color: palette.inkMuted }}>
                  {dailyFocusChunk.meaning}
                </div>
              </div>

              {/* Row 3: Audio + Load next */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => speakPhrase(dailyFocusChunk.chunk)}
                    aria-label={t.widget.listenWord}
                    style={{
                      backgroundColor: palette.bgSurface,
                      borderColor: palette.border,
                      color: palette.inkPrimary,
                    }}
                    className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium hover:opacity-80 whitespace-nowrap cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{t.widget.listenWord}</span>
                  </button>
                  {hasDistinctSentence(dailyFocusChunk) && (
                    <button
                      type="button"
                      onClick={() => speakPhrase(getFullSentence(dailyFocusChunk))}
                      aria-label={t.widget.listenSentence}
                      style={{
                        backgroundColor: palette.bgSurface,
                        borderColor: palette.border,
                        color: palette.inkPrimary,
                      }}
                      className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium hover:opacity-80 whitespace-nowrap cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>{t.widget.listenSentence}</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDailyIndex((i) => i + 1)}
                  aria-label={t.widget.nextWord}
                  style={{
                    backgroundColor: palette.bgSurface,
                    borderColor: palette.border,
                    color: palette.inkPrimary,
                  }}
                  className="h-9 w-9 shrink-0 flex items-center justify-center rounded-xl border hover:opacity-80 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
