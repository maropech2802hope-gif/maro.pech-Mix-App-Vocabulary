import { AppLanguage, ChunkItem, KindleParsedCandidate } from '../types/vocab';

const GRAMMAR_PATTERNS = [
  /\b(had it not been|were it not for|should you need|notwithstanding|inasmuch as|albeit|lest|provided that|no sooner\b.*\bthan|hardly\b.*\bwhen|scarcely\b.*\bwhen|not only\b.*\bbut also|so\s+\w+\s+that)\b/i,
  /[;—]/,
];

export function classifyForNotion(
  chunkText: string,
  fullUsage: string,
  language: AppLanguage
): { needsNotion: boolean; notionReason?: string } {
  const usageWords = fullUsage.trim().split(/\s+/).filter(Boolean).length;
  const chunkWords = chunkText.trim().split(/\s+/).filter(Boolean).length;
  const sentenceMarks = (fullUsage.match(/[.!?]+/g) || []).length;

  if (fullUsage.length >= 210 || usageWords >= 36 || sentenceMarks >= 2) {
    return {
      needsNotion: true,
      notionReason:
        language === 'vi'
          ? 'Đoạn văn dài (nên lưu & phân tích ở Notion)'
          : 'Long passage (best unpacked in Notion)',
    };
  }

  if (chunkWords >= 6) {
    return {
      needsNotion: true,
      notionReason:
        language === 'vi'
          ? 'Cấu trúc / cụm câu dài'
          : 'Long clause / multi-part structure',
    };
  }

  if (GRAMMAR_PATTERNS.some((re) => re.test(fullUsage))) {
    return {
      needsNotion: true,
      notionReason:
        language === 'vi'
          ? 'Chứa cấu trúc ngữ pháp đáng ghi chú'
          : 'Contains notable grammar pattern',
    };
  }

  return { needsNotion: false };
}

function splitChunkInContext(chunk: string, fullUsage: string): {
  contextBefore: string;
  contextAfter: string;
} {
  const cleanChunk = chunk.trim();
  const usage = fullUsage.trim();
  if (!usage || usage.toLowerCase() === cleanChunk.toLowerCase()) {
    return { contextBefore: '', contextAfter: '' };
  }
  const escaped = cleanChunk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const idx = usage.search(new RegExp(escaped, 'i'));
  if (idx !== -1) {
    return {
      contextBefore: usage.slice(0, idx),
      contextAfter: usage.slice(idx + cleanChunk.length),
    };
  }
  return {
    contextBefore: `${usage} (`,
    contextAfter: ')',
  };
}

function timestampToDateKey(ts: unknown): string {
  const num = Number(ts);
  if (!Number.isFinite(num) || num <= 0) return '2026-12-17';
  const ms = num < 10_000_000_000 ? num * 1000 : num;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '2026-12-17';
  return d.toISOString().slice(0, 10);
}

function parseLooseDate(raw: string): string {
  const isoMatch = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return isoMatch[0];
  const parsed = Date.parse(raw.replace(/^[A-Za-z]+,\s*/, ''));
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return '2026-12-17';
}

function makeExistingLookup(existingChunks: ChunkItem[]) {
  const byChunk = new Map<string, ChunkItem>();
  for (const c of existingChunks) {
    byChunk.set(c.chunk.trim().toLowerCase(), c);
  }
  return byChunk;
}

function isBareWordSentence(existing: ChunkItem): boolean {
  const full = `${existing.contextBefore}${existing.chunk}${existing.contextAfter}`.trim();
  return full.toLowerCase() === existing.chunk.trim().toLowerCase() || full.length <= existing.chunk.trim().length + 4;
}

export async function parseKindleVocabDb(
  buffer: ArrayBuffer,
  existingChunks: ChunkItem[],
  language: AppLanguage
): Promise<KindleParsedCandidate[]> {
  const sqlModule = await import('sql.js');
  const initSqlJs =
    typeof sqlModule.default === 'function'
      ? sqlModule.default
      : (sqlModule as unknown as typeof sqlModule.default);
  const SQL = await initSqlJs({
    locateFile: (file: string) => `/${file}`,
  });

  const db = new SQL.Database(new Uint8Array(buffer));
  const existingMap = makeExistingLookup(existingChunks);

  try {
    const query = `
      SELECT
        WORDS.word AS word,
        WORDS.stem AS stem,
        LOOKUPS.usage AS usage,
        LOOKUPS.timestamp AS ts,
        BOOK_INFO.title AS book_title,
        BOOK_INFO.authors AS authors
      FROM LOOKUPS
      JOIN WORDS ON LOOKUPS.word_key = WORDS.id
      LEFT JOIN BOOK_INFO ON LOOKUPS.book_key = BOOK_INFO.id
      ORDER BY LOOKUPS.timestamp DESC
    `;
    const res = db.exec(query);
    if (!res.length) return [];

    const cols = res[0].columns;
    const rows = res[0].values;
    const colIdx = (name: string) => cols.indexOf(name);

    const seenInFile = new Set<string>();
    const out: KindleParsedCandidate[] = [];

    rows.forEach((row, index) => {
      const word = String(row[colIdx('word')] ?? '').trim();
      const stem = String(row[colIdx('stem')] ?? '').trim();
      const usage = String(row[colIdx('usage')] ?? '').trim();
      const ts = row[colIdx('ts')];
      const bookTitle =
        String(row[colIdx('book_title')] ?? '').trim() || 'Kindle Reading';
      const author = String(row[colIdx('authors')] ?? '').trim() || undefined;

      const target = word || stem;
      if (!target) return;
      const dedupeKey = `${target.toLowerCase()}::${bookTitle.toLowerCase()}`;
      if (seenInFile.has(dedupeKey)) return;
      seenInFile.add(dedupeKey);

      const { contextBefore, contextAfter } = splitChunkInContext(target, usage);
      const { needsNotion, notionReason } = classifyForNotion(
        target,
        usage || target,
        language
      );
      const existing = existingMap.get(target.toLowerCase());
      const hasBetterSentence = Boolean(existing && isBareWordSentence(existing) && usage.length > target.length + 8);
      const isDuplicate = Boolean(existing && !hasBetterSentence);

      out.push({
        id: `kdb-${Date.now()}-${index}`,
        chunk: target,
        contextBefore,
        contextAfter,
        fullUsage: usage || target,
        meaning: stem && stem.toLowerCase() !== target.toLowerCase()
          ? `${stem} · ${language === 'vi' ? 'Từ gốc Kindle' : 'Kindle stem'}`
          : language === 'vi'
          ? 'Tra từ trong Kindle Vocabulary Builder'
          : 'Kindle Vocabulary Builder lookup',
        bookTitle,
        author,
        pageOrLoc: 'Kindle Vocabulary Builder (vocab.db)',
        dateKey: timestampToDateKey(ts),
        pass: needsNotion ? 'pass2' : target.split(/\s+/).length <= 2 && usage.length < 120 ? 'pass1' : 'pass2',
        needsNotion,
        notionReason,
        sourceKind: 'vocab_db',
        isDuplicate,
        selected: !isDuplicate,
      });
    });

    return out;
  } finally {
    db.close();
  }
}

interface ParsedMetaInfo {
  isNote: boolean;
  page?: string;
  locStart?: number;
  locEnd?: number;
  pageOrLoc: string;
  dateKey: string;
}

function parseClipMeta(metaLine: string): ParsedMetaInfo {
  const isNote = /\b(Note|Ghi chú)\b/i.test(metaLine);
  const pageMatch = metaLine.match(/(?:page|trang|p\.)\s*(\d+)/i);
  const locMatch = metaLine.match(/(?:Location|Loc\.?|Vị trí)\s*(\d+)(?:-(\d+))?/i);
  const dateMatch = metaLine.match(/Added on\s+(.+)$/i);

  const page = pageMatch ? pageMatch[1] : undefined;
  const locStart = locMatch ? Number(locMatch[1]) : undefined;
  const locEnd = locMatch ? Number(locMatch[2] ?? locMatch[1]) : undefined;
  const parts: string[] = [];
  if (page) parts.push(`p.${page}`);
  if (locStart !== undefined) {
    parts.push(locEnd && locEnd !== locStart ? `Loc ${locStart}-${locEnd}` : `Loc ${locStart}`);
  }
  return {
    isNote,
    page,
    locStart,
    locEnd,
    pageOrLoc: parts.join(' · '),
    dateKey: dateMatch ? parseLooseDate(dateMatch[1]) : '2026-12-17',
  };
}

export function parseKindleClippings(
  text: string,
  existingChunks: ChunkItem[],
  language: AppLanguage
): KindleParsedCandidate[] {
  const blocks = text
    .replace(/^\uFEFF/, '')
    .split(/={5,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const existingMap = makeExistingLookup(existingChunks);

  interface RawClip {
    index: number;
    bookTitle: string;
    author?: string;
    meta: ParsedMetaInfo;
    content: string;
    attachedNote?: string;
  }

  const highlights: RawClip[] = [];
  const notes: RawClip[] = [];

  blocks.forEach((block, index) => {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return;

    const headerLine = lines[0];
    const metaLine = lines[1];
    if (/bookmark/i.test(metaLine)) return;

    const content = lines.slice(2).join(' ').trim();
    if (!content) return;

    const authorMatch = headerLine.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    const bookTitle = (authorMatch ? authorMatch[1] : headerLine).trim() || 'Kindle Clippings';
    const author = authorMatch ? authorMatch[2].trim() : undefined;
    const meta = parseClipMeta(metaLine);

    const clip: RawClip = { index, bookTitle, author, meta, content };
    if (meta.isNote) {
      notes.push(clip);
    } else {
      highlights.push(clip);
    }
  });

  // Pair Kindle Notes with matching Highlights (same book + same page or nearby location)
  const unmatchedNotes: RawClip[] = [];
  for (const note of notes) {
    const match = highlights.find((h) => {
      if (h.bookTitle.toLowerCase() !== note.bookTitle.toLowerCase()) return false;
      if (note.meta.locStart !== undefined && h.meta.locStart !== undefined) {
        const end = h.meta.locEnd ?? h.meta.locStart;
        return note.meta.locStart >= h.meta.locStart - 15 && note.meta.locStart <= end + 15;
      }
      if (note.meta.page && h.meta.page) {
        return note.meta.page === h.meta.page;
      }
      return false;
    });
    if (match) {
      match.attachedNote = match.attachedNote
        ? `${match.attachedNote} · ${note.content}`
        : note.content;
    } else {
      unmatchedNotes.push(note);
    }
  }

  const allClips = [...highlights, ...unmatchedNotes].sort((a, b) => a.index - b.index);
  const out: KindleParsedCandidate[] = [];

  allClips.forEach((clip) => {
    const { content, bookTitle, author, meta, attachedNote, index } = clip;
    const words = content.split(/\s+/).filter(Boolean);
    const isShortChunk = words.length <= 5;
    const chunkAnchor = isShortChunk
      ? content.replace(/[.,!?;:"'()”]+$/g, '').replace(/^[“"]+/, '')
      : words.slice(0, 4).join(' ').replace(/[.,!?;:"'()”]+$/g, '').replace(/^[“"]+/, '');

    const { contextBefore, contextAfter } = splitChunkInContext(chunkAnchor, content);
    const autoCheck = classifyForNotion(content, content, language);
    const needsNotion = !isShortChunk || autoCheck.needsNotion;
    const notionReason =
      autoCheck.notionReason ??
      (!isShortChunk
        ? language === 'vi'
          ? 'Câu / đoạn highlight dài từ Kindle'
          : 'Long highlight / grammar sentence from Kindle'
        : undefined);

    const existing = existingMap.get(chunkAnchor.toLowerCase());
    const hasNewInfo = Boolean(
      existing &&
        ((isBareWordSentence(existing) && content.length > chunkAnchor.length + 8) ||
          (attachedNote && !existing.usageNote.includes(attachedNote)))
    );
    const isDuplicate = Boolean(existing && !hasNewInfo);

    out.push({
      id: `kclip-${Date.now()}-${index}`,
      chunk: chunkAnchor,
      contextBefore,
      contextAfter,
      fullUsage: content,
      meaning: attachedNote
        ? attachedNote
        : needsNotion
          ? language === 'vi'
            ? 'Highlight câu dài / ngữ pháp (Notion)'
            : 'Long highlight / structure (Notion)'
          : language === 'vi'
            ? 'Highlight cụm từ Kindle'
            : 'Kindle phrase highlight',
      bookTitle,
      author,
      pageOrLoc: meta.pageOrLoc || undefined,
      userNote: attachedNote || (meta.isNote ? content : undefined),
      dateKey: meta.dateKey,
      pass: needsNotion ? 'pass2' : 'pass1',
      needsNotion,
      notionReason,
      sourceKind: 'clippings',
      isDuplicate,
      selected: !isDuplicate,
    });
  });

  return out;
}

export function parseKindleCsvOrLines(
  text: string,
  existingChunks: ChunkItem[],
  language: AppLanguage
): KindleParsedCandidate[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const existingMap = makeExistingLookup(existingChunks);
  const out: KindleParsedCandidate[] = [];

  lines.forEach((line, idx) => {
    if (idx === 0 && /^(word|chunk|phrase)/i.test(line)) return;
    const sep = line.includes('\t') ? '\t' : line.includes('|') ? '|' : ',';
    const parts = line.split(sep).map((s) => s.trim().replace(/^"|"$/g, ''));
    const chunk = parts[0];
    if (!chunk) return;
    const usage = parts[1] || chunk;
    const bookTitle = parts[2] || 'Kindle Reading';
    const meaning =
      parts[3] ||
      (language === 'vi' ? 'Đồng bộ từ Kindle' : 'Synced from Kindle');
    const dateKey = parts[4] && /^\d{4}-\d{2}-\d{2}/.test(parts[4]) ? parts[4].slice(0, 10) : '2026-12-17';

    const { contextBefore, contextAfter } = splitChunkInContext(chunk, usage);
    const { needsNotion, notionReason } = classifyForNotion(chunk, usage, language);
    const existing = existingMap.get(chunk.toLowerCase());
    const hasBetterSentence = Boolean(existing && isBareWordSentence(existing) && usage.length > chunk.length + 8);
    const isDuplicate = Boolean(existing && !hasBetterSentence);

    out.push({
      id: `ktxt-${Date.now()}-${idx}`,
      chunk,
      contextBefore,
      contextAfter,
      fullUsage: usage,
      meaning,
      bookTitle,
      dateKey,
      pass: needsNotion ? 'pass2' : 'pass1',
      needsNotion,
      notionReason,
      sourceKind: 'text',
      isDuplicate,
      selected: !isDuplicate,
    });
  });

  return out;
}

export function buildSampleKindleWeeklyBatch(
  existingChunks: ChunkItem[],
  language: AppLanguage
): KindleParsedCandidate[] {
  const fmtDate = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().slice(0, 10);
  };

  const sampleClippings = `The Midnight Library (Matt Haig)
- Your Highlight on page 42 | Added on ${fmtDate(3)}

silver lining
==========
The Midnight Library (Matt Haig)
- Your Highlight on page 87 | Added on ${fmtDate(2)}

Had it not been for that quiet regret, she would never have realized how many parallel lives were branching out from a single ordinary choice; every decision carried an unseen weight.
==========
Atomic Habits (James Clear)
- Your Highlight on page 118 | Added on ${fmtDate(1)}

compound effect
==========
Atomic Habits (James Clear)
- Your Highlight on page 154 | Added on ${fmtDate(0)}

plateau of latent potential
==========
Tomorrow, and Tomorrow, and Tomorrow (Gabrielle Zevin)
- Your Highlight on page 203 | Added on ${fmtDate(0)}

Not only did the collaboration mend their unspoken distance, but it also gave them a shared grammar for building worlds where failure was merely a draft.
==========`;

  const parsed = parseKindleClippings(sampleClippings, existingChunks, language);
  // Enhance first short sample sentences with realistic novel usage context
  return parsed.map((item) => {
    if (item.chunk.toLowerCase() === 'silver lining') {
      return {
        ...item,
        contextBefore: 'Even in the quietest library, she tried to find the ',
        contextAfter: ' behind her regrets.',
        fullUsage: 'Even in the quietest library, she tried to find the silver lining behind her regrets.',
        meaning: language === 'vi' ? 'tia hy vọng trong hoàn cảnh khó khăn' : 'hopeful side of a tough situation',
      };
    }
    if (item.chunk.toLowerCase() === 'compound effect') {
      return {
        ...item,
        contextBefore: 'Small daily reading habits build a remarkable ',
        contextAfter: ' over a single year.',
        fullUsage: 'Small daily reading habits build a remarkable compound effect over a single year.',
        meaning: language === 'vi' ? 'hiệu ứng tích lũy theo thời gian' : 'cumulative impact of small habits',
      };
    }
    if (item.chunk.toLowerCase() === 'plateau of latent potential') {
      return {
        ...item,
        contextBefore: 'Most people quit while crossing the ',
        contextAfter: ' before breakthroughs become visible.',
        fullUsage: 'Most people quit while crossing the plateau of latent potential before breakthroughs become visible.',
        meaning: language === 'vi' ? 'ngưỡng tích tụ tiềm ẩn trước khi bứt phá' : 'delay before habits show visible results',
      };
    }
    return item;
  });
}
