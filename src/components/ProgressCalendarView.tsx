import React, { useMemo, useState } from 'react';
import { ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import { AppLanguage, ChunkItem, ProgressPeriod, SrsRating } from '../types/vocab';

interface ProgressCalendarViewProps {
  chunks: ChunkItem[];
  language: AppLanguage;
  palette: ThemePalette;
}

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

export const ProgressCalendarView: React.FC<ProgressCalendarViewProps> = ({
  chunks,
  language,
  palette,
}) => {
  const t = TRANSLATIONS[language];
  const [period, setPeriod] = useState<ProgressPeriod>('week');
  const [selectedDate, setSelectedDate] = useState<string | null>('2026-12-17');

  const calendarCells = useMemo(() => {
    const cells: Array<{ day: number | null; dateKey: string | null }> = [
      { day: null, dateKey: null },
    ];
    for (let d = 1; d <= 31; d++) {
      const key = `2026-12-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateKey: key });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateKey: null });
    }
    return cells;
  }, []);

  const chunksByDate = useMemo(() => {
    const map: Record<string, ChunkItem[]> = {};
    for (const item of chunks) {
      if (!map[item.dateKey]) map[item.dateKey] = [];
      map[item.dateKey].push(item);
    }
    return map;
  }, [chunks]);

  const chunkColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    chunks.forEach((c, idx) => {
      map[c.id] = palette.spineColors[idx % palette.spineColors.length];
    });
    return map;
  }, [chunks, palette.spineColors]);

  const chartData = useMemo(() => {
    const totalSaved = chunks.length;
    const totalPracticed = chunks.reduce((sum, c) => sum + c.practicedCount, 0);

    if (period === 'week') {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const keys = [
        '2026-12-14',
        '2026-12-15',
        '2026-12-16',
        '2026-12-17',
        '2026-12-18',
        '2026-12-19',
        '2026-12-20',
      ];
      return days.map((label, i) => ({
        label,
        count: (chunksByDate[keys[i]] ?? []).length,
      }));
    }
    if (period === 'month') {
      const weeks = [
        { label: 'W1', start: 1, end: 7 },
        { label: 'W2', start: 8, end: 14 },
        { label: 'W3', start: 15, end: 21 },
        { label: 'W4', start: 22, end: 31 },
      ];
      return weeks.map((w) => ({
        label: w.label,
        count: chunks.filter((c) => {
          const d = Number(c.dateKey.slice(8, 10));
          return c.dateKey.startsWith('2026-12') && d >= w.start && d <= w.end;
        }).length,
      }));
    }
    if (period === 'quarter') {
      return [
        { label: 'Oct', count: chunks.filter((c) => c.dateKey.startsWith('2026-10')).length },
        { label: 'Nov', count: chunks.filter((c) => c.dateKey.startsWith('2026-11')).length },
        { label: 'Dec', count: chunks.filter((c) => c.dateKey.startsWith('2026-12')).length },
      ];
    }
    return [
      { label: 'Q1', count: chunks.filter((c) => /2026-0[1-3]/.test(c.dateKey)).length },
      { label: 'Q2', count: chunks.filter((c) => /2026-0[4-6]/.test(c.dateKey)).length },
      { label: 'Q3', count: chunks.filter((c) => /2026-0[7-9]/.test(c.dateKey)).length },
      {
        label: 'Q4',
        count:
          totalSaved > 0
            ? chunks.filter((c) => /2026-1[0-2]/.test(c.dateKey)).length
            : totalPracticed,
      },
    ];
  }, [chunks, chunksByDate, period]);

  const maxBar = Math.max(...chartData.map((d) => d.count), 1);

  const summaryStats = useMemo(() => {
    const practiced = chunks.reduce((sum, c) => sum + c.practicedCount, 0);
    const synced = chunks.filter((c) => c.syncedToSheet || c.exportedToAnki).length;
    const activeDays = new Set(chunks.map((c) => c.dateKey)).size;

    const ratings: Record<SrsRating, number> = { again: 0, hard: 0, good: 0, easy: 0 };
    for (const c of chunks) {
      if (c.ratingHistory) {
        ratings.again += c.ratingHistory.again || 0;
        ratings.hard += c.ratingHistory.hard || 0;
        ratings.good += c.ratingHistory.good || 0;
        ratings.easy += c.ratingHistory.easy || 0;
      }
    }

    return { captured: chunks.length, practiced, synced, activeDays, ratings };
  }, [chunks]);

  const selectedDayItems = selectedDate ? chunksByDate[selectedDate] ?? [] : chunks;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            className="font-editorial text-2xl font-semibold"
            style={{ color: palette.canvasInkPrimary, textShadow: palette.canvasTextShadow }}
          >
            {t.progress.heading}
          </h1>
          <p
            className="mt-1 text-xs"
            style={{ color: palette.canvasInkMuted, textShadow: palette.canvasTextShadow }}
          >
            {t.progress.subheading}
          </p>
        </div>

        <div
          style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
          className="inline-flex rounded-xl border p-1 self-start backdrop-blur-md"
        >
          {(['week', 'month', 'quarter', 'year'] as ProgressPeriod[]).map((p) => {
            const active = period === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                style={{
                  backgroundColor: active ? palette.accent : 'transparent',
                  color: active ? palette.accentText : palette.inkMuted,
                }}
                className="min-h-[38px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.progress.periods[p]}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4-Column Tabular Summary Strip */}
      <div
        style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
        className="grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-y-0 sm:divide-x rounded-2xl border backdrop-blur-md"
      >
        <div className="p-4" style={{ borderColor: palette.border }}>
          <div className="text-xs" style={{ color: palette.inkMuted }}>{t.progress.stats.captured}</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summaryStats.captured}</div>
        </div>
        <div className="p-4" style={{ borderColor: palette.border }}>
          <div className="text-xs" style={{ color: palette.inkMuted }}>{t.progress.stats.practiced}</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summaryStats.practiced}</div>
        </div>
        <div className="p-4" style={{ borderColor: palette.border }}>
          <div className="text-xs" style={{ color: palette.inkMuted }}>{t.progress.stats.synced}</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summaryStats.synced}</div>
        </div>
        <div className="p-4" style={{ borderColor: palette.border }}>
          <div className="text-xs" style={{ color: palette.inkMuted }}>{t.progress.stats.activeDays}</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summaryStats.activeDays}</div>
        </div>
      </div>

      {/* 4-Level Anki Recall Breakdown Strip */}
      <div
        style={{ borderColor: palette.border, backgroundColor: palette.bgSurface }}
        className="rounded-2xl border px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 backdrop-blur-md"
      >
        <span className="text-xs font-semibold" style={{ color: palette.inkPrimary }}>
          {t.progress.ratingSummaryTitle}
        </span>
        <div className="flex flex-wrap items-center gap-5 font-mono text-xs tabular-nums">
          <span className={palette.isDark ? 'text-rose-400' : 'text-rose-700'}>
            Again: {summaryStats.ratings.again}
          </span>
          <span className={palette.isDark ? 'text-amber-400' : 'text-amber-700'}>
            Hard: {summaryStats.ratings.hard}
          </span>
          <span className={palette.isDark ? 'text-emerald-400' : 'text-emerald-700'}>
            Good: {summaryStats.ratings.good}
          </span>
          <span style={{ color: palette.accent }}>Easy: {summaryStats.ratings.easy}</span>
        </div>
      </div>

      {/* Equal-Height Split: Week/Period Block & Study Calendar Block */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div
          style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
          className="lg:col-span-5 h-full rounded-2xl border p-6 flex flex-col justify-between gap-5 backdrop-blur-md"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg font-semibold" style={{ color: palette.inkPrimary }}>
                {t.progress.periods[period]}
              </h2>
              <span className="font-mono text-xs tabular-nums" style={{ color: palette.inkMuted }}>
                {chartData.reduce((s, d) => s + d.count, 0)} {t.hero.chunksUnit}
              </span>
            </div>

            <div className="flex items-end justify-between gap-2 h-40 pt-2 border-b" style={{ borderColor: palette.border }}>
              {chartData.map((bar, barIdx) => {
                const pct = Math.round((bar.count / maxBar) * 100);
                const barColor =
                  bar.count > 0
                    ? palette.spineColors[barIdx % palette.spineColors.length]
                    : palette.bgSoft;
                return (
                  <div key={bar.label} className="flex-1 flex flex-col items-center justify-end h-full gap-1.5">
                    <span className="font-mono text-[11px] tabular-nums" style={{ color: palette.inkMuted }}>
                      {bar.count}
                    </span>
                    <div className="w-full max-w-[36px] flex items-end h-24">
                      <div
                        style={{
                          height: `${Math.max(pct, bar.count > 0 ? 16 : 6)}%`,
                          backgroundColor: barColor,
                        }}
                        className="w-full rounded-t-md transition-all"
                      />
                    </div>
                    <span className="pb-2 text-[11px] font-medium" style={{ color: palette.inkMuted }}>
                      {bar.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-start space-y-2 min-h-[140px]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold" style={{ color: palette.inkPrimary }}>
                {t.progress.dayItemsTitle} {selectedDate ?? ''}
              </span>
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="text-xs underline cursor-pointer"
                  style={{ color: palette.accent }}
                >
                  {t.progress.clearDay}
                </button>
              )}
            </div>
            {selectedDayItems.length === 0 ? (
              <div className="text-xs py-2" style={{ color: palette.inkMuted }}>
                {t.progress.noDayItems}
              </div>
            ) : (
              <div
                style={{ borderColor: palette.border }}
                className="divide-y max-h-[148px] overflow-y-auto pr-1"
              >
                {selectedDayItems.map((item) => (
                  <div key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold truncate">{item.chunk}</span>
                    <span className="shrink-0" style={{ color: palette.inkMuted }}>
                      {item.topic}
                      {item.lastRating ? ` · ${item.lastRating}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div
          style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
          className="lg:col-span-7 h-full rounded-2xl border p-6 flex flex-col justify-between backdrop-blur-md"
        >
          <div className="flex items-center justify-between pb-4">
            <h2 className="font-editorial text-lg font-semibold" style={{ color: palette.inkPrimary }}>
              {t.progress.calendarTitle}
            </h2>
            <span className="font-mono text-xs tabular-nums" style={{ color: palette.inkMuted }}>
              {chunks.length} {t.hero.chunksUnit}
            </span>
          </div>

          <div className="flex-1 flex flex-col justify-between">
            <div
              style={{ borderColor: palette.border, color: palette.inkMuted }}
              className="grid grid-cols-7 border-b pb-2 text-center text-[10px] font-medium tracking-wider"
            >
              {WEEKDAYS.map((wd) => (
                <div key={wd}>{wd}</div>
              ))}
            </div>

            <div
              style={{ borderColor: palette.border }}
              className="grid grid-cols-7 flex-1 divide-x divide-y border-b"
            >
              {calendarCells.map((cell, idx) => {
                const dayChunks = cell.dateKey ? chunksByDate[cell.dateKey] ?? [] : [];
                const isActive = cell.dateKey && selectedDate === cell.dateKey;
                const isToday = cell.dateKey === '2026-12-17';

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!cell.day}
                    onClick={() => {
                      if (cell.dateKey) {
                        setSelectedDate((prev) => (prev === cell.dateKey ? null : cell.dateKey));
                      }
                    }}
                    style={{
                      backgroundColor: isActive
                        ? palette.bgTintA
                        : !cell.day
                        ? palette.bgSoft
                        : palette.bgSurface,
                    }}
                    className={`min-h-[64px] p-1.5 text-left flex flex-col justify-between transition-colors ${
                      cell.day ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                    }`}
                  >
                    {cell.day && (
                      <>
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isToday ? 'font-bold underline' : dayChunks.length > 0 ? 'font-semibold' : ''
                          }`}
                          style={{
                            color: isToday
                              ? palette.accent
                              : dayChunks.length > 0
                              ? palette.inkPrimary
                              : palette.inkMuted,
                          }}
                        >
                          {String(cell.day).padStart(2, '0')}
                        </span>
                        <div className="space-y-0.5 w-full">
                          {dayChunks.slice(0, 3).map((c) => (
                            <div
                              key={c.id}
                              className="h-1.5 w-full rounded-full"
                              style={{ backgroundColor: chunkColorMap[c.id] ?? palette.accent }}
                              title={c.chunk}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
