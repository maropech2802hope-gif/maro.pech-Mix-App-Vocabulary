import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  LayoutGrid,
  List,
  PenLine,
  Search,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import {
  AppLanguage,
  AppSettings,
  ChunkItem,
  ChunkSortBy,
  FolderPatternId,
  FolderSortBy,
  StudyPass,
  VocabFolder,
} from '../types/vocab';
import { getFullSentence, hasDistinctSentence, speakText } from '../utils/speech';
import { FolderCardButton } from './FolderCardButton';

interface FoldersPageViewProps {
  folders: VocabFolder[];
  chunks: ChunkItem[];
  language: AppLanguage;
  palette: ThemePalette;
  speechSettings: AppSettings;
  onCreateFolder: (folder: Omit<VocabFolder, 'id'>) => void;
  onUpdateFolder: (folder: VocabFolder) => void;
  onReorderFolders: (fromIndex: number, toIndex: number) => void;
  onPracticeChunk: (id: string) => void;
  onDeleteChunk: (id: string) => void;
}

const PATTERNS: FolderPatternId[] = ['stripes', 'gingham', 'dots', 'waves', 'solid'];
const DEFAULT_VISIBLE_FOLDERS = 7;

function getFolderSortTimestamp(folder: VocabFolder, fallbackIndex: number): number {
  if (typeof folder.createdAt === 'number' && Number.isFinite(folder.createdAt)) {
    return folder.createdAt;
  }
  const match = folder.id.match(/(\d{12,})(?:-(\d+))?$/);
  if (match) {
    return Number(match[1]) + (match[2] ? Number(match[2]) : 0);
  }
  return fallbackIndex;
}

export const FoldersPageView: React.FC<FoldersPageViewProps> = ({
  folders,
  chunks,
  language,
  palette,
  speechSettings,
  onCreateFolder,
  onUpdateFolder,
  onReorderFolders,
  onPracticeChunk,
  onDeleteChunk,
}) => {
  const t = TRANSLATIONS[language];

  const [activeTag, setActiveTag] = useState<string>('all');
  const [folderSortBy, setFolderSortBy] = useState<FolderSortBy>('newest');
  const [showAllFolders, setShowAllFolders] = useState(false);
  const [selectedFolderId, setSelectedFolderId] = useState<string>(folders[0]?.id ?? '');
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | StudyPass>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'unpracticed' | 'practiced' | 'needsNotion'
  >('all');
  const [sortBy, setSortBy] = useState<ChunkSortBy>('newest');

  // Edit / Create Modal state
  const [editingFolder, setEditingFolder] = useState<VocabFolder | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [formName, setFormName] = useState('');
  const [formTag, setFormTag] = useState('');
  const [formPattern, setFormPattern] = useState<FolderPatternId>('stripes');
  const [formImageUrl, setFormImageUrl] = useState('');

  const allTags = useMemo(() => {
    const set = new Set(folders.map((f) => f.tag).filter(Boolean));
    return Array.from(set);
  }, [folders]);

  const tagFolderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of folders) {
      if (!f.tag) continue;
      counts.set(f.tag, (counts.get(f.tag) ?? 0) + 1);
    }
    return counts;
  }, [folders]);

  const chunkCountByFolder = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of chunks) {
      counts.set(c.folderId, (counts.get(c.folderId) ?? 0) + 1);
    }
    return counts;
  }, [chunks]);

  const folderIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    folders.forEach((f, idx) => map.set(f.id, idx));
    return map;
  }, [folders]);

  const visibleFolders = useMemo(() => {
    const filtered = activeTag === 'all' ? folders : folders.filter((f) => f.tag === activeTag);
    if (folderSortBy === 'custom') return filtered;

    const list = [...filtered];
    if (folderSortBy === 'newest') {
      list.sort(
        (a, b) =>
          getFolderSortTimestamp(b, folderIndexMap.get(b.id) ?? 0) -
          getFolderSortTimestamp(a, folderIndexMap.get(a.id) ?? 0)
      );
    } else if (folderSortBy === 'oldest') {
      list.sort(
        (a, b) =>
          getFolderSortTimestamp(a, folderIndexMap.get(a.id) ?? 0) -
          getFolderSortTimestamp(b, folderIndexMap.get(b.id) ?? 0)
      );
    } else if (folderSortBy === 'az') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (folderSortBy === 'chunks') {
      list.sort(
        (a, b) => (chunkCountByFolder.get(b.id) ?? 0) - (chunkCountByFolder.get(a.id) ?? 0)
      );
    }
    return list;
  }, [folders, activeTag, folderSortBy, folderIndexMap, chunkCountByFolder]);

  const displayedFolders = useMemo(
    () => (showAllFolders ? visibleFolders : visibleFolders.slice(0, DEFAULT_VISIBLE_FOLDERS)),
    [visibleFolders, showAllFolders]
  );

  const hiddenFolderCount = Math.max(0, visibleFolders.length - displayedFolders.length);

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderId) ?? visibleFolders[0] ?? folders[0],
    [folders, visibleFolders, selectedFolderId]
  );

  const folderChunks = useMemo(() => {
    if (!activeFolder) return [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = chunks.filter((c) => {
      if (c.folderId !== activeFolder.id) return false;
      if (stageFilter !== 'all' && c.pass !== stageFilter) return false;
      if (statusFilter === 'unpracticed' && c.practicedCount > 0) return false;
      if (statusFilter === 'practiced' && c.practicedCount === 0) return false;
      if (statusFilter === 'needsNotion' && !c.needsNotion) return false;
      if (
        q &&
        !c.chunk.toLowerCase().includes(q) &&
        !c.meaning.toLowerCase().includes(q) &&
        !(c.shortMeaningEn ?? '').toLowerCase().includes(q) &&
        !(c.ipa ?? '').toLowerCase().includes(q) &&
        !c.contextBefore.toLowerCase().includes(q) &&
        !c.contextAfter.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const list = [...filtered];
    if (sortBy === 'az') {
      list.sort((a, b) => a.chunk.localeCompare(b.chunk));
    } else if (sortBy === 'practiced') {
      list.sort((a, b) => b.practicedCount - a.practicedCount);
    } else if (sortBy === 'needsReview') {
      const priority = (c: ChunkItem) =>
        c.lastRating === 'again' ? 0 : c.lastRating === 'hard' ? 1 : c.practicedCount === 0 ? 2 : 3;
      list.sort((a, b) => priority(a) - priority(b) || a.practicedCount - b.practicedCount);
    }
    return list;
  }, [chunks, activeFolder, searchQuery, stageFilter, statusFilter, sortBy]);

  const openCreateModal = () => {
    setIsCreating(true);
    setEditingFolder(null);
    setFormName('');
    setFormTag(activeTag !== 'all' ? activeTag : 'Work & Career');
    setFormPattern('stripes');
    setFormImageUrl('');
  };

  const openEditModal = (folder: VocabFolder) => {
    setIsCreating(false);
    setEditingFolder(folder);
    setFormName(folder.name);
    setFormTag(folder.tag);
    setFormPattern(folder.pattern);
    setFormImageUrl(folder.coverImageUrl ?? '');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    if (isCreating) {
      onCreateFolder({
        name: formName.trim(),
        tag: formTag.trim() || 'General',
        description: formName.trim(),
        accentHex: palette.spineColors[folders.length % palette.spineColors.length],
        pattern: formPattern,
        coverImageUrl: formImageUrl.trim() || undefined,
      });
    } else if (editingFolder) {
      onUpdateFolder({
        ...editingFolder,
        name: formName.trim(),
        tag: formTag.trim() || 'General',
        pattern: formPattern,
        coverImageUrl: formImageUrl.trim() || undefined,
      });
    }
    setIsCreating(false);
    setEditingFolder(null);
  };

  const speakPhrase = (text: string) => {
    speakText(text, speechSettings);
  };

  const activeFolderIndex = folders.findIndex((f) => f.id === activeFolder?.id);

  return (
    <div className="space-y-6">
      {/* Header + Tag Filter + New Folder */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            className="font-editorial text-2xl font-semibold"
            style={{ color: palette.canvasInkPrimary, textShadow: palette.canvasTextShadow }}
          >
            {t.foldersPage.heading}
          </h1>
          <p
            className="mt-1 text-xs"
            style={{ color: palette.canvasInkMuted, textShadow: palette.canvasTextShadow }}
          >
            {t.foldersPage.subheading}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          style={{ backgroundColor: palette.accent, color: palette.accentText }}
          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90 self-start shrink-0 cursor-pointer"
        >
          <FolderPlus className="h-4 w-4" />
          {t.foldersPage.newFolder}
        </button>
      </div>

      {/* Big Topic Tag Filter + Folder Sort & Display Limit Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTag('all');
              setShowAllFolders(false);
            }}
            style={{
              backgroundColor: activeTag === 'all' ? palette.accent : palette.bgSurface,
              color: activeTag === 'all' ? palette.accentText : palette.inkPrimary,
              borderColor: activeTag === 'all' ? palette.accent : palette.border,
            }}
            className="min-h-[38px] rounded-xl border px-3.5 text-xs font-medium cursor-pointer"
          >
            {t.foldersPage.allTags} ({folders.length})
          </button>
          {allTags.map((tag) => {
            const active = activeTag === tag;
            const tagCount = tagFolderCounts.get(tag) ?? 0;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setActiveTag(tag);
                  setShowAllFolders(false);
                }}
                style={{
                  backgroundColor: active ? palette.accent : palette.bgSurface,
                  color: active ? palette.accentText : palette.inkPrimary,
                  borderColor: active ? palette.accent : palette.border,
                }}
                className="min-h-[38px] rounded-xl border px-3.5 text-xs font-medium cursor-pointer"
              >
                {tag} ({tagCount})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={folderSortBy}
            onChange={(e) => setFolderSortBy(e.target.value as FolderSortBy)}
            aria-label={t.foldersPage.folderSortLabel}
            style={{
              backgroundColor: palette.bgSurface,
              borderColor: palette.border,
              color: palette.inkPrimary,
            }}
            className="min-h-[38px] max-w-full rounded-xl border px-3 text-xs font-medium focus:outline-none backdrop-blur-md cursor-pointer"
          >
            <option value="newest">
              {t.foldersPage.folderSortLabel}: {t.foldersPage.folderSorts.newest}
            </option>
            <option value="oldest">
              {t.foldersPage.folderSortLabel}: {t.foldersPage.folderSorts.oldest}
            </option>
            <option value="az">
              {t.foldersPage.folderSortLabel}: {t.foldersPage.folderSorts.az}
            </option>
            <option value="chunks">
              {t.foldersPage.folderSortLabel}: {t.foldersPage.folderSorts.chunks}
            </option>
            <option value="custom">
              {t.foldersPage.folderSortLabel}: {t.foldersPage.folderSorts.custom}
            </option>
          </select>

          <select
            value={showAllFolders ? 'all' : '7'}
            onChange={(e) => setShowAllFolders(e.target.value === 'all')}
            aria-label="Folder display count"
            style={{
              backgroundColor: palette.bgSurface,
              borderColor: palette.border,
              color: palette.inkPrimary,
            }}
            className="min-h-[38px] max-w-full rounded-xl border px-3 text-xs font-medium focus:outline-none backdrop-blur-md cursor-pointer"
          >
            <option value="7">{t.foldersPage.folderShow7}</option>
            <option value="all">
              {t.foldersPage.folderShowAll} ({visibleFolders.length})
            </option>
          </select>
        </div>
      </div>

      {/* Balanced 7-Column Folders Grid (Drag & Drop Reorderable) */}
      <div
        style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
        className="rounded-2xl border p-4 sm:p-5 lg:p-6 backdrop-blur-md"
      >
        <div className="grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-3.5 sm:gap-4">
          {displayedFolders.map((folder) => {
            const realIndex = folderIndexMap.get(folder.id) ?? 0;
            const count = chunkCountByFolder.get(folder.id) ?? 0;
            const folderColor =
              palette.spineColors[realIndex % palette.spineColors.length];
            return (
              <FolderCardButton
                key={folder.id}
                name={folder.name}
                tag={folder.tag}
                count={count}
                countLabel={t.hero.chunksUnit}
                accentColor={folderColor}
                pattern={folder.pattern}
                coverImageUrl={folder.coverImageUrl}
                isActive={activeFolder?.id === folder.id}
                palette={palette}
                onClick={() => setSelectedFolderId(folder.id)}
                onEdit={() => openEditModal(folder)}
                draggable
                onDragStart={() => setDragIndex(realIndex)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== realIndex) {
                    setFolderSortBy('custom');
                    onReorderFolders(dragIndex, realIndex);
                  }
                  setDragIndex(null);
                }}
              />
            );
          })}
        </div>

        {(visibleFolders.length > DEFAULT_VISIBLE_FOLDERS || folderSortBy === 'custom') && (
          <div
            className="mt-4 pt-3 border-t flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: palette.border }}
          >
            <span className="text-[11px]" style={{ color: palette.inkMuted }}>
              {t.foldersPage.dragHint}
            </span>

            {visibleFolders.length > DEFAULT_VISIBLE_FOLDERS && (
              <button
                type="button"
                onClick={() => setShowAllFolders((prev) => !prev)}
                style={{
                  backgroundColor: palette.bgCanvas,
                  borderColor: palette.border,
                  color: palette.inkPrimary,
                }}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium hover:opacity-85 cursor-pointer"
              >
                {showAllFolders ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    <span>{t.foldersPage.collapseFolders}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>
                      {t.foldersPage.expandMoreFolders} {hiddenFolderCount}{' '}
                      {t.foldersPage.showingFoldersCount} ({visibleFolders.length})
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Active Folder Detail — Card Grid (Image 1 style) or Clean List */}
      {activeFolder && (
        <div
          style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
          className="rounded-2xl border p-5 sm:p-6 space-y-5 backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4" style={{ borderColor: palette.border }}>
            <div>
              <div className="text-xs" style={{ color: palette.inkMuted }}>
                {activeFolder.tag} · <span className="tabular-nums">{folderChunks.length} {t.hero.chunksUnit}</span>
              </div>
              <h2 className="font-editorial text-xl font-semibold">{activeFolder.name}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Mobile/Accessible Reorder Buttons */}
              <div
                style={{ backgroundColor: palette.bgCanvas, borderColor: palette.border }}
                className="inline-flex items-center rounded-xl border p-0.5"
              >
                <button
                  type="button"
                  disabled={activeFolderIndex <= 0}
                  onClick={() => {
                    setFolderSortBy('custom');
                    onReorderFolders(activeFolderIndex, activeFolderIndex - 1);
                  }}
                  title={t.foldersPage.moveLeft}
                  className="min-h-[36px] px-2.5 text-xs disabled:opacity-30 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={activeFolderIndex >= folders.length - 1}
                  onClick={() => {
                    setFolderSortBy('custom');
                    onReorderFolders(activeFolderIndex, activeFolderIndex + 1);
                  }}
                  title={t.foldersPage.moveRight}
                  className="min-h-[36px] px-2.5 text-xs disabled:opacity-30 cursor-pointer"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Card vs List View Switcher */}
              <div
                style={{ backgroundColor: palette.bgCanvas, borderColor: palette.border }}
                className="inline-flex rounded-xl border p-1"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  style={{
                    backgroundColor: viewMode === 'cards' ? palette.accent : 'transparent',
                    color: viewMode === 'cards' ? palette.accentText : palette.inkMuted,
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-medium cursor-pointer"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  {t.foldersPage.cardView}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  style={{
                    backgroundColor: viewMode === 'list' ? palette.accent : 'transparent',
                    color: viewMode === 'list' ? palette.accentText : palette.inkMuted,
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-medium cursor-pointer"
                >
                  <List className="h-3.5 w-3.5" />
                  {t.foldersPage.listView}
                </button>
              </div>
            </div>
          </div>

          {/* Filter, Search & Sort Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5"
                style={{ color: palette.inkMuted }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.foldersPage.searchPlaceholder}
                style={{
                  backgroundColor: palette.bgInput,
                  borderColor: palette.borderInput,
                  color: palette.inkPrimary,
                }}
                className="w-full min-h-[38px] rounded-xl border pl-8 pr-3 text-xs focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as 'all' | StudyPass)}
                aria-label="Stage filter"
                style={{
                  backgroundColor: palette.bgInput,
                  borderColor: palette.borderInput,
                  color: palette.inkPrimary,
                }}
                className="min-h-[38px] max-w-full rounded-xl border px-2.5 text-xs font-medium focus:outline-none"
              >
                <option value="all">{t.practice.allStages}</option>
                <option value="pass1">Stage 1</option>
                <option value="pass2">Stage 2</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as 'all' | 'unpracticed' | 'practiced' | 'needsNotion'
                  )
                }
                aria-label="Status filter"
                style={{
                  backgroundColor: palette.bgInput,
                  borderColor: palette.borderInput,
                  color: palette.inkPrimary,
                }}
                className="min-h-[38px] max-w-full rounded-xl border px-2.5 text-xs font-medium focus:outline-none"
              >
                <option value="all">{t.foldersPage.statusAll}</option>
                <option value="unpracticed">{t.foldersPage.statusUnpracticed}</option>
                <option value="practiced">{t.foldersPage.statusPracticed}</option>
                <option value="needsNotion">{t.foldersPage.statusNeedsNotion}</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ChunkSortBy)}
                aria-label={t.shelf.sortLabel}
                style={{
                  backgroundColor: palette.bgInput,
                  borderColor: palette.borderInput,
                  color: palette.inkPrimary,
                }}
                className="min-h-[38px] max-w-full rounded-xl border px-2.5 text-xs font-medium focus:outline-none"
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
          </div>

          {folderChunks.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: palette.inkMuted }}>
              {t.foldersPage.emptyFolder}
            </div>
          ) : viewMode === 'cards' ? (
            /* Full-width balanced card layout (clean header + full-width body + compact footer bar) */
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {folderChunks.map((item, idx) => {
                const tileColor = palette.spineColors[idx % palette.spineColors.length];
                return (
                  <div
                    key={item.id}
                    style={{ backgroundColor: palette.bgCanvas, borderColor: palette.border }}
                    className="flex flex-col justify-between gap-3 rounded-2xl border p-4"
                  >
                    <div className="space-y-2 min-w-0">
                      {/* Header: Metadata + compact Practice action */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 text-[11px] leading-snug" style={{ color: palette.inkMuted }}>
                          <span>{item.pass === 'pass1' ? 'Stage 1' : 'Stage 2'}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{item.sourceLabel}</span>
                          {item.needsNotion && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span style={{ color: palette.accent }} className="font-semibold">
                                {item.exportedToNotion
                                  ? t.foldersPage.notionDoneLabel
                                  : t.foldersPage.notionFlagLabel}
                              </span>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onPracticeChunk(item.id)}
                          style={{ backgroundColor: tileColor }}
                          aria-label={`${t.widget.practiceNow}: ${item.chunk}`}
                          className="min-h-[30px] inline-flex items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold text-white hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <PenLine className="h-3 w-3" />
                          <span>{t.widget.practiceNow}</span>
                        </button>
                      </div>

                      {/* Full-width Word + IPA + POS */}
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                        <span className="font-editorial text-xl font-semibold leading-snug break-words">
                          {item.chunk}
                        </span>
                        {(item.ipa || item.posCefr) && (
                          <span className="text-[11px]" style={{ color: palette.inkMuted }}>
                            {item.ipa && <span className="font-mono">{item.ipa}</span>}
                            {item.ipa && item.posCefr && <span className="mx-1.5" aria-hidden="true">·</span>}
                            {item.posCefr && <span className="font-medium">{item.posCefr}</span>}
                          </span>
                        )}
                      </div>

                      {/* Full-width Sentence */}
                      <div className="text-xs sm:text-[13px] leading-relaxed" style={{ color: palette.inkPrimary }}>
                        {item.contextBefore}
                        <strong className="underline underline-offset-2">{item.chunk}</strong>
                        {item.contextAfter}
                      </div>

                      {/* Full-width Definitions */}
                      <div className="space-y-1 text-xs">
                        <div className="font-semibold leading-snug" style={{ color: palette.inkPrimary }}>
                          {item.meaning}
                        </div>
                        {item.shortMeaningEn && (
                          <div className="text-[11px] leading-relaxed" style={{ color: palette.inkMuted }}>
                            <span className="font-medium">{t.foldersPage.shortMeaningEnLabel}</span>{' '}
                            {item.shortMeaningEn}
                          </div>
                        )}
                        {item.fullDefEn && item.fullDefEn !== item.shortMeaningEn && (
                          <div className="text-[11px] leading-relaxed opacity-85" style={{ color: palette.inkMuted }}>
                            <span className="font-medium">{t.foldersPage.fullDefEnLabel}</span>{' '}
                            {item.fullDefEn}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Footer: Audio buttons + Trash */}
                    <div
                      className="flex items-center justify-between gap-2 border-t pt-2.5"
                      style={{ borderColor: palette.border }}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakPhrase(item.chunk)}
                          aria-label={t.widget.listenWord}
                          style={{ borderColor: palette.border, color: palette.inkPrimary }}
                          className="min-h-[32px] inline-flex items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium hover:opacity-80 whitespace-nowrap cursor-pointer"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>{t.widget.listenWord}</span>
                        </button>
                        {hasDistinctSentence(item) && (
                          <button
                            type="button"
                            onClick={() => speakPhrase(getFullSentence(item))}
                            aria-label={t.widget.listenSentence}
                            style={{ borderColor: palette.border, color: palette.inkPrimary }}
                            className="min-h-[32px] inline-flex items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium hover:opacity-80 whitespace-nowrap cursor-pointer"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            <span>{t.widget.listenSentence}</span>
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteChunk(item.id)}
                        aria-label={`Delete ${item.chunk}`}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-rose-700 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Clean List View */
            <div style={{ borderColor: palette.border }} className="divide-y">
              {folderChunks.map((item) => (
                <div
                  key={item.id}
                  className="py-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-editorial text-base font-semibold">{item.chunk}</span>
                      {item.ipa && (
                        <span className="font-mono text-[11px]" style={{ color: palette.inkMuted }}>
                          {item.ipa}
                        </span>
                      )}
                      {item.posCefr && (
                        <span className="text-[11px] font-medium" style={{ color: palette.inkMuted }}>
                          · {item.posCefr}
                        </span>
                      )}
                      <span className="text-xs" style={{ color: palette.inkMuted }}>
                        · {item.pass === 'pass1' ? 'Stage 1' : 'Stage 2'} · {item.meaning}
                        {item.needsNotion && (
                          <span style={{ color: palette.accent }} className="font-semibold">
                            {' '}·{' '}
                            {item.exportedToNotion
                              ? t.foldersPage.notionDoneLabel
                              : t.foldersPage.notionFlagLabel}
                          </span>
                        )}
                      </span>
                    </div>
                    {item.shortMeaningEn && (
                      <div className="text-[11px]" style={{ color: palette.inkMuted }}>
                        <span className="font-medium">{t.foldersPage.shortMeaningEnLabel}</span>{' '}
                        {item.shortMeaningEn}
                        {item.fullDefEn && item.fullDefEn !== item.shortMeaningEn && (
                          <span className="opacity-80"> · {item.fullDefEn}</span>
                        )}
                      </div>
                    )}
                    <div className="text-xs" style={{ color: palette.inkMuted }}>
                      {item.contextBefore}
                      <span className="font-medium" style={{ color: palette.inkPrimary }}>
                        {item.chunk}
                      </span>
                      {item.contextAfter}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => speakPhrase(item.chunk)}
                      className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg border text-[11px] font-medium hover:opacity-80 whitespace-nowrap cursor-pointer"
                      style={{ borderColor: palette.border }}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>{t.widget.listenWord}</span>
                    </button>
                    {hasDistinctSentence(item) && (
                      <button
                        type="button"
                        onClick={() => speakPhrase(getFullSentence(item))}
                        className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg border text-[11px] font-medium hover:opacity-80 whitespace-nowrap cursor-pointer"
                        style={{ borderColor: palette.border }}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{t.widget.listenSentence}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onPracticeChunk(item.id)}
                      style={{ backgroundColor: palette.accent, color: palette.accentText }}
                      className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      <PenLine className="h-3.5 w-3.5" />
                      <span>{t.widget.practiceNow}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteChunk(item.id)}
                      className="min-h-[34px] px-2 text-stone-400 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit / Create Folder Modal */}
      {(isCreating || editingFolder) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleSaveModal}
            style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
            className="w-full max-w-md rounded-3xl border p-6 shadow-xl space-y-4 backdrop-blur-xl"
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: palette.border }}>
              <h3 className="font-editorial text-lg font-semibold">
                {isCreating ? t.foldersPage.newFolder : t.foldersPage.editFolder}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsCreating(false);
                  setEditingFolder(null);
                }}
                className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: palette.inkMuted }}>
                {t.foldersPage.folderName}
              </label>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                required
                style={{ backgroundColor: palette.bgCanvas, borderColor: palette.border, color: palette.inkPrimary }}
                className="w-full min-h-[42px] rounded-xl border px-3 text-sm focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: palette.inkMuted }}>
                {t.foldersPage.folderTag}
              </label>
              <input
                type="text"
                value={formTag}
                onChange={(e) => setFormTag(e.target.value)}
                style={{ backgroundColor: palette.bgCanvas, borderColor: palette.border, color: palette.inkPrimary }}
                className="w-full min-h-[42px] rounded-xl border px-3 text-sm focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: palette.inkMuted }}>
                {t.foldersPage.folderPattern}
              </label>
              <div className="grid grid-cols-5 gap-2">
                {PATTERNS.map((pat) => (
                  <button
                    key={pat}
                    type="button"
                    onClick={() => setFormPattern(pat)}
                    style={{
                      backgroundColor: formPattern === pat ? palette.accent : palette.bgSoft,
                      color: formPattern === pat ? palette.accentText : palette.inkPrimary,
                    }}
                    className="min-h-[36px] rounded-lg text-[11px] font-medium capitalize cursor-pointer"
                  >
                    {pat}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium" style={{ color: palette.inkMuted }}>
                {t.foldersPage.folderImageLabel}
              </label>
              <div className="flex items-center gap-2">
                <label
                  style={{ borderColor: palette.border }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium cursor-pointer hover:bg-stone-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {t.foldersPage.uploadImage}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
                {formImageUrl && (
                  <button
                    type="button"
                    onClick={() => setFormImageUrl('')}
                    className="text-xs underline cursor-pointer"
                    style={{ color: palette.inkMuted }}
                  >
                    {t.foldersPage.clearImage}
                  </button>
                )}
              </div>
              <input
                type="url"
                value={formImageUrl.startsWith('data:') ? '' : formImageUrl}
                onChange={(e) => setFormImageUrl(e.target.value)}
                placeholder={t.foldersPage.imageUrlPlaceholder}
                style={{ borderColor: palette.border }}
                className="w-full min-h-[40px] rounded-xl border px-3 text-xs focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsCreating(false);
                  setEditingFolder(null);
                }}
                className="min-h-[42px] px-4 text-xs font-medium cursor-pointer"
                style={{ color: palette.inkMuted }}
              >
                {t.foldersPage.cancel}
              </button>
              <button
                type="submit"
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
                className="min-h-[42px] rounded-xl px-5 text-xs font-semibold cursor-pointer"
              >
                {t.foldersPage.saveFolder}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
