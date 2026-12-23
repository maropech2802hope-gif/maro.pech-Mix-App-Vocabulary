import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Headphones,
  Link2,
  MessageSquareText,
  Mic,
  MicOff,
  PenLine,
  PenTool,
  PhoneOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SkipForward,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { ThemePalette } from '../data/themes';
import {
  buildVstepLiveSystemPrompt,
  GEMINI_LIVE_VOICES,
  parseNotionVstepText,
} from '../data/seedVstepData';
import {
  AppLanguage,
  AppSettings,
  BridgeConfig,
  ChunkItem,
  VstepPart1Key,
  VstepQuestionItem,
  VstepSkill,
  VstepTopic,
} from '../types/vocab';
import {
  computeRmsLevel,
  downsampleTo16k,
  float32ToPcm16Base64,
  Pcm24kPlayer,
} from '../utils/liveAudio';
import { speakText } from '../utils/speech';

interface VstepViewProps {
  topics: VstepTopic[];
  bridgeConfig: BridgeConfig;
  language: AppLanguage;
  palette: ThemePalette;
  speechSettings: Partial<AppSettings>;
  onAddTopic: (topic: VstepTopic) => void;
  onUpdateTopic: (topic: VstepTopic) => void;
  onDeleteTopic: (id: string) => void;
  onSaveChunkToShelf: (
    item: Omit<ChunkItem, 'id' | 'dateKey' | 'syncedToSheet' | 'exportedToAnki' | 'practicedCount'>,
    newFolderName?: string
  ) => void;
  onLogStudyMinutes?: (minutes: number) => void;
}

type LiveStatus = 'idle' | 'connecting' | 'ready' | 'error';

interface TranscriptTurn {
  id: string;
  role: 'user' | 'ai';
  text: string;
}

interface ParsedMapParts {
  tense: string;
  answer: string;
  reason: string;
  example: string;
  extension: string;
}

const NOTION_PROP_PREFIX: Record<VstepPart1Key, string> = {
  personal: 'P1_Personal',
  pref: 'P1_Pref',
  past: 'P1_Past',
  opinion: 'P1_Opinion',
  future: 'P1_Future',
};

function parseAreExtMap(raw: string): ParsedMapParts | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const parts = cleaned.split('|').map((p) => p.trim()).filter(Boolean);
  const out: ParsedMapParts = {
    tense: '',
    answer: '',
    reason: '',
    example: '',
    extension: '',
  };

  for (const seg of parts) {
    if (/^A\s*:/i.test(seg)) out.answer = seg.replace(/^A\s*:/i, '').trim();
    else if (/^R\s*:/i.test(seg)) out.reason = seg.replace(/^R\s*:/i, '').trim();
    else if (/^E\s*:/i.test(seg)) out.example = seg.replace(/^E\s*:/i, '').trim();
    else if (/^Ext\s*:/i.test(seg)) out.extension = seg.replace(/^Ext\s*:/i, '').trim();
    else if (!out.tense) out.tense = seg;
  }

  if (!out.answer && !out.reason && !out.example && !out.extension) return null;
  return out;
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

function normalizeForMatch(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function chunkMatchesSpeech(chunk: string, spokenText: string): boolean {
  const target = normalizeForMatch(chunk);
  const hay = normalizeForMatch(spokenText);
  if (!target || !hay) return false;
  if (hay.includes(target)) return true;
  const words = target.split(' ').filter((w) => w.length > 2);
  if (words.length >= 3) {
    const matched = words.filter((w) => hay.includes(w)).length;
    return matched >= Math.max(2, words.length - 1);
  }
  return false;
}

function emptyQuestions(): VstepQuestionItem[] {
  return [
    { key: 'personal', labelVi: 'Cá nhân', labelEn: 'Personal', question: '', map: '', sample: '' },
    { key: 'pref', labelVi: 'Sở thích', labelEn: 'Preference', question: '', map: '', sample: '' },
    { key: 'past', labelVi: 'Quá khứ', labelEn: 'Past', question: '', map: '', sample: '' },
    { key: 'opinion', labelVi: 'Quan điểm', labelEn: 'Opinion', question: '', map: '', sample: '' },
    { key: 'future', labelVi: 'Tương lai', labelEn: 'Future', question: '', map: '', sample: '' },
  ];
}

export function VstepView({
  topics,
  bridgeConfig,
  language,
  palette,
  speechSettings,
  onAddTopic,
  onUpdateTopic,
  onDeleteTopic,
  onSaveChunkToShelf,
  onLogStudyMinutes,
}: VstepViewProps) {
  const isVi = language === 'vi';
  const [activeSkill, setActiveSkill] = useState<VstepSkill>('speaking');
  const [selectedTopicId, setSelectedTopicId] = useState<string>(topics[0]?.id ?? '');
  const [activeQIndex, setActiveQIndex] = useState<number>(0);

  // Voice & coaching toggles
  const [voiceName, setVoiceName] = useState<string>('Zephyr');
  const [shortMode, setShortMode] = useState<boolean>(true);
  const [showMapHint, setShowMapHint] = useState<boolean>(true);
  const [showSample, setShowSample] = useState<boolean>(true);

  // Sample editing & Notion sync state
  const [isEditingSample, setIsEditingSample] = useState<boolean>(false);
  const [sampleDraft, setSampleDraft] = useState<string>('');
  const [sampleSyncStatus, setSampleSyncStatus] = useState<string | null>(null);
  const [isSyncingSample, setIsSyncingSample] = useState<boolean>(false);
  const [isLinkingNotion, setIsLinkingNotion] = useState<boolean>(false);
  const [linkNotionDraft, setLinkNotionDraft] = useState<string>('');
  const [isRefreshingTopic, setIsRefreshingTopic] = useState<boolean>(false);

  // Live session state
  const [voiceEngine, setVoiceEngine] = useState<'live' | 'turn'>('live');
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('idle');
  const [turnStatus, setTurnStatus] = useState<'idle' | 'recording' | 'thinking'>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [serverLiveReady, setServerLiveReady] = useState<boolean | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [aiSpeaking, setAiSpeaking] = useState<boolean>(false);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [callSeconds, setCallSeconds] = useState<number>(0);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [usedChunks, setUsedChunks] = useState<string[]>([]);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // Add topic modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [notionUrlInput, setNotionUrlInput] = useState<string>('');
  const [notionFetchStatus, setNotionFetchStatus] = useState<string | null>(null);
  const [isFetchingNotion, setIsFetchingNotion] = useState<boolean>(false);
  const [showManualPaste, setShowManualPaste] = useState<boolean>(false);
  const [pasteRaw, setPasteRaw] = useState<string>('');
  const [newTitle, setNewTitle] = useState<string>('');
  const [newTheme, setNewTheme] = useState<string>('');
  const [newTopicLabel, setNewTopicLabel] = useState<string>('');
  const [newVocabRaw, setNewVocabRaw] = useState<string>('');
  const [newChunkRaw, setNewChunkRaw] = useState<string>('');
  const [newQuestions, setNewQuestions] = useState<VstepQuestionItem[]>(emptyQuestions);

  // Refs for WebSocket & Web Audio lifecycle
  const wsRef = useRef<WebSocket | null>(null);
  const playerRef = useRef<Pcm24kPlayer | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const isMutedRef = useRef<boolean>(false);
  const liveStatusRef = useRef<LiveStatus>('idle');
  const activeTopicRef = useRef<VstepTopic | undefined>(undefined);
  const callStartRef = useRef<number | null>(null);
  const lastRmsUpdateRef = useRef<number>(0);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const turnStartRef = useRef<number | null>(null);

  const activeTopic = useMemo(() => {
    return topics.find((t) => t.id === selectedTopicId) ?? topics[0];
  }, [topics, selectedTopicId]);

  const activeQuestion = activeTopic?.questions[activeQIndex] ?? activeTopic?.questions[0];
  const parsedMap = useMemo(
    () => (activeQuestion?.map ? parseAreExtMap(activeQuestion.map) : null),
    [activeQuestion?.map]
  );

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    liveStatusRef.current = liveStatus;
  }, [liveStatus]);

  useEffect(() => {
    activeTopicRef.current = activeTopic;
  }, [activeTopic]);

  useEffect(() => {
    setSampleDraft(activeQuestion?.sample ?? '');
    setIsEditingSample(false);
    setSampleSyncStatus(null);
  }, [activeTopic?.id, activeQIndex, activeQuestion?.sample]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [transcript]);

  // Check server live backend availability on mount (auto-switch to free Apps Script turn mode on Vercel)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/vstep/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const ok = Boolean(data && data.liveAvailable === true);
        setServerLiveReady(ok);
        if (!ok) {
          setVoiceEngine('turn');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setServerLiveReady(false);
          setVoiceEngine('turn');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Call duration timer
  useEffect(() => {
    if (liveStatus !== 'ready') {
      setCallSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      if (callStartRef.current) {
        setCallSeconds(Math.floor((Date.now() - callStartRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [liveStatus]);

  // Clean up mic & WebSocket on unmount
  useEffect(() => {
    return () => {
      stopLiveCall(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (topics.length > 0 && !topics.some((t) => t.id === selectedTopicId)) {
      setSelectedTopicId(topics[0].id);
      setActiveQIndex(0);
    }
  }, [topics, selectedTopicId]);

  const appendTranscriptDelta = (role: 'user' | 'ai', delta: string) => {
    if (!delta) return;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        const next = [...prev];
        next[next.length - 1] = {
          ...last,
          text: `${last.text}${delta}`,
        };
        return next;
      }
      return [...prev, { id: `${role}-${Date.now()}-${Math.random()}`, role, text: delta }];
    });
  };

  useEffect(() => {
    if (!activeTopic) return;
    const allUserSpeech = transcript
      .filter((t) => t.role === 'user')
      .map((t) => t.text)
      .join(' ');
    if (!allUserSpeech) return;
    setUsedChunks((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (const chunk of activeTopic.mainChunking) {
        if (!next.has(chunk) && chunkMatchesSpeech(chunk, allUserSpeech)) {
          next.add(chunk);
          changed = true;
        }
      }
      return changed ? Array.from(next) : prev;
    });
  }, [transcript, activeTopic]);

  const teardownAudioInput = () => {
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (inputCtxRef.current) {
      try {
        void inputCtxRef.current.close();
      } catch {
        // ignore
      }
      inputCtxRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
    }
    setMicLevel(0);
  };

  const stopLiveCall = (logMinutes = true) => {
    if (logMinutes && callStartRef.current && onLogStudyMinutes) {
      const elapsedMin = Math.floor((Date.now() - callStartRef.current) / 60000);
      if (elapsedMin >= 1) {
        onLogStudyMinutes(elapsedMin);
      }
    }
    callStartRef.current = null;

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    teardownAudioInput();
    playerRef.current?.dispose();
    playerRef.current = null;
    setAiSpeaking(false);
    setLiveStatus('idle');
    setIsMuted(false);
  };

  const startLiveCall = async () => {
    if (!activeTopic) return;
    setLiveError(null);
    setLiveStatus('connecting');

    const player = new Pcm24kPlayer((speaking) => setAiSpeaking(speaking));
    player.unlock();
    playerRef.current = player;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;
    } catch {
      setLiveError(
        isVi
          ? 'Chưa cấp quyền micro. Hãy cho phép mic trên trình duyệt rồi bấm lại.'
          : 'Microphone access denied. Please allow mic permission and try again.'
      );
      setLiveStatus('error');
      player.dispose();
      playerRef.current = null;
      return;
    }

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${wsProtocol}//${window.location.host}/live`);
    wsRef.current = ws;

    ws.onopen = () => {
      const systemInstruction = buildVstepLiveSystemPrompt(
        activeTopic,
        activeQIndex,
        usedChunks,
        showMapHint,
        shortMode
      );
      ws.send(
        JSON.stringify({
          type: 'start',
          config: {
            voiceName,
            systemInstruction,
          },
        })
      );
    };

    ws.onmessage = (event) => {
      let msg: {
        type: string;
        status?: string;
        data?: string;
        text?: string;
        message?: string;
      };
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === 'status') {
        if (msg.status === 'ready') {
          setLiveStatus('ready');
          callStartRef.current = Date.now();
          startMicStreaming(stream, ws);
        } else if (msg.status === 'closed') {
          stopLiveCall(true);
        }
        return;
      }

      if (msg.type === 'audio' && msg.data) {
        playerRef.current?.playBase64Chunk(msg.data);
        return;
      }

      if (msg.type === 'interrupted') {
        playerRef.current?.interrupt();
        return;
      }

      if (msg.type === 'inputTranscript' && msg.text) {
        appendTranscriptDelta('user', msg.text);
        return;
      }

      if (msg.type === 'outputTranscript' && msg.text) {
        appendTranscriptDelta('ai', msg.text);
        return;
      }

      if (msg.type === 'error') {
        setLiveError(
          msg.message ||
            (isVi
              ? 'Không kết nối được giọng nói trực tiếp. Hãy kiểm tra GEMINI_API_KEY.'
              : 'Live voice connection failed. Please check server GEMINI_API_KEY.')
        );
        setLiveStatus('error');
        teardownAudioInput();
      }
    };

    ws.onerror = () => {
      if (liveStatusRef.current !== 'idle') {
        setLiveError(
          isVi
            ? 'Không kết nối được server /live. Mở lại đúng link AI Studio để gọi live.'
            : 'Could not reach the /live voice server.'
        );
        setLiveStatus('error');
        teardownAudioInput();
      }
    };

    ws.onclose = () => {
      if (liveStatusRef.current === 'ready' || liveStatusRef.current === 'connecting') {
        teardownAudioInput();
        setAiSpeaking(false);
        setLiveStatus('idle');
      }
    };
  };

  const startMicStreaming = (stream: MediaStream, ws: WebSocket) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const inputCtx = new AudioCtx({ sampleRate: 16000 });
    inputCtxRef.current = inputCtx;
    if (inputCtx.state === 'suspended') {
      void inputCtx.resume();
    }

    const source = inputCtx.createMediaStreamSource(stream);
    const processor = inputCtx.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;

    source.connect(processor);
    processor.connect(inputCtx.destination);

    processor.onaudioprocess = (e) => {
      if (ws.readyState !== WebSocket.OPEN || isMutedRef.current) {
        if (Date.now() - lastRmsUpdateRef.current > 120) {
          lastRmsUpdateRef.current = Date.now();
          setMicLevel(0);
        }
        return;
      }
      const rawSamples = e.inputBuffer.getChannelData(0);
      const resampled = downsampleTo16k(rawSamples, inputCtx.sampleRate);

      const now = Date.now();
      if (now - lastRmsUpdateRef.current > 80) {
        lastRmsUpdateRef.current = now;
        setMicLevel(computeRmsLevel(resampled));
      }

      const b64 = float32ToPcm16Base64(resampled);
      ws.send(JSON.stringify({ type: 'audio', data: b64 }));
    };
  };

  const sendLivePrompt = (text: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      playerRef.current?.interrupt();
      wsRef.current.send(JSON.stringify({ type: 'text', text }));
    }
  };

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = () => reject(new Error('Could not read recorded audio.'));
      reader.readAsDataURL(blob);
    });

  const sendTurnToAppsScript = async (opts: {
    audioBase64?: string;
    audioMimeType?: string;
    promptText?: string;
  }) => {
    if (!activeTopic) return;
    const webhook = bridgeConfig.sheetWebhookUrl.trim();
    if (!webhook) {
      setLiveError(
        isVi
          ? 'Chưa dán link Apps Script /exec ở mục Cầu nối (Bridge). Vào Cầu nối dán link để dùng miễn phí trên điện thoại.'
          : 'Missing Apps Script /exec URL in Bridge tab.'
      );
      setTurnStatus('idle');
      return;
    }

    setLiveError(null);
    setTurnStatus('thinking');
    try {
      const systemInstruction = buildVstepLiveSystemPrompt(
        activeTopic,
        activeQIndex,
        usedChunks,
        showMapHint,
        shortMode
      );
      const res = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'vstepVoiceTurn',
          systemInstruction,
          history: transcript.slice(-8).map((t) => ({ role: t.role, text: t.text })),
          audioBase64: opts.audioBase64 || '',
          audioMimeType: opts.audioMimeType || '',
          promptText: opts.promptText || '',
        }),
      });
      const json = await res.json();
      if (json.status !== 'ok') {
        throw new Error(
          json.message ||
            (isVi
              ? 'Chưa phản hồi được. Hãy copy mã Apps Script mới nhất ở Cầu nối và deploy New version.'
              : 'Apps Script error. Please redeploy the latest Apps Script version.')
        );
      }
      if (json.userTranscript) {
        setTranscript((prev) => [
          ...prev,
          { id: `user-${Date.now()}`, role: 'user', text: String(json.userTranscript) },
        ]);
      }
      if (json.aiReply) {
        const reply = String(json.aiReply).trim();
        setTranscript((prev) => [
          ...prev,
          { id: `ai-${Date.now() + 1}`, role: 'ai', text: reply },
        ]);
        speakText(reply, speechSettings);
      }
      if (onLogStudyMinutes && turnStartRef.current) {
        const elapsedMin = Math.floor((Date.now() - turnStartRef.current) / 60000);
        if (elapsedMin >= 1) {
          onLogStudyMinutes(elapsedMin);
          turnStartRef.current = Date.now();
        }
      }
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : isVi
          ? 'Lỗi kết nối Apps Script.'
          : 'Could not reach Apps Script webhook.'
      );
    } finally {
      setTurnStatus('idle');
    }
  };

  const startTurnRecording = async () => {
    if (!activeTopic) return;
    setLiveError(null);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (!turnStartRef.current) turnStartRef.current = Date.now();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedMime =
        typeof MediaRecorder !== 'undefined'
          ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported?.(m)) || ''
          : '';

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || supportedMime || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        recordStreamRef.current?.getTracks().forEach((tr) => tr.stop());
        recordStreamRef.current = null;
        if (blob.size < 400) {
          setLiveError(
            isVi
              ? 'Đoạn ghi âm quá ngắn. Hãy giữ mic nói ít nhất 1 giây rồi bấm gửi.'
              : 'Recording too short. Speak for at least 1 second.'
          );
          setTurnStatus('idle');
          return;
        }
        try {
          const b64 = await blobToBase64(blob);
          const cleanMime = mimeType.split(';')[0] || 'audio/webm';
          await sendTurnToAppsScript({ audioBase64: b64, audioMimeType: cleanMime });
        } catch {
          setLiveError(isVi ? 'Không đọc được file ghi âm.' : 'Failed to encode audio.');
          setTurnStatus('idle');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setTurnStatus('recording');
    } catch {
      setLiveError(
        isVi
          ? 'Chưa cấp quyền micro. Hãy cho phép mic trên trình duyệt rồi bấm lại.'
          : 'Microphone access denied.'
      );
      setTurnStatus('idle');
    }
  };

  const stopAndSendTurnRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      setTurnStatus('thinking');
      recorder.stop();
    }
  };

  const handleSelectQuestion = (index: number) => {
    setActiveQIndex(index);
    const q = activeTopic?.questions[index];
    if (!q) return;
    if (voiceEngine === 'live' && liveStatus === 'ready') {
      sendLivePrompt(
        `Let's jump to Q${index + 1} (${q.labelEn}): "${q.question}". Please ask it naturally now and remind me of 1-2 fresh unused chunks.`
      );
    } else if (voiceEngine === 'turn' && bridgeConfig.sheetWebhookUrl.trim()) {
      void sendTurnToAppsScript({
        promptText: `Let's switch to Q${index + 1} (${q.labelEn}): "${q.question}". Ask it warmly in 1-2 short sentences and suggest 1-2 fresh unused chunks.`,
      });
    }
  };

  const handleSaveSample = async (customText?: string) => {
    if (!activeTopic || !activeQuestion) return;
    const textToSave = (customText ?? sampleDraft).trim();
    const updatedTopic: VstepTopic = {
      ...activeTopic,
      questions: activeTopic.questions.map((q, idx) =>
        idx === activeQIndex ? { ...q, sample: textToSave } : q
      ),
    };
    onUpdateTopic(updatedTopic);
    setSampleDraft(textToSave);
    setIsEditingSample(false);
    setShowSample(true);

    const webhook = bridgeConfig.sheetWebhookUrl.trim();
    const pageId = activeTopic.sourceUrl ? extractNotionPageId(activeTopic.sourceUrl) : null;
    if (!webhook || !pageId) {
      setSampleSyncStatus(
        isVi
          ? activeTopic.sourceUrl
            ? 'Đã lưu trên máy (chưa gắn link Apps Script ở Cầu nối nên chưa đẩy lên Notion).'
            : 'Đã lưu trên máy (gắn link trang Notion để tự cập nhật thẳng về Notion).'
          : 'Saved locally (link a Notion page + Apps Script URL to sync back).'
      );
      return;
    }

    setIsSyncingSample(true);
    setSampleSyncStatus(isVi ? 'Đang cập nhật về Notion...' : 'Updating Notion...');
    try {
      const propertyName = `${NOTION_PROP_PREFIX[activeQuestion.key]}_Sample`;
      const res = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'updateVstepNotionSample',
          pageId,
          propertyName,
          value: textToSave,
        }),
      });
      const json = await res.json();
      if (json.status === 'ok') {
        setSampleSyncStatus(
          isVi
            ? `✓ Đã cập nhật ${propertyName} thẳng vào Notion!`
            : `✓ Synced ${propertyName} to Notion!`
        );
      } else {
        setSampleSyncStatus(
          isVi
            ? `Đã lưu trên máy · Chưa đẩy được Notion (${json.message || 'cần deploy lại Apps Script mới nhất'}).`
            : `Saved locally · Notion sync failed (${json.message || 'redeploy Apps Script'}).`
        );
      }
    } catch {
      setSampleSyncStatus(
        isVi
          ? 'Đã lưu trên máy · Lỗi mạng khi đẩy Notion (kiểm tra đã cập nhật mã Apps Script mới chưa).'
          : 'Saved locally · Could not reach Apps Script webhook.'
      );
    } finally {
      setIsSyncingSample(false);
    }
  };

  const fetchTopicFromNotionUrl = async (rawUrl: string): Promise<Partial<VstepTopic> | null> => {
    const webhook = bridgeConfig.sheetWebhookUrl.trim();
    if (!webhook) {
      throw new Error(
        isVi
          ? 'Chưa có link Apps Script Web App trong mục Cầu nối (Bridge).'
          : 'Missing Apps Script Web App URL in Bridge tab.'
      );
    }
    const pageId = extractNotionPageId(rawUrl);
    if (!pageId) {
      throw new Error(
        isVi
          ? 'Link Notion chưa hợp lệ. Hãy copy link trang bài VSTEP (có mã 32 ký tự).'
          : 'Invalid Notion page URL.'
      );
    }
    const sep = webhook.includes('?') ? '&' : '?';
    const res = await fetch(
      `${webhook}${sep}action=pullVstepNotion&pageId=${encodeURIComponent(pageId)}`
    );
    const json = await res.json();
    if (json.status !== 'ok' || !json.topic) {
      throw new Error(
        json.message ||
          (isVi
            ? 'Không kéo được trang Notion. Hãy chắc chắn đã copy mã Apps Script mới nhất & cấp Connections cho trang.'
            : 'Could not pull Notion page. Redeploy the latest Apps Script and share page with your integration.')
      );
    }
    return {
      ...json.topic,
      sourceUrl: rawUrl.trim(),
    };
  };

  const handlePullNotionIntoModal = async () => {
    setNotionFetchStatus(null);
    setIsFetchingNotion(true);
    try {
      const fetched = await fetchTopicFromNotionUrl(notionUrlInput);
      if (!fetched) return;
      if (fetched.title) setNewTitle(fetched.title);
      if (fetched.theme) setNewTheme(fetched.theme);
      if (fetched.topic) setNewTopicLabel(fetched.topic);
      if (fetched.mainVocab?.length) setNewVocabRaw(fetched.mainVocab.join(', '));
      if (fetched.mainChunking?.length) setNewChunkRaw(fetched.mainChunking.join(', '));
      if (fetched.questions?.length) {
        setNewQuestions(
          emptyQuestions().map((base) => {
            const hit = fetched.questions?.find((q) => q.key === base.key);
            return hit ? { ...base, ...hit } : base;
          })
        );
      }
      setNotionFetchStatus(
        isVi
          ? `✓ Đã tự điền “${fetched.title}” (${fetched.questions?.length ?? 0} câu hỏi, ${fetched.mainChunking?.length ?? 0} chunks). Bấm Lưu bài luyện!`
          : `✓ Loaded “${fetched.title}” (${fetched.questions?.length ?? 0} questions). Click Save!`
      );
    } catch (err) {
      setNotionFetchStatus(err instanceof Error ? err.message : 'Error');
    } finally {
      setIsFetchingNotion(false);
    }
  };

  const handleRefreshActiveTopicFromNotion = async () => {
    if (!activeTopic?.sourceUrl) return;
    setIsRefreshingTopic(true);
    setSampleSyncStatus(isVi ? 'Đang kéo bản mới từ Notion...' : 'Refreshing from Notion...');
    try {
      const fetched = await fetchTopicFromNotionUrl(activeTopic.sourceUrl);
      if (!fetched) return;
      onUpdateTopic({
        ...activeTopic,
        title: fetched.title || activeTopic.title,
        theme: fetched.theme || activeTopic.theme,
        topic: fetched.topic || activeTopic.topic,
        mainVocab: fetched.mainVocab?.length ? fetched.mainVocab : activeTopic.mainVocab,
        mainChunking: fetched.mainChunking?.length
          ? fetched.mainChunking
          : activeTopic.mainChunking,
        questions: fetched.questions?.length ? fetched.questions : activeTopic.questions,
      });
      setSampleSyncStatus(isVi ? '✓ Đã đồng bộ mới nhất từ Notion!' : '✓ Refreshed from Notion!');
    } catch (err) {
      setSampleSyncStatus(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setIsRefreshingTopic(false);
    }
  };

  const handleQuickSaveChunk = (phrase: string) => {
    if (!activeTopic) return;
    const sampleSentence =
      activeTopic.questions.find((q) =>
        q.sample.toLowerCase().includes(phrase.toLowerCase())
      )?.sample || '';

    let contextBefore = '';
    let contextAfter = '';
    if (sampleSentence) {
      const idx = sampleSentence.toLowerCase().indexOf(phrase.toLowerCase());
      if (idx >= 0) {
        contextBefore = sampleSentence.slice(0, idx);
        contextAfter = sampleSentence.slice(idx + phrase.length);
      } else {
        contextAfter = ` — ${sampleSentence}`;
      }
    } else {
      contextAfter = ` (VSTEP · ${activeTopic.topic})`;
    }

    onSaveChunkToShelf(
      {
        folderId: '__new__',
        chunk: phrase,
        contextBefore,
        contextAfter,
        meaning: `VSTEP · ${activeTopic.topic}`,
        usageNote: `${activeTopic.title} (${activeTopic.theme})`,
        topic: `VSTEP · ${activeTopic.topic}`,
        sourceLabel: 'VSTEP Speaking',
        pass: phrase.split(/\s+/).length >= 3 ? 'pass2' : 'pass1',
        distractors: ['daily habit', 'brief rest', 'steady focus'],
        colorHex: palette.accent,
      },
      `VSTEP · ${activeTopic.topic}`
    );

    setSavedToast(phrase);
    window.setTimeout(() => setSavedToast(null), 2200);
  };

  const handleParseNotionPaste = () => {
    const parsed = parseNotionVstepText(pasteRaw);
    if (parsed.title) setNewTitle(parsed.title);
    if (parsed.theme) setNewTheme(parsed.theme);
    if (parsed.topic) setNewTopicLabel(parsed.topic);
    if (parsed.mainVocab?.length) setNewVocabRaw(parsed.mainVocab.join(', '));
    if (parsed.mainChunking?.length) setNewChunkRaw(parsed.mainChunking.join(', '));
    if (parsed.questions?.length) {
      setNewQuestions((prev) =>
        prev.map((item) => {
          const hit = parsed.questions?.find((q) => q.key === item.key);
          return hit ? { ...item, ...hit } : item;
        })
      );
    }
  };

  const handleCreateTopic = () => {
    const cleanTitle = newTitle.trim();
    const validQs = newQuestions.filter((q) => q.question.trim().length > 0);
    if (!cleanTitle || validQs.length === 0) return;

    const created: VstepTopic = {
      id: `vstep-${Date.now()}`,
      title: cleanTitle,
      skillTag: 'Speaking',
      theme: newTheme.trim() || 'General',
      topic: newTopicLabel.trim() || cleanTitle,
      mainVocab: newVocabRaw
        .split(/[,;\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
      mainChunking: newChunkRaw
        .split(/[,;\n|]/)
        .map((s) => s.trim())
        .filter(Boolean),
      questions: validQs,
      sourceUrl: notionUrlInput.trim() || undefined,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    onAddTopic(created);
    setSelectedTopicId(created.id);
    setActiveQIndex(0);
    setTranscript([]);
    setUsedChunks([]);
    setIsAddModalOpen(false);
    setNotionUrlInput('');
    setNotionFetchStatus(null);
    setPasteRaw('');
    setNewTitle('');
    setNewTheme('');
    setNewTopicLabel('');
    setNewVocabRaw('');
    setNewChunkRaw('');
    setNewQuestions(emptyQuestions());
  };

  const formattedTime = `${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(
    callSeconds % 60
  ).padStart(2, '0')}`;

  const orbScale =
    liveStatus === 'ready'
      ? aiSpeaking
        ? 1.12
        : 1 + micLevel * 0.22
      : 1;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Header + Skill Dropdown */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div style={{ color: palette.canvasInkPrimary, textShadow: palette.canvasTextShadow }}>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight">
            {isVi ? 'Phòng luyện VSTEP' : 'VSTEP Studio'}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm" style={{ color: palette.canvasInkMuted }}>
            {isVi
              ? 'Luyện nói trực tiếp với AI theo bài Notion · Gợi ý đổi cụm từ tự nhiên.'
              : 'Live voice practice from your Notion topics · Natural chunk rotation.'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <label
            htmlFor="vstep-skill-select"
            style={{ color: palette.canvasInkMuted }}
            className="text-xs font-medium whitespace-nowrap"
          >
            {isVi ? 'Kỹ năng:' : 'Skill:'}
          </label>
          <select
            id="vstep-skill-select"
            value={activeSkill}
            onChange={(e) => setActiveSkill(e.target.value as VstepSkill)}
            style={{
              backgroundColor: palette.bgSurface,
              borderColor: palette.borderInput,
              color: palette.inkPrimary,
            }}
            className="rounded-xl border px-3 py-2 text-xs sm:text-sm font-medium shadow-xs outline-none cursor-pointer"
          >
            <option value="speaking">Speaking (Part 1 Live)</option>
            <option value="listening">Listening ({isVi ? 'Sắp mở' : 'Soon'})</option>
            <option value="reading">Reading ({isVi ? 'Sắp mở' : 'Soon'})</option>
            <option value="writing">Writing ({isVi ? 'Sắp mở' : 'Soon'})</option>
          </select>
        </div>
      </div>

      {activeSkill !== 'speaking' ? (
        <div
          style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
          className="rounded-3xl border p-6 sm:p-10 text-center shadow-xs"
        >
          <div
            style={{ backgroundColor: palette.bgTintA, color: palette.accent }}
            className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl"
          >
            {activeSkill === 'listening' && <Headphones className="h-6 w-6" />}
            {activeSkill === 'reading' && <BookOpen className="h-6 w-6" />}
            {activeSkill === 'writing' && <PenTool className="h-6 w-6" />}
          </div>
          <h2 className="font-editorial text-xl font-semibold capitalize">
            {activeSkill} — {isVi ? 'Đang mở rộng tiếp theo' : 'Coming next'}
          </h2>
          <p
            style={{ color: palette.inkMuted }}
            className="mx-auto mt-2 max-w-md text-xs sm:text-sm leading-relaxed"
          >
            {isVi
              ? 'Speaking Part 1 (gọi nói trực tiếp với AI) đã dùng được ngay. 3 kỹ năng còn lại sẽ dùng chung kho bài Notion này.'
              : 'Speaking Part 1 live voice is ready now. Other skills will share this Notion topic library.'}
          </p>
          <button
            type="button"
            onClick={() => setActiveSkill('speaking')}
            style={{ backgroundColor: palette.accent, color: palette.accentText }}
            className="mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-medium hover:opacity-90 cursor-pointer"
          >
            <Mic className="h-3.5 w-3.5" />
            {isVi ? 'Quay lại Speaking' : 'Back to Speaking'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* ROW 1 (Full Width): Topic + Q1-Q5 Dropdown + Active Question + A-R-E-Ext Map + Editable Sample */}
          {activeTopic && (
            <section
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
              className="rounded-3xl border p-4 sm:p-5 shadow-xs space-y-3.5"
            >
              {/* Top control row: Topic selector + Q1-Q5 dropdown + Notion link/add */}
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <select
                  aria-label={isVi ? 'Chọn chủ đề VSTEP' : 'Select VSTEP topic'}
                  value={activeTopic.id}
                  onChange={(e) => {
                    if (liveStatus === 'ready') stopLiveCall(true);
                    setSelectedTopicId(e.target.value);
                    setActiveQIndex(0);
                    setUsedChunks([]);
                    setTranscript([]);
                  }}
                  style={{
                    backgroundColor: palette.bgInput,
                    borderColor: palette.borderInput,
                    color: palette.inkPrimary,
                  }}
                  className="min-w-0 w-full truncate rounded-xl border px-3 py-2 text-xs sm:text-sm font-semibold outline-none"
                >
                  {topics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.title} ({tp.topic})
                    </option>
                  ))}
                </select>

                <select
                  aria-label={isVi ? 'Chọn câu hỏi Part 1' : 'Select Part 1 question'}
                  value={activeQIndex}
                  onChange={(e) => handleSelectQuestion(Number(e.target.value))}
                  style={{
                    backgroundColor: palette.bgInput,
                    borderColor: palette.borderInput,
                    color: palette.inkPrimary,
                  }}
                  className="min-w-0 w-full truncate rounded-xl border px-3 py-2 text-xs sm:text-sm font-medium outline-none"
                >
                  {activeTopic.questions.map((q, idx) => (
                    <option key={q.key} value={idx}>
                      Q{idx + 1} · {isVi ? q.labelVi : q.labelEn} — {q.question}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1.5">
                  {activeTopic.sourceUrl ? (
                    <button
                      type="button"
                      disabled={isRefreshingTopic}
                      onClick={handleRefreshActiveTopicFromNotion}
                      title={isVi ? 'Kéo lại dữ liệu mới từ Notion' : 'Refresh from Notion'}
                      style={{
                        backgroundColor: palette.bgSoft,
                        borderColor: palette.borderInput,
                        color: palette.inkPrimary,
                      }}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border hover:opacity-80 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isRefreshingTopic ? 'animate-spin' : ''}`}
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkNotionDraft(activeTopic.sourceUrl || '');
                        setIsLinkingNotion((v) => !v);
                      }}
                      title={isVi ? 'Gắn link trang Notion cho bài này' : 'Link Notion page URL'}
                      style={{
                        backgroundColor: palette.bgSoft,
                        borderColor: palette.borderInput,
                        color: palette.inkMuted,
                      }}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border hover:opacity-85 cursor-pointer"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(true)}
                    style={{
                      backgroundColor: palette.accent,
                      color: palette.accentText,
                    }}
                    className="inline-flex h-9 flex-1 md:flex-none shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium hover:opacity-90 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isVi ? 'Thêm bài' : 'Add Topic'}</span>
                  </button>

                  {topics.length > 1 && (
                    <button
                      type="button"
                      aria-label={isVi ? 'Xóa bài' : 'Delete topic'}
                      onClick={() => onDeleteTopic(activeTopic.id)}
                      style={{ borderColor: palette.borderInput, color: palette.inkMuted }}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border hover:opacity-75 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Optional inline Notion URL linker for existing topic */}
              {isLinkingNotion && (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="url"
                    value={linkNotionDraft}
                    onChange={(e) => setLinkNotionDraft(e.target.value)}
                    placeholder={
                      isVi
                        ? 'Dán link trang Notion của bài này để tự cập nhật Sample...'
                        : 'Paste Notion page URL for this topic...'
                    }
                    style={{
                      backgroundColor: palette.bgInput,
                      borderColor: palette.borderInput,
                      color: palette.inkPrimary,
                    }}
                    className="flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateTopic({
                          ...activeTopic,
                          sourceUrl: linkNotionDraft.trim() || undefined,
                        });
                        setIsLinkingNotion(false);
                        setSampleSyncStatus(
                          isVi ? '✓ Đã gắn link Notion cho bài này.' : '✓ Notion URL saved.'
                        );
                      }}
                      style={{ backgroundColor: palette.accent, color: palette.accentText }}
                      className="rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      {isVi ? 'Lưu link' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsLinkingNotion(false)}
                      style={{ borderColor: palette.borderInput, color: palette.inkMuted }}
                      className="rounded-xl border px-3 py-1.5 text-xs cursor-pointer"
                    >
                      {isVi ? 'Đóng' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}

              {/* Active Question */}
              {activeQuestion && (
                <div
                  style={{ backgroundColor: palette.bgSoft, borderColor: palette.border }}
                  className="rounded-2xl border p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <p
                        style={{ color: palette.inkMuted }}
                        className="text-[11px] font-semibold uppercase tracking-wide"
                      >
                        Q{activeQIndex + 1} · {isVi ? activeQuestion.labelVi : activeQuestion.labelEn} · {activeTopic.theme}
                      </p>
                      <p className="text-sm sm:text-base font-semibold leading-snug">
                        {activeQuestion.question}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {activeQuestion.map && (
                        <button
                          type="button"
                          onClick={() => setShowMapHint((v) => !v)}
                          style={{
                            backgroundColor: showMapHint ? palette.bgTintA : palette.bgSurface,
                            borderColor: showMapHint ? palette.accent : palette.borderInput,
                            color: palette.inkPrimary,
                          }}
                          className="inline-flex h-8 items-center rounded-xl border px-2.5 text-[11px] font-medium hover:opacity-85 cursor-pointer whitespace-nowrap"
                        >
                          {showMapHint
                            ? isVi
                              ? 'Ẩn dàn ý'
                              : 'Hide Map'
                            : isVi
                            ? 'Hiện dàn ý'
                            : 'Show Map'}
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={isVi ? 'Nghe câu hỏi' : 'Listen to question'}
                        onClick={() => speakText(activeQuestion.question, speechSettings)}
                        style={{
                          backgroundColor: palette.bgSurface,
                          borderColor: palette.borderInput,
                          color: palette.inkPrimary,
                        }}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border hover:opacity-80 cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Structured A–R–E–Ext Map */}
                  {showMapHint && activeQuestion.map && (
                    <div
                      style={{ backgroundColor: palette.bgTintA, borderColor: palette.border }}
                      className="rounded-xl border p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide">
                          {isVi ? 'Dàn ý A–R–E–Ext' : 'A–R–E–Ext Outline'}
                        </span>
                        {parsedMap?.tense && (
                          <span
                            style={{ backgroundColor: palette.bgSurface, color: palette.accent }}
                            className="rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                          >
                            {isVi ? 'Thì: ' : 'Tense: '}
                            {parsedMap.tense}
                          </span>
                        )}
                      </div>

                      {parsedMap ? (
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs leading-relaxed">
                          {parsedMap.answer && (
                            <div
                              style={{ backgroundColor: palette.bgSurface }}
                              className="rounded-lg px-2.5 py-1.5"
                            >
                              <span style={{ color: palette.accent }} className="font-bold">
                                A · {isVi ? 'Trả lời:' : 'Answer:'}{' '}
                              </span>
                              <span>{parsedMap.answer}</span>
                            </div>
                          )}
                          {parsedMap.reason && (
                            <div
                              style={{ backgroundColor: palette.bgSurface }}
                              className="rounded-lg px-2.5 py-1.5"
                            >
                              <span style={{ color: palette.accent }} className="font-bold">
                                R · {isVi ? 'Lý do:' : 'Reason:'}{' '}
                              </span>
                              <span>{parsedMap.reason}</span>
                            </div>
                          )}
                          {parsedMap.example && (
                            <div
                              style={{ backgroundColor: palette.bgSurface }}
                              className="rounded-lg px-2.5 py-1.5"
                            >
                              <span style={{ color: palette.accent }} className="font-bold">
                                E · {isVi ? 'Ví dụ:' : 'Example:'}{' '}
                              </span>
                              <span>{parsedMap.example}</span>
                            </div>
                          )}
                          {parsedMap.extension && (
                            <div
                              style={{ backgroundColor: palette.bgSurface }}
                              className="rounded-lg px-2.5 py-1.5"
                            >
                              <span style={{ color: palette.accent }} className="font-bold">
                                Ext · {isVi ? 'Mở rộng:' : 'Extend:'}{' '}
                              </span>
                              <span>{parsedMap.extension}</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs leading-relaxed">{activeQuestion.map}</p>
                      )}
                    </div>
                  )}

                  {/* Editable Sample Answer */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSample((v) => !v)}
                        style={{ color: palette.accent }}
                        className="inline-flex items-center gap-1 text-xs font-semibold hover:opacity-80 cursor-pointer"
                      >
                        {showSample ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        <span>{isVi ? 'Câu trả lời mẫu (Sample)' : 'Sample Answer'}</span>
                      </button>

                      {showSample && !isEditingSample && (
                        <div className="flex items-center gap-2">
                          {activeQuestion.sample && (
                            <button
                              type="button"
                              onClick={() => speakText(activeQuestion.sample, speechSettings)}
                              style={{ color: palette.inkMuted }}
                              className="inline-flex items-center gap-1 text-[11px] font-medium hover:opacity-80 cursor-pointer"
                            >
                              <Volume2 className="h-3 w-3" />
                              {isVi ? 'Nghe' : 'Listen'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSampleDraft(activeQuestion.sample);
                              setIsEditingSample(true);
                            }}
                            style={{ color: palette.inkPrimary }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold hover:opacity-75 cursor-pointer"
                          >
                            <PenLine className="h-3 w-3" />
                            {isVi ? 'Sửa mẫu' : 'Edit'}
                          </button>
                        </div>
                      )}
                    </div>

                    {showSample &&
                      (isEditingSample ? (
                        <div className="space-y-2">
                          <textarea
                            rows={3}
                            value={sampleDraft}
                            onChange={(e) => setSampleDraft(e.target.value)}
                            placeholder={
                              isVi
                                ? 'Nhập câu trả lời mẫu ngắn gọn, ưng ý nhất...'
                                : 'Write your preferred concise sample answer...'
                            }
                            style={{
                              backgroundColor: palette.bgSurface,
                              borderColor: palette.borderInput,
                              color: palette.inkPrimary,
                            }}
                            className="w-full rounded-xl border p-2.5 text-xs sm:text-sm leading-relaxed outline-none"
                          />
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSampleDraft(activeQuestion.sample);
                                setIsEditingSample(false);
                              }}
                              style={{ borderColor: palette.borderInput, color: palette.inkMuted }}
                              className="rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer"
                            >
                              {isVi ? 'Hủy' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              disabled={isSyncingSample}
                              onClick={() => void handleSaveSample()}
                              style={{ backgroundColor: palette.accent, color: palette.accentText }}
                              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium hover:opacity-90 cursor-pointer"
                            >
                              <Save className="h-3 w-3" />
                              {activeTopic.sourceUrl
                                ? isVi
                                  ? 'Lưu & cập nhật Notion'
                                  : 'Save & Sync Notion'
                                : isVi
                                ? 'Lưu mẫu'
                                : 'Save sample'}
                            </button>
                          </div>
                        </div>
                      ) : activeQuestion.sample ? (
                        <div
                          style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
                          className="rounded-xl border px-3 py-2.5 text-xs sm:text-sm leading-relaxed"
                        >
                          {activeQuestion.sample}
                        </div>
                      ) : (
                        <p style={{ color: palette.inkMuted }} className="text-xs italic">
                          {isVi
                            ? 'Chưa có câu mẫu cho câu này. Bấm "Sửa mẫu" hoặc chọn từ gợi ý AI bên dưới.'
                            : 'No sample yet. Click Edit or save an AI reply below.'}
                        </p>
                      ))}

                    {sampleSyncStatus && (
                      <p style={{ color: palette.accent }} className="text-[11px] font-medium">
                        {sampleSyncStatus}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ROW 2 (2-Column Split): LEFT = Live Transcript | RIGHT = Live Voice Call Stage */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch">
            {/* LEFT: Live Transcript (Always visible for easy following) */}
            <section
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
              className="flex flex-col rounded-3xl border p-4 sm:p-5 shadow-xs min-h-[290px]"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: palette.border }}>
                <h2 className="inline-flex items-center gap-2 font-editorial text-lg font-semibold">
                  <MessageSquareText className="h-4 w-4" style={{ color: palette.accent }} />
                  {isVi ? 'Transcript trực tiếp' : 'Live Transcript'}
                </h2>
                {transcript.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTranscript([])}
                    style={{ color: palette.inkMuted }}
                    className="text-[11px] hover:underline cursor-pointer"
                  >
                    {isVi ? 'Xóa hội thoại' : 'Clear'}
                  </button>
                )}
              </div>

              <div className="mt-3 flex-1 max-h-[340px] overflow-y-auto space-y-2.5 pr-1 text-xs sm:text-sm">
                {transcript.length === 0 ? (
                  <div
                    style={{ color: palette.inkMuted }}
                    className="flex h-full min-h-[180px] flex-col items-center justify-center text-center px-4"
                  >
                    <p className="font-medium">
                      {isVi
                        ? 'Lời bạn nói và phản hồi của giám khảo AI sẽ chạy trực tiếp tại đây.'
                        : 'Your speech and the AI examiner replies appear live here.'}
                    </p>
                    <p className="mt-1.5 text-[11px] opacity-80">
                      {isVi
                        ? 'Thích câu gợi ý nào của AI? Bấm "Dùng làm Sample" để lưu thẳng về ô câu mẫu phía trên.'
                        : 'Like an AI suggestion? Tap "Use as Sample" to save it straight above.'}
                    </p>
                  </div>
                ) : (
                  transcript.map((turn) => (
                    <div
                      key={turn.id}
                      className={`rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                        turn.role === 'user' ? 'ml-6 sm:ml-10' : 'mr-4 sm:mr-8'
                      }`}
                      style={{
                        backgroundColor:
                          turn.role === 'user' ? palette.bgTintA : palette.bgSoft,
                        color: palette.inkPrimary,
                      }}
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span
                          style={{ color: palette.inkMuted }}
                          className="text-[10px] font-semibold uppercase"
                        >
                          {turn.role === 'user' ? (isVi ? 'Bạn' : 'You') : 'AI Examiner'}
                        </span>
                        {turn.role === 'ai' && (
                          <button
                            type="button"
                            onClick={() => void handleSaveSample(turn.text)}
                            style={{ color: palette.accent }}
                            className="text-[10px] font-semibold hover:underline cursor-pointer"
                          >
                            {isVi ? 'Dùng làm Sample' : 'Use as Sample'}
                          </button>
                        )}
                      </div>
                      <p>{turn.text}</p>
                    </div>
                  ))
                )}
                <div ref={transcriptEndRef} />
              </div>
            </section>

            {/* RIGHT: Voice Call Stage (Live WebSocket OR Free Apps Script Turn-by-Turn for Vercel) */}
            <section
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
              className="flex flex-col justify-between rounded-3xl border p-4 sm:p-5 shadow-xs space-y-4"
            >
              {/* Mode Switcher */}
              <div className="flex items-center justify-between gap-2">
                <div
                  style={{ backgroundColor: palette.bgSoft, borderColor: palette.border }}
                  className="inline-flex w-full rounded-xl border p-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (liveStatus === 'ready') stopLiveCall(true);
                      setLiveError(null);
                      setVoiceEngine('turn');
                    }}
                    style={{
                      backgroundColor: voiceEngine === 'turn' ? palette.accent : 'transparent',
                      color: voiceEngine === 'turn' ? palette.accentText : palette.inkMuted,
                    }}
                    className="flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {isVi ? 'Nói từng lượt (Free · Vercel)' : 'Turn Voice (Free)'}
                  </button>
                  <button
                    type="button"
                    disabled={serverLiveReady === false}
                    onClick={() => {
                      setLiveError(null);
                      setVoiceEngine('live');
                    }}
                    style={{
                      backgroundColor: voiceEngine === 'live' ? palette.accent : 'transparent',
                      color: voiceEngine === 'live' ? palette.accentText : palette.inkMuted,
                    }}
                    className="flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45"
                  >
                    {isVi ? 'Gọi Live 2 chiều' : 'Live Call'}
                  </button>
                </div>
              </div>

              {/* Voice Orb Center */}
              <div
                style={{ backgroundColor: palette.bgSoft, borderColor: palette.border }}
                className="flex flex-1 flex-col items-center justify-center rounded-2xl border px-4 py-6 text-center"
              >
                <div className="relative flex h-32 w-32 items-center justify-center">
                  {(liveStatus === 'ready' || turnStatus === 'recording') && (
                    <div
                      aria-hidden="true"
                      style={{
                        backgroundColor:
                          voiceEngine === 'live' && aiSpeaking ? palette.accent : '#C86D51',
                        transform: `scale(${voiceEngine === 'turn' ? 1.18 : orbScale + 0.16})`,
                        opacity: voiceEngine === 'turn' ? 0.25 : aiSpeaking ? 0.22 : 0.12 + micLevel * 0.25,
                      }}
                      className={`absolute inset-0 rounded-full transition-transform duration-150 ease-out ${
                        turnStatus === 'recording' ? 'animate-pulse' : ''
                      }`}
                    />
                  )}
                  <div
                    style={{
                      background:
                        turnStatus === 'recording' || (liveStatus === 'ready' && !aiSpeaking)
                          ? `radial-gradient(circle at 32% 30%, #F9E6A2, #C86D51)`
                          : `radial-gradient(circle at 32% 30%, ${palette.bgTintA}, ${palette.accent})`,
                      transform: `scale(${voiceEngine === 'live' ? orbScale : turnStatus === 'recording' ? 1.06 : 1})`,
                    }}
                    className="relative flex h-24 w-24 items-center justify-center rounded-full shadow-md transition-transform duration-150 ease-out"
                  >
                    {liveStatus === 'connecting' || turnStatus === 'thinking' ? (
                      <RefreshCw className="h-8 w-8 text-white animate-spin" />
                    ) : liveStatus === 'ready' && isMuted ? (
                      <MicOff className="h-8 w-8 text-white" />
                    ) : (
                      <Mic className="h-8 w-8 text-white" />
                    )}
                  </div>
                </div>

                <div className="mt-4 space-y-0.5">
                  <p className="text-sm font-semibold">
                    {voiceEngine === 'turn' ? (
                      turnStatus === 'recording'
                        ? isVi
                          ? 'Đang ghi âm câu trả lời...'
                          : 'Recording your answer...'
                        : turnStatus === 'thinking'
                        ? isVi
                          ? 'AI đang nghe phát âm & phản hồi...'
                          : 'AI is listening & replying...'
                        : isVi
                        ? 'Sẵn sàng nói (miễn phí qua Vercel)'
                        : 'Ready to speak (Free via Vercel)'
                    ) : (
                      <>
                        {liveStatus === 'idle' &&
                          (isVi ? 'Sẵn sàng gọi luyện nói' : 'Ready to start')}
                        {liveStatus === 'connecting' &&
                          (isVi ? 'Đang kết nối giám khảo AI...' : 'Connecting examiner...')}
                        {liveStatus === 'ready' &&
                          (aiSpeaking
                            ? isVi
                              ? 'AI đang nói...'
                              : 'AI speaking...'
                            : isMuted
                            ? isVi
                              ? 'Đang tắt mic'
                              : 'Muted'
                            : isVi
                            ? 'Đang nghe bạn nói...'
                            : 'Listening...')}
                        {liveStatus === 'error' &&
                          (isVi ? 'Chưa kết nối được mic' : 'Connection error')}
                      </>
                    )}
                  </p>
                  <p style={{ color: palette.inkMuted }} className="text-[11px]">
                    {voiceEngine === 'turn'
                      ? isVi
                        ? 'AI nghe trực tiếp giọng nói · Đọc phản hồi theo giọng bạn chọn trong Settings'
                        : 'Real audio check · Spoken back in your Settings voice'
                      : liveStatus === 'ready'
                      ? `${formattedTime} · ${isVi ? 'Nói tự nhiên, không giới hạn 30 phút' : 'Speak naturally'}`
                      : isVi
                      ? `Giọng ${voiceName} · Mỗi lượt AI trả lời ngắn dưới 30 giây`
                      : `Voice: ${voiceName} · Short AI turns under 30 seconds`}
                  </p>
                </div>

                {liveError && (
                  <div className="mt-3 max-w-sm rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-left text-[11px] text-red-800 leading-relaxed">
                    {liveError}
                  </div>
                )}

                {voiceEngine === 'turn' && !bridgeConfig.sheetWebhookUrl.trim() && !liveError && (
                  <div
                    style={{ backgroundColor: palette.bgTintB, color: palette.inkPrimary }}
                    className="mt-3 max-w-sm rounded-xl px-3 py-1.5 text-[11px] leading-relaxed"
                  >
                    {isVi
                      ? 'Vào Cầu nối dán link Apps Script /exec (có GEMINI_API_KEY miễn phí trong Script Properties) là nói được ngay trên điện thoại!'
                      : 'Add your Apps Script /exec URL in Bridge (with free GEMINI_API_KEY in Script Properties) to start speaking.'}
                  </div>
                )}

                {/* Call Controls */}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  {voiceEngine === 'turn' ? (
                    turnStatus === 'idle' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void startTurnRecording()}
                          style={{ backgroundColor: palette.accent, color: palette.accentText }}
                          className="inline-flex items-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-medium shadow-sm hover:opacity-90 cursor-pointer"
                        >
                          <Mic className="h-4 w-4" />
                          <span>{isVi ? 'Bấm để nói' : 'Tap to Speak'}</span>
                        </button>
                        {transcript.length === 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              void sendTurnToAppsScript({
                                promptText: `Greet me warmly in 1 sentence and ask Q${activeQIndex + 1}: "${activeQuestion?.question ?? ''}".`,
                              })
                            }
                            style={{
                              backgroundColor: palette.bgSurface,
                              borderColor: palette.borderInput,
                              color: palette.inkPrimary,
                            }}
                            className="inline-flex items-center gap-1.5 rounded-2xl border px-4 py-2.5 text-xs font-medium cursor-pointer"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            <span>{isVi ? 'AI hỏi trước' : 'AI asks first'}</span>
                          </button>
                        )}
                      </>
                    ) : turnStatus === 'recording' ? (
                      <button
                        type="button"
                        onClick={stopAndSendTurnRecording}
                        className="inline-flex items-center gap-2 rounded-2xl bg-[#C86D51] px-6 py-2.5 text-sm font-medium text-white shadow-sm hover:opacity-90 cursor-pointer"
                      >
                        <Save className="h-4 w-4" />
                        <span>{isVi ? 'Dừng & gửi AI nghe' : 'Stop & Send'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        style={{ backgroundColor: palette.bgInput, color: palette.inkMuted }}
                        className="inline-flex items-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-medium"
                      >
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>{isVi ? 'Đang nghe & trả lời...' : 'Thinking...'}</span>
                      </button>
                    )
                  ) : liveStatus !== 'ready' && liveStatus !== 'connecting' ? (
                    <button
                      type="button"
                      onClick={startLiveCall}
                      style={{ backgroundColor: palette.accent, color: palette.accentText }}
                      className="inline-flex items-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-medium shadow-sm hover:opacity-90 cursor-pointer"
                    >
                      <Mic className="h-4 w-4" />
                      <span>{isVi ? 'Bắt đầu gọi nói' : 'Start Call'}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsMuted((m) => !m)}
                        style={{
                          backgroundColor: isMuted ? '#C86D51' : palette.bgSurface,
                          borderColor: isMuted ? '#C86D51' : palette.borderInput,
                          color: isMuted ? '#FFFFFF' : palette.inkPrimary,
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer"
                      >
                        {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                        <span>{isMuted ? (isVi ? 'Bật mic' : 'Unmute') : isVi ? 'Tắt mic' : 'Mute'}</span>
                      </button>

                      {aiSpeaking && (
                        <button
                          type="button"
                          onClick={() => playerRef.current?.interrupt()}
                          style={{
                            backgroundColor: palette.bgSurface,
                            borderColor: palette.borderInput,
                            color: palette.inkPrimary,
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{isVi ? 'Ngắt lời' : 'Interrupt'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => stopLiveCall(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#B9382C] px-4 py-2 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
                      >
                        <PhoneOff className="h-3.5 w-3.5" />
                        <span>{isVi ? 'Kết thúc' : 'End'}</span>
                      </button>
                    </>
                  )}
                </div>

                {/* Quick spoken buttons (both Live Call AND Turn Voice modes) */}
                {(liveStatus === 'ready' || (voiceEngine === 'turn' && turnStatus === 'idle')) && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx = (activeQIndex + 1) % (activeTopic?.questions.length ?? 1);
                        handleSelectQuestion(nextIdx);
                      }}
                      style={{
                        backgroundColor: palette.bgSurface,
                        borderColor: palette.borderInput,
                        color: palette.inkPrimary,
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium hover:opacity-80 cursor-pointer"
                    >
                      <SkipForward className="h-3 w-3" />
                      {isVi ? 'Câu tiếp' : 'Next Q'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const p =
                          'I want to retry the same question right now. Give me a quick encouraging cue to speak again.';
                        if (voiceEngine === 'live') sendLivePrompt(p);
                        else void sendTurnToAppsScript({ promptText: p });
                      }}
                      style={{
                        backgroundColor: palette.bgSurface,
                        borderColor: palette.borderInput,
                        color: palette.inkPrimary,
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium hover:opacity-80 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {isVi ? 'Nói lại' : 'Retry'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const p =
                          'Give me a very short 3-sentence natural version following A-R-E keeping my own idea.';
                        if (voiceEngine === 'live') sendLivePrompt(p);
                        else void sendTurnToAppsScript({ promptText: p });
                      }}
                      style={{
                        backgroundColor: palette.bgSurface,
                        borderColor: palette.borderInput,
                        color: palette.inkPrimary,
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium hover:opacity-80 cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      {isVi ? 'Bản ngắn' : 'Short'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!activeQuestion?.sample) return;
                        if (voiceEngine === 'live') {
                          sendLivePrompt(
                            `Please read aloud this sample answer clearly at a natural pace: "${activeQuestion.sample}"`
                          );
                        } else {
                          speakText(activeQuestion.sample, speechSettings);
                        }
                      }}
                      style={{
                        backgroundColor: palette.bgSurface,
                        borderColor: palette.borderInput,
                        color: palette.inkPrimary,
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium hover:opacity-80 cursor-pointer"
                    >
                      <Volume2 className="h-3 w-3" />
                      {isVi ? 'Đọc mẫu' : 'Sample'}
                    </button>
                  </div>
                )}
              </div>

              {/* Compact Voice & Coaching Options */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                {voiceEngine === 'live' && (
                  <select
                    aria-label={isVi ? 'Giọng giám khảo AI' : 'Examiner voice'}
                    value={voiceName}
                    disabled={liveStatus === 'ready' || liveStatus === 'connecting'}
                    onChange={(e) => setVoiceName(e.target.value)}
                    style={{
                      backgroundColor: palette.bgInput,
                      borderColor: palette.borderInput,
                      color: palette.inkPrimary,
                    }}
                    className="flex-1 rounded-xl border px-3 py-2 text-xs font-medium outline-none disabled:opacity-60"
                  >
                    {GEMINI_LIVE_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {isVi ? v.hintVi : v.hintEn}
                      </option>
                    ))}
                  </select>
                )}

                <label className="flex flex-1 items-center gap-2 text-[11px] font-medium" style={{ color: palette.inkMuted }}>
                  <span className="whitespace-nowrap">
                    {isVi ? 'Kiểu gợi ý AI:' : 'AI coaching style:'}
                  </span>
                  <select
                    aria-label={isVi ? 'Kiểu gợi ý trả lời của AI' : 'AI coaching style'}
                    value={shortMode ? 'short' : 'full'}
                    onChange={(e) => setShortMode(e.target.value === 'short')}
                    style={{
                      backgroundColor: palette.bgInput,
                      borderColor: palette.borderInput,
                      color: palette.inkPrimary,
                    }}
                    className="min-w-0 flex-1 rounded-xl border px-2.5 py-2 text-xs font-medium outline-none cursor-pointer"
                  >
                    <option value="short">
                      {isVi ? 'Ngắn gọn 3–4 câu (A–R–E)' : 'Concise 3–4 sentences (A–R–E)'}
                    </option>
                    <option value="full">
                      {isVi ? 'Đầy đủ tự nhiên (B2–C1)' : 'Fuller natural upgrade (B2–C1)'}
                    </option>
                  </select>
                </label>
              </div>
            </section>
          </div>

          {/* ROW 3 (Full Width — Compact Main Chunking & Vocab) */}
          {activeTopic && (
            <section
              style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
              className="rounded-3xl border px-4 py-3.5 sm:px-5 sm:py-4 shadow-xs space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <h2 className="font-editorial text-base font-semibold">
                    Main Chunking
                  </h2>
                  <span style={{ color: palette.inkMuted }} className="text-[11px]">
                    {isVi
                      ? 'Tự đánh dấu khi bạn nói · Bấm cụm để nghe, bấm + lưu Kệ từ'
                      : 'Auto-checked as you speak · Tap to hear, + to save'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {savedToast && (
                    <span style={{ color: palette.accent }} className="text-[11px] font-medium">
                      ✓ {savedToast}
                    </span>
                  )}
                  <span
                    style={{ backgroundColor: palette.bgTintA, color: palette.inkPrimary }}
                    className="rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                  >
                    {usedChunks.length}/{activeTopic.mainChunking.length}
                  </span>
                  {usedChunks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setUsedChunks([])}
                      style={{ color: palette.inkMuted }}
                      className="text-[11px] hover:underline cursor-pointer"
                    >
                      {isVi ? 'Đặt lại' : 'Reset'}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {activeTopic.mainChunking.map((chunk) => {
                  const isUsed = usedChunks.includes(chunk);
                  return (
                    <div
                      key={chunk}
                      style={{
                        backgroundColor: isUsed ? palette.bgTintA : palette.bgSoft,
                        borderColor: isUsed ? palette.accent : palette.borderInput,
                        color: palette.inkPrimary,
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => speakText(chunk, speechSettings)}
                        className="inline-flex items-center gap-1 text-left cursor-pointer hover:opacity-75"
                      >
                        {isUsed && (
                          <Check className="h-3 w-3 shrink-0" style={{ color: palette.accent }} />
                        )}
                        <span className={isUsed ? 'font-semibold' : ''}>{chunk}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Save ${chunk}`}
                        onClick={() => handleQuickSaveChunk(chunk)}
                        style={{ color: palette.inkMuted }}
                        className="rounded p-0.5 opacity-65 hover:opacity-100 cursor-pointer"
                      >
                        <Plus className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {activeTopic.mainVocab.length > 0 && (
                <div
                  style={{ borderColor: palette.border }}
                  className="flex flex-wrap items-center gap-1.5 border-t pt-2"
                >
                  <span
                    style={{ color: palette.inkMuted }}
                    className="mr-1 text-[10px] font-semibold uppercase"
                  >
                    Vocab:
                  </span>
                  {activeTopic.mainVocab.map((word) => (
                    <button
                      key={word}
                      type="button"
                      onClick={() => speakText(word, speechSettings)}
                      style={{
                        backgroundColor: palette.bgInput,
                        color: palette.inkPrimary,
                      }}
                      className="rounded-md px-2 py-0.5 text-[11px] hover:opacity-75 cursor-pointer"
                    >
                      {word}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Add Topic Modal — Notion Page URL Auto-Fill First */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            style={{ backgroundColor: palette.bgSurface, borderColor: palette.border }}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-semibold">
                {isVi ? 'Thêm bài VSTEP từ Notion' : 'Add VSTEP Topic from Notion'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                style={{ color: palette.inkMuted }}
                className="p-1.5 hover:opacity-80 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Primary: Paste Notion Page URL -> auto-fill */}
            <div
              style={{ backgroundColor: palette.bgTintA, borderColor: palette.border }}
              className="rounded-2xl border p-3.5 space-y-2"
            >
              <label className="block text-xs font-semibold">
                {isVi
                  ? 'Dán link trang bài VSTEP trên Notion (tự điền 5 câu hỏi, Map, Sample & Chunking)'
                  : 'Paste Notion page URL (auto-fills 5 questions, Map, Sample & Chunking)'}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={notionUrlInput}
                  onChange={(e) => setNotionUrlInput(e.target.value)}
                  placeholder="https://www.notion.so/..."
                  style={{
                    backgroundColor: palette.bgSurface,
                    borderColor: palette.borderInput,
                    color: palette.inkPrimary,
                  }}
                  className="flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
                />
                <button
                  type="button"
                  disabled={isFetchingNotion || !notionUrlInput.trim()}
                  onClick={() => void handlePullNotionIntoModal()}
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isFetchingNotion ? 'animate-spin' : ''}`} />
                  {isVi ? 'Kéo từ Notion' : 'Fetch Notion'}
                </button>
              </div>
              {notionFetchStatus && (
                <p className="text-[11px] font-medium leading-relaxed">{notionFetchStatus}</p>
              )}
              {!bridgeConfig.sheetWebhookUrl.trim() && (
                <p style={{ color: palette.inkMuted }} className="text-[11px]">
                  {isVi
                    ? 'Mẹo: Dán Apps Script URL ở tab Cầu nối để kéo thẳng từ Notion.'
                    : 'Tip: Set your Apps Script URL in Bridge to pull directly from Notion.'}
                </p>
              )}
            </div>

            {/* Secondary collapsible manual paste */}
            <div>
              <button
                type="button"
                onClick={() => setShowManualPaste((v) => !v)}
                style={{ color: palette.inkMuted }}
                className="inline-flex items-center gap-1 text-xs font-medium hover:opacity-80 cursor-pointer"
              >
                {showManualPaste ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                {isVi ? 'Hoặc dán chữ thủ công' : 'Or paste text manually'}
              </button>
              {showManualPaste && (
                <div className="mt-2 space-y-2">
                  <textarea
                    rows={3}
                    value={pasteRaw}
                    onChange={(e) => setPasteRaw(e.target.value)}
                    placeholder={`Title: Online Learning\nTheme: Education\nMain Chunking: study at your own pace\nP1_Personal_Q: Do you prefer studying online?`}
                    style={{
                      backgroundColor: palette.bgInput,
                      borderColor: palette.borderInput,
                      color: palette.inkPrimary,
                    }}
                    className="w-full rounded-xl border p-2.5 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleParseNotionPaste}
                    style={{ backgroundColor: palette.bgSoft, color: palette.inkPrimary }}
                    className="rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    {isVi ? 'Tự tách các trường' : 'Parse text'}
                  </button>
                </div>
              )}
            </div>

            {/* Form fields preview / edit */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                placeholder={isVi ? 'Tiêu đề bài (bắt buộc)' : 'Article title (required)'}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                style={{ backgroundColor: palette.bgInput, borderColor: palette.borderInput }}
                className="rounded-xl border px-3 py-2 text-xs outline-none sm:col-span-3"
              />
              <input
                type="text"
                placeholder="Theme (e.g. Health & Lifestyle)"
                value={newTheme}
                onChange={(e) => setNewTheme(e.target.value)}
                style={{ backgroundColor: palette.bgInput, borderColor: palette.borderInput }}
                className="rounded-xl border px-3 py-2 text-xs outline-none"
              />
              <input
                type="text"
                placeholder="Topic (e.g. Afternoon Naps)"
                value={newTopicLabel}
                onChange={(e) => setNewTopicLabel(e.target.value)}
                style={{ backgroundColor: palette.bgInput, borderColor: palette.borderInput }}
                className="rounded-xl border px-3 py-2 text-xs outline-none sm:col-span-2"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <textarea
                rows={2}
                placeholder={isVi ? 'Main Vocab (dấu phẩy)' : 'Main Vocab (comma separated)'}
                value={newVocabRaw}
                onChange={(e) => setNewVocabRaw(e.target.value)}
                style={{ backgroundColor: palette.bgInput, borderColor: palette.borderInput }}
                className="rounded-xl border p-2.5 text-xs outline-none"
              />
              <textarea
                rows={2}
                placeholder={isVi ? 'Main Chunking (dấu phẩy)' : 'Main Chunking (comma separated)'}
                value={newChunkRaw}
                onChange={(e) => setNewChunkRaw(e.target.value)}
                style={{ backgroundColor: palette.bgInput, borderColor: palette.borderInput }}
                className="rounded-xl border p-2.5 text-xs outline-none"
              />
            </div>

            <div className="space-y-2">
              {newQuestions.map((q, idx) => (
                <div
                  key={q.key}
                  style={{ backgroundColor: palette.bgSoft, borderColor: palette.border }}
                  className="rounded-xl border p-2.5 space-y-1.5"
                >
                  <p className="text-[11px] font-semibold">
                    Q{idx + 1} · {isVi ? q.labelVi : q.labelEn}
                  </p>
                  <input
                    type="text"
                    placeholder={`${NOTION_PROP_PREFIX[q.key]}_Q`}
                    value={q.question}
                    onChange={(e) =>
                      setNewQuestions((prev) =>
                        prev.map((item) =>
                          item.key === q.key ? { ...item, question: e.target.value } : item
                        )
                      )
                    }
                    style={{ backgroundColor: palette.bgSurface, borderColor: palette.borderInput }}
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    type="text"
                    placeholder={`${NOTION_PROP_PREFIX[q.key]}_Map (optional)`}
                    value={q.map}
                    onChange={(e) =>
                      setNewQuestions((prev) =>
                        prev.map((item) =>
                          item.key === q.key ? { ...item, map: e.target.value } : item
                        )
                      )
                    }
                    style={{ backgroundColor: palette.bgSurface, borderColor: palette.borderInput }}
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                  />
                  <input
                    type="text"
                    placeholder={`${NOTION_PROP_PREFIX[q.key]}_Sample (optional)`}
                    value={q.sample}
                    onChange={(e) =>
                      setNewQuestions((prev) =>
                        prev.map((item) =>
                          item.key === q.key ? { ...item, sample: e.target.value } : item
                        )
                      )
                    }
                    style={{ backgroundColor: palette.bgSurface, borderColor: palette.borderInput }}
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                style={{ borderColor: palette.borderInput, color: palette.inkMuted }}
                className="rounded-xl border px-4 py-2 text-xs font-medium cursor-pointer"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleCreateTopic}
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
                className="rounded-xl px-5 py-2 text-xs font-medium hover:opacity-90 cursor-pointer"
              >
                {isVi ? 'Lưu bài luyện' : 'Save topic'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
