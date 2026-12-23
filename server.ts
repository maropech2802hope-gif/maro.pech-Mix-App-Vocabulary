import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Live API (BidiGenerateContent) requires v1beta at client construction time.
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_VOICES = new Set([
  'Zephyr',
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Aoede',
  'Leda',
  'Orus',
]);

interface ClientMessage {
  type: 'start' | 'audio' | 'text' | 'stop' | 'update_context';
  config?: {
    voiceName?: string;
    systemInstruction?: string;
  };
  data?: string;
  text?: string;
  systemInstruction?: string;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Lightweight status check (never exposes secret key values)
  app.get('/api/vstep/health', (_req, res) => {
    res.json({
      liveAvailable: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      model: 'gemini-4-live',
    });
  });

  const server = http.createServer(app);

  // WebSocket bridge for real-time 2-way Gemini Live speaking sessions
  const wss = new WebSocketServer({ server, path: '/live' });

  wss.on('connection', (clientWs: WebSocket) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const cleanupSession = async () => {
      if (session) {
        const current = session;
        session = null;
        try {
          current.close();
        } catch {
          // ignore close errors
        }
      }
    };

    clientWs.on('message', async (raw) => {
      if (isClosing) return;

      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        sendJson(clientWs, { type: 'error', message: 'Invalid WebSocket message format.' });
        return;
      }

      if (msg.type === 'start') {
        if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
          sendJson(clientWs, {
            type: 'error',
            code: 'MISSING_KEY',
            message:
              'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
          });
          return;
        }

        await cleanupSession();

        const requestedVoice = msg.config?.voiceName || 'Zephyr';
        const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Zephyr';
        const systemInstruction = (msg.config?.systemInstruction || '').trim().slice(0, 12000);

        sendJson(clientWs, { type: 'status', status: 'connecting' });

        try {
          const connected = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction:
                systemInstruction ||
                'You are a friendly, natural VSTEP Speaking examiner. Speak clearly and concisely.',
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (!content) return;

                if (content.inputTranscription?.text) {
                  sendJson(clientWs, {
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  });
                }

                if (content.outputTranscription?.text) {
                  sendJson(clientWs, {
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendJson(clientWs, {
                      type: 'audio',
                      data: part.inlineData.data,
                    });
                  }
                }

                if (content.interrupted) {
                  sendJson(clientWs, { type: 'interrupted' });
                }

                if (content.turnComplete) {
                  sendJson(clientWs, { type: 'turnComplete' });
                }
              },
              onerror: (err: unknown) => {
                const errMsg =
                  err instanceof Error ? err.message : 'Live voice connection error.';
                sendJson(clientWs, { type: 'error', message: errMsg });
              },
              onclose: () => {
                if (!isClosing) {
                  sendJson(clientWs, { type: 'status', status: 'closed' });
                }
                session = null;
              },
            },
          });

          if (isClosing || clientWs.readyState !== WebSocket.OPEN) {
            try {
              connected.close();
            } catch {
              // ignore
            }
            return;
          }

          session = connected;
          sendJson(clientWs, { type: 'status', status: 'ready', voiceName });
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : 'Unable to start Gemini Live session.';
          sendJson(clientWs, { type: 'error', message });
        }
        return;
      }

      if (msg.type === 'audio' && msg.data && session) {
        try {
          session.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } catch {
          // ignore transient write errors during disconnect
        }
        return;
      }

      if (msg.type === 'text' && msg.text && session) {
        try {
          session.sendRealtimeInput({ text: msg.text.slice(0, 2000) });
        } catch {
          sendJson(clientWs, {
            type: 'error',
            message: 'Could not send prompt to live examiner.',
          });
        }
        return;
      }

      if (msg.type === 'update_context' && msg.systemInstruction && session) {
        try {
          session.sendContextUpdate({
            systemInstruction: msg.systemInstruction.slice(0, 12000),
          });
        } catch {
          // ignore if SDK version doesn't support mid-session update
        }
        return;
      }

      if (msg.type === 'stop') {
        await cleanupSession();
        sendJson(clientWs, { type: 'status', status: 'closed' });
      }
    });

    clientWs.on('close', async () => {
      isClosing = true;
      await cleanupSession();
    });

    clientWs.on('error', async () => {
      isClosing = true;
      await cleanupSession();
    });
  });

  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api|\/live).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`maro.pech server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
