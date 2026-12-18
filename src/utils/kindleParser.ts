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
  if (!usage) {
    return { contextBefore: 'Seen in context: ', contextAfter: '.' };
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

function makeExistingKeySet(existingChunks: ChunkItem[]): Set<string> {
  return new Set(existingChunks.map((c) => c.chunk.trim().toLowerCase()));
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
  const existingKeys = makeExistingKeySet(existingChunks);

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
      const isDuplicate = existingKeys.has(target.toLowerCase());

      out.push({
        id: `kdb-${Date.now()}-${index}`,
        chunk: target,
        contextBefore,
        contextAfter,
        fullUsage: usage || target,
        meaning: stem && stem.toLowerCase() !== target.toLowerCase()
          ? `${stem} · ${language === 'vi' ? 'Từ điển Kindle' : 'Kindle lookup'}`
          : language === 'vi'
          ? 'Tra từ trong Kindle Vocabulary Builder'
          : 'Kindle Vocabulary Builder lookup',
        bookTitle,
        author,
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

  const existingKeys = makeExistingKeySet(existingChunks);
  const out: KindleParsedCandidate[] = [];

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

    const dateMatch = metaLine.match(/Added on\s+(.+)$/i);
    const dateKey = dateMatch ? parseLooseDate(dateMatch[1]) : '2026-12-17';

    const words = content.split(/\s+/).filter(Boolean);
    // If highlight is concise (<= 5 words), keep full highlight as chunk; otherwise keep first 4 words as chunk anchor and flag long passage/grammar for Notion
    const isShortChunk = words.length <= 5;
    const chunkAnchor = isShortChunk
      ? content.replace(/[.,!?;:"'()]+$/g, '')
      : words.slice(0, 4).join(' ').replace(/[.,!?;:"'()]+$/g, '');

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

    const isDuplicate = existingKeys.has(chunkAnchor.toLowerCase());

    out.push({
      id: `kclip-${Date.now()}-${index}`,
      chunk: chunkAnchor,
      contextBefore,
      contextAfter,
      fullUsage: content,
      meaning: needsNotion
        ? language === 'vi'
          ? 'Highlight câu dài / ngữ pháp (Notion)'
          : 'Long highlight / structure (Notion)'
        : language === 'vi'
        ? 'Highlight cụm từ Kindle'
        : 'Kindle phrase highlight',
      bookTitle,
      author,
      dateKey,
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
  const existingKeys = makeExistingKeySet(existingChunks);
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
    const isDuplicate = existingKeys.has(chunk.toLowerCase());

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
