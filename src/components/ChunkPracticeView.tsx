import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Eye, RotateCcw, XCircle } from 'lucide-react';
import { ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import { AppLanguage, ChunkItem, PracticeMode, SrsRating, StudyPass } from '../types/vocab';

interface ChunkPracticeViewProps {
  chunks: ChunkItem[];
  initialChunkId?: string | null;
  language: AppLanguage;
  palette: ThemePalette;
  onRatePractice: (id: string, rating: SrsRating) => void;
}

export const ChunkPracticeView: React.FC<ChunkPracticeViewProps> = ({
  chunks,
  initialChunkId,
  language,
  palette,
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
  const [checkedResult, setCheckedResult] = useState<'correct' | 'wrong' | 'revealed' | null>(null);

  const queue = useMemo(() => {
    if (passFilter === 'all') return chunks;
    return chunks.filter((c) => c.pass === passFilter);
  }, [chunks, passFilter]);

  const safeIdx = queue.length > 0 ? index % queue.length : 0;
  const current = queue[safeIdx];

  const options = useMemo(() => {
    if (!current) return [];
    const all = [current.chunk, ...current.distractors];
    const seed = current.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    return [...all].sort((a, b) => {
      const ha = (a.charCodeAt(0) + seed) % 17;
      const hb = (b.charCodeAt(0) + seed) % 17;
      return ha - hb;
    });
  }, [current]);

  const resetCardState = useCallback(() => {
    setTypedAnswer('');
    setSelectedChoice(null);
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
    const isMatch =
      typedAnswer.trim().toLowerCase() === current.chunk.trim().toLowerCase();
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

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div style={surfaceStyle} className="inline-flex rounded-xl border p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              setMode('typing');
              resetCardState();
            }}
            style={{
              backgroundColor: mode === 'typing' ? palette.accent : 'transparent',
              color: mode === 'typing' ? palette.accentText : palette.inkMuted,
            }}
            className="min-h-[40px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.practice.typingMode}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('mcq');
              resetCardState();
            }}
            style={{
              backgroundColor: mode === 'mcq' ? palette.accent : 'transparent',
              color: mode === 'mcq' ? palette.accentText : palette.inkMuted,
            }}
            className="min-h-[40px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.practice.mcqMode}
          </button>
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
              className="min-h-[40px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
            </span>
            <span className="tabular-nums">
              {safeIdx + 1} / {queue.length}
            </span>
          </div>

          <div
            style={{ backgroundColor: palette.bgTintB, color: palette.inkPrimary }}
            className="rounded-xl px-4 py-2.5 text-xs"
          >
            <span style={{ color: palette.inkMuted }}>{t.practice.meaningCue} </span>
            <span className="font-semibold">{current.meaning}</span>
          </div>

          {mode === 'typing' ? (
            <form onSubmit={handleCheckTyping} className="space-y-5">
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

              {checkedResult === null && (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      style={{ backgroundColor: palette.accent, color: palette.accentText }}
                      className="min-h-[42px] rounded-xl px-5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      {t.practice.check}
                    </button>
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
                  <span className="hidden lg:inline text-[11px]" style={{ color: palette.inkMuted }}>
                    {t.practice.enterHint}
                  </span>
                </div>
              )}
            </form>
          ) : (
            <div className="space-y-5">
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

              {checkedResult === null && (
                <div className="flex flex-wrap items-center gap-2">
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
              )}
            </div>
          )}

          {/* Answer Feedback when checked or revealed */}
          {checkedResult !== null && (
            <div className="border-t pt-4 space-y-3" style={{ borderColor: palette.border }}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {checkedResult === 'correct' ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {t.practice.correct} {current.chunk}
                      </span>
                    </>
                  ) : checkedResult === 'revealed' ? (
                    <>
                      <Eye className="h-4 w-4" style={{ color: palette.accent }} />
                      <span>
                        {t.practice.revealed}{' '}
                        <span className="underline underline-offset-4">{current.chunk}</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 text-rose-600" />
                      <span className="text-rose-700 dark:text-rose-400">
                        {t.practice.wrong} {current.chunk}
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

              <p className="text-xs leading-relaxed" style={{ color: palette.inkMuted }}>
                <span className="font-semibold" style={{ color: palette.inkPrimary }}>
                  {t.practice.usagePrefix}{' '}
                </span>
                {current.usageNote}
              </p>
            </div>
          )}

          {/* Persistent Anki 4-Level Recall Bar — Always Visible in Both Type Chunk & Multiple Choice */}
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
