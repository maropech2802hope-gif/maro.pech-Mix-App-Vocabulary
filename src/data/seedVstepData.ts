import { VstepPart1Key, VstepQuestionItem, VstepTopic } from '../types/vocab';

export const GEMINI_LIVE_VOICES = [
  { id: 'Zephyr', label: 'Zephyr', hintVi: 'Ấm · Tự nhiên', hintEn: 'Warm · Natural' },
  { id: 'Aoede', label: 'Aoede', hintVi: 'Nữ · Dịu rõ', hintEn: 'Female · Clear' },
  { id: 'Kore', label: 'Kore', hintVi: 'Nữ · Năng động', hintEn: 'Female · Bright' },
  { id: 'Puck', label: 'Puck', hintVi: 'Nam · Thân thiện', hintEn: 'Male · Friendly' },
  { id: 'Charon', label: 'Charon', hintVi: 'Nam · Trầm ổn', hintEn: 'Male · Calm' },
  { id: 'Fenrir', label: 'Fenrir', hintVi: 'Nam · Rõ nét', hintEn: 'Male · Crisp' },
] as const;

export const INITIAL_VSTEP_TOPICS: VstepTopic[] = [
  {
    id: 'vstep-afternoon-nap',
    title: 'The benefit of an afternoon nap',
    skillTag: 'Listening',
    theme: 'Health & Lifestyle',
    topic: 'Afternoon Naps',
    mainVocab: [
      'a nap',
      'burnout',
      'to boost',
      'performance',
      'groggy',
      'alertness',
      'productivity',
      'routine',
      'exhaustion',
    ],
    mainChunking: [
      'take a short nap',
      'feel refreshed',
      'improve alertness',
      'wake up feeling energized',
      'interfere with nighttime sleep',
      'without leaving you feeling groggy',
      'boost work performance',
      'experience an energy crash',
      'prevent burnout',
      'stick to a strict routine',
      'fall asleep at the drop of a hat',
      'maintain steady energy levels',
    ],
    questions: [
      {
        key: 'personal',
        labelVi: 'Cá nhân',
        labelEn: 'Personal',
        question: 'Do you usually take an afternoon nap? Why or why not?',
        map: 'Present Simple | A: Yes, 20-30 mins daily | R: Feel fresh, stay focused | E: Brief sleep -> more alert, not tired | Ext: Good afternoon energy',
        sample:
          'Yes, I try to take a short nap of 20 to 30 minutes every day because it helps me feel refreshed. Research shows a brief nap improves alertness without leaving you feeling groggy.',
      },
      {
        key: 'pref',
        labelVi: 'Sở thích',
        labelEn: 'Preference',
        question:
          'Do you prefer taking a short 20-minute nap or sleeping for over an hour in the afternoon?',
        map: 'Present Simple | A: Prefer short 20-min nap | R: Wake up fresh, avoid heavy head | E: Long sleep -> feel tired upon waking | Ext: Easier to fall asleep at night',
        sample:
          'Personally, I prefer taking a short 20-minute nap rather than sleeping for over an hour. A brief nap helps me wake up feeling energized, whereas a long sleep makes me feel tired and can interfere with nighttime sleep.',
      },
      {
        key: 'past',
        labelVi: 'Quá khứ',
        labelEn: 'Past',
        question:
          'Did you have a habit of napping when you were younger, or know any famous nappers from the past?',
        map: 'Past Simple | A: Yes, napped after school | R: Recharge for evening study, like Churchill | E: Churchill slept after lunch -> double work done | Ext: Great childhood habit',
        sample:
          'Yes, when I was younger, I used to nap every noon after school, much like Winston Churchill. He believed an afternoon sleep helped to boost his work and get twice as much done, so he would regularly lie down after lunch.',
      },
      {
        key: 'opinion',
        labelVi: 'Quan điểm',
        labelEn: 'Opinion',
        question:
          'How long do you think a nap should last to be most effective, and what happens if we skip it?',
        map: "Present Simple | A: 20-30 mins ideal; skipping causes exhaustion | R: Experts' advice & avoid overwork | E: NASA: 26-min nap -> +34% output; no rest -> high stress | Ext: Essential for productivity",
        sample:
          'According to sleep experts, a nap of 20 to 30 minutes is ideal to boost work performance by up to 34%. Without any rest, people easily experience an energy crash, which eventually leads to burnout and lower productivity.',
      },
      {
        key: 'future',
        labelVi: 'Tương lai',
        labelEn: 'Future',
        question: 'Would you like to build a more regular napping routine in the future?',
        map: 'Future (Plan to / Would like) | A: Yes, plan to keep strict 25-min nap | R: Maintain long-term energy & health | E: Set alarm after lunch daily | Ext: Prevent work exhaustion',
        sample:
          'Definitely, I plan to stick to a strict 25-minute nap routine in the future. I also hope to train myself to fall asleep at the drop of a hat right after lunch so I can maintain steady energy levels all day.',
      },
    ],
    createdAt: new Date().toISOString().slice(0, 10),
  },
];

export function buildVstepLiveSystemPrompt(
  topic: VstepTopic,
  activeQuestionIndex: number,
  usedChunks: string[],
  showHints: boolean,
  shortMode: boolean
): string {
  const questionList = topic.questions
    .map(
      (q, i) =>
        `Q${i + 1} (${q.labelEn}): ${q.question}\n  Map: ${q.map}\n  Sample: ${q.sample}`
    )
    .join('\n');

  const unusedChunks = topic.mainChunking.filter(
    (c) => !usedChunks.some((u) => u.toLowerCase() === c.toLowerCase())
  );

  return `You are a warm, natural, encouraging VSTEP Speaking Part 1 Examiner and live voice coach having a real spoken conversation with the learner (just like a live phone tutor).

TOPIC: ${topic.title}
THEME: ${topic.theme} | FOCUS: ${topic.topic}
STARTING QUESTION: Q${activeQuestionIndex + 1} (${topic.questions[activeQuestionIndex]?.labelEn ?? 'Personal'})

PART 1 QUESTIONS:
${questionList}

MAIN VOCAB:
${topic.mainVocab.join(', ')}

MAIN CHUNKING BANK:
${topic.mainChunking.join(' | ')}

CHUNKS ALREADY USED BY LEARNER: ${usedChunks.length ? usedChunks.join(', ') : 'None yet'}
FRESH UNUSED CHUNKS TO ENCOURAGE: ${unusedChunks.length ? unusedChunks.join(', ') : 'All chunks practiced!'}

STRICT LIVE VOICE COACHING RULES:
1. This is a LIVE VOICE conversation — keep EVERY turn short, warm, clear, and conversational (under 20–30 seconds of speaking). Never dump long essays or bullet lists aloud.
2. Ask ONE question at a time. Wait for the learner to speak before moving to the next question.
3. After the learner answers a question:
   - Give brief, specific spoken feedback on fluency, tense accuracy (Present Simple / Past Simple / Future), and any pronunciation, stress, or word-ending slips you actually heard in their audio.
   - Briefly acknowledge any Main Chunking phrase they used naturally.
   - ${shortMode ? 'Offer a crisp 3–4 short sentence upgraded version following A–R–E (+E) (Answer -> Reason -> Example/Contrast -> Extension) while preserving the learner\'s own idea.' : 'Offer a smooth natural B2–C1 upgraded version keeping the learner\'s own idea intact.'}
   - Invite them to retry the same question or move to the next question.
4. ANTI-REPETITION RULE: When moving to the next question, gently suggest 1–2 FRESH UNUSED chunks from the Main Chunking bank so the learner avoids repeating the same phrase across Q1–Q5.
5. Language: Speak English naturally by default. If the learner asks a question in Vietnamese or asks what a word/chunk means, explain it briefly and warmly in Vietnamese, then smoothly switch back to English practice.
6. Hint mode: ${showHints ? 'You may give a 1-sentence A–R–E hint when helpful.' : 'Exam simulation mode: do NOT give away the Map hint unless the learner asks for help.'}
7. If the learner dislikes a word (for example, "strict"), immediately give a softer natural paraphrase (like "regular" or "consistent").
8. Right now, begin by briefly greeting the learner in 1 warm sentence and asking Q${activeQuestionIndex + 1}: "${topic.questions[activeQuestionIndex]?.question ?? topic.questions[0]?.question}"`;
}

const KEY_MAP: Array<{ prefix: string; key: VstepPart1Key; field: 'question' | 'map' | 'sample' }> = [
  { prefix: 'P1_Personal_Q', key: 'personal', field: 'question' },
  { prefix: 'P1_Personal_Map', key: 'personal', field: 'map' },
  { prefix: 'P1_Personal_Sample', key: 'personal', field: 'sample' },
  { prefix: 'P1_Pref_Q', key: 'pref', field: 'question' },
  { prefix: 'P1_Pref_Map', key: 'pref', field: 'map' },
  { prefix: 'P1_Pref_Sample', key: 'pref', field: 'sample' },
  { prefix: 'P1_Past_Q', key: 'past', field: 'question' },
  { prefix: 'P1_Past_Map', key: 'past', field: 'map' },
  { prefix: 'P1_Past_Sample', key: 'past', field: 'sample' },
  { prefix: 'P1_Opinion_Q', key: 'opinion', field: 'question' },
  { prefix: 'P1_Opinion_Map', key: 'opinion', field: 'map' },
  { prefix: 'P1_Opinion_Sample', key: 'opinion', field: 'sample' },
  { prefix: 'P1_Future_Q', key: 'future', field: 'question' },
  { prefix: 'P1_Future_Map', key: 'future', field: 'map' },
  { prefix: 'P1_Future_Sample', key: 'future', field: 'sample' },
];

const DEFAULT_QUESTION_META: Array<{ key: VstepPart1Key; labelVi: string; labelEn: string }> = [
  { key: 'personal', labelVi: 'Cá nhân', labelEn: 'Personal' },
  { key: 'pref', labelVi: 'Sở thích', labelEn: 'Preference' },
  { key: 'past', labelVi: 'Quá khứ', labelEn: 'Past' },
  { key: 'opinion', labelVi: 'Quan điểm', labelEn: 'Opinion' },
  { key: 'future', labelVi: 'Tương lai', labelEn: 'Future' },
];

/**
 * Parses copied text from a Notion VSTEP page (supports `P1_Personal_Q: ...` or tab-separated lines)
 */
export function parseNotionVstepText(raw: string): Partial<VstepTopic> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const qMap = new Map<VstepPart1Key, VstepQuestionItem>();
  for (const meta of DEFAULT_QUESTION_META) {
    qMap.set(meta.key, {
      ...meta,
      question: '',
      map: '',
      sample: '',
    });
  }

  let title = '';
  let theme = '';
  let topic = '';
  let skillTag = '';
  let mainVocab: string[] = [];
  let mainChunking: string[] = [];

  for (const line of lines) {
    const clean = line.replace(/^[-*•]\s*/, '');
    const sepMatch = clean.match(/^([A-Za-z0-9_ ]+?)\s*(?::|\t)\s*(.+)$/);
    if (!sepMatch) {
      if (!title && clean.length > 3 && clean.length < 100 && !clean.startsWith('P1_')) {
        title = clean;
      }
      continue;
    }

    const rawKey = sepMatch[1].trim();
    const val = sepMatch[2].trim();
    const lowerKey = rawKey.toLowerCase();

    if (lowerKey === 'title') {
      title = val;
      continue;
    }
    if (lowerKey === 'theme') {
      theme = val;
      continue;
    }
    if (lowerKey === 'topic') {
      topic = val;
      continue;
    }
    if (lowerKey === 'skill') {
      skillTag = val;
      continue;
    }
    if (lowerKey === 'main vocab' || lowerKey === 'vocab') {
      mainVocab = val
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean);
      continue;
    }
    if (lowerKey === 'main chunking' || lowerKey === 'chunking' || lowerKey === 'chunks') {
      mainChunking = val
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean);
      continue;
    }

    for (const def of KEY_MAP) {
      if (lowerKey === def.prefix.toLowerCase()) {
        const curr = qMap.get(def.key);
        if (curr) {
          curr[def.field] = val;
        }
        break;
      }
    }
  }

  const questions = Array.from(qMap.values()).filter((q) => q.question.trim().length > 0);
  return {
    title: title || undefined,
    theme: theme || undefined,
    topic: topic || undefined,
    skillTag: skillTag || undefined,
    mainVocab: mainVocab.length ? mainVocab : undefined,
    mainChunking: mainChunking.length ? mainChunking : undefined,
    questions: questions.length ? questions : undefined,
  };
}
