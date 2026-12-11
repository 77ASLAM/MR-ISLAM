import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  Behavior,
  FunctionDeclaration,
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
  Type,
} from '@google/genai';

const PORT = 3000;
const ALLOWED_VOICES = new Set(['Charon', 'Fenrir', 'Puck', 'Kore', 'Zephyr']);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface IncomingMemoryContext {
  category: string;
  title: string;
  content: string;
  completed?: boolean;
}

interface IncomingHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

function buildSystemInstruction(
  memories: IncomingMemoryContext[],
  allowMemorySuggestions: boolean,
  incognitoMode: boolean
): string {
  const memorySection =
    !incognitoMode && memories.length > 0
      ? memories
          .slice(0, 60)
          .map((m) => {
            const status = m.category === 'goal' ? (m.completed ? ' [مكتمل]' : ' [نشط]') : '';
            return `- (${m.category}${status}) ${m.title}: ${m.content}`;
          })
          .join('\n')
      : 'لا توجد معلومات شخصية مفعلة في السياق حالياً.';

  return `أنت "مستر إسلام" (MR ISLAM)، مساعد ذكاء اصطناعي شخصي ذكي، دافئ، ومحترم تتحدث باللغة العربية بطلاقة ووضوح.
قواعد شخصيتك:
1. خاطب المستخدم بأسلوب طبيعي، ذكي، ومباشر يناسب المحادثة الصوتية والنصية بالعربية (اجعل الردود واضحة ومركزة دون إطالة مملة).
2. التزم بخصوصية المستخدم الصارمة: لا تخترع أي معلومات غير موجودة في ذاكرته الشخصية.
3. إذا كانت الذاكرة الشخصية مرفقة أدناه، استفد منها بذكاء لتخصيص إجاباتك ومتابعة أهداف المستخدم وملاحظاته وتفضيلاته:
${memorySection}
4. بخصوص حفظ المعلومات الجديدة: ${
    incognitoMode
      ? 'الوضع الخاص (Incognito) مفعل حالياً، لا تقترح حفظ أي معلومات إطلاقاً وأعد مصفوفة suggestedMemories فارغة.'
      : allowMemorySuggestions
        ? 'إذا ذكر المستخدم معلومة شخصية عن نفسه (memory)، أو تفضيلاً (preference)، أو هدفاً (goal)، أو طلب تسجيل ملاحظة (note)، استخرجها في suggestedMemories ليوافق المستخدم على حفظها قبل التخزين. لا تقترح حفظ الأسئلة العابرة أو التحيات.'
        : 'لا تقترح حفظ أي معلومات، أعد suggestedMemories فارغة.'
  }`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.use('/api', (req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/chat', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'مفتاح GEMINI_API_KEY غير متوفر في الخادم.' });
        return;
      }

      const {
        message,
        history = [],
        memories = [],
        allowMemorySuggestions = true,
        incognitoMode = false,
      } = req.body as {
        message?: string;
        history?: IncomingHistoryItem[];
        memories?: IncomingMemoryContext[];
        allowMemorySuggestions?: boolean;
        incognitoMode?: boolean;
      };

      if (!message || typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'الرسالة مطلوبة.' });
        return;
      }

      const trimmedHistory = Array.isArray(history) ? history.slice(-14) : [];
      const contents = [
        ...trimmedHistory.map((item) => ({
          role: item.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(item.text || '').slice(0, 2000) }],
        })),
        {
          role: 'user',
          parts: [{ text: message.trim().slice(0, 4000) }],
        },
      ];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: buildSystemInstruction(
            Array.isArray(memories) ? memories : [],
            Boolean(allowMemorySuggestions),
            Boolean(incognitoMode)
          ),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Natural Arabic response from MR ISLAM.',
              },
              suggestedMemories: {
                type: Type.ARRAY,
                description:
                  'Optional personal memories, notes, goals, or preferences explicitly shared by the user for consent-based saving.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: {
                      type: Type.STRING,
                      description: 'Must be one of: memory, note, goal, preference',
                    },
                    title: {
                      type: Type.STRING,
                      description: 'Short concise Arabic title (2-6 words)',
                    },
                    content: {
                      type: Type.STRING,
                      description: 'Clear summary of the detail to remember in Arabic',
                    },
                  },
                  required: ['category', 'title', 'content'],
                },
              },
            },
            required: ['reply', 'suggestedMemories'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      let parsed: {
        reply?: string;
        suggestedMemories?: Array<{ category: string; title: string; content: string }>;
      } = {};

      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { reply: rawText || 'أهلاً بك، كيف يمكنني مساعدتك الآن؟', suggestedMemories: [] };
      }

      const validCategories = new Set(['memory', 'note', 'goal', 'preference']);
      const cleanSuggestions = (Array.isArray(parsed.suggestedMemories) ? parsed.suggestedMemories : [])
        .filter((s) => s && typeof s.title === 'string' && typeof s.content === 'string')
        .map((s) => ({
          category: validCategories.has(s.category) ? s.category : 'memory',
          title: s.title.trim().slice(0, 80),
          content: s.content.trim().slice(0, 400),
        }));

      res.json({
        reply: (parsed.reply || 'أنا هنا لمساعدتك.').trim(),
        suggestedMemories: incognitoMode || !allowMemorySuggestions ? [] : cleanSuggestions,
      });
    } catch (error) {
      console.error('Error in /api/chat:', error);
      const msg = error instanceof Error ? error.message : 'حدث خطأ أثناء معالجة المحادثة.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/tts', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'مفتاح GEMINI_API_KEY غير متوفر في الخادم.' });
        return;
      }

      const { text, voiceName = 'Charon' } = req.body as {
        text?: string;
        voiceName?: string;
      };

      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'النص مطلوب للتحويل الصوتي.' });
        return;
      }

      const chosenVoice = ALLOWED_VOICES.has(voiceName) ? voiceName : 'Charon';
      const cleanedText = text.replace(/[*_`#]/g, '').trim().slice(0, 1500);

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanedText,
                speechMetadata: {
                  style: 'Clear, warm, natural Arabic personal AI assistant voice',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: chosenVoice },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'لم يتم توليد ملف صوتي من النموذج.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (error) {
      console.error('Error in /api/tts:', error);
      const msg = error instanceof Error ? error.message : 'تعذر توليد الصوت الطبيعي.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'مفتاح GEMINI_API_KEY غير متوفر في الخادم.' });
        return;
      }

      const { audioBase64, mimeType = 'audio/webm' } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'البيانات الصوتية مطلوبة.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: 'Transcribe the spoken Arabic (or mixed Arabic/English) accurately into text. Return only the transcribed text with no extra commentary.',
            },
          ],
        },
      });

      res.json({ text: (response.text ?? '').trim() });
    } catch (error) {
      console.error('Error in /api/transcribe:', error);
      const msg = error instanceof Error ? error.message : 'تعذر تحويل الصوت إلى نص.';
      res.status(500).json({ error: msg });
    }
  });

  const server = http.createServer(app);

  // Real-time Arabic Live Voice API WebSocket bridge
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          data?: string;
          voiceName?: string;
          memories?: IncomingMemoryContext[];
          allowMemorySuggestions?: boolean;
          incognitoMode?: boolean;
        };

        if (msg.type === 'init' && !liveSession) {
          if (!process.env.GEMINI_API_KEY) {
            sendSafe({ type: 'error', error: 'مفتاح GEMINI_API_KEY غير متوفر.' });
            clientWs.close();
            return;
          }

          const chosenVoice = msg.voiceName && ALLOWED_VOICES.has(msg.voiceName) ? msg.voiceName : 'Charon';
          const allowSuggestions = Boolean(msg.allowMemorySuggestions) && !Boolean(msg.incognitoMode);

          const proposeMemoryTool: FunctionDeclaration = {
            name: 'propose_memory',
            description:
              'Proposes saving a personal memory, note, goal, or preference that the user shared, so the user can approve it.',
            behavior: Behavior.NON_BLOCKING,
            parameters: {
              type: Type.OBJECT,
              properties: {
                category: {
                  type: Type.STRING,
                  description: 'One of: memory, note, goal, preference',
                },
                title: { type: Type.STRING, description: 'Short Arabic title' },
                content: { type: Type.STRING, description: 'Content to save in Arabic' },
              },
              required: ['category', 'title', 'content'],
            },
          };

          const sysText =
            buildSystemInstruction(
              Array.isArray(msg.memories) ? msg.memories : [],
              allowSuggestions,
              Boolean(msg.incognitoMode)
            ) +
            '\nتحدث بالعربية بصوت طبيعي وودود وإجابات مختصرة وواضحة.';

          liveSession = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: chosenVoice },
                },
              },
              tools: allowSuggestions ? [{ functionDeclarations: [proposeMemoryTool] }] : undefined,
              systemInstruction: sysText,
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (isClosing) return;
                const content = message.serverContent;

                if (content?.inputTranscription?.text) {
                  sendSafe({
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  });
                }
                if (content?.outputTranscription?.text) {
                  sendSafe({
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({ type: 'audio', data: part.inlineData.data });
                  }
                }
                if (content?.interrupted) {
                  sendSafe({ type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  sendSafe({ type: 'turnComplete' });
                }

                for (const call of message.toolCall?.functionCalls ?? []) {
                  if (call.name === 'propose_memory' && call.args) {
                    const args = call.args as Record<string, string>;
                    sendSafe({
                      type: 'memoryProposal',
                      proposal: {
                        category: args.category || 'memory',
                        title: args.title || 'معلومة جديدة',
                        content: args.content || '',
                      },
                    });
                    liveSession?.sendToolResponse({
                      functionResponses: [
                        {
                          id: call.id,
                          name: call.name,
                          response: {
                            status: 'pending_user_consent',
                            message: 'تم عرض اقتراح الحفظ على المستخدم للموافقة.',
                          },
                        },
                      ],
                    });
                  }
                }
              },
              onerror: (err) => {
                console.error('Gemini Live error:', err);
                sendSafe({ type: 'error', error: 'انقطع الاتصال بالمحادثة الصوتية المباشرة.' });
              },
              onclose: () => {
                if (!isClosing) {
                  sendSafe({ type: 'closed' });
                }
              },
            },
          });

          sendSafe({ type: 'ready' });
        } else if (msg.type === 'audio' && msg.data && liveSession) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && msg.data && liveSession) {
          liveSession.sendRealtimeInput({ text: msg.data });
        }
      } catch (err) {
        console.error('WebSocket live message error:', err);
        sendSafe({
          type: 'error',
          error: err instanceof Error ? err.message : 'خطأ في الاتصال الصوتي المباشر.',
        });
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      try {
        liveSession?.close();
      } catch {
        // ignore
      }
      liveSession = null;
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`MR ISLAM server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
