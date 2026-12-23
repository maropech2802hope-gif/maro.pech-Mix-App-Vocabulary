import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Send,
  Upload,
} from 'lucide-react';
import { ThemePalette } from '../data/themes';
import { TRANSLATIONS } from '../i18n/translations';
import {
  AppLanguage,
  BridgeConfig,
  ChunkItem,
  KindleParsedCandidate,
  SrsRating,
  VocabFolder,
} from '../types/vocab';
import {
  buildSampleKindleWeeklyBatch,
  parseKindleClippings,
  parseKindleCsvOrLines,
  parseKindleVocabDb,
} from '../utils/kindleParser';
import { GuideAboutView } from './GuideAboutView';
import { PWAInstallButton } from './PWAInstallButton';

interface PlatformBridgeViewProps {
  chunks: ChunkItem[];
  folders: VocabFolder[];
  config: BridgeConfig;
  language: AppLanguage;
  palette: ThemePalette;
  initialSubTab?: 'sync' | 'guide';
  onUpdateConfig: (next: BridgeConfig) => void;
  onMarkAllSyncedSheet: () => void;
  onMarkAllExportedAnki: () => void;
  onMarkFlaggedExportedNotion: (exportedIds?: string[]) => void;
  onImportFromSheet: (rows: Array<ChunkItem & { folderTag?: string }>) => void;
  onImportFromNotion: (rows: Array<ChunkItem & { folderTag?: string }>) => {
    added: number;
    updated: number;
    createdFolders: number;
  };
  onImportKindleBatch: (items: KindleParsedCandidate[]) => void;
}

function extractNotionPageId(rawUrl: string): string | null {
  const cleaned = rawUrl.trim();
  if (!cleaned) return null;
  const dashed = cleaned.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  if (dashed) return dashed[1].toLowerCase();
  const compact = cleaned.match(/([0-9a-f]{32})(?:[?#]|$|\s)/i) || cleaned.match(/([0-9a-f]{32})/i);
  if (!compact) return null;
  const h = compact[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const APPS_SCRIPT_SNIPPET = `var HEADERS = [
  "ID", "Date", "Chunk", "Context Sentence", "Meaning",
  "Usage & Notes", "Folder", "Folder Tag", "Stage",
  "Practiced", "Last Rating", "Notion Flag", "Source",
  "IPA", "POS & CEFR", "Short Meaning (EN)", "Full Definition (EN)"
];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("✨ maro.pech")
    .addItem("🔍 Tự điền nhanh 25 dòng trống (theo ngữ cảnh)", "menuEnrich25")
    .addItem("⚡ Tự điền 60 dòng trống tiếp theo", "menuEnrich60")
    .addItem("🎯 Phân tích lại dòng đang bôi đen (theo ngữ cảnh)", "menuReEnrichSelection")
    .addItem("🧠 Phân tích lại cụm 2+ từ (25 dòng / lần)", "menuReEnrichPhrases")
    .addItem("🚀 Tự động chạy ngầm đến hết 100%", "menuStartAutoLoop")
    .addItem("⏹️ Dừng chạy ngầm", "menuStopAutoLoop")
    .addItem("🔄 Tạo / kiểm tra 17 cột chuẩn", "setupSheet")
    .addToUi();
}

function menuEnrich25() { runEnrichToast(25, {}); }
function menuEnrich60() { runEnrichToast(60, {}); }
function menuReEnrichSelection() { runEnrichToast(30, { selectedOnly: true, force: true }); }
function menuReEnrichPhrases() { runEnrichToast(25, { multiWordOnly: true, force: true }); }

function runEnrichToast(limit, options) {
  var res = enrichSheetRows(limit, options || {});
  var modeLabel = res.usedGemini ? "AI ngữ cảnh (Gemini)" : "Wiktionary + dịch theo ngữ cảnh";
  SpreadsheetApp.getActiveSpreadsheet().toast(
    "Đã cập nhật " + res.enriched + " dòng bằng " + modeLabel + " (còn " + res.remaining + " dòng).",
    "maro.pech",
    7
  );
}

function menuStartAutoLoop() {
  menuStopAutoLoop(true);
  var res = enrichSheetRows(60, {});
  if (res.remaining > 0) {
    ScriptApp.newTrigger("autoEnrichStep").timeBased().everyMinutes(1).create();
    SpreadsheetApp.getActiveSpreadsheet().toast(
      "Đã điền 60 dòng! Đã bật chạy ngầm mỗi phút cho " + res.remaining + " dòng còn lại — tự dừng khi xong.",
      "maro.pech",
      8
    );
  } else {
    SpreadsheetApp.getActiveSpreadsheet().toast("Hoàn tất 100%! Không còn dòng trống.", "maro.pech", 6);
  }
}

function autoEnrichStep() {
  var res = enrichSheetRows(60, {});
  if (res.remaining <= 0) {
    menuStopAutoLoop(true);
  }
}

function menuStopAutoLoop(silent) {
  ScriptApp.getProjectTriggers().forEach(function(tr) {
    if (tr.getHandlerFunction() === "autoEnrichStep") {
      ScriptApp.deleteTrigger(tr);
    }
  });
  if (!silent) {
    SpreadsheetApp.getActiveSpreadsheet().toast("Đã tắt tự động chạy ngầm.", "maro.pech", 4);
  }
}

function setupSheet() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  ensureHeaders(sheet);
  try {
    var token = PropertiesService.getScriptProperties().getProperty("NOTION_TOKEN") || "";
    UrlFetchApp.fetch("https://api.notion.com/v1/users/me", {
      method: "get",
      muteHttpExceptions: true,
      headers: token ? { "Authorization": "Bearer " + token, "Notion-Version": "2022-06-28" } : {}
    });
  } catch (err) {}
}

function ensureHeaders(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
    return;
  }
  var lastCol = sheet.getLastColumn();
  if (lastCol < HEADERS.length) {
    for (var c = lastCol + 1; c <= HEADERS.length; c++) {
      sheet.getRange(1, c).setValue(HEADERS[c - 1]).setFontWeight("bold");
    }
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function isPlaceholderMeaning(m) {
  var s = String(m || "").trim().toLowerCase();
  if (!s) return true;
  return s.indexOf("highlight cụm từ kindle") === 0 ||
    s.indexOf("highlight câu dài") === 0 ||
    s.indexOf("tra từ trong kindle") === 0 ||
    s.indexOf("kindle vocabulary builder") === 0 ||
    s.indexOf("kindle phrase highlight") === 0 ||
    s.indexOf("long highlight") === 0 ||
    s.indexOf("đồng bộ từ kindle") === 0 ||
    s.indexOf("synced from kindle") === 0 ||
    s.indexOf("added in notion") === 0 ||
    s.indexOf("from google sheet") === 0 ||
    /từ gốc kindle|kindle stem/i.test(s);
}

function upsertSheetRows(sheet, items) {
  ensureHeaders(sheet);
  var values = sheet.getDataRange().getValues();
  var indexByKey = {};
  for (var r = 1; r < values.length; r++) {
    var rowId = String(values[r][0] || "").trim();
    var rowChunk = String(values[r][2] || "").trim().toLowerCase();
    var rowFolder = String(values[r][6] || "").trim().toLowerCase();
    if (rowId) indexByKey["id:" + rowId] = r;
    if (rowChunk) indexByKey["cf:" + rowChunk + "::" + rowFolder] = r;
  }
  items.forEach(function(it) {
    var rIdx = indexByKey["id:" + (it.id || "")];
    if (rIdx === undefined) {
      rIdx = indexByKey["cf:" + String(it.chunk || "").trim().toLowerCase() + "::" + String(it.topic || "").trim().toLowerCase()];
    }
    var existingRow = rIdx !== undefined ? values[rIdx] : null;
    var existingMeaning = existingRow ? String(existingRow[4] || "").trim() : "";
    var finalMeaning = it.meaning || "";
    if (existingMeaning && !isPlaceholderMeaning(existingMeaning) && isPlaceholderMeaning(finalMeaning)) {
      finalMeaning = existingMeaning;
    }
    var row = [
      it.id || "",
      it.dateKey || "",
      it.chunk || "",
      it.sentence || "",
      finalMeaning,
      it.usage || "",
      it.topic || "General",
      it.folderTag || "General",
      it.pass || "pass1",
      Number(it.practicedCount || 0),
      it.lastRating || "",
      it.notionStatus || "",
      it.sourceLabel || "",
      it.ipa || (existingRow ? existingRow[13] || "" : ""),
      it.posCefr || (existingRow ? existingRow[14] || "" : ""),
      it.shortMeaningEn || (existingRow ? existingRow[15] || "" : ""),
      it.fullDefEn || (existingRow ? existingRow[16] || "" : "")
    ];
    if (rIdx !== undefined) {
      sheet.getRange(rIdx + 1, 1, 1, HEADERS.length).setValues([row]);
    } else {
      sheet.appendRow(row);
    }
  });
}

function posToVi(pos) {
  var p = String(pos || "").toLowerCase();
  if (p === "noun") return "Danh từ";
  if (p === "verb") return "Động từ";
  if (p === "adjective") return "Tính từ";
  if (p === "adverb") return "Trạng từ";
  if (p === "preposition") return "Giới từ";
  if (p === "conjunction") return "Liên từ";
  return p || "Cụm từ";
}

function estimateCefr(phrase, defLen) {
  var clean = String(phrase || "").trim().toLowerCase();
  var words = clean.split(/\\s+/);
  if (words.length >= 3) return "B2-C1";
  var len = clean.length;
  if (len <= 5 && defLen < 60) return "B1";
  if (len >= 11 || /(osity|acious|aneous|mble|quish|phany|tude|scent|cynic|antagon|dispar|sanct)/.test(clean)) return "C1";
  if (len >= 8) return "B2";
  return "B1";
}

function simplifyDefA2B1(def) {
  var s = String(def || "").trim();
  if (!s) return "";
  s = s.replace(/\\s*\\([^)]*\\)/g, "").split(";")[0].trim();
  var words = s.split(/\\s+/);
  if (words.length > 13) s = words.slice(0, 13).join(" ") + "...";
  return s;
}

function candidateStems(word) {
  var w = String(word || "").toLowerCase().replace(/[^a-z'-]/g, "");
  if (!w) return [];
  var list = [w];
  if (/ies$/.test(w)) list.push(w.replace(/ies$/, "y"));
  if (/ied$/.test(w)) list.push(w.replace(/ied$/, "y"));
  if (/ing$/.test(w)) {
    list.push(w.replace(/ing$/, ""));
    list.push(w.replace(/ing$/, "e"));
  }
  if (/ed$/.test(w)) {
    list.push(w.replace(/ed$/, ""));
    list.push(w.replace(/ed$/, "e"));
  }
  if (/ly$/.test(w)) list.push(w.replace(/ly$/, ""));
  if (/es$/.test(w)) list.push(w.replace(/es$/, ""));
  if (/s$/.test(w) && w.length > 3) list.push(w.replace(/s$/, ""));
  var uniq = [];
  list.forEach(function(item) {
    if (item && item.length >= 2 && uniq.indexOf(item) === -1) uniq.push(item);
  });
  return uniq.slice(0, 3);
}

var PHRASAL_PARTICLES = [
  "on", "onto", "off", "up", "out", "down", "in", "into", "over",
  "through", "with", "for", "from", "to", "away", "back", "after",
  "against", "across", "around", "about", "by", "at"
];

function stripHtmlTags(s) {
  return String(s || "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\\s+/g, " ").trim();
}

function expandChunkInSentence(chunk, sentence) {
  var clean = String(chunk || "").replace(/[“”".,!?;:()]+/g, "").trim();
  var sent = String(sentence || "").trim();
  if (!clean || !sent) return clean;
  var esc = clean.replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&");
  var re = new RegExp("\\\\b" + esc + "\\\\s+([a-zA-Z]+)\\\\b", "i");
  var m = sent.match(re);
  if (m && m[1]) {
    var nextWord = m[1].toLowerCase();
    if (PHRASAL_PARTICLES.indexOf(nextWord) !== -1) {
      return clean + " " + nextWord;
    }
  }
  return clean;
}

function isLikelyPhrasalVerb(phrase) {
  var parts = String(phrase || "").trim().toLowerCase().split(/\\s+/);
  if (parts.length < 2 || parts.length > 4) return false;
  return PHRASAL_PARTICLES.indexOf(parts[parts.length - 1]) !== -1;
}

function scoreDefinitionForContext(defText, exampleText, chunk, contextPattern, sentence) {
  var hay = (String(defText || "") + " " + String(exampleText || "")).toLowerCase();
  var sent = String(sentence || "").toLowerCase();
  var ctxPat = String(contextPattern || "").toLowerCase();
  var chunkLower = String(chunk || "").toLowerCase();
  var score = 0;

  // Strongly reward definitions whose wording/examples match the trailing preposition in context (e.g. "rub off on")
  var extraParts = ctxPat.replace(chunkLower, "").trim().split(/\\s+/).filter(Boolean);
  extraParts.forEach(function(p) {
    var pre = new RegExp("\\\\b" + p + "\\\\b");
    if (pre.test(hay)) score += 6;
    if (new RegExp("\\\\b" + chunkLower.replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&") + "\\\\s+" + p + "\\\\b").test(hay)) {
      score += 8;
    }
  });

  // Reward overlap with non-stopword context tokens
  var stop = { the:1, a:1, an:1, and:1, or:1, to:1, of:1, in:1, on:1, at:1, for:1, is:1, are:1, was:1, were:1, be:1, been:1, it:1, he:1, she:1, they:1, we:1, you:1, me:1, him:1, her:1, them:1, this:1, that:1 };
  sent.replace(/[^a-z\\s]/g, " ").split(/\\s+/).forEach(function(tok) {
    if (tok.length >= 4 && !stop[tok] && chunkLower.indexOf(tok) === -1 && hay.indexOf(tok) !== -1) {
      score += 2;
    }
  });

  // When context uses a person pronoun after "on/with/to", prefer figurative/interpersonal senses
  if (/\\b(on|with|to|from|for)\\s+(me|him|her|them|us|you|someone|somebody)\\b/i.test(sentence)) {
    if (/(influence|trait|habit|quality|attitude|manner|person|someone|somebody|character|personality|transfer|pass|affect|contagious)/i.test(hay)) {
      score += 7;
    }
    if (/(clean|erase|remove|friction|surface|stain|dirt|cloth)/i.test(hay)) {
      score -= 4;
    }
  }
  return score;
}

function fetchWiktionaryContextInfo(queries, chunk, contextPattern, sentence) {
  var headers = { "User-Agent": "maro-pech-vocab-app/1.0 (Google Apps Script)" };
  for (var q = 0; q < queries.length; q++) {
    var slug = String(queries[q] || "").trim().replace(/\\s+/g, "_");
    if (!slug) continue;
    try {
      var res = UrlFetchApp.fetch("https://en.wiktionary.org/api/rest_v1/page/definition/" + encodeURIComponent(slug), {
        muteHttpExceptions: true,
        headers: headers
      });
      if (res.getResponseCode() !== 200) continue;
      var data = JSON.parse(res.getContentText() || "{}");
      var enEntries = data && data.en;
      if (!Array.isArray(enEntries) || !enEntries.length) continue;

      var best = null;
      for (var e = 0; e < enEntries.length; e++) {
        var entry = enEntries[e];
        var pos = String(entry.partOfSpeech || "");
        var defs = entry.definitions || [];
        for (var d = 0; d < defs.length; d++) {
          var defObj = defs[d];
          var defTxt = stripHtmlTags(defObj.definition || "");
          if (!defTxt || defTxt.length < 6) continue;
          var exTxt = "";
          if (Array.isArray(defObj.examples) && defObj.examples.length) {
            exTxt = stripHtmlTags(defObj.examples[0]);
          } else if (Array.isArray(defObj.parsedExamples) && defObj.parsedExamples.length) {
            exTxt = stripHtmlTags(defObj.parsedExamples[0].example || "");
          }
          var sc = scoreDefinitionForContext(defTxt, exTxt, chunk, contextPattern, sentence);
          // Slight boost for matching the more specific expanded pattern (e.g. "rub off on")
          if (slug.indexOf("_") !== -1) sc += 3;
          if (!best || sc > best.score) {
            best = { score: sc, pos: pos, fullDefEn: defTxt, queryUsed: queries[q] };
          }
        }
      }
      if (best) return best;
    } catch (err) {}
  }
  return null;
}

function fetchFreeDictInfo(chunk, sentence, usageNote) {
  var clean = String(chunk || "").replace(/[“”".,!?;:()]+/g, "").trim();
  var contextPattern = expandChunkInSentence(clean, sentence);
  var words = clean.split(/\\s+/).filter(Boolean);
  var isMultiWord = words.length >= 2;
  var ipa = "";
  var posVi = "";
  var fullDefEn = "";
  var shortEn = "";
  var matchedPattern = contextPattern !== clean ? contextPattern : clean;
  var contextBlob = [sentence || "", usageNote || ""].join(" ");

  // 1. For multi-word chunks/phrasal verbs, query Wiktionary FIRST with expanded pattern (e.g. "rub off on", then "rub off").
  // NEVER drop trailing particles to look up only the first word (avoids turning "rub off" into "rub" = "chà xát").
  var wikiQueries = [];
  if (contextPattern.toLowerCase() !== clean.toLowerCase()) wikiQueries.push(contextPattern.toLowerCase());
  wikiQueries.push(clean.toLowerCase());
  if (!isMultiWord && words[0]) {
    candidateStems(words[0]).forEach(function(st) {
      if (wikiQueries.indexOf(st) === -1) wikiQueries.push(st);
    });
  }

  var wikiMatch = fetchWiktionaryContextInfo(wikiQueries, clean, contextPattern, contextBlob);
  if (wikiMatch) {
    fullDefEn = wikiMatch.fullDefEn;
    shortEn = simplifyDefA2B1(fullDefEn);
    posVi = isLikelyPhrasalVerb(wikiMatch.queryUsed || clean)
      ? "Cụm động từ"
      : (isMultiWord && /verb/i.test(wikiMatch.pos) ? "Cụm động từ" : posToVi(wikiMatch.pos));
    matchedPattern = wikiMatch.queryUsed || clean;
  }

  // 2. Query dictionaryapi.dev ONLY for exact full phrase (or single-word stems) — never strip words off a phrasal verb.
  try {
    var dictQueries = isMultiWord ? [contextPattern.toLowerCase(), clean.toLowerCase()] : candidateStems(words[0] || "");
    var seenQ = {};
    for (var q = 0; q < dictQueries.length; q++) {
      var dq = dictQueries[q];
      if (!dq || seenQ[dq]) continue;
      seenQ[dq] = true;
      var res = UrlFetchApp.fetch("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(dq), { muteHttpExceptions: true });
      if (res.getResponseCode() !== 200) continue;
      var arr = JSON.parse(res.getContentText() || "[]");
      var entry = arr[0];
      if (!entry) continue;
      if (!ipa) {
        ipa = entry.phonetic || "";
        if (!ipa && entry.phonetics) {
          for (var i = 0; i < entry.phonetics.length; i++) {
            if (entry.phonetics[i].text) { ipa = entry.phonetics[i].text; break; }
          }
        }
      }
      if (!fullDefEn && entry.meanings && entry.meanings.length) {
        var bestDict = null;
        for (var mIdx = 0; mIdx < entry.meanings.length; mIdx++) {
          var m = entry.meanings[mIdx];
          var defs = m.definitions || [];
          for (var dIdx = 0; dIdx < defs.length; dIdx++) {
            var dText = String(defs[dIdx].definition || "").trim();
            var dEx = String(defs[dIdx].example || "").trim();
            var sc = scoreDefinitionForContext(dText, dEx, clean, contextPattern, contextBlob);
            if (!bestDict || sc > bestDict.score) {
              bestDict = { score: sc, pos: m.partOfSpeech, fullDefEn: dText };
            }
          }
        }
        if (bestDict) {
          fullDefEn = bestDict.fullDefEn;
          shortEn = simplifyDefA2B1(fullDefEn);
          posVi = isLikelyPhrasalVerb(clean) ? "Cụm động từ" : posToVi(bestDict.pos);
        }
      }
      if (fullDefEn && ipa) break;
    }
  } catch (err) {}

  // 3. Context-aware Vietnamese translation:
  // If we matched a real English definition for the phrase in context, translate THAT definition so phrasal verbs don't translate literally!
  var meaningVi = "";
  try {
    if (isMultiWord && shortEn) {
      meaningVi = LanguageApp.translate(shortEn, "en", "vi");
    } else if (contextPattern !== clean) {
      meaningVi = LanguageApp.translate(contextPattern + " (in: " + String(sentence || "").slice(0, 120) + ")", "en", "vi");
      meaningVi = String(meaningVi || "").split("(")[0].trim();
    } else {
      meaningVi = LanguageApp.translate(clean, "en", "vi");
    }
    if (!shortEn && meaningVi && meaningVi.toLowerCase() !== clean.toLowerCase()) {
      shortEn = LanguageApp.translate(meaningVi, "vi", "en");
    }
  } catch (err) {}

  var finalPos = posVi || (isLikelyPhrasalVerb(clean) ? "Cụm động từ" : (isMultiWord ? "Cụm từ" : "Từ vựng"));
  var cefr = estimateCefr(matchedPattern || clean, fullDefEn.length);
  return {
    ipa: ipa,
    posCefr: finalPos + " · " + cefr,
    shortMeaningEn: shortEn || "Contextual / idiomatic expression",
    fullDefEn: fullDefEn ? (matchedPattern !== clean ? "[" + matchedPattern + "] " : "") + fullDefEn : "",
    meaningVi: meaningVi || clean
  };
}

function enrichBatchWithGemini(batch, apiKey) {
  var prompt = [
    "You are an expert English-Vietnamese lexicographer helping a learner reading novels and articles.",
    "STRICT CONTEXT RULE: Never translate word-by-word or in isolation.",
    "For every item, READ the full 'sentence', 'usageNote', and 'topic' FIRST to identify the exact contextual sense, phrasal verb, prepositional verb, idiom, or collocation (for example, 'rub off' inside \\"They're hoping he'll rub off on me.\\" operates as 'rub off on somebody' -> Vietnamese: 'ảnh hưởng / truyền sang (tính cách, thói quen) cho ai đó', POS: 'Cụm động từ · B2', NOT literal 'chà xát').",
    "If 'contextPattern' shows a trailing particle/preposition (like 'rub off on'), explain that exact usage pattern in this sentence.",
    "Return ONLY a JSON array of objects with exact keys:",
    "- index (number, matching input index)",
    "- ipa (string: IPA for the FULL chunk/phrase, never just the first word)",
    "- posCefr (string: accurate Vietnamese POS for this exact contextual role + CEFR, e.g. 'Cụm động từ · B2', 'Thành ngữ · C1', 'Tính từ · B2')",
    "- shortMeaningEn (string: concise definition written using ONLY simple A2-B1 English words, strictly matching the meaning in this sentence)",
    "- fullDefEn (string: clear English dictionary definition matching this exact contextual sense; include pattern prefix like '[rub off on sb]' when helpful)",
    "- meaningVi (string: natural, accurate Vietnamese meaning matching this exact context sentence)",
    "Input: " + JSON.stringify(batch)
  ].join("\\n");
  var url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(apiKey);
  var res = UrlFetchApp.fetch(url, {
    method: "post",
    muteHttpExceptions: true,
    contentType: "application/json",
    payload: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" }
    })
  });
  if (res.getResponseCode() >= 300) return null;
  var json = JSON.parse(res.getContentText() || "{}");
  var txt = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts && json.candidates[0].content.parts[0] ? json.candidates[0].content.parts[0].text : "[]";
  return JSON.parse(txt);
}

function enrichSheetRows(limit, options) {
  var opts = options || {};
  var force = Boolean(opts.force);
  var selectedOnly = Boolean(opts.selectedOnly);
  var multiWordOnly = Boolean(opts.multiWordOnly);
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  ensureHeaders(sheet);
  var values = sheet.getDataRange().getValues();
  var maxCount = Number(limit || 25);

  var selStart = -1;
  var selEnd = -1;
  if (selectedOnly) {
    try {
      var activeRange = sheet.getActiveRange();
      if (activeRange) {
        selStart = Math.max(1, activeRange.getRow() - 1);
        selEnd = activeRange.getLastRow() - 1;
      }
    } catch (err) {}
  }

  var candidates = [];
  for (var r = 1; r < values.length; r++) {
    if (selectedOnly && (r < selStart || r > selEnd)) continue;
    var chunk = String(values[r][2] || "").trim();
    if (!chunk) continue;
    var words = chunk.split(/\\s+/).filter(Boolean);
    if (multiWordOnly && words.length < 2) continue;

    var sentence = String(values[r][3] || "").trim();
    var meaning = String(values[r][4] || "").trim();
    var usageNote = String(values[r][5] || "").trim();
    var topic = String(values[r][6] || "").trim();
    var posCefr = String(values[r][14] || "").trim();
    var shortEn = String(values[r][15] || "").trim();
    var needsFill = isPlaceholderMeaning(meaning) || !posCefr || !shortEn;
    if (force || needsFill) {
      candidates.push({
        rowIdx: r,
        chunk: chunk,
        contextPattern: expandChunkInSentence(chunk, sentence),
        sentence: sentence,
        usageNote: usageNote,
        topic: topic,
        meaning: meaning
      });
    }
  }

  var slice = candidates.slice(0, maxCount);
  var geminiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY") || "";
  var geminiMap = {};
  if (geminiKey && slice.length > 0) {
    try {
      for (var g = 0; g < slice.length; g += 12) {
        var sub = slice.slice(g, g + 12).map(function(it, idx) {
          return {
            index: g + idx,
            chunk: it.chunk,
            contextPattern: it.contextPattern,
            sentence: it.sentence,
            usageNote: it.usageNote,
            topic: it.topic
          };
        });
        var aiRes = enrichBatchWithGemini(sub, geminiKey);
        if (Array.isArray(aiRes)) {
          aiRes.forEach(function(item) { geminiMap[item.index] = item; });
        }
      }
    } catch (err) {}
  }

  var enriched = 0;
  slice.forEach(function(item, idx) {
    var info = geminiMap[idx] || fetchFreeDictInfo(item.chunk, item.sentence, item.usageNote);
    var rNum = item.rowIdx + 1;
    var currentRow = values[item.rowIdx];
    var nextMeaning = force
      ? (info.meaningVi || currentRow[4] || "")
      : (isPlaceholderMeaning(item.meaning) && info.meaningVi ? info.meaningVi : (currentRow[4] || info.meaningVi || ""));
    sheet.getRange(rNum, 5).setValue(nextMeaning);
    sheet.getRange(rNum, 14, 1, 4).setValues([[
      force ? (info.ipa || "") : (currentRow[13] || info.ipa || ""),
      force ? (info.posCefr || currentRow[14] || "") : (currentRow[14] || info.posCefr || ""),
      force ? (info.shortMeaningEn || currentRow[15] || "") : (currentRow[15] || info.shortMeaningEn || ""),
      force ? (info.fullDefEn || "") : (currentRow[16] || info.fullDefEn || "")
    ]]);
    enriched += 1;
  });

  return {
    status: "ok",
    enriched: enriched,
    remaining: Math.max(0, candidates.length - slice.length),
    usedGemini: Boolean(geminiKey)
  };
}

function formatNotionUuid(raw) {
  var h = String(raw || "").replace(/[^0-9a-fA-F]/g, "").slice(0, 32).toLowerCase();
  if (h.length !== 32) return "";
  return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
}

function notionFetch(path, method, payload) {
  var token = PropertiesService.getScriptProperties().getProperty("NOTION_TOKEN") || "";
  if (!token) {
    throw new Error("Missing NOTION_TOKEN in Apps Script -> Project Settings -> Script Properties.");
  }
  var opts = {
    method: method || "get",
    muteHttpExceptions: true,
    headers: {
      "Authorization": "Bearer " + token,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json"
    }
  };
  if (payload) opts.payload = JSON.stringify(payload);
  var res = UrlFetchApp.fetch("https://api.notion.com/v1" + path, opts);
  var code = res.getResponseCode();
  var data = {};
  try { data = JSON.parse(res.getContentText() || "{}"); } catch (err) {}
  if (code >= 300) {
    throw new Error(data.message || ("Notion HTTP " + code));
  }
  return data;
}

function listNotionChildren(blockId) {
  var all = [];
  var cursor = "";
  do {
    var qs = "/blocks/" + blockId + "/children?page_size=100" + (cursor ? "&start_cursor=" + encodeURIComponent(cursor) : "");
    var res = notionFetch(qs, "get");
    if (res.results && res.results.length) {
      all = all.concat(res.results);
    }
    cursor = res.has_more ? res.next_cursor : "";
  } while (cursor);
  return all;
}

function normalizeKey(s) {
  return String(s || "")
    .replace(/^[📖📁📝✨•+\\-\\s]+/, "")
    .trim()
    .toLowerCase();
}

function richTextInfo(rt) {
  if (!rt || !rt.length) return { text: "", firstBold: false };
  var text = rt.map(function(r) { return r.plain_text || ""; }).join("");
  var firstNonEmpty = null;
  for (var i = 0; i < rt.length; i++) {
    if ((rt[i].plain_text || "").trim()) {
      firstNonEmpty = rt[i];
      break;
    }
  }
  var firstBold = Boolean(firstNonEmpty && firstNonEmpty.annotations && firstNonEmpty.annotations.bold);
  return { text: text, firstBold: firstBold };
}

function extractLeadingPhrase(line) {
  var clean = String(line || "").split("\\n")[0].trim();
  clean = clean.replace(/^(\\*\\*|\\+|Vocab:|Từ:|Chunk:)\\s*/i, "");
  var sep = clean.match(/^(.{1,90}?)(?:\\*\\*)?(?:\\s+[—–-]\\s+|:\\s+|\\s*\\|\\s*)/);
  if (sep) return normalizeKey(sep[1]);
  return normalizeKey(clean.replace(/\\*\\*/g, ""));
}

function collectExistingNotionKeys(blocks) {
  var seenIds = {};
  var seenChunks = {};
  blocks.forEach(function(b) {
    var t = b.type;
    if (t === "table" && b.has_children) {
      var rows = listNotionChildren(b.id);
      rows.forEach(function(r) {
        if (r.table_row && r.table_row.cells && r.table_row.cells.length) {
          var firstCell = richTextInfo(r.table_row.cells[0]).text;
          var k = normalizeKey(firstCell);
          if (k) seenChunks[k] = true;
        }
      });
      return;
    }
    var holder = b[t];
    if (!holder || !holder.rich_text) return;
    var txt = richTextInfo(holder.rich_text).text;
    var idMatch = txt.match(/\\[id:([^\\]]+)\\]/);
    if (idMatch) seenIds[idMatch[1].trim()] = true;
    var phrase = extractLeadingPhrase(txt);
    if (phrase) seenChunks[phrase] = true;
  });
  return { seenIds: seenIds, seenChunks: seenChunks };
}

function buildNotionChunkBlock(it) {
  var stageLabel = it.pass === "pass2" ? "Stage 2" : "Stage 1";
  var chunkText = String(it.chunk || "").slice(0, 200);
  var meaningText = String(it.meaning || "").slice(0, 400);
  var sentenceText = String(it.sentence || "").slice(0, 600);
  var usageText = String(it.usage || "").slice(0, 400);
  var metaLine = "\\n[" + stageLabel + " · " + String(it.sourceLabel || "maro.pech").slice(0, 60) + " · id:" + String(it.id || "") + "]";
  var rt = [
    { type: "text", text: { content: chunkText }, annotations: { bold: true } },
    { type: "text", text: { content: meaningText ? " — " + meaningText : "" } }
  ];
  if (sentenceText) {
    rt.push({ type: "text", text: { content: "\\nContext: " + sentenceText }, annotations: { italic: true } });
  }
  if (usageText) {
    rt.push({ type: "text", text: { content: "\\nUsage: " + usageText } });
  }
  rt.push({ type: "text", text: { content: metaLine }, annotations: { color: "gray" } });
  return {
    object: "block",
    type: "bulleted_list_item",
    bulleted_list_item: { rich_text: rt }
  };
}

function pushNotionFolders(rootRaw, items) {
  var rootId = formatNotionUuid(rootRaw);
  if (!rootId) throw new Error("Invalid Notion root page ID/URL.");
  var rootChildren = listNotionChildren(rootId);
  var existingPages = {};
  rootChildren.forEach(function(b) {
    if (b.type === "child_page" && b.child_page && b.child_page.title) {
      existingPages[normalizeKey(b.child_page.title)] = b.id;
    }
  });

  var byFolder = {};
  (items || []).forEach(function(it) {
    var folderName = String(it.topic || "General").trim() || "General";
    if (!byFolder[folderName]) byFolder[folderName] = [];
    byFolder[folderName].push(it);
  });

  var createdPages = 0;
  var reusedPages = 0;
  var appended = 0;
  var skippedDuplicates = 0;

  Object.keys(byFolder).forEach(function(folderName) {
    var folderKey = normalizeKey(folderName);
    var pageId = existingPages[folderKey];
    var keys = { seenIds: {}, seenChunks: {} };

    if (!pageId) {
      var created = notionFetch("/pages", "post", {
        parent: { page_id: rootId },
        icon: { type: "emoji", emoji: "📖" },
        properties: {
          title: [{ type: "text", text: { content: folderName.slice(0, 120) } }]
        },
        children: [{
          object: "block",
          type: "callout",
          callout: {
            icon: { type: "emoji", emoji: "✨" },
            rich_text: [{
              type: "text",
              text: { content: "maro.pech Folder · Add new vocab below as: **chunk** — meaning | context sentence (or use a 2-4 col Table) to pull back to App, Sheet & Anki." }
            }]
          }
        }]
      });
      pageId = created.id;
      existingPages[folderKey] = pageId;
      createdPages += 1;
    } else {
      reusedPages += 1;
      var blocks = listNotionChildren(pageId);
      keys = collectExistingNotionKeys(blocks);
    }

    var toAppend = [];
    byFolder[folderName].forEach(function(it) {
      var idKey = String(it.id || "").trim();
      var chunkKey = normalizeKey(it.chunk);
      if (!chunkKey) return;
      if ((idKey && keys.seenIds[idKey]) || keys.seenChunks[chunkKey]) {
        skippedDuplicates += 1;
        return;
      }
      if (idKey) keys.seenIds[idKey] = true;
      keys.seenChunks[chunkKey] = true;
      toAppend.push(buildNotionChunkBlock(it));
    });

    for (var i = 0; i < toAppend.length; i += 80) {
      notionFetch("/blocks/" + pageId + "/children", "patch", {
        children: toAppend.slice(i, i + 80)
      });
      appended += Math.min(80, toAppend.length - i);
    }
  });

  return {
    status: "ok",
    createdPages: createdPages,
    reusedPages: reusedPages,
    appended: appended,
    skippedDuplicates: skippedDuplicates
  };
}

function parseVocabEntryFromText(rawText, firstBold, isTodo, folderName, childLines) {
  var text = String(rawText || "").trim();
  if (!text) return null;
  var lines = text.split("\\n").map(function(l) { return l.trim(); }).filter(Boolean);
  if (childLines && childLines.length) lines = lines.concat(childLines);
  var head = lines[0];

  var idMatch = text.match(/\\[id:([^\\]]+)\\]/);
  var isAppBlock = Boolean(idMatch) || lines.some(function(l) { return /^Context:/i.test(l); });
  var hasPrefix = /^(\\+|Vocab:|Từ:|Chunk:)\\s+/i.test(head);
  var cleanHead = head.replace(/^(\\+|Vocab:|Từ:|Chunk:)\\s+/i, "").replace(/\\*\\*/g, "").trim();

  var chunk = "";
  var meaning = "";
  var sentence = "";
  var usage = "";
  var pass = /\\bStage 1\\b/i.test(text) ? "pass1" : "pass2";

  if (cleanHead.indexOf("|") !== -1) {
    var parts = cleanHead.split("|").map(function(p) { return p.trim(); });
    var firstSplit = parts[0].match(/^(.+?)\\s+[—–-]\\s+(.+)$/);
    if (firstSplit) {
      chunk = firstSplit[1].trim();
      meaning = firstSplit[2].trim();
    } else {
      chunk = parts[0];
      meaning = parts[1] || "";
    }
    sentence = parts[2] || (firstSplit ? parts[1] : "");
    usage = parts[3] || "";
  } else {
    var sep = cleanHead.match(/^(.{1,80}?)(?:\\s+[—–-]\\s+|:\\s+)(.+)$/);
    if (sep) {
      chunk = sep[1].trim();
      meaning = sep[2].trim();
    } else if (hasPrefix || isTodo) {
      chunk = cleanHead;
    }
  }

  lines.slice(1).forEach(function(ln) {
    if (/^Context:/i.test(ln)) sentence = ln.replace(/^Context:\\s*/i, "").replace(/^["“]|["”]$/g, "").trim();
    else if (/^Usage:/i.test(ln)) usage = ln.replace(/^Usage:\\s*/i, "").trim();
    else if (/^Meaning:/i.test(ln) && !meaning) meaning = ln.replace(/^Meaning:\\s*/i, "").trim();
  });

  if (!chunk || chunk.length > 80) return null;
  if (!isAppBlock && !firstBold && !hasPrefix && !isTodo && cleanHead.indexOf("|") === -1) {
    var wordCount = chunk.split(/\\s+/).length;
    if (wordCount > 6 || !meaning) return null;
  }

  return {
    id: idMatch ? idMatch[1].trim() : "",
    chunk: chunk,
    sentence: sentence || chunk,
    meaning: meaning || "Added in Notion",
    usage: usage || ("Notion · " + folderName),
    topic: folderName,
    pass: pass
  };
}

function pullNotionFolders(rootRaw) {
  var rootId = formatNotionUuid(rootRaw);
  if (!rootId) throw new Error("Invalid Notion root page ID/URL.");
  var rootChildren = listNotionChildren(rootId);
  var items = [];
  var foldersCount = 0;

  rootChildren.forEach(function(cp) {
    if (cp.type !== "child_page" || !cp.child_page) return;
    foldersCount += 1;
    var folderName = String(cp.child_page.title || "Notion Notes").replace(/^[📖📁]\\s*/, "").trim() || "Notion Notes";
    var blocks = listNotionChildren(cp.id);
    var childFetchCount = 0;

    blocks.forEach(function(b) {
      var t = b.type;
      if (t === "table" && b.has_children) {
        var tRows = listNotionChildren(b.id);
        tRows.forEach(function(tr, rIdx) {
          if (!tr.table_row || !tr.table_row.cells || tr.table_row.cells.length < 2) return;
          var c0 = richTextInfo(tr.table_row.cells[0]).text.trim();
          var c1 = richTextInfo(tr.table_row.cells[1]).text.trim();
          var c2 = tr.table_row.cells[2] ? richTextInfo(tr.table_row.cells[2]).text.trim() : "";
          var c3 = tr.table_row.cells[3] ? richTextInfo(tr.table_row.cells[3]).text.trim() : "";
          if (rIdx === 0 && /^(chunk|word|term|từ|cụm)/i.test(c0)) return;
          if (!c0 || c0.length > 80) return;
          var c1LooksSentence = c2 && c1.toLowerCase().indexOf(c0.toLowerCase()) !== -1 && c1.length > c2.length;
          items.push({
            id: "",
            chunk: c0,
            meaning: (c1LooksSentence ? c2 : c1) || "Added in Notion",
            sentence: (c1LooksSentence ? c1 : c2) || c0,
            usage: c3 || ("Notion · " + folderName),
            topic: folderName,
            pass: "pass2"
          });
        });
        return;
      }

      if (["bulleted_list_item", "numbered_list_item", "to_do", "callout", "quote", "toggle", "paragraph"].indexOf(t) === -1) {
        return;
      }
      var holder = b[t];
      if (!holder || !holder.rich_text) return;
      var info = richTextInfo(holder.rich_text);
      if (!info.text || info.text.indexOf("maro.pech Folder ·") === 0) return;

      var childLines = [];
      if (b.has_children && info.text.indexOf("Context:") === -1 && childFetchCount < 25) {
        childFetchCount += 1;
        var sub = listNotionChildren(b.id);
        sub.forEach(function(sb) {
          var sh = sb[sb.type];
          if (sh && sh.rich_text) childLines.push(richTextInfo(sh.rich_text).text);
        });
      }

      var parsed = parseVocabEntryFromText(info.text, info.firstBold, t === "to_do", folderName, childLines);
      if (parsed) items.push(parsed);
    });
  });

  return {
    status: "ok",
    foldersCount: foldersCount,
    items: items
  };
}

function readNotionPropText(prop) {
  if (!prop) return "";
  var t = prop.type;
  if (t === "title") return (prop.title || []).map(function(x) { return x.plain_text || ""; }).join("").trim();
  if (t === "rich_text") return (prop.rich_text || []).map(function(x) { return x.plain_text || ""; }).join("").trim();
  if (t === "select") return prop.select ? String(prop.select.name || "").trim() : "";
  if (t === "status") return prop.status ? String(prop.status.name || "").trim() : "";
  if (t === "multi_select") return (prop.multi_select || []).map(function(x) { return x.name || ""; }).filter(Boolean).join(", ");
  if (t === "url") return String(prop.url || "").trim();
  return "";
}

function readNotionPropList(prop) {
  if (!prop) return [];
  var t = prop.type;
  if (t === "multi_select") return (prop.multi_select || []).map(function(x) { return String(x.name || "").trim(); }).filter(Boolean);
  if (t === "rich_text" || t === "title") {
    var txt = readNotionPropText(prop);
    return txt ? txt.split(/[,;|\\n]/).map(function(s) { return s.trim(); }).filter(Boolean) : [];
  }
  if (t === "relation") {
    var rels = (prop.relation || []).slice(0, 25);
    var titles = [];
    rels.forEach(function(r) {
      if (!r || !r.id) return;
      try {
        var rp = notionFetch("/pages/" + r.id, "get");
        var rProps = rp.properties || {};
        Object.keys(rProps).some(function(k) {
          if (rProps[k] && rProps[k].type === "title") {
            var name = readNotionPropText(rProps[k]);
            if (name) titles.push(name);
            return true;
          }
          return false;
        });
      } catch (err) {}
    });
    return titles;
  }
  return [];
}

function findPropByKey(props, keyName) {
  if (props[keyName]) return props[keyName];
  var target = String(keyName || "").toLowerCase();
  var found = null;
  Object.keys(props).some(function(k) {
    if (k.toLowerCase() === target) {
      found = props[k];
      return true;
    }
    return false;
  });
  return found;
}

function pullVstepNotionPage(pageRaw) {
  var pageId = formatNotionUuid(pageRaw);
  if (!pageId) throw new Error("Invalid Notion page URL or ID.");
  var page = notionFetch("/pages/" + pageId, "get");
  var props = page.properties || {};
  var title = "";
  Object.keys(props).some(function(k) {
    if (props[k] && props[k].type === "title") {
      title = readNotionPropText(props[k]);
      return true;
    }
    return false;
  });

  var defs = [
    { key: "personal", labelVi: "Cá nhân", labelEn: "Personal", prefix: "P1_Personal" },
    { key: "pref", labelVi: "Sở thích", labelEn: "Preference", prefix: "P1_Pref" },
    { key: "past", labelVi: "Quá khứ", labelEn: "Past", prefix: "P1_Past" },
    { key: "opinion", labelVi: "Quan điểm", labelEn: "Opinion", prefix: "P1_Opinion" },
    { key: "future", labelVi: "Tương lai", labelEn: "Future", prefix: "P1_Future" }
  ];

  var questions = defs.map(function(d) {
    return {
      key: d.key,
      labelVi: d.labelVi,
      labelEn: d.labelEn,
      question: readNotionPropText(findPropByKey(props, d.prefix + "_Q")),
      map: readNotionPropText(findPropByKey(props, d.prefix + "_Map")),
      sample: readNotionPropText(findPropByKey(props, d.prefix + "_Sample"))
    };
  }).filter(function(q) { return q.question || q.map || q.sample; });

  return {
    status: "ok",
    pageId: pageId,
    topic: {
      title: title || "VSTEP Notion Topic",
      skillTag: readNotionPropText(findPropByKey(props, "Skill")) || "Speaking",
      theme: readNotionPropText(findPropByKey(props, "Theme")) || "General",
      topic: readNotionPropText(findPropByKey(props, "Topic")) || title || "General",
      mainVocab: readNotionPropList(findPropByKey(props, "Main Vocab")),
      mainChunking: readNotionPropList(findPropByKey(props, "Main Chunking")),
      questions: questions
    }
  };
}

function updateVstepNotionSample(pageRaw, propName, newValue) {
  var pageId = formatNotionUuid(pageRaw);
  if (!pageId) throw new Error("Invalid Notion page URL or ID.");
  if (!propName) throw new Error("Missing property name.");
  var safeText = String(newValue || "").slice(0, 1950);
  var body = { properties: {} };
  body.properties[propName] = {
    rich_text: safeText ? [{ type: "text", text: { content: safeText } }] : []
  };
  notionFetch("/pages/" + pageId, "patch", body);
  return { status: "ok", pageId: pageId, property: propName };
}

function handleVstepVoiceTurn(payload) {
  var apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY") || "";
  if (!apiKey) {
    throw new Error("Thiếu GEMINI_API_KEY trong Apps Script → Project Settings → Script Properties (lấy miễn phí tại aistudio.google.com/apikey).");
  }
  var systemText = String(payload.systemInstruction || "You are a warm, concise VSTEP Speaking Part 1 examiner.").slice(0, 10000);
  var history = Array.isArray(payload.history) ? payload.history.slice(-8) : [];
  var contents = [];
  history.forEach(function(h) {
    if (!h || !h.text) return;
    contents.push({
      role: h.role === "ai" ? "model" : "user",
      parts: [{ text: String(h.text).slice(0, 1500) }]
    });
  });

  var userParts = [];
  if (payload.audioBase64 && payload.audioMimeType) {
    userParts.push({
      inlineData: {
        mimeType: String(payload.audioMimeType),
        data: String(payload.audioBase64)
      }
    });
    userParts.push({
      text: String(payload.promptText || "Listen carefully to the learner's audio (including real pronunciation, word endings, and tense). Return JSON with keys: userTranscript (exact words you heard) and aiReply (short natural spoken coaching response under 25-30 seconds to be read aloud, no markdown bullets).")
    });
  } else {
    userParts.push({
      text: String(payload.promptText || "Greet the learner warmly and ask the active VSTEP Part 1 question now. Return JSON with userTranscript (empty string) and aiReply (short natural spoken prompt).")
    });
  }
  contents.push({ role: "user", parts: userParts });

  var url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(apiKey);
  var res = UrlFetchApp.fetch(url, {
    method: "post",
    muteHttpExceptions: true,
    contentType: "application/json",
    payload: JSON.stringify({
      systemInstruction: {
        parts: [{
          text: systemText + "\\n\\nIMPORTANT OUTPUT FORMAT: Always return valid JSON object with EXACTLY two string fields: \\"userTranscript\\" (what the learner just spoke, or empty string if no audio was sent) and \\"aiReply\\" (plain spoken English/Vietnamese text ONLY, NO markdown asterisks or bullet lists, short and natural like a live phone tutor under 25-30 seconds)."
        }]
      },
      contents: contents,
      generationConfig: {
        responseMimeType: "application/json"
      }
    })
  });

  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code < 200 || code >= 300) {
    throw new Error("Gemini API lỗi (" + code + "): " + text.slice(0, 220));
  }
  var json = JSON.parse(text);
  var rawOut = (json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts && json.candidates[0].content.parts[0] && json.candidates[0].content.parts[0].text) || "";
  var parsed;
  try {
    parsed = JSON.parse(rawOut);
  } catch (err) {
    parsed = { userTranscript: "", aiReply: rawOut.trim() };
  }
  return {
    status: "ok",
    userTranscript: String(parsed.userTranscript || "").trim(),
    aiReply: String(parsed.aiReply || "").trim()
  };
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
      ensureHeaders(sheet);
      return jsonOut({ status: "ready" });
    }
    var payload = JSON.parse(e.postData.contents);
    if (Array.isArray(payload)) {
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
      upsertSheetRows(sheet, payload);
      return jsonOut({ status: "ok", count: payload.length });
    }
    if (payload && payload.action === "pushNotion") {
      return jsonOut(pushNotionFolders(payload.rootPageId, payload.items || []));
    }
    if (payload && payload.action === "updateVstepNotionSample") {
      return jsonOut(updateVstepNotionSample(payload.pageId, payload.propertyName, payload.value));
    }
    if (payload && payload.action === "vstepVoiceTurn") {
      return jsonOut(handleVstepVoiceTurn(payload));
    }
    if (payload && payload.action === "enrichSheet") {
      return jsonOut(enrichSheetRows(payload.limit || 25, {
        force: Boolean(payload.force),
        multiWordOnly: Boolean(payload.multiWordOnly)
      }));
    }
    return jsonOut({ status: "error", message: "Unknown POST action." });
  } catch (err) {
    return jsonOut({ status: "error", message: String(err && err.message ? err.message : err) });
  }
}

function doGet(e) {
  try {
    var action = e && e.parameter ? e.parameter.action : "";
    if (action === "pullNotion") {
      return jsonOut(pullNotionFolders(e.parameter.rootPageId || ""));
    }
    if (action === "pullVstepNotion") {
      return jsonOut(pullVstepNotionPage(e.parameter.pageId || ""));
    }
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    ensureHeaders(sheet);
    var rows = sheet.getDataRange().getValues();
    return jsonOut(rows.slice(1));
  } catch (err) {
    return jsonOut({ status: "error", message: String(err && err.message ? err.message : err) });
  }
}`;

const VALID_RATINGS: SrsRating[] = ['again', 'hard', 'good', 'easy'];

export const PlatformBridgeView: React.FC<PlatformBridgeViewProps> = ({
  chunks,
  folders,
  config,
  language,
  palette,
  initialSubTab = 'sync',
  onUpdateConfig,
  onMarkAllSyncedSheet,
  onMarkAllExportedAnki,
  onMarkFlaggedExportedNotion,
  onImportFromSheet,
  onImportFromNotion,
  onImportKindleBatch,
}) => {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<'sync' | 'guide'>(initialSubTab);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showAppsScript, setShowAppsScript] = useState(false);
  const [showNotionGuide, setShowNotionGuide] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<string | null>(null);
  const [notionStatus, setNotionStatus] = useState<string | null>(null);

  // Kindle Weekly Sync state
  const [kindleCandidates, setKindleCandidates] = useState<KindleParsedCandidate[]>([]);
  const [kindlePasteText, setKindlePasteText] = useState('');
  const [kindleRange, setKindleRange] = useState<'week' | 'month' | 'all'>('all');
  const [skipDupes, setSkipDupes] = useState(true);
  const [kindleError, setKindleError] = useState<string | null>(null);
  const [kindleSuccess, setKindleSuccess] = useState<string | null>(null);
  const [storageNote, setStorageNote] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          if (est.quota) {
            const usedMb = ((est.usage ?? 0) / (1024 * 1024)).toFixed(2);
            const quotaGb = (est.quota / (1024 * 1024 * 1024)).toFixed(1);
            setStorageNote(`${usedMb} MB / ${quotaGb} GB`);
          }
        })
        .catch(() => {});
    }
  }, [chunks.length]);

  const pendingSheet = chunks.filter((c) => !c.syncedToSheet);
  const pendingAnki = chunks.filter((c) => !c.exportedToAnki);
  const flaggedNotion = useMemo(
    () => chunks.filter((c) => c.needsNotion && !c.exportedToNotion),
    [chunks]
  );

  const visibleKindleCandidates = useMemo(() => {
    const now = Date.now();
    return kindleCandidates.filter((c) => {
      if (skipDupes && c.isDuplicate) return false;
      if (kindleRange === 'all') return true;
      const ts = Date.parse(c.dateKey);
      if (Number.isNaN(ts)) return true;
      const diffDays = (now - ts) / (1000 * 60 * 60 * 24);
      if (kindleRange === 'week') return diffDays <= 7;
      if (kindleRange === 'month') return diffDays <= 30;
      return true;
    });
  }, [kindleCandidates, kindleRange, skipDupes]);

  const selectedKindleCount = visibleKindleCandidates.filter((c) => c.selected).length;

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const buildSheetTsv = () => {
    const header = [
      'ID',
      'Date',
      'Chunk',
      'Context Sentence',
      'Meaning',
      'Usage & Notes',
      'Folder',
      'Folder Tag',
      'Stage',
      'Practiced',
      'Last Rating',
      'Notion Flag',
      'Source',
      'IPA',
      'POS & CEFR',
      'Short Meaning (EN)',
      'Full Definition (EN)',
    ].join('\t');
    const folderTagMap = new Map(folders.map((f) => [f.id, f.tag]));
    const rows = chunks.map((c) =>
      [
        c.id,
        c.dateKey,
        c.chunk,
        `${c.contextBefore}${c.chunk}${c.contextAfter}`,
        c.meaning,
        c.usageNote,
        c.topic,
        folderTagMap.get(c.folderId) ?? 'General',
        c.pass,
        String(c.practicedCount),
        c.lastRating ?? '',
        c.exportedToNotion ? 'DONE' : c.needsNotion ? 'YES' : '',
        c.sourceLabel,
        c.ipa ?? '',
        c.posCefr ?? '',
        c.shortMeaningEn ?? '',
        c.fullDefEn ?? '',
      ]
        .map((s) => String(s).replace(/\t|\n/g, ' '))
        .join('\t')
    );
    return [header, ...rows].join('\n');
  };

  const buildNotionMarkdown = (onlyFlagged = false) => {
    const list = onlyFlagged
      ? flaggedNotion.length > 0
        ? flaggedNotion
        : chunks.filter((c) => c.needsNotion)
      : chunks;
    return list
      .map((c) => {
        const flagTag = c.needsNotion ? ` · [${c.notionReason || t.foldersPage.notionFlagLabel}]` : '';
        return `- **${c.chunk}** (${c.topic} · ${c.pass === 'pass1' ? 'Stage 1' : 'Stage 2'}${flagTag})\n  - Context: "${c.contextBefore}**${c.chunk}**${c.contextAfter}"\n  - Usage: ${c.usageNote}`;
      })
      .join('\n');
  };

  const handleKindleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setKindleError(null);
    setKindleSuccess(null);
    try {
      const merged: KindleParsedCandidate[] = [];
      for (const file of files) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.db') || lower.endsWith('.sqlite')) {
          const buf = await file.arrayBuffer();
          const parsed = await parseKindleVocabDb(buf, chunks, language);
          merged.push(...parsed);
        } else {
          const text = await file.text();
          if (text.includes('==========')) {
            merged.push(...parseKindleClippings(text, chunks, language));
          } else {
            merged.push(...parseKindleCsvOrLines(text, chunks, language));
          }
        }
      }
      // If user selected both vocab.db and My Clippings.txt together, enrich bare Clippings entries with vocab.db full sentences
      const dbSentenceByWord = new Map<string, KindleParsedCandidate>();
      for (const item of merged) {
        if (item.sourceKind === 'vocab_db' && item.fullUsage.length > item.chunk.length + 6) {
          dbSentenceByWord.set(item.chunk.toLowerCase(), item);
        }
      }
      const deduped = new Map<string, KindleParsedCandidate>();
      for (const item of merged) {
        const k = item.chunk.trim().toLowerCase();
        const dbMatch = dbSentenceByWord.get(k);
        if (dbMatch && item.sourceKind === 'clippings') {
          const mergedItem: KindleParsedCandidate = {
            ...item,
            contextBefore: item.fullUsage.length <= item.chunk.length + 4 ? dbMatch.contextBefore : item.contextBefore,
            contextAfter: item.fullUsage.length <= item.chunk.length + 4 ? dbMatch.contextAfter : item.contextAfter,
            fullUsage: item.fullUsage.length <= item.chunk.length + 4 ? dbMatch.fullUsage : item.fullUsage,
          };
          deduped.set(k, mergedItem);
        } else if (!deduped.has(k)) {
          deduped.set(k, item);
        }
      }

      const finalParsed = Array.from(deduped.values());
      if (finalParsed.length === 0) {
        setKindleError(t.bridge.kindle.parseError);
      } else {
        setKindleCandidates(finalParsed);
      }
    } catch {
      setKindleError(t.bridge.kindle.parseError);
    } finally {
      e.target.value = '';
    }
  };

  const handleParsePastedKindle = () => {
    const raw = kindlePasteText.trim();
    if (!raw) return;
    setKindleError(null);
    setKindleSuccess(null);
    const parsed = raw.includes('==========')
      ? parseKindleClippings(raw, chunks, language)
      : parseKindleCsvOrLines(raw, chunks, language);
    if (parsed.length === 0) {
      setKindleError(t.bridge.kindle.parseError);
      return;
    }
    setKindleCandidates(parsed);
  };

  const handleLoadSampleKindle = () => {
    setKindleError(null);
    setKindleSuccess(null);
    setKindleRange('all');
    setKindleCandidates(buildSampleKindleWeeklyBatch(chunks, language));
  };

  const handleCommitKindleImport = () => {
    const toImport = visibleKindleCandidates.filter((c) => c.selected);
    if (toImport.length === 0) return;
    onImportKindleBatch(toImport);
    setKindleCandidates([]);
    setKindlePasteText('');
    setKindleSuccess(`${toImport.length} · ${t.bridge.kindle.importedMsg}`);
    setTimeout(() => setKindleSuccess(null), 4000);
  };

  const buildAnkiTypingTxt = (filter?: 'pass1' | 'pass2' | 'unexported') => {
    const list =
      filter === 'unexported'
        ? chunks.filter((c) => !c.exportedToAnki)
        : filter
          ? chunks.filter((c) => c.pass === filter)
          : chunks;
    return list
      .map((c) => {
        const front = `${c.contextBefore}[____]${c.contextAfter}<br><small>${c.meaning}</small>`;
        const choices = [c.chunk, ...c.distractors].join(' | ');
        const tags = `chunking ${c.pass} ${c.topic.toLowerCase().replace(/\s+/g, '-')}`;
        return [front, c.chunk, c.usageNote, choices, tags]
          .map((f) => f.replace(/\t|\n/g, ' '))
          .join('\t');
      })
      .join('\n');
  };

  const buildAnkiMobileUrl = (item: ChunkItem) => {
    const deck = item.pass === 'pass1' ? config.ankiDeckPass1 : config.ankiDeckPass2;
    const front = `${item.contextBefore}[____]${item.contextAfter}\n\n(${item.meaning})`;
    const back = `${item.chunk}\n\nUsage: ${item.usageNote}`;
    const params = new URLSearchParams({
      type: config.ankiNoteType || 'Basic (type in the answer)',
      deck,
      fldFront: front,
      fldBack: back,
      tags: `chunking ${item.pass}`,
    });
    return `anki://x-callback-url/addnote?${params.toString()}`;
  };

  const handlePushToGoogleSheet = async (pushAll = false) => {
    if (!config.sheetWebhookUrl.trim()) return;
    setSheetStatus(language === 'vi' ? 'Đang gửi lên Google Sheet...' : 'Sending to Google Sheet...');
    const folderTagMap = new Map(folders.map((f) => [f.id, f.tag]));
    const targetList = pushAll ? chunks : pendingSheet.length > 0 ? pendingSheet : chunks;
    const payload = targetList.map((c) => ({
      id: c.id,
      dateKey: c.dateKey,
      chunk: c.chunk,
      sentence: `${c.contextBefore}${c.chunk}${c.contextAfter}`,
      meaning: c.meaning,
      usage: c.usageNote,
      topic: c.topic,
      folderTag: folderTagMap.get(c.folderId) ?? 'General',
      pass: c.pass,
      practicedCount: c.practicedCount,
      lastRating: c.lastRating ?? '',
      notionStatus: c.exportedToNotion ? 'DONE' : c.needsNotion ? 'YES' : '',
      sourceLabel: c.sourceLabel,
      ipa: c.ipa ?? '',
      posCefr: c.posCefr ?? '',
      shortMeaningEn: c.shortMeaningEn ?? '',
      fullDefEn: c.fullDefEn ?? '',
    }));
    try {
      const res = await fetch(config.sheetWebhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { status?: string; message?: string };
      if (json.status === 'error') {
        setSheetStatus(json.message || 'Sheet sync error.');
        return;
      }
      onMarkAllSyncedSheet();
      setSheetStatus(
        language === 'vi'
          ? `Đã đồng bộ ${payload.length} dòng chuẩn lên Sheet!`
          : `Synced ${payload.length} rows to Sheet!`
      );
      setTimeout(() => setSheetStatus(null), 3500);
    } catch {
      try {
        await fetch(config.sheetWebhookUrl.trim(), {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        onMarkAllSyncedSheet();
        setSheetStatus(
          language === 'vi'
            ? `Đã đồng bộ ${payload.length} dòng chuẩn lên Sheet!`
            : `Synced ${payload.length} rows to Sheet!`
        );
        setTimeout(() => setSheetStatus(null), 3500);
      } catch {
        setSheetStatus(language === 'vi' ? 'Lỗi kết nối Apps Script.' : 'Apps Script request failed.');
      }
    }
  };

  const notionRootId = useMemo(() => extractNotionPageId(config.notionPageUrl), [config.notionPageUrl]);

  const handlePushToNotion = async (pushAll = false) => {
    const webhook = config.sheetWebhookUrl.trim();
    if (!webhook) {
      setNotionStatus(
        language === 'vi'
          ? 'Cần dán link Apps Script /exec ở cột Google Sheet trước.'
          : 'Paste your Apps Script /exec URL in the Google Sheet card first.'
      );
      return;
    }
    if (!notionRootId) {
      setNotionStatus(
        language === 'vi'
          ? 'Link trang Notion tổng chưa hợp lệ (thiếu Page ID 32 ký tự).'
          : 'Invalid root Notion page URL (missing 32-char Page ID).'
      );
      return;
    }

    const targetList = pushAll
      ? chunks
      : flaggedNotion.length > 0
        ? flaggedNotion
        : chunks.filter((c) => !c.exportedToNotion);

    if (targetList.length === 0) {
      setNotionStatus(
        language === 'vi'
          ? 'Mọi mục hiện tại đã có trên Notion. Bấm "Đồng bộ toàn bộ Folder" nếu muốn rà soát lại.'
          : 'Everything is already marked on Notion. Click "Sync all Folders" to verify.'
      );
      return;
    }

    setNotionStatus(
      language === 'vi'
        ? `Đang đồng bộ ${targetList.length} mục theo từng Folder lên Notion...`
        : `Syncing ${targetList.length} items into Notion Folder pages...`
    );

    const payload = {
      action: 'pushNotion',
      rootPageId: notionRootId,
      items: targetList.map((c) => ({
        id: c.id,
        chunk: c.chunk,
        sentence: `${c.contextBefore}${c.chunk}${c.contextAfter}`,
        meaning: c.meaning,
        usage: c.usageNote,
        topic: c.topic || 'General',
        pass: c.pass,
        sourceLabel: c.sourceLabel,
      })),
    };

    try {
      const res = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        status?: string;
        message?: string;
        createdPages?: number;
        reusedPages?: number;
        appended?: number;
        skippedDuplicates?: number;
      };
      if (json.status !== 'ok') {
        setNotionStatus(
          json.message ||
            (language === 'vi'
              ? 'Chưa đẩy được. Hãy cập nhật code Apps Script mới & thêm NOTION_TOKEN.'
              : 'Push failed. Update Apps Script & add NOTION_TOKEN in Script Properties.')
        );
        return;
      }
      onMarkFlaggedExportedNotion(targetList.map((c) => c.id));
      setNotionStatus(
        language === 'vi'
          ? `Xong! Tạo mới ${json.createdPages ?? 0} page · dùng lại ${json.reusedPages ?? 0} page · thêm ${json.appended ?? 0} từ · bỏ qua ${json.skippedDuplicates ?? 0} trùng lặp.`
          : `Done! Created ${json.createdPages ?? 0} pages · reused ${json.reusedPages ?? 0} · added ${json.appended ?? 0} · skipped ${json.skippedDuplicates ?? 0} duplicates.`
      );
    } catch {
      setNotionStatus(
        language === 'vi'
          ? 'Không đọc được phản hồi Apps Script. Hãy đảm bảo đã Deploy phiên bản mới với quyền Anyone.'
          : 'Could not reach Apps Script. Deploy a New version with access set to Anyone.'
      );
    }
  };

  const handlePullFromNotion = async () => {
    const webhook = config.sheetWebhookUrl.trim();
    if (!webhook || !notionRootId) {
      setNotionStatus(
        language === 'vi'
          ? 'Cần có link Apps Script /exec (cột bên) và link trang Notion tổng hợp lệ.'
          : 'Need both the Apps Script /exec URL and a valid root Notion page URL.'
      );
      return;
    }

    setNotionStatus(
      language === 'vi'
        ? 'Đang quét các page con trên Notion để lấy từ vựng mới...'
        : 'Scanning Notion folder sub-pages for vocabulary...'
    );

    try {
      const sep = webhook.includes('?') ? '&' : '?';
      const res = await fetch(
        `${webhook}${sep}action=pullNotion&rootPageId=${encodeURIComponent(notionRootId)}`
      );
      const json = (await res.json()) as {
        status?: string;
        message?: string;
        foldersCount?: number;
        items?: Array<{
          id?: string;
          chunk: string;
          sentence?: string;
          meaning?: string;
          usage?: string;
          topic?: string;
          pass?: string;
        }>;
      };
      if (json.status !== 'ok') {
        setNotionStatus(
          json.message ||
            (language === 'vi'
              ? 'Lỗi đọc Notion. Kiểm tra NOTION_TOKEN và Connections trên trang Notion tổng.'
              : 'Failed to read Notion. Check NOTION_TOKEN and root page Connections.')
        );
        return;
      }

      const rawItems = json.items ?? [];
      const todayKey = new Date().toISOString().slice(0, 10);
      const mapped: Array<ChunkItem & { folderTag?: string }> = rawItems
        .filter((it) => it && it.chunk && it.chunk.trim())
        .map((it, idx) => {
          const chunk = it.chunk.trim();
          const sentence = (it.sentence || chunk).trim();
          const idxPos = sentence.toLowerCase().indexOf(chunk.toLowerCase());
          const topic = (it.topic || 'Notion Notes').trim();
          return {
            id: it.id?.trim() || `chunk-notion-${Date.now()}-${idx}`,
            folderId: '',
            folderTag: 'Notion Articles',
            dateKey: todayKey,
            chunk,
            contextBefore: idxPos >= 0 ? sentence.slice(0, idxPos) : `${sentence} (`,
            contextAfter: idxPos >= 0 ? sentence.slice(idxPos + chunk.length) : ')',
            meaning: (it.meaning || 'Added in Notion').trim(),
            usageNote: (it.usage || `Notion · ${topic}`).trim(),
            topic,
            sourceLabel: `Notion · ${topic}`,
            pass: it.pass === 'pass1' ? 'pass1' : 'pass2',
            distractors: ['general term', 'common phrase', 'reading note'],
            colorHex: palette.accent,
            syncedToSheet: false,
            exportedToAnki: false,
            exportedToNotion: true,
            needsNotion: false,
            practicedCount: 0,
            ratingHistory: { again: 0, hard: 0, good: 0, easy: 0 },
          };
        });

      const summary = onImportFromNotion(mapped);
      setNotionStatus(
        language === 'vi'
          ? `Quét ${json.foldersCount ?? 0} page Notion: thêm ${summary.added} từ mới (${summary.createdFolders} Folder mới), cập nhật ${summary.updated} từ — sẵn sàng đẩy Sheet & Anki!`
          : `Scanned ${json.foldersCount ?? 0} Notion pages: added ${summary.added} new (${summary.createdFolders} new folders), updated ${summary.updated} — ready for Sheet & Anki!`
      );
    } catch {
      setNotionStatus(
        language === 'vi'
          ? 'Không kết nối được Apps Script (hãy Deploy New version với quyền Anyone).'
          : 'Could not connect to Apps Script (deploy a New version with access Anyone).'
      );
    }
  };

  const handlePullFromGoogleSheet = async () => {
    if (!config.sheetWebhookUrl.trim()) return;
    setSheetStatus(language === 'vi' ? 'Đang tải từ Sheet...' : 'Pulling from Sheet...');
    try {
      const res = await fetch(config.sheetWebhookUrl.trim());
      if (!res.ok) throw new Error('Fetch failed');
      const rows = (await res.json()) as string[][];
      const imported: Array<ChunkItem & { folderTag?: string }> = rows
        .filter((r) => r && (r.length >= 10 ? r[2] : r[1]))
        .map((r, i) => {
          const isV2 = r.length >= 10;
          const rowId = isV2 ? String(r[0] || '').trim() : '';
          const rawDate = isV2 ? String(r[1] || '') : String(r[0] || '');
          const chunk = String(isV2 ? r[2] : r[1]).trim();
          const sentence = String((isV2 ? r[3] : r[2]) || chunk);
          const meaning = String((isV2 ? r[4] : r[3]) || 'From Google Sheet');
          const usageNote = String((isV2 ? r[5] : r[4]) || 'Synced from Google Sheet');
          const topic = String((isV2 ? r[6] : r[5]) || 'General');
          const folderTag = isV2 ? String(r[7] || 'General').trim() : 'General';
          const passVal = (isV2 ? r[8] : r[6]) === 'pass2' ? 'pass2' : 'pass1';
          const practiced = Number(isV2 ? r[9] : r[7]) || 0;
          const rawRating = String((isV2 ? r[10] : r[8]) || '').toLowerCase() as SrsRating;
          const validRating = VALID_RATINGS.includes(rawRating) ? rawRating : undefined;
          const notionRaw = isV2 ? String(r[11] || '').trim().toUpperCase() : '';
          const sourceLabel = isV2 && r[12] ? String(r[12]).trim() : 'Google Sheet';
          const ipa = r.length >= 14 && r[13] ? String(r[13]).trim() : undefined;
          const posCefr = r.length >= 15 && r[14] ? String(r[14]).trim() : undefined;
          const shortMeaningEn = r.length >= 16 && r[15] ? String(r[15]).trim() : undefined;
          const fullDefEn = r.length >= 17 && r[16] ? String(r[16]).trim() : undefined;

          const idx = sentence.toLowerCase().indexOf(chunk.toLowerCase());
          const cleanDate = /^\d{4}-\d{2}-\d{2}/.test(rawDate)
            ? rawDate.slice(0, 10)
            : '2026-12-17';

          return {
            id: rowId || `sheet-pull-${Date.now()}-${i}`,
            folderId: '',
            folderTag,
            dateKey: cleanDate,
            chunk,
            contextBefore: idx >= 0 ? sentence.slice(0, idx) : sentence.toLowerCase() === chunk.toLowerCase() ? '' : `${sentence} (`,
            contextAfter: idx >= 0 ? sentence.slice(idx + chunk.length) : sentence.toLowerCase() === chunk.toLowerCase() ? '' : ')',
            meaning,
            usageNote,
            topic,
            sourceLabel,
            pass: passVal,
            distractors: ['routine task', 'standard shift', 'general notice'],
            colorHex: palette.accent,
            syncedToSheet: true,
            exportedToAnki: false,
            needsNotion: notionRaw === 'YES' || notionRaw === 'DONE',
            exportedToNotion: notionRaw === 'DONE',
            ipa,
            posCefr,
            shortMeaningEn,
            fullDefEn,
            practicedCount: practiced,
            lastRating: validRating,
            ratingHistory: {
              again: validRating === 'again' ? 1 : 0,
              hard: validRating === 'hard' ? 1 : 0,
              good: validRating === 'good' ? Math.max(practiced, 1) : 0,
              easy: validRating === 'easy' ? 1 : 0,
            },
          };
        });
      if (imported.length > 0) {
        onImportFromSheet(imported);
        setSheetStatus(
          language === 'vi'
            ? `Đã nạp & ghép thư mục ${imported.length} cụm từ Sheet!`
            : `Loaded ${imported.length} chunks & folders from Sheet!`
        );
      } else {
        setSheetStatus(language === 'vi' ? 'Sheet chưa có dữ liệu.' : 'No rows found in Sheet.');
      }
    } catch {
      setSheetStatus(
        language === 'vi'
          ? 'Không đọc được (hãy bật quyền Anyone trên Apps Script).'
          : 'Could not read (set Apps Script access to Anyone).'
      );
    }
  };

  const handleEnrichGoogleSheet = async (options?: { force?: boolean; multiWordOnly?: boolean }) => {
    if (!config.sheetWebhookUrl.trim()) return;
    const isRePhrases = Boolean(options?.multiWordOnly && options?.force);
    setSheetStatus(
      language === 'vi'
        ? isRePhrases
          ? 'Đang phân tích lại tối đa 25 cụm 2+ từ (phrasal verb / idiom) theo đúng câu ngữ cảnh...'
          : 'Đang tự động tra Từ điển theo ngữ cảnh, IPA, CEFR & Nghĩa Việt (tối đa 25 dòng)...'
        : isRePhrases
        ? 'Re-analyzing up to 25 multi-word chunks in full sentence context...'
        : 'Auto-filling contextual meaning, IPA, CEFR & Simple EN (up to 25 rows)...'
    );
    try {
      const res = await fetch(config.sheetWebhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'enrichSheet',
          limit: 25,
          force: Boolean(options?.force),
          multiWordOnly: Boolean(options?.multiWordOnly),
        }),
      });
      const json = (await res.json()) as {
        status?: string;
        message?: string;
        enriched?: number;
        remaining?: number;
        usedGemini?: boolean;
      };
      if (json.status !== 'ok') {
        setSheetStatus(
          json.message ||
            (language === 'vi'
              ? 'Hãy cập nhật code Apps Script mới và Deploy New version trước nhé.'
              : 'Update Apps Script to the latest code and deploy a New version first.')
        );
        return;
      }
      await handlePullFromGoogleSheet();
      const engineLabel = json.usedGemini
        ? 'Gemini AI'
        : language === 'vi'
        ? 'Wiktionary + ngữ cảnh'
        : 'Wiktionary + context';
      setSheetStatus(
        language === 'vi'
          ? `Đã cập nhật ${json.enriched ?? 0} từ bằng ${engineLabel} (còn ${json.remaining ?? 0} từ) và nạp lại về App!`
          : `Updated ${json.enriched ?? 0} rows via ${engineLabel} (${json.remaining ?? 0} remaining) and synced back to App!`
      );
    } catch {
      setSheetStatus(
        language === 'vi'
          ? 'Không gọi được hàm tự điền trên Apps Script (kiểm tra Deploy New version).'
          : 'Could not run auto-fill on Apps Script (check New version deployment).'
      );
    }
  };

  const latestChunk = chunks[0];

  return (
    <div className="space-y-6">
      {/* Sub-tab Switcher (3-App Sync vs Stage 1 & 2 Guide) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
          className="inline-flex rounded-xl border p-1 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setSubTab('sync')}
            style={{
              backgroundColor: subTab === 'sync' ? palette.accent : 'transparent',
              color: subTab === 'sync' ? palette.accentText : palette.inkMuted,
            }}
            className="min-h-[40px] rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.bridge.subTabSync}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('guide')}
            style={{
              backgroundColor: subTab === 'guide' ? palette.accent : 'transparent',
              color: subTab === 'guide' ? palette.accentText : palette.inkMuted,
            }}
            className="min-h-[40px] rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.bridge.subTabGuide}
          </button>
        </div>

        <PWAInstallButton language={language} />
      </div>

      {subTab === 'guide' ? (
        <GuideAboutView
          language={language}
          palette={palette}
          webhookUrl={config.sheetWebhookUrl}
        />
      ) : (
        <>
          <div
            style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
            className="rounded-2xl border p-5 backdrop-blur-md"
          >
            <h2 className="font-editorial text-xl font-semibold" style={{ color: palette.inkPrimary }}>
              {t.bridge.heading}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: palette.inkMuted }}>
              {t.bridge.subheading}
            </p>
          </div>

          {/* 00 · Kindle Vocabulary Builder & Highlights Weekly Sync */}
          <div
            style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
            className="rounded-2xl border p-5 sm:p-6 space-y-4 backdrop-blur-md"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-1 max-w-3xl">
                <div className="font-mono text-xs" style={{ color: palette.inkMuted }}>
                  {t.bridge.kindle.role}
                  {storageNote && (
                    <span> · IndexedDB ({storageNote})</span>
                  )}
                </div>
                <h3 className="font-editorial text-lg sm:text-xl font-semibold flex items-center gap-2">
                  <BookOpen className="h-4 w-4 shrink-0" style={{ color: palette.accent }} />
                  <span>{t.bridge.kindle.title}</span>
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: palette.inkMuted }}>
                  {t.bridge.kindle.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{t.bridge.kindle.uploadBtn}</span>
                  <input
                    type="file"
                    multiple
                    accept=".db,.sqlite,.txt,.csv,.tsv"
                    onChange={handleKindleFileUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleLoadSampleKindle}
                  style={{
                    backgroundColor: palette.bgInput,
                    borderColor: palette.borderInput,
                    color: palette.inkPrimary,
                  }}
                  className="min-h-[40px] rounded-xl border px-3.5 text-xs font-medium hover:opacity-85 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {t.bridge.kindle.sampleBtn}
                </button>
              </div>
            </div>

            {/* Optional quick paste area for My Clippings.txt / lines */}
            <div className="flex flex-col gap-2 sm:flex-row">
              <textarea
                rows={2}
                value={kindlePasteText}
                onChange={(e) => setKindlePasteText(e.target.value)}
                placeholder={t.bridge.kindle.pastePlaceholder}
                style={{
                  backgroundColor: palette.bgInput,
                  borderColor: palette.borderInput,
                  color: palette.inkPrimary,
                }}
                className="flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none"
              />
              <button
                type="button"
                disabled={!kindlePasteText.trim()}
                onClick={handleParsePastedKindle}
                style={{
                  backgroundColor: palette.bgInput,
                  borderColor: palette.borderInput,
                  color: palette.inkPrimary,
                }}
                className="min-h-[40px] sm:self-end rounded-xl border px-4 text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
              >
                {t.bridge.kindle.parsePasteBtn}
              </button>
            </div>

            <div className="text-[11px]" style={{ color: palette.inkMuted }}>
              {t.bridge.kindle.storageNote}
            </div>

            {kindleError && (
              <div className="rounded-xl bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                {kindleError}
              </div>
            )}
            {kindleSuccess && (
              <div className="rounded-xl bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {kindleSuccess}
              </div>
            )}

            {/* Preview & Auto-Classification Table */}
            {kindleCandidates.length > 0 && (
              <div
                style={{ borderColor: palette.border, backgroundColor: palette.bgCanvas }}
                className="rounded-xl border p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      style={{ backgroundColor: palette.bgInput, borderColor: palette.borderInput }}
                      className="inline-flex rounded-lg border p-0.5"
                    >
                      {(
                        [
                          { id: 'week', label: t.bridge.kindle.rangeWeek },
                          { id: 'month', label: t.bridge.kindle.rangeMonth },
                          { id: 'all', label: t.bridge.kindle.rangeAll },
                        ] as const
                      ).map((r) => {
                        const active = kindleRange === r.id;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setKindleRange(r.id)}
                            style={{
                              backgroundColor: active ? palette.accent : 'transparent',
                              color: active ? palette.accentText : palette.inkMuted,
                            }}
                            className="rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                          >
                            {r.label}
                          </button>
                        );
                      })}
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={skipDupes}
                        onChange={(e) => setSkipDupes(e.target.checked)}
                      />
                      <span style={{ color: palette.inkMuted }}>{t.bridge.kindle.skipDupes}</span>
                    </label>
                  </div>

                  <span className="text-[11px]" style={{ color: palette.inkMuted }}>
                    {t.bridge.kindle.autoFoldersNote}
                  </span>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y" style={{ borderColor: palette.border }}>
                  {visibleKindleCandidates.map((item) => {
                    const folderExists = folders.some(
                      (f) => f.name.toLowerCase() === item.bookTitle.toLowerCase()
                    );
                    return (
                      <div
                        key={item.id}
                        className="py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={() =>
                              setKindleCandidates((prev) =>
                                prev.map((c) =>
                                  c.id === item.id ? { ...c, selected: !c.selected } : c
                                )
                              )
                            }
                            className="mt-1"
                          />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-2 text-xs">
                              <span className="font-editorial text-sm font-semibold">
                                {item.chunk}
                              </span>
                              <span style={{ color: palette.inkMuted }}>
                                · {item.bookTitle} {folderExists ? '' : '(+ Folder)'}
                                {item.pageOrLoc ? ` · ${item.pageOrLoc}` : ''} · {item.dateKey}
                              </span>
                            </div>
                            <div className="text-xs line-clamp-2" style={{ color: palette.inkMuted }}>
                              {item.userNote ? `[Note: ${item.userNote}] · ` : ''}
                              {item.fullUsage}
                            </div>
                          </div>
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            setKindleCandidates((prev) =>
                              prev.map((c) =>
                                c.id === item.id ? { ...c, needsNotion: !c.needsNotion } : c
                              )
                            )
                          }
                          style={{
                            backgroundColor: item.needsNotion ? palette.bgTintB : palette.bgTintA,
                            borderColor: palette.border,
                            color: palette.inkPrimary,
                          }}
                          className="min-h-[32px] rounded-lg border px-2.5 text-[11px] font-medium shrink-0 self-start sm:self-center cursor-pointer whitespace-nowrap"
                        >
                          {item.needsNotion
                            ? t.bridge.kindle.badgeNotion
                            : t.bridge.kindle.badgeChunk}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: palette.border }}>
                  <button
                    type="button"
                    onClick={() => setKindleCandidates([])}
                    style={{ color: palette.inkMuted }}
                    className="text-xs underline cursor-pointer"
                  >
                    {t.bridge.kindle.clearPreview}
                  </button>
                  <button
                    type="button"
                    disabled={selectedKindleCount === 0}
                    onClick={handleCommitKindleImport}
                    style={{ backgroundColor: palette.accent, color: palette.accentText }}
                    className="min-h-[40px] rounded-xl px-4 text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    {t.bridge.kindle.importBtn} ({selectedKindleCount})
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* 1. Google Sheet */}
        <div
          style={{ backgroundColor: palette.bgTintA, borderColor: palette.border }}
          className="rounded-2xl border p-5 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono" style={{ color: palette.inkMuted }}>{t.bridge.sheetRole}</span>
              <span className="font-medium tabular-nums" style={{ color: palette.inkPrimary }}>
                {pendingSheet.length} {t.bridge.waiting}
              </span>
            </div>
            <h3 className="font-editorial text-lg font-semibold">{t.bridge.sheetTitle}</h3>
            <input
              type="url"
              value={config.sheetWebhookUrl}
              onChange={(e) => onUpdateConfig({ ...config, sheetWebhookUrl: e.target.value })}
              placeholder={t.bridge.webhookPlaceholder}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
              className="w-full min-h-[42px] rounded-xl border px-3 text-xs focus:outline-none"
            />
            {sheetStatus && (
              <div
                style={{ backgroundColor: palette.bgSurface, color: palette.inkPrimary }}
                className="rounded-xl px-3 py-2 text-[11px] font-medium"
              >
                {sheetStatus}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowAppsScript((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer"
              style={{ color: palette.inkMuted }}
            >
              <Code2 className="h-3.5 w-3.5" />
              {showAppsScript ? t.bridge.hideScript : t.bridge.showScript}
            </button>
            {showAppsScript && (
              <div className="space-y-2.5">
                <ol
                  style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkMuted }}
                  className="rounded-xl border p-3 text-[11px] space-y-1 leading-relaxed"
                >
                  {t.bridge.sheetSetupSteps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
                <pre
                  style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                  className="max-h-44 overflow-auto rounded-xl border p-2.5 text-[10px]"
                >
                  {APPS_SCRIPT_SNIPPET}
                </pre>
                <button
                  type="button"
                  onClick={() => copyText('script', APPS_SCRIPT_SNIPPET)}
                  className="text-[11px] font-semibold underline cursor-pointer"
                  style={{ color: palette.accent }}
                >
                  {copiedKey === 'script' ? t.bridge.copied : t.bridge.copyScript}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t" style={{ borderColor: palette.border }}>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!config.sheetWebhookUrl.trim()}
                onClick={() => handlePushToGoogleSheet(false)}
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {t.bridge.pushSheet}
              </button>
              <button
                type="button"
                disabled={!config.sheetWebhookUrl.trim()}
                onClick={handlePullFromGoogleSheet}
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t.bridge.pullSheet}
              </button>
            </div>
            <button
              type="button"
              disabled={!config.sheetWebhookUrl.trim()}
              onClick={() => handleEnrichGoogleSheet()}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t.bridge.enrichSheet}
            </button>
            <button
              type="button"
              disabled={!config.sheetWebhookUrl.trim()}
              onClick={() => handleEnrichGoogleSheet({ force: true, multiWordOnly: true })}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkMuted }}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-[11px] font-medium disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              {language === 'vi'
                ? 'Phân tích lại cụm 2+ từ theo ngữ cảnh'
                : 'Re-analyze 2+ word phrases in context'}
            </button>
            <button
              type="button"
              disabled={!config.sheetWebhookUrl.trim()}
              onClick={() => handlePushToGoogleSheet(true)}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {t.bridge.pushAllSheet} ({chunks.length})
            </button>
            <button
              type="button"
              onClick={() => copyText('tsv', buildSheetTsv())}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkMuted }}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium cursor-pointer"
            >
              {copiedKey === 'tsv' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'tsv' ? t.bridge.copied : t.bridge.copyTsv}
            </button>
          </div>
        </div>

        {/* 2. AnkiMobile iPad */}
        <div
          style={{ backgroundColor: palette.bgTintB, borderColor: palette.border }}
          className="rounded-2xl border p-5 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono" style={{ color: palette.inkMuted }}>{t.bridge.ankiRole}</span>
              <span className="font-medium tabular-nums" style={{ color: palette.inkPrimary }}>
                {pendingAnki.length} {t.bridge.unexported}
              </span>
            </div>
            <h3 className="font-editorial text-lg font-semibold">{t.bridge.ankiTitle}</h3>
            <div className="space-y-2">
              <input
                type="text"
                value={config.ankiNoteType}
                onChange={(e) => onUpdateConfig({ ...config, ankiNoteType: e.target.value })}
                placeholder={t.bridge.noteTypePlaceholder}
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                className="w-full min-h-[40px] rounded-xl border px-3 text-xs focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={config.ankiDeckPass1}
                  onChange={(e) => onUpdateConfig({ ...config, ankiDeckPass1: e.target.value })}
                  placeholder={t.bridge.deck1Placeholder}
                  style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                  className="w-full min-h-[38px] rounded-xl border px-2.5 text-[11px] focus:outline-none"
                />
                <input
                  type="text"
                  value={config.ankiDeckPass2}
                  onChange={(e) => onUpdateConfig({ ...config, ankiDeckPass2: e.target.value })}
                  placeholder={t.bridge.deck2Placeholder}
                  style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                  className="w-full min-h-[38px] rounded-xl border px-2.5 text-[11px] focus:outline-none"
                />
              </div>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: palette.inkMuted }}>
              {t.bridge.ankiHint}
            </p>
          </div>

          <div className="space-y-2 pt-2 border-t" style={{ borderColor: palette.border }}>
            {latestChunk && (
              <a
                href={buildAnkiMobileUrl(latestChunk)}
                onClick={onMarkAllExportedAnki}
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium"
              >
                {t.bridge.openAnkiIpad}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              disabled={pendingAnki.length === 0}
              onClick={() => {
                downloadFile('anki_unexported_new.txt', buildAnkiTypingTxt('unexported'));
                onMarkAllExportedAnki();
              }}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              {t.bridge.fileUnexportedAnki} ({pendingAnki.length})
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadFile('anki_stage1_typing.txt', buildAnkiTypingTxt('pass1'));
                  onMarkAllExportedAnki();
                }}
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {t.bridge.fileStage1}
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadFile('anki_stage2_typing.txt', buildAnkiTypingTxt('pass2'));
                  onMarkAllExportedAnki();
                }}
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {t.bridge.fileStage2}
              </button>
            </div>
          </div>
        </div>

        {/* 3. Notion 2-Way Folder Sync */}
        <div
          style={{ backgroundColor: palette.bgTintC, borderColor: palette.border }}
          className="rounded-2xl border p-5 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono" style={{ color: palette.inkMuted }}>{t.bridge.notionRole}</span>
              <span className="font-medium tabular-nums" style={{ color: palette.inkPrimary }}>
                {flaggedNotion.length} {t.bridge.notionFlaggedCount}
              </span>
            </div>
            <h3 className="font-editorial text-lg font-semibold">{t.bridge.notionTitle}</h3>
            <input
              type="url"
              value={config.notionPageUrl}
              onChange={(e) => onUpdateConfig({ ...config, notionPageUrl: e.target.value })}
              placeholder={t.bridge.notionPlaceholder}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
              className="w-full min-h-[42px] rounded-xl border px-3 text-xs focus:outline-none"
            />
            {notionStatus ? (
              <div
                style={{ backgroundColor: palette.bgSurface, color: palette.inkPrimary }}
                className="rounded-xl px-3 py-2 text-[11px] font-medium leading-relaxed"
              >
                {notionStatus}
              </div>
            ) : (
              <p className="text-[11px] leading-relaxed" style={{ color: palette.inkMuted }}>
                {t.bridge.notionDesc}
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowNotionGuide((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer"
              style={{ color: palette.inkMuted }}
            >
              <BookOpen className="h-3.5 w-3.5" />
              {showNotionGuide ? t.bridge.notionHideGuide : t.bridge.notionShowGuide}
            </button>
            {showNotionGuide && (
              <div className="space-y-2">
                <ol
                  style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkMuted }}
                  className="rounded-xl border p-3 text-[11px] space-y-1.5 leading-relaxed"
                >
                  {t.bridge.notionSetupSteps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
                <p
                  style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                  className="rounded-xl border px-3 py-2 text-[11px] leading-relaxed"
                >
                  {t.bridge.notionSyntaxTip}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t" style={{ borderColor: palette.border }}>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!notionRootId || !config.sheetWebhookUrl.trim()}
                onClick={() => handlePushToNotion(false)}
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {t.bridge.pushNotion}
              </button>
              <button
                type="button"
                disabled={!notionRootId || !config.sheetWebhookUrl.trim()}
                onClick={handlePullFromNotion}
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t.bridge.pullNotion}
              </button>
            </div>
            <button
              type="button"
              disabled={!notionRootId || !config.sheetWebhookUrl.trim()}
              onClick={() => handlePushToNotion(true)}
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {t.bridge.pushAllNotion} ({chunks.length})
            </button>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={config.notionPageUrl || 'https://www.notion.so'}
                target="_blank"
                rel="noopener noreferrer"
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkMuted }}
                className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl border text-[11px] font-medium"
              >
                {t.bridge.openNotion}
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => {
                  copyText('notion-md', buildNotionMarkdown(flaggedNotion.length > 0));
                  if (flaggedNotion.length > 0) onMarkFlaggedExportedNotion();
                }}
                style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkMuted }}
                className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl border text-[11px] font-medium cursor-pointer"
              >
                {copiedKey === 'notion-md' ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                {copiedKey === 'notion-md' ? t.bridge.copied : t.bridge.copyNotionMd}
              </button>
            </div>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
