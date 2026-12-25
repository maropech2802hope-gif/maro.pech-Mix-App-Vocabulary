import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  CheckCircle2,
  Folder,
  Layers,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  INITIAL_BRIDGE_CONFIG,
  INITIAL_CHUNKS,
  INITIAL_FOLDERS,
  INITIAL_SETTINGS,
} from './data/seedGigData';
import { INITIAL_VSTEP_TOPICS } from './data/seedVstepData';
import { getResolvedPalette } from './data/themes';
import { TRANSLATIONS } from './i18n/translations';
import {
  AppSettings,
  AppTab,
  BridgeConfig,
  ChunkItem,
  DailyActivityEntry,
  KindleParsedCandidate,
  SrsRating,
  VocabFolder,
  VstepTopic,
} from './types/vocab';
import { WordShelfView } from './components/WordShelfView';
import { FoldersPageView } from './components/FoldersPageView';
import { ChunkPracticeView } from './components/ChunkPracticeView';
import { VstepView } from './components/VstepView';
import { DailyWidgetView } from './components/DailyWidgetView';
import { ProgressCalendarView } from './components/ProgressCalendarView';
import { PlatformBridgeView } from './components/PlatformBridgeView';
import { SettingsModal } from './components/SettingsModal';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { idbGet, idbSet } from './utils/storage';

const STORAGE_KEYS = {
  folders: 'maropech_folders_v2',
  chunks: 'maropech_chunks_v2',
  config: 'maropech_config_v2',
  settings: 'maropech_settings_v2',
  practiceLog: 'maropech_practice_log_v1',
  vstepTopics: 'maropech_vstep_topics_v1',
};

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (typeof window === 'undefined') return 'shelf';
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab === 'shelf' || tab === 'folders' || tab === 'practice' || tab === 'progress' || tab === 'bridge') {
      return tab;
    }
    return 'shelf';
  });
  const [practiceSubTab, setPracticeSubTab] = useState<'chunks' | 'vstep'>(() => {
    if (typeof window === 'undefined') return 'chunks';
    return new URLSearchParams(window.location.search).get('mode') === 'vstep' ? 'vstep' : 'chunks';
  });
  const [isWidgetView, setIsWidgetView] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('view') === 'widget';
  });
  const [practiceFocusId, setPracticeFocusId] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const isOnline = useOnlineStatus();

  const [isHydrated, setIsHydrated] = useState(false);

  const [folders, setFolders] = useState<VocabFolder[]>(() =>
    loadStorage(STORAGE_KEYS.folders, INITIAL_FOLDERS)
  );
  const [chunks, setChunks] = useState<ChunkItem[]>(() =>
    loadStorage(STORAGE_KEYS.chunks, INITIAL_CHUNKS)
  );
  const [config, setConfig] = useState<BridgeConfig>(() =>
    loadStorage(STORAGE_KEYS.config, INITIAL_BRIDGE_CONFIG)
  );
  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...INITIAL_SETTINGS,
    ...loadStorage<Partial<AppSettings>>(STORAGE_KEYS.settings, INITIAL_SETTINGS),
  }));
  const [practiceLog, setPracticeLog] = useState<Record<string, DailyActivityEntry>>(() =>
    loadStorage(STORAGE_KEYS.practiceLog, {})
  );
  const [vstepTopics, setVstepTopics] = useState<VstepTopic[]>(() =>
    loadStorage(STORAGE_KEYS.vstepTopics, INITIAL_VSTEP_TOPICS)
  );

  // Hydrate from high-capacity IndexedDB on mount (migrating existing localStorage smoothly)
  useEffect(() => {
    let active = true;
    (async () => {
      const [idbFolders, idbChunks, idbConfig, idbSettings, idbPracticeLog, idbVstep] =
        await Promise.all([
          idbGet<VocabFolder[]>(STORAGE_KEYS.folders),
          idbGet<ChunkItem[]>(STORAGE_KEYS.chunks),
          idbGet<BridgeConfig>(STORAGE_KEYS.config),
          idbGet<AppSettings>(STORAGE_KEYS.settings),
          idbGet<Record<string, DailyActivityEntry>>(STORAGE_KEYS.practiceLog),
          idbGet<VstepTopic[]>(STORAGE_KEYS.vstepTopics),
        ]);
      if (!active) return;
      if (idbFolders) setFolders(idbFolders);
      if (idbChunks) setChunks(idbChunks);
      if (idbConfig) setConfig(idbConfig);
      if (idbSettings) setSettings({ ...INITIAL_SETTINGS, ...idbSettings });
      if (idbPracticeLog) setPracticeLog(idbPracticeLog);
      if (idbVstep && idbVstep.length > 0) setVstepTopics(idbVstep);
      setIsHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.folders, folders);
    try {
      localStorage.setItem(STORAGE_KEYS.folders, JSON.stringify(folders));
    } catch {
      // IndexedDB holds full data even if localStorage reaches quota
    }
  }, [folders, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.chunks, chunks);
    try {
      localStorage.setItem(STORAGE_KEYS.chunks, JSON.stringify(chunks));
    } catch {
      // IndexedDB holds full data even if localStorage reaches quota
    }
  }, [chunks, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.config, config);
    try {
      localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(config));
    } catch {
      // ignore
    }
  }, [config, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.settings, settings);
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.practiceLog, practiceLog);
    try {
      localStorage.setItem(STORAGE_KEYS.practiceLog, JSON.stringify(practiceLog));
    } catch {
      // ignore
    }
  }, [practiceLog, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    void idbSet(STORAGE_KEYS.vstepTopics, vstepTopics);
    try {
      localStorage.setItem(STORAGE_KEYS.vstepTopics, JSON.stringify(vstepTopics));
    } catch {
      // ignore
    }
  }, [vstepTopics, isHydrated]);

  const hasCustomBg = Boolean(settings.customBgUrl?.trim());
  const [detectedBgDark, setDetectedBgDark] = useState(false);

  useEffect(() => {
    const url = settings.customBgUrl?.trim();
    if (!url) {
      setDetectedBgDark(false);
      return;
    }
    let cancelled = false;
    const img = new Image();
    if (!url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (cancelled) return;
      try {
        const w = 32;
        const h = 16;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        // Sample the upper band where unboxed page headings appear
        const srcH = Math.max(1, Math.round(img.height * 0.4));
        ctx.drawImage(img, 0, 0, img.width, srcH, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        let totalLum = 0;
        const pixels = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          totalLum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        }
        const avgLum = totalLum / Math.max(1, pixels);
        setDetectedBgDark(avgLum < 140);
      } catch {
        setDetectedBgDark(false);
      }
    };
    img.onerror = () => {
      if (!cancelled) setDetectedBgDark(false);
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [settings.customBgUrl]);

  const useWhiteCanvasInk =
    hasCustomBg && settings.customBgTextTone === 'white'
      ? true
      : hasCustomBg && settings.customBgTextTone === 'dark'
      ? false
      : settings.colorMode === 'dark' || (hasCustomBg && detectedBgDark);

  const palette = getResolvedPalette(
    settings.theme,
    settings.colorMode,
    hasCustomBg,
    useWhiteCanvasInk
  );
  const t = TRANSLATIONS[settings.language];

  const handleCreateFolder = (folder: Omit<VocabFolder, 'id'>) => {
    const newFolder: VocabFolder = {
      ...folder,
      id: `folder-${Date.now()}`,
      createdAt: folder.createdAt ?? Date.now(),
    };
    setFolders((prev) => [...prev, newFolder]);
  };

  const handleUpdateFolder = (updated: VocabFolder) => {
    setFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    setChunks((prev) =>
      prev.map((c) => (c.folderId === updated.id ? { ...c, topic: updated.name } : c))
    );
  };

  const handleReorderFolders = (fromIndex: number, toIndex: number) => {
    setFolders((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleAddChunk = (
    item: Omit<ChunkItem, 'id' | 'dateKey' | 'syncedToSheet' | 'exportedToAnki' | 'practicedCount'>,
    newFolderName?: string
  ) => {
    let targetFolderId = item.folderId;
    if (item.folderId === '__new__' && newFolderName) {
      const existingFolder = folders.find(
        (f) => f.name.trim().toLowerCase() === newFolderName.trim().toLowerCase()
      );
      if (existingFolder) {
        targetFolderId = existingFolder.id;
      } else {
        const createdId = `folder-${Date.now()}`;
        const newFolder: VocabFolder = {
          id: createdId,
          name: newFolderName,
          tag: newFolderName.startsWith('VSTEP') ? 'VSTEP' : 'General',
          description: newFolderName,
          accentHex: palette.spineColors[folders.length % palette.spineColors.length],
          pattern: 'stripes',
          createdAt: Date.now(),
        };
        setFolders((prev) => [...prev, newFolder]);
        targetFolderId = createdId;
      }
    }

    const newItem: ChunkItem = {
      ...item,
      folderId: targetFolderId,
      id: `chunk-${Date.now()}`,
      dateKey: getTodayDateKey(),
      syncedToSheet: false,
      exportedToAnki: false,
      practicedCount: 0,
      ratingHistory: { again: 0, hard: 0, good: 0, easy: 0 },
    };
    setChunks((prev) => [newItem, ...prev]);
  };

  const handleDeleteChunk = (id: string) => {
    setChunks((prev) => prev.filter((c) => c.id !== id));
  };

  const handlePracticeChunk = (id: string) => {
    setPracticeFocusId(id);
    setPracticeSubTab('chunks');
    setIsWidgetView(false);
    setActiveTab('practice');
  };

  const handleRatePractice = (id: string, rating: SrsRating) => {
    const todayKey = getTodayDateKey();
    setPracticeLog((prev) => {
      const curr = prev[todayKey] ?? { practiced: 0, again: 0, hard: 0, good: 0, easy: 0 };
      return {
        ...prev,
        [todayKey]: {
          ...curr,
          practiced: curr.practiced + 1,
          [rating]: (curr[rating] ?? 0) + 1,
        },
      };
    });

    setChunks((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const prevHist = c.ratingHistory ?? { again: 0, hard: 0, good: 0, easy: 0 };
        return {
          ...c,
          practicedCount: c.practicedCount + 1,
          lastRating: rating,
          syncedToSheet: false,
          ratingHistory: {
            ...prevHist,
            [rating]: (prevHist[rating] ?? 0) + 1,
          },
        };
      })
    );
  };

  const handleAddStudyMinutes = (minutesToAdd: number) => {
    if (minutesToAdd <= 0) return;
    const todayKey = getTodayDateKey();
    setPracticeLog((prev) => {
      const curr = prev[todayKey] ?? {
        practiced: 0,
        again: 0,
        hard: 0,
        good: 0,
        easy: 0,
        studyMinutes: 0,
      };
      return {
        ...prev,
        [todayKey]: {
          ...curr,
          studyMinutes: (curr.studyMinutes ?? 0) + minutesToAdd,
        },
      };
    });
  };

  const handleMarkAllSyncedSheet = () => {
    setChunks((prev) => prev.map((c) => ({ ...c, syncedToSheet: true })));
  };

  const handleMarkAllExportedAnki = () => {
    setChunks((prev) => prev.map((c) => ({ ...c, exportedToAnki: true })));
  };

  const handleMarkFlaggedExportedNotion = (exportedIds?: string[]) => {
    const idSet = exportedIds ? new Set(exportedIds) : null;
    setChunks((prev) =>
      prev.map((c) => {
        const shouldMark = idSet ? idSet.has(c.id) : Boolean(c.needsNotion);
        if (!shouldMark) return c;
        const statusChanged = c.needsNotion && !c.exportedToNotion;
        return {
          ...c,
          exportedToNotion: true,
          syncedToSheet: statusChanged ? false : c.syncedToSheet,
        };
      })
    );
  };

  const handleMarkSingleExportedAnki = (id: string) => {
    setChunks((prev) =>
      prev.map((c) => (c.id === id ? { ...c, exportedToAnki: true } : c))
    );
  };

  const handleImportFromSheet = (rows: Array<ChunkItem & { folderTag?: string }>) => {
    const nextFolders = [...folders];
    const folderLookup = new Map<string, string>();
    for (const f of nextFolders) {
      folderLookup.set(f.name.trim().toLowerCase(), f.id);
    }

    const mappedRows: ChunkItem[] = rows.map((row, idx) => {
      const folderName = (row.topic || 'General').trim();
      const folderKey = folderName.toLowerCase();
      let folderId = folderLookup.get(folderKey);
      if (!folderId) {
        folderId = `folder-sheet-${Date.now()}-${idx}`;
        nextFolders.push({
          id: folderId,
          name: folderName,
          tag: row.folderTag?.trim() || 'General',
          description: `${folderName} · Google Sheet`,
          accentHex: palette.spineColors[nextFolders.length % palette.spineColors.length],
          pattern: 'stripes',
          createdAt: Date.now() + idx,
        });
        folderLookup.set(folderKey, folderId);
      }
      const { folderTag: _ignoreTag, ...cleanChunk } = row;
      return {
        ...cleanChunk,
        folderId,
        syncedToSheet: true,
      };
    });

    setFolders(nextFolders);
    setChunks((prev) => {
      const byId = new Map(prev.map((p) => [p.id, p]));
      const byChunkTopic = new Map(
        prev.map((p) => [`${p.chunk.trim().toLowerCase()}::${p.topic.trim().toLowerCase()}`, p])
      );
      const fresh: ChunkItem[] = [];
      const updated = new Map<string, ChunkItem>();

      for (const item of mappedRows) {
        const key = `${item.chunk.trim().toLowerCase()}::${item.topic.trim().toLowerCase()}`;
        const existing = byId.get(item.id) ?? byChunkTopic.get(key);
        if (existing) {
          updated.set(existing.id, {
            ...existing,
            folderId: item.folderId,
            contextBefore: item.contextBefore || existing.contextBefore,
            contextAfter: item.contextAfter || existing.contextAfter,
            meaning: item.meaning || existing.meaning,
            usageNote: item.usageNote || existing.usageNote,
            ipa: item.ipa || existing.ipa,
            posCefr: item.posCefr || existing.posCefr,
            shortMeaningEn: item.shortMeaningEn || existing.shortMeaningEn,
            fullDefEn: item.fullDefEn || existing.fullDefEn,
            practicedCount: Math.max(existing.practicedCount, item.practicedCount),
            lastRating: item.lastRating ?? existing.lastRating,
            needsNotion: item.needsNotion ?? existing.needsNotion,
            exportedToNotion: item.exportedToNotion ?? existing.exportedToNotion,
            syncedToSheet: true,
          });
        } else {
          fresh.push(item);
        }
      }

      const mergedExisting = prev.map((p) => updated.get(p.id) ?? p);
      return [...fresh, ...mergedExisting];
    });
  };

  const handleImportFromNotion = (rows: Array<ChunkItem & { folderTag?: string }>): { added: number; updated: number; createdFolders: number } => {
    const nextFolders = [...folders];
    const folderLookup = new Map<string, string>();
    for (const f of nextFolders) {
      folderLookup.set(f.name.trim().toLowerCase(), f.id);
    }

    let createdFolders = 0;
    const mappedRows: ChunkItem[] = rows.map((row, idx) => {
      const folderName = (row.topic || 'Notion Notes').trim();
      const folderKey = folderName.toLowerCase();
      let folderId = folderLookup.get(folderKey);
      if (!folderId) {
        folderId = `folder-notion-${Date.now()}-${idx}`;
        nextFolders.push({
          id: folderId,
          name: folderName,
          tag: row.folderTag?.trim() || 'Notion Articles',
          description: `${folderName} · Notion`,
          accentHex: palette.spineColors[nextFolders.length % palette.spineColors.length],
          pattern: 'waves',
          createdAt: Date.now() + idx,
        });
        folderLookup.set(folderKey, folderId);
        createdFolders += 1;
      }
      const { folderTag: _ignoreTag, ...cleanChunk } = row;
      return {
        ...cleanChunk,
        folderId,
        exportedToNotion: true,
      };
    });

    const byId = new Map(chunks.map((p) => [p.id, p]));
    const byChunkTopic = new Map(
      chunks.map((p) => [`${p.chunk.trim().toLowerCase()}::${p.topic.trim().toLowerCase()}`, p])
    );
    const fresh: ChunkItem[] = [];
    const updatedMap = new Map<string, ChunkItem>();
    const seenIncoming = new Set<string>();

    for (const item of mappedRows) {
      const key = `${item.chunk.trim().toLowerCase()}::${item.topic.trim().toLowerCase()}`;
      if (seenIncoming.has(key)) continue;
      seenIncoming.add(key);

      const existing = byId.get(item.id) ?? byChunkTopic.get(key);
      if (existing) {
        const isGenericExistingMeaning =
          !existing.meaning ||
          existing.meaning === 'Looked up on Kindle' ||
          existing.meaning === 'From Kindle Vocabulary Builder' ||
          existing.meaning === 'From Google Sheet';
        const nextMeaning =
          isGenericExistingMeaning && item.meaning && item.meaning !== 'From Notion'
            ? item.meaning
            : existing.meaning;
        const nextUsage =
          item.usageNote &&
          item.usageNote !== 'Added in Notion' &&
          item.usageNote.length > existing.usageNote.length
            ? item.usageNote
            : existing.usageNote;
        const textChanged = nextMeaning !== existing.meaning || nextUsage !== existing.usageNote;

        updatedMap.set(existing.id, {
          ...existing,
          folderId: item.folderId,
          meaning: nextMeaning,
          usageNote: nextUsage,
          exportedToNotion: true,
          syncedToSheet: textChanged ? false : existing.syncedToSheet,
        });
      } else {
        fresh.push({
          ...item,
          syncedToSheet: false,
          exportedToAnki: false,
          exportedToNotion: true,
        });
      }
    }

    setFolders(nextFolders);
    setChunks((prev) => {
      const mergedExisting = prev.map((p) => updatedMap.get(p.id) ?? p);
      return [...fresh, ...mergedExisting];
    });

    return {
      added: fresh.length,
      updated: updatedMap.size,
      createdFolders,
    };
  };

  const handleImportKindleBatch = (items: KindleParsedCandidate[]) => {
    const nextFolders = [...folders];
    const folderLookup = new Map<string, string>();
    for (const f of nextFolders) {
      folderLookup.set(f.name.trim().toLowerCase(), f.id);
    }

    const mapped: ChunkItem[] = items.map((item, idx) => {
      const bookKey = item.bookTitle.trim().toLowerCase();
      let folderId = folderLookup.get(bookKey);
      if (!folderId) {
        folderId = `folder-kindle-${Date.now()}-${idx}`;
        const newFolder: VocabFolder = {
          id: folderId,
          name: item.bookTitle.trim(),
          tag: 'Kindle Books',
          description: item.author ? `Kindle · ${item.author}` : 'Kindle Vocabulary & Highlights',
          accentHex: palette.spineColors[nextFolders.length % palette.spineColors.length],
          pattern: 'dots',
          createdAt: Date.now() + idx,
        };
        nextFolders.push(newFolder);
        folderLookup.set(bookKey, folderId);
      }

      const usageParts: string[] = [];
      if (item.userNote) usageParts.push(`Note: ${item.userNote}`);
      const locTag = [item.bookTitle, item.pageOrLoc].filter(Boolean).join(' · ');
      if (locTag) usageParts.push(locTag);
      const hasSentence =
        item.fullUsage &&
        item.fullUsage.trim().toLowerCase() !== item.chunk.trim().toLowerCase();
      if (hasSentence) {
        usageParts.push(`"${item.fullUsage.trim()}"`);
      }
      if (item.needsNotion && item.notionReason) {
        usageParts.push(item.notionReason);
      }

      return {
        id: `chunk-kindle-${Date.now()}-${idx}`,
        folderId,
        chunk: item.chunk,
        contextBefore: item.contextBefore,
        contextAfter: item.contextAfter,
        meaning: item.meaning,
        usageNote: usageParts.join(' — ') || `${item.bookTitle} · Kindle`,
        topic: item.bookTitle,
        sourceLabel: item.sourceKind === 'vocab_db' ? 'Kindle vocab.db' : 'Kindle Clippings',
        pass: item.pass,
        distractors: ['routine phrase', 'common idiom', 'brief note'],
        colorHex: palette.accent,
        dateKey: item.dateKey,
        syncedToSheet: false,
        exportedToAnki: false,
        exportedToNotion: false,
        needsNotion: item.needsNotion,
        notionReason: item.notionReason,
        kindleBook: item.bookTitle,
        practicedCount: 0,
        ratingHistory: { again: 0, hard: 0, good: 0, easy: 0 },
      };
    });

    setFolders(nextFolders);
    setChunks((prev) => {
      const existingByKey = new Map(
        prev.map((c) => [`${c.chunk.trim().toLowerCase()}::${c.topic.trim().toLowerCase()}`, c])
      );
      const existingByWord = new Map(
        prev.map((c) => [c.chunk.trim().toLowerCase(), c])
      );
      const upgrades = new Map<string, ChunkItem>();
      const brandNew: ChunkItem[] = [];

      for (const item of mapped) {
        const key = `${item.chunk.trim().toLowerCase()}::${item.topic.trim().toLowerCase()}`;
        const existing = existingByKey.get(key) ?? existingByWord.get(item.chunk.trim().toLowerCase());
        if (existing) {
          const oldSentence = `${existing.contextBefore}${existing.chunk}${existing.contextAfter}`.trim();
          const newSentence = `${item.contextBefore}${item.chunk}${item.contextAfter}`.trim();
          const betterSentence = newSentence.length > oldSentence.length + 4;
          const betterUsage = item.usageNote.length > existing.usageNote.length;
          const genericMeaning =
            existing.meaning.includes('Kindle') && !item.meaning.includes('Kindle');
          if (betterSentence || betterUsage || genericMeaning) {
            upgrades.set(existing.id, {
              ...existing,
              contextBefore: betterSentence ? item.contextBefore : existing.contextBefore,
              contextAfter: betterSentence ? item.contextAfter : existing.contextAfter,
              usageNote: betterUsage ? item.usageNote : existing.usageNote,
              meaning: genericMeaning ? item.meaning : existing.meaning,
              sourceLabel: item.sourceLabel,
              syncedToSheet: false,
            });
          }
        } else {
          brandNew.push(item);
        }
      }

      const merged = prev.map((c) => upgrades.get(c.id) ?? c);
      return [...brandNew, ...merged];
    });
  };

  const handleResetSample = () => {
    setFolders(INITIAL_FOLDERS);
    setChunks(INITIAL_CHUNKS);
    setPracticeFocusId(null);
  };

  if (isWidgetView) {
    const todayKey = getTodayDateKey();
    const todayPracticed = practiceLog[todayKey]?.practiced ?? 0;
    return (
      <DailyWidgetView
        chunks={chunks}
        language={settings.language}
        palette={palette}
        speechSettings={settings}
        todayPracticed={todayPracticed}
        dailyPracticeGoal={settings.dailyPracticeGoal ?? 10}
        onPracticeChunk={handlePracticeChunk}
        onOpenFullApp={() => {
          setIsWidgetView(false);
          if (window.location.search) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
      />
    );
  }

  return (
    <div
      style={{
        backgroundColor: palette.bgCanvas,
        color: palette.inkPrimary,
        backgroundImage: hasCustomBg ? `url("${settings.customBgUrl}")` : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
      className="min-h-screen overflow-x-hidden pb-24 md:pb-10 transition-colors relative"
    >
      {hasCustomBg && settings.customBgMode === 'frosted' && (
        <div
          aria-hidden="true"
          style={{
            backgroundColor: palette.isDark
              ? 'rgba(12, 12, 10, 0.52)'
              : 'rgba(250, 247, 240, 0.35)',
          }}
          className="fixed inset-0 pointer-events-none z-0 backdrop-blur-[2px]"
        />
      )}
      <div className="relative z-10">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header
        style={{
          backgroundColor: hasCustomBg
            ? palette.bgSurface
            : `${palette.bgCanvas}F2`,
          borderColor: palette.border,
        }}
        className="sticky top-0 z-30 border-b backdrop-blur-md"
      >
        <div className="mx-auto flex h-14 w-full max-w-[1400px] items-center justify-between gap-8 px-4 sm:px-8 lg:px-10">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('shelf')}
            className="inline-flex items-center gap-2 font-editorial text-xl font-semibold italic tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
            style={{ color: palette.inkPrimary }}
          >
            <img
              src="/icon.svg"
              alt=""
              className="h-6 w-6 rounded-md object-cover shrink-0"
            />
            <span>maro.pech</span>
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'shelf', label: t.nav.shelf },
                { id: 'folders', label: t.nav.folders },
                { id: 'practice', label: t.nav.practice },
                { id: 'progress', label: t.nav.progress },
                { id: 'bridge', label: t.nav.bridge },
              ] as { id: AppTab; label: string }[]
            ).map((navItem) => {
              const active = activeTab === navItem.id;
              return (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setActiveTab(navItem.id)}
                  style={{ color: active ? palette.inkPrimary : palette.inkMuted }}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'underline decoration-2 underline-offset-8' : 'hover:opacity-80'
                  }`}
                >
                  {navItem.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA (Settings) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              style={{ backgroundColor: palette.accent, color: palette.accentText }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{t.nav.settings}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content — Full Desktop Width */}
      <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-8 sm:py-8 lg:px-10">
        {activeTab === 'shelf' && (
          <WordShelfView
            chunks={chunks}
            folders={folders}
            config={config}
            language={settings.language}
            palette={palette}
            dailyGoal={settings.dailyGoal}
            displayMode={settings.shelfDisplayMode}
            maxItems={settings.shelfMaxItems}
            speechSettings={settings}
            onAddChunk={handleAddChunk}
            onDeleteChunk={handleDeleteChunk}
            onPracticeChunk={handlePracticeChunk}
            onMarkExportedAnki={handleMarkSingleExportedAnki}
            onOpenFoldersPage={() => setActiveTab('folders')}
          />
        )}

        {activeTab === 'folders' && (
          <FoldersPageView
            folders={folders}
            chunks={chunks}
            language={settings.language}
            palette={palette}
            speechSettings={settings}
            onCreateFolder={handleCreateFolder}
            onUpdateFolder={handleUpdateFolder}
            onReorderFolders={handleReorderFolders}
            onPracticeChunk={handlePracticeChunk}
            onDeleteChunk={handleDeleteChunk}
          />
        )}

        {activeTab === 'practice' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
                className="inline-flex rounded-2xl border p-1 shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => setPracticeSubTab('chunks')}
                  style={{
                    backgroundColor: practiceSubTab === 'chunks' ? palette.accent : 'transparent',
                    color: practiceSubTab === 'chunks' ? palette.accentText : palette.inkMuted,
                  }}
                  className="rounded-xl px-4 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  {settings.language === 'vi' ? 'Từ vựng (Chunks)' : 'Chunks'}
                </button>
                <button
                  type="button"
                  onClick={() => setPracticeSubTab('vstep')}
                  style={{
                    backgroundColor: practiceSubTab === 'vstep' ? palette.accent : 'transparent',
                    color: practiceSubTab === 'vstep' ? palette.accentText : palette.inkMuted,
                  }}
                  className="rounded-xl px-4 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  VSTEP Speaking
                </button>
              </div>
            </div>

            {practiceSubTab === 'chunks' ? (
              <ChunkPracticeView
                chunks={chunks}
                initialChunkId={practiceFocusId}
                language={settings.language}
                palette={palette}
                speechSettings={settings}
                onRatePractice={handleRatePractice}
              />
            ) : (
              <VstepView
                topics={vstepTopics}
                bridgeConfig={config}
                language={settings.language}
                palette={palette}
                speechSettings={settings}
                onAddTopic={(topic) => setVstepTopics((prev) => [topic, ...prev])}
                onUpdateTopic={(updated) =>
                  setVstepTopics((prev) => prev.map((tp) => (tp.id === updated.id ? updated : tp)))
                }
                onDeleteTopic={(id) =>
                  setVstepTopics((prev) => (prev.length > 1 ? prev.filter((tp) => tp.id !== id) : prev))
                }
                onSaveChunkToShelf={handleAddChunk}
                onLogStudyMinutes={handleAddStudyMinutes}
              />
            )}
          </div>
        )}

        {activeTab === 'progress' && (
          <ProgressCalendarView
            chunks={chunks}
            folders={folders}
            language={settings.language}
            palette={palette}
            dailyLoadGoal={settings.dailyGoal}
            dailyPracticeGoal={settings.dailyPracticeGoal ?? 10}
            practiceLog={practiceLog}
            onAddStudyMinutes={handleAddStudyMinutes}
          />
        )}

        {activeTab === 'bridge' && (
          <PlatformBridgeView
            chunks={chunks}
            folders={folders}
            config={config}
            language={settings.language}
            palette={palette}
            onUpdateConfig={setConfig}
            onMarkAllSyncedSheet={handleMarkAllSyncedSheet}
            onMarkAllExportedAnki={handleMarkAllExportedAnki}
            onMarkFlaggedExportedNotion={handleMarkFlaggedExportedNotion}
            onImportFromSheet={handleImportFromSheet}
            onImportFromNotion={handleImportFromNotion}
            onImportKindleBatch={handleImportKindleBatch}
          />
        )}
      </main>

      <footer
        className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-8 lg:px-10 flex items-center justify-between text-xs"
        style={{ color: palette.canvasInkMuted, textShadow: palette.canvasTextShadow }}
      >
        <span>{t.footer.note}</span>
        <button
          type="button"
          onClick={handleResetSample}
          className="inline-flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          {t.footer.reset}
        </button>
      </footer>

      {!isOnline && (
        <div className="fixed bottom-24 left-4 z-50 rounded-xl bg-[#D84B2A] px-3 py-1.5 text-xs font-medium text-white shadow-lg md:bottom-4">
          {t.footer.offline}
        </div>
      )}

      {/* Mobile Floating Dock (5 compact tabs) */}
      <div className="fixed bottom-3 left-3 right-3 z-40 md:hidden">
        <nav
          aria-label="Mobile navigation"
          style={{ backgroundColor: palette.inkPrimary, color: palette.bgCanvas }}
          className="mx-auto grid h-14 max-w-md grid-cols-5 rounded-2xl px-1.5 shadow-lg"
        >
          {(
            [
              { id: 'shelf', label: t.nav.shelf, icon: BookMarked },
              { id: 'folders', label: t.nav.folders, icon: Folder },
              { id: 'practice', label: t.nav.practice, icon: CheckCircle2 },
              { id: 'progress', label: t.nav.progress, icon: BarChart3 },
              { id: 'bridge', label: t.nav.bridge, icon: Layers },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  active ? 'opacity-100 font-semibold' : 'opacity-60'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="text-[10px] whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={setSettings}
        palette={palette}
      />
      </div>
    </div>
  );
}
