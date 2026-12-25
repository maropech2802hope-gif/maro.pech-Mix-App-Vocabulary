export type StudyPass = 'pass1' | 'pass2';
export type PracticeMode = 'typing' | 'mcq' | 'dictation' | 'en_mcq' | 'vi_typing';
export type AppTab = 'shelf' | 'folders' | 'practice' | 'progress' | 'bridge';
export type AppLanguage = 'vi' | 'en';
export type ThemePresetId = 'sage' | 'espresso' | 'plum' | 'slate';
export type ColorMode = 'light' | 'dark';
export type BgOverlayMode = 'original' | 'frosted';
export type BgTextTone = 'auto' | 'white' | 'dark';
export type SpeechAccent = 'auto' | 'en-US' | 'en-GB' | 'en-AU';
export type VoiceGender = 'auto' | 'female' | 'male';
export type ShelfDisplayMode = 'spines' | 'grid' | 'bricks' | 'fan';
export type ChunkSortBy = 'newest' | 'az' | 'needsReview' | 'practiced';
export type ProgressPeriod = 'week' | 'month' | 'quarter' | 'year';
export type SrsRating = 'again' | 'hard' | 'good' | 'easy';
export type FolderPatternId = 'solid' | 'stripes' | 'gingham' | 'dots' | 'waves';
export type FolderSortBy = 'newest' | 'oldest' | 'az' | 'chunks' | 'custom';

export interface VocabFolder {
  id: string;
  name: string;
  tag: string; // Larger topic tag grouping multiple folders
  description: string;
  accentHex: string;
  pattern: FolderPatternId;
  coverImageUrl?: string;
  createdAt?: number;
}

export interface ChunkItem {
  id: string;
  folderId: string;
  chunk: string;
  contextBefore: string;
  contextAfter: string;
  meaning: string;
  usageNote: string;
  topic: string;
  sourceLabel: string;
  pass: StudyPass;
  distractors: [string, string, string];
  colorHex: string;
  dateKey: string; // YYYY-MM-DD
  syncedToSheet: boolean;
  exportedToAnki: boolean;
  exportedToNotion?: boolean;
  needsNotion?: boolean;
  notionReason?: string;
  kindleBook?: string;
  ipa?: string;
  posCefr?: string;
  shortMeaningEn?: string;
  fullDefEn?: string;
  practicedCount: number;
  lastRating?: SrsRating;
  ratingHistory?: Record<SrsRating, number>;
}

export interface KindleParsedCandidate {
  id: string;
  chunk: string;
  contextBefore: string;
  contextAfter: string;
  fullUsage: string;
  meaning: string;
  bookTitle: string;
  author?: string;
  pageOrLoc?: string;
  userNote?: string;
  dateKey: string;
  pass: StudyPass;
  needsNotion: boolean;
  notionReason?: string;
  sourceKind: 'vocab_db' | 'clippings' | 'text';
  isDuplicate: boolean;
  selected: boolean;
}

export interface BridgeConfig {
  sheetWebhookUrl: string;
  notionPageUrl: string;
  ankiDeckPass1: string;
  ankiDeckPass2: string;
  ankiNoteType: string;
}

export interface DailyActivityEntry {
  practiced: number;
  again: number;
  hard: number;
  good: number;
  easy: number;
  studyMinutes?: number;
}

export interface AppSettings {
  language: AppLanguage;
  theme: ThemePresetId;
  colorMode: ColorMode;
  dailyGoal: number;
  dailyPracticeGoal?: number;
  shelfDisplayMode: ShelfDisplayMode;
  shelfMaxItems: number;
  customBgUrl?: string;
  customBgMode: BgOverlayMode;
  customBgTextTone?: BgTextTone;
  speechAccent?: SpeechAccent;
  speechGender?: VoiceGender;
  speechVoiceUri?: string;
  speechRate?: number;
}

export type VstepSkill = 'speaking' | 'listening' | 'reading' | 'writing';
export type VstepPart1Key = 'personal' | 'pref' | 'past' | 'opinion' | 'future';

export interface VstepQuestionItem {
  key: VstepPart1Key;
  labelVi: string;
  labelEn: string;
  question: string;
  map: string;
  sample: string;
}

export interface VstepTopic {
  id: string;
  title: string;
  skillTag: string;
  theme: string;
  topic: string;
  mainVocab: string[];
  mainChunking: string[];
  questions: VstepQuestionItem[];
  sourceUrl?: string;
  createdAt: string;
}

