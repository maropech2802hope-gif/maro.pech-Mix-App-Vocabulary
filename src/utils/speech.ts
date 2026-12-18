import { AppSettings, ChunkItem, SpeechAccent, VoiceGender } from '../types/vocab';

const FEMALE_NAME_HINTS =
  /\b(samantha|victoria|karen|serena|kate|martha|nicky|allison|ava|susan|zira|hazel|libby|sonia|natasha|tessa|moira|veena|fiona|fiona|female|woman|girl|jenny|aria|clara|emma|olivia|amy|joanna|salli|kimberly|kendra)\b/i;

const MALE_NAME_HINTS =
  /\b(daniel|arthur|alex|aaron|oliver|fred|ralph|thomas|george|ryan|david|mark|guy|christopher|james|male|man|boy|lee|rishi|gordon|malcolm|brian|matthew|joey|justin|eric|stephen)\b/i;

let cachedVoices: SpeechSynthesisVoice[] = [];
let listenerAttached = false;

export function getEnglishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];

  if (!listenerAttached && typeof window.speechSynthesis.addEventListener === 'function') {
    listenerAttached = true;
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      cachedVoices = window.speechSynthesis.getVoices();
    });
  }

  const fresh = window.speechSynthesis.getVoices();
  if (fresh.length > 0) cachedVoices = fresh;
  const source = fresh.length > 0 ? fresh : cachedVoices;

  return source
    .filter((v) => v.lang.toLowerCase().startsWith('en'))
    .sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
}

export function subscribeVoicesChanged(cb: () => void): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return () => {};
  }
  const handler = () => {
    cachedVoices = window.speechSynthesis.getVoices();
    cb();
  };
  window.speechSynthesis.addEventListener?.('voiceschanged', handler);
  return () => {
    window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
  };
}

function detectVoiceGender(voice: SpeechSynthesisVoice): 'female' | 'male' | 'unknown' {
  const hay = `${voice.name} ${voice.voiceURI}`;
  if (FEMALE_NAME_HINTS.test(hay)) return 'female';
  if (MALE_NAME_HINTS.test(hay)) return 'male';
  return 'unknown';
}

function normalizeLangTag(lang: string): string {
  return lang.replace('_', '-').toLowerCase();
}

export function pickVoice(settings?: Partial<AppSettings>): {
  voice: SpeechSynthesisVoice | null;
  matchedGender: boolean;
} {
  const voices = getEnglishVoices();
  if (voices.length === 0) return { voice: null, matchedGender: false };

  if (settings?.speechVoiceUri) {
    const exact = voices.find((v) => v.voiceURI === settings.speechVoiceUri);
    if (exact) return { voice: exact, matchedGender: true };
  }

  const accent: SpeechAccent = settings?.speechAccent ?? 'auto';
  const gender: VoiceGender = settings?.speechGender ?? 'auto';

  const targetLangPrefix = accent === 'auto' ? '' : accent.toLowerCase();

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  let bestMatchedGender = false;

  for (const v of voices) {
    const vLang = normalizeLangTag(v.lang);
    let score = 0;

    if (targetLangPrefix) {
      if (vLang === targetLangPrefix) score += 100;
      else if (vLang.startsWith(targetLangPrefix.slice(0, 5))) score += 80;
      else if (vLang.startsWith('en')) score += 10;
    } else {
      if (vLang === 'en-us' || vLang === 'en-gb') score += 30;
      else score += 15;
    }

    const detected = detectVoiceGender(v);
    let genderMatched = false;
    if (gender !== 'auto') {
      if (detected === gender) {
        score += 50;
        genderMatched = true;
      } else if (detected === 'unknown') {
        score += 5;
      }
    } else {
      genderMatched = true;
    }

    // Prefer natural / local / Google / Apple enhanced voices over robotic defaults
    if (/natural|neural|google|enhanced|premium|siri|online/i.test(v.name)) {
      score += 12;
    }
    if (v.localService) {
      score += 3;
    }

    if (score > bestScore) {
      bestScore = score;
      bestVoice = v;
      bestMatchedGender = genderMatched;
    }
  }

  return { voice: bestVoice, matchedGender: bestMatchedGender };
}

export function speakText(
  text: string,
  settings?: Partial<AppSettings>,
  rateOverride?: number
): void {
  const clean = text.trim();
  if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(clean);

  const accent: SpeechAccent = settings?.speechAccent ?? 'auto';
  const gender: VoiceGender = settings?.speechGender ?? 'auto';
  const baseRate = settings?.speechRate ?? 0.95;

  const { voice, matchedGender } = pickVoice(settings);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = accent === 'auto' ? 'en-US' : accent;
  }

  utterance.rate = rateOverride ?? baseRate;

  // Only nudge pitch gently if user asked for male/female and the browser has no named gender voice
  if (!matchedGender && gender === 'male') {
    utterance.pitch = 0.88;
  } else if (!matchedGender && gender === 'female') {
    utterance.pitch = 1.08;
  } else {
    utterance.pitch = 1.0;
  }

  window.speechSynthesis.speak(utterance);
}

export function getFullSentence(
  item: Pick<ChunkItem, 'chunk' | 'contextBefore' | 'contextAfter'>
): string {
  return `${item.contextBefore}${item.chunk}${item.contextAfter}`.replace(/\s+/g, ' ').trim();
}

export function hasDistinctSentence(
  item: Pick<ChunkItem, 'chunk' | 'contextBefore' | 'contextAfter'>
): boolean {
  const full = getFullSentence(item).toLowerCase();
  const chunk = item.chunk.trim().toLowerCase();
  return Boolean(full && full !== chunk && full.length > chunk.length + 3);
}
