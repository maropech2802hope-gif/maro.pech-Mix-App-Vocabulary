import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import {
  AppLanguage,
  ChunkItem,
  DailyActivityEntry,
  ProgressPeriod,
  SrsRating,
  VocabFolder,
} from '../types/vocab';

interface ProgressCalendarViewProps {
  chunks: ChunkItem[];
  folders: VocabFolder[];
  language: AppLanguage;
  palette: ThemePalette;
  dailyLoadGoal: number;
  dailyPracticeGoal: number;
  practiceLog: Record<string, DailyActivityEntry>;
  onAddStudyMinutes?: (minutes: number) => void;
}

interface DayMetrics {
  dateKey: string;
  loaded: number;
  practiced: number;
  loadPct: number;
  practicePct: number;
  loadMet: boolean;
  practiceMet: boolean;
  goalMet: boolean;
  kind: 'both' | 'load' | 'practice' | 'none';
}

const WEEKDAYS_EN = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const WEEKDAYS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MONTH_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_SHORT_VI = ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'];

function getLocalTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function formatMonthHeading(year: number, monthIndex: number, language: AppLanguage): string {
  const d = new Date(year, monthIndex, 1);
  return d.toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

function formatMinutesLabel(mins: number): string {
  if (mins <= 0) return '0 min';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatTimerClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ProgressCalendarView: React.FC<ProgressCalendarViewProps> = ({
  chunks,
  folders,
  language,
  palette,
  dailyLoadGoal,
  dailyPracticeGoal,
  practiceLog,
  onAddStudyMinutes,
}) => {
  const t = TRANSLATIONS[language];
  const todayKey = useMemo(() => getLocalTodayKey(), []);
  const todayDateObj = useMemo(() => new Date(), []);

  const [period, setPeriod] = useState<ProgressPeriod>('month');
  const [viewYear, setViewYear] = useState<number>(() => todayDateObj.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => todayDateObj.getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState<string | null>(() => todayKey);
  const [showAllDayItems, setShowAllDayItems] = useState(false);

  // Live focus study timer inside Streak Garden
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const loggedMinutesRef = useRef(0);

  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        const wholeMins = Math.floor(next / 60);
        if (wholeMins > loggedMinutesRef.current) {
          const delta = wholeMins - loggedMinutesRef.current;
          loggedMinutesRef.current = wholeMins;
          onAddStudyMinutes?.(delta);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isTimerRunning, onAddStudyMinutes]);

  const handleToggleTimer = () => {
    if (isTimerRunning) {
      // Save partial session minute if stopped after at least 30 seconds beyond last saved minute
      const leftoverSec = elapsedSec - loggedMinutesRef.current * 60;
      if (leftoverSec >= 30) {
        loggedMinutesRef.current += 1;
        onAddStudyMinutes?.(1);
      }
      setIsTimerRunning(false);
    } else {
      loggedMinutesRef.current = 0;
      setElapsedSec(0);
      setIsTimerRunning(true);
    }
  };

  const safeLoadGoal = Math.max(1, dailyLoadGoal || 5);
  const safePracticeGoal = Math.max(1, dailyPracticeGoal || 10);

  const chunksByDate = useMemo(() => {
    const map: Record<string, ChunkItem[]> = {};
    for (const item of chunks) {
      if (!item.dateKey) continue;
      if (!map[item.dateKey]) map[item.dateKey] = [];
      map[item.dateKey].push(item);
    }
    return map;
  }, [chunks]);

  // Combine per-day practiceLog with historical chunk practiced counts keyed by dateKey
  const metricsByDate = useMemo(() => {
    const dateSet = new Set<string>([
      ...Object.keys(chunksByDate),
      ...Object.keys(practiceLog),
    ]);
    const map: Record<string, DayMetrics> = {};

    for (const dateKey of dateSet) {
      const dayList = chunksByDate[dateKey] ?? [];
      const loaded = dayList.length;
      const fallbackPracticed = dayList.reduce((sum, c) => sum + (c.practicedCount || 0), 0);
      const loggedPracticed = practiceLog[dateKey]?.practiced ?? 0;
      const practiced = Math.max(loggedPracticed, fallbackPracticed);

      const loadPct = Math.round((loaded / safeLoadGoal) * 100);
      const practicePct = Math.round((practiced / safePracticeGoal) * 100);
      const loadMet = loaded >= safeLoadGoal;
      const practiceMet = practiced >= safePracticeGoal;
      const goalMet = loadMet || practiceMet;

      const kind: DayMetrics['kind'] =
        loaded > 0 && practiced > 0
          ? 'both'
          : loaded > 0
          ? 'load'
          : practiced > 0
          ? 'practice'
          : 'none';

      map[dateKey] = {
        dateKey,
        loaded,
        practiced,
        loadPct,
        practicePct,
        loadMet,
        practiceMet,
        goalMet,
        kind,
      };
    }

    return map;
  }, [chunksByDate, practiceLog, safeLoadGoal, safePracticeGoal]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, dateKey: null });
    }
    const ym = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, dateKey: `${ym}-${String(d).padStart(2, '0')}` });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateKey: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const viewedMonthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const isViewingCurrentMonth =
    viewYear === todayDateObj.getFullYear() && viewMonth === todayDateObj.getMonth();

  const summaryStats = useMemo(() => {
    const totalPracticedFromChunks = chunks.reduce((sum, c) => sum + c.practicedCount, 0);
    const totalPracticedFromLog = Object.values(practiceLog).reduce(
      (sum, entry) => sum + (entry.practiced || 0),
      0
    );
    const practiced = Math.max(totalPracticedFromChunks, totalPracticedFromLog);
    const synced = chunks.filter((c) => c.syncedToSheet || c.exportedToAnki).length;
    const mastered = chunks.filter(
      (c) => c.lastRating === 'good' || c.lastRating === 'easy'
    ).length;

    const allDayMetrics = Object.values(metricsByDate);
    const activeDays = allDayMetrics.filter((m) => m.loaded > 0 || m.practiced > 0).length;
    const goalDays = allDayMetrics.filter((m) => m.goalMet).length;

    // Streak calculation counting backwards from today (or yesterday if today not met yet)
    const goalSet = new Set(allDayMetrics.filter((m) => m.goalMet).map((m) => m.dateKey));
    let streak = 0;
    const cursor = new Date(
      todayDateObj.getFullYear(),
      todayDateObj.getMonth(),
      todayDateObj.getDate()
    );
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;

    if (!goalSet.has(fmt(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (goalSet.has(fmt(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const ratings: Record<SrsRating, number> = { again: 0, hard: 0, good: 0, easy: 0 };
    for (const c of chunks) {
      if (c.ratingHistory) {
        ratings.again += c.ratingHistory.again || 0;
        ratings.hard += c.ratingHistory.hard || 0;
        ratings.good += c.ratingHistory.good || 0;
        ratings.easy += c.ratingHistory.easy || 0;
      }
    }

    return {
      captured: chunks.length,
      practiced,
      synced,
      mastered,
      activeDays,
      goalDays,
      streak,
      ratings,
    };
  }, [chunks, practiceLog, metricsByDate, todayDateObj]);

  // Viewed-month stats & Learning Health metrics
  const monthHealth = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    let monthLoaded = 0;
    let monthPracticed = 0;
    let monthActiveDays = 0;
    let monthGoalDays = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${viewedMonthPrefix}-${String(d).padStart(2, '0')}`;
      const m = metricsByDate[key];
      if (!m) continue;
      monthLoaded += m.loaded;
      monthPracticed += m.practiced;
      if (m.loaded > 0 || m.practiced > 0) monthActiveDays += 1;
      if (m.goalMet) monthGoalDays += 1;
    }

    const loadPacePct =
      monthActiveDays > 0
        ? Math.min(100, Math.round((monthGoalDays / monthActiveDays) * 100))
        : 0;

    const practicedChunks = chunks.filter((c) => c.practicedCount > 0);
    const vocabMemoryPct =
      practicedChunks.length > 0
        ? Math.round((summaryStats.mastered / practicedChunks.length) * 100)
        : 0;

    const practiceCoveragePct =
      chunks.length > 0 ? Math.round((practicedChunks.length / chunks.length) * 100) : 0;

    const overallHealthPct = Math.round(
      loadPacePct * 0.4 + vocabMemoryPct * 0.35 + practiceCoveragePct * 0.25
    );

    return {
      monthLoaded,
      monthPracticed,
      monthActiveDays,
      monthGoalDays,
      loadPacePct,
      vocabMemoryPct,
      practiceCoveragePct,
      overallHealthPct,
    };
  }, [viewYear, viewMonth, viewedMonthPrefix, metricsByDate, chunks, summaryStats.mastered]);

  // Study Time stats (real tracked minutes from timer + active day averages)
  const studyTimeStats = useMemo(() => {
    const inspectKey = selectedDate ?? todayKey;
    const inspectMetrics = metricsByDate[inspectKey];
    const inspectMinutes = practiceLog[inspectKey]?.studyMinutes ?? 0;

    let monthMinutes = 0;
    let totalMinutes = 0;
    let daysWithMinutes = 0;
    for (const [k, entry] of Object.entries(practiceLog)) {
      const m = entry.studyMinutes ?? 0;
      totalMinutes += m;
      if (m > 0) daysWithMinutes += 1;
      if (k.startsWith(viewedMonthPrefix)) monthMinutes += m;
    }

    const avgMinutes = daysWithMinutes > 0 ? Math.round(totalMinutes / daysWithMinutes) : 0;
    return {
      inspectKey,
      inspectMinutes,
      inspectLoaded: inspectMetrics?.loaded ?? 0,
      inspectPracticed: inspectMetrics?.practiced ?? 0,
      monthMinutes,
      totalMinutes,
      avgMinutes,
    };
  }, [selectedDate, todayKey, metricsByDate, practiceLog, viewedMonthPrefix]);

  // Activity Trend (Line Chart) points for the selected Period (scoped around viewedMonth/viewYear)
  const trendSeries = useMemo(() => {
    if (period === 'week') {
      // 7 days ending on selectedDate (if valid) or todayKey
      const anchorStr = selectedDate ?? todayKey;
      const [ay, am, ad] = anchorStr.split('-').map(Number);
      const anchor = new Date(ay || viewYear, (am || viewMonth + 1) - 1, ad || 1);
      const dow = (anchor.getDay() + 6) % 7;
      const monday = new Date(anchor);
      monday.setDate(anchor.getDate() - dow);

      const pts: Array<{ label: string; dateKey: string; loadPct: number; practicePct: number; loaded: number; practiced: number }> = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        const m = metricsByDate[key];
        pts.push({
          label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
          dateKey: key,
          loadPct: m?.loadPct ?? 0,
          practicePct: m?.practicePct ?? 0,
          loaded: m?.loaded ?? 0,
          practiced: m?.practiced ?? 0,
        });
      }
      return pts;
    }

    if (period === 'month') {
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
      const pts: Array<{ label: string; dateKey: string; loadPct: number; practicePct: number; loaded: number; practiced: number }> = [];
      for (let d = 1; d <= daysInMonth; d++) {
        const key = `${viewedMonthPrefix}-${String(d).padStart(2, '0')}`;
        const m = metricsByDate[key];
        pts.push({
          label: String(d).padStart(2, '0'),
          dateKey: key,
          loadPct: m?.loadPct ?? 0,
          practicePct: m?.practicePct ?? 0,
          loaded: m?.loaded ?? 0,
          practiced: m?.practiced ?? 0,
        });
      }
      return pts;
    }

    if (period === 'quarter') {
      const qStartMonth = Math.floor(viewMonth / 3) * 3;
      const pts: Array<{ label: string; dateKey: string; loadPct: number; practicePct: number; loaded: number; practiced: number }> = [];
      for (let mOffset = 0; mOffset < 3; mOffset++) {
        const mIdx = qStartMonth + mOffset;
        const ym = `${viewYear}-${String(mIdx + 1).padStart(2, '0')}`;
        const daysInM = new Date(viewYear, mIdx + 1, 0).getDate();
        let loaded = 0;
        let practiced = 0;
        for (let d = 1; d <= daysInM; d++) {
          const m = metricsByDate[`${ym}-${String(d).padStart(2, '0')}`];
          if (m) {
            loaded += m.loaded;
            practiced += m.practiced;
          }
        }
        pts.push({
          label: (language === 'vi' ? MONTH_SHORT_VI : MONTH_SHORT_EN)[mIdx],
          dateKey: `${ym}-01`,
          loadPct: Math.round((loaded / (safeLoadGoal * daysInM)) * 100),
          practicePct: Math.round((practiced / (safePracticeGoal * daysInM)) * 100),
          loaded,
          practiced,
        });
      }
      return pts;
    }

    // Year (12 months of viewYear)
    const pts: Array<{ label: string; dateKey: string; loadPct: number; practicePct: number; loaded: number; practiced: number }> = [];
    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const ym = `${viewYear}-${String(mIdx + 1).padStart(2, '0')}`;
      const daysInM = new Date(viewYear, mIdx + 1, 0).getDate();
      let loaded = 0;
      let practiced = 0;
      for (let d = 1; d <= daysInM; d++) {
        const m = metricsByDate[`${ym}-${String(d).padStart(2, '0')}`];
        if (m) {
          loaded += m.loaded;
          practiced += m.practiced;
        }
      }
      pts.push({
        label: (language === 'vi' ? MONTH_SHORT_VI : MONTH_SHORT_EN)[mIdx],
        dateKey: `${ym}-01`,
        loadPct: Math.round((loaded / (safeLoadGoal * daysInM)) * 100),
        practicePct: Math.round((practiced / (safePracticeGoal * daysInM)) * 100),
        loaded,
        practiced,
      });
    }
    return pts;
  }, [
    period,
    selectedDate,
    todayKey,
    viewYear,
    viewMonth,
    viewedMonthPrefix,
    metricsByDate,
    language,
    safeLoadGoal,
    safePracticeGoal,
  ]);

  // 12-Month Shelf Data for viewYear (inspired by Monthly Reading Shelf screenshot)
  const monthlyShelfData = useMemo(() => {
    const months = Array.from({ length: 12 }, (_, mIdx) => {
      const ym = `${viewYear}-${String(mIdx + 1).padStart(2, '0')}`;
      const daysInM = new Date(viewYear, mIdx + 1, 0).getDate();
      let loaded = 0;
      let practiced = 0;
      for (let d = 1; d <= daysInM; d++) {
        const m = metricsByDate[`${ym}-${String(d).padStart(2, '0')}`];
        if (m) {
          loaded += m.loaded;
          practiced += m.practiced;
        }
      }
      return {
        monthIndex: mIdx,
        label: (language === 'vi' ? MONTH_SHORT_VI : MONTH_SHORT_EN)[mIdx],
        loaded,
        practiced,
        totalScore: loaded + practiced,
      };
    });
    const maxScore = Math.max(...months.map((m) => m.totalScore), 1);
    return { months, maxScore };
  }, [viewYear, metricsByDate, language]);

  // Top Folders / Books ranking (inspired by Books of the Year screenshot)
  const topFolders = useMemo(() => {
    const folderStats = folders.map((f) => {
      const items = chunks.filter((c) => c.folderId === f.id);
      const practiced = items.reduce((sum, c) => sum + c.practicedCount, 0);
      const mastered = items.filter(
        (c) => c.lastRating === 'good' || c.lastRating === 'easy'
      ).length;
      const stage1 = items.filter((c) => c.pass === 'pass1').length;
      const stage2 = items.length - stage1;
      return {
        id: f.id,
        name: f.name,
        tag: f.tag,
        loaded: items.length,
        practiced,
        mastered,
        stage1,
        stage2,
        score: items.length + practiced * 2 + mastered * 2,
      };
    });
    return folderStats
      .filter((f) => f.loaded > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [folders, chunks]);

  const selectedDayItems = selectedDate ? chunksByDate[selectedDate] ?? [] : chunks;
  const selectedDayMetrics = selectedDate ? metricsByDate[selectedDate] : undefined;
  const visibleDayItems = showAllDayItems ? selectedDayItems : selectedDayItems.slice(0, 8);

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: palette.bgSurface,
    borderColor: palette.border,
    color: palette.inkPrimary,
  };

  // Colors for objective calendar states & dual series
  const loadColor = palette.spineColors[0] || palette.accent;
  const practiceColor = palette.spineColors[2] || '#B45309';
  const bothColor = palette.spineColors[1] || palette.accent;

  const weekdays = language === 'vi' ? WEEKDAYS_VI : WEEKDAYS_EN;

  // SVG Activity Trend calculations
  const trendMaxPct = Math.max(
    120,
    ...trendSeries.map((p) => Math.max(p.loadPct, p.practicePct))
  );
  // Round ceiling cleanly to next 50% step
  const trendScaleMax = Math.min(600, Math.ceil(trendMaxPct / 50) * 50);
  const svgW = 680;
  const svgH = 220;
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const getPointXY = (idx: number, pctVal: number) => {
    const x =
      trendSeries.length <= 1
        ? padL + plotW / 2
        : padL + (idx / (trendSeries.length - 1)) * plotW;
    const clamped = Math.min(trendScaleMax, Math.max(0, pctVal));
    const y = padT + plotH - (clamped / trendScaleMax) * plotH;
    return { x, y };
  };

  const loadPolyline = trendSeries
    .map((p, i) => {
      const { x, y } = getPointXY(i, p.loadPct);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const practicePolyline = trendSeries
    .map((p, i) => {
      const { x, y } = getPointXY(i, p.practicePct);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const goalLineY = padT + plotH - (Math.min(trendScaleMax, 100) / trendScaleMax) * plotH;

  // SVG Donut math for Learning Health
  const donutRadius = 52;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutOffset =
    donutCircumference - (monthHealth.overallHealthPct / 100) * donutCircumference;

  return (
    <div className="space-y-6">
      {/* Header + Period Filter */}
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
          style={surfaceStyle}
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

      {/* 6-Column Tabular KPI Strip (inspired by Dashboard Overview Strip) */}
      <div
        style={surfaceStyle}
        className="grid grid-cols-2 divide-y sm:grid-cols-3 lg:grid-cols-6 sm:divide-y-0 sm:divide-x rounded-2xl border backdrop-blur-md"
      >
        <div className="p-4" style={{ borderColor: palette.border }}>
          <div className="text-[11px]" style={{ color: palette.inkMuted }}>{t.progress.stats.captured}</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summaryStats.captured}</div>
        </div>
        <div className="p-4" style={{ borderColor: palette.border }}>
          <div className="text-[11px]" style={{ color: palette.inkMuted }}>{t.progress.stats.practiced}</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summaryStats.practiced}</div>
        </div>
        <div className="p-4" style={{ borderColor: palette.border }}>
          <div className="text-[11px]" style={{ color: palette.inkMuted }}>{t.progress.stats.goalDays}</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summaryStats.goalDays}</div>
        </div>
        <div className="p-4" style={{ borderColor: palette.border }}>
          <div className="text-[11px]" style={{ color: palette.inkMuted }}>{t.progress.stats.streak}</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
            {summaryStats.streak}d
          </div>
        </div>
        <div className="p-4" style={{ borderColor: palette.border }}>
          <div className="text-[11px]" style={{ color: palette.inkMuted }}>{t.progress.stats.mastered}</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summaryStats.mastered}</div>
        </div>
        <div className="p-4" style={{ borderColor: palette.border }}>
          <div className="text-[11px]" style={{ color: palette.inkMuted }}>{t.progress.stats.synced}</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summaryStats.synced}</div>
        </div>
      </div>

      {/* 4-Level Anki Recall Breakdown + Active Goal Rules */}
      <div
        style={surfaceStyle}
        className="rounded-2xl border px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 backdrop-blur-md"
      >
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold" style={{ color: palette.inkPrimary }}>
            {t.progress.ratingSummaryTitle}
          </span>
          <span className="opacity-40" aria-hidden="true">·</span>
          <span className="font-mono text-[11px] tabular-nums" style={{ color: palette.inkMuted }}>
            {language === 'vi'
              ? `Mục tiêu ngày: ${safeLoadGoal} nạp hoặc ${safePracticeGoal} ôn`
              : `Daily target: ${safeLoadGoal} load or ${safePracticeGoal} practice`}
          </span>
        </div>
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

      {/* Row 2: Multi-Month Objective Calendar (8 cols) + Learning Health Donut (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Multi-Month Study Calendar */}
        <div
          style={surfaceStyle}
          className="lg:col-span-8 rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-4 backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-lg font-semibold" style={{ color: palette.inkPrimary }}>
                {t.progress.calendarTitle}
              </h2>
              <p className="text-[11px]" style={{ color: palette.inkMuted }}>
                {t.progress.calendarSubtitle}
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {!isViewingCurrentMonth && (
                <button
                  type="button"
                  onClick={() => {
                    setViewYear(todayDateObj.getFullYear());
                    setViewMonth(todayDateObj.getMonth());
                    setSelectedDate(todayKey);
                    setShowAllDayItems(false);
                  }}
                  style={{ borderColor: palette.border, color: palette.accent }}
                  className="min-h-[34px] rounded-lg border px-2.5 text-[11px] font-medium hover:opacity-80 whitespace-nowrap cursor-pointer"
                >
                  {t.progress.todayBtn}
                </button>
              )}
              <div
                style={{ backgroundColor: palette.bgCanvas, borderColor: palette.border }}
                className="inline-flex items-center rounded-xl border p-0.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    const next = shiftMonth(viewYear, viewMonth, -1);
                    setViewYear(next.year);
                    setViewMonth(next.month);
                  }}
                  aria-label="Previous month"
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:opacity-75 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2.5 text-xs font-semibold capitalize whitespace-nowrap tabular-nums">
                  {formatMonthHeading(viewYear, viewMonth, language)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = shiftMonth(viewYear, viewMonth, 1);
                    setViewYear(next.year);
                    setViewMonth(next.month);
                  }}
                  aria-label="Next month"
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:opacity-75 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Calendar Grid */}
          <div className="space-y-3">
            <div
              style={{ borderColor: palette.border, color: palette.inkMuted }}
              className="grid grid-cols-7 border-b pb-2 text-center text-[10px] font-medium tracking-wider"
            >
              {weekdays.map((wd) => (
                <div key={wd}>{wd}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {calendarCells.map((cell, idx) => {
                const m = cell.dateKey ? metricsByDate[cell.dateKey] : undefined;
                const isActive = Boolean(cell.dateKey && selectedDate === cell.dateKey);
                const isToday = cell.dateKey === todayKey;

                let cellBg = !cell.day ? 'transparent' : palette.bgCanvas;
                if (m?.kind === 'both') cellBg = palette.bgTintC;
                else if (m?.kind === 'load') cellBg = palette.bgTintA;
                else if (m?.kind === 'practice') cellBg = palette.bgTintB;

                const loadBarW = m ? Math.min(100, m.loadPct) : 0;
                const pracBarW = m ? Math.min(100, m.practicePct) : 0;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!cell.day}
                    onClick={() => {
                      if (cell.dateKey) {
                        setShowAllDayItems(false);
                        setSelectedDate((prev) => (prev === cell.dateKey ? null : cell.dateKey));
                      }
                    }}
                    style={{
                      backgroundColor: cellBg,
                      borderColor: isActive
                        ? palette.inkPrimary
                        : isToday
                        ? palette.accent
                        : cell.day
                        ? palette.border
                        : 'transparent',
                    }}
                    className={`min-h-[54px] sm:min-h-[78px] rounded-lg sm:rounded-xl border p-1 sm:p-2 text-left flex flex-col justify-between transition-all ${
                      cell.day ? 'cursor-pointer hover:opacity-90' : 'cursor-default opacity-35'
                    } ${isActive ? 'ring-1 ring-offset-1' : ''}`}
                  >
                    {cell.day && (
                      <>
                        <div className="flex items-center justify-between gap-0.5 w-full">
                          <span
                            className={`font-mono text-[10px] sm:text-[11px] leading-none tabular-nums ${
                              isToday
                                ? 'font-bold underline underline-offset-2'
                                : m && (m.loaded > 0 || m.practiced > 0)
                                ? 'font-semibold'
                                : ''
                            }`}
                            style={{
                              color: isToday
                                ? palette.accent
                                : m && (m.loaded > 0 || m.practiced > 0)
                                ? palette.inkPrimary
                                : palette.inkMuted,
                            }}
                          >
                            {String(cell.day).padStart(2, '0')}
                          </span>
                          {m?.goalMet && (
                            <span
                              title={t.progress.goalMetBadge}
                              style={{ color: palette.accent }}
                              className="inline-flex items-center shrink-0"
                            >
                              <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                            </span>
                          )}
                        </div>

                        {/* Objective counts + 2-criteria progress bars */}
                        <div className="space-y-1 w-full">
                          {m && (m.loaded > 0 || m.practiced > 0) ? (
                            <>
                              {/* Compact untruncated numbers on mobile */}
                              <div
                                className="sm:hidden text-[9px] leading-none font-mono font-medium tabular-nums flex items-center gap-0.5"
                                style={{ color: palette.inkMuted }}
                              >
                                {m.loaded > 0 && (
                                  <span style={{ color: loadColor }}>{m.loaded}</span>
                                )}
                                {m.loaded > 0 && m.practiced > 0 && <span className="opacity-50">·</span>}
                                {m.practiced > 0 && (
                                  <span style={{ color: practiceColor }}>{m.practiced}</span>
                                )}
                              </div>
                              {/* Full labels on tablet/desktop */}
                              <div
                                className="hidden sm:block text-[10px] leading-tight font-mono tabular-nums truncate"
                                style={{ color: palette.inkMuted }}
                              >
                                {m.loaded > 0 && (
                                  <span style={{ color: palette.inkPrimary }}>
                                    {m.loaded} {t.progress.loadedUnit}
                                  </span>
                                )}
                                {m.loaded > 0 && m.practiced > 0 && <span> · </span>}
                                {m.practiced > 0 && (
                                  <span>
                                    {m.practiced} {t.progress.practicedUnit}
                                  </span>
                                )}
                              </div>
                            </>
                          ) : (
                            <div className="h-2 sm:h-3" />
                          )}

                          {/* Two deterministic bars: Top = Load vs Goal, Bottom = Practice vs Goal */}
                          <div className="space-y-0.5 w-full">
                            <div
                              className="h-1 w-full rounded-full overflow-hidden"
                              style={{ backgroundColor: palette.bgSoft }}
                            >
                              {loadBarW > 0 && (
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${loadBarW}%`, backgroundColor: loadColor }}
                                />
                              )}
                            </div>
                            <div
                              className="h-1 w-full rounded-full overflow-hidden"
                              style={{ backgroundColor: palette.bgSoft }}
                            >
                              {pracBarW > 0 && (
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${pracBarW}%`, backgroundColor: practiceColor }}
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Compact 2-Row Rule Legend */}
            <div
              className="flex flex-col gap-1.5 pt-2.5 border-t text-[10px] sm:text-[11px] sm:flex-row sm:items-center sm:justify-between"
              style={{ borderColor: palette.border, color: palette.inkMuted }}
            >
              <div className="flex items-center justify-between gap-2 sm:justify-start sm:flex-wrap sm:gap-4">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm border"
                    style={{ backgroundColor: palette.bgTintA, borderColor: palette.border }}
                  />
                  <span className="sm:hidden">{language === 'vi' ? 'Nạp mới' : 'Load'}</span>
                  <span className="hidden sm:inline">{t.progress.legendLoad}</span>
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm border"
                    style={{ backgroundColor: palette.bgTintB, borderColor: palette.border }}
                  />
                  <span className="sm:hidden">{language === 'vi' ? 'Ôn tập' : 'Practice'}</span>
                  <span className="hidden sm:inline">{t.progress.legendPractice}</span>
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm border"
                    style={{ backgroundColor: palette.bgTintC, borderColor: palette.border }}
                  />
                  <span className="sm:hidden">{language === 'vi' ? 'Cả hai' : 'Both'}</span>
                  <span className="hidden sm:inline">{t.progress.legendBoth}</span>
                </span>
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
                  <Check className="h-3 w-3 shrink-0" style={{ color: palette.accent }} />
                  <span className="sm:hidden">{language === 'vi' ? 'Đạt MT' : 'Goal'}</span>
                  <span className="hidden sm:inline">{t.progress.legendGoalMet}</span>
                </span>
              </div>
              <span className="font-mono text-[10px] sm:text-[11px] tabular-nums whitespace-nowrap">
                {monthHealth.monthLoaded} {t.progress.loadedUnit} · {monthHealth.monthPracticed}{' '}
                {t.progress.practicedUnit} · {monthHealth.monthGoalDays} {t.progress.stats.goalDays.toLowerCase()}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Learning Health + Study Time + Streak Garden (matches calendar height) */}
        <div className="lg:col-span-4 flex flex-col gap-4 justify-between">
          {/* 1. Learning Health (compact donut + bars) */}
          <div
            style={surfaceStyle}
            className="rounded-2xl border p-4 sm:p-5 space-y-3 backdrop-blur-md"
          >
            <div>
              <h2 className="font-editorial text-base font-semibold" style={{ color: palette.inkPrimary }}>
                {t.progress.healthTitle}
              </h2>
              <p className="text-[11px]" style={{ color: palette.inkMuted }}>
                {t.progress.healthSubtitle}
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="relative h-24 w-24 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
                  <circle
                    cx="64"
                    cy="64"
                    r={donutRadius}
                    fill="none"
                    stroke={palette.bgSoft}
                    strokeWidth="14"
                  />
                  <circle
                    cx="64"
                    cy="64"
                    r={donutRadius}
                    fill="none"
                    stroke={palette.accent}
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeDasharray={donutCircumference}
                    strokeDashoffset={donutOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="font-mono text-xl font-semibold tabular-nums">
                    {monthHealth.overallHealthPct}%
                  </span>
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-2 text-[11px]">
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate" style={{ color: palette.inkMuted }}>
                      {t.progress.healthLoadPace}
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      {monthHealth.loadPacePct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: palette.bgSoft }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${monthHealth.loadPacePct}%`, backgroundColor: loadColor }}
                    />
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate" style={{ color: palette.inkMuted }}>
                      {t.progress.healthVocabMemory}
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      {monthHealth.vocabMemoryPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: palette.bgSoft }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${monthHealth.vocabMemoryPct}%`, backgroundColor: bothColor }}
                    />
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate" style={{ color: palette.inkMuted }}>
                      {t.progress.healthPracticeCoverage}
                    </span>
                    <span className="font-mono font-semibold tabular-nums shrink-0">
                      {monthHealth.practiceCoveragePct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: palette.bgSoft }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${monthHealth.practiceCoveragePct}%`, backgroundColor: practiceColor }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div
              className="pt-2 border-t flex items-center justify-between text-[11px]"
              style={{ borderColor: palette.border, color: palette.inkMuted }}
            >
              <span className="capitalize">{formatMonthHeading(viewYear, viewMonth, language)}</span>
              <span className="font-mono font-semibold tabular-nums" style={{ color: palette.inkPrimary }}>
                {monthHealth.monthActiveDays} {t.progress.stats.activeDays.toLowerCase()}
              </span>
            </div>
          </div>

          {/* 2. Study Time (Selected Day + Monthly/Total Metrics) */}
          <div
            style={surfaceStyle}
            className="rounded-2xl border p-4 sm:p-5 space-y-3 backdrop-blur-md"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-editorial text-base font-semibold" style={{ color: palette.inkPrimary }}>
                  {language === 'vi' ? 'Thời gian học' : 'Study Time'}
                </h2>
                <p className="text-[11px]" style={{ color: palette.inkMuted }}>
                  {language === 'vi'
                    ? 'Chạm một ngày trên lịch để xem chi tiết.'
                    : 'Tap any calendar day to inspect that day.'}
                </p>
              </div>
              <span
                className="font-mono text-[10px] font-medium tabular-nums shrink-0 pt-0.5"
                style={{ color: palette.inkMuted }}
              >
                {studyTimeStats.inspectKey}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div style={{ backgroundColor: palette.bgTintA }} className="rounded-xl p-2.5">
                <div className="text-[10px]" style={{ color: palette.inkMuted }}>
                  {language === 'vi' ? 'Thời gian' : 'Study time'}
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums">
                  {formatMinutesLabel(studyTimeStats.inspectMinutes)}
                </div>
              </div>
              <div style={{ backgroundColor: palette.bgCanvas }} className="rounded-xl p-2.5">
                <div className="text-[10px]" style={{ color: palette.inkMuted }}>
                  {language === 'vi' ? 'Đã nạp' : 'Loaded'}
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums">
                  {studyTimeStats.inspectLoaded} {t.hero.chunksUnit}
                </div>
              </div>
              <div style={{ backgroundColor: palette.bgCanvas }} className="rounded-xl p-2.5">
                <div className="text-[10px]" style={{ color: palette.inkMuted }}>
                  {language === 'vi' ? 'Ôn tập' : 'Practice'}
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums">
                  {studyTimeStats.inspectPracticed} {language === 'vi' ? 'lượt' : 'recalls'}
                </div>
              </div>
              <div style={{ backgroundColor: palette.bgCanvas }} className="rounded-xl p-2.5">
                <div className="text-[10px]" style={{ color: palette.inkMuted }}>
                  {language === 'vi' ? 'Tháng này' : 'This month'}
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums">
                  {formatMinutesLabel(studyTimeStats.monthMinutes)}
                </div>
              </div>
              <div style={{ backgroundColor: palette.bgCanvas }} className="rounded-xl p-2.5">
                <div className="text-[10px]" style={{ color: palette.inkMuted }}>
                  {language === 'vi' ? 'TB / ngày học' : 'Avg / active day'}
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums">
                  {formatMinutesLabel(studyTimeStats.avgMinutes)}
                </div>
              </div>
              <div style={{ backgroundColor: palette.bgCanvas }} className="rounded-xl p-2.5">
                <div className="text-[10px]" style={{ color: palette.inkMuted }}>
                  {language === 'vi' ? 'Tổng đã lưu' : 'Tracked total'}
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums">
                  {formatMinutesLabel(studyTimeStats.totalMinutes)}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Streak Garden (Blooming flowers per 5 Goal Days + Working Study Timer) */}
          {(() => {
            const flowersEarned = Math.min(6, Math.floor(monthHealth.monthGoalDays / 5));
            const progressTowardNext = monthHealth.monthGoalDays % 5;
            const daysToNext = monthHealth.monthGoalDays >= 30 ? 0 : 5 - progressTowardNext;
            const bloomColors = [
              palette.accent,
              palette.spineColors[2] || '#B45309',
              palette.spineColors[1] || '#6B705C',
              palette.accent,
              palette.spineColors[3] || '#8C5E58',
              palette.spineColors[0] || palette.accent,
            ];

            return (
              <div
                style={surfaceStyle}
                className="rounded-2xl border p-4 sm:p-5 space-y-3 backdrop-blur-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-editorial text-base font-semibold" style={{ color: palette.inkPrimary }}>
                      Streak Garden
                    </h2>
                    <p className="text-[11px] leading-snug" style={{ color: palette.inkMuted }}>
                      {language === 'vi'
                        ? `Mỗi 5 ngày đạt mục tiêu nở 1 hoa · còn ${daysToNext} ngày tới hoa kế.`
                        : `1 bloom per 5 Goal Days · ${daysToNext} days to next bloom.`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleTimer}
                    style={{
                      backgroundColor: isTimerRunning ? palette.accent : palette.bgInput,
                      color: isTimerRunning ? palette.accentText : palette.inkPrimary,
                      borderColor: isTimerRunning ? palette.accent : palette.borderInput,
                    }}
                    className="min-h-[30px] inline-flex items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
                  >
                    {isTimerRunning ? (
                      <>
                        <Pause className="h-3 w-3" />
                        <span>{formatTimerClock(elapsedSec)}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        <span>{language === 'vi' ? 'Bắt đầu' : 'Start'}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* 6 Botanical Bloom Slots */}
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  {Array.from({ length: 6 }, (_, i) => {
                    const unlocked = i < flowersEarned;
                    const color = bloomColors[i % bloomColors.length];
                    return (
                      <div
                        key={i}
                        style={{
                          backgroundColor: unlocked ? palette.bgTintA : palette.bgCanvas,
                          borderColor: unlocked ? color : palette.border,
                        }}
                        className="flex h-10 w-10 items-center justify-center rounded-full border transition-all"
                        title={
                          unlocked
                            ? `${language === 'vi' ? 'Hoa' : 'Bloom'} ${i + 1}`
                            : `${(i + 1) * 5} ${t.progress.stats.goalDays.toLowerCase()}`
                        }
                      >
                        {unlocked ? (
                          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                            {[0, 72, 144, 216, 288].map((deg) => (
                              <ellipse
                                key={deg}
                                cx="12"
                                cy="7.2"
                                rx="3"
                                ry="4.4"
                                fill={color}
                                opacity="0.88"
                                transform={`rotate(${deg} 12 12)`}
                              />
                            ))}
                            <circle cx="12" cy="12" r="2.6" fill={palette.bgSurface} />
                          </svg>
                        ) : (
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: palette.inkMuted, opacity: 0.45 }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div
                  className="pt-2 border-t flex items-center justify-between gap-2 text-[10px]"
                  style={{ borderColor: palette.border, color: palette.inkMuted }}
                >
                  <div className="flex items-center gap-1.5">
                    <span>{language === 'vi' ? 'Tiến độ hoa kế:' : 'Next bloom:'}</span>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 5 }, (_, idx) => (
                        <span
                          key={idx}
                          className="h-2 w-2 rounded-full"
                          style={{
                            backgroundColor:
                              idx < progressTowardNext ? palette.accent : palette.bgSoft,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums shrink-0" style={{ color: palette.inkPrimary }}>
                    {monthHealth.monthGoalDays} {t.progress.stats.goalDays.toLowerCase()} ·{' '}
                    {safeLoadGoal}/{safePracticeGoal}
                  </span>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Row 3: Activity Trend Dual-Line Chart (8 cols) + Monthly Reading Shelf (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Activity Trend Line Chart with 100% Daily Target Line */}
        <div
          style={surfaceStyle}
          className="lg:col-span-7 rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-4 backdrop-blur-md"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-editorial text-lg font-semibold" style={{ color: palette.inkPrimary }}>
                {t.progress.trendTitle}
              </h2>
              <p className="text-[11px]" style={{ color: palette.inkMuted }}>
                {t.progress.trendSubtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: loadColor }} />
                <span>{t.progress.legendLoad} ({safeLoadGoal}/d)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: practiceColor }} />
                <span>{t.progress.legendPractice} ({safePracticeGoal}/d)</span>
              </span>
            </div>
          </div>

          <div className="w-full">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto overflow-visible">
              {/* Horizontal Grid Lines */}
              {[0, 50, 100, trendScaleMax].map((val) => {
                const y = padT + plotH - (val / trendScaleMax) * plotH;
                const isGoal = val === 100;
                return (
                  <g key={val}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke={isGoal ? practiceColor : palette.border}
                      strokeWidth={isGoal ? 1.5 : 1}
                      strokeDasharray={isGoal ? '5 4' : undefined}
                      opacity={isGoal ? 0.85 : 0.6}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="10"
                      fill={palette.inkMuted}
                      className="font-mono"
                    >
                      {val}%
                    </text>
                  </g>
                );
              })}

              {/* 100% Goal Label */}
              <text
                x={svgW - padR}
                y={goalLineY - 5}
                textAnchor="end"
                fontSize="9.5"
                fill={practiceColor}
                className="font-mono font-semibold"
              >
                {t.progress.trendGoalLine}
              </text>

              {/* Load Line */}
              <polyline
                fill="none"
                stroke={loadColor}
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={loadPolyline}
              />

              {/* Practice Line */}
              <polyline
                fill="none"
                stroke={practiceColor}
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={practicePolyline}
              />

              {/* Interactive Data Points + X Labels */}
              {trendSeries.map((pt, i) => {
                const loadPt = getPointXY(i, pt.loadPct);
                const pracPt = getPointXY(i, pt.practicePct);
                const showLabel =
                  trendSeries.length <= 12 ||
                  i === 0 ||
                  i === trendSeries.length - 1 ||
                  i % 5 === 0;
                const isSelectedPt = selectedDate === pt.dateKey;

                return (
                  <g
                    key={pt.dateKey + i}
                    className="cursor-pointer"
                    onClick={() => {
                      setShowAllDayItems(false);
                      setSelectedDate(pt.dateKey);
                    }}
                  >
                    <circle
                      cx={loadPt.x}
                      cy={loadPt.y}
                      r={isSelectedPt || pt.loaded > 0 ? 3.8 : 2.2}
                      fill={palette.bgSurface}
                      stroke={loadColor}
                      strokeWidth="2"
                    >
                      <title>{`${pt.dateKey}: ${pt.loaded} ${t.progress.loadedUnit} (${pt.loadPct}%)`}</title>
                    </circle>
                    <circle
                      cx={pracPt.x}
                      cy={pracPt.y}
                      r={isSelectedPt || pt.practiced > 0 ? 3.8 : 2.2}
                      fill={palette.bgSurface}
                      stroke={practiceColor}
                      strokeWidth="2"
                    >
                      <title>{`${pt.dateKey}: ${pt.practiced} ${t.progress.practicedUnit} (${pt.practicePct}%)`}</title>
                    </circle>
                    {showLabel && (
                      <text
                        x={loadPt.x}
                        y={svgH - 8}
                        textAnchor="middle"
                        fontSize="10"
                        fill={isSelectedPt ? palette.accent : palette.inkMuted}
                        className="font-mono"
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Monthly Reading Shelf (12 Months of Viewed Year) */}
        <div
          style={surfaceStyle}
          className="lg:col-span-5 rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-4 backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-editorial text-lg font-semibold" style={{ color: palette.inkPrimary }}>
                {t.progress.monthlyShelfTitle} · {viewYear}
              </h2>
              <p className="text-[11px]" style={{ color: palette.inkMuted }}>
                {t.progress.monthlyShelfSubtitle}
              </p>
            </div>
          </div>

          <div
            className="grid grid-cols-12 items-end gap-1.5 h-44 pt-4 border-b"
            style={{ borderColor: palette.border }}
          >
            {monthlyShelfData.months.map((m) => {
              const heightPct = Math.round((m.totalScore / monthlyShelfData.maxScore) * 100);
              const isViewed = m.monthIndex === viewMonth;
              const barColor =
                m.totalScore > 0
                  ? palette.spineColors[m.monthIndex % palette.spineColors.length]
                  : palette.bgSoft;

              return (
                <button
                  key={m.monthIndex}
                  type="button"
                  onClick={() => setViewMonth(m.monthIndex)}
                  title={`${m.label} ${viewYear}: ${m.loaded} ${t.progress.loadedUnit} · ${m.practiced} ${t.progress.practicedUnit}`}
                  className="flex flex-col items-center justify-end h-full gap-1 cursor-pointer group"
                >
                  <span
                    className="font-mono text-[9px] tabular-nums"
                    style={{ color: m.totalScore > 0 ? palette.inkPrimary : palette.inkMuted }}
                  >
                    {m.totalScore > 0 ? m.totalScore : ''}
                  </span>
                  <div className="w-full flex items-end h-28">
                    <div
                      style={{
                        height: `${Math.max(heightPct, m.totalScore > 0 ? 14 : 6)}%`,
                        backgroundColor: barColor,
                        outline: isViewed ? `2px solid ${palette.inkPrimary}` : undefined,
                      }}
                      className="w-full rounded-t-md transition-all group-hover:opacity-90"
                    />
                  </div>
                  <span
                    className={`pb-1.5 text-[9px] font-medium ${isViewed ? 'font-bold' : ''}`}
                    style={{ color: isViewed ? palette.accent : palette.inkMuted }}
                  >
                    {m.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 4: Top Folders / Books Ranking (inspired by Books of the Year) */}
      {topFolders.length > 0 && (
        <div
          style={surfaceStyle}
          className="rounded-2xl border p-5 sm:p-6 space-y-4 backdrop-blur-md"
        >
          <div>
            <h2 className="font-editorial text-lg font-semibold" style={{ color: palette.inkPrimary }}>
              {t.progress.booksTitle}
            </h2>
            <p className="text-[11px]" style={{ color: palette.inkMuted }}>
              {t.progress.booksSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {topFolders.map((book) => (
              <div
                key={book.id}
                style={{ backgroundColor: palette.bgCanvas }}
                className="rounded-xl p-4 space-y-2.5"
              >
                <div className="min-w-0">
                  <div className="font-editorial text-base font-semibold truncate" title={book.name}>
                    {book.name}
                  </div>
                  <div className="text-[11px] truncate" style={{ color: palette.inkMuted }}>
                    {book.tag} · Stage 1: {book.stage1} · Stage 2: {book.stage2}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div>
                    <div className="text-[10px]" style={{ color: palette.inkMuted }}>
                      {t.progress.stats.captured}
                    </div>
                    <div className="font-mono font-semibold tabular-nums">{book.loaded}</div>
                  </div>
                  <div>
                    <div className="text-[10px]" style={{ color: palette.inkMuted }}>
                      {t.progress.stats.practiced}
                    </div>
                    <div className="font-mono font-semibold tabular-nums">{book.practiced}</div>
                  </div>
                  <div>
                    <div className="text-[10px]" style={{ color: palette.inkMuted }}>
                      {language === 'vi' ? 'Thành thạo' : 'Mastered'}
                    </div>
                    <div className="font-mono font-semibold tabular-nums">{book.mastered}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Row 5: Clean Spacious Day Inspector — Zero Vertical/Horizontal Scrollbars */}
      <div
        style={surfaceStyle}
        className="rounded-2xl border p-5 sm:p-6 space-y-4 backdrop-blur-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="font-editorial text-lg font-semibold" style={{ color: palette.inkPrimary }}>
              {selectedDate ? `${t.progress.dayItemsTitle} ${selectedDate}` : t.progress.clearDay}
            </h2>
            <span className="font-mono text-xs tabular-nums" style={{ color: palette.inkMuted }}>
              {selectedDate && selectedDayMetrics
                ? `(${selectedDayMetrics.loaded} ${t.progress.loadedUnit} · ${selectedDayMetrics.practiced} ${t.progress.practicedUnit})`
                : `(${selectedDayItems.length} ${t.hero.chunksUnit})`}
            </span>
          </div>

          {selectedDate && (
            <button
              type="button"
              onClick={() => {
                setSelectedDate(null);
                setShowAllDayItems(false);
              }}
              className="text-xs font-medium underline underline-offset-4 cursor-pointer"
              style={{ color: palette.accent }}
            >
              {t.progress.clearDay}
            </button>
          )}
        </div>

        {selectedDayItems.length === 0 ? (
          <div className="text-xs py-4" style={{ color: palette.inkMuted }}>
            {t.progress.noDayItems}
          </div>
        ) : (
          <div className="space-y-3">
            <div style={{ borderColor: palette.border }} className="divide-y">
              {visibleDayItems.map((item) => (
                <div
                  key={item.id}
                  className="py-2.5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-xs"
                >
                  <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-semibold" style={{ color: palette.inkPrimary }}>
                      {item.chunk}
                    </span>
                    {item.ipa && (
                      <span className="font-mono text-[11px]" style={{ color: palette.inkMuted }}>
                        {item.ipa}
                      </span>
                    )}
                    <span className="truncate max-w-full" style={{ color: palette.inkMuted }}>
                      — {item.meaning}
                    </span>
                  </div>

                  <div
                    className="min-w-0 sm:max-w-[40%] flex items-center gap-2 shrink-0 text-[11px]"
                    style={{ color: palette.inkMuted }}
                  >
                    <span className="truncate" title={item.topic}>
                      {item.topic}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums">
                      · {item.pass === 'pass1' ? 'S1' : 'S2'}
                      {item.practicedCount > 0 ? ` · ${item.practicedCount}×` : ''}
                      {item.lastRating ? ` · ${item.lastRating}` : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {selectedDayItems.length > 8 && (
              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllDayItems((prev) => !prev)}
                  style={{ borderColor: palette.border, color: palette.accent }}
                  className="min-h-[36px] rounded-xl border px-4 text-xs font-medium hover:opacity-80 cursor-pointer"
                >
                  {showAllDayItems
                    ? t.progress.showLess
                    : `${t.progress.showMore} (${selectedDayItems.length - 8})`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
