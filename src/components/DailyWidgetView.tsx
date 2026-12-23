import React, { useMemo, useState } from 'react';
import { ArrowLeft, PenLine, RefreshCw, Volume2 } from 'lucide-react';
import { ThemePalette } from '../data/themes';
import { AppLanguage, AppSettings, ChunkItem } from '../types/vocab';
import { getFullSentence, speakText } from '../utils/speech';

interface DailyWidgetViewProps {
  chunks: ChunkItem[];
  language: AppLanguage;
  palette: ThemePalette;
  speechSettings: Partial<AppSettings>;
  todayPracticed: number;
  dailyPracticeGoal: number;
  onPracticeChunk: (id: string) => void;
  onOpenFullApp: () => void;
}

export const DailyWidgetView: React.FC<DailyWidgetViewProps> = ({
  chunks,
  language,
  palette,
  speechSettings,
  todayPracticed,
  dailyPracticeGoal,
  onPracticeChunk,
  onOpenFullApp,
}) => {
  const isVi = language === 'vi';
  const daySeed = useMemo(() => Math.floor(Date.now() / 86400000), []);
  const [offset, setOffset] = useState(0);

  const activeChunk = useMemo(() => {
    if (chunks.length === 0) return null;
    return chunks[(daySeed + offset) % chunks.length];
  }, [chunks, daySeed, offset]);

  const sentence = activeChunk ? getFullSentence(activeChunk) : '';

  return (
    <div
      style={{ backgroundColor: palette.bgCanvas, color: palette.inkPrimary }}
      className="min-h-screen flex items-center justify-center p-4"
    >
      <div
        style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
        className="w-full max-w-md rounded-3xl border p-6 shadow-lg space-y-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2">
            <img src="/icon.svg" alt="" className="h-6 w-6 rounded-md" />
            <span className="font-editorial text-sm font-semibold italic">
              maro.pech · Daily Chunk
            </span>
          </div>
          <span
            style={{ backgroundColor: palette.bgTintA, color: palette.accent }}
            className="rounded-lg px-2.5 py-1 text-[11px] font-semibold"
          >
            {todayPracticed}/{dailyPracticeGoal} {isVi ? 'ôn' : 'done'}
          </span>
        </div>

        {activeChunk ? (
          <div
            style={{ backgroundColor: palette.bgSoft, borderColor: palette.border }}
            className="rounded-2xl border p-5 space-y-3"
          >
            <p
              style={{ color: palette.inkMuted }}
              className="truncate text-[11px] font-medium uppercase tracking-wide"
            >
              {activeChunk.topic}
            </p>
            <div>
              <h1 className="font-editorial text-3xl font-semibold leading-tight">
                {activeChunk.chunk}
              </h1>
              {activeChunk.ipa && (
                <p style={{ color: palette.inkMuted }} className="mt-1 text-xs">
                  {activeChunk.ipa}
                  {activeChunk.posCefr ? ` · ${activeChunk.posCefr}` : ''}
                </p>
              )}
            </div>
            <p style={{ color: '#C86D51' }} className="text-base font-semibold">
              {activeChunk.meaning}
            </p>
            {sentence && sentence.toLowerCase() !== activeChunk.chunk.toLowerCase() && (
              <p
                style={{ color: palette.inkMuted }}
                className="text-sm italic leading-relaxed"
              >
                “{sentence}”
              </p>
            )}
          </div>
        ) : (
          <p style={{ color: palette.inkMuted }} className="text-sm text-center py-6">
            {isVi ? 'Chưa có cụm từ nào trên kệ.' : 'No chunks on your shelf yet.'}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {activeChunk && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => speakText(activeChunk.chunk, speechSettings)}
                style={{
                  backgroundColor: palette.bgInput,
                  borderColor: palette.borderInput,
                  color: palette.inkPrimary,
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
                {isVi ? 'Từ' : 'Word'}
              </button>
              {sentence && (
                <button
                  type="button"
                  onClick={() => speakText(sentence, speechSettings)}
                  style={{
                    backgroundColor: palette.bgInput,
                    borderColor: palette.borderInput,
                    color: palette.inkPrimary,
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  {isVi ? 'Câu' : 'Sentence'}
                </button>
              )}
              <button
                type="button"
                aria-label={isVi ? 'Đổi cụm khác' : 'Next chunk'}
                onClick={() => setOffset((v) => v + 1)}
                style={{
                  backgroundColor: palette.bgInput,
                  borderColor: palette.borderInput,
                  color: palette.inkPrimary,
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 ml-auto">
            {activeChunk && (
              <button
                type="button"
                onClick={() => onPracticeChunk(activeChunk.id)}
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium cursor-pointer"
              >
                <PenLine className="h-3.5 w-3.5" />
                {isVi ? 'Luyện' : 'Practice'}
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenFullApp}
          style={{ color: palette.inkMuted }}
          className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs font-medium hover:opacity-80 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {isVi ? 'Mở đầy đủ maro.pech' : 'Open full maro.pech'}
        </button>
      </div>
    </div>
  );
};
