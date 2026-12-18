import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Eye, Headphones, RotateCcw, Volume2, XCircle } from 'lucide-react';
import { ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import {
  AppLanguage,
  AppSettings,
  ChunkItem,
  PracticeMode,
  SrsRating,
  StudyPass,
} from '../types/vocab';
import { getFullSentence, hasDistinctSentence, speakText } from '../utils/speech';

interface ChunkPracticeViewProps {
  chunks: ChunkItem[];
  initialChunkId?: string | null;
  language: AppLanguage;
  palette: ThemePalette;
  speechSettings: AppSettings;
  onRatePractice: (id: string, rating: SrsRating) => void;
}

const GENERIC_DISTRACTORS = new Set([
  'routine phrase',
  'common idiom',
  'brief note',
  'routine task',
  'standard shift',
  'general notice',
]);

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[.,!?;:'"“”‘’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripVietnameseDiacritics(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function isVietnameseMeaningCorrect(userInput: string, targetMeaning: string): boolean {
  const cleanUser = normalizeText(userInput);
  if (!cleanUser) return false;

  const cleanTargetFull = normalizeText(targetMeaning);
  if (!cleanTargetFull) return false;
  if (cleanUser === cleanTargetFull) return true;

  const variants = targetMeaning
    .split(/[;,/|—–=]/)
    .map((v) => normalizeText(v))
    .filter((v) => v.length >= 2);

  if (variants.some((v) => v === cleanUser)) return true;

  const userNoDia = stripVietnameseDiacritics(cleanUser);
  if (userNoDia.length >= 3) {
    if (stripVietnameseDiacritics(cleanTargetFull) === userNoDia) return true;
    if (variants.some((v) => stripVietnameseDiacritics(v) === userNoDia)) return true;
  }

  const userTokens = userNoDia.split(' ').filter((w) => w.length >= 2);
  if (userTokens.length >= 2 || userNoDia.length >= 4) {
    for (const variant of [cleanTargetFull, ...variants]) {
      const varNoDia = stripVietnameseDiacritics(variant);
      if (varNoDia.includes(userNoDia) && userNoDia.length >= Math.min(6, varNoDia.length * 0.55)) {
        return true;
      }
      const varTokens = varNoDia.split(' ').filter((w) => w.length >= 2);
      if (varTokens.length === 0 || userTokens.length === 0) continue;
      const overlap = userTokens.filter((tok) => varTokens.includes(tok)).length;
      const ratioUser = overlap / userTokens.length;
      const ratioVar = overlap / varTokens.length;
      if (overlap >= 2 && (ratioUser >= 0.7 || ratioVar >= 0.6)) {
        return true;
      }
    }
  }

  return false;
}

export const ChunkPracticeView: React.FC<ChunkPracticeViewProps> = ({
  chunks,
  initialChunkId,
  language,
  palette,
  speechSettings,
  onRatePractice,
}) => {
  const t = TRANSLATIONS[language];
  const [mode, setMode] = useState<PracticeMode>('typing');
  const [passFilter, setPassFilter] = useState<'all' | StudyPass>('all');
  const [index, setIndex] = useState(() => {
    if (!initialChunkId) return 0;
    const found = chunks.findIndex((c) => c.id === initialChunkId);
    return found >= 0 ? found : 0;
  });

  const [typedAnswer, setTypedAnswer] = useState('');
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [showCueHint, setShowCueHint] = useState(false);
  const [checkedResult, setCheckedResult] = useState<'correct' | 'wrong' | 'revealed' | null>(null);

  const queue = useMemo(() => {
    if (passFilter === 'all') return chunks;
    return chunks.filter((c) => c.pass === passFilter);
  }, [chunks, passFilter]);

  const safeIdx = queue.length > 0 ? index % queue.length : 0;
  const current = queue[safeIdx];

  const options = useMemo(() => {
    if (!current) return [];
    const targetLower = current.chunk.trim().toLowerCase();
    const seed = current.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

    const siblingPool = chunks
      .filter((c) => c.id !== current.id && c.chunk.trim().toLowerCase() !== targetLower)
      .sort((a, b) => {
        const samePassA = a.pass === current.pass ? 0 : 1;
        const samePassB = b.pass === current.pass ? 0 : 1;
        if (samePassA !== samePassB) return samePassA - samePassB;
        const lenDiffA = Math.abs(a.chunk.length - current.chunk.length);
        const lenDiffB = Math.abs(b.chunk.length - current.chunk.length);
        const ha = (a.chunk.charCodeAt(0) + seed + lenDiffA) % 31;
        const hb = (b.chunk.charCodeAt(0) + seed + lenDiffB) % 31;
        return ha - hb;
      });

    const chosenDistractors: string[] = [];
    const seen = new Set<string>([targetLower]);

    const hasCustomDistractors = current.distractors.some(
      (d) => d && !GENERIC_DISTRACTORS.has(d.trim().toLowerCase())
    );

    // Prefer library sibling chunks once user has 4+ chunks, or if stored distractors are generic Kindle defaults
    if (chunks.length >= 4 || !hasCustomDistractors) {
      for (const sib of siblingPool) {
        const key = sib.chunk.trim().toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          chosenDistractors.push(sib.chunk);
        }
        if (chosenDistractors.length === 3) break;
      }
    }

    if (chosenDistractors.length < 3) {
      for (const d of current.distractors) {
        const key = d.trim().toLowerCase();
        if (key && !seen.has(key)) {
          seen.add(key);
          chosenDistractors.push(d);
        }
        if (chosenDistractors.length === 3) break;
      }
    }

    const all = [current.chunk, ...chosenDistractors.slice(0, 3)];
    return [...all].sort((a, b) => {
      const ha = (a.charCodeAt(0) + seed) % 19;
      const hb = (b.charCodeAt(0) + seed) % 19;
      return ha - hb;
    });
  }, [current, chunks]);

  const resetCardState = useCallback(() => {
    setTypedAnswer('');
    setSelectedChoice(null);
    setShowCueHint(false);
    setCheckedResult(null);
  }, []);

  const handleNext = useCallback(() => {
    resetCardState();
    setIndex((prev) => (prev + 1) % Math.max(queue.length, 1));
  }, [queue.length, resetCardState]);

  const handleCheckTyping = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!current || checkedResult !== null) return;
    if (!typedAnswer.trim()) {
      setCheckedResult('revealed');
      return;
    }

    if (mode === 'vi_typing') {
      const isMatch = isVietnameseMeaningCorrect(typedAnswer, current.meaning);
      setCheckedResult(isMatch ? 'correct' : 'wrong');
      return;
    }

    const normalizeEn = (s: string) =>
      s
        .trim()
        .toLowerCase()
        .replace(/[“”"']/g, '')
        .replace(/\s+/g, ' ');
    const isMatch = normalizeEn(typedAnswer) === normalizeEn(current.chunk);
    setCheckedResult(isMatch ? 'correct' : 'wrong');
  };

  const handlePickChoice = (choice: string) => {
    if (!current || checkedResult !== null) return;
    setSelectedChoice(choice);
    const isMatch = choice === current.chunk;
    setCheckedResult(isMatch ? 'correct' : 'wrong');
  };

  const handleRevealAnswer = () => {
    if (!current || checkedResult !== null) return;
    setCheckedResult('revealed');
  };

  const handleSubmitRating = useCallback(
    (rating: SrsRating) => {
      if (!current) return;
      onRatePractice(current.id, rating);
      handleNext();
    },
    [current, handleNext, onRatePractice]
  );

  // Silent desktop keyboard shortcuts (1, 2, 3, 4 for Anki ratings & Enter to continue)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (checkedResult === null) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      const keyMap: Record<string, SrsRating> = {
        '1': 'again',
        '2': 'hard',
        '3': 'good',
        '4': 'easy',
      };
      const rating = keyMap[e.key];
      if (rating) {
        e.preventDefault();
        handleSubmitRating(rating);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmitRating(checkedResult === 'correct' ? 'good' : 'again');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkedResult, handleSubmitRating]);

  const choiceTints = [palette.bgCanvas, palette.bgTintA, palette.bgTintB, palette.bgTintC];

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: palette.bgSurface,
    borderColor: palette.border,
    color: palette.inkPrimary,
  };

  const ratingButtons: {
    rating: SrsRating;
    title: string;
    interval: string;
    bg: string;
    border: string;
    text: string;
  }[] = [
    {
      rating: 'again',
      title: t.practice.ratings.again,
      interval: t.practice.intervals.again,
      bg: palette.isDark ? '#3D1D22' : '#FFF1F2',
      border: palette.isDark ? '#7F2E39' : '#FECDD3',
      text: palette.isDark ? '#FDA4AF' : '#9F1239',
    },
    {
      rating: 'hard',
      title: t.practice.ratings.hard,
      interval: t.practice.intervals.hard,
      bg: palette.isDark ? '#382B16' : '#FFFBEB',
      border: palette.isDark ? '#7A591F' : '#FDE68A',
      text: palette.isDark ? '#FCD34D' : '#92400E',
    },
    {
      rating: 'good',
      title: t.practice.ratings.good,
      interval: t.practice.intervals.good,
      bg: palette.isDark ? '#1A3429' : '#ECFDF5',
      border: palette.isDark ? '#2D6B51' : '#A7F3D0',
      text: palette.isDark ? '#6EE7B7' : '#065F46',
    },
    {
      rating: 'easy',
      title: t.practice.ratings.easy,
      interval: t.practice.intervals.easy,
      bg: palette.bgTintC,
      border: palette.border,
      text: palette.inkPrimary,
    },
  ];

  const modeTabs: { id: PracticeMode; label: string }[] = [
    { id: 'typing', label: t.practice.typingMode },
    { id: 'dictation', label: t.practice.dictationMode },
    { id: 'mcq', label: t.practice.mcqMode },
    { id: 'en_mcq', label: t.practice.enMcqMode },
    { id: 'vi_typing', label: t.practice.viTypingMode },
  ];

  const currentHasSentence = current ? hasDistinctSentence(current) : false;

  const renderAudioControls = (includeSlow = false) => {
    if (!current) return null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => speakText(current.chunk, speechSettings)}
          style={{
            backgroundColor: palette.bgInput,
            borderColor: palette.borderInput,
            color: palette.inkPrimary,
          }}
          className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium hover:opacity-85 whitespace-nowrap cursor-pointer"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>{t.widget.listenWord}</span>
        </button>

        {currentHasSentence && (
          <button
            type="button"
            onClick={() => speakText(getFullSentence(current), speechSettings)}
            style={{
              backgroundColor: palette.bgInput,
              borderColor: palette.borderInput,
              color: palette.inkPrimary,
            }}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium hover:opacity-85 whitespace-nowrap cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>{t.widget.listenSentence}</span>
          </button>
        )}

        {includeSlow && (
          <button
            type="button"
            onClick={() =>
              speakText(
                currentHasSentence ? getFullSentence(current) : current.chunk,
                speechSettings,
                0.75
              )
            }
            style={{
              backgroundColor: palette.bgInput,
              borderColor: palette.borderInput,
              color: palette.inkMuted,
            }}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium hover:opacity-85 whitespace-nowrap cursor-pointer"
          >
            <Headphones className="h-3.5 w-3.5" />
            <span>{t.widget.listenSlow}</span>
          </button>
        )}
      </div>
    );
  };

  const renderCheckActions = (isFormSubmit: boolean) => (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {isFormSubmit && (
          <button
            type="submit"
            style={{ backgroundColor: palette.accent, color: palette.accentText }}
            className="min-h-[42px] rounded-xl px-5 text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            {t.practice.check}
          </button>
        )}
        <button
          type="button"
          onClick={handleRevealAnswer}
          style={{
            backgroundColor: palette.bgCanvas,
            borderColor: palette.border,
            color: palette.inkPrimary,
          }}
          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border px-4 text-xs font-medium hover:opacity-80 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          {t.practice.showAnswer}
        </button>
        <button
          type="button"
          onClick={handleNext}
          style={{ borderColor: palette.border, color: palette.inkMuted }}
          className="min-h-[42px] rounded-xl border px-4 text-xs font-medium hover:opacity-80 cursor-pointer"
        >
          {t.practice.skip}
        </button>
      </div>
      {isFormSubmit && (
        <span className="hidden lg:inline text-[11px]" style={{ color: palette.inkMuted }}>
          {t.practice.enterHint}
        </span>
      )}
    </div>
  );

  const expectedRevealText =
    current && mode === 'vi_typing' ? current.meaning : current?.chunk ?? '';

  const enCueText = current
    ? current.shortMeaningEn ||
      current.fullDefEn ||
      (currentHasSentence ? `${current.contextBefore}______${current.contextAfter}` : current.usageNote)
    : '';

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          style={surfaceStyle}
          className="flex flex-wrap items-center gap-1 rounded-xl border p-1 backdrop-blur-md"
        >
          {modeTabs.map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  resetCardState();
                }}
                style={{
                  backgroundColor: active ? palette.accent : 'transparent',
                  color: active ? palette.accentText : palette.inkMuted,
                }}
                className="min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div style={surfaceStyle} className="inline-flex rounded-xl border p-1 backdrop-blur-md">
          {(['all', 'pass1', 'pass2'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setPassFilter(p);
                setIndex(0);
                resetCardState();
              }}
              style={{
                backgroundColor: passFilter === p ? palette.bgTintA : 'transparent',
                color: passFilter === p ? palette.inkPrimary : palette.inkMuted,
              }}
              className="min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {p === 'all' ? t.practice.allStages : p === 'pass1' ? t.practice.stage1 : t.practice.stage2}
            </button>
          ))}
        </div>
      </div>

      {current ? (
        <div
          style={surfaceStyle}
          className="rounded-3xl border p-5 sm:p-8 space-y-6 backdrop-blur-md"
        >
          <div className="flex items-center justify-between text-xs" style={{ color: palette.inkMuted }}>
            <span>
              {current.topic}
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>{current.pass === 'pass1' ? t.practice.stage1 : t.practice.stage2}</span>
              {current.posCefr && mode !== 'en_mcq' && (
                <>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span>{current.posCefr}</span>
                </>
              )}
            </span>
            <span className="tabular-nums">
              {safeIdx + 1} / {queue.length}
            </span>
          </div>

          {/* Prompt Cue Banner per Mode */}
          {(mode === 'typing' || mode === 'mcq') && (
            <div
              style={{ backgroundColor: palette.bgTintB, color: palette.inkPrimary }}
              className="rounded-xl px-4 py-2.5 text-xs space-y-1"
            >
              <div>
                <span style={{ color: palette.inkMuted }}>{t.practice.meaningCue} </span>
                <span className="font-semibold">{current.meaning}</span>
              </div>
              {current.shortMeaningEn && (
                <div className="text-[11px]" style={{ color: palette.inkMuted }}>
                  EN: {current.shortMeaningEn}
                </div>
              )}
            </div>
          )}

          {mode === 'en_mcq' && (
            <div
              style={{ backgroundColor: palette.bgTintB, color: palette.inkPrimary }}
              className="rounded-xl px-4 py-3 text-xs space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium" style={{ color: palette.inkMuted }}>
                  {t.practice.enMeaningCue}
                </span>
                {current.posCefr && (
                  <span className="text-[11px] font-medium" style={{ color: palette.inkMuted }}>
                    {current.posCefr}
                  </span>
                )}
              </div>
              <div className="text-sm sm:text-base font-semibold leading-snug">{enCueText}</div>
              {current.fullDefEn &&
                current.shortMeaningEn &&
                current.fullDefEn !== current.shortMeaningEn && (
                  <div className="text-[11px] opacity-85" style={{ color: palette.inkMuted }}>
                    {current.fullDefEn}
                  </div>
                )}
            </div>
          )}

          {mode === 'dictation' && (
            <div
              style={{ backgroundColor: palette.bgTintB, color: palette.inkPrimary }}
              className="rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: palette.inkMuted }}>
                  {t.practice.dictationCue}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCueHint((v) => !v)}
                  className="text-[11px] font-medium underline underline-offset-2 cursor-pointer"
                  style={{ color: palette.accent }}
                >
                  {showCueHint ? t.practice.hideHint : t.practice.showHint}
                </button>
              </div>
              {renderAudioControls(true)}
              {showCueHint && (
                <div className="pt-1 text-xs" style={{ color: palette.inkMuted }}>
                  <span className="font-semibold" style={{ color: palette.inkPrimary }}>
                    {current.meaning}
                  </span>
                  {current.ipa && <span className="ml-2 font-mono">{current.ipa}</span>}
                </div>
              )}
            </div>
          )}

          {mode === 'vi_typing' && (
            <div
              style={{ backgroundColor: palette.bgTintB, color: palette.inkPrimary }}
              className="rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-editorial text-2xl sm:text-3xl font-semibold">
                    {current.chunk}
                  </div>
                  {(current.ipa || current.posCefr) && (
                    <div className="text-xs" style={{ color: palette.inkMuted }}>
                      {current.ipa && <span className="font-mono">{current.ipa}</span>}
                      {current.ipa && current.posCefr && <span className="mx-1.5">·</span>}
                      {current.posCefr && <span>{current.posCefr}</span>}
                    </div>
                  )}
                </div>
                {renderAudioControls(false)}
              </div>
              {currentHasSentence && (
                <div className="text-xs sm:text-sm leading-relaxed" style={{ color: palette.inkMuted }}>
                  {current.contextBefore}
                  <strong style={{ color: palette.inkPrimary }}>{current.chunk}</strong>
                  {current.contextAfter}
                </div>
              )}
            </div>
          )}

          {/* Mode Body: Typing / Dictation / VI Typing vs MCQ / EN MCQ */}
          {(mode === 'typing' || mode === 'dictation' || mode === 'vi_typing') && (
            <form onSubmit={handleCheckTyping} className="space-y-5">
              {mode === 'typing' && (
                <div className="space-y-3">
                  <div className="font-editorial text-xl sm:text-2xl font-medium leading-loose">
                    <span>{current.contextBefore}</span>
                    <input
                      type="text"
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                      disabled={checkedResult !== null}
                      placeholder={t.practice.typePlaceholder}
                      autoFocus
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      style={{
                        minWidth: '20ch',
                        width: `${Math.max(current.chunk.length + 5, 20)}ch`,
                        color: palette.inkPrimary,
                        borderColor:
                          checkedResult === 'correct'
                            ? '#16A34A'
                            : checkedResult === 'wrong'
                            ? '#D84B2A'
                            : palette.borderInput,
                        backgroundColor:
                          checkedResult === 'correct'
                            ? palette.bgTintA
                            : checkedResult === 'wrong'
                            ? palette.isDark
                              ? '#3D1D22'
                              : '#F4DFDF'
                            : palette.bgInput,
                      }}
                      className="mx-1 inline-block max-w-full rounded-lg border border-b-2 px-2.5 py-0.5 text-base font-semibold focus:outline-none"
                    />
                    <span>{current.contextAfter}</span>
                  </div>
                </div>
              )}

              {mode === 'dictation' && (
                <div className="space-y-3">
                  {currentHasSentence && (
                    <div className="font-editorial text-lg sm:text-xl leading-relaxed" style={{ color: palette.inkMuted }}>
                      <span>{current.contextBefore}</span>
                      <span
                        style={{ borderColor: palette.inkPrimary, color: palette.inkPrimary }}
                        className="mx-1 inline-block border-b-2 px-3 text-base font-semibold"
                      >
                        {checkedResult ? current.chunk : '______'}
                      </span>
                      <span>{current.contextAfter}</span>
                    </div>
                  )}
                  <input
                    type="text"
                    value={typedAnswer}
                    onChange={(e) => setTypedAnswer(e.target.value)}
                    disabled={checkedResult !== null}
                    placeholder={t.practice.dictationPlaceholder}
                    autoFocus
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    style={{
                      color: palette.inkPrimary,
                      borderColor:
                        checkedResult === 'correct'
                          ? '#16A34A'
                          : checkedResult === 'wrong'
                          ? '#D84B2A'
                          : palette.borderInput,
                      backgroundColor:
                        checkedResult === 'correct'
                          ? palette.bgTintA
                          : checkedResult === 'wrong'
                          ? palette.isDark
                            ? '#3D1D22'
                            : '#F4DFDF'
                          : palette.bgInput,
                    }}
                    className="w-full min-h-[48px] rounded-xl border border-b-2 px-4 text-base font-semibold focus:outline-none"
                  />
                </div>
              )}

              {mode === 'vi_typing' && (
                <input
                  type="text"
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  disabled={checkedResult !== null}
                  placeholder={t.practice.viTypePlaceholder}
                  autoFocus
                  style={{
                    color: palette.inkPrimary,
                    borderColor:
                      checkedResult === 'correct'
                        ? '#16A34A'
                        : checkedResult === 'wrong'
                        ? '#D84B2A'
                        : palette.borderInput,
                    backgroundColor:
                      checkedResult === 'correct'
                        ? palette.bgTintA
                        : checkedResult === 'wrong'
                        ? palette.isDark
                          ? '#3D1D22'
                          : '#F4DFDF'
                        : palette.bgInput,
                  }}
                  className="w-full min-h-[48px] rounded-xl border border-b-2 px-4 text-base font-semibold focus:outline-none"
                />
              )}

              {checkedResult === null && renderCheckActions(true)}
            </form>
          )}

          {(mode === 'mcq' || mode === 'en_mcq') && (
            <div className="space-y-5">
              {mode === 'mcq' && (
                <div className="font-editorial text-xl sm:text-2xl font-medium leading-relaxed">
                  <span>{current.contextBefore}</span>
                  <span
                    style={{ borderColor: palette.inkPrimary, color: palette.inkMuted }}
                    className="mx-1 inline-block border-b-2 px-3 text-base"
                  >
                    {checkedResult ? current.chunk : '______'}
                  </span>
                  <span>{current.contextAfter}</span>
                </div>
              )}

              {mode === 'en_mcq' && currentHasSentence && (
                <div className="text-sm leading-relaxed" style={{ color: palette.inkMuted }}>
                  <span>{current.contextBefore}</span>
                  <span
                    style={{ borderColor: palette.inkPrimary, color: palette.inkPrimary }}
                    className="mx-1 inline-block border-b px-2 font-medium"
                  >
                    {checkedResult ? current.chunk : '______'}
                  </span>
                  <span>{current.contextAfter}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {options.map((option, idx) => {
                  const isCorrectOpt = option === current.chunk;
                  const isPicked = selectedChoice === option;
                  let bg = choiceTints[idx % choiceTints.length];
                  let borderCol = palette.border;
                  let textCol = palette.inkPrimary;

                  if (checkedResult !== null) {
                    if (isCorrectOpt) {
                      bg = palette.isDark ? '#1A3429' : '#E5EAD4';
                      borderCol = '#16A34A';
                      textCol = palette.isDark ? '#6EE7B7' : '#14533C';
                    } else if (isPicked) {
                      bg = palette.isDark ? '#3D1D22' : '#F4DFDF';
                      borderCol = '#D84B2A';
                      textCol = palette.isDark ? '#FDA4AF' : '#9A3412';
                    } else {
                      bg = palette.bgSoft;
                      textCol = palette.inkMuted;
                    }
                  }

                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={checkedResult !== null}
                      onClick={() => handlePickChoice(option)}
                      style={{ backgroundColor: bg, borderColor: borderCol, color: textCol }}
                      className="min-h-[52px] rounded-2xl border px-4 text-left text-sm font-medium transition-colors cursor-pointer"
                    >
                      {option}
                    </button>
                  );
                })}
              </div>

              {checkedResult === null && renderCheckActions(false)}
            </div>
          )}

          {/* Answer Feedback & Complete Detail Reveal */}
          {checkedResult !== null && (
            <div className="border-t pt-4 space-y-3" style={{ borderColor: palette.border }}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {checkedResult === 'correct' ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {t.practice.correct} {expectedRevealText}
                      </span>
                    </>
                  ) : checkedResult === 'revealed' ? (
                    <>
                      <Eye className="h-4 w-4" style={{ color: palette.accent }} />
                      <span>
                        {t.practice.revealed}{' '}
                        <span className="underline underline-offset-4">{expectedRevealText}</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 text-rose-600" />
                      <span className="text-rose-700 dark:text-rose-400">
                        {t.practice.wrong} {expectedRevealText}
                      </span>
                    </>
                  )}
                </div>

                {checkedResult !== 'correct' && (
                  <button
                    type="button"
                    onClick={resetCardState}
                    style={{ borderColor: palette.border, color: palette.inkMuted }}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:opacity-80 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t.practice.retry}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs space-y-0.5" style={{ color: palette.inkMuted }}>
                  {(current.ipa || current.posCefr) && (
                    <div>
                      <span className="font-semibold" style={{ color: palette.inkPrimary }}>
                        {current.chunk}
                      </span>
                      {current.ipa && <span className="ml-2 font-mono">{current.ipa}</span>}
                      {current.posCefr && <span className="ml-2">· {current.posCefr}</span>}
                    </div>
                  )}
                  <div>
                    <span className="font-semibold" style={{ color: palette.inkPrimary }}>
                      {t.practice.meaningCue}{' '}
                    </span>
                    {current.meaning}
                  </div>
                  {current.shortMeaningEn && (
                    <div>
                      <span className="font-semibold" style={{ color: palette.inkPrimary }}>
                        EN:{' '}
                      </span>
                      {current.shortMeaningEn}
                    </div>
                  )}
                </div>
                {renderAudioControls(false)}
              </div>

              <p className="text-xs leading-relaxed" style={{ color: palette.inkMuted }}>
                <span className="font-semibold" style={{ color: palette.inkPrimary }}>
                  {t.practice.usagePrefix}{' '}
                </span>
                {current.usageNote}
              </p>
            </div>
          )}

          {/* Persistent Anki 4-Level Recall Bar */}
          <div className="border-t pt-4 space-y-2.5" style={{ borderColor: palette.border }}>
            <div className="text-xs font-medium" style={{ color: palette.inkMuted }}>
              {t.practice.ratePrompt}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ratingButtons.map((btn) => {
                const isSuggested =
                  (checkedResult === 'correct' && btn.rating === 'good') ||
                  ((checkedResult === 'wrong' || checkedResult === 'revealed') &&
                    btn.rating === 'again');

                return (
                  <button
                    key={btn.rating}
                    type="button"
                    onClick={() => handleSubmitRating(btn.rating)}
                    style={{
                      backgroundColor: btn.bg,
                      borderColor: isSuggested ? palette.inkPrimary : btn.border,
                      color: btn.text,
                    }}
                    className={`min-h-[48px] rounded-xl border px-3 py-1.5 flex flex-col items-center justify-center transition-transform hover:opacity-90 cursor-pointer ${
                      isSuggested ? 'ring-2 ring-offset-1 scale-[1.01]' : ''
                    }`}
                  >
                    <span className="text-xs font-semibold">{btn.title}</span>
                    <span className="text-[10px] opacity-80">{btn.interval}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{ ...surfaceStyle, color: palette.inkMuted }}
          className="rounded-3xl border py-12 text-center text-sm backdrop-blur-md"
        >
          {t.practice.empty}
        </div>
      )}
    </div>
  );
};
